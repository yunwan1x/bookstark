import {landmarkKit} from './landmark-kit.js';
import {interiorFinish} from './interior-finishes.js';

export const line4Colors={sign:'#8a491d',display:'#eca267',paint:0xc36a29};
const standardLevels=['B1','B2'],southLevels={1:['B2','B3'],4:['B2','B4']};
export const metroLevels=(stop,line)=>stop?.surface==='southRailMetro'?(southLevels[line]??standardLevels):standardLevels;

const pitch=17.6,inner=.91;
const benches=[[-8.38,-6.86],[-5.13,-2.87],[-1.13,1.13],[2.87,5.13],[6.86,8.38]];
const coachOf=x=>Math.floor((x+52.8)/pitch)*pitch-44;

export function metroSeat(x,z,train,reserved=[]){
  if(!train||Math.abs(z)<.36)return null;
  const side=Math.sign(z),coach=coachOf(x),local=x-coach;
  const occupied=train.children.filter(o=>o.visible&&o.userData.metroSeat);
  let best=null,range=.82;
  for(const [from,to] of benches){
    const places=Math.max(1,Math.floor((to-from)/.48));
    for(let i=0;i<places;i++){
      const candidate=coach+from+(to-from)*(i+.5)/places;
      const distance=Math.abs(local-(candidate-coach));
      if(distance>=range||Math.abs(candidate)>51.1)continue;
      if(occupied.some(o=>Math.abs(o.position.x-candidate)<.56&&o.position.z*side>.58)||
         reserved.some(p=>Math.abs(p.x-candidate)<.56&&p.z*side>.58))continue;
      range=distance;best={x:candidate,z:side*inner,yaw:side>0?Math.PI:0};
    }
  }
  return best;
}

const cabinAtlases=new WeakMap();
function cabinSigns(T){
  if(cabinAtlases.has(T))return cabinAtlases.get(T);
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=128;
  const g=canvas.getContext('2d');g.textAlign='center';
  const decals=[
    ['优先座','老幼病残孕','#365d59','#f0f2e9'],
    ['当心','夹手','#ead49a','#4b4035'],
    ['紧急对讲','按键呼叫','#93574d','#fbf5e9'],
  ];
  decals.forEach(([title,sub,color,ink],index)=>{
    const x=index*256;
    g.fillStyle=color;g.fillRect(x,0,256,128);
    g.strokeStyle=ink;g.lineWidth=4;g.strokeRect(x+9,9,238,110);
    g.fillStyle=ink;g.font='bold 44px sans-serif';g.fillText(title,x+128,61,218);
    g.font='28px sans-serif';g.fillText(sub,x+128,100,218);
  });
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const material=new T.MeshBasicMaterial({map:texture,toneMapped:false});
  const panels=decals.map((_,i)=>{
    const g=new T.PlaneGeometry(1,1),uv=g.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setX(j,(i*256+3+250*uv.getX(j))/768);
    return g;
  });
  const signs={panels,material};cabinAtlases.set(T,signs);return signs;
}

function cabinFixtures(T,materials,root){
  const {panels,material}=cabinSigns(T),pose=new T.Object3D();
  const group=new T.Group();group.name='地铁车厢 · 车门与便民标识';root.add(group);
  const meshes=['车厢优先座标识','地铁车门防夹警示','车厢紧急对讲标识'].map((name,i)=>{
    const mesh=new T.InstancedMesh(panels[i],material,i===1?48:12);
    mesh.name=name;group.add(mesh);return mesh;
  });
  const counts=[0,0,0],kit=landmarkKit(T,materials,group,()=>0);
  const brushed=interiorFinish(T,'ribbedMetal'),plate=interiorFinish(T,'powderCoat');
  for(let coach=0;coach<6;coach++)for(const side of [-1,1]){
    const x=(coach-2.5)*pitch,yaw=side>0?Math.PI:0;
    const face=(type,at,h,z,width,height)=>{
      pose.position.set(x+at,h,side*z);pose.rotation.set(0,yaw,0);pose.scale.set(width,height,1);
      pose.updateMatrix();meshes[type].setMatrixAt(counts[type]++,pose.matrix);
    };
    face(0,-.04,1.847,1.259,.76,.182);
    for(const door of [-6,-2,2,6]){
      face(1,door+.699,1.31,1.248,.105,.181);
      kit.finishBox(brushed,x+door,.094,side*1.236,1.18,.017,.149,'#a9b5ac');
    }
    const button=x+2.86;
    kit.finishBox(plate,button,1.15,side*1.239,.204,.266,.061,'#5b6966');
    kit.box(button,1.177,side*1.201,.123,.051,.023,'#87968b');
    kit.box(button,1.091,side*1.199,.063,.062,.025,'#b56853');
    face(2,2.86,1.339,1.228,.226,.109);
  }
  meshes.forEach(mesh=>mesh.computeBoundingSphere());kit.finish();
}

export function metroPassenger(notify,chime){
  let route=[],line=0,station=0,direction=1,active=false,arrived=false,speed=0,next=0;
  let target=null,noticed=-1;
  function reset(){
    active=false;target=null;noticed=-1;speed=0;
  }
  function update(ride){
    if(!ride){reset();return;}
    ({route,line,station,direction,arrived,next}=ride);
    speed=ride.moving?18*Math.sin(Math.PI*Math.max(0,Math.min(1,ride.progress)))**.55:0;
    active=true;
    if(arrived&&noticed!==station){
      noticed=station;chime();
      if(target===station){
        target=null;notify('到达 '+route[station].name,'站台侧车门已开。可以准备下车。');
      }
    }
    if(target!==null&&(target-station)*direction<0)target=null;
  }
  const reachable=id=>Number.isInteger(id)&&active&&id>=0&&id<route.length&&(id-station)*direction>0;
  return {update,reset,get active(){return active;},get name(){return line+' 号线地铁';},
    get stops(){return route.map((stop,id)=>({name:stop.name,id}));},
    get status(){return {stop:arrived?station:-1,next:arrived?Math.min(route.length-1,Math.max(0,station+direction)):next,requestedStop:target};},
    get sound(){return active?{kind:'metro',speed}:null;},
    canReserve:reachable,
    reserve(id){
      if(!reachable(id))return false;
      target=target===id?null:id;return true;
    }};
}

export function metroDisplay(T,materials,root){
  cabinFixtures(T,materials,root);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map:texture,toneMapped:false});
  const panel=new T.InstancedMesh(materials.panel,mat,24),pose=new T.Object3D();
  panel.name='车厢动态到站屏';root.add(panel);
  let index=0,last='';
  for(let i=0;i<6;i++)for(const side of [-1,1])for(const offset of [-3.15,3.15]){
    pose.position.set((i-2.5)*17.6+offset,2.17,side*1.231);
    pose.rotation.set(0,side===1?Math.PI:0,0);pose.scale.set(1.78,.352,1);
    pose.updateMatrix();panel.setMatrixAt(index++,pose.matrix);
  }
  panel.computeBoundingSphere();
  return (line,stops,current,next,moving,open)=>{
    const key=[line,current,next,moving,open].join(',');
    if(key===last)return;last=key;
    const lineColor={1:'#ab4651',2:'#286797',3:'#417f61',4:'#795b98',7:'#558351'}[line]??'#4e7b63';
    ctx.fillStyle='#1b292e';ctx.fillRect(0,0,512,128);
    ctx.fillStyle=lineColor;ctx.fillRect(0,0,127,128);
    ctx.fillStyle='#f3eee0';ctx.font='bold 26px sans-serif';ctx.fillText(line+' 号线',14,70,107);
    const station=open?stops[current]:stops[next]??stops[current];
    ctx.fillStyle='#f6e4ad';ctx.font='bold 35px sans-serif';ctx.fillText(station.name,151,93,343);
    ctx.fillStyle='#b5ccbf';ctx.font='22px sans-serif';
    ctx.fillText(open?'已到站　站台侧开门':moving?'下一站':next===current?'请留意到站提示':'即将发车　下一站',151,39,344);
    texture.needsUpdate=true;
  };
}
