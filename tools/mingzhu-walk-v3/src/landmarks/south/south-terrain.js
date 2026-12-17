import {smoothFeicui as smooth} from '../parks/feicui-terrain.js';

export const southTerrainRect=[1260,7520,-3520,-1370];
export const leijieTerrainRect=[5150,7520,-4810,-3520];
export const southBounds=(x,z,inset=0)=>x>1330+inset&&x<7460-inset&&z> -3465+inset&&z< -1440-inset||
  x>5182+inset&&x<7479-inset&&z> -4777+inset&&z< -3340-inset;

function edgeWeight(x,z){
  const station=smooth(1480,2820,x)*smooth(-3520,-3275,z)*(1-smooth(-1640,-1390,z))*(1-smooth(7250,7510,x));
  const leijie=smooth(5150,5290,x)*smooth(-4810,-4710,z)*(1-smooth(-3630,-3275,z))*(1-smooth(7370,7520,x));
  return Math.max(station,leijie);
}
export function southGround(x,z,base){
  if(x<1480||x>7520||z< -4810||z> -1390)return base;
  const h=2.30+.47*Math.sin(x*.00163+z*.0021)+.46*Math.cos(x*.00113-z*.0019);
  return base+(h-base)*edgeWeight(x,z);
}
export function southUnderlay(x,z,y){
  return y-18*edgeWeight(x,z);
}
export function southTint(x,z){
  const field=.036*Math.sin(x*.0067+z*.0042)+.021*Math.cos(x*.066-z*.053);
  const core=Math.max(0,1-Math.hypot((x-6000)/860,(z+2260)/530));
  return [.486+.12*core+field,.497+.086*core+field*.82,.367+.15*core+field*.67];
}

export const southMetroStops=[
  {name:'姚公庙',surface:'southYaoMetro'},
  {name:'南屏路',surface:'southNanpingMetro'},
  {name:'薛河',surface:'southXueMetro'},
  {name:'竹西',surface:'southZhuxiMetro'},
  {name:'淝南',surface:'southFeinanMetro'},
  {name:'合肥南站',surface:'southRailMetro',
    exits:[{key:'southRailMetro',label:'A',destination:'合肥南站北广场',detail:'沿上行通道到北广场，可换乘高铁。'}]},
].map(stop=>({...stop,keys:[stop.surface]}));
