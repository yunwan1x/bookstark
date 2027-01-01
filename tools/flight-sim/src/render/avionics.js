import * as T from 'three'
import {rounded} from './interior-materials.js'
import {mesh,group} from './primitives.js'
import {attach,location,contact,mat,tan,surface,label,plate,keycap,dial,line,green,cyan,amber} from './deck-parts.js'
import {masterLamps,timerText,tuning} from '../sim/panel.js'
import {wiperPanel,wiperShaft,wiperScale,setWiperShaft} from './wiper-selectors.js'

// The wide station, the forward view and the close-ups refer to the same
// controls. Each projected rectangle belongs to its physical control.
function strip(parent,bind,w,h,fields,scale=1) {
  const draw=surface(parent,w,h,Math.max(2.6,Math.min(5,4/scale)),-8,4)
  const cell=w/fields.length
  const controls=fields.map(([key,legend,title,style='rot'],i)=>{
    const x=(i+.5)*cell,button=style!=='rot'
    const rain=key.startsWith('wiper')
    const radius=Math.min(12,h*.194,cell*(rain?.166:.231))
    const wheel=button?null:rain?wiperShaft(parent,x-w/2,-h*.064,radius,key.at(-1)):
      dial(parent,x-w/2,-h*.064,radius,mat(tan,.44,.26))
    bind(parent,x-w/2,0,button?3.15:5+radius*.66,cell-1.8,h-2.7,
      style==='command'?key:style+':'+key,title)
    return {key,legend,x,wheel,radius}
  })
  return (a,light)=>{
    const d=a.system.instruments,s=a.system
    const values=controls.map(({key})=>{
      if(key.startsWith('engine:')){const i=+key.at(-1);return s.start[i]?'START':s.idle[i]>.95?'RUN':'OFF'}
      if(key==='control')return a.direct?'MAN':'AUTO'
      if(key==='trim')return Math.round(a.trim*1800/Math.PI)/10
      if(key==='apu')return s.apuSpeed>=1?'AVAIL':s.apu?'START':'OFF'
      if(key==='parking')return s.parking?'SET':'OFF'
      if(key==='std')return d.std
      if(key==='baro'&&d.std)return d.preset
      if(key==='clock')return timerText(d.chronometer)
      if(key==='reset'||key==='check')return false
      return d[key]
    })
    for(const [i,{key,wheel}] of controls.entries()){
      if(!wheel)continue
      const v=values[i]
      if(key.startsWith('wiper')){
        setWiperShaft(wheel,a.model,v)
        continue
      }
      const normalized=key==='trim'?(v+6)/18:key==='baro'?(v-950)/100:key==='range'?v/5:key==='nd'||key==='source'?v/2:
        key.startsWith('dim')||['backlight','overhead'].includes(key)?v/1.25:v
      wheel.rotation.z=2.29-4.58*normalized
    }
    draw([a.model,s.bus,a.grounded,d.running,...values].join(),c=>{
      controls.forEach(({key,legend,x,wheel,radius},i)=>{
        const v=values[i]
        if(i)line(c,cell*i,4,cell*i,h-4,'#100d0a9c',.97)
        if(!wheel){
          const lit=typeof v==='boolean'?v:key==='clock'?d.running:v!=='OFF'
          const tall=typeof v==='string'
          keycap(c,legend,x,tall?h*.42:h/2,cell*.813,tall?h*.45:h*.666,lit&&s.bus,Math.min(cell/6.6,h*.175,10))
          if(tall&&s.bus)label(c,v,x,h*.818,Math.min(10,cell*.17),v==='START'?amber:green,'center','monospace')
          return
        }
        if(key.startsWith('wiper'))return wiperScale(c,a.model,x,h*.564,radius,cell,h,true)
        label(c,key==='dimSys'&&a.model==='a380'?'ECAM':legend,x,h*.151,Math.min(cell/7.4,h*.159,9.8))
        for(let j=-3;j<=3;j++){
          const dx=Math.sin(j*.75),dy=Math.cos(j*.75),y=h*.564
          line(c,x+dx*radius*1.25,y-dy*radius*1.25,x+dx*radius*1.47,y-dy*radius*1.47,'#eee0ccae',.82)
        }
        const caption=key==='trim'?v.toFixed(1)+'°':
          key==='baro'?v:key==='nd'?['MAP','ROSE','ILS'][v]:key==='source'?['VHF1','VHF2','INT'][v]:
          key==='range'?v?a.grounded&&!d.nd?100*2**(v-1)+'M':[0,3,6,10,20,40][v]+'NM':'AUTO':Math.round(100*v)+'%'
        plate(c,x-cell*.32,h*.811,cell*.64,h*.16)
        if(s.bus)label(c,caption,x,h*.898,Math.min(cell*.137,h*.139,9.3),cyan,'center','monospace')
      })
    },light)
  }
}

function panelRadio(parent,bind,index){
  const w=182,h=93,id='radio'+index
  const draw=surface(parent,w,h,4,-13,5)
  const knobs=[-55,55].map((x,i)=>{
    const k=dial(parent,x,-18,13,mat(tan))
    bind(parent,x,-17,13,59,47,'rot:'+id+(i?'KHz':'MHz'),index+' 号无线电备用频率'+(i?'微调':'粗调'))
    return k
  })
  bind(parent,0,-13,3,43,33,'aux:'+id+'Swap',index+' 号主备频率交换')
  return (a,light)=>{
    const d=a.system.instruments,r=d.radio[index-1],power=a.system.bus
    knobs[0].rotation.z=-Math.floor(r.standby/1000)*Math.PI/7
    knobs[1].rotation.z=-(r.standby%1000)*Math.PI/500
    draw([power,r.active,r.standby,d.monitor,d.source].join(),c=>{
      label(c,'ACTIVE',41,10,7.5)
      label(c,'VHF '+index,91,10,7.7,cyan)
      label(c,'STANDBY',141,10,7.5)
      for(const [x,f,ink] of [[44,r.active,green],[138,r.standby,amber]]){
        plate(c,x-37,17,74,23)
        if(power)label(c,tuning(f),x,29,14.3,ink,'center','monospace')
      }
      label(c,'MHz',36,86,7);label(c,'kHz',146,86,7)
      keycap(c,'XFR',91,60,38,24,false,10)
      if(power&&d.monitor&&d.source===index-1)label(c,'RX',91,82,9,green)
    },light)
  }
}
function master(parent,bind){
  const draw=surface(parent,41,52,4,-22)
  bind(parent,0,0,3,41,52,'aux:warning','主警告与警告灯测试')
  return (a,light)=>{
    const {message,red,amber}=masterLamps(a)
    draw([message,red,amber].join(),c=>{
      keycap(c,'',20.5,26,38,48,false)
      c.fillStyle=red?'#ed3022':'#461f1d'
      c.fillRect(4,5,33,19)
      label(c,'MASTER',20.5,10,6.4,red?'#fff':'#eaa9a0')
      label(c,'WARN',20.5,18,7,red?'#fff':'#eaa9a0')
      c.fillStyle=amber?'#e08b16':'#4c3718';c.fillRect(4,27,33,19)
      label(c,'CAUT',20.5,36,7.8,amber?'#fffbef':'#e7b670')
    },red||amber?1.65:light)
  }
}
const screenDials=[['dimPfd','PFD','主飞行屏亮度'],['dimNd','ND','导航屏亮度'],['dimSys','EICAS','发动机与系统屏亮度']]
const pages=[['n1Page','ENG','发动机明细','aux'],['sysPage','SYS','翻阅系统页','aux']]
const nav=[['nd','MODE','导航方式'],['range','RANGE','地图范围'],['baro','BARO','气压基准'],['std','STD','切换标准气压','aux']]
const heat=side=>[['shoulder'+side,'SHLDR','肩部加热'],['foot'+side,'FOOT','脚部加热'],['vent'+side,'AIR','通风量']]
const lighting=side=>[['map'+side,'MAP','地图灯'],['read'+side,'READ','阅读灯'],['wiper'+side,'WIPER','雨刷速度']]
export function auxiliary(root,wide,bind){
  const effects=[]
  const row=(x,y,z,w,h,fields)=>effects.push(strip(attach(root,x,y,z),bind,w,h,fields))
  const lightLevel=['backlight','LEGEND','面板背光']
  const standby=['dimStandby','STBY','备用仪表亮度']
  const cover=[['defog','DEFOG','风挡除雾','aux'],['windowHeat','W HEAT','风挡加热','aux']]
  if(wide){
    for(const side of [-1,1]){
      const left=side<0,j=left?'L':'R'
      // Replace the fixed lighting and switch details in the old lining.
      const lampMount=attach(root,left?92:1582,58,141)
      lampMount.rotation.z=.243*side
      for(const [r,z,col] of [[43,0,0x463931],[39,2,0x918577],[36,4,0x231f1f]]){
        const collar=mesh(lampMount,new T.CylinderGeometry(r,r+1,2,40),mat(col,.37,.44),0,0,z)
        collar.rotation.x=Math.PI/2
        collar.scale.z=.412
      }
      const bulb=mat(0xada38d,.48,.075)
      bulb.emissive.setHex(0xffc16b)
      mesh(lampMount,new T.SphereGeometry(1,32,16),bulb,0,0,5).scale.set(33,13,6)
      bind(lampMount,0,0,9,75,31,'aux:taskLamp'+j,'阅读灯开关')
      effects.push(a=>bulb.emissiveIntensity=a.system.bus?a.system.instruments['read'+j]*2.75:0)
      const jamb=attach(root,836+side*578,491,56)
      mesh(jamb,rounded(190,139,8,3),mat(0x382b24,.64,.17),0,0,-6)
      const filler=attach(root,836+side*444,495,-9)
      mesh(filler,rounded(91,126,4,2),mat(0x473b33,.6,.22),0,0,-3)
      const trim=attach(root,836+side*690,616,96)
      // The Airbus side stick occupies the Boeing trim box position.
      // Recess the hardware into the sill and anchor its inboard edge to
      // the jamb. At this viewing angle the aft lip casts a visible shadow.
      const skirt=mat(0x382b24,.75,.15),gasket=mat(0x16191b,.85,0,'rubber')
      mesh(trim,rounded(130,84,17,5),skirt,0,-1,-18)
      mesh(trim,rounded(123,76,4,2),gasket,0,0,-9)
      mesh(trim,rounded(99,54,66,4),skirt,-side*23,-2,-49)
      contact(trim,1,-6,-27,188,124,.75)
      for(const x of [-1,1])for(const y of [-1,1]){
        const pin=mesh(trim,new T.CylinderGeometry(1.78,2,1.5,10),mat(0x797065,.42,.55),x*61,y*37,-8.7)
        pin.rotation.x=Math.PI/2
      }
      const mount=[location(836+side*690,616,96),location(836+side*738,490,96)]
      effects.push(a=>{
        const airbus=a.model==='a380'
        trim.position.set(...mount[+airbus])
        trim.rotation.z=side*(airbus?.064:.17)
      })
      effects.push(strip(trim,bind,119,72,[['control','MODE','配平模式','command'],['trim','TRIM','俯仰配平']]))
      const x=836+side*583
      row(x,457,79,165,59,heat(j))
      row(x,518,79,165,58,lighting(j).slice(0,2))
      effects.push(wiperPanel(attach(root,836+side*370,184,112),bind,j))
      row(836+side*432,388,66,231,58,nav)
      effects.push(master(attach(root,836+side*261,365,45),bind))
      const wx=836+side*581
      row(wx,55,148,248,72,left?[['dome','DOME','顶灯'],['flood','FLOOD','泛光灯'],lightLevel,['overhead','OVHD','顶板照明']]:
        [['apu','APU','辅助动力装置','command'],['parking','PARK','驻车制动','command'],...cover])
      const start=i=>['engine:'+i,'ENG '+(i+1),'发动机 '+(i+1)+' 启停','command']
      row(wx,119,148,248,53,left?[['clock','CHR','计时器','aux'],['reset','RESET','计时复位','aux'],...pages]:
        [0,1,2,3].map(start))
      const radio=attach(root,836+side*198,898,261)
      radio.scale.y*=.838
      effects.push(panelRadio(radio,bind,left?1:2))
      const phone=attach(root,836+side*792,574,104)
      bind(phone,0,0,0,88,74,'aux:handset','机内通话手柄')
      const lamp=mesh(phone,new T.SphereGeometry(3.3,12,8),new T.MeshBasicMaterial({color:0x6aff9e}))
      lamp.position.set(-side*26,-20,0)
      effects.push(a=>{
        const d=a.system.instruments
        lamp.visible=a.system.bus&&d.monitor&&d.source===2
      })
    }
    row(836,898,263,206,78,[['source','MIC','音源选择'],['volume','VOL','监听音量'],
      ['monitor','RX','通讯监听','aux'],['squelch','SQ','静噪','aux'],['check','TEST','通讯测试','aux']])
    row(830,565,71,307,38,[standby,...screenDials,...pages])
  }else{
    row(212,699,82,182,81,heat('L'))
    row(253,622,80,165,65,lighting('L'))
    row(413,748,103,172,85,nav)
    row(1410,879,151,451,94,[...screenDials,...pages,lightLevel])
    row(1096,857,152,91,93,[standby])
    effects.push(master(attach(root,910,477,69,1.48),bind))
  }
  return (a,light)=>{for(const effect of effects)effect(a,light)}
}
