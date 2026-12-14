// Count only vehicles exposed to the player by the real rental interaction.
// A metro entrance is one street interaction key, even at an interchange.
window.curbInventory=()=>{
  const points=[],bays=[],failed=[];
  for(const s of __mzCycles.sites){
    const available=s.cycles.filter(c=>!c.away&&!c.style?.private);
    const pedal=available.filter(c=>!c.electric).length;
    bays.push({id:s.id,x:s.x,z:s.z,yaw:s.yaw,pedal,electric:available.length-pedal});
    for(const c of available){
      const found=__mzBike.nearby(c.x,c.z,c.level);
      if(found?.source!==c)failed.push(c.key);
      else points.push({kind:c.electric?'electric':'pedal',x:c.x,z:c.z,id:s.id});
    }
  }
  const docks=__mzFeicui.docks.concat(__mzQingyuan.docks,__mzNanyan.docks,__mzLuogang.docks,__mzSouth.docks,__mzLeijie.docks,__mzPool.docks,courierDocks);
  const rental=[];
  for(const dock of docks){
    const seen=[];
    __mzBike.nearby(dock.x,dock.z,0,r=>seen.push(r));
    const record=seen.find(r=>r.dock?.key===dock.key);
    if(!record){failed.push(dock.key);continue}
    const [x,z]=record.parking;
    rental.push({x,z,key:dock.key,name:dock.name,kind:dock.courier?'delivery':'pedal'});
    if(!dock.courier)points.push({x,z,kind:'pedal',id:dock.key});
  }
  const lines=new Map();
  for(const [id,line] of Object.entries(Pge))for(const stop of line.stops){
    if(!lines.has(stop.name))lines.set(stop.name,new Set());
    lines.get(stop.name).add(Number(id));
  }
  const portals=__mzPortals.map(({x,z,key,name})=>{
    const title=H('place').querySelector('option[value="'+key+'"]')?.textContent;
    return {x,z,key,name,title,lines:[...lines.get(name)].sort((a,b)=>a-b)};
  });
  const market=__mzMarkets.rows.map(({x,z,id,kind,hours})=>({x,z,id,kind,hours}));
  const totals={};
  for(const p of __mzDetails.plan.district())totals[p.kind]=(totals[p.kind]||0)+1;
  return {portals,points,bays,rental,market,failed,plannedDetails:totals,
    riderPool:__mzCyclists.actors.filter(r=>!r.lap).length,courierPool:__mzCyclists.couriers.filter(r=>r.type>=4).length,
    schedules:__mzCyclists.couriers.length,localSlots:__mzCyclists.local?.size??0,
    streets:__mzCyclists.streets.length,cyclesOnMap:__mzCycles.hubs.map(q=>q.name)};
};
