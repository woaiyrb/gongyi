'use strict';
const {ApiError}=require('./generator.cjs');
const platforms={douyin:{label:'抖音',site:'douyin.com/video'},xiaohongshu:{label:'小红书',site:'xiaohongshu.com'},channels:{label:'视频号',site:'channels.weixin.qq.com'}};
function platformOf(value){
  try {
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password)return null;
    const host=url.hostname;
    if(url.port)return null;
    if(['douyin.com','www.douyin.com','v.douyin.com'].includes(host)&&(/^\/video\/\d+\/?$/.test(url.pathname)||host==='v.douyin.com'))return 'douyin';
    if(['www.xiaohongshu.com','xiaohongshu.com','xhslink.com','www.xhslink.com'].includes(host)&&(/^\/(explore|discovery\/item)\/[a-f\d]+\/?$/i.test(url.pathname)||host.endsWith('xhslink.com')))return 'xiaohongshu';
    if(['channels.weixin.qq.com','finder.video.qq.com'].includes(host))return 'channels';
  }catch{}return null;
}
function number(value){if(value===null||value===undefined||String(value).trim()==='')return null;const text=String(value).replace(/,/g,'').trim();const match=text.match(/^(\d+(?:\.\d+)?)\s*(万|亿|[wWkKmM])?$/);if(!match)return null;const multiplier=({'万':1e4,'亿':1e8,w:1e4,k:1e3,m:1e6})[(match[2]||'').toLowerCase()]||1;return Math.round(Number(match[1])*multiplier);}
function normalizeCandidate(input){
  if(!input||typeof input!=='object')throw new ApiError(400,'INVALID_VIDEO','作品数据格式不正确。');
  const platform=platformOf(input.url);if(!platform)throw new ApiError(400,'UNSUPPORTED_VIDEO_URL','请使用抖音、小红书或视频号的HTTPS作品或分享链接。');
  const observedAt=new Date().toISOString();
  const url=new URL(input.url);if(platform==='douyin'&&url.pathname.startsWith('/video/')){url.search='';url.hash='';}
  const id=platform==='douyin'?url.pathname.match(/^\/video\/(\d+)\/?$/)?.[1]:null;
  const thumbnail=/^https:\/\/so\.360tres\.com\//.test(input.thumbnail||'')?input.thumbnail:'';
  const transferability=input.learning?.transferability;
  const learning={transferability:typeof transferability==='number'&&Number.isFinite(transferability)&&transferability>=0&&transferability<=1?transferability:null,reason:String(input.learning?.reason||'').slice(0,500)};
  return {url:url.href,platform,title:String(input.title||'待打开核对标题').slice(0,240),collectedAt:observedAt,source:String(input.source||'用户导入·待核对').slice(0,200),query:String(input.query||'').slice(0,120),snippet:String(input.snippet||'').slice(0,800),thumbnail,duration:String(input.duration||'').slice(0,20),embedUrl:id?'https://open.douyin.com/player/video?vid='+id+'&autoplay=0':null,metrics:{views:number(input.metrics?.views),likes:number(input.metrics?.likes),comments:number(input.metrics?.comments),shares:number(input.metrics?.shares),saves:number(input.metrics?.saves),followers:number(input.metrics?.followers),baselineViews:number(input.metrics?.baselineViews),baselineCount:number(input.metrics?.baselineCount)},metricsSource:String(input.metricsSource||'未取得；不自动估算').slice(0,200),learning,status:'candidate',analysis:String(input.analysis||'').slice(0,2000)};
}
const decode=value=>value.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/&#(x[\da-f]+|\d+);/gi,(_,n)=>{const code=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);return code>0&&code<=0x10ffff?String.fromCodePoint(code):'';}).trim();
function parsePublicVideos(html,platform,keyword){
  const rows=[],seen=new Set();
  for(const block of html.match(/<li\b[^>]*>[\s\S]*?<\/li>/gi)||[]){
    const anchors=[...block.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
    for(const [,attrs,content] of anchors){
      const attr=name=>decode(attrs.match(new RegExp('(?:^|\\s)'+name+'=["\x27]([^"\x27]*)["\x27]','i'))?.[1]||'');
      const url=attr('data-mdurl')||attr('data-url')||attr('href');
      if(platformOf(url)!==platform)continue;
      const title=decode(content);
      if(!title||!keyword.split(/\s+/).some(term=>title.includes(term)))continue;
      const row=normalizeCandidate({url,title,query:keyword,source:'360公开搜索·标题与封面，热度待核对',thumbnail:decode(block.match(/data-src=["'](https:\/\/so\.360tres\.com\/[^"']+)["']/)?.[1]||''),duration:decode(block.match(/class=["']g-mask-block["'][^>]*>([^<]+)/)?.[1]||'')});
      if(!seen.has(row.url)){seen.add(row.url);rows.push(row);}
    }
  }return rows;
}
async function publicSearchResponse(url,fetchImpl){
  for(let attempt=0;attempt<3;attempt++){
    const response=await fetchImpl(url,{headers:{'User-Agent':'WeiguangWorkbench/1.0 (public video search)'},signal:AbortSignal.timeout(12000),redirect:'manual'});
    if(![301,302,303,307,308].includes(response.status))return response;
    const next=new URL(response.headers.get('location')||'',url);
    if(next.protocol!=='https:'||next.hostname!=='www.so.com'||next.port||next.username||next.password)throw new Error('检索地址跳转到非检索服务，已停止。');
    await response.body?.cancel();url=next.href;
  }throw new Error('检索服务跳转过多，请稍后重试。');
}
async function searchVideos(input,options={}){
  if(!input||!Array.isArray(input.platforms)||!input.platforms.length||input.platforms.some(p=>!platforms[p])||typeof input.keywords!=='string'||!input.keywords.trim()||input.keywords.length>120)throw new ApiError(400,'INVALID_SEARCH','请选择平台并填写120字以内的关键词。');
  const keywords=[...new Set(input.keywords.split(/[，,；;\n]/).map(s=>s.trim()).filter(Boolean))];
  if(keywords.length>3)throw new ApiError(400,'INVALID_SEARCH','每批最多三个关键词，用逗号分隔。');
  const results=[],reports=[],seen=new Set();
  const jobs=[...new Set(input.platforms)].flatMap(platform=>keywords.map(keyword=>({platform,keyword})));
  // Read public search result pages; playback is handled by the platform's own player.
  for(let i=0;i<jobs.length;i+=2){
    await Promise.all(jobs.slice(i,i+2).map(async ({platform,keyword})=>{
      const query=keyword+' '+platforms[platform].label+' 视频';
      const sourceUrl='https://www.so.com/s?q='+encodeURIComponent(query);
      let found=0;
      try{
        const response=await publicSearchResponse(sourceUrl,options.fetchImpl||fetch);
        if(!response.ok)throw new Error('检索服务HTTP '+response.status);
        const html=await response.text();if(html.length>2000000)throw new Error('检索响应过大');
        if(!/<html|<!doctype/i.test(html)||/请输入验证码|访问过于频繁|此验证码用于确认/.test(html))throw new Error('检索服务要求验证，本次未继续。');
        for(const row of parsePublicVideos(html,platform,keyword)){
          found++;if(seen.has(row.url))continue;seen.add(row.url);results.push(row);
        }
        reports.push({platform,keyword,sourceUrl,found,status:found?'found':'empty',message:found?'已找到作品；支持的作品可在页面内用平台播放器观看。热度以作品实时显示为准。':'本次公开检索未取得此平台的作品；未混入其他平台结果。',checkedAt:new Date().toISOString()});
      }catch(error){reports.push({platform,keyword,sourceUrl,found:0,status:'unavailable',message:error.message,checkedAt:new Date().toISOString()});}
    }));
  }
  return {candidates:results.slice(0,100),reports,checkedAt:new Date().toISOString(),notice:'抖音作品可点“在这里播放”。搜索结果未自动判为爆款；点赞等以播放器中实际显示为准。'};
}
module.exports={searchVideos,normalizeCandidate,platformOf,number,platforms,parsePublicVideos};
