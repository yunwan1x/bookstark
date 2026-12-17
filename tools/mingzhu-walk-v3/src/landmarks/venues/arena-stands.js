import {interiorFinish,interiorLight} from '../../buildings/interior-finishes.js';
import {printBoard,printMarquee} from '../landmark-kit.js';
import {actor,day,seatActor,walk} from '../../gameplay/daily-life.js';
import {matchFrame} from '../../world/neighborhood-scenes.js';

const start=10.054,width=1.05,rows=6,end=start+rows*width;
const seatPitch=1.09,aisles=[-8.72,0,8.72],halfAisle=.67;
const tread=.218,maxZ=17.73;
const gray='#9b9e97',metal='#768b8e',cream='#e4d4b4';
const riser=row=>.30+.65*row;
const rowAt=x=>Math.min(rows-1,Math.floor((Math.abs(x)-start)/width));
const aisleAt=z=>aisles.some(a=>Math.abs(a-z)<halfAisle);
const hasSeat=index=>Math.abs(index)<=15&&index%8!==0;

export const arenaEntry={x:-8.6,z:10.5,yaw:Math.atan2(8.6,12.43-10.5)};
export function arenaExitAt(x,z){return x> -10.03&&x< -8.32&&Math.abs(z-arenaEntry.z)<1.52;}

// Game wayfinding only. Keep the floor, stair edges and return point aligned
// with the playable hall, not a real venue seating chart or exit plan.
export function drawArenaMap(g,x,z,yaw){
  const px=v=>98+5*v;
  g.save();
  g.fillStyle='#20383e';g.fillRect(0,0,196,196);
  g.fillStyle='#415a5a';g.fillRect(10,px(-maxZ),176,10*maxZ);
  g.fillStyle='#956a44';g.fillRect(px(-7.5),px(-14),75,140);
  g.lineWidth=1.3;g.strokeStyle='#f5e8cd';g.strokeRect(px(-7.5),px(-14),75,140);
  g.beginPath();g.moveTo(px(-7.5),98);g.lineTo(px(7.5),98);g.stroke();g.beginPath();g.arc(98,98,9,0,Math.PI*2);g.stroke();
  for(const side of [-1,1])g.strokeRect(px(-2.45),px(side*14),24.5,-side*29);
  g.textAlign='center';g.textBaseline='middle';g.font='bold 12px sans-serif';
  for(const side of [-1,1]){
    const left=px(side<0?-end:start),width=5*(end-start);
    g.fillStyle='#2b5064';g.fillRect(left,px(-maxZ),width,10*maxZ);
    for(const [i,aisle] of aisles.entries()){
      g.fillStyle='#e3bd65';g.fillRect(left,px(aisle-halfAisle),width,10*halfAisle);
      g.fillStyle='#fff';g.fillText((side<0?'A':'B')+(i+1),left+width/2,px(aisle)-12);
    }
  }
  g.fillStyle='#f4f4e8';g.fillText('综合体育馆 · 游戏导览',98,15,134);
  const ex=px(arenaEntry.x),ez=px(arenaEntry.z);
  g.fillStyle='#86ebca';g.fillRect(ex-5,ez-7,6,14);g.fillRect(ex-4,ez,3,180-ez);
  g.fillRect(ex-4,179,11,3);g.fillText('连桥出口',ex+35,181,54);
  const u=px(x),v=px(z);
  g.translate(u,v);g.rotate(-yaw);
  g.beginPath();g.moveTo(0,9);g.lineTo(-5,-5);g.lineTo(0,-3);g.lineTo(5,-5);g.closePath();
  g.fillStyle='#fff283';g.strokeStyle='#152733';g.lineWidth=1.6;g.fill();g.stroke();
  g.restore();
}

export function standsFloor(x,z){
  const d=Math.abs(x);
  if(d>17.54||Math.abs(z)>maxZ)return null;
  if(d<start)return 0;
  if(d>=end)return riser(rows-1);
  const row=rowAt(x),offset=d-start-row*width;
  if(aisleAt(z)){
    const previous=row===0?0:riser(row-1);
    return previous+(riser(row)-previous)*Math.min(3,1+Math.floor(offset/tread))/3;
  }
  const seat=Math.round(z/seatPitch);
  if(offset>.57&&hasSeat(seat)&&Math.abs(z-seat*seatPitch)<.38)return null;
  return riser(row);
}

export function standSeat(x,z,y){
  const distance=Math.abs(x),row=rowAt(x),index=Math.round(z/seatPitch);
  if(distance<start||distance>=end||!hasSeat(index)||Math.abs(z-index*seatPitch)>.66||Math.abs(y-riser(row))>.14)return null;
  const zone=z< -4.36?1:z>4.36?3:2;
  return {x:Math.sign(x)*(start+row*width+.78),z:index*seatPitch,y:riser(row),yaw:Math.sign(x)*-Math.PI/2,
    section:(x<0?'A':'B')+zone,row:row+1,number:index+16};
}

export function arenaStands(T,k){
  const concrete=interiorFinish(T,'concrete'),rubber=interiorFinish(T,'rubberDeck'),coat=interiorFinish(T,'powderCoat');
  const step=(x,z,length,depth,h,tint=gray)=>k.finishBox(concrete,x,h*.5-.05,z,length,h+.08,depth,tint);
  for(const side of [-1,1]){
    const splits=[-18,...aisles.flatMap(z=>[z-halfAisle,z+halfAisle]),18];
    for(let row=0;row<rows;row++){
      const x=start+row*width,top=riser(row),previous=row===0?0:riser(row-1);
      for(let zone=0;zone<splits.length;zone+=2){
        const [low,high]=splits.slice(zone,zone+2);
        step(side*(x+width/2),(low+high)*.5,width,high-low,top);
      }
      for(const aisle of aisles)for(let i=0;i<3;i++){
        const low=i*tread,high=i===2?width:(i+1)*tread,yy=previous+(top-previous)*(i+1)/3;
        step(side*(x+(low+high)*.5),aisle,high-low,halfAisle*2,yy,'#9ca39e');
        k.finishBox(rubber,side*(x+low+.04),yy+.002,aisle,.080,.027,halfAisle*1.95,'#d0b374');
      }
      // Compress the courtside bands into six playable rows.
      const colour=row<4?'#df6059':'#6c9fc8';
      for(let seat=-15;seat<=15;seat++){
        if(!hasSeat(seat))continue;
        const z=seat*seatPitch,sx=side*(x+.79);
        k.box(sx,top+.16,z,.12,.29,.54,'#5b6768');
        k.finishBox(coat,sx,top+.31,z,.39,.105,.57,colour);
        k.finishBox(coat,sx+side*.17,top+.54,z,.074,.41,.56,colour,0,0,side*.105);
        k.box(sx-side*.165,top+.36,z,.022,.022,.18,'#c3d0c3');
      }
    }
    const upperX=(end+17.82)*.5;
    step(side*upperX,0,17.82-end,36,riser(rows-1));
    k.finishBox(rubber,side*upperX,riser(rows-1)+.003,0,.83,.025,35.7,'#a5a89a');
    k.rod(side*17.61,4.46,-17.72,side*17.61,4.46,17.72,.056,metal);
    for(let i=-5;i<=5;i++)k.rod(side*17.61,3.55,i*3.35,side*17.61,4.47,i*3.35,.051,metal);
    for(const [i,z] of aisles.entries()){
      const letter=side<0?'A':'B',target=letter+(i+1);
      k.box(side*10.22,.99,z-1.0,.105,1.98,.08,metal);
      k.box(side*10.22,1.85,z-1.0,.112,.78,.72,'#3f676c');
      k.face(side*10.144,1.85,z-1.0,.68,.72,printBoard({tag:'看台',title:target,sub:'由此上楼',color:'#3c676b'}),-side*Math.PI/2,true,256);
      k.face(side*17.61,4.91,z,1.36,.65,printBoard({tag:'观众看台',title:target,sub:'楼梯入口　↓',color:'#365e66'}),-side*Math.PI/2,true,256);
    }
  }
  const exitX=-9.72,exitZ=arenaEntry.z;
  k.finishBox(concrete,exitX,.041,exitZ,1.04,.085,3.45,'#ababa0');
  k.finishBox(rubber,exitX+.29,.028,exitZ,.54,.056,2.88,'#7c9393');
  for(const dz of [-1.48,1.48])k.finishBox(coat,exitX,1.54,exitZ+dz,.33,3.05,.24,'#687e80');
  k.finishBox(coat,exitX,2.82,exitZ,.31,.30,3.22,'#51676d');
  k.finishBox(interiorLight(T),exitX+.05,2.646,exitZ,.13,.034,2.89,'#f6dfb1');
  k.face(exitX+.163,2.82,exitZ,2.93,.27,printMarquee({tag:'出口',title:'连桥出口',sub:'外部广场',color:'#325d59'},10.85),Math.PI/2,true,384);
}

export function arenaAudience(ctx,root){
  const spectators=[[-1,1,-10,0],[-1,2,-7,0],[-1,4,10,2],[-1,5,11,2],
    [1,1,-9,0],[1,2,-3,1],[1,3,3,1],[1,4,7,2],[1,5,11,2]].map(([side,row,index,aisle],i)=>{
    const person=actor(ctx,root,i%4);
    person.group.name='体育馆 · 观众 '+(i+1);
    const aisleZ=aisles[aisle],z=index*seatPitch;
    const walkX=side*(start+row*width+.48),seat=standSeat(walkX,z,riser(row));
    return {person,side,aisleZ,walkX,seat,delay:2+i*1.51};
  });
  return {
    occupied(seat){return spectators.some(p=>p.person.group.visible&&p.person.group.userData.seated&&p.seat.x===seat.x&&p.seat.z===seat.z);},
    update(time){
      const phase=matchFrame(),clock=day.time%88;
      for(const [i,{person,side,aisleZ,walkX,seat,delay}] of spectators.entries()){
        const group=person.group;
        group.visible=phase==='practice'?i<3:phase==='entry'?clock>delay:phase==='exit'?clock<77+delay*.42:true;
        group.userData.seated=false;
        if(!group.visible)continue;
        const progress=phase==='entry'?Math.min(1,(clock-delay)/9):phase==='exit'?Math.max(0,1-(clock-60-delay*.42)/9):1;
        if(progress>=1){
          seatActor(person,time,seat.x,seat.z,seat.yaw,seat.y+.35-.878*person.stride);
          group.userData.seated=true;
          if(phase==='play'&&i%3===0){person.rig.armR.rotation.x=-.82-.23*Math.sin(time*3.2+i);person.rig.forearmL.rotation.x=-.67;}
        }else{
          const onStairs=progress<.71,t=onStairs?progress/.71:(progress-.71)/.29;
          const x=onStairs?(side*9.30+(walkX-side*9.30)*t):walkX;
          const z=onStairs?aisleZ:aisleZ+(seat.z-aisleZ)*t;
          const direction=onStairs?side*Math.PI/2:seat.z>aisleZ?0:Math.PI;
          walk(person,time,x,standsFloor(x,z)??seat.y,z,direction+(phase==='exit'?Math.PI:0),.7);
        }
      }
    },
  };
}
