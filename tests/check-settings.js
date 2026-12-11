async (page) => {
  const checks=[];
  const errors=[];
  const check=(ok,name)=>{if(!ok)throw new Error(name);checks.push(name);};
  const keys=['weiguang-theme-v1','weiguang-model-v1','weiguang-shooting-current-v2','weiguang-writing-current-v1'];
  page.setDefaultTimeout(12000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    window.confirm=()=>true;
    const add=window.addEventListener.bind(window);
    window.addEventListener=(type,...args)=>{if(type!=='beforeunload')add(type,...args);};
  });
  let configured=true;
  await page.route('**/api/health',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,modelConfigured:configured,model:'test-default',models:['test-default','test-alternate'],csrfToken:'test-token'})}));
  await page.goto('http://127.0.0.1:8787/examples/index.html#settings');
  const initial=await page.evaluate(keys=>Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])),keys);
  let sent=[];
  let release;
  await page.route('**/api/plans',async route=>{
    const input=route.request().postDataJSON();
    sent.push(input);
    await new Promise(resolve=>{release=resolve;});
    const plan=await page.evaluate(input=>ShootingGuide.buildPlan(input.profile,input.activityId),input);
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({plan,generation:{mode:'ai',model:input.model,generatedAt:'2026-12-11T00:00:00Z'}})});
  });
  try {
    await page.evaluate(keys=>keys.forEach(key=>localStorage.removeItem(key)),keys);
    await page.reload();
    await page.locator('#model-select:not([disabled])').waitFor();
    check(await page.getByRole('link',{name:'设置',exact:true}).getAttribute('aria-current')==='page','设置入口与直达地址正确');
    check(await page.getByRole('link',{name:'三套配色',exact:true}).count()===0,'配色已收进设置');
    check(await page.locator('#settings [data-theme]').count()===3,'设置内保留三套配色');
    for(const theme of ['warm','sage','ink']) {
      await page.locator(`[data-theme="${theme}"]`).click();
      await page.reload();
      check(await page.locator('html').getAttribute('data-ui-theme')===theme && await page.locator(`[data-theme="${theme}"]`).getAttribute('aria-pressed')==='true',theme+'配色应用并在刷新后恢复');
    }
    check(await page.locator('#model-select option').allTextContents().then(values=>values.join(',')==='test-default,test-alternate'),'模型来自服务端可用列表');
    await page.locator('#model-select').selectOption('test-alternate');
    await page.reload();
    await page.locator('#model-select:not([disabled])').waitFor();
    check(await page.locator('#model-select').inputValue()==='test-alternate','模型偏好在刷新后恢复');
    await page.getByRole('link',{name:'拍摄准备',exact:true}).click();
    check((await page.locator('#generation-service').innerText()).includes('test-alternate'),'拍摄区显示实际所选模型');
    await page.locator('#shoot-example-student').click();
    await page.locator('#shoot-privacy').check();
    await page.locator('#shooting-form button[type="submit"]').click();
    await page.locator('#shoot-build').click();
    await page.locator('#shoot-cancel').waitFor({state:'visible'});
    await page.getByRole('link',{name:'设置',exact:true}).click();
    check(await page.locator('#model-select').isDisabled(),'生成期间禁止切换模型');
    check(sent.length===1 && sent[0].model==='test-alternate','生成请求实际携带所选模型');
    release();
    await page.locator('#shoot-plan').waitFor({state:'attached'});
    await page.waitForFunction(()=>document.getElementById('shoot-build').disabled===false);
    await page.getByRole('link',{name:'拍摄准备',exact:true}).click();
    check((await page.locator('#field-guide').innerText()).includes('AI 建议 / test-alternate'),'结果标明实际模型来源');
    await page.locator('#shoot-save').click();
    await page.getByRole('link',{name:'设置',exact:true}).click();
    await page.locator('#model-select').selectOption('test-default');
    await page.getByRole('link',{name:'拍摄准备',exact:true}).click();
    check((await page.locator('#field-guide').innerText()).includes('AI 建议 / test-alternate') && sent.length===1,'切换模型保留旧结果且不会重复生成');
    await page.getByRole('link',{name:'文稿创作',exact:true}).click();
    check((await page.locator('#writing-context-title').innerText()).includes('画') && await page.locator('#writing-form').isVisible(),'文稿区带入当前任务并提供真实输入');
    await page.locator('#writing-context a').click();
    check(await page.locator('#shooting').isVisible(),'说明提供真实拍摄入口');
    await page.goto('http://127.0.0.1:8787/examples/index.html#styles');
    check(await page.locator('#settings').isVisible() && await page.getByRole('link',{name:'设置',exact:true}).getAttribute('aria-current')==='page','旧配色地址兼容设置页');
    for(const width of [320,375,768,1440]) {
      await page.setViewportSize({width,height:900});
      check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.querySelector('.content-shell').scrollWidth<=innerWidth),width+'设置无横向溢出');
      await page.screenshot({path:`output/playwright/settings-${width}.png`});
    }
    await page.evaluate(()=>localStorage.setItem('weiguang-model-v1','removed-model'));
    await page.reload();
    await page.locator('#model-select:not([disabled])').waitFor();
    check(await page.locator('#model-select').inputValue()==='test-default' && (await page.locator('#model-status').innerText()).includes('已改用'),'已下线的模型回退并说明');
    configured=false;
    await page.reload();
    await page.locator('#model-status').filter({hasText:'AI 尚未配置'}).waitFor();
    check(await page.locator('#model-select').isDisabled() && await page.locator('#model-select').inputValue()==='','未配置模型时明确显示本地规则');
    configured=true;
    await page.reload();
    await page.locator('#model-select:not([disabled])').waitFor();
    await page.evaluate(()=>{window.originalSettingsSetItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new Error('quota test');};});
    await page.locator('[data-theme="sage"]').click();
    check(await page.locator('html').getAttribute('data-ui-theme')==='sage' && (await page.locator('#theme-save-status').innerText()).includes('无法保存'),'配色保存失败仍可本次应用并说明');
    await page.locator('#model-select').selectOption('test-alternate');
    check((await page.locator('#model-status').innerText()).includes('无法保存') && (await page.locator('#generation-service').innerText()).includes('test-alternate'),'模型保存失败保留本次选择并说明');
    check(errors.length===0,'设置与模型流程无脚本异常');
    return {passed:checks.length,checks};
  } finally {
    if(release)release();
    await page.unroute('**/api/health');
    await page.unroute('**/api/plans');
    await page.evaluate(initial=>{
      if(window.originalSettingsSetItem)Storage.prototype.setItem=window.originalSettingsSetItem;
      for(const [key,value] of Object.entries(initial)){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}
    },initial);
    await page.reload();
  }
}
