import {stationRow} from './world-scenery.js'
import {obstacle} from './ground-obstacles.js'
import * as T from 'three'
import {elevation} from './city.js'
import facadeUrl from '../../assets/terminal.webp'
import {boxes,mesh,randomSequence} from './primitives.js'
import {apronShadow,gateEquipment,pools} from './apron.js'
import {structural,surfaceBatch,tubing} from './structures.js'

import {controlTower} from './tower.js'
import {cladding,curtainWall,panel} from './airside.js'

import {serviceLots} from './service-lots.js'
import {engineeringApron} from './engineering-apron.js'
import {buildingSigns,frontage} from './terminal-finish.js'
import {apronEnd} from '../sim/taxiways.js'
import {firstHall} from '../sim/walk.js'

export function concourse(root,region,side,dusk,bulbs,materials) {
  const rand=randomSequence(412)
  const barriers=root.userData.barriers=[]
  root.userData.obstacles=[]
  // Clear the A380's outside wing on the turn onto the parallel taxiway.
  const towerX=side*255,towerZ=-firstHall(region)-338
  barriers.push([towerX,towerZ,29,30])
  const solids=[],beams=[],lights=[],shade=[],glow=[]
  const roof=surfaceBatch(),wall=surfaceBatch(),panels=surfaceBatch()
  const shadow=apronShadow(root,region,side,dusk)
  const {sign,finish}=buildingSigns(root,dusk)
  const parts={solids,beams,lights,bulbs,shade,dusk,sign}
  const gates=gateEquipment(root,rand,dusk,shadow,region,side,materials)
  const wallTexture=new T.TextureLoader().load(facadeUrl)
  materials.terminal=wallTexture
  wallTexture.colorSpace=T.SRGBColorSpace
  wallTexture.wrapS=T.RepeatWrapping
  wallTexture.anisotropy=8
  stationRow(root,materials,dusk,side,shade,shadow)
  const steel=0x94a1ac,white=0xbec5c6,soffit=0x6b7880

  // Local u follows the line of gates, v runs through the hall. Barrel
  // vaults turn ninety degrees at the head of each satellite concourse.
  function hall(d,s,count,bay,depth,base,rise,endOn=false,bridge=true) {
    const p=(u,y,v)=>[side*(d+(endOn?u:v)),y,-s-(endOn?v:u)]
    const [cx,,cz]=p(bay*count/2,0,depth/2)
    const w=endOn?count*bay:depth,l=endOn?depth:count*bay
    barriers.push([cx,cz,w/2,l/2])
    shade.push([cx,cz,w+76,l+96])
    const main=d===331,wing=d===321,high=d===444
    if(!hk)rise*=main?.17:high?.08:.12
    else if(wing)rise*=.35
    else if(!main)rise*=high?.73:.54
    obstacle(root,'terminal',cx,cz,w,l,base+rise)
    const steps=12
    const level=t=>base+rise*4*t*(1-t)
    frontage({p,base,bay,count,depth,level,main,hk,parts,wing,high})
    // Derivative of the parabolic barrel, oriented with the local winding.
    // Keep continuous normals across sheet joins but a crease at each valley.
    const normals=Array.from({length:steps+1},(_,j)=>{
      const slope=4*rise*(1-2*j/steps)/bay
      return new T.Vector3(...(endOn?[-slope,side,0]:[0,-side,-side*slope])).normalize().toArray()
    })
    const beam=(a,b,w,color=steel)=>beams.push([a,b,w,color])
    for(let i=0;i<count;i++) {
      const x=i*bay
      const col=hk?[0xffffff,0xf9faf5,0xf6f6f1,0xebf1f1][i%4]:0xe2ebf1
      const glazing=[0xc2d0d3,0xf5f6f3,0xc6c4bf,0xc3c3c1,0xe2dacf][i%5]
      const sections=Math.ceil(depth/22)
      const orientation=i%3===1?t=>1-t:t=>t
      const lower=new T.Color(glazing).multiplyScalar(.67)
      const lounge=new T.Color(glazing).multiplyScalar(.87+.31*Math.sin(.21*s+i*2.18)**2)
      for(let j=0;j<steps;j++){
        const t=j/steps,t2=(j+1)/steps
        const l=x+t*bay,r=x+t2*bay,h=level(t),h2=level(t2)
        const top=j===5||j===6
        const a=p(l,h,-9),b=p(r,h2,-9),c=p(r,h2,depth+6),e=p(l,h,depth+6)
        for(let band=0;band<sections;band++){
          const start=-9+(depth+15)*band/sections,stop=-9+(depth+15)*(band+1)/sections
          const u=(j%3)/3
          panels.quad(p(l,h,start),p(r,h2,start),p(r,h2,stop),p(l,h,stop),
            top?0xb4c6cc:col,panel('roof',u,0,u+1/3,1),
            [normals[j],normals[j+1],normals[j+1],normals[j]])
          if(top)beam(p(l,h+.066,start),p(r,h2+.066,start),.14,white)
        }
        shadow?.quad(a,b,c,e)
        if(j%3===0||j===5||j===7)beam(a,e,j===0?.86:.42,top?soffit:white)
        for(const back of [false,true]){
          const v=back?depth:0,lip=back?depth+6:-9
          // Keep the mullions and floor heights aligned under the curved roof.
          // Split at the floor beam. The service level is recessed behind
          // the bridge, while the upper lounge catches the sky.
          const u=orientation(t),u2=orientation(t2),floor=base*.58,f=floor/(base+rise)
          wall.quad(p(l,0,v),p(r,0,v),p(r,floor,v),p(l,floor,v),lower,
            [u,0,u2,0,u2,f,u,f])
          wall.quad(p(l,floor,v),p(r,floor,v),p(r,h2,v),p(l,h,v),lounge,
            [u,f,u2,f,u2,h2/(base+rise),u,h/(base+rise)])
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
        // Adjacent vaults share a single support and its projected shadow.
        if(j||!i){
          barriers.push([px,pz,.345,.345])
          obstacle(root,'terminal',px,pz,.69,.69,top*.64)
          const foot=p(a,0,-3.5),fork=p(a,top*.64,-3.5)
          beam(foot,fork,.58,white)
          beam(p(a,1.68,-3.5),p(a,3.1,-3.5),.69,steel)
          shadow?.line(foot,fork,.58)
        }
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
        const [lx,y,lz]=p(x+(j+.5)*bay/6,base*.58-.621,-1.18)
        const w=bay*(.07+rand()*.07)
        lights.push([lx,y,lz,endOn?w:.115,.082,endOn?.115:w,rand()>.31?0xffd792:0xb7e6ff])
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
  // Preserve the satellite in Haneda's shorter infield by shortening the pier.
  hall(444,first+834,hk?10:3,78,315,25,11)
  hall(321,hk?2656:2040,hk?8:6,80,108,19,8)
  hall(425,hk?2731:2090,2,74,198,15,3,false,false)
  hall(572,hk?3231:2460,3,79,172,22,7,true,false)
  const offices=[],flatRoofs=[],workshop=surfaceBatch()
  for(const {x,z,w,d,h,type} of serviceLots(region.length,side)){
    // Keep the gate buildings and the curb access road clear in every scenario.
    if(-z<apronEnd&&Math.abs(x)-w*.5<570)continue
    const office=type==='office',bay=type==='bay'
    engineeringApron({x,z,w,d,h,type},side,parts,root)
    barriers.push([x,z,w/2,d/2])
    shade.push([x,z,w*1.36,d*1.49],[x,z,w*1.12,d*1.19])
    const body=[x,h/2,z,w,h,d,0xe5f0f4]
    shadow?.objects([body])
    if(office)offices.push(body)
    else{
      // Repeat the photographic garage wall in bays of about 30 metres.
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
      for(let i=0;i<4;i++){
        if(bay&&i===(side===1?3:1))continue
        const [a,b]=corners[i],[u,v]=corners[(i+1)%4]
        const n=Math.max(1,Math.round((i%2?d:w)/30))
        const p=(j,y)=>[x+(a+(u-a)*j/n)*w/2,y,z+(b+(v-b)*j/n)*d/2]
        for(let j=0;j<n;j++)workshop.quad(p(j,0),p(j+1,0),p(j+1,h),p(j,h),
          bay?0xd3dce0:0xe0dfd4,panel('services'))
      }

    }
    if(bay){
      // Pitched metal roofs, raised ridge and strips of roof glazing.
      const ridge=h+3.75,n=Math.ceil(w/11)
      for(const sign of [-1,1]){
        const point=(j,t)=>[x+(j/n-.5)*(w+1.4),ridge-t*3.75,z+sign*t*(d/2+.5)]
        for(let j=0;j<n;j++){
          for(const [a,b] of [[0,.32],[.32,.42],[.42,1]]){
            panels.quad(point(j,a),point(j+1,a),point(j+1,b),point(j,b),
              a===.32?0x7995a5:0xe1e1df,panel('roof',0,a,1,b))
          }
        }
        const edge=x+sign*w/2
        roof.quad([edge,h,z-d/2],[edge,ridge,z-.12],[edge,ridge,z+.12],[edge,h,z+d/2],steel)
      }
      solids.push([x,ridge,z,w+.8,.38,1.4,0xb9bec1])
    }else{
      flatRoofs.push([x,h,z,w+1,.61,d+.9,office?white:0x9eaab2])
      const px=x+w*(rand()-.5)*.52,pz=z+d*(rand()-.5)*.6
      solids.push([px,h+1.18,pz,10.4,1.87,5.28,soffit])
      for(const k of [-1,0,1])solids.push([px+k*3.15,h+2.23,pz,2.91,.25,3.82,0x475058])
    }
  }
  structural(mesh(root,workshop.geometry(),cladding(materials.operations,.54,.12,dusk?.26:0)))
  structural(boxes(root,elevation(materials.office,true),offices))
  structural(boxes(root,new T.MeshLambertMaterial({map:materials.roof}),flatRoofs))
  controlTower(root,towerX,towerZ,parts,materials,dusk,shadow,!hk)
  shadow?.line([towerX,0,towerZ],[towerX,72,towerZ],19)
  shadow?.line([towerX,76,towerZ],[towerX,83,towerZ],33)
  // Staggered apron light masts with a bar of high-output floods on each.
  for(let s=111,i=0;s<region.length-68;s+=151,i++) {
    for(const row of [0,1]) {
      const d=row?810:s<apronEnd?432:230+Math.sin(i*3.7)*2
      if(!row&&s<apronEnd&&s>150)continue
      const x=side*d,z=-s-row*70,h=row?24:28
      barriers.push([x,z,.63,.63])
      obstacle(root,'mast',x,z,1.14,1.14,2.27)
      obstacle(root,'mast',x,z,.4,.4,h,2.27)
      obstacle(root,'mast',x,z,1.48,7.46,h+.82,h-.8)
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
  // The tower's fixed shadow atlas only intersects a corner of T1.
  // Keep the roof as a caster. Do not bake its own depth acne across the
  // atlas boundary onto this uninterrupted sunlit surface.
  const sheet=cladding(materials.airside,.53,.16)
  sheet.color.setRGB(1.39,1.35,1.31)
  mesh(root,panels.geometry(),sheet).castShadow=true
  finish()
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
