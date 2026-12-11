(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const key='weiguang-writing-current-v1';
  const legacyKey='weiguang-workflow-demo-v1';
  let state={version:1,context:null,materials:[],outputType:'script',title:'',brief:'',privacy:false,result:null,reviewed:false};
  let controller=null,dirty=false,importing=false,stale=false;
  let service={configured:false,token:'',model:''};
  const id=()=> 'm-'+crypto.randomUUID();
  const signature=context=>JSON.stringify(context?{background:context.background,plan:context.plan}:null);
  const requestSnapshot=()=>JSON.stringify({context:state.context,materials:state.materials,outputType:state.outputType,title:state.title,brief:state.brief});
  function validSaved(value){return value?.version===1&&Array.isArray(value.materials)&&value.materials.every(item=>typeof item?.id==='string'&&typeof item.name==='string'&&typeof item.content==='string')&&['script','copy'].includes(value.outputType)&&(!value.result||(typeof value.result.draft?.title==='string'&&Array.isArray(value.result.draft?.sections)&&value.result.draft.sections.every(section=>typeof section.text==='string'&&Array.isArray(section.sourceIds))&&Array.isArray(value.result.draft.gaps)&&Array.isArray(value.result.sources)&&typeof value.result.generation?.model==='string'));}
  function archive(){localStorage.setItem('weiguang-writing-history-'+Date.now()+'-'+crypto.randomUUID().slice(0,8),JSON.stringify({...state,stale,savedAt:new Date().toISOString()}));}
  function renderHistory(){
    const root=$('writing-history-list');root.replaceChildren();
    try{
      const archiveKeys=Object.keys(localStorage).filter(item=>item.startsWith('weiguang-writing-history-')).sort().reverse();
      if(!archiveKeys.length){const p=document.createElement('p');p.textContent='切换拍摄任务时，当前文稿会先留档在这里。';root.append(p);}
      for(const archiveKey of archiveKeys){
        const saved=JSON.parse(localStorage.getItem(archiveKey));if(!validSaved(saved))continue;
        const button=document.createElement('button');button.className='button secondary';button.type='button';button.textContent=(saved.result?.draft.title || saved.context?.plan?.title || saved.title || '未命名文稿')+' · '+(saved.savedAt?.slice(0,16).replace('T',' ') || '本机存档');
        button.addEventListener('click',()=>{if(controller)return;if(!window.confirm('恢复这份文稿？当前输入将先存入历史。'))return;try{archive();state=saved;stale=!!saved.stale;render();save();renderHistory();}catch{$('writing-error').textContent='留档或恢复失败，当前页面仍保留。';}});root.append(button);
      }
    }catch{const p=document.createElement('p');p.textContent='部分历史无法读取，原存档未删除。';root.append(p);}
  }
  function changed(){dirty=true;stale=!!state.result;state.privacy=false;state.reviewed=false;$('writing-privacy').checked=false;$('writing-reviewed').checked=false;$('writing-save-status').textContent='有修改，尚未保存。';renderResultStatus();}
  function save(){
    try{localStorage.setItem(key,JSON.stringify({...state,stale,savedAt:new Date().toISOString()}));dirty=false;$('writing-save-status').textContent='已保存到当前浏览器，刷新后继续。';return true;}
    catch{$('writing-save-status').textContent='保存失败，请保留页面；已有文稿可先下载。';return false;}
  }
  function contextSummary(){
    $('writing-context-title').textContent=state.context?.plan?.title || (state.context?.background?'本次人物资料':'还没有带入拍摄任务');
    $('writing-context-detail').textContent=state.context ? `${state.context.plan?.shots?.length || 0}项待执行镜头 · ${state.materials.filter(item=>item.fromShot).length}项现场备注已带入。人物资料和建议只用于脚本，宣传文案采用下方实际记录。` : '可以带入本次资料与清单，也可以直接添加实际素材记录。';
    const current=globalThis.WorkbenchShooting?.getContext();
    if(state.context&&current&&(current.plan||current.background)&&signature(current)!==signature(state.context))$('writing-context-detail').textContent+=' 当前拍摄准备已变更；要使用新任务，请点击“带入当前拍摄任务”。';
    $('writing-context-source').hidden=!state.context;const preview=$('writing-context-preview');preview.replaceChildren();
    if(state.context){for(const line of ['人物资料（待核实）：'+state.context.background,...(state.context.plan?.shots||[]).map(shot=>shot.title+'（待执行）：'+shot.action)]){const p=document.createElement('p');p.textContent=line;preview.append(p);}}
    $('writing-mode-note').textContent=state.outputType==='script'?'根据本次人物资料与清单，生成故事主线、分镜和采访问题；未发生的内容保留为拍摄建议。':'只把选中且确认可用的实际记录写成口播与字幕。清单和人物背景不会作为已发生事实发给模型。';
  }
  function addMaterial(value={}){state.materials.push({id:id(),name:'',content:'',authorized:false,selected:false,...value});dirty=true;renderMaterials();contextSummary();}
  function renderMaterials(){
    $('writing-materials').replaceChildren();
    if(!state.materials.length){const p=document.createElement('p');p.className='writing-empty';p.textContent='暂无实际素材。还没拍摄可先生成拍摄脚本；写宣传文案前请补充实际记录。';$('writing-materials').append(p);}
    for(const material of state.materials){
      const card=document.createElement('article');card.className='writing-material';card.dataset.materialId=material.id;
      const nameLabel=document.createElement('label');nameLabel.className='profile-field';nameLabel.textContent='文件名 / 时间点 / 出处';
      const name=document.createElement('input');name.maxLength=160;name.value=material.name;name.placeholder='例如：CASE01.mp4 00:12，采访手记第2段';name.dataset.field='name';nameLabel.append(name);
      const contentLabel=document.createElement('label');contentLabel.className='profile-field';contentLabel.textContent='实际拍到的画面、原声或已核实记录';
      const content=document.createElement('textarea');content.rows=4;content.maxLength=4000;content.value=material.content;content.dataset.field='content';content.placeholder='写真实画面与原声逐字稿；仅写文件名无法生成可靠正文。';contentLabel.append(content);
      const authLabel=document.createElement('label');authLabel.className='privacy-check';const auth=document.createElement('input');auth.type='checkbox';auth.dataset.field='authorized';auth.checked=material.authorized;authLabel.append(auth,document.createTextNode('已核对实际内容和授权范围，允许用于本次文稿'));
      const selection=document.createElement('label');selection.className='privacy-check';const selected=document.createElement('input');selected.type='checkbox';selected.dataset.field='selected';selected.checked=material.selected;selected.disabled=!material.authorized;selection.append(selected,document.createTextNode('选入本次生成'));
      const remove=document.createElement('button');remove.type='button';remove.className='button secondary';remove.textContent='移除此项';remove.dataset.remove='true';
      card.append(nameLabel,contentLabel,authLabel,selection,remove);$('writing-materials').append(card);
    }
  }
  function renderResultStatus(){
    const result=state.result;
    $('writing-result-status').textContent=!result?'生成后，可逐段编辑、查看出处、保存和下载。':`${result.outputType==='script'?'拍摄脚本':'宣传文案'} · AI / ${result.generation.model}${stale?' · 输入已变更，当前仍为上次结果；请重新生成。':state.reviewed?' · 已人工核对':' · 待人工核对'}${result.edited?' · 已手工编辑':''}`;
    $('writing-download').disabled=!result;
    $('writing-reviewed').disabled=stale;
  }
  function renderResult(){
    const root=$('writing-result');root.replaceChildren();$('writing-review').hidden=!state.result;
    renderResultStatus();if(!state.result)return;
    const {draft,sources}=state.result;
    const titleLabel=document.createElement('label');titleLabel.className='profile-field';titleLabel.textContent='成稿标题';const title=document.createElement('input');title.value=draft.title;title.maxLength=160;title.dataset.resultTitle='true';titleLabel.append(title);root.append(titleLabel);
    draft.sections.forEach((section,index)=>{
      const card=document.createElement('section');card.className='writing-paragraph';
      const heading=document.createElement('h4');heading.textContent=section.heading;
      const label=document.createElement('label');label.className='profile-field';label.textContent='正文（可编辑）';const textarea=document.createElement('textarea');textarea.rows=6;textarea.maxLength=2200;textarea.value=section.text;textarea.dataset.section=String(index);label.append(textarea);
      const details=document.createElement('details');details.className='writing-sources';const summary=document.createElement('summary');summary.textContent=`查看${section.sourceIds.length}项引用出处`;details.append(summary);
      for(const sourceId of section.sourceIds){const source=sources.find(item=>item.id===sourceId);if(!source)continue;const p=document.createElement('p');p.textContent=`${source.name}（${{record:'实际记录·人工提供',background:'人物资料·待核实',proposal:'拍摄建议·待执行'}[source.type]}）\n${source.content}`;details.append(p);}
      card.append(heading,label,details);root.append(card);
    });
    $('writing-gaps').textContent=draft.gaps.length?'待核实 / 补充：'+draft.gaps.join('；'):'模型未列出额外缺项，仍需逐段人工核对。';
    $('writing-reviewed').checked=state.reviewed;
  }
  function render(){
    $('writing-type').value=state.outputType;$('writing-title').value=state.title;$('writing-brief').value=state.brief;$('writing-privacy').checked=state.privacy;
    contextSummary();renderMaterials();renderResult();
  }
  function importCurrent(automatic=false){
    if(controller){$('writing-error').textContent='文稿正在生成，请完成或取消后再带入任务。';return false;}
    const context=globalThis.WorkbenchShooting?.getContext();
    if(!context?.background&&!context?.plan){if(!automatic)$('writing-error').textContent='当前还没有人物资料或清单，请先在拍摄准备中填写。';return false;}
    if(signature(context)!==signature(state.context)&&(state.context||state.result||state.materials.length)){
      if(automatic)return false;
      if(!window.confirm('带入当前拍摄任务会建立新的文稿输入。当前文稿将先保存为本机历史存档，是否继续？'))return false;
      try{archive();}
      catch{$('writing-error').textContent='当前文稿无法留档，已保留页面；请先下载文稿再切换任务。';return false;}
      state={version:1,context:null,materials:[],outputType:'script',title:'',brief:'',privacy:false,result:null,reviewed:false};stale=false;
    }
    const before=requestSnapshot();
    state.context={background:context.background,plan:context.plan};
    for(const shot of context.plan?.shots || []){
      const note=context.shotNotes?.[shot.id];
      if(note?.trim()&&!state.materials.some(item=>item.fromShot===shot.id&&item.content===note))state.materials.push({id:id(),name:shot.title.slice(0,160),content:note,fromShot:shot.id,authorized:false,selected:false});
    }
    if(before!==requestSnapshot())changed();render();save();renderHistory();if(!automatic)globalThis.WorkbenchNavigation.open('workflow');
    return true;
  }
  async function connect(){
    if(globalThis.WeiguangOffline||!['http:','https:'].includes(location.protocol)){$('writing-service').textContent='请从本机服务地址打开以生成文稿；输入和已有文稿仍可编辑保存。';return;}
    try{const response=await fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(5000)});if(!response.ok)throw new Error();const data=await response.json();service={configured:data.modelConfigured===true,token:data.csrfToken,model:data.model};updateService();}
    catch{$('writing-service').textContent='未连接生成服务。启动本机服务后刷新；当前输入保留。';}
  }
  function selectedModel(){return $('model-select').value || service.model;}
  function updateService(){$('writing-service').textContent=service.configured?`文稿生成使用 ${selectedModel()}，可在设置中切换。`:'AI尚未配置，请在本机配置接口；输入仍可编辑保存。';}
  function busy(value){
    for(const el of document.querySelectorAll('#writing-form input,#writing-form select,#writing-form textarea,#writing-form button,#writing-import-current,#writing-result input,#writing-result textarea,#writing-reviewed'))el.disabled=value;
    if(!value){document.querySelectorAll('#writing-materials [data-field="selected"]').forEach(input=>{input.disabled=!state.materials.find(item=>item.id===input.closest('[data-material-id]').dataset.materialId).authorized;});$('writing-reviewed').disabled=stale;}
    $('writing-cancel').hidden=!value;$('writing-cancel').disabled=false;$('writing-generate').textContent=value?'正在生成文稿…':'生成 AI 文稿';$('writing-form').setAttribute('aria-busy',String(value));
    globalThis.WorkbenchShooting?.setWritingBusy(value);
  }
  $('writing-form').addEventListener('submit',async event=>{
    event.preventDefault();if(controller)return;
    $('writing-error').textContent='';
    if(importing){$('writing-error').textContent='资料正在导入，请完成后再生成。';return;}
    const materials=state.materials.filter(item=>item.selected);
    const errors=[];
    if(!service.configured)errors.push('生成服务尚未连接或配置。');
    if(!state.privacy)errors.push('请确认本次资料脱敏并同意用于AI生成。');
    if(materials.some(item=>!item.authorized||!item.name.trim()||!item.content.trim()))errors.push('请补齐所选记录的出处、实际内容和授权核对。');
    if(state.outputType==='copy'&&!materials.length)errors.push('宣传文案至少需要一项确认可用的实际记录。');
    if(state.outputType==='script'&&!materials.length&&!state.context?.background&&!state.context?.plan)errors.push('请带入本次拍摄任务，或添加并选中实际记录。');
    if(errors.length){$('writing-error').textContent=errors.join(' ');return;}
    controller=new AbortController();const requestController=controller;busy(true);
    const inputKey=requestSnapshot();
    try{
      const response=await fetch('/api/writing',{method:'POST',headers:{'Content-Type':'application/json','X-Workbench-Token':service.token},body:JSON.stringify({context:state.outputType==='script'?state.context:null,materials:materials.map(({id,name,content,authorized})=>({id,name,content,authorized})),outputType:state.outputType,title:state.title,brief:state.brief,privacyConfirmed:state.privacy,model:selectedModel()}),signal:AbortSignal.any([requestController.signal,AbortSignal.timeout(185000)])});
      const data=await response.json();if(!response.ok)throw new Error(data.error?.message || '生成失败，请重试。');
      if(requestController.signal.aborted)return;
      if(!data.draft?.sections?.length||!Array.isArray(data.sources)||data.generation?.mode!=='ai')throw new Error('返回的文稿不完整，请重试。');
      state.result={...data,outputType:state.outputType,edited:false};stale=inputKey!==requestSnapshot();state.reviewed=false;dirty=true;renderResult();save();$('writing-output-title').focus();
    }catch(error){$('writing-error').textContent=requestController.signal.aborted?'已取消生成，输入和上次文稿仍保留。':error.name==='TimeoutError'?'等待超时，输入和上次文稿仍保留；可以重试。':error.message;}
    finally{controller=null;busy(false);}
  });
  $('writing-cancel').addEventListener('click',()=>controller?.abort());
  $('writing-import-current').addEventListener('click',()=>importCurrent());
  $('writing-add-material').addEventListener('click',()=>{if(state.materials.length>=24){$('writing-error').textContent='最多24项记录，请先整理已有记录。';return;}changed();addMaterial();});
  $('writing-materials').addEventListener('input',event=>{
    const field=event.target.dataset.field;if(!field||['authorized','selected'].includes(field))return;
    const material=state.materials.find(item=>item.id===event.target.closest('[data-material-id]').dataset.materialId);material[field]=event.target.value;material.authorized=false;material.selected=false;
    const card=event.target.closest('[data-material-id]');card.querySelector('[data-field="authorized"]').checked=false;const selection=card.querySelector('[data-field="selected"]');selection.checked=false;selection.disabled=true;changed();
  });
  $('writing-materials').addEventListener('change',event=>{
    const field=event.target.dataset.field;if(!['authorized','selected'].includes(field))return;
    const material=state.materials.find(item=>item.id===event.target.closest('[data-material-id]').dataset.materialId);material[field]=event.target.checked;
    if(field==='authorized'){material.selected=material.authorized;const selection=event.target.closest('[data-material-id]').querySelector('[data-field="selected"]');selection.checked=material.selected;selection.disabled=!material.authorized;}
    changed();
  });
  $('writing-materials').addEventListener('click',event=>{if(!event.target.dataset.remove)return;const materialId=event.target.closest('[data-material-id]').dataset.materialId;state.materials=state.materials.filter(item=>item.id!==materialId);changed();renderMaterials();});
  for(const [element,field] of [['writing-type','outputType'],['writing-title','title'],['writing-brief','brief']])$(element).addEventListener('input',()=>{state[field]=$(element).value;changed();contextSummary();});
  $('writing-privacy').addEventListener('change',()=>{state.privacy=$('writing-privacy').checked;dirty=true;});
  $('writing-reviewed').addEventListener('change',()=>{state.reviewed=$('writing-reviewed').checked;dirty=true;renderResultStatus();});
  $('writing-result').addEventListener('input',event=>{
    if(!state.result)return;if(event.target.dataset.resultTitle)state.result.draft.title=event.target.value;
    else if(event.target.dataset.section!==undefined)state.result.draft.sections[Number(event.target.dataset.section)].text=event.target.value;else return;
    state.result.edited=true;state.reviewed=false;$('writing-reviewed').checked=false;dirty=true;$('writing-save-status').textContent='文稿已编辑，尚未保存；请重新核对出处。';renderResultStatus();
  });
  function download(name,text){const url=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/plain;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  $('writing-download').addEventListener('click',()=>{if(!state.result)return;const {draft,sources,generation}=state.result;download('北京杨帆基金会-文稿与出处.txt',[draft.title,`${state.result.outputType==='script'?'拍摄脚本':'宣传文案'} · AI / ${generation.model}`,stale?'输入已变更，以下为上次结果':state.reviewed?'人工核对已勾选':'待人工核对',...draft.sections.flatMap(section=>['',section.heading,section.text,'引用：'+section.sourceIds.map(id=>sources.find(item=>item.id===id)?.name || id).join('；')]),'','待核实：'+draft.gaps.join('；'),'','来源原文',...sources.flatMap(source=>[source.name+' / '+source.type,source.content])].join('\n\n'));});
  $('writing-save').addEventListener('click',save);
  $('writing-export-legacy').addEventListener('click',()=>{try{download('旧演示文稿-仅供留档.json',localStorage.getItem(legacyKey)||'null');}catch{$('writing-error').textContent='无法读取旧演示存档。';}});
  $('writing-file').addEventListener('change',async()=>{
    const file=$('writing-file').files[0];if(!file||importing)return;
    if(state.materials.length>=24||file.size>8*1024*1024){$('writing-file-status').textContent='最多24项记录，文件不得超过8 MB。';return;}
    importing=true;$('writing-file-status').textContent='正在本机读取资料…';
    try{
      let content;
      if(/\.(txt|md)$/i.test(file.name))content=await file.text();
      else{const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});const response=await fetch('/api/documents',{method:'POST',headers:{'Content-Type':'application/json','X-Workbench-Token':service.token},body:JSON.stringify({name:file.name,data}),signal:AbortSignal.timeout(185000)});const result=await response.json();if(!response.ok)throw new Error(result.error?.message||'文档识别失败。');content=result.paragraphs.map(item=>`${item.location}：${item.text}`).join('\n');}
      if(!content.trim()||content.length>4000)throw new Error('资料为空或超过4000字，请摘录本次人物相关内容后再导入，不会截断原文。');
      addMaterial({name:file.name,content});changed();$('writing-file-status').textContent='已导入，先编辑与脱敏，再核对使用范围并选入。';
    }catch(error){$('writing-file-status').textContent=error.message||'读取失败，已有记录保留。';}finally{importing=false;$('writing-file').value='';}
  });
  $('model-select').addEventListener('change',updateService);
  document.addEventListener('workbench:viewchange',event=>{if(event.detail.view==='workflow'){if(!state.context&&!state.materials.length&&!state.result)importCurrent(true);contextSummary();updateService();}});
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  window.addEventListener('weiguang:save',()=>{if(dirty)save();});
  try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(validSaved(saved)){state=saved;stale=!!saved.stale;}else if(saved)$('writing-save-status').textContent='原草稿无法读取，存档未删除；可重新填写。'; $('writing-legacy-notice').hidden=!localStorage.getItem(legacyKey);}catch{$('writing-save-status').textContent='原草稿无法读取，存档未删除；可重新填写。';}
  render();renderHistory();if(location.hash==='#workflow'&&!state.context&&!state.materials.length&&!state.result)importCurrent(true);
  globalThis.WorkbenchWriting={importCurrent:()=>importCurrent()};
  connect();
})();
