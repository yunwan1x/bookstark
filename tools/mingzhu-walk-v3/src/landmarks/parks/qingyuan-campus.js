import {chooseTree} from '../../environment/trees.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {ringMesh,shoreMaterial} from '../swan/swan-lake.js';
import {insideRing,qingyuanPondLevel,qingyuanWater,trackCentre} from './qingyuan-terrain.js';
import {stadiumScene,campusRun} from '../campus-track.js';

const [trackX,trackZ]=trackCentre;
const south=[-3399.0,2158.8,.84];
const geeseBench=[-4211,1114];
const geeseSeat=Object.freeze({x:geeseBench[0],z:geeseBench[1],yaw:0,
  stand:Object.freeze([geeseBench[0],geeseBench[1]+.92])});
const labelFor=(g,w,h,title,fill='#bda16a')=>{
  g.clearRect(0,0,w,h);g.fillStyle='#3d4b43';g.fillRect(0,0,w,h);g.fillStyle=fill;
  g.font='650 '+Math.round(h*.59)+'px "Noto Sans CJK SC", sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(title,w*.5,h*.54,w*.94);
};
const rnd=n=>{const x=Math.sin(n*12.9898+3.572)*43758.5453;return x-Math.floor(x);};
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const rot=(x,z,yaw,u,v)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*v,z-Math.sin(yaw)*u+Math.cos(yaw)*v];
const bearings=[-.60,2.48,-.72];
const directions=['翡翠湖郡 · 翡翠路东侧','紫云路南侧 · 三联学院','安徽大学磬苑校区 · 南门'];
const exitKeys=['qingyuanExit1','qingyuanExit2','qingyuanExit3'];
export const qingyuanMetro={
  name:'安大磬苑校区',surface:exitKeys[2],keys:exitKeys,
  exits:exitKeys.map((key,i)=>({
    key,label:String(i+1),destination:directions[i],
    hint:i===2?'步行前往校园南门':i===1?'无障碍电梯 · 紫云路南侧':'翡翠路与紫云路北侧',
    detail:'出口已选为 '+(i+1)+' 口，沿站厅通道到地面即可出站。',
  })),
};

function groundMesh(T,root,ring,height,material,name,period=4.1){
  const geo=ringMesh(T,ring,[],height),p=geo.attributes.position,uv=[];
  for(let i=0;i<p.count;i++)uv.push(p.getX(i)/period,p.getZ(i)/period);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const mesh=new T.Mesh(geo,material);mesh.receiveShadow=true;mesh.name=name;root.add(mesh);return mesh;
}

function walks(T,root,paths,K,material){
  const p=[],uv=[],indices=[];
  for(const [,width,path] of paths){
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[X,Z]=path[i],d=length(path[i-1],path[i]);
      if(d<.03)continue;
      const dx=(Z-z)*width*.49/d,dz=(x-X)*width*.49/d,sections=Math.ceil(d/4.2),start=p.length/3;
      for(let j=0;j<=sections;j++)for(const side of [-1,1]){
        const xx=x+(X-x)*j/sections+side*dx,zz=z+(Z-z)*j/sections+side*dz;
        p.push(xx,K(xx,zz)+.087,zz);uv.push(xx/3.4,zz/3.4);
        if(j<sections&&side===-1){const a=start+j*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,material);mesh.name='安徽大学 · 校园步道';mesh.receiveShadow=true;root.add(mesh);
}

function pond(T,root,data,K,mapFill){
  const time={value:0},dark={value:0};
  const mat=new T.ShaderMaterial({uniforms:{time,dark},side:T.DoubleSide,
    vertexShader:`varying vec3 p;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;uniform float time,dark;
      void main(){
        vec3 view=normalize(cameraPosition-p);
        float f=pow(1.-max(0.,view.y),3.);
        float a=sin(dot(p.xz,vec2(.92,.61))+time*1.15+sin(p.x*.21)*.63)*.015;
        float b=sin(dot(p.xz,vec2(-.46,1.22))-time*.82)*.011;
        vec3 col=mix(vec3(.063,.173,.159),vec3(.27,.41,.45),f);
        col=mix(col,vec3(.023,.051,.044),dark*.85)+vec3(.62,.82,.67)*(a+b);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`});
  for(const [id,ring] of Object.entries(data)){
    const mesh=groundMesh(T,root,ring,()=>qingyuanPondLevel(id),mat,id==='486300630'?'安大鹅池':'磬苑 · 校园水景');
    mesh.renderOrder=2;mapFill('lake-water',ring,[]);
  }
  return (t,n)=>{time.value=t;dark.value=n;};
}

// The photograph confirms this sort of rail, not which shore it was on.
// Dress only an already paved south-bank segment, leaving the original walk,
// old bench approach and both ends alone.
export function qingyuanGeeseRail(kit,paths,K){
  const a=[-4212.2,1095],b=[-4203.7,1099.6],pavement=2.7;
  const same=(u,v)=>u[0]===v[0]&&u[1]===v[1];
  let matches=0;
  for(const [,width,path] of paths)if(width===pavement)for(let i=1;i<path.length;i++){
    const u=path[i-1],v=path[i];
    if((same(u,a)&&same(v,b))||(same(u,b)&&same(v,a)))matches++;
  }
  if(matches!==1)return false;

  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  const yaw=Math.atan2(-dz,dx),bank=pavement*.49+.60;
  const at=(f,w=bank)=>[a[0]+dx*f+dz/length*w,a[1]+dz*f-dx/length*w];
  const from=.14,to=.86,count=4,bay=length*(to-from)/count;
  // Check the whole short footprint before registering anything, including
  // the two end posts' outer edges. Never create rails on a changed wet bank.
  const apron=.10/length;
  for(let i=0;i<=40;i++){
    const f=from-apron+(to-from+2*apron)*i/40;
    for(const w of [bank-.10,bank,bank+.10]){
      const p=at(f,w);
      if(qingyuanWater(...p)||!Number.isFinite(K(...p)))return false;
    }
  }
  const posts=Array.from({length:count+1},(_,i)=>at(from+(to-from)*i/count));
  const datum=Math.min(...posts.map(p=>K(...p)));
  function timber([x,z],bottom,width,height,depth,color){
    kit.box(x,bottom+height*.5,z,width,height,depth,color,yaw);
    kit.solid(x,z,width*.5,depth*.5,height,bottom,yaw);
  }
  for(const p of posts)timber(p,-.035,.20,1.145,.20,'#624a39');
  for(let i=0;i<count;i++){
    const here=at(from+(to-from)*(i+.5)/count);
    const base=datum-K(...here);
    timber(here,base+.42,bay,.129,.111,'#604937');
    timber(here,base+.82,bay,.137,.121,'#6c513c');
  }
  return true;
}

function swans(T,materials,root){
  const y=qingyuanPondLevel('486300630'),black='#303536',beak='#ad4c42';
  const birds=Array.from({length:4},(_,i)=>{
    const group=new T.Group();group.name='磬苑鹅池 · 黑天鹅';root.add(group);
    const kit=landmarkKit(T,materials,group,()=>0);
    kit.ball(0,.16,-.12,.79,.38,1.09,black);
    for(const side of [-1,1]){
      kit.ball(side*.23,.227,-.18,.43,.32,.84,'#363b3a',-.11*side,.06);
      kit.ball(side*.24,.195,-.41,.29,.16,.31,'#484c49');
    }
    const neck=[[0,.16,.27],[0,.36,.41],[0,.64,.49],[0,.83,.47],[0,.90,.54],[0,.87,.66]];
    for(let n=1;n<neck.length;n++){
      kit.rod(...neck[n-1],...neck[n],.13-n*.008,black);
      kit.ball(...neck[n],.13-n*.007,.14-n*.008,.13-n*.006,black);
    }
    kit.ball(0,.87,.70,.145,.127,.204,black);
    kit.ball(0,.837,.845,.097,.068,.211,beak);
    kit.box(0,.843,.929,.089,.039,.035,'#e7dcca');
    kit.finish();
    return {group,i};
  });
  return (x,z,time,overview)=>{
    const visible=!overview&&Math.hypot(x+4203,z-1071)<103;
    for(const {group,i} of birds){
      group.visible=visible;
      if(!visible)continue;
      const a=time*.041+i*.24,rx=18.2+i*.70,rz=11.2-i*.41;
      group.position.set(-4203+rx*Math.cos(a),y+.031*Math.sin(time*2.8+i),1069+rz*Math.sin(a));
      group.rotation.set(.035*Math.sin(time*1.91+i),Math.atan2(-rx*Math.sin(a),rz*Math.cos(a)),
        .018*Math.sin(time*1.7+i),'YXZ');
    }
  };
}

function trees(kit,data){
  for(const [i,path] of [
    [[-4405,1322],[-4138,1314],[-3947,1303]],
    [[-4394,1395],[-4139,1406],[-3948,1401]],
    [[-3985,821],[-3967,1016],[-3936,1254]],
    [[-3549,2022],[-3458,2076],[-3421,2129]],
    [[-4082,582],[-4096,638],[-4093,751]],
    [[-3935,600],[-3921,705],[-3921,790]],
    [[-4256,1051],[-4263,1080],[-4220,1122],[-4161,1106]],
  ].entries()){
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j],d=length(a,b),count=Math.floor(d/12.2);
      for(let k=0;k<count;k++){
        const f=(k+.43)/count,x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f;
        const n=i*141+k*3+j*13,h=4.5+rnd(n)*3.4;
        if(insideRing(data.library,x,z)||qingyuanWater(x,z))continue;
        const species=['ginkgo','ginkgo','goldenrain','magnolia','plane','sweetgum'][i]??chooseTree('park',rnd(n+72));
        kit.tree(x,z,h+(i<2?1.35:.6),species,n);
      }
    }
  }
}

function shell(ctx,root,k,ring,K,height,gym=false,profile){
  const {T}=ctx;
  const count=ring.length-1,mean=ring.slice(0,-1).reduce(([x,z],[a,b])=>[x+a/count,z+b/count],[0,0]);
  const y=K(...mean),stone=gym?'#b4bbb4':'#d6d2c3',bright=gym?'#c9cfcc':'#e7e0cb';
  const seam=gym?'#9daaa9':'#a9aca1',glass=gym?'#839d9f':'#607d85';
  const roof=new T.MeshStandardMaterial({color:gym?0x9ca7a5:0xb8b4a3,roughness:.87,side:T.DoubleSide});
  groundMesh(T,root,ring,()=>y+height,roof,gym?'磬苑体育馆 · 屋面':'文典阁 · 屋面');
  for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1],[X,Z]=ring[i],l=Math.hypot(X-x,Z-z);
    if(l<.06)continue;
    const yaw=Math.atan2(x-X,z-Z)+Math.PI/2,bx=(x+X)/2,bz=(z+Z)/2;
    const base=Math.min(y,K(x,z),K(X,Z))-.48;
    const finish=profile?.(i);
    k.box(bx,(y+height+base)*.5,bz,l+.12,y+height-base,.42,finish?.wall??stone,yaw);
    k.box(bx,y+.59,bz,l+.09,1.18,.54,finish?.plinth??seam,yaw);
    if(!finish?.continuous)k.box(bx,y+height-.21,bz,l+.22,.43,.62,finish?.rim??bright,yaw);
    if(finish||l<1.25)continue;
    const n=Math.max(1,Math.round(l/(gym?4.4:2.7))),stories=gym?3:6;
    for(let level=0;level<stories;level++){
      const floor=y+1.15+(height-2.12)*(level+.5)/stories;
      k.box(bx,floor-(height-2.12)*.5/stories,bz,l+.04,.095,.50,seam,yaw);
      for(let j=0;j<n;j++){
        const f=(j+.5)/n,a=x+(X-x)*f,b=z+(Z-z)*f;
        k.box(a,floor,b,l/n*.73,gym?1.82:1.66,.49,glass,yaw);
        k.box(a,floor+.06,b,.038,gym?1.80:1.64,.54,'#c1c1ab',yaw);
      }
    }
  }
  if(gym)gymSouthWestJoints(k,ring,y,height);
}

// Local surface finish from the photographed southwest view. Keep the original
// shape, windows, story rails and all other facades; these are fine joints in
// the existing opaque wall, not a measured panel grid or changed structure.
function gymSouthWestJoints(k,ring,y,height){
  if(ring.length!==11||height!==19.4||!Number.isFinite(y)||
    ring[0][0]!==ring[10][0]||ring[0][1]!==ring[10][1])return;
  const area=ring.slice(1).reduce((a,[x,z],i)=>a+ring[i][0]*z-ring[i][1]*x,0);
  if(!(area>0))return;
  const panels=[7,8].map(i=>{
    const [x,z]=ring[i-1],[X,Z]=ring[i],dx=X-x,dz=Z-z,l=Math.hypot(dx,dz);
    if(!(l>1.25&&dz/l>-.92&&dz/l<-.82&&-dx/l>.42&&-dx/l<.58))return null;
    return {x:(x+X)*.5,z:(z+Z)*.5,l,yaw:Math.atan2(x-X,z-Z)+Math.PI/2};
  });
  if(panels.some(p=>!p))return; // a changed outline is not the photographed pair
  const story=(height-2.12)/3;
  for(const p of panels)for(let level=0;level<3;level++){
    // Divide only the existing clear opaque wall strips into equal thirds.
    // The old rail is .095 high; old pane and mullion heights and offset are
    // unchanged. Retain the same half-rail domain at the last story without
    // inventing a new rail, and stay inside the original plinth and rim.
    const railY=y+1.15+story*level,floor=y+1.15+story*(level+.5);
    const lower=Math.max(railY+.095*.5,y+1.18);
    const upper=Math.min(railY+story-.095*.5,y+height-.425);
    const paneBottom=floor-1.82*.5;
    const paneTop=Math.max(floor+1.82*.5,floor+.06+1.80*.5);
    if(!(paneBottom>lower&&upper>paneTop))return;
    for(const i of [1,2])k.box(p.x,lower+(paneBottom-lower)*i/3,p.z,p.l-.12,.035,.442,'#a5ada8',p.yaw);
    for(const i of [1,2])k.box(p.x,paneTop+(upper-paneTop)*i/3,p.z,p.l-.12,.035,.442,'#a5ada8',p.yaw);
  }
}

// Atlas edges on the east curtain and the original west octagon. These are
// exterior faces, not a new building footprint, entrance, or floor system.
const libraryBowStart=23,libraryBowEnd=71;
const libraryTowerCorners=[1,93,94,95,96,97,98,0,1];
const libraryWingHeight=21.35,towerWallDepth=.234;
const libraryWingDatum=(ring,K)=>{
  const count=ring.length-1;
  return K(...ring.slice(0,-1).reduce(([x,z],[a,b])=>[x+a/count,z+b/count],[0,0]));
};

function libraryTowerOutline(ring){
  const footprint=libraryTowerCorners.map(i=>ring[i]);
  const centre=footprint.slice(0,-1).reduce(([x,z],[a,b])=>[x+a/8,z+b/8],[0,0]);
  const [cx,cz]=centre;
  const inset=footprint.map(([x,z])=>[cx+(x-cx)*.986,cz+(z-cz)*.986]);
  return {footprint,inset,centre};
}

// The infill outline owns the actual lower west wall. Join its seven selected
// faces to the outer upper wall using paired horizontal edges. This data is
// appended to that existing facade batch: no extra mesh, collider or UUIDs.
export function wendiangeWestJoin(ring,K,west){
  if(!ring?.[98]||!west)return null;
  const {inset}=libraryTowerOutline(ring);
  const edgeNormals=inset.slice(1).map(([x,z],i)=>{
    const dx=x-inset[i][0],dz=z-inset[i][1],length=Math.hypot(dx,dz);
    return [-dz/length,dx/length];
  });
  const miter=inset.slice(0,-1).map(([x,z],i)=>{
    const a=edgeNormals[(i+7)%8],b=edgeNormals[i],scale=towerWallDepth*.5/(1+a[0]*b[0]+a[1]*b[1]);
    return [x+(a[0]+b[0])*scale,z+(a[1]+b[1])*scale];
  });
  miter.push(miter[0]);
  const floor=libraryWingDatum(ring,K),bottom=floor+west.height,top=floor+libraryWingHeight;
  const position=[],normal=[];
  const point=([x,z],y)=>[x,y,z];
  const delta=(a,b)=>a.map((v,i)=>b[i]-v);
  function outward([a,b,c],[d,e,f]){
    const n=[b*f-c*e,c*d-a*f,a*e-b*d],distance=Math.hypot(...n);
    return n.map(v=>v/distance);
  }
  for(let i=1;i<8;i++){
    const a=point(west.corners[i],bottom),b=point(west.corners[i+1],bottom);
    const c=point(miter[i],top),d=point(miter[i+1],top);
    const low=delta(a,b),high=delta(c,d),left=delta(a,c),right=delta(b,d);
    const n0=outward(low,left),n1=outward(low,right);
    const n2=outward(high,left),n3=outward(high,right);
    // The paired normals avoid a lighting seam on slightly non-parallel
    // quads; adjoining octagon faces retain their original hard fold.
    position.push(...a,...b,...c,...b,...d,...c);
    normal.push(...n0,...n1,...n2,...n1,...n3,...n2);
  }
  return [position,normal];
}
const bowedGlass={wall:'#8b9e9f',plinth:'#657374',rim:'#b3bdbb'};
const continuousTower={wall:'#989589',plinth:'#797b73',continuous:true};

function libraryEdge(k,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
  const yaw=Math.atan2(-dx,-dz)+Math.PI/2;
  const at=(f,depth)=>[a[0]+dx*f-dz/span*depth,a[1]+dz*f+dx/span*depth];
  const box=(f,offset,y,w,h,d,color)=>{
    const [x,z]=at(f,offset);
    k.box(x,y,z,w,h,d,color,yaw);
  };
  const band=(offset,y,h,d,color)=>box(.5,offset,y,span+.035,h,d,color);
  return {a,b,span,yaw,at,box,band};
}

function libraryEast(k,ring,y,doorZ){
  const arc=ring.slice(libraryBowStart,libraryBowEnd+1);
  const edges=arc.slice(1).map((b,i)=>libraryEdge(k,arc[i],b));
  const pane=['#899da1','#8d9fa2','#86999d','#8a9c9e'];
  let distance=0,nextMullion=.40;
  for(const [i,e] of edges.entries()){
    // The wall lies behind these opaque glass-toned bays, so there is no
    // extra transparency/reflection pass and no fake ground-level opening.
    const middle=(e.a[1]+e.b[1])*.5;
    e.band(.231,y+12.50,16.90,.057,Math.abs(middle-doorZ)<4.75?'#748b8e':pane[i%pane.length]);
    e.band(.243,y+2.115,3.65,.072,'#566b6d');
    for(const h of [4.15,7.48,10.73,13.98,17.23,20.86])
      e.band(.277,y+h,h===4.15?.18:.103,.063,h===4.15?'#909c9a':'#aab6b5');
    while(nextMullion<distance+e.span){
      const f=(nextMullion-distance)/e.span;
      e.box(f,.309,y+12.47,.089,16.82,.101,'#b6c0bc');
      e.box(f,.299,y+2.15,.071,3.66,.089,'#9ba9a5');
      nextMullion+=1.58;
    }
    distance+=e.span;
  }
  function onGlass(z){
    const e=edges.find(({a,b})=>z<=a[1]&&z>=b[1]);
    return e.at((z-e.a[1])/(e.b[1]-e.a[1]),.313);
  }
  // Keep the existing diagonal language and static round batch, but put the
  // brace inside the narrow central curved glazing, not on a projecting slab.
  for(const side of [-1,1])for(let i=0;i<5;i++){
    const [a,b]=onGlass(doorZ+side*.16),[c,d]=onGlass(doorZ+side*4.56);
    const h=y+4.74+i*3.14;
    k.rod(a,h,b,c,h+3.05,d,.072,'#8fa3a3');
    k.rod(c,h,d,a,h+3.05,b,.070,'#97a8a6');
  }
}

function towerLink(k,from,to,bottom,top,width,depth,color,yaw){
  const dx=to[0]-from[0],dz=to[1]-from[1],dy=top-bottom;
  const c=Math.cos(yaw),s=Math.sin(yaw),length=Math.hypot(dx,dy,dz);
  const pitch=Math.atan2(dx*s+dz*c,dy),roll=-Math.asin((dx*c-dz*s)/length);
  k.box((from[0]+to[0])*.5,(bottom+top)*.5,(from[1]+to[1])*.5,
    width,length+.016,depth,color,yaw,pitch,roll);
}

function libraryTower(ctx,root,k,ring,K,wingY,west){
  const {T}=ctx;
  const {footprint,inset,centre}=libraryTowerOutline(ring);
  const y=K(...centre);
  // Keep the top skin, cap and its protrusions inside the original blocked
  // octagon. Seven lower faces still use the original wing shell and footprint.
  groundMesh(T,root,inset,()=>y+32,new T.MeshStandardMaterial({color:0xaca89a,side:T.DoubleSide,roughness:.87}),'文典阁 · 屋面');
  groundMesh(T,root,inset,()=>y+32.75,new T.MeshStandardMaterial({color:0x9e9b8e,side:T.DoubleSide,roughness:.74}),'文典阁 · 八角楼顶');
  for(let i=1;i<inset.length;i++){
    const high=libraryEdge(k,inset[i-1],inset[i]);
    const low=libraryEdge(k,footprint[i-1],footprint[i]);
    const join=wingY+libraryWingHeight,top=y+32;
    high.band(0,(join+top)*.5,top-join,towerWallDepth,'#989589');
    high.band(.139,y+30.22,2.68,.035,'#5e6059');
    high.band(0,y+32.34,.78,.225,'#aaa597');
    // The actual lower west plane belongs to the matched supplemental shell.
    // Keep its exact wall/collision; the shallow relief sits on it, not on
    // the atlas wall behind it. The upper ribs retain the original octagon.
    const onSurvey=west&&i>1;
    const visible=onSurvey?libraryEdge(k,west.corners[i-1],west.corners[i]):low;
    const knee=onSurvey?wingY+west.height:join;
    const offset=onSurvey?.032:.222;
    if(i>1)visible.band(onSurvey?.025:.228,wingY+1.83,2.48,.039,'#72766e');
    const ribs=Math.round(low.span/1.18);
    for(let j=0;j<ribs;j++){
      const f=(j+.5)/ribs;
      high.box(f,.137,(join+y+31.96)*.5,.213,y+31.96-join,.107,'#b0ac9d');
      if(i>1){
        const foot=wingY+.71;
        visible.box(f,offset,(foot+knee)*.5,.226,knee-foot,.095,'#b0ac9d');
        visible.box(f,offset-.003,wingY+1.64,.294,2.18,.094,'#a09d90');
        if(onSurvey)towerLink(k,visible.at(f,offset),high.at(f,.137),knee,join,
          .218,.100,'#b0ac9d',high.yaw);
      }
    }
  }
}

export function buildWendiangeExterior(ctx,root,k,ring,K,west){
  const profile=i=>i>libraryBowStart&&i<=libraryBowEnd?bowedGlass:
    i===1||i>=94?continuousTower:null;
  shell(ctx,root,k,ring,K,libraryWingHeight,false,profile);
  const wingY=libraryWingDatum(ring,K);
  libraryTower(ctx,root,k,ring,K,wingY,west);
  const front=-4134.1,doorZ=1358.8,Y=K(front,doorZ);
  k.box(front+2.38,Y+3.38,doorZ,6.52,.28,17.8,'#a6afab');
  for(const side of [-1,1]){
    k.box(front+4.59,Y+1.56,doorZ+side*7.68,.34,3.14,.43,'#bfc3b7');
    k.box(front+.19,Y+1.86,doorZ+side*5.17,.18,3.69,2.01,'#567375');
  }
  for(let i=-4;i<=4;i++){
    k.box(front+.32,Y+1.52,doorZ+i*1.07,.13,2.99,1.03,'#4b696a');
    k.box(front+.41,Y+1.58,doorZ+i*1.07+.42,.053,2.88,.059,'#a5a8a1');
  }
  k.face(front+.35,Y+4.30,doorZ,14.4,1.65,
    (g,w,h)=>labelFor(g,w,h,'安徽大学图书馆 · 文典阁'),Math.PI/2,true,768);
  for(const side of [-1,1]){
    const z=doorZ+side*27.0;
    k.box(front-.54,Y+11.9,z,2.08,23.9,4.62,'#b7bcb7');
    for(let row=0;row<6;row++)k.box(front+.509,Y+4.35+row*2.76,z,.018,.028,4.54,'#a7afaa');
  }
  libraryEast(k,ring,wingY,doorZ);
  for(const d of [-8.7,8.7]){
    k.box(front+6.2,Y+.48,doorZ+d,2.34,.91,3.71,'#beb5a0');
    k.leaves(front+6.2,Y+1.15,doorZ+d,2.0,1.8,d);
  }
  return [front+6.0,doorZ,-Math.PI/2];
}

function southGate(k,K){
  const [x,z,yaw]=south,y=K(x,z);
  const part=(u,v,h,w,d,deep,color)=>{
    const [X,Z]=rot(x,z,yaw,u,v);
    k.box(X,y+h,Z,w,d,deep,color,yaw);
  };
  for(const u of [-12,-6.84,6.84,12]){
    part(u,0,2.87,1.16,5.74,1.43,'#b9b7ab');
    part(u,.71,3.00,.53,4.73,.058,'#858b80');
    part(u,0,5.81,1.53,.32,1.76,'#b4b4a4');
    part(u,0,6.30,.41,.64,.41,'#dbc39b');
    part(u,0,6.66,.61,.14,.61,'#57635d');
  }
  part(0,0,4.66,25.12,.83,1.13,'#b3b2a5');
  const [X,Z]=rot(x,z,yaw,0,.597);
  k.face(X,y+4.64,Z,12.0,.70,(g,w,h)=>{
    g.fillStyle='#b5b3a5';g.fillRect(0,0,w,h);g.fillStyle='#6a4d2d';
    g.font='650 '+Math.round(h*.76)+'px "Noto Sans CJK SC", sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillText('安徽大学',w*.5,h*.54,w*.94);
  },yaw,true,768);
  for(const side of [-1,1]){
    part(15.55*side,-1.28,1.37,5.0,2.74,3.26,'#929c91');
    part(15.55*side,-1.28,2.82,5.51,.24,3.76,'#687c72');
    part(15.55*side,.37,1.81,3.81,.97,.11,'#7faaa8');
    for(let j=0;j<9;j++)part(side*(5.38+j*.43),-.44,.68,.059,1.13,.086,'#465a56');
    part(side*7.07,-.44,1.21,3.70,.12,.11,'#4d625a');
  }
}

function approach(ctx,root,kit,K,stone){
  const {T}=ctx,[x,z,yaw]=south;
  const plaza=[[-19,-24],[19,-24],[19,15],[-19,15],[-19,-24]].map(([u,v])=>rot(x,z,yaw,u,v));
  groundMesh(T,root,plaza,(X,Z)=>K(X,Z)+.140,stone,'安徽大学 · 南门铺装',3.7);
  for(const side of [-1,1])for(const [forward,len] of [[-21,8.1],[-37,11.9],[-53,12.0]]){
    const [X,Z]=rot(x,z,yaw,side*8.8,forward);
    kit.box(X,.17,Z,10.2,.31,len,'#a8a99a',yaw);
    kit.box(X,.36,Z,9.7,.091,len-.48,forward===-21?'#677e49':'#769252',yaw);
    for(let i=-3;i<=3;i++){
      const [a,b]=rot(X,Z,yaw,side*3.0,i*(len-.4)/7);
      kit.shrub(a,b,.93,.47,.83,i%2?'osmanthus':'maple',a*37+b*23,.44);
    }
  }
  for(const v of [-2.8,-36.8]){
    const [X,Z]=rot(x,z,yaw,0,v);
    kit.box(X,.083,Z,12.0,.08,1.05,'#b0b0a0',yaw);
    for(let i=-5;i<=5;i++){
      const [a,b]=rot(X,Z,yaw,i*1.02,0);
      kit.box(a,.137,b,.66,.022,.94,'#ccc6aa',yaw);
    }
  }
}

function avenueActors(ctx,root,K){
  const paths=[
    [[-3410,2147],[-3449,2105],[-3491,2064],[-3544,2011]],
    [[-4130,1378],[-4106,1368],[-4069,1364],[-4026,1366],[-3969,1340]],
    [[-4411,1363],[-4374,1364],[-4328,1362],[-4262,1366],[-4242,1357]],
    [[-3945,505],[-3936,545],[-3933,592],[-3932,637],[-3932,706],[-3927,777]],
    [[-4253,1110],[-4237,1112],[-4198,1116],[-4164,1112],[-4145,1096]],
  ];
  const people=[];
  for(const [i,path] of paths.entries())for(let j=0;j<4;j++){
    const total=path.slice(1).reduce((s,b,k)=>s+length(path[k],b),0);
    people.push({person:actor(ctx,root,(i+j)%4),path,total,offset:j*.53*total+i*8,speed:.83+j*.12});
  }
  return (x,z,t,overview)=>{
    for(const {person,path,total,offset,speed} of people){
      let p=(offset+t*speed)%(2*total),back=p>total;
      if(back)p=2*total-p;
      let a=path[0],b,d;
      for(let i=1;i<path.length;i++){
        b=path[i];d=length(a,b);
        if(p<=d||i===path.length-1)break;
        p-=d;a=b;
      }
      const f=Math.max(0,Math.min(1,p/d)),yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
      const X=a[0]+(b[0]-a[0])*f,Z=a[1]+(b[1]-a[1])*f;
      person.group.visible=!overview&&Math.hypot(X-x,Z-z)<101;
      if(person.group.visible)walk(person,t,X,K(X,Z)+.096,Z,yaw+(back?Math.PI:0),.52);
    }
  };
}

export function qingyuanCampus(ctx,scene,atlas,K,{mapFill,solid,toast,audio,wendiangeWest}){
  const {T,materials}=ctx,root=new T.Group();
  root.name='安徽大学磬苑校区 · 开放街图';scene.add(root);
  const stone=shoreMaterial(T,'stone'),grass=shoreMaterial(T,'grass');
  const exterior=landmarkKit(T,materials,root,()=>0),kit=landmarkKit(T,materials,root,K,solid);
  const [x,z]=south;
  southGate(exterior,K);approach(ctx,root,kit,K,stone);trees(kit,atlas);
  const water=pond(T,root,atlas.ponds,K,mapFill),moveSwans=swans(T,materials,root);
  shell(ctx,root,exterior,atlas.gym,K,19.4,true);
  const libraryPose=buildWendiangeExterior(ctx,root,exterior,atlas.library,K,wendiangeWest);
  const librarySquare=[[-4134,1350.1],[-4068,1350.1],[-4068,1367.5],[-4134,1367.5],[-4134,1350.1]];
  groundMesh(T,root,librarySquare,(X,Z)=>K(X,Z)+.119,stone,'文典阁东广场',3.18);
  for(const [X,Z] of [[-4120.4,1347.3],[-4101.2,1346.9],[-4082.0,1347.1],[-4120.5,1370.2],[-4100.7,1370.5],[-4081.8,1371.0]]){
    kit.planter(X,Z,3.05,1.37,Math.round(X+Z));
  }
  mapFill('building',atlas.gym,[]);mapFill('building',atlas.library,[]);mapFill('footway',atlas.plaza,[]);
  groundMesh(T,root,atlas.plaza,(x,z)=>K(x,z)+.082,stone,'鸣磬广场 · 校园中轴铺装',3.1);
  for(const b of atlas.boundary)mapFill('grass',b,[]);
  for(const [a,b,s] of [[-4355,1355,37],[-4349,1342,14],[-4183,1109,10]]){
    const ring=Array.from({length:65},(_,i)=>[a+s*Math.cos(i*Math.PI/32),b+s*.52*Math.sin(i*Math.PI/32)]);
    groundMesh(T,root,ring,(x,z)=>K(x,z)+.098,grass,'校园绿地');
  }
  for(let row=0;row<6;row++)for(const side of [-1,1]){
    const X=-4315+row*1.05,Z=1358.6+side*(12.5+row*.92);
    kit.box(X,(row+.6)*.111,Z,1.11,(row+.6)*.22,19.2+row*.7,'#7f9058');
    kit.box(X,1.03*(row+.6)*.22,Z,1.04,.081,18.85+row*.72,row%2?'#789655':'#6b854b');
  }
  const campusWalks=atlas.paths.concat([
    ['校园南门步道',5.4,[[-3346,2139],[-3364,2151],[-3390,2158],[-3409,2143],[-3439,2116]]],
    ['文典阁前广场连接',4.2,[[-4140,1358],[-4111,1351],[-4050,1349],[-3983,1346]]],
    ['北体育场入口',3.2,[[-3931,745],[-3945,733],[-3967,726],[-3976,718]]],
  ]);
  walks(T,root,campusWalks,K,stone);
  qingyuanGeeseRail(kit,atlas.paths,K);
  const lightSites=[];
  for(const [X,Z] of [[-3398,2146],[-3430,2119],[-4088,1378],[-4117,1351.8],[-4358,1387],geeseBench,[-4173,1107],
    [-3962,488],[-3931,553],[-3932,782],[-3866,1773]]){
    kit.bench(X,Z,2.40);
    kit.cyl(X+3.0,1.98,Z,.104,3.96,.10,'#788a84');
    kit.box(X+3.11,3.95,Z,.54,.083,.25,'#b0baaa');
    lightSites.push({x:X+3.11,z:Z,y:K(X+3.11,Z)+3.905,kind:'path'});
  }
  for(const [X,Z,yaw,title,sub] of [[-3385.2,2158,2.3,'磬苑校区','南门 · 地铁 3 号线'],
    [-4350,1371,1.5,'鸣磬广场','文典阁 · 大学生活动中心'],[-3947,551,0,'北体育场','环形跑道 · 篮球场'],[-4188,1114,0,'鹅池','树荫步道 · 请勿入水']]){
    kit.box(X,1.33,Z,2.12,1.21,.17,'#678178',yaw);
    kit.box(X,.43,Z,.09,.87,.11,'#637a70',yaw);
    kit.face(X+Math.sin(yaw)*.10,1.33,Z+Math.cos(yaw)*.10,2.02,1.14,printBoard({
      tag:'ANHUI UNIVERSITY',title,sub,color:'#3e6456'
    }),yaw,true,512);
  }
  exterior.finish();kit.finish();
  const stadium=stadiumScene(ctx,scene,K,solid),race=campusRun(ctx,stadium,toast,audio),walkers=avenueActors(ctx,root,K);
  const views={
    qingyuanSouth:{label:'安徽大学磬苑校区 · 南门',pose:[...rot(x,z,south[2],0,9.5),south[2]+Math.PI]},
    qingyuanRun:{label:'北体育场 · 400 米起跑线',pose:stadium.start},
    qingyuanCourts:{label:'北体育场 · 东侧篮球场',pose:[-3930.9,582.6,-1.03]},
    qingyuanGym:{label:'磬苑体育馆 · 东侧入口',pose:[-3886,459,-Math.PI/2]},
    qingyuanWendiange:{label:'文典阁 · 东门',pose:libraryPose},
    qingyuanLibrarySquare:{label:'文典阁 · 东广场',pose:[-4094.6,1358.6,-Math.PI/2]},
    qingyuanMingqing:{label:'鸣磬广场 · 校园中轴',pose:[-4319,1357,-Math.PI/2]},
    qingyuanGeese:{label:'鹅池 · 南侧树荫步道',pose:[-4201.1,1104,Math.PI]},
  };
  const docks=[
    {key:'qingyuanRentGate',name:'磬苑南门共享单车',x:-3428.2,z:2125.8,yaw:-2.34},
    {key:'qingyuanRentLibrary',name:'文典阁广场共享单车',x:-4080.8,z:1378.4,yaw:Math.PI/2},
    {key:'qingyuanRentTrack',name:'北体育场共享单车',x:-3918.6,z:777.6,yaw:.25},
  ];
  for(const d of docks)views[d.key]={
    label:d.name,pose:[...rot(d.x,d.z,d.yaw,0,1.7),d.yaw+Math.PI],
  };
  for(const [i,[,X,Z]] of atlas.exits.entries()){
    const yaw=bearings[i];
    views[exitKeys[i]]={label:'安大磬苑校区站 '+(i+1)+' 口',pose:[...rot(X,Z,yaw,0,4.6),yaw+Math.PI]};
  }
  const blockers=[atlas.library,atlas.gym].map(ring=>({ring,xs:ring.map(p=>p[0]),zs:ring.map(p=>p[1])}))
    .map(({ring,xs,zs})=>({ring,w:Math.min(...xs),e:Math.max(...xs),n:Math.min(...zs),s:Math.max(...zs)}));
  return {views,race,docks,lightSites,
    rest(x,z){
      // This existing bench faces +Z. Stay outside its original collision body.
      const front=z-geeseSeat.z;
      return front>.75&&front<1.35&&Math.abs(x-geeseSeat.x)<=.88?geeseSeat:null;
    },
    lightPaths:campusWalks.filter(([name])=>name).map(([,width,points])=>[points,width,34]),
    blocked(x,z,driving){
      if(x>-3260||x< -4530||z<360||z>2020)return false;
      if(qingyuanWater(x,z)||blockers.some(({ring,w,e,n,s})=>x>w&&x<e&&z>n&&z<s&&insideRing(ring,x,z)))return true;
      return driving&&((x-trackX)/57)**2+((z-trackZ)/104)**2<1.04;
    },
    update(player,time,dt,night){
      root.visible=player.overview||player.x< -3060&&player.z>105&&player.z<2650;
      if(root.visible){water(time,night);walkers(player.x,player.z,time,player.overview);moveSwans(player.x,player.z,time,player.overview);}
      race.update(player,time,dt);
    }
  };
}
