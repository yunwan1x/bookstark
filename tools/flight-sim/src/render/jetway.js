import * as T from 'three'
import {group,mesh,randomSequence} from './primitives.js'
import {structural,surfaceBatch} from './structures.js'
import {pools} from './apron.js'
import {bridgeFinish,soffit,diffuser} from './bridge-finishes.js'
import {canvas} from './terrain.js'

const white=0xe5e3da,stone=0xbfbfb8,silver=0x909da3,brushed=0xcad2d5
const charcoal=0x283740,seal=0x252b31,black=0x161d22,yellow=0xe9a730
const halfPi=Math.PI*.5,deck=4.96

// Keep the deck at the exact walking height through the telescope joints.
// In each run lateral (u) is camera left while looking towards the aircraft.
const ramp=(u,h,t)=>[-12+u,5.6-.64*t/23.8+h,-54+t]
const elbow=(u,h,t)=>[-12+u,deck+h,-30.2+t]
const cab=(u,h,t)=>[-10.56+t,deck+h,-27.7-u]

function hardware(root,maps){
  const sets=new Map()
  const upright=new T.Vector3(0,1,0)
  function place(kind,tint,centre,size,rotation){
    if(!sets.has(kind))sets.set(kind,[])
    const matrix=new T.Matrix4().compose(new T.Vector3(...centre),rotation,new T.Vector3(...size))
    sets.get(kind).push([matrix,tint])
  }
  function block(p,u,h,t,w,v,d,tint,kind='skin'){
    const rotation=new T.Quaternion().setFromEuler(new T.Euler(
      p===ramp?Math.atan(.64/23.8):0,p===cab?halfPi:0,0,'YXZ'))
    place(kind,tint,p(u,h,t),[w,v,p===ramp?d*Math.hypot(1,.64/23.8):d],rotation)
  }
  function link(a,b,d,tint,kind='pipe',width=d){
    const axis=new T.Vector3(...b).sub(new T.Vector3(...a))
    const centre=a.map((x,i)=>(x+b[i])*.5)
    const length=axis.length()
    const rotation=new T.Quaternion().setFromUnitVectors(upright,axis.normalize())
    place(kind,tint,centre,[width,length,d],rotation)
  }
  function finish(wet){
    const cube=new T.BoxGeometry()
    for(const [kind,list] of sets){
      const round=kind==='pipe'||kind==='round'
      const geo=round?new T.CylinderGeometry(.5,.5,1,kind==='pipe'?20:32):cube
      const metal=kind==='steel'||round
      const mat=kind==='soffit'?soffit(maps,wet):
        kind==='light'?diffuser():
        bridgeFinish(maps,metal?'alloy':'polymer',{roughness:metal?.42:.64,metalness:metal?.63:.08})
      if(wet&&kind==='skin'){
        // Low indirect light from the strips under the canopy.
        mat.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
            'outgoingLight+=diffuseColor.rgb*vec3(.14,.13,.108);\n#include <opaque_fragment>')
        }
        mat.customProgramCacheKey=()=>'jetway-night'
      }
      const batch=new T.InstancedMesh(geo,mat,list.length)
      batch.name='Boarding bridge '+kind
      list.forEach(([matrix,tint],i)=>{
        batch.setMatrixAt(i,matrix)
        batch.setColorAt(i,new T.Color(tint))
      })
      if(kind!=='light')structural(batch)
      root.add(batch)
    }
  }
  return {block,link,finish}
}

// Powder-coated frames and clear laminated panels. The lightly printed
// safety dots and edge tint are in pane UVs; reflections use the airport
// environment probe and the eye direction rather than a wall photograph.
function glazing(root,sheet,wet){
  const glass=sheet.geometry()
  const {position,uv}=glass.attributes
  const extent=[]
  for(let i=0;i<position.count;i+=4){
    const corner=j=>new T.Vector3().fromBufferAttribute(position,i+j)
    const w=corner(0).distanceTo(corner(1)),h=corner(3).y-corner(0).y
    for(let j=0;j<4;j++){
      extent.push(w,h)
      uv.setXY(i+j,uv.getX(i+j)*w,uv.getY(i+j)*h)
    }
  }
  glass.setAttribute('paneSize',new T.Float32BufferAttribute(extent,2))
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
    roughness:.113,metalness:.36,transparent:true,opacity:wet?.18:.14,
    depthWrite:false,envMapIntensity:wet?1.35:1.03,forceSinglePass:true})
  mat.onBeforeCompile=shader=>{
    const inputs='varying vec2 pane,extent; varying vec3 bridgeEye,bridgeNormal;\n'
    shader.vertexShader='attribute vec2 paneSize;\n'+inputs+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      pane=uv; extent=paneSize;
      bridgeEye=(-mvPosition.xyz)*mat3(modelViewMatrix);
      bridgeNormal=normal;`)
    shader.fragmentShader=inputs+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float grazing=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
      vec2 border=min(pane,extent-pane);
      float edgeDist=min(border.x,border.y);
      float sealTint=1.-smoothstep(.048,.104,edgeDist);
      // 23 mm ceramic dots at a fixed height on full-height lights only.
      // Fade below pixel size, including when the glass is edge-on.
      vec2 cell=vec2(mod(pane.x-extent.x*.5+.045,.09)-.045,pane.y-1.12);
      float blur=min(.03,.5*length(fwidth(pane)));
      float ink=(1.-smoothstep(.009-blur,.014+blur,length(cell)))
        *(1.-smoothstep(.009,.029,blur))*step(2.,extent.y)*smoothstep(.04,.08,edgeDist);
      // Project the two ceiling diffusers and the rail back into each
      // pane. The change in axis at the elbow is in the local normal.
      vec3 eye=normalize(bridgeEye);
      float lateral=max(.001,abs(dot(eye,bridgeNormal)));
      float paneHeight=mix(.849,.151,step(2.,extent.y))+pane.y;
      float above=(2.385-paneHeight)*lateral/max(.01,-eye.y);
      float aa=min(.07,fwidth(above)*.5);
      float strip=1.-smoothstep(.04,.065+aa,min(abs(above-.605),abs(above-2.197)));
      strip*=smoothstep(.015,.14,-eye.y);
      float rail=abs(paneHeight-.121*eye.y/lateral-.968);
      float railGlow=.45*(1.-smoothstep(.013,.032+min(.065,fwidth(rail)),rail));
      float glint=max(strip,railGlow);
      diffuseColor.a+=.25*grazing+.136*sealTint+.4*ink+.185*glint;
      outgoingLight+=vec3(.82,.87,.85)*glint;
      outgoingLight=mix(outgoingLight,vec3(.74,.82,.81),ink*.87);
      outgoingLight+=vec3(.046,.073,.083)*grazing;
      outgoingLight*=mix(vec3(1.),vec3(.29,.54,.49),sealTint);
      #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey=()=>'bridge-glazing'
  mesh(root,glass,mat).name='Laminated safety glass'
}

// Neutral wool is dyed in the vertex colours. The cabin carpet swatch
// already contains a blue dye. Keep the bridge a quieter graphite blue.
function walkingSurface(root,{floor,skirting,wet},maps){
  const options={vertexColors:true,side:T.DoubleSide,metalness:0,roughness:.94}
  const mat=bridgeFinish(maps,'wool',options)
  const geometry=floor.geometry()
  const {uv}=geometry.attributes
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.8,uv.getY(i)*1.8)
  geometry.setAttribute('skirting',new T.Float32BufferAttribute(skirting,2))
  mat.onBeforeCompile=shader=>{
    const vary='varying vec2 wallDist,walkMetres;\n'
    shader.vertexShader='attribute vec2 skirting;\n'+vary+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      wallDist=skirting; walkMetres=uv/1.8;`)
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float wall=min(wallDist.x,wallDist.y);
      float shade=smoothstep(.17,.44,wall);
      float lane=abs(walkMetres.x+.06*sin(1.25*walkMetres.y));
      float wear=1.-smoothstep(.06,.32,abs(lane-.39));
      float pile=sin(1070.*walkMetres.x)*(1.-smoothstep(.001,.005,fwidth(walkMetres.x)));
      outgoingLight*=.49+.51*shade+.069*wear+.062*pile;
      outgoingLight+=diffuseColor.rgb*(.36+.64*shade)*${wet?'.22':'.061'};
      #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey=()=>'bridge-wool-'+wet
  const obj=mesh(root,geometry,mat)
  obj.receiveShadow=true
  obj.name='Bridge woven carpet'
}

function supports(root,{block:B,link:L}){
  const at=(x,y,z)=>[x,y,z]
  // Rotunda pin, concrete foot and the annular bearing below the throat.
  for(const [lo,hi,d,col] of [[.012,.32,2.37,silver],[.32,.54,1.76,charcoal],[.54,4.28,1.44,stone],
    [4.28,4.62,1.82,silver],[4.62,4.89,2.71,seal],[4.89,5.29,3.28,white]]){
    L([-12,lo,-52.16],[-12,hi,-52.16],d,col,'round')
  }
  for(let j=0;j<16;j++){
    const a=j*Math.PI/8,x=-12+.96*Math.cos(a),z=-52.16+.96*Math.sin(a)
    L([x,.32,z],[x,.389,z],.094,charcoal)
  }
  const z=-30.9
  B(at,-12,.823,z,3.1,.392,.477,charcoal)
  B(at,-12,4.481,z,3.53,.273,.697,silver)
  for(const side of [-1,1]){
    const x=-12+side*1.22
    L([x,1,z],[x,4.56,z],.286,brushed,'round')
    for(const [lo,hi,d,col] of [[.73,1.11,.64,seal],[1.11,3.49,.452,white],[3.49,3.65,.527,charcoal],
      [3.65,3.731,.399,silver],[4.19,4.411,.466,stone]])L([x,lo,z],[x,hi,z],d,col,'round')
    L([x,1.5,z],[x-side*.778,.96,z],.167,stone,'skin')
    L([x+.25*side,1,z],[x+.25*side,3.68,z],.063,seal)
    L([x+.25*side,3.68,z],[x,4.295,z],.059,seal)
    B(at,x,.64,z,1.01,.419,1.39,yellow)
    B(at,x,.827,z,1.061,.093,1.47,charcoal)
    for(let i=-3;i<=3;i++){
      L([x+side*.511,.48,z+.164*i-.076],[x+side*.511,.8,z+.164*i+.076],.077,black,'skin',.02)
    }
    for(const axle of [-.42,.42]){
      for(const wheel of [-1,1]){
        const cx=x+wheel*.328
        const hub=(start,end,d,col)=>L([cx+wheel*start,.371,z+axle],[cx+wheel*end,.371,z+axle],d,col,'round')
        hub(-.152,.152,.74,black)
        hub(.152,.18,.423,brushed)
        hub(.18,.185,.326,charcoal)
        hub(.185,.21,.208,silver)
        for(let i=0;i<8;i++){
          const angle=i*Math.PI/4,y=.371+.133*Math.sin(angle),v=z+axle+.133*Math.cos(angle)
          L([cx+wheel*.182,y,v],[cx+wheel*.204,y,v],.037,brushed)
        }
      }
    }
    B(at,x,1.284,z-.253,.29,.306,.097,silver)
    B(at,x,1.314,z-.309,.183,.084,.024,seal)
  }
  pools(root,[[-12,-52.16,4.5,4.5],[-12,z,5.86,3.33],[-12,-40.7,6.3,29.4],
    [-8.5,-27.7,13.1,5.4],...[-1,1].map(s=>[-12+1.22*s,z,2.76,2.78])])
}

// The telescoping tunnel has successively wider steel sleeves. The two
// open sides at the bend meet a short horizontal passenger cabin.
function tunnel(parts,p,from,to,count,half,sides,offset){
  const {block:B,link:L,panes,floor,skirting,wet,rand}=parts
  const span=to-from,t=(from+to)/2,pitch=span/count
  const unit=(u,h,s,w,v,d,col,kind)=>B(p,u,h,s,w,v,d,col,kind)
  const lamp=wet?0xffedcb:0xfff8e8
  unit(0,-.149,t,half*2+.16,.288,span,stone)
  unit(0,2.508,t,half*2+.184,.156,span,0xe8e5da,'soffit')
  for(let j=0;j<count;j++){
    const a=from+j*pitch,b=a+pitch,m=(a+b)*.5
    for(let k=0;k<2;k++){
      const r=a+pitch*k*.5,s=r+pitch*.5
      // No skirting across the opening at the turn.
      for(const u of [-half,-half,half,half])skirting.push(u+half,sides.includes(1)?half-u:4)
      const col=rand()>.5?0x818a8c:0x7c8587
      floor.quad(p(-half,0,r),p(-half,0,s),p(half,0,s),p(half,0,r),col,
        [-half,r+offset,-half,s+offset,half,s+offset,half,r+offset])
    }
    unit(0,2.429,a,half*2,.007,.013,silver)
    unit(0,2.426,m,1.287,.008,.019,0x7d8589)
    for(const side of [-1,1]){
      unit(side*.638,2.426,m,.016,.011,pitch-.013,0x78838b)
      unit(side*.661,2.419,m,.022,.018,pitch-.027,brushed)
      unit(side*.716,2.413,m,.059,.022,pitch-.19,0x9aabae)
    }
    unit(0,2.574,m,half*2+.11,.101,.086,brushed)
    // Recessed diffusers and narrow perforated returns share an aluminium extrusion.
    for(const side of [-1,1]){
      const u=side*.796,d=pitch-.216
      unit(u,2.412,m,.172,.037,d+.044,silver)
      unit(u,2.392,m,.136,.009,d,0x707877,'steel')
      unit(u,2.385,m,.108,.009,d-.038,lamp,'light')
      unit(side*1.16,2.415,m,.184,.034,pitch-.049,stone)
      unit(side*1.16,2.395,m,.123,.011,pitch-.088,black)
      for(const sign of [-1,1])unit(side*1.16+sign*.025,2.387,m,.018,.018,pitch-.10,brushed,'steel')
      unit(side*1.046,-.345,m,.236,.221,pitch,0x626f78)
    }
    if(j%3===1){
      unit(0,2.423,m,.814,.017,.538,silver)
      unit(0,2.412,m,.792,.014,.51,white)
      for(const sign of [-1,1])unit(sign*.346,2.403,m,.025,.01,.085,0x636968)
    }
    for(const side of sides){
      const x=side*half,outer=x+.093*side
      const tint=rand()>.46?0x849fa8:0x90aeb4
      panes.quad(p(x,.151,a),p(x,.151,b),p(x,2.319,b),p(x,2.319,a),tint)
      const rise=j%2===0
      L(p(outer,rise?.19:2.29,a+.036),p(outer,rise?2.29:.19,b-.036),.101,stone,'skin')
      // Satin handrail with a sliding ferrule over each bay joint.
      const handle=x-side*.121
      L(p(handle,.968,a),p(handle,.968,b),.046,brushed)
      if(j>0)L(p(handle,.968,a-.026),p(handle,.968,a+.026),.051,silver)
      for(const k of (j===count-1?[a,b]:[a])){
        unit(x,1.234,k,.142,2.298,.066,white)
        // Captured glazing bead, EPDM gasket and a recessed screw channel.
        unit(x,1.245,k,.043,2.053,.092,seal)
        unit(x-side*.073,1.245,k,.009,2.057,.05,0x697377)
        unit(x-side*.079,1.245,k,.007,2.057,.036,brushed,'steel')
        L(p(x-side*.073,.882,k),p(x-side*.121,.95,k),.025,silver)
        L(p(x-side*.071,.882,k),p(x-side*.088,.882,k),.055,brushed)
      }
    }
  }
  for(const side of sides){
    const x=side*half
    unit(x,.108,t,.189,.216,span,stone)
    unit(x,2.354,t,.215,.152,span,white)
    for(const [h,dir] of [[.216,1],[2.278,-1]]){
      unit(x,h+.012*dir,t,.047,.026,span,seal)
      unit(x-side*.047,h+.008*dir,t,.05,.018,span,brushed,'steel')
    }
    unit(x-side*.106,.077,t,.039,.103,span,brushed,'steel')
    unit(x-side*.142,.011,t,.089,.022,span,silver,'steel')
    unit(x-side*.21,.004,t,.035,.008,span,0xdcb447)
    unit(x+side*.064,-.226,t,.202,.33,span,white)
    unit(x+side*.162,-.183,t,.053,.216,span,silver)
    unit(x+side*.162,2.474,t,.075,.19,span,stone)
    for(const h of [-.338,2.587])unit(x+side*.178,h,t,.061,.074,span,brushed,'steel')
    for(const k of [-1,1])L(p(x-side*.287,-.46+.082*k,from),p(x-side*.287,-.46+.082*k,to),.067,k<0?seal:silver)
  }
}

function frame(parts,p,t,width,throat=false){
  const {block:B,link:L}=parts
  for(const side of [-1,1]){
    B(p,side*width,1.214,t,.155,2.428,.209,white)
    B(p,side*(width+.105),1.199,t,.105,2.873,.261,stone)
    B(p,side*(width-.084),1.207,t,.017,2.335,.061,silver)
    B(p,side*(width+.168),1.199,t,.033,2.839,.085,charcoal)
    if(throat)B(p,side*1.581,1.524,t,.308,3.101,.194,white)
    for(const h of [.3,2.14])B(p,side*(width-.085),h,t,.02,.136,.113,silver)
    L(p(side*(width-.124),.968,t-.097),p(side*(width-.064),.921,t),.046,brushed)
  }
  B(p,0,2.409,t,width*2+.131,.123,.213,white)
  B(p,0,2.626,t,width*2+.338,.158,.25,brushed)
  B(p,0,2.344,t,.19,.023,.102,charcoal)
  B(p,0,2.328,t,.057,.01,.039,0x99f4b6,'light')
  if(throat)B(p,0,2.792,t,3.48,.722,.22,white)
  B(p,0,.009,t,width*2-.079,.018,.292,silver,'steel')
  for(let j=-4;j<=4;j++)B(p,0,.019,t+j*.03,width*2-.109,.005,.009,j===0?seal:brushed,'steel')
  for(const k of [-1,1])B(p,0,.008,t+k*.152,2*width-.105,.016,.022,seal)
}

// Print the two faces onto a shared backlit sheet. Each face extends
// right up to its metal rim, avoiding dark rectangles behind the type.
function bendSigns(root,hk){
  const c=canvas(1024,512),ctx=c.getContext('2d'),art=surfaceBatch()
  const gold='#ffcb31'
  ctx.fillStyle='#0b2035'
  ctx.fillRect(0,0,c.width,c.height)
  ctx.textBaseline='middle'
  const label=(text,x,y,size,width,color='#f7fbff')=>{
    ctx.fillStyle=color
    ctx.font='bold '+size+'px Arial, sans-serif'
    ctx.fillText(text,x,y,width)
  }
  label('←',36,164,170,176,gold)
  label(hk?'登機':'ご搭乗',268,96,94,390)
  label('Boarding',268,232,92,542)
  label('L1',798,110,104,188,gold)
  label('Main deck',757,228,44,250)
  label(hk?'客運大樓':'ターミナル',53,426,64,378)
  label('Terminal',468,426,62,324)
  label('→',833,422,116,148,gold)
  const face=(p,centre,h,t,w,height,v0,v1)=>{
    const at=(x,y)=>p(centre+(p===elbow?-x:x)*w*.5,h+y*height*.5,t)
    art.quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),0xffffff,
      [0,v0,1,v0,1,v1,0,v1])
  }
  face(elbow,0,1.64,3.764,2.223,.731,.332,1)
  face(cab,.043,1.991,-2.696,2.454,.35,0,.287)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  mesh(root,art.geometry(),new T.MeshBasicMaterial({map,toneMapped:false})).name='Bridge wayfinding'
}

function corner(root,parts,hk){
  const {block:B,link:L}=parts
  // The outside of the bend doubles as a wayfinding panel. Two signs
  // face the two passenger flows.
  B(elbow,0,1.218,3.94,2.94,2.459,.157,white)
  B(elbow,-1.452,1.191,3.92,.147,2.432,.208,stone)
  B(elbow,0,.123,3.841,2.88,.246,.057,silver)
  B(elbow,0,1.648,3.818,2.26,.824,.098,charcoal)
  B(elbow,0,2.035,3.759,2.26,.027,.024,0xefa728)
  B(elbow,0,1.25,3.763,2.26,.011,.022,0x789697)
  bendSigns(root,hk)
  L(elbow(-1.319,.968,3.672),elbow(1.44,.968,3.672),.046,brushed)
  L(elbow(1.44,.968,3.672),cab(-1.31,.968,.092),.046,brushed)
  L(elbow(1.319,.968,1.06),cab(1.31,.968,.01),.046,brushed)
  for(const u of [-1.134,.965])L(elbow(u,.875,3.89),elbow(u,.955,3.672),.042,silver)
  B(elbow,-1.311,1.991,2.457,.1,.383,2.491,charcoal)
  // Exposed swivel bearing and a cable tray outside the circular race.
  for(const [h,d,w,tint] of [[-.382,3.12,.182,seal],[-.49,3.21,.082,silver],[2.624,3.11,.123,silver]]){
    L([-12,deck+h-w/2,-27.7],[-12,deck+h+w/2,-27.7],d,tint,'round')
  }
  L([-12,4.368,-31],[-12,4.368,-27.7],.312,silver,'skin',.62)
  L([-12,4.318,-27.7],[-5.1,4.563,-27.7],.254,charcoal,'skin',.44)
}

// The flexible hood is a U section with folds on both faces. The last
// gasket lands on the outside of the door jamb. Keep the forward folded
// plug door completely clear and expose the door's own threshold plate.
function docking(root,parts,wide,maps){
  const {block:B,link:L,panes}=parts
  const end=5.25,lip=6.454,stop=10.56-3.276-(wide?.296:0)
  const shell=surfaceBatch()
  const cloth=(a,b,c,d,tint)=>shell.quad(cab(...a),cab(...b),cab(...c),cab(...d),tint)
  B(cab,0,-.131,(lip+stop)/2,1.42,.252,stop-lip,stone)
  for(const side of [-1,1]){
    // Two different cheek panels, one with an operator's vision panel.
    const a=1.43*side,b=.704*side
    const cheek=(h,k)=>cloth([a,h,end],[b,h,lip],[b,k,lip],[a,k,end],white)
    cheek(0,.849);cheek(2.026,2.43)
    if(side>0){
      cheek(.849,2.026)
      // Two panel joints and a replaceable kick plate inside the cheek.
      for(const h of [.849,2.026])L(cab(a-.006,h,end),cab(b-.006,h,lip),.012,silver,'steel')
      cloth([a-.012,.073,end],[b-.012,.073,lip],[b-.012,.268,lip],[a-.012,.268,end],silver)
    }
    else{
      panes.quad(cab(a,.849,end),cab(b,.849,lip),cab(b,2.026,lip),cab(a,2.026,end),0x6a98aa)
      for(const h of [.85,2.026])L(cab(a,h,end),cab(b,h,lip),.069,charcoal,'skin')
      // Recessed docking console, alarm beacon and physical stop button.
      B(cab,-1.04,.429,end+.291,.263,.847,.52,stone)
      B(cab,-1.022,.865,end+.291,.328,.048,.542,charcoal)
      B(cab,-1.058,.969,end+.291,.075,.212,.383,seal)
      B(cab,-1.018,.974,end+.291,.012,.165,.32,0x182f3c)
      for(let i=0;i<3;i++)B(cab,-1.009,1.013-i*.034,end+.267,.01,.012,.205-i*.042,0x9db4b9,'light')
      L(cab(-.935,.89,end+.456),cab(-.935,.915,end+.456),.101,yellow)
      L(cab(-.935,.916,end+.456),cab(-.935,.967,end+.456),.069,0xb81d21)
      B(cab,-1.24,2.61,end+.153,.212,.073,.211,black)
      L(cab(-1.24,2.643,end+.153),cab(-1.24,2.806,end+.153),.143,0xf8a72d)
    }
    L(cab(a,.062,end),cab(b,.062,lip),.135,silver,'skin')
    L(cab(a,2.427,end),cab(b,2.427,lip),.103,white,'skin')
    L(cab(b,0,lip),cab(b,2.43,lip),.108,charcoal,'skin')
    for(let i=0;i<7;i++)B(cab,b-side*.059,.073+i*.087,lip,.022,.089,.114,i%2?seal:yellow)
    B(cab,b-side*.059,2.034,lip,.024,.21,.062,0x90ebb3,'light')
    // Close the underside of the tapered floor and the eaves. From
    // the ramp the canopy's ends are visible well above the camera.
    cloth([0,0,end],[a,0,end],[b,0,lip],[0,0,lip],0x687178)
    cloth([0,-.26,end],[a,-.26,end],[b,-.26,lip],[0,-.26,lip],silver)
    cloth([a,0,end],[a,-.26,end],[b,-.26,lip],[b,0,lip],white)
    L(cab(a,-.24,end),cab(b,-.24,lip),.061,stone,'skin')
    cloth([0,2.57,end],[a,2.57,end],[b,2.57,lip],[0,2.57,lip],stone)
    cloth([a,2.57,end],[a,2.43,end],[b,2.43,lip],[b,2.57,lip],white)
    cloth([0,2.434,end],[a,2.434,end],[b,2.434,lip],[0,2.434,lip],white)
  }
  B(cab,0,2.382,lip,1.46,.381,.078,stone)
  B(cab,0,2.401,end+.556,1.022,.045,.157,brushed)
  B(cab,0,2.376,end+.556,.929,.015,.129,0xfff8e4,'light')
  const folds=wide?12:18
  const ring=j=>{
    const t=j/folds,depth=(j%2)*.049
    const w=.692-.045*t+depth,h=2.24-.106*t+depth,s=lip+(stop-lip)*t
    return [[-w,0,s],[-w,h-.101,s],[.082-w,h,s],[w-.082,h,s],[w,h-.101,s],[w,0,s]]
  }
  for(let i=0;i<folds;i++){
    const a=ring(i),b=ring(i+1)
    for(let j=0;j<5;j++)cloth(a[j],a[j+1],b[j+1],b[j],i%2?0x525a60:0x373f46)
  }
  const hood=bridgeFinish(maps,'rubber',{vertexColors:true,side:T.DoubleSide,roughness:.87})
  hood.onBeforeCompile=shader=>{
    const vary='varying vec3 hoodLocal;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      hoodLocal=position-vec3(-5.31,4.96,-27.7);`)
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float reveal=abs(hoodLocal.z)-1.43+.603*hoodLocal.x;
      float cheek=step(-.03,reveal)*step(hoodLocal.x,1.204);
      float foot=smoothstep(.02,.49,hoodLocal.y);
      float head=1.-smoothstep(1.96,2.43,hoodLocal.y);
      float jamb=1.-smoothstep(.96,1.21,hoodLocal.x);
      outgoingLight*=mix(1.,.51+.49*foot*head*jamb,cheek);
      #include <opaque_fragment>`)
  }
  structural(mesh(root,shell.geometry(),hood)).name='L1 retractable canopy'
  for(const side of [-1,1])B(cab,side*.651,1.053,stop-.019,.095,2.127,.087,seal)
  B(cab,0,2.138,stop-.019,1.388,.095,.087,seal)
  B(cab,0,-.016,(stop+lip)/2,1.295,.032,stop-lip,brushed,'steel')
  for(let i=0;i<9;i++)B(cab,0,.003,lip+(i+.5)*(stop-lip)/9,1.273,.007,.015,silver,'steel')
  B(cab,0,.011,lip-.043,1.363,.022,.082,yellow)
  B(cab,0,.008,end,2.75,.016,.037,seal)
}

export function jetway(root,a,maps){
  const bridge=group(root)
  bridge.name='Glass boarding bridge to L1'
  const parts={...hardware(bridge,maps),floor:surfaceBatch(),skirting:[],panes:surfaceBatch(),wet:a.wet,rand:randomSequence(3821)}
  const sides=[-1,1]
  supports(bridge,parts)
  frame(parts,ramp,.031,1.361,true)
  const sleeves=[0,7.34,15.18,23.8]
  for(let i=0;i<3;i++){
    const w=1.367+.036*i
    tunnel(parts,ramp,sleeves[i],sleeves[i+1],4,w,sides,0)
    frame(parts,ramp,sleeves[i+1],w)
    if(i<2)for(const side of sides){
      const t=sleeves[i+1]
      parts.link(ramp(side*(w-.121),.968,t-.053),ramp(side*(w-.085),.968,t+.053),.052,silver)
    }
  }
  tunnel(parts,elbow,0,1.06,1,1.44,sides,23.8)
  tunnel(parts,elbow,1.06,3.94,1,1.44,[-1],23.8)
  tunnel(parts,cab,0,5.25,3,1.431,sides,27.74)
  frame(parts,cab,.023,1.431)
  frame(parts,cab,5.224,1.431)
  corner(bridge,parts,a.region?.id==='hk')
  docking(bridge,parts,a.model==='a380',maps)
  parts.finish(a.wet)
  glazing(bridge,parts.panes,a.wet)
  walkingSurface(bridge,parts,maps)
  return bridge
}

// Refit only on docking. Retain the original coordinates so reattaching
// after a circuit cannot accumulate stretch or move the door gasket.
export function bridgeFitter(bridge){
  const hardware=[],sheets=[]
  for(const obj of bridge.children){
    if(obj.isInstancedMesh)hardware.push([obj,obj.instanceMatrix.array.slice()])
    else if(obj.geometry?.attributes.paneSize||obj.geometry?.attributes.skirting)
      sheets.push([obj.geometry,obj.geometry.attributes.position.array.slice()])
  }
  const m=new T.Matrix4(),warp=new T.Matrix4(),fixed=new T.Matrix4()
  return dock=>{
    const origin=dock.fixed(0,0)
    fixed.makeRotationY(origin.angle).setPosition(origin.x,0,origin.z)
    for(const [batch,original] of hardware){
      for(let i=0;i<batch.count;i++){
        m.fromArray(original,i*16)
        const x=m.elements[12],y=m.elements[13],z=m.elements[14]
        // The bearing foot and the lift axles move as rigid assemblies.
        const foot=y<5.3&&Math.abs(z+52.16)<1.1,lift=y<4.7&&z> -33
        if(foot||z<=-54)m.premultiply(fixed)
        else if(!lift&&z< -30.2){
          const p=dock.bridge(x,z),u=dock.bridge(x+1,z),start=dock.fixed(x,-54)
          const xx=u.x-p.x,xz=u.z-p.z,zx=(x-start.x)/23.8,zz=(-30.2-start.z)/23.8
          // Local basis of the sleeve at this cross section. Preserve the
          // verticals and the actual deck height throughout the extension.
          warp.set(xx,0,zx,p.x-xx*x-zx*z, 0,1,0,0, xz,0,zz,p.z-xz*x-zz*z, 0,0,0,1)
          m.premultiply(warp)
        }
        batch.setMatrixAt(i,m)
      }
      batch.instanceMatrix.needsUpdate=true
      batch.boundingSphere=null
    }
    for(const [geometry,original] of sheets){
      const p=geometry.attributes.position
      for(let i=0;i<p.count;i++){
        const {x,z}=dock.bridge(original[i*3],original[i*3+2])
        p.setXYZ(i,x,original[i*3+1],z)
      }
      p.needsUpdate=true
      geometry.computeVertexNormals()
      geometry.boundingSphere=null
    }
  }
}
