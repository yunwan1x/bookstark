const sides=[-1,1],pi=Math.PI,tau=pi*2
const pearl=0xebece5,black=0x121b23,rim=0xc5cccf,amber=0xffbd42,red=0xdc3828
const paint='lacquer',trim='rubber',metal='brushed',lamp='lit'

// Loft a set of parallel sections. All patches in a finish share one mesh.
// x points forward, y up, z towards the boarding kerb.
function panel(T,root,name,options,draw){
  const pos=[],indices=[]
  draw((rows,closed=false)=>{
    const width=rows[0].length
    for(let j=0;j<rows.length;j++){
      const start=pos.length/3
      for(let i=0;i<width;i++){
        pos.push(...rows[j][i])
        if(j&&(closed||i+1<width)){
          const a=start+i,b=start+(i+1)%width
          indices.push(a-width,a,b,b,b-width,a-width)
        }
      }
    }
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const obj=new T.Mesh(geo,new T.MeshStandardMaterial({side:T.DoubleSide,...options}))
  obj.name=name
  root.add(obj)
}
const samples=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
function ring(y,x,z,r,back=x){
  return [0,1,2,3].flatMap(q=>samples(6,t=>{
    const a=(q+t)*pi/2
    return [(q===0||q===3?x-r:r-back)+r*Math.cos(a),y,(q<2?z-r:r-z)+r*Math.sin(a)]
  }))
}
function shell(T,root){
  panel(T,root,'Coach enamel',{color:pearl,roughness:.237,metalness:.29},strip=>{
    strip([[.227,5.652,1.129,.241],[.269,5.761,1.184,.247],
      [.35,5.807,1.228,.27],[.531,5.831,1.247,.318],
      [.985,5.843,1.25,.342],[1.243,5.827,1.249,.327],
      [1.412,5.814,1.238,.312]].map(row=>ring(...row)),true)
    strip([[2.807,5.602,1.194,.286,5.755],[2.934,5.561,1.187,.334,5.729],
      [3.058,5.502,1.139,.379,5.683],[3.146,5.425,1.038,.397,5.602],
      [3.201,5.306,.844,.416,5.477],[3.226,5.174,.475,.236,5.35],
      [3.23,5.15,.002,.001,5.33]].map(row=>ring(...row)),true)
  })
}

export function coach(k,u,d,route){
  const stripe=route===1?0x097b79:0x225ea1
  const part=fn=>(x,y,z,w,h,l,color,m='polymer')=>fn(u+x,y,d-z,w,h,l,color,m)
  const box=part(k.box),round=part(k.round)
  const point=([x,y,z])=>[u+x,y,d-z]
  const tube=(a,b,r,c,m='alloy')=>k.tube(point(a),point(b),r,c,m)
  const seatTone=route===1?0x365470:0x365c63
  if(k.root){
    const {T}=k,root=new T.Group()
    root.position.set(u,0,-d)
    k.root.add(root)
    shell(T,root)
    rooftop(T,root)
    wheels(T,root)
    windscreens(T,root)
    sideLights(T,root)
    upholstery(T,root,seatTone)
    livery(T,root,stripe)
    lamps(T,root,k.night)
    contact(T,root)
  }
  box(0,1.381,0,11.42,.104,2.394,black)
  box(-.101,2.823,0,10.911,.099,2.278,pearl)
  for(const s of sides){
    box(-.64,3.304,s*.927,3.753,.093,.019,black,trim)
    for(let j=0;j<17;j++)box(j*.212-2.36,3.307,s*.938,.016,.092,.013,rim,metal)
    tube([-5.321,2.918,s*1.194],[5.189,2.918,s*1.194],.022,rim,metal)
  }
  for(const x of [3.581,-4.527])round(x,3.23,0,.941,.124,1.162,rim,metal)
  for(const x of [3.514,-3.38])for(const s of sides){
    const disk=(a,b,r,c,m,dx=0,dy=0)=>tube([x+dx,.525+dy,s*a],[x+dx,.525+dy,s*b],r*2,c,m)
    disk(1.239,1.255,.503,black,trim)
    disk(1.253,1.294,.329,rim,metal)
    disk(1.293,1.298,.294,0x586068,'alloy')
    disk(1.297,1.306,.276,rim,metal)
    disk(1.305,1.333,x>0?.133:.103,0x828e92,'alloy')
    for(let j=0;j<10;j++){
      const a=j*tau/10,l=a+pi/10
      disk(1.305,1.31,.042,black,trim,.219*Math.sin(a),.219*Math.cos(a))
      disk(1.305,1.324,.017,0x606970,'alloy',.151*Math.sin(l),.151*Math.cos(l))
    }
    box(x-.573,.342,s*1.166,.051,.412,.231,black,trim)
  }
  for(const s of sides){
    tube([5.846,1.412,s*.721],[5.853,1.678,s*.429],.022,black,trim)
    tube([5.853,1.656,s*.123],[5.853,1.731,s*.844],.03,black,trim)
    tube([5.407,2.821,s*1.137],[5.778,2.671,s*1.464],.061,black,trim)
    round(5.779,2.463,s*1.464,.164,.493,.19,black)
    round(5.696,2.465,s*1.464,.018,.406,.149,0xbaced6,'glazing')
  }
  round(5.677,2.592,0,.139,.494,2.032,black)
  k.sign(u+5.753,2.592,d,1.96,.423,'A'+route,route===1?'City Centre':'Central Station','E',black,amber)
  round(-5.816,2.389,0,.093,.507,1.042,black)
  k.sign(u-5.868,2.389,d,.941,.431,'A'+route,'','W',black,amber)
  for(const s of sides){
    k.box(u-.069,2.106,d-s*1.174,.031,1.403,10.685,0x99bbc6,'glass',pi/2)
    box(-.04,1.451,s*1.221,10.95,.117,.054,black,trim)
    box(-.103,2.757,s*1.193,10.761,.148,.044,black,trim)
    box(-.112,2.621,s*1.212,10.667,.032,.019,black)
    for(let j=-4;j<=4;j++){
      const x=j*1.133-.419
      tube([x,1.463,s*1.218],[x,2.783,s*1.185],.061,black,trim)
    }
    round(-5.297,2.107,s*1.193,.423,1.469,.094,black,trim)
    tube([5.426,1.392,s*1.189],[5.231,2.839,s*1.152],.148,black,trim)
  }
  // Plug door on the left, beyond the front tyre. Black perimeter
  // seals enclose separate upper and lower bonded panes.
  round(4.71,1.526,1.238,1.164,2.496,.079,black,trim)
  for(const s of sides){
    const x=4.71+s*.281
    round(x,1.529,1.28,.541,2.417,.023,0x33434a,paint)
    round(x,1.962,1.298,.474,1.429,.021,0xa5c7d2,'glazing')
    round(x,.788,1.298,.474,.737,.021,0x829eaf,'glazing')
    box(x,1.206,1.301,.528,.041,.026,amber)
    for(const y of [.597,2.476])round(x+s*.231,y,1.322,.062,.104,.037,black)
  }
  box(4.71,.283,1.276,1.136,.063,.119,rim,metal)
  box(4.71,.296,1.339,1.062,.026,.01,amber,lamp)
  round(4.169,1.172,1.303,.114,.176,.046,black)
  tube([4.169,1.172,1.327],[4.169,1.172,1.339],.073,0x89ecd4,lamp)
  k.sign(u+4.71,2.743,d-1.286,.886,.127,k.hk?'上車    ENTRY':'乗車口    ENTRY','','S',black,pearl)
  for(const s of sides){
    for(let i=0;i<9;i++){
      const x=i*.987-4.73
      for(const z of [.458,.934]){
        round(x-.032,1.957,s*z,.157,.182,.401,seatTone,'linen')
        k.round(u+x-.046,2.008,d-s*z,z>.5?.487:.418,.126,.187,0xd7d8cd,'linen',pi/2)
        round(x+.197,1.486,s*z,.396,.159,.409,seatTone,'linen')
      }
      tube([x-.097,1.708,s*.673],[x+.257,1.708,s*.673],.053,black)
    }
    box(-.49,2.518,s*.91,9.716,.083,.498,0xc8c9c2)
    round(-.49,2.563,s*.662,9.745,.116,.073,rim,metal)
    for(let i=0;i<8;i++){
      const x=i*1.186-4.72
      box(x,2.469,s*.889,1.089,.023,.06,k.night?0xffdda3:0xf7eed3,lamp)
      tube([x-.529,2.519,s*.753],[x-.529,2.794,s*1.029],.033,rim,metal)
    }
    for(let i=-3;i<=3;i+=3){
      const x=i*1.133-.419
      for(let j=0;j<4;j++)tube([x+j*.047,1.503,s*1.104],[x+j*.055,2.584,s*1.148],.069,
        route===1?0x66878a:0x636b84,'linen')
      box(x+.08,1.834,s*1.136,.229,.046,.07,stripe)
    }
  }
  round(4.716,1.828,-.614,.259,.772,.577,black,'linen')
  round(5.181,1.522,-.403,.422,.213,1.409,black)
  tube([4.102,1.438,.604],[4.102,2.653,.604],.044,amber)
  for(const s of sides){
    for(let j=-2;j<=2;j++){
      const x=.054+j*1.093
      box(x,.739,s*1.252,1.096,.712,.012,0x454c50)
      box(x,.739,s*1.263,1.079,.695,.025,0xd9e0df,metal)
      round(x,.954,s*1.284,.19,.062,.023,black,trim)
      box(x,.961,s*1.297,.14,.021,.012,rim,metal)
      box(x,.39,s*1.279,1.068,.026,.018,stripe,paint)
    }
    box(-4.734,.812,s*1.255,1.355,.738,.034,black)
    for(let j=0;j<12;j++)box(-4.734,.487+j*.059,s*1.275,1.322,.032,.023,rim,metal)
    for(let j=-2;j<=2;j++)box(-4.734+j*.283,.815,s*1.286,.021,.699,.022,0x70797b,metal)
    for(const [x,w] of [[-1.925,1.574],[1.938,1.625]])
      box(x,1.183,s*1.269,w,.026,.011,amber,paint)
    k.sign(u,1.271,d-s*1.273,2.239,.255,k.hk?'機場巴士    AIRPORT BUS':'空港連絡バス    AIRPORT BUS','',s>0?'S':'N',stripe,pearl)
  }
  round(2.506,2.434,1.243,2.853,.55,.072,black)
  k.sign(u+2.506,2.434,d-1.284,2.766,.452,route===1?'A1   City Centre':'A2   Central Station',
    k.hk?'機場巴士':'空港バス','S',black,amber)
  for(const s of sides){
    for(const y of [.682,.743,.803,1.163,1.223])
      round(-5.856,y,s*1.016,.034,.027,.151,red,lamp)
    round(-5.856,.898,s*1.016,.027,.086,.14,pearl,lamp)
    round(-5.856,1.041,s*1.016,.029,.091,.14,amber,lamp)
    round(5.834,.789,s*.859,.098,.354,.512,black,trim)
    for(const i of [-1,1]){
      const z=s*(.856+i*.102)
      tube([5.862,.78,z],[5.897,.78,z],.164,rim,metal)
      tube([5.897,.78,z],[5.912,.78,z],.117,k.night?0xffefd5:pearl,lamp)
    }
    for(let i=0;i<6;i++)box(5.898,.909,s*(.704+.063*i),.014,.021,.048,0xfff9da,lamp)
    round(5.884,.666,s*.974,.016,.042,.223,amber,lamp)
    for(const x of [-5.24,-2.448,2.438,5.324]){
      round(x,.527,s*1.285,.159,.064,.038,black)
      round(x,.528,s*1.308,.122,.036,.012,amber,lamp)
    }
    round(5.582,2.93,s*.748,.023,.041,.154,amber,lamp)
  }
  round(5.826,1.254,0,.032,.054,1.898,black,trim)
  box(5.846,1.258,0,.009,.017,1.874,rim,metal)
  round(5.838,.763,0,.057,.521,1.151,black,trim)
  for(let j=0;j<6;j++)box(5.875,.629+j*.064,0,.036,.021,1.078,0x859096,metal)
  round(5.787,.412,0,.118,.157,2.064,stripe,paint)
  round(-5.77,.41,0,.162,.181,2.043,0x343e44,trim)
  // Engine access grille, framed service hatch and high-mounted stop lamp.
  box(-5.844,.992,0,.024,.632,1.577,black,trim)
  box(-5.861,.989,0,.017,.596,1.543,0xd9ddda,paint)
  box(-5.875,1.068,0,.021,.322,1.361,black)
  for(let j=0;j<6;j++)box(-5.889,.94+j*.051,0,.017,.027,1.326,0x767e7e,metal)
  round(-5.879,.79,0,.032,.067,.233,black)
  round(-5.817,2.708,0,.033,.048,.756,red,lamp)
  for(const s of sides){
    const plate=k.hk?(s>0?pearl:amber):0x145141
    box(s*5.871,.507,0,.041,.179,.559,black)
    k.sign(u+s*5.896,.507,d,.516,.151,(k.hk?'KL  88':'品川  21-0')+route,'',s>0?'E':'W',plate,k.hk?black:pearl)
  }
  round(0,.268,0,11.267,.111,2.218,black,trim)
  for(const x of [-3.38,3.514])tube([x,.525,-1.121],[x,.525,1.121],.207,black,'alloy')
}

function rooftop(T,root){
  panel(T,root,'Roof pack',{color:0xd9dfdc,roughness:.39,metalness:.28},strip=>{
    strip([[3.134,2.598,.939,.116,3.648],[3.201,2.461,.933,.128,3.629],
      [3.382,2.019,.892,.182,3.492],[3.427,1.867,.819,.214,3.393],
      [3.43,1.85,.002,.001,3.37]].map(row=>ring(...row)),true)
  })
}

function wheels(T,root){
  panel(T,root,'Rim flanges',{color:0xabb6ba,roughness:.31,metalness:.54},strip=>{
    for(const x of [3.514,-3.38])for(const s of sides)
      strip([[.295,1.293],[.303,1.302],[.327,1.302],[.332,1.289]].map(([r,z])=>
        samples(47,t=>[x+r*Math.cos(t*tau*47/48),.525+r*Math.sin(t*tau*47/48),s*z])),true)
  })
  panel(T,root,'Commercial tread',{color:0x23272b,roughness:.84},strip=>{
    for(const x of [3.514,-3.38])for(const s of sides){
      const loop=(r,z,n=48)=>samples(n-1,t=>{
        const a=t*tau*(n-1)/n
        return [x+r*Math.cos(a),.525+r*Math.sin(a),s*z]
      })
      strip([[.32,1.288],[.336,1.304],[.358,1.304],[.36,1.31],[.417,1.316],
        [.449,1.312],[.486,1.296],[.504,1.249],[.505,1.028],[.483,.98],[.31,.98]].map(row=>loop(...row)),true)
      strip([[.525,1.253],[.532,1.277],[.561,1.277],[.568,1.252]].map(([r,z])=>
        samples(32,t=>[x+r*Math.cos(pi*t),.525+r*Math.sin(pi*t),s*z])))
    }
  })
}

function windscreens(T,root){
  panel(T,root,'Wrapped windscreens',{color:0x315064,roughness:.133,metalness:.58,envMapIntensity:1.26},strip=>{
    for(const end of sides)strip(samples(9,t=>{
      const row=ring(1.412+1.395*t,5.814-.212*t*t,1.238-.044*t,.312-.026*t,5.814-.059*t)
      const edge=end>0?[...row.slice(-7),...row.slice(0,7)]:row.slice(7,21)
      // Across the central panel the windscreen bows a further 22 mm.
      const [x,y,z]=edge[6]
      edge.splice(7,0,...samples(8,q=>[x+end*.023*Math.sin(pi*t)*(1-(2*q-1)**2),y,z*(1-2*q)]).slice(1,-1))
      return edge
    }))
  })
}

function sideLights(T,root){
  panel(T,root,'Solar tint',{color:0x284854,transparent:true,opacity:.42,
    depthWrite:false,side:T.FrontSide,roughness:.128,metalness:.47,envMapIntensity:1.21},strip=>{
    for(const s of sides)strip(samples(7,t=>{
      const points=[[-5.502+.033*t,1.412+t*1.395,s*(1.238-.044*t)],
        [5.502-.212*t*t+.026*t,1.412+t*1.395,s*(1.238-.044*t)]]
      return s>0?points.reverse():points
    }))
  })
}

function upholstery(T,root,tint){
  panel(T,root,'Reclining backs',{color:tint,roughness:.89},strip=>{
    for(const s of sides)for(let i=0;i<9;i++)for(const z of [.458,.934]){
      strip([[1.409,.053,.19],[1.688,.019,.212],[1.873,-.032,.212],[2.002,-.049,.171]].map(([y,x,w])=>
        samples(6,t=>[i*.987-4.73+x+.069*(2*t-1)**2,y,z*s+w*(2*t-1)])))
    }
  })
}

function livery(T,root,color){
  panel(T,root,'Express ribbon',{color,metalness:.32,roughness:.225},strip=>{
    for(const s of sides)strip([0,.14,.9,1].map(v=>samples(64,t=>{
      const x=-5.46+t*(s>0?9.577:10.896)
      const tail=Math.max(0,Math.min(1,(-3.611-x)/1.844))
      const q=tail*tail*(3-2*tail)
      return [x,1.121+v*.305+q*(.538+v*.286),s*(1.259+.004*Math.sin(pi*v))]
    })))
  })
}

function lamps(T,root,night){
  // Wrap the shoulder lamps around both rear corners.
  panel(T,root,'Rear combination lamps',{color:0x9d1f19,roughness:.19,metalness:.22,
    emissive:red,emissiveIntensity:night?.74:.24},strip=>{
    for(const s of sides)strip(samples(5,t=>samples(12,a=>{
      const phi=.241+1.305*a
      return [-5.503-.36*Math.cos(phi),.586+.735*t+.078*a,s*(.915+.36*Math.sin(phi))]
    })))
  })
}

// Soft contact patch uses per-vertex alpha so the road aggregate shows
// through. One draw covers the body plus four darker tyre contacts.
function contact(T,root){
  const pos=[],colors=[],indices=[]
  const patch=(x,z,w,l,alpha,y)=>{
    const base=pos.length/3,n=40
    for(const [radius,weight] of [[.012,1],[.666,.94],[.83,.64],[1,0]]){
      for(let i=0;i<n;i++){
        const t=i*tau/n,curve=v=>Math.sign(v)*Math.sqrt(Math.abs(v))
        pos.push(x+w*radius*curve(Math.cos(t)),y,z+l*radius*curve(Math.sin(t)))
        colors.push(.003,.004,.006,alpha*weight)
        if(radius>.012){
          const a=pos.length/3-1,b=i===n-1?a-i:a+1
          indices.push(a-n,b-n,b,b,a,a-n)
        }
      }
    }
    for(let i=1;i<n-1;i++)indices.push(base,base+i+1,base+i)
  }
  patch(0,0,6.19,1.526,.79,.021)
  for(const x of [-3.38,3.514])for(const s of sides)patch(x,1.173*s,.566,.381,.83,.022)
  const geo=new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true}))
  mesh.name='Coach contacts'
  root.add(mesh)
}
