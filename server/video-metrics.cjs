'use strict';
const {ApiError}=require('./generator.cjs');
const {normalizeCandidate,number}=require('./videos.cjs');

// Read the work's counters from its public player, using a fresh browser context.
// No account, stored cookies, private API, media download or verification bypass.
async function readVideoMetrics(input,options={}){
  if(!Array.isArray(input?.urls)||!input.urls.length||input.urls.length>6)throw new ApiError(400,'INVALID_VIDEO_METRICS','每次核对1–6个抖音作品。');
  const rows=[...new Set(input.urls)].map(url=>normalizeCandidate({url}));
  if(rows.some(row=>!row.embedUrl))throw new ApiError(400,'UNSUPPORTED_VIDEO_METRICS','当前只能读取抖音公开播放器中的作品指标。');
  let browser;
  try{browser=await (options.chromium||require('playwright-core').chromium).launch({channel:'msedge',headless:true,timeout:15000});}
  catch{throw new ApiError(503,'VIDEO_BROWSER_UNAVAILABLE','读取公开热度需要本机Edge浏览器；视频仍可直接播放。');}
  const abort=()=>{void browser.close().catch(()=>{});};
  options.signal?.addEventListener('abort',abort,{once:true});
  const results=[];
  try{
    if(options.signal?.aborted)throw new Error('已取消');
    const context=await browser.newContext({locale:'zh-CN'});
    for(let index=0;index<rows.length;index+=2){
      await Promise.all(rows.slice(index,index+2).map(async row=>{
        let page;
        try{
          page=await context.newPage();
          await page.goto(row.embedUrl,{waitUntil:'domcontentloaded',timeout:12000});
          await page.waitForFunction(()=>{const title=document.querySelector('.video-desc')?.textContent?.trim();const count=document.querySelector('.digg > span')?.textContent?.trim();return title&&count&&count!=='--';},null,{timeout:10000});
          const displayed=await page.evaluate(()=>({title:document.querySelector('.video-desc')?.textContent?.trim(),author:document.querySelector('.video-title')?.textContent?.trim(),likes:document.querySelector('.digg > span')?.textContent?.trim(),comments:document.querySelector('.comment > span')?.textContent?.trim(),saves:document.querySelector('.collect > span')?.textContent?.trim(),followers:[...document.querySelectorAll('.fans-and-like > div')].find(el=>/^粉丝/.test(el.textContent.trim()))?.querySelector('.number')?.textContent?.trim()}));
          const metrics={views:null,likes:number(displayed.likes),comments:number(displayed.comments),shares:null,saves:number(displayed.saves),followers:number(displayed.followers),baselineViews:null,baselineCount:null};
          if(metrics.likes===null)throw new Error('未显示作品点赞数');
          results.push({url:row.url,metrics,author:displayed.author,title:displayed.title,displayed,status:'checked',checkedAt:new Date().toISOString(),metricsSource:'抖音公开播放器：本作品计数与当前粉丝（可能取整）；非作者总获赞'});
        }catch{results.push({url:row.url,status:'unavailable',message:'此作品的公开热度暂未读到，可直接播放核对；未估算指标。',checkedAt:new Date().toISOString()});}
        finally{await page?.close().catch(()=>{});}
      }));
      if(options.signal?.aborted)break;
    }
    return {results};
  }finally{options.signal?.removeEventListener('abort',abort);await browser.close().catch(()=>{});}
}
module.exports={readVideoMetrics};
