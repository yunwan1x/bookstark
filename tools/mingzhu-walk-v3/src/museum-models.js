const bone=['#c2a57d','#a78967','#d1b78e','#b19470'];
export const bearing=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1]);

function connector(kit,x,y,z,scale,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const point=([u,h,v])=>[x+(u*c+v*s)*scale,y+h*scale,z+(-u*s+v*c)*scale];
  const joint=(p,a,b,c,tone=bone[0])=>kit.ball(...point(p),a*scale,b*scale,c*scale,tone,yaw);
  const span=(a,b,d,tone=bone[1])=>kit.rod(...point(a),...point(b),d*scale,tone);
  return {joint,span,point};
}

function spine(points,t){
  const at=(points.length-1)*t,i=Math.floor(at),f=at-i;
  const p=points[Math.max(0,i-1)],q=points[i],r=points[Math.min(i+1,points.length-1)],s=points[Math.min(i+2,points.length-1)];
  return q.map((b,j)=>.5*(2*b+(-p[j]+r[j])*f+(2*p[j]-5*b+4*r[j]-s[j])*f*f+(-p[j]+3*b-3*r[j]+s[j])*f*f*f));
}

export function dinosaur(kit,{x,y=0,z,scale=1,yaw=0,small=false,bronze=false}){
  const {joint,span,point}=connector(kit,x,y,z,scale,yaw);
  const frame=small?[[-7.5,1.22,0],[-4,1.88,.12],[-2.3,2.69,0],[-.5,2.78,0],[1.5,2.55,0],[2.8,3.31,0],[4.07,3.68,0]]
    :[[-10,.96,.72],[-7,2.26,.20],[-4,3.53,0],[-2.6,4.25,0],[0,4.59,0],[2.5,4.51,0],
      [3.98,5.47,0],[6.25,6.63,.32],[7.78,7.85,.50],[9.25,8.52,.58]];
  const coat=small?'#6a6d50':'#68735b',shade='#565e4b';
  if(bronze){
    joint(small?[-.75,2.48,0]:[-.18,3.95,0],small?4.2:6.6,small?1.84:2.67,small?1.18:2.63,coat);
    for(let i=1;i<=40;i++){
      const t=i/40,p=spine(frame,t),before=spine(frame,(i-1)/40),diameter=.16+.74*Math.sin(Math.PI*t)**1.5;
      span(before,p,diameter,coat);
      joint(p,diameter,diameter,diameter,i%5?coat:shade);
    }
  }else{
    for(let i=0;i<44;i++){
      const t=i/43,p=spine(frame,t),size=.13+.37*Math.sin(Math.PI*t);
      if(i)span(spine(frame,(i-1)/43),p,size*.61);
      joint(p,size*1.08,size*.77,size,bone[i%4]);
      if(t>.28&&t<.61)span(p,[p[0]-.07,p[1]+size*.95,0],size*.24,bone[2]);
    }
    for(let i=0;i<(small?9:13);i++){
      const length=Math.sin((i+1)/(small?10:14)*Math.PI),u=(small?-2.4:-3.01)+i*(small?.38:.41);
      const h=(small?2.62:4.40)+length*.16;
      for(const s of [-1,1]){
        const spread=s*(.13+length*(small?.57:1.12)),drop=length*(small?.89:1.75);
        const a=[u,h,s*.12],b=[u-.12,h-drop*.28,spread],c=[u+.12,h-drop*.72,spread*1.01],d=[u+.46,h-drop,spread*.37];
        span(a,b,.12,bone[2]);span(b,c,.094,bone[0]);span(c,d,.075,bone[1]);
        joint(b,.11,.10,.11,bone[0]);joint(c,.09,.093,.092,bone[0]);
      }
    }
  }
  const legs=small?[[-1.78,2.60,1.11,1.04,.48]]:[[-2.66,4.19,1.10,-.54,.67],[2.60,4.10,1.05,-.29,.54]];
  for(const [u,h,width,knee,thick] of legs)for(const s of [-1,1]){
    const shift=s===1?.30:0,v=s*width;
    const hip=[u,h,v*.81],thigh=[u+knee+shift,h*.57,v*1.09],heel=[u+shift-.30,.39,v],tip=[u+shift+.37,.15,v];
    const color=bronze?shade:bone[1];
    span(hip,thigh,thick,color);joint(hip,thick*1.32,thick*1.1,thick,bone[0]);
    joint(thigh,thick*.89,thick*.75,thick*.75,color);
    span(thigh,heel,thick*.67,color);span(heel,tip,thick*.52,color);
    if(!bronze)span([thigh[0]+.21,thigh[1]-.15,thigh[2]+.10],[heel[0]+.14,.48,v+.11],thick*.22,bone[2]);
    for(let toe=-1;toe<=1;toe++)span(tip,[tip[0]+.40+(toe===0?.07:0),.10,tip[2]+toe*thick*.48],thick*.27,color);
  }
  if(small)for(const s of [-1,1]){
    span([1.51,2.48,s*.44],[1.91,1.94,s*.70],.17,bronze?coat:bone[1]);
    span([1.91,1.94,s*.70],[2.33,2.02,s*.59],.115,bronze?coat:bone[0]);
  }
  const face=frame.at(-1),[u,h,w]=face,tint=bronze?shade:bone[2];
  joint([u+.22,h,w],small?1.49:.95,small?.73:.51,small?.65:.46,tint);
  joint([u+.67,h-.11,w],small?1.31:.70,small?.49:.35,small?.61:.35,tint);
  span([u-.31,h-.20,w],[u+.99,h-.44,w],small?.20:.13,tint);
  for(const s of [-1,1]){
    joint([u+.15,h+.12,w+s*(small?.30:.21)],.149,.139,.055,bronze?'#302b26':'#4d3b32');
    if(!bronze)for(let i=0;i<7;i++)span([u+.20+i*.107,h-.27,w+s*.24],[u+.25+i*.108,h-.41,w+s*.24],.047,bone[2]);
  }
  return {head:point([u+.37,h,w])};
}

export function ichthyosaur(k,x,y,z){
  const a=(u,v)=>[x+u,y+v,z];
  const stem=u=>.24*Math.sin(u*.64)-.042*u*u;
  for(let i=0;i<28;i++){
    const u=-2.55+i*.187,v=stem(u);
    k.ball(...a(u,v),.145,.098,.059,bone[i%4]);
    if(i<7||i>22)continue;
    const reach=.32+.37*Math.sin((i-7)*Math.PI/16);
    k.rod(...a(u,v),...a(u-.15,v-reach*.41),.047,bone[2]);
    k.rod(...a(u-.15,v-reach*.41),...a(u-.09,v-reach),.036,bone[0]);
    k.rod(...a(u,v),...a(u-.16,v+reach*.49),.042,bone[1]);
  }
  k.ball(...a(2.43,-.14),.47,.39,.094,bone[2]);
  k.ball(...a(2.59,-.11),.139,.12,.104,'#443932');
  k.rod(...a(2.51,-.24),...a(3.15,-.28),.136,bone[0]);
  k.rod(...a(2.42,-.38),...a(3.11,-.39),.068,bone[1]);
  for(const u of [-.96,1.17])for(const s of [-1,1]){
    const v=stem(u),tip=[u-.27,v+s*.93];
    k.rod(...a(u,v),...a(u-.22,v+s*.46),.118,bone[1]);
    for(let i=0;i<5;i++)k.rod(...a(u-.22+i*.049,v+s*.46),...a(tip[0]-.14+i*.10,tip[1]+s*.09*Math.sin(i*Math.PI/4)),.035,bone[i%4]);
  }
}

function vessel(v,group,profile,material,steps=48){
  const positions=[],ids=[],uv=[];
  for(const [row,[r,y]] of profile.entries())for(let j=0;j<=steps;j++){
    const a=j*Math.PI*2/steps;positions.push(r*Math.cos(a),y,r*Math.sin(a));uv.push(j/steps,y);
    if(row&&j){const i=row*(steps+1)+j;ids.push(i-steps-2,i-steps-1,i-1,i-steps-1,i,i-1);}
  }
  return v.mesh(group,v.geometry(positions,ids,uv),material);
}

export function tripod(v,group,kit,x,y,z){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
  const g=canvas.getContext('2d'),img=g.createImageData(256,128);
  let seed=218;
  for(let j=0;j<128;j++)for(let i=0;i<256;i++){
    seed=(seed*16807)%2147483647;const f=seed/2147483647,
      vein=Math.sin(i*.053+j*.184)*Math.cos(i*.163-j*.077)+.35*Math.sin(j*.57);
    const offset=(j*256+i)*4;
    for(let b=0;b<3;b++)img.data[offset+b]=[96,107,86][b]+(f-.5)*36+vein*[11,16,15][b];
    img.data[offset+3]=255;
  }
  g.putImageData(img,0,0);
  g.strokeStyle='#6c7660';g.lineWidth=1.4;
  for(let i=0;i<16;i++){const s=i*16;g.strokeRect(s+2,32,12,10);g.strokeRect(s+5,35,6,5);}
  const m=v.texture(canvas);
  const surface=v.material({map:m,color:'#b2aa90',metalness:.56,roughness:.52,side:v.T.DoubleSide});
  const body=vessel(v,group,[[.09,.28],[.24,.288],[.34,.336],[.435,.443],[.469,.584],[.468,.779],[.452,.842],
    [.466,.863],[.462,.893],[.426,.899],[.412,.811],[.385,.521],[.305,.418],[.173,.369],[.01,.359]],
    surface);
  body.position.set(x,y,z);
  for(let i=0;i<3;i++){
    const angle=i*Math.PI*2/3+.15,c=Math.cos(angle),s=Math.sin(angle);
    kit.rod(x+c*.30,y+.42,z+s*.30,x+c*.35,y+.18,z+s*.35,.145,'#657055');
    kit.rod(x+c*.35,y+.18,z+s*.35,x+c*.31,y+.022,z+s*.31,.126,'#69775b');
    kit.ball(x+c*.32,y+.414,z+s*.32,.155,.19,.144,'#69735c');
  }
  for(const s of [-1,1]){
    for(const dz of [-.092,.092])kit.rod(x+s*.405,y+.82,z+dz,x+s*.477,y+1.11,z+dz,.060,'#636c54');
    kit.rod(x+s*.477,y+1.11,z-.093,x+s*.477,y+1.11,z+.093,.062,'#707858');
  }
  return body;
}

export function crystals(v,group,x,y,z){
  const display=new v.T.Group();display.position.set(x,y,z);group.add(display);
  const shades=['#a084bd','#b495d0','#6d558c','#d6c0e8'].map(color=>v.material({color,metalness:.24,roughness:.27,side:v.T.DoubleSide}));
  const sample=v.kit(display);
  sample.ball(0,.12,0,.90,.34,.70,'#57564f');sample.ball(-.254,.21,.035,.48,.28,.42,'#615c58');
  for(let i=0;i<18;i++){
    const angle=i*2.399,rad=.093+.30*(i/18),length=.19+.44*((i*11%17)/17),w=.069+(i%4)*.012;
    const pr=vessel(v,display,[[w,0],[w,length*.76],[.006,length]],shades[i%4],6);
    const aim=Math.sin(angle)*.57;pr.rotation.set(.30+aim,angle,.25*Math.cos(angle));
    pr.position.set(Math.cos(angle)*rad,.20,Math.sin(angle)*rad);
  }
  return display;
}
