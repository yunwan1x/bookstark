import {cabinet,ventilators} from './express-tunnel.js'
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
        const bay=(s-start)/8
        const u0=(s-start)/16,u1=(t-start)/16
        const lining=(x,h,u,v,y,z,col)=>b.quad('lining',
          points(p,k,x,h),points(q,k,x,h),points(q,k,u,v),points(p,k,u,v),
          col,[u0,y,u1,y,u1,z,u0,z])
        const tile=road.id==='G3'?0:.5
        const colour=bay%5===0?0xe1e5e7:0xeff1f2
        for(const x of [.31,9.42]){
          const endTile=tile+(t-s)/16
          b.quad('lining',points(p,k,x,0),points(q,k,x,0),points(q,k,x,4.4),points(p,k,x,4.4),
            colour,[tile,0,endTile,0,endTile,1/3,tile,1/3])
          const step=x<4?1:-1
          // Angle-iron brackets hold the tray off the wall. Flush studs
          // sit above the kerb, with different reflectors on each edge.
          ribbon(x,3.524,x+step*.153,3.524,'metal',0x343d40)
          ribbon(x+step*.153,3.524,x+step*.153,3.658,'metal',0x7e888a)
          ribbon(x+step*.091,3.71,x+step*.091,3.777,'rubber',0x282e32)
          const at=(u,h,d)=>offset(p,k*(x+step*u),h,d)
          b.quad('metal',at(.156,3.498,.09),at(.156,3.811,.09),at(.156,3.811,.206),at(.156,3.498,.206),0x9ca098)
          for(const side of [-1,1]){
            b.quad('light',at(.012,.671,.65+.11*side),at(.097,.671,.65),at(.097,.789,.65),
              at(.012,.789,.65+.11*side),x<4?0xffcc5e:0xfff6d7)
          }
          if(x>4&&bay%6===4&&t<end-7)cabinet(b,p,k)
        }
        if(bay%20===10&&t<end-12)ventilators(b,road.pose(s+4),k)
        const arc=a=>[4.865-4.555*Math.cos(a),4.4+2.58*Math.sin(a)]
        for(let i=0;i<12;i++){
          const a=arc(i*Math.PI/12),u=arc((i+1)*Math.PI/12)
          lining(...a,...u,1/3+i/18,1/3+(i+1)/18,bay%4===0?0xbdc2c4:0xd1d4d4)
        }
        for(const x of [1.5,8.23]){
          // A continuous mounting channel follows the same chords as
          // the vault. Its diffuser sits just below the metal housing.
          const l=x-.115,r=x+.115
          ribbon(l,6.23,l,5.68,'metal',0x43484c)
          ribbon(r,6.23,r,5.68,'metal',0x43484c)
          ribbon(l,5.73,r,5.73,'metal',0x646b70)
          const lens=(u,d)=>{
            const a=points(p,k,u,5.69),z=points(q,k,u,5.69)
            return a.map((v,i)=>v+(z[i]-v)*d/(t-s))
          }
          b.quad('light',lens(l,.39),lens(r,.39),lens(r,3.61),lens(l,3.61),0xffefc6)
          if(face){
            const at=(u,h)=>points(s===start?p:q,k,u,h)
            b.quad('metal',at(l,5.68),at(r,5.68),at(r,6.23),at(l,6.23),0x414649)
          }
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
