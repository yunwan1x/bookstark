import {interiorFinish} from '../buildings/interior-finishes.js';
import {landmarkKit,printMarquee} from './landmark-kit.js';
import {arrivingPeople,transitBoard} from '../transit/transit-frontage.js';

// These positions use the two surveyed frontages facing the pedestrian axis between the halls.
export const hechaiEntries={
  hechaiAppliances:[1649.1,-2207.8,1.466],
  hechaiArt:[1628.1,-2171.6,-1.669],
};
const beacon='#436269',sand='#b7ab94',brick='#a56f5c';
const bend=[1646.2,-2267.8],junction=[1643.4,-2240.7],lower=[1629.2,-2102.9];
const axis=z=>[junction[0]+(lower[0]-junction[0])*(z-junction[1])/(lower[1]-junction[1]),z];

function freestandingName(k,root,x,y,z,yaw,title){
  const width=6.04,height=.81;
  k.face(x,y,z,width,height,(g,w,h)=>{
    g.font='800 91px "Noto Sans CJK SC",sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='#6c746e';g.fillText(title,w*.503,h*.54,w*.94);
    g.fillStyle='#fbf9ee';g.fillText(title,w*.50,h*.50,w*.94);
  },yaw,true,768);
  const mesh=root.children.at(-1);mesh.name=title+' · 白色馆名';mesh.material.transparent=true;mesh.material.alphaTest=.38;
}

export function hechaiWalk(ctx,scene,ground,doors,places,northPath,clear){
  const {T,materials}=ctx,root=new T.Group();root.name='合柴1972 · 两馆步行与等候';scene.add(root);
  const groups=[],anchors=[],routes=[],solids=[];
  const pavers=interiorFinish(T,'outdoorPavers'),powder=interiorFinish(T,'powderCoat');
  const walls=interiorFinish(T,'brick'),stone=interiorFinish(T,'concrete'),steel=interiorFinish(T,'steel');
  const glazing=new T.MeshPhysicalMaterial({color:'#8db9bb',metalness:.34,roughness:.21,transparent:true,opacity:.48,depthWrite:false});
  const pond=new T.MeshPhysicalMaterial({name:'展馆水院 · 浅水反光',color:'#344b4d',metalness:.74,clearcoat:1,roughness:.18,envMapIntensity:.91});
  function section(title,x,z){
    const group=new T.Group();group.name=title;root.add(group);groups.push({group,x,z});
    const k=landmarkKit(T,materials,group,ground,(x,z,hw,hd,h,base=0,yaw=0)=>{
      if(h)solids.push({x,z,hw,hd,h,base,c:Math.cos(yaw),s:Math.sin(yaw)});
    });
    return {group,k};
  }
  function guide(key,title,center,next,rows,amenities=false){
    const [x,z]=center,angle=Math.atan2(x-next[0],z-next[1]),c=Math.cos(angle),s=Math.sin(angle);
    const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
    const side=[-3.57,3.57,-4.18,4.18,-5.09,5.09].find(d=>[at(d,0),at(d,1.2),at(d*.6,2.5)]
      .every(p=>clear(...p,0)));
    if(side===undefined)return;
    const [X,Z]=at(side,0),{k,group}=section(title+' · 园区导视',X,Z);
    k.finishBox(pavers,X,.062,Z,2.71,.038,1.94,sand,angle);
    transitBoard(k,group,X,Z,angle,{title,rows,color:beacon,width:2.15,height:1.36,level:1.86});
    if(amenities){
      const p=at(side+Math.sign(side)*1.51,2.91);
      if([p,at(side+Math.sign(side)*2.49,2.76)].every(p=>clear(...p,0))){
        k.bench(...p,1.76,angle+Math.PI/2);
        const [bx,bz]=at(side+Math.sign(side)*.68,4.19);
        if(clear(bx,bz,0)){
          k.cyl(bx,.40,bz,.36,.78,.36,'#6c7872');k.cyl(bx,.80,bz,.39,.07,.39,'#354548');
          k.solid(bx,bz,.19,.19,.81);
        }
      }
    }
    const off=-Math.sign(side);
    const spawn=[at(off*1.28,3.85),at(off*1.70,2.43),at(off*.98,4.67)].find(p=>clear(...p,0));
    if(key&&spawn){
      places[key]=[...spawn,Math.atan2(X-spawn[0],Z-spawn[1])];
      anchors.push({key,title,x:X,z:Z});
    }
    const wait=[at(.64,6.31),at(.32,2.89),at(side*.70,1.43)];
    if(amenities&&wait.every(p=>clear(...p,0)))routes.push({points:wait,name:'合柴步道 · 参观者',waitingName:'合柴步道 · 查看导视',facing:angle+Math.PI,wait:3.8});
    k.finish();
  }
  const north=northPath.slice(0,-1),guidePoint=[1645.3,-2276.1];
  guide('hechaiHallGuide','合柴1972 · 展馆步道',guidePoint,bend,[['↑','合肥家电故事馆'],['↑','合肥当代美术馆'],['↶','北门 · 天堂寨路']],true);
  guide(null,'合柴1972 · 中轴步道',axis(-2240),axis(-2204),[['←','家电故事馆 · 水院'],['↑','合肥当代美术馆'],['→','圆堡 · 星空草坪']]);
  guide('hechaiExhibitLane','两馆之间',axis(-2188.2),axis(-2164),[['↗','合肥当代美术馆'],['↶','家电故事馆 · 北门'],['↑','南侧步行通道']],true);

  const connections={};
  for(const outside of Object.keys(hechaiEntries)){
    const gate=doors.gates.find(e=>e.key==='visit-'+outside);
    if(!gate)continue;
    const museum=outside==='hechaiAppliances',kind=museum?'家电故事馆':'当代美术馆';
    const [px,pz]=doors.destinations.get(gate.key),{x,z,exitYaw:yaw}=gate;
    const c=Math.cos(yaw),s=Math.sin(yaw),at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
    const {group,k}=section(kind+' · 厂房入口',x,z),span=museum?15.20:10.28;
    const b=(u,y,v,w,h,d,color,material)=>{
      const [X,Z]=at(u,v);
      if(material)k.finishBox(material,X,y,Z,w,h,d,color,yaw);
      else k.box(X,y,Z,w,h,d,color,yaw);
    };
    b(0,.081,.95,span, .055,4.90,'#b7ad9c',pavers);
    for(const side of [-1,1]){
      b(side*(span*.5-.20),1.72,.68,.33,3.44,2.54,museum?'#657577':brick,museum?steel:walls);
      b(side*1.42,1.42,-.74,.11,2.85,.20,'#5e6b64',powder);
      b(side*2.39,1.45,-.82,1.80,2.77,.064,'#91bfc0',glazing);
      b(side*2.37,1.02,-.775,1.78,.077,.077,'#61716c',powder);
      for(let j=0;j<2;j++){
        b(side*(3.53+j*1.23),1.57,-.77,1.12,2.97,.075,'#8ca5a2',glazing);
        b(side*(3.01+j*1.23),1.57,-.73,.078,2.98,.12,'#526462',steel);
      }
      const [gx,gz]=at(side*2.19,2.22);
      if(clear(gx,gz,0)){
        k.cyl(gx,.45,gz,.106,.90,.106,'#657771');
        k.cyl(gx,.873,gz,.162,.065,.162,'#ad9371');k.solid(gx,gz,.081,.081,.91);
      }
    }
    b(0,3.50,.86,span,.21,3.97,museum?'#74807d':'#a79a86',museum?steel:stone);
    b(0,3.40,2.69,span+.10,.34,.113,museum?'#526361':'#6d776d',powder);
    b(0,1.465,-.68,3.1,2.93,.092,'#3b5357',powder);
    for(const side of [-1,1]){
      b(side*.756,1.51,-.608,1.42,2.79,.058,'#607b79',glazing);
      b(side*1.53,1.48,-.518,.097,2.94,.16,'#748681',steel);
      b(side*.137,1.07,-.506,.039,.46,.076,'#adbbb0',steel);
    }
    b(0,2.89,-.525,3.17,.13,.18,'#657570',steel);
    b(0,1.04,-.501,3.09,.064,.064,'#718482',steel);
    b(0,3.28,2.73,7.83,.578,.079,museum?'#304a57':'#556155',powder);
    const [sx,sz]=at(0,2.781);
    k.face(sx,3.28,sz,7.75,.52,printMarquee({tag:'合柴1972',title:museum?'合肥家电故事馆':'合肥当代美术馆',
      sub:'参观入口',color:museum?'#304a57':'#556155'},7.75/.52),yaw,true,768);
    if(museum){
      const [Q,R]=at(-4.72,3.18);
      b(-4.72,.192,3.18,5.80,.108,.51,'#c2b6a3',pavers);
      freestandingName(k,group,Q,.69,R,yaw,'合肥家电故事馆');
      // The raised coping surrounds the two water bays, with a clear approach left through the middle.
      for(const side of [-1,1]){
        const u=side*5.66,v=4.69;
        b(u,.105,v,6.72,.12,2.68,'#52605b',stone);
        b(u,.180,v,6.58,.024,2.54,'#6b8883',pond);
        for(const edge of [-1,1]){
          b(u,.194,v+edge*1.34,6.79,.12,.15,'#adb0a4',pavers);
          b(u+edge*3.35,.194,v,.15,.12,2.73,'#adb0a4',pavers);
        }
        const [X,Z]=at(u,v);k.solid(X,Z,3.42,1.40,.62,0,yaw);
      }
    }else{
      const [Q,R]=at(-3.15,3.26);
      if(clear(Q,R,0))transitBoard(k,group,Q,R,yaw,{title:'大穹顶展厅',rows:[['↑','光影装置 · 城市版画'],['↶','家电故事馆 · 北门']],color:'#51675e',width:1.76,height:1.03});
    }
    gate.marker?.removeFromParent();
    for(const side of [-1,1]){
      const route=[at(side*.9,8.6),at(side*.84,5.8),at(side*.73,2.99),at(side*.70,.60)];
      if(!route.every(p=>clear(...p,0)))continue;
      routes.push({points:side>0?route:route.reverse(),name:kind+(side>0?' · 入馆观众':' · 离馆观众'),
        waitingName:kind+' · 等候同伴',facing:yaw+Math.PI,wait:side>0?1.8:3.7,offset:museum?5.4+side:8.2+side});
    }
    const turn=axis(pz);
    connections[outside]={gate:[x,z],arrival:[px,pz],walk:[...north,bend,junction,turn,[px,pz]]};
    k.finish();
  }
  const show=arrivingPeople(ctx,root,ground,routes,9);
  return {anchors,connections,routes,
    blocked(x,z,y){return solids.some(o=>{
      const dx=x-o.x,dz=z-o.z;
      return y>=o.base-.34&&y<=o.base+o.h&&Math.abs(dx*o.c-dz*o.s)<o.hw+.26&&Math.abs(dx*o.s+dz*o.c)<o.hd+.26;
    });},
    update(p,time){
      for(const {group,x,z} of groups)group.visible=!p.overview&&Math.hypot(p.x-x,p.z-z)<145;
      show(p,time);
    },
  };
}
