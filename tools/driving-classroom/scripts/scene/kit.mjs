import * as T from 'three'
import fs from 'node:fs'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {MeshoptSimplifier} from 'meshoptimizer'
import {write} from '../dirs.mjs'
await MeshoptSimplifier.ready
export const V=T.Vector3,PI=Math.PI,H=PI/2
export const materials={}
export function material(name,color,roughness=.56,metalness=.04,extra={}){
  if(materials[name])return materials[name]
  const m=new T.MeshStandardMaterial({name,color,roughness,metalness,...extra})
  return materials[name]=m
}
export function bright(name,color,power=1) {
  return material(name,color,.26,.1,{emissive:color,emissiveIntensity:power})
}
export function group(parent,name,pos=[0,0,0],rot=[0,0,0]){
  const g=new T.Group();g.name=name;g.position.set(...pos);g.rotation.set(rot[0]??0,rot[1]??0,rot[2]??0)
  parent?.add(g);return g
}
export function mesh(parent,g,m,pos=[0,0,0],rot=[0,0,0]){
  const node=new T.Mesh(g,m);node.position.set(...pos);node.rotation.set(rot[0]??0,rot[1]??0,rot[2]??0)
  parent.add(node);return node
}
export function box(parent,m,dim,pos,round=0,rot=[0,0,0]){
  return mesh(parent,round?new RoundedBoxGeometry(...dim,1,round):new T.BoxGeometry(...dim),m,pos,rot)
}
export function disk(parent,m,r,h,pos,rot=[0,0,0],n=24,r2=r){
  return mesh(parent,new T.CylinderGeometry(r,r2,h,n),m,pos,rot)
}
export function rod(parent,m,r,a,b,n=10,r2=r){
  const start=new V(...a),end=new V(...b),dir=end.clone().sub(start)
  const part=disk(parent,m,r,dir.length(),start.lerp(end,.5).toArray(),[],n,r2)
  part.quaternion.setFromUnitVectors(new V(0,1,0),dir.normalize());return part
}
export function oval(parent,m,d,pos,rot=[0,0,0],n=18){
  return mesh(parent,new T.SphereGeometry(1,n,Math.max(7,n>>1)).scale(...d),m,pos,rot)
}
export function ring(parent,m,r,d,pos,rot=[0,0,0],segments=44,radial=8,arc=2*PI){
  return mesh(parent,new T.TorusGeometry(r,d,radial,segments,arc),m,pos,rot)
}
export function tube(parent,m,r,pts,steps=16,n=8,loop=false){
  const path=new T.CatmullRomCurve3(pts.map(v=>new V(...v)),loop)
  return mesh(parent,new T.TubeGeometry(path,steps,r,n,loop),m)
}
export function panel(parent,m,points,depth,r=.003,pos,rot){
  const shape=new T.Shape(points.map(p=>new T.Vector2(...p)))
  return mesh(parent,new T.ExtrudeGeometry(shape,{depth,bevelEnabled:!!r,bevelThickness:r,bevelSize:r,bevelSegments:2}),m,pos,rot)
}
export function fold(object,{uv=false,ratio=1,error=.001,weld=false,protectFinish=false}={}){
  const map=new Map()
  object.updateWorldMatrix(true,true)
  const inv=object.matrixWorld.clone().invert()
  object.traverse(o=>{
    if(!o.isMesh)return
    let g=o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld))
    for(const k of Object.keys(g.attributes))if(!['position','normal',...(uv?['uv']:[])].includes(k))g.deleteAttribute(k)
    if(!g.attributes.normal)g.computeVertexNormals()
    if(uv&&!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(g.attributes.position.count*2),2))
    if(!g.index)g=mergeVertices(g,1e-6)
    if(!map.has(o.material))map.set(o.material,[])
    map.get(o.material).push(g)
  })
  object.clear()
  for(const [m,gs] of map){
    let merged=mergeGeometries(gs,false)
    const smooth=protectFinish&&['Enamel','Tail','Grille','Chrome'].includes(m.name)
    if(weld&&!smooth&&m.name!=='Enamel'&&m.name!=='Glazing'){
      merged.deleteAttribute('normal')
      merged=mergeVertices(merged,.00014)
      merged.computeVertexNormals()
    }
    if(ratio<1&&merged.index.count>120&&!(m.name==='Rubber'&&object.name==='Tread')){
      const idx=new Uint32Array(merged.index.array),v=merged.attributes.position.array
      // Normals are part of a glossy surface. Position-only decimation
      // retains an acceptable outline while folding the reflected strips.
      const target=Math.max(12,Math.floor(idx.length*ratio/3)*3)
      const [indices]=smooth?MeshoptSimplifier.simplifyWithAttributes(idx,v,3,merged.attributes.normal.array,3,
        [.008,.008,.008],null,target,.0013,['ErrorAbsolute','LockBorder']):
        MeshoptSimplifier.simplify(idx,v,3,target,error,weld?['ErrorAbsolute','Prune']:['ErrorAbsolute'])
      const [remap,count]=MeshoptSimplifier.compactMesh(indices)
      for(const [name,attr] of Object.entries(merged.attributes)){
        const a=new Float32Array(count*attr.itemSize)
        for(let i=0;i<remap.length;i++)if(remap[i]<count)
          for(let j=0;j<attr.itemSize;j++)a[remap[i]*attr.itemSize+j]=attr.array[i*attr.itemSize+j]
        merged.setAttribute(name,new T.BufferAttribute(a,attr.itemSize))
      }
      merged.setIndex(new T.BufferAttribute(count<65535?new Uint16Array(indices):indices,1))
    }
    const part=mesh(object,merged,m);part.name=object.name+'_'+m.name
  }
  return object
}
export async function readModel(path){
  const b=fs.readFileSync(path)
  const {scene,parser}=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
  scene.updateMatrixWorld(true)
  const geometry=[]
  scene.traverse(o=>{if(o.isMesh)geometry[parser.associations.get(o).meshes]=o.geometry.clone().applyMatrix4(o.matrixWorld)})
  return geometry
}
globalThis.FileReader=class {
  readAsArrayBuffer(blob){blob.arrayBuffer().then(r=>{this.result=r;this.onloadend?.()})}
  readAsDataURL(blob){blob.arrayBuffer().then(r=>{this.result='data:'+blob.type+';base64,'+Buffer.from(r).toString('base64');this.onloadend?.()})}
}
export async function save(root,file){
  root.traverse(o=>{if(o.isMesh)for(const a of Object.values(o.geometry.attributes))if(!a.array.every(Number.isFinite))throw Error('Invalid geometry '+o.name)})
  const data=await new GLTFExporter().parseAsync(root,{binary:true,trs:true,onlyVisible:false})
  write(file,Buffer.from(data))
  let tris=0,parts=0;root.traverse(o=>{if(o.isMesh){parts++;tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3}})
  console.log(file.split('/').at(-1),parts+' meshes',tris+' faces',Math.round(data.byteLength/1024)+' KiB')
}
