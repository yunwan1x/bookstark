// A real surface behind the stock head-unit cover glass, not a fixed-position
// overlay. Pointer coordinates come from the same face and pose as its pixels.
import * as T from 'three'
import {drawCockpitMedia,mediaUV,COCKPIT_MEDIA_WIDTH,COCKPIT_MEDIA_HEIGHT} from '../controls/cockpit-media-screen.js'

export function makeMediaScreen(attach,parent,width,height){
  const c=document.createElement('canvas');c.width=COCKPIT_MEDIA_WIDTH;c.height=COCKPIT_MEDIA_HEIGHT
  const ctx=c.getContext('2d'),tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshBasicMaterial({map:tex,toneMapped:false})
  const mesh=attach(parent,new T.PlaneGeometry(width-.001,height-.001),mat,0,0,.00138)
  mesh.name='Seal centre touch display: media';mesh.visible=false
  mesh.userData.controlAt=(_p,hit)=>{
    if(!mesh.visible||!hit.uv)return null
    const u=hit.uv.x,v=1-hit.uv.y
    return mediaUV(u,v)||{id:'screenSurface',u,v}
  }
  mat.addEventListener('dispose',()=>tex.dispose())
  let last=''
  return {mesh,update(s){
    mesh.visible=!!s
    if(!s){last='';return}
    const key=[s.phase,s.fileName,s.gain,s.deviceGain,s.detail,s.focused].join('\t')
    if(key!==last){last=key;drawCockpitMedia(ctx,s);tex.needsUpdate=true}
  }}
}

// A captured finger can move past either end of the slider. Intersect its
// infinite display plane in O(1), then let the slider clamp to its endpoints;
// only the initial press does a full nearest/occluded cabin hit test.
export function surfaceUV(worldRay,mesh){
  if(!mesh?.visible)return null
  const local=worldRay.clone().applyMatrix4(new T.Matrix4().copy(mesh.matrixWorld).invert())
  if(Math.abs(local.direction.z)<1e-7)return null
  const d=-local.origin.z/local.direction.z;if(d<0)return null
  const p=local.at(d,new T.Vector3()),{width,height}=mesh.geometry.parameters
  return {u:p.x/width+.5,v:.5-p.y/height}
}
