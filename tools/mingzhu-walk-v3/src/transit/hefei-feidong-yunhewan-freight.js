// One game-only container train on the surveyed freight track at Yunhewan.
// The western tunnel/turnout and the nearby EMU running line are not used.
const track='1534643104',name='肥东联络线',parallel='1534643102',emu='1534643105';
const surveyed=[[12469.7,-11630.8],[12540.2,-11649],[12810.6,-11724.8],[12854.8,-11736.8],[13312.9,-11860.8]];
const start=520,end=850,cars=4,spacing=19.78,centerOffset=8+1.5*spacing;
const west=583,east=787,stop=4,run=42,period=2*(stop+run);
const pin=(v)=>Math.max(0,Math.min(1,v));
const blend=u=>u*u*u*(10+u*(-15+6*u));
const ease=u=>u<=.5?blend(u):1-blend(1-u);
function gap2(a,b,c){
 const x=c[0]-b[0],z=c[1]-b[1],t=pin(((a[0]-b[0])*x+(a[1]-b[1])*z)/(x*x+z*z||1));
 return (a[0]-b[0]-t*x)**2+(a[1]-b[1]-t*z)**2;
}
const side=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function segmentGap2(a,b,c,d){
 if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)return 0;
 return Math.min(gap2(a,c,d),gap2(b,c,d),gap2(c,a,b),gap2(d,a,b));
}

// Geometry-only helpers for the surveyed, level freight chords. The
// observer rule still belongs to the actual renderer pass below.
export {gap2 as pointRailDistanceSq,segmentGap2 as railSegmentsDistanceSq};
export function straightRailOutside(path,start,end){
 const a=path.point(start),b=path.point(end);
 const h=(end-start)/8,alongX=(b[0]-a[0])/(end-start),alongZ=(b[1]-a[1])/(end-start);
 const y0=Math.min(a[2],b[2])-1,y1=Math.max(a[2],b[2])+7;
 const sweep=Array.from({length:8},(_,i)=>path.point(start+(i+.5)*h));
 function outsideWithMargin(a,b,c,d){
  const scale=Math.hypot(a,b,c);
  // Padded across the real track and slightly overlapping at the ends.
  return {a,c,d:b*(b>=0?y0:y1)+d-2*scale-
   Math.abs(a*alongX+c*alongZ)*(h/2+.03)-3*Math.abs(a*alongZ-c*alongX),valid:Number.isFinite(scale)&&scale>0};
 }
 const excludes=(plane,x,z)=>plane.valid&&(plane.a*x+plane.c*z+plane.d)>0;
 return camera=>{
   if(camera?.isPerspectiveCamera!==true||camera.isArrayCamera||camera.reversedDepth)return false;
   const p=camera.projectionMatrix?.elements,m=camera.matrixWorldInverse?.elements;
   if(!p||!m||!Number.isFinite(p[0])||!Number.isFinite(p[8])||!(p[0]>0)||
    p[3]!==0||p[4]!==0||p[7]!==0||p[11]!==-1||p[12]!==0||p[15]!==0||
    m[3]!==0||m[7]!==0||m[11]!==0||m[15]!==1)return false;
   // Camera-space +Z is behind; clip X = p[0]*X + p[8]*Z and w = -Z.
   // Test each complete padded prism against one plane, before dividing by
   // w. Every part must miss the view, even with a 2 m guard per plane.
   const eye=outsideWithMargin(m[2],m[6],m[10],m[14]);
   const a=p[0],l=p[8]-1,r=p[8]+1;
   const left=outsideWithMargin(-a*m[0]-l*m[2],-a*m[4]-l*m[6],-a*m[8]-l*m[10],-a*m[12]-l*m[14]);
   const right=outsideWithMargin(a*m[0]+r*m[2],a*m[4]+r*m[6],a*m[8]+r*m[10],a*m[12]+r*m[14]);
   return sweep.every(([x,z])=>excludes(eye,x,z)||excludes(left,x,z)||excludes(right,x,z));
 };
}

export function feidongYunhewanFreight(data,regional,linePose,ground){
 const rail=data?.rail,types=regional?.trackTypes;
 if(!Array.isArray(rail)||!types||!Array.isArray(regional?.stations))return null;
 const i=rail.findIndex(row=>row[0]===track),j=rail.findIndex(row=>row[0]===parallel),k=rail.findIndex(row=>row[0]===emu);
 const row=rail[i],points=row?.[3];
 if(row?.[1]!==name||row[2]!==0||types[i]!=='f'||types[j]!=='f'||types[k]!=='e'||
  rail[j]?.[1]!==name||!Array.isArray(points)||points.length!==surveyed.length||
  !points.every(([x,z,y],m)=>x===surveyed[m][0]&&z===surveyed[m][1]&&y===0))return null;
 const absolute=points.map(([x,z,y])=>[x,z,y+ground(x,z)]);
 if(absolute.some(p=>!Number.isFinite(p[2])))return null;
 const p=absolute.at(-2),q=absolute.at(-1),path=linePose(absolute),chord=Math.hypot(q[0]-p[0],q[1]-p[1]);
 // Same ground interpolation and source-segment midpoint as the built rail;
 // the vehicle block does not reach either end or any turnout of this chord.
 if(path.length-chord>=start||end>=path.length||Math.abs(p[2]-q[2])>.009)return null;
 const a=path.point(start),b=path.point(end),x0=Math.min(a[0],b[0]),z0=Math.min(a[1],b[1]),
  x1=Math.max(a[0],b[0]),z1=Math.max(a[1],b[1]);
 function close(rows,clear){
  for(let i=1;i<rows.length;i++){
   const u=rows[i-1],v=rows[i];
   if(Math.max(u[0],v[0])<x0-clear||Math.min(u[0],v[0])>x1+clear||
    Math.max(u[1],v[1])<z0-clear||Math.min(u[1],v[1])>z1+clear)continue;
   if(segmentGap2(a,b,u,v)<clear*clear)return true;
  }
  return false;
 }
 // Next track is about 5 m away: check against the entire swept block.
 // 4.60 m covers the 1.66 m train half-width and adjacent 2.21 m masts
 // with space left for their cross-section and margin. Live routes are wider.
 if(rail.some(([id,,,pts])=>id!==track&&close(pts,4.60))||data.train.some(([,pts])=>close(pts,7))||
  data.decks.some(([,,,w,,pts])=>close(pts,w/2+3.2))||data.piers.some(p=>gap2(p,a,b)<3.4**2))return null;
 for(const station of regional.stations)for(const key of station.path??[]){
  const pts=rail[Math.abs(key)-1]?.[3];if(!pts||close(pts,7))return null;
 }
 // Wheel bottoms are at -0.02 m in the stock frame; rail heads are +0.21 m.
 path.carAt=d=>{const pose=path.at(d,8);pose.y+=.23;return pose;};
 return {path,track,cars,railTile:[(p[0]+q[0])/2,(p[1]+q[1])/2],period,stockId:'云河湾 · 肥东联络线',
  nearby(x,z,r){return x>=x0-r&&x<=x1+r&&z>=z0-r&&z<=z1+r&&gap2([x,z],a,b)<=r*r;},
  outside:straightRailOutside(path,start,end),
  stateAt(time){
   const t=((time%period)+period)%period;
   const fraction=t<stop?0:t<stop+run?ease((t-stop)/run):t<2*stop+run?1:1-ease((t-2*stop-run)/run);
   return {d:west+(east-west)*fraction+centerOffset,reverse:t<stop/2||t>=run+1.5*stop};
  }
 };
}

// Wait for the actual world pass before allocating a never-seen train. This
// keeps Three's mesh/texture construction (including its UUID draws) out of a
// truly invisible arrival. Once onscreen, the existing continuous train takes
// over; there is no per-camera hiding or clock for an existing train.
export function feidongFirstView(T,world,parent,outside,show){
 const noop=T.Object3D.prototype.onBeforeRender,identity=new T.Matrix4();
 let armed,own,sample;
 function stop(){
  if(armed&&world.onBeforeRender===armed){
   if(own)world.onBeforeRender=noop;else delete world.onBeforeRender;
  }
  armed=null;sample=null;
 }
 return {stop,defer(phase){
  if(world.isScene!==true||typeof noop!=='function')return false;
  if(armed&&world.onBeforeRender===armed){sample=phase;return true;}
  if(armed)stop();
  // Never replace a caller-supplied real hook. The transport builds at its
  // original update point if there is anything nonstandard on the scene.
  if(world.onBeforeRender!==noop)return false;
  own=Object.hasOwn(world,'onBeforeRender');sample=phase;
  armed=function(renderer,scene,camera,target){
   const result=noop.apply(this,arguments);
   if(scene!==world||!sample)return result;
   const ordinary=renderer?.isWebGLRenderer===true&&renderer.shadowMap?.enabled===false&&
    renderer.xr?.enabled===false&&renderer.xr.isPresenting===false&&
    (target===null||target?.mzDisplay===true)&&renderer.getRenderTarget?.()===target&&
    parent.matrixWorld.equals(identity);
   if(ordinary&&outside(camera))return result;
   const next=sample;
   stop();show(next);
   return result;
  };
  world.onBeforeRender=armed;
  return true;
 }};
}

export function prepareFeidongYunhewanStock(ctx,stock){
 return prepareSurveyedFreightStock(ctx,stock,{
  variant:'HX 1 箱车',title:'肥东联络线 · 云河湾集装箱货列',railWay:track,tailName:'云河湾货列 · 端部标灯'
 });
}
export function prepareSurveyedFreightStock({T,materials},stock,{variant,title,railWay,tailName}){
 const {root}=stock,[engine,...wagons]=root.children;
 if(stock.kind!=='freight'||stock.spacing!==spacing||root.userData.variant!==variant||
  wagons.length!==cars-1||!engine.getObjectByName('双端司机室 · HX 1'))return null;
 const L=spacing-.56,roof=[],lights=[],pose=new T.Matrix4(),color=new T.Color();
 const near=(a,b)=>Math.abs(a-b)<.001;
 for(const mesh of engine.children){
  const box=mesh.geometry===materials.unit;
  if(!mesh.isInstancedMesh||mesh.material!==materials.shape||(!box&&mesh.geometry!==materials.round))continue;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,pose);
   const e=pose.elements,x=Math.abs(e[12]),y=e[13],z=e[14]+8,side=Math.sign(z),u=Math.abs(z);
   const shoe=box&&near(x,0)&&near(y,5.802)&&near(u,L*.286);
   const arm=!box&&near(x,.54)&&near(u,L*.286-.945)&&(near(y,4.705)||near(y,5.415));
   if(shoe||arm)roof.push({mesh,i,shoe,side});
   const main=!box&&near(x,1.11)&&near(u,L/2+.106)&&(near(y,1.96)||near(y,2.25));
   const upper=!box&&near(x,.213)&&near(u,L/2-1.58)&&near(y,3.962);
   if(main||upper)lights.push({mesh,i,ahead:side>0,white:y>2});
  }
 }
 if(roof.length!==10||lights.length!==12||[-1,1].some(s=>roof.filter(p=>p.shoe&&p.side===s).length!==1))return null;
 // Refit only this locomotive's two shoes/eight rods under the existing
 // wire and hanger. The original wheel, body and scenery meshes are untouched.
 const pivot=4.36,ratio=(5.574-pivot)/(5.8415-pivot),fit=new T.Matrix4().makeScale(1,ratio,1);
 fit.elements[13]=pivot*(1-ratio);
 for(const {mesh,i} of roof){mesh.getMatrixAt(i,pose);mesh.setMatrixAt(i,pose.premultiply(fit));}
 for(const mesh of new Set(roof.map(p=>p.mesh))){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.computeBoundingBox();}
 const tail=new T.InstancedMesh(materials.unit,materials.shape,4);
 tail.name=tailName;
 for(let i=0;i<4;i++)tail.setMatrixAt(i,pose.makeScale(.214,.112,.052)
  .setPosition(i%2?1.073:-1.073,i<2?1.55:1.81,-8-L/2-.096));
 tail.computeBoundingSphere();tail.computeBoundingBox();wagons.at(-1).add(tail);
 root.name=title;root.userData.railWay=railWay;
 const blank=0x34373a,white=0xfff5c2,red=0xe4503e,lightBatches=new Set(lights.map(p=>p.mesh));
 let last;
 return reverse=>{
  if(last===reverse)return;last=reverse;
  for(const entry of lights){
   const {mesh,i,ahead,white:beam}=entry;
   mesh.setColorAt(i,color.setHex(ahead&&beam!==reverse?(beam?white:red):blank));
  }
  for(const mesh of lightBatches)mesh.instanceColor.needsUpdate=true;
  for(let i=0;i<4;i++)tail.setColorAt(i,color.setHex(i<2?(reverse?blank:red):(reverse?white:blank)));
  tail.instanceColor.needsUpdate=true;
 };
}
