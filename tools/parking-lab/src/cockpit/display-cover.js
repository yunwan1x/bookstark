import * as T from 'three'
import {worldLight} from '../rendering/world-light.js'

// The reflection belongs to the cover glass, not the rendered pixels. Trace
// in the screen's basis first, then into the cabin to find a window or headrest.
// Reflections move with the eye even while the instruments are stationary.
export function displayCover(root,car,w,h,cluster){
  const frame=new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(root.quaternion))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{basis:{value:frame},centre:{value:root.position},size:{value:new T.Vector3(car.w,car.h,car.l)},
      glass:{value:new T.Vector2(w,h)},coat:{value:cluster?.62:1},
      outdoor:worldLight.outdoorEnv,illumination:worldLight.illumination},
    vertexShader:`varying vec3 local,V;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        V=(cameraPosition-p.xyz)*mat3(modelMatrix);
        local=position;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`uniform mat3 basis;
      uniform vec3 centre,size;
      uniform vec2 glass;
      uniform float outdoor,coat,illumination;
      varying vec3 local,V;
      float zone(float x,float a,float b,float r){
        return smoothstep(a-r,a+r,x)*(1.-smoothstep(b-r,b+r,x));
      }
      void main(){
        vec2 edge=abs(local.xy)-glass*.5;
        float sdf=length(max(edge+.003,0.))+min(max(edge.x,edge.y)+.003,0.)-.003;
        if(sdf>.006)discard;
        vec3 v=normalize(V);
        vec3 r=basis*vec3(-v.x,-v.y,v.z);
        vec3 p=basis*local+centre;
        float t=(.349*size.z-p.z)/max(.009,r.z);
        vec3 h=p+t*r;
        float rear=zone(h.x,-size.x*.323,size.x*.323,.07)*zone(h.y,size.y*.664,size.y*.907,.084);
        float seat=zone(abs(h.x),size.x*.132,size.x*.286,.035)*(1.-smoothstep(size.y*.72,size.y*.801,h.y));
        float side=(sign(r.x)*size.x*.39-p.x)/(r.x+.00001);
        vec3 s=p+side*r;
        float window=zone(s.y,size.y*.619,size.y*.932,.058)*
          (zone(s.z,-size.z*.14,size.z*.034,.046)+zone(s.z,size.z*.058,size.z*.225,.057));
        float light=mix(window,rear*(1.-seat),smoothstep(-.12,.10,side-t));
        float fres=pow(1.-max(0.,v.z),4.);
        float top=1.-smoothstep(.0007,.0022,abs(sdf-.0051));
        float indoor=.27+.58*pow(.5+.5*cos(h.x*4.+1.7*h.y),8.);
        float level=mix(indoor,1.,outdoor)*illumination;
        vec3 reflected=vec3(.71,.842,1.)*(.002+.043*light+.018*fres+.043*top*smoothstep(.0,.078,local.y));
        reflected+=vec3(.018,.017,.014)*(1.-smoothstep(.00,.146,abs(h.y-size.y*.927)));
        gl_FragColor=vec4(reflected*level*coat,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const pane=new T.Mesh(new T.PlaneGeometry(w+.012,h+.012),material)
  pane.position.z=.00174
  pane.name='Anti-reflective instrument glass'
  pane.renderOrder=6
  pane.raycast=()=>{}
  root.add(pane)
}
