(() => {
  'use strict';
  const $=id=>document.getElementById(id),key='weiguang-video-library-v1';
  let records=[],reports=[],searchUrls=null;
  const labels={douyin:'抖音',xiaohongshu:'小红书',channels:'视频号'};
  const text=(tag,value)=>{const node=document.createElement(tag);node.textContent=value;return node;};
  let playingUrl='',lastPlayButton=null;
  function playerUrl(row){
    try{const url=new URL(row.url);const id=url.pathname.match(/^\/video\/(\d+)\/?$/)?.[1];if(row.platform==='douyin'&&['www.douyin.com','douyin.com'].includes(url.hostname)&&url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&id)return 'https://open.douyin.com/player/video?vid='+id+'&autoplay=0';}catch{}return null;
  }
  function stopPlayer(){ $('video-player').replaceChildren();$('video-watch').hidden=true;playingUrl=''; }
  document.addEventListener('workbench:viewchange', event => { if (event.detail.view !== 'video') stopPlayer(); });
  function play(row,button){
    const url=playerUrl(row);if(!url)return;
    stopPlayer();playingUrl=row.url;lastPlayButton=button;
    const frame=document.createElement('iframe');frame.src=url;frame.title='抖音视频播放器：'+row.title;frame.allow='autoplay; fullscreen; picture-in-picture';frame.allowFullscreen=true;frame.referrerPolicy='no-referrer';
    $('video-watch-title').textContent=row.title;$('video-player').append(frame);$('video-watch').hidden=false;
    $('video-playback-status').textContent='使用抖音原播放器。按播放键观看，可拖动进度、调音量或全屏；若作品下架或平台要求验证，播放器会显示实际提示。';
    // An iframe load only proves the page loaded; it does not prove media playback or viewing.
    frame.addEventListener('error',()=>{$('video-playback-status').textContent='播放器未能载入，请稍后重试。该条仍是候选，未标记为已观看。';});
    $('video-watch').scrollIntoView({block:'start'});$('video-watch-title').focus({preventScroll:true});
  }
  $('video-watch-close').addEventListener('click',()=>{const url=playingUrl;stopPlayer();const button=lastPlayButton?.isConnected?lastPlayButton:[...document.querySelectorAll('.video-play-card')].find(el=>el.dataset.url===url);button?.focus();});
  async function api(path,body){const health=await fetch('/api/health').then(r=>r.json());const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Workbench-Token':health.csrfToken},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw new Error(data.error?.message||'请求失败');return data;}
  function save(){try{localStorage.setItem(key,JSON.stringify({records,reports,searchUrls:searchUrls?[...searchUrls]:null,minLikes:$('video-min-likes').value,sort:$('video-sort').value,promising:$('video-promising').checked,keywords:$('video-keywords').value,platforms:[...document.querySelectorAll('[name="video-platform"]:checked')].map(el=>el.value)}));return true;}catch{$('video-status').textContent='浏览器保存失败，当前列表仍保留；请导出视频与笔记。';return false;}}
  function merge(values){const map=new Map(records.map(row=>[row.url,row]));for(const row of values){const old=map.get(row.url);if(!old)map.set(row.url,row);else{for(const [field,value] of Object.entries(row.metrics))if(value!==null&&value!==undefined)old.metrics[field]=value;if(row.learning?.transferability!==null&&row.learning?.transferability!==undefined)old.learning=row.learning;if(row.analysis)old.analysis=row.analysis;if(row.metricsSource!=='未取得；不自动估算')old.metricsSource=row.metricsSource;}}records=[...map.values()].slice(0,500);}
  const currentRows=()=>records.filter(row=>!searchUrls||searchUrls.has(row.url));
  function ratingElement(rating){
    const box=document.createElement('div');box.className='video-rating';
    box.append(text('strong',rating.verdict+(rating.score!==null?' · LVS '+rating.score+'/100':'')));
    box.append(text('p','赞粉初筛比值：'+(rating.proxy===null?'待补粉丝或点赞':(rating.proxy*100).toFixed(2)+'%')+'；公式：点赞÷(粉丝+1000)。'));
    if(rating.score===null)box.append(text('p',rating.missing.length?'完整分待补：'+rating.missing.join('、'):'完整分待算：同平台完整样本'+rating.poolSize+'条，至少需要5条。'));
    else{const i=rating.indicators;box.append(text('p','相对平时 '+i.R.toFixed(2)+'倍 · 播放/粉丝 '+i.X.toFixed(2)+'倍 · 加权互动率 '+(i.E*100).toFixed(2)+'% · 转发/点赞 '+(i.Q*100).toFixed(2)+'%'));box.append(text('p','同平台完整样本 '+rating.poolSize+'条 · '+rating.confidence));}
    for(const caution of rating.cautions)box.append(text('p',caution));return box;
  }
  function render(){
    $('video-results').replaceChildren();
    const matching=currentRows(),minLikes=Number($('video-min-likes').value),ratings=VideoScore.evaluatePool(matching);
    const visible=matching.map((row,index)=>({row,rating:ratings[index]})).filter(({row,rating})=>(!minLikes||(row.metrics.likes!=null&&row.metrics.likes>=minLikes))&&(!$('video-promising').checked||rating.promising)).sort((a,b)=>VideoScore.compare(a,b,$('video-sort').value));
    $('video-count').textContent='找到'+matching.length+'条视频，当前显示'+visible.length+'条。排序：'+$('video-sort').selectedOptions[0].textContent+'；完整评分'+ratings.filter(r=>r.score!==null).length+'条，缺数据不猜分。';
    if(!visible.length)$('video-results').append(text('p',matching.length?'没有达到当前条件的视频。可取消勾选或调整最低点赞，仍可直接观看。':'输入关键词搜索视频。'));
    for(const {row,rating} of visible){
      const card=document.createElement('article');card.className='video-candidate';
      const canPlay=!!playerUrl(row);
      if(canPlay){const button=document.createElement('button');button.type='button';button.className='video-play-card';button.dataset.url=row.url;button.setAttribute('aria-label','在这里播放：'+row.title);if(/^https:\/\/so\.360tres\.com\//.test(row.thumbnail||'')){const img=document.createElement('img');img.src=row.thumbnail;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';button.append(img);}button.append(text('span','▶ 在这里播放'+(row.duration?' · '+row.duration:'')),text('strong',row.title));button.addEventListener('click',()=>play(row,button));card.append(button);}
      else card.append(text('h3',row.title));
      const a=document.createElement('a');a.href=row.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='作品来源 · '+labels[row.platform];card.append(a);
      if(!canPlay)card.append(text('p','此作品暂不能在工作台内播放；仅保留来源，不计入可播放视频。'));
      card.append(text('p',labels[row.platform]+(row.author?' · '+row.author:'')+' · '+(row.metricsCheckedAt?'已核对作品热度':'热度待核对')));
      card.append(text('p',Object.entries({播放:'views',粉丝:'followers',点赞:'likes',评论:'comments',分享:'shares',收藏:'saves'}).map(([label,field])=>label+' '+(row.metrics[field]??'待核对')).join(' / ')));
      card.append(ratingElement(rating));
      if(row.snippet)card.append(text('p',row.snippet));
      const detail=document.createElement('details');detail.append(text('summary','补充评分数据与观看笔记'));
      const grid=document.createElement('div');grid.className='profile-grid';
      for(const [label,field] of Object.entries({播放:'views',粉丝:'followers',点赞:'likes',评论:'comments',分享:'shares',收藏:'saves','账号近30条其他作品的播放中位数':'baselineViews','基线样本数（完整评分须30条）':'baselineCount'})){
        const el=text('label',label);el.className='profile-field';const input=document.createElement('input');input.type='number';input.min='0';input.step='1';input.dataset.metric=field;input.value=row.metrics[field]??'';
        input.addEventListener('input',()=>{row.metrics[field]=input.value===''?null:(input.validity.valid?Number(input.value):null);row.metricsCheckedAt=null;});el.append(input);grid.append(el);
      }
      detail.append(grid,text('p','检索来源：'+row.source+'；检索时间：'+row.collectedAt+(row.metricsCheckedAt?'；热度核对时间：'+row.metricsCheckedAt:'')));
      row.learning||={transferability:null,reason:''};
      const hlabel=text('label','看过后，可借鉴程度H（0–1）');hlabel.className='profile-field';const h=document.createElement('input');h.type='number';h.min='0';h.max='1';h.step='0.01';h.dataset.metric='transferability';h.value=row.learning.transferability??'';h.addEventListener('input',()=>row.learning.transferability=h.value!==''&&h.validity.valid?Number(h.value):null);hlabel.append(h);detail.append(hlabel);
      const reasonLabel=text('label','可借鉴理由：换成普通人或公益题材，还能保留什么拍法？');reasonLabel.className='profile-field';const reason=document.createElement('textarea');reason.rows=2;reason.maxLength=500;reason.dataset.field='learning-reason';reason.value=row.learning.reason||'';reason.addEventListener('input',()=>row.learning.reason=reason.value);reasonLabel.append(reason);detail.append(reasonLabel);
      const source=text('label','指标来源与核对时间');source.className='profile-field';const sourceInput=document.createElement('input');sourceInput.value=row.metricsSource;sourceInput.addEventListener('input',()=>row.metricsSource=sourceInput.value);source.append(sourceInput);detail.append(source);
      const note=text('label','结构观察：开头、镜头顺序、节奏与可迁移方法');note.className='profile-field';const notes=document.createElement('textarea');notes.dataset.field='analysis';notes.rows=3;notes.value=row.analysis;notes.addEventListener('input',()=>row.analysis=notes.value);note.append(notes);detail.append(note);
      const saved=text('button','保存并重新评分');saved.type='button';saved.className='button secondary';saved.addEventListener('click',()=>{if(![...detail.querySelectorAll('input')].every(input=>input.reportValidity()))return;if(save()){$('video-status').textContent='已保存数据与笔记，并按当前同平台样本重新评分。';render();}});detail.append(saved);card.append(detail);
      const use=text('button','带入拍摄参考');use.type='button';use.className='button secondary';use.addEventListener('click',()=>{if(!row.analysis.trim()){$('video-status').textContent='请先记录实际看过的结构方法，未观看的元信息不能当镜头分析。';return;}const value=row.title+' '+row.url+'\n'+row.analysis;if(value.length>500){$('video-status').textContent='参考超过500字，请精简笔记后带入。';return;}if($('shoot-reference').value&&!confirm('替换当前拍摄参考？'))return;$('shoot-reference').value=value;$('shoot-reference').dispatchEvent(new Event('input',{bubbles:true}));$('shoot-reference').closest('details').open=true;globalThis.WorkbenchNavigation.open('shooting');requestAnimationFrame(()=>$('shoot-reference').focus());$('video-status').textContent='已带入来源与结构笔记，不带入原人物故事。';});card.append(use);
      const remove=text('button','移除此视频');remove.type='button';remove.className='button secondary';remove.addEventListener('click',()=>{if(playingUrl===row.url)stopPlayer();records.splice(records.indexOf(row),1);save();render();});card.append(remove);
      $('video-results').append(card);
    }
    $('video-reports').replaceChildren();for(const report of reports)$('video-reports').append(text('p',labels[report.platform]+' / '+report.keyword+'：'+report.message+'（'+report.checkedAt+'）'));
  }
  $('video-search').addEventListener('click',async()=>{
    $('video-search').disabled=true;$('video-status').textContent='正在按平台和关键词批量检索公开候选…';
    try{
      const data=await api('/api/video-search',{keywords:$('video-keywords').value,platforms:[...document.querySelectorAll('[name="video-platform"]:checked')].map(el=>el.value)});
      merge(data.candidates);searchUrls=new Set(data.candidates.map(row=>row.url));reports=data.reports;save();render();
      const playable=data.candidates.filter(row=>playerUrl(row)).slice(0,24);let checked=0;
      for(let start=0;start<playable.length;start+=6){
        $('video-status').textContent='已找到'+data.candidates.length+'条视频，正在核对作品点赞和账号粉丝 '+(start+1)+'–'+Math.min(start+6,playable.length)+' / '+playable.length+'。可先播放。';
        const metrics=await api('/api/video-metrics',{urls:playable.slice(start,start+6).map(row=>row.url)});
        for(const result of metrics.results){const row=records.find(item=>item.url===result.url);if(row&&result.status==='checked'){row.metrics={...result.metrics,...Object.fromEntries(Object.entries(row.metrics).filter(([field,value])=>value!==null&&result.metrics[field]===null))};row.metricsSource=result.metricsSource;row.metricsCheckedAt=result.checkedAt;row.author=result.author;row.title=result.title||row.title;checked++;}}
        save();render();
      }
      $('video-status').textContent='本次找到'+data.candidates.length+'条视频，已核对'+checked+'条作品的公开指标。默认按点赞相对粉丝数初筛；未取得播放量和账号基线的条目标为待补，不会因点赞多直接判为值得拆解。点封面即可播放。';
    }catch(error){$('video-status').textContent=error.message+' 已取得的视频仍可切换“全部视频”观看。';}finally{$('video-search').disabled=false;}
  });
  $('video-min-likes').addEventListener('change',()=>{render();save();});
  for(const id of ['video-sort','video-promising'])$(id).addEventListener('change',()=>{render();save();});
  $('video-keywords').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();if(!$('video-search').disabled)$('video-search').click();}});
  $('video-import').addEventListener('click',async()=>{
    try{const raw=$('video-links').value.trim();let items;if(raw.startsWith('[')){items=JSON.parse(raw);}else{items=[...raw.matchAll(/https:\/\/[^\s<>"，；]+/g)].map(match=>({url:match[0]}));}if(!items.length)throw new Error('请粘贴作品分享链接或JSON数组。');const data=await api('/api/video-import',{items});merge(data.candidates);searchUrls=null;$('video-min-likes').value='0';if(save())$('video-status').textContent='已批量导入'+data.candidates.length+'条，重复来源合并。';render();}catch(error){$('video-status').textContent=error.message;}
  });
  $('video-export').addEventListener('click',()=>{const pool=currentRows();const blob=new Blob([JSON.stringify({records,reports,scoring:{version:VideoScore.version,mode:$('video-sort').value,poolUrls:pool.map(row=>row.url),ratings:VideoScore.evaluatePool(pool),exportedAt:new Date().toISOString()}},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='视频指标评分与学习笔记.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  try{const old=JSON.parse(localStorage.getItem(key)||'null');if(old&&Array.isArray(old.records)){records=old.records.filter(row=>typeof row.url==='string'&&/^https:\/\//.test(row.url)&&row.metrics&&labels[row.platform]).slice(0,500);reports=Array.isArray(old.reports)?old.reports:[];searchUrls=Array.isArray(old.searchUrls)?new Set(old.searchUrls):null;if(old.sort&&['0','1000','10000','100000'].includes(old.minLikes))$('video-min-likes').value=old.minLikes;if(['relative','lvs','likes'].includes(old.sort))$('video-sort').value=old.sort;$('video-promising').checked=old.promising===true;if(typeof old.keywords==='string')$('video-keywords').value=old.keywords.slice(0,120);if(Array.isArray(old.platforms))for(const input of document.querySelectorAll('[name="video-platform"]'))input.checked=old.platforms.includes(input.value);}}catch{}
  render();
})();
