import * as T from 'three'
import {elevation} from './city.js'
import facadeUrl from '../../assets/terminal.webp'
import {boxes,mesh,randomSequence} from './primitives.js'
import {apronShadow,gateEquipment,pools} from './apron.js'
import {structural,surfaceBatch,tubing} from './structures.js'

import {controlTower} from './tower.js'
import {cladding,curtainWall,panel} from './airside.js'

import {firstHall} from '../sim/walk.js'

export function concourse(root,region,side,dusk,bulbs,materials) {
  const rand=randomSequence(412)
  const barriers=root.userData.barriers=[]
  barriers.push([side*241,-firstHall(region)-338,29,30])
  const solids=[],beams=[],lights=[],shade=[],glow=[]
  const roof=surfaceBatch(),wall=surfaceBatch(),panels=surfaceBatch()
  const shadow=apronShadow(root,region,side,dusk)
  const gates=gateEquipment(root,rand,dusk,shadow,region,side,materials)
  const wallTexture=new T.TextureLoader().load(facadeUrl)
  wallTexture.colorSpace=T.SRGBColorSpace
  wallTexture.wrapS=T.RepeatWrapping
  wallTexture.anisotropy=8
  const steel=0x94a1ac,white=0xbec5c6,soffit=0x6b7880

  // Local u follows the line of gates, v runs through the hall. Barrel
  // vaults turn ninety degrees at the head of each satellite concourse.
  function hall(d,s,count,bay,depth,base,rise,endOn=false,bridge=true) {
    const p=(u,y,v)=>[side*(d+(endOn?u:v)),y,-s-(endOn?v:u)]
    const [cx,,cz]=p(bay*count/2,0,depth/2)
    barriers.push([cx,cz,(endOn?count*bay:depth)/2,(endOn?depth:count*bay)/2])
    shade.push([cx,cz,(endOn?count*bay:depth)+76,(endOn?depth:count*bay)+96])
    const steps=12
    const level=t=>base+rise*4*t*(1-t)
    const beam=(a,b,w,color=steel)=>beams.push([a,b,w,color])
    for(let i=0;i<count;i++) {
      const x=i*bay
      const col=[0xdbe0e5,0xfffdfa,0xe6e7e5,0xf0f2ef][i%4]
      const glazing=[0xc2d0d3,0xf5f6f3,0xc6c4bf,0xc3c3c1,0xe2dacf][i%5]
      const sections=Math.ceil(depth/22)
      for(let j=0;j<steps;j++){
        const t=j/steps,t2=(j+1)/steps
        const l=x+t*bay,r=x+t2*bay,h=level(t),h2=level(t2)
        const top=j===5||j===6
        const a=p(l,h,-9),b=p(r,h2,-9),c=p(r,h2,depth+6),e=p(l,h,depth+6)
        for(let band=0;band<sections;band++){
          const start=-9+(depth+15)*band/sections,stop=-9+(depth+15)*(band+1)/sections
          const u=(j%3)/3
          panels.quad(p(l,h,start),p(r,h2,start),p(r,h2,stop),p(l,h,stop),
            top?0x829eac:col,panel('roof',u,0,u+1/3,1))
          if(top)beam(p(l,h+.14,start),p(r,h2+.14,start),.24,white)
        }
        shadow?.quad(a,b,c,e)
        if(j%3===0||j===5||j===7)beam(a,e,j===0?.86:.42,top?soffit:white)
        for(const back of [false,true]){
          const v=back?depth:0,lip=back?depth+6:-9
          // Keep the mullions and floor heights aligned under the curved roof.
          wall.quad(p(l,0,v),p(r,0,v),p(r,h2,v),p(l,h,v),glazing,
            [t,0,t2,0,t2,h2/(base+rise),t,h/(base+rise)])
          roof.quad(p(l,h,lip),p(r,h2,lip),p(r,h2-1.16,lip),p(l,h-1.16,lip),white)
          roof.quad(p(l,h-1.16,lip),p(r,h2-1.16,lip),p(r,h2-1.16,v),p(l,h-1.16,v),soffit)
          if(!back) {
            beam(p(l,h-.28,-9.12),p(r,h2-.28,-9.12),.17,0xa4a9ae)
            beam(p(l,h-1.12,-9.13),p(r,h2-1.12,-9.13),.21,0x6d767c)
            beam(p(l,h-1.24,-8.91),p(l,h-1.24,0),.26,0x80888e)
            beam(p(l,h-2.95,-6.7),p(r,h2-2.95,-6.7),.32)
            beam(p(l,h-2.95,-6.7),p(r,h2-.88,-7.1),.24)
          }
        }
      }
      for(let j=0;j<=4;j++){
        const a=x+j*bay/4,top=level(j/4)-2.8
        const [px,,pz]=p(a,0,-3.5)
        barriers.push([px,pz,.345,.345])
        beam(p(a,.16,-3.5),p(a,top*.64,-3.5),.58,white)
        beam(p(a,1.68,-3.5),p(a,3.1,-3.5),.69,steel)
        for(const sign of [-1,1]) {
          const b=a+sign*bay/12
          if(b>=x&&b<=x+bay)beam(p(a,top*.62,-3.5),p(b,level((b-x)/bay)-2.84,-6.72),.52,white)
        }
      }
      for(const y of [5.63,6.24,6.85]){
        beam(p(x,y,-1.23),p(x+bay,y,-1.23),.17,0x737d81)
      }
      beam(p(x,4.9,-.82),p(x+bay,4.9,-.82),1.13,white)
      beam(p(x,base*.58,-.6),p(x+bay,base*.58,-.6),.73,steel)
      if(dusk)for(let j=0;j<6;j++) {
        const [lx,y,lz]=p(x+(j+.5)*bay/6,base*.62,-.75)
        const w=bay*(.07+rand()*.07)
        lights.push([lx,y,lz,endOn?w:.59,.48,endOn?.59:w,rand()>.31?0xffd792:0xb7e6ff])
      }
      if(bridge) {
        const [gx,,gz]=p(x+bay/2,0,0)
        gates.gate(gx,gz,endOn?-Math.PI/2:side===1?Math.PI:0,i===0||(i%5!==2&&rand()>.29))
      }
    }
    for(const u of [0,count*bay]){
      const signed=u===0?-1:1
      const repeats=Math.max(1,Math.round(depth/(base*2.7)))
      wall.quad(p(u,0,0),p(u,0,depth),p(u,base,depth),p(u,base,0),0xffffff,
        [0,0,repeats,0,repeats,1,0,1])
      beam(p(u,base,-9),p(u,base,depth+6),1.72,white)
      beam(p(u,base*.57,0),p(u,base*.57,depth),.9)
      beam(p(u,base*.23,0),p(u,base*.23,depth),1.28)
      for(let j=0;j<=repeats*4;j++){
        const v=depth*j/(repeats*4)
        beam(p(u+signed,.2,v),p(u+signed,base,v),.78,white)
        if(j>0)beam(p(u+signed,base*.57,v),p(u+signed,base,v-depth/(repeats*4)),.43,steel)
      }
    }
  }

  const hk=region.id==='hk'
  const first=firstHall(region)
  hall(331,first,4,78,230,23,11,true)
  for(let j=0;j<3;j++)gates.gate(side*331,-first-42-j*74,side===1?Math.PI:0,j!==1)
  hall(652,first+65,3,75,112,18,6,true,false)
  hall(475,first+230,2,69,91,14,3,false,false)
  hall(357,first+366,6,78,112,20,8)
  hall(444,first+834,hk?10:8,78,315,25,11)
  hall(321,hk?2375:2040,hk?8:6,80,108,19,8)
  hall(425,hk?2450:2090,2,74,198,15,3,false,false)
  hall(572,hk?2950:2460,3,79,172,22,7,true,false)
  const offices=[],flatRoofs=[]
  // Airside offices and maintenance units behind the passenger buildings.
  for(let i=0;i<18;i++) {
    const x=side*(558+rand()*25+Math.floor(i%9/3)*106),z=-119-(i%3)*92-(i>8?region.length-445:0)
    const h=6+rand()*6
    barriers.push([x,z,31.5,20])
    offices.push([x,h/2,z,63,h,40,0xe5f0f4])
    flatRoofs.push([x,h,z,65,1.33,41.4,white])
    solids.push([x,h+1,z+7,12.3,2,6.1,soffit])
    shade.push([x,z,97,69])
  }
  structural(boxes(root,elevation(materials.office,true),offices))
  structural(boxes(root,new T.MeshLambertMaterial({map:materials.roof}),flatRoofs))
  shadow?.objects(offices)
  controlTower(root,side*241,-first-338,{solids,beams,lights,bulbs,shade},materials,dusk,shadow)
  shadow?.line([side*241,0,-first-338],[side*241,72,-first-338],19)
  shadow?.line([side*241,76,-first-338],[side*241,83,-first-338],33)
  // Staggered apron light masts with a bar of high-output floods on each.
  for(let s=111,i=0;s<region.length-68;s+=151,i++) {
    for(const row of [0,1]) {
      const d=row?810:s<490?432:222+Math.sin(i*3.7)*6
      const x=side*d,z=-s-row*70,h=row?24:28
      barriers.push([x,z,.63,.63])
      solids.push([x,h/2,z,.4,h,.4,soffit],[x,1.12,z,1.14,2.27,1.14,0x949b9f],
        [x,h,z,.38,.24,7.46,0x464e53],[x,h-.72,z,1.48,.13,5.73,0x65737b])
      for(const sign of [-1,1]){
        beams.push([[x,h-3,z],[x,h-.23,z+sign*2.73],.15,0x555f64])
        for(let j=0;j<2;j++){
          const sz=z+sign*(.83+1.86*j)
          solids.push([x,h+.3,sz,.57,1.03,1.38,0x343c40])
          const px=x+side*.35
          beams.push([[px+side*.21,h+.8,sz],[px-side*.15,h+.03,sz],.76,dusk?0xdedcd4:0x777d7b])
          if(dusk){
            lights.push([px+side*.37,h+.31,sz,.13,.67,1.01,0xfff4dc])
            bulbs.push([px+side*.44,h+.3,-sz,j?0xffe4b9:0xf2f6ff,1.25])
          }
        }
      }
      if(dusk)glow.push([x+side*26,z,104,157],[x+side*15,z,70,105])
      shadow?.line([x,0,z],[x,h,z],1.13)
      shade.push([x,z,13,12],[x,z,5,5])
    }
  }
  structural(mesh(root,roof.geometry(),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.63,metalness:.15})))
  structural(mesh(root,panels.geometry(),cladding(materials.airside,.53,.24)))
  structural(mesh(root,wall.geometry(),curtainWall(wallTexture,dusk,first)))
  structural(boxes(root,new T.MeshLambertMaterial(),solids))
  tubing(root,new T.MeshLambertMaterial(),beams)
  boxes(root,new T.MeshBasicMaterial(),lights)
  pools(root,shade)
  pools(root,glow,true)
  gates.finish()
  shadow?.objects(solids)
  shadow?.finish()
}
