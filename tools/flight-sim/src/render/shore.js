import * as T from 'three'
import {randomSequence,boxes,mesh} from './primitives.js'

// Reuse the actual water crossing of each indexed triangle. Adjacent faces
// share an outward normal, so shallow water follows even narrow coves.
export function shoreline(scene,ground,sea,uniforms){
  const {index,attributes}=ground.geometry
  const pos=attributes.position.array,ids=index.array
  const crossings=new Map(),strips=[],rand=randomSequence(591)
  const wet=i=>pos[i*3+1]<sea
  const hit=(a,b)=>{
    const key=Math.min(a,b)*attributes.position.count+Math.max(a,b)
    let edge=crossings.get(key)
    if(!edge){
      const t=(sea-pos[a*3+1])/(pos[b*3+1]-pos[a*3+1])
      const x=pos[3*a]*(1-t)+pos[3*b]*t,z=pos[3*a+2]*(1-t)+pos[3*b+2]*t
      edge={x,z,nx:0,nz:0,id:crossings.size}
      crossings.set(key,edge)
    }
    return edge
  }
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i],b=ids[i+1],c=ids[i+2]
    if(wet(a)===wet(b)&&wet(a)===wet(c))continue
    const isolated=wet(a)===wet(b)?c:wet(a)===wet(c)?b:a
    const p=hit(isolated,isolated===a?b:a),q=hit(isolated,isolated===c?b:c)
    const vx=q.x-p.x,vz=q.z-p.z,len=Math.hypot(vx,vz)
    if(len<.01)continue
    const into=(pos[isolated*3]-p.x)*vz-(pos[isolated*3+2]-p.z)*vx
    const flip=((into>0)===wet(isolated)?1:-1)/len
    p.nx+=vz*flip;p.nz-=vx*flip;q.nx+=vz*flip;q.nz-=vx*flip
    strips.push(p.id*2,p.id*2+1,q.id*2,q.id*2,p.id*2+1,q.id*2+1)
  }
  const vertices=[],uv=[],rocks=[],scrub=[]
  for(const {x,z,nx,nz} of crossings.values()){
    const len=Math.max(.001,Math.hypot(nx,nz)),dx=nx/len,dz=nz/len
    const natural=x<7600&&(Math.abs(x)>1150||z< -6500)
    const width=natural?52+20*Math.sin(x*.0031+z*.0067):13
    vertices.push(x-dx*1.6,sea+.33,z-dz*1.6,x+dx*width,sea+.33,z+dz*width)
    uv.push(0,+natural,1,+natural)
    if(!natural||x< -5000||x>4900||z> -10200||z< -23500)continue
    if(rand()<.36){
      const scale=2+rand()*7
      for(let j=0;j<4;j++){
        const size=scale*(.4+rand()*.7),r=(rand()-.48)*scale*2
        rocks.push([x-dz*r+dx*size*.19,sea+.2,z+dx*r+dz*size*.19,size,size*.65,size*.82,
          [0x675e50,0x615d50,0x918572,0x6a6355][j],r])
      }
    }
    if(rand()<.52){
      const gap=rand()*19+10,px=x-dx*gap,pz=z-dz*gap
      for(let j=0;j<5;j++){
        const u=px+rand()*28-14,v=pz+rand()*28-14,h=ground.userData.landHeight(u,-v)
        if(h<sea+2.6||h>sea+26)continue
        const size=5+rand()*7
        scrub.push([u,h+.5,v,size,size*.94,size,[0x354c33,0x536340,0x394f30,0x506341,0x4e6433][j],j])
      }
    }
  }
  for(const list of [rocks,scrub])if(list.length)boxes(scene,new T.MeshLambertMaterial({flatShading:true}),list,new T.IcosahedronGeometry(.6,0))
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(strips)
  const surf=mesh(scene,geo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`varying vec2 strip;
      varying vec3 point;
      void main(){
        strip=uv;point=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 strip;
      varying vec3 point;
      uniform sampler2D waves;
      uniform float time,night,sunset,density;
      void main(){
        vec2 p=point.xz;
        float patchNoise=texture2D(waves,p*.000039).r;
        float wave=texture2D(waves,p*.00039+vec2(time*.0013,.0)).g;
        float grain=texture2D(waves,p*.0014).b;
        float d=strip.x;
        float breaker=1.-smoothstep(.034,.12,abs(d-.068*wave-.026*sin(time*.84+patchNoise*11.)));
        float wash=smoothstep(.37,.74,.49*patchNoise+.35*wave+.16*grain)*breaker;
        vec3 surf=mix(vec3(.043,.238,.211),vec3(.69,.85,.78),wash);
        float fade=distance(cameraPosition,point)*density;
        float alpha=(.25+.33*patchNoise+.36*wash)*(1.-smoothstep(.0,.67+wave*.33,d));
        gl_FragColor=vec4(surf*mix(1.,.67,sunset),alpha*exp(-fade*fade)*(1.-night)*(.28+.72*strip.y));
        #include <colorspace_fragment>
      }`
  }))
  surf.renderOrder=2
}
