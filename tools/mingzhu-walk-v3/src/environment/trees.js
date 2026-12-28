import {seasonUniform} from '../world/district-mods.js';
import {atmosphere} from './atmosphere.js';
import {city} from '../core/city-kit.js';
import {textureImage} from '../rendering/texture-image.js';
// Tree meshes use metres at placement and a height of one metre in the reusable geometry.
const tau = 2 * Math.PI;
const pitch = 112;
const atlasColumns = 6;
const atlasRows = 4;
const cellPixels = 112;
const border = 5;
const litterTile = 19;

const species = {
  crape: {name:'紫薇', leaf:7, bark:9, width:.48, stem:.031, habit:'forked', tint:0xe3eacb},
  camphor: {name:'香樟', leaf:0, bark:8, width:.47, low:.34, limbs:12, lift:.20, stem:.031, spray:.183, habit:'round', tint:0xdbe7d4},
  plane: {name:'悬铃木', leaf:1, bark:9, width:.51, low:.38, limbs:11, lift:.26, stem:.040, spray:.210, habit:'vase', tint:0xe6ecd4},
  ginkgo: {name:'银杏', leaf:2, bark:8, width:.32, low:.34, limbs:12, lift:.24, stem:.024, spray:.159, habit:'column', tint:0xe7edbf},
  willow: {name:'垂柳', leaf:4, bark:8, width:.52, low:.32, limbs:12, lift:.25, stem:.036, spray:.203, habit:'weeping', tint:0xd7e6c0},
  poplar: {name:'杨树', leaf:1, bark:9, width:.31, low:.38, limbs:13, lift:.19, stem:.024, spray:.15, habit:'column', tint:0xcde3b4},
  redwood: {name:'水杉', leaf:5, bark:10, width:.28, low:.19, limbs:15, lift:.063, stem:.028, spray:.149, habit:'conical', tint:0xd8ead5},
  pine: {name:'马尾松', leaf:6, bark:10, width:.41, low:.44, limbs:10, lift:.16, stem:.030, spray:.199, habit:'umbrella', tint:0xd4dfc2},
  osmanthus: {name:'桂花', leaf:0, accent:3, bark:8, width:.49, low:.25, limbs:10, lift:.20, stem:.028, spray:.158, habit:'round', tint:0xd2e2cb},
  tallow: {name:'乌桕', leaf:7, bark:8, width:.46, low:.31, limbs:11, lift:.22, stem:.032, spray:.208, habit:'vase', tint:0xeae8c8},
  cedar: {name:'雪松', leaf:11, bark:10, width:.42, low:.16, limbs:15, lift:.057, stem:.033, spray:.191, habit:'conical', tint:0xd6e3dd},
  plum: {name:'红梅', leaf:12, bark:10, width:.53, low:.24, limbs:10, lift:.19, stem:.034, spray:.164, habit:'vase', tint:0xf4ded9},
  magnolia: {name:'广玉兰', leaf:0, accent:13, bark:8, width:.35, low:.35, limbs:11, lift:.21, stem:.031, spray:.192, habit:'column', tint:0xd4e6d0},
  goldenrain: {name:'黄山栾树', leaf:14, bark:8, width:.43, low:.39, limbs:10, lift:.23, stem:.026, spray:.193, habit:'vase', tint:0xe3e9ca},
  sweetgum: {name:'枫香', leaf:15, bark:8, width:.38, low:.33, limbs:11, lift:.18, stem:.031, spray:.171, habit:'column', tint:0xe4edce},
  oak: {name:'麻栎', leaf:16, bark:10, width:.49, low:.35, limbs:12, lift:.24, stem:.039, spray:.179, habit:'round', tint:0xe0e8c9},
  wingnut: {name:'枫杨', leaf:17, bark:9, width:.54, low:.34, limbs:11, lift:.18, stem:.038, spray:.207, habit:'weeping', tint:0xdbe9ce},
  bamboo: {name:'毛竹', leaf:18, bark:8, width:.37, low:.42, limbs:10, lift:.16, stem:.007, spray:.177, habit:'bamboo', tint:0xd7edcc},
  maple: {name:'鸡爪槭', leaf:20, bark:8, width:.53, low:.29, limbs:10, lift:.14, stem:.026, spray:.172, habit:'umbrella', tint:0xf1e8d4},
  podocarpus: {name:'罗汉松', leaf:17, bark:10, width:.46, low:.34, limbs:10, lift:.13, stem:.035, spray:.155, habit:'umbrella', tint:0xc9dec1},
};

const habitats = {
  street:['camphor','plane','plane','camphor','ginkgo','camphor','goldenrain','magnolia','tallow','sweetgum'],
  court:['camphor','osmanthus','osmanthus','ginkgo','tallow','magnolia','maple','goldenrain','plum'],
  park:['camphor','plane','camphor','ginkgo','tallow','magnolia','osmanthus','oak','cedar','maple','goldenrain'],
  shore:['willow','redwood','willow','wingnut','redwood','tallow','willow','camphor','wingnut'],
  forest:['pine','camphor','pine','sweetgum','oak','pine','cedar','oak','camphor','pine','tallow'],
  garden:['osmanthus','ginkgo','magnolia','camphor','redwood','tallow','maple','plum','cedar','sweetgum','bamboo','goldenrain'],
};

const streetAvenues = {
  '天鹅湖路':['plane','camphor','ginkgo'], '祁门路':['camphor','goldenrain','magnolia'],
  '华阳路':['ginkgo','plane','goldenrain'], '花亭湖路':['goldenrain','magnolia','camphor'],
  '怀宁路':['camphor','plane','magnolia'], '潜山路':['plane','ginkgo','camphor'],
};

export function chooseTree(habitat, sample) {
  const list=habitats[habitat];
  return list[Math.min(list.length-1,Math.floor(sample*list.length))];
}

export function avenueTree(name, sample) {
  const list=streetAvenues[name];
  return list ? list[sample<.70?0:sample<.88?1:2] : name&&sample<.68?city.avenue(name):chooseTree('street',sample);
}

function randomSequence(seed) {
  let state=seed>>>0;
  return ()=>{
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  };
}

function atlasUV(tile,u,v) {
  const span=cellPixels-2*border;
  return [(tile%atlasColumns+(border+span*u)/cellPixels)/atlasColumns,
    1-(Math.floor(tile/atlasColumns)+(cellPixels-border-span*v)/cellPixels)/atlasRows];
}

const crowns = {
  round: {length:.46, profile:t=>Math.sin(Math.PI*(.23+.71*t))**.60},
  vase: {length:.50, profile:t=>.52+.50*Math.sin(t*Math.PI*.94)},
  column: {length:.59, profile:t=>.47+.51*Math.sin(Math.PI*t**.70)},
  conical: {length:.75, profile:t=>(1-t)**.64},
  umbrella: {length:.34, profile:t=>.67+.26*Math.sin(t*8.3)+t*.14},
  weeping: {length:.38, profile:t=>1-.34*t+.19*Math.sin(t*Math.PI)},
};

function treeShape(T,tree,variant,detail,shrub) {
  const rand=randomSequence(439364+tree.leaf*23941+variant*74363+tree.name.charCodeAt(0)+(shrub?178515:0));
  const position=[],normals=[],uv=[],colors=[],foliage=[],indices=[];
  const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
  const bamboo=tree.habit==='bamboo',drooping=tree.habit==='weeping';
  const barkTint=new T.Color(bamboo?0xb1d17b:tree.bark===9?0xf3eee1:0xd7cdb9);
  const leafTint=new T.Color(tree.tint);
  const turn=rand()*tau,phase=rand()*tau;
  const lean=vec((rand()-.5)*.242,0,(rand()-.5)*.219);
  if(drooping||tree.habit==='umbrella')lean.multiplyScalar(1.27);

  function vertex(p,n,tile,u,v,tint,flex,tone) {
    position.push(p.x,p.y,p.z);
    normals.push(n.x,n.y,n.z);
    uv.push(...atlasUV(tile,u,v));
    colors.push(tint.r*tone,tint.g*tone,tint.b*tone);
    foliage.push(flex);
  }

  function tube(points,radii,sides,root=false) {
    const first=position.length/3;
    const along=points.at(-1).clone().sub(points[0]).normalize();
    const reference=Math.abs(along.y)>.78?vec(1,0,0):vec(0,1,0);
    let length=root?0:points[0].y*.65;
    for(let i=0;i<points.length;i++){
      if(i)length+=points[i].distanceTo(points[i-1]);
      const tangent=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize();
      const right=tangent.clone().cross(reference).normalize(),front=right.clone().cross(tangent);
      for(let j=0;j<=sides;j++){
        const a=(j%sides)*tau/sides;
        const n=right.clone().multiplyScalar(Math.cos(a)).addScaledVector(front,Math.sin(a));
        const ridges=root&&i<3?.29*(1-i*.39)*Math.sin(a*2+turn)**6:0;
        const radius=radii[i]*(.99+.07*Math.cos(a*3+i*.14)+ridges);
        const p=points[i].clone().addScaledVector(n,radius);
        vertex(p,n,tree.bark,j/sides,.5,barkTint,-1-length,.89+.13*Math.sin(a+1));
        if(i&&j){const idx=first+i*(sides+1)+j;indices.push(idx-sides-2,idx-1,idx-sides-1,idx-1,idx,idx-sides-1);}
      }
    }
  }

  // Bend the near foliage through its depth so a spray keeps a silhouette from the side.
  function spray(p,yaw,tilt,w,h,tone,tile=tree.leaf,roll=0) {
    const axis=vec(Math.cos(yaw),0,Math.sin(yaw));
    const lift=vec(-Math.sin(yaw)*Math.sin(tilt),Math.cos(tilt),Math.cos(yaw)*Math.sin(tilt));
    const right=axis.clone().multiplyScalar(Math.cos(roll)).addScaledVector(lift,Math.sin(roll));
    const up=lift.clone().multiplyScalar(Math.cos(roll)).addScaledVector(axis,-Math.sin(roll));
    const n=right.clone().cross(up),cols=detail===0?3:2,rows=detail===0?3:2;
    const start=position.length/3;
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const u=j/(cols-1),v=i/(rows-1);
      const curve=(1-(2*u-1)**2)*.15+(v-.5)**2*.42;
      const point=p.clone().addScaledVector(right,(u-.5)*w).addScaledVector(up,(v-.5)*h)
        .addScaledVector(n,curve*w);
      const normal=n.clone().addScaledVector(right,(u-.5)*.48).addScaledVector(up,(.5-v)*.34).normalize();
      vertex(point,normal,tile,u,v,leafTint,(.39+.61*(drooping?1-v:v))*Math.max(.38,p.y),tone*(.87+v*.21));
      if(i&&j){
        const b=start+i*cols+j;
        indices.push(b-cols-1,b-cols,b-1,b-1,b-cols,b);
      }
    }
  }

  function bambooGrove() {
    const count=detail===0?6:detail===1?4:3;
    for(let i=0;i<count;i++){
      const angle=turn+i*2.39996;
      const axis=vec(Math.cos(angle),0,Math.sin(angle));
      const base=axis.clone().multiplyScalar(.030+i*.012);
      const height=.76+.22*rand(),bow=.10+.15*rand();
      const stemAt=y=>base.clone().addScaledVector(axis,bow*y*y).add(vec(0,y*height,0));
      const levels=[-.015],radii=[.008];
      const rings=detail===0?9:detail===1?5:1;
      for(let n=1;n<=rings;n++){
        const t=n/(rings+1),radius=.007*(1-.77*t);
        levels.push(t-.009,t,t+.009);radii.push(radius,radius*1.36,radius*.98);
      }
      levels.push(1);radii.push(.0013);
      tube(levels.map(stemAt),radii,detail===0?5:4);
      const clusters=detail===0?6:detail===1?4:3;
      for(let j=0;j<clusters;j++){
        const t=.48+.48*j/(clusters-1),az=angle+j*2.16;
        const from=stemAt(t),tip=from.clone().add(vec(Math.cos(az)*.14,.057,Math.sin(az)*.14));
        if(detail<2)tube([from,tip],[.0030,.0007],3);
        const size=tree.spray*(1.17-t*.36);
        spray(tip,az,.47,size,size*.88,.8+.25*rand(),tree.leaf,.58-j*.19);
        if(detail===0)spray(tip.clone().lerp(from,.35),az+1.35,1.12,size*.87,size*.76,.75+.20*rand());
      }
    }
  }

  function branchingTree() {
    const crown=crowns[tree.habit],conical=tree.habit==='conical';
    const trunkAt=y=>vec(
      lean.x*Math.max(0,y)**1.53+.034*Math.sin(y*7.7+phase)*y,
      y,
      lean.z*Math.max(0,y)**1.64+.024*Math.sin(y*8.1+turn)*y);
    const barkAt=y=>tree.stem*(1.10-y)**1.25;
    const trunkHeight=conical||tree.habit==='column'?.97:.88;
    const levels=detail===0?[-.025,.032,.09,.19,.34,.52,.73,1]:
      detail===1?[-.018,.14,.42,.71,1]:[-.025,.42,.89];
    tube(levels.map(t=>trunkAt(t*trunkHeight)),
      levels.map(t=>barkAt(Math.max(0,t)*trunkHeight)*(t<0?1.44:t<.08?1.18:1)),
      detail===0?11:detail===1?6:4,true);

    if(detail===0){
      // Broad roots merge into the soil below the flare.
      for(let i=0;i<5;i++){
        const a=turn+i*2.39996,reach=tree.stem*(1.38+rand()*1.46);
        const rootAt=(t,y)=>vec(Math.cos(a)*reach*t,y,Math.sin(a)*reach*t);
        tube([rootAt(.12,.012),rootAt(.53,-.004),rootAt(1,-.027)],
          [tree.stem*.40,tree.stem*.32,tree.stem*.07],5);
      }
    }

    for(let i=0;i<tree.limbs;i++){
      const t=(i+.36)/tree.limbs;
      const a=turn+i*2.39996+(rand()-.5)*.62;
      const y=tree.low+crown.length*t+(rand()-.5)*.074;
      const span=tree.width*crown.profile(t)*(.72+.44*rand());
      const base=trunkAt(y),axis=vec(Math.cos(a),0,Math.sin(a)),side=vec(-Math.sin(a),0,Math.cos(a));
      const rise=Math.min(.99-y,tree.lift*(.76+rand()*.50));
      const end=base.clone().addScaledVector(axis,span).add(vec(0,rise,0));
      const fork=base.clone().lerp(end,.48).addScaledVector(side,(rand()-.5)*span*.34);
      if(drooping){
        fork.y+=rise*.53;
        end.y-=tree.spray*(tree.leaf===4?.41:.17);
      }else if(tree.habit==='vase')fork.y-=rise*.26;
      const thick=barkAt(y)*(.43+.20*rand());

      if(detail===0||detail===1&&i%2===0){
        tube([base,fork,end],[thick,thick*.62,thick*.13],detail===0?6:4);
      }
      const count=conical?4:5;
      for(let j=0;j<count;j++){
        const f=(j+.45)/count,sideSign=j%2?-1:1;
        const size=tree.spray*(.70+.57*rand())*(1-.25*t);
        const anchor=fork.clone().lerp(end,f*.91);
        const twig=anchor.clone().addScaledVector(side,sideSign*size*(.32+.52*rand())*(1-.36*f));
        twig.addScaledVector(axis,size*(.16+.44*rand()));
        twig.y+=(rand()-.34)*size*(drooping?.72:.93);
        const drop=drooping?(tree.leaf===4?.74:.34)*size*(.61+.71*f):0;
        const leaf=twig.clone().addScaledVector(axis,size*.19);
        leaf.y-=drop;
        const az=a+(rand()-.5)*2.54;
        const tilt=(rand()-.5)*(drooping?1.0:2.55);
        const tone=.78+.25*rand()+t*.12;
        const accent=tree.accent!==undefined&&(j+i*3+variant)%7===1?tree.accent:tree.leaf;
        if(detail===0){
          if(j%2===0)tube([anchor,twig,leaf],[thick*.35,thick*.21,.0009],3);
          spray(leaf,az,tilt,size*(drooping?.77:1.08),size*(drooping?1.54:.91),tone,accent,(j%3-1)*.28);
          const inner=twig.clone().lerp(anchor,.39);
          inner.y+=(drooping?-.36:.27)*size;
          spray(inner,az+1.44,tilt*.66+.43,size*.96,size*(drooping?1.07:.84),tone*.92,tree.leaf,sideSign*.31);
          if(j%2===1&&!drooping){
            inner.addScaledVector(side,-size*.56*sideSign);inner.y-=size*.13;
            spray(inner,az-.69,tilt*.68+.74,size*.88,size*.72,tone*.88);
          }
        }else if(detail===1&&j%2===0){
          spray(leaf,az,tilt,size*1.63,size*(drooping?1.81:1.34),tone,accent);
        }else if(detail===2&&j===2&&i%2===0){
          const far=fork.clone().lerp(end,.62);far.y-=drop*.65;
          const cover=size*(conical?2.22:2.56);
          spray(far,az,.25,cover,cover*(drooping?1.27:.86),tone,accent);
          spray(far,az+Math.PI/2,-.20,cover*.96,cover*(drooping?1.27:.85),tone);
        }
      }
    }
    const cap=trunkAt(tree.habit==='umbrella'?.84:.94);
    for(let i=0;i<4;i++){
      const a=turn+i*2.4,s=tree.spray*(detail===2?1.70:1.13);
      spray(cap.clone().add(vec(.083*Math.cos(a),-.037*i,.083*Math.sin(a))),
        a,.40+i*.22,s,s*.89,1.02-i*.045);
    }
  }

  // A low fork and uneven, twisting leaders, using the existing bark and
  // deciduous foliage tiles. The display photos do not imply year-round bloom.
  function forkedTree(){
    const near=detail===0,far=detail===2,wood=randomSequence(3627);
    const knot=vec(-.023,.245,.022),r=tree.stem;
    tube([vec(0,-.025,0),vec(.014,.126,-.014),vec(-.023,.26,.022)],
      [r*1.52,r*1.12,r*1.18],near?10:far?4:6,true);
    for(let i=0;i<3;i++){
      const a=.76+i*2.11,axis=vec(Math.cos(a),0,Math.sin(a)),side=vec(-axis.z,0,axis.x);
      const at=(x,y,z)=>vec(0,y,0).addScaledVector(axis,x).addScaledVector(side,z);
      const bend=at(.043+i*.032,.38,.046-i*.013),fork=at(.081+i*.04,.50+i*.028,-.026),tip=at(.16,.70+i*.036,.025);
      if(far){
        tube([knot,tip],[r*.77,r*.25],3);
        for(let j=0;j<3;j++)spray((j?tip:fork).clone().add(at(.083,.06,0)),a+j*2.2,.28,.59,.43,.94);
        continue;
      }
      tube([knot,bend,fork,tip],[r*.75,r*.63,r*.51,r*.30],near?7:5);
      for(let j=0;j<4;j++){
        const s=j%2?1:-1,low=j<2;
        const start=low?fork:tip;
        const elbow=start.clone().add(at(.075,.055,.094*s));
        const end=start.clone().add(at(.14*wood()+.078,.107+.052*wood(),s*(.09+wood()*.14)));
        tube([start,elbow,end],[r*.37,r*.22,r*.055],near?5:3);
        const spread=near?.225:.29;
        for(let n=0;n<(near?6:3);n++){
          const angle=a+n*2.4,center=end.clone().add(at(.085*Math.cos(angle),.058*rand(),.093*Math.sin(angle)));
          spray(center,angle,(rand()-.5)*2,spread,spread*.84,.81+rand()*.27);
        }
      }
    }
  }

  function shrubCanopy(){
    const shoots=detail===0?9:detail===1?7:5;
    for(let i=0;i<shoots;i++){
      const a=turn+i*2.39996,edge=.10+rand()*.23;
      const axis=vec(Math.cos(a),0,Math.sin(a));
      const base=axis.clone().multiplyScalar(edge*.19);
      const branch=axis.clone().multiplyScalar(edge*.68).add(vec(0,.29+rand()*.22,0));
      const tip=axis.clone().multiplyScalar(edge).add(vec(0,.51+rand()*.28,0));
      const width=.33+rand()*.14,tone=.80+rand()*.30;
      if(detail<2)tube([base,branch,tip],[.021,.013,.002],4);
      spray(tip,a,.43+rand()*.74,width,width*.78,tone,tree.leaf,.32);
      spray(tip.clone().lerp(branch,.34),a+1.5,-.28,width*1.11,width*.90,tone*.94);
      if(detail===0)spray(branch,a-.67,.47,width*1.13,width*.74,tone*.88);
    }
    spray(vec(.04,.83,.03),turn,1.12,.49,.33,1.02,tree.leaf);
  }

  if(detail===3){
    // Distant grouped stands use the same atlas as street trees, including
    // a sloped top spray visible from the aircraft.
    tube([vec(0,-.025,0),vec(0,.64,0)],[.026,.012],3);
    for(let i=0;i<3;i++)spray(vec(0,.63,0),turn+i*2.095,.16,tree.width*1.73,.74,.96);
    spray(vec(0,.77,0),turn,1.46,tree.width*1.79,tree.width*1.56,1.05);
  }else if(shrub)shrubCanopy();
  else if(bamboo)bambooGrove();
  else if(tree.habit==='forked')forkedTree();
  else branchingTree();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('treeFlex',new T.Float32BufferAttribute(foliage,1));
  geometry.setIndex(indices);geometry.computeBoundingSphere();
  return geometry;
}

function movingLeaves(material,weather,lighting,forest=null) {
  material.customProgramCacheKey=()=>forest?'tree-forest':lighting?'tree-leaf':'tree-leaf-depth';
  material.onBeforeCompile=shader=>{
    shader.uniforms.treeWind=weather.wind;
    shader.uniforms.treeTime=weather.time;
    if(forest)shader.uniforms.forestRange=forest;
    shader.vertexShader=`
      attribute float treeFlex;
      uniform float treeWind,treeTime;
      ${forest?'uniform float forestRange;':''}
      ${lighting?'varying float leafFlex,barkHeight;':''}
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float treePhase=dot(instanceMatrix[3].xz,vec2(.057,.041));
      float gust=.78+.26*sin(treePhase*.72-treeTime*.41);
      float windWave=gust*(sin(treePhase-treeTime*1.63)+.33*sin(treePhase-treeTime*3.4+position.y*11.));
      float spring=max(treeFlex,0.)*(1.-smoothstep(55.,165.,distance(cameraPosition,instanceMatrix[3].xyz)));
      vec2 worldBreeze=vec2(.88,.47);
      vec2 breeze=vec2(dot(normalize(instanceMatrix[0].xz),worldBreeze),dot(normalize(instanceMatrix[2].xz),worldBreeze));
      transformed.xz+=.031*treeWind*windWave*spring*breeze;
      transformed.y+=.006*treeWind*spring*sin(treeTime*4.1+treePhase+position.x*22.);
      // Taper each tree before its tile retires. Keep the crown rooted
      // and reduce high-frequency wind movement at a distance.
      vec3 eyeDelta=abs(cameraPosition-instanceMatrix[3].xyz);
      float distanceXZ=length(eyeDelta.xz);
      ${forest?`float canopy=1.-smoothstep(.70*forestRange,forestRange,length(vec2(distanceXZ,eyeDelta.y*.55)));`:
          `float canopy=(1.-smoothstep(1470.,2070.,cameraPosition.y))*
           (1.-smoothstep(1610.,2110.,distanceXZ));`}
      transformed*=canopy;
      ${lighting?'leafFlex=treeFlex; barkHeight=(-treeFlex-1.)*length(instanceMatrix[1].xyz);':''}
    `);
    if(lighting){
      shader.uniforms.mzSeason=seasonUniform;
      shader.uniforms.treeDark=weather.dark;
      shader.uniforms.treeSun=atmosphere.sun;
      shader.uniforms.leafWeather=atmosphere.day;
      const inner=(cellPixels-2*border)/cellPixels;
      shader.fragmentShader='varying float leafFlex,barkHeight; uniform float mzSeason,treeDark,leafWeather;uniform vec3 treeSun;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',`
        vec2 treeUv=vMapUv;
        if(leafFlex<0.){
          float v=abs(2.*fract(barkHeight*.43)-1.);
          treeUv.y=(floor(treeUv.y*${atlasRows}.)+${border/cellPixels}+${inner}*v)/${atlasRows}.;
        }
        vec4 treeColor=texture2D(map,treeUv);
        #ifdef MZ_AVENUE
        // Metric height keeps the whitewash line level across different tree scales.
        if(leafFlex<0.){
          float edge=1.-smoothstep(1.07,1.085,barkHeight+.018*treeColor.g);
          treeColor.rgb=mix(treeColor.rgb,vec3(.74,.78,.75)+.22*treeColor.g,edge);
        }
        #endif
        // A shaded inner crown and warm new growth at the tips.
        if(leafFlex>0.)treeColor.rgb*=mix(vec3(.68,.735,.72),vec3(1.15,1.073,.902),smoothstep(.05,.84,leafFlex));
        // Atlas cells 0, 6, 11 and 18 are broadleaf evergreens, pine, cedar
        // and bamboo. Preserve flower sprays, trunk paint and leaf alpha.
        if(leafFlex>0.){
          float tile=floor(treeUv.x*6.)+floor((1.-treeUv.y)*4.)*6.;
          bool evergreen=tile==0.||tile==6.||tile==11.||tile==18.;
          float tone=clamp(treeColor.g*.76+treeColor.r*.24,0.,1.);
          float changing=evergreen?.13:1.;
          if(mzSeason<.5)treeColor.rgb*=vec3(1.12,1.057,.925);
          if(mzSeason>1.5&&mzSeason<2.5){
            vec3 tint=tile==2.?vec3(1.92,1.24,.24):tile==15.||tile==7.||tile==20.?vec3(1.8,.425,.235):vec3(1.46,.91,.44);
            treeColor.rgb=mix(treeColor.rgb,tone*tint,changing*(.66+.19*leafFlex));
          }
          if(mzSeason>2.5)treeColor.rgb=mix(treeColor.rgb,tone*vec3(.864,.716,.584),.83*changing);
        }
        diffuseColor*=treeColor;
        `).replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec3 leafUp=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));
        vec3 bdx=dFdx(-vViewPosition), bdy=dFdy(-vViewPosition);
        vec3 rx=cross(bdy,normal), ry=cross(normal,bdx);
        float bd=dot(bdx,rx);
        vec2 barkSlope=vec2(dFdx(treeColor.g),dFdy(treeColor.g));
        if(leafFlex<0.&&abs(bd)>1e-8){
          normal=normalize(normal*abs(bd)-sign(bd)*.046*(rx*barkSlope.x+ry*barkSlope.y));
        }else if(leafFlex>0.){
          normal=normalize(mix(normal,leafUp,.23));
        }
        `).replace('#include <opaque_fragment>',`
        vec3 sunView=normalize(mat3(viewMatrix)*treeSun);
        float transmission=smoothstep(.41,.98,dot(-normalize(vViewPosition),sunView));
        float leafGlow=(.055+.068*(1.-max(0.,dot(normal,leafUp)))+.29*transmission*leafWeather)*(1.-.86*treeDark);
        outgoingLight+=diffuseColor.rgb*leafGlow*smoothstep(0.,.18,leafFlex);
        #include <opaque_fragment>`);
    }
  };
}

// Keep the original, independently owned GPU attributes. Only the CPU arrays of
// two completed, immutable middle/far tree batches may share exact backing.
// Match the existing static canopy backing contract; never share an attribute.
function staticTreeLodArray(T,attr,count,size){
  // StaticDrawUsage (35044) / FloatType (1015) are not on the game facade.
  if(!attr||typeof T.InstancedBufferAttribute!=='function'||
     attr.constructor!==T.InstancedBufferAttribute||attr.isInstancedBufferAttribute!==true||
     attr.isBufferAttribute!==true||attr.meshPerAttribute!==1||attr.itemSize!==size||
     attr.count!==count||attr.normalized!==false||attr.name!==''||
     attr.usage!==35044||attr.gpuType!==1015||attr.version!==0||attr.updateRanges?.length!==0||
     attr.onUploadCallback!==T.InstancedBufferAttribute.prototype.onUploadCallback)return null;
  const array=attr.array;
  if(!(array instanceof Float32Array)||array.constructor!==Float32Array||
     !(array.buffer instanceof ArrayBuffer)||array.buffer.constructor!==ArrayBuffer||
     array.buffer.resizable||array.byteOffset||array.byteLength!==array.buffer.byteLength||
     array.length!==count*size)return null;
  return array;
}
function sameTreeLodBits(a,b){
  // Exact Float32 bits, including signed zero, without data copies or GPU readback.
  const next=new Uint32Array(a.buffer),prior=new Uint32Array(b.buffer);
  for(let i=0;i<next.length;i++)if(next[i]!==prior[i])return false;
  return true;
}
function shareTreeLodBacking(T,mesh,peer,peerGeometry,detail){
  if(!peer||!mesh.isInstancedMesh||!peer.isInstancedMesh||mesh===peer||
     mesh.geometry===peer.geometry||peer.geometry!==peerGeometry||mesh.material!==peer.material||
     mesh.name!==peer.name||mesh.userData.plantForm!==peer.userData.plantForm||
     mesh.userData.treeDetail!==detail||peer.userData.treeDetail!==3-detail||
     mesh.count!==peer.count||mesh.count<=0||mesh.castShadow!==false||peer.castShadow!==false||
     mesh.receiveShadow!==peer.receiveShadow||mesh.matrixAutoUpdate!==false||peer.matrixAutoUpdate!==false)return;
  const count=mesh.count,ma=mesh.instanceMatrix,mb=peer.instanceMatrix,ca=mesh.instanceColor,cb=peer.instanceColor;
  if(ma===mb||ma===ca||ma===cb||mb===ca||mb===cb||ca===cb)return;
  const am=staticTreeLodArray(T,ma,count,16),bm=staticTreeLodArray(T,mb,count,16);
  const ac=staticTreeLodArray(T,ca,count,3),bc=staticTreeLodArray(T,cb,count,3);
  if(!am||!bm||!ac||!bc||am.buffer===bm.buffer||am.buffer===ac.buffer||am.buffer===bc.buffer||
     bm.buffer===ac.buffer||bm.buffer===bc.buffer||ac.buffer===bc.buffer)return;
  if(!sameTreeLodBits(am,bm)||!sameTreeLodBits(ac,bc))return;
  ma.array=bm;ca.array=bc;
}

export function createTreeCover(T,scene,ground,weather,contactTexture,
  {reuseImmutableLodBacking=false}={}) {
  const group=new T.Group();group.name='合肥乔木';group.userData.treeVisibility=true;scene.add(group);
  const cells=new Map(),geometry=new Map(),pose=new T.Object3D(),color=new T.Color();
  const picture=textureImage();picture.src=new URL('./assets/tree-canopy.webp',import.meta.url);
  const canvas=document.createElement('canvas');
  canvas.width=atlasColumns*cellPixels;canvas.height=atlasRows*cellPixels;
  const atlas=new T.CanvasTexture(canvas);
  atlas.name='合肥乔木 · 枝叶与树皮贴图';atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
  const ready=picture.decode().then(()=>{
    canvas.getContext('2d').drawImage(picture,0,0,canvas.width,canvas.height);
    atlas.needsUpdate=true;
  });
  const mat=new T.MeshStandardMaterial({map:atlas,vertexColors:true,roughness:.91,side:T.DoubleSide,alphaTest:.37});
  const depth=new T.MeshDepthMaterial({map:atlas,side:T.DoubleSide,alphaTest:.37,depthPacking:3201});
  const forest=mat.clone(),forestRange={value:328};
  // Four-sample framebuffers resolve cutout silhouettes with partial coverage.
  mat.alphaToCoverage=forest.alphaToCoverage=true;
  const avenue=mat.clone();
  avenue.defines={...mat.defines,MZ_AVENUE:1};
  movingLeaves(avenue,weather,true);
  movingLeaves(forest,weather,true,forestRange);
  movingLeaves(mat,weather,true);
  movingLeaves(depth,weather,false);
  const rootShade=new T.MeshBasicMaterial({map:contactTexture,color:0x41372a,transparent:true,
    depthWrite:false,opacity:.68,polygonOffset:true,polygonOffsetFactor:-2});
  const litter=new T.MeshStandardMaterial({map:atlas,color:0xbcb397,alphaTest:.43,roughness:1,
    polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false});

  function scatterLitter(parent,trees){
    const vertices=[],uv=[],indices=[];
    for(const {x,y,z,h,yaw,width,site} of trees){
      if(site!=='soil')continue;
      const lift=y-ground(x,z)+.099;
      const rand=randomSequence(Math.floor(yaw*424867));
      for(let n=0;n<3+Math.floor(rand()*5)+(h>8?2:0);n++){
        const a=rand()*tau,b=rand()*tau,r=Math.min(1.66,h*.20*width)*(.37+.63*rand());
        const tx=x+r*Math.cos(a),tz=z+r*Math.sin(a),w=.29+rand()*.53,d=.21+rand()*.49;
        const first=vertices.length/3;
        for(const [u,v] of [[0,0],[0,1],[1,0],[1,1]]){
          const dx=(u-.5)*w,dz=(v-.5)*d;
          const X=tx+Math.cos(b)*dx+Math.sin(b)*dz,Z=tz-Math.sin(b)*dx+Math.cos(b)*dz;
          vertices.push(X,ground(X,Z)+lift,Z);uv.push(...atlasUV(litterTile,u,v));
        }
        indices.push(first,first+1,first+2,first+2,first+1,first+3);
      }
    }
    if(!indices.length)return;
    const patches=new T.BufferGeometry();
    patches.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    patches.setAttribute('uv',new T.Float32BufferAttribute(uv,2));patches.setIndex(indices);patches.computeVertexNormals();
    const leaves=new T.Mesh(patches,litter);leaves.name='树根旁的落叶';leaves.receiveShadow=true;
    leaves.renderOrder=1;parent.add(leaves);
  }

  function shadeRoots(parent,trees){
    const vertices=[],uv=[],index=[];
    for(const {x,y,z,h,width,site} of trees){
      const lift=y-ground(x,z)+.096;
      const r=Math.min(site==='soil'?2.93:.81,h*.19*width);
      const p=vertices.length/3;
      vertices.push(x,ground(x,z)+lift,z);uv.push(.5,.5);
      for(let i=0;i<8;i++){
        const a=i*tau/8,dx=Math.cos(a),dz=Math.sin(a);
        const px=x+dx*r,pz=z+dz*r;
        vertices.push(px,ground(px,pz)+lift,pz);uv.push(.5+.5*dx,.5+.5*dz);
        index.push(p,p+1+(i+1)%8,p+1+i);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(index);
    const shadows=new T.Mesh(geometry,rootShade);shadows.renderOrder=2;
    parent.add(shadows);
  }

  // Some surveyed trees arrive before the roads. Apply the same clearance
  // to those rows, later additions, streamed woodland and lake reflections.
  let onRoad=()=>false;
  function reserveRoads(yards,streets){
    onRoad=(x,z)=>streets.onPavement(x,z,.28)||yards.occupied(x,z,0,1,.56,.56);
    for(const cell of cells.values()){
      const count=cell.trees.length;
      cell.trees=cell.trees.filter(t=>t.site==='shrub'||!onRoad(t.x,t.z));
      if(reuseImmutableLodBacking===true&&cell.trees.length!==count)cell.backingRevision++;
    }
  }
  function add(x,y,z,h,kind,seed=0,width=1,site='soil',depth=width) {
    if(site!=='shrub'&&onRoad(x,z))return;
    const a=Math.floor(x/pitch),b=Math.floor(z/pitch),key=a+','+b;
    if(!cells.has(key)){
      const cell={x:a*pitch,z:b*pitch,trees:[],levels:[],shown:false};
      if(reuseImmutableLodBacking===true){
        cell.backingRevision=0;cell.lod1Revision=-1;cell.lod2Revision=-1;cell.rowsExposed=false;
      }
      cells.set(key,cell);
    }
    const rand=randomSequence(Math.imul(Math.floor(x*13),12721)^Math.imul(Math.floor(z*11),73253)^Math.floor(seed*931));
    const spread=.83+.31*rand();
    cells.get(key).trees.push({x,y:y-.068,z,h,kind,site,width:width*spread,depth:depth*spread,yaw:rand()*tau,
      variation:Math.floor(rand()*2),tone:.84+.22*rand()});
    if(reuseImmutableLodBacking===true)cells.get(key).backingRevision++;
  }

  function shrub(x,y,z,width,height,depth,kind,seed){
    add(x,y,z,height,kind,seed,width/height,'shrub',depth/height);
  }

  function nearPlant(x,z,radius) {
    for(let a=Math.floor((x-radius)/pitch);a<=Math.floor((x+radius)/pitch);a++){
      for(let b=Math.floor((z-radius)/pitch);b<=Math.floor((z+radius)/pitch);b++){
        const cell=cells.get(a+','+b);
        if(cell?.trees.some(tree=>tree.site!=='shrub'&&(tree.x-x)**2+(tree.z-z)**2<radius*radius))return true;
      }
    }
    return false;
  }

  function makeBatches(parent,trees,detail,material,shadow,reuse=null) {
    const sets=new Map();
    for(const tree of trees){
      const variant=detail===0?tree.variation:0;
      const shrub=tree.site==='shrub';
      const key=tree.kind+'-'+variant+'-'+detail+(shrub?'-shrub':'');
      if(!sets.has(key))sets.set(key,{kind:tree.kind,variant,shrub,positions:[]});
      sets.get(key).positions.push(tree);
    }
    const peers=reuse?.batch.children;
    let peerIndex=0;
    for(const [key,{kind,variant,shrub,positions}] of sets){
      if(!geometry.has(key))geometry.set(key,treeShape(T,species[kind],variant,detail,shrub));
      const mesh=new T.InstancedMesh(geometry.get(key),material,positions.length);
      mesh.name=species[kind].name+(shrub?' · 灌丛':'');
      mesh.userData.treeDetail=detail;
      mesh.userData.plantForm=shrub?'shrub':'tree';
      for(const [i,tree] of positions.entries()){
        pose.position.set(tree.x,tree.y,tree.z);
        pose.rotation.set(0,tree.yaw,0);pose.scale.set(tree.h*tree.width,tree.h,tree.h*(tree.depth??tree.width));
        pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
        color.setRGB(tree.tone,tree.tone*(.97+.024*tree.variation),tree.tone*.985);
        mesh.setColorAt(i,color);
      }
      mesh.computeBoundingSphere();mesh.boundingSphere.radius+=.46;mesh.matrixAutoUpdate=false;
      mesh.castShadow=shadow;mesh.receiveShadow=material===mat||material===forest;
      if(shadow)mesh.customDepthMaterial=depth;
      if(peers?.length===sets.size&&reuse.cell.backingRevision===reuse.revision&&!reuse.cell.rowsExposed){
        const priorGeometry=geometry.get(kind+'-0-'+(3-detail)+(shrub?'-shrub':''));
        shareTreeLodBacking(T,mesh,peers[peerIndex],priorGeometry,detail);
      }
      peerIndex++;
      parent.add(mesh);
    }
  }

  let visible=[],last='',recast=false;
  function update(x,z,overview,smooth,mountain) {
    const key=[Math.floor(x/5),Math.floor(z/5),overview,smooth,mountain].join(',');
    if(key===last)return false;
    last=key;recast=false;
    const range=overview?2150:mountain?(smooth?910:1290):(smooth?465:680);
    const incoming=[];
    // At walking height only a small fraction of the city's tree grid can be seen.
    const minX=Math.floor((x-range)/pitch),maxX=Math.floor((x+range)/pitch);
    const minZ=Math.floor((z-range)/pitch),maxZ=Math.floor((z+range)/pitch);
    for(let i=minX;i<=maxX;i++)for(let j=minZ;j<=maxZ;j++){
      const cell=cells.get(i+','+j);
      if(!cell)continue;
      const dx=Math.max(cell.x-x,0,x-cell.x-pitch),dz=Math.max(cell.z-z,0,z-cell.z-pitch);
      const distance=dx*dx+dz*dz;
      if(distance>range*range)continue;
      const near=smooth?38:65,medium=smooth?175:246;
      const detail=overview?2:distance<near*near?0:distance<medium*medium?1:2;
      if(cell.shown!==false&&cell.shown!==detail){
        cell.levels[cell.shown].visible=false;
        if(cell.shown===0)recast=true;
      }
      if(!cell.levels[detail]){
        const batch=new T.Group();batch.matrixAutoUpdate=false;
        group.add(batch);cell.levels[detail]=batch;
        // An existing level is eligible only if built from the same private row
        // revision. A partially constructed level never receives a revision.
        const revision=cell.backingRevision;
        const other=detail===1?2:1;
        const peerRevision=other===1?cell.lod1Revision:cell.lod2Revision;
        const reuse=reuseImmutableLodBacking===true&&(detail===1||detail===2)&&
          Number.isSafeInteger(revision)&&revision===peerRevision&&!cell.rowsExposed&&cell.levels[other]
          ?{cell,revision,batch:cell.levels[other]}:null;
        makeBatches(batch,cell.trees,detail,mat,detail===0,reuse);
        if(detail===0){shadeRoots(batch,cell.trees);scatterLitter(batch,cell.trees);}
        if(reuseImmutableLodBacking===true&&revision===cell.backingRevision&&!cell.rowsExposed){
          if(detail===1)cell.lod1Revision=revision;
          if(detail===2)cell.lod2Revision=revision;
        }
      }
      if(detail===0&&cell.shown!==0)recast=true;
      cell.levels[detail].visible=true;cell.shown=detail;incoming.push(cell);
    }
    const next=new Set(incoming);
    for(const cell of visible)if(!next.has(cell)){
      cell.levels[cell.shown].visible=false;
      if(cell.shown===0)recast=true;
      cell.shown=false;
    }
    visible=incoming;
    return recast;
  }

  function reflection(trees,ground) {
    const root=new T.Group(),material=new T.MeshBasicMaterial({map:atlas,vertexColors:true,side:T.DoubleSide,alphaTest:.37});
    // Match both the position and kind of the trees above the water.
    const rows=trees.filter(t=>!onRoad(t.x,t.z)).map(({x,z,h,kind})=>{
      const cell=cells.get(Math.floor(x/pitch)+','+Math.floor(z/pitch));
      return cell?.trees.find(t=>t.x===x&&t.z===z)??{x,y:ground(x,z)-.44,z,h,kind:kind??'camphor',width:1,yaw:0,variation:0,tone:.84};
    });
    makeBatches(root,rows,2,material,false);
    return {root,material};
  }

  function dispose(){
    group.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      else if(o.isMesh)o.geometry.dispose();
    });
    for(const g of geometry.values())g.dispose();
    mat.dispose();avenue.dispose();forest.dispose();depth.dispose();atlas.dispose();rootShade.dispose();litter.dispose();group.removeFromParent();
  }
  function streetPlant(kind,shrub){
    const key=kind+'-0-2'+(shrub?'-shrub':'');
    if(!geometry.has(key))geometry.set(key,treeShape(T,species[kind],0,2,shrub));
    return [geometry.get(key),shrub?mat:avenue];
  }
  function stand(parent,plants,detail){
    makeBatches(parent,plants,detail,forest,false);
    if(detail===1)shadeRoots(parent,plants);
  }
  function nearbyCrowns(x,z,r,collect){
    for(let i=Math.floor((x-r)/pitch);i<=Math.floor((x+r)/pitch);i++)
      for(let j=Math.floor((z-r)/pitch);j<=Math.floor((z+r)/pitch);j++){
        const cell=cells.get(i+','+j);
        for(const p of cell?.trees??[])if(p.h>1.9&&Math.abs(p.x-x)<r&&Math.abs(p.z-z)<r){
          // An outside callback can keep the row, so never assume its revision
          // still describes that exposed cell when constructing the other LOD.
          if(reuseImmutableLodBacking===true)cell.rowsExposed=true;
          collect(p);
        }
      }
  }
  return {add,shrub,reserveRoads,onRoad:(x,z)=>onRoad(x,z),nearPlant,update,ready,reflection,dispose,streetPlant,stand,forestRange,nearbyCrowns};
}
