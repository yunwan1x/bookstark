const REPO_ROOT = require('./repo-root.cjs');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const origin=process.env.BOOKSTARK_TEST_ORIGIN;
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:1000}});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 async function update(action) { const [response]=await Promise.all([page.waitForResponse(r=>r.request().headers()['x-bookstark-feed']==='content'),action()]);assert.equal(response.status(),200);await page.waitForFunction(()=>!document.querySelector('.public-content').hasAttribute('aria-busy')); }
 async function navigate(locator) { if(await locator.evaluate(n=>Boolean(n.closest('.public-content'))))return update(()=>locator.click());const [response]=await Promise.all([page.waitForNavigation(),locator.click()]);assert.equal(response.status(),200); }
 try {
  await page.goto(origin+'/?type=article');
  await navigate(page.locator('.public-nav a').nth(3));
  await update(()=>page.goBack());assert.equal(new URL(page.url()).pathname,'/');
  assert.equal(await page.locator('.public-entry').count(),15);
  await page.evaluate(()=>document.fonts.ready);
  const icons=await page.locator('.public-article-icon i').evaluateAll(nodes=>nodes.map(n=>({name:n.className,glyph:getComputedStyle(n,'::before').content,font:getComputedStyle(n).fontFamily})));
  assert.equal(icons.length,15);
  assert.equal(new Set(icons.map(i=>i.name)).size,15,'same-page article icons must be unique');
  for(const icon of icons){assert.ok(icon.glyph&&icon.glyph!=='none'&&icon.glyph!=='normal');assert.ok(icon.font.includes('Font Awesome 6 Free'));}
  await navigate(page.locator('.public-pagination a').last());assert.equal(await page.locator('.public-entry').count(),2);
  await navigate(page.locator('.public-categories a').nth(1));assert.equal(new URL(page.url()).searchParams.get('page'),'1');
  assert.equal(new URL(page.url()).searchParams.get('label'),'工具');
  await page.locator('#publicSearch [name=keyword]').fill('Workspace article 03');
  await update(()=>page.locator('#publicSearch [name=keyword]').press('Enter'));
  assert.equal(await page.locator('.public-entry').count(),1);
  assert.ok((await page.locator('.public-entry').innerText()).includes('article 03'));
  await update(()=>page.locator('#publicSort').selectOption({label:'最近更新'}));
  assert.equal(new URL(page.url()).searchParams.get('keyword'),'Workspace article 03');
  assert.equal(new URL(page.url()).searchParams.get('label'),'工具');
  await page.locator('#publicSearch [name=keyword]').fill('no-matching-record');await update(()=>page.locator('#publicSearch [name=keyword]').press('Enter'));await page.locator('.public-empty').waitFor();
  await page.goto(origin+'/shares?type=note&sort=updated');
  const loginHref=await page.locator('.public-login').getAttribute('href');
  assert.equal(new URL(loginHref,origin).searchParams.get('next'),'/shares?type=note&sort=updated');
  await navigate(page.locator('.public-login'));assert.ok(await page.evaluate(()=>Boolean(sessionStorage.getItem('bookstark:public-login-return'))));
  const login=await context.request.post(origin+'/api/login',{data:{account:'admin',password:process.env.BOOKSTARK_TEST_PASSWORD}});assert.equal(login.status(),200);
  await page.goto(origin+'/shares?type=note&sort=updated');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('bookstark:public-login-return')),null);
  await page.locator('#user-menu-trigger').click();await page.locator('#user-menu-dropdown').waitFor({state:'visible'});await page.keyboard.press('Escape');
  for (const type of ['article','note','book','bookmark']) {
   await page.goto(origin+'/shares?type='+type);
   assert.equal(await page.locator('.public-nav a[aria-current]').count(),1);
   const kind=new URL(await page.locator('.public-nav a[aria-current]').getAttribute('href'),origin).searchParams.get('type');assert.equal(kind,type);
   assert.equal(await page.locator('.header-plaza-link.active').count(),1);
   for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:1000});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+type+' '+width);
   }
   if(type==='note') {
    await page.locator('[data-note-content] strong').waitFor();
    await page.locator('[data-note-action=expand]').click();await page.locator('#shareNoteViewerOverlay').waitFor({state:'visible'});await page.keyboard.press('Escape');
   }
   if(type==='bookmark')assert.equal(await page.locator('.public-bookmark-domain').innerText(),'example.com');
   await page.screenshot({path:'/tmp/bookstark-square-real-'+type+'.png'});
  }

  await page.goto(origin+'/shares?type=book');
  assert.equal(await page.locator('.public-book-card').count(),4);
  assert.equal(await page.locator('.public-info>section').count(),5);
  assert.equal(await page.locator('#marketShortcuts').count(),0,'removed My tools card stays absent');
  assert.equal(await page.locator('.public-tools-card .local-tool-grid a').count(),6);
  assert.ok(await page.evaluate(()=>document.querySelector('#publicSearch').getBoundingClientRect().top>=document.querySelector('.public-nav').getBoundingClientRect().bottom));
  const covers=await page.locator('.public-book-cover').evaluateAll(ns=>ns.map(n=>n.className));
  await page.reload();assert.deepEqual(await page.locator('.public-book-cover').evaluateAll(ns=>ns.map(n=>n.className)),covers);
  for (const theme of ['light','nvidia','apple']) {
   await page.evaluate(theme=>window.BookStarkTheme.apply(theme),theme);
   for (const width of [1440,390,320]) {
    await page.setViewportSize({width,height:1080});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'book widget overflow '+theme+width);
    const boxes=await page.locator('.public-book-card').evaluateAll(ns=>ns.map(n=>({x:n.offsetLeft,y:n.offsetTop,w:n.offsetWidth})));
    if(width===1440)assert.equal(boxes[0].y,boxes[1].y);
    else assert.ok(boxes[1].y>boxes[0].y);
    await page.screenshot({path:'/tmp/bookstark-widgets-'+theme+'-'+width+'.png',fullPage:true});
   }
  }
  await page.setViewportSize({width:1440,height:1080});
  await page.goto(origin+'/shares?type=book&keyword=Workspace');
  assert.equal(await page.locator('.public-book-card').count(),1);
  const one=await page.locator('.public-book-card').boundingBox(), grid=await page.locator('.public-items-book').boundingBox();
  assert.ok(one.width<grid.width*.6,'single book must not stretch');
  await navigate(page.locator('.public-nav a').nth(1));assert.equal(new URL(page.url()).searchParams.get('keyword'),null);
  const calculator=page.locator('.public-calculator');
  const expression=calculator.locator('#publicCalculatorExpression');
  const answer=calculator.locator('#publicCalculatorResult');
  const keys=calculator.locator('.public-calculator-keys button');
  assert.deepEqual(await keys.allTextContents(),['sin','cos','tan','log','ln','(',')','π','x²','√','xʸ','x!','|x|','%','∫','7','8','9','÷','AC','4','5','6','×','−','1','2','3','+','=']);
  assert.equal(await answer.textContent(),'0');
  const pressCalculatorKey=key=>calculator.locator(`button[data-calc-key="${key}"]`).click();
  for(const key of ['sin(','3','0',')','²','+','√','8','1'])await pressCalculatorKey(key);
  await calculator.locator('button[type=submit]').click();
  assert.equal(await answer.textContent(),'9.25','the reference expression evaluates in degree mode');
  await pressCalculatorKey('×');await pressCalculatorKey('2');
  await calculator.locator('button[type=submit]').click();assert.equal(await answer.textContent(),'18.5','operators continue from the previous result');
  await pressCalculatorKey('clear');assert.equal(await expression.inputValue(),'');
  for(const [value,wanted] of [
   ['log(100)+ln(e)','3'],['cos(60)+tan(45)','1.5'],['2(3+4)-3²','5'],['2^3^2','512'],['2^-2','0.25'],
   ['0.1+0.2','0.3'],['1÷0','除数不能为 0'],['√(-1)','数值超出函数定义域'],
   ['tan(90)','数值超出函数定义域'],['sin(30','请检查数字、运算符和括号'],['1e500','数值超出计算范围'],
   ['5!+abs(-4)+50%×20','134'],['∛(-8)+3³','25'],['3ⁿ√(-8)','-2'],['4⁻¹+2 mod 5','2.25'],
   ['acos(0)+atan(1)','135'],['pow10(2)+exp(0)','101'],['171!','数值超出计算范围'],
  ]){
   await expression.fill(value);await expression.press('Enter');
   assert.equal(await answer.textContent(),wanted,value);
  }
  await calculator.locator('[data-calc-angle=rad]').click();
  await expression.fill('sin(π/2)');await expression.press('=');
  assert.equal(await answer.textContent(),'1');
  await calculator.locator('[data-calc-angle=deg]').click();
  assert.equal(await answer.textContent(),'0.0274121335920443','switching angle units updates the result');
  await expression.fill('2+3');await expression.press('Enter');
  await expression.press('+');await expression.press('4');await expression.press('Enter');
  assert.equal(await answer.textContent(),'9','hardware keyboard continues from the previous result');
  await expression.fill('12');await pressCalculatorKey('backspace');assert.equal(await expression.inputValue(),'1');
  await expression.press('Escape');assert.equal(await answer.textContent(),'0');
  const shift=calculator.locator('#publicCalculatorShift');
  const equals=calculator.locator('button[type=submit]');
  await shift.click();
  assert.deepEqual((await keys.allTextContents()).slice(0,15),['sin⁻¹','cos⁻¹','tan⁻¹','10ˣ','eˣ','(',')','π','x³','³√','ⁿ√x','Σ','1/x','mod','d/dx']);
  await pressCalculatorKey('sin(');
  assert.equal(await shift.getAttribute('aria-pressed'),'false','SHIFT is consumed by an alternate key');
  assert.equal(await expression.inputValue(),'sin⁻¹(');
  for(const key of ['0','.','5',')'])await pressCalculatorKey(key);
  assert.equal(await expression.inputValue(),'sin⁻¹(0.5)');
  await equals.click();assert.equal(await answer.textContent(),'30');
  const operands=calculator.locator('#publicCalculatorOperands');
  const lower=calculator.locator('#publicCalculatorLower');
  const upper=calculator.locator('#publicCalculatorUpper');
  const fn=calculator.locator('#publicCalculatorFunction');
  await pressCalculatorKey('integral');
  await operands.waitFor();
  assert.equal(await expression.isVisible(),false,'expanded operands stay inside the display');
  await lower.fill('0');await upper.fill('1');
  await pressCalculatorKey('variable');await pressCalculatorKey('²');
  assert.equal(await fn.inputValue(),'x²','touch keypad can enter the integration variable');
  await equals.click();
  assert.equal(await answer.textContent(),'≈ 0.3333333333');
  await lower.fill('1');await upper.fill('0');await equals.click();
  assert.equal(await answer.textContent(),'≈ -0.3333333333');
  await calculator.locator('#publicCalculatorCloseOperands').click();
  await operands.waitFor({state:'hidden'});
  assert.ok(Number(await expression.inputValue())<0,'a completed result can continue in the regular expression');
  await shift.click();await pressCalculatorKey('integral');
  assert.equal(await upper.isVisible(),false,'the derivative needs one evaluation point');
  await lower.fill('2');await fn.fill('x^3');await fn.press('Enter');
  assert.ok(Math.abs(Number((await answer.textContent()).replace('≈ ',''))-12)<0.00001,'differentiate at the chosen point');
  await lower.fill('0');await fn.fill('abs(x)');await equals.click();
  assert.ok((await answer.textContent()).includes('无法稳定求值'),'report a cusp as non-differentiable');
  await shift.click();await pressCalculatorKey('!');
  await lower.fill('1');await upper.fill('4');await fn.fill('x²');await equals.click();
  assert.equal(await answer.textContent(),'30');
  await upper.fill('10001');await equals.click();
  assert.ok((await answer.textContent()).includes('10000'),'sums are bounded');
  await page.setViewportSize({width:320,height:850});
  assert.ok(await keys.evaluateAll(buttons=>buttons.every(button=>button.getBoundingClientRect().height>=44&&button.getBoundingClientRect().width>=44)),'five columns fit 44px touch targets at 320px');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'calculator does not cause mobile overflow');
  await page.setViewportSize({width:768,height:850});
  assert.ok(await calculator.evaluate(card=>card.scrollWidth<=card.clientWidth),'the extended operator display fits the compact desktop card');
  await pressCalculatorKey('clear');
  await page.setViewportSize({width:320,height:850});
  const shortResultHeight=(await answer.boundingBox()).height;
  await expression.fill('sin(30)² + √81 + 123456789 ÷ 7');
  await expression.press('Enter');
  assert.equal(await answer.textContent(),'17636693.3928571');
  assert.equal((await answer.boundingBox()).height,shortResultHeight,'long results stay on one line');
  const resultLayout=await answer.evaluate(el=>{
   const style=getComputedStyle(el);
   return {fontSize:style.fontSize,align:style.textAlign,divider:style.borderTopWidth,
    fits:el.scrollWidth<=el.clientWidth};
  });
  assert.deepEqual(resultLayout,{fontSize:'18px',align:'left',divider:'1px',fits:true});
  assert.equal(await expression.evaluate(el=>getComputedStyle(el).fontSize),resultLayout.fontSize);
  const scientificResult='-1.23456789012345e-200';
  await expression.fill(scientificResult);
  await expression.press('Enter');
  assert.equal(await answer.textContent(),scientificResult);
  assert.equal((await answer.boundingBox()).height,shortResultHeight,'scientific notation stays on one line');
  assert.equal(await answer.evaluate(el=>getComputedStyle(el).overflowX),'auto','oversized results can scroll horizontally');
  const expressionViewport=()=>expression.evaluate(el=>({
   top:el.scrollTop, height:el.clientHeight, line:Number.parseFloat(getComputedStyle(el).lineHeight),
   bottom:el.scrollHeight-el.clientHeight, horizontal:el.scrollWidth-el.clientWidth,
  }));
  await expression.fill('1234567890'.repeat(3));
  const twoLines=await expressionViewport();
  assert.ok(Math.abs(twoLines.height-2*twoLines.line)<1,'the expression viewport is two lines high');
  assert.equal(twoLines.bottom,0,'two lines fit without scrolling');
  assert.equal(twoLines.horizontal,0,'long runs of digits wrap');
  const longDigits='1234567890'.repeat(9);
  await expression.fill(longDigits);
  await expression.evaluate(el=>{el.scrollTop=0;});
  await pressCalculatorKey('7');
  assert.equal(await expression.inputValue(),longDigits+'7');
  const tail=await expressionViewport();
  assert.ok(tail.bottom>0 && Math.abs(tail.top-tail.bottom)<1,'screen keys keep the new digits visible');
  await expression.press('Control+Home');
  await pressCalculatorKey('9');
  assert.equal(await expression.inputValue(),'9'+longDigits+'7');
  assert.equal((await expressionViewport()).top,0,'editing the beginning keeps it in view');
  await expression.press('Control+End');
  await expression.press('8');
  const typedTail=await expressionViewport();
  assert.ok(Math.abs(typedTail.top-typedTail.bottom)<1,'the hardware keyboard follows the last line');
  const longSum=Array(40).fill('1').join('+');
  await expression.fill(longSum);
  await expression.press('Enter');
  assert.equal(await answer.textContent(),'40');
  assert.equal(await expression.inputValue(),longSum,'Enter calculates without adding a new line');
  await pressCalculatorKey('clear');
  assert.equal((await expressionViewport()).top,0,'clear resets the scroll');
  await page.setViewportSize({width:1440,height:1080});
  // Real timezone calculation, including DST and date differences.
  for(const instant of ['2026-11-20T12:30:00Z','2026-07-20T23:30:00Z']){
   await page.clock.install({time:new Date(instant)});
   await page.reload();
   const times=await page.locator('[data-clock-zone] time').allTextContents();
   assert.deepEqual(times,instant.includes('11-20')?['20:30','12:30','07:30']:['07:30','00:30','19:30']);
   const winter=instant.includes('11-20');
   assert.deepEqual(await page.locator('[data-clock-zone]').evaluateAll(rows=>rows.map(r=>r.classList.contains('is-night'))),winter?[true,false,false]:[false,true,true]);
   assert.deepEqual(await page.locator('.public-clock-hour').evaluateAll(hands=>hands.map(h=>h.getAttribute('transform'))),winter?['rotate(255 50 50)','rotate(15 50 50)','rotate(225 50 50)']:['rotate(225 50 50)','rotate(15 50 50)','rotate(225 50 50)']);
   assert.deepEqual(await page.locator('[data-clock-date]').allTextContents(),winter?['11月20日','11月20日','11月20日']:['7月21日','7月21日','7月20日']);
   await page.clock.runFor(2000);
   assert.deepEqual(await page.locator('.public-clock-second').evaluateAll(hands=>hands.map(h=>h.getAttribute('transform'))),Array(3).fill('rotate(12 50 50)'));
   assert.deepEqual(await page.locator('.public-clock-minute').evaluateAll(hands=>hands.map(h=>h.getAttribute('transform'))),Array(3).fill('rotate(180.2 50 50)'));

  }
  // Exercise native media with a generated WAV, without depending on an external stream.
  await page.clock.resume();
  const wav=Buffer.alloc(44+16000*2);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
  let requests=0, fail=false;
  await page.route('https://stream.srg-ssr.ch/**',route=>{requests++;return fail?route.abort():route.fulfill({contentType:'audio/wav',body:wav});});
  await page.reload();assert.equal(requests,0,'radio must not preload/autoplay');
  assert.equal(await page.locator('#publicRadioStation').count(),0,'preset dropdown is removed');
  assert.equal(await page.locator('#publicRadioCacheNote').isVisible(),false,'fixed local-cache explanation is removed');
  assert.equal(await page.locator('#publicRadioCacheNote').textContent(),'');
  await page.locator('#publicRadioFavoriteQuery').waitFor({state:'visible'});
  await page.locator('#publicRadioFavoritesEmpty').waitFor({state:'visible'});
  await page.locator('#publicRadioFavorite').click();
  assert.equal(await page.locator('#publicRadioFavoriteCount').textContent(),'1');
  assert.equal(requests,0,'favoriting must not start playback');
  await page.reload();assert.equal(await page.locator('#publicRadioFavoriteCount').textContent(),'1');
  assert.equal(await page.locator('#publicRadioFavorite').getAttribute('aria-pressed'),'true');
  assert.equal(requests,0,'restoring favorites must not autoplay');
  const other=await context.newPage();await other.goto(origin+'/shares');
  await page.locator('#publicRadioFavorite').click();
  await other.waitForFunction(()=>document.getElementById('publicRadioFavoriteCount').textContent==='0');
  await page.locator('#publicRadioFavorite').click();
  await other.waitForFunction(()=>document.getElementById('publicRadioFavoriteCount').textContent==='1');await other.close();
  await page.locator('#publicRadioPlay').click();
  await page.waitForFunction(()=>!document.getElementById('publicRadioAudio').paused);
  await page.locator('#publicRadioDiscoverTab').click();
  const presets=page.locator('#publicRadioPresets');
  await presets.hover();
  assert.equal(await presets.evaluate(list=>list.scrollHeight-list.clientHeight),0);
  const pageScrollBeforeWheel=await page.evaluate(()=>window.scrollY);
  await page.mouse.wheel(0,120);
  await page.waitForFunction(y=>window.scrollY>y,pageScrollBeforeWheel,{timeout:5000});
  await page.locator('.public-radio-preset').filter({hasText:'Swiss Jazz'}).click();
  await page.waitForFunction(()=>document.getElementById('publicRadioAudio').src.includes('rsj'));
  const volume=page.locator('#publicRadioVolume'),volumeToggle=page.locator('#publicRadioVolumeToggle'),volumePanel=page.locator('#publicRadioVolumePanel');
  const volumeTabs=page.locator('.public-radio-tabs');
  const tabTop=await volumeTabs.evaluate(el=>el.offsetTop);
  await volume.waitFor({state:'hidden'});
  await volumeToggle.hover();
  assert.equal(await volumeToggle.getAttribute('aria-expanded'),'false','hover must not show the slider');
  await volumeToggle.click();
  await volume.waitFor({state:'visible'});
  assert.equal(await volumeTabs.evaluate(el=>el.offsetTop),tabTop,'opening volume must not shift the station tabs');
  await volume.fill('0.25');
  assert.equal(await page.locator('#publicRadioAudio').evaluate(a=>a.volume),.25);
  assert.equal(await page.locator('#publicRadioVolumeValue').textContent(),'25%');
  await volume.press('Escape');
  assert.equal(await volumeToggle.evaluate(el=>document.activeElement===el),true);
  await volumePanel.waitFor({state:'hidden'});
  await volumeToggle.click();await volumeToggle.click();await volumePanel.waitFor({state:'hidden'});
  await page.setViewportSize({width:768,height:1000});
  assert.ok((await page.locator('#publicRadioCurrent').boundingBox()).width>=48,'compact desktop leaves room for the station name');
  await page.setViewportSize({width:320,height:740});
  await volumeToggle.click();
  const popover=await volumePanel.boundingBox(),radioCard=await page.locator('.public-radio').boundingBox();
  assert.ok(popover.x>=radioCard.x&&popover.x+popover.width<=radioCard.x+radioCard.width,'volume popover fits the mobile card');
  assert.ok((await volumeToggle.boundingBox()).width>=44,'mobile speaker button is easy to tap');
  await page.locator('#publicRadioHeading').click();await volumePanel.waitFor({state:'hidden'});
  await page.setViewportSize({width:1440,height:1080});
  await page.locator('#publicRadioPlay').click();assert.equal(await page.locator('#publicRadioPlay').getAttribute('aria-pressed'),'false');
  await page.reload();assert.equal(await page.locator('#publicRadioCurrent').textContent(),'Swiss Jazz');
  await volume.waitFor({state:'hidden'});await volumeToggle.click();
  assert.equal(await volume.inputValue(),'0.25');
  assert.equal(await page.locator('#publicRadioVolumeValue').textContent(),'25%');
  await volumeToggle.click();
  fail=true;await page.locator('#publicRadioPlay').click();await page.waitForFunction(()=>document.getElementById('publicRadioStatus').textContent.includes('失败'));
  assert.equal(await page.locator('#publicRadioPlay').getAttribute('aria-pressed'),'false');

  // Directory results are untrusted; keep controls independent from the page search.
  let directoryCalls=0, directoryMode='results', requested;
  const directoryStation={name:'<img src=x onerror=alert(1)> Test Jazz',url_resolved:'https://test-radio.example/jazz.mp3',countrycode:'US',tags:'jazz,smooth',codec:'MP3',hls:0,homepage:'javascript:alert(1)'};
  await page.route('https://*.api.radio-browser.info/**',async route=>{
   if(new URL(route.request().url()).pathname.includes('/countrycodes'))return route.fulfill({json:[{name:'CN'},{name:'US'},{name:'CH'},{name:'DE'},{name:'<script>'}]});
   directoryCalls++;requested=new URL(route.request().url());
   if(directoryMode==='failover'&&requested.hostname.startsWith('de1'))return route.fulfill({status:503,body:''});
   if(directoryMode==='error')return route.fulfill({status:503,body:''});
   if(directoryMode==='stale'&&requested.searchParams.get('name')==='old'){await new Promise(r=>setTimeout(r,200));return route.fulfill({json:[{...directoryStation,name:'OLD RESULT'}]}).catch(()=>{});}
   if(directoryMode==='empty')return route.fulfill({json:[]});
   if(directoryMode==='paged')return route.fulfill({json:requested.searchParams.get('offset')==='0'?Array.from({length:40},(_,i)=>({...directoryStation,name:'Station '+i,url_resolved:'https://test-radio.example/'+i+'.mp3'})):[]});
   return route.fulfill({json:[directoryStation,directoryStation,{...directoryStation,url_resolved:'http://insecure.example/a'}, {name:'bad',url_resolved:'javascript:alert(1)'}]});
  });
  await page.route('https://test-radio.example/**',route=>route.fulfill({contentType:'audio/wav',body:wav}));
  await page.reload();assert.equal(directoryCalls,0,'directory must be lazy');
  await page.locator('#publicRadioDiscoverTab').click();assert.equal(directoryCalls,0);
  directoryMode='failover';await page.locator('#publicRadioGenre').selectOption('jazz');
  await page.waitForFunction(()=>document.querySelectorAll('.public-radio-result').length===1);
  assert.equal(requested.searchParams.get('tag'),'jazz');assert.ok(directoryCalls>=2,'mirror failover');
  assert.equal(await page.locator('.public-radio-result img').count(),0,'station title must be text');
  const pausedBeforeFavorite=await page.locator('#publicRadioAudio').evaluate(audio=>audio.paused);
  await page.locator('#publicRadioResults [data-radio-save]').first().click();
  assert.equal(await page.locator('#publicRadioAudio').evaluate(audio=>audio.paused),pausedBeforeFavorite,'search-result star must not play');
  assert.equal(await page.locator('#publicRadioFavoriteCount').textContent(),'2');
  const directoryBeforeFavoriteSearch=directoryCalls,pausedBeforeSearch=await page.locator('#publicRadioAudio').evaluate(audio=>audio.paused),favoriteURL=page.url();
  await page.locator('#publicRadioFavoritesTab').click();
  await page.locator('#publicRadioFavoriteQuery').fill('sWiSs');
  assert.equal(await page.locator('#publicRadioFavorites .public-radio-favorite-play').count(),1);
  assert.equal(await page.locator('#publicRadioFavoriteCount').textContent(),'2','filtering must not delete favorites');
  await page.locator('#publicRadioFavoriteQuery').press('Enter');assert.equal(page.url(),favoriteURL);
  await page.locator('#publicRadioFavoriteQuery').fill('Test Jazz');assert.equal(await page.locator('#publicRadioFavorites .public-radio-favorite-play').count(),1);
  await page.locator('#publicRadioFavoriteQuery').fill('not-a-saved-station');
  await page.locator('#publicRadioFavoritesNoResults').waitFor({state:'visible'});assert.equal(await page.locator('#publicRadioFavoritesEmpty').isVisible(),false);
  await page.locator('#publicRadioFavoriteQuery').fill('');assert.equal(await page.locator('#publicRadioFavorites .public-radio-favorite-play').count(),2);
  assert.equal(directoryCalls,directoryBeforeFavoriteSearch,'favorites search must stay local');
  assert.equal(await page.locator('#publicRadioAudio').evaluate(audio=>audio.paused),pausedBeforeSearch,'filtering favorites must not change playback');
  await page.locator('#publicRadioDiscoverTab').click();
  await page.locator('.public-radio-result').click();await page.waitForFunction(()=>!document.getElementById('publicRadioAudio').paused);
  assert.equal(await page.locator('.public-radio a[href^="http"]:visible').count(),0,'the list view has no source links');
  await page.locator('#publicRadioPlay').click();await page.reload();
  assert.ok((await page.locator('#publicRadioCurrent').textContent()).includes('Test Jazz'));
  assert.equal(await page.locator('#publicRadioFavoriteCount').textContent(),'2');
  assert.equal(await page.locator('#publicRadioPlay').getAttribute('aria-pressed'),'false','restore must not autoplay');
  await page.locator('#publicRadioDiscoverTab').click();
  directoryMode='results';
  const regionDialog=page.locator('#publicRadioRegionDialog');
  const regionOpen=page.locator('#publicRadioRegionOpen');
  const country=page.locator('#publicRadioCountry');
  const countryQuery=country.locator('input[type=search]');
  await page.locator('#publicRadioGenre').selectOption('jazz');
  await page.waitForFunction(()=>document.querySelector('#publicRadioResults').getAttribute('aria-busy')==='false');
  const heightBeforeDialog=(await page.locator('.public-radio').boundingBox()).height;
  await regionOpen.click();
  await regionDialog.waitFor();
  assert.equal((await page.locator('.public-radio').boundingBox()).height,heightBeforeDialog,'the region dialog does not add sidebar height');
  await countryQuery.fill('瑞士');
  await country.locator('[data-bs-selection-value="CH"]').waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('#publicRadioCountry [role=option]').length===1);
  const callsBefore=directoryCalls;await countryQuery.press('Enter');
  await regionDialog.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.querySelector('#publicRadioResults').getAttribute('aria-busy')==='false');
  assert.equal(requested.searchParams.get('countrycode'),'CH');assert.equal(directoryCalls,callsBefore+1,'country selection should search once');
  assert.equal(requested.searchParams.get('tag'),'jazz','the genre remains applied when choosing a region');
  assert.ok(await regionOpen.evaluate(el=>document.activeElement===el),'choosing a region returns focus to the trigger');
  await regionOpen.click();await countryQuery.fill('United States');await country.locator('[data-bs-selection-value="US"]:only-child').waitFor();
  await countryQuery.fill('CN');await country.locator('[data-bs-selection-value="CN"]:only-child').waitFor();
  await countryQuery.fill('USA');
  await country.locator('[data-bs-selection-value="US"]:only-child').waitFor();
  await country.locator('input[type=search]').fill('no-country-found');await country.locator('.bs-selection-status').waitFor();assert.equal(await country.locator('[role=option]').count(),0);
  await countryQuery.press('Escape');await regionDialog.waitFor({state:'hidden'});
  directoryMode='empty';await page.locator('#publicRadioQuery').fill('none');await page.locator('#publicRadioSearch button[type=submit]').click();
  await page.waitForFunction(()=>document.getElementById('publicRadioSearchStatus').textContent.includes('没有匹配'));
  directoryMode='error';await page.locator('#publicRadioSearch button[type=submit]').click();await page.waitForFunction(()=>document.getElementById('publicRadioSearchStatus').textContent.includes('暂时不可用'));
  directoryMode='stale';await page.locator('#publicRadioQuery').fill('old');await page.locator('#publicRadioSearch button[type=submit]').click();await page.locator('#publicRadioQuery').fill('new');await page.locator('#publicRadioSearch button[type=submit]').click();
  await page.waitForFunction(()=>document.querySelectorAll('.public-radio-result').length===1);await page.waitForTimeout(250);
  assert.ok(!(await page.locator('#publicRadioResults').innerText()).includes('OLD RESULT'));
  directoryMode='paged';await page.locator('#publicRadioSearch button[type=submit]').click();await page.locator('#publicRadioMore').waitFor({state:'visible'});await page.locator('#publicRadioMore').click();await page.locator('#publicRadioMore').waitFor({state:'hidden'});assert.equal(requested.searchParams.get('offset'),'40');assert.equal(requested.searchParams.get('countrycode'),'CH');
  await regionOpen.click();await countryQuery.fill('');await country.locator('[data-bs-selection-value=""]').waitFor();await country.locator('[data-bs-selection-value=""]').click();await page.waitForFunction(()=>document.querySelector('#publicRadioResults').getAttribute('aria-busy')==='false');assert.equal(requested.searchParams.get('countrycode'),'');
  // The globe is a lazy country filter for the same station list and player.
  const globeRequests=[];
  page.on('request',request=>{if(/\/radio-globe[/.]/.test(request.url()))globeRequests.push(request.url());});
  await page.reload();await page.locator('#publicRadioDiscoverTab').click();
  assert.equal(await regionDialog.isVisible(),false);
  assert.equal(globeRequests.length,0,'list view should not fetch the globe');
  directoryMode='results';
  const globe=page.locator('#publicRadioGlobe');
  await regionOpen.click();await globe.waitFor();
  assert.equal(globeRequests.length,3,'globe script, photograph and country geometry load together');
  let globeBox=await globe.boundingBox();
  const globeChoices=page.locator('#publicRadioGlobeChoices');
  const zoomIn=page.locator('#publicRadioGlobeZoomIn'),zoomOut=page.locator('#publicRadioGlobeZoomOut');
  await globe.click();
  await page.locator('#publicRadioResults .public-radio-result').waitFor();
  assert.equal(requested.searchParams.get('countrycode'),'LY','a large country still filters directly');
  await regionDialog.waitFor({state:'hidden'});
  await regionOpen.click();await globe.waitFor();
  globeBox=await globe.boundingBox();
  const countryCalls=directoryCalls;
  const swissPoint={x:globeBox.width*0.474,y:globeBox.height*0.335};
  await globe.click({position:swissPoint});
  await globeChoices.getByRole('button',{name:'列支敦士登',exact:true}).waitFor();
  assert.equal(directoryCalls,countryCalls,'an ambiguous tap must wait for a country choice');
  await page.locator('#publicRadioGlobeDismiss').click();
  assert.equal(await globeChoices.isVisible(),false);
  await globe.click({position:swissPoint});
  await zoomIn.click();
  assert.ok(await page.locator('#publicRadioGlobeStage').evaluate(stage=>stage.classList.contains('is-zoomed')));
  assert.equal(await globeChoices.isVisible(),false,'moving the map dismisses the stale choices');
  await zoomOut.click();
  assert.ok(await zoomOut.isDisabled());
  await globe.click({position:swissPoint});
  await globeChoices.getByRole('button',{name:'瑞士',exact:true}).click();
  await page.locator('#publicRadioResults .public-radio-result').waitFor();
  assert.equal(requested.searchParams.get('countrycode'),'CH','clicking Switzerland filters the radio directory');
  assert.equal(await page.locator('#publicRadioSelectedCountryName').textContent(),'瑞士');
  await regionDialog.waitFor({state:'hidden'});
  await regionOpen.click();
  await page.locator('#publicRadioGlobeMarker').waitFor({state:'visible'});
  globeBox=await globe.boundingBox();
  const callsBeforeDrag=directoryCalls;
  await page.mouse.move(globeBox.x+globeBox.width/2,globeBox.y+globeBox.height/2);
  await page.mouse.down();await page.mouse.move(globeBox.x+globeBox.width/2+34,globeBox.y+globeBox.height/2,{steps:4});await page.mouse.up();
  assert.equal(directoryCalls,callsBeforeDrag,'dragging the globe must not select a station filter');
  assert.equal(await country.locator('[data-bs-selection-value="CH"]').getAttribute('aria-selected'),'true','the filter picker reflects the globe choice');
  await page.locator('#publicRadioRegionClose').click();await globe.waitFor({state:'hidden'});
  assert.equal(await page.locator('#publicRadioSelectedCountryName').textContent(),'瑞士','closing the dialog keeps the country filter');
  await page.locator('#publicRadioResults .public-radio-result').click();
  await page.waitForFunction(()=>!document.getElementById('publicRadioAudio').paused);
  await page.locator('#publicRadioClearCountry').click();
  await page.waitForFunction(()=>document.querySelector('#publicRadioResults').getAttribute('aria-busy')==='false');
  assert.equal(requested.searchParams.get('countrycode'),'');
  await page.locator('#publicRadioPlay').click();
  // Exercise an actual touch event in the narrow radio layout.
  await page.setViewportSize({width:320,height:850});
  await page.reload();
  await page.locator('#publicRadioDiscoverTab').click();
  await regionOpen.click();
  await globe.scrollIntoViewIfNeeded();
  const touchGlobe=await globe.boundingBox(), sheet=await regionDialog.boundingBox();
  assert.ok(touchGlobe.x>=sheet.x&&touchGlobe.x+touchGlobe.width<=sheet.x+sheet.width,'globe fits the mobile sheet');
  assert.ok(Math.abs(sheet.y+sheet.height-850)<2,'the sheet opens at the bottom of the mobile viewport');
  const touch=await context.newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true});
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:touchGlobe.x+touchGlobe.width*0.486,y:touchGlobe.y+touchGlobe.height*0.334}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const tinyChoice=globeChoices.getByRole('button',{name:'列支敦士登',exact:true});
  await tinyChoice.scrollIntoViewIfNeeded();
  const choiceBox=await tinyChoice.boundingBox();
  assert.ok(choiceBox.height>=44,'country choices have a mobile touch target');
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:choiceBox.x+choiceBox.width/2,y:choiceBox.y+choiceBox.height/2}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.locator('#publicRadioResults .public-radio-result').waitFor();
  assert.equal(requested.searchParams.get('countrycode'),'LI','a microstate without a polygon filters stations on mobile');
  await regionDialog.waitFor({state:'hidden'});
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await touch.detach();
  await page.setViewportSize({width:1440,height:1080});
  // Favorite writes are atomic from the UI's point of view: failed storage never lies about success.
  const cachedFavorites=await page.evaluate(()=>localStorage.getItem('bookstark:radio-favorites:v1'));
  await page.evaluate(()=>{window.originalRadioSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='bookstark:radio-favorites:v1')throw new DOMException('Quota exceeded','QuotaExceededError');return window.originalRadioSetItem.call(this,key,value);};});
  const previousFavorite=await page.locator('#publicRadioFavorite').getAttribute('aria-pressed');
  await page.locator('#publicRadioFavorite').click();
  assert.equal(await page.locator('#publicRadioFavorite').getAttribute('aria-pressed'),previousFavorite);
  assert.equal(await page.evaluate(()=>localStorage.getItem('bookstark:radio-favorites:v1')),cachedFavorites);
  assert.ok((await page.locator('#publicRadioCacheNote').textContent()).includes('无法保存'));
  await page.evaluate(()=>{Storage.prototype.setItem=window.originalRadioSetItem;delete window.originalRadioSetItem;});
  await page.evaluate(()=>localStorage.setItem('bookstark:radio-favorites:v1','{broken json'));
  await page.reload();assert.equal(await page.locator('#publicRadioFavoriteCount').textContent(),'0');
  await page.evaluate(value=>localStorage.setItem('bookstark:radio-favorites:v1',value),cachedFavorites);await page.reload();
  assert.equal(await page.locator('#publicRadioFavoriteCount').textContent(),'2');
  assert.equal(await page.locator('#publicRadioFavorites img').count(),0,'cached station names remain text');
  assert.equal(await page.locator('#publicRadioPlay').getAttribute('aria-pressed'),'false');
  for(const lang of ['zh','en'])for(const theme of ['light','nvidia'])for(const width of [320,390,1440]){
   await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.setViewportSize({width,height:1050});
   await page.evaluate(theme=>localStorage.setItem('bookstark-theme',theme),theme);await page.reload();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.locator('.public-radio').scrollIntoViewIfNeeded();
   await page.locator('.public-radio').screenshot({path:`/tmp/bookstark-radio-${lang}-${theme}-${width}.png`});
  }
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);

  // One live audio element must survive every left-column transition.
  await page.goto(origin+'/shares?type=article');fail=false;
  // Normal transitions use the actual page top; history keeps reading positions.
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:700});
    await page.evaluate(()=>scrollTo(0,120));await page.waitForTimeout(200);
    const articleY=await page.evaluate(()=>scrollY);assert.ok(articleY>0);
    await update(()=>page.locator('.public-nav a').nth(3).evaluate(a=>a.click()));
    assert.equal(await page.evaluate(()=>scrollY),0,'tab returns to actual top');
    await page.evaluate(()=>scrollTo(0,80));await page.waitForTimeout(200);
    const bookY=await page.evaluate(()=>scrollY);assert.ok(bookY>0);
    await update(()=>page.goBack());assert.equal(await page.evaluate(()=>scrollY),articleY);
    await update(()=>page.goForward());assert.equal(await page.evaluate(()=>scrollY),bookY);
    await update(()=>page.locator('.public-nav a').nth(1).evaluate(a=>a.click()));
    assert.equal(await page.evaluate(()=>scrollY),0);
  }
  await page.setViewportSize({width:1440,height:1050});
  const longWav=Buffer.alloc(44+8000*2*120);wav.copy(longWav,0,0,44);longWav.writeUInt32LE(longWav.length-8,4);longWav.writeUInt32LE(longWav.length-44,40);
  await page.route('https://stream.srg-ssr.ch/**',route=>route.fulfill({contentType:'audio/wav',body:longWav}));
  await page.locator('#publicRadioDiscoverTab').click();await page.locator('.public-radio-preset').filter({hasText:'Swiss Jazz'}).click();await page.waitForFunction(()=>!document.getElementById('publicRadioAudio').paused);
  await page.evaluate(()=>{window.keptAudio=document.getElementById('publicRadioAudio');window.keptSidebar=document.querySelector('.public-info');window.pauseEvents=0;window.keptAudio.addEventListener('pause',()=>window.pauseEvents++);window.audioStart=window.keptAudio.currentTime;});
  let documentRequests=0;const recordNavigation=r=>{if(r.isNavigationRequest()&&r.frame()===page.mainFrame())documentRequests++;};page.on('request',recordNavigation);
  await navigate(page.locator('.public-pagination a').last());assert.equal(await page.locator('.public-entry').count(),2);
  await navigate(page.locator('.public-categories a').nth(1));
  await page.locator('#publicSearch [name=keyword]').fill('Workspace article 03');await update(()=>page.locator('#publicSearch [name=keyword]').press('Enter'));assert.equal(await page.locator('.public-entry').count(),1);
  await update(()=>page.locator('#publicSort').selectOption({label:'最近更新'}));
  await navigate(page.locator('.public-nav a').nth(2));await page.locator('[data-note-content] strong').waitFor();
  await page.locator('[data-note-action=expand]').click();await page.locator('#shareNoteViewerOverlay').waitFor({state:'visible'});await page.keyboard.press('Escape');
  await page.locator('[data-note-action=comments]').click();await page.locator('.share-comments').waitFor({state:'visible'});await page.locator('[data-note-action=comments]').click();
  await navigate(page.locator('.public-nav a').nth(3));assert.equal(await page.locator('.public-book-card').count(),4);
  await navigate(page.locator('.public-nav a').nth(4));assert.equal(await page.locator('.public-bookmark-domain').innerText(),'example.com');
  await update(()=>page.goBack());assert.equal(await page.locator('.public-book-card').count(),4);
  await update(()=>page.goForward());assert.equal(await page.locator('.bm-row').count(),1);
  const navTop=await page.locator('.public-nav').evaluate(el=>el.getBoundingClientRect().top+scrollY);
  // Fetch errors keep the current view and URL; they must not fall back to reload.
  await page.route(origin+'/shares?**',route=>route.request().headers()['x-bookstark-feed']==='content'?route.fulfill({status:503,body:'unavailable'}):route.continue());
  const retainedURL=page.url();await page.locator('.public-nav a').nth(1).click();await page.waitForFunction(()=>document.querySelector('.public-load-status').textContent.includes('加载失败'));assert.equal(page.url(),retainedURL);assert.equal(await page.locator('.bm-row').count(),1);
  await page.unroute(origin+'/shares?**');
  // Delayed obsolete requests cannot overwrite a more recent tab selection.
  await page.route(origin+'/shares?**',async route=>{if(route.request().headers()['x-bookstark-feed']==='content'&&new URL(route.request().url()).searchParams.get('type')==='article'){await new Promise(r=>setTimeout(r,800));}await route.continue().catch(()=>{});});
  await page.locator('.public-nav a').nth(1).click();
  await page.locator('.public-feed-skeleton').waitFor({state:'visible'});
  assert.equal(await page.locator('.public-load-status').isVisible(),false);
  assert.equal(await page.locator('.public-nav').evaluate(el=>el.getBoundingClientRect().top+scrollY),navTop);
  assert.ok(await page.locator('.public-items').evaluate(el=>el.inert&&getComputedStyle(el).visibility==='hidden'));
  await navigate(page.locator('.public-nav a').nth(3));await page.waitForTimeout(850);
  assert.equal(await page.locator('.public-feed-skeleton').count(),0);
  assert.ok(await page.locator('.public-items').evaluate(el=>!el.inert&&getComputedStyle(el).visibility==='visible'));assert.equal(new URL(page.url()).searchParams.get('type'),'book');assert.equal(await page.locator('.public-book-card').count(),4);
  await page.unroute(origin+'/shares?**');
  assert.equal(documentRequests,0,'left navigation must never reload the document');
  assert.ok(await page.evaluate(()=>window.keptAudio===document.getElementById('publicRadioAudio')&&window.keptSidebar===document.querySelector('.public-info')&&!window.keptAudio.paused&&window.keptAudio.currentTime>window.audioStart&&window.pauseEvents===0),'audio continuity');
  await page.locator('#publicRadioPlay').click();page.off('request',recordNavigation);
  await page.goto(origin+'/shares?type=article&keyword=Workspace%20article%2003');
  await page.locator('.public-manage summary').click();
  await page.locator('[data-public-action=pin]').click();await page.locator('.public-pinned').waitFor();
  const menu=page.locator('.public-manage');await menu.locator('summary').click();
  await page.locator('[data-public-action=unpublish]').click();
  await page.locator('#bs-confirm-ok').click();
  await page.locator('.public-empty').waitFor();
  await context.clearCookies();await page.reload();assert.equal(await page.locator('.public-entry').count(),0);

  const pwa=await browser.newContext({serviceWorkers:'allow'}),pwaPage=await pwa.newPage();
  const articlePageURL=origin+'/shares?type=article';
  await pwaPage.goto(articlePageURL);await pwaPage.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});await pwaPage.reload();
  await pwaPage.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  await pwaPage.waitForFunction(async url=>Boolean(await caches.match(url)),articlePageURL);
  await pwaPage.locator('.public-nav a').nth(3).click();await pwaPage.locator('.public-book-card').first().waitFor();
  assert.equal(await pwaPage.locator('#publicRadioAudio').count(),1);
  const cachedShares=await pwaPage.evaluate(async()=>{
   const entries=[];
   for(const name of await caches.keys()){
    const cache=await caches.open(name);
    for(const request of await cache.keys()){
     if(new URL(request.url).pathname==='/shares')entries.push({url:request.url,feed:request.headers.get('X-BookStark-Feed')});
    }
   }
   return entries;
  });
  assert.deepEqual(cachedShares,[{url:articlePageURL,feed:null}],'the full plaza page is cached, but the AJAX fragment is not');
  await pwa.setOffline(true);await pwaPage.locator('.public-nav a').nth(1).click();await pwaPage.waitForFunction(()=>document.querySelector('.public-load-status').textContent.includes('加载失败'));
  assert.equal(await pwaPage.locator('.public-book-card').count(),4);
  await pwaPage.goto(articlePageURL);
  await pwaPage.locator('.public-items-article .public-entry').first().waitFor();
  assert.equal(await pwaPage.locator('#publicRadioAudio').count(),1);
  await pwa.close();
  assert.deepEqual(errors,[]);
  console.log('PASS real server: tabs, pagination, search, category/sort retention, empty state, login return, account menu, note viewer, bookmark domain, pin/unpublish, local radio favorites/persistence/cross-tab sync/storage failures/search/countries, AJAX tabs/search/sort/pages/history/errors/races with uninterrupted native audio, 320–1440px.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
