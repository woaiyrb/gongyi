async (page) => {
  const results = [];
  const errors = [];
  const check = (pass, name) => { results.push({name, pass: !!pass}); if (!pass) throw new Error(name); };
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => { window.confirm = () => true; const add = window.addEventListener.bind(window); window.addEventListener = (type, ...args) => { if (type !== 'beforeunload') add(type, ...args); }; });
  await page.route('**/api/health', route => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,modelConfigured:false})}));
  await page.goto('http://127.0.0.1:8787/examples/index.html#shooting');
  await page.waitForLoadState('load');
  await page.emulateMedia({media: 'screen', reducedMotion: 'reduce'});
  const initial = await page.evaluate(() => ({shoot: localStorage.getItem('weiguang-shooting-current-v2'), old: localStorage.getItem('weiguang-workflow-demo-v1'), theme: localStorage.getItem('weiguang-theme-v1')}));
  try {
    await page.evaluate(() => { localStorage.setItem('weiguang-shooting-current-v2', 'null'); localStorage.removeItem('weiguang-workflow-demo-v1'); });
    await page.reload();
    await page.waitForLoadState('load');
    await page.locator('#shooting-form button[type="submit"]').click();
    check((await page.locator('#shoot-error').innerText()).includes('请写下'), '空资料不匹配，并说明缺项');
    await page.locator('#shoot-example-student').click();
    await page.locator('#shooting-form button[type="submit"]').click();
    check((await page.locator('#shoot-error').innerText()).includes('脱敏'), '示例也需人工脱敏确认');
    await page.locator('#shoot-privacy').check();
    await page.locator('#shooting-form button[type="submit"]').click();
    check(await page.locator('[name="shoot-activity"]').count() === 3, '提供三种互动');
    check(await page.locator('#interactions-title').evaluate(el => document.activeElement === el), '步骤切换焦点到标题');
    await page.locator('[name="shoot-activity"]').first().focus();
    await page.keyboard.press('ArrowDown');
    check(await page.locator('[name="shoot-activity"]').nth(1).isChecked(), '键盘可选互动');
    await page.locator('[name="shoot-activity"][value="future-portrait"]').check();
    await page.locator('#shoot-build').click();
    check(await page.locator('.shot-card').count() === 6, '生成六项镜头');
    check((await page.locator('#field-guide').innerText()).includes('画里'), '清单包含选定互动');
    check((await page.locator('#field-guide').innerText()).includes('收音先试'), '包含可操作的质量检查');
    check((await page.locator('#field-guide').innerText()).includes('不生成'), '无历史素材不编造改善');
    await page.locator('[name="shoot-shot"]').first().check();
    await page.locator('[data-shot-note="setting"]').fill('CASE01_01_01.mp4；00:12 原声清楚，门牌避开。');
    await page.locator('#shoot-save').click();
    await page.reload();
    await page.waitForLoadState('load');
    check(await page.locator('#shoot-plan').isVisible(), '刷新回到清单');
    check(await page.locator('[name="shoot-shot"]').first().isChecked(), '恢复现场已拍项');
    check((await page.locator('[data-shot-note="setting"]').inputValue()).includes('CASE01'), '恢复现场备注');
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#shoot-download').click();
    const download = await downloadPromise;
    await download.saveAs('output/playwright/shooting-guide.txt');
    check(download.suggestedFilename().endsWith('.txt'), '现场清单真实下载');
    await page.evaluate(() => { window.print = () => { window.printCalled = true; }; });
    await page.locator('#shoot-print').click();
    await page.emulateMedia({media: 'print'});
    check(await page.evaluate(() => window.printCalled && getComputedStyle(document.querySelector('.hero')).display === 'none'), '打印仅显示现场清单');
    await page.locator('.print-note').first().waitFor({state:'visible'});
    check((await page.locator('.print-note').first().innerText()).includes('CASE01'), '打印备注完整展开为文字');
    await page.locator('[data-shot-note="setting"]').waitFor({state:'hidden'});
    check(!await page.locator('[data-shot-note="setting"]').isVisible(), '打印时隐藏会截断备注的输入框');
    await page.emulateMedia({media:'screen'});
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await page.locator('#shoot-back-interactions').click();
    await page.locator('#shoot-back-profile').click();
    await page.locator('#shoot-background').fill('<img src=x onerror="window.injected=true"> 仅用于输入转义验证');
    check(!await page.locator('#shoot-privacy').isChecked(), '修改资料取消旧脱敏确认');
    await page.locator('#shoot-privacy').check();
    await page.locator('#shooting-form button[type="submit"]').click();
    await page.locator('#shoot-build').click();
    check(await page.locator('[name="shoot-shot"]:checked').count() === 0, '资料修改清空旧现场进度');
    check(await page.locator('#field-guide img').count() === 0, '用户资料按文本呈现');
    check(!await page.evaluate(() => !!window.injected), '输入不会执行代码');
    await page.locator('#shoot-example-elder').click();
    check(!await page.locator('#stage-field').isVisible(), '助老不显示就读阶段');
    await page.locator('#shoot-privacy').check();
    await page.locator('#shooting-form button[type="submit"]').click();
    await page.locator('#shoot-build').click();
    check((await page.locator('#field-guide').innerText()).includes('全程原位进行，不要求起身'), '助老静坐条件进入清单');
    check((await page.locator('#field-guide').innerText()).includes('老物件'), '助老内容与助学不同');
    check(!(await page.locator('#field-guide').innerText()).includes('未来的自己'), '助老不混入儿童活动');
    await page.locator('#shoot-save').click();
    await page.evaluate(() => { window.originalSetItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('test quota'); }; });
    await page.locator('#shoot-save').click();
    check((await page.locator('#shoot-status').innerText()).includes('失败'), '拍摄草稿保存失败反馈明确');
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
    await page.getByRole('link', {name:'设置',exact:true}).click();
    for (const theme of ['warm','sage','ink']) {
      await page.locator(`[data-theme="${theme}"]`).click();
      check(await page.locator('html').getAttribute('data-ui-theme') === theme, `主题${theme}正常切换`);
    }
    await page.locator('[data-theme="warm"]').click();
    await page.getByRole('link', {name:'拍摄准备'}).click();
    for (const width of [375,768,1440]) {
      await page.setViewportSize({width,height:960});
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}清单无横向溢出`);
      await page.locator('#shoot-plan').scrollIntoViewIfNeeded();
      await page.screenshot({path:`output/playwright/shooting-plan-${width}.png`});
    }
    await page.setViewportSize({width:1440,height:1000});
    await page.locator('#shoot-back-interactions').click();
    await page.locator('#shooting').scrollIntoViewIfNeeded();
    await page.screenshot({path:'output/playwright/shooting-interactions.png'});
    await page.locator('#shoot-back-profile').click();
    for (const width of [375,768,1440]) {
      await page.setViewportSize({width,height:960});
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}表单无横向溢出`);
    }
    await page.setViewportSize({width:1440,height:1000});
    await page.locator('#shooting').scrollIntoViewIfNeeded();
    await page.screenshot({path:'output/playwright/shooting-profile.png'});
    check(errors.length === 0, '无脚本异常');
    return {passed: results.length, results, errors};
  } catch (error) {
    throw new Error('After ' + results.length + ' checks: ' + error.message);
  } finally {
    await page.unroute('**/api/health');
    await page.evaluate(data => {
      if (window.originalSetItem) Storage.prototype.setItem = window.originalSetItem;
      for (const [key,value] of [['weiguang-shooting-current-v2',data.shoot],['weiguang-workflow-demo-v1',data.old],['weiguang-theme-v1',data.theme]]) {
        if(value === null) localStorage.removeItem(key); else localStorage.setItem(key,value);
      }
    }, initial);
    await page.reload();
    await page.waitForLoadState('load');
  }
}
