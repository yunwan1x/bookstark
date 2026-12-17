import * as T from 'three'
import {wheelMount} from '../../cockpit/dashboard.js'

// One extra, low-resolution depth pass for the parked DM-i. Reuse the
// cockpit meshes in car space, including the seats, trim and opaque pillars.
// Transparent areas in this pass see the background through the far window.
export function showroomGlass(car,cabin,finish,renderer) {
  const contents=new T.Scene()
  const hidden=new T.Color()
  const view=new T.WebGLRenderTarget(1,1)
  const size=new T.Vector2()
  finish.defines.CABIN_PASS=1
  finish.uniforms.passSize={value:size}
  finish.uniforms.passImage={value:view.texture}
  const surface=new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,
    vertexShader:`
      varying vec3 surface;
      void main(){
        vec3 n=normalize(mat3(modelMatrix)*normal);
        float left=abs(dot(n,normalize(vec3(-.75,.69,-.17))));
        float open=smoothstep(.86,1.27,position.y);
        float grazing=1.-abs(dot(n,normalize(cameraPosition-(modelMatrix*vec4(position,1.)).xyz)));
        surface=color*(.188+.507*left+.341*abs(n.y))*(.64+.36*open)
          +vec3(.074,.052,.042)*pow(max(0.,grazing),2.)*open;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 surface;
      void main(){gl_FragColor=vec4(surface+.005,1.);}`
  })
  const seat=cabin.getObjectByName('Passenger backrest')
  for(const source of [cabin.children[0],seat]){
    contents.add(new T.Mesh(source.geometry,surface))
  }
  const driver=new T.Mesh(seat.geometry,surface)
  driver.scale.x=-1
  contents.add(driver)
  const parts=[]
  function part(group,geometry,color,x,y,z){
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color}))
    mesh.position.set(x,y,z)
    group.add(mesh)
    parts.push(mesh)
    return mesh
  }
  const wheel=wheelMount(car)
  part(wheel,new T.TorusGeometry(.163,.019,8,68),0x97625d,0,0,0)
  part(wheel,new T.BoxGeometry(.31,.042,.061),0x592e32,0,0,-.03)
  part(wheel,new T.BoxGeometry(.15,.12,.072),0x5b3234,0,-.013,-.026)
  part(contents,new T.BoxGeometry(.276,.071,.026),0x12151a,0,car.h*.85,-car.l*.075).rotation.y=-.466
  part(contents,new T.BoxGeometry(.04,.086,.032),0x14151a,0,car.h*.85+.064,-car.l*.075-.012)
  part(contents,new T.BoxGeometry(.35,.196,.023),0x141618,0,.829,-.517).rotation.x=-.213
  contents.add(wheel)
  return {
    draw(camera,angle,w,h){
      const prev=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
      renderer.getClearColor(hidden)
      size.set(w,h)
      const scale=Math.min(1,1100/w,890/h)
      view.setSize(Math.ceil(w*scale),Math.ceil(h*scale))
      contents.rotation.y=angle
      renderer.setClearColor(0,0)
      renderer.setRenderTarget(view)
      try{renderer.clear();renderer.render(contents,camera)}
      finally{renderer.setRenderTarget(prev);renderer.setClearColor(hidden,alpha)}
    },
    dispose(){
      for(const m of parts){m.geometry.dispose();m.material.dispose()}
      surface.dispose()
      view.dispose()
    }
  }
}
