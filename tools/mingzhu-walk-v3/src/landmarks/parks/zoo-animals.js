import {landmarkKit} from '../landmark-kit.js';

const hides=new WeakMap();
const PI=Math.PI;

function fur(T,key){
  let batch=hides.get(T);
  if(!batch){batch=new Map();hides.set(T,batch);}
  if(batch.has(key))return batch.get(key);
  const texture=document.createElement('canvas');texture.width=320;texture.height=160;
  const g=texture.getContext('2d');
  let seed=999643;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32;};
  if(key==='zebra'){
    g.fillStyle='#eee9d9';g.fillRect(0,0,320,160);
    for(let i=-1;i<23;i++){
      const base=i*15.15,w=2.3+random()*4.4,phase=random()*6.28;
      g.fillStyle=i%4?'#282a2a':'#393934';
      g.beginPath();
      for(let y=0;y<=160;y+=4){
        const x=base+Math.sin(y*.045+phase)*(6+y*.031)+Math.sin(y*.092+phase*.3)*3.1;
        if(y===0)g.moveTo(x,y);else g.lineTo(x,y);
      }
      for(let y=160;y>=0;y-=4){
        const x=base+Math.sin(y*.045+phase)*(6+y*.031)+Math.sin(y*.092+phase*.3)*3.1;
        g.lineTo(x+w*(1.02+Math.sin(y*.088+phase)*.31),y);
      }
      g.fill();
    }
  }else{
    g.fillStyle='#d9b47b';g.fillRect(0,0,320,160);
    for(let row=-1;row<10;row++)for(let col=-1;col<13;col++){
      const x=col*26+(row%2)*12+4+random()*3.6,y=row*20+random()*3.5;
      g.fillStyle=['#995535','#a9633d','#ad7148','#8b5036'][Math.floor(random()*4)];
      g.beginPath();
      for(let i=0;i<7;i++){
        const a=i*6.283/7,r=.74+random()*.30;
        const X=x+Math.cos(a)*11.4*r,Z=y+Math.sin(a)*10.1*r;
        if(i)g.lineTo(X,Z);else g.moveTo(X,Z);
      }
      g.closePath();g.fill();
    }
  }
  const map=new T.CanvasTexture(texture);map.colorSpace=T.SRGBColorSpace;map.wrapS=1000;map.anisotropy=4;
  const material=new T.MeshStandardMaterial({map,roughness:.84});batch.set(key,material);return material;
}

function ellipsoid(T,root,geometry,coat,x,y,z,w,h,d,pitch=0){
  const mesh=new T.Mesh(geometry,coat);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.rotation.x=pitch;
  mesh.receiveShadow=true;mesh.castShadow=true;root.add(mesh);
}

function group(T,parent,x=0,y=0,z=0){
  const root=new T.Group();root.position.set(x,y,z);parent?.add(root);return root;
}

function legs(T,m,body,{hip,base,front,back,width,coat,dark}){
  const pairs=back===undefined?[front]:[front,back];
  return pairs.flatMap((z,rz)=>[-1,1].map((side,i)=>{
    const first=group(T,body,side*width,hip,z),half=hip*.54;
    const knee=group(T,first,0,-half,0),a=landmarkKit(T,m,first,()=>0),b=landmarkKit(T,m,knee,()=>0);
    a.ball(0,-half*.44,0,base,half*1.46,base*1.09,coat);
    b.ball(0,-.033,0,base*.78,base*.86,base*.74,coat);
    b.rod(0,0,0,0,-(hip-half)+base*.49,.035,base*.59,coat);
    b.ball(0,-(hip-half)+base*.23,.052,base*1.04,base*.57,base*1.13,dark);
    a.finish();b.finish();return {first,knee,side:(rz===i?1:-1)};
  }));
}

function gait(limbs,time,moving,pace,stride=.54){
  const beat=time*pace;
  for(const {first,knee,side} of limbs){
    const swing=Math.sin(beat)*side;
    first.rotation.x=swing*moving*stride;
    knee.rotation.x=Math.max(0,swing)*moving*.57;
  }
}

function hooves(ctx,zebra){
  const {T,materials:m}=ctx,root=group(T),body=group(T,root),zero=()=>0;
  const key=zebra?'zebra':'giraffe',skin=fur(T,key),coat=zebra?'#d8d4c6':'#bb8052';
  const height=zebra?1.02:2.23,chest=zebra?1.38:2.66;
  ellipsoid(T,body,m.ball,skin,0,chest,-.16,zebra?.73:1.02,zebra?.78:1.0,zebra?1.70:2.02);
  ellipsoid(T,body,m.ball,skin,0,chest+.11,.45,zebra?.67:.94,zebra?.69:1.01,zebra?.91:1.06);
  const limb=legs(T,m,body,{hip:height,base:zebra?.176:.225,front:zebra?.56:.66,back:zebra?-.76:-.93,width:zebra?.245:.352,coat,dark:'#484238'});
  const neck=group(T,body,0,chest,zebra?.57:.74),k=landmarkKit(T,m,neck,zero);
  const top=zebra?.61:1.84,over=zebra?.37:.65;
  ellipsoid(T,neck,m.ball,skin,0,top*.46,over*.40,zebra?.39:.51,zebra?1.05:2.23,zebra?.49:.63,zebra?.50:.23);
  for(let i=0;i<(zebra?7:10);i++){
    const t=i/(zebra?7:10);
    k.ball(0,top*t+.20,over*t-.12,zebra?.086:.102,zebra?.24:.30,.22,zebra?'#433e39':'#76523d',0,.42);
  }
  const head=group(T,neck,0,top,over),face=landmarkKit(T,m,head,zero);
  ellipsoid(T,head,m.ball,skin,0,.03,.21,zebra?.48:.51,zebra?.49:.43,zebra?.79:.81,.18);
  face.ball(0,-.075,.51,zebra?.39:.42,.28,.32,zebra?'#4a4843':'#b58263');
  for(const side of [-1,1]){
    const x=side*(zebra?.188:.206);
    face.ball(x,.124,.27,.093,.102,.106,'#312b27');
    face.ball(x+side*.035,.144,.292,.030,.035,.033,'#f6edcf');
    face.ball(side*.11,-.058,.645,.051,.059,.034,'#564338');
    face.ball(side*.30,.265,-.006,.16,zebra?.38:.31,.21,coat,side*.15,-.31,-side*(zebra?.22:.73));
    face.ball(side*.319,.272,.058,.084,zebra?.229:.175,.055,'#b78c75',side*.15,-.31,-side*(zebra?.22:.73));
    if(!zebra){
      face.rod(side*.126,.21,.085,side*.151,.49,.06,.086,'#c09b68');
      face.ball(side*.15,.49,.06,.116,.135,.121,'#78513b');
    }
  }
  const tail=group(T,body,0,chest+.13,zebra?-.95:-1.14),end=landmarkKit(T,m,tail,zero);
  end.rod(0,0,0,0,-.56,-.23,zebra?.058:.063,coat);
  end.ball(0,-.59,-.25,.13,.26,.14,'#5a4d40',0,-.32);
  k.finish();face.finish();end.finish();
  return {root,pose(time,moving,doing){
    gait(limb,time,moving,zebra?7.6:5.3,zebra?.70:.49);
    body.position.y=Math.abs(Math.sin(time*(zebra?7.6:5.3)))*.029*moving;
    neck.rotation.x=zebra?.17+doing*1.61:-doing*.16+Math.sin(time*1.8)*.038;
    head.rotation.x=zebra?-doing*.16:doing*.20+Math.sin(time*4.4)*.04*doing;
    tail.rotation.z=Math.sin(time*2.65)*(.25+moving*.19);
  }};
}

function smallMammal(ctx,panda){
  const {T,materials:m}=ctx,root=group(T),body=group(T,root),zero=()=>0,k=landmarkKit(T,m,body,zero);
  const fur=panda?'#a96039':'#a38966',pale=panda?'#e4ceaf':'#b09673',dark=panda?'#583b31':'#5b4937';
  const hip=panda?.221:.302;
  k.ball(0,hip+.18,-.11,panda?.40:.59,panda?.44:.67,panda?.86:1.09,fur);
  k.ball(0,hip+.22,.27,panda?.36:.51,panda?.37:.53,.48,pale);
  const limb=legs(T,m,body,{hip,base:panda?.12:.151,front:.28,back:-.40,width:panda?.138:.181,coat:dark,dark});
  const head=group(T,body,0,hip+.30,panda?.37:.46),h=landmarkKit(T,m,head,zero);
  h.ball(0,.03,.05,panda?.46:.48,panda?.38:.39,panda?.44:.52,fur);
  h.ball(0,-.058,.24,panda?.29:.39,.235,panda?.214:.36,pale,0,-.12);
  h.ball(0,-.026,panda?.341:.416,.136,.088,.106,'#534239');
  for(const side of [-1,1]){
    if(panda){
      h.ball(side*.162,-.035,.182,.188,.145,.207,'#e7d4b6',0,0,side*.18);
      h.ball(side*.105,.067,.201,.091,.145,.111,'#a46346',0,-.32);
      h.ball(side*.133,.138,.179,.103,.065,.086,'#e6ccb3');
    }
    h.ball(side*.171,.076,.212,.066,.074,.081,'#332b24');
    h.ball(side*.193,.091,.237,.021,.022,.022,'#eee0c8');
    h.ball(side*.156,.190,-.014,panda?.165:.13,panda?.205:.13,.095,pale,0,.15,-side*.48);
    h.ball(side*.163,.204,.019,panda?.101:.072,panda?.13:.072,.042,dark,0,.15,-side*.48);
  }
  const tail=group(T,body,0,.41,-.46);
  if(panda){
    const dock=landmarkKit(T,m,tail,zero);
    for(let i=0;i<10;i++){
      const f=i/9;
      dock.ball(f*f*.165,-f*.05+f*f*.18,-i*.066,.247-.10*f,.237-.08*f,.175,i%2?'#aa6947':'#805440');
    }
    dock.finish();
  }
  k.finish();h.finish();
  return {root,pose(time,moving,doing){
    gait(limb,time,moving,panda?8.7:7.0,panda?.58:.70);
    head.rotation.x=Math.sin(time*1.36)*.071-doing*.11;
    head.rotation.y=Math.sin(time*.83)*.23;
    tail.rotation.z=Math.sin(time*3.8)*(.16+moving*.20);
  }};
}

function flamingo(ctx){
  const {T,materials:m}=ctx,root=group(T),body=group(T,root),zero=()=>0,k=landmarkKit(T,m,body,zero);
  const pink='#dab2a9',rose='#ce8e83';
  k.ball(0,1.05,-.09,.41,.43,.67,pink);
  k.ball(0,.97,-.32,.25,.28,.35,'#cc8c84',0,.3);
  for(const side of [-1,1]){
    k.ball(side*.14,1.04,-.17,.21,.31,.56,rose,0,.18);
    k.ball(side*.18,.93,-.32,.065,.14,.29,'#ac757a',0,.35);
  }
  const limb=legs(T,m,body,{hip:.96,base:.061,front:.04,width:.104,coat:'#bd857a',dark:'#a87473'});
  const neck=group(T,body,0,1.09,.17),n=landmarkKit(T,m,neck,zero);
  const segments=[[0,0],[.17,.11],[.40,.17],[.60,.11],[.68,.20],[.69,.36]];
  for(let i=1;i<segments.length;i++){
    const [y,z]=segments[i-1],[Y,Z]=segments[i];
    n.rod(0,y,z,0,Y,Z,.111-i*.009,rose);n.ball(0,Y,Z,.108-i*.007,.126,.107,rose);
  }
  n.ball(0,.695,.37,.151,.187,.211,rose);
  n.ball(0,.634,.475,.123,.131,.190,'#dab7a5',0,.62);
  n.ball(0,.563,.532,.098,.12,.108,'#443e3c',0,.32);
  for(const s of [-1,1])n.ball(s*.069,.727,.404,.046,.044,.041,'#4f4843');
  k.finish();n.finish();
  return {root,pose(time,moving,doing){
    gait(limb,time,moving,6.1,.54);
    neck.rotation.x=doing*(1.68+Math.sin(time*3.45)*.09)+.10;
    neck.rotation.z=Math.sin(time*2.6)*.085*doing;
  }};
}

export function zooAnimal(ctx,parent,species,index){
  const rig=species==='giraffe'||species==='zebra'?hooves(ctx,species==='zebra'):
    species==='flamingo'?flamingo(ctx):smallMammal(ctx,species==='panda');
  rig.root.name='动物园-'+species+'-'+index;
  rig.root.scale.setScalar([1,.88,.94,.82,.91][index%5]);
  rig.root.visible=false;parent.add(rig.root);return rig;
}
