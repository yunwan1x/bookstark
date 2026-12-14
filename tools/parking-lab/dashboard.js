import {makeHands} from './hands.js'
import * as T from 'three'
import {screenMount} from './monitor.js'
import {worldLight} from './world-light.js'

export function gaugeText(s,cfg){
  const status=s.hold?'驻停':'行驶中'
  if(cfg.measure)return '测量中   ·   已驻停'
  if(cfg.quiz||!cfg.coach||cfg.unassisted)return status
  return '最近  '+Math.round(s.gap*100)+' cm     '+status
}

// Independent of the DOM so the visibility solver can use the exact same
// mount and opaque torus. The spokes are a separate alpha-tested layer.
export function wheelMount({w,h,l}){
  const mount=new T.Group()
  mount.position.set(-.21*w,.61*h-.104,Math.min(-.456,-.192*l+.30+.175))
  mount.rotation.x=-.297
  return mount
}
export const rotorAngle=wheel=>-wheel*Math.PI/180
const faceWidth=.366, cutoff=.43
let mask
// Keep a single alpha channel, sampled at texel centres. The same cutout
// governs pointer picking and visibility. At a transparent gap a ray may
// still hit the physical rim, hub or shaft behind the cutout.
function readMask(img){
  if(mask)return
  const w=img.naturalWidth,h=img.naturalHeight
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  ctx.drawImage(img,0,0)
  const bytes=ctx.getImageData(0,0,w,h).data
  const alpha=new Uint8Array(w*h)
  for(let i=0;i<alpha.length;i++)alpha[i]=bytes[4*i+3]
  mask={w,h,alpha}
}
function opaqueUV(u,v){
  // No texture is available in the DOM-free mathematical tests.
  if(!mask)return false
  const {w,h,alpha}=mask
  const x=Math.min(w-1,Math.max(0,u*w-.5)),y=Math.min(h-1,Math.max(0,(1-v)*h-.5))
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  const k=i+j*w,l=Math.min(i+1,w-1)+j*w,m=j<h-1?w:0
  return (1-b)*((1-a)*alpha[k]+a*alpha[l])+b*((1-a)*alpha[k+m]+a*alpha[l+m])>=cutoff*255
}
export function opaqueSpoke(x,y){return opaqueUV(.5+x/faceWidth,.5+y/faceWidth)}
function wheelLeatherMat(color,rough=0.52){
  return new T.ShaderMaterial({
    uniforms:{
      base:{value:new T.Color(color)},
      rough:{value:rough},
      outdoorEnv:worldLight.outdoorEnv,
      sunDirW:worldLight.sunDirW,
      alleyShade:worldLight.alleyShade,
    },
    vertexShader:`varying vec3 nw,vw,wp;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        wp=w.xyz; nw=normalize(mat3(modelMatrix)*normal); vw=cameraPosition-w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`uniform vec3 base,sunDirW; uniform float rough,outdoorEnv,alleyShade;
      varying vec3 nw,vw,wp;
      float hash(vec3 p){ p=fract(p*vec3(.1031,.11369,.13787)); p+=dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z)-.5; }
      void main(){
        vec3 N=normalize(nw), V=normalize(vw);
        N*=dot(N,V)<0.?-1.:1.;
        float grain=hash(floor(wp*650.))*.06;
        float ndv=clamp(dot(N,V),0.,1.);
        float fres=.04+.96*pow(1.-ndv,4.5);
        vec3 c=base*(.78+.22*max(N.y,0.)+grain);
        if(outdoorEnv>.5){
          vec3 sDir=normalize(sunDirW);
          float sDiff=max(dot(N,sDir),0.)*(1.-alleyShade*.40);
          float nh=max(dot(N,normalize(V+sDir)),0.);
          c=base*(.48+.30*max(N.y,0.)+.68*sDiff+grain);
          c+=vec3(.68,.78,.92)*fres*(.16-rough*.10)+vec3(1.,.94,.82)*pow(nh,mix(64.,16.,rough))*(.12+.22*sDiff);
        }else{
          c+=vec3(.55,.62,.70)*fres*.10;
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}
function wheelFaceMat(tex){
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{
      map:{value:tex},
      cutoff:{value:cutoff},
      outdoorEnv:worldLight.outdoorEnv,
      sunDirW:worldLight.sunDirW,
      alleyShade:worldLight.alleyShade,
    },
    vertexShader:`varying vec2 vUv; varying vec3 nw,vw,lp;
      void main(){
        vUv=uv; lp=position;
        vec4 w=modelMatrix*vec4(position,1.);
        nw=normalize(mat3(modelMatrix)*normal); vw=cameraPosition-w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`uniform sampler2D map; uniform vec3 sunDirW; uniform float cutoff,outdoorEnv,alleyShade;
      varying vec2 vUv; varying vec3 nw,vw,lp;
      void main(){
        vec4 samp=texture2D(map,vUv);
        if(samp.a<cutoff)discard;
        vec3 texLin=samp.rgb;
        vec3 N=normalize(nw), V=normalize(vw);
        N*=dot(N,V)<0.?-1.:1.;
        float ndv=clamp(dot(N,V),0.,1.);
        float fres=.04+.96*pow(1.-ndv,4.5);
        // Distinguish brushed metallic spoke trim from dark leather rim/airbag via luminance
        float luma=dot(texLin,vec3(.299,.587,.114));
        float metal=smoothstep(.16,.44,luma);
        vec3 c;
        if(outdoorEnv>.5){
          vec3 sDir=normalize(sunDirW);
          float sDiff=max(dot(N,sDir),0.)*(1.-alleyShade*.42);
          float nh=max(dot(N,normalize(V+sDir)),0.);
          // Subtle sky reflection + crisp sunlit sheen on leather rim and brushed aluminum spokes
          float topLit=.68+.32*max(N.y,0.);
          c=texLin*(.62*topLit+.58*sDiff);
          vec3 specCol=mix(vec3(.88,.93,1.),vec3(1.,.95,.86),metal);
          c+=specCol*(pow(nh,mix(24.,72.,metal))*(.10+.30*metal)*(.4+.6*sDiff)+fres*vec3(.55,.68,.84)*(.07+.10*metal));
        }else{
          // Keep indoor B2 garage wheel brightness faithful while adding gentle 3D rim relief
          c=texLin*(.92+.14*max(N.y,0.))+vec3(.35,.40,.46)*fres*(.03+.04*metal);
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}
export function wheelColumn(){
  const stalk=new T.Mesh(new T.CylinderGeometry(.039,.041,.32,32),wheelLeatherMat(0x14171b,.65))
  stalk.position.set(0,-.03,-.16)
  stalk.rotation.x=Math.PI/2-.17
  return stalk
}
export function wheelRotor(tex=null){
  const rotor=new T.Group()
  const hub=new T.Mesh(new T.CylinderGeometry(.074,.066,.065,48),wheelLeatherMat(0x20242a,.58))
  hub.position.z=-.029
  hub.rotation.x=Math.PI/2
  const rim=new T.Mesh(new T.TorusGeometry(.163,.019,16,100),wheelLeatherMat(0x191c20,.48))
  rim.position.z=-.007
  const face=new T.PlaneGeometry(faceWidth,faceWidth,76,76),p=face.attributes.position
  for(let i=0;i<p.count;i++){
    const r=Math.hypot(p.getX(i),p.getY(i))
    p.setZ(i,r<.141?.005+.019*Math.max(0,1-r*r/.009):.002+Math.sqrt(Math.max(0,.020**2-(r-.163)**2)))
  }
  face.computeVertexNormals()
  const spokes=new T.Mesh(face,tex?wheelFaceMat(tex):new T.MeshBasicMaterial({map:tex,alphaTest:cutoff,side:T.DoubleSide}))
  spokes.userData.wheelFace=true
  const original=spokes.raycast
  spokes.raycast=function(ray,hits){
    const found=[]
    original.call(this,ray,found)
    for(const h of found)if(opaqueUV(h.uv.x,h.uv.y))hits.push(h)
  }
  rotor.add(hub,rim,spokes)
  return {rotor,rim,spokes}
}

// Car coordinates in metres. Inclined display planes face the seated driver.
export function makeDashboard(car,feeds,textures){
  const group=new T.Group(),{w,l,h}=car
  const base=.61*h,front=-.192*l+.30,dx=-.21*w
  const tint=c=>new T.MeshBasicMaterial({color:c})
  const attach=(parent,geometry,material,x=0,y=0,z=0)=>{
    const o=new T.Mesh(geometry,material)
    parent.add(o);o.position.set(x,y,z)
    return o
  }
  function frame(parent,w,h,r,depth,z,color){
    const shape=new T.Shape()
    const x=w/2,y=h/2
    shape.moveTo(-x+r,-y);shape.lineTo(x-r,-y)
    shape.quadraticCurveTo(x,-y,x,-y+r);shape.lineTo(x,y-r)
    shape.quadraticCurveTo(x,y,x-r,y);shape.lineTo(-x+r,y)
    shape.quadraticCurveTo(-x,y,-x,y-r);shape.lineTo(-x,-y+r)
    shape.quadraticCurveTo(-x,-y,-x+r,-y)
    return attach(parent,new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:5}),tint(color),0,0,z-depth)
  }
  const cluster=new T.Group(),center=new T.Group()
  group.add(cluster,center)
  cluster.position.set(dx,base-.066,front+.022)
  cluster.rotation.x=-.30
  const {width,height,x,y,z:frontZ,tilt,yaw}=screenMount(car)
  center.position.set(x,y,frontZ)
  center.rotation.set(tilt,yaw,0,'YXZ')
  function screen(root,w,h){
    frame(root,w+.026,h+.026,.014,.058,-.0055,0x101418)
    frame(root,w+.025,h+.025,.014,.003,-.003,0x737e84)
    frame(root,w+.023,h+.023,.013,.003,-.001,0x363c42)
    frame(root,w+.021,h+.021,.012,.003,0,0x07090b)
    attach(root,new T.BoxGeometry(w-.016,.0008,.001),tint(0x525861),0,h/2+.009,.0002)
  }
  screen(cluster,.296,.082)
  screen(center,width,height)
  const monitor=[]
  for(const [i,span,x] of [[3,600,-132],[4,264,300]]){
    const mat=new T.ShaderMaterial({
      uniforms:{picture:{value:feeds[i].texture},flipped:{value:i===3}},
      vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform sampler2D picture; uniform bool flipped; varying vec2 v;
        void main(){
          vec3 c=texture2D(picture,vec2(flipped ? 1.-v.x : v.x,v.y)).rgb;
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    })
    monitor.push(attach(center,new T.PlaneGeometry(width*span/864-.001,height),mat,width*x/864,0,.001))
  }
  // Laminated glossy dark OLED glass reflection when rear camera screen is off
  const standbyGlass=attach(center,new T.PlaneGeometry(width-.002,height-.002),new T.ShaderMaterial({
    uniforms:{outdoorEnv:worldLight.outdoorEnv,sunDirW:worldLight.sunDirW},
    vertexShader:`varying vec2 vUv; varying vec3 nw,vw;
      void main(){
        vUv=uv;
        vec4 w=modelMatrix*vec4(position,1.);
        nw=normalize(mat3(modelMatrix)*normal); vw=cameraPosition-w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`uniform float outdoorEnv; uniform vec3 sunDirW;
      varying vec2 vUv; varying vec3 nw,vw;
      void main(){
        vec3 N=normalize(nw), V=normalize(vw), R=reflect(-V,N);
        float ndv=clamp(dot(N,V),0.,1.);
        float fres=.03+.97*pow(1.-ndv,4.5);
        // Deep anti-reflective OLED obsidian glass catching subtle diagonal sky/window reflection
        vec3 base=vec3(.009,.012,.016);
        float streak=smoothstep(.15,.85,vUv.y*.75+vUv.x*.35);
        vec3 env=outdoorEnv>.5?mix(vec3(.08,.12,.17),vec3(.42,.56,.72),smoothstep(.0,.75,R.y)):vec3(.07,.09,.11);
        vec3 c=base+env*(.05+.32*fres)*(0.6+0.4*streak);
        if(outdoorEnv>.5){
          float nh=max(dot(N,normalize(V+normalize(sunDirW))),0.);
          c+=vec3(.9,.88,.84)*pow(nh,90.)*.18;
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }),0,0,.0004)
  const canvas=document.createElement('canvas')
  canvas.width=900;canvas.height=250
  const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const panel=attach(cluster,new T.PlaneGeometry(.296,.082),new T.MeshBasicMaterial({map}),0,0,.001)
  let last
  function gauges(s,cfg){
    const speed=(Math.abs(s.v)*3.6).toFixed(1)
    const info=gaugeText(s,cfg)
    const key=s.gear+speed+info
    if(last===key)return
    last=key
    const sky=ctx.createRadialGradient(450,225,0,450,160,406)
    sky.addColorStop(0,'#163342');sky.addColorStop(.85,'#07141b');sky.addColorStop(1,'#05090b')
    ctx.fillStyle=sky;ctx.fillRect(0,0,900,250)
    for(let i=-20;i<=20;i++){
      ctx.fillStyle=Math.abs(i)<=4?'#8af4df':'#446e79'
      ctx.fillRect(449+i*15,12,2,i%4?5:11)
    }
    function text(str,x,y,size,color){
      ctx.textAlign='center';ctx.font='500 '+size+'px Arial,"Noto Sans CJK SC",sans-serif'
      ctx.fillStyle=color;ctx.fillText(str,x,y)
    }
    text(s.gear,290,129,76,'#8df3ce')
    text(speed,440,138,111,'#f5ffff')
    text('km/h',594,126,37,'#cadddf')
    text(info,450,198,39,info.includes('cm')&&s.gap<.4?'#ffd68a':'#b4d7e6')
    panel.material.map.needsUpdate=true
  }

  // Physical rim, hub, steering column and textured relief of the spokes.
  const mount=wheelMount(car)
  const img=document.getElementById('rim')
  readMask(img)
  const tex=new T.Texture(img)
  tex.colorSpace=T.SRGBColorSpace
  tex.needsUpdate=true
  const {rotor,rim,spokes}=wheelRotor(tex)
  mount.add(wheelColumn(),rotor)
  group.add(mount)
  // The top stitch belongs to the rotating wheel, while the hands move on
  // its fixed support, excluded from the static trim visibility hierarchy.
  const stitch=new T.Mesh(new T.TorusGeometry(.163,.0209,20,6,.05),wheelLeatherMat(0x75dbc3,.62))
  stitch.rotation.z=Math.PI/2-.025
  stitch.position.z=.002
  rotor.add(stitch)
  const poseHands=makeHands(mount,car,textures)
  return {group,monitor,rim,spokes,update(s,cfg){
    rotor.rotation.z=rotorAngle(s.wheel)
    poseHands(s,cfg)
    for(const m of monitor)m.visible=!!cfg.camera
    standbyGlass.visible=!cfg.camera
    gauges(s,cfg)
  }}
}
