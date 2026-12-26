import {swing} from './taxi-door.js'
import * as T from 'three'
import {sheet,tex,label} from './geom.js'

// The roof light, its dark mounting gasket and both curved door graphics
// share a single small atlas. The car itself stays in the street fleet.
function taxiLivery(){
  const atlas=sheet(512,256,c=>{
    c.fillStyle='#ffffff';c.fillRect(0,0,512,256)
    c.fillStyle='#f9efb5';c.fillRect(0,0,512,118)
    label(c,'TAXI',256,58,108,'#12403d',290,900)
    for(const u of [19,398]){
      c.fillStyle='#006054'
      for(let j=0;j<4;j++)for(let k=0;k<2;k++)c.fillRect(u+24*j,23+24*(2*k+(j%2))*.75,24,18)
    }
    c.fillStyle='#00786e';c.fillRect(0,128,512,118)
    c.fillStyle='#ffd54f';c.fillRect(0,132,512,9)
    label(c,'滨河出租',132,190,55,'#fffdf3',198,800)
    label(c,'TAXI',390,189,57,'#fffdf3',158,900)
    c.fillStyle='#004d47';c.fillRect(0,231,512,12)
  })
  const xyz=[],uv=[],rgb=[],idx=[]
  function quad(points,tint,coords){
    const base=xyz.length/3,shade=new T.Color(tint)
    for(let i=0;i<4;i++){
      xyz.push(...points[i])
      uv.push(...(coords?.[i]??[.5,.516]))
      rgb.push(shade.r,shade.g,shade.b)
    }
    idx.push(base,base+1,base+2,base,base+2,base+3)
  }
  // The adhesive base sits astride the high point of the B17's curved roof.
  const layers=[[1.467,.415,.156],[1.508,.409,.151],[1.524,.398,.147],
    [1.713,.351,.084],[1.727,.332,.073]]
  function rim([y,w,z],d,e){return [w*d,y,.32+e*z]}
  for(let i=1;i<layers.length;i++){
    const a=layers[i-1],b=layers[i]
    for(const d of [-1,1]){
      quad([rim(a,-d,d),rim(a,d,d),rim(b,d,d),rim(b,-d,d)],
        [0,0x243038,0x008974,0xffffff,0xf3d580][i],
        i===3?[[0,.545],[1,.545],[1,1],[0,1]]:null)
      quad([rim(a,d,-d),rim(a,d,d),rim(b,d,d),rim(b,d,-d)],i<3?0x293839:0xf4cc59)
    }
  }
  quad([[-1,1],[1,1],[1,-1],[-1,-1]].map(([d,e])=>rim(layers.at(-1),d,e)),0xffe89e)

  // Fit the two door skins separately, leaving the B-pillar door shut clear.
  const slices=[[-.96,.864,.870,.855],[-.48,.862,.873,.862],[.119,.87,.882,.878],
    [.203,.875,.887,.885],[.5,.879,.889,.888],[.9,.879,.889,.889]]
  for(const d of [-1,1]){
    for(let j=1;j<slices.length;j++){
      if(j===3)continue
      for(let k=0;k<2;k++){
        const points=[],st=[]
        for(const [slice,row] of [[j-1,k],[j,k],[j,k+1],[j-1,k+1]]){
          const [z,...w]=slices[slice]
          points.push([d*w[row],.456+.134*row,z])
          const u=j<3?(z+.96)/1.079:1+(z-.203)/.697
          st.push([d>0?1-.5*u:.5*u,.052+row*.218])
        }
        quad(points,0xffffff,st)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  for(const [key,data,n] of [['position',xyz,3],['uv',uv,2],['color',rgb,3]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(data,n))
  geometry.setIndex(idx)
  const material=new T.MeshBasicMaterial({map:tex(atlas,false,4),vertexColors:true,side:T.DoubleSide})
  const o=new T.Mesh(geometry,material)
  o.name='滨河出租'
  const panel=[]
  for(let i=0;i<xyz.length;i+=3){
    if(xyz[i]>.8&&xyz[i+2]>.18)panel.push(i/3)
  }
  o.userData.swing=swing(geometry,panel)
  return o
}

export function taxiSign(scene){
  let livery
  function update(sim){
    const v=sim.traffic.find(c=>c.taxi)
    if(!v){if(livery)livery.visible=false;return}
    if(!livery){livery=taxiLivery();scene.add(livery)}
    const {x,y,z}=sim.origin
    livery.visible=true
    livery.userData.swing(v.rearDoor||0)
    livery.position.set(v.x+x,v.y+y,v.z+z)
    livery.rotation.set(v.gradeAngle,-v.yaw,v.bankAngle,'YXZ')
  }
  update.dispose=()=>{
    if(!livery)return
    livery.removeFromParent()
    livery.geometry.dispose()
    livery.material.map.dispose()
    livery.material.dispose()
    livery=null
  }
  return update
}
