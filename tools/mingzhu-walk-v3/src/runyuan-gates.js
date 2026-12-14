// Street-facing elevations from the Beihai, Lianhua and Furong Road panoramas (September 2022).
const stone='#c8b699',light='#dfcdb1',trim='#ac987e',base='#988675',iron='#484941';

// Build the curved masonry over a real opening. All arch segments at a gate share one mesh.
function masonry({T,root,floor}){
  const points=[],colors=[],indices=[],color=new T.Color();
  function quad(a,b,c,d,tint){
    const first=points.length/3;color.set(tint);
    for(const p of [a,b,c,d]){points.push(...p);colors.push(color.r,color.g,color.b);}
    indices.push(first,first+1,first+2,first,first+2,first+3);
  }
  function arch(x,z,y,r,rise,top,depth,yaw=0){
    const cs=Math.cos(yaw),sn=Math.sin(yaw),h=floor(x,z);
    const at=(u,v,w)=>[x+cs*u+sn*w,h+v,z-sn*u+cs*w];
    const curve=(angle,lip,w)=>at(Math.cos(angle)*(r+lip),y+Math.sin(angle)*(rise+lip),w);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
      const left=curve(a,0,depth/2),right=curve(b,0,depth/2);
      for(const s of [-1,1]){
        const w=s*depth/2;
        quad(curve(a,0,w),curve(b,0,w),at(Math.cos(b)*r,top,w),at(Math.cos(a)*r,top,w),stone);
        const v=w+s*.025;
        quad(curve(a,0,v),curve(b,0,v),curve(b,.115,v),curve(a,.115,v),i%4===0?light:'#d6c4a8');
      }
      quad(left,right,curve(b,0,-depth/2),curve(a,0,-depth/2),trim);
    }
  }
  function canopy(x,z,y,r,d,height,tint,facets=4){
    const h=floor(x,z)+y,apex=[x,h+height,z];
    for(let i=0;i<facets;i++){
      const point=n=>{const a=(n+.5)*Math.PI*2/facets;return [x+r*Math.cos(a),h,z+d*Math.sin(a)];};
      const a=point(i),b=point(i+1),c=[(a[0]+b[0])/2,h-.07,(a[2]+b[2])/2];
      quad(a,b,[b[0],h-.12,b[2]],[a[0],h-.12,a[2]],tint);
      quad(a,apex,apex,c,tint);quad(c,apex,apex,b,i%2===0?tint:facets===4?'#344576':'#965e5b');
    }
  }
  function finish(){
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.83,side:T.DoubleSide}));
    mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
  }
  return {arch,canopy,finish};
}

function lettering(text,plaque=false){
  return (g,w,h)=>{
    const sx=w/900,sy=h/200;g.scale(sx,sy);
    const grad=g.createLinearGradient(0,0,0,200);
    grad.addColorStop(0,plaque?'#8f2626':'#d6c3a9');grad.addColorStop(.57,plaque?'#a13731':'#d2bfa4');grad.addColorStop(1,plaque?'#792624':'#c8b397');
    g.fillStyle=grad;g.fillRect(0,0,900,200);
    if(!plaque){
      g.strokeStyle='#a79278';g.lineWidth=3;g.beginPath();
      const path=[[28,37],[48,37],[48,23],[852,23],[852,37],[872,37],[872,163],[852,163],[852,177],[48,177],[48,163],[28,163]];
      path.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.stroke();
    }
    g.textAlign='center';g.textBaseline='middle';
    g.font=plaque?'600 106px "Noto Sans CJK SC",sans-serif':'bold 101px "Noto Serif CJK SC",serif';
    for(const [dx,dy,c] of [[1,3,plaque?'#63211d':'#f0dfc2'],[0,0,plaque?'#fff0d5':'#504438']]){
      g.fillStyle=c;g.fillText(text,450+dx,101+dy,800);
    }
  };
}
function booth(k,ctx,m,x,z){
  const {T,root,materials,floor}=ctx,h=floor(x,z),w=3.35,d=2.89;
  const box=(dx,y,dz,...args)=>k.box(x+dx,y+h-floor(x+dx,z+dz),z+dz,...args);
  k.solid(x,z,w/2,d/2,4.32);
  box(0,.20,0,w+.22,.42,d+.20,base);box(0,.62,0,w,.52,d,stone);
  box(0,.92,0,w+.09,.12,d+.09,light);
  const glass=new T.MeshPhysicalMaterial({color:0x78908a,metalness:.06,roughness:.19,transparent:true,opacity:.39,depthWrite:false,side:T.DoubleSide});
  for(let side=0;side<4;side++){
    const a=side*Math.PI/2,cs=Math.cos(a),sn=Math.sin(a),front=side%2?w/2:d/2,span=side%2?d:w;
    const at=(u,v)=>[cs*u+sn*v,-sn*u+cs*v],frame=(u,y,v,ww,hh,dd,c)=>{const [X,Z]=at(u,v);box(X,y,Z,ww,hh,dd,c,a);};
    const radius=span*.296,[dx,dz]=at(0,front);
    for(const sign of [-1,1]){
      const pillar=span/2-radius;
      frame(sign*(radius+pillar/2),1.95,front,pillar,2.10,.26,stone);
      frame(sign*(radius+.07),1.81,front+.1,.115,1.73,.10,light);
      frame(sign*(span*.44),2.96,front+.07,.33,.16,.33,light);
    }
    m.arch(x+dx,z+dz,2.42+h-floor(x+dx,z+dz),radius,.44,3.08,.27,a);
    const pane=new T.Mesh(materials.panel,glass);pane.rotation.y=a;
    const [px,pz]=at(0,front-.11);pane.position.set(x+px,h+1.89,z+pz);pane.scale.set(radius*2,1.95,1);root.add(pane);
    frame(0,1.91,front-.10,.045,1.91,.07,iron);frame(0,2.28,front-.10,2*radius,.044,.07,iron);
    for(const sign of [-1,1])frame(sign*radius,1.73,front-.10,.04,1.58,.07,iron);
  }
  for(const [y,H,over,c] of [[3.10,.16,.10,light],[3.46,.58,0,stone],[3.78,.10,.11,trim],[3.88,.12,.22,light],[3.99,.11,.34,stone],[4.07,.055,.38,base]]){
    box(0,y,0,w+over,H,d+over,c);
  }
  for(const side of [-1,1])box(side*1.39,3.46,1.46,.36,.37,.08,light);
  k.face(x,3.46+h-floor(x,z+1.46),z+1.46,2.30,.43,lettering('华地物业租售中心',true),0,false,512);
}
function wall(k,m,x,z,width,inscription){
  const h=inscription?2.52:2.12;
  const b=(u,y,v,...args)=>k.box(x+u,y,z+v,...args);
  for(const [y,H,over,c] of [[.25,.50,.02,base],[.56,.14,.09,light],[h-.03,.14,.075,trim],[h+.08,.10,.19,light]]){
    b(0,y,0,width+over,H,.43+over,c);
  }
  for(const sign of [-1,1]){
    const u=sign*(width/2-.29);b(u,h*.52,0,.59,h,.51,stone);b(u,h*.54,.27,.34,h*.62,.065,light);
    b(u,h+.10,0,.76,.12,.66,light);
  }
  if(inscription){
    b(0,(h+.52)/2,0,width-.70,h-.56,.41,stone);
    k.face(x,1.55,z+.215,width-1.02,1.27,lettering(inscription));
  }else{
    const count=3,span=(width-1.2)/count,r=Math.min(.57,span*.31);
    for(let i=0;i<count;i++){
      const u=(i-1)*span;
      m.arch(x+u,z,1.19,r,.47,h-.10,.40);
      for(const sign of [-1,1])b(u+sign*(r+(span/2-r)/2),1.29,0,span/2-r,1.48,.40,stone);
      for(let j=-2;j<=2;j++){const xx=j*r*.38,top=1.19+.43*Math.sqrt(1-(xx/r)**2);b(u+xx,(top+.56)/2,0,.030,top-.56,.052,iron);}
      b(u,.96,0,r*2,.042,.055,iron);
    }
  }
  k.solid(x,z,width/2,.27,h);
}
function hedge(k,x,z,w,d,seed){
  k.box(x,.17,z,w,.30,d,'#b4a38e');k.box(x,.34,z,w-.1,.09,d-.12,'#635646');
  const cols=Math.ceil(w/.77),rows=Math.ceil(d/.60);
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const u=x+w*((i+.5)/cols-.5),v=z+d*((j+.5)/rows-.5),n=Math.abs(Math.sin((i+1)*91+j*7+seed));
    k.shrub(u,v,w/cols*1.35,.39+n*.21,d/rows*1.31,j===0?'camphor':'osmanthus',seed*19+i*8+j,.36);
  }
  k.solid(x,z,w/2,d/2,.70);
}
function globe(k,x,z){
  k.cyl(x,.66,z,.09,1.24,.09,iron);k.cyl(x,1.33,z,.20,.10,.20,base);
  k.ball(x,1.54,z,.31,.33,.31,'#f2e5c6');
}
function island(k,x,z){
  k.cyl(x,.16,z,3.18,.26,4.46,'#b8a88d');k.cyl(x,.30,z,3.02,.08,4.30,'#766848');
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9;
    k.shrub(x+1.15*Math.cos(a),z+1.64*Math.sin(a),.81,.53,.85,i%4?'osmanthus':'camphor',i+51,.34);
  }
  k.shrub(x,z-.14,2.22,1.54,2.08,'osmanthus',83,.34);
  k.solid(x,z,1.33,1.89,1.78);
}
function propertyDesk(k,x,z){
  k.box(x,1.12,z,1.58,.11,.66,'#907a60');k.box(x+.27,1.43,z,.54,.32,.08,'#3c4541');
  k.box(x+.27,1.22,z,.12,.18,.08,iron);
}
function shade(k,m,x,z,market=false){
  if(market){
    k.cyl(x,1.19,z,.057,2.12,.057,iron);m.canopy(x,z,2.36,1.10,1.10,.34,'#a76c69',8);
  }else{
    for(const dx of [-1.04,1.04])for(const dz of [-.85,.85])k.cyl(x+dx,1.08,z+dz,.045,2.12,.045,'#b1b1ac');
    m.canopy(x,z,2.17,1.53,1.27,.58,'#3c568e');
  }
}
function approachPaint(k,{floor},x,z){
  const paint=(x1,z1,x2,z2)=>{
    const dx=x2-x1,dz=z2-z1,run=Math.hypot(dx,dz),X=(x1+x2)/2,Z=(z1+z2)/2;
    const dy=floor(x2,z2)-floor(x1,z1);
    k.box(X,.205+(floor(x1,z1)+floor(x2,z2))*.5-floor(X,Z),Z,.045,.012,Math.hypot(run,dy),'#bcaa72',Math.atan2(dx,dz),-Math.atan2(dy,run));
  };
  const w=1.63,d=1.91;
  for(const sign of [-1,1]){
    paint(x-w,z+sign*d,x+w,z+sign*d);paint(x+sign*w,z-d,x+sign*w,z+d);
    paint(x-w,z+sign*d,x+w,z-sign*d);
  }
}
function panelPrint(ctx,leaf,width,sign){
  const {T,materials}=ctx,canvas=document.createElement('canvas');canvas.width=512;canvas.height=76;
  const g=canvas.getContext('2d');g.fillStyle=sign>0?'#436d69':'#8b523c';g.fillRect(0,0,512,76);
  g.fillStyle='#ead7ad';g.fillRect(16,13,3,50);
  g.font='bold 29px "Noto Serif CJK SC",serif';g.fillText(sign>0?'华地 · 润园':'文明出行',32,44);
  g.font='12px sans-serif';g.fillText('HUADI   /   RUN YUAN',35,62);
  g.strokeStyle='#c6b590';g.lineWidth=2;g.beginPath();g.moveTo(241,62);
  for(let i=0;i<13;i++){const x=243+i*19,y=54-(i*17%36);g.lineTo(x,y);g.lineTo(x+11,y);g.lineTo(x+11,62);}g.stroke();
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const printed=new T.Mesh(materials.panel,new T.MeshStandardMaterial({map:tex,roughness:.81}));
  printed.position.set(sign*width/2,.8,.056);printed.scale.set(width-.15,.59,1);leaf.add(printed);
}
export function southElevation(k,ctx){
  const m=masonry(ctx);
  booth(k,ctx,m,0,-1.85);propertyDesk(k,0,-1.28);
  wall(k,m,-13.1,2.07,8.6);wall(k,m,13.05,1.95,8.7);
  hedge(k,-13.0,3.13,7.4,1.36,1);hedge(k,13.14,3.02,7.80,1.43,5);
  shade(k,m,-1.35,2.84);shade(k,m,.91,1.36,true);
  k.box(-1.36,.85,2.56,1.39,.075,.56,'#a48d6b');
  for(const u of [-1.93,-.79])k.box(u,.47,2.56,.065,.73,.48,iron);
  hedge(k,.25,-.10,1.55,.88,3);
  for(const [u,v,r] of [[.68,.6,.9],[-.52,.38,.62]]){
    k.shrub(u,v,r*1.05,.91,r,'osmanthus',u*81,.34);
  }
  approachPaint(k,ctx,5.05,4.96);
  m.finish();
}
// Folding street-side panels retract into their posts as the player approaches.
function driveway(k,{T,root,materials,floor},ends){
  const leaves=ends.map(([x,sign,width])=>{
    const z=.06;
    k.box(x,.77,z,.33,1.46,.35,'#7c776b');k.box(x,1.51,z,.38,.08,.39,light);k.solid(x,z,.17,.18,1.55);
    const leaf=new T.Group();leaf.position.set(x,floor(x,z)+.17,z);root.add(leaf);
    const make=(u,y,w,h,depth,color)=>{
      const part=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color,roughness:.72}));
      part.position.set(sign*u,y,0);part.scale.set(w,h,depth);leaf.add(part);part.castShadow=true;
    };
    make(width/2,.79,width,.67,.092,sign>0?'#5e887e':'#946750');
    panelPrint({T,materials},leaf,width,sign);
    for(const y of [.43,1.17])make(width/2,y,width,.062,.11,iron);
    for(let i=0;i<5;i++)make(.09+(width-.18)*i/4,.75,.053,1.22,.13,'#9f9c90');
    return {x,sign,width,leaf,open:0};
  });
  return {
    update(time,dt,near,weather,x,z,driving){
      for(const l of leaves){
        const center=l.x+l.sign*l.width/2;
        const approach=Math.abs(x-center)<l.width/2+1.1&&Math.abs(z)<(driving?10:4.4);
        l.open=Math.max(0,Math.min(1,l.open+(approach?1:-1)*dt*1.7));l.leaf.scale.x=1-l.open*.95;
      }
    },
    blocks(x,z,yaw,car){
      const rx=car?1.02*Math.abs(Math.cos(yaw))+2.15*Math.abs(Math.sin(yaw)):.4;
      const rz=car?2.15*Math.abs(Math.cos(yaw))+1.02*Math.abs(Math.sin(yaw)):.4;
      return Math.abs(z-.06)<rz+.08&&leaves.some(l=>{
        const u=(x-l.x)*l.sign;return u>-rx&&u<l.width*l.leaf.scale.x+rx;
      });
    }
  };
}
function sideEntry(k,ctx,north){
  const m=masonry(ctx);
  // Offset the west pavilion to leave the existing central walk through to the courtyard.
  const x=north?0:-3.55;
  booth(k,ctx,m,x,-1.66);propertyDesk(k,x,-1.06);
  if(north){
    wall(k,m,-11.05,.24,7.75,'华 地 · 润 园');wall(k,m,10.95,.24,7.75,'HUADI · RUN YUAN');
    hedge(k,-11.0,1.93,7.63,2.36,5);hedge(k,10.94,1.93,7.55,2.36,1);island(k,0,2.27);
    for(const s of [-1,1]){
      for(let i=0;i<12;i++)k.box(s*11.0+(i-5.5)*.60,.62,3.20,.043,.62,.045,'#e7e0d1');
      k.box(s*11.0,.63,3.20,6.94,.045,.045,'#e7e0d1');
    }
    for(const dx of [-1.43,1.43]){
      k.ball(dx,3.62,-.01,.49,.47,.49,'#bb5542');k.cyl(dx,3.32,-.01,.066,.24,.066,'#c29752');
    }
  }else{
    wall(k,m,-10.61,.32,7.0);wall(k,m,10.65,.32,6.8);
    hedge(k,-10.6,1.55,6.88,1.27,6);hedge(k,10.62,1.56,6.62,1.25,2);
    for(const s of [-1,1]){k.box(s*6.86,1.08,.34,.60,2.13,.64,stone);k.box(s*6.86,2.14,.34,.72,.13,.76,light);globe(k,s*6.86,-.62);}
    shade(k,m,x-.8,.96);
  }
  approachPaint(k,ctx,north?4.45:1.0,4.42);
  m.finish();
  return driveway(k,ctx,north?[[-6.44,1,4.42],[6.44,-1,4.42]]:[[3.88,-1,5.01]]);
}
export const perimeterEntries=[
  {key:'runyuanWestGate',name:'华地润园 · 西门（莲花路）',x:447.0,z:-159.10,yaw:-1.57,spawn:[435.1,-158.8,1.595],build:(k,c)=>sideEntry(k,c,false)},
  {key:'runyuanNorthGate',name:'华地润园 · 北门（芙蓉路）',x:647.6,z:-307.1,yaw:Math.PI,spawn:[647.7,-328.2,-.0047],build:(k,c)=>sideEntry(k,c,true)}
];

// The new wings replace the corresponding spans in the original perimeter, including their collisions.
export const gateTrees=[[615.1,-36.3],[644.3,-37.9],[646.3,-42.3],[634.9,-302.6],[660.1,-302.7],[632.0,-297.6],[662.4,-298.4]];
export function gateFence(){
  return {
    north:[[[466,-307.4],[602,-307.1],[632.8,-307.1]],[[662.5,-307.1],[817.8,-307]]],
    south:[[[819.3,-34.5],[719,-33.9],[646.75,-33.08]],[[612.0,-32.73],[543.7,-32],[433.3,-31.6]]],
    west:[[[433.3,-31.6],[445.18,-144.97]],[[448.84,-173.21],[466,-307.4]]]
  };
}
