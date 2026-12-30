import {BufferAttribute,BufferGeometry} from 'three'

// Centre-cluster drive annunciator. A flat stem and a continuous bowl
// distinguish the letter D from a speed readout with four square corners.
// Coordinates in mm. The front is 0.5 mm above the display surface.
let geometry
export function driveLetter(){
  if(geometry)return geometry
  const positions=[],indices=[]
  const pair=(x,y,u,v)=>positions.push(x*.001,y*.001,.0005,u*.001,v*.001,.0005)
  pair(-5.25,-7.4,-3.05,-5.48)
  for(let j=0;j<=18;j++){
    const a=Math.PI*(j/18-.5)
    pair(-.92+6.38*Math.cos(a),7.4*Math.sin(a),
      -.92+4.07*Math.cos(a),5.48*Math.sin(a))
  }
  pair(-5.25,7.4,-3.05,5.48)
  const end=positions.length/3
  for(let i=0;i<end;i+=2){
    const next=(i+2)%end
    indices.push(i,next,next+1,i,next+1,i+1)
  }
  geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(positions),3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
