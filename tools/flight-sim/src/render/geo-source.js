// Web Mercator XYZ. EOX WMTS names its row before its column.
export const rad=Math.PI/180
export function tileXY(lat,lon,z){
  const n=2**z,u=(lon+180)/360
  const phi=Math.max(-85.05112878,Math.min(85.05112878,lat))*rad
  return [(u-Math.floor(u))*n,
    Math.max(0,Math.min(n*(1-Number.EPSILON),(1-Math.asinh(Math.tan(phi))/Math.PI)*n/2))]
}
export function sourceURL(kind,z,x,y){
  return kind==='dem'
    ? 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+z+'/'+x+'/'+y+'.png'
    : 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/'+z+'/'+y+'/'+x+'.jpg'
}
