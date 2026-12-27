import * as T from 'three'
import {boxes,mesh,randomSequence} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {elevation} from './city.js'

// Trace the waterline along the developed side of the harbour. Each strip joins
// the next at a shared vertex, including where the depth grid changes direction.
export function port(root,region,surface,materials){
  const rand=randomSequence(966),detail=randomSequence(1892)
  const base=-region.elevation
  const edge=surfaceBatch(),road=surfaceBatch(),infill=surfaceBatch(),warehouses=[],shelters=[],trees=[],markings=[]
  let previous=null
  const furniture=[],canopies=surfaceBatch()
  function vehicle(x,z,level,angle,long){
    const length=long?10.5:4.9,high=long?2.95:1.56
    const tint=[0xb53b33,0xdfded4,0x556a74,0xcfaa69,0xcdd6d9][Math.floor(detail()*5)]
    furniture.push([x,level+.56,z,2.18,.96,length,tint,angle],
      [x,level+high*.66,z,2.1,high*.47,length*(long?.95:.71),0x243e49,angle],
      [x,level+high,z,2.15,.25,length*(long?.98:.59),long?0xe6ded1:tint,angle])
  }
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
      slab(edge,0,1.8,h+.36,0xc5c2b6)
      slab(edge,30,44,h+.12,0x74815a)
      slab(edge,45,50,h+.13,0xaa9883)
      slab(edge,50,84,h+.12,0x788064)
      // Tide stain, fenders and coping track the embankment rather than
      // floating on a separate rectangular strip.
      for(const [low,high,tone] of [[-.6,.85,0x293e3c],[.85,2.1,0x4b5551],[4.3,4.85,0xc5bbb0]])
        edge.quad([a-.23,base+low,50-s],[a-.23,base+high,50-s],[x-.23,base+high,-s],[x-.23,base+low,-s],tone)
      for(let i=0;i<5;i++){
        const u=(i+.5)/5,px=a+(x-a)*u,pz=50*(1-u)-s
        furniture.push([px-.4,base+2.25,pz,1.4,4.7,1.2,0x263033],
          [px+1,h+.92,pz,.28,1.5,.28,0x797f84])
        const span=Math.hypot(x-a,50),angle=Math.atan((a-x)/50)
        furniture.push([px+1,h+1.68,pz,.19,.19,span/5+.2,0xdad6c9,angle])
        for(const lane of [13,23])furniture.push([px+lane,h+.22,pz,.28,.07,4.8,0xd0cbbf,angle])
        if((i===1||i===4)&&Math.abs(pz+Math.round(-pz/245)*245)>15){
          const size=7+detail()*5
          trees.push([px+60+detail()*10,h+size*.43,pz,size*1.34,size,size*1.2,detail()<.5?0x506940:0x3f5034])
        }
      }
      const junction=Math.floor(s/245)*245
      if(junction>s-50&&Math.abs(x-a)<75){
        const start=T.MathUtils.lerp(a,x,(junction-s+50)/50)+22
        let height=h+.22,run=0
        for(let offset=0;offset<325;offset+=25){
          const left=start+offset,right=left+25
          const ground=surface(right,junction)
          if(ground<base+2.3 || Math.abs(ground-height)>4)break
          const next=Math.max(ground+.65,h+.22)
          for(const [l,r,tint] of [[-12,-9,0xb1b4b1],[-9,9,0x525962],[9,12,0xb1b4b1]]){
            edge.quad([left,height,l-junction],[left,height,r-junction],
              [right,next,r-junction],[right,next,l-junction],tint)
          }
          // Cut edges continue down to the terrain on a rising street.
          for(const sign of [-1,1]){
            const z=12*sign-junction
            edge.quad([left,height,z],[left,height-5,z],[right,next-5,z],[right,next,z],0x676969)
          }
          run+=25
          if(offset%50===0)vehicle(left+8,5-junction,height+(next-height)*.32,Math.PI/2,false)
          if(offset>38){
            for(const dir of [-1,1]){
              const shade=7+detail()*7,z=dir*16-junction
              trees.push([left+9,surface(left+9,-z)+shade*.34,z,shade,shade,shade*.9,0x455a35])
            }
          }
          height=next
        }
        if(run>60){
          const u=start+run
          furniture.push([u-2,height+.57,-junction,.55,1.15,23,0xc4bfb1],
            [u-2,height-2.3,-junction,4,4.6,24,0x727579])
          for(const dir of [-1,1]){
            const v=dir*17-junction
            furniture.push([u-16,height+4.2,v,26,11,8,0xaca397],[u-16,height+9.95,v,27,.64,9,0xc5c2bb],
              [u-16,height+5.1,v-dir*4.1,22,2.5,.25,0x455661])
          }
        }
      }
      for(let i=0;i<8;i++) {
        if(Math.abs(50-s-i*6.25+Math.round((s-50+i*6.25)/245)*245)<13)continue
        const tx=T.MathUtils.lerp(a,x,i/8)
        const size=5+rand()*5
        trees.push([tx+34+rand()*6,h+size*.48,50-s-i*6.25,size*.94,size,size*.93,i%2?0x446439:0x2b533d])
        if(i%3===0)markings.push([tx+3,h+.58,50-s-i*6.25,.9,1.1,.92,0xb99c45])
        if(rand()<.3)vehicle(tx+(i%2?13.9:22.4),50-s-i*6.25,h+.17,Math.atan((a-x)/50),i===4)
        if(i===3)furniture.push([tx+30,h+4.8,50-s-i*6.25,.32,9.5,.32,0x8b9391],
          [tx+28.5,h+9.5,50-s-i*6.25,3.5,.36,.82,0xd9d7c5])
      }
      if(s%350===0&&Math.abs(x-a)<35){
        const len=104+rand()*80
        // The quay can move laterally across the width of a pier. Embed the
        // deck at both corners while keeping the shed clear of the seawall.
        const outer=Math.min(x,a),inner=Math.max(x,a),span=len+inner-outer
        markings.push([inner-span/2,base+1.78,25-s,span+2,3.62,37,0x84837e])
        warehouses.push([outer-len*.48,base+7.4,25-s,len*.76,7.7,26,0xf7f9fb])
        const mid=25-s,center=outer-len*.48,half=len*.398
        // Curved, standing-seam ferry hall roofs, with raised daylight
        // strips and vertical stiffeners tying down the shaded sides.
        const roof=(u,v)=>[center+u,base+13.76-v*v*.014,mid+v]
        for(let j=-5;j<5;j++){
          const start=j*3,end=start+3
          canopies.quad(roof(-half,start),roof(half,start),roof(half,end),roof(-half,end),
            j===-1||j===0?0x6e959f:j%2?0xbdc5c4:0xd0d4d0)
        }
        for(let i=-1;i<=1;i+=2){
          furniture.push([center,base+9.65,mid+i*13.55,half*2,.76,1.68,0xced2c9],
            [center,base+6.35,mid+i*13.55,half*2,.45,1.34,0xbac4ba],
            [center,base+4.3,mid+i*15,half*2,1.45,2.8,0x45696d])
          for(let j=-half;j<=half;j+=9)
            furniture.push([center+j,base+7.4,mid+i*13.5,.73,7.8,.85,0xdad8cb])
          for(let k=0;k<6;k++)furniture.push([outer-len*.93,base+4.1,mid+i*(1+k*2.45),3.6,.85,1.3,0xc2a04b])
          furniture.push([outer-len*.89,base+6,mid+16*i,1.1,12,1.1,0x596263],
            [outer-len*.89,base+12,mid+16*i,1.6,1.34,1.6,0xcca04c])
        }
        for(let j=-half+8;j<half;j+=10)
          for(let k=-4;k<=4;k++)furniture.push([center+j,base+13.97-k*k*.126,mid+k*3,.28,.26,3.12,0x758688])
        for(const i of [-1,1])shelters.push([center+half*i,base+11.72,mid,1.88,2.56,19.25,0xc6cbcb])
        // Repeated rubber bumpers at mooring height on the seaward face.
        for(let j=-2;j<=2;j++)furniture.push([outer-len-1,base+1.98,mid+j*7,1.48,5.1,2.9,0x2a3334])
        for(let i=0;i<6;i++)markings.push([outer-i*len/6,base+2,5-s,2.5,5.6,2.5,0x30383c])
      }
    }
    previous=x
  }
  mesh(root,canopies.geometry(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  boxes(root,new T.MeshLambertMaterial(),furniture)
  mesh(root,infill.geometry(),new T.MeshLambertMaterial({map:materials.streets,vertexColors:true,side:T.DoubleSide}))
  mesh(root,edge.geometry(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh(root,road.geometry(),new T.MeshLambertMaterial({map:materials.roof,vertexColors:true,side:T.DoubleSide}))
  boxes(root,elevation(materials.office,true),warehouses)
  boxes(root,new T.MeshLambertMaterial({map:materials.roof}),shelters)
  boxes(root,new T.MeshLambertMaterial(),markings)
  // Irregular clumps at street scale. Use the same low-poly crown for the
  // main trunk and off-centre branches to keep the grove in one draw.
  const canopy=new T.IcosahedronGeometry(.63,0)
  const attr=canopy.attributes.position
  for(let k=0;k<attr.count;k++){
    const x=attr.getX(k),y=attr.getY(k),z=attr.getZ(k)
    const scale=1+.14*Math.sin(x*5+z*7+y*8)
    attr.setXYZ(k,x*scale,y*scale,z*scale)
  }
  canopy.computeVertexNormals()
  const count=trees.length
  for(let k=0;k<count;k++){
    const tree=trees[k],[x,y,z,w,h,d]=tree
    const angle=detail()*Math.PI*2
    tree.push(angle)
    tree[4]*=.79+detail()*.33
    tree[3]*=1.19
    trees.push([x+.43*w*Math.cos(angle),y+.19*h,z+.43*d*Math.sin(angle),w*.79,h*.76,d*.8,
      k%2?0x556f39:0x395a37,-angle])
  }
  boxes(root,new T.MeshLambertMaterial(),trees,canopy)
}
