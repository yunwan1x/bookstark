import {chooseTree} from '../environment/trees.js';
import {landmarkKit,printBoard,matchFixedPaint} from './landmark-kit.js';
import {actor,walk} from '../gameplay/daily-life.js';
import {bearing,dinosaur} from './venues/museum-models.js';

const historyId='318703618',podiumId='318703619',geologyId='318703617';
// The original NGe slab section, also used by the active culture-map frontage.
// [old x, old south edge z, lower stone lip, old upper edge]
export const geologySouthProfile=Object.freeze([
  [-596,-2683,2.4,15],[-560,-2683,2.1,18],[-537,-2684,5.7,20],
  [-520,-2684,12,21.4],[-502,-2684.5,12,23],[-494,-2684.5,2.4,23.7],[-462,-2685,4.6,26.5]
].map(row=>Object.freeze(row)));

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a,b,t)=>a+(b-a)*t;
const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
function inside(ring,x,z){
  let hit=false;
  for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}

function texture(T,kind){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const g=canvas.getContext('2d'),pixels=g.createImageData(256,256);
  let state=3027;
  const tint={slate:[120,123,120],plaza:[181,176,161],bronze:[118,103,96],strata:[179,179,166],lawn:[112,134,88],glass:[68,101,112]}[kind];
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const i=(y*256+x)*4,noise=(state/4294967296-.50)*(kind==='lawn'?59:kind==='glass'?12:33);
    const relief=kind==='strata'?((y%18===0?-19:0)+5*Math.sin(y*.39)):
      kind==='lawn'?5*Math.sin(x*.213+y*.118):3*Math.sin(y*.123);
    for(let c=0;c<3;c++)pixels.data[i+c]=tint[c]+noise+relief;
    pixels.data[i+3]=255;
  }
  g.putImageData(pixels,0,0);
  if(kind==='bronze'){
    g.lineWidth=1.2;g.strokeStyle='rgba(37,34,35,.65)';
    // Paired angular curls, abstracted into broad horizontal bands.
    // Keep this penwork within the existing repeat cell and underneath its trim.
    const motif=[
      [[-28,-24],[-17,-24],[-17,-28],[-6,-28],[-6,-20],[-12,-20],[-12,-14],[-22,-14],[-22,-20],[-28,-20]],
      [[-28,-8],[-18,-8],[-18,-4],[-24,-4],[-24,6],[-12,6],[-12,0],[-6,0],[-6,10],[-20,10],[-20,17],[-28,17]],
      [[-28,24],[-18,24],[-18,28],[-6,28],[-6,16],[-12,16],[-12,22],[-8,22]],
      [[-3,-11],[-8,-11],[-8,-4],[-3,-4]]
    ];
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      g.save();g.translate(i*64+32,j*64+32);g.beginPath();
      for(const sign of [-1,1])for(const points of motif){
        g.moveTo(sign*points[0][0],points[0][1]);
        for(let k=1;k<points.length;k++)g.lineTo(sign*points[k][0],points[k][1]);
      }
      g.stroke();g.restore();
    }
    for(let y=0;y<=256;y+=64){
      g.fillStyle='#493c39';g.fillRect(0,y,256,2);
      for(let x=25;x<256;x+=64){g.fillStyle='#302e2e';g.fillRect(x,y+24,8,12);g.fillStyle='#b09e77';g.fillRect(x+2,y+26,4,7);}
    }
  }else if(kind==='plaza'||kind==='slate'){
    const side=kind==='plaza'?38:26;
    g.strokeStyle=kind==='plaza'?'#a6a091':'#505754';g.lineWidth=1.8;
    for(let y=0;y<256;y+=side){
      g.beginPath();g.moveTo(0,y);g.lineTo(256,y);
      for(let x=0;x<266;x+=side*2){const X=x+((y/side)%2)*side;g.moveTo(X,y);g.lineTo(X,y+side);}
      g.stroke();
    }
  }else if(kind==='glass'){
    for(let x=0;x<256;x+=32){
      const bright=g.createLinearGradient(x,0,x+32,0);
      bright.addColorStop(0,'#354f58');bright.addColorStop(.41,x%64?'#52747d':'#729496');bright.addColorStop(1,'#496673');
      g.fillStyle=bright;g.fillRect(x,0,31,256);
      g.fillStyle='#a3aaa1';g.fillRect(x,0,1,256);
    }
    g.fillStyle='#39494b';
    for(let y=0;y<256;y+=48)g.fillRect(0,y,256,2);
  }
  const out=new T.CanvasTexture(canvas);
  out.colorSpace=T.SRGBColorSpace;out.wrapS=out.wrapT=1000;out.anisotropy=4;
  return out;
}

function surfaces(T,root,name,rings,height,material,size){
  const pos=[],uv=[];
  for(const ring of rings){
    const points=ring.slice(0,-1);
    for(const i of T.triangulate(points.flat())){
      const [x,z]=points[i];pos.push(x,height(x,z),z);uv.push(x/size,z/size);
    }
  }
  if(!pos.length)return;
  const mesh=geometry(T,root,pos,uv,material,name);
  mesh.receiveShadow=true;
}
function geometry(T,root,pos,uv,mat,name){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,mat);mesh.name=name;root.add(mesh);return mesh;
}
function quad(data,a,b,c,d,u1=1,v1=1,origin=0,project){
  if(project){
    for(const [p,q,r] of [[a,b,c],[a,c,d]]){
      const [x,y,z]=q.map((v,i)=>v-p[i]),[X,Y,Z]=r.map((v,i)=>v-p[i]);
      // A reveal can reduce to its original wall plane at either end.
      if(Math.hypot(y*Z-z*Y,z*X-x*Z,x*Y-y*X)<1e-7)continue;
      for(const v of [p,q,r]){data.p.push(...v);data.uv.push(...project(v));}
    }
    return;
  }
  for(const [p,u,v] of [[a,origin,0],[b,origin+u1,0],[c,origin+u1,v1],[a,origin,0],[c,origin+u1,v1],[d,origin,v1]]){
    data.p.push(...p);data.uv.push(u,v);
  }
}
function walls(T,root,ring,floor,roof,name,choose,append){
  const sections=new Map();
  const section=mat=>{
    if(!sections.has(mat))sections.set(mat,{p:[],uv:[]});
    return sections.get(mat);
  };
  for(let i=1;i<ring.length;i++){
    const a=ring[i-1],b=ring[i],len=distance(a,b);
    for(const [start,end,lower,upper,mat] of choose(i-1,len)){
      const [x,z]=lerp(a,b,start),[X,Z]=lerp(a,b,end);
      const min=floor(x,z),max=floor(X,Z),
        r=roof(x,z),R=roof(X,Z),part=section(mat);
      quad(part,[x,mix(min,r,lower),z],[X,mix(max,R,lower),Z],[X,mix(max,R,upper),Z],[x,mix(min,r,upper),z],
        len*(end-start)/13,((r+R-min-max)*.5)*(upper-lower)/8,start*len/13);
    }
  }
  append?.(section);
  for(const [mat,section] of sections){
    const mesh=geometry(T,root,section.p,section.uv,mat,name);mesh.receiveShadow=true;
  }
}

function pavementPaths(T,root,atlas,ground,paving){
  const segments=[];
  for(const points of Object.values(atlas.trails))for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=distance(a,b);
    if(len<.4)continue;
    const dx=(b[1]-a[1])*1.57/len,dz=-(b[0]-a[0])*1.57/len;
    segments.push([[a[0]+dx,a[1]+dz],[b[0]+dx,b[1]+dz],[b[0]-dx,b[1]-dz],[a[0]-dx,a[1]-dz],[a[0]+dx,a[1]+dz]]);
  }
  surfaces(T,root,'文博园 · OSM 园路与铺装',Object.values(atlas.paving).concat(segments),(x,z)=>ground(x,z)+.097,paving,6);
}

function waterSurface(T,root,pools,ground){
  const time={value:0},dark={value:0},material=new T.ShaderMaterial({uniforms:{time,dark},side:T.DoubleSide,
    vertexShader:`varying vec3 p;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;uniform float time,dark;
      void main(){
        vec3 view=normalize(cameraPosition-p);
        float rip=sin(dot(p.xz,vec2(.86,.48))+1.1*time)+.43*sin(dot(p.xz,vec2(.23,-1.05))-time*.71);
        float fres=pow(1.-max(0.,view.y),2.6);
        vec3 color=mix(vec3(.071,.161,.149),vec3(.36,.48,.53),fres*(1.-.6*dark));
        if(view.x>.11&&p.x>-638.){
          float run=(p.x+638.)/view.x,rz=p.z-run*view.z+rip*.42,ry=run*view.y;
          float house=smoothstep(-2624.,-2621.,rz)*(1.-smoothstep(-2532.,-2529.,rz))*(1.-smoothstep(25.,28.7,ry));
          float slit=(1.-smoothstep(3.3,5.8,abs(rz+2576.)))*smoothstep(3.1,6.0,ry);
          vec3 bronze=mix(vec3(.133,.116,.103),vec3(.228,.304,.301),slit);
          color=mix(color,bronze,house*fres*.89);
        }
        color+=vec3(.195,.29,.27)*rip*.054;
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  surfaces(T,root,'安徽博物院 · 四处水池',pools,(x,z)=>ground(x,z)+.119,material,4);
  return (t,night)=>{time.value=t;dark.value=night;};
}

function bridge(T,root,points,k,ground,deck,register){
  const [a,b]=points,len=distance(a,b),nx=(b[1]-a[1])/len,nz=-(b[0]-a[0])/len;
  const half=4.2,height=run=>Math.min(2.92,.142*run),steps=Math.ceil(len/1.12);
  const at=(run,side)=>{
    const [x,z]=lerp(a,b,Math.max(0,Math.min(1,run/len)));
    return [x+nx*side,z+nz*side];
  };
  const positions=[],uv=[];
  for(let j=0;j<steps;j++){
    const s=len*j/steps,t=len*(j+1)/steps,r=height(s),R=height(t);
    const p=at(s,-half),q=at(t,-half),e=at(t,half),f=at(s,half);
    for(const [[x,z],h] of [[p,r],[q,R],[e,R],[p,r],[e,R],[f,r]]){
      positions.push(x,ground(x,z)+h+.026,z);uv.push(x/4.7,z/4.7);
    }
    register([p,q,e,f,p],(r+R)/2);
  }
  const mesh=geometry(T,root,positions,uv,deck,'文博园 · OSM 跨池连桥');mesh.receiveShadow=true;
  for(const side of [-half,half]){
    for(let d=0;d<len-.01;d+=2.25){
      const next=Math.min(len,d+2.25),h=height(d),H=height(next),[x,z]=at(d,side-.07*Math.sign(side)),[X,Z]=at(next,side-.07*Math.sign(side));
      k.rod(x,h+.055,z,X,H+.055,Z,.116,'#87918b');
      k.rod(x,h+1.13,z,X,H+1.13,Z,.055,'#626d66');
      k.cyl(x,h+.56,z,.060,1.1,.060,'#6f7972');
      for(const f of [.25,.50,.75])k.cyl(mix(x,X,f),mix(h,H,f)+.57,mix(z,Z,f),.037,.99,.035,'#88928a');
    }
  }
  for(const run of [29,46,63,80,97]){
    const [x,z]=at(run,0),h=height(run);
    k.box(x,h*.44,z,.88,h*.90,6.70,'#a19b8e',bearing(a,b)+Math.PI/2);
  }
  return {a,b,len,height,at,
    covers(x,z,level){
      const run=(x-a[0])*(-nz)+(z-a[1])*nx,side=(x-a[0])*nx+(z-a[1])*nz;
      return run>=0&&run<=len&&Math.abs(side)<half&&Math.abs(level-height(run))<.48;
    }};
}

function geologySouthFront(ring,base,roof,{stone,strata,glass}){
  // Only the four existing south faces; fail closed to the original skin if
  // a different map ring changes this photographed frontage.
  const edge=[[-594.4,-2682.8],[-546.2,-2684],[-494.4,-2684.7],[-472.9,-2685],[-466.7,-2685.6]];
  const first=ring.findIndex(([x,z])=>x===edge[0][0]&&z===edge[0][1]);
  if(first<0||!edge.every(([x,z],i)=>ring[first+i]?.[0]===x&&ring[first+i]?.[1]===z))return null;
  const rimX=[-594.4,-550,-524,-504.6,-484.1,-476.4,-466.7];
  const rimY=geologySouthProfile.map(row=>row[2]);
  const frontX=edge.map(p=>p[0]),frontZ=edge.map(p=>p[1]),west=rimX[0],east=rimX.at(-1);
  const sample=(xs,values,x)=>{
    const i=Math.max(1,xs.findIndex(a=>a>=x));
    return mix(values[i-1],values[i],(x-xs[i-1])/(xs[i]-xs[i-1]));
  };
  // The current door sits at x -492, under the flat part of the original lip.
  // Walking-height glazing stays on the old blocked wall; the recess is above it.
  const cap=2,depth=1.8,taper=depth/.62,eye=2.30,shoulder=eye+1,left=west+cap,right=east-cap;
  const faceCuts=[...frontX,...rimX],mouthCuts=[...faceCuts,left,right,left+taper,right-taper];
  const lowCuts=[...frontX,...rimX.filter((_,i)=>rimY[i]<eye),left,right];
  for(let i=1;i<rimX.length;i++)for(const y of [eye,shoulder]){
    const a=rimY[i-1],b=rimY[i];
    if((a-y)*(b-y)<0){
      const x=mix(rimX[i-1],rimX[i],(y-a)/(b-a));
      mouthCuts.push(x);
      if(y===eye)lowCuts.push(x);
    }
  }
  const at=x=>{
    const z=sample(frontX,frontZ,x),lip=sample(rimX,rimY,x),lower=Math.min(lip,eye),upper=Math.min(lip,shoulder);
    const retreat=(upper-lower)*Math.max(0,Math.min(depth,(x-left)*.62,(right-x)*.62));
    return {x,z,lip,lower,upper,retreat,top:roof(x,z)-base};
  };
  const pt=(p,y,recess=0)=>[p.x,base+y,p.z-recess];
  const stoneUV=([x,y])=>[(.83*(x-west)+.56*(y-base))/15,(-.56*(x-west)+.83*(y-base))/7.5];
  const glassUV=([x,y])=>[(x-west)/13,(y-base)/8];
  return {first,last:first+edge.length-1,append(section){
    const front=section(strata),foot=section(stone),pane=section(glass);
    const draw=(part,a,b,c,d,map=stoneUV)=>quad(part,a,b,c,d,1,1,0,map);
    // Tessellate each strip only at its own bends. Rim and low wall do not
    // inherit every recess breakpoint from the roof-side glazing.
    function strips(cuts,paint){
      const order=[...new Set(cuts)].sort((a,b)=>a-b);
      for(let i=1;i<order.length;i++)paint(at(order[i-1]),at(order[i]));
    }
    strips(faceCuts,(a,b)=>draw(front,pt(a,a.lip),pt(b,b.lip),pt(b,b.top),pt(a,a.top)));
    strips([...frontX,left,right],(a,b)=>{
      const closed=b.x<=left||a.x>=right;
      draw(foot,pt(a,-.135),pt(b,-.135),pt(b,closed?b.lip:.32),pt(a,closed?a.lip:.32));
    });
    const interior=cuts=>cuts.filter(x=>x>=left&&x<=right);
    strips(interior(lowCuts),(a,b)=>draw(pane,pt(a,.32),pt(b,.32),pt(b,b.lower),pt(a,a.lower),glassUV));
    strips(interior(mouthCuts),(a,b)=>{
      draw(pane,pt(a,a.lower),pt(b,b.lower),pt(b,b.upper,b.retreat),pt(a,a.upper,a.retreat),glassUV);
      draw(pane,pt(a,a.upper,a.retreat),pt(b,b.upper,b.retreat),
        pt(b,b.lip,b.retreat),pt(a,a.lip,a.retreat),glassUV);
      draw(front,pt(a,a.lip),pt(b,b.lip),pt(b,b.lip,b.retreat),pt(a,a.lip,a.retreat));
    });
  }};
}

function museumExteriors(ctx,scene,data,k,ground,materials){
  const {T}=ctx,{stone,metal,glass,strata,bronze}=materials;
  const history=data.buildings[historyId],podium=data.buildings[podiumId],geo=data.buildings[geologyId];
  const historyBase=ground(-684,-2576)+3.04,geoBase=ground(-522,-2720);
  const full=mat=>()=>[[0,1,0,1,mat]];
  const historyHeight=23.8,historyBand=5.22,shoulder=2*historyBand;
  const [eastA,eastB]=history,eastWidth=distance(eastA,eastB);
  // Side 0 runs from the south (viewer's left) to the north. Restore the
  // stepped east glazing in the original IGe proportions, also visible in
  // Hai Jia, Huazhong Architecture 2016(2), p.176 Fig.3. Fit the height to
  // the existing second belt; neither the shell nor the bridge is moved.
  const [left,stem,right]=[21.6/92.8,33.8/92.8,67.8/92.8];
  const point=(u,y)=>{
    const [x,z]=lerp(eastA,eastB,u);
    return [x,historyBase+y,z];
  };
  const eastUV=([x,y,z])=>[
    ((x-eastA[0])*(eastB[0]-eastA[0])+(z-eastA[1])*(eastB[1]-eastA[1]))/(13*eastWidth),
    (y-historyBase)/8
  ];
  const eastSkin=section=>{
    // Cover the same wall plane once. Both arms and the cladding above use
    // one set of continuous UVs, even where the five rectangles join.
    for(const [a,b,y,Y,mat] of [[0,left,0,historyHeight,bronze],[left,stem,0,historyHeight,glass],
      [stem,right,0,shoulder,glass],[stem,right,shoulder,historyHeight,bronze],
      [right,1,0,historyHeight,bronze]])
      quad(section(mat),point(a,y),point(b,y),point(b,Y),point(a,Y),1,1,0,eastUV);
  };
  surfaces(T,scene,'安徽博物院 · 连桥基座',[podium],()=>historyBase,stone,8);
  walls(T,scene,podium,ground,()=>historyBase,'安徽博物院 · 灰石基座',full(stone));
  walls(T,scene,history,()=>historyBase,()=>historyBase+historyHeight,'安徽博物院 · 青铜纹样与玻璃幕墙',(side,len)=>{
    if(side===0)return [];
    if(len<24)return [[0,1,0,1,bronze]];
    const start=.35,end=.58;
    return [[0,start,0,1,bronze],[end,1,0,1,bronze],[start,end,0,1,glass]];
  },eastSkin);
  surfaces(T,scene,'安徽博物院 · 青铜屋面',[history],()=>historyBase+historyHeight,metal,8);
  for(let i=1;i<history.length;i++){
    const [x,z]=history[i-1],[X,Z]=history[i];
    for(let band=1;band<=4;band++){
      const h=historyBase+band*historyBand;
      k.rod(x,h-ground(x,z),z,X,h-ground(X,Z),Z,.125,'#574d49');
    }
  }
  const reveal=(u,h)=>{
    const [x,y,z]=point(u,h);
    return [x+.25,y,z];
  };
  for(const [a,y,b,Y] of [[left,0,left,historyHeight],[stem,shoulder,stem,historyHeight],
    [stem,shoulder,right,shoulder],[right,0,right,shoulder],[left,.11,right,.11]]){
    const [x,low,z]=reveal(a,y),[X,high,Z]=reveal(b,Y);
    // A kit rod has one ground origin at its midpoint. Subtract that same
    // origin from both ends so a horizontal frame cannot follow terrain grade.
    const floor=ground((x+X)/2,(z+Z)/2);
    k.rod(x,low-floor,z,X,high-floor,Z,.171,'#b19871');
  }
  const doorX=-622.3,doorZ=-2576.16;
  k.box(doorX,historyBase-ground(doorX,doorZ)+2.57,doorZ,.31,5.17,9.45,'#394b4e');
  for(let j=-4;j<=4;j++)k.box(doorX+.18,historyBase-ground(doorX,doorZ)+2.57,doorZ+j*1.038,.092,5.12,.042,'#81918d');
  k.face(doorX+.21,historyBase-ground(doorX,doorZ)+3.9,doorZ,6.40,1.05,
    printBoard({tag:'蜀山馆',title:'安徽博物院',sub:'ANHUI MUSEUM',color:'#453d36'}),Math.PI/2,true,384);
  const crest=(x,z)=>geoBase+Math.max(13.3,Math.min(25.5,22.8-(z+2720)*.105+(x+523)*.033));
  const south=geologySouthFront(geo,geoBase,crest,materials);
  walls(T,scene,geo,()=>geoBase-.135,crest,'安徽省地质博物馆 · 石纹坡顶',(i,len)=>
    south&&i>=south.first&&i<south.last?[]:
      len<13?[[0,1,0,1,strata]]:[[0,1,0,.28,stone],[0,1,.28,.65,glass],[0,1,.65,1,strata]],south?.append);
  surfaces(T,scene,'安徽省地质博物馆 · 大跨度屋面',[geo],crest,metal,9);
  const gx=-492.0,gz=-2684.37;
  k.box(gx,2.0,gz+.12,10.6,4.0,.39,'#49646a');
  k.box(gx,4.05,gz+1.57,12.25,.27,4.5,'#9d9b93');
  for(const side of [-1,1])k.box(gx+side*5.76,2.05,gz+2.73,.141,4.10,.145,'#80877f');
  k.face(gx,3.14,gz+.34,9.53,1.20,printBoard({tag:'自然展馆',title:'安徽省地质博物馆',
    sub:'ANHUI GEOLOGICAL MUSEUM',color:'#3c5657'}),0,true,512);
}

export function culturePark(ctx,scene,data,ground,register,stepSurface,mapFill){
  const {T,materials, seated}=ctx,group=new T.Group();group.name='安徽文化博物园';scene.add(group);
  const fixedSurfaces=new Map();
  const mat=(kind,extra={})=>{
    const map=texture(T,kind);
    if(kind==='plaza'||kind==='slate')matchFixedPaint(fixedSurfaces,kind,map);
    return new T.MeshStandardMaterial({map,roughness:.76,side:T.DoubleSide,...extra});
  };
  const paving=mat('plaza');
  const mats={stone:mat('slate'),deck:mat('plaza'),metal:mat('slate',{metalness:.47,roughness:.54}),
    glass:mat('glass',{metalness:.44,roughness:.36}),strata:mat('strata'),
    bronze:mat('bronze',{emissive:'#695144',emissiveIntensity:.20,metalness:.37,roughness:.61})};
  const pools=Object.values(data.pools);
  const buildings=Object.values(data.buildings);
  const within=(x,z,r=0)=>x> -858-r&&x< -420+r&&z> -2782-r&&z< -2374+r;
  const yard=landmarkKit(T,materials,group,ground,register);
  surfaces(T,group,'文博园 · 绿地',[data.ring],(x,z)=>ground(x,z)+.015,mat('lawn'),6);
  pavementPaths(T,group,data,ground,paving);
  const renderWater=waterSurface(T,group,pools,ground);
  const link=bridge(T,group,data.bridge,yard,ground,mats.deck,stepSurface);
  const surface=(x,z,level)=>link.covers(x,z,level);
  const blocked=(x,z,level,driving=false)=>{
    if(!within(x,z,2))return false;
    if(surface(x,z,level))return driving;
    return buildings.some(r=>inside(r,x,z))||pools.some(r=>inside(r,x,z));
  };
  museumExteriors(ctx,group,data,yard,ground,mats);
  for(const ring of pools)for(let i=1;i<ring.length;i++){
    const a=ring[i-1],b=ring[i],mid=lerp(a,b,.5);
    yard.box(mid[0],.14,mid[1],.35,.215,distance(a,b),'#b6ad97',bearing(a,b));
  }
  mapFill('grass',data.ring,[]);
  for(const ring of pools)mapFill('lake-water',ring,[]);
  for(const ring of buildings)mapFill('building',ring,[]);
  for(const ring of Object.values(data.paving))mapFill('footway',ring,[]);

  const landmarks=[
    ['cultureEast','安徽文化博物园 · 东门',-430.1,-2607.6,-.5*Math.PI,'怀宁南路'],
    ['cultureWest','安徽文化博物园 · 西门',-838.2,-2571.0,.5*Math.PI,'笔架山路 · 省博物院站方向'],
    ['cultureNorth','安徽文化博物园 · 北门',-688.8,-2766,0,'仙龙湖路 · 图书馆站方向'],
    ['cultureSouth','安徽文化博物园 · 南门',-624.6,-2386.2,Math.PI,'万佛湖路'],
    ['cultureDinos','安徽文博园 · 恐龙雕塑',-504.5,-2631.2,-Math.PI*.53,'地质博物馆'],
    ['cultureBridge','安徽文博园 · 跨池连桥',-536.7,-2578.72,-.49*Math.PI,'安徽博物院'],
    ['cultureHistory','安徽博物院 · 东侧馆门',-618.8,-2576.3,-.5*Math.PI,''],
    ['cultureGeology','安徽省地质博物馆 · 南侧馆门',-491.6,-2681.4,Math.PI,''],
  ];
  const wayfinding=[
    ['east',.65,2.7],['west',2.0,-3.0],['north',3.6,1.7],['south',-4,-4.6],
  ];
  for(const [key,dx,dz] of wayfinding){
    const [x,z]=data.gates[key],match=landmarks.find(view=>view[0]==='culture'+key[0].toUpperCase()+key.slice(1));
    const px=x+dx,pz=z+dz,look=match[4]+Math.PI;
    yard.box(px,.79,pz,.11,1.55,.11,'#54655f');
    yard.face(px,1.71,pz,2.36,.64,printBoard({tag:match[5],title:match[1].split(' · ')[1],
      sub:'安徽博物院　·　安徽省地质博物馆',color:'#49635e'}),look,true,384);
    yard.solid(px,pz,.095,.095,1.68);
  }
  for(const [i,[x,z]] of data.sculptures.entries()){
    const scale=i?.50:1.12;
    yard.cyl(x,.19,z,i?5.1:5.8,.36,i?3.9:4.6,'#989989');
    dinosaur(yard,{x,y:.35,z,scale,yaw:i?-.42:.18,small:false,bronze:true});
    yard.face(x+2.49,1.17,z+2.10,1.62,.55,printBoard({tag:'园区雕塑',
      title:'长颈恐龙',sub:'安徽省地质博物馆',color:'#55685d'}),0,true,224);
  }
  const benches=[[-647,-2472],[-747,-2544],[-805,-2702],[-530,-2618],[-484,-2559],[-715,-2739],[-477,-2500]];
  for(const [x,z] of benches){
    yard.bench(x,z);yard.planter(x-2.5,z-.11,1.75,.65,Math.floor(-x));yard.solid(x,z,1.11,.34,1.10);
  }
  const lamps=[[-638,-2474],[-828,-2575],[-779,-2571],[-686,-2666],[-489,-2586],[-444,-2588],
    [-443,-2640],[-684,-2715],[-698,-2756],[-630,-2390],[-554,-2636],[-459,-2704],[-510,-2691]];
  for(const [x,z] of lamps){
    yard.cyl(x,2.18,z,.098,4.36,.098,'#56645e');
    yard.box(x,4.27,z,.43,.13,.24,'#d2d4bd');yard.box(x,4.38,z,.52,.105,.29,'#65716a');
    yard.solid(x,z,.10,.10,4.38);
  }
  let seed=320;
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  const parks=[[-828,-2741,-742,-2618],[-825,-2505,-741,-2408],[-596,-2485,-482,-2477],
    [-714,-2705,-658,-2691],[-621,-2752,-583,-2725]];
  const pathClose=(path,x,z)=>path.some((p,i)=>{
    if(!i)return false;const a=path[i-1],dx=p[0]-a[0],dz=p[1]-a[1];
    const f=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(x-a[0]-f*dx,z-a[1]-f*dz)<5.7;
  });
  const trail=Object.values(data.trails);
  for(const [l,n,r,s] of parks){
    for(let i=0;i<13;i++){
      const x=mix(l,r,random()),z=mix(n,s,random()),h=3.2+random()*2.3;
      if(blocked(x,z,0)||[data.access,data.bridge,...trail].some(line=>pathClose(line,x,z))||
        Object.values(data.paving).some(ring=>inside(ring,x,z)))continue;
      yard.tree(x,z,h,chooseTree('court',((i*47)%13)/13),i);
    }
  }
  yard.finish();
  const views=Object.fromEntries(landmarks.map(([key,label,x,z,yaw])=>{
    const f=key==='cultureBridge'||key==='cultureHistory'?[link.height((x-link.a[0])*(link.b[0]-link.a[0])/link.len+
      (z-link.a[1])*(link.b[1]-link.a[1])/link.len)]:[];
    return [key,{label,pose:[x,z,yaw,...f]}];
  }));
  const crowd=Array.from({length:10},(_,i)=>{
    const p=actor({seated},group,i%4);p.group.name='文博园访客 '+(i+1);return p;
  });
  function update(x,z,time,night,overview){
    group.visible=within(x,z,overview?1500:460);
    if(!group.visible)return;
    renderWater(time,night);
    for(const [i,p] of crowd.entries()){
      const deck=i<5,age=(time*(.84+i*.032)+i*16.4)%(deck?link.len*2:162);
      const run=deck?(age<link.len?age:2*link.len-age):age%81,screen=deck?link.at(Math.max(.2,Math.min(link.len-2,run)),i%2?2.53:-2.49):
        lerp([-505.7,-2618],[-448.9,-2589.1],age<81?run/81:1-run/81);
      p.group.visible=!overview&&distance([x,z],screen)<96;
      if(p.group.visible)walk(p,time+i,screen[0],ground(...screen)+(deck?link.height(run):.08),screen[1],
        deck?bearing(link.a,link.b)+(age<link.len?0:Math.PI):.97+(age<81?0:Math.PI),.60);
    }
  }
  function rest(x,z){
    const b=benches.find(([X,Z])=>Math.hypot(X-x,Z+.48-z)<1.14);
    return b&&{x:b[0],z:b[1],yaw:0};
  }
  return {views,update,blocked,rest,link,gatePoints:data.gates,
    lightSites:lamps.map(([x,z])=>({x,z,y:ground(x,z)+4.27,kind:'path'}))};
}
