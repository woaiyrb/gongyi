(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const status=$('document-status');
  let documentData=null;
  async function read(file) {
    if (!file) return;
    documentData=null; $('document-preview').hidden=true;
    if(file.size>8*1024*1024){status.textContent='请选择8 MB以内的文件。';return;}
    $('document-file').disabled=true; status.textContent='正在本机识别文档，不会发送给模型…';
    try {
      const health=await fetch('/api/health').then(r=>r.json());
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(file);});
      const response=await fetch('/api/documents',{method:'POST',headers:{'Content-Type':'application/json','X-Workbench-Token':health.csrfToken},body:JSON.stringify({name:file.name,data}),signal:AbortSignal.timeout(185000)});
      const result=await response.json();if(!response.ok)throw new Error(result.error?.message||'识别失败，请重试。');
      documentData=result;
      $('document-paragraphs').replaceChildren();
      for(const p of result.paragraphs){
        const label=document.createElement('label');label.className='document-paragraph';label.id='document-'+p.id;
        label.innerHTML='<input type="checkbox" checked><span><strong></strong><span></span></span>';
        label.querySelector('input').value=p.id;
        label.querySelector('strong').textContent=p.location+(p.method==='ocr'?' · OCR':'');
        label.querySelector('span span').textContent=p.text;
        $('document-paragraphs').append(label);
      }
      $('document-preview').hidden=false;
      status.textContent='已识别 '+result.name+'，'+result.paragraphs.length+'段、'+result.characters+'字。'+result.warnings.join(' ');
      updateDraft();
    } catch(error) {status.textContent=location.protocol==='file:'?'请从本地后端地址打开，才能使用文档识别。':error.message;}
    finally{$('document-file').disabled=false;$('document-file').value='';}
  }
  function selected(){const ids=new Set([...$('document-paragraphs').querySelectorAll('input:checked')].map(input=>input.value));return documentData.paragraphs.filter(p=>ids.has(p.id));}
  function updateDraft(){
    if(!documentData)return;
    const paragraphs=selected();
    $('document-review').value=paragraphs.map(p=>p.text).join(String.fromCharCode(10));
    $('document-evidence').textContent=paragraphs.length?'原文出处：'+documentData.name+' · '+paragraphs.map(p=>p.location).join('、'):'请至少保留本次人物的一段资料。';
    $('document-review-count').textContent=$('document-review').value.length+'/1200字；超长时请删减为本次人物资料，系统不会截断。';
  }
  $('document-file').addEventListener('change',event=>read(event.target.files[0]));
  const drop=$('document-drop');
  for(const type of ['dragover','drop'])drop.addEventListener(type,event=>event.preventDefault());
  drop.addEventListener('drop',event=>read(event.dataTransfer.files[0]));
  $('document-paragraphs').addEventListener('change',updateDraft);
  $('document-review').addEventListener('input',()=>{$('document-review-count').textContent=$('document-review').value.length+'/1200字；修改后的资料仍请核对原文。';});
  $('document-apply').addEventListener('click',()=>{
    const text=$('document-review').value.trim();
    if(!text||text.length>1200){status.textContent='请将本次人物资料整理为1–1200字后带入。';$('document-review').focus();return;}
    if($('shoot-background').value.trim()&&!confirm('用已核对的文档文字替换当前人物资料？已保存草稿仍保留到下次保存。'))return;
    $('shoot-background').value=text;
    $('shoot-background').dispatchEvent(new Event('input',{bubbles:true}));
    const evidence=selected().map(p=>({location:p.location,quote:p.text}));
    window.dispatchEvent(new CustomEvent('weiguang:document-applied',{detail:{name:documentData.name,evidence,edited:text!==selected().map(p=>p.text).join(String.fromCharCode(10))}}));
    status.textContent='已带入人物资料并保留原文出处。请补充年龄、活动与现场条件，核对脱敏后生成。';
    $('shoot-background').focus();
  });
})();
