import {obstacle} from './ground-obstacles.js'
import * as T from 'three'
import {mesh} from './primitives.js'
import {structural,surfaceBatch} from './structures.js'
import {cladding,panel} from './airside.js'

// Bake recess shading into the existing batches. Each facade quad starts
// at its sill, so the eave shadow follows even the outward-raked cab panes.
function facade(batch,glass=false){
  const geometry=batch.geometry()
  const {position,color}=geometry.attributes
  for(let i=0;i<position.count;i++){
    const y=position.getY(i)
    const underCab=Math.exp(-Math.abs(58-y)*.44)
    const shade=glass?(i%4<2?1:.61):
      1-.39*underCab-.32*Math.exp(-y*.52)-.24*Math.exp(-Math.abs(72.7-y)*1.7)
    color.setXYZ(i,color.getX(i)*shade,color.getY(i)*shade,color.getZ(i)*shade)
  }
  return geometry
}

export function controlTower(root,x,z,parts,materials,dusk,shadow,haneda=false) {
  const {solids,beams,lights,bulbs,shade}=parts
  const skin=surfaceBatch(),cab=surfaceBatch(),workshop=surfaceBatch()
  const ivory=0xe3e6e4,grey=0x9ba5a9,navy=0x425462,steel=0x717a7d
  const rad=i=>i*Math.PI/12
  const point=(r,h,i)=>[x+r*Math.cos(rad(i)),h,z+r*Math.sin(rad(i))]
  const beam=(a,b,width,color=grey)=>beams.push([a,b,width,color])
  obstacle(root,'tower',x,z,27,27,5)
  obstacle(root,'tower',x,z,21.5,21.5,haneda?61:58,5)
  obstacle(root,'tower',x,z,31,31,haneda?91:87,haneda?61:58)
  if(!haneda)obstacle(root,'tower',x,z,2,2,109,87)
  // The body is circular. The outward raked glazing has discrete flat panes.
  const levels=haneda?[
    [0,13.8],[5,13.3,ivory],[6,11.25,grey],[9.65,11.25,ivory,'cab'],
    [10.1,11.25,grey],[11.6,10.7,ivory],[51.8,10.7,ivory,'shaft'],[60.8,10.7,ivory,'shaft'],
    [61.4,13.9,navy],[62.4,14.3,ivory],[66.1,14.3,ivory],[66.4,14.9,steel],
    [67.4,14.9,ivory],[68,13.5,navy],[71.4,14.9,0xc4d9df,'cab'],
    [72.7,15.6,steel],[73.6,15.6,ivory],[75.4,15.6,ivory],[76.4,11.5,navy],
    [79.6,9.1,ivory],[81.1,8.6,ivory],[88.3,11.1,0x9bb0cb,'cab'],
    [88.9,12.72,steel],[90.1,12.72,ivory],[90.6,8.9,ivory],[91,.01,grey]
  ]:[
    [0,13.8],[5,13.2,0xc2c4c3],[6.1,11.4,grey],[9.65,11.2,ivory,'cab'],
    [10.15,11.55,steel],[10.61,11.55,ivory],[11.6,10.65,0xbac0c7],
    [51.8,9.56,ivory,'shaft'],[57.1,9.42,0xd5d8d5,'shaft'],
    [58,13.82,steel],[58.57,13.82,ivory],[59,13.63,navy],
    [72.38,13.63,0xc2dad6,'cab'],[72.7,15.52,steel],[73.3,15.52,ivory],
    [73.7,12.65,steel],[74.15,12.65,navy],[81.34,15.22,0xc6dcde,'cab'],
    [81.8,16.25,0x5b646c],[82.3,16.42,steel],[83.4,16.42,ivory],[83.9,14.1,grey],
    [84.6,11.25,ivory],[86.8,9.86,0xb7babe],[87,.01,grey]]
  const windows=haneda?[[8.72,81,11.28,88.5],[13.59,68,15.1,71.5],[11.36,6,11.36,9.8]]:
    [[12.71,73.74,15.39,81.7],[13.78,58.72,13.78,72.6],[11.51,6,11.34,9.8]]
  const railLevels=haneda?[[15.38,75.43],[12.1,90.22]]:[[15.35,73.27],[14.41,83.88]]
  const ring=(i,r,h,w,c)=>beam(point(r,h,i),point(r,h,i+1),w,c)
  const shaft=h=>haneda?10.7:10.65-(h-11.6)*.027
  for(let i=0;i<24;i++){
    for(let j=1;j<levels.length;j++){
      const [h,r]=levels[j-1],[top,r2,col,type]=levels[j]
      const glass=type==='cab'
      const slope=Math.atan2(r-r2,top-h)
      const n=k=>[Math.cos(slope)*Math.cos(rad(k)),Math.sin(slope),Math.cos(slope)*Math.sin(rad(k))]
      const tiles=glass?4:6,u=(i%tiles)/tiles,w=u+1/tiles
      const v=type==='shaft'&&h>50?.86:0
      const tint=new T.Color(col).multiplyScalar(glass?.76+.38*Math.sin(i*2.67)**2:1)
      const uv=panel(type||'roof',w,v,u,type==='shaft'&&h<50?.86:1)
      // Outward winding also allows the shadow pass to see the correct side.
      const sheet=glass?cab:skin
      sheet.quad(point(r,h,i+1),point(r,h,i),point(r2,top,i),point(r2,top,i+1),tint,
        uv,glass?undefined:[n(i+1),n(i),n(i),n(i+1)])
    }
    for(const [r,h,r2,y] of windows){
      beam(point(r,h,i),point(r2,y,i),.17,0x56616a)
    }
    for(const [r,h] of railLevels){
      for(const k of [i,i+.5]){
        // The rail is a straight chord. Centre posts land on its midpoint.
        const post=k===i?r:r*Math.cos(rad(.5))
        beam(point(post,h,k),point(post,h+1.37,k),.077)
      }
      for(const dy of [.3,.78,1.35])beam(point(r,h+dy,i),point(r,h+dy,i+1),.071,ivory)
    }
    for(const h of [15.3,20.6,25.7,30.8,36.1,41.3,46.5,51.8]){
      ring(i,shaft(h)+.053,h,.075,0x8a918f)
      ring(i,shaft(h)+.059,h-.1,.09,ivory)
    }
    if(haneda){
      for(const h of [63.2,64.1,65,66.1,73.9,74.76])ring(i,h>70?15.65:14.38,h,.14,grey)
      if(i%2===0)beam(point(shaft(51.7),51.7,i),point(13.61,61.5,i),.8,ivory)
      if(i%6===0){
        const [px,,pz]=point(7.5,91,i)
        solids.push([px,92,pz,.11,3,.11,grey])
        bulbs.push([px,93.6,-pz,0xff352a,.85])
      }
    }else{
      for(const h of [59,62.1,65.49,68.95,72.33])ring(i,13.72,h,.2,0x354548)
      for(const h of [75.2,80.26])ring(i,12.74+(h-74.15)*.427,h,.16,steel)
      // Concrete corbels under the tall green-glass section, each with
      // its own inner return instead of thin wires on a flared skirt.
      if(i%2===0){
        beam(point(9.66,51.6,i),point(13.54,58.05,i),.93,0xc4c2b8)
        beam(point(9.56,53.8,i),point(12.22,58.07,i),1.26,0xc9c9be)
        beam(point(9.62,56.1,i),point(11.04,58.03,i),1.43,0xd4d3c9)
        beam(point(10.46,86.3,i),point(15.89,83.48,i),.21,steel)
      }
      if(i%6===0){
        beam(point(shaft(11.5)+.14,11.45,i),point(shaft(57)+.14,57,i),.31,0xc9cfd0)
        for(let h=14;h<54;h+=3){
          const r=shaft(h)+.33
          beam(point(r,h,i-.11),point(r,h,i+.11),.115,steel)
        }
      }
      if(i%3===0){
        const h=2+(i*3%7)*.66
        const [ax,y,az]=point(10.14,86,i)
        solids.push([ax,y+h/2-.31,az,.16,h+.75,.16,steel],[ax,y+h,az,.19,1,.19,ivory])
        if(i%2===0)bulbs.push([ax,y+h+.52,-az,0xff4126,.98])
      }
    }
    const [r,h,r2,y]=windows[0]
    // Paired glazing stops, sill-mounted console and overhanging sun hood.
    // Recess the console strip behind the lower seal. The transparent
    // appearance of the screens is supplied by the cab's interior layer.
    for(const k of [-.048,.048])beam(point(r+.01,h,i+k),point(r2+.09,y,i+k),.095,0x343d47)
    ring(i,r+.24,h+.38,.23,0x293d4b)
    ring(i,r2,y-.33,.2,0x1b2834)
  }
  if(!haneda){
    // Open lattice, communications masts, radome and obstacle beacons.
    for(let i=0;i<3;i++){
      const k=i*8
      beam(point(1.58,86.65,k),point(.48,99.3,k),.21,steel)
      for(let h=87;h<98;h+=2){
        const r=1.58-(h-87)*.089
        beam(point(r,h,k),point(r-.18,h+2,k+8),.102,grey)
        beam(point(r,h,k),point(r,h,k+8),.133,steel)
      }
    }
    for(let i=0;i<5;i++)solids.push([x,100+i*2,z,.4,2,.4,i%2?ivory:0xa13d35])
    solids.push([x,98.8,z,5.7,.46,.68,ivory],[x,99.5,z,5.64,.19,.35,steel],
      [x+4,88,z-4,3.75,2.6,3.75,grey],[x-4,89,z+4,2.3,4.1,2.4,grey])
    structural(mesh(root,new T.SphereGeometry(3.05,24,12),new T.MeshStandardMaterial({color:0xe4e1d6,roughness:.6}),x+4,90.69,z-4))
    lights.push([x,109,z,.54,.7,.54,0xff352a])
    bulbs.push([x,109,-z,0xff2210,1.62])
    for(const i of [0,2.8,5,11,16,20]){
      const roofDish=i===2.8
      const radius=roofDish?8.22:14.83,height=roofDish?90.3:86
      const [px,,pz]=point(radius,height,i)
      beam(point(roofDish?8.22:13.84,roofDish?86.86:83.84,i),point(radius,height+.79,i),.21,steel)
      const dish=mesh(root,new T.CylinderGeometry(roofDish?1.64:1.25,roofDish?1.42:1.04,.42,18),new T.MeshStandardMaterial({color:0xe2e3de}),px,height,pz)
      dish.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(Math.cos(rad(i)),.09,Math.sin(rad(i))).normalize())
      structural(dish)
      beam(point(radius,height+.36,i),point(radius+1.2,height+.14,i),.096,steel)
      if(roofDish)for(const sign of [-1,1])beam(point(radius,86.91,i+.38*sign),point(radius,89.35,i),.14,grey)
    }
  }
  for(const [dx,dz,w,d,h] of [[-4,-20,49,18,9.4],[4,14,33,8,5.65],[-15,-7,10,16,7.66]]){
    const p=(u,v,y)=>[x+dx+u*w,y,z+dz+v*d]
    obstacle(root,'tower',x+dx,z+dz,w,d,h)
    const corners=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
    for(let i=0;i<4;i++){
      const a=corners[i],b=corners[(i+1)%4],count=Math.max(1,Math.round((i%2?d:w)/32))
      for(let j=0;j<count;j++){
        const q=(n,y)=>p(a[0]+(b[0]-a[0])*n/count,a[1]+(b[1]-a[1])*n/count,y)
        workshop.quad(q(j,0),q(j+1,0),q(j+1,h),q(j,h),0xffffff,panel('services'))
      }
    }
    solids.push([x+dx,h,z+dz,w+.65,.38,d+.65,0x757c83],[x+dx,h+.24,z+dz,w+.39,.19,d+.39,ivory])
    for(let j=0;j<3;j++){
      const [px,y,pz]=p(.27-j*.15,0,h+1.05)
      solids.push([px,y,pz,2.5,1.36,3.3,grey],[px,y+.7,pz,2.17,.14,2.75,navy])
    }
    if(h>9){
      const street=(u,y,v)=>[x+dx+u,y,z+dz-d/2+v]
      solids.push([...street(0,3.89,-1.42),w,.39,3.12,navy],[...street(0,h-.65,-.38),w,.74,.9,grey])
      for(let k=0;k<=8;k++){
        const u=w*(k/8-.5)
        solids.push([...street(u,2,-2.46),.29,4,.32,steel],[...street(u,6.41,-.26),.29,4.76,.6,ivory])
      }
      solids.push([...street(0,1.88,-.32),9.6,3.76,.77,navy],[...street(0,4.68,-.41),18.5,1.47,.89,navy])
      parts.sign?.(street,0,4.7,-.91,18.1,1.37,'AIR TRAFFIC CONTROL')
      for(let j=-1;j<2;j++){
        solids.push([...street(j*2.62,1.59,-.72),2.23,3.18,.22,0x738b92])
        solids.push([...street(j*2.62,2.03,-.87),1.89,1.65,.17,0x263f52])
      }
      for(const k of [-1,1]){
        const v=x+dx+k*(w/2+.22)
        solids.push([v,4.2,z+dz,.79,.59,d+.3,navy],[v,h-.61,z+dz,.65,1,d+.45,steel])
        for(const m of [-1,1])solids.push([v,2,z+dz+m*(d/2-.21),.87,4,.55,ivory])
      }
    }
    shade.push([x+dx,z+dz,w*1.68,d*1.8])
    shadow?.quad(...corners.map(c=>p(...c,h)))
  }
  shade.push([x,z,75,72],[x,z,48,45])
  structural(mesh(root,facade(skin),cladding(materials.airside,.69,.045)))
  const glass=cladding(materials.airside,.145,.23,dusk?.47:.086)
  glass.emissive.set(haneda?0xb6c1cf:0xb4c9c0)
  glass.envMapIntensity=dusk?.84:1.27
  glass.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 cabPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      cabPosition=position;`)
    shader.fragmentShader='varying vec3 cabPosition;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewDir=normalize(vViewPosition);
      float skim=1.-abs(dot(normal,viewDir));
      float pane=fract(sin(dot(floor(vMapUv*vec2(8.,5.)),vec2(34.11,6.61)))*32.);
      float bank=smoothstep(57.,59.,cabPosition.y)*(1.-smoothstep(72.4,73.,cabPosition.y));
      vec3 sky=vec3(${haneda?'.038,.052,.066':'.032,.071,.074'});
      outgoingLight+=sky*(.54+.46*pane)*(1.+skim*skim*1.45)*${dusk?'.14':'1.'};
      outgoingLight*=mix(vec3(1.),vec3(.79,.83,.81),bank);
      outgoingLight+=bank*vec3(.069,.032,.011)*${dusk?'1.':'.12'};
      // Small warm highlights behind the sill, kept off the outer catwalk.
      float seat=fract(vMapUv.x*8.);
      float scan=step(.17,seat)*step(seat,.79)*step(.59,vMapUv.y)*step(vMapUv.y,.617);
      outgoingLight+=scan*vec3(.32,.29,.22)*${dusk?'.64':'.061'};
      #include <opaque_fragment>`)
  }
  glass.customProgramCacheKey=()=>'control-'+dusk+'-'+haneda
  structural(mesh(root,facade(cab,true),glass))
  structural(mesh(root,workshop.geometry(),cladding(materials.operations,.52,.11,dusk?.25:0)))
}
