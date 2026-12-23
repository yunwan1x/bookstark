// Original meshes, not photographic textures. Front and side proportions use
// the 2026-10 Hefei University visit and the 2025 HFNU/HF168 front views:
// https://www.hfuu.edu.cn/jwc/7e/fd/c645a163581/page.htm
// https://bio.hfnu.edu.cn/info/2842/28371.htm
// https://www.hf168.net/col140/51765
// The 6-axis/map envelope is pre-existing. Sizes are game-space fits. The
// back/roof remain approximations; folds, sculpture faces and weathering are
// original abstractions, not a scan or reconstruction of an interior.
export const xiyouColumns=Object.freeze([-8.7,-5.4,-2.24,2.24,5.4,8.7]);
export const xiyouPedestal=Object.freeze({u:0,v:5.04});
// The middle projection follows the visible outline, not surveyed metres.
// These game-space bands are the only source of its mesh and walkable height.
export const xiyouShortStep=Object.freeze({halfWidth:.66,treads:Object.freeze([
  Object.freeze({from:8.65,to:9.06,top:.49,below:.32,oldFront:8.72}),
  Object.freeze({from:9.06,to:9.46,top:.32,below:.16,oldFront:9.10}),
  Object.freeze({from:9.46,to:9.98,top:.16,below:.078,oldFront:9.48})
])});
export function xiyouShortStepAt(u,v){
  const {halfWidth,treads}=xiyouShortStep,tolerance=1e-8;
  if(!Number.isFinite(u)||!Number.isFinite(v)||Math.abs(u)>halfWidth+tolerance||
    v<treads[0].from-tolerance||v>treads.at(-1).to+tolerance)return;
  return treads.find((t,i)=>i===treads.length-1||v<t.to-tolerance);
}

const stone={
  plaster:0xbcbcb2,top:0xc8c8be,bead:0x9ea19a,line:0x858982,
  ceiling:0xbfc1b7,grout:0x888d85,wall:0x535a5b,wallJoint:0x3d4749,
  jamb:0x979b94,glass:0x384241,glassTint:0x525d5a,glassFrame:0x626860,
  base:0x42474a,baseEdge:0x696d6c,step:0x9d9f98,stepShade:0x818680,
  panel:0xb4afa0,panelEdge:0xa19c90,relief:0xc0b9a8,reliefSide:0xaaa393,
  bust:0xd2cdc0,bustEdge:0xb9b5a8,cap:0xc7c4b7
};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const tone=(rgb,n)=>(clamp((rgb>>16)+n,0,255)<<16)|(clamp((rgb>>8&255)+n,0,255)<<8)|clamp((rgb&255)+n,0,255);
const mix=(a,b,t)=>a+(b-a)*t;

function makeDetailMesh(T,geometry,project,ground){
  const pos=[],colors=[],tri=[],pc=new Map();
  const anchor=project(0,0),height=ground(...anchor);
  const at=([u,y,v],z0)=>{const [x,z]=project(u,v);return [x-anchor[0],y+(z0??ground(x,z)-height),z-anchor[1]];};
  const shade=c=>{if(!pc.has(c)){const {r,g,b}=new T.Color(c);pc.set(c,[r,g,b]);}return pc.get(c);};
  function add(p,c,z0){pos.push(...at(p,z0));colors.push(...shade(c));return pos.length/3-1;}
  function quad(a,b,c,d,paint,z0){
    const i=add(a,paint,z0);add(b,paint,z0);add(c,paint,z0);add(d,paint,z0);
    tri.push(i,i+1,i+2,i,i+2,i+3);
  }
  const front=(u,U,y,Y,v,c)=>quad([u,y,v],[U,y,v],[U,Y,v],[u,Y,v],c);
  function block(u,v,y,Y,w,d,c,flat=false){
    const a=u-w*.5,b=u+w*.5,l=v-d*.5,r=v+d*.5,z0=flat?ground(...project(u,v))-height:undefined;
    quad([a,y,r],[b,y,r],[b,Y,r],[a,Y,r],c,z0);
    quad([b,y,l],[a,y,l],[a,Y,l],[b,Y,l],tone(c,-6),z0);
    quad([a,y,l],[a,y,r],[a,Y,r],[a,Y,l],tone(c,-4),z0);
    quad([b,y,r],[b,y,l],[b,Y,l],[b,Y,r],tone(c,-3),z0);
    quad([a,Y,l],[a,Y,r],[b,Y,r],[b,Y,l],tone(c,5),z0);
    quad([a,y,r],[a,y,l],[b,y,l],[b,y,r],tone(c,-9),z0);
  }
  function chamferedPlate(u,v,y,Y,w,d,inset,paint){
    const a=u-w*.5,b=u+w*.5,l=v-d*.5,r=v+d*.5,z0=ground(...project(u,v))-height;
    const hi=[a+inset,b-inset,l+inset,r-inset],lo=Y-inset*.62;
    const [aa,bb,ll,rr]=hi;
    quad([a,y,r],[b,y,r],[b,lo,r],[a,lo,r],paint,z0);
    quad([b,y,l],[a,y,l],[a,lo,l],[b,lo,l],tone(paint,-7),z0);
    quad([a,y,l],[a,y,r],[a,lo,r],[a,lo,l],tone(paint,-4),z0);
    quad([b,y,r],[b,y,l],[b,lo,l],[b,lo,r],tone(paint,-3),z0);
    quad([a,lo,r],[b,lo,r],[bb,Y,rr],[aa,Y,rr],tone(paint,6),z0);
    quad([b,lo,l],[a,lo,l],[aa,Y,ll],[bb,Y,ll],tone(paint,3),z0);
    quad([a,lo,l],[a,lo,r],[aa,Y,rr],[aa,Y,ll],tone(paint,4),z0);
    quad([b,lo,r],[b,lo,l],[bb,Y,ll],[bb,Y,rr],tone(paint,4),z0);
    quad([aa,Y,ll],[aa,Y,rr],[bb,Y,rr],[bb,Y,ll],tone(paint,8),z0);
    quad([a,y,r],[a,y,l],[b,y,l],[b,y,r],tone(paint,-9),z0);
  }
  // Extrusions are real authored shallow forms, with facets and carved side
  // walls. Flat photos, copied silhouettes, and billboard people are not used.
  function carving(points,v,d,c,side){
    const q=(u,y,b)=>[u,y,b];
    const order=T.triangulate(points.flat(),[],2);
    const tip=pos.length/3;
    for(const p of points)add(q(...p,v+d),c);
    for(let i=0;i<order.length;i+=3){
      const [a,b,c]=order.slice(i,i+3),[u,y]=points[a],[x,h]=points[b],[k,l]=points[c];
      if((x-u)*(l-y)>(h-y)*(k-u))tri.push(tip+a,tip+b,tip+c);
      else tri.push(tip+a,tip+c,tip+b);
    }
    let winding=0;
    for(let k=0;k<points.length;k++){const [a,b]=points[k],[x,y]=points[(k+1)%points.length];winding+=a*y-x*b;}
    for(let k=0;k<points.length;k++){
      const a=points[k],b=points[(k+1)%points.length];
      if(winding>0)quad(q(...a,v),q(...b,v),q(...b,v+d),q(...a,v+d),side);
      else quad(q(...b,v),q(...a,v),q(...a,v+d),q(...b,v+d),side);
    }
  }
  // Smooth elliptic sections: flat plinth, fitted shoulder/neck, cap and brim.
  // This hand-built statue is illustrative and its features are not a portrait scan.
  function volume(u,v,rows,segments,c){
    const G=ground(...project(u,v))-height,i=pos.length/3;
    for(const [y,r,s,forward=0] of rows)for(let k=0;k<segments;k++){
      const a=k*Math.PI*2/segments;
      add([u+r*Math.sin(a),y,v+forward+s*Math.cos(a)],c,G);
    }
    for(let j=1;j<rows.length;j++)for(let k=0;k<segments;k++){
      const n=(k+1)%segments,a=i+segments*(j-1)+k,b=i+segments*(j-1)+n;
      tri.push(a,b,b+segments,a,b+segments,a+segments);
    }
    const y=rows[0][0],[Y,,,f=0]=rows.at(-1),bot=add([u,y,v+(rows[0][3]??0)],tone(c,-5),G),
      top=add([u,Y,v+f],tone(c,5),G),end=i+(rows.length-1)*segments;
    for(let k=0;k<segments;k++){const n=(k+1)%segments;tri.push(bot,i+n,i+k,top,end+k,end+n);}
  }
  function finish(){
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(tri);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  return {quad,front,block,chamferedPlate,carving,volume,finish};
}
function frontMouldings(g,roof){
  for(let i=0;i<24;i++){
    const a=mix(-10.3,10.3,i/24),b=mix(-10.3,10.3,(i+1)/24);
    for(const [lo,hi,near,paint] of [
      [3.711,3.765,.012,stone.bead],[3.778,4.876,.004,stone.plaster],
      [4.875,4.921,.035,stone.line],[4.921,4.958,.051,stone.top]
    ]){
      const av=roof(a)+near,bv=roof(b)+near;
      const tint=tone(paint,((i*13)%9)-4);
      g.quad([a,lo,av],[b,lo,bv],[b,hi,bv],[a,hi,av],tint);
    }
    // Original curved edge, independently limited to the original plan.
    g.quad([a,4.958,roof(a)-.023],[a,4.958,roof(a)+.051],
      [b,4.958,roof(b)+.051],[b,4.958,roof(b)-.023],stone.top);
  }
  // A low flat return on the photographed right side. No new wall opening,
  // outer overhang or porch floor is implied beyond the existing map outline.
  g.block(9.58,2.54,3.49,3.66,1.36,2.03,stone.bead);
  g.block(9.58,2.56,3.655,3.712,1.36,2.03,stone.plaster);
}
function ceilingTiles(g,roof){
  for(let col=0;col<24;col++){
    const u=mix(-10.3,10.3,col/24),U=mix(-10.3,10.3,(col+1)/24);
    g.quad([u,3.708,1.535],[U,3.708,1.535],[U,3.708,roof(U)-.013],[u,3.708,roof(u)-.013],stone.grout);
    for(let row=0;row<8;row++){
      const p=1.55+row*.74,q=p+.725;
      const a=u+.009,b=U-.009,r=Math.min(q,roof(a)-.025),s=Math.min(q,roof(b)-.025);
      if(r<=p+.024||s<=p+.024)continue;
      g.quad([a,3.702,p],[b,3.702,p],[b,3.702,s],[a,3.702,r],tone(stone.ceiling,((row*17+col*7)%13)-6));
    }
  }
}
function backdrop(g){
  // The shaded original facade is a continuous solid. The few glazed/stone
  // recesses here remain flush render details, not additional playable doors.
  g.front(-10.22,10.22,.495,3.706,1.534,stone.wallJoint);
  for(let row=0;row<14;row++){
    const y=.504+row*.224,hi=y+.209;
    const split=[-10.22,-5.2+(row%3-1)*.25,.56+(row%2)*.36,5.82-(row%3)*.27,10.22];
    for(let i=1;i<split.length;i++)g.front(split[i-1]+.009,split[i]-.009,y,hi,1.539,tone(stone.wall,(row*7+i*5)%12-7));
  }
  for(const u of [-9.48,-6.36,-3.28,3.28,6.36,9.48])g.block(u,1.558,.493,3.702,.22,.12,stone.jamb);
  {
    const u=9.75;
    g.block(u,1.61,.60,3.18,.68,.092,stone.glassFrame);
    g.front(u-.295,u+.295,.69,3.11,1.663,stone.glass);
    g.front(u-.293,u+.293,1.80,1.84,1.665,stone.glassTint);
    g.front(u-.014,u+.014,.70,3.11,1.666,stone.glassFrame);
  }
}
function reliefFigure(g,u,y,s,lean,v,style){
  const c=tone(stone.relief,style);
  const parts=[
    [[-.23,.090],[-.19,.50],[-.34,.37],[-.41,.42],[-.25,.65],[-.16,.72],
      [.12,.73],[.30,.63],[.42,.42],[.30,.37],[.19,.53],[.22,.100],[.08,.05],[.010,.32],[-.055,.045]],
    Array.from({length:12},(_,j)=>{const a=j*Math.PI/6;return [.08*Math.cos(a),.83+.124*Math.sin(a)];}),
    [[-.24,.59],[-.20,.635],[.05,.56],[.28,.46],[.24,.43],[-.03,.525]]
  ];
  for(let i=0;i<parts.length;i++)g.carving(parts[i].map(([a,b])=>[u+s*(a+lean*b),y+s*b]),v+i*.010,i===1?.073:.052,tone(c,i*3),stone.reliefSide);
}
function fitReliefGroup(parts,u,y,w,h){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const [outline] of parts)for(const [x,Y] of outline){
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,Y);y1=Math.max(y1,Y);
  }
  // Fit the complete relief silhouette (including hands and folds), not just
  // the figure centers or nominal width. Keep its volume and aspect ratio;
  // the high inset leaves the lowest band for the carved foreground motifs.
  const horizontal=.076,top=y+h-.18,floor=y+.322;
  const scale=Math.min(1.13,(w-2*horizontal)/(x1-x0),(top-floor)/(y1-y0));
  return ([x,Y])=>[u+(x-(x0+x1)*.5)*scale,top+(Y-y1)*scale];
}
function reliefPanels(g){
  // Five visible separate rectangles in the oblique reference, not one bronze
  // strip. Composition of individual figures is intentionally approximate.
  for(const [i,[u,w,h]] of [[-7.22,1.63,1.89],[-3.64,1.63,1.97],[0,1.66,1.92],[3.64,1.68,1.93],[7.22,1.70,1.94]].entries()){
    const y=1.02+(i%3)*.043;
    g.block(u,1.628,y,y+h,w,.119,tone(stone.panelEdge,i%3*3));
    g.front(u-w*.5+.038,u+w*.5-.038,y+.042,y+h-.042,1.694,tone(stone.panel,(i*5)%9-3));
    const parts=[],collect={carving:(...args)=>parts.push(args)};
    for(let k=0;k<3;k++){
      const n=i*3+k;
      reliefFigure(collect,u+(k-1)*w*.205,y+.20+(n%3)*.09,.83+(n%4)*.086,(n%3-1)*.12,1.695,(n%4)*3-4);
    }
    const fit=fitReliefGroup(parts,u,y,w,h);
    for(const [outline,...depthAndFinish] of parts)g.carving(outline.map(fit),...depthAndFinish);
    for(let j=0;j<2;j++){
      const a=u-w*.39,b=u+w*.40,l=y+.16+j*.108;
      g.carving([[a,l],[a+w*.24,l+.047],[a+w*.52,l+.015],[b,l+.074],[b,l+.028],[a+w*.52,l-.027],[a+w*.24,l+.008],[a,l-.020]],
        1.698,.027,tone(stone.relief,-(j*6)),stone.reliefSide);
    }
  }
}
function statue(g){
  const {u,v}=xiyouPedestal;
  g.block(u,v,.49,.578,1.04,.86,stone.baseEdge,true);
  g.block(u,v,.578,1.60,.995,.835,stone.base,true);
  g.chamferedPlate(u,v,1.594,1.71,1.085,.894,.039,stone.baseEdge);
  g.volume(u,v,[[1.65,.395,.235],[1.72,.465,.258],[1.86,.50,.255],[1.955,.488,.247],
    [2.019,.435,.221],[2.092,.325,.186],[2.16,.207,.157],[2.22,.123,.133]],26,stone.bust);
  g.volume(u,v,[[2.105,.12,.125,.016],[2.195,.12,.119,.024],[2.28,.114,.117,.021]],22,stone.bustEdge);
  g.volume(u,v,[[2.217,.079,.091,.033],[2.26,.124,.130,.030],[2.35,.151,.140,.021],[2.45,.158,.146,.013],[2.55,.154,.139,.008],[2.61,.13,.118,.004]],28,stone.bust);
  g.volume(u,v,[[2.531,.170,.151,.019],[2.571,.174,.153,.021],[2.598,.185,.157,.024],
    [2.628,.210,.170,.019],[2.682,.199,.165,.003],[2.716,.168,.140,-.008],[2.733,.123,.114,-.009]],26,stone.cap);
  g.volume(u,v,[[2.53,.143,.117,.098],[2.546,.167,.142,.109],[2.562,.180,.147,.100],[2.578,.174,.136,.077]],22,stone.bustEdge);
  g.volume(u,v,[[2.329,.021,.022,.140],[2.356,.028,.028,.153],[2.392,.017,.023,.146]],14,stone.bust);
  // Shallow collar folds, not painted clothing or a removable photo-event scarf.
  for(const s of [-1,1]){
    g.carving([[u+s*.030,1.955],[u+s*.019,2.071],[u+s*.128,2.174],[u+s*.192,2.087],[u+s*.089,2.026]],
      v+.184,.026,stone.bustEdge,stone.bust);
  }
}
function stepFaces(g){
  // Lines are added over the original three risers only. The existing apron,
  // stair tops and old movement ramp are not re-registered or resized.
  for(const [v,lo,hi,r] of [[9.48,.078,.16,1],[9.10,.16,.32,2],[8.72,.32,.49,3]]){
    for(let i=0;i<20;i++){
      const a=mix(-10.85,10.65,i/20),b=mix(-10.85,10.65,(i+1)/20);
      g.front(a,b,lo,hi,v+.008,tone(stone.stepShade,((i*13+r*7)%11)-4));
      g.front(a+.008,b-.008,lo+.014,hi-.016,v+.013,tone(stone.step,((i*11+r*3)%13)-6));
      g.front(a,b,hi-.019,hi,v+.018,stone.stepShade);
    }
  }
}
function middleStepFaces(g){
  const {halfWidth,treads}=xiyouShortStep,first=treads[0],last=treads.at(-1);
  // Do not lay a coplanar duplicate over the existing treads. Their original
  // materials and faces remain unchanged outside the small projection.
  for(const [row,{top,to,oldFront,below}] of treads.entries()){
    for(let i=0;i<3;i++){
      const a=mix(-halfWidth,halfWidth,i/3),b=mix(-halfWidth,halfWidth,(i+1)/3);
      g.quad([a,top,oldFront],[a,top,to],[b,top,to],[b,top,oldFront],tone(stone.step,(i*5+row*3)%8));
      g.front(a,b,below,top-.018,to,tone(stone.step,(i*7+row*3)%8-7));
      g.front(a,b,top-.018,top,to,stone.stepShade);
    }
  }
  const cuts=[first.from,last.to,...treads.flatMap(t=>[t.oldFront,t.to])].sort((a,b)=>a-b);
  for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],b=cuts[i];if(b-a<1e-7)continue;
    const q=(a+b)*.5,tread=xiyouShortStepAt(0,q),old=treads.find(t=>q<=t.oldFront)?.top??last.below;
    if(!tread||tread.top<=old)continue;
    const {top}=tread,u=halfWidth;
    g.quad([-u,old,a],[-u,old,b],[-u,top,b],[-u,top,a],stone.stepShade);
    g.quad([u,old,b],[u,old,a],[u,top,a],[u,top,b],stone.step);
  }
}
export function xiyouFacadeStone(T,geometry,project,ground,roof){
  const g=makeDetailMesh(T,geometry,project,ground);
  frontMouldings(g,roof);ceilingTiles(g,roof);backdrop(g);reliefPanels(g);statue(g);stepFaces(g);middleStepFaces(g);
  for(const u of xiyouColumns){
    const v=roof(u)-.62;
    g.block(u,v,.485,.545,.92,.92,stone.base,true);
    g.block(u,v,.545,.608,.81,.81,stone.baseEdge,true);
    g.volume(u,v,[[.601,.389,.389],[.638,.385,.385],[.669,.374,.374]],16,stone.plaster);
    g.volume(u,v,[[3.408,.332,.332],[3.489,.336,.336],[3.549,.354,.354],[3.618,.414,.414]],18,stone.plaster);
    g.block(u,v,3.608,3.716,1.02,.92,stone.plaster,true);
  }
  g.finish();
  return geometry;
}

export function xiyouFacadeSign(T,project,ground,roof,makeCanvas=()=>document.createElement('canvas')){
  const text='盛习友纪念馆';
  const canvas=makeCanvas();canvas.width=768;canvas.height=112;
  const c=canvas.getContext('2d');
  c.textAlign='center';c.textBaseline='middle';
  c.font='bold 82px KaiTi, "Noto Serif CJK SC", serif';
  for(let i=0;i<text.length;i++){
    const x=128*(i+.5);
    c.fillStyle='#5b5b52';c.fillText(text[i],x+2,60);
    c.fillStyle='#1f2526';c.fillText(text[i],x,56);
  }
  const atlas=new T.CanvasTexture(canvas);atlas.colorSpace=T.SRGBColorSpace;
  const geometry=new T.BufferGeometry(),pos=[],uv=[],indices=[];
  for(let i=0;i<=24;i++){
    const u=mix(-5.325,5.325,i/24),[x,z]=project(u,roof(u)+.025),y=ground(x,z);
    pos.push(x,y+3.805,z,x,y+4.832,z);uv.push(i/24,0,i/24,1);
    if(i){const k=i*2-2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const sign=new T.Mesh(geometry,new T.MeshBasicMaterial({map:atlas,transparent:true,alphaTest:.27}));
  sign.name='盛习友纪念馆 · 六字馆名';
  return sign;
}
