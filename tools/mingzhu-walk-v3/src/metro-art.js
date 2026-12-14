export {metroControls} from './metro-guide.js';
export {metroPassage} from './metro-passage.js';
import {landmarkKit} from './landmark-kit.js';
export {stationSystem} from './metro-kit.js';
import {stationProfile} from './metro-kit.js';
import {interiorFinish,interiorLight} from './interior-finishes.js';

// The concourse geometry stays in place while the service and station change.
export function stationArt(T,m,hall){
 let group,last;
 return (line,name)=>{
  const id=line+' · '+name;
  if(!name||last===id)return;
  last=id;
  if(group){
   hall.remove(group);
   for(const o of group.children)if(o.isInstancedMesh)o.dispose();
    else {o.material.map.dispose();o.material.dispose();}
  }
  group=new T.Group();group.name='station-art-'+id;hall.add(group);
  const k=landmarkKit(T,m,group,()=>0),profile=stationProfile(line,name);
  const {seed,mode,base,accent,finish,pitch,color}=profile;
  const motif=['wave','lake'].includes(mode)?0:mode==='book'?1:mode==='arch'?2:3;
  const panel=interiorFinish(T,finish),lamp=interiorLight(T);
  group.userData.profile=profile;
  // Keep the lift, landings and the level-change openings clear. The rails
  // follow the station axis. Only the finish and rib profiles change.
  const spectrum=['#6fa3e5','#9384d5','#d779ac','#f4927d','#ffc463','#84cfbe'];
  const rise=(x,z)=>mode==='lake'?.32*Math.cos(.89*z+.15*x):
   mode==='wave'?.25*Math.sin(.64*z+.17*x):
   mode==='book'?.16*(Math.abs(z)%2):mode==='grid'?.02:mode==='arch'?-.011*z*z:
   mode==='fan'||mode==='prism'?.21*Math.cos(.45*x+.6*Math.abs(z)):.13*Math.cos(x*.38);
  for(const side of [-1,1]){
   for(let i=0;i<6;i++){
    const z=(i+.48)*side;
    const paint=mode==='prism'?spectrum[i]:i%3===0?base:accent;
    for(let j=0;j<Math.ceil(44/pitch);j++){
     const x=-24+j*pitch,y=-2.93+rise(x,z);
     const tilt=(rise(x+pitch,z)-rise(x,z))/pitch;
     const thick=mode==='book'?.24:mode==='grid'?.1:.14;
     k.finishBox(panel,x,y,z,pitch-.018,thick,mode==='book'?.22:.76,paint,0,0,tilt);
     if(mode==='prism'||i%2===0)k.finishBox(lamp,x,y-thick*.5-.01,z-.31*side,pitch-.045,.021,.048,
      mode==='prism'?spectrum[i]:'#f7f1dc',0,0,tilt);
    }
   }
   // Platform light strips sit inboard of the screen doors.
   for(let x=-45;x<46;x+=3){
    const y=-10.14+.069*Math.cos(x*.3);
    k.finishBox(panel,x,y,side*2.73,2.95,.13,.45,mode==='prism'?spectrum[(x+45)/3%6]:base);
    k.finishBox(lamp,x,y-.076,side*2.73,2.78,.018,.074,'#fff5d5');
   }
  }
  const mural=(g,w,h)=>{
   const sky=g.createLinearGradient(0,0,w,h);
   sky.addColorStop(0,'#112d38');sky.addColorStop(.92,color);g.fillStyle=sky;g.fillRect(0,0,w,h);
   g.fillStyle=accent;g.beginPath();g.arc(w*.81,h*.32,h*.19,0,Math.PI*2);g.fill();
   g.save();g.globalAlpha=.67;g.fillStyle='#102e38';
   for(let j=0;j<32;j++){
    const top=h*(.42+Math.sin(seed+j*17)*.16);
    g.fillRect(w*(.52+j*.016),top,w*.013,h);
   }
   g.restore();
   for(let j=0;j<11;j++){
    g.strokeStyle=j%2?accent:'#fff8df';g.lineWidth=1.75;g.beginPath();
    for(let i=0;i<=w;i+=3){
     const x=i/w,y=motif===0?Math.sin(14*x+seed+j*.2)*.08:motif===1?Math.abs(Math.sin(x*11+j*.04))*.18:
      motif===2?-.36*x*x:Math.sin(x*6+j*.05)*.12;
     g.lineTo(i,h*(.72+j*.025+y));
    }
    g.stroke();
   }
   g.fillStyle=accent;g.font='bold '+h*.103+'px sans-serif';g.fillText('合肥轨道交通    /    '+line+' 号线',w*.054,h*.23);
   g.fillStyle='#fff';g.font='bold '+h*.30+'px sans-serif';g.fillText(name,w*.05,h*.59,w*.48);
  };
  for(const side of [-1,1]){
   for(const x of [-23,-15,-7,1,9,17,25]){
    k.box(x,-4.48,side*4.72,1.04,.35,.88,color);
    k.box(x,-4.73,side*4.72,1.05,.06,.89,accent);
   }
   for(const x of [-17,11]){
    k.face(x,-5.48,side*7.36,8,2.05,mural,side>0?Math.PI:0,true,896);
   }
   if(mode==='grid'||mode==='book')for(let x=-23;x<20;x+=pitch*2)
    k.finishBox(panel,x,-3.19,side*3,.116,.085,6,mode==='book'?base:'#d0d9e2');
   k.box(0,-9.99,side*3.6,48,.11,.14,color);
   k.box(0,-10.06,side*3.6,48,.04,.14,accent);
  }
  k.finish();
 };
}
