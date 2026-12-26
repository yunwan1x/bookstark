import * as T from 'three'
import {boxes,mesh,randomSequence} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {elevation} from './city.js'

// Trace the waterline along the developed side of the harbour. Each strip joins
// the next at a shared vertex, including where the depth grid changes direction.
export function port(root,region,surface,materials){
  const rand=randomSequence(966)
  const base=-region.elevation
  const edge=surfaceBatch(),road=surfaceBatch(),infill=surfaceBatch(),warehouses=[],shelters=[],trees=[],markings=[]
  let previous=null
  for(let s=20200;s<26400;s+=50){
    let x=8140
    while(x<10800&&surface(x,s)<base+2.8)x+=12
    if(x>=10800){previous=null;continue}
    x-=39
    const h=base+4.9
    if(previous!==null && Math.abs(x-previous)<175) {
      const a=previous
      const slab=(mat,l,r,y,color,repeat=1)=>{
        mat.quad([a+l,y,-s+50],[a+r,y,-s+50],[x+r,y,-s],[x+l,y,-s],color,[0,0,1,0,1,repeat,0,repeat])
      }
      // Extend the landside surface below the road and low building plots.
      // The course of the local seawall has finer samples than the DEM mesh.
      const t0=(s-50)/355,t1=s/355
      infill.quad([a+71,base+2.33,50-s],[a+385,base+2.33,50-s],
        [x+385,base+2.33,-s],[x+71,base+2.33,-s],0xbdc3c0,
        [a/355,t0,(a+314)/355,t0,(x+314)/355,t1,x/355,t1])
      slab(road,0,85,h,0xb2b4b5)
      slab(edge,8,29,h+.12,0x444d54)
      slab(edge,8,8.5,h+.16,0xf5deb0)
      slab(edge,17.7,18.2,h+.16,0xd7c99c)
      slab(edge,28,28.5,h+.16,0xefefdf)
      for(const d of [0,84]){
        edge.quad([a+d,base-2,-s+50],[a+d,h+.35,-s+50],[x+d,h+.35,-s],[x+d,base-2,-s],0x666968)
      }
      slab(edge,0,1.8,h+.36,0xe2dfd3)
      const junction=Math.floor(s/245)*245
      if(junction>s-50&&Math.abs(x-a)<75){
        const start=T.MathUtils.lerp(a,x,(junction-s+50)/50)+22
        let height=h+.22
        for(let offset=0;offset<325;offset+=25){
          const left=start+offset,right=left+25
          const ground=surface(right,junction)
          if(ground<base+2.3 || Math.abs(ground-height)>4)break
          const next=Math.max(ground+.65,h+.22)
          for(const [l,r,tint] of [[-12,-9,0xb1b4b1],[-9,9,0x525962],[9,12,0xb1b4b1]]){
            edge.quad([left,height,l-junction],[left,height,r-junction],
              [right,next,r-junction],[right,next,l-junction],tint)
          }
          if(offset%50===0)markings.push([left+8,height+1.1,5-junction,5.2,1.86,2.4,0xe6e5df])
          height=next
        }
      }
      for(let i=0;i<8;i++) {
        if(Math.abs(50-s-i*6.25+Math.round(s/245)*245)<13)continue
        const tx=T.MathUtils.lerp(a,x,i/8)
        const size=3+rand()*5
        trees.push([tx+34+rand()*6,h+size*.48,50-s-i*6.25,size*.94,size,size*.93,i%2?0x446439:0x2b533d])
        if(i%3===0)markings.push([tx+3,h+.58,50-s-i*6.25,.9,1.1,.92,0xb99c45])
        if(rand()<.3)markings.push([tx+(i%2?13:23),h+1.14,50-s-i*6.25,2.4,1.92,5.4,i%3?0xd2d7d1:0x7a3445])
      }
      if(s%350===0&&Math.abs(x-a)<35){
        const len=104+rand()*80
        markings.push([x-len/2,base+1.78,25-s,len+2,3.62,37,0x84837e])
        warehouses.push([x-len*.48,base+7.4,25-s,len*.76,7.7,26,0xf7f9fb])
        shelters.push([x-len*.48,base+11.6,25-s,len*.79,1.66,28,0xe5e8ea])
        for(let i=0;i<6;i++)markings.push([x-i*len/6,base+2,5-s,2.5,5.6,2.5,0x30383c])
      }
    }
    previous=x
  }
  mesh(root,infill.geometry(),new T.MeshLambertMaterial({map:materials.streets,vertexColors:true,side:T.DoubleSide}))
  mesh(root,edge.geometry(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh(root,road.geometry(),new T.MeshLambertMaterial({map:materials.roof,vertexColors:true,side:T.DoubleSide}))
  boxes(root,elevation(materials.office,true),warehouses)
  boxes(root,new T.MeshLambertMaterial({map:materials.roof}),shelters)
  boxes(root,new T.MeshLambertMaterial(),markings)
  const grove=boxes(root,new T.MeshLambertMaterial(),trees)
  grove.geometry.dispose()
  grove.geometry=new T.IcosahedronGeometry(.68,0)
}
