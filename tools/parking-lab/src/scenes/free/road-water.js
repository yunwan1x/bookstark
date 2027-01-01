// Street meshes store (signed lateral offset, station) in metres. A patch
// belongs to one lane, not the camera or the direction of a passing car.
// Keep the integer hash below the exact range of a GLSL highp float. The
// same survey drives braking, wheel noise, spray and the asphalt shader.
import {roadCover,raining} from './weather.js'
import {atJunction} from './districts.js'
import {axleStation,axleTrack} from '../../physics/footprint.js'

function hollow(width,s,x,storm){
  const lane=Math.floor(x/width),cell=Math.floor(s/43)
  const key=cell*37+lane*81+Math.floor(width*16+.5)*19
  const k=key-257*Math.floor(key/257)
  const a=(k*k*29+131*k+137)%257
  const b=(a*73+19)%257
  const c=(a*113+57)%257
  const along=(s-cell*43-(6+a*.12))/(1.16+b*.008)/(storm?1.78:1)
  if(Math.abs(along)>=1)return 0
  const side=b<128?-1:1
  const lateral=(x-(lane+.5)*width-side*(.62+c*.00145)+along*(b-128)*.0016)/(.38+.00147*c)
  const shore=.189*Math.sin(7*along+k)+.072*Math.sin(c+19*along)
  const r=along*along+(lateral/(storm?1.58:1)+shore)**2
  if(r>=1)return 0
  const w=Math.min(1,(1-r)/.73)
  return w*w*(3-2*w)
}

export function waterAt(road,s,offset,weather){
  if((!raining(weather)&&weather!=='wet')||!road||road.kind==='garage'||road.oneWay||
    road.custom||road.id==='yard'||!Number.isFinite(s)||!Number.isFinite(offset)||
    s<(road.startTrim||0)||s>road.length-(road.endTrim||0)||Math.abs(offset)>road.width*.5||
    atJunction(road,s)||roadCover(road.id,s)>0)return 0
  const width=road.kind==='highway'?4.27:road.width/(2*(road.lanes||1))
  if(!(width>=2.6))return 0
  return hollow(width,s,offset,weather==='storm')*(weather==='wet'?.55:1)
}

export function roadWater(info,weather){
  if(!info||weather==='clear')return 0
  const {road,s,offset}=info
  return Math.max(waterAt(road,s,offset-.8,weather),waterAt(road,s,offset+.8,weather))
}

// FL, FR, then successive pairs towards the tail. A live vehicle may
// have moved since the centre survey, or span two different road chords.
// Route-only traffic can also provide just a station and its tangent.
export function wheelWater(net,p,car,info,weather,trail=0,forces){
  const world=net?.nearest
  const a=(p.yaw||0)-(world?0:info?.yaw||0),sn=Math.sin(a),cs=Math.cos(a)
  const grade=p.gradeAngle||0,bank=p.bankAngle||0
  const sg=Math.sin(grade),cg=Math.cos(grade),sb=Math.sin(bank),cb=Math.cos(bank)
  function depth(x,z){
    // YXZ, matching groundPose and the hub transforms on a crossfall.
    const side=x*cb,ahead=z*cg-x*sg*sb
    const dx=side*cs+ahead*sn,ds=ahead*cs-side*sn
    if(!world)return waterAt(info?.road,info?.s+ds,info?.offset+dx,weather)
    const q=net.nearest(p.x+dx,p.z-ds,(p.y||0)+z*sg+x*sb*cg)
    return q?waterAt(q.road,q.s,q.offset,weather):0
  }
  function sample(x,z){
    const now=depth(x,z)
    // Only spray lingers behind the tyre. Use signed distances in R.
    if(now>.92||Math.abs(trail)<.25)return now
    return Math.max(now,.67*depth(x,z-trail),.28*depth(x,z-2*trail))
  }
  const levels=[],rows=car.axles?.length??2
  for(let i=0;i<rows;i++){
    const z=axleStation(car,i),half=axleTrack(car,i)*.5
    const twin=car.heavy&&i>=car.steering
    for(let j=0;j<2;j++){
      // A suspended wheel cannot throw water or generate impact noise.
      if(forces?.[2*i+j]<=0){levels.push(0);continue}
      const x=j?half:-half
      levels.push(twin?(sample(x-.153,z)+sample(x+.153,z))*.5:sample(x,z))
    }
  }
  return levels
}

// Keep hollow() in sync with this evaluation. Only asphalt inside a
// surveyed two-way lane receives a pool; junctions use world-space UVs.
// Pigment and aggregate in the road scan break up the water's perimeter.
export const standingWater=`
float standingWater(vec2 m,float width,float grit,float storm){
  if(width<2.6||abs(m.x)>width*2.)return 0.;
  float lane=floor(m.x/width);
  float cell=floor(m.y/43.);
  float k=mod(cell*37.+lane*81.+floor(width*16.+.5)*19.,257.);
  float a=mod(k*k*29.+131.*k+137.,257.);
  float b=mod(a*73.+19.,257.);
  float c=mod(a*113.+57.,257.);
  float along=(m.y-cell*43.-(6.+a*.12))/(1.16+b*.008)/(1.+.78*storm);
  if(abs(along)>1.25)return 0.;
  float side=b<128.?-1.:1.;
  float lateral=(m.x-(lane+.5)*width-side*(.62+c*.00145)+along*(b-128.)*.0016)/(.38+.00147*c);
  float shore=.189*sin(7.*along+k)+.072*sin(c+19.*along);
  lateral=lateral/(1.+.58*storm)+shore;
  float r=along*along+lateral*lateral;
  return 1.-smoothstep(.27,1.,r+grit*(.5+min(r,1.)));
}`
