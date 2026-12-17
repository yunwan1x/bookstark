import {copyMirrorFit} from '../mirrors/mirror-fit.js'
// All dynamic view settings travel with saved driver positions, marks and replay.
export const humanDefaults={neck:false,neckDepth:10,neckDrop:8,eyeSide:0,ipd:65,levelPitch:false,binocular:false,stature:0,mirrorBase:0,mirrorFit:null}
export function humanSettings(cfg={}){
  const p={...humanDefaults}
  for(const k of ['neck','levelPitch','binocular'])p[k]=cfg[k]===true
  if([-1,0,1].includes(cfg.mirrorBase))p.mirrorBase=cfg.mirrorBase
  if([-1,0,1].includes(cfg.eyeSide))p.eyeSide=cfg.eyeSide
  for(const [k,min,max] of [['ipd',50,76],['neckDepth',6,14],['neckDrop',0,14],['stature',120,220]]){
    if(Number.isFinite(cfg[k])&&cfg[k]>=min&&cfg[k]<=max)p[k]=cfg[k]
  }
  if(cfg.mirrorFit)p.mirrorFit=copyMirrorFit(cfg)
  return p
}
