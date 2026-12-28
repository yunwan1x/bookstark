import * as T from 'three'
import {inTunnel,riverX} from './valley.js'
import {photo} from '../highway/highway-texture.js'
import {foliageAt} from '../city/greenery.js'
import {offset,rand} from '../city/geom.js'
const {sin,cos}=Math

// Terrain follows the world-space survey. The far and near ridges have
// distinct profiles and heights at every station to keep real parallax
// even in the mirrors or while a passenger is walking around the car.
function heights(road,s,side){
  const p=road.pose(s),x=p.x,z=p.z
  const inner=side===1,nearPlaza=inner&&(road.id==='G3park'||road.id==='G40bay')
  const spread=nearPlaza?Math.max(0,Math.min(1,(421-Math.abs(s-425))/94)):0
  const urban=Math.min(1,Math.max(0,(-z-4170)/720))
  const a=urban*Math.min(1,Math.max(0,(Math.abs(x-riverX(z))-142)/180))*(.66+.23*sin(z/419+side)+.13*cos(x/244))
  const ridge=a*(76+12*cos(z/67+x/42)+9*sin(x/22-z/36)+13*cos(x/96+z/163))
  const near=a*(24+9*cos(z/97+x/61)+5*sin(x/41-z/19))
  const foot=11+87*spread
  const cut=sin(z/553-x/438)*side>.16
  const point=(u,v)=>offset(p,u*side,v-p.y)
  return [
    point(foot,-.35),point(foot+9,.4*a-.28),
    point(foot+(cut?22:35),near*.61-.32),
    point(foot+61,near-.32),point(foot+103,near*.55-.32),
    point(foot+159,ridge*.69-.31),point(foot+238,ridge-.3),point(foot+311,ridge*.52-.32)
  ]
}
function bank(b,a,z,first,last){
  for(let j=0;j<a.length-1;j++){
    const stone=j===1&&a[j+1][1]-a[j][1]>8
    const id=stone?'cut':j>=2?'woodland':'turf'
    const scale=j>=2?28:6.8,h=j>=2?2+Math.floor(j/2):2
    b.quad(id,a[j],z[j],z[j+1],a[j+1],j>4?0x99a7a4:0xb8c1ae,
      [first/scale,0,last/scale,0,last/scale,h,first/scale,h])
  }
}
function trees(b,p,n,h){
  const c=[0xd3d7b6,0xdce4c8,0xc2d3c0,0xcdcbb7][n%4]
  foliageAt(b,{...p,y:h*.5-.48},h,n%4,n*.857,c)
  const foot=(a,v)=>[p.x+h*(a+.04),-.223,p.z+h*(v-.028)]
  b.quad('shade',foot(-.49,-.41),foot(.49,-.41),foot(.49,.41),foot(-.49,.41))
  // Low crossed leaf cards on the verge use the canopy atlas already
  // resident in the tree batch. The crown clearance envelope contains them.
  for(let i=0;i<2;i++){
    const [x,,z]=offset(p,(i?1:-1)*h*.24,0,-h*.18)
    const g=.94+rand(n,i)*1.21
    foliageAt(b,{...p,x,z,y:g*.46-.31},g,i?10:2,n*.723+i,0xb8c195)
  }
  if(n%2===0){
    const [x,,z]=offset(p,1.24,0,-.6)
    foliageAt(b,{...p,x,z,y:1.7},4.53,n%3+4,n*.311,c)
  }
}
// Footprints are deliberately tested without passing a floor height:
// the crown of a tree rooted beside a lower road can intersect a flyover.
// A 0.62-height envelope encloses both crossed cards and the smaller shrub.
function plant(net,put,p,id,clearance=Infinity){
  const n=net.nearest(p.x,p.z)
  if(n)clearance=Math.min(clearance,n.dist-(n.road.kind==='highway'?9.5:n.road.width*.5))
  const h=Math.min(6.2+rand(id)*8.5+Math.min(8,p.y*.69),(clearance-1.45)/.62)
  if(h>5.6)put(p,b=>trees(b,p,id,h))
}
function insideCourt(net,p){
  return net.express.sites.some(site=>{
    if(Math.abs(site.base.x-p.x)>430||Math.abs(site.base.z-p.z)>430)return false
    const {s,l}=site.local(p)
    return Math.abs(s)<369&&l>-1&&l<96
  })
}
function viaduct(b,p,w){
  const beam=(x,y,W,H,L,tint)=>{
    const [u,,v]=offset(p,x)
    b.cuboid({x:u,y,z:v,yaw:p.yaw},W,H,L,tint,'stone')
  }
  const h=p.y-1.43
  for(const i of [-1,1]){
    beam(i*w*.28,(h-.48)/2,.142*w,h+.49,1.94,0x94958e)
    beam(i*w*.28,h-.29,w*.184,.754,2.27,0xbcbab0)
  }
  beam(0,h,w*.92,.69,2.61,0x878880)
  beam(0,h+.42,w*.91,.27,2.04,0x565859)
}

// Two compact foothills close the flat horizon under the elevated east
// return. Fade down before either crossing of the adjacent through roads.
// Ground and crowns stay fixed in the same streamed cell in all cameras.
export function interchangeWoods(road,put){
  for(const side of [-1,1]){
    const start=side<0?918:676,end=2376
    const profile=s=>{
      const reach=Math.min(1,(s-start)/157,(end-s)/185)
      const lift=reach*(16+6*sin(s/119+side)+3*cos(s/46)+2*sin(s/31))
      return [32,53,81,109,139,172].map((d,i)=>{
        const f=i===0||i===5?0:1
        const {x,z}=road.pose(s,side*(d+f*9*sin(s/66+i)))
        const h=[0,.37,.81,1,.54,0][i]
        return [x,-.72+lift*h*(1+.19*sin(s/23+i)),z]
      })
    }
    let row=profile(start)
    for(let s=start;s<end;s+=16){
      const t=Math.min(s+16,end),first=row,last=row=profile(t)
      put({x:first[2][0],z:first[2][2]},b=>{
        for(let i=0;i<5;i++){
          b.quad('woodland',first[i],last[i],last[i+1],first[i+1],i>2?0x96a08c:0xb1b798,
            [s/21,i,t/21,i,t/21,i+1,s/21,i+1])
          if(!i||first[i][1]<.08)continue
          const seed=s*side+i*1.24
          if(rand(seed,5)<.27)continue
          const [x,y,z]=first[i],h=6+rand(seed,3)*9
          foliageAt(b,{x,y:y+h*.41,z,yaw:0},h,i===1?2:rand(seed)<.5?0:3,seed,0xb8c3a2)
        }
      })
    }
  }
}

// Along the high plateau the near roadside trees sit below the deck.
// Anchor intermittent stands in the surveyed ridge vertices instead of
// lifting the verge crowns into the air or moving them with the camera.
function ridgeTrees(b,row,s,side){
  for(const i of [3,5]){
    const [x,y,z]=row[i],seed=s*side+i*.613
    if(y<3||sin(seed/89)+rand(seed,4)<.06)continue
    const h=7+rand(seed,6)*8
    foliageAt(b,{x,y:y+h*.39,z,yaw:0},h,rand(seed)<.46?0:2,seed,0xa7b69a)
    if(rand(seed,1)<.53){
      foliageAt(b,{x:x+3,y:y+h*.19,z:z-1,yaw:0},h*.64,3,seed*.43,0x859674)
    }
  }
}

export function expressTerrain(net,put){
  let seed=200
  for(const r of net.roads){
    if(r.kind!=='highway')continue
    if(r.id==='returnRamp')interchangeWoods(r,put)
    const trunk=!r.custom
    if(trunk)for(const side of [-1,1]){
      let row=heights(r,0,side),s=0
      while(s<r.length){
        const t=Math.min(r.length,s+21),first=s,begin=row,end=heights(r,t,side)
        const p=r.pose(s)
        if(p.z< -4103)put(p,b=>{
          bank(b,begin,end,first,t)
          if(r.id==='G3south'&&first>4280&&first<11840&&!inTunnel({road:r,s:first},160))
            ridgeTrees(b,begin,first,side)
        })
        row=end;s=t
      }
    }
    for(let d=24;d<r.length;d+=42){
      const p=r.pose(d)
      if(p.y<2.25)continue
      const lower=net.nearest(p.x,p.z,0)
      if(lower&&lower.road!==r&&lower.y<p.y-2&&lower.dist<20)continue
      put(p,b=>viaduct(b,p,r.width))
    }
    for(const side of [-1,1])for(let d=7;d<r.length;d+=6+rand(seed++)*7){
      const id=seed,p=r.pose(d,side*(r.width*.5+8+rand(id,6)*12))
      if(!inTunnel({road:r,s:d},17)&&Math.abs(p.x-riverX(p.z))>53&&rand(id,1)>.17&&!insideCourt(net,p))plant(net,put,p,id)
    }
  }
  for(const site of net.express.sites){
    for(let s=-303;s<303;s+=6+rand(seed++)*6){
      const id=seed,q=site.bounds.find(k=>k.d>=s)
      for(const side of site.toll?[1,-1]:[1]){
        const p=side>0?q.r:q.l
        const clearance=10+rand(id,3)*10
        const [x,,z]=offset(p,side*clearance,0,rand(id,12)*3)
        const f={x,y:0,z,yaw:p.yaw}
        plant(net,put,f,id,clearance-3)
      }
    }
  }
}

// The main traffic deck and its shoulders belong to separate road cells.
// A single valley floor closes all gaps below the elevated ramps, even if
// only one of the two overlapping roads is visible from a mirror.
export function horizon(root,textures){
  const grass=photo(textures.verge)
  // Close the urban gaps as well, leaving a real opening for the B2
  // deck and ramp. A single indexed surface uses one draw in both views.
  const ground=new T.BufferGeometry(),points=[],uv=[],indices=[]
  // Kilometre-scale triangles spanning both clip planes can win the
  // depth test over the pavement in the low-resolution reversing camera.
  // Share grid edges across the B2 opening and preserve the world UVs.
  function axis(...edges){
    const values=[edges[0]]
    for(let i=1;i<edges.length;i++){
      const start=edges[i-1],span=edges[i]-start,n=Math.ceil(Math.abs(span)/384)
      for(let j=1;j<=n;j++)values.push(start+span*j/n)
    }
    return values
  }
  const xs=axis(-5160,-63,97,9040),zs=axis(1200,27,-27,-9330)
  for(const z of zs)for(const x of xs){
    const i=points.length/3,j=i+xs.length
    points.push(x,-.63,z)
    uv.push(x/10,-z/10)
    if(x===xs.at(-1)||z===zs.at(-1)||x===-63&&z===27)continue
    indices.push(i,i+1,j+1,i,j+1,j)
  }
  ground.setAttribute('position',new T.Float32BufferAttribute(points,3))
  ground.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  ground.setIndex(indices)
  ground.computeVertexNormals()
  const material=new T.MeshLambertMaterial({map:grass,color:0xabb497})
  const earth=new T.Mesh(ground,material)
  earth.name='北岭河谷'
  earth.receiveShadow=true
  earth.renderOrder=1
  const forest=photo(textures.ridge,4,false)
  forest.wrapS=T.MirroredRepeatWrapping
  forest.repeat.set(8,1)
  const ridgeMat=new T.MeshLambertMaterial({color:0x95a797,map:forest,alphaTest:.29,side:T.DoubleSide})
  const geo=new T.CylinderGeometry(446,446,221,128,1,true)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)
    const v=.74+.18*sin(x*.017)+.14*cos(z*.012)
    pos.setY(i,pos.getY(i)*v)
  }
  const ridge=new T.Mesh(geo,ridgeMat)
  ridge.name='北岭远山'
  root.add(earth,ridge)
  return {forest,update(p,highway){
    earth.visible=p.y==null||p.y> -1.4
    ridge.visible=p.z< -1860
    if(ridge.visible){
      const scale=Math.min(1,Math.max(.64,(-p.z-1270)/1140))
      ridge.scale.setScalar(scale)
      ridge.position.set(p.x,61*scale,p.z)
    }
  },dispose(){
    for(const m of [earth,ridge]){
      m.removeFromParent()
      m.geometry.dispose();m.material.map.dispose();m.material.dispose()
    }
  }}
}
