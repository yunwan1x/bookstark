import * as T from 'three'
import {dmiHem} from '../vehicles/sealdmi.js'
import {windscreenDepth} from '../vehicles/front-shell.js'
import {exteriorBody} from '../vehicles/cars.js'
import {localCars} from '../vehicles/mod-mesh.js'
import {grids,nx,nz,stations} from './bonnet-tables.js'

const cache=new Map()
function elevationMap(id){
  if(cache.has(id))return cache.get(id)
  const bytes=atob(grids[id]),table=new Float32Array(bytes.length/2)
  for(let i=0;i<table.length;i++)table[i]=(bytes.charCodeAt(i*2)+256*bytes.charCodeAt(i*2+1))*.0001
  cache.set(id,table)
  return table
}

// Keep only the last stock fit. It never enters the scene. Each new
// render owns its buffers and can dispose or edit them independently.
let lastFit
// The driver renderer, the point-visibility solver and the seat inspector
// all consume this same measured section. No camera-dependent displacement.
export function bonnetGeometry(car,base,fw){
  const {w,l,h}=car,table=grids[car.id]&&elevationMap(car.id)
  const body=table&&exteriorBody({...car,noHousing:true}).body
  let key
  if(body&&!car.custom&&!localCars.has(car.id)){
    key=[car.id,w,l,h,car.suv,base,fw,body]
    for(const a of [body.attributes.position,body.attributes.surface,body.index])
      key.push(a,a?.array,a?.version,a?.count)
    if(lastFit&&key.every((v,i)=>Object.is(v,lastFit.key[i])))return lastFit.template.clone()
  }
  const cols=table?2*nx:32,rows=table?nz:10
  const verts=[],colour=[],index=[]
  const gutter=new Int16Array(cols+1).fill(rows+1)
  const dmi=car.id==='sealdmi',continuous=car.id==='su7'||dmi
  const stride=cols+1
  function surface(ix,j){
    if(table)return table[j*(nx+1)+Math.abs(ix-nx)]
    const u=Math.abs(2*ix/cols-1),t=j/rows
    return .49+.056*t**1.35+.062*Math.exp(-(((u-.8)/.15)**2))*Math.sin(t**.78*Math.PI)
      +.007*(1-u*u)*Math.sin(t*Math.PI)-.032*(Math.max(0,(u-.85)/.15))**2
  }
  function row(j){
    for(let i=0;i<cols;i++){
      const a=j*stride+i,b=a+1,c=a+stride
      index.push(a,c,b,b,c,c+1)
    }
  }
  // A scan encounters the trailing edge of the metal at a different
  // station on each rib. Exclude the rubber seal and recessed wiper tray
  // from the clear coat, even when the scan also crosses a parked blade.
  if(table)for(let i=0;i<=cols;i++){
    const hem=dmi?dmiHem((i-nx)/nx):0
    for(let j=1;j<=rows;j++){
      if(dmi?stations[j]<hem:stations[j]<.28&&surface(i,j)<surface(i,j-1)-.0043){
        gutter[i]=j
        break
      }
    }
  }
  // The SU7 has a single pressed shoulder right up to the pillar. The
  // outside ribs do not meet the wiper recess. Cross the measured lip
  // smoothly, without using the generic cowl height at the outer wing.
  const hem=[]
  if(continuous)for(let i=0;i<=cols;i++){
    let z=0,y=0
    for(let k=-2;k<=2;k++){
      const q=Math.min(cols,Math.max(0,i+k))
      const j=gutter[q]-1,weight=[1,4,6,4,1][k+2]/16
      z+=weight*stations[j];y+=weight*surface(q,j)
    }
    hem.push({z,y:T.MathUtils.lerp(y,surface(i,gutter[i]-1),
      T.MathUtils.smoothstep(Math.abs(2*i/cols-1),.72,.91))})
  }
  for(let j=0;j<=rows;j++){
    const t=j/rows,zd=table?-l*stations[j]:-l*.5+(fw+l*.5)*t
    for(let i=0;i<=cols;i++){
      const x=2*i/cols-1,u=Math.abs(x)
      // The last rows of a vertical scan also pick up the wipers, vents
      // and the bottom seal. Separate the painted sheet from that recess.
      const cowl=table&&!continuous?(car.id==='golf'?T.MathUtils.smoothstep(zd/l,-.237,-.23):
        T.MathUtils.smoothstep(zd/l,-.226,-.219)):0
      const well=j>=gutter[i]
      const height=surface(i,j)*(1-cowl)+(.615+.007*(1-x*x)-.046*u**8)*cowl
      const half=table?.5:.435+.05*t**.45
      const shade=(.957+.043*Math.cos(u*Math.PI))*(1.-.12*T.MathUtils.smoothstep(t,.88,1.))
      if(well){
        // End the sheet at its last solid sample. A shared curved lip
        // across the ribs below replaces the holes in the source scan.
        const a=((gutter[i]-1)*stride+i)*3
        verts.push(verts[a],verts[a+1],verts[a+2])
      }else if(continuous&&j===gutter[i]-1){
        const a=((j-1)*stride+i)*3
        verts.push(w*x*half,h*hem[i].y,Math.max(-l*hem[i].z,verts[a+2]+.0004))
      }else verts.push(w*x*half,h*height,zd)
      colour.push(shade,shade,shade)
    }
    if(j<rows)row(j)
  }
  // Rolled hem, flange, rubber strip and the moulded wiper tray.
  // Re-use the same hem for both materials so grazing views stay closed.
  let last=rows
  const returnShape=dmi?[
    [.01,.003,.91],[.026,.017,.78],[.056,.058,.33],[.057,.059,.005],
    [.078,.16,.011],[.16,.56,.009],[.315,.93,.005]
  ]:continuous?[
    [.062,-.005,1],[.125,-.003,1],[.19,.009,1],[.248,.029,.99],[.305,.060,.99],
    [.36,.103,.985],[.412,.156,.98],[.46,.221,.97],[.50,.292,.96],[.535,.372,.94],
    [.562,.454,.92],[.581,.543,.89],[.589,.604,.59],[.589,.604,.01],[.585,.651,.007],
    [.578,.717,.009],[.653,.83,.014],[.80,.956,.009]
  ]:table?[
    [.08,.004,1],[.16,.017,1],[.24,.038,.995],[.32,.068,.99],[.4,.11,.985],
    [.48,.17,.98],[.56,.244,.97],[.64,.335,.95],[.72,.443,.93],[.8,.575,.91],
    [.85,.67,.85],[.88,.74,.71],[.89,.79,.44],[.89,.79,.01],[.90,.8,.013],
    [.92,.9,.014],[.94,.95,.01],[.97,1,.009]
  ]:[[0,0,.01]]
  for(const [dz,dy,tint] of returnShape){
    for(let i=0;i<=cols;i++){
      const p=(rows*stride+i)*3
      const gap=windscreenDepth(car,verts[p],base)-verts[p+2]
      const drop=Math.max(.006,verts[p+1]-base-.013)
      verts.push(verts[p],verts[p+1]-dy*drop,verts[p+2]+dz*(dmi?.071:Math.max(.03,gap-.019)))
      colour.push(tint,tint,tint)
    }
    row(last++)
  }
  for(let i=0;i<=cols;i++){
    const x=(i*2/cols-1)*w*(table?.5:.45)
    verts.push(x,base-.003,table?windscreenDepth(car,x,base):fw)
    colour.push(.005,.005,.005)
  }
  row(last)
  // Close the two swept-back corners with the actual painted wings.
  // Scanning vertically loses undercuts and stops short of the A posts.
  if(table){
    // Recess the closed backing by a millimetre, keeping the original
    // painted panel above it and eliminating coplanar depth flicker.
    if(!continuous)for(let i=1;i<verts.length;i+=3)verts[i]-=.0012
    paintedNose(body,car,verts,colour,index)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  g.setIndex(index);g.computeVertexNormals()
  if(table){
    // Fit a local tangent in metres. The sampling pitch changes by 15x
    // across the panel. Repeated averaging in index space used to reproduce
    // the scan rows as bright creases in reflected ceiling lights.
    const n=g.attributes.normal
    const step=w/cols,spread=.041,radius=spread*2.55,reach=Math.ceil(radius/step)
    const weight=new Float32Array(rows+1)
    for(let j=0;j<=rows;j++)weight[j]=stations[Math.max(0,j-1)]-stations[Math.min(j+1,rows)]
    for(let j=1;j<=rows;j++)for(let i=1;i<cols;i++){
      if(j>=gutter[i])continue
      const a=j*stride+i,h=verts[3*a+1]
      let xx=0,zz=0,xz=0,xy=0,zy=0,x=0,y=0,z=0,total=0
      for(let r=0;r<=rows;r++){
        const dz=(stations[j]-stations[r])*l
        if(Math.abs(dz)>radius)continue
        for(let c=Math.max(0,i-reach);c<=Math.min(cols,i+reach);c++){
          if(r>=gutter[c])continue
          const dx=(c-i)*step,dy=verts[3*(r*stride+c)+1]-h
          if(Math.abs(dy)>.093)continue
          const f=weight[r]*Math.exp(-.5*(dx*dx+dz*dz+2.7*dy*dy)/(spread*spread))
          x+=f*dx;y+=f*dy;z+=f*dz;total+=f
          xx+=f*dx*dx;zz+=f*dz*dz;xz+=f*dx*dz;xy+=f*dx*dy;zy+=f*dz*dy
        }
      }
      if(!total)continue
      xx-=x*x/total;zz-=z*z/total;xz-=x*z/total;xy-=x*y/total;zy-=z*y/total
      const d=xx*zz-xz*xz
      if(d<1e-15)continue
      const sx=(xz*zy-xy*zz)/d,sz=(xz*xy-zy*xx)/d
      const len=Math.hypot(sx,1,sz)
      n.setXYZ(a,sx/len,1/len,sz/len)
      if(j===gutter[i]-1)for(let k=j+1;k<=rows;k++)n.setXYZ(k*stride+i,sx/len,1/len,sz/len)
    }
    // The outer paint and its backing meet along two irregular seams on
    // the pressed wings. Share the fitted tangent there without moving
    // any point on either surface or rounding off the real panel edge.
    const raw=new T.Vector3(),normal=new T.Vector3(),sample=new T.Vector3()
    for(let k=(last+2)*stride;k<n.count;k++){
      const x=verts[3*k],y=verts[3*k+1],z=-verts[3*k+2]/l
      if(z<.222||z>.453||Math.abs(x)>.444*w)continue
      raw.fromBufferAttribute(n,k)
      if(Math.abs(raw.y)<.5)continue
      let a=0,b=rows
      while(b-a>1){
        const mid=(a+b)>>1
        if(stations[mid]>z)a=mid
        else b=mid
      }
      const col=x/step+nx,i=Math.floor(col),u=col-i,v=(stations[a]-z)/(stations[a]-stations[b])
      if(v<0||v>1||gutter[i]<=a||gutter[i+1]<=a)continue
      normal.set(0,0,0)
      let h0=0
      for(let j=0;j<4;j++){
        const q=(j<2?a:b)*stride+i+(j%2),weight=(j<2?1-v:v)*(j%2?u:1-u)
        normal.addScaledVector(sample.fromBufferAttribute(n,q),weight)
        h0+=verts[3*q+1]*weight
      }
      const blend=.84*(1-T.MathUtils.smoothstep(Math.abs(y-h0),.005,.029))
        *(1-T.MathUtils.smoothstep(Math.abs(x)/w,.39,.444))
      if(blend<=0||normal.y<.55)continue
      raw.lerp(normal.normalize().multiplyScalar(Math.sign(raw.y)),blend).normalize()
      n.setXYZ(k,raw.x,raw.y,raw.z)
    }
  }
  if(key)lastFit={key,template:g.clone()}
  return g
}

function paintedNose(body,car,positions,colours,indices){
  const {w,h,l}=car
  // Leave the driver's continuous rear panel as the only visible layer.
  // The original triangles are still needed at the nose and its undercuts.
  const dmi=car.id==='sealdmi',limit=car.id==='su7'||dmi?.295:.205
  const {position,surface}=body.attributes
  const get=i=>body.index?body.index.getX(i):i
  const reused=new Map()
  const clip=(input,axis,sign,min)=>{
    const out=[]
    for(let i=0;i<input.length;i++){
      const p=input[i],q=input[(i+1)%input.length]
      const a=p[axis]*sign-min,b=q[axis]*sign-min
      if(a>=0)out.push(p)
      if((a<0)!==(b<0))out.push(p.map((v,k)=>v+(q[k]-v)*a/(a-b)))
    }
    return out
  }
  const vertex=(p,tint=.89)=>{
    const key=tint+'/'+p.map(v=>Math.round(1e5*v)).join('/')
    if(reused.has(key))return reused.get(key)
    const i=positions.length/3
    positions.push(...p);colours.push(tint,tint,tint)
    reused.set(key,i)
    return i
  }
  for(let i=0;i<(body.index?.count??position.count);i+=3){
    const a=get(i)
    const kind=surface.getX(a)
    const tri=[a,get(i+1),get(i+2)]
    if(dmi&&(kind===6||kind===7||kind===15)&&tri.every(k=>
      position.getY(k)>.607*h&&position.getY(k)<.677*h&&position.getZ(k)<-.2*l&&position.getZ(k)>-.26*l)){
      // Use the actual wiper and frit outline for shading and visibility.
      for(const k of tri)indices.push(vertex([position.getX(k),position.getY(k),position.getZ(k)],kind===7?.004:kind===15?.007:.016))
      continue
    }
    if(kind!==1)continue
    if(tri.every(i=>position.getZ(i)>-limit*l))continue
    if(tri.every(i=>position.getY(i)<.48*h))continue
    const pts=tri.map(i=>[position.getX(i),position.getY(i),position.getZ(i)])
    const front=clip(pts,2,-1,limit*l)
    const v=clip(front,1,1,.48*h).map(p=>vertex(p))
    for(let k=1;k+1<v.length;k++)indices.push(v[0],v[k],v[k+1])
  }
}
