// World geometry is shared by the driver, NPCs, the camera and the booth
// clearances. All local offsets use the approaching driver's right as +X.
import {plazaTrack,toWorld,plazaRise} from './expressway-kit.js';
const font='"Noto Sans CJK SC","Microsoft YaHei","PingFang SC",sans-serif';
const grey='#c4cccd',white='#ecf0eb',frame='#566872',black='#192629',yellow='#f2bc36';

function pavement(T,root,k,p,ground){
  const {rows,lanes,islands}=p.layout,xyz=[],colors=[];
  const color=new T.Color();
  function level(u,r){
    const [x,z]=toWorld(p,u,r.v);
    const base=ground(x,z);
    return base-p.y+plazaRise(p,r,base)+.153;
  }
  function strip(a,b,u,v,U,V,paint,dy=0){
    const vertex=(u,r)=>xyz.push(u,level(u,r)+dy,r.v);
    vertex(u,a);vertex(U,b);vertex(v,a);vertex(U,b);vertex(V,b);vertex(v,a);
    color.set(paint);
    while(colors.length<xyz.length)colors.push(color.r,color.g,color.b);
  }
  function along(r,x){return r.center+(1-r.spread)*x;}
  function line(a,b,x,X,width,paint){
    strip(a,b,x-width/2,x+width/2,X-width/2,X+width/2,paint,.026);
  }
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],v=(a.v+b.v)/2;
    const edge=(r,j)=>r.left+(r.right-r.left)*j/16;
    const under=Math.abs(v)<p.layout.depth*.5,slab=Math.abs(v)<34;
    for(let j=0;j<16;j++)strip(a,b,edge(a,j),edge(a,j+1),edge(b,j),edge(b,j+1),
      under?'#7f817d':slab?(j%4?'#a6a49d':'#a4a29c'):'#656a69');
    if(slab){
      const start={...a,v:a.v+.038};
      strip(a,start,a.left,a.right,a.left,a.right,under?'#646662':'#85867f',.009);
    }
    for(const side of ['left','right']){
      const d=side==='left'?.32:-.32;
      line(a,b,a[side]+d,b[side]+d,.153,white);
      const x=a[side],X=b[side];
      const drop=Math.max(level(x,a)+p.y-ground(...toWorld(p,x,a.v)),level(X,b)+p.y-ground(...toWorld(p,X,b.v)));
      if(drop>.12){
        // A vertical skirt follows the grade along both edges.
        const y=level(x,a),Y=level(X,b),low=Math.min(y,Y)-drop-.42;
        xyz.push(x,y,a.v,X,Y,b.v,x,low,a.v,X,Y,b.v,X,low,b.v,x,low,a.v);
        color.set('#8d9492');while(colors.length<xyz.length)colors.push(color.r,color.g,color.b);
      }
      if(drop>.75||Math.abs(v)<p.layout.depth/2+6){
        const y=level(x,a),Y=level(X,b);
        k.rod(x,y+.53,a.v,X,Y+.53,b.v,.17,'#c7cecc');
        k.cyl(x,y+.245,a.v,.13,.67,.13,grey);
        k.box(x,y+.67,a.v,.15,.087,.13,yellow);
      }
    }
    if(Math.abs(v)<12||Math.max(a.spread,b.spread)>.57)continue;
    for(const x of islands.slice(1,-1)){
      if(Math.abs(v)>26&&i%2)continue;
      const offset=Math.max(0,p.layout.island/2-(Math.abs(v)-12)*.084);
      line(a,b,along(a,x)-offset,along(b,x)-offset,.132,white);
      if(offset>.1)line(a,b,along(a,x)+offset,along(b,x)+offset,.13,white);
    }
  }
  // A separate arrow on each open channel. Trim the shafts before merging.
  for(const lane of lanes){
    const a=plazaTrack(p,18),b=plazaTrack(p,24);
    a.v=18;b.v=24;
    const x=along(a,lane.x),X=along(b,lane.x);
    line(a,b,x,X,.19,white);
    for(const s of [-1,1])line(a,{...plazaTrack(p,20),v:20},x,x+s*.71,.21,white);
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geom.computeVertexNormals();
  // In local coordinates the approach runs from -Z towards +Z during meshing.
  const mesh=new T.Mesh(geom,new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide}));
  mesh.name='收费广场 · 渐宽与合流';mesh.userData.plaza=true;mesh.receiveShadow=true;root.add(mesh);
}

export function tollPlaza(T,k,root,p,ground){
  const {lanes,islands,left,right,style,depth,roof,letters,glass,fitted}=p.layout;
  pavement(T,root,k,p,ground);
  const span=right-left,center=(left+right)/2,lip=depth/2;
  const top=6.66,front=lip+.35;
  const cache=new Map();
  function face(key,x,y,z,w,h,draw,bare=false,yaw=0,px=384){
    const copy=cache.get(key);
    if(copy){
      const panel=copy.clone();panel.position.set(x,y,z);panel.rotation.y=yaw;root.add(panel);return;
    }
    k.face(x,y,z,w,h,(g,W,H)=>{
      const text=(s,u,v,size,max,color)=>{
        g.textAlign='center';g.textBaseline='middle';g.font='900 '+Math.round(size*H)+'px '+font;
        g.fillStyle=color;g.fillText(s,W*u,H*v,max*W);
      };
      draw(g,W,H,text);
    },yaw,true,px);
    const panel=root.children.at(-1);
    if(bare)panel.material.alphaTest=.38;
    cache.set(key,panel);
  }
  const title=[...p.name.replace(/收费站$/,'')];
  const pitch=Math.min(7.7,(span-2)/Math.max(1,title.length));
  if(!fitted){
    k.box(center,top+.18,0,span+.28,.74,depth,roof);
    k.box(center,top-.2,0,span+.16,.15,depth-.08,frame);
    k.box(center,top+.58,0,span+.56,.12,depth+.2,grey);
    for(let i=left;i<right;i+=1.27)k.box(i,top+.67,0,.055,.083,depth,'#7893a2');
    for(const z of [-lip,lip]){
      k.box(center,top+.14,z,span+.35,.82,.21,grey);
      k.box(center,top-.28,z,span+.35,.08,.26,'#74899b');
      for(let x=left+1;x<right;x+=1.45)k.box(x,top+.15,z,.023,.81,.223,'#7d8e92');
    }
  }
  // Individually mounted lettering on roof frames, rather than a flat fascia label.
  for(const [j,letter] of title.entries()){
    const x=center+(j-(title.length-1)/2)*pitch,z=lip-.65;
    const h=2.92,w=Math.min(pitch*.9,2.92);
    for(const side of [-1,1]){
      const X=x+side*w/2;
      k.box(X,8.72,z,.072,h+.08,.072,frame);
      k.rod(X,7.35,z-1.74,X,9.89,z,.072,frame);
      k.box(x,8.72+h*side/2,z,w,.064,.064,frame);
    }
    for(const off of [-.73,0,.73])k.box(x,8.72+off,z,w,.034,.05,frame);
    face('letter'+letter,x,8.79,z+.077,w+.15,h+.16,(g,W,H,text)=>{
      text(letter,.512,.486,.94,.978,'#733926');text(letter,.50,.468,.94,.97,letters);
    },true,0,256);
  }
  for(const side of [-1,1]){
    const z=side*(front+.84);
    k.box(center,6.45,z,span-.79,.19,.21,frame);
    for(const x of islands)k.box(x,6.46,side*(front+.125),.147,.166,1.68,grey);
  }
  // Yellow fascia signs, black LED lane boards and green arrows correspond
  // one for one to passable channels. No simulated closures.
  for(const [j,lane] of lanes.entries()){
    const x=lane.x,tag=lane.label,mixed=tag.includes('人工');
    k.box(x,6.91,front,3.06,.72,.09,'#927136');
    face('tag'+tag,x,6.91,front+.05,2.96,.656,(g,W,H,text)=>{
      g.fillStyle='#f7be38';g.fillRect(0,0,W,H);text(tag,.5,.46,.70,.94,'#172122');
    });
    const Z=front+.85;
    k.box(x,5.98,Z,3.83,.91,.23,black);
    face('lane'+tag,x,5.98,Z+.12,3.76,.83,(g,W,H,text)=>{
      g.fillStyle='#081717';g.fillRect(0,0,W,H);
      const ink=mixed?'#63efad':'#ffcd55';
      g.shadowColor=ink;g.shadowBlur=H*.034;
      text(tag,.396,.465,.626,.728,ink);
      g.translate(.868*W,.5*H);g.scale(H,H);g.fillStyle='#4fff85';
      g.beginPath();
      for(const [a,b] of [[-.078,-.35],[.078,-.35],[.078,.054],[.265,-.102],[.265,.10],[0,.356],[-.265,.10],[-.265,-.102],[-.078,.054]])g.lineTo(a,b);
      g.fill();
    });
    for(const t of [-1,1]){
      k.box(x+t*1.55,6.48,Z,.057,.5,.07,grey);
      k.box(x+t*.87,5.40,Z,.22,.18,.34,black);
      k.box(x,6.33,t*3.5,1.9,.082,.32,white);
    }
    const edge=islands[j+1];
    k.box(edge,1.26,-4.14,.52,1.47,.48,'#e78a29');
    for(let n=0;n<10;n++)k.box(edge-.052*n,2.08+.304*n,-4.14,.15,.316,.113,n%2?'#f7f6eb':'#bd3830',0,0,.17);
  }
  for(const [j,x] of islands.entries()){
    const w=p.layout.island;
    k.box(x,.206,0,w,.44,23.6,'#c3c1b4');
    for(const side of [-1,1]){
      k.box(x,.68,side*10.32,w-.089,.78,3.27,'#dbc7a0');
      face('stripe'+side,x,.683,side*12.02,w-.06,.846,(g,W,H)=>{
        g.fillStyle='#f6b832';g.fillRect(0,0,W,H);g.fillStyle='#232a2d';
        g.transform(1,0,.72,1,0,0);
        for(let i=-4;i<6;i++)g.fillRect(i*W/4,0,W/8,H);
      },false,side>0?0:Math.PI,192);
      for(const f of [-1,1])for(let i=0;i<6;i++)k.box(x+f*(w*.5-.04),.674,side*(9+i*.51),.06,.755,.43,
        i%2?black:yellow,0,.37);
      const z=side*4.24;
      k.cyl(x,3.62,z,.49,6.63,.49,grey);k.cyl(x,.94,z,.58,1.18,.58,frame);
      if(style==='wing')for(const f of [-1,1])k.rod(x,5.07,z,x+f*1.74,6.44,z,.225,grey);
      if(style==='cable'&&j%2===0){
        k.cyl(x,8.16,z,.23,2.64,.23,grey);
        for(const f of [-1,1])k.rod(x,9.33,z,x+f*2.61,7.44,z,.05,frame);
      }
      k.cyl(x,3.275,side*(front+.84),.17,6.37,.17,grey);
    }
    if(j<lanes.length){
      const to=lanes[j];
      if(to.label.includes('人工')||j%3===1){
        k.box(x,1.08,0,1.64,1.62,3.48,'#889eab');
        k.box(x,1.7,0,1.67,.125,3.51,'#ddaf54');
        k.box(x,2.32,0,1.642,1.02,3.48,glass);
        k.box(x,2.89,0,1.78,.17,3.66,grey);
        for(const side of [-1,1])for(const z of [-1.69,0,1.69])k.box(x+side*.809,2.29,z,.077,1.12,.09,grey);
        k.box(x+.84,1.77,.58,.34,.10,1.4,grey);
      }else{
        k.box(x,1.19,.68,.77,1.81,.9,frame);k.box(x,2.18,.68,.78,.19,.91,grey);
      }
      const z=9.69;
      k.box(x,1.73,z,.10,2.6,.12,frame);
      k.box(x,2.84,z,1.04,1.77,.12,black);
      face('warning',x,2.84,z+.072,.98,1.68,(g,W,H,text)=>{
        g.fillStyle='#ffc13c';g.fillRect(0,0,W,H);
        text('减速',.5,.197,.239,.88,'#152330');
        text('慢行',.5,.475,.239,.88,'#152330');
        text('保持车距',.5,.816,.157,.92,'#152330');
      },false,0,128);
      k.box(x,1.31,6.10,.51,1.73,.52,'#de8f2c');
      k.box(x,2.17,6.10,.51,.45,.52,black);
      k.ball(x,2.15,6.375,.196,.196,.052,'#55e28f');
    }
    for(const side of [-1,1]){
      const v=side*12.9,r=plazaTrack(p,v);
      const [X,Z]=toWorld(p,x,v),base=ground(X,Z),y=base-p.y+.153+plazaRise(p,r,base);
      k.cyl(x,y+.396,v,.60,.79,.60,'#e87a24');
      for(const t of [.20,.51])k.cyl(x,y+t,v,.61,.15,.61,white);
    }
  }
}
