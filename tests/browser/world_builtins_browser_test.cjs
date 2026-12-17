// Run via TestWorldBuiltinsBrowser. No external stations or market are used.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const shots = process.env.BOOKSTARK_WORLD_SHOTS;
assert.equal(new URL(origin).hostname, '127.0.0.1');

// Exercise an actual browser decoder, Web Audio and the 2D/3D shared player.
function tone() {
  const size = 16000 * 45;
  const wav = Buffer.alloc(size + 44);
  wav.write('RIFF');
  wav.writeUInt32LE(size + 36, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(size, 40);
  for (let i = 0; i < size; i += 2) wav.writeInt16LE(Math.round(2400 * Math.sin(i * .17)), 44 + i);
  return wav;
}
const wav = tone();
async function fixtures(route) {
  const url = new URL(route.request().url());
  if (url.origin === origin || (url.port === new URL(origin).port && /^tool-[a-f0-9]+\.localhost$/.test(url.hostname))) return route.continue();
  const headers = {'Access-Control-Allow-Origin':'*'};
  if (url.hostname === 'icecast.radiofrance.fr') return route.fulfill({body:wav, contentType:'audio/wav', headers});
  if (url.pathname.includes('json/countrycodes')) return route.fulfill({headers,json:['CN','FR','US'].map(name=>({name,stationcount:50}))});
  return route.fulfill({headers,json:[]});
}

(async()=>{
  const browser = await chromium.launch({args:['--disable-webgl']});
  const ctx = await browser.newContext({serviceWorkers:'block', viewport:{width:1440,height:940},locale:'zh-CN'});
  ctx.setDefaultTimeout(12000);
  let current;
  const errors = [];
  const shot = async name=>{
    if (!shots || !current || current.isClosed()) return;
    await fs.mkdir(shots, {recursive:true});
    await current.mouse.move(1,1);
    await current.waitForTimeout(360);
    await current.screenshot({path:path.join(shots,name+'.png')});
  };
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  const installs = async()=> (await (await ctx.request.get(origin+'/api/tool-installs')).json()).tools;
  try {
    const login = await ctx.request.post(origin+'/api/login', {data:{account:'admin',password:process.env.BOOKSTARK_TEST_PASSWORD}});
    assert.ok(login.ok());
    await ctx.route('**/*',fixtures);
    const world = current = await ctx.newPage();
    await world.goto(origin+'/world#tools');
    await world.locator('.workbench [data-builtin=radio]').waitFor();
    assert.deepEqual(await installs(),[]);
    await shot('30-builtins');
    const launch = async key=>{
      const [tab] = await Promise.all([world.waitForEvent('popup'),world.click('.workbench [data-builtin='+key+']')]);
      current = tab;
      const iframe = tab.frameLocator('#marketFrameHost iframe');
      await iframe.locator('html[data-voxel]').waitFor({state:'attached'});
      const tool = (await installs()).find(t=>t.source==='builtin:'+key);
      assert.equal(tool.source_kind,'builtin');
      assert.equal(tool.spatial.template,key);
      assert.equal(tab.url(),origin+'/tools/run/'+tool.id+'?view=voxel');
      assert.equal(await iframe.locator('body').evaluate(()=>{try{return !parent.document;}catch{return true;}}),true);
      return iframe;
    };
    const f = await launch('radio');
    assert.equal((await installs()).length,1);
    await f.locator('#vRoom').waitFor();
    const radioPage = current;
    const pullTab = radioPage.locator('#toolPullbar .bs-pullbar-tab');
    const pullbar = radioPage.locator('#toolPullbar');
    await radioPage.locator('#toolPullbar[data-voxel][data-room=radio]').waitFor();
    assert.equal(await radioPage.locator('.tool-runtime-exit').count(),0);
    await pullTab.press('ArrowDown');
    const backColor = () => pullbar.locator('#toolRuntimeBack').evaluate(el=>getComputedStyle(el).color);
    assert.equal(await backColor(),'rgb(53, 33, 9)', 'Cream 3D keys have dark lettering even on dark tools');
    await shot('35-radio-menu');
    await f.locator('#vPresets button').nth(1).click();
    await f.locator('#vName').filter({hasText:'音乐之声'}).waitFor();
    assert.equal(await f.locator('#vMHz').textContent(),'90.0');
    await f.locator('#vWorld').click();
    await f.locator('#vList strong').filter({hasText:'FIP Jazz'}).click();
    await f.locator('#vRoom[data-status=playing]').waitFor();
    await f.locator('.v-card.selected .v-heart').click();
    await f.locator('.v-card.selected [aria-pressed=true]').waitFor();
    await f.locator('#toast-root > *').first().waitFor({state:'hidden'});
    await shot('31-globe');
    await f.locator('.rg-next').click();
    assert.notEqual(await f.locator('#vSource').inputValue(),'FR');
    await f.locator('#vSource').selectOption('CN');
    await f.locator('#vQuery').fill('音乐之声');
    await f.locator('#vList strong').filter({hasText:'音乐之声'}).waitFor();
    await f.locator('#vStars').click();
    await f.locator('#vList strong').filter({hasText:'FIP Jazz'}).waitFor();
    await f.locator('#vBack').click();
    await f.locator('#vBands input').first().press('ArrowUp');
    assert.equal(await f.locator('#vBands input').first().inputValue(),'1');
    const volume = f.locator('#vVolume');
    await volume.press('ArrowLeft');
    const initial = Number(await volume.inputValue());
    const knob = await volume.boundingBox();
    await current.mouse.move(knob.x+knob.width/2,knob.y+knob.height/2);
    await current.mouse.down();
    await current.mouse.move(knob.x+knob.width/2,knob.y+knob.height/2+32,{steps:6});
    await current.mouse.up();
    assert.equal(Number(await volume.inputValue()),initial-20);
    const audio = f.locator('#audio-cors');
    const before = await audio.evaluate(el=>el.currentTime);
    assert.ok(before>0 && await audio.evaluate(el=>!el.paused && el.volume<.85));
    await f.locator('#vFlat').click();
    await f.locator('#view-main').waitFor();
    await radioPage.locator('#toolPullbar[data-tone=dark]:not([data-voxel])').waitFor();
    await pullTab.press('ArrowDown');
    assert.notEqual(await backColor(),'rgb(53, 33, 9)');
    assert.equal(await pullbar.locator('#toolRuntimeBack').getAttribute('href'),'/world');
    await shot('36-radio-flat');
    await f.locator('.v-open:visible').click();
    await f.locator('#vRoom').waitFor();
    await radioPage.locator('#toolPullbar[data-voxel] .bs-pullbar-tab[aria-expanded=false]').waitFor();
    assert.equal(await pullbar.locator('.bs-pullbar-actions').isVisible(),false);
    assert.equal(await pullTab.getAttribute('aria-expanded'),'false');
    assert.ok(await audio.evaluate(el=>!el.paused && el.currentTime)>=before);
    await shot('32-receiver');
    await f.locator('#vSleep').click();
    await f.locator('#modal-sleep [data-mins="15"]').click();
    await f.locator('#vSleep.lit').waitFor();
    await f.locator('#vEq').click();
    await f.locator('#eq-sliders input').first().waitFor();
    await f.locator('#btn-manage-back').click();
    await f.locator('#vPower').click();
    await f.locator('#vPower[aria-label="播放"]').waitFor();
    await f.locator('#vPresets button').nth(2).click();
    await f.locator('#vPresets button').nth(2).filter({hasText:'3'}).waitFor();
    await current.setViewportSize({width:390,height:844});
    await f.locator('#vLibrary').click();
    await f.locator('#vStars').click();
    await f.locator('#vList strong').filter({hasText:'FIP Jazz'}).waitFor();
    await f.locator('#vBack').click();
    await f.locator('#vWorld').click();
    await f.locator('#vSource').selectOption('FR');
    await f.locator('#toast-root > *').first().waitFor({state:'hidden'});
    for (const width of [320,376,480,490,390]) {
      await current.setViewportSize({width,height:844});
      const grip = await pullTab.boundingBox();
      const controls = await f.locator('.v-nav button:visible').evaluateAll(nodes=>nodes.map(n=>{
        const {x,right} = n.getBoundingClientRect();
        return {id:n.id,x,right};
      }));
      assert.equal(controls.length,4);
      for (const button of controls)
        assert.ok(grip.x+grip.width < button.x || button.right < grip.x, 'Tab leaves '+button.id+' free at '+width+'px');
    }
    await shot('33-mobile-globe');
    await f.locator('#vBack').click();
    const mute = await f.locator('#vMute').boundingBox();
    const keys = await f.locator('#vPresets').boundingBox();
    assert.ok(mute.y+mute.height < keys.y, 'Mobile knob label clears the preset keys');
    await f.locator('#vFlat').click();
    await f.locator('.v-open:visible').click();
    await shot('34-mobile-radio');
    await radioPage.locator('#toolPullbar[data-voxel] .bs-pullbar-tab[aria-expanded=false]').waitFor();
    await pullTab.click();
    await radioPage.locator('#toolRuntimeFullscreen').waitFor();
    await shot('37-radio-mobile-menu');
    await current.reload();
    await f.locator('#vPresets button[title*="FIP Jazz"]').waitFor();
    assert.equal(await f.locator('#vFav').getAttribute('aria-pressed'),'true');
    await current.close();
    console.log('PASS radio, local audio, globe, library, EQ, timer, presets, switching skins and reload');

    const vault = await launch('vault');
    await vault.locator('#masterPassword').waitFor();
    await vault.locator('#confirmMasterPassword').waitFor();
    await vault.locator('#lockScreen .room-switch').click();
    await current.locator('#toolPullbar:not([data-voxel]) .bs-pullbar-tab').press('ArrowDown');
    await shot('38-vault-flat');
    await current.close();
    const tv = await launch('tv');
    await tv.locator('#room-remote').waitFor();
    await current.close();
    assert.equal((await installs()).length,3);
    await world.click('.drawer-btn');
    await world.waitForSelector('.drawer .tapes[aria-busy=false],.drawer .tapes:not([aria-busy])');
    assert.equal(await world.locator('.drawer [data-builtin]').count(),3);
    assert.equal(await world.locator('.drawer .room-card, .drawer .installed').count(),0);

    // Installed PWA standalone mode must open 3D built-ins and same-origin links in the same window (no Custom Tab bar).
    const pwa = await world.context().newPage();
    pwa.on('pageerror',e=>errors.push(e.message));
    await pwa.addInitScript(()=>{ Object.defineProperty(navigator,'standalone',{configurable:true,get:()=>true}); });
    let popupOpened = false;
    pwa.on('popup',()=>{ popupOpened = true; });
    await pwa.goto(origin+'/world#tools');
    await pwa.waitForSelector('.workbench [data-builtin=radio]');
    assert.equal(await pwa.locator('link[rel=manifest]').getAttribute('href'),'/manifest.json');
    assert.equal(await pwa.locator('#viewAll').getAttribute('target'),null);
    assert.equal(await pwa.locator('#searchForm').getAttribute('target'),null);
    await Promise.all([
      pwa.waitForURL(/\/tools\/run\/\d+\?view=voxel$/),
      pwa.click('.workbench [data-builtin=radio]')
    ]);
    assert.equal(popupOpened,false,'Standalone PWA should not open a _blank popup/Custom Tab');
    assert.equal(await pwa.locator('link[rel=manifest]').getAttribute('href'),'/manifest.json');
    assert.equal(await pwa.locator('meta[name=theme-color]').getAttribute('content'),'#183e35');
    await pwa.close();

    assert.deepEqual(errors,[]);
    console.log('PASS fresh account opens the three isolated built-ins without duplicate drawer cards and keeps PWA standalone in-window');
  } catch(err) {
    console.error(errors);
    await shot('builtin-failure');
    throw err;
  } finally { await browser.close(); }
})();
