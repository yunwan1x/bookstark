import {Matrix4,Vector4} from 'three'

// A pane contributes to the direct view OR to the actual offscreen image
// sampled by the windscreen. Reject only when all corners are outside a
// single homogeneous clipping plane. Near crossings and unknown meshes
// are conservative; no division by w, occlusion guesses or angle cutoffs.
export function makePaneQuery(){
  const vp=new Matrix4(),m=new Matrix4(),q=new Vector4()
  return (panes,camera,w,h)=>{
    if(!camera)return 0
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const sx=1+4/Math.max(1,w),sy=1+4/Math.max(1,h) // two texels on each edge
    let mask=0
    for(let i=0;i<panes.length;i++){
      const pane=panes[i],a=pane.geometry?.attributes.position
      if(!pane.visible)continue
      if(!a||pane.geometry.type!=='PlaneGeometry'||a.count!==4){mask|=1<<i;continue}
      m.multiplyMatrices(vp,pane.matrixWorld)
      let shared=63
      for(let k=0;k<4;k++){
        q.set(a.getX(k),a.getY(k),a.getZ(k),1).applyMatrix4(m)
        const {x,y,z,w}=q
        shared&=(x< -sx*w?1:0)|(x>sx*w?2:0)|(y< -sy*w?4:0)|(y>sy*w?8:0)|(z< -w-1e-8?16:0)|(z>w+1e-8?32:0)
      }
      if(!shared)mask|=1<<i
    }
    return mask
  }
}

export function monitorFreshness(){
  let stale=3
  return {clear(mask=3){stale|=mask},drawn(i){stale&=~(1<<i)},
    demand(direct,reflected,legacyActive){
      const visible=direct|reflected
      stale|=3&~visible
      // If the direct monitor was historically out of frame, it is a
      // frozen feed in the windscreen. Restore its first valid frame after
      // explicit culling, then preserve that cadence for that frozen view.
      return visible&(legacyActive?3:stale)
    }}
}
