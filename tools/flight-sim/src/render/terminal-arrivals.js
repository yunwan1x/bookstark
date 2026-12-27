// Storey-local (u,d) in metres. Each fixed installation owns both its
// rendered assembly and its plan footprint. Sign gantries are overhead.
const navy=0x11283c,black=0x1b252d,slate=0x41525d,steel=0x98a3a7,silver=0xc9cfd0
const shell=0xe3e1d9,pale=0xf1ede0,gold=0xffc435,green=0x096657,red=0x963b32
const light=0xffedc7,mint=0x68f4bd,blue=0x215178,teal=0x206568
const sides=[-1,1],pi=Math.PI
const fixtures=[]
function place(u,d,w,l,draw){
  fixtures.push({block:[u,d,w/2,l/2],draw:k=>draw(k,u,d)})
}
const local=(k,hk,jp)=>k.hk?hk:jp

function banner(k,u,d,w,text,english,back='',reverse='',tone=navy,y=3.39){
  for(const s of sides){
    const x=u+s*(w*.5-.26)
    k.post(x,(5.19+y)/2,d,.045,5.19-y,steel)
    k.box(x,5.153,d,.214,.083,.133,slate,'alloy')
    k.box(x,y+.448,d,.169,.064,.137,steel,'alloy')
  }
  k.box(u,y,d,w,.854,.182,black,'alloy')
  k.box(u,y+.411,d,w-.026,.018,.188,gold,'lit')
  k.box(u,y-.431,d,w-.158,.014,.071,light,'lit')
  k.sign(u,y,d-.094,w-.071,.796,text,english,'S',tone)
  if(back)k.sign(u,y,d+.094,w-.071,.796,back,reverse,'N',navy)
  else if(d<=66)k.sign(u,y,d+.094,w-.071,.796,local(k,'請勿逆行','逆行禁止'),'No entry','N',navy)
}
function display(k,u,d,w,h,type,y,face='S'){
  const s=face==='N'?1:-1
  k.round(u,y,d,w+.107,h+.114,.15,black,'polymer')
  k.screen(u,y,d+s*.079,w,h,type,face)
  k.box(u+w*.46,y-h*.5-.03,d+s*.077,.036,.008,.004,mint,'lit')
}
function directory(type){
  return (k,u,d)=>{
    k.round(u,.081,d,1.86,.162,.64,slate,'alloy')
    k.box(u,.581,d,1.61,.91,.317,navy)
    k.box(u,.643,d-.169,1.5,.83,.042,pale,'oak')
    k.box(u,.989,d-.209,1.602,.017,.056,light,'lit')
    display(k,u,d,1.72,.954,type,1.576)
    k.box(u,2.294,d,1.83,.398,.156,navy)
    k.box(u,2.497,d,1.828,.013,.156,gold,'lit')
    k.sign(u,2.294,d-.083,1.793,.372,type==='map'?local(k,'樓層指南','フロア案内'):
      local(k,'機場快綫','空港線'),type==='map'?'Information':'Airport Express')
    k.box(u,.453,d-.197,.868,.274,.034,navy,'alloy')
    k.sign(u,.453,d-.218,.839,.247,'L1   /   '+(type==='map'?'i':'B1   ←'),'','S',navy,gold)
    for(const s of sides)k.box(u+s*.765,.605,d-.185,.022,.773,.035,steel,'alloy')
  }
}

// Glazed dividers leave both the main line and the narrow staffed lanes open.
function partition(from,to,d){
  const w=to-from
  place((from+to)/2,d,w,.31,(k,u)=>{
    const bays=Math.ceil(w/2.35),pitch=w/bays
    k.box(u,.117,d,w,.234,.31,silver,'alloy')
    k.box(u,3.384,d,w,1.251,.296,navy)
    k.box(u,2.754,d,w,.022,.227,light,'lit')
    for(let i=0;i<bays;i++){
      const x=from+(i+.5)*pitch
      k.box(x,1.48,d,pitch-.029,2.519,.043,0x92b8c5,'glass')
      k.box(x,1.342,d,pitch-.046,.119,.047,0xb1c6c6)
      k.box(x,1.433,d,pitch-.046,.015,.047,0xb1c6c6)
      k.box(x,3.395,d,pitch-.014,1.194,.31,pale,'walnut')
      k.box(x-(pitch-.05)/2,1.48,d,.05,2.547,.113,steel,'alloy')
    }
    for(let x=from+.2;x<to;x+=4.6)k.post(x,4.576,d,.066,1.227,steel)
  })
}
function inspection(k,u,d,passport){
  // Flat mounting shoe, rubber gasket and stainless kick plate. A
  // scaled round cabinet alone leaves its lower corners in mid-air.
  k.box(u,.029,d,.396,.058,1.874,0x30383d,'rubber')
  k.box(u,.11,d,.392,.111,1.86,steel,'brushed')
  k.box(u,.171,d,.385,.013,1.858,slate,'alloy')
  k.round(u,.558,d,.376,.838,1.841,silver,'brushed')
  k.round(u,.995,d,.395,.115,1.881,black,'polymer')
  k.box(u,.853,d-.925,.263,.048,.015,black)
  k.box(u,.853,d-.939,.222,.024,.013,mint,'lit')
  // Access door, optical sensors and the service keyway on each flank.
  for(const s of sides){
    k.box(u+.188*s,.555,d,.005,.654,1.521,slate,'alloy')
    k.box(u+.191*s,.555,d,.005,.636,1.503,0xd9dcd9,'brushed')
    k.box(u+.195*s,.785,d-.59,.005,.036,.088,slate)
    k.box(u+.194*s,.64,d,.006,.089,1.482,navy,'glazing')
    for(const offset of [-.576,0,.576]){
      k.box(u+.198*s,.64,d+offset,.004,.051,.048,black,'polymer')
      k.box(u+.2*s,.64,d+offset,.002,.019,.017,0x53717d,'glazing')
    }
    for(let j=0;j<4;j++)k.box(u+.194*s,.295+j*.024,d+.5,.006,.01,.228,slate,'alloy')
  }
  k.box(u,.561,d-.922,.283,.275,.033,slate,'alloy')
  k.sign(u,.561,d-.943,.257,.24,'↑','','S',navy,mint)
  k.box(u,.243,d-.921,.206,.058,.019,slate,'alloy')
  if(!passport)return
  // Document bed, lit registration marks and the face camera above it.
  k.box(u,1.061,d-.543,.285,.021,.366,0x334e61,'polymer')
  for(const s of sides)k.box(u+s*.126,1.074,d-.543,.009,.006,.295,mint,'lit')
  k.box(u,1.074,d-.543,.09,.005,.124,navy)
  k.box(u,1.078,d-.543,.069,.004,.011,silver)
  k.box(u,1.079,d-.564,.061,.004,.009,silver)
  k.post(u,1.35,d+.14,.069,.716,steel)
  k.round(u,1.537,d+.124,.389,.54,.092,black,'polymer')
  k.screen(u,1.541,d+.075,.34,.191,'passport')
  k.box(u,1.375,d+.075,.268,.023,.018,slate)
  k.box(u,1.375,d+.063,.161,.012,.011,mint,'lit')
  k.box(u,1.754,d+.074,.091,.05,.018,blue,'polymer')
  k.box(u,1.754,d+.062,.035,.033,.013,black)
  for(const s of sides)k.box(u+s*.16,1.75,d+.068,.016,.042,.022,light,'lit')
}

function desktop(k,u,d){
  k.box(u,.032,d,2.786,.064,.876,black,'rubber')
  k.round(u,.555,d,2.806,.893,.875,slate,'polymer')
  k.box(u,.101,d,2.84,.121,.91,steel,'alloy')
  for(let i=-2;i<=2;i++)k.box(u+i*.553,.557,d-.441,.542,.746,.046,pale,'oak')
  k.box(u,.957,d-.461,2.703,.019,.022,light,'lit')
  k.round(u,1.044,d,2.91,.081,.978,pale,'terrazzo')
  k.post(u+.553,1.233,d+.059,.064,.327,steel)
  k.round(u+.553,1.433,d+.059,.538,.329,.05,black,'polymer')
  k.box(u+.553,1.434,d+.086,.489,.283,.011,0x286178,'lit')
  for(let i=-2;i<=2;i++)k.box(u+.553+i*.042,1.436,d+.03,.016,.158,.013,slate)
  k.box(u+.553,1.101,d+.306,.416,.032,.148,black)
  k.round(u-.941,1.146,d,.258,.123,.278,slate,'polymer')
  k.box(u-.941,1.21,d,.173,.011,.191,0x374652,'polymer')
  k.box(u-.941,1.219,d-.076,.163,.008,.009,mint,'lit')
}
function checkpoint(d,passport){
  const accent=passport?blue:green
  for(const s of sides){
    // The 2.8 m channel takes wheelchairs and passengers with loaded carts.
    const stations=passport?[1.6,3.55,7.75,10.1,12.45,14.8,17.15]:[1.6,3.55,7.75,10.1]
    for(const x of stations)place(x*s,d,.4,1.884,(k,u)=>inspection(k,u,d,passport))
    place(s*5.65,d,2.91,.978,(k,u)=>{
      desktop(k,u,d)
      k.box(u,.562,d-.479,1.575,.394,.041,navy)
      k.sign(u,.562,d-.503,1.52,.343,passport?
        local(k,'人工櫃檯','有人カウンター'):local(k,'海關','税関'),passport?'Assistance':'Customs','S',accent)
      // Desk identity is readable above approaching crowds.
      k.box(u,2.68,d-.269,2.897,.716,.125,slate,'alloy')
      k.sign(u,2.68,d-.336,2.85,.668,(passport?'A':'C')+(u<0?'01':'02'),
        passport?'Passport control':'Customs','S',navy,gold)
      for(const i of sides)k.post(u+i*1.367,4.07,d-.269,.054,2.221,steel)
      if(passport){
        k.box(u,1.767,d-.269,2.838,1.005,.034,0xb3d0d5,'glass')
        k.box(u,2.298,d-.269,2.879,.069,.093,steel,'alloy')
        for(const i of sides)k.post(u+i*1.406,1.675,d-.269,.05,1.231,silver)
      }
    })
    if(passport){
      // Short merge lanes end before the lateral passage from the escalator.
      for(const x of [3.55,7.75,12.45,17.15]){
        place(s*x,29.2,.31,6.31,(k,u)=>{
          for(let i=-2;i<=2;i++){
            k.post(u,.039,29.2+1.5*i,.307,.078,steel)
            k.post(u,.517,29.2+1.5*i,.056,.96,silver)
            k.post(u,.969,29.2+1.5*i,.084,.106,navy,'polymer')
          }
          k.box(u,.932,29.2,.018,.055,6,blue,'wool')
        })
      }
    }
    const inner=passport?17.35:10.3,outer=!passport&&s<0?33.4:53.8
    partition(s>0?inner:-outer,s>0?outer:-inner,d)
  }
}
checkpoint(38,true)
checkpoint(66,false)

function checkpointSigns(k,d,passport){
  const color=passport?blue:green
  const title=passport?local(k,'入境檢查','入国審査'):local(k,'海關','税関')
  banner(k,0,d,7.6,title+'    ↑',passport?'Immigration':'Customs',
    local(k,'請勿進入','進入禁止'),'No entry',color)
  for(const s of sides){
    const u=s*(passport?12.45:8.98)
    const name=passport?local(k,'自助通道','自動化ゲート'):s>0?
      local(k,'物品申報','申告あり'):local(k,'無申報物品','申告なし')
    banner(k,u,d,passport?9.62:4.374,name,passport?'Automated gates':
      s>0?'Goods to declare':'Nothing to declare','','',!passport&&s>0?red:color)
    for(const delta of passport?[-3.525,-1.175,1.175,3.525]:[0]){
      k.round(u+delta,2.873,d,.39,.175,.128,black,'alloy')
      k.sign(u+delta,2.873,d-.068,.346,.142,'↓','','S',0x082d2e,mint)
    }
  }
}

// Race distance is measured along the centre of the 1.2 m return bed.
// Tangents match at all four joins, so a case never snaps on the bends.
const run=21,radius=2.4,arc=pi*radius,lap=2*(run+arc)
function along(m){
  const dist=(m%lap+lap)%lap
  const side=dist<run+arc?1:-1
  const q=side===1?dist:dist-run-arc
  const start=side===1?0:pi
  if(q<run)return [side*(q-run/2),-side*radius,start]
  const angle=start+(q-run)/radius
  return [side*run/2+radius*Math.sin(angle),-radius*Math.cos(angle),angle]
}

// Sweep the same centreline as the bags. UV.x is distance along the bed,
// so the tread opens like a fan at a turn without sliding under a case.
const beltSpeed=.49
function movingBed({T,root},u,d,count){
  if(!root||!T)return
  const xyz=[],uv=[],indices=[]
  function section(m){
    const [x,z,yaw]=along(m),j=xyz.length/3
    for(const offset of [-.606,.562]){
      xyz.push(x+offset*Math.sin(yaw),.573,-z+offset*Math.cos(yaw))
      uv.push(m,offset)
    }
    if(j)indices.push(j-2,j-1,j,j-1,j+1,j)
  }
  section(0)
  for(const start of [run,2*run+arc]){
    for(let i=0;i<=48;i++)section(start+i*arc/48)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const material=new T.MeshStandardMaterial({color:0x403e3b,roughness:.736,metalness:.025})
  const travel={value:0},centres=new Float32Array(count*4),extent=new Float32Array(count*2)
  material.customProgramCacheKey=()=>'claim-bed-'+count
  material.onBeforeCompile=shader=>{
    shader.uniforms.travel=travel
    shader.uniforms.centres={value:centres}
    shader.uniforms.extent={value:extent}
    shader.vertexShader='varying vec4 bed;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n bed=vec4(uv,position.xz);')
    // Mute distant joints before they become subpixel. Polished tracks
    // darken into the apron on both sides of the running surface.
    shader.fragmentShader=`
      varying vec4 bed;
      uniform float travel;
      uniform vec4 centres[${count}];
      uniform vec2 extent[${count}];
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float panel=mod(bed.x-travel,${lap})*${228/lap};
      float edge=abs(fract(panel+.5)-.5);
      float aa=max(.002,fwidth(bed.x)*${228/lap});
      float seam=1.-smoothstep(.013-aa,.013+aa,edge);
      float lip=1.-smoothstep(.016,.042+aa,edge);
      float worn=1.-smoothstep(.15,.565,abs(bed.y));
      float track=sin(bed.y*175.+2.3*sin(bed.y*51.)+.61*sin(bed.y*112.)+floor(panel)*.63);
      float tint=.935+.048*sin(floor(panel)*4.13)+.018*track*(1.-smoothstep(.004,.02,fwidth(bed.y)));
      float lightness=tint*(.72+.38*worn)*mix(1.+.21*lip-.89*seam,.98,smoothstep(.075,.38,aa));
      for(int i=0;i<${count};i++){
        vec2 dp=bed.zw-centres[i].xy;
        vec2 dir=centres[i].zw;
        vec2 q=abs(vec2(dot(dp,dir),dot(dp,vec2(-dir.y,dir.x))))-extent[i];
        float contact=length(max(q,0.))+min(max(q.x,q.y),0.);
        lightness*=.34+.66*smoothstep(-.035,.117,contact);
      }
      outgoingLight=(outgoingLight+diffuseColor.rgb*.08)*lightness;
      #include <opaque_fragment>`)
  }
  const bed=new T.Mesh(geo,material)
  bed.name='Baggage reclaim slats'
  bed.position.set(u,0,-d)
  bed.receiveShadow=true
  root.add(bed)
  return (i,t,x,z,yaw,w,l)=>{
    if(!i)travel.value=t*beltSpeed%lap
    centres[i*4]=x;centres[i*4+1]=-z
    centres[i*4+2]=Math.cos(yaw);centres[i*4+3]=-Math.sin(yaw)
    extent[i*2]=w*.46;extent[i*2+1]=l*.46
  }
}

const bags=[0x52769c,0xba5843,0x535b63,0x558d90,0x9a5165,0xc5baaa,0x696979,0xe1a353,0x314964]
function circulating(k,u,d,index,distance,bed,slot){
  k.animate(m=>{
    // Cases lie flat. Keep even the edge binding and paper routing tag
    // in the same finish to limit draw calls per moving group.
    const w=.624+.061*(index%3),l=.399+.052*(index%2),h=.241+.022*(index%4)
    const dye=bags[index%bags.length],finish=index%3===1?'linen':'lacquer'
    const piece=(x,y,z,a,b,c,color)=>m.box(x,y,z,a,b,c,color,finish)
    const shell=(x,y,z,a,b,c,color)=>m.round(x,y,z,a,b,c,color,finish)
    // Round both halves separately. The recessed zipper tape follows
    // their corners without the square fins of a box-shaped belt.
    const seam=h*(finish==='linen'?.53:.48)
    shell(0,seam*.5-.003,0,w,seam-.006,l,dye)
    shell(0,(h+seam)*.5+.003,0,w,h-seam-.006,l,dye)
    shell(0,seam,0,w-.005,.024,l-.005,0x252e39)
    shell(0,seam,0,w-.002,.005,l-.002,0x757979)
    for(const side of sides){
      const x=w*.19+side*.018
      piece(x,seam,-l*.5,.025,.026,.013,silver)
      piece(x+side*.025,seam-.007,-l*.5-.008,.042,.013,.006,steel)
    }
    // A case lying on its back presents two pairs of wheels at its foot.
    // The wheel axles run across the case, parallel to the carry handle.
    for(const side of sides){
      const z=side*l*.344
      for(const y of [.052,h-.052]){
        const centre=w*.5+.041
        shell(w*.5-.004,y,z,.063,.078,.061,0x313944)
        m.tube([centre,y,z-.017],[centre,y,z+.017],.071,black,finish)
        m.tube([centre,y,z-.019],[centre,y,z+.019],.034,steel,finish)
      }
      shell(-w*.5-.009,seam,side*.091,.045,.042,.038,slate)
      piece(-w*.5+.02,seam,side*.091,.068,.036,.044,black)
      shell(side*.077,seam,l*.5,.036,.043,.036,slate)
    }
    shell(-w*.5-.039,seam,0,.028,.034,.196,black)
    piece(-w*.5-.054,seam,0,.004,.012,.148,steel)
    shell(0,seam,l*.5+.02,.176,.029,.024,black)
    if(finish==='linen'){
      // Piped gusset, padded outer pocket and webbing which follows
      // the sides of the pocket down to the softer shell.
      shell(0,h+.004,0,w*.806,.029,l*.787,black)
      shell(0,h+.021,0,w*.796,.038,l*.772,dye)
      piece(.037,h+.04,0,.009,.004,l*.591,slate)
      piece(.037,h+.045,.088,.018,.007,.042,silver)
      const strap=index%2?0xf2b637:0x99b4a7
      for(const side of sides){
        const x=side*w*.257
        piece(x,h+.043,0,.035,.007,l*.774,strap)
        for(const edge of sides){
          piece(x,h+.021,edge*l*.387,.035,.047,.007,strap)
          piece(x,h+.003,edge*l*.443,.035,.007,l*.117,strap)
          piece(x,h*.5+.002,edge*l*.5,.035,h,.007,strap)
        }
        shell(x,h+.05,-.06,.049,.017,.068,black)
        piece(x,h+.059,-.06,.033,.005,.027,steel)
      }
    }else{
      // Raised mouldings taper towards the shoulders of the shell.
      const n=index%2?3:2
      for(let j=-n;j<=n;j++){
        const length=w*(.818-.102*(j/n)**2),z=j*l*.316/n
        shell(0,h+.001,z,length,.023,.029,dye)
      }
      shell(w*.278,h+.015,0,.077,.009,.051,silver)
      piece(w*.278,h+.02,0,.051,.003,.016,slate)
    }
    // Position the routing label clear of the straps and zipper pull.
    const soft=finish==='linen'
    const tagTop=h+(soft?.042:.014),x0=-w*(soft?.132:.233)
    const label=(z,y,a,b,c,color)=>piece(x0,tagTop+y,z,a,b,c,color)
    label(0,0,.086,.004,.189,0xfffcf4)
    label(-.078,.003,.085,.002,.018,index%2?0xc98239:0x427c95)
    label(-.049,.003,.064,.002,.012,black)
    label(-.029,.003,.051,.002,.005,slate)
    let z=-.01
    for(const width of [.006,.003,.009,.003,.005,.008,.003,.005]){
      label(z+width*.5,.003,.066,.002,width,black)
      z+=width+.004
    }
    label(.078,.003,.052,.002,.004,slate)
    return (object,t)=>{
      const [x,z,yaw]=along(distance+t*beltSpeed)
      object.position.set(u+x,.574,-d-z)
      object.rotation.y=yaw+.446*Math.sin(index*17+.49)
      bed?.(slot,t,x,z,object.rotation.y,w,l)
    }
  })
}
// The floor light map sits 73 cm below the terrazzo island. Bake soft
// contact rings into one vertex-coloured mesh above its two end caps.
function islandShade({root,T},u,d,info,end){
  if(!root||!T)return
  const xyz=[],rgba=[],indices=[]
  function shade(x,r,spread,opacity,depth=r){
    const n=20
    if(depth!==r){
      const j=xyz.length/3
      for(let i=1;i<n-1;i++)indices.push(j,j+i,j+i+1)
    }
    for(const [a,alpha] of [[0,opacity],[.27,.53*opacity],[1,0]]){
      const j=xyz.length/3
      for(let i=0;i<n;i++){
        const angle=2*pi*i/n
        xyz.push(x+(r+spread*a)*Math.cos(angle),.731,-d-(depth+spread*a)*Math.sin(angle))
        rgba.push(.008,.013,.022,alpha)
        if(a){
          const p=j+i,q=j+(i+1)%n
          indices.push(p-n,p,q,p-n,q,q-n)
        }
      }
    }
  }
  shade(end,.693,.265,.45)
  shade(info,1.42,.59,.16,.185)
  for(const sign of sides){
    shade(info+sign*1.3,.116,.189,.58)
    shade(u+sign*1.48,.108,.141,.53)
    shade(u+sign*2.751,.58,.224,.44)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }))
  mesh.name='Baggage island contacts'
  root.add(mesh)
}

// A metal plinth carries four high-contrast, backlit belt numbers.
export function reclaimPylon(k,end,d,n){
  const face=0x152952,letter=0xf6f9ff
  k.round(end,.942,d,.978,.194,.978,slate,'brushed')
  k.round(end,2.193,d,.966,2.356,.966,face,'polymer')
  k.round(end,2.419,d,.975,.029,.975,silver,'alloy')
  k.round(end,3.361,d,.954,.037,.954,light,'lit')
  k.round(end,3.406,d,.982,.061,.982,face,'brushed')
  for(const s of sides){
    k.sign(end,2.88,d+.487*s,.746,.714,n,'',s>0?'N':'S',face,letter)
    k.sign(end+.487*s,2.88,d,.746,.714,n,'',s>0?'E':'W',face,letter)
    k.box(end,1.14,d+.482*s,.74,.031,.012,silver,'brushed')
    k.box(end+.482*s,1.14,d,.012,.031,.74,silver,'brushed')
  }
}

function carousel(k,u,d){
  const top=0x353b3f
  // Concentric cast end caps continue the recessed kick plate, satin
  // apron and rubber belt around the ends. Narrow joints follow the radius.
  for(const [r,y,h,c,mat] of [[2.88,.083,.166,black,'rubber'],[2.958,.298,.29,silver,'brushed'],
    [3,.459,.048,silver,'brushed'],[2.982,.505,.048,black,'rubber'],
    [2.97,.548,.048,top,'tyre'],[1.821,.593,.126,silver,'brushed'],
    [1.73,.664,.052,slate,'alloy'],[1.679,.706,.046,pale,'terrazzo']]){
    // Support slats sit beneath the continuous moving tread.
    const relief=c===top?.019:0
    k.box(u,y-relief*.5,d,run,h-relief,2*r,c,mat)
    for(const s of sides)k.post(u+s*run/2,y-relief*.5-.001,d,2*r,h-relief-.002,c,mat)
  }
  for(const s of sides){
    for(let i=0;i<84;i++){
      const x=u-run/2+(i+.5)*.25
      k.box(x,.556,d+s*radius,.242,.012,1.14,i%4?top:0x41474a,'tyre')
    }
    const centre=u+s*run/2
    // Continue the kick rail and safety edge on tangents to the bend.
    // Keep service latches off the dark vertical expansion joints.
    const sweep=pi/36,span=2*Math.tan(sweep/2)
    for(let i=0;i<36;i++){
      const theta=(i+.5)*sweep,x=Math.sin(theta)*s,z=-Math.cos(theta)*s
      const trim=(r,y,width,h,l,c,mat)=>k.box(centre+x*r,y,d+z*r,width,h,l,c,mat,theta)
      trim(2.945,.303,2.961*span,.279,.031,silver,'brushed')
      trim(2.945,.159,2.968*span,.024,.046,slate,'rubber')
      trim(2.959,.296,2.979*span,.033,.04,steel,'alloy')
      trim(2.984,.523,3.012*span,.098,.057,silver,'brushed')
      trim(2.952,.572,2.968*span,.011,.032,gold,'polymer')
      if(i%6===0){
        trim(2.962,.303,.009,.255,.005,slate,'rubber')
        k.box(centre+x*2.968-z*.084,.378,d+z*2.968+x*.084,.078,.022,.018,black,'rubber',theta)
      }
    }
    k.box(u,.523,d+s*2.985,run,.098,.055,silver,'brushed')
    k.box(u,.572,d+s*2.952,run,.011,.032,gold,'polymer')
    k.box(u,.296,d+s*2.966,run,.033,.026,steel,'alloy')
    k.box(u,.159,d+s*2.959,run,.024,.02,slate,'rubber')
    // Mark the keep-clear strip across the entire loading edge.
    k.box(u,.011,d+s*3.706,run,.01,.049,0xe5ab35,'polymer')
    for(let j=0;j<24;j++){
      const angle=(j+.5)*pi/24,x=centre+3.706*Math.sin(angle)*s,z=d-3.706*Math.cos(angle)*s
      k.box(x,.011,z,.487,.01,.049,0xe5ab35,'polymer',angle)
    }
    k.box(u,.668,d+s*1.778,run,.024,.055,light,'lit')
    for(let i=-3;i<=3;i++){
      k.box(u+i*2.95,.303,d+s*2.959,.01,.26,.008,slate,'alloy')
      k.box(u+i*2.95+.095,.378,d+s*2.962,.079,.023,.019,black,'rubber')
      if(i%2===0){
        k.box(u+i*2.95+.76,.314,d+s*2.982,.71,.157,.036,black,'rubber')
        k.sign(u+i*2.95+.76,.314,d+s*3.004,.661,.142,
          '→    →    →','',s<0?'S':'N',navy,gold)
      }
    }
    // Recessed emergency stop enclosure on the immobile inner rail.
    k.round(u+s*9.98,.834,d-s*1.403,.26,.292,.221,gold,'polymer')
    k.post(u+s*9.98,1.009,d-s*1.403,.132,.072,red,'polymer')
  }
  // The illuminated poster is bolted to the stationary inner island.
  for(const s of sides){
    k.post(u+s*1.48,1.032,d,.078,.608,silver,'brushed')
    k.post(u+s*1.48,.748,d,.226,.038,steel)
    k.photo(u,2.106,d+s*.087,3.648,2.052,k.hk?6:7,s>0?'N':'S')
  }
  k.box(u,2.106,d,3.793,2.197,.166,black,'brushed')
  k.box(u,1.037,d,3.54,.017,.172,light,'lit')
  // Feed hatch with overlapping rubber fingers on a raised island.
  const hatch=u+Math.sign(u)*5.7
  k.box(hatch,1.364,d,4.76,1.307,2.464,steel,'brushed')
  k.round(hatch,2.073,d,4.91,.169,2.527,silver,'brushed')
  for(const s of sides){
    const edge=hatch+s*2.385
    k.box(edge,1.352,d,.016,1.147,2.212,slate)
    k.box(edge+s*.014,1.352,d,.018,1.115,2.18,silver,'brushed')
    for(let j=0;j<7;j++)k.box(edge+s*.025,1.68-j*.045,d,.008,.017,1.551,black)
    k.box(edge+s*.031,1.113,d,.022,.056,.254,black)
    k.box(hatch,1.303,d+s*1.238,4.43,1.031,.039,black,'rubber')
    for(let i=-9;i<=9;i++){
      const lift=.019*(1+Math.sin(15*i+.41*u))
      k.box(hatch+.228*i,1.371+lift*.5,d+s*(1.272+.009*(i%2)),
        .216,.896-lift,.043,i%2?0x34393b:0x2e3439,'rubber')
    }
    k.box(hatch,1.865,d+s*1.279,4.499,.039,.062,light,'lit')
    k.box(hatch,1.805,d+s*1.302,4.467,.057,.058,steel,'brushed')
    // A gravity conveyor slopes from beneath the rubber strips to the
    // stationary sill. Side channels cover the roller ends.
    k.box(hatch,.743,d+s*1.456,4.483,.039,.441,slate,'rubber')
    for(let i=0;i<7;i++){
      const z=d+s*(1.306+.086*i),y=.848-.024*i
      k.tube([hatch-2.185,y,z],[hatch+2.185,y,z],.081,silver,'brushed')
    }
    for(const end of sides){
      const x=hatch+end*2.196
      k.tube([x,.858,d+s*1.278],[x,.698,d+s*1.866],.087,steel,'alloy')
      k.box(x,1.311,d+s*1.305,.062,.902,.083,steel,'brushed')
      k.box(x,1.657,d+s*1.35,.039,.136,.017,mint,'lit')
    }
  }
  const info=u-Math.sign(u)*7.42
  for(const s of sides){
    k.post(info+1.3*s,2.945,d,.092,4.463,steel)
    display(k,info,d+s*.106,3.433,1.904,u>0?'belt01':'belt02',2.182,s===1?'N':'S')
  }
  const n=u>0?'01':'02'
  // Floor-mounted number totem on the stationary island. Distinct
  // from the departure screens, it can be read end-on at the bend.
  const end=u-Math.sign(u)*run/2
  islandShade(k,u,d,info,end)
  k.post(end,.798,d,1.438,.162,steel)
  reclaimPylon(k,end,d,n)
  for(const x of sides){
    k.post(info+1.3*x,.778,d,.244,.119,slate)
    k.post(u+2.751*x,.784,d,1.197,.13,steel)
    k.plant(u+2.751*x,.849,d,1.147)
  }
  banner(k,info,d,3.707,n+'   '+local(k,'行李提取','手荷物受取'), 'Baggage reclaim',
    n+'   '+local(k,'行李提取','手荷物受取'),'Baggage reclaim',navy,3.736)
  const positions=u>0?[0,1.57,4.34,9.1,12.5,19.2,22.41,31,46.3,52.6]:[6.2,12.5,21,27.8,35.9,49.1]
  const bed=movingBed(k,u,d,positions.length)
  positions.forEach((m,i)=>circulating(k,u,d,i+(u<0?4:0),m,bed,i))
}
for(const s of sides){
  const u=17*s
  place(u,52,run,6,carousel)
  // Approximate each semicircle with narrow bands, avoiding invisible
  // square corners where people step around the claim belt.
  for(const end of sides)for(let j=0;j<8;j++){
    const r=3/8,half=Math.sqrt(9-(r*j)**2)
    place(u+end*(run*.5+(j+.5)*r),52,r,2*half,()=>{})
  }
}

// Staff counter, recessed service wall, freestanding monitor and light canopy.
// A gap at either end lets staff enter behind the desk without clipping it.
function service(u,d,hk,jp,en,type){
  place(u,d,5.82,.978,k=>{
    for(const s of sides)desktop(k,u+s*1.455,d)
    k.box(u,.558,d-.483,2.72,.38,.033,navy)
    k.sign(u,.558,d-.502,2.67,.363,local(k,hk,jp),en)
    k.round(u,3.418,d+1.202,6.83,.256,3.909,shell)
    k.box(u,3.274,d-.228,6.504,.047,.153,light,'lit')
    k.box(u,3.146,d-.656,6.806,.745,.173,navy)
    k.sign(u,3.146,d-.746,6.711,.69,local(k,hk,jp),en,'S',teal)
  })
  place(u,d+2.676,6.643,.781,k=>{
    k.box(u,1.653,d+2.789,6.633,3.284,.537,slate)
    for(let i=-5;i<=5;i++){
      const x=u+i*.602
      k.box(x,1.684,d+2.50,.592,3.19,.067,pale,'oak')
      k.box(x,1.638,d+3.061,.589,3.14,.011,silver)
    }
    display(k,u,d+2.365,2.748,1.55,type,1.886)
    for(const s of sides)k.box(u+s*2.927,1.754,d+2.457,.038,2.921,.031,light,'lit')
  })
}
service(40.8,51.6,'行李服務','手荷物案内','Baggage services','belt')
service(22.7,90.2,'的士服務','タクシー案内','Taxi information','map')
service(-22.7,90.2,'巴士售票','バス乗車券','Bus tickets','map')

// Oversize collection bay. Rubber strips hang from a roll-up shutter;
// the ends of the roller axles sit inside the two steel channels.
place(-41,53.43,7.32,1.14,()=>{})
place(-41,51.72,5.743,2.64,(k,u)=>{
  const d=52.2
  k.box(u,1.671,d+1.23,7.32,3.342,1.14,silver,'alloy')
  k.box(u,1.523,d+.634,5.62,2.104,.093,black,'rubber')
  for(let i=-11;i<=11;i++)k.box(u+i*.24,1.617,d+.555,.232,1.874,.04,i%2?slate:0x303b42,'rubber')
  k.box(u,.309,d-.48,5.743,.618,2.64,steel,'alloy')
  for(const s of sides)k.box(u+2.797*s,.652,d-.48,.115,.132,2.64,steel,'alloy')
  for(let i=-10;i<=10;i++)
    k.tube([u-2.75,.642,d-.51+i*.121],[u+2.75,.642,d-.51+i*.121],.108,silver)
  k.box(u,2.96,d+.601,6.12,.71,.139,navy)
  k.sign(u,2.96,d+.527,6.03,.628,local(k,'大型行李','大型手荷物'),'Oversize baggage')
  k.round(u-.845,.883,d-.742,1.635,.382,.354,navy,'rubber')
  for(const i of sides)k.box(u-.845+i*.522,.883,d-.742,.06,.394,.366,gold)
})

// Three-wheel baggage carts. The narrow nose fits between the next
// pair of uprights, leaving its rear casters clear of the preceding deck.
function trolleys(k,u,d){
  k.box(u,.043,d,2.51,.086,2.96,slate,'rubber')
  for(const dir of sides)k.box(u+dir*1.19,.146,d,.085,.12,2.96,silver,'brushed')
  for(const lane of [-.72,0,.72])for(let j=0;j<3;j++){
    const x=u+lane,z=d-1.365+j*.776
    const caster=(a,b)=>{
      k.tube([a-.025,.151,b],[a+.025,.151,b],.13,black,'rubber')
      k.tube([a-.029,.151,b],[a+.029,.151,b],.067,silver)
      k.box(a,.226,b,.059,.032,.093,steel,'alloy')
    }
    caster(x,z+.811)
    k.round(x,.259,z+.466,.422,.042,.774,steel,'alloy')
    for(const a of [.195,.646])k.tube([x-.258,.255,z+a],[x+.258,.255,z+a],.039,steel)
    for(const dir of sides){
      const edge=x+dir*.258
      caster(edge,z+.195)
      k.tube([edge,.258,z+.195],[edge,1.035,z],.039,silver)
      k.tube([edge,.262,z+.195],[x+dir*.193,.262,z+.817],.039,steel)
      k.tube([edge,.264,z+.646],[edge,.802,z+.415],.03,steel)
      k.box(x+dir*.152,.285,z+.465,.03,.012,.724,slate,'rubber')
      k.box(edge,.802,z+.25,.022,.026,.353,silver,'alloy')
      for(const a of [.088,.414])k.box(edge,.719,z+a,.018,.175,.018,silver,'alloy')
    }
    k.tube([x-.282,1.035,z],[x+.282,1.035,z],.062,teal,'polymer')
    k.tube([x-.258,.988,z+.01],[x+.258,.988,z+.01],.021,black)
    k.box(x,.638,z+.25,.529,.026,.344,steel,'alloy')
    for(const a of [.088,.414]){
      k.box(x,.802,z+a,.518,.026,.022,silver,'alloy')
      k.box(x,.714,z+a,.518,.014,.015,steel,'alloy')
      for(const i of [-2,-1,0,1,2])k.box(x+i*.087,.724,z+a,.01,.153,.012,steel,'alloy')
    }
    k.box(x,.724,z+.071,.287,.119,.019,teal)
    k.box(x,.724,z+.059,.196,.024,.006,pale)
  }
}
for(const s of sides){
  place(s*32.948,52,2.51,2.96,trolleys)
  place(s*15,46.237,2.51,2.96,(k,u,d)=>{
    trolleys(k,u,d)
    k.box(u-s*.438,2.313,44,.082,.801,1.212,slate,'alloy')
    k.sign(u-s*.483,2.313,44,1.17,.737,local(k,'手推車','カート'),'Trolleys',s>0?'W':'E')
    for(const i of sides){
      k.post(u+i*1.18,.501,d+1.432,.073,.914,silver)
      k.post(u+i*1.18,.995,d+1.432,.086,.106,teal,'polymer')
    }
    k.tube([u-1.18,.921,d+1.432],[u+1.18,.921,d+1.432],.047,silver)
  })
}

function bench(u,d,color){
  for(const s of sides)place(u,d+s*.533,4.14,.7,k=>{
    for(let i=0;i<6;i++)k.seat(u+(i-2.5)*.692,0,d+s*.533,s<0?0:pi,color)
  })
  for(const s of sides)place(u+s*2.745,d,.85,.85,(k,x)=>k.plant(x,0,d))
}
function greetingRail(k,u,d){
  for(let i=-2;i<=2;i++){
    const z=d+i*1.55
    k.post(u,.014,z,.253,.028,slate,'rubber')
    k.post(u,.047,z,.237,.045,silver,'brushed')
    k.post(u,.092,z,.112,.046,steel,'brushed')
    k.post(u,.574,z,.063,1.055,silver,'brushed')
    k.post(u,1.062,z,.088,.061,slate,'alloy')
    if(i<2){
      const centre=z+.775
      k.box(u,.64,centre,.019,.819,1.472,0xa0bcc6,'glass')
      k.box(u,.853,centre,.023,.061,1.469,0xb0c7c8)
      k.box(u,.906,centre,.024,.011,1.469,silver)
      for(const side of sides){
        const edge=centre+side*.712
        k.box(u,.64,centre+side*.734,.021,.812,.005,0x719a98,'polymer')
        for(const y of [.319,.969]){
          k.box(u,y,edge,.048,.068,.102,steel,'brushed')
          k.tube([u-.026,y,edge],[u+.026,y,edge],.024,slate)
        }
      }
    }
  }
  k.tube([u,1.118,d-3.14],[u,1.118,d+3.14],.076,silver,'brushed')
  k.box(u,.211,d,.061,.046,6.247,slate,'alloy')
  for(const s of sides){
    k.box(u,1.065,d+s*3.108,.105,.126,.109,black,'rubber')
    // Centre each plate in a glass bay, clear of the stanchion and safety stripe.
    const z=d+s*2.325
    k.box(u,.599,z,.049,.386,1.301,steel,'brushed')
    k.box(u,.599,z,.055,.36,1.272,navy)
    for(const side of sides)k.sign(u+side*.031,.599,z,1.229,.325,
      local(k,'接機處','出迎え場所')+(u<0?'   A':'   B'),'Meeting point',side<0?'W':'E')
  }
}

for(const s of sides){
  // Columns and resting bays sit well outside both escalator approaches.
  for(const x of [15,32,48])for(const d of [6,22,44,60,78,92]){
    if(x===32&&(d===92||s===1&&d===22||s===-1&&d===78))continue
    place(x*s,d,1.012,1.012,(k,u)=>{
      k.post(u,2.55,d,.855,5.1,shell,'stone')
      k.post(u,.157,d,1.012,.314,silver,'brushed')
      k.post(u,.333,d,.904,.039,slate)
      k.post(u,4.967,d,1.07,.39,steel)
      k.post(u,4.766,d,1.056,.022,light,'lit')
    })
  }
  for(const x of [10,23,41])bench(s*x,13,blue)
  bench(s*41,29,teal)
  for(const x of [12,22])bench(s*x,78.8,blue)
  bench(s*42,91.74,teal)
  // Sheltered waiting alcove behind the transverse passenger stream.
  place(s*10.5,91.82,5.82,1.42,(k,u,d)=>{
    k.box(u,.124,d,5.82,.248,1.42,slate,'brushed')
    k.round(u,.338,d,5.812,.304,1.402,pale,'oak')
    k.box(u,1.702,d,5.687,2.434,.305,steel,'brushed')
    for(const sign of sides){
      k.photo(u,1.706,d+sign*.156,5.443,2.293,8,sign>0?'N':'S')
      k.box(u,2.887,d+sign*.167,5.411,.033,.065,light,'lit')
      for(let i=-2;i<=2;i++)
        k.round(u+i*1.089,.518,d+sign*.429,1.068,.071,.52,teal,'linen')
    }
  })
  place(s*8.5,19.3,1.86,.64,directory('map'))
  place(s*2.96,74.12,.26,6.46,greetingRail)
  place(s*5,82.9,1.86,.64,directory(s>0?'map':'rail'))
  place(s*7.18,74.51,3.649,.792,(k,u,d)=>{
    k.box(u,.121,d,3.649,.242,.792,slate,'alloy')
    for(const sign of sides)k.post(u+1.433*sign,1.396,d,.087,2.537,steel)
    k.box(u,3.145,d,3.539,.484,.304,navy)
    k.box(u,3.395,d,3.539,.024,.304,gold,'lit')
    for(const sign of sides){
      const face=sign>0?'N':'S'
      display(k,u,d+sign*.087,3.43,1.916,'arrivals',1.886,face)
      k.sign(u,3.145,d+sign*.157,3.47,.445,local(k,'接機處','出迎え場所')+(u<0?'   A':'   B'),'Meeting point',face)
    }
  })
}
export const arrivalsBlocks=fixtures.map(item=>item.block)

export function arrivals(k){
  for(const item of fixtures)item.draw(k)
  banner(k,0,14,7.14,local(k,'抵港    ↑','到着    ↑'),'Arrivals')
  banner(k,15,36.183,5.751,local(k,'←    入境檢查','←    入国審査'),'Immigration','','',navy,4.25)
  checkpointSigns(k,38,true)
  banner(k,0,44.02,6.329,local(k,'行李提取','手荷物受取'),'←   02      Baggage reclaim      01   →')
  checkpointSigns(k,66,false)
  banner(k,0,72.7,5.581,local(k,'接機大堂','到着ロビー'),'Arrivals hall',
    local(k,'接機處','出迎え場所'),'Meeting point')
  for(const s of sides){
    const title=s>0?local(k,'的士    →','タクシー    →'):local(k,'←    巴士','←    バス')
    banner(k,s*6.534,82.861,5.537,title,s>0?'Taxi   /   03':'Bus   /   01',
      local(k,'接機處','出迎え場所'),s>0?'Meeting point B':'Meeting point A',teal)
  }
  banner(k,0,82.861,7.329,local(k,'交通中心    ↑','交通案内    ↑'),'Ground transport',
    local(k,'抵港    ↑','到着    ↑'),'Arrivals')
  banner(k,-13.4,83.127,6.842,local(k,'←  鐵路 · 停車場','←  鉄道・駐車場'),'Rail  /  Parking    B1')
  for(const s of sides){
    banner(k,s*32,93.8,5.535,s>0?local(k,'的士    ↑','タクシー    ↑'):local(k,'巴士    ↑','バス    ↑'),
      s>0?'Taxi':'Bus',local(k,'接機大堂','到着ロビー'),'Arrivals hall')
  }
}
