import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {xiyouColumns,xiyouPedestal,xiyouShortStep,xiyouShortStepAt,xiyouFacadeStone,xiyouFacadeSign}
  from '../src/landmarks/xiyou-memorial-exterior.js';

class Geometry {
  attributes={};
  setAttribute(name,attr){this.attributes[name]=attr;return this;}
  setIndex(index){this.index=index;return this;}
  computeVertexNormals(){this.normals=true;}
  computeBoundingBox(){this.box=true;}
  computeBoundingSphere(){this.sphere=true;}
}
class Attribute {
  constructor(values,arity){this.array=Float32Array.from(values);this.count=values.length/arity;}
}
class Color {
  constructor(n){this.r=(n>>16)/255;this.g=(n>>8&255)/255;this.b=(n&255)/255;}
}
class Texture {constructor(canvas){this.image=canvas;}}
class Mesh {constructor(geometry,material){Object.assign(this,{geometry,material});}}
class Material {constructor(properties){Object.assign(this,properties);}}
const T={Color,BufferGeometry:Geometry,Float32BufferAttribute:Attribute,Mesh,CanvasTexture:Texture,
  MeshBasicMaterial:Material,SRGBColorSpace:'srgb',
  // The full exported package uses the real THREE earcut implementation in the
  // author/independent scene test, rather than this attribute-size unit stub.
  triangulate:(p,holes,arity)=>{assert.deepEqual(holes,[]);assert.equal(arity,2);
    return Array.from({length:p.length/2-2},(_,n)=>[0,n+1,n+2]).flat();}
};
const project=(u,v)=>[2778+u*Math.cos(.66)+v*Math.sin(.66),-90-u*Math.sin(.66)+v*Math.cos(.66)];
const ground=(x,z)=>3.9+(x-2778)*.003-(z+90)*.004;
const roof=u=>7.27-1.32*(u/10.3)**2;

test('original authored opaque detail fits its single bounded static batch',()=>{
  const g=new Geometry();assert.equal(xiyouFacadeStone(T,g,project,ground,roof),g);
  const {position,color}=g.attributes;
  assert(position.count>2000&&position.count<26000&&Number.isInteger(position.count));
  assert.equal(position.count,color.count);
  assert.equal(g.index.length%3,0);
  assert(g.index.length/3<=6383+300,'even steps and statue details fit the existing local triangle budget');
  assert(g.index.every(i=>i>=0&&i<position.count));
  assert(position.array.every(Number.isFinite)&&color.array.every(v=>v>=0&&v<=1));
  assert(g.normals&&g.box&&g.sphere);
  const xyz=Array.from({length:position.count},(_,i)=>position.array.slice(i*3,i*3+3));
  const uv=xyz.map(([x,y,z])=>[x*Math.cos(.66)-z*Math.sin(.66),y,
    x*Math.sin(.66)+z*Math.cos(.66)]);
  assert(uv.every(([u,y,v])=>u>=-10.86&&u<=10.66&&y>=-.05&&y<=5.04&&v>=-.01&&v<=9.981));
});
test('single locally generated arc sign draws six independent black glyphs, with no photo',()=>{
  const drawn=[];const ctx={fillText:(c,x,y)=>drawn.push([c,x,y,ctx.fillStyle])};
  const canvas={getContext:type=>{assert.equal(type,'2d');return ctx;}};
  const sign=xiyouFacadeSign(T,project,ground,roof,()=>canvas);
  assert.equal(sign.name,'盛习友纪念馆 · 六字馆名');
  assert.deepEqual(drawn.filter(a=>a[3]==='#1f2526').map(a=>a[0]),[...'盛习友纪念馆']);
  assert.equal(sign.geometry.attributes.position.count,50);
  assert.equal(sign.geometry.attributes.uv.count,50);
  assert.deepEqual([canvas.width,canvas.height],[768,112]);
  assert.equal(sign.material.map.colorSpace,'srgb');
  assert.equal(sign.material.map.image,canvas);
});
test('only the central projected supports cut out the two original slopes; all old solid volumes stay registered',()=>{
  assert.deepEqual(xiyouColumns,[-8.7,-5.4,-2.24,2.24,5.4,8.7]);
  assert.deepEqual(xiyouPedestal,{u:0,v:5.04});
  const code=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
  const source=code.slice(code.indexOf('function r_t(scene,polygon,instance,collision,ground,ramp){'),code.indexOf('var y8=-.197'));
  const calls={polygon:[],instance:[],shape:[],ramp:[],scene:[]};
  const c={h8:project,_8:roof,m8:.66,e_t:[],n_t:{},v8:{},Qgt:[2778,-90],Xgt:Math.cos(.66),Zgt:Math.sin(.66),
    xiyouColumns,xiyouPedestal,xiyouShortStep,xiyouShortStepAt,
    P:Color,_r:Geometry,F:Attribute,I:Mesh,yi:Texture,Dr:Material,Ke:'srgb',Nte:{triangulate:T.triangulate},
    xiyouFacadeStone:(draw,reused)=>{assert.equal(reused,c.v8);},
    xiyouFacadeSign:()=>({name:'fixed façade sign'}),
    ground,add:(...x)=>calls.scene.push(x),polygon:(...x)=>calls.polygon.push(x),
    instance:(...x)=>calls.instance.push(x),shape:calls.shape,ramp:(...x)=>calls.ramp.push(x)};
  vm.runInNewContext(source+'\nr_t({add},polygon,instance,shape,ground,ramp)',c);
  assert.deepEqual(calls.shape.map(x=>Array.from(x).slice(2)),[...xiyouColumns.map(()=>[.39,.39,3.6]),[.5,.48,2.65]]);
  assert.deepEqual(calls.shape.slice(0,6).map(x=>Array.from(x).slice(0,2)),xiyouColumns.map(u=>project(u,roof(u)-.62)));
  assert.equal(calls.ramp.length,5);
  assert.deepEqual(calls.ramp.slice(0,2).map(r=>[r[0].rise,r[1].rise,...r.slice(2,5)]),
    [[0,.49,21.28,false,true],[.49,.49,21.28,false,true]]);
  for(const r of calls.ramp.slice(0,2)){
    assert(r[5](...project(-1.12,9.40)));assert(r[5](...project(1.12,9.40)));
    assert(r[5](...project(2.6,12.65)));assert(r[5](...project(0,8.64)));
    assert(!r[5](...project(0,9.40)));
  }
  for(const [i,t] of xiyouShortStep.treads.entries()){
    const r=calls.ramp[i+2],point=(t.from+t.to)*.5;
    assert.deepEqual([r[0].rise,r[1].rise,r[3],r[4]],[t.top,t.top,false,true]);
    assert(r[5](...project(.65,point)));
    assert(!r[5](...project(.67,point)));assert(!r[5](...project(0,point+.55)));
  }
  for(const v of [8.65,9.06,9.46,9.98]){
    assert.equal(calls.ramp.filter(r=>r[5](...project(.66,v))).length,1,'a stable collision support at every tread edge');
  }
  assert.deepEqual(calls.polygon.filter((p)=>p[4].includes('step')||p[4].includes('landing')).map(p=>p.slice(1,3)),
    [[.16,.078],[.32,.16],[.49,.32]]);
  assert.deepEqual(calls.polygon[0].slice(1,3),[3.71,.49]);assert.equal(calls.polygon[0][8],true);
  assert.equal(calls.instance.length,7);
  assert.equal(calls.scene.length,1);
});

test('the five reliefs stay inside the real shallow plate frames without flattened detail',()=>{
  const g=xiyouFacadeStone(T,new Geometry(),project,ground,roof);
  // Inverse-transform the actual finalized batch vertices. Carved fronts and
  // their side walls sit beyond the authored plate face (v=1.694); no label,
  // roof, shaft, stair, or backdrop on the other side belongs to this range.
  const region=Array.from({length:5},(_,i)=>({
    u:[-7.22,-3.64,0,3.64,7.22][i],w:[1.63,1.63,1.66,1.68,1.70][i],
    h:[1.89,1.97,1.92,1.93,1.94][i],y:1.02+i%3*.043,vertices:[]
  }));
  const array=g.attributes.position.array,base=ground(...project(0,0));
  const sn=Math.sin(.66),cs=Math.cos(.66);
  for(let i=0;i<array.length;i+=3){
    const [x,h,z]=array.slice(i,i+3);
    const u=x*cs-z*sn,v=x*sn+z*cs;
    if(v<1.6946||v>1.776)continue;
    const realY=h-ground(2778+x,z-90)+base;
    const panel=region.reduce((a,b)=>Math.abs(u-a.u)<Math.abs(u-b.u)?a:b);
    panel.vertices.push([u,realY,v]);
  }
  for(const panel of region){
    const {u,w,y,h,vertices:v}=panel;
    assert(v.length>180,'real face and side vertices for each board');
    const min=Math.min(...v.map(p=>p[0])),max=Math.max(...v.map(p=>p[0]));
    const low=Math.min(...v.map(p=>p[1])),high=Math.max(...v.map(p=>p[1]));
    const depth=Math.max(...v.map(p=>p[2]))-Math.min(...v.map(p=>p[2]));
    assert(min>u-w*.5+.07&&max<u+w*.5-.07,'leave a real border on both sides, including all fingers and folds');
    assert(low>y+.11&&high<y+h-.17&&high>y+h-.20,'use the upper plate without crossing the rim');
    assert(max-min>w*.69&&high-low>h*.68,'not a tiny badge placed in the middle');
    assert(depth>.067&&depth<.09,'original shallow sculpted depth retained');
  }
});

test('actual mesh top faces and the three walkable nose bands agree without changing the old side or apron',()=>{
  const g=xiyouFacadeStone(T,new Geometry(),project,ground,roof);
  const a=g.attributes.position.array,idx=g.index;
  const c=Math.cos(.66),s=Math.sin(.66),ref=ground(...project(0,0));
  const p=Array.from({length:a.length/3},(_,i)=>{
    const [x,y,z]=a.slice(i*3,i*3+3);
    return [x*c-z*s,y-ground(2778+x,-90+z)+ref,x*s+z*c];
  });
  const heightAt=(u,v)=>{
    let y=-Infinity;
    for(let i=0;i<idx.length;i+=3){
      const [a,b,c]=idx.slice(i,i+3).map(i=>p[i]);
      if(a[1]>.52||b[1]>.52||c[1]>.52)continue;
      const l=b[0]-a[0],m=b[2]-a[2],n=c[0]-a[0],t=c[2]-a[2],d=l*t-n*m;
      if(Math.abs(d)<1e-8)continue;
      const J=((u-a[0])*t-(v-a[2])*n)/d,K=((v-a[2])*l-(u-a[0])*m)/d;
      if(J>=-1e-6&&K>=-1e-6&&J+K<=1+1e-6)y=Math.max(y,a[1]+J*(b[1]-a[1])+K*(c[1]-a[1]));
    }
    return y;
  };
  for(const tread of xiyouShortStep.treads){
    for(const u of [-.64,-.22,0,.22,.64])for(const f of [.12,.48,.89]){
      const v=tread.oldFront+f*(tread.to-tread.oldFront);
      assert.equal(xiyouShortStepAt(u,v),tread);
      assert(Math.abs(heightAt(u,v)-tread.top)<2e-5,'physical support and visible stone are coplanar');
    }
    for(const u of [-1.12,-.685,.685,1.12]){
      const v=(tread.oldFront+tread.to)*.5;
      assert.equal(xiyouShortStepAt(u,v),undefined);
      assert.equal(heightAt(u,v),-Infinity,'no additional stone in the original side path');
    }
  }
  assert.equal(xiyouShortStepAt(0,9.06).top,.32);
  assert.equal(xiyouShortStepAt(0,9.46).top,.16);
  assert.equal(xiyouShortStepAt(0,9.98).top,.16);
  assert.equal(xiyouShortStepAt(0,9.981),undefined);
  assert.equal(xiyouShortStepAt(2.6,12.65),undefined);
  assert.equal(xiyouShortStepAt(NaN,9.13),undefined);
});
