// Photographic fits for the 2023 121 km 尊荣型. Distances are in metres.
// These small pressings/finishes attach to the real triangular wing surface;
// they are not decals facing the viewer and they do not change the wheelbase.
const PAINT=1,METAL=3,DARK=7,BLACK=15
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}

export function dmiFenderBlade({front,profile,at,strip}){
  // At the hub-aligned side view the sweep runs from 0.088 to 0.266
  // wheelbase behind the front hub. The tip passes the front door shut.
  // Interpolate all samples on the original skin (do not bridge the shut
  // with a straight quad, which would disappear inside the curved wing).
  const band=(v,d)=>Array.from({length:34},(_,i)=>{
    const t=i/33,z=front+.253+.512*t
    const width=(.002+.020*ease(t/.09))*(1-.91*ease((t-.67)/.33))
    const y=profile(z)[1]-.098+.011*t-.009*Math.sin(Math.PI*t)
    return at(z,y+v*width,d)
  })
  strip(DARK,band(.65,.0020),band(-.87,.0022))
  strip(METAL,band(.61,.0031),band(.14,.0061))
  strip(METAL,band(.14,.0061),band(-.31,.0046))
  strip(PAINT,band(-.31,.0046),band(-.81,.0025))
}

export function dmiRearCheek({l,h,ax,sideAt,point,strip}){
  // One ribbon bends from the back face onto the flank. Two separately
  // projected trim pieces produced an extra diagonal slot in profile.
  // Front edge of this return is a pressed flat, not a blade badge.
  const meet=.835, lengthAt=y=>{
    let lo=.444*l,hi=.5*l
    for(let j=0;j<17;j++){
      const z=(lo+hi)/2
      if(Math.abs(sideAt(z,y,0)[0])>ax*meet)lo=z
      else hi=z
    }
    return .5*(lo+hi)
  }
  const commonUpper=.335*h
  const face=[
    [.627,.323,.002],[.638,.330,.012],[.657,.334,.018],
    [.708,.335,.022],[.766,.335,.026],[.805,.335,.031],[meet,.335,.035]
  ]
  // Transverse row: upper reveal, two planes of pressed and painted
  // steel, and the final return. Mount both halves in local horizontal
  // normals; the lower reflector belongs to the separate rear valance.
  const band=(v,d)=>{
    const end=face.map(([x,y,thick])=>point(true,x,y-v*thick/h,d))
    const corner=lengthAt(commonUpper-v*.035)
    for(let i=1;i<=32;i++){
      const t=1-i/32
      // t=0 at the forward/lower tip. A slightly swept cut across the
      // width distinguishes the bumper relief from a pointed chrome spear.
      const tip=.428*l+.038*v
      const w=.038+.060*ease(t/.39)-.063*ease((t-.72)/.28)
      const y=.377+(commonUpper-.377)*(1-(1-t)**1.33)-v*w
      const z=tip+(corner-tip)*t
      const p=sideAt(z,y,0)
      p.depth=.0012+(d-.0012)*ease(t/.10)
      p.angle=(Math.PI/2)*(1-ease(t)*.44)
      end.push(p)
    }
    return end
  }
  const sections=[
    [-.085,.0012],[0,.0030,BLACK],[.088,.0038,BLACK],
    [.14,.0047,DARK],[.38,.012,PAINT],[.72,.022,PAINT],
    [.93,.026,PAINT],[1.0,.015,PAINT],[1.08,.0014,PAINT]
  ]
  let prior
  for(const [v,d,part] of sections){
    const next=band(v,d)
    if(prior)strip(part,prior,next)
    prior=next
  }
}

// Side (not nose) coordinates for the true outboard air curtain. A front
// projection onto the bumper placed the dark core right beside the grille,
// where it looked like a round hole. Fractions are z/l measured front to rear.
const curtainSections=[
    [.384,-.474,-.4737],[.381,-.4738,-.468],[.375,-.4715,-.459],
    [.36,-.468,-.451],[.344,-.465,-.4485],[.325,-.461,-.446],
    [.302,-.457,-.442],[.279,-.453,-.438],[.256,-.449,-.4345],
    [.234,-.444,-.432],[.213,-.4388,-.4304],[.195,-.4341,-.429],
    [.187,-.432,-.4289],[.183,-.4306,-.4294],[.181,-.4301,-.4298]
  ]

// Return of the painted nose into the outer air duct. Profile photography
// constrains its longitudinal stations, but the front three-quarter also
// reveals a wide, front-facing throat. Cut the inboard end into the bumper
// rather than stretching the entire aperture forward along the flank.
export function dmiCurtainReturn(u,v){
  if(u<-.5||u>-.424||v<.161||v>.402)return 0
  let i=1
  while(i<curtainSections.length-1&&v<curtainSections[i][0])i++
  const [y0,a0,b0]=curtainSections[i-1],[y1,a1,b1]=curtainSections[i]
  const t=Math.min(1,Math.max(0,(v-y0)/(y1-y0))),a=a0+(a1-a0)*t,b=b0+(b1-b0)*t
  const high=ease((v-.170)/.082)*(1-ease((v-.284)/.112))
  const approach=ease((u+.5)/(a+.5))
  return .124*high*approach*(1-ease((u-a)/(b-a)))
}

// The pressed sheet and the lip must share a surface, not just the same
// outline in profile. Refine only the participating bumper cells in their
// original two triangle planes and sample the physical return afterwards.
// This preserves the rest of the car, including the central grille and lights.
export function dmiCurtainPanel(s,h,l,quad,a,b,tri=quad){
  for(let i=1;i<a.length;i++){
    const corners=[a[i-1],b[i-1],b[i],a[i]]
    const u0=a[i][2]/l,u1=b[i][2]/l,v0=Math.min(...corners.map(p=>p[1]))/h,v1=Math.max(...corners.map(p=>p[1]))/h
    if(u0>=-.424||v1<=.161||v0>=.402){
      quad(PAINT,...corners);continue
    }
    // Pick the knots from each shared edge alone. Adjacent patches can
    // have very different gradients. Independent grids left cracks in
    // the painted sheet after the final bumper warp.
    const divisions=(a,b,span)=>{
      const u=a[2]/l,v=a[1]/h,x=b[2]/l,y=b[1]/h
      const mid=dmiCurtainReturn((u+x)/2,(v+y)/2)
      const lo=dmiCurtainReturn(u,v),hi=dmiCurtainReturn(x,y)
      if(Math.max(lo,hi,mid)<.00018)return 1
      const slope=Math.max(lo,hi,mid)-Math.min(lo,hi,mid)
      return Math.max(1,Math.ceil(span/(slope>.016?.008:slope>.006?.012:.022)))
    }
    const [sw,se,ne,nw]=corners
    const bottom=divisions(sw,se,se[2]-sw[2]),top=divisions(nw,ne,ne[2]-nw[2])
    const west=divisions(sw,nw,nw[1]-sw[1]),east=divisions(se,ne,ne[1]-se[1])
    const nu=Math.max(bottom,top),nv=Math.max(west,east)
    if(nu===1&&nv===1){quad(PAINT,...corners);continue}
    const p=corners.map(([x,y,z])=>[x+s*dmiCurtainReturn(z/l,y/h),y,z])
    const point=(u,v)=>{
      if(u===0||u===1){
        const n=u===0?west:east
        v=Math.round(v*n)/n
      }else if(v===0||v===1){
        const n=v===0?bottom:top
        u=Math.round(u*n)/n
      }
      const w=u>=v?[1-u,u-v,v,0]:[1-v,0,u,v-u]
      const q=[0,1,2].map(k=>w.reduce((val,t,j)=>val+t*p[j][k],0))
      q[0]-=s*dmiCurtainReturn(q[2]/l,q[1]/h)
      return q
    }
    const area=(a,b,c)=>(b[2]-a[2])*(c[1]-a[1])-(b[1]-a[1])*(c[2]-a[2])
    let left=Array.from({length:nv+1},(_,j)=>point(0,j/nv))
    for(let k=1;k<=nu;k++){
      const right=Array.from({length:nv+1},(_,j)=>point(k/nu,j/nv))
      for(let j=1;j<=nv;j++){
        const a=left[j-1],b=right[j-1],c=right[j],d=left[j]
        // Emit the original diagonal, skipping collapsed boundary edges.
        if(area(a,b,c)>1e-12)tri(PAINT,a,b,c)
        if(area(a,c,d)>1e-12)tri(PAINT,a,c,d)
      }
      left=right
    }
  }
}

export function dmiAirCurtain({l,h,sideAt,point,strip}){
  // The underlying shell is triangulated. Sample both ways so a broad
  // near-front-facing band follows the physical return, without bridging
  // triangles or getting clipped away in the centre by its own body paint.
  const sections=[curtainSections[0]]
  for(let i=1;i<curtainSections.length;i++){
    const a=curtainSections[i-1],b=curtainSections[i]
    const n=Math.ceil((a[0]-b[0])*h/.0095)
    for(let j=1;j<=n;j++)sections.push(a.map((x,k)=>x+(b[k]-x)*j/n))
  }
  const mount=(y,a,b,f,d)=>{
    const p=sideAt((a+(b-a)*f)*l,y*h,0)
    p.depth=d;p.angle=Math.PI/2
    return p
  }
  // Painted rim, satin trough and dark vane field share a physical
  // opening. Keep the outer (side-visible) lip; the vane face wraps
  // inwards across the front corner instead of spreading along the side.
  const bands=[[-.055,.002],[0,.004,PAINT],[.045,.006,BLACK],
    [.15,.006,DARK],[.70,.006,14],[.91,.006,DARK],[1,.005,BLACK],[1.04,.002,PAINT]]
  let prev
  for(let i=0;i<bands.length;i++){
    const [end,deep,part]=bands[i],[start,from]=bands[Math.max(0,i-1)],n=Math.max(1,Math.ceil((end-start)/.110))
    for(let j=1;j<=n;j++){
      const f=start+(end-start)*j/n,d=from+(deep-from)*j/n
      const row=sections.map(([y,a,b])=>mount(y,a,b,f,d))
      if(prev)strip(part,prev,row)
      prev=row
    }
  }
  // The narrow horizontal fender lip joins the top of the inlet. Curve
  // around the moulded corner rather than leaving a separate floating rule.
  const lip=(dy,d)=>{
    const end=[[.385,.383],[.46,.383],[.546,.383],[.627,.385],[.714,.387],[.792,.386]].map(([x,y])=>point(false,x,y+dy,d))
    const a=end.at(-1),[y,z,w]=sections[0],b=mount(y+dy,z,w,.35,d)
    for(let i=1;i<=13;i++){
      const t=i/13,u=1-t,p=a.map((v,j)=>v+(b[j]-v)*t)
      p.depth=d;p.angle=a.angle*u+b.angle*t;end.push(p)
    }
    return end
  }
  strip(DARK,lip(-.0018,.0048),lip(.0011,.0053))
  strip(PAINT,lip(.0011,.0053),lip(.0053,.001))
}

export function dmiRocker({front,back,arch,at,strip,joint=strip}){
  // Narrow satin lip in the front two-thirds. A broad satin-silver
  // return picks up in front of the rear wheel, not a uniform chrome bar.
  let prior
  for(let i=0;i<=58;i++){
    const t=i/58,z=front+arch+(back-front-2*arch)*t
    const y=.210+.018*ease(t/.68)
    const high=.051*ease((t-.62)/.16)*(1-.40*ease((t-.80)/.20))
    const row=[at(z,.164,.0010),at(z,y-.015,.0030),at(z,y-.008,.0041),
      at(z,y+.001,.0047),at(z,y+.001+.73*high,.008),
      at(z,y+.003+high,.004),at(z,y+.006+high,.0013)]
    if(prior)for(let j=1;j<row.length;j++){
      const bright=high>.0001?METAL:PAINT
      const part=[BLACK,DARK,METAL,bright,bright,DARK][j-1]
      const draw=j===2||j===3||j===6?joint:strip
      draw(part,prior.slice(j-1,j+1),row.slice(j-1,j+1),true)
    }
    prior=row
  }
}
