// Anonymous generated gallery dressing only. No real facilities or navigation fixtures.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {residentSelector,residentProfiles} from '../src/characters/cartoon-population.js';
const url=new URL('../src/landmarks/venues/special-venue.js',import.meta.url);
const s=readFileSync(url,'utf8'),start=s.indexOf('// Only the verified size of the anonymous generated gallery'),end=s.indexOf('export function specialVenue(',start);
assert(start>0&&end>start);
const helper=s.slice(start,end),seen=[];let protectedPlot=false;
const selected=new Function('heldPlot',helper+'return generatedGalleryVisitor')((...bounds)=>{seen.push(bounds);return protectedPlot});
const entry={building:true,generated:true,spec:'museum',size:3,seed:731527,width:8,x:0,z:0};
test('exact generated gallery scope, existing protected-cell contract and fail-closed synthetic negatives',()=>{
 assert(selected(entry));assert.deepEqual(seen.pop(),[-4,-4,4,4]);
 assert(selected({...entry,width:1}));assert.deepEqual(seen.pop(),[-2,-2,2,2]);
 protectedPlot=true;assert(!selected(entry));assert.deepEqual(seen.pop(),[-4,-4,4,4]);protectedPlot=false;
 for(const bad of [
  {building:false},{generated:false},{generated:1},{spec:'cinema'},{spec:'gallery'},{facility:{}},{estate:{}},{first:{}},{commercial:true},
  {size:2},{size:4},{seed:NaN},{seed:2.5},{seed:Number.MAX_VALUE},{width:0},{width:NaN},{width:Infinity},{x:NaN},{z:Infinity}
 ]){assert(!selected({...entry,...bad}),JSON.stringify(bad));assert.equal(seen.length,0);}
});
test('existing explicit adult look selection is deterministic without tapping the ordinary resident bag',()=>{
 let calls=0,a=3791,b=3791;const draw=()=>{calls++;a=(Math.imul(a,1664525)+1013904223)>>>0;return a/4294967296};
 const f=residentSelector(draw),ref=residentSelector(()=>{b=(Math.imul(b,1664525)+1013904223)>>>0;return b/4294967296});
 assert.equal(f(2,false,'adult'),ref(2,false,'adult'));let before=calls;
 const style={staff:2,streetSlot:true,localPose:(entry.seed>>>0)+17700};
 const look=f(style,false,'adult');assert.equal(look,residentProfiles[20]);assert.equal(look.cut,'dress');assert.equal(look.hair,'wave');
 assert.equal(calls,before);assert.equal(f(style,false,'adult'),look);assert.equal(calls,before);
 for(let i=0;i<100;i++)assert.equal(f(i%4,false,'adult'),ref(i%4,false,'adult'));
 assert.equal(a,b);
});
test('complete parent byte inverse preserves every other venue branch, old actors and interaction',()=>{
 const once=(a,b,c)=>{assert.equal(a.split(b).length,2,b);return a.replace(b,c)};
 let old=once(s,helper,'');
 old=once(old,"\nimport {heldPlot} from '../../world/district-mods.js';",'');
 old=once(old,"\n // Create only after the complete old room and both original people. This\n // explicit resident identity leaves the ordinary face, bag and pose serials alone.\n const observer=generatedGalleryVisitor(entry)\n  ?actor({seated:people},v.root,{staff:2,streetSlot:true,localPose:(entry.seed>>>0)+17700},false,'adult'):null;\n",'');
 old=once(old,"\n   if(observer)walk(observer,time,s*1.57,0,-(D+2.75)/2,-s*pi/2,0);",'');
 const parent=process.env.MZ_GENERATED_GALLERY_BASE;
 if(parent){const wd=fileURLToPath(new URL('../',import.meta.url));assert.equal(old,execFileSync('git',['show',parent+':tools/mingzhu-walk-v3/src/landmarks/venues/special-venue.js'],{cwd:wd,encoding:'utf8'}));}
 assert(s.indexOf('v.finish();')<s.indexOf('const observer=generatedGalleryVisitor'));
 assert(s.indexOf('walk(guest,time,')<s.indexOf('if(observer)walk(observer,time,')&&s.indexOf('if(observer)walk(observer,time,')<s.indexOf('walker.look(renderer,aspect,dt);'));
});
