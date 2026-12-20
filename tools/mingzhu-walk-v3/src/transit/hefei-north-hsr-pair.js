// One companion on the mapped opposite Hefei–Fuzhou running line near Hefei North.
// These are world-simulation slots, not railway timetables or an operator claim.
const outward='666209500',inward='444747951',name='合福高速线';
const reserve=145,automationSpeed=66,passSeconds=45.75,passDistance=1180;
const wrap=(x,p)=>((x%p)+p)%p;
function samePoints(a,b){
 return a===b||a.length===b.length&&a.every((p,i)=>p.length===b[i].length&&p.every((v,j)=>v===b[i][j]));
}
function isAnchor(a,b){return a?.length===3&&a.every((v,i)=>v===b[i]);}

export function hefeiNorthHsrPair(data,linePose){
 const rows=data.rail, trains=data.train;
 const a=rows.find(r=>r[0]===outward),b=rows.find(r=>r[0]===inward);
 if(a?.[1]!==name||b?.[1]!==name||a[2]!==1||b[2]!==1)return null;
 const up=a[3],down=b[3];
 if(!up?.length||!down?.length||!isAnchor(up[0],[5531.3,-18837.1,0])||
    !isAnchor(up.at(-1),[5315.1,-14493.1,7.5])||!isAnchor(down[0],[5314.6,-14497.9,7.5])||
    !isAnchor(down.at(-1),[5526.2,-18837.1,0]))return null;
 // No substitute/same-track clone and no second new actor if the surveyed return is already running.
 // Index 3 is the existing fixed phase slot; re-survey the meets if the source table changes.
 const matching=trains.flatMap(([label,points],i)=>label===name&&samePoints(points,up)?[i]:[]);
 const reversed=down.slice().reverse();
 if(matching.length!==1||matching[0]!==3||trains.some(([,p])=>samePoints(p,down)||samePoints(p,reversed)))return null;
 const path=linePose(down),originalLength=linePose(up).length;
 if(Math.abs(originalLength-4656.7008597586455)>.005||Math.abs(path.length-4649.5278617167205)>.005)return null;
 const period=(originalLength+reserve)/automationSpeed;
 const cycleDistance=path.length+reserve,speed=cycleDistance/period;
 const offset=wrap(passDistance-passSeconds*speed,cycleDistance);
 // Use the unchanged original period. An independently rounded period lets the meets
 // drift into the tighter bends. The paired actor advances for the whole visible trip.
 return {name,kind:'emu',stockId:name+'·对向',train:true,path,period,
  headAt:time=>wrap(wrap(time,period)*speed+offset,cycleDistance)};
}
