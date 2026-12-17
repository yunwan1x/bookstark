// Stand-alone accessibility regression: no release, server or asset build.
// Run with the same MZ_CHROMIUM / MZ_PLAYWRIGHT options as qa_metro_detail.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {metroAccess} from '../src/metro/metro-facilities.js';
import {metroOperatingStations} from '../src/metro/drive-metro.js';
const pw=process.env.MZ_PLAYWRIGHT?await import(process.env.MZ_PLAYWRIGHT):createRequire(import.meta.url)('playwright');
const chromium=pw.chromium??pw.default.chromium;
const text=(file)=>readFileSync(new URL('../src/'+(file.startsWith('interface.')?'ui/':'metro/')+file,import.meta.url),'utf8');

const stations=metroOperatingStations();
const lifts=new Set();
for(const [name,lines] of stations)for(const line of lines){
 const note=metroAccess(name,line);
 if(note.includes('2023 年')){
  assert.doesNotMatch(note,/[A-Z0-9]\s*口/,'do not translate old exit numbers');
  lifts.add(name);
 }
}
assert(lifts.size>=19);
assert.match(metroAccess('三里庵',2),/H 口.*无障碍电梯/);
assert.match(metroAccess('繁华大道','3'),/翡翠路.*西南角/);
assert.equal(metroAccess('繁华大道',7),'');
assert.match(metroAccess('图书馆',3),/3 号线站台.*共用站厅.*4 号线站台/);
assert.match(metroAccess('图书馆',4),/上行至 3.*电梯走法未核实/);
assert.match(metroAccess('合肥南站',4),/共用站厅.*1 或 5/);
assert.match(metroAccess('东七里',2),/下行至 4.*未核实/);
assert.match(metroAccess('方庙',4),/共用站厅.*3 号线/);
assert.equal(metroAccess('合肥西站','S1'),'');

const args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'];
if(process.env.MZ_BROWSER_SINGLE==='1')args.push('--single-process','--no-zygote');
const browser=await chromium.launch({executablePath:process.env.MZ_CHROMIUM,args});
try{
 const page=await browser.newPage({viewport:{width:960,height:640}});
 page.setDefaultTimeout(12000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<style>'+text('interface.css')+'</style><dialog id="metro-board"><div id="metro-facilities"></div></dialog>');
 await page.addScriptTag({type:'module',content:text('metro-facilities.js')+`
 const board=document.getElementById('metro-board');
 window.showFacilities=(name,id)=>{
  document.getElementById('metro-facilities').replaceChildren(metroFacilities(name,id));
  if(!board.open)board.showModal();
 };`});
 await page.waitForFunction(()=>!!window.showFacilities);
 const card=page.locator('[data-facilities]');
 const station=async(name,line)=>{
  await page.evaluate(([name,line])=>window.showFacilities(name,line),[name,line]);
  return card.textContent();
 };
 assert.match(await station('合肥西站','S1'),/设施及位置未核实/);
 assert.equal(await card.locator('button').count(),0);
 assert.match(await station('一里井',8),/母婴台/);
 assert.doesNotMatch(await station('北雁湖',6),/便民服务卡/);
 assert.match(await station('图书馆',3),/共用站厅.*客服中心.*原站归还/);
 await card.locator('summary').click();
 assert.equal(await card.locator('a[href^="https:"][rel*=noopener]:visible').count(),4);
 const pearl=await station('明珠广场',7);
 assert.match(pearl,/楼层及门位未核实/);
 assert.doesNotMatch(pearl,/站厅中部|便民服务卡|2023 年/);
 const preview=page.locator('#metro-wc-preview');
 const area=name=>preview.locator('canvas[data-area="'+name+'"]').waitFor();
 const open=async()=>{await card.locator('button').click();await area('门外');};
 const walk=async(key,until)=>{
  await page.keyboard.down(key);
  try{await until();}finally{await page.keyboard.up(key);}
 };
 const returned=async()=>{
  await preview.waitFor({state:'detached'});
  assert(await page.locator('#metro-board[open]').isVisible());
  assert.equal(await card.locator('button:focus').count(),1);
 };
 await open();
 await walk('w',()=>area('室内'));
 await walk('s',returned);
 await page.setViewportSize({width:350,height:630});
 await open();
 const forward=await preview.getByRole('button',{name:'前进'}).boundingBox();
 await page.mouse.move(forward.x+10,forward.y+10);await page.mouse.down();
 try{await area('室内');}finally{await page.mouse.up();}
 await preview.getByRole('button',{name:'回门口'}).click();
 await area('门外');
 await page.keyboard.press('Escape');await returned();
 await open();await preview.getByRole('button',{name:'返回指南'}).click();await returned();
 assert.deepEqual(errors,[]);
 console.log('Metro facilities OK:',lifts.size,'historical ground lift sites; asymmetric transfers, WC return, narrow screen and Esc passed.');
}finally{await browser.close();}
