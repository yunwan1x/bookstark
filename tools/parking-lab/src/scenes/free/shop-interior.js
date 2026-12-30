import {cell,rand} from '../city/geom.js'

// Crops of the merchandise inside each cell of city-shop, measured up
// from the sill. Keep the photographed door handles out of the displays.
// [left, bottom, right, top] for left display, right display and side wall.
const displays=[
  [[.086,.14,.363,.347],[.666,.125,.936,.35],[.078,.362,.284,.711]], // bakery
  [[.103,.16,.356,.358],[.65,.135,.919,.386],[.05,.30,.183,.56]], // greengrocer
  [[.083,.136,.413,.506],[.662,.151,.907,.493],[.442,.295,.63,.488]], // cycles
  [[.101,.209,.233,.344],[.66,.08,.917,.333],[.049,.386,.177,.602]], // café
  null, // The apartment entrance has its own revolving door.
  [[.193,.184,.324,.325],[.706,.184,.827,.329],[.063,.181,.182,.552]], // chemist
  [[.046,.022,.362,.586],[.655,.024,.947,.58],[.089,.217,.254,.583]], // florist
  [[.075,.096,.374,.35],[.657,.119,.916,.36],[.796,.159,.94,.685]] // restaurant
]

// The template is built once, then transformed with the street plot.
// All pieces use the existing opaque, glass and trim batches. The street
// boundary remains the outer door, even though the room extends behind it.
export function shopInterior(b,f,{u,width,n,seed,depth,left,right}){
  const a=u-width*.5,z=u+width*.5,p=f.point
  const floor=.21,top=3.316,back=3.47+rand(seed,n+89)*1.13
  const warm=n===0||n===3||n===7,metal=warm?0x69503a:0x3c4546
  const [l,lo,r,,,hi]=cell(n,2,4)
  const uv=([x,y,s,t])=>{
    const L=l+x*(r-l),R=l+s*(r-l),B=lo+y*(hi-lo),T=lo+t*(hi-lo)
    return [L,B,R,B,R,T,L,T]
  }
  const plane=(id,x,s,d,e,y,c,crop)=>b.quad(id,p(x,y,d),p(s,y,d),p(s,y,e),p(x,y,e),c,crop)
  const end=(x,d,e,y,h,c,material='wall',crop)=>b.quad(material,
    p(x,y,d),p(x,y,e),p(x,h,e),p(x,h,d),c,crop)
  const panel=(id,x,s,d,y,h,c,crop)=>f.panel(id,(x+s)/2,(y+h)/2,d,s-x,h-y,crop,c)

  // Close the aperture right up to the glazing at both ends. A real
  // ceiling interrupts the sunlight and shadows the displays below it.
  plane('slab',a,z,0,back,floor,warm?0xd6bca4:0xcacac4)
  plane('wall',a,z,depth,back,top,warm?0xb49875:0xd0d2c9)
  panel('retail',a,z,back,floor,top,0xdecfbe,uv([.047,.068,.954,.866]))
  const shelves=n===0||n===1||n===3||n===5
  for(const x of [a,z]){
    end(x,depth,.33,floor,top,metal)
    if(!shelves){
      end(x,.33,back,floor,top,0xd6cabc,'retail',uv(displays[n][2]))
      continue
    }
    // A narrow wall display is one unit, not a panorama. The recessed
    // stock ends below a continuous header, just behind the front cases.
    const inner=x+(x===a?.134:-.134),head=n===3?2.02:2.39
    const bays=Math.round((back-.33)/1.14),step=(back-.33)/bays
    end(x,.33,back,head,top,warm?0xae8662:0xb4b5ad)
    end(inner,.33,back,floor,.441,metal)
    end(inner,.33,back,head-.093,head,metal)
    panel('trim',Math.min(inner,x),Math.max(inner,x),.33,floor,head,metal)
    for(let j=0;j<bays;j++){
      const d=.33+j*step,e=d+step
      const stock=uv(displays[n][2])
      // The crop already contains a shallow perspective. Orient the near
      // end of the shelves towards the window on both sides of the aisle.
      end(inner,d,e-.042,.441,head-.093,n===5?0xc0ccc7:0xe5d6c4,'retail',stock)
      end(inner,e-.042,e,.441,head-.093,metal)
    }
    plane('wall',Math.min(inner,x),Math.max(inner,x),.33,back,head,metal)
  }
  // An aluminium door leaf and head rail, independent of the glass.
  panel('trim',left,right,-.061,2.455,2.534,metal)
  panel('trim',left,right,-.061,floor,.274,metal)
  const centre=(left+right)*.5
  panel('trim',centre-.021,centre+.021,-.06,.274,2.455,metal)
  for(const x of [left,right])panel('trim',x-.028,x+.028,-.064,floor,top,metal)
  for(const [x,s] of [[a,left],[right,z]]){
    panel('trim',x,s,depth-.008,floor,.303,metal)
    panel('trim',x,s,depth-.008,3.207,top,metal)
  }

  // Counters stand clear of the entrance. Produce sits on tilted trays,
  // the raised cycle plinth and the flower stand reach closer to the glass.
  const high=[1.36,1.31,1.94,1.29,0,1.52,1.68,1.13][n]
  const kick=[.54,.61,.45,.72,0,.46,.29,.39][n]
  for(let i=0;i<2;i++){
    const v=rand(seed+31*i,n+8),d=(n===2||n===6?.28:.43)+v*.69
    const x=i?right+.27+v*.23:a+.21,s=i?z-.21:left-.27-v*.23
    const e=d+.55+v*.31,t=d+(n===1?.48:n===6?.17:0)
    const base=warm?0x724e33:n===5?0x55827e:0x4e4a40
    const h=n===3&&i?1.04:high
    panel('wall',x,s,d,floor,kick,base)
    const bays=n===5?Math.max(1,Math.round((s-x)/1.13)):1
    for(let j=0;j<bays;j++){
      const a=x+j*(s-x)/bays,z=x+(j+1)*(s-x)/bays
      b.quad('retail',p(a,kick,d),p(z,kick,d),p(z,h,t),p(a,h,t),
        n===5?0xe5eee9:0xffffff,uv(displays[n][(i+j)%2]))
    }
    for(const w of [x,s]){
      end(w,d,e,floor,kick,base)
      b.quad('wall',p(w,kick,d),p(w,kick,e),p(w,h,e),p(w,h,t),n===5?0x868e8b:base)
    }
    plane('wall',x,s,t,e,h,warm?0xb9946e:0x989891)
    if(n!==6)panel('trim',x,s,t-.012,h-.044,h+.014,metal)
  }
}
