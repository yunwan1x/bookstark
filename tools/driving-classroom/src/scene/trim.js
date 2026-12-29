import * as T from 'three'

// Local body frame, millimetres. Based on sections of the actual Cabin,
// not screen-space silhouettes. Merge by finish for both the offline shot
// and the live view so the extra interior parts cost only a few draw calls.
const V=T.Vector3
function shapes(cabin){
  const layers=[]
  function material(name,color,roughness,metalness=.035){
    const m=new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide})
    const result={m,vertices:[],faces:[]}
    layers.push(result)
    return result
  }
  function patch(m,rows,closed=false){
    const p=m.vertices,tri=m.faces,N=rows[0].length
    for(const [i,row] of rows.entries()){
      const k=p.length/3
      for(const q of row)p.push(q.x*.001,q.y*.001,q.z*.001)
      if(i===0)continue
      for(let j=0;j<N-1+(closed?1:0);j++){
        const a=k+j,b=k+(j+1)%N
        tri.push(a-N,a,b,b,b-N,a-N)
      }
    }
  }
  function mould(m,path,r,loop=false,n=7){
    const sp=new T.CatmullRomCurve3(path,loop)
    const count=loop?path.length*2:path.length*3
    const {normals,binormals}=sp.computeFrenetFrames(count,loop)
    const samples=sp.getSpacedPoints(count)
    const surface=samples.map((q,i)=>Array.from({length:n},(_,j)=>{
      const a=j*2*Math.PI/n
      return q.clone().addScaledVector(normals[i],r*Math.cos(a)).addScaledVector(binormals[i],r*Math.sin(a))
    }))
    patch(m,surface,true)
  }
  function finish(){
    for(const {m,vertices,faces} of layers){
      if(!faces.length)continue
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
      geo.setIndex(faces)
      geo.computeVertexNormals()
      const mesh=new T.Mesh(geo,m)
      mesh.name='Cabin_'+m.name
      cabin.add(mesh)
    }
  }
  return {material,patch,mould,finish}
}

function recessRelease(cabin){
  // The donor includes an older driver's door pull moulded into the same
  // mesh as the door. Recess it below the new well, including its upper
  // flange. Keep parked-car instances and the rest of the door unchanged.
  cabin.traverse(o=>{
    if(!o.isMesh||o.material.name!=='Plastics')return
    const g=o.geometry.clone(),p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(x>-.646||x<-.733||y<.714||y>.944||z< -1.865||z> -1.48)continue
      const weight=T.MathUtils.smoothstep(Math.min(y-.714,.944-y,z+1.865,-1.48-z,-.646-x),0,.042)
      const flush=-.722-.084*(z+1.643)
      p.setX(i,x+Math.min(0,flush-x)*weight)
    }
    g.computeBoundingBox();g.computeBoundingSphere()
    o.geometry=g
  })
}

export function finishCockpit(cabin){
  recessRelease(cabin)
  const {material,patch,mould,finish}=shapes(cabin)
  const base=material('SailTrim',0x22242a,.633)
  const gasket=material('WeatherSeal',0x14161a,.77)
  const dash=material('Cowl',0x36383e,.596)
  const shadow=material('VentWell',0x080a0d,.96,.005)
  const graphite=material('Louvres',0x262930,.384)
  const satin=material('VentTrim',0x9a9ea3,.315,.57)
  for(const s of [-1,1]){
    const p=(x,y,z)=>new V(s*x,y,z)
    // The small sail panel wraps the mirror shoe. Its upper edge retreats
    // into the pillar. It must not project into the adjustable glass cone.
    const profile=[
      [868,664,-1906,-2062,779],
      [916,661,-1924,-2073,779],
      [957,653,-1936,-2096,775],
      [988,651,-1960,-2102,773],
      [1009,651,-1976,-2106,769],
      [1026,654,-1996,-2110,762],
      [1054,653,-2021,-2111,749],
      [1086,652,-2048,-2110,728],
      [1108,654,-2064,-2106,706],
      [1127,656,-2077,-2102,687],
      [1142,657,-2083,-2097,676]]
    const sail=profile.map(([y,x,a,b,w])=>{
      const q=(u,v)=>p(x+(w-x)*u,y,a+(b-a)*v)
      return [q(1,.32),q(.954,.138),q(.895,.081),q(.774,.05),q(.614,.03),q(.367,.025),
        q(.166,.041),q(.065,.108),q(.018,.241),q(.0,.49),q(.043,.89),q(.322,1.18)]
    })
    patch(base,sail)
    mould(gasket,sail.map(row=>row[4]),2.85)
    // Soft return on the door cap. Keep the parting line distinct from
    // the fixed fascia instead of bridging the two with an exposed box.
    const belt=[
      [1160,746,932],[1187,735,960],[1202,729,973],[1222,723,979],[1256,720,981],[1305,719,983],[1438,715,986],[1571,715,987],[1687,708,984],
      [1722,705,981],[1776,698,981],[1830,688,984],[1884,677,991],
      [1916,669,1000],[1942,661,1011],[1962,656,1017],[1988,651,1021],
      [2026,651,1024],[2053,653,1026]]
    const cap=belt.map(([z,x,y])=>[
      p(752,y-30,-z),p(742,y-9,-z),p(735,y-2,-z),p(728,y,-z),p(x+19,y+1,-z),
      p(x+8,y,-z),p(x+2,y-5,-z),p(x,y-12,-z),p(x-1,y-33,-z),
      p(x-2,y-68,-z),p(x-2,y-100,-z),p(x-1,y-138,-z),p(x+5,y-150,-z),p(x+16,y-169,-z),p(x+32,y-186,-z)])
    patch(base,cap)
    mould(gasket,belt.map(([z,x,y])=>p(x-1.5,y-22,-z)),1.42)
    mould(base,belt.map(([z,x,y])=>p(x-2.7,y-26,-z)),1.33)
    const bridge=belt.slice(9).map(([z,x,y])=>[p(x+11,y-66,-z),p(x-1,y-114,-z),p(x,y-173,-z),p(x+9,y-233,-z)])
    patch(base,bridge)
    mould(gasket,belt.slice(0,12).map(([z,x,y])=>p(x+1,y-126,-z)),1.3)
    // Door release below the arm of the mirror. The handle pivots at
    // its wide nose and curls back into the dark finger recess.
    const pull=(u,v,d)=>p(688+.083*u-d,819+v+.036*u,-1643+u)
    const cup=(a,b,d)=>Array.from({length:56},(_,i)=>{
      const t=i*Math.PI/28,k=Math.sin(t),q=Math.cos(t)
      const h=Math.sign(q)*Math.pow(Math.abs(q),.76)
      return pull(a*h,b*Math.sign(k)*Math.pow(Math.abs(k),.8)*(1-.191*h),d)
    })
    patch(base,[cup(106,44,-34),cup(104,44,-11),cup(100,42,0),cup(97,40,4),cup(92,36,6)],true)
    patch(graphite,[cup(94,38,4),cup(91,36,8),cup(89,34,7),cup(86,32,3)],true)
    patch(shadow,[cup(87,32,3),cup(80,27,-4),cup(79,26,-5).map(()=>pull(0,0,-5))],true)
    const lever=[[-89,-4,14,1],[-80,4,15,10],[-61,11,13,14],[-36,14,10,17],[7,13,8,18],[46,8,6,13],[62,5,4,10],[65,4,1,8]]
    patch(satin,lever.map(([u,y,h,d])=>[pull(u,y+h,d-8),pull(u,y+h,d-2),pull(u,y+h-2,d),
      pull(u,y-h+3,d+.5),pull(u,y-h,d-1),pull(u,y-h,d-9)]),true)
    patch(base,[-23,-7].map(y=>[-82,-44].map(u=>pull(u,y,6))))
    // Continuous curved dashboard end, meeting the window frame behind
    // the triangular trim. Three edge loops define the rolled top lip.
    const skin=[
      [1887,644,739,515,730],[1889,648,772,515,773],[1893,650,806,519,806],[1911,653,836,524,836],
      [1920,658,866,529,862],[1934,657,900,531,889],[1950,659,929,533,915],
      [1968,659,950,536,935],[1990,657,970,539,954],[2011,655,980,541,966],
      [2040,655,987,543,973],[2083,649,990,545,981],[2120,643,992,544,984],
      [2170,633,988,546,973],[2228,611,973,519,955]]
    const fascia=skin.map(([z,x,y,u,h])=>[
      p(x+24,y-132,-z),p(x+16,y-100,-z),p(x+14,y-66,-z),p(x+11,y-22,-z),p(x+9,y-10,-z),p(x+6,y-5,-z),p(x+1,y-1,-z),
      p(x-9,y,-z),p((x+u)*.5,(h+y)*.5,-z),p(u+5,h,-z),p(u,h-6,-z),p(u-13,h-24,-z)])
    patch(dash,fascia)
    mould(gasket,skin.slice(4,12).map(([z,x,y])=>p(x+5,y-4,-z)),1.9)
    patch(base,skin.slice(0,10).map(([z,x,y])=>[p(x-8,y-7,-z),p(x+4,y-12,-z),p(x+22,y-39,-z),p(711,Math.max(730,y-140),-z)]))
    // Defroster at the base of the side window.
    const vent=(x,y,z)=>p(602+x,981+y+z*.184,-2037-z)
    const at=(x,z)=>vent(x,2-x*.099,z)
    const top=[[-29,-22],[20,-25],[26,-22],[28,19],[23,25],[-20,24],[-28,19],[-31,-17]].map(q=>at(...q))
    patch(shadow,[top,top.map(()=>at(0,0))],true)
    mould(base,top,2.8,true)
    for(let j=-2;j<=2;j++)mould(graphite,[at(-25,j*8+2),at(1,j*8),at(25,j*8-1)].map(q=>q.add(new V(0,1.8,0))),1.72)
  }
  // Vents have an inset black cavity, a rolled edge, tiltable vanes,
  // direction control and a short strip of brushed metal. Their mounting
  // planes follow the measured slope of the console and the outboard duct.
  function duct(at,w,h,taper,rows){
    const path=(dx,dy,d)=>Array.from({length:40},(_,i)=>{
      const a=i*Math.PI/20,k=v=>Math.sign(v)*Math.pow(Math.abs(v),.225)
      const y=k(Math.sin(a)),x=k(Math.cos(a))
      return at(x*(w/2+dx+taper*y),y*(h/2+dy),d)
    })
    patch(base,[path(6,6,-14),path(5,5,-1),path(3,3,1),path(0,0,1)],true)
    patch(rows===5?graphite:satin,[path(3.5,3.5,.0),path(2.7,2.7,1.7),path(.7,.7,1.8),path(0,0,.6)],true)
    patch(shadow,[path(0,0,1),path(-1,-1,-6),path(-3,-2,-8),path(-3,-2,-8).map(()=>at(0,0,-8))],true)
    for(let j=0;j<rows;j++){
      const y=h*((j+.5)/rows-.5),r=w/2-2+taper*y*2/h-(j===0||j===rows-1?3:0)
      patch(graphite,[[-1.5,-6],[-1.2,-.8],[-.55,.28],[.6,0],[1.8,-4.5]].map(([dy,d])=>[at(-r,y+dy,d),at(r,y+dy,d)]))
    }
    const v=rows%2?0:h/rows*.5
    for(const [mat,a,b,d] of [[base,15,3.6,1.7],[satin,12,1.1,3.6]]){
      const dy=mat===base?0:1.19
      patch(mat,[[b,-2],[b,0],[b-.82,.94],[-b+.82,.94],[-b,0],[-b,-2]].map(([k,t])=>[at(-a,v+dy+k,d+t),at(a,v+dy+k,d+t)]))
    }
  }
  const fascia=(x,y,z)=>new V(35+x,958+y,-1931+z-.437*y-.029*Math.abs(x))
  const frame=(w,h,r,z,taper=.083)=>{
    const path=[]
    for(let j=0;j<4;j++)for(let k=0;k<=7;k++){
      const a=(j+k/7)*Math.PI*.5,y=(h-r)*(j<2?1:-1)+r*Math.sin(a)
      const x=(w+taper*y-r)*(j===0||j===3?1:-1)+r*Math.cos(a)
      path.push(fascia(x,y,z))
    }
    return path
  }
  // The flared bezel sinks into the dashboard. Both ducts flank a
  // central hazard rocker on the same mounting plane.
  patch(dash,[frame(164,50,13,-42),frame(158,44,12,-15),frame(155,41,10,-6),frame(152,39,9,-2),frame(150,38,9,-1)],true)
  patch(satin,[frame(151,39,10,-2),frame(150,38,9,.69),frame(147.4,35.5,8,1.63),frame(146,34.5,7,-.46)],true)
  patch(graphite,[frame(147,35,8,0),frame(146,34,7,-2),frame(139,32,6,-12),frame(139,32,6,-12).map(()=>fascia(0,0,-12))],true)
  patch(graphite,[-35,35].map(y=>[-27,27].map(x=>fascia(x,y,-2.36))))
  patch(gasket,[frame(13,16,4,-2,0),frame(12,15,4,1,0),frame(11,14,3,1,0).map(()=>fascia(0,0,1))],true)
  patch(base,[frame(11,14,3,1.4,0),frame(10.3,13,3,2.7,0),frame(10.3,13,3,2.7,0).map(()=>fascia(0,1,2.7))],true)
  const emblem=t=>[fascia(0,8*t,3),fascia(7*t,-4*t,3),fascia(-7*t,-4*t,3)]
  const alert=material('WarningLED',0xe05a38,.45)
  alert.m.emissive.setHex(0xff4829)
  alert.m.emissiveIntensity=.57
  patch(alert,[emblem(1),emblem(.714)],true)
  for(const d of [-1,1]){
    patch(graphite,[-36,-31,-17,0,18,31,36].map(y=>[12,15,20,23].map((x,i)=>fascia(d*x,y,[-2,0,0,-2][i]))))
    mould(gasket,[-31,0,31].map(y=>fascia(d*18,y,1)),1.96)
    for(let j=-3;j<=3;j++)patch(base,[-.54,.54].map(v=>[15,21].map(x=>fascia(d*x,j*3+v,3))))
  }
  for(const s of [-1,1]){
    duct((x,y,z)=>new V(s*(598+x),885+y,-1910+z-.616*y+.05*x),82,66,3,6)
    duct((x,y,z)=>fascia(s*83+x,1+y,z),112,61,2,5)
  }
  finish()
}
