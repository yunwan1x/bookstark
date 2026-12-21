import * as T from 'three'
import {pose,junctions,express} from './route.js'
import {rand,offset,cell,tex} from './geom.js'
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
export function bindSkyline({towers,blocks,crown}){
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
          if(depth>166.&&airRay.y>-.025){
            air=mix(haze,vaultRadiance(airRay),smoothstep(166.,fogFar-25.,depth));
          }
          gl_FragColor.rgb=mix(gl_FragColor.rgb,air,weight);
        #endif
        #include <tonemapping_fragment>
      `)
   }
 }
 return light=>{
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
 const sites=[],byStation=new Map()
 // Each compound has a shared design. Place the landmark and near rows
 // first so rebuilding adjacent streamed tiles can't change their outline.
 function place(s,side,distance,hero=false){
   const rnd=k=>rand(s,k+side*67)
   const district=Math.floor((s+29)/181)*7+side*3
   const business=hero||commercial(s)&&rnd(46)<.84||s>=3350&&s<3970&&rnd(46)<.41
   const wide=hero?41:business?26+rnd(7)*10:16+rnd(6)*4
   const long=hero?39:business?24+rnd(4)*10:26+rnd(5)*9
   const yaw=business?(Math.floor(rnd(21)*4)-1)*.108:rand(district,2)*.1-.05
   const site=lot(s,side*distance,wide,long,yaw)
   if(streets.some(j=>Math.abs(s-j.s)<235&&!separate(site,j,1)))return
   if(s>3590&&s<4360&&!separate(site,ramp,6))return
   if(sites.some(k=>Math.abs(k.s-s)<285&&!separate(site,k,5.5)))return
   const floors=hero?52+Math.floor(rnd(8)*13):business?
     16+Math.floor(rnd(8)*(s<3190?27:15)):15+Math.floor(rnd(8)*18)
   const kind=Math.floor((business?rnd(6):rand(district,11))*4)
   const shape=hero?3:Math.floor(rnd(34)*3)
   Object.assign(site,{side,floors,kind,shape,business,hero})
   sites.push(site)
   if(!byStation.has(s))byStation.set(s,[])
   byStation.get(s).push(site)
 }
 for(const [s,side,r] of [[1512,1,76],[1764,-1,88],[1975,1,69],[2216,-1,81],[2398,1,72],[2570,-1,72],[2784,1,89],[3018,-1,76],[3300,1,80]])place(s,side,r,true)
 for(let layer=0;layer<2;layer++)for(let side of [-1,1]){
   for(let i=-166+(side>0?21:0)+layer*26;i<6660;i+=48+layer*9){
     const s=i+Math.floor(rand(i,33)*12)
     if(s>3990&&s<5540||side<0&&s>3670&&s<4430)continue
     const e=s>2340&&s<4190
     const x=(e?42:commercial(s)?58:50)+layer*46+rand(i,side)*9
     place(s,side,x)
   }
 }
 return {sites,byStation}
}
let layout
export function skylinePlan(){return layout??=plan()}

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

function residence(b,{p,w,d,kind,floors,side}){
 const height=floors*3.12
 const stone=[0xd9d3c6,0xeeeef0,0xd0bcaa,0xc7cfd6][kind]
 const trim=[0x81786b,0xb2c6d3,0x8a745c,0x667686][kind]
 const box=(u,y,v,W,H,D,col)=>{
   const [x,t,z]=offset(p,u,y,v)
   b.cuboid({x,y:t,z,yaw:p.yaw},W,H,D,col,'crown')
 }
 // Recessed central bay and two projecting wings, repeated by estate.
 const points=[[-w/2,-d/2],[w/2,-d/2],[w/2,-d/6],[w/2-1.28,-d/6],[w/2-1.28,d/6],
   [w/2,d/6],[w/2,d/2],[-w/2,d/2],[-w/2,d/6],[-w/2+1.28,d/6],[-w/2+1.28,-d/6],[-w/2,-d/6]]
 for(let i=0;i<points.length;i++){
   const [x,z]=points[i],[X,Z]=points[(i+1)%points.length]
   if(Math.abs(x-X)+Math.abs(z-Z)<2){
     b.quad('crown',offset(p,x,0,z),offset(p,X,0,Z),offset(p,X,height,Z),offset(p,x,height,z),trim)
     continue
   }
   const tint=i===3||i===9?0xb2c0cd:i===0?0xf4f5f7:i===6?0xe0e1de:0xfafafa
   const bays=x===X?1:2
   for(let j=0;j<floors;j+=4){
     const uv=cell(kind,2),a=3.12*j-.12,v=Math.min(height,a+12.48)
     uv[5]=uv[7]=uv[1]+.49*Math.min(4,floors-j)/4
     for(let n=0;n<bays;n++){
       const start=(n/bays),end=(n+1)/bays
       const pt=(k,y)=>offset(p,x+(X-x)*k,y,z+(Z-z)*k)
       b.quad('blocks',pt(start,a),pt(end,a),pt(end,v),pt(start,v),tint,uv)
     }
   }
 }
 const cap=height-.12
 for(const k of [-1,1]){
   box(0,cap+.26,k*d/3,w+.66,.56,d/3+.48,stone)
   box(0,cap+.83,k*d/3,w-.68,.63,d/3-.23,trim)
   box(-side*(w/2+.03),cap/2,k*(d/6+.15),.41,cap+.24,.51,stone)
 }
 box(0,cap+1.36,0,w-1.78,2.91,d/3+.46,stone)
 box(0,cap+2.95,0,w-1.4,.44,d/3+.77,trim)
 box(.3,cap+3.9,0,w*.5,1.75,d*.241,stone)
}

export function skyline(b,s){
 const sites=skylinePlan().byStation.get(s)
 if(sites)for(const site of sites)site.business?office(b,site):residence(b,site)
}
