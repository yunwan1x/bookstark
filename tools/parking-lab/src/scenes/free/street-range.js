import {Box3,Frustum,Matrix4,Vector3} from 'three'

// Street batches share one index buffer per material over a long section
// of road. Retain the original order, including transparent edges. Only
// trim whole runs before the first and after the last potential hit.
const step=24*6
const projection=new Matrix4(),frustum=new Frustum(),box=new Box3(),point=new Vector3()

function ranges(geometry){
  const {index,attributes:{position}}=geometry
  const bounds=new Float32Array(Math.ceil(index.count/step)*6)
  for(let i=0,j=0;i<index.count;i+=step,j+=6){
    const end=Math.min(i+step,index.count)
    box.makeEmpty()
    for(let k=i;k<end;k++)box.expandByPoint(point.fromBufferAttribute(position,index.getX(k)))
    // Cover float rounding far from the origin and the extra width of
    // anti-aliased road paint in the vertex shader.
    box.expandByScalar(geometry.hasAttribute('stripeAcross')?.62:.04)
    box.min.toArray(bounds,j)
    box.max.toArray(bounds,j+3)
  }
  return bounds
}

function hit(bounds,i){
  box.min.fromArray(bounds,i*6)
  box.max.fromArray(bounds,i*6+3)
  return frustum.intersectsBox(box)
}

function select(mesh,camera,bounds){
  const g=mesh.geometry
  projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
  frustum.setFromProjectionMatrix(projection,camera.coordinateSystem,camera.reversedDepth)
  let first=0,last=bounds.length/6-1
  while(first<=last&&!hit(bounds,first))first++
  if(first>last)return g.setDrawRange(0,0)
  while(last>first&&!hit(bounds,last))last--
  const start=first*step
  g.setDrawRange(start,Math.min((last+1)*step,g.index.count)-start)
}

// Scope the range to one renderer submission. Picking, driver sightlines,
// and the next camera must always have the complete geometry available.
function restore(){
  this.geometry.setDrawRange(0,Infinity)
}

export function limitStreetRanges(group){
  for(const mesh of group.children){
    const g=mesh.geometry
    if(!mesh.isMesh||!g.index||g.index.count<step*6||g.groups.length)continue
    const bounds=ranges(g)
    mesh.onBeforeRender=function(renderer,scene,camera){
      select(this,camera,bounds)
    }
    mesh.onBeforeShadow=function(renderer,object,camera,shadowCamera){
      select(this,shadowCamera,bounds)
    }
    mesh.onAfterRender=mesh.onAfterShadow=restore
  }
}
