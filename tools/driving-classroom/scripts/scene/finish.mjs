import * as T from 'three'
import {mesh,rod,tube,box,material,ring,PI,H} from './kit.mjs'

// The imported panels carry split vertices along paint seams. Smooth normals
// over shallow bends only. This leaves the crisp door recess and the character
// line intact. The local support radius is limited by the mesh neighbourhood.
export function refineCoat(g,steps=2){
  const pos=g.getAttribute('position'),n=g.getAttribute('normal')
  if(!n)return g
  const ids=g.index?.array||Array.from({length:pos.count},(_,i)=>i)
  const table=new Map(),node=[],p=new T.Vector3(),normal=new T.Vector3()
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i)
    normal.fromBufferAttribute(n,i).normalize()
    const hash=[p.x,p.y,p.z].map(v=>Math.round(v*14500)).join('_')
    if(!table.has(hash))table.set(hash,[])
    const bucket=table.get(hash)
    let ref=bucket.find(a=>a.basis.dot(normal)>.955)
    if(!ref){
      ref={v:p.clone(),basis:normal.clone(),sum:new T.Vector3(),near:new Set()}
      bucket.push(ref)
    }
    ref.sum.add(normal)
    node.push(ref)
  }
  const all=Array.from(new Set(node))
  for(const a of all)a.cur=a.sum.normalize()
  for(let i=0;i<ids.length;i+=3)for(let k=0;k<3;k++){
    const a=node[ids[i+k]],b=node[ids[i+(k+1)%3]]
    if(a===b||a.cur.dot(b.cur)<.919)continue
    a.near.add(b);b.near.add(a)
  }
  for(let j=0;j<steps;j++){
    for(const a of all){
      const sum=a.cur.clone().multiplyScalar(1.83)
      for(const b of a.near){
        const cos=a.cur.dot(b.cur)
        const d=a.v.distanceTo(b.v)
        const r=(1-Math.exp(-d*316))*Math.exp(-d*6.4)
        sum.addScaledVector(b.cur,r*Math.pow(Math.max(.05,cos),35))
      }
      a.next=sum.normalize()
    }
    for(const a of all)a.cur=a.next
  }
  for(let i=0;i<node.length;i++){
    const v=node[i].cur
    n.setXYZ(i,v.x,v.y,v.z)
  }
  return g
}

// Restore the broad radiused door surface between the return lip and the
// window shoulder. A sparse set of long triangles crossed the highlights and
// exaggerated small dents. Preserve the recessed handles and edge normals.
export function doorFinish(g){
  const pos=g.attributes.position,normal=g.attributes.normal
  const fade=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)
  const flank=[[.30,-.18],[.36,-.095],[.45,-.091],[.52,-.078],[.581,-.05],[.623,-.02],
    [.655,.016],[.68,.058],[.703,.107],[.74,.192],[.778,.24],[.812,.249],[.855,.213],[.91,.189]]
  const v=new T.Vector3(),n=new T.Vector3()
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i);n.fromBufferAttribute(normal,i)
    if(Math.abs(v.x)<.781||v.y<.32||v.y>.875||Math.sign(v.x)*n.x<.92)continue
    const j=flank.findIndex(p=>p[0]>v.y)
    const [a,b]=flank[j-1],[c,d]=flank[j]
    const ny=T.MathUtils.lerp(b,d,(v.y-a)/(c-a))+.024*Math.tanh((-v.z-1.15)*2)
    const nz=.004*(v.z+1.36)-.009
    const delta=Math.hypot(n.y-ny,n.z-nz)
    const reach=fade(.322,.41,v.y)*(1-fade(.73,.867,v.y))
    n.lerp(new T.Vector3(Math.sign(v.x),ny,nz).normalize(),.938*reach*(1-fade(.082,.211,delta)))
    n.normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
}
export function wheelhouse(body,z,side,low=false){
  // Extruded non-rotating arch, with a return lip and inboard splash shield.
  const liner=material('Liner',0x13161a,.89,0,{side:T.DoubleSide})
  const c=.324
  const N=low?26:50
  const xyz=[],tri=[],lip=[]
  for(let i=0;i<=N;i++){
    const a=-.38+(Math.PI+.76)*i/N
    const y=Math.sin(a),q=Math.cos(a)
    const k=xyz.length/3
    const path=[[.452,.346],[.595,.365],[.772,.367],[.824,.36],[.846,.373]]
    for(const [x,r] of path)xyz.push(x*side,c+y*r,z+q*r)
    if(i)for(let t=0;t<4;t++){
      const l=k+t
      tri.push(l,l-5,l-4,l-4,l+1,l)
    }
    lip.push([side*.816,c+.351*y,z+.351*q])
  }
  const panel=new T.BufferGeometry()
  panel.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  panel.setIndex(tri);panel.computeVertexNormals()
  mesh(body,panel,liner)
  tube(body,liner,.006,lip,N,4)
  for(const s of [-1,1])box(body,liner,[.27,.145,.036],[side*.666,.24,z+.366*s],.011)
  box(body,liner,[.04,.295,.634],[side*.438,.333,z],.034)
}
export function doorReveals(cab){
  const dash=material('DashPad',0x27292f,.64,.005,{side:T.DoubleSide})
  const seal=material('Flocking',0x17191c,.84,.01,{side:T.DoubleSide})
  for(const s of [-1,1]){
    const c=(x,y,z)=>[x*s,y,z]
    // Moulded inner belt line, glass run and the triangular mirror mount.
    const rail=[[.752,.965,-1.989],[.748,.981,-1.716],[.747,.999,-1.428],[.738,1.005,-1.208]]
    tube(cab,seal,.009,rail.map(p=>c(...p)),20,8)
    tube(cab,dash,.019,rail.map(([x,y,z])=>c(x-.021,y-.018,z)),24,9)
    const corner=[c(.773,.937,-2.126),c(.746,1.055,-2.104),c(.747,1.053,-2.028),
      c(.742,.974,-1.949),c(.711,.936,-2.011)]
    const junction=new T.BufferGeometry()
    junction.setAttribute('position',new T.Float32BufferAttribute(corner.flat(),3))
    junction.setIndex([0,1,2,0,2,3,0,3,4]);junction.computeVertexNormals()
    mesh(cab,junction,seal)
    const sections=[
      [.791,.933,-1.81,.732,.916,-1.815],
      [.772,.945,-1.948,.674,.904,-1.962],
      [.755,.948,-2.04,.607,.916,-2.02],
      [.732,.936,-2.131,.523,.958,-2.124],
      [.718,.908,-2.244,.475,.954,-2.239],
      [.676,.895,-2.365,.395,.904,-2.33]]
    const xyz=[],tri=[]
    for(const [x,y,z,u,v,w] of sections){
      const k=xyz.length/3
      xyz.push(...c(x,y,z),...c(u,v,w),...c(u,v-.15,w))
      if(k)for(let j=k;j<k+2;j++)tri.push(j-3,j,j+1,j+1,j-2,j-3)
    }
    const part=new T.BufferGeometry()
    part.setAttribute('position',new T.Float32BufferAttribute(xyz,3));part.setIndex(tri);part.computeVertexNormals()
    mesh(cab,part,dash)
    tube(cab,seal,.013,[c(.77,.938,-1.76),c(.746,.944,-1.98),c(.713,.957,-2.139),c(.621,.951,-2.292)],17,7)
    box(cab,seal,[.078,.154,.104],c(.706,.955,-2.104),.023)
    box(cab,dash,[.24,.137,.2],c(.551,.923,-2.279),.026,[-.038,0,.026*s])
    box(cab,seal,[.118,.251,.244],c(.707,.849,-2.061),.035)
    // Return the dash seam behind the A-pillar trim. The old tubular
    // seal cut across the visible surface as the eye turned to the glass.
    tube(cab,dash,.029,[c(.666,.892,-2.231),c(.675,.957,-2.21),c(.694,1.009,-2.171),c(.71,1.073,-2.105)],22,10)
    box(cab,dash,[.156,.123,.159],c(.616,.918,-2.155),.024,[.027,.16*s,-.052*s])
  }
  box(cab,seal,[1.302,.082,.168],[0,.888,-2.365],.019)
}
export function tireDetails(tread,low){
  const mark=material('RaisedRubber',0x2d3034,.76)
  const shade=material('TreadCut',0x121518,.94)
  const glyphs={
    '0':'abcedf','1':'bc','2':'abged','3':'abgcd','4':'fgbc','5':'afgcd','6':'afgecd','7':'abc','8':'abcdefg','9':'fgabc',
    R:'afehbg',T:'aij','/':'k'
  }
  const pts={a:[-2,4,2,4],b:[2,4,2,0],c:[2,0,2,-4],d:[2,-4,-2,-4],e:[-2,-4,-2,0],f:[-2,0,-2,4],g:[-2,0,2,0],
    h:[-1,0,2,-4],i:[0,4,0,0],j:[0,0,0,-4],k:[2,4,-2,-4]}
  for(const base of [0,PI]){
    const name='195/60 R16'
    for(let i=0;i<name.length;i++){
      const a=base+(i-4.5)*.05
      for(const e of glyphs[name[i]]||[]){
        const [u,v,q,r]=pts[e]
        const point=(x,y)=>[.09981+Math.min(0,.00018*y),(.254+y*.002)*Math.cos(a+x*.008),(.254+y*.002)*Math.sin(a+x*.008)]
        rod(tread,mark,.00093,point(u,v),point(q,r),low?3:5)
      }
    }
  }
  // The grooves follow the same crown profile as the carcass and rotate
  // with the wheel. Stagger the lateral channels across the five ribs.
  const xyz=[],indices=[]
  shade.side=T.DoubleSide
  const strips=[
    [[-.085,.308,-.036],[-.078,.314,-.025],[-.064,.318,-.007],[-.05,.318,0]],
    [[-.037,.318,-.017],[-.027,.31852,-.006],[-.017,.31896,-.012]],
    [[-.006,.319,0],[.003,.319,-.006],[.009,.319,.003]],
    [[.021,.31895,.031],[.03,.31853,.028],[.041,.31805,.045]],
    [[.053,.31794,.015],[.068,.317,.022],[.081,.313,.04],[.087,.306,.054]]
  ]
  for(let k=0;k<62;k++)for(const [rib,strip] of strips.entries()){
    const phase=2*PI*(k+.047*Math.sin(11*k))/62
    const half=rib===0||rib===4?.0057:.0035
    for(const [j,[x,r,d]] of strip.entries()){
      const off=xyz.length/3
      for(const sign of [-1,1]){
        const a=phase+d+sign*half
        xyz.push(x,(r+.00023)*Math.cos(a),(r+.00023)*Math.sin(a))
      }
      if(j>0)indices.push(off-2,off-1,off,off,off-1,off+1)
    }
  }
  const sipes=new T.BufferGeometry()
  sipes.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  sipes.setIndex(indices);sipes.computeVertexNormals()
  mesh(tread,sipes,shade)
}
