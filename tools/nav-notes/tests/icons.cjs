const assert = require('node:assert/strict');
module.exports = async function icons({browser,url,errors,shots}) {
  for (const width of [1440,390,320]) {
    const page = await browser.newPage({viewport:{width,height:width===1440?950:844},hasTouch:width<500,isMobile:width<500});
    page.setDefaultTimeout(4800);
    page.on('pageerror',e => errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
    await page.goto(url);
    const click = sel => width<500 ? page.tap(sel) : page.click(sel);
    await click('#addLinkBtn');
    await page.fill('#linkDefaultUrlInput','https://example.org');
    await page.fill('#linkTitleInput','图标测试');
    await click('#iconOptions summary');
    await click('[data-icon-mode=icon]');
    for (const [family,total] of [['brands',484],['regular',163],['solid',1390]]) {
      await click('[data-family='+family+']');
      assert.match(await page.innerText('#iconCount'),new RegExp('^'+total+' '));
      await click('#nextIcons');
      assert.match(await page.innerText('#iconCount'),/2 \//);
    }
    const family = width===1440 ? 'brands' : width===390 ? 'regular' : 'solid';
    await click('[data-family='+family+']');
    await page.locator('#iconFilters').evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.evaluate(()=>document.fonts.ready);
    if (shots) await page.screenshot({path:shots+'/'+width+'icons.png'});
    const name = width===1440 ? 'linux' : width===390 ? 'face-smile' : 'snowman';
    const id = family==='solid'? name : family+':'+name;
    await page.fill('#iconSearchInput','fa-'+name);
    await click('[data-pick-icon="'+id+'"]');
    assert(await page.isVisible('#linkIconPreview .fa-'+family+'.fa-'+name));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.querySelector('#linkForm .modal-body').scrollWidth<=document.querySelector('#linkForm .modal-body').clientWidth+1));
    await click('#linkForm [type=submit]');
    await page.reload();
    const tile = page.locator('.url-tile',{hasText:'图标测试'});
    await tile.locator(".fa-"+family+".fa-"+name).waitFor();
    if (width===1440) {
      const missing = await page.evaluate(async()=>{
        const {FA_ICONS,faMarkup} = await import('./platform/icons.js');
        const host=document.createElement('div');
        host.innerHTML=FA_ICONS.map(icon=>faMarkup(icon.id)).join('');
        document.body.append(host);
        await document.fonts.ready;
        return [...host.children].filter(el=>!el.offsetWidth || ['none','normal','""'].includes(getComputedStyle(el,'::before').content)).map(el=>el.className);
      });
      assert.deepEqual(missing,[]);
    }
    await page.close();
  }
  console.log('PASS: complete Font Awesome catalog, category paging, search and saved solid/regular/brand icons');
};
