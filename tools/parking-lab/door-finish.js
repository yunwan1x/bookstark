import {DataTexture,DataUtils,HalfFloatType,RGBAFormat,LinearFilter} from 'three'

// Outer skin of both SU7 doors, sampled from the two sides of the bundled
// mesh. Rows are 40 mm apart starting at y=300 mm, columns 160 mm apart
// starting at z=-880 mm. Values are tenths of mm beyond 900 mm from the
// centreline. The two handles and door cut are omitted from this fairing.
const door=[
  [413,388,370,352,334,319,304,291,280,273,308,414,520,626,732],
  [497,489,483,475,464,451,437,422,411,402,420,484,548,612,676],
  [494,487,498,507,512,515,516,515,517,521,530,561,592,623,654],
  [459,437,453,469,488,503,518,534,537,547,564,607,650,693,736],
  [404,369,397,422,446,467,490,519,524,539,563,622,681,740,799],
  [362,310,345,374,402,430,457,497,505,528,559,628,697,766,835],
  [350,290,314,340,366,394,424,468,482,511,549,622,695,768,841],
  [372,316,331,347,365,386,409,453,466,499,538,612,686,760,834],
  [415,373,382,392,402,414,429,462,471,498,531,596,661,726,791],
  [428,435,437,440,445,453,459,482,486,504,526,576,671,781,795],
  [441,465,470,474,477,482,486,498,497,504,514,549,632,759,802],
  [455,459,467,474,481,488,494,495,490,488,489,510,573,701,807],
  [392,402,414,426,437,445,451,449,439,432,428,449,503,617,767],
  [274,287,304,320,336,349,353,354,344,334,324,336,387,507,623],
  [75,90,113,135,157,177,193,197,192,187,181,183,236,352,442],
  [-220,-195,-160,-125,-93,-67,-45,-34,-41,-48,-51,-45,23,144,227],
  [-572,-502,-452,-422,-393,-359,-329,-308,-317,-331,-358,-391,-348,-192,-77]
]

function cubic(a,b,c,d,t){
  return b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*(b-c)+d-a)))
}

function skin(y,z){
  const x=(z+880)/160,h=(y-300)/40
  const i=Math.floor(x),j=Math.floor(h)
  const row=k=>{
    const r=door[Math.max(0,Math.min(door.length-1,k))]
    const sample=n=>r[Math.max(0,Math.min(r.length-1,n))]
    return cubic(sample(i-1),sample(i),sample(i+1),sample(i+2),x-i)
  }
  return 900+.1*cubic(row(j-1),row(j),row(j+1),row(j+2),h-j)
}

// Recover the direction of the painted sheet at a finer scale than the
// long triangles adjacent to the pulls. Use linear texture interpolation
// across shared boundaries. The vertices, cutouts and handles are retained.
let gradient
export function doorGradient(){
  if(gradient)return gradient
  const w=140,h=80
  const raw=new Uint16Array(w*h*4)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const y=300+(j+.5)*8,z=-880+(i+.5)*16,base=4*(j*w+i)
    raw[base]=DataUtils.toHalfFloat(.25*(skin(y-2,z)-skin(y+2,z)))
    raw[base+1]=DataUtils.toHalfFloat(.25*(skin(y,z-2)-skin(y,z+2)))
    raw[base+2]=DataUtils.toHalfFloat(skin(y,z)-900)
    raw[base+3]=DataUtils.toHalfFloat(1)
  }
  gradient=new DataTexture(raw,w,h,RGBAFormat,HalfFloatType)
  gradient.name='SU7 door normals'
  gradient.minFilter=gradient.magFilter=LinearFilter
  gradient.needsUpdate=true
  return gradient
}

export const fairPaint=`
#ifdef FAIR_PAINT
uniform sampler2D doorNormal;
uniform mat3 normalMatrix;
vec3 panelNormal(vec3 original,vec3 pos){
  vec3 p=pos*vec3(1963.,1440.,4997.);
  if(kind>1.5||abs(p.x)<862.||p.z< -880.||p.z>1360.||p.y<300.||p.y>940.)return original;
  float arch=1.-smoothstep(930.,1140.,p.z)*(1.-smoothstep(655.,760.,p.y));
  float panel=arch*smoothstep(309.,382.,p.y)*(1.-smoothstep(864.,923.,p.y))*
    smoothstep(-880.,-707.,p.z)*(1.-smoothstep(1124.,1339.,p.z));
  vec2 uv=(p.zy-vec2(-880.,300.))/vec2(2240.,640.);
  vec3 guide=texture2D(doorNormal,uv).xyz;
  float cavity=guide.z+900.-abs(p.x);
  vec3 fair=normalize(normalMatrix*(vec3(sign(p.x),guide.xy)*vec3(1963.,1440.,4997.)/dimensions));
  if(dot(original,fair)<0.)original=-original;
  return normalize(mix(original,fair,panel*(1.-smoothstep(4.6,11.4,cavity))));
}
#endif`
