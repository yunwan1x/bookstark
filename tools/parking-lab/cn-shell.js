import * as T from 'three'

// Surface IDs follow the shared garage paint shader in cars.js.
// Local -Z points forward. Cross sections are normalized by length and width.
const PAINT=1, GLASS=2, METAL=3, LED=4, TAIL=5, RUBBER=6, DARK=7, PLATE=8
const GRILLE=9, LAMP=10, RIM=11, LENS=12, AMBER=13, VENT=14, BLACK=15

function shell(){
  const positions=[], surfaces=[]
  function tri(k,a,b,c){ positions.push(...a,...b,...c); surfaces.push(k,k,k) }
  function quad(k,a,b,c,d){ tri(k,a,b,c); tri(k,a,c,d) }
  function strip(k,a,b){for(let i=1;i<a.length;i++)quad(k,a[i-1],b[i-1],b[i],a[i])}
  function box(k,x,y,z,w,h,l){
    const a=[],b=[]
    for(const [u,v] of [[1,1],[-1,1],[-1,-1],[1,-1],[1,1]]){
      a.push([x+w*u/2,y+h*v/2,z-l/2]); b.push([x+w*u/2,y+h*v/2,z+l/2])
    }
    strip(k,a,b)
    quad(k,...a); quad(k,...b)
  }
  function build(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('surface',new T.Float32BufferAttribute(surfaces,1))
    g.computeVertexNormals()
    // Curved highlights on the panels, crisp edges at trim and paint joints.
    // The mirrored half has the opposite winding, so orient normals together.
    const normals=g.attributes.normal, joints=new Map()
    for(let i=0;i<surfaces.length;i++){
      if(surfaces[i]!==PAINT && surfaces[i]!==GLASS)continue
      const key=surfaces[i]+'/'+positions.slice(i*3,i*3+3).join('/')
      const n=new T.Vector3().fromBufferAttribute(normals,i)
      const cluster=joints.get(key)||[]
      cluster.push({i,n}); joints.set(key,cluster)
    }
    for(const cluster of joints.values())for(const {i,n} of cluster){
      const out=new T.Vector3()
      for(const {n:b} of cluster){
        const dot=n.dot(b)
        if(Math.abs(dot)>.83)out.addScaledVector(b,Math.sign(dot))
      }
      out.normalize()
      normals.setXYZ(i,out.x,out.y,out.z)
    }
    return g
  }
  return {tri,quad,strip,box,build}
}

export function cnBody({id,w,l,wb,rear,h,suv,track,rearTrack=track,noHousing},r){
  const mesh=shell(), {tri,quad,strip,box}=mesh
  const front=l/2-rear-wb, back=l/2-rear, ax=w/2
  const seal=id==='seal', et5=id==='et5', l6=id==='l6', mona=id==='m03'
  const nose=l6?.595:seal?.456:mona?.48:.483
  const tail=l6?.663:seal?.614:mona?.649:.643
  const stations = [
    [-.5,.805,nose],[-.492,.888,nose+.022],[-.47,.954,nose+.055],
    [-.43,.989,l6?.633:.564],[-.32,1,l6?.627:.585],
    [-.228,.999,l6?.625:.593],[-.18,1,l6?.622:.606],
    [.03,seal?.995:1,l6?.622:et5?.629:.631],[.26,1,l6?.631:seal?.658:.668],
    [.36,1,l6?.638:tail+.027],[.45,.988,tail+.027],[.49,.913,tail+.017],[.5,.805,tail]
  ]
  const profile=z=>{
    const t=z/l
    for(let j=1;j<stations.length;j++){
      const [u,x,y]=stations[j-1], [v,q,p]=stations[j]
      if(t<=v+1e-6){
        const f=(t-u)/(v-u)
        return [(x+(q-x)*f)*ax,(y+(p-y)*f)*h]
      }
    }
  }
  const arch=r+.034
  const nodes=stations.map(([z])=>z*l)
  for(const c of [front,back]) for(let i=0;i<=12;i++) nodes.push(c+arch*Math.cos(i*Math.PI/12))
  nodes.sort((a,b)=>a-b)
  const base=.16, shoulder=zz=>{const [x,y]=profile(zz);return [x*.908,y,zz]}
  const hood=zz=>{const [x,y]=profile(zz);return [x*.68,y+.032,zz]}
  const mid=zz=>[0,hood(zz)[1]+.012,zz]
  for(const s of [-1,1]){
    const side=([x,y,z])=>[s*x,y,z]
    let prev
    for (const z of nodes) {
      const [x,y]=profile(z)
      const dist=Math.min(Math.abs(z-front),Math.abs(z-back))
      const gap=dist<=arch+1e-6
      const bottom=gap?r+Math.sqrt(Math.max(0,arch*arch-dist*dist)):base
      const shellY=Math.max(bottom+.01,y-.14)
      const sec=[
        [x*.90,base,z],[x*.971,base+.032,z],[x*.973,base+.105,z],
        [x*.996,Math.max(base+.12,bottom),z],[x*.984,(shellY+Math.max(base+.12,bottom))*.5,z],[x,shellY,z],[x*.985,y-.065,z],
        shoulder(z),hood(z),mid(z)
      ].map(side)
      if (prev){
        if(!gap || !prev.gap){
          strip(DARK,prev.sec.slice(0,2),sec.slice(0,2))
          strip(PAINT,prev.sec.slice(1,4),sec.slice(1,4))
        } else {
          const inner=p=>[p[0]*.74,p[1],p[2]]
          quad(DARK,prev.sec[3],sec[3],inner(sec[3]),inner(prev.sec[3]))
          const edge=p=>[p[0]+s*.002,p[1]+.023,p[2]]
          quad(suv?RUBBER:PAINT,prev.sec[3],sec[3],edge(sec[3]),edge(prev.sec[3]))
        }
        strip(PAINT,prev.sec.slice(3),sec.slice(3))
      }
      if(z===nodes[0] || z===nodes.at(-1)){
        for(let j=1;j<sec.length;j++)tri(PAINT,[0,base,z],sec[j-1],sec[j])
      }
      prev={sec,gap}
    }
    // Upper greenhouse: shared vertices keep the body, roof and glazing flush.

    const overhead = l6 ? [
      [-.215,0,1],[-.204,.045,.99],[-.078,.89,.874],[-.056,.981,.853],
      [.052,1,.852],[.219,1,.858],[.352,.98,.854],[.407,.93,.879],[.46,.1,.989],[.465,0,1]
    ] : seal ? [
      [-.224,0,1],[-.2,.058,.982],[-.044,.802,.835],[-.009,.912,.813],
      [.055,1,.803],[.126,.99,.803],[.197,.927,.815],[.268,.74,.857],[.39,.07,.987],[.401,0,1]
    ] : et5 ? [
      [-.235,0,1],[-.209,.07,.986],[-.07,.746,.842],[-.025,.881,.815],
      [.05,1,.803],[.141,.979,.81],[.205,.871,.83],[.286,.591,.856],[.384,.056,.995],[.409,0,1]
    ] : [
      [-.244,0,1],[-.221,.067,.99],[-.061,.788,.877],[-.026,.912,.856],
      [.064,1,.84],[.16,.956,.84],[.233,.846,.854],[.294,.654,.879],[.425,.032,.991],[.435,0,1]
    ]
    let prior
    const rows=[]
    overhead.forEach(([u,f,xp],i)=>{
      const z=u*l, [x,y]=shoulder(z), top=y+f*(h-y-.052)
      const sx=x*xp, sy=y+.881*(top-y)
      const row=[
        [x,y,z],[x*.995+(sx-x)*.69,sy,z],[sx,top,z],
        [sx*.966,top+f*.02,z],[sx*.922,top+f*.034,z],
        [sx*.54,top+f*.049,z+f*(i<4?-.018:.018)],[0,top+.052*f,z+f*(i<4?-.023:.023)]
      ].map(side)
      if(prior){
        const k=i>=2 && i<=(l6?8:7)?GLASS:PAINT
        strip(k,prior.slice(0,2),row.slice(0,2))
        strip(seal?PAINT:BLACK,prior.slice(1,5),row.slice(1,5))
        strip(i===1||i===9?PAINT:i===4||i===6||i===5?BLACK:GLASS,prior.slice(4),row.slice(4))
        const offset=(p,oy,ox)=>[p[0]+s*ox,p[1]+oy,p[2]]
        quad(seal?METAL:BLACK,offset(prior[0],0,.002),offset(row[0],0,.002),offset(row[0],.015,.002),offset(prior[0],.015,.002))
        quad(DARK,offset(prior[1],0,.004),offset(row[1],0,.004),offset(row[1],-.018,.012),offset(prior[1],-.018,.012))
      }
      prior=row; rows.push(row)
    })
    for(const i of [4,6]){
      const [a,b]=rows[i], width=i===4?.108:.047
      quad(DARK,[a[0]+.009*s,a[1],a[2]-width/2],[b[0]+.009*s,b[1],b[2]-width/2],
        [b[0]+.009*s,b[1],b[2]+width/2],[a[0]+.009*s,a[1],a[2]+width/2])
    }
    // Narrow nonreflective cowl trim under the windscreen.
    const low=rows[1].slice(4)
    const wiper=low.map(([x,y,z],i)=>[x,y+.015,z-.008])
    strip(DARK,wiper,wiper.map(([x,y,z],i)=>[x,y+.033,z+.044]))
    const glazed=rows[3].slice(4)
    strip(DARK,glazed,glazed.map(([x,y,z])=>[x,y+.004,z+.013]))
    for (const f of [-.143,overhead[4][0],l6?.235:.216]){
      const z=f*l, [x,y]=profile(z), line=[
        [x*.913,y,z],[x*.988,y-.065,z],[Math.min(ax,x+.002),y-.14,z],[x*.997,.48,z-.022],[x*.998,.27,z-.044]
      ].map(side)
      strip(RUBBER,line,line.map(([x,y,z])=>[x,y,z+.005]))
      if(f>0){
        const dx=profile(z-.142)[0]
        box(BLACK,s*dx*.994,y-.114,z-.142,.011,.030,.164)
        box(l6?METAL:PAINT,s*dx*.997,y-.111,z-.142,.005,.016,.148)
      }
    }
    // The rocker spans the free space between the front and rear arches.
    const skirt=[[front+arch,.19],[front+arch+.16,.222],[back-arch-.22,l6?.224:.253],[back-arch,.304]]
    const sill=skirt.map(([z,y])=>side([profile(z)[0]*.99,y,z]))
    strip(BLACK,sill,sill.map(([x,y,z])=>[x*.98,base,z]))
    strip(l6?METAL:PAINT,sill,sill.map(([x,y,z])=>[x*.996,y+.015,z]))
    // A softly rounded mirror housing. Its extremity is exactly .1355 m
    // beyond the nominal body and the mirror centre matches optics.js.
    if(!noHousing){
      const z=-.125*l, y=h*.674
      box(DARK,s*(ax-.064),y-.052,z,.175,.052,.063)
      const contour=(scale,depth,from=0)=>Array.from({length:9},(_,i)=>{
        const a=(i+from)*Math.PI/8
        return [s*(ax+.034+.1015*scale*Math.cos(a)),y+.067*scale*Math.sin(a),z+depth]
      })
      for(const top of [0,8]){
        const rim=contour(1,.032,top),end=contour(.95,.067,top)
        strip(DARK,rim,end)
        strip(top?DARK:PAINT,rim,contour(.77,-.047,top))
        strip(top?DARK:PAINT,contour(.77,-.047,top),contour(.07,-.066,top))
        strip(GLASS,end,contour(0,.061,top))
      }
      box(LED,s*(ax+.075),y-.005,z-.055,.092,.011,.004)
    }
    // Strips wrap round the bumper corners. Each station specifies lateral
    // position, upper edge and lower edge, as fractions of half-width/height.
    const point=(rear,x,y,d)=>{
      const wrap=rear
        ? x<.805?0:x<.91?(x-.805)*.065:.006825+(x-.91)*.35
        : x<.80?0:x<.884?(x-.80)*.08:x<.949?.00672+(x-.884)*.28:.02492+(x-.949)*.82
      return [s*ax*x,h*y,(rear?1:-1)*(l*(.5-wrap)+d)]
    }
    function panel(k,rear,rows,d=.009){
      strip(k,rows.map(([x,y])=>point(rear,x,y,d)),rows.map(([x,,z])=>point(rear,x,z,d)))
    }
    function line(k,rear,rows,size=.012,d=.018){
      panel(k,rear,rows.map(([x,y])=>[x,y+size/2,y-size/2]),d)
    }
    function lens(x,y,radius,wide=1){
      const ring=(size,d)=>Array.from({length:17},(_,i)=>point(false,
        x+Math.cos(i*Math.PI/8)*radius*size*wide/ax,y+Math.sin(i*Math.PI/8)*radius*size/h,d))
      strip(METAL,ring(1,.019),ring(.84,.021))
      strip(LENS,ring(.84,.021),ring(.001,.026))
      strip(LED,ring(.78,.026).slice(1,8),ring(.55,.026).slice(1,8))
    }
    const F=false,R=true
    if(seal){
      // Shark nose, sloping projector housings and twin wave running lights.
      const shark=[[.397,.395,.391],[.53,.44,.389],[.73,.461,.394],[.806,.46,.399],
        [.884,.489,.41],[.949,.508,.424],[.976,.519,.477]]
      panel(LAMP,F,shark)
      line(LED,F,[[.427,.395],[.72,.406],[.806,.41],[.884,.427],[.949,.449],[.97,.489]],.009)
      line(METAL,F,[[.438,.408],[.535,.437],[.74,.455],[.806,.453],[.884,.48]],.006)
      lens(.709,.432,.025,1.22)
      lens(.814,.437,.027,1.13)
      panel(BLACK,F,[[0,.334,.292],[.436,.338,.278],[.565,.356,.264],[.692,.373,.234],
        [.806,.325,.202],[.884,.277,.183],[.949,.228,.209]])
      panel(VENT,F,[[.518,.309,.29],[.688,.349,.256],[.806,.301,.232],[.884,.254,.224]],.015)
      for(const t of [0,.029]){
        line(LED,F,[[.544,.302-t*.45],[.673,.337-t],[.728,.326-t],[.806,.286-t],[.883,.236-t]],.007,.022)
      }
      panel(GRILLE,F,[[0,.23,.114],[.331,.225,.12],[.482,.192,.13],[.71,.144,.137]])
      for(let i=0;i<3;i++)line(BLACK,F,[[0,.154+i*.021],[.432-.026*i,.154+i*.021]],.006)
      line(METAL,F,[[0,.135],[.43,.14],[.646,.161],[.806,.162]],.007)
      // Dual staggered rows of individual drops along the tail.
      panel(BLACK,R,[[0,.565,.503],[.431,.567,.49],[.725,.588,.479],[.80,.588,.487],
        [.884,.603,.51],[.949,.62,.553],[.987,.637,.621]])
      line(TAIL,R,[[0,.539],[.45,.541],[.8,.556],[.884,.57],[.949,.597],[.98,.618]],.011)
      for(let i=0;i<21;i++){
        const x=.454+i*.021, y=.537+.015*(x-.45)/.42+Math.max(0,x-.76)*.126
        const a=Math.min(1,.09*i), b=Math.min(1,.18*i)
        line(TAIL,R,[[x,y+.011],[x+.012,y+.029*a]],.006,.022)
        line(TAIL,R,[[x,y-.012],[x+.012,y-.051*b]],.006,.022)
      }
      line(METAL,R,[[.49,.542],[.795,.554],[.884,.569],[.947,.596]],.004,.024)
      panel(BLACK,R,[[0,.22,.111],[.41,.218,.111],[.80,.195,.113],[.884,.206,.125],
        [.939,.328,.162],[.973,.34,.208]])
      for(let i=0;i<3;i++)box(DARK,s*ax*(.29+.128*i),.213,l/2+.01,.022,.137,.033)
      line(TAIL,R,[[.706,.194],[.80,.197],[.881,.208],[.936,.285]],.013)
      // Compact BYD lettering.
      for(const y of [.401,.424])line(METAL,F,[[.047,y],[.102,y]],.004)
      line(METAL,F,[[.053,.421],[.056,.404],[.099,.404],[.103,.421]],.004)
      line(METAL,F,[[0,.411],[.033,.425]],.004)
      line(METAL,F,[[0,.411],[.002,.399]],.004)
    }else if(et5){
      // Slim swept DRLs separated from the twin vertical projector stack.
      panel(LAMP,F,[[.546,.44,.412],[.644,.468,.419],[.804,.491,.438],
        [.884,.502,.462],[.95,.535,.484],[.977,.544,.537]])
      for(const gap of [0,.014])line(LED,F,[[.572,.438-gap],[.703,.456-gap],[.804,.476-gap],
        [.884,.491-gap],[.949,.519-gap]],.006)
      panel(BLACK,F,[[.783,.364,.182],[.8,.384,.173],[.847,.409,.17],[.884,.405,.184],
        [.915,.38,.203],[.929,.317,.231]],.016)
      lens(.857,.345,.045,.89)
      lens(.857,.283,.039,.98)
      line(METAL,F,[[.804,.252],[.86,.256],[.896,.265]],.006,.026)
      panel(GRILLE,F,[[0,.213,.121],[.516,.213,.121],[.588,.2,.116],[.704,.115,.112]])
      line(BLACK,F,[[0,.121],[.558,.121],[.748,.117],[.89,.156]],.026)
      for(const backFace of [F,R]){
        const y=backFace?.595:.491
        panel(METAL,backFace,[[0,y,y-.012],[.023,y-.003,y-.011],[.044,y-.012,y-.019],[.05,y-.02,y-.03]],.019)
        line(METAL,backFace,[[.002,y-.024],[.023,y-.016],[.045,y-.031]],.006,.022)
      }
      panel(BLACK,R,[[0,.584,.533],[.475,.584,.53],[.805,.579,.505],[.884,.578,.505],
        [.949,.592,.52],[.98,.599,.566]])
      line(TAIL,R,[[0,.553],[.58,.551],[.804,.545],[.884,.543],[.949,.565],[.976,.581]],.014)
      line(LED,R,[[.592,.534],[.804,.526],[.884,.527]],.006)
      panel(BLACK,R,[[0,.26,.107],[.52,.258,.108],[.747,.247,.111],[.804,.235,.122],
        [.884,.224,.146],[.949,.176,.15]])
      line(TAIL,R,[[.573,.20],[.803,.194],[.883,.176]],.009)
      for(const x of [.26,.47,.72])box(DARK,s*ax*x,.218,l/2+.012,.026,.111,.031)
    }else if(l6){
      // Li Auto's continuous floating horizon, rounded corners and low intake.
      const horizon=[[0,.542],[.48,.544],[.804,.549],[.884,.554],[.949,.568],[.974,.602]]
      line(BLACK,F,horizon,.057,.009)
      line(LED,F,horizon,.016,.024)
      line(AMBER,F,[[.949,.566],[.974,.605]],.011,.026)
      panel(BLACK,F,[[.733,.412,.229],[.767,.422,.223],[.804,.423,.222],[.884,.423,.215],
        [.917,.406,.212],[.932,.383,.229]])
      lens(.83,.365,.043,1.24)
      lens(.83,.296,.039,1.29)
      line(METAL,F,[[.753,.249],[.885,.247]],.006,.022)
      panel(BLACK,F,[[0,.248,.109],[.724,.247,.115],[.804,.251,.123],[.884,.253,.136],[.933,.27,.174]])
      panel(VENT,F,[[0,.234,.12],[.624,.234,.12],[.705,.226,.139]],.016)
      for(const x of [.032,.362,.636])box(DARK,s*ax*x,.307,-l/2-.018,.019,.185,.016)
      line(METAL,F,[[0,.11],[.668,.116],[.804,.124],[.884,.142]],.008,.02)
      for(const rearFace of [F,R]){
        const y=rearFace?.65:.602
        line(METAL,rearFace,[[.012,y-.018],[.034,y+.004]],.009)
        line(METAL,rearFace,[[.014,y-.018],[.06,y-.018]],.007)
      }
      const band=[[0,.574],[.804,.574],[.884,.576],[.949,.58],[.983,.59]]
      line(BLACK,R,band,.071,.011)
      line(TAIL,R,band,.013)
      line(LED,R,[[.555,.554],[.804,.556],[.884,.558],[.949,.565]],.006)
      line(RUBBER,R,[[0,.306],[.738,.306],[.804,.326],[.878,.479]],.003)
      panel(DARK,R,[[0,.188,.091],[.804,.19,.091],[.884,.208,.127],[.957,.223,.175]])
      line(TAIL,R,[[.546,.181],[.804,.179],[.884,.19]],.014)
      line(METAL,R,[[0,.13],[.804,.134],[.884,.151]],.009)
    }else{
      // MONA's mirrored T outline and split air dam.
      for(const rearFace of [F,R]){
        const y=rearFace?.526:.414
        const t=rearFace?.056:.047
        panel(LAMP,rearFace,[[.472,y+.023,y-.023],[.508,y+.036,y-.025],
          [.729,y+t+.011,y-.006],[.804,y+t+.047,y-.048],[.884,y+t+.068,y-.052],
          [.936,y+t+.019,y-.007],[.975,y+t+.082,y+.068]])
        panel(LAMP,rearFace,[[.782,y+.06,y-.107],[.804,y+.096,y-.129],
          [.884,y+.109,y-.127],[.925,y+.089,y-.096]],.012)
        const light=rearFace?TAIL:LED
        line(light,rearFace,[[.49,y],[.75,y+.025],[.804,y+.029],[.884,y+.033],[.939,y+.036]],.014,.023)
        if(rearFace){
          for(const d of [.085,-.066])line(TAIL,R,[[.813,y+d],[.878,y+d+.008],[.906,y+d+.017]],.032,.024)
          line(METAL,R,[[.504,y-.011],[.72,y+.013],[.805,y+.015]],.004,.024)
        }else{
          lens(.852,y+.072,.034,1.06)
          lens(.85,y-.029,.038,1.13)
          line(LED,F,[[.82,y-.03],[.881,y-.026]],.015,.029)
        }
        const e=rearFace?.587:.454
        for(const sign of [-1,1])line(rearFace?METAL:BLACK,rearFace,[[0,e],[.058,e+sign*.019]],.009,.021)
      }
      panel(DARK,F,[[0,.207,.119],[.38,.208,.118],[.545,.153,.119],[.805,.159,.119],[.944,.193,.145]])
      panel(GRILLE,F,[[.034,.196,.131],[.373,.193,.132],[.483,.16,.139]],.014)
      panel(BLACK,R,[[0,.227,.121],[.677,.226,.125],[.804,.242,.133],[.884,.257,.152],[.949,.267,.206]])
      line(TAIL,R,[[.667,.176],[.805,.18],[.884,.197]],.021)
    }
    // Boot shut line, bonnet edge and stamped body ridges.
    for(const [a,b] of [[-.50,-.198],[.394,.50]]){
      if(a>0&&l6)continue
      const seams=nodes.filter(t=>t>=a*l&&t<=b*l).map(t=>{
        const [x,y]=hood(t)
        return [s*x,y+.003,t]
      })
      strip(RUBBER,seams,seams.map(([x,y,z])=>[x+s*.004,y,z]))
    }
    if(l6){
      const rail=rows.slice(3,8).map(row=>row[4])
      const edge=rail.map(([x,y,z],i)=>[x,y+([0,.017,.017,.017,0][i]),z])
      const inner=edge.map(([x,y,z])=>[x-s*.049,y,z])
      strip(DARK,rail,edge)
      strip(METAL,edge,inner)
      strip(DARK,inner,rail.map(([x,y,z])=>[x-s*.049,y,z]))
      const [u,v,z]=rows[7][4]
      quad(BLACK,[0,v,z],[u,v,z],[u,v+.025,z+.126],[0,v+.025,z+.126])
      box(TAIL,s*.124,v+.015,z+.126,.248,.014,.007)
    }
  }
  box(DARK,0,.236,0,w*.79,.20,l*.90)

  // Roof sensor pods are kept inside the nominal overall height.
  if(!mona){
    const z=(l6?-.071:seal?-.024:-.033)*l
    function sensor(x,y,half){
      const loop=(a,b,d)=>Array.from({length:17},(_,i)=>{
        const t=i*Math.PI/8
        return [x+half*Math.sin(t)*a,y+b,z+d*Math.cos(t)]
      })
      strip(BLACK,loop(1.09,-.094,.14),loop(1,-.042,.11))
      strip(LENS,loop(1,-.042,.11),loop(.82,-.012,.105))
      strip(BLACK,loop(.82,-.012,.105),loop(.001,0,.002))
    }
    sensor(0,h,l6?.125:.113)
    if(et5)for(const s of [-1,1])sensor(s*ax*.64,h-.039,.063)
  }
  for(const s of [-1,1]){
    const y=h*(s>0?.396:.319)
    box(DARK,0,y,s*(l*.5+.022),.473,.154,.025)
    box(PLATE,0,y,s*(l*.5+.037),.443,.139,.007)
  }
  const result=mesh.build()
  // Recess the end panels by 4 cm: badges, plates and bumper all stay
  // within the simulated footprint, including on shorter hatchbacks.
  const pos=result.attributes.position
  for(let i=0;i<pos.count;i++){
    const z=pos.getZ(i), inset=Math.min(1,Math.max(0,(Math.abs(z)-.444*l)/(.056*l)))
    // Use the same piecewise linear arc for the large bumper polygons and
    // the fine lamp strips. The crease at the plates leaves the label flat.
    const x=Math.abs(pos.getX(i))/ax
    const bow=(Math.max(0,x-.25)*.75 + 3.1*Math.max(0,x-.8))*(z<0?.094:.063)
    const y=pos.getY(i)/h
    const rake=z<0?Math.max(0,y-(l6?.39:.36))*(l6?.13:.16):Math.max(0,y-.43)*.105
    const undercut=Math.max(0,.253-y)*.14
    pos.setZ(i,z-Math.sign(z)*inset*(.0405+bow+rake+undercut))
  }
  return result
}

