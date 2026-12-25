import {airliner,airlines} from './airport-aircraft.js';
import {bagCart} from './airport-ground.js';
import {cockpitModel} from './airport-cockpit.js';
import {applyFinish,interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {airportTrainer} from './airport-trainer.js';
import {actor,seatActor,walk} from '../gameplay/daily-life.js';
import {pathLine} from '../landmarks/parks/feicui-lake.js';
import {inRect,venueScene,venueWalker,venueMap,venueContactShadow} from '../landmarks/venues/venue-walk.js';

const PI=Math.PI;
const wall='#d9dbd2',frame='#a4afae',aluminum='#849499',dark='#434d50';
const bridge=[-12.12,7.73,-1.41,9.93],front=[-1.53,7.66,1.52,11.44];
const aisle=[-.372,-11.19,.372,11.57],rear=[-1.56,-12.14,1.55,-11.25],pilots=[-.390,11.28,.390,12.43];
const bounds=[-12.12,-12.65,1.80,14.06];
const seatsPerSide=[.574,1.045,1.51];
const firstRow=6.83,pitch=1.02;
const seatRow=i=>firstRow-i*pitch,boardStart=[-11.28,8.81,PI/2];
const windowSeat={x:-1.495,z:seatRow(1)+.246,yaw:-PI/2};
// One game-aircraft sample only; the old terminal and shuffled gates keep their layouts.
const b07=a=>a.gate==='B07'&&a.code==='JD'&&a.model==='A320neo';
const zones=[[...bridge,'#82949a','廊桥'],[...front,'#88938d','前舱'],[-1.82,-11.11,1.82,7.69,'#627a8b','客舱'],
  [...rear,'#848f88',''],[-1.49,11.36,1.49,14.06,'#6e8f87','驾驶舱']];

function cabinShell(v,k,airline){
  const carpet=interiorFinish(v.T,'terminalCarpet'),sample=b07(airline);
  const lining=sample?interiorFinish(v.T,'paintedWall'):null;
  const panel=sample?(...args)=>k.finishBox(lining,...args):k.box;
  const rubber=interiorFinish(v.T,'rubberDeck'),lamp=interiorLight(v.T);
  k.finishBox(rubber,0,-.012,-.18,3.65,.028,25.1,'#8a9193');
  k.finishBox(carpet,0,.003,-.93,.81,.004,17.38,'#8898a5');
  k.box(0,-.125,-.18,3.72,.25,25.1,'#939996');
  const roof=[[-1.88,1.97],[-1.62,2.15],[-1.36,2.27],[-.97,2.36],[-.52,2.40],[0,2.41],
    [.52,2.40],[.97,2.36],[1.36,2.27],[1.62,2.15],[1.88,1.97]];
  const ribs=roof.flatMap(([x,y])=>[x,y,-12.70,x,y,11.99]),skin=[];
  for(let i=2;i<ribs.length/3;i+=2)skin.push(i-2,i-1,i,i,i-1,i+1);
  v.mesh(v.root,v.geometry(ribs,skin),v.material({color:0xc9d3cf,roughness:.79,side:v.T.DoubleSide}),'客舱 · 弧形内顶板');
  const trimPos=[],trimIdx=[],sealPos=[],sealIdx=[],windows=[];
  function surround(x,z){
    const center=1.311;
    if(sample){
      // An uninterrupted rolled lip, flared reveal and inset dark gasket.
      // Use the existing two batches, sharing the boundary at each ring.
      windows.push([x,z]);
      if(windows.length>1)return;
      for(let j=0;j<=32;j++){
        const cos=Math.cos(j*PI/16),sin=Math.sin(j*PI/16);
        const edge=Math.min(.36/Math.max(.0001,Math.abs(cos)),.238/Math.max(.0001,Math.abs(sin)));
        const point=(depth,h,w)=>[depth,center+h*cos,w*sin];
        const lip=point(-.012,.269,.170),rim=point(.002,.259,.156);
        trimPos.push(...point(0,edge,edge),...lip);
        sealPos.push(...lip,...rim,...point(.005,.252,.150));
        if(!j)continue;
        const t=trimPos.length/3,s=sealPos.length/3;
        trimIdx.push(t-4,t-2,t-3,t-3,t-2,t-1);
        for(const n of [s-1,s])sealIdx.push(n-5,n-2,n-4,n-4,n-2,n-1);
      }
      return;
    }
    for(let j=0;j<=24;j++){
      const cos=Math.cos(j*PI/12),sin=Math.sin(j*PI/12);
      const edge=Math.min(.36/Math.max(.0001,Math.abs(cos)),.238/Math.max(.0001,Math.abs(sin)));
      trimPos.push(x,center+edge*cos,z+edge*sin,x,center+.276*cos,z+.176*sin);
      sealPos.push(x-Math.sign(x)*.006,center+.277*cos,z+.177*sin,x-Math.sign(x)*.019,center+.241*cos,z+.142*sin);
      if(j){
        for(const [positions,indices] of [[trimPos,trimIdx],[sealPos,sealIdx]]){
          const n=positions.length/3;indices.push(n-4,n-2,n-3,n-3,n-2,n-1);
        }
      }
    }
  }
  k.box(0,1.15,-12.68,3.68,2.32,.18,wall);
  for(const side of [-1,1]){
    if(sample){
      // 02A faces -X, so the view through the inset aperture is centred on
      // the seated Z, not on a divider. Cap the two ends up to the original jambs.
      const center=i=>windowSeat.z+(1-i)*pitch;
      const infill=(a,b)=>panel(side*1.811,1.308,(a+b)/2,.149,.702,b-a,'#dce3e6');
      for(let i=0;i<18;i++){
        surround(side*1.735,center(i));
        if(i)infill(center(i)+.2,center(i-1)-.2);
      }
      infill(-12.695,center(17)-.2);
      infill(center(0)+.2,side<0?7.725:12.61);
    }
    for(const [y,h] of [[.484,.969],[1.994,.69]]){
      if(side<0){
        for(const [z,d] of [[-2.485,20.42],[11.26,2.67]])panel(side*1.824,y,z,.15,h,d,wall);
      }else panel(side*1.824,y,-.032,.15,h,25.29,wall);
    }
    for(let i=0;i<19;i++){
      const z=seatRow(i)+.742;
      if(!sample){
        k.box(side*1.820,1.294,z-.46,.149,.697,.60,wall);
        surround(side*1.735,z+.050);
      }
      panel(side*1.60,1.989,z-.466,.453,.362,.994,sample?'#e1e7ec':'#d2d8d2',0,0,side*.12);
      panel(side*1.402,1.906,z-.48,.091,.153,.917,sample?'#c2cdd5':'#d7dcd5',0,0,side*.13);
      k.box(side*1.358,1.882,z-.49,.027,.022,.205,'#838e8b');
      k.box(side*1.205,2.124,z-.34,.322,.049,1.013,'#c1d1cd');
      k.finishBox(lamp,side*1.262,2.096,z-.35,.091,.026,.75,'#fff3e2');
      for(const dx of [-.139,0,.139])k.cyl(side*1.218,2.093,z+dx,.042,.027,.041,'#7e8b8c');
    }
    if(!sample){
      k.box(side*1.818,1.3,-12.019,.147,.70,1.3,wall);
      if(side>0)k.box(side*1.818,1.3,10.0,.147,.70,4.5,wall);
      else k.box(side*1.818,1.3,11.26,.148,.70,2.68,wall);
    }
    const x=side*1.247;
    k.box(x,.66,10.53,1.11,1.32,1.48,'#aebcbd');
    k.box(x,1.38,10.53,1.145,.12,1.52,'#e0dfd4');
    for(let i=0;i<3;i++){
      k.box(x,.38+i*.322,9.78,1.02,.258,.046,'#b4bfbb');
      k.box(x,.43+i*.322,9.744,.218,.038,.042,'#778785');
    }
    k.box(x,.96,-11.84,1.04,1.92,1.29,'#afbcb9');
    k.box(x,1.23,-11.185,.177,.046,.039,'#778481');
    k.box(side*1.14,1.13,11.58,1.48,2.26,.164,'#adb8b6');
    k.box(side*.416,1.12,11.54,.062,2.25,.213,frame);
    k.box(side*1.798,.056,-.27,.051,.084,24.4,'#f2e2a5');
  }
  for(const [positions,indices,color,name] of [[trimPos,trimIdx,0xc9d1cc,'机窗面板'],[sealPos,sealIdx,0xa3b4b4,'机窗内衬']]){
    const geo=v.geometry(positions,indices),reveal=sample&&positions===sealPos;
    if(reveal){
      // Baked contact tint rather than a transparent or overlapping trim layer.
      const tint=[];
      for(let i=0;i<positions.length/9;i++)tint.push(.94,.96,.97,.54,.60,.63,.12,.15,.17);
      geo.setAttribute('color',new v.T.Float32BufferAttribute(tint,3));
    }
    const paint=v.material({color:reveal?0xffffff:color,vertexColors:reveal,roughness:reveal?.52:.77,side:v.T.DoubleSide});
    if(sample){
      const part=new v.T.InstancedMesh(geo,paint,windows.length),pose=new v.T.Matrix4();
      windows.forEach(([x,z],i)=>part.setMatrixAt(i,pose.makeRotationY(x<0?PI:0).setPosition(x,0,z)));
      part.name=name;v.root.add(part);
    }else v.mesh(v.root,geo,paint,name);
  }
  k.box(0,2.21,11.58,.833,.237,.184,frame);
  k.box(0,2.223,8.79,3.23,.15,.080,'#c0cbc4');
  v.board(k,0,2.12,11.478,.793,.232,'驾驶舱','','FLIGHT DECK','#40545a',PI);
  v.board(k,.71,1.65,-11.148,.52,.23,'洗手间','','LAVATORY','#536c73',0);
  v.board(k,-1.73,2.02,8.84,.75,.24,'安全出口','','EXIT','#7a3c37',PI/2);
  const placard=(g,w,h)=>{
    g.fillStyle=airline.ink;g.fillRect(0,0,w,h);g.fillStyle='#f0eddc';
    g.font='bold '+Math.round(h*.42)+'px sans-serif';g.fillText(airline.name,w*.06,h*.57,w*.87);
    g.font=Math.round(h*.18)+'px sans-serif';g.fillText('安全带　　SEAT BELTS',w*.06,h*.87,w*.9);
  };
  k.face(1.819,1.46,8.83,1.07,.47,placard,-PI/2,true,256);
  // Light diffusers and floor strips frame the long aisle in the dim cabin.
  for(let z=-10.5;z<11.3;z+=1.48){
    k.finishBox(lamp,0,2.347,z,.36,.038,1.19,'#fff4dc');
    if(z<7)for(const x of [-.329,.329])k.box(x,.014,z,.019,.017,.074,'#fff0bd');
  }
  for(const x of [-.92,.92])k.box(x,.10,8.67,.036,.023,.46,'#f2dfad');
}

// One low-poly, chamfered cushion shared by the sample's cloth and vinyl.
// The original nominal width and seat pitch remain unchanged.
function cushion(v){
  // Three vertices per corner, one for each normal. Six broad faces,
  // twelve bevels and eight corner triangles: 44 triangles instead of 108.
  const points=[],normals=[],tri=[],stride=axis=>3*(1<<axis);
  const quad=(a,b,c,d,flip)=>flip?tri.push(a,d,c,a,c,b):tri.push(a,b,c,a,c,d);
  for(let corner=0;corner<8;corner++){
    const i=corner*3,sign=j=>(corner&(1<<j))?1:-1;
    if(sign(0)*sign(1)*sign(2)>0)tri.push(i,i+1,i+2);else tri.push(i,i+2,i+1);
    for(let axis=0;axis<3;axis++){
      for(let j=0;j<3;j++){
        points.push(sign(j)*(j===axis?.5:.38));normals.push(j===axis?sign(j):0);
      }
      const a=(axis+1)%3,b=(axis+2)%3,start=i+axis;
      if(sign(a)<0&&sign(b)<0)
        quad(start,start+stride(a),start+stride(a)+stride(b),start+stride(b),sign(axis)<0);
      if(sign(axis)<0)
        quad(i+a,i+b,i+b+stride(axis),i+a+stride(axis),sign(a)!==sign(b));
    }
  }
  const geo=v.geometry(points,tri,Array(48).fill(0));
  geo.setAttribute('normal',new v.T.Float32BufferAttribute(normals,3));
  return geo;
}

// A thin cloth over the head cushion, not a rectangular second cushion.
// Follow the bevel and measure UV along the actual fold in local metres.
function headCloth(v){
  const points=[],uv=[],tri=[];
  let arc=0,y0=.036,z0=.069;
  for(const [y,z] of [[y0,z0],[.070,.069],[.094,.052],[.094,-.052],[.070,-.069],[.047,-.069]]){
    arc+=Math.hypot(y-y0,z-z0);y0=y;z0=z;
    const i=points.length/3;
    for(const x of [-.133,.133]){points.push(x,y,z);uv.push(x,arc);}
    if(i)tri.push(i-2,i-1,i,i,i-1,i+1);
  }
  return v.geometry(points,tri,uv);
}

// Scene-owned materials; the atlas/relief pair remains shared across visits.
function seatCloth(v,color,cover=false){
  const m=applyFinish(v.T,v.material({color}),cover?'fabric':'seatWeave');
  const finish=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'/B07-cloth';
  if(cover)m.bumpScale=.0005;
  m.onBeforeCompile=function(shader,renderer){
    finish.call(this,shader,renderer);
    if(cover){
      shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',
        '#include <color_vertex>\nvMapUv=vBumpMapUv=vRoughnessMapUv=uv/.14;');
      return;
    }
    // All 216 seat and back pads use this one instanced material. The two
    // seams are 26 cm apart; 5 mm stitch detail fades before it can alias.
    shader.vertexShader='varying vec2 vTailor;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vTailor=position.xy;
      #ifdef USE_INSTANCING
        vec3 localPad=position*vec3(length(finishX),length(finishY),length(finishZ));
        vTailor=vec2(localPad.x,length(finishY)>.2?localPad.y:localPad.z);
      #endif`);
    shader.fragmentShader='varying vec2 vTailor;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float edge=abs(vTailor.x)-.13;
      float footprint=max(.0002,fwidth(vTailor.x));
      float seam=1.-smoothstep(.0006,.0018+footprint,abs(edge));
      float thread=1.-smoothstep(.0003,.0009+footprint,abs(edge-.003));
      thread*=1.-smoothstep(.0008,.0023,max(footprint,fwidth(vTailor.y)));
      thread*=smoothstep(.10,.32,abs(fract(vTailor.y*200.)-.5));
      diffuseColor.rgb*=1.-.23*smoothstep(-.003,.004,edge)
        -.43*seam*(1.-smoothstep(.001,.006,footprint))+.74*thread;`);
  };
  return m;
}

function seatCushions(v,k,airline){
  const sample=b07(airline),padShape=sample?cushion(v):v.materials.unit;
  const cloth=sample?headCloth(v):null,cover=sample?seatCloth(v,0xffffff,true):null;
  const tint=sample?0xb0c5d4:new v.T.Color(airline.stripe).lerp(new v.T.Color('#b9c7cb'),.51).getHex();
  const fabric=sample?seatCloth(v,tint):interiorFinish(v.T,'seatWeave',tint),shade=venueContactShadow(v);
  const headrest=interiorFinish(v.T,'seatVinyl'),tray=interiorFinish(v.T,'powderCoat');
  const shell=new v.T.InstancedMesh(padShape,fabric,18*6*2),pose=new v.T.Object3D();
  shell.name='客舱 · 织物座垫与靠背';v.root.add(shell);
  let index=0;
  const pad=(x,y,z,w,h,d,p)=>{
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(p,0,0);pose.updateMatrix();
    shell.setMatrixAt(index++,pose.matrix);
  };
  const travelers=[];
  for(let i=0;i<18;i++){
    const z=seatRow(i);
    for(const side of [-1,1]){
      k.plant(shade,side*1.06,.007,z,1.53,.95,1,'#ffffff',0,-PI/2);
      for(let j=0;j<3;j++){
        const x=side*seatsPerSide[j];
        k.box(x,.405,z,.449,.123,.577,'#697579');
        pad(x,.490,z+.013,.435,.097,.552,0);
        k.box(x,.824,z-.283,.452,.671,.129,'#657478',-.132);
        pad(x,.819,z-.21,.420,.65,.091,-.132);
        if(sample){
          k.part(padShape,headrest,x,1.099,z-.236,.358,.183,.135,'#8fa4b0',0,-.132);
          k.part(cloth,cover,x,1.099,z-.236,1,1,1,'#ece9de',0,-.132);
        }else k.finishBox(headrest,x,1.077,z-.248,.346,.166,.112,airline.ink,0,0);
        k.finishBox(tray,x,.809,z-.381,.333,.242,.025,'#a7adac');
        k.box(x,.966,z-.380,.080,.027,.027,'#606b6b');
        k.box(x,.584,z-.362,.33,.096,.034,'#4b595d');
        k.box(x,.544,z+.066,.166,.025,.054,'#676765',-.01,0,.02);
        k.box(x+.068,.555,z+.063,.044,.026,.063,'#a0a8a3');
        if((i*3+j+(side+1)*2)%7<2&&!(side<0&&i<2))travelers.push({x,z:z+.012,row:i});
      }
      for(const x of seatsPerSide.map(x=>x-.238).concat(sample?1.718:1.742)){
        if(sample){
          k.finishBox(tray,side*x,.634,z+.028,.040,.207,.058,'#a3b0b5',0,-.24);
          k.part(padShape,headrest,side*x,.748,z+.003,.053,.052,.468,'#70808a');
        }else{
          k.box(side*x,.642,z+.028,.044,.213,.041,'#69757a');
          k.box(side*x,.742,z+.003,.063,.064,.49,dark);
        }
      }
      for(const x of [.548,1.512]){
        k.box(side*x,.220,z-.18,.048,.376,.063,aluminum);
        k.box(side*x,.044,z,.049,.040,.74,'#7c8c8f');
      }
    }
    k.box(1.377,1.873,z-.367,.229,.084,.04,'#bfceca');
    k.face(1.377,1.873,z-.345,.219,.078,(g,w,h)=>{
      g.fillStyle='#485b64';g.fillRect(0,0,w,h);g.fillStyle='#e6e2d3';g.textAlign='center';
      g.font='bold 43px sans-serif';g.fillText(String(i+1).padStart(2,'0')+' DEF',w/2,80);
    },0,true,128);
  }
  shell.computeBoundingSphere();
  return travelers;
}

// Apron shuttle passengers climb a mobile airstair to the same front door.
const stairFloor=x=>Math.max(-3.30,Math.min(0,(x+2.87)*3.30/6.60));
// One static apron detail for the B passenger bridge. No change to the airfield simulation.
function bridgeApron(v,k){
  // Reuse the unjointed concrete atlas tile; leave narrow, darker recessed seams.
  const concrete=interiorFinish(v.T,'limePlaster'),tints=['#bbbfbd','#b4b7b4','#c0c0b9','#babbba','#b5b9b8'];
  k.box(-8.9,-3.316,16.7,16.8,.009,12.6,'#686e6e');
  for(let i=0;i<4;i++)for(let j=0;j<3;j++)
    k.finishBox(concrete,-15.2+i*4.2,-3.308,12.5+j*4.2,4.167,.016,4.167,tints[(i*3+j*2+j*i)%5]);

  // One worn paint decal. Canvas coordinates are artwork, not a real stand layout.
  const tile=document.createElement('canvas');tile.width=384;tile.height=256;
  const g=tile.getContext('2d');
  g.strokeStyle='#f1efe1b8';g.lineWidth=4;g.strokeRect(107,99,174,107);
  for(const [width,colour] of [[11,'#434747c9'],[6,'#e1b759ed']]){
    g.lineWidth=width;g.strokeStyle=colour;g.beginPath();g.moveTo(5,36);
    g.lineTo(270,36);g.quadraticCurveTo(333,36,333,103);g.lineTo(333,251);g.stroke();
  }
  let seed=91;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  g.globalCompositeOperation='destination-out';
  for(let i=0;i<700;i++)g.fillRect(rand()*384,rand()*256,1+rand()*7,1+rand()*3);
  g.globalCompositeOperation='source-over';
  for(const r of [207,221,259,272]){
    g.strokeStyle='#413c3320';g.lineWidth=6;g.beginPath();g.arc(7,269,r,-1.53,-.16);g.stroke();
  }
  g.translate(195,158);g.scale(1,.62);
  const contact=g.createRadialGradient(0,0,13,0,0,53);
  contact.addColorStop(0,'#302f2c80');contact.addColorStop(1,'#302f2c00');
  g.fillStyle=contact;g.fillRect(-54,-54,108,108);
  const paint=v.material({map:v.texture(tile),roughness:.95,transparent:true,depthWrite:false});
  k.plant(paint,-8,-3.289,15.45,12,8,1,'#ffffff',0,-PI/2);
  const cart=new v.T.Group();cart.name='廊桥窗外 · 行李拖斗';cart.position.set(-7.9,-3.30,16.4);
  cart.rotation.y=-PI/2;v.root.add(cart);bagCart(v.T,v.materials,cart,false);
}
function jetBridge(v,k,airline){
  if(airline.remote){
    for(let i=0;i<20;i++){
      const x=-9.47+.33*(i+.5);
      k.box(x,stairFloor(x)-.063,8.825,.34,.126,2.24,'#eceadb');
      k.box(x-.14,stairFloor(x)+.004,8.825,.043,.008,2.24,'#eeac25');
    }
    k.box(-2.27,-.084,8.825,1.24,.16,2.24,'#dbe4e4');
    for(const z of [7.72,9.94]){
      k.rod(-9.47,-2.35,z,-2.87,.95,z,.052,airline.ink);
      k.rod(-9.47,-3.4,z,-2.87,-.1,z,.1,'#627886');
      for(let i=0;i<=5;i++)k.box(-9.47+i*1.32,-2.84+.66*i,z,.087,1.06,.087,'#dde3db');
    }
    k.box(-5.9,-2.93,8.825,6.41,.46,2.18,airline.ink);
    for(const side of [-1,1])for(const x of [-8,-3.8])k.cyl(x,-2.95,8.825+side*1.12,.69,.22,.69,dark,0,PI/2);
    v.board(k,-11.99,-1.72,8.82,1.82,.55,'返回摆渡车',airline.gate,'BUS',airline.ink,PI/2);
    return;
  }
  const steel=interiorFinish(v.T,'steel'),rib=interiorFinish(v.T,'ribbedMetal');
  const ceiling=interiorFinish(v.T,'acoustic'),lamp=interiorLight(v.T);
  const glazedBay=airline.gate?.startsWith('B'),rubber=interiorFinish(v.T,'rubberDeck');
  if(glazedBay)bridgeApron(v,k);
  const glazing=v.glass(0xb4c5c9);
  k.finishBox(interiorFinish(v.T,'bridgeDeck'),-6.92,-.008,8.825,10.31,.032,2.27,'#b7bfbf');
  k.finishBox(ceiling,-6.92,2.36,8.825,10.45,.15,2.53,'#cdd6d1');
  k.box(-12.21,1.17,8.825,.135,2.34,2.54,'#94aeb2');
  for(const side of [-1,1]){
    const z=8.825+side*1.178;
    const pane=v.mesh(v.root,v.materials.panel,glazing,'登机廊桥 · 钢化玻璃');
    pane.position.set(-6.92,1.49,z);
    pane.scale.set(10.38,1.17,1);
    k.finishBox(steel,-6.92,.455,z,10.5,.914,.112,'#acb7b6');
    k.box(-6.92,2.129,z,10.5,.325,.142,'#9fb0b0');
    k.box(-6.92,.924,z-side*.084,10.5,.061,.092,'#bbc7c4');
    for(let x=-11.96;x<-1.6;x+=1.16){
      if(glazedBay&&side>0){
        k.finishBox(steel,x,1.482,z,.069,1.16,.133,'#a3afb0');
        k.finishBox(rubber,x,1.482,z-.041,.102,1.16,.018,'#424e52');
      }else k.box(x,1.482,z,.069,1.16,.133,aluminum);
    }
    if(glazedBay&&side>0)k.finishBox(rubber,-2.67,1.16,z+.052,1.76,2.32,.054,'#4a5558');
    for(let x=-3.5;x<-1.71;x+=.17)k.finishBox(rib,x,1.16,z,.069,2.32,.172,'#a0a6a6');
  }
  for(let x=-11.87;x<-1.8;x+=1.36){
    k.finishBox(lamp,x,2.256,8.83,1.06,.071,.165,'#edf2e0');
    k.finishBox(rib,x,.016,8.825,.042,.021,2.27,'#9fa9a8');
  }
  for(const d of [-1,1])k.box(-1.764,1.15,8.83+d*1.04,.247,2.3,.12,frame);
  k.box(-1.766,2.247,8.817,.25,.133,2.12,frame);
  v.board(k,-11.99,1.72,8.82,1.82,.54,'返回候机厅','登机口 '+airline.gate,'客桥',airline.ink,PI/2);
  v.board(k,-2.04,2.091,8.815,1.49,.34,'登机　'+airline.gate,airline.name,'BOARDING',airline.ink,-PI/2);
}

function boardingExterior(v,airline){
  const {T}=v;
  // Keep the cabin's walkable aisle independent of the distant aircraft scale.
  // Front faces hide the cutaway from outside while preserving the window view.
  const shell=new T.Group();v.root.add(shell);shell.position.y=-3.32;
  shell.scale.set(1.17,1.09,1);
  airliner(T,v.materials,shell,airline);
  const body=shell.getObjectByName('有机身窗、舱门和涂装的客机');
  const coat=v.material({map:body.material.map,side:T.FrontSide,roughness:.39,metalness:.09});
  coat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 doorPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndoorPoint=position;');
    shader.fragmentShader='varying vec3 doorPoint;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nif(doorPoint.x<0.&&abs(doorPoint.z-8.825)<1.1&&doorPoint.y>3.02&&doorPoint.y<5.21)discard;');
  };
  body.material=coat;
  const k=v.kit();
  k.box(-1.98,-.045,8.825,.65,.09,2.22,airline.stripe);
  for(const z of [7.74,9.91])k.box(-2.05,1.17,z,.55,2.34,.091,'#e9ecea');
  k.box(-2.05,2.305,8.825,.55,.11,2.22,'#e9ecea');
  k.face(-2.323,2.48,8.82,2.09,.28,(g,w,h)=>{
    g.fillStyle='#edf1ec';g.fillRect(0,0,w,h);g.fillStyle=airline.ink;g.textAlign='center';
    g.font='bold '+Math.floor(h*.67)+'px sans-serif';g.fillText(airline.name,w*.5,h*.74,w*.91);
  },-PI/2,true,384);
}
function outsideStand(v,k,airline){
  if(airline.remote)boardingExterior(v,airline);
  const apron=v.mesh(v.root,v.materials.panel,v.material({color:0xa0aaa6,roughness:.84}),'客舱窗外 · 停机坪');
  apron.rotation.x=-PI/2;apron.scale.set(155,161,1);apron.position.set(0,-3.32,0);
  for(const side of [-1,1]){
    k.box(side*21.6,-3.300,0,.18,.033,47.9,'#b19a62');
    for(let i=0;i<9;i++)k.box(side*18.3,-3.293,-19.2+i*5.0,.112,.036,2.6,'#bea46c');
    const other=new v.T.Group(),remaining=airlines.filter(a=>a!==airline);
    other.position.set(side*37.8,-3.29,-6.53);other.rotation.y=.09;v.root.add(other);
    airliner(v.T,v.materials,other,remaining[side>0?1:0]);
  }
  k.box(1.3,2.75,-30.8,87.25,12.13,.655,'#c7c9c0');
  k.box(1.3,8.79,-30.75,86.4,.44,1.14,'#9aaaa6');
  for(let x=-40;x<43;x+=3.02){
    k.box(x,4.50,-30.43,2.87,3.16,.116,'#799199');
    k.box(x,1.213,-30.43,2.76,1.84,.110,'#94a7a5');
  }
}

// Preserve valid original boarding choices before resolving conflicts with seated travelers.
function boardingAssignments(seats,residentSeats,preferred){
  const eligible=new Set(seats),occupied=new Set(residentSeats);
  const reserved=new Set(preferred.filter(s=>eligible.has(s)&&!occupied.has(s)));
  const assigned=[];
  preferred.forEach((slot,i)=>{
    const from=seats.indexOf(slot);
    if(from<0)return;
    let seat=slot;
    if(occupied.has(slot)){
      seat=null;
      for(let step=1;step<seats.length;step++){
        const next=seats[(from+step)%seats.length];
        if(!occupied.has(next)&&!reserved.has(next)){seat=next;break;}
      }
    }
    if(seat!==null){occupied.add(seat);assigned.push({seat,i});}
  });
  return assigned;
}

export function airportCabin(T,materials,entry,map,airline,makePerson,audio,leave){
  const v=venueScene(T,materials,entry,0xa4bbc5),k=v.kit();
  v.sky.groundColor.set(0x9ca8a6);
  cabinShell(v,k,airline);jetBridge(v,k,airline);outsideStand(v,k,airline);
  const crew=actor({seated:makePerson},v.root,7);crew.group.name='客舱乘务员';
  walk(crew,0,1.02,0,8.91,PI*.90,0);
  const seats=seatCushions(v,k,airline);
  const residentSeats=seats.filter((_,i)=>i%2===0);
  const residents=residentSeats.map((s,i)=>{
    const person=actor({seated:makePerson},v.root,i+3);person.group.name='客舱入座旅客';
    seatActor(person,0,s.x,s.z,0);
    return {...s,person};
  });
  const boarding=boardingAssignments(seats,residentSeats,seats.filter((_,i)=>i%9===3).slice(0,3)).map(({seat:s,i})=>{
    const person=actor({seated:makePerson},v.root,i+5);person.group.name='登机旅客';
    return {...s,i,person,path:pathLine([[-11.9,8.70],[-.18,8.70],[-.12,s.z+.34],[s.x,s.z+.12]])};
  });
  const cockpit=new T.Group();cockpit.position.z=12.39;v.root.add(cockpit);
  cockpitModel(v,cockpit,map.runway,airline);
  const walker=venueWalker(v,airline.remote?[...boardStart,-3.3,.29]:boardStart,(x,z)=>
    [bridge,aisle,rear,pilots].some(rect=>inRect(x,z,rect))||
    inRect(x,z,front)&&(z<9.66||Math.abs(x)<.64)||inRect(x,z,[-.40,-11.32,.40,-11.17])?(airline.remote?stairFloor(x):0):null);
  const p=walker.p;
  let trainer=null,entered=null,flown=false;
  const atDeck=()=>p.z>11.83&&Math.abs(p.x)<.43;
  const atDoor=()=>p.x<-10.2&&p.z>7.73&&p.z<9.93;
  const atSeat=()=>Math.abs(p.z-windowSeat.z)<.74&&Math.abs(p.x)<.49;
  function launch(passenger){
    trainer=airportTrainer(T,materials,entry,map,airline,passenger,()=>{trainer?.dispose();trainer=null;});
    audio.playDoorChime();
  }
  function use(toast){
    if(trainer){trainer.dispose();trainer=null;return true;}
    if(p.seated){launch(true);return true;}
    if(atDoor()){leave(flown);return true;}
    if(atDeck()){
      launch(false);
      toast('手动驾驶',matchMedia('(pointer: coarse), (max-width:640px)').matches?
        '按住油门＋，126 节后按抬头。点视角切换画面。':'按住 W 加油，126 节后按 ↓ 抬头。V 切换视角。');
      return true;
    }
    if(atSeat()){
      walker.place(windowSeat.x,windowSeat.z,windowSeat.yaw,-.064,0,true);audio.playDoorChime();
      toast('靠窗座位','F 开始乘机观景，W 起身。');
    }
    return true;
  }
  v.finish();
  return {use,positionAt:walker.place,
    flightKey:(code,repeat)=>trainer?.key(code,repeat),
    get flightSound(){return trainer?.p??null;},
    get flightCamera(){return trainer;},get flying(){return !!trainer;},
    get position(){return trainer?trainer.position:walker.position;},
    get mode(){return trainer?(trainer.passenger?'乘机观景':'手动驾驶 · 骆岗'):p.x< -1.66?(airline.remote?'远机位客梯':'登机廊桥'):atDeck()?'驾驶舱':airline.short+' · 客舱';},
    get prompt(){return trainer?'返回客舱':p.seated?'起飞观景':atDoor()?'返回候机厅':atDeck()?'坐到驾驶位':atSeat()?'入座 02A':'';},
    get detail(){
      if(trainer?.passenger)return '从客舱窗户看新航站楼和骆岗公园。拖动调整视野，F 返回。';
      if(trainer)return 'B 停机刹车 · W/S 油门 · ↓/↑ 俯仰 · A/D 坡度 · Q/E 尾舵 · G 起落架 · H 襟翼 · V 切换视角 · R 重置 · F 返回';
      if(p.seated)return 'F 开始乘机观景，W 起身。';
      return p.x< -1.66?(airline.remote?'沿客梯上楼进入飞机。':'沿廊桥直走进入飞机。'):'02A 可以入座观景。机头方向可进入驾驶舱。';
    },
    get status(){
      const flight=trainer?{...trainer.p,passenger:trainer.passenger,chase:trainer.chase,view:trainer.view}:null;
      return {stage:flight?(flight.passenger?'passenger':'pilot'):atDeck()?'cockpit':p.x< -1.66?(airline.remote?'stairs':'jetbridge'):'cabin',
        seats:108,passengers:residents.length+boarding.length,boarding:boarding.length,seated:p.seated,flight};
    },
    orbit(...args){(trainer??walker).orbit(...args);},
    drawMap(g){if(trainer)trainer.drawMap(g);else venueMap(g,p,zones,bounds,airline.gate+' · '+airline.short,[[0,12.0,'#e9c674'],[0,windowSeat.z,'#e0bb8d']]);},
    frame(renderer,aspect,keys,dt,time){
      if(trainer){
        trainer.frame(renderer,aspect,keys,dt,time);
        flown||=!trainer.p.ground&&trainer.p.altitude>5;
        return;
      }
      entered??=time;
      if(p.seated&&(keys.has('KeyW')||keys.has('ArrowUp')))walker.place(0,windowSeat.z,0);
      walker.step(keys,dt);
      for(const s of residents)seatActor(s.person,time,s.x,s.z,0);
      for(const s of boarding){
        const distance=(time-entered-s.i*5.95)*.805;
        if(distance<0){s.person.group.visible=false;continue;}
        s.person.group.visible=true;
        if(distance>s.path.length)seatActor(s.person,time,s.x,s.z,0);
        else {
          const [x,z,yaw]=s.path.at(distance);
          s.person.group.visible=Math.hypot(p.x-x,p.z-z)>1.22;
          walk(s.person,time,x,airline.remote?stairFloor(x):0,z,yaw,.57);
        }
      }
      walker.look(renderer,aspect,dt);
    },
    dispose(){trainer?.dispose();trainer=null;v.dispose();},
  };
}
