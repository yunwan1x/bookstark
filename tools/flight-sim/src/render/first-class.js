import {surfaceBatch} from './structures.js'
import {mesh} from './primitives.js'
import {panelDetail} from './interior-materials.js'
import {firstRows,firstSuites} from '../sim/walk.js'
import {glass,rect,placard} from './cabin-finishes.js'
import {upholsteryBatch} from './upholstery.js'

// Adjacent strips share an exact cross-section, including normals and grain.
function shoulder(batch,x,z,sign,low,high,depth,color){
  const start=sign<0?-Math.PI/2:0
  const axis=x+sign*(Math.abs(x)<1&&x*sign<0?.214:.225)
  const inner=.196-depth/2,outer=.196+depth/2
  const section=t=>{
    const theta=start+t*Math.PI/2,s=Math.sin(theta),c=Math.cos(theta)
    const at=(r,y)=>[axis+r*s,y,z+.077+r*c]
    return {a:at(inner,low),b:at(outer,low),c:at(outer,high),d:at(inner,high),n:[s,0,c],m:[-s,0,-c]}
  }
  let l=section(0)
  batch.quad(l.a,l.b,l.c,l.d,color)
  for(let i=1;i<=16;i++){
    const r=section(i/16),u=(i-1)/16,v=i/16
    const uv=[u,0,v,0,v,1,u,1]
    batch.quad(l.b,r.b,r.c,l.c,color,uv,[l.n,r.n,r.n,l.n])
    batch.quad(l.d,r.d,r.a,l.a,color,uv,[l.m,r.m,r.m,l.m])
    batch.quad(l.c,r.c,r.d,l.d,color,uv)
    batch.quad(l.a,r.a,r.b,l.b,color,uv)
    l=r
  }
  batch.quad(l.d,l.c,l.b,l.a,color)
}

// The front cabin narrows towards the radome. The first two rows have
// window suites only, with an extra pair at the centre of the widest row.
export function firstClass(root,finish,add,lamps,arches,windows,fittings,carpet,shades,wide=false){
  const {add:seat,build}=upholsteryBatch(root,finish,{leather:true})
  const warm=0xded7c8,slate=0x52545a,tan=0x887c6a,metal=0xb5b3ad
  const shells=surfaceBatch(),rails=surfaceBatch()
  const nose=wide?-32.7:-35.42
  const width=z=>2.976-(wide?.87:1.017)*((z+29.3)/(wide?3.4:6.12))**2
  const suites=wide?firstSuites:firstRows
  for(const side of [-1,1]){
    const wall=(batch,z,next,h,top,tint,uv,a=0,b=0)=>{
      const p=(z,y,inset)=>[side*(width(z)-inset),y,z]
      batch.quad(p(z,h,a),p(next,h,a),p(next,top,b),p(z,top,b),tint,uv)
    }
    for(let j=0;j<(wide?5:9);j++){
      const z=nose+j*.68,next=z+.68
      wall(arches,z,next,0,.72,0xc5beb1)
      wall(windows,z,next,.72,1.582,0xffffff,glass,0,.134)
      wall(arches,z,next,1.58,1.825,0xd8d0c2,undefined,.134,.322)
      wall(arches,z,next,1.825,2.17,warm,undefined,.322,.61)
      wall(arches,z,next,2.17,2.452,0xf1e8d9,undefined,.61,.998)
      arches.quad([0,2.452,z],[0,2.452,next],[side*(width(next)-.998),2.452,next],[side*(width(z)-.998),2.452,z],warm)
      carpet.quad([0,0,z],[0,0,next],[side*width(next),0,next],[side*width(z),0,z],0xf3d5b5)
      const edge=(width(z)+width(next))*.5-.971
      const tilt=Math.atan2(side*(width(next)-width(z)),.68)
      lamps.push([side*edge,2.403,z+.34,.085,.036,.704,0xffedc2,tilt])
      add(side*edge,2.372,z+.34,.116,.037,.711,warm,tilt)
      add(side*.608,2.444,z,.009,.014,.681,0xbcb3a4)
      if(j%2)for(const u of [.085,.179]){
        add(side*u,2.441,z,.066,.019,.086,metal)
        lamps.push([side*u,2.424,z,.051,.018,.065,0xfff6d9])
      }
    }
    add(side*2.864,1.025,-29.298,.249,2.05,.048,warm)
  }
  // Follow the end station into both side liners. The A380 lower
  // sidewalls sit 96 mm outside the old rectangular bulkhead.
  const cap=[[0,0],[.72,0],[1.58,.134],[1.825,.322],[2.17,.61],[2.466,.998]]
  for(let i=1;i<cap.length;i++){
    const [h,inset]=cap[i-1],[y,shoulder]=cap[i]
    const x=width(nose)-inset+.023,u=width(nose)-shoulder+.023
    arches.quad([-x,h,nose],[x,h,nose],[u,y,nose],[-u,y,nose],warm)
  }
  // Frame the forward cabinet with a shadow gap, satin reveal and kick plate.
  add(0,.966,nose+.042,1.562,1.932,.048,slate)
  add(0,.965,nose+.078,1.52,1.892,.042,0xe9dbcd,0,'walnut')
  add(0,.074,nose+.104,1.48,.108,.012,metal)
  for(const s of [-1,1]){
    add(s*.713,.998,nose+.101,.008,1.707,.006,metal)
    add(s*.061,.954,nose+.109,.018,.224,.021,metal)
    for(const dy of [-.089,.089])add(s*.061,.954+dy,nose+.102,.025,.023,.019,slate)
  }
  add(0,.812,nose+.101,.007,1.364,.006,0x393230)
  add(0,1.497,nose+.101,1.421,.007,.006,0x393230)
  placard(root,'FIRST CLASS',0,1.619,nose+.11,.702,.113,0,'#615748','#f7ead3')
  for(const s of [-1,1]){
    const x=s*1.193
    add(x,1.006,nose+.136,.84,.57,.129,slate)
    fittings.quad([x-.4,.791,nose+.205],[x+.4,.791,nose+.205],[x+.4,1.243,nose+.205],[x-.4,1.243,nose+.205],
      0xffffff,rect(.596,.731,.309,.204))
    add(x,.715,nose+.182,.876,.038,.201,metal)
    add(x,.61,nose+.145,.84,.162,.16,0xf9efe0,0,'walnut')
    lamps.push([x,.667,nose+.244,.727,.016,.018,0xffe4ad])
  }
  for(const side of [-1,1])for(const [i,z] of suites.entries()){
    const positions=[side*(1.94+i*.155)]
    if(i===suites.length-1)positions.push(side*.442)
    for(const x of positions){
      const center=Math.abs(x)<1,angle=center?0:-side*.083
      const p=center?x-side*.387:side*Math.min(Math.abs(x)+.411,width(z-.86)-.082)
      const foot=center?x:side*Math.min(Math.abs(x),width(z-1.534)-.375)
      const frame=0x897d6e
      // The shell wraps around both shoulders and sits on a recessed plinth.
      add(x,.196,z-.106,.713,.392,.758,0x292c33)
      add(x,.051,z-.106,.749,.1,.793,0x39383a)
      for(const sign of [-1,1]){
        shoulder(shells,x,z,sign,.1755,1.2055,.048,frame)
        shoulder(rails,x,z,sign,1.2055,1.2265,.056,metal)
        add(x+sign*.396,.558,z-.179,.09,.407,.629,frame)
        seat('arm',x+sign*.385,.777,z-.247,.096,.078,.746,0,0x514a47)
        add(x+sign*.391,.731,z-.563,.067,.017,.138,metal)
      }
      add(x,.513,z+.223,.878,1.002,.173,tan)
      add(x,.826,z+.276,.894,.692,.086,0xffefdf,0,'walnut')
      add(x,.921,z+.329,.629,.428,.06,slate)
      fittings.quad([x-.297,.754,z+.361],[x+.297,.754,z+.361],[x+.297,1.09,z+.361],[x-.297,1.09,z+.361],0xffffff,rect(.596,.731,.309,.204))
      // Shallow shelf below the display with a slip-resistant liner and lip.
      add(x,.687,z+.346,.668,.027,.116,metal)
      add(x,.703,z+.353,.622,.006,.078,0x393533,0,'rubber')
      add(x,.709,z+.4,.663,.021,.012,tan)
      add(x,.645,z+.322,.568,.055,.013,0x4f3a2c)
      add(x,.645,z+.337,.112,.014,.021,metal)
      add(x,.443,z-.251,.776,.15,.933,0x655d50)
      add(p,.426,z-.261,.086,.851,1.126,warm)
      add(p,.856,z-.261,.112,.023,1.137,metal)
      add(p,.872,z-.261,.115,.013,1.132,0xffe9d5,0,'walnut')
      seat('seat',x,.524,z-.303,.681,.134,.76,0,0x806f62,angle)
      seat('back',x,.905,z,.688,.89,.225,.182,0x6f6055,angle)
      seat('head',x,1.298,z+.055,.677,.292,.237,.166,0x736059,angle)
      seat('cover',x,1.298,z+.055,.36,.292,.237,.166,0xfff5e9,angle)
      seat('bolster',x,.734,z-.281,.469,.289,.154,.31,0xf8e8d1,angle,side*.062)
      seat('seat',foot,.435,z-1.303,.672,.175,.443,0,0x7c6a60,angle)
      add(foot,.206,z-1.303,.608,.412,.386,slate)
      add(foot,.026,z-1.303,.621,.052,.418,0x242327)
      shades.push([foot,z-1.303,1.15,.821],[x,z-.123,1.49,1.781])
      lamps.push([x,.096,z-.486,.612,.023,.028,0xc4c9ff])
      shades.push([x,z-.451,1.31,2.41])
      if(!center&&i>0){
        add(p,.942,z-.612,.036,.139,.036,0x55623b)
        add(p,1.033,z-.612,.056,.046,.055,0x91142a)
      }
    }
  }
  for(const [batch,name] of [[shells,'polymer'],[rails,'alloy']]){
    const trim=mesh(root,batch.geometry(),panelDetail(finish(name,{vertexColors:true}),2))
    trim.name='First class shoulder '+name
  }
  build()
}
