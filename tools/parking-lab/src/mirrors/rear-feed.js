// Render real scene geometry (including measurement pins and ground tracks)
// in each of the five cube faces needed to cover the rear hemisphere.
// A single wide pinhole pass would undersample the centre and cannot cover
// fisheye rays approaching 90 degrees. Only one side of the lens is exposed.
import * as T from 'three'
import {rearSpec} from '../camera/camera.js'
import {orient,rearCamera,transform} from './optics.js'

const V=T.Vector3
const directions=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1]]
const tops=[[0,-1,0],[0,-1,0],[0,0,1],[0,0,-1],[0,-1,0]]
export function makeRearFeed(renderer,nearest=false){
  const lens=new T.PerspectiveCamera(90,1,.045,80)
  const filter=nearest?T.NearestFilter:T.LinearFilter
  const cube=new T.WebGLCubeRenderTarget(1,{generateMipmaps:false,minFilter:filter,magFilter:filter})
  const scene=new T.Scene(),quad=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={src:{value:cube.texture},sensor:{value:new T.Vector4()},
    k:{value:new T.Vector4()},maxRadius:{value:0},basis:{value:new T.Matrix3()},fish:{value:false}}
  const shader=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 q; void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 q;
      uniform samplerCube src;
      uniform vec4 sensor, k;
      uniform mat3 basis;
      uniform float maxRadius;
      uniform bool fish;
      void main(){
        // This pass writes raw sensor space. Both display surfaces already
        // mirror the complete rear feed including the guides.
        vec2 xy=(vec2(600.*q.x,330.*(1.-q.y))-sensor.xy)/sensor.zw;
        vec3 ray=vec3(xy,1.);
        gl_FragColor=vec4(0.,0.,0.,1.);
        if(fish){
          float r=length(xy);
          if(r>=maxRadius)return;
          float lo=0.,hi=1.57079632679;
          for(int i=0;i<20;++i){
            float t=.5*(lo+hi),s=t*t;
            float rd=t*(1.+s*(k.x+s*(k.y+s*(k.z+s*k.w))));
            if(rd<r)lo=t;
            else hi=t;
          }
          float theta=.5*(lo+hi);
          ray=vec3(xy*(sin(theta)/max(r,1.e-10)),cos(theta));
        }
        ray=basis*ray;
        if(ray.z>0.)gl_FragColor=vec4(textureCube(src,ray).rgb,1.);
      }`
  })
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),shader))
  function draw(p,car,rt,traces,paint){
    const s=rearSpec(car)
    if(!s.multi)return paint(rearCamera(lens,p,car,s),rt,false,traces)
    const size=Math.round(rt.width*.8)
    if(cube.width!==size)cube.setSize(size,size)
    lens.fov=90;lens.aspect=1;lens.updateProjectionMatrix()
    lens.position.copy(transform(p,new V(s.offset,s.height,s.back)))
    const axis=v=>orient(new V(...v),p)
    for(let i=0;i<5;i++){
      lens.up.copy(axis(tops[i]))
      lens.lookAt(axis(directions[i]).add(lens.position))
      lens.updateMatrixWorld()
      paint(lens,cube,false,traces,false,false,i)
    }
    uniforms.sensor.value.set(s.cx+.5,s.cy+.5,s.fx,s.fy)
    uniforms.k.value.set(s.k1,s.k2,s.k3,s.k4)
    uniforms.maxRadius.value=s.maxRadius
    uniforms.basis.value.fromArray([...s.right,...s.down,...s.forward])
    uniforms.fish.value=s.model==='fisheye'
    renderer.setRenderTarget(rt)
    renderer.clear()
    renderer.render(scene,quad)
  }
  // setSize releases attachments immediately; normal size is allocated
  // lazily on the first actually observed fisheye frame.
  draw.releaseExpanded=baseWidth=>{
    const size=Math.round(baseWidth*.8)
    if(cube.width>size)cube.setSize(size,size)
  }
  draw.releaseTarget=()=>cube.dispose()
  return draw
}
