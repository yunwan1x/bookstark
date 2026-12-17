// Filter the existing loop and synthesize short events instead of downloading ambient recordings.
import {climate} from '../world/district-mods.js';
const beds={
 office:[710,.034],hospital:[430,.018],alley:[685,.039],grove:[812,.024],
 'local-move':[523,.042],'local-evening':[795,.044],'local-fair':[817,.049],
 'local-rain':[620,.035],'local-repair':[364,.049],bridge:[710,.064],street:[580,.036],home:[420,.028],market:[720,.049],garden:[830,.034],
  park:[830,.034],water:[1340,.065],fountain:[1500,.082],rail:[590,.048],sport:[680,.032],
  school:[615,.031],works:[310,.065],hall:[580,.022],station:[680,.032],indoor:[520,.020],
  airport:[640,.033],cabin:[266,.031],theatre:[370,.016],studio:[290,.014],museum:[510,.018],aquarium:[314,.031]};
export function regionalBed(region,time,rain,driving,speed){
  if(region==='gateRoof'&&rain)return [520,.047];
  if(region==='underDeck')return rain?[720,.064]:[485,.045];
  const [hz,gain]=beds[region]??beds.street;
  const wave=.52+.48*Math.sin(time*(region==='water'?.71:.22));
  const outside=!['hall','cabin','indoor','theatre','studio','museum','aquarium'].includes(region);
  const night=outside&&(climate.minute>=1260||climate.minute<360);
  const natural=['water','garden','grove','park','home'].includes(region);
  const level=(night?.63:1)*(natural&&climate.index===3?.72:1);
  return [rain?region==='local-rain'?946:1420:hz*(.88+.23*wave)*(night?.8:1),
   rain?.125:gain*(.72+.36*wave)*level+(driving?Math.min(.047,speed*.0013):0)];
}
export function regionalEvent(region,now,night,tone){
  if(region==='local-rain'){
    for(let j=0;j<3;j++)tone(now+j*.135,.052,660+j*72,437,.005,'sine');
  }else if(region==='local-evening'||region==='local-fair'){
    const scale=region==='local-evening'?[330,392,440,494,392]:[494,659];
    scale.forEach((n,j)=>tone(now+.171*j,.205,n,n,.008,'sine'));
  }else if(region==='local-repair'||region==='local-move'){
    for(let j=0;j<3;j++)tone(now+j*.26,.082,region==='local-move'?147:276,76,.009,'triangle');
  }else if(region==='office'||region==='alley'){
    if(!night){tone(now,.136,610,620,.008,'sine');tone(now+.16,.20,802,805,.008,'sine');}
  }else if(night&&climate.index===1&&['grove','home','garden','park','water'].includes(region)){
    for(let j=0;j<4;j++)tone(now+j*.119,.051,2710,2950,.004,'sine');
  }else if(['fountain','park','garden','grove','water','home','school'].includes(region)&&!night&&climate.index!==3){
    const hz=1690+Math.random()*430;tone(now,.083,hz,hz*1.38,.017,'sine');tone(now+.135,.105,hz*1.26,hz*.90,.012,'sine');
  }else if(region==='sport'||region==='hall'){
    for(const [dt,v] of [[0,.035],[.44,.024],[.76,.014]])tone(now+dt,.077,139,62,v,'sine');
  }else if(region==='airport'){
    tone(now,.22,645,645,.015,'sine');tone(now+.19,.28,868,868,.013,'sine');
  }else if(region==='works')tone(now,.38,91,82,.012,'triangle');
}

// Default streets get their own district palette. Station announcements,
// interiors, bridges, shelters and the player's radio keep priority.
export function streetRegion(base,zone,event){
 if(base&&base!=='street')return base;
 if(event?.distance<46)return 'local-'+event.kind;
 return ({industry:'works',park:'garden',lake:'water',dense:'office',old:'alley',business:'office',
  school:'school',home:'home',village:'grove',hospital:'hospital'})[zone]??'street';
}
