import * as T from 'three'
import {group,mesh} from './primitives.js'
import {mix,patch,weld,lathe} from './airframe-geometry.js'
import {rad} from '../sim/regions.js'
import {flapFinish} from './flap-finish.js'
import {flapTracks} from './flap-tracks.js'

// ICAS 2008 paper 073, figs 14–15, and TU Delft, Design Framework for
// Trailing Edge High-Lift Systems, pp. 21, 23 (fig 2.30). These describe
// the slot arrangements and mechanism types. All panel stations, actuator
// dimensions, travel curves and deflections below fit the simulator loft.
const start=.738,tabStart=.914
const axis=new T.Vector3(1,0,0)
const boeing=[
  // The high-speed aileron separates the main/tab pair from the single flap.
  {name:'Inboard',ends:[4.13,8.55,12.56],supports:[5.8,11.77],tab:true},
  {name:'Inboard aileron',ends:[12.589,13,15.34],aileron:true},
  {name:'Outboard',ends:[15.365,20.26,24.79],supports:[16.32,24.04]},
  {name:'Outboard aileron',ends:[24.815,30,30.77],aileron:true}
]
const airbus=[
  // Subdivide the long sections for their change in sweep. Internal
  // station rows are shared by the adjoining shells without a false joint.
  {name:'Inboard',ends:[4.75,9.44,14.8],supports:[6.08,13.68],seal:true},
  {name:'Midboard',ends:[14.823,20.2],supports:[16.49,19.38],seal:true},
  {name:'Outboard',ends:[20.223,24.39,28.1],supports:[21.36,27.66]},
  {name:'Inner aileron',ends:[28.123,31.5],aileron:true},
  {name:'Middle aileron',ends:[31.523,35],aileron:true},
  {name:'Outer aileron',ends:[35.023,38.5],aileron:true}
]

// All dimensions in metres. The A380 inboard tracks have common travel.
// The two outer runs taper continuously towards the three ailerons.
function travel(x,wide,tab){
  if(tab)return mix(.185,.112,(x-4.13)/8.43)
  if(wide)return .775-.441*Math.max(0,(x-14.8)/13.3)
  return x<13?mix(.646,.481,(x-4.13)/8.43):mix(.461,.286,(x-15.365)/9.425)
}

function profile(wing,section,x,u,wide,aileron){
  const [,top,z]=section(wing,x,u,1)
  const [,bottom]=section(wing,x,u,-1)
  const h=(top-bottom)*.5,y=(top+bottom)*.5
  const stroke=aileron?0:travel(x,wide,u===tabStart)
  return {x,y,z,h,stroke,r:aileron?h:stroke*1.14}
}

// Keep a narrow clearance under the cove. The nose reaches its greatest
// height partway around the elliptical crown as the flap rotates.
function clearance(row,amount,c,s){
  const h=.949*row.h
  return Math.hypot(h*c,row.r*s)-h+row.h*amount*.154
}
function offset(row,amount,c,s){
  // The cylindrical A380 inner run moves the same distance at both
  // supports. Use the larger of the root and tip clearance demands.
  return row.limits?Math.max(clearance(row.limits[0],amount,c,s),clearance(row.limits[1],amount,c,s)):
    clearance(row,amount,c,s)
}

// Store each end's rearward and vertical translation in the span column
// of a single affine transform. This keeps every x station fixed, including
// the edges shared by neighbouring runs. A common swept-axis rotation
// would drive a deployed flap sideways through the adjacent aileron.
// Since the first row stays [1,0,0], the inverse of wing-up is exactly the
// inverse X rotation used for the flex morphs in flexible().
function pose(part,lo,hi,theta,amount,stroke,parent){
  const c=Math.cos(theta),s=Math.sin(theta)
  const a=lo.y*(1-c)+lo.z*s-offset(lo,amount,c,s)
  const b=lo.z*(1-c)-lo.y*s+lo.stroke*stroke
  const dy=(hi.y*(1-c)+hi.z*s-offset(hi,amount,c,s)-a)/(hi.x-lo.x)
  const dz=(hi.z*(1-c)-hi.y*s+hi.stroke*stroke-b)/(hi.x-lo.x)
  part.matrix.set(1,0,0,0,dy,c,-s,a-dy*lo.x,dz,s,c,b-dz*lo.x,0,0,0,1)
  if(parent)part.matrix.premultiply(parent.matrix)
  part.quaternion.setFromAxisAngle(axis,theta)
  if(parent)part.quaternion.premultiply(parent.quaternion)
  part.position.setFromMatrixPosition(part.matrix)
  part.matrixWorldNeedsUpdate=true
}

// The fixed skin turns under at the rear lip. Its curved, hollow well
// surrounds the moving nose, without the old full-depth vertical wall.
const rim=[[1,0],[.991,.018],[.984,.047],[.972,.16],[.908,.48],[.73,.791],
  [.41,1.029],[0,1.123],[-.41,1.029],[-.73,.791],[-.908,.48],[-.972,.16],
  [-.984,.047],[-.991,.018],[-1,0]]
function lip(r,i){
  const [h,d]=rim[i]
  return [r.x,r.y+h*r.h,r.z-d*r.r,2+i/(rim.length-1),r.x]
}
function cove(root,mat,rows){
  mesh(root,patch(rim.length-1,rows.length-1,(u,v,i,j)=>lip(rows[j],i)),mat)
}

// A smooth rolled nose continues from the underside to the upper skin.
// Its coordinate follows the metal through deployment. Separate caps
// provide a hard normal at both ribs and the narrow trailing edge.
function shell(parent,mat,wing,section,rows,start,end,origin,first,last,rear){
  const lobes=12,n=6
  function contour(row){
    const {x,y,z,h,r}=row
    const skin=(q,side)=>{
      const [,py,pz]=section(wing,x,mix(start,end,q),side)
      return [x,py-side*h*.051*(1-q)**7,pz,q,x-origin]
    }
    const line=[]
    for(let i=n;i>=1;i--)line.push(skin(i/n,-1))
    for(let i=0;i<=lobes;i++){
      const phi=Math.PI*(i/lobes-.5)
      const d=i===0||i===lobes?0:Math.cos(phi)
      line.push([x,y+.949*h*Math.sin(phi),z-r*d,-.32*d,x-origin])
    }
    for(let i=1;i<=n;i++)line.push(skin(i/n,1))
    return line
  }
  const lines=rows.map(contour)
  const count=lines[0].length
  mesh(parent,patch(count-1,rows.length-1,(u,v,i,j)=>lines[j][i]),mat)
  if(end===1){
    mesh(parent,patch(1,rows.length-1,(u,v,i,j)=>{
      const [x,y,z]=lines[j][i?0:count-1]
      return [x,y,z,4,x-origin]
    }),mat)
  }
  for(const side of [-1,1]){
    if(side<0?!first:!last)continue
    const line=[...(side<0?lines[0]:lines.at(-1))]
    // Follow the recess in the 747 main element. A flat closing rib here
    // would overlap the side of the nested tab with the flaps retracted.
    if(rear){
      const row=side<0?rear[0]:rear.at(-1)
      for(let i=1;i<rim.length-1;i++)line.push(lip(row,i))
    }
    const xyz=[],uv=[]
    for(const [x,y,z] of line){xyz.push(x,y,z);uv.push(4,x-origin)}
    const index=T.ShapeUtils.triangulateShape(line.map(([,y,z])=>new T.Vector2(y,z)),[]).flat()
    if(side<0)index.reverse()
    const rib=new T.BufferGeometry()
    rib.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    rib.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    rib.setIndex(index)
    rib.computeVertexNormals()
    mesh(parent,rib,mat)
  }
}

// Flexible strips bridge the two narrow joints in the A380 single-slot
// run. Tuck both edges into the painted shells and leave the Fowler slot clear.
function seal(parent,mat,wing,section,right){
  for(const sign of [-1,1]){
    mesh(parent,patch(6,1,(u,v)=>{
      const x=right-.006+v*.035
      const [,y,z]=section(wing,x,mix(start,1,u),sign)
      const h=(section(wing,x,start,1)[1]-section(wing,x,start,-1)[1])*.5
      return [x,y-sign*(h*.051*(1-u)**7+.004),z,4,x-right]
    },sign<0),mat)
  }
}

// The forebody is fixed to the wing. The aft shell rides with the carriage.
// Round over the opposing edges and leave a dark gasket between the skins.
function shroud(parent,m,row,moving){
  const size=Math.min(1.1,.56+row.h*.99)
  const profile=moving?
    [[.006,0],[.006,.232],[.018,.294],[.052,.309],[.77,.307],[1.72,.255],[2.46,.166],[2.88,.076],[2.99,0]]:
    [[-2.69,.014],[-2.23,.159],[-1.14,.292],[-.201,.317],[-.055,.311],[-.024,.296],[-.012,.232],[-.012,0]]
  const pod=lathe(profile,16)
  pod.scale(.85*size,1.08*size,size)
  pod.rotateX(.061)
  pod.translate(row.x,row.y-row.h-.173*size,row.z)
  mesh(parent,pod,m.pylon)
}

export function trailingEdges(half,m,wing,section,bend,wide=false){
  const mat=flapFinish(m),runs=[],supports=[]
  const inner=airbus[0].ends
  const limits=wide?[inner[0],inner.at(-1)].map(x=>profile(wing,section,x,start,true,false)):null
  const edge=(x,u,aileron)=>{
    const row=profile(wing,section,x,u,wide,aileron)
    if(wide&&x<=inner.at(-1))row.limits=limits
    return row
  }
  for(const panel of wide?airbus:boeing){
    const {ends,name,tab,aileron}=panel
    for(let i=1;i<ends.length;i++){
      const left=ends[i-1],right=ends[i]
      const xs=[left,...wing.map(s=>s[0]).filter(x=>x>left&&x<right),right]
      const rows=xs.map(x=>edge(x,start,aileron))
      const main=group(half)
      main.name=name+(aileron?'':' flap')
      main.matrixAutoUpdate=false
      cove(half,mat,rows)
      const aft=tab?group(half):null
      const rear=tab?xs.map(x=>edge(x,tabStart,false)):null
      shell(main,mat,wing,section,rows,start,tab?tabStart:1,ends[0],i===1,i===ends.length-1,rear)
      if(panel.seal&&i===ends.length-1)seal(main,mat,wing,section,right)
      if(tab){
        aft.name='Inboard aft flap'
        aft.matrixAutoUpdate=false
        cove(main,mat,rear)
        shell(aft,mat,wing,section,rear,tabStart,1,ends[0],i===1,i===ends.length-1)
        weld(aft)
      }
      const lo=rows[0],hi=rows.at(-1),startTab=rear?.[0],endTab=rear?.at(-1)
      function place(amount,roll){
        if(aileron){
          pose(main,lo,hi,roll,0,0)
          return
        }
        const angle=amount*30*rad
        // Fowler extension builds before most of the downward rotation.
        // The 747's narrow tab also rotates relative to its main panel.
        const stroke=amount*(1.77-.77*amount)
        const tabAngle=tab?angle*(.19+.128*amount):0
        pose(main,lo,hi,angle-tabAngle,amount,stroke)
        if(tab)pose(aft,startTab,endTab,tabAngle,amount,amount*amount,main)
      }
      for(const x of panel.supports||[]){
        if(x<=left||x>=right)continue
        const row=edge(x,start,false)
        shroud(half,m,row,false)
        shroud(main,m,row,true)
        supports.push({main,aft,place,row,tab:tab?edge(x,tabStart,false):null})
      }
      weld(main)
      runs.push(place)
    }
  }
  const linkage=flapTracks(half,supports,bend,wide)
  let lastAmount,lastRoll
  return (a,side,load)=>{
    const amount=T.MathUtils.clamp(a.flaps/30,0,1)
    const roll=-side*a.system.aileron*.31
    if(amount!==lastAmount||roll!==lastRoll){
      for(const place of runs)place(amount,roll)
      lastAmount=amount;lastRoll=roll
    }
    linkage(amount,load)
  }
}
