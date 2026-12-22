const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const origin=process.env.BOOKSTARK_TEST_ORIGIN;
 const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:1000}}),page=await context.newPage();
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const save=async()=>{await page.locator('#profile-save').click();await page.locator('.bs-dialog-overlay.active').waitFor();await page.locator('.bs-dialog-overlay.active .bs-btn-primary').click();};
 try{
  const login=await context.request.post(origin+'/api/login',{data:{account:'admin',password:process.env.BOOKSTARK_TEST_PASSWORD}});assert.equal(login.status(),200);
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.goto(origin+'/profile');
  assert.equal(await page.locator('#profile-background').count(),0);
  assert.equal(await page.locator('#background-music-toggle').count(),0);
  await page.locator('#email').fill('unified@example.com');await page.locator('#default-home').selectOption('notes');
  await save();
  await page.reload();assert.equal(await page.locator('#email').inputValue(),'unified@example.com');assert.equal(await page.locator('#default-home').inputValue(),'notes');
  await page.locator('#default-home').selectOption('shares');
  await save();
  await page.goto(origin+'/');
  assert.equal(new URL(page.url()).pathname, '/shares');
  for(const lang of ['zh','en'])for(const width of [320,390,1440]){
   await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.setViewportSize({width,height:1000});await page.goto(origin+'/profile');
   assert.equal(await page.locator('#default-home').inputValue(), 'shares');
   assert.equal(await page.locator('#default-home option:checked').textContent(), lang==='zh'?'广场':'Community');
   const saveButton=page.locator('#profile-save');
   assert.equal(await saveButton.textContent(),lang==='zh'?'保存':'Save');
   assert.equal(await page.locator('#profile-theme option[value="hud-light"]').textContent(),lang==='zh'?'冰川蓝':'Glacier Blue');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  assert.deepEqual(errors,[]);console.log('PASS profile settings save, default home redirect, and Chinese/English responsive layout');
 }catch(error){await page.screenshot({path:'/tmp/bookstark-profile-unified-error.png'}).catch(()=>{});throw error;}
 finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1)});
