// Sewn sections in local metres. Both sides of the padding are real surfaces,
// including the back of the seat in the interior mirror. No view-facing cards.
import {dmiEmblem} from '../vehicles/sealdmi.js'
const stitch=11,quilt=12,perforated=8
const dark=0x17191e,edge=0x2d3035
const ease=t=>t*t*(3-2*t)
const clamp=t=>Math.min(1,Math.max(0,t))
const power=(v,p)=>Math.sign(v)*Math.pow(Math.abs(v),p)

// A single rear squab and cushion rolled into the door bolsters. The
// seat centres recede, the shoulders narrow, and the two occupants share
// one raised centre section. Keep the folded armrest below the backlight.
export function rearSeat({car,quad,panel,rear,sweep,bezel}){
  if(car.id==='sealdmi')quad=ivoryCentres(quad)
  const {h,w}=car,bench=rear-.413
  const centre=.23*w
  const arc=(x,r)=>Math.sqrt(Math.max(0,1-(x/r)**2))
  const span=t=>Math.pow(Math.max(0,1-(2*t-1)**12),.43)
  function line(v,cushion){
    const top=cushion?0:ease(clamp((v-.64)/.36))
    const start=cushion?0:ease(clamp((.22-v)/.22))
    const turn=span(v)
    const half=w*(.409-.017*top-.009*start-.017*(1-turn))
    const insert=w*(.093-.030*top-.009*start-.007*(1-turn))
    const depth=.021+.024*Math.sin(v*Math.PI)
    const path=[
      [0,.016,panel],[w*.049,.014,panel],[w*.074,.018,panel],
      [w*.078,.016,edge],[w*.081,.003,dark],[w*.083,.002,dark],
      [w*.087,.020,panel],[w*.093,.026,0x444649,11],
      [w*.107,depth,panel],[centre-insert-.021,.016,panel],
      [centre-insert-.007,.012,panel],[centre-insert-.004,.009,edge,11],
      [centre-insert,.001,dark],[centre-insert+.003,.005,edge],
      [centre-insert*.901,.008,panel,13],[centre-insert*.62,.003,panel,13],
      [centre-insert*.32,.001,panel,13],[centre,0,panel,13],
      [centre+insert*.32,.001,panel,13],[centre+insert*.62,.003,panel,13],
      [centre+insert*.901,.008,panel,13],[centre+insert-.003,.005,panel,13],
      [centre+insert,.001,dark],[centre+insert+.004,.009,edge],
      [centre+insert+.007,.012,panel,11],[centre+insert+.023,.025,panel],
      [half-.058,depth+.018,panel],[half-.035,depth+.017,0x34373b],
      [half-.028,depth+.013,0x4b4e51,11],[half-.019,depth+.007,edge],
      [half-.009,depth-.007,edge],[half,depth-.03,0x1e2023],
      [half,-.074,dark],[half*.75,-.082,dark],[0,-.081,0x131518]
    ]
    return path.map(([x,d,c,k])=>{
      const u=x/half,relief=(d-.004)*turn
      let y,z
      if(cushion){
        y=.268*h+.051*(1-v)+.012*Math.sin(6*v)+relief-.067*(1-turn)
        z=bench-.646+.669*v+.022*u*u
      }else{
        y=h*(.244+.392*v)-.025*u**3*top-.006*(1-turn)
        const lumbar=.023*Math.exp(-(((v-.275)/.19)**2))
        z=bench-.285*(.62*h-y)-lumbar-relief+.041*(1-turn)-.033*u**3
      }
      return {x,y,z,c,k}
    })
  }
  const slices=[0,.004,.014,.028,.055,.11,.168,.236,.30,.37,.45,.52,.61,.70,
    .764,.84,.89,.93,.965,.982,.992,.998,1]
  for(const side of [-1,1])for(const cushion of [true,false]){
    const point=({x,y,z})=>[side*x,y,z]
    let last
    for(const v of slices){
      const next=line(v,cushion)
      if(last)for(let i=1;i<next.length;i++){
        const {c,k}=next[i]
        quad(point(last[i-1]),point(next[i-1]),point(next[i]),point(last[i]),c,c,k)
      }
      last=next
    }
  }
  for(const side of [-1,1]){
    // Buckle anchored in the crevice between bolster and armrest.
    const socket=(u,v,d)=>[side*(.094*w+u),.274*h+d,bench-.181+v]
    bezel(socket,0,0,.046,.062,.009,[[0,-.068],[.001,.010,dark],[.004,.016,edge]],dark)
    bezel(socket,0,-.012,.036,.019,.006,[[0,.016],[.002,.020,0x6e2023]],0x993132)
    const belt=(v,u,d)=>{
      const x=.358*w+.047*v+u
      const y=.30*h+.333*h*v
      const offset=.017+.051*arc(v-.46,.56)
      return [side*x,y,bench-.285*(.62*h-y)-.055-offset+.041*v**9-d]
    }
    sweep(belt,[[-.023,.002,dark],[-.021,.004,edge,3],[-.018,.004,0x47494d,3],
      [.019,.004,0x323438,3],[.021,.004,edge],[.023,.001,dark]],-.081,1.02,18)
    bezel((u,v,d)=>belt(v,u,d),0,.25,.053,.101,.012,
      [[0,.004],[.004,.009,0xa8adb2,2],[.006,.013,edge]],0x191a1e)
  }
  // Centre fold-down armrest and pull.
  const centreMap=(u,v,d)=>[u,v,bench-.285*(.62*h-v)-.013-.024*Math.exp(-(((v/h-.35)/.083)**2))-d]
  bezel(centreMap,0,.439*h,.153*w,.273*h,.026,[
    [0,-.026],[.002,.006,dark],[.005,.007,0x17181c],
    [.009,.012,0x2a2e33],[.013,.017,panel],[.017,.018,edge,11]
  ],panel)
  bezel(centreMap,0,.548*h,.078,.016,.007,
    [[0,.018],[.002,.020,edge],[.004,.021,dark]],0x25272a,3)
}

export function restraint(quad,x,y,z,rx,ry,rz,panel,rear=false,dmi=false){
  // Cross sections normal to the thickness of the pad. The rear surface
  // pinches towards the shell and the front face is very slightly dished.
  const ring=(scale,d)=>{
    const points=[]
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24
      const u=power(Math.cos(a),.52)*scale,v=power(Math.sin(a),.52)*scale
      points.push([x+rx*u*(rear?1:.962+.087*v-.053*v*v),
        y+ry*v,z+rz*d-(rear?.001:.011)*u*u-.011*v])
    }
    return points
  }
  let last
  // The two fine lines on the DM-i are piping just behind the front
  // surface. Keep the whole pad in the same leather up to the rear cap.
  const sections=dmi?[
    [.001,-1],[.26,-1,panel],[.49,-.99,panel],[.66,-.966,panel],
    [.762,-.931,panel],[.812,-.906,panel],[.823,-.897,0x6b383a,stitch],
    [.849,-.881,panel],[.862,-.852,0x633638],[.87,-.863,0x774044],
    [.886,-.844,panel],[.916,-.804,panel],[.951,-.727,panel],
    [.975,-.611,panel],[.988,-.471,panel],[.995,-.363,panel],
    [.996,-.341,0x6d393c,stitch],[.998,-.288,panel],
    [.989,-.264,0x673339],[.999,-.245,0x734345],[1,-.197,panel],
    [1.001,.032,panel],[.994,.239,panel],[.973,.455,panel],
    [.944,.622,panel],[.905,.748,0x824b4d],[.85,.846,0x854c4e],
    [.748,.928,0x784549],[.563,.971,0x734347],[.32,.993,0x704145],[.001,1,0x6a393c]
  ]:[
    [.001,-1],[.35,-1,panel,perforated],[.61,-.98,panel,perforated],
    [.76,-.94,panel,perforated],[.817,-.90,panel,perforated],[.83,-.90,0x545559],
    [.85,-.87,panel],[.864,-.823,dark],[.876,-.837,0x25272a],[.91,-.795,panel],
    [.95,-.706,panel],[.978,-.576,panel],[.993,-.434,0x313439],
    [1,-.20,edge],[1,.061,edge],[.996,.104,0x383c41],[.987,.128,dark],
    [.989,.158,dark],[.995,.194,0x454649],[.990,.35,0x2b2d32],
    [.964,.563,0x27292e],[.927,.72,0x24272b],[.841,.857,edge],
    [.66,.95,edge],[.399,.987,edge],[.001,1,edge]
  ]
  for(const [scale,d,color,kind] of sections){
    const next=ring(scale,d)
    if(last) for(let i=0;i<last.length;i++){
      const j=(i+1)%last.length
      quad(last[i],last[j],next[j],next[i],color,color,kind)
    }
    last=next
  }
  if(dmi&&(!rear||x!==0)){
    // Raised lettering on the nearly flat centre of the head restraint.
    const mark=(a,b,width,lift)=>{
      const u=-a*.000385,v=b*.00046+(rear?.004:0)
      return [x+u,y+v+width,z-rz-(rear?.001:.011)*(u/(rx*(rear?1:.962)))**2-.011*(v+width)/ry-lift]
    }
    for(const path of dmiEmblem)for(const [width,depth,c] of [[.00175,.001,0x4b272d],[.001,.0022,0xb3857e]]){
      let last
      for(const [i,[a,b]] of path.entries()){
        const [u,v]=path[Math.max(i-1,0)],[q,r]=path[Math.min(i+1,path.length-1)]
        const angle=Math.atan2(r-v,q-u)
        const edge=s=>mark(a-s*width*Math.sin(angle)/.000385,b,s*width*Math.cos(angle),depth)
        const row=[edge(-1),edge(1)]
        if(last)quad(...last,row[1],row[0],c,c)
        last=row
      }
    }
  }
}

// One continuous cross-section through the lumbar support, thigh pad or
// shoulder. Side bolsters come forward and fold back into a hard rear shell.
function upholstery(quad,panel,shape,dmi){
  let last
  const slices=[0,.004,.012,.026,.049,.076,.109,.16,.217,.296,.39,.47,
    .523,.595,.652,.707,.765,.816,.861,.899,.927,.949,.969,.985,.995,1]
  // The light leather accentuates flat shoulders at grazing angles.
  // Refine long spans only, sampling the same analytic lumbar contour.
  const rings=dmi?slices.flatMap((v,i)=>v-slices[i-1]>.037?[(slices[i-1]+v)*.5,v]:[v]):slices
  for(const v of rings){
    const {map,roll,half,centre,pad,thick}=shape(v)
    const band=half-centre
    const path=[
      [0,0,panel,quilt],[centre*.25,.0007,panel,quilt],[centre*.51,.003,panel,quilt],
      [centre*.74,.006,panel,quilt],[centre*.905,.009,panel,quilt],
      [centre-.007,.008,panel,quilt],[centre-.002,.005,0x2c2f33,quilt],
      [centre,-.0005,dark],[centre+.002,.003,0x22252a],
      [centre+.005,.011,panel],[centre+.0066,.014,0x777574,stitch],
      [centre+band*.22,.012+pad*.25,panel],[centre+band*.41,.018+pad*.66,panel],
      [centre+band*.56,.018+pad*.89,panel],[centre+band*.682,.016+pad,panel],
      [centre+band*.78,.012+pad,panel],[centre+band*.82,.010+pad*.977,edge],
      [centre+band*.85,.010+pad*.95,0x4e5050],[centre+band*.894,.007+pad*.89,panel],
      [centre+band*.946,.004+pad*.73,panel],[centre+band*.984,pad*.51,edge],
      [half,pad*.25,edge],[half-.001,-.006,edge],
      [half-.004,-.023,0x24272c],[half-.009,-.044,0x22252a],
      [half-.013,-.047,dark],[half-.017,-.05,0x414449],
      [half-.021,-.065,0x24272c],[half-.032,-.082,0x1e2126],
      [half-.051,-.095,0x21252a],[half*.62,-.101,0x24272c],
      [half*.307,-.107,0x24272c],[0,-.109,0x21252a]
    ]
    if(dmi){
      path.splice(12,0,[centre+band*.315,.0156+pad*.46,panel])
      path.splice(14,0,[centre+band*.485,.0185+pad*.79,panel])
    }
    const next=[-1,1].map(s=>path.map(([u,d])=>{
      const w=roll*(d>0?d:d*thick/.109)-(1-roll)*.044
      return map(u*s,w)
    }))
    if(last)for(let i=0;i<2;i++)for(let j=1;j<path.length;j++){
      const [,,c,k]=path[j]
      quad(last[i][j-1],next[i][j-1],next[i][j],last[i][j],c,c,k)
    }
    last=next
  }
}

function ivoryCentres(quad){
  return (a,b,c,d,u,v,k,...rest)=>{
    const centre=k===quilt||k===13
    const tone=n=>centre?0xede2d5:n===edge?0x6b3b3c:n===0x4e5050?0x945a58:n
    return quad(a,b,c,d,tone(u),tone(v),centre?14:k,...rest)
  }
}
export function bucket(car,quad,panel){
  const dmi=car.id==='sealdmi'
  if(dmi)quad=ivoryCentres(quad)
  const {w,h}=car,x=.23*w,top=.69*h
  const slope=y=>.022+.235*(y-.29*h)
  const shoulder=v=>ease(clamp((v-.65)/.35))
  const end=v=>Math.pow(Math.max(0,1-(2*v-1)**10),.39)
  upholstery(quad,panel,v=>{
    const cap=shoulder(v),roll=end(v)
    const waist=1-.128*Math.sin(Math.PI*v)**2+.023*Math.cos(5*Math.PI*v)
    const half=.144*w*waist*(.81+.19*roll)*(1-.4*cap**2)
    const centre=half*(.566+.04*Math.cos(Math.PI*v)-.2*cap)
    const pad=.008+.068*Math.sin(Math.PI*(.11+v*.83))**1.55
    const y=h*(.267+.423*v)
    const lumbar=.021*Math.exp(-(((v-.279)/.168)**2))
    return {half,centre,roll,pad,thick:.111+.022*Math.sin(Math.PI*v),
      map:(u,d)=>[x+u,y-.024*(u/half)**2*cap,slope(y)-lumbar-d]}
  },dmi)
  upholstery(quad,panel,v=>{
    const roll=end(v),half=.147*w*(.846+.154*roll)*(1-.036*Math.cos(v*Math.PI))
    const z=-.424+.515*v
    return {half,centre:half*(.6-.038*v),roll,pad:.029*roll,thick:.116,
      map:(u,d)=>[x+u,.29*h-.124*z+.006*Math.sin(9*v)+d,z+.017*(u/half)**2]}
  },dmi)
  const z=slope(top)+.035
  restraint(quad,x,.781*h,z,.074*w,.078*h,.073,panel,false,dmi)
  // Steel pins, ferrules and the shadow where each pin enters the upholstery.
  for(const s of [-1,1]){
    const rings=[[-.042,.018],[-.006,.021,dark],[-.003,.021,edge],[.001,.019,0x37393d],
      [.002,.012,0x26282b],[.003,.008,dark],[.005,.007,0x44494e],[.056,.007,0x91979b,2]]
    let prev
    for(const [height,r,c,k] of rings){
      const side=[]
      for(let i=0;i<12;i++){
        const t=i*Math.PI/6
        side.push([x+s*.066+Math.cos(t)*r,top+height,z+Math.sin(t)*r])
      }
      if(prev)for(let i=0;i<12;i++){
        const j=(i+1)%12
        quad(prev[i],side[i],side[j],prev[j],c,c,k)
      }
      prev=side
    }
  }
}
