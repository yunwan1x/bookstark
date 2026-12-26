import * as T from 'three'
import {bottle} from './service-backwall.js'
import {tex,sheet,stroke,label,cell} from '../city/geom.js'

// Original packaging and price rails. Each package has its own front,
// narrow side, lid and shelf position, all sharing one small material.
export function merchandise(t){
  const {materials,room,b,point}=t
  const brands=[
    ['云栖','龙井茶','#49705d','#dfcf90'],['山里','薄脆饼','#ecce9f','#974635'],
    ['小满','桂花酥','#852b28','#f6df97'],['早安','牛奶','#f5f4e7','#304f75'],
    ['云山','坚果','#c76e2d','#faf1cf'],['山野','清茶','#173b36','#e4c491'],
    ['山泉','饮用水','#397da7','#fffada'],['清甜','果汁','#f6a53a','#8c3318']
  ]
  const art=sheet(1024,576,c=>{
    for(const [i,[brand,name,bg,fg]] of brands.entries()){
      c.save();c.translate(i%4*256,Math.floor(i/4)*288)
      c.fillStyle=bg;c.fillRect(0,0,256,288)
      for(let j=0;j<48;j++){
        const a=(j*712.78)%256,z=(j*311.763)%288
        c.fillStyle=fg+'23';c.beginPath();c.arc(a,z,j%3+1,0,Math.PI*2);c.fill()
      }
      c.fillStyle=fg+'55'
      c.beginPath();c.arc(120,163,61,0,Math.PI*2);c.fill()
      for(let j=0;j<3;j++){
        c.fillStyle=[fg+'8a',fg+'b3',fg][j];c.beginPath();c.moveTo(0,252)
        for(let x=0;x<=256;x+=4)c.lineTo(x,159+27*j+19*Math.sin(.029*x+1.78*j))
        c.lineTo(256,252);c.closePath();c.fill()
      }
      stroke(c,12,11,231,264,3,null,fg+'cc',2)
      label(c,brand,125,66,68,fg,217)
      label(c,name,126,121,28,fg,211)
      label(c,'YUNQI  •  SELECTION',128,235,15,bg,210)
      c.restore()
    }
  })
  materials.shelf=new T.MeshBasicMaterial({map:tex(art,false,8),side:T.DoubleSide})
  const sizes=[[.224,.28],[.253,.206],[.243,.239],[.194,.262],[.213,.224],[.193,.274]]
  for(const [i,d] of [17.232,19.882].entries()){
    const x=68.517
    room(x,.842,d,2.751,1.416,.071,0x63432e)
    t.shade(x,.15,d,3.892,1.837)
    for(let j=0;j<4;j++){
      const y=.287+j*.33
      t.box(x,y,d,2.929,.067,.88,0xae7956,'timber')
      for(const k of [-1,1]){
        for(let g=0;g<3;g++){
          const tag=(g+3*j+i*2+(k>0?1:0))%6
          const [w,h]=sizes[tag]
          const rail=x+(g-1)*.882
          room(rail,y-.001,d+k*.449,.208,.079,.007,0xfff0be)
          const beverage=j===3&&g!==i
          const price=beverage?(g===2?1:0):[3,2,3,1,2,2][tag]
          t.detail('tag'+price,rail,y-.001,d+k*.455,-k*.194,.078,0)
          for(let n=0;n<3;n++){
            if((g*7+j*9+n+2*i)%23===8)continue
            const a=x+(g-1)*.882+(n-1)*(w+.021)
            const z=d+k*(.225+.028*Math.sin(n*g+i))
            const tint=Number('0x'+brands[tag][2].slice(1))
            if(beverage){
              for(const m of [-1,1])bottle(t,a+m*w*.257,y+.034,z,.254,
                g===2?0xf2ba53:0xb7dee5,tint,g===2?7:6)
              continue
            }
            if(tag===4){
              // Stand-up pouch with a crimped edge.
              const p=(u,b,v)=>point(a+u*w,y+.034+b*h,z+v*k)
              const A=p(-.5,0,.092),B=p(.5,0,.092),C=p(.5,0,-.092),D=p(-.5,0,-.092)
              const E=p(-.484,1,0),F=p(.484,1,0)
              b.quad('shelf',...(k>0?[B,A,E,F]:[A,B,F,E]),0xffffff,cell(tag,4,2,.002))
              b.quad('indoor',D,C,F,E,tint)
              b.quad('indoor',A,D,E,E,tint)
              b.quad('indoor',C,B,F,F,tint)
              room(a,y+.034+h,z,w,.018,.032,0x893722)
              continue
            }
            room(a,y+.034+h*.5,z,w,h,.196,tint)
            const p=(dx,u)=>point(a+dx*w*k,y+.034+u*h,z+k*.0995)
            b.quad('shelf',p(.5,0),p(-.5,0),p(-.5,1),p(.5,1),0xffffff,cell(tag,4,2,.002))
          }
        }
      }
    }
    room(67.049,.818,d,.067,1.216,.856,0x735030)
    t.detail(i?'market':'gift',67.011,.94,d,.829,.426)
  }
}
