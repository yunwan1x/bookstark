// Measurements in metres, +Z forward. One vertex-coloured mesh per rigid part.
// The same axles, door pivots and plate centres are used by the traffic simulation.
const steel=0xaab8ba,chrome=0xe0e7e6,black=0x131a20,rubber=0x242a2f,white=0xf3f5ed,
  glass=0x415663,amber=0xff9828,red=0xd63929,lamp=0xfff9df,sides=[-1,1];
let finish;
function surface(T){
  if(finish)return finish;
  finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.41,metalness:.09,side:2});
  finish.onBeforeCompile=s=>{
    s.vertexShader='attribute float pane;varying float paneHeight;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npaneHeight=pane;');
    s.fragmentShader='varying float paneHeight;\n'+s.fragmentShader
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nif(paneHeight>=0.)roughnessFactor=.16;')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(paneHeight>=0.){
          vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float skyline=ray.y+.38*paneHeight-.09;
          float block=floor((ray.x+ray.z*.81)*13.);
          float roof=.12+.18*fract(sin(block*15.73)*571.);
          float sky=smoothstep(roof-.035,roof+.035,skyline);
          float shine=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
          diffuseColor.rgb*=.33+.69*sky+.48*paneHeight+shine;
        }`);
  };
  return finish;
}
// Mark the actual panels, never the trim, lights, glass or running gear.
// Store rest coordinates so folding/sliding doors carry their paint with them.
function builder(T,offset=[0,0,0]){
  const pos=[],rgb=[],pane=[],coat=[],color=new T.Color();
  function quad(a,b,c,d,paint,heights){
    color.set(paint?.tone??paint);
    for(const i of [0,1,2,0,2,3]){
      const [x,y,z]=[a,b,c,d][i];
      coat.push(x+offset[0],y+offset[1],z+offset[2],paint?.weight??0);
      pos.push(x,y,z);rgb.push(color.r,color.g,color.b);pane.push(heights?.[i]??-1);
    }
  }
  function box(x,y,z,w,h,l,c){
    const a=x-w/2,b=x+w/2,d=y-h/2,e=y+h/2,f=z-l/2,g=z+l/2;
    for(const [u,v] of [[a,f],[b,g]]){
      quad([u,d,f],[u,d,g],[u,e,g],[u,e,f],c);
      quad([a,d,v],[b,d,v],[b,e,v],[a,e,v],c);
    }
    for(const j of [d,e])quad([a,j,f],[a,j,g],[b,j,g],[b,j,f],c);
  }
  // Rounded rectangular cross sections. Each station can taper or rake independently.
  function hull(rows,cap){
    let last;
    for(const [y,w,rear,nose,r,paint] of rows){
      const ring=[];
      for(const [x,z,start] of [[w-r,nose-r,0],[-w+r,nose-r,1],[-w+r,rear+r,2],[w-r,rear+r,3]])
        for(let j=0;j<=4;j++){
          const a=(start+j/4)*Math.PI/2;
          ring.push([x+r*Math.cos(a),y,z+r*Math.sin(a)]);
        }
      if(last)ring.forEach((p,i)=>{const n=(i+1)%ring.length;quad(last[i],last[n],ring[n],p,paint);});
      last=ring;
    }
    if(cap)for(let i=1;i<last.length-1;i++)quad(last[0],last[i],last[i+1],last[0],cap);
  }
  function front(z,c,coords){
    quad(...coords.map(([x,y])=>[x,y,typeof z==='function'?z(y):z]),c,c===glass?[0,0,1,1]:null);
  }
  function side(x,c,coords){
    quad(...coords.map(([z,y])=>[x,y,z]),c,c===glass?[0,0,1,1]:null);
  }
  function disk(axis,x,y,z,r,c,n=12){
    const at=i=>{const a=i*Math.PI*2/n,u=r*Math.cos(a),v=r*Math.sin(a);return axis==='y'?[x+u,y,z+v]:axis==='x'?[x,y+u,z+v]:[x+u,y+v,z];};
    for(let i=1;i<n-1;i+=2)quad(at(0),at(i),at(i+1),at((i+2)%n),c);
  }
  function mesh(name){
    const g=new T.BufferGeometry();
    for(const [key,arr,size] of [['position',pos,3],['color',rgb,3],['pane',pane,1]])g.setAttribute(key,new T.Float32BufferAttribute(arr,size));
    if(coat.some((n,i)=>i%4===3&&n>0))g.setAttribute('coat',new T.Float32BufferAttribute(coat,4));
    g.computeVertexNormals();
    const m=new T.Mesh(g,surface(T));m.name=name;m.castShadow=m.receiveShadow=true;return m;
  }
  return {box,quad,hull,front,side,disk,mesh};
}
const wheelStore=new Map();
function axle(T,width,r,depth){
  if(wheelStore.has(r))return wheelStore.get(r).clone();
  const b=builder(T);
  for(const s of sides){
    const point=(x,rad,i)=>[s*(width+x),r*rad*Math.sin(i*Math.PI/14),r*rad*Math.cos(i*Math.PI/14)];
    let prev;
    for(const [x,rad,c] of [[-depth,.91],[-depth+.035,1,black],[-.036,1,black],[-.009,.956,rubber],[0,.89,black],[.004,.72,rubber],[0,.644,black],[.009,.628,chrome],[.018,.565,steel],[.005,.49,0x73828c],[.009,.34,steel],[.034,.29,chrome],[.035,.02,steel]]){
      const ring=Array.from({length:28},(_,i)=>point(x,rad,i));
      if(prev)for(let i=0;i<28;i++){const j=(i+1)%28;b.quad(prev[i],prev[j],ring[j],ring[i],c);}
      prev=ring;
    }
    for(let i=0;i<8;i++){
      b.disk('x',...point(.021,.452,i*3.5),r*.077,black,8);
      b.disk('x',...point(.037,.23,i*3.5+1.75),r*.04,0x4a5256,6);
    }
    b.disk('x',s*(width+.039),0,0,r*.16,0x7c8585);
  }
  const m=b.mesh('钢圈与轮胎');wheelStore.set(r,m);return m.clone();
}
function arches(b,s,x,y,z,r,bottom,top,c){
  const theta=Math.asin((bottom-y)/r);
  for(let i=0;i<16;i++){
    const at=(j,radius)=>{const a=theta+(Math.PI-2*theta)*j/16;return [z+radius*Math.cos(a),y+radius*Math.sin(a)];};
    const a=at(i,r),d=at(i+1,r);
    b.side(s*x,c,[a,d,[d[0],top],[a[0],top]]);
    b.side(s*(x+.006),rubber,[a,d,at(i+1,r+.041),at(i,r+.041)]);
    b.quad([s*x,a[1],a[0]],[s*x,d[1],d[0]],[s*(x-.21),d[1],d[0]],[s*(x-.21),a[1],a[0]],black);
  }
  // A recessed liner occludes the opposite side of the chassis above the tyre.
  const inner=s*(x-.225);
  b.side(inner,black,[[z-r,bottom],[z+r,bottom],[z+r,top],[z-r,top]]);
  return r*Math.cos(theta);
}
function mirrors(b,s,w,z,y,bus){
  const x=s*(w+.22);
  b.front(z,black,[[s*w,y+.24],[x,y+.14],[x,y+.21],[s*w,y+.31]]);
  b.box(x,y+.10,z,.045,.19,.059,black);
  b.box(x,y-.019,z,.181,.32,.126,rubber);
  b.box(x,y-.024,z-.067,.148,.26,.012,glass);
  b.box(x,y-.24,z,.165,.105,.119,black);
  b.box(x,y-.137,z+.065,.138,.022,.012,bus?amber:steel);
}
function lights(b,s,z,y){
  const face=(d,c,coords)=>b.front(z+d,c,coords.map(([x,h])=>[s*x,y+h]));
  face(0,black,[[.61,-.054],[1.048,.008],[1.064,.238],[.478,.093]]);
  face(.004,steel,[[.619,-.026],[1.029,.026],[1.042,.212],[.527,.087]]);
  for(let i=0;i<3;i++){
    const x=s*(.67+i*.132),h=y+.036+i*.03;
    b.disk('z',x,h,z+.008,.058,0x52606a);
    b.disk('z',x,h,z+.012,.038,lamp);
  }
  b.disk('z',s*.929,y-.172,z,.069,black);
  b.disk('z',s*.929,y-.172,z+.006,.046,chrome);
}
function wipers(b,z,y){
  for(const x of [-.49,.46]){
    b.front(z,black,[[x-.34,y],[x+.34,y+.07],[x+.34,y+.098],[x-.34,y+.029]]);
    b.front(z+.003,black,[[x+.27,y-.066],[x+.33,y-.066],[x,y+.046],[x-.06,y+.046]]);
  }
}
function truckBody(b,c,form='box'){
  const enclosed=['box','chill','curtain','parcel'].includes(form);
  const {box,hull,front,side,disk}=b;
  box(0,.57,-.05,1.35,.31,6.16,black);
  // Cab-over with a sloped windscreen, raised air deflector and separate cargo body.
  hull([[.865,1.01,1.39,3.20,.133],[1.04,1.04,1.38,3.226,.15,c],[1.45,1.04,1.38,3.23,.16,c],
    [1.49,1.039,1.38,3.22,.156,c],[2.31,.987,1.38,3.018,.138,c],[2.39,.956,1.39,2.964,.128,c],
    [2.423,.89,1.41,2.881,.11,c]],c);
  if(enclosed&&form!=='chill')hull([[2.415,.893,1.438,2.823,.17],[2.55,.89,1.436,2.73,.19,c],
    [2.92,.834,1.437,2.107,.18,c],[2.99,.765,1.45,1.88,.135,c]],c);
  hull([[.393,.968,2.76,3.196,.13],[.44,1.018,2.76,3.245,.105,steel],[.69,1.034,2.76,3.248,.115,c],
    [.741,1.022,2.76,3.224,.127,c],[.775,1.015,2.76,3.212,.14,black],[.904,1.024,2.76,3.21,.12,c]],c);
  const rake=y=>3.236-(y-1.49)*.246;
  front(rake,black,[[-.938,1.47],[.938,1.47],[.859,2.345],[-.859,2.345]]);
  front(y=>rake(y)+.009,glass,[[-.897,1.529],[.897,1.529],[.816,2.29],[-.816,2.29]]);
  wipers(b,3.252,1.558);
  front(3.243,chrome,[[-.548,.763],[.548,.763],[.701,1.083],[-.701,1.083]]);
  front(3.247,black,[[-.514,.788],[.514,.788],[.646,1.055],[-.646,1.055]]);
  for(let j=-5;j<=5;j++)front(3.251,steel,[[j*.089-.014,.79],[j*.089+.014,.79],[j*.11+.014,1.055],[j*.11-.014,1.055]]);
  front(3.253,black,[[-.44,.503],[.44,.503],[.545,.637],[-.545,.637]]);
  disk('z',0,1.265,3.242,.103,chrome);disk('z',0,1.265,3.247,.077,black);
  front(3.253,steel,[[-.085,1.29],[0,1.222],[.085,1.29],[0,1.261]]);
  if(enclosed)box(0,1.993,-1.03,2.128,2.107,4.38,c);
  payload(b,c,form);
  box(0,.911,-1.03,2.156,.106,4.41,steel);
  if(enclosed)box(0,3.04,-1.03,2.157,.083,4.425,steel);
  if(enclosed&&form!=='parcel')box(0,1.977,-3.229,.034,2.091,.025,black);
  box(0,.64,-3.25,2.11,.18,.12,rubber);
  for(const s of sides){
    const d=arches(b,s,1.043,.43,2.18,.487,.415,.963,c);
    for(const [a,z] of [[1.39,2.18-d],[2.18+d,3.059]])box(s*.979,.69,(a+z)/2,.127,.547,z-a,c);
    const rakeX=y=>s*(1.048-(y-1.49)*.065);
    for(const [offset,col,points] of [[0,black,[[1.666,1.422],[3.057,1.283],[2.872,2.316],[1.666,2.316]]],
      [.008,glass,[[1.727,1.476],[2.987,1.37],[2.813,2.251],[1.727,2.251]]]]){
      b.quad(...points.map(([z,y])=>[rakeX(y)+offset*s,y,z]),col,col===glass?[0,0,1,1]:null);
    }
    box(1.047*s,1.171,1.625,.018,.645,.014,0x4c5961);
    box(1.059*s,1.284,1.878,.047,.083,.251,black);
    box(1.084*s,1.305,1.88,.017,.018,.192,chrome);
    box(s*1.054,1.042,2.904,.018,.058,.137,amber);
    mirrors(b,s,1.001,2.974,1.951,false);
    box(s*1.093,1.577,2.955,.241,.039,.048,black);
    front(3.242,steel,[[s*.599,.79],[s*.949,.79],[s*.949,1.094],[s*.71,1.046]]);
    disk('z',s*.778,.917,3.248,.108,rubber);disk('z',s*.778,.917,3.253,.078,lamp);
    box(s*.912,.937,3.249,.062,.232,.022,amber);
    box(s*.783,.55,3.246,.206,.086,.02,chrome);
    // Corner posts, fluted aluminium, lock rods, underrun bars and reflectors.
    if(enclosed)for(const z of [-3.196,1.132])box(s*1.071,1.988,z,.032,2.112,.087,steel);
    if(form==='box')for(let i=0;i<25;i++)box(s*1.066,1.985,-3.045+i*.168,.014,2.03,.032,{tone:c.tone,weight:.925});
    for(const y of [.321,.702]){
      box(s*.995,y,-.094,.068,.085,2.398,chrome);
      for(let j=0;j<5;j++)box(s*1.032,y,-1.156+j*.492,.012,.082,.229,red);
    }
    for(const z of [-1.13,.945])box(s*.966,.616,z,.066,.662,.062,steel);
    box(s*.715,.585,-.438,.516,.395,1.087,0x717c80);
    box(s*.877,.666,-2.36,.358,.473,.049,rubber);
    if(enclosed&&form!=='parcel'){
      box(s*.528,1.978,-3.266,.038,2.062,.057,steel);
      for(const y of [1.113,1.93,2.846])box(.968*s,y,-3.265,.19,.071,.033,steel);
      box(.41*s,1.254,-3.289,.285,.043,.033,black);
    }
    box(.817*s,.646,-3.316,.31,.123,.014,red);
    box(.953*s,.646,-3.317,.066,.123,.017,amber);
  }
}
function busBody(b,c,short,windows,form='bus'){
  const {box,hull,front,side,disk}=b;
  const nose=short?4.34:5.979,w=short?1.22:1.25,top=short?2.98:3.12;
  const sill=short?1.365:1.474,roof=top-.168,bottom=short?.56:.44;
  const axles=short?[-2.02,1.64]:[-2.85,3.15],r=short?.455:.49;
  if(!short){
    box(0,.653,0,1.858,.58,11.71,rubber);
    box(0,.984,0,2.391,.085,11.57,0x535e60);
    box(0,roof-.018,0,2.314,.044,11.58,0xacb7ae);
    box(.503,1.361,5.539,1.26,.305,.579,rubber);
    for(const s of sides){
      box(s*.669,2.59,0,.038,.038,10.89,0xe2bc69);
      for(const z of [-4.76,-2.26,-.769,.75,2.347,4.12])box(s*.669,1.819,z,.035,1.609,.035,0xe2bc69);
      for(let j=0;j<11;j++){
        const z=-5.29+.955*j;
        if(s<0&&(Math.abs(z)<.82||z>4))continue;
        box(s*.851,1.444,z,.568,.877,.109,0x334849);
        box(s*.851,1.794,z-.058,.544,.158,.025,0x849389);
      }
    }
  }
  hull([[roof,w,-nose+.018,nose-.043,.193],[top-.104,w-.013,-nose+.027,nose-.071,.18,c],
    [top-.035,w-.064,-nose+.086,nose-.138,.204,c],[top,w-.169,-nose+.214,nose-.217,.25,c]],c);
  if(form==='rapid'){
    hull([[top-.02,1.12,-5.1,4.72,.18],[top+.201,1.104,-5.05,4.5,.231,c],[top+.266,.958,-4.92,4.169,.237,steel]],steel);
    for(let j=0;j<3;j++)box(0,top+.281,-3.97+j*2.996,1.887,.046,2.63,0x2f4149);
    for(const s of sides)for(let j=0;j<5;j++)box(1.105*s,top+.119,-4.74+j*.136,.018,.107,.079,black);
  }else if(form==='coach'){
    hull([[top-.07,1.185,-5.88,5.91,.18],[top+.184,1.121,-5.82,5.79,.207,c],[top+.258,.875,-5.62,5.628,.225,c]],c);
    box(0,top+.32,-3.607,1.56,.138,3.04,steel);
    for(let j=0;j<2;j++)disk('y',0,top+.4,-4.22+j*1.32,.538,black,20);
  }else{
  box(0,top+.075,-.692,1.583,.16,3.341,steel);
  for(let j=0;j<14;j++)box(0,top+.163,-2.11+j*.198,1.262,.014,.073,0x465254);
  }
  for(const s of sides){
    const x=s*w,limit=nose-.19;
    const ranges=short?(s>0?[[-limit,limit]]:[[-limit,-3.49],[-2.63,2.218],[3.081,limit]]):
      (s>0?[[-limit,limit]]:[[-limit,-.67],[.64,4.212],[5.528,limit]]);
    for(const [start,end] of ranges){
      let edge=start;
      for(const z of axles){
        if(z<start||z>end)continue;
        const d=arches(b,s,w,r,z,r+.056,bottom,sill,c);
        if(z-d>edge)side(x,c,[[edge,bottom],[z-d,bottom],[z-d,sill],[edge,sill]]);
        edge=z+d;
      }
      if(end>edge)side(x,c,[[edge,bottom],[end,bottom],[end,sill],[edge,sill]]);
      const mid=(start+end)/2,len=end-start;
      box(x,sill-.013,mid,.014,.021,len,steel);
      box(x,sill+.039,mid,.016,.087,len,black);
      box(x,roof-.116,mid,.016,.249,len,black);
      if(!short){
        const count=Math.max(1,Math.round(len/(form==='coach'?1.21:form==='rapid'?2.25:1.65)));
        for(let i=0;i<count;i++){
          const a=start+i*len/count,d=a+len/count;
          box(x,2.161,a+.04,.021,1.302,.08,black);
          windows.side(x,glass,[[a+.074,sill+.068],[d,sill+.068],[d,roof-.221],[a+.074,roof-.221]]);
          if(form==='bus')box(x,roof-.398,(a+d)/2,.014,.029,d-a,black);
          if(form==='coach'){
            box(x+s*.012,1.615,(a+d)/2,.019,.214,d-a,black);
            box(x+s*.011,2.539,(a+d)/2,.022,.149,d-a,0x2a3646);
            box(x+s*.017,1.499,(a+d)/2,.031,.037,d-a,chrome);
          }
          if(form==='rapid')box(x+s*.012,2.664,(a+d)/2,.031,.113,d-a,c);
          if(form==='bus'&&i%2===1)box(x,roof-.309,(a+d)/2,.023,.171,.031,rubber);
        }
      }
      for(const z of [start,end])box(x-s*.049,1.689,z,.105,2.405,.059,black);
    }
    for(const z of (short?[-nose+.55,-1.309,.952,nose-.562]:[-nose+.55,-1.659,1.831,nose-.562]))box(x+s*.015,.653,z,.025,.055,.123,amber);
    for(let j=0;j<8;j++)box(x+s*.005,.727+j*.061,-nose+.782,.021,.03,short?.633:.943,rubber);
    mirrors(b,s,w-.057,nose-.098,2.236,true);
    for(const end of [-1,1]){
      // Curved corner returns leave the two real door cutouts clear.
      for(let j=0;j<6;j++){
        const p=i=>[s*(w-.19+.19*Math.cos(i*Math.PI/12)),end*(limit+.19*Math.sin(i*Math.PI/12))];
        const [a,z]=p(j),[d,t]=p(j+1);
        for(const [lo,hi,col] of [[bottom,sill,c],[sill,roof,black]])b.quad([a,lo,z],[d,lo,t],[d,hi,t],[a,hi,z],col);
      }
    }
    box(s*1.013,1.922,nose-.025,.117,1.85,.042,black);
    box(s*.934,1.1,-nose-.017,.153,.575,.042,black);
    for(let i=0;i<3;i++)disk('z',s*.934,.911+i*.159,-nose-.042,.064,[red,red,amber][i]);
    lights(b,s,nose+.015,.905);
  }
  const width=2*(w-.19);
  box(0,(sill+bottom)/2,nose-.061,width,sill-bottom,.122,c);
  box(0,(sill+bottom)/2,-nose+.061,width,sill-bottom,.122,c);
  box(0,bottom+.063,nose+.002,width,.112,.019,rubber);
  for(const s of sides)front(nose+.009,steel,[[0,.769],[s*.657,.911],[s*.72,.982],[0,.816]]);
  disk('z',0,1.125,nose+.009,.118,black);disk('z',0,1.125,nose+.013,.082,chrome);
  disk('z',0,1.125,nose+.018,.052,c);
  box(0,roof-.205,nose-.034,width,.429,.059,black);
  box(0,roof-.205,-nose+.034,width,.429,.059,black);
  if(!short){
    windows.front(y=>nose-.038*(y-sill),glass,[[-1.012,sill],[1.012,sill],[1.002,roof-.397],[-1.002,roof-.397]]);
    windows.front(-nose,glass,[[-1.011,sill],[1.011,sill],[1.011,roof-.397],[-1.011,roof-.397]]);
  }
  wipers(b,nose+.011,sill+.086);
}
// Contact shading follows the vehicle on elevated roads even with shadows disabled.
let shade;
function footprint(T,w,l){
  if(!shade){
    const g=new T.BufferGeometry(),vertices=[],colors=[];
    const xy=[-1,-.74,.74,1];
    for(let x=0;x<3;x++)for(let z=0;z<3;z++){
      for(const [i,j] of [[x,z],[x,z+1],[x+1,z],[x,z+1],[x+1,z+1],[x+1,z]]){
        vertices.push(xy[i],0,xy[j]);colors.push(0,0,0,i&&j&&i<3&&j<3?.48:0);
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,4));
    shade=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  }
  const mat=shade.clone();mat.name='底盘投影';mat.scale.set(w,1,l);mat.position.y=.023;return mat;
}
export function commercialVehicle(T,kind,paint){
  const group=new T.Group(),b=builder(T),bus=kind!=='truck',short=kind==='shuttle';
  group.userData.coachPaint=paint;
  const windows=bus&&!short?builder(T):null;
  const body={tone:paint,weight:1};
  if(bus)busBody(b,body,short,windows);else truckBody(b,body);
  group.add(b.mesh(kind));
  const rad=short?.455:bus?.49:.43;
  const wheels=(short?[-2.02,1.64]:bus?[-2.85,3.15]:[-1.88,2.18]).map(z=>{
    const m=axle(T,short?1.218:bus?1.241:1.039,rad,bus?.286:.245);
    m.position.set(0,rad,z);group.add(m);return m;
  });
  group.userData.wheels=[1,2];
  group.userData.roll=dist=>{for(const m of wheels)m.rotation.x+=dist/rad;};
  if(windows){
    const panes=windows.mesh('全景侧窗与前风挡');
    panes.material=surface(T).clone();
    panes.material.onBeforeCompile=surface(T).onBeforeCompile;
    panes.material.transparent=true;panes.material.depthWrite=false;
    panes.material.opacity=.66;panes.material.forceSinglePass=true;
    panes.castShadow=false;group.add(panes);
  }
  if(bus&&!short)for(const z of [-.02,4.87])for(const sign of sides){
    const d=builder(T,[-1.252,0,z+sign*.643]),mid=-sign*.316;
    d.box(0,1.679,mid,.033,2.359,.637,black);
    d.box(-.014,.979,mid,.013,.92,.604,body);
    for(const [lo,hi] of [[1.478,2.635]])
      d.side(-.02,glass,[[mid-.269,lo],[mid+.269,lo],[mid+.269,hi],[mid-.269,hi]]);
    d.box(-.023,.598,mid,.018,.041,.56,amber);
    const leaf=d.mesh('公交车门');leaf.userData.direction=sign;leaf.position.set(-1.252,0,z+sign*.643);group.add(leaf);
  }
  group.add(footprint(T,bus?1.524:1.319,short?4.74:bus?6.39:3.58));
  return group;
}
export function shuttleDoor(T,paint,z,side){
  const d=builder(T,[-1.19,1.64,z+side*.026]);
  d.box(0,-.64,side*.177,.071,.835,.36,{tone:paint,weight:1});
  return d.mesh('接驳车门');
}

// Replace only the removable upper body of a GLB. Wheel pivots, lamp
// materials, mirrors, door seams and the measured bumper mounts stay intact.
const cabins=new Map();
export function passengerRoof(T,spec,stations){
  const id=spec.form;
  if(cabins.has(id))return cabins.get(id).clone();
  const [h,front,back,end,top,pillar,,kit]=stations;
  const suv=spec.model==='suv',belt=suv?1.094:.94,w=suv?.872:.826;
  const b=builder(T),{box,quad}=b,paint={tone:white,weight:1};
  const nose=suv?1.045:.956;
  const van=kit==='solid',bed=kit==='bed',tour=kit==='tent';
  const wind=van||tour?front-.04:front;
  // Crown the roof across its width. Glass, weatherstrip and pillar share
  // exact edges even when a vehicle has a very long sliding door.
  const roof=(x,z)=>h-.042*x*x-.035*((z-(front+back)*.5)/(front-back))**2;
  function cross(t,z,y=roof(t,z)){return [top*t,y,z]}
  for(let j=0;j<8;j++){
    const x=j*.25-1,d=x+.25;
    quad(cross(x,back),cross(d,back),cross(d,wind),cross(x,wind),paint);
    for(const [z,base] of [[wind,nose],[back,end]]){
      const rear=z===back;
      const station=(t,f)=>[t*(w*(1-f)+top*f),belt-.012+(roof(t,z)-belt+.012)*f,base+(z-base)*f];
      for(const [lo,hi] of [[0,.104],[.104,.947],[.947,1]]){
        const colour=rear&&van?paint:lo===0||hi===1?black:glass;
        quad(station(x,lo),station(d,lo),station(d,hi),station(x,hi),colour,colour===glass?[0,0,1,1]:null);
      }
    }
  }
  const post=bed?-.24:id==='coupe'?-.385:-.09;
  for(const s of sides){
    const edge=(base,z,f)=>[s*(w+(top-w)*f+.009*Math.sin(f*3.14)),belt-.032+(roof(s,z)-belt+.032)*f,base+(z-base)*f];
    const row=[[nose,wind],[nose-.085,wind-.074],[post+.048,post+.076],[post-.036,post-.044]];
    if(back<-1.58&&!van){
      const divider=kit==='sliding'?-1.034:-1.162;
      row.push([divider+.037,divider+.055],[divider-.039,divider-.03]);
    }
    row.push([end+pillar,back+pillar*.77],[end,back]);
    for(let j=1;j<row.length;j++){
      const cap=j===1||j===row.length-1||van&&j>=4;
      const muted=cap||(j%2===1);
      for(const [lo,hi] of [[0,.066],[.066,.089],[.089,.934],[.934,.98],[.98,1]]){
        const shade=cap?paint:muted||lo===0||lo===.934?black:hi===1?paint:lo===.066?chrome:glass;
        const e=(k,t)=>edge(...row[k],t);
        quad(e(j-1,lo),e(j,lo),e(j,hi),e(j-1,hi),shade,shade===glass?[0,0,1,1]:null);
      }
    }
    if(kit==='sliding'){
      box(s*(suv?1.016:.961),belt-.16,-1.324,.023,.036,1.161,black);
      box(s*(suv?1.029:.978),belt-.154,-1.324,.009,.012,1.15,chrome);
    }
    if(van){
      for(const z of [-.3,-1.792]){
        quad([s*(w+.006),belt,z],[s*(w+.006),belt,z+.012],[s*(top+.005),h-.05,z+.012],[s*(top+.005),h-.05,z],0x556775);
      }
    }
    if(kit==='basket'||kit==='rail'||tour){
      for(const z of [back+.21,front-.18])box(s*.52,h-.012,z,.069,.11,.122,black);
      box(s*.52,h+.038,(back+front)/2,.06,.055,front-back-.135,kit==='rail'?steel:black);
    }
    if(bed){
      box(s*.816,1.232,-1.631,.136,.298,1.058,paint);
      box(s*.817,1.398,-1.631,.155,.044,1.058,black);
      box(s*.712,1.491,-1.213,.064,.49,.061,steel);
      quad([s*.73,1.722,-1.203],[s*.73,1.722,-1.29],[s*.73,1.32,-1.677],[s*.73,1.32,-1.591],steel);
    }
  }
  if(bed){
    box(0,1.131,-1.627,1.559,.047,1.026,rubber);
    for(let j=-6;j<7;j++)box(j*.112,1.163,-1.63,.038,.024,1.028,black);
    box(0,1.706,-1.223,1.455,.06,.062,steel);
    box(0,1.23,-2.132,1.618,.293,.077,paint);
    box(0,1.396,-2.133,1.69,.035,.086,black);
    box(0,1.243,-2.179,.281,.061,.016,rubber);
  }
  if(kit==='lip'){
    for(const s of sides)box(s*.545,1.0,-1.967,.046,.17,.123,black);
    box(0,1.091,-1.976,1.615,.042,.162,black);
  }
  if(tour){
    b.hull([[h-.042,.704,-1.87,.632,.127],[h+.148,.721,-1.852,.592,.171,white],
      [h+.28,.611,-1.698,.427,.21,steel]],white);
    box(0,h+.29,-.67,1.02,.024,1.475,0x273a5c);
    for(let i=0;i<6;i++)box(0,h+.305,-1.35+i*.262,1.02,.009,.014,steel);
    box(.829,h+.075,-.632,.094,.112,2.46,chrome);
  }else if(kit==='basket'){
    for(let j=0;j<6;j++)box(0,h+.081,back+.23+j*.408,1.412,.062,.087,black);
    for(const s of sides)box(s*.686,h+.14,(back+front)/2,.05,.152,front-back-.19,rubber);
    box(0,h+.158,front-.156,1.252,.103,.072,black);
    for(let i=0;i<8;i++)box(-.49+i*.14,h+.162,front-.109,.093,.05,.03,lamp);
  }else if(kit==='fin'||kit==='sliding'||kit==='rail'){
    box(0,h-.014,back-.081,top*1.99,.057,.179,paint);
    box(0,h-.017,back-.175,.45,.032,.018,red);
  }
  if(van){
    quad([-.018,belt,end-.008],[.018,belt,end-.008],[.018,h-.014,back-.008],[-.018,h-.014,back-.008],black);
    for(const s of sides)box(s*.14,belt+.296,end+.011,.155,.058,.05,rubber);
  }
  const m=b.mesh(spec.title+' · 乘员舱');
  cabins.set(id,m);
  return m.clone();
}

// Cargo modules share the same 6.6 m rigid chassis, axles and rear crossmember.
// Use sparse stations at distance, so a tank never turns into a rectangular box.
function payload(b,c,form,far=false){
  const {box,quad,side,hull,disk}=b;
  if(form==='box')return;
  if(form==='chill'){
    box(0,2.777,1.483,1.555,.546,.629,white);
    if(far)return;
    box(0,2.777,1.812,1.398,.385,.036,black);
    for(let j=0;j<7;j++)box(0,2.613+j*.055,1.845,1.36,.02,.062,steel);
    for(const x of [-.39,.39]){disk('y',x,3.06,1.48,.273,rubber,24);disk('y',x,3.063,1.48,.071,chrome)}
    for(const s of sides)for(let j=0;j<3;j++){
      const x=1.075*s+.001*s*j;
      side(x,white,[[.04,2.697],[.087,2.76],[.413,2.76],[.366,2.697]].map(([z,y])=>[z-j*.19,y+j*.085]));
    }
    return;
  }
  if(form==='curtain'||form==='parcel'){
    if(far)return;
    if(form==='parcel'){
      for(let i=0;i<19;i++)box(0,1.009+i*.109,-3.232,2.06,.011,.025,steel);
      for(const s of sides)box(s*1.026,1.994,-3.242,.062,2.099,.045,chrome);
      box(0,1.092,-3.268,.56,.123,.053,rubber);
      box(0,1.114,-3.304,.422,.037,.031,steel);
      for(const s of sides){
        box(s*1.074,1.958,.21,.021,2.026,.026,steel);
        box(s*1.074,1.761,.328,.028,.184,.051,black);
      }
    }else for(const s of sides){
      for(let j=0;j<32;j++){
        const z=-3.15+j*.132;
        box(s*1.069,1.985,z,.014,1.931,.066,{tone:c.tone,weight:j%2?.865:.954});
        if(j%2)continue;
        box(s*1.08,1.076,z,.025,.236,.048,rubber);
        box(s*1.097,1.062,z,.014,.067,.074,steel);
      }
      box(s*1.07,2.948,-1.029,.055,.129,4.264,black);
    }
    return;
  }
  const hiVis=0xffb128,blue=0x167897;
  if(form==='stake'||form==='cage'||form==='tipper'){
    const tip=form==='tipper',cage=form==='cage',colour=tip?0xe1a020:cage?0x167a81:0x3078ac;
    const y=tip?2.156:1.479,top=cage?2.814:y;
    box(0,((tip?2.498:top)+.95)/2,1.061,2.058,(tip?2.498:top)-.95,.085,colour);
    box(0,(y+.95)/2,-3.169,2.066,y-.95,.094,colour);
    if(tip){
      box(0,2.497,1.416,2.092,.077,.781,colour);
      hull([[1.945,.98,-3.108,1.019,.047],[2.098,.912,-3.024,.967,.093,0x8d7760],
        [2.316,.526,-2.18,.517,.14,0x9c876c],[2.384,.32,-1.497,.049,.241,0x88745f]],0x9c876c);
    }else{
      // Stacked produce crates leave the upper slats and bed floor visible.
      for(let j=0;j<4;j++)for(const s of sides){
        const z=-2.573+j*.98,h=j%3===1?1.137:.778;
        box(s*.449,.968+h/2,z,.826,h,.872,j%2?0xae7746:0xe3b56e);
        if(!far)for(const k of [-.274,.274])box(s*.449,.974+h/2,z+k,.834,h+.024,.031,0x705236);
      }
    }
    for(const s of sides){
      const x=s*1.009;
      box(x,(.954+y)/2,-1.052,.071,y-.954,4.27,colour);
      box(x,top,-1.05,.121,.089,4.325,colour);
      if(cage)for(let j=0;j<4;j++){
        box(x,y+j*.336,-1.05,.043,.085,4.262,colour);
        box(0,y+j*.336,-3.19,2.032,.085,.042,colour);
      }
      if(far)continue;
      for(let j=0;j<=6;j++){
        const z=-3.166+j*.699;
        box(s*1.051,(.94+top)/2,z,.075,top-.935,tip?.133:.064,colour);
        box(s*1.091,1.022,z,.011,.084,.081,steel);
        if(j<6)box(s*1.055,1.073,z+.365,.009,.068,.28,j%2?white:red);
      }
      for(let j=0;j<3;j++)box(x+s*.035,y-.146-j*.127,-1.041,.031,.037,4.17,colour);
      box(s*.819,(y+.925)/2,-3.224,.102,y-.89,.053,rubber);
      if(tip){
        disk('x',s*1.099,1.031,-2.93,.107,steel);
        for(let j=0;j<6;j++){
          const z=-3.1+.696*j;
          side(s*1.057,0xac6c1c,[[z,1.15],[z+.054,1.15],[z+.287,2.061],[z+.233,2.061]]);
        }
      }
    }
    return;
  }
  if(form==='rescue'){
    box(0,1.003,-1.045,2.142,.118,4.30,0x445064);
    box(0,1.725,.93,2.092,1.402,.083,hiVis);
    box(0,1.948,.884,1.815,.739,.024,black);
    box(0,1.194,.55,1.178,.28,.451,rubber);
    box(0,2.486,2.09,1.536,.113,.289,black);
    box(0,2.591,2.09,1.45,.102,.271,hiVis);
    for(const s of sides){
      box(.714*s,1.084,-1.256,.604,.067,3.83,steel);
      box(1.045*s,1.072,-1.058,.067,.185,4.34,hiVis);
      if(!far){
        for(let j=0;j<24;j++)box(s*.716,1.122,-3.09+j*.149,.38,.012,.056,rubber);
        for(let j=0;j<13;j++)side(s*1.081,black,[[0,.982],[.14,.982],[.277,1.158],[.133,1.158]].map(([z,y])=>[z-3.173+j*.324,y]));
        for(let j=0;j<6;j++)box(s*(.079+j*.142),1.959,.853,.043,.73,.024,hiVis);
      }
    }
    return;
  }
  const water=form==='water',n=far?10:28;
  const rings=water?[[-2.958,.032],[-2.881,.65],[-2.734,.954],[.788,.954],[.946,.67],[1.024,.04]]:
    [[-2.791,.39],[-2.59,.492],[-1.544,.914],[-.975,.973],[-.126,.963],[.808,.485],[.906,.103]];
  const centre=z=>water?1.802:1.969-.166*(z+1.02);
  const radial=(z,r,j)=>{
    const a=j*2*Math.PI/n+(water?0:z*.65);
    return [r*Math.cos(a),centre(z)+r*Math.sin(a)*(water?.888:1),z];
  };
  for(let k=1;k<rings.length;k++)for(let j=0;j<n;j++){
    const [a,r]=rings[k-1],[e,t]=rings[k];
    const band=water?Math.abs(Math.sin((j+.5)*2*Math.PI/n))<.205:j%(n/2)<n/8;
    quad(radial(a,r,j),radial(a,r,j+1),radial(e,t,j+1),radial(e,t,j),band?(water?blue:0xd92f24):white);
  }
  for(const [z,r] of [rings[0],rings.at(-1)])disk('z',0,centre(z),z,r,rubber,n);
  box(0,1.17,.658,1.244,.501,.88,steel);
  box(0,1.312,-2.51,1.18,.783,.351,rubber);
  if(water){
    for(const z of [-1.91,-.087]){
      box(0,2.682,z,.541,.145,.44,steel);
      disk('y',0,2.77,z,.243,blue);
      if(!far)for(let j=0;j<n;j++)quad(radial(z,.969,j),radial(z,.969,j+1),radial(z+.066,.969,j+1),radial(z+.066,.969,j),steel);
    }
    box(0,1.128,-3.017,1.979,.116,.385,blue);
    for(const s of sides){
      box(s*.942,1.548,-3.145,.055,.889,.055,blue);
      box(s*.884,.395,-3.197,.166,.127,.194,chrome);
      box(s*1.002,1.389,-1.091,.101,.113,3.287,blue);
    }
    for(const y of [1.492,1.98])box(0,y,-3.147,1.913,.055,.055,blue);
  }else{
    hull([[2.294,.24,-3.064,-2.538,.066],[2.955,.588,-3.197,-2.419,.086,steel]],rubber);
    box(0,1.88,-2.976,.58,.741,.293,0x657281);
    for(const s of sides)box(.68*s,1.927,-2.801,.042,1.76,.072,steel);
    for(let j=0;j<7;j++)box(.678,1.117+j*.226,-2.966,.046,.036,.348,chrome);
    for(const s of sides)quad([s*.22,1.902,-2.957],[s*.22,1.689,-2.956],[s*.95,1.009,-3.184],[s*.95,1.275,-3.184],steel);
  }
}

// Do not replace actor objects: animation and LOD closures retain references
// to child meshes. Only their immutable shared geometries are changed.
const bodyCache=new Map();
// A cache entry retains its own geometry and BufferAttributes. The completed
// rigid body builders never edit these arrays after publication; only paint,
// material uniforms and the original actor transforms vary between liveries.
// Keep one backing reference per known form/role, already owned by bodyCache.
const bodyBacking=new Map(), rigidBodyForms=new Set([
  'box','chill','curtain','parcel','stake','cage','tipper','water','rescue','mixer',
]), busBodyForms=new Set(['bus','rapid','coach']);
function shareBodyBacking(model,form,built){
  const allowed=model==='truck'?rigidBodyForms:model==='bus'?busBodyForms:null;
  if(!allowed?.has(form))return;
  const key=model+'/'+form,base=bodyBacking.get(key);
  if(!base){bodyBacking.set(key,built);return;}
  for(const role of ['near','far','glass']){
    if(!built[role]||!base[role])continue;
    for(const name of ['position','normal','pane','coat']){
      const a=built[role].getAttribute(name),b=base[role].getAttribute(name);
      if(!a||!b||a===b||a.constructor!==b.constructor||
        a.isInterleavedBufferAttribute||b.isInterleavedBufferAttribute||
        a.itemSize!==b.itemSize||a.count!==b.count||a.normalized!==b.normalized||
        a.usage!==35044||b.usage!==35044|| // Three StaticDrawUsage
        a.gpuType!==b.gpuType||a.version!==b.version||
        a.updateRanges.length||b.updateRanges.length||
        !(a.array instanceof Float32Array)||!(b.array instanceof Float32Array)||
        a.array.byteLength!==b.array.byteLength||a.array===b.array)continue;
      // Exact Float32 bit patterns (including signed zero), no hashes, no
      // cross-form sharing and no colour alias. GPU keys stay per attribute.
      const next=new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length);
      const prior=new Uint32Array(b.array.buffer,b.array.byteOffset,b.array.length);
      let equal=true;
      for(let i=0;i<next.length;i++)if(next[i]!==prior[i]){equal=false;break;}
      if(equal)a.array=b.array;
    }
  }
}
export function fitCommercial(T,root,spec){
  if(spec.trailer)return fitSemi(T,root,spec);
  const truck=spec.model==='truck',form=spec.form;
  const colour=root.userData.coachPaint??root.userData.paintCode??white;
  const key=form+'/'+colour;
  let built=bodyCache.get(key);
  if(!built){
    const paint={tone:colour,weight:1},near=builder(T),far=builder(T),panes=builder(T);
    if(truck){
      truckBody(near,paint,form);
      far.box(0,.621,0,1.868,.52,6.34,black);
      far.box(0,1.389,2.24,2.013,1.96,1.774,paint);
      far.box(0,1.886,2.278,2.046,.771,1.782,glass);
      far.box(0,.901,-1.026,2.136,.122,4.384,steel);
      if(['box','chill','curtain','parcel'].includes(form)){
        far.box(0,1.995,-1.03,2.121,2.1,4.383,paint);
        if(form!=='chill')far.box(0,2.609,1.939,1.69,.526,1.095,paint);
      }
      payload(far,paint,form,true);
    }else{
      busBody(near,paint,false,panes,form);
      far.box(0,.969,0,2.492,1.048,11.939,paint);
      far.box(0,2.218,0,2.474,1.479,11.896,glass);
      far.box(0,2.985,0,2.432,.219,11.822,paint);
      far.box(0,3.161,0,1.922,.299,form==='coach'?11.451:form==='rapid'?9.388:3.391,steel);
      for(let z=-5.27;z<5.75;z+=1.45)far.box(0,2.199,z,2.479,1.441,.078,rubber);
    }
    for(const s of sides)for(const z of truck?[-1.88,2.18]:[-2.85,3.15]){
      const r=truck?.43:.49,x=s*(truck?1.03:1.235);
      far.disk('x',x,r,z,r,black);far.disk('x',x+.007*s,r,z,r*.55,steel);
    }
    built={near:near.mesh().geometry,far:far.mesh().geometry,glass:truck?null:panes.mesh().geometry};
    bodyCache.set(key,built);
    shareBodyBacking(spec.model,form,built);
  }
  root.children[0].geometry=built.near;
  const far=root.getObjectByName('远景车体');
  if(far)far.geometry=built.far;
  if(built.glass)root.getObjectByName('全景侧窗与前风挡').geometry=built.glass;
}

// The route follows the tractor. Trial movements, junction probes and the
// committed step all derive the same trailer from the last committed pose.
// Hitch relative to tractor centre, then front overhang relative to kingpin.
const hitchZ=-1.91,overhang=1.28;
export function haulPose(p,prev,length){
  const sn=Math.sin(p.heading),cs=Math.cos(p.heading);
  const x=p.x+sn*hitchZ,z=p.z+cs*hitchZ;
  const arm=length-5.14,old=prev?.trailer;
  let heading=p.heading;
  if(old&&Math.hypot(prev.x-p.x,prev.z-p.z)<14){
    // Project the last axle-group centre behind the new pin (no side slip).
    const gap=arm+overhang-length/2;
    const dx=x-old.x+gap*Math.sin(old.heading),dz=z-old.z+gap*Math.cos(old.heading);
    const diff=Math.atan2(dx*cs-dz*sn,dx*sn+dz*cs);
    heading+=Math.max(-1.26,Math.min(1.26,diff));
  }
  const centre=overhang-length/2;
  p.trailer={x:x+centre*Math.sin(heading),z:z+centre*Math.cos(heading),heading,
    halfWidth:1.275,halfLength:length/2+.067,y:p.y,speed:p.speed};
  return p;
}
function tractor(b,c,far){
  const {box,hull,front,side,disk}=b;
  box(0,.82,-.102,1.66,.43,6.74,black);
  box(0,1.095,-1.91,1.31,.155,1.08,rubber);
  if(far){
    box(0,2.32,1.958,2.449,2.952,2.65,c);
    box(0,2.561,2.38,2.472,.94,1.889,glass);
    box(0,1.152,3.341,1.439,1.237,.06,rubber);
  }else{
    // Double sleeper, raised cab with a curved brow and roof spoiler.
    hull([[.373,1.135,2.52,3.345,.156,c],[.854,1.24,2.45,3.366,.155,c],
      [1.29,1.234,2.43,3.337,.165,c],[1.325,1.246,.61,3.339,.158,c],
      [1.98,1.248,.591,3.332,.176,c],[2.145,1.248,.585,3.32,.152,c],
      [3.105,1.211,.568,3.22,.215,c],[3.217,1.206,.56,3.229,.22,rubber],
      [3.29,1.206,.535,3.195,.216,black],[3.594,1.189,.563,3.121,.22,c],
      [3.763,1.111,.595,2.875,.29,c],[3.844,.989,.604,2.531,.32,c]],c);
    const wind=y=>3.351-(y-2.1)*.115;
    front(wind,black,[[-1.143,2.122],[1.143,2.122],[1.117,3.127],[-1.117,3.127]]);
    front(y=>wind(y)+.009,glass,[[-1.082,2.18],[1.082,2.18],[1.055,3.085],[-1.055,3.085]]);
    wipers(b,3.363,2.19);
    box(0,3.89,.89,2.24,.12,.69,c);
    front(3.381,black,[[-.56,.38],[.56,.38],[.785,.76],[-.785,.76]]);
    front(3.36,rubber,[[-.71,1.142],[.71,1.142],[1.024,1.945],[-1.024,1.945]]);
    for(let i=0;i<3;i++){
      const w=.768+i*.081,y=1.201+i*.284;
      front(3.369,chrome,[[-w,y],[w,y],[w+.09,y+.142],[-w-.09,y+.142]]);
      box(0,y+.039,3.377,w*2,.015,.012,steel);
    }
    // Chrome wing motif and concentric trim.
    disk('z',0,1.737,3.398,.198,chrome,24);disk('z',0,1.737,3.403,.175,black,24);
    box(0,1.714,3.408,.037,.227,.016,chrome);
    for(const s of sides){
      for(let i=0;i<3;i++)box(.087*s,1.82-i*.047,3.411,.162-.044*i,.022,.011,chrome);
      side(s*1.253,black,[[1.099,2.069],[3.109,2.118],[3.004,3.111],[1.115,3.111]]);
      side(s*1.261,glass,[[1.94,2.132],[3.04,2.186],[2.934,3.052],[1.943,3.052]]);
      side(s*1.261,glass,[[1.18,2.209],[1.837,2.158],[1.837,3.052],[1.185,3.052]]);
      side(s*1.255,black,[[.691,1.53],[.932,1.71],[.932,3.103],[.692,3.117]]);
      for(let i=0;i<9;i++)box(s*1.26,1.837+.127*i,.81,.016,.024,.21,steel);
      box(s*1.252,1.569,1.988,.048,.097,.263,black);
      box(s*1.232,3.443,2.032,.019,.064,1.359,chrome);
      mirrors(b,s,1.236,3.026,2.73,false);
      box(s*1.445,2.644,3.043,.196,.603,.154,rubber);
      lights(b,s,3.394,.823);
      box(s*1.093,1.181,2.97,.288,.064,.54,amber);
      arches(b,s,1.225,.524,1.79,.594,.487,1.358,c);
      for(let i=0;i<3;i++)box(s*1.067,.4+i*.227,2.718,.334,.049,.478,steel);
      box(s*.98,.768,-.189,.453,.611,1.274,steel);
      for(const z of [-.618,.269])box(s*.985,.751,z,.469,.655,.065,rubber);
      for(const z of [-1.51,-2.86])box(s*1.006,1.133,z,.451,.127,1.325,rubber);
      box(s,3.2,3.266,.151,.054,.061,lamp);
    }
  }
  for(const z of [1.79,-1.51,-2.86])if(far)for(const s of sides){
    b.disk('x',1.211*s,.524,z,.524,black);b.disk('x',1.217*s,.524,z,.315,steel);
  }
}
function trailerBody(b,c,length,form,far){
  const {box,disk}=b,centre=overhang-length/2,back=overhang-length;
  const container=form==='containerSemi',curtain=form==='curtainSemi';
  const w=container?1.219:1.271;
  box(0,2.641,centre,w*2,2.633,length,c);
  box(0,1.246,centre,2.54,.147,length,container?0xa23622:steel);
  box(0,.956,centre-1.61,1.563,.346,length-3.56,black);
  box(0,1.111,back+.006,2.47,.223,.131,rubber);
  for(const s of sides){
    const x=w*s;
    box(x,3.954,centre,.068,.067,length,container?steel:chrome);
    for(const z of [back+.048,overhang-.048])box(x,2.643,z,.079,2.73,.095,steel);
    for(let i=0;i<3;i++){
      const z=back+2.52+1.31*i;
      if(far){
        disk('x',s*1.19,.494,z,.494,black);disk('x',s*1.199,.494,z,.279,steel);
      }else box(1.014*s,1.032,z,.392,.056,1.213,rubber);
    }
    if(far)continue;
    // Roller curtain ratchets, corrugated steel or insulated flush panels.
    const n=container?46:curtain?24:6;
    for(let i=0;i<n;i++){
      const z=back+length*(i+.5)/n;
      if(container)box(x+s*.014,2.639,z,.031,2.52,.093,{tone:c.tone,weight:.74});
      else if(curtain){
        box(x+s*.008,1.619,z,.029,.416,.068,black);
        box(x+s*.032,1.521,z,.028,.117,.091,chrome);
        box(x+s*.008,2.883,z,.021,2.123,.034,{tone:c.tone,weight:.91});
      }else box(x+s*.009,2.633,z,.021,2.542,.017,{tone:c.tone,weight:.83});
    }
    for(let i=0;i<26;i++)box(1.281*s,1.272,back+length*(i+.5)/26,.022,.058,length/26-.01,i%2?red:white);
    for(let i=0;i<6;i++)box(1.299*s,1.223,back+length*(i+.5)/6,.044,.076,.134,amber);
    for(const y of [.491,.773])box(1.168*s,y,centre+1.351,.091,.081,3.926,steel);
    for(const z of [-2.32,-4.041,-5.627])box(1.159*s,.838,z,.083,.724,.092,steel);
    box(s*.949,.741,-2.357,.156,.863,.161,black);
    box(s*.949,.366,-2.357,.246,.053,.273,rubber);
    box(s*.967,.794,back+1.79,.407,.721,.066,black);
    for(const x of [.206,.942]){
      box(s*x,2.621,back-.041,.044,2.493,.051,chrome);
      box(s*x,2.055,back-.077,.215,.066,.061,rubber);
    }
    for(const y of [1.606,2.264,3.033,3.719])box(s*(w-.102),y,back-.066,.234,.065,.047,chrome);
    box(s*.903,1.132,back-.069,.462,.149,.044,red);
    box(s*1.177,1.133,back-.074,.103,.143,.034,amber);
    box(s*.746,.73,back+.241,.105,.761,.114,steel);
    for(let i=0;i<5;i++)box(s*(.122+i*.234),.417,back+.172,.235,.142,.114,i%2?red:white);
  }
  if(!far)box(0,2.639,back-.018,.027,2.633,.032,rubber);
}

function fitSemi(T,root,spec){
  const data=root.userData,len=spec.trailer,centre=overhang-len/2,back=overhang-len;
  const plate=root.children.find(m=>m.name.startsWith('车牌 '));
  const pivot=new T.Group();pivot.name='牵引销';pivot.position.z=hitchZ;
  const c={tone:data.coachPaint,weight:1};
  root.clear();root.scale.setScalar(1);root.name=spec.title;
  Object.assign(data.roadSize,{halfWidth:1.245,halfLength:3.46});
  const groups=[[],[]],wheels=[];
  for(let i=0;i<2;i++){
    const a=builder(T,[0,0,.91]),b=builder(T,[0,0,-centre]);
    tractor(a,c,i);trailerBody(b,c,len,spec.form,i);
    const front=a.mesh(i?'远景车体':'高顶牵引车'),rear=b.mesh(i?'远景挂厢':'半挂车厢');
    rear.userData.trailerPaint=true;
    root.add(front);pivot.add(rear);groups[i].push(front,rear);
  }
  root.add(pivot);
  for(const [part,stations,r,l,z] of [[root,[1.79,-1.51,-2.86],.524,3.58,0],
    [pivot,[back+2.52,back+3.83,back+5.14],.494,len/2+.14,centre]]){
    for(const station of stations){
      const tyre=axle(T,1.201,r,.331);
      tyre.position.set(0,r,station);part.add(tyre);groups[0].push(tyre);wheels.push(tyre);
    }
    const shade=footprint(T,1.66,l);shade.position.z=z;part.add(shade);groups[0].push(shade);
  }
  // Retain the original plate's atlas UVs. Split both faces at the coupling.
  if(plate){
    const g=plate.geometry,count=(g.index?.count??g.attributes.position.count)/2;
    const nose=plate.clone(),tail=plate.clone();
    nose.geometry=g.clone().translate(0,-.225,.131);
    nose.geometry.setDrawRange(0,count);
    tail.geometry=g.clone().translate(0,.469,back+3.23);
    tail.geometry.setDrawRange(count,count);
    root.add(nose);pivot.add(tail);groups[0].push(nose,tail);
  }
  const lights=[];
  for(const s of sides){
    for(const rear of [false,true]){
      const b=builder(T),z=rear?back-.096:3.415,y=rear?1.132:.914;
      b.box(s*(rear?.904:.859),y,z,rear?.411:.344,.064,.014,white);
      const glow=b.mesh('示宽灯');glow.material=new T.MeshBasicMaterial({color:rear?0xff4933:0xfffee6});
      const turn=glow.clone();turn.material=new T.MeshBasicMaterial({color:0xffa113});
      turn.scale.x=.27;turn.position.x=s*.914;turn.name='转向灯';
      (rear?pivot:root).add(glow,turn);lights.push({glow,turn,rear,s});
      glow.visible=turn.visible=false;
    }
  }
  data.roadLamps=(t,night,brake,blink,on)=>{
    for(const {glow,turn,rear,s} of lights){
      glow.visible=!!(on&&(night||rear&&brake));
      if(rear)glow.material.color.set(brake?0xff4836:0xbd1c12);
      turn.visible=!!(on&&s*blink>0&&Math.floor(t*2.9)%2===0);
    }
  };
  data.wheels=[...root.children.keys()].filter(i=>wheels.includes(root.children[i]));
  data.roll=d=>{for(const m of wheels)m.rotation.x+=d/m.position.y};
  data.articulate=p=>{
    const beta=p.trailer?p.trailer.heading-p.heading:0;
    pivot.rotation.y=Math.atan2(Math.sin(beta),Math.cos(beta));
  };
  let detail;
  data.detail=(sq,sky)=>{
    const near=!sky&&sq<(detail?84:71)**2;
    if(near!==detail){
      for(const m of groups[0])m.visible=near;
      for(const m of groups[1])m.visible=!near;
      detail=near;
    }
    return detail;
  };
  data.detail(0,false);
}

// Reuse the street chassis and materials in the indoor loading bays. A
// bounded set of static meshes can be shared by every car park in the city.
const annexModels=new Map();
export function parkedFleet(T,kind,index){
 const colors=[0x537286,0xa84837,0xc1c6bf,0x425753,0x586180];
 const key=kind+'/'+(index%colors.length);
 if(!annexModels.has(key)){
  const van=kind==='ambulance',paint=van?0xf2f0e5:colors[index%colors.length];
  if(kind==='truck'){
   const truck=commercialVehicle(T,'truck',paint);
   truck.scale.set(.94,.94,.91);
   annexModels.set(key,truck);
  }else{
   const group=new T.Group(),b=builder(T),green=0x1b8278;
   const estate=index%2===0;
   b.hull([[.21,.804,-2.12,2.13,.23],[.34,.936,-2.21,2.21,.16,rubber],
    [.57,.955,-2.26,2.26,.17,paint],[.81,.932,-2.22,2.225,.21,paint],
    [1.02,.909,-2.11,1.74,.19,paint]],paint);
   b.hull([[1.003,.905,van?-2.16:estate?-1.92:-1.62,1.49,.19],
    [van?1.89:1.46,.795,van?-2.125:estate?-1.61:-1.11,van?.89:.639,.17,0x374f5a],
    [van?2.13:1.52,.767,van?-2.08:estate?-1.56:-1.06,van?.78:.58,.21,paint]],paint);
   b.front(y=>1.5-(y-1.003)*(van?.67:1.85),glass,[[-.83,1.024],[.83,1.024],[.7,van?1.87:1.446],[-.7,van?1.87:1.446]]);
   if(van){
    b.hull([[.88,.94,-2.22,.35,.087],[2.09,.905,-2.17,.31,.09,paint],[2.24,.783,-2.11,.25,.13,paint]],paint);
    b.box(0,2.21,.47,1.24,.162,.25,0x367db3);
    b.box(0,2.21,.47,.43,.167,.26,white);
   }
   for(const sign of sides){
    const x=sign*.948;
    b.box(x,.712,.83,.19,.116,.259,paint);
    b.box(sign*.881,1.22,van?.292:-.246,.059,van?.76:.48,.124,black);
    b.box(sign*.616,.691,2.206,.434,.114,.098,lamp);
    b.box(sign*.663,.727,-2.207,.352,.158,.084,red);
    b.box(sign*.963,1.036,1.061,.245,.119,.154,paint);
    for(const z of [-1.47,1.47]){
     b.disk('x',sign*.96,.363,z,.402,black,24);
     b.box(sign*.948,.918,z-.448*sign,.15,.035,.127,chrome);
    }
    if(van){
     for(const y of [.63,.968])b.box(sign*.952,y,-.112,.024,.117,3.91,green);
     b.box(sign*.934,1.52,-.834,.047,.79,.23,green);
     b.box(sign*.934,1.52,-.834,.047,.23,.79,green);
    }
   }
   b.box(0,.532,2.25,.974,.186,.043,black);
   for(let i=0;i<4;i++)b.box(0,.476+.046*i,2.274,.89,.011,.01,steel);
   b.box(0,.544,2.288,.43,.143,.026,0x396998);
   b.box(0,.52,-2.266,.43,.143,.026,0x396998);
   b.box(0,.771,2.219,.18,.073,.052,chrome);
   group.add(b.mesh(van?'院内转运车':'停车区乘用车'));
   for(const z of [-1.47,1.47]){
    const wheels=axle(T,.991,.363,.216);
    wheels.position.set(0,.363,z);group.add(wheels);
   }
   group.add(footprint(T,1.22,2.51));
   annexModels.set(key,group);
  }
 }
 return annexModels.get(key).clone();
}
