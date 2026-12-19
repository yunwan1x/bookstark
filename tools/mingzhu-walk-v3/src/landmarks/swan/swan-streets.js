import {roadLanes,laneSplit} from '../../roads/street-navigation.js';
import {impacts} from '../../traffic/drive-impact.js';
import {actor,streetBike,walk} from '../../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {avenueTree} from '../../environment/trees.js';

const size=128,streetTypes=new Set(['primary','secondary','tertiary','residential','unclassified','living_street']);
const motorTypes=new Set([...streetTypes,'motorway','motorway_link','trunk','primary_link','secondary_link','tertiary_link','trunk_link','service']);
const grain=seed=>{const n=Math.sin(seed*17.818+2.412)*43758.545;return n-Math.floor(n);};
const curb=0xaba99f;
const tile=(x,z)=>`${Math.floor(x/size)},${Math.floor(z/size)}`;
const measure=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=n=>Math.max(0,Math.min(1,n));
const lerp=(a,b,f)=>a+(b-a)*f;

function surfaceTexture(T,grass){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const g=canvas.getContext('2d'),pixels=g.createImageData(128,128);
  let seed=grass?6723:8679;
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const random=(seed/4294967296-.5)*(grass?48:25),i=(y*128+x)*4;
    const seam=grass?0:y%32<2||(x+(y>>5)%2*16)%32<2?-20:0;
    const hue=grass?4*Math.sin(x*.15+y*.06):3*Math.sin((y>>5)*2+(x>>5));
    const values=grass?[107,127,81]:[164,164,155];
    for(let k=0;k<3;k++)pixels.data[i+k]=values[k]+hue+random+seam;
    pixels.data[i+3]=255;
  }
  g.putImageData(pixels,0,0);const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=1000;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return new T.MeshStandardMaterial({map:texture,roughness:grass?.97:.91,side:T.DoubleSide});
}
function contains(ground,x,z){
  let inside=false;
  for(let i=1;i<ground.length;i++){
    const [a,b]=ground[i-1],[c,d]=ground[i];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
export function roadLayout(features,details,widthFor=(_type,tags)=>Number(tags.width)||6.3,types=motorTypes){
  const bins=new Map(),ways=[],grid=48;
  const key=(x,z)=>`${Math.floor(x/grid)},${Math.floor(z/grid)}`;
  function stamp(box,value){
    const [minX,minZ,maxX,maxZ]=box;
    for(let x=Math.floor(minX/grid);x<=Math.floor(maxX/grid);x++)for(let z=Math.floor(minZ/grid);z<=Math.floor(maxZ/grid);z++){
      const k=`${x},${z}`;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(value);
    }
  }
  for(const [kind,id,name,type,level,path] of features){
    if(kind==='building'){
      const xs=path.map(p=>p[0]),zs=path.map(p=>p[1]);
      stamp([Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)],{building:path});
    }
    if(kind!=='road'||level!==0||!types.has(type))continue;
    const tags=details[id]??{},width=widthFor(type,tags);
    const road={id,name,type,tags,width,segments:[]},reach=width/2+9;
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[X,Z]=path[i],len=Math.hypot(X-x,Z-z);if(len<.15)continue;
      const dx=(X-x)/len,dz=(Z-z)/len,segment={road,x,z,len,dx,dz,yaw:Math.atan2(dx,dz)};
      road.segments.push(segment);stamp([Math.min(x,X)-reach,Math.min(z,Z)-reach,Math.max(x,X)+reach,Math.max(z,Z)+reach],segment);
    }
    ways.push(road);
  }
  function distance(s,x,z){
    const dx=x-s.x,dz=z-s.z,along=Math.max(0,Math.min(s.len,dx*s.dx+dz*s.dz));
    return Math.hypot(dx-s.dx*along,dz-s.dz*along);
  }
  // Check each carriageway separately so a gap between two one-way roads
  // remains available for planting. The grid contains surface roads only.
  function onPavement(x,z,margin=0){
    for(const s of bins.get(key(x,z))??[]){
      if(!s.road||s.road.tags.tunnel==='yes'||s.road.tags.bridge==='yes')continue;
      if(distance(s,x,z)<=s.road.width*.5+margin)return true;
    }
    return false;
  }
  function free(x,z,margin=0){
    for(const s of bins.get(key(x,z))??[]){
      if(s.building){if(contains(s.building,x,z))return false;continue;}
      if(distance(s,x,z)<s.road.width/2+margin)return false;
    }
    return true;
  }
  function roadway(x,z,yaw,inset=0,directed=false,name){
    const sn=Math.sin(yaw),cs=Math.cos(yaw),rows=bins.get(key(x,z))??[];
    return rows.some(s=>{
      if(!s.road||(name&&s.road.name!==name)||distance(s,x,z)>s.road.width/2-inset)return false;
      const alignment=sn*s.dx+cs*s.dz;
      if(!directed)return Math.abs(alignment)>.86;
      const {oneway,junction,access,motor_vehicle}=s.road.tags;
      if(access==='private'||motor_vehicle==='no')return false;
      if(alignment>.86)return oneway!=='-1';
      return alignment<-.86&&(oneway==='-1'||!['yes','1','true'].includes(oneway)&&junction!=='roundabout');
    });
  }
  // Match the stop line to an inbound carriageway at street level. Do not
  // infer a second approach across a parallel carriageway or a viaduct.
  roadway.approach=(x,z,sn,cs,name)=>{
    let match,best=Infinity;
    for(const s of bins.get(key(x,z))??[]){
      if(!s.road)continue;
      const {tags:t,width:w,name:street,id}=s.road;
      if(name&&street&&street!==name||t.bridge==='yes'||t.tunnel==='yes'||t.motor_vehicle==='no')continue;
      const dot=-(sn*s.dx+cs*s.dz),forward=dot>0;
      if(Math.abs(dot)<.91)continue;
      const n=roadLanes(t,w),split=laneSplit(t,n);
      if(forward?!split:split===n&&(n>1||['yes','1','true'].includes(t.oneway)||t.junction==='roundabout'))continue;
      const count=n===1?1:forward?split:n-split;
      const along=(x-s.x)*s.dx+(z-s.z)*s.dz;
      if(along< -4||along>s.len+4||distance(s,x,z)>w*.5+.5)continue;
      const inbound=w*count/n;
      const shift=(w-inbound)*.5+((s.x-x)*s.dz-(s.z-z)*s.dx)*(forward?-1:1);
      const score=Math.abs(shift)+Math.max(-along,along-s.len,0)+(1-Math.abs(dot))*20+(street===name?0:2);
      // A measured road with the same name may have grown after the lane bake.
      if(score>=best||Math.abs(shift)>(name&&name===street&&Math.abs(dot)>.978?2.65:1.6))continue;
      const directions=t[forward?'turn:lanes:forward':'turn:lanes:backward']??(!split||split===n?t['turn:lanes']:null);
      const arrows=directions?.split('|');
      match={id,count,width:w,inbound,shift,turns:arrows?.length===count?arrows:null,
        speed:Number(t.maxspeed)||0,cycleTrack:t.bicycle!=='no'&&(!!t.cycleway||count>=2&&!s.road.type.startsWith('trunk'))};
      best=score;
    }
    return match;
  };
  return {ways,free,roadway,onPavement,distance,around:(x,z)=>bins.get(key(x,z))??[]};
}
function roadsidePoint(s,along,side){return [s.x+s.dx*along+s.dz*side,s.z+s.dz*along-s.dx*side];}
function strip(positions,uv,ground,s,lo,hi,l,r,y){
  for(const [a,b] of [[lo,l],[hi,l],[hi,r],[lo,l],[hi,r],[lo,r]]){
    const [x,z]=roadsidePoint(s,a,b);positions.push(x,ground(x,z)+y,z);uv.push(x/2.20,z/2.20);
  }
}
function crossingAt(row,i,time){
  const [x,z,yaw,width]=row,seconds=(time+i*11.3)%47,run=Math.floor((time+i*11.3)/47);
  const age=seconds-16,length=width+2.5,walkTime=length/1.26,phase=clamp(age/walkTime),direction=(run+i)%2?-1:1;
  const side=direction*(phase-.5)*length;
  return {x:x+Math.cos(yaw)*side,z:z-Math.sin(yaw)*side,heading:yaw+direction*Math.PI/2,active:age>=0&&age<walkTime};
}

export function swanStreets(ctx,scene,features,roadDetails,mapped,ground,lake,register){
  const {T,materials}=ctx,root=new T.Group();root.name='天鹅湖街道 · 人行道与街景';scene.add(root);
  const layout=roadLayout(features,roadDetails),tiles=new Map(),runs=[],benches=[],spots={};
  const pavers=surfaceTexture(T,false),grass=surfaceTexture(T,true);
  const lampBulb=new T.MeshBasicMaterial({color:0xd8ddce,toneMapped:false});
  const curbHint=(s,t,side)=>roadsidePoint(s,t,side*(s.road.width*.5+1.93));
  const clear=(x,z,margin=0)=>!lake.blocked(x,z,0)&&layout.free(x,z,margin);
  const xwalks=mapped.crossings.map((row,i)=>({row,i}));
  const finished=[];
  const markers=new Set();
  function addTile(x,z){
    const key=tile(x,z);
    if(!tiles.has(key))tiles.set(key,{key,x:Math.floor(x/size)*size+size/2,z:Math.floor(z/size)*size+size/2,spans:[],props:[],crossings:[]});
    return tiles.get(key);
  }
  function saveRun(path){
    if(path.length<2)return;
    const lengths=[0];for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+measure(path[i-1],path[i]));
    const length=lengths.at(-1);if(length<23)return;
    const mid=path[Math.floor(path.length/2)];runs.push({path,lengths,length,x:mid[0],z:mid[1],id:runs.length});
  }
  for(const road of layout.ways){
    if(!streetTypes.has(road.type)||!road.name||road.tags.access==='private')continue;
    const edge=road.width*.5;
    for(const side of [-1,1]){
      const sideTag=side<0?'right':'left';
      if(['no','none','separate'].includes(road.tags.sidewalk)||road.tags['sidewalk:'+sideTag]==='no'||
        road.tags.sidewalk===(side<0?'left':'right'))continue;
      let path=[],drift=0;
      const end=()=>{saveRun(path);path=[];};
      for(const s of road.segments){
        const count=Math.ceil(s.len/8.5),width=Math.max(2.2,Math.min(3.25,road.width*.24+1.06));
        const band=(t,u)=>roadsidePoint(s,t,side*u);
        for(let i=0;i<count;i++){
          const lo=i*s.len/count,hi=(i+1)*s.len/count,m=(lo+hi)*.5;
          const [x,z]=curbHint(s,m,side);
          const free=[lo+.12,m,hi-.12].every(a=>[edge+.29,edge+width].every(b=>clear(...band(a,b),.11)));
          if(!free||z> -2980){end();continue;}
          const first=curbHint(s,lo,side),last=curbHint(s,hi,side);
          if(path.length&&measure(path.at(-1),first)>2.8)end();
          if(!path.length)path.push(first);
          path.push(last);
          const tile=addTile(x,z);
          let green=0;
          for(const verge of [1.9,3.45,5.85]){
            if(![m,lo+.2,hi-.2].every(a=>clear(...band(a,edge+width+verge),.51)))break;
            green=verge;
          }
          tile.spans.push({s,side,lo,hi,width,green});
          drift+=hi-lo;
          const [px,pz]=band(m,edge+width+.50),cross=xwalks.some(({row})=>Math.hypot(px-row[0],pz-row[1])<7);
          if(cross||!clear(px,pz,.77))continue;
          if(green&&drift>=19){
            drift%=19;
            const id=tile.props.length+road.name.length*3,kind=id%5===2?'lamp':'tree';
            if(kind==='lamp'){
              tile.props.push({kind,x:px,z:pz,yaw:s.yaw,side});
              register(px,pz,.106,.106,4.85,0,0);
            }else if(!materials.treeCover.nearPlant(px,pz,3.4)){
              const seed=px*.483+pz*.741,id=grain(seed),species=avenueTree(road.name,id);
              const h=5.65+4.55*grain(seed+13.71)+(green>3.5?1.17:0);
              materials.treeCover.add(px,ground(px,pz)+.217,pz,h,species,seed,green>3.5?1:.85,'pit');
              tile.props.push({kind,x:px,z:pz,yaw:s.yaw,h,id});
            }
          }
          const tag=road.name+'/'+tile.key;
          if(!markers.has(tag)&&Math.abs(x)<1280&&tile.spans.length>=5){
            const tx=px+s.dx*1.6,tz=pz+s.dz*1.6;
            if(clear(tx,tz,1.07)){
              markers.add(tag);tile.props.push({kind:'sign',x:tx,z:tz,yaw:s.yaw-side*Math.PI/2,name:road.name});
            }
          }
        }
      }
      end();
    }
  }
  for(const {row} of xwalks)addTile(row[0],row[1]).crossings.push(row);
  for(const [key,label,roadName,x,z] of [
    ['swanEastStreet','花亭湖路 · 林荫路口','花亭湖路',653,-3690],
    ['swanNorthStreet','天鹅湖路 · 北岸林荫道','天鹅湖路',242,-4024],
    ['swanCivicStreet','华阳路 · 市民广场西侧','华阳路',-96,-4203],
    ['swanWestStreet','天鹅湖路 · 市广电路段','天鹅湖路',-805,-3911],
    ['swanSouthStreet','祁门路 · 黄金海岸街面','祁门路',-523,-3322],
  ]){
    const trim=[...tiles.values()].flatMap(t=>t.spans.map(r=>({t,r,p:curbHint(r.s,(r.lo+r.hi)*.5,r.side)})))
      .filter(v=>v.r.s.road.name===roadName).sort((a,b)=>measure(a.p,[x,z])-measure(b.p,[x,z]))[0];
    if(!trim)continue;
    const {t,r,p}=trim,heading=r.s.yaw;
    const near=[p[0]-r.s.dx*2.0,p[1]-r.s.dz*2.0];
    spots[key]={label,pose:[...near,heading],pitch:-.04};
    const [bx,bz]=roadsidePoint(r.s,(r.lo+r.hi)*.5,r.side*(r.s.road.width/2+r.width+.56));
    if(!clear(bx,bz,.62))continue;
    const yaw=heading+r.side*Math.PI/2;
    t.props.push({kind:'rest',x:bx,z:bz,yaw,label});
    register(bx,bz,1.10,.34,1.09,0,yaw);
    benches.push({x:bx,z:bz,yaw});
  }
  function sliceMesh(group,positions,tex,material,label){
    if(!positions.length)return;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(tex,2));geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);mesh.name=label;mesh.receiveShadow=true;group.add(mesh);
  }
  function build(tile){
    const group=new T.Group();root.add(group);group.name='街道 · 路沿石、步道与绿化';
    const kit=landmarkKit(T,materials,group,ground),p=[],pUV=[],g=[],gUV=[],lamps=[];
    for(const {s,side,lo,hi,width,green} of tile.spans){
      const edge=s.road.width*.5,left=side*(edge+.11),right=side*(edge+width+.16),mid=(lo+hi)/2;
      strip(p,pUV,ground,s,lo,hi,left,right,.158);
      if(green)strip(g,gUV,ground,s,lo,hi,right,side*(edge+width+green),.139);
      const [x,z]=roadsidePoint(s,mid,side*(edge+.071));
      kit.box(x,.107,z,.168,.121,hi-lo,curb,s.yaw);
      if(s.road.type!=='residential'){
        const [u,v]=roadsidePoint(s,mid,side*(edge+width-.56));
        kit.box(u,.163,v,.214,.018,hi-lo-.025,'#b6a575',s.yaw);
      }
      for(let at=lo+2;at<hi-1;at+=4.5){
        const [u,v]=roadsidePoint(s,at,side*(edge+.19));
        kit.box(u,.175,v,.18,.009,.021,'#666e64',s.yaw);
      }
    }
    for(const [x,z,yaw,width] of tile.crossings)for(const side of [-1,1]){
      const cs=Math.cos(yaw),sn=Math.sin(yaw),u=x+cs*side*(width/2+.79),v=z-sn*side*(width/2+.79);
      if(!clear(u,v,.20))continue;
      kit.box(u,.159,v,1.16,.082,3.18,'#af9a64',yaw);
      for(let a=-2;a<=2;a++)for(let b=-4;b<=4;b++){
        const dx=a*.194,dz=b*.279;
        kit.cyl(u+cs*dx+sn*dz,.202,v-sn*dx+cs*dz,.102,.014,.102,'#c7ac67');
      }
    }
    for(const p of tile.props){
      const {x,z,yaw,id,kind}=p;
      if(kind==='tree'){
        const young=p.h<7;
        const w=young?1.40:1.69;
        kit.box(x,.175,z,w,.105,w,'#8c8a7b',yaw);
        kit.box(x,.228,z,w-.16,.028,w-.16,'#5a5040',yaw);
        for(let j=0;j<5;j++){
          const a=id*Math.PI*2+j*2.39996;
          kit.ball(x+Math.cos(a)*.46,.249,z+Math.sin(a)*.45,.13,.04,.085,j%2?'#82705a':'#655b42',a);
        }
        if(young){
          for(const side of [-1,1]){
            const dx=Math.cos(yaw)*side*.43,dz=-Math.sin(yaw)*side*.43;
            kit.rod(x+dx,.235,z+dz,x+dx*.81,1.34,z+dz*.81,.056,'#8a7b5c');
            kit.rod(x+dx*.81,1.19,z+dz*.81,x,1.235,z,.035,'#494f41');
          }
        }
      }else if(kind==='lamp'){
        const side=-p.side,dx=Math.cos(yaw)*side,dz=-Math.sin(yaw)*side,lx=x+dx*.98,lz=z+dz*.98;
        kit.cyl(x,2.34,z,.109,4.58,.109,'#66736e');
        kit.cyl(x,.23,z,.198,.43,.195,'#858d82');
        kit.rod(x,4.43,z,lx,4.91,lz,.080,'#66736e');
        kit.box(lx,4.89,lz,.54,.106,.235,'#686f65',yaw);
        const bulb=new T.Mesh(materials.unit,lampBulb);bulb.position.set(lx,ground(x,z)+4.831,lz);
        bulb.rotation.y=yaw;bulb.scale.set(.42,.035,.174);group.add(bulb);lamps.push(bulb);
      }else if(kind==='sign'){
        kit.cyl(x,1.53,z,.082,2.98,.082,'#89958a');
        kit.box(x,2.79,z,2.16,.52,.091,'#527392',yaw);
        kit.face(x+Math.sin(yaw)*.05,2.79,z+Math.cos(yaw)*.05,2.07,.48,printBoard({tag:'合肥 · 政务区',title:p.name,color:'#285985'}),yaw,true,256);
      }else{
        const seat=new T.Group();seat.name='街角坐凳与单车停车点';seat.position.set(x,ground(x,z)+.092,z);seat.rotation.y=yaw;group.add(seat);
        const detail=landmarkKit(T,materials,seat,()=>0);detail.bench(0,0,2.10);
        detail.box(1.36,.46,-.13,.42,.86,.41,'#5a6b63');detail.box(1.36,.91,-.13,.46,.071,.49,'#747e71');
        detail.face(-1.05,1.35,-.77,1.33,.50,printBoard({tag:'政务区慢行',title:'共享骑行',sub:'规范停放',color:'#486e63'}),0,true,256);
        for(let j=0;j<3;j++){const bike=streetBike(ctx,seat,'街边共享单车',j===1,j===1?0x79a5b4:0xcda84b);
          bike.position.set(-1.61+j*.55,.082,-1.17);bike.rotation.y=-Math.PI/2+.11*j;}
        detail.finish();
      }
    }
    sliceMesh(group,p,pUV,pavers,'连通人行道');sliceMesh(group,g,gUV,grass,'沿街树池与草带');
    kit.finish();return {group,lamps};
  }
  const people=[],inView=[];
  function pedestrian(i){
    if(!people[i]){people[i]=actor(ctx,root,i%4);people[i].group.name='政务区 · 街道行人';}
    return people[i];
  }
  let cached='',around=[];
  function update(x,z,time,night,overview,smooth){
    root.visible=!overview&&z< -2840;
    if(!root.visible)return;
    const key=tile(x,z);
    if(key!==cached){
      cached=key;
      for(const t of finished)t.view.group.visible=false;
      around=[...tiles.values()].filter(t=>Math.hypot(x-t.x,z-t.z)<254);
      for(const t of around){if(!t.view){t.view=build(t);finished.push(t);}t.view.group.visible=true;}
    }
    lampBulb.color.set(night>.30?0xffdc9c:0xc8cfbd);
    inView.length=0;
    for(const {row,i} of xwalks)if(Math.hypot(x-row[0],z-row[1])<89){
      const pos=crossingAt(row,i,time);inView.push({...pos,key:'lake-cross:'+i,gap:Math.hypot(x-pos.x,z-pos.z),moving:pos.active?.76:0});
    }
    for(const {path,lengths,length,id,x:a,z:b} of runs){
      if(Math.hypot(x-a,z-b)>Math.min(225,length*.5+102))continue;
      for(let i=0;i<(length>70?2:1);i++){
        const speed=.84+((id+i)%6)*.14,d=(time*speed+id*19.3+i*23)%(2*length),reverse=d>length,travel=reverse?2*length-d:d;
        let j=0;while(j<lengths.length-2&&lengths[j+1]<travel)j++;
        const [a,b]=path[j],[c,e]=path[j+1],f=clamp((travel-lengths[j])/(lengths[j+1]-lengths[j]||1));
        const X=lerp(a,c,f),Z=lerp(b,e,f),gap=Math.hypot(x-X,z-Z);
        if(gap<105)inView.push({key:'lake:'+id+':'+i,x:X,z:Z,heading:Math.atan2(c-a,e-b)+(reverse?Math.PI:0),moving:speed*.70,gap});
      }
    }
    inView.sort((a,b)=>a.gap-b.gap);inView.splice(smooth?10:15);
    for(const [i,p] of inView.entries()){
      const person=pedestrian(i);person.group.visible=true;
      const y=ground(p.x,p.z)+.155,q=impacts.pedestrian(p.key,p.x,y,p.z,p.heading,person.group)??p;
      walk(person,time+i*.12,q.x,y,q.z,q.heading,p.moving);
    }
    for(let i=inView.length;i<people.length;i++)people[i].group.visible=false;
  }
  function yielding(now,next,previous){
    for(const {row,i} of xwalks){
      if(Math.hypot(row[0]-next.x,row[1]-next.z)>14)continue;
      const p=crossingAt(row,i,now);if(!p.active)continue;
      const sn=Math.sin(next.heading),cs=Math.cos(next.heading),dx=p.x-next.x,dz=p.z-next.z;
      const front=sn*dx+cs*dz,side=Math.abs(cs*dx-sn*dz);
      if(front>-.15&&front<next.halfLength+1.75&&side<next.halfWidth+.64&&Math.hypot(p.x-next.x,p.z-next.z)<=Math.hypot(p.x-previous.x,p.z-previous.z)+.01)return true;
    }
    return false;
  }
  const lightSites=[...tiles.values()].flatMap(t=>t.props.filter(p=>p.kind==='lamp').map(p=>({
    x:p.x-Math.cos(p.yaw)*p.side*.98,z:p.z+Math.sin(p.yaw)*p.side*.98,
    y:ground(p.x,p.z)+4.831,kind:'path',
  })));
  return {update,yielding,spots,tiles,benches,runs,xwalks,people,inView,lightSites,
    rest(x,z){return benches.find(p=>Math.hypot(x-p.x,z-p.z)<1.67);},
  };
}
