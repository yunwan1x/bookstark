import {recordBridge} from './elevated-guide.js';
import {noteDeck} from '../environment/bridge-weather.js';
import {cityFinish} from '../rendering/city-surfaces.js';
import {waterState} from './road-water.js';

const piers=[];

export function bridgeGeometry(T,unit,taper){
  const marked=(mesh,finish)=>{mesh.userData={...mesh.userData,bridgeSurface:finish};return mesh;};
  marked(taper,'concrete');
  return {unit,concrete:marked(unit.clone(),'concrete'),
    asphalt:marked(unit.clone(),'asphalt'),pipe:marked(new T.CylinderGeometry(.5,.5,1,8),'galvanized')};
}

export function bridgeMaterial(T,finish){
  const material=cityFinish(new T.MeshStandardMaterial({roughness:finish==='galvanized'?.59:.91,
    metalness:finish==='galvanized'?.32:0}),finish);
  material.name='桥梁 · '+({concrete:'清水混凝土',asphalt:'沥青铺装',galvanized:'排水与金属构件'}[finish]);
  if(finish==='concrete')material.defines.MZ_BRIDGE_CONCRETE=1;
  if(finish==='asphalt')material.defines.MZ_BRIDGE_ASPHALT=1;
  return material;
}

export function applyBridgeFinish(shader,material){
  const color='#include <color_fragment>',rough='#include <roughnessmap_fragment>';
  if(material.defines?.MZ_BRIDGE_ASPHALT){
    shader.uniforms.bridgeRain=waterState.open;
    shader.fragmentShader='uniform float bridgeRain;\n'+shader.fragmentShader.replace(color,color+`
      vec2 street=mat2(.94,.34,-.34,.94)*districtSurfacePosition.xz;
      float dampPattern=sin(street.x*1.39+sin(street.y*.73))*sin(street.y*.93)*.32+sin(street.x*.63+street.y*.37)*.31;
      float wetness=bridgeRain;
      float puddled = wetness*smoothstep(.13,.54,dampPattern)*.76;
      diffuseColor.rgb*=1.-wetness*.18-puddled*.21;
    `).replace(rough,rough+'\nroughnessFactor=mix(roughnessFactor,.23,wetness*.55+puddled*.37);');
  }
  if(!material.defines?.MZ_BRIDGE_CONCRETE)return;
  shader.vertexShader='varying vec3 bridgeMetres;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    bridgeMetres=position;
    #ifdef USE_INSTANCING
      bridgeMetres*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    #endif
  `);
  shader.fragmentShader='varying vec3 bridgeMetres;\n'+shader.fragmentShader.replace(color,color+`
    vec3 localFace=abs(cross(dFdx(bridgeMetres),dFdy(bridgeMetres)));
    bool soffit=localFace.y>max(localFace.x,localFace.z);
    vec2 form=soffit?bridgeMetres.xz:vec2(localFace.x>localFace.z?bridgeMetres.z:bridgeMetres.x,bridgeMetres.y);
    vec2 pixel=max(fwidth(form),vec2(.001));
    float formDetail=1.-smoothstep(.025,.14,max(pixel.x,pixel.y));
    vec2 boards=soffit?vec2(1.62,2.70):vec2(1.21,1.47);
    vec2 fromJoint=abs(fract((form+.117)/boards+.5)-.5)*boards;
    vec2 join=1.-smoothstep(vec2(.008),vec2(.023)+pixel,fromJoint);
    float holes=1.-smoothstep(.020,.047+max(pixel.x,pixel.y),length(fromJoint-vec2(.17,.23)));
    float stain=sin(form.x*14.2+sin(form.x*4.61+form.y*.42)*2.8)*sin(form.x*4.77-.74);
    float drainage=sin(form.x*3.92+form.y*.18)*cos(form.y*.34+form.x*8.1);
    diffuseColor.rgb*=1.-formDetail*(max(join.x,join.y)*.22+holes*.29)
      -smoothstep(.38,.95,stain)*mix(.126,.053,float(soffit))-.047*drainage;
  `);
}

export function bridgeDeck(q,ground,geometry,s,u,width,along,len,yaw,pitch,main,type,beam,viaduct,id,lanes){
  recordBridge(id,type,s,u,width,lanes);
  // The two ends of this surveyed ramp are surfaced by the toll plaza fan.
  if(id==='107183491'&&Math.min(s.x,u.x)>693||id==='114289532'&&Math.min(s.x,u.x)>676)return true;
  const {unit,asphalt,concrete}=geometry;
  if(main||viaduct)noteDeck(s,u,width,along,len,ground,main,id);
  const height=ground(s.x,s.z)+s.rise,rise=ground(u.x,u.z)+u.rise-height;
  const dx=(u.x-s.x)/len,dz=(u.z-s.z)/len;
  function part(at,side,dy,w,h,d,color,shape=unit){
    const t=(at-along)/len,x=s.x+dx*t*len+dz*side,z=s.z+dz*t*len-dx*side;
    q(x,height+rise*t+dy-ground(x,z),z,w,h,d,color,yaw,shape,pitch);
  }
  const middle=along+len*.5;
  const slabLength=Math.hypot(len,rise)+.12;
  part(middle,0,.057,width-.22,.022,slabLength,0x5e6160,asphalt);
  const clearance=Math.min(s.rise,u.rise)-beam;
  if(clearance>4.65){
    // The webs stay outside the existing central girder and below the road surface.
    for(const side of [-1,1]){
      const edge=side*(width*.5-.45);
      part(middle,edge,-.44,.43,.36,slabLength,0x8d9089,concrete);
      part(middle,edge,-.627,.26,.043,slabLength,0x727b73,concrete);
      part(middle,edge+side*.31,-.276,.095,.112,slabLength,0xa6a9a1,concrete);
    }
  }
  const visit=(spacing,offset,fn)=>{for(let a=Math.ceil((along-offset)/spacing)*spacing+offset;a<along+len-.0001;a+=spacing)fn(a);};
  visit(37,11,a=>{
    for(const off of [-.17,.17])part(a+off,0,.074,width-.58,.025,.071,0x686c68);
    part(a,0,.073,width-.58,.026,.18,0x494e4e);
    if(clearance>4.65)part(a,0,-.426,width-.46,.065,.096,0x636c65);
  });
  visit(13,4,a=>{for(const side of [-1,1]){
    const w=side*(width*.50-.277);
    part(a,w,.42,.055,.17,.27,0x4e5556);part(a,w-side*.033,.43,.023,.103,.17,side<0?0xe3c88d:0xdfc5aa);
    if(Math.floor(a/13)%3===1){part(a,side*(width/2-.50),.084,.33,.021,.53,0x565e60);
      for(const dz of [-.16,-.055,.055,.16])part(a+dz,side*(width/2-.50),.097,.25,.010,.040,0x343b3d);}
  }});
}
export function bridgePier(q,geometry,x,z,height,yaw,name){
  const {concrete,pipe}=geometry;
  q(x,height*.5,z,1.35,height,1.35,0x9b9e94,0,concrete);
  if(height<2.65)return;
  q(x,.079,z,1.52,.18,1.52,0x85877a,0,concrete);
  q(x,height-.17,z,1.50,.16,1.43,0x838b82,yaw,concrete);
  const pipeX=x+.77,pipeZ=z+.43;
  q(pipeX,height*.5,pipeZ,.124,height-.42,.124,0x828c87,0,pipe);
  q(pipeX+.074,.22,pipeZ,.124,.225,.124,0x828c87,Math.PI/2,pipe,Math.PI/2);
  for(let y=.57;y<height-.28;y+=1.05){
    q(pipeX,y,pipeZ,.172,.074,.172,0x5d6b62,0,pipe);
    q(x+.702,y,pipeZ,.098,.085,.059,0x667267);
  }
  piers.push({x,z,yaw:Math.round(yaw/(Math.PI/2))*Math.PI/2,name:name||'高架匝道'});
}

export function bridgePlaques(T,scene,ground){
  const root=new T.Group();root.name='高架桥 · 桥墩编号和反光警示';scene.add(root);
  const columns=8,w=128,h=64;
  const labels=[...new Set(piers.map(p=>p.name))],digits=labels.length+1;
  const labelSlots=new Map(labels.map((name,i)=>[name,i+1]));
  const canvas=document.createElement('canvas');canvas.width=w*columns;
  canvas.height=h*Math.ceil((digits+10)/columns);
  const ctx=canvas.getContext('2d'),chunks=new Map(),counters=new Map();
  ctx.fillStyle='#c59c48';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#373932';
  for(let x=-h;x<w;x+=35){
    ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+15,0);ctx.lineTo(x+h+15,h);ctx.lineTo(x+h,h);ctx.closePath();ctx.fill();
  }
  for(const [name,tile] of labelSlots){
    const x=tile%columns*w,y=Math.floor(tile/columns)*h;
    ctx.fillStyle='#d8dece';ctx.fillRect(x,y,w,h);
    ctx.fillStyle='#375b59';ctx.fillRect(x+2,y+2,w-4,h-4);
    ctx.fillStyle='#edf0dc';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.font='bold 16px sans-serif';
    ctx.fillText(name,x+w/2,y+22,w-17);
    ctx.font='bold 23px sans-serif';ctx.fillText('P-',x+31,y+51);
    for(const dx of [7,w-7])for(const dy of [8,h-8])ctx.fillRect(x+dx-1,y+dy-1,2,2);
  }
  for(let digit=0;digit<10;digit++){
    const slot=digits+digit,x=slot%columns*w,y=Math.floor(slot/columns)*h;
    ctx.fillStyle='#375b59';ctx.fillRect(x,y,w,h);
    ctx.save();ctx.translate(x+w/2,y+h/2);ctx.scale(3.06,1);
    ctx.fillStyle='#edf0dc';ctx.textBaseline='middle';ctx.font='bold 47px sans-serif';ctx.fillText(digit,0,0);ctx.restore();
  }
  for(const p of piers){
    const code=(counters.get(p.name)??0)+1;counters.set(p.name,code);
    const index=String(code).padStart(3,'0'),cell=Math.floor(p.x/180)+','+Math.floor(p.z/180);
    if(!chunks.has(cell))chunks.set(cell,{positions:[],uv:[]});
    const data=chunks.get(cell),floor=ground(p.x,p.z);
    function panel(yaw,at,width,height,pattern,offset=0,front=.679){
      const sx=Math.sin(yaw),sz=Math.cos(yaw);
      const left=pattern%columns*w,top=Math.floor(pattern/columns)*h;
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        const across=offset+(u-.5)*width;
        data.positions.push(p.x+sx*front+sz*across,floor+at+(v-.5)*height,p.z+sz*front-sx*across);
        data.uv.push((left+2+u*(w-4))/canvas.width,1-(top+h-2-v*(h-4))/canvas.height);
      }
    }
    for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])panel(yaw,.58,1.276,.65,0);
    for(const yaw of [p.yaw,p.yaw+Math.PI]){
      panel(yaw,1.63,.55,.276,labelSlots.get(p.name));
      for(let i=0;i<index.length;i++)panel(yaw,1.594,.071,.140,digits+Number(index[i]),.078+(i-(index.length-1)*.5)*.073,.682);
    }
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  map.name='桥墩编号与斜纹反光带';
  const material=cityFinish(new T.MeshStandardMaterial({map,roughness:.68}),'sign');
  for(const {positions,uv} of chunks.values()){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;root.add(mesh);
  }
  root.userData.pierCount=piers.length;
  root.userData.routes=Object.fromEntries(counters);
  return root;
}
