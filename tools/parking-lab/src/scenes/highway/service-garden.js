import * as T from 'three'
import {tex} from '../city/geom.js'
import {foliageAt} from '../city/greenery.js'
import {spurPath} from './highway-stops.js'
import {tube,lightingMast} from './stop-metal.js'
import {promenade,entrance,islands,islandEdges,pumpDivider,courtLights} from './service-plan.js'
const steel=0x465156,wood=0x935830,stone=0xb9aa8f,cream=0xe1d5ba
function plant({point,b,basis},x,y,d,h,i,a){
  const [X,Y,Z]=point(x,y+h*.5,d)
  const color=[0xc9e0ad,0xf0efc4,0xe2f4c6,0xdcd8a6][Math.abs(Math.floor(d))%4]
  foliageAt(b,{x:X,y:Y,z:Z,yaw:basis(d).yaw},h,i,a,color)
}
function shrubbery(t,x,d,w,l){
  const {box}=t
  box(x,.327,d,w,.409,l,stone,'masonry')
  box(x,.533,d,w+.133,.112,l+.124,cream,'masonry')
  box(x,.597,d,w-.13,.044,l-.091,0x3d3e28)
  for(let i=0;i<l/.478;i++){
    const z=d-l*.5+.289+i*.478
    plant(t,x-.224,.498,z,.79+.158*Math.sin(i+d),5+i%3,i*.885)
    plant(t,x+.244,.482,z,1.003+.24*Math.cos(i*2-d),6+i%2,i)
  }
}
function maple(t,x,d,h){
  const {b,point}=t
  const stem=point(x,0,d),fork=point(x,h*.506,d)
  tube(b,stem,fork,.127,0x615442,8,.071)
  for(let i=0;i<5;i++){
    const a=d+i*1.254,s=Math.sin(a),c=Math.cos(a)
    const u=x+.125*h*c,z=d+.125*h*s
    tube(b,fork,point(u,h*.721,z),.064,0x645441,5,.033)
    plant(t,u,h*.424,z,h*(.494+.072*Math.cos(i)),i%2?11:10,a)
  }
  plant(t,x,h*.524,d,h*.528,11,d)
}
function seat(t,x,d){
  const {box}=t
  for(let i=0;i<4;i++)box(x-.2+i*.131,.549,d,.116,.064,2.25,wood,'timber')
  for(const k of [-1,1]){
    t.shade(x,.132,d+k*.949,1.014,.534)
    box(x,.326,d+k*.949,.483,.415,.082,steel)
    box(x+.26,.647,d+k*.949,.074,1.04,.074,steel)
  }
  for(let i=0;i<3;i++)box(x+.22,.839+i*.127,d,.081,.104,2.21,wood,'timber')
}
function basin({point,basis,b},x,d){
  // Seat the base in the sloping plaza, but keep the coping and water
  // level. The coordinate pair also locates the splash of each jet.
  const [X,Y,Z]=point(x,0,d),{c,s}=basis(d)
  const uv=(i,r=1.777)=>[r*Math.sin(i*Math.PI/21),r*Math.cos(i*Math.PI/21)]
  const at=(i,r,h)=>{
    const [u,v]=uv(i,r)
    return [X+u*c+v*1.327*s,Y+h,Z+u*s-v*1.327*c]
  }
  for(let i=0;i<42;i++){
    for(const [a,h,A,H,tint] of [[2.013,-.04,2.082,.543,0x625d51],[2.082,.543,1.777,.543,0x918779],
      [1.777,.543,1.777,.298,0x494742]]){
      b.quad('masonry',at(i,a,h),at(i+1,a,h),at(i+1,A,H),at(i,A,H),i%4?tint:tint+0x060606)
    }
    if(i%3===0){
      tube(b,at(i,1.397,.298),at(i,1.397,.507),.047,0x8f8175)
      const jet=t=>at(i,1.397-.452*t,.507-.056*t+(.936+.26*Math.sin(i))*t*(1-t))
      for(let j=0;j<5;j++)tube(b,jet(j/5),jet((j+1)/5),j===0?.023:.017,0xe4f9ff,4,j===4?.026:.017,'glass')
    }
  }
  for(let i=1;i<41;i+=2){
    const v=(j,h)=>at(j,1.777,h)
    b.quad('masonry',v(0,.298),v(i,.298),v(i+1,.298),v(i+2,.298),0x16383f)
    b.quad('front',v(0,.459),v(i,.459),v(i+1,.459),v(i+2,.459),0x72a6ae,
      [...uv(0),...uv(i),...uv(i+1),...uv(i+2)])
  }
}
// Sample the same centreline the vehicle follows. A global +Z stencil
// points outside the curve where the two forecourt lanes split and join.
function drivingLines({site,line,surface}){
  const path=d=>spurPath(site,d)
  const paint=0xeae9d9
  function ahead(d,offset=0){
    const x=path(d)+offset,k=(path(d+2)-path(d-2))/4,r=1/Math.hypot(k,1)
    const corner=(u,v)=>[x+r*(u+v*k),.021,d+r*(v-u*k)]
    const quad=(a,c,e,f)=>surface('paint',paint,corner(...a),corner(...c),corner(...e),corner(...f))
    quad([-.146,-2.307],[.146,-2.307],[.146,.714],[-.146,.714])
    quad([-.757,.044],[0,.654],[.757,.044],[0,2.26])
  }
  for(const dir of [-1,1]){
    for(const a of [137,167,197,225])ahead(dir*a)
    for(let j=0;j<25;j++){
      const d=dir*(76+j*5.82),z=d+dir*2.763
      for(const off of [-3.038,3.038]){
        if(off>0&&Math.abs(d)<113)continue
        line(path(d)+off,d,path(z)+off,z,.145,paint)
      }
    }
  }
  // The right fork feeds the overflow parking row. On the far side
  // the outer lane brings refuelled vehicles back into the stream.
  for(const d of [-192,-165,-139,167,196])ahead(d,6.076)
}
function landscaped(t){
  const {b,point,box,line,materials,textures}=t
  materials.lawn=new T.MeshLambertMaterial({map:tex(textures.verge,true),vertexColors:true,side:T.DoubleSide})
  for(const rows of islands){
    const truckSide=rows[0][2]<30
    for(let j=1;j<rows.length;j++){
      const [d,x,X]=rows[j-1],[z,u,U]=rows[j]
      const p=(l,s)=>point(l,.221,s)
      const uv=[x,d,X,d,U,z,u,z].map(m=>m*.217)
      b.quad('lawn',p(x,d),p(X,d),p(U,z),p(u,z),0xc3cfb6,uv)
      const n=Math.ceil(Math.abs(z-d)/.684)
      for(let i=0;i<n;i++){
        const a=(i+.47)/n,s=d+(z-d)*a
        const left=x+(u-x)*a,right=X+(U-X)*a
        const h=.776+.174*Math.cos(5*s)
        plant(t,left+.637,.173,s,h,5+i%3,s)
        if(right-left>5){
          if(i%2===0)plant(t,right-.715,.166,s,1.07+.217*Math.sin(s),5+i%2,s*5)
          if(i%13===4&&(!truckSide||Math.abs(s)>86))maple(t,left+(right-left)*(.49+.2*Math.sin(s)),s,6.292+.95*Math.cos(s*4))
        }
      }
    }
    for(const [x,d,X,D] of islandEdges(rows)){
      const length=Math.hypot(X-x,D-d),dx=.095*(D-d)/length,dz=.095*(x-X)/length
      const end=(l,s,h,a)=>point(l+dx*a,h,s+dz*a)
      for(const k of [-1,1])b.quad('masonry',end(x,d,0,k),end(X,D,0,k),
        end(X,D,.261,k),end(x,d,.261,k),0xbeb9ab)
      b.quad('masonry',end(x,d,.267,1),end(X,D,.267,1),end(X,D,.267,-1),end(x,d,.267,-1),cream)
    }
    if(truckSide){
      const dir=Math.sign(rows[0][0])
      // Keep the through truck lane to the left of the planted splitter.
      for(let i=1;i<rows.length;i++){
        const [d,x,X]=rows[i-1],[z,u,U]=rows[i]
        line(x-.511,d,u-.511,z,.158)
        line(X+.621,d,U+.621,z,.158)
      }
      const end=dir*171
      line(16.927,158*dir,15.81,end,.17)
      line(19.361,158*dir,15.81,end,.17)
      for(let j=0;j<6;j++){
        const f=j/6,a=158+j*2
        line(16.927-f,dir*a,19.25-f*3.32,dir*(a+1.27),.344)
      }
      t.arrow(15.814,dir*103)
      t.arrow(13.386,dir*148,-.25*dir)
    }else if(rows===pumpDivider){
      for(const d of [87.64,97.39])maple(t,42.832,d,5.146)
    }else{
      const dir=Math.sign(rows[0][0])
      for(const d of [129,141,152]){
        const x=d===129?61:d===141?56.75:51.12
        maple(t,x,dir*d,6.58+d%3)
      }
      for(let i=0;i<rows.length-1;i++){
        const [d,x]=rows[i],[z,u]=rows[i+1]
        line(x-1.13,d,u-1.13,z,.164,0xebe4c4)
      }
    }
  }
  for(const k of [-1,1]){
    const x=66.084+k*1.076
    box(x,.474,121.539,.141,.849,.14,steel)
    box(x,.781,121.539,.148,.088,.144,0xffcc29)
  }
  // The two exit lanes run leftwards round the nose of the garden.
  for(let j=0;j<9;j++){
    const u=j/9,v=(j+.623)/9
    const px=a=>67-30*a,sz=a=>115.86+28*a**1.44
    line(px(u),sz(u),px(v),sz(v),.135,0xeceadf)
  }
  for(const x of [51.631,56.894,62.158,67.421]){
    line(x,108.932,x-2.71,112.18,.218,0xeae6d9)
    line(x-2.71,112.18,x-2.424,110.618,.192,0xeae6d9)
    line(x-2.71,112.18,x-1.294,111.69,.192,0xeae6d9)
  }
}
export function gardens(t){
  drivingLines(t)
  landscaped(t)
  const {surface,box,bollard}=t
  // Flush access from the crossing. The grooves and ramp run into the
  // actual entrance rather than ending at a high kerb.
  for(let i=-27;i<27;i++){
    const d=i*2
    box(51.58,.058,d+1,10.76,.122,2.002,stone,'masonry')
    for(let j=0;j<6;j++){
      const x=promenade+j*1.793
      surface('paving',0xc4b79e,[x,.123,d],[x+1.791,.123,d],[x+1.791,.123,d+1.999],[x,.123,d+1.999])
    }
    const crossing=Math.abs(d+1-entrance)<=2||Math.abs(d+1+14)<2
    if(!crossing)box(promenade,.086,d+1,.142,.176,2,0xbfbdb3)
    else{
      surface('paving',cream,[45.27,.012,d],[46.23,.133,d],[46.23,.133,d+2],[45.27,.012,d+2])
    }
    for(let j=0;j<4;j++)box(47.36+j*.064,.136,d+1,.037,.016,2,0xd5ad59)
  }
  for(let i=-16;i<=16;i++)if(Math.abs(i*3-entrance)>2.31&&Math.abs(i*3+14)>2.41)bollard(46.56,i*3,.123)
  basin(t,50.978,entrance)
  for(const d of [-41,-28,-21,-7,2,19,31,40]){
    shrubbery(t,51.524,d,1.207,3.412)
    if(d===-41||d===31)maple(t,51.61,d,5.341)
  }
  for(const d of [-17,-3,16,26,36])seat(t,51.543,d)
  for(const d of [-51,-36,-21,-7,0,22,38,51]){
    shrubbery(t,20.84,d,2.011,5.37)
    maple(t,20.84,d,5.9+.86*Math.sin(d))
  }
  for(const d of [-91,-68,68,93]){
    for(const x of d===93?[12.06]:[12.06,76.51]){
      shrubbery(t,x,d,2.011,7.311)
      maple(t,x,d,7.4)
    }
  }
  for(const d of [-52,47])lightingMast(t,21.01,d,17.144)
  for(const {x,d,h} of courtLights)lightingMast(t,x,d,h)
  // Paired recycling bins face the pedestrian aisle.
  for(const d of [-24,5,22,44]){
    t.shade(51.84,.134,d,1.127,2.118)
    for(const k of [-1,1]){
      box(51.84,.539,d+k*.303,.512,.79,.579,k>0?0x356e8b:0x48614e)
      box(51.84,.988,d+k*.303,.56,.146,.601,steel)
      box(51.574,.788,d+k*.303,.027,.116,.412,0x16232a)
    }
  }
}
