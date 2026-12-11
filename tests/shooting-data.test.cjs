const test = require('node:test');
const assert = require('node:assert/strict');
require('../examples/shooting-data.js');
const { recommend, buildPlan } = globalThis.ShootingGuide;
const student = { audience: 'student', stage: 'primary', temperament: 'unknown', interest: 'drawing', mobility: 'free', resources: 'paper', history: 'none' };

test('助残及自定义项目使用中性互动，不默认年龄、障碍或行动限制', () => {
  for (const audience of ['disability','general']) {
    const p = {...student,audience,ageGroup:'adult',projectName:audience==='general'?'社区互助':'',interest:'other',interestText:'摄影',mobility:'free',background:'本人喜欢摄影，选择用文字交流，活动范围可走动。'};
    const options = recommend(p);
    assert.equal(options.length,3);
    assert.ok(options.every(item=>item.audience==='person'));
    const plan = buildPlan(p);
    assert.match(plan.title,audience==='general'?/社区互助/:/助残/);
    assert.doesNotMatch(plan.title+plan.shots[3].title,/孩子|老人|助老/);
    assert.ok(!plan.activity.steps.some(step=>/全程原位进行|全程坐着/.test(step)));
    assert.match(plan.preflight.join(''),/沟通方式|文字|手势/);
  }
});

test('本次话题以具体原文为准，绘画选项不再进入编程理由', () => {
  const p = {...student, interestText:'编程', background:'喜欢编程，使用旧笔记本。'};
  const context = globalThis.ShootingGuide.interestContext(p);
  assert.equal(context.value, 'other');
  assert.match(globalThis.ShootingGuide.interestSummary(context), /页面选了.*画画.*编程.*这次按.*编程/);
  for (const item of recommend(p)) assert.doesNotMatch(item.reason, /绘画|画画|预设|未归|本次兴趣|已记录/);
  assert.equal(recommend(p)[0].id, 'interest-demo');
  assert.equal(recommend(p)[0].title, '做一回兴趣小老师');
});

test('手工选项与同义原文一致时不显示冲突，三张卡不复述共同资料', () => {
  const p = {...student, audience:'elder', interest:'craft', interestText:'手作', background:'老人喜欢手工，愿意讲编织。', mobility:'seated'};
  const context = globalThis.ShootingGuide.interestContext(p);
  assert.equal(context.needsTopicConfirmation, false);
  const summary = globalThis.ShootingGuide.interestSummary(context);
  assert.doesNotMatch(summary, /页面选了|不一致|预设|冲突|核对本次话题/);
  const options = recommend(p);
  assert.equal(new Set(options.map(item => item.reason)).size, 3);
  assert.ok(options.every(item => !item.reason.includes(summary)));
});

test('自由兴趣区分未填写、已记录未归类和已归类，编程不退回未提供', () => {
  const {interestContext} = globalThis.ShootingGuide;
  assert.equal(interestContext({}).state, 'missing');
  assert.equal(interestContext(student).state, 'classified');
  for (const background of ['喜欢编程', '痴迷编程', '擅长编程', '平时写代码', '编程', '喜欢下棋', '喜欢养花', '喜欢拼乐高']) {
    const p = {...student, interest:'unknown', background, mobility:'seated', resources:'basic'};
    const context = interestContext(p);
    assert.equal(context.state, 'unclassified', background);
    assert.equal(context.raw, background);
    assert.equal(recommend(p)[0].id, 'interest-demo');
    const plan = buildPlan(p);
    assert.doesNotMatch(JSON.stringify(plan), /兴趣未提供|兴趣待本人选择/);
    assert.ok(plan.materials.length >= 3);
    assert.ok(plan.shots.every(shot => shot.action && shot.framing && shot.prompt));
    assert.match(plan.activity.steps.join(''), /不要求起身/);
    assert.ok(plan.summary.includes(background));
  }
});

test('具体兴趣与类别、背景原文同时保留，有差异时说明本次按原文准备', () => {
  const input = {...student, interest:'craft', interestText:'编程', background:'平时写代码，愿意展示一个小程序。'};
  const context = globalThis.ShootingGuide.interestContext(input);
  assert.equal(context.selection, 'craft');
  assert.equal(context.topic, '编程');
  assert.equal(context.raw, input.background);
  assert.equal(recommend({...input, temperament:'quiet'})[0].id, 'interest-demo');
  assert.match(globalThis.ShootingGuide.interestSummary(context), /页面选了.*手工.*这次按.*编程/);
  assert.ok(buildPlan(input).summary.includes('编程'));
});

test('经济困难与设备缺失不能推断成兴趣，原文保留给AI核对', () => {
  const background = '孩子家境困难，帮忙照护家人，没有电脑。';
  const p = {...student, interest:'unknown', background};
  const context = globalThis.ShootingGuide.interestContext(p);
  assert.equal(context.raw, background);
  assert.equal(context.topic, '');
  assert.equal(context.value, 'unknown');
  assert.doesNotMatch(JSON.stringify(buildPlan(p)), /兴趣未提供/);
  const programming = {...p, background:'喜欢编程，没有电脑。'};
  assert.equal(recommend(programming)[0].id, 'interest-demo');
  assert.doesNotMatch(buildPlan(programming).materials.join(''), /携带.*电脑|已有电脑|缺少电脑.*捐赠/);
});

test('助学绘画资料会推荐绘画活动，且每条都有可执行说明', () => {
  const items = recommend(student);
  assert.equal(items.length, 3);
  assert.equal(items[0].id, 'future-portrait');
  for (const item of items) {
    assert.ok(item.steps.length >= 3 && item.reason && item.prompt && item.fallback && item.duration);
  }
});

test('只在背景填绘画也参与匹配，并把准备、手部与纸面和具体需要写进清单', () => {
  const profile = { ...student, interest: 'unknown', background: '虚构测试：孩子喜欢画画，喜欢画植物。' };
  const options = recommend(profile);
  assert.equal(options[0].id, 'future-portrait');
  assert.equal(globalThis.ShootingGuide.interestContext(profile).source, 'background');
  assert.match(globalThis.ShootingGuide.interestSummary(globalThis.ShootingGuide.interestContext(profile)), /从背景里记下/);
  const plan = buildPlan(profile);
  assert.ok(plan.materials.some(item => /纸.*笔/.test(item)));
  assert.ok(plan.materials.some(item => /规格和数量/.test(item)));
  assert.match(plan.shots[2].action, /握笔的手.*笔尖.*线条/);
  assert.match(plan.shots[4].prompt, /哪些纸和笔.*不顺手/);
  assert.doesNotMatch(plan.activity.title, /未来|画家/);
});

test('否定、家人、过去、不确定和参考文字不被当作本人兴趣', () => {
  for (const background of ['孩子不喜欢画画。', '妈妈喜欢画画。', '孩子以前喜欢画画。', '孩子可能喜欢画画。', '希望孩子学画画。', '孩子喜欢画画和唱歌。', '孩子兴趣待确认。']) {
    assert.equal(globalThis.ShootingGuide.interestContext({ ...student, interest: 'unknown', background }).value, 'unknown', background);
  }
  const input = { ...student, interest: 'unknown', reference: '喜欢画画', background: '兴趣待确认。' };
  assert.equal(globalThis.ShootingGuide.interestContext(input).value, 'unknown');
  const resolved = globalThis.ShootingGuide.interestContext({ ...input, interest: 'music', background: '喜欢画画。' });
  assert.equal(resolved.value, 'drawing');
  assert.equal(resolved.selection, 'music');
});

test('背景有兴趣仍不能越过资源和行动限制；无画材用聊天或旧画的条件邀请', () => {
  for (const resources of ['unknown', 'basic']) {
    const p = { ...student, interest: 'unknown', resources, mobility: 'seated', background: '孩子喜欢画画。' };
    const options = recommend(p);
    assert.ok(options.every(item => !item.paper && !item.outside));
    const plan = buildPlan(p);
    assert.notEqual(plan.activity.id, 'future-portrait');
    assert.match(plan.activity.steps.join(''), /不要求起身/);
    assert.match(plan.activity.steps.join(''), /纸笔未确认.*没有就只聊/);
    assert.match(plan.shots[2].action, /没有作品就口述/);
    assert.match(plan.materials[0], /不安排现场作画/);
  }
});

test('老人和高中生的绘画兴趣也能匹配；老人不被安排儿童话题', () => {
  const high = buildPlan({ ...student, stage: 'high' });
  assert.equal(high.activity.id, 'future-portrait');
  assert.ok(high.activity.steps.some(step => step.includes('共同创作者')));
  const elder = buildPlan({ ...student, audience: 'elder', interest: 'unknown', background: '本人喜欢画画。', mobility: 'seated' });
  assert.equal(elder.activity.id, 'elder-skill');
  assert.match(elder.shots[1].framing, /坐姿/);
  assert.doesNotMatch(elder.activity.steps.join(''), /孩子|小学/);
});

test('现场条件可自由补充，明确限制收紧选择并进入准备单', () => {
  const conditions = '有铅笔、旧画和小桌子，没有彩笔；只能室内拍，没有支架。';
  const p = { ...student, conditions };
  assert.ok(recommend(p).every(item => !item.outside));
  assert.ok(buildPlan(p).materials.some(item => item.includes(conditions)));
  const seated = { ...student, conditions: '只能坐着交流，没有纸笔。' };
  assert.ok(recommend(seated).every(item => !item.outside && !item.paper));
  assert.match(buildPlan(seated).shots[1].framing, /坐姿/);
  const confirmed = { ...student, resources: 'unknown', conditions: '有画纸和铅笔。' };
  assert.equal(buildPlan(confirmed).activity.id, 'future-portrait');
  assert.equal(buildPlan({ ...confirmed, conditions:'有画纸和铅笔，没有彩笔；只能室内拍。' }).activity.id, 'future-portrait');
  for (const conditions of ['想买纸笔', '可带纸笔', '纸笔待确认', '如果有纸笔就画画']) {
    assert.notEqual(buildPlan({ ...student, resources:'unknown', conditions }).activity.id, 'future-portrait');
  }
});

test('没有纸笔时排除绘画活动，原选择也不能绕过条件', () => {
  const profile = { ...student, resources: 'basic' };
  assert.ok(recommend(profile).every(item => !item.paper));
  assert.notEqual(buildPlan(profile, 'future-portrait').activity.id, 'future-portrait');
});

test('行动限制从候选到清单均生效，兴趣展示有坐姿替代', () => {
  for (const mobility of ['home', 'seated']) {
    const profile = { ...student, interest: 'sport', mobility };
    const items = recommend(profile);
    assert.ok(items.every(item => !item.outside));
    assert.ok(items.some(item => item.id === 'interest-demo'));
    const plan = buildPlan(profile, 'student-place');
    assert.notEqual(plan.activity.id, 'student-place');
    assert.match(plan.shots.find(item => item.id === 'activity').framing, mobility === 'seated' ? /坐姿/ : /室内/);
    if (mobility === 'seated') assert.ok(items.every(item => item.steps.some(step => step.includes('不要求起身'))));
  }
});

test('安静的孩子得到低压力互动，高中阶段有自主规划', () => {
  const quiet = recommend({ ...student, temperament: 'quiet', resources: 'basic', interest: 'daily' });
  assert.ok(quiet[0].quiet);
  assert.match(quiet[0].steps.join(''), /允许沉默/);
  assert.match(quiet[0].prompt, /不用马上回答/);
  const older = recommend({ ...student, stage: 'high', interest: 'daily' });
  assert.equal(older[0].id, 'ideal-day');
});

test('助老输出人生经历与环境细节，不混入儿童活动', () => {
  const profile = { ...student, audience: 'elder', interest: 'craft', mobility: 'seated' };
  const items = recommend(profile);
  assert.ok(items.every(item => item.audience === 'elder'));
  const plan = buildPlan(profile, items[0].id);
  assert.match(plan.title, /助老/);
  assert.match(plan.shots.find(item => item.id === 'detail').action, /居住环境/);
  assert.ok(plan.shots.some(item => item.action.includes('志愿者在画外')));
});

test('无历史素材只提出回访，已有素材仍要求核实', () => {
  const none = buildPlan(student);
  assert.match(none.followup, /仅保留回访问题/);
  assert.ok(none.gaps.some(gap => gap.includes('尚无救助前后记录')));
  const available = buildPlan({ ...student, history: 'available' });
  assert.match(available.followup, /先核实已有记录/);
  assert.ok(available.gaps.some(gap => gap.includes('不能仅凭勾选认定成效')));
});

test('手动家庭资料和参考记录标为待核实，不伪造拍摄结果', () => {
  const plan = buildPlan({ ...student, background: '希望有安静的阅读角', reference: '手动参考：从兴趣互动开场' });
  assert.match(plan.shots.find(item => item.id === 'need').action, /仅供核对.*阅读角/);
  assert.ok(plan.gaps.some(gap => gap.includes('不代表已抓取')));
  assert.match(plan.summary, /拍摄计划/);
  assert.equal(plan.shots.length, 6);
  assert.ok(plan.shots.every(shot => shot.framing && shot.action && shot.prompt && shot.duration && shot.source));
});

test('不完整或过期资料安全回退且结果不污染下一次推荐', () => {
  assert.equal(recommend(null).length, 3);
  const items = recommend(student);
  items[0].steps.push('外部误改');
  assert.ok(!recommend(student)[0].steps.includes('外部误改'));
  const plan = buildPlan({ audience: 'elder', mobility: 'invalid' }, 'student-place');
  assert.equal(plan.activity.audience, 'elder');
  assert.match(plan.shots[1].framing, /待确认/);
});

test('真实资料缺项保持未知，推荐不虚构兴趣或活动能力', () => {
  const profile = { audience: 'student', stage: 'unknown', interest: 'unknown', mobility: 'unknown', resources: 'unknown', temperament: 'unknown' };
  const options = recommend(profile);
  assert.equal(options.length, 3);
  assert.ok(options.every(item => !item.paper && !item.outside));
  assert.match(globalThis.ShootingGuide.interestSummary(globalThis.ShootingGuide.interestContext(profile)), /兴趣尚未填写/);
  assert.ok(options.every(item => item.steps.some(step => /活动范围.*确认/.test(step))));
  const plan = buildPlan(profile);
  assert.match(plan.summary, /就读阶段待确认.*兴趣尚未填写/);
  assert.ok(!plan.activity.steps.join('').includes('高中阶段'));
  assert.ok(plan.gaps.some(item => item.includes('道具待确认')));
  assert.ok(plan.gaps.some(item => item.includes('表达习惯未确认')));
});

test('所有活动包含递进追问和交接检查，高中不会拿到小学限定活动', () => {
  for (const audience of ['student', 'elder']) {
    for (const stage of ['primary', 'middle', 'high']) {
      for (const mobility of ['free', 'home', 'seated']) {
        for (const resources of ['basic', 'paper']) {
          const p = { ...student, audience, stage, mobility, resources };
          const options = recommend(p);
          assert.equal(options.length, 3);
          for (const activity of options) {
            assert.ok(activity.questions.length >= 3);
            assert.ok(!activity.stages || activity.stages.includes(stage));
          }
          const plan = buildPlan(p);
          assert.ok(plan.qualityChecks.length >= 5 && plan.handoff.length >= 4);
        }
      }
    }
  }
});
