import {metroTerminals} from './drive-metro.js';
export function exitDiagram(exit){
  return (g,w,h)=>{
    g.save();g.scale(w/480,h/320);g.fillStyle='#253e43';g.fillRect(0,0,480,320);
    g.fillStyle='#adc1a4';g.font='bold 25px sans-serif';g.fillText('出入口　/　EXIT GUIDE',19,39);
    g.fillStyle='#f4ce65';g.font='bold 98px sans-serif';g.fillText(exit.label,16,153,201);
    g.font='bold 40px sans-serif';g.textAlign='right';g.fillText(exit.east===undefined?'站厅出口':exit.east?'东侧　→':'←　西侧',458,144);
    g.fillStyle='#d9dcc8';g.fillRect(20,177,440,2);g.textAlign='left';g.font='bold 34px sans-serif';g.fillText(exit.destination,20,232,440);
    g.font='24px sans-serif';g.fillStyle='#acbdaf';g.fillText(exit.hint??'再次查询可切换出口',20,292,440);g.restore();
  };
}

export function doorSignals(T,root,geometry,doors,playChime){
  const pose=new T.Object3D();
  const heads=[-1,1].map(direction=>{
    const material=new T.MeshBasicMaterial({color:0x849995,toneMapped:false});
    const strip=new T.InstancedMesh(geometry,material,doors.length);strip.name=(direction===1?'东':'西')+'侧站台门灯';
    for(let i=0;i<doors.length;i++){
      pose.position.set(doors[i],-10.46,direction*4.18);pose.scale.set(.63,.075,.072);pose.updateMatrix();strip.setMatrixAt(i,pose.matrix);
    }
    strip.computeBoundingSphere();root.add(strip);
    return {material,prev:null};
  });
  return (direction,t,open,available,audible)=>{
    const head=heads[direction===1?1:0],warning=available&&t>=16.95&&t<19;
    const color=warning?(Math.floor(t*4)%2?0xffa043:0x925d29):open>.86?0x83dba1:0x859799;
    head.material.color.setHex(color);
    if(audible&&head.prev!==null&&t>=16.95&&head.prev<16.95&&t-head.prev<.5&&available)playChime();
    head.prev=t;
  };
}

export function platformTravelSign(line,route,index,side){
 const step=route[index+side];
 const terminal=metroTerminals(line,route,[route[0]?.name,route.at(-1)?.name])?.[side>0?1:0];
 return {direction:terminal??'',next:step?.name??'',playable:Boolean(step)};
}

export function platformWayfinding(T,root,geometry,doors){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=268;
  const g=canvas.getContext('2d');
  const arrow=(x,y,up,color)=>{
    const step=up?-1:1;g.fillStyle=color;g.beginPath();
    for(const [u,v] of [[0,0],[-15,-19],[-6,-19],[-6,-34],[6,-34],[6,-19],[15,-19]])g.lineTo(x+u,y+step*v);
    g.closePath();g.fill();
  };
  g.lineWidth=7;g.lineCap='round';g.textAlign='center';
  for(const [left,right] of [[50,164],[348,462]]){
    g.strokeStyle='#377771';g.setLineDash([22,15]);g.beginPath();
    g.moveTo(left,35);g.lineTo(left,244);g.moveTo(right,35);g.lineTo(right,244);g.stroke();
    g.setLineDash([]);arrow((left+right)/2,53,true,'#377771');
    g.fillStyle='#306962';g.font='bold 26px sans-serif';g.fillText('候车区',(left+right)/2,195,101);
  }
  for(const x of [218,294])arrow(x,108,false,'#aa7958');
  g.fillStyle='#734e3e';g.font='bold 34px sans-serif';g.fillText('先下后上',256,244,156);
  const floorPrint=new T.CanvasTexture(canvas);floorPrint.colorSpace=T.SRGBColorSpace;floorPrint.anisotropy=4;
  const floorMat=new T.MeshStandardMaterial({map:floorPrint,transparent:true,depthWrite:false,roughness:.88,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  floorMat.name='候车区与下客通道地贴';
  const marks=new T.InstancedMesh(geometry,floorMat,doors.length*2),pose=new T.Object3D();
  marks.name='站台门 · 先下后上地贴';marks.receiveShadow=true;root.add(marks);
  let i=0;
  for(const side of [-1,1])for(const x of doors){
    pose.position.set(x,-12.958,side*3.109);pose.rotation.set(-Math.PI/2,0,side>0?Math.PI:0);
    pose.scale.set(3.02,1.54,1);pose.updateMatrix();marks.setMatrixAt(i++,pose.matrix);
  }
  marks.computeBoundingSphere();

  const columns=[-43,-29,-15,18,33,47];
  const refresh=[-1,1].map(side=>{
    const canvas=document.createElement('canvas');canvas.width=248;canvas.height=512;
    const g=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
    const mat=new T.MeshBasicMaterial({map:texture,toneMapped:false});
    const boards=new T.InstancedMesh(geometry,mat,columns.length);
    boards.name=(side>0?'东':'西')+'侧站台柱面方向牌';root.add(boards);
    for(const [i,x] of columns.entries()){
      pose.position.set(x,-11.27,side*1.522);pose.rotation.set(0,side>0?Math.PI:0,0);
      pose.scale.set(.572,1.182,1);pose.updateMatrix();boards.setMatrixAt(i,pose.matrix);
    }
    boards.computeBoundingSphere();
    return (line,name,route,index,color,[hall,platform])=>{
      const {next,direction,playable}=platformTravelSign(line,route,index,side);
      g.fillStyle='#e8ece3';g.fillRect(0,0,248,512);
      g.fillStyle=color;g.fillRect(0,0,248,110);
      g.textAlign='left';g.fillStyle='#f7f8ed';g.font='bold 40px sans-serif';g.fillText(line+' 号线',19,53,210);
      g.font='24px sans-serif';g.fillText(platform+' · '+(side>0?'②':'①')+' 站台',19,91);
      g.fillStyle='#304342';g.font='bold 42px sans-serif';g.fillText(name,18,169,212);
      g.fillStyle='#aaaeb1';g.fillRect(18,207,212,2);
      g.fillStyle='#3b5550';g.font='24px sans-serif';g.fillText(playable?'开往':'本方向 · 游戏',18,253);
      g.font='bold 36px sans-serif';g.fillText(playable?direction:'游戏区间终点',18,302,212);
      g.font='25px sans-serif';g.fillText(playable?'游戏下一站 '+next:'现实方向 '+direction,18,362,212);
      g.fillStyle='#405d58';g.fillRect(0,424,248,88);
      g.fillStyle='#e9f1dd';g.font='bold 27px sans-serif';g.fillText(hall+' 上楼换乘',18,480,212);
      texture.needsUpdate=true;
    };
  });
  return (...args)=>refresh.forEach(draw=>draw(...args));
}
