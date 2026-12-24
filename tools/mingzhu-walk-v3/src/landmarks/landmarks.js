import {southElevation,perimeterEntries} from './runyuan/runyuan-gates.js';
import {runyuanSites} from './runyuan/runyuan-gardens.js';
import {arenaPortal} from './venues/olympic-hall.js';
import {parkCourtSites} from '../gameplay/basketball-activity.js';
import {fanExercise} from '../gameplay/plaza-exercise.js';
import {plazaPigeons,d1SidewalkPigeons,citySidewalkPigeons} from '../environment/plaza-pigeons.js';
import {gardenDetails} from './chess-garden.js';
import {gateResidents} from '../characters/gate-residents.js';
import {parcelLockers} from '../gameplay/parcel-lockers.js';
import {samsWorksite} from './sams-worksite.js';
import {cityFinish} from '../rendering/city-surfaces.js';
import {landmarkKit,printBoard} from './landmark-kit.js';
import {tactileTile} from '../transit/transit-frontage.js';

import {activitySites} from '../gameplay/block-activities.js';
import {dailySites} from '../gameplay/daily-life.js';
import {matchSite,southRain} from '../world/neighborhood-scenes.js';

// Planned exterior massing from developer renders. Widths, heights and offsets are fitted,
// not surveyed or assigned to numbered buildings. Keep the construction scene separate.
const anlanForms=[
  [887,153.2,58,15.6,3.08,1,0],[972,159.8,56,15,3.14,-1,0],
  [941,2.4,58,15,3.08,1,2],[874,39,30,14,3.08,1,2],[936.6,52,38,14,3.11,1,1],
  [874.7,114.5,32,14,3.07,1,0],[935.84,115.1,40,14.2,3.10,1,1],
];
const anlanTitle='皖投·安澜府 · 住宅外观设计示意';
// The overview is a design study. The commercial massing is separate from the 15 homes;
// outlines and heights are fitted to the developer's aerial, not parcel or lease data.
function anlanSiteModel(T,m,scene,forms){
  const tray=new T.Group(),k=landmarkKit(T,m,tray,()=>0),box=k.box;
  tray.name='皖投·安澜府 · 规划地台与南侧配套';
  box(985.5,-1.03,115,287,1.54,254,'#a2a69a');
  box(985.5,-.13,82,282,.26,183,'#b3c0a8');
  box(985.5,-.13,207,282,.26,65,'#cfc9b8');
  for(const [x,z,w,d] of forms)box(x,.022,z,w+1.5,.05,d+1.5,'#899787');
  const stone='#d1d5cc',slate='#536677',glass='#7293a6';
  // West: high glazed volume with a clipped street corner and a recessed roof.
  box(894,22,213,62,44,24,glass);
  box(897,21.98,228,56,43.96,6,glass);
  box(869,21.96,225,8.485,43.92,8.485,glass,Math.PI/4);
  for(let i=0;i<=8;i++)box(869+i*7,22,231.1,.42,44.2,.3,stone);
  box(894,44.25,213,54,.58,15,slate);
  for(const x of [879,896,907])box(x,45,213,8,1.4,8,stone);
  for(const [x,z,w,d,yaw] of [[894,201,62,.82],[897,231,56,.82],[863,213,.82,24],
    [925,216,.82,30],[866,228,8.5,.82,-Math.PI/4]])box(x,44.3,z,w,1.6,d,stone,yaw);
  // Central low terraces and an eastern L. Dark roof strips do not imply equipment types.
  for(const [x,z,w,d,h,green] of [[977,211,82,30,11.4,34],[1039,216,29,40,15,0],
    [1097.5,194.5,49,19,10,43],[1114,213,16,18,9.7,12]]){
    box(x,h/2,z,w,h,d,slate);
    box(x,h,z,w+.55,.92,d+.55,stone);
    box(x,h+.5,z,w-2,.28,d-2,green?'#75895a':'#566978');
    if(green&&green<w*.6)for(const s of [-1,1])box(x+s*w*.337,h+.72,z,w*.25,.3,d-5,slate);
    box(x,h*.47,z+d/2,w+.1,.72,.75,stone);
  }
  // A green inset on the narrow roof leaves its darker perimeter intact. Design study only.
  box(1039,15.646,211.5,20.5,.016,12,'#75895a');
  k.finish();scene.add(tray);
  const batch=tray.children[0],full=batch.count,deck=3+forms.length;
  return {overview(show){batch.count=show?full:deck;},dispose(){
    tray.removeFromParent();batch.dispose();tray.clear();
  }};
}

function anlanHomes(T,m,scene,ground,preview=false){
  const root=new T.Group(),k=landmarkKit(T,m,root,()=>0);
  root.name=anlanTitle;
  // One opaque, mipmapped reflection strip: broad fixed panes and narrow divided side lights.
  const c=document.createElement('canvas');c.width=160;c.height=416;
  const g=c.getContext('2d'),sky=g.createLinearGradient(0,0,0,c.height);
  ['#85a5bc','#60839e','#344b60','#263440'].forEach((a,i)=>sky.addColorStop(i/3,a));
  g.fillStyle=sky;g.fillRect(0,0,160,416);
  function fill(color,...rect){g.fillStyle=color;g.fillRect(...rect);}
  // Static, subdued reflected rooflines behind the lower panes; no repeated lit-room stamp.
  for(const [x,y,w] of [[0,258,24],[24,227,53],[77,274,19],[96,245,39],[135,258,25]]){
    fill('#07192851',x,y,w,c.height-y);
    fill('#aec4cf36',x,y,w,2);
    fill('#07152632',x,y+2,5,c.height-y-2);
    for(let row=y+6;row<390;row+=17){
      fill('#bbd2db20',x+5,row,w-6,3);
      for(let col=x+6;col<x+w-5;col+=9)fill('#000e214a',col,row+3,6,8);
    }
  }
  for(let j=0;j<13;j++){
    const y=j*32;
    for(let i=0;i<4;i++){
      const x=i*40,u=x+(i%2?30:0);
      fill((i+3*j)%5<2?'#102d4724':'#d7e2df0c',x,y,40,32);
      fill('#142437b0',x,y,1,32);fill('#142437b0',u+(i%2?0:9),y,1,32);
      fill('#1e313ece',u,y+13,10,1);fill('#162635b8',x+20,y,1,32);
    }
    fill('#14233299',0,y,160,3);fill('#293540',0,y+28,160,4);
    fill('#849399',0,y+28,160,1);
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const glass=new T.MeshStandardMaterial({map,roughness:.32,metalness:.14,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.13});
  const lintel='#3c4852',stone='#b8b9b6',trim='#88959c';
  // Preserve the two south prototypes. The five additions fit two height bands above
  // a common 13-storey strip; only an upper window row is reused, never the whole wall.
  const skyRow=m.panel.clone(),uv=skyRow.attributes.uv,details=[];
  for(let i=0;i<uv.count;i++)uv.setY(i,1-(1-uv.getY(i))/13);
  // The eastern envelopes overlap active construction. Only the isolated plan draws them.
  const forms=preview?anlanForms.concat([
    [1018,3,32,14.8,3.11,1,1],[1080,3,58,15,3.08,-1,2],[1031.4,49.6,38,14.5,3.11,-1,1],
    [1098.4,49.4,28,14.2,3.08,-1,2],[988.46,80,38,14.8,3.11,1,1],[1040.4,109.1,33,14,3.1,1,1],
    [1102.4,106.9,36,14.4,3.1,-1,1],[1089.4,155.6,58,15.2,3.14,1,0],
  ]):anlanForms;
  for(const [x,z,w,d,step,hand,rise] of forms){
    const base=ground(x,z),sill=3.8,h=(13+rise)*step,top=sill+h;
    const box=(u,y,v,...p)=>k.box(x+hand*u,base+y,z+v,...p);
    const fine=(u,y,v,...p)=>details.push([x+hand*u,base+y,z+v,...p]);
    const wide=w>=48,bays=wide?4:w<35?2:3,mullions=wide?18:bays*5;
    const frame=wide&&!rise?[[.22,.016,0],[.39,.017,0],[.62,.029,.47],[.88,.024,4.04]]:
      wide?[[.19,.023,4.04],[.29,.021,0],[.47,.018,.47],[.79,.015,0]]:
      [[bays===2?.14:.12,.025,4.04],[.37,.026,.47],[bays===2?.74:.59,.018,0]];
    box(0,1.42,0,w-2.4,4.60,d-2.1,'#202931');
    box(0,sill+h/2,0,w-.14,h,d-.14,'#233342');
    for(let j=0;j<=13+rise;j++)(j&&j<13+rise?fine:box)(0,sill+j*step-.09,0,w+.32,.2,d+.32,lintel);
    for(const side of [-1,1]){
      for(let row=0;row<=rise;row++){
        const slab=row?skyRow:m.panel,y=base+sill+(row?12.5+row:6.5)*step,dy=row?step:13*step;
        for(let i=0;i<bays;i++)k.part(slab,glass,x+w*((i+.5)/bays-.5),y,z+side*d/2,w/bays,dy,1,
          i===1?'#d9dfeb':i===3?'#f1f3ef':'#ffffff',side>0?0:Math.PI);
        k.part(slab,glass,x+side*w/2,y,z,d,dy,1,'#d7e1e6',side*Math.PI/2);
      }
      for(let i=0;i<bays*2;i++)box(w*(i+.5-bays)/(bays*2),1.38,side*(d/2-.52),.79,4.68,.76,'#474a49');
      box(side*(w/2-.1),sill+h/2,0,.48,h,1.07,trim);
      for(const [offset,width,extra] of frame){
        const u=w*(offset-.5),y=top+extra;
        box(u,(y+sill)/2,side*(d/2+.08),w*width,y-sill,.53,stone);
        fine(u-w*width/2+.06,(y+sill)/2,side*(d/2+.354),.12,y-sill,.028,trim);
        if(extra>1)box(u,top+3.82,side*(d/2-.57),w*(width-.001),.42,1.66,stone);
        else if(extra)box((offset-1)*w/2,top+.23,side*d/2,w*offset,.46,.52,trim);
      }
    }
    box(1.7,top+1.91,0,w-4.6,3.82,d-2,'#668298');
    for(let i=0;i<=mullions;i++)fine(1.7+(w-4.6)*(i/mullions-.5),top+1.91,0,.145,3.82,d-1.86,lintel);
    box(1.7,top+3.96,0,w-3.73,.48,d-1.27,trim);
    for(const side of wide?[-1,1]:[0]){
      box(side*w*.22,top+5.18,-1.6,8.2,2.02,5.54,trim);
      box(side*w*.22,top+6.2,-1.6,8.55,.22,5.9,stone);
    }
  }
  // Draw a shorter prefix far away. Bodies, glass, crests and blade piers never disappear.
  for(const args of details)k.box(...args);
  k.finish();scene.add(root);
  if(preview){
    // Own the three batches, the cropped UV plane and the glass/texture, not shared kit assets.
    const site=anlanSiteModel(T,m,scene,forms);
    let live=true;
    return {overview:site.overview,dispose(){
      if(!live)return;
      live=false;site.dispose();root.removeFromParent();
      for(const batch of root.children)batch.dispose();
      root.clear();skyRow.dispose();glass.dispose();map.dispose();
    }};
  }
  const mass=root.children.find(msh=>msh.geometry===m.unit),full=mass.count,reduced=full-details.length;
  return (visible,fine)=>{root.visible=visible;mass.count=fine?full:reduced;};
}

// 展示水院的自然置石、低植作风格参照；轮廓按现有岛面合成，不是实测驳岸。
function anlanStoneEdge(T,k,m,x,y,z){
  // One chipped shoulder and an uneven crown; keep the wet toe below the waterline.
  const rock=new T.BufferGeometry(),pos=[],tint=[],faces=[];
  for(const [u,v,h] of [[-.5,-.28,.84],[-.42,.42,.97],[.23,.5,.93],[.5,.24,.76],[.43,-.42,.91],[-.16,-.5,1]]){
    for(const [r,t,c] of [[.9,0,.31],[1,h*.61,.84],[.75,h,1]]){
      pos.push(u*r+.09*t,t,v*r-.035*t);
      tint.push(c,c,c);
    }
  }
  for(let i=0;i<18;i+=3){
    const j=(i+3)%18;
    for(let a=i,b=j;a<i+2;a++,b++)faces.push(a,b,b+1,a,b+1,a+1);
    if(i>=3&&i<15)faces.push(2,i+2,j+2);
  }
  rock.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  rock.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  rock.setIndex(faces);rock.computeVertexNormals();
  const stone=cityFinish(m.paint.clone(),'granite');
  stone.vertexColors=stone.flatShading=true;
  for(const [u,v,w,h,d,yaw,c] of [
    [-1.08,-1.03,.94,.5,.93,.13,0x756e63],[-1.15,-.39,.72,.31,.89,2.92,0x635f5a],
    [-1.02,.38,.53,.17,1.22,.14,0x878074],[-1.13,1,.81,.29,.91,-.21,0x686763],
    [-.28,-1.04,1.13,.22,.62,.17,0x6f7068],[.7,-1.08,1.51,.28,.74,3.03,0x797166],
    [1.07,-.21,.68,.25,1.44,-.18,0x625e54],[1.03,.94,.85,.37,1.08,.2,0x746e64],
    [.29,1.16,1.17,.47,.76,2.71,0x7f786c],[-.47,1.08,.91,.23,.67,.27,0x605f5c]
  ])k.part(rock,stone,x+u,y+.055,z+v,w,h,d,c,yaw);
  for(const [u,v,h] of [[-.59,-.67,.59],[-.82,-.13,.37],[-.62,.48,.22],[-.58,.72,.39],[.44,.61,.49],[.67,.35,.34],[.73,-.4,.24],[.4,-.74,.46],[-.16,-.68,.33]])
    k.leaves(x+u,y+.12+h/2,z+v,h*1.36,h,v*3);
}

// Public display area only. Follow the base game's west screen and fixed
// roof datum, not the hillside. This decorative pass does not place a gate,
// a second map pin, or a new collision surface. No project photo is shipped.
function anlanPorchFinish(T,materials,scene,ground){
  const root=new T.Group(),k=landmarkKit(T,materials,root,()=>0);
  root.name='皖投·安澜府 · 按公开设计／展示区参照';
  root.position.set(847.1,ground(853,80),79.6);
  const dark='#302b28',bronze='#765943',rim='#b09269';
  // Thin flutes over the existing opaque pier. Leave both openings clear.
  k.box(-1.057,2.68,0,.04,5.10,6.02,dark);
  for(const side of [-1,1]){
    for(let i=0;i<15;i++)k.box(-1.097,2.69,side*(1.825+i*.081),.038,5.04,.039,i%3?bronze:'#8e6d50');
    k.box(-1.092,2.69,side*1.746,.041,5.07,.043,rim);
    k.box(-1.09,2.69+side*1.52,0,.039,.038,3.46,rim);
  }
  k.face(-1.109,2.69,0,3.42,2.96,(g,w,h)=>{
    const stone=g.createLinearGradient(0,0,w*.45,h);
    ['#ac9376','#eddbc2','#cfb595','#a89178'].forEach((c,i)=>stone.addColorStop(i/3,c));
    g.fillStyle=stone;g.fillRect(0,0,w,h);
    for(let i=0;i<60;i++){
      const x=w*(1.6*(i*.618%1)-.6);
      g.strokeStyle=i%3?'#664b3314':'#fff4cb23';g.lineWidth=1+i%3;
      g.beginPath();g.moveTo(x,0);g.lineTo(x+w*.28,h*.57);g.lineTo(x+w*(.43+.09*Math.sin(i)),h);g.stroke();
    }
    g.fillStyle='#645343';for(const v of [.206,.793]){
      g.fillRect(0,h*v,w,1);g.fillRect(w*v,0,1,h);
    }
    g.textBaseline='middle';g.textAlign='center';g.fillStyle='#403327';
    g.font='bold '+h*.103+'px serif';g.fillText('皖投·安澜府',w*.5,h*.485,w*.56);
    g.font='500 '+h*.047+'px sans-serif';g.fillText('按公开设计／展示区参照',w*.5,h*.65,w*.55);
  },-Math.PI/2,false,384);
  // Clipped diamond soffit with bronze reveals and inset warm accents.
  // These are passive finishes, not point lights or an emissive panel.
  k.box(0,5.307,0,5.34,.05,17.66,'#504135');
  for(const side of [-1,1]){
    k.box(side*2.66,5.25,0,.052,.088,17.65,bronze);
    k.box(0,5.25,side*8.82,5.27,.088,.053,bronze);
    for(let i=-6;i<=6;i++){
      const z=i*1.76,a=Math.max(-2.64,-8.8-z),b=Math.min(2.64,8.8-z),c=(a+b)/2;
      k.box(side*c,5.26+side*.009,c+z,(b-a)*Math.SQRT2,.038,.049,dark,-side*Math.PI/4);
    }
  }
  for(let i=-2;i<=2;i++)for(let j=-9;j<=9;j++)if((i+j)%2===0)
    k.box(i*.88,5.218,j*.88,.088,.026,.088,'#ffdfac',Math.PI/4);
  anlanStoneEdge(T,k,materials,865.525-root.position.x,ground(865.525,77.175)-root.position.y,77.175-root.position.z);
  k.finish();scene.add(root);return root;
}

function gate(k,context) {
  const {T,root,materials,floor,seated}=context,metal='#505959',lime='#b8d49d',frame='#5b635f';
  southElevation(k,context);
  // Reuse the location's existing pavement and physical openings. Add only
  // flush inlays outside the two turnstile leaves, never a new barrier.
  corridorPaving(k,{x:-6.21,z:2.70,width:2.85,length:3.27});
  for(let i=0;i<7;i++)tactileTile(k,-6.36,.97+i*.36,0,i===0?'dot':'bar');
  for(const v of [2.77,3.22]){
    k.box(-4.13,.226,v,.49,.012,.34,'#555b56');
    for(let j=0;j<7;j++)k.box(-4.13,.234,v-.126+j*.04,.41,.007,.012,'#777e77');
  }
  k.box(-5.97,.228,4.30,2.68,.014,.055,'#959282');
  // Fictional game wayfinding; no real building entrance or tenancy claim.
  k.face(-7.79,1.72,.97,.34,.76,(g,w,h)=>{
    g.fillStyle='#334943';g.fillRect(0,0,w,h);
    g.strokeStyle='#8c9e90';g.lineWidth=w*.035;g.strokeRect(w*.05,h*.03,w*.90,h*.94);
    g.fillStyle='#e1e6d7';g.textAlign='center';g.textBaseline='middle';
    g.font='bold '+Math.round(w*.26)+'px "Noto Sans CJK SC",sans-serif';
    for(const [i,t] of ['莲花','社区','北海路'].entries())g.fillText(t,w*.5,h*(.21+i*.19));
    g.font='600 '+Math.round(w*.145)+'px "Noto Sans CJK SC",sans-serif';
    g.fillText('游戏导览',w*.5,h*.82,w*.87);
  },0,false,256);
  const guard=seated(0),staff=guard.group;staff.rotation.y=.13;
  staff.position.set(-.45,floor(0,-1.85)+.39,-1.97);root.add(staff);
  const rainfall=southRain(context);
  const moving=[],residents=gateResidents({T,root,materials,seated,floor});
  function leaf(x,z,y,length,car,sign){
    const pivot=new T.Group();pivot.position.set(x,floor(x,z)+y,z);root.add(pivot);
    function part(dx,dy,dz,w,h,d,color){
      const mesh=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color,roughness:.60}));
      mesh.position.set(sign*dx,dy,dz);mesh.scale.set(w,h,d);pivot.add(mesh);
    }
    if(car){
      part(length/2,0,0,length,.135,.102,'#e1dcc9');
      for(let a=.23;a<length-.12;a+=.52)part(a,0,0,.245,.139,.108,'#b24937');
    }else{
      part(length/2,0,0,length,.53,.052,'#95b4ae');part(length/2,.27,0,length,.04,.064,metal);
    }
    pivot.name=car?'车行抬杆':moving.length?'东侧人闸':'西侧人闸';
    moving.push({x,z,car,sign,length,pivot,open:0});
  }
  // The two openings in the existing fence have separate pedestrian and vehicle approaches.
  const crossingZ=.34;
  for(const [x,width] of [[-7.82,.25],[-6.30,.30],[-4.67,.25]]){
    k.box(x,.68,crossingZ,width,1.04,1.22,metal);k.box(x,1.22,crossingZ,width+.03,.07,1.19,'#9b9f95');
    k.box(x,1.264,crossingZ+.35,.14,.012,.20,'#263a38');
    k.box(x,1.12,crossingZ+.616,.103,.095,.014,lime);k.solid(x,crossingZ,width/2,.61,1.26);
  }
  leaf(-7.66,crossingZ,.84,1.17,false,1);leaf(-6.12,crossingZ,.84,1.24,false,1);
  k.box(3.08,.79,crossingZ,.45,1.34,.48,'#63675c');k.solid(3.08,crossingZ,.23,.24,1.47);
  k.box(3.08,1.47,crossingZ,.46,.055,.49,'#c3b68e');leaf(3.27,crossingZ,1.09,3.47,true,1);
  k.cyl(7.09,.76,crossingZ,.12,1.24,.12,metal);k.solid(7.09,crossingZ,.065,.065,1.40);
  for(const x of [-8.22,7.43]){
    for(let z=-5;z<=3;z+=2){k.cyl(x,.58,z,.063,.96,.063,frame);k.solid(x,z,.045,.045,.99);}
    for(let z=-5;z<3;z+=2)k.rod(x,1.05,z,x,1.05+floor(x,z+2)-floor(x,z),z+2,.055,frame);
  }
  return {update(time,dt,near,weather,x,z,driving){
    staff.visible=near<40;if(staff.visible){guard.pose({time,stride:0,walk:0});guard.rig.head.rotation.y=Math.sin(time*.53)*.27;guard.rig.forearmR.rotation.x=-.66;}
    const lamps=context.headlights();rainfall(time,weather==='rain',lamps&&{x:lamps.x-629.4,z:lamps.z+35,yaw:lamps.yaw});
    for(const resident of residents)resident.update(dt,time,near,x,z,moving,weather==='rain');
    for(const m of moving){
      const cx=m.x+m.length*.5;
      const wide=m.car?(driving?2.55:1.92):.76;
      const sensed=Math.abs(x-cx)<wide&&Math.abs(z-m.z)<(m.car?7:2.7)&&(!driving||m.car);
      const residentNear=!m.car&&near<55&&residents.some(r=>{const p=r.position;return Math.abs(p.x-cx)<.76&&Math.abs(p.z-m.z)<2.25;});
      m.open=Math.max(0,Math.min(1,m.open+(sensed||residentNear?1:-1)*dt*(m.car?1.38:2.8)));
      if(m.car)m.pivot.rotation.z=m.sign*m.open*1.49;else m.pivot.rotation.y=m.sign*m.open*1.48;
    }
  },blocks(x,z,heading,car){
    for(const m of moving){
      if(m.open>.87&&(!car||m.car))continue;
      const rx=car?1.02*Math.abs(Math.cos(heading))+2.15*Math.abs(Math.sin(heading)):.40;
      const rz=car?2.15*Math.abs(Math.cos(heading))+1.02*Math.abs(Math.sin(heading)):.40;
      if(Math.abs(z-m.z)<rz+.06&&x>m.x-rx&&x<m.x+m.length+rx)return true;
    }
    return false;
  }};
}
export const runyuanServicePath=[[698,-47.64],[701.6,-46.8],[703.7,-44],[703.2,-41.45],[700,-39.4],[651,-39.4],[648,-40.65],[646.8,-43.5],[647.8,-46.1],[650,-48.6]];
export function runyuanServiceLane(draw){
  for(const apron of [
    [[612.4,-23.4],[646.3,-23.4],[642.7,-27.8],[637.2,-31.5],[636.9,-37.3],[632.4,-37.3],[631.9,-30.4],[626.3,-30.4],[625.6,-37.3],[621.2,-37.3],[621.1,-31.5],[616.3,-27.5]],
    [[438,-164],[446,-166],[457,-166],[462,-161.5],[462,-155.2],[454,-152.2],[445,-152.2],[438,-154.2]],
    [[639.7,-318.2],[655.5,-318.2],[655,-311.5],[654.1,-303],[651.7,-299],[644,-297],[640.8,-302],[640,-310]],
    [[644,-299],[651.7,-299],[650,-295.2],[641,-294],[637,-289.8],[634,-291.5],[639,-297]]
  ])draw([...apron,apron[0]],.174,.174,0x888781,'runyuan-asphalt',[],0,true);
  const route=runyuanServicePath;
  // Each bend has a round asphalt join, so a turning car stays on the service lane.
  for(let j=0;j<route.length;j++){
    const [x,z]=route[j],round=[];
    for(let i=0;i<12;i++){const a=i*Math.PI/6;round.push([x+2.28*Math.sin(a),z+2.28*Math.cos(a)]);}
    draw([...round,round[0]],.094,.094,0x8b8981,'runyuan-asphalt',[],0,true);
    if(!j)continue;
    const [ax,az]=route[j-1],d=Math.hypot(x-ax,z-az),dx=(z-az)*2.28/d,dz=(ax-x)*2.28/d;
    const p=[[ax+dx,az+dz],[x+dx,z+dz],[x-dx,z-dz],[ax-dx,az-dz]];
    draw([...p,p[0]],.095,.095,0x8b8981,'runyuan-asphalt',[],0,true);
  }
}
function court(k,context) {
  const {root,seated,floor}=context;
  const wood='#99744e',post='#645e4d';
  for(const x of [-2.82,2.82])for(const z of [-1.17,1.17]){
    k.box(x,1.57,z,.16,2.82,.16,post);k.box(x,.30,z,.33,.36,.33,'#918974');k.solid(x,z,.15,.15,3);
  }
  for(const z of [-1.17,1.17])k.box(0,2.93,z,6.35,.22,.16,wood);
  for(let i=-8;i<=8;i++)k.box(i*.37,3.09,0,.092,.19,3.05,i%2?wood:'#b79569');
  for(let i=-2;i<=2;i++)k.rod(i*1.12,2.98,-1.45,i*1.12,3.17,1.44,.03,'#8c8a6a');
  k.bench(-1.38,-.60,2.08);k.bench(1.38,-.60,2.08);
  k.planter(3.54,0,1.01,3.45,12);k.planter(-3.54,.12,1.01,3.18,4);
  // Train vines up the trellis, leaving gaps in the canopy for dappled shade.
  for(const side of [-1,1])for(let i=0;i<27;i++){
    const t=i/26,x=side*(2.88+.13*Math.sin(i*.65)),y=.47+2.65*t,z=-1.05+.16*Math.cos(i*.69);
    k.rod(x,y,z,x-.10*side,y+.16,z+.06,.027,'#79694c');
    k.leaves(x+.10*side,y+.15,z,.37,.4,i*.73);
    if(i>12){const m=(i-12)*.18;const fx=side*(2.88-m),fz=.88*Math.sin(i*.85);
        k.leaves(fx,3.23,fz,.64,.48,i*.91);
        if(i%2===0)for(let flower=0;flower<5;flower++){
          const size=.105-flower*.011;k.ball(fx+.035*Math.sin(flower),3.03-flower*.068,fz,size,size*.84,size,i%3?'#b29bbd':'#cab9cc');}}
  }
  // A nesting box and a ceramic rain chain hang from the pergola above the planting bed.
  k.box(2.79,2.31,-1.04,.41,.49,.37,'#be9666');k.box(2.79,2.59,-1.04,.50,.075,.48,'#705a43',0,0,.11);
  k.cyl(2.79,2.38,-.844,.115,.022,.115,'#4f493c',0,Math.PI/2);
  for(let i=0;i<10;i++){const y=2.84-i*.223;k.cyl(-2.96,y,1.13,.012,.23,.012,'#84775c');k.ball(-2.96,y-.088,1.13,.11,.096,.11,'#927b58');}
  k.ball(-3.01,.56,1.10,.54,.22,.51,'#858477');
  const reader=seated(2);reader.group.position.set(-1.42,floor(-1.42,-.54)-.26,-.54);root.add(reader.group);
  const chess=seated(3);chess.group.position.set(1.26,floor(1.26,-.54)-.26,-.54);root.add(chess.group);
  const garden=gardenDetails(k,context);
  return {update(time,dt,near,weather){garden(time,near,weather);for(const [i,a] of [reader,chess].entries()){
    a.group.visible=near<53;if(!a.group.visible)continue;
    a.pose({time,stride:0,walk:0});
    for(const side of ['L','R']){a.rig['thigh'+side].rotation.x=-1.43;a.rig['shin'+side].rotation.x=1.45;
      a.rig['arm'+side].rotation.x=-.57;a.rig['forearm'+side].rotation.x=-.83;}
    a.rig.head.rotation.x=.14+.085*Math.sin(time*.48+i);a.rig.head.rotation.y=.18*Math.sin(time*.36+i);
    if(i){const p=Math.max(0,1-Math.abs(time%4.6-1.86)/.87);a.rig.armR.rotation.x-=.68*p;}
  }}};
}

function bookCorner(k,{T,root,materials,floor}) {
  const oak='#a98358',trim='#55655c',back='#5c5b49';
  k.box(0,1.30,0,2.45,1.88,.52,back);k.solid(0,0,1.26,.32,2.57);
  k.box(0,2.32,0,2.63,.15,.71,trim);k.box(0,.30,0,2.51,.38,.62,'#aca28a');
  for(const x of [-1.16,-.31,1.16])k.box(x,1.35,.27,.075,1.81,.37,oak);
  for(const y of [.57,1.00,1.44,1.89])k.box(0,y,.29,2.37,.06,.39,oak);
  const palette=['#748682','#903f35','#c5a363','#526477','#aca183','#81717d','#688459'];
  for(let r=0;r<3;r++)for(let i=0;i<13;i++){
    if(i===4||i>9&&r===2)continue;
    const x=-1.015+i*.167,h=.24+((i*5+r*3)%6)*.023;
    k.box(x,.615+r*.438+h/2,.40,.12,h,.19,palette[(i*3+r)%7],0,0,i%5===0?.11:0);
    k.box(x,.674+r*.438,.503,.075,.016,.006,'#d2c4a0');
  }
  k.face(0,2.14,.477,2.26,.32,printBoard({tag:'COMMUNITY LIBRARY',title:'邻里共享书架',sub:'借一本　还一本',color:'#485c50'}));
  k.bench(-2.70,0,1.92);k.planter(2.13,0,1.2,.92,3);
  // The library directory confirms the street corner, not this model's door.
  k.face(0,2.68,.52,2.62,.28,(g,w,h)=>{
    g.fillStyle='#31413c';g.fillRect(0,0,w,h);
    g.font='700 '+Math.round(h*.39)+'px "Noto Sans CJK SC",sans-serif';g.fillStyle='#dedbd0';
    g.textAlign='center';g.textBaseline='middle';
    g.fillText('北海路 · 默墨书房所在街段',w*.5,h*.34,w*.93);
    g.font='500 '+Math.round(h*.23)+'px "Noto Sans CJK SC",sans-serif';
    g.fillText('游戏导览  /  不指示真实入口',w*.5,h*.77,w*.91);
  },0,false,384);
  // The reading corner also holds a children's print display under its eave.
  k.box(0,2.48,.16,2.84,.085,1.03,'#697868',0,-.09);
  k.face(-1.22,1.43,.25,.46,.62,(g,w,h)=>{g.fillStyle='#eee4c9';g.fillRect(0,0,w,h);
    g.fillStyle='#daa053';g.beginPath();g.arc(.75*w,.22*h,.105*w,0,7);g.fill();
    for(let j=0;j<4;j++){const x=w*(.12+j*.23);g.fillStyle='#789373';g.fillRect(x,h*.55,w*.027,h*.25);g.fillStyle=['#bd776b','#a891ad','#d3a367','#8da09b'][j];g.beginPath();g.arc(x,h*(.52+(j%2)*.08),w*.098,0,7);g.fill();}
    g.fillStyle='#666958';g.font='bold '+h*.075+'px sans-serif';g.fillText('儿童画角',w*.09,h*.93);});
  k.box(-3.08,.659,-.02,.45,.052,.31,'#74897c',.15);k.box(-3.07,.698,-.02,.40,.024,.27,'#d7ccb2',.15);
  const book=new T.Group();book.name='可借阅的邮绿色封面书';book.position.set(.77,floor(.77,.41)+1.67,.41);root.add(book);
  for(const [z,c,w,h] of [[.13,0x305e51,.32,.39],[.112,0xe1dbc5,.30,.37],[-.03,0x305e51,.32,.39]]){
    const part=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color:c,roughness:.79}));
    part.scale.set(w,h,z===.112?.031:.018);part.position.z=z;book.add(part);
  }
  let borrowed=false;
  return {near:(x,z)=>Math.abs(x)<1.6&&z>.38&&z<2.55,label:()=>borrowed?'归还图书':'借阅图书',
    use(toast){borrowed=!borrowed;book.visible=!borrowed;toast(borrowed?'借到《四季草木》':'图书已归架',borrowed?'回到共享书架可以归还这本书。':'邮绿色的书回到了上层书格。');}};
}

function charging(k,{T,root,load,makePlate,floor}) {
  for(const [i,x] of [[0,-1.54],[1,1.54]]){
    const ink=i?'#5d8278':'#657e73';
    k.box(x,.151,.12,2.83,.034,5.90,ink);
    for(const s of [-1,1]){
      k.box(x+s*1.37,.183,.12,.077,.018,5.78,'#ddd7ba');
      k.box(x+s*.76,.252,-2.06,.49,.15,.19,'#636961');
    }
    k.box(x,.19,2.95,2.76,.013,.071,'#dfd9c0');
    k.box(x,1.01,-3.04,.62,1.56,.36,'#d2d2c5');k.box(x,1.05,-2.844,.53,1.37,.045,'#334f53');
    k.box(x,1.67,-2.815,.40,.044,.02,i?'#96cdaa':'#80c7d1');
    k.face(x,1.27,-2.81,.46,.40,printBoard({tag:'EV  /  0'+(i+1),title:i?'空闲':'充电中',sub:i?'READY':'64 %',color:'#203f44',accent:'#c1e7c7'}),0,true);
    k.box(x,.40,-3.04,.82,.24,.53,'#8f9388');k.solid(x,-3.04,.4,.27,1.85);
    for(const dir of [-1,1]){
      k.cyl(x+dir*.50,.46,-2.81,.064,.58,.064,'#ac9357');k.cyl(x+dir*.50,.63,-2.81,.068,.071,.068,'#575c54');
    }
    const cord=i?[[.22,1.10,-2.83],[.39,.87,-2.80],[.39,.48,-2.78],[.27,.41,-2.75],[.14,.55,-2.72],[.16,.88,-2.73]]:
      [[.22,1.10,-2.83],[.68,.65,-2.73],[.84,.24,-2.29],[.98,.22,-1.99],[1,.38,-1.73],[.88,.78,-1.65]];
    for(let j=1;j<cord.length;j++){
      const [ax,ay,az]=cord[j-1],[bx,by,bz]=cord[j];k.rod(x+ax,ay,az,x+bx,by,bz,.047,'#333a39');
    }
  }
  // Fit the overhead canopy and tyre service tools behind the existing charging pedestals.
  for(const x of [-1.54,1.54]){k.box(x,1.68,-3.08,.095,3.18,.095,'#586358');k.rod(x,2.63,-3.03,x,3.17,-2.04,.061,'#647268');}
  k.box(0,3.24,-2.33,5.26,.13,2.22,'#667365',0,-.045);for(let i=0;i<11;i++)k.box(-2.45+i*.49,3.18,-2.35,.042,.059,2.14,'#adb19b');
  k.box(1.54,2.23,-2.99,.56,.71,.055,'#829085');for(const [i,c] of ['#d0b693','#b0bdba','#d4bd8c'].entries()){
    k.rod(1.38+i*.15,2.04,-2.951,1.38+i*.15,2.33,-2.951,.027,c);k.ball(1.38+i*.15,2.34,-2.951,.069,.075,.030,c);}
  const holder=new T.Group();holder.name='充电中的银色轿车';holder.position.set(-1.54,floor(-1.54,0)+.176,0);root.add(holder);
  load('car-sedan').then(asset=>{
    const car=asset.clone(true);car.traverse(m=>{
      if(!m.isMesh)return;m.castShadow=m.receiveShadow=true;
      if(m.material.name==='car_paint'){m.material=m.material.clone();m.material.color.setHex(0x92aba4);}
    });holder.add(car);
    const plate=new T.Mesh(new T.PlaneGeometry(.47,.145),new T.MeshStandardMaterial({map:makePlate(T,'皖A·D6037','#4e866d','#f3f1d6')}));
    plate.position.set(0,.51,2.245);holder.add(plate);
  }).catch(console.warn);
  k.solid(-1.54,0,.94,2.22,1.54);
  k.rod(2.99,.18,2.63,2.99,2.32,2.63,.072,'#687069');
  k.face(2.99,2.18,2.64,.74,.57,printBoard({tag:'P  /  EV',title:'充电位',sub:'即充即走',color:'#396558'}));
}

// Low surfaces follow the existing floor. Use a stable tint per slab so the
// same material reads as paving rather than one unbroken flat grey plane.
function corridorPaving(k,{x=0,z=0,width=2.8,length=2.8,yaw=0,weathered=true}={}){
  const cs=Math.cos(yaw),sn=Math.sin(yaw),tones=['#b4b6ad','#a9ada5','#bfc0b5','#a1a59d','#b0b2a9'];
  const at=(u,v)=>[x+cs*u+sn*v,z-sn*u+cs*v],rows=Math.ceil(length/.54),cols=Math.ceil(width/.55);
  const w=width/cols,d=length/rows;
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const [X,Z]=at((j+.5-cols/2+(i%2?.045:0))*w,(i+.5-rows/2)*d);
    k.box(X,.195,Z,w-.028,.046,d-.023,tones[(i*17+j*13)%tones.length],yaw);
  }
  if(weathered){
    const [X,Z]=at(width*.32,-length*.23);
    k.box(X,.224,Z,.26,.005,.53,'#81857f',yaw+.07);
  }
}
export function d1Corner(k){
  const steel='#676e68',sand='#c4bda6';
  // Mount the game guide on the OUTSIDE of the existing glass pavilion.
  // Match its long edge (13.92,-7), not a claimed real-world sign position.
  // Side wall at 2.12 m; stay flush and off the tactile strip farther out.
  const x=-.34,z=1.89,yaw=Math.atan2(7,13.92)-.32;
  const face=(y,w,h,paint)=>k.face(x+.03*Math.sin(yaw),y,z+.03*Math.cos(yaw),w,h,paint,yaw);
  k.box(x,1.47,z,1.71,2.38,.045,steel,yaw);k.box(x,.23,z,1.87,.26,.05,sand,yaw);
  k.solid(x,z,.935,.03,2.85,yaw);
  face(1.46,1.61,2.25,(g,w,h)=>{
    g.save();g.scale(w/512,h/720);
    g.fillStyle='#eae9df';g.fillRect(0,0,512,720);g.fillStyle='#253d43';g.fillRect(0,0,512,146);
    g.fillStyle='#f5ca54';g.font='bold 68px sans-serif';g.fillText('D1',23,86);
    g.fillStyle='#eef1e6';g.font='bold 40px sans-serif';g.fillText('明珠广场站',145,74);g.font='18px sans-serif';g.fillText('MINGZHU GUANGCHANG',149,109);
    // North-up game sketch, not a field survey or a promise of a shortcut.
    // 欧风街 is north of the park: https://www.peopleapp.com/column/30037443575-500002482562
    // Approximate panel anchors from site-map.json: (145 + .63*x, 339 + .63*z).
    g.fillStyle='#253d43';g.font='600 26px sans-serif';
    g.fillText('街区方位 · 游戏示意',26,187);g.fillText('↑ 北',429,187);
    g.fillStyle='#d5d4c9';g.fillRect(25,206,462,375);
    g.fillStyle='#fcf8e8';g.fillRect(375,206,34,375);g.fillRect(25,512,462,35);
    g.fillStyle='#e7c596';g.fillRect(105,211,186,45);
    g.fillStyle='#a8c8a7';g.fillRect(47,265,211,177);
    g.fillStyle='#344d41';g.font='bold 27px sans-serif';g.fillText('明珠广场',102,348);
    g.fillStyle='#276f82';g.beginPath();g.arc(174,383,18,0,Math.PI*2);g.fill();
    g.fillStyle='#24483c';g.font='bold 21px sans-serif';g.fillText('音乐喷泉',132,430);
    g.fillStyle='#695439';g.fillRect(59,286,12,12);
    g.font='600 20px sans-serif';g.fillText('金寨路石门',83,300);
    g.fillStyle='#534738';g.font='bold 24px sans-serif';g.fillText('欧风街',162,242);
    g.font='600 21px sans-serif';g.fillText('瑞士酒店',165,483);
    g.fillText('繁华大道',170,537);g.fillText('莲花路',418,363);
    g.fillStyle='#184d51';g.fillRect(268,405,98,63);
    g.fillStyle='#fff';g.font='bold 25px sans-serif';g.fillText('D1',301,432);
    g.font='bold 19px sans-serif';g.fillText('您在这里',279,457);
    g.fillStyle='#184d51';g.fillRect(341,468,5,25);
    for(const [r,c] of [[14,'#184d51'],[8,'#ffce56']]){
      g.fillStyle=c;g.beginPath();g.arc(344,493,r,0,Math.PI*2);g.fill();
    }
    g.fillStyle='#315151';g.fillRect(0,603,512,117);g.fillStyle='#eeeedb';g.font='bold 31px sans-serif';g.fillText('7 号线　进站 ↓',28,657);
    g.font='19px sans-serif';g.fillText('LINE 7   /   CONCOURSE B1',29,693);g.restore();
  });
  k.planter(2.02,0,1.95,.82,28);
  corridorPaving(k,{x:.92,z:2.09,width:2.65,length:3.51});
  // Guide along the glass frontage, never toward the closed wall.
  for(let i=0;i<7;i++)tactileTile(k,-.14+i*.35,2.79,Math.PI/2,i===6?'dot':'bar');
  // A small stainless inset at the joint where exit paving meets the forecourt.
  k.box(.86,.227,3.73,2.45,.018,.096,'#6d7471');
  for(let i=0;i<20;i++)k.box(-.25+i*.116,.239,3.73,.034,.008,.064,'#4e5653');
  face(2.74,1.60,.22,(g,w,h)=>{
    g.fillStyle='#dee2dc';g.fillRect(0,0,w,h);
    g.fillStyle='#254047';g.fillRect(0,h*.78,w,h*.22);
    g.font='bold '+Math.round(h*.54)+'px "Noto Sans CJK SC",sans-serif';
    g.fillText('7 号线  ·  LINE 7',w*.056,h*.64);
  },0,false,384);
  for(let i=0;i<3;i++){
    const x=-1.59-i*.77;
    k.rod(x-.24,.17,.03,x-.24,.81,.03,.055,steel);k.rod(x+.24,.17,.03,x+.24,.81,.03,.055,steel);
    k.rod(x-.24,.81,.03,x+.24,.81,.03,.061,steel);
    k.solid(x,.03,.27,.05,.84);
  }
}

// Reuse the v2 stone gate's metre frame (survey/mingzhu-west-gate).
// The photo shows the park face. Do not mirror its features across the road.
const gateYaw=Math.atan2(55,43),gateCos=Math.cos(gateYaw),gateSin=Math.sin(gateYaw);
function westPoint(u,v){
  return [-132.45+u*gateCos+v*gateSin,-78.6-u*gateSin+v*gateCos];
}
const avenueLamps=[[-6.38,13.62],[2.04,14.23],[-6.43,26.9],[1.12,27.38],[-6.71,48.3],[.09,49]];
function westArcade(k,{T}){
  // The second shafts are set on the garden side only. Keep the centre
  // clear: no speculative steps, fence or grade change across the route.
  const limestone='#e1d3ba',light='#eee1c9',reveal='#b6a487';
  for(const side of [-1,1]){
    const x=-2.02+side*3.7,z=8.14;
    k.box(x,.26,z,.94,.43,.94,limestone);
    for(const [y,w,h,c] of [[.51,.91,.10,light],[.608,.79,.11,reveal],[2.28,.70,3.28,limestone],
        [3.84,.78,.083,reveal],[3.96,.86,.16,light],[4.095,.95,.13,limestone]]){
      k.cyl(x,y,z,w,h,w,c);
    }
    k.box(x,4.185,z,1.05,.083,1.05,light);
    k.solid(x,z,.47,.47,4.22);
    // Thin arrises and drip courses catch the light without repeating the beam.
    const outer=-2.02+side*5.08;
    k.cyl(outer,3.94,z,1.01,.074,1.01,reveal);
    k.cyl(outer,.622,z,1.10,.10,1.10,light);
  }
  for(const [height,span,depth,h,color] of [[4.41,11.08,9.113,.07,reveal],[4.47,11.12,9.14,.055,light],
      [4.76,11.04,9.11,.041,reveal],[4.815,11.29,9.16,.062,light],[5.014,8.80,8.42,.071,reveal],
      [5.078,8.87,8.46,.066,light],[5.995,8.80,8.42,.055,reveal]]){
    k.box(-2.02,height,depth,span,h,.15,color);
  }
  // Both faces reuse a single transparent text sprite instead of projecting
  // the base glyphs into uneven geometry. A small air gap clears the stone.
  const plate=document.createElement('canvas');plate.width=768;plate.height=128;
  const ink=plate.getContext('2d');
  ink.textAlign='center';ink.textBaseline='middle';ink.fillStyle='#66533b';
  ink.font='700 56px "Noto Sans CJK SC",sans-serif';
  ink.fillText('明　珠　广　场',384,41,710);
  ink.font='700 43px "Noto Sans CJK SC",sans-serif';ink.fillText('MINGZHU GARDEN',384,95,710);
  const glyphs=new T.CanvasTexture(plate);glyphs.colorSpace=T.SRGBColorSpace;
  glyphs.anisotropy=4;
  // Mipmapped letters are only a few pixels tall in economy mode. Preserve
  // partial stroke coverage over the stone; nearer foliage still depth-tests.
  const inscription=new T.MeshStandardMaterial({map:glyphs,transparent:true,depthWrite:false,roughness:.82});
  for(const side of [-1,1])k.plant(inscription,-2.02,5.60,6.58+side*1.97,6.2,.78,1,'#ffffff',side<0?Math.PI:0);
  // Each side of the avenue already has three registered lights in v2.
  // Sleeve those exact posts, with one atlas and one material for all panels.
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=512;
  const g=canvas.getContext('2d');
  // The park-side photo shows a dense floral grille and one uninterrupted
  // warm diffuser below. Keep both in the original shared 64×512 atlas.
  g.fillStyle='#383b37';g.fillRect(0,0,64,512);
  g.fillStyle='#4b4b40';g.fillRect(4,8,56,344);
  g.fillStyle='#a79869';g.fillRect(7,365,50,136);
  g.fillStyle='#ddcf9a';g.fillRect(9,367,46,132);
  const grilleTones=['#bfb181','#cbbf90','#a89c71'];
  for(let row=0;row<27;row++)for(let col=0;col<4;col++){
    const x=10+col*13+(row%2?3:0),y=15+row*12.6;
    g.fillStyle=grilleTones[(col+2*row)%3];
    g.beginPath();g.arc(x,y,2.25,0,2*Math.PI);g.fill();
    for(let petal=0;petal<4;petal++){
      const t=petal*Math.PI/2+((row+col)%2?.78:.24);
      g.beginPath();g.arc(x+3.12*Math.cos(t),y+3.12*Math.sin(t),2.1,0,2*Math.PI);g.fill();
    }
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const shade=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffcf87,emissiveIntensity:.04,roughness:.68});
  for(const [x,z] of avenueLamps){
    k.box(x,2.02,z,.38,3.87,.32,'#424744');
    k.box(x,.34,z,.41,.46,.35,'#4e514f');
    k.box(x,3.91,z,.393,.21,.345,'#404443');
    for(const side of [-1,1])k.plant(shade,x,2.16,z+side*.164,.345,3.08,1,'#ffffff',side<0?Math.PI:0);
  }
  return {update(time,dt,near,weather){shade.emissiveIntensity=weather==='night'?.98:weather==='dusk'?.55:.04;}};
}
const [westX,westZ]=westPoint(0,0);
export const westArcadeSite={key:'mingzhuWestArcade',name:'明珠广场 · 金寨路石门林荫道',
  x:westX,z:westZ,yaw:gateYaw,spawn:[...westPoint(-2.02,22),gateYaw+Math.PI],build:westArcade};

// Rebuilt Expo Anhui Pavilion, not the original Shanghai footprint.
// https://ah.sina.com.cn/news/2017-07-28/detail-ifyinvyk1596172.shtml
// Exterior photo: https://you.ctrip.com/travels/hefei196/4008236.html
// OSM way/333027581 nodes 0–3 bound the game's entry edge. The orientation,
// proportions and seal lettering are interpretations, not a measured survey.
function anhuiWall(k,{T,floor,materials}){
  const box=(x,y,z,...parts)=>k.box(x,y-floor(x,z),z,...parts);
  // The three other walls follow the skewed footprint, not an axis-aligned
  // bounding box. Match each collision strip to its own edge, inside the lot.
  const corners=[[-19.99,0],[-19.01,-36.11],[21.96,-34.60],[19.99,0]];
  for(let i=0;i<3;i++){
    const [x,z]=corners[i],[X,Z]=corners[i+1],yaw=Math.atan2(z-Z,X-x);
    const u=(x+X)/2+.16*Math.sin(yaw),v=(z+Z)/2+.16*Math.cos(yaw),w=Math.hypot(X-x,Z-z);
    box(u,5.6,v,w,12.6,.32,'#eae9e3',yaw);
    box(u,11.87,v,w+.42,.24,.92,'#494e51',yaw);
    box(u,.11,v,w,.8,.38,'#99958c',yaw);
    k.solid(u,v,w/2,.16,11.9,yaw);
  }
  const roof=new T.BufferGeometry();
  roof.setAttribute('position',new T.Float32BufferAttribute(corners.flatMap(([x,z])=>[x,11.89,z]),3));
  roof.setIndex([0,2,1,0,3,2]);roof.computeVertexNormals();
  k.part(roof,materials.shape,0,0,0,1,1,1,'#606565');
  box(0,7.05,-.17,40,15.5,.34,'#eeede7');
  box(0,9.12,.21,40,11.36,.42,'#eeede7');
  for(const s of [-1,1])box(s*12.14,1.37,.21,15.72,4.14,.42,'#eeede7');
  k.solid(0,-.17,20,.17,14.8);
  for(const s of [-1,1])k.solid(s*12.14,.21,7.86,.21,14.8);
  // A single cut-out plaster skin leaves the working building-life portal intact.
  const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=380;
  const g=canvas.getContext('2d');
  const white=g.createLinearGradient(0,0,0,380);
  for(const [p,c] of [[0,'#c4c1b6'],[.09,'#f4f2ea'],[.79,'#efede7'],[1,'#c6c2b8']])white.addColorStop(p,c);
  g.fillStyle=white;g.fillRect(0,0,1000,380);
  let seed=581;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<550;i++){
    g.fillStyle='rgba(92,82,60,.024)';g.fillRect(rand()*1000,rand()*230,1+rand()*6,rand()*149);
  }
  for(let i=0;i<6000;i++){
    g.fillStyle=i%2?'#4e494310':'#ffffff40';g.fillRect(rand()*1000,rand()*380,1.5,1);
  }
  g.fillStyle='#6b655e';g.fillRect(0,357,1000,23);
  for(let i=0;i<29;i++){
    g.fillStyle=i%3?'#96928b':'#a09d96';g.fillRect(i*35,358,34,21);
  }
  // A red seal on the right and a recessed dark wood lattice under the eaves.
  g.strokeStyle=g.fillStyle='#ad6352';g.lineWidth=1.7;g.strokeRect(905,166,32,87);
  g.font='bold 25px serif';[...'安徽馆'].forEach((ch,i)=>g.fillText(ch,908,191+i*27));
  g.fillStyle='#452a24';g.fillRect(698,153,125,205);
  for(let i=0;i<4;i++){
    const u=701+i*30;
    g.fillStyle='#823c2b';g.fillRect(u,157,27,194);
    g.fillStyle='#382d2c';g.fillRect(u+2,160,23,143);
    g.fillStyle='#9b563a';
    for(let a=1;a<4;a++)g.fillRect(u+2+a*5.7,160,1.3,143);
    for(let a=1;a<16;a++)g.fillRect(u+2,160+a*9,23,1.3);
  }
  // Stone courses of the existing decorative right door head. Keep the
  // original door opening, plaster skin, entrance, and colliders intact.
  const oldLintelFill=g.fillStyle;
  g.fillStyle='#92938a';g.fillRect(698,153,125,58);
  g.fillStyle='#646761';g.fillRect(698,153,125,3);
  g.fillStyle='#b4b4a8';g.fillRect(698,156,125,4);
  g.fillStyle='#777b73';g.fillRect(698,160,125,2);
  // A restrained arrangement of generic stone blocks, not a transcription
  // of the photographed carvings or lettering.
  for(let j=0;j<7;j++){
    const x=700+j*17;
    g.fillStyle=j%2?'#9da096':'#a5a59a';g.fillRect(x,163,15,10);
    g.fillStyle='#7b7d76';g.fillRect(x,172,15,1);
  }
  g.fillStyle='#747870';g.fillRect(698,174,125,3);
  g.fillStyle='#9fa198';g.fillRect(702,179,117,20);
  g.fillStyle='#858880';g.fillRect(705,181,111,16);
  for(let j=0;j<5;j++){
    const x=707+j*21;
    g.fillStyle='#a8aa9e';g.fillRect(x,183,19,2);
    g.fillStyle='#777b74';g.fillRect(x,193,19,2);
    g.fillStyle='#979a90';g.fillRect(x+2,185,15,8);
  }
  g.fillStyle='#71756e';g.fillRect(698,200,125,3);
  g.fillStyle='#b0b1a6';g.fillRect(698,203,125,4);
  g.fillStyle='#777970';g.fillRect(698,207,125,2);
  g.fillStyle='#555b55';g.fillRect(698,209,125,2);
  g.fillStyle=oldLintelFill;
  // End of the localized Anhui decorative lintel.
  g.clearRect(393,289,214,91);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  k.plant(new T.MeshStandardMaterial({map,alphaTest:.5,roughness:.95}),0,7.2-floor(0,.43),.43,40,15.2,1,'#ffffff');
  const tile='#383e43',stone='#92938f';
  function eave(x,y,w){
    box(x,y,.32,w,.22,.99,tile);
    box(x,y+.17,.30,w+.11,.12,1.14,'#5e6262');
    box(x,y+.29,.28,w,.14,.48,tile);
    for(const s of [-1,1])box(x+s*(w/2-.04),y+.33,.28,.12,.53,.54,tile,0,0,-s*.37);
  }
  for(const [a,b,top] of [[-20,-11,16],[-11,-2,14.8],[-2,3,15.9],[3,14,17.55],[14,20,16.36]]){
    if(top>14.8)box((a+b)/2,(14.8+top)/2,.08,b-a,top-14.8,.7,'#eeede7');
    eave((a+b)/2,top,b-a);
  }
  for(const [x,y,w,h] of [[10.42,5.1,5,8.2],[0,4.75,8.56,2.62],[13.25,13.58,1.76,1.8]]){
    for(const s of [-1,1])box(x+s*(w+.27)/2,y,.48,.27,h+.54,.21,stone);
    box(x,y+h/2+.14,.48,w,.28,.21,stone);
    if(x===13.25){
      box(x,y,.45,w,h,.03,'#668395');box(x,y-h/2-.14,.48,w,.28,.21,stone);
    }else eave(x,y+h/2+.47,w+1.22);
  }
  box(0,4.39,.45,4.25,1.9,.03,'#35434a');
}
export const huiyuanAnhuiSite={key:'huiyuanAnhuiWall',name:'徽园 · 世博安徽馆（立面推演）',
  x:-572.2,z:-307.75,yaw:-Math.atan2(23.7,32.2),spawn:[-584.05,-291.65,2.5066],distance:420,build:anhuiWall};

function overlook(k,ctx){
  const {T,root,seated,floor,materials}=ctx;
  const metal='#686e62';
  k.planter(-3.75,.10,1.11,3.15,32);k.planter(3.85,1.15,.92,2.52,41);k.bench(2.1,1.85,2.05);
  for(const x of [-1.18,1.18]){
    k.box(x,.72,0,.093,1.18,.093,metal);k.box(x,.23,0,.23,.13,.24,'#a8a18d');
  }
  k.box(0,1.34,0,2.85,.85,.13,metal);k.solid(0,0,1.43,.09,1.78);
  k.face(0,1.34,.071,2.76,.78,(g,w,h)=>{
    g.save();g.scale(w/800,h/260);g.fillStyle='#2c4c51';g.fillRect(0,0,800,260);
    g.fillStyle='#e0c78d';g.font='bold 20px sans-serif';g.fillText('MINGZHU SQUARE    /    WATER GARDEN',24,39);
    g.fillStyle='#f5f0dc';g.font='bold 55px sans-serif';g.fillText('音乐喷泉',24,118);g.font='24px sans-serif';g.fillText('临水步道　·　观景台',26,171);
    g.strokeStyle='#87b6b0';g.lineWidth=2;g.beginPath();g.ellipse(585,184,157,25,0,0,Math.PI*2);g.stroke();
    for(let i=-4;i<=4;i++){
      const x=585+i*32;g.strokeStyle=i%2?'#adcdd0':'#d9c698';g.beginPath();g.moveTo(x,179);
      g.quadraticCurveTo(x+i*6,33+Math.abs(i)*18,x+i*5+11,175);g.stroke();
    }
    g.fillStyle='#cfc8aa';g.fillRect(25,205,747,1);g.font='17px sans-serif';g.fillText('外圈水拱　／　中央高喷　／　落水涟漪',25,237);g.restore();
  });
  const lamps=[];
  for(const x of [-3.48,3.55]){
    k.cyl(x,.49,2.84,.17,.66,.17,metal);k.cyl(x,.86,2.84,.20,.07,.20,'#515a52');k.solid(x,2.84,.09,.09,.9);
    const glass=new T.Mesh(materials.round,new T.MeshBasicMaterial({color:0xb6b4a2}));
    glass.scale.set(.155,.14,.155);glass.position.set(x,floor(x,2.84)+.75,2.84);root.add(glass);lamps.push(glass);
  }
  const guest=seated(1);guest.group.position.set(-2.54,floor(-2.54,1.58)+.14,1.58);
  guest.group.rotation.y=Math.PI+.14;root.add(guest.group);
  const phone=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color:0x343e3f,roughness:.42}));
  phone.scale.set(.15,.077,.016);phone.position.set(.19,1.47,.37);guest.group.add(phone);
  let atNight;
  return {update(time,dt,near,weather){
    guest.group.visible=near<51;
    if(guest.group.visible){
      guest.pose({time,walk:0,stride:0});const lift=.5+.5*Math.sin(time*.55);
      guest.rig.armR.rotation.x=-.87-lift*.68;guest.rig.forearmR.rotation.x=-.67;
      guest.rig.head.rotation.x=-.07-lift*.12;phone.position.y=1.29+.18*lift;phone.position.z=.42-.05*lift;
    }
    const night=weather==='night'||weather==='dusk';
    if(atNight!==night){atNight=night;for(const glass of lamps)glass.material.color.setHex(night?0xffdb96:0xbbb9a6);}
  }};
}

// For this tour use the compiled crossing rather than inventing a new zebra
// or shifting the signals. The dry clearance probe rejects road, walls and water.
export function pickLotusLanding(sites,clear,ground,survey=[]){
  const center=[379,273],preferred=[316.2,249.3],choices=[];
  for(const site of sites){
    const target=site.fixture==='lotusMetroSignals'||
     Math.hypot(site.x-center[0],site.z-center[1])<63&&
     ['繁华大道','莲花路'].every(n=>site.arms.some(a=>a.roadName===n));
    if(!target)continue;
    for(const arm of site.arms){
      if(!(arm.paint&1)||!arm.at)continue;
      for(const side of [-1,1])for(const depth of [2.11,2.72,3.31,3.86]){
        const edge=(arm.inbound-arm.width+side*arm.width)*.5;
        const u=edge+side*depth,v=-3.14;
        const [x,z]=arm.at(u,v),y=ground(x,z);
        if(!Number.isFinite(y)||
          ![-.59,0,.59].every(a=>[-.64,0,.64].every(b=>{
            const [X,Z]=arm.at(u+a,v+b);
            return clear(X,Z)&&Math.abs(ground(X,Z)-y)<.30;
          })))continue;
        const [a,b]=arm.at(edge,v);
        choices.push({x,z,yaw:Math.atan2(a-x,b-z),road:arm.roadName,
          rank:Math.hypot(x-preferred[0],z-preferred[1])+depth*.4});
        break;
      }
    }
  }
  // The shipped D1 junction can use its older authored zebra crossings
  // (not re-emitted by the generated signal renderer). Accept only the
  // original paired pedestrian signal ends from that scene.
  if(!choices.length)for(const {ends} of survey){
    if(!ends||ends.length!==2)continue;
    for(const [i,[A,B]] of ends.entries()){
      const [C,D]=ends[1-i],dx=C-A,dz=D-B,length=Math.hypot(dx,dz);
      if(length<3)continue;
      const sn=dx/length,cs=dz/length,yaw=Math.atan2(sn,cs);
      for(const step of [1.35,2.15,2.95,4.15])for(const side of [0,-1.2,1.2,-2,2]){
        const x=A-sn*step+cs*side,z=B-cs*step-sn*side,y=ground(x,z);
        if(!Number.isFinite(y)||![-.59,0,.59].every(u=>[-.64,0,.64].every(v=>{
          const a=x+cs*u+sn*v,b=z-sn*u+cs*v;
          return clear(a,b)&&Math.abs(ground(a,b)-y)<.30;
        })))continue;
        choices.push({x,z,yaw,road:'繁华大道 × 莲花路',
          rank:Math.hypot(x-preferred[0],z-preferred[1])+step*.7+Math.abs(side)*.5});
      }
    }
  }
  return choices.sort((a,b)=>a.rank-b.rank)[0]??null;
}

export function lotusLanding(T,materials,scene,ground,sites,clear,survey){
  const loc=pickLotusLanding(sites,clear,ground,survey);
  if(!loc)return null;
  const {x,z,yaw}=loc,sn=Math.sin(yaw),cs=Math.cos(yaw),base=ground(x,z),root=new T.Group();
  root.name='明珠广场站 · 莲花路过街等候区';
  const at=(u,v)=>[x+cs*u+sn*v,z-sn*u+cs*v];
  root.position.set(x,base,z);root.rotation.y=yaw;scene.add(root);
  const k=landmarkKit(T,materials,root,(u,v)=>ground(...at(u,v))-base);
  corridorPaving(k,{width:1.10,length:1.15,weathered:false});
  for(const u of [-.35,0,.35])tactileTile(k,u,.37,0,'dot');
  for(const v of [-.39,-.04])tactileTile(k,0,v,0);
  // Do not infer an accessible ramp from these decorations; collision
  // and road elevations are still those of the surveyed crossing.
  k.finish();root.visible=false;
  const front=at(0,-.25),back=at(0,-.72);
  const spawn=clear(...back)?back:front;
  return {...loc,spawn:[...spawn,yaw],update(PX,PZ,overview){
    const shown=!overview&&(x-PX)**2+(z-PZ)**2<96**2;
    if(root.visible!==shown)root.visible=shown;
  }};
}

// North edge of the existing times-street-tower-1 survey ring, not a
// building number. The seven shop bays follow the base mesh. Frame depths,
// finishes and the public orientation panel are game art, not a tenant list.
function timesBeihai(k){
  const bay=Math.hypot(43,.6)/7,steel='#384247',silver='#9b9f98';
  for(let i=-3;i<=3;i++){
    const x=i*bay,w=bay-.72,tint=['#525b5c','#6a5650','#4e605e'][Math.abs(i)%3];
    // Keep the base glazing; overlap only its opaque transom and reveal.
    for(const side of [-1,1]){
      k.box(x+side*w*.49,1.98,.205,.10,3.32,.095,steel);
      k.box(x+side*w*.24,1.98,.19,.057,3.32,.052,silver);
      // Brace each canopy back to its fascia; use the higher beam beside the centre sign.
      if(i)k.box(x+side*w*.5,4.25,.555,.066,.08,.75,steel,0,-.79);
      else k.box(side*bay*.485,4.42,.385,.066,.076,.32,steel,0,-.55);
    }
    k.box(x,.44,.207,w-.21,.19,.10,steel);
    k.box(x,2.85,.203,w-.21,.085,.087,steel);
    k.box(x,3.98,.28,w+.24,.88,.084,i?tint:'#293b3b');
    k.box(x,4.56,.58,bay-.06,.145,.72,steel);
    k.box(x,4.566,.958,bay-.06,.108,.049,silver);
    k.box(x,4.46,.64,w-.15,.045,.17,'#e2d2b2');
    if(i)for(const off of [-.17,0,.17])k.box(x,3.98+off,.339,w-.18,.034,.026,'#444b4b');
  }
  k.face(0,3.98,.34,5.49,.81,(g,w,h)=>{
    g.fillStyle='#293b3b';g.fillRect(0,0,w,h);
    g.fillStyle='#c8ad7e';g.fillRect(w*.696,h*.2,w*.004,h*.6);
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f1e7d5';
    g.font='600 '+Math.round(h*.46)+'px sans-serif';g.fillText('金大地 · 时代天街',w*.345,h*.51,w*.625);
    g.font='500 '+Math.round(h*.28)+'px sans-serif';g.fillText('北海路侧',w*.85,h*.51,w*.247);
  },0,false,512);
}

const locations=[
  westArcadeSite,
  huiyuanAnhuiSite,
  {key:'arenaHallDoor',name:'合肥体育中心综合体育馆 · 连桥观众入口',x:341.10,z:-1967.8,yaw:.194,level:5,spawn:[342.2,-1962.3,-2.948,5],build:arenaPortal},
  {key:'mingzhuFanClass',name:'明珠广场 · 广场扇舞',x:83,z:97,yaw:0,spawn:[83.8,104.7,-3.02],build:fanExercise},
  {key:'mingzhuPigeons',name:'明珠广场 · 池畔鸽群',x:77,z:85.6,yaw:0,spawn:[78.25,91.1,-2.94],build:plazaPigeons},
  {key:'runyuanParcels',name:'华地润园 · 南门快递柜（游戏布置）',x:615,z:-42.5,yaw:.06,spawn:[615.6,-38.25,-3.01],build:parcelLockers},
  {key:'samsConstruction',name:'山姆西侧 · 住宅建设工地',x:1094,z:122,yaw:Math.PI/2,spawn:[1149.5,139,-1.86],distance:340,build:samsWorksite},
  {key:'mingzhuWaterWalk',name:'明珠广场 · 喷泉观景步道',x:66.8,z:85.8,yaw:.89,spawn:[70.6,89.4,-2.32],build:overlook},
  {key:'mingzhuD1Guide',name:'明珠广场站 · D1 出口导览',x:316.2,z:249.3,yaw:.32,spawn:[316.8,253.2,-2.99],build:(k,ctx)=>{d1Corner(k);return d1SidewalkPigeons(k,ctx);}},
  {key:'runyuanCharge',name:'华地润园 · 东院充电位（游戏布置）',x:762.6,z:-238.2,yaw:0,spawn:[764.1,-231.1,-2.93],build:charging},
  {key:'timesBeihai',name:'金大地·时代天街 · 北海路街面（立面拟合）',x:508.9,z:0,yaw:Math.PI-Math.atan2(.6,43),spawn:[509.08,-12.9,-.014],distance:158,build:timesBeihai},
  {key:'runyuanBooks',name:'华地润园 · 北海路公共街面（邻里书架为场景布置）',x:519.1,z:-47.7,yaw:.04,spawn:[519.15,-43.7,3.14],build:bookCorner},
  {key:'runyuanCourt',name:'华地润园 · 紫藤棋廊（游戏布置）',x:612.4,z:-182.1,yaw:-1.05,spawn:[607.9,-178.8,2.21],build:court},
  {key:'runyuanGate',name:'华地润园 · 南门门岗对面（北海路南侧）',x:629.4,z:-35.0,yaw:0,spawn:[630.4,-18.6,-3.08],build:gate},
];

export function createLandmarks({runyuanBlocks,estatePaths,T,scene,ground,register,materials,seated,load,makePlate,coachPlayer,enterArena,media,headlights,audio,sit}){
  const sites=locations.concat(parkCourtSites,dailySites,activitySites,matchSite,perimeterEntries,runyuanSites(runyuanBlocks,estatePaths)).map(def=>{
    const root=new T.Group(),base=ground(def.x,def.z),cs=Math.cos(def.yaw),sn=Math.sin(def.yaw);
    root.name=def.name;root.position.set(def.x,base+(def.level??0),def.z);root.rotation.y=def.yaw;
    const world=(x,z)=>[def.x+cs*x+sn*z,def.z-sn*x+cs*z];
    const floor=(x,z)=>ground(...world(x,z))-base;
    const solid=(x,z,hw,hd,h,angle=0)=>register(...world(x,z),hw,hd,h,def.level??0,def.yaw+angle);
    const k=landmarkKit(T,materials,root,floor,solid);
    const behavior=def.build(k,{T,root,seated,load,makePlate,floor,materials,coachPlayer,enterArena,media,headlights,audio,sit:(x,z,yaw)=>sit(...world(x,z),yaw+def.yaw)})??{};
    k.finish();scene.add(root);root.visible=false;
    return {...def,root,behavior,cs,sn};
  });
  for(const [x,z,w,d,step,,rise] of anlanForms)register(x,z,w/2+.4,d/2+.4,10.2+(13+rise)*step,0,0);
  let current,porch,homes;
  return {sites,createCityPigeons:citySidewalkPigeons,
    createAnlanPlan(targetScene,datum=()=>0){
      if(!targetScene?.isScene||targetScene===scene||targetScene.parent||targetScene.getObjectByName(anlanTitle))
        throw new Error('安澜府规划示意须使用独立场景');
      return anlanHomes(T,materials,targetScene,datum,true);
    },
    blocks(x,z,heading,car){
    return sites.some(s=>s.behavior.blocks&&Math.abs(x-s.x)<16&&Math.abs(z-s.z)<16&&s.behavior.blocks((x-s.x)*s.cs-(z-s.z)*s.sn,(x-s.x)*s.sn+(z-s.z)*s.cs,heading-s.yaw,car));
  },get prompt(){return current?.behavior.label()??'';},
    interact(x,z,toast){
      if(!current)return false;
      const dx=x-current.x,dz=z-current.z;
      if(!current.behavior.near(dx*current.cs-dz*current.sn,dx*current.sn+dz*current.cs))return false;
      current.behavior.use(toast);return true;
    },
    update(x,z,time,dt,driving,overview,weather,elevation=0){
      const homesNear=(x-930)**2+(z-156)**2<(overview?2600:940)**2;
      if(homesNear&&!homes)homes=anlanHomes(T,materials,scene,ground);
      if(homes)homes(homesNear,!overview&&(x-930)**2+(z-90)**2<455**2);
      // The same porch is reached from the road or the existing anlanPorch pin.
      const porchNear=!overview&&(x-847.1)**2+(z-79.6)**2<126**2;
      if(porchNear&&!porch)porch=anlanPorchFinish(T,materials,scene,ground);
      if(porch)porch.visible=porchNear;
      current=undefined;
      for(const s of sites){
        const dx=x-s.x,dz=z-s.z,near=Math.hypot(dx,dz);
        const visible=!overview&&near<(s.distance??122);
        if(s.root.visible&&!visible)s.behavior.leave?.();
        s.root.visible=visible;
        if(!s.root.visible)continue;
        s.behavior.update?.(time,dt,near,weather,dx*s.cs-dz*s.sn,dx*s.sn+dz*s.cs,driving);
        if(!driving&&(s.level===undefined||Math.abs(elevation-s.level)<.85)&&s.behavior.near?.(dx*s.cs-dz*s.sn,dx*s.sn+dz*s.cs))current=s;
      }
    }
  };
}
