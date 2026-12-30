import {indoorAir} from './cabin-air.js'
import * as T from 'three'
import {group,mesh,boxes} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {rounded} from './interior-materials.js'
import {floorCovering,hardwareBatch} from './cabin-surfaces.js'
import {placard,rect} from './cabin-finishes.js'
import {strut,weld} from './airframe-geometry.js'
import {modePanel,pedestal,overhead,cabinPanel} from './deck-equipment.js'
import {coatHardware,hardwarePalette,column,sidestick} from './deck-parts.js'
import {instruments,bindInstrumentAtlas} from '../ui/instruments.js'
import {a380Station} from './a380-station.js'
import {airbusShell,airbusSeats,airbusGlare} from './a380-shell.js'

const seal=0x171c21,alloy=0xb5b8b6

// Local origin is the door sill. The hinges and both handles clear the
// centre passage when the door folds against the port equipment locker.
export function cockpitEntry(inside,deck,finish,add,front,wide){
  const width=wide?5.34:4.423,height=wide?2.232:2.31,wall=wide?0xece7dd:0xeae6dc
  const sideWidth=width/2-.583
  for(const s of [-1,1]){
    add(s*(.583+sideWidth/2),height/2,front,sideWidth,height,.12,wall)
    add(s*.563,1.018,front+.036,.057,2.036,.118,0x777870)
    add(s*.548,1.018,front+.098,.021,2.036,.01,alloy)
  }
  add(0,(height+2.02)/2,front,1.166,height-2.02,.12,wall)
  add(0,2.048,front+.081,1.175,.056,.038,0x777870)
  add(0,.004,front,1.086,.008,.17,alloy)
  const hinge=group(deck,-.575,0,front-.036)
  const door=wide?0x445564:0x585859
  hardwareBatch(hinge,finish,[
    [.575,1.025,0,1.151,2.05,.056,door],
    [.575,1.027,.03,1.046,1.946,.009,wide?0x4c5c69:0x626262],
    [.575,.162,.038,.944,.176,.009,0x797065],
    [.575,1.031,-.033,1.02,1.92,.011,0x424448],
    ...[-1,1].flatMap(s=>[
      [.974,.969,s*.039,.082,.194,.015,0x22282e],
      [.911,.956,s*.051,.193,.034,.012,alloy],
      [.575,1.426,s*.043,.035,.035,.012,seal]
    ])
  ])
  placard(hinge,'FLIGHT DECK',.575,1.61,.042,.589,.107)
  const room=group(deck,0,0,front)
  room.visible=false
  let update,aircraft
  inside.userData.entry=w=>{
    // Include the full backward travel of the third-person camera.
    const distance=w?.onboard&&w.zone==='upper'?w.z-front:Infinity
    const opening=1-T.MathUtils.smoothstep(distance,3.7,5.25)
    hinge.rotation.y=opening*Math.PI/2
    room.visible=opening>0
    if(room.visible&&!update){
      update=flightStation(room,finish,wide)
      indoorAir(room)
      if(aircraft)update(aircraft)
    }
  }
  return a=>{
    aircraft=a
    if(room.visible)update(a)
  }
}

// A continuous tapered nose. The six windscreen panes are transparent
// openings into the same moving world seen from the pilot seat.
function enclosure(root,finish,wide,add){
  const liner=surfaceBatch(),glass=surfaceBatch(),rug=surfaceBatch()
  const frame=group(root),rubber=finish('rubber',{color:seal}),trim=finish('polymer',{color:wide?0xb9c1c8:0xb9afa0})
  const rail=wide?0x617181:0x776c60,skin=wide?0xbac4cd:0xcac1b5
  if(wide)airbusShell(root,finish,add,liner,glass)
  for(const s of [-1,1]){
    // Bottom and top corners of each windscreen pillar in flight deck metres.
    const stations=[
      [[0,1.15,-3.84],[0,1.95,-3.44]],
      [[s*1.13,1.16,-3.51],[s*(wide?.87:.81),1.923,-3.17]],
      [[s*1.56,1.04,-2.69],[s*1.37,1.88,-2.55]],
      [[s*1.66,1.03,-1.51],[s*1.45,1.88,-1.48]],
      [[s*1.74,1.03,0],[s*1.57,1.88,0]]
    ]
    for(let i=1;i<stations.length;i++){
      const [a,b]=stations[i-1],[c,d]=stations[i]
      const down=([x,,z])=>[x,0,z],ridge=([,,z])=>[0,2.246,z]
      rug.quad([0,0,a[2]],down(a),down(c),[0,0,c[2]],0xe1e3e6)
      if(wide)continue
      liner.quad(down(a),down(c),c,a,rail)
      // Keep the centre of the ceiling high over the entry passage.
      const brow=([x,y,z])=>[x*.57,y+.249,z]
      liner.quad(b,d,brow(d),brow(b),skin)
      liner.quad(brow(b),brow(d),ridge(d),ridge(b),skin)
      if(i===4)liner.quad(a,c,d,b,skin)
      else{
        glass.quad(a,c,d,b)
        strut(frame,rubber,a,c,.041)
        strut(frame,rubber,b,d,.04)
        strut(frame,trim,brow(b),brow(d),.026)
        // The weather seal surrounds the inboard pillar cover on both sides.
        strut(frame,rubber,c,d,.096,.105)
        const cover=([x,y,z])=>[x-s*.052,y,z+.055]
        strut(frame,trim,cover(c),cover(d),.067,.076)
      }
    }
    if(s>0&&!wide){
      strut(frame,rubber,...stations[0],.048,.058)
      strut(frame,trim,[0,1.159,-3.789],[0,1.958,-3.389],.035,.039)
    }
    if(!wide){
      const pivot=[s*.11,1.19,-3.76],joint=[s*.62,1.245,-3.594]
      strut(frame,rubber,pivot,joint,.013)
      strut(frame,rubber,[s*.22,1.238,-3.714],[s*.97,1.264,-3.49],.011)
      add(s*.11,1.186,-3.744,.073,.061,.08,seal)
    }
    // Side console, rear equipment lockers and recessed, latched drawers.
    add(s*1.473,.395,-2.027,.342,.79,1.416,rail)
    add(s*1.412,.815,-2.023,.385,.046,1.43,seal)
    add(s*1.323,.92,-.696,.659,1.84,1.306,rail)
    add(s*.991,1.43,-.7,.025,.66,1.228,0x282b2e)
    for(let j=0;j<3;j++){
      const z=-.269-j*.42
      add(s*.968,1.43,z,.042,.62,.392,wide?0x758491:0x93877a)
      add(s*.939,1.24,z,.022,.051,.16,seal)
      add(s*.923,1.24,z,.017,.017,.135,alloy)
      add(s*.977,.309+j*.235,-.691,.04,.22,1.189,skin)
      add(s*.949,.363+j*.235,-.691,.021,.025,.28,0x44484b)
    }
    add(s*.962,.992,-.694,.108,.043,1.28,alloy)
    for(let j=0;j<13;j++)add(s*.975,1.807,-.256-j*.072,.044,.032,.042,seal)
    add(s*.798,2.091,-1.132,.042,.017,1.978,alloy)
  }
  // The entry faces the inner door jamb. Recess the telephone and its
  // handset in the narrow space between the starboard locker and the frame.
  add(.775,1.252,-.084,.349,1.482,.047,rail)
  add(.772,1.466,-.122,.264,.418,.04,seal)
  strut(frame,rubber,[.707,1.333,-.166],[.707,1.557,-.166],.026)
  for(const d of [-1,1])strut(frame,rubber,[.707,1.445+d*.112,-.152],[.707,1.445+d*.112,-.207],.04,.034)
  for(let j=0;j<4;j++)for(let i=0;i<3;i++)
    add(.795+i*.031,1.538-j*.04,-.154,.024,.027,.021,0xbcbcb5)
  placard(root,'INTERPHONE',.792,1.638,-.145,.151,.031,Math.PI)
  for(let j=0;j<13;j++)add(.771,.712+j*.023,-.114,.257,.011,.019,seal)
  for(const s of [-1,1]){
    strut(frame,trim,[s*.52,2.086,-.114],[s*.52,2.086,-.945],.025)
    strut(frame,trim,[s*.52,2.086,-.945],[s*.52,2.2,-.945],.025)
  }
  weld(frame)
  mesh(root,liner.geometry(),finish('polymer',{vertexColors:true,side:T.DoubleSide}))
  mesh(root,glass.geometry(),new T.MeshBasicMaterial({side:T.DoubleSide,color:0x98c6df,
    transparent:true,depthWrite:false,opacity:.052,forceSinglePass:true}))
  floorCovering(root,finish,rug)
}

export function crewSeats(root,finish,wide,add){
  const pads=[],rails=group(root),metal=finish('alloy',{color:0x898b8c})
  const shell=wide?0x34434e:0x4b413b,cushion=wide?0x687883:0x736c65
  for(const s of [-1,1]){
    const x=s*.846
    for(const d of [-1,1]){
      add(x+d*.181,.025,-2.032,.042,.05,1.015,alloy)
      add(x+d*.181,.053,-2.032,.017,.01,1.014,seal)
      add(x+d*.257,.714,-2.072,.056,.205,.24,shell)
      pads.push([x+d*.257,.817,-2.096,.076,.069,.443,seal])
      strut(rails,metal,[x+d*.113,1.25,-1.774],[x+d*.113,1.431,-1.747],.013)
      add(x+d*.199,1.019,-1.681,.038,.637,.021,0x24292c)
      add(x+d*.199,.966,-1.66,.052,.076,.02,alloy)
    }
    add(x,.226,-2.032,.409,.329,.554,seal)
    add(x,.422,-2.047,.506,.081,.606,shell)
    pads.push([x,.51,-2.088,.502,.122,.555,cushion],
      [x,.934,-1.851,.507,.824,.194,cushion],
      [x,1.431,-1.753,.424,.234,.173,cushion],
      [x,1.431,-1.662,.353,.162,.023,shell])
    add(x,.957,-1.735,.473,.72,.081,shell)
    add(x,.871,-1.686,.333,.304,.027,seal)
    add(x,.838,-1.654,.308,.198,.041,0x505054,0,'leather')
    add(x,.933,-1.628,.307,.016,.015,0x8b8582)
    if(!wide)strut(rails,metal,[x,.14,-2.729],[x,.641,-2.589],.041)
  }
  weld(rails)
  boxes(root,finish('wool'),pads,rounded(1,1,1,.148))
}

// Reuse the flight instruments with their original display regions. Drawing
// is deferred until a screen actually enters the camera frustum.
function displays(root,finish){
  const sheet=document.createElement('canvas')
  const request=instruments(sheet),draw=bindInstrumentAtlas(sheet)
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace
  const faces=surfaceBatch(),binnacle=group(root,0,.856,-3.002),parts=[]
  binnacle.rotation.x=-.18
  for(const [x,u,w] of [[-1.005,0,222],[-.656,240,219],[-.18,611,236],[.18,869,196],[.656,240,219],[1.005,0,222]]){
    parts.push([x,0,-.066,.344,.36,.105,seal],[x,0,-.013,.318,.318,.022,0x303438])
    for(let j=-2;j<=2;j++)parts.push([x+j*.043,-.166,-.009,.029,.011,.014,0x737579])
    faces.quad([x-.147,-.142,0],[x+.147,-.142,0],[x+.147,.142,0],[x-.147,.142,0],
      0xffffff,rect(u/1065,0,w/1065,1))
  }
  hardwareBatch(binnacle,finish,parts)
  const screens=mesh(binnacle,faces.geometry(),new T.MeshBasicMaterial({map,toneMapped:false}))
  screens.onBeforeRender=()=>{if(draw())map.needsUpdate=true}
  return request
}

function flightStation(room,finish,wide){
  const hardware=[],add=(...part)=>hardware.push(part)
  enclosure(room,finish,wide,add)
  if(wide)airbusSeats(room,finish,add)
  else crewSeats(room,finish,wide,add)
  const request=wide?a380Station(room,finish):displays(room,finish)
  const panel=wide?0x445567:0x655547
  add(0,.544,-3.285,2.497,1.088,.361,panel)
  add(0,1.101,-3.113,.98,.164,.571,seal)
  const efis=wide?airbusGlare(room,finish,add):null
  if(!wide)add(0,1.186,-3.09,.966,.029,.58,0x373b40,0,'leather')
  if(!wide){
    add(0,.328,-2.625,.578,.656,.901,panel)
    add(0,.657,-2.625,.594,.044,.904,seal)
  }
  if(wide){
    add(0,2.135,-2.047,.941,.162,1.852,0x344354)
    add(0,2.01,-2.917,.93,.21,.25,seal)
  }else{
    add(0,2.123,-2.041,.846,.117,1.906,panel)
    add(0,2.06,-2.617,.831,.054,.579,seal)
  }
  const knobs=group(room),cap=!wide&&finish('polymer',{color:0xc1b095})
  for(const s of [-1,1]){
    // Sweep the glare shield towards the side windows, with a padded lip
    // over the navigation display controls and master warning switches.
    const yaw=-s*.16
    add(s*.872,1.093,-3.05,.839,.129,.49,seal,yaw)
    if(!wide){
      add(s*.866,1.105,-2.808,.802,.098,.045,panel,yaw)
      add(s*.866,1.164,-2.818,.849,.032,.104,0x303337,yaw,'leather')
    }
    if(!wide)for(let i=0;i<3;i++){
      const x=s*(.538+i*.128),z=-2.846+i*.021
      strut(knobs,cap,[x,1.111,z-.009],[x,1.111,z+.037],.024,.021)
      add(x,1.076,z,.065,.015,.021,seal,yaw)
      add(x,1.123,z+.038,.005,.016,.003,seal)
    }
    if(!wide)for(const i of [0,1])add(s*(.965+i*.073),1.111,-2.762+i*.011,.06,.047,.035,i?0x8c632e:0x852d29,yaw)
    add(s*.774,.336,-3.054,.793,.644,.141,0x1c1c20)
    if(!wide)add(s*.762,.611,-2.969,.794,.05,.08,panel)
    for(const d of [-1,1]){
      const x=s*.794+d*.154
      add(x,.26,-2.922,.137,.241,.081,0x515153)
      for(let j=0;j<5;j++)add(x,.218+j*.03,-2.875,.128,.009,.016,seal)
    }
    add(s*.505,2.105,-2.085,.085,.056,1.776,seal)
    if(!wide)for(let j=0;j<3;j++){
      const x=s*(.071+j*.132)
      add(x,2.043,-2.177,.125,.029,.265,panel)
      strut(knobs,cap,[x,2.029,-2.101],[x,2.021,-2.101],.028,.022)
      for(let k=0;k<3;k++)add(x+(k-1)*.035,2.021,-2.226,.028,.024,.047,seal)
    }
  }
  weld(knobs)
  // Breaker rows and toggles sit flush with the roof console.
  for(let j=0;j<5;j++)for(let i=-7;i<=7;i++){
    const x=i*.053,z=-1.247-j*.121
    add(x,2.057,z,.041,.027,.074,seal)
    add(x,2.033,z,.018,.025,.032,j===4&&Math.abs(i)===6?0xb63d28:0xb3b2a9)
  }
  hardwareBatch(room,finish,hardware)
  const live=group(room)
  live.userData.finish=finish
  live.userData.airbus={value:+wide}
  const mount=(create,y,z,scale,pitch=0)=>{
    const holder=group(live,0,y,z)
    holder.scale.setScalar(scale)
    holder.rotation.x=pitch
    return create(holder,()=>{})
  }
  const modes=mount(modePanel,1.103,-2.817,.00197)
  const throttles=mount(pedestal,.684,-2.617,.00182,-Math.PI/2)
  const power=wide?mount(overhead,1.881,-2.84,.00099,1.302):mount(overhead,2.001,-2.789,.00091,1.04)
  const cabin=wide?mount(cabinPanel,1.855,-2.965,.00129,1.385):mount(cabinPanel,2.014,-2.506,.00118,1.28)
  const controls=[-1,1].map(s=>{
    const holder=group(live,s*(wide?1.232:.846),wide?.891:.879,wide?-2.607:-2.554)
    holder.scale.setScalar(wide?.00142:.00145)
    return wide?sidestick(holder,()=>{},s):column(holder,()=>{},-s)
  })
  coatHardware(live,finish)
  const recolor=hardwarePalette(live)
  return a=>{
    recolor(a)
    request(a)
    efis?.(a)
    const lit=a.system.bus?1:.32
    modes(a,lit)
    throttles(a,lit)
    power(a,lit*a.system.instruments.overhead)
    cabin(a,lit)
    for(const control of controls)control(a)
  }
}
