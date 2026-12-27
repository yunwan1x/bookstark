import * as T from 'three'
const V=T.Vector3
// Positive radius, sphere centre behind the reflecting surface.
// Local coordinates are measured on the tangent plane at the mirror pole.
export function sphereRay(g,r,u,v){
  const x=(u-.5)*g.w,y=(.5-v)*g.h
  const h=Math.sqrt(r*r-x*x-y*y)
  const offset=g.right.clone().multiplyScalar(x).addScaledVector(g.up,y)
  const normal=offset.clone().addScaledVector(g.n,h).divideScalar(r)
  const origin=g.center.clone().add(offset).addScaledVector(g.n,h-r)
  const ray=origin.clone().sub(g.eye).normalize().reflect(normal)
  return {origin,normal,ray}
}
// Give the reprojection room for the padded frustum and curved edges.
// Both side mirrors reuse this buffer, whose size follows the selected feed.
export function convexPixels(width,height){
  return [Math.max(888,Math.ceil(width*1.25)),Math.max(624,Math.ceil(height*1.25))]
}
// A depth map from a paraxial virtual pupil is the initial visibility estimate.
// Iterate the sampled depth along each spherical reflection ray to account
// for off-axis parallax. A single depth layer cannot recover disocclusions.
export function makeConvex(renderer,inspectionSamples=0){
 const gl=renderer.getContext()
 const floatRT=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'))
 const buffer=new T.WebGLRenderTarget(888,624,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,type:floatRT?T.HalfFloatType:T.UnsignedByteType})
 buffer.depthTexture=new T.DepthTexture(888,624,T.UnsignedIntType)
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const lens=new T.PerspectiveCamera(42,888/624,.035,120)
 const uniforms={
   picture:{value:buffer.texture}, depths:{value:buffer.depthTexture},
   size:{value:new T.Vector2()},N:{value:new V()},X:{value:new V()},Y:{value:new V()},
   E:{value:new V()},C:{value:new V()},radius:{value:1},
   project:{value:new T.Matrix4()},toEye:{value:new T.Matrix4()},range:{value:new T.Vector2()}
 }
 const mat=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
 vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 varying vec2 v;
 uniform sampler2D picture,depths;
 uniform vec3 N,X,Y,E,C;
 uniform float radius;
 uniform vec2 size,range;
 uniform mat4 project,toEye;
 vec2 pixel(vec3 p){
   vec4 q=project*vec4(p,1.);
   return q.xy/q.w*.5+.5;
 }
 // A mirror pixel does not cover a constant area on the depth camera.
 // Integrate a rotated four-point pattern over the final footprint,
 // limiting the filter at disocclusions and keeping magnified detail.
 vec4 coverage(vec2 p){
   vec2 grid=vec2(textureSize(picture,0));
   vec2 dx=dFdx(p)*grid,dy=dFdy(p)*grid;
   float a=length(dx),b=length(dy);
   dx*=min(1.,2.1/max(.01,a))/grid;
   dy*=min(1.,2.1/max(.01,b))/grid;
   vec2 q=.375*dx+.125*dy,r=.125*dx-.375*dy;
   vec4 mid=texture2D(picture,p);
   if(grid.x<=888.&&grid.y<=624.)return mid;
   vec4 sample4=texture2D(picture,p+q)+texture2D(picture,p-q)
     +texture2D(picture,p+r)+texture2D(picture,p-r);
   return mix(mid,.25*sample4,.87*smoothstep(.68,1.47,max(a,b)));
 }
 void main(){
   vec2 xy=(vec2(1.-v.x,v.y)-.5)*size;
   float z=sqrt(radius*radius-dot(xy,xy));
   vec3 d=X*xy.x+Y*xy.y;
   vec3 norm=(d+z*N)/radius;
   vec3 m=C+d+(z-radius)*N;
   vec3 ray=reflect(normalize(m-E),norm);
   vec3 a=(toEye*vec4(m,1.)).xyz;
   vec3 b=(toEye*vec4(ray,0.)).xyz;
   // Traverse the mirrored epipolar segment in screen space. Use the
   // nearest self-consistent intersection, even for a thin foreground item.
   vec2 start=pixel(a+.07*b),end=pixel(a+65.*b);
   vec2 p=end;
   float nearest=1000.;
   vec2 back=end;float deepest=0.;
   // Keep sampling density in ray slopes while the source FOV adapts.
   float steps=clamp(ceil(length((end-start)/vec2(project[0][0],project[1][1]))*800.),3.,48.);
   for(int i=0;i<=48;i++){
     if(float(i)>steps)break;
     vec2 probe=mix(start,end,float(i)/steps);
     float zbuf=texture2D(depths,probe).r;
     float depth=range.x*range.y/(range.y-zbuf*(range.y-range.x));
     if(depth>=deepest){deepest=depth;back=probe;}
     float dist=(-depth-a.z)/b.z;
     if(dist<.005||dist>=nearest)continue;
     vec2 sampleAt=pixel(a+dist*b);
     float check=texture2D(depths,sampleAt).r;
     float actual=range.x*range.y/(range.y-check*(range.y-range.x));
     if(abs(actual-depth)<.025*depth){
        nearest=dist;
        p=pixel(a+((-actual-a.z)/b.z)*b);
     }
   }
   if(nearest>999.)p=back;
   gl_FragColor=coverage(p);
 }`})
 scene.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
 function reflect(g,r,target,renderScene,far=120,compact=false,journey=false){
   lens.far=far
   // The unexpanded pane occupies only a fraction of the driving
   // canvas. Keep the full inspection ray grid for enlarged mirrors.
   const [w,h]=!compact?convexPixels(target.width,target.height):!journey?[512,360]:
     target.width<=172?[288,203]:[416,293]
   if(w!==buffer.width||h!==buffer.height){
     buffer.setSize(w,h)
     // Sample coverage at the original silhouettes, before the nonlinear
     // reprojection. Bound additional storage on high-DPI screens.
     const enlarged=w>888||h>624
     buffer.samples=enlarged&&w*h*inspectionSamples<=8250000?inspectionSamples:0
     const depth=buffer.depthTexture
     depth.image.width=w;depth.image.height=h
     depth.needsUpdate=true
     // Interpolate colour for subpixel detail on inspection. Depth must
     // stay nearest to avoid inventing surfaces across object boundaries.
     const filter=enlarged?T.LinearFilter:T.NearestFilter
     buffer.texture.minFilter=buffer.texture.magFilter=filter
   }
   const {ray}=sphereRay(g,r,.5,.5)
   // Bias the depth camera towards the tangential pupil at oblique incidence.
   // This is a visibility approximation only. Reflection rays remain exact.
   const d=g.eye.distanceTo(g.center),b=1/(1/d+2/(r*(.25+.75*ray.dot(g.n))))
   lens.position.copy(g.center).addScaledVector(ray,-b)
   lens.up.copy(g.up);lens.lookAt(g.center)
   lens.near=Math.max(.04,b-.11)
   lens.updateMatrixWorld()
   // Fit the four aperture corners at the surface and at infinity. A point
   // along each ray projects between those ends. Pad for curved boundaries.
   const eye=lens.matrixWorldInverse
   let width=0,height=0
   for(const u of [0,1])for(const v of [0,1]){
     const q=sphereRay(g,r,u,v)
     for(const p of [q.origin.applyMatrix4(eye),q.ray.transformDirection(eye)]){
       width=Math.max(width,Math.abs(p.x/p.z))
       height=Math.max(height,Math.abs(p.y/p.z))
     }
   }
   lens.aspect=width/height
   lens.fov=360/Math.PI*Math.atan(height*1.07)
   lens.updateProjectionMatrix()
   renderScene(lens,buffer)
   uniforms.N.value.copy(g.n);uniforms.X.value.copy(g.right);uniforms.Y.value.copy(g.up)
   uniforms.E.value.copy(g.eye);uniforms.C.value.copy(g.center)
   uniforms.radius.value=r;uniforms.size.value.set(g.w,g.h)
   uniforms.toEye.value.copy(lens.matrixWorldInverse);uniforms.project.value.copy(lens.projectionMatrix)
   uniforms.range.value.set(lens.near,lens.far)
   renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,cam)
 }
 reflect.releaseTarget=()=>buffer.dispose()
 return reflect
}
