import {day,actor,walk} from '../gameplay/daily-life.js';
import {constructionLift} from '../buildings/construction-lift.js';
import {printBoard} from './landmark-kit.js';

const clampLunch=n=>Math.max(0,Math.min(1,n));
export function samsWorksite(k,{T,root,materials,seated,floor,media,audio}){
  const concrete=['#aaa79c','#b9b3a7','#a19f97'],clay='#9d7662',steel='#766153',yellow='#c9a02e',blue='#365a74';
  function shell(cx,cz,w,d,floors){
    const step=2.96,height=step*floors;
    k.solid(cx,cz,w*.5+.25,d*.5+.25,height+.5);
    k.box(cx,.29,cz,w+1.2,.54,d+1.2,'#939388');
    for(let j=0;j<floors;j++){
      const y=.58+j*step,cap=concrete[j%3];
      k.box(cx,y,cz,w,.25,d,cap);
      for(const side of [-1,1]){
        k.box(cx,y+.06,cz+side*d/2,w,.36,.23,'#a7a49a');
        for(let col=0;col<=5;col++){
          const x=cx-w/2+col*w/5;
          k.box(x,y+1.48,cz+side*(d/2-.26),.58,2.96,.59,cap);
          if(j<floors-2&&col<5){
            k.box(x+w/10,y+.60,cz+side*(d/2-.26),w/5-.56,.91,.23,clay);
            if((j+col)%4!==0)k.box(x+.85,y+1.81,cz+side*(d/2-.27),1.18,1.61,.21,clay);
          }
        }
        k.box(cx+side*(w/2-.25),y+1.48,cz,.57,2.96,.64,cap);
      }
      k.box(cx-2.3,y+1.47,cz,3.9,2.94,.32,'#918f86');k.box(cx-.42,y+1.47,cz-1.66,.31,2.94,3.65,cap);
      if(j>=floors-2)for(let i=0;i<=7;i++){
        const x=cx-w/2+i*w/7;
        k.cyl(x,y+.67,cz+d/2+.11,.038,1.15,.038,yellow);
        if(i<7)for(const h of [.52,1.11])k.box(x+w/14,y+h,cz+d/2+.11,w/7,.033,.035,yellow);
      }
    }
    k.box(cx,height+.48,cz,w+.34,.24,d+.34,concrete[1]);
    for(let i=0;i<6;i++)for(const dir of [-1,1])for(const shift of [-.115,.115]){
      const x=cx-w/2+(w*i)/5+shift;
      k.cyl(x,height+1.16,cz+dir*(d/2-.27),.033,1.30,.033,steel);
    }
    // Scaffolding and scaffold netting cover selected bays. The open sections expose the structure.
    const z=cz+d/2+.61,span=w*.52,start=cx-w/2-.12;
    for(let i=0;i<=7;i++){
      const x=start+i*span/7;k.cyl(x,height*.5,z,.069,height,.069,'#63736e');
      if(i<7)for(let j=0;j<floors-1;j++)k.rod(x,.58+j*step,z,x+span/7,.58+(j+1)*step,z,.040,'#76877c');
    }
    for(let j=1;j<floors;j++)k.box(start+span/2,j*step+.6,z,span,.066,.07,'#7b8d80');
    const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
    g.fillStyle='#427d6d';g.fillRect(0,0,64,64);g.fillStyle='#609884';g.fillRect(0,0,2,64);
    for(let i=0;i<64;i+=5)for(let j=0;j<64;j+=5)g.clearRect(i+1,j+1,2,2);
    const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=1000;tex.repeat.set(4,6);tex.colorSpace=T.SRGBColorSpace;
    const net=new T.Mesh(materials.panel,new T.MeshStandardMaterial({map:tex,alphaTest:.45,roughness:1,side:T.DoubleSide}));
    net.scale.set(span,height*.64,1);net.position.set(start+span/2,floor(cx,cz)+height*.55,z+.04);root.add(net);
  }
  shell(-19,-8,26,16,7);shell(17,4,21,13.4,4);
  // The lift mast is fixed to the taller shell. Its landing gates line up with the open slabs.
  const lx=-19+13+.73,lz=-6;
  for(const dx of [-.40,.40])k.box(lx+dx,10.9,lz,.09,21.8,.09,'#8a7870');
  for(let j=0;j<21;j++)k.rod(lx-.39,j+.35,lz,lx+.39,j+1.31,lz,.043,'#8a7870');
  const hoist=new T.Group();hoist.position.set(lx+1.15,1,lz);root.add(hoist);
  const hoistMetal=new T.MeshStandardMaterial({color:'#b76c42',roughness:.72});
  function cage(x,y,z,w,h,d){const part=new T.Mesh(materials.unit,hoistMetal);part.position.set(x,y,z);part.scale.set(w,h,d);hoist.add(part);}
  cage(0,0,0,1.88,.15,2.60);cage(0,2.06,0,1.92,.13,2.66);
  for(const dx of [-.84,.84])for(const dz of [-1.18,1.18])cage(dx,1.03,dz,.09,2.01,.09);
  for(let i=0;i<11;i++)cage(.86,1.04,-1.14+i*.229,.045,1.91,.028);
  for(let i=0;i<7;i++)cage(.86,.25+i*.25,0,.046,.025,2.38);
  const tx=-1.7,tz=-2,tall=28.5;
  for(const x of [-.85,.85])for(const z of [-.85,.85])k.box(tx+x,tall/2,tz+z,.14,tall,.14,yellow);
  for(let y=.4;y<tall-1;y+=2)for(const dir of [-1,1]){
    k.rod(tx-.85,y,tz+dir*.85,tx+.85,y+1.94,tz+dir*.85,.09,yellow);
    k.rod(tx+dir*.85,y,tz-.85,tx+dir*.85,y+1.94,tz+.85,.09,yellow);
    k.box(tx,y,tz+dir*.85,1.8,.09,.09,yellow);
  }
  k.solid(tx,tz,1.25,1.25,tall);k.box(tx,.40,tz,2.9,.72,2.9,'#898a81');
  const arm=new T.Group();arm.position.set(tx,floor(tx,tz)+tall,tz);root.add(arm);
  const coat=new T.MeshStandardMaterial({color:yellow,roughness:.65}),cableMat=new T.MeshStandardMaterial({color:'#545956',roughness:.8});
  const armParts=[];
  function beam(x,y,z,X,Y,Z,d){
    const dx=X-x,dy=Y-y,dz=Z-z,len=Math.hypot(dx,dy,dz),pose=new T.Object3D();
    pose.position.set((x+X)/2,(y+Y)/2,(z+Z)/2);pose.rotation.set(Math.acos(dy/len),Math.atan2(dx,dz),0,'YXZ');
    pose.scale.set(d,len,d);pose.updateMatrix();armParts.push(pose.matrix.clone());
  }
  for(const z of [-.67,.67])beam(-8.6,0,z,27.6,0,z,.13);
  beam(-8.6,1.43,0,27.6,1.43,0,.13);
  for(let x=-8.6;x<27.5;x+=2.25)for(const side of [-1,1]){
    beam(x,0,side*.67,x+1.13,1.43,0,.078);beam(x+1.13,1.43,0,x+2.25,0,side*.67,.078);
  }
  beam(0,.63,0,0,4.1,0,.19);beam(0,4.1,0,20,1.43,0,.059);beam(0,4.1,0,-8,1.43,0,.065);
  const lattice=new T.InstancedMesh(materials.round,coat,armParts.length);
  armParts.forEach((matrix,i)=>lattice.setMatrixAt(i,matrix));lattice.castShadow=true;arm.add(lattice);
  function armBox(x,y,z,w,h,d,color){
    const mesh=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color,roughness:.74}));
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);arm.add(mesh);return mesh;
  }
  for(let i=0;i<4;i++)armBox(-8.1+i*.61,.30,0,.55,1.55,1.92,'#8c8d84');
  armBox(1.8,.33,1.1,1.4,1.7,1.25,'#d6bf73');armBox(1.8,.57,1.74,1.10,.80,.03,'#4f6a70');
  const trolley=armBox(12,-.24,0,1.19,.40,1.21,'#7d785e');
  const cable=new T.Mesh(materials.round,cableMat);arm.add(cable);
  const hook=armBox(12,-6,0,.33,.48,.29,'#c6a539');
  // Corrugated east and south hoardings turn into the site at the gate, leaving the public street open.
  const fence='#527971';
  for(const [i,x] of [-33,-24,-15,22,31].entries()){
    k.box(x,1.38,27.138,6.15,1.77,.048,'#859089');
    media.indoor(root,x,floor(x,27.17)+1.38,27.17,0,6.02,1.65,[27,47,24,37,20][i],.20);
  }
  for(let x=-39;x<=39;x+=3){
    if(x>=3&&x<=12)continue;
    k.box(x,1.32,27,2.98,2.42,.14,fence);k.box(x,2.55,27,2.99,.075,.19,'#b3ba9c');
    for(let j=-1.31;j<1.4;j+=.29)k.box(x+j,1.32,27.08,.044,2.28,.052,'#628478');
    k.solid(x,27,1.50,.096,2.62);
  }
  for(const side of [-1,1]){
    k.box(side*40.5,1.31,-1,.13,2.42,56,fence);k.solid(side*40.5,-1,.08,28,2.6);
  }
  k.box(0,1.32,-29,81,2.42,.14,fence);k.solid(0,-29,40.5,.08,2.64);
  k.face(-3,1.57,27.116,4.85,1.19,printBoard({tag:'CONSTRUCTION  /  施工现场',title:'住宅工程施工现场',sub:'车辆慢行　　人员登记',color:'#305363'}));
  for(const x of [1.5,13.5]){k.box(x,2.16,27,.43,4.08,.42,blue);k.solid(x,27,.22,.22,4.26);}
  k.box(7.5,4.16,27,12.45,.74,.46,blue);
  k.face(7.5,4.16,27.24,11.7,.62,(g,w,h)=>{
    g.fillStyle='#324f63';g.fillRect(0,0,w,h);g.fillStyle='#f3e8d1';g.textAlign='center';
    g.font='bold '+Math.round(h*.67)+'px sans-serif';g.fillText('住宅项目　施工通道',w/2,h*.75,w*.92);
  });
  for(let i=0;i<11;i++)k.box(7.5,.145,25.1-i*.22,7.8,.07,.07,'#666e66');
  for(let i=0;i<5;i++)for(let j=0;j<3;j++)k.cyl(-9+i*.24,.36+j*.24,19,.20,5.7,.20,'#8b7566',0,Math.PI/2);
  for(let i=0;i<8;i++)k.box(-18,.24+i*.105,18,4,.094,1.7,i%2?'#a59273':'#b59b72');
  const lift=constructionLift({T,root,materials,k,floor,arm,trolley,cable,hook,tx,tz});
  const vest=new T.MeshStandardMaterial({color:'#c4b353',roughness:.87});
  const staff=[0,1].map(i=>{
    const a=seated(i);root.add(a.group);const helmet=new T.Mesh(materials.ball,coat);
    helmet.scale.set(.27,.19,.27);helmet.position.set(0,.10,0);a.rig.head.add(helmet);
    for(const side of [-1,1]){
      const stripe=new T.Mesh(materials.unit,vest);stripe.scale.set(.041,.33,.025);stripe.position.set(side*.106,.33,.105);a.rig.torso.add(stripe);
    }
    return a;
  });
  const kiosk=[10.7,28.1], [kx,kz]=kiosk;
  k.box(kx,1.25,kz,3.3,2.5,1.9,'#bdb79c');k.box(kx,1.38,kz-.97,2.7,1.18,.08,'#4e6459');
  k.box(kx,2.10,kz-1.18,3.5,.16,.75,'#7d9977');
  k.face(kx,2.40,kz-.98,2.91,.45,printBoard({tag:'街角补给',title:'便利小铺',sub:'简餐　饮料　热水',color:'#486555'}),Math.PI,false,256);
  for(let j=0;j<7;j++)k.cyl(kx-.91+j*.29,1.12,kz-1.06,.14,.33,.15,j%2?'#bc9464':'#9db89d');
  const customers=[actor({seated},root,0),actor({seated},root,2)];
  let workTime=null,lastBell=-9;
  return {update(time,dt,near,weather,px,pz){
    const lunch=day.stage===1;workTime??=day.time;
    if(!lunch)workTime+=dt;const dist=Math.hypot(px-lx,pz-lz);
    const service=clampLunch(day.within/8);
    customers.forEach((p,i)=>{p.group.visible=lunch;const x=kx-1+i*.85,z=kz-1.65-(1-service)*(5+i);
     walk(p,time,x,floor(x,z),z,0,service<1?.72:0);});
    if(!lunch&&dist<55&&time-lastBell>3.2&&Math.abs(Math.cos(workTime*.083))>.41){lastBell=time;audio.streetEvent('hoist',1-dist/65);}

    hoist.position.y=.80+Math.max(0,Math.min(1,(1+Math.sin(workTime*.083))*.67-.18))*14.8;
    const {signal}=lift(workTime);
    staff.forEach((a,i)=>{a.group.visible=near<80;if(!a.group.visible)return;
      const cycle=(time*.82+i*5)%22,along=Math.min(cycle,22-cycle);const x=i?9.55:1.72,z=i?11.6+along:15.78;
      if(lunch){const X=x+(kx-.9+i*.89-x)*service,Z=z+(kz-2.65-i*.74-z)*service;
        walk(a,time,X,floor(X,Z),Z,Math.atan2(kx-X,kz-Z),service<1?.74:0);return;}
      a.group.position.set(x,floor(x,z)+.15,z);a.group.rotation.y=i?(cycle<11?0:Math.PI):2.06;
      a.pose({time,stride:(time*.89+i*.34)%1,walk:i?.73:0});
      if(!i){a.rig.head.rotation.x=-.23;a.rig.armR.rotation.x=signal?-1.98:-.82;a.rig.forearmR.rotation.x=-.56+.28*Math.sin(time*3.4);}
    });
  }};
}
