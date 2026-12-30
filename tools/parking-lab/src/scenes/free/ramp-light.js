import {rampLintel,rampCeiling} from './valley.js'

// Local positions of the paired tube housings, shared with rampEquipment.
export const rampLamps={
  stations:[4,10,16,22,28,34,40],lanes:[-1.7,1.7],
  lip:3.252,drop:.027,halfLength:.872
}

// Unfold the two symmetric lanes and the inside faces of the retaining
// walls. One axis runs uphill. The other is either lateral distance from
// the centreline or absolute wall height, both sampled every 25 cm. The
// much softer indirect lighting fits into five extra rows at the bottom.
// The driveway is straight along +X. Its height and grade vary throughout.
export function rampLightMap(road){
  const {stations,lanes,lip,drop,halfLength}=rampLamps
  const origin=road.pose(0),edge=road.width/2
  const scale=4,end=stations.at(-1)+8,wallRow=Math.ceil(edge*scale)+2
  const width=end*scale+1,rows=wallRow+Math.ceil((road.pose(end).y+lip-origin.y)*scale)+2
  const roofRow=rows+1
  const height=roofRow+Math.ceil(edge)+1,grid=new Uint8Array(width*height)
  const ceilingY=road.pose(rampLintel.s).y+rampCeiling
  const lights=stations.map(s=>({s,y:road.pose(s).y+lip-drop}))
  const taps=lanes.flatMap(z=>[z-2*halfLength/3,z,z+2*halfLength/3])
  for(let i=0;i<width;i++){
    const s=i/scale,p=road.pose(s)
    const up=Math.cos(p.gradeAngle),along=-Math.sin(p.gradeAngle)
    for(let j=0;j<rows;j++){
      const wall=j>=wallRow
      const z=wall?edge:j/scale,y=wall?origin.y+(j-wallRow)/scale:p.y
      let lux=0
      for(const light of lights){
        const dx=light.s-s,dy=light.y-y
        if(dy<=0||Math.abs(dx)>14)continue
        // Three equal lengths approximate a diffuse tube. Include the
        // emitter and receiver cosines as well as inverse square falloff.
        const floor=dy*up+dx*along
        for(const tap of taps){
          const dz=z-tap,d2=dx*dx+dy*dy+dz*dz
          lux+=dy*Math.max(0,wall?dz:floor)/(d2*d2)
        }
      }
      // Relative output, not a measured lux rating. Taper the last
      // light's weak spill onto the open portion of the drive.
      const light=2.17*lux*Math.min(1,(end-s)/3)
      grid[j*width+i]=Math.round(255*Math.min(1,light))
    }
  }
  // The diffusers face down. Integrate one diffuse bounce from strips of
  // road and wall onto the underside of the canopy at one-metre spacing.
  // The factors .15 and .36 approximate asphalt and concrete reflectance.
  // Use a finite patch area near the corner where a wall meets the roof.
  const sections=Array.from({length:rampLintel.s},(_,d)=>road.pose(d+.5))
  for(let s=0;s<=rampLintel.s;s++){
    const p=road.pose(s),slope=Math.tan(p.gradeAngle)
    for(let j=0;j<=Math.ceil(edge);j++){
      const z=Math.min(j,edge-.2)
      let bounce=0
      for(let k=Math.max(0,s-8);k<Math.min(sections.length,s+8);k++){
        const q=sections[k],dx=q.x-p.x,dh=p.y+rampCeiling-q.y
        const i=(k+.5)*scale,grade=Math.tan(q.gradeAngle)
        for(const side of [-1,1])for(let n=0;n<4;n++){
          const lateral=(n+.5)*edge/4,height=(n+.5)*rampCeiling/4
          const floor=grid[Math.round(lateral*scale)*width+i]
          const wall=grid[(wallRow+Math.round((q.y+height-origin.y)*scale))*width+i]
          // Dot the displacement into the emitting and receiving normals.
          // A strip's sloping area cancels its normal's scale factor.
          const floorD=dx*dx+(side*lateral-z)**2+dh*dh
          const wallD=dx*dx+(edge-side*z)**2+(dh-height)**2
          bounce+=.15*floor*edge/4*(dh+slope*dx)*(dh+grade*dx)/(floorD*floorD)
          bounce+=.36*wall*rampCeiling/4*Math.max(0,dh-height+slope*dx)*(edge-side*z)/(wallD*(wallD+.25))
        }
      }
      grid[(roofRow+j)*width+s]=Math.min(255,Math.round(bounce*Math.cos(p.gradeAngle)/Math.PI))
    }
  }
  return {
    // The RGB lamp field follows the car. This small light map occupies
    // its otherwise unused alpha channel at a fixed texture address.
    write(pixels,size){
      for(let j=0;j<height;j++)for(let i=0;i<width;i++)
        pixels[4*(j*size+i)+3]=grid[j*width+i]
    },
    shader(id,size){
      const f=n=>n.toFixed(4)
      const wall=id==='pave'||id==='finish'
      // Only the covered part contains fittings above the lanes. Let
      // the lintel use the last column through to its outer edge. Exclude
      // the planted podium above the highest point of the sloping roof.
      const cover=f(rampLintel.s+rampLintel.depth/2)
      const bounds=wall?`&&streetPoint.y<=${f(ceilingY+.001)}&&(side>3.3||uphill<=${cover})`:''
      const limit=f(id==='pave'?edge-.01:3.3)
      const uv=wall?`
            uphill<=${cover}&&side<${limit}
              ?vec2(min(uphill,${f(rampLintel.s)}),${f(roofRow)}+side)
              :vec2(uphill*${f(scale)},${f(wallRow)}+(streetPoint.y-(${f(origin.y)}))*${f(scale)})`
        :`vec2(uphill,side)*${f(scale)}`
      return `
        float uphill=streetPoint.x-${f(origin.x)};
        float side=abs(streetPoint.z-${f(origin.z)});
        if(uphill>=0.&&uphill<${f(end)}&&side<=${f(edge+.01)}${bounds}){
          vec2 strip=${uv};
          float energy=texture2D(streetField,(strip+.5)/${f(size)}).a;
          // Remove the outdoor night tint from this local contribution
          // only. Preserve the pigment, wear and projected headlamps.
          vec3 albedo=diffuseColor.rgb/max(diffuse,vec3(.1));
          outgoingLight+=albedo*energy*streetGain*vec3(.112,.111,.105);
        }
      `
    }
  }
}
