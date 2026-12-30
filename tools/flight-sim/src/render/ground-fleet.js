import {obstacle} from './ground-obstacles.js'
import * as T from 'three'
import {mesh} from './primitives.js'
import {structural,surfaceBatch} from './structures.js'
import {cladding,panel} from './airside.js'
import {decal} from './service-panels.js'

// Local X is the long axis, with the windscreen facing -X. Round off
// the corners of each pressed panel and inset its crown independently.
export function groundFleet(root,materials,parts,lit,shade,dusk,details){
  const sides=surfaceBatch(),wheels=[],tanks=[]
  const tire=0x202326,trim=0x42484a,glass=0x253543,white=0xdee0dd
  const facet=(a,b,c,d,col,tile=15,rev=false)=>details?.quad(a,b,c,d,col,decal(tile,rev,tile===12?Math.hypot(a[0]-b[0],a[2]-b[2])/(d[1]-a[1]):1))
  function vehicle(x,z,angle,type,paint=white,flatbedRail=0){
    const c=Math.cos(angle),s=Math.sin(angle)
    const p=(u,y,v)=>[x+c*u+s*v,y,z+c*v-s*u]
    const piece=(u,y,v,l,h,w,col,list=parts)=>list.push([...p(u,y,v),l,h,w,col,angle])
    const contact=(u,v,w,d)=>shade.push([x+c*u+s*v,z+c*v-s*u,w,d,angle])
    const bus=type==='bus',tug=type==='tug',fuel=type==='tanker',cart=type==='cart'
    const l=bus?12.4:fuel?9.3:tug?4.7:cart?3:6
    const w=bus?2.87:tug?2.37:cart?1.83:2.49
    const h=bus?3.16:tug?2.04:cart?1.68:2.84
    obstacle(root,'vehicle',x,z,l,w,cart?1.74:h,0,angle)
    // Fuel tank, cargo box and roof equipment rise above the cab.
    if(fuel||bus||type==='truck'){
      const u=fuel?1.23:bus?.5:1.26
      obstacle(root,'vehicle',x+c*u,z-s*u,fuel?6.3:bus?4.9:3.5,bus?1.85:w,fuel?4:bus?3.4:3.21,h,angle)
    }
    root.userData.barriers?.push([x,z,(Math.abs(c)*l+Math.abs(s)*w)/2,(Math.abs(s)*l+Math.abs(c)*w)/2])
    const r=cart?.284:tug?.399:.51
    // Keep both bus axles between doors, clear of their folding steps.
    const front=-l/2,back=l/2,axles=bus?[-2.39,2.44]:[-.31*l,.30*l]
    if(fuel)axles.push(.16*l)
    const sidePanel=(k,a,b,y,Y,v,tile,col=0xffffff)=>
      facet(p(a,y,k*v),p(b,y,k*v),p(b,Y,k*v),p(a,Y,k*v),col,tile,k<0)
    const endPanel=(u,v,y,Y,tile,col=0xffffff,lean=0)=>
      facet(p(u,y,-v),p(u,y,v),p(u+lean,Y,v),p(u+lean,Y,-v),col,tile,u>0)
    function shell(a,b,y,Y,v,corner,col,inset=0,lean=0){
      const points=(h,t,f)=>[
        [a+f+corner,-t],[b-corner,-t],[b,-t+corner],[b,t-corner],
        [b-corner,t],[a+f+corner,t],[a+f,t-corner],[a+f,-t+corner]
      ].map(([u,d])=>p(u,h,d))
      const lower=points(y,v,0),upper=points(Y,v-inset,lean)
      for(let i=0;i<8;i++){
        const j=(i+1)%8
        facet(lower[i],upper[i],upper[j],lower[j],col)
      }
      for(let i=1;i<7;i+=2)facet(upper[0],upper[i],upper[i+1],upper[i+2],col)
    }
    // The dark floor pan also participates in the baked planar shadow.
    contact(0,0,l*1.56,w*2.27)
    contact(0,0,l*1.31,w*1.73)
    piece(0,r+.065,0,l-.34,.31,w*.81,tire)
    const roof=bus?white:paint
    const cabEnd=bus?back:front+2.4
    if(cart){
      piece(0,.53,0,l,.28,w,paint)
      piece(0,.46,0,l+.04,.14,w+.04,trim)
      piece(front-.39,.31,0,.86,.082,.17,0x8d8772)
      piece(back+.11,.31,0,.31,.13,.24,trim)
      if(flatbedRail){
        for(const k of [-1,1])piece(k*1.46,.81,0,.08,.35,w,0xe4b333)
        piece(0,.8,.88*flatbedRail,2.9,.29,.07,trim)
      }else{
        shell(front,back,.61,1.59,w*.5,.075,paint)
        shell(front-.03,back+.03,1.59,1.74,w*.5+.033,.081,white,.092)
        for(const k of [-1,1]){
          sidePanel(k,-1.39,1.39,.647,1.58,w*.5+.021,9)
          piece(k*1.487,1.03,0,.036,.83,w-.26,0xa1a9a7)
          for(let j=0;j<4;j++)piece(k*1.51,.76+j*.185,0,.024,.052,w-.34,white)
          piece(k*1.45,.59,0,.136,.084,w+.05,0xe6ae47)
        }
        for(const u of [-1.39,0,1.39])piece(u,1.087,0,.068,1.1,w+.09,0x92928b)
      }
    }else{
      const shoulder=bus?1.119:tug?1.28:1.495,top=h-.135
      const lean=bus?.096:tug?.193:.238
      shell(front,back,.423,bus?shoulder:1.17,w/2-(bus?.032:0),.15,roof)
      if(!bus)shell(front,cabEnd,1.17,shoulder,w/2,.15,paint,.026)
      shell(front,cabEnd,shoulder,top,w/2-.042,.154,glass,.055,lean)
      shell(front+lean,cabEnd,top,h,w/2-.032,.18,roof,.092,.081)
      const pane=w/2-.205
      endPanel(front-.016,pane,shoulder,top,bus?4:0,0xffffff,lean)
      endPanel(cabEnd+.018,pane,shoulder+.047,top-.046,bus?5:6)
      for(const k of [-1,1]){
        const a=front+.146,b=a+lean,v=k*(w/2-.035)
        facet(p(a,shoulder,v),p(b,top,v-k*.058),p(b+.082,top,v-k*.058),p(a+.082,shoulder,v),roof)
        piece(front+.07,top-.23,k*(w/2+.068),.28,.44,.12,trim)
        piece(front+.198,top-.24,k*(w/2+.068),.064,.343,.133,0x86949c)
        piece(front+.167,top-.044,k*(w/2-.042),.174,.061,.364,trim)
        piece(front+.04,.765,k*w*.381,.15,.234,.408,0x273338)
        if(!dusk){
          const v=k*w*.381
          facet(p(front-.086,.687,v-.167),p(front-.086,.687,v+.167),p(front-.086,.847,v+.167),
            p(front-.086,.847,v-.167),0xffffff,decal(1,k<0))
        }
        piece(front-.055,.778,k*w*.381,.045,.154,.296,dusk?0xffeaca:0xc2ccd2,dusk?lit:parts)
        piece(front-.066,.786,k*w*.433,.03,.142,.048,0xec9421)
        piece(back-.024,.799,k*w*.38,.13,.368,.267,trim)
        for(let j=0;j<3;j++)piece(back+.05,.69+j*.11,k*w*.38,.058,.084,.217,
          [0x9d2619,0xcb341c,0xe08a25][j],dusk?lit:parts)
        if(bus){
          sides.quad(p(front+.18,.43,k*w*.5),p(back-.18,.43,k*w*.5),
            p(back-.18,3,k*w*.5),p(front+.18,3,k*w*.5),0xffffff,panel('bus'))
          for(const u of [-.318,0,.318]){
            piece(u*l,.433,k*(w/2+.028),1.39,.111,.129,trim)
            piece(u*l,.481,k*(w/2+.086),1.29,.029,.041,0xeaa835)
            if(dusk)piece(u*l,2.77,k*(w/2+.019),1.22,.05,.041,0xffe7a5,lit)
          }
          for(const end of [-1,1])piece(end*5.71,3.074,k*1.32,.24,.069,.05,0xf9ae40,dusk?lit:parts)
        }else{
          const v=k*(w/2-.032)
          facet(p(a+.08,shoulder,v),p(cabEnd-.191,shoulder,v),p(cabEnd-.191,top,v-k*.053),
            p(b+.08,top,v-k*.053),0xffffff,6)
          piece(cabEnd-.17,(shoulder+top)/2,v-k*.048,.146,top-shoulder,.125,paint)
          piece(cabEnd-.36,shoulder-.139,v,.283,.058,.119,trim)
          piece(front+2.19,.87,k*w/2,.031,.81,.023,trim)
          piece(front+1.21,.467,k*w/2,1.77,.084,.135,trim)
          sidePanel(k,front+.302,front+1.988,1.113,1.151,w/2+.008,15,0x707a80)
          if(tug)sidePanel(k,front+1.61,front+3.108,.592,.727,w/2+.022,12)
          else sidePanel(k,front+1.871,front+2.088,.53,1.038,w/2+.023,10)
        }
      }
      piece(front,.464,0,.178,.17,w-.221,trim)
      piece(back,.45,0,.142,.155,w-.24,trim)
      piece(front-.051,.613,0,.064,.124,.483,0xd4c59a)
      piece(back+.063,.719,0,.061,.13,.486,0xe4ad38)
      if(bus){
        piece(.5,h+.098,0,4.9,.235,1.85,0xadb3b6)
        for(let i=0;i<11;i++)piece(-1.64+i*.429,h+.226,0,.243,.033,1.62,0x788286)
        endPanel(front-.021,.644,.772,1.033,10)
        piece(0,3.027,0,11.97,.085,w+.034,0xbcc3c1)
        for(const k of [-1,1])piece(k*back,1.04,0,.054,.135,w-.291,0xe1a041)
      }else{
        endPanel(front-.02,.669,.746,shoulder-.102,10)
        piece(front+1.52,h+.021,0,.29,.068,.321,trim)
        piece(front+1.52,h+.136,0,.199,.166,.22,0xef9c21,lit)
        if(tug){
          shell(.04,back-.12,1.17,1.319,w*.48,.16,paint,.074)
          facet(p(.301,1.33,-.83),p(1.88,1.33,-.83),p(1.88,1.33,.83),p(.301,1.33,.83),0xffffff,10)
          for(const k of [-1,1]){
            sidePanel(k,.16,.79,.61,1.098,w/2+.022,10)
            piece(.82,1.12,k*w/2,2.61,.077,.053,0xe29727)
          }
          endPanel(back+.027,.869,.974,1.152,12)
          piece(back+.198,.37,0,.46,.207,.252,trim)
          piece(back+.378,.49,0,.099,.341,.102,0xb3a293)
          endPanel(front-.112,.938,.411,.55,12)
        }else if(fuel){
          tanks.push([...p(1.23,2.405,0),1.241,6.3,1.241,0xe2e0d9,angle])
          for(const u of [-1.61,-.12,2.52,4.13])tanks.push([...p(u,2.405,0),1.26,.11,1.26,0x949e9c,angle])
          piece(1.21,3.71,0,5.61,.15,.85,0x9d9d97)
          for(const k of [-1,1]){
            piece(4.458,2.42,.31*k,.064,2.83,.066,trim)
            piece(4.392,2.409,.789*k,.063,.719,.539,0xa08b5b)
            piece(4.442,2.41,.783*k,.077,.644,.498,0xd5a635)
            if(k===1)piece(4.439,1.19,0,.183,.239,1.92,trim)
            piece(1.24,3.986,.4*k,5.78,.044,.044,trim)
            for(const u of [-1.51,.26,2.09,4.01])piece(u,3.842,.4*k,.044,.33,.044,trim)
            sidePanel(k,-1.46,4.01,2.281,2.478,1.272,15,0xa2442e)
            sidePanel(k,.36,1.91,1.914,2.94,1.316,11)
            sidePanel(k,-.611,1.071,.481,1.211,1.301,3)
            piece(-.002,.324,k*.993,2.24,.086,.064,0x8b918b)
            piece(3.854,.378,k*1.09,.134,.51,.306,trim)
          }
          for(let i=0;i<8;i++)piece(4.47,1.271+i*.345,0,.065,.054,.66,0xacaeac)
          piece(.23,.87,0,1.81,.899,w+.073,trim)
          endPanel(back+.014,.727,.841,1.121,12)
        }else{
          const u=cabEnd+.119
          piece((u+back)/2,2.179,0,back-u,1.99,w,0xc6cfce)
          endPanel(back+.015,w/2-.052,1.215,3.119,8)
          for(const k of [-1,1]){
            sidePanel(k,u+.031,back-.054,1.202,3.151,w/2+.016,7)
            piece(back+.033,2.144,k*.689,.093,1.757,.036,0x858981)
            piece(back+.05,1.665,k*.617,.111,.05,.231,trim)
          }
          for(const x of [u,back-.029])piece(x,2.164,0,.044,2.019,w+.082,0x929fa2)
          piece((u+back)/2,3.172,0,back-u+.037,.071,w+.079,0xafb3af)
          endPanel(back+.018,.724,.893,1.115,12)
        }
      }
    }
    for(const k of [-1,1])for(const u of axles){
      const v=k*(w*.5-.092)
      wheels.push([...p(u,r,v),r*1.026,r,.36,tire,angle])
      rim(p,u,r,v+k*.181,r,k)
      contact(u,v,r*2.66,.889)
      contact(u,v,r*1.54,.64)
      if(cart)continue
      const arch=(i,d)=>p(u+Math.cos(i*Math.PI/10)*r*d,r+Math.sin(i*Math.PI/10)*r*d,v+k*.12)
      for(let i=0;i<10;i++)facet(arch(i,1),arch(i,1.208),arch(i+1,1.208),arch(i+1,1),trim)
    }
  }
  function rim(p,u,y,v,r,k){
    const edge=i=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]
    for(let i=0;i<16;i+=2){
      const [a,b]=edge(i),[c,d]=edge(i+1),[e,f]=edge(i+2)
      const at=(x,h)=>p(u+x*.6*r,y+h*.6*r,v+k*.016)
      const uv=(x,h)=>[.625+.119*x,.125+.119*h]
      details?.quad(at(a,b),at(c,d),at(e,f),at(0,0),0xffffff,[...uv(a,b),...uv(c,d),...uv(e,f),...uv(0,0)])
    }
  }
  function finish(){
    const obj=new T.Object3D()
    for(const [list,sideways] of [[wheels,true],[tanks,false]]){
      if(!list.length)continue
      const geo=sideways?new T.CylinderGeometry(1,1,1,24,3):new T.LatheGeometry(
        [[0,-.5],[.68,-.49],[.94,-.473],[1,-.45],[1,.45],[.94,.473],[.68,.49],[0,.5]]
          .map(([r,y])=>new T.Vector2(r,y)),32)
      if(sideways){
        const pos=geo.attributes.position
        for(let i=0;i<pos.count;i++){
          if(Math.abs(pos.getY(i))>.4){
            pos.setX(i,pos.getX(i)*.902)
            pos.setZ(i,pos.getZ(i)*.902)
          }else pos.setY(i,pos.getY(i)*2.13)
        }
        geo.computeVertexNormals()
        geo.rotateX(Math.PI/2)
      }else geo.rotateZ(Math.PI/2)
      const batch=new T.InstancedMesh(geo,new T.MeshStandardMaterial({roughness:sideways?.74:.42,metalness:sideways?.06:.24}),list.length)
      list.forEach(([x,y,z,w,h,d,tint,yaw],i)=>{
        obj.position.set(x,y,z)
        obj.rotation.y=yaw
        obj.scale.set(sideways?w:h,sideways?h:w,d)
        obj.updateMatrix()
        batch.setMatrixAt(i,obj.matrix)
        batch.setColorAt(i,new T.Color(tint))
      })
      root.add(structural(batch))
    }
    structural(mesh(root,sides.geometry(),cladding(materials.operations,.34,.1,dusk?.42:0)))
  }
  function wheel(x,z,yaw,r){
    wheels.push([x,r,z,r,r,.64,tire,yaw])
    for(const k of [-1,1])rim((u,y,v)=>[x+u*Math.cos(yaw)+v*Math.sin(yaw),y,z+v*Math.cos(yaw)-u*Math.sin(yaw)],0,r,k*.32,r,k)
    shade.push([x,z,1.82,1.62,yaw])
  }
  return {vehicle,wheel,finish}
}
