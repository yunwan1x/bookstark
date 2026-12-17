import {pathLine,pathStrip} from '../parks/feicui-lake.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {landmarkKit,printMarquee} from '../landmark-kit.js';
import {arrivingPeople,transitBoard} from '../../transit/transit-frontage.js';
import {openWater} from '../../environment/water-surface.js';

// OpenStreetMap ways. Each bridge includes its two separately mapped approaches.
const bridgeWays=[
  ['290169188','290170308','290170310','南桥'],
  ['290169187','290170307','290170306','北桥'],
];
export const theatreBridgeWays=new Set(bridgeWays.flatMap(ways=>ways.slice(0,3)));
const wood='#806955',steel='#6b7475',curb='#a6a49d',ink='#353d40';
const stairEnd=5.65,rampEnd=17.25,stairRun=.49,steps=6,stepRise=.125,base=.102;
const landing=base+steps*stepRise;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=value=>Math.max(0,Math.min(1,value));

export function theatreEntrance(footprint){
  const segment=18,t=.41,width=6.32;
  const [[a,b],[c,d]]=footprint.slice(segment,segment+2);
  const x=a+(c-a)*t,z=b+(d-b)*t,yaw=Math.atan2(b-d,c-a),sn=Math.sin(yaw),cs=Math.cos(yaw);
  const delta=width/2/Math.hypot(c-a,d-b);
  return {yaw,width,landing,opening:{segment,start:t-delta,end:t+delta},
    at:(u,v)=>[x+cs*u+sn*v,z-sn*u+cs*v],
    local:(X,Z)=>[(X-x)*cs-(Z-z)*sn,(X-x)*sn+(Z-z)*cs],
  };
}

function drawEntrance(ctx,root,k,ground,entry,lights,emitters){
  const {T,materials}=ctx,{at,yaw}=entry;
  const stone=interiorFinish(T,'outdoorPavers'),metal=interiorFinish(T,'ribbedMetal');
  const place=(method,u,y,v,...shape)=>{const [x,z]=at(u,v);method(x,y,z,...shape,yaw);};
  const box=(...item)=>place(k.box,...item);
  const paved=(...item)=>place((...args)=>k.finishBox(stone,...args),...item);
  const led=(...item)=>place((...args)=>k.finishBox(lights,...args),...item);
  function rail(u,v,other,level){
    const [x,z]=at(u,v),[X,Z]=at(u,other),height=level(v),end=level(other);
    for(const h of [.38,.71,1.03])k.rod(x,height+h,z,X,end+h,Z,h>1?.063:.032,steel);
    k.cyl(x,height+.53,z,.079,1.06,.079,steel);
    const [mx,mz]=at(u,(v+other)/2);k.solid(mx,mz,.067,(other-v)/2+.02,1.12,(height+end)/2,yaw);
  }
  const high=v=>base+(landing-base)*clamp((rampEnd-v)/(rampEnd-stairEnd));
  const low=v=>base+stepRise*Math.ceil(steps*clamp(1-(v-stairEnd)/(stairRun*steps)));
  paved(0,landing/2,stairEnd/2-.04,20,landing,stairEnd+.08,curb);
  for(let n=0;n<steps;n++){
    const edge=stairEnd+(n+1)*stairRun,y=landing-n*stepRise;
    paved(0,y/2,edge-stairRun/2,11.4,y,stairRun+.008,n%2?'#b7b2a6':'#aaa69c');
    led(0,y-.036,edge+.004,11.13,.023,.025,'#b99870');
  }
  const ramp=pathLine([at(7.73,stairEnd),at(7.73,rampEnd)]);
  const slab=new T.MeshStandardMaterial({color:0xb1ada0,roughness:.91,side:T.DoubleSide});
  // Use the same finish as the stone plaza while keeping a gently sloping ramp.
  pathStrip(T,root,'大剧院 · 入口缓坡',ramp,2.04,(x,z,d)=>ground(x,z)+high(stairEnd+d),stone);
  for(const u of [5.74,9.74]){
    for(let v=stairEnd;v<rampEnd-.1;v+=1.44)rail(u,v,Math.min(rampEnd,v+1.44),high);
    pathStrip(T,root,'大剧院 · 坡道边石',pathLine([at(u,stairEnd),at(u,rampEnd)]),.09,
      (x,z,d)=>ground(x,z)+high(stairEnd+d)+.054,slab);
  }
  for(const u of [-5.66,5.55])for(let n=0;n<steps;n++){
    const from=stairEnd+n*stairRun;
    rail(u,from,from+stairRun,v=>low(v+.003));
  }
  for(const u of [-9.74,9.74])for(let v=.47;v<stairEnd-.05;v+=1.28)
    rail(u,v,Math.min(stairEnd,v+1.28),()=>landing);
  for(const u of [-7.68,7.66]){
    const [x,z]=at(u,3.92);
    k.finishBox(stone,x,landing+.198,z,3.3,.396,1.45,'#7b7d76',yaw);
    k.box(x,landing+.397,z,3.15,.035,1.30,'#5e5c4a',yaw);
    k.solid(x,z,1.66,.73,1.02,landing,yaw);
    for(let j=0;j<8;j++){
      const [px,pz]=at(u-1.33+j*.379,3.83+.24*Math.sin(j*3.02));
      k.leaves(px,landing+.64,pz,.51+j%2*.20,.57+j%3*.105,j*2.4);
      if(j%2)k.ball(px-.12,landing+.87,pz,.081,.091,.078,'#ddbfac');
    }
  }
  const doorH=3.19;
  const plaster=new T.MeshStandardMaterial({color:0xd5c2a0,roughness:.66,
    emissive:0xffcf91,emissiveIntensity:0});
  const inside=(...item)=>place((...args)=>k.finishBox(plaster,...args),...item);
  inside(0,landing+doorH*.54,-1.52,6.45,doorH+.56,.20,'#decbb0');
  inside(0,landing+.018,-.83,6.40,.036,1.55,'#b9b2a0');
  for(let j=0;j<17;j++)box((j-8)*.359,landing+1.42,-1.390,.075,2.67,.057,'#a88865');
  box(0,landing+3.02,-.71,6.38,.065,1.37,'#b7a791');
  led(0,landing+2.975,-.70,5.99,.023,.052,'#e3cca4');
  box(0,landing+.025,.09,6.42,.050,.64,'#53605f');
  const glass=new T.MeshStandardMaterial({color:0x749b9e,roughness:.26,metalness:.23,
    transparent:true,opacity:.33,depthWrite:false,envMapIntensity:.83});
  for(const u of [-2.37,-.79,.79,2.37]){
    const [x,z]=at(u,.05);
    k.finishBox(glass,x,landing+doorH*.491,z,1.50,doorH*.982,.038,'#a1b7b5',yaw);
    place((...args)=>k.finishBox(metal,...args),u-.755,landing+doorH*.50,.085,.064,doorH,.11,steel);
    box(u,landing+1.62,.096,1.46,.048,.055,'#d2c4a5');
  }
  for(const u of [-.16,.16])box(u,landing+1.23,.16,.048,.69,.087,'#c1c7c1');
  box(3.16,landing+doorH*.50,.07,.082,doorH,.15,steel);
  box(0,landing+doorH,.095,6.45,.15,.24,steel);
  box(0,landing+3.61,.22,7.86,.68,.23,ink);
  const [fx,fz]=at(0,.342),signWidth=7.67,signHeight=.59;
  k.face(fx,landing+3.62,fz,signWidth,signHeight,printMarquee({tag:'合肥大剧院',title:'观众入口',
    sub:'前厅 · 售票',color:'#425653'},signWidth/signHeight),yaw,true,512);
  for(const u of [-4.65,4.65]){
    box(u,landing+1.82,.87,.29,3.64,.40,'#596466');
    led(u,landing+3.49,.92,.24,.08,.28,'#e4dbb7');
    const [x,z]=at(u,1.05);
    emitters.push({x,z,y:ground(x,z)+landing+3.49,kind:'path',halo:false});
  }

  // Public silhouette only: lip and recessed joint of the upper terrace.
  // Fit to the existing 11.4 m flight; no second-floor access or new walk plane.
  const trim=(u,y,v,...shape)=>{
    const [x,z]=at(u,v);k.finishBox(metal,x,landing+y,z,...shape,yaw);
  };
  trim(0,4.12,.73,11.4,.23,1.52,'#9ea7ab');
  trim(0,4.255,.74,11.35,.06,1.46,'#49525b');
  trim(0,4.31,.76,11.44,.064,1.57,'#e0e4e4');
  for(const side of [-1,1]){
    trim(side*4.65,3.82,.87,.23,.396,.32,steel);
    trim(side*5.55,5.26,.69,.057,.06,1.41,'#b7c2c8');
  }
  for(let i=-5;i<=5;i++)trim(i*1.11,4.80,1.407,.052,.962,.052,steel);
  for(const y of [4.55,4.79,5.03])trim(0,y,1.442,11.13,.032,.035,'#a3afb6');
  trim(0,5.26,1.41,11.18,.067,.074,'#c5cece');

  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=100;
  const g=canvas.getContext('2d');g.textAlign='center';g.textBaseline='middle';
  g.font='900 80px "Noto Sans CJK SC",sans-serif';
  const chars=Array.from('合肥大剧院');
  for(const [i,char] of chars.entries()){
    g.strokeStyle='#a29c83';g.lineWidth=2.6;g.strokeText(char,64+i*96,50);
    g.fillStyle='#f8e8bd';g.fillText(char,64+i*96,50);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const letters=new T.MeshStandardMaterial({map,alphaTest:.5,roughness:.46,emissiveMap:map,emissive:0xffd8ab,emissiveIntensity:.08});
  const signSide=-6.4,signFront=rampEnd+.58;
  for(const [offset,material] of [[-.036,new T.MeshStandardMaterial({map,alphaTest:.5,color:0x6d6658})],[.036,letters]]){
    const object=new T.Mesh(materials.panel,material),[x,z]=at(signSide,signFront+offset);
    object.position.set(x,ground(x,z)+1.58,z);object.scale.set(7.07,1.38,1);object.rotation.y=yaw;
    object.name='大剧院 · 东南口发光字';root.add(object);
  }
  paved(signSide,.37,signFront,7.40,.56,.80,'#79786e');
  const [sx,sz]=at(signSide,signFront);k.solid(sx,sz,3.72,.39,2.16,0,yaw);
  function level(x,z){
    const [u,v]=entry.local(x,z);
    if(u>=-10&&u<=10&&v>=-.06&&v<=stairEnd)return landing;
    if(Math.abs(u)<=5.70&&v>stairEnd&&v<=stairEnd+steps*stairRun)return low(v);
    return u>=5.69&&u<=9.78&&v>stairEnd&&v<=rampEnd?high(v):null;
  }
  return {level,letters,plaster};
}

function woodBridge(T,root,kit,ground,walks,[westId,spanId,eastId,label],stone,wooden,lights,emitters,mapFill){
  const west=walks.get(westId)[0],span=walks.get(spanId),street=pathLine(walks.get(eastId));
  // OSM connects the footway to Huayang Road's centreline. Land on the west sidewalk.
  const east=street.at(street.length-6.2).slice(0,2);
  const points=[west,...span,east],path=pathLine(points);
  const start=distance(west,span[0])-3.65,end=path.length-distance(span.at(-1),east)+3.35;
  const height=d=>base+1.34*Math.sin(Math.PI*clamp((d-start)/(end-start)))**1.65;
  const half=1.38;
  const deck=(x,z,d)=>ground(x,z)+height(d);
  pathStrip(T,root,'剧院 '+label+' · 花岗岩引道',path,half+.06,deck,stone);
  pathStrip(T,root,'剧院 '+label+' · 防滑木板',path,half, (x,z,d)=>deck(x,z,d)+.013,wooden,[start,end]);
  const at=(d,u)=>{const [x,z,yaw]=path.at(d);return [x+Math.cos(yaw)*u,z-Math.sin(yaw)*u,yaw];};
  for(let d=start+.15;d<end-.02;d+=.37){
    const [x,z,yaw]=at(d,0);
    kit.box(x,height(d)+.015,z,2*half,.016,.011,'#635647',yaw);
  }
  for(const side of [-1,1]){
    const offset=side*(half-.025);
    for(let d=start+.21;d<end-.25;d+=1.23){
      const next=Math.min(d+1.23,end-.17);
      const [x,z,yaw]=at(d,offset),[X,Z]=at(next,offset),h=height(d),H=height(next);
      for(const y of [.19,.46,.72,1.05])
        kit.rod(x,h+y,z,X,H+y,Z,y>1?.075:.029,y>1?wood:steel);
      kit.cyl(x,h+.554,z,.075,1.11,.075,steel);
      kit.box(x,h+.06,z,.18,.098,.18,'#626261',yaw);
      const [mx,mz,angle]=at((d+next)/2,offset);
      kit.finishBox(lights,mx,(h+H)/2+.950,mz,.032,.032,next-d-.008,'#c7aa86',angle,-Math.atan2(H-h,next-d));
      kit.solid(mx,mz,.097,(next-d)*.50+.01,1.08,(H+h)*.5,angle);
    }
  }
  for(let d=start+5.1;d<end-3.7;d+=7.4){
    const [x,z,yaw]=at(d,0),h=height(d);
    kit.box(x,h-.14,z,2.75,.245,.46,steel,yaw);
    for(const u of [-.91,.91]){const [X,Z]=at(d,u);kit.cyl(X,h*.46,Z,.19,h*.93,.19,'#757570');}
    const [X,Z]=at(d,d%2>1?-.98:.98);
    emitters.push({x:X,z:Z,y:ground(X,Z)+h+.955,kind:'stall',halo:false});
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1],scale=half/Math.hypot(dx,dz);
    const x=dz*scale,z=-dx*scale,r=[ [a[0]+x,a[1]+z],[b[0]+x,b[1]+z],[b[0]-x,b[1]-z],[a[0]-x,a[1]-z] ];
    mapFill('footway',[...r,r[0]],[]);
  }
  return {path,points,start,end,half,height,label};
}

export function theatrePlaza(ctx,parent,map,ground,solid,entry,{inside,ringMesh,shoreMaterial,mapFill}){
  const {T,materials}=ctx,root=new T.Group();root.name='合肥大剧院 · 步行与观演入口';parent.add(root);
  const kit=landmarkKit(T,materials,root,ground,solid),emitters=[];
  const lights=new T.MeshStandardMaterial({color:0xb59d7c,emissive:0xffbf75,emissiveIntensity:0,roughness:.65});
  const entrance=drawEntrance(ctx,root,kit,ground,entry,lights,emitters);
  const stone=shoreMaterial(T,'stone'),wooden=shoreMaterial(T,'wood');
  wooden.color.set('#c4b8aa');
  const walks=new Map(map.features.filter(row=>theatreBridgeWays.has(row[1])).map(row=>[row[1],row[5]]));
  const bridges=bridgeWays.map(ways=>woodBridge(T,root,kit,ground,walks,ways,stone,wooden,lights,emitters,mapFill));
  const pool=map.theatrePond;
  const pond=openWater(T,root,{outer:pool},ringMesh,{level:.273,name:'合肥大剧院 · 东侧景观水池',palette:'city'});
  mapFill('lake-water',pool,[]);
  const [south,north]=bridges;
  for(let i=1;i<pool.length;i++){
    const [x,z]=pool[i-1],[X,Z]=pool[i],length=Math.hypot(X-x,Z-z),angle=Math.atan2(X-x,Z-z);
    kit.finishBox(stone,(x+X)/2,.092,(z+Z)/2,.40,.208,length+.21,'#96998e',angle);
  }
  const walkEnd=south.points[0],northEnd=north.points[0],forecourt=entry.at(0,18.7),fromStation=[-265.2,-3979.6];
  const approach=[forecourt,[-266.3,-3996.1],[-247.6,-4014.1],[-213.9,-4028.2],[-186.2,-4048.4],[-175.9,-4070.1],walkEnd];
  const paths=[
    [approach,2.07],
    [[walkEnd,[-159.8,-4095.2],northEnd],1.61],
    [[south.points.at(-1),[-102.35,-4096.00],north.points.at(-1)],1.54],
    [[fromStation,[-266.7,-3984.7],[-269.4,-3989.6],[-266.3,-3996.1]],1.53],
  ];
  for(const [points,half] of paths){
    pathStrip(T,root,'合肥大剧院 · 花岗岩步道',pathLine(points),half,(x,z)=>ground(x,z)+.114,stone);
    if(points[0]!==fromStation)continue;
    // Fit the existing A-exit ramp toe to the first granite course. Keep the
    // old edge, UVs and normals intact, without a second coplanar surface.
    const g=root.children.at(-1).geometry,{position:p,uv}=g.attributes,n=p.count;
    const low=ground(...fromStation)+.02203,toe=-3978.6196;
    const apron=[...p.array.slice(0,6),-266.1,p.getY(0),toe,-263.82,low,toe,
      -259.58,low,toe,-259.58,p.getY(0),p.getZ(0)];
    g.setAttribute('position',new T.Float32BufferAttribute([...p.array,...apron],3));
    g.setAttribute('uv',new T.Float32BufferAttribute([...uv.array,-1,0,1,0,.745,-.237,-.685,-.459,-3.343,-.871,-3.604,-.404],2));
    g.setIndex([...g.index.array,n,n+1,n+2,n,n+2,n+3,n,n+3,n+4,n,n+4,n+5]);
    g.deleteAttribute('normal');g.computeVertexNormals();
  }
  // Face arrivals from the south footbridge, off both branches at its west landing.
  const forkYaw=1.31,boardX=walkEnd[0]-3.9*Math.sin(forkYaw),boardZ=walkEnd[1]-3.9*Math.cos(forkYaw);
  const boards=[
    [-269.65,-3986.3,.18,'合肥大剧院',[['↑','观众入口'],['↗','东侧木桥']]],
    [boardX,boardZ,forkYaw,'剧院东侧步道',[['↖','观众入口'],['↗','北侧木桥'],['↓','南侧木桥']],.11,true],
    [-101.8,-4078.0,Math.PI/2,'市民广场西侧',[['↑','木桥 · 合肥大剧院'],['←','天鹅湖步道']]],
  ];
  for(const [x,z,yaw,title,rows,postDepth,vectorArrows] of boards)transitBoard(kit,root,x,z,yaw,{title,rows,color:'#435953',width:1.63,height:1.12,level:1.60,postDepth,vectorArrows});
  for(const [x,z,yaw] of [[-248.3,-4020.1,.39],[-201.8,-4046.6,.51],[-170.2,-4099.9,0],[-107.2,-4096.6,Math.PI/2]]){
    kit.bench(x,z,2.36,yaw);
    kit.planter(x+1.87,z,.78,.78,Math.abs(x));
    kit.cyl(x-1.68,1.25,z,.095,2.49,.095,'#727873');
    kit.finishBox(lights,x-1.68,2.13,z,.152,.168,.156,'#dac5a7');
    emitters.push({x:x-1.68,z,y:ground(x-1.68,z)+2.13,kind:'stall',halo:false});
  }
  for(const [i,[x,z]] of [[-248,-4009.1],[-220,-4018.4],[-198.1,-4043.8],[-173,-4084.4],[-166,-4114],[-153,-4123.8],[-107.3,-4101.7]].entries())
    if(!inside(pool,x,z)&&!materials.treeCover.nearPlant(x,z,2.4)){
      kit.tree(x,z,6.35+(i%3)*1.02,i%3===0?'ginkgo':i%3===1?'camphor':'plane',224+i*3,.082,.94);
      kit.solid(x,z,.235,.235,2.55);
    }
  kit.finish();

  function bridgeLevel(x,z){
    if(x< -160||x> -92||z< -4120||z> -4076)return null;
    for(const span of bridges){
      const d=span.path.locate(x,z,span.half+.055);
      if(d!==null&&d>.03&&d<span.path.length-.03)return span.height(d);
    }
    return null;
  }
  function level(x,z){return entrance.level(x,z)??bridgeLevel(x,z);}
  function blocked(x,z,y,vehicle){
    const height=level(x,z);
    if(height!==null)return vehicle||Math.abs(y-height)>.22;
    return x> -178&&x< -111&&z> -4164&&z< -4032&&inside(pool,x,z);
  }
  const landingAt=entry.at(1.10,4.36),rampAt=entry.at(7.74,15.8);
  const animate=arrivingPeople(ctx,root,ground,[
    {name:'剧院 · 到场的观众',waitingName:'剧院 · 等同伴的观众',
      points:[fromStation,[-266.7,-3984.7],[-269.4,-3989.6],forecourt,entry.at(-1.2,8.8),entry.at(-1.2,3.5)],offset:7.3},
    // Round the planter on the landing, through the gap beside the last rail.
    {name:'剧院 · 走缓坡的访客',points:[entry.at(6.1,19),rampAt,entry.at(7.74,6.1),
      entry.at(7.66,5.77),entry.at(7.43,5.47),entry.at(7.1,5.28),entry.at(6.68,5.21),
      entry.at(6.1,5.18),entry.at(5.7,5.10),entry.at(5.5,4.97),entry.at(5.38,4.79),
      entry.at(5.33,4.54),entry.at(5.39,3.3),entry.at(5.9,1.5)],offset:9.2,pace:.93},
    {name:'剧院 · 木桥散步',points:south.points,offset:11.2,pace:1.05},
    {name:'剧院 · 从市民广场来的观众',points:[...south.points].reverse(),offset:15.4,pace:1.04},
    {name:'剧院 · 看夜景的访客',waitingName:'剧院 · 凭栏看水',points:[...north.points].reverse().slice(0,2).concat([north.path.at(north.path.length*.56).slice(0,2)]),offset:14.1},
  ].map(route=>({...route,height:(x,z)=>level(x,z)??.105})),5);
  const [sx,sz]=south.points.at(-1),[X,Z]=south.points.at(-2);
  return {bridges,approach,entry,fromStation,level,blocked,root,lighting:lights,emitters,
    entryPose:[...landingAt,yawToDoor(landingAt),landing],
    poses:{
      swanTheatreBridge:{label:'合肥大剧院 · 南侧木桥',pose:[sx,sz,Math.atan2(X-sx,Z-sz)],pitch:.028},
      swanTheatreForecourt:{label:'合肥大剧院 · 湖畔前场',pose:[...entry.at(-1.8,20.1),entry.yaw+Math.PI],pitch:.055},
    },
    update(x,z,t,dark,wet,overview){
      root.visible=overview||Math.hypot(x+207,z+4049)<310;
      if(!root.visible)return;
      const power=clamp((dark-.22)/.74);
      lights.emissiveIntensity=power*1.27;
      entrance.letters.emissiveIntensity=.06+power*1.02;
      entrance.plaster.emissiveIntensity=.04+power*.38;
      pond(t,dark,wet);animate({x,z,overview},t);
    },
  };
  function yawToDoor(point){
    const [x,z]=entry.at(0,0);
    return Math.atan2(x-point[0],z-point[1]);
  }
}
