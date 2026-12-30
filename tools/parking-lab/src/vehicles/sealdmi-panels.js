// Normalised longitudinal stations of the 2023 DM-i. The mesh and the
// paint shader must start each door cut on exactly the same shoulder.
export const dmiStations=[
  [-.5,.805,.457],[-.492,.873,.487],[-.47,.944,.522],[-.447,.977,.545],
  [-.422,.991,.557],[-.39,.997,.568],[-.34,1,.58],[-.3,1,.585],
  [-.238,.998,.59],[-.214,.997,.593],[-.168,.995,.6],[-.097,.994,.61],
  [.036,.993,.631],[.155,.995,.65],[.265,1,.665],[.342,1,.668],
  [.406,.992,.664],[.438,.976,.652],[.457,.958,.647],[.476,.931,.643],[.49,.897,.636],[.5,.805,.626]
]
export function dmiProfile(t,ax,h){
  for(let j=1;j<dmiStations.length;j++){
    const a=dmiStations[j-1],b=dmiStations[j]
    if(t>b[0]+1e-6)continue
    const left=dmiStations[j-2]||a,right=dmiStations[j+1]||b
    const span=b[0]-a[0],f=(t-a[0])/span
    const value=k=>{
      const slope=(q,p)=>(p[k]-q[k])/(p[0]-q[0])
      const mid=(a,b)=>a*b<=0?0:2*a*b/(a+b)
      const delta=slope(a,b)
      const m=left===a?delta:mid(slope(left,a),delta)
      const n=right===b?delta:mid(delta,slope(b,right))
      return a[k]+span*f*(delta+(1-f)*((m-delta)*(1-f)-(n-delta)*f))
    }
    return [value(1)*ax,value(2)*h]
  }
}

export const dmiShutHalf=.00255
const shoulder=z=>[z,dmiProfile(z,1,1)[1]]
export const dmiShuts=[
  [shoulder(-.208),[-.21,.58],[-.211,.545],[-.211,.459],[-.210,.273],[-.209,.141]],
  [shoulder(.021),[.018,.61],[.017,.569],[.017,.492],[.017,.389],[.018,.245],[.019,.14]],
  [shoulder(.252),[.259,.656],[.259,.64],[.257,.628],[.251,.596],[.233,.526],[.211,.433],
    [.196,.359],[.182,.277],[.171,.213],[.161,.152]]
]

// Start with the first segment and add the change in slope below each
// subsequent knot. This is the same polyline without a search per pixel.
function section(path){
  const [start,top]=path[0]
  let z=String(start),slope=0
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i]
    const next=(u-a)/(v-b),delta=slope-next
    const drop=i===1?'('+b+'-pos.y)':'max(0.,'+b+'-pos.y)'
    if(delta)z+='+('+delta.toFixed(9)+')*'+drop
    slope=next
  }
  return 'vec3('+z+','+path.at(-1)[1]+','+top+')'
}

export const dmiShutGLSL=`
// Integrate across the paint as well as the narrow strip. In a driving
// view a 5.1 mm joint can fit between adjacent sample centres for many
// rows. The integral stays bounded by the projected width of the joint.
float shutCoverage(vec3 pos){
  vec3 cut=pos.z<-.10?${section(dmiShuts[0])}:
           pos.z<.10?${section(dmiShuts[1])}:${section(dmiShuts[2])};
  float centre=cut.x*dimensions.z;
  float gap=local.z-centre;
  float pixel=max(.0001,fwidth(gap));
  // z(y) is in metres. dz/dy converts the perpendicular half width into
  // the longitudinal width used by gap, including on the curved rear cut.
  vec2 dy=vec2(dFdx(local.y),dFdy(local.y));
  vec2 dz=vec2(dFdx(centre),dFdy(centre));
  float radius=${dmiShutHalf}*sqrt(1.+dot(dz,dz)/max(1e-10,dot(dy,dy)));
  bool door=abs(pos.x)>.4&&pos.y>=cut.y&&pos.y<=cut.z&&abs(pos.z-cut.x)<.025;
  return door?clamp(.5*pixel+radius-abs(gap),0.,min(pixel,2.*radius))/pixel:0.;
}`
