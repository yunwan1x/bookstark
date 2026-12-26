import * as T from 'three'
import {pose} from './route.js'
import {point,offset,cell,rand,sheet,tex} from './geom.js'
import {tree,foliage,willow} from './greenery.js'

const channels=[4980,5380],half=24,depth=2.46
// The two canals have independent frontage, landing and planting plans.
// Leave breaks for the path to the water and the side of the bridge.
const banks=[
 {homes:[-64,-52,-32,-18,21,37,56],trees:[-65,-51,-39,-29,-22,-10,8,16,31,44,53,61],steps:-24},
 {homes:[-61,-39,-27,-13,17,30,47,63],trees:[-68,-53,-33,-19,-9,11,25,36,47,54,62],steps:12},
 {homes:[-68,-49,-28,13,31,44,57],trees:[-63,-55,-40,-32,-18,-9,8,16,27,44,58,65],steps:20},
 {homes:[-62,-47,-31,12,28,54,67],trees:[-67,-56,-38,-29,-22,-14,-8,19,26,34,47,61],steps:-16}
]
const height=(x,s)=>7.27+rand(x,s)*4.58
const eaves=(x,s)=>rand(s,x+4)<.23?3.73:6.24+1.46*rand(x,s+8)
const level=s=>pose(s).y-depth
export const canal=s=>channels.find(mid=>s>=mid-half&&s<mid+half)

// Bake an elevation of the actual shore lots into one shared texture. The
// water shader intersects the mirror ray with this strip, keeping the bank
// and its reflection together without rendering an extra camera per frame.
export function bankImage(images){
 return sheet(1536,768,(c,w,h)=>{
   c.fillStyle='#c5d3d8';c.fillRect(0,0,w,h)
   for(const [index,bank] of banks.entries()){
     const s=channels[index>>1]+(index%2?half:-half)
     c.save()
     c.translate(w*.5,h*(index+1)/4)
     c.scale(w/144,h/72)
     for(const x of bank.homes){
       const H=eaves(x,s),y=-H-depth
       const photo=images.homestead
       c.drawImage(photo,0,photo.height*.5,photo.width*.5,photo.height*.5,x-5,y,10,H)
       c.fillStyle='#58574e';c.fillRect(x-5.31,y-1.72,10.62,1.89)
     }
     const f=images.forest
     for(const x of bank.trees){
       const H=height(x,s)
       c.drawImage(f,0,.5*f.height,.52*f.width,.5*f.height,x-.415*H,-H-depth,H*.83,H)
     }
     c.fillStyle='#738151';c.fillRect(-72,-depth-.74,144,.74)
     c.fillStyle='#726e61';c.fillRect(-72,-depth,144,depth)
     c.restore()
   }
 })
}
export function waterMaterial(images){
 const map=tex(bankImage(images),false,2)
 map.wrapS=T.RepeatWrapping
 const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide})
 const phase=mat.userData.phase={value:0}
 mat.onBeforeCompile=shader=>{
   shader.uniforms.phase=phase
   shader.uniforms.channel={value:channels.map(s=>new T.Vector2(s,pose(s).yaw))}
   shader.vertexShader='varying vec3 riverRay;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     riverRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
   `)
   shader.fragmentShader='uniform vec2 channel[2]; uniform float phase; varying vec3 riverRay;\n'+shader.fragmentShader
     .replace('#include <map_fragment>',`
       vec2 loc=vMapUv;
       bool first=abs(loc.y-channel[0].x)<25.;
       vec2 axis=first?channel[0]:channel[1];
       vec2 right=vec2(cos(axis.y),sin(axis.y));
       vec3 ray=normalize(riverRay);
       loc.y-=axis.x;
       float x=dot(ray.xz,right),d=dot(ray.xz,vec2(right.y,-right.x));
       float wave=sin(loc.y*7.+sin(loc.x*2.6+phase)+phase*1.7)
         +.48*sin(dot(loc,vec2(6.8,19.5))-phase*2.1)
         +.37*sin(dot(loc,vec2(3.,-31.))+sin(loc.x*6.)+phase*3.2);
       float reach=(24.-sign(d)*loc.y)/max(.05,abs(d));
       float y=max(.0,-ray.y+.019*wave);
       float strip=(first?3.:1.)-step(.0,d);
       vec2 sampleUV=vec2(.5+(loc.x+reach*(x+.008*wave))/144.,.25*(strip+clamp(y*reach/18.,.02,.98)));
       vec3 reflected=texture2D(map,sampleUV).rgb;
       float sheen=.18+.42*pow(1.-min(1.,y),4.);
       vec3 water=mix(vec3(.019,.072,.065),reflected*.77,sheen);
       water*=mix(.53,1.,smoothstep(.0,3.4,24.-abs(loc.y)));
       water*=mix(.55,1.,smoothstep(1.87,2.62,abs(loc.x)));
       diffuseColor.rgb=water+.047*smoothstep(1.2,1.83,wave);
     `)
 }
 return mat
}

export function surface(b,s,mid){
 // One constant water level under each sloping bridge.
 const y=level(mid)
 b.strip('water',s,s+4,-143,143,u=>y-pose(u).y,0xffffff,4,1)
 const phase=b.m.water.userData.phase
 if(s===mid&&phase)b.live.push(q=>{phase.value=q.t})
}

// Street-facing house with projecting eaves and a tiled ridge.
export function villageHouse(b,s,x,turn,H=eaves(x,s)){
 const p=pose(s,x,-.15)
 const at=(u,y,v)=>offset(p,u,y,v,turn)
 const box=(u,y,v,w,h,d,col)=>{
   const [x,y0,z]=at(u,y,v)
   b.cuboid({x,y:y0,z,yaw:p.yaw+turn},w,h,d,col,'slab')
 }
 const k=rand(x,s),W=3.91+k*1.34,D=3.81+rand(x,4)*.943,ridge=H+1.36+rand(s,x)*1.24
 const facade=H>5&&k>.48?'hamlet':'homestead'
 const tint=k>.24?0xf0eee5:0xd7d2c3
 box(0,-.29,0,W*2+.32,.94,D*2+.27,0x787670)
 for(const sign of [-1,1]){
   const a=sign*W,z=sign*D
   const front=cell(facade==='hamlet'?k>.81?1:0:H>5&&k<.137?0:k>.312?3:2,2)
   if(H<5)front[5]=front[7]=front[1]+.277
   b.quad(facade,at(-a,.13,-z),at(a,.13,-z),at(a,H,-z),at(-a,H,-z),tint,front)
   b.quad('hamlet',at(a,.13,-z),at(a,.13,z),at(a,H,z),at(a,H,-z),0xb6b1a8,[.01,.01,.345,.01,.345,.49,.01,.49])
   // Recessed gable windows, a rain hood and a downpipe. The flank is
   // near the driver's eye as the road passes the first pair of houses.
   for(const offset of [-1,1]){
     const mid=offset*z*.52,outer=a+.084*sign
     box(a+.036*sign,1.98,mid,.084,1.807,1.762,0x675f54)
     const l=mid-.791*sign,r=mid+.791*sign
     const uv=[.069,.083,.167,.083,.167,.207,.069,.207]
     b.quad('homestead',at(outer,1.14,l),at(outer,1.14,r),at(outer,2.806,r),at(outer,2.806,l),0xc2c1b6,uv)
     box(a+.172*sign,2.946,mid,.412,.12,2.012,0x736956)
     box(a+.12*sign,1.075,mid,.26,.09,1.879,0x8d897e)
   }
   box(a+.065*sign,H*.5,-z*.893,.087,H,.103,0x595852)
   if(H>5&&k>.38){
     box(a+.19*sign,3.951,-z*.42,.38,.664,.941,0xc5baa8)
     const wall=a+.39*sign,l=-z*.42-.47*sign,r=l+.94*sign
     b.quad('kit',at(wall,3.63,l),at(wall,3.63,r),at(wall,4.28,r),at(wall,4.28,l),0xd1c9bb,cell(2,3))
   }
   const high=at(a,ridge,0)
   b.quad('hamlet',at(a,H,-z),at(a,H,z),high,high,0xc7c3bb,cell(2,2))
   const u=a+.32*sign,v=-z-.427*sign
   b.quad('hamlet',at(-u,H-.14,v),at(u,H-.14,v),at(u,ridge,0),at(-u,ridge,0),k>.19?0xb1b8c0:0xf5ac81,cell(3,2))
   box(0,H-.19,v,2*W+.73,.17,.19,0x55564e)
 }
 box(0,ridge+.045,0,2*W+.95,.23,.26,0x525555)
 box(0,3.16,-D-.389,2*W+.28,.119,.899,0x7b776b)
 box(-W+.32,1.54,-D-.722,.139,3.09,.14,0x64564a)
 box(W-.32,1.54,-D-.722,.139,3.09,.14,0x64564a)
 if(H>5&&k>.48){
   box(0,3.425,-D-.518,W*1.61,.216,1.12,0xd1c9b7)
   box(0,4.38,-D-1.024,W*1.61,.071,.109,0x544e45)
   for(let i=-6;i<=6;i++)box(i*W*.133,3.939,-D-1.024,.05,.882,.047,0x675c4f)
 }
}

function landing(b,s,x,side,bottom){
 const n=Math.ceil(-bottom/.16),rise=-bottom/n
 for(let i=0;i<n;i++){
   const y=-rise*(i+.5)
   b.box(s-side*(.31+i*.27),x,y,3.598,.233,.286,0xa79d84,'slab')
   for(const d of [-1,1])b.box(s-side*(.31+i*.27),x+d*1.731,y+.156,.213,.61,.274,0x83785f,'slab')
 }
 b.box(s-side*(n*.27+.614),x,bottom+.012,3.78,.25,.94,0x968e7a,'slab')
}

export function riverside(b,a,z){
 for(const origin of channels)for(const side of [-1,1]){
   const s=origin+side*half
   if(s<a||s>=z)continue
   const bottom=level(origin)-pose(s).y
   const bank=banks[2*channels.indexOf(origin)+(side>0?1:0)]
   for(let x=-144;x<144;x+=4){
     const at=(u,y,d=0)=>point(s+d*side,u,y)
     for(const [lo,hi,col] of [[bottom-.35,bottom+.32,0x52604c],[bottom+.32,-.11,0x939288]]){
       b.quad('slab',at(x,lo),at(x+4,lo),at(x+4,hi),at(x,hi),col,[0,0,1,0,1,1,0,1])
     }
     if(x>=-4&&x<4)continue
     b.bar(s+side*.31,x,x+4,.7,0xc5bcac,.07,'slab')
     b.bar(s+side*2.33,x,x+4,3.35,0xc2bdaf,-.012,'pave')
     for(const k of [0,2]){
       if(x===bank.steps&&k===2)continue
       b.box(s+side*.31,x+k,.465,.098,1.06,.123,0x314347,'post')
       b.box(s-.123*side,x+k,bottom*.52,.16,-bottom,.27,0x7d7f74,'slab')
     }
     if(x===bank.steps)landing(b,s,x+2,side,bottom)
     else for(const y of [.36,.643,.937])b.quad('solid',at(x,y-.031,.31),at(x+4,y-.031,.31),at(x+4,y+.033,.31),at(x,y+.033,.31),0x4a5454)
     for(let k=0;k<3;k++){
       const u=x+.69+k*1.32
       if(rand(x,s)<.81)foliage(b,s+side*4.58,u,-.214,.94+rand(u,s)*1.42,k%2?6:10,rand(s,u),0xddeace)
       if(x===bank.steps||rand(x,s+11)<.54)continue
       const size=.68+1.52*rand(s,u)
       const tuft=rand(u,s+1)
       foliage(b,s-side*(.47+rand(u,s+21)),u+.57*(tuft-.5),bottom-.117,size,
         tuft>.58?7:11,.04+rand(s,u),tuft>.31?0xd5d3b4:0xc3cda8)
     }
   }
   for(const x of bank.trees){
     const u=s+side*(5.41+rand(x,s+8)*1.7),h=height(x,s)
     if(Math.abs(x)>36)foliage(b,u,x,-.25,h,2,rand(s,x),0xdae7cd)
     else if(Math.abs(x)<12||rand(x,s)<.35)willow(b,u,x,h)
     else tree(b,u,x,-.18,h,false)
   }
   for(const x of bank.homes){
     const plot=s+side*(13.7+rand(x,s)*5.64)
     const angle=(side>0?0:Math.PI)+(rand(x,s+22)-.5)*.276
     villageHouse(b,plot,x,angle,eaves(x,s))
     if(Math.abs(x)<28){
       const u=x<0?Math.min(-7.41,x+6.627):x-6.627
       for(let i=-2;i<=2;i++)foliage(b,plot+i*1.62,u,-.202,1.14+rand(x,i)*1.49,i%2?6:10,.36,0xe1efd0)
     }
   }
 }
}
