import {interiorFinish} from '../buildings/interior-finishes.js';
import {printMarquee} from './landmark-kit.js';

export function tiledRoof(k,T,x,z,width,depth,eaves,tint='#666c67',beam='#615747',profile){
  const run=depth*.5,ridge=profile?.rise??run*.37,cover=interiorFinish(T,'clayTile');
  const height=f=>eaves+ridge*(1-f)**1.43+.10*f**6;
  for(const side of [-1,1]){
    for(let i=0;i<5;i++){
      const a=i/5,b=(i+1)/5,dy=height(b)-height(a),dz=(b-a)*run;
      k.finishBox(cover,x,(height(a)+height(b))*.5,z+side*(a+b)*run*.5,width,.157,
        Math.hypot(dy,dz)+.085,tint,0,-side*Math.atan2(dy,dz));
    }
    if(profile?.eavePitch){
      // Large civic pitches have deeper, sparse timbers rather than a
      // visible row of small end tiles extruded across a whole city block.
      for(let u=-width*.46;u<=width*.46;u+=profile.eavePitch)
        k.box(x+u,eaves-.23,z+side*(run-.34),.37,.26,.63,beam);
    }else for(let u=-width*.48;u<width*.49;u+=.28){
      k.cyl(x+u,eaves+.052,z+side*run,.126,.207,.126,tint,0,Math.PI/2);
      k.box(x+u,eaves-.23,z+side*(run-.20),.091,.173,.38,beam);
    }
    k.box(x,eaves-.137,z+side*(run-.12),width+.06,.15,.21,beam);
    for(const edge of [-1,1]){
      const u=x+edge*width*.476,v=z+side*(run-.53);
      const U=x+edge*width*.506,V=z+side*(run+.14);
      if(profile?.eavePitch){
        const len=Math.hypot(U-u,V-v);
        k.box((u+U)*.5,eaves+.218,(v+V)*.5,.143,.143,Math.hypot(len,.324),tint,
          Math.atan2(U-u,V-v),-Math.atan2(.324,len));
      }else k.rod(u,eaves+.056,v,U,eaves+.38,V,.143,tint);
    }
  }
  k.box(x,eaves+ridge+.054,z,width+.11,.20,.243,tint);
  for(const edge of [-1,1])k.box(x+edge*width*.497,eaves+ridge+.19,z,.32,.294,.277,beam,0,0,edge*.25);
}

export function heritagePlaque(k,x,y,z,width,height,title,caption='',color='#342d28'){
  k.box(x,y,z,width+.16,height+.12,.12,'#88704e');
  const paint=printMarquee({tag:caption,title,sub:'',color,accent:'#e0bb78'},width/height);
  k.face(x,y,z+.069,width,height,paint,0,true,768);
}

export function latticeFront(k,x,z,y,width,height,tint='#52413a',illuminated=true){
  k.box(x,y,z,width,height,.057,illuminated?'#c9bca1':'#3c423f');
  for(const u of [-1,1]){
    k.box(x+u*width*.5,y,z+.036,.10,height+.08,.129,tint);
    k.box(x,y+u*height*.5,z+.036,width+.12,.10,.129,tint);
  }
  const columns=Math.ceil(width/.21),rows=Math.ceil(height/.205);
  for(let i=1;i<columns;i++)k.box(x+width*(i/columns-.5),y,z+.041,.038,height,.079,tint);
  for(let i=1;i<rows;i++)k.box(x,y+height*(i/rows-.5),z+.041,width,.034,.078,tint);
  k.box(x,y-height/2-.126,z+.033,width+.18,.164,.153,'#73645a');
}
