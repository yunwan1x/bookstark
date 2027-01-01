import {islands,booths} from './toll-layout.js'
import {tube,roofName} from './stop-metal.js'
import {cell} from '../city/geom.js'

const alloy=0xc2c8ca,steel=0x747f87,rim=0x919a9e,ink=0x232d35
// A level steel canopy over the sloping plaza. The four cable towers,
// name and folded edge all sit on one plane, with variable column heights.
export function canopy(tools){
  const {point,b,basis,box,materials}=tools
  const middle=44.75,deck=point(middle,8.63,0)[1]
  const mat=materials.alloy
  const flat=(x,y,d)=>{
    const p=basis(0)
    return [x*p.c+d*p.s,deck+y,x*p.s-d*p.c]
  }
  const plate=(x,y,d,w,h,l,tint=alloy,id='alloy')=>box(x,y,d,w,h,l,tint,id,flat)
  const bar=(x,y,d,X,Y,D,r,c=steel,n=6)=>tube(b,flat(x,y,d),flat(X,Y,D),r,c,n,r,'alloy')
  const length=71.85
  tools.roofBox(middle,-.098,0,length,1.64,21.44,0xb8bec2,flat)
  plate(middle,.77,0,length,.18,21.46,0xd0d4d5)
  plate(middle,-.946,0,length-.19,.124,21.47,0x545f65)
  // Rounded aluminium leading edge. Fine standing seams break up the
  // specular band, as on the rolled skin of the mainline G205 canopies.
  for(const dir of [-1,1]){
    const p=(x,i,k=0)=>{
      const a=(i/10-.5)*Math.PI
      return flat(x,-.03+(.91+k)*Math.sin(a),dir*(10.69+(.933+k)*Math.cos(a)))
    }
    for(let j=0;j<10;j++){
      const face=(x,z,k,c)=>b.quad('alloy',p(x,j,k),p(z,j,k),p(z,j+1,k),p(x,j+1,k),c)
      face(middle-length/2,middle+length/2,0,j===0?steel:alloy)
      for(let i=-23;i<=23;i++){
        const x=middle+i*1.527
        face(x-.011,x+.011,.009,0x687681)
      }
    }
    plate(middle,-.971,dir*10.697,length,.129,.275,0x244c65)
    plate(middle,-1.044,dir*10.69,length,.061,.235,0x73a6ae)
    plate(middle,-1.16,dir*9.47,length-.41,.413,.295,0x333f44)
    // Load-bearing hollow box columns and grey cable-stayed masts.
    for(const [i,x] of islands.entries()){
      if(i%2&&i!==7)continue
      const d=dir*6.72
      const foot=point(x,.311,d)
      const column=(a,z,r,c,R=r)=>tube(b,a,z,r,c,12,R,'alloy')
      column(foot,flat(x,-1.14,d),.556,0xb0b8bc)
      column(foot,point(x,.995,d),.64,0x555f64)
      column(point(x,.995,d),point(x,1.178,d),.602,0x245d88)
      column(flat(x,-1.93,d),flat(x,-.88,d),.56,0x849098,1.18)
      plate(x,-1.188,d,1.842,.525,2.89,0x4e575e)
    }
    for(const x of [18,70]){
      bar(x,.741,dir*6.72,x,5.79,dir*6.72,.321,rim,10)
      bar(x,5.71,dir*6.72,x,5.832,dir*6.72,.342,steel,10)
      bar(x,5.75,dir*6.72,x,6.528,dir*6.72,.049,steel,6)
      bar(x,5.117,dir*6.72,x<44?9.43:80.1,.77,dir*6.72,.065,0x394249)
      bar(x,5.346,dir*6.72,x<44?37.5:50.5,.8,dir*6.72,.071,0x394249)
      bar(x,5.153,dir*6.72,x<44?37.5:50.5,.589,dir*6.72,.049,steel)
      plate(x,5.07,dir*6.72,.84,.55,.466,steel)
    }
  }
  for(const x of [18,70])bar(x,5.28,-6.72,x,5.28,6.72,.373,rim,8)
  // Open web girders, conduits and recessed ceiling lighting are visible
  // above the windscreen beyond the first bank of plate readers.
  for(const d of [-8.2,-3.96,0,3.96,8.2]){
    plate(middle,-1.821,d,length-.52,.146,.222,0x434f59)
    for(let j=0;j<44;j++){
      const x=9.42+1.608*j
      bar(x,-1.811,d,x+.804,-.953,d,.055,steel,4)
      bar(x+.804,-.953,d,x+1.608,-1.811,d,.055,steel,4)
    }
  }
  for(let j=0;j<=44;j++)plate(9.56+1.601*j,-1.163,0,.08,.346,21.126,0x3e4c56)
  for(const [i,x] of booths.entries()){
    for(const d of [-6.1,-1.86,5.87]){
      plate(x,-1.511,d,1.84,.103,.658,ink)
      const lamp=(a,z)=>flat(a,-1.58,d+z)
      b.quad('led',lamp(x-.834,-.27),lamp(x-.834,.27),lamp(x+.834,.27),lamp(x+.834,-.27),0xffffff,cell(29,4,8))
    }
    for(const d of [-10.62,10.62]){
      const a=Math.sign(d)
      plate(x,-1.66,d,1.233,1.239,.254,ink)
      plate(x,-1.087,d+a*.249,1.312,.104,.488,steel)
      const left=x+a*.538,right=x-a*.538
      const lamp=(u,v)=>flat(u,v,d+a*.138)
      const open=d<0?i>=4&&i!==7:i<3
      b.quad('led',lamp(left,-2.192),lamp(right,-2.192),lamp(right,-1.109),lamp(left,-1.109),
        0xffffff,cell(open?5:4,4,8))
    }
  }
  const front=-8.45,diff=deck-point(middle,0,front)[1]
  roofName(tools,tools.site?.plate?tools.site.name:'205国道青岚收费站',middle,diff+2.447,front,2.529)
  mat.name='银灰金属面板'
}
