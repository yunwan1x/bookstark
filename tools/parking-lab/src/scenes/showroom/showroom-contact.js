import * as T from 'three'

// Detail pass for the outdoor turntable only. The depth test is performed
// on the same live meshes used for driving. Reconstruct a view-space
// neighbourhood in metres, even when inspecting a small crop of the car.
export function contactLight(renderer,camera){
  const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:depth,colorSpace:T.SRGBColorSpace,
    samples:Math.min(4,renderer.capabilities.maxSamples)
  })
  const size=new T.Vector2()
  const uniforms={photo:{value:target.texture},distanceTex:{value:depth},
    inverseLens:{value:camera.projectionMatrixInverse},size:{value:size}}
  const material=new T.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 uv0;
      void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D photo,distanceTex;
      uniform mat4 inverseLens;
      uniform vec2 size;
      varying vec2 uv0;
      vec3 pointAt(vec2 screen,float d){
        vec4 v=inverseLens*vec4(screen*2.-1.,d*2.-1.,1.);
        return v.xyz/v.w;
      }
      vec3 offsetAt(vec2 stepPx,vec3 p){
        vec2 s=uv0+stepPx/size;
        return pointAt(s,texture2D(distanceTex,s).r)-p;
      }
      float shadowTap(vec3 normal,vec3 dp,float pitch){
        float r=length(dp);
        float toward=max(0.,(dot(normal,dp)-.37*pitch)/max(.0001,r)-.074);
        return toward*(1.-smoothstep(.013,.144,r));
      }
      float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
      void main(){
        vec3 c=texture2D(photo,uv0).rgb;
        float d=texture2D(distanceTex,uv0).x;
        vec3 p=pointAt(uv0,d);
        vec3 normal=cross(dFdx(p),dFdy(p));
        float jitter=noise(gl_FragCoord.xy);
        if(d<.999999){
          normal=normalize(normal+vec3(0.,0.,1e-12));
          float pitch=2.*inverseLens[1][1]*abs(p.z)/size.y;
          float radius=clamp(.105/pitch,6.,48.);
          // A derivative from one fragment quad can follow a single
          // decimated sliver, darkening a continuous panel. Estimate
          // the tangent over a few millimetres. Keep the local estimate
          // at silhouettes and reuse the four taps in the visibility sum.
          float stepPx=clamp(floor(.006/pitch+.5),2.,5.);
          vec2 u0=vec2(stepPx,0.);
          vec3 xp=offsetAt(u0,p),xm=offsetAt(-u0,p);
          vec3 yp=offsetAt(u0.yx,p),ym=offsetAt(-u0.yx,p);
          float depth=max(max(abs(xp.z),abs(xm.z)),max(abs(yp.z),abs(ym.z)));
          if(depth<stepPx*pitch*3.){
            vec3 broad=cross(xp-xm,yp-ym);
            normal=normalize(broad+vec3(0.,0.,1e-12));
          }
          float sum=shadowTap(normal,xp,pitch)+shadowTap(normal,xm,pitch)
                   +shadowTap(normal,yp,pitch)+shadowTap(normal,ym,pitch);
          float angle=6.283*jitter;
          vec2 axis=vec2(cos(angle),sin(angle));
          for(int i=4;i<16;i++){
            float f=(float(i)+.5)/16.;
            vec3 dp=offsetAt(axis*(1.21+radius*f*f),p);
            sum+=shadowTap(normal,dp,pitch);
            axis=mat2(-.737369,.67549,-.67549,-.737369)*axis;
          }
          float visibility=1.-min(.53,.128*sum);
          c*=visibility;
          // A small optical footprint keeps highlights on chrome and
          // the wheel spokes from turning into dotted one-pixel lines.
          vec2 u=vec2(.656,0.)/size, v=vec2(0.,.656)/size;
          vec3 mean=(texture2D(photo,uv0+u).rgb+texture2D(photo,uv0-u).rgb+
                     texture2D(photo,uv0+v).rgb+texture2D(photo,uv0-v).rgb)*.25;
          c=mix(c,mean*visibility,.176);
          c*=(.996+.029*(jitter-.5))*vec3(.993,1.,1.015);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),material)
  screen.frustumCulled=false
  return {
    draw(floor,display,w,h){
      const old=renderer.getRenderTarget()
      size.set(w,h)
      target.setSize(w,h)
      renderer.setRenderTarget(target)
      try{
        renderer.clear()
        renderer.render(floor,camera)
        renderer.render(display,camera)
      }finally{renderer.setRenderTarget(old)}
      renderer.clear()
      renderer.render(screen,camera)
    },
    dispose(){
      screen.geometry.dispose()
      target.dispose()
      material.dispose()
    }
  }
}
