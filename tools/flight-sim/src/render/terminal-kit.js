import {roadBounds,reuseVertices} from './terminal-batches.js'
import {motorPool} from './road-car.js'
import facadeUrl from '../../assets/landside-facades.webp'
import treesUrl from '../../assets/street-trees.webp'
import opticsUrl from '../../assets/vehicle-optics.webp'
import * as T from 'three'
import {group,mesh,boxes,randomSequence} from './primitives.js'
import {rounded,finishLibrary} from './interior-materials.js'
import {surfaceBatch} from './structures.js'
import stoneUrl from '../../assets/terminal-stone.webp'
import finishUrl from '../../assets/terminal-finishes.webp'
import displayUrl from '../../assets/terminal-displays.webp'

// Limit the loosely coupled vehicle and street kits to their actual imports.
const parts={
  BufferGeometry:T.BufferGeometry,
  Color:T.Color,
  DataTexture:T.DataTexture,
  DoubleSide:T.DoubleSide,
  Float32BufferAttribute:T.Float32BufferAttribute,
  FrontSide:T.FrontSide,
  Group:T.Group,
  InstancedMesh:T.InstancedMesh,
  LinearFilter:T.LinearFilter,
  LinearMipMapLinearFilter:T.LinearMipMapLinearFilter,
  Matrix4:T.Matrix4,
  Mesh:T.Mesh,
  MeshBasicMaterial:T.MeshBasicMaterial,
  MeshStandardMaterial:T.MeshStandardMaterial,
  PlaneGeometry:T.PlaneGeometry,
  RepeatWrapping:T.RepeatWrapping,
  Shape:T.Shape,
  ShapeGeometry:T.ShapeGeometry,
  Vector3:T.Vector3
}

// Fixture plans use metres from the main spine. Positive depth points inland.
// Convert to Three's negative Z here, including the equipment lettering.
const cream=0xfff1cf,dark=0x253342,silver=0xb8bdc2
const palette=['#e9ba4f','#7cdab7','#a4cbee']
const color=c=>'#'+new T.Color(c).getHexString()
const faces={S:0,N:Math.PI,W:-Math.PI/2,E:Math.PI/2}
const label=(g,s,x,y,max,h,ink='#fff',weight=600,align='left')=>{
  g.fillStyle=ink;g.font=weight+' '+h+'px "Noto Sans CJK SC","Microsoft YaHei",Arial,sans-serif'
  g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y,max)
}
function panel(g,w,h,main,sub,bg,ink){
  g.fillStyle=color(bg);g.fillRect(0,0,w,h)
  const text=color(ink)
  label(g,main,w/2,h*(sub?.344:.51),w*.936,Math.round(h*(sub?.44:.64)),text,700,'center')
  if(sub)label(g,sub,w/2,h*.772,w*.92,Math.round(h*.246),text,500,'center')
}

function monitor(g,type,hk,flight,clock,stand,landed,origin,stamps){
  const dark='#101e31',pale='#c1ced9',yellow='#ffcc5b'
  const cn=(h,j)=>hk?h:j
  const titles={
    flights:[cn('離港航班','出発便'),'Departures'],arrivals:[cn('抵港航班','到着便'),'Arrivals'],
    passport:[cn('出入境檢查','出入国審査'),'Passport control'],checkin:[cn('自助辦理登機','自動チェックイン'),'Check-in'],
    security:[cn('保安檢查','保安検査'),'Security'],belt:[cn('行李提取','手荷物受取'),'Baggage reclaim'],
    rail:[cn('機場快綫','空港線'),'Airport rail'],map:[cn('樓層指引','フロアマップ'),'Directory'],
    food:[cn('今日餐單','メニュー'),'Seasonal menu']
  }
  const gate=type==='g07'||type==='g08'
  const belt=type==='belt01'||type==='belt02'
  const [head,en]=gate?[type.toUpperCase(),cn('登機口','搭乗口')]:belt?['Belt  '+type.slice(-2),cn('行李提取','手荷物受取')]:titles[type]||titles.flights
  const mins=Math.floor(clock/60)
  const time=n=>String(Math.floor(n/60)%24).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
  g.fillStyle=dark;g.fillRect(0,0,768,432)
  g.fillStyle='#194355';g.fillRect(0,0,768,82)
  g.fillStyle=yellow;g.fillRect(0,0,10,82)
  label(g,head,31,41,238,42,yellow)
  label(g,en,295,42,293,33)
  label(g,time(mins),738,42,123,33,creamCSS,500,'right')
  if(gate||['passport','checkin','security'].includes(type)){
    const n=type==='g07'?'CX 380':type==='g08'?'NH 860':flight
    const city=type==='g07'?'SINGAPORE':type==='g08'?(hk?'TOKYO':'HONG KONG'):hk?'HONG KONG':'HANEDA'
    label(g,n,36,162,420,70)
    label(g,gate?city:en,36,264,592,57,yellow)
    const completed=stamps?.[type==='checkin'?'kiosk':type==='passport'?'border':type]
    label(g,gate?time(origin+(type==='g07'?24:33)):'G0'+(stand+1),729,157,198,37,pale,600,'right')
    g.fillStyle='#17776d';g.fillRect(0,334,768,98)
    label(g,gate?cn('候機   PLEASE WAIT','搭乗待ち   PLEASE WAIT'):completed?cn('已辦理  ·  COMPLETED','手続き済み  ·  COMPLETED'):cn('請掃描證件  ·  SCAN DOCUMENT','書類をスキャン  ·  SCAN DOCUMENT'),371,382,710,34,'#fff',700,'center')
    return
  }
  const special={
    rail:['Airport Express','Metro  ·  Local','City Centre','Central Station'],
    food:['Filter coffee','Matcha latte','Croissant','Seasonal sandwich','Earl Grey tea','Fruit bowl'],
    map:['Departures','Security','VIP Lounge','Immigration','Reclaim','Customs','Metro','Car park']
  }[type]
  const cities=[hk?'Hong Kong':'Tokyo Haneda','Shanghai','Singapore',hk?'Tokyo Haneda':'Hong Kong','Seoul','Taipei','Sydney','Bangkok']
  const codes=[flight,'MU 504','CX 380','NH 860','KE 172','BR 868','QF 128','TG 607']
  if(belt){
    for(let row=0;row<4;row++){
      const i=2*row+(type==='belt01'?0:1),y=125+85*row
      if(row%2===0){g.fillStyle='#203349';g.fillRect(0,y-40,768,81)}
      label(g,time(origin-2-i*6),27,y,118,32,yellow)
      label(g,codes[i],172,y,136,30)
      label(g,cities[i],331,y,229,30)
      label(g,row<2?'DELIVERING':'LAST BAG',739,y,149,21,row<2?palette[1]:yellow,700,'right')
    }
    return
  }
  const gates=[stand+1,(stand+1)%6+1,7,8,...Array.from({length:4},(_,i)=>(stand+2+i)%6+1)]
  for(let i=0;i<8;i++){
    if(special&&type!=='rail'&&!special[i])continue
    const y=108+41*i
    if(!(i%2)){g.fillStyle='#1e3142';g.fillRect(0,y-20,768,40)}
    const boarding=type==='flights',due=origin+6+9*i
    label(g,type==='map'?['L2','L2','L2','L1','L1','L1','B1','B1'][i]:type==='food'?'0'+(i+1):time(type==='rail'?Math.ceil(mins/6)*6+6*i:boarding?due:origin-2-6*i),25,y,121,26,yellow)
    if(!special)label(g,codes[i],153,y,116,25)
    label(g,special?special[i%special.length]:cities[i],special?154:292,y,special?360:210,25)
    label(g,special?type==='food'?String(28+i*5):type==='rail'?'TRACK '+(1+i%2):'→':
      type==='belt'||type==='arrivals'?'BELT 0'+(1+i%2):'G0'+gates[i],533,y,96,21,pale)
    if(!special)label(g,boarding?(!i?landed?'ARRIVED':'BOARDING':due<mins?'DEPARTED':due-mins<15?'BOARDING':'ON TIME'):'LANDED',746,y,106,19,palette[i%3],700,'right')
  }
}
const creamCSS='#f6f4eb'

function displayLibrary(a){
  const pages=[],cache=new Map(),dynamic=new Map(),gatePanels=[]
  const hk=a.region.id==='hk'
  function page(moving){
    const c=document.createElement('canvas')
    c.width=moving?3072:2048
    c.height=moving?1320:2048
    const g=c.getContext('2d')
    const map=new T.CanvasTexture(c)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const p={g,c,map,moving,x:0,y:0,row:0,material:new T.MeshBasicMaterial({map,toneMapped:false})}
    pages.push(p)
    return p
  }
  function entry(w,h,main,sub,bg,ink,type){
    const f=w/h
    const key=type||[f.toFixed(2),main,sub,bg,ink].join('|')
    if(cache.has(key))return cache.get(key)
    const width=type?768:Math.min(900,Math.max(84,Math.ceil(f*130)))
    const height=type?432:Math.min(352,Math.ceil(width/f))
    let p=pages.findLast(p=>p.moving===!!type)
    if(!p)p=page(!!type)
    if(p.x+width>p.c.width){p.x=0;p.y+=p.row;p.row=0}
    if(p.y+height>p.c.height)p=page(!!type)
    const {x,y,c,g}=p
    p.row=Math.max(p.row,height+2)
    p.x+=width+(type?0:2)
    if(type)dynamic.set(type,{p,x,y})
    else if(String(main).includes('@gate')||String(sub).includes('@gate')){
      const redraw=()=>{
        const id='G0'+(1+a.ground.stand)
        g.save();g.translate(x,y)
        panel(g,width,height,main.replace('@gate',id),sub.replace('@gate',id),bg,ink)
        g.restore()
        p.map.needsUpdate=true
      }
      gatePanels.push(redraw)
      redraw()
    }else {
      g.save();g.translate(x,y)
      panel(g,width,height,main,sub,bg,ink)
      g.restore()
      // Another floor may append its signs to an already uploaded page.
      p.map.needsUpdate=true
    }
    const l=(x+1)/c.width,r=(x+width-1)/c.width,b=1-(y+height-1)/c.height,t=1-(y+1)/c.height
    const cell={page:p,uv:[l,b,r,b,r,t,l,t]}
    cache.set(key,cell)
    return cell
  }
  let key='',lastStand=a.ground.stand
  function sync(t,stamps){
    const start=a.terminalMinutes??(a.wet?1240:980)
    const flight=a.fmc?.flightNo||(a.model==='a380'?'CZ380':'CX748')
    const stamp=[flight,Math.floor(t/60),a.ground.stand,a.ground.afterLanding,dynamic.size,Object.keys(stamps||{}).length].join('/')
    if(stamp===key)return
    key=stamp
    if(a.ground.stand!==lastStand){
      for(const paint of gatePanels)paint()
      lastStand=a.ground.stand
    }
    for(const [type,{p,x,y}] of dynamic){
      p.g.save();p.g.translate(x,y)
      monitor(p.g,type,hk,flight,t+start*60,a.ground.stand,a.ground.afterLanding,start,stamps)
      p.g.restore()
      p.map.needsUpdate=true
    }
  }
  return {entry,sync}
}

export function terminalLibrary(a,finishes){
  const display=displayLibrary(a)
  const night=!!a.wet,hk=a.region.id==='hk'
  const materials=new Map()
  let tile,surfaces,optics,trees,facades
  const pictures={material:null}
  const ready=Promise.all([
    new T.TextureLoader().loadAsync(facadeUrl).then(map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
      facades=map
    }),
    new T.TextureLoader().loadAsync(treesUrl).then(map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
      trees=map
    }),
    new T.TextureLoader().loadAsync(opticsUrl).then(map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
      optics=map
    }),
    new Promise((resolve,reject)=>{tile=new T.TextureLoader().load(stoneUrl,resolve,undefined,reject)}),
    new T.ImageLoader().loadAsync(finishUrl).then(img=>{surfaces=finishLibrary(img)}),
    new T.TextureLoader().loadAsync(displayUrl).then(map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
      // Printed and backlit photographic panels retain colour in shadow.
      pictures.material=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,
        emissiveIntensity:night?.72:.418,roughness:.42,metalness:.027,envMapIntensity:.19})
    })
  ])
  tile.colorSpace=T.SRGBColorSpace
  tile.wrapS=tile.wrapT=T.MirroredRepeatWrapping
  tile.anisotropy=8
  const forms={box:new T.BoxGeometry(),round:rounded(1,1,1,.112,3),
    tube:new T.CylinderGeometry(.5,.5,1,12),post:new T.CylinderGeometry(.5,.5,1,20)}
  // Cylindrical shells use circumference rather than diameter as texture width.
  for(const shape of ['tube','post']){
    const {uv,normal}=forms[shape].attributes
    for(let i=0;i<uv.count;i++)if(Math.abs(normal.getY(i))<.1)uv.setX(i,uv.getX(i)*Math.PI)
  }
  for(const geo of [forms.tube,forms.post,forms.round])reuseVertices(geo)
  function finish(name){
    if(materials.has(name))return materials.get(name)
    const mat=['oak','terrazzo','linen','brushed'].includes(name)?surfaces(name):
      name==='lacquer'?finishes('polymer',{roughness:.213,metalness:.291,normalScale:new T.Vector2(.142,.142),envMapIntensity:1.35}):
      name==='tyre'?finishes('rubber',{roughness:.86,normalScale:new T.Vector2(1.8,1.8),envMapIntensity:.33}):
      name==='glazing'?new T.MeshStandardMaterial({roughness:.123,metalness:.722,color:0x466375,envMapIntensity:1.42}):
      name==='glass'?new T.MeshStandardMaterial({color:0xbce6e7,opacity:night?.26:.174,roughness:.126,metalness:.51,
      transparent:true,depthWrite:false,forceSinglePass:true,envMapIntensity:1.14}):name==='lit'?new T.MeshBasicMaterial({color:new T.Color().setScalar(night?2.51:1.93),toneMapped:false}):
      name==='stone'?new T.MeshStandardMaterial({map:tile,roughness:.39}):
      name==='lanePaint'?new T.MeshStandardMaterial({roughness:.84,envMapIntensity:.37}):
      (name==='matte'||name==='girder')?new T.MeshStandardMaterial({roughness:.57,metalness:.055}):finishes(name)
    if(name!=='lit'){
      mat.customProgramCacheKey=()=>name+'-terminal-'+night
      mat.onBeforeCompile=shader=>{
        if(name==='lanePaint')shader.uniforms.pigment={value:tile}
        // These finishes pack AO and roughness in R/G of one texture and
        // already use identical UVs. Keep the engine's full lighting math.
        if(mat.aoMap&&mat.aoMap===mat.roughnessMap){
          shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',
            T.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )','texelRoughness'))
        }
        shader.vertexShader='varying float localHeight; varying vec3 roomPoint;\n'+shader.vertexShader
          .replace('#include <uv_vertex>',`
          #include <uv_vertex>
          localHeight=position.y;
          roomPoint=position;
          #ifdef USE_INSTANCING
          roomPoint=(instanceMatrix*vec4(position,1.)).xyz;
          vec3 scaleT=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          vec2 periodT=vec2(abs(normal.x)>.6?scaleT.z:scaleT.x,abs(normal.y)>.6?scaleT.z:scaleT.y);
          ${name==='terrazzo'?`periodT*=mix(1.0,1.27,step(.64,1.-abs(normal.y)));`:''}
          vec2 uvT=uv*max(periodT,vec2(.09))*${({oak:'.91',linen:'4.29',brushed:'1.17',tyre:'3.24',terrazzo:'1.48'})[name]||'.83'};
          ${['oak','brushed','terrazzo','linen'].includes(name)?'uvT+=fract(sin(instanceMatrix[3].xz*13.9)*717.37);':''}
          #ifdef USE_MAP
            vMapUv=uvT;
          #endif
          #ifdef USE_NORMALMAP
            vNormalMapUv=vAoMapUv=vRoughnessMapUv=uvT;
          #endif
          #endif`)
        shader.fragmentShader=(name==='lanePaint'?'uniform sampler2D pigment;\n':'')+'varying float localHeight; varying vec3 roomPoint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          float foot=smoothstep(-.07,.42,roomPoint.y);
          float edge=smoothstep(-.51,-.31,localHeight);
          float vertical=abs(dot(normal,viewMatrix[1].xyz));
          float sideAO=mix(.61,1.,foot)*mix(.832,1.,edge);
          float strip=pow(.5+.5*cos(.698132*roomPoint.x-3.14159),4.);
          float pool=.5+.5*cos(.785398*roomPoint.z);
          float cove=.5+.5*cos(.349066*roomPoint.x);
          float lum=.56+.28*pool+.23*strip+.17*cove;
          vec3 ambient=diffuseColor.rgb*vec3(1.,.874,.711);
          outgoingLight=(outgoingLight*(.633+.218*lum+.057*vertical)+ambient*${night?'.61':'.221'}*lum)*sideAO;
          ${name==='alloy'||name==='brushed'||name==='lacquer'||name==='glazing'?`vec3 r=reflect(normalize(-vViewPosition),normal);
          float lintel=pow(max(0.,dot(r,viewMatrix[1].xyz)),6.);
          float horizon=1.-smoothstep(.0,.32,abs(dot(r,viewMatrix[1].xyz)-.16));
          outgoingLight+=vec3(1.,.947,.81)*diffuseColor.rgb*(lintel*.34+horizon*.185)*sideAO;`:''}
          ${name==='walnut'?`float high=smoothstep(6.,7.8,roomPoint.y);
          outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.94,2.32,2.67)+vec3(.062,.039,.019)*(.4+lum)*(.5+.6*cove),high);`:''}
          ${name==='girder'?`
          float offset=mod(roomPoint.x-.565+2.26,4.52)-2.26;
          float down=clamp(4.971-roomPoint.y,0.,.43);
          float spot=exp(-pow(abs(offset)/(.169+down*.95),2.))*smoothstep(.035,.21,down);
          float wall=1.-smoothstep(.19,.26,abs(roomPoint.z+52.)-7.5375);
          outgoingLight*=.838+.12*down;
          outgoingLight+=vec3(.484,.42,.379)*spot*wall*(1.-vertical);`:''}
          ${['stone','terrazzo'].includes(name)?`
          if(roomPoint.z< -96. && roomPoint.z> -103.1 && roomPoint.y<.009){
            // Saw-cut slabs have a darker joint, a narrow bevel and a
            // small change of albedo at each cut. Keep joints subpixel-safe.
            vec2 cell=roomPoint.xz/1.5;
            vec2 seam=abs(fract(cell+.5)-.5)*1.5;
            float line=min(seam.x,seam.y);
            float filterW=clamp(length(fwidth(cell)),.0005,.15);
            float contact=(1.-smoothstep(.001,.003+filterW,line))*min(1.,.009/filterW);
            float salt=fract(sin(dot(floor(cell),vec2(74.13,32.35)))*723.191);
            float border=min(abs(roomPoint.z+96.),abs(roomPoint.z+103.));
            float dirt=exp(-5.*border);
            outgoingLight*= (1.073+.116*salt-.32*dirt-.48*contact);
            outgoingLight+=vec3(.061,.053,.047)*exp(-210.*abs(line-.009))*(1.-smoothstep(.01,.04,filterW));
          }`:''}
          ${name==='lanePaint'?`vec3 chip=texture2D(pigment,roomPoint.xz*.74).rgb;
          float through=.6+.4*smoothstep(.301,.529,chip.g);
          float paths=cos(3.81*roomPoint.z+1.17);
          outgoingLight*=through*(.935-.073*paths);`:''}
          ${name==='glazing'?`float incidence=abs(dot(normal,normalize(vViewPosition)));
          vec3 skyTint=vec3(.087,.161,.255)*(.076+.41*max(0.,dot(r,viewMatrix[1].xyz)));
          outgoingLight=outgoingLight*.82+skyTint+vec3(.34,.4,.46)*pow(1.-clamp(incidence,0.,1.),4.);`:''}
          ${name==='glass'?`
          vec3 bounce=normalize(reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix));
          float facing=clamp(abs(dot(normal,normalize(vViewPosition))),.0,1.);
          float reflectance=.043+.957*pow(1.-facing,5.);
          vec2 sampleAt=roomPoint.xz+bounce.xz*clamp((4.58-roomPoint.y)/max(.08,bounce.y),0.,15.);
          // Only upward rays can pick up the exterior lighting rails.
          vec2 grid=abs(mod(sampleAt-vec2(-4.1155,-106.72),vec2(8.231,5.))-vec2(4.1155,2.5));
          float rail=(1.-smoothstep(.023,.115,grid.y))*(1.-smoothstep(2.22,2.44,grid.x));
          float sunward=smoothstep(.035,.42,bounce.y);
          float canopy=smoothstep(93.,96.,-sampleAt.y)*(1.-smoothstep(110.5,111.5,-sampleAt.y));
          outgoingLight*=vec3(.71,.89,.94);
          outgoingLight+=sunward*vec3(.64,.83,.97)*(.18+.18*reflectance);
          outgoingLight+=vec3(1.,.86,.65)*rail*canopy*sunward*1.49;
          diffuseColor.a+=.37*reflectance+.078*pow(1.-facing,2.);`:''}
          #include <opaque_fragment>`)
      }
    }
    materials.set(name,mat)
    return mat
  }

  function make(root,shadow){
    const batches=new Map(),sheets=new Map(),ticks=[]
    function add(shape,u,y,d,w,h,l,c,m='matte',yaw=0){
      // Very long narrow triangles can extrapolate depth at grazing angles.
      // Divide the trim into short runs, then cull the fine kerb paint indoors.
      if(shape==='box'&&m!=='glass'&&!yaw&&Math.max(w,l)>5&&Math.min(w,h,l)<.098){
        const span=Math.max(w,l),n=Math.ceil(span/3.5),step=span/n
        for(let i=0;i<n;i++){
          const offset=(i+.5)*step-span/2
          if(w>=l)add(shape,u+offset,y,d,step,h,l,c,m)
          else add(shape,u,y,d+offset,w,h,step,c,m)
        }
        return
      }
      const paint=shadow&&d>102&&y<.06&&h<.062
      if(paint&&d>103.27&&m==='matte')m='lanePaint'
      // Split fine detail into spatial batches so an entire wing behind the camera can be culled.
      const cell=shadow&&(shape==='round'||shape==='box'&&m==='matte')&&w<9&&l<9?Math.floor(u/36)+'/'+Math.floor(d/32):''
      const key=m+'-'+shape+cell+(paint?'-road':'')
      if(!batches.has(key))batches.set(key,{shape,material:finish(m),items:[],paint})
      batches.get(key).items.push([u,y,-d,w,h,l,c,yaw])
      if(shadow&&y-h*.5<.06&&y>=.015&&h>.06&&w<18&&l<18&&m!=='glass')shadow(u,d,w,l,yaw)
    }
    const box=(...v)=>add('box',...v)
    const round=(...v)=>add('round',...v)
    const post=(u,y,d,w,h,c,m='alloy')=>add('post',u,y,d,w,h,w,c,m)
    function tube(p,q,w,c,m='alloy'){
      const dir=new T.Vector3(q[0]-p[0],q[1]-p[1],p[2]-q[2])
      const angle=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize())
      add('tube',(q[0]+p[0])*.5,(q[1]+p[1])*.5,(q[2]+p[2])*.5,w,dir.length(),w,c,m,angle)
    }
    function sign(u,y,d,w,h,main,sub='',face='S',bg=0x11283c,ink=0xfff5df,type){
      const {page,uv}=display.entry(w,h,main,sub,bg,ink,type)
      decal(u,y,d,w,h,face,page,uv)
    }
    function photo(u,y,d,w,h,index,face='S',crop){
      const aspect=w/h,s=1/3,pad=.007
      const fw=Math.min(1,aspect),fh=Math.min(1,1/aspect)
      const [x,z,r,v]=crop||[(1-fw)/2,(1-fh)*(index===6?.63:.5),fw,fh]
      const l=(index%3+x)*s+pad,b=1-(Math.floor(index/3)+z+v)*s+pad
      const right=l+r*s-2*pad,top=b+v*s-2*pad
      decal(u,y,d,w,h,face,pictures,[l,b,right,b,right,top,l,top])
    }
    function decal(u,y,d,w,h,face,page,uv){
      if(!sheets.has(page))sheets.set(page,surfaceBatch())
      const angle=faces[face]??face,dx=Math.cos(angle)*w/2,dz=Math.sin(angle)*w/2
      sheets.get(page).quad([u-dx,y-h/2,-d+dz],[u+dx,y-h/2,-d-dz],
        [u+dx,y+h/2,-d-dz],[u-dx,y+h/2,-d+dz],0xffffff,uv)
    }
    const screen=(u,y,d,w,h,type,face='S')=>sign(u,y,d,w,h,'','',face,0,0,type)
    function animate(fn){
      const object=group(root)
      const child=make(object)
      const update=fn(child)
      child.finish()
      ticks.push((t,w)=>{update(object,t,w);child.tick(t,w)})
    }
    function seat(u,y,d,yaw=0,c=0x33506a){
      const s=Math.sin(yaw),v=Math.cos(yaw)
      const b=(x,h,z,w,l,a,t,m)=>round(u+x*v+z*s,h+y,d+x*s-z*v,w,l,a,t,m,yaw)
      b(0,.469,0,.603,.111,.538,c,'leather')
      b(0,.733,-.252,.611,.63,.096,c,'leather')
      b(0,.335,0,.632,.091,.141,0x48505a,'alloy')
      for(const i of [-1,1]){
        b(i*.308,.672,0,.056,.053,.394,0x26323b,'polymer')
        b(i*.304,.509,-.108,.043,.309,.051,silver,'alloy')
        b(i*.223,.17,-.067,.048,.342,.068,silver,'alloy')
        b(i*.223,.034,0,.079,.064,.497,0x545e62,'alloy')
      }
    }

    const leaves=surfaceBatch()
    let plants=0
    function plant(u,y,d,s=1){
      post(u,y+.069*s,d,.628*s,.138*s,dark)
      post(u,y+.384*s,d,.746*s,.593*s,0xe8e0cf,'polymer')
      post(u,y+.681*s,d,.769*s,.042*s,0xd6c9ae)
      post(u,y+.706*s,d,.705*s,.036*s,0x443321,'rubber')
      const rnd=randomSequence(738+plants++)
      for(let i=0;i<26;i++){
        const az=2.4*i+plants,c=Math.cos(az),l=Math.sin(az),extent=.22+rnd()*.268
        const height=.6+rnd()*.47-extent*.6,width=.028+rnd()*.08
        for(let sign of [-1,1])for(let j=0;j<7;j++){
          const p=(t,f=0)=>{
            const r=extent*(.29+.71*t*t),w=width*Math.sin(t*Math.PI)*f
            return [u+(r*c+l*w)*s,y+(.71+height*t+.41*Math.sin(t*2.84)-.45*Math.abs(w))*s,-d+(l*r-c*w)*s]
          }
          const t=j/7,v=t+1/7
          leaves.quad(p(t),p(t,sign),p(v,sign),p(v),new T.Color(sign<0?0x5b8543:0x476940).multiplyScalar(.61+.09*j))
        }
      }
    }
    function bag(u,y,d,yaw=0,c=0x344862){
      const b=(x,h,z,w,l,r,q,m)=>round(u+x*Math.cos(yaw)+z*Math.sin(yaw),y+h,d+x*Math.sin(yaw)-z*Math.cos(yaw),w,l,r,q,m,yaw)
      b(0,.34,0,.38,.542,.25,c,'polymer')
      b(0,.34,.03,.389,.553,.024,0x242734,'rubber')
      for(let k=-2;k<=2;k++)b(k*.062,.34,.125,.022,.412,.015,c,'polymer')
      for(const i of [-1,1]){
        for(const j of [-1,1])b(.144*i,.043,.079*j,.046,.084,.054,dark,'rubber')
        b(i*.059,.755,-.071,.017,.34,.021,silver,'alloy')
      }
      b(0,.926,-.071,.154,.032,.032,dark,'rubber')
    }

    const vehicles=[],drivers=[]
    function flush(){
      if(vehicles.length){
        const first=root.children.length
        ticks.push(motorPool(root,vehicles.splice(0),optics,night))
        roadBounds(root.children.slice(first))
      }
      const helper=new T.Object3D(),color=new T.Color()
      for(const {shape,material,items,paint} of batches.values()){
        let target
        // Tubes already carry their full rotation. Build each transform once.
        if(shape==='tube'){
          target=new T.InstancedMesh(forms.tube,material,items.length)
          items.forEach(([x,y,z,w,h,l,c,rotation],i)=>{
            helper.position.set(x,y,z);helper.scale.set(w,h,l);helper.quaternion.copy(rotation)
            helper.updateMatrix();target.setMatrixAt(i,helper.matrix)
            if(c!==undefined)target.setColorAt(i,color.set(c))
          })
          root.add(target)
        }else target=boxes(root,material,items,forms[shape])
        if(paint)ticks.push((t,w)=>{target.visible=w.z< -145})
        target.receiveShadow=!material.transparent&&material.isMeshStandardMaterial===true
        target.castShadow=target.receiveShadow&&items.some(e=>Math.max(e[3],e[4],e[5])>1.1)
        target.matrixAutoUpdate=false
      }
      for(const [p,sheet] of sheets)mesh(root,sheet.geometry(),p.material)
      if(plants)mesh(root,leaves.geometry(),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.61}))
      batches.clear();sheets.clear()
    }
    return {root,T:parts,trees,facades,a,hk,night,drivers,roadBounds,
      car(spec){vehicles.push(spec);if(spec.cab||spec.moving)drivers.push(spec)},seat,plant,bag,box,tube,round,post,sign,screen,photo,animate,finish:flush,
      tick:(t,w)=>{for(const update of ticks)update(t,w)}}
  }
  return {make,sync:display.sync,tile,ready}
}
