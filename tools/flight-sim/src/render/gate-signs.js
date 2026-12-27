import * as T from 'three'
import {mesh} from './primitives.js'
import {surfaceBatch} from './structures.js'

// One backlit atlas. Coordinates run from the upper left of the artwork.
// The flight-dependent cells are refreshed only when state changes.
export function wayfinding(root,a){
  const c=document.createElement('canvas')
  c.width=2048
  c.height=1024
  const g=c.getContext('2d'),art=surfaceBatch(),hk=a.region.id==='hk'
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  const navy='#0b2035',gold='#ffcb31',white='#f7fbff'
  function fill(x,y,w,h,color=navy){
    g.fillStyle=color
    g.fillRect(x,y,w,h)
  }
  function label(str,x,y,size,w,color=white,align='left',weight=650){
    g.fillStyle=color
    g.textBaseline='middle'
    g.textAlign=align
    g.font=weight+' '+size+'px Arial, sans-serif'
    g.fillText(str,x,y,w)
  }
  function arrow(x,y,s,angle){
    g.save()
    g.translate(x,y)
    g.rotate(angle)
    g.scale(s,s)
    g.strokeStyle=gold
    g.lineWidth=.119
    g.beginPath()
    g.moveTo(0,.41)
    g.lineTo(0,-.41)
    g.moveTo(-.372,-.075)
    g.lineTo(0,-.44)
    g.lineTo(.372,-.075)
    g.stroke()
    g.restore()
  }
  function bilingual(x,y,local,en,w,color=white){
    label(local,x,y-27,49,w,color)
    label(en,x,y+31,43,w,color,'left',550)
  }
  fill(0,0,c.width,c.height)
  // Fixed signs occupy the right edge and bottom of the sheet.
  arrow(1387,104,113,0)
  bilingual(1485,104,hk?'機坪樓梯':'エプロン階段','Apron stairs',517)
  arrow(1387,303,113,0)
  bilingual(1485,303,hk?'離境大堂':'出発ロビー','Departure hall',517)
  // A ticket outline is legible before a scan. A check mark would imply
  // that a boarding pass had already been accepted.
  fill(1280,400,768,200,'#103c3d')
  fill(1324,456,116,85,'#8aefd7')
  fill(1332,464,100,69,'#103c3d')
  for(let i=0;i<6;i++)fill(1345+i*12,478,4+(i%3)*2,38,'#8aefd7')
  fill(1307,500,150,6,white)
  bilingual(1486,501,hk?'掃描登機證':'搭乗券をスキャン','Scan boarding pass',525)
  for(const [priority,y] of [[true,700],[false,912]]){
    const ink=priority?gold:white
    fill(1280,y-100,768,200,navy)
    fill(1292,y-87,10,174,ink)
    fill(1492,y-67,3,134,'#527080')
    if(priority){
      for(const dy of [-22,22]){
        g.beginPath()
        g.moveTo(1341,y+dy+18)
        g.lineTo(1396,y+dy-14)
        g.lineTo(1451,y+dy+18)
        g.strokeStyle=gold
        g.lineWidth=15
        g.stroke()
      }
    }else{
      g.beginPath()
      g.arc(1396,y,60,0,2*Math.PI)
      g.lineWidth=7
      g.strokeStyle=white
      g.stroke()
      label('i',1396,y+6,97,60,white,'center',700)
    }
    const local=priority?(hk?'優先登機':'優先搭乗'):(hk?'登機服務':'搭乗手続き')
    label(local,1541,y-31,58,473,ink)
    label(priority?'Priority':'Gate services',1541,y+37,49,473,white,'left',550)
  }
  for(const [i,name] of ['A E R O   •   C O F F E E','D U T Y   F R E E','旅   •   T R A V E L','T E A   H O U S E'].entries()){
    const x=(i%2)*480,y=768+(i>>1)*128
    fill(x,y,480,128,i===0||i===3?'#362520':'#12232c')
    label(name,x+240,y+66,51,445,i===0||i===3?'#ffdcac':white,'center',500)
  }

  let previous
  function update(){
    const gate=a.ground.stand===1?'G02':'G01'
    const flight=a.fmc.flightNo||(a.model==='a380'?'CZ380':'CX748')
    const arrived=a.ground.afterLanding
    const status=arrived?'Arrived':a.ground.tug?'Closed':'Boarding'
    const local=arrived?(hk?'已抵達':'到着済み'):a.ground.tug?(hk?'已關閉':'搭乗終了'):(hk?'登機中':'搭乗中')
    const aircraft=a.model==='a380'?'A380-800':'747-8'
    const key=[gate,flight,status,aircraft].join('|')
    if(key===previous)return
    previous=key
    fill(0,0,1280,768)
    fill(7,7,476,234,gold)
    label(gate,244,138,196,427,navy,'center',750)
    bilingual(558,126,hk?'登機閘口':'搭乗口','Boarding gate',520)
    arrow(1140,125,144,0)
    // One current flight, with reserved widths for aircraft and gate.
    // Keep the large digits and status readable on the reader repeaters.
    fill(0,256,1280,512,'#071b2b')
    fill(0,256,1280,101,'#143955')
    label(hk?'香港國際機場   HONG KONG':'東京 羽田   TOKYO HANEDA',46,310,46,833)
    fill(991,266,273,81,gold)
    label(gate,1128,311,72,241,navy,'center',750)
    fill(42,379,8,184,'#75c3dd')
    label(flight,80,481,flight.length>7?127:152,718)
    fill(829,396,2,151,'#416781')
    label(hk?'機型   AIRCRAFT':'機種   AIRCRAFT',1232,423,36,363,'#98bdd5','right',500)
    label(aircraft,1234,505,77,366,white,'right',600)
    const boarding=status==='Boarding'
    fill(0,588,1280,180,boarding?'#005447':arrived?'#184566':'#4c3340')
    fill(0,588,1280,5,boarding?'#73e6c7':arrived?'#73bbde':gold)
    label(local,45,682,83,512)
    label(status.toUpperCase(),1232,682,78,615,white,'right')
    // Small agent-facing workstations share the atlas. Keep the gate and
    // flight live and suggest list / cabin views without passenger data.
    for(const cabin of [false,true]){
      const y=cabin?896:768
      fill(960,y,320,128,'#183144')
      fill(960,y,320,31,'#315773')
      label(flight,976,y+17,18,134)
      label(gate,1264,y+17,18,58,gold,'right')
      fill(970,y+39,65,79,'#112538')
      for(let i=0;i<5;i++)fill(977,y+45+i*14,47-i%3*10,5,i===0?'#85b9d1':'#526b81')
      if(cabin){
        for(let i=0;i<13;i++)for(const row of [0,1,3,4,5,7,8])
          fill(1048+i*17,y+39+row*9,11,7,'#80a4b9')
      }else{
        for(let i=0;i<5;i++){
          const line=y+47+i*15
          fill(1046,line,216,1,'#43576b')
          fill(1046,line-5,79+i%3*19,4,'#a3bccd')
          fill(1185,line-5,46,4,'#7598b3')
          fill(1246,line-6,14,5,'#7598b3')
        }
      }
    }
    map.needsUpdate=true
  }
  update()
  const cells={deskList:[960,768,320,128],deskCabin:[960,896,320,128],gate:[0,0,1280,248],turn:[0,0,1020,248],arrow:[1040,26,200,200],flight:[0,256,1280,512],stairs:[1280,0,768,200],
    hall:[1280,200,768,200],scan:[1280,400,768,200],priority:[1280,600,768,200],service:[1280,800,768,224]}
  function sign(name,x,y,z,w,h,face=-1){
    const [u,v,p,q]=cells[name]||[(name%2)*480,768+(name>>1)*128,480,128]
    const l=(u+3)/2048,r=(u+p-3)/2048,t=1-(v+3)/1024,b=1-(v+q-3)/1024
    const i=x-face*w/2,j=x+face*w/2
    // Rotate the up arrow to point left from the apron stair landing.
    const uv=name==='arrow'?[l,t,l,b,r,b,r,t]:[l,b,r,b,r,t,l,t]
    art.quad([i,y-h/2,z],[j,y-h/2,z],[j,y+h/2,z],[i,y+h/2,z],0xffffff,uv)
  }
  function finish(){
    const display=mesh(root,art.geometry(),new T.MeshBasicMaterial({map,toneMapped:false}))
    display.onBeforeRender=update
  }
  return {sign,finish}
}
