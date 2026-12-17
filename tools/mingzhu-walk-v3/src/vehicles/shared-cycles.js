import {cycleBays,cycleHubs,connectionBays} from './cycle-bays.js';
import {personalFrame} from './two-wheel.js';
export {cyclePaint,cycles as cycleStyles,parcelShift,residentRide,rideProfile,cycleShift} from './mobility-kit.js';
import {cycles as catalog,baySpec,cyclePaint,cycleTrim,badgeRows} from './mobility-kit.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';

// Within a trim all coats share the same position, normal, UV and index
// buffers. Only the painted panels change. Leave tyre, chrome and decals alone.
const painted=new WeakMap();
export function cycleModel(T,electric,paint,coarse,moving=false,spec=null){
  if(!spec?.civil)return buildCycle(T,electric,paint,coarse,moving,spec);
  if(!painted.has(T))painted.set(T,new Map());
  const cache=painted.get(T),key=spec.shape+'-'+Number(coarse)+'-'+Number(moving);
  if(!cache.has(key)){
    const primary=catalog[spec.shape];
    cache.set(key,{parts:buildCycle(T,electric,primary.paint,coarse,moving,primary),coats:new Map()});
  }
  const {parts,coats}=cache.get(key);
  if(spec.id===spec.shape)return parts;
  if(!coats.has(spec.id)){
    const paint=new T.Color(spec.paint);
    const tint=src=>{
      if(!src.userData.panels.length)return src;
      const geo=new T.BufferGeometry(),colors=src.attributes.color.clone();
      for(const i of src.userData.panels)colors.setXYZ(i,paint.r,paint.g,paint.b);
      for(const k of ['normal','position','uv'])geo.setAttribute(k,src.attributes[k]);
      geo.setIndex(src.index);geo.setAttribute('color',colors);
      geo.boundingSphere=src.boundingSphere;
      return geo;
    };
    coats.set(spec.id,moving?Object.fromEntries(Object.entries(parts).map(([k,p])=>[k,{center:p.center,geometry:tint(p.geometry)}])):tint(parts));
  }
  return coats.get(spec.id);
}

function buildCycle(T,electric,paint,coarse,moving,spec){
  const boxGeom=new T.BoxGeometry(1,1,1),round=new T.CylinderGeometry(.5,.5,1,coarse?6:8);
  const oval=new T.SphereGeometry(.5,coarse?7:12,coarse?4:6),pose=new T.Object3D();
  const parts=new Map(),pieces=new Set([boxGeom,round,oval]);
  const sticker=new T.PlaneGeometry(1,1);pieces.add(sticker);
  let component='frame';
  const badge=spec?.tile??spec?.id;
  function part(name){component=moving?name:'frame';}
  function add(g,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(rx,ry,rz,'YXZ');pose.updateMatrix();
    const geo=g.clone().applyMatrix4(pose.matrix),pos=geo.attributes.position,normal=geo.attributes.normal;
    if(!parts.has(component))parts.set(component,{positions:[],normals:[],colors:[],uv:[],faces:[],panels:[]});
    const {positions,normals,colors,uv,faces,panels}=parts.get(component),start=positions.length/3;
    const tone=new T.Color(color);
    for(const i of geo.index.array)faces.push(start+i);
    for(let j=0;j<pos.count;j++){
      if(spec?.civil&&color===paint)panels.push(start+j);
      if(g===sticker){
        const u=(badge%4+(geo.attributes.uv.getX(j)*.94+.03))/4;
        const v=1-(Math.floor(badge/4)+.88-geo.attributes.uv.getY(j)*.76)/badgeRows;
        uv.push(u,v);
      }else uv.push(.5,.5/badgeRows);
      positions.push(pos.getX(j),pos.getY(j),pos.getZ(j));normals.push(normal.getX(j),normal.getY(j),normal.getZ(j));colors.push(tone.r,tone.g,tone.b);
    }
    geo.dispose();
  }
  const box=(...v)=>add(boxGeom,...v),bulb=(...v)=>add(oval,...v);
  function rod(color,x,y,z,X,Y,Z,d){
    const dx=X-x,dy=Y-y,dz=Z-z,len=Math.hypot(dx,dy,dz);
    add(round,color,(x+X)/2,(y+Y)/2,(z+Z)/2,d,len,d,Math.acos(dy/len),Math.atan2(dx,dz));
  }
  const dark='#2d3436',steel='#aeb9b6',rubber='#333636',base=spec?.base??(electric?.595:.548);
  const tyreSize=spec?.tyre??(electric?.064:.034),axle=spec?.radius??(electric?.299:.354),r=axle-tyreSize;
  function rim(radius,thick,span=Math.PI*2){
    const ring=new T.TorusGeometry(radius,thick,coarse?4:6,coarse?12:22,span);pieces.add(ring);return ring;
  }
  const tyre=rim(r,tyreSize),alloy=rim(r-tyreSize*.86,spec?.athletic?.013:.018);
  const guard=spec?.athletic?null:rim(axle+.021,.014,Math.PI*.89);
  const whitewall=['classic','retro'].includes(spec?.frame)?rim(r,.009):null;
  for(const side of [-1,1]){
    const z=base*side,y=axle;
    part(side<0?'rear':'front');
    if(spec?.trike&&side<0){
      for(const s of [-1,1]){
        add(tyre,rubber,s*.48,y,z,1,1,1.46,0,Math.PI/2);
        add(alloy,steel,s*.48,y,z,1,1,1,0,Math.PI/2);
        rod(steel,s*.43,y,z,s*.55,y,z,.35);
      }
      part('frame');continue;
    }
    add(tyre,rubber,0,y,z,1,1,electric?1.32:1,0,Math.PI/2);
    add(alloy,spec?.athletic?dark:electric||spec?.civil?steel:paint,0,y,z,1,1,1,0,Math.PI/2);
    if(whitewall&&!coarse)for(const k of [-1,1])add(whitewall,'#f2e3c0',k*tyreSize*(electric?1.31:.989),y,z,1,1,1,0,Math.PI/2);

    rod(steel,-.062,y,z,.062,y,z,electric?.19:.078);
    if(!coarse)for(let j=0;j<(electric?5:8);j++){
      const a=(Math.PI*j)/(electric?5:8);
      rod(electric?'#83908e':'#aab3ae',0,y+Math.cos(a)*(r-.045),z+Math.sin(a)*(r-.045),0,
        y-Math.cos(a)*(r-.045),z-Math.sin(a)*(r-.045),electric?.041:.010);
    }
    part('frame');
    if(guard)add(guard,electric?paint:'#6a7773',0,y,z,1,1,electric?4.3:2.35,0,Math.PI/2,.16);
  }
  const decal=(x,y,z,w,h,yaw,tilt=0)=>add(sticker,'#ffffff',x,y,z,w,h,1,0,yaw,tilt);
  if(spec?.civil)personalFrame(spec,{box,rod,bulb,part,decal},coarse,moving);
  else {
  if(electric){
    // Step-through chassis, under-seat battery, leg shield and rubber footboard.
    box(paint,0,.405,-.02,.31,.135,.79);box(dark,0,.485,.06,.29,.033,.55);
    bulb(paint,0,.59,-.39,.40,.50,.68);bulb(dark,0,.811,-.40,.38,.15,.53);
    box('#535d59',0,.65,-.41,.375,.18,.33);
    if(spec?.frame!=='open')bulb(paint,0,.65,.39,.37,.57,.21,-.20);
    if(!spec||spec.trike){bulb(paint,0,.94,.48,.32,.26,.22);bulb('#ece5c8',0,.96,.577,.18,.093,.041);}
    bulb('#ba4c3f',0,.72,-.70,.15,.074,.034);
    for(const dx of [-.22,.22]){
      rod(steel,dx*.6,.98,.46,dx,1.20,.48,.016);bulb(dark,dx,1.20,.47,.092,.057,.036);
    }
    rod(dark,-.16,.56,-.46,-.16,.295,-.59,.052);
    if(moving){
      for(let z=-.15;z<.32;z+=.065)box('#444d4b',0,.505,z,.273,.009,.013);
      box('#41484b',0,1.056,.400,.122,.024,.102,-.36);
      box('#a5c1bb',0,1.07,.395,.092,.004,.068,-.36);
      for(const s of [-1,1]){
        bulb('#e7b46b',s*.127,.944,.554,.043,.047,.034);
        rod('#5d6563',s*.232,1.048,.365,s*.145,1.038,.421,.011);
      }
      box('#aba48d',0,.629,-.734,.143,.056,.014);
    }
  }else{
    // Open step-through frame and rear-wheel horseshoe lock.
    for(const side of [-1,1]){
      const x=side*.065;
      rod(paint,x,.35,-base,x,.30,-.04,.030);
      rod(paint,x,.35,-base,0,.70,-.23,.027);
    }
    rod(paint,0,.31,-.04,0,.77,-.24,.058);
    rod(paint,0,.34,-.04,0,.47,.21,.072);rod(paint,0,.47,.21,0,.78,.40,.074);
    rod(steel,0,.69,-.22,0,.88,-.26,.045);bulb(dark,0,.896,-.27,.23,.09,.265);
    bulb('#555f59',0,.58,-.50,.10,.19,.16);
    box('#7c8c81',.081,.36,-.285,.046,.09,.47,-.07);
    part('crank');
    for(const s of [-1,1]){
      rod(steel,0,.345,-.055,s*.111,.345+s*.092,-.055,.023);
      box(dark,s*.142,.345+s*.092,-.055,.095,.025,.079);
    }
    part('frame');
    bulb('#c45242',0,.70,-.65,.080,.041,.034);
  }
  const headY=electric?.98:.99;
  for(const dx of [-.077,.077])rod(electric?steel:paint,dx,r+.043,base,dx*.62,.78,.40,electric?.045:.035);
  rod(steel,0,.75,.40,0,headY+.045,.39,.036);
  for(const s of [-1,1]){
    rod(steel,0,headY+.04,.39,s*.23,headY+.070,.32,.025);
    rod(dark,s*.16,headY+.066,.34,s*.27,headY+.076,.31,.037);
  }
  const height=electric?.85:.825;
  if(spec?.frame!=='open'&&!spec?.trike){
  box(dark,0,height-.12,.62,.33,.024,.26);
  if(coarse)box('#52625d',0,height-.02,.72,.33,.17,.052);
  else{
    for(const y of [height-.07,height+.07])for(const s of [-1,1]){
      rod(dark,s*.18,y,.47,s*.18,y,.77,.014);rod(dark,-.18,y,.62+s*.15,.18,y,.62+s*.15,.015);
    }
    for(let j=-2;j<=2;j++)rod('#57605b',j*.077,height-.12,.73,j*.087,height+.073,.77,.012);
    for(const s of [-1,1])for(const z of [.49,.63,.76])rod(dark,s*.152,height-.12,z,s*.18,height+.07,z,.012);
    if(!moving)rod(dark,-.085,.33,-.18,-.18,.035,-.28,.021);
  }
  box(paint,0,height-.005,.774,.25,.097,.014);
  for(let i=0;i<3;i++)box('#ecedda',-.071+i*.057,height-.006,.784,.032,.055,.008,0,0,-.25);
  if(electric&&!moving&&(!spec||spec.fit==='helmet')){bulb(paint,0,height+.035,.62,.24,.17,.21);box('#394248',0,height+.027,.713,.18,.058,.031);}
  }
  if(spec)cycleTrim(spec,{box,rod,bulb,decal},coarse);
  }
  const meshes={};
  for(const [name,{positions,normals,colors,uv,faces,panels}] of parts){
    const geometry=new T.BufferGeometry();geometry.setIndex(faces);
    if(spec?.civil)geometry.userData.panels=new Uint16Array(panels);
    for(const [key,data] of [['position',positions],['normal',normals],['color',colors]])geometry.setAttribute(key,new T.Float32BufferAttribute(data,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if(spec?.trike&&name==='rear')geometry.translate(0,0,-.365);
    if(spec?.child)geometry.scale(.72,.69,.68);
    const center=name==='front'?[0,axle,base]:name==='rear'?[0,axle,-base]:
      name==='crank'?[0,.345,-.055]:[0,0,0];
    if(spec?.trike&&name==='rear')center[2]-=.365;
    geometry.translate(-center[0],-center[1],-center[2]);geometry.computeBoundingSphere();
    meshes[name]={geometry,center};
  }
  for(const g of pieces)g.dispose();
  return moving?meshes:meshes.frame.geometry;
}

function pavingMaterial(T){
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d');g.fillStyle='#9a978e';g.fillRect(0,0,256,256);
  const swatches=['#c6c1b3','#c1bcaf','#bcb8ae','#c2bfb4','#b8b7ab'];
  for(let row=0;row<8;row++)for(let col=-1;col<5;col++){
    const x=col*64+(row%2)*32,y=row*32;
    g.fillStyle=swatches[(col+7*row+10)%5];g.fillRect(x+1,y+1,62,30);
    g.fillStyle='#d2cec3';g.fillRect(x+2,y+1,60,1);
  }
  let seed=611;
  const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<7200;i++){g.fillStyle=i%2?'#514b3b13':'#f8efde20';g.fillRect(noise()*256,noise()*256,1+noise(),1);}
  const texture=new T.CanvasTexture(c);texture.wrapS=texture.wrapT=1000;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return new T.MeshStandardMaterial({map:texture,roughness:.93});
}
const padHeight=.241;
function paving(T,site,base,ground){
  const half=site.span/2+.26,depth=1.27,tiles=Math.ceil(half*2/1.1);
  const points=[],uv=[],indices=[];
  for(let i=0;i<=tiles;i++){
    const u=-half+i*(half*2/tiles);
    for(const v of [-depth,0,depth]){
      points.push(u,ground(...site.world(u,v))-base+padHeight,v);uv.push(u/1.54,v/1.54);
    }
    if(i)for(let k=0;k<2;k++){const j=(i-1)*3+k;indices.push(j,j+1,j+3,j+3,j+1,j+4);}
  }
  function curb(a,b){
    const start=points.length/3;
    for(const [index,drop] of [[a,0],[b,0],[a,.25],[b,.25]]){
      points.push(points[index*3],points[index*3+1]-drop,points[index*3+2]);
      uv.push(index===a?0:.8,drop);
    }
    indices.push(start,start+1,start+2,start+2,start+1,start+3);
  }
  for(let i=0;i<tiles;i++){curb(i*3,(i+1)*3);curb((i+1)*3+2,i*3+2);}
  for(let i=0;i<2;i++){curb(i+1,i);curb(tiles*3+i,tiles*3+i+1);}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

export function createSharedCycles({T,scene,ground,register,materials,fleetSeed=0,zoneAt=()=>undefined}){
  const templates=new Map(),material=cyclePaint(T);
  const pose=new T.Object3D(),paint=new T.MeshStandardMaterial({color:0xd5d4bb,roughness:.94});
  const paver=pavingMaterial(T),contact=materials.shadow.clone();contact.opacity=.33;
  let frames=0;
  function setAway(cycle,away){
    cycle.away=away;
    cycle.enable?.(!away);
    for(const {mesh,index,matrix} of cycle.instances){
      pose.matrix.copy(matrix);
      if(away)pose.matrix.elements[13]-=900;
      mesh.setMatrixAt(index,pose.matrix);
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  function bind(cycle,mesh,index){
    cycle.instances.push({mesh,index,matrix:pose.matrix.clone()});
  }
  const sites=cycleBays.concat(connectionBays).map(([x,z,yaw,capacity,anchor,kind,zone],id)=>{
    zone??=zoneAt(x,z);
    const spec=baySpec(id,capacity,anchor,kind,zone,fleetSeed);
    const {pitch,span}=spec,count=spec.types.length;
    const cs=Math.cos(yaw),sn=Math.sin(yaw);
    const world=(u,v)=>[x+cs*u+sn*v,z-sn*u+cs*v];
    const cycles=Array.from({length:count},(_,i)=>{
      const type=spec.types[i],style=catalog[type],offset=(i-(count-1)/2)*pitch;
      const empty=Boolean(anchor&&spec.rent>=5&&(i===spec.rent-1||i===0&&spec.rent>=7));
      const angle=(((i*7+id)%9)-4)*(anchor?.025:.006);
      const forward=anchor?(((i*3+id)%7)-3)*.047:(i%2?-.105:.105);
      const [cx,cz]=world(offset,forward);
      const bike={key:id+"-"+i,identity:empty?null:id+"-"+i,type,style,offset,forward,angle,height:ground(cx,cz),away:empty,empty,instances:[],
        x:cx,z:cz,heading:yaw+angle,level:padHeight,electric:style.electric,color:style.paint};
      bike.setAway=away=>setAway(bike,away);
      bike.returnSlot=(x,z)=>freeSlot(bike,x,z);
      bike.returnAt=slot=>move(bike,slot);
      register(cx,cz,style.child?.245:style.civil?.32:.285,style.child?.584:style.civil?style.base+style.radius:.86,style.child?.77:1.16,0,yaw+angle,enable=>{bike.enable=enable;if(bike.away)enable(false);});
      return bike;
    });
    return {id,x,z,yaw,count,span,pitch,cs,sn,world,cycles,kind,zone,anchor,spec};
  });
  // A held or temporarily parked bike keeps its home slot reserved. Empty
  // slots can only accept a matching chassis and paint, so switching sites
  // does not change the model, brand, or fleet inventory.
  function move(from,to){
    if(!to||!from.identity||from.style.private||from.type!==to.type||(!to.empty&&from!==to))return false;
    if(from!==to){
      to.identity=from.identity;from.identity=null;
      from.empty=true;setAway(from,true);
    }
    to.empty=false;setAway(to,false);return true;
  }
  function freeSlot(from,x,z){
    if(Math.hypot(x-from.x,z-from.z)<2.8)return from;
    let best,limit=3.4;
    for(const s of sites){
      if(Math.abs(x-s.x)>s.span/2+4||Math.abs(z-s.z)>s.span/2+4)continue;
      for(const c of s.cycles)if(c.empty&&c.type===from.type){
        const gap=Math.hypot(c.x-x,c.z-z);
        if(gap<limit){best=c;limit=gap;}
      }
    }
    return best;
  }
  // Simulate transfers only beyond the visible range, once on each change
  // of shift. No additions or deletions. Do not move the last bike of a kind.
  let lastShift=-1;
  function rebalance(minute,x,z){
    const shift=minute<390||minute>=1110?0:minute<590?1:minute<980?2:3;
    if(lastShift===shift)return 0;
    lastShift=shift;
    const inbound=[[],[],[],[]],outbound=[[],[],[],[]];
    for(const s of sites){
      if(!s.anchor||Math.hypot(x-s.x,z-s.z)<128)continue;
      const commuter=s.zone==='home'||s.zone==='mixed'&&s.spec.seed%2===0;
      const collect=shift===1?commuter:shift===3?!commuter:(s.spec.seed+shift)%3===0;
      for(const c of s.cycles){
        if(c.style.private)continue;
        if(collect&&c.empty)inbound[c.type].push(c);
        if(!collect&&!c.away&&s.cycles.some(d=>d!==c&&d.type===c.type&&!d.away))
          if(!outbound[c.type].length||outbound[c.type].at(-1).bay!==s)outbound[c.type].push({bay:s,c});
      }
    }
    let moved=0;
    for(let id=0;id<4;id++)for(const to of inbound[id]){
      const options=outbound[id];
      let nearest=-1,gap=4000;
      for(let i=0;i<options.length;i++){
        const c=options[i].c,d=Math.hypot(c.x-to.x,c.z-to.z);
        if(d<gap){gap=d;nearest=i;}
      }
      if(nearest>=0&&move(options.splice(nearest,1)[0].c,to))moved++;
    }
    return moved;
  }
  function markings(s,root,y){
    const k=landmarkKit(T,materials,root,(u,v)=>ground(...s.world(u,v))-y+padHeight);
    const shared=s.spec.rent*s.pitch,personal=s.span-shared,divider=shared-s.span*.5;
    for(const [x,width,tint] of [[-personal*.5,shared,'#2d9189'],[shared*.5,personal,'#b08748']]){
      k.box(x,.013,1.014,width-.03,.012,.12,tint);
      k.box(x,.013,-1.019,width-.03,.012,.078,tint);
    }
    k.box(divider,.014,0,.045,.015,1.94,'#efedd6');
    for(const c of s.cycles){
      k.box(c.offset,.032,-.767,.39,.068,.095,'#757d7b');
      k.box(c.offset,.07,-.767,.178,.009,.071,'#e2d69e');
    }
    k.finish();
  }
  function make(s,coarse){
    const root=new T.Group();root.name='共享停车区 · '+s.id;const y=ground(s.x,s.z);
    root.position.set(s.x,y,s.z);root.rotation.y=s.yaw;
    const pad=new T.Mesh(paving(T,s,y,ground),paver);
    pad.receiveShadow=true;root.add(pad);
    if(!coarse)markings(s,root,y);
    if(!coarse){
      const shadows=new T.InstancedMesh(materials.flat,contact,s.count);shadows.renderOrder=3;
      s.cycles.forEach((c,i)=>{pose.position.set(c.offset,c.height-y+padHeight+.007,c.forward);
        pose.rotation.set(0,c.angle,0);pose.scale.set(.86,1,1.8);pose.updateMatrix();shadows.setMatrixAt(i,pose.matrix);bind(c,shadows,i);});
      shadows.computeBoundingSphere();root.add(shadows);
    }
    for(const type of new Set(s.cycles.map(c=>c.type))){
      const key=type+'-'+Number(coarse);if(!templates.has(key))templates.set(key,cycleModel(T,catalog[type].electric,catalog[type].paint,coarse,false,catalog[type]));
      const group=s.cycles.filter(c=>c.type===type),mesh=new T.InstancedMesh(templates.get(key),material,group.length);
      for(const [i,c] of group.entries()){
        pose.rotation.set(0,c.angle,-.027,'YXZ');pose.scale.setScalar(1);pose.position.set(c.offset,c.height-y+padHeight,c.forward);
        pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);bind(c,mesh,i);
      }
      mesh.castShadow=!coarse;mesh.receiveShadow=true;mesh.computeBoundingSphere();root.add(mesh);
    }
    const len=s.span+.30;
    const stripes=new T.InstancedMesh(materials.unit,paint,8);
    let n=0;
    for(const a of [-1,1])for(const b of [-1,1]){
      for(const [u,v,w,d] of [[a*(len/2-.32),b*1.07,.64,.053],[a*len/2,b*.86,.053,.44]]){
        pose.rotation.set(0,0,0);pose.position.set(u,ground(...s.world(u,v))-y+padHeight+.009,v);pose.scale.set(w,.009,d);pose.updateMatrix();stripes.setMatrixAt(n++,pose.matrix);
      }
    }
    stripes.computeBoundingSphere();root.add(stripes);scene.add(root);
    for(const cycle of s.cycles)if(cycle.away)setAway(cycle,true);
    return root;
  }
  const hubs=cycleHubs.map(([name,id,side])=>{
    const s=sites[id],p=s.world(-4.6*side,4.4);
    return {name,key:'sharedCycles'+id,spawn:[...p,Math.atan2(s.x-p[0],s.z-p[1])]};
  });
  let lastX=Infinity,lastZ=Infinity,lastOverview;
  function unload(s,which){
    const root=s[which];scene.remove(root);
    for(const c of s.cycles)c.instances=c.instances.filter(row=>row.mesh.parent!==root);
    root.children.forEach(o=>o.isInstancedMesh?o.dispose():o.geometry.dispose());
    s[which]=null;
  }
  return {sites,hubs,rebalance,closest(x,z,level,collect){
    if(Math.abs(level)>.62)return null;
    let best=null,limit=1.85**2;
    for(const site of sites){
      if(Math.abs(x-site.x)>site.span/2+2.28||Math.abs(z-site.z)>site.span/2+2.28)continue;
      for(const cycle of site.cycles){
        if(cycle.away||cycle.style.private)continue;
        const distance=(x-cycle.x)**2+(z-cycle.z)**2;
        if(distance<1.85**2)collect?.(cycle);
        if(distance<limit){best=cycle;limit=distance;}
      }
    }
    return best;
  },update(x,z,overview,minute=720){
    rebalance(minute,x,z);
    if(overview===lastOverview&&Math.hypot(lastX-x,lastZ-z)<2.8&&++frames%25!==0)return;
    lastX=x;lastZ=z;lastOverview=overview;
    for(const s of sites){
      if(Math.abs(x-s.x)>176||Math.abs(z-s.z)>176){
        if(s.near)unload(s,'near');if(s.far)unload(s,'far');continue;
      }
      const dist=Math.hypot(x-s.x,z-s.z),near=!overview&&dist<43,far=!overview&&!near&&dist<102;
      if(near)s.near??=make(s,false);if(far)s.far??=make(s,true);
      if(s.near)s.near.visible=near;if(s.far)s.far.visible=far;
    }
  }};
}
