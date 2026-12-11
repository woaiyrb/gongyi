async (page) => {
  const checks=[],errors=[],check=(ok,name)=>{if(!ok)throw new Error(name);checks.push(name);};
  page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
  await page.addInitScript(()=>{const add=window.addEventListener.bind(window);window.addEventListener=(type,...args)=>{if(type!=='beforeunload')add(type,...args);};});
  await page.goto('http://127.0.0.1:8787/examples/index.html#shooting');
  const key='weiguang-shooting-current-v2',videoKey='weiguang-video-library-v1';
  const old=await page.evaluate(({key,videoKey})=>({draft:localStorage.getItem(key),videos:localStorage.getItem(videoKey)}),{key,videoKey});
  try{
    await page.evaluate(({key,videoKey})=>{localStorage.setItem(key,'null');localStorage.removeItem(videoKey);},{key,videoKey});await page.reload();
    await page.locator('.document-import summary').click();
    await page.locator('#document-file').setInputFiles('output/document-fixtures/person.docx');
    await page.locator('#document-preview').waitFor({state:'visible'});
    check(await page.locator('.document-paragraph').count()===3,'DOCX识别三段并保留出处');
    check((await page.locator('#document-evidence').innerText()).includes('第2段'),'段落出处可见');
    await page.setViewportSize({width:375,height:900});await page.locator('#document-paragraphs').scrollIntoViewIfNeeded();await page.screenshot({path:'output/playwright/document-preview-mobile.png'});await page.setViewportSize({width:1440,height:900});
    await page.locator('.document-paragraph input').nth(2).uncheck();
    check(!(await page.locator('#document-review').inputValue()).includes('家人'),'取消家人段落不带入本人');
    await page.locator('#document-apply').click();
    check((await page.locator('#shoot-background').inputValue()).includes('文字交流'),'原文习惯直接带入，不压成分类');
    check(!(await page.locator('#shoot-privacy').isChecked()),'文档带入仍需核对脱敏');
    await page.locator('#shoot-audience').selectOption('disability');
    await page.locator('#shoot-ageGroup').selectOption('adult');
    await page.locator('#shoot-mobility').selectOption('free');
    await page.locator('#shoot-conditions').fill('本人选择用文字交流，可走动，志愿者有一部手机。');
    await page.locator('#shoot-privacy').check();
    await page.locator('#shooting-form button[type="submit"]').click();
    check(await page.locator('.interaction-card').count()===3,'助残得到三种中性互动');
    check(!/孩子|老人/.test(await page.locator('#shoot-choices').innerText()),'助残不套儿童老人称谓');
    await page.locator('#shoot-local').click();
    check((await page.locator('#field-guide h4').first().innerText()).includes('助残'),'助残进入可执行清单');
    await page.locator('#shoot-save').click();await page.reload();await page.locator('#shoot-plan').waitFor({state:'visible'});
    check(await page.locator('#shoot-audience').inputValue()==='disability','助残草稿恢复');
    await page.locator('#shoot-back-interactions').click();await page.locator('#shoot-back-profile').click();
    check(await page.locator('#shoot-document-source').isVisible(),'文档出处随草稿恢复');
    await page.locator('#shoot-document-source summary').click();
    check((await page.locator('#shoot-document-evidence').innerText()).includes('第2段'),'恢复原文仍可核对');
    await page.locator('#shoot-audience').selectOption('general');await page.locator('#shoot-projectName').fill('社区互助');
    check(await page.locator('#project-name-field').isVisible(),'支持自定义项目名');
    await page.getByRole('link',{name:'搜视频',exact:true}).click();
    const samples=[{url:'https://www.douyin.com/video/123456789',title:'虚构测试候选',metrics:{likes:'1.2万'},metricsSource:'测试数据，非真实作品'},{url:'https://www.xiaohongshu.com/explore/abcdef1234567890',title:'虚构测试二'}];
    await page.locator('#video-links').evaluate(el=>el.closest('details').open=true);
    await page.locator('#video-links').fill(JSON.stringify(samples));await page.locator('#video-import').click();
    await page.locator('#video-count').filter({hasText:'找到2条视频'}).waitFor();
    check((await page.locator('.video-candidate').first().innerText()).includes('12000'),'批量数据计数规范化');
    check((await page.locator('.video-candidate').first().innerText()).includes('播放 待核对'),'缺失指标不填零');
    await page.locator('#video-import').click();
    check(await page.locator('.video-candidate').count()===2,'重复链接合并');
    await page.locator('.video-candidate').first().getByText('带入拍摄参考',{exact:true}).click();
    check((await page.locator('#video-status').innerText()).includes('先记录实际看过'),'未看片不伪造结构分析');
    await page.locator('.video-candidate').first().locator('summary').click();
    await page.locator('.video-candidate [data-field="analysis"]').first().fill('测试观察：用本人自选的一处细节开头，再补过程与解释。');
    await page.locator('.video-candidate').first().getByText('带入拍摄参考',{exact:true}).click();
    check((await page.locator('#shoot-reference').inputValue()).includes('自选的一处细节'),'结构笔记与来源带入本次拍摄');
    check(await page.locator('#shooting').isVisible(),'带入参考自动切换到拍摄区');
    for(const width of [375,768,1440]){await page.setViewportSize({width,height:900});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'导入与候选库无横向溢出');}
    await page.setViewportSize({width:375,height:900});await page.locator('.document-import').scrollIntoViewIfNeeded();await page.screenshot({path:'output/playwright/document-import-mobile.png'});
    check(errors.length===0,'导入和候选库无脚本异常');return {passed:checks.length,checks};
  }finally{await page.evaluate(({key,videoKey,old})=>{for(const [k,value] of [[key,old.draft],[videoKey,old.videos]]){if(value===null)localStorage.removeItem(k);else localStorage.setItem(k,value);}},{key,videoKey,old});await page.reload();}
}
