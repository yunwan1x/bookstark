// Shared longitudinal loft for rail and marine bodies. Each patch has a real
// curved surface, so a livery follows the taper instead of hovering to one side.
export function skinBuilder(T){
 const xyz=[],rgb=[],index=[];
 function patch(n,m,at,tint){
  const start=xyz.length/3,c=new T.Color(tint);
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   xyz.push(...at(i/n,j/m));rgb.push(c.r,c.g,c.b);
   if(i&&j){
    const a=start+j*(n+1)+i,b=a-n-1;
    index.push(b-1,a-1,b,b,a-1,a);
   }
  }
 }
 function make(){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setIndex(index);geo.computeVertexNormals();return geo;
 }
 return {patch,make};
}
const cache=new WeakMap();
export function formedBody(T,root,name,build,key){
 let entry;
 if(key){
  if(!cache.has(T))cache.set(T,new Map());
  const shared=cache.get(T);
  entry=shared.get(key);if(!entry)shared.set(key,entry={});
 }else entry={};
 if(!entry.geo){
  const b=skinBuilder(T);build(b.patch);entry.geo=b.make();
  entry.mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.21,roughness:.33});
 }
 const item=new T.Mesh(entry.geo,entry.mat);item.name=name;root.add(item);
 if(!key)item.userData.surveyOwned=true;
 return item;
}
export function profileAt(profile,z){
 let i=1;
 while(i<profile.length-1&&profile[i][0]<z)i++;
 const a=profile[i-1],b=profile[i],t=(z-a[0])/(b[0]-a[0]);
 return a.slice(1).map((x,j)=>x+t*(b[j+1]-x));
}
const pow=x=>Math.sign(x)*Math.abs(x)**.60;
export function streamline(T,cab,nose,front){
 const {profile,key,ink,skin}=nose,L=profile.at(-1)[0],gold=key==='gold',blue=key==='stream';
 const at=(f,r,off=0)=>{
  const z=f*L,[w,h,y]=profileAt(profile,z);
  return [(w+off)*pow(Math.sin(r)),(h+y)*.5+((h-y)*.5+off)*pow(Math.cos(r)),z];
 };
 const dark='#162635',lamp=front?'#fff5c7':'#fc5948';
 formedBody(T,cab,nose.name+' · 流线头罩',patch=>{
  patch(36,38,(s,t)=>at(t,(s*2-1)*Math.PI),skin);
  // Wrap the windscreen over the shoulder of the nose.
  patch(16,10,(s,t)=>at(.146+t*(gold?.405:.34)-.036*(2*s-1)**2,(2*s-1)*(.98-t*.18),.021),dark);
  for(const a of [-1,1]){
   const band=(u,v,top,bottom,c,off=.021)=>{
    patch(4,24,(s,t)=>at(u+(v-u)*t,a*(top(t)*(1-s)+bottom(t)*s),off),c);
   };
   const end=gold?.414:blue?.65:.64;
   band(0,end,t=>1.29+.19*t*t,t=>1.68-.20*t*t,dark);
   band(0,blue?.76:.87,t=>1.78-.43*t*t,t=>1.86-.507*t*t,ink,.033);
   band(0,.34,t=>.912+.37*t,t=>1.35+.016*t,'#293c4b',.029);
   if(gold){
    band(.18,.86,t=>1.80-1.05*Math.sin(t*1.45),t=>1.93-1.15*Math.sin(t*1.45),ink,.048);
    band(.39,.82,t=>1.35-.61*t,t=>1.68-.94*t,ink,.039);
   }else if(!blue)band(0,.71,t=>1.14-.37*t,t=>1.22-.44*t,ink,.042);
   const lo=gold?.56:.605;
   band(lo,.811,t=>1.34-.37*t-.12*Math.sin(Math.PI*t),t=>1.34-.37*t+.15*Math.sin(Math.PI*t),dark,.057);
   band(lo+.035,.787,t=>1.31-.30*t,t=>1.31-.30*t+.067*Math.sin(Math.PI*t),lamp,.073);
  }
 },'nose/'+key+'/'+front);
}
// Fine decals only in the two accessible carriages. No separate maps per train.
const plates=new WeakMap();
export function coachMark(T,k,materials,i,classic=false){
 if(i>1)return;
 if(!plates.has(T))plates.set(T,[]);
 const cache=plates.get(T),key=i+(classic?2:0);
 if(!cache[key]){
  const c=document.createElement('canvas');c.width=384;c.height=112;
  const g=c.getContext('2d');
  g.fillStyle=classic?'#1c4337':'#0f202c';g.fillRect(0,0,384,112);
  g.fillStyle=classic?'#f2d99a':'#dbe0de';g.fillRect(2,2,380,3);g.fillRect(2,107,380,3);
  g.fillStyle='#f5c16a';g.font='bold 82px sans-serif';g.fillText('0'+(i+1),14,85);
  g.fillStyle='#f7faf5';g.font='bold 47px sans-serif';g.fillText(classic?'硬 座':'二等座',143,60);
  g.fillStyle='#b4c8cd';g.font='bold 24px sans-serif';g.fillText(classic?'HARD SEAT':'SECOND CLASS',144,92);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  cache[key]=new T.MeshBasicMaterial({map});
 }
 for(const side of [-1,1])k.part(materials.panel,cache[key],side*(classic?1.622:1.732),classic?3.52:3.54,classic?-15.59:-14.84,1.02,.295,1,'#ffffff',side*Math.PI/2);
}
export function vestibule(k,z,w,floor,paint,steel,lamp){
 k.box(w-.13,floor+1.12,z,.072,2.15,1.286,'#a1a8a6');
 k.box(w-.184,floor+1.426,z,.051,.77,.924,'#425d6c');
 k.box(w-.21,floor+1.049,z,.044,.072,1.176,'#bac4c3');
 k.box(w-.218,floor+.846,z,.051,.102,.219,'#d69c3d');
 k.finishBox(steel,0,floor-.063,z,w*2+.19,.123,1.48,'#abb7be');
 k.finishBox(paint,0,floor+2.175,z,w*2,.14,1.6,'#c3cbc9');
 k.finishBox(lamp,0,floor+2.098,z,2.31,.038,.35,'#fff5dc');
 k.finishBox(paint,0,floor+1.04,z-.756,3.15,2.12,.098,'#bdc6c7');
 for(const a of [-1,1]){
  k.finishBox(steel,a*1.12,floor+1.07,z+.67,.06,2.08,.065,'#b9c2c1');
  k.box(a*.78,floor+1.04,z+.77,.86,2.09,.091,'#a6bbc3');
  for(const d of [-1,1]){
   k.box(a*(w-.047),floor+1,z+d*.69,.10,2.02,.076,'#29343d');
   k.cyl(a*(w-.21),floor+1,z+d*.586,.039,1.67,.039,'#e6b75d');
  }
  k.box(a*(w+.046),floor+.006,z,.054,.04,1.32,'#f3c246');
 }
}
