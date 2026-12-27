import {rad} from './regions.js'

// Spherical geodesics. Bearings are true degrees clockwise from north, lengths
// are metres on the reference sphere. The airport origin is the threshold.
export const earthRadius=6371000
export function inverse(lat1,lon1,lat2,lon2){
  const a=lat1*rad,b=lat2*rad,d=(lon2-lon1)*rad
  const east=Math.cos(b)*Math.sin(d)
  const north=Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(d)
  const up=Math.sin(a)*Math.sin(b)+Math.cos(a)*Math.cos(b)*Math.cos(d)
  return {distance:earthRadius*Math.atan2(Math.hypot(east,north),up),
    bearing:(Math.atan2(east,north)/rad+360)%360}
}

export function direct(lat,lon,bearing,distance){
  const a=lat*rad,b=bearing*rad,d=distance/earthRadius
  const north=Math.cos(b)*Math.sin(d),east=Math.sin(b)*Math.sin(d)
  const z=Math.sin(a)*Math.cos(d)+Math.cos(a)*north
  const x=Math.cos(a)*Math.cos(d)-Math.sin(a)*north
  return {lat:Math.atan2(z,Math.hypot(x,east))/rad,
    lon:((lon+Math.atan2(east,x)/rad+540)%360)-180}
}

export function geoToLocal(r,lat,lon){
  const {distance,bearing}=inverse(r.lat,r.lon,lat,lon)
  if(distance===0)return {x:0,s:r.threshold}
  const angle=(bearing-r.bearing)*rad
  return {x:distance*Math.sin(angle),s:r.threshold+distance*Math.cos(angle)}
}

export function localToGeo(r,x,s){
  const along=s-r.threshold
  if(x===0&&along===0)return {lat:r.lat,lon:r.lon}
  return direct(r.lat,r.lon,r.bearing+Math.atan2(x,along)/rad,Math.hypot(x,along))
}
