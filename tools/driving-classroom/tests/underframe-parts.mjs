// Inventory thin sheet-metal inserts of the unmodified donor mesh.
import {readModel,H} from '../scripts/scene/kit.mjs'
import {sources} from '../scripts/dirs.mjs'
const a=await readModel(sources+'/b17.glb')
for(const id of [5,70,71,76,138,153,154]){
  const g=a[id].clone().rotateY(-H)
  g.computeBoundingBox()
  console.log(id,g.attributes.position.count,[...g.boundingBox.min.toArray(),...g.boundingBox.max.toArray()].map(x=>x.toFixed(3)).join(' '))
}
for(const id of [138,153,154]){
 const p=a[id].clone().rotateY(-H).attributes.position
 const locations=new Set()
 for(let j=0;j<p.count;j++)if(p.getZ(j)<-.96&&p.getZ(j)>-1.82&&Math.abs(p.getX(j))>.46)
    locations.add([Math.abs(p.getX(j)),p.getY(j),p.getZ(j)].map(x=>x.toFixed(3)).join(','))
 console.log(id,locations.size,[...locations].slice(0,14).join(' / '))
}
