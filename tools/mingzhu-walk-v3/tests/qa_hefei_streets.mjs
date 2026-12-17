import {createReadStream,readFileSync,mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-hefei'),mode=process.argv[4]??'sample';
mkdirSync(out,{recursive:true});
const entry=readFileSync(resolve(root,'game.js'),'utf-8');
const hook='__mzNavigation.setTraffic(__mzCity);';
assert(entry.includes(hook));
const script=entry.replace(hook,`window.streetTest={
  stations:()=>__mzDetails.plan.forecourts,
  live:()=>({...__mzDetails.stats}),
  corner:({x,z})=>{
   const i=Math.floor(x/48),j=Math.floor(z/48),items=[];
   for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++)
    for(const q of __mzDetails.plan.cell(i+a,j+b))if(['sortedWaste','marketCrates','cycleMarker','utility'].includes(q.kind))
     items.push({x:q.x,z:q.z,yaw:q.yaw,kind:q.kind});
   return items.sort((a,b)=>((a.kind==='sortedWaste'||a.kind==='marketCrates')?0:1)-((b.kind==='sortedWaste'||b.kind==='marketCrates')?0:1) ||
       Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
  },
  clearances:({x,z,yaw})=>{
   const c=Math.cos(yaw),s=Math.sin(yaw);
   return [[-7.15,5.5],[6.65,5.5],[0,0]].map(([u,v])=>__mzDetails.blocks({
    x:x+c*u+s*v,z:z-s*u+c*v,heading:yaw,halfWidth:1.03,halfLength:2.25
   },0));
  },
  all:()=>{const counts={};for(const p of __mzDetails.plan.district())counts[p.kind]=(counts[p.kind]??0)+1;return counts;},
  view:(x,z,yaw,low)=>{o9=x;s9=z;a9=u9=0;Q=-.02;__mzResetView(yaw,Q);if(!low&&__mzEconomy)H('eco-quality').click();},
};`+hook);
const content={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp'};
const server=createServer((req,res)=>{
 const uri=new URL(req.url,'http://localhost').pathname;
 const file=resolve(root,'.'+(uri==='/'?'/index.html':uri));
 if(!file.startsWith(root+sep))return res.writeHead(403).end();
 if(uri==='/game.js'){res.setHeader('Content-Type',content['.js']);res.end(script);return;}
 const stream=createReadStream(file);
 stream.once('error',()=>res.writeHead(404).end());stream.once('open',()=>{res.setHeader('Content-Type',content[extname(file)]??'application/octet-stream');stream.pipe(res);});
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 const args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'];
 if(process.env.MZ_BROWSER_SINGLE==='1')args.push('--single-process','--no-zygote');
 browser=await chromium.launch({executablePath:process.env.MZ_CHROMIUM,args});
 const page=await browser.newPage({viewport:{width:900,height:600}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
 await page.addInitScript(()=>localStorage.setItem('mz-render-economy','1'));
 await page.goto('http://127.0.0.1:'+server.address().port+'/?streetscape='+mode,{waitUntil:'commit'});
 await page.waitForSelector('#loading-screen.done',{state:'attached',timeout:250000});
 const stations=await page.evaluate(()=>streetTest.stations());
 console.log('Stations',JSON.stringify(stations));
 assert(stations.length>=1,'all candidates rejected on the actual map');
 if(mode==='sample')assert.equal(stations.length,1);
 if(mode==='all'){
   const counts=await page.evaluate(()=>streetTest.all());
   for(const kind of ['utility','marketCrates','cycleMarker','sortedWaste','forecourt'])assert(counts[kind]>0,kind);
   console.log('Full map placements',JSON.stringify(counts));
 }
 const nav=await page.locator('#place option[value="hefei-forecourt-0"]').count();
 assert.equal(nav,1,'sample needs a discoverable destination');
 const {x,z,yaw}=stations[0];
 await page.evaluate(([x,z,yaw])=>{
  const flank=6.7,forward=12.8;
  streetTest.view(x+Math.sin(yaw)*forward+Math.cos(yaw)*flank,z+Math.cos(yaw)*forward-Math.sin(yaw)*flank,yaw+Math.PI+Math.atan2(flank,forward),false);
 },[x,z,yaw]);
 await page.waitForFunction(()=>streetTest.live().tiles>10,null,{timeout:45000});
 await page.waitForFunction(site=>streetTest.clearances(site)[2],stations[0],{timeout:45000});
 const probe=await page.evaluate(site=>streetTest.clearances(site),stations[0]);
 assert.deepEqual(probe,[false,false,true],'driveway vs pump-island collisions');
 console.log('Driveway/pump probes',probe);
 await page.screenshot({path:resolve(out,mode+'-合肥路边服务站.png'),timeout:60000});
 if(mode==='all'){
  const prop=await page.evaluate(s=>streetTest.corner(s),stations[0]);
  assert(prop,'sample neighborhood needs a new furnishing');
  await page.evaluate(({x,z,yaw})=>streetTest.view(x+Math.sin(yaw)*3.4,z+Math.cos(yaw)*3.4,yaw+Math.PI,false),prop);
  await page.waitForFunction(()=>streetTest.live().pending<12,null,{timeout:45000});
  await page.screenshot({path:resolve(out,'all-合肥街边物件.png'),timeout:60000});
  console.log('Photographed street object',prop.kind);
 }
 assert.deepEqual(errors,[]);
 console.log(mode,'passed');
}finally{await browser?.close();server.close();}
