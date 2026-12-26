import {mountain,portal} from './mountain.js'
import {offset,rand} from '../city/geom.js'
import {foliageAt} from '../city/greenery.js'
import {riverX,riverWidth,tunnels} from './valley.js'

function banks(net,put){
  const at=(z,d=0,h=-.125)=>[riverX(z)+d,h,z]
  for(let z=-7800;z<1100;z+=10){
    const w=riverWidth(z),v=riverWidth(z+10),x=riverX(z)
    const b0=at(z,-w),b1=at(z,w),b2=at(z+10,v),b3=at(z+10,-v)
    const t=z/10
    put({x,z},b=>{
      b.quad('water',b0,b1,b2,b3,0xcce5ed,[-40,t,40,t,40,t+1,-40,t+1])
      for(const side of [-1,1]){
        const p=(d,h)=>at(z,side*(w+d),h),q=(d,h)=>at(z+10,side*(v+d),h)
        b.quad('stone',p(0,-.6),q(0,-.6),q(0,.18),p(0,.18),0x939489)
        b.quad('turf',p(0,.18),q(0,.18),q(30,-.18),p(30,-.18),0x819074,[0,0,0,2,5,2,5,0])
        if(z< -1750)continue
        b.quad('stone',p(1,.21),q(1,.21),q(4,.21),p(4,.21),0xb9b6ad)
        const [edge]=p(.46,.18)
        const test=net.nearest(edge,z)
        if(test&&test.dist<test.road.width*.5+10)continue
        for(const h of [.52,.96]){
          b.quad('metal',p(.46,h),q(.46,h),q(.46,h+.077),p(.46,h+.077),0x605e54)
        }
        for(let j=0;j<3;j++){
          const blend=j/3
          const x=edge+(q(.46)[0]-edge)*blend
          b.cuboid({x,y:.64,z:z+10*blend,yaw:0},.12,.99,.12,0x787568,'stone')
        }
        const seed=z+side*23.73
        const count=rand(seed,4)<.21?0:rand(seed,3)<.52?2:1
        for(let j=0;j<count;j++){
          const d=5.5+rand(seed,j)*5+j*6.5
          const k=z+rand(seed,j+5)*9
          const x=riverX(k)+side*(riverWidth(k)+d)
          const h=5+rand(seed,j+9)*6
          const kind=[0,1,2,3,8,9][Math.floor(rand(seed,j+11)*6)]
          foliageAt(b,{x,y:.11+h*.48,z:k,yaw:0},h,kind,seed, j?0x99ab83:0xb2bd85)
          const r=h*.47
          b.quad('shade',[x-r,.208,k-r],[x+r,.208,k-r],[x+r,.208,k+r],[x-r,.208,k+r])
          if(rand(seed,j+13)>.38)foliageAt(b,{x:x+.97,y:.91,z:k+1.45,yaw:0},2.33,10,k,0x95a876)
        }
      }
    })
  }
  for(const road of net.roads)if(road.channel)for(const d of [-25,0,25]){
    const p=road.pose(road.channel+d)
    put(p,b=>{
      for(const sign of [-1,1]){
        const [x,,z]=offset(p,sign*road.width*.31)
        b.cuboid({...p,x,z,y:(p.y-1.4)*.5},1.38,p.y+.6,1.29,0xa7a7a1,'stone')
      }
      b.cuboid({...p,y:p.y-.56},road.width,.88,2.36,0x838580,'stone')
    })
  }
}

// A pair of vaulted bores with a common central wall on the existing median.
// Cross-sections follow grade and heading, including the lamp runs and coping.
function bore(road,start,end,put){
  mountain(road,start,end,put)
  for(let s=start;s<end;s+=8){
    const t=Math.min(end,s+8),p=road.pose(s),q=road.pose(t)
    const points=(pose,k,x,h)=>offset(pose,x*k,h)
    const face=s===start||t===end
    put(p,b=>{
      for(const k of [1,-1]){
        const ribbon=(x,h,u,v,mat,col)=>{
          b.quad(mat,points(p,k,x,h),points(q,k,x,h),points(q,k,u,v),points(p,k,u,v),col)
        }
        const joint=(s-start)%32===0
        const tone=joint?0x62696d:0x747c7c
        for(const x of [.31,9.42]){
          ribbon(x,0,x,.38,'stone',0x313e40)
          ribbon(x,.38,x,1.09,'stone',0x455356)
          ribbon(x,1.09,x,1.36,'enamel',0x447b70)
          ribbon(x,1.36,x,3.9,'stone',tone)
          ribbon(x,3.9,x,4.4,'stone',0x414646)
          const inset=x<4?.092:-.092
          for(const h of [3.55,3.72])ribbon(x+inset,h,x+inset,h+.065,'metal',0x303839)
          // Periodic fire cabinet, recessed frame and illuminated number strip.
          if(x>4&&joint&&s>start+8&&t<end-8){
            for(const [h,w,l,c,mat,d] of [[1.65,1.48,1.08,0x393b38,'metal',.03],
              [1.64,1.26,.91,0xad3c2e,'enamel',.078],[2.53,.19,1,0xd7f7e2,'light',.11]]){
              const [X,Y,Z]=offset(p,k*(x-d),h,3)
              b.cuboid({x:X,y:Y,z:Z,yaw:p.yaw},.068,w,l,c,mat)
            }
          }
          const a=offset(p,k*x,1.9)
          b.cuboid({...p,x:a[0],y:a[1],z:a[2]},.069,.17,.39,0xffda78,'light')
        }
        const arc=a=>[4.865-4.555*Math.cos(a),4.4+2.58*Math.sin(a)]
        for(let i=0;i<12;i++){
          const a=arc(i*Math.PI/12),u=arc((i+1)*Math.PI/12)
          ribbon(...a,...u,'stone',i===0||i===11?tone:joint?0x363d40:0x44494c)
        }
        for(const x of [1.5,8.23]){
          const a=offset(p,x*k,5.73,2)
          b.cuboid({...p,x:a[0],y:a[1],z:a[2]},.23,.079,3.22,0xffefc6,'light')
        }
        if(face)portal(b,road,s===start?p:q,s===start?-1:1,k)
      }
    })
  }
}
export function landscape(net,put){
  banks(net,put)
  for(const [id,a,b] of tunnels)bore(net.get(id),a,b,put)
}
