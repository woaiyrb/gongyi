const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { createServer } = require('../server/index.cjs');
const { modelConfig } = require('../server/generator.cjs');
const guide = globalThis.ShootingGuide;
const profile = { audience:'student',stage:'primary',temperament:'quiet',interest:'drawing',mobility:'home',resources:'paper',history:'none',province:'',background:'虚构测试：喜欢画植物，愿意先画再聊。',reference:'' };
const config = { configured:true,apiKey:'TEST_SECRET_NOT_REAL',model:'test-model',url:'https://model.invalid/chat/completions',timeoutMs:1000 };
const envelope = plan => new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(plan)}}]}), {status:200});
const validBody = () => ({profile,activityId:'future-portrait',privacyConfirmed:true});

test('助残支持成人和未成年人，授权要求独立于服务类别且不默认坐姿', async t => {
  let sent;
  const {post} = await withServer(t, (_url, options) => {
    sent=JSON.parse(JSON.parse(options.body).messages[1].content);
    return envelope(guide.buildPlan(sent.profile,sent.selectedInteraction.id));
  });
  for (const ageGroup of ['adult','minor','unknown']) {
    const inputProfile={...profile,audience:'disability',ageGroup,interest:'other',interestText:'摄影',mobility:'free',resources:'basic'};
    const response=await post({profile:inputProfile,activityId:'person-skill',privacyConfirmed:true});
    assert.equal(response.status,200);
    assert.equal(sent.profile.audience,'disability');
    assert.equal(sent.profile.ageGroup,ageGroup);
    assert.equal(sent.fieldConditions.mobility,'free');
    assert.equal(sent.requiredBoundaries.preflight.some(line=>line.includes('监护人')),ageGroup!=='adult');
  }
});

test('同义隐私检查只留一次，合并后3至8项且保留具体条件', async t => {
  const inputProfile = {...profile, interest:'other', interestText:'编程', resources:'basic', conditions:'仅室内，无网络，旧笔记本；不拍账号。'};
  const custom = guide.buildPlan(inputProfile, 'interest-demo');
  custom.preflight = [
    '清理镜头可能拍到的证件、姓名、地址、学校标识等可识别信息。',
    '拍摄前检查并避开证件、姓名、地址、学校标识等可识别信息。',
    '先确认本人愿意参与并授权使用素材，可以拒绝或停止。',
    '另行确认监护人的拍摄授权。',
    '确认室内活动，无需外出。',
    '核对旧笔记本的电量和离线项目是否能打开。',
    '试拍检查屏幕反光与文字可读性。',
    '先录十秒键盘声，确认不会盖过回答。',
    '纸笔：本次不下发要求现场编写或绘制。',
    '确认现场无纸笔要求。',
    '问清这次愿意展示的项目范围。',
  ];
  const {post} = await withServer(t, () => envelope(custom));
  const response = await post({profile:inputProfile,activityId:'interest-demo',privacyConfirmed:true});
  assert.equal(response.status,200);
  const {plan} = await response.json();
  for (const field of ['materials','preflight','gaps','qualityChecks','handoff']) assert.ok(plan[field].length >= 3 && plan[field].length <= 8, field);
  assert.equal(plan.preflight.filter(line => /证件.*姓名.*地址.*学校/.test(line)).length, 1);
  assert.doesNotMatch(plan.preflight.join(''), /纸笔/);
  for (const detail of ['旧笔记本','电量','反光','键盘声','项目范围','监护人','无网络']) assert.ok(plan.preflight.join('').includes(detail), detail);
});

async function withServer(t, fetchImpl, localConfig = config) {
  const server = createServer({config:localConfig,fetchImpl});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const health = await fetch(base+'/api/health').then(r=>r.json());
  const post = (body=validBody(),headers={}) => fetch(base+'/api/plans',{method:'POST',headers:{'Content-Type':'application/json','X-Workbench-Token':health.csrfToken,...headers},body:JSON.stringify(body)});
  return {base,health,post};
}

test('隐私同义检查带有不同具体要求时保留，不因归类而丢弃设备或操作限制', async t => {
  const inputProfile = {...profile, interest:'other', interestText:'编程', resources:'basic'};
  const custom = guide.buildPlan(inputProfile, 'interest-demo');
  custom.preflight = [
    '遮住屏幕姓名和账号，试拍检查文字对焦。',
    '遮住屏幕姓名和账号，先退出同步盘。',
    '遮住屏幕姓名和账号，只保留本人选择的项目窗口。',
  ];
  const {post} = await withServer(t, () => envelope(custom));
  const response = await post({profile:inputProfile,activityId:'interest-demo',privacyConfirmed:true});
  assert.equal(response.status,200);
  const {plan} = await response.json();
  for (const detail of ['文字对焦','退出同步盘','本人选择的项目窗口']) assert.ok(plan.preflight.join('').includes(detail), detail);
});

test('清单去重后不足三项时提示重试，不用重复内容凑数', async t => {
  const custom = guide.buildPlan(profile, 'future-portrait');
  custom.qualityChecks = ['回放确认人声清楚。','回放确认人声清楚。','回放确认画面稳定。'];
  const {post} = await withServer(t, () => envelope(custom));
  const response = await post();
  assert.equal(response.status,502);
  assert.equal((await response.json()).error.code,'MODEL_RESPONSE_INVALID');
});

test('配置不泄漏密钥，静态服务不暴露项目和训练文件', async t => {
  const {base,health} = await withServer(t, ()=>envelope(guide.buildPlan(profile)));
  assert.equal(health.modelConfigured,true);
  assert.ok(!JSON.stringify(health).includes(config.apiKey));
  for(const url of ['/.env','/server/index.cjs','/package.json','/.git/config','/output/deepseek-smoke.json','/examples/cases.local.js','/../private-training/yangfan-20261207/family-reference.local.js']) {
    const r=await fetch(base+url); assert.equal(r.status,404,url); assert.ok(!(await r.text()).includes(config.apiKey));
  }
  const page=await fetch(base+'/examples/index.html'); assert.equal(page.status,200);
  assert.match(page.headers.get('content-security-policy'),/connect-src 'self'/);
});

test('生成请求只携带本次资料、所选互动和输出结构，保留固定约束', async t => {
  let sent;
  const {post}=await withServer(t,async (url,options)=>{
    sent=JSON.parse(options.body);
    assert.equal(url,config.url); assert.equal(options.headers.Authorization,`Bearer ${config.apiKey}`);
    const p=guide.buildPlan(profile,'future-portrait'); p.followup='模型试图替换回访约束';
    return envelope(p);
  });
  const body=validBody(); body.profile={...profile,privateTraining:'DO_NOT_SEND'}; body.extra='DO_NOT_SEND';
  const r=await post(body); assert.equal(r.status,200);
  const data=await r.json(); assert.equal(data.generation.mode,'ai'); assert.equal(data.plan.shots.length,6);
  assert.match(data.plan.followup,/不生成/);
  assert.ok(!JSON.stringify(sent).includes('DO_NOT_SEND'));
  assert.ok(!JSON.stringify(data).includes(config.apiKey));
  assert.equal(sent.response_format.type,'json_object');
  const input = JSON.parse(sent.messages[1].content);
  assert.equal(input.planTemplate, undefined);
  assert.equal(input.selectedInteraction.id, 'future-portrait');
  assert.equal(input.outputStructure.shots.length, 6);
  assert.ok(!JSON.stringify(input).includes(guide.buildPlan(profile).shots[0].action));
  assert.ok(data.plan.shots.every(shot=>shot.source.includes('待')));
});

test('背景兴趣进入AI请求；个性化准备、镜头与问题按模型原结果返回', async t => {
  const inputProfile = { ...profile, interest: 'unknown', background: '虚构测试：喜欢画植物，常用铅笔，愿意讲叶子的画法。', conditions: '有铅笔和画纸，没有彩笔；只能室内拍，没有支架。' };
  const custom = guide.buildPlan(inputProfile, 'future-portrait');
  custom.materials = ['本人确认：愿意分享的植物铅笔画，用来讲叶子。', '志愿者携带：手机，无支架时手肘靠桌拍叶脉的线条。', '帮扶待核实：铅笔是否顺手，所需型号数量待问。'];
  custom.shots[2].action = '侧俯拍本人指认的叶脉线条，固定机位保留铅笔画面的纹理；拍摄前确认可用范围。';
  custom.activity.questions = ['“叶子的这一条线你怎么画的？”', '“常用哪支铅笔？用着顺手吗？”'];
  const {post} = await withServer(t, async (_url, options) => {
    const request = JSON.parse(options.body);
    const input = JSON.parse(request.messages[1].content);
    assert.equal(input.profile.background, inputProfile.background);
    assert.equal(input.profile.conditions, inputProfile.conditions);
    assert.equal(input.fieldConditions.notes, inputProfile.conditions);
    assert.equal(input.interestContext.value, 'drawing');
    assert.equal(input.interestContext.source, 'background');
    return envelope(custom);
  });
  const response = await post({ profile: inputProfile, activityId: 'future-portrait', privacyConfirmed: true });
  assert.equal(response.status, 200);
  const {plan} = await response.json();
  assert.deepEqual(plan.materials, custom.materials);
  assert.equal(plan.shots[2].action, custom.shots[2].action);
  assert.deepEqual(plan.activity.questions, custom.activity.questions);
});

test('自定义条件长度和类型受限，不能绕过条件选择互动', async t => {
  let calls = 0;
  const {post} = await withServer(t, () => { calls++; return envelope(guide.buildPlan(profile)); });
  for (const conditions of ['a'.repeat(801), {items:['paper']}, '没有纸笔，只能坐着交流。']) {
    const response = await post({...validBody(), profile:{...profile, conditions}});
    assert.equal(response.status, 400);
  }
  assert.equal(calls, 0);
});

test('新AI结果缺少准备项则报错，旧草稿仍可读取但不接受畸形准备项', async t => {
  const {validPlan} = require('../examples/plan-schema.js');
  const legacy = guide.buildPlan(profile);
  delete legacy.materials;
  assert.equal(validPlan(legacy, legacy.activity.id), true);
  assert.equal(validPlan(legacy, legacy.activity.id, true), false);
  for (const materials of [null, '纸笔', [''], [{ item: '纸笔' }]]) assert.equal(validPlan({...legacy, materials}, legacy.activity.id), false);
  const {post} = await withServer(t, () => envelope(legacy));
  const response = await post();
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error.code, 'MODEL_RESPONSE_INVALID');
});

test('服务端拒绝未确认、缺资料、未知选项和越过条件的互动', async t => {
  let calls=0;
  const {post}=await withServer(t,async()=>{calls++;return envelope(guide.buildPlan(profile));});
  for(const body of [
    {...validBody(),privacyConfirmed:false},
    {...validBody(),profile:{...profile,background:''}},
    {...validBody(),profile:{...profile,mobility:'anything'}},
    {...validBody(),activityId:'student-place'},
    {...validBody(),profile:{...profile,resources:'basic'}},
  ]) assert.equal((await post(body)).status,400);
  assert.equal(calls,0);
});

test('模型漏掉或留空理由时才补齐，保留AI话题理由并拒绝缺失拍摄内容', async t => {
  let reason;
  let omitAction = false;
  const {post}=await withServer(t,async()=>{
    const plan=guide.buildPlan(profile,'future-portrait');
    if(reason === undefined) delete plan.activity.reason;
    else plan.activity.reason=reason;
    if(omitAction) delete plan.shots[0].action;
    return envelope(plan);
  });
  for(reason of [undefined,null,'   ','模型虚构的推荐理由']) {
    const response=await post();
    assert.equal(response.status,200);
    const data=await response.json();
    assert.equal(data.plan.activity.reason,typeof reason === 'string' && reason.trim() ? reason : guide.buildPlan(profile,'future-portrait').activity.reason);
    assert.equal(data.generation.mode,'ai');
  }
  omitAction=true;
  const response=await post();
  assert.equal(response.status,502);
  assert.equal((await response.json()).error.code,'MODEL_RESPONSE_INVALID');
});

test('编程原文不依赖类别进入AI，具体设备动作和追问不被本地模板覆盖', async t => {
  const inputProfile = {...profile, interest:'other', interestText:'编程', resources:'basic', mobility:'seated',
    background:'虚构测试：喜欢编程，借用机构电脑在 Scratch 中做小猫转向；只愿意拍手和屏幕。没有说过缺少电脑。',
    conditions:'借用机构的电脑，只有一部拍摄手机；全程坐着，不拍账号信息。'};
  const id = 'interest-demo';
  const custom = guide.buildPlan(inputProfile, id);
  custom.title = 'Scratch 小猫转向：从积木到运行结果';
  custom.materials = ['向本人和机构确认：借用电脑可展示的 Scratch 项目，不拍账号。', '志愿者携带：一部充好电的手机，侧拍手与屏幕。', '待核实：现有设备使用是否方便，不默认缺电脑，不许诺捐赠。'];
  custom.activity.reason = '按本人愿意分享的 Scratch 操作组织一小步演示。';
  custom.activity.questions = ['这块转向积木改变了小猫的什么？', '你点击运行以后，小猫朝哪里了？'];
  custom.shots[2].action = '侧后方近景拍拖动转向积木的手，再从屏幕侧前方拍点击运行后小猫的朝向；避开账号，不要求重做。';
  custom.preflight = ['先确认本人参与意愿和素材使用授权，可以随时拒绝或停止。', '另行核实监护人的拍摄授权。', '检查并避开屏幕姓名和账号信息。', '全程坐姿，无需起身。', `核对限制：${inputProfile.conditions}`];
  custom.gaps = ['尚无历史或前后记录，不下改善结论。', '还需确认 Scratch 项目的可公开范围。', '还需问清本人愿意演示哪一步。'];
  const {post} = await withServer(t, (_url, options) => {
    const input = JSON.parse(JSON.parse(options.body).messages[1].content);
    assert.equal(input.profile.interestText, '编程');
    assert.equal(input.interestContext.state, 'unclassified');
    assert.equal(input.interestContext.raw, inputProfile.background);
    assert.equal(input.selectedInteraction.id, id);
    assert.doesNotMatch(JSON.stringify(input), /兴趣未提供|兴趣待本人选择/);
    return envelope(custom);
  });
  const response = await post({profile:inputProfile, activityId:id, privacyConfirmed:true});
  assert.equal(response.status,200);
  const {plan} = await response.json();
  assert.deepEqual(plan.materials, custom.materials);
  assert.deepEqual(plan.activity.questions, custom.activity.questions);
  assert.equal(plan.activity.reason, custom.activity.reason);
  assert.equal(plan.shots[2].action, custom.shots[2].action);
  assert.deepEqual(plan.preflight, custom.preflight);
  assert.deepEqual(plan.gaps, custom.gaps);
  assert.doesNotMatch(JSON.stringify(plan), /兴趣未提供|兴趣待本人选择|原文已保留；现场/);
});

test('只补AI遗漏的必要边界；不把分类与模板问题塞进AI结果', async t => {
  const inputProfile = {...profile, interest:'unknown', background:'平时写代码', mobility:'seated', resources:'basic'};
  const custom = guide.buildPlan(inputProfile, 'interest-demo');
  custom.preflight = ['核对愿意分享的项目页面。'];
  custom.gaps = ['本人是否愿意展示操作待问。', '项目可展示范围待问。'];
  const {post} = await withServer(t, () => envelope(custom));
  const response = await post({profile:inputProfile,activityId:'interest-demo',privacyConfirmed:true});
  assert.equal(response.status,200);
  const {plan} = await response.json();
  assert.equal(plan.preflight[0], custom.preflight[0]);
  assert.match(plan.preflight.join(''), /监护人.*授权/);
  assert.match(plan.preflight.join(''), /坐姿.*不要求起身/);
  assert.match(plan.gaps.join(''), /尚无救助前后记录/);
  assert.doesNotMatch(JSON.stringify({preflight:plan.preflight,gaps:plan.gaps}), /兴趣未提供|先确认“平时写代码”|家庭背景为人工输入/);
});

test('其他兴趣必填具体文字并限制长度类型；旧请求不要求新字段', async t => {
  let calls=0;
  const {post}=await withServer(t, () => {calls++; return envelope(guide.buildPlan(profile));});
  for(const interestText of ['', ' ', 'a'.repeat(121), {topic:'编程'}]) {
    const response=await post({...validBody(),profile:{...profile,interest:'other',interestText}});
    assert.equal(response.status,400);
  }
  assert.equal(calls,0);
  assert.equal((await post()).status,200);
});

test('跨站请求、缺令牌、错误类型及过大请求不会调用模型', async t => {
  const {base,post}=await withServer(t,()=>{throw new Error('must not call');});
  assert.equal((await post(validBody(),{'X-Workbench-Token':''})).status,403);
  assert.equal((await post(validBody(),{Origin:'https://other.invalid'})).status,403);
  assert.equal((await post(validBody(),{'Content-Type':'text/plain'})).status,415);
  assert.equal((await post({...validBody(),extra:'x'.repeat(17000)})).status,413);
  const status = await new Promise((resolve,reject) => {
    const request = http.get(base+'/api/health',{headers:{Host:'evil.invalid'}},response=>{response.resume();resolve(response.statusCode);});
    request.on('error',reject);
  });
  assert.equal(status,403);
});

test('未配置时明确返回503，不把规则结果伪装成AI', async t => {
  const {post,health}=await withServer(t,()=>{throw new Error('must not call');},{configured:false});
  assert.equal(health.modelConfigured,false);
  const r=await post(); assert.equal(r.status,503); assert.equal((await r.json()).error.code,'MODEL_NOT_CONFIGURED');
});

for(const [upstream,status,code] of [[401,502,'MODEL_AUTH_FAILED'],[402,502,'MODEL_QUOTA'],[429,503,'MODEL_RATE_LIMIT'],[500,502,'MODEL_UNAVAILABLE']]) {
  test(`模型HTTP ${upstream}转为可理解错误且不回传上游正文`, async t => {
    const {post}=await withServer(t,async()=>new Response('PRIVATE_UPSTREAM_RESPONSE',{status:upstream}));
    const r=await post(); assert.equal(r.status,status); const body=await r.text(); assert.ok(body.includes(code)); assert.ok(!body.includes('PRIVATE_UPSTREAM'));
  });
}

test('模型空白、截断、坏结构及错误互动均不通过校验', async t => {
  let mode=0;
  const {post}=await withServer(t,async()=>{
    const p=guide.buildPlan(profile,'future-portrait');
    if(mode===0) return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:'   '}}]}));
    if(mode===1) return new Response(JSON.stringify({choices:[{finish_reason:'length',message:{content:JSON.stringify(p)}}]}));
    if(mode===2) p.shots=[];
    if(mode===3) p.activity.id='student-place';
    return envelope(p);
  });
  for(mode=0;mode<4;mode++) {const r=await post();assert.equal(r.status,502);assert.equal((await r.json()).error.code,'MODEL_RESPONSE_INVALID');}
});

test('超时和并发上限有实际反馈', async t => {
  const {post}=await withServer(t,async(_url,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  }),{...config,timeoutMs:80});
  const first=post(); const second=post();
  await new Promise(resolve=>setTimeout(resolve,15));
  const third=await post(); assert.equal(third.status,429);
  const responses=await Promise.all([first,second]);
  assert.ok(responses.every(response=>response.status===504));
});

test('仅允许HTTPS远程接口或本地HTTP，不接受带凭据的URL', () => {
  const env={OPENAI_API_KEY:'test',OPENAI_MODEL:'test',OPENAI_BASE_URL:'https://api.deepseek.com'};
  assert.equal(modelConfig(env).url,'https://api.deepseek.com/chat/completions');
  assert.equal(modelConfig({...env,OPENAI_BASE_URL:'http://remote.invalid'}).configured,false);
  assert.equal(modelConfig({...env,OPENAI_BASE_URL:'https://user:pass@remote.invalid'}).configured,false);
  assert.equal(modelConfig({...env,OPENAI_BASE_URL:'http://127.0.0.1:11434/v1'}).configured,true);
});

test('模型配置保留默认模型，并去除可选模型的空项与重复项', () => {
  const env={OPENAI_API_KEY:'test',OPENAI_MODEL:'default-model',OPENAI_BASE_URL:'https://model.invalid/v1'};
  assert.deepEqual(modelConfig(env).models,['default-model']);
  assert.deepEqual(modelConfig({...env,OPENAI_MODELS:' alt-model, default-model,alt-model, , third-model '}).models,['default-model','alt-model','third-model']);
});

test('选择模型传到上游并标明结果来源；未知模型和错误类型不会调用上游', async t => {
  const sent=[];
  const {post,health}=await withServer(t,async(_url,options)=>{
    sent.push(JSON.parse(options.body).model);
    return envelope(guide.buildPlan(profile,'future-portrait'));
  },{...config,models:['test-model','alternative-model']});
  assert.deepEqual(health.models,['test-model','alternative-model']);
  assert.equal(health.model,'test-model');
  for (const model of [undefined,'alternative-model']) {
    const response=await post({...validBody(),...(model ? {model} : {})});
    assert.equal(response.status,200);
    assert.equal((await response.json()).generation.model,model || 'test-model');
  }
  for(const model of ['unconfigured-model','',null,{},['test-model']]) {
    const response=await post({...validBody(),model});
    assert.equal(response.status,400);
    assert.equal((await response.json()).error.code,'MODEL_NOT_ALLOWED');
  }
  assert.deepEqual(sent,['test-model','alternative-model']);
});
