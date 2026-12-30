import {dmiFenderBlade,dmiRearCheek,dmiRocker,dmiAirCurtain,dmiCurtainReturn} from './sealdmi-side.js'
import {dmiShuts,dmiShutHalf} from './sealdmi-panels.js'
import {dmiWiperStrips} from './dmi-wiper-profile.js'
// 2023 Chinese Seal DM-i. These are measured proportions of the visible
// features in side/front/rear photographs, not factory surface data.
// Use the same end-panel deformation for sheet metal, trim and lighting.
const PAINT=1,METAL=3,LED=4,TAIL=5,RUBBER=6,DARK=7,GRILLE=9,LAMP=10,VENT=14,BLACK=15
const mix=(a,b,t)=>a.map((x,j)=>x+t*(b[j]-x))

// Nominal horizontal slices of the 2023 four-door greenhouse. Columns
// are length fraction, crown at the centreline, lower / upper edge of
// the daylight opening, half-width at the front or rear glass edge.
// The roof and side crown are continuous at both window headers.
const slices=[
  [-.239,.611,.596,.599,.854],[-.223,.656,.614,.619,.829],
  [-.214,.684,.632,.635,.816],[-.204,.704,.637,.64,.804],
  [-.19,.719,.639,.656,.789],[-.151,.781,.643,.719,.758],
  [-.105,.851,.648,.801,.720],[-.065,.908,.653,.864,.691],
  [-.031,.948,.658,.907,.668],[.012,.982,.663,.941,.651],
  [.047,.997,.668,.952,.649],[.078,1,.672,.954,.645],
  [.114,.996,.678,.949,.646],[.16,.981,.686,.932,.652],
  [.197,.96,.693,.907,.664],[.236,.929,.7,.876,.682],
  [.275,.892,.711,.837,.697],[.301,.864,.724,.808,.709],
  [.32,.843,.739,.785,.718],[.333,.828,.755,.768,.724],
  [.336,.825,.758,.76,.726],[.347,.811,.743,.752,.731],
  [.383,.763,.703,.716,.762],[.408,.724,.676,.681,.805],
  [.428,.684,.656,.660,.838]
]
// Shape-preserving Hermite interpolation avoids a flat roof bow or
// overshoot at the apex. Tangents use actual longitudinal intervals.
function sample(u){
  let i=0
  while(i<slices.length-2&&u>slices[i+1][0])i++
  const a=slices[i-1],b=slices[i],c=slices[i+1],d=slices[i+2]
  const span=c[0]-b[0],t=(u-b[0])/span,v=1-t
  return [1,2,3,4].map(j=>{
    const slope=(x,y)=>(y[j]-x[j])/(y[0]-x[0])
    const mid=(x,y)=>x*y>0?2*x*y/(x+y):0
    const base=slope(b,c)
    const left=a?mid(slope(a,b),base):base,right=d?mid(base,slope(c,d)):base
    return b[j]*v*v*(1+2*t)+c[j]*t*t*(1+2*v)+span*t*v*(left*v-right*t)
  })
}
const smooth=(x,a,b)=>{
  const f=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return f*f*(3-2*f)
}
const lateral=[0,.018,.055,.084,.119,.137,.155,.191,.243,.318,.4,.482,.566,.65,.732,.817,.906,1]
// Millimetre-scale relief of the stamped front bow and its opaque return.
// It follows the roof skin and ends before the first optical roof opening.
const headerRoll=new Map([
  [-.0095,.0005],[-.003,.0028],[.00125,.0046],[.012,.0076],[.014,.00785],
  [.018,.0081],[.02075,.00834],[.029,.00452],[.0295,.00428],[.033,.00245]
])

// Fair the stock side elevation against the two wheel centres in the
// 2023 DM-i photographs. Moving stations along the existing bow (rather
// than adding height) keeps its single smooth apex, the cowl and boot.
function crownAt(u,y){
  const t=(u+.223)/.235,b=(u+.239)/.016
  return t<0?.611+b*(.061-.016*b):t<=1?.656+t*(.424-t*(.014+.084*t)):y
}
function edge(u){
  const [y,stockLow,windowTop,width]=sample(u)
  const front=.025*smooth(u,-.212,-.121)*(1-smooth(u,-.052,.071))
  const rear=.026*smooth(u,.085,.254)*(1-smooth(u,.313,.426))
  const fitted=u+front-rear
  const lift=fitted===u?0:crownAt(fitted,sample(fitted)[0])-crownAt(u,y)
  const crown=crownAt(u,y)+lift
  // Raise the opening along with the crest, but leave a continuous
  // body-colour cant rail above the glass and its bright moulding.
  // Both the scuttle wiper rest and the fixed quarterlight tip stay put.
  const rail=smooth(u,-.080,.022)*(1-smooth(u,.184,.298))
  const high=windowTop+lift*(1-smooth(u,.286,.333))-.008*rail
  const outer=crown-.009-.023*smooth(u,-.215,.006)+.014*smooth(u,.249,.40)+.005*rail
  // Three matched side photographs put the lower black-to-paint edge
  // above the old opening. Form the local belt from the door sheet to
  // the bead, not by lifting the whole car or drawing over the glass.
  const loRise=smooth(u,-.200,-.105)*(.0268+.0043*smooth(u,-.065,.082)+.0087*smooth(u,.192,.277))
  // Blend into the existing fixed quarter-light point without turning
  // the belt down or letting a raised sill cross the upper bead.
  const room=Math.max(0,.758-stockLow)*.88
  const blend=Math.max(0,.004-Math.abs(loRise-room))
  const low=stockLow+(u>=-.204&&u<.336?Math.max(0,Math.min(loRise,room)-blend*blend/.016):0)
  const bow=-.024+.033*smooth(u,-.217,.09)+.006*smooth(u,.205,.347)
  return {crown,low,high,width,outer,bow}
}
// Shared with the active wiper contact patch; not a flat proxy windscreen.
export {edge as dmiGlassSection}
// The front windscreen ends before the roof starts to flatten. The ceramic
// border and the metal joint follow the same curved skin as the pane. Both
// are existing section rings: the roof contour and wiper contact stay put.
export const dmiWindshieldTop={clear:-.085,bond:-.065}
// Normalized in the body mesh. Unlike the paint coat (0,V), lens
// atlas or mirror repeater (1,0), this pair only marks BLACK under
// the windscreen lamination; it never marks a lamp or clear glass.
export const dmiFritU=32768,dmiFritV=65535
function dmiCoatedFrit(point){
  const p=point.slice()
  p.u=dmiFritU
  p.v=dmiFritV
  return p
}
export function dmiWindshieldRim({id,h,w}){
  if(id!=='sealdmi')return null
  const {crown,outer,width}=edge(dmiWindshieldTop.clear)
  return [crown*h,(crown-outer)*h,2/(w*width)]
}
export const dmiRimY=([crest,sag,invHalfWidth],x)=>
  crest-sag*Math.min(1,Math.abs(x)*invHalfWidth)**2
// Last strip of metal ahead of the exposed ceramic band, measured
// at the same lateral station in the driver model and outside skin.
export const dmiCowlStart=-.228
const cowl=edge(dmiCowlStart)
export function dmiHem(t){
  const a=Math.min(1,Math.abs(t)/cowl.width)**2
  return -dmiCowlStart-cowl.bow*(1-a)*(1+.467*a)
}
export const dmiRailSamples=[.61,.66,.70,.74,.78,.82,.86,.9,.946].map(y=>{
  let a=-.239,b=.014
  for(let j=0;j<24;j++){
    const u=(a+b)*.5
    if(edge(u).outer<y)a=u
    else b=u
  }
  const {width}=edge(b),post=b
  // The centreline rises above the shoulder on each section. Invert
  // the height again to find the centre of a horizontal glass slice.
  a=-.239
  for(let j=0;j<24;j++){
    const u=(a+b)*.5
    if(edge(u).crown<y)a=u
    else b=u
  }
  return [y,width*.5,post,b+edge(b).bow]
})

// The top of the rear-door shut on the sheet metal is not the foot of
// the glass divider: the shut slopes rearward across the painted belt.
const quarterHead=.206,quarterFoot=.242,quarterShut=dmiShuts[2][0][0]
export function dmiGlass({strip,quad,trimQuad=quad,shoulder,s,w,h,l,deckY,separateFrontWipers=false}){
  const glass=2,ax=w*.5
  const sections=[-.239,dmiCowlStart,-.224,-.221,-.218,-.213,-.208,-.204,-.195,-.188,-.025,-.019,-.013,-.003,
    .014,.018,.029,.033,.119,.123,.127,.135,.198,.204,.208,.218,.224,.233,
    .31,.33,.334,.336,.38,.385,.393,.397,.408,.428]
  for(const [i,[u]] of slices.entries()){
    if(i)for(let j=1;j<=3;j++)sections.push(u+(slices[i-1][0]-u)*j/4)
    sections.push(u)
  }
  const stations=[...new Set(sections.map(u=>+u.toFixed(6)))].sort((a,b)=>a-b)
  function cross(u){
    const {crown,low,high,width,outer,bow}=edge(u)
    const z=u*l,[x,y]=shoulder(z)
    const xi=v=>x-.279*(v-y)-.168*(v-y)**2
    const v0=Math.max(y+.003,low*h),v1=Math.max(v0+.002,high*h)
    const aperture=Math.min(1,(v1-v0)/.091)
    const pane=(f,d=0)=>{
      const v=v0+(v1-v0)*f
      const dx=.0047*aperture*4*f*(1-f)
      return [s*(xi(v)+dx+d),v,z]
    }
    const sill=[ [s*x,y,z], [s*(xi(.55*y+.45*v0)+.003),.55*y+.45*v0,z],pane(0)]
    const window=[pane(0),pane(.11),pane(.31),pane(.6),pane(.81),pane(1)]
    const edgeAt=t=>{
      const xu=1-t,k=(1-xu*xu)*(1+.467*xu*xu)
      return [s*ax*width*xu,(outer+(crown-outer)*(1-xu*xu))*h,(u+bow*k)*l]
    }
    // Carry the shallow roll into the dark mounting return, rather
    // than hiding that return behind a ridge on the painted metal.
    const header=headerRoll.get(u)||0
    const shoulderRoll=.0008*smooth(u,-.011,.014)*(1-smooth(u,.014,.0203))
    const headerCoat=smooth(u,-.013,-.010)*(1-smooth(u,.012,.014))
    const roof=lateral.map(t=>{
      const p=edgeAt(t)
      if(header){
        const shoulder=smooth(t,.26,.48)*(1-smooth(t,.55,.68))
        p[1]+=header*smooth(t,.075,.30)+shoulderRoll*shoulder
      }
      // For PAINT, U stays zero and V carries the coat weight. U is
      // reserved for the lens atlas and the METAL mirror tag (1, 0).
      if(headerCoat)p.v=Math.round(65535*headerCoat*smooth(t,.045,.49))
      return p
    })
    const rail=[pane(1),...[.175,.358,.591,.813].map(t=>{
      const v=v1+(outer*h-v1)*t
      return [s*(xi(v1)+(ax*width-xi(v1))*t**1.84),v,z]
    }),roof[0]]
    // The fixed bead and polished reveal are formed around the aperture,
    // without a recessed open seam where the rear quarter tapers to a point.
    const lower=[[0,-.011,.0007],[0,-.004,.003],[0,.003,.0035],[0,.010,.002]]
    const upper=[[1,-.014,.002],[1,-.002,.004],[1,.004,.0035],[1,.006,.001]]
    const bead=path=>path.map(([f,d,b])=>{
      const [x,y]=pane(f,b*aperture)
      return [x-s*d*.26*aperture,y+d*aperture,z]
    })
    return {sill,window,roof,rail,lower:bead(lower),upper:bead(upper),pane,edgeAt}
  }
  let last
  for(const u of stations){
    const row=cross(u)
    if(last){
      const span=(a,b)=>u>a&&u<=b
      const win=span(-.204,.336)
      strip(PAINT,last.sill,row.sill)
      strip(win?span(.333,.336)||span(-.204,-.195)?BLACK:glass:PAINT,last.window,row.window)
      strip(PAINT,last.rail,row.rail)
      if(win)for(const which of ['lower','upper']){
        for(let k=1;k<=3;k++)trimQuad(k===2?METAL:BLACK,
          last[which][k-1],row[which][k-1],row[which][k],last[which][k])
      }
      const sky=span(.014,.208),light=span(.218,.397),screen=span(dmiCowlStart,dmiWindshieldTop.bond)
      const topFrit=screen&&span(dmiWindshieldTop.clear,dmiWindshieldTop.bond)
      for(let j=1;j<lateral.length;j++){
        let k=PAINT
        if(screen||light){
          k=light&&j===1?PAINT:j===(light?2:1)||span(dmiCowlStart,-.224)||span(.393,.397)?RUBBER:
            j===(light?3:2)||span(-.224,-.221)||topFrit||span(.218,.224)||span(.385,.393)?BLACK:glass
        }else if(sky&&j>4){
          k=j===5||span(.014,.018)||span(.119,.127)||span(.204,.208)?RUBBER:BLACK
        }
        const points=[last.roof[j-1],row.roof[j-1],row.roof[j],last.roof[j]]
        quad(k,...(topFrit&&j>2?points.map(dmiCoatedFrit):points))
      }
    }
    last=row
  }
  // Carry the C-pillar heel and the backlight apron into the boot.
  // A cut-off glass section otherwise exposes its open cross-section
  // when seen from a low rear three-quarter angle.
  const lip=[...last.sill,...last.window.slice(1),...last.rail.slice(1),...last.roof.slice(1)]
  const blend=lip.map(([x,y,z])=>{
    const t=.449*l
    const dx=.954*x
    return [dx,deckY(Math.abs(dx),t)-.006,t]
  })
  strip(PAINT,lip,blend)
  // Low-profile wipers rest on the curved lower glass and stay below
  // the sight line. Both arms and blades share the windshield bow.
  if(!separateFrontWipers)dmiWiperStrips(s,strip,(u,t,d)=>{
    const p=cross(u).edgeAt(t)
    p[1]+=d
    p[2]-=d*.7
    return p
  })
  // Raked B-pillar and the fixed quarter-light divider. Evaluate the
  // window again at every corner of the posts to follow its compound bow.
  // In both same-trim side views the joint over the fixed quarter pane
  // reads as a fine dark line, not a second opaque structural pillar.
  // Keep the full pane underneath; only give its outer joint a shallow lip.
  for(const [u,v,half,cheek,face,setback=0] of [[.021,.044,.063,.005,.007],
    [quarterFoot,quarterHead,.005,.0016,.0028,.009]]){
    const post=half<.01?trimQuad:quad
    let prior
    for(let j=0;j<=13;j++){
      const f=j/13
      // Set the upper end of the fine seam farther back. Ease in the
      // change from the existing foot and its tangent at the belt.
      const z=l*(u+(v-u)*f-setback*f*(1-f)**2)
      const row=[[-half-.002,0],[-half,cheek],[-.003,face],[.003,face],
        [half,cheek],[half+.002,0]].map(([offset,dx])=>cross((z+offset)/l).pane(f,dx))
      if(prior)for(let k=1;k<row.length;k++)
        post(k===3?RUBBER:BLACK,prior[k-1],prior[k],row[k],row[k-1],false)
      prior=row
    }
  }
  // Follow the little painted face between the glass and the existing
  // door shut. The trim along the belt still sits above this narrow
  // return; the fixed rear pane and the lower door stay where they are.
  let belt
  for(const f of [0,.16,.33,.55,.75,1]){
    const u=quarterFoot+(quarterShut-quarterFoot)*f
    const line=[-.00255,.00255].map(delta=>{
      const a=cross(u+delta/l).sill
      const p=f<=.55?mix(a[2],a[1],f/.55):mix(a[1],a[0],(f-.55)/.45)
      p[0]+=s*.0028
      return p
    })
    if(belt)strip(RUBBER,belt,line)
    belt=line
  }
}

// The door pressing climbs from the front sill into the rear arch. Carry
// both sharp bends in each longitudinal section; the narrow rollover and
// concave surface catch different areas of the environment as the car turns.
export function dmiFlank({x,y,z,base,sill,shellY,front,back,arch,l=4.98,h=1.495}){
  const f=Math.min(1,Math.max(0,(z-front-arch)/(back-front-2*arch)))
  // The feature is stamped along both doors. It stays legible up to the
  // rear door shut and meets the leading lip of the wheel opening.
  const start=smooth(f,.006,.23),door=smooth(f,.57,.86)*(1-smooth(z,back-arch*.85,back-arch*.25))
  // At each height the pressing meets a different part of the curved
  // rear door shut. One fade for the whole cross-section produced a
  // bright triangular cap before the seam under a moving studio lamp.
  const opening=[[.152,.161],[.213,.171],[.277,.182],[.359,.196],[.433,.211],[.526,.233],[.596,.251],[.656,.259]]
  const amount=at=>{
    if(z<front+arch)return start
    if(z>=back)return 0
    const v=at/h
    let i=1
    while(i<opening.length-1&&v>opening[i][0])i++
    const [a,b]=opening[i-1],[e,g]=opening[i]
    const end=l*(b+(g-b)*Math.min(1,Math.max(0,(v-a)/(e-a))))
    return start*smooth(end-z,-.010,.143)
  }
  const height=shellY-sill
  // In the quarter panels all the press-section samples converge on
  // the round wheel opening. Use the signed distance to the actual arch
  // to flare the metal, independent of the available vertical span.
  const axle=Math.min(Math.abs(z-front),Math.abs(z-back))
  const archBlend=1-smooth(axle,arch,arch+.315)
  const roll=(w,h)=>{
    const d=Math.max(0,Math.hypot(axle,Math.max(0,h-(arch-.048)))-arch)
    const fade=Math.exp(-27*d)
    const width=.9876+.0105*fade+.0114*smooth(h,y-.39,y-.126)
    const influence=archBlend*(1-smooth(h,y-.135,y-.081))*(1-door*smooth(d,.027,.138))
    return x*(w+(width-w)*influence)
  }
  const row=(w,v)=>[roll(w,sill+v),sill+v,z]
  const bottom=base+.027+.022*smooth(f,.5,.95)
  // Define the return by its draft angle. Its depth falls in proportion
  // to its height at either end; no pinched bulge at a narrow tip.
  // The crease rises into the rear arch. Attenuate the depth without
  // pulling the end of the entire stamping down to the rocker.
  // The leading edge of the rear opening rises 30 mm between two
  // sections only 1 mm apart. Trim the straight metal under the crease
  // first, keeping the stamped surface above it at its original height.
  const cut=door*(sill-(base+.12))
  const full=height+cut
  const rise=Math.min(.356*full,.004+.064*f+.063*f**2.87+.0045*door)
  const width=Math.min((.399+.006*door)*full,.031*full+.103*smooth(f,.018,.293)+.033*f+.003*door)
  const lift=cut>0?Math.max(.024*height,rise-cut):rise
  const span=cut>0?Math.max(.024*height,rise+width-cut-lift):width
  const v=lift+span,upper=height-v
  const depth=(.139+.019*f+.010*door)*width/x
  const press=(t,p)=>row(.996-(p-.19*p*(1-p))*depth*amount(sill+lift+span*t),lift+span*t)
  // Gradually blend into the flank above the pressed crease. The main
  // straight part of the door must carry an uninterrupted reflection.
  const above=(t,w,p)=>{
    const taper=.078+.922*(1-t)**1.37
    const sheet=.996+.0034*t-.0016*Math.sin(Math.PI*t)
    const q=amount(sill+v+upper*t),mix=.80*q
    return row(w+(sheet-w)*mix-(p+(taper-p)*mix)*depth*q,v+upper*t)
  }
  const section=[[x*.931,base,z],[x*.967,bottom,z],[x*.982,sill-.016,z],row(.996,0),
    row(.996,.49*lift+.004*span),row(.996,.89*lift+.012*span),
    press(.027,.016),press(.079,.07),press(.24,.23),press(.54,.539),
    press(.841,.844),press(.973,.976),press(.997,1),
    above(.009,.996,.98),above(.034,.996,.908),
    above(.104,.995,.714),above(.244,.995,.509),
    above(.416,.994,.338),above(.551,.995,.238),
    above(.692,.996,.201),above(.806,.997,.173),above(.87,.998,.158),
    above(.925,.999,.118),above(.981,.999,.097),
    [roll(1-.078*depth*amount(shellY),shellY),shellY,z],
    [roll(.999-.001*amount(shellY),shellY+(y-.112-shellY)*.52),shellY+(y-.112-shellY)*.52,z],
    [roll(.995,y-.112),y-.112,z],[roll(.992,y-.083),y-.083,z],
    [x*.989,y-.056,z],[x*.977,y-.034,z],[x*.966,y-.024,z],[x*.96,y-.020,z],
    [x*.954,y-.013,z],[x*.935,y-.005,z]]
  if(z<-.424*l)for(const p of section)p[0]-=dmiCurtainReturn(z/l,p[1]/h)
  return section
}

// Interpolate back onto the actual triangular door surface. A parallel
// curve offset by a constant X made the seams vanish around the concavity.
export function dmiSide(bodyRows,s,ax){
  return (z,y,d=.0017)=>{
    let lo=0,hi=bodyRows.length-1
    while(lo<hi-1){
      const mid=(lo+hi)>>1
      if(z<bodyRows[mid][0][2])hi=mid
      else lo=mid
    }
    const a=bodyRows[lo],b=bodyRows[hi]
    const t=(z-a[0][2])/(b[0][2]-a[0][2])
    const yAt=j=>a[j][1]+(b[j][1]-a[j][1])*t
    let j=1
    while(j<a.length-3&&yAt(j)<y)j++
    // The diagonal runs from a[j-1] to b[j].
    const p=mix(a[j-1],b[j],t)
    const k=p[1]>=y?j-1:j,q=mix(a[k],b[k],t)
    const u=Math.max(0,Math.min(1,(y-p[1])/((q[1]-p[1])||1)))
    return [s*Math.min(ax,Math.abs(p[0]+u*(q[0]-p[0]))+d),y,z]
  }
}

export function dmiDetails({s,profile,strip,joint=strip,front,back,arch,ax,l,h,bodyRows}){
  const signPow=(v,p)=>Math.sign(v)*Math.abs(v)**p
  const at=dmiSide(bodyRows,s,ax)
  // The outboard transducer faces sideways. Trace its circle in YZ on
  // the actual wing, avoiding a stretched projection off the silhouette.
  const transducer=(r,d)=>Array.from({length:25},(_,j)=>{
    const angle=j*Math.PI/12
    return at(-.429*l+r*Math.cos(angle),.268*h+r*Math.sin(angle),d)
  })
  strip(RUBBER,transducer(.012,.0015),transducer(.0095,.002))
  strip(PAINT,transducer(.0095,.002),transducer(.008,.003))
  // Follow the leading arc of the wheel opening and the folded metal
  // below the shoulder. Tag the rubber, preserving all physical vertices.
  for(const path of dmiShuts){
    const p=path.map(([z,y])=>[z*l,y*h])
    const uv=[p[0]]
    for(let j=1;j<p.length;j++){
      const from=p[j-1],to=p[j],n=Math.max(1,Math.ceil(Math.abs(to[1]-from[1])/.005))
      for(let i=1;i<=n;i++)uv.push(mix(from,to,i/n))
    }
    const trace=sign=>uv.map(([z,y],i)=>{
      const [u,v]=uv[Math.max(0,i-1)],[a,b]=uv[Math.min(uv.length-1,i+1)]
      const ang=Math.atan2(b-v,a-u)
      const edge=at(z-sign*Math.sin(ang)*dmiShutHalf,y+sign*Math.cos(ang)*dmiShutHalf,.0028)
      edge.u=edge.v=65535
      return edge
    })
    strip(RUBBER,trace(-1),trace(1))
  }
  dmiFenderBlade({front,profile,at,strip})
  // Rounded charge lid with almost-flat upper and lower edges.
  const ring=r=>Array.from({length:57},(_,j)=>{
    const a=j*Math.PI/28,z=back+.219+1.31*r*signPow(Math.sin(a),.76)
    return at(z,profile(z)[1]-.127+r*signPow(Math.cos(a),.828),.0022)
  })
  joint(RUBBER,ring(.084),ring(.088))
  // Body-colour flush pulls sit above a slim, asymmetric shadow gap.
  // The long lower edge curls up at the trailing end rather than closing
  // in a symmetrical black oval. Stations stay within the original span.
  const pulls=[
    [-1,-.003,.001],[-.985,-.008,.007],[-.952,-.011,.010],[-.88,-.013,.011],
    [-.68,-.013,.011],[-.44,-.013,.011],[-.22,-.013,.011],[0,-.013,.011],
    [.22,-.013,.011],[.44,-.013,.011],[.65,-.013,.011],[.77,-.012,.011],
    [.85,-.01,.011],[.92,-.007,.015],[.964,-.001,.018],[.987,.006,.020],[1,.017,.020]
  ]
  for(const [u,drop] of [[-.009,.049],[.201,.070]]){
    let prior
    for(const [t,lo,hi] of pulls){
      const z=u*l+t*.115,y=profile(z)[1]-drop
      const face=.56+.398*smooth(t,.73,.997)+.35*smooth(-t,.89,1)
      const p=(v,d)=>at(z,y+lo+(hi-lo)*v,d)
      const row=[p(0,.0022),p(.12,.0028),p(face,.0042),p(.98,.0042),p(1,.0022)]
      if(prior)for(let i=1;i<row.length;i++)
        strip(i===3?PAINT:i===4?DARK:BLACK,prior.slice(i-1,i+1),row.slice(i-1,i+1))
      prior=row
    }
  }
  dmiRocker({front,back,arch,at,strip,joint})
}


// Crease and shallow central valley between the two hood ridges. Each
// section ends at the same shoulder as the front wing and grille panel.
export function dmiDeck(row,l){
  const [wing,fold,axis]=row.slice(-3)
  const u=-axis[2]/l
  const strength=smooth(u,.216,.268)*(1-smooth(u,.435,.50))
  const outer=(t,d)=>{const p=mix(wing,fold,t);p[1]+=d*strength;return p}
  const inner=(t,d)=>{const p=mix(fold,axis,t);p[1]+=d*strength;return p}
  return [wing,outer(.2,.005),outer(.56,.007),outer(.884,.004),outer(.957,.003),
    fold,inner(.018,-.0016),inner(.055,-.0018),inner(.092,-.0015),
    inner(.19,-.001),inner(.25,.002),inner(.307,.006),inner(.354,.012),
    inner(.388,.014),inner(.414,.0145),inner(.443,.011),inner(.468,.0065),
    inner(.495,.0021),inner(.553,-.0008),inner(.657,-.002),inner(.814,-.0013),axis]
}

export function dmiContour(pos,i,part,ax,h,l){
  const z=pos.getZ(i),x=pos.getX(i),u=Math.abs(z)/l,a=Math.abs(x)/ax,y=pos.getY(i)/h
  const side=Math.sign(z),rear=side>0
  if(part===8)return // The plate faces sit on separate, flat brackets.
  const weight=smooth(u,.348,.491)
  // Transfer the photographed plate, shut and light-bar heights onto the
  // curved surfaces. Fade the lift around the rear quarter, ahead of the
  // C-pillar. All subassemblies on an end share the same continuous warp.
  const lift=rear?smooth(u,.325,.463)*(.087-.024*smooth(y,.37,.595)-.014*smooth(y,.59,.674)):
    .022*smooth(u,.324,.455)*smooth(y,.145,.27)
  if(!weight&&!lift)return
  const out=smooth(a,.22,.53),low=1-smooth(y,.144,.421)
  const rise=(rear?.017:.033)*weight*(1-smooth(y,.115,.259))*(.52+.48*out)
  const curve=(rear?.038:.024)*low*smooth(a,.72,.96)
  const tuck=(rear?.061:.023)*(1-smooth(y,.112,.26))
  const plan=(rear?.041:.052)*smooth(a,.65,1)*(.67+.33*low)
  const chine=rear?.016*smooth(y,.281,.331)*(1-smooth(y,.34,.428)):
    .014*smooth(y,.294,.373)*(1-smooth(y,.381,.442))
  const roll=rear?.014*smooth(y,.598,.634):.018*(1-smooth(y,.189,.238))
  const pinch=rear?.073*smooth(u,.328,.407)*smooth(y,.374,.627):
    .043*smooth(u,.309,.422)*smooth(y,.35,.553)
  const tip=smooth(u,.327,.479)*smooth(a,.64,.971)
  pos.setX(i,x*(1-weight*curve-pinch*smooth(a,.71,.964)-tip*.022*(1-smooth(y,.15,.313))))
  // The glass meets the raised boot at about 1.125 m. Let the
  // bumper lift fade out over the lower edge of the backlight.
  const glass=rear?.028*smooth(u,.303,.397)*(1-smooth(u,.41,.459))*smooth(y,.643,.732):0
  // The lower quarter runs nearly straight back from the wheel, then
  // turns up at the bumper rather than dropping to a black wedge.
  // Leave the wheel-opening lip, rear diffuser and light heights alone.
  const apron=rear?.063*smooth(u,.349,.363)*(1-smooth(u,.38,.444))*
    (1-smooth(y,.122,.174))*smooth(a,.65,.88):0
  pos.setY(i,(y+lift-glass)*h+rise+apron)
  const tier=rear?.024*(1-smooth(y,.329,.437))*smooth(y,.243,.305)+.154*Math.max(0,Math.min(.117,y-.425)):
    smooth(a,.318,.684)*(.399*(Math.min(.264,Math.max(.137,y))-.233)*(1-smooth(y,.259,.325)))
    const intake=rear?0:.039*(1-smooth(a,.38,.721))*smooth(y,.183,.253)*(1-smooth(y,.359,.404))
  pos.setZ(i,z-side*weight*(tuck+plan+chine*out+tier+intake-roll*(rear?.94:.67)))
}

// Reuse the packed UV lane on these untextured parts. Their rest positions
// remain the reference for the two low-kerb contact sections.
export const dmiArmTag=239
export const dmiPivot={x:.181,y:.218,outer:.747}
export function dmiFloor({front,back,strip,quad,box}){
  let last
  for(const [z,w,y] of [[-2.405,.636,.173],[-2.32,.775,.154],[-2.194,.802,.143],
    [-1.956,.748,.136],[-1.897,.508,.132],[-1.25,.487,.13],
    [-1.065,.78,.131],[.908,.771,.173],[1.095,.626,.241],[1.638,.615,.248],
    [1.81,.76,.240],[2.045,.763,.271],[2.196,.729,.297],[2.351,.66,.321],[2.409,.575,.340]]){
    const half=s=>[[s*(w-.026),Math.max(.364,y+.076),z],[s*w,y+.061,z],[s*(w-.019),y+.039,z],
      [s*(w-.072),y+.011,z],[s*(w-.086),y+.003,z],[s*w*.51,y,z]]
    const row=[...half(-1),[0,y-.002,z],...half(1).reverse()]
    if(last)strip(DARK,last,row)
    if(!last||z===2.409){
      for(let j=0;j<5;j++){
        const m=row.length-1-j
        quad(DARK,row[j],row[j+1],row[m-1],row[m])
      }
    }
    last=row
  }
  const swing=p=>Object.assign(p,{v:dmiArmTag})
  function strut(a,b,r,k,moving=true){
    let previous
    for(const [x,y,z] of [a,b]){
      const row=Array.from({length:13},(_,i)=>[x,y+r*Math.cos(i*Math.PI/6),z+r*Math.sin(i*Math.PI/6)])
      if(moving)row.forEach(swing)
      if(previous)strip(k,previous,row)
      previous=row
    }
  }
  for(const s of [-1,1]){
    for(const z of [back,front]){
      // Rounded trailing link, stamped return, shock tube and bushings.
      const rear=z===back
      const anchor=rear?.139:.059
      const outerY=rear?.168:.217,outerZ=rear?.108:.049
      for(const [dy,dz,r,k] of [[0,0,.029,RUBBER],[.036,-.054,.023,DARK],[.017,.018,.009,DARK]]){
        strut([s*.171,.217+dy,z+anchor+dz],[s*dmiPivot.outer,outerY+dy,z+outerZ+dz],r,k)
      }
      strut([s*.222,.226,z-.077],[s*dmiPivot.outer,rear?.195:.229,z-.024],.032,DARK)
      strut([s*.17,.219,z+anchor-.004],[s*.199,.218,z+anchor-.004],.04,DARK,false)
      if(rear)strut([s*.668,.18,z+.116],[s*.707,.173,z+.113],.037,DARK)
      else strut([s*.668,.216,z+.054],[s*.707,.217,z+.053],.037,DARK)
      const hub=(x,y,height,r,offset=0)=>Array.from({length:21},(_,i)=>{
        const t=i*Math.PI/10
        const p=[s*(x+r*Math.cos(t)),y+r*Math.sin(t),z+(rear?.131:.063)+height+offset]
        return x>.5?swing(p):p
      })
      for(const [x,y] of [[dmiPivot.x,dmiPivot.y],[.689,rear?.178:.216]]){
        let last
        for(const [r,d,c] of [[.028,0],[.027,.034,DARK],[.021,.036,RUBBER],[.016,.035,BLACK],
          [.013,.037,DARK],[.01,.04,GRILLE],[.0001,.04,DARK]]){
          const row=hub(x,y,d,r)
          if(last)strip(c,last,row)
          last=row
        }
      }
      if(rear)box(DARK,s*.569,.262,z-.029,.137,.092,.336)
    }
  }
  strut([-.37,.221,back],[.37,.221,back],.029,DARK,false)
  box(DARK,0,.249,back+.011,.42,.083,.182)
}

// Shallow stamped tailgate lettering. The strokes are measured on a
// twelve-unit grid. Both rows remain attached to the crowned rear skin.
function rearScripts(point,strip,ax,h){
  const glyphs={
    比:[[[1,0],[1,11],[5,9]],[[1,4],[5,4]],[[7,0],[7,10],[8,11],[11,11],[12,8]],[[7,6],[11,3]]],
    亚:[[[0,1],[12,1]],[[0,11],[12,11]],[[4,1],[4,11]],[[8,1],[8,11]],[[1,4],[2.5,8]],[[11,4],[9.5,8]]],
    迪:[[[0,0],[2,2]],[[0,5],[2,5],[2,9],[4,11],[12,11]],[[0,11],[2,9]],[[4,3],[11,3],[11,9],[4,9],[4,3]],[[7.5,0],[7.5,9]],[[4,6],[11,6]]],
    海:[[[0,0],[2,2]],[[0,4],[2,5]],[[0,11],[2,8]],[[5,0],[3,3]],[[4,1],[12,1]],[[3,6],[12,6]],[[3,9],[12,9]],[[4,9],[5,3],[11,3],[10,11],[8,11]],[[7,4],[8,5]],[[7,7],[8,8]]],
    豹:[[[0,2],[5,0]],[[1,3],[4,5],[5,9],[4,11],[2,11]],[[0,6],[5,2]],[[0,9],[4,6]],[[8,0],[6,4]],[[7,2],[11,2],[11,9],[10,11],[8,11]],[[7,5],[9,7]]],
    D:[[[1,0],[7,0],[10,2],[10,9],[7,11],[1,11],[1,0]]],
    M:[[[0,11],[0,0],[6,8],[11,0],[11,11]]],
    '-':[[[2,6],[9,6]]],i:[[[5,3],[5,11]],[[5,0],[5,1]]]
  }
  for(const [word,cx,level,scale,space] of [['比亚迪',-.532,.443,.00249,.044],['海豹',.553,.443,.00256,.043],['DM-i',-.547,.42,.00132,.0192]]){
    Array.from(word).forEach((glyph,j)=>{
      for(const path of glyphs[glyph]){
        const outline=(w,d)=>path.map(([x,y],i)=>{
          const [x0,y0]=path[Math.max(0,i-1)],[x1,y1]=path[Math.min(path.length-1,i+1)]
          const angle=Math.atan2(y1-y0,x1-x0)
          const u=cx*.944+space*(j-(word.length-1)/2)+(x-5.5)*scale-w*Math.sin(angle)
          const p=point(true,Math.abs(u)/ax,level+((5.5-y)*scale-w*Math.cos(angle))/h,d)
          p[0]=u
          return p
        })
        for(const [width,depth,kind] of [[1.22,.003,DARK],[.768,.006,METAL]])
          strip(kind,outline(-width*scale,depth),outline(width*scale,depth))
      }
    })
  }
}

// Pairs of shallow extruded chrome strokes. Keep the word mark legible
// around the centre of the curved nose and below the rear lamp guide.
export const dmiEmblem=[
    [[-89,14],[-44,14],[-39,13],[-36,10],[-36,6],[-38,2],[-42,0],[-89,0]],
    [[-44,0],[-39,-1],[-36,-5],[-36,-10],[-40,-14],[-89,-14]],
    [[-26,14],[-26,4],[-23,0],[-18,-2],[18,-2],[23,0],[26,4],[26,14]],
    [[0,-2],[0,-15]],[[36,14],[78,14],[84,12],[88,8],[89,3],[89,-4],[86,-10],[81,-14],[36,-14]]
  ]
function badges(point,strip,ax,h){
  for(const rear of [false,true])for(const path of dmiEmblem){
    const size=rear?.00132:.00122,level=rear?.526:.49
    const rail=(offset,d)=>path.map(([x,y],i)=>{
      const [a,b]=path[Math.max(0,i-1)],[c,e]=path[Math.min(path.length-1,i+1)]
      const angle=Math.atan2(e-b,c-a)
      const dx=(x-Math.sin(angle)*offset)*size
      const p=point(rear,Math.abs(dx)/ax,level+(y+Math.cos(angle)*offset)*size/h,d)
      p[0]=rear?dx:-dx
      return p
    })
    for(const [w,d,k] of [[4,.005,DARK],[2.9,.007,METAL]]){
      strip(k,rail(-w,d),rail(w,d))
    }
  }
}

// Project the extruded light covers onto the exact body triangulation.
// Look up only the end of the body on this side. The narrow top facets
// of each wing are as important here as the almost-vertical bumper.
export function endSkin(vertices,surfaces,start,s,ax,h,l){
  const cells=Array.from({length:2*80},()=>[])
  const bin=(x,back)=>Math.min(79,Math.floor(Math.abs(x)*80))+(back?80:0)
  for(let i=start;i<surfaces.length;i+=3){
    if(surfaces[i]!==PAINT||Math.abs(vertices[i*3+2])<.31*l)continue
    const get=j=>[s*vertices[j*3]/ax,vertices[j*3+1]/h,Math.abs(vertices[j*3+2])]
    const [x,y,z]=get(i),[a,b,c]=get(i+1),[u,v,w]=get(i+2)
    const dx=a-x,dy=b-y,ex=u-x,ey=v-y
    const det=dx*ey-ex*dy
    if(Math.abs(det)<1e-10)continue
    const tri=[x,y,z,ey/det,-ex/det,-dy/det,dx/det,c-z,w-z]
    const back=vertices[i*3+2]>0
    for(let j=bin(Math.min(x,a,u),back);j<=bin(Math.max(x,a,u),back);j++)cells[j].push(tri)
  }
  return (back,x,y)=>{
    let best=0
    for(const [a,b,z,xx,xy,yx,yy,dz,ez] of cells[bin(x,back)]){
      const u=xx*(x-a)+xy*(y-b),v=yx*(x-a)+yy*(y-b)
      if(u<-.00001||v<-.00001||u+v>1.00001)continue
      best=Math.max(best,z+u*dz+v*ez)
    }
    return best
  }
}

export function dmiEnds({s,ax,h,l,sideAt,line,panel,point,strip,joint=strip,lightGuide}){
  const F=false,R=true
  if(s===1){
    badges(point,strip,ax,h)
    rearScripts(point,strip,ax,h)
  }
  // Surface coordinates are pinned to the lens perimeter. Sampling the
  // whole image in local XY would stretch the outboard cells to a sliver.
  function refine(sections,curved=false){
    const grid=[sections[0]]
    for(let i=1;i<sections.length;i++){
      const prev=sections[i-1],next=sections[i]
      const count=curved&&prev[0]>.79?7:prev[0]>.62?4:2
      const a=sections[i-2]||prev,b=sections[i+1]||next
      for(let j=1;j<=count;j++){
        const t=j/count,v=1-t,p=mix(prev,next,t)
        if(curved)for(let k=0;k<p.length;k++){
          // Bound the slopes at a narrow corner and at a colour transition.
          const tang=(x,y)=>x*y>0?2*x*y/(x+y):0
          const d=next[k]-prev[k]
          const m=tang(prev[k]-a[k],d),n=tang(d,b[k]-next[k])
          p[k]+=t*v*((m-d)*v-(n-d)*t)
        }
        grid.push(p)
      }
    }
    return grid
  }
  function optic(rear,sections,layers){
    const grid=refine(sections,true)
    let prior
    for(const [f,d,material] of layers){
      const section=grid.map(([x,a,b,u,v,w,q,end])=>{
        const rearBand=q!==undefined
        const height=rearBand?(f<=.5?a+(q-a)*2*f:q+(b-q)*(2*f-1)):a+(b-a)*f
        const p=point(rear,x,height,d)
        const y=rearBand?(f<=.5?v+(w-v)*2*f:w+(end-w)*(2*f-1)):v+(w-v)*f
        p.u=Math.round(u/1536*65535)
        p.v=Math.round((1-y/1024)*65535)
        return p
      })
      // Preserve the clear lens and its emitter on the opaque shell.
      const draw=material===BLACK||material===DARK?joint:strip
      if(prior)draw(material,prior,section)
      prior=section
    }
  }
  const frontCover=[
    [-.057,-.004],[-.012,.006,DARK],[.062,.011,BLACK],[.11,.012,LAMP],[.225,.014,LAMP],
    [.46,.017,LAMP],[.686,.016,LAMP],[.922,.012,LAMP],[.982,.009,LAMP],[1.049,.008,BLACK],[1.088,-.004,DARK]
  ]
  const glass=[
    [.352,.462,.461,26,393,407],[.368,.47,.461,86,357,405],
    [.406,.488,.463,163,316,401],[.464,.504,.465,282,258,395],
    [.552,.52,.469,460,198,387],[.638,.531,.474,638,154,378],
    [.711,.54,.479,795,134,365],[.769,.547,.483,931,107,354],
    [.798,.55,.486,1014,97,347],[.836,.555,.49,1111,85,337],
    [.87,.559,.494,1200,74,325],[.9,.56,.499,1275,65,316],
    [.919,.561,.505,1344,61,307],[.935,.563,.516,1410,63,298],
    [.949,.564,.535,1474,74,211],[.96,.566,.563,1505,90,125]
  ]
  optic(F,glass,frontCover)
  // The hook follows the wing behind the main projector. The horizontal
  // return is a slim moulded guide in a separate black seal.
  const hook=[
    [.578,.427,.426,532,481,491],[.598,.432,.421,588,473,514],
    [.643,.435,.42,686,462,511],[.718,.442,.426,829,450,498],
    [.779,.448,.432,966,437,488],[.818,.452,.438,1080,426,477],
    [.859,.459,.444,1180,416,465],[.884,.466,.448,1246,405,459],
    [.901,.478,.454,1292,357,454],[.913,.51,.462,1337,304,445],
    [.925,.524,.477,1381,225,430],[.939,.541,.495,1436,147,371],
    [.949,.554,.525,1474,101,288],[.96,.568,.563,1504,94,151]
  ]
  optic(F,hook,frontCover)
  line(DARK,F,[[0,.461],[.25,.461],[.352,.461]],.003,.0045)
  // Five horizontal openings. A dark inner shelf sits behind each overhang.
  // The ends thin to a satin insert in the body-coloured return.
  for(let i=0;i<5;i++){
    const y=.372-.029*i,span=[.508,.534,.557,.578,.596][i]
    const outer=[.625,.662,.69,.713,.742][i]
    // Recessed core, top and bottom walls. An abbreviated secondary
    // stamping starts a little before the end of the open slot.
    const lip=refine([[0,y,.0119],[.224,y,.0119],[span*.69,y,.0119],[span*.868,y,.0112],
      [span*.981,y-.0007,.0078],[span+.029,y-.002,.0043],[span+.059,y-.002,.0009]],true)
    const fall=x=>1-smooth(x,.356,.671)
    const row=(f,d)=>lip.map(([x,y,r])=>point(F,x,y+f*r,.0025+d*fall(x)))
    joint(BLACK,row(1.14,.021),row(1,.027))
    strip(DARK,row(1,.027),row(.727,.004))
    strip(DARK,row(.727,.004),row(-.682,.004))
    strip(BLACK,row(-.682,.004),row(-1,.026))
    joint(DARK,row(-1,.026),row(-1.23,.021))
    const tip=refine([[span*.778,y-.0112,y-.0117],[span*.913,y-.0088,y-.0164],
      [span+.003,y-.0043,y-.0176],[span+.044,y+.0007,y-.0159],
      [outer-.031,y+.0033,y-.014],[outer-.012,y+.0035,y-.0116],
      [outer-.005,y+.0026,y-.0104],[outer,y-.004,y-.008]],true)
    const band=(t,d)=>tip.map(([x,a,b])=>point(F,x,a+t*(b-a),d+.021*fall(x)))
    strip(DARK,band(-.044,.002),band(.076,.008))
    joint(BLACK,band(.076,.008),band(.147,.009))
    strip(PAINT,band(.147,.009),band(.369,.011))
    strip(PAINT,band(.369,.011),band(.765,.012))
    joint(METAL,band(.765,.012),band(.832,.011))
    joint(BLACK,band(.832,.011),band(1,.004))
    // The satin edge runs along the leading crease. A second, darker
    // ledge immediately below distinguishes it from the radiator behind.
    const cross=refine([[0,y-.0125],[.179,y-.0125],[.24,y-.0126],[.279,y-.0128],[.319,y-.0128],
      [span*.734,y-.0126],[span*.884,y-.0121],[span+.024,y-.0096],[outer-.016,y-.0081]],true)
    const ledge=(v,d)=>cross.map(([x,y])=>point(F,x,y+v,
      .004+d*fall(x)+.029*(1-smooth(x,.23,.558))))
    joint(BLACK,ledge(.001,.021),ledge(-.0004,.025))
    joint(METAL,ledge(-.0004,.025),ledge(-.0024,.026))
    joint(GRILLE,ledge(-.0024,.026),ledge(-.0058,.025))
    joint(BLACK,ledge(-.0058,.025),ledge(-.0077,.011))
  }
  dmiAirCurtain({l,h,sideAt,point,strip})
  const spoiler=[[0,.23,.113],[.25,.229,.112],[.381,.225,.111],[.466,.208,.11],
    [.535,.183,.108],[.617,.148,.107],[.701,.117,.106],[.76,.115,.104],
    [.828,.118,.107],[.887,.122,.112],[.936,.13,.116],[.961,.133,.13]]
  panel(BLACK,F,spoiler,.012)
  panel(VENT,F,[[0,.197,.131],[.20,.195,.132],[.316,.192,.133],[.401,.183,.134],[.474,.16,.135],[.549,.138,.136]],.016)
  line(METAL,F,[[0,.134],[.316,.133],[.538,.132],[.652,.116],[.74,.112],[.86,.117],[.93,.123]],.0045,.024)
  line(DARK,F,[[0,.201],[.218,.199],[.39,.193],[.448,.182],[.491,.168],[.613,.126]],.014,.024)
  // The centre section is much thinner than the pure EV Seal. Small
  // staggered, diagonal reflectors grow into the swept outer covers.
  // Each station crosses the white light guide at f=.5. The inner light
  // bar and the deeper faceted wings have independent UV heights.
  const rearGlass=[
    [0,.621,.57,38,633,694,.591,730],[.24,.621,.57,41,632,695,.591,727],
    [.345,.621,.568,64,631,695,.591,755],[.462,.621,.554,272,630,696,.592,805],
    [.586,.622,.537,545,629,696,.593,849],[.708,.623,.52,791,627,696,.594,884],
    [.741,.624,.517,864,624,696,.594,894],[.805,.622,.513,1006,623,695,.593,918],
    [.845,.621,.512,1128,620,692,.593,936],[.887,.619,.514,1247,614,690,.592,946],
    [.91,.617,.524,1338,611,687,.59,942],[.926,.615,.536,1394,609,684,.59,910],
    [.942,.614,.555,1448,602,677,.592,863],[.956,.612,.574,1476,607,666,.594,818],
    [.965,.609,.589,1493,609,657,.598,755],[.972,.604,.602,1502,632,648,.603,681]
  ]
  optic(R,rearGlass,[[-.021,.001],[.008,.007,DARK],[.046,.013,BLACK],
    [.078,.017,LAMP],[.262,.02,LAMP],[.375,.022,LAMP],[.5,.023,LAMP],[.624,.022,LAMP],
    [.752,.021,LAMP],[.91,.018,LAMP],[.969,.013,LAMP],[.987,.006,BLACK],[1.016,-.002,DARK]])
  lightGuide(refine(rearGlass.map(([x,a,b,u,v,w,q])=>[x,q,x===.972?.19:1])),.0101)
  // Dark returns above the left rear fog/right reverse lamp assemblies.
  // Subdivide every curve before projecting it on the rolled corners.
  dmiRearCheek({l,h,ax,sideAt,point,strip})
  const apron=[[0,.278,.099],[.245,.277,.099],[.288,.273,.099],[.328,.271,.1],
    [.486,.27,.101],[.662,.267,.102],[.718,.265,.105],[.77,.262,.107],[.799,.255,.11],
    [.828,.243,.112],[.85,.228,.115],[.873,.204,.118],[.893,.181,.122],
    [.918,.155,.129],[.938,.145,.136],[.96,.143,.139]]
  panel(BLACK,R,refine(apron),.012)
  line(DARK,R,refine(apron.map(([x,y])=>[x,y])),.006,.015)
  panel(DARK,R,refine([[.291,.251,.129],[.317,.251,.13],[.652,.25,.134],[.74,.244,.138],
    [.781,.238,.14],[.803,.229,.142],[.841,.202,.144],[.877,.159,.146]]),.016)
  for(let j=0;j<3;j++){
    const v=.212-.017*j
    const bar=refine([[.304,v],[.319,v+.003],[.409,v+.002],[.644,v+.002],[.743,v],
      [.794,v-.002],[.813+.012*j,v-.005],[.826+.012*j,v-.009]])
    line(BLACK,R,bar,.009,.022)
    line(RUBBER,R,bar.map(([x,y])=>[x,y+.002]),.0026,.023)
  }
  const lens=refine([[.296,.234,.228],[.309,.244,.225],[.336,.245,.225],[.481,.244,.224],
    [.621,.243,.223],[.723,.239,.22],[.762,.235,.219],[.786,.23,.218],[.803,.223,.218],[.807,.218,.217]])
  panel(TAIL,R,lens,.026)
  line(LED,R,refine([[.315,.234],[.344,.235],[.403,.235],[.437,.234],[.452,.233]]),.012,.029)
  const bright=refine([[.31,.152],[.322,.154],[.484,.154],[.652,.152],[.756,.152],[.823,.15],[.855,.147]])
  line(METAL,R,bright,.011,.027)
  // Two pairs of ultrasonic circles on each bumper, camera and dark bezel.
  function sensor(rear,x,y,r,d,camera=false){
    let prior
    for(const [size,depth,part] of [[1.07,0],[1,d,DARK],[.84,d,RUBBER],[.74,d+.001,camera?DARK:PAINT],
      [.55,d+.0016,camera?BLACK:PAINT],[.002,d+.0017,camera?12:PAINT]]){
      const row=Array.from({length:21},(_,j)=>{
        const a=j*Math.PI/10
        return point(rear,x+r*size*Math.cos(a)/ax,y+r*size*Math.sin(a)/h,depth)
      })
      if(prior)strip(part,prior,row)
      prior=row
    }
  }
  sensor(R,.364,.29,.012,.003)
  sensor(R,.816,.278,.012,.0026)
  sensor(F,.783,.278,.012,.006)
  if(s===1){sensor(R,.002,.559,.012,.012,true);sensor(F,.002,.343,.013,.022,true)}
}
// Fit trim after all end-panel deformations. An offset in Z alone pushes
// a lamp through a rounded shoulder. Cast instead in the local horizontal
// normal direction, rotating from the end towards the flank. Y bins keep
// the lookup local to the triangles near this part of the lens.
export function dmiMount(pos,materials,[start,end],mounts){
  const buckets=Array.from({length:320},()=>[])
  const bucket=(y,rear)=>Math.floor(y*100)+(rear?160:0)
  for(let i=start;i<end;i+=3){
    if(materials[i]!==PAINT||Math.abs(pos.getZ(i))<1.5)continue
    const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=Math.abs(pos.getZ(i))
    const a=Math.abs(pos.getX(i+1)),b=pos.getY(i+1),c=Math.abs(pos.getZ(i+1))
    const u=Math.abs(pos.getX(i+2)),v=pos.getY(i+2),w=Math.abs(pos.getZ(i+2))
    const rear=pos.getZ(i)>0
    const tri=[x,y,z,a-x,b-y,c-z,u-x,v-y,w-z]
    const lo=bucket(Math.min(y,b,v),rear),hi=bucket(Math.max(y,b,v),rear)
    for(let j=lo;j<=hi;j++)buckets[j].push(tri)
  }
  for(let i=0;i<mounts.length;i+=3){
    const k=mounts[i],d=mounts[i+1],theta=mounts[i+2]
    const sx=pos.getX(k)<0?-1:1,sz=pos.getZ(k)<0?-1:1
    const x=sx*pos.getX(k),y=pos.getY(k),z=sz*pos.getZ(k)
    const nx=Math.sin(theta),nz=Math.cos(theta)
    let best=-Infinity
    for(const tri of buckets[bucket(y,sz>0)]){
      // Read the dense triangle record directly in this hot projection loop.
      const a=tri[0],b=tri[1],c=tri[2]
      const dx=tri[3],dy=tri[4],dz=tri[5],ex=tri[6],ey=tri[7],ez=tri[8]
      const h=dx*nz-dz*nx,w=ex*nz-ez*nx,det=h*ey-w*dy
      if(Math.abs(det)<1e-11)continue
      const across=(x-a)*nz-(z-c)*nx
      const u=(across*ey-(y-b)*w)/det,v=((y-b)*h-across*dy)/det
      if(u<-.00002||v<-.00002||u+v>1.00002)continue
      const along=(a+u*dx+v*ex-x)*nx+(c+u*dz+v*ez-z)*nz
      if(Math.abs(along)<.126)best=Math.max(best,along)
    }
    const offset=d+(best===-Infinity?0:best)
    pos.setX(k,sx*(x+nx*offset))
    pos.setZ(k,sz*(z+nz*offset))
  }
}
