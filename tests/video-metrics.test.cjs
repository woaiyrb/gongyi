'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {once}=require('node:events');
const {readVideoMetrics}=require('../server/video-metrics.cjs');
const {createServer}=require('../server/index.cjs');
test('公开热度只访问抖音作品播放器，读取本作品计数，失败保持未知并关闭浏览器',async()=>{
 const visits=[];let closes=0;
 const chromium={launch:async options=>{assert.equal(options.channel,'msedge');return {close:async()=>closes++,newContext:async()=>({newPage:async()=>({goto:async url=>{visits.push(url);if(url.includes('vid=222'))throw Error('作品下架');},waitForFunction:async()=>{},evaluate:async()=>({title:'盲道现场',author:'@测试',likes:'92.5w',comments:'4.1w',saves:'1094',followers:'4.7w'}),close:async()=>{}})})};}};
 const result=await readVideoMetrics({urls:['https://www.douyin.com/video/111','https://www.douyin.com/video/222']},{chromium});
 assert.deepEqual(visits,['https://open.douyin.com/player/video?vid=111&autoplay=0','https://open.douyin.com/player/video?vid=222&autoplay=0']);
 const ok=result.results.find(row=>row.status==='checked');assert.equal(ok.metrics.likes,925000);assert.equal(ok.metrics.followers,47000);assert.equal(ok.metrics.baselineViews,null);assert.equal(ok.metrics.views,null);assert.equal(ok.metrics.shares,null);assert.match(ok.metricsSource,/非作者总获赞/);
 assert.equal(result.results.find(row=>row.status==='unavailable').metrics,undefined);assert.equal(closes,1);
});
test('热度核对拒绝任意地址、分享跳转与超量；缺Edge时明确反馈',async()=>{
 for(const urls of [[],Array(7).fill('https://www.douyin.com/video/111'),['https://127.0.0.1/'],['https://v.douyin.com/test/']])await assert.rejects(readVideoMetrics({urls}),error=>error.status===400);
 await assert.rejects(readVideoMetrics({urls:['https://www.douyin.com/video/111']},{chromium:{launch:async()=>{throw Error();}}}),error=>error.code==='VIDEO_BROWSER_UNAVAILABLE');
});
test('视频接口继承本机令牌与跨站保护，未授权请求不会启动浏览器',async t=>{
 let called=0;const server=createServer({videoMetricsImpl:async()=>{called++;return {results:[]};}});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
 const base='http://127.0.0.1:'+server.address().port;const health=await fetch(base+'/api/health').then(r=>r.json());
 const post=(headers={},body={urls:['https://www.douyin.com/video/111']})=>fetch(base+'/api/video-metrics',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 assert.equal((await post()).status,403);assert.equal(called,0);
 assert.equal((await post({'X-Workbench-Token':health.csrfToken,Origin:'https://evil.example'})).status,403);assert.equal(called,0);
 assert.equal((await post({'X-Workbench-Token':health.csrfToken})).status,200);assert.equal(called,1);
 const csp=(await fetch(base+'/')).headers.get('content-security-policy');assert.match(csp,/frame-src https:\/\/open\.douyin\.com;/);assert.equal(csp.includes('frame-src *'),false);
});
