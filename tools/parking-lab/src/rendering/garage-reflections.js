// A cache of validity keys only. The render passes still own their textures.
// The eye cameras are mutable and shared by several views within each frame.
function cameraStamp(){
  let position,rotation,projection
  return {
    matches(eye){
      return position?.equals(eye.position)&&rotation.equals(eye.quaternion)&&projection.equals(eye.projectionMatrix)
    },
    save(eye){
      if(!position){
        position=eye.position.clone()
        rotation=eye.quaternion.clone()
        projection=eye.projectionMatrix.clone()
      }else{
        position.copy(eye.position)
        rotation.copy(eye.quaternion)
        projection.copy(eye.projectionMatrix)
      }
    }
  }
}

export function garageReflections(){
  const floorEye=cameraStamp(),mirrorEye=cameraStamp()
  let previous=null,hood=false,floor=false,mirror=false
  let width,height,wiper,reading
  function reset(){previous=null;hood=floor=mirror=false}
  return {
    reset,
    begin(state,beams,fog,target,w,h){
      const {x,y=0,z,yaw,gradeAngle=0,bankAngle=0}=state.pose
      const reverse=state.gear==='R',braking=!!state.braking
      if(!previous||previous.x!==x||previous.y!==y||previous.z!==z||previous.yaw!==yaw||
         previous.gradeAngle!==gradeAngle||previous.bankAngle!==bankAngle||
         previous.beams!==beams||previous.reverse!==reverse||previous.braking!==braking||
         previous.fog!==fog||previous.target!==target||previous.w!==w||previous.h!==h){
        hood=floor=mirror=false
        previous={x,y,z,yaw,gradeAngle,bankAngle,beams,reverse,braking,fog,target,w,h}
      }
    },
    // The hood and floor captures exclude the car, wheels, dash and cabin.
    hood(draw){
      if(previous&&hood)return
      draw()
      hood=!!previous
    },
    floor(eye,reflection,draw){
      if(previous&&floor&&floorEye.matches(eye)){
        // end() disables sampling for other cameras after each main pass.
        reflection.uniforms.planar.value=1
        return
      }
      floor=false
      draw()
      if(!previous||!reflection.uniforms.planar.value)return
      floorEye.save(eye)
      floor=true
    },
    // The planar centre mirror sees the cabin with instruments hidden.
    // Wait for a fresh hood capture before retaining any reflected image.
    mirror(eye,rt,state,draw){
      if(hood&&mirror&&width===rt.width&&height===rt.height&&wiper===state.wiperStroke&&
         reading===state.readingLights&&mirrorEye.matches(eye))return
      mirror=false
      draw()
      if(!hood)return
      mirrorEye.save(eye)
      width=rt.width;height=rt.height
      wiper=state.wiperStroke;reading=state.readingLights
      mirror=true
    },
    invalidateMirror(){mirror=false}
  }
}
