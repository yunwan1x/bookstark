import {arc} from '../src/model/drive.js'
import {cars,move,outline,distance,obstacle,tyreSections} from '../src/model/vehicle.js'
const car=cars.b17
const edge={id:'edge',x:2.485,z:0,w:.17,l:45}
const ahead={id:'ahead',x:1.31,z:-6.31,car:'b17'}
const behind={id:'behind',x:1.29,z:5.62,car:'golf'}
const objects=[edge,ahead,behind].map(obstacle)
for(const t of [.48,.52,.56,.58,.60,.62,.64,.66,.68,.7]){
 const turn=arc(car,t,4.02,.86),L=turn.length
 const startX=-1.19,targetX=1.26
 const gap=(targetX-startX-2*turn.displacement.x)/Math.sin(t)
 if(gap<.46)continue
 for(const finish of [1.83,1.90,1.95]){
 const startZ=finish+2*turn.displacement.z-gap*Math.cos(t)
 const res=[t,gap,L,startZ,finish]
 for(const delta of [-.52,0,.52]){
 const p={x:startX,z:startZ,yaw:0},n=280,min=[80,80,80]
 const ds=(L*2+gap+delta)/n
 for(let i=0;i<n;i++){
   const d=(i+.5)*ds
   const wheel=turn.rack(d)-turn.rack(d-L-gap-delta)
   move(p,car,wheel,-ds)
   const shape=outline(p,car),wheels=tyreSections({...p,front:[0,0]},car,.145)
   for(let j=0;j<3;j++)min[j]=Math.min(min[j],...(j===0?wheels:[shape]).map(x=>distance(x,objects[j]).d))
 }
 res.push(p.x,...min)
 }
 console.log(res.map(x=>x.toFixed(2)).join(' '))
 }
}
