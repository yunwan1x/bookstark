import {MathUtils} from 'three'
import {coverAt} from './cloud-pass.js'

// Authored local shower, in metres. Rain reaching the aircraft is still
// governed by sim/rain.js. The following extinction is for a direct beam,
// not the Gaussian near-camera fog or a measured cloud liquid water path.
export const bottom=760,top=3960,rainExtinction=.0046
const sheetScale=14600,cellScale=4220,swellScale=3850,wispScale=875
const smooth=MathUtils.smoothstep
const baseLevel=1200,upperLevel=3120
const belowBase=180,aboveBase=230,belowTop=350,aboveTop=245
const minimumDepth=2*belowTop

// Match LINEAR + REPEAT at mip zero of the existing cubic, power-of-two
// RG8 cloudErosion texture. In particular, uvw=0 straddles two texels.
export function erosionAt({width:n,data},x,y,z,out={}){
  const u=x*n-.5,v=y*n-.5,w=z*n-.5
  const i=Math.floor(u),j=Math.floor(v),k=Math.floor(w),mask=n-1
  const fx=u-i,fy=v-j,fz=w-k
  let r=0,g=0
  for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++){
    const row=n*(((j+dy)&mask)+n*((k+dz)&mask))
    const a=2*(row+(i&mask)),b=2*(row+((i+1)&mask))
    const weight=(dy?fy:1-fy)*(dz?fz:1-fz)
    r+=weight*(data[a]*(1-fx)+data[b]*fx)
    g+=weight*(data[a+1]*(1-fx)+data[b+1]*fx)
  }
  out.r=r/255
  out.g=g/255
  return out
}

// The camera, lamps and airframe sample the same wind-relative metres as
// density() below. A missing 3-D image gives the smooth weather-only bank.
function sample(weather,x,z,h,erosion,pair,out){
  const sheet=coverAt(weather,x/sheetScale,z/sheetScale)
  const cell=coverAt(weather,x/cellScale+.035*sheet,z/cellScale+.035*sheet)
  const column=.68*sheet+.32*cell
  let warp=0,fray=0
  if(erosion){
    erosionAt(erosion,x/swellScale,h/swellScale,z/swellScale,pair)
    const offset=.21*(pair.r-.5)
    warp=pair.r-.5+.52*(pair.g-.5)
    erosionAt(erosion,z/wispScale+offset,x/wispScale+offset,h/wispScale+offset,pair)
    fray=pair.r-.5+.45*(pair.g-.5)
  }
  // Small wisps contribute mostly relief. Limit their influence on the
  // envelope so a passing filament cannot jerk the chase lens forward.
  const base=Math.max(bottom+belowBase,baseLevel-820*(column-.5)-245*warp-42*fray)
  const crest=Math.min(top-aboveTop,Math.max(base+minimumDepth,upperLevel+2350*(column-.5)+674*warp+88*fray))
  const cover=MathUtils.clamp(column+.24*warp+.056*fray,0,1)
  const shape=smooth(h-base,-belowBase,aboveBase)*(1-smooth(h-crest,-belowTop,aboveTop))
  out.base=base
  out.crest=crest
  out.cover=cover
  out.contact=shape*(erosion?smooth(cover,.12,.32):1)
  out.liquid=shape*smooth(cover,.12,.59)
  return out
}

export function rainColumn(weather,x,z,h,erosion){
  const bank=sample(weather,x,z,h,erosion,{},{})
  bank.weight=smooth(h,350,790)*(1-smooth(h,12800,19900))
  return bank
}
export {rainColumn as rainBank}

// WMO's International Cloud Atlas describes visibility often below 50 m
// in Nimbostratus. The simulator's 5% contrast range is 45–158 m at full
// contact. Leave clearance for the composition plane 370 m from the eye.
export function cloudVisibility(bank,far){
  const density=(.011+.027*smooth(bank.cover,.31,.66))*bank.contact
  return {density,far:density>0?Math.min(far,Math.max(460,3.5/density)):far}
}

// Integrate along the actual ray, including a possible bank beyond a
// local gap. Fixed midpoint intervals keep the quadrature continuous
// through climbs. Use the same 3-D image and reuse the two scratch values.
export function rainTransmission(weather,x,z,h,source,erosion){
  if(h>=top)return 1
  const inv=1/Math.max(1e-6,Math.hypot(source.x,source.y,source.z))
  const rise=Math.max(.15,source.y*inv)
  const start=Math.max(h,bottom),count=12,dy=(top-start)/count
  const dx=source.x*inv/rise,dz=source.z*inv/rise
  const pair={},bank={}
  let water=0
  for(let i=0;i<count;i++){
    const y=start+(i+.5)*dy
    water+=sample(weather,x+(y-h)*dx,z+(y-h)*dz,y,erosion,pair,bank).liquid
  }
  return Math.exp(-rainExtinction*water*dy/rise)
}

export function rainIllumination(weather,offset,p,source,erosion){
  const x=p.x-offset.x,z=p.z-offset.y
  const bank=rainColumn(weather,x,z,p.y,erosion)
  return {through:rainTransmission(weather,x,z,p.y,source,erosion),
    contact:bank.contact,ramp:1-smooth(p.y,140,970),high:smooth(p.y,bank.base,bank.crest),
    density:cloudVisibility(bank,Infinity).density}
}

// Included after the weather and turbulence sampler declarations. At the
// eye use unfiltered mip zero just as on the CPU. Keep the original
// density / normalized height / relief tuple for the colour integrator.
export const densityShader=`
  vec3 rainField(vec3 p,float lod,out float relief){
    vec3 sheet=textureLod(weather,weatherUV(p.xz,${sheetScale}.),lod).rgb;
    vec3 cell=textureLod(weather,weatherUV(p.xz,${cellScale}.)+.035*sheet.rr,lod).rgb;
    float column=.68*sheet.r+.32*cell.r;
    vec2 detail=textureLod(turbulence,weatherUVW(p,${swellScale}.),lod).rg-.5;
    vec2 edge=textureLod(turbulence,weatherUVW(p,${wispScale}.).zxy+.21*detail.r,lod).rg-.5;
    float warp=detail.r+.52*detail.g;
    float fray=edge.r+.45*edge.g;
    float base=max(${bottom+belowBase}.,${baseLevel}.-820.*(column-.5)-245.*warp-42.*fray);
    float crest=min(${top-aboveTop}.,max(base+${minimumDepth}.,${upperLevel}.+2350.*(column-.5)+674.*warp+88.*fray));
    float cover=clamp(column+.24*warp+.056*fray,0.,1.);
    relief=.41*(sheet.b-.5)+.36*(cell.b-.5)+.42*edge.g+.28*fray;
    return vec3(base,crest,smoothstep(.12,.59,cover));
  }
  float rainMass(vec3 bank,float y){
    return bank.z*smoothstep(-${belowBase}.,${aboveBase}.,y-bank.x)
      *(1.-smoothstep(-${belowTop}.,${aboveTop}.,y-bank.y));
  }
  vec3 density(vec3 p,float lod){
    float relief;
    vec3 bank=rainField(p,lod,relief);
    return vec3(rainMass(bank,p.y),(p.y-bank.x)/(bank.y-bank.x),relief);
  }
  // One up-light texture probe per occupied view step. Reuse it for
  // two further vertical intervals, stopping at that column's soft crest.
  // direction is normalized by the existing cloud pass.
  float rainTransmission(vec3 p,vec3 direction,float lod,float localDensity){
    float rise=max(.15,direction.y);
    float span=clamp((${top}.-p.y)/rise,0.,2300.);
    float front=min(285.,span*.4);
    vec3 q=p+vec3(direction.x,rise,direction.z)*front;
    float relief;
    vec3 bank=rainField(q,max(.7,lod),relief);
    float end=clamp((bank.y+${aboveTop}.-p.y)/rise,front,span);
    float halfPath=.5*(end-front);
    float water=.5*front*(localDensity+rainMass(bank,q.y));
    water+=halfPath*(rainMass(bank,q.y+.5*halfPath*rise)+rainMass(bank,q.y+1.5*halfPath*rise));
    return exp(-${rainExtinction}*water);
  }
`
