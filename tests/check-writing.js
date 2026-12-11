async page => {
  const checks=[],errors=[];const check=(ok,name)=>{if(!ok)throw new Error(name);checks.push(name);};
  const keys=['weiguang-writing-current-v1','weiguang-shooting-current-v2','weiguang-model-v1','weiguang-workflow-demo-v1'];
  page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{window.confirm=()=>true;const add=window.addEventListener.bind(window);window.addEventListener=(type,...args)=>{if(type!=='beforeunload')add(type,...args);};});
  await page.route('**/api/health',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,modelConfigured:true,model:'test-writing',models:['test-writing','test-alt'],csrfToken:'token'})}));
  await page.goto('http://127.0.0.1:8787/examples/index.html#workflow');
  const initial=await page.evaluate(keys=>Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])),keys);
  const historyBefore=await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('weiguang-writing-history-')));
  let calls=[],mode='valid',release;
  await page.route('**/api/plans',async route=>{const input=route.request().postDataJSON();const plan=await page.evaluate(input=>ShootingGuide.buildPlan(input.profile,input.activityId),input);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({plan,generation:{mode:'ai',model:input.model}})});});
  await page.route('**/api/writing',async route=>{
    const input=route.request().postDataJSON();calls.push(input);
    if(mode==='fail')return route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({error:{message:'测试：文稿服务暂时失败'}})});
    if(mode==='delay')await new Promise(resolve=>{release=resolve;});
    const sources=input.outputType==='copy'?input.materials.map(item=>({id:item.id,name:item.name,content:item.content,type:'record'})):[{id:'profile',name:'本次人物资料',content:input.context.background,type:'background'},{id:'plan',name:input.context.plan.title,content:input.context.plan.summary,type:'proposal'}];
    const topic=input.outputType==='copy'?(input.materials[0].content.includes('叶脉')?'叶脉':'编程'):(input.context.background.includes('植物')?'植物':'编程');
    const draft={title:topic+'的本次故事',sections:[{heading:input.outputType==='copy'?'口播':'故事主线',text:topic+'正文，只围绕本次资料。',sourceIds:[sources[0].id]},{heading:input.outputType==='copy'?'字幕':'镜头安排',text:topic+'细节正文。',sourceIds:[sources.at(-1).id]}],gaps:['使用范围仍需复核。']};
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({draft,sources,generation:{mode:'ai',model:input.model,generatedAt:'2026-12-11T00:00:00Z'}})});
  });
  try{
    await page.evaluate(keys=>{keys.forEach(key=>localStorage.removeItem(key));localStorage.setItem('weiguang-workflow-demo-v1',JSON.stringify({title:'旧音乐课存档'}));},keys);await page.reload();
    await page.locator('#writing-service').filter({hasText:'test-writing'}).waitFor();
    check(!(await page.locator('#workflow').innerText()).includes('音乐课'),'真实文稿页面没有固定音乐课故事');
    check(await page.locator('#writing-legacy-notice').isVisible(),'旧演示存档保留并提供留档入口');
    await page.locator('#writing-generate').click();check(calls.length===0&&(await page.locator('#writing-error').innerText()).includes('带入'),'没有资料不调用模型');
    await page.getByRole('link',{name:'拍摄准备',exact:true}).click();await page.locator('#shoot-background').fill('虚构测试：喜欢编程，愿意展示Scratch小猫转向积木，使用机构电脑，全程室内。');
    await page.locator('#shoot-interest').selectOption('other');await page.locator('#shoot-interestText').fill('编程');await page.locator('#shoot-mobility').selectOption('home');await page.locator('#shoot-privacy').check();await page.locator('#shooting-form button[type="submit"]').click();await page.locator('#shoot-build').click();await page.locator('#shoot-plan').waitFor({state:'visible'});
    await page.locator('[data-shot-note="detail"]').fill('SCRATCH01.mp4 00:08，本人拖动转向积木，屏幕小猫改变方向。');await page.locator('#shoot-save').click();
    const shootingSaved=await page.evaluate(()=>localStorage.getItem('weiguang-shooting-current-v2'));
    const shootingTitle=await page.locator('#field-guide .guide-heading h4').innerText();
    await page.locator('#shoot-write').click();
    check(await page.locator('#workflow').isVisible()&&await page.locator('#writing-context-title').innerText()===shootingTitle,'已生成清单直接衔接本次文稿');
    check(await page.locator('.writing-material').count()===1&&(await page.locator('[data-field="content"]').inputValue()).includes('SCRATCH01'),'实际现场备注带入本次记录');
    check(!await page.locator('[data-field="authorized"]').isChecked()&&await page.locator('[data-field="selected"]').isDisabled(),'已拍备注仍需人工确认使用范围');
    await page.locator('#writing-privacy').check();await page.locator('#writing-generate').click();await page.locator('#writing-result textarea').first().waitFor();
    check(calls[0].context.background.includes('编程')&&calls[0].context.plan.shots.length===6,'脚本请求携带当前背景和六项镜头');
    check((await page.locator('#writing-result textarea').first().inputValue()).includes('编程'),'文稿正文使用本次题材');
    await page.locator('.writing-sources summary').first().click();check((await page.locator('.writing-sources').first().innerText()).includes('Scratch'),'段落能展开本次来源原文');
    await page.locator('#writing-reviewed').check();await page.locator('#writing-result textarea').first().fill('编程正文已人工修订 <img src=x onerror=window.injected=true>');
    check(!await page.locator('#writing-reviewed').isChecked()&&await page.locator('#writing-result img').count()===0,'编辑重置复核且输入作为文字呈现');
    await page.locator('#writing-save').click();const before=calls.length;await page.reload();await page.locator('#writing-result textarea').first().waitFor();
    check((await page.locator('#writing-result textarea').first().inputValue()).includes('人工修订')&&calls.length===before,'刷新恢复编辑的文稿且不再次调用模型');
    const downloadPromise=page.waitForEvent('download');await page.locator('#writing-download').click();const download=await downloadPromise;await download.saveAs('output/playwright/writing-export.txt');check(download.suggestedFilename().endsWith('.txt'),'真实下载文稿与出处');
    await page.locator('#writing-type').selectOption('copy');await page.locator('#writing-privacy').check();await page.locator('#writing-generate').click();
    check(calls.length===before&&(await page.locator('#writing-error').innerText()).includes('实际记录'),'宣传文案不能把待拍建议当成实际证据');
    await page.locator('[data-field="authorized"]').check();await page.locator('#writing-privacy').check();await page.locator('#writing-generate').click();await page.locator('#writing-result-status').filter({hasText:'宣传文案'}).waitFor();
    check(calls.at(-1).context===null&&calls.at(-1).materials.length===1&&calls.at(-1).materials[0].content.includes('SCRATCH01'),'文案请求仅带入所选实际记录');
    check(await page.evaluate(value=>localStorage.getItem('weiguang-shooting-current-v2')===value,shootingSaved),'写文稿不改写拍摄草稿');
    const lastText=await page.locator('#writing-result textarea').first().inputValue();mode='fail';await page.locator('#writing-generate').click();await page.locator('#writing-error').filter({hasText:'文稿服务暂时失败'}).waitFor();
    check(await page.locator('#writing-result textarea').first().inputValue()===lastText,'生成失败保留旧文稿和输入');
    mode='delay';await page.locator('#writing-generate').click();await page.locator('#writing-cancel').waitFor({state:'visible'});check(await page.locator('#model-select').isDisabled()&&await page.locator('#writing-type').isDisabled(),'生成期间锁定模型和写作输入');await page.locator('#writing-cancel').click();await page.locator('#writing-error').filter({hasText:'已取消'}).waitFor();release();check(await page.locator('#writing-result textarea').first().inputValue()===lastText,'取消生成保留旧文稿');mode='valid';
    await page.locator('[data-field="content"]').fill('实际植物画记录：本人指向叶脉，说“叶子的线像小路”。');check(!await page.locator('[data-field="authorized"]').isChecked()&&await page.locator('[data-field="selected"]').isDisabled(),'改变记录取消旧授权核对与选择');
    await page.locator('[data-field="authorized"]').check();await page.locator('#writing-privacy').check();await page.locator('#writing-generate').click();await page.locator('#writing-result input').waitFor();await page.waitForFunction(()=>document.querySelector('#writing-result input').value==='叶脉的本次故事');
    check((await page.locator('#writing-result textarea').first().inputValue()).includes('叶脉')&&!(await page.locator('#writing-result textarea').first().inputValue()).includes('编程'),'更换实际记录后文稿主题随之变化');
    await page.locator('#writing-file').setInputFiles({name:'补充手记.txt',mimeType:'text/plain',buffer:Buffer.from('植物观察补充记录：纸上有三片叶子。')});await page.locator('#writing-file-status').filter({hasText:'已导入'}).waitFor();check(await page.locator('.writing-material').count()===2,'实际文字文件能导入为可编辑记录');
    await page.locator('#writing-save').click();for(const width of [320,375,768,1440]){await page.setViewportSize({width,height:900});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.content-shell').scrollWidth<=innerWidth),width+'文稿创作无横向溢出');await page.screenshot({path:`output/playwright/writing-${width}.png`});}
    await page.evaluate(()=>{window.originalWritingSetItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new Error('quota test');};});await page.locator('#writing-save').click();check((await page.locator('#writing-save-status').innerText()).includes('失败'),'文稿保存失败明确提示');await page.evaluate(()=>Storage.prototype.setItem=window.originalWritingSetItem);
    await page.getByRole('link',{name:'拍摄准备',exact:true}).click();await page.locator('#shoot-back-interactions').click();await page.locator('#shoot-back-profile').click();await page.locator('#shoot-background').fill('另一份虚构任务：本人喜欢植物并愿意观察叶子。');await page.locator('#shoot-privacy').check();await page.locator('#shooting-form button[type="submit"]').click();await page.locator('#shoot-build').click();await page.locator('#shoot-plan').waitFor({state:'visible'});const nextShootingTitle=await page.locator('#field-guide .guide-heading h4').innerText();await page.locator('#shoot-write').click();
    check(await page.locator('#writing-context-title').innerText()===nextShootingTitle&&await page.locator('#writing-result textarea').count()===0,'切换任务建立新的文稿输入');
    await page.locator('.writing-history summary').filter({hasText:'查看以前的文稿'}).click();await page.locator('#writing-history-list button').first().click();check((await page.locator('#writing-result input').inputValue()).includes('叶脉'),'之前文稿留档可恢复');
    check(errors.length===0,'文稿创作无脚本异常');return {passed:checks.length,checks};
  }finally{
    if(release)release();await page.unroute('**/api/health');await page.unroute('**/api/plans');await page.unroute('**/api/writing');
    await page.evaluate(({initial,historyBefore})=>{if(window.originalWritingSetItem)Storage.prototype.setItem=window.originalWritingSetItem;for(const [key,value]of Object.entries(initial)){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}for(const key of Object.keys(localStorage).filter(key=>key.startsWith('weiguang-writing-history-')&&!historyBefore.includes(key)))localStorage.removeItem(key);},{initial,historyBefore});await page.reload();
  }
}
