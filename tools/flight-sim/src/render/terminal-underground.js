import {BufferGeometry,Float32BufferAttribute,Color,MeshStandardMaterial,DoubleSide,CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace} from '../../../../static/vendor/three/0.185.1/three.module.min.js'

// One translucent paint pass leaves the floor aggregate and tyre shadows visible.
export function markings(root,rows,pitch,canvas=document.createElement('canvas')){
  canvas.width=2048
  canvas.height=1024
  const g=canvas.getContext('2d')
  g.scale(2048/108,1024/52)
  g.translate(54,52)
  g.textAlign='center'
  g.font='bold 46px sans-serif'
  for(const s of [-1,1]){
    g.fillStyle=s>0?'#10656366':'#11508066'
    g.fillRect(s*3.27,-51.5,s*1.61,51)
    for(const d of [11,28.9,40]){
      g.fillStyle='#242c394c'
      g.fillRect(s*4.9,-d-2.33,s*48.79,4.66)
      for(const a of [-1,1]){
        g.fillStyle='#171b201a'
        g.fillRect(s*4.9,-d+.79*a,s*48.79,.24)
      }
    }
    rows.forEach((d,i)=>{
      const side=i%2?1:-1
      for(let j=0;j<16;j++){
        g.save()
        g.translate(s*(6.3+j*pitch),-d)
        if(side<0)g.rotate(Math.PI)
        g.fillStyle=s>0?'#184d4d76':'#173a5e76'
        g.fillRect(-1.37,-2.52,2.74,5.12)
        g.fillStyle='#11181e1e'
        for(const a of [-1,1])g.fillRect(a*.74-.09,-1.62,.18,4.09)
        g.fillStyle='#fff8dc'
        g.scale(.01,.01)
        g.fillText((s>0?'B':'A')+(1+j+16*i),0,246)
        g.restore()
      }
    })
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=8
  const mesh=new Mesh(new PlaneGeometry(108,52),new MeshBasicMaterial({
    map,transparent:true,depthWrite:false
  }))
  mesh.rotation.x=-Math.PI/2
  mesh.position.set(0,.004,-26)
  mesh.name='B1 bay paint'
  root.add(mesh)
}

// Shallow bow across the cab and a slight rearward rake at the top.
// Colour the glass at its fritted edges and along the reflected roof line.
export function cabGlass(root,nose,end,d){
  const geo=new BufferGeometry(),xyz=[],rgb=[],indices=[]
  const lines=[[1.41,0x0d151b],[1.46,0x14232c],[1.54,0x263b43],[2.14,0x2d4551],
    [2.29,0x4c6572],[2.318,0x657b86],[2.34,0x465966],[2.484,0x182832],[2.51,0x101820]]
  for(const [j,[y,tint]] of lines.entries()){
    for(let i=0;i<=24;i++){
      const v=(i-12)/12,n=xyz.length/3
      xyz.push(nose+end*(.362-.09*v*v-.091*(y-1.41)),y,-d+v*(1.215-.047*(y-1.41)))
      const c=new Color(tint).multiplyScalar(i===0||i===24?.26:1-.33*v*v)
      rgb.push(c.r,c.g,c.b)
      if(j&&i)indices.push(n-26,n-25,n,n-26,n,n-1)
    }
  }
  geo.setIndex(indices)
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  const glass=new Mesh(geo,new MeshStandardMaterial({
    vertexColors:true,side:DoubleSide,metalness:.28,roughness:.143,envMapIntensity:1.36
  }))
  glass.name='Express cab windscreen'
  root.add(glass)
}
