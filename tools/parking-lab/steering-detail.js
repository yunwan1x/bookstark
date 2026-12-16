import {Color} from 'three'

// Injection-moulded thumb controls. All dimensions here are millimetres
// in the rotating wheel frame. The same mesh is picked up by the cabin
// sight calculation, including the raised rollers at full lock.
export function thumbControls(vertex,index){
  const cache=new Map()
  const add=(x,y,z,tint)=>{
    if(!cache.has(tint))cache.set(tint,new Color(tint))
    return vertex(x*.001,y*.001,z*.001,cache.get(tint))
  }
  const bridge=(a,b)=>{
    if(!a)return
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      index.push(a[i],a[j],b[i],b[i],a[j],b[j])
    }
  }
  // A rounded rectangular bevel, narrowed toward the thumb end. Layer
  // the retaining ring, satin edge and dark recess before the rocker.
  function bezel(side,profile,skew=true){
    let last
    for(const [w,h,r,z,c] of profile){
      const ring=[]
      for(let k=0;k<4;k++){
        const x=k===1||k===2?-w+r:w-r,y=k>1?-h+r:h-r
        for(let i=0;i<=6;i++){
          const t=(k+i/6)*Math.PI/2
          const u=x+r*Math.cos(t),v=y+r*Math.sin(t)
          const edge=skew?Math.max(0,u/w)**2:0
          ring.push(add(side*(115+u-edge*(v+6)*.22),v*(1-edge*.122)-7.63,z,c))
        }
      }
      bridge(last,ring)
      last=ring
    }
    for(let i=1;i<last.length-1;i++)index.push(last[0],last[i],last[i+1])
  }
  function roller(side){
    let last
    const cut=(dx,r,tint,phase)=>{
      const ring=[]
      for(let i=0;i<30;i++){
        const t=(i+phase)*Math.PI/15
        const rho=i%2?r:r-.12
        ring.push(add(side*(115+dx),-7.63+Math.cos(t)*rho,17.2+Math.sin(t)*rho,tint))
      }
      bridge(last,ring)
      last=ring
    }
    cut(-10.4,.1,0x222326,0)
    cut(-10.4,4.3,0x47494a,0)
    cut(-10,4.56,0x989799,0)
    for(let j=0;j<=32;j++){
      cut((j-16)*.59,j%2?4.43:4.62,j%2?0x535456:0x8d8d8e,j%2?.5:0)
    }
    cut(10,4.56,0x989799,0)
    cut(10.4,4.3,0x47494a,0)
    cut(10.4,.1,0x222326,0)
  }
  // Small vector legends use physical stroke widths, kept independent
  // of the underlying leather and its minification filter.
  function lines(x,y,z,paths,tint=0xd1d3d5,width=.94){
    for(const pts of paths)for(let j=2;j<pts.length;j+=2){
      const a=pts[j-2],b=pts[j-1],u=pts[j]-a,v=pts[j+1]-b
      const r=.5*width/Math.hypot(u,v),dx=u*r,dy=v*r
      const p=(s,t)=>{
        const px=x+a+s*u+t*dy+(s-.5)*dx,py=y+b+s*v-t*dx+(s-.5)*dy
        return add(px,py,typeof z==='function'?z(px,py):z,tint)
      }
      const i=p(0,1),k=p(0,-1),l=p(1,-1),m=p(1,1)
      index.push(i,k,l,l,m,i)
    }
  }
  for(const side of [-1,1]){
    bezel(side,[
      [34.1,19.5,6.9,7.4,0x101114],[34.1,19.5,6.9,12.6,0x111217],
      [33.87,19.27,6.67,13.32,0x696969],[33.52,18.92,6.32,13.83,0xa7a59f],
      [33.06,18.46,5.86,14.12,0x9a9893],[32.39,17.79,5.19,14.29,0x81817f],
      [31.93,17.33,4.73,14.21,0x25282a],[31.5,16.9,4.3,14.65,0x252728],
      [29.9,15.3,2.7,14.85,0x1a1c1e]
    ])
    bezel(side,[[12.05,6.5,3.3,15,0x3d3e40],[11.6,6.1,3,15.5,0x080a0c],
      [10.9,5.4,2.3,15.2,0x030507]],false)
    roller(side)
  }
  const sound=[[-3,-1.2,-1,-1.2,1.6,-3.4,1.6,3.4,-1,1.2,-3,1.2,-3,-1.2],[3,-.1,5.7,-.1]]
  lines(-98,1.1,15.13,[...sound,[4.4,-1.55,4.4,1.45]])
  lines(-98,-16.8,15.13,sound)
  lines(-132,1.1,15.13,[[-3,3,-3.5,1.5,-2,-1,1,-3,3,-3,3.5,-1.6,1.6,-.5,.7,-1.4,-1.8,.8,-.8,1.8,-2.3,3.6,-3,3]])
  lines(-132,-16.7,15.13,[[-4,-.6,-3,1,0,1.6,3,1,4,-.6,2,-1.1,2,.7],[-2,.7,-2,-1.1,-4,-.6]])
  lines(96,1.25,15.13,[[1.4,3,-1.7,0,1.4,-3]])
  lines(132,1.25,15.13,[[-1.4,3,1.7,0,-1.4,-3]])
  lines(96,-16.7,15.13,[[-3,.5,3.3,3.5,1,-3.3,-.5,-.7,-3,.5]])
  lines(132,-16.7,15.13,[[-1.3,.1,-1.3,2.4,0,3.5,1.3,2.4,1.3,.1,0,-1,-1.3,.1],
    [-2.7,.4,-2.7,-1,-1.4,-2.5,1.4,-2.5,2.7,-1,2.7,.4],[0,-2.5,0,-4.1],[-1.6,-4.1,1.6,-4.1]],0xd1d3d5,.8)
  // Individual raised letters conform to the horn pad. The lower dark
  // layer forms the pressed edge under the satin face.
  const lettering=[
    [-26,3.55,-19.8,-3.55],[-26,-3.55,-19.8,3.55],[-16.6,3.6,-16.6,-3.6],
    [-12.4,3.4,-7.8,3.4,-6.6,2.9,-6.1,1.7,-6.1,-3.38,-11.6,-3.38,-12.85,-2.5,-12.85,-.97,-11.6,-.03,-6.1,-.03],
    [-.9,3.4,2.1,3.4,3.48,2.95,4.01,1.69,4.01,-1.64,3.5,-2.89,2.13,-3.4,-.91,-3.4,-2.3,-2.9,-2.8,-1.62,-2.8,1.7,-2.3,2.9,-.9,3.4],
    [7.7,-3.6,7.7,3.4,16.8,3.4,18.1,3.1,18.9,1.91,18.9,-3.6],[13.32,3.4,13.32,-3.6],
    [22.8,3.6,22.8,-3.6]
  ]
  const cap=(x,y)=>27-12*Math.pow((Math.abs(y+6)/65)**7+
    ((.856*Math.abs(x)+.515*Math.abs(y+6))/71)**7+(Math.abs(x)/83)**7,2/7)
  lines(1.5,-3.5,(x,y)=>cap(x,y)+.35,lettering,0x111318,1.95)
  lines(1.5,-3.18,(x,y)=>cap(x,y)+.83,lettering,0xbdbfbf,1.52)
  lines(0,-30,(x,y)=>cap(x,y)+.39,[[0,-1,-2,-1,-4,-2,-4,2,-2,1,0,1,0,-1],
    [1.8,-1.1,2.2,0,1.8,1.1],[3.4,-1.8,4,0,3.4,1.8]],0x141517,.57)
}
