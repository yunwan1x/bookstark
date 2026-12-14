// Service statements, not surveyed doors or station floor plans:
// Hefei Rail, 2026-01-05 (then-open lines only): platform accessible WC,
// basin, seated toilet and grab rails, https://www.chinametro.net/index.php?aid=64130&id=539&m=mobilenewscon
// Line 7, 2026-06-30: provision confirmed, floor NOT stated.
// https://m.thepaper.cn/newsDetail_forward_33484806
// Line 8 changing tables: https://m.thepaper.cn/newsDetail_forward_29733854
function tag(type,text,css){
 const el=document.createElement(type);el.textContent=text;if(css)el.style.cssText=css;
 if(type==='button')el.type='button';
 return el;
}
// The 2023 tables used numbered exits. Never translate them into current
// letters, borrow a neighbouring line's entrance, or route the game here.
const groundLifts=new Map([
 ['1/包公园','马鞍山路 × 芜湖路，西北角'],
 ['1/朱岗','马鞍山路 × 太湖路，东南角'],
 ['1/秋浦河路','马鞍山路 × 秋浦河路，东南角'],
 ['2/大蜀山','长江西路 × 玉兰大道，东南角'],
 ['2/天柱路','长江西路 × 天柱路，东南角'],
 ['2/科学大道','长江西路 × 科学大道，东南角'],
 ['3/安大磬苑校区','翡翠路 × 紫云路，东北角'],
 ['3/工大翡翠湖校区','翡翠路 × 丹霞路，东南角'],
 ['3/大学城北','翡翠路 × 石门路，西北角'],
 ['3/繁华大道','翡翠路 × 繁华大道，西南角'],
 ['3/安医大二附院','翡翠路 × 芙蓉路，东北角'],
 ['3/省博物院','翡翠路 × 万佛湖路，西南角'],
 ['3/图书馆','翡翠路 × 祁门路，西北角'],
 ['3/合肥大剧院','怀宁路 × 高河西路，东南角'],
 ['4/图书馆','翡翠路 × 祁门路，西北角'],
 ['4/天鹅湖东','潜山路 × 祁门路，西南角'],
 ['4/姚公庙','金寨路 × 祁门路，东南角'],
 ['4/南屏路','南屏路 × 祁门路，西北角'],
 ['4/薛河','宿松路 × 祁门路，西南角'],
 ['4/竹西','徽州大道 × 祁门路，东南角'],
]);
// The opening-day transfer guide specifically distinguishes the reverse
// connecting passage. A passage is not proof of step-free access.
const toHall=new Map([['3/图书馆','4'],['4/合肥南站','1 或 5'],['4/东七里','2'],['4/方庙','3']]);
const toPassage=new Map([['4/图书馆','上行至 3'],['1/合肥南站','下行至 4'],['5/合肥南站','下行至 4'],['2/东七里','下行至 4'],['3/方庙','下行至 4']]);
function accessNotes(name,line){
 const key=line+'/'+name,ground=groundLifts.get(key),to=toHall.get(key),reverse=toPassage.get(key);
 const notes=[];
 if(ground)notes.push(['2023 年导引：地面直梯在'+ground+'。站厅中部另有直梯通往站台。',
  '合肥轨道 · 直梯表','https://www.thepaper.cn/newsDetail_forward_22505952']);
 if(key==='2/三里庵')notes.push(['2026 年 12 月新开的 H 口有无障碍电梯，位于长江西路以北、官亭路以东。',
  '合肥轨道 · 新站口','https://api.app.anhuinews.com/appcontent/9877068.html']);
 if(to||reverse)notes.push([to?line+' 号线站台 → 乘无障碍电梯上到共用站厅 → 按方向乘电梯下到 '+to+' 号线站台。':
  '换乘专用通道'+reverse+' 号线。此方向电梯走法未核实，需无台阶通行请先询问站务员。',
  '4 号线开通换乘指南','https://www.thepaper.cn/newsDetail_forward_16036483']);
 return notes;
}
export function metroAccess(name,line){
 return accessNotes(name,line).map(n=>n[0]).join('');
}
function services(name,line){
 const notes=accessNotes(name,line);
 const fold=tag('details','','margin-top:6px');
 fold.append(tag('summary',notes.length?'现实直梯与换乘指引':'无障碍电梯与客服','cursor:pointer;font-weight:600;padding:4px 0'));
 if(line==='7')notes.push(['本站有无障碍电梯。具体出入口和换乘路径请向车站客服确认。',
  '7 号线开通公告','https://m.thepaper.cn/newsDetail_forward_33484806']);
 else notes.push(['可在合肥轨道 App 查询有直梯的出入口。需要轮椅，可到客服中心旁咨询。',
  '合肥轨道 · 无障碍服务','https://www.chinametro.net/index.php?aid=64130&id=539&m=mobilenewscon']);
 // This policy described 171 stations in 2025, before lines 6, 7 and S1.
 if(/^[1-58]$/.test(line))notes.push(['只如厕、不乘车？安检后到客服中心借便民服务卡，按指引进站，原站归还。卡不能乘车或投入闸机。',
  '2025 年便民服务说明','https://m.hf.bendibao.com/traffic/102813.shtm']);
 for(const [note,source,url] of notes){
  const row=tag('p',note,'margin:5px 0');
  const link=tag('a',source,'color:#24615b;font-size:12px;display:block');
  link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  row.append(link);fold.append(row);
 }
 fold.append(tag('small','资料不反映临时关闭情况，游戏直梯位置为模拟。'));
 return fold;
}
export function metroFacilities(name,line){
 const id=String(line),old=/^[1-68]$/.test(id),seven=id==='7';
 const box=tag('div','','margin:8px 0;padding:9px 11px;background:#e1eee9;color:#183f40;border-radius:7px;font:13px/1.55 system-ui');
 box.dataset.facilities=id;
 box.append(tag('strong','无障碍卫生间'));
 if(!old&&!seven){
  box.append(tag('p','本站设施及位置未核实，请以站内指引为准。'));return box;
 }
 const where=old?'设在站台，具体门位未核实。':'本站设有无障碍卫生间，楼层及门位未核实。';
 box.append(tag('p',where+(id==='8'?' 配有母婴台。':'')));
 const enter=tag('button','进入卫生间示意间 · 3D','display:block;margin:7px 0 0;padding:8px 10px;width:100%;background:#175e55;color:white;font-weight:600;border-radius:6px;cursor:pointer');
 enter.setAttribute('aria-haspopup','dialog');
 enter.onclick=()=>preview(enter,name);
 box.append(enter,services(name,id));return box;
}

// This interactive model lives outside the game's station and route graphs.
// One local buffer, one draw per change. No downloads, animation loop at
// rest, world camera mutations, fuel/ticket changes or invented station POI.
function preview(enter,name){
 const dialog=tag('dialog','','position:fixed;inset:0;margin:auto;background:#15363e;color:#f7f6ef;border:none;padding:0;border-radius:12px;box-shadow:0 0 0 100vmax #091e29bb;width:min(820px,96vw);max-width:96vw;max-height:94dvh;font:14px/1.5 system-ui');
 dialog.id='metro-wc-preview';dialog.setAttribute('aria-label','无障碍卫生间 · 三维示意');
 const bar=tag('div','','display:flex;align-items:center;gap:8px;padding:9px 12px');
 const title=tag('div','','flex:1');
 title.append(tag('strong','无障碍卫生间 · '+name),tag('small','通用示意，非本站实景或实际位置','display:block;color:#bdd9d4'));
 const button='padding:8px 12px;border:none;border-radius:6px;background:#2e555e;color:white;cursor:pointer;touch-action:none;user-select:none;font:600 14px system-ui;min-height:40px';
 const back=tag('button','返回指南',button);
 bar.append(title,back);
 const canvas=tag('canvas','','display:block;width:100%;height:clamp(144px,56dvh,470px);touch-action:none;cursor:grab');
 canvas.setAttribute('aria-label','从门外进入示意间，内有洗手台、坐便器和安全扶手。');
 const caption=tag('p','按住方向键或 WASD 移动，拖动画面转头。','margin:0;padding:9px 12px 0;color:#c9e7de;font-size:13px');
 const nav=tag('div','','display:flex;align-items:center;gap:5px;padding:9px 12px;flex-wrap:wrap');
 const status=tag('strong','门外','margin-right:auto;color:#ffdb97;font-size:13px');
 nav.append(status);
 dialog.append(bar,canvas,caption,nav);
 document.body.append(dialog);
 const parent=enter.closest('dialog');
 let frame=0,held=new Set(),last=0,drag;
 function release(){held.clear();drag=null;}
 function stop(){
  cancelAnimationFrame(frame);release();
  window.removeEventListener('blur',release);
  window.removeEventListener('resize',resize);
  parent?.removeEventListener('close',leave);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  dialog.remove();if(enter.isConnected)enter.focus({preventScroll:true});
 }
 function leave(){dialog.close();}
 back.onclick=leave;parent?.addEventListener('close',leave);
 dialog.onclose=stop;dialog.showModal();
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
 if(!gl){
  canvas.remove();nav.remove();caption.style.paddingBottom='14px';
  caption.textContent='设备无法打开三维示意。设施示例：洗手台、坐便器、安全扶手。';return;
 }
 const draw=room(gl);
 let x=0,z=2.77,yaw=0,pitch=.19,inside=false;
 const help=caption.textContent;
 status.setAttribute('role','status');
 function render(){
  draw(x,z,yaw,pitch);
  const here=z>1.58?'门外':z>1.23?'入口':z<.16?(x<-.28?'洗手台':x>.28?'坐便器 · 扶手':'室内'):'室内';
  if(status.textContent!==here)status.textContent=here;
  canvas.dataset.area=here;
  if(!inside&&z<1.23){
   inside=true;
   caption.textContent='从原门走出即可返回乘车指南。可拖动画面转身，或按 S 后退。';
  }
 }
 function resize(){
  const ratio=Math.min(1.5,window.devicePixelRatio||1);
  canvas.width=Math.max(1,Math.round(canvas.clientWidth*ratio));
  canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio));
  gl.viewport(0,0,canvas.width,canvas.height);render();
 }
 window.addEventListener('resize',resize);window.addEventListener('blur',release);
 resize();
 const clear=(x,z)=>Math.abs(x)<1.34&&z> -1.38&&z<3&&
  (Math.abs(z-1.5)>.26||Math.abs(x)<.51)&&
  !(x<-.18&&z<-.69)&&!(x>.19&&z<-.46);
 function step(){
  frame=0;if(!dialog.open||!held.size)return;
  const now=performance.now(),dt=Math.min(.05,(now-last)/1000);last=now;
  const key=(...keys)=>Number(keys.some(c=>held.has(c)));
  const f=key('KeyW','ArrowUp')-key('KeyS','ArrowDown'),r=key('KeyD')-key('KeyA');
  yaw+=dt*1.5*(key('ArrowRight','KeyE')-key('ArrowLeft','KeyQ'));
  const d=1.68*dt/Math.max(1,Math.hypot(f,r)),s=Math.sin(yaw),c=Math.cos(yaw);
  const xx=x+d*(c*r+s*f),zz=z+d*(s*r-c*f);
  if(clear(xx,z))x=xx;if(clear(x,zz))z=zz;
  if(inside&&z>1.85){release();leave();return;}
  render();frame=requestAnimationFrame(step);
 }
 function hold(code){
  held.add(code);
  if(!frame){last=performance.now();frame=requestAnimationFrame(step);}
 }
 function key(e){
  e.stopPropagation();
  if(!/^(Key[WASDQE]|Arrow(Left|Right|Up|Down))$/.test(e.code))return;
  e.preventDefault();if(e.type==='keydown')hold(e.code);else held.delete(e.code);
 }
 dialog.onkeydown=dialog.onkeyup=key;
 for(const [letter,code,label] of [['←','KeyA','左移'],['↑','KeyW','前进'],['↓','KeyS','后退'],['→','KeyD','右移']]){
  const b=tag('button',letter,button+';min-width:40px;font-size:17px');b.setAttribute('aria-label',label);
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);hold(code);b.style.background='#247965';};
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>{held.delete(code);b.style.background='#2e555e';};
  b.onclick=e=>{if(!e.detail){hold(code);last-=50;setTimeout(()=>held.delete(code),140);}};
  nav.append(b);
 }
 const reset=tag('button','回门口',button);nav.append(reset);
 reset.onclick=()=>{release();inside=false;caption.textContent=help;x=yaw=0;z=2.77;pitch=.19;render();};
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e;};
 canvas.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.pointerId)return;
  yaw+=(e.clientX-drag.clientX)*.006;
  pitch=Math.max(-1.15,Math.min(1.35,pitch+(e.clientY-drag.clientY)*.005));
  drag=e;render();
 };
 canvas.onlostpointercapture=()=>drag=null;
}

// Metres, +Y up. Slightly rounded sanitaryware and tactile high-contrast
// rails are generated here rather than shipping a model or texture atlas.
function room(gl){
 const points=[],white=0xf6faf6,steel=0x91abb2,rail=0xf5b42b,teal=0x237d78;
 function quad(a,b,c,d,rgb,shade=1){
  for(const p of [a,b,c,a,c,d])points.push(...p,...[16,8,0].map(s=>((rgb>>s)&255)*shade/255));
 }
 function box(x,y,z,w,h,d,col){
  const v=[];
  for(let i=0;i<8;i++)v.push([x+w*((i&1)-.5),y+h*(((i>>1)&1)-.5),z+d*((i>>2)-.5)]);
  function face(a,b,c,d,f){quad(v[a],v[b],v[c],v[d],col,f);}
  face(4,5,7,6,.94);face(0,1,3,2,.85);face(0,2,6,4,.78);face(1,3,7,5,.84);
  face(2,3,7,6,1.02);face(0,1,5,4,.69);
 }
 function oval(x,y,z,w,d,h,col,inner=0){
  const p=(a,t,s=1)=>[x+Math.sin(a)*w*s,y+t,z+Math.cos(a)*d*s];
  for(let i=0;i<28;i++){
   const a=i*Math.PI/14,b=(i+1)*Math.PI/14;
   quad(p(a,0),p(b,0),p(b,h),p(a,h),col,.82+.116*Math.cos(a+.7));
   quad(p(a,h),p(b,h),p(b,h,inner),p(a,h,inner),col);
  }
 }
 // Porcelain wall tiles, terrazzo, a sliding door and corridor light.
 box(0,-.06,.6,4.8,.12,5.6,0x899395);box(0,2.79,.6,4.8,.12,5.6,0xc2cccc);
 for(let i=-4;i<4;i++)for(let j=-3;j<6;j++)box((i+.5)*.6,-.009,(j+.5)*.6,.595,.021,.595,0xc5cbcb);
 for(const s of [-1,1]){
  box(s*1.64,1.4,.7,.08,2.8,4.74,0xb5c2c5);
  box(s*1.16,1.37,1.5,.89,2.74,.12,teal);
  box(s*.71,1.1,1.5,.048,2.2,.21,steel);
  box(s*.67,2.71,0,.28,.035,2.48,0xfffcec);
  box(s*1.57,.09,-.07,.05,.18,3.1,0x4d646c);
  for(let i=0;i<9;i++)for(let j=0;j<8;j++)
   box(s*1.594,.15+i*.3,-1.4+j*.4,.018,.296,.396,i===3?0x64aba6:0xe4eeed);
 }
 box(0,2.47,1.5,1.47,.54,.12,teal);
 box(0,2.2,1.5,1.48,.045,.21,steel);
 box(0,1.37,3.22,3.4,2.74,.1,0xb3c7c9);
 box(0,1.37,-1.65,3.3,2.74,.1,0xbdcbcc);
 for(let i=0;i<9;i++)for(let j=0;j<8;j++)
  box(-1.4+j*.4,.15+i*.3,-1.59,.396,.296,.02,i===3?0x64aba6:0xe3edea);
 box(0,.09,-1.56,3.18,.18,.052,0x4d646c);
 box(1.16,1.06,1.59,.74,2.12,.04,0xb8cec7);
 box(.86,1,1.65,.032,.42,.035,steel);
 // A non-textual WC beacon and stylised signage.
 box(0,2.45,1.58,.72,.31,.08,0x153f48);
 for(const s of [-1,1]){
  box(s*.15,2.53,1.63,.048,.048,.025,white);
  box(s*.15,2.455,1.63,.06,.08,.025,white);
  for(const n of [-1,1])box(s*.15+n*.018,2.398,1.63,.022,.064,.025,white);
 }
 box(.15,2.427,1.63,.101,.041,.025,white);
 box(0,2.45,1.63,.008,.2,.025,rail);
 // Mirror with bevels; tap, drain and recessed basin.
 box(-.88,1.54,-1.55,.94,1.05,.045,steel);
 box(-.88,1.54,-1.52,.885,.99,.018,0x9fbdc7);
 box(-.88,1.78,-1.509,.88,.45,.008,0xc1d6de);
 box(-.88,2.1,-1.49,.93,.055,.11,white);
 box(-.88,.743,-1.28,.96,.12,.57,white);
 box(-.88,.56,-1.36,.285,.32,.24,0xedf1f2);
 oval(-.88,.798,-1.245,.346,.18,.01,0xb2c8cf);
 oval(-.88,.81,-1.245,.37,.207,.021,white,.9);
 oval(-.88,.81,-1.245,.032,.032,.004,0x5f727a);
 oval(-.88,.802,-1.471,.027,.027,.2,steel);
 box(-.88,.985,-1.393,.059,.039,.18,steel);
 box(-.88,.956,-1.312,.042,.031,.037,0x526871);
 for(const s of [-1,1]){
  box(-.88+s*.5,.77,-1.2,.042,.046,.72,rail);
  box(-.88+s*.5,.39,-.85,.042,.77,.045,rail);
 }
 box(-.18,1.26,-1.494,.22,.35,.14,white);
 box(-.18,1.25,-1.415,.056,.15,.026,teal);
 // Cistern, bowl and seat ring, fold-down safety rails.
 box(.84,.68,-1.43,.45,.566,.22,white);
 box(.84,.972,-1.43,.47,.036,.235,white);
 oval(.84,.99,-1.43,.043,.034,.018,steel);
 oval(.84,.006,-1.134,.147,.28,.27,0xe4eceb);
 oval(.84,.23,-1.098,.215,.35,.17,white);
 oval(.84,.399,-1.084,.158,.235,.012,0x8da6b3);
 oval(.84,.41,-1.083,.219,.302,.042,white,.73);
 for(const s of [-1,1]){
  const x=.84+s*.376;
  box(x,.725,-1.53,.118,.313,.076,steel);
  for(const y of [.636,.798])box(x,y,-1.112,.046,.046,.86,rail);
  box(x,.717,-.682,.045,.193,.048,rail);
  box(x,.63,-.81,.05,.08,.074,steel);
 }
 box(1.505,.999,-1.05,.07,.045,.74,rail);
 for(const z of [-1.39,-.71])box(1.548,.999,z,.104,.046,.046,steel);
 box(1.51,.84,-.338,.11,.235,.25,white);
 box(1.452,.791,-.338,.03,.05,.18,0x75878a);
 const program=gl.createProgram();
 function shader(type,src){
  const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+src);
  gl.compileShader(s);gl.attachShader(program,s);gl.deleteShader(s);
 }
 shader(gl.VERTEX_SHADER,`
 layout(location=0) in vec3 p;
 layout(location=1) in vec3 rgb;
 out vec3 color;out vec3 point;
 uniform vec4 pose;uniform float aspect;
 void main(){
  vec3 v=p-vec3(pose.x,1.43,pose.y);
  vec2 a=vec2(cos(pose.z),sin(pose.z)),b=vec2(cos(pose.w),sin(pose.w));
  float f=dot(v.xz,vec2(a.y,-a.x)),d=f*b.x-v.y*b.y;
  float lens=min(1.42,aspect*1.62);
  gl_Position=vec4(dot(v.xz,a)*lens/aspect,(v.y*b.x+f*b.y)*lens,.999*d-.06,d);
  color=rgb;point=p;
 }`);
 shader(gl.FRAGMENT_SHADER,`
 precision highp float;
 in vec3 color;in vec3 point;out vec4 pixel;
 void main(){
  vec3 v=point;
  float corner=min(1.6-abs(v.x),v.z+1.6);
  float shade=.96+.07*sin(v.y*1.18)-.18*exp(-max(corner,.0)*5.)-.06*exp(-max(v.y,.0)*10.);
  if(v.y<.005){
   vec2 a=(v.xz-vec2(.84,-1.12))*vec2(2.6,1.9);
   vec2 b=(v.xz-vec2(-.88,-1.33))*vec2(1.5,2.4);
   shade-=.43*exp(-dot(a,a))+.33*exp(-dot(b,b));
  }
  pixel=vec4(shade*color,1.);
 }`);
 gl.linkProgram(program);gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
 for(let i=0;i<2;i++){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,12*i);
 }
 const pose=gl.getUniformLocation(program,'pose'),aspect=gl.getUniformLocation(program,'aspect'),count=points.length/6;
 return (x,z,yaw,pitch)=>{
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform4f(pose,x,z,yaw,pitch);gl.uniform1f(aspect,gl.canvas.width/gl.canvas.height);
  gl.drawArrays(gl.TRIANGLES,0,count);
 };
}
