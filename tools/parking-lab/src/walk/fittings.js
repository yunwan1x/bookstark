import * as T from 'three'
import {shopDetails,streetLot} from '../scenes/city/building-plan.js'
import {kit} from '../scenes/city/people.js'
import {offset} from '../scenes/city/geom.js'
import {pose} from '../scenes/city/route.js'

const halfPi=Math.PI/2

// Mount only what is visible at walking distance. All copies of each
// fitting share one geometry and draw call. The artwork, lettering and
// lighting baked into the wall remain visible through the open frames.
function windowDoor({box,cyl}){
  const dark=0x443c37
  for(const d of [-1,1]){
    box(d,1.371,.057,.046,2.32,.059,dark)
    box(d*.988,1.373,.086,.012,2.32,.009,0xa2937c)
    const x=d*.1
    for(const y of [1.038,1.495]){
      cyl(x,y,.074,.029,.029,.069,0x71675b,0,halfPi)
      cyl(x,y,.134,.014,.014,.084,0xb9b3a8,0,halfPi)
    }
    cyl(x,1.266,.169,.019,.019,.547,0xb6b2a7)
    box(x-.006,1.266,.187,.007,.541,.003,0xf3f0e2)
  }
  box(0,2.533,.056,2.044,.055,.059,dark)
  box(0,.215,.12,2,.021,.176,0x71716d)
}
function cabinet({box,cyl}){
  const paint=0xba3626
  for(const d of [-1,1]){
    box(d*.402,0,.027,.062,1.243,.054,paint)
    box(d*.437,0,.024,.014,1.275,.046,0xbabbb6)
    box(0,d*.599,.027,.817,.064,.054,paint)
    box(0,d*.633,.024,.878,.014,.046,0xbabbb6)
    box(-.398,d*.374,.056,.035,.1,.011,0xc1a999)
    cyl(.399,d*.521,.057,.011,.011,.006,0x4f4240,0,halfPi)
  }
  box(.343,-.059,.039,.044,.166,.031,0x333333)
  box(.344,-.048,.062,.019,.103,.021,0xc4c4ba)
  // Clip and inspection seal.
  cyl(.341,.108,.038,.029,.029,.015,0x9d884f,0,halfPi)
  box(.337,.058,.042,.024,.065,.005,0xf0ca68)
}
function fireDoor({box,cyl}){
  const metal=0xa2a7a7,dark=0x38474b
  for(const d of [-1,1]){
    box(d*.64,1.115,.025,.067,2.23,.05,dark)
    box(d*.602,1.095,.035,.021,2.19,.026,metal)
    for(const y of [1.761,.38])cyl(d*.593,y,.045,.018,.018,.154,metal)
    box(d*.101,.824,.022,.039,.443,.018,metal)
    cyl(d*.103,.968,.047,.023,.023,.052,0x7c8186,0,halfPi)
    box(d*.181,.968,.074,.193,.032,.028,0xc2c8c6)
    box(d*.181,.949,.074,.186,.006,.026,0x535b5c)
    box(d*.314,1.944,.041,.407,.086,.081,dark)
    box(d*.314,1.949,.083,.374,.04,.009,0x8d9694)
    box(d*.312,.112,.011,.495,.215,.022,0x939e9d)
  }
  box(0,2.221,.025,1.356,.067,.05,dark)
  box(0,.013,.02,1.21,.023,.048,metal)
}
function grille({box}){
  for(let i=0;i<8;i++)box(0,.201-i*.053,.023,.971,.019,.048,0x9aa5a8,0,-.35)
  for(const x of [-.49,0,.49])box(x,0,.04,.019,.438,.022,0x757e82)
}

export function fittings(scene,layout,sim){
  const batches=new Map(),parts=[]
  function place(kind,x,y,z,yaw,width=1,height=1){
    if(!batches.has(kind))batches.set(kind,[])
    const m=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z)
    batches.get(kind).push(m.scale(new T.Vector3(width,height,1)))
  }
  if(layout.city){
    const {origin,city}=sim
    for(let s=Math.floor(city.s)-109;s<city.s+110;s++)for(const side of [-1,1]){
      if(s< -4||s>6462)continue
      const site=streetLot(s,side)
      if(!site||!['pavilion','brick','mansion','loggia'].includes(site.plan.form))continue
      const p=pose(s,side*site.front)
      for(const d of [-1,1]){
        const {n,pickup,shutter,u,width}=shopDetails(site,d)
        if(n===4||pickup||shutter||width<=6.15)continue
        const centre=u+width*[.01,.002,.04,.016,0,.008,.01,.017][n]
        const [x,y,z]=offset(p,0,0,-side*centre)
        place(windowDoor,x-origin.x,y-origin.y,z-origin.z,-p.yaw-side*halfPi,width*(n===2?.107:.125))
      }
    }
  }else if(!layout.outdoor){
    for(const side of [-1,1]){
      for(const d of [-1,1]){
        place(cabinet,side*23,1.404,d*6.21,-side*halfPi)
        place(fireDoor,side*23,0,d*4.61,-side*halfPi)
        place(grille,side*23,2.886,d*4.6,-side*halfPi,1.2,1.2)
      }
      if(layout.aisle&&side>0)continue
      for(let u=-20;u<=20;u+=5){
        const clear=x=>(layout.walls||[]).every(p=>side*p.z<0||Math.abs(p.x+side*x)>.61+p.w/2)
        const yaw=side>0?Math.PI:0
        if(u%10===0&&clear(u+1.39))place(cabinet,-side*(u+1.39),1.368,side*9.1,yaw)
        if(clear(u-1.38))place(grille,-side*(u-1.38),2.624,side*9.1,yaw)
      }
    }
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.26,roughness:.44})
  for(const [build,matrices] of batches){
    const k=kit()
    build(k)
    const mesh=new T.InstancedMesh(k.geometry(),material,matrices.length)
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m))
    mesh.receiveShadow=true
    parts.push(mesh)
    scene.add(mesh)
  }
  return ()=>{
    for(const mesh of parts){
      mesh.removeFromParent()
      mesh.dispose();mesh.geometry.dispose()
    }
    material.dispose()
  }
}
