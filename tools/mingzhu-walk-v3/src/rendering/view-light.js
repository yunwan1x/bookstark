// Fixed-quality street pass. Pair opposite samples to cancel depth gradients
// on inclined roads. Sky, silhouettes and far geometry cannot darken a pixel.
const visibility=`
 uniform sampler2D sceneDepth;
 uniform float nearZ,farZ,projection;
 uniform vec2 pixel;
 float metres(vec2 p){
   float d=texture2D(sceneDepth,p).r;
   return nearZ*farZ/(nearZ+(1.-d)*(farZ-nearZ));
 }
 float pairShade(vec2 p,float z,vec2 v,float r) {
   float a=z-metres(p+v*pixel), b=z-metres(p-v*pixel);
   vec2 t=vec2(a,b);
   vec2 depth=smoothstep(vec2(.016+.0006*z),vec2(.17*r+.025),t)
             *(1.-smoothstep(vec2(.55*r),vec2(r),abs(t)));
   float slope=smoothstep(.006+.0004*z,.042*r+.01,a+b);
   return (depth.x+depth.y)*slope;
 }
 float visibility(vec2 p){
   float z=metres(p);
   if(z>92.)return 1.;
   float r=clamp(.19*projection/z,1.3,12.);
   float w=clamp(r*z/projection*3.8,.15,1.15);
   float s=pairShade(p,z,vec2(r,0.),w)+pairShade(p,z,vec2(0.,r),w)
     +pairShade(p,z,vec2(.37,.37)*r,w*.8)+pairShade(p,z,vec2(-.37,.37)*r,w*.8)
     +pairShade(p,z,vec2(.68,-.29)*r,w)+pairShade(p,z,vec2(.29,.68)*r,w);
   return 1.-min(.21,.043*s)*(1.-smoothstep(43.,92.,z));
 }`;
export function streetPass(T,renderer){
 let target,plane,scene,history,failed=false,previous,projection,cameraId;
 let steady=0,phase=0,last=-Infinity;
 // Both samples use unfiltered scene colours. Never feed the occlusion or
 // a recursively accumulated image back into the next frame.
 const resolve=`
   uniform sampler2D lastColour;
   uniform float previousWeight;
   void main(){
     vec4 c=texture2D(sceneColor,screen);
     if(previousWeight>0.){
       vec3 old=texture2D(lastColour,screen).rgb;
       vec3 delta=abs(old-c.rgb);
       // Moving traffic, foliage and specular highlights can still move
       // in a locked view. Discard discontinuities, bound smaller changes.
       float match=1.-smoothstep(.12,.36,max(delta.r,max(delta.g,delta.b)));
       c.rgb+=clamp(old-c.rgb,vec3(-.12),vec3(.12))*previousWeight*match;
     }
     gl_FragColor=vec4(c.rgb*visibility(screen),c.a);
   }`;
 const gl=renderer.getContext();
 const uniforms={previousWeight:{value:0},lastColour:{value:null},sceneColor:{value:null},sceneDepth:{value:null},pixel:{value:new T.Vector2()},
    nearZ:{value:0},farZ:{value:0},projection:{value:1}};
 function release(){
   target?.dispose();target=null;history?.dispose();history=null;
   uniforms.lastColour.value=null;uniforms.previousWeight.value=steady=phase=0;last=-Infinity;
   uniforms.sceneColor.value=uniforms.sceneDepth.value=null;
 }
 function setup(w,h){
   const rt=new T.RenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h),
     samples:Math.min(4,renderer.capabilities.maxSamples,gl.getParameter(gl.SAMPLES))});
   rt.mzDisplay=true;rt.texture.name='街景 · 原色';
   uniforms.sceneColor.value=rt.texture;uniforms.sceneDepth.value=rt.depthTexture;
   uniforms.pixel.value.set(1/w,1/h);
   if(!scene){
     scene=new T.Scene();
     plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
       toneMapped:false,depthTest:false,depthWrite:false,uniforms,
       vertexShader:'varying vec2 screen;void main(){screen=uv;gl_Position=vec4(position.xy,0.,1.);}',
       fragmentShader:'varying vec2 screen; uniform sampler2D sceneColor;'+visibility+resolve
     }));
     plane.frustumCulled=false;scene.add(plane);
   }
   target=rt;
 }
 function draw(camera,render,time,moving){
   const {width:w,height:h}=renderer.domElement;
   if(failed||renderer.getRenderTarget()||!w||!h||w*h>2800000){release();return render();}
   if(!target||target.width!==w||target.height!==h){
     release();setup(w,h);
     try{
       renderer.setRenderTarget(target);
       failed=gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE;
     }finally{renderer.setRenderTarget(null);}
     if(failed){release();return render();}
   }
   uniforms.nearZ.value=camera.near;uniforms.farZ.value=camera.far;
   uniforms.projection.value=camera.projectionMatrix.elements[5]*.5*h;
   const m=camera.projectionMatrix,world=camera.matrixWorld;
   camera.updateMatrixWorld();
   // Stop immediately on input, projection changes, cuts or a frame gap.
   const still=!moving&&time>last&&time-last<125&&cameraId===camera.id&&
     previous?.equals(world)&&projection.equals(m);
   steady=still?Math.min(steady+1,3):0;
   if(steady<3)phase=0;
   const temporal=steady===3;
   if(temporal&&!history){
     history=new T.RenderTarget(w,h,{depthBuffer:false});
     history.texture.name='静止视角 · 前帧';
     renderer.initRenderTarget(history);
   }
   (previous??=world.clone()).copy(world);(projection??=m.clone()).copy(m);
   const frame=renderer.info.render.frame;
   if(temporal){
     const offset=phase>0?-.36:.36;
     m.elements[8]+=offset/w;m.elements[9]+=offset/h;
     camera.projectionMatrixInverse.copy(m).invert();
   }
   try{renderer.setRenderTarget(target);render();}finally{
     if(temporal){m.copy(projection);camera.projectionMatrixInverse.copy(m).invert();}
     renderer.setRenderTarget(null);
   }
   const drawn=renderer.info.render.frame!==frame;
   uniforms.previousWeight.value=phase&&drawn?.5:0;
   uniforms.lastColour.value=phase?history.texture:target.texture;
   renderer.render(scene,camera);
   if(temporal&&drawn){
     renderer.copyTextureToTexture(target.texture,history.texture);
     phase=phase>0?-1:1;
   }else phase=0;
   cameraId=camera.id;last=drawn?time:-Infinity;
 }
 return {draw,release,get blend(){return uniforms.previousWeight.value;},get active(){return !!target;}};
}
