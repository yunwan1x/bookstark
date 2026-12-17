import {city} from '../../core/city-kit.js';
import {edition,works} from './museum-catalog.js';

// National Gallery of Art, Washington. The project WebDAV mirror holds the
// unmodified IIIF previews. The runtime never requests a museum URL or token.
export const artBase='https://cloud.vs2010wy.top/dav-public/admin/games/mingzhu-walk/paintings/'+edition+'/';
export const catalog=works.map(([id,ratio,artist,name,featured])=>({id,ratio,artist,name,featured}));
const pools=[false,true].map(vertical=>{
 const all=catalog.filter(w=>(w.ratio<1)===vertical);
 return [all,all.filter(w=>w.featured)];
});
export function choosePainting(door,slot,vertical,used){
 // Keep famous highlights in rotation without starving the broad collection.
 const popular=city.pick(door,'highlights/'+slot,[0,1,2,3])===0;
 const choices=pools[+vertical][+popular];
 return city.pick(door,'museum/'+slot,used.size?choices.filter(w=>!used.has(w.id)):choices);
}
export const imageURL=work=>artBase+work.id+'.jpg';

async function mount(work,repaint,controller){
 const {signal}=controller;
 const timeout=setTimeout(()=>controller.abort(),5500);
 let bitmap;
 try{
  const response=await fetch(imageURL(work),{signal,mode:'cors',referrerPolicy:'no-referrer',
   credentials:'omit',redirect:'error',cache:'force-cache'});
  if(!response.ok||!/^image\/jpeg\b/i.test(response.headers.get('Content-Type')))return;
  const data=await response.blob();
  if(signal.aborted||!data.size||data.size>1024*1024)return;
  bitmap=await createImageBitmap(data);
  const {width:w,height:h}=bitmap;
  if(signal.aborted||Math.min(w,h)<120||Math.max(w,h)>680||Math.abs(w/h-work.ratio)>.04)return;
  // Compose off the live texture. The backing mat takes up any spare space.
  repaint((g,W,H)=>{
   const gap=H*.038,base=H*.11,fit=Math.min((W-2*gap)/w,(H-base-gap)/h);
   const x=(W-w*fit)/2,y=(H-base+gap-h*fit)/2;
   const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
   const c=canvas.getContext('2d');c.fillStyle='#f6f0e1';c.fillRect(0,0,W,H);
   c.fillStyle='#958977';c.fillRect(x-1,y-1,w*fit+2,h*fit+2);
   c.drawImage(bitmap,x,y,w*fit,h*fit);
   c.fillStyle='#544a43';c.textAlign='center';c.font=Math.round(Math.min(W*.039,H*.054))+'px serif';
   const label=work.artist+' · '+work.name;
   if(c.measureText(label).width>W*1.14){
    c.font=Math.round(Math.min(W*.032,H*.042))+'px serif';
    c.fillText(work.name,W*.5,H*.936,W*.94);
    c.fillText(work.artist,W*.5,H*.98,W*.94);
   }else c.fillText(label,W*.5,H*.965,W*.93);
   g.drawImage(canvas,0,0);
  });
 }catch{
  // CORS denial, offline play, timeout or decode failure leave the original
  // art in place. Never upload an untrusted cross-origin image to WebGL.
 }finally{bitmap?.close();clearTimeout(timeout);}
}
export function roomGallery(door){
 const used=new Set(),pending=[],active=[];
 return {
  register(slot,vertical,repaint){
   const work=choosePainting(door,slot,vertical,used);
   used.add(work.id);pending.push([work,repaint]);
  },
  // The floor directory and room construction never trigger network I/O.
  show(){
   if(!pending.length)return;
   if(globalThis.navigator?.onLine===false||!globalThis.createImageBitmap){pending.length=0;return;}
   for(const [work,repaint] of pending.splice(0)){
    const controller=new AbortController();active.push(controller);
    void mount(work,repaint,controller);
   }
  },
  dispose(){pending.length=0;for(const c of active)c.abort();active.length=0;}
 };
}
