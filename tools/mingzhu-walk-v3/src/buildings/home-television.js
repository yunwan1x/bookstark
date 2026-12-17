// Keep one live-TV tool connected for the lifetime of the powered-on set.
// Its active video is also the source of the in-world screen.
export function homeTelevision(T,m,home,prepare,seat){
 let panel,session;
 function screen(){
  const canvas=document.createElement('canvas');canvas.width=960;canvas.height=540;
  const ctx=canvas.getContext('2d',{alpha:false});
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
  const glass=new T.Mesh(m.panel,new T.MeshBasicMaterial({map:texture,toneMapped:false}));
  glass.name='201 · 直播电视屏幕';
  // Match the glass and bezel in home-furniture.js, just in front of the off screen.
  glass.position.set(5.73,1.24,8.04);glass.rotation.y=-Math.PI/2;glass.scale.set(1.44,.81,1);
  home.add(glass);
  let source,video,lastFrame=-1,blocked=false,lastText;
  function notice(text){
   if(text===lastText)return;
   lastText=text;lastFrame=-1;ctx.fillStyle='#10262e';ctx.fillRect(0,0,960,540);
   ctx.fillStyle='#e3f3ed';ctx.font='32px system-ui';ctx.textAlign='center';ctx.fillText(text,480,275);
   texture.needsUpdate=true;
  }
  // Only copy decoded frames while the panel is in the camera frustum.
  glass.onBeforeRender=()=>{
   const s=session?.host.wall?.activeVideo();
   if(!s||s.readyState<2||!s.videoWidth||!s.videoHeight)return notice('正在连接直播 · 打开遥控器查看线路');
   if(s!==video||source!==s.currentSrc){
    video=s;source=s.currentSrc;lastFrame=-1;blocked=false;
    // Native media URLs can be playable but unavailable to WebGL. Probe on
    // a disposable surface to keep the live canvas origin-clean.
    const probe=document.createElement('canvas');probe.width=probe.height=1;
    const g=probe.getContext('2d');
    try{g.drawImage(s,0,0,1,1);g.getImageData(0,0,1,1);}catch{blocked=true;}
   }
   if(blocked)return notice('当前线路仅支持播放器观看 · 可换线路');
   if(Math.abs(s.currentTime-lastFrame)<1/25)return;
   const scale=Math.min(960/s.videoWidth,540/s.videoHeight),w=s.videoWidth*scale,h=s.videoHeight*scale;
   if(lastText||w<960||h<540){ctx.fillStyle='#000';ctx.fillRect(0,0,960,540);}
   ctx.drawImage(s,(960-w)/2,(540-h)/2,w,h);
   lastText='';lastFrame=s.currentTime;texture.needsUpdate=true;
  };
  return glass;
 }
 function stop(){
  if(!session)return;
  const {dialog,controller,remote}=session;
  session=null;controller.abort();dialog.close();dialog.remove();remote.remove();
  panel.removeFromParent();panel.material.map.dispose();panel.material.dispose();panel=null;seat(false);
 }
 function open(){
  prepare();
  if(session){session.remote.hidden=true;session.dialog.showModal();
   session.host.shadowRoot?.getElementById('btn-play-pause')?.focus({preventScroll:true});return;}
  panel??=screen();panel.visible=true;
  const controller=new AbortController(),dialog=document.createElement('dialog'),remote=document.createElement('div');
  dialog.id='home-tv';dialog.setAttribute('aria-label','201 电视直播');
  dialog.innerHTML='<header><strong>电视直播</strong><button class="tv-room">客厅观看</button><button class="tv-max" disabled>最大化</button><button class="tv-off">关机</button></header><div class="living-tv">正在打开直播电视…</div>';
  const host=dialog.querySelector('.living-tv');
  remote.id='room-remote';remote.hidden=true;
  remote.innerHTML='<button>坐沙发</button><button>电视遥控器</button><button>关机</button>';
  const [sit,controls,power]=remote.children;
  document.body.append(dialog,remote);
  session={host,dialog,controller,remote};
  let firstWatch=true;
  function room(){
   if(controller.signal.aborted||!dialog.open)return;
   dialog.close();remote.hidden=false;
   if(firstWatch){firstWatch=false;seat(true);}
  }
  dialog.querySelector('.tv-room').onclick=room;
  dialog.querySelector('.tv-off').onclick=power.onclick=stop;
  controls.onclick=open;
  sit.onclick=()=>seat(sit.getAttribute('aria-pressed')!=='true');
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('cancel',e=>{
   e.preventDefault();
   if(!host.restoreStage?.())room();
  });
  dialog.showModal();
  import('./living-tv.js').then(({mount})=>{
    if(!controller.signal.aborted)mount(host,controller.signal);
  }).catch(e=>{host.textContent='电视直播加载失败，请关机后重试。';console.warn(e);});
 }
 function seated(on){
  const button=session?.remote.firstElementChild;
  if(button){button.textContent=on?'起身':'坐沙发';button.setAttribute('aria-pressed',String(on));}
 }
 return {open,stop,seated,get on(){return !!session;}};
}
