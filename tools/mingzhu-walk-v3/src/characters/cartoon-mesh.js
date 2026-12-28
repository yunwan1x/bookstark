import {cartoonFeatures} from './cartoon-faces.js';

const TAU=Math.PI*2;
const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));
const mix=(a,b,t)=>a+(b-a)*t;
const sin=Math.sin,cos=Math.cos;
const bell=(x,width)=>Math.exp(-((x/width)**2));
const bones={torso:0,head:1,armL:2,forearmL:3,armR:4,forearmR:5,thighL:6,shinL:7,footL:8,thighR:9,shinR:10,footR:11,eyeL:12,eyeR:13};

// Legs, torso and head have different proportions, even for people of the same height.
const ageShapes={
  infant:[.365,.76,.84,1.15],toddler:[.51,.98,.91,1.19],child:[.89,1.36,.98,1.26],
  teen:[.91,1.12,.93,1.13],young:[1.006,1,1,1.025],adult:[1.002,.98,1.028,1.035],
  senior:[.961,1.012,.972,1.06],
};
const bodyShapes={
  slim:[.92,.87,.90,.89],average:[1,1,1,1],full:[1.12,1.34,1.36,1.25],
  broad:[1.15,1.04,1.10,1.05],athletic:[1.16,.92,1.11,1.02],curvy:[1.025,.83,1.16,1.26],
};

const skull=[
  [1.434,.014,.025,.022],[1.445,.038,.048,.020],[1.459,.058,.067,.015],[1.478,.079,.079,.006],
  [1.497,.094,.087,.001],[1.519,.106,.094,-.003],[1.542,.114,.101,-.005],[1.566,.117,.105,-.007],
  [1.590,.117,.105,-.009],[1.614,.115,.104,-.011],[1.639,.110,.101,-.012],[1.663,.104,.087,-.014],
  [1.688,.092,.075,-.016],[1.711,.075,.061,-.016],[1.733,.051,.042,-.018],[1.748,.021,.023,-.018],[1.756,.001,.002,-.018],
];

function proportions(look,faceLength){
  const [body,head,width,headWidth]=ageShapes[look.age];
  const [shoulder,waist,depth,hip]=bodyShapes[look.physique];
  return (x,y,z)=>{
    const skull=clamp((y-1.392)/.091),waistBand=bell(y-1.054,.154),hipBand=bell(y-.798,.194);
    const upper=width*mix(mix(shoulder,hip,hipBand),waist,waistBand);
    const chest=width*mix(1,depth,bell(y-.99,.35));
    const shoe=look.child?.053*(1-clamp((y-.034)/.112)):0;
    const height=(y<=1.434?y*body:1.434*body+(y-1.434)*head*faceLength)*look.heightFactor;
    const slump=look.age==='senior'?.024*clamp((y-1.06)/.38):0;
    return [x*(mix(upper,headWidth,skull)+shoe),height,z*(mix(chest,1+(headWidth-1)*.64,skull)+shoe)+slump];
  };
}

export function cartoonRig(look){
  const hip=look.child?.824:.878,knee=look.child?.439:.464,foot=.077;
  const shoulder=look.child?1.301:1.318,elbow=1.068,x=look.shoulder+.014;
  const thigh=look.child?.074:look.leg>.08?.095:.085;
  const face=headShape(look);
  const shapeRest=[
    [0,hip,0],[0,1.547,.021],[-x,shoulder,0],[-x-.017,elbow,0],[x,shoulder,0],[x+.017,elbow,0],
    [-thigh,hip,0],[-thigh,knee,0],[-thigh,foot,0],[thigh,hip,0],[thigh,knee,0],[thigh,foot,0],
    ...face.features.eyes.map(({x,y})=>[x,y,face.front(x,y)+.005]),
  ];
  const project=proportions(look,face.features.faceLength),rest=shapeRest.map(p=>project(...p));
  const arms=[2,4];
  const palms=arms.map(i=>{
    const hand=project(shapeRest[i+1][0],.803,.010);
    return hand.map((value,axis)=>value-rest[i+1][axis]);
  });
  const reach=arms.map((i,side)=>[Math.hypot(...rest[i].map((value,axis)=>value-rest[i+1][axis])),Math.hypot(...palms[side])]);
  return {shapeRest,rest,reach,palms,project,face,stride:rest[6][1]/.878};
}

function profile(samples,y){
  let i=1;
  while(i<samples.length-1&&y>samples[i][0])i++;
  const lo=samples[i-1],hi=samples[i],f=clamp((y-lo[0])/(hi[0]-lo[0]));
  return [mix(lo[1],hi[1],f),mix(lo[2],hi[2],f),mix(lo[3]??0,hi[3]??0,f)];
}

function headShape(look){
  const features=cartoonFeatures(look),{width,jaw,chin,cheeks,depth,temples,nose,mouth,eyes}=features;
  const eyeY=(eyes[0].y+eyes[1].y)/2,eyeline=(eyes[1].x-eyes[0].x)/2;
  const senior=look.age==='senior',cheekY=mix(eyeY,nose.y,.71)-(look.child?.017:.006);
  const bridgeY=mix(nose.y,eyeY,.67),tipY=nose.y+nose.lift;
  const widthAt=y=>profile(skull,y)[0]*width*(1+(jaw-1)*bell(y-1.484,.045)+
    (chin-1)*bell(y-1.457,.019)+(cheeks-1)*bell(y-cheekY,.033)+(temples-1)*bell(y-1.641,.036));
  const nostril=(x,y)=>bell(Math.abs(x-nose.x)-nose.wing*.65,nose.wing*.31)*bell(y-tipY+nose.height*.62,.0045);
  const front=(x,y)=>{
    const [,d,z]=profile(skull,y),u=clamp(x/widthAt(y),-1,1),curve=Math.sqrt(1-u*u);
    const tip=nose.projection*bell(x-nose.x,nose.width)*bell(y-tipY,nose.height);
    const bridge=nose.bridge*bell(x-nose.x*.32,nose.bridgeWidth)*bell(y-bridgeY,nose.bridgeLength);
    const wings=nose.projection*.38*bell(Math.abs(x-nose.x)-nose.wing*.81,nose.wing*.42)*bell(y-tipY+nose.height*.37,.008);
    const cheek=(cheeks-1+(look.child?.12:.059))*.12*bell(Math.abs(x)-eyeline-.018,.029)*bell(y-cheekY,.027);
    const socket=-(senior?.007:.0045)*bell(Math.abs(x)-eyeline,.030)*bell(y-eyeY,.014);
    const lips=(mouth.topLip+mouth.bottomLip)*.67*bell(x-mouth.x,mouth.width*.74)*bell(y-mouth.y-.003,.014);
    const groove=nose.philtrum*bell(x-mix(nose.x,mouth.x,.5),.006)*bell(y-mix(mouth.y,nose.y,.43),.008);
    const chinProfile=features.chinProjection*bell(y-1.466,.024)*bell(x,.053);
    return z+(d*depth+tip+bridge+wings+cheek+socket+lips+chinProfile-groove-.0060*nostril(x,y))*curve;
  };
  return {features,front,widthAt,nostril,cheekY};
}

// These resident selectors are read as floats by the shaders; integral codes
// fit exactly in an unnormalized byte. Keep the original type for any new
// shape that supplies fractions, signed zero, non-finite, or larger values.
function residentCodeAttribute(T, values, size, Original) {
  if (T.BufferAttribute) {
    for (const value of values) {
      if (!Number.isInteger(value) || value < 0 || value > 255 || Object.is(value,-0))
        return new Original(values,size);
    }
    return new T.BufferAttribute(new Uint8Array(values),size,false);
  }
  return new Original(values,size);
}

function geometryWriter(T,detail,project,indexOwner=null){
  const topology=indexOwner?[]:null;
  let topologyValid=true,indexCount=0;
  const positions=[],colors=[],indices=[],joints=[],weights=[],surface=[],clothMask=[],clothWeave=[],uv=[],eyeUV=[];
  const palette=new Map(),closedRings=[];
  function vertex(x,y,z,tone,shade,bone,type=0,cloth=0,s=.5,t=.5,withBone=bone,blend=0,eye=[0,0,0]){
    let c=palette.get(tone);
    if(!c){c=new T.Color(tone);palette.set(tone,c);}
    positions.push(...project(x,y,z));colors.push(c.r*shade,c.g*shade,c.b*shade);eyeUV.push(...eye);
    joints.push(bone,withBone,0,0);weights.push(1-blend,blend,0,0);
    surface.push(type);clothMask.push(cloth?1:0);clothWeave.push(cloth);
    const slot=cloth||0;
    uv.push((slot%4+.04+.92*clamp(s))/4,(1-Math.floor(slot/4)+.04+.92*clamp(t))/2);
  }
  function appendIndices(start,rows,sides){
    for(let j=0;j<rows-1;j++)for(let i=0;i<sides-1;i++){
      const a=start+j*sides+i,b=a+1,c=a+sides,d=c+1;
      indices.push(a,b,c,b,d,c);
    }
  }
  function grid(rows,sides,sample,closed=false){
    const authoredRows=rows;
    rows=Math.min(rows,Math.max(4,Math.ceil(rows*detail)));
    sides=Math.min(sides,Math.max(8,Math.ceil(sides*detail)));
    const start=positions.length/3;
    if(closed)closedRings.push([start,rows,sides]);
    for(let j=0;j<rows;j++)for(let i=0;i<sides;i++){
      const v=j/(rows-1);sample(v,i/(sides-1),Math.round(v*(authoredRows-1)));
    }
    if(topology){
      // Record at the original emission point, after the samples. In
      // particular, nested grids must not change the triangle order.
      topology.push(start,rows,sides);
      const count=6*(rows-1)*(sides-1),last=start+rows*sides-1;
      if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(rows)||rows<2||
          !Number.isSafeInteger(sides)||sides<2||!Number.isSafeInteger(last)||last>=65535||
          !Number.isSafeInteger(count)||!Number.isSafeInteger(indexCount+count))topologyValid=false;
      indexCount+=count;
    }else appendIndices(start,rows,sides);
  }
  function oval(x,y,z,rx,ry,rz,tone,bone,type=0,detail=13){
    grid(10,detail+1,(v,u)=>{
      const a=u*TAU,q=v*Math.PI,d=Math.max(.005,sin(q));
      vertex(x+rx*d*sin(a),y-ry*cos(q),z+rz*d*cos(a),tone,.95+.049*cos(a),bone,type);
    });
  }
  function strand(points,wide,deep,tone,bone,type,steps=16,sides=10,shadeRange=.17){
    const at=t=>points[0].map((value,i)=>{
      const s=1-t;return s*s*s*value+3*s*s*t*points[1][i]+3*s*t*t*points[2][i]+t*t*t*points[3][i];
    });
    grid(steps,sides+1,(u,v)=>{
      const p=at(u),next=at(Math.min(1,u+.003)),pass=at(Math.max(0,u-.003));
      const dx=next[0]-pass[0],dy=next[1]-pass[1],span=Math.hypot(dx,dy)||1;
      const swell=.024+.976*Math.pow(Math.max(0,sin(Math.PI*u)),.63);
      const a=v*TAU,offset=wide*swell*sin(a);
      vertex(p[0]-dy/span*offset,p[1]+dx/span*offset,p[2]+deep*swell*cos(a),tone,.91+shadeRange*cos(a),bone,type);
    });
  }
  function finish(){
    const g=new T.BufferGeometry();
    const signature=topologyValid&&topology?.length&&indexCount>0?new Uint32Array(topology):null;
    const prior=signature&&indexOwner.find(signature,indexCount,positions.length/3);
    if(prior)g.setIndex(prior);
    else{
      if(topology)for(let i=0;i<topology.length;i+=3)appendIndices(topology[i],topology[i+1],topology[i+2]);
      g.setIndex(indices);
    }
    for(const [name,array,size,discrete] of [['position',positions,3],['color',colors,3],['uv',uv,2],['residentSurface',surface,1,true],
      ['clothMask',clothMask,1,true],['clothWeave',clothWeave,1,true],['eyeUV',eyeUV,3],['skinWeight',weights,4]])
      g.setAttribute(name,discrete?residentCodeAttribute(T,array,size,T.Float32BufferAttribute):new T.Float32BufferAttribute(array,size));
    g.setAttribute('skinIndex',residentCodeAttribute(T,joints,4,T.Uint16BufferAttribute));
    g.computeVertexNormals();
    // The UV seam needs two vertices but both sides have the same surface normal.
    const normal=g.attributes.normal;
    for(const [start,rows,sides] of closedRings)for(let i=0;i<rows;i++){
      const a=start+i*sides,b=a+sides-1;
      const x=normal.getX(a)+normal.getX(b),y=normal.getY(a)+normal.getY(b),z=normal.getZ(a)+normal.getZ(b);
      const length=Math.hypot(x,y,z)||1;
      normal.setXYZ(a,x/length,y/length,z/length);
      normal.setXYZ(b,x/length,y/length,z/length);
    }
    g.computeBoundingSphere();
    if(signature)indexOwner.remember(g,signature);
    return g;
  }
  return {vertex,grid,oval,strand,finish};
}

function dress(g,look,model,tone){
  const {vertex,grid,oval,strand}=g,rest=model.shapeRest,hip=rest[6][1],shoulder=rest[2][1],elbow=rest[3][1];
  const shirt=look.shoulder,w=look.waist,adult=look.child?0:1,swim=look.cut==='swim';
  const volume=look.physique==='full'?1.13:look.physique==='slim'?.92:1;
  const body=[
    [hip-.024,.028,.026,-.013],[hip-.011,w*.94,.082,-.013],[hip+.014,w*1.11,.105,-.006],
    [hip+.039,w*1.10,.107,-.004],[hip+.095,w*.98,.104],[1.045,w,.100,.006],
    [1.112,w*1.04,.099,.008],[1.182,shirt*.93,.109,.011],[1.248,shirt,.113,.012],
    [shoulder-.02,shirt*1.09,.100,.005],[shoulder+.019,shirt,.078,-.002],
    [1.365,shirt*.69,.067,.001],[1.395,.072,.061,.005],[1.417,.045,.048,.005],
  ];
  const front=(x,y)=>{const [width,depth,z]=profile(body,y);return z+depth*Math.sqrt(Math.max(.022,1-(x/width)**2));};
  const first=hip+.048,last=1.415;
  function shirtRing(y,u,color){
    const [width,depth,z]=profile(body,y),a=u*TAU,s=sin(a),c=cos(a);
    const fold=(.0026*sin(a*6+y*36)+.0013*cos(a*13-y*43))*(y>first&&y<shoulder?1:.2);
    const top=y>hip+.009,edge=y<first||y>1.392;
    const tint=!top&&!look.skirt?look.pants:color??(edge?look.hem:look.top);
    const scoop=(look.colorBlock||look.cut==='tee')?.030*bell(y-1.417,.043)*(.54+.46*c):0;
    vertex(s*(width+fold),y-scoop,z+c*(depth+fold),tint,.951+.042*c,bones.torso,2,top?look.cloth:3,u,y%1);
  }
  if(look.colorBlock){
    grid(15,37,(v,u)=>shirtRing(mix(body[0][0],1.172,v),u,look.lining));
    grid(13,37,(v,u)=>shirtRing(mix(1.172,last+.002,v),u,look.top));
  }else grid(body.length,37,(_v,u,i)=>shirtRing(body[i][0],u));

  if(look.open||look.zip||look.collar){
    // A separate panel follows the actual chest curve and stays inside the collar and hem.
    grid(19,11,(v,u)=>{
      const y=mix(first+.006,last-.012,v),width=look.open?mix(.021,.052,clamp((v-.52)/.48)):
        look.collar?mix(.003,.051,clamp((v-.72)/.28)):.012+.017*clamp((v-.76)/.24);
      const x=width*(2*u-1),z=front(x,y)+.0075;
      vertex(x,y,z,look.collar&&v<.76?look.top:look.lining,.98,bones.torso,2,look.cloth,u,v);
    });
    if(look.zip)strand([[0,first+.025,front(0,first+.025)+.008],[0,1.04,.122],[0,1.24,.127],
      [0,1.365,front(0,1.365)+.008]],.0031,.0028,'#bdc0b4',bones.torso,0,23,8,.068);
  }
  if(look.buttons)for(let i=0;i<(look.cut==='polo'?3:5);i++){
    const y=look.cut==='polo'?1.27+i*.038:first+.075+i*.064;
    oval(.024,y,front(.024,y)+.008,.007,.0075,.0044,look.lining,bones.torso,0,9);
  }
  if(look.pocket){
    const pouch=look.hood;
    grid(10,9,(v,u)=>{
      const x=pouch?(u-.5)*mix(.183,.144,v):-.089+u*.068,y=pouch?first+.024+v*.102:1.201+v*.081;
      vertex(x,y,front(x,y)+.0035,v>.89?look.hem:look.top,.93,bones.torso,2,1,u,v);
    });
  }
  if(look.hood){
    oval(0,1.348,-.092,.101,.074,.061,look.hem,bones.torso,2,19);
    for(const d of [-1,1]) strand([[d*.062,1.369,.051],[d*.065,1.311,.112],[d*.048,1.252,.124],
      [d*.058,1.188,.123]],.0036,.003,look.lining,bones.torso,0,12,8);
  }
  if(look.bib){
    for(const d of [-1,1]){
      grid(12,6,(v,u)=>{
        const x=d*.079+(u-.5)*.028,y=mix(1.155,1.344,v);
        vertex(x,y,front(x,y)+.006,look.pants,.99,bones.torso,2,3,u,v);
      });
      oval(d*.076,1.172,front(d*.076,1.172)+.009,.008,.009,.0045,look.lining,bones.torso,0,9);
    }
    grid(11,16,(v,u)=>{
      const x=(u-.5)*mix(.185,.146,v),y=mix(first+.004,1.184,v);
      vertex(x,y,front(x,y)+.005,look.pants,.967,bones.torso,2,3,u,v);
    });
  }
  if(look.schoolbag){
    // Two shoulder straps and a small two-pocket satchel follow the torso.
    const b=bones.torso,navy='#203c67',blue='#3275ac',gold='#ffb536';
    for(const d of [-1,1]){
      grid(21,8,(v,u)=>{
        const angle=u*TAU,y=mix(.97,1.342,v),x=d*(.113-.025*v)+.016*sin(angle);
        vertex(x,y,front(x,y)+.007+.008*cos(angle),navy,.95+.05*cos(angle),b,2);
      },true);
      strand([[d*.114,1.029,.066],[d*.158,.87,.023],[d*.154,.935,-.099],
        [d*.109,1.019,-.15]],.014,.012,navy,b,2);
      strand([[d*.09,1.302,.094],[d*.084,1.427,.006],[d*.103,1.358,-.112],
        [d*.088,1.18,-.15]],.018,.017,navy,b,2);
      oval(d*.095,1.237,front(.095,1.237)+.016,.018,.012,.009,gold,b);
    }
    strand([[-.063,1.299,-.151],[-.055,1.382,-.154],[.055,1.382,-.154],
      [.063,1.299,-.151]],.012,.012,navy,b,2);
    oval(0,1.117,-.141,.157,.231,.098,navy,b,2,22);
    oval(0,1.123,-.158,.15,.211,.097,blue,b,2,22);
    oval(0,1.023,-.217,.126,.099,.048,gold,b,2,20);
    oval(0,1.012,-.218,.126,.096,.05,'#ed8f22',b,2,20);
    // Pig patch on the upper flap, facing the follow camera.
    for(const d of [-1,1])oval(d*.047,1.247,-.225,.024,.026,.012,'#f47570',b);
    oval(0,1.194,-.247,.074,.063,.016,'#ffb89e',b,0,19);
    oval(0,1.178,-.262,.034,.021,.008,'#ef796c',b);
    for(const d of [-1,1]){
      oval(d*.033,1.209,-.262,.007,.009,.004,'#372839',b);
      oval(d*.012,1.178,-.27,.004,.006,.003,'#973e48',b);
    }
    oval(-.056,1.221,front(-.056,1.221)+.007,.024,.027,.005,'#fff4d6',b);
    oval(-.056,1.221,front(-.056,1.221)+.012,.014,.016,.004,'#dc5143',b);
  }
  if(look.badge)oval(-.077,1.231,front(-.077,1.231)+.007,.028,.013,.004,look.lining,bones.torso,0,12);
  if(look.skirt){
    const hem=look.long?.335:.515,wide=look.waist*1.69;
    grid(17,43,(v,u)=>{
      const a=u*TAU,c=cos(a),s=sin(a),crease=.010*sin(a*12)*(1-v);
      const x=(mix(wide,look.waist*1.03,v)+crease)*s,y=mix(hem+.004*sin(a*12),hip+.116,v),
        z=(mix(wide*.82,.104,v)+crease)*c;
      vertex(x,y,z,v<.042?look.hem:look.top,.933+.052*c+.025*cos(a*12),bones.torso,2,look.cloth,u,v,
        s<0?bones.thighL:bones.thighR,.42*(1-v)*Math.abs(s));
    });
  }
  const neck=[[1.366,.045,.043,.005],[1.419,.047,.044,.007],[1.450,.049,.045,.006],[1.481,.042,.042,.002]];
  grid(neck.length,25,(_v,u,i)=>{
    const [y,width,depth,z]=neck[i],a=u*TAU;
    vertex(width*sin(a),y,z+depth*cos(a),tone,.906+.071*cos(a),bones.head,1,0,u,_v,bones.torso,1-clamp((y-1.394)/.087));
  },true);

  for(const [s,side] of [['L',-1],['R',1]]){
    const upper=bones['arm'+s],lower=bones['forearm'+s],thigh=bones['thigh'+s],shin=bones['shin'+s],foot=bones['foot'+s];
    const shoulderX=rest[upper][0],elbowX=rest[lower][0],legX=rest[thigh][0];
    const cuff=look.sleeve,shoulderPuff=look.cloth===4?.010:0;
    const sleeve=[[.829,.026,.019,.004],[.860,.028,.022,.003],[.882,.028,.027,.004],[.921,.034,.032],
      [.978,.036,.033],[1.020,.041,.037],[1.060,.045,.042],[1.099,.044,.043],[1.143,.046,.044],
      [1.195,.050,.046],[1.250,.057+shoulderPuff,.051],[1.293,.058+shoulderPuff,.056],[1.323,.049,.050],[1.351,.026,.032],[1.367,.006,.010]];
    function sleeveRing(y,u,flesh){
      const [width,depth,z]=profile(sleeve,y),a=u*TAU;
      const x=mix(elbowX,shoulderX,clamp((y-elbow)/(shoulder-elbow)))-side*.072*clamp((y-1.296)/.071);
      const wrinkle=sin(a*4+y*53)*.0023*bell(y-cuff-.021,.072);
      const edge=y<cuff+.023,piping=look.piping&&sin(a)*side>.88;
      const tint=flesh?tone:piping?look.lining:edge&&!look.colorBlock?look.hem:look.top;
      const bend=clamp((y-elbow+.058)/.116),join=clamp((y-1.281)/.087)*.72;
      const tuck=(flesh?.88:1)*mix(volume,1,clamp((y-1.205)/.11));
      vertex(x+(width+wrinkle)*sin(a)*tuck,y,z+(depth+wrinkle)*cos(a)*tuck,tint,.95+.044*cos(a),
        y>1.275?upper:lower,flesh?1:2,flesh?0:look.cloth,u,y%1,y>1.275?bones.torso:upper,y>1.275?join:bend);
    }
    grid(11,23,(v,u)=>sleeveRing(mix(.817,cuff+.002,v),u,true));
    grid(13,23,(v,u)=>sleeveRing(mix(cuff,1.367,v),u,false));
    oval(elbowX,.803,.009,.029,.040,.024,tone,lower,1,16);
    oval(elbowX-side*.021,.815,.024,.0135,.024,.014,tone,lower,1,12);

    let leg=[
      [.084,look.leg*.75,.049],[.108,look.leg*.82,.057],[.151,look.leg*.84,.058,-.005],
      [.216,look.leg*.86,.061,-.012],[.295,look.leg*.83,.061,-.013],[.368,look.leg*.81,.061,-.006],
      [rest[shin][1],look.leg*.83,.061,.006],[.511,look.leg*.88,.067,.009],
      [.576,look.leg*.94,.071,.008],[.633,look.leg*.99,.074],
      [hip-.107,Math.max(.077,look.leg),.089,-.006],[hip-.054,Math.max(.078,look.leg),.098,-.008],
      [hip+.013,.068+adult*.004,.089],[hip+.033,.042,.065],
    ];
    if(look.shorts)leg=leg.filter(row=>row[0]<.369||row[0]>.494).concat([
      [.382,.045,.040,-.001],[.398,.046,.039,-.002],[.402,.065,.049,-.002],[.434,.074,.057,.001],[.475,.070,.061,.005],
    ]).sort((a,b)=>a[0]-b[0]);
    grid(leg.length,27,(_v,u,i)=>{
      const [y,width,depth,z=0]=leg[i],a=u*TAU,crease=.0022*sin(6*a+51*y)+.002*sin(9*a-29*y);
      const covered=look.skirt?clamp((y-(look.long?.36:.54))/.19):0;
      const center=legX+side*(.007*clamp((.27-y)/.2)-.029*covered);
      const join=y>hip-.082,shade=.95+.04*cos(a)+.019*bell(sin(a),.23);
      const flesh=(look.shorts&&y<.400)||(swim&&y<=.633)||look.skirt;
      const scale=(flesh?mix(.64,.87,clamp(y/.47)):1)*mix(volume,1,clamp((y-.64)/.16))*mix(1,.36,covered);
      vertex(center+(width+crease)*sin(a)*scale,y,z+(depth+crease)*cos(a)*scale,flesh?tone:look.pants,shade,
        join?thigh:shin,flesh?1:2,flesh?0:3,u,_v,join?bones.torso:thigh,
        join?.80*clamp((y-hip+.08)/.145):clamp((y-rest[shin][1]+.060)/.12));
    });
    if(look.shorts){
      oval(legX+side*.044,.527,.049,.041,.057,.021,look.pants,thigh,2,17);
      oval(legX+side*.045,.563,.065,.039,.015,.013,look.pants,thigh,2,13);
    }
    const shoeX=legX+side*.006;
    const shoe=[[.011,.042,.095,.037],[.019,.055,.112,.048],[.033,.056,.112,.048],[.043,.055,.110,.049],
      [.054,.053,.105,.048],[.070,.052,.098,.040],[.084,.049,.082,.029],[.102,.043,.068,.019],
      [.115,.039,.046,.006],[.120,.010,.021,-.004]];
    grid(shoe.length,27,(_v,u,i)=>{
      const [y,width,depth,z]=shoe[i],a=u*TAU;
      vertex(shoeX+width*sin(a)*(swim?.84:1),y,z+depth*cos(a)*(swim?.83:1),swim?tone:y<.043?look.sole:look.shoe,.96+.05*cos(a),foot,swim?1:0);
    });
    if(!swim)for(let i=0;i<4;i++){
      const z=.075+i*.012,y=.107-i*.0064;
      oval(shoeX,y,z,.028-i*.0017,.0031,.0041,'#f6eee1',foot,0,12);
    }
  }
}

function faceMesh(T,g,look,head){
  const {vertex,grid,oval,strand}=g,b=bones.head,{skin:skinTone,hairColor:hair,child}=look;
  const {features,front,widthAt,nostril,cheekY}=head;
  const {eyes,brow,nose,mouth,ears,mark,markSide}=features,senior=look.age==='senior';
  const skin=new T.Color(skinTone),blush=new T.Color('#cb7668');
  const flush=Array.from({length:13},(_,i)=>skin.clone().lerp(blush,i*(child?.022:.016)));
  const earTone=skin.clone().lerp(new T.Color('#97605a'),.22);
  const lipTone=skin.clone().lerp(new T.Color('#a75255'),.36+mouth.lipArch*.24);
  const foldTone=skin.clone().lerp(blush,.12).multiplyScalar(.91);
  const lidTone=skin.clone().lerp(blush,.13).multiplyScalar(.94);
  const browTone=senior?new T.Color(hair).lerp(new T.Color('#50404b'),.36):hair;
  const cheekCenter=eyes[1].x+.019;
  grid(54,68,(v,u)=>{
    // Put more vertices at the front of the head for the nose, eyelids and lips.
    const a=u*TAU-.42*sin(u*TAU),c=cos(a),y=mix(skull[0][0],skull.at(-1)[0],v);
    const [,depth,z]=profile(skull,y),x=sin(a)*widthAt(y),light=Math.max(0,c);
    const cheek=bell(Math.abs(x)-cheekCenter,.029)*bell(y-cheekY,.027);
    const tip=.36*bell(x-nose.x,nose.width*1.20)*bell(y-nose.y-nose.lift,.014);
    const crease=senior?.055*bell(Math.abs(x)-mouth.width-.016+(y-mouth.y)*.37,.008)*bell(y-mouth.y-.017,.024):0;
    const shade=.953+.047*light-light*(.31*nostril(x,y)+crease);
    vertex(x,y,c>=0?front(x,y):z+c*depth*features.depth,flush[Math.round(12*clamp((cheek+tip)*light))],shade,b,1);
  },true);
  const glasses=[];
  const sclera=new T.Color('#f8f1e4'),tearDuct=new T.Color('#d6a99d');
  const eyeTint=[sclera,sclera.clone().lerp(tearDuct,.22),sclera.clone().lerp(tearDuct,.48)];
  for(const [index,{x:cx,y:cy,halfWidth,upper,lower,taper,tilt,iris,irisTone,crease,browY,upperPeak,lowerPeak,corner}] of eyes.entries()){
    const side=index===0?-1:1,eye=index===0?bones.eyeL:bones.eyeR;
    const lidY=(s,rise)=>{
      const height=rise>=0?upper:lower,peak=rise>=0?upperPeak:lowerPeak;
      const arc=Math.sign(rise)*Math.abs(rise)**corner;
      return cy+arc*height*mix(1,taper,Math.abs(s))*(1+side*s*peak)+tilt*s*halfWidth;
    };
    grid(10,41,(r,u)=>{
      const a=u*TAU,s=r*cos(a),rise=r*sin(a),x=cx+s*halfWidth;
      const y=lidY(s,rise),z=front(x,y)+.0012+clamp((upper+lower)*.15,.0038,.0071)*(1-r*r);
      const tint=eyeTint[Math.round(2*clamp((-side*s-.66)/.34))];
      // The third eye coordinate also carries the iris tone for the shared material.
      vertex(x,y,z,tint,.88+.105*(1-r),b,4,0,.5,.5,eye,1-.89*r,
        [(x-cx+side*.0014)/iris,(y-cy+.0010)/iris,r+2*irisTone]);
    });
    grid(5,27,(v,u)=>{
      const s=mix(-.99,.99,u),arc=Math.sqrt(1-s*s),x=cx+s*halfWidth;
      const y=lidY(s,arc)+v*(.0032+.0031*crease)*arc;
      vertex(x,y,front(x,y)+.0012*(1-v)+.0008*arc*sin(v*Math.PI),v<.44?lidTone:skin,1,b,1);
    });
    if(crease||senior)grid(4,19,(v,u)=>{
      const s=mix(-.85,.85,u),arc=sin(u*Math.PI),x=cx+s*halfWidth;
      const y=crease?lidY(s,Math.sqrt(1-s*s))+(.005+.005*crease+(v-.5)*.0030)*arc:
        lidY(s,-Math.sqrt(1-s*s))-(.007+(v-.5)*.003)*arc;
      vertex(x,y,front(x,y)+.0011,v>.22&&v<.8?foldTone:skin,1,b,1);
    });
    const points=brow.arch.map((dy,i)=>{
      const y=browY+dy,limit=widthAt(y)*.95;
      const x=clamp(cx+side*(brow.bias+brow.length*[-1,-.50,.38,1][i]),-limit,limit);
      return [x,y,front(x,y)+.0027];
    });
    strand(points,brow.weight,.0021,browTone,b,3,17,10,.073);

    const earX=side*(widthAt(ears.y)+.0015);
    oval(earX,ears.y,-.007,ears.width,ears.height,.018,skinTone,b,1,19);
    oval(earX+side*ears.width*.29,ears.y-.001,.006,ears.width*.36,ears.height*.60,.0065,earTone,b,1,13);
    if(look.glasses){
      const goggles=look.glasses==='goggles';
      const rim=goggles?'#294b63':look.glasses==='round'?'#585362':'#495965',curve=look.glasses==='square'?.69:1;
      const rx=Math.min(Math.abs(cx)-.007,halfWidth+.010),ry=Math.max(upper,lower)+(goggles?.004:.007);
      const frame=(x,y)=>front(cx+.62*(x-cx),y)+.019;
      grid(30,10,(v,u)=>{
        const a=v*TAU,t=u*TAU,s=sin(a),c=cos(a),wire=(goggles?.0040:.0022)*cos(t);
        const x=cx+(rx+wire)*Math.sign(s)*Math.abs(s)**curve;
        const y=cy+(ry+wire)*Math.sign(c)*Math.abs(c)**curve;
        vertex(x,y,frame(x,y)+.0023*sin(t),rim,.97,b);
      });
      const corner=cx+side*rx;
      strand([[corner,cy,frame(corner,cy)],[earX+side*.011,cy+.008,.091],
        [earX+side*.008,ears.y+.023,.039],[earX,ears.y+.019,.005]],.0027,.0028,rim,b,0,12,8);
      const inner=cx-side*rx;
      glasses.push([inner,cy,frame(inner,cy)]);
    }
  }
  if(glasses.length){
    const [left,right]=glasses,y=(left[1]+right[1])/2+.008;
    const z=Math.max(front(0,y)+.008,left[2],right[2]);
    strand([left,[left[0]*.52,y,z],[right[0]*.52,y,z],right],.0025,.0024,'#55525a',b,0,13,8);
  }

  function lips(u){
    const s=2*u-1,taper=Math.max(.0001,1-s*s)**mouth.taper;
    const x=mouth.x+mouth.width*s,line=mouth.y+mouth.corners*(1-taper)+mouth.tilt*s;
    const gap=mouth.opening*taper,cupid=1+mouth.lipArch*(bell(Math.abs(s)-.26,.18)-.63*bell(s,.14));
    return {x,taper,low:line-gap*.48,high:line+gap*.52,cupid};
  }
  const lipEdge=skin.clone().lerp(lipTone,.28),innerLip=lipTone.clone().multiplyScalar(.89);
  const mouthShade=skin.clone().lerp(new T.Color('#46212d'),.68);
  grid(6,35,(v,u)=>{
    const {x,taper,low}=lips(u),y=low-(1-v)*mouth.bottomLip*taper;
    vertex(x,y,front(x,y)+.0013+.0026*sin(v*Math.PI)*taper,v<.23?lipEdge:lipTone,.91+.087*sin(v*Math.PI),b,1);
  });
  grid(5,35,(v,u)=>{
    const {x,low,high}=lips(u),y=mix(low,high,v);
    vertex(x,y,front(x,y)+.0015,mouthShade,.81+.17*v,b,1);
  });
  grid(6,35,(v,u)=>{
    const {x,taper,high,cupid}=lips(u),y=high+v*mouth.topLip*taper*cupid;
    vertex(x,y,front(x,y)+.0013+.0019*sin(v*Math.PI)*taper,v>.77?lipEdge:innerLip,.95,b,1);
  });
  if(mouth.teeth)grid(5,30,(v,u)=>{
    const {x,low,high}=lips(mix(.105,.895,u)),y=mix(low,high,mix(.39+.48*((2*u-1)**6),.96,v));
    vertex(x,y,front(x,y)+.0024,'#fff0dc',.92+.073*v,b,1);
  });

  const marks=mark==='freckles'?[[-.027,.004],[-.049,.007],[-.059,.004],[-.062,-.002],[-.044,-.003],
    [.027,.002],[.038,.006],[.052,.007],[.064,.001],[.053,-.006]]:mark==='mole'?[[markSide*.069,-.024]]:[];
  const pigment=skin.clone().lerp(new T.Color('#5d3b35'),mark==='mole'?.61:.36);
  for(const [i,[dx,dy]] of marks.entries())grid(4,13,(r,u)=>{
    const a=TAU*u,spot=(mark==='mole'?.0021:.0014+(i%3)*.00035)*r;
    const x=dx+cos(a)*spot,y=nose.y+.009+dy+sin(a)*spot*.81;
    vertex(x,y,front(x,y)+.0018,r>.7?skin:pigment,1,b,1);
  });
}

function hairMesh(g,look,{widthAt,features}){
  const {vertex,grid}=g,b=bones.head,hair=look.hairColor;
  const fitX=widthAt(1.613)/profile(skull,1.613)[0],fitZ=features.depth;
  const strand=(points,...args)=>g.strand(points.map(([x,y,z])=>[x*fitX,y,z*fitZ]),...args);
  const oval=(x,y,z,rx,ry,rz,...args)=>g.oval(x*fitX,y,z*fitZ,rx*fitX,ry,rz*fitZ,...args);
  const shape=look.hair,short=['sweep','crop','quiff','pixie','sidepart','curl','sparse','fuzz'].includes(shape),bob=shape==='bob';
  const cap=shape==='swimCap',thin=shape==='sparse'||shape==='fuzz',shortHairline=cap?1.651:thin?1.717:shape==='pixie'?1.663:1.668;
  grid(24,57,(v,u)=>{
    const a=u*TAU,c=cos(a),side=sin(a),wave=sin(3*a+.67)+.37*sin(7*a-.8);
    const start=mix(shape==='fuzz'?1.647:short?1.517:bob?1.470:1.523,short||cap?shortHairline:1.667,clamp((c+.44)/1.30))+(cap?.001:.006)*wave;
    const y=mix(start,1.758,v),[,depth,z]=profile(skull,y);
    const end=bob?.029*(1-clamp((y-1.503)/.080))*(1-Math.max(0,c)):0;
    const swell=((.009+.004*sin(11*a+v*3.3))*sin(Math.PI*.82*v)+.008)*(thin?.42:1);
    vertex(side*(widthAt(y)+swell+end),y+(thin?.007:.017)*clamp(v*1.3),z+c*(depth*features.depth+swell+end),hair,
      cap?.96+.027*c:.91+.105*sin(5*a-v*3.6)+.035*wave,b,cap?0:3);
  },true);
  if(cap)return;
  if(shape==='crop'){
    for(let i=0;i<5;i++){
      const x=-.091+i*.034;
      strand([[.051+i*.007,1.755-i*.006,.010],[x+.077,1.773,.086],[x+.030,1.719,.125],
        [x,1.649+.026*i/4,.098]],.030,.018,hair,b,3,22,12,.17);
    }
  }else if(shape==='curl'){
    for(let i=0;i<9;i++){
      const a=i*TAU/9;
      oval(.089*sin(a),1.710+.034*(1-Math.abs(sin(a))),-.007+.069*cos(a),.045,.038,.040,hair,b,3,16);
    }
  }else if(thin){
    const baby=shape==='fuzz';
    for(let i=0;i<(baby?2:4);i++){
      const x=(i-(baby?.5:1.5))*.024;
      strand([[x-.061,1.701,.008],[x-.040,1.767,.055],[x+.009,1.775,.061],
        [x+.047,1.729,.057]],baby?.014:.016,.010,hair,b,3,15,10,.13);
    }
  }else if(short){
    const lift=shape==='quiff'?.024:shape==='pixie'?-.013:0,part=shape==='sidepart'?-1:1;
    for(let i=0;i<4;i++){
      const x=part*(-.069+i*.032);
      strand([[x,1.702,.075],[x-part*.030,1.774+lift+i*.004,.080],[x+part*.051,1.777+lift,.085],
        [x+part*.067,1.663+i*.008,.094]],.028,.019,hair,b,3,20,12,.18);
    }
  }else{
    for(const d of [-1,1]){
      strand([[d*.004,1.763,.024],[d*.087,1.764,.097],[d*.121,1.659,.061],
        [d*(bob?.104:.109),bob?1.489:1.537,bob?.040:.030]],bob?.037:.028,.017,hair,b,3,22,12,.19);
      if(bob)strand([[d*.073,1.728,-.028],[d*.141,1.690,.005],[d*.133,1.522,-.019],
        [d*.068,1.476,-.035]],.049,.030,hair,b,3,22,12,.17);
      if(shape==='wave')for(let i=0;i<2;i++)strand([[d*(.072+i*.011),1.723,-.040-i*.037],
        [d*.155,1.599,.030-i*.034],[d*(.099+i*.016),1.416,-.131],
        [d*(.132-i*.012),1.291+i*.024,-.052-i*.035]],.046,.035,hair,b,3,24,12,.17);
    }
    if(shape==='pony'){
      oval(0,1.637,-.111,.041,.039,.036,look.hem,b,3,17);
      strand([[0,1.645,-.116],[-.042,1.582,-.170],[-.026,1.451,-.162],[-.035,1.358,-.108]],
        .060,.042,hair,b,3,25,14,.23);
    }
    if(shape==='bun'){
      oval(.018,1.641,-.122,.063,.058,.058,hair,b,3,18);
      strand([[-.026,1.635,-.145],[.002,1.704,-.197],[.069,1.677,-.193],
        [.068,1.623,-.145]],.017,.014,hair,b,3,19,10,.22);
    }
    if(shape==='pigtails')for(const d of [-1,1]){
      oval(d*.118,1.606,-.038,.024,.029,.028,look.hem,b,0,13);
      strand([[d*.115,1.616,-.036],[d*.194,1.601,-.047],[d*.185,1.506,-.035],
        [d*.158,1.454,-.065]],.035,.030,hair,b,3,21,12,.19);
    }
    if(shape==='braids')for(const d of [-1,1]){
      for(let i=0;i<7;i++){
        const f=i/6,x=d*(.087+.033*f)+.008*sin(i*2.4);
        oval(x,1.550-i*.025,-.044+i*.009,.031-i*.002,.025,.024-i*.0015,hair,b,3,14);
      }
      oval(d*.119,1.394,.016,.019,.012,.017,'#dd918f',b,0,12);
    }
  }
}

function buildCartoonMesh(T,look,model,detail,indexOwner){
  const g=geometryWriter(T,detail,model.project,indexOwner);
  dress(g,look,model,look.skin);
  faceMesh(T,g,look,model.face);
  hairMesh(g,look,model.face);
  return g.finish();
}

// Direct geometry consumers keep their own writable vertex and index data.
export function makeCartoonMesh(T,look,model,detail=1){
  return buildCartoonMesh(T,look,model,detail,null);
}

function sameTopology(a,b){
  if(!a||a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
  return true;
}

// The character factory owns immutable cached geometry. The weak records
// only describe geometries it already owns; neither a discarded mesh nor a
// global cache is retained here. Each variant still owns its own attribute
// and WebGL buffer. A consumer that needs writable indices uses the direct
// builder (or clones its geometry), never the factory's static indices.
export function createResidentIndexOwner(T){
  const records=new WeakMap();
  return (look,model,detail,peers=[])=>{
    if(typeof T.BufferAttribute!=='function')return makeCartoonMesh(T,look,model,detail);
    const sharing={
      find(signature,count,positionCount){
        for(const peer of peers){
          const before=records.get(peer),index=peer?.index;
          if(!before||before.design!==look.design||before.detail!==detail||
              before.positionCount!==positionCount||before.index!==index||index?.array!==before.backing||
              !(index.array instanceof Uint16Array)||index.array.length!==count||index.itemSize!==1||
              index.count!==count||index.normalized!==false||index.version!==0||
              !Array.isArray(index.updateRanges)||index.updateRanges.length||!sameTopology(before.signature,signature))continue;
          const next=new T.BufferAttribute(index.array,1,false);
          if(next.count!==count||next.normalized!==index.normalized||next.gpuType!==index.gpuType||
              next.usage!==index.usage||next.name!==index.name||next.version!==index.version||
              next.onUploadCallback!==index.onUploadCallback)continue;
          return next;
        }
        return null;
      },
      remember(g,signature){
        const index=g.index;
        if(index?.array instanceof Uint16Array)records.set(g,{signature,index,backing:index.array,
          design:look.design,detail,positionCount:g.attributes.position.count});
      }
    };
    return buildCartoonMesh(T,look,model,detail,sharing);
  };
}
