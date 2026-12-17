import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createReadStream, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2];
const desktop = !mode || mode === 'desktop';
const mobile = !mode || mode === 'mobile';
const version = process.env.MZ_TEST_VERSION || JSON.parse(readFileSync(path.join(root, 'release/tool.json'), 'utf8')).version;
const retail = version !== '3.0.0';
const fixtures = mkdtempSync(path.join(os.tmpdir(), 'mingzhu-verify-'));
const career=mode==='career'||mode==='career-mobile';
const transferTest=['transfers','transfers-mobile'].includes(mode);
const raceTest=mode==='race'||mode==='race-mobile';
const swan=mode==='swan'||mode==='swan-mobile';
const swanStreet=mode==='swan-streets'||mode==='swan-streets-mobile';
const lakeVenues=mode==='venues-lake'||mode==='venues-lake-mobile';
const museums=mode==='museums'||mode==='museums-mobile';
const feicui=['feicui','feicui-mobile','feicui-full'].includes(mode);
const qingyuan=['qingyuan','qingyuan-mobile'].includes(mode);
const westService=['west-service','west-service-mobile'].includes(mode);
const nanyanNorth=['nanyan-north','nanyan-north-mobile'].includes(mode);
const nanyan=nanyanNorth||['nanyan','nanyan-mobile'].includes(mode);
const luogang=['luogang','luogang-mobile'].includes(mode);
const airportSim=['airport-sim','airport-sim-mobile'].includes(mode);
const lighting=['lighting','lighting-mobile'].includes(mode);
const viaduct=['viaduct','viaduct-mobile'].includes(mode);
const waters=['waters','waters-mobile'].includes(mode);
const commerce=['commerce','commerce-mobile'].includes(mode);
const foodTest=['food','food-mobile'].includes(mode);
const transitTest=['transit-interiors','transit-interiors-mobile'].includes(mode);
const busDriverTest=['bus-driver','bus-driver-mobile'].includes(mode);
const finishTest=['materials','materials-mobile'].includes(mode);
const cityTextures=['city-textures','city-textures-mobile'].includes(mode);
const walkLinks=['walk-links','walk-links-mobile'].includes(mode);
const transitFrontages=['transit-frontages','transit-frontages-mobile'].includes(mode);
const railRideTest=['south-ride','south-ride-mobile'].includes(mode);
const arrivalsTest=['south-arrivals','south-arrivals-mobile'].includes(mode);
const south=arrivalsTest||railRideTest||transitFrontages||['hefei-south','hefei-south-mobile'].includes(mode);
const leijie=['leijie','leijie-mobile'].includes(mode);
const roadside=['roadside','roadside-mobile'].includes(mode);
const dashu=['dashu','dashu-mobile'].includes(mode);
const botanic=['botanic','botanic-mobile'].includes(mode);
const pool=['pool','pool-mobile'].includes(mode);
const aquaticsTest=['aquatics','aquatics-mobile'].includes(mode);
const zoo=['zoo','zoo-mobile'].includes(mode);
const faceCloseup=mode==='character-closeup'||mode==='character-closeup-mobile';
const portraitTest=faceCloseup||['character-art','character-art-mobile'].includes(mode);
const peopleTest=portraitTest||['people','people-mobile'].includes(mode);
const treeUnified=['trees-unified','trees-unified-mobile'].includes(mode);
const treeTest=treeUnified||['trees','trees-mobile'].includes(mode);
const oldTownTest=['old-town','old-town-mobile'].includes(mode);
const taxi=['taxi','taxi-mobile'].includes(mode);
const courier=['courier','courier-mobile'].includes(mode);
const vehicleAccess=['vehicle-access','vehicle-access-mobile'].includes(mode);
const bank=mode==='waterfront'||mode==='waterfront-mobile';
const blocks=bank||mode==='blocks'||mode==='blocks-mobile';
const daily=mode==='daily'||mode==='daily-mobile';
const arenaTest=mode==='arena'||mode==='arena-mobile';
const stadiumTest=['stadium','stadium-mobile'].includes(mode);
const hechaiTest=['hechai','hechai-mobile'].includes(mode);
const heritageTest=['heritage','heritage-mobile','heritage-regression'].includes(mode);
const zhengdaTest=['zhengda','zhengda-mobile','zhengda-regression'].includes(mode);
const aquariumTest=['aquarium','aquarium-mobile'].includes(mode);
const inside = mode === 'interior' || mode === 'interior-mobile';
const warehouseTest=['warehouse','warehouse-mobile'].includes(mode);
const community = mode === 'community' || mode === 'community-mobile';
const round=Number(/^round-(\d+)$/.exec(mode)?.[1]);
const landmarks=Boolean(round)||['landmarks','gate','cycles','landmarks-mobile','landmarks-full','riders'].includes(mode);
const trafficVisuals=mode==='traffic-visuals'||mode==='traffic-visuals-mobile';
const skylineTest=mode==='skyline'||mode==='skyline-mobile';
const groundTest=mode==='ground-finishes'||mode==='ground-finishes-mobile';
const signals=trafficVisuals||mode==='road-signals'||mode==='road-signals-mobile';
const gates=mode==='runyuan-gates'||mode==='runyuan-gates-mobile';
const square=mode==='runyuan-square'||mode==='runyuan-square-mobile';
const grounds=mode==='runyuan-court'||square;
const porch=mode==='runyuan-porches'||mode==='runyuan-porches-mobile';
const residence=mode==='runyuan'||mode==='runyuan-mobile';
const runyuanExpansion=['runyuan-expansion','runyuan-expansion-mobile'].includes(mode);
const streetRegression=['street-regression','zhengda-regression','heritage-regression'].includes(mode);
const storefrontTest=mode==='storefronts'||mode==='storefronts-mobile';
const citywide=streetRegression||['citywide','citywide-mobile'].includes(mode);
const streetLifeTest=mode==='street-life'||mode==='street-life-mobile';
const civic=streetRegression||mode==='civic'||mode==='civic-mobile';
const visits=streetRegression||storefrontTest||aquariumTest||mode==='visits'||mode==='visits-mobile';
const ads=mode==='ads'||mode==='ads-mobile';
const [major,minor]=version.split('.').map(Number);
const shots = path.join(root, transferTest?'qa-transfers':railRideTest?'qa-south-ride':busDriverTest?'qa-bus-driver':finishTest?(minor>=48?'qa-venue-materials':minor>=46?'qa-venue-finishes':'qa-materials'):transitTest?'qa-transit-interiors':foodTest?'qa-food':airportSim?'qa-airport-sim':peopleTest?'qa-people':treeTest?(minor>=41?'qa-trees-detail':'qa-trees'):oldTownTest?'qa-old-town':zoo?'qa-zoo':pool?'qa-pool':botanic?'qa-botanic':dashu?'qa-dashu':roadside?'qa-roadside':leijie?'qa-leijie':taxi?'qa-taxi':south?'qa-hefei-south':commerce?'qa-commerce':waters?'qa-waters':lighting?(minor>=47?'qa-outdoor-light':'qa-lighting'):luogang?(minor>=41?'qa-luogang-airport':'qa-luogang'):courier?'qa-courier':nanyan?'qa-nanyan':westService?'qa-west-service':qingyuan?'qa-qingyuan':feicui?'qa-feicui':museums?'qa-culture-park':career?'qa-career':lakeVenues?'qa-swan-venues':swanStreet?'qa-swan-streets':swan?'qa-swan-lake':raceTest?'qa-race':blocks?'qa-block-life':daily?'qa-daily-life':signals?'qa-road-signals':gates?'qa-runyuan-gates':square?'qa-runyuan-square':porch?'qa-runyuan-porches':(residence||grounds)?'qa-runyuan-96':streetLifeTest?'qa-street-life':civic?'qa-civic':visits?'qa-visits':ads?'qa-advertising':citywide?'qa-citywide':round?'qa-rounds':landmarks?'qa-landmarks':community ? 'qa-community' : inside ? 'qa-interiors' : retail ? 'qa-shops' : 'qa-shots');
const selectedShotDirectory=portraitTest?path.join(root,'qa-character-art'):viaduct?path.join(root,'qa-viaduct'):treeUnified?path.join(root,'qa-trees-unified'):groundTest?path.join(root,'qa-ground-finishes'):skylineTest?path.join(root,'qa-skyline'):trafficVisuals?path.join(root,'qa-traffic-visuals'):storefrontTest?path.join(root,'qa-storefronts'):cityTextures?path.join(root,'qa-city-textures'):walkLinks?path.join(root,'qa-walk-links'):transitFrontages?path.join(root,'qa-transit-frontages'):shots;
const shotDirectory=vehicleAccess?path.join(root,'qa-vehicle-access'):heritageTest?path.join(root,'qa-old-town-venues'):zhengdaTest?path.join(root,'qa-zhengda'):hechaiTest?path.join(root,'qa-hechai-exhibitions'):stadiumTest?path.join(root,'qa-olympic-stadium'):runyuanExpansion?path.join(root,'qa-runyuan-expansion'):arrivalsTest?path.join(root,'qa-south-arrivals'):warehouseTest?path.join(root,'qa-sams'):aquaticsTest?path.join(root,'qa-aquatics'):aquariumTest?path.join(root,'qa-aquarium'):arenaTest?path.join(root,'qa-arena'):faceCloseup?path.join(root,'qa-character-closeups'):selectedShotDirectory;
mkdirSync(shotDirectory, { recursive: true });
const archive = path.join(root, `bookstark-mingzhu-walk-${version}.zip`);
const legacySize = 5130622; // Original 2.0.1 release ZIP size in bytes.
// Full districts and elevation share the same offline game archive.
const expanded=major>3||major===3&&minor>=35;
const hasDashu=major>3||major===3&&minor>=34;
const oldTownMap=major>3||major===3&&minor>=38;
const packageRatio=major===3&&minor>=70?.94:major===3&&minor>=69?1:major===3&&minor>=65?.893:major===3&&minor>=64?.892:major===3&&minor>=63?.8915:major===3&&minor>=62?.8912:major===3&&minor>=61?.891:major===3&&minor>=53?.89:oldTownMap?.88:expanded?.86:hasDashu?.842:.817;
// Compare the facilities pass with the immediately preceding complete 30 km city.
const fullCity=major===3&&minor>=128;
const baseline=fullCity?statSync(path.join(root,'bookstark-mingzhu-walk-3.127.0.zip')).size:legacySize;
assert.ok(statSync(archive).size <= baseline*(fullCity?1.01:packageRatio));
execFileSync('unzip', ['-q', archive, '-d', fixtures]);

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.webp': 'image/webp',
};
const server = http.createServer((request, response) => {
  const local = new URL(request.url, 'http://localhost').pathname;
  const clean = path.resolve(fixtures, '.' + (local === '/' ? '/index.html' : local));
  if (!clean.startsWith(fixtures + path.sep)) return response.writeHead(403).end();
  try {
    if (!statSync(clean).isFile()) return response.writeHead(404).end();
  } catch {
    return response.writeHead(404).end();
  }
  response.writeHead(200, { 'Content-Type': mime[path.extname(clean)] ?? 'application/octet-stream' });
  createReadStream(clean).pipe(response);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const launch = () => chromium.launch({
  executablePath: process.env.MZ_QA_CHROME,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
let browser = await launch();
const errors = new Set();
const assetPaths = new Set();

async function prepare(viewport, extra = {}) {
  const context = await browser.newContext({ viewport, ...extra });
  const page = await context.newPage();
  if(cityTextures||transitFrontages||groundTest||lakeVenues||warehouseTest||arrivalsTest)page.on('crash',()=>{errors.add('Chromium page crashed');console.error('Chromium page crashed');});
  if(airportSim)page.on('console',msg=>{if(/GL_INVALID|WebGL context lost/i.test(msg.text()))errors.add(msg.text());});
  page.on('pageerror', error => {errors.add('page: ' + error.message);if(busDriverTest||finishTest||transitTest||peopleTest||treeTest||oldTownTest||botanic||dashu||taxi||south||commerce||waters||lighting||luogang||airportSim||courier||nanyan||westService||qingyuan||feicui||museums||lakeVenues||swanStreet||swan||career||blocks||daily||residence||community||landmarks||citywide||ads||visits||civic||streetLifeTest)console.error(error.stack);});
  page.on('console', msg => {
    if (msg.type() === 'error' || /GL_INVALID_OPERATION|GLSL.*ERROR/.test(msg.text())) {
      errors.add('console: ' + msg.text().slice(0, 600));if(finishTest||peopleTest||treeTest||botanic||dashu||taxi||south||commerce||waters||lighting||swanStreet||swan||career||blocks||daily||residence||landmarks||citywide||ads||visits||civic||streetLifeTest)console.error(msg.text().slice(0,taxi||south||commerce||waters||lighting?3400:600));
    }
    if(trafficVisuals&&msg.type()==='warning'&&/TypeError|ReferenceError|RangeError/.test(msg.text()))errors.add(msg.text());
  });
  page.on('requestfailed', req => errors.add('request: ' + req.url() + ' ' + req.failure()?.errorText));
  page.on('response', response => {
    if (response.status() >= 400) errors.add('response: ' + response.status() + ' ' + response.url());
    if (response.url().startsWith(origin)) assetPaths.add(new URL(response.url()).pathname);
    if(swan&&process.env.MZ_LOAD_TRACE&&/game\.js|district\.json|engine\.js/.test(response.url()))console.log('Loading',response.status(),response.url().split('/').at(-1));
  });
  await page.route('**/*', async route => {
    if (!route.request().url().startsWith(origin)) {
      errors.add('external request: ' + route.request().url());
      return route.abort();
    }
    if (!route.request().url().endsWith('/game.js')) return route.continue();
    let game = readFileSync(path.join(fixtures, 'game.js'), 'utf8')
      .replaceAll('requestAnimationFrame(q9)', 'nextTestFrame(q9)');
    if(finishTest||transitTest||peopleTest||landmarks||swan||stadiumTest||lakeVenues||museums||qingyuan||nanyan||south||botanic||pool||oldTownTest){
      const anchor='function Ie(){let t=je(),n=Ae(),a=Me();';
      assert.ok(game.includes(anchor));
      game=game.replace(anchor,`window.metroProbe={active:()=>Ge,clear:(x,z)=>et(x,z)!==undefined,
        look(x,y,z,yaw){pe=x;me=y;he=z;ge=yaw;ve=_e=0;},
        time(t){fe=t;},
        ${transitTest?`
          ${minor>=71?`
          liftAudit(){
            const lift=services.lift,car=lift.root.getObjectByName('无障碍电梯 · 移动轿厢');
            const models=[];lift.root.traverse(part=>{if(part.isMesh&&part.material.map?.name.startsWith('Interior finish'))models.push(part.material.map.name);});
            return {position:[pe,me,he],car:car.position.y,aboard:lift.aboard(pe,me,he),prompt:lift.prompt(pe,me,he),
              open:car.children.filter(mesh=>mesh.name==='电梯 · 滑动门').every(mesh=>Math.abs(mesh.position.z)>=1),visible:lift.root.visible,
              finishes:[...new Set(models)],blocked:et(20.8,1.45)===undefined};
          },
          liftGuest(){
            const render=v7.render,levels=new Set(),path=[];
            try{
              services.lift.reset();this.time(0);this.look(16.7,-7,0,Math.PI/2);v7.render=()=>{};
              const guest=services.lift.root.getObjectByName('电梯 · 带行李乘客'),bag=services.lift.root.getObjectByName('乘客 · 拉杆箱');
              for(let i=0;i<770;i++){
                q9(vxt+50);
                if(guest.visible&&Math.abs(bag.position.y-guest.position.y)<.01){
                  levels.add(Math.round(guest.position.y));
                  if(i%20===0)path.push(guest.position.toArray());
                }
              }
              return {levels:[...levels].sort((a,b)=>a-b),path,id:guest.id};
            }finally{v7.render=render;}
          },
          `:''}
          rideAudit(){
            const stairs=services.root.getObjectByName('站厅到站台 · 换层乘客');
            const people=stairs.children.filter(o=>o.visible&&o.name.startsWith('换层客流')).map(o=>({name:o.name,xyz:o.position.toArray()}));
            const trains=metroFleet()??[];
            const visibleTrain=ye?trains[ye.direction>0?1:0]?.root:trains.find(row=>row.root.visible)?.root;
            const display=visibleTrain?.getObjectByName('车厢动态到站屏');
            const doorScreen=visibleTrain?.getObjectByName('车门上方线路图屏');
            return {position:[pe,me,he],seat:passengerSeat,timer:fe,people,stairs:stairs.visible,display:display?.count??0,
              active:trip.active,stops:trip.stops,status:trip.status,yaw:ge,eye:t.position.y,doorScreen:doorScreen?.material.map.version??0};
          },
          ${minor>=61?`
          metroRoster(direction){
            const train=metroFleet()[direction>0?1:0].root;
            return [...services.crowd.children,...train.children].filter(o=>o.visible&&o.userData.metroSide===direction&&
              Number.isInteger(o.userData.metroOrder)).map(o=>{
                const {x,z}=o.getWorldPosition(new N());
                return {id:o.id,door:o.userData.metroDoor,order:o.userData.metroOrder,
                  leaving:o.name.includes('下车'),onboard:o.parent===train,seat:o.userData.metroSeat,x,z};
              });
          },
          platformPortrait(){this.time(10.35);this.look(11.32,-13,.93,1.02);_e=-.12;},
          flowAudit(){
            const draw=v7.render,doors=new Map(),invalid=[];
            let peak=0;
            try{
              v7.render=()=>{};
              for(const direction of [-1,1])for(const x of [-43,0,44]){
                this.look(x,-13,direction*1.14,direction>0?0:Math.PI);
                let previous=new Map();
                for(let clock=7;clock<20.4;clock+=.13){
                  this.time(36+clock-(direction>0?0:14));q9(vxt+50);
                  const open=kge(fe,direction).open,people=this.metroRoster(direction);
                  peak=Math.max(peak,people.length);
                  for(const p of people){
                    const before=previous.get(p.id);
                    if(!before||(p.z*direction>4.35)===(before.z*direction>4.35))continue;
                    const out=p.z*direction<before.z*direction;
                    const key=direction+'/'+p.door;
                    if(!doors.has(key))doors.set(key,{});
                    doors.get(key)[(out?'off':'on')+p.order]=Math.round(Ke(direction)*100)/100;
                    if(out!==p.leaving||open<.86)invalid.push({out,open,p});
                  }
                  previous=new Map(people.map(p=>[p.id,p]));
                }
              }
            }finally{v7.render=draw;}
            const marks=services.root.getObjectByName('站台门 · 先下后上地贴');
            const coaches=metroFleet().at(-1).root;
            return {doors:[...doors],invalid,peak,markings:marks.count,
              directionBoards:['东','西'].map(side=>services.root.getObjectByName(side+'侧站台柱面方向牌').count),
              labels:['车厢优先座标识','地铁车门防夹警示','车厢紧急对讲标识'].map(name=>coaches.getObjectByName(name).count)};
          },
          terminalUnloading(){
            const draw=v7.render;
            try{
              v7.render=()=>{};
              if(!this.seekTrain(1).length)return null;
              gxt();q9(vxt+50);
              if(!ye)return null;
              for(let i=0;i<se().length;i++){
                const arrival=ye.arrive;
                this.time(arrival+1.1);q9(vxt+50);
                if(!ce(ue+1)){
                  const before=this.metroRoster(1),open=Ze();
                  gxt();q9(vxt+50);
                  const train=metroFleet()[1].root,after=this.metroRoster(1);
                  return {name:se()[ue].name,left:!ye,open,train:train.visible,
                    retained:before.some(p=>p.leaving&&after.some(q=>q.id===p.id)),
                    onlyAlighting:after.every(p=>p.leaving)};
                }
                this.time(arrival+zge-.18);q9(vxt+50);
                if(Ze())return {closedBeforeDeparture:false};
                this.time(arrival+zge+.03);q9(vxt+50);
              }
              return null;
            }finally{v7.render=draw;}
          },
          checkStation(key,transfer){
            const draw=v7.render;
            try{
              v7.render=()=>{};
              testWorld.go(key);q9(vxt+50);gxt();q9(vxt+50);
              if(!Ge)return {key,entered:false,action:H('ride').textContent};
              const entry={line:ae,station:se()[ue].name};
              if(transfer){this.look(-14.8,-7,-2.25,Math.PI);q9(vxt+50);gxt();q9(vxt+50);}
              const ready=this.seekTrain(1);
              const result={key,entered:true,entry,line:ae,waiting:ready.filter(p=>p.name.includes('上车乘客')).length};
              if(${minor>=71}){
                this.look(18.39,-7,0,Math.PI/2);q9(vxt+50);
                result.lift=services.lift.root.visible&&Boolean(services.lift.prompt(pe,me,he));
              }
              return result;
            }finally{v7.render=draw;}
          },
          `:''}
        `:''}

        ${peopleTest?`
          watchGateCues(){
            this.gateCues=0;const play=__mzAudio.playGateScan;
            __mzAudio.playGateScan=()=>{this.gateCues++;play.call(__mzAudio);};
          },
          hallPortrait(){this.look(-14.46,-7,-1.06,1.04);_e=-.16;},
          hall(){
            const hall=services.root.getObjectByName('B1 闸机与候车队列');
            const walkers=hall.children.filter(o=>o.visible&&o.name.startsWith('站厅 ·')).map(o=>{
              const phone=o.getObjectByName('乘客乘车码');
              return {x:o.position.x,z:o.position.z,name:o.name,scan:phone?.visible};
            });
            return {visible:hall.visible,walkers,x:pe,z:he,y:me,paddles:hall.children.filter(o=>o.name.includes('闸翼'))
              .map(o=>[o.position.x,o.position.z,o.rotation.y])};
          },
          carriage(){
            const actors=[];
            for(const train of [...re,...ie??[],...swanCars??[],...westCars??[],...oldTownCars??[]]){
              if(!train.root.visible)continue;
              for(const p of train.root.children.filter(o=>o.visible&&o.name.includes('车厢')&&o.getObjectByName('人物表面')?.isSkinnedMesh)){
                const arm=p.getObjectByName(train.root.position.z>0?'forearmR':'forearmL');
                const hand=train.root.worldToLocal(arm.localToWorld(new N(0,-.252,0)));
                actors.push({name:p.name,mesh:p.getObjectByName('人物表面')?.isSkinnedMesh,
                  grip:[hand.x,hand.y,hand.z],thigh:p.getObjectByName('thighL').rotation.x});
              }
            }
            return actors;
          },
        `:''}
        state(){return {line:ae,station:se()[ue].name,clock:fe,ride:ye&&{...ye},enter:Je(),doors:[-1,1].map(side=>[side,kge(fe,side).open]),positions:Rb,exit:de};},
        seekTrain(direction){
          const door=Rb.reduce((a,b)=>Math.abs(b-15)<Math.abs(a-15)?b:a),draw=v7.render;
          this.look(door,-13,3.89*direction,direction===1?0:Math.PI);
          try{
            v7.render=()=>{};
            for(let t=0;t<36;t+=.45){
              this.time(t);q9(vxt+50);
              if(this.state().enter===direction)return this.circulation().filter(p=>p.name.includes('乘客'));
            }
            return [];
          }finally{v7.render=draw;}
        },
        circulation(){
          const people=[...services.crowd.children];
          for(const train of [...re,...ie??[],...swanCars??[]${botanic?',...westCars??[]':''}${oldTownTest?',...oldTownCars??[]':''}]){
            if(!train.root.visible)continue;
            people.push(...train.root.children.filter(p=>/车厢座席|车厢拉环|上车乘客|下车乘客/.test(p.name)));
          }
          return people.filter(p=>p.visible).map(p=>({name:p.name,id:p.id,coach:p.parent!==services.crowd,p:p.getWorldPosition(new N()).toArray()}));
        },
        passengers(){return [-1,1].map((dir,i)=>{const clock=Ke(dir);
          const people=['下车','上车'].map(role=>{const name=(i?'东':'西')+'侧'+role+'乘客';
            const p=services.crowd.getObjectByName(name)??[...re,...ie??[],...swanCars??[]${botanic?',...westCars??[]':''}].map(t=>t.root.getObjectByName(name)).find(Boolean);
            if(!p)return [false,null,null];
            const v=p.getWorldPosition(new N());return [p.visible,v.x,v.z];});
          return {clock,open:kge(fe,dir).open,people};
        });},
        signalTrace(frames){const render=v7.render,rows=[],old=__mzAudio.playDoorChime;let sounds=0;
          try{v7.render=()=>{};__mzAudio.playDoorChime=()=>{sounds++;old.call(__mzAudio);};
            for(let i=0;i<frames;i++){q9(vxt+50);if(i%2===0)rows.push(services.root.getObjectByName('东侧站台门灯').material.color.getHex());}
          }finally{v7.render=render;__mzAudio.playDoorChime=old;}return {colors:[...new Set(rows)],sounds};
        },
        tracePassengers(frames){const render=v7.render,trace=[];try{v7.render=()=>{};for(let i=0;i<frames;i++){q9(vxt+50);if(i%2===0)trace.push(this.passengers());}}finally{v7.render=render;}return trace;},
        observeBoards(){
          const ctx=CanvasRenderingContext2D.prototype,draw=ctx.fillText,states=new Set();
          ctx.fillText=function(str,...args){if(typeof str==='string')states.add(str);return draw.call(this,str,...args);};
          try{const render=v7.render;try{v7.render=()=>{};for(let i=0;i<750;i++)q9(vxt+50);}
            finally{v7.render=render;}}finally{ctx.fillText=draw;}
          return [...states];
        }
      };`+anchor);
    }
    if (zhengdaTest||warehouseTest||inside||daily||finishTest&&minor>=48) {
      // The test camera walks normally. These probes also inspect distant shelves and collision bounds in one visit.
      const mall = 'function Te(e=0,t=!1,n=1){';
      const sam = 'function oe(t){tasting.reset();E=!0';
      assert.ok(game.includes(mall) && game.includes(sam));
      game=game.replace(mall,`window.mallProbe={get floor(){return fe},get pos(){return [pe,me]},clear:Ie,
        ${zhengdaTest?`
        get scene(){return fe===6?Se.scene:fe===-1?ue.root:e;},
        get cinema(){const scan=Se.scene.getObjectByName('影城 · 检票灯');
          return {playing:Se.playing,seated:Se.lobby.seated,scan:scan.userData.open,camera:t.position.toArray()};},
        get samples(){return ue.root.getObjectByName('永辉 · 麻薯试吃盘').visible;},
        get fish(){const shoal=ue.root.getObjectByName('永辉 · 鲜活鱼群');
          return {count:shoal.count,visible:shoal.visible,at:[...shoal.instanceMatrix.array.slice(12,15)]};},
        walk(points){
          const draw=v7.render;
          try{v7.render=()=>{};m9.add('KeyW');
            for(const [x,z] of points){
              const max=Math.ceil(Math.hypot(pe-x,me-z)*12)+20;
              let reached=false;
              for(let j=0;j<max;j++){
                if(Math.hypot(pe-x,me-z)<.24){reached=true;break;}
                he=Math.atan2(x-pe,z-me);ge=0;q9(vxt+50);
              }
              if(!reached)throw Error(JSON.stringify({floor:fe,from:[pe,me],to:[x,z]}));
            }
          }finally{m9.delete('KeyW');ve=0;v7.render=draw;}
        },
        audit(names,seconds){
          const clock=ye, states=Object.fromEntries(names.map(name=>[name,new Set()])),blocked=[],actors=names.map(name=>this.scene.getObjectByName(name));
          let samples=0;
          try{for(let elapsed=0;elapsed<seconds;elapsed+=.42){
            ye=elapsed;testWorld.advanceZhengda(1);
            for(const [i,person] of actors.entries()){
              if(!person.visible)continue;
              const {x,z}=person.position;
              samples++;states[names[i]].add(person.userData.activity);
              if(!Ie(x,z))blocked.push([names[i],+x.toFixed(2),+z.toFixed(2)]);
            }
          }}finally{ye=clock;}
          return {samples,blocked,states:Object.fromEntries(Object.entries(states).map(([name,anims])=>[name,[...anims]]))};
        },
        `:''}
        look(x,z,yaw,pitch=0){pe=x;me=z;he=yaw;ge=0;_e=pitch;ve=0},
        serviceTime(time){ye=time;},
        service(){return ['正大广场 · 到服务台咨询','正大广场 · 等候咖啡','正大广场 · 长椅休息'].map(name=>{
          const person=e.getObjectByName(name);return [person.visible,person.userData.activity??null,person.position.toArray()];
        });},
        exhibit(){return ['正大广场 · 看展的家长','正大广场 · 看展的孩子','正大广场 · 拍照的访客'].map(name=>{
          const person=e.getObjectByName(name);return [person.visible,person.userData.activity,Ie(person.position.x,person.position.z)];
        });},
        names(){return e.children.map(child=>child.name)}};`+mall)
        .replace(sam,`window.samProbe={get floor(){return D},get pos(){return [O,k]},clear:ue,
          ${warehouseTest?`get shopping(){return shopping.state}, get entry(){return e},
            shoppingFits(x,z,yaw){return shopping.clear(x,z,yaw,ue)},
            get movingStairs(){return !!ie},
            tiltView(pitch){te=pitch;},
            get receiptVisible(){return t.getObjectByName('玩家自助收银 · 小票').visible},`:''}
          look(x,z,yaw,pitch=0){O=x;k=z;A=yaw;ee=0;te=pitch;ne=0},
          checkoutTime(time){re=time;},
          visitors(names){return names.map(name=>{
            const person=t.getObjectByName('山姆 · '+name),cart=t.getObjectByName('山姆 · '+name+' · 购物车');
            return [person.visible,person.userData.activity,[person,cart].every(p=>ue(p.position.x,p.position.z))];
          });},
          selfCheckout(){return [1,2,3].map(id=>{
            const light=t.getObjectByName('自助机状态灯 '+id),receipt=t.getObjectByName('自助机小票 '+id);
            const [visible,activity,clear]=this.visitors(['自助结账顾客 '+id])[0];
            return {visible,activity,clear,state:light.userData.status,receipt:receipt.visible};
          });},
          checkout(){
            const lanes=t.getObjectByName('山姆二楼 · 排队与扫码');
            return ['09','11','13'].map(id=>{
              const people=[1,2].map(i=>lanes.getObjectByName('山姆 · 推车顾客 '+id+'-'+i));
              const carts=[1,2].map(i=>lanes.getObjectByName('结账购物车 '+id+'-'+i));
              const belt=lanes.getObjectByName('传送带上的商品 '+id);
              return {id,people:people.map(p=>p.userData.activity),space:people.concat(carts).map(p=>ue(p.position.x,p.position.z)),
                carts:carts.map(p=>p.position.toArray()),belt:belt.visible,along:belt.position.z};
            });
          },
          stock(){const r=t.getObjectByName('饮品补货端架');return r.children.filter(c=>c.name==='补货整箱'&&c.visible).length;},
          visiblePortion(){return t.getObjectByName('可领取的试吃份').visible}};`+sam);
    }
    // Keep user input, simulation, rendering and persistence intact. Test code can
    // stop scheduling frames while the headless compositor saves an image.
    const body=game + `
      ${ads?"import { campaigns as allCampaigns } from './ad-art.js';":''}
      ${oldTownTest?"import {oldTownWater} from './old-town-terrain.js';":''}
      ${retail ? "import { initialiseLife, patronAt, sampleLife } from './shop-life.js';" : ''}
      ${signals&&minor>=41?"import {laneCourse as queueLane} from './swan-mobility.js';":''}
      let pendingTestFrame, stoppedTestFrame=false;
      function nextTestFrame(callback){
        if(!stoppedTestFrame)pendingTestFrame=requestAnimationFrame(callback);
      }
      ${daily||lighting||viaduct?"import {deckAt} from './bridge-weather.js';":''}
      ${daily?"import {matchFrame} from './neighborhood-scenes.js';":''}
      ${lighting||viaduct||cityTextures&&minor>=56?"import {lightUniforms} from './street-lighting.js';":''}
      ${commerce||leijie||foodTest?"import { streetGoods as marketGoods } from './city-commerce.js';import {storageKey as walletKey} from './city-contracts.js';":''}
      ${taxi?"import {storageKey as taxiWallet} from './city-contracts.js';":''}
      ${cityTextures?"import {roadSigns as testedStreetSigns} from './street-locations.js';":''}
      ${cityTextures&&minor>=60?"import {danxiaCycleLane as testedCycleLane} from './feicui-streets.js';":''}
      ${roadside?"import {storageKey as roadsideWallet} from './city-contracts.js';import {roadsideLeg} from './roadside-sites.js';":''}
      ${qingyuan?"import {trackPoint} from './campus-track.js';":''}
      ${stadiumTest?"import {stadiumReference as bowl} from './olympic-stadium.js';import {crossingPose as stadiumCrossingPose} from './intersection-life.js';":''}
      ${westService||transferTest?"import {regionalFares} from './regional-fares.js'; import {stops as fareStops} from './city-contracts.js';":''}
      window.testWorld = {
        ${vehicleAccess?`
        findVehicle(kind){
          const cycles=kind!=='car'&&kind!=='traffic';
          const choices=cycles?__mzCycles.hubs.flatMap(hub=>{
            const id=Number(hub.key.slice('sharedCycles'.length));
            return __mzCycles.sites[id].cycles.filter(bike=>bike.electric===(kind==='electric')&&!bike.away)
              .map(source=>({source,arrival:hub.key}));
          }):kind==='car'?__mzNeighborhoods.sites.filter(site=>!site.parked.taken)
            .map(site=>({source:site.parked,arrival:'community'+site.index,key:'neighborhood-'+site.index})):
            __mzTraffic.visible.filter(car=>!car.taken)
              .map(actor=>({source:actor.pose,actor,key:'region-'+actor.index}));
          const candidates=choices.filter(({source})=>{
            const {x,z,heading}=source;
            const sx=Math.sin(heading),sz=Math.cos(heading),distance=cycles?2.8:3.3;
            return Math.abs(Il(x,z,0))<.6&&__mzDoorClear(x+sx*distance,z+sz*distance,0);
          });
          for(const {source,arrival,key,actor} of candidates){
            if(arrival)this.go(arrival);
            const cs=Math.cos(source.heading),sn=Math.sin(source.heading);
            const approaches=cycles?[[0,1.38],[0,-1.38]]:[[-1.82,0],[1.82,0]];
            if(actor){actor.speed=0;source.speed=0;}
            for(const [side,ahead] of approaches){
              const x=source.x+cs*side+sn*ahead,z=source.z-sn*side+cs*ahead;
              if(!__mzDoorClear(x,z,0))continue;
              this.poseAt(x,z,Math.atan2(source.x-x,source.z-z),-.14);
              if(cycles){g9=__mzFirstPerson=false;__mzSyncCamBtn();}
              this.step(1);
              if(actor){actor.speed=0;actor.pose.speed=0;}
              const found=cycles?__mzBike.nearby(o9,s9,a9)?.source===source:__mzFindStreetCar()?.key===key;
              if(found&&(cycles||!__mzStreetTarget()&&!Xbt()&&!Ubt()&&!Wbt()&&!Jbt())){
                this.vehicleFixture={source,actor,key};
                return {arrival,key,pos:[source.x,source.z]};
              }
            }
          }
          return null;
        },
        vehicleState(){
          const {source,actor,key}=this.vehicleFixture??{};
          const name=__mzBike.electric?'玩家的共享电动车':'玩家的共享单车';
          const model=F9.children.find(o=>o.name.startsWith('座驾 · '));
          const parked=__mzParkedStreetCars.get(key);
          return {drive:d9,riding:__mzBike.riding,electric:__mzBike.electric,speed:u9,
            pos:[o9,s9],car:F9.position.toArray(),plate:__mzGame.preset.plate,
            paint:model?.getObjectByName('body_shell')?.material.color.getHexString(),
            loan:__mzStreetCar?.key,parked:parked&&[parked.pose.x,parked.pose.z],
            mode:H('mode').textContent,prompt:H('ride').textContent,
            away:source?.away??source?.taken??actor?.taken??false,
            sourceBlocked:source&&!__mzDoorClear(source.x,source.z,0),
            sourceDrawn:source?.instances?.some(({mesh,index})=>mesh.instanceMatrix.array[index*16+13]>-500),
            bikeDrawn:U.getObjectByName('街区共享单车与配送电动车').children.some(child=>child.name===name&&child.visible)};
        },
        bikeReturn(){
          const {source}=this.vehicleFixture;
          o9=source.x;s9=source.z;a9=source.level;u9=0;
          __mzResetView(source.heading,.06);
        },
        `:''}
        ${zhengdaTest?`advanceZhengda(count){const draw=v7.render;try{v7.render=()=>{};this.step(count);}finally{v7.render=draw;}},`:''}
        ${warehouseTest?`
          samsPlaza(){
            const {root,paths,lightSites}=__mzSamsNorth;
            const blocked=Object.entries(paths).flatMap(([name,path])=>{
              const blocked=[];
              for(let offset=0;offset<=path.length;offset+=.84){
                const [x,z]=path.at(offset);
                if(!__mzDoorClear(x,z,0))blocked.push([name,+x.toFixed(2),+z.toFixed(2)]);
              }
              return blocked;
            });
            const guests=[];root.traverseVisible(model=>{
              if(model.name.startsWith('北海路环廊 · '))guests.push([model.name,model.position.toArray()]);
            });
            return {blocked,visible:root.visible,guests,lights:lightSites.length,
              roof:root.getObjectByName('北海路 · 环廊半透采光顶').geometry.index.count,
              wayfinding:root.children.filter(obj=>obj.name.includes('卖场南门')||obj.name.includes('会员商店南门')).length};
          },
          samsDay(stage){day.select(stage);this.setWeather(stage===3?'night':'sunny');
            H('arrival-hint').hidden=true;H('game-toast').hidden=true;},
          samsBench(){
            const bench=__mzSamsNorth.rest(1227.1,28.1);
            if(!bench)return false;
            this.poseAt(...bench.stand,Math.atan2(bench.x-bench.stand[0],bench.z-bench.stand[1]),-.08);return true;
          },
          samsOutsidePos(){return [o9,s9];},
          get sitting(){return Boolean(__mzBench);},
          samsAdvance(count){
            const render=v7.render;v7.render=()=>{};
            try{this.step(count);}finally{v7.render=render;}
          },
        `:''}
        ${walkLinks?`
          walkLinkAudit(){
            const byKind={},blocked=[],links=[];
            for(const site of __mzWalkLinks.links){
              const {path,key,kind}=site;byKind[kind]=(byKind[kind]??0)+1;
              const mesh=site.group.getObjectByName('入口步行铺装');
              for(const corridor of [path,site.landing].filter(Boolean)){
                const measure=Math.ceil(corridor.length/.62);
                for(let j=0;j<=measure;j++){
                  const [x,z]=corridor.at(j*corridor.length/measure);
                  if(!__mzDoorClear(x,z,0)||__mzAtlas.waterAt(x,z)||!cityBounds(x,z,.42))blocked.push([key,j,corridor===path?'entry':'sidewalk']);
                }
              }
              links.push({key,kind,name:site.name,points:site.points,real:site.target.segment.mapped,
                street:site.target.segment.name,d:Math.round(path.length*100)/100,
                sign:!!site.sign,bench:!!site.bench,pin:!!e9['walk-link-'+key],
                landing:site.landing?.length??null,
                upwards:[...site.group.children].filter(m=>m.name==='入口步行铺装'||m.name==='路侧接续人行道')
                  .every(m=>m.geometry.attributes.normal.getY(0)>.75),
                finish:mesh?.material.userData.finish,sections:mesh?.geometry.attributes.position.count});
            }
            return {byKind,blocked,links,journeys:__mzWalkLinks.activity.length};
          },
          walkLinkLook(key,s=.78){
            const site=__mzWalkLinks.links.find(p=>p.key===key),path=site.path;
            const [x,z,yaw]=path.at(path.length*s),[X,Z]=path.at(Math.max(0,path.length*s-3.1));
            this.poseAt(x,z,Math.atan2(X-x,Z-z),-.25);this.step(6);
            return {position:[o9,s9],visible:site.group.visible,compilation:v7.info.programs.some(p=>p.getUniforms().map.pavingWater)};
          },
          walkLinkAim(x,z){
            __mzResetView(Math.atan2(x-o9,z-s9),-.112);
          },
          walkLinkState(key){
            const p=__mzWalkLinks.links.find(p=>p.key===key);
            return {position:[o9,s9],toward:p.path.locate(o9,s9,p.half+.48),
              prompt:__mzStreetTarget()?.prompt??'',indoor:S9?.visit?.name??null,outside:!C9,
              onPath:__mzWalkLinks.root.getObjectByName('场站 · 进出与等候客流').children
                .filter(c=>c.visible&&c.name.startsWith(p.name+' ·')).map(c=>[c.position.x,c.position.z])};
          },
          walkLinkBench(approach=false){
            if(approach)for(const seat of __mzWalkLinks.benches){
              this.poseAt(seat.fx,seat.fz,seat.yaw+Math.PI,-.09);this.step(2);
              if(__mzStreetTarget()?.bench?.stand&&H('indoor-prompt').textContent.includes('坐在街边长椅上'))
                return {position:[o9,s9],ready:true};
            }
            return {position:[o9,s9],seated:Boolean(__mzBench),clear:__mzDoorClear(o9,s9,0)};
          },
        `:''}
        ${transitFrontages?`
          transitScene(){
            const draw=v7.render,result={meshes:[],people:[],air:S9?.airport??null,mode:H('mode').textContent};
            try{
              v7.render=(stage,camera)=>{
                stage.traverseVisible(node=>{
                  if(/站前分流|饮水与行李整理|地面进站导向|入馆等候与导览|展陈与模拟登机分流/.test(node.name))result.meshes.push(node.name);
                  if(node.isMesh&&node.material?.defines?.MZ_CITY_FINISH!==undefined&&/北广场|南广场|旧航站楼入口|B1 站厅/.test(node.name))
                    result.meshes.push(node.name+' · 纹理 '+node.material.defines.MZ_CITY_FINISH);
                  if(node.isGroup&&/换乘旅客|查看换乘导视|接站旅客|等候接站|地铁口 · |旧航站楼 · .*游|旧航站楼 · 入馆参观者|入座旅客|航站楼 · 入口参观者|航站楼 · 查看参观导向/.test(node.name))
                    result.people.push([node.name,node.getWorldPosition(new N()).toArray()]);
                });
                return draw.call(v7,stage,camera);
              };this.step();
            }finally{v7.render=draw;}
            return result;
          },
          frontageLook(prefix,distance=6.8,side=1.65){
            let panel;
            U.traverseVisible(node=>{if(node.isMesh&&node.name.startsWith(prefix)&&node.material?.defines?.MZ_CITY_FINISH===4)panel??=node;});
            if(!panel)return false;
            const center=panel.getWorldPosition(new N()),axis=new N(0,0,1).transformDirection(panel.matrixWorld);
            const x=center.x+axis.x*distance+axis.z*side,z=center.z+axis.z*distance-axis.x*side;
            this.poseAt(x,z,Math.atan2(center.x-x,center.z-z),.048);this.step(2);return true;
          },
        `:''}
        ${cityTextures?`
          cityTextureState(inspectPrograms=false){
            const materials=new Set(),surfaces=new Set();
            U.traverseVisible(mesh=>{
              if(!mesh.isMesh||!mesh.material)return;
              if(mesh.material.userData?.pbrTile)surfaces.add(mesh.material.userData.pbrTile);
              if(mesh.material.defines?.MZ_CITY_FINISH!==undefined)materials.add(mesh.material.defines.MZ_CITY_FINISH);
            });
            return {surfaces:[...surfaces],materials:[...materials],
              compiled:inspectPrograms?v7.info.programs.filter(program=>Boolean(program.getUniforms().map.mzCityAtlas)).length:undefined,
              atlas:performance.getEntriesByType('resource').some(r=>r.name.endsWith('/assets/city-surface-atlas.webp')&&r.encodedBodySize>0),
              visitors:__mzFurniture.visitors.actors.filter(person=>person.group.visible).map(({group})=>({
                name:group.name,position:group.position.toArray(),heading:group.rotation.y,
              }))};
          },
          ${minor>=58?`
          facadeCoverage(keys){
            const zones=keys.map(([key,radius])=>({key,radius,point:e9[key],walls:Array(6).fill(0)}));
            const visited=new Set(),walls=[],totals=Array(6).fill(0);
            let unmatched=0;
            U.traverse(mesh=>{
              if(mesh.isBatchedMesh||!mesh.material?.defines?.MZ_BUILDING_FACADE||visited.has(mesh.geometry))return;
              visited.add(mesh.geometry);
              const {position,facadeFamily,facadeMetres}=mesh.geometry.attributes;
              if(facadeMetres?.count!==position.count||facadeFamily?.count!==position.count){unmatched++;return;}
              for(let i=0;i<position.count;i+=3){
                const style=facadeFamily.getX(i),span=facadeMetres.getZ(i);
                if(style<0||span<4.5||facadeMetres.getX(i)!==0||facadeMetres.getY(i)<2.9||facadeMetres.getY(i+1)!==0)continue;
                const ax=position.getX(i),az=position.getZ(i),bx=position.getX(i+1),bz=position.getZ(i+1);
                const x=(ax+bx)*.5,z=(az+bz)*.5;
                for(const zone of zones)if(zone.point&&Math.hypot(x-zone.point[0],z-zone.point[1])<zone.radius)zone.walls[style]++;
                totals[style]++;
                if(facadeMetres.getW(i)>0)walls.push({style,span,x,z,dx:(bx-ax)/span,dz:(bz-az)/span});
              }
            });
            this.facadeWalls=walls;
            return {totals,unmatched,zones:zones.map(({key,radius,walls})=>({key,radius,walls}))};
          },
          facadeView(key,style,wide=false){
            const [originX,originZ]=e9[key];
            const close=this.facadeWalls.filter(wall=>wall.style===style&&Math.hypot(wall.x-originX,wall.z-originZ)<330)
              .sort((a,b)=>Math.hypot(a.x-originX,a.z-originZ)-Math.hypot(b.x-originX,b.z-originZ));
            for(const wall of close){
              const {x,z,dx,dz}=wall,span=Math.min(wall.span*.16,3.6);
              for(const d of wide?[18.6,15.2,13.6,9.2]:[9.2,6.7,13.6])for(const sign of [-1,1]){
                const px=x+dz*sign*d+dx*span,pz=z-dx*sign*d+dz*span;
                if(!cityBounds(px,pz,.42)||![0,.26,.51,.76,.90].every(t=>__mzDoorClear(px+(x-px)*t,pz+(z-pz)*t,0)))continue;
                this.poseAt(px,pz,Math.atan2(x-px,z-pz)+.075,wide?.248:.116);this.step(4);
                const programs=v7.info.programs.filter(p=>p.getUniforms().map.buildingDusk);
                return {point:[x,z],dist:d,programs:programs.length,atlas:programs.every(p=>p.getUniforms().map.mzCityAtlas)};
              }
            }
            return null;
          },
          facadeWeather(){
            return {wet:waterState.open.value,dusk:fct.value,
              oldPanes:U.children.some(root=>root.getObjectByName('分户窗灯 1')),
              ready:v7.info.programs.some(p=>p.getUniforms().map.buildingEvening&&
                p.getUniforms().map.buildingWet&&p.getUniforms().map.mzCityAtlasReady)};
          },
          `:''}
          async cityCarMaterial(){
            const model=await __mzLoadAsset('car-sedan'),names={},vehicle={};
            model.traverse(mesh=>{
              const m=mesh.material;
              if(m?.defines?.MZ_CITY_FINISH!==undefined)names[m.name]=m.defines.MZ_CITY_FINISH;
              if(m?.defines?.MZ_VEHICLE_SURFACE)vehicle[m.name]=m.defines.MZ_VEHICLE_SURFACE;
            });
            const body=P9.getObjectByName('人物表面'),mask=body.geometry.attributes.clothMask;
            const weave=body.geometry.attributes.clothWeave;
            return {names,vehicle,character:body.material.defines.MZ_CITY_FINISH,mask:mask.count===body.geometry.attributes.position.count&&Math.min(...mask.array)===0&&Math.max(...mask.array)===1,
              weave:weave?.count===mask.count?[...new Set(weave.array)].sort():null,
              dust:model.getObjectByName('body_shell')?.material.defines?.MZ_ROAD_DUST,
              upperDust:model.getObjectByName('cabin_glass')?.material.defines?.MZ_ROAD_DUST??0};
          },
          citySignView(back=false){
            const filtered=testedStreetSigns.filter(row=>row[3]===4&&Math.hypot(row[0]-620,row[1]+40)<185);
            const [x,z,yaw]=filtered.sort((a,b)=>Math.hypot(a[0]-620,a[1]+40)-Math.hypot(b[0]-620,b[1]+40))[0];
            const side=back?-1:1,px=x+Math.sin(yaw)*4.1*side-Math.cos(yaw)*.9,pz=z+Math.cos(yaw)*4.1*side+Math.sin(yaw)*.9;
            this.poseAt(px,pz,Math.atan2(x-px,z-pz),.12);
            this.step(3);
            const metal=U.children.filter(o=>o.name==='交通路牌'&&o.visible).flatMap(o=>o.children)
              .filter(mesh=>mesh.material?.name==='交通设施 · 镀锌金属');
            return {...this.cityTextureState(true),metal:metal.reduce((n,m)=>n+m.count,0)};
          },
          ${minor>=60?`
          streetLunch(){day.select(1);},
          marketPocket(){
            const row=__mzMarkets.rows[138],s=Math.sin(row.yaw),c=Math.cos(row.yaw);
            const clear=(u,f)=>__mzDoorClear(row.x+c*u+s*f,row.z-s*u+c*f,0);
            const vendor={x:row.x-.21*c-.82*s,y:1,z:row.z+.21*s-.82*c};
            const vendorClear=!B9.intersectionWithShape(vendor,{x:0,y:0,z:0,w:1},new H9.Ball(.23));
            const cloth=new Set(),people=[];
            U.traverseVisible(o=>{
              if(!['排队买东西的行人','看摊摊主'].includes(o.name)||Math.hypot(o.position.x-row.x,o.position.z-row.z)>4)return;
              people.push(o.name);
              for(const kind of o.getObjectByName('人物表面').geometry.attributes.clothWeave.array)cloth.add(kind);
            });
            return {near:__mzStreetTarget()?.stall?.id,prompt:__mzStreetTarget()?.prompt,people,fabrics:[...cloth].sort(),
              vendorClear,walkClear:[1.08,1.55,2.0,2.5,3.15].every(f=>[-.6,0,.6].every(u=>clear(u,f))),
              cash:__mzDispatch.state.cash,bag:P9.getObjectByName('玩家带走的摊位纸袋')?.visible??false};
          },
          marketStreetView(){
            const {x,z,yaw}=__mzMarkets.rows[138],s=Math.sin(yaw),c=Math.cos(yaw);
            const px=x+s*4.7-c*4.4,pz=z+c*4.7+s*4.4;
            this.poseAt(px,pz,Math.atan2(x-px,z-pz),-.035);this.step(3);
          },
          cycleWayside(){
            const [x,z,yaw,half,radius]=testedCycleLane.loop,s=Math.sin(yaw),c=Math.cos(yaw);
            const actor=__mzCyclists.couriers[testedCycleLane.courier],course=[];
            for(let t=0;t<actor.period;t+=.097){
              const p=actor.sample(t),dx=p.x-x,dz=p.z-z;
              const clear=__mzDoorClear(p.x,p.z,0),inside=Math.abs(dx*s+dz*c)<half+radius+.34&&Math.abs(dx*c-dz*s)<2.44;
              if(!clear||!inside)course.push([t,p.x,p.z,clear,inside]);
            }
            const group=U.getObjectByName('丹霞西路 · 骑行与步行');
            const walk=group.getObjectByName('丹霞西路 · 人行歇脚道').geometry.attributes.position,foot=[];
            for(let i=2;i<walk.count;i+=2)for(const u of [.28,.5,.72])for(const t of [0,.25,.5,.75,1]){
              const blend=(get,j)=>get.call(walk,j)*(1.-u)+get.call(walk,j+1)*u;
              const px=blend(walk.getX,i-2)*(1.-t)+blend(walk.getX,i)*t;
              const pz=blend(walk.getZ,i-2)*(1.-t)+blend(walk.getZ,i)*t;
              if(!__mzDoorClear(px,pz,0))foot.push([px,pz]);
            }
            return {course,foot,visible:group.visible,period:actor.period,track:group.getObjectByName('丹霞西路 · 双向骑行铺装').material.defines.MZ_CITY_FINISH};
          },
          `:''}
          ${minor>=56?`
          laneSurfaceView(x,z,view=false){
            const network=__mzRoadSigns.junctions;
            const site=network.sites.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b);
            __mzRoadSigns.update(site.x,site.z,false,vxt/1000);
            const root=U.children.find(o=>o.visible&&o.userData.siteId===site.id&&o.name==='街道灯控路口');
            const rows=root.userData.surface,mark=root.getObjectByName('路口标线与排水篦'),p=mark?.geometry.attributes.position;
            let min=Infinity,max=-Infinity,aheadIndex=0;
            for(let i=0;i<p.count;i+=3){
              const gap=p.getY(i)-K(p.getX(i),p.getZ(i));min=Math.min(min,gap);max=Math.max(max,gap);
            }
            for(let i=1;i<rows.length;i++)if(rows[i].arrows.length>rows[aheadIndex].arrows.length)aheadIndex=i;
            if(view){
              const a=site.arms[aheadIndex],[x,z]=a.at(.22,28.2);
              this.setWeather('sunny');day.select(1);
              this.poseAt(x,z,a.yaw+Math.PI,-.104);this.step(3);
            }
            return {name:site.arms.map(a=>a.roadName).join(' / '),arrows:rows.flatMap(a=>a.arrows).length,
              drains:rows.reduce((n,a)=>n+a.drains,0),min,max,triangles:p.count/3,finish:mark.material.defines?.MZ_CITY_FINISH};
          },
          cityRoadReflection(){
            const [x,z,yaw]=testedStreetSigns.filter(s=>s[3]===4&&Math.hypot(s[0]-620,s[1]+40)<185)
              .sort((a,b)=>Math.hypot(a[0]-620,a[1]+40)-Math.hypot(b[0]-620,b[1]+40))[0];
            const sn=Math.sin(yaw),cs=Math.cos(yaw),y=K(x,z);
            this.setWeather('night');day.select(3);
            this.poseAt(x+sn*8.8-cs*.52,z+cs*8.8+sn*.52,yaw+Math.PI-.05,.11);this.step(20);
            const p=new N(x,y+2.63,z).project(_7),gl=v7.getContext();
            const sx=Math.round((p.x*.5+.5)*gl.drawingBufferWidth),sy=Math.round((p.y*.5+.5)*gl.drawingBufferHeight);
            const sample=direction=>{
              lightUniforms.mzLightPose.value.set([x+sn*8.3,y+.66,z+cs*8.3,28],0);
              lightUniforms.mzLightData.value.set([direction*sn,direction*cs,5,39],0);
              const bytes=new Uint8Array(7*7*4);
              lightUniforms.mzLightCount.value=1;
              try{v7.render(U,_7);gl.readPixels(sx-3,sy-3,7,7,gl.RGBA,gl.UNSIGNED_BYTE,bytes);}
              finally{lightUniforms.mzLightCount.value=0;}
              return bytes.reduce((sum,value,i)=>sum+(i%4!==3?value:0),0)/(7*7*3);
            };
            const away=sample(1),facing=sample(-1);
            return {away,facing,screen:[p.x,p.y],program:v7.info.programs.some(p=>p.getUniforms().map.mzLightNight)};
          },
          async cityWetCar(){
            await __mzLoadAsset('car-sedan');
            const site=__mzRoadSigns.junctions.sites[1],arm=site.arms[0],[x,z]=arm.at(0,17.6),yaw=arm.yaw+Math.PI;
            this.setWeather('rain');day.select(1);
            this.poseAt(x,z,yaw);this.carAt();
            const [px,pz]=arm.at(-2.18,15.5);
            this.poseAt(px,pz,Math.atan2(x-px,z-pz),-.21);this.step(70);
            const visible={};
            F9.traverseVisible(m=>{if(m.material?.defines?.MZ_VEHICLE_SURFACE)visible[m.material.name]=m.material.defines.MZ_VEHICLE_SURFACE;});
            return {visible,wet:waterState.open.value,program:v7.info.programs.some(p=>p.getUniforms().map.mzVehicleRain)};
          },
          `:''}
        `:''}
        ${transitTest?`
          busCabinState(){
            return {aboard:__mzBus.aboard,position:__mzBus.cabin?.position,seated:__mzBus.cabin?.seated,status:__mzBus.status,
              lines:__mzBus.lines.map(row=>[row.name,Boolean(row.cabin)]),locations:__mzBus.stops.map(o=>o.name),player:[o9,s9]};
          },
          advanceBusUntil(target){
            const line=__mzBus.lines.find(o=>o.aboard);
            if(!line)return false;
            for(let i=0;i<4500&&line.status.stop!==target;i++)line.simulate(.23,vxt/1000+i*.23,true);
            return line.status.stop===target;
          },
        `:''}

        ${peopleTest?`
          portrait(){
            const camera=new Za(45,_7.aspect,.04,_7.far),{x,y,z}=P9.position,yaw=P9.rotation.y;
            camera.position.set(x+Math.sin(yaw)*2.97+Math.cos(yaw)*.45,y+1.64,z+Math.cos(yaw)*2.97-Math.sin(yaw)*.45);
            camera.lookAt(x,y+1.03,z);
            const sky=w7.position.clone(),visible=P9.visible;
            try{P9.visible=true;w7.position.copy(camera.position);v7.render(U,camera);}
            finally{P9.visible=visible;w7.position.copy(sky);}
          },
          playerGait(){
            const rig=P9.userData.mzRig,skin=rig.torso.parent,motion=P9.userData.mzMotion;
            return {x:o9,z:s9,motion:{...motion},bones:skin.skeleton.bones.length,shape:skin.geometry.attributes.position.count,
              knee:[rig.shinL.rotation.x,rig.shinR.rotation.x],feet:[rig.footL.rotation.x,rig.footR.rotation.x],
              identity:P9.userData.mzPortrait?.id};
          },
          dress(i){__mzSetOutfit(i);},
          detailedShops(){
            return U.children.filter(o=>o.visible&&o.name==='临街店铺 · 行人')
              .map(o=>({position:o.position.toArray(),mesh:o.getObjectByName('人物表面')?.isSkinnedMesh}));
          },
          followPath(key){
            this.cityView(key);g9=false;__mzFirstPerson=false;P9.visible=true;
          },
        `:''}
        ${portraitTest?`
          castAudit(){
            const ids=new Set(),ages=new Set(),skins=new Set(),atlases=new Set(),sharedBodies=new Set(),missing=[];let models=0,legacy=0,count=0;
            U.traverse(o=>{
              if(o.name.startsWith('person-')||o.name==='商铺行人')legacy++;
              if(o.name!=='人物表面')return;
              models++;
              const art=o.parent.userData.mzPortrait,model=o.parent.userData.mzModel;
              const atlas=${minor>=70?'o.material.map':'o.material.userData.portraitAtlas'};
              if(!art||!atlas||!o.geometry.hasAttribute('${minor>=70?'residentSurface':'portraitUV'}')||!o.isSkinnedMesh||o.geometry.index.count<12000)missing.push(o.id);
              sharedBodies.add(model??o.geometry.attributes.position);
              if(art){ids.add(art.id);if(art.age)ages.add(art.age);if(art.skin)skins.add(art.skin);}if(atlas)atlases.add(atlas);
            });
            U.traverseVisible(o=>{if(o.name==='人物表面')count++;});
            const root=ip(0),[far,near]=root.children,first=far.geometry;
            root.userData.face({position:new N(0,1,6)},0,0,0);const nearFace=near.visible&&!far.visible;
            root.userData.face({position:new N(0,1,26)},0,1,1);const farFace=far.visible&&!near.visible;
            root.userData.face({position:new N(0,1,-26)},0,2,1);const back=far.geometry!==first;
            const sprite=far.material.map.image,face=[...atlases][0].image;
            const stable=root.userData.mzPortrait===near.userData.mzPortrait;
            root.userData.releaseBones();
            const body=near.children[0],surface=body.material.map.image;
            const surfaces=body.geometry.attributes.residentSurface?.array;
            const roster=${minor>=70}?Array.from({length:46},(_,index)=>{
              const {group,rig,proxy}=characterFactory.fromDesign(index),mesh=group.children[0];
              mesh.geometry.computeBoundingBox();
              const box=mesh.geometry.boundingBox,uv=proxy.front.attributes.uv;
              const row={...group.userData.mzPortrait,width:box.max.x-box.min.x,height:box.max.y-box.min.y,
                spacing:rig.eyeR.position.x-rig.eyeL.position.x,tiles:[uv.getX(0),uv.getY(0)],bones:mesh.skeleton.bones.length};
              group.userData.releaseBones();return row;
            }):[];
            return {ids:[...ids].sort((a,b)=>a-b),models,count,legacy,missing,atlases:atlases.size,bodies:sharedBodies.size,
              ages:[...ages],skins:[...skins],roster,surface:[surface.width,surface.height],
              details:{physical:!!body.material.isMeshPhysicalMaterial,colors:body.material.vertexColors,types:surfaces&&[...new Set(surfaces)]},
              sizes:[[face.width,face.height],[sprite.width,sprite.height]],nearFace,farFace,back,stable};
          },
          localCast(){
            const visual=[];U.traverseVisible(o=>{
              if(o.name!=='人物表面')return;
              const actor=o.parent,pos=actor.getWorldPosition(new N());
              if(Math.hypot(o9-pos.x,s9-pos.z)>58)return;
              visual.push({name:actor.name,...actor.userData.mzPortrait,at:pos.toArray()});
            });return visual;
          },
          compareResidentFaces(design,count=2){
            const cast=Array.from({length:count},(_,variant)=>characterFactory.fromDesign(design,variant));
            const row={ids:cast.map(p=>p.group.userData.mzPortrait.id),sprite:cast.every(p=>p.proxy===cast[0].proxy),
              sharedMesh:cast.every(p=>p.group.children[0].geometry===cast[0].group.children[0].geometry),
              meshes:new Set(cast.map(p=>p.group.children[0].geometry)).size,
              centers:cast.map(p=>[p.rig.eyeL.position.toArray(),p.rig.eyeR.position.toArray()]),
              skins:cast.map(p=>p.group.userData.mzPortrait.skin)};
            for(const p of cast)p.group.userData.releaseBones();return row;
          },
          castHead(style,children,angle,time=2,design=children?6:18,alternate=false){
            const key=children?'runyuanPlay':'oldTownStreet',[x,z,yaw]=e9[key],dir=yaw+Math.PI;
            const actor=${minor>=70}?characterFactory.fromDesign(design,alternate):Vle(style,children);
            const group=actor.group;
            group.position.set(x,K(x,z),z);group.rotation.y=dir;
            if(children)group.scale.setScalar(.74);
            actor.pose({time,walk:0});
            if(${minor>=84})for(const key of ['torso','head','eyeL','eyeR'])actor.rig[key].rotation.set(0,0,0);
            const camera=new Za(35,_7.aspect,.025,_7.far),distance=_7.aspect<.8?${minor>=70?.96:.82}:${minor>=70?.83:.71};
            const eye=actor.rig.eyeL.getWorldPosition(new N());
            eye.lerp(actor.rig.eyeR.getWorldPosition(new N()),.5);
            const rel=dir+angle;
            camera.position.set(eye.x+Math.sin(rel)*distance,eye.y+.039,eye.z+Math.cos(rel)*distance);
            camera.lookAt(eye.x,eye.y-${minor>=70?.017:.039},eye.z);
            const sky=w7.position.clone(),visible=P9.visible;
            try{
              P9.visible=false;U.add(group);w7.position.copy(camera.position);v7.render(U,camera);
              if(${minor>=70})v7.render(U,camera);
            }
            finally{P9.visible=visible;U.remove(group);w7.position.copy(sky);group.userData.releaseBones();}
          },
          castPair(children,angle=0,outfits=[0,1],designs){
            const key=children?'runyuanPlay':'oldTownStreet',[x,z,yaw]=e9[key],dir=yaw+Math.PI;
            const floor=K(x,z),root=new yn();
            const pair=${minor>=70}?(designs??(children?[7,6]:outfits[0]===2?[21,20]:[19,18])).map(id=>characterFactory.fromDesign(id)):
              outfits.map(style=>Vle(style,children));
            pair.forEach((p,i)=>{
              const side=(i-(pair.length-1)/2)*(children?.61:.62),X=x+Math.cos(dir)*side,Z=z-Math.sin(dir)*side;
              p.group.position.set(X,K(X,Z),Z);p.group.rotation.y=dir+(i?-.10:.12);
              if((p.group.userData.mzPortrait.age??(children?'child':''))==='child')p.group.scale.setScalar(.72);
              root.add(p.group);
            });
            const camera=new Za(46,_7.aspect,.04,_7.far),distance=_7.aspect<.8?3.2:2.41;
            const eye=children?1.15:1.54,around=dir+angle;
            const dolly=distance+Math.max(0,pair.length-3)*.59;
            camera.position.set(x+Math.sin(around)*dolly,floor+eye,z+Math.cos(around)*dolly);
            camera.lookAt(x,floor+(children?.73:1.05),z);
            const sky=w7.position.clone(),visible=P9.visible;
            try{P9.visible=false;U.add(root);w7.position.copy(camera.position);v7.render(U,camera);}
            finally{P9.visible=visible;U.remove(root);w7.position.copy(sky);for(const p of pair)p.group.userData.releaseBones();}
          },
        `:''}
        ${treeTest?`
          treeRows(radius=100){
            const group=U.getObjectByName('合肥乔木'),matrix=new _7.matrixWorld.constructor();
            const pos=new N(),rows=[];
            group.traverseVisible(mesh=>{
              if(!mesh.isInstancedMesh||mesh.userData.plantForm==='shrub')return;
              for(let i=0;i<mesh.count;i++){
                mesh.getMatrixAt(i,matrix);pos.setFromMatrixPosition(matrix);
                if(Math.hypot(pos.x-o9,pos.z-s9)>radius)continue;
                rows.push({name:mesh.name,detail:mesh.userData.treeDetail,shadow:mesh.castShadow,
                  x:pos.x,y:pos.y,z:pos.z,plantingDepth:K(pos.x,pos.z)-pos.y,
                  height:matrix.elements[5],triangles:mesh.geometry.index.count/3});
              }
            });
            return rows;
          },
          treeInfo(){
            const group=U.getObjectByName('合肥乔木'),rows=this.treeRows(370);
            let instances=0,ready=false,shaders=0,litter=0;
            group.traverseVisible(m=>{
              if(m.name==='树根旁的落叶')litter++;
              if(!m.isInstancedMesh||m.userData.plantForm==='shrub')return;
              const map=m.material.map,image=map.image;
              instances+=m.count;ready||=map.version>=2&&(image.naturalWidth??image.width)===${minor>=41?672:384};
              shaders+=Number(!!m.customDepthMaterial&&m.geometry.hasAttribute('treeFlex'));
            });
            let oldTrees=0;
            U.traverse(o=>{if(/三维树冠|透隙叶簇|树干和分枝/.test(o.name))oldTrees++;});
            return {rows,instances,ready,shaders,litter,oldTrees,x:o9,z:s9,wind:__mzU.wind.value,calls:v7.info.render.calls};
          },
          ${treeUnified?`
          unifiedPlants(){
            U.updateMatrixWorld(true);
            const marker='合肥乔木 · 枝叶与树皮贴图',treeRoot=U.getObjectByName('合肥乔木');
            const shared=new Set(),missing=[];
            let treeBatches=0,shrubBatches=0;
            treeRoot.traverse(mesh=>{
              if(!mesh.isInstancedMesh)return;
              const {treeDetail,plantForm}=mesh.userData,tex=mesh.material.map;
              if(tex?.name!==marker||tex.version<2||mesh.material.alphaTest<.2||
                !mesh.geometry.hasAttribute('treeFlex')||!mesh.geometry.hasAttribute('uv')||
                ![0,1,2].includes(treeDetail))missing.push(mesh.name);
              if(tex)shared.add(tex);
              if(plantForm==='shrub')shrubBatches++;else treeBatches++;
            });
            const old=[],position=new N(),size=new N(),bounds=new Vn(),color=new P(),
              matrix=new __mzTHREE.Matrix4(),instance=new __mzTHREE.Matrix4();
            U.traverse(mesh=>{
              const geometry=mesh.geometry,material=mesh.material;
              if(!mesh.isMesh||!['SphereGeometry','IcosahedronGeometry','DodecahedronGeometry'].includes(geometry?.type)
                ||!material?.color||material.map||material.transparent)return;
              geometry.boundingBox||geometry.computeBoundingBox();
              for(let i=0;i<(mesh.isInstancedMesh?mesh.count:1);i++){
                color.copy(material.color);
                if(mesh.instanceColor)mesh.getColorAt(i,color);
                if(color.g<color.r*.993||color.g<color.b*1.23||color.g-color.b<.027)continue;
                matrix.copy(mesh.matrixWorld);
                if(mesh.isInstancedMesh){mesh.getMatrixAt(i,instance);matrix.multiply(instance);}
                bounds.copy(geometry.boundingBox).applyMatrix4(matrix);
                const [w,h,d]=bounds.getSize(size).toArray();
                if(w<.41||d<.41||h<.22||w>26||d>26)continue;
                const [x,y,z]=bounds.getCenter(position).toArray(),lift=y-K(x,z);
                if(lift<.15||lift>12)continue;
                const rgb=color.getHex();
                // These meshes are the dinosaur sculpture, pond rocks and planted earth banks.
                if([0x565e4b,0x68735b,0x6a6d50].includes(rgb)&&Math.hypot(x+520,z+2636)<28)continue;
                if(rgb===0x777a68&&Math.hypot(x+524,z+401)<6)continue;
                if(rgb===0x758858&&geometry.parameters?.thetaLength<=Math.PI*.5)continue;
                if(rgb===0x8d927f&&x< -5660&&z> -6380&&z< -6030)continue;
                old.push({x:+x.toFixed(2),z:+z.toFixed(2),lift:+lift.toFixed(2),color:color.getHexString()});
              }
            });
            const beds=__mzNeighborhoods.sites.flatMap(site=>{
              const half=site.width/2;
              return [[-half-3.42,-4.1],[half+3.25,4.9]].map(([x,z])=>site.world(x,z));
            });
            const absent=beds.filter(([x,z])=>!__mzTrees().nearPlant(x,z,.07));
            return {treeBatches,shrubBatches,shared:shared.size,missing,old,absent,beds:beds.length};
          },
          plantedView(key){
            this.go(key);this.setWeather('sunny');day.select(1);
            if(key==='swanTheatre')this.poseAt(-278,-3984,-2.34,.066);
            else if(key==='lifeDogHuadi')this.poseAt(616.2,-134.5,-2.43,.073);
            else this.cityView(key);
            this.step(4);
            const limit=key==='botanic-bonsai'?22:42;
            const geometry=this.treeRows(limit).filter(row=>row.detail===0);
            return geometry.map(({name,x,z,height})=>({name,x,z,height}));
          },
          theatreTreePit(){
            const x=-288.22,z=-3993.51,y=K(x,z);
            const ray={ray:new Er(new N(x,y+3,z),new N(0,-1,0)),near:0,far:5};
            const at=name=>{
              const hit=[];
              for(const mesh of U.getObjectsByProperty('name',name))mesh.raycast(ray,hit);
              return hit[0]?.point.y;
            };
            const tree=this.treeRows(32).find(row=>Math.hypot(row.x-x,row.z-z)<.15);
            const soil=at('合肥大剧院 · 树池泥土');
            return {clear:at('合肥大剧院 · 广场铺装')===undefined,soil:soil===undefined?null:soil-y,
              base:tree&&tree.y-y};
          },
          `:''}
          focusTree(name,close=0){
            const rows=this.treeRows(125).filter(r=>r.name===name&&r.detail===0)
              .sort((a,b)=>Math.hypot(a.x-o9,a.z-s9)-Math.hypot(b.x-o9,b.z-s9));
            for(const row of rows){
              const original=Math.atan2(o9-row.x,s9-row.z),d=close||Math.min(18,Math.max(7.8,row.height*1.42));
              for(const offset of [0,.55,-.55,1.17,-1.17,2.03,-2.03,Math.PI]){
                const a=original+offset,x=row.x+Math.sin(a)*d,z=row.z+Math.cos(a)*d;
                const base=K(x,z);
                if(__mzAtlas.waterAt(x,z)||!__mzDoorClear(x,z,0)||Math.abs(base-row.y)>3)continue;
                this.poseAt(x,z,a+Math.PI,Math.atan2(row.y+row.height*(close?.55:.47)-base-1.68,d));
                return row;
              }
            }
            return null;
          },
          overviewTrees(){f9=true;g9=false;},
        `:''}
        ${oldTownTest?`
          oldAudit(){
            const names=Object.keys({...__mzOldTown.views,...__mzOldMetro.views});
            const checks=names.map(k=>[k,__mzDoorClear(...e9[k].slice(0,2),e9[k][3]??0)]);
            const from={x:6098,z:-4415,way:'92356541'},to={x:6748,z:-9460,way:'123094835'};
            const routes=[__mzNavigation.route(from,to),__mzNavigation.route(to,from)];
            const traffic=__mzTraffic.cars.filter(c=>/老城方向|老城商圈|包公园/.test(c.name)).length;
            const cross=__mzOldTown.cross,blocks=[],badFloor=[];let last=0,maxJump=0,wet=0;
            for(let n=0;n<cross.path.length;n+=.40){
              const [x,z]=cross.path.at(n),rise=cross.at(x,z),level=Il(x,z,last);
              if(oldTownWater(x,z))wet++;
              if(!Number.isFinite(level)||rise===null||Math.abs(level-rise)>.07)badFloor.push([Math.round(n),rise,level]);
              if(__mzSiteBlocked(x,z,level,false))blocks.push(Math.round(n));
              maxJump=Math.max(maxJump,Math.abs(level-last));last=level;
            }
            const parkBridges=__mzOldTown.parkDecks.map(deck=>{
              let level=0;
              for(let n=0;n<deck.path.length;n+=.42){
                const [x,z]=deck.path.at(n);level=Il(x,z,level);
                if(!Number.isFinite(level)||__mzSiteBlocked(x,z,level,false))return false;
              }
              return true;
            });
            const roadDeck=__mzOldTown.street,roadBlocked=[];
            const prior={a9,d9,V9};a9=0;d9=true;V9=new H9.Ball(1.15);
            try{
              for(let n=0;n<roadDeck.path.length;n+=.42){
                const [x,z,yaw]=roadDeck.path.at(n),level=__mzCanMove(x,z,yaw,null);
                if(level===null){if(roadBlocked.length<8)roadBlocked.push(Math.round(n));}
                a9=roadDeck.at(x,z);
              }
            }finally{a9=prior.a9;d9=prior.d9;V9=prior.V9;}
            const shops=__mzDoors.shops.filter(s=>s.x>5820&&s.x<6690&&s.z< -9440&&s.z> -9700);
            return {checks,routes:routes.map(r=>[r?.length??0,r?.filter(p=>!cityBounds(p.x,p.z,-.05)).length??-1]),traffic,
              stops:Pge[1].stops.map(s=>s.name),shops:shops.length,
              shopEntry:shops.find(s=>s.shop.hours[0]!==s.shop.hours[1]&&s.shop.hours[0]<=630&&s.shop.hours[1]>660)?.key,
              taxi:!!e9.taxiOldTown,cross:{maxJump,blocks:blocks.slice(0,8),badFloor:badFloor.slice(0,8),wet},parkBridges,roadBlocked,
              venues:['visit-oldTownLi','visit-oldTownMingjiao'].map(k=>__mzDoors.destinations.has(k))};
          },
          oldState(){
            let people=0,boats=0;U.traverseVisible(root=>{if(root.name==='老城 · 游客')people++;if(root.name==='逍遥湖脚踏船')boats++;});
            return {x:o9,z:s9,level:a9,prompt:H('ride').textContent,inside:S9?.visit?.key??'',metro:E9?.active??false,
              place:w9,people,boats};
          },
          oldBridge(back=true){
            const cross=__mzOldTown.cross,s=back?cross.path.length-2:2,[x,z,yaw]=cross.path.at(s);
            this.poseAt(x,z,yaw+(back?Math.PI:0));a9=cross.at(x,z);this.step(3);
          },
          oldShop(key){
            const target=__mzDoors.shops.find(s=>s.key===key);
            this.poseAt(...target.arrival.slice(0,3));a9=target.level;this.step(3);return target.name;
          },
        `:''}
        ${zoo?`
          zooAudit(){
            const area=__mzZoo,rows=area.mapTrails.map((line,i)=>['road',String(i),'园路','service',0,line]);
            const paths=streetNavigation(rows);
            const record=[['zooEast',[-5053.1,-5915.0]],['zooSouth',[-5781.7,-5927.4]]];
            const wildlife=area.sites.map(s=>({id:s.id,name:s.name,count:s.animals.length,contained:area.blocked(...s.at(0,9),0,false)}));
            const sites=Object.keys(area.views).map(key=>[key,__mzDoorClear(...e9[key].slice(0,2),0)]);
            const reach=[];
            for(const [key,[x,z]] of record)for(const s of area.sites){
              const [X,Z]=s.pose,course=paths.route({x,z},{x:X,z:Z}),blocked=[];
              let distance=0;
              for(const [i,b] of (course??[]).entries()){
                if(!i)continue;
                const a=course[i-1],len=Math.hypot(b.x-a.x,b.z-a.z),pieces=Math.ceil(len/2);
                distance+=len;
                for(let j=0;j<pieces;j++){
                  const f=j/pieces,px=a.x+(b.x-a.x)*f,pz=a.z+(b.z-a.z)*f;
                  if(!__mzDoorClear(px,pz,0)&&blocked.length<5)blocked.push([Math.round(px),Math.round(pz)]);
                }
              }
              reach.push([key,s.id,Math.round(distance),blocked]);
            }
            const road=__mzNavigation.route({x:304,z:251},{x:-4949,z:-5858,way:'512320975'});
            const motorLanes=[[-4968.1,-5889.5],[-5779.4,-5871.4],[-5892.7,-5925.6]];
            const curb=motorLanes.every(([x,z])=>!__mzSiteBlocked(x,z,0,true));
            const walkOnly=record.every(([key,[x,z]])=>{
              const yaw=e9[key][2];
              return area.blocked(x+8.1*Math.sin(yaw),z+8.1*Math.cos(yaw),0,true);
            });
            return {sites,parkWays:paths.segments.length,wildlife,reach,road:road?.length??0,
              roadGaps:road?.filter(p=>!cityBounds(p.x,p.z,-.5)).length??-1,
              curb,walkOnly,taxi:Boolean(e9.taxiZoo&&__mzDoorClear(...e9.taxiZoo.slice(0,2),0))};
          },
          zooState(){
            const {zooPass,zooMarks,zooAward,cash}=__mzDispatch.state;
            const near=__mzZoo.prompt(__mzPenaltyPlayer());
            return {x:o9,z:s9,zooPass,zooMarks,zooAward,cash,prompt:H('ride').textContent,
              target:near?.site?.id,doing:near?.doing,animals:__mzZoo.sites.map(s=>[s.id,s.animals[0].root.visible,s.animals[0].root.position.toArray()]),
              visitors:__mzZoo.visitors.filter(s=>s.person.group.visible).length};
          },
          zooWaitFor(id){
            const draw=v7.render;let ready=false;
            try{v7.render=()=>{};for(let i=0;i<570;i++){
              const target=__mzZoo.prompt(__mzPenaltyPlayer());
              if(target?.site?.id===id&&target.doing){ready=true;break;}
              q9(vxt+50);
            }}finally{v7.render=draw;}this.step(1);return ready;
          },
          zooLookAway(){__mzResetView(__mzWalkYaw+Math.PI,.01);this.step(3);},
          ${minor>=57?`
          zooEntryFlow(key,phase){
            const label=key==='zooEast'?'东门':'南门',arrival=__mzZoo.views[key].pose;
            this.poseAt(...arrival,.045);
            const group=U.getObjectByName(label+' · 检票与入园');
            const update=__mzZoo.update;
            const time=(Math.floor(vxt/49000)+1)*49+phase;
            __mzZoo.update=(p,_t,...args)=>update(p,time,...args);
            try{this.step(3);}finally{__mzZoo.update=update;}
            return {open:group.userData.open,visitors:group.children
              .filter(m=>m.visible&&m.userData.activity).map(m=>[m.name,m.userData.activity,m.position.toArray()]),
              child:group.children.some(m=>m.visible&&m.name.endsWith('随家长入园'))};
          },
          zooParkingScene(key){
            const {label,pose}=__mzZoo.views[key];
            const root=U.getObjectByName(label.split(' · ').at(-1));
            let cars=0;
            root.traverseVisible(m=>{if(m.name.endsWith(' · 停放车辆')&&m.getObjectByName('wheel_fl'))cars++;});
            const surface=root.getObjectByName('露天停车区铺装');
            return {cars,asphalt:!!surface,vertices:surface?.geometry.attributes.position.count,
              clear:__mzDoorClear(...pose.slice(0,2),0),
              drivable:!__mzSiteBlocked(...pose.slice(0,2),0,true)};
          },
          `:''}
        `:''}
        ${pool?`
          poolAudit(){
            const line=__mzBus.lines.find(l=>l.tour[0]?.key==='poolBus0'),arrival=key=>__mzDoorClear(...e9[key].slice(0,2),e9[key][3]??0);
            const stops=line.tour.map(({key,name},i)=>{
              const s=line.stops[i],rear=s.alight.slice(0,2);
              return {key,name,x:s.px,z:s.pz,arrival:arrival(key),rear:__mzDoorClear(...rear,0)};
            });
            const frontages=['poolTransferShops','poolShuyuanShops','poolGoldenShops'].map(key=>__mzPool.views[key].pose);
            const shops=__mzRetail.shops.filter(p=>p.surveyedTheme!==undefined&&frontages.some(([x,z])=>Math.hypot(x-p.x,z-p.z)<7.4)).map(shop=>({id:shop.id,name:shop.theme.name,
              door:__mzDoors.shops.some(entry=>entry.shop===shop)}));
            const estate=__mzPool.estate.map(s=>[s.key,s.buildings,arrival(s.key)]);
            return {stops,shops,estate,signals:__mzRoadSigns.junctions.sites.filter(s=>s.x<-1470&&s.x>-1880&&s.z<-9050&&s.z>-9215).length};
          },
          poolState(){
            const line=__mzBus.lines.find(l=>l.tour[0]?.key==='poolBus0');
            return {x:o9,z:s9,drive:d9,metro:E9?.active??false,aboard:line.aboard,bus:line.status,
              prompt:H('ride').textContent,room:S9?.visit?.name??'',flow:U.children.filter(p=>p.name==='2002 路乘客'&&p.visible)
                .map(p=>[p.id,p.position.x,p.position.y,p.position.z]),
              people:__mzPool.estate.flatMap(s=>s.people).filter(p=>p.group.parent.visible&&p.group.visible).length,
              dogs:__mzPool.estate.filter(s=>s.parent.visible&&s.dog.root.visible).length};
          },
          poolTransitTo(target){
            const line=__mzBus.lines.find(l=>l.tour[0]?.key==='poolBus0'),start=vxt/1000,visits=[],outside=[],wet=[];
            let last=line.status.stop,total=0;
            for(let i=0;i<5300;i++){
              const before={...line.bus};line.simulate(.15,start+i*.15,true);
              const s=line.status.stop;
              if(s>=0&&s!==last)visits.push(s);
              if(s===target&&line.status.held<.15)break;
              if(!cityBounds(line.bus.x,line.bus.z,.05)&&outside.length<8)outside.push([line.bus.x,line.bus.z]);
              if(__mzBotanic.blocked(line.bus.x,line.bus.z,0,false)&&wet.length<8)wet.push([line.bus.x,line.bus.z]);
              total+=Math.hypot(line.bus.x-before.x,line.bus.z-before.z);last=s;
            }
            __mzTraffic.passTime(total/8,line.bus);
            return {status:line.status,visits,outside,wet,total};
          },
          poolFace(x,z){__mzResetView(Math.atan2(x-o9,z-s9),.01);},
          poolAtShop(name){
            const entry=__mzDoors.shops.find(p=>p.name===name&&p.shop.surveyedTheme!==undefined);
            this.poseAt(...entry.arrival.slice(0,3),.025);a9=entry.level;
            day.select(1);this.step(3);return entry.shop.id;
          },
        `:''}
        ${botanic?`
          botanicAudit(){
            const start={x:-3767,z:-7892},garden={x:-2293,z:-9808,way:'804832064'};
            const changjiang={x:-2075,z:-8460,way:'512320960'};
            const course=__mzNavigation.route(start,garden);
            const highwayLegs=[__mzNavigation.route(start,changjiang),__mzNavigation.route(changjiang,garden)];
            const ramp=__mzNavigation.route({x:-2236.8,z:-8422.4,way:'333851720'},{x:-1610,z:-8569,way:'526613145'});
            let peak=0,level=0,rampLength=0,blocked=[];
            for(const [i,b] of (ramp??[]).entries()){
              if(i===0)continue;
              const a=ramp[i-1],d=Math.hypot(b.x-a.x,b.z-a.z),steps=Math.ceil(d/2);
              rampLength+=d;
              for(let j=1;j<=steps;j++){
                const x=a.x+(b.x-a.x)*j/steps,z=a.z+(b.z-a.z)*j/steps,y=Il(x,z,level);
                if(!Number.isFinite(y)||Math.abs(y-level)>=.66)blocked.push([x,z,y,level]);
                level=y;peak=Math.max(peak,level);
              }
            }
            const places=Object.entries({...__mzBotanic.views,...__mzBotanicTransit.views});
            const shore=__mzBotanic.sites.find(site=>site.id==='shore');
            return {route:course?.length??0,roads:[...new Set(course?.map(p=>p.name)??[])],
              gaps:course?.filter(p=>!cityBounds(p.x,p.z,-.1)).length,
              viaChangjiang:highwayLegs.every(leg=>leg?.some(p=>p.name==='长江西路')&&leg.every(p=>cityBounds(p.x,p.z,-.1))),
              rampLength:Math.round(rampLength),peak,blocked:blocked.slice(0,10),
              places:places.map(([k])=>[k,__mzDoorClear(...e9[k].slice(0,2),e9[k][3]??0)]),
              expressCars:__mzTraffic.cars.filter(c=>c.name.startsWith('长江西路高架')).length,
              gardenWet:__mzBotanic.blocked(-3500,-10700,0,false),
              shoreInView:[22,42,100].every(run=>__mzBotanic.blocked(
                shore.x+Math.sin(shore.yaw)*run,shore.z+Math.cos(shore.yaw)*run,0,false)),
              gardens:__mzBotanic.sites.map(s=>s.plant),
              lines:Pge[2].stops.map(p=>p.name),notes:__mzBotanic.progress()};
          },
          botanicDrive(){
            if(!d9){d9=true;V9=new H9.Ball(1.15);F9.position.set(o9,K(o9,s9)+.1,s9);F9.rotation.y=c9;}
            this.step(2);
          },
          botanicDetails(){return {level:a9,action:H('ride').textContent,
            notes:__mzBotanic.progress(),activeMetro:!!E9?.active,visitors:U.getObjectByName('合肥植物园 · 步道与水面').children.filter(o=>o.isGroup&&o.visible).length,
            stalls:__mzMarkets.rows.filter(p=>Math.hypot(o9-p.x,s9-p.z)<32).length};},
        `:''}
        ${dashu?`
          dashuAudit(){
            const {main,views}=__mzDashu,blocked=[];
            for(let s=1;s<main.length;s+=1.8){
              const [x,z,yaw]=main.at(s);
              if(__mzCanMove(x,z,yaw,null)===null)blocked.push([Math.round(s),x,z]);
            }
            const roads=__mzNavigation.route({x:-1800,z:-2988},{x:-3767,z:-7892});
            return {length:main.length,blocked,climb:K(...main.at(main.length))-K(...main.at(0)),
              views:Object.keys(views).map(k=>({key:k,clear:__mzDoorClear(...e9[k].slice(0,2),0)})),
              roadNames:[...new Set(roads?.map(p=>p.name)??[])],
              roadGaps:roads?.filter(p=>!cityBounds(p.x,p.z,-.05)).length,
              drivers:__mzTraffic.cars.filter(a=>a.name.startsWith('科学大道')||a.name.startsWith('玉兰大道')).length,
              signals:__mzRoadSigns.junctions.sites.filter(s=>dashuBounds(s.x,s.z)).length};
          },
          dashuPoint(s){
            const [x,z,yaw]=__mzDashu.main.at(s);
            this.poseAt(x,z,yaw,.01);
          },
          dashuCheckpoint(i){
            const {at:[x,z,yaw]}=__mzDashu.checkpoints[i];
            this.poseAt(x,z,yaw);
            this.step(2);
          },
          dashuPeople(){
            let walkers=0;
            U.traverseVisible(o=>{if(o.name==='大蜀山 · 游客')walkers++;});
            return walkers;
          },
          ${minor>=57?`
          dashuTransferAudit(){
            const line=__mzBus.lines.find(l=>l.tour[0]?.key==='dashuBus0');
            if(!line)return null;
            const current=line.driverRoute(0,2);
            const groups=['C 口至半边街 · 人行铺装','东线徒步图','半边街游客服务'].map(name=>!!U.getObjectByName(name));
            const sidewalks=[];
            U.traverse(mesh=>{
              if(mesh.name!=='C 口至半边街 · 人行铺装')return;
              const a=mesh.geometry.attributes.position,points=[];
              for(let i=0;i<a.count;i+=2)points.push([(a.getX(i)+a.getX(i+1))*.5,(a.getZ(i)+a.getZ(i+1))*.5]);
              sidewalks.push(points);
            });
            const route=sidewalks.flat(),blocked=[];
            for(let i=1;i<route.length;i++){
              const [x,z]=route[i-1],[X,Z]=route[i],n=Math.max(1,Math.ceil(Math.hypot(X-x,Z-z)));
              for(let j=0;j<=n;j++){
                const px=x+(X-x)*j/n,pz=z+(Z-z)*j/n;
                if(!__mzDoorClear(px,pz,0))blocked.push([Math.round(px),Math.round(pz)]);
              }
            }
            return {groups,roadGaps:current.filter(p=>!cityBounds(p.x,p.z,-.05)).length,
              distance:Math.round(line.stops.at(-1).d),pathNodes:route.length,blocked:blocked.slice(0,10),
              stops:line.stops.map((s,i)=>({name:s.name,boarding:__mzDoorClear(...line.tour[i].spawn.slice(0,2),0),
                alight:__mzDoorClear(...s.alight.slice(0,2),0),rear:s.alight.slice(0,2)}))};
          },
          dashuRide(){
            const line=__mzBus.lines.find(l=>l.tour[0]?.key==='dashuBus0');
            const bus=U.getObjectByName(line.name+'巴士'),finishes=new Set();
            let wheel=false;
            bus.traverse(m=>{
              if(m.geometry?.type==='TorusGeometry')wheel=true;
              if(m.material?.userData?.finish)finishes.add(m.material.userData.finish);
            });
            return {status:line.status,aboard:line.aboard,pos:[o9,s9],
              wheel,finishes:[...finishes],
              passengers:U.children.filter(o=>o.name===line.name+'乘客'&&o.visible).length};
          },
          dashuBusTo(target,minHeld=0){
            const line=__mzBus.lines.find(l=>l.tour[0]?.key==='dashuBus0');
            let outside=0,travel=0,steps=0;
            for(;steps<12500&&(line.status.stop!==target||line.status.held<minHeld);steps++){
              const b={...line.bus};
              line.simulate(.13,vxt/1000+steps*.13,true);
              const {x,z}=line.bus;
              travel+=Math.hypot(x-b.x,z-b.z);
              if(!cityBounds(x,z,-.05))outside++;
            }
            __mzTraffic.passTime(steps*.13,line.bus);
            return {outside,travel,stop:line.status.stop,steps};
          },
          dashuFrontageView(name){
            const group=U.getObjectByName(name);
            const sign=group.children.find(mesh=>mesh.material?.map);
            const x=sign.position.x,z=sign.position.z,yaw=sign.rotation.y,sn=Math.sin(yaw),cs=Math.cos(yaw);
            this.poseAt(x+sn*4.55+cs*1.06,z+cs*4.55-sn*1.06,yaw+Math.PI-.15,.065);this.step(3);
            return group.children.filter(m=>m.isGroup&&m.visible&&m.name.includes('游客')).length;
          },
          `:''}
        `:''}
        ${roadside?`
          roadsideAudit(){
            const options=[...H('place').querySelector('optgroup[label="街头救援"]').children].map(o=>o.value);
            const sites=__mzRoadside.sites.map(s=>{
              const leg=roadsideLeg(s,'enter','support');
              const edge=leg.at(leg.goal),start=leg.at(leg.run),leave=roadsideLeg(s,'exit','car');
              const clean=p=>cityBounds(p.x,p.z)&&__mzDoorClear(p.x,p.z,0)&&!__mzAtlas.waterAt(p.x,p.z);
              return {id:s.id,kind:s.kind,way:s.way,clear:[s.owner,s.work,s.tools,s.playerBay,s.arrival].every(clean),
                approach:Math.round(taxiDistance(start,edge)),merge:Math.round(taxiDistance(leave.pose,leave.at(leave.goal))),
                endGap:taxiDistance(edge,s.truck)};
            });
            return {sites,options};
          },
          roadsideWallet(cash){
            const raw=JSON.stringify({cash,rides:1,taxiRides:2,marketStamps:65,job:{mode:'fare',index:1,step:'pickup',premium:false}});
            localStorage.setItem(roadsideWallet,raw);window.dispatchEvent(new StorageEvent('storage',{key:roadsideWallet,newValue:raw}));
          },
          roadsideState(){
            const e=__mzRoadside.event,s=e?.site,rig=P9.userData.mzRig;
            return {site:s?.id,kind:s?.kind,phase:e?.phase,person:{x:o9,z:s9},van:e?.van?.pose,run:e?.van?.run,
              car:e?.car?.pose,pause:e?.van?.paused,age:e?.age,guide:__mzRoadside.guide(__mzDispatchPlayer())?.detail,
              prompt:H('ride').textContent,box:!!rig?.forearmL.getObjectByName(s?.fault.kit??'')?.visible,
              props:!!U.getObjectByName('反光警示牌'),wallet:__mzDispatch.state,raw:JSON.parse(localStorage.getItem(roadsideWallet)||'null'),
              weather:__mzGame.weather};
          },
          roadsideAdvance(frames,phase){
            const draw=v7.render,trace=[],start=__mzRoadside.event?.van?.run;
            try{v7.render=()=>{};for(let i=0;i<frames&&__mzRoadside.event?.phase===phase;i++){
              q9(vxt+50);const e=__mzRoadside.event;if(i%20===0)trace.push([e?.car?.run,e?.van?.run,e?.van?.paused]);
            }}finally{v7.render=draw;}
            this.step();return {...this.roadsideState(),trace,start};
          },
          roadsideOtherApproaches(){
            const draw=v7.render,results=[];
            try{
              v7.render=()=>{};
              for(const site of __mzRoadside.sites.filter(s=>s.id!=='runyuan')){
                H('place').value='roadside-'+site.id;H('go').click();
                this.poseAt(site.owner.x,site.owner.z,site.heading+.8);
                q9(vxt+50);gxt();
                let i=0;
                while(i++<1500&&__mzRoadside.event?.phase==='called')q9(vxt+50);
                const e=__mzRoadside.event;
                const hood=U.getObjectByName('故障轿车 · 引擎盖');
                const steam=U.getObjectByName('引擎舱热气');
                results.push({id:site.id,kind:site.kind,phase:e?.phase,paused:e?.van?.paused,
                  run:e?.van?.run,gap:e?.van&&taxiDistance(e.van.pose,site.truck),hot:hood?.visible,steam:steam?.visible});
              }
            }finally{v7.render=draw;}
            return results;
          },
          roadsideAim(key){
            const s=__mzRoadside.event.site,p=s[key],d=Math.hypot(p.x-o9,p.z-s9),a=Math.atan2(p.x-o9,p.z-s9);
            this.poseAt(o9,s9,a,-.045);return d;
          },
          roadsideLook(key,along,away,toward){
            const s=__mzRoadside.sites.find(site=>site.id===key),p=s.point(along,s.sideOffset+away),q=s.point(toward,s.sideOffset+.65);
            this.poseAt(p.x,p.z,Math.atan2(q.x-p.x,q.z-p.z),-.045);this.step(3);
          },
        `:''}
        ${taxi?`
          taxiCoverage(){
            const {roadDetails,bridges}=__mzTaxiMap;
            const net=taxiNetwork(__mzNavigation,roadDetails,bridges,Sl,cityBounds,(x,z)=>__mzDoorClear(x,z,0));
            const menu=[...H('place').querySelector("optgroup[label='出租车候车点']").children].map(o=>o.value);
            const failures=[],legs=[];
            for(const src of net.sites)for(const dest of net.sites)if(src!==dest){
              const r=net.route(src,dest);if(!r)failures.push([src.key,dest.key]);else legs.push(r.length);
            }
            const ops=['taxiMingzhu','taxiSouth'].map(key=>net.sites.find(s=>s.key===key));
            const travel=ops.every(Boolean)&&net.route(...ops);
            return {menu,links:legs.length,failures,rail:Math.round(travel?.length??0),
              approach:net.sites.every(site=>!!net.approach(site))};
          },
          taxiWallet(cash,rides){
            const raw=JSON.stringify({...__mzDispatch.state,cash,taxiRides:rides});
            localStorage.setItem(taxiWallet,raw);window.dispatchEvent(new StorageEvent('storage',{key:taxiWallet,newValue:raw}));
          },
          taxiRun(){
            const trip=__mzTaxi.trip;
            const driver=U.getObjectByName('出租车司机');
            return {stage:trip?.stage??'',speed:trip?.speed??0,run:trip?.run??0,goal:trip?.goal??0,
              heading:trip?.pose?.heading,x:trip?.pose?.x,z:trip?.pose?.z,pausing:trip?.paused??'',price:trip?.price??null,
              from:trip?.from.key,to:trip?.to.key,early:Boolean(trip?.early||trip?.seek),
              wallet:__mzDispatch.state.cash,trips:__mzDispatch.state.taxiRides,
              saved:JSON.parse(localStorage.getItem(taxiWallet)||'null'),point:[o9,s9],
              arrived:w9,ride:H('ride').textContent,mode:H('mode').textContent,view:__mzFirstPerson,
              driver:Boolean(driver?.parent?.visible),camera:_7.position.toArray()};
          },
          taxiAdvance(max,stage,until=Infinity,paint=true){
            const draw=v7.render,report={traffic:0,lights:0,moved:0};
            v7.render=()=>{};
            try{
              for(let i=0;i<max;i++){
                const t=__mzTaxi.trip;
                if(!t||t.stage!==stage||t.run>=until)break;
                const run=t.run;q9(vxt+50);
                if(t.paused==='等待红灯')report.lights++;
                if(t.paused==='等待车流')report.traffic++;
                report.moved+=Math.max(0,t.run-run);
              }
            }finally{v7.render=draw;}
            if(paint)this.step();return {...this.taxiRun(),report};
          },
        `:''}
        ${south||finishTest&&minor>=48?`
          southAudit(){
            const options=[...H('place').querySelector("optgroup[label='合肥南站与望湖片区']").children].map(item=>item.value);
            const ports=swanMetroStops.slice(3).map(stop=>{const p=e9[stop.surface];
              return [stop.name,Boolean(p&&__mzDoorClear(p[0],p[1],0))];});
            const routes=[[2282,-1763,5600,-2581],[5600,-2581,7089,-1139]].map(([x,z,X,Z])=>{
              const route=__mzNavigation.route({x,z},{x:X,z:Z});
              return {length:route?.length??0,names:[...new Set(route?.map(node=>node.name)??[])],
                gaps:(route??[]).filter(node=>!cityBounds(node.x,node.z)).length};
            });
            const cars=__mzTraffic.cars.filter(car=>car.name.startsWith('合肥南站')).length;
            return {options,ports,routes,cars,facade:!!U.getObjectByName('国铁站房 · OSM 屋盖轮廓'),
              platform:!!U.getObjectByName('合肥南站 · 沪蓉线与站场股道')};
          },
          southState(){
            const room=S9?.visit?.kind==='rail'&&C9?S9:null,door=__mzStreetTarget()?.door;
            const party=[];U.getObjectByName('合肥南站与龙川路').traverse(q=>{
              if(q.visible&&q.name==='拖行李的旅客')party.push(q.position.toArray());
            });
            return {inside:room?.visit.key??'',position:room?.position,outside:[o9,s9],metro:Boolean(E9?.active),
              key:w9,eastArrivalGap:Math.hypot(o9-e9.swanEastMetro[0],s9-e9.swanEastMetro[1]),
              state:room?.status,ride:H('ride').textContent,mode:H('mode').textContent,party,door:door?.key};
          },
          southPose(x,z,yaw,drive=false){
            this.poseAt(x,z,yaw,0);d9=drive;V9=new H9.Ball(drive?1.15:.42);
            if(drive){F9.position.set(x,K(x,z)+.10,z);F9.rotation.set(0,yaw,0);}this.step(2);
          },
          southLook(pitch){
            const [x,z,yaw]=e9[w9];this.poseAt(x,z,yaw,pitch);H('arrival-hint').hidden=true;this.step(2);
          },
          southRoom(x,z,yaw,y=0,pitch=0){S9.positionAt(x,z,yaw,pitch,y);this.step(2);},
          southShift(phase){const next=Math.ceil(vxt/108000)*108+108+phase-10;
            q9(next*1000);return S9?.status;},
          railRideState(){
            const ride=S9?.status?.ride,eye=S9?.railEye,position=S9?.position;
            return {ride,eye,position,mode:H('mode').textContent,ridePrompt:H('ride').textContent};
          },
          railAdvance(until,maxFrames=400){
            const render=v7.render;
            try{
              v7.render=()=>{};
              for(let i=0;i<maxFrames&&(S9?.status?.ride?.time??Infinity)<until;i++)q9(vxt+50);
            }finally{v7.render=render;}
            return this.railRideState();
          },
          railWindow(){
            const render=v7.render,passes=[];
            try{
              v7.render=function(scene,camera){
                const shot={world:scene===U,position:camera.position.toArray()};
                if(scene===U)shot.skyInRange=w7.visible&&w7.geometry.parameters.radius<camera.far;
                if(scene!==U){
                  shot.windows=0;shot.people=0;shot.finishes={};
                  scene.traverseVisible(object=>{
                    if(object.name==='动车 · 夹胶车窗')shot.windows++;
                    if(object.name.endsWith('旅客'))shot.people++;
                    const material=object.material,kind=material?.userData?.finish;
                    if(kind)shot.finishes[kind]=Boolean(material.map.userData.decoded&&material.bumpMap.userData.decoded);
                  });
                }
                passes.push(shot);
                return render.call(this,scene,camera);
              };
              this.step(1);
            }finally{v7.render=render;}
            return passes;
          },
          railLook(dx,dy){S9.orbit(dx,dy);},
          southPlatformPeople(phase){
            const render=v7.render,result={off:[],on:[],train:false};
            try{v7.render=room=>{
              room.traverse(o=>{
                if(!o.visible)return;
                if(o.name==='合肥南站 · 高速列车')result.train=true;
                if(o.name==='高铁下车旅客')result.off.push(o.position.z);
                if(o.name==='高铁上车旅客')result.on.push(o.position.z);
              });
            };this.southShift(phase);}finally{v7.render=render;}
            return result;
          },
          ${arrivalsTest?`
            southQuiet(count){
              const draw=v7.render;v7.render=()=>{};
              try{this.step(count);}finally{v7.render=draw;}
            },
            southLocal(x,z,yaw,y,pitch=0){S9.positionAt(x,z,yaw,pitch,y);},
            southFace(yaw,pitch=0){const [x,z,,y]=S9.position;S9.positionAt(x,z,yaw,pitch,y);},
            southDestinations(){
              return Object.fromEntries(['southNorthSquare','southSouthSquare','southRideHub'].map(key=>{
                const pose=e9[key];return [key,{pose,clear:__mzDoorClear(pose[0],pose[1],0)}];
              }));
            },
            southPassengers(phase){
              const draw=v7.render,out={rail:[],local:[],gates:[],finishes:[]};
              try{
                v7.render=scene=>scene.traverseVisible(node=>{
                  if(node.name==='高铁下车旅客')out.rail.push({pos:node.position.toArray(),activity:node.userData.activity});
                  if(node.name.startsWith('到达厅 · ')||node.name==='B1 到达与换乘旅客')out.local.push(node.name);
                  if(node.name.startsWith('到达闸机状态'))out.gates.push(node.userData.open);
                  const finish=node.material?.userData?.finish;
                  if(finish&&!out.finishes.includes(finish))out.finishes.push(finish);
                });
                this.southShift(phase);
              }finally{v7.render=draw;}
              return out;
            },
          `:''}
        `:''}
        ${leijie?`
          leijieAudit(){
            const spots=Object.entries(__mzLeijie.views);
            const {roadDetails,bridges}=__mzTaxiMap;
            const net=taxiNetwork(__mzNavigation,roadDetails,bridges,Sl,cityBounds,(x,z)=>__mzDoorClear(x,z,0));
            const south=net.sites.find(s=>s.key==='taxiSouth'),leijie=net.sites.find(s=>s.key==='taxiLeijie');
            const to=leijie&&net.route(south,leijie),from=leijie&&net.route(leijie,south);
            const town=U.getObjectByName('罍街与望湖 · OpenStreetMap');
            const mapGroup=H('place').querySelector('optgroup[label="罍街夜市与绿廊"]');
            return {keys:[...mapGroup.children].filter(o=>Object.hasOwn(__mzLeijie.views,o.value)).length,blocked:spots.filter(([,s])=>!__mzDoorClear(...s.pose.slice(0,2),0)).map(([k])=>k),
              markers:['龙耳罍 · 青铜地标','罍街大观 · OSM 建筑轮廓','绿廊 · 邻里球场','罍街 · OSM 步行通道'].map(n=>!!town.getObjectByName(n)),
              cars:__mzTraffic.cars.filter(c=>c.name.includes('罍街')).length,lighting:__mzLeijie.lightSites.length,
              signals:__mzRoadSigns.junctions.sites.some(s=>s.arms.some(a=>Math.hypot(a.x-6185,a.z+4400)<35)),
              routes:[to,from].map(leg=>({length:Math.round(leg?.length??0),names:[...new Set(leg?.points.map(n=>n.name)??[])]}))};
          },
          leijieState(){
            const town=U.getObjectByName('罍街与望湖 · OpenStreetMap'),lights=town.getObjectByName('巷道串灯笼');
            const street=__mzStreetTarget(),row=street?.stall;
            const dining=[];
            town.traverseVisible(o=>{
              if(o.name.startsWith('罍宝广场 · 用餐客')){
                const plate=town.getObjectByName(o.name.replace('用餐客','餐盘'));
                dining.push([o.userData.activity,plate.visible,o.position.toArray()]);
              }
            });
            return {pos:[o9,s9],overview:f9,visible:town.visible,riding:__mzBike.riding,seated:!!__mzBench,street:street?.prompt??'',reading:street?.reading?.title,
              dining,
              people:town.children.filter(p=>p.name==='罍街 · 游人'&&p.visible).map(p=>p.position.toArray()),
              dark:lights.material.emissiveIntensity,kind:row?.kind,minutes:Math.floor(day.minute),
              wallet:row?this.tradeState(row.id).wallet:__mzDispatch.state,saved:JSON.parse(localStorage.getItem(walletKey)||'null')};
          },
          leijieDrive(){
            this.poseAt(5436.2,-3476,3.149,0);d9=true;V9=new H9.Ball(1.15);
            F9.position.set(o9,K(o9,s9)+.10,s9);F9.rotation.set(0,c9,0);this.step(1);
          },
        `:''}
        ${commerce||leijie||foodTest||finishTest||visits?`
          tradeClock(minute){const marks=[360,630,1050,1350,1800],m=minute<360?minute+1440:minute;
            const stage=marks.findIndex((mark,i)=>m>=mark&&m<marks[i+1]);
            if(__mzGame.weather==='rain')testWorld.setWeather('sunny');
            day.select(stage);day.offset+=150*(m-marks[stage])/(marks[stage+1]-marks[stage]);
            __mzGame.setDaySky(day.sky);__mzClockLabels();},
          tradeSummary(){
            const shops=__mzRetail.shops,stalls=__mzMarkets.rows;
            return {shops:shops.length,stalls:stalls.length,
              hours:shops.map(s=>s.hours.every(Number.isFinite)).every(Boolean),
              times:[390,780,1140,1390].map(t=>[shops.filter(s=>trading(servicePhase(s.hours,t))).length,
                stalls.filter(s=>trading(servicePhase(s.hours,t))).length]),
              breakfast:marketGoods[0].hours,late:marketGoods[6].hours,
              book:__mzDoors.examples.find(e=>e.shop.theme.category==='books'&&!e.shop.legacy)?.key,
              nightMarket:Boolean(e9.marketCart93)};
          },
          tradeWallet(cash){const raw=JSON.stringify({cash,rides:2,courierOrders:1});localStorage.setItem(walletKey,raw);
            window.dispatchEvent(new StorageEvent('storage',{key:walletKey,newValue:raw}));},
          mealQA(){
            return {dining:S9?.dining,inside:S9?.visit?.key,pos:S9?.position,prompt:S9?.prompt,
              cash:__mzDispatch.state.cash,orders:__mzDispatch.state.foodOrders,receipts:__mzDispatch.state.foodReceipts,
              bag:!!P9.getObjectByName('玩家带走的摊位纸袋')?.visible,
              places:__mzDoors.examples.filter(e=>[0,1,2,12].includes(e.shop.themeId)).map(e=>['visit-'+e.key,e.name,e.shop.themeId])};
          },
          cafePose(x,z,yaw){S9.positionAt(x,z,yaw);this.step(2);},
          restoreWallet(){const raw=localStorage.getItem(walletKey);
            window.dispatchEvent(new StorageEvent('storage',{key:walletKey,newValue:raw}));},
          tradeState(id){
            const p=__mzMarkets.rows[id],cart=p&&U.children.find(c=>c.name===marketGoods[p.kind].vendor&&Math.hypot(c.position.x-p.x,c.position.z-p.z)<.05);
            const target=__mzStreetTarget(),shop=target?.door?.shop??S9?.visit?.shop;
            return {clock:clockText(day.minute),phase:p?servicePhase(p.hours,day.minute):shop?.service,
              hood:cart?.getObjectByName('摊车罩布')?.visible,bulb:cart?.getObjectByName('摊位暖灯')?.visible,
              prices:cart?.getObjectByName('摊头价牌')?.visible,
              shutter:shop?.shutter,inside:S9?.visit?.key??'',activeShop:shop?.id,action:H('ride').textContent,
              patrons:shop?.visits?.filter(v=>v.value.visible).length,emitting:__mzStreetLighting.emitters.includes('stall'),
              wallet:{cash:__mzDispatch.state.cash,stamps:__mzDispatch.state.marketStamps,rides:__mzDispatch.state.rides,
                orders:__mzDispatch.state.courierOrders},saved:JSON.parse(localStorage.getItem(walletKey)||'null'),
              bag:!!P9.getObjectByName('玩家带走的摊位纸袋')?.visible};
          },
          tradeLook(key,pitch=-.03){
            const [x,z,yaw,level=0]=e9[key];this.poseAt(x,z,yaw,pitch);a9=level;this.step(3);
          },
          tradeTraffic(){
            const car=__mzTraffic.cars.find(c=>c.pose.z< -3050&&Math.abs(c.pose.x)<770);
            if(!car)return null;
            const {x,z,heading}=car.pose;
            this.poseAt(x+Math.cos(heading)*4.9,z-Math.sin(heading)*4.9,heading);
            this.tradeClock(730);this.step(2);
            const before=__mzTraffic.cars.filter(c=>c.active).length,was=car.active;
            this.tradeClock(1410);this.step(2);
            return {before,after:__mzTraffic.cars.filter(c=>c.active).length,nearBefore:was,nearAfter:car.active,
              gap:Math.hypot(car.pose.x-o9,car.pose.z-s9),visible:__mzTraffic.visible.includes(car)};
          },
        `:''}
        ${waters?`
          waterInventory(){
            const bodies=__mzLakeReflections.waters.map(s=>({name:s.water.name,holes:s.holes.length,level:s.level,
              samples:s.uniforms.shoreField.value.image.width*s.uniforms.shoreField.value.image.height}));
            const [x,,w]=__mzSwan.reflections.water.surfaces[0].bounds;
            return {bodies,span:w-x,seats:__mzSwan.benches,water:[__mzSwan.water(30,-3660),__mzSwan.water(-54,-4010.6)]};
          },
          waterView(key,pitch=-.055){
            const [x,z,yaw]=e9[key];
            this.poseAt(x,z,yaw,pitch);this.step(1,.29);
          },
          waterTurn(angle){
            __mzResetView(c9+angle,Q);this.step(1,.27);
            return this.waterNight();
          },
          waterNight(){
            const s=__mzLakeReflections.active,visible=__mzSwan.reflections.mirrorObjects;
            return {name:s?.water.name,level:s?.level,weight:s?.uniforms.mirrorWeight.value,rain:s?.uniforms.rain.value,
              mirror:__mzLakeReflections.views,dark:__mzU.dark.value,yaw:c9,
              facade:visible.find(o=>o.name.endsWith('幕墙内层玻璃'))?.material.emissiveIntensity??
                visible.find(o=>/篆书幕墙/.test(o.name)).material[0].emissiveIntensity,
              shell:visible.find(o=>/珍珠白拱壳/.test(o.name)).material.emissiveIntensity,
              bench:__mzBench,room:S9?.visit?.key??''};
          },
          waterMeasure(){
            const body=__mzLakeReflections.active;
            if(!body)return {error:'no reflecting water'};
            const gl=v7.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
            const a=new Uint8Array(w*h*4),b=new Uint8Array(a.length),mix=body.uniforms.mirrorWeight,value=mix.value;
            const read=array=>{v7.render(U,_7);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,array);};
            try{read(a);mix.value=0;read(b);}finally{mix.value=value;v7.render(U,_7);}
            let changed=0,mean=0,bright=0,dark=0;
            for(let i=0;i<a.length;i+=32){
              const live=a[i]*.2126+a[i+1]*.7152+a[i+2]*.0722,flat=b[i]*.2126+b[i+1]*.7152+b[i+2]*.0722;
              const gain=live-flat;
              changed+=Math.abs(gain)>4?1:0;
              bright+=gain>4?1:0;dark+=gain< -4?1:0;mean+=Math.abs(gain);
            }
            const samples=Math.ceil(a.length/32);
            return {changed:changed/samples,bright:bright/samples,dark:dark/samples,mean:mean/samples};
          },
          mirrorCoverage(key){
            const draw=v7.render,targets=[];
            v7.render=function(scene,camera){
              const target=this.getRenderTarget();
              if(scene!==U&&target)targets.push(target);
              return draw.call(this,scene,camera);
            };
            try{
              this.go(key);this.cityView(key);
              this.step(4,.13);
            }finally{v7.render=draw;}
            const active=__mzLakeReflections.active;
            const target=targets.find(item=>item.texture===active?.uniforms.mirrorMap.value);
            if(!target)return {key,active:active?.water.name,coverage:0};
            const pixels=new Uint8Array(target.width*target.height*4);
            v7.readRenderTargetPixels(target,0,0,target.width,target.height,pixels);
            let drawn=0;
            for(let i=3;i<pixels.length;i+=4)if(pixels[i]>=249)drawn++;
            return {key,active:active.water.name,coverage:drawn/(pixels.length/4),
              level:active.level,passes:targets.length};
          },
          emptyReservoirMirror(){
            this.go('botanic-bonsai');this.cityView('botanic-bonsai');this.step(4,.12);
            const body=__mzLakeReflections.active;
            const uniforms=body.uniforms,mirror=uniforms.mirrorMap,weight=uniforms.mirrorWeight;
            const original=mirror.value,ratio=weight.value;
            const empty=document.createElement('canvas');empty.width=empty.height=2;
            const texture=new __mzTHREE.CanvasTexture(empty);
            const gl=v7.getContext(),width=gl.drawingBufferWidth,height=gl.drawingBufferHeight;
            function sample(){
              v7.render(U,_7);
              const pixels=new Uint8Array(width*height*4);
              gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
              return pixels;
            }
            let real,flat,fallback;
            try{
              real=sample();weight.value=0;flat=sample();
              weight.value=ratio;mirror.value=texture;fallback=sample();
            }finally{mirror.value=original;weight.value=ratio;texture.dispose();v7.render(U,_7);}
            let mirrored=0,replaced=0;
            for(let i=0;i<flat.length;i+=28){
              const luma=(a)=>.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];
              mirrored+=Number(Math.abs(luma(real)-luma(flat))>4);
              replaced+=Number(Math.abs(luma(fallback)-luma(flat))>1);
            }
            const field=uniforms.shoreField.value.image;
            return {key:body.water.name,mirrored,replaced,field:field.width*field.height,cropped:uniforms.shoreCrop?.value??0,
              step:Math.max(1/(field.width*uniforms.shoreWindow.value[2]),1/(field.height*uniforms.shoreWindow.value[3]))};
          },
          shoreReeds(){
            const mesh=U.getObjectByName('水岸 · 芦苇浅滩');
            return {visible:mesh.visible,count:mesh.count,
              sway:v7.info.programs.some(program=>program.getUniforms().map.rushRain&&program.getUniforms().map.rushTime)};
          },
          waterBench(){
            const b=__mzSwan.benches.find(p=>p.key==='swanNorth')??__mzSwan.benches[0];
            const x=b.x+Math.sin(b.yaw)*.64,z=b.z+Math.cos(b.yaw)*.64;
            this.poseAt(x,z,b.yaw+Math.PI,0);this.step(1,.28);
            return {pose:b,clear:__mzDoorClear(x,z,0),prompt:__mzStreetTarget()?.prompt};
          },
          bayView(){
            const [x,z,yaw]=e9.luogangBegonia;
            return {clear:__mzDoorClear(x,z,0),waterHeading:Math.abs(yaw-2.05)<.35,
              lookout:U.getObjectByName('海棠湾 · 临水观景台与湿地')?.visible,
              treesClear:__mzLuogang.reflections.trees.every(p=>Math.hypot(p.x-x,p.z-z)>=9.2)};
          },
        `:''}
        ${viaduct?`
          viaductDetails(){
            const panels=U.getObjectByName('高架桥 · 桥墩编号和反光警示'),materials={};
            U.traverse(mesh=>{
              const finish=mesh.material?.name?.match(/^桥梁 · (.*)$/)?.[1];
              if(finish)materials[finish]=(materials[finish]??0)+(mesh.count??1);
            });
            return {panels:panels?.userData?.pierCount??0,routes:panels?.userData?.routes??{},materials,
              index:panels?.children[0]?.material.map?.image.width??0,
              shared:panels?new Set(panels.children.map(m=>m.material.map)).size:0};
          },
          viaductLook(west,view){
            const target=west?[-3778,-8124]:[0,682];
            let axis,start;
            if(west){
              const {segments,nodes}=__mzNavigation;
              const road=segments.find(r=>r.way==='192093908'&&r.len>450);
              const A=nodes[road.a],B=nodes[road.b];axis={x:(B.x-A.x)/road.len,z:(B.z-A.z)/road.len};
              const q=(target[0]-A.x)*axis.x+(target[1]-A.z)*axis.z;
              start=[A.x+q*axis.x,A.z+q*axis.z];
            }else{
              const fixtures=__mzStreetLighting.sites.filter(s=>s.kind==='underpass'&&Math.abs(s.x)<250&&
                deckAt(s.x,s.z,s.floor)?.a.main!==false);
              const lamp=fixtures.reduce((a,b)=>Math.abs(a.z-target[1])<Math.abs(b.z-target[1])?a:b);
              const {a,q}=deckAt(lamp.x,lamp.z);
              axis={x:a.dx,z:a.dz};start=[a.x+q*a.dx,a.z+q*a.dz];
            }
            const [X,Z]=start;
            const here=(side,forward)=>[X+axis.z*side+axis.x*forward,Z-axis.x*side+axis.z*forward];
            const top=view==='deck';
            let [x,z]=here(2.85,top?0:-9),yaw=Math.atan2(axis.x,axis.z),pitch=top?-.099:.037;
            if(view==='pier'){
              const span=G.filter(([px,pz,w,d,h])=>w===.675&&d===.675&&h>2.65&&Math.hypot(px-X,pz-Z)<85)
                .sort((a,b)=>Math.hypot(a[0]-X,a[1]-Z)-Math.hypot(b[0]-X,b[1]-Z))[0];
              if(span){
                [x,z]=[span[0]+axis.z*2.45-axis.x*6,span[1]-axis.x*2.45-axis.z*6];
                yaw=Math.atan2(span[0]-x,span[1]-z);pitch=.17;
              }
            }
            this.poseAt(x,z,yaw,pitch);
            // The original physics floor remains the source of the driveable height.
            const levels=Array.from({length:25},(_,i)=>Il(x,z,2+i*.75)).filter(level=>level>2);
            const registered=deckAt(x,z),native=levels.sort((a,b)=>Math.abs(a-(west?8.5:5))-Math.abs(b-(west?8.5:5)))[0]??0;
            if(top)a9=native;
            this.step(4);
            const floor=Il(x,z,a9),Y=K(x,z),hits=[],ray=new Er(new N(x,Y+floor+.7,z),new N(0,-1,0));
            U.traverseVisible(o=>{if(o.material?.name==='桥梁 · 沥青铺装')o.raycast({ray,near:0,far:1.5,camera:_7},hits);});
            return {x,z,floor,native,height:registered?.height-Y,asphalt:hits.some(hit=>Math.abs(hit.point.y-Y-floor)<.12),
              clear:__mzDoorClear(x,z,floor),shelter:__mzRoofSound,lamps:__mzStreetLighting.emitters.slice(),calls:v7.info.render.calls};
          },
        `:''}
        ${lighting||viaduct?`
          lightingAudit(markers){
            const {sites}=__mzStreetLighting,byKind={},coverage={};
            for(const s of sites)byKind[s.kind]=(byKind[s.kind]??0)+1;
            for(const key of markers){
              const [x,z]=e9[key];
              coverage[key]=sites.filter(s=>(s.x-x)**2+(s.z-z)**2<95**2).length;
            }
            const wetSites=sites.filter(s=>s.base&&s.kind!=='deck'&&__mzAtlas.waterAt(s.base.x,s.base.z));
            return {total:sites.length,byKind,coverage,wetSites:wetSites.length};
          },
          lightLook(x,z,yaw,pitch=-.13,drive=false){
            this.poseAt(x,z,yaw,pitch);
            if(drive){d9=true;V9=new H9.Ball(1.15);F9.position.set(x,K(x,z)+.10,z);F9.rotation.set(0,yaw,0);}
            this.step(3);
          },
          lightRoad(drive){
            const site=__mzRoadSigns.junctions.sites[1],arm=site.arms[0],[x,z]=arm.at(0,19);
            this.lightLook(x,z,arm.yaw+Math.PI,-.13,drive);
          },
          lightPlace(key,pitch){
            const [x,z,yaw]=e9[key];
            this.lightLook(x,z,yaw,pitch);
          },
          lightBridge(top){
            const sites=__mzStreetLighting.sites.filter(site=>site.kind==='underpass'&&site.floor-site.y<1.1);
            const fixture=sites.reduce((a,b)=>Math.abs(a.z-682)<Math.abs(b.z-682)?a:b);
            const {a,q,height}=deckAt(fixture.x,fixture.z),yaw=Math.atan2(a.dx,a.dz);
            const side=top?2.9:3.4;
            const x=a.x+(q-8)*a.dx+a.dz*side,z=a.z+(q-8)*a.dz-a.dx*side;
            this.poseAt(x,z,yaw,top?-.08:-.055);
            if(top)a9=height-K(x,z);
            this.step(3);
            return {level:a9,x,z,deck:height};
          },
          lightState(){
            return {active:__mzStreetLighting.emitters.slice(),dark:__mzU.dark.value,wet:waterState.open.value,
              room:S9?.visit?.key??'',draw:lightUniforms.mzLightCount.value,heading:c9,driving:d9,pos:[o9,s9],
              fixtureCounts:U.getObjectByName('道路、园路与高架照明').children.map(m=>m.count)};
          },
          daylightState(){
            const target=y7.target.position,sky=w7.material.uniforms.sunDirection.value;
            const offset=y7.position.clone().sub(target),tiles={paving:0,asphalt:0,granite:0};
            let cast=0;
            U.traverseVisible(mesh=>{
              if(mesh.userData.solarFacade&&mesh.castShadow)cast++;
              const tile=mesh.userData.streetSurface;
              if(tile&&mesh.receiveShadow&&mesh.material?.userData?.pbrTile)tiles[tile]++;
              if(mesh.material?.userData?.finish==='outdoorPavers'&&mesh.material.map.userData.decoded)tiles.granite++;
            });
            return {offset:offset.toArray(),strength:y7.shadow.intensity,sky:sky.toArray(),cast,tiles,
              delta:Math.hypot(target.x-o9,target.z-s9),draw:v7.info.render.calls};
          },
          streetPaving(){
            const direction=_7.getWorldDirection(new N());
            return [1.5,3.5,6,12].map(run=>{
              const x=o9+direction.x*run,z=s9+direction.z*run,y=K(x,z);
              const ray=new Er(new N(x,y+1,z),new N(0,-1,0)),hits=[];
              U.traverseVisible(mesh=>{
                if(mesh.isMesh&&!mesh.isInstancedMesh&&mesh.material&&!mesh.material.transparent){
                  mesh.raycast({ray,near:0,far:1.6,camera:_7},hits);
                }
              });
              return {run,at:[x,z],hits:hits.filter(hit=>Number.isFinite(hit.distance)).sort((a,b)=>a.distance-b.distance).slice(0,4).map(({object,point})=>
                [object.name,object.material.userData?.finish??object.material.userData?.pbrTile,point.y-y])};
            });
          },
          facadeShadowPixels(){
            const cast=[];U.traverseVisible(mesh=>{if(mesh.userData.solarFacade&&mesh.castShadow)cast.push(mesh);});
            const gl=v7.getContext(),w=gl.drawingBufferWidth,h=Math.floor(gl.drawingBufferHeight*.44);
            const shade=new Uint8Array(w*h*4),unshaded=new Uint8Array(shade.length);
            const read=array=>{
              v7.shadowMap.needsUpdate=true;v7.render(U,_7);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,array);
            };
            try{read(shade);for(const mesh of cast)mesh.castShadow=false;read(unshaded);}
            finally{for(const mesh of cast)mesh.castShadow=true;v7.shadowMap.needsUpdate=true;v7.render(U,_7);}
            let affected=0,luminance=0;
            for(let i=0;i<shade.length;i+=16){
              const gain=(unshaded[i]-shade[i])*.213+(unshaded[i+1]-shade[i+1])*.715+(unshaded[i+2]-shade[i+2])*.072;
              if(gain>6)affected++;luminance+=gain;
            }
            return {cast:cast.length,portion:affected/Math.ceil(shade.length/16),mean:luminance/Math.ceil(shade.length/16)};
          },
          lightingDifference(only){
            const gl=v7.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
            const a=new Uint8Array(w*h*4),b=new Uint8Array(a.length);
            const count=lightUniforms.mzLightCount,n=__mzStreetLighting.emitters.length;
            const pose=lightUniforms.mzLightPose.value,saved=pose.slice();
            const frame=(value,pixels)=>{count.value=value;v7.render(U,_7);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);};
            try{
              if(only)__mzStreetLighting.emitters.forEach((kind,i)=>{if(kind!==only)pose[i*4+3]=0;});
              frame(0,a);frame(n,b);
            }finally{pose.set(saved);__mzStreetLighting.render(v7,_7,n);}
            let bright=0,mean=0;
            for(let i=0;i<a.length;i+=16){
              const gain=(b[i]-a[i])*.213+(b[i+1]-a[i+1])*.715+(b[i+2]-a[i+2])*.072;
              if(gain>4)bright++;
              mean+=gain;
            }
            const samples=Math.ceil(a.length/16);
            return {bright:Math.round(bright*224*144/samples),mean:mean/samples};
          },
        `:''}
        ${(luogang||airportSim)?`
          parkBus(){return __mzBus.lines.find(line=>line.name==='骆岗观光接驳');},
          luogangAudit(){
            const {map,views,docks}=__mzLuogang,line=this.parkBus();
            const routes=[__mzNavigation,__mzBikeNavigation].map(nav=>{
              const path=nav.route({x:4110,z:1976},{x:7617,z:-48});
              return {points:path?.length??0,outside:path?.filter(p=>!cityBounds(p.x,p.z,.42))??[],
                across:path?.some(p=>p.x>4420&&p.name==='观海路')||path?.some(p=>p.x>4420&&p.name==='锦绣大道辅路')};
            });
            const approaches=Object.entries(views).map(([key,{pose:[x,z]}])=>[key,__mzDoorClear(x,z,0)]);
            const blocked=[];
            for(let i=0,d=0;i<5300;i++){
              line.simulate(.2,vxt/1000+i*.2,true);
              if(i&&line.status.d<d)break;
              const {x,z}=line.bus;
              if(line.status.d!==d&&!__mzDoorClear(x,z,0)&&blocked.length<14)blocked.push([Math.round(x),Math.round(z),Math.round(line.status.d)]);
              d=line.status.d;
            }
            return {approaches,docks:docks.length,park:cityBounds(7550,480,.42),water:__mzSiteBlocked(7935,-321,0),
              runway:Math.round(Math.hypot(map.runway[1][0]-map.runway[0][0],map.runway[1][1]-map.runway[0][1])),
              bus:line.stops.map(s=>[s.name,__mzDoorClear(s.px,s.pz,0)]),blocked,routes,
              entrance:__mzDoors.destinations.has('visit-luogangTerminalDoor'),
              facade:U.getObjectByName('原骆岗机场 · 航站楼').children.some(mesh=>mesh.isInstancedMesh&&mesh.count>200)};
          },
          airportAudit(){
            const {views,airportLink,hangar}=__mzLuogang;
            const [x,z]=e9.southRailParking,from={x,z},todo=['luogangAirport','luogangHangar','luogangRunway14','luogangRunway32','luogangApron'];
            const [X,Z]=views.luogangAirport.pose,car=__mzNavigation.route(from,{x:X,z:Z});
            const [a,b]=views.luogangLawn.pose,bike=__mzBikeNavigation.route(from,{x:a,z:b});
            return {
              places:todo.map(k=>[k,__mzDoorClear(...views[k].pose.slice(0,2),0)]),
              car:car?.some(p=>p.name==='庐州大道'),bike:bike?.some(p=>p.way==='luogang-airport-cycle'),
              inBounds:[car,bike].every(path=>path?.every(p=>cityBounds(p.x,p.z,.08))),
              link:airportLink&&Math.hypot(...airportLink.road.map((v,i)=>v-airportLink.park[i])),
              numbers:['14','32'].every(n=>U.getObjectByName('旧跑道编号 '+n)?.isMesh),
              plane:!!U.getObjectByName('停机坪 · 民航客机展示模型'),
              hall:{door:hangar.door,inside:hangar.inside,clear:__mzDoorClear(...hangar.inside,0)},
            };
          },
          airportSim(){
            const airline=[];
            U.traverse(o=>{if(o.name==='停机坪 · 民航客机展示模型')airline.push(o.userData.airline);});
            return {airline,position:S9?.position,prompt:S9?.prompt,airport:S9?.airport,room:S9?.visit?.key??''};
          },
          ${airportSim&&minor>=80?`
          airportGround(code){
            const service=U.getObjectByName('停机坪地勤 · '+code);
            const position=name=>service.getObjectByName(name).getWorldPosition(new N()).toArray();
            return {visible:service.visible,tug:position(code+' · 地勤牵引车'),load:position('装卸车 · 输送中的行李'),
              carts:service.children.filter(o=>o.name.endsWith('行李拖斗')).length,
              workers:service.children.filter(o=>o.name==='停机坪 · 地勤人员').length};
          },
          airportGroundView(code){
            U.updateMatrixWorld(true);
            const service=U.getObjectByName('停机坪地勤 · '+code);
            const origin=service.localToWorld(new N(16.95,0,.55)),target=service.localToWorld(new N(6.78,0,-8.15));
            this.poseAt(origin.x,origin.z,Math.atan2(target.x-origin.x,target.z-origin.z),-.039);this.step(3);
          },
          seekBaggage(){
            const draw=v7.render,position=()=>S9.airport.baggage.casePosition;
            let from=position();
            try{
              v7.render=()=>{};
              for(let i=0;i<630;i++){
                q9(vxt+50);
                const to=position();from??=to;
                if(from&&to&&S9.airport.baggage.atPickup&&Math.hypot(from[0]-to[0],from[2]-to[2])>.38)break;
              }
            }finally{v7.render=draw;}
            this.step(1);
            return {from,to:position(),ready:S9.airport.baggage.atPickup};
          },
          `:''}
          airportView(key,pitch,back=0){
            const [x,z,yaw]=__mzLuogang.views[key].pose;
            this.poseAt(x-Math.sin(yaw)*back,z-Math.cos(yaw)*back,yaw,pitch);this.step(4);
          },
          luogangState(){
            const line=this.parkBus(),kite=U.getObjectByName('玩家的风筝');
            return {pos:[o9,s9],mode:H('mode').textContent,ride:H('ride').textContent,driving:d9,bike:__mzBike.riding,
              room:S9?.visit?.key??'',exhibit:S9?.status,kite:__mzLuogang.kite.active,kitePose:kite.position.toArray(),
              crowd:__mzLuogang.walkers.filter(row=>row.person.group.visible).length,aboard:line.aboard,bus:{...line.status},
              passengers:U.children.filter(p=>p.name==='骆岗观光接驳乘客'&&p.visible).length};
          },
          luogangRideTo(target){
            const line=this.parkBus(),start=vxt/1000;
            for(let i=0;i<5300&&line.status.stop!==target;i++)line.simulate(.2,start+i*.2,true);
            return line.status;
          },
          luogangExhibit(x,z,yaw=3.14){S9.positionAt(x,z,yaw);this.step(3);},
        ` : ''}
        ${courier?`
          courierAudit(){
            const coords=id=>{const [x,z]=courierSites[id].person;return {x,z};};
            const routes=courierShifts.map(shift=>{
              let from=shift.from;
              return {key:shift.key,legs:shift.drops.map(drop=>{
                const path=__mzBikeNavigation.route(coords(from),coords(drop.to));
                from=drop.to;
                return {points:path?.length??0,bridge:!!path?.some(p=>p.name==='中堤春晓连桥'),
                  road:Math.round(path?.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-path[i].x,p.z-path[i].z),0)??0)};
              })};
            });
            const stops=Object.entries(courierSites).map(([id,s])=>[id,__mzDoorClear(...s.person,0)]);
            const docks=courierDocks.map(({key,x,z,yaw})=>[key,__mzDoorClear(x+.92*Math.cos(yaw),z-.92*Math.sin(yaw),0)]);
            return {routes,stops,docks};
          },
          courierState(){
            const world=U.getObjectByName('街区共享单车与配送电动车'),bike=U.getObjectByName('玩家的配送电动车');
            const carried=P9.getObjectByName('玩家携带的餐袋');
            return {career:JSON.parse(JSON.stringify(__mzDispatch.state)),pos:[o9,s9],mode:H('mode').textContent,
              ride:H('ride').textContent,speed:u9,holding:!!carried?.visible,world:world.visible,riding:__mzBike.riding,electric:__mzBike.electric,
              box:bike.children.some(c=>c.isMesh&&c.position.x===0),guide:H('dispatch-hud-next').textContent};
          },
          courierAt(id,vehicle=false){
            __mzBike.reset();const site=courierSites[id];
            if(vehicle){
              const [x,z,yaw]=site.dock;
              this.poseAt(x+.92*Math.cos(yaw),z-.92*Math.sin(yaw),yaw);__mzFirstPerson=false;g9=false;
            }else{
              const [x,z]=site.person;
              this.poseAt(x,z,site.yaw===undefined?0:site.yaw+Math.PI);
            }
            this.step(3);
          },
          courierBridge(index){
            const bridge=__mzNanyan.bridges[index],start=.7;
            const [x,z,yaw]=bridge.path.at(start);
            this.poseAt(x,z,yaw,.01);__mzFirstPerson=false;g9=false;
            a9=bridge.height(start)-K(x,z);this.step(3);
            return {x,z,yaw,length:bridge.path.length-start};
          },
        ` : ''}
        ${nanyan?`
          nanyanAudit(){
            const park=__mzNanyan,bridges=park.bridges.map(bridge=>{
              let floor=0,gap=0,blocked=0;
              for(let s=.3;s<bridge.path.length-.3;s+=.22){
                const [x,z]=bridge.path.at(s);floor=Il(x,z,floor);
                gap=Math.max(gap,Math.abs(K(x,z)+floor-bridge.height(s)));
                if(__mzSiteBlocked(x,z,floor))blocked++;
              }
              const [x,z]=bridge.path.at(bridge.path.length*.5);
              return {length:Math.round(bridge.path.length),gap,blocked,car:!!__mzSiteBlocked(x,z,bridge.height(bridge.path.length*.5)-K(x,z),true)};
            });
            const stands=Object.entries(park.views).filter(([id])=>!id.endsWith('Cycle')).map(([id,{pose:[x,z]}])=>[id,__mzDoorClear(x,z,0),Math.round(K(x,z)*10)/10]);
            const route=__mzNavigation.route({x:1205,z:246},{x:3143,z:2704});
            const newTraffic=__mzTraffic.cars.filter(c=>c.name.startsWith('南艳湖'));
            return {bridges,stands,net:route?.length??0,docks:park.docks.length,traffic:newTraffic.length,
              library:__mzDoors.destinations.has('visit-nanyanLibrary'),pool:__mzDoors.destinations.has('visit-nanyanPool'),
              water:!!__mzSiteBlocked(3638,2017,0),parks:cityBounds(3952,2331,.45),
              stations:Pge[7].stops.slice(-2).map(s=>[s.name,s.keys.length])};
          },
          nanyanState(){
            const penalty=__mzNanyan.football;
            return {pos:[o9,s9],height:a9,mode:H('mode').textContent,ride:H('ride').textContent,
              football:penalty.state,best:penalty.best,bike:__mzBike.riding,driving:d9,room:S9?.visit?.key??'',
              station:Boolean(E9?.active),visitors:__mzTraffic.visible.filter(c=>c.name.startsWith('南艳湖')).length};
          },
          aimPenalty(offset,pitch=.02){
            const football=__mzNanyan.football;
            football.state.since=vxt/1000-.59;
            Q=pitch;__mzResetView(football.heading+offset,pitch);
          },
          nanyanBridge(index){
            const b=__mzNanyan.bridges[index],[x,z,yaw]=b.path.at(.70);
            this.poseAt(x,z,yaw,.010);a9=b.height(.70)-K(x,z);
            return {x,z,yaw};
          },
          nanyanPov(id,pitch=-.012){
            const pose=e9[id];this.poseAt(pose[0],pose[1],pose[2],pitch);
          },
          ${minor>=79?`
          nanyanNorthAudit(){
            const {access,parkRun}=__mzNanyan,metro=Tb.find(s=>s.surface==='nanyanNorthStationB');
            const clear=(path,step)=>{
              const issues=[];
              for(let s=.25;s<path.length-.25;s+=step){
                const [x,z,yaw]=path.at(s);
                for(const n of [-.6,0,.6]){
                  const X=x+n*Math.cos(yaw),Z=z-n*Math.sin(yaw);
                  if(!cityBounds(X,Z,.45)||!__mzDoorClear(X,Z,0))issues.push([s,X,Z]);
                }
              }
              return issues;
            };
            const greenway=U.getObjectByName('南艳湖 · 五色环湖跑道');
            return {surface:metro.surface,exits:metro.exits.map(e=>[e.label,e.destination,e.hint]),
              parts:access.paths.concat(access.cross).map(path=>({length:path.length,blocked:clear(path,1.05)})),
              crossings:access.cross.map((path,i)=>{
                const [x,z]=path.at(path.length*.5),pace=1.37;
                const time=path.length/(pace*2)-i*8.7;
                const pose={x,z:z-2.7,heading:0,halfLength:2.22,halfWidth:.95};
                return access.yielding(time,pose,{x,z:z-3.5});
              }),
              runningLength:parkRun.course.length,loopBlocked:clear(parkRun.course,4.19),
              colors:greenway.children.filter(c=>c.name.endsWith('色塑胶跑道')).map(c=>c.name),
              rests:parkRun.shelters.map(({seat,info})=>[info.title,__mzDoorClear(...seat.stand,0),__mzDoorClear(info.x,info.z,0)]),
            };
          },
          nanyanActors(runway){
            const root=U.getObjectByName(runway?'南艳湖 · 五色环湖跑道':'南艳湖北站 B 口 · 公园步行接驳'),found=[];
            root.traverseVisible(node=>{if(node.name.includes('乘客')||node.name.includes('游客')||node.name.includes('跑友')||node.name.includes('过街'))
              found.push([node.name,node.position.x,node.position.z]);});
            return found;
          },
          nanyanRestPose(index,read=false){
            const {seat,info}=__mzNanyan.parkRun.shelters[index];
            this.poseAt(...(read?[info.x,info.z,seat.yaw+Math.PI]:[...seat.stand,seat.yaw+Math.PI]),-.08);
          },
          nanyanTrackPose(offset){
            const {course}=__mzNanyan.parkRun,[x,z,yaw]=course.at(3824+offset);
            this.poseAt(x,z,yaw,-.10);
          },
          `:''}
        ` : ''}
        ${westService?`
          campusService(){return __mzBus.lines.find(line=>line.name==='磬苑环线');},
          serviceState(){
            const line=this.campusService();
            return {...line.status,aboard:line.aboard,pos:[o9,s9],bus:{...line.bus},control:H('ride').textContent,
              passengers:U.children.filter(p=>p.name==='磬苑环线乘客'&&p.visible).map(p=>p.position.toArray())};
          },
          serviceAudit(){
            const occluded=[],line=this.campusService(),identity={x:0,y:0,z:0,w:1},probe=new H9.Ball(.45);
            const motors=(x,z)=>__mzSiteBlocked(x,z,0,true)||
              Boolean(B9.intersectionWithShape({x,y:.94,z},identity,probe));
            let total=0;
            const snapshots=[];
            // Exercise one whole circuit, including the stretches between stop anchors.
            for(let i=0;i<5100;i++){
              line.simulate(.2,vxt/1000+i*.2,true);
              const {x,z}=line.bus,{d}=line.status;
              if(i>0&&d<total){break;}
              if(d!==total&&motors(x,z)&&occluded.length<25)occluded.push([Math.round(x),Math.round(z),Math.round(d)]);
              total=d;
              if(i%250===0)snapshots.push({x,z,d});
            }
            const routes=regionalFares.map(({key,from,to})=>{
              const start=fareStops[from],finish=fareStops[to];
              const [x,z]=start.curb,[a,b]=finish.curb;
              const route=__mzNavigation.route({x,z},{x:a,z:b});
              return {key,stopClear:!motors(x,z)&&!motors(a,b),
                footClear:__mzDoorClear(...start.person,0)&&__mzDoorClear(...finish.person,0),
                distance:Math.round(route?.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-route[i].x,p.z-route[i].z),0)??0)};
            });
            return {lineTotal:Math.round(total),stops:line.stops.map(s=>({id:s.id,name:s.name,px:s.px,pz:s.pz,yaw:s.yaw,clear:__mzDoorClear(s.px,s.pz,0)})),occluded,snapshots,routes};
          },
          advanceBus(target){
            const line=this.campusService(),start=vxt/1000;
            for(let i=0;i<4900&&line.status.stop!==target;i++)line.simulate(.2,start+i*.2,true);
            return this.serviceState();
          },
          taxiImpact(count){__mzDispatch.impact(count,vxt/1000);},
        ` : ''}
        ${qingyuan?`
          campusAudit(){
            const [x,z]=e9.qingyuanRun;
            const route=__mzNavigation.route({x:-3934,z:246,way:'353375879'},{x:-4450,z:1060,way:'qingyuan-road-353375879-0'});
            return {places:Object.keys(__mzQingyuan.views).length,docks:__mzQingyuan.docks.length,
              foot:!__mzSiteBlocked(x,z,0),car:__mzSiteBlocked(x,z,0,true),pond:__mzSiteBlocked(-4208,1065,0),
              road:route?.length??0,west:cityBounds(-4625,1355,.42),mapX:98+(e9.qingyuanWendiange[0]-cityMapCentreX)*cityMapScale,
              subway:Pge[3].stops[0].name,door:__mzDoors.destinations.has('visit-qingyuanWendiange'),
              gym:__mzDoors.destinations.has('visit-qingyuanGym')};
          },
          campusState(){return {pos:[o9,s9],ride:H('ride').textContent,venue:S9?.visit?.key??'',
            race:__mzQingyuan.race.active&&{...__mzQingyuan.race.active},best:__mzQingyuan.race.best,
            station:Boolean(E9?.active),driving:d9,bicycle:__mzBike.riding};},
          campusView(key,pitch=-.025){const v=e9[key];this.poseAt(v[0],v[1],v[2],pitch);},
          campusLap(limit=1450){
            const draw=v7.render;
            try{
              v7.render=()=>{};
              for(let i=0;i<limit&&__mzQingyuan.race.active;i++){
                const state=__mzQingyuan.race.active,[x,z]=trackPoint(state.progress+1.35);
                __mzWalkYaw=Math.atan2(x-o9,z-s9);
                l9=__mzWrap(__mzWalkYaw-c9);
                q9(vxt+50);
              }
            }finally{v7.render=draw;}
            return this.campusState();
          },
        ` : ''}
        ${feicui?`
          feicuiAudit(){
            const bridges=[...__mzFeicui.foot,__mzFeicui.road].map(b=>{
              let level=0,maxError=0,blocked=0,lowest=Infinity;
              for(let r=.24;r<b.path.length-.24;r+=.24){
                const [x,z]=b.path.at(r);level=Il(x,z,level);
                maxError=Math.max(maxError,Math.abs(K(x,z)+level-b.height(r)));
                if(__mzSiteBlocked(x,z,level,b.road))blocked++;
                lowest=Math.min(lowest,K(x,z)+level);
              }
              const [x,z]=b.path.at(b.path.length*.5);
              return {meters:Math.round(b.path.length),maxError,blocked,lowest,
                closedToCars:__mzSiteBlocked(x,z,b.height(b.path.length*.5)-K(x,z),true)};
            });
            const routes=__mzNavigation.route({x:-2958,z:-377},{x:-3360,z:-379});
            const zones=__mzRoadSigns.junctions.sites.filter(s=>['danxiaGuangmingSignals','danxiaHuancuiSignals'].includes(s.fixture));
            const signals=zones.map(site=>{
              const a=site.arms[0],sample=v=>{const [x,z]=a.at(Math.min(1,a.width*.16),v);return {x,z,heading:a.yaw+Math.PI,halfLength:2.12};};
              return [__mzRoadSigns.junctions.stopsTraffic(-site.clock.frame(0).elapsed+1,sample(1.8),sample(2.3)),
                __mzRoadSigns.junctions.stopsTraffic(-site.clock.frame(0).elapsed+site.clock.frame(0).current.bands[a.axis].straight[0]+2,sample(1.8),sample(2.3))];
            });
            return {bridges,signals,docks:__mzFeicui.docks.length,places:Object.keys(__mzFeicui.views).length,
              water:__mzSiteBlocked(-3260,1115,0),ground:K(-3260,1115),town:cityBounds(-3780,-363,.42),
              cars:__mzTraffic.cars.filter(c=>c.name.startsWith('云外路')||c.name.startsWith('翡翠公园')).length,
              bikes:__mzCyclists.actors.filter(r=>r.actor.position?.x< -2550&&r.actor.position?.z>0).length,
              westRoute:routes?.length??0};
          },
          bridgeStart(index,meters=2){
            const bridge=__mzFeicui.foot[index],[x,z,yaw]=bridge.path.at(meters);
            this.poseAt(x,z,yaw);a9=bridge.height(meters)-K(x,z);
            return {x,z,yaw,level:a9};
          },
          westView(key,pitch=-.015){
            const [x,z,yaw]=e9[key];
            this.poseAt(x,z,yaw,pitch);
            H('arrival-hint').hidden=true;H('game-toast').hidden=true;
          },
          westState(){
            return {x:o9,z:s9,y:K(o9,s9)+a9,level:a9,heading:c9,speed:u9,riding:__mzBike.riding,
              seated:Boolean(__mzBench),driving:d9,metro:Boolean(E9?.active),prompt:H('ride').textContent,
              route:H('railStatus').textContent};
          },
        ` : ''}
        ${museums?`
          museum(){return C9&&S9?.visit?.kind==='museum'?{...S9.status,position:S9.position,prompt:S9.prompt}:null;},
          museumPose(x,z,yaw,pitch=0,y=0){
            const level=S9.support(x,z,y);
            if(level===null||Math.abs(level-y)>.34)throw Error('Museum test point '+[x,z,y,level]);
            S9.positionAt(x,z,yaw,pitch,level);H('game-toast').hidden=true;
          },
          museumFace(yaw){S9.orbit((S9.position[2]-yaw)/.005,0);},
          museumBridge(){
            const a=__mzCulture.link,bearing=Math.atan2(a.b[0]-a.a[0],a.b[1]-a.a[1]),failures=[];
            let level=0;
            for(let i=.2;i<a.len-1;i+=.27){
              const [x,z]=a.at(i,0);level=Il(x,z,level);
              if(Math.abs(level-a.height(i))>.24||__mzSiteBlocked(x,z,level))failures.push([i,x,z,level]);
            }
            const [x,z]=a.at(55,0);
            return {failures,height:level,closedToCars:__mzSiteBlocked(x,z,a.height(55),true),
              waterside:__mzSiteBlocked(-591.2,-2625,0),gates:Object.keys(__mzCulture.gatePoints),
              stops:Object.keys(__mzCulture.views),entry:e9['visit-cultureHistory'],
              camera:[a.a[0]-Math.sin(bearing)*.35,a.a[1]-Math.cos(bearing)*.35,bearing]};
          },
          museumStreet(){return {x:o9,z:s9,height:a9,outside:!C9,
            marker:__mzDoors.local(o9,s9,a9)?.key,prompt:H('ride').textContent};},
          exhibitProgress(){return JSON.parse(localStorage.getItem('mingzhu.v3.journal')??'{}').exhibits??[];},
        `:''}
        ${lakeVenues?`
          ${minor>=81?`
          theatrePaths(){
            const piazza=__mzSwan.theatreCampus,gate=__mzDoors.gates.find(g=>g.key==='visit-swanTheatre');
            const campusWalk=(x,z,level)=>__mzDoorClear(x,z,level)&&cityBounds(x,z,.42);
            const bridges=piazza.bridges.map(b=>{
              const samples=Array.from({length:47},(_,i)=>{
                const d=b.path.length*(i+.5)/47,[x,z,yaw]=b.path.at(d),h=b.height(d);
                return {clear:[-.58,0,.58].every(u=>campusWalk(x+Math.cos(yaw)*u,z-Math.sin(yaw)*u,h)),
                  vehicle:__mzSwan.blocked(x,z,h,true),level:h,where:[x,z]};
              });
              return {label:b.label,points:b.points,samples};
            });
            const approachBlocked=piazza.approach.slice(1).flatMap(([x,z],i)=>{
              const [X,Z]=piazza.approach[i],count=Math.ceil(Math.hypot(x-X,z-Z)/.60);
              return Array.from({length:count+1},(_,step)=>[X+(x-X)*step/count,Z+(z-Z)*step/count])
                .filter(([X,Z])=>!campusWalk(X,Z,0)).map(point=>point.map(n=>+n.toFixed(2)));
            });
            return {bridges,approach:piazza.approach,approachBlocked,metro:piazza.fromStation,
              stairs:[11.75,9.25,7.32,5.94,4.12].map(v=>piazza.entry.at(0,v)),
              ramp:[19.5,15.6,9,5.49].map(v=>piazza.entry.at(7.72,v)),
              gate:gate&&[gate.x,gate.z,gate.level],pond:__mzAtlas.waterAt(-124,-4096)&&!campusWalk(-124,-4096,0),
              target:piazza.entry.at(0,4.32),found:!!e9['visit-swanTheatre']};
          },
          theatreOutside(){
            const site=__mzSwan.theatreCampus,people=[];
            site.root.traverseVisible(o=>{if(o.isGroup&&o.name.startsWith('剧院 · '))people.push([o.name,...o.position.toArray()]);});
            return {point:[o9,s9],level:a9,inside:C9,driving:d9,metro:!!E9?.active,lights:site.lighting.emissiveIntensity,people,
              prompt:H('ride').textContent,near:__mzDoors.local(o9,s9,a9)?.key};
          },
          theatreFace(x,z){__mzFirstPerson=true;__mzResetView(Math.atan2(x-o9,z-s9),.018);},
          theatreWalkFrames(count){
            const render=v7.render;v7.render=()=>{};
            try{this.step(count);}finally{v7.render=render;}
          },
          theatreView(view){
            const plaza=__mzSwan.theatreCampus,door=plaza.entry,bridge=plaza.bridges[0];
            if(view==='entrance'){
              const [x,z]=door.at(-1.18,19.9),[X,Z]=door.at(0,.02);
              this.poseAt(x,z,Math.atan2(X-x,Z-z),.077);
            }else if(view==='bridge'){
              const [x,z,yaw]=bridge.path.at(bridge.path.length-7.8);
              this.poseAt(x,z,yaw+Math.PI,.035);a9=plaza.level(x,z)??0;
            }else{
              const [x,z]=[-116.3,-4094.35], [X,Z]=[-249,-4065];
              this.poseAt(x,z,Math.atan2(X-x,Z-z),-.044);
            }
          },
          theatreRoomLife(){
            const lounge=S9.layout.lounge,people=[];
            lounge.root.traverseVisible(o=>{if(o.isGroup&&/(等|咖啡师|看戏曲|看徽剧)/.test(o.name))people.push([o.name,...o.position.toArray()]);});
            return {people,furniture:!S9.support(8.16,36.3,0)&&!S9.support(-8.67,18.65,0),
              textures:[...new Set(lounge.root.children.filter(o=>o.material?.userData.finish).map(o=>o.material.userData.finish))]};
          },
          `:''}
          venue(){return S9?.support&&C9?{...S9.status,position:S9.position,mode:S9.mode,prompt:S9.prompt,notes:this.cues?.length??0}:null;},
          venuePose(x,z,yaw,pitch=0,y=0){
            const floor=S9.support(x,z,y);
            if(floor===null||Math.abs(floor-y)>.34)throw Error('Invalid test point '+[x,z,y,floor]);
            S9.positionAt(x,z,yaw,pitch,floor);H('game-toast').hidden=true;
          },
          venueFace(yaw){S9.orbit((S9.position[2]-yaw)/.005,0);},
          venueNotes(){
            this.cues=[];const previous=__mzAudio.venueNote;
            __mzAudio.venueNote=(...note)=>{this.cues.push(note);previous(...note);};
          },
          async venueAudio(){
            const {venuePrograms,venueSound}=await import('./venue-cues.js'),result=[];
            for(const [name,cue] of Object.entries(venuePrograms)){
              const rate=22050,ctx=new OfflineAudioContext(2,Math.ceil((cue.duration+2.0)*rate),rate);
              const master=ctx.createGain();master.gain.value=.65;master.connect(ctx.destination);
              const sound=venueSound(ctx,master);sound.level(1);
              for(const [at,hold,pitch,voice,strength] of cue.notes)sound.note(pitch,hold,voice,strength*.71,at+.08);
              const output=await ctx.startRendering(),data=output.getChannelData(0);
              let peak=0,rms=0,tail=0;
              for(let i=0;i<data.length;i++){
                const power=data[i]*data[i];peak=Math.max(peak,Math.abs(data[i]));rms+=power;
                if(i>data.length-rate*.4)tail+=power;
              }
              result.push({name,peak,rms:Math.sqrt(rms/data.length),tail:Math.sqrt(tail/(rate*.4))});
            }
            return result;
          },
          roof(){return U.children.flatMap(g=>g.name==='天鹅湖及政务区'?g.children.filter(o=>/珍珠白拱壳|拱壳玻璃采光带/.test(o.name)).map(o=>({
            name:o.name,valid:o.geometry.attributes.position.array.every(Number.isFinite),
          })):[]);},
          monitor(){
            const renderTarget=v7.setRenderTarget;
            let target;
            v7.setRenderTarget=function(obj,...args){if(obj?.width===400&&obj?.height===224)target=obj;return renderTarget.call(this,obj,...args);};
            try{
              for(let i=0;i<4;i++)this.step();
              if(!target)return false;
              const data=new Uint8Array(400*224*4);
              v7.readRenderTargetPixels(target,0,0,400,224,data);
              const colors=new Set();let sum=0;
              for(let i=0;i<data.length;i+=204){colors.add((data[i]<<16)+(data[i+1]<<8)+data[i+2]);sum=(sum*31+data[i]*3+data[i+1]*5+data[i+2]*7)>>>0;}
              return {colors:colors.size,sum};
            }finally{v7.setRenderTarget=renderTarget;}
          },
        `:''}
        ${career||westService||transferTest||nanyan||luogang?`
          job(){return {state:JSON.parse(JSON.stringify(__mzDispatch.state)),prompt:H('ride').textContent,photo:__mzGame.photoMode,driving:d9,pos:[o9,s9],car:[F9.position.x,F9.position.z],speed:u9,performance:__mzDispatch.performance,visible:!!F9.getObjectByName('出租车双面顶灯')?.visible,passengers:F9.children.filter(c=>c.isGroup&&c.visible).map(c=>c.name)};},
          here(x,z,yaw,drive=false){this.poseAt(x,z,yaw);d9=drive;V9=new H9.Ball(drive?1.15:.42);if(drive){F9.position.set(x,K(x,z)+.10,z);F9.rotation.set(0,yaw,0);}this.step(3);},
          parkAt(x,z,yaw){F9.position.set(x,K(x,z)+.10,z);F9.rotation.set(0,yaw,0);},
          rig(){return F9.children.map(c=>[c.name,c.visible,c.position.toArray()]);},
        `:''}
        ${transferTest?`
          transferAudit(){
            const p=new H9.Ball(.61),r={x:0,y:0,z:0,w:1};
            const clear=({x,z})=>!__mzSiteBlocked(x,z,0,true)&&!B9.intersectionWithShape({x,y:1.10,z},r,p);
            return regionalFares.filter(f=>f.luggage).map(({key,from,to})=>{
              const [a,b]=[fareStops[from],fareStops[to]],at=([x,z])=>({x,z});
              const route=__mzNavigation.route(at(a.curb),at(b.curb));
              const roads=[...new Set(route?.map(p=>p.name))];
              return {key,length:route?.slice(1).reduce((sum,q,i)=>sum+Math.hypot(q.x-route[i].x,q.z-route[i].z),0)??0,
                a:{walk:__mzDoorClear(...a.person,0),drive:clear(at(a.curb))},
                b:{walk:__mzDoorClear(...b.person,0),drive:clear(at(b.curb))},roads};
            });
          },
          transferBag(){
            const bag=U.getObjectByName('接驳旅客 · 拉杆箱');
            return bag?.visible&&bag.parent.visible?{position:bag.position.toArray(),pitch:bag.rotation.x}:null;
          },
        `:''}
        ${swanStreet?`
          swanDistrict(){
            const streets=__mzSwanStreets,line=__mzBus.lines[1];
            const routes=[...new Set(__mzTraffic.cars.map(c=>c.name))];
            const cyclists=U.getObjectByName('街边共享单车');
            return {route:routes,spans:[...streets.tiles.values()].reduce((n,t)=>n+t.spans.length,0),
              localTiles:[...streets.tiles.values()].filter(t=>t.view?.group.visible).length,seats:streets.benches.length,
              visibleCars:__mzTraffic.visible.map(c=>({id:c.index,x:c.pose.x,z:c.pose.z,speed:c.speed})),walkers:streets.inView.map(p=>[p.x,p.z]),
              bench:!!__mzBench,bikes:!!cyclists,bus:{...line.status,aboard:line.aboard,x:line.bus.x,z:line.bus.z,y:line.bus.y,stops:line.stops.map(s=>[s.name,s.d]),
                riders:U.children.filter(p=>p.name==='湖区接驳乘客'&&p.visible).map(p=>({id:p.id,pos:p.position.toArray()}))}};
          },
          swanBench(){const b=__mzSwanStreets.benches[0];this.poseAt(b.x+Math.sin(b.yaw)*.90,b.z+Math.cos(b.yaw)*.90,b.yaw+Math.PI);this.step(3);},
          swanService(station,held,which=1){const line=__mzBus.lines[which];let maxBridge=0,wetFrames=0,waterClearance=Infinity;
            for(let i=0;i<13500;i++){
              const status=line.status;
              if(station===-1?status.stop<0&&status.speed>6:status.stop===station&&status.held>=held)break;
              line.simulate(.12,vxt/1000+i*.12,true);maxBridge=Math.max(maxBridge,line.bus.y-K(line.bus.x,line.bus.z));
              if(__mzSwan.water(line.bus.x,line.bus.z)){wetFrames++;waterClearance=Math.min(waterClearance,line.bus.y-.24);}
            }
            if(which===1)__mzTraffic.passTime(0,line.bus);
            this.step(3);return {maxBridge,wetFrames,waterClearance,...line.status,aboard:line.aboard};
          },
          swanSignal(){const [x,z,yaw,width]=__mzSwan.street.crossings[0],sn=Math.sin(yaw),cs=Math.cos(yaw);
            const a={x:x-sn*2.55,z:z-cs*2.55,heading:yaw,halfLength:2.18,halfWidth:.94},b={...a,x:x-sn*3.11,z:z-cs*3.11};
            const now=16+(width+2.5)/2/1.26;
            const site=__mzRoadSigns.junctions.sites.find(s=>s.arms[0].exits.has('straight')&&!s.spec.split.some(Boolean)),arm=site.arms[0],point=(v)=>{const [x,z]=arm.at(0,v);return{x,z,heading:arm.yaw+Math.PI,halfLength:2.1};};
            return [__mzSwanStreets.yielding(now,a,b),__mzSwanStreets.yielding(5,a,b),
              __mzRoadSigns.junctions.stopsTraffic(-site.clock.frame(0).elapsed+1,point(1),point(3)),
              __mzRoadSigns.junctions.stopsTraffic(-site.clock.frame(0).elapsed+site.clock.frame(0).current.bands[arm.axis].straight[0]+2,point(1),point(3))];},
          `:''}
        ${swan?`
          ${minor>=72?`
          shoreDetails(){
            const coast=__mzSwan.shoreLife.root;
            const panel=U.getObjectByName('安徽广电新中心 · 镂空篆书幕墙'),map=panel.material[0].map;
            const people=[];coast.traverseVisible(o=>{if(o.userData.mzPortrait)people.push({name:o.name,position:o.getWorldPosition(new N()).toArray()});});
            const wet=coast.getObjectByName('黄金海岸 · 深浅湿沙过渡带');
            return {people,water:[__mzSwan.water(30,-3660),__mzSwan.water(-54,-4010.6)],car:[F9.position.x,F9.position.z],
              player:[o9,s9,a9],
              benches:__mzSwan.shoreLife.benches.length,lights:__mzSwan.shoreLife.lights.length,
              alpha:panel.material[0].alphaTest,atlas:[map.image.width,map.image.height],wetVertices:wet.geometry.attributes.position.count,
              backing:U.getObjectByName('安徽广电新中心 · 幕墙内层玻璃').material.emissiveIntensity,
              metal:panel.material[0].emissiveIntensity,door:!!coast.getObjectByName('广电新中心 · 湖侧公共入口'),
              doorPath:[[-253,-3207],[-252.1,-3202],[-251.85,-3197.2]].map(([x,z])=>__mzDoorClear(x,z,0)),
              room:S9?.visit?.key??''};
          },
          shoreView(site){
            const [x,z,yaw,pitch]=site==='climb'?[-1054.3,-3791.21,0,-.05]:site==='tv'?[-259,-3217,.325,.18]:site==='beach'?[-125.5,-3331.5,2.27,-.076]:
              site==='west'?[-1073.5,-3797.8,.72,-.055]:[-54.5,-4015.9,-.12,-.015];
            this.poseAt(x,z,yaw,pitch);this.step(2,.20);return this.shoreDetails();
          },
          `:''}
          lake(){
            const names=Object.keys(__mzSwan.poses);
            const links=names.slice(0,7).map(key=>[key,__mzNavigation.route({x:306,z:256},{x:e9[key][0],z:e9[key][1]})?.length??0]);
            const ground=x=>__mzSwan.water(...x);
            const junctions=__mzRoadSigns.junctions,site=junctions.sites.find(s=>Math.hypot(s.x+412,s.z+3292)<20);
            const arm=site?.arms[0], makeCar=v=>{const [x,z]=arm.at(0,v);return{x,z,heading:arm.yaw+Math.PI,halfLength:2};};
            const cycle=arm?Array.from({length:68},(_,t)=>junctions.stopsTraffic(t,makeCar(1),makeCar(3))):[];
            return {names,links,pose:[o9,s9,c9],north:cityBounds(-100,-4150),water:[ground([-270,-3660]),ground([-690,-3465])],
              buildings:[!!U.getObjectByName('安徽广电新中心 · 弧形玻璃主塔'),
                Boolean(U.getObjectByName('合肥大剧院 · 珍珠白拱壳 1')??U.getObjectByName('合肥大剧院 · 层叠贝壳屋面')),
                !!U.getObjectByName('天鹅湖 · OSM 岸线与湖中岛')],
              street:[__mzSwan.street.crossings.length,__mzSwan.street.busStops.length,site?.arms.length,cycle.includes(true),cycle.includes(false)],
              station:Xbt(),room:!!S9?.visit&&C9};
          },
          lakeCrossing(){
            const [x,z,yaw]=__mzSwan.street.crossings.find(p=>p[0]>645&&p[0]<666);
            this.poseAt(x-8*Math.sin(yaw),z-8*Math.cos(yaw),yaw,0);
            d9=false;g9=true;Q=-.17;__mzResetView(yaw,Q);this.step(3);
          },
          lakeSeam(){
            const route=__mzNavigation.route({x:440,z:-1960},{x:49.4,z:-3305.2});
            if(!route)return null;
            for(let i=1;i<route.length;i++){
              const p=route[i-1],q=route[i];
              if(!(p.z>-3000&&q.z<-3000))continue;
              const f=(-3000-p.z)/(q.z-p.z),x=p.x+(q.x-p.x)*f,yaw=Math.atan2(q.x-p.x,q.z-p.z);
              const dx=Math.sin(yaw),dz=Math.cos(yaw);
              for(const offset of [0,-2.4,2.4,-4.2,4.2]){
                const px=x+Math.cos(yaw)*offset,pz=-3000-Math.sin(yaw)*offset;
                this.poseAt(px-6*dx,pz-6*dz,yaw,.01);d9=true;V9=new H9.Ball(1.15);
                F9.position.set(o9,K(o9,s9)+.10,s9);F9.rotation.set(0,yaw,0);
                let clear=true;
                for(let n=-6;n<=7;n++)if(__mzCanMove(px+dx*n,pz+dz*n,yaw,null)===null){clear=false;break;}
                if(clear)return {x:o9,z:s9,target:z9 ? q.name : ''};
              }
            }
            return null;
          },
        `:''}
        ${raceTest?`
          race(){return __mzDispatch.raceSnapshot();},
          races(){return __mzDispatch.raceListings();},
          raceAt(x,z,yaw,speed=0){d9=true;f9=false;g9=true;u9=speed;c9=yaw;a9=0;o9=x;s9=z;V9=new H9.Ball(1.15);
            F9.position.set(x,K(x,z)+.10,z);F9.rotation.set(0,yaw,0);__mzResetView(yaw,-.015);},
          raceLane(gate,reverse=false){
            const yaw=gate.yaw,dx=Math.sin(yaw),dz=Math.cos(yaw),sign=reverse?-1:1;
            for(const lane of (reverse?[2.5,0,-2.5,4,-4]:[-2.5,0,2.5,-4,4])){
              if(Math.abs(lane)>=gate.width)continue;
              const x=gate.x+dz*lane,z=gate.z-dx*lane,heading=yaw+(reverse?Math.PI:0);
              this.raceAt(x-dx*6*sign,z-dz*6*sign,heading);
              let clear=true;
              for(let m=-6;m<=5;m++)if(__mzCanMove(x+dx*m*sign,z+dz*m*sign,heading,null)===null){clear=false;break;}
              if(clear)return {lane,x,z};
            }
            return null;
          },
          raceCar(){return {x:o9,z:s9,speed:u9,driving:d9};},
          raceMarkers(){
            return U.children.filter(object=>object.visible&&/(?:街区环线|公园环线|全区计时赛) (?:检查点|终点线|起跑线)/.test(object.name))
              .map(object=>object.name);
          },
        `:''}
        ${blocks?`
        block(){return {garage:__mzGarageActive,pose:__mzGarage?.pose(),portal:__mzPortal()?.key,location:w9,position:[o9,s9],driving:d9,bench:__mzBench,action:H('ride').textContent,shop:v9?.active?'mall':_9?.active?'sam':null,wet:[waterState.open.value,waterState.shade.value]};},
        keys(keys,frames){m9.clear();for(const k of keys)m9.add(k);this.step(frames);m9.clear();},
        steerGarage(points,back){
          const room=__mzGarage,dt=.05;
          for(const [X,Z] of points){let reached=false;
            for(let i=0;i<900;i++){const p=room.pose(),dist=Math.hypot(X-p.x,Z-p.z);
              if(dist<.8){reached=true;break;}
              const yaw=Math.atan2(X-p.x,Z-p.z)-(back?Math.PI:0);
              const err=Math.atan2(Math.sin(yaw-p.heading),Math.cos(yaw-p.heading));
              const keys=new Set([back?'KeyS':'KeyW']);
              if(Math.abs(err)>.035)keys.add((err>0)!==back?'KeyA':'KeyD');
              room.move(keys,dt);
            }if(!reached)throw Error(JSON.stringify({target:[X,Z],pose:room.pose()}));
          }for(let i=0;i<24;i++)room.move(new Set(['Space']),dt);this.step(1);
        },
        setStage(n){day.select(n);this.step(2);},
        localSpot(key,x,z){const s=__mzLandmarks.sites.find(s=>s.key===key);this.poseAt(s.x+s.cs*x+s.sn*z,s.z-s.sn*x+s.cs*z,s.yaw+Math.PI);this.step(2);},
        scene(key){const s=__mzLandmarks.sites.find(s=>s.key===key);return [s.root.visible,s.root.children.filter(c=>c.visible&&c.name).map(c=>c.name)];},
        inspectSignals(){const sites=__mzRoadSigns.junctions.sites,s=sites.find(s=>s.arms.some(a=>a.paint&1)),a=s.arms.find(a=>a.paint&1);
          const t=56-s.offset+3;return import('./intersection-life.js').then(({crossingPose})=>{const p=crossingPose(s,a,t),heading=a.yaw+.8,X=p.x-Math.sin(heading)*2.1,Z=p.z-Math.cos(heading)*2.1;
          return {count:sites.length,yields:__mzRoadSigns.junctions.yields(t,{x:X,z:Z,heading,halfWidth:1,halfLength:2},{x:X-Math.sin(heading)*.1,z:Z-Math.cos(heading)*.1})};});},
        transferAudit(){
          const line=__mzBus,gate=line.stops[4],t=vxt/1000+1;
          for(let i=0;line.status.stop!==4&&i<16000;i++)line.simulate(.1,t+i*.1);
          if(line.status.stop!==4)throw Error('The shuttle never reached its interchange');
          const bike=U.getObjectByName('换乘骑走的共享车');line.step(.05,t,gate.x,gate.z,false);
          const initial=bike.position.clone();line.step(.05,t+15,gate.x,gate.z,false);
          const bikeTravel=bike.position.distanceTo(initial);
          line.step(.05,t+48,gate.x,gate.z,false);
          const landed=U.children.some(o=>o.visible&&o.isGroup&&Math.hypot(o.position.x-310.32,o.position.z-251.92)<.8);
          return {bikeTravel,landed};
        },
        activityAudit(){
          const old={time:day.time,start:day.start,days:day.days,stage:day.stage,offset:day.offset,matchOverride:day.matchOverride};
          const original=__mzAudio.streetEvent,heard=[];__mzAudio.streetEvent=(k)=>heard.push(k);
          const site=k=>__mzLandmarks.sites.find(s=>s.key===k);
          const update=(s,n,rain=false)=>s.behavior.update(n,.5,5,rain?'rain':'sunny',-5,-6,false);
          const named=(s,n)=>s.root.children.filter(c=>c.name===n);
          try{
            day.days=300;day.time=0;day.select(2);const school=site('lifeSchoolEast');
            day.time=4;update(school,4);const first=named(school,'接孩子的电瓶车').filter(c=>c.visible).length;
            day.time=44;update(school,44);const last=named(school,'接孩子的电瓶车').filter(c=>c.visible).length;
            const shopping=site('lifeSamCarts'),cart=named(shopping,'会员店购物车 6')[0];update(shopping,8);const from=cart.position.x;
            update(shopping,29);const to=cart.position.x;
            const houses=site('lifeDogHuadi'),dog=named(houses,'小卷毛犬')[0];update(houses,4);const door=dog.position.clone();
            update(houses,31);const tree=dog.position.clone();update(houses,36);const pause=tree.distanceTo(dog.position);
            const estateGuests=houses.root.children.filter(o=>o.isGroup&&o!==dog&&o.children.length);
            const before=estateGuests.map(g=>g.position.clone());for(let n=0;n<24;n++)update(houses,35,true);
            const moved=estateGuests.filter((g,i)=>g.position.distanceTo(before[i])>2).length;
            const market=site('dailyOufeng');day.time=0;day.select(3);update(market,0);
            const shutStart=named(market,'食档卷帘')[0].scale.y;
            day.time=19;update(market,19);const shutEnd=named(market,'食档卷帘')[0].scale.y,sweeper=named(market,'收市后的环卫车')[0].visible;
            day.time=0;day.select(1);const work=site('samsConstruction');
            const cage=work.root.children.find(o=>o.isGroup&&Math.abs(o.position.x+4.12)<.01&&o.position.z===-6);
            update(work,1);const h=cage.position.y;update(work,12);const lunchtime=cage.position.y===h;
            day.select(0);let resumed=false;for(let t=13;t<170;t++){update(work,t);if(Math.abs(cage.position.y-h)>.05)resumed=true;}
            const stadium=site('lifeArenaPickup');day.matchOverride=true;day.time=55;update(stadium,55);const inactive=!named(stadium,'赛后接客出租车')[0].visible;
            day.time=68;update(stadium,68);const taxi=named(stadium,'赛后接客出租车')[0].visible,bus=named(stadium,'赛后接驳短巴')[0].visible;
            return {first,last,cartTravel:Math.abs(from-to),dogTrip:door.distanceTo(tree),pause,moved,shutStart,shutEnd,sweeper,lunchtime,resumed,inactive,taxi,bus,heard};
          }finally{Object.assign(day,old);__mzAudio.streetEvent=original;}
        },
        runoff(){const now=waterState.last;for(const u of [waterState.open,waterState.shade])u.value=1;waterState.update(now+51,false);const v=[waterState.open.value,waterState.shade.value];waterState.last=now;return v;},
        `:''}
        ${daily?`
        daily(){return {stage:day.stage,time:day.time,match:matchFrame(),position:[o9,s9],camera:_7.position.toArray(),roof:__mzRoofSound,bus:{...__mzBus.status,...__mzBus.bus,aboard:__mzBus.aboard},weather:__mzGame.weather};},
        age(seconds){day.start=vxt/1000-seconds;this.step(1);},
        site(key){const s=__mzLandmarks.sites.find(s=>s.key===key);
          return {visible:s.root.visible,walkable:__mzDoorClear(...e9[key].slice(0,2),0),objects:s.root.children.filter(c=>c.visible).map(c=>c.name)};},
        busTo(id){for(let i=0;__mzBus.status.stop!==id&&i<10000;i++)__mzBus.simulate(.1,vxt/1000+i*.1);this.step(1);},
        `:''}
        ${daily||viaduct?`
        bridgeAudit(){const h=deckAt(...e9.jinzhaiMain.slice(0,2)),a=h.a,q=11+Math.round((h.chain-11)/37)*37-a.along;
          const at=v=>[a.x+a.dx*(q+v),a.z+a.dz*(q+v),a.y+a.dy*(q+v)/a.len];
          const [x,z,y]=at(0),old=__mzAudio.bridgeJoint,heard=[];__mzAudio.bridgeJoint=(echo,gain)=>heard.push([echo,gain]);
          try{const t=vxt/1000;for(const v of [-1,1])__mzShelter(...at(v),t+.03*v,true,true,[]);
            const fake={position:{}};for(const v of [-1,1]){const [X,Z,Y]=at(v);Object.assign(fake.position,{x:X,z:Z,y:Y,speed:8});__mzShelter(x,z,K(x,z),t+1+.03*v,true,false,[{actor:fake}]);}
            return {heard,roof:__mzShelter(x,z,K(x,z),t+2,true,false,[]),x,z};
          }finally{__mzAudio.bridgeJoint=old;}
        },
        `:''}
        ${busDriverTest?`
          busDriveState(){
            const car=__mzBus.lines[0],{x,y,z,heading,halfLength,halfWidth}=car.bus,career=__mzDispatch.state;
            return {run:__mzBusDriver.state,x,y,z,heading,halfLength,halfWidth,speed:u9,
              camera:_7.position.toArray(),player:[o9,s9],view:__mzFirstPerson,mode:H('mode').textContent,
              privateCar:F9.position.toArray(),cash:career.cash,runs:career.busRuns,wear:career.wear,
              ai:car.status,aboard:car.aboard,prompt:H('ride').textContent};
          },
          busRoute(from,to){
            const line=__mzBus.lines[0];
            return {points:line.driverRoute(from,to,2),stops:line.stops.map(({x,z,yaw,px,pz,d,name,id})=>({x,z,yaw,px,pz,d,name,id}))};
          },
          busSilent(play){
            const draw=v7.render;
            try{v7.render=()=>{};return play();}finally{m9.clear();v7.render=draw;}
          },
          busMotion(keys){m9.clear();keys.forEach(k=>m9.add(k));q9(vxt+50);},
          busSpeedLimit(){
            const body=__mzBus.lines[0].bus;
            return __mzRoadSigns.junctions.speedLimit(vxt/1000,body,atmosphere.wet.value);
          },
          busPeople(){return U.children.filter(p=>p.name==='公交班次乘客'&&p.visible).map(p=>p.position.toArray());},
        `:''}
        ${finishTest?`
          finishPose(x,z,yaw,pitch=0,y=0){S9.positionAt(x,z,yaw,pitch,y);this.step(2);},
          finishStatus(){return {key:S9?.visit?.key,airport:S9?.airport?.stage,shop:v9?.active?'mall':_9?.active?'sam':null,prompt:S9?.prompt};},
          finishAudit(){
            const render=v7.render,maps=new Map();
            const fixtures=new Set(),windows=new Set(),trays=[];let glass=0,contacts=0;
            try{
              v7.render=function(scene,camera){
                scene.traverseVisible(mesh=>{
                  const mat=mesh.material,t=mat?.map;
                  if(t?.name.startsWith('Interior finish / ')){
                    const kind=mat.userData.finish??t.name.split(' / ')[1];
                    const surface=mat.roughnessMap;
                    maps.set(kind,Boolean(t.userData.decoded&&(!mat.userData.finish||surface?.userData.decoded&&surface===mat.bumpMap&&surface!==t)));
                    if(mat.userData.reflectsFixtures)fixtures.add(kind);
                    if(mat.userData.reflectsWindows)windows.add(kind);
                  }
                  if(mesh.name.includes('玻璃')&&mat?.isShaderMaterial&&mat.transparent)glass++;
                  if(mat?.name==='室内 · 软接触阴影')contacts+=mesh.count??1;
                  if(mesh.name==='安检传送带 · 行李托盘')trays.push(mesh.position.z);
                });
                render.call(this,scene,camera);
              };
              this.step();
            }finally{v7.render=render;}
            return {maps:Object.fromEntries(maps),fixtures:[...fixtures],glass,windows:[...windows],contacts,trays};
          },
          legacyTreeAudit(){
            const group=U.getObjectByName('合肥乔木'),matrix=new _7.matrixWorld.constructor();
            let silhouettes=0,leafy=0;
            U.traverse(mesh=>{
              if(mesh.geometry!==k7||!mesh.isInstancedMesh)return;
              for(let i=0;i<mesh.count;i++){
                mesh.getMatrixAt(i,matrix);const p=matrix.elements;
                const sx=Math.hypot(p[0],p[1],p[2]),sz=Math.hypot(p[8],p[9],p[10]);
                if(Math.abs(sx-2.5)<.01&&Math.abs(sz-2.4)<.01&&p[5]>2.09&&p[5]<3.11)silhouettes++;
              }
            });
            group.traverseVisible(mesh=>{if(mesh.isInstancedMesh&&mesh.geometry.hasAttribute('treeFlex'))leafy+=mesh.count;});
            return {silhouettes,leafy};
          },
        `:''}
        freeze(){stoppedTestFrame=true;cancelAnimationFrame(pendingTestFrame);},
        play(){if(stoppedTestFrame){stoppedTestFrame=false;requestAnimationFrame(q9);}},
        step(count=1,dt=.05){
          const draw = v7.render;
          try {
            for(let i=0;i<count;i++){
              v7.render=i===count-1?draw:function(scene,camera){
                if(this.getRenderTarget())draw.call(this,scene,camera);
              };
              q9(vxt+dt*1000);
            }
          } finally {
            v7.render=draw;
          }
        },
        flush(){q9(performance.now());},
        ${groundTest?`
        beihaiGround(){
          this.go('roadSignSpotJunctionBeihai');this.setWeather('sunny');day.select(1);
          this.poseAt(383,-16.76,-1.565,-.145);this.step(4);
          U.updateMatrixWorld(true);
          const outdoor=U.children.filter(mesh=>mesh.isMesh&&mesh.visible&&
            (mesh.material?.userData?.groundFinish||mesh.userData.streetSurface)&&!mesh.material?.alphaTest);
          function inspect(x,offset){
            const z=-21.9-(x-266.1)*.7/141+offset,y=K(x,z),hits=[];
            const ray={ray:new Er(new N(x,y+1.3,z),new N(0,-1,0)),near:0,far:2.3};
            for(const mesh of outdoor)mesh.raycast(ray,hits);
            hits.sort((a,b)=>a.distance-b.distance);
            const hit=hits[0];
            return {type:hit?.object.material.userData?.groundFinish??hit?.object.userData.streetSurface,
              h:hit&&Math.round((hit.point.y-y)*1000),open:__mzDoorClear(x,z,0)};
          }
          const verge=[281,310,340,367,381].map(x=>({
            x,carriageway:inspect(x,0),walk:inspect(x,5.09),green:inspect(x,7.36)
          }));
          const tags=new Map();
          for(const mesh of U.children){
            const material=mesh.material,profile=material?.userData?.groundFinish;
            if(profile)tags.set(profile,(tags.get(profile)??0)+1);
          }
          const programs=v7.info.programs.map(p=>p.getUniforms().map).filter(p=>p.groundMoisture);
          return {verge,profiles:Object.fromEntries(tags),programs:programs.length,
            stencil:programs.some(p=>p.trenchMask&&p.mzCityAtlas&&p.mzCityAtlasReady)};
        },
        beihaiMoisture(){
          const point=new N(374,K(374,-16.92)+.136,-16.92).project(_7);
          const gl=v7.getContext(),x=Math.round((.5+.5*point.x)*gl.drawingBufferWidth),
            y=Math.round((.5+.5*point.y)*gl.drawingBufferHeight);
          const pixels=new Uint8Array(9*9*4);
          const read=wet=>{
            waterState.open.value=wet;
            v7.render(U,_7);
            gl.readPixels(x-4,y-4,9,9,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            let total=0;
            for(let i=0;i<pixels.length;i+=4)total+=pixels[i]+pixels[i+1]+pixels[i+2];
            return total/243;
          };
          const prior=waterState.open.value;
          let dry,wet;
          try{dry=read(0);wet=read(1);}finally{waterState.open.value=prior;}
          return {dry,wet};
        },
        groundView(key,terrain){
          this.go(key);this.cityView(key);this.step(3);
          const matches=U.children.filter(mesh=>mesh.name.includes(terrain)&&mesh.geometry);
          return {name:terrain,parts:matches.length,
            ready:matches.some(mesh=>mesh.visible&&
              v7.properties.get(mesh.material).currentProgram?.getUniforms().map.groundMoisture),
            profile:matches[0]?.material.userData.groundFinish};
        },
        `:''}
        ${skylineTest?`
        skylineRead(){
          this.go('roadSignSpotJunctionBeihai');this.setWeather('sunny');day.select(1);
          this.poseAt(367.6,-19.95,-.8145,.0165);this.step(5);
          U.updateMatrixWorld(true);
          const towers=U.children.filter(o=>o.userData.cityTower),caps=U.children.filter(o=>o.material?.color?.getHex()===11973793);
          const targets=[
            [3.02,438.66,100,[-41.3,10.4,428.3,445.9]],
            [-165.25,313.52,99,[-184.8,-133.1,305.2,323.9]]
          ];
          const samples=targets.map(([x,z,height,[left,right,near,far]])=>{
            const hits=[],ray={ray:new Er(new N(x,height+9,z),new N(0,-1,0)),near:0,far:20};
            for(const mesh of [...towers,...caps])if(mesh.visible)mesh.raycast(ray,hits);
            hits.sort((a,b)=>a.distance-b.distance);
            if(!hits.length)return {x,z};
            const {object,point}=hits[0],geometry=object.geometry;
            const pos=geometry.attributes.position,index=geometry.index;
            let walls=0,services=0;
            for(let i=0;i<(index?.count??pos.count);i+=3){
              const ids=index?[index.getX(i),index.getX(i+1),index.getX(i+2)]:[i,i+1,i+2];
              if(!ids.every(j=>pos.getX(j)>=left&&pos.getX(j)<=right&&pos.getZ(j)>=near&&pos.getZ(j)<=far))continue;
              const y=ids.map(j=>pos.getY(j));
              if(Math.min(...y)<K(x,z)+8&&Math.max(...y)>height-1)walls++;
              if(Math.min(...y)>height+1.0)services++;
            }
            const part=N7.find(row=>row.mesh===object);
            let farCulled=false;
            if(part){
              farCulled=!xbt(part,4000,4000,false);
              xbt(part,o9,s9,f9);
            }
            return {x,z,top:point.y,shared:object.userData.cityTower??false,walls,services,farCulled};
          });
          return {groups:towers.length,visible:towers.filter(m=>m.visible).length,
            oldCaps:caps.length,samples,draws:v7.info.render.calls};
        },
        skylineRoofView(){
          __mzCullWorld(26,471,true);
          _7.position.set(25,132,483);_7.lookAt(-16,98,435);w7.position.copy(_7.position);
          v7.render(U,_7);
        },
        `:''}
        ${trafficVisuals?`
        async fleetMotion(){
          const fleet=carPool(__mzTHREE,new __mzTHREE.Group(),__mzLoadAsset,__mzGlow,makePlateTexture,'QA 路面车辆');
          const electric={id:101,electric:true},regular={id:102};
          const add=(style,model,speed=7,heading=0,brake=false,blink=0)=>fleet.add(
            {x:5,z:4,heading},0,model,'#57748a',speed,true,brake,.05,blink,style);
          await Promise.all(['car-sedan','car-suv'].map(model=>__mzLoadAsset(model)));
          fleet.begin();
          const a=add(electric,'suv'),b=add(regular,'sedan');
          fleet.end();await Promise.resolve();
          const map=a.plateMat.map,license=a.root.userData.plateLabel;
          fleet.begin();
          const reserved=add(regular,'sedan'),turned=add(electric,'suv',4,.22,true,1);
          fleet.end();
          const front=turned.body.getObjectByName('wheel_fl'),rear=turned.body.getObjectByName('wheel_rl');
          const driven={roll:front.getObjectByName('wheel_fl_spin').rotation.x,steer:front.rotation.y,rear:rear.rotation.y,
            pitch:turned.root.rotation.x,brake:turned.tail.emissiveIntensity,head:turned.head.emissiveIntensity,
            turn:turned.root.getObjectByName('转向灯 · 左前').visible,
            plate:turned.root.userData.plateLabel,width:turned.plates[0].scale.x};
          fleet.begin();add(regular,'sedan');fleet.end();
          const hidden=!a.root.visible;
          fleet.begin();const returned=add(electric,'suv');fleet.end();
          return {driven,same:a===turned&&b===reserved&&returned===a&&map===returned.plateMat.map&&license===returned.root.userData.plateLabel,
            different:license!==b.root.userData.plateLabel,hidden,retained:returned.root.visible};
        },
        async mainTrafficView(key,night){
          this.go(key);this.setWeather(night?'night':'sunny');day.select(night?3:1);this.step(5);
          await Promise.all(['car-sedan','car-suv'].map(model=>__mzLoadAsset(model)));
          this.step(3);await Promise.resolve();
          const ranked=dxt.filter(r=>r.actor.position&&r.vehicle.userData.trafficLook)
            .sort((a,b)=>Math.hypot(a.actor.position.x-o9,a.actor.position.z-s9)-Math.hypot(b.actor.position.x-o9,b.actor.position.z-s9));
          const match=ranked[0];if(!match)return null;
          const view=()=>{
            const p=match.actor.position;if(!p)return;
            const c=Math.cos(p.heading),s=Math.sin(p.heading),x=p.x+c*4.2+s*4.5,z=p.z-s*4.2+c*4.5;
            this.poseAt(x,z,Math.atan2(p.x-x,p.z-z),-.135);
          };
          view();this.step(4);await Promise.resolve();view();this.step(1);
          const source=match.vehicle,plate=source.userData.plateLabel;
          const root=U.children.find(node=>node.name==='主城区 · 近景车辆'&&node.visible&&node.userData.plateLabel===plate);
          const body=root?.getObjectByName('body_shell'),head=root?.getObjectByName('hl_led_-1');
          return {plate,label:root?.userData.plateLabel,model:source.userData.trafficLook.model,
            paint:body?.material.defines?.MZ_ROAD_DUST,front:head?.material.emissiveIntensity,
            mount:root?.getObjectByName('前牌照')?.position.z,
            old:source.visible,replacement:source.userData.nearReplacement,wheel:Boolean(root?.getObjectByName('wheel_fl_spin')),
            count:U.children.filter(node=>node.name==='主城区 · 近景车辆'&&node.visible).length,
            roadLight:__mzStreetLighting.emitters.includes('head')};
        },
        signalLensView(){
          this.setWeather('sunny');day.select(1);this.signalView(1);
          const group=U.children.find(node=>node.name==='街道灯控路口'&&node.userData.siteId===1);
          const mesh=group?.children.find(child=>child.geometry?.name==='信号灯 · 弧形遮光罩');
          return {hoods:mesh?.count??0,heads:group?.userData.pedestrianHeads??0,
            clock:group?.userData.signalClock};
        },
        `:''}
        get state(){
          const forward=_7.getWorldDirection(new N());
          return {x:o9,z:s9,heading:__mzWalkYaw,drive:d9,speed:u9,weather:__mzGame.weather,keys:[...m9,...(m9.touch??[])],
            draw:v7.info.render.calls,triangles:v7.info.render.triangles,forward:[forward.x,forward.z],
            citySites:__mzDistrict.sites.length,positionKey:w9,outside:!(C9||_9?.active||v9?.active||E9?.active)};
        },
        ${signals?`
        roadSignalAudit(){
          const network=__mzRoadSigns.junctions;
          let arms=0,paint=0,lines=0,checks=0,span=0;
          const probe=(arm,z)=>{const [x,Z]=arm.at(0,z);return {x,z:Z,heading:arm.yaw+Math.PI,halfLength:2,halfWidth:.8};};
          for(const s of network.sites){
            for(const a of s.arms){
              arms++;paint+=a.paint&1;lines+=a.paint>>1;
              const {current,elapsed}=s.clock.frame(0);
              const turns=a.exits.size?[...a.exits.keys()]:['straight'];
              span+=turns.length*current.total;
              for(const dir of turns)for(let t=0;t<current.total;t++){
                const [begin,end]=current.bands[a.axis][dir],expected=t>=begin&&t<end;
                const time=t-elapsed,p=probe(a,2.10),n=probe(a,1.90);p.movement=dir;
                if(network.stopsTraffic(time,n,p)===expected || network.stopsTraffic(time,p,n))throw Error('stop line '+[s.id,a.name,t]);
                checks++;
              }
            }
          }
          const site=network.sites[1],a=site.arms[0],start=-site.clock.frame(0).elapsed;
          const engine=new jhe(K),car=engine.add({halfLength:2,halfWidth:.82},t=>{
            const z=14-4*(t-start);
            return {...probe(a,z),speed:4,visible:t>=start&&t<start+130};
          }),player={...probe(a,500),y:0};
          let stopped=0,through=false,crossingPhase;
          for(let i=0;i<2480;i++){
            const t=start+i*.05;engine.update(t,.05,a.x,a.z,300,player);
            if(!car.position)continue;
            const z=(car.position.x-a.x)*a.sn+(car.position.z-a.z)*a.cs;
            if(z>=1.99&&z<5.5&&car.position.speed<.15)stopped++;
            if(!through&&z<1.98){through=true;crossingPhase=site.clock.read(t,a.axis).state;}
          }
          return {sites:network.sites.length,arms,paint,lines,checks,span,stopped,through,crossingPhase};
        },
        trafficQueue(){
          const signals=__mzRoadSigns.junctions;
          const site=signals.sites.find(s=>Math.hypot(s.x+412,s.z+3292)<28);
          const arm=site.arms.find(a=>a.axis===0),p=(u,v)=>{const [x,z]=arm.at(u,v);return {x,z};};
          const course=queueLane([p(0,78),p(0,-43),p(24,-43),p(24,78),p(0,78)]);
          const control=(t,n,b)=>signals.stopsTraffic(t,n,b);
          control.speedLimit=signals.speedLimit;
          const test=swanTraffic({T:__mzTHREE},new __mzTHREE.Group(),[{course,name:'QA',pace:11.5}],K,control,
            {load:__mzLoadAsset,glow:__mzGlow,makePlate:makePlateTexture,touchesCar:Dy,touchesWalker:Oy});
          const [first,second]=test.cars;
          for(const car of test.cars)car.shiftRank=1;
          for(const [car,v] of [[first,18],[second,35]]){
            const speed=10.5,progress=78-v,pose=course.at(progress);
            car.shiftRank=0;car.progress=progress;car.speed=speed;
            car.pose={...pose,y:K(pose.x,pose.z),speed,halfLength:2.18,halfWidth:.94};
          }
          const player={...p(13,19),y:arm.floor,driving:false,radius:.42};
          const red=-site.clock.frame(0).elapsed,green=red+site.clock.frame(0).current.bands[arm.axis].straight[0]+2;
          const run=(time,frames)=>{
            for(let i=0;i<frames;i++)test.update(.05,time+i*.05,player,null,false,false,true);
          };
          const depth=car=>78-car.progress-car.pose.halfLength;
          run(red,16);
          const approach={speed:first.speed,gap:depth(first)};
          run(red+.8,180);
          const waiting={front:depth(first),spacing:second.progress<first.progress?first.progress-second.progress-4.36:0,
            stopped:[first.speed,second.speed]};
          run(green,110);
          const ground={...p(0,10),heading:arm.yaw+Math.PI,halfLength:2.18,y:arm.floor};
          return {approach,waiting,moved:depth(first)<-6&&depth(second)<waiting.front+waiting.spacing+3,
            dry:signals.speedLimit(red,ground,0),wet:signals.speedLimit(red,ground,1),
            elevated:Number.isFinite(signals.speedLimit(red,{...ground,y:arm.floor+7},0))};

        },
        signalView(id,showLanes=false){
          const site=__mzRoadSigns.junctions.sites[id],a=site.arms[showLanes?3:0],[x,z]=a.at(showLanes?.22:0,showLanes?28.2:19);
          if(showLanes){this.setWeather('sunny');day.select(1);}
          this.poseAt(x,z,a.yaw+Math.PI,showLanes?-.104:.09);this.step(3);
        },
        ${minor>=45?`
        crosswalkTraffic(){
          const network=__mzRoadSigns.junctions;
          const pairs=network.sites.flatMap(site=>site.arms.map(arm=>({site,arm})));
          const pair=pairs.filter(({arm})=>arm.axis===0&&(arm.paint&1)&&arm.width<=21)
            .sort((a,b)=>b.arm.width-a.arm.width)[0];
          if(!pair)throw Error('No wide crosswalk found');
          const {site,arm}=pair,frame=5-site.clock.frame(0).elapsed;
          const car=v=>{const [x,z]=arm.at(0,v);return {x,z,y:arm.floor,heading:arm.yaw+Math.PI,halfLength:2.12,halfWidth:.99,speed:7};};
          const before=car(2.52),after=car(1.9),at=car(15);
          return {painted:pairs.filter(({arm})=>arm.paint&1).length,width:arm.width,
            red:network.stopsTraffic(frame,after,before),held:network.yields(frame,after,before),
            brake:Number.isFinite(network.speedLimit(frame,at)),
            clear:!network.yields(frame+site.spec.walk+4,after,before),
            elevated:network.yields(frame,{...after,y:arm.floor+7},{...before,y:arm.floor+7})};
        },
        crosswalkView(clock,rain,night=false){
          const network=__mzRoadSigns.junctions,site=network.sites[1],arm=site.arms[0];
          const [x,z]=arm.at(arm.inbound*.5+1.85,1.75);
          const center=-(arm.width-arm.inbound)/2,[X,Z]=arm.at(center-1.2,-3.14);
          this.setWeather(rain?'rain':night?'night':'sunny');
          day.select(night?3:0);if(!night)day.offset+=76;
          this.poseAt(x,z,Math.atan2(X-x,Z-z),-.105);
          const base=night?1360:680,t=base-site.clock.frame(base).elapsed+clock-56,read=__mzCross,signals=__mzRoadSigns.update,sound=__mzAudio.streetEvent;
          const heard=[];
          __mzCross=(x,z,_,overview,info)=>read(x,z,t,overview,info);
          __mzRoadSigns.update=(x,z,overview)=>signals(x,z,overview,t);
          __mzAudio.streetEvent=(kind,...args)=>{if(kind==='crossing')heard.push(args);};
          try{this.step(2);}finally{__mzCross=read;__mzRoadSigns.update=signals;__mzAudio.streetEvent=sound;}
          const groups=U.children.filter(g=>g.name==='路口过街客流'&&g.visible);
          const people=groups.flatMap(g=>g.children.filter(p=>p.visible&&p.name.endsWith('向行人'))).flatMap(p=>{
            const dx=p.position.x-arm.x,dz=p.position.z-arm.z,u=dx*arm.cs-dz*arm.sn,v=dx*arm.sn+dz*arm.cs;
            if(Math.abs(u-center)>arm.width*.5+1.3||v< -4.1||v>11)return [];
            return [{u,v,yaw:p.rotation.y,rain:p.getObjectByName('行人雨伞')?.visible}];
          });
          const rendered=U.children.find(o=>o.name==='街道灯控路口'&&o.visible&&o.userData.siteId===site.id);
          return {count:groups.length,people,heard,span:arm.width,center,
            heads:rendered?.userData.pedestrianHeads,painted:site.arms.filter(a=>a.paint&1).length,
            draw:v7.info.render.calls,weather:__mzGame.weather,day:day.minute,reach:arm.walkReach};
        },
        `:''}
        `:''}
        ${gates?`
        entry(key){
          const s=__mzLandmarks.sites.find(s=>s.key===key);
          return {visible:s.root.visible,spawn:s.spawn,parts:s.root.children.length,clear:__mzDoorClear(...s.spawn.slice(0,2),0)};
        },
        gateApproach(key,offset,d){
          const s=__mzLandmarks.sites.find(s=>s.key===key);
          this.poseAt(s.x+s.cs*offset+s.sn*d,s.z-s.sn*offset+s.cs*d,s.yaw+Math.PI);
        },`:''}
        ${porch?`
        thresholds(doors){return doors.map(([n,x,z,yaw])=>{
          const test=d=>{const X=x+Math.sin(yaw)*d,Z=z+Math.cos(yaw)*d;return [Il(X,Z,.20),__mzDoorClear(X,Z,.20)];};
          return {n,samples:[2.45,1.90,1.62,1.23].map(test)};
        });},
        climbPorch(){
          const levels=[],draw=v7.render;
          try{
            v7.render=()=>{};
            for(let i=0;i<64;i++){q9(vxt+20);levels.push(+a9.toFixed(3));if(levels.at(-1)===.315)break;}
          }finally{v7.render=draw;}
          return [...new Set(levels)];
        },
        get currentFloor(){return C9?S9?.location?.floor:null;},
        porchView(p,lateral,distance){
          const [,x,z,a]=p,sn=Math.sin(a),cs=Math.cos(a);
          const X=x+sn*distance+cs*lateral,Z=z+cs*distance-sn*lateral;
          if(!__mzDoorClear(X,Z,0))throw Error('Exterior camera blocked '+p[0]+' at '+distance);
          this.poseAt(X,Z,Math.atan2(x-X,z-Z),.13);this.step(5);
        },
        `:''}
        ${grounds?`
        squareInspect(){
          const site=__mzLandmarks.sites.find(s=>s.key==='runyuanPlay'),child=site.root.getObjectByName('弯滑道上的孩子');
          return {stepHeights:[3.49,3.16,2.71].map(d=>Il(606,-152+d,0)),
            poolBlocked:!__mzDoorClear(606,-143.8,0),
            approach:[[602.9,-142],[608.65,-141],[606,-147.9]].map(([x,z])=>__mzDoorClear(x,z,0)),child:child?.position.toArray()};
        },
        grounds(){
          const sites=__mzLandmarks.sites.filter(s=>s.key.startsWith('runyuanDoor')||['runyuanFountain','runyuanPavilion','runyuanPlay','runyuanWestIndex','runyuanSouthIndex'].includes(s.key));
          return sites.map(s=>({key:s.key,visible:s.root.visible,solid:s.root.children.length>0,clear:__mzDoorClear(...s.spawn.slice(0,2),0),
            spawn:s.spawn,steps:[1.0,1.5,2.2].map(d=>__mzDoorClear(s.x+s.sn*d,s.z+s.cs*d,0))}));
        },
        `:''}
        ${residence||runyuanExpansion?`
        house(){return {loc:S9?.location,pos:S9?.position,prompt:C9?S9?.prompt:__mzStreetTarget()?.prompt,xyz:[o9,s9,a9],native:[!!Ubt(),Wbt(),Jbt(),Xbt()]};},
        turnTo(a,pitch=0){const ang=S9.position[2],low=S9.visit?.key==='runyuanStudy'?1:1.06;
          S9.orbit((ang-a)/.005,0);S9.orbit(0,1000);S9.orbit(0,-(pitch+low)/.003);},
        houseWalk(X,Z){
          const render=v7.render,speed=S9.visit?.key==='runyuanStudy'?3.55:2.4;
          try{v7.render=()=>{};for(let i=0;i<750;i++){
            const [x,z,a]=S9.position,d=Math.hypot(X-x,Z-z);if(d<.055)return;
            const b=Math.atan2(X-x,Z-z);S9.orbit((a-b)/.005,0);m9.add('KeyW');q9(vxt+Math.min(27,d/speed*1000));
            if(i>2&&Math.hypot(S9.position[0]-x,S9.position[1]-z)<.00001)throw Error('walking to '+[X,Z]+' blocked at '+JSON.stringify(this.house()));
          }throw Error('walk timed out');}finally{m9.delete('KeyW');v7.render=render;}
        },
        `:''}
        ${runyuanExpansion?`
        houseAdvance(count){const render=v7.render;v7.render=()=>{};try{this.step(count);}finally{v7.render=render;}},
        houseApproach(pin,distance=2.78){
          const [n,x,z,yaw]=pin,key=n===3?'runyuanBlock3':'runyuanDoor'+n;
          this.go(key);this.poseAt(x+Math.sin(yaw)*distance,z+Math.cos(yaw)*distance,yaw+Math.PI,.017);
        },
        houseClimb(){
          const steps=new Set(),draw=v7.render;v7.render=()=>{};
          try{for(let i=0;i<100;i++){q9(vxt+20);steps.add(+a9.toFixed(3));if(Math.abs(a9-.315)<.001)break;}}
          finally{v7.render=draw;}return [...steps];
        },
        houseDoors(pins){
          const results=[],draw=v7.render;v7.render=()=>{};
          try{for(const pin of pins){
            const [n]=pin;this.houseApproach(pin);m9.add('KeyW');const steps=this.houseClimb();m9.delete('KeyW');
            const target=__mzStreetTarget(),prior=[o9,s9],good=target?.residence?.number===n;
            const row={n,steps,good,floor:null,outside:false};results.push(row);
            if(!good||!__mzUseStreet())continue;
            this.step(1);row.floor=S9?.location?.number;row.modeledFloors=S9?.location?.floors;
            this.houseWalk(0,1.57);
            if(S9.use(__mzGame.showToast)===false)qbt(true);
            row.outside=!C9&&Math.hypot(o9-prior[0],s9-prior[1])<.075;
          }}finally{m9.delete('KeyW');v7.render=draw;}
          return results;
        },
        houseActors(){const out=[];S9.scene.traverseVisible(p=>{
          if(p.userData.mzPortrait)out.push([p.name,p.position.toArray(),p.userData.activity??'',p.userData.mzPortrait.age]);
        });return out;},
        studyEntry(){
          const entry=__mzDoors.examples.find(e=>e.key==='runyuanStudy');
          return entry&&{x:entry.x,z:entry.z,kind:entry.kind,key:entry.key,name:entry.name,
            hours:entry.shop.hours,options:this.canGo('visit-'+entry.key),clock:day.minute,phase:__mzStreetTarget()?.phase};
        },
        studyFacade(){
          const e=__mzDoors.examples.find(e=>e.key==='runyuanStudy'),shop=e.shop;
          for(const d of [6.0,5.2,4.25]){
            const x=e.x+shop.sin*d,z=e.z+shop.cos*d;
            if(__mzDoorClear(x,z,e.level)){this.poseAt(x,z,shop.yaw+Math.PI,.22);return true;}
          }return false;
        },
        studyTime(stage){day.select(stage);},
        `:''}
        ${streetLifeTest||streetRegression?`
        streetAudit(){
          const blocked=[],courierBlocked=[],rackBlocked=[],doorBlocked=[],missing=[];
          for(const p of __mzStreetLife.paths){let failed=false;for(let j=0;j<=12&&!failed;j++)for(const side of [-.47,.15,.53]){
            const a=p.half*(j/6-1);if(!__mzDoorClear(p.x+p.sin*a+p.cos*side,p.z+p.cos*a-p.sin*side,0)){failed=true;break;}
          }if(failed)blocked.push(p.id);}
          for(const [i,r] of __mzCyclists.couriers.entries()){
            const steps=Math.max(24,Math.ceil(r.period*2));for(let j=0;j<steps;j++){const p=r.sample(r.period*j/steps);if(!__mzDoorClear(p.x,p.z,0)){courierBlocked.push([i,r.scope]);break;}}
          }
          for(const p of __mzTown.markers)if(!__mzTown.views.has(p.key))missing.push(p.name);
          for(const p of __mzTown.stops){let ok=false;for(const f of [1.30,1.9,2.4,2.7])for(const side of [0,.65,-.65]){
            const x=p.x+p.sin*f+p.cos*side,z=p.z+p.cos*f-p.sin*side;
            if(__mzDoorClear(x,z,0)&&!__mzDoors.local(x,z,0)&&!__mzCivic.closest(x,z))ok=true;
          }if(!ok)rackBlocked.push(p.key);}
          for(const p of __mzDoors.shops)if(!__mzDoorClear(p.arrival[0],p.arrival[1],p.level))doorBlocked.push(p.name);
          return {families:__mzStreetLife.paths.length,couriers:__mzCyclists.couriers.length,estate:__mzCyclists.couriers.filter(r=>r.scope!=='街道').length,
            names:__mzTown.markers.map(p=>[p.name,p.key]),racks:__mzTown.stops.length,blocked,courierBlocked,rackBlocked,doorBlocked,missing};
        },
        deliveryAudit(){
          const by=new Map(),bad=[],families={},cells=new Set();let paired=0,staffed=0;
          for(const p of __mzTown.stops){if(!by.has(p.route))by.set(p.route,new Map());by.get(p.route).set(p.side,p);if(p.waitAt)staffed++;}
          for(const f of __mzStreetLife.paths){families[f.kind]=(families[f.kind]??0)+1;cells.add(Math.floor(f.x/500)+','+Math.floor(f.z/500));}
          for(const [id,ends] of by){
            if(ends.size!==2)continue;paired++;const c=__mzCyclists.couriers[id],seen=new Set();
            for(let t=0;t<c.period+12;t+=.25){
              const r=c.actor.sample(t);if(r.order==='送餐途中'&&!r.loaded||r.order==='返回取餐'&&r.loaded){bad.push([id,'cargo']);break;}
              if(r.order==='核对取餐'||r.order==='确认送达'){
                const p=ends.get(r.order==='核对取餐'?-1:1);
                if(Math.hypot(r.x-p.x,r.z-p.z)>7||r.speed!==0){bad.push([id,'stop']);break;}
                seen.add(r.order+r.loaded);
              }
            }if(seen.size!==4)bad.push([id,'incomplete transfer']);
          }
          return {paired,staffed,bad,families,cells:cells.size};
        },
        streetScene(){
          const e=__mzTown.views.get(w9),slot=e?.group==='life'&&e.p.kind!=='order'?__mzStreetLife.slots.get(e.p.id):null;
          return {key:w9,mode:H('mode').textContent,prompt:H('indoor-prompt').hidden?'':H('indoor-prompt').textContent,toast:H('game-toast').textContent,
            walk:!d9&&!f9,visible:__mzStreetLife.slots.size,pet:slot?.pet?.root.position.toArray(),tail:slot?.pet?.head.rotation.y,ball:slot?.ball?.position.toArray(),
            child:slot?.child?.group.position.toArray(),adult:slot?.adult?.group.position.toArray(),basket:slot?.trolley?.position.toArray(),
            leash:slot?.leash?.scale.y,riders:__mzCyclists.couriers.filter(c=>c.type>=4&&c.actor.position).map(c=>[c.street,c.type,c.actor.position.speed,c.actor.position.order]),draw:v7.info.render.calls};
        },
        streetLook(what=''){
          const e=__mzTown.views.get(w9),p=e.p;
          let x=p.x,z=p.z,h=p.kind==='order'?1.02:1.15,slot=e.group==='life'&&p.kind!=='order'?__mzStreetLife.slots.get(p.id):null;
          if(slot){const v=(slot.pet?.root??slot.child?.group??slot.adult.group).position;x=v.x;z=v.z;h=slot.pet?.root?.visible ? .64 : 1.03;}
          if(what==='courier'){
            const r=__mzCyclists.couriers[p.route].actor.position;if(!r)return false;
            x=r.x;z=r.z;h=1.06;
            for(const side of [1,-1])for(const d of [4.1,3.5,4.8]){const X=x+side*Math.cos(r.heading)*d-Math.sin(r.heading)*2.85,Z=z-side*Math.sin(r.heading)*d-Math.cos(r.heading)*2.85;
              if(__mzDoorClear(X,Z,0)){o9=X;s9=Z;a9=0;break;}}
          }
          g9=true;f9=d9=false;__mzFirstPerson=true;Q=Math.atan2(h-1.50,Math.max(1.2,Math.hypot(x-o9,z-s9)));
          __mzResetView(Math.atan2(x-o9,z-s9),Q);H('arrival-hint').hidden=true;H('game-toast').hidden=true;return true;
        },
        `:''}
        ${civic?`
        civicInventory(){
          const byKind={},byArea={},cells=new Set(),blocked=[],frontDoors=[];
          let worst=0;
          for(const p of __mzCivic.sites){
            byKind[p.key]=(byKind[p.key]??0)+1;byArea[p.area]=(byArea[p.area]??0)+1;cells.add(Math.floor(p.x/500)+','+Math.floor(p.z/500));
            const floor=K(p.x,p.z),delta=Math.max(...[-1,1].flatMap(i=>[-1,1].map(j=>Math.abs(floor-K(p.x+i*p.cos*p.spec[2]/2+j*p.sin*p.spec[3]/2,p.z-i*p.sin*p.spec[2]/2+j*p.cos*p.spec[3]/2)))));worst=Math.max(delta,worst);
            let accessible=false;
            for(const d of [1.3,1.7,1,1.95])for(const slide of [0,-.5,.5]){
              const dist=p.spec[3]/2+d,x=p.x+p.sin*dist+p.cos*slide,z=p.z+p.cos*dist-p.sin*slide;
              if(__mzDoorClear(x,z,0)&&!__mzDoors.local(x,z,0)&&(!__mzCivic.actions[p.key]||__mzCivic.closest(x,z)===p))accessible=true;
            }if(!accessible)blocked.push(p.id);
          }
          for(const e of __mzDoors.shops)if(!__mzDoorClear(e.arrival[0],e.arrival[1],e.level))frontDoors.push(e.key);
          return {byKind,byArea,cells:cells.size,spots:__mzCivic.sites.length,views:[...__mzCivic.views.keys()],blocked,frontDoors,worst};
        },
        civicState(){
          const a=__mzCivic.activity,object=__mzCivic.views.get(w9)?.p;
          return {location:w9,drive:d9,kind:object?.key,target:__mzStreetTarget()?.civic?.id,site:object?.id,uses:object?.uses??0,near:__mzCivic.nearby.length,
            prompt:H('indoor-prompt').hidden?'':H('indoor-prompt').textContent,toast:H('game-toast').textContent,fx:a.effects.filter(o=>o.visible).map(o=>o.name),
            ball:a.table?.visible?a.table.ball.position.toArray():null,broom:a.broom?.visible?a.broom.brush.position.x:null,
            clock:a.clocks.filter(r=>r.visible).map(c=>c.hands.map(h=>h.rotation.z)),draw:v7.info.render.calls};
        },
        civicLook(){
          const p=__mzCivic.views.get(w9).p;g9=true;__mzFirstPerson=true;
          const targetY=p.key==='clock'?2.15:p.key==='pingpong'?.96:Math.min(1.18,p.spec[4]*.54);
          const pitch=Math.atan2(targetY-1.50,Math.hypot(o9-p.x,s9-p.z));
          Q=pitch;__mzResetView(Math.atan2(p.x-o9,p.z-s9),pitch);H('arrival-hint').hidden=true;H('game-toast').hidden=true;
        },
        `:''}
        ${visits?`
        visits(){return {venues:__mzDoors.gates.map(p=>[p.key,p.name]),shops:__mzDoors.shops.length,examples:__mzDoors.examples.map(e=>['visit-'+e.key,e.name]),
          stalls:__mzMarkets.rows.length,markets:__mzMarkets.views.map(r=>r.key),signs:__mzRoadSigns.sites.length,
          types:__mzRoadSigns.labels.map((v,i)=>[v,__mzRoadSigns.sites.filter(p=>p[3]===i).length])};},
        indoors(){return {room:S9?.visit?.name,kind:S9?.visit?.kind,inside:C9,position:S9?.visit?.key&&S9.position,action:H('indoor-prompt').hidden?'':H('indoor-prompt').textContent,mode:H('mode').textContent,
          target:__mzStreetTarget()?.prompt,world:[o9,s9,a9],walk:g9,drive:d9,map:f9};},
        checkDoorLocations(){
          const fail=__mzDoors.shops.filter(e=>__mzDoors.local(e.arrival[0],e.arrival[1],e.level)!==e).map(e=>e.name);
          const themes=[...new Set(__mzDoors.shops.map(s=>s.shop.themeId))].sort((a,b)=>a-b);
          return {fail,covered:themes.length,themes};
        },
        districtShops(){
          const entrances=new Map(__mzDoors.shops.map(e=>[e.shop,e]));
          return __mzRetail.shops.filter(shop=>shop.district).map(shop=>{
            const entry=entrances.get(shop),key=entry?'visit-'+entry.key:'';
            return {name:shop.theme.name,district:shop.district,theme:shop.themeId,hours:shop.hours,
              door:!!entry,pin:!!e9[key],key};
          });
        },
        districtPatrons(){
          const shop=__mzStreetTarget()?.door?.shop;
          if(!shop?.visits?.length||!__mzRetail.active.includes(shop))return null;
          const draw=v7.render,visitors=[];
          v7.render=function(scene,camera){if(this.getRenderTarget())draw.call(this,scene,camera);};
          const advance=t=>{day.offset-=t-vxt/1000;q9(t*1000);};
          try{
            const {route,value}=shop.visits[0];
            for(const phase of ['enter','leave']){
              const stage=route.stages.find(item=>item.phase===phase);
              const sample=stage.start-route.offset;
              const cycle=(Math.floor((vxt/1000-sample)/route.duration)+1)*route.duration;
              advance(sample+cycle+stage.time*.13);const before=value.z;
              advance(sample+cycle+stage.time*.86);visitors.push([phase,value.phase,before,value.z,value.visible]);
            }
          }finally{v7.render=draw;}
          return visitors;
        },
        streetAccess(){
          const saved=[o9,s9,a9,d9,f9,g9],issues=[],markets=[],menuKeys=new Set([...H('place').options].map(o=>o.value));
          d9=f9=false;g9=true;
          try{for(const e of __mzDoors.shops){
            [o9,s9,,a9]=e.arrival;if(Ubt()||Wbt()||Jbt()||Xbt())issues.push([e.key,e.name]);
          }
          for(const r of __mzMarkets.rows){let free=false;
            for(const f of [1.7,2.1,1.3])for(const side of [-.7,0,.7]){
              const x=r.x+Math.sin(r.yaw)*f+Math.cos(r.yaw)*side,z=r.z+Math.cos(r.yaw)*f-Math.sin(r.yaw)*side;
              if(__mzDoorClear(x,z,0)&&!__mzDoors.local(x,z,0))free=true;
            }if(!free)markets.push(r.id);
          }
          }finally{[o9,s9,a9,d9,f9,g9]=saved;}
          let closest=Infinity,point;for(const [key,v] of Object.entries(e9))for(const p of __mzFurniture.sites){
            const d=Math.hypot(p[0]-v[0],p[1]-v[1]);if(d<closest){closest=d;point=key;}}
          return {shadowed:issues,blockedStalls:markets,menuStalls:__mzMarkets.views.filter(v=>menuKeys.has(v.key)).length,closest,point};
        },
        roomTours(pairs){
          const draw=v7.render,errors=[];
          v7.render=function(scene,camera){if(this.getRenderTarget())draw.call(this,scene,camera);};
          try{for(const [key,name] of pairs){
            this.go(key);
            const shop=__mzStreetTarget()?.door?.shop;
            if(shop){
              const [opens,closes]=shop.hours;
              const duration=(closes-opens+1440)%1440;
              // Walkthrough timing is independent of the destination sweep and the previous room.
              this.tradeClock(duration?(opens+duration/2)%1440:720);
            }
            q9(vxt+50);const outside=[o9,s9,a9];
            gxt();q9(vxt+50);const room=S9,roomKey=room?.visit?.key;
            // A venue can display a floor or room name in place of its public name.
            if(!C9||(roomKey!==key&&'visit-'+roomKey!==key)){
              errors.push([key,name,'entry',this.indoors()]);continue;
            }
            const before=room.position;m9.add('KeyW');for(let j=0;j<27;j++)q9(vxt+50);m9.delete('KeyW');
            const after=room.position;if(Math.hypot(after[0]-before[0],after[1]-before[1])<1.4||room.prompt==='出门')errors.push([key,'walk',before,after]);
            gxt();if(!C9)errors.push([key,'exited from aisle']);
            // Standard rooms expose an information point. Custom room walkthroughs use their own interaction targets.
            if(room.exits?.info){
              const [px,pz]=before,goal=room.exits.info,queue=[[0,0]],visited=new Set(['0,0']);let reached=false;
              for(let i=0;i<queue.length&&!reached;i++){const [a,b]=queue[i],x=px+a*.5,z=pz+b*.5;if(Math.hypot(x-goal.x,z-goal.z)<1.7){reached=true;break;}
                for(const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]){const tag=(a+dx)+','+(b+dz);if(!visited.has(tag)&&room.clear(x+dx*.5,z+dz*.5)){visited.add(tag);queue.push([a+dx,b+dz]);}}}
              if(!reached)errors.push([key,'disconnected route']);
            }
            m9.add('KeyS');for(let j=0;j<27;j++)q9(vxt+50);
            // These concourses spawn inside the threshold, with a short walk back to the exterior doors.
            if(key==='visit-luogangTerminalDoor'||/^visit-southRail(North|South)Door$/.test(key)){
              for(let j=0;j<14&&!/^(返回停机坪|返回广场)$/.test(room.prompt);j++)q9(vxt+50);
            }
            m9.delete('KeyS');gxt();q9(vxt+50);
            if(C9||Math.hypot(o9-outside[0],s9-outside[1],a9-outside[2])>.1)errors.push([key,'exit',outside,[o9,s9,a9]]);
          }}finally{v7.render=draw;m9.clear();}return errors;
        },
        visitLook(yaw,pitch){if(S9?.visit&&C9)S9.orbit((S9.position[2]-yaw)/.005,-pitch/.003);else{g9=true;__mzFirstPerson=true;__mzResetView(e9[w9][2],pitch);Q=pitch;}},
        `:''}
        ${hechaiTest?`
        hechaiStreet(){
          const {anchors,connections,routes}=__mzHechai,blocked=[];
          let samples=0;
          for(const [key,{walk}] of Object.entries(connections))for(const [i,[X,Z]] of walk.slice(1).entries()){
            const [x,z]=walk[i],n=Math.max(1,Math.ceil(Math.hypot(X-x,Z-z)/.62));
            let miss=0,first,last;
            for(let j=0;j<=n;j++){
              const px=x+(X-x)*j/n,pz=z+(Z-z)*j/n;samples++;
              if(!cityBounds(px,pz,.42)||!__mzDoorClear(px,pz,0)||__mzAtlas.waterAt(px,pz)){
                const point=[+px.toFixed(2),+pz.toFixed(2)];first??=point;last=point;miss++;
              }
            }
            if(miss)blocked.push({key,i,first,last,miss});
          }
          return {anchors,connections,routes:routes.map(r=>[r.name,r.points]),blocked,samples,north:e9.hechaiNorthPortal};
        },
        hechaiExterior(key){
          const [x,z]=__mzHechai.connections[key].gate,door=__mzDoors.gates.find(e=>e.key==='visit-'+key);
          const yaw=door.exitYaw,origin=__mzHechai.connections[key].walk.at(-2);
          const s=Math.sin(yaw),c=Math.cos(yaw);
          const [px,pz]=[[10.42,-3.4],[9.68,3.2],[8.49,-2.70],[7.86,2.41]].map(([d,u])=>[x+s*d+c*u,z+c*d-s*u])
            .find(([X,Z])=>__mzDoorClear(X,Z,0))??origin;
          this.poseAt(px,pz,Math.atan2(x-px,z-pz),.052);this.venueAdvance(4);
        },
        hechaiState(){
          const room=C9&&S9?.visit?.kind==='hechai'?S9:null;
          return {inside:C9,key:room?.visit.key,position:room?.position,level:room?.level,seated:room?.seated,world:[o9,s9,a9],
            prompt:room?.prompt??__mzStreetTarget()?.prompt,note:H('game-toast').hidden?'':H('game-toast').textContent};
        },
        hechaiInterior(){
          const draw=v7.render;let scene;
          try{v7.render=s=>{scene=s;};q9(vxt+50);}finally{v7.render=draw;}
          const objects={},finishes=new Set(),visitors=[];
          scene.traverseVisible(o=>{
            const style=o.material?.userData.finish;
            if(style)finishes.add(style);
            if(o.name.includes('展签')||/白砖大穹顶|悬挂钢板装置|可切换画面|输送线 · 装配托盘|蓝光展馆导览/.test(o.name)){
              (objects[o.name]??=[]).push({at:o.getWorldPosition(new N()).toArray(),texture:o.material?.map?.version??0});
            }
            if(o.userData.mzPortrait)visitors.push([o.name,...o.position.toArray(),o.userData.activity]);
          });
          return {objects,finishes:[...finishes],visitors};
        },
        hechaiVisitors(frames){
          const draw=v7.render,room=S9,states=new Set(),blocked=[];
          let scene,samples=0;
          try{
            v7.render=s=>{scene=s;};
            for(let i=0;i<frames;i++){
              q9(vxt+50);
              if(i%23)continue;
              scene.traverseVisible(o=>{
                if(!o.userData.mzPortrait||!o.name.endsWith(' · 参观者'))return;
                const {x,z}=o.position,activity=o.userData.activity;
                states.add(activity);samples++;
                if(!room.clear(x,z))blocked.push([+x.toFixed(2),+z.toFixed(2),activity]);
              });
            }
          }finally{v7.render=draw;}
          return {states:[...states],samples,blocked};
        },
        `:''}
        ${heritageTest?`
        heritageAccess(){
          const paths=__mzOldTown.guideRoute;
          const arrivals=Object.fromEntries(['Li','Mingjiao','Sanguo'].map(name=>[name,e9['visit-oldTown'+name]]));
          const samples={};
          for(const [key,points] of Object.entries(paths)){
            let level=0,maxLevel=0,total=0,blocked=[];
            for(let i=1;i<points.length;i++){
              const [x,z]=points[i-1],[X,Z]=points[i],n=Math.ceil(Math.hypot(X-x,Z-z)/.33);
              for(let j=0;j<=n;j++){
                const p=x+(X-x)*j/n,q=z+(Z-z)*j/n;
                level=Il(p,q,level);maxLevel=Math.max(level,maxLevel);total++;
                if(!__mzDoorClear(p,q,level))blocked.push([+p.toFixed(2),+q.toFixed(2),+level.toFixed(2)]);
              }
            }
            samples[key]={total,maxLevel,blocked};
          }
          return {paths,arrivals,samples};
        },
        heritageState(){
          const room=C9&&S9?.visit?.kind==='oldTownVisit'?S9:null;
          return {name:room?.visit.key,position:room?.position,level:room?.level,world:[o9,s9,a9],
            prompt:room?.prompt??__mzStreetTarget()?.prompt,note:H('game-toast').hidden?'':H('game-toast').textContent};
        },
        heritageRoom(frames=1){
          const draw=v7.render,room=S9,blocked=[],activities=new Set();let scene,samples=0,people=0;
          try{v7.render=s=>{scene=s;};for(let i=0;i<frames;i++){
            q9(vxt+50);if(i%23)continue;people=0;
            scene.traverseVisible(o=>{
              if(!o.name.endsWith(' · 参观者'))return;
              people++;samples++;activities.add(o.userData.activity);
              const {x,z}=o.position;if(!room.clear(x,z))blocked.push([+x.toFixed(2),+z.toFixed(2),o.userData.activity]);
            });
          }}finally{v7.render=draw;}
          const ring=scene?.getObjectByName('三国馆 · 环形投影幕');
          return {people,samples,activities:[...activities],blocked,projection:ring?.material.map.version};
        },
        `:''}
        ${stadiumTest||hechaiTest||heritageTest?`
        venueAdvance(count){
          const draw=v7.render;
          try{v7.render=()=>{};this.step(count);}finally{v7.render=draw;}
        },
        venueLook(x,z,pitch=0){
          if(C9&&S9?.visit){
            const [px,pz,yaw]=S9.position;
            S9.orbit((yaw-Math.atan2(x-px,z-pz))/.005,1000);S9.orbit(0,-(pitch+1)/.003);
          }else{g9=__mzFirstPerson=true;__mzResetView(Math.atan2(x-o9,z-s9),pitch);Q=pitch;}
          H('arrival-hint').hidden=true;H('game-toast').hidden=true;
        },
        venueWalk(points){
          const draw=v7.render,room=C9?S9:null,where=()=>room?room.position.slice(0,2):[o9,s9];
          try{
            v7.render=()=>{};m9.add('KeyW');
            for(const [x,z] of points){
              const [fromX,fromZ]=where(),max=Math.ceil(Math.hypot(x-fromX,z-fromZ)*12)+14;
              let moved=false;
              for(let j=0;j<max;j++){
                const [px,pz]=where();if(Math.hypot(x-px,z-pz)<.29){moved=true;break;}
                const aim=Math.atan2(x-px,z-pz);
                if(room)room.orbit((room.position[2]-aim)/.005,0);
                else __mzResetView(aim,Q);
                q9(vxt+50);
              }
              if(!moved)throw Error(JSON.stringify({where:where(),goal:[x,z],height:room?.position?.[3]??a9}));
            }
          }finally{v7.render=draw;m9.delete('KeyW');}
          return where();
        },
        `:''}
        ${stadiumTest?`
        stadiumApproach(){
          const {markers,route,crossing,entrance,journeys}=__mzStadiumApproach;
          if(!route)return {markers:[]};
          const blocked=[];
          let metres=0,samples=0;
          for(const [i,[X,Z]] of route.route.slice(1).entries()){
            const [x,z]=route.route[i],span=Math.hypot(X-x,Z-z),n=Math.max(1,Math.ceil(span/1.1));
            metres+=span;
            let first,last,miss=0;
            for(let j=0;j<=n;j++){
              const f=j/n,px=x+(X-x)*f,pz=z+(Z-z)*f;samples++;
              if(!cityBounds(px,pz,.45)||!__mzDoorClear(px,pz,0)||__mzAtlas.waterAt(px,pz)){
                const point=[+px.toFixed(1),+pz.toFixed(1)];first??=point;last=point;miss++;
              }
            }
            if(miss)blocked.push({i,from:[x,z],to:[X,Z],first,last,miss});
          }
          const arm=crossing?.arms[0],time=2-crossing?.clock.frame(0).elapsed;
          const signal=arm?{green:crossing.clock.pedestrian(time).walk,red:!crossing.clock.pedestrian(time-11).walk,
            person:stadiumCrossingPose(crossing,arm,time,0).moving,arms:crossing.arms.length,ends:route.crossing}:null;
          return {markers:markers.map(({key,title,x,z})=>({key,title,x,z})),entrance:[entrance.x,entrance.z,entrance.level],
            journeys:journeys.length,signal,blocked,metres,samples,route:route.route,metroKeys:['swanA','swanB','swanC'].map(k=>[k,!!e9[k]])};
        },
        stadiumState(){
          const room=S9?.visit?.kind==='stadium'?S9:null;
          const root=__mzStadium.root,people=U.getObjectByName('主体育场 · 场内热身与观众');
          return {inside:C9,entry:room?.visit.key,world:[o9,s9,a9],location:room?.location,
            prompt:room?.prompt??__mzStreetTarget()?.prompt,metro:!!E9?.active,geo:root.visible,
            groups:people?.children.filter(o=>o.userData.mzPortrait).map(o=>[o.name,o.position.toArray(),o.userData.mzPortrait.skin]),
            instances:root.children.reduce((n,o)=>n+(o.count??0),0)};
        },
        stadiumDay(){this.setWeather('sunny');day.select(1);this.venueAdvance(2);},
        stadiumThresholdView(){
          const {entrance:{x,z,exitYaw}}=__mzStadiumApproach;
          const px=x+Math.sin(exitYaw)*6.3,pz=z+Math.cos(exitYaw)*6.3;
          if(__mzDoorClear(px,pz,0))this.poseAt(px,pz,exitYaw+Math.PI,.075);
          this.venueLook(x,z,.075);
        },
        stadiumAisle(f,section=S9.location.entrance){return bowl.point(bowl.center(section),f);},
        stadiumSignal(){
          const {crossing,route}=__mzStadiumApproach,[start,end]=route.crossing;
          const frame=crossing.clock.frame(vxt/1000);
          vxt+=(frame.current.total-frame.elapsed+1)*1000;
          this.poseAt(...start,Math.atan2(end[0]-start[0],end[1]-start[1]),-.045);
          this.venueAdvance(2);return route.crossing;
        },
        `:''}
        ${aquaticsTest?`
          aquaticsState(){return {inside:C9,name:S9?.visit?.name,prompt:C9?S9.prompt:__mzStreetTarget()?.prompt,position:S9?.position,world:[o9,s9]};},
          aquaticsPose(...args){S9.positionAt(...args);H('game-toast').hidden=true;},
          aquaticsApproach(key,camera=false){
            const door=__mzDoors.gates.find(d=>d.key===key),[x,z,yaw]=__mzDoors.destinations.get(key);
            const stage=U.getObjectByName('游泳馆 · 步行入口与等候客流'),site=stage.getObjectByName(door.name+' · 入馆导向');
            const flow=stage.getObjectByName('场站 · 进出与等候客流').children.filter(o=>o.visible&&o.userData.mzPortrait);
            if(camera&&__mzDoorClear(x-Math.sin(yaw)*5.4,z-Math.cos(yaw)*5.4,door.level))
              this.poseAt(x-Math.sin(yaw)*5.4,z-Math.cos(yaw)*5.4,yaw,.035);
            return {sign:site.children.some(o=>o.name.includes('服务台与观摩入口')),flow:flow.map(o=>[o.name,...o.position.toArray()]),clear:__mzDoorClear(x,z,door.level)};
          },
          aquaticsAudit(){
            const render=v7.render,room=S9,pools=[],swimmers=[],visitors=[];let scene;
            try{v7.render=s=>{scene=s;};q9(vxt+50);}finally{v7.render=render;}
            scene.traverseVisible(o=>{
              if(o.name.endsWith('波纹水面'))pools.push([o.name.split(' · ')[0],o.scale.x,o.scale.y,o.position.x,o.position.z,room.clear(o.position.x,o.position.z)]);
              if(o.name.endsWith('自由泳'))swimmers.push({name:o.name,x:o.position.x,z:o.position.z,
                arm:o.getObjectByName('armL').rotation.x,cap:o.userData.mzPortrait.hair,bones:o.getObjectByName('人物表面').skeleton.bones.length});
              if(o.userData.mzPortrait&&!o.name.endsWith('自由泳'))visitors.push(o.name);
            });
            return {pools,swimmers,visitors,clear:[[0,29],[0,22],[0,20.6]].every(q=>room.clear(...q))};
          },
        `:''}
        ${aquariumTest?`
        aquariumLook(yaw,pitch){
          S9.orbit((S9.position[2]-yaw)/.005,1000);S9.orbit(0,-(pitch+1)/.003);
          H('game-toast').hidden=true;
        },
        aquariumAudit(){
          const draw=v7.render,room=S9;
          let scene;
          try{v7.render=next=>{scene=next;};q9(vxt+50);}finally{v7.render=draw;}
          const names=['黑鳍礁鲨','绿海龟','蓝点魟','海月水母','珊瑚礁鱼群','隧道银色鱼群',
            '海底隧道 · 弧形亚克力','随水面移动的光纹'];
          const objects={},visitors=[];
          scene.traverseVisible(o=>{
            if(names.includes(o.name))(objects[o.name]??=[]).push({xyz:o.position.toArray(),n:o.count??1});
            if(o.name.startsWith('参观海洋馆的'))visitors.push({
              name:o.name,position:o.position.toArray(),clear:room.clear(o.position.x,o.position.z),
            });
          });
          const routes=[[-5.28,11.2],[5.25,11.2],[2.74,-4.0],[0,-4.0],[0,-15.6],[0,5.20]];
          return {objects,visitors,routes:routes.map(p=>room.clear(...p)),draws:v7.info.render.calls};
        },
        `:''}
        ${ads?`
        adScene(){
          const media=__mzMedia,sites=media.sites,distinct=new Set(sites.flatMap(p=>[p.id,p.next])),forms={},quadrants=[0,0,0,0];
          for(const p of sites){forms[p.form]=(forms[p.form]??0)+1;quadrants[(p.x>=0?1:0)+(p.z>=0?2:0)]++;}
          return {loaded:media.art.sheet.complete&&media.art.sheet.naturalWidth>0,
            campaigns:allCampaigns.length,visibleCampaigns:distinct.size,missing:allCampaigns.filter((a,i)=>!distinct.has(i)).map(a=>a.title),forms,quadrants,total:sites.length,rooms:media.rooms.size,
            housings:media.replacements.size,major:media.brands.length,active:media.visible,views:Object.keys(__mzMediaViews),
            newBays:__mzRetail.shops.filter(s=>s.surveyedBay).length,shopCount:__mzRetail.shops.length,spill:!!U.getObjectByName('灯箱在路面的倒光')?.visible};
        },
        adCamera(){const target=__mzMediaViews[w9];if(!target)return;
          g9=true;__mzFirstPerson=true;__mzResetView(e9[w9][2],target.pitch);H('arrival-hint').hidden=true;H('game-toast').hidden=true;},
        adStorefront(){
          const ball=new H9.Ball(.42);
          const sites=__mzRetail.shops.filter(b=>b.surveyedBay).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));
          for(const b of sites){
            const x=b.x+b.sin*5.8+b.cos*1.45,z=b.z+b.cos*5.8-b.sin*1.45;
            if(Math.abs(Il(x,z,0)-b.base)>.45||B9.intersectionWithShape({x,y:b.base+1,z},{x:0,y:0,z:0,w:1},ball))continue;
            o9=x;s9=z;a9=b.base;g9=true;f9=d9=false;__mzFirstPerson=true;
            __mzResetView(Math.atan2(b.x-x,b.z-z),.02);H('arrival-hint').hidden=true;H('game-toast').hidden=true;return b.id;
          }
          return null;
        },
        adCycle(second){const p=__mzMediaViews[w9].p;const phase=second?11:3;
          const next=(Math.ceil((vxt/1000+p.phase)/16)+1)*16+phase-p.phase;
          q9(next*1000);return {phase:Math.round((__mzMedia.art.clock.value+p.phase)%16),id:phase<8?p.id:p.next};},
        `:''}
        ${arenaTest?`
        arenaState(){return {inside:C9&&S9===__mzOlympicRoom,score:__mzOlympicRoom?.score??null,
          x:o9,z:s9,elevation:a9,prompt:H('ride').textContent,mode:H('mode').textContent,
          detail:H('status').textContent,courtSurfaces:U.children.filter(o=>o.material?.userData?.finish==='sportCourt').length};},
        arenaLook(yaw,pitch=0){
          if(C9){const from=S9.score;S9.orbit((from.yaw-yaw)/.005,0);}
          else {d9=f9=false;g9=__mzFirstPerson=true;__mzResetView(yaw,pitch);Q=pitch;}
          H('arrival-hint').hidden=true;
        },
        parkDrill(key,t){
          const site=__mzLandmarks.sites.find(o=>o.key===key);
          const time=t??vxt/1000;
          if(t!==undefined)site.behavior.update(time,.05,6,'sunny',0,0,false);
          const basket=site.root.children.find(o=>o.name==='高台篮球场'||o.name==='地面篮球半场');
          const ball=basket.children.find(o=>o.name.endsWith('篮球'));
          return {visible:site.root.visible&&basket.visible,phase:ball.userData.phase,ball:ball.position.toArray(),
            outfits:basket.children.filter(o=>o.userData.mzPortrait).map(o=>o.userData.mzPortrait.cut)};
        },
        `:''}
        ${citywide?`
        localState(){return {x:o9,z:s9,elev:a9,mode:H('mode').textContent,action:H('ride').textContent,
          prompt:__mzLandmarks.prompt,ball:__mzOlympicRoom?.score,outside:!(C9||v9?.active||_9?.active||E9?.active),
          visible:__mzFurniture.meshes.filter(m=>m.visible).reduce((sum,m)=>sum+m.count,0)};},
        visitChunk(keys){const draw=v7.render;v7.render=()=>{};
          try{return keys.map(key=>{this.go(key);const before=[o9,s9,w9],coords=e9[key],item=__mzAtlas.all.get(key);
            let arrived=coords&&Math.hypot(before[0]-coords[0],before[1]-coords[1])<.05;
            if(coords&&key.startsWith('motorPool-')){
              const [x,z,yaw]=coords,dx=before[0]-x,dz=before[1]-z;
              const forward=dx*Math.sin(yaw)+dz*Math.cos(yaw),side=dx*Math.cos(yaw)-dz*Math.sin(yaw);
              arrived=Math.hypot(F9.position.x-x,F9.position.z-z)<.05&&Math.abs(forward)<.05&&
                [0,1.86,2.25].some(offset=>Math.abs(Math.abs(side)-offset)<.05);
            }
            q9(vxt+50);const indoor=C9||!!v9?.active||!!_9?.active||!!E9?.active;
            const ok=item&&(indoor||arrived&&w9===key&&Number.isFinite(o9)&&Number.isFinite(s9))&&Number.isFinite(a9);
            return [key,!!ok,indoor?'indoor':__mzAtlas.at(o9,s9,a9).kind,indoor,ok?null:{before,after:[o9,s9,a9,w9],coords,indexed:!!item}];});}finally{v7.render=draw;}},
        checkFurniture(){let closest=Infinity,nearest=null;const groups=Array(9).fill(0),places=Object.entries(e9);
          for(const [x,z,angle,kind] of __mzFurniture.sites){groups[kind]++;for(const [key,p] of places){const d=Math.hypot(x-p[0],z-p[1]);if(d<closest){closest=d;nearest=[key,x,z];}}}
          return {allIndexed:[...H('place').options].every(p=>__mzAtlas.all.has(p.value)),groups,closest,nearest};},
        lookAhead(){const data=e9[w9];g9=true;__mzFirstPerson=true;__mzResetView(data[2],-.022);H('arrival-hint').hidden=true;H('game-toast').hidden=true;},
        faceBoard(){const b=S9.score,target=Math.atan2(-b.x,-20.85-b.z);S9.orbit((b.yaw-target)/.005,-50);},
        furnitureView(kind){const near=__mzFurniture.sites.filter(p=>p[3]===kind).sort((a,b)=>Math.hypot(a[0],a[1])-Math.hypot(b[0],b[1]))[0];
          const [x,z,angle]=near;o9=x+Math.sin(angle)*4.9;s9=z+Math.cos(angle)*4.9;a9=0;g9=true;f9=d9=false;__mzFirstPerson=true;__mzResetView(angle+Math.PI,-.15);},
        `:''}
        go(key){H('place').value=key;H('go').click();},
        canGo(key){return [...H('place').options].some(option=>option.value===key);},
        nearSite(id){
          const site=__mzDistrict.sites.find(p=>p.id===id);
          [o9,s9]=site.world(.15,-3.4);
          __mzResetView(site.yaw,Q);
        },
        setWeather(weather){
          for(let i=0;i<5&&weather!==__mzGame.weather;i++)H('light').click();
          H('game-toast').hidden=true;
        },
        ${community ? `
        get neighborhood(){return __mzNeighborhoods.sites.find(s=>'community'+s.index===H('place').value)},
        streetPose(side,along,angle,pitch=-.035){
          const s=this.neighborhood;[o9,s9]=s.world(side,along);a9=0;g9=true;d9=false;f9=false;
          __mzFirstPerson=true;Q=pitch;__mzResetView(s.yaw+angle,Q);
          H('arrival-hint').hidden=true;H('game-toast').hidden=true;
        },
        sampleStreet(count){
          const s=this.neighborhood, samples=[],render=v7.render;
          try{v7.render=()=>{};for(let i=0;i<count;i++){q9(vxt+50);
            const c=s.car,p=s.crossing,pose=c.pose;
            samples.push({t:s.time%40,walk:p.inside,px:p.x,speed:c.speed,along:(pose.x-s.x)*s.sin+(pose.z-s.z)*s.cos,
              side:(pose.x-s.x)*s.cos-(pose.z-s.z)*s.sin,blocked:__mzNeighborhoods.blocks(pose.x,pose.z,K(pose.x,pose.z),0,false,.42)});
          }}finally{v7.render=render;}
          return samples;
        },
        nativeSignals(){
          const units=U.children.filter(q=>q.name==='人行横道倒计时'),bad=[];
          const crossings=[...nhe,{ends:vhe,axis:2}];
          for(let clock=0;clock<70;clock++){
            Bbt(clock);
            for(const {ends,axis} of crossings)for(const [x,z] of ends){
              const head=units.find(u=>Math.abs(u.position.x-x)<.04&&Math.abs(u.position.z-z)<.04);
              if(!head){bad.push('missing unit');continue;}
              const state=t=>axis===2?_he(t):ry(t,axis)===2,green=state(clock);
              let remaining=1;while(remaining<99&&state(clock+remaining)===green)remaining++;
              const uv=head.children.slice(1).map(m=>m.geometry.attributes.uv);
              const digits=uv.map(u=>Math.floor(u.getX(0)*11));
              const color=uv[0].getY(0)<.51;
              if(digits[0]*10+digits[1]!==remaining||color!==green)bad.push(clock);
            }
          }
          Bbt(vxt/1000);return {units:units.length,bad};
        },
        verifyStreet(){
          const s=this.neighborhood,clear=(x,z)=>{const [wx,wz]=s.world(x,z);return !B9.intersectionWithShape({x:wx,y:.62,z:wz},{x:0,y:0,z:0,w:1},new H9.Ball(.32));};
          const probe=new H9.Ball(.42);
          const badSpawns=Object.entries(__mzNeighborhoods.spots).filter(([key,[x,z]])=>B9.intersectionWithShape({x,y:1,z},{x:0,y:0,z:0,w:1},probe)).map(([k])=>k);
          return {badSpawns,sites:__mzNeighborhoods.sites.length,loops:__mzNeighborhoods.sites.filter(s=>s.loop).length,
            signals:__mzNeighborhoods.sites.filter(s=>s.signal).length,visible:s.street.group.visible,
            benchClear:clear(s.street.seatX,s.street.seatZ),carClear:clear(s.street.carX,-7.5),laneClear:clear(0,0),
            visibleCars:U.children.filter(c=>c.name==='小区车辆'&&c.visible&&c.getObjectByName('wheel_fl')).length,
            phase:s.time%40,width:s.width};
        },` : ''}
        poseAt(x,z,yaw,pitch=-.015){d9=false;f9=false;g9=true;__mzFirstPerson=true;V9=new H9.Ball(.42);a9=u9=0;o9=x;s9=z;
          __mzResetView(yaw,pitch);H('arrival-hint').hidden=true;H('game-toast').hidden=true;},
        carAt(){F9.position.set(o9,.1+K(o9,s9),s9);F9.rotation.y=c9;},
        groundPose(){return {x:o9,z:s9,y:K(o9,s9),body:F9.position.y,tilt:F9.rotation.x,drive:d9};},
        gateState(){return {ped:__mzLandmarks.blocks(622.48,-34.66,Math.PI,false),car:__mzLandmarks.blocks(634.4,-34.66,Math.PI,true)};},
        riders(){
          return __mzCyclists.actors.filter(a=>a.actor.position).map(a=>({id:__mzCyclists.actors.indexOf(a),type:a.type,street:a.street,
            x:a.actor.position.x,z:a.actor.position.z,heading:a.actor.position.heading,speed:a.actor.position.speed}));
        },
        riderCamera(id){
          const a=__mzCyclists.actors[id].actor,p=a.position,h=p.heading,s=Math.sin(h),c=Math.cos(h);
          const x=p.x+c*3.9+s*2.3,z=p.z-s*3.9+c*2.3;
          this.poseAt(x,z,Math.atan2(p.x-x,p.z-z));Q=-.11;__mzResetView(c9,Q);
          return z9.blocksWalker({x:p.x,z:p.z,y:p.y,radius:.4});
        },
        worksite(){
          const site=__mzLandmarks.sites.find(s=>s.key==='samsConstruction'),crane=site.root.children.find(c=>c.isGroup&&c.position.y>26);
          const clear=(x,z)=>!B9.intersectionWithShape({x,y:1,z},{x:0,y:0,z:0,w:1},new H9.Ball(.42));
          return {visible:site.root.visible,crane:crane.rotation.y,stacks:[clear(1086,141),clear(1098,105)],gateOpen:clear(1121,114.5)};
        },
        cycles(){
          const sites=__mzCycles.sites,ids=__mzCycles.hubs.map(s=>s.key);
          const selected=sites.filter(s=>s.near?.visible);
          const missed=[],pathBlocked=[];let bikes=0,electric=0;
          const ball=new H9.Ball(.12),id={x:0,y:0,z:0,w:1};
          for(const s of sites)for(const c of s.cycles){
            if(c.type>=2)electric++;else bikes++;
            const [x,z]=s.world(c.offset,c.forward);
            if(!B9.intersectionWithShape({x,y:.66,z},id,ball))missed.push(s.id);
          }
          for(const s of sites.filter(s=>ids.includes('sharedCycles'+s.id))){
            for(let u=-s.count*.445;u<s.count*.445;u+=.55){
              const [x,z]=s.world(u,1.77);
              if(B9.intersectionWithShape({x,y:1,z},id,new H9.Ball(.42)))pathBlocked.push(s.id);
            }
          }
          const bad=Object.entries(e9).filter(([key,[x,z]])=>
            ids.includes(key)&&B9.intersectionWithShape({x,y:1,z},id,new H9.Ball(.42))).map(([k])=>k);
          return {sites:sites.length,bikes,electric,ids,selected:selected.map(s=>s.id),bad,missed,pathBlocked,
            simultaneous:sites.filter(s=>s.near?.visible&&s.far?.visible).length,
            matrices:selected.flatMap(s=>s.near.children.filter(m=>m.material?.vertexColors).map(m=>m.count))};
        },
        siteCheck(){const ball=new H9.Ball(.40),id={x:0,y:0,z:0,w:1};return __mzLandmarks.sites.map(s=>({key:s.key,clear:!B9.intersectionWithShape({x:s.spawn[0],y:1,z:s.spawn[1]},id,ball)}));},
        playerFan(){const f=P9.getObjectByName('玩家手中的折扇');return {visible:f?.visible??false,arm:P9.userData.mzRig.armR.rotation.x};},
        siteParts(key,names){const site=__mzLandmarks.sites.find(s=>s.key===key);
          return names.map(name=>{const p=site.root.getObjectByName(name);if(!p)return null;
            return {pos:p.position.toArray(),rot:p.rotation.toArray().slice(0,3),visible:p.visible,light:p.intensity,texture:p.material?.map?.version,user:p.userData};});},
        get clock(){return vxt/1000;},
        actorTrace(key,names,frames,every){
          const render=v7.render,trace=[];try{v7.render=()=>{};for(let i=0;i<frames;i++){q9(vxt+50);if(i%every===0)trace.push(this.siteParts(key,names));}}finally{v7.render=render;}
          return trace;
        },
        cityView(key){const [x,z,yaw]=e9[key];this.poseAt(x,z,yaw);},
        streetLife(){const s=__mzNeighborhoods.sites.at(-1);return {route:s.loop.total,carSpeed:s.car.speed,walking:s.crossing.inside,car:s.car.distance,phase:s.time%40};},
        streetTrace(){const render=v7.render,samples=[];try{v7.render=()=>{};for(let i=0;i<1800;i++){q9(vxt+50);if(i%5===0)samples.push(this.streetLife());}}finally{v7.render=render;}return samples;},
        resetMission(){H('missionBtn').click();},
        sceneName(name){return Boolean(U.getObjectByName(name));},
        upgradedBody(){const {torso}=P9.userData.mzRig;return torso.parent.isSkinnedMesh===true||torso.children.some(child=>child.name==='torso');},
        ${storefrontTest?`
        shopFrontage(key,category){
          const [x,z]=e9[key];
          const door=__mzDoors.shops.filter(d=>!d.shop.legacy&&d.shop.theme.category===category&&Math.hypot(d.x-x,d.z-z)<130)
            .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
          if(!door)return null;
          const [px,pz,yaw,level]=door.arrival;
          this.poseAt(px,pz,yaw,-.075);a9=level;
          this.step(8);
          const aprons=U.getObjectByName('沿街店面 · 石材过门坡');
          return { name:door.name, origin:[px,pz], active:__mzRetail.active.includes(door.shop),
            slabs:aprons.geometry.attributes.position.count, normal:aprons.geometry.attributes.normal.getY(0),
            surface:aprons.material.userData.finish, approach:__mzStreetTarget()?.prompt };
        },
        pavementStrips(){
          const layout=[];
          U.getObjectByName('淮河路与逍遥津').traverse(o=>{if(o.name==='淮河路 · 花岗岩边带')layout.push(o.geometry.attributes.position.count);});
          return layout;
        },
        storefrontImage(){
          const render=v7.render;let photo;
          v7.render=(scene,camera)=>{
            photo=scene.getObjectByName('门窗外 · 街景')?.material.map;
            render.call(v7,scene,camera);
          };
          try{this.step(1);}finally{v7.render=render;}
          return Boolean(photo?.isRenderTargetTexture&&photo.image.width===576&&photo.image.height===360);
        },
        `:''}
        ${retail ? `
        retailAt(key){
          const [x,z]=e9[key];
          return __mzRetail.shops.filter(shop=>Math.hypot(shop.x-x,shop.z-z)<50)
            .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))
            .map(({id,type,theme})=>({id,type,name:theme.name}));
        },
        get activeRetail(){return __mzRetail.active.map(({id,type,theme,door})=>({id,type,name:theme.name,door}));},
        auditRetail(){
          const categories={}, failures=[];
          let visitors=0, seated=0;
          for(const source of __mzRetail.shops){
            const shop={...source};
            categories[shop.type]=(categories[shop.type]||0)+1;
            initialiseLife(shop);
            for(const {route} of shop.visits){
              visitors++;
              for(const phase of ['enter','leave','visit']){
                const stage=route.stages.find(item=>item.phase===phase);
                const start=stage.start-route.offset;
                const before=patronAt(route,start+stage.time*.1,{});
                const after=patronAt(route,start+stage.time*.9,{});
                if(!before.visible||before.phase!==phase||after.phase!==phase)failures.push([shop.id,phase]);
                if(!Number.isFinite(before.x)||!Number.isFinite(before.z))failures.push([shop.id,'position']);
                if(phase==='enter'&&(before.z<.3||after.z>-.45))failures.push([shop.id,'entrance']);
                if(phase==='leave'&&(before.z>-.45||after.z<.3))failures.push([shop.id,'exit']);
                if(phase==='visit'&&(before.z>-1.5||before.walk!==0))failures.push([shop.id,'dwelling']);
                if(phase==='visit'&&stage.seat)seated++;
                if(phase==='visit'||shop.legacy)continue;
                const crossing=start+stage.time*Math.abs((.03-stage.from[1])/stage.dz);
                shop.door=0;
                for(let time=crossing-1;time<=crossing+.001;time+=.025)sampleLife(shop,time,.025);
                if(shop.door<.93)failures.push([shop.id,'door clearance',shop.door]);
              }
            }
          }
          return {total:__mzRetail.shops.length, names:new Set(__mzRetail.shops.map(shop=>shop.theme.name)).size,
            categories,visitors,seated,failures};
        },
        setShopShot(id,phase,side,ahead){
          const shop=__mzRetail.shops[id];
          o9=shop.x+shop.cos*side+shop.sin*ahead;
          s9=shop.z-shop.sin*side+shop.cos*ahead;
          a9=Math.max(0,shop.floor-K(o9,s9)-.12);
          g9=true;__mzFirstPerson=true;d9=false;Q=.037;
          __mzResetView(Math.atan2(shop.x-o9,shop.z-s9),Q);
          H('arrival-hint').hidden=true;H('game-toast').hidden=true;
          this.step(4);
          const route=shop.visits[0].route;
          const stage=route.stages.find(item=>item.phase===phase);
          const target=stage.start+stage.time*(phase==='visit'?.53:.42)-route.offset;
          const next=target+(Math.ceil((vxt/1000-target)/route.duration)+1)*route.duration;
          vxt=next*1000-1200;
          this.step(24);
          const person=shop.visits[0].value;
          return {phase:person.phase,z:person.z,open:shop.door,sitting:person.sit,active:__mzRetail.active.includes(shop)};
        },` : ''}
      };
    `;
    await route.fulfill({contentType:'text/javascript',body});
  });
  const start = Date.now();
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  try{
    await page.waitForFunction(() => document.getElementById('loading-screen').classList.contains('done')||document.getElementById('load-msg')?.textContent.includes('失败'), null, { timeout: 150000 });
  }catch(error){
    console.error('Game load state',await page.locator('#load-msg').textContent({timeout:2000}).catch(()=>''),[...errors],...assetPaths);
    throw error;
  }
  assert.ok(await page.locator('#loading-screen.done').count(),[...errors].join(' / '));
  await page.evaluate(() => testWorld.freeze());
  const bootMs = Date.now() - start;
  const cdp = await context.newCDPSession(page);
  const step = (frames = 1) => page.evaluate(count => testWorld.step(count), frames);
  const selectedShots=process.env.MZ_QA_SHOTS?.split(',');
  const snap = async name => {
    if(process.env.MZ_QA_NO_SHOTS==='1'||selectedShots&&!selectedShots.includes(name))return;
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
    writeFileSync(path.join(shotDirectory, name + '.jpg'), Buffer.from(data, 'base64'));
  };
  return { context, page, cdp, step, snap, bootMs };
}

async function chooseFrontage(page, key) {
  await page.locator('#menu-toggle').click();
  if(await page.locator('#drive-menu').isVisible()){
    const label=await page.locator('#place option[value="'+key+'"]').textContent();
    await page.locator('#drive-menu').click();
    await page.locator('#drive-search').fill(label.trim());
    await page.locator('#drive-list [data-key="'+key+'"]').first().click();
    await page.locator('#drive-go').click();
  }else{
    await page.locator('#place').selectOption(key);
    await page.locator('#go').click();
  }
  assert.equal(await page.locator('#menu-toggle').getAttribute('aria-expanded'), 'false');
}

async function checkResidentialCircuits(){
  const module=name=>import(pathToFileURL(path.join(fixtures,name+'.js')).href);
  const {communitySites}=await module('community-sites');
  const {laneLoop,phases,advanceCrossing,advanceLane}=await module('community-traffic');
  let passages=0,routes=0;
  for(const [name,x,z,yaw,width,signal,route] of communitySites){
    if(!route.length)continue;
    const site={x,z,yaw,width,signal,time:17,crossing:{inside:false,waiting:false,from:1,lastRun:-1,progress:0}};
    const loop=site.loop=laneLoop(site,route);
    const car=site.car={distance:loop.total-13.5,pose:loop.at(loop.total-13.5),speed:2.65};
    let stopped=false,completed=false;
    for(let i=0;i<Math.max(240,loop.total)*20;i++){
      site.time+=.05;
      const previous=car.distance,along=(car.pose.x-x)*Math.sin(yaw)+(car.pose.z-z)*Math.cos(yaw);
      advanceCrossing(site,.05,Math.abs(along)<4.2&&Math.hypot(car.pose.x-x,car.pose.z-z)<width/2+5);
      advanceLane(site,.05,()=>false);
      if(car.speed<.10&&Math.abs(along+5.05)<.25)stopped=true;
      if(car.distance<previous){
        assert.ok(!site.crossing.inside,name+' moved through an occupied crossing');
        assert.ok(!signal||phases(site.time).vehicle!=='red',name+' passed the signal on red');
        completed=true;passages++;
      }
    }
    assert.ok(stopped&&completed,name+' did not yield and complete a circuit');
    routes++;
  }
  console.log('Checked simulated circuits',{routes,passages});
}

async function checkStorefronts({ page, step, snap }) {
  const audit = await page.evaluate(() => testWorld.auditRetail());
  assert.ok(audit.total > 500);
  assert.ok(audit.names >= 40);
  assert.equal(audit.total - audit.categories.infill, 430);
  assert.ok(audit.visitors >= audit.total && audit.seated > 30);
  assert.deepEqual(audit.failures.slice(0, 20), []);
  assert.ok(await page.locator('#place optgroup[label="沿街店铺"] option').count() >= 7);
  for (const key of ['rongheyuanSouthApron', 'mixcWest', 'lianhuaMarketCourt']) {
    const shops = await page.evaluate(key => testWorld.retailAt(key), key);
    assert.ok(shops.filter(shop => shop.type === 'infill').length >= 2, key + ' had no surveyed row');
  }

  await chooseFrontage(page, 'mallShopWalk');
  await step(8);
  const brands = await page.evaluate(() => testWorld.activeRetail);
  for (const name of ['肯德基', '老乡鸡', '麦当劳']) assert.ok(brands.some(shop => shop.name === name));
  await page.evaluate(() => { document.getElementById('arrival-hint').hidden = true; });
  await snap('01-正大广场沿街三家餐厅');

  const kfc = brands.find(shop => shop.name === '肯德基').id;
  await page.evaluate(() => testWorld.setWeather('night'));
  const entered = await page.evaluate(id => testWorld.setShopShot(id,'enter',1.8,6.6),kfc);
  assert.equal(entered.phase, 'enter');
  assert.ok(entered.active && entered.open > .93 && entered.z < .1);
  await snap('02-夜间店铺与进门顾客');
  const seated = await page.evaluate(id => testWorld.setShopShot(id,'visit',1.8,6.6),kfc);
  assert.equal(seated.phase, 'visit');
  assert.ok(seated.sitting > .95 && seated.z < -2);
  await snap('03-店内用餐与排队');
  const exited = await page.evaluate(id => testWorld.setShopShot(id,'leave',1.8,6.6),kfc);
  assert.equal(exited.phase, 'leave');
  assert.ok(exited.open > .93 && exited.z > -.21);

  await page.evaluate(() => testWorld.setWeather('sunny'));
  for (const [key, name] of [
    ['oufengShopWalk', '04-欧风街橱窗'], ['huadiLotusShops', '05-华地润园社区底商'],
    ['shijiaWestShops', '06-繁华世家底商'], ['lianhuaMarketFrontage', '07-莲花农贸市场'],
  ]) {
    await chooseFrontage(page, key);
    await step(5);
    assert.ok(await page.evaluate(() => testWorld.activeRetail.length >= 3), key + ' was empty');
    await snap(name);
  }
  assert.deepEqual([...errors], []);
  console.log('Retail coverage, verified crossings and visible storefronts', audit);
}

try {
  if(storefrontTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1120,height:700},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {page,step,snap}=f, prefix=touch?'手机-':'';
    const interact=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(3);};
    try{
      await page.evaluate(()=>testWorld.tradeClock(780));
      const shopTypes=[
        ['mallShopWalk','dining','正大广场餐厅'],
        ['shijiaWestShops','pharmacy','繁华世家药房'],
        ['oldTownStreet','cafe','淮河路咖啡店'],
      ];
      const sample=touch?shopTypes.slice(0,1):shopTypes;
      const checked=[];
      for(const [place,category,title] of sample){
        const front=await page.evaluate(([key,kind])=>testWorld.shopFrontage(key,kind),[place,category]);
        assert.ok(front?.active&&front.slabs>=12&&front.normal>.45&&front.surface==='outdoorPavers',JSON.stringify(front));
        assert.equal(front.approach,'进入'+front.name,JSON.stringify(front));
        await snap(prefix+title+'街面');
        await interact();
        const inside=await page.evaluate(()=>testWorld.indoors());
        assert.equal(inside.room,front.name);
        if(!touch){await page.keyboard.down('KeyW');await step(5);await page.keyboard.up('KeyW');}
        await page.evaluate(()=>{testWorld.visitLook(.09,-.10);testWorld.step(2);});
        assert.ok(await page.evaluate(()=>testWorld.storefrontImage()));
        await snap(prefix+title+'入口');
        await interact();
        const outside=await page.evaluate(()=>testWorld.indoors());
        assert.equal(outside.inside,false);
        assert.ok(Math.hypot(outside.world[0]-front.origin[0],outside.world[1]-front.origin[1])<.12);
        checked.push(front.name);
      }
      await chooseFrontage(page,'oldTownStreet');
      await page.evaluate(()=>testWorld.visitLook(0,-.12));await step(3);
      const bands=await page.evaluate(()=>testWorld.pavementStrips());
      assert.ok(bands.length>=12&&bands.every(n=>n>=22));
      await snap(prefix+'淮河路石板步行街');
      const audit=await page.evaluate(()=>testWorld.auditRetail());
      assert.ok(audit.seated>25);
      assert.deepEqual(audit.failures.slice(0,16),[]);
      assert.deepEqual([...errors],[]);
      console.log('Street and room thresholds',JSON.stringify({touch,checked,sections:bands.length,visitors:audit.visitors,seated:audit.seated}));
    }finally{await f.context.close().catch(()=>{});}
  }
  if(peopleTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1140,height:724},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      if(portraitTest){
        const {page,step,snap}=f,prefix=touch?'手机-':'';
        const audit=await page.evaluate(()=>testWorld.castAudit());
        const {roster,...seen}=audit;
        console.log('Shared character art',JSON.stringify(seen));
        if(minor>=73)assert.ok(audit.ids.length>=30&&audit.ids.includes(40));
        else assert.deepEqual(audit.ids,Array.from({length:12},(_,i)=>i));
        assert.ok(audit.models>=100&&audit.atlases===1&&audit.nearFace&&audit.farFace&&audit.back);
        if(minor>=70){
          assert.deepEqual(audit.sizes,[[256,128],[480,1440]]);
          assert.ok(audit.details.physical&&audit.details.colors&&audit.stable&&audit.bodies>=28);
          assert.deepEqual(audit.details.types.sort((a,b)=>a-b),[0,1,2,3,4]);
          const styles=new Set(roster.map(p=>p.cut)),prints=new Set(roster.map(p=>p.pattern)),
            tones=new Set(roster.map(p=>p.skin)),pairs=new Set(roster.map(p=>p.age+'/'+p.gender));
          const figures=new Set(roster.map(p=>p.physique)),hair=new Set(roster.map(p=>p.hair));
          assert.equal(new Set(roster.map(p=>p.tiles.join(','))).size,46);
          assert.equal(pairs.size,14);assert.equal(tones.size,12);assert.equal(figures.size,6);
          assert.ok(styles.size>=12&&prints.size===7&&hair.size>=12&&roster.every(p=>p.bones===14));
          assert.ok(new Set(roster.map(p=>p.spacing.toFixed(3))).size>=9);
          if(minor>=73){
            const {residentProfiles,alternateResidentFace,residentFaceVariants,swimmerProfiles}=await import(pathToFileURL(path.join(fixtures,'cartoon-population.js')));
            const {cartoonRig}=await import(pathToFileURL(path.join(fixtures,'cartoon-mesh.js')));
            const faces=residentProfiles.map(profile=>cartoonRig(profile).face.features);
            const distinct=(key,items=faces)=>new Set(items.map(face=>JSON.stringify(key(face)))).size;
            const spread=key=>{
              const values=faces.map(key);
              return Math.max(...values)-Math.min(...values);
            };
            assert.equal(new Set(roster.map(p=>p.id)).size,43);
            assert.equal(distinct(face=>face),43);
            assert.equal(distinct(face=>face,faces.slice(40,44)),1,'Player face matches across four outfits');
            assert.ok(distinct(face=>face.eyes[1].taper)>=6&&spread(face=>face.eyes[1].x)>.019);
            assert.ok(spread(face=>face.eyes[1].y)>.027&&distinct(face=>face.brow.arch)===(minor>=84?7:5));
            assert.ok(spread(face=>face.nose.y)>.026&&spread(face=>face.mouth.y)>.022);
            assert.ok(distinct(face=>face.nose.width)>=5&&distinct(face=>face.mouth.corners)>=4);
            assert.ok(faces.every(face=>face.eyes[0].y>face.nose.y&&face.nose.y-face.mouth.y>=.031));
            if(minor>=77){
              const alternatives=residentProfiles.map(look=>alternateResidentFace(look));
              const all=faces.concat(alternatives.map(look=>cartoonRig(look).face.features));
              assert.equal(new Set([...residentProfiles,...alternatives].map(p=>p.faceIdentity)).size,85);
              assert.equal(distinct(face=>face,all),85);
              assert.ok(spread(face=>face.jaw)>.30&&spread(face=>face.eyes[0].upper+face.eyes[0].lower)>.021);
              assert.ok(spread(face=>face.eyes[1].y)>.043&&spread(face=>face.eyes[1].x)>.027);
              assert.ok(spread(face=>face.nose.bridge)>.013&&spread(face=>face.mouth.width)>.016);
              assert.ok(audit.ids.filter(id=>id>=46).length>=26,JSON.stringify(audit.ids));
              for(const design of [6,18,30,44]){
                const pair=await page.evaluate(id=>testWorld.compareResidentFaces(id),design);
                assert.deepEqual(pair.ids,[design,46+design]);
                assert.ok(pair.sprite&&!pair.sharedMesh);assert.notDeepEqual(pair.centers[0],pair.centers[1]);
              }
              const player=await page.evaluate(()=>testWorld.compareResidentFaces(40));
              assert.ok(player.sharedMesh);assert.deepEqual(player.centers[0],player.centers[1]);
              if(minor>=84){
                assert.equal(distinct(face=>face.faceLength,all),8);
                assert.equal(distinct(face=>face.eyes[0].upperPeak,all),8);
                assert.equal(distinct(face=>face.eyes[0].irisTone,all),4);
                assert.ok(spread(face=>face.eyes[1].y)>.048&&spread(face=>face.nose.y)>.039&&spread(face=>face.mouth.y)>.033);
                assert.ok(spread(face=>face.nose.lift)>.010&&spread(face=>face.mouth.taper)>.32);
                for(const [index,first] of faces.entries()){
                  if(alternatives[index]===residentProfiles[index])continue;
                  const next=all[faces.length+index],a=first.eyes[1],b=next.eyes[1];
                  assert.notEqual(a.upperPeak,b.upperPeak,`Eyelid contour for outfit ${index}`);
                  assert.notDeepEqual([first.nose.bridgeWidth,first.nose.lift],[next.nose.bridgeWidth,next.nose.lift],`Nose profile for outfit ${index}`);
                  assert.notEqual(first.mouth.taper,next.mouth.taper,`Lip shape for outfit ${index}`);
                  const repositioned=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.browY-b.browY),
                    Math.abs(first.nose.y-next.nose.y),Math.abs(first.mouth.y-next.mouth.y));
                  assert.ok(repositioned>.014,`Feature spacing for outfit ${index}`);
                }
                console.log('Individual facial proportions',JSON.stringify({identities:distinct(face=>face,all),
                  outlines:distinct(face=>face.faceLength,all),brows:distinct(face=>face.brow.arch,all),
                  eyelids:distinct(face=>face.eyes[0].upperPeak,all),lips:distinct(face=>face.mouth.taper,all)}));
              }
              if(minor>=86){
                const warm=color=>{
                  const [r,g,b]=color.slice(1).match(/../g).map(part=>parseInt(part,16));
                  return r>=220&&g>=177&&b>=132&&r>=g&&g>=b;
                };
                assert.equal(audit.skins.length,12);
                assert.ok([...audit.skins,...roster.map(p=>p.skin),...swimmerProfiles.map(p=>p.skin)].every(warm));
                assert.equal(residentFaceVariants,4);
                const looks=residentProfiles.flatMap(look=>Array.from({length:residentFaceVariants},(_,i)=>alternateResidentFace(look,i)));
                assert.equal(new Set(looks.map(p=>p.faceIdentity)).size,169);
                assert.equal(distinct(face=>face,looks.map(look=>cartoonRig(look).face.features)),169);
                assert.ok(audit.ids.filter(id=>id>=92).length>=54,'The new faces appear in the normal world simulation');
                for(const design of [6,18,25,31,44]){
                  const sample=Array.from({length:residentFaceVariants},(_,i)=>cartoonRig(alternateResidentFace(residentProfiles[design],i)).face.features);
                  assert.equal(distinct(face=>face.eyes[0].corner,sample),4);
                  assert.equal(distinct(face=>face.nose.bridge,sample),4);
                  assert.equal(distinct(face=>face.mouth.taper,sample),4);
                  const cast=await page.evaluate(id=>testWorld.compareResidentFaces(id,4),design);
                  assert.deepEqual(cast.ids,[design,46+design,92+design,138+design]);
                  assert.ok(cast.sprite&&cast.meshes===4&&cast.skins.every(v=>v===cast.skins[0]));
                }
                console.log('Expanded cast',JSON.stringify({faceVariants:169,warmSwatches:audit.skins.length,distantSprite:true}));
              }
            }
          }
          const grown=roster.filter(p=>p.age==='young'||p.age==='adult');
          const heights=grown.map(p=>p.height),widths=grown.map(p=>p.width);
          assert.ok(Math.max(...heights)-Math.min(...heights)>.18&&Math.max(...widths)-Math.min(...widths)>.10);
          for(const age of ['child','teen','young','adult','senior'])assert.ok(audit.ages.includes(age),age);
          console.log('Resident catalogue',JSON.stringify({designs:roster.length,demographics:pairs.size,styles:styles.size,
            patterns:prints.size,tones:tones.size,physiques:figures.size,hairstyles:hair.size,
            adultHeight:[Math.min(...heights),Math.max(...heights)],adultWidth:[Math.min(...widths),Math.max(...widths)]}));
        }else{
          assert.equal(audit.bodies,6);
          assert.deepEqual(audit.sizes,[[384,336],[384,256]]);
          assert.ok(audit.surface[0]===1024&&audit.surface[1]>400);
        }
        assert.deepEqual(audit.missing,[]);assert.equal(audit.legacy,0);
        if(faceCloseup){
          const requestedShots=process.env.MZ_QA_SHOTS?.split(',');
          const wants=name=>process.env.MZ_QA_NO_SHOTS!=='1'&&(!requestedShots||requestedShots.includes(prefix+name));
          const take=async (style,child,angle,label,design=child?6:18,alternate=false)=>{
            if(!wants(label))return;
            await page.evaluate(args=>testWorld.castHead(...args),[style,child,angle,2,design,alternate]);
            await snap(prefix+label);
          };
          await page.evaluate(()=>testWorld.setWeather('sunny'));
          await chooseFrontage(page,'oldTownStreet');await step(2);
          await take(1,false,0,version+'-01-眼周正面');
          await take(1,false,.72,version+'-02-发际线侧面');
          if(minor>=77){
            await take(1,false,0,version+'-同衣着另一张脸',18,true);
            if(!touch)await take(1,false,.72,version+'-同衣着侧脸',18,true);
          }
          if(minor>=86&&!touch){
            await take(1,false,0,version+'-同衣着第三张脸',18,2);
            await take(1,false,0,version+'-同衣着第四张脸',18,3);
          }
          if(!touch){
            if(minor>=84){
              for(const [design,label] of [[25,'中年'],[31,'长者']]){
                await take(0,false,0,version+'-'+label+'-正面',design);
                await take(0,false,0,version+'-'+label+'-同衣着',design,true);
              }
            }else if(minor>=73){
              for(const [design,angle,label] of [[19,0,'窄眼和平眉'],[23,.55,'眉眼与唇形'],[31,.28,'老人眼镜与上扬眉']]){
                await take(1,false,angle,version+'-'+label,design);
              }
            }
            if(minor>=70){
              if(wants(version+'-04-夹克与阔腿裤')){await page.evaluate(()=>testWorld.castPair(false));await snap(version+'-04-夹克与阔腿裤');}
              if(wants(version+'-05-衬衫与针织')){await page.evaluate(()=>testWorld.castPair(false,0,[2,3]));await snap(version+'-05-衬衫与针织');}
              if(wants(version+'-07-街区各年龄与体型')){
                await page.evaluate(()=>testWorld.castPair(false,0,[0,1],[31,2,6,14,20,29,30]));
                await snap(version+'-07-街区各年龄与体型');
              }
            }
            const childShots=['03-儿童近景','儿童杏眼与小嘴','06-儿童穿搭','儿童-正面','儿童-同衣着'];
            if(childShots.some(label=>wants(version+'-'+label))){
              await chooseFrontage(page,'runyuanPlay');await step(2);
              await take(0,true,.20,version+'-03-儿童近景');
              if(minor>=84){
                await take(0,true,0,version+'-儿童-正面',7);
                await take(0,true,0,version+'-儿童-同衣着',7,true);
              }else if(minor>=73)await take(0,true,.36,version+'-儿童杏眼与小嘴',7);
              if(minor>=70&&wants(version+'-06-儿童穿搭')){await page.evaluate(()=>testWorld.castPair(true));await snap(version+'-06-儿童穿搭');}
            }
          }
        }else for(const [children,key,label] of [[false,'oldTownStreet','01-成年男女'],[true,'runyuanPlay','02-儿童角色']]){
          if(!touch)await chooseFrontage(page,key);else await page.evaluate(place=>testWorld.go(place),key);
          await step(4);
          const people=await page.evaluate(()=>testWorld.localCast());
          assert.ok(people.length>0&&people.every(p=>Number.isInteger(p.id)),JSON.stringify({key,people}));
          if(children)assert.ok(people.some(p=>p.child&&p.name.includes('孩子')),JSON.stringify(people));
          await page.evaluate(value=>testWorld.castPair(value),children);
          await snap(prefix+label);
          if(!touch&&!children){
            await page.evaluate(()=>testWorld.castPair(false,1.03));await snap('03-侧面与衣料');
            await page.evaluate(()=>testWorld.castPair(false,2.53));await snap('04-背面与发型');
          }
        }
        assert.deepEqual([...errors],[]);
      }else{
        const {reviewPeople}=await import('./qa_people.mjs');await reviewPeople({...f,touch,errors,chooseFrontage});
      }
    }
    finally{await f.context.close().catch(()=>{});}
  }
  if(treeTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1180,height:740},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      if(treeUnified){
        const prefix=touch?'手机-':'';
        const views=[
          ['swanTheatre','01-合肥大剧院引道'],['lifeDogHuadi','02-华地润园遛狗小径'],
          ['community0','03-小区花箱乔木'],['botanic-bonsai','04-植物园盆景']
        ];
        const result={};
        for(const [key,label] of views){
          result[key]=await f.page.evaluate(key=>testWorld.plantedView(key),key);
          if(key==='swanTheatre'){
            const pit=await f.page.evaluate(()=>testWorld.theatreTreePit());
            console.log('Theatre tree pit',pit);
            assert.ok(pit.clear&&pit.soil>.065&&pit.soil<.075&&pit.base>.08&&pit.base<.09,JSON.stringify(pit));
          }
          await f.snap(prefix+label);
        }
        const audit=await f.page.evaluate(()=>testWorld.unifiedPlants());
        console.log('World foliage audit',JSON.stringify({...audit,views:Object.fromEntries(views.map(([k])=>[k,result[k].length]))}));
        assert.equal(audit.shared,1);
        assert.ok(audit.treeBatches>30&&audit.shrubBatches>4&&audit.beds>30);
        assert.deepEqual(audit.missing,[]);
        assert.deepEqual(audit.old,[]);
        assert.deepEqual(audit.absent,[]);
        const at=(key,x,z)=>result[key].some(row=>Math.hypot(row.x-x,row.z-z)<.17);
        assert.ok(at('swanTheatre',-308.95,-3996.83)&&at('swanTheatre',-288.22,-3993.51));
        assert.ok(at('lifeDogHuadi',611.6,-140));
        assert.equal(result['botanic-bonsai'].filter(r=>r.name==='罗汉松'&&r.height>=1&&r.height<1.59).length,5);
      }
      const {reviewTrees}=await import('./qa_trees.mjs');
      await reviewTrees({...f,touch,errors,chooseFrontage,newTrees:minor>=41,unified:minor>=66});
    }
    finally{await f.context.close().catch(()=>{});}
  }
  if(oldTownTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1120,height:676},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewOldTown}=await import('./qa_old_town.mjs');await reviewOldTown({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(zoo){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1120,height:676},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewZoo}=await import('./qa_zoo.mjs');await reviewZoo({...f,touch,errors,chooseFrontage,minor});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(pool){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1120,height:676},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewPool}=await import('./qa_pool.mjs');await reviewPool({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(botanic){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1120,height:676},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewBotanic}=await import('./qa_botanic.mjs');await reviewBotanic({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(dashu){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1120,height:676},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewDashu}=await import('./qa_dashu.mjs');await reviewDashu({...f,touch,errors,chooseFrontage,minor});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(roadside){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1120,height:676},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewRoadside}=await import('./qa_roadside.mjs');await reviewRoadside({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(leijie){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1120,height:676},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewLeijie}=await import('./qa_leijie.mjs');await reviewLeijie({...f,touch,errors,chooseFrontage,minor});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(taxi){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1120,height:670},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      const {reviewTaxi}=await import('./qa_taxi.mjs');await reviewTaxi({...f,touch,errors,chooseFrontage});
    }
    finally{await f.context.close().catch(()=>{});}
  }
  if(cityTextures){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:960,height:610},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewCityTextures}=await import('./qa_city_textures.mjs');await reviewCityTextures({...f,touch,errors,chooseFrontage,minor});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(walkLinks){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:980,height:625},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      const {reviewWalkLinks}=await import('./qa_walk_links.mjs');
      await reviewWalkLinks({...f,touch,errors,chooseFrontage});
    }finally{await f.context.close().catch(()=>{});}
  }
  if(transitFrontages){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:960,height:610},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewTransitFrontages}=await import('./qa_transit_frontages.mjs');await reviewTransitFrontages({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(south&&!transitFrontages){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1120,height:674},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      if(arrivalsTest){const {reviewArrivals}=await import('./qa_south_arrivals.mjs');await reviewArrivals({...f,touch,errors,chooseFrontage,version});}
      else if(railRideTest){const {reviewRide}=await import('./qa_south_ride.mjs');await reviewRide({...f,touch,errors,chooseFrontage});}
      else{const {reviewSouth}=await import('./qa_south.mjs');await reviewSouth({...f,touch,errors,chooseFrontage});}
    }
    finally{await f.context.close().catch(()=>{});}
  }
  if(busDriverTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:844}:{width:1110,height:684},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewBusDriver}=await import('./qa_bus_driver.mjs');await reviewBusDriver({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(transitTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:844}:{width:1100,height:676},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewTransit}=await import('./qa_transit_interiors.mjs');await reviewTransit({...f,touch,errors,chooseFrontage,minor});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(finishTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:844}:{width:1110,height:684},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewFinishes}=await import('./qa_materials.mjs');await reviewFinishes({...f,touch,errors,chooseFrontage,distinctFinishes:minor>=46,extendedFinishes:minor>=48,detailedFinishes:minor>=50});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(foodTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:844}:{width:1080,height:665},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewFood}=await import('./qa_food.mjs');await reviewFood({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(commerce){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1080,height:660},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewCommerce}=await import('./qa_commerce.mjs');await reviewCommerce({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(waters){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1080,height:660},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewWater}=await import('./qa_waters.mjs');await reviewWater({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(viaduct){
    const touch=mode.endsWith('-mobile');
    const weatherOnly=process.env.MZ_QA_VIADUCT_WEATHER_ONLY==='1';
    const f=await prepare(touch?{width:390,height:820}:{width:1080,height:650},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {page,step,snap}=f;
    try{
      const details=await page.evaluate(()=>testWorld.viaductDetails());
      console.log('Viaduct inventory',JSON.stringify(details));
      if(minor>=68){
        assert.ok(details.panels>45&&details.shared===1&&details.index===1024);
        assert.ok(details.routes['金寨路高架']>8&&details.routes['长江西路高架桥']>=6,JSON.stringify(details.routes));
        assert.ok(details.materials['清水混凝土']>700&&details.materials['沥青铺装']>350&&details.materials['排水与金属构件']>200);
      }
      const look=(west,view)=>page.evaluate(([west,view])=>testWorld.viaductLook(west,view),[west,view]);
      const photos=(minor<68?'旧版-':touch?'手机-':'');
      await page.evaluate(()=>testWorld.setWeather('sunny'));
      if(weatherOnly)await look(true,'deck');else await step(5);
      const areas=weatherOnly?[]:[[false,'金寨路'],[true,'长江西路']];
      for(const [west,name] of areas){
        const pier=await look(west,'pier');
        if(!touch)await snap(photos+name+'桥墩');
        const under=await look(west,'under');
        await snap(photos+name+'桥下');
        const deck=await look(west,'deck');
        await snap(photos+name+'桥面');
        console.log(name,JSON.stringify({pier,under,deck}));
        assert.equal(under.floor,0);
        assert.ok(deck.floor>3&&deck.clear,JSON.stringify(deck));
        if(minor>=68){
          assert.ok(pier.clear&&under.clear&&!under.asphalt&&deck.asphalt&&Math.abs(deck.floor-deck.height)<.2,JSON.stringify({pier,under,deck}));
          assert.equal(under.shelter,'underDeck');assert.ok(under.lamps.includes('underpass'));
          assert.equal(deck.shelter,'');
        }
      }
      if(minor>=68){
        await page.evaluate(()=>{testWorld.setWeather('rain');testWorld.step(13,.23);});
        const rain=await look(true,'deck');
        const above=await page.evaluate(()=>testWorld.lightingDifference('deck'));
        console.log('Wet bridge deck illumination',JSON.stringify({lights:rain.lamps,above}));
        assert.ok(rain.lamps.includes('deck')&&above.bright>95,JSON.stringify({rain,above}));
        await snap(photos+'长江西路雨后桥面');
        await page.evaluate(()=>{testWorld.setWeather('night');testWorld.step(14);});
        const night=await look(true,'under');
        const below=await page.evaluate(()=>testWorld.lightingDifference('underpass'));
        assert.ok(night.lamps.includes('underpass')&&below.bright>95,JSON.stringify(below));
        await snap(photos+'长江西路夜间桥下');
        const sound=await page.evaluate(()=>testWorld.bridgeAudit());
        assert.equal(sound.roof,'underDeck');assert.deepEqual(sound.heard.map(v=>v[0]),[false,true]);
      }
      assert.deepEqual([...errors],[]);
    }finally{await f.context.close().catch(()=>{});}
  }
  if(lighting){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1080,height:660},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewLighting}=await import('./qa_lighting.mjs');await reviewLighting({...f,touch,errors,chooseFrontage,daylight:minor>=47});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(luogang){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1100,height:665},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewLuogang}=await import('./qa_luogang.mjs');await reviewLuogang({...f,touch,errors,chooseFrontage,airport:minor>=41});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(airportSim){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:844}:{width:1120,height:690},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewAirport}=await import('./qa_airport.mjs');await reviewAirport({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(vehicleAccess){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1080,height:660},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewVehicleAccess}=await import('./qa_vehicle_access.mjs');await reviewVehicleAccess({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(courier){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1050,height:665},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewCourier}=await import('./qa_courier.mjs');await reviewCourier({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(nanyan){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1080,height:660},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewNanyan}=await import('./qa_nanyan.mjs');await reviewNanyan({...f,touch,errors,chooseFrontage,northOnly:nanyanNorth});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(transferTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:844}:{width:1120,height:680},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewTransfers}=await import('./qa_transfers.mjs');await reviewTransfers({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(westService){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:800}:{width:1080,height:660},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewWestService}=await import('./qa_west_service.mjs');await reviewWestService({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(qingyuan){
    const touch=mode==='qingyuan-mobile';
    const f=await prepare(touch?{width:390,height:800}:{width:1080,height:658},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewQingyuan}=await import('./qa_qingyuan.mjs');await reviewQingyuan({...f,touch,errors,chooseFrontage});}
    finally{await f.context.close().catch(()=>{});}
  }
  if(feicui){
    const {reviewFeicui}=await import('./qa_feicui.mjs');
    const layouts=mode==='feicui-full'?[false,true]:[mode==='feicui-mobile'];
    for(const [index,touch] of layouts.entries()){
      if(index){await browser.close();browser=await launch();}
      const f=await prepare(touch?{width:390,height:800}:{width:1080,height:660},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
      try{await reviewFeicui({...f,touch,errors,chooseFrontage,minor});}finally{await f.context.close().catch(()=>{});}
    }
  }
  if(career){const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:960,height:600},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewCareer}=await import('./qa_career.mjs');await reviewCareer({...f,touch,errors});}finally{await f.context.close().catch(()=>{});}}
  if(swan){const touch=mode==='swan-mobile';const f=await prepare(touch?{width:390,height:800}:{width:1080,height:645},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewSwan}=await import('./qa_swan.mjs');await reviewSwan({...f,chooseFrontage,touch,errors});}finally{await f.context.close().catch(()=>{});}}
  if(swanStreet){const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:1000,height:620},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewSwanStreet}=await import('./qa_swan_streets.mjs');await reviewSwanStreet({...f,chooseFrontage,touch,errors});}finally{await f.context.close().catch(()=>{});}}
  if(lakeVenues){const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:1024,height:640},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewLakeVenues}=await import('./qa_lake_venues.mjs');await reviewLakeVenues({...f,chooseFrontage,touch,errors});}finally{await f.context.close().catch(()=>{});}}
  if(museums){const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:1040,height:640},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewMuseums}=await import('./qa_museums.mjs');await reviewMuseums({...f,chooseFrontage,touch,errors});}finally{await f.context.close().catch(()=>{});}}
  if(raceTest){const touch=mode==='race-mobile',f=await prepare(touch?{width:390,height:800}:{width:960,height:600},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewRace}=await import('./qa_race.mjs');await reviewRace({...f,touch,errors});}finally{await f.context.close().catch(()=>{});}}
  if(blocks){const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:960,height:600},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{if(bank){await chooseFrontage(f.page,'lifeLakesideSeat');await f.step(3);
        const act=async()=>{if(touch)await f.page.locator('#touch-ride').tap();else await f.page.keyboard.press('KeyF');await f.step(2);};
        await act();assert.ok((await f.page.evaluate(()=>testWorld.block())).bench);
        await f.snap((touch?'mobile-':'')+'waterside');await act();assert.equal((await f.page.evaluate(()=>testWorld.block())).bench,null);
        console.log('Waterfront',touch?'touch':'desktop','seat, view and stand passed');
        const audit=await f.page.evaluate(()=>testWorld.activityAudit()),transfer=await f.page.evaluate(()=>testWorld.transferAudit());
        assert.ok(audit.first===6&&audit.last===0&&audit.dogTrip>20&&audit.pause===0&&audit.moved>=2&&audit.cartTravel>6&&audit.resumed&&audit.lunchtime&&audit.sweeper&&audit.shutEnd>audit.shutStart&&audit.taxi&&audit.bus&&audit.inactive&&audit.heard.includes('hoist')&&audit.heard.includes('bell'),JSON.stringify(audit));
        assert.ok(transfer.landed&&transfer.bikeTravel>2,JSON.stringify(transfer));console.log('Activity and interchange audit',audit,transfer);assert.deepEqual([...errors],[]);
      }else{const {reviewBlocks}=await import('./qa_block_life.mjs');await reviewBlocks({...f,touch,chooseFrontage,errors});}
    }finally{await f.context.close();}}
  if(daily){const touch=mode==='daily-mobile',f=await prepare(touch?{width:390,height:800}:{width:960,height:600},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{const {reviewDaily}=await import('./qa_daily_life.mjs');await reviewDaily({...f,touch,chooseFrontage,errors});}finally{await f.context.close().catch(()=>{});}
  }
  if(skylineTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1080,height:680},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      const report=await f.page.evaluate(()=>testWorld.skylineRead());
      console.log('Mapped skyline and roof supports',JSON.stringify({touch,...report}));
      assert.ok(report.groups>=3&&report.visible>=2&&report.oldCaps===0);
      assert.ok(report.samples.every(s=>s.shared&&s.walls>=8&&s.services>=2&&s.farCulled&&s.top>99&&s.top<104));
      await f.snap((touch?'手机-':'')+'01-莲花路西南完整天际线');
      if(!touch){
        await f.page.evaluate(()=>testWorld.skylineRoofView());
        await f.snap('02-楼顶设备间与通风设施');
      }
      assert.deepEqual([...errors],[]);
    }finally{await f.context.close().catch(()=>{});}
  }
  if(groundTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1080,height:680},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const prefix=touch?'手机-':'';
    try{
      const report=await f.page.evaluate(()=>testWorld.beihaiGround());
      console.log('Beihai Road terrain and walk',JSON.stringify({touch,...report}));
      assert.ok(report.programs>=3&&report.stencil);
      assert.deepEqual(Object.keys(report.profiles).sort(),['concrete','earth','pavers','turf']);
      for(const row of report.verge){
        assert.equal(row.carriageway.type,'asphalt',JSON.stringify(row));
        assert.deepEqual(row.walk,{type:'pavers',h:136,open:true});
        assert.ok(row.green.type==='turf'&&row.green.h===96,JSON.stringify(row));
      }
      await f.snap(prefix+'01-北海路人行铺砖与绿带');
      const wet=await f.page.evaluate(()=>testWorld.beihaiMoisture());
      console.log('Paving colour under shared rain moisture',wet);
      assert.ok(wet.dry>35&&wet.wet<wet.dry-3,JSON.stringify(wet));
      if(!touch){
        await f.page.evaluate(()=>testWorld.setWeather('rain'));
        await f.step(96);
        await f.snap('02-北海路雨后路缘');
        await f.page.evaluate(()=>testWorld.setWeather('sunny'));
      }
      const zones=[
        ['feicuiLakePlaza','翡翠湖 · 磬苑地形'],['swanEastStreet','北侧城区 · 地表'],
        ['nanyanSouthD','南艳湖东区地形'],['southNorthSquare','龙川路 · 合肥南站地形'],
        ['leijieGate','宁国南路 · 罍街地形'],['luogangTerminal','骆岗公园地形'],
        ['oldTownStreet','老城 · 地形'],['dashuBus0','大蜀山 · 实测高程地形'],
        ['botanicSouth','董铺水库南岸 · 实测地形']
      ];
      const coverage=[];
      for(const [key,name] of touch?zones.filter((_,i)=>[0,3,7].includes(i)):zones){
        const result=await f.page.evaluate(([key,name])=>testWorld.groundView(key,name),[key,name]);
        coverage.push({key,...result});
        if(!touch&&key==='dashuBus0')await f.snap('03-大蜀山步道与林地');
        if(touch&&key==='southNorthSquare')await f.snap('手机-04-合肥南站北广场');
      }
      console.log('Ground terrain by district',JSON.stringify({touch,coverage}));
      assert.ok(coverage.every(row=>row.parts&&row.ready&&row.profile==='earth'),JSON.stringify(coverage));
      assert.deepEqual([...errors],[]);
    }finally{await f.context.close().catch(()=>{});}
  }
  if(trafficVisuals){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1080,height:680},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const prefix=touch?'手机-':'';
    try{
      const motion=await f.page.evaluate(()=>testWorld.fleetMotion());
      assert.ok(motion.same&&motion.different&&motion.hidden&&motion.retained,JSON.stringify(motion));
      const d=motion.driven;
      assert.ok(d.roll>.44&&d.steer>.08&&d.rear===0&&d.pitch>0&&d.brake>4&&d.turn&&d.width===.485,JSON.stringify(d));
      const look=night=>f.page.evaluate(n=>testWorld.mainTrafficView('roadSignSpotJunctionBeihai',n),night);
      const check=row=>assert.ok(row?.replacement&&!row.old&&row.plate===row.label&&row.wheel&&row.paint===1&&
        row.mount>(row.model==='suv'?2.30:2.26)&&row.count>=1&&row.count<=8,JSON.stringify(row));
      const day=await look(false);check(day);assert.ok(day.front<1);
      await f.snap(prefix+'01-主城区车模和车牌');
      const night=await look(true);check(night);assert.ok(night.front>2.5&&night.roadLight,JSON.stringify(night));
      await f.snap(prefix+'02-夜间车流与灯光');
      const signal=await f.page.evaluate(()=>testWorld.signalLensView());
      assert.ok(signal.hoods>=9&&signal.heads>=4&&Number.isFinite(signal.clock),JSON.stringify(signal));
      await f.snap(prefix+'03-立体信号灯遮光罩');
      assert.deepEqual([...errors],[]);
      console.log('Traffic model, phases and stable plates',JSON.stringify({touch,motion,day,night,signal}));
    }finally{await f.context.close().catch(()=>{});}
  }
  if(signals&&!trafficVisuals){
    const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:900,height:520},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const audit=await f.page.evaluate(()=>testWorld.roadSignalAudit());console.log('Traffic control audit',audit);
    assert.ok(audit.sites>=40&&audit.arms>=140&&audit.paint>80&&audit.lines>80&&audit.checks===audit.span&&audit.checks>audit.arms*48);
    assert.ok(audit.stopped>30&&audit.through&&audit.crossingPhase===2,'native traffic must wait and cross on green');
    if(minor>=41){
      const queue=await f.page.evaluate(()=>testWorld.trafficQueue());
      console.log('Braking and traffic queue',queue);
      assert.ok(queue.approach.speed<9.8&&queue.approach.gap>3,'brakes in advance');
      assert.ok(queue.waiting.front>=.45&&queue.waiting.front<1.13&&queue.waiting.spacing>1.05,'stopped ahead of line, room between cars');
      assert.ok(queue.waiting.stopped.every(x=>x<.1)&&queue.moved,'release queue on green');
      assert.ok(queue.dry>queue.wet&&!queue.elevated,'wet road and grade separation');
    }
    if(minor>=45){
      const held=await f.page.evaluate(()=>testWorld.crosswalkTraffic());
      assert.ok(held.painted>80&&held.red&&held.held&&held.brake&&held.clear&&!held.elevated,JSON.stringify(held));
      const sample=(time,rain=false,night=false)=>f.page.evaluate(([t,r,n])=>testWorld.crosswalkView(t,r,n),[time,rain,night]);
      const waiting=await sample(55.5);
      assert.ok(waiting.heads===waiting.painted*2&&waiting.people.length>=3&&
        waiting.people.every(p=>Math.abs(p.u-waiting.center)>waiting.span*.5),JSON.stringify(waiting));
      await f.snap((touch?'手机-':'')+'01-两侧路边等灯');
      const crossing=await sample(60.5,true);
      const within=crossing.people.filter(p=>Math.abs(p.u-crossing.center)<crossing.span*.5);
      assert.ok(within.length>=3&&within.some(p=>p.rain)&&crossing.heard.length===1,JSON.stringify(crossing));
      await f.snap((touch?'手机-':'')+'02-雨天双向过街');
      const leaving=await sample(72);
      assert.ok(leaving.people.some(p=>p.v>.5)&&leaving.people.every(p=>Math.abs(p.u-leaving.center)>leaving.span*.5),JSON.stringify(leaving));
      await f.snap((touch?'手机-':'')+'03-走上对岸人行道');
      const night=await sample(61,false,true);
      assert.ok(night.people.length<crossing.people.length&&night.people.length>=1&&night.people.every(p=>!p.rain),JSON.stringify(night));
      console.log('Crosswalk foot traffic, weather, day and vehicle yielding', {held,waiting,crossing,leaving,night});
    }
    const tours=await f.page.locator('#place option[value^="roadSignSpotJunction"]').count();
    assert.equal(tours,3,'all three signalised junctions are accessible from the place menu');
    await chooseFrontage(f.page,'roadSignSpotJunctionBeihai');await f.step(2);
    for(const [id,name] of [[1,'lianhua-beihai'],[18,'danxia-diezhang'],[32,'longchuan-qishan']]){
      await f.page.evaluate(id=>testWorld.signalView(id),id);await f.snap((touch?'mobile-':'')+name);
    }
    if(minor>=56){
      await f.page.evaluate(()=>testWorld.signalView(1,true));
      await f.snap((touch?'手机-':'')+'04-同向白线与导向箭头');
    }
    await f.page.evaluate(()=>{testWorld.setWeather('night');testWorld.signalView(1);});await f.snap((touch?'mobile-':'')+'night');
    assert.deepEqual([...errors],[]);await f.context.close();
  }
  if(gates){
    const mobile=mode.endsWith('-mobile');
    const f=await prepare(mobile?{width:390,height:800}:{width:960,height:600},mobile?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {page,step,snap}=f;
    for(const [key,shot,offset] of [['runyuanGate','south',-6.88],['runyuanWestGate','west',1.0],['runyuanNorthGate','north',4.47]]){
      await chooseFrontage(page,key);await step(4);
      const s=await page.evaluate(k=>testWorld.entry(k),key);assert.ok(s.visible&&s.parts>5&&s.clear,key+' '+JSON.stringify(s));
      await page.evaluate(p=>{testWorld.poseAt(...p,.10);testWorld.step(3);},s.spawn);
      await snap((mobile?'mobile-':'')+shot);
      await page.evaluate(([key,x])=>testWorld.gateApproach(key,x,4.15),[key,offset]);await step(20);
      const before=await page.evaluate(()=>testWorld.state);
      await page.keyboard.down('w');await step(88);await page.keyboard.up('w');
      const after=await page.evaluate(()=>testWorld.state);
      assert.ok(Math.hypot(after.x-before.x,after.z-before.z)>7.15,key+' approach '+JSON.stringify([before,after]));
    }
    assert.deepEqual([...errors],[]);await f.context.close();console.log('Three exterior landmarks and walk-throughs passed',mode);
  }
  if(porch){
    const mobile=mode.endsWith('-mobile');
    const f=await prepare(mobile?{width:390,height:800}:{width:960,height:600},mobile?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {page,step,snap}=f,doors=JSON.parse(readFileSync(path.join(root,'src/assets/runyuan-wayfinding.json'),'utf8')).doors;
    const rows=await page.evaluate(doors=>testWorld.thresholds(doors),doors);
    assert.equal(rows.length,24);
    for(const {n,samples} of rows){
      assert.deepEqual(samples.map(v=>+v[0].toFixed(3)),[0,.105,.210,.315],'steps of building '+n);
      assert.ok(samples.every(v=>v[1]),'blocked threshold at '+n);
    }
    const block3=doors.find(p=>p[0]===3),shot=name=>snap((mobile?'mobile-':'')+name);
    await chooseFrontage(page,'runyuanBlock3');await step(8);await shot('03-arrival');
    if(!mobile){
      for(const [n,key,lateral,distance] of [[1,'runyuanDoor1',0,6.75],[25,'runyuanDoor25',1.4,6.5],[3,'runyuanBlock3',-1.1,6.8]]){
        await chooseFrontage(page,key);
        await page.evaluate(([p,l,d])=>testWorld.porchView(p,l,d),[doors.find(p=>p[0]===n),lateral,distance]);
        await shot('building-'+n);
      }
    }
    await page.evaluate(p=>testWorld.porchView(p,0,2.78),block3);
    await page.keyboard.down('w');
    const climbed=await page.evaluate(()=>testWorld.climbPorch());
    await page.keyboard.up('w');assert.deepEqual(climbed,[0,.105,.21,.315]);
    const act=async()=>{if(mobile)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(4);};
    await act();assert.equal(await page.evaluate(()=>testWorld.currentFloor),1);
    await page.keyboard.down('s');await step(7);await page.keyboard.up('s');
    await act();assert.equal(await page.evaluate(()=>testWorld.state.outside),true);
    assert.deepEqual([...errors],[]);await f.context.close();
    console.log('24 entrances and 72 step heights, walking up the treads, entering and leaving the 3rd building checked',mode);
  }
  if(square){
    const mobile=mode.endsWith('-mobile'),f=await prepare(mobile?{width:390,height:800}:{width:960,height:600},mobile?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {page,step,snap}=f,shots=key=>snap((mobile?'mobile-':'')+key);
    const all=await page.evaluate(()=>testWorld.grounds());
    for(const [key,name,pitch] of [['runyuanPavilion','01-square',.055],['runyuanPlay','03-slides',.045],['runyuanFountain','04-stone-fountain',.05]]){
      await chooseFrontage(page,key);const site=all.find(s=>s.key===key);assert.ok(site.clear,key+' arrival');
      await page.evaluate(([spawn,pitch])=>{testWorld.poseAt(...spawn,pitch);testWorld.step(4);},[site.spawn,pitch]);await shots(name);
      if(key==='runyuanPavilion'){
        await page.evaluate(()=>{testWorld.poseAt(611.2,-145.7,-2.45,.22);testWorld.step(3);});await shots('02-rotunda');
      }
      if(key==='runyuanPlay'){
        const before=await page.evaluate(()=>testWorld.squareInspect().child);await step(24);
        const after=await page.evaluate(()=>testWorld.squareInspect().child);
        assert.ok(before&&after&&Math.hypot(...after.map((v,i)=>v-before[i]))>.12,'child moves on slide circuit');
      }
    }
    const audit=await page.evaluate(()=>testWorld.squareInspect());
    assert.deepEqual(audit.stepHeights,[.10,.20,.30]);assert.ok(audit.poolBlocked);assert.ok(audit.approach.every(Boolean),JSON.stringify(audit));
    await page.evaluate(()=>testWorld.poseAt(606,-147.8,Math.PI));await page.keyboard.down('w');
    const nearest=await page.evaluate(()=>{let d=Infinity;for(let i=0;i<12&&d>.9;i++){testWorld.step(4);const p=testWorld.state;d=Math.hypot(p.x-606,p.z+152);}return d;});
    await page.keyboard.up('w');assert.ok(nearest<1.0,'walk to rotunda centre '+nearest);assert.deepEqual([...errors],[]);
    await f.context.close();console.log('Square, rotunda steps, water-table barrier and routes, moving child and slide destinations checked',mode);
  }
  if(grounds&&!square){
    const f=await prepare({width:1024,height:640}),{page,step,snap}=f;
    const all=await page.evaluate(()=>testWorld.grounds()),doors=all.filter(s=>s.key.startsWith('runyuanDoor'));
    assert.equal(doors.length,23);assert.deepEqual(all.filter(s=>!s.clear||!s.solid).map(s=>s.key),[]);
    assert.deepEqual(doors.filter(s=>s.steps.some(v=>!v)).map(s=>s.key),[]);
    const raw=JSON.parse(readFileSync(path.join(root,'src/assets/runyuan-wayfinding.json'),'utf8'));
    const expected=[1,2,3,5,6,7,8,9,10,11,12,13,15,16,17,18,19,20,21,22,23,25,26,27];
    assert.deepEqual(raw.doors.map(d=>d[0]),expected);
    assert.deepEqual(doors.map(s=>Number(s.key.slice('runyuanDoor'.length))).sort((a,b)=>a-b),expected.filter(n=>n!==3));
    await chooseFrontage(page,'runyuanBlock3');await step(4);await snap('01-courtyard');
    for(const [key,shot] of [['runyuanDoor1','09-building-1'],['runyuanDoor25','10-building-25'],['runyuanSouthIndex','11-directory'],['runyuanFountain','12-fountain'],['runyuanPavilion','13-pavilion'],['runyuanPlay','14-playground']]){
      await chooseFrontage(page,key);const [x,z,yaw]=all.find(s=>s.key===key).spawn;
      await page.evaluate(([x,z,yaw,key])=>{testWorld.poseAt(x,z,yaw,key.includes('Door')?.14:key==='runyuanFountain'?-.10:.015);testWorld.step(6);},[x,z,yaw,key]);
      assert.ok((await page.evaluate(()=>testWorld.grounds())).find(s=>s.key===key).visible,key);
      await snap(shot);
    }
    await page.evaluate(()=>testWorld.poseAt(606,-147.8,Math.PI));await page.keyboard.down('w');
    const closest=await page.evaluate(()=>{
      let distance=Infinity;
      for(let i=0;i<10;i++){
        testWorld.step(5);const {x,z}=testWorld.state;
        distance=Math.min(distance,Math.hypot(x-606,z+152));if(distance<1.0)break;
      }
      return distance;
    });
    await page.keyboard.up('w');assert.ok(closest<1.2,'walking to middle of pavilion: '+closest);
    assert.deepEqual([...errors],[]);console.log('24 estate numbers, both directories, fountain, walk-in pavilion, play yard checked.');await f.context.close();
  }
  if(runyuanExpansion){
    const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:1024,height:640},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {reviewRunyuanExpansion}=await import('./qa_runyuan.mjs');
    const pins=JSON.parse(readFileSync(path.join(root,'src/assets/runyuan-wayfinding.json'),'utf8')).doors;
    await reviewRunyuanExpansion({...f,touch,chooseFrontage,errors,pins});await f.context.close();
  }
  if(residence){
    const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:1024,height:640},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {reviewRunyuan}=await import('./qa_runyuan.mjs');await reviewRunyuan({...f,touch,chooseFrontage,errors});await f.context.close();
  }
  if(streetLifeTest){
    const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:960,height:600},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {reviewLife}=await import('./qa_street_life.mjs');await reviewLife({...f,touch,chooseFrontage,errors});await f.context.close();
  }
  if(streetRegression){
    const f=await prepare(zhengdaTest||heritageTest?{width:1090,height:670}:{width:720,height:480}),page=f.page;
    const safety=await page.evaluate(()=>testWorld.streetAudit());
    for(const k of ['blocked','courierBlocked','rackBlocked','doorBlocked','missing'])assert.deepEqual(safety[k],[],k);
    assert.equal(safety.names.length,202);
    const result=await page.evaluate(()=>({original:testWorld.visits(),access:testWorld.streetAccess(),furniture:testWorld.checkFurniture(),civic:testWorld.civicInventory(),doors:testWorld.checkDoorLocations()}));
    assert.deepEqual(result.doors.fail,[]);assert.deepEqual(result.access.blockedStalls,[]);assert.deepEqual(result.access.shadowed,[]);
    assert.deepEqual(result.civic.blocked,[]);assert.deepEqual(result.civic.frontDoors,[]);assert.ok(result.furniture.allIndexed&&result.furniture.closest>3);
    const keys=await page.locator('#place option').evaluateAll(os=>os.map(o=>o.value)),failed=[];
    for(let i=0;i<keys.length;i+=55){const rows=await page.evaluate(ks=>testWorld.visitChunk(ks),keys.slice(i,i+55));failed.push(...rows.filter(row=>!row[1]));}
    assert.deepEqual(failed,[]);
    const tours=[...result.original.venues,...result.original.examples],rooms=[];
    for(let i=0;i<tours.length;i+=5)rooms.push(...await page.evaluate(ks=>testWorld.roomTours(ks),tours.slice(i,i+5)));
    assert.deepEqual(rooms,[]);assert.deepEqual([...errors],[]);
    console.log('Existing navigation and access',JSON.stringify({destinations:keys.length,rooms:tours.length,doors:result.original.shops,stalls:result.original.stalls,civic:result.civic.spots}));
    if(zhengdaTest){
      const {reviewZhengda}=await import('./qa_zhengda.mjs');
      await reviewZhengda({...f,touch:false,chooseFrontage,errors});
    }
    if(heritageTest){
      const {reviewOldTownVenues}=await import('./qa_heritage.mjs');
      await reviewOldTownVenues({...f,touch:false,chooseFrontage,errors});
    }
    await f.context.close();
  }
  if(civic&&!streetRegression){
    const touch=mode==='civic-mobile',f=await prepare(touch?{width:390,height:800}:{width:960,height:600},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {reviewCivic}=await import('./qa_civic.mjs');await reviewCivic({...f,touch,chooseFrontage,errors});await f.context.close();
  }
  if(visits&&!streetRegression&&!storefrontTest&&!aquariumTest){
    const touch=mode==='visits-mobile',fixture=await prepare(touch?{width:390,height:800}:{width:864,height:552},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {reviewVisits}=await import('./qa_visits.mjs');await reviewVisits({...fixture,touch,chooseFrontage,errors});await fixture.context.close();
  }
  if(ads){
    const touch=mode==='ads-mobile',fixture=await prepare(touch?{width:390,height:800}:{width:960,height:600},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {reviewAdvertising}=await import('./qa_advertising.mjs');
    await reviewAdvertising({...fixture,touch,chooseFrontage,errors});await fixture.context.close();
  }
  if(stadiumTest){
    const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:826}:{width:1110,height:685},
      touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      const {reviewStadium}=await import('./qa_stadium.mjs');
      await reviewStadium({...f,touch,errors,chooseFrontage});
    }finally{await f.context.close().catch(()=>{});}
  }
  if(hechaiTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:826}:{width:1120,height:692},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      const {reviewHechai}=await import('./qa_hechai.mjs');
      await reviewHechai({...f,touch,errors,chooseFrontage});
    }finally{await f.context.close().catch(()=>{});}
  }
  if(arenaTest){
    const touch=mode==='arena-mobile',f=await prepare(touch?{width:390,height:820}:{width:1080,height:670},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      const {reviewArena}=await import('./qa_arena.mjs');
      await reviewArena({...f,touch,errors,chooseFrontage,version});
    }finally{await f.context.close().catch(()=>{});}
  }
  if(aquariumTest){
    const touch=mode.endsWith('-mobile');
    const f=await prepare(touch?{width:390,height:820}:{width:1080,height:670},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try {
      const {reviewAquarium}=await import('./qa_aquarium.mjs');
      await reviewAquarium({...f,touch,chooseFrontage,errors,version});
    }finally{await f.context.close().catch(()=>{});}
  }
  if(aquaticsTest){
    const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:820}:{width:1050,height:650},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    try{
      const {reviewAquatics}=await import('./qa_aquatics.mjs');
      await reviewAquatics({...f,touch,chooseFrontage,errors});
    }finally{await f.context.close().catch(()=>{});}
  }
  if(citywide&&!streetRegression){
    const touch=mode==='citywide-mobile',f=await prepare(touch?{width:390,height:800}:{width:832,height:536},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {reviewCity}=await import('./qa_citywide.mjs');
    await reviewCity({...f,chooseFrontage,touch,errors});await f.context.close();
  }
  if(round){
    const {reviewRound}=await import('./qa_rounds.mjs');
    const touch=round===6||round===8;
    const fixture=await prepare(touch?{width:390,height:800}:{width:832,height:536},touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    await reviewRound({round,...fixture,chooseFrontage,errors,archive,shots});
    await fixture.context.close();
  }
  if(landmarks&&!round){
    const mobileMode=mode==='landmarks-mobile',gateMode=mode==='gate'||mode==='landmarks-full';
    const f=await prepare(mobileMode?{width:390,height:800}:{width:832,height:536},mobileMode?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {page,step,snap}=f;
    const go=async key=>{await chooseFrontage(page,key);await page.evaluate(k=>testWorld.cityView(k),key);await step(2);};
    const move=async(key,frames)=>{await page.keyboard.down(key);try{await step(frames);}finally{await page.keyboard.up(key);}};
    const pose=async(...p)=>{await page.evaluate(p=>testWorld.poseAt(...p),p);await step(1);};
    const action=async()=>{if(mobileMode)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(3);};
    const sites=await page.evaluate(()=>testWorld.siteCheck());
    assert.ok(sites.every(s=>s.clear),JSON.stringify(sites));
    if(gateMode||mobileMode){
      await go('runyuanGate');await snap(mobileMode?'11-手机南门':'01-南门门岗与双通道');
      if(gateMode){
        await pose(622.52,-28.5,Math.PI);await step(25);
        const gate=await page.evaluate(()=>testWorld.gateState());
        if(!gate.ped){
          const [resident,leaf]=await page.evaluate(()=>testWorld.siteParts('runyuanGate',['南门取件居民','西侧人闸']));
          assert.ok(Math.abs(resident.pos[2]-.34)<3.2&&leaf.rot[1]>1.25,'empty pedestrian lane was left open');
        }
        const road=await page.evaluate(()=>testWorld.groundPose());
        await move('KeyW',85);const up=await page.evaluate(()=>testWorld.groundPose());
        assert.ok(up.z<-38&&up.y-road.y>.65,JSON.stringify(up));
        await move('KeyS',85);const back=await page.evaluate(()=>testWorld.groundPose());
        assert.ok(back.z>-32&&up.y-back.y>.45,JSON.stringify(back));
        await pose(634.2,-24.4,Math.PI);await page.evaluate(()=>testWorld.carAt());
        await action();assert.ok((await page.evaluate(()=>testWorld.groundPose())).drive);
        await move('KeyW',29);const mid=await page.evaluate(()=>testWorld.groundPose());
        assert.ok(mid.z<-30&&mid.tilt<-.02,JSON.stringify(mid));
        await move('KeyW',15);const carUp=await page.evaluate(()=>testWorld.groundPose());
        assert.ok(carUp.z<-36&&carUp.body>road.y+.70,JSON.stringify(carUp));
        await pose(634.2,-44.2,0);await page.evaluate(()=>testWorld.carAt());await action();await move('KeyW',56);
        const carDown=await page.evaluate(()=>testWorld.groundPose());assert.ok(carDown.z>-32,JSON.stringify(carDown));
        console.log('Gate walking and driving, both slopes',{road,up,back,mid,carUp,carDown});
        await go('community64');await snap('02-华地润园院路信号过街');
        const trace=await page.evaluate(()=>testWorld.streetTrace());
        console.log('Observed vehicle speeds, crossing and ranges',{min:Math.min(...trace.map(p=>p.carSpeed)),max:Math.max(...trace.map(p=>p.carSpeed)),walking:trace.filter(p=>p.walking).length,stopped:trace.filter(p=>p.carSpeed<.15).length,route:trace[0].route,initial:trace[0],final:trace.at(-1)});
        assert.ok(trace.some(p=>p.walking)&&trace.some(p=>p.carSpeed>2)&&trace[0].route>100);
        const passages=trace.filter((p,i)=>i&&p.car<trace[i-1].car);
        assert.ok(passages.length&&passages.every(p=>p.phase<22&&!p.walking),'car crossed on red or failed to circulate');
        console.log('Residential crossing',trace.length,'samples');
      }
    }
    if(mode!=='gate'&&mode!=='cycles'&&mode!=='riders'){
      for(const [key,shot] of [['runyuanCourt','03-紫藤棋廊'],['runyuanBooks','04-共享书架'],['runyuanCharge','05-东院充电车位'],['mingzhuD1Guide','06-D1导览']]){
        await go(key);if(!mobileMode)await snap(shot);
        if(key==='runyuanBooks'){
          await move('KeyW',17);await step(2);
          assert.equal(await page.locator('#ride').textContent(),'借阅图书 F');await action();
          assert.equal(await page.locator('#ride').textContent(),'归还图书 F');await action();
          assert.equal(await page.locator('#ride').textContent(),'借阅图书 F');
          assert.match(await page.locator('#game-toast').textContent(),/归架/);
        }
      }
      await go('metro');await action();assert.ok(await page.evaluate(()=>metroProbe.active()));
      const look=async(...p)=>{await page.evaluate(p=>metroProbe.look(...p),p);await step(3);};
      await look(-20.7,-7,-3.13,Math.PI-.22);
      if(!mobileMode)await snap('07-站厅查询机');
      await look(-21.25,-7,-5.55,Math.PI);assert.equal(await page.locator('#ride').textContent(),'查询线路 F');
      await action();assert.match(await page.locator('#game-toast').textContent(),/D1 口/);
      assert.equal(await page.evaluate(()=>metroProbe.clear(-21.22,-6.83)),false);
      await look(-22.55,-13,.49,-1.18);await page.evaluate(()=>{document.querySelector('#game-toast').hidden=true;});
      if(!mobileMode)await snap('08-站台候车');
      const board=await page.evaluate(()=>metroProbe.observeBoards());
      for(const state of ['列车进站','车门已开','关门发车'])assert.ok(board.includes(state),JSON.stringify(board));
      await go('mingzhuWaterWalk');await page.evaluate(()=>testWorld.setWeather('dusk'));await step(2);
      await snap(mobileMode?'12-手机喷泉步道':'09-黄昏喷泉步道');
      if(!mobileMode){await go('mingzhuMusicFountain');await snap('10-喷泉水舞');}
    }
    if(mode==='riders'||mode==='landmarks-full'||mobileMode){
      await go('runyuanGate');
      const list=await page.evaluate(()=>testWorld.riders());assert.ok(list.some(r=>r.street===2),JSON.stringify(list));
      await step(39);const advanced=await page.evaluate(()=>testWorld.riders());
      const traveled=advanced.filter(r=>{const a=list.find(v=>v.id===r.id);return a&&Math.hypot(a.x-r.x,a.z-r.z)>1.5;});
      assert.ok(traveled.some(r=>r.type<2)&&traveled.some(r=>r.type>=2),'both vehicle types must move through traffic');
      for(const electric of [false,true]){
        const candidates=await page.evaluate(()=>testWorld.riders());
        const target=candidates.filter(r=>(r.type>=2)===electric&&r.speed>.75)
          .sort((a,b)=>Math.hypot(a.x-635,a.z+23)-Math.hypot(b.x-635,b.z+23))[0];
        assert.ok(target);assert.ok(await page.evaluate(id=>testWorld.riderCamera(id),target.id));
        await step(2);if(!mobileMode||electric)await snap((mobileMode?'手机':'街景')+(electric?'-电瓶车骑手':'-自行车骑手'));
      }
      await go('samsConstruction');const initial=await page.evaluate(()=>testWorld.worksite());
      assert.ok(initial.visible&&initial.gateOpen&&initial.stacks.every(v=>!v),JSON.stringify(initial));
      const samples=await page.evaluate(()=>testWorld.actorTrace('samsConstruction',['塔吊回转臂'],740,20));assert.ok(samples.some(v=>Math.abs(v[0].rot[1]-initial.crane)>.12));await step(1);
      await snap(mobileMode?'手机-山姆西侧工地':'13-山姆西侧住宅工地');
      if(!mobileMode){
        const clock=await page.evaluate(()=>testWorld.clock);await step(Math.ceil(((16-clock%68+68)%68)/.05));
        await pose(1132.6,123,-1.94,.37);await snap('14-模板回转至楼面');
      }
      console.log('Cycling and electric-bike traffic, active construction crane and site boundaries',traveled.length);
    }
    if(mobileMode||mode==='cycles'||mode==='landmarks-full'){
      const snapshot=()=>page.evaluate(()=>testWorld.cycles());
      const first=await snapshot();assert.equal(first.sites,215);assert.equal(first.bikes+first.electric,1675);
      assert.deepEqual(first.bad,[]);assert.deepEqual(first.missed,[]);assert.deepEqual(first.pathBlocked,[]);assert.equal(first.ids.length,5);
      for(const [i,key] of first.ids.entries()){
        await go(key);const result=await snapshot();
        assert.ok(result.selected.includes(Number(key.slice(12))),key+JSON.stringify(result));assert.equal(result.simultaneous,0);
        assert.ok(result.matrices.length>=2&&result.matrices.every(n=>n>0));
        if(!mobileMode||i===1)await snap((mobileMode?'手机':'街景')+'-共享停车区-'+(i+1));
      }
      console.log('Bicycle and electric-bike parking',first.sites,first.bikes,first.electric);
    }
    assert.deepEqual([...errors],[]);
    console.log('Verified landmark entrances, package and renderer',{mode,sites,bootMs:f.bootMs});await f.context.close();
  }
  if(community){
    const mobileMode=mode==='community-mobile';
    if(!mobileMode)await checkResidentialCircuits();
    const f=await prepare(mobileMode?{width:390,height:800}:{width:960,height:600},mobileMode?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {page,step,snap}=f;
    const go=async name=>{
      const key=await page.locator('#place optgroup[label="小区生活"] option').evaluateAll((opts,name)=>opts.find(o=>o.textContent.startsWith(name)).value,name);
      await chooseFrontage(page,key);await step(4);
    };
    const look=async(...pose)=>{await page.evaluate(p=>testWorld.streetPose(...p),pose);await step(2);};
    await go('石门路小区');
    await page.waitForFunction(()=>testWorld.verifyStreet().visibleCars>=2,null,{timeout:35000});
    const audit=await page.evaluate(()=>testWorld.verifyStreet());
    assert.deepEqual(audit.badSpawns,[]);assert.equal(await page.locator('#place optgroup[label="小区生活"] option').count(),audit.sites);const extra=version==='3.3.0'?0:1;assert.equal(audit.sites,64+extra);assert.equal(audit.loops,48+extra);assert.equal(audit.signals,8+extra);assert.ok(audit.visible);
    const signals=await page.evaluate(()=>testWorld.nativeSignals());assert.equal(signals.units,10);assert.deepEqual(signals.bad,[]);
    assert.ok(!audit.benchClear&&!audit.carClear&&audit.laneClear);
    await look(-4.05,-10.7,.32);
    await snap(mobileMode?'05-手机小区院路':'01-石门路小区院路');
    const early=await page.evaluate(()=>testWorld.sampleStreet(169));await step();
    if(!mobileMode){await look(2.8,6.55,Math.PI+.24,-.08);await snap('02-居民绿灯过街');}
    const rest=await page.evaluate(()=>testWorld.sampleStreet(365));await step();
    const trace=early.concat(rest);
    assert.ok(trace.some(s=>s.t>=22&&s.t<35&&s.speed<.05&&s.along<-4.7&&s.along>-6));
    assert.ok(trace.some(s=>s.walk&&Math.abs(s.px)<1.4));
    assert.ok(trace.every(s=>!s.walk || Math.abs(s.along)>3.69 || Math.abs(s.side)>audit.width));
    assert.ok(trace.some(s=>s.t>1&&s.t<17&&s.along>2.5&&s.speed>1.2));
    assert.ok(trace.every(s=>s.blocked));
    if(!mobileMode){
      await go('繁华世家');await look(-2.3,3.2,-1.36,-.14);await snap('03-繁华世家休息步道');
      await go('翡翠花园');await page.evaluate(()=>testWorld.setWeather('dusk'));await look(-4.6,-10.7,.39);
      await snap('04-翡翠花园黄昏');
    }else{
      const start=await page.evaluate(()=>testWorld.state);
      const r=await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();
      await f.cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
      await step(13);await f.cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      const end=await page.evaluate(()=>testWorld.state);
      assert.ok(Math.hypot(start.x-end.x,start.z-end.z)>.75);
    }
    assert.deepEqual([...errors],[]);
    console.log('Verified neighborhood coverage, parked and moving vehicles, zebra clearance and signal phases',mode,audit);
    await f.context.close();
  }
  if(warehouseTest){
    assert.ok(minor>=82);
    const mobile=mode.endsWith('-mobile');
    const fixture=await prepare(mobile?{width:390,height:800}:{width:1050,height:650},mobile?{hasTouch:true,isMobile:true,deviceScaleFactor:1}:{});
    const {page,cdp,step:draw,snap}=fixture;
    const step=frames=>page.evaluate(count=>testWorld.samsAdvance(count),frames);
    const selected=process.env.MZ_QA_SHOTS?.split(',');
    const capture=async name=>{
      const file=version+(mobile?'-手机-':'-')+name;
      if(process.env.MZ_QA_NO_SHOTS==='1'||selected&&!selected.includes(file))return;
      await draw();await snap(file);
    };
    const prompt=()=>page.locator('#ride').textContent();
    const tap=async label=>{
      if(label)assert.equal(await prompt(),label+' F');
      if(mobile){
        if(label)assert.equal(await page.locator('#touch-ride').textContent(),label);
        await page.locator('#touch-ride').tap();
      }else await page.keyboard.press('KeyF');
      await step(2);
    };
    const walk=async(frames,key='KeyW')=>{
      if(mobile){
        const r=await page.locator('.touch-pad [data-key="'+key+'"]').boundingBox();
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
      }else await page.keyboard.down(key);
      try{await step(frames);}
      finally{
        if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        else await page.keyboard.up(key);
      }
    };
    const show=async(...pose)=>{await page.evaluate(p=>samProbe.look(...p),pose);await step(2);};
    const basket=()=>page.evaluate(()=>samProbe.shopping);
    const go=async key=>{await chooseFrontage(page,key);await step(2);};

    await go('samsNorthPlaza');
    await page.evaluate(()=>testWorld.samsDay(1));
    const start=await page.evaluate(()=>testWorld.samsOutsidePos());
    await walk(65);
    const advanced=await page.evaluate(()=>testWorld.samsOutsidePos());
    assert.ok(advanced[1]-start[1]>6&&Math.abs(advanced[0]-start[0])<.3,JSON.stringify({start,advanced}));
    const plaza=await page.evaluate(()=>testWorld.samsPlaza());
    assert.deepEqual(plaza.blocked,[]);
    assert.ok(plaza.visible&&plaza.roof===1056&&plaza.lights>=7&&plaza.wayfinding===3,JSON.stringify(plaza));
    await page.evaluate(()=>testWorld.poseAt(1198.7,13.7,.66,-.035));await step(3);
    await capture('01-北海路入园与环廊');
    const people=await page.evaluate(()=>testWorld.samsPlaza().guests);
    assert.ok(people.length>=5);
    await step(30);
    const later=await page.evaluate(()=>testWorld.samsPlaza().guests);
    assert.ok(people.some(([name,pos])=>later.some(([n,v])=>n===name&&Math.hypot(pos[0]-v[0],pos[2]-v[2])>.25)));
    assert.equal(await page.evaluate(()=>testWorld.samsBench()),true);await step(3);
    assert.match(await prompt(),/长椅/);await tap();assert.equal(await page.evaluate(()=>testWorld.sitting),true);
    await tap();assert.equal(await page.evaluate(()=>testWorld.sitting),false);
    if(!mobile){
      await page.evaluate(()=>{testWorld.samsDay(3);testWorld.poseAt(1225.35,23.95,.62,-.018);});await step(10);
      await capture('02-环廊夜间照明与候人长椅');
    }
    await page.evaluate(()=>testWorld.samsDay(1));
    await go('samsStationWalk');
    await walk(48);
    const stationRoute=await page.evaluate(()=>testWorld.samsOutsidePos());
    assert.ok(stationRoute[1]<242&&stationRoute[0]<1190,JSON.stringify(stationRoute));
    console.log('Verified plaza wayfinding, approach clearance, walkers and benches',mode);
    await go('samsEntry');
    for(let i=0;i<16&&!(await prompt()).includes('进山姆');i++)await walk(9);
    assert.match(await prompt(),/进山姆/);await tap();
    assert.equal(await page.evaluate(()=>samProbe.floor),0);
    const entry=await page.evaluate(()=>samProbe.entry);
    const rack=()=>show(entry-2.29,-3.42,Math.PI/2,-.28);
    await rack();await tap('取购物车');
    assert.ok((await basket()).pushing);
    await show(entry,-4.45,Math.PI,-.24);
    await walk(47);
    assert.ok((await page.evaluate(()=>samProbe.pos))[1]<-9.5,'cart can pass the membership entrance');
    await show(-17.5,-32.89,Math.PI,-.25);
    await tap('选购燕麦脆片');assert.deepEqual((await basket()).basket,[0]);
    await tap();assert.deepEqual((await basket()).basket,[0]);
    await walk(35);
    const trolleystop=await page.evaluate(()=>({pos:samProbe.pos,fit:samProbe.shoppingFits(-17.5,-34.12,Math.PI)}));
    assert.ok(trolleystop.pos[1]>-33.78&&!trolleystop.fit,JSON.stringify(trolleystop));
    await page.evaluate(()=>document.querySelector('#game-toast').hidden=true);
    await capture('03-一层选货与推车防撞');
    await show(-8,-33.05,Math.PI,-.15);await tap('选购棉柔纸巾');
    await show(26.6,-5.15,Math.PI,-.15);await tap('上二层');
    await step(85);
    const midway=await basket();assert.ok(midway.cart[1]>1&&midway.cart[1]<9.5&&midway.tilt<-.25);
    assert.equal(await page.evaluate(()=>samProbe.movingStairs),true);
    await page.evaluate(()=>{samProbe.tiltView(-.27);document.querySelector('#game-toast').hidden=true;});
    await capture('04-推购物车上二层');
    await step(110);assert.equal(await page.evaluate(()=>samProbe.floor),1);
    assert.equal((await basket()).cart[1],9.6);
    await show(-29,-33.08,Math.PI,-.12);await tap('选购黄油可颂');
    await show(-23.25,-33.08,Math.PI,-.12);await tap('选购鲜榨橙汁');
    assert.deepEqual((await basket()).basket,[0,1,2,3]);
    await show(-29.8,-6.68,Math.PI,-.195);
    for(const name of ['燕麦脆片','棉柔纸巾','黄油可颂','鲜榨橙汁'])await tap('扫描'+name);
    assert.equal((await basket()).total,18940);
    await tap('确认模拟结算');assert.equal(await page.evaluate(()=>samProbe.receiptVisible),true);
    await capture('05-自助结算与打印小票');
    await tap('领取小票');
    assert.equal(await page.evaluate(()=>samProbe.receiptVisible),false);
    assert.match(await page.locator('#game-toast').textContent(),/¥189.40/);
    await show(30.7,-39.08,0,-.13);await tap('回一层');await step(191);
    assert.equal(await page.evaluate(()=>samProbe.floor),0);
    await show(entry+.97,-5.39,-.07,-.115);await tap('出示小票');assert.ok((await basket()).checked);
    await rack();await tap('归还购物车');
    const returned=await basket();
    assert.deepEqual(returned.basket,[]);assert.deepEqual(returned.scanned,[]);
    assert.equal(returned.pushing,false);assert.equal(returned.paid,false);
    await tap('取购物车');
    await show(-17.5,-32.89,Math.PI,-.14);await tap('选购燕麦脆片');
    await rack();await tap('归还购物车');
    assert.match(await page.locator('#game-toast').textContent(),/商品已放回货架/);
    await show(-26,-13.67,Math.PI);await tap('领取试吃');
    assert.match(await page.locator('#game-toast').textContent(),/尝了一块/);
    await rack();await tap('取购物车');await show(entry,-2.83,0);
    await walk(17);assert.ok(await page.evaluate(()=>testWorld.state.outside));
    assert.equal((await basket()).pushing,false);
    assert.deepEqual([...errors],[]);
    console.log('Verified Beihai approach, covered path, pedestrian activity, benches and signs. Verified both store floors, cart clearance, pickup, scanning, simulated receipt, return and checkout reset',mode);
    await fixture.context.close();
  }
  if(heritageTest&&!streetRegression){
    const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:812}:{width:1090,height:670},
      touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {reviewOldTownVenues}=await import('./qa_heritage.mjs');
    try{await reviewOldTownVenues({...f,touch,chooseFrontage,errors});}finally{await f.context.close();}
  }
  if(zhengdaTest&&!streetRegression){
    const touch=mode.endsWith('-mobile'),f=await prepare(touch?{width:390,height:800}:{width:1090,height:670},
      touch?{isMobile:true,hasTouch:true,deviceScaleFactor:1}:{});
    const {reviewZhengda}=await import('./qa_zhengda.mjs');
    await reviewZhengda({...f,touch,chooseFrontage,errors});await f.context.close();
  }
  if (inside) {
    const mobileIndoor = mode === 'interior-mobile';
    const fixture = await prepare(mobileIndoor ? {width:390,height:800} : {width:960,height:600},
      mobileIndoor ? {hasTouch:true,isMobile:true,deviceScaleFactor:1} : {});
    const {page,step,snap} = fixture;
    const jump = async key => { await chooseFrontage(page,key); await step(2); };
    const look = async (place,...pose) => {
      await page.evaluate(([name,args])=>window[name].look(...args),[place,pose]); await step(2);
    };
    const action = async () => {
      if(mobileIndoor)await page.locator('#touch-ride').tap({force:process.env.MZ_QA_NO_SHOTS==='1'});
      else await page.keyboard.press('KeyF');
      await step(2);
    };
    await jump('mallGateOne');
    const withForward = async task=>{
      if(mobileIndoor){
        const rect=await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();
        await fixture.cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
      }else await page.keyboard.down('KeyW');
      try{await task();}
      finally {
        if(mobileIndoor)await fixture.cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        else await page.keyboard.up('KeyW');
      }
    };
    const walkToPrompt = (label,initial)=>withForward(async()=>{
      await step(initial);
      for(let i=0;i<18;i++){
        if((await page.locator('#ride').textContent()).includes(label))return;
        await step(7);
      }
      throw Error('Walk did not reach '+label);
    });
    const shot=label=>snap(version+'-'+(mobileIndoor?'手机-':'')+label);
    await walkToPrompt('进正大广场',60); await action(); await step(2);
    assert.equal(await page.evaluate(()=>mallProbe.floor),0);
    await page.evaluate(()=>{document.querySelector('#arrival-hint').hidden=true;});
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('interior-photos.webp')));
    if(minor>=55){
      await page.evaluate(()=>mallProbe.serviceTime(3.9));
      await look('mallProbe',-1.55,-14.45,-2.47,.035);
      const people=await page.evaluate(()=>mallProbe.service());
      assert.deepEqual(people.map(([visible,activity])=>[visible,activity]),[[true,'咨询'],[true,'取餐'],[true,null]]);
      await snap(mobileIndoor?'13-手机正大广场咨询':'11-正大广场咨询与取餐');
    }
    if(!mobileIndoor)await snap('01-正大广场中庭入口');
    await look('mallProbe',-3.6,-13.4,Math.PI+.13,.10);
    await snap(mobileIndoor?'08-手机商场中庭':'02-中庭服务台与玉兰吊饰');
    await look('mallProbe',-4.7,-18.6,Math.PI);
    assert.equal(await page.locator('#ride').textContent(),'咨询服务台 F');await action();
    assert.match(await page.locator('#game-toast').textContent(),/B1 生鲜/);
    assert.equal(await page.evaluate(()=>mallProbe.clear(-4.7,-20.4)),false);
    if(minor>=74){
      await page.evaluate(()=>{mallProbe.serviceTime(11);document.querySelector('#game-toast').hidden=true;});
      await look('mallProbe',-8.62,-46.8,Math.PI,.035);
      const visitors=await page.evaluate(()=>mallProbe.exhibit());
      assert.deepEqual(visitors,[[true,'看展',true],[true,'看展',true],[true,'拍照',true]]);
      await shot('01-正大广场一楼岩石展');
      await look('mallProbe',-8.55,-49.5,Math.PI);
      await walkToPrompt('查看岩石标本',11);await action();
      assert.match(await page.locator('#game-toast').textContent(),/砂岩/);
      assert.equal(await page.evaluate(()=>mallProbe.clear(-8.55,-55.1)),false);
      await page.evaluate(()=>document.querySelector('#game-toast').hidden=true);
    }
    await look('mallProbe',0,-11.6,Math.PI); await step(2);
    assert.ok(await page.locator('#mallElevator').isVisible());
    await page.locator('#mallElevator').selectOption('6'); await step(99);
    assert.equal(await page.evaluate(()=>mallProbe.floor),6);
    await page.evaluate(()=>document.querySelector('#game-toast').hidden=true);
    await look('mallProbe',-15,-13,Math.atan2(-8.5,-1.5));if(!mobileIndoor)await snap('03-影城灯箱');
    for(const [floor,key] of ['mallBasement','mallInterior','mallSecond','mallThird','mallFourth','mallFifth','mallSixth','mallCinema'].entries()){
      await jump(key);assert.equal(await page.evaluate(()=>mallProbe.floor),floor-1);
      if(floor===0&&!mobileIndoor){
        await look('mallProbe',-8.7,-45.3,Math.PI,.025);
        await snap('10-负一层生鲜陈列');
      }
    }
    await jump('mallInterior'); await action();
    assert.ok(await page.evaluate(()=>testWorld.state.outside));
    await jump('samsEntry');
    await walkToPrompt('进山姆',42);
    assert.match(await page.locator('#ride').textContent(),/进山姆/); await action();
    assert.equal(await page.evaluate(()=>samProbe.floor),0);
    await page.evaluate(()=>{document.querySelector('#game-toast').hidden=true;});
    if(!mobileIndoor)await snap('04-山姆南门');
    if(minor>=74){
      const entry=(await page.evaluate(()=>samProbe.pos))[0];
      await page.evaluate(()=>samProbe.checkoutTime(3.5));
      await look('samProbe',entry+.15,-3.0,Math.PI);
      const visitors=await page.evaluate(()=>samProbe.visitors(['取车进场']));
      assert.deepEqual(visitors,[[true,'出示会员码',true]]);
      await shot('02-山姆会员入口和购物车');
      await withForward(()=>step(56));
      assert.ok((await page.evaluate(()=>samProbe.pos))[1]<-7.78,'walk through the membership entrance');
    }
    await look('samProbe',-26.8,-10.2,Math.PI-.15,.025);
    await snap(mobileIndoor?'09-手机山姆试吃台':'05-烘焙试吃台');
    await look('samProbe',-26,-13.7,Math.PI);
    assert.equal(await page.locator('#ride').textContent(),'领取试吃 F');
    if(mobileIndoor)assert.equal(await page.locator('#touch-ride').textContent(),'领取试吃');
    else assert.ok(await page.locator('#indoor-prompt').isVisible());
    assert.equal(await page.evaluate(()=>samProbe.clear(-26,-15.1)),false);await action();
    assert.match(await page.locator('#game-toast').textContent(),/尝了一块/);
    assert.equal(await page.evaluate(()=>samProbe.visiblePortion()),false);await action();
    assert.match(await page.locator('#game-toast').textContent(),/分装/);
    await step(164);assert.equal(await page.evaluate(()=>samProbe.visiblePortion()),true);
    await look('samProbe',26.6,-7.4,Math.PI);await action();await step(190);
    assert.equal(await page.evaluate(()=>samProbe.floor),1);
    await page.evaluate(()=>document.querySelector('#game-toast').hidden=true);
    if(minor>=55){
      const checkoutAt=async time=>{
        await page.evaluate(t=>samProbe.checkoutTime(t),time);await step(1);
        return page.evaluate(()=>samProbe.checkout());
      };
      await look('samProbe',-5.35,-15.2,-.63,-.022);
      const queue=await checkoutAt(2), paying=await checkoutAt(8.9), later=await checkoutAt(12.4), leaving=await checkoutAt(24);
      assert.equal(queue[0].people[0],'排队');
      assert.ok(paying[0].belt&&paying[1].belt&&paying[0].people.includes('扫码'));
      assert.ok(later[0].along-paying[0].along>.15);
      assert.ok(leaving[0].carts[0][2]-paying[0].carts[0][2]>2);
      for(const frame of [queue,paying,later,leaving]){
        assert.ok(frame.every(row=>row.space.every(Boolean)),JSON.stringify(frame));
      }
      await checkoutAt(9.1);
      await snap(mobileIndoor?'14-手机山姆收银':'12-山姆收银通道');
    }
    if(minor>=74){
      await page.evaluate(()=>samProbe.checkoutTime(14.2));
      await look('samProbe',-13.5,-14.3,.21,.06);
      const self=await page.evaluate(()=>samProbe.selfCheckout());
      assert.deepEqual(self.map(({state,receipt})=>[state,receipt]),[[1,false],[2,true],[0,false]]);
      assert.ok(self.every(row=>row.visible&&row.clear),JSON.stringify(self));
      await shot('03-山姆自助扫码与取小票');
      await page.evaluate(()=>samProbe.checkoutTime(9.3));
      await look('samProbe',21.56,-91.45,Math.PI,.11);
      const freezer=await page.evaluate(()=>samProbe.visitors(['冷冻区查看商品','冷冻区推车']));
      assert.deepEqual(freezer,[[true,'看冷柜',true],[true,'推车',true]]);
      await shot('04-山姆冷冻通道吊灯与顾客');
      await withForward(()=>step(40));
      assert.ok((await page.evaluate(()=>samProbe.pos))[1]<-94.2,'walk into the freezer aisle');
    }
    await look('samProbe',-22,-31.8,Math.PI+.12,.05);if(!mobileIndoor)await snap('06-二层货架端头');
    await look('samProbe',18.9,-3.65,Math.atan2(-5.3,-6.1),.04);if(!mobileIndoor)await snap('07-二层餐吧');
    await look('samProbe',30.7,-38.05,0);await action();await step(190);
    assert.equal(await page.evaluate(()=>samProbe.floor),0);
    await look('samProbe',-30.2,-2,0);await action();assert.ok(await page.evaluate(()=>testWorld.state.outside));
    assert.deepEqual([...errors],[]);
    console.log('Verified both interiors, 8 mall levels, service desk, elevator, warehouse escalators, sample and refill, collision and exits',mode);
    await fixture.context.close();
  }
  if (mode === 'retail') {
    assert.ok(retail);
    const fixture = await prepare({ width: 1080, height: 670 });
    await checkStorefronts(fixture);
    await fixture.context.close();
  }
  if (desktop) {
    const { context, page, step, snap, bootMs } = await prepare({ width: 1000, height: 625 });
    await page.waitForFunction(() => testWorld.sceneName('座驾 · 轿跑') && testWorld.upgradedBody());
    await step(4);
    const initial = await page.evaluate(() => testWorld.state);
    assert.equal(initial.citySites, 6);
    assert.ok(initial.draw > 40);
    assert.equal(await page.locator('#menu-toggle').getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('#map-toggle').getAttribute('aria-expanded'), 'false');
    await page.keyboard.down('KeyW');
    await step();
    await page.keyboard.up('KeyW');
    await step(2);
    if (!retail) await snap('01-正大广场-晴日');
    assert.deepEqual([...errors], []);
    console.log('Desktop loaded', { bootMs, draw: initial.draw, triangles: initial.triangles });

    await page.locator('#menu-toggle').click();
    assert.equal(await page.locator('#menu-toggle').getAttribute('aria-expanded'), 'true');
    await page.locator('#map-toggle').click();
    assert.equal(await page.locator('#menu-toggle').getAttribute('aria-expanded'), 'false');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#map-toggle').getAttribute('aria-expanded'), 'false');

    await page.mouse.move(500, 330);
    await page.mouse.down();
    await page.mouse.move(687, 328, { steps: 5 });
    await page.mouse.up();
    await step(3);
    const start = await page.evaluate(() => testWorld.state);
    await page.keyboard.down('KeyW');
    await step(13);
    await page.keyboard.up('KeyW');
    const end = await page.evaluate(() => testWorld.state);
    const bearing = Math.atan2(end.x - start.x, end.z - start.z);
    const screen = Math.atan2(...end.forward);
    const error = Math.abs(Math.atan2(Math.sin(bearing - screen), Math.cos(bearing - screen)));
    assert.ok(Math.hypot(end.x - start.x, end.z - start.z) > .9);
    assert.ok(error < .005, 'walking deviated from the camera after dragging');
    console.log('Dragged camera and walked forward', { angularErrorDegrees: error * 180 / Math.PI });

    await page.evaluate(() => testWorld.go('mall'));
    await step();
    await page.keyboard.press('KeyF');
    assert.equal(await page.evaluate(() => testWorld.state.drive), true);
    await page.keyboard.down('KeyW');
    await step(11);
    await page.keyboard.up('KeyW');
    assert.ok((await page.evaluate(() => testWorld.state.speed)) > 8);
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => testWorld.sceneName('座驾 · SUV'));
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => testWorld.sceneName('座驾 · 超跑'));
    await page.evaluate(() => testWorld.setWeather('rain'));
    await step(15);
    if (!retail) await snap('02-雨夜驾驶');
    assert.equal(await page.evaluate(() => testWorld.state.weather), 'rain');
    await page.keyboard.press('KeyV');
    assert.equal(await page.locator('#camMode').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('KeyV');
    await page.evaluate(() => testWorld.go('mall'));
    await step();
    await page.keyboard.press('KeyF');
    await step(2);
    assert.equal(await page.evaluate(() => testWorld.state.drive), false);
    await page.evaluate(() => testWorld.setWeather('night'));
    for (let i = 0; i < 4; i++) {
      await page.locator('#menu-toggle').click();
      await page.locator('#outfitBtn').click();
      await page.waitForFunction(() => testWorld.upgradedBody());
      await page.keyboard.press('Escape');
    }
    console.log('Three vehicle models, four character appearances and both driving cameras loaded');

    await page.evaluate(() => testWorld.nearSite('coffee'));
    await step(5);
    assert.match(await page.locator('#nearby-prompt').textContent(), /珠岸咖啡/);
    await page.keyboard.press('KeyX');
    assert.match(await page.locator('#journal-list').textContent(), /推荐入夜后拍下咖啡亭/);
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('mingzhu.v3.journal')).notes.includes('coffee')));
    await page.locator('[data-tab="walks"]').click();
    await page.locator('.journal-card').filter({ hasText: '欧风街慢走' }).getByRole('button').click();
    for (const place of ['oufengWestPlaza', 'oufengCLink', 'chapelNorth']) {
      assert.equal(await page.evaluate(key => testWorld.canGo(key), place), true);
      await page.evaluate(key => testWorld.go(key), place);
      await step(4);
    }
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('mingzhu.v3.journal')).walks.includes('arcade')));
    await page.evaluate(() => testWorld.go('oufengWestPlaza'));
    await step(3);
    if (!retail) await snap('03-欧风街-夜景');

    await page.keyboard.press('KeyP');
    await page.keyboard.press('Enter');
    await step();
    const photo = await page.evaluate(async () => {
      const saved = JSON.parse(localStorage.getItem('mingzhu.v3.journal'));
      const picture = new Image();
      picture.src = saved.photos[0].src;
      await picture.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(picture, 0, 0, 32, 32);
      const colors = new Set();
      const rgba = ctx.getImageData(0, 0, 32, 32).data;
      for (let i = 0; i < rgba.length; i += 4) colors.add(rgba[i] + ',' + rgba[i + 1] + ',' + rgba[i + 2]);
      return { width: picture.width, height: picture.height, colors: colors.size };
    });
    assert.ok(photo.width >= 900 && photo.height > 500 && photo.colors > 100);
    await page.locator('#photo-gallery').click();
    await page.locator('.photo-tile').first().click();
    assert.equal(await page.locator('#photo-preview').isVisible(), true);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#photo-tools').isVisible(), false);
    console.log('Recorded a place, completed the walking route, and captured a rendered photograph', photo);

    await page.locator('#map-toggle').click();
    await page.locator('#missionBtn').click();
    await step(2);
    assert.equal(await page.locator('#mission-hud').isVisible(), true);
    await page.locator('#missionBtn').click();
    assert.equal(await page.locator('#mission-hud').isVisible(), false);
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      testWorld.go('chapelNorth');
      testWorld.setWeather('dusk');
    });
    await page.waitForFunction(() => testWorld.sceneName('欧风街 · 婚礼堂'));
    await step(5);
    if (!retail) await snap('04-欧风街婚礼堂-黄昏');
    if (retail) {
      await page.evaluate(() => testWorld.setWeather('sunny'));
      await chooseFrontage(page, 'lianhuaMarketFrontage');
      await step(3);
      await chooseFrontage(page, 'rongheyuanSouthApron');
      await step(5);
      assert.ok(await page.evaluate(() => testWorld.activeRetail.some(shop => shop.type === 'infill')));
      await snap('09-融和园住宅底商');
      await chooseFrontage(page, 'mallSouthShops');
      await step(5);
      assert.ok(await page.evaluate(() => testWorld.activeRetail.some(shop => shop.type === 'mall')));
    }
    console.log('Delivery controls and asynchronously loaded chapel passed');
    assert.ok(assetPaths.has('/assets/physics.wasm'));
    assert.deepEqual([...errors], []);
    await context.close();
  }

  if (mobile) {
    if (desktop) {
      await browser.close();
      browser = await launch();
    }
    const { context, page, cdp, step, snap, bootMs } = await prepare({ width: 390, height: 800 }, {
      deviceScaleFactor: 1, hasTouch: true, isMobile: true,
    });
    await page.waitForFunction(() => testWorld.sceneName('座驾 · 轿跑') && testWorld.upgradedBody());
    await step(3);
    assert.equal(await page.locator('#touch-controls').isVisible(), true);
    const start = await page.evaluate(() => testWorld.state);
    const box = await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    });
    const pressed = await page.evaluate(() => testWorld.state.keys.includes('KeyW'));
    assert.ok(pressed);
    await step(13);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const end = await page.evaluate(() => testWorld.state);
    assert.ok(Math.hypot(end.x - start.x, end.z - start.z) > .9);
    assert.ok(!end.keys.includes('KeyW'));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
    if (retail) {
      await chooseFrontage(page, 'shijiaWestShops');
      await step(6);
      assert.ok(await page.evaluate(() => testWorld.activeRetail.some(shop => shop.type === 'infill')));
      await snap('08-手机端街坊店铺');
    } else await snap('05-手机触屏');
    console.log('Mobile touch controls moved the avatar and released correctly', { bootMs, draw: end.draw });
    assert.deepEqual([...errors], []);
    await context.close();
  }

  const bytes = statSync(archive).size;
  console.log('Package bytes', { baseline, bytes, change: bytes / baseline - 1, errors: errors.size });
} finally {
  await browser.close();
  server.close();
  rmSync(fixtures, { recursive: true, force: true });
}
