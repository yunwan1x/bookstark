import {actor,model,visitAt,walk} from '../gameplay/daily-life.js';
import {cartVisitor} from '../gameplay/indoor-activities.js';
import {fishBody,fishDetails} from '../landmarks/venues/aquarium-fauna.js';

const steel='#aeb8b6', dark='#3a4f50', paper='#eee4ce', amber='#a8724a';
const bakery={x:-20,z:-49.48}, seafood={x:22.7,z:-60.08}, cooked={x:23,z:-51.86};
const near=(camera,x,z,r)=>Math.hypot(camera.position.x-x,camera.position.z-z)<r;

// Same shop's photographed island counters: a wood lip, dark profiles and
// warm inset lighting. Fitted to the existing bakery sign, not a surveyed bay.
function islandCrown(d,x,z,w){
  const rim='#494442',lip='#c29b6c',warm='#ffebc6';
  d.finishBox('steel',x,3.52,z-.178,w+.16,1.76,.32,rim);
  d.finishBox('wood',x,2.59,z-1.356,w+.23,.174,2.68,lip);
  d.finishBox('steel',x,2.491,z-1.356,w-.08,.027,2.51,rim);
  for(const s of [-1,1]){
    d.finishBox('steel',x+s*(w/2-.47),4.905,z-.19,.048,1.01,.048,rim);
    d.finishBox('lamp',x,2.471,z-1.356+s*1.126,w-.33,.019,.042,warm);
    d.finishBox('lamp',x+s*(w/2-.186),2.471,z-1.356,.042,.019,2.212,warm);
  }
  d.finishBox('lamp',x,4.35,z-.009,w+.01,.019,.024,warm);
}

function bakeryCounter(d,ctx,loaf){
  const x=-20;
  islandCrown(d,x,-49.8,6.5);
  for(const z of [-51.6,-58.7]){
    d.finishBox('wood',x,.47,z+1.137,4.78,.55,.032,amber);
    // Tie the steel shelf to the existing plinth and frame its glass hood.
    d.finishBox('steel',x,.863,z,4.88,.056,2.30,'#474240');
    d.finishBox('steel',x,.91,z+.065,4.75,.038,2.21,steel);
    d.finishBox('steel',x,1.444,z+.791,4.48,.038,.05,'#534f4a');
    d.finishBox('steel',x,1.420,z-.69,4.45,.016,.061,'#57504d');
    for(const side of [-1,1]){
      for(const edge of [-1,1])
        d.finishBox('steel',x+side*2.28,1.181,z+edge*.793,.047,.504,.046,'#534f4a');
      d.finishBox('glass',x+side*2.28,1.18,z,.035,.51,1.61,'#b3dfd8');
      d.finishBox('steel',x+side*2.27,1.452,z,.064,.035,1.67,steel);
    }
    d.finishBox('glass',x,1.27,z+.798,4.57,.31,.029,'#c1dfd9');
    d.finishBox('glass',x,1.437,z,4.54,.027,1.57,'#c1dfd9');
    d.finishBox('lamp',x,1.408,z-.69,4.42,.018,.031,'#ffdb9b');
    for(let tray=0;tray<4;tray++){
      const px=x-1.64+tray*1.08;
      d.finishBox('steel',px,.963,z-.03,.91,.054,1.38,'#807e75');
      d.finishBox('porcelain',px,.998,z-.03,.86,.038,1.32,paper);
      d.print(px,1.073,z+.826,.60,.16,0,'label',tray%2?'黄油可颂':'现烤麻薯','今日出炉','', '#6d5038');
      for(let i=0;i<6;i++){
        const bx=px+(i%2-.5)*.37,bz=z-.47+Math.floor(i/2)*.39;
        if(tray%2)loaf(d,bx,1.087,bz,i,.63);
        else{
          d.bulb(bx,1.074,bz,.26,.131,.234,i%2?'#cc9c64':'#dcaf76',i*.62);
          for(let j=0;j<5;j++)d.bulb(bx+Math.cos(j*2.4)*.063,1.125,bz+Math.sin(j*2.4)*.065,.018,.010,.025,'#8e613f',j);
        }
      }
    }
  }
  for(let i=0;i<6;i++){
    const z=-58.2+i*.21;
    d.box(-22.02,1.10,z,.49,.28,.045,'#c7a57d',.07,.09);
    d.box(-22.02,1.16,z+.021,.32,.12,.015,'#e1c59c',.07,.09);
  }
  const samples=model(ctx,d.root,'永辉 · 麻薯试吃盘',k=>{
    k.cyl(0,.017,0,.39,.034,.39,paper);
    for(let i=0;i<4;i++)k.ball((i%2-.5)*.125,.055,(Math.floor(i/2)-.5)*.117,.091,.062,.087,'#c99458');
  });
  // The original samples clipped into the shelf. Seat the tray on the steel
  // and move the same label to its left edge, outside the sightline to food.
  samples.position.set(-20.12,.929,-50.63);
  d.finishBox('steel',-20.56,.927,-50.462,.608,.34,.066,'#52433a');
  d.print(-20.56,.927,-50.421,.57,.31,0,'label','麻薯试吃','BAKERY','', '#725137');
  return samples;
}

function freshwaterFish(d,T){
  function geometry(positions,indices){
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    shape.setIndex(indices);shape.computeVertexNormals();return shape;
  }
  const back=new T.Color('#738274'),belly=new T.Color('#d3cfaa'),mark=new T.Color('#526953'),shade=new T.Color();
  const fishContext={T,geometry};
  const body=fishBody(fishContext,[[-.42,.009,.027],[-.34,.026,.049],[-.24,.055,.099],[-.12,.084,.149],
    [.01,.099,.173],[.12,.095,.146],[.22,.080,.102],[.30,.068,.068],[.373,.038,.042],[.405,.004,.009]],(y,z)=>{
    const mottling=Math.max(0,Math.sin(z*35+y*4)*Math.cos(z*12-y*6))**2;
    return shade.copy(belly).lerp(back,.5+.5*y).lerp(mark,mottling*.42*Math.max(0,y+.55));
  },16,add=>fishDetails(fishContext,add));
  const tail=geometry([0,0,.017,0,.131,-.198,.024,.011,-.129,0,-.116,-.195], [0,1,2,0,2,3]);
  const bodies=new T.InstancedMesh(body,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,metalness:.13,roughness:.38,
  }),16);
  const tails=new T.InstancedMesh(tail,new T.MeshStandardMaterial({color:'#839989',side:T.DoubleSide,roughness:.47}),16);
  bodies.name='永辉 · 鲜活鱼群';bodies.frustumCulled=tails.frustumCulled=false;d.root.add(bodies,tails);
  const pose=new T.Object3D();
  return (time,visible)=>{
    bodies.visible=tails.visible=visible;
    if(!visible)return;
    for(let i=0;i<bodies.count;i++){
      const a=i*2.399+time*(.53+(i%4)*.037),kick=Math.sin(time*7.6+i*.64);
      const size=.72+(i%5)*.052,tank=i<8?-62.5:-69.4;
      pose.position.set(23+2.53*Math.cos(a),1.35+.22*Math.sin(i+a*.64),tank+.78*Math.sin(a));
      pose.rotation.set(0,Math.atan2(-2.53*Math.sin(a),.78*Math.cos(a))+kick*.068,.065*kick);
      pose.scale.setScalar(size);pose.updateMatrix();bodies.setMatrixAt(i,pose.matrix);
      pose.translateZ(-.42*size);pose.rotation.y+=.51*kick;
      pose.updateMatrix();tails.setMatrixAt(i,pose.matrix);
    }
    bodies.instanceMatrix.needsUpdate=tails.instanceMatrix.needsUpdate=true;
  };
}

function fishCounter(d,{T}){
  for(const z of [-62.5,-69.4]){
    for(const side of [-1,1]){
      d.finishBox('steel',23,.51,z+side*1.357,6.60,.77,.086,steel);
      d.finishBox('steel',23+side*3.38,.52,z,.075,.77,2.64,steel);
      d.finishBox('steel',23,1.016,z+side*1.301,6.70,.10,.079,'#778e8e');
    }
    for(let i=0;i<21;i++)d.box(20.13+i*.117,.30,z+1.407,.056,.084,.024,'#435d60');
    d.print(23.95,.633,z+1.411,1.44,.37,0,'wideLabel',z===-62.5?'桂花鱼':'鲜活淡水鱼','LIVE TANK','称重请找店员','#35565b');
    d.finishBox('lamp',23,1.883,z+.33,6.42,.015,.042,'#d0f7f6');
    for(const x of [20.22,25.83]){
      d.finishBox('steel',x,1.47,z-1.14,.055,1.05,.057,'#789da1');
      d.round(x,1.767,z-1.07,.080,.072,.080,'#579599');
    }
  }
  const bubbles=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshBasicMaterial({
    color:'#b5e5e1',transparent:true,opacity:.37,depthWrite:false,
  }),32);
  bubbles.name='永辉 · 鱼缸增氧气泡';bubbles.frustumCulled=false;d.root.add(bubbles);
  const temp=new T.Object3D(),school=freshwaterFish(d,T);
  return (camera,time)=>{
    bubbles.visible=near(camera,23,-65,24);
    school(time,bubbles.visible);
    if(!bubbles.visible)return;
    for(let i=0;i<bubbles.count;i++){
      const h=(time*(.46+.036*(i%7))+i*.391)%1;
      const x=i%2?20.21:25.82,z=i<16?-62.5:-69.4;
      temp.position.set(x+Math.sin(h*8+i)*.10,1.05+h*.752,z-.86+Math.sin(i*6.8)*.10);
      temp.scale.setScalar(.016+(i%6)*.0034);temp.updateMatrix();bubbles.setMatrixAt(i,temp.matrix);
    }
    bubbles.instanceMatrix.needsUpdate=true;
  };
}

// The original chilled islands alternated the shared steak and appliance
// cartons. Keep their stock footprint, but give the lids a local four-cut
// sheet. No new price, product name, brand or full-size shop label.
function coldLids(T){
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=128;
  const c=sheet.getContext('2d');
  for(let i=0;i<4;i++){
    c.save();c.translate(i%2*64,Math.floor(i/2)*64);
    const oval=(x,y,w,h,fill)=>{
      c.fillStyle=fill;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
    };
    c.fillStyle='#332a27';c.fillRect(0,0,64,64);
    oval(32,32,31,30,'#9e8967');oval(32,32,30,29,'#e9dbbd');
    oval(32,32,28,27,'#af835d');
    oval(32,32,26,25,['#bc6460','#954848','#c56f65','#b94e48'][i]);c.clip();
    c.translate(32,32);c.rotate([-.43,.31,.76,-.21][i]);
    let seed=1741*(i+7);const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    // Deterministic mottling and branching fat grain, baked only once.
    for(let j=0;j<350;j++){
      c.fillStyle=j%3?'#fbddd03d':'#661d284b';
      c.fillRect(rnd()*54-27,rnd()*52-26,.36+rnd()*2,.34+rnd()*1.45);
    }
    for(let j=-3;j<=3;j++){
      const y=j*(i%2?7:9)+rnd()*3;
      for(let n=0;n<5;n++){
        const dx=rnd()*49-24;
        c.beginPath();c.moveTo(dx,y-dx*.14);
        c.quadraticCurveTo(dx+1,y-1.6,dx+rnd()*9,y+rnd()*7-5);
        c.lineWidth=.26+rnd()*.86;c.strokeStyle='#ffe3d4a4';c.stroke();
      }
      c.beginPath();c.moveTo(-29,y);
      c.bezierCurveTo(-12,y+13-rnd()*10,12,y-16+rnd()*12,29,y+2);
      c.lineWidth=(j+i)%3?.58:1+rnd()*2;c.strokeStyle='#f8cfb6';c.stroke();
      c.beginPath();c.moveTo(-19,y+2);c.lineTo(j+9,y-.9);
      c.lineWidth=.65;c.strokeStyle='#7c3b39';c.stroke();
      c.fillStyle='#e4a58e';c.fillRect(-9+j%3*4,y+2,5,.9);
    }
    c.restore();
    // Film highlights and a paper tab, without imitating a real price.
    const x=i%2*64,y=Math.floor(i/2)*64;
    c.fillStyle='#fff9e9';c.fillRect(x+41,y+41,14,11);
    c.fillStyle='#922f32';c.fillRect(x+41,y+41,14,3);
    c.fillStyle='#847c70';c.fillRect(x+44,y+46,8,1);c.fillRect(x+44,y+49,5,1);
    c.fillStyle='rgba(255,255,255,.25)';c.fillRect(x+14,y+13,31,1.05);c.fillRect(x+11,y+15,12,1);
  }
  const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  return map;
}

function coldIslands(d,T){
  // CP Hefei's butcher photo shows one continuous timber face behind the lettering.
  d.finishBox('wood',-23,4.02,-62.81,9.12,1.66,.06,'#f2d4af');
  const positions=[],uv=[],frame='#332e2b';
  for(const z of [-64.4,-70.8]){
    const x=-23;
    for(const side of [-1,1]){
      d.finishBox('glass',x+side*4.235,.95,z,.026,.23,2.57,'#ccdfdf');
      d.finishBox('steel',x+side*4.251,.823,z,.095,.11,2.68,frame);
      d.finishBox('steel',x,.819,z+side*1.362,8.58,.127,.089,frame);
      for(const u of [-4.228,-2.12,0,2.12,4.228])
        d.finishBox('steel',x+u,.975,z+side*1.335,.04,.278,.038,frame);
    }
    for(let a=0;a<19;a++)for(let r=0;r<6;r++){
      if((a+3*r)%8===0)continue;
      const px=x+(a-9)*8.5/19,pz=z+(r-2.5)*.45;
      const i=Math.floor(a/5),u=.5*(i%2),v=i<2?.5:0;
      d.box(px,.882,pz,.396,.094,.31,'#443938');
      for(const [s,t] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        positions.push(px+(s-.5)*.396,.931,pz+(.5-t)*.31);
        uv.push(u+.009+s*.482,v+.009+t*.482);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  const lids=new T.Mesh(g,new T.MeshStandardMaterial({map:coldLids(T),roughness:.29}));
  lids.name='原切肉铺 · 冷藏托盒';d.root.add(lids);
}

// The renovated shop lists prepared greens. Model a generic leaf pack,
// not a surveyed product, price or brand. Retain the legacy stock transforms.
export function producePacks(T,root){
  const packs=[];
  return {
    add(x,y,z,w,h,d){packs.push([x,y,z,w,h,d]);},
    finish(){
      if(!packs.length)return;
      const sheet=document.createElement('canvas');
      sheet.width=sheet.height=128;
      const c=sheet.getContext('2d');
      const band=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
      band(0,0,128,128,'#768269');
      band(2,2,124,124,'#cad2ba');
      band(4,4,120,120,'#20381e');
      c.save();c.beginPath();c.rect(5,5,118,118);c.clip();
      let seed=1831;
      const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
      // Overlap crinkled leaves, alternating paler cores and darker edges.
      for(let j=0;j<35;j++){
        c.save();c.translate(12+j%6*20+rnd()*8,20+Math.floor(j/6)*21);
        c.rotate((rnd()-.5)*2.2);
        const leaf=c.createLinearGradient(-15,0,14,1);
        leaf.addColorStop(0,'#203e1a');
        leaf.addColorStop(.49,['#91be4d','#638d38','#aec36a','#527d31'][j%4]);
        leaf.addColorStop(1,'#30451c');
        c.fillStyle=leaf;c.beginPath();
        for(let k=0;k<36;k++){
          const a=k*Math.PI/18,r=.82+rnd()*.28;
          c.lineTo(Math.cos(a)*15*r,Math.sin(a)*21*r);
        }
        c.fill();c.strokeStyle='#eaf6a58c';c.lineWidth=1.2;
        c.beginPath();c.moveTo(1,20);c.quadraticCurveTo(-3,5,1,-15);c.stroke();
        for(let k=-1;k<=1;k++)for(const s of [-1,1]){
          c.beginPath();c.moveTo(-1,k*7+4);c.lineTo(s*(7+rnd()*4),k*7-5);
          c.lineWidth=.6;c.stroke();
        }
        c.restore();
      }
      c.restore();
      // Green and white paper band and a glint from the sealed film.
      band(3,87,122,20,'#e7ead8');band(3,90,122,13,'#326347');
      band(12,11,91,2,'#ffffff66');band(13,14,35,1,'#ffffff77');
      band(10,17,2,58,'#ffffff30');band(22,117,88,1,'#ffffff77');
      const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
      const box=new T.BoxGeometry(),{normal,uv}=box.attributes;
      // The side walls sample only the sealed edge, not the full top image.
      for(let j=0;j<uv.count;j++)if(normal.getY(j)<.9)uv.setY(j,.005+uv.getY(j)*.065);
      const tray=new T.InstancedMesh(box,new T.MeshStandardMaterial({map,roughness:.38}),packs.length);
      const pose=new T.Object3D(),color=new T.Color();
      packs.forEach(([x,y,z,w,h,d],i)=>{
        pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.updateMatrix();
        tray.setMatrixAt(i,pose.matrix);
        tray.setColorAt(i,color.set([0xffffff,0xdff1e0,0xf7eed7,0xe9efdb][i%4]));
      });
      tray.name='健康鲜蔬园 · 净菜';root.add(tray);
    },
  };
}

function hotFood(d){
  for(const [row,z] of [-53.5,-56.5].entries()){
    d.finishBox('glazedCeramic',23,.57,z+.834,7.12,.49,.055,'#7c5043');
    for(let i=0;i<8;i++){
      const x=20.09+i*.83;
      d.finishBox('steel',x,.973,z,.74,.071,1.12,'#a59c8e');
      d.finishBox('porcelain',x,1.012,z,.68,.039,1.06,'#d0bd9d');
      for(let j=0;j<8;j++){
        const sx=x+(j%2-.5)*.27,sz=z-.406+Math.floor(j/2)*.25;
        const color=['#b78241','#a7684a','#cfb386','#787a46'][(i+row)%4];
        d.bulb(sx,1.063,sz,.178,.087+(j%3)*.021,.182,color,j*1.8);
      }
      d.print(x,1.066,z+.655,.51,.184,0,'label',['油炸麻圆','符离集烧鸡','鲜肉包点','蒙城椒麻鸡'][(i+row)%4],'今日热卖','','#6e4935');
    }
    d.finishBox('glass',23,1.36,z+.765,7.14,.295,.029,'#f1dbb0');
    d.finishBox('lamp',23,1.514,z+.712,7.03,.021,.041,'#ffd496');
  }
  for(const x of [17,21,25]){
    d.finishBox('steel',x,.992,-45.82,1.012,.025,1.48,'#878f8a');
    d.finishBox('conveyorRubber',x,1.013,-45.76,.81,.026,1.11,'#51585a');
    d.box(x+.33,1.023,-45.35,.112,.019,.32,'#ba7e4c');
    d.print(x,2.68,-45.4,.70,.50,0,'label','收银 '+String((x-13)/4).padStart(2,'0'),'CHECKOUT','','#6d4840');
    for(const a of [-.69,.69])d.box(x+a,.016,-48.5,.048,.014,1.78,'#b39151');
  }
}

const shoppers=[
  ['等候现烤的顾客',1,false,4,[[0,-15.3,-45.2],[4,-19.9,-47.8],[7,-20.16,-49.24,Math.PI,'等候试吃'],[14,-20.16,-49.24,Math.PI,'取试吃'],[18,-22.8,-47.6],[25,-16.8,-45.2],[29,-15.3,-45.2]]],
  ['看鱼的家长',2,false,6,[[0,16.3,-54.8],[5,17.04,-60.0],[8,21.82,-59.98,Math.PI,'挑选鲜鱼'],[18,21.82,-59.98],[23,17.6,-59.94],[31,16.3,-54.8]]],
  ['水族缸前的孩子',0,true,6,[[0,16.48,-54.2],[5,17.69,-59.4],[8,22.55,-60.34,Math.PI,'指水里的鱼'],[18,22.55,-60.34],[23,18.04,-59.53],[31,16.48,-54.2]]],
  ['小吃窗口的顾客',3,false,5,[[0,27.61,-47.43],[4,25.36,-50.66],[7,23.53,-51.71,Math.PI,'等候打包'],[16,23.53,-51.71,Math.PI,'接餐'],[20,20.56,-51.10],[25,20,-49.14],[32,27.61,-47.43]]],
];

// Materials from the 2026 public storefront photo, not a new outside door.
// Mount around the existing B1 sign; no extra text tiles, lights or floor props.
function marketFascia(d){
  const x=-12, rim='#a88964', trim='#454348';
  d.finishBox('steel',x,4.10,-41.96,13.76,1.56,.56,'#676362');
  d.finishBox('steel',x,3.29,-41.91,13.79,.066,.601,rim);
  d.finishBox('lamp',x,3.252,-41.77,13.65,.013,.034,'#ffdfaf');
  for(const s of [-1,1]){
    d.finishBox('steel',x+s*3.025,4.10,-41.668,.032,1.54,.031,trim);
    d.finishBox('steel',x+s*6.884,4.10,-41.939,.039,1.56,.634,trim);
  }
  d.finishBox('steel',x,4.913,-41.94,13.77,.082,.58,trim);
  d.finishBox('steel',x,4.986,-41.35,13.80,.083,1.78,trim);
  d.finishBox('steel',x,5.189,-40.45,13.81,.442,.062,'#57555a');
  for(let i=-42;i<=42;i++)d.finishBox('wood',x+i*.16,4.91,-41.063,.113,.08,1.126,'#b48050');
  for(const s of [-1,1]){
    d.finishBox('steel',x+s*4.38,4.842,-40.84,.35,.069,.29,trim);
    d.finishBox('lamp',x+s*4.38,4.802,-40.84,.24,.018,.18,'#ffedcd');
  }
}

// The Hefei store opening photos show a pale dropped ceiling, darker
// channels and angled track heads. Fit two bays inside the game's entrance.
function marketCeiling(d){
  for(const x of [-14,-4])for(const z of [-46.9,-49.9,-52.9]){
    d.box(x,5.27,z+1.5,9.4,.28,2.24,'#edece6');
    d.box(x,5.29,z+.155,9.4,.24,.40,'#646361');
    d.box(x,5.05,z+.13,9.4,.08,.096,'#eeeee9');
    for(const side of [-1,1]){
      const at=x+side*2.21, pitch=side*.11-.37;
      d.box(at,5.13,z+.13,.076,.08,.066,'#cccac6');
      const head=(t)=>[at,5.01-t*Math.cos(pitch),z+.13-t*Math.sin(pitch)];
      d.round(...head(.12),.182,.24,.182,'#ecece7',0,pitch);
      d.finishBox('lamp',...head(.244),.119,.010,.119,'#fffae8',0,pitch);
    }
  }
}

export function freshMarketCounters(d,ctx,loaf){
  marketFascia(d);marketCeiling(d);
  const samples=bakeryCounter(d,ctx,loaf), updateTanks=fishCounter(d,ctx);
  coldIslands(d,ctx.T);
  hotFood(d);
  // Seat both produce rows on the existing .835 m deck, leaving its oak rim exposed.
  for(const [z,depth] of [[-68,2.7],[-72.8,2.4]])
    d.finishBox('wood',-9,.8685,z,6.8,.067,depth,'#656160');
  d.box(8.4,3.47,-42.28,9.9,.65,.101,'#315655');
  d.print(8.4,3.47,-42.222,9.65,.54,0,'wideLabel','← 现烤与果蔬　　熟食与水产 →','B1 MARKET','沿主通道前行','#315655');

  const guests=shoppers.map(([name,style,child,shift,route])=>{
    const who=actor(ctx,d.root,style,child);
    who.group.name='永辉 · '+name;
    if(child)who.group.scale.setScalar(.76);
    return {who,shift,route};
  });
  const staff=[
    ['烘焙店员',0,-20.43,-53.37,0,'分装现烤'],
    ['水产店员',2,27.18,-63.3,-Math.PI*.5,'照看水产'],
    ['熟食店员',3,23.26,-55,0,'熟食打包'],
    ['收银员',1,25.96,-45.65,-Math.PI*.5,'收银扫码'],
  ].map(([name,style,x,z,yaw,activity])=>{
    const who=actor(ctx,d.root,style,false,'staff');who.group.name='永辉 · '+name;
    return {who,x,z,yaw,activity};
  });
  const cart=cartVisitor(ctx,d.root,'永辉 · 推车排队的顾客',1);
  const queue=[[0,14.93,-49.51],[6,21.9,-49.29],[11,24.2,-48.49,.26,'排队'],[17,24.2,-48.49,0,'结账'],[24,24.2,-48.49],
    [29,26.96,-48.53],[35,26.96,-42.67],[40,15.02,-43.25],[47,14.93,-49.51]];
  const details=[
    {...bakery,label:'领取麻薯试吃',title:'现烤烘焙馆'},
    {...seafood,label:'查看鲜活水产',title:'鲜活水族馆',note:'淡水鱼在增氧缸里暂养。水产店员可协助挑选、称重和处理。'},
    {...cooked,label:'查看市井小吃',title:'市井小吃街',note:'热柜里有符离集烧鸡、蒙城椒麻鸡、麻圆和鲜肉包点。熟食窗口在前方打包。'},
  ];
  const target=(x,z)=>details.find(p=>Math.abs(p.x-x)<1.23&&Math.abs(p.z-z)<.76);
  let refillAt=-1;
  return {
    prompt(x,z){return target(x,z)?.label;},
    use(x,z,time,toast,chime){
      const point=target(x,z);
      if(!point)return false;
      if(point.note)toast(point.title,point.note);
      else if(time<refillAt)toast(point.title,'店员正在准备下一盘，请稍等。');
      else{
        refillAt=time+18;samples.visible=false;
        toast(point.title,'尝到一块刚出炉的麻薯。');chime?.();
      }
      return true;
    },
    reset(){refillAt=-1;samples.visible=true;},
    update(camera,time){
      samples.visible=time>=refillAt;updateTanks(camera,time);
      for(const {who,shift,route} of guests){
        const {x,z,yaw,moving,activity}=visitAt(route,(time+shift)%route.at(-1)[0]);
        who.group.visible=near(camera,x,z,26);
        if(!who.group.visible)continue;
        walk(who,time,x,.02,z,yaw,moving?.75:0);who.group.userData.activity=activity??'逛超市';
        if(activity){
          who.rig.head.rotation.x=.22+.11*Math.sin(time*1.8);
          who.rig.forearmR.rotation.x=-.70-.41*Math.sin(time*2.5);
        }
      }
      for(const {who,x,z,yaw,activity} of staff){
        who.group.visible=near(camera,x,z,21);
        if(!who.group.visible)continue;
        walk(who,time,x,.02,z,yaw,0);who.group.userData.activity=activity;
        who.rig.head.rotation.x=.28+.11*Math.sin(time*1.2);
        who.rig.forearmL.rotation.x=-.84;who.rig.forearmR.rotation.x=-.85-.29*Math.sin(time*2.8+x);
      }
      cart(camera,time,[24.2,-48.49],queue,9.2);
    },
  };
}
