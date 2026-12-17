// Runs inside the TV tool's bindEvents, with the same player and channel state.
const screen=$('video-stage'),full=$('btn-fullscreen'),dialog=host.closest('dialog');
const bar=document.createElement('div');
bar.className='tv-remote';
screen.append(bar);
function remote(text,action){
 const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=action;bar.append(b);return b;
}
remote('上一台',()=>stepChannel(-1));
remote('下一台',()=>stepChannel(1));
remote('客厅观看',async()=>{
 await restore();
 if(!lifetime.aborted)dialog.querySelector('.tv-room').click();
});
const exit=remote('退出全屏',restore);
const maximize=dialog.querySelector('.tv-max');
function sync(){
 const native=root.fullscreenElement===screen,on=screen.classList.contains('maximized')||native;
 exit.textContent=native?'退出全屏':'退出最大化';
 full.setAttribute('aria-label',on?exit.textContent:'全屏');
 full.title=(on?exit.textContent:'全屏')+' (F)';
 maximize.textContent=on?'还原':'最大化';
 resetHudHideTimer();
}
function restore(){
 if(root.fullscreenElement===screen)return document.exitFullscreen().catch(()=>{});
 if(!screen.classList.contains('maximized'))return false;
 screen.classList.remove('maximized');sync();return true;
}
host.restoreStage=restore;
function toggle(){
 if(!restore()){screen.classList.add('maximized');sync();}
}
maximize.disabled=false;maximize.onclick=toggle;
full.onclick=async()=>{
 if(restore())return;
 if(!document.fullscreenEnabled)return toggle();
 try {await screen.requestFullscreen();}
 catch {if(!lifetime.aborted&&dialog.open&&!screen.classList.contains('maximized'))toggle();}
};
screen.addEventListener('dblclick',e=>{if(!e.target.closest('button,input,.player-hud,.tv-remote'))full.click();});
root.addEventListener('fullscreenchange',sync);
screen.addEventListener('pointerdown',resetHudHideTimer);
dialog.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!root.querySelector('dialog[open]')&&restore()){
  e.preventDefault();e.stopImmediatePropagation();
 }
},{capture:true,signal:lifetime});
sync();
