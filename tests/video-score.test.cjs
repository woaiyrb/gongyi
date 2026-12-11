'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const score=require('../examples/video-score.js');
const {normalizeCandidate}=require('../server/videos.cjs');
function sample(id=1,overrides={}){return {url:'https://www.douyin.com/video/'+id,platform:'douyin',metrics:{views:100000,followers:10000,likes:5000,comments:500,shares:1000,saves:300,baselineViews:20000,baselineCount:30,...overrides},learning:{transferability:0.8,reason:'虚构测试：普通人也可复用过程与细节。'}};}
test('同样题材的小号相对表现可以高于大号，不再按点赞总量默认排序',()=>{
 const big=sample(1,{likes:100000,followers:10000000}),small=sample(2,{likes:5000,followers:10000});
 const rows=[big,small],ratings=score.evaluatePool(rows);
 const sorted=rows.map((row,index)=>({row,rating:ratings[index]})).sort((a,b)=>score.compare(a,b));
 assert.equal(sorted[0].row.url,small.url);assert.equal(ratings[0].proxy,100000/10001000);assert.equal(ratings[1].proxy,5000/11000);
 assert.equal(ratings[0].promising,false);assert.equal(ratings[1].promising,true);
 assert.ok(score.compare(sorted[0],sorted[1],'likes')>0);
});
test('小样本账号平滑且要求最少点赞，未知与零不混淆',()=>{
 const rating=score.evaluatePool([sample(1,{likes:1,followers:1})])[0];assert.ok(rating.proxy<0.001);assert.equal(rating.promising,false);
 assert.equal(score.indicators(sample(1,{followers:null})).proxy,null);assert.equal(score.indicators(sample(1,{likes:0,followers:0})).proxy,0);
 assert.equal(score.indicators(sample(1,{views:0,followers:0,baselineViews:0})).E,null);
});
test('R/X/E/Q沿用原公式，完整指标缺任一项均不出假分',()=>{
 const item=sample(),i=score.indicators(item);assert.equal(i.R,5);assert.equal(i.X,10);assert.equal(i.E,(2000+100+250+45)/100000);assert.equal(i.Q,1000/5001);
 for(const field of ['views','followers','likes','comments','shares','saves','baselineViews','baselineCount']){const rows=Array.from({length:5},(_,index)=>sample(index+1));rows[0].metrics[field]=null;const r=score.evaluatePool(rows)[0];assert.equal(r.score,null,field);assert.ok(r.missing.length>0,field);}
 const noH=sample();delete noH.learning;assert.ok(score.indicators(noH).missing.some(text=>text.includes('可借鉴程度')));
 const noReason=sample();noReason.learning.reason='';assert.equal(score.indicators(noReason).complete,false);
});
test('少于5条完整同平台样本不计算百分位，完整样本不用缺失者凑数',()=>{
 const rows=Array.from({length:5},(_,index)=>sample(index+1));rows[4].metrics.views=null;assert.ok(score.evaluatePool(rows).every(r=>r.score===null));
 rows[4]=sample(5);const result=score.evaluatePool(rows);assert.ok(result.every(r=>r.score===53));assert.equal(result[0].poolSize,5);assert.match(result[0].confidence,/样本较少/);
 assert.equal(score.percentile(7,[7,7,7,7,7]),0.5);
});
test('不同平台分池，排序可复现，分位并列使用平均秩',()=>{
 const rows=Array.from({length:5},(_,index)=>sample(index+1,{views:10000*(index+1),likes:1000*(index+1),comments:100*(index+1),shares:200*index,saves:100*index,baselineViews:10000,followers:10000}));
 const other={...sample(9,{views:1e9}),platform:'channels'};
 const result=score.evaluatePool([...rows,other]);assert.equal(result[5].score,null);assert.equal(result[0].poolSize,5);assert.equal(result[4].percentiles.R,1);assert.equal(result[0].percentiles.R,0);
 const reversed=score.evaluatePool([...rows].reverse());assert.deepEqual(result.slice(0,5).map(r=>r.score),reversed.reverse().map(r=>r.score));
 assert.equal(result[4].verdict,'值得拆解');assert.ok(result[4].score>=75);
});
test('高分仍须R和可借鉴程度门槛，不凭异常比例认定买量',()=>{
 const rows=Array.from({length:5},(_,index)=>sample(index+1,{views:10000*(index+1),likes:1000*(index+1),comments:100*(index+1),shares:200*index,saves:100*index,baselineViews:100000,followers:10000}));
 assert.notEqual(score.evaluatePool(rows)[4].verdict,'值得拆解');
 rows[4].learning.transferability=0.2;assert.equal(score.evaluatePool(rows)[4].verdict,'可借鉴程度较低');
 const caution=score.indicators(sample(9,{views:1e8,likes:1000}));assert.match(caution.cautions.join(''),/不能据此认定刷量/);
});
test('JSON导入保留评分指标与观看后H，不接受注入的现成分数或无效数',()=>{
 const row=normalizeCandidate({...sample(),score:100,metrics:{followers:'4.7w',baselineViews:'2万',baselineCount:30,views:'30万',shares:'',likes:'-1'},learning:{transferability:0.7,reason:'有出处的人工观看判断'}});
 assert.equal(row.metrics.followers,47000);assert.equal(row.metrics.baselineViews,20000);assert.equal(row.metrics.baselineCount,30);assert.equal(row.metrics.shares,null);assert.equal(row.metrics.likes,null);assert.equal(row.learning.transferability,0.7);assert.equal(row.score,undefined);
 assert.equal(normalizeCandidate({...sample(),learning:{transferability:2}}).learning.transferability,null);
});
