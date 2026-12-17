import {aquariumFauna} from './aquarium-fauna.js';
import {actor,visitAt,walk} from '../../gameplay/daily-life.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {inRect,venueMap,venueScene,venueWalker} from './venue-walk.js';

const bounds = [-9.15,-18.0,9.15,19.0];
const gallery = [-9.15,4.95,9.15,19.0], passage = [-2.51,-12.50,2.51,5.34];
const lookout = [-5.38,-18,5.38,-12.05];
const reef = {x:7.08,z:11.21,front:5.19};
const tanks = [7.56,11.21,14.86].map(z=>({x:-6.57,z,radius:.91,bottom:.56}));
const exit = {x:0,z:17.78};
const exhibits = [
  {x:3.65,z:11.70,title:'珊瑚礁鱼群',detail:'珊瑚礁的孔隙提供藏身处。小型鱼常结群在礁体上方活动。'},
  {x:-4.91,z:11.20,title:'海月水母',detail:'透过半透明伞体可以看见四个环状生殖腺。水母收缩伞缘，缓慢推进。'},
  {x:.92,z:-3.75,title:'抬头看黑鳍礁鲨',detail:'辨认背鳍尖端的黑斑。海龟和鳐鱼也会从隧道两侧游过。'},
];
const zones = [
  [-9.15,4.95,-4.1,16.4,'#55567c','水母'],
  [4.1,4.95,9.15,16.4,'#377575','珊瑚礁'],
  [-4.1,4.95,4.1,19,'#526b71','入口'],
  [-2.51,-12.5,2.51,4.95,'#327a83','隧道'],
  [-5.38,-18,5.38,-12.5,'#506b73','观察台'],
];
const frameColor = '#546970', panelColor = '#355361';

function aquariumCaustics(v) {
  const time = {value:0};
  const mat = v.material({transparent:true,depthWrite:false,side:v.T.DoubleSide});
  // A pair of moving projected wave patterns lights the sand and the walkway.
  // This shares one small shader across every tank and requires no image asset.
  mat.onBeforeCompile=shader=>{
    shader.uniforms.aquariumTime=time;
    shader.vertexShader='varying vec3 ripplesAt;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nripplesAt = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader=`uniform float aquariumTime;
      varying vec3 ripplesAt;
      float ripple(vec2 p) {
        vec2 field = p + vec2(sin(p.y*.72),cos(p.x*.56))*1.7;
        float wave = sin(field.x*.98+cos(field.y*.74)) + cos(field.y*1.16+sin(field.x*.62));
        return pow(1.0-clamp(abs(wave)*1.46,0.0,1.0),3.0);
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 rippleUV = ripplesAt.xz*2.25+vec2(ripplesAt.y*1.7,0.0);
      float t = aquariumTime*.53;
      float a = ripple(rippleUV + vec2(t,t*.53));
      float b = ripple(mat2(.5,.866,-.866,.5)*rippleUV + vec2(-t*.67,t*.89));
      float shade = .62+.38*sin(rippleUV.x*.18+rippleUV.y*.19+t*.44);
      gl_FragColor = vec4(.27,.67,.77,(a*.21+b*.14)*shade);
    `);
  };
  mat.customProgramCacheKey=()=> 'aquarium-caustics';
  function sheet(x,y,z,w,d,pitch=-Math.PI/2,yaw=0) {
    const mesh=v.mesh(v.root,v.materials.panel,mat,'随水面移动的光纹');
    mesh.position.set(x,y,z);mesh.rotation.set(pitch,yaw,0);mesh.scale.set(w,d,1);mesh.renderOrder=1;
  }
  return {sheet,update(t){time.value=t;}};
}

function portal(v,k,z,w,h,caption,subtitle,side=1) {
  const finish=interiorFinish(v.T,'powderCoat');
  for(const side of [-1,1]) {
    k.finishBox(finish,side*(w*.5+.088),h*.5,z,.176,h+.13,.30,frameColor);
    k.box(side*(w*.5-.028),.42,z,.066,.065,.42,'#b2cccd');
  }
  k.finishBox(finish,0,h+.01,z,w+.36,.19,.35,frameColor);
  v.board(k,0,h+.42,z+side*.212,w+.42,.60,caption,subtitle,'合肥海洋世界','#255565',side===1?0:Math.PI);
}

function tunnel(v,k,caustics) {
  const radius=2.58, spring=.45, z0=-12.58,z1=5.23,length=z1-z0,mid=(z0+z1)*.5;
  const arch=[[-radius,.064]];
  for(let i=0;i<=32;i++) {
    const theta=Math.PI*(1-i/32);
    arch.push([radius*Math.cos(theta),spring+radius*Math.sin(theta)]);
  }
  arch.push([radius,.064]);
  const positions=[], indices=[], n=arch.length;
  for(const z of [z0,z1])for(const [x,y] of arch)positions.push(x,y,z);
  for(let i=1;i<n;i++)indices.push(i-1,i,i-1+n,i,i+n,i-1+n);
  const acrylic=v.material({color:'#70b5c3',metalness:.05,roughness:.22,
    opacity:.082,transparent:true,side:v.T.DoubleSide,depthWrite:false,forceSinglePass:true});
  const window=v.mesh(v.root,v.geometry(positions,indices),acrylic,'海底隧道 · 弧形亚克力');
  window.renderOrder=4;
  const joints=v.material({color:'#89b9bd',transparent:true,opacity:.45,depthWrite:false,side:v.T.DoubleSide},true);
  const ribGeometry=[];
  for(let i=1;i<n;i++) {
    const [x,y]=arch[i-1],[X,Y]=arch[i],d=.031;
    ribGeometry.push(x,y,-d,X,Y,-d,X,Y,d,x,y,-d,X,Y,d,x,y,d);
  }
  const seam=v.geometry(ribGeometry);
  for(let i=0;i<6;i++) {
    const z=z0+length*i/5;
    const rib=v.mesh(v.root,seam,joints,'亚克力接缝');rib.position.z=z;rib.renderOrder=4;
  }
  const trim=interiorFinish(v.T,'ribbedMetal');
  for(const side of [-1,1]) {
    k.finishBox(trim,side*2.52,.116,mid,.205,.232,length,'#587b80');
    k.box(side*2.44,.212,mid,.046,.038,length,'#b0d5d4');
    k.box(side*2.35,.008,mid,.033,.01,length,'#94d3d1');
    for(let i=0;i<17;i++)k.box(side*2.43,.076,z0+.32+i*1.05,.036,.033,.14,'#d2f9ed');
  }
  caustics.sheet(0,.009,mid,4.99,length);
  const stone=interiorFinish(v.T,'stone'),concrete=interiorFinish(v.T,'concrete');
  for(const side of [-1,1]) {
    k.finishBox(stone,side*5.75,-.10,mid,6.33,.17,length,'#638e8a');
    k.finishBox(concrete,side*9.0,3.43,mid,.18,6.92,length,'#366978');
    caustics.sheet(side*5.75,-.012,mid,6.22,length);
  }
  // Opaque bulkheads enclose the tank and leave the public passage open.
  for(const z of [z0-.045,z1+.045]) {
    for(const side of [-1,1])k.finishBox(concrete,side*5.84,3.55,z,6.52,7.12,.34,'#305361');
    k.finishBox(concrete,0,5.23,z,5.27,3.46,.34,'#2d5060');
  }
  // Darken the areas above the curved corners without blocking the view at eye level.
  const shape=[];
  for(let i=1;i<n-1;i++) {
    const [x,y]=arch[i-1],[X,Y]=arch[i];
    shape.push(x,y,0,X,Y,0,X,3.47,0,x,y,0,X,3.47,0,x,3.47,0);
  }
  const arches=v.geometry(shape),lintel=v.material({color:'#355762',side:v.T.DoubleSide,roughness:.76});
  for(const z of [z0-.12,z1+.12]) v.mesh(v.root,arches,lintel,'隧道出入口拱框').position.z=z;
  const surface=v.mesh(v.root,v.materials.panel,v.material({
    color:'#81bac8',side:v.T.DoubleSide,roughness:.42,emissive:'#1a768c',emissiveIntensity:.34
  }),'上方水面');
  surface.rotation.x=Math.PI*.5;surface.scale.set(17.3,length,1);surface.position.set(0,6.76,mid);
  caustics.sheet(0,6.749,mid,17.3,length,Math.PI*.5);
}

function reefRock(v,k,x,z,scale,seed,y=.0) {
  const stone=interiorFinish(v.T,'stone');
  const colors=['#65807b','#859785','#596e69','#878677'];
  for(let i=0;i<5;i++) {
    const a=seed+i*2.4,s=scale*(.52+.20*Math.sin(i+seed)),h=s*(.57+i*.16);
    k.part(v.materials.ball,stone,x+.54*scale*Math.sin(a),y+.28*h,z+.49*scale*Math.cos(a),
      s*1.82,h,s*1.41,colors[(seed+i)%4],a,0,.17);
  }
  for(let branch=0;branch<4;branch++) {
    const a=branch*1.57+seed, r=.42*scale, px=x+r*Math.sin(a), pz=z+r*Math.cos(a);
    const shade=['#8d8b5b','#c98b70','#a084a8','#68998b'][(seed+branch)%4];
    const height=scale*(.53+.20*Math.cos(a));
    const stem=y+.23*scale;
    for(let leaf=-1;leaf<=1;leaf+=2) {
      const dx=Math.sin(a+.6*leaf)*.26*scale,dz=Math.cos(a+.6*leaf)*.24*scale;
      k.rod(px,stem,pz,px+dx,stem+height,pz+dz,.038*scale,shade);
      for(let i=1;i<4;i++) {
        const at=i/4;const u=px+dx*at,b=stem+height*at,w=pz+dz*at;
        k.rod(u,b,w,u+leaf*.14*scale,b+.15*scale,w+.09*scale,.031*scale,shade);
      }
    }
  }
}

function displays(v,k,caustics) {
  const {T,root,materials}=v;
  const metal=interiorFinish(T,'powderCoat'), stone=interiorFinish(T,'glazedCeramic');
  const glass=v.material({color:'#82b9c4',metalness:.055,roughness:.25,
    transparent:true,opacity:.11,side:T.DoubleSide,depthWrite:false,forceSinglePass:true});
  k.finishBox(stone,reef.x,.28,reef.z,3.84,.54,8.74,'#607c80');
  k.finishBox(metal,reef.x,4.73,reef.z,3.86,.48,8.80,frameColor);
  k.box(8.97,2.61,reef.z,.17,4.36,8.75,'#356c7f');
  for(const side of [-1,1]) k.box(reef.x,2.58,reef.z+side*4.33,3.81,4.53,.17,'#326374');
  const window=v.mesh(root,materials.panel,glass,'珊瑚礁 · 观景窗');
  window.rotation.y=-Math.PI/2;window.position.set(reef.front,2.56,reef.z);
  window.scale.set(8.54,4.13,1);window.renderOrder=4;
  const beam=interiorFinish(T,'steel');
  for(const s of [-1,1])k.finishBox(beam,reef.front,.51+(s+1)*2.07,reef.z,.15,.10,8.72,'#a2b6b3');
  for(let i=-2;i<=2;i++)k.finishBox(beam,reef.front,2.57,reef.z+2.15*i,.099,4.18,.071,'#a2b6b3');
  for(let i=0;i<8;i++)reefRock(v,k,reef.x+.68+.27*Math.sin(i*2.4),reef.z-3.76+i*1.07,.71+.20*Math.sin(i),i,.53);
  caustics.sheet(reef.x,.559,reef.z,3.75,8.51);
  caustics.sheet(8.866,2.61,reef.z,8.35,3.74,0,-Math.PI/2);
  const light=v.material({color:'#86ced5'},true);
  k.finishBox(light,reef.front+.66,4.417,reef.z,.075,.045,8.41,'#e7fcf5');
  const reefLight=new T.PointLight(0xc8e8ef,9.7,10,1.3);
  reefLight.position.set(reef.x-.36,3.97,reef.z);v.scene.add(reefLight);

  // Edge lighting makes the cylinder profile visible while keeping the water clear.
  const tubeGeo=new T.CylinderGeometry(1,1,1,42,1,true),silver='#9eabb4';
  const tube=v.material({color:'#a4bad7',metalness:.09,roughness:.23,transparent:true,opacity:.14,
    side:T.DoubleSide,depthWrite:false,forceSinglePass:true});
  const backdrop=v.material({color:'#303957',roughness:.59});
  const rim=v.material({color:'#a0c7de'},true);
  k.finishBox(metal,-7.95,2.72,11.21,2.33,5.44,11.64,'#2f3e57');
  k.finishBox(backdrop,-7.0,4.32,11.21,3.1,.43,11.66,'#687589');
  for(const tank of tanks) {
    const {x,z,radius:r}=tank;
    k.part(materials.round,metal,x,.28,z,r*2.24,.56,r*2.24,'#536475');
    k.part(materials.round,metal,x,3.47,z,r*2.19,.18,r*2.19,silver);
    k.part(materials.round,rim,x,3.36,z,r*2.04,.037,r*2.04,'#e0eaf7');
    k.part(materials.round,rim,x,.552,z,r*2,.019,r*2,'#8ec0e3');
    const cylinder=v.mesh(root,tubeGeo,tube,'水母展缸 · 透明亚克力');
    cylinder.position.set(x,1.995,z);cylinder.scale.set(r,2.87,r);cylinder.renderOrder=4;
    const backLight=new T.PointLight(0x7fb8e8,6.3,4.5,1.7);
    backLight.position.set(x+.37,3.2,z);v.scene.add(backLight);
  }
  return ()=>tubeGeo.dispose();
}

function guests(v, makePerson) {
  const lanes=[
    [[0,-.92,18.1],[6.2,-1.06,11.1],[11.1,-4.80,11.1,-Math.PI/2,'watch'],
      [17,-4.80,11.1,-Math.PI/2],[21,-.91,6.46],[28,-.92,-2.14,-.27,'point'],
      [33,-.92,-2.14,-.27],[42,-1.0,-13.30],[52,1.57,-15.3,0,'watch'],
      [57,1.57,-15.3],[64,.92,-9.7],[76,1.10,3.9],[89,-.92,18.1]],
    [[0,1.0,18.4],[5.8,1.23,12.1],[11,3.90,11.75,Math.PI/2,'watch'],
      [16,3.90,11.75,Math.PI/2],[22,1.12,6.17],[29,1.10,-1.36,.89,'point'],
      [34,1.10,-1.36,.89],[44,1.06,-13.76],[54,-1.54,-15.18,0,'watch'],
      [59,-1.54,-15.18],[66,-.87,-9.7],[78,-1.10,3.9],[92,1,18.4]],
  ];
  const visitors=Array.from({length:6},(_,i)=>{
    const child=i===1||i===4, person=actor({seated:makePerson},v.root,i*7+13,child);
    person.group.name=child?'参观海洋馆的儿童':'参观海洋馆的游客';
    return {person,route:lanes[i<3?0:1],offset:[14,12.92,47,16,14.85,59][i],child};
  });
  return t=>{
    for(const {person,route,offset,child} of visitors) {
      const step=visitAt(route,(t+offset)%route.at(-1)[0]);
      walk(person,t,step.x,0,step.z,step.yaw,step.moving?.63:0);
      if(!step.moving && step.activity) {
        person.rig.head.rotation.x=step.activity==='point'?-.29:child?-.17:-.08;
        person.rig.armR.rotation.x=step.activity==='point'?-1.28:-.34;
        person.rig.forearmR.rotation.x=step.activity==='point'?-.61:-.20;
      }
    }
  };
}

export function aquariumRoom(T,materials,entry,makePerson) {
  const v=venueScene(T,materials,entry,'#253f4c'), solids=[];
  v.sky.color.set('#c2e0ee');v.sky.groundColor.set('#677887');v.sky.intensity=1.24;
  v.key.intensity=.68;v.key.color.set('#d1ebef');
  v.scene.fog=new T.Fog('#254c61',12,38);
  const k=v.kit(v.root,(x,z,w,d)=>solids.push([x-w,z-d,x+w,z+d]));
  const terrazzo=interiorFinish(T,'terrazzo'), pavers=interiorFinish(T,'platformGranite');
  const concrete=interiorFinish(T,'concrete'), matte=interiorFinish(T,'powderCoat');
  const finishFloor=(rect,finish,color)=>{
    const [x,z,X,Z]=rect;k.finishBox(finish,(x+X)*.5,-.072,(z+Z)*.5,X-x,.144,Z-z,color);
  };
  finishFloor([-9.15,5.23,9.15,19],terrazzo,'#889797');
  finishFloor([-2.51,-12.43,2.51,5.23],pavers,'#68858c');
  finishFloor([-5.38,-18,5.38,-12.43],terrazzo,'#7e9394');
  for(const side of [-1,1]) {
    k.finishBox(concrete,side*9.12,2.55,12.0,.17,5.10,14.04,'#57727b');
    k.finishBox(concrete,side*5.33,2.04,-15.27,.15,4.11,5.44,'#4c6570');
    k.finishBox(concrete,side*5.29,2.56,18.98,7.62,5.12,.18,'#5b7480');
    k.finishBox(concrete,side*7.15,2.08,-12.78,3.78,4.24,.18,'#445f69');
  }
  k.finishBox(concrete,0,2.11,-17.99,10.71,4.28,.18,'#496471');
  k.finishBox(matte,0,5.09,11.99,18.21,.14,14,'#496270');
  k.finishBox(matte,0,4.22,-15.26,10.71,.14,5.52,'#405d6c');
  const luminance=v.material({color:'#ceedec'},true);
  for(const z of [6.38,9.5,12.62,15.74,18.1,-16.4]) {
    k.finishBox(matte,0,z<0?4.14:5.0,z,z<0?8.65:13.50,.12,.16,frameColor);
    k.finishBox(luminance,0,z<0?4.052:4.907,z,z<0?8.28:13.16,.055,.084,'#e1f3ed');
  }
  portal(v,k,18.86,2.98,2.78,'出口','返回明珠街区',-1);
  portal(v,k,5.47,5.22,3.37,'海底隧道','鱼群　鲨鱼　海龟');
  portal(v,k,-12.72,5.22,3.37,'海底隧道','往入口、珊瑚礁和水母展缸',-1);
  v.board(k,0,2.12,-17.84,5.68,1.18,'隧道观察台','回程请沿隧道步行','观景与休息','#244d69');
  v.board(k,-4.50,3.16,5.43,2.49,.71,'水母展区','左侧展缸','展区导向','#515574');
  v.board(k,4.50,3.16,5.43,2.49,.71,'珊瑚礁','右侧观景窗','展区导向','#336570');

  const caustics=aquariumCaustics(v);
  tunnel(v,k,caustics);const disposeTubes=displays(v,k,caustics);
  for(const side of [-1,1])for(let i=0;i<8;i++) {
    reefRock(v,k,side*(3.91+1.24*(i%3)),3.80-i*2.22,1.12+.19*Math.sin(i*1.41),i+(side+1)*3);
  }
  const stone=interiorFinish(T,'stone');
  for(const side of [-1,1])for(let i=0;i<15;i++){
    const depth=4.24-i*1.10,height=.86+.73*(1+Math.cos(i*2.16));
    k.part(materials.ball,stone,side*(7.84+.40*Math.sin(i)),.31*height,depth,2.40,height,1.78,
      i%3?'#456a71':'#66857b',i*.42,0,.22);
  }
  const upperLight=new T.PointLight(0x93deeb,13.1,13,1.18);
  upperLight.position.set(0,5.70,-3.0);v.scene.add(upperLight);
  for(const side of [-1,1]) {
    k.bench(side*3.40,-15.97,2.24,Math.PI);
    k.bench(side*3.79,16.73,1.85,Math.PI);
  }
  for(const [i,spot] of exhibits.entries()) {
    const x=i===1?-5.36:i===2?2.35:4.83, z=spot.z;
    const angle=i===1?Math.PI/2:-Math.PI/2, front=-Math.sign(x);
    if(i!==2){
      k.finishBox(matte,x,.59,z,.13,1.18,.88,frameColor);k.solid(x,z,.14,.46);
    }
    v.board(k,x+front*.075,i===2?1.11:1.18,z,.86,.39,spot.title,'靠近阅读','海洋观察','#254d5c',angle);
  }
  for(const tank of tanks)k.solid(tank.x,tank.z,1.02,1.02);
  k.solid(reef.x,reef.z,1.91,4.40);
  const wildlife=aquariumFauna(v,reef,tanks),moveVisitors=guests(v,makePerson);
  v.finish();
  const clear=(x,z)=>[gallery,passage,lookout].some(rect=>inRect(x,z,rect,.17))&&
    !solids.some(rect=>inRect(x,z,[rect[0]-.21,rect[1]-.21,rect[2]+.21,rect[3]+.21]));
  const walker=venueWalker(v,[0,17.63,Math.PI],(x,z)=>clear(x,z)?0:null),p=walker.p;
  const near=(point,r)=>Math.hypot(p.x-point.x,p.z-point.z)<r;
  const focus=()=>exhibits.find(spot=>near(spot,1.36));
  const toExit=()=>near(exit,1.50);
  return {
    visit:entry,soundRoom:'aquarium',
    get position(){return walker.position;},
    get prompt(){const spot=focus();return toExit()?'出门':spot?'阅读'+spot.title:'';},
    get detail(){return p.z<-12.50?'隧道观察台 · 沿原路回到出口':p.z<5.23?'海底隧道 · 拖动视角观察上方和两侧':'水母、珊瑚礁展缸 · 直行进入海底隧道';},
    get exits(){return {exit,info:exhibits[2]};},
    clear,
    use(toast){if(toExit())return false;const spot=focus();if(spot)toast(spot.title,spot.detail);return true;},
    frame(renderer,aspect,keys,dt,t){
      walker.step(keys,dt);caustics.update(t);wildlife.update(t);moveVisitors(t);walker.look(renderer,aspect,dt);
    },
    orbit:walker.orbit,
    drawMap(g){venueMap(g,p,zones,bounds,entry.name,exhibits.map(spot=>[spot.x,spot.z,'#c6eaef']));},
    dispose(){wildlife.dispose();disposeTubes();v.dispose();},
  };
}
