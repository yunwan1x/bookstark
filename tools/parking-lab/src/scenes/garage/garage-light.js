import {garageHeadlampGLSL} from '../../vehicles/su7-headlamps.js'
import {garageBeamOcclusionGLSL} from './beam-occluders.js'
import * as T from 'three'

// Illumination follows the actual two-tube luminaires. Use a broad diffuse
// component on the soffits and tighter pools under the fixtures. The variation
// is smooth in world space, including where neighbouring surfaces meet.
const pools=`
uniform vec4 luminaireZ;
vec3 lampColour(vec3 p){
  vec4 dz=abs(p.z-luminaireZ);
  float d=min(min(dz.x,dz.y),min(dz.z,dz.w));
  float x=abs(mod(p.x+2.5,5.)-2.5);
  float phase=sin(.93*p.x+.18*p.z)+.63*sin(.53*p.z-p.x*.21);
  float nearLight=exp(-.29*x*x-.39*d*d);
  float pool=exp(-.104*x*x-.148*d*d);
  float energy=.32+.33*pool+.36*nearLight;
  energy*=.92+.118*phase;
  vec3 shade=mix(vec3(.83,.914,1.03),vec3(1.093,1.035,.974),pool);
  float temperature=.057*sin(p.x*.36+p.z*.29);
  return (shade+vec3(temperature,.007,-temperature))*energy;
}
`
const relief=`
varying vec3 buildingPoint;
varying vec3 buildingNormal;
uniform sampler2D plaster;
vec3 stock(vec2 uv,vec2 panel){
  vec2 q=abs(fract(uv*.5)*2.-1.);
  return textureGrad(plaster,panel*.5+.009+q*.482,dFdx(uv)*.482,dFdy(uv)*.482).rgb;
}
`
function finish(material,type,shared,beams){
  const previous=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  const receivesBeams=beams&&(type==='wall'||type==='column')
  material.customProgramCacheKey=()=>key+'-garage-'+type
  material.onBeforeCompile=(shader,renderer)=>{
    previous.call(material,shader,renderer)
    Object.assign(shader.uniforms,shared,receivesBeams?beams.uniforms:null)
    shader.vertexShader='varying vec3 buildingPoint;varying vec3 buildingNormal;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 point=vec4(transformed,1.);
        vec3 face=normal;
        #ifdef USE_INSTANCING
          point=instanceMatrix*point;
          face=mat3(instanceMatrix)*face;
        #endif
        buildingPoint=(modelMatrix*point).xyz;
        buildingNormal=normalize(mat3(modelMatrix)*face);
      `)
    shader.fragmentShader=(receivesBeams?garageBeamOcclusionGLSL+garageHeadlampGLSL:'')+pools+relief+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 p=buildingPoint,n=normalize(buildingNormal);
      vec2 metre=abs(n.y)>.55?p.xz:vec2(abs(n.x)>.55?p.z:p.x,p.y);
      vec3 illumination=lampColour(p);
      ${type==='pipe'||type==='metal'?`
        vec3 zinc=stock(metre*.75,vec2(1.,0.));
        vec3 red=stock(metre*vec2(.41,.86),vec2(0.,0.));
        float riser=smoothstep(.025,.13,diffuseColor.r-diffuseColor.g);
        vec3 tint=mix(mix(vec3(.54),zinc*1.67,.69),vec3(.40)+red.rrr*1.17,riser);
        float span=abs(n.z)>.6?p.x:p.z;
        float seam=(1.-smoothstep(.0005,.006+fwidth(span),abs(fract(span*.72)-.5)))*.29;
        outgoingLight*=tint*(.38+illumination*.67)*(1.-seam);
      `:`
        vec2 coords=metre/vec2(2.21,2.05);
        coords.x+=abs(n.x+n.y*.49)*.7;
        vec3 wash=stock(coords,vec2(0.,1.));
        float distress=clamp((dot(wash,vec3(.26,.64,.1))-.536)*1.34,-.63,.24);
        // The steel and glass are recessed behind the two world-space end planes.
        ${type==='wall'?'distress*=1.-smoothstep(23.,23.008,abs(p.x));':''}
        float l=dot(outgoingLight,vec3(.234,.666,.10));
        vec3 tint=vec3(1.,.984,.961);
        outgoingLight=mix(outgoingLight,vec3(l),.126)*(1.+distress)*tint;
        float dust=smoothstep(.0,.21,p.y);
        float dirt=.28+.72*smoothstep(0.,.085,p.y);
        float grazing=1.-abs(dot(n,normalize(cameraPosition-p)));
        ${type==='roof'||type==='beam'?`
          outgoingLight*=illumination*.82+vec3(.128);
        `:`
          float hx=abs(n.x),hz=abs(n.z);
          float away=abs(n.y)>.51?1.:(.68+.17*hz+.08*hx+.11*n.z);
          float top=1.-.46*smoothstep(2.92,3.64,p.y);
          float pool=mix(.72,1.16,smoothstep(.2,2.06,p.y));
          outgoingLight*=dirt*(.79+.21*dust)*away*top*pool*
            (illumination*1.04+vec3(.154,.162,.172));
          outgoingLight+=illumination*(grazing*grazing*.026+.005)*dust;
        `}
      `}
      ${receivesBeams?'outgoingLight+=outgoingLight*su7GarageLight(p,n)*2.2;':''}
      #include <opaque_fragment>
    `)
  }
}
function map(image){
  const tex=new T.Texture(image)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=12
  tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping
  tex.needsUpdate=true
  return tex
}

export function garageFinish(root,textures,lights,hdr,beams){
  const finished=new WeakSet()
  const plaster=map(textures.basement),resin=map(textures.resin)
  const shared={plaster:{value:plaster},luminaireZ:{value:new T.Vector4(...lights)}}
  const reflection=reflectedFloor(hdr)
  root.userData.dispose=()=>{
    plaster.dispose();resin.dispose();reflection.dispose();beams?.uniforms.su7Obstacles.value.dispose()
  }
  root.userData.reflection=reflection
  return {
    apply(material,type){
      // The two faces of a dividing wall share their paint. Inject the
      // shader only once, even when both faces are traversed separately.
      if(finished.has(material))return
      finish(material,type,shared,beams)
      finished.add(material)
    },
    deck:{...reflection.uniforms,resin:{value:resin},luminaireZ:shared.luminaireZ}
  }
}

// Project a second, low-resolution camera through the plane of the polished
// floor. Only the driving camera needs this pass. The cubemaps and small
// mirrors use the cheaper static approximation in garage.js.
export function reflectedFloor(hdr){
  const rt=new T.WebGLRenderTarget(448,256,{
    type:hdr?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const lens=new T.PerspectiveCamera()
  const axis=new T.Vector3(1,-1,1),up=new T.Vector3(),at=new T.Vector3()
  const uniforms={planarColour:{value:rt.texture},planarMatrix:{value:new T.Matrix4()},planar:{value:0}}
  return {uniforms,draw(renderer,scene,eye,hidden){
    uniforms.planar.value=0
    if(!eye.isPerspectiveCamera||eye.position.y>2.61||eye.position.y<.15)return
    const target=renderer.getRenderTarget(),face=renderer.getActiveCubeFace()
    const shown=hidden.map(obj=>obj.visible)
    try{
      for(const obj of hidden)obj.visible=false
      eye.updateMatrixWorld(true)
      lens.position.copy(eye.position).multiply(axis)
      up.set(0,1,0).applyQuaternion(eye.quaternion).multiply(axis)
      lens.up.copy(up)
      at.set(0,0,-1).applyQuaternion(eye.quaternion).multiply(axis).add(lens.position)
      lens.lookAt(at)
      lens.projectionMatrix.copy(eye.projectionMatrix)
      lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
      lens.updateMatrixWorld()
      uniforms.planarMatrix.value.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse)
      const aspect=lens.projectionMatrix.elements[5]/lens.projectionMatrix.elements[0]
      rt.setSize(Math.round(512*Math.min(1,aspect)),Math.round(512*Math.min(1,1/aspect)))
      renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,lens)
      uniforms.planar.value=1
    }finally{
      hidden.forEach((obj,i)=>obj.visible=shown[i])
      renderer.setRenderTarget(target,face)
    }
  },end(){uniforms.planar.value=0},dispose(){rt.dispose()}}
}

export const floorLighting=pools+`
uniform sampler2D resin,planarColour;
uniform mat4 planarMatrix;
uniform float planar;
float wear(vec2 point){
  vec3 a=texture2D(resin,point/5.45).rgb;
  vec3 b=texture2D(resin,.352*vec2(point.y-point.x*.21,-point.x-point.y*.21)).rgb;
  return clamp((a.g*.76+b.g*.24-.214)*3.34,-.47,.23);
}
vec3 floorLustre(vec3 point,float scuff,vec3 base,vec3 eye,float fresnel){
  vec4 clip=planarMatrix*vec4(point,1.);
  vec2 q=clip.xy/max(.002,clip.w)*.5+.5;
  vec2 edge=min(q,1.-q);
  float blend=smoothstep(.0,.04,min(edge.x,edge.y));
  float mip=clamp(2.25+5.*abs(scuff)+length(eye)*.032,2.25,4.5);
  q+=vec2(.0089,-.016)*scuff;
  vec3 light=textureLod(planarColour,q,mip).rgb;
  float f=clamp(.048+.41*pow(fresnel,3.),.035,.31);
  return mix(base,light,blend*f*clamp(.91+scuff*1.48,.37,1.2));
}
`

// Paint at the actual survey coordinates. Quad margins cover the footprint
// of a pixel viewed down the lane. Filtering the analytic edge separately
// from the resin avoids blurring a 9 cm marking into the floor mip chain.
export function floorPaint(layout,marking,deck,floor,beams){
  const positions=[],local=[],extent=[],index=[]
  function decal(x,z,yaw,w,l,arrow=0){
    const c=Math.cos(yaw),s=Math.sin(yaw),n=positions.length/3
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const a=u*(w/2+.064),b=v*(l/2+.064)
      local.push(a,b)
      extent.push(w/2,l/2,arrow)
      positions.push(x+c*a-s*b,-(z+s*a+c*b),.00024)
    }
    index.push(n,n+2,n+1,n,n+3,n+2)
  }
  const lane=layout.aisle
  const {left,right,center}=lane||{left:-3.4,right:3.4,center:0}
  for(const z of [left,right])decal(0,z,0,46,lane?.09:.08)
  for(const side of lane?[1]:[-1,1]){
    for(const x of lane?[-15,16]:[-16,-6,6,16])
      decal(x,lane?center:side*1.32,side*Math.PI/2,1.26,2.56,1)
  }
  for(const b of layout.bays){
    const {w,l,yaw}=marking(b)
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const stripe=(u,v,dx,dz)=>decal(b.x+c*u-s*v,b.z+s*u+c*v,yaw,dx,dz)
    stripe(0,l/2,w+.09,.09)
    for(const sign of [-1,1]){
      stripe(sign*w/2,0,.09,l)
      stripe(sign*(w/2-.1625),-l/2,.415,.09)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('offset',new T.Float32BufferAttribute(local,2))
  g.setAttribute('size',new T.Float32BufferAttribute(extent,3))
  g.setIndex(index)
  const m=new T.ShaderMaterial({
    uniforms:{...beams?.uniforms,resin:deck.resin,luminaireZ:deck.luminaireZ,ground:{value:floor.map}},
    depthWrite:false,transparent:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`attribute vec3 size;attribute vec2 offset;
    varying vec2 q,st;varying vec3 e;
    void main(){
      q=offset;e=size;
      st=vec2(position.x,-position.y);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:garageBeamOcclusionGLSL+garageHeadlampGLSL+pools+`
      uniform sampler2D resin,ground;
      varying vec2 q,st;varying vec3 e;
      void main(){
        float scuff=texture2D(resin,st/3.3).g;
        float cut=texture2D(resin,st.yx*2.17).g;
        vec2 d=abs(q)-e.xy;
        float distanceToEdge=max(d.x,d.y);
        if(e.z>.5){
          float v=q.y/1.28,u=abs(q.x)/1.28;
          float tip=max(u-.6*(v+1.),.335-.28125*u+v);
          float shaft=max(max(u-.16,-v-.4),v-1.);
          distanceToEdge=min(tip,shaft)*1.28;
        }
        float aa=clamp(.57*fwidth(distanceToEdge),.001,.075);
        float opacity=1.-smoothstep(-aa,aa,distanceToEdge+(.232-cut)*.019);
        float value=texture2D(ground,st/vec2(46.,-18.2)+.5).g;
        vec3 shade=lampColour(vec3(st.x,0.,st.y));
        float dry=clamp(.94+(cut-.21)*.95+(scuff-.21)*.94,.49,1.);
        vec3 white=vec3(.838,.865,.801)*(.25+.81*shade)*dry;
        white*=.41+.59*smoothstep(.037,.161,value);
        white+=white*su7GarageLight(vec3(st.x,.00024,st.y),vec3(0.,1.,0.));
        gl_FragColor=vec4(white,opacity*(.825+.15*dry));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(g,m)
  mesh.name='Bay paint'
  mesh.userData.sensorLabel='地面与车位线'
  mesh.raycast=()=>{}
  return mesh
}
