async page => {
  const checks = [], errors = [];
  const check = (ok, name) => { if (!ok) throw new Error(name); checks.push(name); };
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => { window.confirm = () => true; });
  await page.goto('http://127.0.0.1:8787/examples/index.html');
  await page.waitForLoadState('load');
  for (const [width, height] of [[320,640],[375,812],[768,900],[1440,900],[844,390]]) {
    await page.setViewportSize({width,height});
    await page.locator('.brand').click();
    const metrics = await page.evaluate(() => {
      const bounds = selector => { const r=document.querySelector(selector).getBoundingClientRect(); return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}; };
      return {header:bounds('.topbar'),main:bounds('#main'),photo:bounds('.hero-photo'),hero:bounds('.hero'),scrollY,width:document.documentElement.scrollWidth,image:document.querySelector('.hero-photo img').naturalWidth};
    });
    check(metrics.header.bottom === metrics.main.top && metrics.main.bottom === height, width+'导航固定且主区填满剩余高度');
    check(metrics.photo.top === metrics.hero.top && metrics.photo.bottom === metrics.hero.bottom && metrics.photo.left === 0 && metrics.photo.right === width, width+'照片完整铺满功能区');
    check(metrics.scrollY === 0 && metrics.width <= width && metrics.image > 0, width+'整页无横向溢出且照片加载');
    await page.locator('.hero .button').click();
    check(await page.locator('#shooting').isVisible() && !await page.locator('.hero').isVisible(), width+'首页入口切换到拍摄区');
    await page.screenshot({path:'output/playwright/fixed-shooting-'+width+'.png'});
  }
  await page.setViewportSize({width:1440,height:900});
  for (const [label,id] of [['搜视频','video-library'],['拍摄准备','shooting'],['文稿创作','workflow'],['使用说明','shooting-help'],['设置','settings']]) {
    await page.getByRole('link',{name:label,exact:true}).click();
    check(await page.locator('#'+id).isVisible() && await page.locator('.topbar nav [aria-current="page"]').count() === 1, label+'显示且只有一项当前导航');
    check(await page.evaluate(() => scrollY===0 && document.querySelector('#main').getBoundingClientRect().top===document.querySelector('.topbar').getBoundingClientRect().bottom), label+'没有移动固定外框');
  }
  await page.goBack();
  check(await page.locator('#shooting-help').isVisible() && await page.locator('#shooting-help').getAttribute('open') !== null, '后退恢复并展开使用说明');
  await page.goForward();
  check(await page.locator('#settings').isVisible(), '前进恢复设置区');
  await page.locator('.topbar a[href="#shooting-help"]').focus();
  await page.keyboard.press('Enter');
  check(await page.locator('#shooting-help summary').evaluate(el=>document.activeElement===el), '键盘切换后焦点到新区域');
  await page.locator('#shooting-help summary').click();
  await page.locator('.topbar a[href="#shooting-help"]').click();
  check(await page.locator('#shooting-help').getAttribute('open') !== null, '重复点击同一路由仍展开说明');
  await page.reload();
  check(await page.locator('#shooting-help').getAttribute('open') !== null, '直接地址与刷新仍展开说明');
  await page.goto('http://127.0.0.1:8787/examples/index.html#%E0%A4%A');
  check(await page.locator('.hero').isVisible(), '异常片段地址安全回到首页');
  await page.goto('http://127.0.0.1:8787/examples/index.html#shooting');
  check(await page.locator('#shooting').isVisible(), '拍摄直接地址可用');
  await page.locator('.skip-link').focus();await page.keyboard.press('Enter');
  check(await page.locator('#shooting').isVisible() && await page.evaluate(()=>document.activeElement.id==='main'), '跳到主要内容保留当前功能区');
  check(errors.length === 0, '固定导航与布局无脚本异常');
  return {passed:checks.length,checks};
}
