import * as T from 'three'
import {mesh,group} from './primitives.js'
import {patch,weld} from './airframe-geometry.js'
import {base,location,mat} from './deck-parts.js'
import {sideLight as pane} from './deck-framing.js'

// Surfaces outside the original two station plates. The eye point is
// unchanged. Project each vertex at its own depth so the panels wrap
// toward the seats and retain parallax with simulated head motion.
// These are visual fits to the cockpit, not manufacturer dimensions.
function skin(parent,material,n,m,section){
  const geo=patch(n,m,(u,v,i,j)=>{
    const [x,y,z,s=x/270,t=-y/270]=section(u,v,i,j)
    return [...location(x,y,z),s,t]
  })
  return mesh(parent,geo,material)
}

// A rounded stamped face with a shallow rolled lip. Sides follow the
// underlying shell instead of floating tangent to the curved ceiling.
function plate(root,material,depth,x,y,w,h,rise,radius,segments=4){
  const layers=[[0,0],[.24,.64],[.57,.91],[1,1]]
  const inset=Math.min(6,w*.11,h*.11,radius*.64)
  const p=patch(segments*4,layers.length,(u,v,i,j)=>{
    const side=Math.floor(i/segments)%4,angle=i/(segments*2)*Math.PI
    const [edge,k]=layers[j]||[1,1]
    const r=radius-edge*inset
    const px=x+(side===0||side===3?1:-1)*(w/2-radius)+r*Math.cos(angle)
    const py=y+(side<2?-1:1)*(h/2-radius)-r*Math.sin(angle)
    const X=j===layers.length?x:px,Y=j===layers.length?y:py
    return [...location(X,Y,depth(X,Y)+rise*k),X/210,-Y/210]
  })
  mesh(root,p,material)
}

// Profile through the arch above the main overhead panel. A split cable
// raceway sits between two softer liner panels and return-air grilles.
function ceiling(root,p){
  const cap=group(root)
  cap.name='Overhead crown liner'
  const arch=(x,y)=>{
    const length=Math.max(0,-552-y)
    return -65+length*1050/(1450+length)+52*((x-836)/836)**2
  }
  // Carry one unbroken strip over the pilot pair's centreline. At
  // extreme portrait pitches a view ray can run exactly along a shared
  // edge when two symmetrical triangles end at x=836.
  skin(cap,p.liner,33,34,(u,v)=>{
    const x=-110+1892*u,y=-518-2230*v
    return [x,y,arch(x,y)]
  })
  const band=(material,x,width,y0,y1,h,slope=0)=>skin(cap,material,2,24,(u,v)=>{
    const xx=x+width*(u-.5)+slope*v,yy=y0+(y1-y0)*v
    return [xx,yy,arch(xx,yy)+h+1.8*Math.sin(u*Math.PI)]
  })
  for(const side of [-1,1]){
    const x=836+side*425
    band(p.seal,x,27,-614,-2670,5,102*side)
    band(p.rail,x,17,-614,-2670,11,102*side)
    band(p.trim,x+side*18,7,-614,-2670,4,102*side)
    band(p.seal,836+side*732,6,-664,-2490,5,142*side)
    // The slots sit in a darker recessed throat. Each blade has a
    // separate leading edge so it responds to the dome and ambient wash.
    const cx=836+side*589
    plate(cap,p.trim,arch,cx,-903,207,299,16,31)
    plate(cap,p.seal,(x,y)=>arch(x,y)+17,cx,-903,177,269,4,23)
    for(let k=-8;k<=8;k++)skin(cap,p.rail,2,2,(u,v)=>{
      const x=cx+(u-.5)*146,y=-900+14*k-8*v
      return [x,y,arch(x,y)+24+v*4]
    })
    for(const dx of [-1,1])for(const dy of [-1,1])
      plate(cap,p.metal,(x,y)=>arch(x,y)+19,cx+dx*91,-903+dy*129,9,9,3,4,2)
    // Quarter-round rolls around the centre service panel.
    band(p.trim,836+side*266,11,-671,-1336,5,side*12)
    band(p.metal,836+side*270,3,-671,-1336,7,side*12)
  }
  for(const y of [-1162,-1847])for(const [thick,offset,m] of [[12,0,p.seal],[5,-5,p.trim]])
    skin(cap,m,36,1,(u,v)=>{
      const x=-32+1736*u,t=y+offset-v*thick+.000083*(x-836)**2
      return [x,t,arch(x,t)+4]
    })
  // A removable cover, with countersunk retainers and two raised strips.
  const front=(x,y)=>arch(x,y)+12
  plate(cap,p.seal,front,836,-953,421,277,5,21)
  plate(cap,p.liner,(x,y)=>front(x,y)+7,836,-953,412,268,9,17)
  for(const sign of [-1,1]){
    band(p.trim,836+sign*143,12,-854,-1051,33,0)
    for(const dx of [-181,181])plate(cap,p.metal,(x,y)=>front(x,y)+17,836+dx,-953+sign*111,11,11,3,5,2)
  }
  return weld(cap)
}

function footDeck(root,p){
  const floor=group(root)
  floor.name='Crew footwells and seat tracks'
  const tread=(x,y)=>{
    const d=Math.max(0,y-897)
    return -34+844*d/(1420+d)
  }
  const carpet=skin(floor,p.mat,64,32,(u,v)=>{
    const x=-84+1840*u,y=2330-1407*v
    return [x,y,tread(x,y)]
  })
  // Static contact belongs to the floor itself. Darken the actual
  // vertices under the carriage, the edge of the pedestal and the seat
  // rails. The global and local lights still control the reflected flux.
  const vertices=carpet.geometry.attributes.position
  const contact=new Uint8Array(vertices.count*3)
  for(let i=0;i<vertices.count;i++){
    const k=1-vertices.getZ(i)/base
    const x=Math.abs(vertices.getX(i)/k),y=470.5-vertices.getY(i)/k
    const centre=416+.28*(y-947)
    const rail=Math.abs(Math.abs(x-centre)-101)
    const a=.52*Math.exp(-Math.max(0,rail-20)/21)*T.MathUtils.smoothstep(1700-y,0,430)
    const b=.78*Math.exp(-Math.max(0,Math.abs(x-571)-247,1199-y,y-1773)/43)
    const c=.76*Math.exp(-Math.max(0,x-236+.18*(y-1064),y-1422)/37)
    const d=.51*Math.exp(-Math.max(0,y-967)/51)
    contact.fill(Math.round(255*(1-a)*(1-b)*(1-c)*(1-d)),3*i,3*i+3)
  }
  carpet.geometry.setAttribute('color',new T.BufferAttribute(contact,3,true))
  p.mat.vertexColors=true
  for(const side of [-1,1]){
    const centre=y=>836+side*(416+.28*(y-947))
    // Seat rails splay outwards behind the pedals. Keep the fluted steel
    // edges, recessed track and the darker wear strips at distinct depths.
    for(const offset of [-101,101]){
      for(const [dx,width,rise,material] of [[0,48,4,p.seal],[0,32,7,p.rail],[0,17,10,p.seal],
        [-13,5,14,p.metal],[13,5,14,p.metal]]){
        skin(floor,material,2,14,(u,v)=>{
          const y=1772-804*v,x=centre(y)+offset+dx+width*(u-.5)
          return [x,y,tread(x,y)+rise+Math.sin(Math.PI*u)*2]
        })
      }
      for(let n=0;n<13;n++){
        const y=980+n*21
        plate(floor,p.metal,(x,y)=>tread(x,y)+11,centre(y)+offset,y,13,8,2,3,2)
      }
    }
    // Two contoured cushions with a recessed centre, raised edge rolls,
    // piped seams and a dark shell. Only the leading edge is visible in
    // the usual portrait crop. Wider and closer views cull the entire group.
    const centreX=836+side*571
    const seat=(x,y)=>tread(x,y)+107+31*Math.cos((y-1440)*.005)
    plate(floor,p.seal,(x,y)=>seat(x,y)-45,centreX,1491,513,570,29,103)
    const crown=(u,v)=>{
      const a=Math.abs(u-.5)*2
      const x=centreX+(u-.5)*(470-45*v*v),y=1780-535*v+54*a**6*v
      const z=seat(x,y)+22*Math.sin(Math.PI*v)+34*a**3-18*Math.exp(-(((a-.73)*20)**2))
      return [x,y,z]
    }
    skin(floor,p.cushion,36,12,crown)
    for(const s of [-1,1]){
      skin(floor,p.trim,2,12,(u,v)=>{
        const [x,y,z]=crown(.5+s*.365+(u-.5)*.014,v)
        return [x,y,z+9]
      })
      skin(floor,p.rail,2,12,(u,v)=>{
        const [x,y,z]=crown(.5+s*.492+(u-.5)*.009,v)
        return [x,y,z+5]
      })
    }
    // Short contact lip across the transition to the pedal mat.
    const x=centre(946)
    plate(floor,p.seal,(x,y)=>tread(x,y)+8,x,961,260,28,4,8)
    plate(floor,p.rail,(x,y)=>tread(x,y)+13,x,958,227,9,3,4)
  }
  // Pedestal plinth and removable centre footplate behind the existing
  // vents. Keep them below the actual radio stack and clear of the pedals.
  const leg=(x,y)=>tread(x,y)+78
  for(const [w,top,end,rise,m] of [[535,995,1422,0,p.seal],[511,1001,1394,12,p.side],
    [459,1044,1352,20,p.trim],[445,1049,1346,28,p.side]]){
    skin(floor,m,14,9,(u,v)=>{
      const x=836+w*(u-.5)*(.68+.32*v),y=end+(top-end)*v
      return [x,y,leg(x,y)+rise+7*Math.sin(Math.PI*u)]
    })
  }
  for(const s of [-1,1])for(const y of [1080,1311]){
    const x=836+s*(y===1080?193:137)
    plate(floor,p.metal,(x,y)=>leg(x,y)+36,x,y,11,11,3,5,2)
  }
  return weld(floor)
}

// The edge of the station shares the diffuse light measured at the fixed
// lining. Keep live specular response, finish maps and individual lamps.
// Only make up the indirect component missed by the small environment map.
function returnLight(shell,materials){
  const wash={value:shell.color}
  for(const surface of materials){
    surface.onBeforeCompile=shader=>{
      shader.uniforms.liningLight=wash
      shader.fragmentShader='uniform vec3 liningLight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 floorLight=liningLight*diffuseColor.rgb*(.48+.28*max(0.,normal.z));
        outgoingLight+=max(vec3(0.),floorLight-reflectedLight.indirectDiffuse)*(1.-metalnessFactor);
        #include <opaque_fragment>`)
    }
  }
}

// Beyond 16:9, preserve the horizon and lower display row by opening the
// horizontal field through the adjacent side lights. The weather layer
// behind each opening uses the same film and climate as the front panes.
function sides(root,p,wide,shell){
  const walls=group(root)
  walls.name='Outboard window reveals'
  for(const s of [-1,1]){
    const lateral=d=>836+s*(836+d)
    const fromU=(u,lo,hi)=>lo+(hi-lo)*(s>0?u:1-u)
    const post=s<0?pane.leftPost:pane.rightPost,slope=s<0?pane.leftSlope:pane.rightSlope
    const rail=wide?pane.wideHead:s<0?pane.head:pane.rightHead
    const head=d=>wide?Math.max(rail+d*pane.headSlope,post-d*slope):
      Math.min(pane.head,rail+Math.max(0,d)*pane.cornerSlope)+d*pane.headSlope
    const sill=wide?(s<0?pane.wideLeft:pane.wideRight):s<0?pane.left:pane.right
    const foot=d=>sill+d*(wide&&d<0?(s<0?13/54:19/75):pane.sillSlope)
    // Follow the depth of the existing coaming at the joint, then sweep
    // the side console toward the eye. Keep the sill and post gaskets on
    // one surface, even where the two triangular apertures turn aft.
    const depth=(x,y)=>13+.3*(Math.abs(x-836)-836)+.44*Math.max(0,235-Math.max(0,y))+
      (wide?.55:.16)*Math.max(0,Math.min(970,y)-585)
    const corner=wide?(post-rail)/(pane.headSlope+slope):s>0?(pane.head-rail)/pane.cornerSlope:133
    const cuts=[-12,0,24,50,corner,172,243,328,473,580,619,686,797,963,1190]
    const strip=(surface,y0,y1,level)=>skin(walls,surface,cuts.length-1,5,(u,v,i)=>{
      const d=cuts[s>0?i:cuts.length-1-i],x=lateral(d),y=y0(d)*(1-v)+y1(d)*v
      return [x,y,depth(x,y)+level-23*(1-T.MathUtils.smoothstep(d,-8,54))]
    })
    // End each mesh at a change of slope. Otherwise a single long
    // triangle can cut through the window seals or the armrest return.
    const sections=(m,rows)=>skin(walls,m,cuts.length-1,rows.length-1,(u,v,i,j)=>{
      const d=cuts[s>0?i:cuts.length-1-i],x=lateral(d),y=rows[j](d)
      return [x,y,depth(x,y)-22*(1-T.MathUtils.smoothstep(d,0,45))]
    })
    sections(p.liner,[head,d=>Math.min(head(d)-10,235),()=>0,()=>-2740])
    sections(p.wall,[()=>2320,()=>970,()=>835,()=>710,d=>Math.max(foot(d)+10,585),foot])
    for(const [line,m,a,b,z] of [[head,p.seal,9,-9,23],[head,p.rail,-5,-15,24],
      [foot,p.seal,11,-7,22],[foot,p.rail,17,6,24],[foot,p.trim,39,17,16],
      [foot,p.seal,54,42,19],[foot,p.metal,58,54,24],[foot,p.seal,116,110,6]])
      strip(m,d=>line(d)+a,d=>line(d)+b,z)
    for(const [from,to,rise,m] of [[623,1190,4,p.liner],[pane.to,639,8,p.seal],[616,626,18,p.rail]]){
      skin(walls,m,3,5,(u,v)=>{
        const d=fromU(u,from,to),x=lateral(d),y=foot(d)+7+(head(d)-foot(d)-14)*v
        return [x,y,depth(x,y)+rise+4*Math.sin(Math.PI*u)]
      })
    }
    // The plate terminates across curved upholstery and cast trim. Turn
    // those surfaces outboard using the corresponding shell UVs. Share
    // its shade, grain, model tint and incident daylight at the joint.
    const turn=(distance,band)=>skin(walls,shell,16,12,(u,v)=>{
      const d=fromU(u,-14,distance(v)),x=lateral(d)
      const [y,source,h,rise]=band(d,v)
      return [x,y,depth(x,y)+rise,lateral(d<0?d:-source)/1672,1-(d<0?y:h)/941]
    })
    const rivet=(d,y,z)=>{
      const x=lateral(d)
      plate(walls,p.seal,(x,y)=>depth(x,y)+z,x,y,12,12,2,6,3)
      plate(walls,p.metal,(x,y)=>depth(x,y)+z+3,x,y,7,7,2,3.5,3)
    }
    // A rolled casting captures the edge of the console. Follow the
    // return in depth so the bright lip doesn't float over the corner.
    const rim=(end,top,length)=>{
      for(const [a,b,h,m] of [[-8,16,33,p.seal],[-4,14,37,p.rail],[-2,9,40,p.wall],[6,9,43,p.metal]]){
        skin(walls,m,3,14,(u,v)=>{
          const d=end(v)+fromU(u,a,b),x=lateral(d),y=foot(d)+top+(1-v)*length
          return [x,y,depth(x,y)+h+2*Math.sin(Math.PI*u)]
        })
      }
      for(const v of [.12,.87]){
        const d=end(v)+1
        rivet(d,foot(d)+top+(1-v)*length,45)
      }
    }
    if(wide){
      // Short return above the triangular glass. It tapers at the bend
      // in the A post. The sloping rubber reveal covers its lower edge.
      turn(v=>corner+10+v*48,(d,v)=>{
        const source=Math.abs(d)*.32
        return [head(d)*(1-v),source,(post+slope*source)*(1-v),12]
      })
      const casting=v=>99+74*v+26*Math.sin(v*Math.PI)
      turn(casting,(d,v)=>{
        const source=Math.abs(d)*.35
        return [foot(d)+5+115*(1-v),source,sill-.2*source+5+115*(1-v),24+7*Math.sin(v*Math.PI)]
      })
      rim(casting,5,115)
      // Return of the side shelf under the reading-light rail, sloping
      // down towards the handset and stick armrest on each side.
      turn(v=>72+36*v,(d,v)=>{
        const source=Math.abs(d)*.71
        return [foot(d)+117+174*(1-v),source,sill+117+174*(1-v)-.39*source,19]
      })
      // The sheepskin roll curves away from both armrests. Continue the
      // leather shell below the piping, towards the lower seat tracks.
      turn(v=>150-39*v,(d,v)=>{
        const source=Math.abs(d)*.55,t=Math.max(0,d)/123
        const y=718+48*t+61*t*t
        const edge=718+.51*source
        return [941-(941-y)*v,source,941-(941-edge)*v,18+38*t-21*t*t]
      })
    }else if(s<0){
      // Close captain view cuts through the centre of the left A post.
      // Its outer edge slopes down towards the console. There is no
      // matching post on the right, which is already an open windshield.
      const edge=v=>(pane.from+pane.jambSlope*(pane.left-rail)*v)/
        (1-pane.jambSlope*(pane.sillSlope+(pane.headSlope-pane.sillSlope)*v))
      turn(edge,(d,v)=>{
        const y=foot(d)+(head(d)-foot(d))*v
        return [y,Math.abs(d)*.25,pane.left+(pane.head-pane.left)*v,16+9*Math.sin(Math.PI*v)]
      })
      for(const [from,to,m] of [[-14,5,p.seal],[-16,-6,p.trim],[-10,-7,p.metal]]){
        skin(walls,m,3,9,(u,v)=>{
          const d=edge(v)+fromU(u,from,to),x=lateral(d),y=foot(d)+(head(d)-foot(d))*v
          return [x,y,depth(x,y)+27+4*Math.sin(Math.PI*u)]
        })
      }
      // Continue the flared lower post past the window channel and
      // across the console. The straight inner edge of the base plate
      // stays behind the physical seam, including during head motion.
      const support=v=>edge(0)+111*(1-v)**2+34*Math.sin(Math.PI*v)
      turn(support,(d,v)=>{
        const source=Math.abs(d)*.32
        return [foot(d)+422*(1-v),source,sill+422*(1-v)-.12*source,26+4*Math.sin(v*Math.PI)]
      })
      rim(support,0,422)
    }else{
      // The close right edge ends beside the FCU. Take its padded glare
      // shield on towards the other pilot, with a recessed instrument
      // wall and a rolled mounting flange below the end of the unit.
      const end=v=>65+43*(1-v)+22*Math.sin(Math.PI*v)
      turn(end,(d,v)=>{
        const source=Math.min(8,Math.abs(d)*.12)
        return [foot(d)+2+513*(1-v),source,sill+2+513*(1-v),17]
      })
      rim(end,2,513)
      for(const [m,a,b,z] of [[p.seal,9,141,24],[p.trim,129,141,30],[p.metal,131,134,34],
        [p.side,12,98,32],[p.seal,8,31,36],[p.rail,29,34,39]]){
        skin(walls,m,21,4,(u,v)=>{
          const d=fromU(u,-6,574),x=lateral(d)
          const y=foot(d)+a+(b-a)*(1-v)+.00017*d*d
          return [x,y,depth(x,y)+z+9*Math.sin(Math.PI*v)]
        })
      }
      for(const d of [36,162,343])rivet(d,foot(d)+67+.00017*d*d,43)
    }
    const d=wide?167:182,x=lateral(d),y=foot(d)+(wide?193:211)
    plate(walls,p.rail,(x,y)=>depth(x,y)+8,x,y,126,104,9,14)
    plate(walls,p.seal,(x,y)=>depth(x,y)+19,x,y,111,89,7,11)
    for(let i=-3;i<=3;i++)skin(walls,p.trim,3,2,(u,v)=>{
      const xx=x+(u-.5)*98,yy=y+i*10+3-6*v
      return [xx,yy,depth(xx,yy)+28+v*8]
    })
    for(const dy of [-41,41])rivet(d+55,y+dy,19)
  }
  return weld(walls)
}

export function deckSurround(root,wide,shell){
  const p={side:mat(0x382f2b,.77,.08),wall:mat(0x938976,.71,.13),liner:mat(0xd2c5b2,.86,.03,'leather'),
    trim:mat(0x5f5044,.59,.21),rail:mat(0x938976,.53,.41),metal:mat(0xcab89a,.45,.59),
    seal:mat(0x201a18,.86,.06,'rubber'),mat:mat(0x262626,.91,0,'rubber'),
    cushion:mat(0x62584c,.9,.01,'leather')}
  returnLight(shell,[p.wall,p.liner,p.rail,p.trim,p.seal])
  const wall=sides(root,p,wide,shell)
  const top=wide?ceiling(root,p):null
  const lower=wide?footDeck(root,p):mesh(root,
    new T.BoxGeometry(1960,81,20),p.side,0,-518,-51)
  if(!wide)lower.name='Captain lower sill'
  wall.visible=lower.visible=false
  if(top)top.visible=false
  return ({ox,oy,w,h})=>{
    wall.visible=ox<0||ox+w>1672
    if(top)top.visible=oy< -575
    lower.visible=oy+h>941
  }
}
