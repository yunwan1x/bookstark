import * as T from 'three'
import {fleet} from './fleet.js'
import {roadAdditions} from './road-fleet.js'

// Reuse the four photographed rims and distant wheel faces. Their old
// sidewall inscriptions do not match the China-market tyre sizes. Append
// one small strip of moulded size marks to the existing sampler instead.
const tiles=[[313,323,232,237],[938,317,221,225],[313,943,208,213],[939,941,228,230]]
const sizes=[...new Set([...fleet,...roadAdditions].filter(c=>c.id!=='sealdmi').map(c=>c.tyre))]
const atlasHeight=1254+48*Math.ceil((sizes.length+1)/4)
const label=i=>[157+313*(i%4),1278+48*Math.floor(i/4)]
const [radialX,radialY]=label(sizes.length)
export function alloyAtlas(source){
  const canvas=document.createElement('canvas')
  canvas.width=1254;canvas.height=atlasHeight
  const c=canvas.getContext('2d')
  c.fillStyle='#808080';c.fillRect(0,0,1254,atlasHeight)
  c.drawImage(source,0,0,1254,1254)
  c.font='bold 32px Arial,sans-serif';c.textAlign='center';c.textBaseline='middle'
  const marks=[...sizes,'RADIAL']
  marks.forEach((size,i)=>{
    const [x,y]=label(i)
    for(const [dx,dy,ink] of [[0,-2,'#eaeaea'],[1,2,'#383838'],[0,0,'#919191']]){
      c.fillStyle=ink;c.fillText(size,x+dx,y+dy,232)
    }
  })
  return canvas
}
// A narrow strip wrapped in wheel coordinates avoids using another
// model's sidewall size. The two relief edges are lit separately.
let sealRubber
export function sealSidewall(){
  if(sealRubber)return sealRubber
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas')
  canvas.width=3072;canvas.height=160
  const c=canvas.getContext('2d')
  c.fillStyle='#808080';c.fillRect(0,0,3072,160)
  c.textAlign='center';c.textBaseline='middle'
  const mark=(str,x,y,size,span)=>{
    c.font='900 '+size+'px Arial,sans-serif'
    for(const [dx,dy,ink] of [[0,-2,'#e5e5e5'],[2,2,'#434343'],[0,0,'#606060']]){
      c.fillStyle=ink;c.fillText(str,x+dx,y+dy,span)
    }
  }
  mark('GitiControl P10',1536,76,49,514)
  mark('225/50 R18',2304,76,49,388)
  mark('Giti',768,84,72,285)
  mark('OUTSIDE',488,91,23,143)
  mark('RADIAL TUBELESS',1991,98,19,209)
  for(const a of [90,960,1851,2548]){
    const n=a===90?277:215
    for(let i=0;i<n;i+=3){
      c.fillStyle='#747474';c.fillRect(a+i,63,1,33)
    }
    c.fillStyle='#999999';c.fillRect(a,97,n,2)
  }
  const map=new T.CanvasTexture(canvas)
  map.anisotropy=8;map.wrapS=T.RepeatWrapping;map.needsUpdate=true
  sealRubber=map
  return map
}

export function wheelSpec(car,r){
  const style=car.id==='su7'||car.id==='seagull'||car.id==='g28'?0:car.id==='songplus'||car.id==='magotan'?2:car.suv?1:car.id==='golf'||car.id==='b17'?2:car.id==='sealdmi'?4:3
  const [x,y,a,b]=tiles[style===4?2:style]
  const row=car.rearTyre&&car.rearTyre!==car.tyre?-1:sizes.indexOf(car.tyre)
  const [u,v]=row<0?[0,atlasHeight]:label(row)
  const inches=Number(/R\s*(\d+)/.exec(car.tyre)?.[1])||18
  const lip=Math.min(.825,Math.max(.62,(inches*.0127+(style===4?.0215:.011))/r))
  const wheelFace=car.id==='su7'?'aero':car.id==='golf'?'turbine':''
  return {r,lip,style,wheelFace,
    centres:new T.Vector4(x/1254,1-y/atlasHeight,a/1254,b/atlasHeight),
    sidewall:new T.Vector4(u/1254,1-v/atlasHeight,r,lip)}
}
const rubber=6,black=7,sidewall=16,face=17,disk=18,spoke=19,edge=20,bore=21,caliper=22
// One draw call per wheel including the non-rotating caliper. Local X is
// the axle, +X is outboard. Offset and shoulder radii are fractions of
// tyre width and radius. The tread rests on the existing loaded plane.
export function roadWheel({r,lip,style,wheelFace},width){
  const positions=[],materials=[],indices=[]
  function vertex(x,rad,a,k){
    positions.push(width*x,r*rad*Math.cos(a),r*rad*Math.sin(a))
    return materials.push(k)-1
  }
  function join(a,b,c,d,k){
    // Triangles crossing material IDs would interpolate through the lamp
    // and plate shader branches on the fasteners. Split the edge instead.
    if(k!==undefined){
      const tag=i=>{
        if(materials[i]===k)return i
        positions.push(positions[i*3],positions[i*3+1],positions[i*3+2])
        return materials.push(k)-1
      }
      a=tag(a);b=tag(b);c=tag(c);d=tag(d)
    }
    indices.push(a,b,c,c,d,a)
  }
  function drum(k,path,n=48){
    let ring
    for(const [rad,x] of path){
      // Flat caps need one central vertex and a triangle fan. A second
      // tiny ring would double their cost and leave a pinhole in the cap.
      const next=rad===0?[vertex(x,0,0,k)]:
        Array.from({length:n},(_,i)=>vertex(x,rad,2*i*Math.PI/n,k))
      if(ring)for(let i=0;i<n;i++){
        const j=(i+1)%n
        if(ring.length===1)indices.push(ring[0],next[j],next[i])
        else if(next.length===1)indices.push(ring[i],ring[j],next[0])
        else join(ring[i],ring[j],next[j],next[i])
      }
      ring=next
    }
  }
  function fastener(nutAngle,centre){
    const bolt=(rad,x,k,n,prior)=>{
      const ring=Array.from({length:n},(_,j)=>{
        const a=2*Math.PI*j/n,dx=centre+rad*Math.cos(a),dy=rad*Math.sin(a)
        return vertex(x,lip*Math.hypot(dx,dy),nutAngle+Math.atan2(dy,dx),k)
      })
      if(prior)for(let j=0;j<n;j++){
        const m=(j+1)%n
        join(prior[j],prior[m],ring[m],ring[j],k)
      }
      return ring
    }
    let hole
    const recess=wheelFace?[[.093,.386,bore],[.079,.422,bore],[.069,.418,black],[.066,.394,black]]:
      [[.093,.386,bore],[.084,.419,bore],[.076,.422,bore],[.069,.418,black],[.066,.394,black]]
    for(const [radius,x,k] of recess)hole=bolt(radius,x,k,wheelFace?10:14,hole)
    let hex
    for(const [radius,x,k] of [[.061,.392,bore],[.059,.431,bore],[.047,.444,disk],[.001,.444,disk]])
      hex=bolt(radius,x,k,6,hex)
  }
  if(style===4){
    // Four circumferential drainage channels with a rounded contact crown.
    const rolling=[[lip,-.431],[.865,-.5],[.949,-.478],[.978,-.438],[.994,-.395],[.998,-.361]]
    for(const x of [-.254,-.087,.087,.254]){
      rolling.push([1,x-.025],[.997,x-.019],[.983,x-.014],[.983,x+.014],
        [.997,x+.019],[1,x+.025])
    }
    rolling.push([.998,.361],[.994,.395],[.983,.429],[.969,.447])
    drum(sidewall,rolling,72)
    drum(sidewall,[[.969,.447],[.944,.469],[.893,.493],[.867,.5],[.81,.493],
      [lip+.026,.477],[lip,.45]],72)
    drum(bore,[[lip,-.431],[lip-.017,-.404],[lip-.025,.43]])
    drum(face,[[lip,.452],[lip-.007,.466],[lip-.02,.462],[lip-.026,.44]],72)
    drum(disk,[[.014,.109],[lip*.646,.109],[lip*.67,.101],[lip*.67,.04],[.014,.04]],64)
    drum(disk,[[.01,.195],[lip*.353,.195],[lip*.372,.17],[lip*.372,.12]])
    drum(bore,[[.115,.113],[.181,.196],[lip*.357,.291],[lip*.342,.363]])
  }else{
    // Recess each groove between two contact ribs. Forty sectors hold
    // the rolling silhouette to about 1 mm, with finer cuts on the lip
    // and fewer segments on the small cap and recessed brake parts.
    const rolling=[[lip,-.431],[.865,-.50],[.956,-.474],[.989,-.418],[1,-.352]]
    for(const x of width<.21?[-.225,0,.225]:[-.254,-.087,.087,.254])
      rolling.push([1,x-.032],[.982,x],[1,x+.032])
    rolling.push([1,.352],[.989,.418],[.972,.447])
    drum(rubber,rolling,40)
    drum(sidewall,[[.972,.447],[.938,.48],[.874,.5],[lip+.03,.479],[lip,.452]],40)
    drum(black,[[lip,-.431],[lip-.03,-.425],[lip-.046,.425]],wheelFace?16:24)
    drum(face,[[lip,.447],[lip-.013,.464],[lip-.029,.463],[lip-.046,.431],[lip-.051,.393]],wheelFace?40:48)
    if(wheelFace){
      drum(disk,[[0,.134],[lip*.75,.134],[lip*.775,.127],[lip*.775,.070],[0,.07]],32)
      drum(bore,[[.12,.122],[lip*.339,.303],[lip*.33,.382]],20)
    }else{
      drum(disk,[[.015,.134],[lip*.75,.134],[lip*.775,.127],[lip*.775,.070],[.015,.07]],36)
      drum(bore,[[.12,.122],[.17,.203],[lip*.339,.303],[lip*.33,.382]],24)
    }
  }
  if(style===4){
    // 2023 18-inch DM-i wheels: machined fork around a recessed graphite
    // blade, a tapered aperture at the root and five countersunk nuts.
    drum(bore,[[lip*.35,.348],[lip*.33,.374],[lip*.15,.401]])
    drum(edge,[[lip*.149,.416],[lip*.139,.435],[lip*.132,.436],[lip*.128,.43]])
    drum(bore,[[lip*.131,.43],[.001,.433]])
    // The cap inscription lies just forward of its circular boss.
    const mark=[ // open 'B', central 'Y' and unclosed vertical edge on the 'D'
      [[-83,13],[-44,13],[-40,10],[-39,4],[-42,0],[-83,0]],
      [[-42,0],[-39,-4],[-39,-9],[-43,-13],[-83,-13]],
      [[-24,13],[-24,3],[-20,0],[20,0],[24,3],[24,13]],
      [[0,0],[0,-13]],[[39,13],[75,13],[82,9],[83,-8],[76,-13],[39,-13]]
    ]
    for(const path of mark){
      let last
      for(let j=0;j<path.length;j++){
        const [u,v]=path[j],[a,b]=path[Math.max(0,j-1)],[c,d]=path[Math.min(path.length-1,j+1)]
        const t=Math.atan2(d-b,c-a)
        const next=[-1,1].map(side=>{
          const x=u-side*3.7*Math.sin(t),y=v+side*3.7*Math.cos(t)
          return vertex(.435,lip*.00126*Math.hypot(x,y),Math.atan2(x,y),edge)
        })
        if(last)join(...last,next[1],next[0])
        last=next
      }
    }
    for(let i=0;i<5;i++){
      const centre=(i+.25)*Math.PI*.4
      const nutAngle=centre+Math.PI*.2
      fastener(nutAngle,.247)
      for(const hand of [-1,0,1]){
        // The 2023 18-inch wheel has five dark cast Ys with a diamond-cut
        // land, not a polished triangle covering the whole load-bearing
        // web. The root land is narrower than that web; the outer tips
        // keep their original silhouette. Angles below are half-widths.
        const sections=hand?[
          [.151,.425,.137,.165,.136],[.174,.428,.133,.165,.132],
          [.19,.436,.15,.154,.111],[.261,.446,.196,.147,.090],
          [.318,.453,.223,.154,.077],[.33,.454,.222,.158,.080],
          [.335,.454,.166,.199,.113],[.364,.457,.173,.202,.116],
          [.382,.457,.202,.187,.109],[.411,.458,.239,.166,.082],
          [.448,.46,.272,.142,.067],[.509,.461,.317,.109,.049],
          [.669,.459,.378,.086,.029],[.842,.455,.417,.068,.022],[.977,.441,.451,.061,.015]
        ]:[
          [.344,.396,0,.141,.024],[.431,.391,0,.106,.028],
          [.682,.403,0,.062,.019],[.737,.415,0,.06,.017],[.754,.438,0,.057,.014],
          [.978,.447,0,.052,.016]
        ]
        let prev
        for(const [rad,x,angle,q,t] of sections){
          const pt=(dy,dx,k)=>vertex(x+dx,lip*rad,centre+hand*angle+dy,k)
          const metal=hand||rad>.738?spoke:bore
          const row=[pt(-q*1.08,-.147,bore),pt(-q,-.022,bore),pt(-t-.004,-.009,bore),
            pt(-t,.001,metal),pt(0,.002,metal),pt(t,.001,metal),pt(t+.004,-.009,bore),
            pt(q,-.022,bore),pt(q*1.08,-.147,bore)]
          if(prev)for(let j=0;j<row.length;j++){
            const m=(j+1)%row.length
            join(prev[j],prev[m],row[m],row[j],(j===3||j===4)?metal:bore)
          }
          prev=row
        }
      }
    }
  }else if(wheelFace){
    // Five cast sectors on the 19-inch aero wheel. The graphite insert
    // sits behind the polished frame, leaving a real opening between the
    // sectors. The 17-inch hatchback has ten continuous swept vanes.
    const aero=wheelFace==='aero'
    drum(face,[[lip*.337,.381],[lip*.296,.388],[lip*.155,.39],[lip*.135,.399],
      [lip*.115,.419],[0,.422]],20)
    const path=aero?[
      // Radius, axial position, half-angle, sweep, polished land, inset
      [.252,.39,.311,0,.204,0],
      [.351,.412,.502,0,.284,0],[.392,.418,.516,0,.191,.025],
      [.48,.437,.491,0,.098,.041],[.608,.452,.425,0,.05,.043],
      [.812,.455,.353,0,.024,.049],[.906,.45,.338,0,.026,.048],
      [.94,.447,.347,0,.031,.037],[.966,.445,.372,0,.033,0]
    ]:[
      [.263,.388,.159,0,.076,.011],[.405,.417,.142,.063,.060,.023],
      [.603,.448,.129,.142,.043,.042],[.747,.453,.134,.231,.038,.042],
      [.909,.445,.182,.326,.046,.045],
      [.969,.438,.212,.364,.055,.047]
    ]
    for(let i=0;i<5;i++)fastener(Math.PI*(i*.4+.2),aero?.228:.238)
    for(let i=0;i<(aero?5:10);i++){
      const angle=i*Math.PI*(aero?.4:.2)
      let prior
      for(const [rad,x,half,twist,cut,depth] of path){
        const a=angle+twist,left=half-cut,right=aero?left:half-.009
        const row=[[-half,-.126],[-half,-.018],[-half*.95,0],[-left,0],
          [-left+.009,-depth],[0,-depth-.009],[right-.009,-depth]]
        if(aero)row.push([right,0])
        row.push([half*(aero?.95:.981),0],[half,-.018],[half,-.126])
        const next=row.map(([d,h],j)=>{
          const tag=j===2||aero&&j===7?edge:j===5?spoke:bore
          return vertex(x+h,lip*rad,a+d,tag)
        })
        if(prior)for(let j=0;j<next.length;j++){
          const k=(j+1)%next.length
          const polished=j===1||j===2||aero&&(j===6||j===7||rad<=.392&&j>=3&&j<6)
          join(prior[j],prior[k],next[k],next[j],polished?edge:j===4||j===5?spoke:bore)
        }
        prior=next
      }
      if(aero){
        const a=angle+Math.PI*.2
        const corner=(rad,x,d)=>vertex(x,lip*rad,a+d,edge)
        join(corner(.86,.383,-.038),corner(.86,.383,.038),
          corner(.955,.448,.05),corner(.955,.448,-.05))
      }
    }
  }else{
    drum(face,[[lip*.33,.382],[lip*.301,.403],[lip*.14,.413],[lip*.113,.42],[.001,.421]],32)
    // Bevelled vanes from the hub flange to the rim. Each section is a
    // curve along its spoke rather than a radial decal.
    const count=[5,6,10,10][style],split=style===0||style===3
    for(let i=0;i<count;i++)for(const hand of split?[-1,1]:[0]){
      const a=(i+.25)*2*Math.PI/count
      const sweep=style===1?.32:style===0?.15:style===2?.023:.09
      const apex=style===1?.263:style===2?.094:style===0?.059:.037
      const path=[
        [.27,.380,.141,split?hand*.071:0],
        [.43,.395,style===1?.228:split?.059:.132,hand*(style===0?.039:.081)],
        [.68,.454,apex,hand*(style===0?.134:.112)+sweep*.43],
        [.952,.433,apex*1.14,hand*(style===0?.295:.142)+sweep]
      ]
      let last
      for(const [f,x,q,da] of path){
        const p=(d,z,k)=>vertex(x+z,lip*f,a+da+d*q,k)
        // Adjacent strips share the position at each chamfer but have
        // independent normals and materials. Keep the dark return continuous.
        const ring=[p(-1.17,-.116,bore),p(-1,-.017,bore),p(-1,-.017,edge),p(-.83,0,edge),
          p(-.83,0,spoke),p(.82,0,spoke),p(.82,0,edge),p(1,-.017,edge),
          p(1,-.017,bore),p(1.13,-.116,bore)]
        if(last)for(const j of [0,2,4,6,8,9]){
          const n=(j+1)%ring.length
          join(last[j],last[n],ring[n],ring[j])
        }
        last=ring
      }
    }
  }
  // Rounded fixed calliper over the trailing sector of the rotor.
  let last
  if(style===4){
    // Cast slider on the forward side. The relief, raised end caps and
    // guide pins share surface 22 so their carrier can cancel wheel spin.
    for(let i=0;i<=32;i++){
      const t=i/16-1,a=-1.535+.426*t
      const q=Math.sqrt(1-.954*Math.pow(Math.abs(t),7))
      const d=.014*Math.cos(4*t)+.028*Math.exp(-(((Math.abs(t)-.69)/.123)**2))
      const next=[[.014,-.171],[.191,-.171],[.229,-.158],[.24+d,-.12],[.24+d,-.09],
        [.218,-.073],[.198,-.068],[.198,.046],[.224,.051],[.24+d,.074],
        [.234+d,.11],[.215,.129],[.186,.139],[.052,.139],[.024,.094],[.014,-.171]]
        .map(([x,r])=>vertex(x,(.654+r*q)*lip,a,caliper))
      if(last)for(let j=1;j<next.length;j++)join(last[j-1],last[j],next[j],next[j-1])
      last=next
    }
    for(const hand of [-1,1])for(const pin of [0,1]){
      let prev
      for(const [x,r] of [[.202,.044],[.246,.043],[.258,.034],[.257,.026],[.272,.026],[.272,.0001]]){
        const row=Array.from({length:15},(_,i)=>{
          const b=i*Math.PI/7,y=hand*.161+r*Math.cos(b),z=.63+pin*.09+r*Math.sin(b)
          return vertex(x,lip*Math.hypot(y,z),Math.atan2(-z,y),caliper)
        })
        if(prev)for(let j=1;j<row.length;j++)join(prev[j-1],prev[j],row[j],row[j-1])
        prev=row
      }
    }
  }else for(let i=0;i<=12;i++){
    const t=i/6-1
    const round=Math.sqrt(1-.836*Math.abs(t)**7)
    // Cast draft on both flanks, with a lip wrapping around the rotor.
    // Perfectly axial flanks project to subpixel slivers head-on. Their
    // extreme depth slopes can shine through the vanes on MSAA samples.
    const next=[[.66-.074*round,.14],[.66-.12*round,.192],[.66-.088*round,.236],
      [.66+.116*round,.231],[.66+.185*round,.192],[.66+.124*round,.044]]
      .map(([y,x])=>vertex(x,y*lip,1.56+t*(.462-.48*Math.abs(x-.192)),caliper))
    if(i===0||i===12){
      const ring=i?next:[...next].reverse()
      for(let j=2;j<ring.length;j++)indices.push(ring[0],ring[j-1],ring[j])
    }
    if(last)for(let j=1;j<next.length;j++)join(last[j-1],last[j],next[j],next[j-1])
    last=next
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('surface',new T.Float32BufferAttribute(materials,1))
  if(style!==4){
    // Two bytes on the shared wheel. Unlike body seals and the distant
    // instanced tyres, the rolling profile has a lateral tread coordinate.
    const uv=new Uint8Array(materials.length*2)
    for(let i=0;i<materials.length;i++)if(materials[i]===rubber){
      uv[i*2]=Math.round(255*(.5+positions[i*3]/width))
      uv[i*2+1]=255
    }
    g.setAttribute('uv',new T.BufferAttribute(uv,2,true))
  }
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Integrate the machined lands of the actual casting over a wheel pixel.
// The single-channel map contains area only, never a baked colour or a
// lighting direction. The recessed webs, rotor and fixed caliper remain 3D.
const machining=new WeakMap()
export function machinedArea(wheel,radius){
  if(machining.has(wheel))return machining.get(wheel)
  const size=256,scale=size*.5/radius,data=new Uint8Array(size*size)
  const {position:p,surface:k}=wheel.attributes,ix=wheel.index.array
  const x=i=>size*.5+p.getY(i)*scale-.5,y=i=>size*.5+p.getZ(i)*scale-.5
  for(let n=0;n<ix.length;n+=3){
    const i=ix[n],j=ix[n+1],l=ix[n+2]
    if(k.getX(i)!==spoke||k.getX(j)!==spoke||k.getX(l)!==spoke)continue
    const ax=x(i),ay=y(i),bx=x(j),by=y(j),cx=x(l),cy=y(l)
    const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
    if(Math.abs(area)<1e-7)continue
    const xmax=Math.min(size-1,Math.max(ax,bx,cx)),ymax=Math.min(size-1,Math.max(ay,by,cy))
    const xmin=Math.max(0,Math.ceil(Math.min(ax,bx,cx)))
    for(let v=Math.max(0,Math.ceil(Math.min(ay,by,cy)));v<=ymax;v++)for(let u=xmin;u<=xmax;u++){
      const b=((u-ax)*(cy-ay)-(v-ay)*(cx-ax))/area
      const c=((bx-ax)*(v-ay)-(by-ay)*(u-ax))/area
      if(b>=0&&c>=0&&b+c<=1)data[v*size+u]=255
    }
  }
  const map=new T.DataTexture(data,size,size,T.RedFormat)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  machining.set(wheel,map)
  return map
}

export const wheelFinish=`
#ifdef WHEEL_LANDS
uniform sampler2D lands;
#endif
uniform vec4 alloyCentre,tyreSize;
uniform float style;
uniform sampler2D alloy;
vec3 badge(vec2 st){
  return texture2D(alloy,alloyCentre.xy+alloyCentre.zw*st).rgb;
}
// Curved transverse cuts meet the shoulder blocks. Filter in cycles
// per pixel before taking the fractional part so distant tyres stay quiet.
float treadCuts(float spin,float x){
  float q=abs(x);
  float phase=spin*68.+1.4*q+2.8*q*q+.32*step(0.,x);
  float pixel=fwidth(phase);
  float shoulder=smoothstep(.26,.37,q);
  float width=.025+.034*shoulder;
  float aa=.009+min(.24,pixel*.5);
  float cut=1.-smoothstep(width-aa,width+aa,abs(fract(phase)-.5));
  return mix(cut,2.*width,smoothstep(.16,.64,pixel))*smoothstep(.075,.17,q);
}
// The centre cap is rendered in wheel coordinates, so the mark rotates
// with the tyre on both sides. Filter its edges and retire subpixel text.
float rimStroke(vec2 p,vec2 a,vec2 b){
  vec2 v=b-a;
  return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));
}
vec3 centreCap(vec2 p,float aa){
  vec3 silver=vec3(.83,.85,.87),graphite=vec3(.015,.019,.026);
  float r=length(p),line=0.;
  if(lampFamily==1.){
    vec2 q=abs(p)-.331;
    float d=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-.351;
    float logo=1.-smoothstep(-aa,aa,d);
    vec2 u=p*1.52;
    float ink=min(rimStroke(u,vec2(-.67,-.35),vec2(-.67,.35)),
                  rimStroke(u,vec2(-.265,-.35),vec2(-.265,.087)));
    ink=min(ink,rimStroke(u,vec2(.554,-.35),vec2(.554,.35)));
    ink=min(ink,rimStroke(u,vec2(-.67,.35),vec2(-.09,.35)));
    ink=min(ink,rimStroke(u,vec2(.14,-.35),vec2(.14,.12)));
    vec2 bend=u-vec2(-.09,.12);
    if(min(bend.x,bend.y)>0.)ink=min(ink,abs(length(bend)-.23));
    logo*=smoothstep(.094-aa*1.5,.094+aa*1.5,ink);
    line=max(logo,1.-smoothstep(.023-aa,.023+aa,abs(r-.882)));
  }else{
    p.x=abs(p.x);
    float v=rimStroke(p,vec2(0.,.108),vec2(.434,.864));
    float w=min(rimStroke(p,vec2(0.,-.104),vec2(.379,-.826)),
                rimStroke(p,vec2(.379,-.826),vec2(.933,.312)));
    float ink=min(min(v,w),abs(r-.929));
    line=1.-smoothstep(.069-aa,.069+aa,ink);
  }
  return mix(graphite,silver,line*(1.-smoothstep(.25,.61,aa)));
}
void wheelSurface(float k,vec3 v,float upright,inout vec3 base,inout float gloss,inout float rough,inout float L){
  vec2 uv=vec2(-v.z,v.y)/tyreSize.z;
  float a=length(uv),r=tyreSize.w;
  vec2 axis=uv/max(.001,a);
  float spin=atan(axis.x,axis.y)*.159155;
  if(k>22.5){
    float x=abs(v.x);
    // Each V groove is modelled. Its depth, not a second projected
    // stripe, determines the shadow even with narrow three-groove tyres.
    float groove=(1.-smoothstep(.982,.998,a))*(1.-smoothstep(.30,.35,x));
    float cuts=treadCuts(spin,v.x)*smoothstep(.92,.98,a);
    base=vec3(.036,.038,.042)*(1.-.76*groove)*(1.-.70*cuts);
    gloss=.033*(1.-.73*groove);rough=.53;
    return;
  }
  if(k<16.5){
    float t=clamp((a-r)/(1.-r),0.,1.);
    #ifdef SEAL_LAMPS
    float side=step(.1004,v.x)*(1.-smoothstep(.962,.975,a));
    float mark=texture2D(alloy,vec2(spin+.5,t)).r;
    float ribs=cos((a-r)*850.)*(1.-smoothstep(.078,.142,a-r));
    float bead=band(a-r-.029,.005,.002)+band(a-r-.049,.0015,.0015);
    float rimShade=smoothstep(.018,.11,a-r);
    float grainFade=1.-smoothstep(.0007,.0028,length(fwidth(v)));
    float grit=(fract(52.982*fract(dot(v,vec3(79.17,117.71,92.31))))-.5)*grainFade;
    float ridge=band(a-r-.057,.0012,.002)+band(t-.596,.003,.004)+band(t-.923,.009,.007);
    float compound=.061+.019*rimShade+.256*(mark-.5)+.009*ribs-.022*bead+.031*ridge;
    compound+=.025*smoothstep(.91,.966,a)+grit*.017;
    float x=abs(v.x);
    float channel=band(x-.057,.004,.0014)+band(x-.0196,.004,.0014);
    float siping=treadCuts(spin,v.x/.225);
    float roll=(.091+.026*grit)*mix(1.,.195,min(1.,channel+.85*siping));
    base=vec3(.976,.953,.931)*mix(roll,compound,side);
    L=.497+.695*L+.126*upright;
    gloss=.052;rough=.442;
    #else
    // Size and construction. Fade before mipmaps can bleed across
    // adjacent size labels. Unknown or staggered fitments stay unmarked.
    vec2 label=vec2(fract(2.*spin+.5)-.5,t-.54);
    float pixel=length(fwidth(uv));
    vec2 st=clamp(label*vec2(1590.,116.),vec2(-134.,-20.),vec2(134.,20.));
    vec2 mark=axis.y>0.?tyreSize.xy:vec2(${radialX/1254},${1-radialY/atlasHeight});
    float print=textureLod(alloy,mark+st/vec2(1254.,${atlasHeight}.),
      clamp(log2(max(.001,pixel*506.)),0.,2.)).r-.216;
    print*=step(.01,tyreSize.x)*(1.-smoothstep(.009,.031,pixel));
    float bead=band(t-.077,.015,.031)+band(t-.848,.012,.026);
    float rib=band(t-.16,.006,.015)+band(t-.778,.006,.016);
    float relief=1.-smoothstep(.013,.05,pixel);
    float shoulder=band(abs(spin)-.25,.044,.013)*band(t-.541,.116,.042);
    float ribs=cos(1005.31*spin)*(1.-smoothstep(.004,.009,pixel));
    float compound=.024+.015*smoothstep(.015,.265,t)+.088*print+relief*(.014*bead-.009*rib);
    compound+=shoulder*(.002+.006*ribs);
    base=vec3(.95,.96,1.)*compound;
    rough=.51;gloss=.031;
    #endif
  }else if(k<17.5){
    base=style==4.?vec3(.606,.62,.638):.031+badge(axis*min(.997,a/r))*.87;
    gloss=.48;rough=.056;
    if(lampFamily==1.||lampFamily==2.){
      float rad=a/r,aa=min(.61,length(fwidth(uv))*.41/(r*.121));
      if(rad<.15){
        base=centreCap(uv/(r*.121),aa);
        base=mix(base,vec3(.021),smoothstep(.123,.139,rad));
        gloss=.32;L=.437+.72*L;
      }else if(rad<.34){
        float angle=fract(spin*5.)-.5;
        float hole=distance(vec2(rad*cos(angle*1.256637),rad*sin(angle*1.256637)),vec2(.23,0.));
        float recess=1.-smoothstep(.07,.095,hole);
        base=mix(lampFamily==1.?vec3(.047,.053,.064):vec3(.176,.184,.202),vec3(.013),recess);
        gloss=.27;rough=.118;
      }else if(rad>.919){
        float bevel=smoothstep(.932,.961,rad)*(1.-smoothstep(.996,1.,rad));
        base=vec3(.641,.66,.687)*(.18+.82*bevel);
        gloss=.602;rough=.113;
      }
    }
  }else if(k<18.5){
    // The pad sweeps a continuous annulus. Thin concentric wear lines
    // disappear below a pixel, leaving the hat and outer bevel intact.
    float radius=a/r;
    float footprint=fwidth(radius);
    float swept=smoothstep(.396,.458,radius)*(1.-smoothstep(.735,.769,radius));
    float score=.022*cos(radius*370.)*(1.-smoothstep(.004,.015,footprint))
               +.014*sin(radius*714.)*(1.-smoothstep(.002,.008,footprint));
    float track=.054+swept*(.162+score+.023*sin(radius*93.)*(1.-smoothstep(.018,.048,footprint)));
    base=vec3(.99,.978,.951)*track;
    gloss=.071+.125*swept;rough=.32-.089*swept;L*=.75;
    if((lampFamily==1.||lampFamily==2.)&&radius<.32&&v.x>.068){
      base=vec3(.128,.134,.146);gloss=.33;rough=.196;
    }
    if(style==4.){
      float rotor=smoothstep(.372,.406,a/r)*(1.-smoothstep(.625,.668,a/r));
      float bevel=band(a/r-.392,.012,.01);
      float d=a/r;
      float detail=1.-smoothstep(.003,.013,fwidth(d));
      float score=.034*cos(468.*d)+.036*cos(606.*d)+.021*sin(1094.*d)*detail;
      float rub=.063*cos(132.*d)+.037*sin(247.*d);
      float patina=.036+smoothstep(.38,.646,d)*.17;
      float metal=.085+rotor*(.32+score+rub+.145*upright)+.16*bevel;
      float shadow=.39+.61*smoothstep(.07,.40,abs(fract(spin*5.+.25)-.5));
      base=mix(vec3(1.,.966,.932),vec3(.91,.758,.629),patina)*max(.031,metal)*shadow;
      L=.378+.671*L;gloss=.156;rough=.241;
      if(a<.32*r){
        float boltFace=step(.097,v.x);
        base=mix(vec3(.024,.025,.031),vec3(.452,.46,.481),boltFace);
        gloss=.15+.473*boltFace;rough=.129;
      }
    }
  }else if(k<21.5){
    vec3 finish=style<1.5?vec3(.134,.143,.154):vec3(.317,.334,.351);
    base=k<19.5?finish:k<20.5?mix(finish,vec3(.53),.59):vec3(.024,.027,.030);
    gloss=k<20.5?.49:.084;rough=.082;
    if(lampFamily==1.||lampFamily==2.){
      if(k<19.5){
        base=lampFamily==1.?vec3(.063,.071,.079):vec3(.092,.102,.119);
        gloss=.28;rough=.164;
      }else if(k<20.5){
        base=vec3(.704,.716,.738);gloss=.612;rough=.076;L=.44+.76*L;
      }else{
        base=vec3(.014,.018,.021);gloss=.22;rough=.105;
      }
    }
    if(style==4.){
      if(k<19.5){
        // Satin machined aluminium still reflects the environment but
        // doesn't read as an evenly lit white insert in the side view.
        base=vec3(.621,.637,.653);gloss=.63;rough=.112;L=.48+.62*L;
      }else{
        base=k<20.5?vec3(.836,.842,.86):vec3(.008,.009,.013);
        gloss=k<20.5?.76:.136;L=k<20.5?.626+.387*L:L+.184;rough=.064;
      }
    }
  }else{
    base=lampFamily==1.?vec3(.89,.47,.028):vec3(.108,.11,.124);
    if(style==4.){
      float relief=smoothstep(.589,.669,a/r)*(1.-smoothstep(.744,.81,a/r));
      float rim=smoothstep(.216,.247,v.x/.225);
      float gap=(1.-smoothstep(.058,.106,abs(axis.y)))*relief;
      float pin=smoothstep(.257,.267,v.x/.225);
      float granule=(fract(52.982*fract(dot(v,vec3(91.67,101.13,117.53))))-.5)*
        (1.-smoothstep(.0006,.0024,length(fwidth(v))));
      base=vec3(.538,.528,.505)*(.34+.391*rim+.345*relief-.159*gap-.42*pin+.107*granule);
      L=.266+.953*L;
    }
    gloss=.12;rough=.18;
  }
  #ifdef WHEEL_LANDS
  if(k>18.5&&k<21.5){
    // Intersect the view with the front of the web in spinning axle
    // coordinates. Filter across adjacent graphite only when a pixel
    // exceeds the width of a cut. Leave oblique and close views alone.
    vec3 ray=normalize(eyeLocal);
    float face=.225*mix(.426,.455,smoothstep(.15,.48,a/r));
    vec2 st=.5+.5*(v.yz+(face-v.x)*ray.yz/max(.20,ray.x))/(tyreSize.z*r);
    float width=max(length(dFdx(st)),length(dFdy(st)));
    float far=smoothstep(.005,.027,width)*smoothstep(.18,.43,ray.x);
    far*=smoothstep(.056,.084,v.x)*smoothstep(.137,.236,a/r);
    float amount=texture2D(lands,st).r;
    vec3 metal=mix(vec3(.01,.013,.017),vec3(.621,.637,.653),amount);
    base=mix(base,metal,far);
    gloss=mix(gloss,.124+.506*amount,far);
    rough=mix(rough,.14,far);
  }
  #endif
  L*=.71+.25*smoothstep(.035,.32,a);
}`
