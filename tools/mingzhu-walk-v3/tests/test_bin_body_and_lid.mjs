// Pin the actual emitters, not the shape of a screenshot. Optional: compare all
// outputs with an accepted Git revision using MZ_BIN_COMPARE_REV.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {binBodyAndLid,landmarkKit,reflectiveBollard} from '../src/landmarks/landmark-kit.js';
import {fixture} from '../src/roads/street-detail-art.js';
import {climate,quarter,heldPlot,roll,precinct,installDistricts} from '../src/world/district-mods.js';

const parkFile='src/landmarks/parks/nanyan-greenway.js',roadFile='src/roads/street-detail-art.js';
const tool=fileURLToPath(new URL('../',import.meta.url)),read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const rev=process.env.MZ_BIN_COMPARE_REV;
const original=file=>rev&&execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+file],{cwd:tool,encoding:'utf8'});
const park=read(parkFile),oldPark=original(parkFile),road=read(roadFile),oldRoad=original(roadFile);
const cut=(s,start,end)=>{const a=s.indexOf(start),b=s.indexOf(end,a+start.length);assert(a>=0&&b>a,start);return s.slice(a,b);};
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const flat=()=>0,grade=(x,z)=>.02*x-.013*z;
const shift=(x,z,a,u,v)=>[x+u*Math.cos(a)+v*Math.sin(a),z-u*Math.sin(a)+v*Math.cos(a)];

function native(boxes,floor){
  const root=new T.Group(),unit=new T.BoxGeometry(),shape=new T.MeshStandardMaterial();
  const k=landmarkKit(T,{unit,shape},root,floor);
  for(const args of boxes)k.box(...args);
  k.finish();assert.equal(root.children.length,1);
  const [mesh]=root.children;assert.equal(mesh.geometry,unit);assert.equal(mesh.material,shape);
  assert.equal(mesh.count,boxes.length);
  const result=[Array.from(mesh.instanceMatrix.array),Array.from(mesh.instanceColor.array)];
  mesh.dispose();unit.dispose();shape.dispose();return result;
}
function site(src,name,index,azimuth,floor){
  const s=cut(src,'function pavilion(','export function nanyanGreenway'),calls=[],hits=[];
  const profile=src.match(/const (?:north|greenway)BinProfile=.*;/)?.[0]??'';
  const build=new Function('shift','pathStrip','pathLine','shoreMaterial','interiorFinish','printBoard','binBodyAndLid',
    profile+'\n'+s+';return pavilion;')(shift,(_T,_root,title,path,width,y,mat)=>calls.push(['path',title,path,width,path.map(([x,z])=>y(x,z)),mat]),
    points=>points,(_T,kind)=>kind,(_T,kind)=>kind,board=>board,(...v)=>{hits.push(v.slice(1));binBodyAndLid(...v);});
  const k=new Proxy({},{get:(_,method)=>(...v)=>calls.push([method,...v])});
  const s0={x:357.25,z:-192.89,s:3824,yaw:azimuth,approach:[[355,-194],[356,-193],[357.25,-192.89]]};
  const state=build(T,k,{},floor,s0,name,index,{length:4805.5},'#385e51');
  // The six target callbacks are interleaved with the original collider ownership.
  const first=calls.findIndex(([op,...v])=>op==='box'&&v[6]==='#53776e');assert.ok(first>=0);
  const target=calls.slice(first,first+6);
  assert.deepEqual(target.map(v=>v[0]),['box','box','solid','box','box','solid']);
  const expected=[];
  for(const [i,paint] of ['#53776e','#686f62'].entries()){
    const [x,z]=shift(s0.x,s0.z,azimuth,-2.6+i*.37,-1.10);
    expected.push(['box',x,.48,z,.34,.83,.36,paint,azimuth],['box',x,.91,z,.35,.04,.37,'#88988d',azimuth],
      ['solid',x,z,.17,.18,.91,0,azimuth]);
  }
  assert.deepEqual(target,expected);
  const boxes=target.filter(v=>v[0]==='box').map(v=>v.slice(1));
  return {trace:{calls,state,batch:native(boxes,floor)},used:hits.length};
}
const names=['西岸','南岸','体育园湖岸','白鹭洲','北塘','北岸湿地'];
for(const [order,floor] of [['flat',flat],['graded',grade]]){
  test('all 6 shelters on '+order+' ground: share the shell; original bodies, solids, seats and signs',()=>{
    for(const [i,name] of names.entries()){
      const a=.37*(i+1)-1.1,now=site(park,name,i,a,floor);
      assert.equal(now.used,2);
      if(oldPark)assert.deepEqual(now.trace,site(oldPark,name,i,a,floor).trace);
      const {state,calls}=now.trace;
      assert.equal(state.seat.yaw,a);assert.equal(calls.filter(v=>v[0]==='bench').length,1);
      assert.equal(calls.filter(v=>v[0]==='face').length,2);assert.match(state.info.title,new RegExp(name));
      assert.deepEqual(state.seat.stand,shift(357.25,-192.89,a,-.66,-.23));
      assert.deepEqual([state.info.x,state.info.z],shift(357.25,-192.89,a,1.83,1.78));
    }
  });
}
function oldFixture(src){
  const code=src.slice(src.indexOf('// One cross section'),src.indexOf('export function facadeDetails'));
  const profiles=src.match(/const (?:streetBin|sortedWaste)Profile=.*;/g)?.join('\n')??'';
  return new Function('climate','quarter','heldPlot','roll','precinct','binBodyAndLid','reflectiveBollard',profiles+'\n'+code.replaceAll('export function','function')+';return fixture;')(climate,quarter,heldPlot,roll,precinct,binBodyAndLid,reflectiveBollard);
}
const baseline=oldRoad&&oldFixture(oldRoad);
function street(draw,kind,near,yaw=0,where=[2855.1,792.8]){
  const calls=[],k=new Proxy({},{get:(_,method)=>(...v)=>calls.push([method,...v])});
  draw(k,{x:where[0],z:where[1],kind,width:kind==='cover'?0:1.06,length:.56,zone:'park',seed:487,yaw},
    grade,'lamp',near,(...v)=>calls.push(['face',...v.slice(1)]));
  return calls;
}
test('original street bin body, lid, opening and badge, in order at both detail levels',()=>{
  const points=[2855.1,792.8];
  for(const near of [false,true])for(const angle of [0,-.91]){
    const calls=street(fixture,'bin',near,angle,points);
    if(baseline)assert.deepEqual(calls,street(baseline,'bin',near,angle,points));
    const expected=[];
    for(const u of [-.26,.26])for(const [h,v,w,H,d,shade] of [
      [.60,0,.49,.88,.52,u>0?'#476c7b':'#49705d'],[1.065,0,.52,.065,.58,'#485863'],
      [.87,.264,.34,.126,.01,'#253137'],[.61,.264,.145,.13,.013,'#dddcd0']]){
      const [x,z]=shift(...points,angle,u,v);expected.push(['box',x,grade(...points)+h,z,w,H,d,shade,angle]);
    }
    assert.deepEqual(calls.slice(-8),expected);assert.ok(calls.length>8);
    // Street fixture already sampled the placement ground, unlike pavilion parts.
    assert.deepEqual(native(calls.slice(-8).map(v=>v.slice(1)),flat),native(expected.map(v=>v.slice(1)),flat));
  }
});
test('neighbouring street bollards, hydrants, benches, fitness equipment and covers use their old paths',()=>{
  const cases=['bollards','hydrant','bench','fitness','cover'],last=[];
  for(const kind of cases)for(const near of [false,true]){
    const actual=street(fixture,kind,near,.29);
    if(baseline)assert.deepEqual(actual,street(baseline,kind,near,.29));
    last.push(actual);
  }
  assert.equal(digest(last),'9fc2dc2a3d91b23db904005d6510bb3b28ebbec9bd38f8f9965983db9ba1d2d1');
});

test('unprotected district still supplies its original tint to each road lid, not to the park',()=>{
  const where=[110,220],style=precinct(...where);
  installDistricts({tile:160,tiles:[],palette:[],context:{origin:[-500,-500],step:10,n:160,holds:[]}});
  assert.ok(!heldPlot(108,218,112,222));assert.notEqual(style.ink,'#485863');
  for(const near of [true,false]){
    const calls=street(fixture,'bin',near,.6,where);
    if(baseline)assert.deepEqual(calls,street(baseline,'bin',near,.6,where));
    const bins=calls.slice(-8);assert.deepEqual([bins[1][7],bins[5][7]],[style.ink,style.ink]);
  }
  site(park,'北岸湿地',5,.6,grade); // verifies the separately authored lid color
});
