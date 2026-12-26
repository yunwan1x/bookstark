import * as T from 'three'
import {sheet,tex,label,quadBatch} from './geom.js'
import {coachConsole} from './bus-console.js'
import {trim,polymerCoats,resinFunctions,resinLighting} from './bus-polymer.js'
import {heroPeople} from './hero-people.js'

const yellow=0xf0aa09,graphite=0x27313a,steel=0x80919a,liner=0xcbd2cf,
  lamp=0xfff7d9,mat=0x50545f,cloth=0x222937,priority=0x673a34,black=0x121c22
const pair=[-1,1],cabs=new WeakMap()
const surface=c=>c===cloth||c===priority?1:c===mat?2:c===yellow||c===steel?3:c===lamp?4:polymerCoats.get(c)||0

// Soften all twelve edges with the same metric radius, even on the thin
// seat backs. Emit one indexed mesh for the fittings of the entire coach.
function mould(b,x,y,z,w,h,l,r,c,pitch=0){
  const g=new T.BoxGeometry(2,2,2,3,3,3)
  const p=g.attributes.position,n=g.attributes.normal,v=new T.Vector3()
  const a=w/2-r,t=h/2-r,d=l/2-r
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    const sx=Math.sign(v.x),sy=Math.sign(v.y),sz=Math.sign(v.z)
    v.set(Math.abs(v.x)>.9?sx:0,Math.abs(v.y)>.9?sy:0,Math.abs(v.z)>.9?sz:0).normalize()
    n.setXYZ(i,v.x,v.y,v.z)
    p.setXYZ(i,sx*a+r*v.x,sy*t+r*v.y,sz*d+r*v.z)
  }
  if(c===trim.plate){
    // Plate shadow coordinates travel with the part, before its tilt.
    const uv=g.attributes.uv
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i),p.getY(i))
    g.userData.print=true
  }
  b.add(g,c,x,y,z,0,pitch)
}
function pipe(b,points,r=.017,c=trim.rail){
  for(let i=1;i<points.length;i++){
    b.tube(points[i-1],points[i],r,c,r<.016?8:10)
    if(i<points.length-1)b.egg(...points[i],r,r,r,c)
  }
}
function chair(b,x,y,z,red=false){
  const c=red?priority:cloth
  const u=Math.sign(x)||1
  // The shell follows the shoulder line and narrows into the headrest.
  // Its front edge rolls under the knees. Both cushions have piped seams.
  const rings=[
    [-.054,.192,.04,.156,.52],[.009,.218,.056,.17,.64],
    [.098,.219,.064,.194,.87],[.266,.205,.054,.211,.98],
    [.447,.197,.047,.228,1],[.589,.178,.045,.249,1],
    [.702,.148,.044,.266,1],[.739,.121,.041,.272,1],
    [.755,.075,.029,.277,1],[.759,.001,.001,.278,1]
  ]
  const panel=(a,tone,offset,scale=1)=>{
    const g=b.profile(a.map(([h,w,l,z,shade])=>[h,w*scale,l,z+offset,shade]),16,.59)
    if(tone!==c){
      // Chair-local coordinates keep the pressed detail on the shell
      // aligned across the wheelchair bay and both rear deck heights.
      const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
      for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)+.25,p.getY(i))
      g.setAttribute('uv',uv)
      g.userData.print=true
    }
    b.add(g,tone,x,y,z)
  }
  panel(rings,0x414b54,.006)
  panel(rings,c,-.024,.977)
  mould(b,x,y-.091,z,.437,.086,.443,.041,0x4d565a)
  mould(b,x,y-.04,z-.024,.429,.084,.447,.041,c)
  // Brackets are wall-mounted on the low floor. Rear pairs sit on rails.
  if(y<1.1){
    b.box(1.148*u,y-.205,z,.042,.286,.294,steel)
    pipe(b,[[1.147*u,y-.321,z],[.783*u,y-.139,z],[.783*u,y-.1,z]],.034,graphite)
    b.box(.938*u,y-.136,z,.437,.047,.184,graphite)
  }else{
    b.box(x,y-.265,z,.084,.304,.109,graphite)
    b.box(x,y-.408,z,.213,.036,.209,black)
  }
  if(Math.abs(x)<.5&&z>4)return
  const bar=(i,h)=>[x-i*u,y+h,z+.223+.117*(h-.5)]
  pipe(b,[bar(.129,.69),bar(.151,.747),bar(.173,.76),bar(.195,.757),
    bar(.247,.704),bar(.256,.674),bar(.215,.595),bar(.163,.543)],.018)
}
function deck(b){
  const {box}=b
  // Keep the rotating wheel envelopes outside the aisle.
  box(0,.444,-.43,1.219,.068,9.61,mat)
  for(const d of pair){
    box(.899*d,.444,-4.516,.589,.068,1.313,mat)
    box(.899*d,.444,-.153,.589,.068,4.956,mat)
    for(const z of [-3.24,3.42]){
      mould(b,.903*d,.759,z,.592,.609,1.248,.064,graphite)
      box(.903*d,1.071,z,.599,.036,1.154,steel)
    }
    const panels=d<0?[[-5.106,5]]:[[-3.906,.216],[1.513,5]]
    for(const [a,e] of panels){
      const length=e-a,z=(a+e)*.5
      box(d*1.198,.883,z,.045,.827,length,liner)
      box(d*1.169,.619,z,.037,.293,length,graphite)
      box(d*1.177,1.302,z,.093,.071,length,graphite)
      box(d*1.16,1.333,z,.069,.024,length,black)
      if(d<0)mould(b,-1.151,.938,-4.526,.069,.701,1.16,.027,0x25292e)
      const n=Math.max(1,Math.round(length/1.17))
      for(let j=0;j<=n;j++){
        const u=a+j*length/n
        box(d*1.184,1.987,u,.077,1.343,.072,graphite)
        box(d*1.139,1.987,u,.017,1.29,.047,j===0&&d<0?0x30353a:liner)
      }
    }
    box(d*1.18,2.388,0,.042,.046,10.25,graphite)
    box(d*.909,.545,2.35,.576,.148,.987,mat)
    box(d*.625,.611,2.348,.039,.019,.987,yellow)
    box(d*.605,.749,3.88,.038,.014,2.189,yellow)
    box(d*.891,1.107,3.403,.566,.023,1.154,mat)
    for(const z of [-3.24,3.42]){
      const h=z<0?.653:.883
      box(d*.603,h,z,.02,.205,.609,steel)
      for(let i=-2;i<=2;i++)box(d*.589,h+i*.033,z,.017,.016,.573,black)
    }
    // Raised rear seating is level over the drive axle. Aisle rises in
    // two shallow steps, each with a contrasting slip-resistant nosing.
    box(d*.91,.881,4.527,.547,.346,.974,graphite)
    box(d*.48,.718,3.902,.245,.51,2.22,mat)
  }
  for(const [start,y] of [[2.195,.609],[2.768,.748]]){
    const end=start>2.5?5.09:2.768
    box(0,y-.092,(start+end)/2,1.293,.184,end-start,mat)
    box(0,y-.008,start,1.291,.024,.08,yellow)
    box(0,y+.004,start+.061,1.291,.009,.025,black)
  }
  for(const z of [-4.555,.865]){
    box(.987,.471,z,.389,.027,1.24,graphite)
    box(1.143,.49,z,.081,.012,1.222,yellow)
    for(const d of pair)box(.982,.486,z+d*.58,.357,.013,.05,yellow)
    for(let i=0;i<5;i++)box(.85+i*.055,.489,z,.022,.009,1.021,steel)
  }
  // Low-floor turning space opposite the central door.
  for(const d of pair)box(-.764,.481,.162+.31*d,.764,.009,.029,yellow)
  box(-.388,.481,.162,.031,.009,.65,yellow)
  box(-.915,.481,.162,.414,.009,.603,0xbc9128)
  box(-1.133,1.205,.162,.054,.432,.678,graphite)
  pipe(b,[[-1.126,.876,-.104],[-.981,.876,-.104],[-.981,.876,.428],[-1.126,.876,.428]])
  // The central hatch is flush with the accessible floor.
  box(0,.481,-.72,.695,.009,.978,steel)
  box(0,.487,-.72,.672,.008,.95,mat)
  for(const d of pair)box(d*.264,.494,-.319,.096,.009,.027,graphite)
  box(0,1.716,5.023,2.375,1.887,.066,liner)
  box(0,2.055,4.979,1.869,.856,.056,graphite)
  box(0,2.055,4.941,1.778,.761,.028,0x3a515d)
  for(let j=0;j<6;j++)box(0,2.307-j*.094,4.922,1.772,.01,.013,0x4d656a)
}
function seats(b){
  for(const z of [-1.687,-.765,1.079,2.001])chair(b,-.918,.932,z,z===1.079)
  for(const z of [-1.71,-.788])chair(b,.918,.932,z,true)
  for(const d of pair){
    if(d>0)chair(b,d*.924,1.071,2.246)
    for(const z of [3.327,4.431])for(const x of [.903,.432])chair(b,d*x,1.479,z)
    b.box(d*.438,.897,3.876,.469,.365,2.21,graphite)
  }
  b.box(0,.887,4.564,.42,.377,.862,graphite)
  chair(b,0,1.479,4.431)
}
function overhead(b){
  const {box}=b
  box(0,2.685,-.08,2.39,.061,10.27,0xbec5c5)
  for(let j=-4;j<=4;j++){
    const z=j*1.123
    box(0,2.647,z,.795,.041,1.112,0xe1e4df)
    for(const d of pair){
      box(.332*d,2.619,z,.018,.012,.071,steel)
      box(.765*d,2.609,z,.704,.084,1.115,liner)
      box(.772*d,2.561,z,.137,.018,1.075,steel)
      box(.772*d,2.548,z,.103,.016,1.032,lamp)
      box(.958*d,2.558,z,.141,.016,.83,graphite)
      for(let i=-2;i<=2;i++)box(d*(.958+.026*i),2.548,z,.011,.015,.824,steel)
      box(d*1.108,2.532,z,.108,.085,1.116,0xd3d9d7)
    }
  }
  for(const z of [-1.67,2.82]){
    box(0,2.61,z,.666,.062,.87,steel)
    box(0,2.579,z,.613,.033,.818,0xecf2ed)
    box(0,2.552,z+.22,.149,.043,.085,0xc73e24)
  }
  for(const d of pair){
    const x=d*.513
    pipe(b,[[x,2.58,-3.79],[x,2.406,-3.79],[x,2.36,-3.741],[x,2.36,4.255],[x,2.401,4.306],[x,2.59,4.306]])
    for(const z of [-3.76,-1.127,1.673,4.24]){
      b.cyl(x,2.473,z,.015,.015,.226,steel)
      b.cyl(x,2.57,z,.046,.046,.049,graphite)
    }
    for(let i=-5;i<=6;i++){
      const z=i*.599+.064
      if(d>0&&z>.1&&z<1.59)continue
      box(x,2.287,z,.035,.148,.032,graphite)
      box(x,2.34,z,.058,.068,.055,steel)
      const p=(u,y)=>[x,y,z+u]
      pipe(b,[p(-.012,2.232),p(-.07,2.136),p(-.067,2.115),p(.067,2.115),p(.07,2.136),p(.012,2.232),p(-.012,2.232)],.0125)
      mould(b,x,2.113,z,.031,.033,.124,.015,trim.grip)
      b.cyl(x,2.226,z,.023,.019,.033,graphite)
    }
    for(const z of (d<0?[-2.44,.633,2.743]:[-2.45,.137,1.604,2.743])){
      const leg=d*.634,h=z>2.6?.632:.475
      pipe(b,[[leg,h,z],[leg,1.75,z],[x,2.05,z],[x,2.356,z]])
      b.cyl(leg,h+.045,z,.045,.056,.09,steel)
      b.cyl(leg,1.516,z,.033,.033,.143,graphite)
      for(const side of pair)b.cyl(leg,1.516+side*.077,z,.028-side*.005,.028+side*.005,.012,trim.bezel)
      b.cyl(leg-d*.031,1.54,z,.029,.029,.018,trim.seal,0,0,d*Math.PI/2)
      b.cyl(leg-d*.038,1.54,z,.024,.026,.013,trim.stop,0,0,d*Math.PI/2)
      b.cyl(leg-d*.045,1.54,z,.019,.024,.004,trim.stop,0,0,d*Math.PI/2)
      for(const dy of [-.009,0,.009])box(leg-d*.048,1.54+dy,z,.002,.002,.019,0xeee4cf)
      b.cyl(x,2.347,z,.033,.033,.057,steel)
      if(z<0||d>0&&z<2){
        mould(b,d*.9,1.014,z,.495,.469,.043,.021,0x617785)
        for(const y of [.799,1.222])box(d*.9,y,z,.474,.014,.045,graphite)
        pipe(b,[[leg,1.34,z],[d*1.109,1.34,z],[d*1.15,1.299,z],[d*1.15,.696,z],[leg,.696,z]])
      }
    }
    for(const z of [-1.644,3.656]){
      box(d*1.132,2.074,z,.046,.204,.081,0xb21d17)
      box(d*1.096,2.137,z,.043,.055,.113,0xeb4927)
    }
  }
}

// Driver's suspension seat, split dash and low partition. Leave the
// centre line and both paths through the entrance clear for boarding.
function cab(b){
  const {box,cyl}=b
  const x=-.61
  mould(b,x,.616,-4.484,.406,.242,.376,.036,graphite)
  for(let j=0;j<4;j++)box(x,.709+j*.036,-4.484,.434,.023,.389,black)
  mould(b,x,.887,-4.485,.491,.135,.472,.056,0x344452)
  mould(b,x,1.235,-4.247,.479,.709,.129,.064,graphite,.086)
  mould(b,x,1.231,-4.302,.401,.682,.095,.046,cloth,.086)
  for(const d of pair){
    cyl(x+d*.079,1.588,-4.219,.012,.012,.154,steel)
    mould(b,x+d*.252,1.108,-4.405,.052,.052,.273,.024,graphite)
  }
  mould(b,x,1.719,-4.186,.309,.193,.146,.065,graphite)
  coachConsole(b,mould)
  mould(b,-.117,.904,-4.491,.063,.858,1.123,.026,0x30353a)
  mould(b,-.157,.948,-4.491,.036,.493,.873,.017,0x25292e)
  mould(b,-.151,1.275,-4.484,.016,.012,.936,.005,trim.bezel)
  // Anchor the glazing to the partition and socket the handrail into
  // the posts. Both end collars extend past the ends of the yellow tube.
  for(const z of [-4.972,-3.964]){
    cyl(-.117,1.94,z,.019,.019,1.24,0x414b54)
    cyl(-.117,1.344,z,.023,.03,.027,trim.bezel)
    cyl(-.117,1.39,z,.028,.028,.061,graphite)
    for(const d of pair)cyl(-.117,1.39+.029*d,z,.0288,.0288,.004,trim.seal)
    const sign=z< -4.5?1:-1
    b.tube([-.117,1.39,z],[-.117,1.39,z+sign*.049],.024,graphite,14,.02)
    b.tube([-.117,1.39,z+sign*.047],[-.117,1.39,z+sign*.053],.021,trim.seal,14)
  }
  pipe(b,[[-.117,1.39,-4.945],[-.117,1.39,-3.991]])
  box(-.568,1.04,-3.923,.949,1.086,.061,graphite)
  box(-.568,1.563,-3.917,.979,.043,.073,steel)
  // Contactless reader on the aisle side of the fare box.
  mould(b,.004,.882,-4.136,.19,.778,.298,.039,steel)
  mould(b,.004,1.246,-4.136,.201,.133,.303,.027,0x244157)
  box(.004,1.315,-4.159,.098,.011,.018,black)
  mould(b,.013,1.556,-4.046,.111,.309,.226,.044,0x173d4d)
  box(.074,1.667,-4.046,.013,.009,.102,lamp)
  // Fire extinguisher and mounting bands in front of the wheel casing.
  cyl(.903,.771,-3.949,.077,.077,.461,0xc72b21)
  b.egg(.903,1.001,-3.949,.077,.055,.077,0xc72b21)
  cyl(.903,1.067,-3.949,.022,.022,.057,steel)
  box(.944,1.096,-3.949,.134,.026,.036,graphite)
  for(const y of [.605,.881])cyl(.903,y,-3.949,.081,.081,.029,graphite)
  pipe(b,[[.855,1.075,-3.949],[.798,1.032,-3.949],[.794,.733,-3.949]],.012,black)
  // Main route display hangs below the front ceiling header.
  mould(b,0,2.391,-3.849,1.474,.317,.127,.044,black)
  for(const d of pair){
    box(d*.475,2.565,-3.849,.034,.16,.042,steel)
    box(d*.905,2.354,-3.841,.299,.156,.098,graphite)
    for(let i=0;i<7;i++)box(d*.905,2.303+.016*i,-3.79,.23,.008,.009,black)
  }
}
function signage(number,destination){
  const {quad,geometry}=quadBatch()
  const map=tex(sheet(1024,512,c=>{
    function fill(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
    fill(0,0,1024,512,'#101e25')
    fill(8,8,218,164,'#075341')
    label(c,number+' 路',116,85,65,'#f1fff9',192)
    label(c,'开往',338,69,48,'#b0c9be')
    label(c,destination,682,68,87,'#ffca52',512)
    label(c,'前 门 上 车       中 门 下 车',607,141,38,'#e7ede0')
    fill(0,182,1024,126,'#e2eaea')
    label(c,number+' 路',91,246,53,'#136655',148)
    fill(196,228,786,9,'#258372')
    for(let j=0;j<9;j++){
      const u=209+95*j
      c.fillStyle='#155e56';c.beginPath();c.arc(u,233,13,0,Math.PI*2);c.fill()
      c.fillStyle='#f0f4ed';c.beginPath();c.arc(u,233,6,0,Math.PI*2);c.fill()
      if(j<8)label(c,String(j+1).padStart(2,'0'),u,273,29,'#304c4e')
    }
    label(c,destination,950,273,24,'#13504b',112)
    for(const [i,text] of ['爱心专座','下车请按铃','请勿倚靠车门'].entries()){
      fill(i*263,320,259,80,i===0?'#b6432e':'#117a70')
      label(c,text,i*263+129,361,43,'#ffffff',233)
    }
    fill(808,320,211,175,'#ddeeed')
    label(c,'乘车码',914,361,40,'#1c576e')
    for(let i=0;i<17;i++)for(let j=0;j<17;j++){
      const a=i>9?16-i:i,b=j>9?16-j:j
      const finder=(i<7||i>9)&&(j<7||j>9)&&!(i>9&&j>9)
      if(finder?[1,3].includes(Math.max(Math.abs(3-a),Math.abs(3-b))) : (i*j+i+3*j)%5<2)
        fill(872+i*5,396+j*5,5,5,'#041420')
    }
    fill(0,410,725,97,'#1b343d')
    label(c,'安全出口    EMERGENCY EXIT',360,458,43,'#f3f6ed')
  }))
  function face(x,y,z,dx,dz,h,u,v,w,l){
    const a=u/1024,b=(u+w)/1024,m=1-v/512,n=1-(v+l)/512
    const p=(i,j)=>[x+i*dx*.5,y+j*h*.5,z+i*dz*.5]
    quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),[a,n,b,n,b,m,a,m])
  }
  face(0,2.391,-3.782,1.378,0,.242,2,2,1020,175)
  face(.077,1.557,-4.046,0,.172,.161,809,321,209,173)
  for(const d of pair){
    for(const z of [-1.545,3.382])face(d*1.05,2.476,z,0,d*1.237,.154,2,184,1020,122)
    if(d===1)face(1.171,1.199,-1.008,0,.324,.103,2,322,255,76)
  }
  face(1.075,2.544,.865,0,.806,.108,2,412,720,92)
  face(1.065,2.405,.865,0,.372,.112,528,322,255,76)
  face(0,2.496,4.98,-.665,0,.084,2,412,720,92)
  face(-.884,1.027,-2.414,.338,0,.098,265,322,255,76)
  face(-1.104,1.205,.162,0,-.319,.094,2,322,255,76)
  return new T.Mesh(geometry(),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
}

function trimMaterial(upholstery,polymer){
  const material=new T.MeshPhongMaterial({vertexColors:true,specular:0x11161b,shininess:22,
    map:tex(upholstery,false,4,false)})
  const skin=tex(polymer,true,2,false)
  material.addEventListener('dispose',()=>skin.dispose())
  material.onBeforeCompile=s=>{
    s.uniforms.polymer={value:skin}
    const fields='varying vec3 cabPos; varying float cabFinish;\n'
    s.vertexShader=fields+'attribute float coat;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncabPos=position; cabFinish=coat;')
    s.fragmentShader=fields+resinFunctions+s.fragmentShader.replace('#include <map_fragment>','').replace('#include <color_fragment>',`
      #include <color_fragment>
      // The two sampled surfaces are packed vertically in a linear map.
      vec3 p=cabPos;
      float fade=1.-smoothstep(2.,9.,length(vViewPosition));
      if(cabFinish>.5&&cabFinish<2.5){
        bool seat=cabFinish<1.5;
        vec2 uv=seat?vec2(p.x,p.y-p.z)*2.8:p.xz*.79;
        vec2 st=fract(uv)*vec2(.994,.492)+vec2(.003,seat?.503:.004);
        float surface=texture2D(map,st).g;
        diffuseColor.rgb*=max(.5,1.+(surface-.5)*(seat?2.5:1.8));
        if(seat){
          vec2 t=uv*vec2(18.,23.);
          vec2 cell=floor(t);
          vec2 f=abs(fract(t)-.5);
          float fleck=1.-smoothstep(.045,.23,max(f.x,1.4*f.y));
          float choice=fract(dot(mod(cell,11.),vec2(.37,.61)));
          diffuseColor.rgb+=vec3(.098,.126,.15)*fleck*step(.44,choice)*fade;
        }else{
          float wall=smoothstep(.43,1.14,abs(p.x));
          float under=.68+.32*smoothstep(.05,.47,abs(mod(p.z+.304,.922)-.461));
          diffuseColor.rgb*=mix(1.,under*.65,wall);
          diffuseColor.rgb+=.016*vec3(.77,.85,1.)*pow(1.-abs(normalize(vViewPosition).y),3.);
        }
      }else if(cabFinish>2.5&&cabFinish<3.5){
        diffuseColor.rgb*=1.02;
      }
      diffuseColor.rgb*=.74+.26*smoothstep(.44,1.48,p.y);
    `)
      .replace('#include <normal_fragment_maps>',resinLighting)
      .replace('#include <lights_phong_fragment>','#include <lights_phong_fragment>\nmaterial.specularShininess=shine;')
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*(abs(cabFinish-4.)<.5?1.05:.135);
      `)
  }
  return material
}

// A different LOD for mirrors and distant coaches. No skeletons or
// individual chair draws. All modelled fittings share a single draw.
export function cabinMesh(kit,detailed,upholstery,polymer){
  const b=kit(detailed?surface:null)
  if(detailed){
    deck(b);seats(b);cab(b);overhead(b)
    for(const d of pair){
      for(const z of [-1.545,3.382])b.box(d*1.098,2.479,z,.09,.174,1.262,graphite)
    }
    b.box(1.098,2.405,.865,.061,.122,.391,graphite)
    b.box(1.102,2.544,.865,.049,.144,.846,graphite)
    return new T.Mesh(b.geometry(),trimMaterial(upholstery,polymer))
  }
  b.box(0,.439,0,1.189,.072,10.15,mat)
  b.box(0,2.63,0,2.329,.065,10.121,liner)
  for(const d of pair){
    b.box(d*.545,2.36,.186,.035,.035,7.942,yellow)
    for(const z of [-2.44,.137,1.604,2.743])b.box(d*.604,1.547,z,.032,1.61,.032,yellow)
    for(const z of [-1.69,-.77,.16,1.08,2.001,3.327,4.431]){
      if(z===.16||d>0&&z===1.08)continue
      b.box(d*.911,z>3?1.762:1.238,z+.207,.441,.76,.103,cloth)
    }
  }
  return b.mesh()
}

// Use the same skeleton pool, sitting solver, clothing tints and phone
// prop as the pavement crowd. All poses are solved in bus coordinates.
function occupants(group,models,id){
  const actors=heroPeople(group,models)
  let previous=-Infinity
  function draw(time,curve,doors,distance){
    if(time>=previous&&time-previous<(distance>14?1/9:1/24))return
    const first=!Number.isFinite(previous)
    previous=time
    actors.begin()
    function sit(index,key,x,y,z,glance,phone=false,steering){
      const scale=steering!=null?1:.955
      const options={sit:1,seatHeight:.454,scale,phone,steering}
      actors.add(key,index+id*131,{x,y:y-.454,z:z+.037,yaw:0},
        0,time,0,false,glance,options)
    }
    const a=time+id*.49
    sit(398,'kenji',-.61,.954,-4.485,-.41*doors-.047*Math.sin(.91*a),false,curve)
    sit(353,'visitor',.918,.932,-1.71,-.14,true)
    sit(364,'casual',-.918,.932,-.765,.24*Math.sin(.52*a))
    sit(320,'elder',-.918,.932,1.079,-.23+.14*Math.sin(.71*a))
    sit(382,'mei',.903,1.479,3.327,.34*Math.sin(.37*a))
    sit(340,'resident',-.903,1.479,4.431,-.18*Math.sin(.48*a))
    actors.end()
    if(first)group.traverse(o=>{
      if(!o.isMesh)return
      o.castShadow=o.receiveShadow=false
      // Only the feet touch the floor. The normal street shadow includes
      // a dark mark directly under the hips which lies inside the seats.
      if(o.name==='Pedestrian contact')o.visible=false
    })
  }
  return {draw,dispose:actors.dispose}
}

export function busInterior(kit,photo,number,destination,id,upholstery,polymer){
  if(!cabs.has(photo))cabs.set(photo,{
    full:cabinMesh(kit,true,upholstery,polymer),simple:cabinMesh(kit,false),signs:new Map()
  })
  const shared=cabs.get(photo)
  const root=new T.LOD(),near=new T.Group(),far=shared.simple.clone()
  near.name='车厢近景'
  if(!shared.signs.has(number))shared.signs.set(number,signage(number,destination))
  near.add(shared.full.clone(),shared.signs.get(number).clone())
  const partition=new T.Mesh(new T.PlaneGeometry(1.018,1.223).rotateY(Math.PI*.5),
    new T.MeshPhongMaterial({color:0x879ba2,transparent:true,opacity:.2,
      side:T.DoubleSide,depthWrite:false,forceSinglePass:true}))
  partition.position.set(-.117,1.932,-4.479)
  near.add(partition)
  root.addLevel(near,0)
  root.addLevel(far,44,.12)
  far.visible=false
  const group=new T.Group()
  group.name='车上乘员'
  near.add(group)
  let people
  return {root,prepare(models,time){
    if(!people){
      people=occupants(group,models,id)
      people.draw(time,0,0,0)
      group.visible=false
    }
    return near
  },board(models,distance,time,v){
    group.visible=!!models&&distance<(group.visible?33:30)
    if(!group.visible)return
    people??=occupants(group,models,id)
    people.draw(time,v.steerCurve||0,v.door||0,distance)
  },clear(){
    people?.dispose()
    people=null
    group.visible=false
  }}
}
