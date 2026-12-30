import {Vector3} from 'three'

// Round in the sun camera's basis as well as in the street grid. Moving
// the target four metres in world Z otherwise moves the silhouette by a
// fractional texel on both axes. Keep the orthographic frustum unchanged.
export function trackStreetSun(sun,direction){
  const {camera,mapSize}=sun.shadow
  const right=new Vector3(),up=new Vector3()
  const align=(p,axis,step)=>{
    const d=p.dot(axis)
    p.addScaledVector(axis,Math.round(d/step)*step-d)
  }
  return (x,y,z)=>{
    const p=sun.target.position.set(Math.round(x/4)*4,y,Math.round(z/4)*4)
    right.crossVectors(camera.up,direction).normalize()
    up.crossVectors(direction,right).normalize()
    align(p,right,(camera.right-camera.left)/(mapSize.x*camera.zoom))
    align(p,up,(camera.top-camera.bottom)/(mapSize.y*camera.zoom))
    sun.position.copy(direction).multiplyScalar(61).add(p)
  }
}

// WebGLShadowMap creates the comparison texture just before the colour
// pass. Resolve its current attachment when Three uploads the uniforms,
// including on the very first frame and after a context restore.
export function streetSunReceiver(sun){
  if(!sun)return
  const {shadow}=sun
  const depth=()=>shadow.map?.depthTexture
  return {
    streetDepth:{get value(){return depth()??null}},
    streetProjection:{value:shadow.matrix},
    streetDepthScale:{get value(){
      return sun.castShadow&&depth()?.compareFunction!=null?1/(shadow.camera.far-shadow.camera.near):0
    }}
  }
}

// A comparison sample uses the same hardware bilinear depth tests as
// Three's PCF path. Bias is measured along the light ray in metres. For
// the cabin, start beyond the car roof: its own window openings and
// pillars are already tested in the vehicle coordinate frame.
const sampling=`
uniform highp sampler2DShadow streetDepth;
uniform mat4 streetProjection;
uniform float streetDepthScale;
float streetSunAt(vec3 point,float bias){
  if(streetDepthScale==0.)return 1.;
  vec3 q=(streetProjection*vec4(point,1.)).xyz;
  q.z-=bias*streetDepthScale;
  if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  return texture(streetDepth,q);
}
`

export function receiveStreetSun(root,receiver){
  if(!receiver)return
  root.traverse(o=>{
    const m=o.material
    if(!m?.fragmentShader?.includes('#ifdef STREET_SUN')||m.defines?.STREET_SUN)return
    Object.assign(m.uniforms,receiver)
    m.defines={...m.defines,STREET_SUN:1}
    m.fragmentShader=sampling+m.fragmentShader
    m.needsUpdate=true
  })
}
