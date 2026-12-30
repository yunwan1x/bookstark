// Recheck the assembled exterior on the distributable product. The moving
// hatch has a separate library of close-up meshes with the same node names.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Box3,Matrix4,Vector3} from 'three'
import {buildStage} from '../src/scene/stage.js'
import {merge} from '../src/courses/merge.js'
import {mountOffset} from '../src/scene/plates.js'
import {openCourse} from '../src/courses/catalog.js'

const [page,output]=process.argv.slice(2)
const marker='data-media="vehicles.glb">'
const html=readFileSync(page,'utf8')
const start=html.indexOf(marker)
assert.ok(start>0)
const raw=Buffer.from(html.slice(start+marker.length,html.indexOf('</script>',start)),'base64')
const source=(await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')).scene
const report={vehicles:createHash('sha256').update(raw).digest('hex'),measurements:[]}
const kinds=['Body','Golf','Sedan','HatchFinish']
const known=new Map(kinds.map(name=>[source.getObjectByName(name+'_Chrome').geometry,name]))
const found=new Set()
function inspect(root,id,frame){
  const part=root.getObjectByName('Body_Chrome')||root.getObjectByName('Golf_Chrome')||root.getObjectByName('Sedan_Chrome')
  const model=known.get(part.geometry)
  assert.ok(model)
  found.add(model)
  const faces=root.getObjectsByProperty('isMesh',true).filter(o=>o.userData.registration)
  assert.equal(faces.length,2)
  assert.equal(faces[0].userData.registration,faces[1].userData.registration)
  const pos=part.geometry.attributes.position
  for(const face of faces){
    const toLocal=new Matrix4().copy(face.matrixWorld).invert().multiply(part.matrixWorld)
    const p=new Vector3(),boxes=Array.from({length:4},()=>new Box3())
    for(let j=0;j<pos.count;j++){
      p.fromBufferAttribute(pos,j).applyMatrix4(toLocal)
      if(Math.abs(p.x)>.22||Math.abs(p.y)>.069||Math.abs(p.z)>.0018)continue
      const sector=(p.x>0?2:0)+(p.y>0?1:0)
      boxes[sector].expandByPoint(p)
      // Keep every point of the original 4.9 mm cap within its washer.
      assert.ok(Math.hypot(Math.abs(p.x)-mountOffset,Math.abs(p.y)-.053)<.00505,model+' '+id+' screw outside washer')
    }
    const centers=boxes.map(box=>box.isEmpty()?null:box.getCenter(new Vector3()).toArray().map(v=>Math.round(v*1e6)/1000))
    report.measurements.push({model,id,frame,face:face.name,centers_mm:centers})
    if(model==='Body'||model==='HatchFinish'){
      assert.ok(centers.every(c=>c&&Math.abs(Math.abs(c[0])-mountOffset*1000)<.015&&
          Math.abs(Math.abs(c[1])-53)<.015&&Math.abs(c[2])<.015))
    }else assert.ok(centers.some(Boolean))
    if(model==='HatchFinish')console.log(frame,model,face.name,centers)
  }
}
const course=merge({}),stage=buildStage(source,null,course)
for(const i of [211,260,274]){
  stage.setFrame(course.frames[i])
  stage.root.updateMatrixWorld(true)
  inspect(stage.hero,'hero',i)
  inspect(stage.localObjects.get('lead'),'lead',i)
}
for(const key of ['encounter','parallel']){
  const {record}=openCourse(key),scene=buildStage(source,null,record)
  scene.root.updateMatrixWorld(true)
  for(const obj of record.objects)if(obj.car)inspect(scene.localObjects.get(obj.id),obj.id,0)
  for(const node of scene.far.children)inspect(node,node.name,0)
}
assert.deepEqual(found,new Set(kinds))
console.log('Verified',report.measurements.length,'panels in',found.size,'assemblies')
if(output)writeFileSync(output,JSON.stringify(report,null,2)+'\n')
