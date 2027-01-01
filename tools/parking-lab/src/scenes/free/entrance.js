import {gateDrain} from './road-features.js'
import {aboveRamp} from './blocks.js'
import * as T from 'three'
import {StreetBatch as Batch} from './finishes.js'
import {limitStreetRanges} from './street-range.js'
import {label,rand,sheet,tex,stroke,cell} from '../city/geom.js'
import {photoUV} from './blocks-materials.js'
import {booth,gateX,hinge,boomLength,travel,lockers,portico as shelter} from './access.js'

const sides=[-1,1],white=0xfffcf1,metal=0x3a4141,bronze=0x97754f,
  gold=0xe5bf84,brass=0xc9a979,oak=0x926043
// One trim atlas shared by the lane heads, the plate readers, the
// intercom and parcel cabinets. Keep the glowing portions off the stone.
export function entranceMaterials(textures){
  const print=sheet(1536,1536,c=>{
    const tile=(id,draw)=>{
      c.save();c.translate(id%3*512,Math.floor(id/3)*256)
      c.beginPath();c.rect(0,0,512,256);c.clip();draw();c.restore()
    }
    const fill=(t,x=0,y=0,w=512,h=256)=>{c.fillStyle=t;c.fillRect(x,y,w,h)}
    const disk=(x,y,r,c0)=>{c.fillStyle=c0;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
    tile(0,()=>{
      fill('#302e29')
      for(let i=0;i<5600;i++)fill(i%2?'#dbc9990b':'#00000017',rand(i)*512,rand(i,11)*256,rand(i,2)*12,2)
      c.shadowColor='#0a0502';c.shadowBlur=5;c.shadowOffsetY=6
      label(c,'榆 林 新 苑',256,105,114,'#f2d59e',472,600)
      label(c,'Y U L I N    G A R D E N',256,198,28,'#e2c89c',445,500)
    })
    for(let i=0;i<2;i++)tile(1+i,()=>{
      fill('#142525');c.save();c.translate(31,0);c.scale(.71,1)
      disk(97,124,76,'#d9e5dd');disk(97,124,71,'#147657')
      label(c,'↑',97,110,116,'#fff',106);c.restore()
      label(c,i?'车库入口':'车辆出口',334,96,75,'#f6f4e6',301)
      label(c,i?'B2   /   ENTRANCE':'EXIT    /   东门',334,181,33,'#c5dbd3',285,500)
    })
    tile(3,()=>{
      fill('#292c2b')
      disk(256,128,118,'#fff');disk(256,128,112,'#c63228')
      fill('#fff',175,105,162,46)
    })
    tile(4,()=>{
      fill('#333634')
      for(const [x,t] of [[132,'10'],[380,'2.3m']]){
        disk(x,128,114,'#d22a1f');disk(x,128,93,'#fffff6')
        label(c,t,x,128,x===132?126:70,'#1e2521',172)
      }
      for(const i of [-1,1]){
        c.fillStyle='#222';c.beginPath();c.moveTo(358,128+i*92);c.lineTo(402,128+i*92)
        c.lineTo(380,128+i*48);c.fill()
      }
    })
    tile(5,()=>{
      fill('#263232')
      label(c,'物 业 服 务',256,78,80,'#ffe2ab',459)
      label(c,'访 客 请 登 记',256,185,55,'#eee2bf',439,500)
    })
    for(const side of [0,1])tile(side?12:6,()=>{
      fill('#30454b')
      for(let j=0;j<4;j++)for(let i=0;i<6;i++){
        const x=3+i*85,y=j*62+4
        fill(i===3&&!side?'#488b88':(i+j)%5?'#c6d2cc':'#b7c0bc',x,y,83,60)
        fill('#5b706e',x+67,y+22,9,15)
        label(c,String(side*24+i*4+j+1).padStart(2,'0'),x+15,y+14,11,'#244049')
      }
      if(side)return
      fill('#243437',258,66,83,122);fill('#55aeba',268,75,62,48)
      label(c,'扫码取件',299,139,13);fill('#080f0e',278,154,44,13)
    })
    tile(7,()=>{
      fill('#195b58');label(c,'智 能 快 递 柜',256,93,77)
      label(c,'24 小时自助取件',256,182,39,'#cfe4da')
    })
    for(const i of [0,1])tile(8+i,()=>{
      const tone=i?'#59f3a8':'#ff7745'
      fill('#141d1e');label(c,i?'请 通 行':'请 稍 候',256,77,96,tone,459)
      label(c,i?'一 车 一 杆':'车 牌 识 别',256,187,68,tone)
      for(let j=2;j<256;j+=6)fill('#15131470',0,j,512,2)
    })
    tile(10,()=>{
      fill('#262b2a');stroke(c,12,7,488,242,32,'#10191b','#727d78',4)
      for(const s of [-1,1])for(let i=0;i<6;i++)disk(257+s*(146+i%2*49),67+Math.floor(i/2)*58,18,'#c2cdc1')
      for(const [r,col] of [[113,'#565c5c'],[100,'#1a2020'],[70,'#314655'],[57,'#050e12']])disk(256,128,r,col)
      disk(236,97,16,'#dce2dd')
    })
    tile(13,()=>{
      const image=textures.fixtures,w=image.width/2,h=image.height/2
      c.drawImage(image,w+3,h+3,w-6,h-6,0,0,512,256)
    })
    tile(11,()=>{
      fill('#263130');label(c,'人行通道',256,85,88,'#f4dfb4')
      label(c,'门禁刷卡',256,189,48)
    })
    tile(15,()=>{
      fill('#213637')
      fill('#c3a675',0,10,512,4)
      fill('#c3a675',0,242,512,4)
      label(c,'长 青 广 场',256,99,87,'#faedd3',454)
      label(c,'东 入 口    /    EAST',256,193,41,'#d6c199',383,500)
    })
    // Reuse the lightbox sheet for the parking totems. Three colours
    // identify the sites, the second digit identifies an 18-space zone.
    for(let i=0;i<2;i++)tile(16+i,()=>{
      for(let j=0;j<6;j++){
        c.save();c.translate(j%3*512/3,Math.floor(j/3)*128)
        const k=i*6+j,group=Math.floor(k/4)
        const hue=['#07566a','#316049','#6c4e3e'][group]
        fill(hue,0,0,512/3,128)
        fill('#e9e8dd',0,91,512/3,37)
        fill('#f2efe1',13,28,41,42)
        label(c,'P',34,49,35,hue,39)
        label(c,String.fromCharCode(65+group)+(k%4+1),110,48,69,'#fffdef',94)
        label(c,['长青广场','滨河公园','榆林新苑'][group],85,109,23,hue,132)
        c.restore()
      }
    })
    tile(14,()=>{
      fill('#1e454b');fill('#b5cfc3',12,12,488,232);fill('#1e454b',17,17,478,222)
      label(c,'访 客 登 记',256,89,79,'#f8f4df',430)
      label(c,'请出示有效证件',256,187,45,'#dce5d9')
    })
  })
  const ink=tex(print)
  return {
    yardDoor:new T.MeshLambertMaterial({map:tex(textures.courtyard,false,8),vertexColors:true,side:T.DoubleSide}),
    entryShade:new T.MeshBasicMaterial({side:T.DoubleSide,depthWrite:false,transparent:true,map:tex(sheet(128,128,c=>{
      const a=c.createImageData(128,128)
      for(let j=0;j<128;j++)for(let i=0;i<128;i++){
        const f=Math.max(Math.abs(i-63.5),Math.abs(j-63.5))/64
        a.data[4*(j*128+i)+3]=183*Math.pow(Math.min(1,(1-f)*2.8),1.65)
      }
      c.putImageData(a,0,0)
    }))}),
    entryPrint:new T.MeshLambertMaterial({map:ink,vertexColors:true,side:T.DoubleSide,
      emissive:0xffffff,emissiveMap:ink})
  }
}

const box=(b,x,y,z,w,h,d,color,id='enamel')=>b.cuboid({x,y,z,yaw:0},w,h,d,color,id)
const face=(b,x,y,z,yaw,w,h,i)=>b.plane('entryPrint',{x,y,z,yaw},w,h,white,0,cell(i,3,6,.002))
const front=(b,x,y,z,dir,w,h,i)=>face(b,x,y,z,dir*Math.PI/2,w,h,i)
function cylinder(b,x,y,z,r,h,c,id='metal'){
  const point=(i,t)=>[x+Math.cos(i*Math.PI/6)*r,t,z+Math.sin(i*Math.PI/6)*r]
  for(let i=0;i<12;i++){
    b.quad(id,point(i+1,y),point(i,y),point(i,y+h),point(i+1,y+h),c)
    b.quad(id,[x,y+h,z],point(i+1,y+h),point(i,y+h),[x,y+h,z],c)
  }
}
function portico(b){
  const part=(...args)=>box(b,...args)
  for(const x of [99.12,104.88])for(const sign of sides){
    const z=sign*4.43
    part(x,2.13,z,.5,4.26,.54,0x574a40,'stone')
    part(x,.41,z,.64,.81,.67,metal,'stone')
    for(const y of [.81,3.94,4.02])part(x,y,z,.58,.046,.61,brass,'metal')
    for(let j=-2;j<=2;j++)part(x+Math.sign(x-102)*.267,2.39,z+.092*j,.045,3.07,.037,bronze,'metal')
    const u=x+Math.sign(x-102)*.62,v=sign*4.16
    cylinder(b,u,.12,v,.087,.78,0x777d7a)
    cylinder(b,u,.12,v,.126,.05,metal)
    for(const h of [.59,.74])cylinder(b,u,h,v,.09,.06,0xb13924,'foil')
  }
  // Dedicated batch so the overhead camera can see under the canopy.
  const roof=new Batch(b.m)
  const cap=(x,y,z,w,h,d,c,id)=>box(roof,x,y,z,w,h,d,c,id)
  // Bound the opaque roof layers for reflections. The signs hanging
  // below them and the ramp behind them are separate occluders.
  const cover=new T.Box3()
  roof.root.userData.reflectionCovers=[cover]
  function layer(x,y,z,w,h,d,c,id){
    cover.expandByPoint(new T.Vector3(x-w/2,y-h/2,z-d/2))
    cover.expandByPoint(new T.Vector3(x+w/2,y+h/2,z+d/2))
    cap(x,y,z,w,h,d,c,id)
  }
  layer(102,4.58,0,7.28,.87,14.84,metal,'stone')
  layer(shelter.x,5.045,shelter.z,shelter.length,.086,15.12,bronze,'metal')
  layer(102,5.12,0,7.28,.092,14.88,metal)
  layer(102,4.15,0,7.43,.088,15.06,0x372f26)
  layer(102,4.09,0,7.2,.046,14.65,0x463529,'teak')
  for(let j=-19;j<=19;j++)layer(102+j*.184,4.066,0,.161,.04,14.67,[0x9a6a48,0xa57251,0x935e3b,0x956544,0x8b5736][(j+20)%5],'teak')
  for(const dir of sides){
    const x=gateX-dir*3.66
    cap(x,4.62,0,.085,.83,14.91,0x342f29)
    for(let j=-8;j<=8;j++)cap(x-dir*.05,4.62,j*.863,.03,.824,.019,0x191a19,'rubber')
    cap(x-dir*.089,4.62,0,.11,.87,3.44,0x302e29)
    front(roof,x-dir*.15,4.62,0,dir,3.28,.86,0)
    cap(x-dir*.06,4.2,0,.04,.033,14.9,gold,'lamps')
    for(const s of sides){
      const sx=gateX,z=s*dir*1.88
      if(s>0)for(const q of [-.54,.54])cap(sx,3.91,z+q,.061,.27,.07,metal)
      if(s>0)cap(sx,shelter.signY,z,.16,shelter.signHeight,1.76,0x323536)
      front(roof,sx-dir*.083,shelter.signY,z,dir,s<0?1.18:1.64,.59,s<0?3:dir>0?1:2)
      cap(102,4.026,s*dir*3.57,6.53,.072,.092,0xfeeab3,'lamps')
      for(let j=0;j<4;j++)cap(99.6+j*1.6,4.01,s*dir*1.7,.212,.06,.19,0xffedc8,'lamps')
    }
    // The lane indicators share one housing, with a printed face on each side.
    front(roof,x-dir*.081,4.63,dir*5.63,dir,1.55,.72,4)
    for(const z of [4.42,-4.42])cap(x+.87*dir,4.16,z,.86,.17,1.24,bronze)
    cap(102,4.21,dir*4.42,6.29,.33,.48,0x674831)
  }
  aboveRamp(roof)
  for(const _ of roof.bake()){}
  limitStreetRanges(roof.root)
  b.root.add(roof.root)
  return roof.root
}

function reception(b){
  const {x,z,w,l}=booth
  const part=(...args)=>box(b,...args)
  part(x,.146,z,w,.062,l,0x716457)
  for(const dir of sides){
    part(x+dir*(w/2-.06),.50,z,.12,.78,l,0xa7a293,'stone')
    part(x,.50,z+dir*(l/2-.06),w,.78,.12,0xa7a293,'stone')
  }
  part(x,.24,z,w+.07,.24,l+.06,metal)
  part(x-.93,.61,z,.518,.061,.53,0x313b39,'cloth')
  part(x-.93,.47,z,.071,.35,.072,metal)
  part(x,.89,z,w+.11,.092,l+.12,0x474b49)
  // The glazing remains transparent from the driveway. Keep the desk,
  // chair, monitor, register and rear wall visible through it.
  part(x,1.74,z+l/2-.055,w,1.91,.11,0xc5bca7,'pave')
  part(x,2.72,z,w+.17,.31,l+.2,metal)
  part(x,2.91,z,w+.49,.135,l+.47,bronze)
  part(x,3.034,z,w+.38,.136,l+.36,metal)
  part(x,2.54,z,1.28,.051,.32,0xffedc6,'lamps')
  for(const dir of sides){
    const end=x-dir*w/2
    part(end,1.72,z,.028,1.6,l,white,'entryGlass')
    for(let j=-1;j<2;j++)part(end,1.72,z+j*(l/2-.04),.085,1.73,.075,metal)
    for(const y of [1.09,2.32])part(end,y,z,.084,.046,l,metal)
    part(end-dir*.052,1.67,z+.65,.086,.71,1.12,metal)
    front(b,end-dir*.098,1.67,z+.65,dir,1.06,.65,5)
    for(let j=0;j<8;j++)part(end-dir*.038,.58,z+.14*j,.051,.54,.082,oak,'teak')
  }
  const v=z-l/2
  part(x,1.74,v,w,.01+1.64,.022,white,'entryGlass')
  for(let i=1;i<5;i++)part(x-2.18+w*i/5,1.75,v,.059,1.75,.081,metal)
  for(const y of [1.07,1.15,2.26])part(x,y,v,w,.042,.086,metal)
  part(x,1.04,v+.42,3.91,.056,.72,0xae865d,'teak')
  part(x-.49,1.17,v+.45,.083,.29,.092,metal)
  part(x-.49,1.42,v+.45,.64,.399,.058,0x252e2d,'plastic')
  part(x-.49,1.42,v+.413,.31,.13,.026,0x151d1e,'plastic')
  part(x+.56,1.13,v+.53,.44,.109,.34,white)
  part(x-.87,.945,z+.34,.559,.68,.159,0x343637,'cloth')
  // Small fittings seen through the service window.
  for(let i=0;i<13;i++)part(x-.747+i*.042,1.556,v+.418,.026,.036,.014,0x161b1a,'rubber')
  part(x-.49,1.084,v+.458,.272,.028,.143,0x252e2d,'metal')
  part(x+.56,1.083,v+.54,.497,.038,.372,0x31454a,'plastic')
  part(x+.045,1.205,v+.48,.126,.27,.129,0x474743,'plastic')
  for(let i=0;i<3;i++)part(x+.007+i*.037,1.335,v+.485,.014,.153,.014,i?0x173658:0xac3523,'plastic')
  // A few deliveries awaiting collection inside the booth. Stack from
  // the actual desk surface so none intrude on the public walkway.
  function parcel(dx,dz,base,w,h,d,tone){
    const u=x+dx,t=v+dz
    part(u,base+h/2,t,w,h,d,tone,'cloth')
    part(u,base+h+.002,t,w+.003,.004,.055,0x926237,'plastic')
    part(u-w*.5-.002,base+h-.048,t,.004,.103,.055,0x926237,'plastic')
    part(u-w*.5-.004,base+h*.47,t+.096,.006,.082,.113,0xe4ddce)
    for(let i=0;i<5;i++)part(u-w*.5-.008,base+h*.47,t+.066+i*.011,.003,.054,.005,0x434041)
    // The service-window face comes into view as the barrier rises.
    const z=t-d*.5
    part(u-.074,base+h*.5,z-.003,.067,h,.006,0x987343,'plastic')
    part(u+.067,base+h*.554,z-.005,.174,.101,.006,0xeae5d5)
    for(let j=0;j<3;j++)part(u+.049,base+h*.554+.027*j-.021,z-.01,.108-j*.022,.011,.004,0x464748)
  }
  parcel(-1.555,.437,1.068,.59,.324,.509,0xb69060)
  parcel(-1.61,.453,1.396,.417,.187,.347,0xd4b183)
  parcel(1.479,.412,1.068,.693,.192,.43,0xb29568)
  // A small two-sided visitor notice below the sliding service window.
  part(x-1.211,1.46,v-.041,.811,.416,.048,metal)
  face(b,x-1.211,1.46,v-.07,Math.PI,.776,.384,14)
  for(const u of [-1.537,-.885])part(x+u,1.715,v-.019,.022,1.12,.027,bronze)
  b.plane('blockPhoto',{x:x+.4,y:1.76,z:z+1.2,yaw:Math.PI},1.58,.85,white,0,photoUV('notice'))
  part(x+1.52,1.73,z+.75,.7,1.56,.81,0x7e8885)
  for(let j=0;j<4;j++){
    const h=1.16+.345*j
    part(x+1.52,h,z+.32,.59,.292,.034,0xafb5ac)
    part(x+1.52,h+.058,z+.292,.174,.046,.031,0x343c42,'rubber')
    part(x+1.52,h+.069,z+.269,.192,.028,.064,0x919893,'metal')
    part(x+1.52,h-.056,z+.291,.14,.053,.021,0xe1dfc7,'plastic')
  }
  // Individual opening in the pedestrian fence and a parcel kiosk set
  // back far enough for a person carrying a package to pass.
  for(const v of [-4.49,-6.13]){
    part(x,.75,v,.42,1.31,.39,metal)
    part(x,1.39,v,.46,.06,.43,bronze)
    part(x,1.58,v,.19,.312,.213,0x242628)
    for(const s of sides)part(x+s*.1,1.62,v,.036,.054,.18,0x74d8c0,'lamps')
  }
  for(const h of [.29,1.61,1.86])part(x,h,-7.7,.105,.079,2.84,metal)
  for(let i=0;i<18;i++)part(x,.995,-6.34-i*.16,.095,1.74,.037,metal)
  part(x,1.59,-7.25,.17,.64,1.22,metal)
  for(const d of sides)front(b,x-d*.089,1.59,-7.25,d,1.14,.55,11)
  const k=lockers
  part(k.x,1.12,k.z,k.w,2,k.l,0x536060)
  part(k.x,2.21,k.z+.04,k.w+.17,.18,.88,metal)
  part(k.x,2,k.z+.27,k.w,.267,.116,0x286661)
  face(b,k.x,2,k.z+.335,0,1.42,.24,7)
  for(const d of sides)face(b,k.x+d*1.055,1.038,k.z+.31,0,2.107,1.6,d>0?12:6)
  // Thin folded lips follow the exact 6 by 4 pattern on each bank.
  const K=(u,h,depth,w,y,l,c,id)=>part(k.x+u,h,k.z+depth,w,y,l,c,id)
  K(0,.19,.302,4.2,.159,.075,0x1c292e,'rubber')
  for(const d of sides){
    const centre=d*1.055
    for(let j=0;j<7;j++)K(centre+(j-3)*.351,1.038,.315,.009,1.61,.014,0x45524e,'metal')
    for(let j=0;j<5;j++)K(centre,.238+j*.4,.315,2.107,.012,.018,0x506359,'metal')
    for(let i=0;i<6;i++)for(let j=0;j<4;j++){
      if(d<0&&i===3)continue
      const u=centre+(i-2.147)*.351,y=1.645-j*.389
      K(u,y,.321,.036,.092,.017,0x253531,'rubber')
      K(u+.011,y,.336,.016,.083,.018,0x9ca7a2,'metal')
    }
  }
  K(-.88,1.052,.344,.341,.783,.064,0x233033,'plastic')
  K(-.88,1.21,.383,.276,.293,.022,0x0c171b,'rubber')
  K(-.88,1.21,.397,.253,.269,.012,0x4694a2,'lamps')
  for(let j=0;j<3;j++)K(-.915,1.283-j*.04,.405,.115,.015,.005,0xd3e6de,'lamps')
  K(-.88,.878,.392,.18,.074,.052,0x111a1b,'rubber')
  K(-.88,.887,.423,.136,.009,.012,0x69d3ac,'lamps')
  // Full-height service door faces the pedestrian pavement.
  const wall=z+l/2
  part(x-.82,1.303,wall+.048,1.012,2.36,.072,metal)
  part(x-.82,.55,wall+.092,.87,.73,.03,0x716550)
  part(x-.82,1.68,wall+.092,.87,1.392,.029,0x385057)
  for(const y of [.43,.59,.75])part(x-.82,y,wall+.115,.71,.047,.028,metal)
  part(x-1.136,1.226,wall+.15,.04,.31,.065,0xbdaf97)
  for(const d of [-1,1])part(x-.82+.44*d,1.27,wall+.099,.049,2.189,.036,bronze)
  part(102.94,.694,7.22,.913,.637,.424,0xcccac1)
  for(const d of sides)part(102.94+d*.32,.242,7.22,.11,.281,.413,metal)
  face(b,102.94,.702,7.436,0,.866,.549,13)
  part(x+1.621,1.541,wall+.108,.063,2.19,.065,0xc4c4b9)
  part(x+1.793,1.534,wall+.08,.102,2.463,.102,metal)
  // Downward-looking cameras on the outer faces of the columns.
  for(const dir of sides){
    const u=x-dir*3.23
    part(u,3.08,4.11,.42,.063,.12,0xd4d4cc)
    cylinder(b,u,2.966,4.11,.134,.115,0xebeade)
    cylinder(b,u,2.89,4.11,.108,.087,0x343633)
    cylinder(b,u,2.853,4.11,.078,.058,0x181d1e)
  }
}
function lane(b,side){
  const x=gateX,z=side*3.53
  const part=(...args)=>box(b,...args)
  part(x,.53,z,.547,1.06,.406,0x374142)
  part(x,.63,z,.55,.73,.412,0xb6803b)
  part(x,1.074,z,.564,.162,.425,metal)
  part(x,.083,z,.58,.166,.446,0x262824)
  for(const d of sides)for(const h of [.34,.86])part(x+d*.279,h,z,.026,.05,.326,white)
  for(const d of sides){
    part(x+d*.275,.604,z,.008,.486,.33,0x7a4a22,'rubber')
    part(x+d*.282,.604,z,.014,.467,.313,0xb48242)
    for(let i=0;i<5;i++)part(x+d*.293,.486+.033*i,z,.014,.012,.197,0x574224,'rubber')
  }
  const cam=x-2.32*side
  part(cam,.907,0,.17,1.342,.2,metal)
  part(cam,.96,0,.21,.946,.215,0x65706c)
  part(cam,1.624,0,.436,.208,.31,0xe9e9e2)
  part(cam,1.749,0,.51,.039,.36,0x686f6b)
  front(b,cam-.22*side,1.625,0,side,.31,.178,10)
  part(cam,1.208,0,.212,.381,.514,0x2d3431)
  const status=[8,9].map(tile=>{
    const s=new Batch(b.m)
    front(s,cam-side*.109,1.22,0,side,.46,.272,tile)
    box(s,x,1.102,z,.573,.057,.429,tile===8?0xff4327:0x3beaa0,'lamps')
    for(const _ of s.bake()){}
    b.root.add(s.root)
    return s.root
  })
  const beam=new Batch(b.m)
  const bar=(u,y,w,h,c,id)=>box(beam,0,y,-side*u,.066,h,w,c,id)
  bar(boomLength/2,0,boomLength,.089,white)
  bar(boomLength/2,-.059,boomLength,.028,0x302f2e,'rubber')
  for(let i=0;i<7;i++)box(beam,0,0,-side*(.23+.422*i),.068,.091,.213,0xc0362c,'foil')
  box(beam,0,0,side*.044,.277,.18,.168,metal)
  for(const _ of beam.bake()){}
  beam.root.name=side===1?'出门道闸':'进门道闸'
  beam.root.position.set(x,1.035,side*hinge)
  b.root.add(beam.root)
  return g=>{
    beam.root.rotation.x=g.angle*side*travel
    const clear=g.angle>=.92&&g.wait>0
    status[0].visible=!clear;status[1].visible=clear
  }
}
function apron(b){
  const part=(...args)=>box(b,...args)
  function shade(x,z,w,d,h=.024){
    b.quad('entryShade',[x-w,h,z-d],[x+w,h,z-d],[x+w,h,z+d],[x-w,h,z+d])
  }
  shade(102,0,4.75,3.66,.023)
  shade(102,0,4.51,.46)
  shade(102,5.67,3.34,1.93,.135)
  shade(96.6,-7.35,2.83,.68,.135)
  for(const sign of sides){
    shade(102,3.455*sign,.51,.385)
    for(const d of sides)shade(102+2.88*d,4.43*sign,.62,.63,.137)
  }
  part(102,.124,0,7.03,.249,.427,0x7a7770,'stone')
  for(const side of sides){
    cylinder(b,102+side*3.51,0,0,.212,.25,0xffb936)
    for(const d of [-1,1]){
      const x=102+d*3.03
      for(let j=0;j<3;j++)part(x+j*.194*d,.139,side*.214,.195,.196,.014,j%2?0x232727:0xe4ad31)
    }
    const x=102-side*5.06,z=side*1.86
    for(const d of sides){
      part(x+d*.77,.015,z,.03,.009,2.21,0x383833)
      part(x,.015,z+d*1.1,1.57,.009,.032,0x383833)
    }
    part(x+.96*side,.018,z,.23,.008,2.925,white,'paint')
    const pt=(l,u)=>[x+side*(u-3.44),.019,z+side*l]
    b.quad('paint',pt(-.13,-1.54),pt(.13,-1.54),pt(.13,.5),pt(-.13,.5),white)
    b.quad('paint',pt(-.51,.24),pt(.51,.24),pt(.015,1.57),pt(-.015,1.57),white)
    for(let k=0;k<6;k++){
      const ax=gateDrain(side)
      b.quad('grate',[ax-.16,.014,side*k*.61],[ax+.16,.014,side*k*.61],
        [ax+.16,.014,side*(k+1)*.61],[ax-.16,.014,side*(k+1)*.61],white)
    }
  }
  // Yield at the local street, beyond the exit detector.
  for(let i=0;i<8;i++)part(121,.016,-3.09+.88*i,2.58,.009,.41,white,'paint')
  for(const x of [118.58,119])for(let j=0;j<4;j++)part(x,.018,.53+.824*j,.126,.008,.49,white,'paint')
}
export function entrance(parent,materials){
  const b=new Batch(materials)
  b.root.name='榆林新苑东门'
  const canopy=portico(b)
  reception(b);apron(b)
  const lanes=[lane(b,1),lane(b,-1)]
  for(const _ of b.bake()){}
  limitStreetRanges(b.root)
  parent.add(b.root)
  parent.userData.canopy=canopy
  return (state,p)=>{
    b.root.visible=Math.abs(p.x-gateX)<208&&Math.abs(p.z)<208
    if(b.root.visible)for(const [i,update] of lanes.entries())update(state.gates[i])
  }
}
