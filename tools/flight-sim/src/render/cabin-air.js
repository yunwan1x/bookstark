// The exterior scene also contains the pressurised cabin. Its cloud fog
// would otherwise accumulate over the length of the aisle, even with all
// doors closed. Apply once at construction, including lazily fitted parts.
// Cabin materials have separate instances. Texture and geometry sharing
// with the gate queue and the exterior aircraft is unaffected.
export function indoorAir(root){
  root.traverse(({material})=>{
    if(!material)return
    for(const m of Array.isArray(material)?material:[material])if(m?.fog){
      m.fog=false
      m.needsUpdate=true
    }
  })
}
