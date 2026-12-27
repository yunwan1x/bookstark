import {cell,label,offset} from '../city/geom.js'
import {contact} from './pavement.js'
import {signSetback,signStation} from './street-events.js'

// The space beside the last speed roundel in the existing sign atlas.
export function streetEventSigns(c){
  c.save();c.translate(1792,2560)
  const path=(colour,...points)=>{
    c.beginPath()
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.fillStyle=colour;c.fill()
  }
  const ink='#202429',paper='#f9f7ee',ochre='#f6b31f'
  const head=(x,y)=>{c.fillStyle=ink;c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.fill()}
  c.fillStyle=paper;c.fillRect(0,0,128,128)
  c.fillStyle='#08579b';c.fillRect(4,4,120,120)
  path(paper,64,9,119,111,9,111)
  for(let i=0;i<5;i++)path(ink,30+i*15,97,37+i*15,97,33+i*16,104,24+i*16,104)
  head(60,43)
  path(ink,57,52,65,51,80,59,82,73,77,73,74,62,68,60,66,73,82,91,75,95,60,79,50,94,43,91,55,71,57,61,43,73,40,68)
  c.translate(128,0)
  path(ink,64,3,126,118,2,118)
  path(ochre,64,19,114,111,14,111)
  head(73,51)
  path(ink,68,57,57,60,50,74,43,103,50,103,59,81,65,88,64,103,70,103,72,84,64,75,68,64,76,77,81,74)
  path(ink,43,63,90,96,92,92,46,60)
  path(ink,79,103,91,92,97,94,104,103)
  c.translate(-128,128);c.fillStyle=ink;c.fillRect(0,0,256,128)
  c.fillStyle=ochre;c.fillRect(5,5,246,118)
  label(c,'道路养护',128,42,50,ink,227,800)
  label(c,'减速慢行',128,93,38,ink,206,700)
  c.restore()
}
const zinc=0x838e8e,rubber=0x292c2c,white=0xfaf8e6,red=0xe7531c
function at(p,x,h,d){
  const [a,y,z]=offset(p,x,h,d)
  return {x:a,y,z,yaw:p.yaw}
}
const box=(b,p,x,h,d,w,t,l,c,m='metal')=>b.cuboid(at(p,x,h,d),w,t,l,c,m)
function warning(b,p,roadwork){
  if(!roadwork){
    box(b,p,0,1.58,0,.082,2.98,.082,zinc)
    box(b,p,0,.27,0,.155,.31,.155,0x73746b,'stone')
    box(b,p,0,2.49,-.104,.83,.83,.058,zinc)
    b.plane('signs',at(p,0,2.49,-.141),.805,.805,white,0,cell(334,16,24,.001))
    for(const y of [2.29,2.72])box(b,p,0,y,-.052,.68,.048,.056,0x565d5d)
  }else{
    // Offset both panels towards the footway on the lamp brackets.
    const lateral=.42
    for(const y of [2.63,3.52])box(b,p,lateral/2,y,-.11,lateral+.18,.068,.24,zinc)
    box(b,p,lateral,2.63,-.215,1.32,.68,.065,zinc)
    b.plane('signs',at(p,lateral,2.63,-.253),1.3,.655,white,0,cell(175,8,24,.0013))
    b.plane('signs',at(p,lateral,3.52,-.259),1.04,1.04,white,0,cell(335,16,24,.001))
  }
}
function cone(b,p){
  contact(b,p,.38,.38,.032,.77)
  box(b,p,0,.042,0,p.w,.068,p.l,rubber,'rubber')
  const ring=(y,r)=>Array.from({length:9},(_,i)=>offset(p,r*Math.sin(i*Math.PI/4),y,r*Math.cos(i*Math.PI/4)))
  let low=ring(.071,.161)
  for(const [y,r,reflect] of [[.278,.127],[.391,.106,1],[.49,.084],[.586,.066,1],[.716,.044],[.74,.043],[.74,.026]]){
    const high=ring(y,r)
    for(let i=0;i<8;i++)b.quad(reflect?'foil':'plastic',low[i],low[i+1],high[i+1],high[i],reflect?white:red)
    low=high
  }
  box(b,p,0,.706,0,.052,.007,.052,rubber,'rubber')
}
function guide(b,p){
  contact(b,p,.86,.89,.027,.69)
  for(const x of [-.364,.364]){
    box(b,p,x,.085,0,.213,.142,.886,rubber,'rubber')
    box(b,p,x,.67,0,.066,1.2,.068,zinc)
    for(const h of [.373,.557,.741])box(b,p,x,h,0,.072,.095,.072,0xe5bc26,'foil')
  }
  box(b,p,0,1.273,0,p.w,.602,.146,0x666966)
  box(b,p,0,1.273,-.079,.987,.564,.018,0x232828,'rubber')
  for(const x of [-.389,.389]){
    box(b,p,x,1.611,0,.134,.079,.159,rubber,'rubber')
    box(b,p,x,1.704,0,.092,.106,.096,0xffaa17,'beacon')
  }
  for(const x of [-.301,.017,.335])for(const sign of [-1,1]){
    const f=(a,h)=>offset(p,x+a,1.273+sign*h,-.098)
    b.quad('beacon',f(-.128,0),f(-.022,0),f(.135,.208),f(.031,.208),0xff9e08)
  }
  box(b,p,0,.418,0,.47,.349,.246,0x555a5d,'enamel')
  box(b,p,0,.61,0,.503,.044,.275,zinc)
  box(b,p,0,.426,-.131,.319,.179,.014,0x313b3d,'rubber')
  for(let i=-2;i<=2;i++)box(b,p,0,.426+i*.031,-.148,.28,.01,.01,zinc)
}
function barricade(b,p){
  contact(b,p,.444,1.74,.031,.55)
  for(const d of [-.88,.88]){
    box(b,p,0,.069,d,p.w,.123,.21,rubber,'rubber')
    box(b,p,0,.461,d,.088,.695,.082,red,'plastic')
  }
  for(const h of [.235,.691]){
    box(b,p,0,h,0,.077,.185,p.l,red,'plastic')
    for(let k=0;k<5;k++){
      const f=(y,z)=>offset(p,-.04,h+y,k*.39-.888+z)
      b.quad('foil',f(-.086,0),f(.086,.091),f(.086,.285),f(-.086,.19),white)
    }
  }
  for(let i=-5;i<=5;i++)box(b,p,0,.466,i*.139,.044,.304,.028,0xbf5226,'plastic')
}
function trench(b,p){
  contact(b,p,.57,6.83,.023,.74)
  box(b,p,0,.028,0,p.w,.029,p.l,0x3a322a,'stone')
  for(const side of [-1,1])box(b,p,side*.249,.057,0,.051,.088,p.l,0x71675a,'stone')
  for(let i=0;i<10;i++){
    const d=i*1.128-5.12
    box(b,p,0,.12,d,.62,.057,.96,0x6e6260,'metal')
    for(const x of [-.194,.194])for(const u of [-.402,.402])
      box(b,p,x,.15,d+u,.061,.008,.046,0x393633,'rubber')
  }
}
function toolCart(b,p){
  contact(b,p,.72,1.13,.034,.83)
  for(const x of [-.262,.262])for(const d of [-.482,.482])
    box(b,p,x,.1,d,.082,.162,.16,rubber,'rubber')
  box(b,p,0,.337,0,.71,.36,1.25,0xb5441e,'enamel')
  box(b,p,0,.541,0,.72,.057,1.25,0x494f50,'rubber')
  for(const y of [.256,.385])box(b,p,-.36,y,0,.025,.026,.91,zinc)
  for(const d of [-.33,.155,.36])box(b,p,0,.635,d,.48,.125,.154,0x99927a)
  for(const x of [-.26,.26])box(b,p,x,.6,.625,.05,.45,.05,zinc)
  box(b,p,0,.82,.625,.56,.054,.056,rubber,'rubber')
}

export function eventFixtures(b,r,a,z){
  if(r.zebra&&r.zebra.s>=a&&r.zebra.s<z)for(const dir of [-1,1]){
    const p=r.pose(r.zebra.s+dir*signStation,dir*(r.zebra.half+signSetback))
    if(dir<0)p.yaw+=Math.PI
    warning(b,p,false)
  }
  const zone=r.works
  if(!zone)return
  for(const f of r.furniture){
    if(!f.lamp||f.s<a||f.s>=z)continue
    const ahead=f.side>0?zone.start-zone.taper-f.s:f.s-zone.end-zone.taper
    if(ahead>=29&&ahead<69)warning(b,{...f.p,yaw:f.p.yaw+(f.side<0?Math.PI:0)},true)
  }
  // Bake this compact crew area into one streamed block. Collision and
  // steering still use the survey even when no mesh is resident.
  if(zone.start<a||zone.start>=z)return
  for(const p of zone.cones)cone(b,p)
  guide(b,zone.board)
  for(const p of zone.barriers)barricade(b,p)
  trench(b,zone.cut)
  toolCart(b,zone.tools)
}
