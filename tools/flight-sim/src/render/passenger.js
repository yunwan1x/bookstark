import {cabinBeams,windowSources} from './cabin-beams.js'
import {cabinSunShader} from './cabin-sun.js'
import {indoorAir} from './cabin-air.js'
import {wideUpper} from './a380-cabin.js'
import * as T from 'three'
import fittingsUrl from '../../assets/cabin-fittings.webp'
import loungeUrl from '../../assets/terminal-lounge.webp'
import trimUrl from '../../assets/cabin-trim.webp'
import {emergencyOn,seatBelts,servicePower,cabinLight} from '../sim/cabin.js'
import {cabinRows,doorZ,floorHeight,exits,businessRows,premiumRows,seatColumns,stairTop,stairFoot} from '../sim/walk.js'
import {rect,screen,galley,air,glass,wood,placard,textile} from './cabin-finishes.js'
import {loadFinishes} from './interior-materials.js'
import {upholsteryBatch} from './upholstery.js'
import {floorCovering,hardwareBatch,headliner as ceiling,cabinWindows,zoneLight} from './cabin-surfaces.js'
import {business} from './business.js'
import {firstClass} from './first-class.js'
import {upperCabin} from './upper-deck.js'
import {group,mesh,boxes} from './primitives.js'
import {pools} from './apron.js'
import {surfaceBatch} from './structures.js'
import {windowRain} from './window-rain.js'

export async function cabinTextures(){
  const loader=new T.TextureLoader()
  const textures=[fittingsUrl,trimUrl,loungeUrl].map(async url=>{
    const t=await loader.loadAsync(url)
    t.colorSpace=T.SRGBColorSpace
    t.anisotropy=8
    return t
  })
  return Promise.all([...textures,loadFinishes()])
}
// Work in cabin coordinates, including the per-seat instance transform.
// Long overhead light strips and shared trim span multiple service zones.
function zoned(sky,beams,up,wide,material,levels,daylight,lamp,upper=false){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-cabin-'+lamp+'-'+upper+'-'+wide
  material.onBeforeCompile=shader=>{
    before.call(material,shader)
    shader.uniforms.zoneLevels={value:levels}
    shader.uniforms.windowDay={value:daylight}
    shader.uniforms.cabinSky=sky
    shader.uniforms.cabinUp=up
    shader.vertexShader='varying vec3 roomPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #ifdef USE_INSTANCING
        roomPoint=(instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        roomPoint=transformed;
      #endif
      #include <project_vertex>`)
    shader.fragmentShader='varying vec3 roomPoint; uniform vec3 zoneLevels; uniform float windowDay; uniform vec4 cabinSky; uniform vec3 cabinUp;\n'+
      (lamp?'':cabinSunShader(wide,upper))+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
      ${zoneLight}
      ${lamp?`outgoingLight*=mix(vec3(.028,.033,.05),vec3(1.),level);`:`
      // The exterior sun, rim and ramp lights illuminate the whole scene
      // because the shell is hidden for a passenger. Clip their direct
      // component at the actual windows, leaving the zone fill independent.
      vec3 directBeam=reflectedLight.directDiffuse+reflectedLight.directSpecular;
      outgoingLight=max(vec3(0.),outgoingLight-directBeam);
      float facing=dot(inverseTransformDirection(normal,viewMatrix),cabinUp);
      // Light from each window falls onto the outboard seat. The lower
      // footwells and the join under each bin receive much less sky.
      float edgeX=abs(roomPoint.x),hY=roomPoint.y;
      ${upper?`
      float stair=step(-11.899,roomPoint.z)*step(roomPoint.z,-7.315);
      float tread=roomPoint.y+clamp((roomPoint.z+11.88)/4.54,0.,1.)*2.65;
      float behindRail=stair*smoothstep(.553,.599,edgeX)*exp(-13.*abs(tread-.85));
      float stairGlow=stair*exp(-7.*abs(tread+.105));
      outgoingLight*=1.-.65*behindRail;
      outgoingLight+=vec3(.014,.038,.12)*stairGlow;
      float storage=smoothstep(1.7,1.96,edgeX)*(1.-smoothstep(.54,.68,hY));
      outgoingLight*=1.-.47*storage;
      `:''}
      float side=mix(cabinSky.x,cabinSky.y,smoothstep(-.92,.92,roomPoint.x));
      float day=windowDay+side;
      vec2 spill=windowSpill(roomPoint,cabinSky.z);
      float wash=smoothstep(.32,2.32,edgeX)*(.14+.7*spill.x)*day;
      float shadow=mix(.63,1.,smoothstep(.02,.92,hY));
      float floorWash=mix(1.,.76,smoothstep(.12,.4,hY)*(1.-smoothstep(.4,.65,hY)));
      float bottom=1.-smoothstep(1.46,1.91,hY);
      float warm=cabinSky.w*smoothstep(-.11,.25,side);
      vec3 daylightTint=mix(vec3(.83,.939,1.09),vec3(1.31,.895,.54),warm);
      vec3 skylight=daylightTint*(wash*.8+.12*day);
      outgoingLight+=diffuseColor.rgb*(.17+.15*day+.09*level)*bottom;
      outgoingLight*=mix(vec3(1.),shadow*floorWash*(vec3(.74)+skylight),bottom);
      float foot=1.-smoothstep(.04,.12,hY);
      outgoingLight*=1.-.27*foot;
      float lip=abs(hY-1.64)-.03*(edgeX-1.);
      outgoingLight*=1.-.25*exp(-20.*abs(lip))*smoothstep(.91,1.98,edgeX);
      float indirect=exp(-8.*abs(hY-2.19))*exp(-4.*abs(edgeX-.78));
      outgoingLight+=diffuseColor.rgb*vec3(1.08,.976,.71)*indirect*.58;
      ${upper?`
      float consoleX=abs(edgeX-1.154);
      float shade=(1.-smoothstep(.139,.181,consoleX))*(1.-smoothstep(.682,.766,hY));
      outgoingLight*=1.-.34*shade;
      `:''}
      float daylightFloor=day*(.06+.28*smoothstep(.95,2.9,abs(roomPoint.x)));
      vec3 spillColor=vec3(.024,.033,.058)+daylightFloor*mix(vec3(.83,.96,1.),vec3(1.14,.85,.62),warm);
      outgoingLight*=mix(spillColor,vec3(1.),level);
      // The lining reflects light from both sides across the aisle. The
      // local component falls away from the windows and behind solid panels.
      // Neither depends on the electrical supply or the zone dimmer.
      float crossSky=windowDay+.5*(cabinSky.x+cabinSky.y);
      float diffuseSky=.102*crossSky+day*spill.y*(.055+.155*spill.x);
      vec3 lining=mix(vec3(.935,.971,1.),daylightTint,.56);
      outgoingLight+=diffuseColor.rgb*lining*diffuseSky*shadow*(.85+.15*facing);
      // The overhead strip is inside the cabin. Its diffuse contribution
      // follows the deck normal, never the translated position of a
      // HemisphereLight mounted thousands of metres from the scene origin.
      vec3 ceiling=mix(vec3(.111,.093,.079),vec3(.315,.279,.206),.5+.5*facing);
      outgoingLight+=diffuseColor.rgb*ceiling*(.097*day+level)*shadow;
      outgoingLight+=directBeam*.88;`}
      #include <opaque_fragment>`)
    if(!lamp)windowSources(shader,beams)
  }
}

function cabinLighting(inside,stripMaterial,daylight,exitSigns,levels,rear,shade){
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
  boxes(inside,new T.MeshLambertMaterial(),rims).name='Seat belt sign housings'
  for(const s of [-1,1])for(const x of [.922,1.561]){
    for(let i=0;i<62&&-26.98+i*.801<rear-.32;i++)paths.push([s*x,.024,-26.98+i*.801,.023,.01,.59,0xffdb94])
  }
  const path=boxes(inside,new T.MeshBasicMaterial({toneMapped:false}),paths)
  const entry=boxes(inside,new T.MeshLambertMaterial(),[
    [-2.976,1.046,doorZ,.114,2.092,1.26,0xdbd7ce],[-2.895,1.054,doorZ,.07,.055,.39,0x716f6b]])
  entry.name='L1 inside panel'
  const seen=new Set()
  inside.traverse(({material:m})=>{
    if(!m||seen.has(m)||(!m.isMeshStandardMaterial&&!m.isMeshLambertMaterial&&m!==stripMaterial))return
    seen.add(m)
    shade(m,levels,daylight,m===stripMaterial)
  })
  return (a,walking)=>{
    const c=a.system.cabin,power=servicePower(a)
    const emergency=emergencyOn(a)
    for(let i=0;i<3;i++){
      levels.setComponent(i,Math.max(emergency?.085:0,cabinLight(a,i)))
      alerts[i].visible=power&&c.calls[i]
    }
    signs.visible=seatBelts(a)
    entry.visible=!walking
    path.visible=emergency
    for(const sign of exitSigns)sign.material.color.setScalar(power||emergency?1:.14)
  }
}

export function passengerCabin(root,maps,daylight,model='b748'){
  daylight=T.MathUtils.clamp(daylight,0,1)
  const wide=model==='a380'
  const rear=wide?20.474:24.47,cut=24.47-rear
  const [fabric,trim,,finish]=maps
  const inside=group(root,0,floorHeight,0),exitSigns=[]
  inside.userData.cabinDay=daylight
  const rain=inside.userData.windowRain=windowRain()
  const sky=inside.userData.cabinSky={value:new T.Vector4(0,0,0,0)}
  const ray=inside.userData.cabinRay={value:new T.Vector4(0,1,0,0)}
  const up=inside.userData.cabinUp={value:new T.Vector3(0,1,0)}
  const beams=inside.userData.cabinBeams=cabinBeams(root,inside)
  const shade=zoned.bind(null,sky,beams,up,wide)
  inside.userData.daylight=light=>{
    beams.update(light)
    up.value.set(0,1,0).applyQuaternion(inside.quaternion)
    if(light){
      sky.value.set(light.left-daylight,light.right-daylight,light.shift,+light.warm)
      const {x,y,z}=light.direction
      ray.value.set(x,y,z,light.through)
    }else{
      sky.value.set(0,0,0,0)
      ray.value.set(0,1,0,0)
    }
  }
  const eye=new T.Vector3()
  inside.userData.rows=[]
  inside.userData.detail=camera=>{
    const z=inside.worldToLocal(eye.copy(camera.position)).z
    for(const update of inside.userData.rows)update(z)
  }
  const exitSign=(...args)=>exitSigns.push(placard(inside,'EXIT',...args))
  const {add:seat,build}=upholsteryBatch(inside,finish,{compact:true})
  const carpet=surfaceBatch(),hardware=[],lamps=[],shades=[],arches=surfaceBatch(),upholstery=surfaceBatch(),headliner=surfaceBatch(),windows=surfaceBatch()
  const pearl=0xebe6df,sidewall=0xcac5bd,ash=0x827e78,steel=0x54585d
  const add=(...args)=>hardware.push(args)
  const sheet=(batch,uv,x,y,z,w,h,reverse=false)=>{
    const half=(reverse?-1:1)*w*.5
    batch.quad([x-half,y,z],[x+half,y,z],[x+half,y+h,z],[x-half,y+h,z],0xffffff,uv)
  }
  // The near wall has a physical opening for the boarding stairs.
  for(const sign of [-1,1]){
    const x=sign*2.975
    for(let i=0;i<(wide?71:77);i++){
      const z=-26.95+i*.666
      const shell=wide&&exits.some(exit=>Math.abs(z+.333-exit)<.57)?arches:windows
      shell.quad([x,.72,z],[x,.72,z+.666],[x,1.582,z+.666],[x,1.582,z],0xffffff,glass)
    }
    add(x+sign*.056,.345,-1.27-cut/2,.124,.763,51.42-cut,sidewall)
    add(x,.114,-1.27-cut/2,.146,.175,51.42-cut,0x878887)
    // Sloping shoulder under the crown, with an open floor-to-frame
    // passage at L1. Keep it inside the narrower aft fuselage stations.
    const side=[[2.976,1.57],[2.923,1.747],[2.782,1.962],[2.64,2.177],[2.409,2.358],[2.197,2.463]]
    // Close the tapered first-class liner against the wider L1 ceiling.
    // This annular trim joins the two cross sections without covering a window.
    const fore=[[2.842,1.58],[2.654,1.825],[2.366,2.17],[1.978,2.452]]
    const join=(radius,y)=>[sign*radius,y,-29.3]
    const section=y=>{
      const k=fore.findIndex((p,i)=>i>0&&p[1]>=y)
      if(k<0)return 1.978
      const [l,b]=fore[k-1],[r,t]=fore[k]
      return T.MathUtils.lerp(l,r,(y-b)/(t-b))
    }
    for(let i=1;i<side.length;i++){
      const [a,h]=side[i-1],[b,t]=side[i]
      arches.quad(join(a,h),join(b,t),join(section(t),t),join(section(h),h),0xd3cbbb)
      for(const [from,to] of sign===1?[[-29.3,24.53-cut]]:[[-29.3,-28.31],[-27.09,24.53-cut]]){
        arches.quad([sign*a,h,from],[sign*a,h,to],[sign*b,t,to],[sign*b,t,from],
          [0,0xd4cdc4,0xcac4bb,0xccc8bd,0xe4dcd0,0xefe8df][i])
      }
    }
    add(x,.79,24.421-cut,.069,1.58,.27,pearl)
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
      for(const [start,stop] of [[-26.06,-14.65],...(outer?[[-13.24,.095]]:[[-6.0,.095]]),[1.55,12.847],[14.25,24.093-cut]]){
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
    lamps.push([sign*1.247,2.393,-2.237-cut/2,.205,.034,53.31-cut,0xfff3df])
    add(sign*1.254,2.421,-2.237-cut/2,.285,.036,53.31-cut,0x82817b)
    for(const c of [.922,1.561])add(sign*c,.011,-1.16-cut/2,.018,.011,51.064-cut,0xbab29b)
  }
  for(const [start,end] of [[-29.31,stairTop],[stairFoot,24.543-cut]])add(0,2.526,(start+end)/2,4.46,.149,end-start,pearl)
  for(const s of [-1,1])add(1.435*s,2.526,(stairTop+stairFoot)/2,1.61,.149,stairFoot-stairTop,pearl)
  for(let i=0;i<36;i++){
    const z=-29.08+i*1.452
    if(z<rear&&(z<stairTop||z>stairFoot))add(0,2.448,z,4.47,.015,.018,0xb9b8b6)
  }
  const carpetRun=wide?(rear+29.3)/28:1.963
  for(let j=0;j<28;j++)for(let i=0;i<3;i++){
    const x=-3.04+2.03*i,z=-29.30+j*carpetRun
    carpet.quad([x,0,z],[x+2.031,0,z],[x+2.031,0,z+carpetRun+.003],[x,0,z+carpetRun+.003],0xe0e8f9)
  }

  firstClass(inside,finish,add,lamps,arches,windows,upholstery,carpet,shades,wide)
  business(inside,finish,businessRows,[-2.245,0,2.245],shades,add,upholstery)
  // Enclosed service carts against the walls beside the staircase.
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const z=-12.32+i*1.44
    add(side*2.262,.939,z,1.278,1.874,1.421,pearl)
    upholstery.quad([side*1.619,.041,z-.707],[side*1.619,.041,z+.707],[side*1.619,1.838,z+.707],[side*1.619,1.838,z-.707],0xffffff,galley)
    add(side*1.609,.909,z,.046,.043,1.429,steel)
    // Alternate closed catering cabinets with the open beverage stations.
    // Keep the service light under the cabinet rather than across its doors.
    if((i%2===0)===(side<0)){
      add(side*1.606,1.422,z,.032,.834,1.403,steel)
      for(const k of [-1,1]){
        const u=z+k*.349
        add(side*1.577,1.423,u,.041,.813,.685,0xc9c8c1)
        add(side*1.552,1.285,u,.016,.106,.221,0x3d4349)
        add(side*1.543,1.301,u,.011,.051,.174,0xb5b8b6)
        add(side*1.539,1.301,u+k*.062,.007,.016,.031,0xa24535)
        for(const y of [1.136,1.687])add(side*1.552,y,u+k*.319,.019,.101,.022,0xb5b3ad)
      }
      lamps.push([side*1.584,.994,z,.028,.012,1.354,0xffead2])
    }else lamps.push([side*1.596,1.28,z,.028,.019,1.362,0xffead2])
  }
  floorCovering(inside,finish,carpet)
  for(const [i,z] of cabinRows.entries()){
    if(wide&&z>rear-.58)continue
    const premium=premiumRows.includes(z)
    shades.push([0,z-.04,2.92,1.51])
    for(const sign of [-1,1])shades.push([sign*2.325,z-.04,2.3,1.55])
    const tone=premium?0x314561:i%6===2?0x445677:i%5?0x394b69:0x334460
    // Wider paired seats at the windows in premium economy.
    for(const sign of [-1,1])for(const k of seatColumns(z)){
      const x=k*sign,wide=premium&&k>1
      const variation=Math.sin(x*41.7+z*43.71),top=1.259+.023*variation
      seat('seat',x,.476,z-.132,wide?.507:.437,.129,.493,0,tone)
      seat('back',x,.893,z+.102,wide?.516:.445,.834,.137,.129,tone)
      seat('head',x,top,z+.114,wide?.514:.428,.238,.184,.126,0x35435d)
      seat('cover',x,top,z+.114,.286,.238,.184,.126,premium?0xeacc8d:0xc0d0e3)
      for(const side of [-1,1]){
        // Two halves of the lap belt with distinct latch and tongue.
        const yaw=side*(.78+.32*variation),dx=side*.094
        const length=.22+.026*side*variation
        add(x+dx,.546,z-.123,.049,.008,length,0x384153,yaw)
        add(x+dx-Math.sin(yaw)*length*.48,.553,z-.123-Math.cos(yaw)*length*.48,
          .054,.014,side>0?.071:.042,side>0?0x9f9fa4:0xbdbdc4,yaw)
      }
      const back=(u,v)=>[x+u,.564+v,z+.144+v*.127]
      upholstery.quad(back(-.204,0),back(.204,0),back(.204,.658),back(-.204,.658),0xc3c3bb,screen)
      // Return the screen surround into the upholstered shell. The monitor
      // and stowed tray share the original atlas on the sloping rear face.
      const lip=(s,v)=>back(s*.204,v)
      const rim=(s,v)=>[x+s*.207,.564+v,z+.135+v*.127]
      const inset=(s,v)=>[x+s*.19,.564+v,z+.071+v*.127]
      for(const s of [-1,1]){
        arches.quad(lip(s,0),lip(s,.658),rim(s,.658),rim(s,0),0x767f87)
        arches.quad(rim(s,0),rim(s,.658),inset(s,.658),inset(s,0),0x5a636d)
      }
      arches.quad(lip(-1,.658),lip(1,.658),rim(1,.658),rim(-1,.658),0x929ca5)
      arches.quad(rim(-1,.658),rim(1,.658),inset(1,.658),inset(-1,.658),0x797f8a)
      add(x,.241,z+.015,.107,.4,.144,steel)
      add(x,.091,z-.091,.115,.073,.45,steel)
      // Captive feet bridge the gap from the crossmember to the floor.
      for(const end of [-1,1]){
        const foot=z-.091+end*.168
        add(x,.029,foot,.094,.058,.091,0x484f5c)
        add(x,.013,foot,.115,.024,.109,steel)
      }
      add(x,.371,z-.121,.459,.077,.39,0x484f5c)
      for(const edge of k===1.796||k===1.949?[1,-1]:[1]){
        const sx=x+(wide?.269:.223)*sign*edge
        add(sx,.523,z+.026,.037,.328,.112,0x4f555e)
        add(sx,.645,z-.079,.042,.046,.341,0x6f7678)
        seat('arm',sx,.683,z-.103,.06,.057,.416,0,0x4a4f59)
        add(sx,.655,z-.261,.052,.019,.065,0x92959b)
      }
      // Fabric literature pocket under the tray.
      add(x,.576,z+.187,.375,.119,.036,0x27334a)
      add(x,.636,z+.193,.381,.013,.042,0x4a5059)
      // Vary the exposed top of the safety card, keeping the bottom
      // behind the pocket seam and the striped edge clear of the tray.
      const cardX=x-.048+.026*variation,cardY=.656+.006*variation
      add(cardX,cardY,z+.165,.179,.071,.009,0xede6ce)
      add(cardX,cardY+.023,z+.171,.171,.012,.004,0xb84536)
    }
  }
  pools(inside,shades)
  for(const z of exits){
    const lastRow=[9,20,33][exits.indexOf(z)]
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
  // Aft galley and crew access.
  {
    const z=rear
    add(0,.794,z,5.973,1.588,.171,pearl)
    add(0,1.766,z,5.7,.402,.171,pearl)
    add(0,2.055,z,5.36,.247,.171,pearl)
    add(0,2.23,z,5.09,.211,.171,pearl)
    add(0,2.397,z,4.73,.182,.171,pearl)
    const offset=-1
    for(const sign of [-1,1]){
      sheet(upholstery,galley,sign*1.72,0,z+offset*.132,2.21,2.106,true)
      add(sign*1.72,.993,z+offset*.2,2.24,.046,.18,0x98948c)
      lamps.push([sign*1.72,1.379,z+offset*.172,2.11,.031,.035,0xffecb9])
    }
    add(0,1.035,z+offset*.116,1.04,2.07,.064,ash)
    add(0,1.035,z+offset*.146,.986,2.02,.06,0x655a53)
    add(.356,.919,z+offset*.23,.215,.034,.09,0xb9b8ad)
    placard(inside,'GALLEY',0,1.618,z+offset*.201,.641,.124,Math.PI)
    exitSign(0,2.219,z+offset*.153,.54,.155,Math.PI,'#fff4df','#ae2217')
  }
  build()
  hardwareBatch(inside,finish,hardware)
  const strips=boxes(inside,new T.MeshBasicMaterial({toneMapped:false}),lamps)
  mesh(inside,upholstery.geometry(),textile(fabric,.24))
  ceiling(inside,finish,arches,headliner,trim)
  const levels=new T.Vector3(1,1,1)
  cabinWindows(inside,windows,trim,levels,daylight)
  const main=cabinLighting(inside,strips.material,daylight,exitSigns,levels,rear,shade)
  const upper=(model==='a380'?wideUpper:upperCabin)(inside,maps,daylight,shade)
  inside.userData.sync=(a,walking)=>{
    main(a,walking)
    upper(a)
    rain.sync(a.system.cabin.windowWater)
  }
  indoorAir(inside)
  return inside
}
