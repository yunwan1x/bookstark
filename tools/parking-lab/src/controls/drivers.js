import {pedalPercent} from './pedal-force.js'
import {humanDefaults,humanSettings} from './human-profile.js'
import {fleet,drivable} from '../vehicles/fleet.js'
import {cars} from '../scenes/garage/layout.js'
import {validateDimensions} from '../physics/dimension-constraints.js'
import {checkLoad} from '../physics/tire-load.js'
import {validateRearLens} from '../camera/camera.js'
import {createCalibration} from '../cockpit/steering.js'
import {loadWheelTable} from '../training/field-test.js'

// Numeric records use the full catalogue, including parked models.
const legacy=[...cars,...fleet]
const key=c=>c.id||c.name
export const driverCars=fleet.filter(drivable)
export const parkedOnly=fleet.filter(c=>!driverCars.includes(c))
export const baseDriver=car=>driverCars.find(c=>c.id===car?.id&&c.name===car?.name)
const archivedNames=new Set([...cars,...parkedOnly].map(c=>c.name))
export const retiredName=name=>archivedNames.has(name)
export const adaptiveFov=(width,height)=>width>height?104:96
// Keep seat travel independent of gaze elevation, and curvature independent
// of glass orientation. The interior mirror covers the rear lane from the
// forward eye and the higher, rightward eye of a glance. Fixed angles in
// degrees: neither turning nor moving the seat readjusts a mirror at runtime.
export const defaultEye=()=>({...humanDefaults,neck:true,levelPitch:true,mirrorBase:1,
  height:0,seat:0,side:0,fov:104,autoFov:true,convex:true,radius:120,mirror:[[0,0],[4.5,1.5],[0,0]]})

function readEyes(...saved){
  const eyes=defaultEye()
  // Sparse profiles from earlier builds used these implicit values. Loading
  // an old car must preserve its saved sight lines, including zero angles.
  if(saved.some(Boolean))Object.assign(eyes,{levelPitch:false,mirrorBase:0,mirror:[[0,0],[0,0],[0,0]]})
  for(const values of saved){
    if(!values)continue
    Object.assign(eyes,humanSettings({...eyes,...values}))
    for(const [k,min,max] of [['height',-10,12],['seat',-14,14],['side',-10,10],['radius',100,200]]){
      if(Number.isFinite(values[k])&&values[k]>=min&&values[k]<=max)eyes[k]=values[k]
    }
    if(Number.isFinite(values.fov)&&values.fov>=75&&values.fov<=112){
      eyes.fov=values.fov
      // Older releases only recorded a number. Preserve their calibrated views.
      eyes.autoFov=values.autoFov===true
    }
    if(typeof values.convex==='boolean')eyes.convex=values.convex
    const mirror=values.mirror
    if(Array.isArray(mirror)&&mirror.length===3)mirror.forEach((row,i)=>{
      if(Array.isArray(row)&&row.length===2&&row.every(n=>Number.isFinite(n)&&Math.abs(n)<=12))eyes.mirror[i]=row.slice()
    })
  }
  return eyes
}

// Profiles written before a model gained a field inherit its factory value.
// Validate optional calibrations separately so a broken table does not
// discard a valid seat, axle length or camera setup.
function restoredCar(base,saved){
  if(baseDriver(saved)!==base)return base
  const {tireLoad,rearLens,steeringMap,calibrationDatum,...model}=saved
  const car={...base,...model}
  if(validateDimensions(car).length)return base
  if(rearLens&&!validateRearLens(car,rearLens))car.rearLens=rearLens
  if(tireLoad)try{
    checkLoad({...car,tireLoad})
    car.tireLoad=tireLoad
  }catch{} // Invalid axle data uses the unloaded tyres.
  if(steeringMap)try{
    const {left,right}=steeringMap,width=left?.[0]?.length
    if(!Array.isArray(left)||!Array.isArray(right)||left.length!==right.length||left.length>1000||
      ![2,4].includes(width)||![...left,...right].every(row=>Array.isArray(row)&&row.length===width&&row.every(Number.isFinite))||
      !left.every(([a],i)=>a===right[i][0]))return car
    if(width===4){
      const rows=[left,right].flatMap((side,i)=>side.map(([a,r,l,u])=>[i?a:-a,l,u,r]))
      car.steeringMap=loadWheelTable(car,rows).steeringMap
    }else{
      const radii={left:left.map(row=>row[1]),right:right.map(row=>row[1])}
      car.steeringMap=createCalibration(car,radii,left.map(row=>row[0])).steeringMap
    }
    if(calibrationDatum!=null)car.calibrationDatum=calibrationDatum
  }catch{} // Use the verified fixed steering ratio.
  return car
}

export function profileFor(next,profiles){
  const base=baseDriver(next)||driverCars[0]
  const entry=profiles[base.id]
  return {car:restoredCar(base,entry?.customCar),eyes:readEyes(entry?.eyes)}
}

const shared=['realistic','autoDip','radarZones','creep','assist','camera','coach','coachVoice','extraTracks','modsOnly','miniOnLook','hud']
const globals=cfg=>Object.fromEntries(shared.filter(k=>typeof cfg[k]==='boolean').map(k=>[k,cfg[k]]))

// The 121 km 尊荣型 has no factory HUD. Its optional training overlay and
// parking feeds have defaults independent of the other cars.
export function setDriverDisplays(cfg,car,profiles){
  const dmi=car.id==='sealdmi'
  cfg.hud=dmi?profiles.sealdmi?.trainingHud===true:cfg.generalHud??cfg.hud
  cfg.camera=dmi?profiles.sealdmi?.parkingScreen!==false:cfg.generalCamera??cfg.camera
}

// The runtime owns full-stroke defaults. A historical save without pedal
// settings stays the same shape; don't materialize a new preference on read.
const savedPedals=prefs=>Object.fromEntries(['gasPercent','brakePercent']
  .filter(key=>Object.hasOwn(prefs,key)).map(key=>[key,pedalPercent(prefs[key])]))

export function restoreDriver(prefs={}){
  const profiles={...prefs.profiles}
  // New saves carry an id. A valid custom vehicle has its own identity in
  // older saves, some of which did not record the numeric slot.
  const previous=prefs.vehicleId!=null?fleet.find(c=>c.id===prefs.vehicleId):
    legacy.find(c=>c.name===prefs.customCar?.name&&c.id===prefs.customCar?.id)||(Number.isInteger(prefs.vehicle)?legacy[prefs.vehicle]:null)
  if(previous){
    const k=key(previous),old=profiles[k]
    const custom=prefs.customCar
    const customCar=custom?.name===previous.name&&custom.id===previous.id?custom:old?.customCar??null
    profiles[k]={...old,customCar,eyes:readEyes(old?.eyes,prefs)}
  }
  const {car,eyes}=profileFor(previous,profiles)
  // Releases up to 4.7 wrote both enabled defaults on every unrelated
  // save, even just moving the seat. Only honour explicit new choices.
  const settings={...globals(prefs),...savedPedals(prefs),...eyes}
  if(Number.isFinite(prefs.warningVolume))settings.warningVolume=Math.max(0,Math.min(100,prefs.warningVolume))
  if(Number.isFinite(prefs.roadVolume))settings.roadVolume=Math.max(0,Math.min(100,Math.round(prefs.roadVolume)))
  if([0,1,2,3].includes(prefs.parkingQuality))settings.parkingQuality=prefs.parkingQuality
  if([0,1,2].includes(prefs.mirrorSize))settings.mirrorSize=prefs.mirrorSize
  if([0,1,2].includes(prefs.returnMode))settings.returnMode=prefs.returnMode
  if(prefs.aidSettings!==1){
    if(settings.assist)settings.assist=false
    if(settings.camera)settings.camera=false
  }
  return {profiles,car,settings,
    retired:previous&&!baseDriver(previous)?previous.name:null,
    migrate:!!previous&&prefs.vehicleId!==car.id}
}

export function driverPreferences(car,cfg,profiles){
  const base=baseDriver(car)
  if(!base)throw new Error('当前车型仅供场景使用')
  const eyes=readEyes(cfg),customCar=car.custom?car:null
  profiles[car.id]={customCar,eyes}
  if(car.id==='sealdmi'){
    if(typeof cfg.hud==='boolean')profiles[car.id].trainingHud=cfg.hud
    if(typeof cfg.camera==='boolean')profiles[car.id].parkingScreen=cfg.camera
    cfg={...cfg,hud:cfg.generalHud??cfg.hud,camera:cfg.generalCamera??cfg.camera}
  }
  const levels=Object.fromEntries(['warningVolume','roadVolume'].filter(k=>Number.isFinite(cfg[k])).map(k=>[k,cfg[k]]))
  return {profiles,aidSettings:1,...levels,parkingQuality:cfg.parkingQuality,mirrorSize:cfg.mirrorSize,returnMode:cfg.returnMode,...eyes,...globals(cfg),...savedPedals(cfg),vehicleId:car.id,vehicle:legacy.indexOf(base),customCar}
}
