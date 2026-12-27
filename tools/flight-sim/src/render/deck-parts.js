import * as T from 'three'
import { group, mesh, box, randomSequence } from './primitives.js'
import { rounded, panelDetail } from './interior-materials.js'
import { weld } from './airframe-geometry.js'

// Keep the existing windshield apertures, relief and baked shadows. Cool
// neutral and brown finishes only, preserving warnings and luminous ink.
export function deckPaint(shader,selector,engraved=false){
  if(!selector)return
  shader.uniforms.airbusDeck=selector
  shader.fragmentShader='uniform float airbusDeck;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec3 panelRGB=diffuseColor.rgb;
    float panelLuma=dot(panelRGB,vec3(.3,.57,.13));
    float coat=airbusDeck*(1.-smoothstep(.05,.22,panelRGB.r-panelRGB.g))
       *(1.-smoothstep(.04,.12,panelRGB.b-panelRGB.r))*(1.-smoothstep(.19,.46,panelLuma));
    vec3 enamel=panelLuma*vec3(.82,1.25,1.58);
    ${engraved?`
      // Raised, blue-grey panels catch the most light on their outboard lip.
      float rim=smoothstep(.96,1.,vMapUv.y)*.21+smoothstep(.982,1.,1.-vMapUv.x)*.12;
      float shade=(.78+.13*vMapUv.y+.12*(1.-vMapUv.x)+rim);
      float paint=smoothstep(.008,.069,panelLuma)*(1.-smoothstep(.19,.35,panelLuma));
      enamel*=shade*(1.+.53*paint);
      enamel+=vec3(.002,.004,.006)*paint;
    `:`
      // A less reflective anti-glare coaming over a lighter lower instrument wall.
      float ledge=.56+.18*abs(vMapUv.x-.5);
      float low=1.-smoothstep(ledge-.18,ledge+.045,vMapUv.y);
      enamel*=.94+low*.29;
      enamel+=smoothstep(.011,.102,panelLuma)*vec3(.006,.011,.015)*low;
    `}
    diffuseColor.rgb=mix(panelRGB,enamel,coat);
  `)
}
export const dark=0x201e1e, tan=0xb39976, nickel=0x797065, ebony=0x121316
export function mat(color,roughness=.59,metalness=.11,coating='polymer'){
  const m=new T.MeshStandardMaterial({color,roughness,metalness})
  m.userData.finish=metalness>.45?'alloy':coating
  return m
}
// Reuse the same roughness, normal maps and ray targets across models.
// Exclude warning caps and lettering from the hardware colour change.
const airbusHardware=new Map([
  [0x382b24,0x293540],[0x473b33,0x394855],[0x382f2b,0x263039],[0x5f5044,0x475765],
  [tan,0xc5cfd5],[nickel,0x707984],[0xcab798,0xc4ccd4],[0xbca681,0xc1c8ce],
  [0x86765c,0x485866],[0x241b16,0x17232d],[0x62584c,0x394956],[0x363330,0x1f2830],
  [0x40342f,0x2a343e],[0x201a18,0x161f27],[0x5c4739,0x3a4a58],[0x938976,0x7d8c96],
  [0xd2c5b2,0xbec8d0],[0xcab89a,0xb5c4ce],
  [0xbab19d,0xb6c0c9],[0xc6b7a0,0xc5cdd3],[0xe2ceab,0xe2e6ea]
])
export function hardwarePalette(root){
  const palette=new Map()
  root.traverse(({material:m})=>{
    if(!m?.userData.finish||palette.has(m))return
    const original=m.color.getHex(),variant=airbusHardware.get(original)
    if(variant)palette.set(m,[original,variant])
  })
  let last
  return a=>{
    if(last===a.model)return
    last=a.model
    for(const [material,colors] of palette)material.color.setHex(colors[+(last==='a380')])
  }
}
export function coatHardware(root,finish){
  const seen=new Set()
  root.traverse(({material:m})=>{
    if(!m?.userData.finish||seen.has(m))return
    seen.add(m)
    const {map,normalMap,roughnessMap,aoMap}=finish(m.userData.finish)
    Object.assign(m,{map:m.map??map,normalMap,roughnessMap,aoMap})
    if(m.userData.finish==='leather')m.normalScale.setScalar(.29)
    if(m.userData.finish==='alloy')m.normalScale.setScalar(.63)
  })
}

// A single batched mesh uses the same live atlas as the engraved face.
// Project the panel coordinates onto each key to retain the lit legends.
function raisedKeys(root,layout,material,w,h){
  const keys=group(root)
  for(const [x,y,bw,bh] of layout){
    const geo=rounded(bw-2.6,bh-2.5,3.15,1.12)
    const {position:p,uv}=geo.attributes
    for(let i=0;i<p.count;i++)uv.setXY(i,(x+p.getX(i))/w,1-(y-p.getY(i))/h)
    mesh(keys,geo,material,x-w/2,h/2-y,1.57)
  }
  weld(keys)
}
export const ivory='#fff1cf',green='#99f7ae',amber='#ffb34e',cyan='#86defe'
export const pad=(n,len=3)=>String(Math.round(n)).padStart(len,'0')
export const base=1150
// Original camera coordinates. Convert points on the reference image into
// points on the sloping instrument panel, centre pedestal and overhead.
export function location(x,y,z=0){
  const k=1-z/base
  return [(x-836)*k,(470.5-y)*k,z]
}
export function attach(parent,x,y,z=0,scale=1){
  const root=group(parent,...location(x,y,z))
  root.scale.setScalar(scale*(1-z/base))
  return root
}

export function dial(parent,x,y,r,finish){
  const root=group(parent,x,y,0)
  root.userData.knob=r
  const rotate=group(root)
  const ring=(node,radius,h,z,surface,segments=48)=>{
    const part=mesh(node,new T.CylinderGeometry(radius*.96,radius,h,segments),surface,0,0,z)
    part.rotation.x=Math.PI/2
  }
  ring(root,r*1.19,1.8,1,mat(0x100f0f))
  ring(root,r*1.08,2.6,2.8,mat(0x86765c,.37,.51))
  ring(rotate,r*.93,r*.68,4+r*.33,finish,48)
  for(let i=0;i<22;i++) {
    const a=Math.PI*i/11
    ringSegment(a)
  }
  function ringSegment(a){
    const part=box(rotate,finish,Math.cos(a)*r*.912,Math.sin(a)*r*.912,4+r*.34,r*.104,r*.112,r*.62)
    part.rotation.z=a
  }
  const face=mesh(rotate,new T.SphereGeometry(r*.834,48,20,0,Math.PI*2,0,Math.PI/2),finish,0,0,4+r*.68)
  face.scale.y=.24
  face.rotation.x=Math.PI/2
  box(rotate,mat(0x241b16),0,r*.56,4.22+r*.868,1.48,r*.53,.48)
  weld(rotate)
  return rotate
}
export function line(c,x1,y1,x2,y2,color,width=.55){
  c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2)
  c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
export function label(c,str,x,y,size=6,color=ivory,align='center',family='Arial, sans-serif'){
  c.fillStyle=color;c.textAlign=align;c.textBaseline='middle'
  c.font='600 '+size+'px '+family
  c.fillText(str,x,y)
}
export function plate(c,x,y,w,h,light=false,r=2){
  const gradient=c.createLinearGradient(0,y,0,y+h)
  gradient.addColorStop(0,light?'#948471':'#161417')
  gradient.addColorStop(1,light?'#645042':'#080809')
  c.fillStyle=gradient
  c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
  c.strokeStyle='#000b';c.lineWidth=.8;c.stroke()
  line(c,x+r,y-.7,x+w-r,y-.7,'#0007',1)
  line(c,x+r,y+h+.53,x+w-r,y+h+.53,'#fff2d052',.72)
}
export function keycap(c,text,x,y,w,h,on=false,size=6){
  c.keyLayout?.push([x,y,w,h])
  if(c.airbus){
    // Bevel, recessed upper annunciator lens and the engraved face share
    // the button atlas. The actual switch mesh still owns the hit target.
    const l=x-w*.5,t=y-h*.5
    c.save()
    const cap=(u,v,b,d,r,color)=>{
      c.fillStyle=color;c.beginPath();c.roundRect(u,v,b,d,r);c.fill()
    }
    c.shadowColor='#03060bda';c.shadowBlur=3.2;c.shadowOffsetY=3.7
    cap(l,t,w,h,1.8,'#0d141d')
    c.shadowBlur=c.shadowOffsetY=0
    const g=c.createLinearGradient(l,t,l,t+h)
    for(const [v,color] of [[0,'#84909c'],[.126,'#39434f'],[.57,'#24303e'],[.92,'#1c2331'],[1,'#121820']])g.addColorStop(v,color)
    cap(l+1.24,t+1.04,w-2.48,h-2.45,1.24,g)
    const strip=h>16
    if(strip){
      cap(x-w*.274,t+.14*h,w*.548,.16*h,.38,'#080f19')
      if(on){
        c.shadowBlur=4;c.shadowColor='#82fb97'
        for(let i=-1;i<=1;i++)cap(x+(i*.164-.072)*w,t+h*.168,w*.144,h*.094,.1,'#b9ffac')
        c.shadowBlur=0
      }
    }
    label(c,text,x,y+(strip?.104*h:-.25),size,on&&!strip?green:'#edf1ec')
    c.restore()
    return
  }
  c.save()
  c.shadowColor='#080402ed';c.shadowBlur=4.8;c.shadowOffsetY=3.5
  plate(c,x-w/2,y-h/2,w,h)
  c.restore()
  const g=c.createLinearGradient(0,y-h*.4,0,y+h*.4)
  g.addColorStop(0,'#524d48');g.addColorStop(.26,'#3b3836');g.addColorStop(1,'#262323')
  c.fillStyle=g;c.beginPath();c.roundRect(x-w/2+1.2,y-h/2+1.1,w-2.4,h-2.2,1.1);c.fill()
  line(c,x-w*.42,y-h/2+1.53,x+w*.42,y-h/2+1.53,'#eee4d038',.47)
  line(c,x-w*.42,y+h/2-1.4,x+w*.42,y+h/2-1.4,'#120c09b3',.81)
  if(on){
    c.shadowBlur=5;c.shadowColor=green
    line(c,x-w*.29,y+h*.25,x+w*.29,y+h*.25,green,1.4)
  }
  label(c,text,x,y-(on?1:0),size,on?green:ivory)
  c.shadowBlur=0
}
export function surface(parent,w,h,k=3,tone=0,depth=3){
  const el=document.createElement('canvas')
  el.width=Math.round(w*k);el.height=Math.round(h*k)
  const c=el.getContext('2d')
  c.scale(k,k)
  const map=new T.CanvasTexture(el)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  let top=parent
  while(!top.userData.finish&&top.parent)top=top.parent
  const material=top.userData.finish('polymer',{map,toneMapped:false,roughness:.71,metalness:.14})
  // Silkscreen ink and illuminated segments retain their own contrast. The
  // powder coat and key shoulders pick up highlights from the cabin lights.
  material.onBeforeCompile=shader=>{
    deckPaint(shader,top.userData.airbus,true)
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float ink=smoothstep(.12,.45,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
      float black=1.-smoothstep(.004,.036,max(diffuseColor.r,diffuseColor.b));
      // Broad light from the side windows falls off under the glareshield.
      vec2 uvPanel=vMapUv;
      float brushed=smoothstep(.015,.099,abs(uvPanel.y-.68))*.07;
      float ambient=.81+.16*(1.-uvPanel.x)+.13*uvPanel.y-brushed;
      vec3 shoulder=outgoingLight*ambient*.83+diffuseColor.rgb*.11;
      shoulder+=vec3(.032,.026,.018)*pow(max(0.,uvPanel.y),12.);
      outgoingLight=mix(shoulder,diffuseColor.rgb,max(ink,black*.96));
      #include <opaque_fragment>`)
  }
  panelDetail(material,Math.max(1,w/62))
  c.keyLayout=[]
  if(depth)box(parent,mat(dark),0,0,-depth*.5-.52,w+1,h+1,depth)
  mesh(parent,new T.PlaneGeometry(w,h),material)
  const bg=document.createElement('canvas')
  bg.width=el.width;bg.height=el.height
  const paint=bg.getContext('2d')
  const rand=randomSequence(751)
  const grad=paint.createLinearGradient(0,0,bg.width,bg.height)
  for(const [t,s] of [[0,'#47372e'],[.28,'#5c4739'],[.64,'#4b392e'],[1,'#382c26']])grad.addColorStop(t,s)
  paint.fillStyle=grad;paint.fillRect(0,0,bg.width,bg.height)
  const pixels=paint.getImageData(0,0,bg.width,bg.height)
  for(let j=0;j<pixels.data.length;j+=4){
    const shade=(rand()-.49)*17+tone
    for(let channel=0;channel<3;channel++)pixels.data[j+channel]+=shade
  }
  paint.putImageData(pixels,0,0)
  paint.scale(k,k)
  if(depth){
    for(let i=0;i<3;i++){
      paint.strokeStyle=['#140c08de','#c2aa8a87','#f3d5a22b'][i]
      paint.lineWidth=.83;paint.strokeRect(i+.54,i+.54,w-2*i-1,h-2*i-1)
    }
  }
  let last
  return (stamp,draw,light=1)=>{
    material.color.setScalar(light)
    const airbus=!!top.userData.airbus?.value
    if(last===stamp&&airbus===c.airbus)return
    last=stamp
    c.airbus=airbus
    c.drawImage(bg,0,0,w,h)
    // Rotaries cast short, soft shadows onto the painted plate.
    for(const obj of parent.children)if(obj.userData.knob){
      const x=w/2+obj.position.x+.96,y=h/2-obj.position.y+2.8,r=obj.userData.knob
      const shade=c.createRadialGradient(x,y,r*.77,x,y,r*1.49)
      shade.addColorStop(0,'#0a0502d9');shade.addColorStop(1,'#0a050200')
      c.fillStyle=shade;c.fillRect(x-1.5*r,y-1.5*r,3*r,3*r)
    }
    c.save();draw(c);c.restore()
    if(c.keyLayout){
      if(c.keyLayout.length)raisedKeys(parent,c.keyLayout,material,w,h)
      c.keyLayout=null
    }
    if(depth&&w>95)for(const x of [4,w-4])for(const y of [4,h-4]){
      const screw=c.createRadialGradient(x-.6,y-.8,0,x,y,2.25)
      screw.addColorStop(0,'#cbb79a');screw.addColorStop(.48,'#594e41');screw.addColorStop(1,'#1c1310')
      c.beginPath();c.arc(x,y,2.18,0,7);c.fillStyle=screw;c.fill()
      line(c,x-1,y+1,x+1,y-1,'#251f1c',.65)
    }
    map.needsUpdate=true
  }
}

// Moulded control wheels, column and hub. The column pivots in pitch while
// the grips and central trim plate rotate around the wheel shaft.
export function column(parent,bind,side=1){
  const leather=mat(0x474441,.49,.018,'leather'),stem=mat(0x383735,.42,.26)
  const pivot=group(parent)
  const wheel=group(pivot)
  const tube=(node,points,r,m)=>{
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    mesh(node,new T.TubeGeometry(curve,46,r,14,false),m)
  }
  mesh(pivot,rounded(39,201,36,5),stem,0,-96,-18)
  box(pivot,mat(0x181818),0,-101,1,24,162,4)
  for(const sign of [-1,1]){
    const points=[[0,-29,-9],[56,-29,-8],[91,-27,0],[114,-17,12],[122,5,22],[120,32,29],[109,44,32]]
      .map(([x,y,z])=>[sign*x,y,z])
    tube(wheel,points,17.7,leather)
    const seam=points.slice(1,-1).map(([x,y,z])=>[x-sign*4,y,z+16.93])
    tube(wheel,seam,.89,mat(0x201d19,.71,.05,'rubber'))
    mesh(wheel,new T.SphereGeometry(18.2,20,16),leather,sign*109,44,32)
    const thumb=mesh(wheel,rounded(20,15,9,2.8),stem,sign*106,50,44)
    thumb.rotation.z=-sign*.27
    if(sign*side<0){
      mesh(wheel,rounded(10,14,9,2),mat(0x141517),sign*98,52,47)
      mesh(wheel,rounded(7,10,6,2),mat(0xb3221a),sign*98,52,51)
    }
  }
  const hub=new T.Shape()
  hub.moveTo(-58,-35);hub.quadraticCurveTo(-44,48,0,48)
  hub.quadraticCurveTo(44,48,58,-35);hub.quadraticCurveTo(58,-43,49,-43)
  hub.lineTo(-49,-43);hub.quadraticCurveTo(-58,-43,-58,-35)
  const cover=new T.ExtrudeGeometry(hub,{depth:28,curveSegments:44,bevelSegments:10,bevelSize:7,bevelThickness:6})
  const uv=cover.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/115,uv.getY(i)/105)
  mesh(wheel,cover,leather,0,0,-12)
  const badge=group(wheel,0,0,23)
  surface(badge,89,13,4,-59,0)('hub',c=>{
    c.fillStyle='#262527';c.fillRect(0,0,89,13);c.transform(1,0,-.25,1,0,0)
    label(c,'BOEING  747-8',46,6.7,8.8,'#ebe6d8')
  })
  bind(wheel,0,0,49,275,110,'yoke','驾驶盘 · 左右转向，上推下拉')
  bind(wheel,-side*98,52,51,19,20,'disconnect','驾驶盘自动驾驶断开按钮')
  return a=>{
    wheel.rotation.z=-a.system.yokeX*.95
    pivot.rotation.x=-a.system.yokeY*.13
    pivot.position.y=-a.system.yokeY*9
    pivot.position.z=a.system.yokeY*24
  }
}

// Soft contact shadows only on the receiving planes. As the pilot pans
// the camera, the deck controls still occlude each shadow through depth.
export function contact(parent,x,y,z,w,h,opacity=.52){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{strength:{value:opacity}},
    vertexShader:`varying vec2 coord;
      void main(){
        coord=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 coord;
      uniform float strength;
      void main(){
        vec2 q=coord*coord;
        gl_FragColor=vec4(.002,.006,.011,strength*(1.-smoothstep(.03,1.,dot(q,q))));
        #include <colorspace_fragment>
      }`})
  return mesh(parent,new T.PlaneGeometry(w,h),material,x,y,z)
}
export function armrest(parent,side){
  const arm=group(parent,side*32,-119,12)
  arm.rotation.z=side*.34
  const leather=mat(0x33414d,.69,.035,'leather'),welt=mat(0x1c252f,.86,.01,'leather')
  const chassis=mat(0x19212a,.7)
  mesh(arm,rounded(54,114,25,8),chassis,0,25,-28)
  mesh(arm,rounded(91,170,14,6),chassis,0,-19,-12)
  mesh(arm,rounded(91,156,29,13,6),welt,0,-16,1)
  mesh(arm,rounded(86,152,24,11,7),leather,0,-17,7)
  for(const sign of [-1,1]){
    mesh(arm,rounded(1.4,129,1.4,.5),welt,sign*32,-17,19)
    for(let i=0;i<22;i++)box(arm,leather,sign*32,42-i*5.6,19.6,.8,3.3,.65)
  }
  contact(arm,0,-20,-21,149,231,.63)
  return weld(arm)
}

// Raised sill under the stick. Local +X is outboard before mirroring.
export function sideConsole(parent,side){
  const support=group(parent)
  support.scale.x=side
  const trim=mat(0x465867,.63,.12),rail=mat(0x27323e,.5)
  const seal=mat(0x141a21,.78,.04,'rubber')
  const block=(points,z,depth,m)=>{
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    const geo=new T.ExtrudeGeometry(shape,{depth,bevelSegments:2,bevelThickness:2,bevelSize:2})
    mesh(support,geo,m,0,0,z)
  }
  block([[-85,9],[-60,48],[58,48],[145,94],[232,98],[232,-21],[92,-75],[45,-102],[-55,-106],[-84,-84]],-64,27,rail)
  block([[-81,4],[-56,43],[58,43],[147,88],[222,92],[222,38],[92,-17],[72,-50],[-70,-58]],-34,8,trim)
  block([[-78,-31],[75,-31],[174,13],[211,12],[155,-35],[72,-71],[50,-86],[-62,-88],[-78,-72]],-30,10,seal)
  mesh(support,rounded(151,85,16,7),seal,0,-20,-14)
  mesh(support,rounded(147,80,13,6),trim,0,-20,-10)
  mesh(support,rounded(139,73,9,5),rail,0,-21,-6)
  for(const y of [-45,5])for(const x of [-68,68]){
    const screw=mesh(support,new T.CylinderGeometry(2.2,2.2,3,10),rail,x,y,-2)
    screw.rotation.x=Math.PI/2
    box(support,seal,x,y,-.4,3,.65,.3)
  }
  const grille=group(support,108,28,-24)
  grille.rotation.z=.43
  mesh(grille,rounded(58,26,5,2),rail)
  for(let i=0;i<9;i++)box(grille,seal,i*5.6-22,0,2.5,3.2,20,1.4)
  weld(grille)
  return weld(support)
}

// Mirrored sidesticks share one simplified pilot input. The red disconnect
// moves with the grip, while the bellows and outboard console stay fixed.
export function sidestick(parent,bind,side){
  const base=mat(0x344254),boot=mat(0x66798d,.72,.02,'rubber')
  const black=mat(0x181b20,.35,.13),edge=mat(0x303741,.44)
  sideConsole(parent,side)
  armrest(parent,side)
  contact(parent,0,-22,7,146,92,.8)
  contact(parent,0,14,28,72,32,.69)
  mesh(parent,rounded(127,67,35,9),base,0,-20,-11)
  for(let j=0;j<4;j++){
    const part=mesh(parent,rounded(108-j*12,38-j*3,40,8),boot,0,-12+j*8,j*2)
    part.rotation.x=-.37
  }
  const pivot=group(parent,0,22,10)
  const points=[[0,-5,0],[0,12,0],[side*7,43,3],[side*16,67,2],[side*20,78,0]]
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  mesh(pivot,new T.TubeGeometry(curve,24,12,18,false),black)
  const grip=group(pivot,side*21,78,0)
  mesh(grip,rounded(47,42,37,12,7),black)
  mesh(grip,rounded(36,9,30,4),edge,-side*2,20,-1)
  mesh(grip,rounded(7,31,14,3),black,side*20,-16,-4).rotation.z=-side*.15
  for(const [r,z,color] of [[9,18,edge],[6,21,mat(0xe21e18,.32)]]){
    mesh(grip,new T.CylinderGeometry(r,r,5,28),color,-side*7,-2,z).rotation.x=Math.PI/2
  }
  bind(pivot,side*13,49,13,80,120,'yoke','侧杆 · 左右滚转，上推低头，下拉抬头')
  bind(grip,-side*7,-2,24,23,23,'disconnect','侧杆自动驾驶断开按钮')
  return a=>{
    pivot.rotation.z=-a.system.yokeX*.34
    pivot.rotation.x=a.system.yokeY*.39
  }
}
