import {hardware} from './ramp-hardware.js'
import * as T from 'three'
import {structural,surfaceBatch} from './structures.js'
import {cladding,panel} from './airside.js'
import {canvas} from './terrain.js'

// The four rows follow the tail atlas from its lower left corner.
// Use an independent port and starboard print so fleet titles never mirror.
const fleet=[
  ['OCEANIC','#104750','#398785','600 37px sans-serif'],
  ['MERIDIAN','#7b1931','#e3b666','bold 37px serif'],
  ['BLUEWIND','#183367','#589dd6','italic 800 37px sans-serif'],
  ['HINODE','#262c37','#b5222b','800 38px sans-serif']
]
function fleetInk(){
  const sheet=canvas(1024,1024),c=sheet.getContext('2d')
  fleet.forEach(([name,body,trim,font],i)=>{
    for(let side=0;side<2;side++){
      c.save()
      c.translate(0,(i*2+side)*128)
      // Rise from the underbelly towards the root of the stabilizer.
      c.fillStyle=trim
      c.beginPath()
      c.moveTo(0,111);c.bezierCurveTo(176,85,825,111,1024,57)
      c.lineTo(1024,69);c.bezierCurveTo(784,110,211,95,0,116)
      c.fill()
      c.fillStyle=body
      c.beginPath()
      c.moveTo(0,115);c.bezierCurveTo(235,90,845,120,1024,65)
      c.lineTo(1024,128);c.lineTo(0,128);c.fill()
      c.save()
      c.translate(166,37);c.scale(side?-1:1,1)
      c.font=font;c.textAlign='center'
      c.fillText(name,0,0,222)
      c.restore()
      c.translate(878,44);c.scale(side?-1:1,1)
      c.font='bold 14px monospace';c.textAlign='center'
      c.fillText(['OC-812','MD-687','BW-723','HN-918'][i],0,0)
      c.restore()
    }
  })
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace;map.flipY=false;map.anisotropy=4
  return map
}

// Shared geometry for parked narrowbody, widebody and four-engine freight
// variants. Each variant uses separate cabin, paint and stabilizer materials.
function jetShape(variant,moving){
  const short=variant===0,cargo=variant===2
  const body=surfaceBatch(),fin=surfaceBatch(),cabin=surfaceBatch()
  const white=0xf2f4f4,grey=0xb6bec6,window=0x122031
  const wheels=moving?surfaceBatch():body
  const {engine,rod}=hardware(body)
  const {gear}=hardware(wheels)
  function barrel(profile,z,n) {
    const point=([x,h,r],i)=>[x,h+Math.cos(i*2*Math.PI/n)*r,z+Math.sin(i*2*Math.PI/n)*r]
    function normal(j,i){
      const a=profile[Math.max(0,j-1)],b=profile[Math.min(j+1,profile.length-1)]
      const y=Math.cos(i*2*Math.PI/n),z=Math.sin(i*2*Math.PI/n)
      return new T.Vector3(a[2]-b[2]+y*(a[1]-b[1]),(b[0]-a[0])*y,(b[0]-a[0])*z).normalize().toArray()
    }
    for(let j=1;j<profile.length;j++)for(let i=0;i<n;i++) {
      const a=profile[j-1],b=profile[j]
      body.quad(point(a,i),point(a,i+1),point(b,i+1),point(b,i),b[3]??white,undefined,
        [normal(j-1,i),normal(j-1,i+1),normal(j,i+1),normal(j,i)])
    }
  }

  // Denser stations around the radome keep the crown and side panes on
  // the same skin. The forward cargo deck sits lower below its windshield.
  const nose=[[0,5.06,.002],[.058,5.05,.376],[.23,5.056,.703],[.54,5.106,1.052],
    [1.03,5.24,1.401],[1.49,5.362,1.619],[2.08,5.486,1.843],
    [2.78,5.704,2.112],[3.48,5.927,2.414],[4.31,6.106,2.682],
    [5.05,6.218,2.842],[5.94,6.283,2.946],[7,6.3,2.97]]
  if(cargo){
    for(const point of nose){
      const f=Math.max(0,1-Math.abs(point[0]-4)/3)
      point[1]-=.449*f
      point[2]-=.49*f
    }
  }
  barrel(nose,0,24)
  const cone=[[48,6.3,2.97],[49.33,6.39,2.89],[50.74,6.53,2.756],
    [55,7.2,1.93],[60,7.969,1.101],[62.15,8.068,.756],[63.371,8.052,.437],
    [63.482,8.04,.421,grey],[63.907,8.022,.343,0x78818c],[64,8.022,.326,grey],
    [64,8.022,.251,0x48515c],[63.761,8.022,.226,0x20293b],[63.71,8.022,0,0x1a1e26]]
  barrel(cone,0,24)
  // Match the interpolation used to loft each adjacent pair of stations.
  const locate=(x,t,side,lift=.018,rows=nose)=>{
    const j=rows.findIndex(r=>r[0]>=x)
    const [u,a,r]=rows[j-1],[v,b,R]=rows[j]
    const h=a+(b-a)*(x-u)/(v-u),radius=r+(R-r)*(x-u)/(v-u)+lift
    return [x,h+Math.cos(t)*radius,side*radius*Math.sin(t)]
  }
  function ring(x,tint,rows=nose){
    for(let i=0;i<24;i++){
      const p=(u,j)=>locate(x+.033*u,(i+j)*Math.PI/12,1,.012,rows)
      body.quad(p(0,0),p(0,1),p(1,1),p(1,0),tint)
    }
  }
  ring(1.314,0x9099a1)
  ring(61.821,0x828b96,cone)
  ring(57.504,0x98a2ac,cone)
  if(cargo){
    barrel([[7,6.3,2.97],[48,6.3,2.97]],0,24)
    barrel([[2.8,6.6,.12],[5.8,7.55,1.94],[8.5,7.644,2.045],
      [12.6,7.8,2.21],[15.6,7.74,2.179],[18.39,7.53,2.02],[21,7.15,1.588]],0,24)
    ring(5.82,0x7a8087)
    for(const sign of [-1,1]){
      // Outline of the large side freight door, following the barrel.
      const at=(x,y)=>[x,y,sign*Math.sqrt(2.982**2-(y-6.3)**2)]
      for(const x of [37.44,41.79])for(let j=0;j<9;j++){
        const y=4.69+j*.37
        body.quad(at(x,y),at(x+.052,y),at(x+.052,y+.37),at(x,y+.37),0x646c76)
      }
      for(const y of [4.69,7.984])body.quad(at(37.45,y),at(41.81,y),at(41.81,y+.038),at(37.45,y+.038),0x737c83)
    }
  }
  const tailTop=short?19.56:18.05
  for(const sign of [-1,1]){
    if(!cargo){
      // Keep the atlas door at each exit and cut the repeats between windows.
      const sections=[[7,19,0,.716],[19,27.5,0,.512],[27.5,36,.512,0],[36,48,.716,0]]
      for(const [x0,x1,u0,u1] of sections)for(let i=0;i<12;i++){
        const n=i=>[0,Math.sin(i*Math.PI/12-Math.PI/2),sign*Math.cos(i*Math.PI/12-Math.PI/2)]
        const p=(u,j)=>[u?x1:x0,6.3+2.97*n(j)[1],2.97*n(j)[2]]
        const v=j=>T.MathUtils.clamp(.508+.89*n(j)[1],0,1)
        const a=sign>0?0:1,b=1-a
        cabin.quad(p(a,i),p(b,i),p(b,i+1),p(a,i+1),0xffffff,
          panel('cabin',a?u1:u0,v(i),b?u1:u0,v(i+1)),[n(i),n(i),n(i+1),n(i+1)])
      }
    }
    if(cargo){
      // Follow the freighter's raised deck, including its sloped forward face.
      const glass=(x,angle)=>{
        const front=x<5.8,f=front?(x-2.8)/3:(x-5.8)/7.2
        const y=front?6.6+.95*f:7.55+.25*f
        const r=(front?.12+1.82*f:1.94+.28*f)+.035
        return [x,y+Math.cos(angle)*r,sign*Math.sin(angle)*r]
      }
      // Both edges sweep aft as the upper deck widens. The outboard
      // posts meet the sill of the two side windows at the same height.
      const sill=t=>glass(4.86+.76*t*t,.022+.937*t)
      const brow=t=>glass(5.32+.477*t*t,.018+.685*t)
      for(let i=0;i<3;i++){
        const a=i/3,b=(i+1)/3
        body.quad(sill(a),sill(b),brow(b),brow(a),window)
        rod(sill(a),sill(b),.025,0x627184,5)
        rod(brow(a),brow(b),.025,0x435067,5)
      }
      for(const x of [5.89,7.15]){
        const a=x<7?.741:.788
        body.quad(glass(x,a),glass(x+1.14,a+.038),glass(x+1.04,a+.293),glass(x-.128,a+.257),window)
      }
    }else{
      const posts=[[[1.566,.015],[2.696,.016]],[[2.622,.826],[3.313,.611]],
        [[3.864,1.093],[4.255,.874]],[[5.302,1.248],[5.697,.996]]]
      const point=(pane,t,v,lift=.041)=>{
        const [x,theta]=posts[pane][0].map((_,i)=>{
          const edge=j=>T.MathUtils.lerp(posts[j][0][i],posts[j][1][i],v)
          return T.MathUtils.lerp(edge(pane),edge(pane+1),t)
        })
        return locate(x,theta,sign,lift)
      }
      for(let k=0;k<3;k++){
        for(let i=0;i<7;i++)for(let j=0;j<4;j++){
          const p=(a,b)=>point(k,.031+(i+a)*.938/7,(j+b)/4)
          body.quad(p(0,0),p(1,0),p(1,1),p(0,1),
            [0x1a2c3d,0x223950,0x2b435a,0x405970][j])
        }
        for(let j=0;j<6;j++)for(const b of [0,1]){
          const a=j/6,c=(j+1)/6
          rod(point(k,a,b),point(k,c,b),.021,0x515b67,4)
        }
      }
      const end=t=>point(0,.071+.774*t,.092,.084)
      rod(point(0,.71,.012,.067),end(.45),.019,0x272b2e)
      for(let i=0;i<4;i++)rod(end(i/4),end((i+1)/4),.022,0x272b2e,4)
      for(const [x,t] of [[2.67,1.435],[3.42,1.577],[4.78,1.646]]){
        const q=locate(x,t,sign)
        rod(q,[q[0]-.241,q[1]-.03,q[2]+.108*sign],.029,0x656f73)
      }
    }
    // Taper both wing sections through the knuckle. Split the upper
    // finish at the erosion strip, spar panels and flap hinge lines.
    const stations=[[2,21,36,4.74,1.43],[18,32,37.6,5.46,.68],[31,40.2,42,6.92,.214]]
    const skin=(v,t,top=1,offset=0)=>{
      const a=v<=18?stations[0]:stations[1],b=v<=18?stations[1]:stations[2]
      const [,x,X,y,h]=a.map((n,i)=>T.MathUtils.lerp(n,b[i],(v-a[0])/(b[0]-a[0])))
      const q=.5*Math.sin(Math.PI*t**.61)**.69
      return [T.MathUtils.lerp(x,X,t),y+(q*top+.1-.16*t)*h+offset,v*sign]
    }
    const panelAt=(v,w,t,u,color,top=1,dy=0)=>{
      body.quad(skin(v,t,top,dy),skin(v,u,top,dy),skin(w,u,top,dy),skin(w,t,top,dy),color)
    }
    const chords=[0,.042,.151,.294,.563,.723,.731,.96,1]
    for(const [v,w] of [[2,18],[18,31]])for(let j=0;j<chords.length-1;j++){
      const color=[0xd5dfe5,0xb1bbc4,0xa9b2ba,0x9ca6b0,0xadb7c2,0x576474,0xb6c2cb,0xc1c9d5][j]
      panelAt(v,w,chords[j],chords[j+1],color)
      panelAt(v,w,chords[j],chords[j+1],0x8c959f,-1)
    }
    for(const v of [4.8,8,11.2,14.5,18,21,23.72,26.56,29.18]){
      panelAt(v,v+.037,.563,.723,0x6e747c,1,.009)
      panelAt(v,v+.037,.731,.96,0x616a74,1,.009)
      panelAt(v,v+.033,.042,.151,0x7c8389,1,.009)
    }
    for(const v of [6.2,10.8,15.24,19.56,23.13,26.32]){
      const [x,y,z]=skin(v,.69,-1)
      const [end]=skin(v,1)
      rod([x,y,z],[end+.57,y-.176,z],.145,0x8f9aa4,6)
    }
    const c=skin(31,0),d=skin(31,1)
    if(!cargo){
      const outer=(t,a)=>[40.2+2.716*t+1.8*a*(1-.62*t),6.92+(short?3.74:1.94)*t**1.56,
        sign*(31+1.803*(1-(1-t)**1.68))]
      for(let i=0;i<4;i++){
        const a=i/4,b=(i+1)/4
        fin.quad(outer(a,0),outer(a,1),outer(b,1),outer(b,0),white,[0,a,1,a,1,b,0,b])
      }
      rod(c,outer(.25,0),.043,sign>0?0x24876c:0xb54039)
    }else rod(c,d,.039,grey)
    const root=[51.25,7.62,sign],tip=[61.93,8.74,sign*12.8],trailing=[63.61,8.69,sign*12.8]
    const joint=[58.1,7.38,sign],lower=[51.25,7.05,sign],lip=[61.93,8.57,sign*12.8]
    const lineAt=(a,b,t)=>a.map((n,i)=>T.MathUtils.lerp(n,b[i],t))
    for(const [r,t,up] of [[root,tip,true],[lower,lip,false]]){
      const surface=(a,b,color)=>body.quad(lineAt(r,joint,a),lineAt(t,trailing,a),
        lineAt(t,trailing,b),lineAt(r,joint,b),color)
      surface(0,.067,0xb3bec5)
      surface(.067,.704,up?0xc8cfd3:0x949fa5)
      surface(.704,.727,0x535d69)
      surface(.727,1,up?0xb8c0cd:0x8b939a)
    }
    body.quad(root,tip,lip,lower,0xe3e5e6)
    body.quad(tip,lip,trailing,trailing,grey)
    const tail=(t,u)=>{
      const lead=47.3+9.8*t
      return [lead+u*(60.08+.88*t-lead),8.56+(tailTop-8.56)*t,sign*(.48-.37*t)]
    }
    for(let i=0;i<6;i++){
      const lo=i/6,hi=(i+1)/6
      fin.quad(tail(lo,0),tail(lo,1),tail(hi,1),tail(hi,0),white,
        [.36*lo,lo,.94+.06*lo,lo,.94+.06*hi,hi,.36*hi,hi])
    }
    const pin=(t,u)=>{
      const p=tail(t,u)
      p[2]+=sign*.016
      return p
    }
    body.quad(pin(0,.762),pin(1,.762),pin(1,.777),pin(0,.768),0x35455a)
    body.quad(pin(.493,.762),pin(.493,1),pin(.499,1),pin(.499,.762),0x35455a)
    body.quad(pin(0,0),pin(1,0),pin(1,.034),pin(0,.012),0xabbbc2)
    for(const v of [.185,.455,.796]){
      body.quad(pin(v,.744),pin(v,.797),pin(v+.024,.797),pin(v+.024,.744),0x536777)
    }
    for(let i=0;i<(cargo?2:1);i++)engine(i,sign,cargo,barrel)
    gear(sign,short)
  }
  // Seal both edges and the cap without coplanar strips over the livery.
  body.quad([47.3,8.56,-.48],[57.1,tailTop,-.11],[57.1,tailTop,.11],[47.3,8.56,.48],grey)
  body.quad([60.08,8.56,.48],[60.96,tailTop,.11],[60.96,tailTop,-.11],[60.08,8.56,-.48],grey)
  body.quad([57.1,tailTop,.11],[60.96,tailTop,.11],[60.96,tailTop,-.11],[57.1,tailTop,-.11],white)
  return [body.geometry(),fin.geometry(),...(cargo?[]:[cabin.geometry()]),...(moving?[wheels.geometry()]:[])]
}

export function parkedAircraft(root,planes,materials,moving=false) {
  const transform=new T.Object3D()
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.052,side:T.DoubleSide})
  const tail=cladding(materials.tails,.31,.19)
  tail.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 tile;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv=tile+.008+uv*.484;`)
  }
  const windows=cladding(materials.operations,.33,.12)
  const ink=fleetInk()
  windows.userData.textures=[ink]
  windows.onBeforeCompile=shader=>{
    shader.uniforms.fleetInk={value:ink}
    shader.vertexShader='attribute float fleetRow; varying vec3 cabinPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncabinPos=vec3(position.xy,2.*fleetRow+step(0.,-position.z));')
    shader.fragmentShader='uniform sampler2D fleetInk; varying vec3 cabinPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float windowMask=1.-smoothstep(.08,.31,diffuseColor.g);
      float band=smoothstep(4.68,5.87,cabinPos.y)*(1.-smoothstep(7.96,8.91,cabinPos.y));
      band*=smoothstep(7.,7.74,cabinPos.x)*(1.-smoothstep(47.26,48.,cabinPos.x));
      diffuseColor.rgb=mix(vec3(.888,.905,.905),diffuseColor.rgb,band*(.28+.72*windowMask));
      vec2 label=vec2((cabinPos.x-7.)/41.,(cabinPos.z+clamp((9.3-cabinPos.y)/6.,.02,.98))*.125);
      vec4 printColor=texture2D(fleetInk,label);
      float fade=smoothstep(7.,12.,cabinPos.x)*(1.-smoothstep(44.,48.,cabinPos.x));
      diffuseColor.rgb=mix(diffuseColor.rgb,printColor.rgb,printColor.a*mix(fade,1.,smoothstep(6.,7.2,cabinPos.y)));
      // Keep door seals legible when the atlas mip loses its fine outlines.
      vec2 edge=abs(vec2((vMapUv.x-.053)*16.8,cabinPos.y-6.57))-vec2(.45,.96);
      float seal=length(max(edge,0.))+min(max(edge.x,edge.y),0.)-.15;
      float pixel=max(.04,fwidth(seal));
      diffuseColor.rgb*=1.-.62*(1.-smoothstep(0.,pixel,abs(seal)))*min(1.,.13/pixel);`)
  }
  for(let variant=0;variant<3;variant++){
    const flight=planes.filter(p=>p[5]===variant)
    if(!flight.length)continue
    jetShape(variant,moving).forEach((geometry,index)=>{
      const batch=new T.InstancedMesh(geometry,[paint,tail,windows,paint][index],flight.length)
      if(moving&&index===3)batch.name='Retractable gear'
      const tiles=[]
      flight.forEach(([x,z,yaw,scale,mark],i)=>{
        transform.position.set(x,0,z)
        transform.rotation.y=yaw
        transform.scale.set(scale*(variant===0?.93:1),scale,scale*(variant===0?.89:1))
        transform.updateMatrix()
        batch.setMatrixAt(i,transform.matrix)
        if(index===1)tiles.push((mark%2)/2,Math.floor(mark/2)/2)
      })
      if(index===1)geometry.setAttribute('tile',new T.InstancedBufferAttribute(new Float32Array(tiles),2))
      if(index===2)geometry.setAttribute('fleetRow',new T.InstancedBufferAttribute(Float32Array.from(flight,p=>p[4]),1))
      root.add(structural(batch))
    })
  }
}
