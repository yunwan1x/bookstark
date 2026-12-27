import * as T from 'three'
import {banks,planters,desks,readers,belts} from '../sim/gate-layout.js'
import {mesh,boxes,randomSequence} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {rounded} from './interior-materials.js'

const steel=0x899499,carbon=0x23313a,black=0x11191c,light=0xffefcf
const span=68/3
const height=x=>10.85-3.3*(2*((x+44)/span%1)-1)**2

// Merge the small radiused fittings per finish. Preserve metre-scale
// grain and darken the foot of tall cabinets at the recessed plinth.
function hardware(root,material,name){
  const points=[],normals=[],uv=[],colors=[],indices=[]
  function add(x,y,z,geometry,color,shade=0){
    const {position:p,normal:n,uv:t}=geometry.attributes,c=new T.Color(color)
    const offset=points.length/3
    for(let i=0;i<p.count;i++){
      points.push(x+p.getX(i),y+p.getY(i),z+p.getZ(i))
      normals.push(n.getX(i),n.getY(i),n.getZ(i))
      uv.push(t.getX(i),t.getY(i))
      const ao=1-shade*Math.max(0,.5-p.getY(i)/.8)
      colors.push(c.r*ao,c.g*ao,c.b*ao)
    }
    for(const j of geometry.index.array)indices.push(j+offset)
  }
  function panel(x,y,z,w,h,d,r,color,shade){
    const geo=rounded(w,h,d,r),t=geo.attributes.uv
    for(let i=0;i<t.count;i++){
      const plane=Math.floor(i/(t.count/3))
      t.setXY(i,t.getX(i)*(plane===0?d:w),t.getY(i)*(plane===1?d:h))
    }
    add(x,y,z,geo,color,shade)
  }
  function finish(){
    const geo=new T.BufferGeometry()
    for(const [key,list,size] of [['position',points,3],['normal',normals,3],['uv',uv,2],['color',colors,3]])
      geo.setAttribute(key,new T.Float32BufferAttribute(list,size))
    geo.setIndex(indices)
    material.vertexColors=true
    mesh(root,geo,material).name=name
  }
  return {panel,add,finish}
}

export function fittings({root,maps,night,solid,lit,rod,glass,sign}){
  const metal=hardware(root,roomMaterial(maps[3]('alloy',{metalness:.52,roughness:.41}),night),'Gate brushed aluminium')
  // Reuse the hall's aggregate in a denser, honed finish. The slab owns
  // the texture and is disposed with the same scene as these counters.
  const aggregate=root.getObjectByName('Departures terrazzo')?.material.userData.textures?.[0]
  const stone=hardware(root,roomMaterial(new T.MeshStandardMaterial({
    map:aggregate??null,roughness:.35,metalness:.028,envMapIntensity:.57
  }),night),'Honed stone counters')
  const trim=hardware(root,roomMaterial(maps[3]('polymer'),night),'Gate mouldings')
  // Reuse the wood relief. Lift the walnut grain into pale honey oak.
  const oak=roomMaterial(maps[3]('walnut',{roughness:.53}),night)
  const lightRoom=oak.onBeforeCompile
  oak.customProgramCacheKey=()=>night?'deskOakNight':'deskOakDay'
  oak.onBeforeCompile=shader=>{
    lightRoom(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float grain=dot(diffuseColor.rgb,vec3(.4,.5,.1));
      diffuseColor.rgb=vec3(.76,.48,.239)*(.33+min(.86,grain*3.6));`)
  }
  const veneer=hardware(root,oak,'Gate oak cabinets')
  // An arriving pedestrian follows the stair aisle to the crosswalk.
  solid(12.5,3.61,-78,5.68,1.13,.22,carbon)
  for(const x of [10.14,14.86])rod([x,4.16,-78],[x,height(x),-78],.051,steel)
  sign('turn',13.037,3.61,-77.884,4.4,1.044,1)
  sign('arrow',10.291,3.61,-77.884,.92,.92,1)
  sign('stairs',12.5,3.61,-78.116,4.08,1.055)
  lit(12.5,3.037,-78,5.32,.029,.124,light)
  // Gate header, two flight monitors and their suspended rails.
  solid(-12,3.89,-62,14.2,.2,.58,carbon)
  for(const x of [-18.8,-14,-10,-5.2]){
    rod([x,3.89,-62],[x,height(x),-62],.061,steel)
  }
  for(const [x,z,w] of desks){
    // Panel reveals, aluminium kick plates and recessed drawer pulls.
    solid(x,.093,z-.433,w*1.837,.116,.068,0x697780)
    solid(x,.13,z-.476,w*1.86,.022,.017,black)
    solid(x,.517,z,w*1.83,.916,.86,carbon)
    for(let j=0;j<8;j++){
      const u=x+(j-3.5)*w*.234
      veneer.panel(u,.554,z-.45,w*.234-.009,.797,.064,.005,0xffffff)
      trim.panel(u,.54,z+.446,w*.226-.009,.746,.033,.008,0x35434e,.24)
      solid(u,.815,z+.464,w*.143,.041,.007,black)
      solid(u,.831,z+.475,w*.143,.013,.021,0xa0acb3)
    }
    for(const k of [-1,1]){
      veneer.panel(x+k*w*.94,.554,z,.059,.797,.96,.009,0xffffff)
      metal.panel(x+k*w*.91,.109,z,.02,.106,.887,.008,steel)
    }
    // Thin stone slab over a shadow reveal and a satin nosing. Leave
    // a flush, removable cable channel at the agent's edge.
    metal.panel(x,.986,z,w*1.98,.031,1.003,.009,0x727a81)
    trim.panel(x,1.02075,z,w*1.969,.0385,.992,.009,0x1f2a32)
    stone.panel(x,1.064,z-.03,w*2,.048,.966,.009,0xc3cfd2)
    trim.panel(x,1.064,z+.483,w*2,.048,.06,.006,0x48545b)
    metal.panel(x,1.036,z-.499,w*1.974,.008,.023,.003,0xb4c0c7)
    lit(x,.966,z-.489,w*1.93,.014,.019,0xffe0ad)
    metal.panel(x,.58,z-.49,1.56,.47,.026,.009,0x9eafb7)
    solid(x,.58,z-.505,1.521,.436,.008,carbon)
    sign(x<-12?'service':'priority',x,.58,z-.512,1.46,x<-12?.417:.382)
    for(const side of [-1,1]){
      const u=x+side*w*.49
      solid(u,1.18,z,.084,.195,.12,black)
      solid(u,1.4,z,.548,.337,.075,carbon)
      solid(u,1.4,z+.044,.501,.286,.017,0x276281)
      solid(u,1.104,z+.264,.405,.033,.161,black)
      solid(u,1.408,z-.043,.338,.202,.025,black)
      for(let j=-2;j<=2;j++)solid(u+j*.052,1.446,z-.059,.031,.025,.012,0x435361)
      solid(u,1.099,z,.247,.026,.221,0x596572)
      sign(side<0?'deskList':'deskCabin',u,1.405,z+.056,.481,.201,1)
      for(let j=0;j<3;j++)solid(u,1.122,z+.218+j*.041,.361,.007,.014,0x40505c)
      solid(u+.363,1.163,z-.13,.134,.161,.193,carbon)
      lit(u+.363,1.18,z-.23,.084,.017,.012,0x6be6ed)
    }
    const mid=x<-12?-17.035:-7.172
    for(const k of [-1,1])metal.panel(mid+k*1.18,3.754,z,.09,.105,.112,.012,steel)
    trim.panel(mid,2.987,z,3.5,1.45,.23,.037,black)
    sign('flight',mid,2.987,z-.121,3.36,1.34)
    sign('flight',mid,2.987,z+.121,3.36,1.34,1)
  }
  for(const x of [-13.98,-10.02])metal.panel(x,3.754,-62,.09,.105,.112,.012,steel)
  trim.panel(-12,3.092,-62,5.5,1.244,.295,.033,carbon)
  sign('gate',-12,3.092,-62.154,5.35,1.039)
  sign('hall',-12,3.092,-61.846,4.35,1.127,1)
  lit(-12,2.454,-62,5.23,.035,.17,light)
  // Boarding pass pedestals, optical windows and belt posts.
  for(const [x,z] of readers){
    const s=Math.sign(x+12)
    trim.panel(x,.063,z,.328,.126,1.347,.03,black)
    metal.panel(x,.136,z,.349,.051,1.368,.018,0x72828c)
    metal.panel(x,.552,z,.354,.798,1.383,.039,0xc3cbd0,.46)
    trim.panel(x,.956,z,.349,.018,1.377,.007,black)
    metal.panel(x,.975,z,.371,.026,1.431,.011,0xe0e4e6)
    trim.panel(x,1.02,z,.373,.066,1.439,.026,0x172330)
    // Keep the pass contact plane fixed. A dark optical well, luminous
    // registration corners and a single cross-line sit inside the rim.
    metal.panel(x,1.058,z-.307,.275,.015,.354,.006,0x71808b)
    trim.panel(x,1.068,z-.307,.255,.013,.334,.006,black)
    solid(x,1.076,z-.307,.203,.005,.285,0x183744)
    solid(x,1.079,z-.307,.167,.003,.234,0x24515a)
    lit(x,1.082,z-.267,.161,.003,.006,0x73ffd2)
    for(const k of [-1,1])for(const j of [-1,1]){
      lit(x+k*.093,1.08,z-.307+j*.111,.006,.002,.047,0x8be1d5)
      lit(x+k*.074,1.08,z-.307+j*.131,.033,.002,.006,0x8be1d5)
    }
    trim.panel(x,.909,z-.694,.262,.05,.014,.006,carbon)
    lit(x,.909,z-.702,.231,.024,.006,0x73ffb6)
    metal.add(x,1.235,z+.4,new T.CylinderGeometry(.026,.031,.354,16),0xa1aeb5)
    for(const y of [1.069,1.391])
      trim.add(x,y,z+.4,new T.CylinderGeometry(.043,.046,.034,16),black)
    // Keep the hinge below the double-sided display and clear of both active areas.
    metal.panel(x,1.5,z+.4,.388,.19,.057,.016,0x87979e)
    for(const k of [-1,1]){
      trim.panel(x,1.5,z+.4+k*.032,.382,.182,.014,.006,black)
      metal.add(x+k*.051,1.396,z+.4,new T.CylinderGeometry(.017,.017,.046,12).rotateZ(Math.PI/2),steel)
    }
    sign('scan',x,1.5,z+.359,.36,.094)
    sign('flight',x,1.5,z+.441,.35,.14,1)
    for(const k of [-1,1]){
      // Access cover, rubber gasket, quarter-turn fasteners and louvres.
      solid(x+k*.178,.55,z,.003,.671,1.091,0x36454d)
      metal.panel(x+k*.182,.55,z,.008,.655,1.077,.003,0xc3cdd0,.34)
      for(const y of [.253,.845])for(const side of [-1,1]){
        const v=z+side*.505
        metal.add(x+k*.187,y,v,new T.CylinderGeometry(.011,.011,.004,10).rotateZ(Math.PI/2),0x53636b)
        solid(x+k*.189,y,v,.002,.003,.012,black)
      }
      for(let j=0;j<6;j++){
        const y=.317+j*.021
        solid(x+k*.187,y,z+.326,.004,.009,.227,0x293944)
        solid(x+k*.189,y+.006,z+.326,.004,.004,.229,0xced3d4)
      }
      solid(x+k*.187,.758,z-.347,.004,.049,.193,0x425462)
      for(let j=0;j<2;j++)solid(x+k*.19,.767-j*.017,z-.365,.002,.006,.125,steel)
    }
    solid(x,.551,z+.693,.243,.626,.004,carbon)
    metal.panel(x,.551,z+.698,.231,.614,.009,.004,0xadb8bd,.3)
    for(let j=0;j<6;j++)solid(x,.439-j*.022,z+.704,.166,.009,.004,carbon)
    metal.add(x,.762,z+.706,new T.CylinderGeometry(.021,.021,.009,12).rotateX(Math.PI/2),0x53616b)
    solid(x,.762,z+.711,.005,.022,.003,black)
    trim.panel(x,.54,z-.694,.185,.197,.017,.008,0x102d30)
    lit(x,.54,z-.7,.032,.146,.02,0x7cffa7)
    for(const k of [-1,1])rod([x,.61,z-.707],[x+.068*k,.545,z-.707],.022,0x74ffaa)
    glass.quad([x,.16,z],[x+s*.513,.16,z],[x+s*.513,.929,z],[x,.929,z])
    solid(x+s*.258,.934,z,.517,.028,.03,steel)
  }
  stone.finish()
  veneer.finish()
  for(const [x,z] of belts){
    for(let i=-1;i<=1;i++){
      const v=z+i*2.46
      // Tapered, weighted base with a rubber rim and retractable belt cassette.
      trim.add(x,.009,v,new T.CylinderGeometry(.152,.155,.018,24),black)
      metal.add(x,.033,v,new T.CylinderGeometry(.119,.152,.031,24),0x99a5ab)
      metal.add(x,.058,v,new T.CylinderGeometry(.041,.093,.023,20),0xb7bdbf)
      metal.add(x,.475,v,new T.CylinderGeometry(.027,.029,.82,16),0xbac4ca)
      trim.add(x,.929,v,new T.CylinderGeometry(.044,.044,.143,16),carbon)
      for(const y of [.859,.997])metal.add(x,y,v,new T.CylinderGeometry(.045,.045,.012,16),steel)
      for(const k of [-1,1])if(i+k>=-1&&i+k<=1)
        solid(x,.929,v+k*.046,.027,.093,.023,black)
    }
    solid(x,.929,z,.005,.078,4.92,0x173c67)
    for(const k of [-1,1])solid(x,.929+k*.031,z,.006,.003,4.92,0x526e89)
  }
  metal.finish()
  trim.finish()
}

export function waiting({root,solid,rod,maps,night,hk}){
  // A single curved seat shell with a waterfall lip and swept lumbar.
  const profile=[[.081,1.015],[.099,1.037],[.137,1.034],[.156,1.009],
    [.221,.782],[.244,.661],[.265,.564],[.305,.495],[.355,.468],
    [.497,.464],[.658,.482],[.703,.476],[.727,.45],[.719,.419],
    [.673,.398],[.311,.384],[.244,.432],[.196,.583]]
  const chair=new T.ExtrudeGeometry(new T.Shape(profile.map(([z,y])=>new T.Vector2(-z,y))),
    {depth:.56,bevelEnabled:true,bevelThickness:.023,bevelSize:.012,bevelSegments:1})
  chair.translate(0,0,-.28).rotateY(Math.PI/2)
  // A darker welt along the sides and occlusion at the cushion crease.
  const points=chair.attributes.position,tints=[]
  for(let i=0;i<points.count;i++){
    const x=Math.abs(points.getX(i)),y=points.getY(i),z=points.getZ(i)
    const shade=(x>.29?.59:1)*(1-.42*Math.exp(-((y-.47)**2+(z-.33)**2)/.012))
    tints.push(shade,shade,shade)
  }
  chair.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  const seats=[],pads=[]
  for(const [x,z] of banks){
    for(const s of [-1,1]){
      solid(x,.307,z+.43*s,5.33,.095,.089,steel)
      for(let i=-4;i<=4;i++){
        const u=x+i*.674
        if(i<4){
          const priority=z===-61&&x===-26
          seats.push([u+.337,0,z,1,1,1,priority?0xb78959:hk?0x224869:0x273e53,s<0?Math.PI:0])
          solid(u+.337,1.025,z+.084*s,.561,.025,.034,0x617283)
          solid(u+.337,.372,z+.43*s,.355,.055,.115,carbon)
        }
        rod([u,.307,z+.421*s],[u,.665,z+.382*s],.042,steel)
        rod([u,.667,z+.249*s],[u,.667,z+.676*s],.057,steel)
        pads.push([u,.698,z+.47*s,1,1,1,0x172536])
        solid(u,.616,z+.391*s,.048,.048,.051,0x495968)
      }
      for(const k of [-1,1]){
        const u=x+k*1.99
        rod([u,.048,z+.71*s],[u,.322,z+.38*s],.082,steel)
        solid(u,.033,z+.7*s,.189,.058,.154,carbon)
      }
    }
  }
  boxes(root,roomMaterial(maps[3]('leather',{vertexColors:true}),night),seats,chair).name='Lounge leather'
  boxes(root,roomMaterial(maps[3]('polymer'),night),pads,rounded(.076,.047,.393,.019)).name='Lounge arm pads'
  const botany=randomSequence(94572),pots=[],foliage=surfaceBatch()
  const pot=new T.LatheGeometry([[.34,.079],[.37,.085],[.394,.111],[.454,.564],
    [.466,.667],[.466,.697],[.453,.712],[.425,.712],[.42,.695],[.414,.647]]
    .map(([r,y])=>new T.Vector2(r,y)),32)
  const color=[]
  for(let i=0;i<pot.attributes.position.count;i++){
    const shade=.54+.6*pot.attributes.position.getY(i)
    color.push(shade,shade,shade)
  }
  pot.setAttribute('color',new T.Float32BufferAttribute(color,3))
  for(const [x,z] of planters){
    pots.push([x,0,z,1,1,1,0xece3d3])
    rod([x,0,z],[x,.086,z],.683,carbon)
    rod([x,.642,z],[x,.666,z],.917,0xac9e85)
    rod([x,.648,z],[x,.686,z],.84,0x342a1b)
    const top=1.13+botany()*.49,turn=botany()*6.28
    const cluster=botany()>.5
    for(let i=0;i<28;i++){
      const az=i*2.4+turn,c=Math.cos(az),s=Math.sin(az),low=i<12
      const reach=low?.39+botany()*.093:.16+botany()*.269
      const h=(low?.49+botany()*.38:top*(1.09-reach*.61)+botany()*.31)
      const droop=low?.45+botany()*.29:.14+botany()*.29
      const width=(cluster?.098:.042)*(1+botany()*.48),twist=botany()*.75-.375
      const leaf=(t,edge)=>{
        const f=Math.sin(Math.PI*t),blade=cluster?Math.pow(f,.63)*(.56+.84*t):f
        const w=width*(.011+.989*blade)*edge
        const r=reach*(.27+.73*t*t)+twist*.19*f
        return [x+r*c-w*s,.675+h*(t+droop*(f-t))-Math.abs(w)*.23+w*twist,z+r*s+w*c]
      }
      const tone=low?0:i%3
      for(const edge of [-1,1]){
        const shade=(edge<0?[0x355937,0x557739,0x5c7943]:[0x2e4b34,0x436b38,0x4f6d3d])[tone]
        const normal=(t,e)=>{
          const p=t=>new T.Vector3(...leaf(T.MathUtils.clamp(t,0,1),e))
          const tangent=p(t+.006).sub(p(t-.006))
          return new T.Vector3(-s,twist-.23*edge,c).cross(tangent).normalize().toArray()
        }
        for(let j=0;j<9;j++){
          const a=j/9,b=(j+1)/9
          const coords=[[a,0],[a,edge],[b,edge],[b,0]]
          if(edge<0)coords.reverse()
          foliage.quad(...coords.map(([t,e])=>leaf(t,e)),shade,
            coords.flatMap(([t,e])=>[.5+.5*e,t]),coords.map(([t,e])=>normal(t,e)))
        }
      }
    }
  }
  const leafFinish=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.51})
  leafFinish.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 blade;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nblade=uv;')
    shader.fragmentShader='varying vec2 blade;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float across=2.*abs(blade.x-.5);
      float rib=1.-smoothstep(.009,.024+fwidth(across),across);
      rib*=min(1.,.045/max(.001,fwidth(across)));
      float branch=15.*blade.y-1.54*across;
      float veins=sin(6.283*branch)*(1.-smoothstep(.1,.55,fwidth(branch)));
      vec3 leafLight=diffuseColor.rgb*(gl_FrontFacing?.18:.43);
      outgoingLight=(outgoingLight+leafLight)*(.37+.81*sqrt(blade.y));
      outgoingLight*=1.+.09*veins+.44*rib-.15*across;
      #include <opaque_fragment>`)
  }
  mesh(root,foliage.geometry(),leafFinish).name='Lounge foliage'
  boxes(root,roomMaterial(maps[3]('polymer',{vertexColors:true,roughness:.74}),night),pots,pot).name='Lounge planters'
}

function roomMaterial(mat,night){
  mat.customProgramCacheKey=()=>night?'gateNight':'gateDay'
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*vec3(1.,.922,.793)*${night?'.58':'.25'};
      #include <opaque_fragment>`)
  }
  return mat
}
