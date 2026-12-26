import * as T from 'three'
import {pose,junctions,express,armLength} from './route.js'
import {rand,offset,cell,tex} from './geom.js'
import {streetLot} from './building-plan.js'
import {roofGarden} from './building-garden.js'
import {scenerySample} from '../highway/highway-environment.js'
import {daylightSky} from '../../rendering/sky-vault.js'

// Only the outer skin is glass. A facade is one quad per plane, independent
// of the floor count. The integer block of U selects a four-storey swatch.
// Keep the gradients continuous across panes to avoid mip seams at speed.
export function curtainGlass(image){
 return new T.MeshBasicMaterial({vertexColors:true,map:tex(image,false,4),side:T.DoubleSide})
}
const paneShader=`
     float kind=floor(vMapUv.x/32.);
     vec2 tile=vec2(mod(kind,2.),1.-floor(.5*kind))*.5;
     vec2 sampleAt=tile+.004+.492*fract(vMapUv);
     vec3 pane=textureGrad(map,sampleAt,.492*dFdx(vMapUv),.492*dFdy(vMapUv)).rgb;
     vec3 ray=normalize(eyeRay), n=normalize(wallNormal);
     vec3 reflected=reflect(ray,n);
     vec2 lookup=atmosphereUV(reflected,rotation);
     vec2 dx=dFdx(lookup),dy=dFdy(lookup);
     dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
     vec3 clouds=textureGrad(sky,lookup,dx,dy).rgb;
     float glancing=1.-abs(dot(ray,n));
     float bright=smoothstep(7.,88.,altitude);
     float openSky=smoothstep(.002,.28,reflected.y);
     vec3 surroundings=mix(vec3(.19,.25,.32),clouds,openSky);
     float film=.1+.22*glancing*glancing+.12*bright;
     vec3 glazing=pane*(.82+bright*.29);
     diffuseColor.rgb*=mix(glazing,surroundings*(.32+1.34*pane),film);
`

// At roof height the background is often blue, not the horizon's haze.
// Blend towards the actual daylight panorama before tone mapping. Only
// the upper portions of distant facades need the extra sky lookup.
export function bindSkyline({towers,blocks,crown,shop}){
 const sky={value:null},rotation={value:0},skyDrift={value:new T.Vector2()},haze={value:null}
 for(const material of [towers,blocks,crown]){
   material.onBeforeCompile=shader=>{
     Object.assign(shader.uniforms,{sky,rotation,skyDrift,haze})
     const glass=material===towers
     const vary='varying vec3 eyeRay;'+(glass?'varying vec3 wallNormal; varying float altitude;':'')+'\n'
     shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       eyeRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
       ${glass?'wallNormal=normal;altitude=position.y;':''}
     `)
     if(glass)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',paneShader)
     shader.fragmentShader=vary+daylightSky+shader.fragmentShader
      .replace('#include <fog_fragment>','')
      .replace('#include <tonemapping_fragment>',`
        #ifdef USE_FOG
          vec3 airRay=normalize(eyeRay);
          float depth=length(eyeRay);
          float weight=smoothstep(fogNear,fogFar-9.,depth);
          vec3 air=haze;
          float threshold=.47*fogFar;
          if(depth>threshold&&airRay.y>-.025){
            air=mix(haze,vaultRadiance(airRay),smoothstep(threshold,fogFar-25.,depth));
          }
          gl_FragColor.rgb=mix(gl_FragColor.rgb,air,weight);
        #endif
        #include <tonemapping_fragment>
      `)
   }
 }
 return light=>{
   // Keep the interior visible through the low-iron window. Reflections
   // strengthen at oblique angles, using the same two captures as the cars.
   shop.onBeforeCompile=shader=>{
     Object.assign(shader.uniforms,light.landscape)
     shader.fragmentShader=scenerySample+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
       if(sampleReady>.5 && vViewPosition.z<62.) {
         vec3 eye=normalize(vViewPosition);
         vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
         vec3 world=cameraPosition-transpose(mat3(viewMatrix))*vViewPosition;
         float angle=1.-abs(dot(eye,normal));
         float film=(.083+.42*angle*angle)*(1.-smoothstep(29.,62.,vViewPosition.z));
         vec3 street=landscapeLight(world,ray,.46,outgoingLight);
         outgoingLight=mix(outgoingLight,street*vec3(.84,.93,.967),film);
       }
       #include <opaque_fragment>
     `)
   }
   sky.value=light.map
   rotation.value=light.rotation
   skyDrift.value=light.skyDrift.value
   haze.value=light.fog.color
 }
}

export function curtainUV(kind,width,floors){
 const a=kind*32,b=a+Math.max(1,Math.round(width/13)),v=floors/4
 return [a,0,b,0,b,v,a,v]
}

// Reserve actual footprints including curved approaches, perpendicular
// streets and the through carriageway beyond the elevated exit.
function lot(s,x,w,d,yaw){
 const p=pose(s,x,-.48-7.2*express(s))
 p.yaw+=yaw
 const c=Math.cos(p.yaw),t=Math.sin(p.yaw)
 return {s,x,p,w,d,axes:[[c,t,w*.5],[t,-c,d*.5]]}
}
export function separate(a,b,gap=0){
 const dx=a.p.x-b.p.x,dz=a.p.z-b.p.z
 const free=([u,v,h],basis)=>Math.abs(dx*u+dz*v)>h+gap+
   Math.abs(u*basis[0][0]+v*basis[0][1])*basis[0][2]+Math.abs(u*basis[1][0]+v*basis[1][1])*basis[1][2]
 return a.axes.some(axis=>free(axis,b.axes))||b.axes.some(axis=>free(axis,a.axes))
}
const commercial=s=>s>1400&&s<3350
function plan(){
 const streets=junctions.flatMap(j=>[-1,1].filter(side=>!j.side||side===j.side)
   .map(side=>lot(j.s,side*60,120,2*(j.half+19),0)))
 const ramp=lot(3930,-5,32,560,0)
 const streetRows=[]
 for(const side of [-1,1])for(let s=-180+(side>0?0:-4);s<6730;s+=18){
   const address=streetLot(s,side)
   if(!address)continue
   const {setback,width,back}=address
   streetRows.push(lot(s,side*(back+setback)*.5,back-setback,width,0))
 }
 const sites=[],byStation=new Map()
 function register(site){
   sites.push(site)
   if(!byStation.has(site.s))byStation.set(site.s,[])
   byStation.get(site.s).push(site)
 }
 // Each compound has a shared design. Place the landmark and near rows
 // first so rebuilding adjacent streamed tiles can't change their outline.
 function place(s,side,distance,landmark){
   const hero=!!landmark
   const rnd=k=>rand(s,k+side*67)
   const district=Math.floor((s+29)/181)*7+side*3
   const estate=distance<58&&(side<0&&s>2420&&s<2540||side>0&&s>2670&&s<2780)
   const business=hero||!estate&&(commercial(s)&&rnd(46)<.84||s>=3350&&s<3970&&rnd(46)<.41)
   const wide=hero?41:business?26+rnd(7)*10:16+rnd(6)*4
   const long=hero?39:business?24+rnd(4)*10:26+rnd(5)*9
   const yaw=business?(Math.floor(rnd(21)*4)-1)*.108:rand(district,2)*.1-.05
   let site=lot(s,side*distance,wide,long,yaw)
   // The wider, planted avenue also has a service frontage behind the
   // cycle lanes. Move the tall block back if it would cut into that row.
   if(s<2400||s>5470){
     const neighbours=streetRows.filter(f=>Math.abs(f.s-s)<80&&side*f.x>0)
     while(neighbours.some(f=>!separate(site,f,1.8))){
       if(Math.abs(site.x)>distance+24)return
       site=lot(s,site.x+3*side,wide,long,yaw)
     }
   }
   if(streets.some(j=>Math.abs(s-j.s)<235&&!separate(site,j,1)))return
   if(s>3590&&s<4360&&!separate(site,ramp,6))return
   if(sites.some(k=>Math.abs(k.s-s)<285&&!separate(site,k,5.5)))return
   const floors=hero?52+Math.floor(rnd(8)*13):business?
     16+Math.floor(rnd(8)*(s<3190?27:15)):15+Math.floor(rnd(8)*18)
   const kind=estate?(side<0?0:2):Math.floor((business?rnd(6):rand(district,11))*4)
   const shape=hero?3:Math.floor((business?rnd(34):rand(district,21))*3)
   const masonry=business&&!hero&&(distance<58&&(s>2470&&s<2580||s>2790&&s<2850)||rnd(19)<.255)
   Object.assign(site,{side,floors,kind,shape,business,hero,landmark,masonry})
   register(site)
 }
 for(const args of [
   [1512,1,76,'wedge'],[1764,-1,88,'spire'],[1975,1,69,'lantern'],[2216,-1,81,'twins'],
   [2398,1,72,'spire'],[2570,-1,72,'lantern'],[2784,1,89,'twins'],
   [3018,-1,76,'wedge'],[3300,1,80,'spire']
 ])place(...args)
 for(let layer=0;layer<2;layer++)for(let side of [-1,1]){
   for(let i=-166+(side>0?21:0)+layer*26;i<6660;i+=48+layer*9){
     const s=i+Math.floor(rand(i,33)*12)
     if(s>3990&&s<5540||side<0&&s>3670&&s<4430)continue
     const e=s>2340&&s<4190
     const x=(e?42:commercial(s)?58:50)+layer*46+rand(i,side)*9
     place(s,side,x)
   }
 }
 // The blocks across the next street share the junction's tile. Place
 // them last, so their footprints cannot displace a foreground landmark.
 for(const j of junctions){
   if(j.rural)continue
   for(const side of [-1,1]){
     if(j.side&&side!==j.side)continue
     const {s,half}=j,length=armLength(j)
     const rnd=k=>rand(s+side*29,k)
     function remote(x,along,d,k){
       const business=j.key==='centre'||j.key==='queue'&&rnd(k+1)>.47
       const site=lot(s,side*x,20,d,0)
       const [px,,pz]=offset(site.p,0,0,along)
       site.p.x=px;site.p.z=pz
       if(sites.some(a=>!separate(site,a,5.5)))return
       const floors=(business?11:6)+Math.floor(rnd(k)*(business?15:10))
       const kind=Math.floor(rnd(k+2)*4),shape=Math.floor(rnd(k+3)*3)
       register({...site,side,floors,kind,shape,business,remote:true})
     }
     remote(length+34,0,31,0)
     for(const dir of [-1,1]){
       remote(length+34,dir*36,27,dir*4)
       // A sweeping side street can be substantially wider on the
       // outside bend. Project the pavement edge onto the junction axis.
       for(let x=length-19;x>=140;x-=28){
         const outer=pose(s+dir*(half+6),side*(x+10)),p=pose(s)
         const v=(outer.x-p.x)*Math.sin(p.yaw)-(outer.z-p.z)*Math.cos(p.yaw)
         remote(x,v+dir*14,24,dir*x)
       }
     }
   }
 }
 return {sites,byStation,streetRows}
}
let layout
export function skylinePlan(){return layout??=plan()}

// Fit trees between the viaduct and the actual rotated walls. A fixed
// setback alone can put a tall crown through several storeys on a bend.
export function fitCanopy(s,edge,side,distance,size){
 const {sites,streetRows}=skylinePlan()
 const nearby=[]
 for(const rows of [sites,streetRows])for(const lot of rows){
   if(side*lot.x>0&&Math.abs(lot.s-s)<80)nearby.push(lot)
 }
 let best
 for(let gap=distance;gap>=4;gap-=6){
   const x=edge+side*gap,mid=pose(s,x)
   let space=(gap-1.38)**2
   for(const lot of nearby){
     const dx=mid.x-lot.p.x,dz=mid.z-lot.p.z
     let d=0
     for(const [u,v,r] of lot.axes)d+=Math.max(0,Math.abs(dx*u+dz*v)-r)**2
     space=Math.min(space,d)
   }
   const height=Math.min(size,(Math.sqrt(space)-.43)/.56)
   if(height>=4&&(!best||height>best.height))best={x,height}
   if(height===size)break
 }
 return best
}

function office(b,{p,w,d,kind,shape,floors,hero,s}){
 const rise=3.95
 const pale=[0xb8cfe1,0xacc7cc,0xe2ebf2,0xd2bfa7][kind]
 const side=[0xbac7d1,0xbbcacf,0xc2d0dc,0xc6c0b9][kind]
 const dark=[0x456075,0x426672,0x67839c,0x534c46][kind]
 const rim=hero?.86:.52
 const at=(x,y,z)=>offset(p,x,y,z)
 const levels=shape===3?[Math.floor(floors*.62),Math.floor(floors*.26)]:shape===1?[Math.floor(floors*.71)]:[]
 levels.push(floors-levels.reduce((a,b)=>a+b,0))
 let base=-.7,cx=0
 const cz=0
 // A cut corner reflects a second part of the sky. Bands and the roof
 // follow exactly the same profile, including the tapered crowns.
 function profile(y,x,z,cut){
   return [[-x+cut,-z],[x-cut,-z],[x,-z+cut],[x,z-cut],[x-cut,z],[-x+cut,z],[-x,z-cut],[-x,-z+cut]]
    .map(([u,v])=>at(cx+u,y,cz+v))
 }
 function belt(lo,hi,color){
   for(let i=0;i<8;i++){const j=(i+1)%8;b.quad('crown',lo[i],lo[j],hi[j],hi[i],color)}
 }
 for(const count of levels){
   const y=base+count*rise,top=shape===2?.83:1
   const r=Math.min(w,d)*(shape===0?.04:shape===2?.24:.136)
   const bottom=profile(base,w/2,d/2,r),cap=profile(y,w*top/2,d*top/2,r*top)
   for(let i=0;i<8;i++){
     const j=(i+1)%8
     const width=i%2?r*1.414:(i%4?d:w)-2*r
     const color=[0xf7fafc,0xddeaf6,side,0xc8d4de,0xedf5fd,0xf1fcff,0xd3e4f0,0xd7eaf2][i]
     b.quad('towers',bottom[i],bottom[j],cap[j],cap[i],color,curtainUV(kind,width,count))
   }
   const edge=profile(y+rim,w*top/2,d*top/2,r*top)
   belt(cap,edge,pale)
   const peak=profile(y+rim+.4,w*top/2,d*top/2,r*top)
   belt(edge,peak,dark)
   for(let i=1;i<7;i+=2)b.quad('crown',peak[0],peak[i],peak[i+1],peak[i+2],dark)
   if(shape!==2){
     for(const dx of [-1,1])for(const dz of [-1,1]){
       const foot=at(cx+dx*(w/2-r),base,cz+dz*(d/2+.045))
       b.cuboid({x:foot[0],y:foot[1]+count*rise/2,z:foot[2],yaw:p.yaw},.37,count*rise,.36,pale,'crown')
     }
   }
   base=y+rim+.396
   if(shape===1)cx+=w*.061
   w*=top*.79;d*=top*.79
 }
 const roof=(y,h,width,depth,col)=>{const [x,v,z]=at(cx,base+y,cz);b.cuboid({x,y:v,z,yaw:p.yaw},width,h,depth,col,'crown')}
 roof(1.44,2.92,w*.86,d*.76,dark)
 roof(3.13,.52,w*.89,d*.79,pale)
 if(hero||s%4===3){
   roof(5.31,4,w*.41,d*.47,dark)
   roof(7.44,.36,w*.43,d*.5,pale)
   roof(12.3,10,.61,.61,pale)
   roof(20.1,6,.23,.23,pale)
 }
}

// Landmark floors are batched by continuous runs of glazing. The bridge,
// staggered twin shafts and the faceted drum share the regular office atlas.
function landmarkTower(b,{p,w,d,landmark,kind,floors}){
 const height=3.95*floors
 const pale=[0xb6cdd8,0xc1cfca,0xe4eaf0,0xd7ccb3][kind]
 const dark=[0x445b72,0x355662,0x526a81,0x665b52][kind]
 const at=(u,y,z)=>offset(p,u,y,z)
 const level=(x,z,W,D)=>[[x-W/2,z-D/2],[x+W/2,z-D/2],[x+W/2,z+D/2],[x-W/2,z+D/2]]
 function volume(a,z,y,top,material,colour,slope=0){
   const n=a.length
   const lo=a.map(([u,v])=>at(u,y,v))
   const hi=z.map(([u,v])=>at(u,top+u*slope,v))
   for(let i=0;i<n;i++){
     const j=(i+1)%n,len=Math.hypot(a[i][0]-a[j][0],a[i][1]-a[j][1])
     const uv=material==='towers'?curtainUV(kind,len,Math.max(1,Math.round((top-y)/3.95))):undefined
     b.quad(material,lo[i],lo[j],hi[j],hi[i],colour,uv)
   }
   for(let i=1;i<n-2;i+=2)b.quad('crown',hi[0],hi[i],hi[i+1],hi[i+2],dark)
 }
 const box=(u,y,z,W,H,D,col)=>{
   const [x,v,t]=at(u,y,z)
   b.cuboid({x,y:v,z:t,yaw:p.yaw},W,H,D,col,'crown')
 }
 if(landmark==='twins'){
   const podium=level(0,0,w,d),base=height*.123
   volume(podium,podium,-.93,base,'towers',0xcad3df)
   box(0,base,0,w,.84,d,pale)
   for(const k of [-1,1]){
     const x=k*w*.301,h=k>0?height:height*.86
     const floor=level(x,0,w*.386,d*.87)
     volume(floor,floor,base,h,'towers',0xf8fafc)
     for(const v of [-1,1])box(x,h*.5,v*d*.436,1.1,h,.82,pale)
     box(x,h+.83,0,w*.393,1.75,d*.89,pale)
     box(x,h+3,0,w*.334,3.92,d*.664,dark)
   }
   const bridge=level(0,0,w*.237,d*.46)
   volume(bridge,bridge,height*.65,height*.708,'towers',0xd3d6dd)
   for(const fraction of [.65,.708])box(0,height*fraction,0,w*.247,.82,d*.476,pale)
 }else if(landmark==='lantern'){
   const ring=r=>Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6)*w*.5*r,Math.sin(i*Math.PI/6)*d*.5*r])
   let low=-.84,r=1
   for(const [fraction,next] of [[.24,.98],[.58,.83],[.92,.752],[1,.65]]){
     const high=height*fraction
     volume(ring(r),ring(next),low,high,'towers',0xffffff)
     volume(ring(next+.018),ring(next+.018),high,high+1.87,'crown',pale)
     low=high+1.83
     r=next
   }
   volume(ring(.55),ring(.46),low,low+5.1,'crown',dark)
 }else{
   const base=level(0,0,w,d),waist=level(-w*.038,0,w*.796,d*.86)
   const top=level(-w*.109,0,w*.596,d*.669)
   volume(base,waist,-.9,height*.56,'towers',0xcbdce9)
   volume(waist,waist,height*.56,height*.56+2.1,'crown',pale)
   volume(waist,top,height*.56+2.1,height,'towers',0xffffff,1.14)
   // A sloped parapet follows the same cut as the glass. Both angled
   // corner spines reach all the way to the ground.
   for(let i=0;i<4;i++){
     const j=(i+1)%4
     const ridge=(k,t)=>at(top[k][0],height+1.14*top[k][0]+t,top[k][1])
     b.quad('crown',ridge(i,0),ridge(j,0),ridge(j,2.91),ridge(i,2.91),pale)
     const lip=(a,k,y,sign)=>at(a[k][0]+sign*.46,y,a[k][1]*(1.004))
     const y=height+1.14*top[i][0]
     for(const [a,z,low,high] of [[base,waist,0,height*.56],[waist,top,height*.56,y]]){
       b.quad('crown',lip(a,i,low,-1),lip(a,i,low,1),lip(z,i,high,1),lip(z,i,high,-1),pale)
     }
   }
 }
}

// Stone-clad office blocks have a low retail podium and a planted
// terrace. Recessed window runs leave room for full-height masonry piers.
function stoneTower(b,{p,w,d,kind,floors,side,s}){
 const stone=[0xefe4d1,0xd7cdba,0xe5d3bb,0xd7b492][kind],trim=0x6a5a4b
 const at=(x,y,z)=>offset(p,x,y,z)
 const box=(u,y,v,W,H,D,col)=>{
   const [x,Y,z]=at(u,y,v)
   b.cuboid({x,y:Y,z,yaw:p.yaw},W,H,D,col,'crown')
 }
 const podium=12.4,cx=side*2.1,cz=2.45
 const W=w-5.4,D=d-5.51
 const levels=floors-3,h=levels*3.53,windows=[0,2,2,3][kind]
 box(0,podium/2-.5,0,w,podium+1,d,trim)
 box(0,podium,0,w+.38,.61,d+.38,stone)
 box(cx,podium+h/2,cz,W,h,D,stone)
 const skin=(a,z,y,height,tint,id,uv)=>b.quad(id,at(a[0],y,a[1]),at(z[0],y,z[1]),
   at(z[0],y+height,z[1]),at(a[0],y+height,a[1]),tint,uv)
 for(let i=0;i<4;i++){
   const a=i*Math.PI/2,x=Math.round(Math.cos(a)),z=Math.round(Math.sin(a))
   const span=x?W:D,depth=x?D:W
   const base=(x?w:d)/2,out=(x?d:w)/2+.043
   skin([-base*x-z*out,-base*z+x*out],[base*x-z*out,base*z+x*out],-.25,podium,0xe0dfdb,'towers',curtainUV(3,base*2,3))
   const wall=u=>[cx+x*u-z*(depth*.5+.054),cz+z*u+x*(depth*.5+.054)]
   const bays=span>22?3:2
   for(let j=0;j<bays;j++){
     const u=span*((j+.5)/bays-.5),r=span*.406/bays
     const left=wall(u-r),right=wall(u+r)
     for(let k=0;k<levels;k+=4){
       const count=Math.min(4,levels-k)
       const uv=cell(windows,2)
       uv[5]=uv[7]=uv[1]+.49*count/4
       skin(left,right,podium+k*3.53,count*3.53,0xffecd6,'blocks',uv)
     }
   }
 }
 // The sandstone variant picks up the bronze finish of its louvres
 // across each service floor, breaking up long pairs of identical bays.
 for(let k=8;k<levels;k+=8)box(cx,podium+k*3.53,cz,W+.62,kind===2?.81:.42,D+.62,kind===2?0x9d785f:stone)
 const top=podium+h
 box(cx,top,cz,W+.69,1.09,D+.69,stone)
 box(cx,top+2.36,cz,W*.723,4,D*.734,trim)
 box(cx,top+4.48,cz,W*.744,.47,D*.771,stone)
 roofGarden(b,(u,y,v)=>at(u,podium+.31+y,v-d/2+1.43),w*.84,s)
 roofGarden(b,(u,y,v)=>at(-side*(w/2-1.59)+v,podium+.31+y,u+1.73),d*.675,s+1)
}

function residence(b,{p,w,d,kind,floors,side,shape}){
 const stone=[0xd9d3c6,0xeeeef0,0xd0bcaa,0xc7cfd6][kind]
 const trim=[0x81786b,0xb2c6d3,0x8a745c,0x667686][kind]
 const box=(u,y,v,W,H,D,col)=>{
   const [x,t,z]=offset(p,u,y,v)
   b.cuboid({x,y:t,z,yaw:p.yaw},W,H,D,col,'crown')
 }
 // One estate has stepped wings around a common lift core. The other
 // plans have equal-height wings and a stone or glazed central recess.
 const inset=shape===1?2.76:1.28
 const points=[[-w/2,-d/2],[w/2,-d/2],[w/2,-d/6],[w/2-inset,-d/6],[w/2-inset,d/6],
   [w/2,d/6],[w/2,d/2],[-w/2,d/2],[-w/2,d/6],[-w/2+inset,d/6],[-w/2+inset,-d/6],[-w/2,-d/6]]
 const wings=shape===2?[floors-3,floors-4,floors]:[floors,floors,floors]
 for(let i=0;i<points.length;i++){
   const [x,z]=points[i],[X,Z]=points[(i+1)%points.length]
   const wing=z+Z<0?0:z+Z>0?2:1,count=wings[wing],high=count*3.12
   if(z===Z&&Math.abs(x-X)<3){
     const end=shape===2?Math.sign(x)*w/2:X
     const start=shape===2?0:x
     const low=shape===2?wings[1]*3.12-.12:0
     b.quad('crown',offset(p,start,low,z),offset(p,end,low,Z),offset(p,end,high,Z),offset(p,start,high,z),trim)
     if(shape===2)b.quad('crown',offset(p,x,0,z),offset(p,X,0,Z),offset(p,X,low,Z),offset(p,x,low,z),trim)
     continue
   }
   if(shape===1&&wing===1){
     b.quad('towers',offset(p,x,0,z),offset(p,X,0,Z),offset(p,X,high,Z),offset(p,x,high,z),0xc8d0db,curtainUV(3,d/3,floors))
     continue
   }
   const tint=i===3||i===9?0xb2c0cd:i===0?0xf4f5f7:i===6?0xe0e1de:0xfafafa
   const bays=x===X?1:2
   for(let j=0;j<count;j+=4){
     const uv=cell(kind,2),a=3.12*j-.12,v=Math.min(high,a+12.48)
     uv[5]=uv[7]=uv[1]+.49*Math.min(4,count-j)/4
     for(let n=0;n<bays;n++){
       const start=(n/bays),end=(n+1)/bays
       const pt=(k,y)=>offset(p,x+(X-x)*k,y,z+(Z-z)*k)
       b.quad('blocks',pt(start,a),pt(end,a),pt(end,v),pt(start,v),tint,uv)
     }
   }
 }
 for(const k of [-1,1]){
   const y=wings[k+1]*3.12-.12
   box(0,y+.26,k*d/3,w+.66,.56,d/3+.48,stone)
   box(0,y+.83,k*d/3,w-.68,.63,d/3-.23,trim)
   box(-side*(w/2+.03),y/2,k*(d/6+.15),.41,y+.24,.51,stone)
   if(shape===1)box(0,y+2.14,k*d/3,w*.66,2.04,d*.24,stone)
 }
 const cap=wings[1]*3.12-.12
 box(0,cap+1.36,0,w-2*inset+.53,2.91,d/3+.46,stone)
 box(0,cap+2.95,0,w-2*inset+.91,.44,d/3+.77,trim)
 box(.3,cap+3.9,0,w*.5,1.75,d*.241,stone)
}

export function skyline(b,s){
 const sites=skylinePlan().byStation.get(s)
 if(sites)for(const site of sites){
   if(!site.business)residence(b,site)
   else if(site.masonry)stoneTower(b,site)
   else if(site.landmark&&site.landmark!=='spire')landmarkTower(b,site)
   else office(b,site)
 }
}
