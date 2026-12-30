import {panelHardware} from './deck-equipment.js'
import {servicePower} from '../sim/cabin.js'
import {fmcField} from '../sim/fmc.js'
import {surface,label,plate,keycap,line,cyan,green,amber,ivory,pad} from './deck-parts.js'
import {feet,indicatedHeight} from '../sim/aero.js'
import {headingOf,headingText} from '../sim/guidance.js'
import {cduPage,progress} from './cdu-pages.js'

const airbusLegends={RTE:'F-PLN',EXEC:'INSERT'}
const airbusPages={'ACT RTE 1':'F-PLN','APPROACH REF':'PERF APPR'}
const station=[
  ['call:0','FWD','呼叫前舱'],['call:1','MID','呼叫中舱'],['call:2','AFT','呼叫后舱'],
  ['call:3','ALL','全舱呼叫'],['pa','PA','旅客广播'],['fmc:PROG','PROG','在左侧飞管显示航程']
]
const ink=(c,s,x,y,size,color=ivory,align='left')=>label(c,String(s),x,y,size,color,align,'monospace')

// All raised keytops use one atlas and one draw batch. Keep the selectable
// width close to the pitch so adjacent keys never share an input target.
function keyboard(root,bind,frame){
  const caps=[]
  function button(key,x,y,w,title,legend=key,size=7.4,h=16.5){
    bind(root,x-71,131-y,3.2,w,h,'fmc:'+key,title)
    caps.push({key,x,y,w,h,legend,size})
  }
  for(let i=0;i<3;i++){
    const y=39+26*i
    button('L'+(i+1),10,y,15,'左行选键 '+(i+1),'',7,14)
    button(['PREV','DIR','NEXT'][i],131,y,18,['上一页','直飞目的地进近点','下一页'][i],undefined,5.3,16)
    const key=['RTE','PERF','PROG'][i]
    button(key,27+44*i,135,41,['航路与航班号','速度目标与进近参考','查看航程'][i],key,8.6,17)
  }
  for(const [i,key] of ['NAV','POS','FUEL','TO'].entries()){
    button(key,17+(i%2)*25,154+18*Math.floor(i/2),24,
      ['跑道方位与地面航迹','当前位置','燃油与续航','起飞参考速度'][i],key==='TO'?'T/O':key,7)
  }
  const row=i=>154+18*Math.floor(i/5)
  for(let i=0;i<26;i++){
    const letter=String.fromCharCode(65+i)
    button(letter,63.5+(i%5)*16.5,row(i),16.2,'输入字母 '+letter,letter,9.5)
  }
  for(const [i,key] of [...'123456789','DEL','0','CLR'].entries())
    button(key,12.5+(i%3)*16.5,190+18*Math.floor(i/3),16.2,
      key==='DEL'?'退一位或删除航班号':key==='CLR'?'清除输入':'输入数字 '+key,key,key.length===1?9.4:6)
  button('EXEC',104.75,244,62,'确认暂存的修改','EXEC',8.6)
  for(const x of [9,132])for(const y of [11,113])frame.screw(x-71,131-y,2)
  return (c,a)=>{
    const f=a.fmc,airbus=a.model==='a380'
    line(c,54.25,147,54.25,252,'#171413b8',.8)
    for(const {key,x,y,w,h,legend,size} of caps){
      const active=a.system.bus&&(f.page===key||key==='EXEC'&&f.pending)
      const face=/^\d$/.test(key)?'':airbus?airbusLegends[key]??legend:legend
      keycap(c,face,x,y,w,h,active,size)
      if(!legend){
        line(c,x-3.5,y,x+3.5,y,ivory,1.2)
        line(c,x+6,y,x+10,y,'#cbc2a7',.74)
      }
      if(/^\d$/.test(key)){
        // Lighter rounded numeric inserts distinguish them from the letter bank.
        const g=c.createLinearGradient(x,y-6,x,y+6)
        g.addColorStop(0,airbus?'#c2ccd4':'#e2cfa8')
        g.addColorStop(1,airbus?'#768994':'#ae936d')
        c.fillStyle=g;c.beginPath();c.arc(x,y,6.35,0,Math.PI*2);c.fill()
        label(c,key,x,y+.25,size,'#211e1c')
      }
    }
  }
}

function scratch(f,airbus){
  if(f.error)return f.error
  if(f.deleting)return 'DELETE'
  if(f.input)return f.input
  if(!f.pending)return '– – – –'
  const [key,value]=f.pending
  if(key==='flightNo')return value?'FLT NO '+value:'DELETE FLT NO'
  return (airbus?'TMPY ':'MOD ')+f.pending.join(' ').toUpperCase()
}

function flightPage(c,a,[title,index,rows]){
  const f=a.fmc,airbus=a.model==='a380'
  const heading=airbus?airbusPages[title]??title:title
  ink(c,heading,24,17,8,airbus?cyan:ivory)
  ink(c,index,115,17,6.3,ivory,'right')
  line(c,23,22,115,22,'#5f747a',.42)
  rows.forEach(([name,value,right,actual],i)=>{
    const y=39+26*i
    const field=fmcField(f.page,'L'+(i+1))
    const edit=field&&f.pending?.[0]===field
    const left=field?30:24
    ink(c,name,left,y-9,6.6,cyan)
    ink(c,edit?f.pending[1]||'--------':value,left,y+1,9.3,edit?amber:field||airbus?green:ivory)
    if(field){
      c.fillStyle=edit?amber:green
      c.beginPath()
      c.moveTo(21,y+1);c.lineTo(26,y-2);c.lineTo(26,y+4);c.fill()
    }
    if(right){
      ink(c,right,115,y-9,6.6,cyan,'right')
      ink(c,actual,115,y+1,8.9,ivory,'right')
    }
  })
  line(c,23,101,115,101,'#5f747a',.42)
  const entry=scratch(f,airbus)
  ink(c,entry,24,111,Math.min(8.3,147/entry.length),f.error||f.deleting?amber:f.pending?cyan:ivory)
}

export function computer(root,bind,monitor=false){
  const draw=surface(root,142,262,4,-11,7)
  const frame=panelHardware(root)
  frame.bezel(-2,65,101.8,113.8,4.56,1.99)
  if(!monitor){
    bind(root,-2,65,1,100,112,'screen:cdu','飞管输入屏')
    const keys=keyboard(root,bind,frame)
    frame.finish()
    return (a,light)=>{
      const f=a.fmc,info=cduPage(a)
      const stamp=[a.model,a.system.bus,f.input,f.deleting,f.pending,f.error,info]
      draw(stamp.join('|'),c=>{
        plate(c,18,9,102,114)
        keys(c,a)
        if(a.system.bus)flightPage(c,a,info)
      },light)
    }
  }
  frame.bezel(0,-24,121,46,3.65)
  bind(root,0,38,1,142,185,'screen:progress','航程与客舱状态')
  station.forEach(([code,,title],i)=>{
    const x=(i%3-1)*43,y=-78-Math.floor(i/3)*28
    frame.bezel(x,y,37,20,2.46)
    bind(root,x,y,3.2,39,23,code,title)
  })
  frame.finish()
  return (a,light)=>{
    const sys=a.system,cabin=sys.cabin,f=a.fmc
    const {dest,distance,speed,fuel,ete,eteLabel}=progress(a)
    const total=fuel.toFixed(1),alt=Math.round(indicatedHeight(a)*feet)
    const hdg=headingText(headingOf(a)),hyd=Math.round(sys.hyd*100)
    const sig=[a.model,dest.airport,sys.bus,f.flightNo,f.page,cabin.calls,cabin.remaining>0,
      cabin.external,distance,total,speed,ete,eteLabel,alt,hdg,hyd,sys.feed]
    draw(sig.join('|'),c=>{
      plate(c,18,9,102,114)
      plate(c,10.5,132,121,46)
      label(c,'ATTENDANT CALL',71,188,7.8)
      station.forEach(([,name],i)=>{
        const active=i<3?cabin.calls[i]:i===3?cabin.calls.every(Boolean):i===4?cabin.remaining>0:f.page==='PROG'
        keycap(c,name,28+43*(i%3),209+Math.floor(i/3)*28,38,21,active&&(i===5?sys.bus:servicePower(a)),9.3)
      })
      if(!sys.bus)return
      ink(c,'PROGRESS',23,19,8,a.model==='a380'?cyan:ivory)
      ink(c,f.flightNo||'--------',115,19,7.7,green,'right')
      ink(c,dest.airport+'  RW'+dest.runway,23,32,8.5,green)
      for(const [i,[name,value]] of [['DIST NM',distance],['GS KT',speed],[eteLabel,ete],['FUEL T',total]].entries()){
        const y=51+i*19
        ink(c,name,23,y,7.6,cyan)
        ink(c,value,115,y,9.3,green,'right')
      }
      ink(c,'HYD '+hyd+'%',16,141,7.7,sys.hyd<.7?amber:green)
      ink(c,'HDG '+hdg,77,141,7.7)
      ink(c,'ALT '+(alt<0?'-'+pad(-alt,4):pad(alt,5))+' FT',16,154,7.9)
      ink(c,'PUMPS',16,168,7.4,cyan)
      sys.feed.forEach((on,i)=>ink(c,on?'ON':'OFF',49+i*21,168,7.1,on?green:amber))
    },light)
  }
}
