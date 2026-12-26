import * as T from 'three'
import scriptMark from '../../assets/cola.svg'

// The vector paths are rasterised once at high resolution. Store a single
// alpha channel design, then orient it independently on each side in model space.
export function signature() {
  const c=document.createElement('canvas')
  c.width=2048
  c.height=656
  const g=c.getContext('2d')
  g.fillStyle='#fff'
  g.translate(8,9)
  g.scale(2032/615.08,638/192.94)
  const vector=new DOMParser().parseFromString(scriptMark,'image/svg+xml')
  for(const path of vector.querySelectorAll('path'))g.fill(new Path2D(path.getAttribute('d')))
  const map=new T.CanvasTexture(c)
  map.anisotropy=8
  return map
}

export function fuselagePaint(g,x,y){
  g.fillStyle='#ed0a20'
  g.fillRect(0,0,4096,512)
  // Two offset curves form a tapered ribbon below the cabin windows.
  function wave(depth,color) {
    g.beginPath()
    g.moveTo(0,y(-1.39-depth*.44))
    g.bezierCurveTo(x(-30),y(-2.2-depth*.68),x(-18),y(1.17-depth*1.23),x(-7),y(-.69-depth))
    g.bezierCurveTo(x(6),y(-2.96-depth*.68),x(17),y(-2.23-depth*.44),x(26),y(-.57-depth*.85))
    g.bezierCurveTo(x(34),y(.91-depth*1.2),x(35),y(1.81-depth*.43),4096,y(2.31-depth*.15))
    g.lineTo(4096,512);g.lineTo(0,512);g.closePath()
    g.fillStyle=color;g.fill()
  }
  wave(0,'#fffcf5')
  wave(.32,'#a80b1a')
  wave(.51,'#fffefa')
}

export const markings={
  body:`
    // Clear the main-deck doors and both rows of passenger windows.
    vec2 markUv=vec2(.5-sign(p.x)*(p.z+20.85)/11.8,.5+(p.y-2.08)/2.31);
    vec2 extent=abs(markUv-.5);
    float label=texture2D(signature,markUv).a*step(max(extent.x,extent.y),.5);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.923,.88),label);`,
  nacelle:`
    vec2 markUv=vec2(.5-sign(p.x)*(p.z+.44)/2.71,.5+(p.y-.04)/.873);
    vec2 extent=abs(markUv-.5);
    float label=texture2D(signature,markUv).a*step(max(extent.x,extent.y),.5);
    float line=abs(p.y+.765-.19*cos((p.z+.65)*1.51));
    label=max(label,1.-smoothstep(.077,.109,line));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.923,.88),label);`,
  fin:`
    vec2 pTail=p.zy-vec2(31.72,8.55);
    vec2 local=vec2(dot(pTail,vec2(.811,.585)),dot(pTail,vec2(-.585,.811)));
    vec2 markUv=vec2(.5-sideSign*local.x/8.2,.5+local.y/2.62);
    vec2 extent=abs(markUv-.5);
    float label=texture2D(signature,markUv).a*step(max(extent.x,extent.y),.5);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.923,.88),label);`
}
