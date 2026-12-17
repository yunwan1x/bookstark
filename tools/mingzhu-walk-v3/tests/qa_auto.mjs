import {readFileSync as read,mkdirSync} from 'node:fs';
if(process.argv[2]?.split(',').some(s=>['picker','roster','coats','paint','wraps','haul'].includes(s))){
 for(const folder of ['after','before','qa'])mkdirSync('../mingzhu-fleet-31300/'+folder,{recursive:true});
}
const version=process.env.BASELINE||JSON.parse(read('release/tool.json')).version
const driving=read('tests/qa_stroll.mjs','utf8');
const bake=process.argv[2]==='bake-connections';
// Position a test passenger by the requested platform door or transfer
// sign. Leave clocks, open-door checks, train movement and exits untouched.
const probeTrain=process.argv[2]?.split(',').includes('train-ride');
const trainTools=`qaPosition(at){
  ve=_e=0;
  if(at==='transfer'){pe=-14.8;he=-3.12;me=kb;}
  else if(at==='hall'){pe=Ne()?-68:-25.6;he=0;me=Ne()?5:kb;}
  else{pe=zb(0);he=at*3.67;me=Ob;}
 },
 qaSignal(){return {board:Je(),leave:!!Ze(),transfer:canTransfer()};},
 get station(){`;
const curb=process.argv[2]?.split(',').includes('curb-audit');
if(curb)mkdirSync('../mingzhu-curb-study',{recursive:true});
const scan=(process.argv[2]?.split(',').includes('identity')?read('qa-auto/identity-probe.js','utf8'):'')+(process.argv[2]?.split(',').includes('facility-visits')?read('qa-auto/facility-probe.js','utf8'):'')+(process.argv[2]?.split(',').includes('estates')?read('qa-auto/estates-probe.js','utf8'):'')+(process.argv[2]?.split(',').includes('ride-coverage')?read('qa-auto/ride-coverage-probe.js','utf8'):'')+(process.argv[2]?.split(',').includes('riders')?read('qa-auto/riders-probe.js','utf8'):'')+(probeTrain?read('qa-auto/train-probe.js','utf8'):'')+(process.argv[2]?.split(',').includes('connections')?read('qa-auto/connection-probe.js','utf8'):'')+(bake?read('qa-auto/connection-plan.js','utf8'):'')+(curb?read('qa-auto/curb-probe.js','utf8'):'')+read('qa-auto/controls-probe.js','utf8')+read('qa-auto/lanes-probe.js','utf8')+read('qa-auto/look-probe.js','utf8')+read('qa-auto/finish-probe.js','utf8')+read('qa-auto/body-probe.js','utf8')+read('qa-auto/camera-probe.js','utf8')+read('qa-auto/hubs-probe.js','utf8')+read('qa-auto/city-probe.js','utf8')+read('qa-auto/cover-probe.js','utf8')+read('qa-auto/elevated-probe.js','utf8')+read('qa-auto/probe.js','utf8')+read('qa-auto/building-survey.js','utf8')+read('qa-auto/campus-survey.js','utf8');
// Re-bake from the base streets and trees, never from the last bake.
const baseline=['campus','building-survey'].includes(process.argv[2]?.split(',')[0])?driving.replace("const probe=readFileSync(temp+'/game.js','utf8')", "const probe=readFileSync(temp+'/game.js','utf8').replace(/__mzCampusRoads=await campusNetwork.*?;/,'__mzCampusRoads={road:routed,streets:[],pavedStreets:[],update(){},reserve(){}};')"):driving;
const prefix=baseline.slice(0,baseline.indexOf(' await ready();const start=')).replace('const version=JSON.parse(readFileSync(\'release/tool.json\')).version;', 'const version="'+version+'";').replace("const probe=readFileSync(temp+'/game.js','utf8')",m=>bake?m+".replace('__mzWalkLayout=null;','')":probeTrain?m+".replace('get station(){return Ge?',"+JSON.stringify(trainTools+'return Ge?')+")":m).replace('window.qa={',scan+'\nwindow.qa={').replace('quality:90','quality:80').replace('qa-stroll/', process.env.MZ_REPORT?process.env.MZ_REPORT+'/':'qa-auto/');
const checks=(process.argv[2]||'roads').split(',').map(name=>{
 if(!['identity','life','life-sky','life-perf','facility-visits','estates','ride-coverage','riders','bake-connections','connections','train-ride','curb-audit','haul','picker','roster','control-perf','controls','yard-clearance','lane-audit','look','look-bike','look-trip','finish','finish-quality','body-recovery','body-scan','body-fleet','body-drive','body-shapes','camera-transit','body-clearance','camera-survey','camera-play','outer-links','outer','outer-map','outer-level','visual','visual-route','visual-flight','retail-survey','arcades','streetscape','bay-shop','walking-verge','verge','hub-fleet','hub-places','rail-doors','air-hub','rail-hub','port-hub','park-hub','hub-ride','home-first','zone-mods','mobility','garage','transfer','city','cover-roads','cover-flight','cover','gate-route','plazas','elevated','commerce','campus','wait-signal','signals','sections','runyuan','yard-nav','facilities','campus-check','trafficHit','approaches','tasks','impacts','takeover','roads','long','travel','cabin','toys','passenger','fleet','stations','access','entrances','gardens','clearance','roadnet','roam','coats','paint','wraps','prints','bodywork','apartment','closure','routeTrace','flyover','altitude','infill','baselineCity','seats','reach','pickmap','metromap','building-survey','buildings','kit','suites','speed','radio','more-views','views','room-tv','television'].includes(name))throw new Error('unknown check '+name);
 return '{\n'+read('qa-auto/'+name+'.mjs','utf8')+'\n}';
});
const lateTextures=process.env.MZ_LATE_TEXTURES?`
 const delayed=[];
 await page.route('**/{hedge-atlas,verge-leaves,tv-seal-screen}.webp',r=>{delayed.push(r);});
`:'';
const script=prefix.replace('if(file===temp+\'/game.js\')return res.end(probe);',m=>bake?m+"if(file===temp+'/cycle-bays.js')return res.end(readFileSync('src/vehicles/cycle-bays.js','utf8').replace(/export .*connectionBays.*;/,'export const connectionBays=[];'));":m).replace(" const ready=async",bake?" page.on('console',m=>{if(m.text().startsWith('PLAN'))console.log(m.text())}); const ready=async":" const ready=async").replace(" const file=path.resolve"," if(req.url==='/favicon.ico')return res.writeHead(204).end();const file=path.resolve").replace('chromium.launch({args:', 'chromium.launch({executablePath:process.env.BROWSER,args:').replace("'--no-sandbox'","'--no-sandbox','--disable-accelerated-2d-canvas'").replace("m.text().slice(0,240)","m.text().slice(0,1280)").replace('page.setDefaultTimeout(25000)','page.setDefaultTimeout(100000)').replace("from 'playwright'", "from '"+import.meta.resolve('playwright')+"'").replace(" await page.goto(", lateTextures+" page.on('console',m=>{if(m.type()==='warning'&&/楼宇数据未载入|INVALID|WebGL.*error|incomplete|texImage/i.test(m.text()))console.log('GL warning',m.text().slice(0,360));}); if(process.env.MZ_BLOCK_PRINTS)await page.route('**/fleet-brands.webp',r=>r.fulfill({status:200,contentType:'image/webp',body:''})); if(process.env.MZ_FLEET_SEED)await page.addInitScript(s=>localStorage.setItem('mz-fleet-print-v1',s),process.env.MZ_FLEET_SEED); await page.goto(")+' await ready();\n'+checks.join('\n')+'\n'+driving.slice(driving.lastIndexOf('}finally{await browser.close()'));
await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'));
