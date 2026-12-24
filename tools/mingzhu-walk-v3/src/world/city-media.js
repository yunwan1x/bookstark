import {createAdArt,campaigns,adUV,campaignForShop} from '../rendering/ad-art.js';
import {streetHash} from '../commerce/shop-layout.js';

const CELL=96;
const DARK={sunny:0,dawn:.24,dusk:.70,night:1,rain:.63};
const topics=[['garden','sport'],['sport'],['culture','sport'],['motor','home'],['culture','motor','food'],
  ['food','cafe','culture'],['home','garden','food'],['garden','sport','culture'],['motor','culture','cafe','food','home','sport']];
const spotKey=(x,z)=>x+','+z;
const identity=(x,y,z)=>({x,y,z});
function displace(p,right,up,front){
  return identity(p.x+Math.cos(p.yaw)*right+Math.sin(p.yaw)*front,p.y+up,p.z-Math.sin(p.yaw)*right+Math.cos(p.yaw)*front);
}

// Each face carries a second atlas address. Only digital boards dissolve between campaigns.
function vertices(p,positions,uv,cycle){
  const [l,b,r,t]=adUV(p.id,p.tall),[nl,nb]=adUV(p.next,p.tall);
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
    const q=displace(p,p.w*(u-.5),p.h*(v-.5),.012);
    positions.push(q.x,q.y,q.z);uv.push(u?r:l,v?t:b);cycle.push(nl-l,nb-b,p.lit,p.phase);
  }
}
function faceGeometry(T,plates){
  const positions=[],uv=[],cycle=[];
  for(const p of plates)vertices(p,positions,uv,cycle);
  const g=new T.BufferGeometry();
  for(const [name,values,n] of [['position',positions,3],['uv',uv,2],['adCycle',cycle,4]])g.setAttribute(name,new T.Float32BufferAttribute(values,n));
  if(plates.length)g.computeBoundingSphere();return g;
}
// Fixed folded wall displays use the same atlas coordinates and lighting as the street plates.
// The cumulative horizontal distance provides a single image over the bend rather than one copy per face.
export function foldedDisplayGeometry(T,points,bottom,top,id){
  const lengths=[0];
  for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const width=lengths.at(-1),[l,b,r,t]=adUV(id,false),positions=[],uv=[],cycle=[];
  for(let i=1;i<points.length;i++)for(const [j,v] of [[i-1,0],[i,0],[i,1],[i-1,0],[i,1],[i-1,1]]){
    positions.push(points[j][0],bottom+(top-bottom)*v,points[j][1]);
    uv.push(l+(r-l)*lengths[j]/width,b+(t-b)*v);
    cycle.push(0,0,1,0); // static luminous stock art; no second address or dissolve phase
  }
  const g=new T.BufferGeometry();
  for(const [name,values,n] of [['position',positions,3],['uv',uv,2],['adCycle',cycle,4]])g.setAttribute(name,new T.Float32BufferAttribute(values,n));
  g.computeBoundingSphere();return g;
}
// A shallow, view-dependent patch below each illuminated street display uses the same artwork as its glass.
function pavementLight(T,scene,art){
  const weather={value:0};
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,
    blending:T.AdditiveBlending,uniforms:{sheet:{value:art.texture},wet:weather,dusk:art.dark,time:art.clock},
    vertexShader:`attribute vec2 paperUV;attribute vec4 adCycle;varying vec2 vLocal;varying vec2 vPaper;varying vec4 vCycle;varying vec3 world;
      void main(){vLocal=uv;vPaper=paperUV;vCycle=adCycle;world=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D sheet;uniform float wet,dusk,time;varying vec2 vLocal;varying vec2 vPaper;varying vec4 vCycle;varying vec3 world;
      void main(){float edge=(1.-smoothstep(.54,1.,abs(vLocal.x*2.-1.)))*(1.-smoothstep(.04,1.,vLocal.y));
        vec2 jitter=vec2(.0012*sin(world.z*47.+sin(world.x*32.)),.0005*cos(world.x*39.))*wet;
        vec3 light=texture2D(sheet,vPaper+jitter).rgb;
        if(vCycle.w>0.){float phase=mod(time+vCycle.w,16.);light=mix(light,texture2D(sheet,vPaper+vCycle.xy+jitter).rgb,smoothstep(7.6,8.,phase)*(1.-smoothstep(15.6,16.,phase)));}
        float grazing=1.-abs(normalize(cameraPosition-world).y);
        float broken=.70+.30*sin(world.z*63.+sin(world.x*52.));
        float a=edge*dusk*(.034+wet*(.10+.22*grazing)*broken)*(1.-smoothstep(25.,48.,length(cameraPosition-world)));
        gl_FragColor=vec4(light,a);}`});
  const mesh=new T.Mesh(new T.BufferGeometry(),mat);mesh.name='灯箱在路面的倒光';mesh.renderOrder=4;mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  return {weather,mesh,fill(plates,ground){
    const xyz=[],local=[],paper=[],cycle=[];
    for(const p of plates){
      if(p.form!=='双面灯箱'&&p.form!=='橱窗招贴')continue;
      const [l,b,r,t]=adUV(p.id,p.tall),[nl,nb]=adUV(p.next,p.tall);
      for(const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
        const q=displace(p,(u-.5)*p.w*(1.07+v*.58),0,.20+v*(p.form==='双面灯箱'?2.45:1.45));
        xyz.push(q.x,ground(q.x,q.z)+.142,q.z);local.push(u,v);paper.push(l+(r-l)*u,b+(t-b)*v);
        cycle.push(nl-l,nb-b,p.lit,p.phase);
      }
    }
    mesh.geometry.dispose();const g=new T.BufferGeometry();mesh.geometry=g;
    for(const [name,data,n] of [['position',xyz,3],['uv',local,2],['paperUV',paper,2],['adCycle',cycle,4]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,n));mesh.visible=!!xyz.length&&art.dark.value>.25;
  }};
}
export function cityMedia(T,scene,ground){
  const art=createAdArt(T),buckets=new Map(),sites=[],replacements=new Map(),occupied=[],brands=[],rooms=new Set();
  const assigned=new Set();
  const swatches=topics.map(group=>campaigns.map((ad,id)=>group.includes(ad.topic)?id:-1).filter(id=>id>=0));
  const image=new T.Mesh(new T.BufferGeometry(),art.material);image.name='街头广告画面';image.frustumCulled=false;image.visible=false;scene.add(image);
  const unit=new T.BoxGeometry(1,1,1),metal=new T.MeshStandardMaterial({roughness:.56,metalness:.32});
  const spill=pavementLight(T,scene,art);
  let frameMesh,previousList=[],cx=Infinity,cz=Infinity,oldMode='';
  let selectedCount=0;const pose=new T.Object3D(),color=new T.Color();

  function graphic(x,y,z,yaw,w,h,id,form,lit,range,next=id,phase=0){
    return {x,y,z,yaw,w,h,id,next,phase,form,lit,range,tall:h>w,frames:[]};
  }
  function part(p,x,y,z,w,h,d,shade){
    const q=displace(p,x,y,z);pose.position.set(q.x,q.y,q.z);pose.rotation.y=p.yaw;pose.scale.set(w,h,d);pose.updateMatrix();
    p.frames.push([pose.matrix.clone(),shade]);
  }
  function housing(p,depth,edge){
    part(p,0,0,-depth*.54,p.w+.080,p.h+.080,depth,edge);
    for(const sign of [-1,1]){
      part(p,0,sign*(p.h+.037)/2,-.012,p.w+.09,.038,.070,'#8e9791');
      part(p,sign*(p.w+.035)/2,0,-.012,.036,p.h,.069,edge);
    }
  }
  function add(p){
    const k=spotKey(Math.floor(p.x/CELL),Math.floor(p.z/CELL));
    if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(p);sites.push(p);return p;
  }
  function choose(kind,x,z,seed,exclude=-1){
    const ids=swatches[kind],start=seed%ids.length;
    if(assigned.size<campaigns.length){
      for(let i=0;i<ids.length;i++){
        const id=ids[(start+i)%ids.length];
        if(id!==exclude&&!assigned.has(id)){
          assigned.add(id);occupied.push({id,x,z});return id;
        }
      }
    }
    for(let i=0;i<ids.length;i++){
      const id=ids[(start+i)%ids.length];
      if(id!==exclude&&!occupied.some(other=>other.id===id&&(other.x-x)**2+(other.z-z)**2<140**2)){
        occupied.push({id,x,z});return id;
      }
    }
    const id=ids[start]===exclude?ids[(start+1)%ids.length]:ids[start];occupied.push({id,x,z});return id;
  }
  function streets(anchors){
    for(const [x,z,yaw,kind] of anchors){
      const seed=streetHash(x,z),y=ground(x,z)+.12,origin={x,y,z,yaw};
      if(kind===8&&seed%4===0){
        const column=seed%5===0,lit=column?.15:1;
        const w=column?.80:1.07,h=column?1.85:1.62,base=column?1.40:1.46;
        const id=choose(kind,x,z,seed);
        for(let i=0;i<(column?3:2);i++){
          const angle=yaw+i*Math.PI*(column?2/3:1),offset=column?w/Math.sqrt(12):.095;
          const lead=i===0?id:choose(kind,x,z,seed+5*i);
          const alternate=!column&&seed%3===0?choose(4,x,z,(seed>>>9)+i,lead):lead;
          const p=graphic(x+Math.sin(angle)*offset,y+base,z+Math.cos(angle)*offset,angle,w,h,
            lead,column?'海报柱':'双面灯箱',lit,96,
            alternate,!column&&seed%3===0?1+seed%14:0);
          housing(p,column?.046:.08,'#394746');
          if(i===0){
            const stem=column?.35:.52,bottom=base-h*.5;
            part(p,0,(bottom+.15)/2-base,-offset,stem,bottom-.15+.055,stem*.6,'#616d68');
            part(p,0,.094-base,-offset,column?.81:1.05,.18,column?.65:.47,'#777c73');
            if(!column)part(p,0,h*.5+.046,-offset,w+.10,.055,.25,'#485652');
          }
          add(p);
        }
        replacements.set(spotKey(x,z),[column?.56:.59,column?.55:.27,2.60]);
      }else if((kind===2||kind===6)&&seed%3===0||kind===4||kind===1&&seed%4===0||kind===7&&seed%5===0){
        let u=0,v=-.070,h=1.23,w=1.62,height=.82;
        if(kind===4){u=.72;v=-.152;h=1.63;w=.49;height=.76;}
        if(kind===7){u=.75;v=-.153;h=1.05;w=.65;height=.43;}
        if(kind===1){u=.83;v=-.195;h=.70;w=.38;height=.72;}
        const c=displace(origin,u,h,v),id=choose(kind,x,z,seed);
        add(graphic(c.x,c.y,c.z,yaw+Math.PI,w,height,id,kind===4?'候车灯片':'社区海报',kind===4?.92:.08,72));
      }
    }
  }

  function shopfronts(shops){
    const anchors=[];
    const ranked=[...shops].sort((a,b)=>(a.themeId<3?0:1)-(b.themeId<3?0:1)||a.seed-b.seed);
    for(const shop of ranked){
      if(shop.legacy)continue;
      const {yaw,width,seed}=shop,anchor={x:shop.x,y:shop.floor,z:shop.z,yaw},id=campaignForShop(shop);
      const remaining=shop.portalWidth-shop.doorWidth*.5;
      const posterW=Math.min(.80,remaining-.10);
      if(posterW>.29){
        const q=displace(anchor,-shop.doorWidth*.5-remaining*.50,1.51,.087);
        const p=graphic(q.x,q.y,q.z,yaw,posterW,Math.min(1.06,posterW*1.42),id,'橱窗招贴',.64,70);
        part(p,0,0,-.025,p.w+.032,p.h+.041,.036,'#b4ada0');add(p);
      }
      // The surveyed north doorway already has a fascia and a window print.
      if(shop.fozhangBay!==1&&(shop.themeId<3||seed%6===0)){
        const side=(seed%2?1:-1)*(shop.portalWidth-.18),q=displace(anchor,side,shop.base+shop.height-shop.floor-.17,.56);
        for(const s of [-1,1]){
          const angle=yaw+s*Math.PI/2,off=.036;
          const p=graphic(q.x+Math.sin(angle)*off,q.y,q.z+Math.cos(angle)*off,angle,.77,.59,id,'悬臂招牌',.73,98);
          if(s===1){housing(p,.065,'#514c44');part(p,-.03,.40,-.039,.96,.055,.061,'#606866');}
          add(p);
        }
      }
      const prominent=shop.type==='mall'||shop.type==='xingjie',spacing=prominent?23:43;
      if((!prominent&&seed%6!==0)||anchors.some(p=>Math.hypot(p.x-shop.x,p.z-shop.z)<spacing))continue;
      const neighbor=shops.find(p=>p!==shop&&p.type===shop.type&&Math.abs(p.base-shop.base)<.30&&
        Math.cos(p.yaw-yaw)>.988&&Math.abs((p.x-shop.x)*shop.sin+(p.z-shop.z)*shop.cos)<.36&&
        Math.hypot(p.x-shop.x,p.z-shop.z)<(width+p.width)*.52+1.25);
      if(!neighbor)continue;
      anchors.push(shop);const x=(shop.x+neighbor.x)/2,z=(shop.z+neighbor.z)/2;
      const mall=shop.type==='mall',boardWidth=Math.min(mall?6.70:prominent?8:5.30,(width+neighbor.width)*.84);
      const height=boardWidth/(mall?3.95:prominent?3.35:2.70);
      const center=shop.base+shop.height+(mall?.77:1.05)+height*.5,yawNormal=mall?.26:.17;
      const display=mall||(prominent?(seed>>>3)%4!==0:(seed>>>4)%3===0);
      const lead=choose(prominent?8:5,x,z,seed),other=display?choose(5,x,z,seed>>>10,lead):lead;
      const p=graphic(x+shop.sin*yawNormal,center,z+shop.cos*yawNormal,yaw,boardWidth,height,lead,display?'商业电子屏':'墙面广告',display?1:.41,210,
        other,display?1+seed%15:0);
      housing(p,.16,'#3a4648');
      for(const side of [-1,1]){
        part(p,side*boardWidth*.36,-height*.51-.21,-.11,.10,.57,.24,'#747a73');
        part(p,side*boardWidth*.36,height*.5+.09,.11,.28,.10,.23,'#626963');
      }
      add(p);brands.push(p);
    }
  }
  function indoor(parent,x,y,z,yaw,w,h,id,lit=.85,alternate=id){
    const p=graphic(x,y,z,yaw,w,h,id,'室内灯片',lit,0,alternate,alternate===id?0:1+id%13);
    const object=new T.Mesh(faceGeometry(T,[p]),art.material);object.name=p.form+' · '+campaigns[id].title;parent.add(object);rooms.add(object);
    return object;
  }
  function foldedDisplay(points,bottom,top,id){
    const object=new T.Mesh(foldedDisplayGeometry(T,points,bottom,top,id),art.material);
    object.name='连续转角电子屏 · '+campaigns[id].title;scene.add(object);return object;
  }
  function refresh(x,z,overview,smooth){
    const mode=overview?'map':smooth?'walk':'detail';
    if(mode===oldMode&&Math.hypot(x-cx,z-cz)<4)return;
    oldMode=mode;cx=x;cz=z;const list=[];
    if(!overview){
      const radius=smooth?210:260;
      for(let a=Math.floor((x-radius)/CELL);a<=Math.floor((x+radius)/CELL);a++)for(let b=Math.floor((z-radius)/CELL);b<=Math.floor((z+radius)/CELL);b++){
        for(const p of buckets.get(spotKey(a,b))??[])if((x-p.x)**2+(z-p.z)**2<(p.range*(smooth?1:1.22))**2)list.push(p);
      }
    }
    if(list.length===previousList.length&&list.every((p,i)=>p===previousList[i]))return;
    previousList=list;selectedCount=list.length;spill.fill(list,ground);image.geometry.dispose();image.geometry=faceGeometry(T,list);image.visible=!!list.length;
    const count=list.reduce((total,p)=>total+p.frames.length,0);
    if(count&&(!frameMesh||frameMesh.instanceMatrix.count<count)){
      if(frameMesh){scene.remove(frameMesh);frameMesh.dispose();}
      frameMesh=new T.InstancedMesh(unit,metal,Math.max(128,count*2));frameMesh.frustumCulled=false;
      frameMesh.name='广告牌框与灯箱支架';frameMesh.receiveShadow=true;scene.add(frameMesh);
    }
    if(frameMesh){let i=0;for(const p of list)for(const [matrix,shade] of p.frames){
      frameMesh.setMatrixAt(i,matrix);frameMesh.setColorAt(i++,color.set(shade));}
      frameMesh.count=i;frameMesh.visible=i>0;frameMesh.instanceMatrix.needsUpdate=true;if(frameMesh.instanceColor)frameMesh.instanceColor.needsUpdate=true;}
  }
  return {art,sites,brands,rooms,replacements,shopfronts,streets,indoor,foldedDisplay,get visible(){return selectedCount;},
    update:refresh,setWeather:key=>{art.dark.value=DARK[key]??0;spill.weather.value=key==='rain'?1:0;
    spill.mesh.visible=art.dark.value>.25&&(spill.mesh.geometry.getAttribute('position')?.count??0)>0;}};
}
