import * as T from 'three'

// A wrapped volume in world metres, depth-tested with traffic and glazing.
// Only the falling water moves. The volume follows the eye in whole cells
// so looking around a stationary car does not rotate the shower with it.
export function drizzle(){
  const geometry=new T.BufferGeometry()
  const p=new Float32Array(7680*6)
  const storm={value:0}
  let seed=861
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  for(let i=0;i<p.length;i+=6){
    p[i]=p[i+3]=rand()*32
    p[i+1]=p[i+4]=rand()*17
    p[i+2]=p[i+5]=rand()*32
  }
  geometry.setAttribute('position',new T.BufferAttribute(p,3))
  const clock={value:0},day={value:0},movement={value:new T.Vector2()}
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock,day,movement,storm},
    vertexShader:`
      uniform float clock,day,storm;
      uniform vec2 movement;
      varying float opacity;
      void main(){
        float speed=5.4+.145*position.x;
        vec3 box=vec3(32.,17.,32.);
        vec3 wind=vec3(1.04+2.4*storm,-speed-3.1*storm,-.42-.72*storm);
        vec3 d=mod(position+wind*clock-cameraPosition+.5*box,box)-.5*box;
        float r=length(d);
        float end=float(gl_VertexID%2);
        float fade=smoothstep(2.45,4.2,r)*(1.-smoothstep(10.,16.,r));
        opacity=mix(.11,.035,end)*fade*(.6+.4*day)*(1.+.52*storm);
        vec3 streak=wind-vec3(movement.x,0.,movement.y);
        d+=end*streak*.015;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*d,1.);
      }`,
    fragmentShader:`varying float opacity;
      void main(){
        gl_FragColor=vec4(.65,.72,.78,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const lines=new T.LineSegments(geometry,mat)
  lines.frustumCulled=false
  lines.name='Light rain'
  lines.raycast=()=>{}
  return {lines,update(state,visible){
    lines.visible=visible
    if(!visible)return
    storm.value=+(state.weather==='storm')
    geometry.setDrawRange(0,(storm.value?7680:4608)*2)
    const s=state.vehicle
    const v=state.walker?0:s.v
    movement.value.set(v*Math.sin(s.pose.yaw),-v*Math.cos(s.pose.yaw))
    clock.value=state.time
    day.value=state.day
  },dispose(){
    geometry.dispose();mat.dispose()
  }}
}
