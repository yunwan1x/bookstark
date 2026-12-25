import {precinct,heldPlot} from '../world/district-mods.js';
import {city,streetProfile,roadsideWidths} from '../core/city-kit.js';
import {roadLayout} from '../landmarks/swan/swan-streets.js';
import {bridgeLightSites,deckAt} from '../environment/bridge-weather.js';
import {pathLine} from '../landmarks/parks/feicui-lake.js';

const types={
  main:0,local:1,path:2,underpass:3,deck:4,head:5,tail:6,stall:7,
};
const skins={
  main:[38,47,0xffe5c0],local:[22,31,0xffce98],path:[16,22,0xffda9e],
  underpass:[17,29,0xe2eee8],deck:[33,40,0xffe9d2],stall:[8.2,9.7,0xffd78a],
};
const arterial=new Set(['trunk','primary','secondary','primary_link','secondary_link','tertiary']);
const local=new Set(['residential','unclassified','living_street','pedestrian']);
const roadTypes=new Set([...arterial,...local,'motorway','motorway_link','trunk_link','service']);
const grid=64,maxLights=16,maxFixtures=180;
const key=(x,z)=>Math.floor(x/grid)+','+Math.floor(z/grid);
const square=(x,z,u,v)=>(x-u)**2+(z-v)**2;
const clamp=x=>Math.max(0,Math.min(1,x));

export const lightUniforms={
  mzLightCount:{value:0},
  mzLightPose:{value:new Float32Array(maxLights*4)},
  mzLightData:{value:new Float32Array(maxLights*4)},
  mzLightNight:{value:0},
};

export function reflectTrafficSigns(shader){
  const chunk='#include <opaque_fragment>';
  Object.assign(shader.uniforms,lightUniforms);
  shader.fragmentShader=`
    uniform int mzLightCount;
    uniform float mzLightNight;
    uniform vec4 mzLightPose[${maxLights}],mzLightData[${maxLights}];
    float retroreflection(vec3 point){
      vec3 view=normalize(cameraPosition-point);
      vec3 face=normalize(cross(dFdx(point),dFdy(point)));
      float strength=0.;
      for(int i=0;i<${maxLights};i++){
        if(i>=mzLightCount)break;
        vec4 data=mzLightData[i],lamp=mzLightPose[i];
        if(data.z<4.5||data.z>5.5)continue;
        vec3 fromLamp=point-lamp.xyz;
        float distance2=dot(fromLamp,fromLamp);
        if(distance2>data.w*data.w)continue;
        vec2 axis=normalize(data.xy);
        float ahead=dot(fromLamp.xz,axis);
        if(ahead<.3)continue;
        float side=abs(dot(fromLamp.xz,vec2(axis.y,-axis.x)));
        float spread=1.25+ahead*.34;
        float across=1.-smoothstep(spread*.46,spread,side);
        float relativeHeight=fromLamp.y-ahead*(length(data.xy)-1.);
        float spill=1.-smoothstep(.55+ahead*.034,1.44+ahead*.10,relativeHeight);
        vec3 incident=-fromLamp*inversesqrt(max(distance2,.001));
        float facing=smoothstep(.08,.76,dot(face,incident));
        float nearViewer=smoothstep(.77,.995,dot(view,incident));
        float beamFade=1.-smoothstep(.46,1.,distance2/(data.w*data.w));
        strength+=lamp.w*across*spill*facing*nearViewer*beamFade*6.2/(distance2+14.);
      }
      return min(strength,1.65);
    }
  `+shader.fragmentShader.replace(chunk,`
    if(mzLightCount>0&&mzLightNight>.025){
      float reflected=retroreflection(districtSurfacePosition)*mzLightNight;
      float printed=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      float film=mix(.86,1.04,smoothstep(.13,.65,printed));
      outgoingLight+=diffuseColor.rgb*reflected*film*vec3(1.,.98,.93);
    }
  `+chunk);
}

export function lightSurfaces(shader,material){
  const chunk='#include <emissivemap_fragment>';
  if(!shader.fragmentShader.includes(chunk))return;
  const paving=shader.fragmentShader.includes('float puddled = wetness');
  const leaf=shader.fragmentShader.includes('uniform float mzFoliageDark');
  const bridge=material.defines?.MZ_BRIDGE_CONCRETE;
  Object.assign(shader.uniforms,lightUniforms);
  shader.fragmentShader=`
    uniform int mzLightCount;
    uniform vec4 mzLightPose[${maxLights}],mzLightData[${maxLights}];
    vec3 mzStreetLight(vec3 p,vec3 n,vec3 albedo,float wet){
      vec3 light=vec3(0.);
      vec3 view=normalize(cameraPosition-p+vec3(0.,.00001,0.));
      for(int i=0;i<${maxLights};i++){
        if(i>=mzLightCount)break;
        vec4 lamp=mzLightPose[i],data=mzLightData[i];
        vec3 delta=lamp.xyz-p;
        float flat2=dot(delta.xz,delta.xz);
        if(flat2>=data.w*data.w)continue;
        float kind=data.z,shape=1.;
        bool vehicle=kind>4.5&&kind<6.5;
        if(vehicle){
          float axisLength=length(data.xy);
          vec2 axis=data.xy/axisLength;
          float ahead=-dot(delta.xz,axis);
          float side=abs(dot(delta.xz,vec2(axis.y,-axis.x)));
          if(ahead<0.)continue;
          float spread=.64+ahead*(kind>5.5?.54:.26);
          shape=smoothstep(.10,1.7,ahead)*(1.-smoothstep(spread*.45,spread,side));
          shape*=smoothstep(-.36,.13,delta.y+ahead*(axisLength-1.019));
        ${bridge?`}else if(kind>2.5&&kind<3.5&&n.y<-.7&&delta.y<.10){
          shape=.24*(1.-smoothstep(.65,2.1,-delta.y))*step(p.y,data.x-.27);
        `:''}}else{
          if(delta.y<-.10||(kind>2.5&&kind<3.5&&p.y>data.x-.32)
             ||(kind>3.5&&kind<4.5&&p.y<data.x-.25))continue;
          shape=smoothstep(-.10,.70,delta.y);
        }
        if(shape<.004)continue;
        float d2=dot(delta,delta);
        vec3 incoming=delta*inversesqrt(max(.001,d2));
        float facing=dot(n,incoming);
        float diffuse=${leaf?'(.14+.62*abs(facing))':'max(0.,facing)'};
        if(vehicle)diffuse=max(0.,facing)*.73+max(0.,n.y)*.24;
        vec3 tint=kind<.5?vec3(1.,.79,.56):kind<1.5?vec3(1.,.64,.34):
          kind<2.5?vec3(1.,.72,.44):kind<3.5?vec3(.78,.91,1.):
          kind<5.5?vec3(1.,.90,.76):kind<6.5?vec3(1.,.040,.012):vec3(1.,.68,.39);
        float edge=1.-smoothstep(.23,1.,flat2/(data.w*data.w));
        float energy=lamp.w*shape*edge/(d2+(vehicle?2.6:7.));
        float shine=0.;
        if(wet>.01&&diffuse>.018){
          vec3 halfway=normalize(incoming+view+vec3(0.,.00001,0.));
          float lobe=pow(max(0.,dot(n,halfway)),mix(77.,24.,wet));
          float angle=1.-max(0.,dot(n,view));
          shine=wet*lobe*(.25+angle*angle*.72);
        }
        light+=min(energy,3.2)*tint*(albedo*diffuse+shine);
      }
      return light;
    }
  `+shader.fragmentShader.replace(chunk,chunk+`
    if(mzLightCount>0){
      vec3 streetNormal=normalize(normal*mat3(viewMatrix));
      totalEmissiveRadiance+=mzStreetLight(districtSurfacePosition,streetNormal,diffuseColor.rgb,${paving?'max(wetness*.67,puddled)':'0.'});
    }
  `);
}

// Spacing is measured along the street. A dual-arm fixture serves the
// carriageway and the pavement at two heights from one point in the verge.
export function lightingProfile(road){
  const {tags,type,width}=road,lanes=Number(tags.lanes)||Math.round(width/3.25);
  const divided=!!tags.divided,wide=lanes>=(divided?4:8)||width>=(divided?12:24);
  const mid=lanes>=(divided?2:4)||width>=(divided?6:12);
  const slow=type==='pedestrian'||type==='living_street'||type==='service';
  const bilateral=!divided&&(wide||mid&&width>=15);
  const spacing=slow?24:wide?36:bilateral||divided?32:mid?22:width<6.5?28:23;
  const height=slow?4.3:wide?11.2:mid?9.1:width>=7?7.5:5.6;
  return {height,spacing,dual:!slow&&!type.endsWith('_link')&&(wide||mid),
    mode:String(road.id).startsWith('yard-')?'yard':divided?'outer':bilateral?'paired':width<6.5||slow?'single':'alternate'};
}

function lightLayout(features,details,widthFor,ground,beamDepth,water,existing,trails,options){
  const {ways,free}=roadLayout(features,details,widthFor,roadTypes);
  const cells=new Map(),sites=[];
  function visit(x,z,d,callback){
    for(let a=Math.floor((x-d)/grid);a<=Math.floor((x+d)/grid);a++)
      for(let b=Math.floor((z-d)/grid);b<=Math.floor((z+d)/grid);b++)
        for(const site of cells.get(a+','+b)??[])callback(site);
  }
  function available(x,z,d,kind,y){
    let clear=true;
    visit(x,z,d,site=>{
      if(site.kind==='stall')return;
      if(kind==='underpass'||kind==='deck'){
        if(site.kind!==kind||Math.abs(site.y-y)>2.2)return;
      }else if(site.kind==='deck'||site.kind==='underpass')return;
      const base=site.base??site;
      if(square(x,z,base.x,base.z)<d*d)clear=false;
    });
    return clear;
  }
  function add(site){
    sites.push(site);
    const base=site.base??site,id=key(base.x,base.z);
    if(!cells.has(id))cells.set(id,[]);
    cells.get(id).push(site);
  }
  existing.forEach(add);
  for(const lamp of bridgeLightSites(ground,beamDepth)){
    if(available(lamp.x,lamp.z,12,lamp.kind,lamp.y))add(lamp);
  }
  function post(x,z,nx,nz,kind,spacing,form='lantern',profile){
    if(!free(x,z,.34)||water(x,z)||!available(x,z,spacing,kind))return false;
    const y=ground(x,z),span=deckAt(x,z);
    const rise=profile?.height??(kind==='main'?8.18:kind==='local'?6.06:4.10);
    if(span&&span.dist<span.a.w+1.5&&span.height-y>.8&&span.height-y<rise+2.2)return false;
    const reach=rise>10?2.8:kind==='main'?2.14:kind==='local'?1.15:.38,lx=x+nx*reach,lz=z+nz*reach;
    if((kind==='local'||kind==='path')&&!heldPlot(x-2,z-2,x+2,z+2))form=precinct(x,z).lamp;
    add({form,mode:profile?.mode,dual:profile?.dual,fixture:city.district(x,z).lamp,x:lx,y:y+rise,z:lz,base:{x,y,z},kind,yaw:Math.atan2(nx,nz),housing:true});
    return true;
  }
  // Keep continuity at cut points along the same named street. A reversed
  // polyline inherits both station and side in the reversed frame.
  const ends=new Map();
  const ordered=ways.filter(r=>arterial.has(r.type)||local.has(r.type)||r.type==='service'&&(r.tags.lit==='yes'||String(r.id).startsWith('yard-')));
  ordered.sort((a,b)=>Number(arterial.has(b.type))-Number(arterial.has(a.type)));
  for(const road of ordered){
    const {id,type,tags,width,segments}=road;
    const form=streetProfile(road).lamps;
    if(tags.tunnel==='yes'||tags.bridge==='yes'||['private','no'].includes(tags.access)||tags.lit==='no')continue;
    const kind=type==='pedestrian'||type==='service'?'path':arterial.has(type)?'main':'local';
    const profile=lightingProfile(road),spacing=profile.spacing;
    const length=segments.reduce((a,b)=>a+b.len,0);
    if(length<8)continue;
    const phase=[...String(road.name||id)].reduce((n,ch)=>(n*31+ch.charCodeAt(0))>>>0,0);
    const first=segments[0],last=segments.at(-1);
    const keyAt=(x,z)=>(road.name||id)+'/'+spacing+'/'+x.toFixed(1)+'/'+z.toFixed(1);
    const start=keyAt(first.x,first.z),end=keyAt(last.x+last.dx*last.len,last.z+last.dz*last.len);
    const forward=ends.get(start),reverse=ends.get(end);
    const station=forward??(reverse!=null?-reverse-length:phase%spacing);
    ends.set(start,-station);ends.set(end,station+length);
    let next=Math.ceil(station/spacing)*spacing-station,along=0;
    if(length<spacing&&forward==null&&reverse==null)next=length/2;
    const offset=Math.max(width*.5,2.1)+roadsideWidths(road).verge*.5+.32;
    for(const s of segments){
      while(next<along+s.len&&next<length){
        const at=next-along,px=s.x+s.dx*at,pz=s.z+s.dz*at;
        const parity=profile.mode==='single'||profile.mode==='yard'?phase:Math.round((next+station)/spacing);
        const side=profile.mode==='outer'?(tags.oneway==='-1'?1:-1):parity%2?1:-1;
        const sides=profile.mode==='outer'?[side]:[side,-side];
        for(const sign of sides){
          const sx=s.dz*sign,sz=-s.dx*sign,x=px+sx*offset,z=pz+sz*offset;
          if(options.blocked?.(x,z)||profile.mode==='yard'&&!options.yardClear(x,z))continue;
          const paired=profile.mode==='paired';
          if(post(x,z,-sx,-sz,kind,paired||profile.mode==='outer'?14:Math.min(17,spacing*.68),form,profile)&&!paired)break;
        }
        next+=spacing;
      }
      along+=s.len;
    }
  }
  for(const [coords,width,spacing] of trails){
    const route=pathLine(coords);
    if(route.length<23)continue;
    for(let d=Math.min(14,route.length*.36);d<route.length-5;d+=spacing){
      const [x,z,yaw]=route.at(d);
      for(const sign of [1,-1]){
        const nx=Math.cos(yaw)*sign,nz=-Math.sin(yaw)*sign,offset=width*.5+.72;
        if(post(x+nx*offset,z+nz*offset,-nx,-nz,'path',spacing*.71))break;
      }
    }
  }
  function combine(x,z,yaw,width){
    const floor=ground(x,z),span=deckAt(x,z,floor,true);
    if(span&&span.dist<span.a.w+3&&span.height-floor<13.5)return false;
    const move=[];
    let clear=true;
    visit(x,z,14,l=>{
      const p=l.base??l;
      if(l.kind==='deck'||l.kind==='underpass'||square(x,z,p.x,p.z)>=14**2)return;
      if(l.mode&&!l.combined)move.push(l);
      else clear=false;
    });
    if(!clear)return false;
    for(const l of move)l.obscuresSign=true;
    const nx=-Math.cos(yaw),nz=Math.sin(yaw),reach=Math.min(3.6,width*.38);
    add({form:'straight',mode:'combined',combined:true,fixture:city.district(x,z).lamp,
      x:x+nx*reach,y:floor+10.3,z:z+nz*reach,base:{x,y:floor,z},kind:'main',yaw:Math.atan2(nx,nz),housing:true});
    return true;
  }
  return {sites,visit,combine};
}

export function streetLighting(T,scene,features,details,widthFor,ground,beamDepth,water,glow,existing,trails,options={}){
  const {sites,visit,combine}=lightLayout(features,details,widthFor,ground,beamDepth,water,existing,trails,options);
  const group=new T.Group();group.name='道路、园路与高架照明';scene.add(group);
  const material=new T.MeshStandardMaterial({color:0x606963,roughness:.64,metalness:.37});
  const cover=new T.MeshBasicMaterial({color:0xd4d3c1});
  const aura=new T.MeshBasicMaterial({color:0xffffff,map:glow,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,opacity:.22,toneMapped:false});
  function batch(geo,mat,mult=1){
    const mesh=new T.InstancedMesh(geo,mat,maxFixtures*mult);
    mesh.frustumCulled=false;mesh.count=0;group.add(mesh);
    return mesh;
  }
  const post=batch(new T.CylinderGeometry(.050,.082,1,7),material);
  const brackets=batch(new T.BoxGeometry(1,1,1),material,3);
  const housing=batch(new T.BoxGeometry(1,1,1),material,3);
  const lenses=batch(new T.BoxGeometry(1,1,1),cover,3);
  const halos=batch(new T.PlaneGeometry(1,1),aura);
  const cursor=new T.Object3D(),colors=new Map();
  const white=new T.Color(0xffffff);
  for(const [kind,[,,color]] of Object.entries(skins))colors.set(kind,new T.Color(color));
  let chosen=[],lit=[],viewX=Infinity,viewZ=Infinity,viewY=Infinity,cap=0,brightness=0,wetness=0,used=0;
  const nearbyCars=[],emitters=[];
  const {mzLightCount:count,mzLightPose:pose,mzLightData:data}=lightUniforms;
  function matrix(mesh,index,x,y,z,w,h,d,yaw=0,tilt=0){
    cursor.position.set(x,y,z);cursor.rotation.set(tilt,yaw,0,'YXZ');
    cursor.scale.set(w,h,d);cursor.updateMatrix();mesh.setMatrixAt(index,cursor.matrix);
  }
  function uploadActiveInstances(attribute,count){
    if(!count)return;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0,count*attribute.itemSize);
    attribute.needsUpdate=true;
  }
  function prepareFixtures(x,y,z,limit){
    if(square(x,z,viewX,viewZ)<14**2&&Math.abs(y-viewY)<4&&limit===cap)return;
    viewX=x;viewY=y;viewZ=z;cap=limit;chosen=[];
    visit(x,z,325,site=>{
      const distance=square(x,z,site.x,site.z);
      if(!site.obscuresSign&&distance<325**2)chosen.push({site,distance});
    });
    chosen.sort((a,b)=>a.distance-b.distance);
    chosen=chosen.slice(0,limit).map(entry=>entry.site);
    let poles=0,boxes=0,arms=0;
    for(const lamp of chosen){
      if(!lamp.housing)continue;
      const {x,y,z,yaw,kind,base,fixture}=lamp;
      const thickness=fixture?.[2]??1,form=lamp.form??'straight';
      const fork=form==='fork',lantern=form==='lantern';
      if(base){
        const span=Math.hypot(x-base.x,z-base.z),rise=form==='swan'?Math.min(.95,span*.55):lantern?-.38:0;
        const dy=y-base.y-rise;
        const start=lamp.combined?7.06:0;
        matrix(post,poles++,base.x,base.y+(dy+start)*.5,base.z,thickness,dy-start,thickness);
        if(lamp.dual){
          const px=base.x-Math.sin(yaw)*1.32,pz=base.z-Math.cos(yaw)*1.32,h=base.y+5.05;
          matrix(brackets,arms++,(base.x+px)*.5,h-.06,(base.z+pz)*.5,.09,.12,1.4,yaw,.22);
          matrix(housing,boxes,px,h+.09,pz,.34,.13,.66,yaw);
          matrix(lenses,boxes,px,h+.018,pz,.29,.039,.57,yaw);
          lenses.setColorAt(boxes++,colors.get('local'));
        }
        const arm=(start,end)=>{
          matrix(brackets,arms++,(base.x+x)*.5,y+.086+(start+end)*.5,(base.z+z)*.5,.098*thickness,.122*thickness,
            Math.hypot(span,end-start)+.11,yaw,Math.atan2(start-end,span));
        };
        arm(-rise,lantern?.38:0);
        if(form==='truss')arm(-.87,0);
        if(fork)matrix(brackets,arms++,x,y+.13,z,1.31,.09,.12,yaw);
        if(lantern)matrix(brackets,arms++,x,y+.27,z,.068,.38,.068,yaw);
      }
      // Multiple heads share one lighting sample, including the reflected halo.
      const under=kind==='underpass',path=kind==='path',width=(under?.39:lantern?.37:path?.22:.35)*(fixture?.[0]??1),length=(under?1.08:lantern?.38:path?.42:.70)*(fixture?.[1]??1);
      for(const side of fork?[-.56,.56]:[0]){
        const X=x+side*Math.cos(yaw),Z=z-side*Math.sin(yaw);
        matrix(housing,boxes,X,y+.094,Z,width+.082,.147,length+.09,yaw);
        matrix(lenses,boxes,X,y+(lantern?-.15:.027),Z,width,lantern?.35:.042,length,yaw);
        lenses.setColorAt(boxes,colors.get(kind));boxes++;
      }
    }
    post.count=poles;brackets.count=arms;housing.count=lenses.count=boxes;
    for(const mesh of [post,brackets,housing,lenses])uploadActiveInstances(mesh.instanceMatrix,mesh.count);
    if(lenses.instanceColor)uploadActiveInstances(lenses.instanceColor,lenses.count);
  }
  function emit(x,y,z,power,axisX,axisZ,kind,range){
    if(power<.03||used>=maxLights||!Number.isFinite(x+y+z))return;
    const i=used++*4,code=types[kind];
    pose.value.set([x,y,z,power],i);data.value.set([axisX,axisZ,code,range],i);
    emitters.push(kind);
  }
  function lamps(camera,x,y,z){
    lit.length=0;
    const span=deckAt(x,z,y);
    const onDeck=span&&span.dist<span.a.w&&Math.abs(y-span.height)<.78;
    let haloCount=0;
    for(const site of chosen){
      if(site.active&&!site.active())continue;
      const {kind,floor}=site,under=kind==='underpass',d2=square(x,z,site.x,site.z);
      const strength=under?(.65+.35*brightness):brightness;
      if(site.halo!==false&&strength>.018&&d2<123**2){
        const radius=under||kind==='stall'?.76:kind==='path'?1.14:1.68;
        const scale=radius*(1+wetness*.29);
        cursor.position.set(site.x,site.y+.052,site.z);
        cursor.quaternion.copy(camera.quaternion);
        cursor.scale.set(scale,scale,1);cursor.updateMatrix();
        halos.setMatrixAt(haloCount,cursor.matrix);
        halos.setColorAt(haloCount++,colors.get(kind));
      }
      if(strength<.02||d2>148**2)continue;
      // The two surfaces of the viaduct use distinct lamps even when they share ground coordinates.
      if(under&&(y>floor-.42||onDeck&&y>floor-1.8)||kind==='deck'&&y<floor-1.8&&d2<48**2)continue;
      lit.push({site,strength,score:d2+Math.abs(site.y-y)*22});
    }
    halos.count=haloCount;
    if(haloCount){
      aura.opacity=.15+brightness*.16+wetness*.05;
      uploadActiveInstances(halos.instanceMatrix,haloCount);uploadActiveInstances(halos.instanceColor,haloCount);
    }
    lit.sort((a,b)=>a.score-b.score);
  }
  function addVehicle({x,y,z,heading,halfLength,braking,player,bus,grade=0,high=false},tail=true){
    const f=Math.sin(heading),s=Math.cos(heading);
    const strength=player?1:brightness;
    const rise=grade*halfLength,forward=1+grade+(high?.03:0),backward=1-grade;
    emit(x+f*halfLength,y+(bus?.86:.64)+rise,z+s*halfLength,(high?49:player?28:bus?26:18)*strength,f*forward,s*forward,'head',high?65:player?39:30);
    if(tail)emit(x-f*halfLength,y+.65-rise,z-s*halfLength,(braking?6.8:1.8)*strength,-f*backward,-s*backward,'tail',braking?12:7);
  }
  return {sites,emitters,combine,update(dt,camera,x,y,z,dark,wet,overview,smooth,player,traffic,regional,buses){
    used=0;emitters.length=0;
    group.visible=!overview;
    if(overview)return 0;
    const target=dark>.2?clamp((dark-.22)/.64):0;
    brightness+=(target-brightness)*(1-Math.exp(-dt*3.7));wetness=wet;
    lightUniforms.mzLightNight.value=brightness;
    cover.color.set(0xd4d3c1).lerp(white,brightness*.85);
    prepareFixtures(x,y,z,smooth?126:maxFixtures);
    lamps(camera,x,y,z);
    if(player)addVehicle(player);
    nearbyCars.length=0;
    function consider(p,braking,bus=false){
      if(!p||Math.abs(p.y-y)>3.3)return;
      const d=square(x,z,p.x,p.z);
      if(d<42**2)nearbyCars.push({p,braking,bus,d});
    }
    if(brightness>.075){
      for(const {actor,vehicle} of traffic)if(vehicle.visible||vehicle.userData.nearReplacement){
        consider(actor.position,actor.position?.braking??(actor.position?.speed??0)<.45);
      }
      for(const {pose,braking} of regional)consider(pose,braking);
      for(const {bus} of buses)consider(bus,bus.braking??bus.speed<.5,true);
      nearbyCars.sort((a,b)=>a.d-b.d);
      for(const {p,braking,bus} of nearbyCars.slice(0,smooth?2:3))addVehicle({...p,braking,bus},braking||wet>.2);
    }
    const budget=(smooth?11:maxLights)-used;
    const reserve=!smooth&&lit[0]?.site.dual?2:0;
    const limit=Math.min(lit.length,Math.max(3,budget-reserve));
    for(let i=0;i<limit;i++){
      const {site,strength}=lit[i],{x,y,z,kind,floor}=site,[power,range]=skins[kind];
      emit(x,y,z,power*strength,floor??0,0,kind,range);
      // Reserve the main beams first. A nearby low arm adds a warm pool
      // on the cycle track, subject to the existing GPU light budget.
      if(site.dual&&!smooth&&used+limit-i<=maxLights&&lit[i].score<1200){
        emit(site.base.x-Math.sin(site.yaw)*1.32,site.base.y+5.05,
          site.base.z-Math.cos(site.yaw)*1.32,13*strength,0,0,'local',18);
      }
    }
    return used;
  },render(renderer,camera,n){
    count.value=n;
    try{renderer.render(scene,camera);}finally{count.value=0;}
  }};
}
