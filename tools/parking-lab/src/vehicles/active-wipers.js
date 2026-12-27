import * as T from 'three'
import {dmiGlassSection} from './sealdmi.js'
import {windscreenPoint,windscreenGrid} from './front-shell.js'
import {dmiWiperPivot,dmiWiperStrips,dmiBladeEdge} from './dmi-wiper-profile.js'

// Sample the actual two planar triangles of each driver's pane cell.
// The inner-view approximation is a few millimetres forward of the outside
// shell in places. A thin rubber edge must clear both, without a second
// set of blades on a different trajectory in first person.
function paneDepth(car){
  const {nx,ny}=windscreenGrid
  const rows=Array.from({length:ny+1},(_,j)=>
    Array.from({length:nx+1},(_,i)=>windscreenPoint(car,i*2/nx-1,j/ny)))
  return (x,y)=>{
    const q=(y/car.h-.61)/.336*ny
    if(q<0||q>ny)return Infinity
    const j=Math.min(ny-1,Math.floor(q)),f=q-j,g=1-f,R=rows[j],S=rows[j+1]
    const width=g*R[nx][0]+f*S[nx][0]
    if(Math.abs(x)>width)return Infinity
    const i=Math.max(0,Math.min(nx-1,Math.floor((x/width+1)*.5*nx)))
    const a=R[i],b=R[i+1],c=S[i],d=S[i+1]
    const diagonal=g*b[0]+f*c[0]
    if(x<=diagonal){
      const w=(x-g*a[0]-f*c[0])/(b[0]-a[0])
      return (g-w)*a[2]+w*b[2]+f*c[2]
    }
    const w=(x-diagonal)/(d[0]-c[0])
    return g*b[2]+(f-w)*c[2]+w*d[2]
  }
}

// A chart on the outside of this car's curved windshield, not a rotation
// about world Y. Distances up the glass use arc length along its centre.
// The pivot and every parked vertex come from the original parked moulding.
export function makeDmiWiperSurface({w,h,l}){
  const start=-.239,end=.013,count=320,du=(end-start)/count
  const rows=[],arc=new Float64Array(count+1),inner=paneDepth({w,h,l,id:'sealdmi'})
  for(let i=0;i<=count;i++){
    const u=start+i*du,r=dmiGlassSection(u)
    rows.push(r)
    if(i){
      const prev=rows[i-1]
      arc[i]=arc[i-1]+Math.hypot(h*(r.crown-prev.crown),l*(du+r.bow-prev.bow))
    }
  }
  function distance(u){
    const f=Math.min(count,Math.max(0,(u-start)/du)),i=Math.min(count-1,Math.floor(f))
    return arc[i]+(f-i)*(arc[i+1]-arc[i])
  }
  function inward(t){
    let a=0,b=count
    while(b-a>1){const i=(a+b)>>1;if(arc[i]>t)b=i;else a=i}
    return a+Math.max(0,Math.min(1,(t-arc[a])/(arc[b]-arc[a])))
  }
  function parked(s,u,v,d){
    const {crown,outer,bow,width}=dmiGlassSection(u),xu=1-v
    const a=xu*xu
    return [s*w*.5*width*xu,(outer+(crown-outer)*(1-a))*h+d,
      (u+bow*(1-a)*(1+.467*a))*l-.7*d]
  }
  const pivots={}
  for(const s of [-1,1]){
    const [u,v,d]=dmiWiperPivot(s)
    pivots[s]=[parked(s,u,v,d)[0],distance(u)]
  }
  function bind(s,u,v,d){
    const rest=parked(s,u,v,d),[pivot,height]=pivots[s]
    const p={s,rest,d,pivot,height,dx:rest[0]-pivot,dy:distance(u)-height,cy:0,cz:0}
    const zero=[]
    calculate(p,1,0,zero)
    // Cancel interpolation residue in the chart so the limit at zero is
    // the original exact vertex, and the shaft centre cannot translate.
    p.cy=rest[1]-zero[1];p.cz=rest[2]-zero[2]
    return p
  }
  function calculate(p,c,sin,out){
    const x=p.pivot+c*p.dx-p.s*sin*p.dy
    const f=inward(p.height+p.s*sin*p.dx+c*p.dy)
    const a=Math.min(count-1,Math.floor(f)),t=f-a,A=rows[a],B=rows[a+1]
    const width=A.width+t*(B.width-A.width),outer=A.outer+t*(B.outer-A.outer)
    const crown=A.crown+t*(B.crown-A.crown),bow=A.bow+t*(B.bow-A.bow)
    const k=(x/(.5*w*width))**2
    out[0]=x;out[1]=h*(outer+(crown-outer)*(1-k))+p.d+p.cy
    out[2]=Math.min(l*(start+du*f+bow*(1-k)*(1+.467*k))-.7*p.d+p.cz,inner(x,out[1])-.0007)
  }
  function place(p,c,sin,out){
    if(!sin){out[0]=p.rest[0];out[1]=p.rest[1];out[2]=p.rest[2];return}
    calculate(p,c,sin,out)
  }
  return {bind,place}
}

// Same moving BufferGeometry for exterior, mirror proxy, and driver's bonnet.
// Parked neighbours keep their original static mesh and incur no extra draw.
export function makeDmiWiperRig(car){
  const chart=makeDmiWiperSurface(car),points=[],indices=[],surface=[],colour=[]
  const ends=[],blades=[]
  for(const s of [-1,1]){
    for(const t of [0,1]){
      ends.push(chart.bind(s,...dmiBladeEdge(s,t)))
      blades.push([0,0,0])
    }
    const vertex=(u,v,d)=>points.push(chart.bind(s,u,v,d))-1
    dmiWiperStrips(s,(kind,a,b)=>{
      const tint=kind===7?.004:kind===15?.007:.016
      for(let i=1;i<a.length;i++)for(const k of [a[i-1],b[i-1],b[i],a[i-1],b[i],a[i]]){
        indices.push(k);surface.push(kind);colour.push(tint,tint,tint)
      }
    },vertex)
  }
  const geometry=new T.BufferGeometry(),slot=new Float64Array(points.length*3)
  const pos=new T.Float32BufferAttribute(new Float32Array(indices.length*3),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('surface',new T.Float32BufferAttribute(surface,1))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  geometry.setAttribute('uv',new T.Uint16BufferAttribute(new Uint16Array(indices.length*2),2,true))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(indices.length*3),3).setUsage(T.DynamicDrawUsage))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,car.h*.79,-car.l*.15),car.w*.65)
  const xyz=[0,0,0]
  let last=-1
  function pose(stroke=0){
    stroke=Number.isFinite(stroke)?Math.min(1,Math.max(0,stroke)):0
    if(stroke===last)return false
    last=stroke
    // Sweep limits are game-fit to this windshield; NOT factory angle data.
    const a=stroke*81*Math.PI/180,b=stroke*76*Math.PI/180
    const ca=Math.cos(a),cb=Math.cos(b),sa=Math.sin(a),sb=Math.sin(b)
    for(let i=0;i<4;i++)chart.place(ends[i],i<2?ca:cb,i<2?sa:sb,blades[i])
    for(let i=0;i<points.length;i++){
      const p=points[i]
      chart.place(p,p.s<0?ca:cb,p.s<0?sa:sb,xyz)
      slot[i*3]=xyz[0];slot[i*3+1]=xyz[1];slot[i*3+2]=xyz[2]
    }
    for(let i=0;i<indices.length;i++){
      const k=indices[i]*3
      pos.setXYZ(i,slot[k],slot[k+1],slot[k+2])
    }
    pos.needsUpdate=true;geometry.computeVertexNormals()
    return true
  }
  function attach(parent){
    const blades=new T.Mesh(geometry,parent.material)
    blades.name='Seal DM-i front wiper pair'
    parent.add(blades)
    return blades
  }
  pose(0)
  return {geometry,attach,pose,blades}
}
