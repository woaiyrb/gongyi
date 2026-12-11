async (page) => {
  const checks = [];
  const errors = [];
  const check = (value,name) => {if(!value)throw new Error(name);checks.push(name);};
  const url = 'http://127.0.0.1:8787/examples/index.html#shooting';
  const key = 'weiguang-shooting-current-v2';
  page.setDefaultTimeout(12000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    window.confirm=()=>true;
    const add=window.addEventListener.bind(window);
    window.addEventListener=(type,...args)=>{if(type!=='beforeunload')add(type,...args);};
  });
  await page.goto(url);
  const initial=await page.evaluate(key=>localStorage.getItem(key),key);
  let apiCalls=0;
  let mode='valid';
  let release;
  const gate = () => new Promise(resolve=>{release=resolve;});
  await page.route('**/api/plans',async route=>{
    apiCalls++;
    const request=route.request().postDataJSON();
    if(mode==='fail') return route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({error:{message:'测试：模型暂时不可用'}})});
    if(mode==='delay') await gate();
    const plan=await page.evaluate(input=>globalThis.ShootingGuide.buildPlan(input.profile,input.activityId),request);
    plan.title='AI测试清单·保留原结果';
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({plan,generation:{mode:'ai',model:'test-model',generatedAt:'2026-12-07T00:00:00Z'}})});
  });
  try {
    await page.evaluate(key=>localStorage.setItem(key,'null'),key);
    await page.reload();
    await page.locator('#generation-service').filter({hasText:'AI · deepseek-chat'}).waitFor();
    check((await page.locator('#generation-service').innerText()).includes('deepseek-chat'),'后端健康与模型状态可见');
    await page.locator('#shoot-example-student').click();
    await page.locator('#shoot-privacy').check();
    await page.locator('#shooting-form button[type="submit"]').click();
    mode='fail';
    await page.locator('#shoot-build').click();
    await page.locator('#shoot-api-error').filter({hasText:'测试：模型暂时不可用'}).waitFor();
    check(await page.locator('#shoot-interactions').isVisible(),'错误保留输入和选择步骤');
    check(await page.locator('#shoot-build').isEnabled(),'失败后允许重试');
    check(await page.locator('#shoot-local').isVisible(),'失败后可主动选择本地规则');
    mode='delay';
    await page.locator('#shoot-build').click();
    await page.locator('#shoot-cancel').waitFor({state:'visible'});
    check(await page.locator('#shoot-build').isDisabled(),'生成时防重复请求');
    check(await page.locator('#shoot-example-elder').isDisabled(),'生成时不能混入另一份资料');
    await page.locator('#shoot-cancel').click();
    await page.locator('#shoot-api-error').filter({hasText:'已取消'}).waitFor();
    release();
    check(await page.locator('#shoot-interactions').isVisible(),'取消不跳入结果页');
    mode='valid';
    await page.locator('#shoot-build').click();
    await page.locator('#shoot-plan').waitFor({state:'visible'});
    check((await page.locator('#field-guide').innerText()).includes('AI测试清单'),'API结果实际渲染');
    check((await page.locator('#field-guide').innerText()).includes('AI 建议 / test-model'),'AI来源清楚显示');
    await page.locator('[name="shoot-shot"]').first().check();
    await page.locator('[data-shot-note="setting"]').fill('TEST_AI_01.mp4');
    await page.locator('#shoot-save').click();
    const before=apiCalls;
    await page.reload();
    await page.locator('#shoot-plan').waitFor({state:'visible'});
    check((await page.locator('#field-guide').innerText()).includes('AI测试清单'),'刷新恢复原AI结果');
    check(apiCalls===before,'恢复不重复调用收费接口');
    check(await page.locator('[name="shoot-shot"]').first().isChecked(),'AI结果现场勾选恢复');
    check(await page.locator('[data-shot-note="setting"]').inputValue()==='TEST_AI_01.mp4','AI结果备注恢复');
    await page.locator('#shoot-back-interactions').click();
    await page.locator('#shoot-back-profile').click();
    await page.locator('#shoot-background').fill('另一份虚构测试输入，条件待确认。');
    await page.locator('#shoot-privacy').check();
    await page.locator('#shooting-form button[type="submit"]').click();
    await page.locator('#shoot-local').click();
    check((await page.locator('#field-guide').innerText()).includes('本地规则建议'),'本地替代结果不会伪装AI');
    check(await page.locator('[name="shoot-shot"]:checked').count()===0,'改变资料清空旧完成状态');
    for(const width of [375,768,1440]) {
      await page.setViewportSize({width,height:900});
      check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}后端页面无溢出`);
    }
    check(errors.length===0,'无脚本异常');
    return {passed:checks.length,checks};
  } finally {
    if(release)release();
    await page.unroute('**/api/plans');
    await page.evaluate(({key,initial})=>{if(initial===null)localStorage.removeItem(key);else localStorage.setItem(key,initial);},{key,initial});
    await page.reload();
  }
}
