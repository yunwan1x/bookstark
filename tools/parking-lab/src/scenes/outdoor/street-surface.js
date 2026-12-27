import * as T from 'three'
import {photo} from '../highway/highway-texture.js'
import {worldLight} from '../../rendering/world-light.js'
import {paintedBays} from '../garage/bay-paint.js'
import {block,cover,rough,streetBatch,tile} from './street-kit.js'
import {streetExtension,backgroundParking} from './street-extension.js'
import {scooterContacts} from './parked-scooters.js'

// Outside the practice area the same material extends under the next
// intersection. Avoid a second asphalt scale or seam in the rear mirrors.
const span=176
const edgeScale=.223
function shadeStation(x){
  const t=Math.abs(x)
  return Math.sign(x)*(Math.min(t,24)+edgeScale*Math.max(0,t-24))
}
// Keep full density in the exercise area. Use the otherwise empty 8 m
// margin of the same texture for the more distant parts of both streets.
const worldUV=`
vec2 streetField(vec2 p){
  float x=abs(p.x);
  p.x=sign(p.x)*(min(x,24.)+${edgeScale}*max(0.,x-24.));
  return p/vec2(64.,-32.)+.5;
}`

// Distinctive curved scuffs appear where a tyre turns into a stall.
// Back-project them from the painted row, including its real opening,
// never from the moving car or the route that the learner should follow.
function bayWear(c,layout){
  const parallel=layout.outdoorSpec.theme==='street'
  let seed=938
  const wear=()=>(seed=seed*16807%2147483647)/2147483647
  for(const b of paintedBays(layout)){
    const side=Math.sign(b.z)
    c.save();c.translate(b.x,b.z)
    // +v points along the stall. A parallel bay opens towards +u.
    if(parallel)c.transform(0,-side,1,0,0,0)
    else c.scale(1,-side)
    const bend=parallel?1:(wear()<.5?-1:1)
    for(const sign of [-1,1]){
      const offset=sign*.77+(wear()-.5)*.18
      for(const v of [-1.38,1.38]){
        c.save();c.translate(offset,v+.12*(wear()-.5))
        c.rotate(.25*(wear()-.5))
        c.scale(.224,.491)
        const shadow=c.createRadialGradient(0,0,.18,0,0,1)
        shadow.addColorStop(0,'#241e1854');shadow.addColorStop(1,'#241e1800')
        c.fillStyle=shadow;c.fillRect(-1,-1,2,2);c.restore()
      }
      for(let j=0;j<12;j++){
        const u=offset+.38*(wear()-.5)
        const drift=wear()-.5
        c.beginPath();c.moveTo(u,-1.8+1.3*wear())
        if(parallel){
          c.lineTo(u,.43+.8*wear())
          c.bezierCurveTo(u,3.32,u+1.96+drift,3.94,u+2.12+drift,5.48)
        }else{
          const start=b.l/2-.72+drift
          c.lineTo(u,start)
          c.quadraticCurveTo(u,start+1.49,bend*1.75+u,start+2.24+drift)
        }
        c.lineWidth=.027+.1*wear();c.strokeStyle='#1916140a';c.stroke()
      }
    }
    c.restore()
  }
}

function contactField(layout){
  const canvas=document.createElement('canvas')
  const w=canvas.width=2048,h=canvas.height=1024
  const c=canvas.getContext('2d')
  c.fillStyle='#fff';c.fillRect(0,0,w,h)
  c.translate(w*.5,h*.5);c.scale(32,32)
  function footprint(o,blur,opacity){
    c.save();c.translate(o.x,o.z);c.rotate(o.yaw||0)
    // Nested penumbrae preserve the narrow seam at a contact edge.
    for(let i=1;i<=15;i++){
      const a=blur*(i/15)**2
      c.fillStyle='rgba(5,8,11,'+(opacity*(1-i/18)*.105)+')'
      c.fillRect(-o.w/2-a,-o.l/2-a,o.w+2*a,o.l+2*a)
    }
    c.restore()
  }
  for(const o of layout.walls||[]){
    footprint(o,o.kind==='curb'?.47:.87,.95)
    footprint(o,.103,.67)
  }
  function ambient(x,z,w,h,optical){
    c.save();c.translate(x,z);c.scale(w,h)
    const fall=c.createRadialGradient(0,0,.04,0,0,1)
    fall.addColorStop(0,'rgba(14,22,31,'+optical+')')
    fall.addColorStop(1,'rgba(14,22,31,0)')
    c.fillStyle=fall;c.fillRect(-1,-1,2,2);c.restore()
  }
  const sun=worldLight.sunDirW.value
  for(const o of layout.decor||[]){
    if(o.kind==='scooter'){
      scooterContacts(c,o,ambient)
      continue
    }
    footprint(o,.43,.73)
    if(o.kind==='tree'){
      // The shadow map resolves individual branches. The base of the
      // tree and the surrounding paving also see less of the bright sky.
      ambient(o.x,o.z,2.62,2.14,.46)
      ambient(o.x,o.z,.87,.83,.67)
      ambient(o.x-sun.x*2.7/sun.y,o.z-sun.z*2.7/sun.y,3.34,2.72,.16)
    }
  }
  for(const o of layout.outdoorSpec?.buildings||[]){
    footprint(o,2.22,.78)
    footprint(o,.53,.98)
  }
  // A few repaired joints and branching cracks follow the street datum.
  let seed=127
  const rand=()=>(seed=seed*16807%2147483647)/2147483647
  for(let i=0;i<137;i++){
    let x=rand()*52-26,z=rand()*20-10
    const direction=rand()*6.28
    c.strokeStyle='rgba(42,35,26,'+(.074+.262*rand())+')'
    c.lineWidth=.010+rand()*.022;c.beginPath();c.moveTo(x,z)
    const count=8+rand()*23
    for(let j=0;j<count;j++){
      const a=direction+2.8*(rand()-.5)
      x+=.067*Math.cos(a);z+=.067*Math.sin(a)
      c.lineTo(x,z)
      if(rand()<.059){
        c.lineTo(x+.18*Math.cos(a+1.2),z+.18*Math.sin(a+1.2))
        c.moveTo(x,z)
      }
    }
    c.stroke()
  }
  // Tyres polish the travelled part of a street, not a repeating band
  // under the parking bays. Vary the path and width across the carriageway.
  // Anchor the wear, sealed joints and parked-car stains to the same field
  // as the ground shadows. No new sampler is needed in any of the mirrors.
  const spec=layout.outdoorSpec
  if(spec.theme==='lot'||spec.theme==='street')bayWear(c,layout)
  for(const road of spec.roads){
    const across=road.w>road.l,length=Math.max(road.w,road.l)
    if(length<12)continue
    const width=Math.min(road.w,road.l)
    const middle=across?road.z+width/2:road.x+width/2
    const centre=spec.theme==='street'?layout.aisle?.center??middle:spec.theme==='lot'?-.15:middle
    const start=across?road.x:road.z
    const pt=(v,u)=>across?[v,centre+u]:[centre+u,v]
    for(const sign of [-1,1]){
      const u=sign*.78+.28*(rand()-.5)
      for(let i=0;i<11;i++){
        const z=(rand()-.5)*.81+u
        const angle=rand()*6.28
        const q=start+rand()*length*.68
        c.strokeStyle='rgba(23,24,27,'+(.012+.026*rand())+')'
        c.lineWidth=.19+.44*rand()
        c.lineCap='round';c.beginPath()
        for(let j=0;j<52;j++){
          const v=q+j*.39
          c.lineTo(...pt(v,z+.32*Math.sin(v*.24+angle)+.08*Math.sin(v*.61)))
        }
        c.stroke()
      }
    }
    for(let i=0;i<Math.floor(length/5);i++){
      const v=start+i*5+rand()*3.6,slope=.21*(rand()-.5)
      const a=.62-3.4*rand(),b=a+1.05+3.6*rand()
      const path=new Path2D()
      for(let u=a;u<b;u+=.074){
        const gap=.017*Math.sin(u*18)+.039*Math.sin(4.3*u)+.065*(rand()-.5)
        path.lineTo(...pt(v+u*slope+gap,u))
      }
      c.lineWidth=.092+.055*rand();c.strokeStyle='rgba(62,56,51,.095)';c.stroke(path)
      c.lineWidth=.018+.03*rand();c.strokeStyle='rgba(38,34,32,.36)';c.stroke(path)
    }
  }
  for(const bay of layout.bays){
    if(rand()<.32)continue
    c.save()
    c.translate(bay.x,bay.z);c.rotate(bay.yaw||0)
    for(let i=0;i<5;i++){
      c.save()
      c.translate((rand()-.5)*.52,(rand()-.5)*2.6)
      c.rotate(rand()-.5);c.scale(.12+.59*rand(),.21+.74*rand())
      const stain=c.createRadialGradient(0,0,0,0,0,1)
      stain.addColorStop(0,'rgba(20,16,12,.21)')
      stain.addColorStop(1,'rgba(36,31,26,0)')
      c.fillStyle=stain;c.fillRect(-1,-1,2,2)
      c.restore()
    }
    c.restore()
  }
  if(spec.theme!=='hutong')for(const sign of [-1,1]){
    c.save()
    c.translate(sign*24,0);c.scale(edgeScale,1);c.translate(-sign*24,0)
    c.beginPath();c.rect(sign<0?-60:24,-16,36,32);c.clip()
    for(const section of streetExtension(spec.theme)){
      if(section.x*sign<0)continue
      const {side,x,w,z,l}=section
      footprint({x,w,z:z+side*(l/2+1.55),l:3.35},1.74,.78)
      footprint({x,w,z:z+side*l/2,l:.156},.47,.68)
      footprint({x,w,z:z-side*l/2,l:.068},.38,.57)
      for(const tree of section.trees){
        ambient(tree.x,tree.z,2.69,2.59,.37)
        ambient(tree.x,tree.z,1.04,.89,.66)
        const d=tree.h*.66/sun.y
        ambient(tree.x-sun.x*d,tree.z-sun.z*d,tree.rx*1.18,tree.rz*1.42,.46)
      }
    }
    for(const car of backgroundParking(spec.theme))if(car.x*sign>0){
      footprint({...car,w:car.w*.89,l:car.l*.86},.69,.87)
      ambient(car.x,car.z,car.l*.79,car.w*.71,.36)
    }
    c.restore()
  }
  // At 32 texels per metre a fallen leaf is about four texels long.
  // Keep these small clusters at the tree wells and against the kerb.
  function leaves(x,z,rx,rz,n){
    const colours=['#c59850bf','#af733ca8','#b8a866c6','#a68954b3']
    for(let i=0;i<n;i++){
      const a=rand()*6.28,r=.56+.6*rand(),s=.046+.042*rand()
      c.save()
      c.translate(x+rx*r*Math.cos(a),z+rz*r*Math.sin(a))
      c.rotate(rand()*6.28)
      c.beginPath();c.moveTo(-s,0);c.lineTo(-.16*s,-.48*s)
      c.lineTo(s,0);c.lineTo(.08*s,.42*s);c.closePath()
      c.fillStyle=colours[Math.floor(rand()*colours.length)];c.fill()
      c.restore()
    }
  }
  for(const tree of layout.decor||[])if(tree.kind==='tree')leaves(tree.x,tree.z,1.43,.98,13)
  // Paint the seams as the ironwork is placed, before the first upload.
  // Neither the mesh nor the white lines inherit this contact shading.
  function drain(x,z,sign,setback){
    c.save();c.translate(x,z);c.scale(1,-sign)
    c.fillStyle='#2b252133';c.fillRect(-.33,-.246,.66,.492)
    c.fillStyle='#261f1c59';c.fillRect(-.298,-.216,.596,.432)
    for(const dir of [-1,1]){
      // Runoff converges from both directions, wider at the inlet.
      const reach=.8+1.83*rand()
      const edge=.008-setback
      c.beginPath();c.moveTo(0,edge)
      for(let i=24;i>=0;i--){
        const u=i/24
        c.lineTo(dir*(.24+u*reach),edge+(setback-.05+.21*rand())*(1-u))
      }
      c.lineTo(0,-.145)
      c.fillStyle='#73502b2c';c.fill()
      for(let i=0;i<21;i++){
        c.fillStyle='#452f1e44'
        c.fillRect(dir*(.3+reach*rand()),edge+.17*rand(),dir*(.02+.095*rand()),.01+.027*rand())
      }
      if(rand()<.64)leaves(dir*.62,edge+.104,.28,.065,3+Math.floor(rand()*5))
    }
    c.restore()
  }
  function lidJoint(x,z){
    c.save();c.translate(x,z)
    c.beginPath();c.arc(0,0,.383,0,Math.PI*2)
    c.lineWidth=.047;c.strokeStyle='#241f1a62';c.stroke()
    const start=rand()*6.28
    c.beginPath();c.arc(0,0,.422,start,start+1.3+rand()*2.4)
    c.lineWidth=.059;c.strokeStyle='#48382b26';c.stroke()
    c.restore()
  }
  const contact=new T.CanvasTexture(canvas)
  contact.anisotropy=5
  return {contact,drain,lidJoint}
}

// Project each cluster onto the shared pavement field from its actual
// vertices. Near the car the shadow map already covers most direct sun.
// Beyond its range keep the transmitted light and leaf gaps in the field.
function canopyShade(contact,atlas,{a,v}){
  if(!a.length||!atlas?.width)return
  const src=document.createElement('canvas')
  const cell=176
  src.width=src.height=4*cell
  const mask=src.getContext('2d')
  mask.drawImage(atlas,0,0,src.width,src.height)
  mask.globalCompositeOperation='source-in'
  mask.fillStyle='#0b1721'
  mask.fillRect(0,0,src.width,src.height)
  const out=contact.image.getContext('2d'),sun=worldLight.sunDirW.value
  const sx=sun.x/sun.y,sz=sun.z/sun.y
  function ground(i){
    const drop=a[i+1]-.16
    return [shadeStation(a[i]-sx*drop),a[i+2]-sz*drop]
  }
  out.save()
  for(let i=0,j=0;i<a.length;i+=12,j+=8){
    // The underside of a flat tree card faces almost no sun when edge-on.
    if(Math.abs(a[i+2])>10.5||a[i+1]<1)continue
    const [x,z]=ground(i+9),[rx,rz]=ground(i+6),[bx,bz]=ground(i)
    const u=rx-x,d=rz-z,p=bx-x,q=bz-z
    if(Math.abs(u*q-d*p)<.006)continue
    const far=Math.min(1,Math.max(0,(Math.abs(a[i])-15)/10))
    const flip=v[j]>v[j+2]
    const left=Math.min(v[j],v[j+2])*src.width,top=(1-v[j+5])*src.height
    out.save()
    out.globalAlpha=.087+.215*far
    out.transform(u,d,p,q,x,z)
    if(flip){out.translate(1,0);out.scale(-1,1)}
    out.drawImage(src,left,top,cell,cell,0,0,1,1)
    out.restore()
  }
  out.restore()
  contact.needsUpdate=true
}

function asphalt(layout,textures,resources,contact){
  const grit=photo(textures.asphalt,12),lane=photo(textures.lane,8)
  const repairs=photo(textures.alley,12)
  resources.push(lane,repairs,contact)
  const m=rough(grit,0xffffff,0,.84)
  const road=layout.outdoorSpec?.roads?.[0]
  const axis=road&&road.w<road.l?1:0
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{wear:{value:lane},repairs:{value:repairs},contact:{value:contact},crossStreet:{value:axis}})
    shader.fragmentShader='uniform sampler2D wear,contact,repairs;uniform float crossStreet;\n'+worldUV+'\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 pos=(vMapUv-.5)*vec2(${span}.,-${span}.);
        vec2 st=mix(pos.yx,pos.xy,crossStreet);
        vec3 aggregate=texture2D(map,(pos+.19)/2.84).rgb;
        vec3 fleck=texture2D(map,mat2(.85,.52,-.52,.85)*pos/.87).rgb;
        vec3 tire=texture2D(wear,st/vec2(3.53,8.61)).rgb;
        vec3 repairMask=texture2D(wear,(st.yx+5.)/vec2(9.6,16.1)).rgb;
        // Utility patches belong to the street. Break the repetition at
        // pedestrian scale without moving the same crack in the mirrors.
        vec2 station=st/9.81+vec2(.39,.47);
        vec2 slab=floor(station),uv=fract(station);
        vec2 slope=dFdx(station),rise=dFdy(station);
        float tileID=fract(dot(slab,vec2(.7231,.3713))+.185);
        if(tileID>.54){uv=1.-uv;slope=-slope;rise=-rise;}
        if(tileID>.33&&tileID<.72){uv=uv.yx;slope=slope.yx;rise=rise.yx;}
        vec3 tar=textureGrad(repairs,uv,slope,rise).rgb;
        float edge=max(abs(uv.x-.5),abs(uv.y-.5));
        float blend=(1.-smoothstep(.402,.5,edge))*(.77+.21*tileID);
        vec3 stone=mix(aggregate*vec3(1.14,1.066,.96),tire,.318);
        stone*=clamp(.53+fleck.g*4.41,.67,1.41)*clamp(.62+repairMask.r*3.82,.73,1.29);
        vec3 weathered=clamp(vec3(1.)+5.71*(tar-.123),vec3(.46),vec3(1.91));
        stone*=mix(vec3(1.),weathered,blend);
        vec2 field=streetField(pos);
        vec3 contactShade=texture2D(contact,field).rgb;
        float margin=max(abs(field.x-.5),abs(field.y-.5));
        float wearLine=(1.-smoothstep(.44,.5,margin))*clamp((1.-contactShade.g)*5.,0.,1.);
        // Low-frequency variations survive grazing views through the
        // windscreen without darkening the white painted guides.
        vec3 weather=texture2D(repairs,st/vec2(17.,24.)+.156).rgb;
        stone*=clamp(.932+5.18*(weather.g-.123),.56,1.365);
        // Keep narrow wheel paths, repairs and edge occlusion distinct
        // as the contact field is minified at a seated driver's eye level.
        stone*=mix(contactShade*contactShade,vec3(1.),smoothstep(.44,.5,margin));
        diffuseColor.rgb*=stone*vec3(1.36,1.242,1.13);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.55*(tire.g-.1)+.46*(tar.g-.124)-.096*wearLine,.61,.97);
      `).replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec3 pu=dFdx(-vViewPosition),pv=dFdy(-vViewPosition);
        vec3 tx=cross(pv,normal),ty=cross(normal,pu);
        float jac=dot(pu,tx);
        float grit=(fleck.r+aggregate.g+tar.g*blend)*.0031;
        float nearGrain=1.-smoothstep(.014,.13,max(fwidth(pos.x),fwidth(pos.y)));
        normal=normalize(normal-sign(jac)*nearGrain*(dFdx(grit)*tx+dFdy(grit)*ty)/max(1.e-8,abs(jac)));
      `)
  }
  m.customProgramCacheKey=()=> 'street surface'
  return m
}

// Sidewalks and raised stonework must inherit the same occlusion as the
// asphalt at their base. Samples are anchored in metres on the street.
function groundShade(material,contact,amount){
  material.onBeforeCompile=shader=>{
    shader.uniforms.contact={value:contact}
    shader.uniforms.strength={value:amount}
    shader.vertexShader='varying vec3 streetPosition;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 streetPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          streetPoint=instanceMatrix*streetPoint;
        #endif
        streetPosition=(modelMatrix*streetPoint).xyz;
      `)
    shader.fragmentShader='uniform sampler2D contact; uniform float strength; varying vec3 streetPosition;\n'+worldUV+'\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 shadeUV=streetField(streetPosition.xz);
        vec3 shade=texture2D(contact,shadeUV).rgb;
        float dist=max(abs(shadeUV.x-.5),abs(shadeUV.y-.5));
        vec3 skyAccess=mix(vec3(1.),shade,strength*(1.-smoothstep(.44,.5,dist)));
        diffuseColor.rgb*=skyAccess;
        diffuseColor.rgb*=.61+.39*smoothstep(0.,.116,streetPosition.y);
      `).replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=.56+.44*skyAccess;
        reflectedLight.indirectSpecular*=.12+.88*skyAccess;
      `)
  }
  material.customProgramCacheKey=()=> 'paving contact'
}

// Geometry holds a thin, weathered thermoplastic strip. It retains its
// physical 95 mm width at the closest wheel and under anisotropic filtering.
function roadLines(layout,root,grit){
  const vertices=[],indices=[],uv=[]
  function stripe(x,z,xx,zz){
    const d=Math.hypot(xx-x,zz-z)
    if(!d)return
    const n=vertices.length/3
    const dx=(xx-x)*.0475/d,dz=(zz-z)*.0475/d
    for(const [u,v] of [[x-dz,z+dx],[xx-dz,zz+dx],[xx+dz,zz-dx],[x+dz,z-dx]]){
      vertices.push(u,.0015,v);uv.push(u*.82,v*.82)
    }
    indices.push(n,n+1,n+2,n,n+2,n+3)
  }
  const rows=[]
  const bays=paintedBays(layout)
  if(layout.outdoorSpec?.theme!=='hutong')for(const sign of [1,-1]){
    const row=bays.filter(b=>b.z*sign>0).sort((a,b)=>a.x-b.x)
    if(!row.length)continue
    const parallel=Math.abs(Math.cos(row[0].yaw))<.01
    const depth=(parallel?row[0].w:row[0].l)*.5
    const lo=row[0].z-depth,hi=row[0].z+depth
    const dividers=row.map(b=>b.x-(parallel?b.l:b.w)*.5)
    const last=row.at(-1)
    dividers.push(last.x+(parallel?last.l:last.w)*.5)
    const x=dividers[0]-.0475,xx=dividers.at(-1)+.0475
    rows.push({x,xx,lo,hi,dividers})
    for(const z of [lo,hi])stripe(x,z,xx,z)
    for(const at of dividers)stripe(at,lo+.0475,at,hi-.0475)
  }
  for(const d of layout.outdoorSpec?.dashedLines||[]){
    const x=d.x2-d.x1,z=d.z2-d.z1,l=Math.hypot(x,z)
    for(let a=0;a<l;a+=1.17){
      const b=Math.min(l,a+.65)
      const u=d.x1+x*a/l,v=d.x1+x*b/l
      if(!z&&x>0&&rows.some(r=>(Math.abs(d.z1-r.lo)<.09||Math.abs(d.z1-r.hi)<.09)&&v>r.x-.08&&u<r.xx+.08))continue
      stripe(u,d.z1+z*a/l,v,d.z1+z*b/l)
    }
  }
  if(!vertices.length)return rows
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  // Same asphalt pixels and sampler as the road. The paint still owns
  // its Texture and UV transform; only the immutable Source is shared.
  const paint=rough(grit.clone(),0xe5e2d8,0,.745)
  paint.polygonOffset=true;paint.polygonOffsetFactor=-1;paint.polygonOffsetUnits=-1
  paint.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      float grit=texture2D(map,vMapUv).g;
      diffuseColor.rgb*=clamp(.2+4.7*grit,.18,.965);`)
  }
  const lines=cover(root,g,paint,0,0,0,null,false)
  lines.name='Outdoor markings'
  lines.raycast=()=>{}
  return rows
}

export function streetSurface(layout,textures,root,resources){
  const {contact,drain,lidJoint}=contactField(layout)
  const ground=cover(root,new T.PlaneGeometry(span,span),asphalt(layout,textures,resources,contact),0,0,0,'室外路面',false)
  ground.rotation.x=-Math.PI/2
  const rows=roadLines(layout,root,ground.material.map)
  const stone=rough(tile(textures.paving,0),0xeceae6,.018)
  const tileFloor=rough(tile(textures.paving,1),0xf6f1eb,.029)
  const iron=rough(tile(textures.paving,2),0xb8b9b9,.007,.67,.17)
  const grate=rough(tile(textures.paving,3),0xffffff,.012,.72,.09)
  // Same tile pixels and sampler as the kerb, separate UV state and lifetime.
  const tactile=rough(stone.map.clone(),0xe7bc57,.008)
  groundShade(tileFloor,contact,.91)
  groundShade(tactile,contact,.87)
  groundShade(stone,contact,.731)
  const inset=new T.MeshStandardMaterial({color:0x5d5c52,roughness:.88})
  const batch=streetBatch(root)
  const spec=layout.outdoorSpec||{}
  function paving(x,z,w,l,h){
    if(l>.005)cover(root,block(w,h,l,1.04,.992),tileFloor,x,h*.5,z,null,false)
  }
  for(const {x,z,w,l,side,trees} of streetExtension(spec.theme)){
    paving(x,z,w,l,.158)
    const lip=z-side*(l*.5-.069)
    for(let n=-11;n<=11;n++)batch.add(stone,x+n*w/23,.084,lip,w/23-.008,.168,.157,0,false)
    for(const t of trees){
      batch.add(inset,t.x,.162,t.z,.94,.022,.93,0,false)
      for(const k of [-1,1]){
        batch.add(stone,t.x+k*.49,.179,t.z,.053,.049,1.02,0,false)
        batch.add(stone,t.x,.179,t.z+k*.484,.928,.049,.052,0,false)
      }
    }
  }
  for(const sw of spec.sidewalks||[]){
    if(sw.flushHeight){
      paving(sw.x+sw.w/2,sw.z+sw.l/2,sw.w,sw.l,sw.flushHeight)
      continue
    }
    const sign=sw.z>0?1:-1
    const wall=layout.walls.find(o=>o.z*sign>0&&(o.kind==='curb'||o.kind==='flowerbed'))
    if(!wall)continue
    const near=wall.z+sign*wall.l/2
    const far=sign*10.6
    const top=wall.kind==='curb'?wall.h:.158
    paving(0,(near+far)/2,wall.w,Math.abs(near-far),top)
    if(sw.l>=2.2){
      const z=near+sign*(sign<0?.27:.48)
      // One tile strip and parallel directional bars, behind the tree wells.
      cover(root,block(43,.004,.312,.32,.32),tactile,0,top+.002,z,null,false)
      for(let i=-2;i<=2;i++)batch.add(tactile,0,top+.005,z+i*.058,43,.006,.028,0,false)
      for(let i=-21;i<=21;i++)batch.add(inset,i,top+.009,z,.004,.001,.31,0,false)
    }
    const roadEdge=wall.z-sign*wall.l*.5
    for(let i=-22;i<22;i++)batch.add(inset,i,top+.0005,wall.z,.006,.001,wall.l,0,false)
    for(let x=-18;x<=18;x+=9){
      // A solid white stripe across the open slots would float in air.
      // Keep the surveyed markings fixed and set the inlet just inside.
      let at=x+sign*.91,setback=.263
      for(const row of rows){
        const gap=sign*(roadEdge-(sign>0?row.hi:row.lo))
        if(gap<-.1||gap>.55)continue
        for(const u of row.dividers)if(Math.abs(at-u)<.42)at=u+(at<u?-.42:.42)
        if(at>row.x&&at<row.xx)setback=Math.max(setback,gap+.335)
      }
      const z=roadEdge-sign*setback
      drain(at,z,sign,setback)
      batch.add(grate,at,.0004,z,.549,.002,.391,0,false)
    }
  }
  // A straight alley drains along its main axis, not around the blind
  // corner. Stop at the returns and the passing-place opening.
  const main=spec.roads?.[0]
  if(spec.theme==='hutong'&&main&&main.w>main.l)for(const wall of layout.walls){
    if(wall.kind!=='brickwall'||wall.w<7)continue
    const side=Math.sign(wall.z),edge=wall.z-side*wall.l/2
    if(Math.abs(edge-(side>0?main.z+main.l:main.z))>.001)continue
    const z=edge-side*.303
    for(let x=wall.x-wall.w/2+3.62;x<wall.x+wall.w/2-.8;x+=11.71){
      if(x<=main.x+.72||x>=main.x+main.w-.72)continue
      drain(x,z,side,.303)
      batch.add(grate,x,.0004,z,.549,.002,.391,0,false)
    }
  }
  for(const road of spec.roads||[]){
    if(Math.max(road.w,road.l)<7)continue
    const n=road.w>road.l
    const span=Math.max(road.w,road.l)
    for(let d=3.2;d<span-1.2;d+=13.4){
      const x=road.x+(n?d:.48*road.w),z=road.z+(n?.43*road.l:d)
      lidJoint(x,z)
      const lid=cover(root,new T.CircleGeometry(.365,40),iron,x,.0012,z,null,false)
      lid.rotation.x=-Math.PI/2
    }
  }
  batch.finish()
  return {stone,shadeTrees:(atlas,crowns)=>canopyShade(contact,atlas,crowns)}
}
