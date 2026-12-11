'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {searchVideos,normalizeCandidate,platformOf,number,parsePublicVideos}=require('../server/videos.cjs');
const resultPage='<html><li><a data-mdurl="https://www.douyin.com/video/123456789?from=360box"><img data-src="https://so.360tres.com/test.jpg"><span class="g-mask-block">00:44</span></a><a class="mh-title" data-mdurl="https://www.douyin.com/video/123456789?from=360box"><em>助残</em>摄影分享 公益活动</a></li><li><a href="https://unrelated.example/">助残</a></li></html>';
test('候选保留来源，未取得指标为空，支持中文计数且拒绝其他地址',()=>{
  const entry=normalizeCandidate({url:'https://www.douyin.com/video/123456789',metrics:{likes:'1.2万',views:''}});
  assert.equal(entry.metrics.views,null);assert.equal(entry.metrics.likes,12000);assert.equal(entry.status,'candidate');
  assert.equal(number('1.5亿'),150000000);assert.equal(number('unknown'),null);
  assert.equal(number('92.5w'),925000);assert.equal(number('16.0W'),160000);assert.equal(number('分享'),null);
  assert.equal(entry.embedUrl,'https://open.douyin.com/player/video?vid=123456789&autoplay=0');
  for(const url of ['http://127.0.0.1','https://www.douyin.com.evil.test/video/123','https://u:p@www.douyin.com/video/123','https://www.douyin.com/search/test','https://www.douyin.com:8080/video/123','https://www.douyin.com/video/123/evil'])assert.equal(platformOf(url),null);
});
test('批量公开检索过滤无关与重复结果，不取得原片或编造指标',async()=>{
  let calls=0;
  const fetchImpl=async url=>{calls++;assert.ok(url.startsWith('https://www.so.com/s?q='));return new Response(resultPage);};
  const result=await searchVideos({keywords:'助残,公益',platforms:['douyin']},{fetchImpl});
  assert.equal(calls,2);assert.equal(result.candidates.length,1);assert.equal(result.candidates[0].metrics.likes,null);assert.equal(result.reports.length,2);assert.equal(result.candidates[0].url,'https://www.douyin.com/video/123456789');
  assert.equal(result.candidates[0].title,'助残摄影分享 公益活动');assert.equal(result.candidates[0].duration,'00:44');assert.equal(result.candidates[0].thumbnail,'https://so.360tres.com/test.jpg');
});
test('检索遇验证或空结果时保留具体失败记录，不创建虚构候选',async()=>{
  const result=await searchVideos({keywords:'公益',platforms:['xiaohongshu','channels']},{fetchImpl:async()=>new Response('<html>请输入验证码</html>')});
  assert.equal(result.candidates.length,0);assert.equal(result.reports.length,2);assert.ok(result.reports.every(row=>row.status==='unavailable'));
});
test('跟随检索地区跳转，但拒绝非检索域名跳转',async()=>{
  let calls=0;
  const good=await searchVideos({keywords:'公益',platforms:['douyin']},{fetchImpl:async url=>{calls++;return calls===1?new Response(null,{status:302,headers:{location:'https://www.so.com/s?q=test'}}):new Response('<html></html>');}});
  assert.equal(calls,2);assert.equal(good.reports[0].status,'empty');
  const blocked=await searchVideos({keywords:'公益',platforms:['douyin']},{fetchImpl:async()=>new Response(null,{status:302,headers:{location:'https://127.0.0.1/private'}})});
  assert.equal(blocked.reports[0].status,'unavailable');
});
test('检索结果按平台和关键词过滤，封面不允许任意地址，导入不信任播放器地址',()=>{
  assert.equal(parsePublicVideos(resultPage,'xiaohongshu','助残').length,0);
  assert.equal(parsePublicVideos(resultPage,'douyin','编程').length,0);
  const row=normalizeCandidate({url:'https://www.douyin.com/video/123',embedUrl:'https://evil.test',thumbnail:'https://evil.test/pixel'});
  assert.equal(row.thumbnail,'');assert.ok(row.embedUrl.startsWith('https://open.douyin.com/'));
  assert.throws(()=>normalizeCandidate(null),error=>error.code==='INVALID_VIDEO');
});
