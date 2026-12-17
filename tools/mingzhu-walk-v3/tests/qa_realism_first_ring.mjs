import assert from 'node:assert/strict';
import {createReadStream, mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-realism-first-ring');
mkdirSync(out,{recursive:true});
const content={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp'};
const server=createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 const file=resolve(root,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(root+sep))return res.writeHead(403).end();
 const stream=createReadStream(file);
 stream.once('error',()=>res.writeHead(404).end());
 stream.once('open',()=>{res.setHeader('Content-Type',content[extname(file)]??'application/octet-stream');stream.pipe(res);});
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 const args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'];
 if(process.env.MZ_BROWSER_SINGLE==='1')args.push('--single-process','--no-zygote');
 browser=await chromium.launch({executablePath:process.env.MZ_CHROMIUM,args});
 const page=await browser.newPage({viewport:{width:960,height:600}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR:',e.stack);});
 const origin='http://127.0.0.1:'+server.address().port;
 await page.addInitScript(()=>localStorage.setItem('mz-render-economy','1'));
 await page.goto(origin,{waitUntil:'commit'});
 await page.waitForSelector('#loading-screen.done',{state:'attached',timeout:Number(process.env.MZ_LOAD_TIMEOUT??240000)});
 console.log('Game loaded');
 const warp=key=>page.evaluate(key=>{
  const menu=document.getElementById('place');menu.value=key;
  if(menu.value!==key)throw Error('Unregistered destination '+key);
  document.getElementById('go').click();
 },key);
 await warp('westGate');
 await page.keyboard.press('KeyL');
 await page.waitForSelector('#drive-map[open]');
 const search=page.locator('#drive-search');
 const detail=page.locator('#drive-reality');
 const audit=async(key, term, fact, sourceHost, shot)=>{
  await search.fill(term);
  await page.locator('#drive-list [data-key="'+key+'"]').first().click({timeout:35000});
  assert.equal(await detail.isVisible(),true,key);
  await detail.locator('summary').click();
  assert.match(await page.locator('#drive-reality-fact').textContent(),fact);
  assert.equal(new URL(await page.locator('#drive-reality-source').getAttribute('href')).hostname,sourceHost);
  assert.match(await page.locator('#drive-reality-scope').textContent(),/游戏/);
  if(shot)await page.screenshot({path:resolve(out,shot+'.png'),timeout:45000});
 };
 await audit('mallGateOne','正大广场',/金寨路与芙蓉路交口/,'www.cpgroup.cn','01-近圈-正大广场现实位置');
 for(const [key,term] of [['mallFurong2','芙蓉路二号门'],['mallFurong3','芙蓉路三号门'],['mallTerrace','摩天轮露台']]){
  await audit(key,term,/金寨路与芙蓉路交口.*玻璃栈道.*屋顶摩天轮/,'www.cpgroup.cn');
  const scope=await page.locator('#drive-reality-scope').textContent();
  assert.match(scope,/游戏.*门位、商户和动线为模拟/);
  assert.match(scope,key==='mallTerrace'?/扶梯下 B1.*观光电梯上七楼.*影城.*露台/:/一号门.*二号门和三号门/);
 }
 await audit('feicuiLakeCampus','翡翠湖校区',/翡翠路420号/,'fchzhb.hfut.edu.cn','02-近圈-工大现实位置');
 await audit('nanyanUniversityB','合肥大学',/锦绣大道99号.*158号/,'www.hfuu.edu.cn');
 await search.fill('华地润园');
 await page.locator('#drive-list [data-key="runyuanBlock3"]').first().click({timeout:35000});
 assert.equal(await detail.isVisible(),false);
 await page.locator('#drive-close').click();
 const shots=[];
 if(process.env.MZ_RING_SCENES==='1'){
  for(const [key,label] of [
   ['mingzhuWestArcade','03-明珠广场西石门'],
   ['under-1209430390','04-繁华大道下穿地面接近段'],
   ['nanyanSpringField','05-南艳湖西岸春季花田'],
  ]){
   if(key==='nanyanSpringField'){
    const season=page.locator('#districtSeason');
    for(let i=0;i<5&&!/春季/.test(await season.textContent());i++)await season.evaluate(el=>el.click());
    assert.match(await season.textContent(),/春季/);
   }
   await warp(key);
   // Give the regular scene streamer a few frames, not an injected render path.
   await page.evaluate(()=>new Promise(resolve=>{let n=0;const f=()=>++n>=12?resolve():requestAnimationFrame(f);f();}));
   await page.screenshot({path:resolve(out,label+'.png'),timeout:45000});
   shots.push(key);
  }
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({test:'realism-first-ring',cards:6,shots,pageErrors:errors}));
}finally{
 await browser?.close();
 server.close();
}
