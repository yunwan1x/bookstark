import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';

const v=readFileSync(new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');
const r=readFileSync(new URL('../src/landmarks/venues/reading-room.js',import.meta.url),'utf8');
const palette="const spines=['#a05043','#91955d','#d2b77b','#577789','#dfd6c4','#715c4b','#496a5a','#a9969b'];\n";
const begin=v.indexOf(palette),end=v.indexOf('// Existing display profile, wholly inside its old cabinet footprint.',begin);
assert(begin>=0&&end>begin);
const shared=v.slice(begin,end);
const {bookSpineRow,bookcaseExtension,genericBookDisplay}=new Function(shared.replace('export {spines as bookSpinePalette};\n','').replace('export function bookSpineRow','function bookSpineRow')+'return {bookSpineRow,bookcaseExtension,genericBookDisplay};')();
const originalPalette=['#a05043','#91955d','#d2b77b','#577789','#dfd6c4','#715c4b','#496a5a','#a9969b'];
function oldRow(k,x,z,w,h,rows,row,index,y){
  let at=x-w/2+.15;
  for(let j=0;j<38&&at<x+w/2-.23;j++){
    const code=(j*11+row*13+index*17)%37,wide=.053+.008*(code%21),height=(h-.17)/rows*(.53+.020*(code%17));
    const depth=.19+.01*(code%8),mid=at+wide/2,yaw=(code%7===0?.11:0);
    if(j%9===7){at+=.16;continue;}
    k.box(mid,y+.038+height/2,z+.045,wide,height,depth,originalPalette[code%originalPalette.length],yaw);
    k.box(mid,y+.069,z+.048+depth*.509,wide*.83,.024,.003,'#e1dccc',yaw);
    at+=wide+.014;
  }
}
const capture=fn=>{const a=[];fn({box:(...v)=>a.push(v)});return a;};
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,b);}
test('strict generic virtual bookshelf scope and whole source inverse when comparing the authorized parent',()=>{
  const bay={type:'infill',surveyedBay:true,theme:{category:'books'}};
  assert(genericBookDisplay(bay,'books'));
  for(const [q,kind] of [[null,'books'],[bay,'library'],[bay,'cafe'],[{...bay,type:'other'},'books'],[{...bay,surveyedBay:1},'books'],[{...bay,surveyedBay:false},'books'],[{...bay,district:'test'},'books'],[{...bay,surveyedTheme:0},'books'],[{...bay,publicRoom:'test'},'books'],[{...bay,theme:{category:'flowers'}},'books']])assert(!genericBookDisplay(q,kind));
  const parent=process.env.MZ_BOOKSTORE_BASE;
  if(parent){
    const dir=fileURLToPath(new URL('../',import.meta.url)),git=f=>execFileSync('git',['show',parent+':tools/mingzhu-walk-v3/src/landmarks/venues/'+f],{cwd:dir,encoding:'utf8'});
    const old=git('reading-room.js'),a=old.indexOf('    let at=x-w/2+.15;'),b=old.indexOf('\n  }\n  k.finishBox(clad',a);
    assert(a>=0&&b>a);
    const oldReading=once(once(once(r,"import {bookSpineRow,bookSpinePalette as spines} from './venue-room.js';\n",''),'const libraries={\n',palette+'const libraries={\n'),'    bookSpineRow(k,x,z,w,(h-.17)/rows,row,index,y);',old.slice(a,b));
    assert.equal(oldReading,old);
    const oldVenue=once(once(once(once(v,shared,''),' const bookcaseProfiles=genericBookDisplay(bay,kind)?[]:null;\n',''),"  if(bookcaseProfiles&&category==='books'&&rows===3)bookcaseProfiles.push([x,z,w]);\n",''),' if(bookcaseProfiles?.length===6)for(const [index,[x,z,w]] of bookcaseProfiles.entries())\n  bookcaseExtension(k,textured,wood,x,z,w,index);\n','');
    assert.equal(oldVenue,git('venue-room.js'));
  }
});
test('old reading row emits every F64 argument in the exact existing order, including old angled labels',()=>{
  for(const [w,h,rows] of [[4.45,1.34,2],[4.45,2.48,4],[4.92,2.48,4],[4.42,2.22,4],[1.669,1.57,4]])for(let index=0;index<6;index++)for(let row=0;row<rows;row++){
    const x=1.23,z=-2.19,y=.135+row*(h-.17)/rows;
    assert.deepEqual(capture(k=>bookSpineRow(k,x,z,w,(h-.17)/rows,row,index,y)),capture(k=>oldRow(k,x,z,w,h,rows,row,index,y)));
  }
});
const bounds=(o,i)=>{const m=new T.Matrix4();o.getMatrixAt(i,m);const corners=o.geometry.attributes.position,box=new T.Box3();for(let j=0;j<corners.count;j++)box.expandByPoint(new T.Vector3().fromBufferAttribute(corners,j).applyMatrix4(m));return box;};
const overlap=(a,b)=>Math.min(a.max.x,b.max.x)-Math.max(a.min.x,b.min.x)>1e-7&&Math.min(a.max.y,b.max.y)-Math.max(a.min.y,b.min.y)>1e-7&&Math.min(a.max.z,b.max.z)-Math.max(a.min.z,b.min.z)>1e-7;
test('existing stock geometry and material, actual F32 49 book/label pairs and 18 narrow boards, local clearance',()=>{
  const materials={unit:new T.BoxGeometry(1,1,1),shape:new T.MeshStandardMaterial()},wood=new T.MeshStandardMaterial(),root=new T.Group(),k=landmarkKit(T,materials,root,()=>0);
  const width=4.3*.43,centers=[];for(const side of [-1,1])for(const f of [-.45,.12,.65])centers.push([side*4*.62,5.7*f]);
  const lengths=[];let tilted=0,unchanged=0,pairs=0;
  for(const [i,[x,z]] of centers.entries()){
    const old=capture(k=>oldRow(k,x,z,width-.18,.17+4*.35,4,3,i,1.64)),aligned=capture(k=>bookSpineRow(k,x,z,width-.18,.35,3,i,1.64,true));
    assert.equal(old.length,aligned.length);lengths.push(aligned.length);
    for(let j=0;j<aligned.length;j+=2){assert.deepEqual(aligned[j],old[j]);pairs++;
      if(!aligned[j][7]){assert.deepEqual(aligned[j+1],old[j+1]);unchanged++;}
      else {assert.notDeepEqual(aligned[j+1],old[j+1]);assert.deepEqual(aligned[j+1].slice(1,2),old[j+1].slice(1,2));assert.deepEqual(aligned[j+1].slice(3),old[j+1].slice(3));tilted++;}
    }
    bookcaseExtension(k,(mat,...a)=>k.finishBox(mat,...a),wood,x,z,width,i);
  }
  assert.deepEqual([pairs,tilted,unchanged],[49,7,42]);
  k.finish();assert.equal(root.children.length,2);
  const boxes=root.children.find(x=>x.material===materials.shape),boards=root.children.find(x=>x.material===wood);
  assert.equal(boxes.geometry,materials.unit);assert.equal(boards.geometry,materials.unit);
  assert.equal(boxes.count,98);assert.equal(boards.count,18);
  assert(boxes.castShadow&&boxes.receiveShadow&&!boards.castShadow&&boards.receiveShadow);
  assert.equal((boxes.count+boards.count)*12,1392);assert.equal(boxes.instanceMatrix.array.byteLength+boxes.instanceColor.array.byteLength+boards.instanceMatrix.array.byteLength+boards.instanceColor.array.byteLength,8816);
  let offset=0,minX=Infinity,minY=Infinity,minZ=Infinity;
  for(const [i,[x,z]] of centers.entries()){
    const block=Array.from({length:3},(_,j)=>bounds(boards,i*3+j));
    assert(block.every(b=>b.min.x>x-width/2&&b.max.x<x+width/2&&b.min.z>=z-.4-1e-6&&b.max.z<=z+.4+1e-6&&b.min.y>=.024999-1e-6&&b.max.y<2.055));
    const rects=Array.from({length:lengths[i]},(_,j)=>bounds(boxes,offset+j));
    for(const b of rects)assert(block.every(q=>!overlap(b,q))&&b.max.y<block[1].min.y);
    for(let j=0;j<lengths[i];j+=2){
      const a=new T.Matrix4(),b=new T.Matrix4();boxes.getMatrixAt(offset+j,a);boxes.getMatrixAt(offset+j+1,b);
      const inv=a.clone().invert(),local=new T.Box3(),pos=materials.unit.attributes.position;
      for(let c=0;c<pos.count;c++)local.expandByPoint(new T.Vector3().fromBufferAttribute(pos,c).applyMatrix4(b).applyMatrix4(inv));
      const sz=new T.Vector3().setFromMatrixScale(a);
      minX=Math.min(minX,(.5-Math.max(Math.abs(local.min.x),Math.abs(local.max.x)))*sz.x);
      minY=Math.min(minY,(.5-Math.max(Math.abs(local.min.y),Math.abs(local.max.y)))*sz.y);
      minZ=Math.min(minZ,(local.min.z-.5)*sz.z);
    }
    for(let j=0;j<rects.length;j++)for(let n=j+1;n<rects.length;n++)if((j>>1)!==(n>>1))assert(!overlap(rects[j],rects[n]));
    offset+=lengths[i];
  }
  assert(minX>.00450&&minY>.01899&&minZ>.00320);
  for(const o of root.children)o.dispose();materials.unit.dispose();materials.shape.dispose();wood.dispose();
});
