// A continuous grading envelope connects Beihai Road, the first residential row and the inner yard.
const xs=[434,445,456,792,804,816], zs=[-128,-110,-92,-47,-36.5,-26];
export function runyuanRise(x,z) {
  if(x<=434||x>=816||z<=-128||z>=-26)return 0;
  return 1.56*Math.min(1,(x-434)/22,(816-x)/24)*Math.min(1,(-26-z)/21,(z+128)/36);
}
export function nearGrade(points) {
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;
  for(const [x,z] of points){west=Math.min(x,west);east=Math.max(x,east);north=Math.min(z,north);south=Math.max(z,south);}
  return east>434&&west<816&&south>-128&&north<-26;
}
export function splitGrade(polygons,clip){
  const result=[];
  for(const polygon of polygons){
    if(!nearGrade(polygon)){result.push(polygon);continue;}
    let pieces=[polygon];
    for(const [axis,cuts] of [[0,xs],[1,zs]])for(const cut of cuts)pieces=pieces.flatMap(poly=>{
      if(!poly.some(p=>p[axis]<cut-1e-6)||!poly.some(p=>p[axis]>cut+1e-6))return [poly];
      return clip(poly,p=>p[axis]-cut);
    });
    result.push(...pieces);
  }
  return result;
}
