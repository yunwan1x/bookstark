import assert from 'node:assert/strict';
import {createReadStream, mkdirSync,readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-metro-detail');
mkdirSync(out,{recursive:true});
const content={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp'};
// Test-only positioning, as in qa-auto/train-ride. Uses the live train
// clock, boarding action, scene and controller, not a new game shortcut.
const orig=readFileSync(resolve(root,'game.js'),'utf-8'), token='get station(){return Ge?';
assert.equal(orig.split(token).length,2);
const instrumented=orig.replace(token,`qaForVisual(yaw,pitch){ve=yaw;_e=pitch;if(!ye){pe=-13;he=0;me=kb;}else{ge=yaw;pe=12.8;he=ye.direction*jb+.08;}},
 qaPositionDoor(at){ve=_e=0;pe=zb(0);he=at*3.67;me=Ob;},
 qaBoardSignal(){return Je();},
 get station(){return Ge?`).replaceAll('requestAnimationFrame(q9)','visualNextFrame()')+`
let visualFrame,visualFreeze=false;
function visualNextFrame(){if(!visualFreeze)visualFrame=requestAnimationFrame(q9);}
window.railProbe={
 viewHall(){E9.qaForVisual(Math.PI*.5,.31);},
 viewCar(){E9.qaForVisual(Math.PI,.21);},
 aboard(){return E9.station.aboard;},
 waitTrain(dir){
  E9.qaPositionDoor(dir);visualFreeze=true;cancelAnimationFrame(visualFrame);
  const render=v7.render;
  try{
   v7.render=()=>{};
   for(let i=0;i<1200;i++){
    if(E9.qaBoardSignal()===dir)break;
    q9(vxt+50);
   }
   return E9.qaBoardSignal();
  }finally{v7.render=render;visualFreeze=false;visualNextFrame();}
 }
};
`;
const server=createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 const file=resolve(root,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(root+sep))return res.writeHead(403).end();
 if(name==='/game.js'){res.setHeader('Content-Type',content['.js']);res.end(instrumented);return;}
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
  const m=document.getElementById('place');m.value=key;
  if(m.value!==key)throw Error('Missing game entrance '+key);
  document.getElementById('go').click();
 },key);
 const shot=name=>page.screenshot({path:resolve(out,name+'.png'),timeout:50000});
 const press=key=>page.keyboard.press(key);
 const wait=sel=>page.waitForSelector(sel,{timeout:35000});
 const click=sel=>page.locator(sel).first().click({timeout:30000});
 await warp('metroA');await press('KeyF');
 await page.waitForTimeout(600);
 if(!await page.locator('#metro-open').isVisible())await press('KeyF');
 await wait('#metro-open:visible');
 await page.evaluate(()=>railProbe.viewHall());
 await shot('03-明珠广场站-虹彩拱形站厅');
 await click('#metro-open');
 await wait('#metro-board[open]');
 const wc=page.getByRole('button',{name:'进入卫生间示意间 · 3D'});
 await wc.click({timeout:30000});
 await wait('#metro-wc-preview[open] canvas[data-area="门外"]');
 await page.keyboard.down('KeyW');
 try{await wait('#metro-wc-preview[open] canvas[data-area="室内"]');}
 finally{await page.keyboard.up('KeyW');}
 await shot('04-无障碍卫生间-可走入示意');
 await press('Escape');
 assert(await page.locator('#metro-board[open]').isVisible());
 await click('#metro-close');
 const boardable=await page.evaluate(()=>railProbe.waitTrain(1));
 assert.equal(boardable,1);
 await press('KeyF');
 const aboard=await page.evaluate(()=>railProbe.aboard());
 assert.ok(aboard,'boarded the physical train');
 await page.evaluate(()=>railProbe.viewCar());
 await shot('05-七号线车厢');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({test:'metro-realism-station-and-car',aboard:true,pageErrors:errors}));
}finally{
 await browser?.close();
 server.close();
}
