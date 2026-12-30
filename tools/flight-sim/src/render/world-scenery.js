import {obstacle,stationHalls} from './ground-obstacles.js'
import * as T from 'three'
import {stands,apronEnd,apronX,sideOf} from '../sim/taxiways.js'
import {rad} from '../sim/regions.js'
import {firstHall} from '../sim/walk.js'
import {canvas} from './terrain.js'
import {panel,cladding} from './airside.js'
import {mesh,group,boxes,randomSequence} from './primitives.js'
import {surfaceBatch,structural} from './structures.js'

// The walkable terminal uses separate storeys and interior-only street
// backdrops. The exterior follows the stand transform and the same roof spans.
function stationShell(root,materials,night){
  const terminal=group(root)
  const roof=surfaceBatch(),wall=surfaceBatch(),parts=[]
  function hall(x,z,n,span,depth,base,rise){
    const height=u=>base+4*rise*u*(1-u)
    const front=z+depth/2,back=z-depth/2
    const point=(u,y,v)=>[u,y,v]
    for(let b=0;b<n;b++){
      const ox=x+(b-n/2)*span
      const bands=Math.ceil(depth/20)
      for(let j=0;j<14;j++){
        const u=ox+span*j/14,v=ox+span*(j+1)/14
        const h=height(j/14),k=height((j+1)/14)
        const light=j===6||j===7
        for(let t=0;t<bands;t++){
          const l=back-1+(depth+2)*t/bands,r=l+(depth+2)/bands
          const m=j%4/4
          roof.quad(point(u,h,l),point(v,k,l),point(v,k,r),point(u,h,r),
            light?0x7395a7:b%3?0xe2e4df:0xd0d3d1,panel('roof',m,0,m+.25,1))
        }
        for(const edge of [front,back]){
          const a=j/14,c=(j+1)/14
          wall.quad([u,0,edge],[v,0,edge],[v,k,edge],[u,h,edge],0xabbac3,[a,0,c,0,c,k/(base+rise),a,h/(base+rise)])
        }
      }
      parts.push([ox,base+.08,z,.47,.34,depth+2,0x697883])
      for(const edge of [front,back])for(let j=0;j<4;j++){
        const p=ox+span*j/4
        parts.push([p,base*.5,edge,.26,base,.58,0x9ba4a6])
      }
    }
    for(const sign of [-1,1]){
      const end=x+sign*n*span*.5
      wall.quad([end,0,back],[end,0,front],[end,base,front],[end,base,back],0x99a7b3,[0,0,depth/21,0,depth/21,.82,0,.82])
      parts.push([end,base,z,.38,.52,depth+2,0x88929b],[end,5.48,z,.47,.49,depth,0xc5c7c7],
        [x,5.48,z+sign*depth*.5,n*span,.48,.61,0xd1d1cc])
      for(let q=back;q<=front;q+=4)parts.push([end,base*.5,q,.46,base,.144,0x98a5af])
    }
  }
  for(const [u,v,n,span,d,y,rise] of stationHalls)hall(u,v,n,Math.min(span,99.8/n),d,y,rise)
  // Raised drop-off viaduct with canopy, columns and parapets.
  parts.push([-12,5.28,-195.75,99.8,.58,15.5,0x6d787e],[-12,10.96,-195.75,99.8,.38,15.5,0x9caaae],
    [-12,5.93,-203.42,99.8,.71,.28,0xd3d6d4])
  for(let i=-6;i<=6;i++){
    const x=-12+7.61*i
    parts.push([x,5.35,-201.4,.48,10.7,.48,0xc5c7c6],[x,2.57,-191.7,.86,5.14,.86,0x85898b],
      [x,11.2,-195.75,.14,.14,15.5,0xc8cccc])
    for(const z of [-191,-200])parts.push([x,11.23,z,8.34,.16,1.8,0x6e8897])
  }
  // Retracted rotunda and telescoping link. Keep the cab clear of the nose.
  const link=[[-12,6.42,-48.6,3.6,3.24,11.2,0xadb9bf],[-12,8.17,-48.6,3.91,.29,11.6,0xe2e4e3],
    [-12,4.67,-48.6,3.94,.27,11.4,0x65727c],[-12,6.36,-43.18,3.87,3.66,1.56,0x414955],
    [-12,6.52,-42.37,3.26,2.67,.18,0x687c85],[-12,2.26,-45.2,.92,4.52,.92,0x7c8586],
    [-12,.5,-45.2,2.76,1,1.35,0x282e32],[-12,1.14,-45.2,3.23,.42,1.59,0xeec24b]]
  for(const k of [-1,1])for(let i=0;i<7;i++)
    link.push([-12+k*1.81,6.61,-53.25+i*1.41,.08,1.63,1.29,0x455f71])
  // Folded rubber bellows, telescoping seals, drive column and tread plates.
  for(const k of [-1,1]){
    for(let j=0;j<7;j++)link.push([-12+k*1.84,6.63,-53.25+j*1.41,.049,.062,1.284,0x8d9faa],
      [-12+k*1.834,5.72,-53.25+j*1.41,.086,.079,1.396,0x56626e])
    for(const h of [4.86,5.19,7.54,7.93])link.push([-12+k*1.82,h,-48.99,.094,.06,9.84,0x526272])
    for(let i=0;i<6;i++)link.push([-12+k*1.938,6.32,-43.81+.244*i,.078,3.45,.121,0x232b32])
    link.push([-12+k*.61,2.95,-45.2,.169,3.26,.167,0x465765],[-12+k*.61,1.94,-45.2,.25,1.16,.249,0x9eacb2])
    for(const z of [-46.65,-49.93])link.push([-12+k*1.868,6.44,z,.096,3.22,.183,0x687780])
    for(let i=0;i<6;i++)link.push([-12+k*(.23+i*.237),1.13,-44.38,.138,.342,.046,0x2f3236])
  }
  for(let j=0;j<6;j++)link.push([-12,8.14,-43.81+.244*j,3.924,.122,.117,0x2d3339])
  const glazing=new T.MeshStandardMaterial({map:materials.terminal,vertexColors:true,roughness:.36,metalness:.19,side:T.DoubleSide,
    emissiveMap:materials.terminal,emissive:night?0xffdcaa:0x0d1525,emissiveIntensity:night?.68:.18})
  structural(mesh(terminal,wall.geometry(),glazing))
  const sheet=mesh(terminal,roof.geometry(),cladding(materials.airside,.53,.16))
  sheet.castShadow=true
  const steel=new T.MeshLambertMaterial()
  structural(boxes(terminal,steel,parts))
  structural(boxes(terminal,steel,link)).name='Retracted jetway'
  return terminal
}

// Keep the same fixed gates in cockpit, chase and world views. Share geometry
// and maps. When boarding, only the occupied gate needs a furnished interior.
export function stationRow(root,materials,night,side,shade,shadow){
  const prototype=stationShell(root,materials,night)
  const shells=stands.map(({s},i)=>{
    const shell=i?prototype.clone():prototype
    if(i)root.add(shell)
    shell.position.set(side*apronX,0,-s)
    shell.rotation.y=-side*Math.PI/2
    function block(kind,u,v,width,depth,top,bottom=0){
      const x=side*(apronX-v),z=-s+side*u
      obstacle(root,kind,x,z,depth,width,top,bottom)
      if(!bottom)root.userData.barriers.push([x,z,depth/2,width/2])
      shade.push([x,z,depth+7,width+7])
      if(kind==='terminal')shadow?.objects([[x,top*.5,z,depth,top,width]])
    }
    for(const [u,v,n,span,d,y,rise] of stationHalls)block('terminal',u,v,Math.min(n*span,99.8),d,y+rise)
    block('terminal',-12,-195.75,99.8,15.5,11.2,4.98)
    for(let j=-6;j<=6;j++)block('terminal',-12+7.61*j,-201.4,.48,.48,10.7)
    block('jetway',-12,-48.15,3.94,11.8,8.32,4.53)
    block('jetway',-12,-45.2,3.23,1.59,1.35)
    block('jetway',-12,-45.2,.92,.92,4.55,1.35)
    return shell
  })
  root.userData.standShells=shells
  root.userData.stowed=shells.map(shell=>shell.getObjectByName('Retracted jetway'))
  for(const [i,shell] of shells.entries()){
    const sign=canvas(256,128),c=sign.getContext('2d')
    c.fillStyle='#1b2025';c.fillRect(0,0,256,128)
    c.fillStyle='#ffd151';c.font='bold 111px Arial, sans-serif';c.textAlign='center'
    c.fillText(stands[i].id,128,103)
    const map=new T.CanvasTexture(sign)
    map.colorSpace=T.SRGBColorSpace
    mesh(shell,new T.PlaneGeometry(5.2,2.6),new T.MeshBasicMaterial({map}),0,9.55,-53.62)
  }
}

export function showStations(data,connected,observer){
  data.standShells?.forEach((shell,i)=>{
    shell.visible=!!observer||i!==connected
    data.stowed[i].visible=i!==connected
  })
}

// A service-road and apron weathering atlas in runway metres. Alpha preserves
// the joints, markings and shadows on the existing 3D taxi surfaces below.
const sheetWidth=703,sheetCenter=554.5,inset=58.5
function aprons(parent,r,night){
  const hk=r.id==='hk',side=sideOf(r),L=r.length,first=firstHall(r)
  const tile=canvas(1280,4096),c=tile.getContext('2d'),rand=randomSequence(8114)
  const length=L-2*inset,h=tile.height/length,w=tile.width/sheetWidth
  c.setTransform(0,-h,side*w,0,tile.width/2-side*w*sheetCenter,h*(L-inset))
  function rect(s,x,l,d,tint){
    c.fillStyle=tint;c.fillRect(s-l/2,x-d/2,l,d)
  }
  function line(points,size,color,dash=[]){
    c.beginPath()
    for(const p of points)c.lineTo(...p)
    c.lineWidth=size;c.strokeStyle=color;c.setLineDash(dash);c.stroke()
  }
  function road(points,size=13){
    c.lineJoin='round'
    line(points,size+6,'#858886')
    line(points,size+1.2,'#d4d8cd')
    line(points,size,'#434d51')
    line(points,size-4,'#5e6566')
    line(points,.54,'#e4e8dc',[3.4,4.7])
  }
  function parking(s,x,l,d){
    rect(s,x,l+4,d+5,'#bdbeb0')
    rect(s,x,l,d,'#565d61')
    const tones=['#e4dfdb','#d1d1cc','#e2e3e1','#202f3e','#111b25','#8d9295','#325270','#9f4f43']
    for(let i=-l/2+9;i<l/2-8;i+=2.9){
      for(let j=-d/2+3;j<d/2-9;j+=16){
        for(const sign of [0,1]){
          const u=s+i,v=x+j+sign*5.34
          rect(u-1.36,v,.22,5.2,'#dee2df')
          if(rand()>.77)continue
          const z=v+rand()*.34
          rect(u+.29,z+.41,2.44,4.95,'#1b2229')
          rect(u,z,1.98,4.58,tones[Math.floor(rand()*tones.length)])
          rect(u,z+.83,1.73,.81,'#394a54')
          rect(u,z-1.11,1.67,.82,'#36414a')
        }
      }
    }
    line([[s-l/2+3,x],[s+l/2-3,x]],.6,'#e8e2cc',[2,5])
  }
  for(let i=0;i<580;i++){
    const l=6.33*(1+Math.floor(rand()*8)),d=6.33*(1+Math.floor(rand()*4))
    rect(60+Math.floor(rand()*(L-120)/6.33)*6.33,218+6.33*Math.floor(rand()*109),l,d,rand()>.35?'#55606a24':'#dbd7ca3a')
  }
  for(let i=0;i<100;i++){
    const u=85+rand()*(L-160),v=240+rand()*172
    const q=c.createRadialGradient(u,v,1,u,v,9+rand()*22)
    q.addColorStop(0,'#23211c32');q.addColorStop(1,'#26282200')
    c.fillStyle=q;c.fillRect(u-34,v-34,68,68)
  }
  const trunk=852
  for(const v of [trunk-15,trunk+15])rect(L/2,v,L,6,'#536247')
  road([[60,trunk],[L-60,trunk]],19)
  const roadX=553
  for(const s of [82,apronEnd+22])road([[s,trunk],[s,roadX]],9)
  road([[68,roadX],[apronEnd+22,roadX]],12)
  for(const s of [first-37,first+352,hk?2613:2016,L-75]){
    road([[s,trunk],[s,416],[s+18,392],[s+18,322]],9)
  }
  road([[82,553],[82,421],[146,421]],12)
  road([[82,584],[apronEnd+22,584]],9)
  for(const s of [136,289,424,624,820])road([[s,553],[s,584]],8)
  parking(212,569,130,17)
  parking(354,569,106,17)
  for(const [s,x,l,d] of [[first+102,804,209,59],[first+482,682,212,168],[first+710,674,185,148],
    [first+1050,800,338,51],[first+1400,800,282,51],[L-512,707,225,118]]){
    if(s+l/2>L-361)continue
    parking(s,x,l,d)
    road([[s+l*.5-4,x],[s+l*.5-4,trunk]],8)
  }
  for(const off of [-1,1]){
    const edge=off===-1?96:L-98
    road([[edge,835],[edge,794],[edge-off*226,794]],8)
  }
  for(const {s} of stands){
    for(let i=0;i<4;i++){
      const x=272+rand()*65,span=6+rand()*9
      const grad=c.createRadialGradient(s,x,1,s,x,span)
      grad.addColorStop(0,'#25292a77');grad.addColorStop(1,'#25292a00')
      c.fillStyle=grad;c.fillRect(s-span,x-span,2*span,2*span)
    }
    for(const d of [-5.35,5.35])line([[s+d,203],[s+d,324]],1.58,'#352d2940')
    for(const k of [-1,1])line([[s+k*43,251],[s+k*43,350],[s+k*23,371]],.65,'#dfd7c8')
  }
  const map=new T.CanvasTexture(tile)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const layer=mesh(parent,new T.PlaneGeometry(sheetWidth,length,10,Math.ceil(length/72)),new T.MeshBasicMaterial({map,transparent:true,
    color:night?0x394359:0xc2cacc,opacity:night?.68:.81,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.16,polygonOffsetUnits:-4}),side*sheetCenter,.025,-L/2)
  layer.rotation.x=-Math.PI/2
  layer.renderOrder=-1
  return layer
}

function shoreline(root,proj,ground,region,night){
  // Reproject the actual offline satellite atlas over sea-level terrain. The
  // elevation mesh remains in front on the hills. Blend off at the tile edges.
  const p=proj.local(.5,.5)
  const mat=new T.MeshBasicMaterial({map:ground.material.map,transparent:true,
    color:night?0x34405a:0xcedae2,depthWrite:false})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 edge=min(vMapUv,1.-vMapUv);
      diffuseColor.a*=smoothstep(.005,.09,min(edge.x,edge.y));`)
  }
  const coast=mesh(root,new T.PlaneGeometry(proj.width,proj.height,64,48),mat,p.x,-1.2,-p.s)
  coast.rotation.set(-Math.PI/2,region.bearing*rad,0,'YXZ')
  coast.renderOrder=3
  return coast
}

// The two route airports share a mutable world object. Pin the projection,
// terrain and runway together for the lifetime of this particular field.
export function worldScenery(scene,{proj,ground},{region},night){
  const blend=ground.material.userData.atlasMix
  const frustum=new T.Frustum(),clip=new T.Matrix4()
  // Preload a little beyond the visible edge. These coordinates are in the
  // same runway frame as the camera, including the mirrored Hong Kong apron.
  const margin=48
  const bounds=new T.Box3().setFromCenterAndSize(
    new T.Vector3(sideOf(region)*sheetCenter,.025,-region.length/2),
    new T.Vector3(sheetWidth+2*margin,2,region.length-2*inset+2*margin))
  let root,apron,coast,timer=null,closed=false
  function inView(camera){
    if(!camera)return true
    camera.updateMatrixWorld()
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    return frustum.setFromProjectionMatrix(clip).intersectsBox(bounds)
  }
  function release(layer){
    layer.removeFromParent()
    layer.geometry.dispose()
    layer.material.dispose()
  }
  function evict(){
    timer=null
    if(apron&&!apron.visible){
      const map=apron.material.map
      release(apron)
      map.dispose()
      map.image.width=map.image.height=0
      apron=null
    }
    // The shoreline borrows the DEM's map, also sampled by grass and city
    // shaders. Only its material and mesh belong to this layer.
    if(coast&&!coast.visible){
      release(coast)
      coast=null
    }
    if(root&&!apron&&!coast){
      root.removeFromParent()
      root=null
    }
  }
  // Only the world survey supplies a pose. Service and spotter cameras also
  // have observer coordinates but use the physical airport surfaces.
  function update(pose,camera){
    if(closed)return
    const survey=!!pose&&scene.visible
    const weight=survey?T.MathUtils.smoothstep(pose.y,90,1320):0
    if(blend)blend.value=weight*.94
    const showApron=survey&&inView(camera)
    if(showApron||weight>0)root??=group(scene)
    if(!root)return
    if(showApron)apron??=aprons(root,region,night)
    if(weight>0)coast??=shoreline(root,proj,ground,region,night)
    if(apron)apron.visible=showApron
    if(coast){
      coast.visible=weight>0
      coast.material.opacity=weight*.93
    }
    root.visible=showApron||weight>0
    // A paused survey may never request another frame. Keep the uploaded
    // atlas through quick camera changes, then reclaim both canvas and GPU.
    if(showApron){
      if(timer!==null)clearTimeout(timer)
      timer=null
    }else if(timer===null&&(apron||!root.visible))timer=setTimeout(evict,6000)
  }
  update.dispose=()=>{
    if(closed)return
    closed=true
    if(timer!==null)clearTimeout(timer)
    if(blend)blend.value=0
    if(apron)apron.visible=false
    if(coast)coast.visible=false
    evict()
  }
  return update
}
