import {textureImage,paintTexture} from '../rendering/texture-image.js';
import {cityFinish} from '../rendering/city-surfaces.js';
import {cartoonRig,createResidentIndexOwner} from './cartoon-mesh.js';
import {alternateResidentFace,residentProfiles,residentFaceVariants,residentAtlasColumns,residentAtlasRows,residentPatterns,residentSelector,swimmerProfiles} from './cartoon-population.js';

const TAU=Math.PI*2;
const sin=Math.sin,cos=Math.cos;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,f)=>a+(b-a)*f;
const smooth=(a,b,v)=>{const f=clamp((v-a)/(b-a));return f*f*(3-2*f);};
const wrap=v=>v-Math.floor(v);
export const residentSpriteHeight=2.02;
const jointNames=['torso','head','armL','forearmL','armR','forearmR','thighL','shinL','footL','thighR','shinR','footR','eyeL','eyeR'];
const parents=[-1,0,0,2,0,4,-1,6,7,-1,9,10,1,1];

function strideLength(speed=1.5){
  return mix(1.04,1.56,smooth(1.70,4.7,speed));
}

export function advanceGait(state,time,x,z,motion,scale=1){
  const dt=time-(state.time??time),travel=Math.hypot(x-(state.x??x),z-(state.z??z));
  state.time=time;state.x=x;state.z=z;
  state.stride??=0;state.walk??=0;state.speed??=0;
  if(dt>0&&dt<.32&&travel<dt*8+.20){
    const measured=travel/(dt*scale);
    const target=motion*smooth(.09,.64,measured);
    state.walk+=(target-state.walk)*(1-Math.exp(-dt*(target>state.walk?13:9)));
    state.speed+=(measured-state.speed)*(1-Math.exp(-dt*12));
    if(target>.02)state.stride=wrap(state.stride+travel/(scale*strideLength(state.speed)*Math.max(.35,state.walk)));
  }else if(dt>=.32||dt<0||travel>.20){
    state.walk=0;state.speed=0;
  }
  return {time,stride:state.stride,walk:state.walk,speed:state.speed};
}

function poseAvatar(rig,model,seed,{time=0,stride=0,walk=0,speed=1.5}){
  const motion=clamp(walk),run=smooth(1.70,4.70,speed)*motion,idle=1-motion;
  const phase=wrap(stride),stance=mix(.60,.46,run),length=strideLength(speed)*motion*model.stride;
  const breathe=sin(time*1.83+seed),rock=cos(TAU*phase*2);
  const hip=model.rest[6][1],knee=model.rest[7][1],ankle=model.rest[8][1];
  const upperLeg=hip-knee,calf=knee-ankle;
  const dip=motion*(.048-.011*rock-.012*run)*model.stride,pelvis=hip-dip;
  rig.torso.position.y=model.rest[0][1]-dip;
  rig.torso.rotation.set(.012*breathe*idle+.024*motion+.078*run,
    motion*.041*cos(TAU*phase)+idle*.033*sin(time*.50+seed),.017*idle*sin(time*.59+seed)+.021*motion*sin(TAU*phase));
  rig.head.rotation.set(-.52*rig.torso.rotation.x-.011*sin(time*.91+seed),
    idle*.155*sin(time*.47+seed)-rig.torso.rotation.y*.57,.011*idle*sin(time*.75+seed));
  const glance=.087*idle*sin(time*.66+seed*.47),lookUp=.041*sin(time*.51+seed);
  rig.eyeL.rotation.set(lookUp,glance+.013,0);
  rig.eyeR.rotation.set(lookUp,glance-.013,0);
  for(const [i,suffix] of ['L','R'].entries()){
    const v=wrap(phase+i*.5),swing=clamp((v-stance)/(1-stance));
    const heel=v<stance?.125*(1-smooth(0,.12,v)):.0;
    const toe=v<stance?.24*smooth(.40,stance,v):.24*(1-smooth(0,.28,swing));
    const ankleTilt=motion*(toe-heel-.13*smooth(.66,1,swing));
    const lift=sin(Math.PI*swing)**1.58*(.079*motion+.064*run)*model.stride;
    const forward=length*(v<=stance?stance*.5-v:stance*(smooth(0,1,swing)-.50));
    const down=pelvis-ankle-lift-Math.max(.13*sin(ankleTilt),-.062*sin(ankleTilt),0);
    const span=Math.min(upperLeg+calf,Math.hypot(forward,down));
    const hipAngle=Math.acos(clamp((upperLeg**2+span**2-calf**2)/(2*upperLeg*span),-1,1));
    const kneeAngle=Math.acos(clamp((span**2-upperLeg**2-calf**2)/(2*upperLeg*calf),-1,1));
    const upper=Math.atan2(-forward,down)-hipAngle,lower=kneeAngle;
    const hip=rig['thigh'+suffix],shin=rig['shin'+suffix],foot=rig['foot'+suffix];
    hip.position.y=pelvis;hip.rotation.set(upper,0,0);
    shin.rotation.set(lower,0,0);foot.rotation.set(ankleTilt-upper-lower,0,0);
    const swingArm=cos(TAU*v-.25);
    rig['arm'+suffix].rotation.set(swingArm*(.32*motion+.21*run)-.02+idle*.024*breathe,0,(i?1:-1)*(.078+.027*motion));
    rig['forearm'+suffix].rotation.set(-.09-.12*motion-.42*run+.045*swingArm,0,0);
  }
}

// Solve both arm joints toward the point held by the palm.
export function characterReach(T){
  const axis=new T.Vector3(),bend=new T.Vector3(),elbow=new T.Vector3(),lower=new T.Vector3();
  const local=new T.Vector3(),restAxis=new T.Vector3(),direction=new T.Vector3();
  let inverse;
  return (rig,side,target)=>{
    const upper=rig['arm'+side],forearm=rig['forearm'+side];
    upper.parent.worldToLocal(local.copy(target));local.sub(upper.position);
    const arm=side==='L'?0:1,[a,b]=rig.reach[arm];
    const span=clamp(local.length(),.06,a+b-.004);
    axis.copy(local).normalize();
    bend.set(side==='L'?-.32:.32,0,1);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
    const along=(a*a-b*b+span*span)/(2*span);
    elbow.copy(axis).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
    upper.quaternion.setFromUnitVectors(restAxis.copy(forearm.position).normalize(),direction.copy(elbow).normalize());
    (inverse??=upper.quaternion.clone()).copy(upper.quaternion).invert();
    lower.copy(axis).multiplyScalar(span).sub(elbow).applyQuaternion(inverse).normalize();
    forearm.quaternion.setFromUnitVectors(restAxis.fromArray(rig.palms[arm]).normalize(),lower);
  };
}

function photoAtlas(T,filename,name){
  const canvas=document.createElement('canvas'),texture=new T.CanvasTexture(canvas);
  texture.name=name;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const image=textureImage();image.src=new URL('./assets/'+filename,import.meta.url).href;
  const ready=image.decode().then(()=>paintTexture(texture,image));
  return {texture,ready};
}

export function createCharacterFactory(T,{faceRandom=Math.random,bagRandom=Math.random}={}){
  const distance=photoAtlas(T,'character-distance.webp','动画居民 · 同模渲染的远景贴图');
  const fabric=photoAtlas(T,'character-cloth.webp','动画居民 · 棉布与针织');
  const looks=residentProfiles.map(look=>Array.from({length:residentFaceVariants},(_,i)=>alternateResidentFace(look,i)));
  const select=residentSelector(bagRandom),faceOrder=residentProfiles.map(()=>Math.floor(faceRandom()*residentFaceVariants)),models=new Map();
  const variants=new Map(),materials=new Map();
  const modelKeyFor=look=>look===residentProfiles[look.design]||look.cut==='swim'?look.design:look.faceIdentity;
  const makeResidentMesh=createResidentIndexOwner(T);
  function materialFor(look,model){
    const code=look.pattern;
    const key=code?look.design:-1;
    if(materials.has(key))return materials.get(key);
    const material=cityFinish(new T.MeshPhysicalMaterial({map:fabric.texture,vertexColors:true,roughness:.72,metalness:0,
      envMapIntensity:.91,side:T.DoubleSide,clearcoat:.82,clearcoatRoughness:.087}),'fabric');
    material.name='动画人物 · 衣料、眼睛与发型';
    material.customProgramCacheKey=()=>`cartoon-residents-prints-v5`;
    const lower=model.project(0,look.skirt?(look.long?.329:.509):model.shapeRest[6][1]+.014,0)[1];
    const printCenter=model.project(0,1.158,0);
    const printLocation={value:[code,lower,printCenter[1],model.stride]};
    const printInk={value:new T.Color(look.lining)};
    material.onBeforeCompile=shader=>{
      shader.uniforms.mzPrint=printLocation;shader.uniforms.mzPrintInk=printInk;
      shader.vertexShader='attribute float residentSurface; attribute vec3 eyeUV; varying float mzSurface; varying vec3 mzEye,mzFabricPoint;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmzSurface=residentSurface; mzEye=eyeUV; mzFabricPoint=position;');
      shader.fragmentShader=`varying float mzSurface; varying vec3 mzEye,mzFabricPoint;
        uniform vec4 mzPrint; uniform vec3 mzPrintInk;\n`+
        shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        // Prints follow the garment's rest coordinates as the joints move.
        if(mzPrint.x>.5&&mzSurface>1.85&&mzSurface<2.15&&mzFabricPoint.y>mzPrint.y){
          float around=atan(mzFabricPoint.x,mzFabricPoint.z+.0001);
          vec2 cloth=vec2(around*.183,mzFabricPoint.y/mzPrint.w);
          vec2 q=cloth*vec2(12.,14.),edge=max(fwidth(q),vec2(.018));
          vec2 cell=abs(fract(q)-.5);
          float ink=0.;
          if(mzPrint.x<1.5){
            ink=.63*(1.-smoothstep(.105-edge.y,.105+edge.y,cell.y));
          }else if(mzPrint.x<2.5){
            vec2 line=1.-smoothstep(vec2(.115)-edge,vec2(.115)+edge,cell);
            ink=(line.x+line.y)*.28+line.x*line.y*.29;
          }else if(mzPrint.x<3.5){
            float radius=length(cell);ink=.80*(1.-smoothstep(.164-length(edge),.164+length(edge),radius));
          }else if(mzPrint.x<4.5){
            vec2 mark=vec2(mzFabricPoint.x,(mzFabricPoint.y-mzPrint.z))/mzPrint.w;
            float crest=abs(mark.y-.023+abs(mark.x)*.63);
            float second=abs(mark.y+.006+abs(mark.x)*.39);
            ink=.86*(1.-smoothstep(.05,.06,abs(mark.x)))*max(1.-smoothstep(.004,.008,crest),1.-smoothstep(.0025,.007,second));
            ink*=smoothstep(.044,.081,mzFabricPoint.z/mzPrint.w);
          }else if(mzPrint.x<5.5){
            vec2 diamond=abs(fract(cloth*vec2(6.1,8.2))-.5);
            float line=abs(diamond.x+diamond.y-.46);
            ink=.69*(1.-smoothstep(.034,.067,line))+.19*(1.-smoothstep(.37,.43,diamond.x+diamond.y));
          }else{
            vec2 petal=fract(q)-.5;
            float angle=atan(petal.y,petal.x+.0001),radius=length(petal),flower=.171+.056*cos(angle*5.);
            ink=.69*(1.-smoothstep(flower-length(edge)*.74,flower+length(edge)*.74,radius));
          }
          float detail=1.-smoothstep(.18,.62,max(edge.x,edge.y));
          diffuseColor.rgb=mix(diffuseColor.rgb,mzPrintInk*.87,clamp(ink*detail,0.,1.));
        }
        float eyeLight=0.;
        if(mzSurface>3.5){
          float tone=floor(mzEye.z*.5),aperture=mzEye.z-2.*tone;
          float r=length(mzEye.xy);
          float edge=max(.016,fwidth(r));
          float inside=1.-smoothstep(.96-edge,1.+edge,r);
          vec3 brown=mix(vec3(.084,.037,.028),vec3(.22,.110,.052),clamp(tone/3.,0.,1.));
          vec3 iris=mix(brown,vec3(.038,.017,.013),smoothstep(.65,1.,r));
          iris*=1.02-.11*smoothstep(-.66,.04,mzEye.y);
          iris=mix(vec3(.008,.012,.017),iris,smoothstep(.55-edge,.57+edge,r));
          diffuseColor.rgb*=1.-.14*smoothstep(.4,.98,aperture);
          diffuseColor.rgb=mix(diffuseColor.rgb,iris,inside);
          float lid=smoothstep(.89,.996,aperture)*smoothstep(-.025,.29,mzEye.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.069,.034,.029),lid*.64);
          float catchlight=length((mzEye.xy-vec2(-.29,.33))/vec2(.174,.215));
          float bounce=length((mzEye.xy-vec2(.30,-.25))/vec2(.078,.092));
          eyeLight=max(1.-smoothstep(.78,1.18,catchlight),.49*(1.-smoothstep(.81,1.19,bounce)))*inside;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.97,.94),eyeLight);
        }
        `)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(mzSurface>3.5)roughnessFactor=.22;
        else if(mzSurface>2.5)roughnessFactor=.37;
        else if(mzSurface>.5&&mzSurface<1.5)roughnessFactor=.63;
        `).replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
        material.clearcoat*=mzSurface>3.5?.73:mzSurface>2.5?.19:0.;
        #endif
        `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec3 bounce=mzSurface>.5&&mzSurface<1.5?vec3(.123,.080,.049):vec3(.033);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*bounce;
        totalEmissiveRadiance+=vec3(.11,.113,.122)*eyeLight;
        `);
    };
    materials.set(key,material);
    return material;
  }
  const spriteMaterial=new T.MeshStandardMaterial({map:distance.texture,alphaTest:.47,roughness:.94,
    envMapIntensity:.59,side:T.DoubleSide});
  spriteMaterial.name='街区远景人物 · 同一套立体人物';
  const proxies=residentProfiles.map((_,index)=>{
    const column=index%residentAtlasColumns,firstRow=2*Math.floor(index/residentAtlasColumns);
    function cutout(row){
      const geometry=new T.PlaneGeometry(residentSpriteHeight/2,residentSpriteHeight),uv=geometry.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,(column+mix(.009,.991,uv.getX(i)))/residentAtlasColumns,
        (residentAtlasRows-1-row+mix(.004,.996,uv.getY(i)))/residentAtlasRows);
      return geometry;
    }
    return {front:cutout(firstRow),back:cutout(firstRow+1),material:spriteMaterial,center:residentSpriteHeight/2};
  });
  let serial=0;
  const pendingGeometry=new T.BufferGeometry();
  const create=(look,street)=>{
    const identity=street?.localPose??serial++,{design,faceIdentity,gender,child,age,hair,cut,palette,pattern,skin,physique,heightFactor}=look;
    // Close-range geometry is shared by face and outfit. The distant sprite is shared by outfit.
    const modelKey=modelKeyFor(look);
    if(!models.has(modelKey))models.set(modelKey,cartoonRig(look));
    const model=models.get(modelKey),group=new T.Group();
    group.name='人物 · '+look.name;
    group.userData.mzPortrait=Object.freeze({id:faceIdentity,design,gender,child,age,years:look.years,hair,cut,palette,pattern:residentPatterns[pattern],skin,physique,heightFactor});
    group.userData.mzModel=design;
    const material=materialFor(look,model),base=modelKey*2;
    const shape=close=>{
      const key=base+Number(close);
      if(!variants.has(key)){
        const peers=(looks[design]??[]).map(other=>variants.get(modelKeyFor(other)*2+Number(close))).filter(Boolean);
        variants.set(key,makeResidentMesh(look,model,close?.88:.59,peers));
      }
      return variants.get(key);
    };
    const mesh=new T.SkinnedMesh(pendingGeometry,material);
    // The rig can animate offscreen. Build each face and outfit's vertex data
    // on the first frame that actually draws it.
    let geometry;
    Object.defineProperty(mesh,'geometry',{
      configurable:true,enumerable:true,
      get(){return geometry??=shape(false);},
      set(value){geometry=value;},
    });
    mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.91,0),1.76);
    let close=false;
    mesh.onBeforeRender=(_renderer,_scene,camera)=>{
      const here=mesh.matrixWorld.elements,eye=camera.matrixWorld.elements;
      const dx=here[12]-eye[12],dy=here[13]+.89-eye[13],dz=here[14]-eye[14];
      const next=dx*dx+dy*dy+dz*dz<(close?6.2:5.0)**2;
      if(next!==close){close=next;mesh.geometry=shape(close);}
    };
    mesh.name='人物表面';mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
    const bones=[],rig={reach:model.reach,palms:model.palms};
    for(const [i,name] of jointNames.entries()){
      const parent=parents[i],joint=new T.Bone(),p=model.rest[i];joint.name=name;
      if(parent<0){joint.position.set(...p);mesh.add(joint);}
      else{
        const base=model.rest[parent];joint.position.set(p[0]-base[0],p[1]-base[1],p[2]-base[2]);
        bones[parent].add(joint);
      }
      bones.push(joint);rig[name]=joint;
    }
    group.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));
    let poseIdentity=identity;
    const pose=state=>poseAvatar(rig,model,poseIdentity*.713,state);
    pose({time:0});group.userData.releaseBones=()=>mesh.skeleton.dispose();
    const body={group,rig,pose,stride:model.stride,proxy:proxies[design]};
    if(street)body.beginLocalPose=local=>{
      const prev=[poseIdentity,close,geometry];
      poseIdentity=local;close=false;geometry=undefined;
      return ()=>{[poseIdentity,close,geometry]=prev;};
    };
    return body;
  };
  const avatar=(style=0,child=false,role)=>{
    // Authored, unnamed local walkers use the existing base rig and atlas.
    // Explicit identity leaves the ordinary bag, faces and pose serial alone.
    if(role==='campusWalker'){
      const look=Number.isInteger(style?.catalogue)?residentProfiles[style.catalogue]:null;
      if(!look||look.age!==style.age||!['child','teen','adult'].includes(look.age)||
         !Number.isSafeInteger(style.localPose)||style.localPose<0)return null;
      return create(look,style);
    }
    if(role==='swimmer')return create(swimmerProfiles[(Math.trunc(style)>>>0)%swimmerProfiles.length]);
    if(role==='rider'&&Number.isInteger(style?.rider)){
      const {design}=select(style,child,role);
      return create(looks[design][style.rider%residentFaceVariants]);
    }
    if((role==='staff'||role==='adult')&&Number.isInteger(style?.staff)){
      const choice=select(style,child,role);
      return create(looks[choice.design][(style.staff>>>8)%residentFaceVariants],style.streetSlot?style:undefined);
    }
    const wardrobe=Number.isFinite(style)?((Math.trunc(style)%4)+4)%4:style;
    const look=select(wardrobe,child,role),{design}=look;
    const variant=faceOrder[design];
    faceOrder[design]=(variant+1)%residentFaceVariants;
    // Consume the same draw and face rotation as a random visitor. Pin only
    // the two featured adults, not the next people drawn from the city pool.
    if(role==='adult'&&Number.isInteger(style?.catalogue)){
      const pinned=residentProfiles[style.catalogue];
      if(pinned?.age==='adult')return create(pinned);
    }
    return create(looks[design][variant]);
  };
  avatar.fromDesign=(index,variant=0)=>create(looks[index][Number(variant)]);
  avatar.ready=Promise.all([distance.ready,fabric.ready]);
  return avatar;
}
