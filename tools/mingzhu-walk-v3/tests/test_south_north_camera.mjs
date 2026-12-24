// Test the original actual terminal calls and camera limit, without a WebGL
// world or changing player state. Optional base verifies all untouched calls.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {wallLimit} from '../src/world/infill.js';
const src=(file)=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const file='landmarks/south/hefei-south.js',cam='ui/street-camera.js',source=src(file),camera=src(cam);
const base=process.env.MZ_SOUTH_CAMERA_BASE;
const prior=file=>base?execFileSync('git',['show',base+':tools/mingzhu-walk-v3/src/'+file],{cwd:new URL('../',import.meta.url),encoding:'utf8'}):src(file);
const map=JSON.parse(src('assets/hefei-south-map.json'));
const cut=(s,first,end)=>{const a=s.indexOf(first),b=s.indexOf(end,a+first.length);assert.ok(a>=0&&b>a,first);return s.slice(a,b);};
const frame=new Function(cut(source,'function placeFrame(','function tileTexture(')+';return placeFrame;')()(...map.station.slice(0,2));
const ground=3.19;
const record=source=>{
  const calls=[];
  const T={Group:class{children=[];position={set:(x,y,z)=>Object.assign(this.position,{x,y,z})};rotation={};add(node){this.children.push(node);}},MeshStandardMaterial:class{constructor(p){this.params=p;}}};
  const parent=new T.Group(),kit=(_T,_m,root)=>new Proxy({}, {get:(_,method)=>(...args)=>{
    calls.push([method,...args.map(v=>typeof v==='function'?'paint':v)]);
    if(method==='face')root.children.push({material:{}});
  }});
  const material={shape:{clone:()=> 'shape'}};
  const terminal=new Function('landmarkKit','cityFinish','southShell','surface','distance','hubFinish','stone','printBoard',
    cut(source,'const sign=','function placeFrame(')+cut(source,'function facadeName(','function plaza(')+';return terminal;')
    (kit,x=>x,(_t,_k,d)=>calls.push(['shell',d]),(_t,_r,ring,y,mat,name)=>calls.push(['roof',ring,y(0,0),mat.params,name]),Math.hypot,()=> 'glass','#b6b6ab',()=>{});
  const res=terminal({T,materials:material},parent,()=>ground,map,frame);
  return {res,calls};
};
const now=record(source),old=record(prior(file)),panels=now.res.northLow;
const makeLimit=new Function('wallLimit',cut(source,'function northFacadeCameraLimit(','function terminal(')+';return northFacadeCameraLimit;')(wallLimit);
const limit=makeLimit(frame,now.res.root.position.y,panels);
const cast=(u,v,dy,U,V,dY,r=.42,hit=1)=>{let [x,z]=frame.at(u,v),[X,Z]=frame.at(U,V);return limit(x,ground+dy,z,X,ground+dY,Z,r,hit);};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);

test('exact original terminal calls retained; camera panels are the 102 real north facade boxes, never south',()=>{
  assert.deepEqual(now.calls,old.calls);assert.equal(panels.length,102);
  const low=now.calls.filter(c=>c[0]==='box'&&(c[2]===.47||c[2]===3.05)&&c[3]>0&&c[3]<.31);
  assert.deepEqual(panels,low.map(c=>c.slice(1,7)));
  assert.equal(now.res.south,old.res.south);assert.equal(now.res.root.position.y,ground);
  for(let i=-25;i<=25;i++){
    assert.deepEqual(panels[(i+25)*2],[i*3.98,.47,.27,3.95,.82,.38]);
    assert.deepEqual(panels[(i+25)*2+1],[i*3.98,3.05,.3,3.88,4.31,.3]);
  }
});
const boom=(r=.42,hit=1)=>cast(3,-2.05,.97,3.42,1.31,1.89,r,hit);
test('same outward chase ray as north-entry exit, ordinary, wide and fallback radii',()=>{
  near(boom(),(.15-.42+2.05)/3.36);near(boom(.68),(.08-.68+2.05)/3.36); // wide sphere reaches the low kick first
  near(boom(.30),(.15-.30+2.05)/3.36);
});
test('preserves already closer original collision limit',()=>{near(boom(.42,.2),.2);near(boom(.42,0),0);});
test('incoming view, parallel movement, high and low free views',()=>{
  near(cast(3,-2.05,.97,3,-5.41,1.89),1);near(cast(-10,-2,1,10,-2,2),1);
  near(cast(3,-2.05,6.1,3.42,1.31,7,.68),1);near(cast(3,-2.05,-1,3.42,1.31,-1,.30),1);
});
test('preserves kick/panel gaps and prevents larger camera going through the gaps',()=>{
  near(cast(1.99,-1,1,1.99,1,1,.005),1);near(cast(1.99,-1,.4,1.99,1,.4,.005),1);
  near(cast(0,-1,.8875,0,1,.8875,.001),1);
  assert.ok(cast(1.99,-1,1,1.99,1,1,.30)<1);assert.ok(cast(1.99,-1,.4,1.99,1,.4,.30)<1);
  assert.ok(cast(0,-1,.8875,0,1,.8875,.22)<1);
});
test('vertical clip, far bounds, north edge, southern facade excluded',()=>{
  near(cast(3,-2,6.1,3,1,1,.42),(6.1-5.625)/5.1 < (2+.15-.42)/3 ? (2+.15-.42)/3 : (6.1-5.625)/5.1);
  near(cast(1000,-2,1,1000,1,1),1);near(cast(0,-500,1,0,-490,1),1);
  near(cast(103,-2,1,103,1,1,.42),1);assert.ok(cast(101.8,-2,1,101.8,1,1,.42)<1);
  near(cast(3,now.res.south-2,.97,3.42,now.res.south+1.31,1.89),1);
});
// Full slow reference scans every old panel. A different traversing ray and
// radius must match the indexed production factory including tilted segments.
function exhaustive(u,v,y,U,V,Y,r,hit){for(const [x,h,z,w,hh,d] of panels){
  const ring=[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2],[x-w/2,z-d/2]];
  const a=h-hh/2-r,b=h+hh/2+r,dy=Y-y;
  if(Math.min(y,Y)>b||Math.max(y,Y)<a)continue;
  const from=Math.max(0,dy>0?(a-y)/dy:dy<0?(b-y)/dy:0),to=Math.min(hit,dy>0?(b-y)/dy:dy<0?(a-y)/dy:1);
  if(from>to)continue;
  const t=wallLimit(ring,u,v,U-u,V-v,r,from,to);if(t<to)hit=t;
}return hit;}
test('indexed search equals complete original-box sweep across 1200 deterministic rays',()=>{
  let seed=13;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/2**32);
  for(let i=0;i<1200;i++){
    const u=(rand()-.5)*216,v=(rand()-.5)*12,y=rand()*9-1.8,U=u+(rand()-.5)*22,V=v+(rand()-.5)*12,Y=y+(rand()-.5)*7,r=[.005,.22,.30,.42,.68][i%5],hit=i%4===0?rand():1;
    near(cast(u,v,y,U,V,Y,r,hit),exhaustive(u,v,y,U,V,Y,r,hit));
  }
});
const cameraContext=(options={},probe)=>{
  const positions=[],looks=[],ball=[],calls=[];
  const c={B9:{intersectionWithShape(){return false;}},H9:{Ball:class{constructor(r){this.radius=r;ball.push(r);}}},_7:{fov:60,aspect:1.6,position:{set:(...p)=>positions.push(p)},lookAt:(...p)=>looks.push(p)},
    K:()=>0,a9:0,__mzFill:{cameraLimit:()=> options.fill??1},__mzCamProbeBall:null,
    __mzTaxi:{aboard:false},__mzBus:{aboard:false},__mzHitch:null,d9:false,__mzBike:{riding:false},__mzBench:null,
    __mzCamPitch:.015,__mzLook:{zoom:1},__mzCamDist:3.2,o9:0,s9:0,
    It:{damp:(a,b)=>b,smoothstep:(x,a,b)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);},lerp:(a,b,t)=>a+(b-a)*t},
    __mzSouth:{cameraLimit:(...a)=>{calls.push(a);return probe?probe(...a):a.at(-1);}},...options};
  const get=()=>({positions,looks,ball,calls,camDist:c.__mzCamDist,player:[c.o9,c.s9,c.a9]});
  return {c,get};
};
function vmChase(s,options,probe,busDriving=false,yaw=Math.PI,floor=0){const {c,get}=cameraContext(options,probe);runInNewContext(s+`\n__mzChaseView(${yaw},${floor},0,${busDriving},.016)`,c);return get();}
test('walking ground chase uses same callback for main, shoulder and tiny-radius vertical checks; avoids moving player',()=>{
  const r=vmChase(camera,{},(...a)=>.00001);assert.deepEqual(r.player,[0,0,0]);
  assert.ok(r.calls.length>=5);assert.ok(r.calls.some(a=>a[6]===.30));assert.ok(r.calls.some(a=>a[6]===.22));
  assert.ok(r.camDist<.01);assert.ok(r.positions.every(p=>p.every(Number.isFinite)));
});
test('cameraSiteLimit only reduces original Fill limit and .30 recursive cast receives same callback',()=>{
  const {c,get}=cameraContext({fill:.13},()=>1);c.probe=(...a)=>c.__mzSouth.cameraLimit(...a);
  const hit=runInNewContext(camera+'\n__mzClampCam(0,2,0,0,2,4,4,undefined,probe)',c);
  near(hit,.13*4-.035);assert.equal(get().calls[0].at(-1),.13);
  const t=cameraContext({},(...a)=>a[6]===.30?1:0);t.c.probe=(...a)=>t.c.__mzSouth.cameraLimit(...a);
  near(runInNewContext(camera+'\n__mzClampCam(0,2,0,0,2,4,4,undefined,probe)',t.c),4);
  assert.deepEqual(t.get().calls.map(a=>a[6]),[.42,.30]);
});
test('all excluded chase modes and elevated/bench walking exactly match original path',()=>{
  const priorCamera=prior(cam);
  const cases=[[{d9:true},false],[{__mzBike:{riding:true}},false],[{__mzTaxi:{aboard:true}},false],[{__mzBus:{aboard:true}},false],[{__mzHitch:{openSeat:true}},false],[{__mzHitch:{openSeat:false}},false],[{},true],[{a9:.6},false],[{a9:-.6},false],[{__mzBench:[0,0]},false]];
  for(const [opts,bus] of cases){
    const a=vmChase(priorCamera,opts,()=>0,bus),b=vmChase(camera,opts,()=>0,bus);assert.equal(b.calls.length,0);assert.deepEqual(a,b);
  }
  // First-person, overview, indoor and flight frame dispatch is untouched.
  assert.equal(src('core/frame.js'),prior('core/frame.js'));
});
test('clear distant walking keeps original camera/position exactly',()=>{
  const a=vmChase(prior(cam),{},null),b=vmChase(camera,{},null);delete a.calls;delete b.calls;assert.deepEqual(a,b);
});

test('actual north-exit game ray: original chase ends behind real panel, limited chase stays outside at unchanged player and view heading',()=>{
  const [o9,s9]=frame.at(3,-2.05),env={o9,s9,K:()=>ground};
  const yaw=frame.yaw+Math.PI,a=vmChase(prior(cam),env,null,false,yaw,ground),b=vmChase(camera,env,limit,false,yaw,ground);
  const side=result=>frame.local(result.positions[0][0],result.positions[0][2])[1];
  assert.ok(side(a)>.45);assert.ok(side(b)<.15-.42);assert.deepEqual(a.player,b.player);
  assert.ok(b.looks[0].every(Number.isFinite));assert.ok(frame.local(b.looks[0][0],b.looks[0][2])[1]<-2.05);
});
