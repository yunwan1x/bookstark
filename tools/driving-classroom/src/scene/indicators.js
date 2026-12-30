import * as T from 'three'

// Small cutouts in the instrument cluster above the centre display.
// Mount them on the dashboard, not on the steering wheel.
export function indicators(hero){
  const dial=new T.Group()
  dial.name='Indicators'
  dial.position.set(-.342,.936,-1.966);dial.rotation.x=-.197
  hero.add(dial)
  const shape=new T.Shape()
  shape.moveTo(-.008,-.0022)
  for(const [x,y] of [[.0007,-.0022],[.0007,-.0058],[.0088,0],[.0007,.0058],[.0007,.0022],[-.008,.0022]])shape.lineTo(x,y)
  shape.closePath()
  const geometry=new T.ShapeGeometry(shape)
  const material=new T.MeshStandardMaterial({color:0x105331,emissive:0x5dff91,emissiveIntensity:1,roughness:.43})
  material.name='TurnArrow'
  const arrows=[-1,1].map(sign=>{
    const arrow=new T.Mesh(geometry,material)
    arrow.name=sign<0?'LeftArrow':'RightArrow'
    arrow.position.set(sign*.0252,.041,.008)
    arrow.rotation.z=sign<0?Math.PI:0
    arrow.userData.noShadow=true
    dial.add(arrow)
    return arrow
  })
  return f=>{
    arrows[0].visible=f.flash===-1
    arrows[1].visible=f.flash===1
  }
}
