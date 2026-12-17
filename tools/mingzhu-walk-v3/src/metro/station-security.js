import {landmarkKit} from '../landmarks/landmark-kit.js';
import {interiorContact,interiorFinish,interiorLight} from '../buildings/interior-finishes.js';

// A shared scenic prop in the game's local hall, not a surveyed layout.
// The fare gates own their own signs, queues and interactions farther along +X.
const title='安检区 · 游戏示意';
function sign(g,w,h){
  g.scale(w/512,h/128);
  g.fillStyle='#16393e';g.fillRect(0,0,512,128);
  g.fillStyle='#8ce1c3';g.fillRect(0,120,512,8);
  g.strokeStyle='#d1f5d9';g.lineWidth=6;g.lineJoin='round';
  g.strokeRect(25,45,64,43);g.strokeRect(47,32,20,13);
  for(const x of [39,75])g.fillRect(x,48,5,37);
  g.textBaseline='middle';g.font='bold 54px sans-serif';g.fillStyle='#fffcef';
  g.fillText('安检区',113,62,170);
  g.font='bold 34px sans-serif';g.fillStyle='#b6e8d9';g.fillText('· 游戏示意',299,63,196);
}

export function stationSecurity(T,materials,parent,addBarrier){
  const root=new T.Group();root.name=title;parent.add(root);
  const k=landmarkKit(T,materials,root,()=>-7,addBarrier);
  const steel=interiorFinish(T,'steel'),lamp=interiorLight(T),shade=interiorContact(T);
  const x=-18.85,teal='#32676b',dark='#2a4147',silver='#b6c3c4',mint='#91eac4';
  const b=k.finishBox;
  // One double-sided bank, viewed from the public entrance at (-25.6,0).
  // Only the two feet block movement; the full central passage stays level.
  b(steel,x,2.30,0,.50,.16,2.19,silver);
  b(lamp,x,2.212,0,.24,.018,1.72,'#fff6dc');
  k.box(x,2.60,0,.45,.55,2.20,dark);
  k.face(x-.23,2.60,0,2.15,.53,sign,-Math.PI/2,true,512);

  for(const side of [-1,1]){
    const post=1.015*side,z=side*1.72;
    b(steel,x,1.11,post,.48,2.22,.14,'#d6dedb');
    k.box(x,.105,post,.57,.21,.19,dark);
    k.box(x-.25,1.18,post,.026,1.90,.102,teal);
    b(lamp,x-.266,1.97,post,.012,.22,.048,mint);
    k.solid(x,post,.285,.095,2.22);

    // Low queue dividers; both rows stop short of the ticket desk approach.
    const rail=x-2.99;
    for(const end of [-1,1]){
      const u=rail+end*.80;
      k.cyl(u,.035,post,.26,.07,.26,dark);
      k.cyl(u,.49,post,.058,.91,.058,silver);
      k.cyl(u,.918,post,.095,.125,.095,teal);
    }
    k.box(rail,.92,post,1.6,.069,.031,teal);
    k.solid(rail,post,.93,.13,.98);

    // Enamel cases, a pair of roller tables and shallow return trays.
    k.plant(shade,x,.014,z,4.55,1.40,1,'#ffffff',0,-Math.PI/2);
    k.box(x,.36,z,1.42,.70,1.08,dark);
    b(steel,x,1.13,z,1.54,.97,1.06,'#d5dfde');
    k.box(x,1.59,z,1.60,.12,1.10,teal);
    k.box(x,.57,z,3.92,.10,.88,'#39494e');
    for(const edge of [-1,1]){
      b(steel,x,.60,z+edge*.46,3.96,.155,.065,silver);
      const end=x+edge*1.75,tray=x+edge*1.39;
      for(const dz of [-.34,.34])b(steel,end,.27,z+dz,.09,.54,.083,'#839699');
      k.box(x+edge*.777,1.034,z,.022,.685,.85,'#1c2c33');
      for(let i=-3;i<=3;i++)k.box(x+edge*.793,1.034,z+i*.11,.012,.65,.016,'#374b51');
      b(lamp,x+edge*.787,1.453,z,.02,.037,.73,mint);
      for(let j=0;j<8;j++)k.box(x+edge*(.876+j*.145),.627,z,.084,.042,.84,'#97a6ad');
      const blue=side===edge?'#8fbed2':'#5d96ae';
      k.box(tray,.68,z,.74,.06,.66,blue);
      for(const lip of [-1,1]){
        k.box(tray,.733,z+lip*.318,.74,.09,.026,blue);
        k.box(tray+lip*.355,.733,z,.03,.09,.612,blue);
      }
      if(edge===side){
        k.box(tray,.821,z,.51,.22,.37,side>0?'#557582':'#c47c45');
        for(const band of [-.16,.16])k.box(tray+band,.823,z,.034,.23,.384,dark);
        k.box(tray,.956,z,.18,.048,.064,dark);
      }
    }
    k.solid(x,z,1.98,.55,1.65);
  }
  k.finish();
  // Labels belong to batches, not one draw call per part.
  for(const mesh of root.children){
    mesh.name=!mesh.isInstancedMesh?'安检区 · 进站标牌':
      mesh.material===steel?'安检区 · 门架与输送台':
      mesh.material===lamp?'安检区 · 柔光灯条':
      mesh.material===shade?'安检区 · 接触阴影':
      mesh.geometry===materials.round?'安检区 · 排队栏柱':'安检区 · 传送带与托盘';
  }
  return root;
}
