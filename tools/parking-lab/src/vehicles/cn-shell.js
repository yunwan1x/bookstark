import * as T from 'three'
import {doorMirrorPose} from '../physics/footprint.js'
import {dmiCurtainPanel} from './sealdmi-side.js'
import {dmiPedestalRows} from './sealdmi-mirror-pedestal.js'
import {mixesDmiHousingNormals} from './stock-dmi-index.js'
import {dmiEnds,dmiDetails,dmiGlass,dmiFlank,dmiDeck,dmiContour,dmiSide,dmiMount,dmiFloor,endSkin,dmiFritU,dmiFritV} from './sealdmi.js'

// Surface IDs follow the shared garage paint shader in cars.js.
// Local -Z points forward. Cross sections are normalized by length and width.
const PAINT=1, GLASS=2, METAL=3, LED=4, TAIL=5, RUBBER=6, DARK=7, PLATE=8
const GRILLE=9, LAMP=10, RIM=11, LENS=12, AMBER=13, VENT=14, BLACK=15

export const plateHeight=id=>id==='l6'?.223:id==='m03'?.201:id==='sealdmi'?.311:.396
export const frontPlateHeight=id=>id==='sealdmi'?.296:.319

function shell(optics){
  const positions=[], surfaces=[], film=[],mounts=[]
  function tri(k,a,b,c){
    positions.push(...a,...b,...c); surfaces.push(k,k,k)
    if(optics)for(const v of [a,b,c]){
      if(v.depth!=null)mounts.push(film.length/2,v.depth,v.angle)
      film.push(v.u||0,v.v||0)
    }
  }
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
    if(optics)g.setAttribute('uv',new T.Uint16BufferAttribute(film,2,true))
    return g
  }
  function shade(g,housingSpans){
    const p=g.attributes.position
    g.computeVertexNormals()
    // Curved highlights on the panels, crisp edges at trim and paint joints.
    // The mirrored half has the opposite winding, so orient normals together.
    const normals=g.attributes.normal, joints=new Map()
    const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
    function jointKey(i){
      const part=surfaces[i]
      // The pigment is underneath the same laminate as the clear pane.
      // Give only the marked upper ceramic strip the neighbouring glass
      // normals. Bare gaskets, pillars and the dark camera stay separate.
      const smoothPart=part===BLACK&&optics&&film[i*2]===dmiFritU&&film[i*2+1]===dmiFritV?GLASS:part
      if(smoothPart!==PAINT&&smoothPart!==GLASS&&smoothPart!==LAMP&&smoothPart!==LENS&&smoothPart!==TAIL)return null
      v.fromBufferAttribute(p,i)
      return smoothPart+'/'+Math.round(v.x*1e5)+'/'+Math.round(v.y*1e5)+'/'+Math.round(v.z*1e5)
    }
    for(let i=0;i<surfaces.length;i++){
      const key=jointKey(i)
      if(key===null)continue
      const j=i-i%3
      a.fromBufferAttribute(p,j+(i+1)%3).sub(v)
      b.fromBufferAttribute(p,j+(i+2)%3).sub(v)
      const weight=a.angleTo(b)
      const n=new T.Vector3().fromBufferAttribute(normals,i)
      const cluster=joints.get(key)||[]
      cluster.push({i,n,weight}); joints.set(key,cluster)
    }
    // Removing a housing must not change any kept angle-weighted normal.
    // Invalidate the optional range metadata before the caller can pool it.
    if(housingSpans?.length&&mixesDmiHousingNormals(housingSpans,joints,jointKey))housingSpans.length=0
    for(const cluster of joints.values())for(const {i,n} of cluster){
      const out=new T.Vector3()
      for(const {n:b,weight} of cluster){
        const dot=n.dot(b)
        if(Math.abs(dot)>.76)out.addScaledVector(b,Math.sign(dot)*weight)
      }
      out.normalize()
      normals.setXYZ(i,out.x,out.y,out.z)
    }
    return g
  }
  return {tri,quad,strip,box,build,shade,positions,surfaces,mounts}
}

export function cnBody({id,w,l,wb,rear,h,suv,track,rearTrack=track,noHousing,separateFrontWipers=false},r,displayMirror=false,housingSpans=null){
  const mesh=shell(id==='sealdmi'), {tri,quad,strip,box}=mesh
  const front=l/2-rear-wb, back=l/2-rear, ax=w/2
  let rightBody
  const seal=id==='seal', et5=id==='et5', l6=id==='l6', mona=id==='m03', dmi=id==='sealdmi'
  const nose=l6?.595:seal?.456:mona?.48:dmi?.457:.483
  const tail=l6?.663:seal?.614:mona?.649:dmi?.626:.643
  const stations = dmi?[
    [-.5,.805,nose],[-.492,.873,.487],[-.47,.944,.522],[-.447,.977,.545],
    [-.422,.991,.557],[-.39,.997,.568],[-.34,1,.58],[-.3,1,.585],
    [-.238,.998,.59],[-.214,.997,.593],[-.168,.995,.6],[-.097,.994,.61],
    [.036,.993,.631],[.155,.995,.65],[.265,1,.665],[.342,1,.668],
    [.406,.992,.664],[.438,.976,.652],[.457,.958,.647],[.476,.931,.643],[.49,.897,.636],[.5,.805,tail]
  ]:[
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
        if(dmi){
          const value=k=>{
            const a=stations[j-1],b=stations[j],left=stations[j-2]||a,right=stations[j+1]||b
            const slope=(q,p)=>(p[k]-q[k])/(p[0]-q[0])
            const mid=(a,b)=>a*b<=0?0:2*a*b/(a+b)
            const delta=slope(a,b)
            const m=left===a?delta:mid(slope(left,a),delta)
            const n=right===b?delta:mid(delta,slope(b,right))
            return a[k]+(v-u)*f*(delta+(1-f)*((m-delta)*(1-f)-(n-delta)*f))
          }
          return [value(1)*ax,value(2)*h]
        }
        return [(x+(q-x)*f)*ax,(y+(p-y)*f)*h]
      }
    }
  }
  const arch=r+(dmi?.048:.034)
  const nodes=stations.map(([z])=>z*l)
  // Resolve the rolled leading edge between the two ends of each crease.
  // The angle of a grazing reflection changes twice as fast as the metal.
  if(dmi)for(let j=1;j<=5;j++){
    const a=stations[j-1][0],b=stations[j][0]
    for(let k=1;k<5;k++)nodes.push((a+(b-a)*k/5)*l)
  }
  for(const c of [front,back]) for(let i=0;i<=40;i++) nodes.push(c+arch*Math.cos(i*Math.PI/40))
  const intervals=dmi?62:8
  for(let i=1;i<intervals;i++)nodes.push(front+arch+(back-front-2*arch)*i/intervals)
  nodes.sort((a,b)=>a-b)
  const base=.16, shoulder=zz=>{const [x,y]=profile(zz);return [x*.908,y,zz]}
  const hood=zz=>{
    const [x,y]=profile(zz)
    if(dmi&&zz<-.2*l){
      // The stamped ribs narrow towards the nose. A gently hollow centre
      // leaves the tops of both wings visible from the low driving eye.
      const t=T.MathUtils.smoothstep(zz/l,-.5,-.214)
      return [x*(.449+.248*t),y+.028+.069*t**1.38,zz]
    }
    return [x*.68,y+.032,zz]
  }
  const mid=zz=>[0,hood(zz)[1]+(dmi&&zz<-.2*l?.004-.009*Math.sin(Math.PI*(-zz/l-.2)/.30):.012),zz]
  for(const s of [-1,1]){
    const side=([x,y,z])=>[s*x,y,z]
    const start=mesh.surfaces.length
    const bodyRows=[]
    let prev
    for (const z of nodes) {
      const [x,y]=profile(z)
      const dist=Math.min(Math.abs(z-front),Math.abs(z-back))
      const gap=dist<=arch+1e-6
      const bottom=gap?r+Math.sqrt(Math.max(0,arch*arch-dist*dist)):base
      const shellY=dmi?.5*(bottom+.01+y-.189+Math.hypot(bottom+.01-y+.189,.031)):
        Math.max(bottom+.01,y-.14)
      const belly=Math.sin(Math.PI*T.MathUtils.clamp((z-front-arch)/(back-front-2*arch),0,1))
      const sill=Math.max(base+.12,bottom),curve=shellY-sill
      const sec=(dmi?[...dmiFlank({x,y,z,base,sill,shellY,front,back,arch,l,h}),shoulder(z),hood(z),mid(z)]:[
        [x*.90,base,z],[x*.971,base+.032,z],[x*.973,base+.105,z],
        [x*.996,sill,z],[x*.992-.005*belly,sill+.17*curve,z],
        [x*.985-.009*belly,sill+.35*curve,z],[x*.988-.01*belly,sill+.49*curve,z],
        [x*.995-.006*belly,sill+.72*curve,z],[x*.999,sill+.91*curve,z],
        [x,shellY,z],[x*.997,y-.102,z],[x*.986,y-.07,z],[x*.964,y-.034,z],[x*.939,y-.011,z],
        shoulder(z),hood(z),mid(z)
      ]).map(side)
      if(dmi)bodyRows.push(sec)
      if (prev){
        if(!gap || !prev.gap){
          strip(DARK,prev.sec.slice(0,2),sec.slice(0,2))
          if(dmi&&prev.sec[0][2]<-.424*l)dmiCurtainPanel(s,h,l,quad,prev.sec.slice(1,4),sec.slice(1,4))
          else strip(PAINT,prev.sec.slice(1,4),sec.slice(1,4))
          if(dmi){
            // Leave the rear valance open towards the suspension. The
            // centre tunnel and the bellied floor are separate surfaces.
            const lip=([x,y,z])=>[z>back?s*ax*.75:0,y+(z>back?.045:0),z]
            quad(DARK,prev.sec[0],sec[0],lip(sec[0]),lip(prev.sec[0]))
          }
        } else {
          const inner=p=>[p[0]*.74,p[1],p[2]]
          quad(DARK,prev.sec[3],sec[3],inner(sec[3]),inner(prev.sec[3]))
          if(dmi){
            const well=p=>[s*ax*.66,base,p[2]]
            quad(DARK,inner(prev.sec[3]),inner(sec[3]),well(sec[3]),well(prev.sec[3]))
          }
          const edge=p=>{
            const c=Math.abs(p[2]-front)<Math.abs(p[2]-back)?front:back
            const u=(p[2]-c)/arch,v=(p[1]-r)/arch
            const band=(d,dx)=>[p[0]+s*dx,p[1]+v*d,p[2]+d*u]
            const width=suv?.032:.021
            return [band(0,-.003),band(.003,.0026),band(.009,.0038),
              band(width-.004,.0034),band(width,.0018),band(width+.004,-.001)]
          }
          strip(suv?RUBBER:PAINT,edge(prev.sec[3]),edge(sec[3]))
        }
        if(dmi){
          if(prev.sec[0][2]<-.424*l)dmiCurtainPanel(s,h,l,quad,prev.sec.slice(3,-2),sec.slice(3,-2))
          else strip(PAINT,prev.sec.slice(3,-2),sec.slice(3,-2))
          strip(PAINT,dmiDeck(prev.sec,l),dmiDeck(sec,l))
        }else strip(PAINT,prev.sec.slice(3),sec.slice(3))
      }
      if(z===nodes[0] || z===nodes.at(-1)){
        // A strip following the bumper turns gradually around the number
        // plate. A single vertex fan stretched the upper wing highlights
        // from both headlamps all the way to the centre of the valance.
        const end=sec.length-3
        const rim=sec[end],crease=sec[end+1],centre=sec[end+2]
        const crown=crease[0]/rim[0]
        let before
        for(let j=0;j<=end;j++){
          const [sx,sy]=sec[j]
          const height=T.MathUtils.smoothstep((sy-base)/(rim[1]-base),.62,1)
          const cols=z>0?[0,.17,ax*.25/Math.abs(sx),.388,.456,.52,.658,crown,.854,.942,1]:
            [0,.17,ax*.25/Math.abs(sx),.52,.658,crown,.854,.942,1]
          if(dmi)cols.sort((a,b)=>a-b)
          const row=cols.map(t=>{
            const top=t<crown?T.MathUtils.lerp(centre[1],crease[1],t/crown)
              :T.MathUtils.lerp(crease[1],rim[1],(t-crown)/(1-crown))
            return [t*sx,sy+(top-rim[1])*height,z]
          })
          if(before&&(l6||dmi)&&z>0){
            // Trace the return below the light and the rolled edge above
            // the bumper even where there is no longitudinal body station.
            for(const f of dmi?[.25,.285,.311,.335,.365,.386,.44,.49,.53,.57,.611]:[.317,.373,.432,.502,.53]){
              const low=before[0][1],high=row[0][1]
              if(f*h<=low+.006||f*h>=high-.006)continue
              const t=(f*h-low)/(high-low)
              const belt=before.map((p,k)=>p.map((v,m)=>v+t*(row[k][m]-v)))
              strip(PAINT,before,belt)
              before=belt
            }
          }
          if(before)strip(PAINT,before,row)
          before=row
        }
      }
      prev={sec,gap}
    }
    if(dmi&&s>0)rightBody=[start,mesh.surfaces.length]
    const fit=dmi?endSkin(mesh.positions,mesh.surfaces,start,s,ax,h,l):null
    // Upper greenhouse: shared vertices keep the body, roof and glazing flush.

    let middle=.021
    const rows=[]
    const deckY=(x,z)=>{
      const [rim,low]=shoulder(z),[ridge,bend]=hood(z),[,centre]=mid(z)
      return x<ridge?T.MathUtils.lerp(centre,bend,x/ridge):
        T.MathUtils.lerp(bend,low,(x-ridge)/(rim-ridge))
    }
    if(dmi)dmiGlass({strip,quad,shoulder,s,w,h,l,deckY,separateFrontWipers})
    else{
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
      middle=overhead[4][0]
      let prior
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
          const pane=([a,b])=>[a,...[.19,.44,.7,.88].map(t=>[
            a[0]+(b[0]-a[0])*t+s*(b[1]-a[1])*.019*Math.sin(t*Math.PI),
            a[1]+(b[1]-a[1])*t,a[2]]),b]
          const a=pane(prior),b=pane(row)
          if(i===7&&(et5||mona)){
            // Divide the rear quarter along the actual edge of the aperture.
            // The ET5 sweeps up to a point; the M03 returns to a black plinth.
            // Both sides share every vertex with the adjacent sheet metal.
            const extent=et5?[.18,.66,.96,.74,.48,.18]:[.94,.83,.634,.437,.286,.102]
            const seam=amount=>a.map((v,j)=>v.map((x,n)=>x+(b[j][n]-x)*(extent[j]+amount)))
            const bead=seam(-.023),ridge=seam(.018),outer=seam(.032)
            strip(GLASS,a,bead)
            strip(BLACK,bead,ridge)
            strip(et5?METAL:DARK,ridge,outer)
            strip(PAINT,outer,b)
          }else strip(k,a,b)
          strip(l6?BLACK:PAINT,prior.slice(1,5),row.slice(1,5))
          // Compound-curved backlight. Keep the same top and bottom edges
          // as the painted surround, with a slight crown between the rails.
          if(i>=6){
            const glassAt=(r,t)=>{
              const a=r[4],b=r[6]
              const w=t*(2-t)
              // The tangent across the centreline is horizontal. The crown
              // spans both halves of the glass and meets the spoiler and
              // roof along the same vertices. Row 5 joins a straight panel.
              if(r===rows[5]){
                const k=t<.5?4:5
                return r[k].map((x,j)=>T.MathUtils.lerp(x,r[k+1][j],2*t-k+4))
              }
              return [a[0]*(1-t),T.MathUtils.lerp(a[1],b[1],w),T.MathUtils.lerp(a[2],b[2],w)]
            }
            const shape=(v,trim=0)=>Array.from({length:15},(_,j)=>{
              const t=j/14
              const a=glassAt(prior,t),b=glassAt(row,t)
              const [x,y,z]=a.map((x,k)=>T.MathUtils.lerp(x,b[k],v))
              const bow=(l6?i===8?.018:0:i===7||i===8?.025:0)
                *Math.sin((l6?v:(i-7+v)*.5)*Math.PI)*t*(2-t)
              return [x,y+bow*(l6?.43:1)+trim,z+bow*(l6?1:.68)+trim]
            })
            let before=shape(0)
            const pane=i===8||i===7&&!l6
            for(const u of pane?[.15,.32,.5,.69,.83,.932,.975,1]:[1]){
              const next=shape(u)
              if(pane&&!(i===8&&u>.95)){
                strip(BLACK,before.slice(0,2),next.slice(0,2))
                strip(GLASS,before.slice(1),next.slice(1))
              }else strip(i===9?PAINT:BLACK,before,next)
              before=next
            }
            if(i===8)strip(RUBBER,shape(.994,.0015),shape(1,.003))
          }else strip(i===1?PAINT:i>=4?BLACK:GLASS,prior.slice(4),row.slice(4))
          const offset=(p,oy,ox)=>[p[0]+s*ox,p[1]+oy,p[2]]
          if(i>=2&&i<=(l6?8:7)){
            const end=i===7?(et5?.19:mona?.946:1):1
            const at=(j,t)=>prior[j].map((x,n)=>x+(row[j][n]-x)*t)
            const lip=mona&&i===7?.019:.015
            quad(seal||et5?METAL:BLACK,offset(prior[0],0,.002),offset(at(0,end),0,.002),offset(at(0,end),lip,.002),offset(prior[0],lip,.002))
            const cap=at(1,i===7&&et5?.19:i===7&&mona?.12:1)
            quad(DARK,offset(prior[1],0,.004),offset(cap,0,.004),offset(cap,-.018,.012),offset(prior[1],-.018,.012))
            if(et5)quad(METAL,offset(prior[1],0,.005),offset(cap,0,.005),offset(cap,.011,.002),offset(prior[1],.011,.002))
          }
        }
        prior=row; rows.push(row)
      })
      for(const i of [4,6]){
        const [a,b]=rows[i], width=i===4?.108:.047
        const post=(t,d)=>[a[0]+(b[0]-a[0])*t+s*(.012+.011*Math.sin(t*Math.PI)),a[1]+(b[1]-a[1])*t,a[2]+d]
        for(let j=0;j<6;j++){
          const t=j/6,v=(j+1)/6
          quad(BLACK,post(t,-width/2),post(v,-width/2),post(v,width/2),post(t,width/2))
          quad(DARK,post(t,-.004),post(v,-.004),post(v,.004),post(t,.004))
        }
      }
      // Narrow nonreflective cowl trim under the windscreen.
      const low=rows[1].slice(4)
      const wiper=low.map(([x,y,z],i)=>[x,y+.015,z-.008])
      strip(DARK,wiper,wiper.map(([x,y,z],i)=>[x,y+.033,z+.044]))
      const glazed=rows[3].slice(4)
      strip(DARK,glazed,glazed.map(([x,y,z])=>[x,y+.004,z+.013]))
    }
    if(dmi)dmiDetails({s,profile,strip,front,back,arch,ax,l,h,bodyRows})
    else{
      for (const f of [-.143,middle,l6?.235:.216]){
        const z=f*l, [x,y]=profile(z), line=[
          [x*.913,y,z],[x*.943,y-.011,z],[x*.968,y-.034,z],[x*.99,y-.070,z],
          [Math.min(ax,x+.002),y-.108,z],[Math.min(ax,x+.002),y-.14,z],[x*.997,.48,z-.022],[x*.998,.27,z-.044]
        ].map(side)
        strip(RUBBER,line,line.map(([x,y,z])=>[x,y,z+.005]))
        if(f>0){
          // Flush door pull with a recessed perimeter and return lip.
          // The outer contour follows the local beltline, including its slope.
          let prior
          for(const [W,H,d,finish] of [[.088,.016,-.012],[.087,.015,.0009,BLACK],
            [.084,.014,.0012,RUBBER],[.079,.012,.0013,DARK],[.076,.011,.0022,METAL],
            [.074,.009,.0026,PAINT],[.027,.004,.0027,PAINT],[.0001,.0001,.0027,PAINT]]){
            const ring=[]
            for(let j=0;j<=36;j++){
              const a=j*Math.PI/18,c=Math.cos(a),k=Math.sin(a)
              const dz=z-.142+W*Math.sign(c)*Math.pow(Math.abs(c),.54)
              const [u,v]=profile(dz)
              const lift=H*Math.sign(k)*Math.pow(Math.abs(k),.58)
              const indent=.0022+lift*.066
              ring.push([s*Math.min(ax,u-indent+d),v-.116+lift,dz])
            }
            if(prior)strip(finish,prior,ring)
            prior=ring
          }
        }
      }
      // The rocker spans the free space between the front and rear arches.
      const skirt=[[front+arch,.19],[front+arch+.16,.222],[back-arch-.22,l6?.224:.253],[back-arch,.304]]
      const sill=skirt.map(([z,y])=>side([profile(z)[0]*.99,y,z]))
      strip(BLACK,sill,sill.map(([x,y,z])=>[x*.98,base,z]))
      strip(l6?METAL:PAINT,sill,sill.map(([x,y,z])=>[x*.996,y+.015,z]))
    }
    // A softly rounded mirror housing. Its extremity is exactly .1355 m
    // beyond the nominal body and the mirror centre matches optics.js.
    if(!noHousing){
      const start=mesh.surfaces.length
      const {y,z}=doorMirrorPose({id,l,h})
      if(!dmi)box(DARK,s*(ax-.064),y-.052,z,.175,.052,.063)
      else {
        let before
        for(const ring of dmiPedestalRows(ax,s,{y,z})){
          const row=[...ring,ring[0]]
          if(before)strip(BLACK,before,row)
          before=row
        }
      }
      const contour=(scale,depth,from=0)=>Array.from({length:21},(_,i)=>{
        const a=(i+from)*Math.PI/20
        const round=v=>Math.sign(v)*Math.abs(v)**(dmi?.86:.714)
        const dx=round(Math.cos(a)),dy=round(Math.sin(a))
        if(dmi){
          const v=scale*dy
          const tilt=.016*dx*scale
          const b=depth<0?1.87:1.086
          // Change only the turntable's passive rear rim. Sweep gradually
          // after the painted nose so the deepest rings stay ordered and
          // the unchanged repeater stays on the original forward surface.
          const tail=displayMirror?.84*Math.max(0,depth-.006)*dx*scale:0
          return [s*(ax+.034+.1015*scale*dx),y+v*(v>0?.078:.057)-.008*dx*scale,
            z+b*depth-tilt-(.003+.18*depth)*dx*scale+tail]
        }
        return [s*(ax+.034+.1015*scale*dx),y+.067*scale*dy*(.95+.05*dx),
          z+depth-.017*dx*scale*(1-Math.abs(depth)/.067)]
      })
      for(const top of [0,20]){
        const casing=top?DARK:PAINT
        // The painted upper cap rounds back into a narrow seal on the
        // turntable. Both halves use the same rounded edge, so the painted
        // top and dark underside meet without a break or a thick dark cap.
        const tail=dmi&&displayMirror
          ? [[.975,.047,casing],[.939,.056,casing],[.9,.064,casing]]
          : [[.982,.054,DARK],[.955,.064,DARK],[.91,.067,DARK]]
        let before
        for(const [scale,depth,material] of [[.001,-.066],[.43,-.063,casing],[.65,-.055,casing],
          [.817,-.04,casing],[.934,-.019,casing],[.99,.005,casing],[1,.026,casing],
          [.996,.035,casing],...tail,
          [.88,.065,BLACK],[.862,.058,DARK],[.841,.057,BLACK],[.53,.062,GLASS],[.001,.064,GLASS]]){
          const row=contour(scale,depth,top)
          if(before)strip(material,before,row)
          before=row
        }
      }
      if(dmi){
        // The outboard strip is the turn repeater, not the casing, camera or
        // mirror glass. A reserved UV on this otherwise untextured chrome
        // keeps the existing shape and off-state finish, without another draw.
        const seam=dy=>[[.416,-.129],[.454,-.127],[.541,-.114],[.69,-.097],[.824,-.072],
          [.928,-.041],[.983,-.011],[.998,-.002]].map(([u,d])=>{
            const p=[s*(ax+.034+u*.1015),y+dy-.008*u,z+d-.016*u]
            p.u=65535;p.v=0
            return p
          })
        strip(METAL,seam(.0025),seam(-.0033))
      }else box(LED,s*(ax+.075),y-.005,z-.055,.092,.011,.004)
      housingSpans?.push([start,mesh.surfaces.length])
    }
    // Strips wrap round the bumper corners. Each station specifies lateral
    // position, upper edge and lower edge, as fractions of half-width/height.
    const shoulderAt=dmi?dmiSide(bodyRows,s,ax):null
    const point=(rear,x,y,d)=>{
      const wrap=rear
        ? x<.805?0:x<.91?(x-.805)*.065:.006825+(x-.91)*.35
        : x<.80?0:x<.884?(x-.80)*.08:x<.949?.00672+(x-.884)*.28:.02492+(x-.949)*.82
      const end=fit?.(rear,x,y)||l*(.5-wrap)
      const sign=rear?1:-1
      if(!dmi)return [s*ax*x,h*y,sign*(end+d)]
      // The wing is invisible to a frontal projection past its tangent.
      // Blend the end projection into the flank over the whole corner.
      // A discrete switch creates a shelf beneath the projector lens.
      const t=T.MathUtils.clamp((x-.798)/((rear?.972:.96)-.798),0,1)
      const reach=l*(rear?.498-.114*t**2.49:.495-.127*t**2.61)
      const p=[s*ax*x,h*y,sign*end]
      if(x>.77&&y>(rear?.48:.413)){
        const a=T.MathUtils.smoothstep(x,.77,.902)
        const b=T.MathUtils.smoothstep(end-reach,-.028,.064)
        const corner=shoulderAt(sign*reach,h*y,0)
        p[0]+=(corner[0]-p[0])*a*b
        p[2]+=(corner[2]-p[2])*a*b
      }
      p.depth=d
      p.angle=T.MathUtils.smoothstep(x,.685,.973)*1.393
      return p
    }
    function panel(k,rear,rows,d=.009){
      if(k===LAMP||k===VENT){
        let last
        for(const [q,dist,part] of [[-.061,-.005],[0,-.002,DARK],[.042,.007,BLACK],
          [.087,.006,k===LAMP?METAL:DARK],[.126,-.001,BLACK],[.371,.001,k],[.665,.0004,k],
          [.91,-.001,k],[.948,.004,BLACK],[1,.0008,DARK],[1.064,-.005,BLACK]]){
          const row=rows.map(([x,y,z])=>point(rear,x,y+(z-y)*q,d+dist))
          if(last)strip(part,last,row)
          last=row
        }
      }else strip(k,rows.map(([x,y])=>point(rear,x,y,d)),rows.map(([x,,z])=>point(rear,x,z,d)))
    }
    function line(k,rear,rows,size=.012,d=.018){
      panel(k,rear,rows.map(([x,y])=>[x,y+size/2,y-size/2]),d)
    }
    // A rolled clear outer cover, a smoked reflector and a separate
    // illuminated guide. The same x stations are used on all layers so
    // the tight radii at the sides cannot cut a hole through the lamp.
    function backLamp(rows){
      let last
      for(const [f,d,part] of [[-.025,.001],[.008,.007,DARK],[.039,.014,BLACK],
        [.099,.018,LAMP],[.22,.021,LAMP],[.43,.023,LAMP],[.65,.022,LAMP],
        [.79,.02,LAMP],[.896,.017,LAMP],[.972,.011,BLACK],[1.015,.002,DARK]]){
        const next=rows.map(([x,a,b])=>point(true,x,T.MathUtils.lerp(a,b,f),d))
        if(last)strip(part,last,next)
        last=next
      }
    }
    function lightGuide(rows,height=.012){
      let last
      for(const [q,d,k] of [[.91,.022],[.72,.024,BLACK],[.43,.026,TAIL],[.08,.027,TAIL],
        [-.33,.026,TAIL],[-.62,.024,TAIL],[-.89,.022,BLACK]]){
        const next=rows.map(([x,y,r=1])=>point(true,x,y+height*r*q,d+(mona?.003:0)))
        if(last)strip(k,last,next)
        last=next
      }
    }
    function lens(x,y,radius,wide=1){
      const ring=(size,d)=>Array.from({length:25},(_,i)=>point(false,
        x+Math.cos(i*Math.PI/12)*radius*size*wide/ax,y+Math.sin(i*Math.PI/12)*radius*size/h,d))
      let last
      for(const [size,depth,finish] of [[1.14,.008],[1.04,.017,BLACK],[.963,.021,METAL],
          [.886,.021,BLACK],[.838,.017,METAL],[.717,.015,LAMP],[.666,.011,BLACK],
          [.585,.014,LENS],[.49,.016,LENS],[.317,.018,LENS],[.001,.019,LENS]]){
        const next=ring(size,depth)
        if(last)strip(finish,last,next)
        last=next
      }
      strip(LED,ring(.785,.0192).slice(3,10),ring(.682,.0185).slice(3,10))
    }
    const F=false,R=true
    if(dmi){
      dmiEnds({s,ax,h,l,sideAt:shoulderAt,line,panel,point,strip,lightGuide})
    }else if(seal){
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
      backLamp([[0,.565,.503],[.431,.567,.49],[.725,.588,.479],[.805,.588,.487],
        [.884,.603,.51],[.91,.611,.526],[.949,.62,.553],[.977,.634,.61]])
      lightGuide([[0,.539],[.431,.541],[.725,.55],[.805,.556],[.884,.57],[.91,.579],[.949,.597],[.974,.621,.31]],.009)
      for(let i=0;i<21;i++){
        const x=.454+i*.021, y=.537+.015*(x-.45)/.42+Math.max(0,x-.76)*.126
        const a=Math.min(1,.09*i), b=Math.min(1,.18*i)
        line(TAIL,R,[[x,y+.011],[x+.012,y+.029*a]],.006,.026)
        line(TAIL,R,[[x,y-.012],[x+.012,y-.051*b]],.006,.026)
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
        const y=backFace?.632:.491
        panel(METAL,backFace,[[0,y,y-.012],[.023,y-.003,y-.011],[.044,y-.012,y-.019],[.05,y-.02,y-.03]],.019)
        line(METAL,backFace,[[.002,y-.024],[.023,y-.016],[.045,y-.031]],.006,.022)
      }
      backLamp([[0,.579,.532],[.25,.579,.531],[.481,.578,.528],[.719,.581,.517],
        [.805,.582,.515],[.884,.583,.516],[.91,.587,.525],[.944,.597,.545],[.966,.598,.57],[.98,.598,.591]])
      lightGuide([[0,.555],[.25,.555],[.481,.554],[.719,.554],[.805,.555],
        [.884,.556],[.91,.56],[.944,.57],[.966,.582,.73],[.979,.593,.2]],.011)
      line(LED,R,[[.586,.537],[.719,.534],[.805,.532],[.884,.533],[.91,.539]],.005,.025)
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
      backLamp([[0,.601,.531],[.25,.601,.531],[.57,.601,.53],[.703,.601,.53],[.805,.602,.531],
        [.884,.603,.535],[.91,.606,.542],[.94,.61,.553],[.96,.612,.581],[.971,.613,.609]])
      lightGuide([[0,.576],[.25,.576],[.57,.576],[.703,.576],[.805,.577],[.884,.578],
        [.91,.58],[.934,.584,.36]],.009)
      line(LED,R,[[.595,.551],[.703,.551],[.805,.553],[.884,.555]],.003,.024)
      panel(DARK,R,[[0,.188,.091],[.804,.19,.091],[.884,.208,.127],[.957,.223,.175]])
      line(TAIL,R,[[.546,.181],[.804,.179],[.884,.19]],.014)
      line(METAL,R,[[0,.13],[.804,.134],[.884,.151]],.009)
    }else{
      // MONA's mirrored T outline and split air dam.
      for(const rearFace of [F,R]){
        const y=rearFace?.526:.414
        const t=rearFace?.056:.047
        if(rearFace){
          backLamp([[.452,.536,.519],[.461,.55,.506],[.48,.555,.502],[.53,.557,.505],
            [.675,.575,.512],[.722,.59,.51],[.749,.607,.499],[.764,.623,.466],
            [.781,.635,.427],[.805,.644,.414],[.829,.647,.413],[.887,.651,.416],
            [.91,.653,.42],[.936,.657,.429],[.944,.659,.444],[.949,.659,.548],
            [.961,.657,.584],[.973,.653,.624],[.977,.648,.643]])
          lightGuide([[.462,.528,.39],[.48,.528],[.53,.531],[.675,.543],[.722,.546],
            [.764,.55],[.805,.551],[.829,.552],[.887,.554],[.91,.555],[.943,.558,.57]],.012)
          lightGuide([[.795,.603,.32],[.816,.609],[.871,.616],[.91,.62],[.935,.626,.48]],.018)
          lightGuide([[.798,.454,.45],[.815,.454],[.875,.459],[.91,.469],[.925,.479,.34]],.023)
          line(METAL,R,[[.474,.516],[.53,.518],[.675,.528],[.722,.532],[.764,.535],[.805,.537]],.003,.025)
        }else{
          panel(LAMP,F,[[.472,y+.023,y-.023],[.508,y+.036,y-.025],
            [.729,y+t+.011,y-.006],[.804,y+t+.047,y-.048],[.884,y+t+.068,y-.052],
            [.936,y+t+.019,y-.007],[.975,y+t+.082,y+.068]])
          panel(LAMP,F,[[.782,y+.06,y-.107],[.804,y+.096,y-.129],
            [.884,y+.109,y-.127],[.925,y+.089,y-.096]],.012)
          line(LED,F,[[.49,y],[.75,y+.025],[.804,y+.029],[.884,y+.033],[.939,y+.036]],.014,.023)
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
    // The tailgate crosses the light cover. Follow its curved glass
    // before turning in around the lower corners of the stamped recess.
    const seams=dmi?[
      [.643,.655],[.641,.638],[.641,.625],[.642,.619,.014],[.644,.606,.024],
      [.646,.592,.029],[.646,.579,.027],[.647,.551,.025],[.647,.524,.019],
      [.646,.51,.016],[.645,.49,.014],[.643,.464],[.639,.444],[.635,.427],
      [.626,.403],[.616,.385],[.602,.368],[.588,.356],[.567,.344],[.544,.338],
      [.521,.335],[.482,.334],[.25,.334],[0,.334]
    ]:l6?
      [[.63,.677],[.702,.612],[.704,.602,.017],[.706,.593,.022],[.707,.576,.028],
       [.71,.55,.023],[.712,.532,.015],[.728,.515],[.739,.503],[.741,.477],[.736,.432],[.731,.391],
       [.72,.362],[.701,.343],[.666,.332],[.611,.327],[.25,.325],[0,.325]]:
      et5?[[.698,.645],[.722,.581,.014],[.722,.554,.028],[.72,.519,.014],[.716,.498],
       [.715,.355],[.704,.33],[.681,.318],[.641,.312],[.25,.31],[0,.31]]:
      mona?[[.705,.664],[.716,.599],[.719,.58,.02],[.727,.547,.03],[.728,.512,.021],
       [.723,.503],[.669,.486],[.52,.458],[.25,.451],[0,.448]]:
      [[.636,.623],[.66,.588,.017],[.666,.557,.028],[.667,.486,.013],[.645,.368],
       [.623,.309],[.60,.295],[.53,.288],[.25,.286],[0,.286]]
    const edge=offset=>seams.map(([x,y,d=dmi?.008:.0035],i)=>{
      const [a,b]=seams[Math.max(0,i-1)],[c,e]=seams[Math.min(seams.length-1,i+1)]
      const angle=Math.atan2((e-b)*h,(c-a)*ax)
      return point(true,x-Math.sin(angle)*offset/ax,y+Math.cos(angle)*offset/h,d)
    })
    strip(RUBBER,edge(-.0022),edge(.0022))
    strip(DARK,edge(.0022),edge(.0036))
    // The M03 and pre-facelift L6 have bumper-mounted plates. The ET5
    // has a wider, high mounting pocket with a raised upper return.
    // On the DM-i these points follow the bumper before the final lift.
    const py=dmi?.224:plateHeight(id)
    const upper=py+.102/h,bottomEdge=py-.093/h
    const width=(et5?.357:.304)/ax
    const recess=[[0,upper,bottomEdge],[.25/ax,upper,bottomEdge],[width-.024,upper-.016,bottomEdge+.006],
                  [width,upper-.048,bottomEdge+.014]]
    panel(mona||l6||dmi?BLACK:DARK,R,recess,.013)
    const lip=recess.map(([x,a])=>[x,a])
    line(DARK,R,lip,.013,.022)
    line(PAINT,R,lip.map(([x,a])=>[x,a+.010]),.007,.021)
    if(et5||seal){
      const flange=[[0,upper+.021],[.25/ax,upper+.021],[width+.054,upper+.005],[width+.143,bottomEdge+.001]]
      line(PAINT,R,flange,.016,.012)
    }
    // Boot shut line, bonnet edge and stamped body ridges.
    for(const [a,b] of [[-.50,-.198],[.394,.50]]){
      if(a>0&&l6)continue
      const seams=nodes.filter(t=>t>=a*l&&t<=b*l).map(t=>{
        const [x,y]=hood(t)
        if(dmi&&a<0){
          const lift=T.MathUtils.smoothstep(-t/l,.334,.5)
          return [s*(x-.004*lift),y+.0017,t]
        }
        return [s*x,y+.003,t]
      })
      if(dmi&&a<0){
        const join=[point(false,.352,.461,.006),point(false,.355,.468,.006),point(false,.356,.474,.004)]
        strip(RUBBER,[...join,...seams],[point(false,.355,.461,.006),point(false,.358,.468,.006),
          point(false,.359,.474,.004),...seams.map(([x,y,z])=>[x+s*.0023,y,z])])
      }else if(!dmi)strip(RUBBER,seams,seams.map(([x,y,z])=>[x+s*.004,y,z]))
      else{
        const top=dx=>[.417,.431,.438,.449,.457,.466,.476,.484,.49,.494,.5].map(u=>{
          const x=(.659-.016*T.MathUtils.smoothstep(u,.417,.5))*ax+dx
          return [s*x,deckY(x,u*l)+.002,u*l]
        })
        strip(RUBBER,top(-.002),top(.002))
      }
    }
    if(l6){
      const rail=rows.slice(3,8).map(row=>row[4])
      const edge=rail.map(([x,y,z],i)=>[x,y+([.0015,.017,.017,.017,.0015][i]),z])
      const inner=edge.map(([x,y,z])=>[x-s*.049,y,z])
      strip(DARK,rail,edge)
      strip(METAL,edge,inner)
      strip(DARK,inner,rail.map(([x,y,z])=>[x-s*.049,y,z]))
      const [u,v,z]=rows[7][4]
      quad(BLACK,[0,v,z],[u,v,z],[u,v+.025,z+.126],[0,v+.025,z+.126])
      box(TAIL,s*.124,v+.015,z+.126,.248,.014,.007)
    }
  }
  const floorStart=mesh.surfaces.length
  if(dmi)dmiFloor({front,back,strip,quad,box})
  else box(DARK,0,.236,0,w*.79,.20,l*.90)
  const floorEnd=mesh.surfaces.length

  // Roof sensor pods are kept inside the nominal overall height.
  if(!mona&&!dmi){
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
  const plateStart=mesh.surfaces.length
  for(const s of [-1,1]){
    const y=h*(s>0?plateHeight(id):frontPlateHeight(id))
    if(dmi){
      // The plate rests on a thin flat bezel. Only the narrower foot
      // plugs into the bumper. Keep the full assembly out of the curved
      // intake deformation or the bezel masks the ends of the slats.
      box(BLACK,0,y,s*(l*.5-.038),.429,.13,.058)
      box(DARK,0,y,s*(l*.5-.011),.492,.151,.008)
      const label=dz=>Array.from({length:20},(_,j)=>{
        const theta=(Math.floor(j/5)+(j%5)/4)*Math.PI/2
        return [(j<5||j>=15?.23:-.23)+.01*Math.cos(theta),y+(j<10?.06:-.06)+.01*Math.sin(theta),s*(l*.5+dz)]
      })
      const a=label(.0335),b=label(.0405)
      strip(PLATE,[...a,a[0]],[...b,b[0]])
      for(const line of [a,b])for(let j=0;j<line.length;j++)
        tri(PLATE,[0,y,line[j][2]],line[j],line[(j+1)%line.length])
    }else{
      box(DARK,0,y,s*(l*.5+.020),.473,.154,.025)
      box(PLATE,0,y,s*(l*.5+.037),.443,.139,.007)
    }
  }
  const result=mesh.build()
  // Recess the end panels by 4 cm: badges, plates and bumper all stay
  // within the simulated footprint, including on shorter hatchbacks.
  const pos=result.attributes.position
  for(let i=0;i<pos.count;i++){
    if(dmi&&i>=plateStart&&result.attributes.surface.getX(i)!==PLATE)continue
    const z=pos.getZ(i), inset=Math.min(1,Math.max(0,(Math.abs(z)-.444*l)/(.056*l)))
    // Use the same piecewise linear arc for the large bumper polygons and
    // the fine lamp strips. The crease at the plates leaves the label flat.
    const x=Math.abs(pos.getX(i))/ax
    const bow=(Math.max(0,x-.25)*.75 + 3.1*Math.max(0,x-.8))*(z<0?.094:.063)
    const y=pos.getY(i)/h
    const rake=z<0?Math.max(0,y-(l6?.39:.36))*(l6?.13:.16):Math.max(0,y-.43)*.105
    const undercut=Math.max(0,.253-y)*.14
    // Roll the tailgate out from under the light, back into the recess
    // and out over the sill. The plate itself must stay completely flat.
    const part=result.attributes.surface.getX(i)
    const bead=(a,b)=>Math.exp(-(((y-a)/b)**2))
    const rear=z>0&&part!==PLATE&&inset>0
    const relief=rear&&!dmi?(.023*bead(l6?.503:.491,.028)+.021*bead(l6?.317:.286,.033)
      -.014*bead(.379,.083)-.016*bead(.537,.021)+.009*bead(.622,.03))
      *(1-.45*x)*(1-T.MathUtils.smoothstep(x,.748,.97)):0
    const flat=part===PLATE
    pos.setZ(i,z-Math.sign(z)*inset*(.0405+(flat?0:bow+rake+undercut-relief)))
    if(dmi&&(i<floorStart||i>=floorEnd))dmiContour(pos,i,part,ax,h,l)
    // A swept nose drops below the belt line towards the headlights.
    // Carry the lights, brightwork and side returns with the sheet metal.
    // The shoulder at the foot of the windscreen and the undertray stay put.
    if((l6||seal)&&z<-.223*l&&y>.26){
      const t=Math.min(1,(-z/l-.223)/.247),v=Math.min(1,(y-.26)/.365)
      const drop=(l6?.096:.037)*t*t*(3-2*t)*v*v*(3-2*v)
      pos.setY(i,(y-drop)*h)
    }
  }
  if(dmi)dmiMount(pos,mesh.surfaces,rightBody,mesh.mounts)
  // Compute the angle-weighted vertex normals on the finished surface.
  // The inset and the sweep rotate the tangents of every panel and lens.
  return mesh.shade(result,housingSpans)
}

