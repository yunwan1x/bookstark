import {interiorFinish,interiorContact} from '../buildings/interior-finishes.js';
import {landmarkKit} from './landmark-kit.js';
import {seedOf} from '../core/city-simulation.js';
// Bind the single-site grade profile to the same path sampler used elsewhere.
export {paiheRailKey,paiheRailWay,paiheFrame,paiheRailProfile} from '../transit/paihe-rail-level.js';

export const steel='#d3dfe2',rubber='#252e37',charcoal='#283e50',cloud='#f0f2eb',ocean='#23546b';
export function panel(title,sub='',bg=charcoal,accent='#ffc758'){
 return (g,w,h)=>{
  g.fillStyle=bg;g.fillRect(0,0,w,h);
  g.fillStyle=accent;g.fillRect(0,0,w*.015,h);
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f6fcff';g.font='bold '+Math.floor(Math.min(h*(sub?.48:.67),w/(title.length+.5)))+'px sans-serif';
  g.fillText(title,w*.51,h*(sub?.365:.51),w*.925);
  if(sub){g.fillStyle=accent;g.font='bold '+Math.floor(Math.min(h*.21,w/Math.max(4,sub.length*.63)))+'px sans-serif';g.fillText(sub,w*.51,h*.784,w*.89);}
 };
}
// A view-dependent sky band on the glazing keeps reflections consistent
// on moving trains and planes. No per-vehicle render targets.
export function transportGlass(material){
 material.customProgramCacheKey=()=> 'transit-window-v1';
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 eye=normalize(vViewPosition);
    vec3 reflection=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
    float sky=smoothstep(-.16,.21,reflection.y);
    float bright=pow(1.-abs(dot(eye,normal)),3.);
    outgoingLight+=mix(vec3(.014,.023,.027),vec3(.10,.174,.216),sky)*(.45+bright)
        +vec3(.08,.11,.135)*(1.-smoothstep(.015,.068,abs(reflection.y-.12)));
    #include <opaque_fragment>`);
 };
 return material;
}
export function hubTexture(T,type){
 if(type==='window')return transportGlass(new T.MeshStandardMaterial({color:0xaccee0,roughness:.21,metalness:.23}));

 const c=document.createElement('canvas');c.width=c.height=256;
 const g=c.getContext('2d'),glass=type==='glass',deck=type==='deck';
 const stops=glass?['#a9c8d1','#6895a6','#3f7287','#254b61']:deck?['#babdb9','#c0c0b7','#acb0ae','#c1bebe']:['#8797a2','#e9eced','#b8c7cc','#a1b4be'];
 const grad=g.createLinearGradient(0,0,0,256);
 stops.forEach((v,i)=>grad.addColorStop(i/3,v));g.fillStyle=grad;g.fillRect(0,0,256,256);
 if(glass){
  for(let i=0;i<12;i++){
   const h=22+seedOf(i)%80;
   g.fillStyle='#c1ebf021';g.fillRect(i*23,256-h,19,h);
   for(let j=0;j<h-8;j+=9){g.fillStyle=j%2?'#223d4b20':'#fff2cb30';g.fillRect(i*23+2,256-h+j+5,15,3);}
  }
  g.fillStyle='#def6ff34';g.beginPath();g.moveTo(0,10);g.lineTo(235,0);g.lineTo(0,133);g.fill();
 }
 if(deck)for(let i=0;i<11000;i++){g.fillStyle=i%3?'#271c1213':'#fffff425';g.fillRect(seedOf(2*i)%256,seedOf(2*i+1)%256,1.5,1.5);}
 for(let i=0;i<256;i+=glass?64:deck?128:12){
  g.fillStyle=glass?'#152d3999':'#343c414d';g.fillRect(i,0,2,256);g.fillStyle='#ffffff60';g.fillRect(i+2,0,1,256);
  if(type!=='alloy'){g.fillStyle='#26364380';g.fillRect(0,i,256,2);}
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 const material=new T.MeshStandardMaterial({map,metalness:glass?.16:.095,roughness:glass?.24:deck?.94:.54});
 return glass?transportGlass(material):material;
}
const surfaces=new WeakMap();
export function hubFinish(T,type){
 if(!surfaces.has(T))surfaces.set(T,{});
 const cache=surfaces.get(T);return cache[type]??=hubTexture(T,type);
}
export function pivot(T,parent,name,x=0,y=0,z=0,yaw=0){
 const g=new T.Group();g.name=name;g.position.set(x,y,z);g.rotation.y=yaw;parent.add(g);return g;
}
export function linePose(points,closed=false){
 const list=closed?[...points,points[0]]:points;
 const at=[0];for(let i=1;i<list.length;i++)at.push(at[i-1]+Math.hypot(list[i][0]-list[i-1][0],list[i][1]-list[i-1][1]));
 const length=at.at(-1);
 function point(d){
  if(closed)d=((d%length)+length)%length;else d=Math.max(0,Math.min(d,length));
  let l=0,h=at.length-1;while(h>l+1){const i=(l+h)>>1;if(d>at[i])l=i;else h=i;}
  const p=list[l],q=list[h],f=(d-at[l])/(at[h]-at[l]||1);
  return [p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,(p[2]??0)+((q[2]??0)-(p[2]??0))*f];
 }
 return {length,point,at(d,span=1.2){
  const p=point(d),a=point(d-span),b=point(d+span);
  return {x:p[0],z:p[1],y:p[2],heading:Math.atan2(b[0]-a[0],b[1]-a[1]),pitch:-Math.atan2(b[2]-a[2],Math.hypot(b[0]-a[0],b[1]-a[1]))};
 }};
}
export const fleet={
 shuttle:[11.2,2.83,3.14,'机场摆渡车'],tram:[6.6,1.96,2.53,'观光电瓶车'],tractor:[3.25,1.65,1.78,'牵引车'],
 baggage:[2.74,1.55,1.58,'行李拖斗'],freight:[8.6,2.45,3.48,'厢式货车'],catering:[7.25,2.39,3.22,'配餐升降车'],
 tanker:[8.25,2.48,2.92,'油罐车'],stairs:[7.25,2.26,3.64,'客梯车'],rescue:[7.7,2.65,2.96,'消防勤务车'],
 push:[4.95,2.84,1.89,'无杆牵引车'],van:[4.85,1.96,2.32,'维修面包车'],fork:[3.1,1.48,2.3,'叉车'],
};
export function hubVehicle(ctx,parent,kind,id=0,paint){
 const {T,materials}=ctx,[l,w,h,name]=fleet[kind];
 const root=pivot(T,parent,name),k=landmarkKit(T,materials,root,()=>0),seed=seedOf(kind+'/'+id);
 const tint=paint??(kind==='rescue'?'#b63c2a':['#edb34b','#21798c','#357498','#df7b39','#368b7c','#ce6044'][seed%6]);
 const short=l<5.5,r=short?.295:.43,axle=l*.33;
 k.plant(interiorContact(T),0,.019,0,w*1.52,l*1.17,1,cloud,0,-Math.PI/2);
 const enamel=interiorFinish(T,'rollingEnamel');
 const bus=['shuttle','tram','van'].includes(kind),cab=short?1.15:2.04;
 const glass=hubFinish(T,'window'),glassBox=(...p)=>k.finishBox(glass,...p,cloud);
 k.box(0,r+.055,0,w*.86,.28,l-.12,rubber);k.finishBox(enamel,0,r+.24,0,w,.37,l,cloud);
 for(const side of [-1,1]){
  for(const z of [-axle,axle,...(kind==='tanker'||kind==='freight'?[-axle+1.07]:[])]){
   const x=side*(w*.5-.065);
   k.rod(x-.16,r,z,x+.16,r,z,r*2,rubber);
   k.rod(x+.157*side,r,z,x+.179*side,r,z,r*1.19,steel);
   k.rod(x+.179*side,r,z,x+.192*side,r,z,r*.49,charcoal);
  }
  for(const end of [-1,1])k.box(side*w*.37,r+.31,end*(l*.5+.012),.23,.14,.06,end>0?'#fff3b6':'#c33b28');
  k.box(side*w*.502,r+.31,0,.036,.094,l*.98,tint);
 }
 if(bus){
  const n=Math.round(l/1.42),open=kind==='tram';
  k.finishBox(enamel,0,1.08,0,w,.45,l,tint);
  if(kind==='shuttle'){
   for(const side of [-1,1]){
    for(const z of [-l*.23,.63,l*.362]){
     k.box(side*(w*.5+.032),1.75,z,.078,2.36,1.29,charcoal);
     for(const s of [-1,1]){
      glassBox(side*(w*.5+.085),1.78,z+.31*s,.047,1.94,.53);
      k.box(side*(w*.5+.12),1.48,z+.062*s,.053,.32,.042,'#e9af43');
     }
    }
    for(let j=0;j<5;j++)k.box(side*(w*.5+.023),1.041,-1.48+j*.29,.042,.34,.165,cloud,0,-.43);
    k.box(side*(w*.5+.013),h-.39,0,.057,.14,l-.14,steel);
    k.box(side*(w*.5+.013),1.54,0,.057,.078,l-.14,charcoal);
    k.rod(side*1.22,h-.14,l/2,side*1.64,h-.26,l/2+.28,.087,charcoal);
    k.box(side*1.64,h-.51,l/2+.28,.18,.55,.21,charcoal);
    k.box(side*1.13,1.03,-l/2-.035,.23,.55,.06,'#bd4334');
    k.box(side*1.13,1.17,-l/2-.084,.22,.081,.047,'#f9edb0');
   }
   k.box(0,.88,-l/2-.055,.45,.18,.046,'#e9af43');
   k.box(0,h-.15,-l/2-.031,w*.87,.13,.058,'#872725');
   k.face(0,h-.47,l/2+.079,1.85,.32,panel('机坪摆渡    T2','',charcoal),0,true,224);
   k.face(0,h-.59,-l/2-.071,1.92,.46,panel('骆岗机场    T2','AIRPORT  SHUTTLE',charcoal),Math.PI,true,272);
  }
  for(let i=0;i<n;i++){
   const z=-l/2+(i+.5)*l/n;
   for(const side of [-1,1]){
    if(!open)glassBox(side*(w*.5-.028),(h+1.15)*.5,z,.062,h-1.29,l/n-.065);
    else{
     k.box(side*w*.251,1.34,z,w*.408,.086,.43,'#755448');
     k.box(side*w*.251,1.53,z-.231,w*.408,.41,.097,'#755448',0,-.103);
     k.rod(side*w*.451,1.55,z-.14,side*w*.451,1.55,z+.22,.048,steel);
    }
    k.box(side*(w*.5-.032),(h+1.1)*.5,z-l/n*.5,.072,h-1.1,.078,open?steel:charcoal);
   }
  }
  for(const sign of [-1,1]){
   // Open-sided carts have a low safety rail. Opaque reflective
   // coach windows must stay out of the passenger's line of sight.
   if(open){
    if(sign>0)for(const a of [-1,1])k.box(a*(w*.5-.032),1.796,l*.5-.03,.072,h-1.15,.078,steel);
    k.box(0,1.369,sign*(l*.5-.029),w-.08,.059,.062,steel);
   }else glassBox(0,(h+1.12)*.5,sign*(l*.5-.029),w-.08,h-1.26,.072);
   k.box(0,1.02,sign*(l*.5-.03),w,.41,.1,cloud);
  }
  k.box(0,h,0,w+.09,.16,l+.11,cloud);
  if(!open)k.box(0,h+.13,-.42,w*.73,.21,l*.43,steel);
  if(!open)k.box(0,h-.27,l/2+.02,w*.8,.33,.06,charcoal);
  if(!open&&kind!=='shuttle')for(let j=-4;j<=4;j++)k.box(j*.106,h-.27,l/2+.052,.065,.112,.015,'#ffb64c');
 }else if(kind==='baggage'){
  for(let i=0;i<5;i++)k.box((i%2-.5)*.67,1,-.78+.381*i,.62,.46+.08*(i%3),.57,i%2?tint:charcoal);
  for(const z of [-l*.45,l*.45])k.box(0,1,z,w,1,.061,steel);
  k.box(0,1.59,0,w,.09,l,tint);k.box(0,.41,l*.5+.31,.08,.08,.72,steel);
 }else{
  const z=(l-cab)*.5,H=Math.min(2.72,h);
  k.box(0,(H+.23)*.5,z,w*.99,H-1.2,cab,kind==='push'||kind==='rescue'?tint:cloud);
  glassBox(0,H-.48,z,w*.92,.77,cab*.91);k.box(0,H-.052,z,w,.12,cab,tint);
  k.box(0,.96,l*.5+.01,w*.63,.22,.048,charcoal);
  k.cyl(0,H+.1,z,.12,.19,.12,'#f5a32a');
  if(kind==='tanker'){
   k.rod(0,1.97,-l*.45,0,1.97,l*.5-cab-.22,2.04,'#c3d0d3');
   for(const u of [-2.97,-1.48,.14,1.49])k.rod(0,1.97,u-.028,0,1.97,u+.028,2.08,tint);
   k.box(0,2.96,-.9,.66,.19,l*.62,steel);
  }else if(kind==='stairs'){
   for(let j=0;j<14;j++)k.box(0,.91+j*.195,l*.38-j*.393,1.55,.205,.43,cloud);
   for(const u of [-.82,.82]){
    k.rod(u,1.86,2.8,u,4.58,-2.8,.055,tint);
    for(let j=0;j<6;j++)k.box(u,1.49+j*.512,2.71-j*1.075,.057,1.03,.06,steel);
   }
  }else if(kind==='fork'){
   for(const x of [-.46,.46]){
    k.box(x,1.27,l*.5,.1,2.53,.13,charcoal);k.box(x,.35,l*.5+.71,.12,.085,1.44,charcoal);
   }
  }else if(!short){
   const body=pivot(T,root,'货厢'),b=landmarkKit(T,materials,body,()=>0);
   b.finishBox(hubFinish(T,'alloy'),0,(h+.83)*.5,-cab*.5,w*.97,h-.86,l-cab-.14,kind==='rescue'?tint:cloud);
   for(const side of [-1,1])b.box(side*w*.49,1.61,-cab*.5,.029,.33,l-cab-.16,tint);
   b.finish();if(kind==='catering')root.userData.lift=body;
  }else k.box(0,1,-cab*.5,w,.47,l-cab,tint);
 }
 k.finish();root.userData.hubVehicle={kind,id,tint,l,w,h};return root;
}
