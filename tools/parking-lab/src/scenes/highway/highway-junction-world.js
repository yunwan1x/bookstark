import * as T from 'three'
import {signMaterial} from './highway-texture.js'
import {crown} from './highway-scenery-land.js'
import {siteSurvey} from './highway-junction-land.js'
import {axis,auxiliary,approach,departure,join,mergeEnd,turnEnd,
  laneWidthAt,rampBank,blend,split} from './highway-junction.js'

// One atlas for the entire junction, including the curve delineators.
function guideAtlas(h){
  const canvas=document.createElement('canvas')
  canvas.width=2048;canvas.height=1024
  const c=canvas.getContext('2d')
  c.textAlign='center';c.textBaseline='middle'
  function label(text,x,y,size,width){
    c.font='bold '+size+'px "Microsoft YaHei",sans-serif'
    c.fillText(text,x,y,width)
  }
  for(let i=0;i<7;i++){
    c.save()
    c.translate(i%2*1024,Math.floor(i/2)*256)
    const [id,name]=i===0?h.from:h.to
    c.fillStyle='#00653e';c.fillRect(0,0,1024,256)
    c.lineWidth=7;c.strokeStyle='#fff';c.strokeRect(10,10,1004,236)
    c.fillStyle='#ba2028';c.fillRect(44,42,181,46)
    c.strokeRect(44,42,181,156)
    c.fillStyle='white'
    label('国家高速',134,65,33,170);label(id,134,146,81,166)
    const roman={G3:'Jingtai',G40:'Hushan',G42:'Hurong',G35:'Jiguang'}
    label(name,485,99,101,451)
    label(roman[id]+' Expressway',485,188,41,448)
    if(i>0&&i<4)label(['','2 km','1 km','500 m'][i],858,132,76,256)
    else{
      label(i===4?'出口':i===5?'并入':'直行',806,128,62,150)
      c.save();c.translate(929,127);c.rotate(i===4?Math.PI/4:i===5?-Math.PI/4:0)
      c.beginPath()
      for(const [x,y] of [[-10,64],[10,64],[10,-13],[46,3],[0,-67],[-46,3],[-10,-13]])c.lineTo(x,y)
      c.fill();c.restore()
    }
    c.restore()
  }
  c.translate(1024,768)
  c.fillStyle='#ffe251';c.fillRect(0,0,256,256)
  c.beginPath()
  for(const [x,y] of [[34,16],[130,16],[227,128],[130,240],[34,240],[131,128]])c.lineTo(x,y)
  c.fillStyle='#151819';c.fill()
  c.fillStyle='#fff';c.beginPath();c.arc(384,128,124,0,2*Math.PI);c.fill()
  c.beginPath();c.arc(384,128,109,0,2*Math.PI)
  c.strokeStyle='#cf1825';c.lineWidth=26;c.stroke()
  c.fillStyle='#141719';label(String(h.design.limit),384,136,137,170)
  c.save();c.translate(768,0);c.scale(-1,1)
  c.drawImage(canvas,1024,768,256,256,0,0,256,256);c.restore()
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
  return signMaterial({map:tex,emissiveMap:tex,emissive:0x535551,alphaTest:.45})
}

function surface(h,d,road){
  const p=axis(d,road,h.design),cs=Math.cos(p.yaw),sn=Math.sin(p.yaw)
  const bank=road==='loop'?rampBank(d,h.design):0
  const t=d<0?d+approach:d-departure,b=d<0?h.entry:h.exit
  const f=Math.max(0,1-Math.abs(t)/72)**2
  return (x,y=0,z=0)=>{
    const level=p.y+bank*(x-auxiliary)+f*(t*Math.tan(b.gradeAngle)+x*b.crossSlope)
    const v=[p.x+x*cs+z*sn,level+y,p.z+x*sn-z*cs]
    v.base=level
    return v
  }
}
function signs({stone,guide},network){
  const h=network.current
  function board(p,x,y,w,height,i){
    const a=x-w/2,b=x+w/2,u=y-height/2,v=y+height/2
    const special=i>=7
    const rect=[i%2*.5+.001,.75-Math.floor(i/2)*.25+.002,.498,.246]
    if(special){rect[0]=.501+(i-7)*.125;rect[1]=.002;rect[2]=.123}
    if(i!==8)stone.box(p,x,y,.09,w,height,.12,0x868e8d,false)
    else stone.rod(p(x,y,.04),p(x,y,.14),.65,0x9aa2a5,20)
    guide.quad(p(a,u),p(b,u),p(b,v),p(a,v),null,rect)
  }
  for(const [d,idx] of [[-2000,1],[-1000,2],[-500,3],[-107,4],[mergeEnd+150,6]]){
    const p=surface(h,d,d>0?'west':'main')
    // The first warning is still on the preceding rolling road tile.
    const at=d< -approach?(x,y,z=0)=>{
      const q=network.point(h.s+d+z,x),a=h.anchor
      const dx=q.x-a.x,dz=q.z-a.z,c=Math.cos(a.yaw),s=Math.sin(a.yaw)
      return [dx*c+dz*s,q.y-a.y+y,dz*c-dx*s]
    }:p
    const right=d===-107?10.97:9.17
    for(const x of [-6.95,right])stone.rod(at(x,-.2,.38),at(x,8.02,.38),.18,0x959e9f,8)
    for(const y of [6.5,7.62])stone.box(at,(right-6.95)/2,y,.36,right+7.3,.22,.23,0xabb3b3)
    if(d<0)board(at,-2.89,7.04,7.61,2.35,0)
    board(at,d>0?0:4.93,7.04,7.6,2.35,idx)
  }
  for(let d=h.design.start;d<turnEnd;d+=h.design.limit*.55){
    const p=surface(h,d,'loop')
    const delta=axis(d+11,'loop',h.design).yaw-axis(d,'loop',h.design).yaw
    if(Math.abs(delta)<.016)continue
    const x=delta>0?4.92:11.24
    stone.box(p,x,.96,.065,.09,2.6,.095,0xa3a39a)
    board(p,x,1.82,1.06,1.13,delta>0?7:9)
  }
  for(const d of [h.design.start-15,join+39]){
    const p=surface(h,d,d<join?'loop':'west')
    const x=d<join?11.46:13.2
    stone.box(p,x,1.45,.09,.112,3.6,.12,0xafb7b1)
    board(p,x,2.64,d<join?1.36:4.8,1.36,d<join?8:5)
  }
}

function streetlight(steel,p,x,arms,height){
  steel.box(p,x,.25,0,.42,.53,.42,0x707576)
  steel.rod(p(x,.44),p(x,height),.122,0xb2b7b8,7,.063)
  for(const hand of arms){
    const tip=x+hand*2.78
    steel.rod(p(x,height-.64),p(tip,height+.26),.061,0x9ea4a6,6,.051)
    steel.box(p,tip,height+.26,0,.99,.146,.39,0x444e51)
    steel.box(p,tip,height+.175,0,.85,.04,.31,0xeceee5)
  }
}

function roadway(b,h,road,start,end,survey){
  const {stone,steel,pavement,foliage}=b
  const loop=road==='loop',west=road==='west',fly=road==='flyover'
  // Split the mesh at the gore. The wider incoming section ends exactly
  // where the two outgoing strips start, without a rail across the lane.
  const fork=west?join:0
  if(!loop&&!fly&&start<fork&&end>fork){
    roadway(b,h,road,start,fork,survey)
    roadway(b,h,road,fork,end,survey)
    return
  }
  const separated=!loop&&!fly&&(west?end<=fork:start>=fork)
  function profile(d){
    const taper=west?join-d:d
    const width=loop?1:separated||fly?0:laneWidthAt(d)
    const right=loop?10.55:separated?split+3.275*blend(taper/136):8.9+1.65*width
    return {p:surface(h,d,road),width,right,taper}
  }
  function row({p,width,right,taper},d){
    const verge=separated?blend(taper/70):1
    const i=pavement.xyz.length/3
    for(const x of [loop?split-.35*blend(Math.min(d,join-d)/64):-23.65,right+.5*(loop?1:verge)]){
      pavement.vertex(p(x),null,x/4,d/4)
      pavement.exposure.push(loop?-2:-1,width,.7)
    }
    if(d>start)pavement.face(i-2,i-1,i+1,i)
  }
  let a=profile(start)
  row(a,start)
  for(let d=start;d<end;d+=2){
    const next=Math.min(end,d+2),q=profile(next)
    row(q,next)
    const span=(x,u,y,z,tint,dx=0)=>stone.quad(a.p(x,y),a.p(u,z),q.p(u+dx,z),q.p(x+dx,y),tint)
    function rail(x,dir,dx=0){
      const beam=(u,y,v,z,tint)=>{
        const l=x+dir*u,r=x+dir*v
        steel.quad(a.p(l,y),a.p(r,z),q.p(r+dx,z),q.p(l+dx,y),tint,[2,(d%4+4)%4/4,1,(next-d)/4])
      }
      beam(.068,.884,0,.801,0xb4bcbc)
      beam(0,.801,.068,.724,0x9ca7a8)
      beam(.068,.724,0,.647,0xb0b8ba)
      beam(0,.647,.068,.564,0x939c9d)
      if((d%4+4)%4<2){
        steel.near=true
        steel.box(a.p,x+.143*dir,.444,0,.113,.888,.112,0x919996,true,false)
        if((d%12+12)%12<2){
          steel.box(a.p,x+.143*dir,.974,0,.12,.214,.092,0xc3c9bd,true,false)
          const u=x+.143*dir
          stone.near=true
          stone.box(a.p,u,.998,-.05,.105,.073,.016,dir<0?0xffbc1a:0xfff9d4)
          stone.near=false
        }
        steel.near=false
      }
    }
    if(h.design.id==='stack'){
      // Leave the bridge soffits and chevron sight lines unobstructed.
      if(fly&&(d%56+56)%56<2)streetlight(steel,a.p,-7.125,[-1,1],11.5)
      if(loop&&d>77&&d<join-61&&(d<300||d>450)&&d%46<2)
        streetlight(steel,a.p,11.04,[-1],8.8)
      if(road==='main'&&d> -300&&(d<244||d>603)&&d<975&&(d%52+52)%52<2)
        streetlight(steel,a.p,-7.125,[-1,1],11.5)
    }
    if(!loop){
      rail(-23.15,-1);rail(-6.3,-1);rail(-7.95,1)
      span(-7.99,-6.26,.14,.14,0x646659)
      if((d%4+4)%4<2)crown(foliage,a.p(-7.125,.79),1.4,1.58,6,d*1.16,[.73,.82,.73],2)
    }else if(d>52&&d<join-52)rail(split,-1)
    if(!separated||a.taper>52)rail(a.right,1,q.right-a.right)
    if(separated&&a.taper>10&&a.taper<52){
      // Flush triangular gore with diagonal white stripes between the
      // two edge lines. End it before the crash cushion.
      const l=surface(h,d,'loop'),r=surface(h,next,'loop')
      stone.quad(a.p(split,-.035),l(split,-.035),r(split,-.035),q.p(split,-.035),0x60605c)
      if(d%4<2)stone.quad(a.p(split,.008),r(split,.008),r(split,.008,.45),a.p(split,.008,.45),0xe6e2d4)
    }
    if(separated&&a.taper>=52&&a.taper<54){
      const x=a.right+.85
      for(let n=0;n<6;n++)stone.box(a.p,x,.12+n*.18,0,1.04,.18,1.83,n%2?0xffbc22:0x343431)
    }
    if(west||fly||loop&&a.p(auxiliary)[1]>.06)viaduct(stone,road,d,a,q,survey.clearance)
    a=q
  }
}

// Edge fascia, drainage lip, box girders and elastomer bearings. The
// centre of a curved span follows its own tangent rather than a chord
// between two distant supports.
function viaduct(stone,road,d,a,q,clearance){
  const loop=road==='loop',w=loop?2.85:7.65
  const left=loop?5.32:-23.56,right=a.right+.3,dr=q.right-a.right
  function strip(x,y,u,v,color,delta=0){
    stone.quad(a.p(x,y),a.p(u,v),q.p(u+delta,v),q.p(x+delta,y),color)
  }
  for(const [x,delta] of [[left,0],[right,dr]]){
    strip(x,-.012,x,-.29,0xd8d3c5,delta)
    strip(x,-.29,x,-.62,0x9e9b95,delta)
  }
  stone.quad(a.p(left,-.62),q.p(left,-.62),q.p(right+dr,-.62),a.p(right,-.62),0x817e74)
  const pier=(d%32+32)%32<2
  for(const x of loop?[8.09]:[-15.4,1.14]){
    for(const sign of [-1,1])strip(x+sign*w*.89,-.61,x+sign*w*.69,-1.53,0xaba79f)
    strip(x-w*.69,-1.53,x+w*.69,-1.53,0x88867e)
    if(!pier)continue
    const [cx,level,cz]=a.p(x)
    if(level<2.6||clearance(cx,-cz,road)<3.5)continue
    const pair=loop?[x]:[x-3.44,x+3.44]
    if(pair.some(px=>{
      const [xx,,zz]=a.p(px)
      return clearance(xx,-zz,road)<2.05
    }))continue
    for(const px of pair){
      stone.rod(a.p(px,-level-1.1),a.p(px,-2.41),.96,0xb5b2a8,10,1.06)
      stone.rod(a.p(px,-3.72),a.p(px,-2.17),1.06,0xc1bcae,10,1.72)
      stone.box(a.p,px,-level+.22,0,2.56,.91,2.56,0x878379)
    }
    stone.box(a.p,x,-2.36,0,w*1.65,1.03,2.88,0xb8b3a9)
    for(const side of [-1,1])stone.box(a.p,x+side*w*.51,-1.68,0,.85,.33,1.1,0x343836)
  }
}

export function junctionWorld(root,Batch,materials,network){
  const hub=network.current,anchor=hub.anchor
  const group=new T.Group()
  group.name='Interchange'
  group.rotation.y=-anchor.yaw
  const guide=guideAtlas(hub)
  const survey=siteSurvey(hub.design)
  const palette={...materials,guide}
  function bake(draw){
    const batches={stone:new Batch(),steel:new Batch(),foliage:new Batch(),pavement:new Batch(),guide:new Batch(),land:new Batch()}
    draw(batches)
    for(const [name,batch] of Object.entries(batches)){
      if(!batch.xyz.length)continue
      const mesh=new T.Mesh(batch.geometry(name==='stone'||name==='steel'),palette[name])
      mesh.name=name;mesh.receiveShadow=name!=='guide'
      group.add(mesh)
    }
  }
  // Queue the distant geometry while the preceding 1.3 km of road
  // is still in view. A new junction never rebuilds every tile at once.
  const pending=[()=>bake(b=>signs(b,network))]
  function queue(road,d,end){
    pending.push(()=>bake(b=>{
      roadway(b,hub,road,d,end,survey)
      if(road==='main')survey.verge(b,d,end)
    }))
  }
  for(let d=-approach;d<departure;d+=240){
    const end=Math.min(departure,d+240)
    pending.push(()=>bake(b=>survey.terrain(b,d,end)))
    queue('main',d,end)
    if(end> -460)queue('west',d,end)
  }
  for(let d=0;d<join;d+=160)queue('loop',d,Math.min(join,d+160))
  if(hub.design.id==='stack')for(let d=-960;d<960;d+=240)queue('flyover',d,d+240)
  root.add(group)
  const local=new T.Vector3()
  return {hub,update(origin){
    pending.shift()?.()
    group.position.set(anchor.x-origin.x,anchor.y-origin.y,anchor.z-origin.z)
    local.copy(group.position).negate().applyAxisAngle(T.Object3D.DEFAULT_UP,anchor.yaw)
    for(const mesh of group.children){
      const g=mesh.geometry,dist=g.boundingSphere.distanceToPoint(local)
      mesh.visible=dist<795
      mesh.castShadow=dist<97&&mesh.name!=='pavement'&&mesh.name!=='land'
      g.setDrawRange(0,dist<225?g.index.count:g.userData.coarse)
    }
  },dispose(){
    root.remove(group)
    for(const mesh of group.children)mesh.geometry.dispose()
    guide.map.dispose();guide.dispose()
  }}
}
