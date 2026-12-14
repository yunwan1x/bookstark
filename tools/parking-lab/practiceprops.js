import * as T from 'three'

// Training props share one vertex-coloured mesh per object. Dimensions refer
// to the solid object. The contact penumbra occupies a separate floor decal.
function builder(){
  const positions=[],normals=[],colors=[]
  function part(geometry,fill,x=0,y=0,z=0,scale=null,rot=null){
    if(scale)geometry.scale(...scale)
    if(rot)geometry.rotateZ(rot)
    geometry.translate(x,y,z)
    const g=geometry.index?geometry.toNonIndexed():geometry
    const pos=g.attributes.position,n=g.attributes.normal
    const color=new T.Color(fill)
    for(let i=0;i<pos.count;i++){
      const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i)
      const h=pos.getY(i)
      const occlusion=(.48+.52*Math.min(1,Math.max(0,h*9)))*(.84+.16*ny)
      positions.push(pos.getX(i),h,pos.getZ(i))
      normals.push(nx,ny,nz)
      colors.push(color.r*occlusion,color.g*occlusion,color.b*occlusion)
    }
    if(g!==geometry)g.dispose()
    geometry.dispose()
  }
  function box(c,x,y,z,w,h,d,rot=0){
    part(new T.BoxGeometry(w,h,d),c,x,y,z,null,rot)
  }
  function oval(c,x,y,z,w,h,d,rot=0){
    part(new T.SphereGeometry(1,16,10),c,x,y,z,[w,h,d],rot)
  }
  function band(c,bottom,top,lo,hi=lo,x=0,z=0,sides=28){
    part(new T.CylinderGeometry(hi,lo,top-bottom,sides),c,x,(bottom+top)/2,z)
  }
  // Elliptic cross-sections: height, radii, centre offset in x and z.
  function loft(c,sections,sides=18){
    const points=[],indices=[]
    for(let i=0;i<sections.length;i++){
      const [y,rx,rz,x=0,z=0]=sections[i]
      for(let j=0;j<sides;j++){
        const rad=j*Math.PI*2/sides
        points.push(x+rx*Math.cos(rad),y,z+rz*Math.sin(rad))
        if(!i)continue
        const a=i*sides+j,b=i*sides+(j+1)%sides
        indices.push(a-sides,a,b,b,b-sides,a-sides)
      }
    }
    const top=(sections.length-1)*sides
    for(let j=1;j<sides-1;j++){
      indices.push(0,j,j+1,top,top+j+1,top+j)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setIndex(indices);g.computeVertexNormals();part(g,c)
  }
  function finish(){
    const g=new T.BufferGeometry()
    for(const [name,attr] of [['position',positions],['normal',normals],['color',colors]])
      g.setAttribute(name,new T.Float32BufferAttribute(attr,3))
    return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.045}))
  }
  return {box,oval,band,loft,finish}
}

function footShadow(width,depth,x=0,z=0){
  const geo=new T.PlaneGeometry(width,depth).rotateX(-Math.PI/2)
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 c;void main(){c=(uv-.5)*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 c;
    void main(){
      float d=length(c);
      gl_FragColor=vec4(.003,.006,.008,.86*(1.-smoothstep(.22,1.,d)));
      #include <colorspace_fragment>
    }`
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.position.set(x,.018,z)
  return mesh
}

function post({band}){
  const black=0x242728,yellow=0xffbc12
  band(black,0,.013,.125)
  band(0x494741,.013,.026,.125,.113)
  band(black,.026,.051,.096,.08)
  for(let s of [-1,1])for(let t of [-1,1]){
    band(0x121417,.022,.031,.011,.011,.072*s,.072*t)
    band(0xb2b3aa,.031,.043,.008,.008,.072*s,.072*t,6)
  }
  band(black,.051,.096,.08,.076)
  band(yellow,.096,.155,.076,.073)
  band(black,.155,.211,.073,.070)
  band(yellow,.211,.267,.070,.067)
  band(0xd77a08,.267,.271,.067,.069)
  band(black,.271,.287,.069,.068)
  band(0x363939,.287,.297,.068,.057)
  band(0x191b1c,.297,.30,.057,.051)
}

function cone({band,box}){
  const orange=0xff4c0a,silver=0xf1f3e5,black=0x292d32
  // Clipped rubber foot, four recessed handling slots and raised collar.
  const square=(col,y0,y1,scale)=>{
    band(col,y0,y1,.21*scale,.21*scale,0,0,8)
    box(col,0,(y0+y1)/2,0,.42*scale,y1-y0,.331*scale)
    box(col,0,(y0+y1)/2,0,.331*scale,y1-y0,.42*scale)
  }
  square(0x191c1e,0,.039,1)
  square(black,.039,.048,.97)
  for(const s of [-1,1]){
    box(0x111314,.185*s,.049,0,.014,.003,.14)
    box(0x111314,0,.049,.185*s,.14,.003,.014)
  }
  band(0xc83205,.047,.064,.17,.163)
  band(orange,.064,.088,.163,.15)
  const radius=y=>.150-(y-.088)*.157
  for(const [y1,y2,c] of [[.088,.285,orange],[.285,.408,silver],[.408,.52,orange],[.52,.634,silver],[.634,.764,orange]])
    band(c,y1,y2,radius(y1),radius(y2))
  for(const y of [.285,.408,.52,.634])band(0xc2c5bb,y-.003,y+.003,radius(y)+.0025,radius(y)+.0015)
  band(0xe33e0a,.764,.776,.044)
  band(orange,.776,.794,.046)
  band(0xff7b28,.794,.799,.046,.042)
  band(0x441805,.799,.8,.029)
}

function mannequin({box,oval,loft}){
  // A life-sized shop dummy, facing the vehicle's -Z direction.
  const pants=0x26374b,shirt=0x294863,cloth=0xc3e826,vinyl=0xd9baa4
  const stripe=0xe4ebea,boot=0x23282d,glove=0x2a343e
  const torso=[
    [.796,.134,.096],[.862,.154,.114],[.965,.138,.104],[1.115,.143,.103],
    [1.25,.172,.119],[1.332,.178,.098],[1.376,.105,.076],[1.39,.063,.057]
  ]
  loft(shirt,torso)
  loft(pants,[[.754,.132,.099],[.827,.153,.116],[.938,.134,.104]])
  loft(0x131e2b,[[.903,.145,.112],[.943,.144,.110]])
  box(0xa1adb2,0,.925,-.11,.066,.028,.008)
  for(const s of [-1,1]){
    const foot=s*.105
    // Heeled ankle boots with toe cap.
    loft(boot,[[.005,.061,.130,foot,-.035],[.028,.067,.141,foot,-.035],
      [.07,.065,.136,foot,-.035],[.116,.059,.079,foot,.006],[.162,.057,.066,foot,.012]])
    loft(0x12161a,[[0,.06,.131,foot,-.035],[.023,.066,.140,foot,-.035]])
    oval(0x353d41,foot,.059,-.125,.059,.032,.061)
    loft(pants,[[.118,.066,.072,foot],[.159,.069,.075,foot],[.18,.062,.066,foot],
      [.30,.077,.080,.1*s,.009],[.445,.066,.073,.093*s,-.017],
      [.49,.074,.077,.092*s,-.018],[.56,.075,.084,.088*s],[.68,.082,.096,.084*s],
      [.811,.084,.102,.075*s]])
    loft(0x334256,[[.539,.078,.085,.088*s],[.596,.082,.090,.088*s]])
    loft(stripe,[[.22,.07,.074,foot,.003],[.252,.074,.078,foot,.006]])
    // Relaxed elbows, folded cuffs and gloves.
    loft(shirt,[[.769,.035,.041,.208*s,-.054],[.803,.041,.045,.209*s,-.051],
      [.928,.046,.053,.209*s,-.022],[1.012,.044,.047,.207*s,.006],
      [1.055,.043,.057,.206*s,.018],[1.178,.054,.061,.193*s,.013],
      [1.289,.060,.066,.178*s],[1.335,.039,.049,.155*s]])
    loft(0x1c3243,[[.756,.034,.041,.207*s,-.061],[.808,.042,.049,.208*s,-.052]])
    oval(glove,.207*s,.707,-.07,.035,.086,.047)
    oval(0x424e54,.19*s,.728,-.103,.022,.042,.021,.24*s)
    oval(vinyl,.087*s,1.497,.003,.015,.031,.019)
  }
  // High-visibility vest, reflective trim and utility pockets.
  loft(cloth,[[.946,.155,.12],[1.067,.156,.12],[1.242,.178,.125],
    [1.322,.174,.112],[1.37,.108,.08]])
  loft(0x2b3941,[[1.28,.023,.016,0,-.11],[1.368,.078,.022,0,-.074]])
  for(const y of [.976,1.074])loft(stripe,[[y,.159,.124],[y+.045,.164,.126]])
  for(const s of [-1,1]){
    for(const side of [-1,1]){
      box(stripe,s*.097,1.223,side*.109,.036,.213,.01,-.068*s)
      box(cloth,s*.097,1.226,side*.103,.053,.235,.009,-.066*s)
    }
    box(0x98bf19,s*.071,1.183,-.119,.083,.068,.01)
    box(0xbedb1b,s*.071,1.209,-.126,.088,.019,.009)
  }
  box(0x2c3434,0,1.123,-.126,.009,.351,.006)
  // Neutral moulded face, safety glasses, chin strap, hard hat and brim.
  loft(vinyl,[[1.344,.052,.054],[1.449,.056,.059]])
  loft(vinyl,[[1.40,.045,.064,0,-.025],[1.44,.073,.091,0,-.009],
    [1.506,.091,.11],[1.581,.088,.109],[1.636,.057,.071]])
  oval(0xba9277,0,1.493,-.102,.016,.026,.025)
  for(const s of [-1,1]){
    oval(0x28383d,.039*s,1.53,-.098,.042,.023,.019)
    box(0x263031,.083*s,1.53,-.052,.009,.013,.092)
    box(0x39434a,.073*s,1.472,-.038,.012,.129,.009,-.159*s)
  }
  box(0x242728,0,1.536,-.112,.054,.009,.009)
  loft(0xdd8307,[[1.571,.103,.118],[1.592,.107,.124]])
  loft(0xffb813,[[1.578,.112,.141,0,-.02],[1.592,.115,.15,0,-.02],
    [1.604,.105,.124],[1.647,.095,.105],[1.675,.069,.084],[1.694,.032,.045]])
  oval(0xffcd3a,0,1.673,-.006,.027,.027,.073)
}

export function makeProp(prop){
  const group=new T.Group(),b=builder(),adult=prop.h>1
  if(adult)mannequin(b)
  else if(prop.h>.5)cone(b)
  else post(b)
  const solid=b.finish()
  if(adult)solid.geometry.scale(.50/.51,1,1)
  group.add(solid)
  if(adult)for(const s of [-1,1])group.add(footShadow(.32,.54,s*.105,-.04))
  else group.add(footShadow(prop.w*2,prop.l*2))
  group.position.set(prop.x,0,prop.z)
  group.rotation.y=-(prop.yaw||0)
  return group
}
