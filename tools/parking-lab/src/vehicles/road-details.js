// Small components on the nearest traffic bodies. All vertices use the
// original shell's coordinate functions, including the curved rear glass.
const paint=1,rubber=6,dark=7,black=15
const path=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const raised=(p,d)=>[p[0],p[1]+d,p[2]]

export function roadDetails({strip,tri,quad},{suv,song,gull,saloon,petrol,w,h,l,cowl,back,deck,skin,crown,belt,ends}){
  // Base gasket and swept blade on the rear deck. The fin sits behind
  // the glass roof. End both skins at a common point on the centreline.
  const station=gull?.282:suv?.308:.125
  const finLength=gull?.124:.158
  const start=station-finLength*.5/l
  const fin=(s,k)=>path(8,t=>{
    const u=start+finLength*t/l,p=crown(s,u,0)
    const height=(suv?.054:.046)*t**1.5
    return [s*(.004+.022*Math.sin(t*2.71))*(1-k*.81),p[1]+.002+k*(height+.004),u*l]
  })
  const baseL=fin(-1,0),baseR=fin(1,0),topL=fin(-1,1),topR=fin(1,1)
  strip(paint,baseL,topL);strip(paint,topR,baseR);strip(paint,topL,topR)
  for(const j of [0,8])quad(paint,baseL[j],baseR[j],topR[j],topL[j])
  strip(rubber,baseL,baseL.map(p=>raised(p,-.005)))
  strip(rubber,baseR,baseR.map(p=>raised(p,-.005)))

  for(const s of [-1,1]){
    // A closed panel gap around each filler door. Both PHEVs have a
    // fuel flap opposite the charging flap. The EV locations differ.
    if(petrol?s===1:song||saloon||(gull?s===1:s===-1)){
      const u=petrol?.362:song?.365:saloon?.361:gull?.355:-.319
      const y=belt(u)-(gull?.134:suv?.147:.126)
      const round=song&&s>0
      const edge=d=>path(28,t=>{
        const angle=t*2*Math.PI
        const profile=x=>round?x:Math.sign(x)*Math.abs(x)**.36
        const a=profile(Math.cos(angle)),b=profile(Math.sin(angle))
        return skin(s,u+(d+.086)*a/l,y+(d+(round?.086:.066))*b,.0045)
      })
      strip(dark,edge(0),edge(.0032))
    }
    // A panel line separates the hood from the shoulder. Stop short of
    // the windscreen frit and the upper light guide.
    const seam=f=>path(23,t=>{
      const u=-.473+(cowl+.468)*t
      return raised(crown(s,u,.86-.056*t+f),.0031)
    })
    strip(dark,seam(0),seam(.0043))
    // Two pairs of recessed ultrasonic transducers, with a thin
    // unpainted isolation ring following the local bumper curvature.
    for(const rear of [false,true]){
      const slots=rear?(song?[[.355,.362],[.811,.328]]:suv?[[.414,.406],[.824,.402]]:
        gull?[[.362,.39],[.8,.36]]:[[.346,.328],[.844,.327]]):
        song?[[.561,.363],[.857,.294]]:suv?[[.39,.308],[.795,.346]]:gull?[[.389,.316],[.787,.313]]:[[.611,.338],[.864,.31]]
      for(const [x,y] of slots){
        const ring=r=>path(10,t=>ends(rear,s*(x+2.36*r*Math.cos(t*Math.PI*2)/w),h*y+r*Math.sin(t*Math.PI*2),.004))
        strip(dark,ring(.008),ring(.011))
      }
    }
  }
  if(saloon)return
  // The arm rests against the lower part of the rear screen, following
  // the changing glass rake. Keep the end cap inside the painted frit.
  const window=(x,u,d)=>{
    const p=crown(Math.sign(x)||1,u,Math.abs(x)/(w*.391))
    return [x,p[1]+.5*d,p[2]+d]
  }
  const arc=deck-back
  const blade=(k,width,depth,a,b,offset)=>{
    const edge=(side,d)=>path(14,t=>{
      const x=a+(b-a)*t
      const u=deck-arc*(offset+.051*t+.016*Math.sin(t*Math.PI))+side*width/l
      return window(x,u,d)
    })
    const u=edge(1,depth),v=edge(-1,depth)
    strip(k,u,v)
    strip(k,u,edge(1,.002));strip(k,v,edge(-1,.002))
  }
  const span=gull?.405:.491
  blade(rubber,.006,.022,-span,-.028,.253)
  blade(black,.009,.03,-span*.615,.002,.221)
  const pivot=deck-arc*.218
  const cover=r=>path(14,t=>window(r*Math.cos(t*2*Math.PI),pivot+r*Math.sin(t*2*Math.PI)/l,.038))
  const ring=cover(.024)
  strip(black,ring,ring.map(p=>[p[0],p[1]-.008,p[2]-.042]))
  const centre=window(0,pivot,.04)
  for(let j=1;j<ring.length;j++)tri(dark,ring[j-1],ring[j],centre)
}
