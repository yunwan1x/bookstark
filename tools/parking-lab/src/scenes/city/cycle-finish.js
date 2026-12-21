import * as T from 'three'
import {tex,sheet,label,stroke} from './geom.js'
import {scenerySample} from '../highway/highway-environment.js'

// The top six rows are fictional registrations. A rider keeps the same
// cell as neighbours enter or leave an instanced batch, including mirrors.
function prints(){
  return sheet(1024,512,c=>{
    for(let i=0;i<48;i++){
      const x=(i%8)*128,y=Math.floor(i/8)*64
      c.fillStyle='#c3e8dc';c.fillRect(x,y,128,64)
      stroke(c,x+4,y+4,120,56,5,'#b9e1d5','#154f44',2.6)
      label(c,'明 珠',x+64,y+16,15,'#1e504b',58)
      label(c,17432+(i*2857)%78669,x+64,y+40,32,'#103e38',104,800)
      for(const u of [14,114]){
        stroke(c,x+u-4,y+9,8,8,4,'#42665d')
        stroke(c,x+u-3,y+9,6,5,3,'#e2eeef')
      }
    }
    // Woven delivery bag panel, bicycle operator badge, mirrored lamp cup.
    c.fillStyle='#ffb726';c.fillRect(0,384,384,128)
    c.fillStyle='#3e3029'
    c.fill(new Path2D('M32 452l38-41h52l-22 27h30l-61 52 11-38z'))
    label(c,'即时配送',245,448,50,'#342b29',209,800)
    c.fillStyle='#1b3f46';c.fillRect(384,384,256,128)
    stroke(c,392,392,240,112,21,null,'#dff6eb',5)
    label(c,'明珠单车',512,453,47,'#f4fff0',210)
    const lens=c.createRadialGradient(832,447,7,832,447,62)
    for(const [t,tint] of [[0,'#fffce4'],[.28,'#fffdf3'],[.42,'#b7cada'],
      [.6,'#eaf7fc'],[.75,'#849aaa'],[.8,'#fffde3'],[.92,'#fffde3'],[1,'#485762']])lens.addColorStop(t,tint)
    c.fillStyle=lens;c.fillRect(768,384,128,128)
    for(let x=781;x<889;x+=6){c.fillStyle='#617e9123';c.fillRect(x,400,2,96)}
  })
}

export function printPanel(b,mark,x,y,z,w,h,yaw=0,pitch=0){
  const [left,top,width,height]={
    registration:[0,0,128,64],courier:[0,384,384,128],
    basket:[384,384,256,128],lamp:[768,384,128,128]
  }[mark]
  const g=mark==='lamp'?new T.CircleGeometry(w/2,20):new T.PlaneGeometry(w,h)
  const uv=g.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,
    (left+2+uv.getX(i)*(width-4))/1024,1-(top+height-2-uv.getY(i)*(height-4))/512)
  g.userData.print=true
  b.add(g,0xffffff,x,y,z,yaw,pitch)
}

// Body paint uses the same multiplier in the full and simplified shaders.
// A negative clear-coat value marks painted surfaces. The remaining metal,
// rubber, glass and printed panels keep their own colour at every distance.
function tint(vertex){
  return 'attribute float coat; attribute vec4 trafficState;\n'+vertex
    .replace('#include <color_vertex>',`
      #include <color_vertex>
      if(coat<0.)vColor.rgb*=trafficState.yzw;
    `)
}
export function distantFinish(){
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  mat.onBeforeCompile=shader=>{shader.vertexShader=tint(shader.vertexShader)}
  return mat
}

export function cycleFinish(){
  // Reuse the moving car probe. The per-vertex clear coat excludes rubber,
  // saddles and fabric. Printed parts share this draw with the metalwork.
  const material=new T.MeshPhongMaterial({
    map:tex(prints(),false,4),vertexColors:true,shininess:53,specular:0x62686e
  })
  const vary='varying float gloss;\n'
  return {material,bind(environment){
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,environment)
      shader.vertexShader=vary+tint(shader.vertexShader)
        .replace('#include <uv_vertex>',`
          #include <uv_vertex>
          gloss=abs(coat);
          if(uv.y>.8)vMapUv+=vec2(mod(trafficState.x,8.)/8.,-floor(trafficState.x/8.)/8.);
        `)
      shader.fragmentShader=vary+scenerySample+'\n'+shader.fragmentShader
        .replace('#include <map_fragment>',
          'if(vMapUv.x>=0.) diffuseColor*=texture2D(map,vMapUv);')
        .replace('#include <specularmap_fragment>',`
          #include <specularmap_fragment>
          specularStrength*=gloss;
        `)
        .replace('#include <opaque_fragment>',`
          if(gloss>.02){
            vec3 eye=normalize(vViewPosition);
            vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
            vec3 world=cameraPosition-transpose(mat3(viewMatrix))*vViewPosition;
            vec3 sky=mix(vec3(.078,.075,.07),vec3(.62,.74,.81),smoothstep(-.09,.24,ray.y));
            vec3 light=landscapeLight(world,ray,1.55,sky);
            float edge=1.-clamp(dot(eye,normal),0.,1.);
            float fresnel=.096+.49*edge*edge*edge;
            outgoingLight=mix(outgoingLight,light,gloss*fresnel);
          }
          #include <opaque_fragment>
        `)
    }
  }}
}
