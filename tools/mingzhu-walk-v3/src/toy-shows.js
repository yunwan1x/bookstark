// Original animated shorts. Both the room's physical screen and the close-up
// player use this same canvas, including the playhead and the paused frame.
export const episodes=['月亮的送货单','小兔追风记'];
const captions=[
 ['琥珀号收到一封来自月亮的信。','“天太黑了，能送一盏灯来吗？”','小巴装上满满一车萤火虫。','越过屋顶，飞到云的另一边。','一只、两只，灯光连成了星河。','月亮笑了，晚安，明珠小镇。'],
 ['草莓兔的风筝，飞走啦！','它翻过了三座山坡。','小兔追呀追，遇见青柠小巴。','“上车！我们一起去追风。”','风筝绕了个圈，落回了车顶。','原来，风也想和大家一起旅行。'],
];
const duration=36;
const ease=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);};
function frame(c,t,show){
  const night=!show,pi=Math.PI;
  const rect=(x,y,w,h,r,color)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
  const dot=(x,y,w,h,col,a=0)=>{c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,a,0,2*pi);c.fill();};
  const line=(x,y,X,Y,col,width)=>{c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();};
  const sky=c.createLinearGradient(0,0,0,540);
  sky.addColorStop(0,night?'#172059':'#69cadb');sky.addColorStop(1,night?'#9864ad':'#fff0bd');
  c.fillStyle=sky;c.fillRect(0,0,960,540);
  dot(774,121,70,70,'#ffe49c');
  if(night){
    for(let i=0;i<85;i++){const r=1.7+Math.sin(t*2+i);dot((i*791)%958,(i*123)%379,r,r,'#ffe8ba');}
    for(const x of [750,798])dot(x,116,5,8,'#643746');
    c.lineWidth=4;c.strokeStyle='#643746';c.beginPath();c.arc(774,131,18,.1*pi,(t<24?.22:.9)*pi);c.stroke();
    for(let i=0;i<21;i++){
      const x=(i*53-t*17%53)-37,h=70+Math.sin(i*16)*30;
      rect(x,375-h,52,h+61,5,'#393568');
      for(let j=0;j<6;j++)rect(x+9+j%2*19,390-h+Math.floor(j/2)*14,11,7,2,j%3?'#ffcc84':'#5f5595');
    }
  }else{
    for(let i=0;i<9;i++){
      const x=((i*267+2200-t*18)%1110)-85,y=56+91*Math.cos(i*3)**2;
      dot(x,y,65,16,'#fffbe7');dot(x-22,y-9,24,22,'#fffbe7');dot(x+12,y-14,29,28,'#fffbe7');
    }
    for(let j=0;j<2;j++)for(let i=0;i<7;i++)dot(i*245-(t*(18+15*j))%245,400+j*74,190,175+Math.cos(i*5)*32,j?'#529d82':'#92c997');
  }
  rect(0,385,960,155,0,night?'#312c53':'#43816c');
  rect(0,413,960,91,0,night?'#535678':'#937d72');
  for(let i=0;i<12;i++)rect(i*110-(t*152)%110,449,65,5,2,'#fde2a7');
  const travel=ease((t-10)/8),fly=night?ease((t-17)/8):0;
  const bx=night?180+travel*302+Math.sin(t*.87)*37:1190-ease((t-7)/8)*764+Math.sin(t*.65)*69;
  const by=379-fly*218+Math.sin(t*7)*2;
  const rabbit=(x,y)=>{
    const ink='#472e43',pink='#ff96a5';
    for(const i of [-1,1]){
      dot(x+i*18,y-33,10,33,pink,i*.14+Math.sin(t*9)*.14);
      dot(x+i*18,y-33,4,23,'#ffdfe3',i*.14+Math.sin(t*9)*.14);
    }
    dot(x,y,39,31,pink);
    for(const i of [-1,1]){dot(x+i*14,y-4,3.7,5,ink);dot(x+i*23,y+6,6,3,'#f5698b');}
    dot(x,y+6,6,4,'#fff3de');
  };
  c.save();c.translate(bx,by);c.rotate(-fly*.12);
  rect(-135,-113,270,139,25,night?'#ffb947':'#a2dd58');
  rect(-131,-107,262,68,19,'#ffefd7');
  for(let i=-1;i<=1;i++)rect(i*84-38,-103,76,59,13,'#20485a');
  if(!night&&t>=18)rabbit(0,-64);
  if(night){
    rect(56,-91,55,46,9,'#f8cc74');rect(61,-79,45,19,6,'#253552');
    for(const i of [71,94])dot(i,-71,4,5,'#aafff6');
  }
  for(const i of [-80,80]){
    dot(i,25,32,32,'#1e2942');dot(i,25,17,17,'#e3e5d2');
    dot(i+9*Math.sin(t*9),25+9*Math.cos(t*9),5,5,'#638191');
  }
  rect(100,-22,28,14,7,'#fffcbf');rect(-135,-22,18,15,6,'#e75050');
  for(let j=0;j<3;j++)rect(-108+j*26,-18,16,8,4,'#fff4c0');
  c.restore();
  if(night){
    for(let i=0;i<43;i++){
      const k=ease((t-10-i*.18)/4),f=ease((t-22-i*.11)/4);
      const x=(54+i*19)*(1-k)+(bx-82+Math.sin(i)*24)*k+f*(260+Math.sin(i*1.61)*172);
      const y=(330+Math.sin(t*3+i)*37)*(1-k)+(by-77+Math.cos(i)*20)*k+f*(Math.cos(i*3)*88-24);
      dot(x,y,10,10,'#fff38238');dot(x,y,3,3,'#fffd82');
    }
  }else{
    const caught=ease((t-23)/5),x=(375+Math.sin(t*.45)*137+t*7)*(1-caught)+bx*caught;
    const y=(97+36*Math.sin(t*2))*(1-caught)+(by-181)*caught;
    line(x,y,x-66*(1-caught),y+97,'#fff5ce',3);
    for(let i=0;i<4;i++){c.save();c.translate(x,y);c.rotate(i*pi/2);c.fillStyle=['#f16c50','#ffcf5c','#ff8c4e','#ffef9c'][i];c.beginPath();c.moveTo(0,0);c.lineTo(47,0);c.lineTo(0,47);c.fill();c.restore();}
    if(t<18){const rx=78+t*19,ry=339-20*Math.abs(Math.sin(t*5))-ease((t-16)/2)*32;
      dot(rx,ry+40,29,45,'#ffa0af');rabbit(rx,ry);}
  }
  const text=captions[show][Math.min(5,Math.floor(t/6))];
  c.font='bold 29px sans-serif';c.textBaseline='middle';c.textAlign='center';
  const w=c.measureText(text).width+50;rect(480-w/2,464,w,54,24,'#101b2fd9');c.fillStyle='#fff7de';c.fillText(text,480,491);
}

export function homeShows(T,m,root){
  function screen(x,y,z,w,yaw,pitch){
    const canvas=document.createElement('canvas');canvas.width=960;canvas.height=540;
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
    const panel=new T.Mesh(m.panel,new T.MeshBasicMaterial({map:texture,toneMapped:false}));
    panel.position.set(x,y,z);panel.rotation.set(pitch,yaw,0,'YXZ');panel.scale.set(w,w*9/16,1);
    root.add(panel);panel.visible=false;
    return {canvas,panel,texture,play:false,time:0,show:0,last:-1};
  }
  const devices={tablet:screen(3.05,1.025,-.04+6.06+.023,.486,0,-.14)};
  function update(dt){
    for(const s of Object.values(devices)){
      if(s.play&&!document.hidden)s.time=Math.min(duration,s.time+dt);
      if(s.time>=duration)s.play=false;
      if(!s.panel.visible||Math.abs(s.time-s.last)<1/20&&s.play||s.time===s.last)continue;
      frame(s.canvas.getContext('2d'),s.time,s.show);s.texture.needsUpdate=true;s.last=s.time;
      if(s.refresh)s.refresh();
    }
  }
  function watch(device,dialog){
    const s=devices[device];
    if(!s.panel.visible){s.panel.visible=true;s.play=true;s.last=-1;}
    const body=dialog.querySelector('.party-body');
    body.replaceChildren(s.canvas);
    const buttons=document.createElement('div');buttons.className='show-controls';
    const make=(text,fn)=>{const b=document.createElement('button');b.textContent=text;b.onclick=fn;buttons.append(b);return b;};
    const play=make('',()=>{if(s.time===duration)s.time=0;s.play=!s.play;s.refresh();});
    make('换一集',()=>{s.show=1-s.show;s.last=-1;s.time=0;s.play=true;update(0);});
    make('重播',()=>{s.time=0;s.play=true;update(0);});
    make('关机',()=>{s.play=false;s.panel.visible=false;s.time=0;s.last=-1;dialog.close();});
    const seek=document.createElement('input');seek.type='range';seek.max=duration;seek.step=.1;seek.min=0;seek.setAttribute('aria-label','播放进度');
    seek.oninput=()=>{s.time=Number(seek.value);s.last=-1;update(0);};
    body.append(seek,buttons);
    s.refresh=()=>{
      play.textContent=s.play?'暂停':s.time>=duration?'再看一次':'播放';
      dialog.querySelector('h2').textContent='平板'+' · '+episodes[s.show];
      seek.value=s.time;
    };
    dialog.addEventListener('close',()=>{s.refresh=null;},{once:true});
    s.refresh();update(0);
  }
  return {watch,update,stop(){for(const s of Object.values(devices))s.play=false;}};
}
