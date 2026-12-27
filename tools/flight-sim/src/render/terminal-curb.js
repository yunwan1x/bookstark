export function street(k,level){
  if(!k.root)return
  const first=k.root.children?.length
  asphalt(k,level)
  inlets(k,level)
  edging(k,level)
  directions(k,level)
  underpass(k,level)
  glazingBars(k,level)
  lanterns(k,level)
  grove(k,level)
  const walls=facadeBatch(k,grade(level))
  skyline(k,level,walls)
  portals(k,level,walls)
  walls.finish()
  k.roadBounds?.(k.root.children.slice(first))
}
const sides=[-1,1], zinc=0xa2aeb1, iron=0x394651, lamp=0xffebbd
const roadY=level=>level===1?.0186:-.0039

// Aggregate at centimetre scale. Mips smooth the grain across the far lane.
// Separate wheel paths on the drop-off and pick-up levels. Vary the
// centre by a few centimetres over the approach instead of ruling stripes.
export function wheelPath(x,d,level){
  const near=level===1?105.085:104.79
  const lane=d<107?near:109.06
  const wander=.113*Math.sin(.207*x+lane)+.047*Math.cos(.57*x)
  const offset=Math.abs(d-lane-wander)-.762
  return Math.exp(-8.9*offset*offset)*(.114+.028*Math.sin(.27*x+d))
}
function asphalt(k,level){
  const {T}=k
  const n=256,grain=new Uint8Array(n*n*4)
  let seed=321
  for(let i=0;i<grain.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const g=seed>>>24,c=124+(g>>2)+(g>248?55:0)
    grain.set([c,c,c,255],i)
  }
  const map=new T.DataTexture(grain,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(54,4)
  map.minFilter=T.LinearMipMapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=map.needsUpdate=true
  const geo=new T.PlaneGeometry(108,8,108,80).rotateX(-Math.PI/2)
  const colors=[],p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),d=-p.getZ(i)
    let shade=level===1?.72:1
    shade-=wheelPath(x,d+107,level)
    shade*=1-.39*Math.exp(-4*(4-Math.abs(d)))
    if(level===1){
      const column=x-12*Math.round(x/12)
      shade*=(.78+.45*(d+4)/8)*(1-.41*Math.exp(-.32*column*column-.65*(4-d)**2))
    }
    const inlet=(x+54)%9-4.5
    const gutter=level===1?-3.596:-3.853
    shade*=1-.39*Math.exp(-1.85*inlet**2-9*(d-gutter)**2)
    shade*=1+.038*Math.sin(x*.73+d)*Math.sin(d*2.3)
    colors.push(shade,shade,shade)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const road=new T.Mesh(geo,new T.MeshStandardMaterial({color:0x5c6368,map,roughnessMap:map,roughness:1,vertexColors:true}))
  // The upper canopy has real openings. On L1 skylight reaches the grade
  // through the open outer side, with softer occlusion under the deep slab.
  road.receiveShadow=true
  road.material.envMapIntensity=level===1?.43:.69
  road.name='Asphalt'
  road.position.set(0,roadY(level),-107)
  k.root.add(road)
}

// Recessed rainwater inlets, set beyond the warning strip.
function inlets(k,level){
  const d=level===1?103.404:103.147,y=roadY(level)
  for(let u=-49.5;u<54;u+=9){
    k.box(u,y+.002,d,.803,.007,.237,iron,'brushed')
    k.box(u,y+.006,d,.758,.003,.193,0x101920,'rubber')
    for(let j=-6;j<=6;j++)k.box(u+j*.057,y+.009,d,.02,.005,.202,zinc,'brushed')
  }
}

function edging(k,level){
  if(level===1){
    for(let j=-35;j<=35;j++)k.box(j*1.5,.079,103.12,.016,.113,.219,iron,'rubber')
    for(const s of sides)for(let j=0;j<10;j++){
      const x=s*(4.45+j*5.157)
      k.post(x,.142,103.186,.275,.043,iron,'brushed')
    }
  }else{
    for(const d of [97.57,99.13,100.69])k.box(0,.001,d,108,.005,.011,iron)
    for(const d of [102.585,102.684])k.box(0,.016,d,108,.007,.021,0xe9bc58)
  }
  for(let j=-8;j<=8;j++){
    const d=level===1?111.302:110.722
    k.box(j*6,.473,d,.316,.122,.043,iron)
    k.box(j*6,.473,d-.026,.257,.074,.015,0xffb335,'lit')
  }
}

function directions(k,level){
  const {T}=k
  const shape=new T.Shape()
  shape.moveTo(-1.7,-.086)
  for(const [x,y] of [[.29,-.086],[.29,-.44],[1.66,0],[.29,.44],[.29,.086],[-1.7,.086]])shape.lineTo(x,y)
  const arrows=new T.InstancedMesh(new T.ShapeGeometry(shape).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0xd9d8ce,roughness:.93}),6)
  arrows.name='Through lane'
  for(let i=0;i<6;i++)arrows.setMatrixAt(i,new T.Matrix4().makeTranslation((i-2.5)*18,roadY(level)+.004,-109))
  k.root.add(arrows)
}

// The departures deck is normally culled while standing on Arrivals.
function underpass(k,level){
  if(level!==1)return
  const {box,post}=k
  box(0,5.361,103.79,108,.346,15.6,0x79848b)
  for(let i=0;i<10;i++)box(0,5.147,96.795+i*1.55,108,.09,1.517,0xb6bdbb,'alloy')
  for(let u=-48;u<=48;u+=6){
    box(u,4.992,103.79,.372,.243,15.58,zinc)
    box(u,4.886,103.79,.459,.041,15.58,iron,'alloy')
    if(u%12===0){
      post(u,2.446,111.275,.545,4.913,0xc8c6bc,'stone')
      post(u,4.682,111.275,.878,.39,zinc)
    }
  }
  box(0,4.833,111.394,108,.793,.416,zinc,'alloy')
  for(const d of [99.27,104.51,109.51])for(let u=-51;u<=51;u+=6)
    box(u,4.987,d,.086,.245,.386,iron,'brushed')
}

function glazingBars(k,level){
  if(level!==2)return
  const {box,post}=k
  for(const [d,width] of [[99.69,.584],[103.638,1.019]]){
    for(const s of sides){
      box(0,5.434,d+s*(width*.5-.01),108,.183,.067,iron,'alloy')
      box(0,5.347,d+s*(width*.5+.024),108,.045,.14,zinc,'brushed')
    }
    for(let u=-54;u<=54;u+=2)box(u,5.429,d,.063,.139,width,iron,'alloy')
  }
  for(let i=-52;i<=52;i+=4){
    box(i,5.241,107.402,.085,.295,.053,zinc)
    if(i%8===0&&i!==0&&Math.abs(i)!==32){
      post(i,3.783,101.56,.481,.275,iron,'brushed')
      for(const d of [97.41,105.638])box(i,5.163,d,.256,.152,.394,zinc,'brushed')
    }
  }
}

function lanterns(k,level){
  if(level===2)for(let x=-48;x<=48;x+=16){
    k.post(x,3.65,111.466,.152,7.32,zinc)
    k.post(x,1.32,111.466,.251,.55,iron)
    k.tube([x,7.227,111.466],[x,7.605,109.65],.098,zinc)
    k.box(x,7.59,109.47,.463,.159,.966,iron,'alloy')
    k.box(x,7.497,109.47,.392,.042,.849,lamp,'lit')
  }
  // Baked falloff follows the pools of the lower rail and upper mast fixtures.
  const {attributes:{color,position}}=k.root.getObjectByName('Asphalt').geometry
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),d=-position.getZ(i)
    const pitch=level===1?8.231:16
    const dx=x-Math.round(x/pitch)*pitch
    const side=level===1?Math.min((d-2.51)**2,(d+2.49)**2):(d-2.47)**2
    const light=(k.night?.58:.09)*Math.exp(-.105*dx*dx-.32*side)
    const base=color.getX(i)*(level===2?.78+.22*Math.tanh(d-.5):1)
    color.setXYZ(i,base+light,base+.88*light,base+.65*light)
  }
}

const grade=level=>level===2?-5.64:-.04
// Keep the irregular leaf fringe on the atlas. Only crop tightly under
// the central fork. Folding the whole image over a dome hid that fringe.
function crown(T,rear){
  const geo=new T.PlaneGeometry(1,1,12,6)
  const {position,uv}=geo.attributes,colors=[]
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i),x=u-.5
    const crop=.118+.205*Math.exp(-58*x*x)
    const t=crop+(.997-crop)*v
    const ripple=Math.sin(18*x+3*v+(rear?1.7:0))
    const bow=(rear?-1:1)*(.176-.82*x*x)*v*(2-v)
    position.setXYZ(i,x+.041*v*(rear?-1:1),.093+.907*t+.022*ripple,bow+.039*v*ripple)
    uv.setXY(i,.004+.492*u+(rear?.5:0),t)
    const light=.81+.46*v+.072*ripple
    colors.push(light,light,light*(1.12-.17*v))
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return geo
}
// Reserve both glazed links and their lift cores at |x|=63 m.
function plantSite(i){
  const j=Math.abs(i)
  const x=Math.sign(i)*(j<11?j*5.27:72+(j-11)*5.4)+.62*Math.sin(27*i)
  const d=118.9+1.34*(i%2===0?1:-1)+.63*Math.cos(i*11)
  const h=7.48+1.18*Math.sin(i*5+2)+1.17*Math.cos(i*.7)
  return {x,d,h}
}
function grove(k,level){
  const {T,box,post}=k,y=grade(level)
  box(0,y-.34,225,670,.68,226,0x535d60)
  const mat=new T.MeshBasicMaterial({map:k.trees||null,alphaTest:.405,side:T.DoubleSide,
    vertexColors:true,toneMapped:false,color:k.night?0x8996ad:0xffffff})
  // Crop both photographed stems. A shared fork stays solid from either road.
  for(const rear of [false,true]){
    const geo=crown(T,rear)
    const trees=new T.InstancedMesh(geo,mat,49)
    trees.name=rear?'Median canopy':'Median'
    const m=new T.Matrix4(),color=new T.Color()
    for(let i=-24;i<=24;i++){
      const {x,d,h}=plantSite(i)
      const angle=-Math.atan(x/29)+(rear?-.86:.59)+.14*Math.sin(i*2.39)
      const width=h*(.934+.109*Math.sin(i*1.84+1))
      const rise=rear?.924+.092*Math.sin(2.62*i):1
      m.makeRotationY(angle).scale(new T.Vector3(width,h*rise,h))
      m.setPosition(x,y,-d)
      trees.setMatrixAt(i+24,m)
      trees.setColorAt(i+24,color.setHex([0xe0f2fa,0xf6ecd7,0xfffee4,0xd6e7dd][(i+24)%4]))
      if(!rear){
        post(x,y+h*.223,d,.196,h*.446,0x59483b,'matte')
        box(x,y+.134,d,4.1,.268,2.65,0x838174)
        box(x,y+.268,d,3.82,.066,2.37,0x413b30)
      }
    }
    k.root.add(trees)
  }
  leafSprays(k,y,mat)
  shrubs(k,y)
}

// Leaf clusters meet the actual tips of the two woody branches. Offsetting
// them breaks up the seam between the larger sprays without a third trunk.
function leafSprays(k,y,mat){
  const {T}=k
  const geo=new T.PlaneGeometry(1,1,6,4)
  const {position,uv}=geo.attributes,colors=[]
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i),x=u-.5
    const t=v+(1-v)*(.175+.219*Math.exp(-47*x*x))
    position.setXYZ(i,x,t-.452,.13*(1-4*x*x)*v)
    uv.setXY(i,.006+.487*u,.997*t)
    const light=.62+.56*v
    colors.push(light,light,light)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const tips=new T.InstancedMesh(geo,mat,98)
  tips.name='Branch foliage'
  const m=new T.Matrix4(),color=new T.Color()
  for(let i=-24;i<=24;i++)for(const s of sides){
    const {x,h,d}=plantSite(i)
    const a=i*2.39+s*1.48
    const size=h*(.52+.096*Math.cos(i*1.3+s))
    m.makeRotationY(-Math.atan(x/29)+.28*Math.cos(a)).scale(new T.Vector3(size,size*.95,size))
    const tip=[x+.174*h*Math.cos(a),y+h*(.535+.039*s),d+.174*h*Math.sin(a)]
    k.tube([x,y+h*(.285+.028*s),d],tip,s<0?.132:.159,0x564537,'matte')
    m.setPosition(tip[0],tip[1],-tip[2])
    const index=2*(i+24)+(s>0?1:0)
    tips.setMatrixAt(index,m)
    tips.setColorAt(index,color.setHex([0xd8edf6,0xf7f4e2,0xcce6e7][index%3]))
  }
  k.root.add(tips)
}

function shrubs(k,y){
  const {T}=k
  const geo=new T.PlaneGeometry(1,1,5,3)
  const {position,uv}=geo.attributes,colors=[]
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i)
    position.setXYZ(i,u-.5,v,.29*Math.sin(Math.PI*u)*(1-.69*v))
    uv.setXY(i,.525+.44*u,.518+.477*v)
    const light=.68+.72*v
    colors.push(light,light,light)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const hedge=new T.InstancedMesh(geo,new T.MeshBasicMaterial({map:k.trees||null,alphaTest:.42,
    vertexColors:true,side:T.DoubleSide,toneMapped:false,color:k.night?0x8097ab:0xffffff}),49*4)
  hedge.name='Shrub beds'
  const m=new T.Matrix4(),color=new T.Color()
  for(let i=-24;i<=24;i++){
    const {x,d}=plantSite(i)
    for(let j=0;j<4;j++){
      const index=(i+24)*4+j
      const h=1.31+.42*Math.cos(index*2.83)+.27*Math.sin(i*.97)
      m.makeRotationY(.59*Math.sin(index)).scale(new T.Vector3(2.51,h,1.5))
      m.setPosition(x+(j-1.5)*.88,y+.292,-d+(j%2?.51:-.54))
      hedge.setMatrixAt(index,m)
      hedge.setColorAt(index,color.setHex([0xf1fad5,0xd7f4fc,0xfff7cd,0xf6ffbd,0xdbeedb][index%5]))
    }
  }
  k.root.add(hedge)
}

// One static mesh for the entire frontage. Atlas crops use image pixels
// from the upper left; returns turn around the ends of each building.
function facadeBatch({T,root,facades,night},ground){
  const points=[],uv=[],colors=[],indices=[]
  function panel(x,y,d,w,h,side,[left,top,right,bottom],tint=0xffffff,light=1){
    const start=points.length/3
    const c=new T.Color(tint).multiplyScalar(light*(side?.71:1))
    const dx=side?0:w*.5,dz=side*w*.5
    points.push(x-dx,y,-d+dz,x+dx,y,-d-dz,x+dx,y+h,-d-dz,x-dx,y+h,-d+dz)
    uv.push(left/1536,1-bottom/768,right/1536,1-bottom/768,right/1536,1-top/768,left/1536,1-top/768)
    for(const a of [.79,.79,1,1])colors.push(c.r*a,c.g*a,c.b*a)
    indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setIndex(indices)
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:facades||null,
      vertexColors:true,toneMapped:false,color:night?0x838eab:0xffffff}))
    mesh.material.customProgramCacheKey=()=>night?'district-night':'district-day'
    mesh.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying float haze;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nhaze=smoothstep(47.,244.,length(mvPosition.xyz));')
      shader.fragmentShader='varying float haze;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight=mix(outgoingLight,'+(night?'vec3(.009,.016,.032)':'vec3(.34,.445,.57)')+
        ',.49*haze);\n#include <opaque_fragment>')
    }
    mesh.name='Landside facades'
    root.add(mesh)
  }
  // Reuse the same photograph inside the sash. Boost the channels in
  // linear space to light curtains without brightening the concrete frame.
  function room(x,y,d,w,side,[l,t,r,b],stone){
    if(!night)return
    const wave=Math.sin(x*4.71+(y-ground)*15.28+d*3.78)*4319
    const a=wave-Math.floor(wave)
    if(a<(stone?.79:.65))return
    const trim=stone?8:4,sill=stone?13:5
    const tint=stone?new T.Color(14,14,11):
      a>.891?new T.Color(17,7,3.2):new T.Color(48,11,2.79)
    panel(x+.09*side,y+3.36*sill/(b-t),d-(side?0:.09),
      w*(1-2*trim/63),3.36*(1-2*sill/(b-t)),side,[l+trim,t+sill,r-trim,b-sill],tint,.63+.31*Math.sin(wave))
  }
  return {panel,room,finish}
}

const parkingRows=[[611,721],[510,611],[407,510]]

// Four complete storeys fit above the cut-off bottom row of each crop.
// Match the returns to the same floor lines as the main curtain wall.
function offices(walls,x,y,d,w,l,n,stone){
  const cols=Math.round(w/3),ends=Math.round(l/3)
  for(let j=0;j<n;j++){
    const top=(stone?7:9)+((n-1-j)%4)*(stone?82:79)
    const b=top+(stone?82:79)
    for(const s of [0,-1,1]){
      const count=s?ends:cols
      const span=(s?l:w)/count
      for(let i=0;i<count;i++){
        const offset=(i+.5-count/2)*span
        const left=(stone?777:8)+63*((i+3*j+13+s)%12)
        const u=x+(s?s*w*.5:offset),z=d+(s?s*offset:-l*.5)
        const tint=stone?0xf2f6ff:0xe2f0fa
        const crop=[left,top,left+63,b]
        walls.panel(u,y+3.36*j,z,span,3.36,s,crop,tint,.79+.32*(j+1)/n)
        walls.room(u,y+3.36*j,z,span,s,crop,stone)
      }
    }
  }
}

// Beyond the hotels, a second line of offices backs the service buildings.
// At this range a complete four-storey strip fits a single quad.
function district(walls,box,y){
  for(let i=-7;i<=7;i++){
    const x=41*i+11,d=280+12*Math.sin(i*2.76)
    const levels=5+Math.round(3+3*Math.sin(i*3.7))
    const w=32+6*Math.cos(i*2.79),h=levels*3.36
    const l=i%2?777:8,t=i%2?7:9,step=i%2?82:79
    for(let j=0;j<levels;j+=4){
      const f=Math.min(4,levels-j)
      walls.panel(x,y+j*3.36,d,w,f*3.36,0,[l,t,l+756,t+step*f],0xdce8f0)
      for(const s of sides)
        walls.panel(x+s*w/2,y+j*3.36,d+9,18,f*3.36,s,[l,t,l+378,t+step*f])
    }
    box(x+4,y+h+.8,d+5,11,1.66,9,0x87939c,'alloy')
  }
  for(let i=-6;i<=6;i++){
    const x=43*i-8,d=223+13*Math.sin(4.38*i)
    const w=33+5*Math.sin(i*2.94),f=i%3?4:3,h=3.6*f
    const crop=[779,391,1529,391+88*f]
    walls.panel(x,y,d,w,h,0,crop)
    for(const s of sides)walls.panel(x+s*w/2,y,d+9,18,h,s,[779,391,1155,crop[3]])
    box(x,y+h+.19,d+8.7,w+.89,.52,18.9,0x8a959c,'alloy')
  }
}

function skyline(k,level,walls){
  const {box,night}=k,y=grade(level)
  district(walls,box,y)
  // Staggered parking decks, stair cores and a more distant hotel wing.
  for(const [x,d,n,f] of [[-103,138,6,3],[-48,132,7,4],[1,145,5,2],[46,134,6,3],[105,131,8,2]]){
    const w=n*6.9,h=f*3.25
    box(x,y+h*.5,d+10,w,h,18,0x2b3943,'alloy')
    for(const s of sides){
      const end=x+s*(w*.5+.16)
      for(let i=0;i<f;i++){
        const [t,b]=parkingRows[i%3],l=5+((n+i+s)%3)*126
        walls.panel(end,y+i*3.25,d+9.5,19,3.25,s,[l,t,l+504,b])
        box(end,y+i*3.25+.16,d+9.5,.49,.313,19.2,0x8b9393,'alloy')
      }
      for(let j=0;j<=4;j++)
        box(end,y+h*.5,d+j*4.75,.39,h,.32,0x888c89,'alloy')
    }
    const concrete=[0xa9a89e,0x909e9e,0x9f9b97][n%3]
    for(let i=0;i<f;i++){
      const a=y+i*3.25
      const [t,b]=parkingRows[i%3]
      for(let j=0;j<n;j+=3){
        const bays=Math.min(3,n-j),u=x-w*.5+(j+bays*.5)*6.9
        walls.panel(u,a,d+.22,bays*6.9,3.25,0,[5,t,5+bays*252,b],0xf3fafb)
      }
      box(x,a+.164,d-.159,w+.78,.332,.91,concrete)
      box(x,a+3.1,d-.106,w+.41,.287,.78,0x777e80,'alloy')
      box(x,a+.895,d-.206,w,.102,.118,0x59636a,'alloy')
      if(night)for(let j=0;j<n;j++)if((j+i)%3)
        box(x-w*.5+(j+.37)*6.9,a+2.35,d+.08,1.27,.088,.13,0xffd59d,'lit')
    }
    box(x,y+h+.13,d+9.4,w+.89,.34,20.55,concrete)
    for(let j=0;j<=n;j++)box(x-w*.5+j*6.9,y+h*.5,d,.394,h,.831,concrete)
    const core=x-w*.29
    box(core,y+h*.5+.84,d-1.43,5.8,h+1.68,4.8,0x557081,'glazing')
    box(core,y+h+1.711,d-1.43,6.46,.39,5.6,zinc)
    for(let i=0;i<f;i++){
      const t=399+(i%4)*88
      walls.panel(core,y+i*3.25,d-3.901,5.8,3.25,0,[968,t,1125,t+74])
      box(core,y+i*3.25+.06,d-3.974,5.96,.19,.42,concrete)
    }
    for(const s of sides){
      const u=core+s*2.85
      box(u,y+h*.5+.74,d-3.73,.32,h+1.48,1.12,concrete)
      for(let j=0;j<4;j++)
        box(u+s*.185,y+h*.5+.59,d-2.62+j*.92,.48,h+1.18,.236,concrete,'alloy')
    }
  }
  for(const [x,d,n,stone] of [[-75,181,7,true],[-12,192,5,false],[73,173,8,false]]){
    const h=n*3.36
    box(x,y+h*.5,d,47.6,h,18.6,0x697e8a,'glazing')
    offices(walls,x,y,d,48,19,n,stone)
    const trim=stone?0xb3aca2:0x8495a1
    box(x,y+h+.212,d,48.67,.479,19.61,trim,'alloy')
    const offset=n%2?-11:8
    box(x+offset,y+h+1.36,d,14,1.96,8,0x7b898e)
    if(night)for(const s of sides)
      box(x+offset+s*6.7,y+h+2.49,d-3.7,.193,.31,.193,0xff572e,'lit')
    for(let i=0;i<4;i++)
      box(x+offset,y+h+.728+i*.39,d-4.14,13.78,.21,.423,0x434f55,'alloy')
    for(let i=0;i<n-4;i++)
      box(x-offset+i*2.82,y+h+1.04,d+2,2.23,1.25,3.98,0x99a4a7,'alloy')
    for(let j=0;j<n;j++){
      if(j%2===0){
        box(x,y+j*3.36+.094,d-9.61,48.5,.213,.42,trim,'alloy')
        for(const s of sides)box(x+s*24.09,y+j*3.36+.094,d,.41,.213,19.3,trim,'alloy')
      }
    }
    for(let i=-8;i<=8;i+=stone?4:2)box(x+i*3,y+h*.5,d-9.81,.171,h,.82,trim,'alloy')
  }
}

// Each terminal link shades the entry into the descending traffic ramp.
function portals(k,level,walls){
  const {box}=k
  for(const s of sides){
    box(s*53.958,roadY(level)-.062,107,.084,.123,8,iron)
    box(s*76,5.237,107.32,34,.616,8.52,0x687781)
    box(s*77,2.42,106.966,31.92,5.012,.365,iron,'alloy')
    box(s*77,2.42,111.271,31.92,5.012,.322,iron)
    box(s*91.998,2.424,109.1,.44,5.144,4,0x121a21)
    box(s*76,4.614,103.212,34,1.225,.294,zinc,'alloy')
    for(let i=0;i<6;i++){
      const u=s*(60+6*i)
      box(u,2.505,103.265,.65,5.091,.653,0x859093)
      box(u,4.858,106.97,.555,.251,8.1,iron)
      box(u,4.72,105.169,.164,.059,2.78,lamp,'lit')
      box(u,4.722,109.165,.164,.059,1.214,lamp,'lit')
      for(let j=0;j<3;j++)box(u,.52+j*.31,103.264,.659,.132,.664,j%2?iron:0xe6ac40)
      box(u,2.031,106.739,.252,4.097,.146,zinc)
    }
    const x=s*63
    box(x,6.741,109.83,6.184,2.687,27.69,0x526973,'glazing')
    box(x,5.518,109.83,6.825,.508,27.93,zinc)
    box(x,8.137,109.83,6.542,.352,27.924,zinc)
    walls.panel(x-s*3.127,5.728,108.312,24.64,2.28,-s,[778,486,1530,564])
    for(let i=0;i<=14;i++)box(x-s*3.118,6.789,96.138+i*1.956,.14,2.521,.134,iron)
    for(let i=0;i<6;i++){
      const d=96.19+i*3.912
      k.tube([x-s*3.252,5.756,d],[x-s*3.252,7.986,d+3.912],.135,zinc)
      box(x-s*3.284,7.861,d+1.956,.147,.084,2.74,k.night?lamp:zinc,k.night?'lit':'alloy')
    }
    box(x,grade(level)*.5+4.233,124.23,7.29,8.55-grade(level),7.42,0x78868f)
    for(let j=0;j<3;j++){
      const t=391+j*88
      walls.panel(x-s*3.703,.278+j*2.703,124.23,6.86,2.275,-s,[904,t,1093,t+87])
      box(x-s*3.77,.191+j*2.703,124.23,.412,.168,7.43,iron,'alloy')
    }
    box(x,8.529,124.23,7.95,.267,8.01,zinc)
    // The public path continues into a sheltered lobby beyond the last bay.
    // Its doors face down the pavement, clear of the vehicle return.
    const end=s*90.4
    box(end,2.49,99.48,3.4,5.29,6.91,0x637281,'alloy')
    walls.panel(end-s*1.761,.147,99.48,6.73,4.66,-s,[774,479,1093,655])
    box(end-s*1.941,3.24,99.48,.581,.521,6.86,0x162c40)
    box(end-s*2.12,2.91,99.48,.245,.12,4.62,lamp,'lit')
    for(let j=-2;j<=2;j++)
      box(end-s*1.822,1.484,99.48+j*1.592,.27,2.976,.132,zinc,'alloy')
    box(s*91.87,2.454,105.01,.173,5,3.862,0x1c272e)
    box(s*91.73,3.96,105.01,.15,.093,2.803,lamp,'lit')
  }
}

// Reuse the floor camera. Do not render the sampling road into its own
// reflection target, even when the adjacent departure floor is visible.
export function roadPolish(road,pass,wet,aggregate){
  road.layers.disable(4)
  road.material.customProgramCacheKey=()=>wet?'kerb-rain':'kerb-dry'
  road.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{enabled:pass.on,lanes:pass.image,screenSize:pass.size,asphaltMap:{value:aggregate}})
    shader.fragmentShader=`
      uniform sampler2D lanes,asphaltMap;
      uniform float enabled;
      uniform vec2 screenSize;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 metres=vMapUv*2.;
      vec2 stretch=metres*vec2(.216,.245);
      vec3 grit=texture2D(asphaltMap,stretch).rgb;
      vec3 fine=texture2D(asphaltMap,mat2(.55,.83,-.83,.55)*stretch*1.73).rgb;
      float chips=clamp(dot(grit+fine,vec3(.255,1.36,.155))-.31,-.207,.56);
      outgoingLight*=vec3(1.04,1.023,.99)*(1.+chips);
      vec3 dirt=texture2D(map,vMapUv*vec2(.0625,.24)).rgb;
      float stone=texture2D(map,vMapUv*.65).r-.62;
      vec2 stain=metres*vec2(.057,.117);
      vec2 sheet=texture2D(map,stain*.085).rg-.61;
      float rain=smoothstep(-.089,.084,sheet.x+.53*(dirt.r-.61)+.014*cos(stain.x*5.));
      outgoingLight*=(.964+.71*stone+.12*rain)*${wet?'mix(.88,.56,rain)':'1.'};
      if(enabled>.01){
        vec2 st=gl_FragCoord.xy/screenSize;
        vec2 wobble=vec2(stone,dirt.b-.62)*mix(.044,.009,rain)+vec2(sheet.x,-sheet.y)*.009;
        float gloss=1.-abs(dot(normal,normalize(vViewPosition)));
        float lod=clamp(1.35+log2(float(textureSize(lanes,0).x)/480.)+.97*(1.-rain),.39,3.21);
        vec3 reflected=textureLod(lanes,clamp(vec2(st.x,1.-st.y)+wobble,.001,.999),lod).rgb;
        outgoingLight=mix(outgoingLight,reflected,${wet?'(.074+gloss*.645)*(.32+.68*rain)':'gloss*(.018+.024*rain)'});
      }
      #include <opaque_fragment>`)
  }
}
