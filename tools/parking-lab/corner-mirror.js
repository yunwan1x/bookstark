import * as T from 'three'

const V=T.Vector3
const aperture=.38, radius=1.18
const arc=Math.asin(aperture/radius), sag=radius*(1-Math.cos(arc))
const faces=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
const tops=[[0,-1,0],[0,-1,0],[0,0,1],[0,0,-1],[0,-1,0],[0,-1,0]]

// Aim at the outgoing alley from the incoming driver's eye by bisecting the
// two directions at the pole of the spherical cap.
export function makeCornerMirror(cm){
  const head=new T.Group()
  head.name='Corner mirror'
  const pole=new V(cm.x,2.18,cm.z)
  const eye=new V(cm.aimX,1.18,cm.aimZ)
  const exit=new V(cm.exitX,.96,cm.exitZ)
  const normal=eye.sub(pole).normalize().add(exit.sub(pole).normalize()).normalize()
  head.position.copy(pole).addScaledVector(normal,-sag-.034)
  head.lookAt(pole)

  const orange=new T.MeshStandardMaterial({color:0xe64820,roughness:.36,metalness:.06,side:T.DoubleSide})
  const rim=new T.Mesh(new T.CylinderGeometry(.41,.41,.11,48),orange)
  rim.rotation.x=Math.PI/2
  rim.position.z=-.025
  rim.castShadow=true
  const visor=new T.Mesh(new T.CylinderGeometry(.417,.417,.16,36,1,true,.58*Math.PI,.84*Math.PI),orange)
  visor.rotation.x=Math.PI/2
  visor.position.z=.045
  const seal=new T.Mesh(new T.TorusGeometry(aperture+.003,.008,8,64),
    new T.MeshStandardMaterial({color:0x282d31,roughness:.71}))
  seal.position.z=.034

  // World-space radiance at the mirror pole. Rays use the actual viewing
  // camera and each fragment's spherical normal. Nearby objects still have
  // the finite parallax error of a single capture point.
  const cube=new T.WebGLCubeRenderTarget(256,{generateMipmaps:false,minFilter:T.LinearFilter})
  const material=new T.ShaderMaterial({
    uniforms:{street:{value:cube.texture}},
    vertexShader:`
      varying vec3 worldPos,worldNormal;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        worldPos=p.xyz;
        worldNormal=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 worldPos,worldNormal;
      uniform samplerCube street;
      void main(){
        vec3 ray=reflect(normalize(worldPos-cameraPosition),normalize(worldNormal));
        vec3 colour=textureCube(street,ray).rgb;
        gl_FragColor=vec4(colour*vec3(.91,.94,.96)+vec3(.009,.012,.015),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  material.addEventListener('dispose',()=>cube.dispose())
  const glass=new T.Mesh(new T.SphereGeometry(radius,64,14,0,Math.PI*2,0,arc),material)
  glass.name='Corner glass'
  glass.rotation.x=Math.PI/2
  glass.position.z=.034+sag-radius
  head.add(rim,visor,seal,glass)

  // The street is fixed. Refresh only faces intersecting the previous or
  // current vehicle bounds, clearing its old image on cube-face crossings.
  const cameras=faces.map((dir,i)=>{
    const camera=new T.PerspectiveCamera(90,1,.05,120)
    camera.position.copy(pole)
    camera.up.fromArray(tops[i])
    camera.lookAt(new V(...dir).add(pole))
    camera.updateMatrixWorld()
    const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    return {camera,frustum:new T.Frustum().setFromProjectionMatrix(matrix)}
  })
  let last=null
  function captureCorner(paint,p,prop,target,player,car){
    const reset=!last||last.player!==player||last.prop!==prop
    if(!reset&&Math.hypot(p.x-last.x,p.z-last.z)<.12&&Math.abs(p.yaw-last.yaw)<.035)return
    const w=car.w/2+.14,l=car.l/2
    const body=new T.Box3(new V(-w,0,-l),new V(w,car.h,l))
    body.applyMatrix4(new T.Matrix4().makeRotationY(-p.yaw).setPosition(p.x,0,p.z))
    const shown=target.visible
    head.visible=target.visible=false
    try{
      cameras.forEach(({camera,frustum},i)=>{
        if(reset||frustum.intersectsBox(body)||frustum.intersectsBox(last.body))
          paint(camera,cube,true,false,false,false,i)
      })
      last={...p,prop,player,body}
    }finally{
      target.visible=shown
      head.visible=true
    }
  }
  const rimPoints=Array.from({length:48},(_,i)=>{
    const t=i*Math.PI/24
    return new V(aperture*Math.cos(t),aperture*Math.sin(t),.034).applyQuaternion(head.quaternion).add(head.position)
  })
  return {head,captureCorner,rimPoints}
}

// Separating axes for the projected glass rim and a button's DOM box.
// Test the unshifted buttons so the next draw cannot undo its own adjustment.
export function cornerDrop(rim,buttons){
  const bottom=Math.max(...rim.map(p=>p.y))
  const top=Math.min(...rim.map(p=>p.y))
  const left=Math.min(...rim.map(p=>p.x))
  const right=Math.max(...rim.map(p=>p.x))
  for(const b of buttons){
    if(b.left>=right||b.right<=left||b.top>=bottom||b.bottom<=top)continue
    const separate=rim.some((a,i)=>{
      const c=rim[(i+1)%rim.length],x=c.y-a.y,y=a.x-c.x
      const side=p=>(p.x-a.x)*x+(p.y-a.y)*y
      const d=side(rim[(i+rim.length/2)%rim.length])
      const near=side({x:d*x>0?b.right:b.left,y:d*y>0?b.bottom:b.top})
      return d*near<0
    })
    if(!separate)return Math.ceil(bottom-b.top)+6
  }
  return 0
}

export function cornerMenu(canvas){
  const nav=canvas.closest?.('#app')?.querySelector('header nav:last-child')
  if(!nav)return ()=>{}
  let offset=0
  return (glass,lens)=>{
    let drop=0
    if(glass){
      const area=canvas.getBoundingClientRect(),box=nav.getBoundingClientRect()
      const shift=box.top-nav.parentElement.getBoundingClientRect().top
      const buttons=[...nav.children].map(el=>{
        const b=el.getBoundingClientRect()
        return {left:b.left,right:b.right,top:b.top-shift,bottom:b.bottom-shift}
      })
      const rim=glass.map(point=>{
        const p=point.clone().project(lens)
        return {x:area.left+(p.x+1)*area.width/2,y:area.top+(1-p.y)*area.height/2,z:p.z}
      })
      if(rim.every(p=>p.z>=-1&&p.z<=1))drop=cornerDrop(rim,buttons)
    }
    if(drop===offset)return
    offset=drop
    if(drop)nav.style.setProperty('--cornerDrop',drop+'px')
    else nav.style.removeProperty('--cornerDrop')
  }
}
