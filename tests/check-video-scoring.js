async(page)=>{
 const checks=[],errors=[],check=(ok,name)=>{if(!ok)throw Error(name);checks.push(name);};
 const key='weiguang-video-library-v1';
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:8787/examples/index.html#video-library');await page.reload();
 const old=await page.evaluate(key=>localStorage.getItem(key),key);
 try{
  await page.evaluate(key=>localStorage.removeItem(key),key);await page.reload();
  check(await page.locator('#video-sort').inputValue()==='relative','新用户默认按账号相对表现排序');
  check(await page.locator('#video-min-likes').inputValue()==='0','不再用1万赞默认排除小号');
  const items=[{url:'https://www.douyin.com/video/111111111',title:'虚构测试：大号',metrics:{followers:10000000,likes:100000}},{url:'https://www.douyin.com/video/222222222',title:'虚构测试：小号',metrics:{followers:10000,likes:5000}}];
  await page.locator('#video-links').evaluate(el=>el.closest('details').open=true);await page.locator('#video-links').fill(JSON.stringify(items));await page.locator('#video-import').click();await page.locator('#video-count').filter({hasText:'找到2条视频'}).waitFor();
  check((await page.locator('.video-candidate').first().innerText()).includes('虚构测试：小号'),'小号5000赞排在大号10万赞前面');
  check((await page.locator('.video-candidate').first().innerText()).includes('45.45%'),'显示真实平滑比例而非编造百分制分数');
  check((await page.locator('.video-candidate').first().innerText()).includes('完整分待补'),'缺播放量保留待补');
  await page.locator('#video-promising').check();check(await page.locator('.video-candidate').count()===1,'只看相对表现较好时排除大号普通表现');
  await page.locator('#video-promising').uncheck();await page.locator('#video-sort').selectOption('likes');check((await page.locator('.video-candidate').first().innerText()).includes('虚构测试：大号'),'可主动切回点赞总量排序');
  const complete=Array.from({length:5},(_,i)=>({url:'https://www.douyin.com/video/'+(333333331+i),title:'虚构公式样本'+i,metrics:{views:10000*(i+1),followers:10000,likes:1000*(i+1),comments:100*(i+1),shares:200*i,saves:100*i,baselineViews:10000,baselineCount:30},learning:{transferability:0.8,reason:'虚构观看笔记：过程与细节可迁移。'}}));
  await page.locator('#video-links').fill(JSON.stringify(complete));await page.locator('#video-import').click();await page.locator('#video-count').filter({hasText:'找到7条视频'}).waitFor();
  await page.locator('#video-sort').selectOption('lvs');check((await page.locator('.video-candidate').first().innerText()).includes('虚构公式样本4'),'完整公式按同平台样本百分位排序');
  check((await page.locator('.video-rating').first().innerText()).includes('值得拆解 · LVS'),'高分须通过相对表现和可借鉴程度门槛');
  const first=page.locator('.video-candidate').first();await first.locator('summary').click();await first.locator('[data-metric="transferability"]').fill('0.2');await first.getByRole('button',{name:'保存并重新评分',exact:true}).click();
  check((await page.locator('.video-candidate').filter({hasText:'虚构公式样本4'}).innerText()).includes('可借鉴程度较低'),'低可借鉴程度不会因数据高就推荐');
  await page.reload();check(await page.locator('#video-sort').inputValue()==='lvs','排序方式随草稿恢复');
  check((await page.locator('.video-candidate').filter({hasText:'虚构公式样本4'}).innerText()).includes('可借鉴程度较低'),'粉丝和人工判断保存恢复后重算');
  const download=page.waitForEvent('download');await page.locator('#video-export').click();const file=await download;await file.saveAs('output/playwright/video-formula-export.json');check(file.suggestedFilename().includes('评分'),'导出包含评分的可回溯数据');
  for(const width of [375,768,1440]){await page.setViewportSize({width,height:900});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'公式和评分无横向溢出');}
  await page.setViewportSize({width:375,height:900});await page.locator('.video-rating').first().scrollIntoViewIfNeeded();await page.screenshot({path:'output/playwright/video-formula-mobile.png'});
  check(errors.length===0,'评分页面无脚本异常');
  return {passed:checks.length,checks};
 }finally{await page.evaluate(({key,old})=>{if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);},{key,old});await page.reload();}
}
