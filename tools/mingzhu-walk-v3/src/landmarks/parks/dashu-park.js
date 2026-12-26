import {chooseTree} from '../../environment/trees.js';
import {insideRing} from './qingyuan-terrain.js';
import {dashuBounds,dashuPondAt,inDashuForest} from './dashu-terrain.js';
import {pathLine} from './feicui-lake.js';
import {ringMesh,shoreMaterial} from '../swan/swan-lake.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {openWater} from '../../environment/water-surface.js';
import {laneLoop} from '../swan/swan-mobility.js';
import {dashuFrontage} from './dashu-frontage.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';

const turn=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const midpoint=ring=>ring.slice(0,-1).reduce(([x,z],[a,b])=>[x+a/(ring.length-1),z+b/(ring.length-1)],[0,0]);
const random=n=>{const value=Math.sin(n*18.716+3.813)*43758.5453;return value-Math.floor(value);};

function trailMesh(T,root,path,half,ground,material,stairs,colour){
  const vertices=[],indices=[],uv=[],colors=[];
  const side=(s,sign)=>{
    const [x,z,yaw]=path.at(s);
    return [x+Math.cos(yaw)*half*sign,z-Math.sin(yaw)*half*sign];
  };
  function quad(a,b,c,d,shade){
    const index=vertices.length/3;
    vertices.push(...a,...b,...c,...d);indices.push(index,index+1,index+2,index+2,index+1,index+3);
    uv.push(0,0,1,0,0,1,1,1);
    for(let i=0;i<4;i++)colors.push(shade,shade,shade);
  }
  let previous;
  for(let i=1;i<path.breaks.length;i++){
    const start=path.breaks[i-1],end=path.breaks[i],steps=Math.ceil((end-start)/(stairs?.72:2.7));
    for(let j=0;j<steps;j++){
      const a=start+(end-start)*j/steps,b=start+(end-start)*(j+1)/steps;
      const A=side(a,-1),B=side(a,1),C=side(b,-1),D=side(b,1);
      const top=stairs?Math.max(ground(...path.at(a)),ground(...path.at(b)))+.105:0;
      const surface=p=>[p[0],stairs?top:ground(...p)+.086,p[1]];
      const aa=surface(A),bb=surface(B),cc=surface(C),dd=surface(D);
      const shade=colour+(random(i*147+j)-.5)*.12;
      quad(aa,bb,cc,dd,shade);
      if(stairs&&previous&&Math.abs(previous[0][1]-top)>.013)quad(previous[0],previous[1],aa,bb,shade*.74);
      previous=[cc,dd];
    }
  }
  const buffer=new T.BufferGeometry();
  buffer.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  buffer.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  buffer.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  buffer.setIndex(indices);buffer.computeVertexNormals();buffer.computeBoundingSphere();
  const mesh=new T.Mesh(buffer,material);mesh.receiveShadow=true;root.add(mesh);
  return mesh;
}

// The two canopy colour streams are immutable after construction. Preserve
// each mesh's own attribute/GPU buffer and share only exact CPU array prefixes.
function shareStaticCanopyColors(T,meshes,geometry,material){
  const rows=[],seenAttrs=new Set(),seenBuffers=new Set();
  for(const mesh of meshes){
    const attr=mesh.instanceColor;
    if(!mesh.isInstancedMesh||mesh.geometry!==geometry||mesh.material!==material)return;
    if(mesh.count===0&&attr===null)continue;
    if(!attr||attr.constructor!==T.InstancedBufferAttribute||!attr.isInstancedBufferAttribute||
       attr.meshPerAttribute!==1||attr.itemSize!==3||attr.count!==mesh.count||attr.count<=0||
       attr.normalized!==false||attr.name!==''||attr.usage!==35044||attr.gpuType!==1015||
       attr.version!==0||attr.updateRanges?.length!==0||
       attr.onUploadCallback!==T.InstancedBufferAttribute.prototype.onUploadCallback)return;
    const array=attr.array;
    if(!(array instanceof Float32Array)||array.constructor!==Float32Array||
       !(array.buffer instanceof ArrayBuffer)||array.buffer.constructor!==ArrayBuffer||
       array.buffer.resizable||array.byteOffset||array.byteLength!==array.buffer.byteLength||
       array.length!==attr.count*3||seenAttrs.has(attr)||seenBuffers.has(array.buffer))return;
    seenAttrs.add(attr);seenBuffers.add(array.buffer);
    rows.push({attr,array,bits:new Uint32Array(array.buffer)});
  }
  // Sort only this temporary comparison list, not owner tiles or scene order.
  rows.sort((a,b)=>b.bits.length-a.bits.length);
  const masters=[];
  for(const row of rows){
    const master=masters.find(peer=>{
      if(peer.bits.length<row.bits.length)return false;
      for(let i=0;i<row.bits.length;i++)if(row.bits[i]!==peer.bits[i])return false;
      return true;
    });
    if(master)row.attr.array=master.array.subarray(0,row.array.length);
    else masters.push(row);
  }
}

function greenCanopy(ctx,scene,map,ground,trailIndex,clearings){
  const {T,materials:m}=ctx;
  const tiles=[],pitch=200;
  const obj=new T.Object3D(),tone=new T.Color();
  const north=pathLine(map.trails['807157982:0'][3]);
  const [towerX,towerZ]=map.tower;
  const openings=map.overlooks.map((position,i)=>({position,yaw:i?-1.72:1.07,y:ground(...position)}));
  function inView(x,z,height){
    return openings.some(({position:[X,Z],yaw,y})=>{
      const dx=x-X,dz=z-Z,down=Math.sin(yaw)*dx+Math.cos(yaw)*dz;
      const side=Math.abs(Math.cos(yaw)*dx-Math.sin(yaw)*dz);
      return Math.hypot(dx,dz)<18||down>0&&down<125&&side<7+down*.38&&height+12>y-down*.055;
    });
  }
  for(let ix=-30;ix<=-16;ix++)for(let iz=-41;iz<=-29;iz++){
    const cx=(ix+.5)*pitch,cz=(iz+.5)*pitch;
    const understory=[],grass=[];
    for(let row=0;row<18;row++)for(let col=0;col<18;col++){
      const seed=(iz+40)*951731+(ix+30)*72341+row*181+col*29;
      const x=(ix+(col+.13+.74*random(seed))/18)*pitch;
      const z=(iz+(row+.13+.74*random(seed+1))/18)*pitch;
      const forest=inDashuForest(x,z),grove=insideRing(map.eastPark,x,z);
      const street=insideRing(map.northStreet,x,z)&&north.locate(x,z,30)!==null;
      if((!forest&&!grove&&!street)||grove&&random(seed+5)<.36||
          Math.hypot(x-towerX,z-towerZ)<26||insideRing(map.broadcast,x,z)||insideRing(map.zoo?.ring??[],x,z)||
          dashuPondAt(x,z)||trailIndex(x,z,street?5.9:2.65)||clearings.some(p=>distance([x,z],p)<6.5))continue;
      if(street&&north.locate(x,z,12)!==null){
        const s=north.locate(x,z,12),[a,b,yaw]=north.at(s);
        if(s<82&&(x-a)*Math.cos(yaw)-(z-b)*Math.sin(yaw)>0)continue;
      }
      const base=ground(x,z);
      if(inView(x,z,base))continue;
      const angle=random(seed+8)*Math.PI*2,age=random(seed+3);
      const kind=chooseTree(forest?'forest':street?'street':'park',random(seed+9));
      const height=forest&&age>.80?12.1+(age-.80)*29:4.3+age*10.0;
      m.treeCover.add(x,base-.18,z,height,kind,seed,.88+.25*random(seed+6),street?'street':'soil');
      if(seed%3===0){
        const dx=(random(seed+11)-.5)*5,dz=(random(seed+12)-.5)*5;
        const X=x+dx,Z=z+dz;
        if(!trailIndex(X,Z,2.2)){
          const y=ground(X,Z),h=.76+random(seed+13)*.8;
          for(let i=0;i<3;i++)understory.push([X+.21*i,y+h*.46,Z-.18*i,h*1.55,h,1,angle+i*Math.PI/3,i%2?'#7b9963':'#8e9b70']);
        }
      }
      if(seed%2===0)for(let i=0;i<5;i++){
        const X=x+(random(seed+22+i*7)-.5)*7,Z=z+(random(seed+24+i*7)-.5)*7;
        if(trailIndex(X,Z,.47))continue;
        const h=.23+.47*random(seed+i*9);
        grass.push([X,ground(X,Z)+h*.46,Z,h*1.44,h,1,angle+i*.68,i%3?'#9aa677':'#8f9b5c']);
      }
    }
    if(!understory.length&&!grass.length)continue;
    function batch(parts,geometry,material,name){
      const mesh=new T.InstancedMesh(geometry,material,parts.length);mesh.name=name;
      for(const [i,[x,y,z,sx,sy,sz,yaw,tint]] of parts.entries()){
        obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);obj.rotation.set(0,yaw,0);obj.updateMatrix();
        mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,tone.set(tint));
      }
      mesh.computeBoundingSphere();mesh.receiveShadow=true;
      mesh.userData.dashuVisibility=true;scene.add(mesh);
      return mesh;
    }
    tiles.push({cx,cz,
      scrub:batch(understory,m.panel,m.plant,'大蜀山 · 林下灌木'),
      grass:batch(grass,m.panel,m.grass,'大蜀山 · 地被')});
  }
  shareStaticCanopyColors(T,tiles.map(tile=>tile.scrub),m.panel,m.plant);
  shareStaticCanopyColors(T,tiles.map(tile=>tile.grass),m.panel,m.grass);
  return function update(x,z,overview,smooth){
    for(const tile of tiles){
      const d=(x-tile.cx)**2+(z-tile.cz)**2;
      tile.scrub.visible=!overview&&d<(smooth?286:390)**2;
      tile.grass.visible=!overview&&d<(smooth?232:315)**2;
    }
  };
}

function trailProximity(trails){
  const cells=new Map(),key=(x,z)=>Math.floor(x/42)+','+Math.floor(z/42);
  for(const [,,width,path] of Object.values(trails))for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[X,Z]=path[i],dx=X-x,dz=Z-z,inv=1/(dx*dx+dz*dz||1);
    const pad=width/2+6;
    for(let a=Math.floor((Math.min(x,X)-pad)/42);a<=Math.floor((Math.max(x,X)+pad)/42);a++){
      for(let b=Math.floor((Math.min(z,Z)-pad)/42);b<=Math.floor((Math.max(z,Z)+pad)/42);b++){
        const id=a+','+b,bucket=cells.get(id)??[];
        bucket.push([x,z,dx,dz,inv,width/2]);cells.set(id,bucket);
      }
    }
  }
  return (x,z,pad)=>cells.get(key(x,z))?.some(([a,b,dx,dz,inv,width])=>{
    const f=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)*inv));
    return (x-a-dx*f)**2+(z-b-dz*f)**2<(width+pad)**2;
  });
}

function northMarket(k,ctx,lane,ground,scene,people){
  const boards=interiorFinish(ctx.T,'wood'),masonry=interiorFinish(ctx.T,'brick'),
    canvas=interiorFinish(ctx.T,'fabric'),stone=interiorFinish(ctx.T,'concrete');
  const signs=[
    ['半边街','登山补给','饮用水  ·  雨衣','#304b3c'],
    ['蜀山小食','合肥早点','锅贴  ·  糯米鸡','#694634'],
    ['山脚杂货','山野杂货','登山杖  ·  茶水','#33584d'],
    ['蜀山手作','木作与纸艺','印章  ·  明信片','#684e3b'],
    ['森林咖啡','山门咖啡','手冲  ·  冰美式','#395254'],
    ['半边街','桂花糕铺','桂花糕  ·  米酒','#743f36'],
  ];
  for(const [i,[tag,title,sub,color]] of signs.entries()){
    const along=17+i*9.25,[x,z,yaw]=lane.at(along),face=yaw-Math.PI/2;
    const u=Math.cos(yaw),v=-Math.sin(yaw);
    const px=x+u*6.75,pz=z+v*6.75,y=ground(px,pz);
    const shop=new ctx.T.Group();shop.name='半边街 · '+title;
    shop.position.set(px,y,pz);shop.rotation.y=face;scene.add(shop);
    const h=landmarkKit(ctx.T,ctx.materials,shop,()=>0);
    const wall=['#c8b99d','#ba9c7c','#c9bbb0'][i%3],wood=i%2?'#69534a':'#624739';
    h.finishBox(stone,0,.09,-1.15,8.8,.36,5.2,'#b4ab97');
    h.finishBox(masonry,0,1.88,-3.67,8.85,3.55,.25,wall);
    for(const side of [-1,1]){
      h.finishBox(masonry,side*4.24,1.8,-1.37,.34,3.45,4.43,wall);
      h.finishBox(boards,side*4.15,1.73,1.07,.29,3.25,.37,wood);
    }
    h.box(0,3.35,-1.30,9.15,.32,5.2,'#5a4a3b');
    h.box(0,3.71,-.04,9.11,.17,2.75,'#4b5050',0,.24);
    h.box(0,3.71,-2.69,9.11,.17,2.75,'#586063',0,-.24);
    for(let j=0;j<22;j++){
      const x=-4.4+j*.41;
      h.cyl(x,3.47,1.28,.18,.21,.18,j%3?'#586260':'#697370',0,Math.PI/2);
      h.box(x,3.70,-.05,.066,.12,2.82,'#5e6864',0,.24);
    }
    for(const x of [-4.02,-3.70,-3.38,3.38,3.70,4.02]){
      h.box(x,1.30,1.095,.092,2.52,.27,i%2?'#96775e':'#78664e');
    }
    h.box(0,.44,-3.51,7.8,.34,.14,'#80735e');
    h.finishBox(boards,0,2.9,1.09,8.27,.52,.25,wood);
    h.face(0,2.91,1.245,4.16,.80,printBoard({tag,title,sub,color}),0,false,512);
    h.finishBox(canvas,0,2.30,1.94,8.45,.08,1.43,i%3===0?'#a3705e':'#667b66',0,.115);
    for(let j=-5;j<=5;j++)h.box(j*.69,2.358,2.58,.13,.11,.28,'#c3ad87');
    h.finishBox(boards,.5,.67,-1.89,5.72,1.11,.84,'#8d7759');h.finishBox(boards,.5,1.25,-1.87,5.84,.12,.99,'#c7a17b');
    for(let j=0;j<9;j++){
      const tint=['#b7a177','#ac664b','#d2b379','#718875','#b0895d'][j%5];
      const x=-1.84+j*.56,height=.25+(j%3)*.11;
      h.box(x,1.26+height*.5,-1.79,.24,height,.22,tint);
      h.box(x,1.28+height*.52,-1.673,.14,.13,.012,'#e1ccab');
      if(j%3===0)h.cyl(x,1.32+height,-1.79,.17,.071,.17,'#897956');
    }
    for(const [j,py] of [.71,1.33,1.96].entries()){
      h.box(-2.37,py,-3.36,3.67,.077,.52,wood);
      for(let n=0;n<6;n++)h.cyl(-3.81+n*.55,py+.17,-3.30,.22,.28,.22,['#c3ad8a','#838d7d','#a7a38b'][j]);
    }
    h.box(-2.84,.52,.55,.84,.86,.49,'#635a47');
    h.box(-2.84,1.00,.55,.88,.11,.54,'#947d61');
    h.face(-2.84,.56,.808,.70,.39,printBoard({tag:'今日',title:i===0?'补给':i===2?'茶水':'营业',sub:'欢迎光临',color:'#473e33'}),0,false,256);
    for(const x of [-2.3,2.3])h.box(x,.14,1.86,.99,.12,.79,i%2?'#afa38e':'#92978b');

    for(const a of [-3.6,3.6])h.cyl(a,2.52,1.21,.28,.48,.28,i%2?'#b79e74':'#c38556');
    h.finish();
    const F=actor(ctx,shop,(3+i)%4),guest=i%2===0?actor(ctx,shop,(i+1)%4):null;
    walk(F,0,.57,.28,-2.49,0);
    people.push({group:shop,update(p,t){
      const near=distance([p.x,p.z],[px,pz])<64;
      F.group.visible=near;
      if(near)walk(F,t,.44+.36*Math.sin(t*.31+i),.27,-2.56,0,.20);
      if(!guest)return;
      guest.group.visible=near;
      if(near){
        const phase=(t+i*4.3)%27;
        const inbound=Math.min(1,phase/5),outbound=Math.max(0,Math.min(1,(phase-16)/5));
        const travel=inbound-outbound,depth=3.75-travel*4.55;
        const worldX=px-u*depth,worldZ=pz-v*depth;
        const floor=Math.max(ground(worldX,worldZ)-y,depth<1.32?.27:0);
        walk(guest,t,-.87,floor,depth,phase<13?Math.PI:0,phase<5||phase>16&&phase<21?.7:0);
      }
    }});
    k.solid(px+u*3.67,pz+v*3.67,4.45,.14,3.6,0,face);
    k.bench(x-u*4.15,z-v*4.15,1.8,face+Math.PI);
    const [rx,rz,A]=lane.at(along+3.6);
    const rightX=rx-Math.cos(A)*5.1,rightZ=rz+Math.sin(A)*5.1;
    k.planter(rightX,rightZ,1.44,.89,i+29);
    if(i%2===0){
      k.box(rightX+.06,1.56,rightZ,.085,2.64,.091,'#515950');
      k.box(rightX+.06,2.91,rightZ,.23,.26,.23,'#e4c39a');
    }
  }
}

function relayTower(T,root,k,x,z,y,height){
  const steel='#8a9289',red='#a45442';
  const corners=[[-1,-1],[-1,1],[1,1],[1,-1]];
  const taper=s=>6.0*(1-s)**1.22+.51;
  for(let i=0;i<12;i++){
    const a=i/12,b=(i+1)/12,A=taper(a),B=taper(b),lo=y+a*height,hi=y+b*height;
    const paint=i>=8&&i%2===0?red:steel;
    for(const [index,[u,v]] of corners.entries()){
      const [U,V]=corners[(index+1)%4];
      k.rod(x+u*A,lo,z+v*A,x+u*B,hi,z+v*B,.25,paint);
      k.rod(x+u*A,lo,z+v*A,x+U*B,hi,z+V*B,.14,paint);
      k.rod(x+u*B,hi,z+v*B,x+U*B,hi,z+V*B,.13,paint);
    }
    if(i===4||i===8||i===10)k.box(x,hi,z,B*2.26,.33,B*2.26,'#656e69');
  }
  k.box(x,y+.55,z,15,1.25,15,'#829085');
  for(const [dx,dz] of corners)k.box(x+dx*5.4,y+1.05,z+dz*5.4,2.8,1.8,2.8,'#9c9b8d');
  const beacon=new T.Mesh(new T.SphereGeometry(.37,10,7),new T.MeshBasicMaterial({color:0xff5337,toneMapped:false}));
  beacon.name='大蜀山发射塔 · 航空障碍灯';beacon.position.set(x,y+height+.44,z);root.add(beacon);
  return (t,dark)=>{beacon.visible=dark>.16&&t%2.4<.92;};
}

function cityOutlines(T,scene,features,ground,view){
  const positions=[],colors=[],indices=[];
  for(const [kind,id,name,type,height,ring] of features){
    if(kind!=='building'||height<32||ring.length<4)continue;
    const [x,z]=ring[0],away=distance(view,[x,z]);
    if(x<-3400||x>2000||z> -2600||z< -7900||away<1570||away>6700)continue;
    const floor=ground(x,z)-.26,y=floor+height;
    const tint=.44+.18*random(x+z);
    const vertices=ring.slice(0,-1),count=vertices.length,base=positions.length/3;
    for(const [x,z] of vertices){
      positions.push(x,floor,z,x,y,z);
      colors.push(tint*.65,tint*.71,tint*.72,tint*.82,tint*.84,tint*.80);
    }
    for(let i=0;i<count;i++){
      const a=base+i*2,b=base+(i+1)%count*2;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
    indices.push(...T.triangulate(vertices.flat()).map(i=>base+2*i+1));
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide}));
  mesh.name='大蜀山视野 · 合肥远处楼群';mesh.visible=false;scene.add(mesh);
  return mesh;
}

export function dashuPark(ctx,scene,map,ground,{mapFill,solid,toast,features,metro}){
  const {T,materials}=ctx,park=new T.Group();park.name='大蜀山国家森林公园';scene.add(park);
  const trailIndex=trailProximity(map.trails);
  const skyline=cityOutlines(T,scene,features,ground,map.overlooks[0]);
  const trailMaterials={
    path:new T.MeshStandardMaterial({color:0xa68d66,roughness:1,side:T.DoubleSide,vertexColors:true}),
    stone:shoreMaterial(T,'stone'),
    lane:new T.MeshStandardMaterial({color:0x6c7770,roughness:.98,side:T.DoubleSide,vertexColors:true}),
  };
  trailMaterials.stone.color.setHex(0xbebaaa);trailMaterials.stone.vertexColors=true;trailMaterials.stone.side=T.DoubleSide;
  const trails=new Map();
  for(const [id,[name,kind,width,points]] of Object.entries(map.trails)){
    const path=pathLine(points),stone=['steps','pedestrian','footway'].includes(kind);
    const mesh=trailMesh(T,park,path,width/2,ground,stone?trailMaterials.stone:kind==='path'?trailMaterials.path:trailMaterials.lane,kind==='steps',kind==='steps'?.98:.91);
    mesh.name=name||({
      steps:'大蜀山 · 山间石阶',path:'大蜀山 · 林间土路',footway:'大蜀山 · 石板步道',
    })[kind]||'大蜀山 · 林间园路';
    trails.set(id,{path,mesh,width,kind});
  }
  const reading=[],rest=[],people=[],lightSites=[];
  const furniture=new T.Group();furniture.name='大蜀山 · 山间设施';scene.add(furniture);
  const h=landmarkKit(T,materials,furniture,ground,solid);
  const fixed=landmarkKit(T,materials,furniture,()=>0);
  const main=pathLine([...map.hike,map.overlooks[0]]);
  const connector=pathLine([map.hike.at(-1),map.overlooks[0]]);
  trailMesh(T,park,connector,1.12,ground,trailMaterials.stone,false,.95).name='东侧观景点入口';
  const coords=(path,s,side)=>{const [x,z,yaw]=path.at(s);return [x+Math.cos(yaw)*side,z-Math.sin(yaw)*side,yaw];};
  const eastYaw=turn(main.at(0),main.at(15)),north=trails.get('807157982:0').path;
  const frontage=dashuFrontage(ctx,furniture,ground,solid,main,north,metro);
  reading.push(...frontage.readings);
  rest.push(...frontage.seats);
  lightSites.push(...frontage.lights);
  const forest=greenCanopy(ctx,scene,map,ground,trailIndex,frontage.clearings);
  const [nx,nz,northYaw]=north.at(8);
  const [vx,vz]=map.overlooks[0],[wx,wz]=map.overlooks[1];
  const towerAt=map.tower,y=ground(...towerAt);
  const views={
    dashuNorth:{label:'大蜀山 · 半边街与北麓入口',pose:[nx,nz,northYaw]},
    dashuEast:{label:'大蜀山 · 东线登山口',pose:[...main.at(1).slice(0,2),eastYaw]},
    dashuRidge:{label:'大蜀山 · 二环路步道岔口',pose:main.at(358)},
    dashuLookout:{label:'大蜀山 · 东侧观景平台',pose:[vx,vz,1.07]},
    dashuWest:{label:'大蜀山 · 西南观景点',pose:[wx,wz,-1.72]},
    dashuShufeng:{label:'蜀峰湾公园 · 玉兰大道绿道',pose:trails.get('1528058084:0').path.at(293)},
  };
  function board(x,z,yaw,title,sub,width=2.25,tag='大蜀山国家森林公园'){
    h.box(x,1.34,z,width+.09,.91,.16,'#3b4e40',yaw);
    for(const d of [-.38,.38]){
      h.box(x+Math.cos(yaw)*d*width,.62,z-Math.sin(yaw)*d*width,.11,1.24,.12,'#53594c',yaw);
    }
    h.face(x+Math.sin(yaw)*.086,1.34,z+Math.cos(yaw)*.086,width,.82,printBoard({tag,title,sub,color:'#324c3d',accent:'#d8c090'}),yaw,false,384);
    reading.push({x,z,title,sub});
  }
  const [ex,ez]=coords(main,3,2.15);
  board(ex,ez,eastYaw+Math.PI,'东线登山步道','沿石阶上山  ·  二环路及观景平台');
  reading.at(-1).hike=true;
  for(const [s,title,sub] of [[164,'林间歇脚点','前方接蜀山二环路'],[349,'蜀山二环路','观景点沿石阶继续上行'],
    [544,'石阶中段','登山注意脚下  ·  右侧设扶手']]){
    const [x,z,yaw]=coords(main,s,-3.0);
    board(x,z,yaw+Math.PI,title,sub,1.85);
  }
  board(nx-3.6,nz-2,northYaw+Math.PI,'半边街','伴山路  ·  北麓步行入口',3.10);
  board(vx-4,vz+2,1.24,'大蜀山东侧观景点','山顶海拔 '+map.peak[2]+' 米  ·  向东望合肥',2.75);
  board(wx+2.4,wz,-1.64,'西南观景点','林冠与西麓  ·  原路返回步道');
  board(-3443,-6614,1.7,'蜀峰湾公园','玉兰大道  ·  林下散步',2.5);
  board(map.peak[0]+2.6,map.peak[1]+1.0,.68,'大蜀山','海拔 '+map.peak[2]+' 米',1.30,'山顶地标');
  northMarket(h,ctx,north,ground,scene,people);
  for(const [s,side] of [[89,3.1],[165,-4.7],[344,4.8],[530,3.8]]){
    const [x,z,yaw]=coords(main,s,side);
    h.bench(x,z,1.9,yaw);rest.push({x,z,yaw});
    h.cyl(x+.65,.28,z+1.33,.52,.56,.47,'#59644e');
  }
  function outlook(x,z,yaw,w,d){
    const y=ground(x,z),a=Math.cos(yaw),b=Math.sin(yaw);
    const at=(u,v)=>[x+a*u+b*v,z-b*u+a*v];
    fixed.box(x,y-.10,z,w,.52,d,'#85877d',yaw);
    for(let i=0;i<=Math.floor(w/1.25);i++){
      const [x,z]=at(-w/2+i*1.15,d/2-.17);
      fixed.box(x,y+.69,z,.09,1.04,.093,'#56635e');
    }
    for(const lift of [.31,.62,1.20]){
      const [x,z]=at(0,d/2-.15);
      fixed.box(x,y+lift,z,w-.10,.065,.065,'#5c6960',yaw);
    }
    const [lx,lz]=at(-w*.36,-.95);
    fixed.box(lx,y+1.30,lz,.09,2.60,.11,'#464f46');
    fixed.box(lx,y+2.60,lz,.29,.14,.27,'#b0a582');
    lightSites.push({x:lx,z:lz,y:y+2.55,kind:'path'});
    const [bx,bz]=at(w*.22,-d*.20);
    h.bench(bx,bz,1.75,yaw);rest.push({x:bx,z:bz,yaw});
    const [rx,rz]=at(0,d/2-.15);
    solid(rx,rz,w/2,.095,1.23,0,yaw);
  }
  outlook(vx,vz,1.07,11.5,6.8);outlook(wx,wz,-1.72,7.5,5.1);
  const spur=trails.get('1461778351:0').path;
  for(const side of [-1,1])for(let s=2;s<spur.length-1;s+=3.65){
    const a=coords(spur,s,side*1.28),b=coords(spur,Math.min(spur.length-1,s+3.65),side*1.28);
    const y=ground(a[0],a[1]),Y=ground(b[0],b[1]);
    fixed.rod(a[0],y+1.06,a[1],b[0],Y+1.06,b[1],.064,'#8a978e');
    fixed.rod(a[0],y+.48,a[1],b[0],Y+.48,b[1],.043,'#7a877f');
    fixed.box(a[0],y+.56,a[1],.088,1.12,.087,'#728076');
  }
  for(let s=8;s<main.length-18;s+=2.2){
    const seed=Math.round(s*100);
    const side=seed%7<4?1:-1;
    const [x,z,yaw]=coords(main,s,side*(1.55+random(seed)*2.25));
    if(dashuPondAt(x,z))continue;
    const height=.27+random(seed+7)*.57;
    const tint=seed%5?'#a1ab74':'#b7a770';
    for(let i=0;i<2;i++)h.plant(materials.grass,x,.43*height,z,height*1.6,height,1,tint,yaw+i*1.3);
    if(seed%7===1){
      const [X,Z]=coords(main,s,-side*(2.4+random(seed+5)*2.3));
      const radius=.16+random(seed+6)*.38;
      h.ball(X,radius*.13,Z,radius*1.5,radius*.68,radius,seed%2?'#7b7a66':'#999178',yaw);
    }
  }
  const [sx,sz]=coords(main,166,8.7);
  h.box(sx,.17,sz,5.6,.46,4.4,'#928c7b');
  for(const dx of [-2.46,2.46])for(const dz of [-1.82,1.82])h.box(sx+dx,1.74,sz+dz,.19,3.16,.21,'#68594a');
  for(const side of [-1,1])h.box(sx,3.37,sz+side*1.1,5.86,.19,2.57,'#596360',0,side*.30);
  h.bench(sx,sz-1.31,3.76,0);rest.push({x:sx,z:sz-1.31,yaw:0});
  const [tx,tz,height]=towerAt;
  const beacon=relayTower(T,park,fixed,tx,tz,y,height);
  solid(tx,tz,7.5,7.5,1.8);
  const [bx,bz]=midpoint(map.broadcast);
  h.box(bx,2.14,bz,9.2,4.12,6.7,'#b0ab94');
  h.box(bx,4.32,bz,9.8,.28,7.25,'#626c67');
  h.face(bx,2.18,bz+3.37,4.82,.93,printBoard({tag:'安徽广播电视台',title:'大蜀山发射台',sub:'地面广播电视发射设施'}),0,false,512);
  solid(bx,bz,4.60,3.35,4.2);
  h.finish();fixed.finish();

  const walkers=[];
  for(const [path,start,end,count] of [[main,14,132,5],[main,350,468,3],[main,565,main.length-9,3],
    [north,7,136,12],[trails.get('1528058084:0').path,32,325,6]]){
    for(let i=0;i<count;i++){
      const visitor=actor(ctx,park,(i+11+walkers.length)%4);
      visitor.group.name='大蜀山 · 游客';
      walkers.push({path,start,end,index:i,count,visitor});
    }
  }
  const pools=[];
  for(const [y,ring] of Object.values(map.ponds)){
    mapFill('lake-water',ring,[]);
    pools.push(openWater(T,park,{outer:ring},ringMesh,{level:y,name:'大蜀山 · 山麓水面',palette:'wetland'}));
    pools.at(-1).surfaces[0].water.visible=false;
  }
  mapFill('park',map.park,[]);
  mapFill('park',map.forest,[]);
  mapFill('park',map.eastPark,[]);
  mapFill('paved-area',map.northStreet,[]);
  for(const ring of map.grounds)mapFill('grass',ring,[]);

  const checkpoints=[{s:160,label:'林间歇脚点'},{s:350,label:'蜀山二环路'},{s:540,label:'石阶中段'},
    {s:main.length,label:'东侧观景点'}].map(p=>({...p,at:main.at(p.s)}));
  const marker=new T.Group();marker.name='大蜀山 · 徒步路标';
  const mark=landmarkKit(T,materials,marker,()=>0);
  mark.box(0,1.22,0,.06,2.44,.06,'#45564c');
  mark.box(0,2.14,0,.28,.29,.28,'#e7a34f');mark.finish();marker.visible=false;scene.add(marker);
  let progress=null,rendered=true;
  function reset(){progress=null;marker.visible=false;}
  function start(time){
    if(progress)return;
    progress={at:time,index:0};
    toast('东线徒步开始','约 '+Math.round(main.length)+' 米  ·  下一站 林间歇脚点');
  }
  return {views,lightSites,checkpoints,main,
    get hikePrompt(){return progress?'取消东线徒步':'开始东线徒步';},
    mapTrails:Object.entries(map.trails).filter(([id])=>trails.get(id).path.length>45).map(([,entry])=>entry[3]),
    blocked(x,z,level,vehicle){
      return Math.abs(level)<.65&&dashuBounds(x,z)&&(dashuPondAt(x,z)||vehicle&&inDashuForest(x,z));
    },
    read(x,z){return reading.find(b=>Math.hypot(x-b.x,z-b.z)<3.7);},
    rest(x,z){return rest.find(b=>Math.hypot(x-b.x,z-b.z)<1.8);},
    start,
    useHike(time){
      if(!progress){start(time);return;}
      // A double tap at the entrance is not a deliberate cancellation.
      if(time-progress.at<.65)return;
      reset();
      toast('已取消东线徒步','可在东线登山口重新开始');
    },
    reset,
    update(p,time,dark,wet,smooth){
      const local=dashuBounds(p.x,p.z,-620),visible=local||p.overview;
      if(!visible&&!rendered)return;
      rendered=visible;
      forest(p.x,p.z,p.overview,smooth);
      skyline.visible=local&&!p.overview&&ground(p.x,p.z)>163;
      furniture.visible=park.visible=visible;
      if(!visible){
        for(const record of people)record.group.visible=false;
        marker.visible=false;return;
      }
      frontage.update(p,time);
      for(const entry of trails.values()){
        const bound=entry.mesh.geometry.boundingSphere;
        entry.mesh.visible=p.overview||Math.hypot(p.x-bound.center.x,p.z-bound.center.z)<(smooth?490:840)+bound.radius;
      }
      for(const pool of pools){
        const {water,bounds:[x,z,X,Z]}=pool.surfaces[0];
        water.visible=local&&(p.overview||Math.hypot(p.x-(x+X)/2,p.z-(z+Z)/2)<715);
        if(water.visible)pool(time,dark,wet);
      }
      beacon(time,dark);
      for(const record of people){
        const near=local&&!p.overview&&Math.hypot(record.group.position.x-p.x,record.group.position.z-p.z)<390;
        record.group.visible=near;
        if(near)record.update(p,time);
      }
      for(const {path,start,end,index,count,visitor} of walkers){
        const span=end-start;
        const motion=(time*(.70+index%3*.15)+index/count*span*2)%(span*2);
        const forward=motion<span,s=start+(forward?motion:span*2-motion);
        const [x,z,yaw]=coords(path,s,index%2?.62:-.59);
        visitor.group.visible=local&&!p.overview&&Math.hypot(x-p.x,z-p.z)<(smooth?96:142);
        if(visitor.group.visible)walk(visitor,time,x,ground(x,z)+.092,z,yaw+(forward?0:Math.PI),.82);
      }
      if(!progress||p.overview||!p.outside||p.driving||p.cycling){marker.visible=false;return;}
      const {at,label,s}=checkpoints[progress.index];
      marker.visible=Math.hypot(p.x-at[0],p.z-at[1])<320;
      const [x,z]=coords(main,s,-1.80);
      marker.position.set(x,ground(x,z),z);
      if(distance([p.x,p.z],at)>11.5)return;
      progress.index++;
      if(progress.index===checkpoints.length){
        const seconds=Math.max(1,Math.round(time-progress.at));
        const minutes=Math.floor(seconds/60),left=seconds%60;
        toast('东线徒步完成',(minutes?minutes+' 分 ':'')+left+' 秒  ·  大蜀山东侧观景点');
        reset();
      }else toast('到达'+label,'下一站 '+checkpoints[progress.index].label);
    },
  };
}

const traffic=[
  ['科学大道 · 红枫路', [[-2570,-4495,'513123395'],[-2400,-5413,'dashu-road-89388217-1']],145,9.0],
];

export function dashuTraffic(nav,details,bridges){
  return traffic.flatMap(([name,points,spacing,pace])=>{
    const course=laneLoop(nav,points.map(([x,z,way])=>({x,z,way})),details,false,bridges);
    return course&&course.total>240&&course.points.every(p=>dashuBounds(p.x,p.z,-2))
      ?[{name,course,spacing,pace}]:[];
  });
}
