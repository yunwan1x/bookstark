import {surface,label,plate,keycap,cyan,green,amber,ivory,pad} from './deck-parts.js'
import {knots,feet} from '../sim/aero.js'
import {headingOf} from '../sim/guidance.js'

export function computer(root,bind,monitor=false){
  const draw=surface(root,142,262,4,-11,7)
  const caps=[]
  if(monitor)bind(root,0,0,1,142,262,'info:progress')
  else bind(root,-1,65,1,102,114,'info:cdu')
  function button(key,txt,x,y,w,title){
    bind(root,x-71,131-y,1,w,22,'fmc:'+key,title)
    caps.push([key,txt,x,y,w])
  }
  if(!monitor){
    button('L1','▶',10,52,15,'为上方字段赋值')
    button('L2','▶',10,85,15,'为下方字段赋值')
    for(const [i,key] of ['RTE','PERF','PROG'].entries())button(key,key,28+i*43,140,39,['航向和目标高度','空速和着陆参考速度','查看航程'][i])
    ;['1','2','3','4','5','6','7','8','9','CLR','0','EXEC'].forEach((key,i)=>
      button(key,key,28+(i%3)*43,166+Math.floor(i/3)*26,38,key==='EXEC'?'执行修改':key==='CLR'?'清除输入':'输入 '+key))
    button('DIR','DIR',129,66,19,'选择直飞本场进近点，再按 EXEC')
  }
  return (a,light)=>{
    const sys=a.system,p=a.ap,f=a.fmc
    const page=monitor?'PROG':f.page
    const distance=(Math.hypot(a.region.threshold-a.s,a.x)/1852).toFixed(1)
    const total=(sys.tank.reduce((sum,v)=>sum+v,0)/1000).toFixed(1)
    const speed=Math.round(Math.hypot(a.vx,a.vs)*knots)
    const alt=Math.round((a.h+a.region.elevation)*feet)
    const sig=[sys.bus,page,p.heading,p.altitude,p.speed,p.vref,f.input,f.pending,f.error]
    if(page==='PROG')sig.push(distance,total,speed,alt,Math.round(a.time),Math.round(headingOf(a)),sys.hyd,sys.feed.join())
    draw(sig.join(),c=>{
      plate(c,18,9,102,114)
      for(const [key,txt,x,y,w] of caps)keycap(c,txt,x,y,w,20,sys.bus&&(key===page||key==='EXEC'&&f.pending),key==='DIR'?6.8:9.6)
      if(!sys.bus)return
      const text=(s,y,size=7.8,color=ivory,x=23,align='left')=>label(c,s,x,y,size,color,align,'monospace')
      text(page==='RTE'?'ACT RTE 1':page==='PERF'?'APPROACH REF':'PROGRESS',20,8,ivory,69,'center')
      text(a.region.airport+'  RW'+a.region.runway,32,8.5,green)
      const rows=page==='RTE'?[['HDG',pad(p.heading)+'°'],['ALT FT',p.altitude]]:
        page==='PERF'?[['IAS KT',p.speed],['VREF KT',p.vref]]:
        [['DIST NM',distance],['GS KT',speed]]
      rows.forEach(([name,value],i)=>{
        text(name,47+i*32,7.6,cyan)
        text(value,59+i*32,10.6,green)
      })
      if(monitor){
        text('FUEL '+total+' T',111,8,green)
        plate(c,9,131,124,121)
        text('SYS  STATUS',144,9,cyan)
        text('HYD     '+Math.round(sys.hyd*100)+'%',162,8.4,sys.hyd<.7?amber:green)
        text('HDG     '+pad(headingOf(a)),179,8.4)
        text('ALT   '+pad(alt,5),196,8.4)
        text('FUEL PUMPS',214,8.4,cyan)
        sys.feed.forEach((on,i)=>text(on?'ON':'OFF',232,8.3,on?green:amber,21+i*26))
      }else{
        const mod=f.pending?'MOD '+f.pending.join(' ').toUpperCase():''
        text(f.error||f.input||mod||'□□□□',111,7.7,f.error?amber:mod?cyan:ivory)
      }
    },light)
  }
}
