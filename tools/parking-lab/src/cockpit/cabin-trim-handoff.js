import {fleet} from '../vehicles/fleet.js'

// Only the original indoor Seal mesh is known to have identical local
// trim payloads across layouts. These captured dimensions also fail closed
// if the catalogue object itself is ever edited in place.
const seal=fleet.find(c=>c.id==='sealdmi')
const spec=['id','w','l','h','wb','front','rear','track','rearTrack','tireRadius','suv','eye','color']
const original=spec.map(k=>seal[k])
export function parkingCabinTrimKey(layout,car,{hasMod,interior,dynamicWipers}){
  if(layout.outdoor||layout.outdoorKind||layout.highway||hasMod||!interior||!dynamicWipers||
    car!==seal||car.custom||!spec.every((k,i)=>Object.is(car[k],original[i])))return null
  return 'seal-dmi:stock:indoor:interior:dynamic-wipers'
}

// One current hand-off, not a model/scene cache. The live cabin mesh owns
// this BufferGeometry until a newly constructed cabin takes it. A failed
// replacement cannot leave a lendable entry behind.
export function makeCabinTrimHandoff(){
  let current=null
  function clear(){current=null}
  return {
    clear,
    take(cabin,key,generation){
      const last=current
      clear()
      return key&&generation&&last?.key===key&&last.generation===generation&&
        cabin?.children[0]?.geometry===last.geometry?last.geometry:null
    },
    remember(cabin,key,generation){
      const geometry=cabin?.children[0]?.geometry
      current=key&&generation&&geometry?.isBufferGeometry?{geometry,key,generation}:null
    }
  }
}
