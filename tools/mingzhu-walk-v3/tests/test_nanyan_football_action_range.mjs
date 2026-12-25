import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('src/landmarks/parks/nanyan-football.js');
const integration=read('src/core/integration.js');
// Exercise the real gameplay closure after model construction. The unit test
// deliberately observes HUD fields, audio calls and synthetic memory storage;
// the packed scene/real actors and browser are verified separately.
const slice=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j)};
const constants=slice(source,"const key='mingzhu.nanyan.penalties';",'function makePitch(');
const first=source.indexOf('  let state=null,best=0,sign=');assert(first>=0);
const logic=source.slice(first,source.lastIndexOf('\n}'));
function owner(){
 const events=[],saved=new Map(),hud={hidden:true},label={},meter={},fill={style:{}};
 const position={set(){}},rotation={set(){}},ball={position,rotation},marker={},root={};
 const actor={group:{rotation:{}},rig:{armL:{rotation:{}},armR:{rotation:{}}}};
 const memory={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,String(v))};
 const services={localStorage:memory,origin:[0,0],stance:[0,2.65],heading:0,centre:[0,0],penalty:0,goal:-11,box:hud,label,meter,fill,ball,marker,root,goalie:actor,partner:actor,walk(){},toast:(...v)=>events.push(['toast',...v]),audio:{playBallContact:v=>events.push(['sound',v]),cheer:v=>events.push(['cheer',v])},aimView:(...v)=>events.push(['aim',...v])};
 const game=new Function(...Object.keys(services),constants+logic)(...Object.values(services));
 const p={x:0,z:2.65,t:1,outside:true,driving:false,cycling:false,overview:false,cameraYaw:.26,pitch:.02};
 return {game,p,events,saved,hud,meter,point:z=>{p.z=z;game.update(p);},finishShot(){assert.equal(game.state.phase,'flight');p.t+=game.state.shot.travel+.60;game.update(p);},kick(){p.t+=.8;assert(game.use(p));}};
}
const labels={aim:'射门',review:'下一球',end:'再练一组'};
function verifyRange(f,phase){
 const {game,p,events,saved,hud}=f;assert.equal(game.state.phase,phase);
 for(const z of [5.21,6.1,7.99]){f.point(z);assert.equal(game.prompt(p),'');assert.equal(game.nearby(p),'');assert.equal(hud.hidden,false);const before=structuredClone(game.state),n=events.length,old=[...saved];assert.equal(game.use(p),false);assert.deepEqual(game.state,before);assert.equal(events.length,n);assert.deepEqual([...saved],old);}
 for(const z of [5.19,2.65]){f.point(z);assert.equal(game.prompt(p),labels[phase]);}
}
test('idle, aim, review and completed prompts match the real action radius; return preserves all five shots',()=>{
 const f=owner(),{game,p,events,saved,hud}=f;
 f.point(3.41);assert.equal(game.nearby(p),'');assert.equal(game.prompt(p),'');assert.equal(game.use(p),false);
 f.point(3.39);assert.equal(game.nearby(p),'开始五球点球练习');assert.equal(game.prompt(p),'');assert(game.use(p));
 verifyRange(f,'aim');f.kick();assert.equal(game.prompt(p),'');const flight=structuredClone(game.state),n=events.length;assert(game.use(p));assert.deepEqual(game.state,flight);assert.equal(events.length,n);
 f.point(6.1);assert.equal(game.prompt(p),'');assert.equal(game.use(p),false);f.point(2.65);f.finishShot();verifyRange(f,'review');assert(game.use(p));
 for(let j=1;j<5;j++){f.kick();f.finishShot();if(j<4)assert(game.use(p));}
 assert.equal(game.state.shots,5);assert.equal(game.state.phase,'end');assert.equal(game.best,game.state.goals);assert.equal(saved.get('mingzhu.nanyan.penalties'),String(game.best));assert.equal(events.filter(v=>v[0]==='sound'&&v[1]==='kick').length,5);assert.equal(events.filter(v=>v[0]==='toast').length,1);
 verifyRange(f,'end');assert(game.use(p));assert.equal(game.state.shots,0);assert.equal(game.state.phase,'aim');
 f.point(8.1);assert.equal(game.state,null);assert.equal(hud.hidden,true);assert.equal(game.prompt(p),'');f.point(2.65);assert.equal(game.nearby(p),'开始五球点球练习');assert(game.use(p));assert(game.cancel());assert.equal(game.state,null);
});
test('objective readiness gates suppress the action immediately and still cancel the practice through the original update',()=>{
 for(const [flag,value] of [['outside',false],['driving',true],['cycling',true],['overview',true]]){
  const {game,p,events,hud}=owner();assert(game.use(p));game.update(p);p[flag]=value;const n=events.length;assert.equal(game.prompt(p),'');assert.equal(game.nearby(p),'');assert.equal(game.use(p),false);assert.equal(events.length,n);game.update(p);assert.equal(game.state,null);assert.equal(hud.hidden,true);
 }
});
test('the shared keyboard / touch HUD uses the current player; original later interaction priorities remain reachable',()=>{
 const term='||football.prompt(penalty)||football.nearby(penalty)||';assert.equal(integration.split(term).length,2);assert(!integration.includes('||football.prompt||'));
 // The actual selected expression is evaluated with explicit test sentinels,
 // not simulated gameplay owners. A blank inactive prompt must not mask a
 // valid earlier or later owner; inside the range the football label wins.
 const f=owner();assert(f.game.use(f.p));const choose=new Function('football','penalty','before','after','return before'+term+'after');
 assert.equal(choose(f.game,f.p,'','later'),'射门');assert.equal(choose(f.game,f.p,'earlier','later'),'earlier');f.point(6.1);assert.equal(choose(f.game,f.p,'','later'),'later');assert.equal(choose(f.game,f.p,'earlier','later'),'earlier');
});
