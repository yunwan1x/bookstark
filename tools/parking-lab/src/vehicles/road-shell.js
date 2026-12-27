import {roadDetails} from './road-details.js'
import {roadFascia} from './road-fascia.js'

// -Z is forward. Stations along the body give shoulder and crown height,
// half-width at the roof rail and at the waist. Each is a fraction of
// its own axis. The upper and lower skins share the shoulder vertices.
const sections={
  magotan:[
    [-.5,.49,.511,.835,.936],[-.472,.523,.542,.87,.967],[-.384,.556,.572,.852,.995],
    [-.312,.574,.598,.858,1],[-.238,.59,.62,.861,.996],[-.159,.597,.807,.827,.993],
    [-.085,.606,.944,.791,.99],[-.033,.612,.982,.766,.989],[.061,.62,1,.766,.989],
    [.159,.627,.989,.766,.992],[.223,.637,.943,.779,.997],[.287,.646,.859,.792,1],
    [.349,.654,.762,.807,.998],[.389,.663,.703,.838,.995],[.455,.659,.682,.865,.976],
    [.489,.647,.674,.85,.948],[.5,.633,.651,.842,.905]
  ],
  g28:[
    [-.5,.48,.514,.811,.887],[-.479,.525,.55,.836,.956],[-.417,.553,.582,.852,.99],
    [-.334,.566,.61,.851,1],[-.234,.582,.626,.837,.984],[-.177,.59,.648,.846,.981],
    [-.104,.601,.817,.804,.977],[-.036,.614,.946,.761,.975],[.022,.628,.982,.752,.979],
    [.104,.639,1,.738,.983],[.184,.65,.985,.734,.99],[.25,.658,.93,.756,1],
    [.308,.662,.853,.772,.999],[.354,.66,.77,.801,.994],[.394,.659,.702,.835,.984],
    [.46,.656,.684,.849,.969],[.487,.65,.687,.85,.925],[.5,.626,.655,.809,.868]
  ],
  xtrail:[
    [-.5,.492,.511,.811,.888],[-.462,.52,.55,.855,.957],[-.411,.543,.569,.875,.989],
    [-.298,.57,.598,.853,1],[-.227,.588,.637,.861,.994],[-.154,.597,.807,.832,.989],
    [-.083,.607,.941,.793,.988],[-.02,.613,.982,.781,.986],[.08,.626,.995,.78,.985],
    [.188,.634,.992,.777,.992],[.269,.643,.981,.771,1],[.342,.653,.967,.763,.993],
    [.404,.661,.945,.77,.981],[.45,.655,.819,.801,.965],[.486,.639,.7,.82,.931],
    [.5,.624,.66,.815,.898]
  ],
  qinplus:[
    [-.5,.487,.502,.821,.908],[-.459,.511,.539,.831,.954],[-.363,.542,.565,.846,.997],
    [-.29,.562,.582,.847,1],[-.228,.578,.607,.848,.996],[-.172,.589,.736,.826,.994],
    [-.105,.603,.88,.773,.992],[-.051,.61,.95,.738,.991],[.022,.62,.993,.728,.989],
    [.087,.63,1,.724,.991],[.162,.645,.981,.727,.994],[.225,.657,.924,.741,.998],
    [.288,.663,.828,.756,1],[.36,.66,.72,.792,.992],[.405,.649,.687,.823,.975],
    [.475,.636,.671,.855,.927],[.5,.624,.649,.826,.83]
  ],
  yuanplus:[
    [-.5,.478,.503,.809,.905],[-.461,.523,.54,.85,.967],[-.373,.559,.58,.852,.997],
    [-.289,.583,.598,.865,1],[-.223,.59,.621,.859,.994],[-.142,.598,.812,.828,.989],
    [-.066,.609,.943,.778,.989],[.013,.621,.983,.763,.986],[.109,.632,.995,.759,.987],
    [.203,.647,.988,.758,.991],[.285,.66,.973,.754,1],[.36,.68,.949,.755,.997],
    [.402,.69,.943,.773,.986],[.459,.676,.808,.803,.953],[.5,.661,.696,.813,.881]
  ],
  songplus:[
    [-.5,.471,.505,.798,.924],[-.468,.514,.536,.827,.968],[-.406,.552,.574,.839,.991],
    [-.292,.583,.608,.847,1],[-.214,.604,.633,.847,.996],[-.143,.614,.791,.815,.988],
    [-.077,.621,.913,.786,.987],[-.025,.625,.978,.769,.987],[.065,.636,.998,.764,.989],
    [.157,.646,1,.759,.99],[.24,.66,.992,.756,.995],[.313,.678,.976,.751,1],
    [.376,.686,.948,.754,.991],[.43,.681,.829,.78,.976],[.471,.669,.742,.819,.952],
    [.5,.652,.683,.846,.911]
  ],
  seagull:[
    [-.5,.452,.47,.813,.896],[-.452,.474,.49,.844,.952],[-.393,.511,.549,.863,.992],
    [-.323,.555,.592,.849,1],[-.273,.57,.614,.838,.997],[-.207,.589,.725,.829,.995],
    [-.105,.611,.875,.797,.991],[-.032,.63,.953,.777,.99],[.052,.647,.994,.758,.986],
    [.124,.664,1,.754,.988],[.213,.688,.996,.754,.993],[.319,.729,.978,.752,1],
    [.386,.743,.951,.77,.989],[.436,.733,.875,.783,.971],[.5,.698,.708,.84,.905]
  ]
}
const paint=1,glass=2,metal=3,rubber=6,dark=7,black=15
const mix=(a,b,f)=>a+(b-a)*f
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
// Shape-preserving cubic sections. A zero slope at a local extremum keeps
// the arches and spoiler inside the declared envelope.
function spline(table){
  function derivative(i,j){
    const a=table[i-1],b=table[i],c=table[i+1]
    const p=a&&(b[j]-a[j])/(b[0]-a[0]),q=c&&(c[j]-b[j])/(c[0]-b[0])
    if(!a)return q
    if(!c)return p
    return p*q>0?2*p*q/(p+q):0
  }
  return (u,j)=>{
    let i=1
    while(i<table.length-1&&u>table[i][0])i++
    const a=table[i-1],b=table[i],d=b[0]-a[0],t=clamp((u-a[0])/d)
    return mix(a[j],b[j],ease(t))+t*(1-t)*d*((1-t)*derivative(i-1,j)-t*derivative(i,j))
  }
}

export function roadShell(mesh,{id,w,h,l,wb,rear,r,noHousing}){
  const {strip,quad,box}=mesh
  const vw=id==='magotan',bmw=id==='g28',trail=id==='xtrail',petrol=vw||bmw||trail
  const song=id==='songplus',gull=id==='seagull',suv=id==='yuanplus'||song||trail,saloon=id==='qinplus'||vw||bmw
  const cross=spline(sections[id]),ax=w/2
  const axles=[.5-(rear+wb)/l,.5-rear/l],base=trail?.209:bmw?.13:song?.172:suv?.186:gull?.159:.148
  const hubGap=trail?.082:bmw?.029:song?.064:suv?.058:gull?.043:.039
  const arch=r+hubGap,lip=trail?.039:song?.048:suv?.062:gull?.041:.014
  const rounding=vw?.118:bmw?.152:song?.126:gull?.094:suv?.143:.172
  const [cowl,header,back,deck]=vw?[-.238,-.064,.19,.38]:bmw?[-.177,-.019,.207,.389]:
    trail?[-.227,-.066,.401,.489]:song?[-.214,-.041,.368,.484]:gull?[-.273,-.026,.409,.5]:suv?[-.223,-.055,.382,.492]:[-.228,-.049,.171,.371]
  const [windowStart,pillar,rearPost,windowEnd]=vw?[-.196,.031,.225,.309]:bmw?[-.14,.071,.238,.312]:
    trail?[-.18,.042,.235,.381]:song?[-.17,.044,.219,.351]:gull?[-.227,.064,.266,.312]:suv?[-.181,.047,.236,.355]:[-.192,.044,.213,.275]
  const belt=u=>h*cross(u,1)
  const shoulder=u=>ax*(cross(u,4)-(gull?.057:.061))
  const flank=(u,y)=>{
    const t=clamp(y/belt(u)),waist=ax*cross(u,4)
    // Raised haunch and a soft hollow directly below the shoulder.
    const line=vw?.757+.042*u:bmw?.667+.186*u:trail?.359+.193*u:song?.304+.057*u:.264+.28*u
    const relief=.036*ease((t-line+.093)/.09)*(1-ease((t-line)/.237))
    return waist-.026*(1-ease((t-.13)/.32))-.014*ease((t-.473)/.14)*(1-ease((t-.62)/.18))
      -(waist-shoulder(u))*ease((t-.846)/.154)-relief*(1-ease((Math.abs(u)-.17)/.13))
  }
  // The ends of the fenders turn inboard toward the bumper corners.
  // Keep the full wheel opening on the unwarped, straight part.
  const turn=(u,y)=>{
    const edge=u<0?axles[0]-(arch+lip)/l:axles[1]+(arch+lip)/l
    const t=clamp((u-edge)/(Math.sign(u)*.5-edge))**1.24
    const v=y/h
    // The front edge turns under the grille. The tailgate sits well
    // inside the bumper, with a break just below the registration ledge.
    const valance=1-ease((v-.091)/.131)
    const roll=u<0?.021+.073*valance+.058*ease((v-.331)/.167):
      .023+.091*valance+.067*ease((v-.325)/.087)-.026*ease((v-.512)/.105)+.04*ease((v-.606)/.092)
    return u*l-Math.sign(u)*t*(rounding+roll)
  }
  const skin=(s,u,y,d=0)=>[s*(flank(u,y)+d),y,turn(u,y)]
  const ends=(rear,t,y,d=0)=>{
    const dir=rear?1:-1,u=.5*dir
    const width=flank(u,y),f=Math.abs(t)
    const edge=l*.5-dir*turn(u,y)-rounding
    const bow=rounding*(.24*f*f+.76*f**7)
    const corner=ease((f-.75)/.25)
    return [t*(width+corner*d*.66),y,dir*(l*.5-edge-bow+d)]
  }
  const pillars=[windowStart,pillar-.014,pillar+.015,rearPost-.008,rearPost+.006,windowEnd]
  const grid=new Set([-.5,.5,...sections[id].map(a=>a[0]),...pillars,
    ...(song?[windowEnd-.008,windowEnd+.004]:[]),cowl,cowl+.007,header-.007,header,back,back+.008,deck-.007,deck,
    ...steps(32,f=>f-.5),...[-1,1].flatMap(s=>[.449,.465,.48,.489,.495].map(u=>s*u))])

  for(const centre of axles){
    for(const a of steps(24,t=>Math.PI*(t-.5)))grid.add(centre+(arch+lip)*Math.sin(a)/l)
  }
  // Include roof and door stations that fall inside an arch in its own
  // ring. Both edges then use identical polygons, even at wheel height.
  const stations=[...grid].sort((a,b)=>a-b).filter((u,i,a)=>!i||u-a[i-1]>1e-6)
  const border=u=>{
    const d=Math.min(...axles.map(a=>Math.abs(u-a)))*l
    return d>arch+lip+.00001?base:r+Math.sqrt(Math.max(0,(arch+lip)**2-d*d))
  }
  const crown=(s,u,f)=>{
    const span=ax*cross(u,3),top=cross(u,2)*h
    const width=span*f
    const hood=1-ease((u-cowl+.028)/.028)
    const ridge=(ease((f-.42)/.28)-ease((f-.716)/.192))*.013*hood
    const height=top-Math.min(.059,Math.max(0,top-belt(u))*.62)*f**2+ridge
    const distance=Math.min(1,(.5-Math.abs(u))/.125)
    const curl=(1-ease(distance))*rounding*(.23*f**2+.77*f**5)
    const end=u<0?-.5:.5
    const c=(1-ease(distance))*(l*.5-Math.abs(turn(end,belt(end)))-rounding+.028*(1-f*f))
    return [s*width,height,u*l-Math.sign(u)*(curl+c)]
  }
  const windowPoint=(s,u,t,d=0)=>{
    const a=skin(s,u,belt(u)),b=crown(s,u,1)
    return [mix(a[0],b[0],t)+s*(d+.009*Math.sin(Math.PI*t)),mix(a[1],b[1],t),mix(a[2],b[2],t)]
  }
  // Taper the pillar itself without stair steps across adjacent faces.
  // Keep the two shared boundaries at the roof rail and belt fixed.
  const glassRows=[0,.025,.055,.34,.68,.9,.96,1]
  const sweep=[0,0,.002,-.003,-.022,-.048,-.059,0]
  function quarter(s,u){
    const f=vw?ease((u-rearPost)/(windowEnd-rearPost))*(1-ease((u-windowEnd)/.115)):
      (song||trail)&&u>rearPost&&u<back?clamp(Math.min((u-rearPost)/(windowEnd-rearPost),(back-u)/(back-windowEnd))):0
    // The rear door of the long-wheelbase saloon turns forward at its foot.
    const kink=bmw?.024*ease((u-.252)/.057)*(1-ease((u-.312)/.058)):0
    return glassRows.map((t,j)=>windowPoint(s,u+(vw?-t*.049:sweep[j])*f-kink*[0,.87,1,0,.08,.45,.63,0][j],t))
  }
  const heights=[0,.065,.12,.16,.19,.23,.266,.31,.355,.397,.43,.46,.49,.52,.565,.61,.667,.71,.76,.805,.86,.911,.966,1]
  for(const s of [-1,1]){
    const sideRow=(u,low)=>heights.map(t=>skin(s,u,mix(low,belt(u),t)))
    let prev
    for(const u of stations){
      const low=border(u)
      const side=sideRow(u,low)
      const cabin=quarter(s,u)
      const roof=[0,.23,.47,.68,.82,.91,.957,.986,1].map(f=>crown(s,u,f))
      const row={u,side,cabin,roof}
      if(prev){
        const m=(u+prev.u)/2
        // At the tangent to the opening insert a short, straight return
        // down to the sill, without a diagonal bite out of the quarter.
        if(border(m)===base&&low>base){
          const extra=sideRow(u,base)
          strip(paint,prev.side,extra)
        }else if(border(m)===base&&prev.side[0][1]>base){
          const extra=sideRow(prev.u,base)
          strip(paint,extra,side)
        }else strip(paint,prev.side,side)
        const aperture=m>windowStart&&m<windowEnd
        const open=aperture&&!(m>pillars[1]&&m<pillars[2]||m>pillars[3]&&m<pillars[4])
        for(let i=1;i<cabin.length;i++){
          let mat=paint
          if(aperture)mat=i===1||i===7?(gull?black:metal):open&&i>2&&i<6?glass:black
          if((song||trail)&&m>=rearPost){
            if(m>=windowEnd-.008)mat=m>=windowEnd?paint:metal
            if(i===7&&m>.292)mat=paint
          }else if(!bmw&&!vw&&aperture&&m>rearPost&&(m-rearPost)/(windowEnd-rearPost)>(i===7?.26:i===6?.57:i===5?.78:1))mat=saloon?paint:black
          else if(gull&&m>=windowEnd||suv&&m>windowEnd)mat=black
          quad(mat,prev.cabin[i-1],cabin[i-1],cabin[i],prev.cabin[i])
        }
        const wind=m>cowl&&m<header,screen=m>back&&m<deck
        const frit=wind&&(m<cowl+.007||m>header-.007)||screen&&(m<back+.008||m>deck-.007)
        for(let i=1;i<roof.length;i++){
          const trim=i===roof.length-1
          const k=(wind||screen)?trim?(screen&&!saloon?black:paint):i===7||frit?black:glass:
            (suv&&m>.003&&m<.285&&i<=5||bmw&&m>.024&&m<.155&&i<=4)?black:paint
          quad(k,prev.roof[i-1],roof[i-1],roof[i],prev.roof[i])
        }
      }
      prev=row
    }
    for(const centre of axles){
      const arc=stations.filter(u=>Math.abs(u-centre)*l<=arch+lip+.00001)
      const path=[ [arc[0],base],...arc.map(u=>[u,border(u)]),[arc.at(-1),base] ]
      const ring=(radius,dx)=>path.map(([u,y])=>{
        const t=radius/(arch+lip),height=y===base?base:r+(y-r)*t
        return skin(s,mix(centre,u,t),height,dx)
      })
      const rim=ring(arch,.002),outside=ring(arch+lip,0),crown=ring(arch+lip*.74,.004)
      strip(saloon?paint:rubber,outside,crown)
      strip(saloon?paint:rubber,crown,rim)
      const backWall=rim.map(([x,y,z])=>[s*(ax-.304),y,z])
      strip(dark,rim,backWall)
      for(let i=1;i<backWall.length;i++)mesh.tri(dark,[s*(ax-.304),base,centre*l],backWall[i-1],backWall[i])
    }
    const near=axles[0]+(arch+lip)/l,far=axles[1]-(arch+lip)/l
    // Door opening lines curve in around the rear wheel at sill height.
    const seam=(k,u,v,bend)=>{
      const edge=dx=>steps(32,t=>{
        const z=u+dx/l-bend*(1-ease((t-.12)/.53))+.006*Math.sin(t*Math.PI)
        return skin(s,z,mix(Math.max(base+.07,border(z)+.006),belt(z),t),.0046)
      })
      strip(k,edge(-v/2),edge(v/2))
    }
    seam(dark,windowStart+.003,.004,-.012)
    seam(dark,pillar,.004,-.006)
    seam(dark,rearPost+.023,.004,gull?.052:.066)
    const skirt=(a,b,low,high,k,d=.006)=>{
      const row=steps(22,t=>mix(a,b,t))
      strip(k,row.map(u=>skin(s,u,low(u),d)),row.map(u=>skin(s,u,high(u),d)))
    }
    skirt(near,far,()=>base+.002,u=>base+(gull?.044+.196*ease((u+.218)/.287)*(1-ease((u-.15)/.086)):suv?.092:.037),gull?rubber:black)
    if(gull)skirt(-.029,.154,()=>base+.068,u=>base+.073+.041*ease((u+.029)/.067)*(1-ease((u-.103)/.051)),paint,.038)
    else skirt(near,far,u=>base+.025+(u-near)*.071,u=>base+.039+(u-near)*.071,suv?metal:paint,.009)
    if(vw||bmw)skirt(near,far,u=>base+.05+(u-near)*.032,u=>base+.063+(u-near)*.032,vw?metal:paint,.013)
    // Flush pulls on the hatch, stand-off handles on both longer bodies.
    for(const u of [pillar-.043,rearPost-(gull?-.006:.008)]){
      const y=belt(u)-.108
      const section=(x,j)=>skin(s,u+x/l,y+j+.072*x,.009+.014*(1-(x/.1)**2))
      const tabs=(k,height,dy,off)=>strip(k,...[-1,1].map(sign=>[-.091,-.076,-.047,.057,.078,.091].map(x=>{
        const p=section(x,dy+sign*height*(1-.19*(x/.09)**4))
        p[0]+=s*off;return p
      })))
      tabs(dark,.021,-.004,0);tabs(paint,.014,.004,.002)
      if(!gull)tabs(metal,.003,.008,.004)
    }
    if(suv){
      if(!song&&!trail){
        const cap=(u,f)=>windowPoint(s,u,f,.008)
        strip(metal,[cap(.297,.10),cap(.324,.36),cap(.344,.59),cap(.367,.94)],
          [cap(.33,.10),cap(.351,.36),cap(.375,.59),cap(.403,.94)])
        for(const v of [.27,.45,.63,.81])strip(black,...[v,v+.018].map(t=>[cap(.295+.071*t,t),cap(.319+.083*t,t)]))
      }
      const rail=(u,dy,d)=>{const p=crown(s,u,.93);p[1]+=dy;p[0]+=s*d;return p}
      const span=steps(15,t=>mix(-.049,.362,t))
      const railRow=(y,d)=>span.map((u,i)=>rail(u,y*(.21+.79*ease(Math.min(i,15-i)/2)),d))
      strip(black,railRow(.003,.01),railRow(.022,.01));strip(metal,railRow(.022,.01),railRow(.031,-.007))
    }
    if(!noHousing)pod(mesh,s,ax,h,l,petrol?windowStart+.046:-.125)
    if(!saloon){
      const lip=gull?.349:.337,tip=gull?.467:.451
      const spoiler=(u,y)=>steps(9,f=>[s*f*ax*.785,(y-.036*f*f)*h,(u-.033*f*f)*l])
      const a=spoiler(lip,gull?.97:.965),b=spoiler(tip,gull?.956:song?.955:.953),c=spoiler(tip,gull?.925:song?.922:.924)
      strip(paint,a,b);strip(black,b,c);strip(black,c,spoiler(lip,.906))
      quad(black,a.at(-1),b.at(-1),c.at(-1),spoiler(lip,.906).at(-1))
    }
  }
  // Continuous header and tail return from the upper section to each
  // bumper. A dark floor connects the inner fenders behind the sills.
  for(const rear of [false,true]){
    const u=rear?.5:-.5,b=belt(u)
    for(const s of [-1,1]){
      const rows=heights.map(t=>mix(base,b,t))
      const span=[0,.1,.2,.3,.4,.5,.6,.66,.73,.79,.84,.88,.92,.95,.98,1]
      const row=y=>span.map(f=>ends(rear,f*s,y))
      for(let i=1;i<rows.length;i++)strip(rows[i]<.23?black:paint,row(rows[i-1]),row(rows[i]))
      const edge=row(b),top=span.map(f=>crown(s,u,f))
      strip(paint,edge.slice(0,-1),top.slice(0,-1))
      mesh.tri(paint,edge.at(-2),top.at(-2),top.at(-1))
      const curve=[0,.025,.055,.34,.68,.9,.96,1].map(t=>windowPoint(s,u,t))
      for(let j=1;j<curve.length;j++)mesh.tri(paint,edge.at(-2),curve[j-1],curve[j])
    }
    roadFascia(mesh,ends,{id,rear,w,h,l,b,base,skin})
  }
  box(dark,0,base+.019,0,w-.604,.034,l-.46)
  // indexStockShell preserves index order. Omit fine trim below pixel size
  // when building the three distant bodies, without a second draw call.
  const detailStart=mesh.surfaces.length
  roadDetails(mesh,{suv,song,gull,saloon,petrol,w,h,l,cowl,back,deck,skin,crown,belt,ends})
  const body=mesh.shade(mesh.build())
  body.userData.detailStart=detailStart
  return body
}

function pod(mesh,s,ax,h,l,station){
  const {strip}=mesh
  const z=station*l,y=h*.674
  const loop=(dx,a,b)=>steps(12,t=>{
    const v=t*Math.PI*2,c=Math.cos(v),d=Math.sin(v)
    return [s*(ax+.033+c*a),y+d*b+.011*c,z+dx+.011*c]
  })
  const shank=loop(-.015,.089,.043)
  strip(dark,shank,shank.map(([x,y,z])=>[x-s*.124,y-.069,z-.016]))
  const a=loop(-.061,.04,.024),b=loop(-.033,.086,.056),c=loop(.028,.102,.064)
  strip(paint,a,b);strip(paint,b,c)
  strip(black,c,loop(.047,.098,.061))
  strip(black,loop(.047,.098,.061),loop(.049,.09,.054))
  for(const [mat,path,dz] of [[glass,loop(.048,.09,.054),.039],[paint,a,-.066]]){
    const c=[s*(ax+.033),y,z+dz]
    for(let i=1;i<path.length;i++)mesh.tri(mat,c,path[i-1],path[i])
  }
}
