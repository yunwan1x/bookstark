import * as T from 'three'

// The direct view, diffuse footprint and wet streak share the same
// asymmetric beam. Shield the runway side and the upper hemisphere
// (FAA AC 150/5360-13A §7.5.2). Spread and exposure are visual estimates.
export const floodOptics=`
  float apronBeam(vec3 aim,vec3 ray){
    float shield=smoothstep(.0,.26,sign(aim.x)*ray.x)*smoothstep(.015,.18,-ray.y);
    float c=max(0.,dot(aim,ray));
    float c2=c*c;
    return shield*c2*(.34+.66*c2*c2);
  }
  float apronTransmission(float distanceToEye,float density){
    float path=distanceToEye*density;
    return exp(-.38*path*path);
  }`

// The existing sloped housing rises .77 m while advancing .36 m and
// is .76 m thick. Put the luminous panel just outside its front face.
const tilt=Math.atan2(.36,.77)
const dx=Math.cos(tilt),dy=-Math.sin(tilt)
export function floodBar(parts,lenses,x,h,z,side){
  const {solids,beams,bulbs,lights,dusk}=parts
  for(const sign of [-1,1]){
    beams.push([[x,h-3,z],[x,h-.23,z+sign*2.73],.15,0x555f64])
    for(let j=0;j<2;j++){
      const sz=z+sign*(.83+1.86*j)
      solids.push([x,h+.3,sz,.57,1.03,1.38,0x343c40])
      const px=x+side*.35
      beams.push([[px+side*.21,h+.8,sz],[px-side*.15,h+.03,sz],.76,dusk?0xdedcd4:0x777d7b])
      if(!dusk)continue
      const cx=x+side*(.38+.398*dx),cy=h+.415+.398*dy
      const tint=j?0xffe4b9:0xf2f6ff
      const index=lights.length
      lights.push([cx,cy,sz,.032,.67,.733,tint])
      const origin=new T.Vector3(cx+side*.019*dx,cy+.019*dy,sz)
      // Split short and long throws across the original pools, with the
      // two heads at each end covering opposite halves of the apron bay.
      const target=new T.Vector3(x+side*(j?15:26),0,z+sign*(j?12:23))
      const aim=target.clone().sub(origin).normalize()
      const power=1.25
      lenses.push({index,side,origin,target,aim,tint,power})
      bulbs.push([origin.x,origin.y,-origin.z,tint,power,aim])
    }
  }
}

// Keep the solid lens present at all angles. As its .7 m face becomes
// subpixel let the analytic flare carry the signal instead of aliasing a
// pure white box. Other instances in the terminal light batch keep their tint.
function shadeLenses(shader){
  shader.vertexShader=floodOptics+'\nattribute vec3 apronAxis;\n'+
    shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        if(apronAxis.y<-.01){
          vec3 eye=-(modelViewMatrix*instanceMatrix[3]).xyz;
          float distanceToLens=max(.01,length(eye));
          vec3 ray=(eye*mat3(modelViewMatrix))/distanceToLens;
          float size=projectionMatrix[1][1]*252./distanceToLens;
          float coverage=smoothstep(.46,1.67,size);
          vColor.rgb*=.028+.972*sqrt(apronBeam(apronAxis,ray))*coverage;
        }
      #endif`)
}

// One batch in place of the radial glow decals. Limit every beam to the
// concrete slab. The light-to-pavement leg also passes through the haze.
export function floodWash(root,faces,lenses,length){
  if(!lenses.length)return
  const positions=[],sources=[],aims=[],colors=[],uv=[],indices=[]
  const axes=new Float32Array(faces.count*3)
  const m=new T.Matrix4(),p=new T.Vector3(),size=new T.Vector3()
  for(const {index,side,origin,target,aim,tint,power} of lenses){
    aim.toArray(axes,index*3)
    faces.getMatrixAt(index,m)
    p.setFromMatrixPosition(m)
    size.setFromMatrixScale(m)
    faces.setMatrixAt(index,m.makeRotationZ(-side*tilt).scale(size).setPosition(p))
    const base=positions.length/3
    const colour=new T.Color(tint).multiplyScalar(power)
    const reach=Math.abs(target.x-origin.x)
    for(const [u,v] of [[0,-1],[1,-1],[1,1],[0,1]]){
      const x=origin.x+side*u*(2*reach+20)
      const z=T.MathUtils.clamp(target.z+v*(23+reach),58.5-length,-58.5)
      positions.push(x,.011,z)
      sources.push(origin.x,origin.y,origin.z)
      aims.push(aim.x,aim.y,aim.z)
      colors.push(colour.r,colour.g,colour.b)
      uv.push(u*2-1,v)
    }
    indices.push(base,base+1,base+2,base,base+2,base+3)
  }
  faces.geometry.setAttribute('apronAxis',new T.InstancedBufferAttribute(axes,3))
  faces.material.onBeforeCompile=shadeLenses
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('origin',new T.Float32BufferAttribute(sources,3))
  g.setAttribute('aim',new T.Float32BufferAttribute(aims,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  const mat=new T.ShaderMaterial({
    vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-8,
    blending:T.AdditiveBlending,fog:true,uniforms:T.UniformsUtils.clone(T.UniformsLib.fog),
    vertexShader:`${floodOptics}
      attribute vec3 origin,aim;
      uniform float fogDensity;
      varying vec3 incident,axis,tint;
      varying vec2 bounds;
      void main(){
        incident=position-origin;
        axis=aim;
        bounds=uv;
        vec4 v=modelViewMatrix*vec4(position,1.);
        tint=color*apronTransmission(length(v.xyz)+length(incident),fogDensity)
          *(26.*26.)/(origin.y*origin.y);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`${floodOptics}
      varying vec3 incident,axis,tint;
      varying vec2 bounds;
      void main(){
        vec3 ray=normalize(incident);
        float rim=1.-smoothstep(.52,1.,dot(bounds,bounds));
        // Inverse-square loss relative to the nominal 26 m installation
        // times the incidence cosine on the horizontal receiving surface.
        float energy=apronBeam(axis,ray)*(-ray.y*ray.y*ray.y)*rim;
        gl_FragColor=vec4(tint,.225*energy);
      }`
  })
  const wash=new T.Mesh(g,mat)
  wash.name='Apron floodlight footprints'
  root.add(wash)
}
