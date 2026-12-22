import {chooseTree} from '../../environment/trees.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {ringMesh,shoreMaterial} from '../swan/swan-lake.js';
import {insideRing,qingyuanPondLevel,qingyuanWater,trackCentre} from './qingyuan-terrain.js';
import {stadiumScene,campusRun} from '../campus-track.js';

const [trackX,trackZ]=trackCentre;
const south=[-3399.0,2158.8,.84];
const geeseBench=[-4211,1114];
const geeseSeat=Object.freeze({x:geeseBench[0],z:geeseBench[1],yaw:0,
  stand:Object.freeze([geeseBench[0],geeseBench[1]+.92])});
const labelFor=(g,w,h,title,fill='#bda16a')=>{
  g.clearRect(0,0,w,h);g.fillStyle='#3d4b43';g.fillRect(0,0,w,h);g.fillStyle=fill;
  g.font='650 '+Math.round(h*.59)+'px "Noto Sans CJK SC", sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(title,w*.5,h*.54,w*.94);
};
const rnd=n=>{const x=Math.sin(n*12.9898+3.572)*43758.5453;return x-Math.floor(x);};
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const rot=(x,z,yaw,u,v)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*v,z-Math.sin(yaw)*u+Math.cos(yaw)*v];
const bearings=[-.60,2.48,-.72];
const directions=['翡翠湖郡 · 翡翠路东侧','紫云路南侧 · 三联学院','安徽大学磬苑校区 · 南门'];
const exitKeys=['qingyuanExit1','qingyuanExit2','qingyuanExit3'];
export const qingyuanMetro={
  name:'安大磬苑校区',surface:exitKeys[2],keys:exitKeys,
  exits:exitKeys.map((key,i)=>({
    key,label:String(i+1),destination:directions[i],
    hint:i===2?'步行前往校园南门':i===1?'无障碍电梯 · 紫云路南侧':'翡翠路与紫云路北侧',
    detail:'出口已选为 '+(i+1)+' 口，沿站厅通道到地面即可出站。',
  })),
};

function groundMesh(T,root,ring,height,material,name,period=4.1){
  const geo=ringMesh(T,ring,[],height),p=geo.attributes.position,uv=[];
  for(let i=0;i<p.count;i++)uv.push(p.getX(i)/period,p.getZ(i)/period);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const mesh=new T.Mesh(geo,material);mesh.receiveShadow=true;mesh.name=name;root.add(mesh);return mesh;
}

function walks(T,root,paths,K,material){
  const p=[],uv=[],indices=[];
  for(const [,width,path] of paths){
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[X,Z]=path[i],d=length(path[i-1],path[i]);
      if(d<.03)continue;
      const dx=(Z-z)*width*.49/d,dz=(x-X)*width*.49/d,sections=Math.ceil(d/4.2),start=p.length/3;
      for(let j=0;j<=sections;j++)for(const side of [-1,1]){
        const xx=x+(X-x)*j/sections+side*dx,zz=z+(Z-z)*j/sections+side*dz;
        p.push(xx,K(xx,zz)+.087,zz);uv.push(xx/3.4,zz/3.4);
        if(j<sections&&side===-1){const a=start+j*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material);mesh.name='安徽大学 · 校园步道';mesh.receiveShadow=true;root.add(mesh);
}

function pond(T,root,data,K,mapFill){
  const time={value:0},dark={value:0};
  const mat=new T.ShaderMaterial({uniforms:{time,dark},side:T.DoubleSide,
    vertexShader:`varying vec3 p;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;uniform float time,dark;
      void main(){
        vec3 view=normalize(cameraPosition-p);
        float f=pow(1.-max(0.,view.y),3.);
        float a=sin(dot(p.xz,vec2(.92,.61))+time*1.15+sin(p.x*.21)*.63)*.015;
        float b=sin(dot(p.xz,vec2(-.46,1.22))-time*.82)*.011;
        vec3 col=mix(vec3(.063,.173,.159),vec3(.27,.41,.45),f);
        col=mix(col,vec3(.023,.051,.044),dark*.85)+vec3(.62,.82,.67)*(a+b);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`});
  for(const [id,ring] of Object.entries(data)){
    const mesh=groundMesh(T,root,ring,()=>qingyuanPondLevel(id),mat,id==='486300630'?'安大鹅池':'磬苑 · 校园水景');
    mesh.renderOrder=2;mapFill('lake-water',ring,[]);
  }
  return (t,n)=>{time.value=t;dark.value=n;};
}

function swans(T,materials,root){
  const y=qingyuanPondLevel('486300630'),black='#303536',beak='#ad4c42';
  const birds=Array.from({length:4},(_,i)=>{
    const group=new T.Group();group.name='磬苑鹅池 · 黑天鹅';root.add(group);
    const kit=landmarkKit(T,materials,group,()=>0);
    kit.ball(0,.16,-.12,.79,.38,1.09,black);
    for(const side of [-1,1]){
      kit.ball(side*.23,.227,-.18,.43,.32,.84,'#363b3a',-.11*side,.06);
      kit.ball(side*.24,.195,-.41,.29,.16,.31,'#484c49');
    }
    const neck=[[0,.16,.27],[0,.36,.41],[0,.64,.49],[0,.83,.47],[0,.90,.54],[0,.87,.66]];
    for(let n=1;n<neck.length;n++){
      kit.rod(...neck[n-1],...neck[n],.13-n*.008,black);
      kit.ball(...neck[n],.13-n*.007,.14-n*.008,.13-n*.006,black);
    }
    kit.ball(0,.87,.70,.145,.127,.204,black);
    kit.ball(0,.837,.845,.097,.068,.211,beak);
    kit.box(0,.843,.929,.089,.039,.035,'#e7dcca');
    kit.finish();
    return {group,i};
  });
  return (x,z,time,overview)=>{
    const visible=!overview&&Math.hypot(x+4203,z-1071)<103;
    for(const {group,i} of birds){
      group.visible=visible;
      if(!visible)continue;
      const a=time*.041+i*.24,rx=18.2+i*.70,rz=11.2-i*.41;
      group.position.set(-4203+rx*Math.cos(a),y+.031*Math.sin(time*2.8+i),1069+rz*Math.sin(a));
      group.rotation.set(.035*Math.sin(time*1.91+i),Math.atan2(-rx*Math.sin(a),rz*Math.cos(a)),
        .018*Math.sin(time*1.7+i),'YXZ');
    }
  };
}

function trees(kit,data){
  for(const [i,path] of [
    [[-4405,1322],[-4138,1314],[-3947,1303]],
    [[-4394,1395],[-4139,1406],[-3948,1401]],
    [[-3985,821],[-3967,1016],[-3936,1254]],
    [[-3549,2022],[-3458,2076],[-3421,2129]],
    [[-4082,582],[-4096,638],[-4093,751]],
    [[-3935,600],[-3921,705],[-3921,790]],
    [[-4256,1051],[-4263,1080],[-4220,1122],[-4161,1106]],
  ].entries()){
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j],d=length(a,b),count=Math.floor(d/12.2);
      for(let k=0;k<count;k++){
        const f=(k+.43)/count,x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f;
        const n=i*141+k*3+j*13,h=4.5+rnd(n)*3.4;
        if(insideRing(data.library,x,z)||qingyuanWater(x,z))continue;
        const species=['ginkgo','ginkgo','goldenrain','magnolia','plane','sweetgum'][i]??chooseTree('park',rnd(n+72));
        kit.tree(x,z,h+(i<2?1.35:.6),species,n);
      }
    }
  }
}

function shell(ctx,root,k,ring,K,height,gym=false){
  const {T}=ctx;
  const count=ring.length-1,mean=ring.slice(0,-1).reduce(([x,z],[a,b])=>[x+a/count,z+b/count],[0,0]);
  const y=K(...mean),stone=gym?'#b4bbb4':'#d6d2c3',bright=gym?'#c9cfcc':'#e7e0cb';
  const seam=gym?'#9daaa9':'#a9aca1',glass=gym?'#839d9f':'#607d85';
  const roof=new T.MeshStandardMaterial({color:gym?0x9ca7a5:0xb8b4a3,roughness:.87,side:T.DoubleSide});
  groundMesh(T,root,ring,()=>y+height,roof,gym?'磬苑体育馆 · 屋面':'文典阁 · 屋面');
  for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1],[X,Z]=ring[i],l=Math.hypot(X-x,Z-z);
    if(l<.06)continue;
    const yaw=Math.atan2(x-X,z-Z)+Math.PI/2,bx=(x+X)/2,bz=(z+Z)/2;
    const base=Math.min(y,K(x,z),K(X,Z))-.48;
    k.box(bx,(y+height+base)*.5,bz,l+.12,y+height-base,.42,stone,yaw);
    k.box(bx,y+.59,bz,l+.09,1.18,.54,seam,yaw);
    k.box(bx,y+height-.21,bz,l+.22,.43,.62,bright,yaw);
    if(l<1.25)continue;
    const n=Math.max(1,Math.round(l/(gym?4.4:2.7))),stories=gym?3:6;
    for(let level=0;level<stories;level++){
      const floor=y+1.15+(height-2.12)*(level+.5)/stories;
      k.box(bx,floor-(height-2.12)*.5/stories,bz,l+.04,.095,.50,seam,yaw);
      for(let j=0;j<n;j++){
        const f=(j+.5)/n,a=x+(X-x)*f,b=z+(Z-z)*f;
        k.box(a,floor,b,l/n*.73,gym?1.82:1.66,.49,glass,yaw);
        k.box(a,floor+.06,b,.038,gym?1.80:1.64,.54,'#c1c1ab',yaw);
      }
    }
  }
}

function library(ctx,root,k,ring,K){
  shell(ctx,root,k,ring,K,21.35);
  const T=ctx.T,x=-4201,z=1359,y=K(x,z);
  const octagon=Array.from({length:9},(_,i)=>{
    const a=(i%8+.5)*Math.PI/4;
    return [x+18.3*Math.cos(a),z+18.3*Math.sin(a)];
  });
  shell(ctx,root,k,octagon,K,32.0);
  const parapet=Array.from({length:9},(_,i)=>{
    const a=(i%8+.5)*Math.PI/4;
    return [x+16.7*Math.cos(a),z+16.7*Math.sin(a)];
  });
  groundMesh(T,root,parapet,()=>y+32.75,new T.MeshStandardMaterial({color:0x879292,side:T.DoubleSide,roughness:.74}),'文典阁 · 八角楼顶');
  const front=-4134.1,doorZ=1358.8,Y=K(front,doorZ);
  k.box(front+2.38,Y+3.38,doorZ,6.52,.28,17.8,'#a6afab');
  for(const side of [-1,1]){
    k.box(front+4.59,Y+1.56,doorZ+side*7.68,.34,3.14,.43,'#bfc3b7');
    k.box(front+.19,Y+1.86,doorZ+side*5.17,.18,3.69,2.01,'#567375');
  }
  for(let i=-4;i<=4;i++){
    k.box(front+.32,Y+1.52,doorZ+i*1.07,.13,2.99,1.03,'#4b696a');
    k.box(front+.41,Y+1.58,doorZ+i*1.07+.42,.053,2.88,.059,'#a5a8a1');
  }
  k.face(front+.35,Y+4.30,doorZ,14.4,1.65,
    (g,w,h)=>labelFor(g,w,h,'安徽大学图书馆 · 文典阁'),Math.PI/2,true,768);
  for(const side of [-1,1]){
    k.box(front-.54,Y+11.9,doorZ+side*27.0,2.08,23.9,4.62,'#c9c8bd');
    k.box(front-.72,Y+14.8,doorZ+side*13.76,.22,15.11,18.5,'#859a9e');
    for(let i=0;i<26;i++){
      const a=doorZ+side*(4.85+i*.705);
      k.box(front-.48,Y+14.8,a,.39,15.25,.089,'#d3d2c5');
    }
    for(let i=0;i<6;i++)k.box(front-.48,Y+7.55+i*2.9,doorZ+side*13.76,.48,.11,18.65,'#a8b4ae');
  }
  k.box(front-.55,Y+14.2,doorZ,.23,17.58,9.34,'#748f96');
  k.box(front-.50,Y+23.13,doorZ,.34,.28,9.65,'#a4aba2');
  for(const side of [-1,1])for(let i=0;i<5;i++){
    k.rod(front-.25,Y+5.7+i*3.05,doorZ+side*.16,front-.25,Y+8.72+i*3.05,doorZ+side*4.56,.096,'#96a9a2');
    k.rod(front-.26,Y+5.7+i*3.05,doorZ+side*4.56,front-.26,Y+8.72+i*3.05,doorZ+side*.16,.093,'#a1b0a7');
  }
  for(const d of [-8.7,8.7]){
    k.box(front+6.2,Y+.48,doorZ+d,2.34,.91,3.71,'#beb5a0');
    k.leaves(front+6.2,Y+1.15,doorZ+d,2.0,1.8,d);
  }
  return [front+6.0,doorZ,-Math.PI/2];
}

function southGate(k,K){
  const [x,z,yaw]=south,y=K(x,z);
  const part=(u,v,h,w,d,deep,color)=>{
    const [X,Z]=rot(x,z,yaw,u,v);
    k.box(X,y+h,Z,w,d,deep,color,yaw);
  };
  for(const u of [-12,-6.84,6.84,12]){
    part(u,0,2.87,1.16,5.74,1.43,'#b9b7ab');
    part(u,.71,3.00,.53,4.73,.058,'#858b80');
    part(u,0,5.81,1.53,.32,1.76,'#b4b4a4');
    part(u,0,6.30,.41,.64,.41,'#dbc39b');
    part(u,0,6.66,.61,.14,.61,'#57635d');
  }
  part(0,0,4.66,25.12,.83,1.13,'#b3b2a5');
  const [X,Z]=rot(x,z,yaw,0,.597);
  k.face(X,y+4.64,Z,12.0,.70,(g,w,h)=>{
    g.fillStyle='#b5b3a5';g.fillRect(0,0,w,h);g.fillStyle='#6a4d2d';
    g.font='650 '+Math.round(h*.76)+'px "Noto Sans CJK SC", sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillText('安徽大学',w*.5,h*.54,w*.94);
  },yaw,true,768);
  for(const side of [-1,1]){
    part(15.55*side,-1.28,1.37,5.0,2.74,3.26,'#929c91');
    part(15.55*side,-1.28,2.82,5.51,.24,3.76,'#687c72');
    part(15.55*side,.37,1.81,3.81,.97,.11,'#7faaa8');
    for(let j=0;j<9;j++)part(side*(5.38+j*.43),-.44,.68,.059,1.13,.086,'#465a56');
    part(side*7.07,-.44,1.21,3.70,.12,.11,'#4d625a');
  }
}

function approach(ctx,root,kit,K,stone){
  const {T}=ctx,[x,z,yaw]=south;
  const plaza=[[-19,-24],[19,-24],[19,15],[-19,15],[-19,-24]].map(([u,v])=>rot(x,z,yaw,u,v));
  groundMesh(T,root,plaza,(X,Z)=>K(X,Z)+.140,stone,'安徽大学 · 南门铺装',3.7);
  for(const side of [-1,1])for(const [forward,len] of [[-21,8.1],[-37,11.9],[-53,12.0]]){
    const [X,Z]=rot(x,z,yaw,side*8.8,forward);
    kit.box(X,.17,Z,10.2,.31,len,'#a8a99a',yaw);
    kit.box(X,.36,Z,9.7,.091,len-.48,forward===-21?'#677e49':'#769252',yaw);
    for(let i=-3;i<=3;i++){
      const [a,b]=rot(X,Z,yaw,side*3.0,i*(len-.4)/7);
      kit.shrub(a,b,.93,.47,.83,i%2?'osmanthus':'maple',a*37+b*23,.44);
    }
  }
  for(const v of [-2.8,-36.8]){
    const [X,Z]=rot(x,z,yaw,0,v);
    kit.box(X,.083,Z,12.0,.08,1.05,'#b0b0a0',yaw);
    for(let i=-5;i<=5;i++){
      const [a,b]=rot(X,Z,yaw,i*1.02,0);
      kit.box(a,.137,b,.66,.022,.94,'#ccc6aa',yaw);
    }
  }
}

function avenueActors(ctx,root,K){
  const paths=[
    [[-3410,2147],[-3449,2105],[-3491,2064],[-3544,2011]],
    [[-4130,1378],[-4106,1368],[-4069,1364],[-4026,1366],[-3969,1340]],
    [[-4411,1363],[-4374,1364],[-4328,1362],[-4262,1366],[-4242,1357]],
    [[-3945,505],[-3936,545],[-3933,592],[-3932,637],[-3932,706],[-3927,777]],
    [[-4253,1110],[-4237,1112],[-4198,1116],[-4164,1112],[-4145,1096]],
  ];
  const people=[];
  for(const [i,path] of paths.entries())for(let j=0;j<4;j++){
    const total=path.slice(1).reduce((s,b,k)=>s+length(path[k],b),0);
    people.push({person:actor(ctx,root,(i+j)%4),path,total,offset:j*.53*total+i*8,speed:.83+j*.12});
  }
  return (x,z,t,overview)=>{
    for(const {person,path,total,offset,speed} of people){
      let p=(offset+t*speed)%(2*total),back=p>total;
      if(back)p=2*total-p;
      let a=path[0],b,d;
      for(let i=1;i<path.length;i++){
        b=path[i];d=length(a,b);
        if(p<=d||i===path.length-1)break;
        p-=d;a=b;
      }
      const f=Math.max(0,Math.min(1,p/d)),yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
      const X=a[0]+(b[0]-a[0])*f,Z=a[1]+(b[1]-a[1])*f;
      person.group.visible=!overview&&Math.hypot(X-x,Z-z)<101;
      if(person.group.visible)walk(person,t,X,K(X,Z)+.096,Z,yaw+(back?Math.PI:0),.52);
    }
  };
}

export function qingyuanCampus(ctx,scene,atlas,K,{mapFill,solid,toast,audio}){
  const {T,materials}=ctx,root=new T.Group();
  root.name='安徽大学磬苑校区 · 开放街图';scene.add(root);
  const stone=shoreMaterial(T,'stone'),grass=shoreMaterial(T,'grass');
  const exterior=landmarkKit(T,materials,root,()=>0),kit=landmarkKit(T,materials,root,K,solid);
  const [x,z]=south;
  southGate(exterior,K);approach(ctx,root,kit,K,stone);trees(kit,atlas);
  const water=pond(T,root,atlas.ponds,K,mapFill),moveSwans=swans(T,materials,root);
  shell(ctx,root,exterior,atlas.gym,K,19.4,true);
  const libraryPose=library(ctx,root,exterior,atlas.library,K);
  const librarySquare=[[-4134,1350.1],[-4068,1350.1],[-4068,1367.5],[-4134,1367.5],[-4134,1350.1]];
  groundMesh(T,root,librarySquare,(X,Z)=>K(X,Z)+.119,stone,'文典阁东广场',3.18);
  for(const [X,Z] of [[-4120.4,1347.3],[-4101.2,1346.9],[-4082.0,1347.1],[-4120.5,1370.2],[-4100.7,1370.5],[-4081.8,1371.0]]){
    kit.planter(X,Z,3.05,1.37,Math.round(X+Z));
  }
  mapFill('building',atlas.gym,[]);mapFill('building',atlas.library,[]);mapFill('footway',atlas.plaza,[]);
  groundMesh(T,root,atlas.plaza,(x,z)=>K(x,z)+.082,stone,'鸣磬广场 · 校园中轴铺装',3.1);
  for(const b of atlas.boundary)mapFill('grass',b,[]);
  for(const [a,b,s] of [[-4355,1355,37],[-4349,1342,14],[-4183,1109,10]]){
    const ring=Array.from({length:65},(_,i)=>[a+s*Math.cos(i*Math.PI/32),b+s*.52*Math.sin(i*Math.PI/32)]);
    groundMesh(T,root,ring,(x,z)=>K(x,z)+.098,grass,'校园绿地');
  }
  for(let row=0;row<6;row++)for(const side of [-1,1]){
    const X=-4315+row*1.05,Z=1358.6+side*(12.5+row*.92);
    kit.box(X,(row+.6)*.111,Z,1.11,(row+.6)*.22,19.2+row*.7,'#7f9058');
    kit.box(X,1.03*(row+.6)*.22,Z,1.04,.081,18.85+row*.72,row%2?'#789655':'#6b854b');
  }
  const campusWalks=atlas.paths.concat([
    ['校园南门步道',5.4,[[-3346,2139],[-3364,2151],[-3390,2158],[-3409,2143],[-3439,2116]]],
    ['文典阁前广场连接',4.2,[[-4140,1358],[-4111,1351],[-4050,1349],[-3983,1346]]],
    ['北体育场入口',3.2,[[-3931,745],[-3945,733],[-3967,726],[-3976,718]]],
  ]);
  walks(T,root,campusWalks,K,stone);
  const lightSites=[];
  for(const [X,Z] of [[-3398,2146],[-3430,2119],[-4088,1378],[-4117,1351.8],[-4358,1387],geeseBench,[-4173,1107],
    [-3962,488],[-3931,553],[-3932,782],[-3866,1773]]){
    kit.bench(X,Z,2.40);
    kit.cyl(X+3.0,1.98,Z,.104,3.96,.10,'#788a84');
    kit.box(X+3.11,3.95,Z,.54,.083,.25,'#b0baaa');
    lightSites.push({x:X+3.11,z:Z,y:K(X+3.11,Z)+3.905,kind:'path'});
  }
  for(const [X,Z,yaw,title,sub] of [[-3385.2,2158,2.3,'磬苑校区','南门 · 地铁 3 号线'],
    [-4350,1371,1.5,'鸣磬广场','文典阁 · 大学生活动中心'],[-3947,551,0,'北体育场','环形跑道 · 篮球场'],[-4188,1114,0,'鹅池','树荫步道 · 请勿入水']]){
    kit.box(X,1.33,Z,2.12,1.21,.17,'#678178',yaw);
    kit.box(X,.43,Z,.09,.87,.11,'#637a70',yaw);
    kit.face(X+Math.sin(yaw)*.10,1.33,Z+Math.cos(yaw)*.10,2.02,1.14,printBoard({
      tag:'ANHUI UNIVERSITY',title,sub,color:'#3e6456'
    }),yaw,true,512);
  }
  exterior.finish();kit.finish();
  const stadium=stadiumScene(ctx,scene,K,solid),race=campusRun(ctx,stadium,toast,audio),walkers=avenueActors(ctx,root,K);
  const views={
    qingyuanSouth:{label:'安徽大学磬苑校区 · 南门',pose:[...rot(x,z,south[2],0,9.5),south[2]+Math.PI]},
    qingyuanRun:{label:'北体育场 · 400 米起跑线',pose:stadium.start},
    qingyuanCourts:{label:'北体育场 · 东侧篮球场',pose:[-3930.9,582.6,-1.03]},
    qingyuanGym:{label:'磬苑体育馆 · 东侧入口',pose:[-3886,459,-Math.PI/2]},
    qingyuanWendiange:{label:'文典阁 · 东门',pose:libraryPose},
    qingyuanLibrarySquare:{label:'文典阁 · 东广场',pose:[-4094.6,1358.6,-Math.PI/2]},
    qingyuanMingqing:{label:'鸣磬广场 · 校园中轴',pose:[-4319,1357,-Math.PI/2]},
    qingyuanGeese:{label:'鹅池 · 南侧树荫步道',pose:[-4201.1,1104,Math.PI]},
  };
  const docks=[
    {key:'qingyuanRentGate',name:'磬苑南门共享单车',x:-3428.2,z:2125.8,yaw:-2.34},
    {key:'qingyuanRentLibrary',name:'文典阁广场共享单车',x:-4080.8,z:1378.4,yaw:Math.PI/2},
    {key:'qingyuanRentTrack',name:'北体育场共享单车',x:-3918.6,z:777.6,yaw:.25},
  ];
  for(const d of docks)views[d.key]={
    label:d.name,pose:[...rot(d.x,d.z,d.yaw,0,1.7),d.yaw+Math.PI],
  };
  for(const [i,[,X,Z]] of atlas.exits.entries()){
    const yaw=bearings[i];
    views[exitKeys[i]]={label:'安大磬苑校区站 '+(i+1)+' 口',pose:[...rot(X,Z,yaw,0,4.6),yaw+Math.PI]};
  }
  const blockers=[atlas.library,atlas.gym].map(ring=>({ring,xs:ring.map(p=>p[0]),zs:ring.map(p=>p[1])}))
    .map(({ring,xs,zs})=>({ring,w:Math.min(...xs),e:Math.max(...xs),n:Math.min(...zs),s:Math.max(...zs)}));
  return {views,race,docks,lightSites,
    rest(x,z){
      // This existing bench faces +Z. Stay outside its original collision body.
      const front=z-geeseSeat.z;
      return front>.75&&front<1.35&&Math.abs(x-geeseSeat.x)<=.88?geeseSeat:null;
    },
    lightPaths:campusWalks.filter(([name])=>name).map(([,width,points])=>[points,width,34]),
    blocked(x,z,driving){
      if(x>-3260||x< -4530||z<360||z>2020)return false;
      if(qingyuanWater(x,z)||blockers.some(({ring,w,e,n,s})=>x>w&&x<e&&z>n&&z<s&&insideRing(ring,x,z)))return true;
      return driving&&((x-trackX)/57)**2+((z-trackZ)/104)**2<1.04;
    },
    update(player,time,dt,night){
      root.visible=player.overview||player.x< -3060&&player.z>105&&player.z<2650;
      if(root.visible){water(time,night);walkers(player.x,player.z,time,player.overview);moveSwans(player.x,player.z,time,player.overview);}
      race.update(player,time,dt);
    }
  };
}
