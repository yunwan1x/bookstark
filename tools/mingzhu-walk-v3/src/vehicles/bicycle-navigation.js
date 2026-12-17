import {streetNavigation} from '../roads/street-navigation.js';

const roadBridges=new Set(['89416280','303060429','290510412']);
const greenway=['1305654353','1524525777','1305654352','1305654359','1305660143','1305660135',
  '1305660090','1305660087','1305660132','1305660093','1305660102','1305660082','1305660083','1305660088'];

export function bicycleNavigation(features,details,nanyan,luogang,additionalBridges,airportLink){
  const parkWays=greenway.flatMap(id=>nanyan.trails[id]?[['road',id,'南艳湖绿道','cycleway',0,nanyan.trails[id][1]]]:[]);
  for(const [id,path] of Object.entries(nanyan.bridges))parkWays.push(['road',id,'中堤春晓连桥','cycleway',0,path]);
  for(const [id,[width,type,path]] of Object.entries(luogang.trails)){
    if(type==='cycleway'||type==='pedestrian'||type==='service'&&width>=4.5)
      parkWays.push(['road','park-cycle-'+id,'骆岗公园园路','cycleway',0,path]);
  }
  if(airportLink){
    const {way,index,road,park}=airportLink;
    parkWays.push(['road','luogang-airport-cycle','庐州大道 · 骆岗骑行入口','cycleway',0,[road,park]]);
    features=features.map(row=>{
      if(row[1]!==way)return row;
      const points=row[5].slice();points.splice(index,0,road);
      return [...row.slice(0,5),points];
    });
  }
  return streetNavigation(features.concat(parkWays),details,new Set([...roadBridges,...additionalBridges]),'bicycle');
}
