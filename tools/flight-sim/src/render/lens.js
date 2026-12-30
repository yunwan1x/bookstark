import * as T from 'three'
import {lensTargets} from './lens-targets.js'

// Use the actual camera depth to separate the subject from the apron. The
// tracking camera is moving with the aircraft, so the ground streaks in the
// opposite direction. Only the tracking and engine lenses need this pass.
export function photographicLens(device,targets) {
  if(!device.extensions.has('EXT_color_buffer_float'))return
  targets??=lensTargets(device)
  const pass=new T.Scene()
  const uniforms={
    frame:targets.frame,depthMap:targets.depthMap,
    pixel:targets.pixel,range:{value:new T.Vector2()},
    focus:{value:222},travel:{value:0},strength:{value:1},closeUp:{value:0},apron:{value:0}
  }
  const mat=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform sampler2D frame,depthMap;
      uniform vec2 pixel,range;
      uniform float focus,travel,closeUp,apron,strength;
      varying vec2 vUv;
      void main(){
        float depth=texture2D(depthMap,vUv).x;
        float distanceZ=range.x*range.y/(range.y-depth*(range.y-range.x));
        float sky=step(.999998,depth);
        float error=abs(focus/max(1.,distanceZ)-1.);
        float outOfFocus=mix(smoothstep(.17,.52,error),smoothstep(.22,.82,error),closeUp);
        float ground=1.-smoothstep(.53,.92,vUv.y);
        vec2 scale=pixel*(1./(810.*pixel.y));
        float blur=strength*outOfFocus*mix(mix(1.87,2.38,closeUp),.87,apron);
        float smear=strength*travel*ground*(.21+.79*outOfFocus)*min(2.,focus/distanceZ);
        // Keep the interior of the airframe in the plane of sharp focus.
        smear*=smoothstep(.137,.22,error);
        vec3 col=texture2D(frame,vUv).rgb;
        if((blur>.06||smear>.1)&&sky<.5){
          vec3 sum=col;
          float angle=.5;
          for(int i=0;i<12;i++){
            float t=(float(i)+.5)/12.;
            vec2 offset=vec2(cos(angle),sin(angle))*sqrt(t)*blur;
            offset.x+=smear*(t-.5);
            sum+=texture2D(frame,vUv+offset*scale).rgb;
            angle+=2.399963;
          }
          col=sum/13.;
        }
        float edge=dot(vUv-.5,vUv-.5);
        col*=1.-strength*.34*edge*edge;
        gl_FragColor=vec4(col,1.);
        if(sky<.5){
          #include <tonemapping_fragment>
        }
        #include <colorspace_fragment>
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        gl_FragColor.rgb+=(noise-.5)*.011*strength;
      }`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  quad.frustumCulled=false
  pass.add(quad)
  return {
    draw(scene,eye,focus,travel,closeUp,apron=false,strength=1) {
      uniforms.range.value.set(eye.near,eye.far)
      uniforms.focus.value=focus
      uniforms.travel.value=travel
      uniforms.strength.value=strength
      uniforms.closeUp.value=+closeUp
      uniforms.apron.value=+apron
      targets.draw(scene,eye,pass)
    },
    dispose() {
      targets.release(pass)
      mat.dispose()
      quad.geometry.dispose()
    }
  }
}
