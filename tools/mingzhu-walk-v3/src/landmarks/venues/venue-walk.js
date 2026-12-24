import {landmarkKit,printBoard} from '../landmark-kit.js';
import {interiorContact} from '../../buildings/interior-finishes.js';
import {windowGlass} from '../../commerce/shop-materials.js';

export const clamp01=value=>Math.max(0,Math.min(1,value));
export const between=(value,low,high)=>value>=low&&value<=high;
export const inRect=(x,z,[left,near,right,far],inset=0)=>
  between(x,left+inset,right-inset)&&between(z,near+inset,far-inset);

export function venueContactShadow(v){
  return interiorContact(v.T);
}

export function venueScene(T,materials,entry,background){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(62,1,.07,115),root=new T.Group();
  const sky=new T.HemisphereLight(0xfff0df,0x6d655a,1.80),key=new T.DirectionalLight(0xfff1df,1.50);
  key.position.set(-3,10,8);scene.background=new T.Color(background);scene.add(root,sky,key);
  const geometries=new Set(),textures=new Set(),mats=new Set(),targets=new Set(),kits=[];
  function kit(group=root,solid){
    const original=landmarkKit(T,materials,group,()=>0,solid);kits.push(original);
    const face=(...args)=>{
      const repaint=original.face(...args),material=group.children.at(-1).material;
      mats.add(material);textures.add(material.map);return repaint;
    };
    const staticTransitPanel=(...args)=>{
      original.staticTransitPanel(...args);
      const material=group.children.at(-1).material;
      mats.add(material);textures.add(material.map);
    };
    const staticFaceFromSource=(...args)=>{
      if(!original.staticFaceFromSource(...args))return false;
      const material=group.children.at(-1).material;
      mats.add(material);textures.add(material.map);return true;
    };
    return {...original,face,staticTransitPanel,staticFaceFromSource};
  }
  function finish(){for(const k of kits)k.finish();kits.length=0;}
  function material(options,unlit=false){
    const m=unlit?new T.MeshBasicMaterial(options):new T.MeshStandardMaterial(options);mats.add(m);return m;
  }
  function glass(tint){
    const m=windowGlass(T,{value:0},tint);mats.add(m);return m;
  }
  function mesh(group,geometry,material,label){
    const o=new T.Mesh(geometry,material);if(label)o.name=label;group.add(o);return o;
  }
  function geometry(position,index,uv){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
    if(index)geo.setIndex(index);
    if(uv)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();geometries.add(geo);return geo;
  }
  function board(k,x,y,z,w,h,title,sub='',tag='参观导向',color='#344c4d',rotation=0){
    return k.face(x,y,z,w,h,printBoard({tag,title,sub,color}),rotation,true,384);
  }
  function texture(canvas){
    const m=new T.CanvasTexture(canvas);m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;textures.add(m);return m;
  }
  function target(w,h){const m=new T.RenderTarget(w,h);targets.add(m);return m;}
  function dispose(){
    scene.traverse(o=>{
      if(o.userData.sharedVenueActor)return;
      if(o.isInstancedMesh)o.dispose();
      o.userData.releaseBones?.();
    });
    for(const m of targets)m.dispose();for(const m of mats)m.dispose();for(const t of textures)t.dispose();for(const g of geometries)g.dispose();
    scene.clear();
  }
  return {releaseGeometry(geo){geometries.delete(geo);geo.dispose();},T,materials,visit:entry,scene,root,camera,sky,key,kit,finish,material,glass,mesh,geometry,board,texture,target,dispose};
}

export function venueWalker(scene,start,floorAt){
  const {camera}=scene;
  const p={x:start[0],z:start[1],y:start[3]??0,yaw:start[2]??Math.PI,pitch:start[4]??0,seated:false};
  let eye=p.y+1.66;
  function step(keys,dt){
    if(p.seated)return;
    p.yaw+=dt*1.75*(+(keys.has('KeyQ')||keys.has('ArrowLeft'))-+(keys.has('KeyE')||keys.has('ArrowRight')));
    const forward=+(keys.has('KeyW')||keys.has('ArrowUp'))-+(keys.has('KeyS')||keys.has('ArrowDown'));
    const side=+keys.has('KeyD')-+keys.has('KeyA');
    if(!forward&&!side)return;
    const stride=dt*(keys.has('ShiftLeft')?5.35:3.55)/Math.max(1,Math.hypot(forward,side));
    const x=p.x+(Math.sin(p.yaw)*forward-Math.cos(p.yaw)*side)*stride;
    const z=p.z+(Math.cos(p.yaw)*forward+Math.sin(p.yaw)*side)*stride;
    function tryAt(X,Z){
      const y=floorAt(X,Z,p.y);
      if(y===null||Math.abs(y-p.y)>.34)return false;
      Object.assign(p,{x:X,z:Z,y});return true;
    }
    if(!tryAt(x,z)){tryAt(x,p.z);tryAt(p.x,z);}
  }
  function look(renderer,aspect,dt,render){
    const goal=p.y+(p.seated?1.16:1.66);eye+=(goal-eye)*(1-Math.exp(-14*dt));
    camera.userData.eyeHeight=eye-p.y;camera.userData.seated=!!p.seated;
    camera.position.set(p.x,eye,p.z);camera.lookAt(p.x+Math.sin(p.yaw)*9,eye+Math.tan(p.pitch)*9,p.z+Math.cos(p.yaw)*9);
    if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
    if(render)render(renderer,camera);
    else renderer.render(scene.scene,camera);
  }
  function place(x,z,yaw,pitch=0,y=0,seated=false){Object.assign(p,{x,z,yaw,pitch,y,seated});eye=y+(seated?1.16:1.66);}
  return {p,step,look,place,get eye(){return eye;},get position(){return [p.x,p.z,p.yaw,p.y];},
    orbit(dx,dy,center){p.yaw-=dx*.005;p.pitch=center?0:Math.max(-1.48353,Math.min(1.48353,p.pitch-dy*.003));},
  };
}

export function venueMap(g,p,zones,bounds,title,marks=[]){
  const [x0,z0,x1,z1]=bounds,scale=Math.min(176/(x1-x0),147/(z1-z0));
  const left=98-(x0+x1)/2*scale,top=108-(z0+z1)/2*scale;
  g.fillStyle='#253438';g.fillRect(0,0,196,196);
  for(const [x,z,X,Z,fill,label] of zones){
    g.fillStyle=fill;g.fillRect(left+x*scale,top+z*scale,(X-x)*scale,(Z-z)*scale);
    if(label){g.fillStyle='#f6ead1';g.font='11px sans-serif';g.textAlign='center';g.fillText(label,left+(x+X)/2*scale,top+(z+Z)/2*scale+3.5);}
  }
  for(const [x,z,fill] of marks){g.fillStyle=fill;g.beginPath();g.arc(left+x*scale,top+z*scale,3,0,Math.PI*2);g.fill();}
  g.save();g.translate(left+p.x*scale,top+p.z*scale);g.rotate(-p.yaw);g.fillStyle='#ffdc76';
  g.beginPath();g.moveTo(0,6);g.lineTo(-3.8,-3.8);g.lineTo(3.8,-3.8);g.closePath();g.fill();g.restore();
  g.fillStyle='#f9efdb';g.font='bold 13px sans-serif';g.textAlign='left';g.fillText(title,12,19,171);
}

export function timberFloor(v,group,x,z,width,depth,y,palette,stone=false){
  const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  let seed=3201;const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  for(let i=0;i<8;i++){
    g.fillStyle=palette[i%palette.length];g.fillRect(0,i*16,128,16);
    g.fillStyle=stone?'rgba(48,47,43,.20)':'rgba(40,26,19,.24)';g.fillRect(0,i*16,128,1);
    g.fillRect((i*37)%126,i*16,1,16);
  }
  for(let i=0;i<1250;i++){
    g.fillStyle=i%3?'rgba(255,248,230,.07)':'rgba(45,30,20,.11)';
    g.fillRect(128*rand(),128*rand(),stone?.7+rand()*1.6:1+rand()*38,.2+rand()*.7);
  }
  const texture=v.texture(c);texture.wrapS=texture.wrapT=1000;texture.repeat.set(width/4.8,depth/3.2);
  const material=v.material({map:texture,roughness:stone?.51:.66,metalness:stone?.12:.025,side:v.T.DoubleSide});
  const surface=v.mesh(group,v.materials.panel,material,stone?'水磨石地砖':'木饰面地板');
  surface.rotation.x=-Math.PI/2;surface.position.set(x,y,z);surface.scale.set(width,depth,1);
  return surface;
}
