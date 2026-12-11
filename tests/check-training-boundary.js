async (page) => {
  const results = [];
  const check = (condition, name) => { if (!condition) throw new Error(name); results.push(name); };
  const oldKey = 'weiguang-shooting-v1';
  const newKey = 'weiguang-shooting-current-v2';
  const requested = [];
  page.on('request', request => requested.push(request.url()));
  await page.addInitScript(() => {
    window.confirm = () => true;
    const add = window.addEventListener.bind(window);
    window.addEventListener = (type, ...args) => { if (type !== 'beforeunload') add(type, ...args); };
  });
  await page.route('**/api/health', route => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,modelConfigured:false})}));
  await page.goto('http://127.0.0.1:8787/examples/index.html#shooting');
  await page.waitForLoadState('load');
  const saved = await page.evaluate(({oldKey,newKey}) => ({old:localStorage.getItem(oldKey),current:localStorage.getItem(newKey)}), {oldKey,newKey});
  const legacy = {version:1,profile:{audience:'student',stage:'primary',background:'仅用于兼容性测试的虚构训练背景'},caseSnapshot:{id:'ST99'},step:3,reviewed:true};
  try {
    await page.evaluate(({oldKey,newKey,legacy}) => {localStorage.setItem(oldKey,JSON.stringify(legacy));localStorage.removeItem(newKey);}, {oldKey,newKey,legacy});
    await page.reload();
    await page.waitForLoadState('load');
    check(await page.locator('#shoot-case').count() === 0, '无真实家庭选择入口');
    check(!requested.some(url => url.endsWith('/cases.local.js')), '未请求私有训练数据');
    check(await page.locator('#shoot-background').inputValue() === '', '旧训练背景不自动进入新对象');
    check(await page.locator('#training-draft-notice').isVisible(), '旧训练草稿留档提示');
    check(await page.evaluate(({oldKey,legacy}) => localStorage.getItem(oldKey) === JSON.stringify(legacy), {oldKey,legacy}), '旧草稿字节内容保留');
    const archived = page.waitForEvent('download');
    await page.locator('#download-training-draft').click();
    await (await archived).saveAs('output/playwright/legacy-training-fixture.json');
    await page.locator('#shoot-background').fill('本次对象喜欢观察植物，其他信息待确认。');
    await page.locator('#shoot-privacy').check();
    await page.locator('#shooting-form button[type="submit"]').click();
    await page.locator('#shoot-build').click();
    check((await page.locator('#field-guide').innerText()).includes('拍前还要问清楚'), '通用方法进入本次清单');
    check(!(await page.locator('#field-guide').innerText()).includes('虚构训练背景'), '不复制训练人物事实');
    await page.locator('#shoot-save').click();
    check(await page.evaluate(({oldKey,legacy}) => localStorage.getItem(oldKey) === JSON.stringify(legacy), {oldKey,legacy}), '新保存不覆盖旧训练稿');
    await page.reload();
    await page.waitForLoadState('load');
    check((await page.locator('#shoot-background').inputValue()).includes('观察植物'), '新草稿独立恢复');
    const regular = {version:1,profile:{audience:'elder',background:'普通手工草稿测试'},step:1};
    await page.evaluate(({oldKey,newKey,regular}) => {localStorage.setItem(oldKey,JSON.stringify(regular));localStorage.removeItem(newKey);}, {oldKey,newKey,regular});
    await page.reload();
    await page.waitForLoadState('load');
    check(await page.locator('#shoot-background').inputValue() === '普通手工草稿测试', '普通旧草稿仍可恢复');
    await page.locator('#shooting-help').evaluate(el => el.open = true);
    await page.locator('#shoot-clear').click();
    await page.reload();
    await page.waitForLoadState('load');
    check(await page.locator('#shoot-background').inputValue() === '', '清空当前草稿后不重复恢复旧稿');
    return {passed:results.length,results};
  } finally {
    await page.unroute('**/api/health');
    await page.evaluate(({oldKey,newKey,saved}) => {
      for(const [key,value] of [[oldKey,saved.old],[newKey,saved.current]]) {
        if(value===null) localStorage.removeItem(key); else localStorage.setItem(key,value);
      }
    }, {oldKey,newKey,saved});
    await page.reload();
  }
}
