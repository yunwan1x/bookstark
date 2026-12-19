import * as T from 'three'
import {canopyAtlas,leafMaterial,photo} from '../highway/highway-texture.js'
import {tile,rough,block,cover} from './street-kit.js'
import {registerStreetCanopy} from '../../rendering/static-sun-shadow.js'

// Tiered crowns, strapped trunks and ground planting. All clusters are
// fixed in the street so two eyes, all mirrors and every shadow agree.
export function streetGarden(root,ceiling,textures,stone,shadeTrees){
  let seed=11479
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const V=T.Vector3
  const bark=rough(tile(textures.fixtures,0),0xd3cbc2,.058,.95)
  const soil=rough(photo(textures.groundcover,8),0xc4bfad,.031,.91)
  soil.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 gardenBed;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        gardenBed=vec3(position.x,modelMatrix[3].y,position.z);
      `)
    shader.fragmentShader='varying vec3 gardenBed;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        float aroundRoot=smoothstep(.123,.441,length(gardenBed.xz));
        diffuseColor.rgb*=gardenBed.y<.213?.28+.66*aroundRoot:.63;
      `)
  }
  soil.customProgramCacheKey=()=> 'tree well'
  const atlas=canopyAtlas(textures)
  const foliage=leafMaterial(atlas)
  registerStreetCanopy(foliage,atlas)
  const batches=[[],[]],axis=new V(0,1,0),p=new T.Object3D()
  const beds={a:[],v:[],c:[],i:[]},crowns={a:[],v:[],c:[],i:[]}
  function wood(a,b,r,high=true){
    const d=b.clone().sub(a)
    p.position.lerpVectors(a,b,.5)
    p.scale.set(r,d.length()*1.065,r)
    p.quaternion.setFromUnitVectors(axis,d.normalize())
    p.updateMatrix()
    batches[+high].push(p.matrix.clone())
  }
  function leaves(batch,id,centre,w,h,angle,tilt=0,tone=1,twist=0){
    const n=batch.a.length/3
    const du=(id%4)*.25,dv=(3-Math.floor(id/4))*.25
    const a=Math.cos(angle),b=Math.sin(angle)
    const lean=Math.sin(tilt),rise=Math.cos(tilt),flip=random()<.5
    for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
      const u=(x-.5)*w+twist*h*y,d=h*y
      batch.a.push(centre.x+a*u-b*lean*d,centre.y+rise*d,centre.z+b*u+a*lean*d)
      batch.v.push(du+(flip?1-x:x)*.25,dv+y*.25)
      const s=tone*(.68+.39*y)
      batch.c.push(s,s,s*.96)
    }
    batch.i.push(n,n+1,n+2,n,n+2,n+3)
  }
  function bush(o,base,scale=1){
    const earth=cover(root,block(o.w-.18,.06,o.l-.18,1.65),soil,o.x,base-.032,o.z,o.name,false)
    earth.name='Ground cover'
    // Low leaves form a continuous skirt. Their inclination and heights
    // vary along both rims to soften the join with the masonry.
    for(const dir of [-1,1])for(let d=.188;d<o.w-.115;d+=.125+random()*.115){
      const v=random(),density=.63+.25*random()
      const root=new V(o.x+d-o.w/2,base-.034,o.z+dir*(o.l/2-.216-.071*random()))
      const w=.208+.166*random(),h=.216+.168*v
      leaves(beds,v<.31?5:v<.57?12:6,root,w,h,random()*1.59-.81,dir*(.18+.26*random()),density,.12)
      leaves(beds,v<.48?6:10,root,w*1.04,h*.93,.54+random()*1.84,dir*.13,density*.93,-.09)
    }
    const n=Math.max(2,Math.ceil((o.w-.24)/.36)),rows=o.l>1.14?2:1
    for(let i=0;i<n;i++)for(let r=0;r<rows;r++){
      const x=o.x+(o.w-.56)*((i+.5)/n-.5)+.113*(random()-.5)
      const z=o.z+(.5-r)*(rows-1)*.47+.17*(random()-.5)
      const root=new V(x,base-.059,z)
      const size=(.43+.27*random()+.071*Math.sin(i*.72))*scale
      const id=random()<.8?6:random()<.6?10:11
      const tone=.74+.33*random()
      for(let layer=0;layer<3;layer++){
        leaves(beds,id,root,size*1.21,size,layer*1.047+.23*random(),.15*(random()-.5),tone)
      }
      if(random()>.26)leaves(beds,random()<.55?14:15,root,.48,size*(1.04+.43*random()),random()*3,.28,tone*1.21)
      if(r===0||i%3===0){
        const sign=i%2?1:-1
        const outside=new V(x,base-.025,o.z+sign*(o.l*.5-.202))
        leaves(beds,random()<.74?10:5,outside,.242,.208+.132*random(),random()*2.1-1.05,sign*.15,.84)
      }
    }
  }
  function tree(o){
    const {x,z}=o
    const at=(u,y,v)=>new V(x+u,y,z+v)
    const pit=cover(root,block(o.w,.18,o.l,.58),stone,x,.09,z,o.name)
    const earth=cover(root,block(o.w-.1,.013,o.l-.1,1.45),soil,x,.181,z,null,false)
    earth.name='Tree soil'
    const bend=.15*(random()-.5),step=.082*(random()-.5)
    const top=at(bend,2.35+.34*random(),step)
    const trunk=new T.CylinderGeometry(.129,.182,top.y,22,18)
    const {position,uv}=trunk.attributes
    for(let i=0;i<position.count;i++){
      const v=uv.getY(i),u=uv.getX(i)
      const width=1+.097*Math.sin(31.416*u+.6*v)+.045*Math.cos(56.55*u+3.7*v)+.31*(1-v)**9
      position.setX(i,position.getX(i)*width+bend*v-.021*Math.sin(3.14*v))
      position.setZ(i,position.getZ(i)*width+step*v+.018*Math.sin(5.2*v))
      uv.setY(i,v*2.59)
    }
    trunk.computeVertexNormals()
    cover(root,trunk,bark,x,top.y*.5,z,o.name)
    pit.name='Tree pit'
    for(let i=0;i<8;i++){
      const a=i*2.4,rad=.181+.132*random(),s=Math.sin(a),c=Math.cos(a)
      const origin=at(c*rad,.171,s*rad)
      wood(at(.133*c,.234,.133*s),origin,.056,false)
      leaves(beds,7,origin,.148,.146+random()*.107,a+.9,random()-.5,.91)
    }
    // Forked woody stems, smaller branches and clusters at several depths.
    // Their lower ends overlap the trunk or a supporting branch.
    const angle=random()*6.28
    for(let i=0;i<7;i++){
      const a=i*2.40+angle
      const r=i===0?.17:.48+.30*random(),c=Math.cos(a),s=Math.sin(a)
      const l=i===0?1.59:.57+.49*random()
      const join=top.clone().add(new V(c*r,l,s*r))
      wood(top.clone().add(new V(0,-.22*random(),0)),join,i===0?.122:.067+.023*random())
      for(let k=0;k<4;k++){
        const q=a+1.68*(random()-.5)
        const length=.238+random()*.55
        const b=join.clone().add(new V(Math.cos(q)*length,.203+.437*random(),Math.sin(q)*length))
        wood(join,b,.027+.016*random())
        const mid=join.clone().lerp(b,.39)
        const size=1.07+.672*random(),tint=.83+.337*random()
        leaves(crowns,i%3===0?12:4,mid,size*1.13,size,q+.6,.75*random()-.4,tint,random()*.3-.12)
        leaves(crowns,k%2?13:12,mid,size,size*1.11,q+2.22,-.66+.74*random(),tint)
        leaves(crowns,k%2?15:5,b,.99,size*.72,q+.8,random()-.5,tint)
      }
    }
  }
  function distant(x,z,scale=1){
    const side=random()*2.4
    const centre=new V(x,.035,z)
    const h=scale*(5.6+3.59*random()),w=h*(.54+.29*random())
    const id=random()<.57?Math.floor(random()*4):8+Math.floor(2*random())
    for(const a of [side,side+1.57,side+2.4])leaves(crowns,id,centre,w,h,a,0,1)
  }
  // Pavement trees stand closer to the shops than the background woodland.
  // Keep each crown inside its planting strip. The central branches are
  // actual geometry so a grazing view never bisects the trunk with a sign.
  function avenue({x,z,h,rx,rz,key}){
    const at=(u,y,v)=>new V(x+u*rx,y,z+v*rz)
    const fork=at(.046*Math.sin(x),2.29,.041)
    wood(at(0,.15,0),fork,.153,false)
    const tip=at(-.063,h*.849,-.028)
    wood(fork,tip,.105)
    for(let i=0;i<7;i++){
      const a=i*2.39+key,c=Math.cos(a),s=Math.sin(a)
      const y=(h-2.3)*(.21+.055*i+.071*Math.sin(key*6.1+i*1.773+x))+2.3
      const radius=.41+.193*Math.sin(x+key*i)
      const joint=at(c*radius,y,s*radius)
      wood(fork.clone().lerp(tip,i*.068),joint,.068-i*.004)
      const base=joint.clone()
      base.y-=.39
      const tile=key%3===0?[13,5,6,13,4,6,5][i]:[4,12,5,13,12,4,5][(i+key)%7]
      for(const t of [a+.38,a+1.95]){
        const size=Math.min(1.76+.44*Math.sin(i*2.33+key),(h-base.y)*.95)
        const extent=.982-radius
        const breadth=2*extent/Math.hypot(Math.cos(t)/rx,Math.sin(t)/rz)
        leaves(crowns,tile,base,breadth,size,t,0,.78+.166*Math.sin(i+.91*key)+.14*Math.sin(x))
      }
    }
    for(let i=0;i<3;i++){
      const a=key*.66+i*Math.PI/3
      const u=1.42/Math.hypot(Math.cos(a)/rx,Math.sin(a)/rz)
      leaves(crowns,key%3===1?12:4,at(0,h*.62,0),u,h*.38,a,0,.94)
    }
  }
  function finish(){
    shadeTrees?.(atlas.image,crowns)
    for(const [i,list] of batches.entries()){
      if(!list.length)continue
      const mesh=new T.InstancedMesh(new T.CylinderGeometry(.53,1,1,9),bark,list.length)
      list.forEach((m,i)=>mesh.setMatrixAt(i,m))
      mesh.receiveShadow=mesh.castShadow=true
      ;(i?ceiling:root).add(mesh)
    }
    for(const b of [beds,crowns]){
      if(!b.i.length)continue
      const geom=new T.BufferGeometry()
      geom.setAttribute('position',new T.Float32BufferAttribute(b.a,3))
      geom.setAttribute('uv',new T.Float32BufferAttribute(b.v,2))
      geom.setAttribute('color',new T.Float32BufferAttribute(b.c,3))
      geom.setIndex(b.i);geom.computeVertexNormals()
      const mesh=cover(b===beds?root:ceiling,geom,foliage,0,0,0)
      mesh.name=b===beds?'Roadside planting':'Street tree canopy'
      mesh.raycast=()=>{}
    }
  }
  return {tree,bush,distant,avenue,finish}
}
