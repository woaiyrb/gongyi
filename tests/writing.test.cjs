const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {createServer}=require('../server/index.cjs');
const config={configured:true,apiKey:'PRIVATE_TEST_KEY',model:'default',models:['default','alternate'],url:'https://model.invalid/chat/completions',timeoutMs:1000};
const source={id:'m-record1',name:'植物.mp4 00:12',content:'本人指着叶脉说：“叶子的线像小路。”',authorized:true};
const body=()=>({outputType:'copy',title:'',brief:'温和的短视频口播',materials:[source],privacyConfirmed:true,model:'alternate',context:{background:'DO_NOT_SEND_BACKGROUND',plan:{title:'DO_NOT_SEND_PLAN',summary:'待拍',shots:[]}}});
const draft=()=>({title:'看见叶子的线',sections:[{heading:'口播',text:'叶子的线，像一条条小路。',sourceIds:['m-record1']},{heading:'字幕',text:'看见叶脉，也听见本人的观察。',sourceIds:['m-record1']}],gaps:['公开范围需再次确认。']});
async function setup(t,fetchImpl,localConfig=config){const server=createServer({config:localConfig,fetchImpl});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});const base=`http://127.0.0.1:${server.address().port}`;const health=await fetch(base+'/api/health').then(r=>r.json());return (input=body(),headers={})=>fetch(base+'/api/writing',{method:'POST',headers:{'Content-Type':'application/json','X-Workbench-Token':health.csrfToken,...headers},body:JSON.stringify(input)});}
const envelope=value=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}]}));
test('宣传文案只发确认的实际记录，不把拍摄建议和旧背景当事实；所选模型与来源返回',async t=>{
 let sent;
 const post=await setup(t,async(_url,options)=>{sent=JSON.parse(options.body);return envelope(draft());});
 const response=await post({...body(),privateTraining:'DO_NOT_SEND_SECRET'});assert.equal(response.status,200);const result=await response.json();
 assert.equal(sent.model,'alternate');assert.equal(result.generation.model,'alternate');assert.deepEqual(result.sources,[{id:source.id,name:source.name,type:'record',content:source.content}]);assert.deepEqual(result.draft,draft());assert.doesNotMatch(JSON.stringify(sent),/DO_NOT_SEND|音乐课/);assert.doesNotMatch(JSON.stringify(result),/PRIVATE_TEST_KEY/);
});
test('拍摄脚本接收本次背景和待执行镜头，来源类型区分事实记录',async t=>{
 const post=await setup(t,async(_url,options)=>{const input=JSON.parse(JSON.parse(options.body).messages[1].content);assert.equal(input.outputType,'script');assert.deepEqual(input.sources.map(s=>s.type),['background','proposal','proposal']);const value=draft();value.sections.forEach(s=>s.sourceIds=['shot-detail']);return envelope(value);});
 const response=await post({outputType:'script',materials:[],privacyConfirmed:true,context:{background:'喜欢编程',plan:{title:'小猫转向',summary:'拟拍Scratch',shots:[{id:'detail',title:'操作',framing:'侧拍',action:'如果愿意，演示积木',prompt:'愿意演示吗？'}]}}});assert.equal(response.status,200);
});
test('缺记录、未授权、重复编号及不合法输入不会调用模型',async t=>{
 let calls=0;const post=await setup(t,()=>{calls++;return envelope(draft());});
 const invalid=[{...body(),materials:[]},{...body(),materials:[{...source,authorized:false}]},{...body(),materials:[source,source]},{...body(),materials:[{...source,content:''}]},{...body(),materials:[{...source,id:'plan'}]},{...body(),materials:[{...source,content:'x'.repeat(4001)}]},{...body(),privacyConfirmed:false},{...body(),outputType:'unknown'}];
 for(const input of invalid)assert.equal((await post(input)).status,400);assert.equal(calls,0);
});
test('不认识的引用和损坏的文稿拒绝返回，不能伪装有依据',async t=>{
 let mode=0;const post=await setup(t,()=>{const value=draft();if(mode===0)value.sections[0].sourceIds=['unknown'];if(mode===1)value.sections=[];if(mode===2)value.sections[0].text='';if(mode===3)value.sections[0].sourceIds=[];return envelope(value);});
 for(mode=0;mode<4;mode++){const response=await post();assert.equal(response.status,502);assert.equal((await response.json()).error.code,'WRITING_RESPONSE_INVALID');}
});
test('文稿接口继承令牌、跨站与模型白名单，无模型时明确失败',async t=>{
 let calls=0;const post=await setup(t,()=>{calls++;return envelope(draft());});assert.equal((await post(body(),{'X-Workbench-Token':''})).status,403);assert.equal((await post(body(),{Origin:'https://other.invalid'})).status,403);assert.equal((await post({...body(),model:'unknown'})).status,400);assert.equal(calls,0);
 const offline=await setup(t,()=>{throw new Error('must not call');},{configured:false});assert.equal((await offline()).status,503);
});
