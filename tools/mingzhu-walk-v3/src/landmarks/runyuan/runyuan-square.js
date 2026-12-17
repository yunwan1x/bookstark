// Runyuan's central walk and children's lawn, drawn from the estate photo album and its community tour.
import {landmarkKit} from '../landmark-kit.js';

const tau=2*Math.PI, stone='#cbb79b', ivory='#ded0ae', carved='#a18a70', iron='#393d3c';
const pavilionX=606,pavilionZ=-152;
const steps=[[3.63,.10],[3.35,.20],[3.07,.30]];
const polar=(a,r)=>[Math.sin(a)*r,Math.cos(a)*r];

// The original planting plan has tree points and stone edging through the new hardscape.
const movedTrees=new Map([
 ['605,-153',[598.6,-154]],['609,-147',[598.6,-147]],['611,-137',[598.7,-139]],
 ['621,-139',[624.3,-135.5]],['615,-143',[619.5,-145.8]],['602,-173',[599.1,-174]]
]);
export function gardenTreePoints(trees){
 return trees.map(p=>movedTrees.get(p[0]+','+p[1])??p);
}

const pavingBounds=[[606,-145.5,7.05,12.22,0],[616,-138.5,6.68,4.49,-.17],[603,-170,3.47,3.47,0]];
function coveredRange([x,z],[X,Z],[cx,cz,w,d,yaw]){
 const cs=Math.cos(yaw),sn=Math.sin(yaw),dx=x-cx,dz=z-cz;
 let lo=0,hi=1;
 for(const [origin,delta,r] of [[dx*cs-dz*sn,(X-x)*cs-(Z-z)*sn,w],[dx*sn+dz*cs,(X-x)*sn+(Z-z)*cs,d]]){
  if(Math.abs(delta)<1e-8){if(Math.abs(origin)>r)return;continue;}
  const a=(-r-origin)/delta,b=(r-origin)/delta;
  lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
  if(hi<=lo)return;
 }
 return [lo,hi];
}
export function gardenBedEdges(lines){
 const result=[];
 for(const line of lines){
  let run=[];
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
   const cuts=pavingBounds.map(bounds=>coveredRange(a,b,bounds)).filter(Boolean).sort((u,v)=>u[0]-v[0]);
   let start=0;
   for(const [lo,hi] of cuts){
    if(lo>start){if(!run.length)run.push(at(start));run.push(at(lo));}
    if(run.length>1)result.push(run);run=[];start=Math.max(start,hi);
   }
   if(start<1){if(!run.length)run.push(at(start));run.push(b);}
  }
  if(run.length>1)result.push(run);
 }
 return result;
}
export function registerRotundaSteps(register){
 const point=(i,r)=>{const [x,z]=polar(i*tau/32,r);return [pavilionX+x,pavilionZ+z];};
 const inner=steps.at(-1);
 register(Array.from({length:32},(_,i)=>point(i,inner[0])),inner[1]);
 for(let j=0;j<steps.length-1;j++)for(let i=0;i<32;i++){
  const [r,y]=steps[j],s=steps[j+1][0];
  register([point(i,r),point(i+1,r),point(i+1,s),point(i,s)],y);
 }
}

// One vertex-coloured mesh per finish holds the moulded stone, canopy and slides.
function surfaces({T,root}){
 const opaque={p:[],c:[],indices:[]},clear={p:[],c:[],indices:[]},tint=new T.Color();
 function sheet(rows,cols,at,color,glass=false){
  const bag=glass?clear:opaque,base=bag.p.length/3;tint.set(color);
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   bag.p.push(...at(i/cols,j/rows));bag.c.push(tint.r,tint.g,tint.b);
   if(j<rows&&i<cols){const a=base+j*(cols+1)+i,b=a+cols+1;bag.indices.push(a,a+1,b,a+1,b+1,b);}
  }
 }
 function turn(x,z,profile,color,sides=32,flute=0){
  sheet(profile.length-1,sides,(u,v)=>{
   const [radius,y]=profile[Math.round(v*(profile.length-1))],a=u*tau,r=radius*(1+flute*Math.cos(a*12));
   return [x+r*Math.sin(a),y,z+r*Math.cos(a)];
  },color);
 }
 function finish(){
  for(const [bag,transparent] of [[opaque,false],[clear,true]]){
   if(!bag.indices.length)continue;
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(bag.p,3));
   g.setAttribute('color',new T.Float32BufferAttribute(bag.c,3));g.setIndex(bag.indices);g.computeVertexNormals();g.computeBoundingSphere();
   const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:transparent?.20:.71,side:T.DoubleSide,transparent,opacity:transparent?.33:1,depthWrite:!transparent});
   const mesh=new T.Mesh(g,mat);mesh.castShadow=!transparent;mesh.receiveShadow=true;root.add(mesh);
  }
 }
 return {sheet,turn,finish};
}

function hedge(k,x,z,w,d,kind='osmanthus'){
 k.box(x,.164,z,w-.09,.077,d-.09,'#584f40');
 const count=Math.ceil(w*d*4);
 for(let i=0;i<count;i++){
  const u=((i*.618034+.12)%1)-.5,v=((i*.414214+.16)%1)-.5;
  const px=x+u*(w-.18),pz=z+v*(d-.13);
  k.shrub(px,pz,.55,.46+.08*Math.sin(i*1.27),.57,kind,x*71+z*31+i,.21);
 }
 k.solid(x,z,w*.50,d*.50,.64);
}
function plantedIsland(k,sc,x,z,rx,rz){
 // Lawn mounds, burgundy underplanting and taller shrubs soften the outer edge of the paving.
 sc.sheet(4,36,(u,v)=>[x+rx*v*Math.sin(u*tau),.13+.13*(1-v*v),z+rz*v*Math.cos(u*tau)],'#799262');
 for(let i=0;i<18;i++){
  const a=i*2.40,r=.76*Math.sqrt(i/17),X=x+r*rx*Math.sin(a),Z=z+r*rz*Math.cos(a);
  k.shrub(X,Z,.95,.59,.87,i%4?'osmanthus':'maple',x*49+z*37+i,.24);
 }
 for(const side of [-1,1]){
  const X=x+side*rx*.3,Z=z+side*rz*.32;
  k.tree(X,Z,side<0?1.92:2.12,side<0?'maple':'osmanthus',X*59+Z*61,.215,.76,'pit');
  k.solid(X,Z,.27,.27,1.58);
 }
}
function lamp(k,x,z){
 const metal='#474b42';k.cyl(x,.24,z,.32,.44,.32,metal);k.cyl(x,2.12,z,.11,3.76,.11,metal);
 for(const side of [-1,0,1]){
  const X=x+side*.41,h=side?3.65:4.06;
  if(side)k.rod(x,3.34,z,X,3.57,z,.057,metal);
  k.cyl(X,h,z,.18,.11,.18,metal);k.ball(X,h+.23,z,.27,.42,.27,'#dfd0a5');
  for(const j of [-1,1])k.rod(X+j*.084,h+.04,z+.06,X+j*.106,h+.37,z+.065,.020,metal);
  k.cyl(X,h+.42,z,.31,.065,.31,metal);k.ball(X,h+.475,z,.24,.11,.24,metal);
 }
 k.solid(x,z,.14,.14,3.9);
}
// AJK community photo e57f037de44db1d0664f6bfa34a7fa3f: fluted bowls and clipped planting.
function urn(k,sc,x,z,y,plant){
 const profile=[[.02,.02],[.29,.02],[.31,.09],[.18,.15],[.15,.25],[.24,.28],[.35,.34],[.44,.52],[.46,.63],[.49,.65],[.49,.70],[.40,.71],[.37,.59]];
 sc.turn(x,z,profile.map(([r,h])=>[r,y+h]),stone,36,.030);
 k.cyl(x,y+.61,z,.72,.045,.72,'#615747');
 for(let j=0;j<5;j++){
  const a=j*2.4+x+z,r=.22*Math.sqrt(j/4);
  for(let i=0;i<3;i++)k.plant(plant,x+r*Math.sin(a),y+.78-.26*r,z+r*Math.cos(a),.43,.32,1,
    i===0?'#849146':i===1?'#bac665':'#a4ae51',a+i*Math.PI/3);
 }
}
function brickWalk(k,c){
 const {T,root}=c;
 function tileTexture(herringbone){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const g=canvas.getContext('2d');g.fillStyle=herringbone?'#70594e':'#958976';g.fillRect(0,0,256,256);
  for(let row=-1;row<=16;row++)for(let col=-1;col<=16;col++){
   const m=((col-row)%4+4)%4;
   if(herringbone?(m!==0&&m!==3):col%2!==0)continue;
   const x=col*16+(herringbone?0:(row&1)*16),y=row*16,vertical=herringbone&&m===3;
   const shade=62+((Math.abs(row*17+col*23)+21)%12);
   g.fillStyle='hsl('+(herringbone?19:37)+',22%,'+shade+'%)';
   g.fillRect(x+.7,y+.7,vertical?14.6:30.6,vertical?30.6:14.6);
  }
  const tex=new T.CanvasTexture(canvas);tex.wrapS=tex.wrapT=1000;tex.anisotropy=4;tex.colorSpace=T.SRGBColorSpace;
  if(herringbone)tex.rotation=Math.PI/4;
  return tex;
 }
 // Water-table apron, ashlar edges and red insets share two batches.
 const plazaY=c.floor(0,6.5);
 function paving(map){
  const points=[],uv=[],colors=[],index=[],tint=new T.Color();
  return {
   pad(x,z,w,d,y,color){
    const base=points.length/3;tint.set(color);
    for(const v of [1,-1])for(const u of [-1,1]){
     const X=x+u*w/2,Z=z+v*d/2;
     points.push(X,plazaY+y,Z);uv.push(X/3.2,-Z/3.2);colors.push(tint.r,tint.g,tint.b);
    }
    index.push(base,base+1,base+2,base+2,base+1,base+3);
   },
   finish(){
    const geo=new T.BufferGeometry();
    for(const [key,data,size] of [['position',points,3],['uv',uv,2],['color',colors,3]])geo.setAttribute(key,new T.Float32BufferAttribute(data,size));
    geo.setIndex(index);geo.computeVertexNormals();geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map,vertexColors:true,roughness:.89}));
    mesh.receiveShadow=true;root.add(mesh);
   }
  };
 }
 const stone=paving(tileTexture(false)),red=paving(tileTexture(true));
 stone.pad(0,6.5,13.9,24.2,.109,'#e2c9a2');
 stone.pad(0,13.77,3.95,9.66,.116,'#a6b3bf');red.pad(0,13.77,3.60,9.66,.125,'#c38079');
 for(const side of [-1,1]){
  // The transverse band runs between the forward pair of plinths on each bank.
  stone.pad(side*4.44,12.77,4.92,2.73,.116,'#a6b3bf');
  red.pad(side*4.44,12.77,4.64,2.43,.125,'#bd8077');
 }
 stone.finish();red.finish();
}
function spillWater(k,c,x,z,width,length,y){
 const {T,root}=c;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
 const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(64,64);
 for(let i=0;i<4096;i++){
  const x=i%64*tau/64,z=Math.floor(i/64)*tau/64;
  pixels.data.set([128+24*Math.cos(x+4*z),128+33*Math.sin(z*5+2*Math.sin(x*2)),251,255],i*4);
 }
 ctx.putImageData(pixels,0,0);const normal=new T.CanvasTexture(canvas);normal.wrapS=normal.wrapT=1000;normal.repeat.set(2,4);
 const mat=new T.MeshPhysicalMaterial({color:'#354644',normalMap:normal,metalness:.16,roughness:.23,envMapIntensity:.24,clearcoat:.17});
 const mesh=new T.Mesh(new T.PlaneGeometry(width,length),mat);
 mesh.position.set(x,y,z);mesh.rotation.x=-Math.PI/2;mesh.receiveShadow=true;root.add(mesh);
 const film=new T.InstancedMesh(c.materials.unit,new T.MeshBasicMaterial({color:'#b6c6bb',transparent:true,opacity:.46,depthWrite:false}),35);
 root.add(film);film.frustumCulled=false;const node=new T.Object3D();
 return time=>{
  normal.offset.y=(time*.055)%1;
  for(let i=0;i<35;i++){
   const p=(time*.90+i*.381966)%1;
   node.position.set(x+(i/34-.5)*(width-.15),y-.015-p*.22,z+length/2+.025+.033*p*p);
   node.scale.set(.010+.006*(i%3),.09,.009);node.updateMatrix();film.setMatrixAt(i,node.matrix);
  }
  film.instanceMatrix.needsUpdate=true;
 };
}
function pavilion(k,c){
 const sc=surfaces(c);brickWalk(k,c);
 plantedIsland(k,sc,-7.68,1.55,1.42,3.48);plantedIsland(k,sc,-7.45,10.50,1.31,3.11);
 plantedIsland(k,sc,6.85,-3.11,1.79,1.68);lamp(k,-5.96,-.42);
 // The long dark-granite water table shares the centre line of the herringbone-coloured brick walk.
 k.box(0,.13,8.22,3.53,.20,7.17,'#a9a392');
 k.box(0,.19,8.22,3.32,.12,6.97,'#39423f');
 k.box(0,.35,7.99,3.11,.30,6.39,'#292d2d');
 for(const x of [-1.704,1.704])k.box(x,.231,8.22,.116,.096,7.17,'#b9b6a9');
 k.box(0,.39,11.22,3.11,.22,.13,'#48524b');
 const water=spillWater(k,c,0,7.99,3.10,6.61,.507);k.solid(0,8.22,1.72,3.54,.76);
 for(const side of [-1,1]){
  const x=side*5.30;
  // Four per bank in the plaza photo. Retain both ends of the old run; spacing is fitted.
  for(const z of [3.1,6.97,10.83,14.7]){
   k.box(x,.40,z,.85,.71,.84,'#b7a388');k.box(x,.79,z,.97,.09,.94,ivory);
   k.box(x,.45,z+.425,.55,.42,.026,'#a59279');k.box(x,.45,z+.442,.46,.33,.022,'#c6b397');
   k.box(x-side*.43,.45,z,.026,.42,.55,'#a59279');k.box(x-side*.446,.45,z,.022,.33,.46,'#c6b397');
   urn(k,sc,x,z,.84,c.materials.plant);k.solid(x,z,.49,.49,1.56);
  }
  hedge(k,x+side*.99,6,1.17,4.46);
  // A low grass border rather than a second tall hedge at the front of the lawn.
  k.box(x+side*.99,.153,11.8,1.08,.078,4.37,'#798751');
  k.box(x+side*.49,.201,11.8,.086,.142,4.37,'#b5a28c');
  for(let i=0;i<29;i++){
   const X=x+side*(.67+.65*(i*.618034%1)),Z=9.79+4.01*(i*.414214%1),h=.128+.042*Math.sin(i*2.7);
   for(const a of [0,1.57])k.plant(c.materials.grass,X,.18+h/2,Z,.36,h,1,i%3?'#97aa65':'#809251',i*2.4+a);
  }
  hedge(k,x,-2.42,1.29,3.12,'maple');
 }
 for(const [r,h] of steps)sc.turn(0,0,[[r,.02],[r,h],[.005,h]],h===.3?'#d7ccba':'#b7afa2',48);
 for(let j=0;j<8;j++){
  const [x,z]=polar(Math.PI/8+j*Math.PI/4,2.47);
  sc.turn(x,z,[[.29,.30],[.29,.40],[.27,.43],[.27,.48],[.213,.52],[.194,.62],[.177,2.94],[.22,3.00],[.24,3.08],[.31,3.12],[.31,3.20]],ivory,28,.012);
  k.solid(x,z,.23,.23,3.2);
 }
 sc.turn(0,0,[[2.40,3.15],[2.73,3.15],[2.82,3.22],[2.79,3.28],[2.78,3.59],[2.88,3.64],[2.91,3.73],[2.41,3.73],[2.40,3.15]],'#ac9382',64);
 // Curved metal ribbons alternate with open wrought-iron scrollwork.
 const dome=(a,b,r=2.72)=>[r*Math.cos(b)*Math.sin(a),3.72+2.12*Math.sin(b),r*Math.cos(b)*Math.cos(a)];
 const ribs=16;
 for(let i=0;i<ribs;i++){
  const a=i*tau/ribs;
  sc.sheet(16,3,(u,v)=>dome(a+(u-.5)*(.077+.036*v),v*1.55),iron);
  for(let j=0;j<8;j++)k.rod(...dome(a,j*1.54/8),...dome(a,(j+1)*1.54/8),.062,'#444846');
  for(const side of [-1,1]){
   const mid=a+Math.PI/ribs;
   let last=dome(mid,.03);
   for(let j=1;j<=15;j++){const t=j/15,ang=mid+side*(.062+.072*Math.sin(t*Math.PI*1.2))*Math.sin(t*Math.PI);
    const pos=dome(ang,.03+.88*t);k.rod(...last,...pos,.039,iron);last=pos;}
   let p=dome(mid,.115);for(let j=1;j<=12;j++){const a0=j/12*Math.PI*1.80,r=.104*(1-j/14);
    const q=dome(mid+side*(.105-r*Math.cos(a0)),.115+r*Math.sin(a0));k.rod(...p,...q,.038,iron);p=q;}
  }
 }
 sc.turn(0,0,[[2.74,3.72],[2.76,3.80],[2.72,3.83]],iron,64);
 sc.turn(0,0,[[.12,5.79],[.13,5.88],[.07,5.99],[.025,6.12]],iron);
 sc.finish();
 return {update(time,dt,near){if(near<70)water(time);}};
}

function fountain(k,c){
 const sc=surfaces(c);k.cyl(0,.056,0,7.06,.095,7.06,'#c2b499');
 sc.turn(0,0,[[2.46,.09],[2.66,.12],[2.67,.30],[2.69,.37],[2.60,.40],[2.46,.39],[2.39,.31],[2.39,.18]],stone,64);
 k.cyl(0,.217,0,4.90,.055,4.90,'#74816c');
 sc.turn(0,0,[[.77,.24],[.77,.35],[.68,.38],[.70,.46],[.56,.48],[.44,.63],[.35,1.02],[.31,1.19],[.39,1.32]],'#b19d7f',48,.044);
 sc.turn(0,0,[[.34,1.14],[.53,1.20],[.89,1.32],[1.20,1.49],[1.32,1.59],[1.32,1.66],[1.23,1.68],[.91,1.57],[.34,1.47]],stone,64);
 sc.turn(0,0,[[.36,1.49],[.34,1.65],[.28,1.75],[.20,2.03],[.19,2.22],[.29,2.29]],'#b8a68a',48,.055);
 sc.turn(0,0,[[.23,2.20],[.48,2.29],[.63,2.39],[.68,2.46],[.65,2.51],[.55,2.50],[.15,2.42]],ivory,48);
 sc.turn(0,0,[[.15,2.40],[.14,2.49],[.11,2.53],[.12,2.59],[.09,2.68],[.02,2.72]],stone);
 for(let j=0;j<28;j++){const [x,z]=polar(j*tau/28,2.53);k.solid(x,z,.23,.22,.75);}
 for(const [x,z] of [[-2.45,-1.38],[2.46,-1.35],[-2.16,1.87],[2.14,1.90]]){
  k.box(x,.18,z,.69,.30,.69,carved);urn(k,sc,x,z,.33,.92);
 }
 hedge(k,-3.28,-.21,.76,3.60);hedge(k,.06,-3.08,4.15,.72);sc.finish();
 const {T,root,materials}=c,n=40,drops=new T.InstancedMesh(materials.unit,new T.MeshBasicMaterial({color:'#d0d6bd',transparent:true,opacity:.43,depthWrite:false}),n);
 drops.frustumCulled=false;root.add(drops);const v=new T.Object3D();
 return {update(time,dt,near){
  drops.visible=near<65;if(!drops.visible)return;
  for(let j=0;j<n;j++){const lower=j>=16,t=(time*.79+j*.38197)%1,a=j*2.4,r=(lower?1.30:.65)+t*.084;
   v.position.set(Math.sin(a)*r,(lower?1.62:2.48)-(lower?1.34:.84)*t*t,Math.cos(a)*r);
   v.scale.set(.009,.038+.105*t,.01);v.updateMatrix();drops.setMatrixAt(j,v.matrix);}
  drops.instanceMatrix.needsUpdate=true;
 }};
}

function bezier(a,b,c,d,t){
 const s=1-t;return a.map((v,i)=>s*s*s*v+3*s*s*t*b[i]+3*s*t*t*c[i]+t*t*t*d[i]);
}
function openChute(t){
 return t<.60?bezier([-1.52,1.52,.10],[-1.48,1.51,.92],[-3.20,1.15,.69],[-3.16,.77,1.60],t/.60)
  :bezier([-3.16,.77,1.60],[-3.11,.40,2.26],[-2.63,.19,2.49],[-2.25,.16,2.70],(t-.60)/.40);
}
function tunnel(t){return bezier([.67,1.60,-.56],[1.54,1.63,-.56],[2.64,.23,-.52],[4.19,.16,-.47],t);}
function profilePoint(path,t,angle,radius){
 const p=path(t),a=path(Math.max(0,t-.001)),b=path(Math.min(1,t+.001));
 const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],h=Math.hypot(dx,dz),len=Math.hypot(h,dy);
 const side=[dz/h,0,-dx/h],up=[-dx*dy/(h*len),h/len,-dz*dy/(h*len)];
 return p.map((v,i)=>v+radius*(side[i]*Math.sin(angle)+up[i]*(1-Math.cos(angle))));
}
function playRoof(k,sc){
 const y=3.17,z=-.60,w=1.10,green='#51b666',edge='#7fcf75';
 // A toy-house gable with rounded, upswept eaves, moulded tiles and cream round windows.
 const roofY=x=>y+.58*(1-Math.abs(x)/w)+.105*(Math.abs(x)/w)**5;
 sc.sheet(1,22,(u,v)=>{const x=(u*2-1)*w;return [x,roofY(x),z+(v-.5)*1.86];},green);
 for(const side of [-1,1]){
  const face=z+side*.94;
  sc.sheet(1,22,(u,v)=>{const x=(u*2-1)*w;return [x,y-.055+v*(roofY(x)-y+.055),face];},edge);
  for(let i=0;i<12;i++){const x=(i/12*2-1)*w,X=((i+1)/12*2-1)*w;k.rod(x,roofY(x)+.023,face,X,roofY(X)+.023,face,.081,edge);}
  k.cyl(0,y+.20,face+side*.017,.275,.043,.275,'#ead07d',0,Math.PI/2);
  k.cyl(0,y+.20,face+side*.044,.203,.027,.203,'#72815e',0,Math.PI/2);
  k.box(0,y+.20,face+side*.063,.020,.218,.016,'#eed28a');k.box(0,y+.20,face+side*.064,.212,.020,.017,'#eed28a');
 }
 for(let i=-3;i<=3;i++){
  const Z=z+i*.24;
  for(const s of [-1,1])for(let j=0;j<4;j++){const x=s*(.05+j*.25),X=s*(.30+j*.25);k.rod(x,roofY(x)+.015,Z,X,roofY(X)+.015,Z,.037,edge);}
 }
}
function playSet(k,sc){
 const red='#dc6036',orange='#f18a36',yellow='#e8b64c',brown='#523e37',deck='#9b7551';
 for(const x of [-1.54,0]){
  k.box(x,1.53,-.60,1.55,.13,1.42,deck);k.solid(x,-.60,.74,.70,1.62);
  for(const s of [-1,1])for(const z of [-1.23,.05]){
   const X=x+s*.69,h=x===0?3.23:2.29;k.cyl(X,h/2,z,.086,h,.086,brown);k.ball(X,h+.035,z,.13,.12,.13,'#bd9a70');
  }
 }
 k.box(-.77,1.56,-.60,.48,.12,1.33,deck);
 k.box(-1.55,2.02,-1.29,1.37,.80,.10,orange);k.box(-1.55,2.43,-1.29,1.50,.095,.14,red);
 for(let i=-2;i<=2;i++)k.box(-1.55+i*.22,2.00,-1.222,.065,.57,.043,'#e7722c');
 k.box(-2.28,2.01,-.58,.09,.76,1.26,orange);
 for(const x of [-.71,.70])k.rod(x,.29,-3.07,x,1.99,-1.28,.07,brown);
 for(let i=0;i<7;i++){const f=(i+.5)/7;k.box(0,.16+1.34*f,-3.06+1.82*f,1.27,.085,.29,i%2?yellow:orange);}
 k.solid(0,-2.23,.63,.78,1.51);
 playRoof(k,sc);
 // Climbing net on the front of the central tower.
 for(let i=0;i<6;i++){const x=-.60+i*.24;k.rod(x,.15,.16,x,1.54,.16,.027,brown);}
 for(let i=0;i<6;i++){const y=.18+i*.24;k.rod(-.65,y,.16,.65,y,.16,.030,brown);}
 k.box(0,2.03,.065,1.24,.76,.073,'#e7b983');
 k.cyl(0,2.07,.121,.49,.059,.49,yellow,0,Math.PI/2);k.cyl(0,2.07,.158,.35,.042,.35,'#c99548',0,Math.PI/2);
 sc.sheet(37,12,(u,v)=>profilePoint(openChute,v,(u*2-1)*1.41,.46),red);
 for(const s of [-1,1])for(let i=0;i<30;i++)k.rod(...profilePoint(openChute,i/30,s*1.41,.46),...profilePoint(openChute,(i+1)/30,s*1.41,.46),.067,'#ef7a40');
 // Opaque green collar, clear inspection tube, amber sleeve and flared red exit.
 for(const [start,end,color,transparent] of [[0,.22,'#6db957',false],[.22,.53,'#c5ddd4',true],[.53,.72,yellow,false]]){
  sc.sheet(10,32,(u,v)=>profilePoint(tunnel,start+(end-start)*v,u*tau,.46),color,transparent);
 }
 for(const t of [.02,.22,.53,.72])sc.sheet(2,32,(u,v)=>profilePoint(tunnel,t+.013*(v-.5),u*tau,.478),'#d4bd83');
 sc.sheet(14,30,(u,v)=>{
  const open=Math.PI-(Math.PI-1.35)*Math.min(1,v*2);
  return profilePoint(tunnel,.72+.28*v,(u*2-1)*open,.46+v*.045);
 },'#df5933');
 k.solid(1.54,-.55,.83,.47,2.07);k.solid(3.30,-.51,.88,.48,1.09);
 for(let i=0;i<12;i++){const p=openChute((i+.5)/12);k.solid(p[0],p[2],.44,.31,p[1]+.36);}
 // Green leaf caps on slim dark poles match the shape of the accessories visible above the decks.
 for(const [x,z,h] of [[-2.23,-1.25,2.87],[.72,-1.26,3.27]]){
  k.cyl(x,h/2,z,.075,h,.075,brown);
  for(let j=0;j<5;j++){const a=j*tau/5;k.ball(x+.16*Math.sin(a),h-.04,z+.16*Math.cos(a),.16,.11,.40,'#67ba61',a,.32);}
 }
}
function playground(k,c){
 const sc=surfaces(c),{T,root,materials,seated,floor}=c;
 k.box(.16,.041,.03,12.65,.078,8.65,'#a6a391');
 k.box(.27,.087,.02,11.82,.020,7.91,'#b39184');k.box(-3.62,.102,-1.94,3.93,.014,3.62,'#a7a49a');
 k.box(-1.67,.105,1.36,6.10,.019,3.10,'#b47f77');k.box(2.54,.105,-.75,4.84,.017,2.33,'#bdab80');
 plantedIsland(k,sc,2.70,-5.13,2.38,1.16);playSet(k,sc);sc.finish();
 k.bench(-4.95,-2.78,1.72);
 hedge(k,3.66,3.64,3.82,.86);hedge(k,-3.55,-4.03,3.65,.75);
 // Secondary play equipment stays at the edge, outside the slide exit and the child's route.
 const sx=4.24,sz=-2.90;
 const pivot=new T.Group();pivot.position.set(sx,floor(sx,sz)+.53,sz);root.add(pivot);
 const kit=landmarkKit(T,materials,pivot,()=>0);kit.box(0,0,0,1.89,.085,.18,'#dfa239');
 for(const s of [-1,1]){kit.box(s*.74,.07,0,.35,.08,.41,'#639a82');kit.rod(s*.52,.09,0,s*.52,.31,0,.046,iron);kit.box(s*.52,.32,0,.045,.045,.28,'#bd653d');}
 kit.finish();k.box(sx,.34,sz,.25,.50,.25,'#69766b');k.solid(sx,sz,1.01,.27,.83);
 k.cyl(2.40,.34,-3.12,.14,.46,.14,iron);k.ball(2.40,.56,-3.12,.44,.32,.67,'#d9ae57');k.ball(2.40,.78,-3.36,.27,.33,.25,'#cc8659');
 const child=seated(2,true);child.group.name='弯滑道上的孩子';child.group.scale.setScalar(.64);root.add(child.group);
 const route=[[-2.25,2.70],[-2.04,3.12],[-3.95,3.12],[-3.95,-3.49],[0,-3.49],[0,-3.14]];
 const lengths=route.slice(1).map(([x,z],i)=>Math.hypot(x-route[i][0],z-route[i][1])),total=lengths.reduce((a,b)=>a+b);
 return {update(time,dt,near){
  child.group.visible=near<52;if(!child.group.visible)return;
  pivot.rotation.z=.068*Math.sin(time*1.42);
  const t=time%18;let x=0,z=-3.14,y=.10,a=0,sitting=false;
  if(t<2.8){const f=t/2.8;z=-3.14+1.96*f;y=.10+1.43*f;}
  else if(t<5.1){const f=(t-2.8)/2.3;x=-1.52*Math.min(1,f*1.7);z=-1.18+1.28*f;y=1.53;a=f<.62?-.98:0;}
  else if(t<7.7){const f=(t-5.1)/2.6,p=openChute(f),q=openChute(Math.min(1,f+.007));[x,y,z]=p;
   a=Math.atan2(q[0]-x,q[2]-z);sitting=true;y-=.39*Math.min(1,f*12,(1-f)*13);}
  else{let d=(t-7.7)/10.3*total,i=0;while(i<lengths.length-1&&d>lengths[i])d-=lengths[i++];const f=d/lengths[i],[u,v]=route[i],[U,V]=route[i+1];
   x=u+(U-u)*f;z=v+(V-v)*f;a=Math.atan2(U-u,V-v);}
  child.group.position.set(x,floor(x,z)+y,z);child.group.rotation.y=a;child.pose({time,walk:sitting?0:.67,stride:time*2.2});
  if(sitting)for(const side of ['L','R']){child.rig['thigh'+side].rotation.x=-1.13;child.rig['shin'+side].rotation.x=.29;}
 }};
}

export const garden=[
 {key:'runyuanFountain',name:'华地润园 · 叠碗石喷泉',x:603,z:-170,yaw:0,spawn:[609,-166.6,-2.09],build:fountain},
 {key:'runyuanPavilion',name:'华地润园 · 中庭小广场与穹顶圆亭',x:pavilionX,z:pavilionZ,yaw:0,spawn:[606,-134.1,Math.PI],build:pavilion},
 {key:'runyuanPlay',name:'华地润园 · 儿童组合滑梯',x:616,z:-138.5,yaw:-.17,spawn:[619,-128.9,-2.84],build:playground}
];
