import * as T from 'three'
import {mesh} from './primitives.js'
import {structural,surfaceBatch} from './structures.js'
import {cladding,panel} from './airside.js'

// Local X is the long axis and the windscreen faces -X. Cars, ramp buses,
// tankers and tugs share their wheel, glass and sheet-metal batches.
export function groundFleet(root,materials,parts,lit,shade,dusk){
  const sides=surfaceBatch(),wheels=[],tanks=[]
  const tire=0x202326,trim=0x42484a,glass=0x253543,white=0xdee0dd
  function vehicle(x,z,angle,type,paint=white){
    const c=Math.cos(angle),s=Math.sin(angle)
    const p=(u,y,v)=>[x+c*u+s*v,y,z+c*v-s*u]
    const piece=(u,y,v,l,h,w,col,list=parts)=>list.push([...p(u,y,v),l,h,w,col,angle])
    const contact=(u,v,w,d)=>shade.push([x+c*u+s*v,z+c*v-s*u,w,d,angle])
    const bus=type==='bus',tug=type==='tug',fuel=type==='tanker',cart=type==='cart'
    const l=bus?12.4:fuel?9.3:tug?4.7:cart?3:6
    const w=bus?2.87:tug?2.37:cart?1.83:2.49
    const h=bus?3.16:tug?1.92:cart?1.68:2.84
    root.userData.barriers?.push([x,z,(Math.abs(c)*l+Math.abs(s)*w)/2,(Math.abs(s)*l+Math.abs(c)*w)/2])
    const r=cart?.284:tug?.399:.51
    const front=-l/2,back=l/2,axles=[-.31*l,.30*l]
    if(fuel)axles.push(.16*l)
    contact(0,0,l*1.66,w*2.35)
    contact(0,0,l*1.37,w*1.82)
    contact(0,0,l*1.15,w*1.61)
    piece(0,r,0,l-.17,.34,w*.81,tire)
    if(bus){
      piece(0,1.71,0,l-.39,2.56,w-.04,white)
      piece(0,h-.16,0,l-.54,.31,w-.23,white)
      piece(.5,h+.083,0,4.9,.34,1.85,0xadb3b6)
      for(const k of [-1,1]){
        sides.quad(p(front+.18,.43,k*w*.5),p(back-.18,.43,k*w*.5),
          p(back-.18,3,k*w*.5),p(front+.18,3,k*w*.5),paint,panel('bus'))
        piece(back*k-.04*k,1.94,0,.14,1.87,w-.28,glass)
        piece(back*k-.04*k,.77,0,.21,.73,w-.13,white)
        piece(back*k-.09*k,2.91,0,.21,.21,w-.22,white)
        piece(back*k-.06*k,1.1,0,.29,.15,w-.24,0xca8f36)
        for(const end of [-1,1]){
          piece((back+.057)*end,1.96,k*.592,.061,1.29,1.12,0x455966)
          piece((back+.095)*end,.46,0,.25,.17,w*.94,trim)
          piece((back+.115)*end,.82,k*1.09,.15,.22,.33,end>0?0xaa3021:0xf5df9a)
          piece((back+.123)*end,.73,0,.17,.17,.44,0xb8ab86)
          piece((back+.114)*end,2.75,0,.166,.22,.97,0x242c30)
        }
        piece(front-.1,2.35,k*(w/2+.05),.26,.51,.17,trim)
        piece(front+.13,2.61,k*(w/2-.05),.62,.097,.31,trim)
      }
    }else if(cart){
      piece(0,1,0,l,1.29,w,paint)
      piece(0,h,0,l+.02,.11,w+.06,white)
      piece(0,.52,0,l+.04,.18,w+.04,trim)
      piece(front-.33,.31,0,.74,.097,.21,0x8d8772)
      for(const u of [-.44,0,.44])piece(u*l,1,0,.068,1.29,w+.06,0x92928b)
    }else{
      piece(0,.84,0,l,.76,w,paint)
      const cx=front+1.25
      piece(cx,1.27,0,2.29,tug?.45:.72,w,paint)
      piece(cx+.05,(1.32+h)/2,0,2.05,h-1.32,w-.08,glass)
      piece(cx+.1,h,0,2.19,.19,w-.07,paint)
      piece(cx+.16,h+.2,0,.21,.21,.43,0xf19522,lit)
      piece(front,1.03,0,.125,.48,1.04,trim)
      for(const k of [-1,1]){
        piece(cx+k*.96,(1.38+h)/2,0,.117,h-1.38,w,paint)
        piece(cx-.96,h-.39,k*w*.52,.15,.32,.22,trim)
      }
      if(fuel){
        tanks.push([...p(1.23,2.39,0),1.26,6.3,1.26,0xe2e0d9,angle])
        for(const u of [-1.65,-.12,2.52,4.17])tanks.push([...p(u,2.39,0),1.286,.13,1.286,0x949e9c,angle])
        piece(1.21,2.36,0,6.24,.23,2.56,0xa54d36)
        piece(1.21,3.71,0,5.61,.19,.85,0x9d9d97)
      }else if(!tug){
        piece(1.23,2,0,l-2.61,2.31,w,0xd2d4d2)
        for(const u of [.13,1.5,2.83])piece(u,2,0,.073,2.32,w+.08,0xa4a7a3)
      }
    }
    for(const k of [-1,1]){
      for(const u of axles){
        const v=k*(w*.5-.135)
        wheels.push([...p(u,r,v),r*1.03,r*1.03,.39,tire,angle],
          [...p(u,r,v+k*.2),r*.54,r*.54,.06,0xb2b4af,angle],
          [...p(u,r,v+k*.24),r*.23,r*.23,.07,trim,angle])
        contact(u,v,r*3.5,1.1)
      }
      if(!cart){
        piece(front-.016,.77,k*w*.36,.143,.21,.39,dusk?0xffebbb:0xc5cccd,dusk?lit:parts)
        piece(back,.74,k*w*.38,.108,.33,.19,0xa11e13,dusk?lit:parts)
      }
    }
    piece(front-.017,.47,0,.16,.19,w*.92,trim)
  }
  function finish(){
    const obj=new T.Object3D()
    for(const [list,sideways] of [[wheels,true],[tanks,false]]){
      if(!list.length)continue
      const geo=new T.CylinderGeometry(1,1,1,14)
      if(sideways)geo.rotateX(Math.PI/2)
      else geo.rotateZ(Math.PI/2)
      const batch=new T.InstancedMesh(geo,new T.MeshStandardMaterial({roughness:.57,metalness:.12}),list.length)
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
    structural(mesh(root,sides.geometry(),cladding(materials.operations,.34,.1,dusk?.24:0)))
  }
  function wheel(x,z,yaw,r){
    wheels.push([x,r,z,r,r,.64,tire,yaw],[x,r,z,r*.45,r*.45,.69,0x9c9d99,yaw])
    shade.push([x,z,2.18,1.81,yaw])
  }
  return {vehicle,wheel,finish}
}
