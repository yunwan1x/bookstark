import * as T from 'three'
import {surfaceBatch} from './structures.js'

// Signed distance along each machine starts at the upper landing (or at
// the middle of the concourse). One lane basis drives the treads, guards
// and moving handrail marks. In kit coordinates positive d is inland.
const silver=0xbbc7cb,steel=0x657480,dark=0x27343b,black=0x12191e
const amber=0xffbd31,green=0x70ffe0,red=0xff6359
const sides=[-1,1]
function machine(u,d,rise,direction,wing=0){
  const length=wing?31:12
  return {direction,wing,rise,length,speed:wing?.85:.58,pitch:wing?.5:.375,
    at:(s,y,x=0)=>wing?[u+wing*s,y,d+wing*x]:[u+x,y-s*rise/length,d+s],
    yaw:wing?-wing*Math.PI/2:0}
}

// A ribbed, anodised aluminium surface. Mipmaps filter the narrow grooves
// at oblique angles. Coordinates wrap around the lip onto the riser.
function field(bytes,w,h,color=false){
  const map=new T.DataTexture(bytes,w,h)
  if(color)map.colorSpace=T.SRGBColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

function treadMaterial(){
  const width=512,height=128,pixels=new Uint8Array(width*height*4)
  const relief=new Uint8Array(pixels.length),surface=new Uint8Array(pixels.length)
  const groove=[.45,.88,1,.9],slope=[0,-.48,0,.48]
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const stripe=x<10||x>=502||y<5||y>123
    const ridge=groove[x%4]
    const edge=Math.min(1,(Math.min(x,width-x)+10)/34)
    // Rubber shoe traffic polishes two broad bands on the tread crowns.
    const walk=Math.exp(-(((Math.abs(x-256)-67)/86)**2))
    const speck=(Math.imul(x+1243*y,137401111)>>>24)/255-.5
    const value=(stripe?.79+.21*ridge:ridge)*edge*(.965+.06*walk+.074*speck)
    const i=(y*width+x)*4,n=slope[x%4]*(stripe?.5:1)
    pixels[i]=value*(stripe?243:153)
    pixels[i+1]=value*(stripe?182:161)
    pixels[i+2]=value*(stripe?52:164)
    relief[i]=128+n*126
    relief[i+1]=128+speck*12
    relief[i+2]=128+126*Math.sqrt(1-n*n)
    surface[i]=147+106*ridge
    surface[i+1]=stripe?189:187-71*walk*ridge+speck*23
    surface[i+2]=stripe?38:195
    pixels[i+3]=relief[i+3]=surface[i+3]=255
  }
  const orm=field(surface,width,height)
  return new T.MeshStandardMaterial({map:field(pixels,width,height,true),
    normalMap:field(relief,width,height),normalScale:new T.Vector2(.62,.62),
    roughnessMap:orm,aoMap:orm,metalnessMap:orm,
    metalness:.78,roughness:.83,emissive:0x191e20})
}

function skirtMaterial(){
  // Grain runs along the moving lane. UV lengths below are measured on
  // the sloping sheet, so a long walk and a stair have the same finish.
  const w=128,h=128,data=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++){
    const brush=(Math.imul(y+125,0x6aa52c19)>>>24)/255
    for(let x=0;x<w;x++){
      const i=(y*w+x)*4,scuff=(Math.imul(x+y*w,0x13d0ae53)>>>24)/255
      data[i]=data[i+1]=data[i+2]=226+brush*16+scuff*11
      data[i+3]=255
    }
  }
  return new T.MeshStandardMaterial({map:field(data,w,h,true),
    vertexColors:true,side:T.DoubleSide,roughness:.39,metalness:.41})
}

function fixedParts(k,lane,metal,glazing,upper){
  const {at,wing,length:L,direction:dir}=lane
  const {box,tube,sign,hk}=k
  const p=(s,h,w)=>{
    const [u,y,d]=at(s,h,w)
    return [u,y,-d]
  }
  // Sweep a rectangular extrusion vertically along the grade. Sloping
  // glass and skirt profiles remain plumb at the landing transitions.
  function section(a,b,x,w,lo,hi,color){
    const l=x-w/2,r=x+w/2
    const path=[[l,lo],[l,hi],[r,hi],[r,lo]]
    const plane=(s,i)=>p(s,path[i%4][1],path[i%4][0])
    const len=Math.hypot(b-a,(b-a)*lane.rise/L)
    for(let i=0;i<4;i++){
      const h=i%2?w:hi-lo
      metal.quad(plane(a,i),plane(b,i),plane(b,i+1),plane(a,i+1),color,
        [0,0,len,0,len,h,0,h])
    }
    for(const s of [a,b])metal.quad(plane(s,0),plane(s,1),plane(s,2),plane(s,3),color)
  }
  if(!wing){
    section(0,L,0,1.975,-.585,-.245,steel)
    // Closed soffit below the truss, flush covers and inspection joints.
    for(let i=0;i<12;i++)section(i+.009,i+.991,0,1.93,-.602,-.583,0xa0aaad)
  }
  for(const side of sides){
    const x=side*.849
    section(0,L,x,.298,wing?.004:-.399,.192,steel)
    section(0,L,x,.292,.19,.238,silver)
    section(0,L,x,.148,.236,.269,dark)
    section(0,L,side*.71,.021,.061,.153,black)
    section(0,L,x,.076,.939,.978,steel)
    tube(at(0,.198,side*.696),at(L,.198,side*.696),.024,0xd5fff3,'lit')
    tube(at(0,1.013,x),at(L,1.013,x),.092,black,'rubber')
    const n=Math.ceil(L/1.51)
    for(let i=0;i<n;i++){
      const a=L*i/n+.004,b=L*(i+1)/n-.004
      glazing.quad(p(a,.255,x),p(b,.255,x),p(b,.954,x),p(a,.954,x))
      if(i)tube(at(a,.253,x),at(a,.954,x),.014,0x88a8b4)
      for(const end of [a+.103,b-.103])tube(at(end,.308,x-.015),at(end,.308,x+.015),.039,silver)
    }
    for(const start of [true,false]){
      const s=start?0:L,away=start?-1:1
      // The handrail loops into a shrouded newel outside the last riser.
      const [u,h,d]=at(s,0,x)
      const point=(v,y)=>[u+away*wing*v,h+y,d+(wing?0:away*v)]
      // Slight overlap between successive chords closes the notches
      // that otherwise appear around the crown at eye level.
      const arc=a=>point(.37*Math.sin(a),.643+.37*Math.cos(a))
      for(let j=0;j<16;j++)
        tube(arc(j*Math.PI/16-.017),arc((j+1)*Math.PI/16+.017),.092,black,'rubber')
      k.round(...point(.113,.239),wing?.51:.299,.478,wing?.299:.51,steel,'brushed')
      box(...point(.377,.236),wing?.024:.251,.226,wing?.251:.024,dark,'brushed')
      box(...point(.097,.675),wing?.224:.047,.451,wing?.047:.224,0xafcfd5,'glass')
      // Brushed return slot and recessed stop button on the end post.
      box(...point(.271,.479),wing?.125:.203,.032,wing?.203:.125,silver,'brushed')
      box(...point(.271,.498),wing?.063:.092,.012,wing?.092:.063,amber)
      k.post(...point(.271,.514),.049,.024,0xc2292b,'lacquer')
      const entry=(dir===1)===start
      const face=wing?(away*wing<0?'W':'E'):start?'S':'N'
      sign(...point(.393,.235),.227,.204,entry?'↑':'−','',face,entry?0x146559:0x972f24,0xffffff)
      tube(point(.363,.408),point(.386,.408),.053,entry?green:red,'lit')
    }
  }
  for(const start of [true,false]){
    const s=start?0:L,away=start?-1:1
    const [u,y,d]=at(s,0)
    const landing=(v,h)=>[u+wing*away*v,y+h,d+(wing?0:away*v)]
    box(...landing(.267,.013),wing?.534:1.401,.026,wing?1.401:.534,silver,'brushed')
    box(...landing(.051,.03),wing?.102:1.397,.016,wing?1.397:.102,amber)
    for(let i=-18;i<=18;i++){
      const [a,h,b]=landing(.183,.029)
      box(a+(wing?0:i*.037),h,b+(wing?i*.037:0),wing?.249:.012,.006,wing?.012:.249,steel)
    }
    // Direction boards are on the outer newel, clear of the walking line.
    const entering=(dir===1)===start
    if(!entering)continue
    const loc=at(s,.52,.85)
    const face=wing?(away*wing<0?'W':'E'):start?'S':'N'
    const floor=dir===1?(upper===2?'L1':'B1'):(upper===2?'L2':'L1')
    const text=wing?(hk?'步道':'歩道'):floor
    // Direction arrows on the flat approach at the entrance.
    for(const side of sides){
      const tip=landing(.658,.026),tail=landing(.921,.026)
      tail[wing?2:0]+=side*.19
      tube(tail,tip,.046,0x158c83,'lit')
    }
    const label=wing?'Walkway':dir===1?'Down':'Up'
    const shift=wing?0:.472*away
    box(loc[0]+wing*away*.37,loc[1]-.063,loc[2]+(wing?0:away*.37),wing?.193:.043,.038,wing?.043:.193,steel)
    box(loc[0]+(wing?wing*away*.472:0),loc[1],loc[2]+shift,
      wing?.061:.287,.19,wing?.287:.061,dark)
    sign(loc[0]+(wing?wing*away*.508:0),loc[1],loc[2]+away*(wing?0:.508),
      .272,.18,text,label,face)
  }
}

// One dynamic draw for the complete flight of treads and another for
// safety marks on both handrails, independent of the number of lanes.
function movingParts(root,lanes){
  const count=lanes.reduce((n,l)=>n+l.length/l.pitch+1,0)
  const treads=new T.InstancedMesh(new T.BoxGeometry(),treadMaterial(),count)
  const marks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
    color:0xf2c35b,metalness:.14,roughness:.63
  }),lanes.length*2*6)
  treads.name='Terminal moving treads'
  marks.name='Handrail safety marks'
  for(const o of [treads,marks]){
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    o.receiveShadow=true
    root.add(o)
  }
  const transform=new T.Object3D()
  const set=(o,i,[u,y,d],w,h,l)=>{
    transform.position.set(u,y,-d)
    transform.scale.set(w,h,l)
    transform.updateMatrix()
    o.setMatrixAt(i,transform.matrix)
  }
  function tick(t){
    let i=0,j=0
    for(const lane of lanes){
      const {length:L,rise,pitch,direction,speed,at,yaw}=lane
      const travel=direction*t*speed
      const phase=travel-Math.floor(travel/pitch)*pitch
      transform.rotation.set(0,yaw,0)
      // Clip the first and last pallet against their comb plates. Clamp
      // the exposed nose height to the landing as a tread emerges.
      const height=rise?.366:.022
      for(let n=-1;n<L/pitch;n++){
        const offset=n*pitch+phase
        const a=Math.max(offset,0),b=Math.min(offset+pitch,L)
        set(treads,i++,at((a+b)/2,.019-height/2),1.396,height,Math.max(.0001,b-a-.002))
      }
      transform.rotation.set(-Math.atan(rise/L),yaw,0,'YXZ')
      for(let n=0;n<6;n++){
        const q=travel+n*L/6
        const s=q-Math.floor(q/L)*L
        const span=Math.min(.139,2*s,2*(L-s))
        for(const side of sides)set(marks,j++,at(s,1.058,.849*side),.048,.008,Math.max(.0001,span))
      }
    }
    treads.instanceMatrix.needsUpdate=marks.instanceMatrix.needsUpdate=true
  }
  tick(0)
  // The moving ends never extend beyond the fixed landings.
  for(const o of [treads,marks]){
    o.computeBoundingSphere()
    o.boundingSphere.radius+=6
  }
  return tick
}

// Stationary perimeter guards belong to the upper deck, independent
// of the travelling handrail. At L1 the west end is also an L2 exit.
function well({box,post},x,d,capped){
  for(const side of sides){
    const u=x+side*2.04
    box(u,.074,d+6,.089,.148,12,steel,'brushed')
    box(u,1.126,d+6,.083,.064,12,silver,'brushed')
    for(let j=0;j<=8;j++){
      post(u,.581,d+j*1.5,.05,1.092,silver,'brushed')
      if(j<8)box(u,.621,d+.75+j*1.5,.024,.928,1.465,0xc9e5e9,'glass')
    }
  }
  if(!capped)return
  box(x,.074,d+12,4,.148,.094,steel,'brushed')
  box(x,1.126,d+12,4.07,.064,.083,silver,'brushed')
  for(const side of sides)box(x+side,.621,d+12,1.97,.928,.024,0xc9e5e9,'glass')
  post(x,.581,d+12,.05,1.092,steel)
}

export function movers(k,level){
  if(level!==2&&level!==1)return ()=>{}
  well(k,-41,64,level===2)
  const lanes=[]
  if(level===2){
    well(k,27,19,true)
    for(const side of sides)lanes.push(machine(side*5,12,0,1,side))
    lanes.push(machine(26,19,5.6,1),machine(28,19,5.6,-1))
  }
  const rise=level===2?5.6:4.8
  lanes.push(machine(-42,64,rise,1),machine(-40,64,rise,-1))
  const metal=surfaceBatch(),glass=surfaceBatch()
  for(const lane of lanes)fixedParts(k,lane,metal,glass,level)
  const skin=new T.Mesh(metal.geometry(),skirtMaterial())
  skin.name='Conveyor skirts and soffits'
  skin.receiveShadow=true
  const guards=new T.Mesh(glass.geometry(),new T.MeshStandardMaterial({
    color:0x93c5d2,transparent:true,depthWrite:false,opacity:.247,
    roughness:.132,metalness:.34,side:T.DoubleSide,forceSinglePass:true
  }))
  guards.name='Conveyor balustrades'
  k.root.add(skin,guards)
  return movingParts(k.root,lanes)
}
