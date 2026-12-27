import * as T from 'three'
import {banks,obstacles,stores,belts} from '../sim/gate-layout.js'
import stoneImage from '../../assets/terminal-stone.webp'
import {mesh} from './primitives.js'
import {surfaceBatch} from './structures.js'

// Physical scale and colour are independent of the lightmap resolution.
export function gateFloor(root,finishes,night){
  const stone=new T.TextureLoader().load(stoneImage)
  stone.colorSpace=T.SRGBColorSpace
  stone.wrapS=stone.wrapT=T.MirroredRepeatWrapping
  stone.anisotropy=8
  const pile=finishes?.('carpet')
  const c=document.createElement('canvas')
  c.width=1536
  c.height=864
  const g=c.getContext('2d')
  g.scale(c.width/68,c.height/38)
  g.translate(44,92)
  function rect(x,z,w,h,color){
    g.fillStyle=color
    g.fillRect(x,z,w,h)
  }
  rect(-44,-92,68,38,night?'#877f79':'#b1aca4')
  // The seating is a regular grid. The mask follows its coordinates.
  const nearest=axis=>[...new Set(banks.map(row=>row[axis]))].map(v=>'abs(p.'+(axis?'y':'x')+'-('+v.toFixed(2)+'))')
    .reduce((a,b)=>'min('+a+','+b+')')
  // Cool bounce from the apron falls off towards the rear shops.
  // Direct light now uses the actual mullions and overhead glazing.
  const wash=g.createLinearGradient(0,-54,0,-88)
  for(const [u,a] of [[0,.24],[.19,.105],[.68,.022],[1,0]])
    wash.addColorStop(u,'rgba(219,235,252,'+(night?.05*a:a)+')')
  rect(-44,-92,68,38,wash)
  function pool(x,z,w,d,color='rgba(14,20,27,.48)'){
    g.save()
    g.translate(x,z)
    g.scale(w,d)
    const shade=g.createRadialGradient(0,0,.3,0,0,1)
    shade.addColorStop(0,color)
    shade.addColorStop(1,'transparent')
    rect(-1,-1,2,2,shade)
    g.restore()
  }
  for(const item of [...obstacles,...stores.filter((_,i)=>i!==2)]){
    const [x,z,w,h]=item
    if(stores.includes(item)){
      pool(x,z+h,1.5*w,4,'rgba(255,190,121,.38)')
    }else if(banks.includes(item)){
      for(const side of [-1,1]){
        pool(x,z+.32*side,w*1.26,1.12,'rgba(14,22,31,.45)')
        for(const end of [-1,1]){
          const u=x+end*1.99,v=z+side*.7
          pool(u,v,.35,.30,'rgba(8,13,19,.66)')
          pool(u,v,.16,.112,'rgba(6,8,11,.77)')
        }
      }
    }else if(belts.includes(item)){
      for(let i=-1;i<=1;i++){
        pool(x,z+i*2.46,.286,.286,'rgba(18,21,27,.37)')
        pool(x,z+i*2.46,.194,.194,'rgba(0,0,10,.74)')
      }
    }else{
      pool(x,z,w*1.4+.21,h*1.65+.24)
      if(Math.abs(w-h)<.01)pool(x,z,w*.94,h*.94,'rgba(4,13,24,.65)')
      else for(const s of [-1,1]){
        pool(x,z+s*h*.82,w*1.18,.19,'rgba(12,23,36,.52)')
        pool(x+s*w*.84,z,.18,h*1.13,'rgba(10,18,32,.45)')
      }
    }
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const floor=new T.MeshStandardMaterial({map,roughness:.51,metalness:.018,envMapIntensity:.25})
  floor.userData.textures=[stone,...pile?[pile.map,pile.normalMap,pile.roughnessMap]:[]]
  const polish={image:{value:null},on:{value:0},size:{value:new T.Vector2()}}
  floor.onBeforeCompile=shader=>{
    shader.uniforms.gateImage=polish.image
    shader.uniforms.gateReflect=polish.on
    shader.uniforms.gateSize=polish.size
    shader.uniforms.terrazzo={value:stone}
    shader.uniforms.carpetPile={value:pile?.map||stone}
    shader.vertexShader='varying vec3 pointHall,eyeHall;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      pointHall=position;
      eyeHall=(-mvPosition.xyz)*mat3(modelViewMatrix);`)
    shader.fragmentShader='varying vec3 pointHall,eyeHall; uniform sampler2D terrazzo,carpetPile,gateImage; uniform float gateReflect; uniform vec2 gateSize;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 p=pointHall.xz;
      vec2 block=p/1.2;
      vec2 tile=fract(block);
      vec2 seam=min(tile,1.-tile);
      float joint=min(seam.x,seam.y);
      float footprint=max(.0003,min(.15,max(fwidth(block.x),fwidth(block.y))));
      float edge=(1.-smoothstep(.0003,.0029+footprint,joint))*min(1.,.0032/footprint);
      float bevel=(1.-smoothstep(.0,.006+footprint,joint))*min(1.,.005/footprint);
      float lot=fract(sin(dot(floor(block),vec2(11.13,92.44)))*127.24);
      vec3 fleck=texture2D(terrazzo,p/1.72).rgb;
      float border=max(${nearest(0)}-3.55,${nearest(1)}-2.20);
      float carpet=1.-smoothstep(-.012,.012,border);
      vec2 weave=p*2.;
      float nap=mod(floor(weave.x)+floor(weave.y),2.);
      vec3 yarn=texture2D(carpetPile,mix(p,p.yx,nap)*1.39).rgb;
      vec3 woven=vec3(.178,.246,.269)*(.74+nap*.088+2.35*yarn.g);
      vec3 stoneLight=.435+1.08*fleck+.055*lot-.42*edge+.1*bevel;
      outgoingLight*=mix(stoneLight,woven,carpet);
      outgoingLight*=1.-.39*(1.-smoothstep(.012,.041,abs(border-.025)));
      // Low, diffuse interreflection from the wood lining and storefronts.
      outgoingLight+=diffuseColor.rgb*vec3(.19,.162,.116)*mix(stoneLight,woven,carpet);
      // Cut dark stone strips and narrow brass fillets on the same
      // plane, rather than baking blurry lines into the light field.
      float vertical=min(abs(abs(p.x+12.)-2.),abs(abs(p.x-12.5)-1.95));
      float lanes=max(vertical,max(-78.-p.y,p.y+54.));
      float crossbar=abs(abs(p.y+80.)-2.);
      float through=abs(abs(p.x+12.)-2.55);
      float band=min(lanes,min(crossbar,max(through,p.y+82.)));
      band=mix(band,through,1.-smoothstep(-85.,-83.,p.y));
      float aa=min(.06,.55*footprint);
      float borderStone=1.-smoothstep(.081-aa,.081+aa,band);
      float brass=1.-smoothstep(.009-min(.008,aa),.009+aa,abs(band-.056));
      brass*=min(1.,.016/aa);
      outgoingLight*=mix(vec3(1.),vec3(.19,.249,.274),borderStone);
      outgoingLight=mix(outgoingLight,vec3(.47,.33,.17)*(.98+.42*fleck.g),brass);
      if(gateReflect>.001&&carpet<1.){
        vec2 screen=gl_FragCoord.xy/gateSize;
        float facing=clamp(normalize(eyeHall).y,.0,1.);
        float graze=pow(1.-facing,3.);
        float wear=clamp((fleck.g-.42)*1.65,-.31,.38);
        vec2 distortion=vec2(fleck.r-fleck.g-.036,wear);
        vec2 samplePos=vec2(screen.x,1.-screen.y)+distortion*vec2(.006,.012);
        float rough=1.02+1.55*(1.-facing)+wear+.65*edge;
        // Keep the blur radius proportional to the reflection target. The
        // implicit texture bias would depend on the main view resolution.
        rough+=log2(float(textureSize(gateImage,0).x)/512.);
        vec3 live=textureLod(gateImage,samplePos,max(0.,rough)).rgb;
        float sheen=(.139+.248*graze)*(1.-.65*edge)*(1.-carpet)*(.99-wear*.34);
        outgoingLight=mix(outgoingLight,live,sheen*gateReflect);
      }
      #include <opaque_fragment>`)
  }
  const field=surfaceBatch()
  field.quad([-44,0,-92],[-44,0,-54],[24,0,-54],[24,0,-92],0xffffff,[0,1,0,0,1,0,1,1])
  const slab=mesh(root,field.geometry(),floor)
  slab.userData.polish=polish
  slab.receiveShadow=true
  // Block the runway, apron and landscape before they are shaded.
  slab.renderOrder=-2
  slab.name='Departures terrazzo'
  return slab
}

// Glazing and self-lit signs transmit light. The opaque envelope and
// equipment share the same sun and shadow atlas as the passengers.
export function shadeConcourse(root){
  root.traverse(o=>{
    if(!o.isMesh||o.material.transparent||!o.material.isMeshStandardMaterial)return
    o.receiveShadow=true
    if(o.name!=='Departures terrazzo')o.castShadow=true
  })
}
