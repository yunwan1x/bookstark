const cuts={
  jacket:{cloth:4,zip:true,sleeve:.874},
  coat:{cloth:1,open:true,sleeve:.855,wide:true},
  shirt:{cloth:1,open:true,buttons:true,pocket:true,sleeve:1.045},
  cardigan:{cloth:2,open:true,buttons:true,sleeve:.874},
  tee:{cloth:1,sleeve:1.091},
  cargo:{cloth:1,sleeve:1.091,colorBlock:true,shorts:true},
  polo:{cloth:1,sleeve:1.072,collar:true,buttons:true},
  hoodie:{cloth:2,hood:true,pocket:true,sleeve:.855},
  track:{cloth:4,zip:true,piping:true,sleeve:.865},
  skirt:{cloth:1,skirt:true,buttons:true,sleeve:1.070},
  dress:{cloth:1,skirt:true,long:true,collar:true,sleeve:1.098},
  overalls:{cloth:1,bib:true,sleeve:1.091},
  romper:{cloth:2,bib:true,buttons:true,sleeve:.852},
};

// Top, binding, contrasting fabric, bottoms, shoes and soles.
const palettes={
  slate:['#365566','#274655','#f1e3cd','#6188a4','#e9e4da','#4a595e'],
  oat:['#e7c69e','#c9a783','#fcf3e2','#55536a','#f6e8d5','#c8b79e'],
  sky:['#8eb4d4','#739bbd','#ebecde','#b79970','#eee6d9','#d2c6b6'],
  fern:['#559276','#397459','#eef0db','#405979','#b08664','#e3c9a9'],
  peony:['#d7879e','#ad667f','#ffeddf','#577fa9','#b899c3','#ead7d6'],
  reference:['#4668b0','#e9e6d8','#eee9da','#3b4b71','#eee9e2','#c1c6ca'],
  apricot:['#ecaa73','#c98860','#fcf4d2','#9bb9ac','#f2e6ce','#cab1a5'],
  violet:['#9b8ac5','#7566a4','#f5e5f0','#535879','#e7e2e9','#a3aaba'],
  melon:['#e88977','#ba625f','#fce9d6','#648b9b','#7f91ad','#c2b9bb'],
  spruce:['#38857f','#28686a','#f8e9c8','#304d64','#e7ddc8','#d0c4b0'],
  cobalt:['#496aa2','#324f81','#efe4d2','#646f82','#f4e5d4','#bfaea7'],
  clay:['#ae6b57','#8b5146','#efdbbf','#566278','#d3b4a1','#b8a095'],
  plum:['#8c536f','#6e4158','#eed9cd','#554b67','#c0a8ae','#8b838f'],
  mist:['#c1bde1','#9a94be','#fcf5ed','#a7a1bf','#ebdfeb','#beafbf'],
  marine:['#395c77','#2d475e','#d7ded5','#646f68','#53616a','#aaa7a2'],
  moss:['#84965d','#687447','#eddfb1','#b87c61','#e8d3ae','#9c8c72'],
  berry:['#ad5767','#88485c','#f4dbc9','#485572','#f2e5da','#c8b1af'],
  ink:['#565772','#363e52','#ddd7e7','#4a5366','#e5e1e3','#b7aebf'],
  sand:['#b99e81','#91775d','#f5ead8','#6b7a6f','#69554a','#b5a595'],
  mint:['#9fc4a7','#72a292','#fbf1d8','#8396aa','#e1e7cf','#c4bfab'],
  chalk:['#e7dfca','#b6abaa','#faf3ef','#7b7592','#cab6c5','#b1a6b3'],
  uniform:['#4d816e','#305f56','#e8e4cf','#3d5260','#d1cdc3','#828783'],
};

// The distant atlas uses the same outfit and skin swatches as the close-range rig.
const skins=['#f9e3d1','#ecd1a8','#e1ba94','#fcebdc','#f0ccaa','#e6be8b','#f4d8bf','#deb486','#f7dfc3','#f1cba7','#e9c49e','#e2b68d'];
const hairColors=['#2e2429','#39292a','#423139','#4b332e','#544047','#36262c','#57474a','#3d2c26'];
const grayHair=['#aaa0a6','#6f666d','#8c848c','#cac1be'];
const ageLabel={infant:'婴儿',toddler:'幼儿',child:'儿童',teen:'青少年',young:'青年',adult:'中年',senior:'长者'};
export const residentPatterns=['纯色','条纹','格纹','圆点','图形印花','菱格','碎花'];
const patternCode={solid:0,stripe:1,plaid:2,dot:3,graphic:4,argyle:5,floral:6};

function profile(age,gender,cut,hair,palette,print,color,change={}){
  const child=age==='child'||age==='toddler'||age==='infant';
  const [top,hem,lining,pants,shoe,sole]=palettes[palette];
  const shape=cuts[cut];
  const shoulder=(child?.143:gender==='female'?.151:.169)+(age==='adult'?.006:0);
  const waist=(gender==='female'?.122:.137)+(age==='adult'?.012:0)+(age==='toddler'?.009:0);
  return {...shape,age,child,gender,cut,hair,palette,top,hem,lining,pants,shoe,sole,
    skin:skins[color%skins.length],hairColor:age==='senior'?grayHair[color%grayHair.length]:hairColors[color%hairColors.length],
    pattern:patternCode[print],shoulder,waist,leg:shape.wide?.085:child?.066:.065,
    name:ageLabel[age],...change};
}

// Keep every age and gender represented in the shared catalogue consumed by the street and the atlas.
const residents=[
  ['toddler','female','overalls','pigtails','apricot','dot',8],
  ['toddler','male','hoodie','curl','mint','graphic',9],
  ['toddler','female','dress','bob','violet','floral',10],
  ['toddler','male','overalls','crop','melon','stripe',11],
  ['toddler','female','track','pony','peony','solid',1],
  ['toddler','male','cargo','sweep','sky','plaid',2],

  ['child','male','cargo','crop','reference','solid',9,{name:'蓝白短袖与工装短裤',shoulder:.151,waist:.126}],
  ['child','female','cardigan','braids','peony','solid',8,{name:'粉色针织开衫',collar:true,waist:.115}],
  ['child','male','hoodie','quiff','moss','graphic',11],
  ['child','female','skirt','pigtails','apricot','plaid',10,{glasses:'round'}],
  ['child','male','overalls','curl','cobalt','stripe',6],
  ['child','female','track','pony','mint','dot',2],

  ['teen','female','skirt','wave','violet','plaid',1],
  ['teen','male','hoodie','quiff','cobalt','graphic',5],
  ['teen','female','track','pony','spruce','stripe',2],
  ['teen','male','cargo','crop','mint','solid',6,{glasses:'round'}],
  ['teen','female','hoodie','bob','melon','dot',3],
  ['teen','male','track','sidepart','ink','solid',7],

  ['young','female','coat','pony','oat','solid',0,{name:'奶油色外套与阔腿裤'}],
  ['young','male','jacket','sweep','slate','solid',4,{name:'短夹克与直筒牛仔裤'}],
  ['young','female','dress','wave','fern','floral',1],
  ['young','male','shirt','quiff','sky','stripe',6,{glasses:'square'}],
  ['young','female','cardigan','pixie','berry','argyle',2],
  ['young','male','tee','curl','clay','graphic',7],

  ['adult','female','cardigan','bun','plum','floral',4],
  ['adult','male','polo','sidepart','marine','stripe',5],
  ['adult','female','coat','bob','chalk','plaid',3,{glasses:'square'}],
  ['adult','male','shirt','sweep','moss','plaid',0],
  ['adult','female','dress','wave','ink','dot',6],
  ['adult','male','jacket','pixie','sand','solid',7],

  ['senior','female','cardigan','bun','plum','argyle',8,{glasses:'round'}],
  ['senior','male','jacket','sparse','slate','solid',9,{glasses:'square'}],
  ['senior','female','coat','bob','mist','plaid',10],
  ['senior','male','polo','sidepart','spruce','stripe',11],
  ['senior','female','cardigan','wave','chalk','floral',3],
  ['senior','male','shirt','sparse','sky','solid',2],

  ['infant','female','romper','fuzz','peony','dot',8],
  ['infant','male','romper','fuzz','sky','stripe',9],
  ['infant','female','romper','fuzz','mist','floral',10],
  ['infant','male','romper','fuzz','mint','dot',11],
];

// One second-grader across all four wardrobe slots. Only clothing changes.
const playerLooks=[
  ['cargo','reference','solid','蓝白校服与短裤'],
  ['track','clay','solid','砖红运动服'],
  ['overalls','cobalt','stripe','条纹背带裤'],
  ['polo','fern','solid','青草绿翻领衫'],
].map(([cut,palette,pattern,name])=>['child','male',cut,'crop',palette,pattern,8,
  {name:'小猪沾 · '+name,years:7,baseFace:6,waist:.121,shoulder:.146,schoolbag:true}]);
const staffLooks=[
  ['young','female','cardigan','bob','uniform','solid',0,{name:'门店工作装',badge:true}],
  ['adult','male','shirt','sidepart','uniform','solid',5,{name:'门店工作装',badge:true}],
];
const physiques=['slim','average','full','broad'];
const heightFactors=[.94,1.008,1.062];
export const residentProfiles=residents.concat(playerLooks,staffLooks).map((args,design)=>{
  const look=profile(...args);
  const local=Math.floor((design%6)/2),family=Math.floor(design/6);
  // Distribute stature separately from shoulder and waist shapes across each age group.
  const citizen=design<residents.length;
  const adult=look.age==='young'||look.age==='adult';
  const varied=physiques[(local*3+family+(look.gender==='female'?1:0))%physiques.length];
  const physique=citizen&&adult&&local===1?(look.gender==='female'?'curvy':'athletic'):citizen?varied:'average';
  const heightFactor=citizen?heightFactors[(local*2+family)%heightFactors.length]:1;
  const faceIdentity=design>=residents.length&&design<residents.length+playerLooks.length?residents.length:design;
  return {...look,design,faceIdentity,physique,heightFactor};
});
export const residentAtlasColumns=8;
export const residentAtlasRows=2*Math.ceil(residentProfiles.length/residentAtlasColumns);
export const residentFaceVariants=4;

export const swimmerProfiles=[19,20,23,24,25,28].map((resident,index)=>{
  const source=residentProfiles[resident],cap=['#edd15f','#d78a75','#5fa0bf','#ede9dc','#6ea48f','#a58cc2'][index];
  const suit=['#234a61','#4a7775','#575092','#a95a57','#46618e','#327386'][index];
  const {faceIdentity,baseFace,faceVariant}=alternateResidentFace(source,index%residentFaceVariants);
  return {age:source.age,gender:source.gender,faceIdentity,baseFace,faceVariant,
    skin:source.skin,physique:source.physique,heightFactor:source.heightFactor,shoulder:source.shoulder,waist:source.waist,
    design:residentFaceVariants*residentProfiles.length+index,child:false,name:'成人泳客',palette:source.palette,pattern:0,
    cut:'swim',hair:'swimCap',hairColor:cap,glasses:'goggles',top:suit,pants:suit,hem:'#b7c8ca',sleeve:1.139,cloth:1,leg:.065};
});

export function alternateResidentFace(look,variant=1){
  const player=look.design>=residents.length&&look.design<residents.length+playerLooks.length;
  if(player||variant===0)return look;
  return {...look,faceVariant:variant,baseFace:look.faceIdentity,faceIdentity:variant*residentProfiles.length+look.design};
}

export function residentSelector(random=Math.random){
  const citizens=residentProfiles.slice(0,residents.length);
  const byAge=(...ages)=>citizens.filter(person=>ages.includes(person.age));
  const adults=byAge('young','adult','senior');
  const activewear=new Set(['track','tee','hoodie','cargo','polo']);
  const athletes=byAge('teen','young','adult').filter(person=>activewear.has(person.cut));
  const groups={adult:adults,senior:byAge('senior'),child:byAge('child'),toddler:byAge('toddler'),infant:byAge('infant'),
    pedestrian:[...adults,...byAge('young','adult','teen','child')],
    rider:adults.filter(person=>!person.skirt),
    athlete:athletes,
    staff:residentProfiles.slice(residents.length+playerLooks.length)};
  const bags={};
  return (style,child,role)=>{
    if(role==='player')return residentProfiles[residents.length+style];
    const key=style==='checkout'?'staff':child?'child':role??'adult';
    const choices=groups[key]??adults;
    if(key==='rider'&&Number.isInteger(style?.rider))return choices[(style.rider*7)%choices.length];
    if((key==='staff'||key==='adult')&&Number.isInteger(style?.staff))return choices[style.staff%choices.length];
    if(!bags[key]?.length){
      const bag=choices.slice();
      for(let i=bag.length-1;i>0;i--){
        const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];
      }
      bags[key]=bag;
    }
    return bags[key].pop();
  };
}
