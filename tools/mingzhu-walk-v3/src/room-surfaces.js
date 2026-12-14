import {applyFinish,interiorFinish,interiorContact} from './interior-finishes.js';

// Only the current suite owns the lighting uniforms. Maps and the few
// cushion profiles are shared by all suites, including mirrored rooms.
const shapes=new WeakMap();
function profiles(T){
 if(shapes.has(T))return shapes.get(T);
 function pad(radius,loft){
  const geo=new T.BoxGeometry(1,1,1,8,8,8);
  const {position:p,normal:n}=geo.attributes;
  const a=[0,0,0],v=[0,0,0],u=[0,0,0];
  for(let i=0;i<p.count;i++){
   const xyz=[p.getX(i),p.getY(i),p.getZ(i)];
   for(let j=0;j<3;j++){
    const r=radius[j],q=xyz[j]*8,side=Math.sign(q);
    a[j]=side*Math.min(Math.abs(q)/2,1)*(.5-r);
    v[j]=side*Math.max(0,Math.abs(q)-2)*.5;
   }
   const len=Math.hypot(...v);
   for(let j=0;j<3;j++)u[j]=a[j]+radius[j]*v[j]/len;
   const normal=v.map((x,k)=>x/radius[k]);
   if(loft){
    // Crown the middle of a soft furnishing while keeping the seam thin.
    const dx=Math.max(0,1-4*u[0]*u[0]),dz=Math.max(0,1-4*u[2]*u[2]);
    const h=1-loft*(1-dx*dz);
    normal[0]+=normal[1]*u[1]*8*u[0]*dz*loft/h;
    normal[2]+=normal[1]*u[1]*8*u[2]*dx*loft/h;
    normal[1]/=h;u[1]*=h;
   }
   p.setXYZ(i,...u);
   const size=Math.hypot(...normal);n.setXYZ(i,...normal.map(x=>x/size));
  }
  return geo;
 }
 const set={seat:pad([.089,.24,.081],.1),cushion:pad([.135,.37,.17],.58),
  quilt:pad([.045,.34,.046],.14),rim:new T.CylinderGeometry(.5,.5,1,40)};
 shapes.set(T,set);return set;
}

// Evaluate the sun patch on the floor in local metres. The window stops
// contributing at the first partition in its own half of the apartment.
const sunPatch=`
 float run=roomP.z+roomSize.y;
 float dist=roomP.x>0.?roomSize.w:roomSize.z;
 float spill=1.-smoothstep(dist-.35,dist+.02,run);
 float win=abs(roomP.x+run*.34)-roomLight.x;
 float beam=(1.-smoothstep(1.1,1.43,abs(win)))*smoothstep(.32,.81,run)
            *(1.-smoothstep(2.87,3.6,run));
 beam*=.27+.73*smoothstep(.015,.085,abs(abs(win)-.46));
 float falloff=exp(-run*.53);
 float bounce=spill*(falloff*.49+beam*.52);
 float base=min(roomSize.x-abs(roomP.x),roomSize.y-abs(roomP.z));
 float fade=smoothstep(0.,.48,base);
 outgoingLight*=.68+.24*fade;
 outgoingLight+=diffuseColor.rgb*vec3(1.,.93,.80)*roomLight.y*bounce;
`;
const walls=`
 float height=clamp(roomP.y,0.,3.17);
 float along=roomP.z-roomLight.z;
 float sides=smoothstep(roomSize.x-.29,roomSize.x-.13,abs(roomP.x));
 float edge=mix(roomSize.x-abs(roomP.x),roomSize.y-abs(roomP.z),sides);
 float ao=(.64+.36*smoothstep(0.,.71,height))*(.82+.18*smoothstep(0.,.33,3.17-height));
 ao*=.74+.26*smoothstep(0.,.58,edge);
 float d=roomP.z+roomSize.y;
 float bounce=exp(-max(0.,d)*.44)*roomLight.y;
 float down=3.1-height;
 float radius=.25+.42*down;
 float offset=abs(along)-1.28;
 float pool=exp(-2.*offset*offset/(radius*radius)-down*.86);
 float behind=sides*step(.5,roomP.x*roomLight.w);
 pool*=behind*smoothstep(0.,.22,down);
 ao*=1.-behind*.33*(1.-smoothstep(.59,1.37,height))*(1.-smoothstep(.93,1.68,abs(along)));
 outgoingLight*=ao*(.82+.16*smoothstep(.45,2.95,height));
 outgoingLight+=diffuseColor.rgb*(vec3(.25,.28,.32)*bounce+
  vec3(1.,.75,.44)*pool*(1.08-.38*roomLight.y));
`;
function illuminate(v,kind,role,uniforms){
 const m=applyFinish(v.T,v.material({}),kind);
 const base=m.onBeforeCompile,cache=m.customProgramCacheKey();
 m.customProgramCacheKey=()=>cache+'/room/'+role;
 m.onBeforeCompile=function(shader,renderer){
  base.call(this,shader,renderer);
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='varying vec3 roomP;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   vec4 roomLocal=vec4(transformed,1.);
   #ifdef USE_INSTANCING
    roomLocal=instanceMatrix*roomLocal;
   #endif
   roomP=(modelMatrix*roomLocal).xyz;
  `);
  shader.fragmentShader='varying vec3 roomP; uniform vec4 roomSize; uniform vec4 roomLight;\n'+shader.fragmentShader
   .replace('#include <opaque_fragment>',(role==='wall'?walls:sunPatch)+'\n#include <opaque_fragment>');
 };
 return m;
}

export function roomSurfaces(v,k,plan,suite,stage){
 const {T}=v,{W,D,zones}=plan,{decor}=suite;
 const lounge=zones.find(a=>a.type==='lounge');
 const depth=s=>{
  const first=zones.find(a=>a.side===s&&Math.abs(a.z-a.depth/2+D)<.015);
  return first?.depth??0;
 };
 const uniforms={
  roomSize:{value:[W,D,depth(-1),depth(1)]},
  roomLight:{value:[(W+(plan.aisle??.92))*.5,0,(lounge?.z??0)+.34,lounge?.side??0]}
 };
 const daylight=i=>{uniforms.roomLight.value[1]=[.48,1,.34,0][i]??.7;};
 daylight(stage);
 const shapes=profiles(T);
 const material=kind=>interiorFinish(T,kind);
 const finish=name=>(...a)=>k.finishBox(material(name),...a);
 const timber=finish('cabinetOak'),textile=material('fabric');
 const style=decor.floorMat==='wood_floor_deck'?'livingOak':decor.floorMat==='concrete_wall_004'?'warehouseResin':
  decor.floorMat==='marble_01'?'polishedLobbyStone':decor.floorMat==='floor_tiles_06'?'terrazzo':'porcelain';
 const floor=illuminate(v,style,'ground',uniforms);
 const plaster=illuminate(v,'paintedWall','wall',uniforms);
 const glow=v.material({color:0xffebbf},true);
 return {
  shade:(...a)=>k.finishBox(interiorContact(T),...a),
  floor,daylight,timber,clad:finish,wall:(...a)=>k.finishBox(plaster,...a),
  fabric:(...a)=>k.finishBox(textile,...a),
  soft:(name,...a)=>k.part(shapes[name],textile,...a),
  oval:(...a)=>k.part(shapes.rim,textile,...a),
  round:(...a)=>k.part(shapes.rim,material('cabinetOak'),...a),
  metal:finish('steel'),stone:finish('quartz'),tile:finish('wallTile'),
  glow:(...a)=>k.finishBox(glow,...a),
  wash:(...a)=>k.finishBox(material('glazedCeramic'),...a),
 };
}
