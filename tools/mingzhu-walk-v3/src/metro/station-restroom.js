import {landmarkKit} from '../landmarks/landmark-kit.js';
import {interiorContact,interiorFinish,interiorLight} from '../buildings/interior-finishes.js';

// Hefei Metro describes accessible platform toilets with a washbasin, WC and
// grab bars: https://www.chinametro.net/index.php?aid=64130&id=539&m=mobilenewscon
// The shared game platform, door position and room layout are NOT a survey.
function label(g,w,h){
  g.scale(w/512,h/128);
  g.fillStyle='#163e43';g.fillRect(0,0,512,128);
  g.fillStyle='#f7e5bb';g.fillRect(0,120,512,8);
  g.fillStyle=g.strokeStyle='#fffef4';g.lineWidth=7;g.lineCap='round';g.lineJoin='round';
  g.beginPath();g.arc(46,26,9,0,2*Math.PI);g.fill();
  g.beginPath();g.arc(46,74,23,.16,4.28);g.stroke();
  g.beginPath();g.moveTo(46,42);g.lineTo(51,64);g.lineTo(73,64);
  g.lineTo(85,86);g.lineTo(95,82);g.moveTo(49,49);g.lineTo(71,49);g.stroke();
  g.textBaseline='middle';g.font='bold 49px sans-serif';
  g.fillText('无障碍卫生间',119,43,373);
  g.font='bold 28px sans-serif';g.fillStyle='#a6e3d6';
  g.fillText('WC   /   游戏示意',121,93,367);
}

export function stationRestroom(T,materials,parent,addBarrier){
  const root=new T.Group();
  root.name='图书馆站 · 无障碍卫生间 · 游戏示意';
  root.visible=false;parent.add(root);
  // The station shell is reused on line changes. No invisible walls at other stops.
  const active=()=>root.visible;
  const k=landmarkKit(T,materials,root,()=>-13,(...box)=>addBarrier(...box,active));
  const tile=interiorFinish(T,'wallTile'),steel=interiorFinish(T,'steel');
  const lamp=interiorLight(T),shade=interiorContact(T),b=k.finishBox;
  const paper='#fffdf3',teal='#316665',oak='#c89f73',silver='#c1cecb';

  // Flush 1.60 m opening at the +X end, with a clear approach from the last
  // train door and two longitudinal aisles outside the 3.36 m wide shell.
  b(tile,56.94,.006,0,3.08,.012,3.10,'#aabdb9');
  b(tile,58.54,1.46,0,.12,2.92,3.10,paper);
  k.solid(58.56,0,.10,1.55,2.92); // Seal the sliver to the platform end (58.8).
  k.box(56.90,2.99,0,3.4,.14,3.36,'#f6f5e9');
  k.box(55.32,2.56,0,.22,.72,3.10,'#163e43');
  k.face(55.20,2.56,0,2.86,.70,label,-Math.PI/2,true,512);
  for(const s of [-1,1]){
    b(tile,56.90,1.46,1.615*s,3.4,2.92,.13,paper);
    k.solid(56.90,1.615*s,1.70,.065,2.92);
    k.box(55.32,1.10,1.205*s,.16,2.20,.69,teal);
    k.solid(55.30,1.175*s,.10,.375,2.20);
    b(steel,55.30,1.10,.83*s,.20,2.20,.06,silver);
    // A small echo of the library concourse's timber slats.
    for(let j=0;j<4;j++)k.box(55.22,1.11,s*(1.05+j*.12),.04,2.16,.053,oak);
    k.box(56.94,.108,s*1.54,3.08,.196,.02,teal);
    k.box(56.94,1.98,s*1.54,3.08,.105,.02,'#79b5ac');
    b(lamp,56.90,2.90,s*.70,2.14,.04,.22,'#fffbea');
  }
  k.box(58.47,1.98,0,.02,.105,3.06,'#79b5ac');
  k.box(58.47,.108,0,.02,.196,3.06,teal);

  // Cantilevered basin and framed mirror. No reflection pass or extra light.
  const x=57.24;
  b(steel,x,1.46,-1.52,1.06,.86,.055,silver);
  k.box(x,1.46,-1.48,.99,.79,.028,'#9bbbbe');
  b(lamp,x,1.91,-1.48,1.06,.046,.093,'#fffbea');
  k.box(x,.764,-1.30,1.06,.115,.50,paper);
  k.cyl(x,.823,-1.24,.64,.015,.32,'#b6cac8');
  k.cyl(x,.833,-1.24,.063,.009,.063,'#485958');
  k.cyl(x,.91,-1.418,.047,.18,.047,silver);
  b(steel,x,.99,-1.34,.06,.04,.19,silver);
  k.box(x+.37,.92,-1.35,.097,.20,.11,'#7abab1');
  k.box(x+.347,1.04,-1.35,.10,.04,.045,'#526f6e');
  k.plant(shade,x,.016,-1.23,1.31,.78,1,'#fff',0,-Math.PI/2);
  k.solid(x,-1.30,.53,.25,1.05);

  // Seat, cistern and contrasting rails, all to one side of the turning space.
  k.box(58.35,.58,.94,.26,.58,.51,paper);
  b(steel,58.20,.76,.94,.044,.061,.12,silver);
  k.cyl(58.05,.205,.94,.46,.40,.32,'#e6eee9');
  k.cyl(58.02,.406,.94,.63,.12,.47,paper);
  k.cyl(58.01,.47,.94,.45,.014,.30,'#6e9291');
  k.plant(shade,58.03,.018,.94,1.03,.80,1,'#fff',0,-Math.PI/2);
  for(const z of [.51,1.37]){
    k.rod(58.48,.77,z,57.74,.77,z,.057,'#e4a44e');
    k.rod(57.74,.77,z,57.74,.57,z,.057,'#e4a44e');
    k.rod(57.74,.57,z,58.48,.57,z,.047,silver);
  }
  k.rod(57.74,.77,1.37,57.74,1.46,1.37,.052,'#e4a44e');
  k.rod(57.74,1.46,1.37,57.74,1.46,1.55,.052,silver);
  k.solid(58.095,1.015,.385,.535,1.49);
  k.finish();
  for(const mesh of root.children){
    mesh.name='无障碍卫生间 · '+(!mesh.isInstancedMesh?'入口示意牌':
      mesh.material===tile?'地面与瓷砖墙':mesh.material===steel?'门框与五金':
      mesh.material===lamp?'顶灯与镜灯':mesh.material===shade?'接触阴影':
      mesh.geometry===materials.round?'坐便器与扶手':'门楣与洗手台');
  }
  return root;
}
