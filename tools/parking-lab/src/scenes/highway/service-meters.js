import * as T from 'three'
import {cell,label,stroke,tex,sheet} from '../city/geom.js'

// The practice displays are independent. A disconnected hose can show
// a unit price but never a delivery. No payment service is contacted.
const grades=[['92# 汽油',7.26],['95# 汽油',7.78],['0# 柴油',6.93]]
export function fuelReadout(grade,connected,seconds){
  const [name,price]=grades[grade]
  const amount=!connected?0:Math.min(grade?36.16:31.75,(grade?12.45:5.12)+Math.max(seconds,0)*(grade?.416:.344))
  const litres=amount.toFixed(2)
  return {name,price:price.toFixed(2),litres,cost:(Number(litres)*price).toFixed(2)}
}
export function capacityAt(index,seconds){
  return Math.min(99,[42,61,68,85][index]+Math.floor(Math.max(0,seconds)/[27,36,29,39][index]))
}
export function serviceMeters(t){
  const panel=sheet(512,640,()=>{}),c=panel.getContext('2d')
  const map=tex(panel,false,8)
  t.materials.readings=new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false})
  const position=(i,cb)=>{
    c.save();c.translate(i%2*256,Math.floor(i/2)*128)
    cb()
    c.restore()
  }
  function dispenser(i,grade,connected,time){
    const {cost,price,litres,name}=fuelReadout(grade,connected,time)
    position(i,()=>{
      c.fillStyle='#152124';c.fillRect(0,0,256,128)
      label(c,name+'     '+(connected?'已接枪':'待机'),128,15,17,connected?'#85f0c3':'#bed1d4',231)
      for(const [j,[key,value]] of [['金额  元',cost],['油量  L',litres],['单价',price]].entries()){
        const y=27+j*32
        label(c,key,45,y+14,17,'#f4f4e5',76)
        stroke(c,92,y,154,29,2,'#c9d5be')
        label(c,value,238,y+14,24,'#18262b',132,600,'right')
      }
    })
  }
  function charger(i,percent){
    position(i,()=>{
      c.fillStyle='#102b37';c.fillRect(0,0,256,128)
      label(c,percent?'充电中   '+percent+'%':'空闲    直流快充',128,31,29,'#92fee9',223)
      stroke(c,22,58,212,26,4,percent?'#516571':'#21757a')
      if(percent)stroke(c,22,58,2.12*percent,26,4,'#5ce6a6')
      else label(c,'连接后启动',128,70,19,'#cffff5',200)
      label(c,percent?'A 已连接     B 空闲':'A 枪就绪    B 枪就绪',128,104,17,'#d7f6ed',218)
    })
  }
  for(let j=0;j<3;j++)dispenser(j,j,false,0)
  charger(5,0)
  let previous=''
  t.progress=time=>{
    const seconds=Math.floor(time),levels=[0,1,2,3].map(i=>capacityAt(i,seconds))
    const word=Math.min(78,seconds)+'/'+levels.join('/')
    if(word===previous)return
    previous=word
    dispenser(3,0,true,seconds);dispenser(4,1,true,seconds)
    levels.forEach((p,i)=>charger(i+6,p))
    map.needsUpdate=true
  }
  t.progress(0)
  t.reading=(i,x,y,d,w,h,side=1)=>t.panel(x,y,d,w,h,0xffffff,'readings',cell(i,2,5,.002),side)
}
