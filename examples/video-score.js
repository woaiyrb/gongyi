(function(root){
  'use strict';
  const version='lvs-1';
  const weights={R:0.30,E:0.25,Q:0.20,X:0.15};
  const numeric=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
  const round=value=>Math.round(value*100)/100;
  function indicators(row){
    const m=row.metrics||{},v=numeric(m.views),l=numeric(m.likes),c=numeric(m.comments),s=numeric(m.shares),f=numeric(m.saves),fans=numeric(m.followers),median=numeric(m.baselineViews);
    const baselineCount=numeric(m.baselineCount),h=numeric(row.learning?.transferability);
    const missing=[];
    for(const [name,value] of [['播放量',v],['点赞',l],['评论',c],['分享',s],['收藏',f],['粉丝数',fans],['近30条播放中位数',median]])if(value===null)missing.push(name);
    if(v===0)missing.push('播放量须大于0');
    if(fans===0)missing.push('粉丝数须大于0');
    if(median===0)missing.push('播放中位数须大于0');
    if(baselineCount!==30)missing.push('近30条基线样本数');
    if(h===null||h>1||!row.learning?.reason?.trim())missing.push('观看后填写的可借鉴程度及理由');
    const R=v!==null&&median>0&&baselineCount===30?v/median:null;
    const X=v!==null&&fans>0?v/fans:null;
    const E=v>0&&[l,c,s,f].every(value=>value!==null)?(0.4*l+0.2*c+0.25*s+0.15*f)/v:null;
    const Q=s!==null&&l!==null?s/(l+1):null;
    // This deliberately remains a ratio, never a substitute 0–100 LVS score.
    const proxy=l!==null&&fans!==null?l/(fans+1000):null;
    const cautions=[];
    if(v>0&&l!==null&&l/v<0.005)cautions.push('赞播比低于0.5%，需回看片源和流量背景；不能据此认定刷量。');
    if(l>0&&c!==null&&c/l>0.3)cautions.push('评论/点赞比例较高，需实际核对评论内容。');
    if(baselineCount!==null&&baselineCount!==30)cautions.push('账号基线须为近30条其他作品，不能把本条算入。');
    return {R,X,E,Q,H:h,proxy,missing,cautions,complete:missing.length===0};
  }
  function percentile(value,values){
    if(values.length<2)return null;
    const less=values.filter(item=>item<value).length,equal=values.filter(item=>item===value).length;
    return (less+(equal-1)/2)/(values.length-1);
  }
  function evaluatePool(rows){
    const entries=rows.map(row=>({row,...indicators(row)}));
    return entries.map(entry=>{
      const peers=entries.filter(other=>other.row.platform===entry.row.platform&&other.complete);
      const percentiles={},ready=entry.complete&&peers.length>=5;
      if(ready)for(const field of Object.keys(weights))percentiles[field]=percentile(entry[field],peers.map(peer=>peer[field]));
      const score=ready?round(100*(Object.entries(weights).reduce((sum,[field,weight])=>sum+weight*percentiles[field],0)+0.10*entry.H)):null;
      const promisingProxy=entry.proxy!==null&&entry.proxy>=0.10&&entry.row.metrics.likes>=1000;
      let verdict=score!==null?(entry.R>=3&&score>=75&&entry.H>=0.6?'值得拆解':entry.H<0.6?'可借鉴程度较低':score>=50?'备选':'暂缓'):(promisingProxy?'相对表现较好 · 初筛':'待补数据');
      if(entry.cautions.length&&verdict==='值得拆解')verdict='需核对异常指标';
      return {url:entry.row.url,version,score,percentiles,indicators:{R:entry.R,X:entry.X,E:entry.E,Q:entry.Q,H:entry.H},proxy:entry.proxy,verdict,promising:verdict==='值得拆解'||(score===null&&promisingProxy),missing:entry.missing,poolSize:peers.length,confidence:peers.length>=20?'同平台样本不少于20条':'样本较少，排序仅供初选',cautions:entry.cautions};
    });
  }
  function compare(a,b,mode='relative'){
    if(mode==='likes')return (b.row.metrics.likes??-1)-(a.row.metrics.likes??-1)||a.row.url.localeCompare(b.row.url);
    if(mode==='lvs')return (b.rating.score??-1)-(a.rating.score??-1)||a.row.url.localeCompare(b.row.url);
    return (b.rating.proxy??-1)-(a.rating.proxy??-1)||a.row.url.localeCompare(b.row.url);
  }
  const api={version,weights,indicators,percentile,evaluatePool,compare};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.VideoScore=api;
})(globalThis);
