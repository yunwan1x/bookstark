import * as T from 'three'

const at=new T.Vector3(),up=new T.Vector3()

// Additional teaching views are anchored to the sprung cabin. They do
// not alter either eye of the calibrated driver or any mirror angles.
export function observeDriver(camera,cabin,car,aspect,view){
  const x=-.21*car.w,y=.61*car.h,z=Math.min(-.456,-.192*car.l+.475)
  let fov
  if(view==='side'){
    camera.position.set(.128,car.eye+.043,-.703)
    at.set(x,y,-.208)
    fov=70
  }else if(view==='hands'){
    camera.position.set(x+.012,y+.192,z+.368)
    at.set(x,y-.072,z)
    fov=54
  }else if(view==='feet'){
    camera.position.set(x-.031,.57,z+.018)
    at.set(x-.012,.231,z-.14)
    fov=72
  }else return
  cabin.updateWorldMatrix(true,false)
  camera.position.applyMatrix4(cabin.matrixWorld)
  camera.up.copy(up.set(0,1,0).transformDirection(cabin.matrixWorld))
  camera.lookAt(at.applyMatrix4(cabin.matrixWorld))
  camera.near=.012
  camera.fov=2*Math.atan(Math.tan(fov*Math.PI/360)*Math.max(1,1.36/aspect))*180/Math.PI
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
}

export function matchingSeat(cabin){
  const seat=cabin.getObjectByName('Passenger backrest').clone()
  seat.name='Moving driver seat'
  seat.raycast=()=>{}
  return seat
}
export function fitSeat(seat,car,lap){
  const cushion=lap.group.children[1].position
  seat.position.set(-.44*car.w,cushion.y-.29*car.h-.021,cushion.z+.117)
}
