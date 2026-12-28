import * as T from 'three'
import {parkingBodyPose} from '../../physics/parking-drive.js'
import {busWheel,coachWipers} from './bus-cab.js'
import {busInterior} from './bus-interior.js'
import {sheet,tex,label,stroke,quadBatch} from './geom.js'

const routes={
  12:[0x327957,0xb7d968,'滨河公园','05172D'],
  37:[0x11728e,0x93dad0,'明珠路站','36371D'],
  126:[0x448b4e,0xc8e168,'长青大道','61263D']
}
const sides=[-1,1],axles=[-3.255,3.42]
export const doors=[-4.555,.865]
// Just ahead of the upper projector faces, clear of the lens covers.
export const coachLightSource=Object.freeze([.949,.793,-5.54])
export function coachLampPoints(p){
  const [x,y,z]=coachLightSource
  const attitude=new T.Euler(p.gradeAngle||0,-p.yaw,p.bankAngle||0,'YXZ')
  return sides.map(d=>{
    const v=new T.Vector3(d*x,y,z).applyEuler(attitude)
    return [p.x+v.x,(p.y||0)+v.y,p.z+v.z]
  })
}
const tyre=.493,hub=.482,black=0x1b2125,trim=0x343c43,pale=0xe9eeec,rail=0xe4af38
const paint=new T.MeshPhongMaterial({vertexColors:true,specular:0x34404a,shininess:38})
const rubber=new T.MeshLambertMaterial({color:0x1c1d21,side:T.DoubleSide})

// One set of route-specific lettering shared by the front, rear and boarding
// doors. Keep physical body panels and light lenses separate from this print.
function livery(number,color,destination,registration){
  const ink='#'+color.toString(16).padStart(6,'0'),white='#ecf5e6'
  const img=sheet(1024,512,c=>{
    c.fillStyle=ink;c.fillRect(0,0,1024,512)
    stroke(c,0,0,748,111,5,'#101c1d','#394542',4)
    c.shadowColor='#ff7b2f';c.shadowBlur=12
    label(c,''+number,132,56,90,'#ff9b32',232,900)
    label(c,destination,487,55,78,'#ffb441',432,800)
    c.shadowBlur=0;c.fillStyle='#080b105e'
    for(let x=0;x<748;x+=4)c.fillRect(x,0,1,111)
    for(let y=0;y<111;y+=4)c.fillRect(0,y,748,1)
    const grad=c.createLinearGradient(0,4,0,84)
    grad.addColorStop(0,'#f5fcdf');grad.addColorStop(1,'#7bdc92')
    stroke(c,762,2,259,80,6,grad,'#1f4238',4)
    label(c,'沪A·'+registration,892,40,57,'#0c2327',242,800)
    // Rear motor hatch and skyline, with ventilation above the logo.
    for(let x of [33,356])for(let j=0;j<7;j++){
      stroke(c,x,128+j*8,272,6,3,'#162428')
      c.fillStyle='#daead87a';c.fillRect(x,134+j*8,270,1.5)
    }
    const emblem=(x,y)=>{
      c.fillStyle=white;c.beginPath();c.arc(x,y,31,0,Math.PI*2);c.fill()
      c.fillStyle=ink;c.beginPath();c.moveTo(x-23,y+8);c.quadraticCurveTo(x-14,y-21,x+21,y-18)
      c.quadraticCurveTo(x+19,y+16,x-13,y+18);c.lineTo(x+9,y-9);c.closePath();c.fill()
    }
    emblem(196,256);label(c,'明珠公交',364,256,58,white,239)
    label(c,'MZ · '+registration.slice(1,5),560,343,28,white,140,600)
    c.strokeStyle=white;c.lineWidth=4;c.beginPath()
    c.moveTo(0,446);c.quadraticCurveTo(87,410,179,441)
    c.lineTo(179,406);c.lineTo(194,396);c.lineTo(194,341);c.lineTo(203,305)
    c.lineTo(213,341);c.lineTo(213,396);c.lineTo(226,406);c.lineTo(226,449)
    for(let i=0;i<6;i++){
      const x=241+i*26,y=418-(i*17)%67
      c.lineTo(x,449);c.lineTo(x,y);c.lineTo(x+19,y);c.lineTo(x+19,449)
    }
    c.lineTo(423,449);c.quadraticCurveTo(505,350,584,449);c.lineTo(666,449);c.stroke()
    c.fillStyle=white;c.fillRect(0,461,663,5)
    c.clearRect(677,106,347,181)
    emblem(719,154);label(c,'明珠公交',880,156,58,white,235)
    label(c,'纯 电 动',846,235,43,white,165)
    for(const [i,title] of ['上车','下车'].entries()){
      stroke(c,696,295+i*88,303,77,9,'#1c3239')
      label(c,title,843,331+i*88,53,'#f7c350',154)
    }
  })
  const {quad,geometry}=quadBatch()
  const rect=(x,y,w,h)=>{
    const a=x/1024,b=1-(y+h)/512,l=(x+w)/1024,t=1-y/512
    return [a,b,l,b,l,t,a,t]
  }
  function front(x,y,z,w,h,uv){
    const d=Math.sign(z)*w*.5
    quad([x-d,y-h/2,z],[x+d,y-h/2,z],[x+d,y+h/2,z],[x-d,y+h/2,z],uv)
  }
  function side(d,y,z,w,h,uv){
    const x=d*1.259,a=z+w*.5*d,b=z-w*.5*d
    quad([x,y-h/2,a],[x,y-h/2,b],[x,y+h/2,b],[x,y+h/2,a],uv)
  }
  for(const d of sides){
    front(0,d>0?2.528:2.591,d>0?5.443:-5.306,1.716,.259,rect(3,2,740,106))
    front(0,.509,d*5.459,.541,.168,rect(762,2,259,80))
    side(d,.847,-1.215,1.49,.351,rect(683,114,335,80))
    side(d,.519,-1.215,.669,.174,rect(761,197,170,73))
  }
  for(const [i,z] of doors.entries())side(1,2.54,z,.685,.175,rect(702,300+88*i,289,69))
  front(0,1.255,5.434,1.857,1.08,rect(1,116,660,384))
  return new T.Mesh(geometry(),new T.MeshBasicMaterial({map:tex(img,false,6),alphaTest:.37}))
}

// Transparent panes reveal the driver's position, seated passengers, poles
// and the opposite kerb. Sweep reflections over one continuous window run.
function glazing(photo){
  const {quad,geometry}=quadBatch()
  for(const d of sides){
    const x=1.229*d
    const ranges=d<0?[[-5.14,5.17]]:[[-3.916,.218],[1.512,5.17]]
    for(const [a,b] of ranges){
      const lo=d<0?a:b,hi=d<0?b:a
      quad([x,1.326,lo],[x,1.326,hi],[x,2.645,hi],[x,2.645,lo])
    }
  }
  // Sloping panoramic windshield with a wrap at each A pillar.
  const edge=(i,top)=>{
    const x=1.14-i*.19
    return [x,top?2.457:1.004,(top?-5.307:-5.422)+.071*Math.pow(x/1.14,4)]
  }
  for(let i=0;i<12;i++)quad(edge(i,0),edge(i+1,0),edge(i+1,1),edge(i,1),
    [i/12,0,(i+1)/12,0,(i+1)/12,1,i/12,1])
  const material=new T.MeshPhongMaterial({
    map:photo,transparent:true,depthWrite:false,shininess:76,specular:0x465863,opacity:.42,
    side:T.DoubleSide,forceSinglePass:true
  })
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 face=normalize(vNormal);
      vec3 eye=normalize(vViewPosition);
      vec3 r=inverseTransformDirection(reflect(-eye,face),viewMatrix);
      float grazing=1.-clamp(abs(dot(eye,face)),0.,1.);
      vec2 p=vec2(.49+.43*sin(3.*r.x+5.*r.z+7.61*vMapUv.x),.858-.114*cos(4.*r.y+2.7*vMapUv.y));
      vec3 canopy=texture2D(map,clamp(p,vec2(.03,.734),vec2(.959,.966))).rgb;
      vec3 sky=vec3(.31,.43,.55)*smoothstep(.06,.8,r.y);
      diffuseColor.rgb=vec3(.027,.063,.087)+.73*canopy+sky;
      diffuseColor.a=gl_FrontFacing?clamp(.409+grazing*.526,.405,.914):.085+.18*grazing;
    `)
  }
  return new T.Mesh(geometry(),material)
}

// Build the wheel wells into the side pressing. The tyre faces sit below
// the arch lip and are free to turn without rotating the bodywork.
function sideskin(b,d,color,accent){
  const ranges=d<0?[[-5.17,5.17]]:[[-3.935,.245],[1.485,5.17]]
  for(const [a,z] of ranges){
    const path=new T.Shape()
    path.moveTo(-a*d,1.265);path.lineTo(-a*d,.224)
    for(const u of axles){
      if(u<a||u>z)continue
      path.lineTo(-(u-.566)*d,.224)
      for(let i=0;i<=18;i++){
        const angle=Math.PI*i/18
        path.lineTo(-(u-.566*Math.cos(angle))*d,hub+.566*Math.sin(angle))
      }
      path.lineTo(-(u+.566)*d,.224)
      b.add(new T.RingGeometry(.533,.566,20,1,0,Math.PI),trim,d*1.257,hub,u,d*Math.PI/2)
      for(const side of sides)b.box(d*1.253,.352,u+side*.548,.019,.259,.036,trim)
      b.box(d*1.126,.214,u+.589,.228,.281,.035,black)
    }
    path.lineTo(-z*d,.224);path.lineTo(-z*d,1.265);path.closePath()
    b.add(new T.ShapeGeometry(path),color,d*1.252,0,0,d*Math.PI/2)
    const c=(a+z)/2,l=z-a
    for(const [y,h,tone] of [[1.092,.034,accent],[1.157,.094,pale],[1.221,.024,accent],[1.297,.106,black]])
      b.box(d*1.229,y,c,.064,h,l,tone)
    b.box(d*1.213,2.727,c,.081,.168,l,black)
    b.box(d*1.224,2.831,c,.075,.072,l,color)
    b.box(d*1.228,2.865,c,.075,.027,l,accent)
    b.box(d*1.236,2.387,c,.047,.041,l,trim)
    const spans=Math.max(1,Math.round(l/1.17))
    for(let i=0;i<=spans;i++){
      const u=a+l*i/spans
      b.box(d*1.223,1.986,u,.089,1.347,.069,black)
      b.box(d*1.268,1.988,u,.011,1.322,.013,0x546262)
    }
    for(const u of [-2.603,-.31,1.756,2.703,4.18,5.05])if(u>a&&u<z){
      b.box(d*1.253,.644,u,.01,.807,.012,0x224739)
      b.box(d*1.257,.819,u+.081,.01,.068,.092,trim)
      b.box(d*1.264,.82,u+.081,.012,.019,.065,pale)
    }
  }
  for(let i=0;i<8;i++)b.box(d*1.257,.544+i*.048,4.627,.019,.027,.685,0x273c3f)
  for(const z of [-4.983,-2.487,2.651,4.961]){
    if(d>0&&z< -3.9)continue
    b.box(d*1.256,.453,z,.024,.094,.161,0x263334)
    b.box(d*1.272,.458,z,.02,.053,.125,0xfda840)
  }
}

export function busWheels(photo){
  const rings=quadBatch(),discs=quadBatch(),points=[]
  const segments=24
  for(const d of sides)for(const z of axles){
    const at=(x,r,a)=>[d*x,hub+r*Math.cos(a),z+r*Math.sin(a)]
    for(let i=0;i<segments;i++){
      const a=2*Math.PI*i/segments,e=2*Math.PI*(i+1)/segments
      for(const [x,r,X,R] of [[.932,.457,.976,tyre],[.976,tyre,1.204,tyre],[1.204,tyre,1.242,.455]]){
        rings.quad(at(x,r,a),at(x,r,e),at(X,R,e),at(X,R,a))
      }
      discs.quad(at(1.243,0,0),at(1.243,.457,a),at(1.243,.457,e),at(1.243,0,0))
      points.push([0,0],[-d*Math.sin(a),Math.cos(a)],[-d*Math.sin(e),Math.cos(e)],[0,0])
    }
  }
  const g=discs.geometry(),uv=g.attributes.uv
  const half=1.088,wheelbase=axles[1]-axles[0]
  const spinAngle={value:new T.Vector2()},front={value:new T.Vector4()}
  const heights={value:new T.Vector4(0,0,0,0)},rotation={value:new T.Vector4(0,0,0,0)}
  for(const [i,[x,y]] of points.entries())uv.setXY(i,x,y)
  const material=new T.MeshLambertMaterial({map:photo,side:T.DoubleSide}),tire=rubber.clone()
  // Keep a single draw for all four tyres and one for all four rims.
  // Pivot only the front pair around the hub, using the same inner/outer
  // steering angles for the tread, the wheel faces and their normals.
  material.onBeforeCompile=tire.onBeforeCompile=shader=>{
    shader.uniforms.roll=spinAngle
    shader.uniforms.frontRack=front
    shader.uniforms.hubLift=heights
    shader.uniforms.hubRoll=rotation
    shader.vertexShader=`
      uniform vec2 roll;
      uniform vec4 frontRack, hubLift, hubRoll;
      float busHub(vec4 values){
        return position.z<0.?(position.x<0.?values.x:values.y):(position.x<0.?values.z:values.w);
      }
    `+shader.vertexShader
      .replace('#include <uv_vertex>',`
        #include <uv_vertex>
        #ifdef USE_MAP
          float a=(roll.x-busHub(hubRoll))*sign(position.x)-roll.y;
          vMapUv=vec2(.7495,.253)+vec2(.225,.231)*(mat2(cos(a),sin(a),-sin(a),cos(a))*uv);
        #endif
      `)
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        vec2 cs=position.x<0.?frontRack.xy:frontRack.zw;
        mat2 steer=mat2(cs,vec2(-cs.y,cs.x));
        if(position.z<0.)objectNormal.xz=steer*objectNormal.xz;
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        transformed.y+=busHub(hubLift);
        if(position.z<0.){
          vec2 pivot=vec2(sign(position.x)*${half},${axles[0]});
          transformed.xz=pivot+steer*(position.xz-pivot);
        }
      `)
  }
  const tread=rings.geometry()
  return {tyres:new T.Mesh(tread,tire),rims:new T.Mesh(g,material),spin:(s,k,turn,state)=>{
    // Scheduled buses have route travel. A driven bus has four signed,
    // unwrapped wheel rotations and four independent contact heights.
    if(state?.roll){
      spinAngle.value.set(0,0)
      for(let i=0;i<4;i++)rotation.value.setComponent(i,state.roll[i]%(Math.PI*2))
    }else{
      spinAngle.value.set(s/tyre%(Math.PI*2),turn*half/tyre)
      rotation.value.set(0,0,0,0)
    }
    if(state?.roadRide)heights.value.fromArray(state.roadRide.tyres)
    else heights.value.set(0,0,0,0)
    for(const d of sides){
      const x=1-d*half*k,y=wheelbase*k,scale=1/Math.sqrt(x*x+y*y)
      front.value.setComponent(1+d,x*scale).setComponent(2+d,y*scale)
    }
  }}
}

// Leave room for the front tyre to sweep inboard at full lock. Both
// boarding thresholds stay full width outside the steering well.
function floor(b,y,w,h,l,color){
  const a=axles[0]-.59,z=axles[0]+.59
  b.box(0,y,(a-l*.5)/2,w,h,a+l*.5,color)
  b.box(0,y,axles[0],1.278,h,z-a,black)
  b.box(0,y,(z+l*.5)/2,w,h,l*.5-z,color)
}

function entranceDoors(kit){
  const b=kit()
  for(const z of [-.572,-.036])b.box(0,1.351,z,.092,2.167,.071,black)
  b.box(0,2.375,-.304,.092,.119,.606,black)
  b.box(0,.383,-.304,.092,.231,.606,trim)
  b.box(0,1.103,-.304,.068,.075,.483,rail)
  b.box(.049,.389,-.304,.033,.201,.552,0x424d4c)
  b.box(.061,1.418,-.03,.014,2.001,.021,0x798381)
  b.box(-.049,1.427,-.036,.029,2.002,.041,0x808880)
  b.tube([-.101,.85,-.099],[-.101,1.62,-.099],.018,rail)
  for(const y of [.85,1.62])b.box(-.068,y,-.09,.101,.043,.049,trim)
  const prototype=b.mesh()
  const pane=new T.Mesh(new T.PlaneGeometry(.481,1.839).rotateY(Math.PI/2),
    new T.MeshPhongMaterial({color:0x497083,side:T.DoubleSide,transparent:true,opacity:.29,
      depthWrite:false,forceSinglePass:true}))
  pane.position.set(0,1.409,-.304)
  prototype.add(pane)
  return doors.flatMap(u=>sides.map(d=>{
    const leaf=prototype.clone()
    leaf.scale.z=d
    leaf.position.set(1.215,0,u+d*.608)
    return leaf
  }))
}
function coachwork(b,color,accent){
  const {box,cyl}=b
  floor(b,.29,1.802,.306,10.643,black)
  box(0,1.014,5.239,2.312,1.571,.318,color)
  box(0,2.304,5.206,2.354,1.096,.352,black)
  box(0,.642,-5.249,2.314,.867,.296,color)
  box(0,1.106,-5.251,2.29,.212,.257,black)
  box(0,2.654,-5.192,2.306,.436,.206,black)
  // Rounded corner caps and roof rails follow the full side window band.
  for(const d of sides){
    sideskin(b,d,color,accent)
    for(const end of sides){
      const front=end<0,z=front?-5.107:5.156
      cyl(1.023*d,front?.667:.729,z,.236,.222,front?.895:1.019,color)
      if(front)cyl(1.023*d,1.148,z,.231,.236,.073,trim)
      cyl((front?1.177:1.024)*d,front?1.932:2.253,front?-5.19:z,front?.071:.22,front?.087:.226,front?1.68:1.107,black)
      cyl(1.014*d,2.848,z,.191,.219,.128,pale)
      box(d*1.111,.673,end*5.324,.159,.828,.13,trim,-d*end*.352)
    }
    box(d*1.132,1.721,-5.307,.072,1.481,.084,black,0,.079)
    // Recess each pair of projector lenses in a tall rounded bezel.
    const x=.949*d
    for(const [r,z,tint] of [[.144,-5.421,0x969d9e],[.131,-5.439,0x35424a],[.112,-5.449,black]]){
      box(x,.689,z,2*r,.331,.021,tint)
      for(const j of [-1,1])cyl(x,.689+j*.165,z,r,r,.02,tint,0,Math.PI/2)
    }
    for(const j of [-1,1]){
      cyl(x,.689+j*.104,-5.467,.079,.079,.026,0x64737b,0,Math.PI/2)
      cyl(x,.689+j*.104,-5.48,.061,.061,.027,0x25313a,0,Math.PI/2)
      b.egg(x,.689+j*.104,-5.496,.043,.043,.021,0xb5c4ca)
    }
    box(d*1.142,.707,-5.389,.093,.824,.104,color)
    box(.747*d,.848,-5.456,.224,.033,.014,pale,0,0,d*.61)
    for(let j=0;j<3;j++)cyl(d*(.492+.113*j),.556,-5.45,.013,.013,.01,black,0,Math.PI/2)
    box(1.025*d,1.236,5.397,.198,1.372,.092,black)
    box(1.025*d,1.341,5.439,.143,1.031,.026,0x9a1820)
    box(1.025*d,.723,5.44,.144,.127,.029,pale)
    box(1.025*d,.432,5.411,.177,.092,.069,0x92171d)
    box(1.042*d,2.759,5.381,.108,.062,.062,0xff5035)
    // Mirror arms are outside the blind spot at the boarding door.
    box(d*1.241,2.706,-5.191,.437,.071,.093,trim)
    box(d*1.429,2.451,-5.209,.061,.485,.068,trim)
    box(d*1.415,2.143,-5.232,.159,.438,.174,black)
    box(d*1.415,2.144,-5.134,.136,.385,.018,0x647782)
    box(d*1.179,2.888,0,.136,.106,10.367,pale)
    box(d*1.082,2.966,0,.112,.052,10.281,0xc5c8c4)
    b.tube([1.168*d,2.678,-5.205],[1.389*d,2.604,-5.229],.055,trim)
    for(const y of [1.927,2.356])b.egg(d*1.415,y,-5.231,.079,.076,.086,black)
  }
  box(0,2.909,0,2.324,.174,10.683,pale)
  box(0,3.108,.16,1.541,.281,4.464,0xdddeda)
  for(const d of sides){
    cyl(0,3.242,.16+d*1.04,.505,.511,.031,0x647278)
    for(let i=-4;i<=4;i++){
      const v=i*.1
      box(0,3.271,.16+d*1.04+v,2*Math.sqrt(.251-v*v),.017,.026,0xb7c0bb)
    }
    box(0,3.021,d*3.475,1.103,.053,1.254,0x919d9a)
    box(0,3.06,d*3.475,1.038,.063,1.196,pale)
  }
  box(0,.316,-5.393,2.137,.139,.049,black)
  box(0,.256,-5.391,1.721,.033,.059,0x78898b)
  floor(b,.325,2.22,.157,10.79,black)
  box(0,.727,-5.409,2.192,.696,.066,0x20252a)
  box(0,.791,-5.452,1.336,.033,.021,pale)
  box(0,.351,-5.422,2.179,.073,.064,pale)
  for(let i=-4;i<=4;i++)box(i*.072,.912,-5.449,.041,.031,.01,0x9da6a8)
  box(0,.323,0,.604,.201,10.896,black)
  box(0,1.255,5.399,1.899,1.126,.046,0x253032)
  box(0,2.525,5.423,1.742,.304,.03,black)
  box(0,2.59,-5.295,1.734,.302,.018,black)
  for(const z of doors){
    box(1.168,2.552,z,.17,.226,1.277,black)
    box(1.168,2.805,z,.17,.269,1.278,color)
    box(1.085,.375,z,.346,.083,1.26,trim)
    box(1.246,.407,z,.039,.036,1.254,rail)
  }
}

function rearWindow(photo){
  const {geometry,quad}=quadBatch()
  // Only the rear glass of the existing transit atlas. The number,
  // destination display, plate, motor hatch and lamp lenses have real depth.
  quad([-1.145,1.839,5.392],[1.145,1.839,5.392],[1.145,2.831,5.392],[-1.145,2.831,5.392],
    [.021,.297,.478,.297,.478,.491,.021,.491])
  return new T.Mesh(geometry(),new T.MeshLambertMaterial({map:photo,emissive:0x090e10}))
}

function lights(kit){
  const bright=b=>new T.Mesh(b.geometry(),new T.MeshBasicMaterial({vertexColors:true}))
  const red=kit(),running=kit()
  const blink=sides.map(d=>{
    const amber=kit()
    amber.box(d*1.025,1.535,5.467,.126,.163,.011,0xffa522)
    amber.box(d*1.105,.714,-5.463,.027,.218,.014,0xffaf24)
    amber.box(d*1.28,.448,-2.48,.013,.061,.153,0xffaf24)
    for(let i=0;i<8;i++)red.box(d*1.025,.903+i*.057,5.469,.107,.036,.012,0xff3c2a)
    running.box(d*.949,.957,-5.464,.126,.019,.018,0xf7feff)
    running.box(d*1.025,1.136,5.457,.023,.513,.009,0xf41517)
    return bright(amber)
  })
  red.box(0,2.823,5.421,.692,.053,.026,0xff3224)
  return {blink,red:bright(red),running:bright(running)}
}
// Only a coach taken over by the player needs these controls. The second
// pair of projectors joins the first at high beam, in the same draw.
function controlledLamps(kit,base){
  const front=kit(),reverse=kit(),fog=kit()
  const [x,h]=coachLightSource
  for(const y of [h,.585])for(const d of sides)
    front.egg(x*d,y,-5.496,.047,.047,.023,0xe7f6ff)
  for(const d of sides){
    reverse.box(d*1.025,.723,5.457,.119,.087,.006,0xfff8eb)
    fog.box(d*1.025,.432,5.448,.149,.054,.006,0xff2314)
  }
  const material=new T.MeshBasicMaterial({vertexColors:true})
  const [beam,white,red]=[front,reverse,fog].map(b=>new T.Mesh(b.geometry(),material))
  base.add(beam,white,red)
  return (level,rearFog,reversing)=>{
    beam.visible=level>0
    beam.geometry.setDrawRange(0,beam.geometry.index.count*(level===2?1:.5))
    white.visible=!!reversing
    red.visible=beam.visible&&!!rearFog
  }
}
export function cityBus(kit,number,photo,id,upholstery,polymer){
  const base=new T.Group(),[color,accent,dest,serial]=routes[number]
  const fleetNumber=(Number(serial.slice(0,5))+id*113)%100000
  const plate=String(fleetNumber).padStart(5,'0')+'D'
  base.name='公交 '+number+' 路'
  const b=kit()
  coachwork(b,color,accent)
  const inside=busInterior(kit,photo,number,dest,id,upholstery,polymer)
  base.add(inside.root)
  base.userData.prepareCabin=inside.prepare
  base.userData.board=inside.board
  base.userData.clearRiders=inside.clear
  const body=b.mesh()
  body.material=paint
  const {tyres,rims,spin}=busWheels(photo),leaves=entranceDoors(kit)
  const lightsSet=lights(kit),wheel=busWheel(kit),wipers=coachWipers(kit)
  base.add(wheel.axis,...wipers)
  let lamps
  base.userData.headlampLevel=(level,fog,reversing)=>{
    if(!lamps&&!level&&!reversing)return
    lamps??=controlledLamps(kit,base)
    lamps(level,fog,reversing)
  }
  base.userData.instruments=(degrees,stroke=0,bits)=>{
    wheel.rim.rotation.z=-degrees*Math.PI/180
    for(const arm of wipers)arm.children[0].rotation.z=.021+stroke*1.23
    if(bits!=null)for(let i=0;i<2;i++)lightsSet.blink[i].visible=!!(bits&(1<<i))
  }
  const shadow=new T.Mesh(new T.PlaneGeometry(3.03,11.66).rotateX(-Math.PI/2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    vertexShader:'varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p;void main(){vec2 d=max(abs(p)-vec2(.304,.393),0.);gl_FragColor=vec4(.009,.011,.017,.74*(1.-smoothstep(.0,.122,length(d*vec2(.81,1.36)))));}'
  }))
  shadow.position.y=.006
  // Keep the root as the frame of the driver, passengers, doors,
  // displays and mirrors. Cancel its suspension motion for the wheels
  // and their shadow before adding individual hub travel in the shader.
  const ground=new T.Group(),roadAttitude=new T.Euler(),roadRotation=new T.Quaternion()
  ground.name='公交轮组'
  ground.add(tyres,rims,shadow)
  base.add(body,ground,glazing(photo),rearWindow(photo),livery(number,color,dest,plate),...leaves,
    lightsSet.red,lightsSet.running,...lightsSet.blink)
  base.userData.drive=(distance,brake,time,signal=0,door=0,curve=0,turn=0,middle=door,state)=>{
    if(state){
      const p=state.pose,q=parkingBodyPose(state,{view:0})
      base.position.set(q.x,q.y,q.z)
      base.rotation.set(q.gradeAngle,-q.yaw,q.bankAngle,'YXZ')
      ground.quaternion.setFromEuler(roadAttitude.set(p.gradeAngle,-p.yaw,p.bankAngle,'YXZ'))
      ground.position.set(p.x-q.x,p.y-q.y,p.z-q.z)
      const inverse=roadRotation.copy(base.quaternion).invert()
      ground.position.applyQuaternion(inverse)
      ground.quaternion.premultiply(inverse)
    }else{
      ground.position.set(0,0,0)
      ground.quaternion.identity()
    }
    spin(distance,curve,turn,state)
    base.userData.instruments(Math.atan(curve*6.675)*22.5*180/Math.PI)
    lightsSet.red.visible=!!brake
    const phase=time%1.06<.53,travel=Math.min(1,Math.max(0,door))
    for(let i=0;i<2;i++){
      lightsSet.blink[i].visible=phase&&(signal===sides[i]||signal===3)
      const angle=sides[i]*travel*1.495
      leaves[i].rotation.y=angle
      leaves[i+2].rotation.y=sides[i]*Math.min(1,Math.max(0,middle))*1.495
    }
  }
  base.userData.drive(0,false,0)
  return base
}
