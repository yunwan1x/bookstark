// Dimensions in metres. A frame owns the wheel contact patch, posture and
// clearance. Only compatible trim sets can be fitted to each frame.
const forms=[
 // key, title, rolling radius, tube radius, half wheelbase, grips y/z, lean, metres/s, badge, paint, equipment
 ['light','轻便电自',.286,.042,.544,1.071,.322,.31,4.6,[4,5,8,14],['#acc8b3','#e3caa2','#d7dfdf','#b4c8db'],['groceries','pillion','bare','basket']],
 ['retro','复古电摩',.269,.061,.582,1.053,.315,.32,4.8,[5,8,4,5],['#c75e48','#a5c8c0','#efdaba','#89678a'],['trunk','pillion','basket','bare']],
 ['naked','简约电自',.304,.049,.566,1.045,.349,.38,5.2,[7,6,7,16],['#c7cccd','#42776b','#b43533','#353e4d'],['rack','basket','trunk','bare']],
 ['sport','运动电摩',.307,.067,.612,1.012,.366,.46,5.6,[6,4,7,8],['#343b44','#d65f34','#dfe6e6','#4066a5'],['visor','bare','trunk','visor']],
 ['family','接送电动车',.28,.052,.597,1.066,.305,.30,4.2,[8,5,4,14],['#a7bdcd','#efc4bc','#887461','#72978c'],['child','groceries','pillion','child']],
 ['city','通勤自行车',.341,.026,.542,1.067,.323,.37,3.5,[18,19,18,19],['#3c8176','#7e97b1','#d9ad71','#954742'],['basket','pannier','groceries','rack']],
 ['classic','复古自行车',.352,.028,.566,1.084,.305,.33,3.3,[19,18,19,18],['#243f42','#ac6150','#e2ceab','#8199a0'],['pannier','basket','rack','groceries']],
 ['fold','折叠自行车',.25,.027,.501,1.042,.347,.39,3.7,[20,19,20,20],['#daa13a','#6d94a8','#b74240','#30373b'],['bare','bag','rack','bag']],
 ['mtb','山地自行车',.365,.036,.565,.991,.387,.54,4.4,[21,22,21,22],['#95b7bf','#454c43','#be532f','#bbc463'],['bottle','bag','bare','bottle']],
 ['road','公路自行车',.343,.018,.509,.929,.415,.64,5.4,[22,21,21,22],['#dcdedf','#43488d','#c12739','#363e49'],['bottle','bare','bottle','bag']]
];
export const extraBadges=['凤凰','永久','大行','捷安特','美利达'];
const ranges={},basketTrims={};
const coats=5;
export function addPrivateCycles(cycles){
 for(const [frame,title,radius,tyre,base,barY,barZ,lean,pace,tiles,paints,fits] of forms){
  ranges[frame]=cycles.length;
  basketTrims[frame]=fits.indexOf('groceries');
  const colours=[...paints,frame==='road'||frame==='sport'?'#209d96':'#eee8dc'];
  for(let i=0;i<fits.length;i++){
   const tile=tiles[i],brand=tile<18?cycles[tile].brand:extraBadges[tile-18],fit=fits[i];
   const electric=tile<18,athletic=frame==='road'||frame==='mtb';
   const basket=fit==='groceries'||fit==='basket'||frame==='family'||frame==='light'&&fit==='pillion';
   const shape=cycles.length;
   for(let j=0;j<coats;j++)cycles.push({id:cycles.length,shape,tile,private:true,civil:true,brand,title:brand+title,electric,frame,fit,paint:colours[j],
    tyre,radius,base,barY,barZ,lean,pace,basket,athletic,
    grip:frame==='mtb'?.284:frame==='road'?.185:.218,trim:i,
    accent:frame==='sport'?['#96ce57','#292d31','#a5373e','#e9cf64'][i]:
     frame==='retro'||frame==='classic'?'#f2e4c7':['#d7dbd7','#514b47','#eadab4','#becdda'][i]});
  }
 }
}

// The keys are gameplay weights, not a city traffic survey. Do not draw a
// second random number on tile load or when the passenger changes views.
export function cycleShift(minute){
 return minute<360||minute>=1320?'night':minute<575?'morning':minute<660?'day':
  minute<810?'lunch':minute<990?'day':minute<1080?'school':minute<1200?'dinner':'evening';
}
export function privateId(seed,zone,shift='day',mode){
 const leisure=zone==='park'||zone==='lake',local=zone==='school'||zone==='home'||zone==='old';
 const school=local&&(shift==='morning'||shift==='school');
 const electric=mode??seed%100<(leisure?39:school?80:local?71:66);
 const pick=(seed>>>8)%100;
 const frame=electric?
   pick<(school?43:local?25:8)?'family':pick<(school?66:local?56:28)?'light':
   pick<(local?76:46)?'retro':pick<(leisure?65:81)?'naked':'sport':
   pick<(leisure?36:local?12:18)?'mtb':pick<(leisure?65:local?17:29)?'road':
   pick<(leisure?76:local?34:57)?'fold':pick<(leisure?87:local?59:72)?'classic':'city';
 let trim=(seed>>>17)%4;
 if(school&&frame==='family')trim=seed&4096?0:3;
 if(local&&shift==='day'&&(seed&8192)&&basketTrims[frame]>=0)trim=basketTrims[frame];
 return ranges[frame]+trim*coats+(seed>>>23)%coats;
}

// The body is baked once per trim and detail level, including the lettering.
// Local +z is forward. Controls and saddles share the rider rig's coordinates.
export function personalFrame(s,{box,bulb,rod,part,decal},coarse,moving){
 const {frame,paint:p,fit,accent:a,electric:e,athletic,base:b,radius:y,barY:h,barZ:z,grip:g}=s;
 const rim='#aebbc2',dark='#232d35',black='#22272a',light='#fff2c5',red='#cc3c34';
 const retro=frame==='retro',sport=frame==='sport',classic=frame==='classic',fold=frame==='fold';
 const leather=retro||classic?'#814d36':s.trim===1?'#57473f':black;
 const fork=fold?.573:e?.823:.806;
 for(const side of [-1,1]){
  const x=side*(e?.075:.059);
  rod(athletic?dark:p,x,y,b,x*.58,fork,.405,e?.049:athletic?.041:.029);
  if(frame==='mtb'||sport){
   rod(rim,x*.82,y+(fork-y)*.46,b+(.405-b)*.46,x*.58,fork,.405,.058);
   rod(dark,x,y,b,x*.79,y+(fork-y)*.56,b+(.405-b)*.56,.069);
  }
  if(!coarse){
   rod(dark,x,y,-b,x,.36,e?-.22:-.055,e?.063:.032);
   if(e)rod(rim,x*1.24,y,-b,x*1.6,.707,-.42,.037);
  }
 }
 rod(fold?rim:dark,0,fork-.02,.405,0,h-.014,z+.029,e?.058:fold?.046:.036);
 for(const k of [-1,1]){
  const x=k*g;
  rod(athletic?dark:rim,0,h-.018,z+.03,x,h,z,.027);
  if(frame==='road'){
   rod(dark,x,h,z-.04,x,h,z+.066,.035);
   rod(dark,x,h,z+.066,x,h-.103,z+.094,.034);
   rod(dark,x,h-.103,z+.094,x,h-.148,z+.014,.034);
   rod(dark,x,h-.148,z+.014,x,h-.142,z-.064,.034);
  }else rod(leather,x*.72,h,z+.012,x*1.24,h,z-.016,.041);
  if(!coarse){
   rod(rim,x*.69,h-.014,z+.025,x*1.04,h-.021,z+.051,.013);
   if(e){
    rod(dark,x*.71,h,z+.032,x*1.22,h+.131,z+.096,.015);
    bulb(dark,x*1.22,h+.131,z+.103,.118,.076,.037,0,k*.33);
    bulb('#9caeae',x*1.22,h+.134,z+.094,.101,.063,.031,0,k*.33);
   }
  }
 }
 if(e){
  const open=frame==='naked'||frame==='light',slim=frame==='light';
  box(p,0,.407,-.007,slim?.267:.355,.11,.748);
  box(dark,0,.469,.039,slim?.251:.323,.032,.553);
  if(!coarse)for(let j=0;j<5;j++)box('#596164',0,.487,.236-j*.085,.232,.008,.017);
  if(open){
   for(const k of [-1,1])rod(p,k*.104,.416,.195,k*.049,.837,.405,slim?.052:.072);
   box(slim?p:dark,0,.562,-.301,.29,slim?.233:.344,.315);
   rod(rim,0,.61,-.282,0,.80,-.29,.063);
   bulb(leather,0,.81,-.29,.315,.122,slim?.35:.43);
   rod(p,0,.729,-.367,0,.674,-.707,.063);
   box(p,0,.697,-.6,.207,.077,.295);
   for(const k of [-1,1])decal(.146*k,.564,-.299,.247,.081,k*Math.PI/2);
  }else{
   bulb(p,0,.603,-.409,.437,.446,.786,-.107);
   bulb(leather,0,.795,-.383,.391,.16,.656,-.078);
   for(const k of [-1,1]){
    bulb(a,.179*k,.574,-.427,.106,.223,.565,-.15);
    decal(.234*k,.599,-.421,.233,.076,k*Math.PI/2);
   }
   if(sport){
    box(p,0,.674,.385,.366,.537,.15,.065);
    for(const k of [-1,1])box(a,k*.147,.684,.464,.067,.393,.039,.059,0,k*.13);
   }else{
    bulb(p,0,.703,.368,.446,.638,.208,.161);
    bulb(a,0,.694,.444,.197,.515,.087,.167);
   }
  }
  const roundLamp=retro||frame==='naked';
  if(roundLamp){
   bulb(p,0,h,.422,.272,.244,.203);
   rod(rim,0,h,.47,0,h,.555,.21);rod(light,0,h,.549,0,h,.568,.177);
   if(frame==='naked')rod(dark,0,h,.564,0,h,.57,.126);
  }else{
   box(sport?dark:p,0,h-.011,.457,.342,.133,.146,-.09);
   for(const k of [-1,1])box(light,k*.071,h-.021,.535,.136,sport?.034:.061,.024,0,k*.15,k*(sport?.19:.063));
   if(fit==='visor')box('#445466',0,h+.073,.429,.278,.157,.043,-.36);
  }
  if(!coarse){
   box(dark,0,h+.024,.385,.139,.048,.088,-.44);
   box('#adcdc8',0,h+.045,.369,.119,.008,.057,-.44);
   for(const k of [-1,1])bulb('#ed9944',k*.167,h-.037,.502,.052,.042,.057);
  }
  box(red,0,.691,-.749,.178,.053,.035);
  box('#d8e6cd',0,.612,-.746,.159,.077,.017,-.22);
  if(fit==='trunk'){
   box(rim,0,.77,-.699,.377,.047,.364);
   bulb(p,0,.909,-.712,.444,.313,.387);
   box(dark,0,.911,-.718,.417,.037,.349);
   box(red,0,.945,-.902,.26,.041,.026);
  }else if(fit==='pillion'||fit==='child'||frame==='family'){
   bulb(leather,0,.805,-.635,.339,.126,.341);
   for(const k of [-1,1])rod(rim,k*.083,.69,-.589,k*.083,.769,-.692,.026);
   const child=fit==='child';
   box(child?a:p,0,child?.99:.924,-.795,.299,child?.393:.212,.08,-.08);
   bulb(leather,0,child?1.067:.948,-.759,.259,.145,.069);
   for(const k of [-1,1]){
    rod(dark,.132*k,.793,-.566,.133*k,.94,-.764,.034);
    if(child){
     box(p,.146*k,.916,-.648,.037,.167,.26);
     box(dark,.181*k,.497,-.492,.097,.033,.164);
     rod(rim,.173*k,.768,-.512,.181*k,.5,-.477,.025);
    }
   }
  }else if(fit==='rack')box(rim,0,.75,-.614,.246,.042,.331);
 }else{
  const top=fold?.501:frame==='mtb'?.596:.714;
  const post=-.055-(top-.345)*.283;
  for(const k of [-1,1]){
   rod(p,.052*k,y,-b,0,.345,-.055,.031);
   rod(p,.052*k,y,-b,0,top,post,.026);
  }
  rod(p,0,.345,-.055,0,top+.051,post-.014,fold?.062:.047);
  rod(fold?rim:dark,0,top,post,0,.875,-.211,.033);
  bulb(leather,0,.891,-.203,athletic?.167:.213,.077,.261);
  if(fold){
   rod(p,0,.472,-.104,0,.563,.407,.083);
   box(dark,0,.514,.127,.09,.105,.072,.16);
   box(rim,.054,.517,.141,.021,.048,.105);
   box(black,0,.652,.394,.062,.028,.062);
  }else if(athletic){
   rod(p,0,.342,-.055,0,.741,.421,frame==='mtb'?.069:.055);
   rod(p,0,top,post,0,.818,.398,.046);
   rod(p,0,.714,.43,0,.839,.399,.059);
   rod(a,0,.47,.099,0,.554,.196,frame==='mtb'?.071:.058);
  }else{
   rod(p,0,.346,-.055,0,.44,.234,.055);rod(p,0,.44,.234,0,.803,.408,.054);
   if(classic){
    rod(p,0,.598,-.14,0,.586,.237,.034);
    rod(p,0,.586,.237,0,.783,.405,.034);
   }
   box(a,.075,.351,-.307,.041,.098,.513);
   decal(.097,.349,-.31,.199,.063,Math.PI/2);
  }
  if(!coarse){
   for(const k of [-1,1])rod(dark,.064,.346+k*.078,-.055,.064,y+k*.04,-b,.012);
   rod(dark,.043,.345,-.055,.067,.345,-.055,.188);
   rod(rim,.069,.345,-.055,.077,.345,-.055,.129);
   rod(dark,-.068,y,b,-.054,y,b,.143);
   rod(rim,-.073,y,b,-.067,y,b,.108);
   if(athletic||fold){
    for(const k of [-1,1])decal(k*(fold?.042:frame==='mtb'?.036:.029),fold?.537:.588,fold?.25:.24,
     fold?.15:.193,fold?.047:frame==='mtb'?.052:.041,k*Math.PI/2,-k*(fold?.179:.702));
    rod(dark,.058,y,-b,.061,y-.118,-b+.042,.032);
    rod(dark,.045,y-.118,-b+.042,.081,y-.118,-b+.042,.058);
   }
  }
  part('crank');
  for(const k of [-1,1]){
   rod(dark,.092*k,.345,-.055,.092*k,.345+k*.092,-.055,.025);
   box(dark,.137*k,.345+k*.092,-.055,.102,.027,.075);
  }
  part('frame');
  if(fold)rod(dark,0,.35,-.049,0,.56,.404,.012);
  if(fit==='bottle'){
   rod(a,0,.485,.028,0,.605,.156,.076);rod(dark,0,.605,.156,0,.628,.18,.052);
  }
  if(fit==='bag'){
   box('#394751',0,h-.092,z+.119,.267,.15,.113);
   decal(0,h-.093,z+.178,.165,.054,0);
  }
  if(!athletic&&(!fold||fit==='rack')){
   const high=y*2+.085;
   box(classic?rim:dark,0,high,-b,.158,.028,.34);
   for(const k of [-1,1])rod(rim,.069*k,y,-b,.069*k,high,-b-.114,.014);
   if(fit==='pannier')for(const k of [-1,1]){
    box(leather,.138*k,high-.12,-b,.133,.248,.283);
    box('#cfaa82',.138*k,high-.041,-b,.145,.051,.287);
    decal(.207*k,high-.126,-b,.179,.061,k*Math.PI/2);
   }
  }
  bulb(red,0,.786,-.242,.072,.038,.026);
  if(!coarse)rod(light,0,h-.037,z+.021,0,h-.037,z+.092,.057);
 }
 if(s.basket){
  const colour=classic||retro?'#b38153':dark;
  box(colour,0,.748,.616,.314,.026,.252);
  if(coarse)box(colour,0,.828,.715,.328,.157,.062);
  else{
   for(const k of [-1,1]){
    rod(colour,.181*k,.928,.477,.181*k,.928,.765,.022);
    rod(colour,-.181,.928,.621+k*.144,.181,.928,.621+k*.144,.021);
    for(const t of [.486,.561,.65,.755])rod(colour,.15*k,.743,t,.181*k,.926,t,.013);
    rod(dark,.091*k,.745,.51,.062*k,.753,.395,.024);
   }
   for(let i=-3;i<=3;i++)rod(colour,.049*i,.746,.737,.057*i,.928,.763,.014);
  }
  if(fit==='groceries'){
   bulb('#bc9865',0,.838,.622,.301,.231,.213);
   for(let i=-1;i<=1;i++)bulb(i===0?'#68834c':'#799e56',i*.062,.947,.635,.084,.176,.109,-.3,0,-i*.37);
  }
  box(colour,0,.845,.761,.234,.086,.01);
  decal(0,.845,.769,.205,.069,0);
 }
 if(!coarse&&!moving)rod(dark,-.087,.369,-.192,-.211,.019,-.321,.022);
}
