// Street meshes store (signed lateral offset, station) in metres. A patch
// belongs to one lane, not the camera or the direction of a passing car.
// Keep the integer hash below the exact range of a GLSL highp float. The
// same survey drives braking, wheel noise, spray and the asphalt shader.
import {roadCover,raining} from './weather.js'
import {atJunction} from './districts.js'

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
