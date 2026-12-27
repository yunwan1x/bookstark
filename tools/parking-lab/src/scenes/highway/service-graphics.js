import * as T from 'three'
import {cell,label,stroke,tex,sheet} from '../city/geom.js'
import {tube} from './stop-metal.js'
import {roadAttitude,roadPose} from './highway-sim.js'

// One local atlas for the forecourt, the charging bays and the concourse.
// Digits, lettering and icons stay legible in first person. The two small
// equipment screens are also used on the reverse side of each dispenser.
const green='#106558',navy='#163546',red='#b22421',off='#edf0e6',ink='#242d32',tea='#64391e'
const tiles={
  cashier:['便利店  ·  缴费','MARKET   /   CASHIER',red],fuel:['92#  ·  95#','无铅汽油',red],
  diesel:['0#','车用柴油',navy],extinguisher:['灭火器','FIRE EXTINGUISHER',red],
  quiet:['熄火加油','严禁烟火',off,red],help:['综合服务台','INFORMATION',green],
  lobby:['云栖服务区','YUNQI  SERVICE  AREA',tea,'#ffeac6'],exit:['↑   出口','P    小客车停车区',green],
  tea:['云栖茶饮','TEA  &  COFFEE','#294539','#ffe5b5'],market:['云栖好物','地方特产',tea,'#ffe1a2'],
  lounge:['司机之家','休息区    LOUNGE',green],water:['饮水处','温水   /   热水',navy],
  info:['便民服务','咨询    ·    失物招领',navy],drink:['饮料冷藏','冰饮   /   矿泉水','#217b8b'],
  order:['点单取餐','ORDER  HERE',tea],
  way:['← 休息区   茶饮 →','地方特产  ↖    服务台  ↑',navy],
  phase:['直流双枪','120 kW',green],receipt:['插卡  /  扫码','票据出口  ↓',navy],
  petrol92:['92#','无铅汽油',red],petrol95:['95#','无铅汽油',green],
  stop:['急停','EMERGENCY',red],gift:['伴手礼','LOCAL  GIFTS',red]
}
const width=384,height=192,names=Object.keys(tiles)
function artwork(){
  const map=sheet(width*4,height*10,c=>{
    function draw(key,render){
      if(!names.includes(key))names.push(key)
      const i=names.indexOf(key)
      c.save();c.translate(i%4*width,Math.floor(i/4)*height)
      render()
      c.restore()
    }
    function fill(color){c.fillStyle=color;c.fillRect(0,0,width,height)}
    const text=(str,y,h,ink)=>label(c,str,width/2,y,h,ink,width-29)
    for(const [key,[cn,en,bg,fg=off]] of Object.entries(tiles))draw(key,()=>{
      fill(bg);text(cn,74,68,fg);text(en,147,30,fg)
      stroke(c,8,8,width-16,height-16,4,null,fg+'b0',2)
    })
    for(let i=0;i<4;i++)draw('island'+i,()=>{
      fill(i?red:navy);label(c,'0'+(i+1),93,90,112,off,143,800)
      c.fillStyle=off;c.fillRect(183,22,3,148)
      label(c,i?'92#   95#':'0#',284,63,44,off,172)
      label(c,i?'汽油':'柴油',284,127,46,off,145)
    })
    draw('quiet',()=>{
      fill('#e5e0d3')
      label(c,'熄火加油',258,65,47,'#a62119',211,800)
      label(c,'严禁烟火',258,132,42,'#422e25',204,700)
      c.fillStyle='#40312d'
      c.fillRect(36,111,85,12)
      c.fillRect(124,111,5,12)
      c.lineWidth=6;c.strokeStyle='#656260'
      c.beginPath();c.moveTo(123,103);c.lineTo(113,83);c.lineTo(122,66);c.lineTo(112,49);c.stroke()
      c.strokeStyle=red;c.lineWidth=12
      c.beginPath();c.arc(82,94,64,0,Math.PI*2);c.stroke()
      c.beginPath();c.moveTo(37,49);c.lineTo(127,139);c.stroke()
    })
    draw('keypad',()=>{
      fill('#293137')
      for(let j=0;j<10;j++){
        const x=10+j%5*42,y=10+Math.floor(j/5)*83
        stroke(c,x,y,37,72,6,'#d5dad6')
        label(c,String((j+1)%10),x+18,y+36,35,ink,31)
      }
      for(const [i,word] of ['确认','取消'].entries()){
        stroke(c,222,10+83*i,63,72,5,i?red:green)
        label(c,word,253,46+83*i,24,off,58)
      }
      label(c,'读卡',332,144,23,off,69)
      stroke(c,301,58,63,42,4,off)
      c.fillStyle=ink;c.fillRect(300,68,65,9)
      for(let j=0;j<3;j++){
        c.beginPath();c.arc(331,57,13+7*j,3.79,5.64);c.strokeStyle=off;c.lineWidth=3;c.stroke()
      }
    })
    draw('unit',()=>{
      fill(ink)
      for(let i=0;i<10;i++){
        const x=38+76.8*(i%5),y=i<5?48:144
        stroke(c,x-37,y-46,74,92,4,i<5?green:'#175b76')
        label(c,(i<5?'A':'B')+'0'+(1+i%5),x,y,39,off,64)
      }
    })
    draw('cafe',()=>{
      fill('#293932')
      const menu=[['手冲咖啡','18'],['桂花拿铁','22'],['乌龙奶茶','16'],['热柠红茶','12']]
      menu.forEach(([name,cost],i)=>{
        const y=32+42*i
        label(c,name,22,y,28,off,216,600,'left');label(c,'¥ '+cost,337,y,28,'#ffd797',80)
        c.fillStyle='#a9966955';c.fillRect(21,y+17,342,1)
      })
    })
    draw('map',()=>{
      fill('#efe5cf');text('云栖服务区导览',24,29,navy)
      c.fillStyle='#ccd3c3';c.fillRect(13,48,358,135)
      for(const [x,y,w,h,msg,col] of [[26,58,100,49,'便利店',red],[132,58,131,49,'服务大厅',tea],[270,58,89,49,'休息',navy],
        [26,119,83,53,'充电',green],[116,119,154,53,'P   停车场',navy],[277,119,82,53,'加油',red]]){
        stroke(c,x,y,w,h,4,col);label(c,msg,x+w/2,y+h/2,22,off,w-4)
      }
    })
    draw('display',()=>{
      fill('#132c35');text('路况信息    ·    云栖',31,34,'#f0fcde')
      for(const [j,key] of ['主线','下一出口','服务区出口'].entries()){
        const y=74+42*j
        c.fillStyle='#2d4655';c.fillRect(13,y-18,358,36)
        label(c,key,88,y,25,off,129);label(c,'畅通',303,y,23,'#70f6af')
      }
    })
    draw('fast',()=>{
      fill(green);text('快充车位',67,66,off);text('仅限充电车辆',144,37,off)
    })
    for(const [i,price] of ['2.50','6.00','18.00','26.50'].entries())draw('tag'+i,()=>{
      fill('#ede9da');text('云栖优选   价签',46,42,ink)
      text('¥ '+price,128,78,red)
    })
    for(const [i,temp] of [95,42].entries())draw('tap'+i,()=>{
      fill(navy);text(i?'温水':'热水',51,46,off);text(temp+' °C',126,72,i?'#8ee7ef':'#ffbd71')
    })
    draw('receiptRoll',()=>{fill(navy);text('欢迎光临',52,59,off);text('请在此取餐',131,46,'#8ee5ce')})
    draw('bakery',()=>{fill(tea);text('每日烘焙',48,52,off);text('鲜奶吐司    黄油可颂',127,36,'#f6d78c')})
  })
  return tex(map,false,8)
}
// Draw hoses between two reference frames. The pump end follows the
// pavement. A rigid body on a grade tilts around its contact patch, so
// its socket moves several cm even when the wheels haven't moved.
export function carMount(t,car){
  const pose=roadPose(t.site.s+car.s,car.offset,t.site.s)
  const body={yaw:pose.yaw+car.angle}
  roadAttitude(body,pose)
  const frame=new T.Matrix4().makeRotationFromEuler(new T.Euler(body.gradeAngle,-body.yaw,body.bankAngle,'YXZ'))
  frame.multiply(new T.Matrix4().makeRotationY(car.angle))
  frame.setPosition(...t.point(car.offset,0,car.s))
  return (x,h,d)=>new T.Vector3(x-car.offset,h,car.s-d).applyMatrix4(frame)
}

export function serviceGraphics(t){
  const {b,point,box,materials,panel}=t
  materials.detail=new T.MeshBasicMaterial({side:T.DoubleSide,map:artwork(),toneMapped:false})
  materials.lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  // The hall and the fuel / charging courts have different visibility
  // ranges in free driving. Share a shader, but keep separate batches.
  materials.canopyLight=materials.lit.clone()
  const shadow=sheet(64,64,c=>{
    const g=c.createRadialGradient(32,32,4,32,32,32)
    g.addColorStop(0,'#100e0a99');g.addColorStop(.56,'#100d0a40');g.addColorStop(1,'#00000000')
    c.fillStyle=g;c.fillRect(0,0,64,64)
  })
  materials.shade=new T.MeshBasicMaterial({map:tex(shadow),transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  t.shade=(x,y,d,w,l)=>{
    const p=(u,v)=>point(x+u*w*.5,y,d+v*l*.5)
    b.quad('shade',p(-1,-1),p(1,-1),p(1,1),p(-1,1))
  }
  t.detail=(name,x,y,d,w,h,side=1)=>{
    const i=names.indexOf(name)
    if(i<0||i>=40)throw Error('Missing service label '+name)
    panel(x,y,d,w,h,0xffffff,'detail',cell(i,4,10,.00165),side)
  }
  t.number=(i,x,y,d,side=1,size=1)=>{
    const base=cell(names.indexOf('unit'),4,10,0)
    const u=base[0]+.05*(i%5),v=base[1]+(i<5?.05:0)
    const a=u+.0015,r=u+.0485,o=v+.0015,z=v+.0485
    panel(x,y,d,.199*size,.222*size,0xffffff,'detail',[a,o,r,o,r,z,a,z],side)
  }
  t.mount=car=>carMount(t,car)
  const vertex=p=>p.isVector3?p.toArray():point(...p)
  t.rod=(a,z,r,c,n=7,r2=r,id)=>tube(b,vertex(a),vertex(z),r,c,n,r2,id)
  // Polyline hose with round, shared rings. Unlike connecting short
  // cylinders this leaves no gaps where the tangent changes sharply.
  t.hose=(knots,r,color,segments=16)=>{
    const path=new T.CatmullRomCurve3(knots.map(p=>new T.Vector3(...vertex(p))))
    const frames=path.computeFrenetFrames(segments,false)
    let prior
    for(let i=0;i<=segments;i++){
      const p=path.getPointAt(i/segments),ring=[]
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3
        ring.push(p.clone().addScaledVector(frames.normals[i],r*Math.cos(a))
          .addScaledVector(frames.binormals[i],r*Math.sin(a)).toArray())
      }
      if(prior)for(let j=0;j<6;j++)b.quad(t.site.levelCourt?'hose':'solid',prior[j],prior[(j+1)%6],ring[(j+1)%6],ring[j],color)
      prior=ring
    }
  }
  t.extinguisher=(x,y,d)=>{
    t.shade(x,y+.008,d,.62,.86)
    box(x,y+.297,d,.342,.578,.616,0xac2422)
    box(x,y+.606,d,.365,.046,.634,0xb83828)
    t.detail('extinguisher',x-.174,y+.357,d,.521,.261)
    box(x-.181,y+.54,d,.044,.046,.181,0x20232b)
    for(const k of [-1,1])box(x-.174,y+.132,d+k*.155,.027,.067,.046,0xc5c3b1)
  }
}
