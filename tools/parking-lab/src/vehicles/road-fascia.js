import {petrolFace,petrolBadge} from './petrol-trim.js'

// Project each trim strip onto its curved end panel. Coordinates run
// across half the fascia and up the body, except the metric plate and badge.
const paint=1,metal=3,led=4,red=5,rubber=6,dark=7,plate=8,grille=9,optic=10,lens=12,vent=14,black=15
const mix=(a,b,f)=>a+(b-a)*f

export function roadFascia({strip,quad,box},ends,{id,rear,w,h,l,b,base,skin}){
  const gull=id==='seagull',suv=id==='yuanplus',saloon=id==='qinplus',song=id==='songplus'
  const sign=rear?1:-1
  const petrol=id==='magotan'||id==='g28'||id==='xtrail'
  for(const s of [-1,1]){
    const point=(u,v,d)=>ends(rear,s*u,Math.min(b,v*h),d)
    function band(k,rows,d=.008){
      const trace=[]
      for(let i=1;i<rows.length;i++){
        const [x,y,t]=rows[i-1],[X,Y,T]=rows[i]
        const n=Math.max(1,Math.ceil(Math.abs(x-X)/.036),Math.ceil(Math.abs(y-Y)*16))
        for(let j=i===1?0:1;j<=n;j++){
          const f=j/n,u=mix(x,X,f)
          trace.push([u,mix(y,Y,f),mix(t,T,f)])
        }
      }
      // Each strip follows the valance in both axes. Spanning a curved
      // bumper with just the top and bottom row would bury its centre.
      const depth=Math.max(1,Math.ceil(Math.max(...trace.map(([u,y,t])=>t-y))/.032))
      let last
      for(let j=0;j<=depth;j++){
        const row=trace.map(([u,a,b])=>point(u,mix(a,b,j/depth),d))
        if(last)strip(k,last,row)
        last=row
      }
    }
    const line=(k,rows,thick,d)=>band(k,rows.map(([x,y])=>[x,y,y+thick]),d)
    const path=[0,.09,.19,.29,.39,.48,.57,.66,.75,.84,.91,1]
    if(petrol){
      petrolFace({id,rear,s,h,l,base,skin,band,line,strip,path})
      continue
    }
    if(song&&!rear){
      songFront({band,line,strip,path,skin,s,h,base})
      continue
    }
    if(rear){
      const y=song?.605:gull?.656:suv?.596:.579
      const rise=song?.006:suv?.016:gull?0:.006
      const bar=(k,lo,hi,d)=>band(k,[[0,y+lo,y+hi],[.52,y+lo,y+hi],
        [.77,y+lo+rise,y+hi+rise],[1,y+lo+rise,y+hi+rise]],d)
      bar(black,-.019,.027,.008)
      bar(optic,-.015,.017,.010)
      bar(red,-.003,.009,.014)
      const foot=song?.071:gull?.049:suv?.079:.062
      band(optic,[[.427,y-.015,y+.013],[.65,y-.043,y+.018+rise],[.92,y-foot,y+.018+rise],[1,y-foot,y+.003+rise]],.012)
      band(red,[[.452,y-.011,y-.006],[.768,y-foot*.64,y-.022+rise],[1,y-foot+.012,y-.018+rise]],.016)
      if(saloon){
        for(let i=0;i<4;i++){
          const u=.511+i*.102
          line(red,[[u,y-.035],[u+.047,y-.008],[u+.092,y-.008]],.009,.02)
          line(black,[[u-.006,y-.041],[u+.033,y-.011]],.004,.021)
        }
      }else{
        line(red,[[.56,y-.024],[.826,y-.041],[.973,y-.046]],.008,.019)
        if(suv)for(let i=0;i<9;i++){
          const u=.631+i*.037
          band(black,[[u,y-.029,y-.009],[u+.009,y-.03,y-.009]],.021)
        }
      }
      // Return along the quarter, with a different rake on each model.
      const length=gull?.093:suv?.086:.087
      const fin=(u,v,d)=>{
        const p=skin(s,.5-u*length,v*h,d)
        p[2]+=d*(1-u)
        return p
      }
      const sweep=(k,f,g,d)=>strip(k,path.map(u=>fin(u,f(u),d)),path.map(u=>fin(u,g(u),d)))
      const top=t=>y+rise+.014-(saloon?.035:gull?.024:.043)*t*t
      const bottom=t=>y-foot+(saloon?.012:gull?.008:.003)*t
      sweep(optic,bottom,top,.011)
      sweep(red,t=>top(t)-.022,t=>top(t)-.007,.015)
      sweep(red,t=>bottom(t)+.007,t=>bottom(t)+.019,.015)
      if(song){
        // Upper lamp, reverse lens and lower return fold around the rear quarter.
        line(red,[[.501,.579],[.68,.574],[.94,.571],[1,.58]],.008,.021)
        line(led,[[.63,.59],[.865,.589]],.004,.022)
        band(dark,[[.804,.429,.458],[.905,.342,.441],[.966,.307,.329]],.011)
        band(vent,[[.873,.396,.439],[.936,.341,.361]],.016)
        line(black,[[.417,.482],[.51,.468],[.626,.422]],.003,.008)
        band(black,[[0,.266,.32],[.426,.267,.319],[.642,.242,.298],[.88,.23,.251]],.008)
        band(black,[[0,base/h,.195],[.636,base/h,.198],[.911,.113,.177],[1,.119,.13]],.01)
        line(red,[[.628,.257],[.752,.252],[.922,.251]],.012,.016)
        band(metal,[[0,.136,.253],[.465,.136,.249],[.71,.118,.157]],.015)
        band(black,[[0,.172,.209],[.466,.174,.208],[.536,.174,.18]],.018)
        line(metal,[[0,.146],[.479,.145],[.706,.126]],.008,.018)
      }else if(gull){
        band(black,[[0,.668,.698],[.92,.668,.698],[1,.672,.698]],.017)
        const sail=t=>.692+.015*t
        sweep(black,t=>top(t),sail,.008)
        band(dark,[[0,.144,.373],[.554,.144,.373],[.67,.144,.341],[.828,.144,.161]],.009)
        band(paint,[[.537,.159,.337],[.636,.14,.334],[.788,.143,.169]],.012)
        line(red,[[.659,.326],[.789,.169]],.012,.017)
        band(rubber,[[0,.118,.151],[.79,.118,.151],[.91,.13,.15]],.008)
      }else if(suv){
        band(black,[[0,.203,.384],[.692,.196,.387],[.81,.185,.36],[.971,.19,.21]],.008)
        band(vent,[[.426,.243,.333],[.733,.239,.339],[.834,.226,.241]],.013)
        line(red,[[.617,.379],[.802,.369],[.91,.337]],.012,.014)
        band(metal,[[0,.127,.215],[.51,.127,.215],[.653,.125,.148],[.85,.152,.167]],.014)
        line(dark,[[.348,.203],[.502,.203],[.614,.14]],.009,.018)
      }else{
        band(black,[[0,.135,.315],[.606,.133,.312],[.791,.15,.283],[.914,.18,.197]],.009)
        line(red,[[.48,.281],[.692,.28],[.813,.261]],.012,.013)
        line(metal,[[0,.146],[.53,.146],[.741,.165],[.887,.183]],.009,.014)
      }
      const label=song?.417:s<0?.466:.478
      for(let i=0;i<4;i++){
        const start=.538+i*.033
        line(metal,[[start,label],[start+.023,label]],.009,.01)
        line(metal,[[start,label-.005],[start+.005,label-.005]],.003,.01)
      }
      if(song){
        line(black,[[.79,.645],[.802,.382],[.776,.358],[.635,.31],[.447,.303]],.003,.011)
        continue
      }
      const boot=suv?.769:saloon?.705:.691
      line(black,[[boot,saloon?.616:.635],[boot+.016,.439],[boot-.009,.413],[boot-.123,.394],[0,.394]],.0028,.008)
    }else{
      front({band,line,saloon,suv,gull,strip,path,skin,s,h,base})
    }
  }
  if(petrol){
    const centre=rear?(id==='magotan'?.274:id==='g28'?.473:.418):.319
    const z=ends(rear,0,centre*h,.022)[2]
    box(dark,0,centre*h,z-sign*.015,.462,.157,.025)
    box(plate,0,centre*h,z,.443,.139,.006)
    petrolBadge({strip,quad,ends,w,h,id,rear})
    return
  }
  const centre=rear?(song?.414:saloon?.254:suv?.322:.310):.319
  const z=sign*(l*.5-(rear&&song?.063:.004))
  box(dark,0,centre*h,z-sign*.018,.502,.162,.03)
  box(plate,0,centre*h,z,.480,.140,.006)
  badge(quad,ends,rear,w,h,saloon,suv,gull,song)
}

function songFront({band,line,strip,path,skin,s,h,base}){
  // Stacked lateral openings cut into the painted nose. Keep the thin
  // upper returns under the paint, with a lower lip proud of the slot.
  for(let i=0;i<4;i++){
    const y=.382-i*.037,x=.502+i*.055
    band(black,[[0,y,y+.019],[x-.107,y+.001,y+.019],[x,y+.005,y+.009]],.007)
    line(metal,[[0,y],[x-.126,y],[x-.009,y+.004]],.003,.012)
  }
  band(dark,[[.924,.349,.371],[.966,.257,.399],[1,.191,.357]],.009)
  for(let i=0;i<2;i++){
    const y=.343-.039*i,x=.671+i*.042
    band(black,[[x,y,y+.012],[.849,y-.003,y+.019],[.99,y-.006,y+.022]],.013)
    line(metal,[[x+.018,y+.004],[.83,y+.004],[.926,y+.006]],.003,.016)
  }
  // Split lower skid plate wraps the central aperture and radar insert.
  band(black,[[0,base/h,.231],[.481,base/h,.233],[.779,base/h,.171],[1,.123,.162]],.01)
  band(vent,[[0,.157,.235],[.408,.157,.233],[.579,.163,.174]],.012)
  line(black,[[.527,.242],[.898,.18],[.986,.213]],.008,.011)
  band(metal,[[0,.118,.149],[.529,.118,.149],[.729,.113,.128]],.014)
  band(metal,[[.419,.217,.231],[.582,.143,.198],[.747,.114,.139]],.014)
  band(dark,[[0,.155,.202],[.097,.155,.202],[.128,.169,.196]],.018)

  const top=[[.41,.438,.441],[.572,.433,.465],[.779,.43,.482],[.925,.435,.483],[1,.455,.471]]
  band(dark,top,.013)
  band(optic,[[.46,.441,.444],[.684,.438,.466],[.903,.443,.475],[1,.459,.467]],.017)
  line(led,[[.488,.442],[.678,.441],[.914,.448]],.004,.02)
  band(lens,[[.712,.455,.463],[.764,.445,.474],[.824,.449,.473],[.842,.465,.471]],.022)
  band(black,[[.616,.4,.409],[.884,.393,.416],[1,.408,.457]],.012)
  line(led,[[.656,.401],[.857,.401],[.943,.414]],.007,.018)
  const fin=(t,dy,z)=>{
    const p=skin(s,-.5+.073*t,h*(.471+.044*t-dy*(1-.93*t)),z)
    p[2]-=z*(1-t)
    return p
  }
  const row=(dy,z)=>path.map(t=>fin(t,dy,z))
  strip(optic,row(.061,.011),row(0,.011))
  strip(led,row(.017,.017),row(.012,.017))
}

function front({band,line,saloon,suv,gull,strip,path,skin,s,h,base}){
  if(saloon){
    // Staggered metal blades stand proud of the dark honeycomb.
    band(dark,[[0,.144,.437],[.424,.144,.437],[.58,.146,.361],[.802,.181,.235],[.832,.204,.212]],.009)
    band(grille,[[0,.16,.424],[.408,.16,.424],[.57,.16,.344],[.789,.196,.218]],.011)
    line(metal,[[0,.429],[.41,.429],[.56,.357],[.815,.203]],.008,.016)
    line(metal,[[0,.143],[.528,.143],[.771,.179],[.825,.203]],.006,.015)
    for(let i=0;i<9;i++){
      const v=.167+.028*i,limit=Math.min(.75,.423+(.412-v)*1.86)
      for(let x=.009+(i%2)*.059;x<limit-.063;x+=.119)
        line(metal,[[x,v],[x+.068,v+.001],[x+.081,v+.006]],.0041,.016)
    }
    band(metal,[[0,.437,.468],[.434,.437,.468],[.759,.473,.482]],.014)
    line(black,[[0,.469],[.428,.469],[.781,.479]],.004,.016)
  }else if(suv){
    band(black,[[0,.168,.239],[.423,.169,.239],[.703,.161,.316],[.847,.177,.329],[.993,.226,.256]],.009)
    band(vent,[[.557,.215,.236],[.811,.186,.307],[.948,.223,.253]],.012)
    line(metal,[[0,.223],[.412,.223],[.734,.165],[.925,.197]],.014,.014)
    band(metal,[[0,.132,.157],[.537,.136,.156],[.695,.145,.184]],.009)
    band(black,[[0,.402,.474],[.398,.4,.475],[.887,.426,.474]],.008)
    band(metal,[[0,.414,.47],[.345,.411,.47],[.565,.431,.469],[.869,.465,.474]],.012)
    line(led,[[0,.408],[.364,.408],[.608,.431]],.004,.017)
  }else{
    band(dark,[[0,.114,.291],[.527,.114,.291],[.71,.116,.278],[.93,.127,.135]],.009)
    band(vent,[[0,.128,.261],[.42,.128,.262],[.558,.129,.168]],.011)
    band(paint,[[.461,.247,.268],[.612,.124,.268],[.798,.124,.145]],.014)
    line(black,[[.659,.267],[.812,.134]],.011,.016)
    line(dark,[[.511,.388],[.719,.389],[.897,.418]],.004,.011)
  }
  const low=gull?.378:suv?.36:.376
  const points=gull?[[.452,.401,.418],[.607,.361,.427],[.828,.368,.427],[1,.388,.426]]:
    suv?[[.39,.395,.411],[.565,.366,.426],[.801,.371,.453],[1,.415,.474]]:
      [[.412,.429,.431],[.574,.366,.439],[.824,.371,.471],[1,.419,.479]]
  band(dark,points,.016)
  band(optic,points.map(([x,a,b])=>[x,a+.004,Math.max(a+.005,b-.004)]),.019)
  const guide=gull?[[.506,.388],[.711,.366],[.837,.376],[1,.419]]:
    suv?[[.417,.403],[.595,.407],[.817,.423],[1,.461]]:
    [[.417,.43],[.728,.45],[.889,.465],[1,.469]]
  line(led,guide,.006,.022)
  if(saloon)for(let j=0;j<3;j++){
    const x=.502+j*.066,y=.408+j*.004
    line(led,[[x,y-.017],[x+.046,y],[x+.022,y+.018]],.006,.025)
  }
  const t=gull?.698:suv?.768:.786
  band(lens,[[t-.071,low+.012,low+.031],[t,low+.007,low+.045],[t+.066,low+.018,low+.044]],.023)
  line(metal,[[t-.051,low+.019],[t+.046,low+.021]],.005,.025)
  const wing=(u,v,d)=>{
    const p=skin(s,-.5+u*(gull?.103:.077),v*h,d)
    p[2]-=d*(1-u)
    return p
  }
  const blade=u=>(gull?.426:suv?.473:.478)+(gull?.071:.044)*u
  const row=(dy,d)=>path.map(u=>wing(u,blade(u)-dy*(1-u*.93),d))
  strip(optic,row(gull?.043:.059,.015),row(0,.015))
  strip(led,row(.013,.021),row(.005,.021))
  line(black,[[0,base/h],[.692,base/h],[.901,base/h+.014]],.017,.009)
}

function badge(quad,ends,rear,w,h,saloon,suv,gull,song){
  const sign=rear?1:-1
  function stroke(a,b,width,k=metal){
    const [x,y]=a,[X,Y]=b,len=Math.hypot(X-x,Y-y)
    const dx=(Y-y)*width/(2*len),dy=(x-X)*width/(2*len)
    const at=(x,y)=>ends(rear,x/(w*.486),y,.018)
    quad(k,at(x+dx,y+dy),at(X+dx,Y+dy),at(X-dx,Y-dy),at(x-dx,y-dy))
  }
  if(rear||gull||song){
    const cy=h*(song?(rear?.522:.456):rear?(gull?.576:suv?.65:.625):.394)
    const paths=[[[0,0],[.78,0],[1,.22],[.78,.49],[0,.49]],[[.78,.49],[1,.79],[.78,1],[0,1]],
      [[1.2,1],[1.75,.48],[2.30,1]],[[1.75,.48],[1.75,0]],[[2.51,0],[3.15,0],[3.48,.22],[3.48,.78],[3.15,1],[2.51,1]]]
    for(const row of paths){
      const v=row.map(([x,y])=>[sign*(x-1.74)*.044,cy+(y-.5)*.033])
      for(let j=1;j<v.length;j++)stroke(v[j-1],v[j],.0055)
    }
  }else{
    const y=h*(suv?.443:.451)
    for(const dy of (suv?[.016,.003]:[.016,.005,-.005]))stroke([-.021,y+dy],[.021,y+dy],.005,dark)
    for(const s of [-1,1])stroke([s*.003,y+(suv?.003:.017)],[s*.02,y-.021],.005,dark)
    if(saloon)stroke([0,y-.002],[0,y-.023],.005,dark)
  }
}
