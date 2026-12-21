import * as T from 'three'
import {elevation,centreAtDepth} from './highway-sim.js'
import {underpassDistance,blockLength,nearestStructure} from './highway-route.js'
import {fields,village} from './highway-village.js'
import {sequence} from './highway-scenery-materials.js'

const {sin,cos,PI}=Math
const mix=(a,b,t)=>a+(b-a)*t
function hash(i){
  let h=Math.imul(i,374761393)
  h=Math.imul(h^(h>>>13),1274126177)
  return ((h^(h>>>16))>>>0)/4294967295
}
function noise(t,seed){
  const i=Math.floor(t),a=t-i
  return mix(hash(i+seed),hash(i+seed+1),a*a*(3-2*a))
}
const tint=(color,v)=>[color[0]*v,color[1]*v,color[2]*v]
function shift(p,x,y,z){
  const v=[p[0]+x,p[1]+y,p[2]+z]
  v.base=p.base
  return v
}

// The footprint, elevation and azimuth of each bough are fixed in road
// coordinates. There is no camera-facing rotation when looking in a mirror.
export function crown(batch,p,r,h,tile,angle,color,n){
  const near=batch.near
  for(let i=0;i<n;i++){
    batch.near=near||tile===7||tile===11||i>0
    const a=angle+i*PI/n,x=cos(a)*r,z=sin(a)*r
    const lean=tile===7||tile===11?.09:tile%8>=4||tile>=10?.14:.008
    const dx=z*lean,dz=-x*lean
    const flip=(a%2>1),w=.245,hv=.244
    const uv=[tile%4*.25+.0025+(flip?w:0),(3-Math.floor(tile/4)+.011)/4,flip?-w:w,hv]
    batch.quad(shift(p,-x-dx,-h/2,-z-dz),shift(p,x-dx,-h/2,z-dz),
      shift(p,x+dx,h/2,z+dz),shift(p,-x+dx,h/2,-z+dz),color,uv)
  }
  batch.near=near
}
const treePalette=[[1.16,1.06,.99],[.80,.80,.72],[.72,.83,1.11],[1.31,1.16,.94],[.9,1.,.94]]
function tree({foliage,stone},p,height,slender,rnd){
  const color=treePalette[Math.floor(rnd()*treePalette.length)]
  const fork=shift(p,.25-rnd()*.5,height*(.19+rnd()*.13),.14-rnd()*.28)
  const r=height*(slender?.409:.396+rnd()*.139)
  const theta=rnd()*2*PI
  stone.near=true
  stone.rod(shift(p,0,-.4,0),fork,height*.019,0x57493d,6,height*.011)
  stone.rod(fork,shift(fork,.04,height*.51,.04),height*.012,0x514935,5,height*.003)
  // Use one complete tree for the distant silhouette, then surround the
  // solid trunk with staggered sprays, each rooted on its own tapered limb.
  const type=hash(Math.round(p[0]*39+p[2]*2))
  const shape=slender?(type<.19?1:9):type<.18?8:type<.39?3:type<.70?2:0
  crown(foliage,shift(p,0,height*.485,0),r*(shape===8?1.29:1.076),height*1.024,shape,theta,color,2)
  for(let j=0;j<5;j++){
    const a=theta+j*2.4+rnd()*.74,d=j===4?.045:r*(.39+rnd()*.40)
    const b=j===4?.66:.25+j*.045+rnd()*.09
    const branch=shift(p,d*cos(a),height*b,d*sin(a))
    if(j<4)stone.rod(fork,shift(branch,0,.08*height,0),height*.008,0x4b4035,3,height*.002)
    foliage.near=j===1||j===2||j===3
    const h=height*(slender?.37:j===4?.37:.29+rnd()*.135)
    const wood=slender&&j%2===0?5:shape===8?6:4
    crown(foliage,shift(branch,0,h*.43,0),r*(.61+rnd()*.26),h,wood,
      a+PI*.5,tint(color,.62+rnd()*.41),2)
    if(j<4){
      foliage.near=true
      // Branch tips reach beyond the broad inner crown. The two clusters
      // are at different heights, offsets and azimuths on the same limb.
      for(const k of [-1,1]){
        const tip=a+k*.56,h1=h*(k>0?.72:.53)
        const centre=shift(branch,h*.264*cos(tip),h*(k>0?.52:.34),h*.264*sin(tip))
        crown(foliage,centre,h1*.68,h1,slender?15:12+j%2,tip+PI*.4,
          tint(color,.715+.21*hash(j+Math.floor(a*35))),2)
      }
    }
  }
  foliage.near=stone.near=false
}

// Rolling, independently seeded embankments. Both adjoining sections evaluate
// the same cross-section at their common station, without stitched skirts.
function bridgeDistance(s,d,side){
  return underpassDistance(s,(16.475+d)*side-7.125)
}
// Expose varying intervals of bedrock along the mountain side. Both
// ends of each cut blend into undisturbed terrain before a bridge.
export function cutting(s,side){
  const section=Math.floor(s/blockLength),offset=s-section*blockLength
  const id=section*11+side*241
  const mid=(side>0?211:695)+Math.round((hash(id)-.5)*5)*18
  const dist=Math.abs(offset-mid)
  if(bridgeDistance(s,13,side)<26)return 0
  return (1-T.MathUtils.smoothstep(dist,42,114))*(.78+.36*hash(id+72))*T.MathUtils.smoothstep(bridgeDistance(s,13,side),26,78)
}
const anchored=(s,side)=>(Math.floor(s/blockLength)+(side<0?1:0))%3!==1
function slope(s,d,side){
  const seed=side===1?129:704
  const bank=4.6*noise(s/164,seed)-1.7
  const cuts=Math.max(0,noise(s/292,seed+22)-.38)
  const gully=-.48*Math.exp(-((d-2)**2)/2)
  const y=.056+gully+Math.min(1,d/12)*bank+Math.max(0,d-5)*(
    .025+cuts*(.4+.48*noise((s+.57*d)/93,seed+28))+.3*noise((s-d*.2)/147,seed+81)
    +(.09*noise(s/19+d/38,seed+50)+.04*noise(s/7+d/13,seed+135))
      *Math.min(1,19/Math.max(1,d)))
  // Planted approaches meet both abutments. Keep the space under the
  // spans free of branches, including the segment before the bridge.
  const edge=Math.max(0,bridgeDistance(s,d,side)-8)
  // Taper the outer skirt below the next mountain instead of exposing
  // the last strip of a culled section against the sky.
  const distant=d*(.19+.24*noise(s/180+d/119,seed+38)+.067*noise(s/52-d/87,seed+16))
    +T.MathUtils.smoothstep(d,112,164)*((noise(s/20+d/55,seed+89)-.5)*6.4
      +(noise(s/46-d/63,seed+45)-.5)*14.6)
  const relief=mix(y,distant,T.MathUtils.smoothstep(d,92,187))
  const apron=Math.min(100,relief)*(1-T.MathUtils.smoothstep(d,128,442))-38*T.MathUtils.smoothstep(d,317,514)
  const cut=cutting(s,side)
  const top=Math.max(0,Math.min(10,d-4))
  const face=cut*top*(1.28+.145*noise(s/50,side*19))
    +Math.min(1,top/3)*(.96*noise(s/12+d/6,side*21)-.4)
    -.19*Math.max(0,d-20)
  const fill=Math.max(apron,Math.min(7.69,(d-14)*.59)-edge*.61)
  const bare=d>4&&cut>.001?mix(fill,Math.max(fill,face),Math.min(1,cut*5)):fill
  const valley=fields(s,side)*T.MathUtils.smoothstep(d,2,11)*(1-T.MathUtils.smoothstep(d,124,226))
  const contour=T.MathUtils.smoothstep(d,24,38)*(
    1.11*sin(s*.061+d*.026+side)+.55*sin(s*.098-d*.068)
    +.59*(noise(s/18+d/47,seed+51)-.5))
  const terrace=-2.52+1.14*noise(s/121,seed)+.021*d+Math.max(0,d-30)*.074
    +.74*T.MathUtils.smoothstep(d,27,33)+.32*noise(s/53+d/18,seed+35)+contour
  const ground=mix(bare,terrace,valley)
  if(edge>=21||d>126)return ground
  // Clear an approach all the way to the cut ends. The highway below may
  // slope while the local bridge has a flat deck at the crossing station.
  const level=7.45+elevation(nearestStructure(s).bridge)-elevation(s)
  const surface=d<22?Math.min(ground,3.7):level
  return mix(ground,surface,(1-T.MathUtils.smoothstep(edge,5,21))*(1-T.MathUtils.smoothstep(d,95,126)))
}

function landform(batch,at,start,span,side,rnd){
  // The two approaches reach 102 m from the median, 85.525 m beyond the
  // shoulder. Keep a vertex row inside the level zone beyond both ends. An
  // interpolation from 65 m straight into the hill would bury crossing cars.
  const rows=[0,1,2,4,7,10,14,19,26,39,65,92,174,252,370,530]
  const point=(s,d,y)=>at(s,side)(9.35+d,y)
  const grid=[]
  let prev=[]
  for(let s=start;s<=start+span;s+=6){
    const row=[]
    for(const [i,d] of rows.entries()){
      const y=slope(s,d,side)
      const dry=sin(s*.051+d*.43)+sin(s*.132-d*.045)+rnd()
      const color=d>62?[.91,1.02,1.2]:d>18?[.82,.95,.97]:dry>1?[1.09,.87,.72]:[.77,.89,.81]
      const a=batch.vertex(point(s,d,y),tint(color,.61+.52*hash(s*71+i)),side*d/7.5,(s-start+(start%2160+2160)%2160)/7.5)
      if(i&&prev.length)batch.face(prev[i-1],prev[i],a,row[i-1])
      const coverage=cutting(s,side)*T.MathUtils.smoothstep(d,2.4,6.5)*(1-T.MathUtils.smoothstep(d,12,19))
      // The sign selects the beam contact pattern on a reinforced slope.
      // The magnitude still gives the coverage of bare rock.
      batch.exposure.push(anchored(s,side)?-coverage:coverage,y,fields(s,side))
      row.push(a)
    }
    grid.push(row)
    prev=row
  }
  // Sample the exact terrain triangles under each plant. Interpolating
  // the analytic hill function instead leaves gaps over a cut or a gully.
  return (s,d,dy=0)=>{
    const col=rows.findIndex(limit=>limit>d)-1
    const row=Math.min(grid.length-2,Math.floor((s-start)/6))
    const u=(d-rows[col])/(rows[col+1]-rows[col]),v=(s-start)/6-row
    const a=3*grid[row][col],b=3*(u>v?grid[row][col+1]:grid[row+1][col]),c=3*grid[row+1][col+1]
    const vertices=batch.xyz
    const value=j=>(1-Math.max(u,v))*vertices[a+j]+Math.abs(u-v)*vertices[b+j]+Math.min(u,v)*vertices[c+j]
    const ground=[value(0),value(1)+dy,value(2)]
    ground.base=at(s,side)(0)[1]
    return ground
  }
}

// Lattice towers follow the left ridge. Each span owns the cable between
// its two independently positioned saddles. Close and distant supports join
// at the same physical station even across the floating origin.
function powerLine({steel},at,start,span){
  const side=-1
  function mast(s){
    const d=29+noise(s/360,37)*26
    if(bridgeDistance(s,d,side)<11)s+=23
    const y=slope(s,d,side)
    const f=at(s,side)
    return (x,h,z=0)=>f(9.35+d+x,y+h,z)
  }
  const tower=0x737f82,dark=0x929d9f
  const point=mast(start+60),next=mast(start+60+span)
  const levels=[[-2,3.45],[5,2.41],[12,1.51],[18,.75],[22,.76],[26,.62],[30,.095]]
  for(let i=1;i<levels.length;i++){
    const [base,r]=levels[i-1],[top,v]=levels[i]
    for(const x of [-1,1])for(const z of [-1,1]){
      steel.rod(point(x*r,base,z*r),point(x*v,top,z*v),.117,tower,4,.083)
      steel.rod(point(x*r,base,z*r),point(-x*v,top,z*v),.064,tower,3)
      steel.rod(point(x*r,base,z*r),point(x*v,top,-z*v),.064,tower,3)
    }
  }
  for(const [h,r] of [[21,6.25],[26,4.6]])for(const side of [-1,1]){
    const x=r*side
    steel.rod(point(0,h),point(x,h),.131,tower,4)
    steel.rod(point(0,h-2.2),point(x,h),.098,tower,4)
    steel.rod(point(x,h),point(x,h-1.34),.122,0x405e61,5)
    const a=new T.Vector3(...point(x,h-1.34)),b=new T.Vector3(...next(x,h-1.34))
    let from=a.toArray()
    for(let k=1;k<=9;k++){
      const t=k/9,to=a.clone().lerp(b,t).toArray()
      to[1]-=15*t*(1-t)
      steel.rod(from,to,.044,dark,3)
      from=to
    }
  }
}

// Irregular ledges over the unreinforced cuts. The outermost faces share
// the toe and crest of the underlying terrain. Ground-clinging tufts grow
// from their own station on each ledge and break up its silhouette.
function ledges({land,foliage},at,place,s,side){
  const close=land.near
  land.near=foliage.near=true
  let prior
  for(let k=0;k<=4;k++){
    const t=s+k*1.5
    const frame=at(t,side),row=[]
    const top=cutting(t,side)
    const along=(t%2160+2160)%2160
    const q=along===0&&k?2160:along
    for(let j=0;j<=10;j++){
      const r=hash(t*67+j*17)
      const broken=j>0&&j<10
      const d=4+j+(broken?.61*(r-.5):0)
      const lift=broken?(.05+.47*noise(t/7+j*.189,302)+.46*hash(t*83-j*31))*(j%3===0?.194:1)*top:-.095
      const p=place(t,d,lift)
      const y=p[1]-frame(9.35)[1]
      const shade=j%3===0?.537+.206*r:.63+.31*r
      const index=land.vertex(p,tint([.96,.91,.84],shade),d*side/7.5,q/7.5)
      land.exposure.push(top,y,0)
      if(j&&prior)land.face(prior[j-1],prior[j],index,row[j-1])
      row.push(index)
      if(k<4&&broken&&r>(j===1?.37:j>=8?.78:.95)){
        const h=.48+hash(t*91-j*37)*(j===1?1.06:1.72)
        const kind=j===1?11:j===9?10:r<.972?6:14
        crown(foliage,shift(p,0,.29*h,0),h*.886,h*1.22,kind,
          t*2.57,tint([.76,.82,.68],.53+.33*noise(t/12,j)),2)
      }
    }
    prior=row
  }
  land.near=close
  foliage.near=false
}

// Recessed drain and continuous concrete end beams following the terrain.
// The lower channels are culled at distance. The large rock faces remain.
function works(batches,at,place,start,span,side){
  const {stone}=batches
  stone.near=true
  for(let s=start;s<start+span;s+=6){
    const a=at(s,side),b=at(s+6,side)
    const rim=(d,h,e,k,c)=>stone.quad(a(9.35+d,h),a(9.35+e,k),b(9.35+e,k),b(9.35+d,h),c)
    rim(.88,.048,1.13,.025,0xb8b39f)
    rim(1.13,.025,1.63,-.074,0x69665c)
    rim(1.63,-.074,2.24,-.074,0x373a35)
    rim(2.24,-.074,2.66,.021,0x767769)
    rim(2.66,.021,2.84,.046,0x999584)
    const mound=Math.min(cutting(s,side),cutting(s+6,side))
    if(mound<.35)continue
    // Anchored rows of concrete on every second approach. Each strip
    // lies on one triangulated terrain row, with a separate shaded face.
    const beam=(x,y)=>{
      const p=place(s,x,.279),q=place(s,y,.279),r=place(s+6,y,.279),t=place(s+6,x,.279)
      stone.quad(p,q,r,t,0xb3ab99)
      stone.quad(p,t,shift(t,0,-.321,0),shift(p,0,-.321,0),0x615f59)
    }
    beam(3.66,4.08)
    if(!anchored(s,side)){
      ledges(batches,at,place,s,side)
      continue
    }
    for(const [x,y] of [[7,7.22],[10,10.22],[13.78,14]])beam(x,y)
    for(const [x,y] of [[4,7],[7,10],[10,14]]){
      const a=place(s,x,.305),b=place(s,y,.305),c=place(s+.315,y,.305),d=place(s+.315,x,.305)
      stone.quad(a,b,c,d,0xa8a49b)
      stone.quad(b,a,shift(a,0,-.36,0),shift(b,0,-.36,0),0x787268)
      stone.quad(c,d,shift(d,0,-.36,0),shift(c,0,-.36,0),0x5c594f)
    }
  }
  stone.near=false
}

// A privet hedge has a dense, shadowed woody core. Sparse new growth
// reaches out from that volume into the view of both carriageways.
function hedge(land,at,start,span){
  let last
  for(let s=start;s<=start+span;s+=3){
    const p=at(s),row=[]
    const width=.118+noise(s/3,45)*.117
    const height=(1.08+noise(s/12,9)*.56)*(.235+.16*noise(s/3,4))
    const along=(s-start+(start%2160+2160)%2160)/7.5
    for(const [x,y] of [[-width*.63,.121],[-width,height*(.58+.51*hash(s))],[width,height],[width*.74,.121]]){
      const i=land.vertex(p(x-7.125,y),[.75,.91,.68],x/7.5,along)
      land.exposure.push(0,y,-1)
      const j=row.length
      if(last&&j&&underpassDistance(s-1.5,-7.125)>5)land.face(last[j-1],last[j],i,row[j-1])
      row.push(i)
    }
    last=row
  }
}

// Raised earth boundaries between paddies and a narrow catchwater. Their
// corners are sampled on the same terrain triangles as the neighbouring plot.
function paddies({stone,land,foliage},place,start,span,side,lots){
  stone.near=land.near=foliage.near=true
  function berm(s,d,x,y){
    const a=place(s,d,.168),b=place(x,y,.168)
    const tangent=x>s
    const extend=(s,d,h)=>place(tangent?s:s+.31,tangent?d+.37:d,h)
    const c=extend(x,y,.147),e=extend(s,d,.147)
    stone.quad(a,b,c,e,0x999443)
    stone.quad(place(s,d,-.061),place(x,y,-.061),b,a,0x564929)
    stone.quad(e,c,extend(x,y,-.061),extend(s,d,-.061),0x756231)
  }
  for(let s=start;s<start+span;s+=6){
    if(fields(s,side)<.52||fields(s+6,side)<.52)continue
    for(const d of [10,18.4,25.5,39,64]){
      if(d>26&&side>0)continue
      berm(s,d,s+6,d)
    }
    if(s%36===0)for(const [x,y] of [[10,14],[14,19],[19,26]])berm(s,x,s,y)
    stone.quad(place(s,9.19,.034),place(s,9.92,.034),place(s+6,9.92,.034),place(s+6,9.19,.034),0x657b77)
  }
  // In the upper fields the crop stands above the ground, broken up by
  // footpaths, yards and a harvesting lane. The tops and sides of the rows
  // follow the contours of the same triangles as the orchard behind them.
  const first=side>0?34:46
  let middle=first
  for(let i=0;i<17;i++){
    const key=74*side+i
    const plot=Math.floor((i+1)/4),border=i%4===3
    if(i)middle+=(border?4.37:2.85)+1.13*hash(key+313)
    const width=.68+.51*hash(key+910)
    const shade=.73+.28*hash(key)
    const color=tint(hash(plot+43*side)>.68?[1.17,1.08,.62]:[.928,.987,.74],shade)
    let prior
    const spacing=i<10?3:4.5
    const profiles=[]
    for(let t=start;t<=start+span;t+=spacing){
      const seed=Math.round(t*19)+key*437
      const s=t===start||t===start+span?t:t+spacing*.37*(hash(seed)-.5)
      // The rows follow the same contour but the edge of each plot turns
      // independently. A footpath crosses the slope at an angle.
      const drift=4.35*sin(s/25+side+.061*i)+1.96*cos(s/46+key*.117)
        +1.57*(noise(s/47,plot+78*side)-.5)+.47*noise(s/8,key+220)
      const d=middle+drift
      const path=Math.abs(((s+d*.52+7.1*sin(d/11)+72+34560)%144)-72)
      const fieldKey=Math.floor((s+d*.52)/72)+17*plot+side*571
      const headland=hash(fieldKey+643)>.57?4.15:2.56
      const gap=fields(s,side)<.69||lots.some(([x,y])=>Math.abs(s-x)<11&&Math.abs(d-y)<12)
        ||hash(fieldKey)<.14||path<headland||border&&noise(s/37,key+47)<.32||noise(s/4.5,key+173)<.082
      profiles.push({s,seed,d,fieldKey,path,gap})
    }
    for(const [n,{s,seed,d,fieldKey,path,gap}] of profiles.entries()){
      if(gap){prior=null;continue}
      const atEnd=profiles[n-1]?.gap||profiles[n+1]?.gap
      const end=atEnd?.58:.73+.27*T.MathUtils.smoothstep(path,3,10)
      const breadth=width*end*(.71+.45*noise(s/8,key+161))
      const h=(.54+.51*noise(s/15,key+521)+.46*hash(seed+21))*end
      const clump=tint(color,.68+.41*hash(fieldKey+52)+.14*noise(s/12,key))
      const row=[],along=(s-start+(start%2160+2160)%2160)/7.5
      for(const [fraction,rise,tone] of [[-.73,-.13,.36],[-1,.39,.61],[-.71,.81,.88],
        [-.24,1,1.1],[.36,.961,1.07],[.84,.72,.85],[1,.31,.71],[.76,-.12,.47]]){
        const x=breadth*fraction,y=h*rise+.12*end*(hash(seed+row.length*37)-.5)
        const j=row.length,index=land.vertex(place(s,d+x,y),tint(clump,tone),(d+x)*side/7.5,along)
        land.exposure.push(0,y,-2)
        if(prior&&j)land.face(prior[j-1],prior[j],index,row[j-1])
        row.push(index)
      }
      if(prior){
        land.plants.push([s-spacing*.5,side*d,h,1.86])
      }
      if(hash(seed+25)>.18||atEnd){
        const k=hash(seed+68),tall=atEnd&&k>.54
        const rise=tall?1.37+1.72*k:h*(.96+.48*k)
        const radius=tall?rise*.89:breadth*1.38
        crown(foliage,place(s,d-.49*breadth,tall?rise*.38:h*.705),radius,rise,
          hash(seed+614)>.59?6:10,PI*(.31+.39*hash(seed+314)),tint(clump,1.18),tall?2:1)
        if(tall)land.plants.push([s,side*d,rise,radius])
      }
      prior=row
    }
  }
  // Saplings and ragged field margins cover the sharp break in grade
  // between the last terrace and the forest. Use the ground under each
  // clump, even when it is on the downhill side of the neighbouring trunk.
  const margin=first+60
  for(let i=0;i<56;i++){
    const k=start+i+373*side
    const s=start+span*(i+hash(k+204))/56
    if(fields(s,side)<.59)continue
    const bank=margin+1.8+3.75*sin(s/26+side)+1.9*cos(s/8)
    const d=bank+4.61*hash(k-23)
    const h=(1.92+4.44*hash(k-610))*(.67+.51*noise(s/13,23))
    const tinting=tint(treePalette[i%5],.48+.34*hash(k+56))
    land.plants.push([s,side*d,h,h*.74])
    crown(foliage,place(s,d,h*.347),h*.99,h*1.23,i%5?6:10,k*1.372,tinting,2)
    if(i%4===1){
      const b=.75+1.99*hash(k+322)
      crown(foliage,place(s,d-4.9,b*.38),b*1.11,b,i%3?6:4,k*.853,tint(tinting,1.22),2)
    }
  }
  // A fringe of taller woodland softens the transition from the planted
  // plots to the steep forest floor at the far side of the valley.
  for(let i=0;i<45;i++){
    const s=start+span*(i+hash(i+75))/45
    if(fields(s,side)<.5)continue
    const d=133+58*hash(i+start),h=8+hash(i-start+14)*18
    crown(foliage,place(s,d,h*.336),h*.75,h*1.27,i%3===1?8:0,i*2.426,
      tint([.71,.803,.81],.56+.22*hash(i-541)),2)
  }
  // Vary the canopy height along the skyline, independently of fields.
  // Embed the bases in the mesh, including on the back slope.
  for(let i=0;i<12;i++){
    const k=start+636*side+i,s=start+span*(i+hash(k+51))/12
    const d=168+10*hash(k-137),h=7+7.5*hash(k+951)
    crown(foliage,place(s,d,h*.27),h*.82,h*1.17,i%3?8:0,side*PI*.25,
      tint([.71,.80,.81],.56+.21*hash(k-452)),1)
  }
  stone.near=land.near=foliage.near=false
}

export function landscape(batches,at,start,span){
  const {land,foliage}=batches
  const rnd=sequence(41735+start*179)
  land.plants=[]
  powerLine(batches,at,start,span)
  for(const side of [-1,1]){
    const place=landform(land,at,start,span,side,rnd)
    works(batches,at,place,start,span,side)
    const lots=[]
    village(batches,at,place,start,span,side,sequence(81391+start*193+side),
      (s,d,h)=>{
        land.plants.push([s,side*d,h,h*.48])
        if(h>3.5){
          const p=place(s,d)
          const kind=hash(Math.round(s*179+d))
          crown(foliage,shift(p,0,.417*h,0),h*.56,1.046*h,kind>.67?2:kind>.32?9:3,
            kind*2*PI,tint([.8,.85,.82],.64+kind*.33),2)
          crown(foliage,shift(p,.17,.537*h,.183),h*.32,h*.47,kind>.52?13:4,
            kind*3.1*PI,tint([.64,.82,.69],.64+kind*.28),1)
          const skirt=h*(.11+.23*hash(Math.round(s*113)))
          crown(foliage,place(s,d-.074*h,skirt*.326),skirt*1.38,skirt*1.4,
            kind>.32?6:10,kind*3.71*PI,tint([.57,.69,.53],.61+.39*kind),2)
        }else crown(foliage,place(s,d,h*.39),h*.96,h*1.1,h>1.68?10:6,s*.77,[.59,.72,.54],3)
      },lots)
    paddies(batches,place,start,span,side,lots)
    for(let i=0;i<109;i++){
      const s=start+(i+rnd())*(span/109),d=(i%2?.15:2.79)+rnd()*(i%2?.57:1.55)
      const h=.29+rnd()*.76
      // Keep both crossed sprays behind the kerb at 9.40 m, including
      // the tilt out of the plane of the first spray. Terrain starts at 9.35.
      const radius=h*(i%2?.61:.91)+h*rnd()*(i%2?.28:.6)
      const offset=Math.max(d,.127+radius*1.02)
      crown(foliage,place(s,offset,h*.35),radius,h,i%4===2?7:11,rnd()*PI,
        rnd()<.36?[1.09,.98,.88]:[.74,.87,.71],2)
      if(i%3===0&&cutting(s,side)<.35){
        const size=.83+rnd()*2.15
        land.plants.push([s,side*(d+3),size,size*.8])
        crown(foliage,place(s,d+3,size*.35),size*.91,size,i%2?6:10,rnd()*PI,treePalette[i%5],3)
      }
    }
    // Overlapping stands give the rolling landform an uneven skyline.
    for(let i=0;i<148;i++){
      const s=start+rnd()*span,d=16+rnd()**2*111
      if(bridgeDistance(s,d,side)<14)continue
      const field=fields(s,side)
      if(field>.46&&d<(side>0?98:119))continue
      const h=6+rnd()*13
      const color=tint(treePalette[i%5],.47+rnd()*.43)
      const conifers=noise(s/80+d/23,side*107+3)
      const tile=conifers<.27?(i%2?3:8):conifers>.77?9:rnd()<.66?2:0
      land.plants.push([s,side*d,h,h*.36])
      crown(foliage,place(s,d,h*.36),h*(tile===8?.698:.56),h*1.14,tile,rnd()*PI,color,2)
    }
    for(let i=0;i<32;i++){
      const s=start+(i+rnd())*span/32,d=4.8+rnd()*10.6
      if(fields(s,side)>.41||noise(s/63,side*17)<.22||bridgeDistance(s,d,side)<11||cutting(s,side)>.28)continue
      const h=5.3+rnd()*7.2
      land.plants.push([s,side*d,h,h*.42])
      tree(batches,place(s,d),h,noise(s/78,side*103)+.45*rnd()>1.08,rnd)
    }
    foliage.near=true
    for(let i=0;i<118;i++){
      const s=start+rnd()*span,d=5+rnd()*17
      if(fields(s,side)>.52&&i%6||bridgeDistance(s,d,side)<12||cutting(s,side)>.47&&d<14)continue
      const h=.71+rnd()*2.45
      land.plants.push([s,side*d,h,h*.74])
      crown(foliage,place(s,d,h*.39),h*.88,h*1.19,i%4?6:4,rnd()*PI,tint(treePalette[i%5],.49+rnd()*.39),2)
    }
    foliage.near=false
  }
  hedge(land,at,start,span)
  for(let i=0;i<120;i++){
    const s=start+1.5*i,h=1.08+noise(s/12,9)*.56
    if(underpassDistance(s,-7.125)<5.19)continue
    const p=at(s)(-7.125,.02+h*.45)
    const tile=noise(s/36,213)>.42?10:6
    const color=tint([.67,.88,.80],.62+rnd()*.51)
    crown(foliage,p,1.28,h,tile,PI/2+(rnd()-.5)*.47,color,1)
    crown(foliage,at(s+.63)(-7.12,.006+h*.429),1.15,h*.95,i%3?tile:6,PI/2+(rnd()-.5)*.71,tint(color,.78),1)
    foliage.near=true
    for(const dir of [-1,1]){
      const t=hash(i+dir*39+start)
      const root=at(s+.157+t*.71)(-7.125+dir*(.218+t*.111),.089+h*(.398+.105*t))
      crown(foliage,root,.76+.37*t,h*(.84+.17*t),t>.62?4:6,
        PI*.5+(t-.5)*.318,tint(color,.69+.213*t),1)
    }
    // Near shoots span the depth of the median to break up the outline at
    // grazing incidence and through the left window.
    for(let j=0;j<3;j++){
      const k=hash(Math.round(s*33)+j)
      const low=j===1
      const top=low?.255+.113*k:h*(.754+.179*k)
      const shoot=at(s+.48*j)(low?-6.746:-7.111+(j-1)*.21,top)
      if(low)crown(foliage,shoot,.67+.19*k,.243+.329*k,k>.34?10:6,
        PI*.5+(k-.5)*.35,tint(color,.61+.24*k),1)
      else crown(foliage,shoot,.26+.123*k,.426+.196*k,k>.257?14:12,PI*(.17+k*.79),tint(color,.84),1)
    }
    foliage.near=false
  }
}

// Terrain beyond the local mesh. The forested ridgelines occupy fixed
// stations in the valley. A lateral range on each bank, transverse spurs and
// a remote watershed give the windscreen and mirrors the same silhouettes.
// All but the watershed have parallax from the three-dimensional eye pose.
const interval=1620
function terrain(Batch,cell){
  const land=new Batch()
  function ribbon(count,point,levels=1){
    let prior
    for(let i=0;i<=count;i++){
      const next=[]
      for(let j=0;j<=levels;j++){
        const {p,c,u}=point(i,j/levels)
        const a=land.vertex(p,c,u,j/levels)
        next.push(a)
        if(prior&&j)land.face(prior[j-1],prior[j],a,next[j-1])
      }
      prior=next
    }
  }
  // An effectively infinite, high-altitude watershed always fills the view
  // along the river gap. A separate shader branch keeps it at infinity.
  ribbon(284,(i,v)=>{
    const a=2*PI*(i%284)/284,d=12130+374*sin(16*a)+v*471
    const high=2460+308*sin(7*a)-182*cos(3*a)+196*sin(13*a)-64*sin(41*a)
    return {p:[sin(a)*d,mix(-300,high,v),cos(a)*d],
      c:tint([.862,.953,1.13],.61+.19*cos(a*14)),u:1.51-i/284*5}
  })
  ribbon(230,(i,v)=>{
    const a=2*PI*(i%230)/230,d=9660+241*sin(15*a)+v*264
    const high=1690+375*sin(7*a+.83)+122*cos(3*a)+143*sin(13*a+.45)+52*sin(47*a)
    return {p:[sin(a)*d,mix(-300,high,v),cos(a)*d],
      c:tint([.926,.963,1.079],.89+.144*cos(a*28)),u:.17-i/230*7}
  })
  for(const side of [-1,1]){
    const k=side*381
    ribbon(270,(i,v)=>{
      const id=i-135-cell*30
      const z=i*54-interval*4.5
      const r=835+361*noise(id/24,k)+165*noise(id/9,k+9)+163*v
      const y=275+305*noise(id/20,k+3)+137*noise(id/7,k+11)+53*noise(id/3,k+8)
      const light=.614+.21*noise(id/6,k+8)+.11*hash(id*k)
      return {p:[r*side,mix(-81,y,v),z+v*76*sin(id*.25)],
        c:tint([.86,.92,1.04],light),u:(i-135)*.031-(cell*30*.031%2)+side*.791}
    })
  }
  const firstSpur=land.levels.length
  for(let k=cell-4;k<=cell+4;k++){
    const where=(cell-k)*interval-372-257*hash(613+k)
    const height=661+733*hash(k+29)
    const seed=137*k,azimuth=(hash(k*29+96)-.5)*.43
    const origin=hash(k+3)*.98+.14
    const centre=centreAtDepth(cell*interval-where-188)
    // Each summit has an independent shoulder, setback and altitude. The
    // lower saddle is cut around the actual road rather than the eye axis.
    const shoulder=(hash(k+772)<.5?-1:1)*(630+759*hash(k+368))
    const crownWidth=307+376*hash(k+569)
    ribbon(112,(j,v)=>{
      const i=j*174/112,x=(i-87)*34
      const crest=Math.exp(-(((x-shoulder)/crownWidth)**2))
      const high=height*(.49+.46*crest+.34*noise(i/17,seed)+.23*noise(i/6,seed+110)+.084*noise(i/2,seed+23))
      // A spur curves out of the valley before reaching the ridge. A
      // straight ramp from the centre line gave all the nearest peaks
      // two long triangular slopes, even when the crest was irregular.
      const bank=seed+(x>0?507:-194)
      const run=Math.max(0,Math.abs(x)-126)
      const t=run/(927+431*hash(bank+39))
      const ridge=T.MathUtils.smoothstep(t,.125,1.12)
      const foot=283+204*hash(bank+77)
      const spur=Math.exp(-(((run-foot)/(123+135*hash(bank+3)))**2))
      const crestNoise=noise(i/3.1,bank+15)-.49
      const shoulderNoise=noise(i/1.8,bank+45)-.5
      const gap=T.MathUtils.smoothstep(run,0,260)*(.077+.038*crestNoise+spur*(.117+.137*hash(bank+5)))
        +ridge*(.801+.097*crestNoise+.068*shoulderNoise)
      const y=mix(-103,-38+(high+38)*gap,v)
      const z=where+azimuth*x+263*noise(i/17,211+seed)+112*noise(i/7,991+seed)
        +v*(133*noise(i/11,seed+67)-68)
      const light=.62+.147*noise(i/8,seed+1)+.107*noise(i/3,seed+62)
      return {p:[x+centre,y,z],c:tint([.85,.926,1.024],light),u:origin+(i-87)/57}
    },2)
  }
  land.levels.fill(1,firstSpur)
  return land.geometry(true)
}
export function mountains(Batch,texture,ridgeMap){
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map:texture,
    alphaTest:.38,alphaToCoverage:true})
  const origin={value:new T.Vector2()}
  mat.onBeforeCompile=shader=>{
    shader.uniforms.rangeMap={value:ridgeMap}
    shader.uniforms.distanceOrigin=origin
    // Compress *depth only* into the last part of the near camera frustum.
    // Normalised X/Y projection is unchanged. The cabin and mirror depth
    // buffers keep their existing near/far precision.
    shader.vertexShader='attribute float level; uniform vec2 distanceOrigin; varying float ridgeDistance,altitude;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        altitude=position.y;
        bool distant=length(position.xz)>9110.;
        if(distant)transformed.xz+=cameraPosition.xz;
        else {
          transformed.yz+=distanceOrigin;
          // A connector can look along a transverse mountain ribbon.
          // Taper the near, edge-on spurs into the side ridges so they
          // never project as a vertical wall in the middle of the sky.
          if(level>.5){
            float setback=abs(transformed.z);
            float broadside=setback/max(1.,length(transformed.xz));
            float visibility=smoothstep(.18,.57,broadside)*smoothstep(260.,1170.,setback);
            transformed.y=mix(-91.,transformed.y,visibility);
          }
        }
      `).replace('#include <project_vertex>',`
        #include <project_vertex>
        float radius=length(mvPosition.xyz);
        ridgeDistance=radius;
        float sceneRange=508.+574.*(1.-exp(-radius*.00032));
        mvPosition.xyz*=sceneRange/max(.01,radius);
        gl_Position=projectionMatrix*mvPosition;
      `).replace('#include <fog_vertex>',`
        #include <fog_vertex>
        #ifdef USE_FOG
          vFogDepth=373.+min(725.,radius*.143);
          if(distant)vFogDepth=radius>10900.?1010.:789.;
        #endif
      `)
    shader.fragmentShader='uniform sampler2D rangeMap; varying float ridgeDistance,altitude;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 hills=texture2D(rangeMap,vMapUv);
      // Paint close slopes in metres of elevation. Tree rows must not
      // stretch along a steep summit or collapse along the valley floor.
      vec2 face=vec2(vMapUv.x*4.,altitude/315.);
      vec3 trees=texture2D(map,face+.37).rgb;
      vec3 groves=texture2D(map,face*vec2(2.,2.1)+.19).rgb;
      float nearby=1.-smoothstep(1370.,3770.,ridgeDistance);
      vec3 pigment=mix(hills.rgb,mix(trees,groves,.25),.196+.43*nearby);
      pigment*=1.+nearby*.36*clamp(3.*(trees.g-.13),-.44,.52);
      diffuseColor.rgb*=pigment+vec3(.003,.013,.033);
      // A treetop on the original horizon has a thread-thin connection
      // that disappears in the mip chain. Retain only supported silhouettes.
      float below=texture2D(rangeMap,vec2(vMapUv.x,max(.001,vMapUv.y-.024))).a;
      diffuseColor.a=hills.a*smoothstep(.22,.73,below);
      if(ridgeDistance<9110.)diffuseColor.a*=1.-smoothstep(4870.,6180.,ridgeDistance);
    `)
  }
  let cell=0
  const mesh=new T.Mesh(terrain(Batch,cell),mat)
  mesh.renderOrder=-2
  mesh.name='Mountain range'
  mesh.frustumCulled=false
  mesh.userData.travel=(y,z)=>{
    const next=Math.round(-z/interval)
    if(next!==cell){
      cell=next
      mesh.geometry.dispose()
      mesh.geometry=terrain(Batch,cell)
    }
    origin.value.set(-y,-z-cell*interval)
  }
  return mesh
}
