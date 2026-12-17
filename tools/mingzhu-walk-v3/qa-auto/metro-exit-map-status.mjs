import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../src/core/integration.js',import.meta.url),'utf8');
const builder=fs.readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8')+fs.readFileSync(new URL('../src/world/arrival.js',import.meta.url),'utf8');
const cleanup=source.match(/function __mzStopLift\(\)\{.*?\n\}/s)?.[0];
const completion=source.match(/function __mzFinishLift\(\)\{.*?\n\}/s)?.[0];
assert.ok(cleanup&&completion);
const make=(params,action='finish')=>{
  const ride=params.ride,status={textContent:params.text};
  let disposed=0,view=null;
  const pan={hidden:false};
  if(ride&&!Object.hasOwn(ride,'passage'))ride.passage={dispose(){disposed++;}};
  if(ride)ride.entry={yaw:.8};
  const world={
    __mzLiftRide:ride,E9:params.station,c9:.2,H:k=>k==='status'?status:pan,
    __mzWrap:y=>y,__mzResetView(...p){view=p;}
  };
  const routine=action==='finish'?'__mzFinishLift()':'__mzStopLift()';
  vm.runInNewContext(cleanup+'\n'+completion+'\n'+routine,world);
  assert.equal(world.__mzLiftRide,null);
  assert.equal(pan.hidden,true);
  assert.equal(disposed,ride?.passage?1:0);
  assert.deepEqual(view,ride?.up?[.8+Math.PI,0]:null);
  return status.textContent;
};

test('a genuine surface exit only retires its own last map status for any original exit letter',()=>{
  for(const exit of ['A','B','C','D1']){
    const text='去 '+exit+' 出口 · 0 m';
    assert.equal(make({ride:{up:true,mapStatus:text},text,station:{active:false}}),'回到街面 · 可步行探索');
  }
  const stillMoving='去 C 出口 · 40 m';
  assert.equal(make({ride:{up:true,mapStatus:stillMoving},text:stillMoving}),'回到街面 · 可步行探索');
});
test('the current station, inbound route, elevator with no message and superseding app text are preserved',()=>{
  const old='去 A 出口 · 4 m';
  const incoming='前往 B1 站厅 · 0 m';
  for(const item of [{ride:{up:true,mapStatus:old},text:old,station:{active:true}},
    {ride:{up:false,mapStatus:incoming},text:incoming},
    {ride:{up:true,passage:null},text:'已到地面电梯'},
    {ride:{up:true,mapStatus:old},text:'街区手记 · 继续步行'},
    {ride:null,text:'已恢复上次漫步'}]){
    assert.equal(make(item),item.text);
  }
});
test('ordinary cleanup/restoration is not a completion and only normal or explicit completion calls receive ownership',()=>{
  const text='去 A 出口 · 3 m';
  assert.equal(make({ride:{up:true,mapStatus:text},text},'stop'),text);
  assert.match(source,/if\(!view\.done\)return true;\s*__mzFinishLift\(\)/);
  assert.match(source,/if\(open>=1\)\{__mzStopLift\(\);return false;\}/);
  assert.match(builder,/function O9\(arrivalReason\)\{__mzStopLift\(\);__mzHailing=false;/);
  assert.match(builder,/if\(__mzLiftRide\)\{__mzFinishLift\(\);m9\.clear\(\);return;\}/);
});
