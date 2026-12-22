import {seasonUniform} from '../world/district-mods.js';
import {cityFinish} from '../rendering/city-surfaces.js';
import {atmosphere} from '../environment/atmosphere.js';
import {gardenBarriers} from './road-clearance.js';
import {city,streetProfile,hefei,roadsideWidths} from '../core/city-kit.js';
import {textureImage,paintTexture} from '../rendering/texture-image.js';
// Road axes in this map describe carriageways. On divided streets, the
// median is the space BETWEEN the two paved envelopes, not either axis.
const avenue=new Set(['motorway','trunk','primary','secondary','tertiary']);
const key=(x,z)=>Math.floor(x/48)+','+Math.floor(z/48);
const rnd=i=>((Math.imul(i,1664525)+1013904223)>>>0)/4294967296;
const directed=r=>r.tags.oneway==='-1'?-1:['yes','1','true'].includes(r.tags.oneway)?1:0;
const eligible=r=>(r.tags.frontage||avenue.has(r.type)||r.type==='residential'||r.type==='unclassified')&&
  r.width>=4.8&&r.tags.tunnel!=='yes'&&r.tags.bridge!=='yes'&&r.tags.junction!=='roundabout';
function point(s,d,w){
  return [s.x+s.dx*d+s.dz*w,s.z+s.dz*d-s.dx*w];
}

// Clip only a median rail crossing a hand-painted walk. Keep both usable
// ends; the same resulting pieces feed the mesh and the collision index.
function addMedianRail(items,p,s,c,walks){
  const half=p.length*.5;
  for(const walk of walks){
    const x=p.x-walk.x,z=p.z-walk.z,across=s*walk.dz-c*walk.dx;
    if(Math.abs(across)<.95)continue;
    const mid=(z*walk.dx-x*walk.dz)/across;
    // Allow for the visible foot of the end post, not just the rail centre.
    const gap=(walk.half+.08)/Math.abs(across);
    if(Math.abs(mid)>=half+gap)continue;
    const along=(x+s*mid)*walk.dx+(z+c*mid)*walk.dz;
    if(along<0||along>walk.length)continue;
    for(const [lo,hi] of [[-half,mid-gap],[mid+gap,half]]){
      if(hi-lo<.32)continue;
      const d=(lo+hi)*.5;
      items.push({...p,x:p.x+s*d,z:p.z+c*d,length:hi-lo});
    }
    return;
  }
  items.push(p);
}

export function roadsidePlan(layout,features,arrivals,water,lanes,walks=[]){
  const {around,distance,free}=layout,keep=new Map();
  function reserve(x,z,r){
    const id=key(x,z);let list=keep.get(id);
    if(!list)keep.set(id,list=[]);
    list.push([x,z,r*r]);
  }
  for(const [x,z] of arrivals)reserve(x,z,5.6);
  for(const [kind,,,type,level,path] of features){
    if(kind!=='road'||level!==0||!['footway','cycleway','steps','pedestrian','path'].includes(type))continue;
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i],n=Math.ceil(Math.hypot(u-x,v-z)/3.4);
      for(let j=0;j<=n;j++)reserve(x+(u-x)*j/(n||1),z+(v-z)*j/(n||1),2.15);
    }
  }
  function reserved(x,z){
    // Only query each intersecting cell once, even on long dense footways.
    const right=Math.floor((x+6)/48),bottom=Math.floor((z+6)/48);
    for(let i=Math.floor((x-6)/48);i<=right;i++)for(let j=Math.floor((z-6)/48);j<=bottom;j++){
      const list=keep.get(i+','+j);
      if(!list)continue;
      for(const [u,v,r2] of list)if((x-u)**2+(z-v)**2<r2)return true;
    }
    return false;
  }
  function crossing(s,x,z,margin){
    for(const other of around(x,z)){
      if(!other.road||other===s)continue;
      if(Math.abs(other.dx*s.dx+other.dz*s.dz)>.9)continue;
      if(distance(other,x,z)<other.road.width*.5+margin)return true;
    }
    return false;
  }
  function opposite(s,x,z){
    const r=s.road,dir=directed(r);
    if(!dir||!avenue.has(r.type))return;
    let best;
    for(const other of around(x,z)){
      const b=other.road;
      if(!b||b===r||!eligible(b)||!avenue.has(b.type)||r.name&&b.name&&b.name!==r.name)continue;
      if((s.dx*other.dx+s.dz*other.dz)*dir*directed(b)>-.974)continue;
      const dx=other.x-x,dz=other.z-z,run=-dx*other.dx-dz*other.dz;
      if(run<-.3||run>other.len+.3)continue;
      const side=dx*s.dz-dz*s.dx,space=Math.abs(side)-(r.width+b.width)*.5;
      if(space<-.05||space>14||best&&space>=best.gap)continue;
      best={gap:space,sign:Math.sign(side),other};
    }
    return best;
  }
  // Retain breaks at crossings, turns, driveways, bus stops, and surface doors.
  function section(s,d,length,side,width,kind,seed,median){
    const [x,z]=point(s,d,side),margin=kind==='rail'?.155:width*.5+.065;
    if(lanes?.occupied(x,z,s.dx,s.dz,kind==='rail'?.14:width,length))return;
    const clear=kind==='median'?4.3:3.1;
    if(!free(x,z,margin)||water(x,z)||reserved(x,z)||crossing(s,x,z,clear+length*.5))return;
    for(const end of [-length*.495,length*.495]){
      const [u,v]=point(s,d+end,side);
      if(!free(u,v,margin)||reserved(u,v)||water(u,v))return;
    }
    return {x,z,heading:s.yaw,width,length,kind,seed,median,street:s.road.name};
  }
  function cell(i,j){
    const cx=i*48+24,cz=j*48+24,sections=[];
    for(const s of around(cx,cz)){
      if(!s.road||!eligible(s.road)||s.len<2.3)continue;
      const r=s.road,style=streetProfile(r),main=avenue.has(r.type)||r.tags.frontage,verge=main?roadsideWidths(r).verge:.82,n=Math.ceil(s.len/5.5),step=s.len/n;
      const center=(cx-s.x)*s.dx+(cz-s.z)*s.dz;
      const lo=Math.max(0,Math.floor((center-35)/step)),hi=Math.min(n,Math.ceil((center+35)/step));
      for(let k=lo;k<hi;k++){
        const d=step*(k+.5),[x,z]=point(s,d,0);
        if(Math.floor(x/48)!==i||Math.floor(z/48)!==j)continue;
        const seed=(Math.round(x*1033)^Math.imul(Math.round(z*1597),997))>>>0;
        const pair=opposite(s,x,z);
        for(const sign of [-1,1]){
          let part;
          if(pair?.sign===sign){
            if(String(r.id)>String(pair.other.road.id)||pair.gap<.42)continue;
            // Never put a solid obstruction on the driving axis. Narrow
            // dividers accept only a rail, broad medians retain planting.
            const wall=style.median==='concrete'&&pair.gap>=.94&&pair.gap<4.5;
            const kind=wall?'concrete':pair.gap<1.58||style.median==='rail'&&pair.gap<3?'rail':'median';
            const width=wall?.58:Math.min(3.45,pair.gap*.72);
            part=section(s,d,step,sign*(r.width+pair.gap)*.5,width,kind,seed,true);
          }else{
            if(k%7===5||!main&&k%3!==0)continue;
            const width=verge;
            // Leave a continuous paved shoulder on narrow two-way roads.
            const edge=Math.max(r.width*.5,directed(r)?2.12:3.04);
            const offset=edge+width*.5+.32;
            const fence=main&&r.width>=7.8&&(style.edge==='rail'||style.edge==='hedgeRail'&&Math.floor(k/12)%2===1);
            const kind=fence?'rail':'verge';
            part=section(s,d,step-.035,sign*offset,width,kind,seed+sign,false);
            // Put the shrubs beyond the walking/cycling strip if space allows.
            if(!part&&lanes?.occupied(...point(s,d,sign*offset),s.dx,s.dz,width,step))
              part=section(s,d,step-.035,sign*(offset+2.32),width,kind,seed+sign,false);
          }
          if(part){
            part.style=style;
            // 2024-04-29 published aerial, north of Qingcui Rd. Limit the
            // low green cover to the existing median of this paired segment.
            if(part.kind==='median'&&r.id==='1092754227'&&pair?.other.road.id==='1092754237'&&
               s.x===515.7&&s.z===-773.9&&r.width===9.75&&n===11&&k>=5&&k<=9)
              part.qingcuiCover=k-5;
            if(part.median&&part.kind==='rail'&&walks.length)addMedianRail(sections,part,s.dx,s.dz,walks);
            else sections.push(part);
          }
        }
      }
    }
    return sections;
  }
  return {cell,reserved,opposite,eligible,directed,
    // Open both planting and rail strips, including the waiting areas.
    // Use the snapped centreline and width before the first tile is built.
    reserveWalk({x,z,s,c,w}){
      const count=Math.ceil((w+4)/1.6);
      for(let j=0;j<=count;j++){
        const offset=(j/count-.5)*(w+4);
        reserve(x+c*offset,z-s*offset,3.94);
      }
    },
    shifted(x,z,s,width,length){return lanes?.occupied(x,z,s.dx,s.dz,width,length);}
  };
}

// Cross sections are swept along a planted strip. The skirt shades the
// mulch. The irregular crown breaks the silhouette without transparent walls.
function plantingMesh(T,tile,near){
  const xyz=[],uv=[],rgb=[],indices=[];
  const sections=near?5:2;
  const row=near?[[-.34,0,.12],[-.475,.28,.54],[-.49,.74,.74],[-.38,.92,.89],
    [-.16,1,1],[.13,1,1],[.39,.92,.9],[.49,.73,.73],[.47,.29,.51],[.34,0,.12]]:
    [[-.4,0,.21],[-.49,.81,.75],[0,1,1],[.49,.81,.75],[.4,0,.21]];
  const n=row.length;
  // A wide flower strip needs separate texture spans across each flank
  // and the crown. Mirroring at a fold avoids a seam in the blossoms.
  const roseUV=near?[.91,.57,.13,.03,.32,.65,.94,.79,.31,.045]:[.98,.05,.85,.045,.98];
  const noise=(i,j)=>rnd(Math.imul(i+46,7919)^Math.imul(j+34,3266489917)^tile*911123);
  function vertex(x,y,z,u,v,light){
    xyz.push(x,y,z);rgb.push(light,light,light);
    uv.push((tile%2+.034+.932*u)*.5,1-(Math.floor(tile/2)+.034+.932*v)*.5);
  }
  for(let j=0;j<=sections;j++){
    const t=j/sections;
    for(let i=0;i<n;i++){
      const [x,y,shade]=row[i],r=noise(i,j)-.5;
      const crown=tile===3?1-.68*x*x:1;
      const h=y*crown*(1+r*(tile===3?.135:.113));
      const z=t-.5+(j&&j<sections?r*.085:0);
      vertex(x+r*.045,h,z,t,tile===3?roseUV[i]:1-i/(n-1),shade*(1+r*.22));
      const k=j*n+i;
      if(j&&i)indices.push(k-n-1,k-1,k,k-n-1,k,k-n);
    }
  }
  for(const end of [0,sections]){
    const first=xyz.length/3;
    for(let i=0;i<n;i++){
      const k=3*(end*n+i);
      vertex(xyz[k],xyz[k+1],xyz[k+2],.5+row[i][0],.96-.83*row[i][1],row[i][2]*.79);
      if(i>=2)indices.push(first,first+i-(end?0:1),first+i-(end?1:0));
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,data,size] of [['position',xyz,3],['color',rgb,3],['uv',uv,2]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,size));
  g.setIndex(indices);g.computeVertexNormals();return g;
}

// A lowered outside row makes room for a brighter, taller centre ribbon.
// Species change by street and planting group, not on every draw or LOD.
export function plantingBands(p){
  const {x,z,width:w,median,style,street}=p;
  const group=Math.floor((Math.abs(x)+Math.abs(z))/34);
  const roses=/望江西路|望江路|繁华大道|郎溪路|包河大道/.test(street);
  const pick=roses?3:group%4===1?city.bed(x,z):style.leaf;
  const main=pick===3&&!roses&&group%3===0?0:pick;
  const height=median?.72:main===3?.66:.54;
  const rim=main===1?0:1;
  const rows=[];
  let left=-.5;
  function push(span,tile,h){
    rows.push({u:w*(left+span/2),width:w*span,tile,h});left+=span;
  }
  if(w>=2.28){
    push(.23,rim,.31);push(.54,main,height+.08);push(.23,rim,.31);
  }else if(w>=1.08){
    const reverse=(group&1)&&!median;
    if(!reverse)push(.34,rim,.27);
    push(.66,main,height);
    if(reverse)push(.34,rim,.27);
  }else push(1,main,height*.91);
  return rows;
}

// Side branches lean outwards, two sprays cross the middle and the canopy
// folds over the top. No camera-facing sprites, even viewed from the car.
function hedgeGeometry(T,tile){
  const xyz=[],uv=[],colors=[],indices=[];
  function sheet(a,b,c,d,shade){
    const base=xyz.length/3;
    for(const [idx,point] of [a,b,c,d].entries()){
      xyz.push(...point);
      uv.push((tile%2+(idx%2?.986:.014))*.5,1-(Math.floor(tile/2)+(idx<2?.852:.046))*.5);
      const light=(idx<2?.67:1)*shade;
      colors.push(light,light,light);
    }
    indices.push(base,base+1,base+2,base+2,base+1,base+3);
  }
  if(tile===3){
    // Tilt small sprays in several directions. Sink every lower edge into
    // the shrub so the square cutout edges stay below the visible canopy.
    for(let j=0;j<9;j++){
      const x=((j%3)-1)*.265,z=(Math.floor(j/3)-1)*.29;
      const a=j*2.4,u=Math.sin(a)*.24,v=Math.cos(a)*.235,h=.83+.16*Math.sin(4.78*j);
      sheet([x-u,.04,z-v],[x+u,.02,z+v],[x-u+v*.41,h,z-v-u*.41],[x+u+v*.39,h+.055,z+v-u*.39],1);
    }
  }else for(const sign of [-1,1]){
    sheet([.29*sign,0,-.49],[.29*sign,0,.49],[.45*sign,.94,-.54],[.45*sign,.91,.54],1);
    sheet([-.44,0,-.43*sign],[.44,0,.43*sign],[-.5,1,-.49*sign],[.5,.96,.49*sign],.95);
    sheet([.46*sign,.53,-.5],[.46*sign,.54,.5],[-.07*sign,1.02,-.54],[-.09*sign,.98,.54],1.12);
  }
  const shape=new T.BufferGeometry();
  for(const [name,data,size] of [['position',xyz,3],['color',colors,3],['uv',uv,2]])
    shape.setAttribute(name,new T.Float32BufferAttribute(data,size));
  shape.setIndex(indices);return shape;
}

// Shared world-space gusts move new shoots more than the clipped hedge.
// The bottom of each strip stays fixed to the existing curb and collider.
function hedgeWind(material,spray){
  material.customProgramCacheKey=()=>spray?'verge-sprays':'verge-hedges';
  material.onBeforeCompile=s=>{
    s.uniforms.mzSeason=seasonUniform;
    s.uniforms.vergeTime=atmosphere.time;s.uniforms.vergeGust=atmosphere.gust;
    s.vertexShader='uniform float vergeTime,vergeGust; varying float growth;\n'+s.vertexShader.replace(
     '#include <begin_vertex>',`#include <begin_vertex>
      vec3 seedPoint=instanceMatrix[3].xyz;
      float phase=dot(seedPoint.xz,vec2(.43,.32));
      float breeze=sin(phase-vergeTime*1.7)+.35*sin(phase*1.8-vergeTime*3.03+position.z*3.);
      float tip=smoothstep(.19,1.,position.y);
      float closeWind=1.-smoothstep(15.,49.,distance(cameraPosition,seedPoint));
      transformed.x+=${spray?'.041':'.016'}*breeze*tip*closeWind*vergeGust;
      transformed.z+=.009*tip*closeWind*cos(phase*3.-vergeTime);
      transformed.y+=tip*(.051*sin(phase*1.49)+.027*cos(position.z*5.+phase));
      growth=clamp(.46+.25*sin(phase*.34)+tip*.22+.085*breeze*tip*closeWind,0.,1.);
     `);
    s.fragmentShader='uniform float mzSeason; varying float growth;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      diffuseColor.rgb*=mix(vec3(.81,.78,.69),vec3(1.05,1.049,.985),growth);
      vec3 vergeSeason=mzSeason<.5?vec3(1.19,1.1,.92):mzSeason<1.5?vec3(1.):mzSeason<2.5?vec3(1.42,.937,.78):vec3(1.07,.83,.891);
      diffuseColor.rgb*=mix(vec3(1.),vergeSeason,.36+.59*growth);`);
  };
}
export function roadGardens(T,scene,layout,features,arrivals,water,ground,trees,dark,lanes,obscures,walks){
  const plan=roadsidePlan(layout,features,arrivals,water,lanes,walks),barriers=gardenBarriers();
  const group=new T.Group();group.name='合肥 · 道路绿带与分隔栏';group.userData.treeVisibility=true;scene.add(group);
  const cache=new Map(),pose=new T.Object3D(),color=new T.Color();
  const material=cityFinish(new T.MeshStandardMaterial({roughness:.55,metalness:.28}),'galvanized');
  function pool(label,geometry,mat,max){
    const mesh=new T.InstancedMesh(geometry,mat,max);
    mesh.name=label;mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;group.add(mesh);
    return mesh;
  }
  let parts,last='',stats={};
  const canvas=document.createElement('canvas'),picture=textureImage();
  canvas.width=canvas.height=1;
  const texture=new T.CanvasTexture(canvas);
  picture.onload=()=>paintTexture(texture,picture);
  picture.src=new URL('./assets/hedge-atlas.webp',import.meta.url).href;
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const leaves=new T.MeshBasicMaterial({map:texture,vertexColors:true,alphaTest:.39,
    side:T.DoubleSide,toneMapped:false});
  const base=document.createElement('canvas');base.width=base.height=4;
  const ctx=base.getContext('2d');ctx.fillStyle='#507139';ctx.fillRect(0,0,4,4);
  const leafMap=new T.CanvasTexture(base),photo=textureImage();
  leafMap.colorSpace=T.SRGBColorSpace;leafMap.anisotropy=4;
  photo.onload=()=>paintTexture(leafMap,photo);
  photo.src=new URL('./assets/verge-leaves.webp',import.meta.url).href;
  const leafSurface=new T.MeshStandardMaterial({map:leafMap,vertexColors:true,roughness:.81,side:T.DoubleSide});
  leaves.alphaToCoverage=true;
  hedgeWind(leaves,true);hedgeWind(leafSurface,false);
  function setup(){
    const cube=new T.BoxGeometry(1,1,1);
    const box=pool('路栏 · 立柱和反光标',cube,material,6700);
    const curb=pool('绿带缘石 · 花岗岩',cube,cityFinish(new T.MeshStandardMaterial({roughness:.91}),'granite'),8500);
    const soil=pool('覆土与凹槽',cube,cityFinish(new T.MeshStandardMaterial({roughness:1}),'asphalt'),2200);
    const families=['黄杨','金叶女贞','红叶石楠','丰花月季'],beds={};
    for(const [i,name] of families.entries()){
      beds[i]=pool(name,plantingMesh(T,i,true),leafSurface,1600);
      beds['low'+i]=pool(name+' · 远景',plantingMesh(T,i,false),leafSurface,2500);
      beds['spray'+i]=pool(name+' · 新梢',hedgeGeometry(T,i),leaves,1100);
    }
    return {box,curb,soil,...beds};
  }
  function draw(mesh,x,y,z,yaw,w,h,d,tint,slope=0){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    pose.position.set(x,y,z);pose.rotation.set(slope,yaw,0,'YXZ');pose.scale.set(w,h,d);pose.updateMatrix();
    mesh.setMatrixAt(mesh.count,pose.matrix);mesh.setColorAt(mesh.count,color.setHex(tint));mesh.count++;
  }
  function add(p,detail){
    const {box,curb,soil}=parts;
    const {x,z,heading:h,width:w,length:l,seed,kind,median}=p;
    const sn=Math.sin(h),cs=Math.cos(h);
    const a=ground(x-sn*l*.5,z-cs*l*.5),b=ground(x+sn*l*.5,z+cs*l*.5);
    if(Math.abs(a-b)>l*.18)return;
    const slope=-Math.atan2(b-a,l),y=(a+b)*.5+.08;
    const local=(mesh,u,e,v,W,H,D,col)=>draw(mesh,x+sn*v+cs*u,y+e+v*(b-a)/l,z+cs*v-sn*u,h,W,H,D,col,slope);
    // Do not register collisions for clipped sections or exhausted render pools.
    const railPosts=Math.ceil(l/(detail?.385:.85));
    const blocks=detail?Math.ceil(l/1.06):1;
    if(kind==='concrete'?curb.count+3>curb.instanceMatrix.count||box.count+2>box.instanceMatrix.count:
       kind==='rail'?box.count+10+railPosts>box.instanceMatrix.count:
       curb.count+2*blocks+1>curb.instanceMatrix.count||soil.count>=soil.instanceMatrix.count)return;
    const planted=kind!=='rail'&&kind!=='concrete';
    const bands=planted?(p.bands??=plantingBands(p)):[];
    const count=Math.ceil(l/(detail?1.56:2.55));
    for(const {tile} of bands){
      const mesh=parts[detail?tile:'low'+tile];
      if(mesh.count+count*bands.length>mesh.instanceMatrix.count)return;
    }
    barriers.add(p);stats[kind]++;
    if(kind==='concrete'){
      local(curb,0,.10,0,w,.26,l-.012,0x98968b);
      local(curb,0,.304,0,w*.74,.18,l-.015,0xb2aea4);
      local(curb,0,.585,0,.30,.43,l-.02,0xcec9bd);
      for(const side of [-1,1])local(box,side*.158,.69,.27*l,.026,.108,.23,0xffac2d);
      return;
    }
    if(kind==='rail'){
      const col=p.style.rail;
      for(const end of [-1,1]){
        const v=end*(l*.5-.064);
        local(box,0,.075,v,.235,.134,.21,0x464f53);
        local(box,0,.518,v,.107,.928,.114,col);
        local(box,0,1.008,v,.129,.056,.132,0xcbd4d4);
        local(box,0,.855,v,.112,.093,.118,seed%2?0xffbb37:0xf1eee1);
      }
      for(const height of [.213,.898])local(box,0,height,0,.08,.069,l-.05,col);
      for(let i=0;i<railPosts;i++)local(box,0,.55,(l-.13)*((i+.5)/railPosts-.5),.042,.65,.041,0xd0d9d7);
      return;
    }
    const stripe=/创新大道|黄山路|长江西路|望江西路/.test(p.street)&&!median;
    local(soil,0,.041,0,w-.032,.166,l-.006,0x393429);
    local(curb,0,.028,0,w,.126,l-.012,0x79776d);
    for(let j=0;j<blocks;j++){
      const v=l*((j+.5)/blocks-.5),t=rnd(seed+1129*j);
      const color=stripe?(j%2?0xffc740:0x34393a):t<.3?0xaaa79e:t<.6?0xb6b5ae:0xc1bfb6;
      for(const side of [-1,1])local(curb,side*(w/2-.069),.079,v,.138,.223,l/blocks-.014,color);
    }
    const green=parts[detail?0:'low0'];
    const lowGreen=p.qingcuiCover!==undefined&&green.count+count*bands.length<=green.instanceMatrix.count;
    for(const [r,row] of bands.entries())for(let j=0;j<count;j++){
      const t=rnd(seed+j*1013+r*4313),v=((j+.5)/count-.5)*l;
      const trim=.96+.053*Math.sin((x+sn*v)*.42+(z+cs*v)*.49+r*.88);
      let height=row.h*(row.tile===3?.76+.117*t:.92+.16*t)*trim,low=false;
      if(lowGreen){
        const along=p.qingcuiCover+(j+.5)/count,f=Math.min(1,along,5-along),ramp=f*f*(3-2*f);
        height+=(.084+.012*t-height)*ramp;
        low=ramp>.55;
      }
      const width=row.width*(1-.162/w);
      const hue=t<.29?0xdce7ce:t<.65?0xf1f4ea:0xfffdf0;
      const body=low?green:parts[detail?row.tile:'low'+row.tile];
      local(body,row.u*(1-.16/w),.123,v,width,height,l/count+.06,hue);
      if(detail&&height>.36&&!low){
        const scatter=rnd(seed-j*97+731*r);
        if(row.tile===3){
          local(parts.spray3,row.u*(1-.16/w),.121+height*.48,
            v+(scatter-.5)*.09,width*.97,height*(.82+.27*scatter),l/count*.92,0xf3fde6);
        }else local(parts['spray'+row.tile],row.u*(1-.16/w)+(.5-t)*width*.17,.122+height*.56,
          v+(scatter-.5)*.32,width*.91,height*(.46+.18*scatter),l/count*(.53+.31*t),0xe6ecd7);
      }
    }
    const variant=median?p.style.median:p.style.edge;
    if(w>1.01&&seed%(variant==='orchard'?2:4)===1&&!trees.onRoad(x,z)&&!trees.nearPlant(x,z,4.2)&&!obscures?.(x,z,2.2)){
      const id=p.style.tree,tree=parts[id]??=pool(id,...trees.streetPlant(id,false),300);
      const H=(median?4.2:5.1)+rnd(seed)*1.9;
      draw(tree,x,y+.16,z,seed%11,H*.91,H,H*.91,0xf1f8e4);
    }
  }
  function uploadActiveInstances(attribute,count){
    // Each rebuild replaces the live prefix, including any region not submitted yet.
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0,count*attribute.itemSize);
    attribute.needsUpdate=true;
  }
  function update(x,z,overview,smooth){
    group.visible=!overview;
    if(overview)return;
    leaves.color.setScalar(1-.81*(dark?.value??0));
    const X=Math.floor(x/20),Z=Math.floor(z/20),stamp=X+','+Z+','+smooth;
    if(stamp===last)return;
    last=stamp;parts??=setup();barriers.clear();
    for(const mesh of Object.values(parts))mesh.count=0;
    stats={verge:0,rail:0,median:0,concrete:0};
    const range=smooth?155:232,tiles=[];
    for(let i=Math.floor((x-range)/48);i<=Math.floor((x+range)/48);i++)for(let j=Math.floor((z-range)/48);j<=Math.floor((z+range)/48);j++){
      const dist=(i*48+24-x)**2+(j*48+24-z)**2;
      if(dist<(range+24)**2)tiles.push({i,j,dist});
    }
    tiles.sort((a,b)=>a.dist-b.dist);
    for(const {i,j,dist} of tiles){
      const id=i+','+j;
      let items=cache.get(id);
      if(!items){items=plan.cell(i,j);cache.set(id,items);}
      for(const p of items)add(p,dist<(smooth?75:112)**2);
    }
    if(cache.size>380)for(const id of cache.keys()){
      const [i,j]=id.split(',').map(Number);
      if(Math.abs(i*48-x)>330||Math.abs(j*48-z)>330)cache.delete(id);
    }
    for(const mesh of Object.values(parts)){
      mesh.visible=mesh.count>0;
      if(mesh.visible){
        uploadActiveInstances(mesh.instanceMatrix,mesh.count);
        uploadActiveInstances(mesh.instanceColor,mesh.count);
      }
    }
  }
  return {update,plan,blocks:barriers.blocks,planted:barriers.planted,get stats(){return {...stats,trees:hefei.avenues.reduce((n,id)=>n+(parts?.[id]?.count??0),0),tiles:cache.size,beds:[0,1,2,3].map(i=>parts?.[i].count+parts?.['low'+i].count),curbs:parts?.curb.count,leafMap:base.width,atlas:texture.image?.width};}};
}
