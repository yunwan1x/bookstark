import * as T from 'three'
import fittingsUrl from '../../assets/cabin-fittings.webp'
import loungeUrl from '../../assets/terminal-lounge.webp'
import trimUrl from '../../assets/cabin-trim.webp'
import {emergencyOn,seatBelts,servicePower} from '../sim/cabin.js'
import {cabinRows,doorZ,floorHeight,exits} from '../sim/walk.js'
import {canvas} from './terrain.js'
import {group,mesh,boxes} from './primitives.js'
import {pools} from './apron.js'
import {surfaceBatch} from './structures.js'

export async function cabinTextures(){
  const loader=new T.TextureLoader()
  return Promise.all([fittingsUrl,trimUrl,loungeUrl].map(async url=>{
    const t=await loader.loadAsync(url)
    t.colorSpace=T.SRGBColorSpace
    t.anisotropy=8
    return t
  }))
}
export const rect=(x,y,w=.482,h=.482)=>[x,y,x+w,y,x+w,y+h,x,y+h]
export const cloth=rect(.009,.509),screen=rect(.509,.509),aisle=rect(.009,.009)
export const galley=rect(.509,.009),bin=rect(.009,.509),air=rect(.509,.509),glass=rect(.009,.009),wood=rect(.509,.009)

export function placard(root,text,x,y,z,w,h,angle=0,bg='#132535',fg='#f6f9f8'){
  const c=canvas(768,Math.max(56,Math.round(768*h/w))),ctx=c.getContext('2d')
  ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillStyle=fg;ctx.font='bold '+Math.floor(c.height*.62)+'px sans-serif'
  ctx.fillText(text,384,c.height*.52,705)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const plate=mesh(root,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}),x,y,z)
  plate.rotation.y=angle
  return plate
}

export function textile(texture,glow=.21){
  return new T.MeshStandardMaterial({map:texture,side:T.DoubleSide,vertexColors:true,roughness:.73,
    emissiveMap:texture,emissive:0xfff5e4,emissiveIntensity:glow})
}

// Round the cushion in physical units before instancing. A narrow flat belt
// remains between the radius and the centre of each upholstered face.
function cabinLight(material,daylight){
  // Approximate the falloff from the windows on cloth and carpet in cabin
  // space. Use the position after instancing so each seat responds separately.
  material.onBeforeCompile=shader=>{
    shader.uniforms.daylight={value:daylight}
    shader.vertexShader='varying vec3 interiorP;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #ifdef USE_INSTANCING
        interiorP=(instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        interiorP=transformed;
      #endif
      #include <project_vertex>`)
    shader.fragmentShader='varying vec3 interiorP; uniform float daylight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float height=interiorP.y;
      float edge=abs(interiorP.x);
      float spill=.5+.5*cos(9.434*(interiorP.z+26.617-.24*height));
      float windowLight=smoothstep(.46,2.89,edge)*(.71+.51*spill);
      float top=1.-smoothstep(1.24,1.88,height);
      float bounce=mix(.44,1.05,smoothstep(0.,1.19,height));
      float sections=.066*cos(interiorP.z*.95)+.024*sin(interiorP.z*3.);
      outgoingLight*=mix(.91+sections,bounce+sections,top);
      outgoingLight+=diffuseColor.rgb*top*vec3(.89,.951,1.)*(.42+1.3*daylight*windowLight);
      #include <opaque_fragment>`)
  }
  return material
}

export function cushions(root,items,texture,daylight){
  const geo=new T.BoxGeometry(1,1,1,3,3,3),p=geo.attributes.position,n=geo.attributes.normal,uv=geo.attributes.uv
  const r=.125
  const uvEdge=t=>t<.01||t>.99?t:t<.5?r:1-r
  const point=new T.Vector3(),core=new T.Vector3()
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i)
    for(const axis of ['x','y','z'])if(Math.abs(point[axis])<.49)point[axis]=Math.sign(point[axis])*(.5-r)
    core.copy(point).clampScalar(r-.5,.5-r)
    point.sub(core).normalize()
    n.setXYZ(i,point.x,point.y,point.z)
    point.multiplyScalar(r).add(core)
    p.setXYZ(i,point.x,point.y,point.z)
    uv.setXY(i,.009+uvEdge(uv.getX(i))*.482,.509+uvEdge(uv.getY(i))*.482)
  }
  const fabric=new T.MeshStandardMaterial({map:texture,roughness:.85,emissiveMap:texture,
    emissive:0x8291a3,emissiveIntensity:.49})
  if(daylight!==undefined)cabinLight(fabric,daylight)
  const batch=new T.InstancedMesh(geo,fabric,items.length)
  const obj=new T.Object3D()
  items.forEach(([x,y,z,w,h,d,pitch,col],i)=>{
    obj.position.set(x,y,z)
    obj.rotation.x=pitch
    obj.scale.set(w,h,d)
    obj.updateMatrix()
    batch.setMatrixAt(i,obj.matrix)
    batch.setColorAt(i,new T.Color(col))
  })
  batch.receiveShadow=true
  root.add(batch)
}

// Work in cabin coordinates, including the per-seat instance transform.
// Long overhead light strips and shared trim span multiple service zones.
function zoned(material,levels,daylight,lamp){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-cabin-'+lamp
  material.onBeforeCompile=shader=>{
    before.call(material,shader)
    shader.uniforms.zoneLevels={value:levels}
    shader.uniforms.windowDay={value:daylight}
    shader.vertexShader='varying vec3 roomPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #ifdef USE_INSTANCING
        roomPoint=(instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        roomPoint=transformed;
      #endif
      #include <project_vertex>`)
    shader.fragmentShader='varying vec3 roomPoint; uniform vec3 zoneLevels; uniform float windowDay;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
      float level=mix(zoneLevels.x,zoneLevels.y,smoothstep(-10.9,-9.1,roomPoint.z));
      level=mix(level,zoneLevels.z,smoothstep(3.,5.,roomPoint.z));
      ${lamp?`outgoingLight*=mix(vec3(.028,.033,.05),vec3(1.),level);`:`
      float daylightFloor=windowDay*(.06+.28*smoothstep(.95,2.9,abs(roomPoint.x)));
      vec3 spillColor=vec3(.024,.033,.058)+daylightFloor*vec3(.83,.96,1.);
      outgoingLight*=mix(spillColor,vec3(1.),level);`}
      #include <opaque_fragment>`)
  }
}

function cabinLighting(inside,stripMaterial,daylight,exitSigns){
  const levels=new T.Vector3(1,1,1),seen=new Set()
  inside.traverse(({material:m})=>{
    if(!m||seen.has(m)||(!m.isMeshStandardMaterial&&!m.isMeshLambertMaterial&&m!==stripMaterial))return
    seen.add(m)
    zoned(m,levels,daylight,m===stripMaterial)
  })
  const signs=group(inside),rims=[],paths=[]
  const alerts=exits.map(z=>{
    const lamps=[]
    for(const s of [-1,1]){
      const x=s*1.24
      rims.push([x,2.066,z,.59,.114,.078,0x282a2a])
      for(const facing of [1,-1]){
        const angle=facing===1?0:Math.PI
        const sign=placard(signs,'FASTEN BELT',x,2.066,z+facing*.041,.49,.09,angle,'#151917','#ffc570')
        sign.material.toneMapped=false
      }
      lamps.push([x+.262,2.067,z,.052,.048,.086,0x82eaff])
      for(const side of [-1,1])paths.push([s*2.193,.024,z+side*.5,1.31,.012,.032,0xffe6aa])
    }
    return boxes(inside,new T.MeshBasicMaterial({toneMapped:false}),lamps)
  })
  boxes(inside,new T.MeshLambertMaterial(),rims)
  for(const s of [-1,1])for(const x of [.922,1.561]){
    for(let i=0;i<62;i++)paths.push([s*x,.024,-26.98+i*.801,.023,.01,.59,0xffdb94])
  }
  const path=boxes(inside,new T.MeshBasicMaterial({toneMapped:false}),paths)
  const entry=boxes(inside,new T.MeshLambertMaterial(),[
    [-2.976,1.046,doorZ,.114,2.092,1.26,0xdbd7ce],[-2.895,1.054,doorZ,.07,.055,.39,0x716f6b]])
  const brightness=[0,.185,.49,1]
  return (a,walking)=>{
    const c=a.system.cabin,power=servicePower(a)
    const emergency=emergencyOn(a)
    for(let i=0;i<3;i++){
      levels.setComponent(i,Math.max(emergency?.085:0,power?brightness[c.levels[i]]:0))
      alerts[i].visible=power&&c.calls[i]
    }
    signs.visible=seatBelts(a)
    entry.visible=!walking
    path.visible=emergency
    for(const sign of exitSigns)sign.material.color.setScalar(power||emergency?1:.14)
  }
}

export function passengerCabin(root,maps,daylight){
  const [fabric,trim]=maps
  const inside=group(root,0,floorHeight,0),exitSigns=[]
  const exitSign=(...args)=>exitSigns.push(placard(inside,'EXIT',...args))
  const seats=[],hardware=[],lamps=[],shades=[],arches=surfaceBatch(),upholstery=surfaceBatch(),headliner=surfaceBatch(),windows=surfaceBatch()
  const pearl=0xebe6df,sidewall=0xcac5bd,ash=0x827e78,steel=0x54585d
  const add=(...args)=>hardware.push(args)
  const sheet=(batch,uv,x,y,z,w,h,reverse=false)=>{
    const half=(reverse?-1:1)*w*.5
    batch.quad([x-half,y,z],[x+half,y,z],[x+half,y+h,z],[x-half,y+h,z],0xffffff,uv)
  }
  // The near wall has a physical opening for the boarding stairs.
  for(const sign of [-1,1]){
    const x=sign*2.975
    for(let i=0;i<75;i++){
      const z=-26.95+i*.666
      windows.quad([x,.72,z],[x,.72,z+.666],[x,1.582,z+.666],[x,1.582,z],0xffffff,glass)
    }
    add(x+sign*.056,.345,-1.98,.124,.763,49.96,sidewall)
    add(x,.114,-1.98,.146,.175,49.96,0x878887)
    // Sloping shoulder under the crown, with an open floor-to-frame
    // passage at L1. Keep it inside the narrower aft fuselage stations.
    const side=[[2.976,1.57],[2.923,1.747],[2.782,1.962],[2.64,2.177],[2.409,2.358],[2.197,2.463]]
    for(let i=1;i<side.length;i++){
      const [a,h]=side[i-1],[b,t]=side[i]
      for(const [from,to] of sign===1?[[-29.3,22.94]]:[[-29.3,-28.31],[-27.09,22.94]]){
        arches.quad([sign*a,h,from],[sign*a,h,to],[sign*b,t,to],[sign*b,t,from],
          [0,0xd4cdc4,0xcac4bb,0xccc8bd,0xe4dcd0,0xefe8df][i])
      }
    }
    add(x,.79,22.9,.069,1.58,.87,pearl)
    add(x,.79,-28.89,.069,1.58,1.17,pearl)
    if(sign>0)add(x,.79,doorZ,.075,1.58,1.66,pearl)
    else{
      add(x,.79,-27.016,.075,1.58,.157,pearl)
      add(sign*2.575,2.292,doorZ,.294,.371,1.28,pearl)
      add(sign*2.855,2.126,doorZ,.482,.067,1.28,pearl)
      add(sign*2.39,2.44,doorZ,.586,.064,1.28,pearl)
      for(const s of [-1,1])add(-2.555,2.28,doorZ+s*.62,.524,.394,.057,pearl)
      for(const s of [-1,1])add(-2.82,1.835,doorZ+s*.623,.384,.548,.047,pearl)
    }
    // Both sides of each twin aisle have lockers with individual curved doors.
    for(const side of [1,-1]){
      const outer=side===1
      const u=sign*(outer?1.721:.80),dir=sign*side
      for(const [start,stop] of [[-26.06,-14.65],[-13.24,.095],[1.55,12.847],[14.25,21.98]]){
        const n=Math.round((stop-start)/1.41),size=(stop-start)/n
        const f=t=>[u+dir*(.27*t*t-.034*Math.sin(t*Math.PI)),1.847+t*.573]
        for(let i=0;i<n;i++){
          const left=start+size*i,right=left+size-.009
          for(let k=0;k<5;k++){
            const [l,y]=f(k/5),[r,h]=f((k+1)/5)
            headliner.quad([l,y,left],[l,y,right],[r,h,right],[r,h,left],0xffffff,rect(.012,.51+.095*k,.477,.095))
          }
          const o=u+dir*.539
          headliner.quad([o-.217,1.846,left+.47],[o+.217,1.846,left+.47],
            [o+.217,1.846,left+.91],[o-.217,1.846,left+.91],0xffffff,air)
        }
        const mid=(start+stop)/2,length=stop-start
        add(u+dir*.405,2.132,mid,.302,.579,length,0xaaa297)
        for(const z of [start,stop]){
          for(let k=0;k<5;k++){
            const [l,y]=f(k/5),[r,h]=f((k+1)/5)
            const end=sign*(outer?2.39:.001)
            arches.quad([l,y,z],[r,h,z],[end,h,z],[end,y,z],0xb2aaa0)
          }
        }
        add(u+dir*(outer?.583:.403),1.902,mid,outer?1.15:.805,.093,length,sidewall)
        add(u,1.829,mid,.044,.057,length,ash)
        lamps.push([u+dir*.102,1.842,mid,.054,.026,length,0xffe4bb])
      }
    }
    lamps.push([sign*1.247,2.393,-2.75,.205,.034,52.46,0xfff3df])
    add(sign*1.254,2.421,-2.75,.285,.036,52.46,0x82817b)
    for(const c of [.922,1.561])add(sign*c,.011,-1.96,.018,.011,50.43,0xbab29b)
  }
  add(0,2.526,-3.05,4.46,.149,53.2,pearl)
  for(let i=0;i<36;i++)add(0,2.448,-29.08+i*1.452,4.47,.015,.018,0xb9b8b6)
  for(let j=0;j<27;j++)for(let i=0;i<3;i++){
    const x=-3.04+2.03*i,z=-29.56+j*1.963
    upholstery.quad([x,0,z],[x+2.031,0,z],[x+2.031,0,z+1.966],[x,0,z+1.966],0x777786,aisle)
  }

  mesh(inside,arches.geometry(),new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,emissive:0x302921}))
  for(const [i,z] of cabinRows.entries()){
    shades.push([0,z-.04,2.92,1.51])
    for(const sign of [-1,1])shades.push([sign*2.325,z-.04,2.3,1.55])
    const tone=i%6===2?0xcedce7:i%5?0xd9d4ce:0xabb8d1
    // 3–4–3 seating with an uninterrupted aisle either side of the centre block.
    for(const sign of [-1,1])for(const k of [.235,.694,1.796,2.256,2.716]){
      const x=k*sign
      const variation=Math.sin(x*41.7+z*43.71),top=1.259+.023*variation
      seats.push([x,.476,z-.132,.437,.129,.493,0,tone],[x,.899,z+.102,.445,.841,.137,.129,tone],
        [x,top,z+.114,.428,.238,.184,.126,0xffffff],
        [x,top-.009,z+.036,.319,.183,.079,.16,i%5===2?0xc3d7f6:0xe2ebee])
      for(const side of [-1,1]){
        // Two halves of the lap belt with distinct latch and tongue.
        const yaw=side*(.78+.32*variation),dx=side*.094
        const length=.22+.026*side*variation
        add(x+dx,.546,z-.123,.049,.008,length,0x384153,yaw)
        add(x+dx-Math.sin(yaw)*length*.48,.553,z-.123-Math.cos(yaw)*length*.48,
          .054,.014,side>0?.071:.042,side>0?0x9f9fa4:0xbdbdc4,yaw)
      }
      const back=(u,v)=>[x+u,.564+v,z+.144+v*.127]
      upholstery.quad(back(-.204,0),back(.204,0),back(.204,.658),back(-.204,.658),0xece8df,screen)
      add(x,.241,z+.015,.107,.4,.144,steel)
      add(x,.091,z-.091,.115,.073,.45,steel)
      add(x,.371,z-.121,.459,.077,.39,0x484f5c)
      for(const edge of k===1.796?[1,-1]:[1]){
        const sx=x+.223*sign*edge
        add(sx,.523,z+.026,.037,.328,.112,0x4f555e)
        add(sx,.645,z-.079,.042,.046,.341,0x6f7678)
        seats.push([sx,.683,z-.103,.06,.057,.416,0,0xbac0c9])
        add(sx,.655,z-.261,.052,.019,.065,0x92959b)
      }
      // Fabric literature pocket under the tray.
      add(x,.576,z+.187,.375,.119,.036,0x27334a)
      add(x,.636,z+.193,.381,.013,.042,0x4a5059)
      if((i+Math.round(k*100))%3===0)add(x,.652,z+.165,.189,.072,.014,0xf8efd9)
    }
  }
  pools(inside,shades)
  for(const z of exits){
    const lastRow=cabinRows.filter(row=>row<z).length+23
    for(const sign of [-1,1]){
      // Transverse partitions stay inside each seat group, leaving both aisles clear.
      const p=z-.931
      add(sign*2.225,.901,p,1.32,1.802,.077,0xb1a797)
      add(sign*2.225,1.773,p,1.323,.046,.094,steel)
      sheet(headliner,wood,sign*2.228,.056,p+.044,1.293,1.672)
      sheet(headliner,wood,sign*2.228,.056,p-.044,1.293,1.672,true)
      add(sign*1.24,2.222,z,.594,.198,.074,0xbeb8af)
      for(const facing of [1,-1]){
        exitSign(sign*1.24,2.221,z+facing*.042,.515,.169,facing===1?0:Math.PI,'#fff1d9','#ac2118')
        placard(inside,String(lastRow),sign*1.651,1.49,p+facing*.057,.145,.095,facing===1?0:Math.PI)
      }
    }
    for(const s of [-1,1]){
      add(s*2.839,1.003,z,.127,2.006,1.014,0xded6c8)
      add(s*2.782,1.038,z,.101,.046,.4,steel)
      exitSign(s*2.761,1.706,z,.442,.142,-s*Math.PI/2,'#e7e5da','#9c2921')
    }
  }
  // Cross-aisle, forward entry bulkhead, crew access and aft galley.
  for(const [z,flip] of [[-29.27,false],[22.88,true]]){
    add(0,.794,z,5.973,1.588,.171,pearl)
    add(0,1.766,z,5.7,.402,.171,pearl)
    add(0,2.055,z,5.36,.247,.171,pearl)
    add(0,2.23,z,5.09,.211,.171,pearl)
    add(0,2.397,z,4.73,.182,.171,pearl)
    const offset=flip?-1:1
    for(const sign of [-1,1]){
      sheet(upholstery,galley,sign*1.72,0,z+offset*.132,2.21,2.106,flip)
      add(sign*1.72,.993,z+offset*.2,2.24,.046,.18,0x98948c)
      lamps.push([sign*1.72,1.379,z+offset*.172,2.11,.031,.035,0xffecb9])
    }
    add(0,1.035,z+offset*.116,1.04,2.07,.064,ash)
    add(0,1.035,z+offset*.146,.986,2.02,.06,0x655a53)
    add(.356,.919,z+offset*.23,.215,.034,.09,0xb9b8ad)
    placard(inside,flip?'GALLEY':'FLIGHT DECK',0,1.618,z+offset*.201,.641,.124,flip?Math.PI:0)
    exitSign(0,2.219,z+offset*.153,.54,.155,flip?Math.PI:0,'#fff4df','#ae2217')
  }
  cushions(inside,seats,fabric,daylight)
  boxes(inside,new T.MeshLambertMaterial({emissive:0x1c1916}),hardware)
  const strips=boxes(inside,new T.MeshBasicMaterial({toneMapped:false}),lamps)
  mesh(inside,upholstery.geometry(),cabinLight(textile(fabric,.22),daylight))
  mesh(inside,headliner.geometry(),textile(trim,.29))
  // Cut only the blue window apertures. Actual wings, clouds and buildings
  // behind the lining are still rendered by the world camera.
  const windowMaterial=textile(trim,.28)
  windowMaterial.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 p=(vMapUv-vec2(.25,.243))/vec2(.098,.151);
      vec2 frame=max(abs(p)-vec2(.59,.73),vec2(0.));
      if(length(frame*vec2(.99,1.51))<.396)discard;`)
  }
  mesh(inside,windows.geometry(),windowMaterial)
  const strip=new T.HemisphereLight(0xfff5de,0xe2c9bb,.99)
  inside.userData.fill=strip
  inside.add(strip)
  inside.userData.sync=cabinLighting(inside,strips.material,daylight,exitSigns)
  return inside
}
