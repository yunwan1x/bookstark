import * as T from 'three'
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
  hall(-12,-140,6,18,96,13.56,1.5)
  hall(-10,-73,3,68/3,38,13.15,3.3)
  // Raised drop-off viaduct with canopy, columns and parapets.
  parts.push([-12,5.28,-195.75,117,.58,15.5,0x6d787e],[-12,10.96,-195.75,109,.38,15.5,0x9caaae],
    [-12,5.93,-203.42,117,.71,.28,0xd3d6d4])
  for(let i=-6;i<=6;i++){
    const x=-12+8.5*i
    parts.push([x,5.35,-201.4,.48,10.7,.48,0xc5c7c6],[x,2.57,-191.7,.86,5.14,.86,0x85898b],
      [x,11.2,-195.75,.14,.14,15.5,0xc8cccc])
    for(const z of [-191,-200])parts.push([x,11.23,z,8.34,.16,1.8,0x6e8897])
  }
  const glazing=new T.MeshStandardMaterial({map:materials.terminal,vertexColors:true,roughness:.36,metalness:.19,side:T.DoubleSide,
    emissiveMap:materials.terminal,emissive:night?0xffdcaa:0x0d1525,emissiveIntensity:night?.68:.18})
  structural(mesh(terminal,wall.geometry(),glazing))
  const sheet=mesh(terminal,roof.geometry(),cladding(materials.airside,.53,.16))
  sheet.castShadow=true
  structural(boxes(terminal,new T.MeshLambertMaterial(),parts))
  return terminal
}

// A service-road and apron weathering atlas in runway metres. Alpha preserves
// the joints, markings and shadows on the existing 3D taxi surfaces below.
function aprons(parent,a,night){
  const r=a.region,hk=r.id==='hk',side=hk?-1:1,L=r.length,first=firstHall(r)
  const tile=canvas(1280,4096),c=tile.getContext('2d'),rand=randomSequence(8114)
  const h=tile.height/(L-117),w=tile.width/703
  c.setTransform(0,-h,side*w,0,tile.width/2-side*w*554.5,h*(L-58.5))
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
  for(const s of [82,447,first-37,first+352,(hk?2332:2016),L-75]){
    road([[s,trunk],[s,416],[s+18,392],[s+18,s===82||s===447?251:322]],9)
  }
  road([[100,251],[465,251],[491,298],[first-19,298],[first-19,393]],7)
  if(a.full){
    road([[83,553],[135,553],[180,531],[391,531],[422,554],[447,554]])
    road([[82,584],[446,584]],9)
    for(const s of [136,289,424])road([[s,542],[s,584]],8)
    parking(212,560,130,33)
    parking(354,560,106,33)
  }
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
  for(const s of [226,366]){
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
  const layer=mesh(parent,new T.PlaneGeometry(703,L-117,10,Math.ceil((L-117)/72)),new T.MeshBasicMaterial({map,transparent:true,
    color:night?0x394359:0xc2cacc,opacity:night?.68:.81,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.16,polygonOffsetUnits:-4}),side*554.5,.025,-L/2)
  layer.rotation.x=-Math.PI/2
  layer.renderOrder=-1
}

export function worldScenery(scene,geo,a,materials,night){
  const root=group(scene)
  const terminal=stationShell(root,materials,night)
  aprons(root,a,night)
  // Reproject the actual offline satellite atlas over sea-level terrain. The
  // elevation mesh remains in front on the hills. Blend off at the tile edges.
  const p=geo.proj.local(.5,.5)
  const mat=new T.MeshBasicMaterial({map:geo.ground.material.map,transparent:true,
    color:night?0x34405a:0xcedae2,depthWrite:false})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 edge=min(vMapUv,1.-vMapUv);
      diffuseColor.a*=smoothstep(.005,.09,min(edge.x,edge.y));`)
  }
  const coast=mesh(root,new T.PlaneGeometry(geo.proj.width,geo.proj.height,64,48),mat,p.x,-1.2,-p.s)
  coast.rotation.set(-Math.PI/2,a.region.bearing*rad,0,'YXZ')
  coast.renderOrder=3
  const blend=geo.ground.material.userData.atlasMix
  return (pose,station)=>{
    root.visible=!!pose
    const height=pose?.y||0
    const weight=T.MathUtils.smoothstep(height,90,1320)
    if(blend)blend.value=weight*.94
    if(!pose)return
    coast.visible=weight>0
    mat.opacity=weight*.93
    terminal.visible=!!station
    if(station){
      terminal.position.copy(station.position)
      terminal.quaternion.copy(station.quaternion)
    }
  }
}
