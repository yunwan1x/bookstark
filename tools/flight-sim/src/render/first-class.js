import {firstRows} from '../sim/walk.js'
import {glass,rect,placard} from './cabin-finishes.js'
import {upholsteryBatch} from './upholstery.js'

// The front cabin narrows towards the radome. The first two rows have
// window suites only, with an extra pair at the centre of the widest row.
export function firstClass(root,finish,add,lamps,arches,windows,fittings,carpet,shades){
  const {add:seat,build}=upholsteryBatch(root,finish,{leather:true})
  const warm=0xded7c8,slate=0x52545a,tan=0x887c6a,metal=0xb5b3ad
  const width=z=>2.976-1.017*((z+29.3)/6.12)**2
  const nose=-35.42
  for(const side of [-1,1]){
    const wall=(batch,z,next,h,top,tint,uv,a=0,b=0)=>{
      const p=(z,y,inset)=>[side*(width(z)-inset),y,z]
      batch.quad(p(z,h,a),p(next,h,a),p(next,top,b),p(z,top,b),tint,uv)
    }
    for(let j=0;j<9;j++){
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
  add(0,1.235,nose,4.02,2.47,.069,warm)
  add(0,.932,nose+.051,1.52,1.862,.089,0xe9dbcd,0,'walnut')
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
  for(const side of [-1,1])for(const [i,z] of firstRows.entries()){
    const positions=[side*(1.94+i*.155)]
    if(i===2)positions.push(side*.442)
    for(const x of positions){
      const center=Math.abs(x)<1,angle=center?0:-side*.083
      const p=center?x-side*.387:side*Math.min(Math.abs(x)+.411,width(z-.86)-.082)
      const foot=center?x:side*Math.min(Math.abs(x),width(z-1.534)-.375)
      const frame=0x897d6e
      // The shell wraps around both shoulders and sits on a recessed plinth.
      add(x,.196,z-.106,.713,.392,.758,0x292c33)
      add(x,.051,z-.106,.749,.1,.793,0x39383a)
      for(const sign of [-1,1]){
        for(let k=0;k<7;k++){
          const theta=(k+.5)*Math.PI/14
          const u=x+sign*(.225+.196*Math.sin(theta)),v=z+.077+.196*Math.cos(theta)
          add(u,.697,v,.054,1.043,.048,frame,sign*theta)
          add(u,1.216,v,.059,.021,.056,metal,sign*theta)
        }
        add(x+sign*.396,.558,z-.179,.09,.407,.629,frame)
        seat('arm',x+sign*.385,.777,z-.247,.096,.078,.746,0,0x514a47)
        add(x+sign*.391,.731,z-.563,.067,.017,.138,metal)
      }
      add(x,.513,z+.223,.878,1.002,.173,tan)
      add(x,.826,z+.276,.894,.692,.086,0xffefdf,0,'walnut')
      add(x,.921,z+.329,.629,.428,.06,slate)
      fittings.quad([x-.297,.754,z+.361],[x+.297,.754,z+.361],[x+.297,1.09,z+.361],[x-.297,1.09,z+.361],0xffffff,rect(.596,.731,.309,.204))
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
  build()
}
