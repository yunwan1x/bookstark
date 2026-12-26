import * as T from 'three'
import {cell} from '../city/geom.js'
import {facade,entrance,hallStart,hallEnd,hallBack,entryHalf} from './service-plan.js'
import {concourse} from './service-interior.js'
import {roofName} from './stop-metal.js'

const iron=0x293945,steel=0x71818a,birch=0xcb8b55,oak=0x8d5637,cream=0xdbc5a4
const roof=0xbdc2c2,border=0x593527,light=0xffefd8,shale=0x3b4b54,inside=0x13232b

// Reflect the same panorama and mountain texture as the main scene. The
// interior and individual mullions are separate surfaces behind the glass.
function glazing(shared){
  const glass=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
    transparent:true,opacity:.64,depthWrite:false})
  glass.userData.poolTime={value:0}
  if(shared.sky)glass.onBeforeCompile=shader=>{
    shader.uniforms.glassSky={value:shared.sky}
    shader.uniforms.glassTrees={value:shared.hills}
    shader.uniforms.poolTime=glass.userData.poolTime
    const varying='varying vec3 incident,wallNormal; varying vec2 poolPoint;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      incident=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
      wallNormal=mat3(modelMatrix)*normal;
      poolPoint=uv;
    `)
    shader.fragmentShader=varying+'uniform sampler2D glassSky,glassTrees; uniform float poolTime;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
      #include <color_fragment>
      vec3 ray=normalize(incident),n=normalize(wallNormal);
      // The reflecting pool shares this batch and the existing panorama.
      // Only its horizontal faces need waves radiating from the 14 jets.
      bool pool=abs(n.y)>.99;
      float foam=0.;
      if(pool){
        float stepAngle=.44879895;
        float angle=floor(.5+atan(poolPoint.x,poolPoint.y)/stepAngle)*stepAngle;
        vec2 ripple=poolPoint-.945*vec2(sin(angle),cos(angle));
        float r=length(ripple),damping=1.-smoothstep(.03,.283,r);
        float detail=1.-smoothstep(.018,.103,length(fwidth(poolPoint)));
        vec2 waves=sin(poolPoint.yx*vec2(31.,22.)+poolTime*vec2(-1.81,1.2))*.023;
        waves+=.095*damping*cos(r*72.-poolTime*10.4)*ripple/max(.017,r);
        waves*=detail;
        n=normalize(vec3(waves.x,1.,waves.y));
        float fizz=sin(ripple.x*89.+poolTime*13.+2.86*cos(poolPoint.y*78.-poolTime*11.));
        foam=(1.-smoothstep(.009,.086+.019*fizz,r))*(.64+.145*fizz)*detail;
      }
      vec3 dir=reflect(ray,n);
      float u=atan(dir.z,dir.x)*.159155;
      vec3 sky=texture2D(glassSky,vec2(fract(.47+u),.54+asin(clamp(dir.y,-1.,1.))*.29)).rgb;
      vec4 ridge=texture2D(glassTrees,vec2(u*2.4+.74,clamp(dir.y*2.83+.08,.011,.984)));
      vec3 earth=mix(vec3(.234,.253,.26),vec3(.093,.148,.134),smoothstep(-.105,.06,dir.y));
      earth=mix(earth,ridge.rgb,ridge.a*smoothstep(.0,.043,dir.y));
      vec3 scene=mix(earth,sky,smoothstep(.043,.25,dir.y));
      float fresnel=pow(max(0.,1.-abs(dot(ray,n))),3.);
      diffuseColor.rgb*=vec3(.43,.64,.82)*scene+vec3(.035,.077,.086);
      float outside=step(.0,dot(n,ray));
      diffuseColor.a=mix(.127,.401+smoothstep(-.05,.31,dir.y)*.299,outside)+.21*fresnel;
      if(pool){
        diffuseColor.rgb=vec3(.012,.057,.063)+scene*(.073+.646*fresnel)+vec3(.52,.71,.76)*foam;
        diffuseColor.a=.78+.22*fresnel;
      }
    `)
  }
  return glass
}
const peak=(x,w)=>Math.exp(-((x/w)**2))
// The entrance eave rises above the two-storey lobby. A second band folds
// towards the car park over the south wing. Heights follow the plaza grade.
const crest=d=>6.46+5.93*peak(d-entrance,10.85)-1.66*peak(d-34.5,8.49)+.82*peak(d+14,17)
const crown=d=>9.286+1.743*peak(d+17,19)+2.79*peak(d+31,9.4)-3.8*peak(d+49,10)
const brow=d=>50.72-2.661*peak(d-entrance,12)-.614*peak(d-43,11)
function roofStrip(t,start,end,fn,xAt,back){
  const {b,point,box}=t
  const band=(x,y,d)=>point(xAt(d)+x,fn(d)+y,d)
  for(let d=start;d<end;d+=.5){
    const u=d+.5
    const rim=(x,y,X,Y,c,id='solid')=>b.quad(id,band(x,y,d),band(X,Y,d),band(X,Y,u),band(x,y,u),c)
    const broad=(h,c,id)=>b.quad(id,band(0,h,d),point(back,fn(d)+h,d),point(back,fn(u)+h,u),band(0,h,u),c)
    broad(.23,roof,'alloy')
    broad(-.429,oak,'timber')
    rim(-.023,-.431,.015,.238,birch,'timber')
    rim(-.093,.178,.016,.315,iron,'alloy')
    rim(-.082,.309,.76,.269,0xd7dad8,'alloy')
    rim(-.027,-.478,.028,-.37,border,'timber')
    rim(-.042,-.391,-.039,-.342,0xf5cb96)
    if(d%1===0){
      // Separate ribs have depth when seen from the walkway.
      const x=xAt(d),edge=fn(d)
      box((x+back)/2,edge+.272,d,back-x,.054,.039,0x8f9798,'alloy')
    }
    const x=xAt(d+.25)+.126,z=fn(d+.25)
    box(x+.45,z-.805,d+.25,.896,.805,.114,border,'timber')
    box(x+.225,z-.796,d+.25,.531,.806,.057,0xb57144,'timber')
    box((x+facade)*.5,z-.622,d+.25,Math.max(.2,facade-x),.42,.104,0x9e5f3e,'timber')
    if(d%3===0&&x<facade-1.6)box(x+1.046,z-.873,d,1.15,.067,.177,light)
  }
  for(const d of [start,end]){
    const a=xAt(d)
    box((a+back)/2,fn(d)-.068,d,back-a,.718,.152,birch,'timber')
  }
}
function gallery(t){
  const {box,point,b,panel,sign}=t
  const set=facade
  // The centre bays open into the full-depth concourse.
  const units=[
    [-48,4,null],[-40,4,null],[-32,7,4],[-24,5,1],[-16,11,0],[-8,6,7],[0,21,3],
    [20,10,7],[28,6,3],[36,11,1],[44,4,null]
  ]
  for(const [d,id,photo] of units){
    if(d>hallStart&&d<hallEnd){
      box(set-.147,3.538,d,.299,.875,7.97,shale)
      sign(id,set-.307,3.52,d,3.244,.758,1)
      continue
    }
    if(photo!==null)panel(set+.693,1.994,d,7.968,3.74,0xefe8db,'shop',cell(photo,2,4),1)
    else{
      box(set+.06,1.94,d,.235,3.84,7.943,iron)
      for(const k of [-1,1]){
        box(set-.07,1.932,d+2.6*k,.29,3.64,2.77,cream,'masonry')
        for(let i=0;i<6;i++)box(set-.24,1.931,d+(1.9+.267*i)*k,.082,3.4,.083,oak,'timber')
      }
    }
    box(set-.147,3.538,d,.299,.875,7.97,id===4?0x20638c:id===7?0x285947:shale)
    sign(id,set-.307,3.52,d,id===4?3.616:3.24,.758,1)
    for(const u of [-1,1]){
      // Two large sliding pulls and a frosting stripe across the door.
      box(set-.145,1.316,d+.129*u,.051,.79,.054,0xd4d0bb)
      for(const y of [1.037,1.604])box(set-.06,y,d+.129*u,.183,.03,.041,steel)
      box(set-.041,1.061,d+u*2.086,.026,.054,3.86,0xb2c3bc)
    }
  }
  for(let d=-52;d<48;d+=2){
    const p=(y,z)=>point(set,y,z),h=crest(d)-.532,k=crest(d+2)-.532
    const lobby=d>=hallStart&&d<hallEnd
    const bottom=d>=-34&&d<44?.142:3.817
    const c=d%6===0?0xcee3ed:0xe4eef7
    // Split only the panels cut by the physical opening. No invisible
    // pane or structural mullion may be left across the sliding doors.
    const start=entrance-entryHalf,finish=entrance+entryHalf
    const gap=d+2>start&&d<finish
    b.quad('front',p(gap?3.098:bottom,d),p(gap?3.098:bottom,d+2),p(k,d+2),p(h,d),c)
    if(gap){
      const pane=(u,v)=>b.quad('front',p(bottom,u),p(bottom,v),p(3.098,v),p(3.098,u),c)
      if(d<start)pane(d,start)
      if(d+2>finish)pane(finish,d+2)
    }
    const foot=d>start&&d<finish?3.098:0
    box(set-.064,(h+foot)/2,d,.164,h-foot,.077,iron)
    for(let y=3.098;y<Math.min(h,k);y+=2.37)box(set-.048,y,d+1,.124,.071,2.03,iron)
    if(d%8===0){
      box(set+.364,1.939,d,.476,3.77,.362,steel)
      box(set+.353,.324,d,.592,.463,.546,shale)
    }
    const back=Math.max(h,4.16)
    if(!lobby)box(set+4.38,back/2,d+1,5,back,2.017,inside)
  }
  for(const k of [-1,1])box(set,1.634,entrance+entryHalf*k,.139,2.98,.072,steel,'alloy')
  box(set-1.11,.143,entrance,2.02,.026,4.063,0x653429)
  box(set-.239,3.155,entrance,.375,.199,6.343,steel,'alloy')
  box(set-.458,3.128,entrance,.143,.159,.433,iron)
  box(set-.539,3.136,entrance,.024,.036,.106,0x63bd88)
  box(set-.296,3.961,entrance,.893,1.379,6.674,0x40372e,'timber')
  sign(7,set-.763,3.958,entrance,4.12,1.167,1)
  for(const dir of [-1,1]){
    box(set-.248,1.765,entrance+dir*3.203,.788,3.3,.226,0x544538,'timber')
  }
  for(const d of [-25,25,45]){
    box(set-.863,2.443,d,.385,4.695,.352,cream,'masonry')
    for(let j=-1;j<=1;j++)box(set-1.093,2.383,d+j*.117,.12,4.485,.068,birch,'timber')
  }
}
export function serviceHall(t,shared){
  const {point,b,box,materials,sign}=t
  materials.front=glazing(shared)
  roofStrip(t,-26,48,crest,brow,64)
  // Fold the high band sharply down to the lower wing by the entrance
  // from the motorway. The projecting end carries the station name.
  const setback=d=>61.5-11.36*peak(d+45,10.42)
  roofStrip(t,-52,20,crown,setback,76)
  for(let d=-52;d<48;d+=2){
    const h=d<20?crown(d):6.28,x=setback(d)
    const start=d>=hallStart&&d<hallEnd?hallBack:d<-26?Math.max(61.6,x+1.359):63.64
    box((76+start)*.5,h/2-.11,d+1,76-start,h-.252,2.019,0x99978b,'masonry')
    if(d<20){
      const face=(y,a)=>point(setback(a)+.822,y,a)
      const bottom=d< -26?3.016:5.152
      b.quad('solid',face(bottom,d),face(bottom,d+2),face(crown(d+2)-.513,d+2),face(crown(d)-.513,d),0x465059)
      for(let j=0;j<3;j++){
        const a=d+j*.667,z=crown(a)-.37
        if(a< -26&&a> -38)continue
        const c=j===1?0xd9d9ca:0xc5c9c6
        box(setback(a)+.669,(z+bottom)/2,a,.252,z-bottom,.364,c)
      }
    }else box(69.65,6.19,d+1,13.3,.28,2.035,0xadaeab)
  }
  // Photovoltaic rows and maintenance aisles on the flat back roof.
  for(let j=0;j<8;j++)for(let i=0;i<13;i++){
    const d=-29.93+i*3.68,x=65+j*1.302
    const panel=(a,v)=>point(a,crown(v)+.385,v)
    b.quad('alloy',panel(x,d),panel(x+1.241,d),panel(x+1.241,d+3.54),panel(x,d+3.54),0x384e60)
  }
  gallery(t)
  concourse(t,shared)
  // A freestanding framed panel occupies the break in the high fins.
  for(const d of [-33.8,-27.6]){
    box(58.14,7.89,d,.232,4.667,.163,steel)
    box(59.374,8.61,d,2.95,.18,.149,iron)
  }
  box(57.936,8.429,-30.7,.442,2.693,9.57,iron)
  sign(0,57.696,8.429,-30.7,9.284,2.394,1)
  box(66.694,3.258,-52.18,19.37,6.478,.44,cream,'masonry')
  box(62.16,3.328,-52.45,10.47,2.43,.374,0x494d48)
  sign(0,62.16,3.32,-52.649,10.244,2.217)
  box(66.413,3.197,48.14,19.62,6.312,.4,cream,'masonry')
  sign(0,63.68,3.9,48.364,8.19,1.918)
  roofName(t,'云栖',62.49,crown(-8)+2.011,-8,2.744,true)
}
