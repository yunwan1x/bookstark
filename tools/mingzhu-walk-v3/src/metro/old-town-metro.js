const stops=[
  ['wanghu','望湖城',['A'],'望湖城与望湖中路'],
  ['gedadian','葛大店',['A','B'],'马鞍山路、包河大道'],
  ['qiupu','秋浦河路',['A','D'],'秋浦河路、青年路'],
  ['zhugang','朱岗',['A','D'],'太湖路、马鞍山路'],
  ['hegongda','合工大南区',['A','D'],'屯溪路、合工大南区'],
  ['baogong','包公园',['A','D'],'芜湖路、包河万达、包公园'],
  ['dadongmen','大东门',['A','B','E'],'淮河路步行街、逍遥津'],
];
const entry=(station,label)=>'oldMetro-'+station+'-'+label;
export const oldTownMetroStops=[
  {name:'合肥南站',surface:'southRailMetro',keys:[],
    exits:[{key:'southRailMetro',label:'A',destination:'合肥南站北广场',detail:'可在站厅换乘 4 号线，或从北广场前往国铁进站口。'}]},
  ...stops.map(([id,name,labels,destination])=>({
    name,surface:entry(id,labels[0]),keys:labels.map(label=>entry(id,label)),
    exits:labels.map(label=>({key:entry(id,label),label,destination,
      detail:id==='dadongmen'&&label==='A'?'沿淮河路桥向西步行，经过明教寺可到逍遥津南门。':
        id==='baogong'&&label==='D'?'出站向西沿芜湖路，进入包公园游览。':'跟随街面导向牌步行。'})),
  })),
];

export function oldTownMetro(map,ground){
  const views={},lightSites=[];
  for(const [id,name] of stops){
    const [[X,Z],anchors]=map.stations[id];
    const locations=id==='wanghu'?[['A',X-8.5,Z+16.0]]:anchors;
    for(const [label,x,z] of locations){
      const yaw=id==='dadongmen'&&label==='A'?-1.53:Math.atan2(x-X,z-Z);
      const c=Math.cos(yaw),s=Math.sin(yaw),at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
      const [px,pz]=at(0,4.72),key=entry(id,label);
      views[key]={label:name+'站 · '+label+'口',pose:[px,pz,yaw+Math.PI]};
      const [lx,lz]=at(.45,2.5);
      lightSites.push({x:lx,z:lz,y:ground(x,z)+2.72,kind:'path'});
    }
  }
  return {views,lightSites};
}
