// Map-specific defaults. Only choose cosmetic parts. Geometry, safety rules,
// surveyed names, gameplay IDs and collision footprints belong to the map.
import {zoneAt,districtMods} from '../world/district-mods.js';
export const hefei={
  id:'hefei',
  districts:[
    {id:'linen',paint:['#ebd7b8','#eee8d9','#dac6ae'],trim:'#eadcca',metal:'#a4afac',base:'#838f8c',lamp:[1,1,1],beds:[0,1,3]},
    {id:'lake',paint:['#c1d1d6','#eee8d9','#f5eee4'],trim:'#dce5e1',metal:'#91a4ab',base:'#647782',lamp:[.93,1.18,.88],beds:[0,2,3]},
    {id:'clay',paint:['#dac6ae','#dfd2be','#ebd7b8'],trim:'#d7bf9c',metal:'#9ba69e',base:'#6e7971',lamp:[1.15,.9,1.12],beds:[0,1,2]},
  ],
  walls:['brick_wall_003','brick_wall_005','concrete_wall_004'],
  wood:['#a67855','#927254','#b59169'],
  floors:['floor_tiles_02','floor_tiles_06'],
  // Candidate taxa from Hefei field surveys and city planting plans.
  // Repetitions are game weights, not a measured city-wide census. Order
  // matches the two habitat bits for woodland pixels in infill/cover.py.
  woodlands:[
    {id:'plain',trees:['oak','camphor','sweetgum','poplar','tallow','oak','camphor']},
    {id:'park',trees:['camphor','magnolia','plane','goldenrain','ginkgo','camphor']},
    {id:'hill',trees:['oak','pine','sweetgum','oak','pine','oak','sweetgum','tallow']},
    {id:'shore',trees:['redwood','poplar','willow','wingnut','redwood','poplar','redwood']},
  ],
  avenues:['camphor','plane','ginkgo','goldenrain','magnolia'],
  // Order is the planting code stored in campus.json. A block shares its
  // canopy and underplanting. Only local size and grouping vary per anchor.
  planting:[
    {id:'lane',trees:['camphor','osmanthus','goldenrain'],low:['osmanthus','camphor'],height:4.5,spread:1.4,groups:[0,2]},
    {id:'school',trees:['ginkgo','plane','magnolia'],low:['osmanthus','podocarpus'],height:5.8,spread:.6,groups:[0,2]},
    {id:'hospital',trees:['magnolia','osmanthus'],low:['osmanthus','plum'],height:4.1,spread:.7,groups:[2,3]},
    {id:'court',trees:['maple','plum','osmanthus','camphor'],low:['plum','osmanthus','maple'],height:3.9,spread:1.9,groups:[1,2,3]},
  ],
  lanes:{
    home:['asphalt','concrete','pavers'],school:['asphalt','concrete'],
    hospital:['asphalt'],public:['pavers','asphalt','concrete'],loop:['concrete','asphalt'],
  },
  wraps:[0,1,2,3,4,5],
};
function hash(text,h=2166136261){
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return (h^(h>>>16))>>>0;
}
// Rendezvous hashing keeps existing winners when an unrelated option is
// removed or the list is reordered. Give compound assets a persistent id.
export function cityKit(profile){
  const root=hash(profile.id);
  function pick(id,slot,list){
    if(!list.length)throw Error('Empty city kit slot '+slot);
    const h=hash(String(id),hash(slot,root));
    let winner,score=-1,key;
    for(const part of list){
      const name=String(part.id??part),n=hash(name,h);
      if(n>score||n===score&&name<key){winner=part;score=n;key=name;}
    }
    return winner;
  }
  const district=(x,z)=>pick(Math.floor(x/260)+','+Math.floor(z/260),'district',profile.districts);
  function building(d){
    const mods=districtMods(d.zone);
    const area=d.zone?pick(d.seed,'neighborhood',profile.districts.filter(p=>mods.palettes.includes(p.id))):district(d.x,d.z);
    return {frame:d.zone&&pick(d.seed,'entry',mods.entries),tint:pick(d.seed,'paint',area.paint),trim:area.trim,
      wall:d.kind===4?'concrete_wall_004':pick(d.seed,'wall',profile.walls)};
  }
  function room(d,n){
    const id=d.seed+'/'+n;
    return {wood:pick(id,'wood',profile.wood),trim:district(d.x,d.z).trim,
      tile:pick(id,'tile',profile.floors),staff:hash(id,root)};
  }
  function planting(x,z,group){
    const spec=profile.planting[group],key=spec.id+'/'+Math.floor(x/220)+','+Math.floor(z/220);
    const zone=zoneAt(x,z);
    const compatible=zone&&spec.trees.filter(t=>districtMods(zone).trees.includes(t));
    return {spec,tree:pick(key,'canopy',compatible?.length?compatible:spec.trees),low:pick(key,'border',spec.low),
      count:pick(key,'cluster',spec.groups),angle:hash(key,root)%180*Math.PI/180};
  }
  return {pick,district,building,room,planting,
    woodland(habitat,seed){
      const grove=profile.woodlands[habitat];
      return grove.trees[hash(String(seed),hash(grove.id,root))%grove.trees.length];
    },
    pavement:(x,z,use)=>pick(Math.floor(x/220)+','+Math.floor(z/220),'pavement/'+use,profile.lanes[use]),
    bed:(x,z)=>pick(Math.floor(x/16)+','+Math.floor(z/16),'hedge',district(x,z).beds),
    avenue:name=>pick(name,'avenue',profile.avenues),
    wrap:id=>pick(id,'wrap',profile.wraps)};
}
export const city=cityKit(hefei);

// Street families are selected by corridor, not by mesh, tile or visit.
// The same named road keeps its furniture even when OSM splits it at crossings.
const streetProfiles=new Map();
const tracks=[
 {id:'jade',paint:'#58827c',edge:'#f3f0dd',period:8},
 {id:'clay',paint:'#a3604d',edge:'#fff5de',period:7},
 {id:'charcoal',paint:'#555d60',edge:'#e9ebdf',period:9,band:'#58a190'},
 {id:'blue',paint:'#476e81',edge:'#f2f3e7',period:8,band:'#98c8cf'},
];
export function roadsideWidths(road){
 const apron=road.tags?.frontage;
 const wide=!apron&&road.type==='primary'&&Number(road.tags?.lanes)>=4&&road.width>=11.6;
 return {verge:apron?.92:wide?1.76:road.width>=9?1.44:1.12,
  cycle:apron?2:wide?3.2:road.type==='primary'?3:road.type==='secondary'?2.6:2.2,
  walk:apron?2.6:road.type==='primary'?4:road.type==='secondary'?3.4:2.8};
}
export function streetProfile(road){
 const key=road.type+'/'+(road.name||road.id);
 if(streetProfiles.has(key))return streetProfiles.get(key);
 const choose=(slot,parts)=>city.pick(key,'street/'+slot,parts);
 const big=['motorway','trunk','primary'].includes(road.type);
 const spec={
  cycle:choose('cycle',tracks),
  lamps:choose('light',big?['swan','fork','truss','straight']:['swan','straight','lantern']),
  median:choose('median',big?['hedge','orchard','hedgeRail','concrete','rail']:['hedge','orchard','rail']),
  edge:choose('edge',['hedge','orchard','hedgeRail','rail']),
  tree:choose('tree',hefei.avenues),leaf:choose('leaf',[0,1,2,3]),
  rail:choose('metal',[0xe7e9e2,0x536f78,0x355870]),
 };
 streetProfiles.set(key,spec);return spec;
}
