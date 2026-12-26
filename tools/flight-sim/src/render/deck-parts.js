import * as T from 'three'
import { group, mesh, box, randomSequence } from './primitives.js'
import { rounded, panelDetail } from './interior-materials.js'
import { weld } from './airframe-geometry.js'

export const dark=0x201e1e, tan=0xb39976, nickel=0x797065, ebony=0x121316
export function mat(color,roughness=.59,metalness=.11,coating='polymer'){
  const m=new T.MeshStandardMaterial({color,roughness,metalness})
  m.userData.finish=metalness>.45?'alloy':coating
  return m
}
export function coatHardware(root,finish){
  const seen=new Set()
  root.traverse(({material:m})=>{
    if(!m?.userData.finish||seen.has(m))return
    seen.add(m)
    const {map,normalMap,roughnessMap,aoMap}=finish(m.userData.finish)
    Object.assign(m,{map,normalMap,roughnessMap,aoMap})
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
  c.save()
  c.shadowColor='#080402ed';c.shadowBlur=3.8;c.shadowOffsetY=3
  plate(c,x-w/2,y-h/2,w,h)
  c.restore()
  const g=c.createLinearGradient(0,y-h*.4,0,y+h*.4)
  g.addColorStop(0,'#524d48');g.addColorStop(.26,'#3b3836');g.addColorStop(1,'#262323')
  c.fillStyle=g;c.fillRect(x-w/2+1.2,y-h/2+1.1,w-2.4,h-2.2)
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
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float ink=smoothstep(.12,.45,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
      float black=1.-smoothstep(.004,.036,max(diffuseColor.r,diffuseColor.b));
      outgoingLight=mix(outgoingLight*.78+diffuseColor.rgb*.19,diffuseColor.rgb,max(ink,black*.94));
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
    if(last===stamp)return
    last=stamp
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
