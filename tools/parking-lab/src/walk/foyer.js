import * as T from 'three'
import {heroPeople} from '../scenes/city/hero-people.js'
import {loadCityModels} from '../scenes/city/city-assets.js'
import {kit} from '../scenes/city/people.js'

export const floorShift=-42
const cream=0xe1dacf,trim=0x433e37,ink=0x282725,glass=0x739390,bronze=0x936b42,light=0xfff1cc
const front=12.815,half=5.514
export function inFoyer(x,z,r,lens){
  if(Math.abs(x)>half-r||z<1.232+r||z>front-r)return false
  for(const s of [-1,1]){
    if(Math.hypot(x-s*3.27,z-4.647)<r+.43||Math.hypot(x-s*3.27,z-8.326)<r+.456)return false
  }
  if(Math.abs(x)>4.672-r&&z>2.392-r&&z<11.387+r)return false
  if(Math.abs(Math.abs(x)-3.27)<r+.4&&Math.abs(z-6.49)<r+1.17)return false
  if(Math.hypot(x-2.874,z-6.27)<r+.32||Math.hypot(x+4.41,z-9.28)<r+.34)return false
  return Math.abs(x)>1.292+r||z<11.074-r
}

function palm(b,x,z,size){
  const {cyl,tube,add}=b
  cyl(x,.331,z,.4,.287,.66,cream)
  cyl(x,.65,z,.417,.395,.065,bronze)
  cyl(x,.692,z,.388,.383,.033,0x433929)
  cyl(x,.085,z,.302,.288,.026,bronze)
  for(let i=0;i<21;i++){
    const yaw=i*2.399,c=Math.cos(yaw),s=Math.sin(yaw)
    const h=(.539+.862*(i%7)/7)*size
    const v=.061+.24*(1-(i%7)/8)
    const foot=[x+.089*c,.674,z+.089*s],stem=[x+v*c,.714+.583*h,z+v*s]
    tube(foot,stem,.008,0x567447)
    const g=new T.PlaneGeometry(1,1,4,13),p=g.attributes.position
    for(let j=0;j<p.count;j++){
      const u=p.getX(j)*2,t=p.getY(j)+.5
      const width=Math.sin(Math.PI*t)**.711*.093
      const h1=t*(.67*h-.148*t**3)-.015*Math.abs(u)
      const arc=.34*t**1.36+.041*t+.024*u*u
      p.setXYZ(j,c*arc-s*width*u,h1,s*arc+c*width*u)
    }
    g.computeVertexNormals()
    add(g,[0x294e31,0x4d773e,0x33653d,0x446734][i%4],...stem)
  }
}

function stone(){
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.469})
  mat.onBeforeCompile=shader=>{
    // The hall and all its lamps move together when the lift changes
    // floors. Keep the reflected sight line in the hall's local frame.
    const varying='varying vec3 stonePoint,stoneRay;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      stonePoint=position;
      stoneRay=position+modelMatrix[3].xyz-cameraPosition;
    `)
    shader.fragmentShader=varying+`
      float downlights(vec2 hit,float x){
        float z=clamp(round((hit.y-1.96)/1.176),0.,9.)*1.176+1.96;
        vec2 d=vec2(abs(hit.x)-x,hit.y-z);
        return .031/(.055+dot(d,d));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=stonePoint;
      float grain=fract(sin(dot(floor(812.*p),vec3(.168,.289,.454)))*48151.781);
      diffuseColor.rgb*=.948+grain*.098;
      vec2 tile=(p.xz+vec2(.58,.51))/1.16;
      vec2 footprint=max(fwidth(tile),vec2(.001));
      if(abs(p.y-.002)<.0005){
        vec2 line=abs(fract(tile+.5)-.5);
        vec2 joint=(1.-smoothstep(vec2(.0),footprint+.002,line))*min(vec2(1.),.004/footprint);
        float slab=fract(sin(dot(floor(tile),vec2(73.16,51.13)))*28437.37);
        float shade=.94+.078*slab-.32*max(joint.x,joint.y);
        float x=abs(p.x);
        float edge=min(5.49-x,min(p.z-1.13,12.76-p.z));
        float seats=length(vec2(x-3.27,max(0.,abs(p.z-6.49)-1.16)));
        float pot=length(vec2(x-3.27,min(abs(p.z-4.647),abs(p.z-8.326))));
        float desk=length(max(abs(p.xz-vec2(0.,11.546))-vec2(1.23,.43),0.));
        shade*=.53+.47*smoothstep(.21,.84,min(seats,pot+.06));
        shade*=.47+.53*smoothstep(.0,.59,min(edge,desk));
        // Intersect the reflected view with the strip and both recessed
        // lamp rows. Soft lobes mimic honed stone without another camera.
        vec2 ray=stoneRay.xz/max(.09,-stoneRay.y);
        vec2 hit=p.xz+3.646*ray;
        vec2 d=vec2(abs(hit.x)-2.321,max(0.,abs(hit.y-7.04)-6.364));
        float sheen=.018/(.043+dot(d,d))
          +downlights(p.xz+3.816*ray,1.861)+downlights(p.xz+3.328*ray,3.581);
        diffuseColor.rgb*=shade*(vec3(1.)+vec3(1.,.923,.744)*sheen);
      }
    `)
  }
  return mat
}

function boutique(b,k,x,z,d){
  const cloth=[0xab4936,0x303f53,0xa39279,0xe1cda8,0x37443f,0xc79245]
  for(const i of [-1,1]){
    b.tube([x,.194,z+1.03*i],[x,1.797,z+1.03*i],.017,bronze)
    b.box(x,.171,z+1.03*i,.43,.035,.217,trim)
  }
  b.tube([x,1.798,z-1.047],[x,1.798,z+1.047],.02,bronze)
  for(let i=-5;i<=5;i++){
    const a=z+i*.176,h=i%3?.73:.958,c=cloth[(i+7)%cloth.length]
    b.tube([x,1.791,a],[x,1.684,a],.008,bronze)
    for(const s of [-1,1]){
      b.tube([x,1.684,a],[x+.234*s,1.536,a],.011,0xb0896a)
      b.tube([x+.174*s,1.501,a],[x+.293*s,1.136,a+.021],.059,c,10,.051)
    }
    b.add(new T.CylinderGeometry(.175,.23,h,16).scale(1,1,.27),c,x,1.589-h/2,a)
  }
  k.box(x+1.168*d,2.582,z,.069,.061,2.434,light)
}

function cafe(b,k,x,z,d){
  b.box(x,.593,z,.761,1.041,3.28,0x463931)
  b.box(x,1.132,z,.792,.057,3.36,0xc4b89d)
  for(let i=-22;i<=22;i++)b.box(x-d*.39,.588,z+i*.072,.055,.938,.064,i%2?0x805539:0x98694a)
  k.box(x-d*.427,1.072,z,.013,.026,3.266,0xffddaa)
  b.box(x,1.35,z+.95,.458,.416,.708,ink)
  b.box(x,1.543,z+.95,.478,.107,.76,0x78777a)
  for(const u of [-.26,0,.26]){
    b.cyl(x-d*.117,1.628,z+.95+u,.047,.052,.097,cream)
    b.cyl(x-d*.167,1.405,z+.95+u,.025,.018,.164,0x97928d)
    b.cyl(x-d*.178,1.197,z+.95+u,.047,.038,.112,0xada591)
  }
  for(let i=-1;i<=1;i++){
    b.box(x,1.323+.176*i,z-.594,.563,.023,1.58,0x7d796a)
    for(let j=-3;j<=3;j++){
      const color=[0xd7af64,0xa36943,0x87563a][i+1]
      b.egg(x-d*.091,1.392+.176*i,z-.594+.205*j,.083,.06,.069,color)
    }
  }
  for(const a of [-1.37,.191])b.box(x,1.343,z+a,.537,.404,.012,glass)
}

export function mall(label){
  const group=new T.Group(),b=kit(),k=kit()
  group.name='1F shopping arcade'
  b.box(0,-.036,7.251,16.09,.076,13.582,0xb4a999)
  b.box(0,3.95,6.7,16.1,.2,14,0xb1a99c)
  b.box(0,3.044,1.035,15.93,1.488,.121,cream)
  for(const d of [-1,1]){
    b.box(d*4.173,1.109,1.12,5.325,2.326,.132,cream)
    b.box(d*5.646,1.706,7.086,.09,3.766,12.188,0xd7cbbc)
    b.box(d*5.5,.11,7.086,.095,.221,12.091,trim)
    b.box(d*5.472,1.423,6.911,.129,2.589,9.26,0x473d35)
    for(const z of [2.677,6.914,11.172]){
      b.box(d*5.342,1.749,z,.391,3.492,.429,0xb9afa2)
      b.box(d*5.124,1.732,z,.024,3.406,.054,bronze)
    }
    for(const z of [4.87,9.072]){
      b.box(d*5.454,2.457,z,.225,.603,3.757,d===1?0x5e412f:0x223731)
      b.box(d*5.31,.138,z,.526,.234,3.799,0x76695a)
      k.box(d*5.315,2.171,z,.134,.047,3.753,light)
      label(group,d*5.335,2.511,z,2.464,.375,d===1?
        ['#5e412f',[z<6?'P A L E T T E':'北 岸   STUDIO',.5,.5,.537]]:
        ['#223731',[z<6?'谷 岩    B A K E':'云 林   COFFEE',.5,.5,.529]],-d*Math.PI*.5)
      if(d===1)boutique(b,k,d*5.146,z,d)
      else cafe(b,k,d*5.146,z,d)
    }
    b.box(3.27*d,.065,6.49,.54,.13,2.115,0x37261e)
    b.box(3.27*d,.268,6.49,.713,.377,2.265,0x75563e)
    for(let i=-4;i<=4;i++)b.box(3.27*d+.077*i,.475,6.49,.072,.061,2.283,i%2?0xac774d:0x9d6943)
    for(const z of [4.647,8.326])palm(b,d*3.27,z,1.187)
    b.box(d*4.233,3.572,7.131,3.71,.464,12.839,cream)
    b.box(d*2.357,3.531,7.04,.025,.324,12.738,bronze)
    k.box(d*2.321,3.648,7.04,.077,.059,12.728,light)
    for(let j=0;j<=9;j++){
      const z=1.96+1.176*j
      k.cyl(d*3.581,3.33,z,.087,.081,.025,light)
      k.cyl(d*1.861,3.818,z,.064,.074,.039,light)
    }
    b.box(1.88*d,.007,6.957,.075,.009,11.656,0x967e55)
  }
  b.box(0,1.905,front+.084,12.21,3.802,.17,0xd2c6af)
  for(let i=-19;i<=19;i++)b.box(.21*i,1.754,front-.012,.154,3.489,.101,i%2?0x885c3c:0x986844)
  label(group,0,2.155,front-.077,4.71,1.136,['#224039',['观   澜   里',.5,.389,.424],['G U A N L A N    G A L L E R I A',.5,.775,.111,'#d6b889']],Math.PI)
  b.box(0,.55,11.546,2.457,1.09,.857,0xbba891)
  b.box(0,1.106,11.546,2.556,.043,.921,cream)
  k.box(0,1.04,11.089,2.464,.038,.03,light)
  label(group,0,.621,11.104,1.316,.309,['#bba891',['服 务 台    INFO',.5,.5,.397,'#3b372e']],Math.PI)
  b.box(.643,1.146,11.541,.221,.016,.143,trim)
  b.box(.643,1.22,11.541,.055,.172,.054,ink)
  b.box(.643,1.374,11.54,.441,.268,.03,ink,0,-.105)
  b.box(.643,1.374,11.53,.315,.186,.059,trim,0,-.105)
  b.box(.643,1.375,11.505,.064,.013,.008,bronze)
  for(let i=0;i<3;i++){
    const y=1.16+i*.073
    b.box(-.739,y,11.41+.046*i,.463,.082,.061,bronze)
    for(const d of [-1,0,1])b.box(-.739+.145*d,y+.117,11.418+.046*i,.132,.178,.028,[0xb96646,cream,0x254940][d+1],0,.106)
  }
  for(const s of [-1,1]){
    b.tube([s*1.31,3.93,5.67],[s*1.31,2.858,5.67],.015,trim)
    b.box(s*1.571,2.753,5.679,.023,.403,.135,bronze)
  }
  b.box(0,2.753,5.679,3.141,.413,.115,trim)
  for(const d of [-1,1])
    label(group,0,2.753,5.679+d*.064,3.126,.398,d===-1?
      ['#242826',['←  潮流服饰     1F     轻食咖啡  →',.5,.49,.42]]:
      ['#242826',['停车场    ↑    客梯    LIFT',.5,.49,.473]],d<0?Math.PI:0,784)
  const main=b.mesh()
  main.material=stone()
  const glow=k.mesh()
  glow.material=new T.MeshBasicMaterial({vertexColors:true})
  group.add(main,glow)
  return group
}

// Only load the three existing city rigs once the passenger enters the
// lift. There is no extra download while practising in the garage.
export function visitors(group){
  let actors
  const models=loadCityModels(assets=>{actors=heroPeople(group,assets)},new Set(['mei','elder','casual']))
  return {
    draw(time,x,z){
      if(!actors)return
      actors.begin()
      const welcome=Math.max(0,1-Math.hypot(x,z-11)/3)
      const glance=Math.sin(time*.76)
      actors.add('mei',91,{x:.021,y:.008,z:12.283,yaw:0},welcome*x*.45,time,0,0,glance*.096,
        {nod:welcome*.185*Math.max(0,Math.cos(time*1.5))**4})
      actors.add('elder',48,{x:3.126,y:.006,z:6.27,yaw:0},-1.573,time,0,0,.095*glance,
        {sit:1,seatHeight:.503,phone:.8})
      actors.add('casual',52,{x:-4.41,y:.008,z:9.28,yaw:0},-1.485,time,0,0,glance*.251,
        {bag:true,nod:.103})
      actors.end()
    },
    dispose(){actors?.dispose();models.dispose()}
  }
}
