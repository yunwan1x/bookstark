import * as T from 'three'
import {mesh,group,boxes} from './primitives.js'
import {surfaceBatch,tubing} from './structures.js'
import {coachwork,shuttleGlass,runningGear} from './shuttle-finish.js'
import {standActor} from './terminal-people.js'
import {pools} from './apron.js'
import {shuttle} from '../sim/stand-transfer.js'

const ink=0x142332,trim=0x384851,white=0xeff3ef,blue=0x066278,accent=0xffb52d
const axles=[-3.24,2.59],radius=.48

// One small locally painted atlas, including both mirrored stand layouts.
function graphics(root,mirror){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=256
  const c=canvas.getContext('2d'),batch=surfaceBatch()
  c.textAlign='center'
  c.fillStyle='#08141b';c.fillRect(0,0,1024,128)
  c.fillStyle='#ffbd49';c.font='bold 84px monospace';c.fillText('04   ARRIVALS',512,94)
  c.fillStyle='#f2f6f5';c.fillRect(0,128,1024,128)
  c.fillStyle='#07556b';c.font='bold 92px sans-serif';c.fillText('AIRPORT    /    04',512,226)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  for(const k of [-1,1]){
    const a=mirror*k>0?1:0,b=1-a
    const sign=(u,y)=>[k*6.166,y,u]
    batch.quad(sign(-.98,2.57),sign(.98,2.57),sign(.98,2.84),sign(-.98,2.84),white,[a,.51,b,.51,b,.99,a,.99])
    const side=(x,y)=>[x,y,k*1.438]
    batch.quad(side(-1.76,.79),side(.44,.79),side(.44,1.08),side(-1.76,1.08),white,[b,.01,a,.01,a,.49,b,.49])
  }
  mesh(root,batch.geometry(),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
}

// Stand frame: nose towards +X, aircraft on the -Z side. Model the actual
// opening in both the glazing and the skirt so sliding panels reveal the aisle.
export function standShuttle(parent,dusk,wheels){
  const bus=group(parent,0,0,shuttle.z)
  const fine=group(bus),shell=surfaceBatch(),glass=surfaceBatch()
  const parts=[],gear=[],lights=[],bars=[],shadows=[-4,-2,0,2,4].map(x=>[x,0,7,4.8])
  const add=(...p)=>parts.push(p)
  const paint=new T.MeshStandardMaterial({roughness:.47,metalness:.13,emissive:dusk?0x10171f:0})
  const lit=new T.MeshBasicMaterial()
  const glazing=shuttleGlass(bus,dusk)
  const panel=(batch,a,b,y,h,k,col,z=1.43)=>batch.quad([a,y,k*z],[b,y,k*z],[b,h,k*z],[a,h,k*z],col)
  const end=(batch,k,y,h,inset,top,col)=>{
    const point=(i,Y,d)=>{
      const angle=(1-i/8)*Math.PI/2
      return [k*(5.8+(.36-d)*Math.cos(angle)),Y,1.07+.36*Math.sin(angle)]
    }
    const ring=(Y,d)=>{
      const edge=Array.from({length:9},(_,i)=>point(i,Y,d))
      return [...edge.map(([x,y,z])=>[x,y,-z]),...edge.reverse()]
    }
    const lo=ring(y,inset),hi=ring(h,top)
    for(let j=1;j<lo.length;j++)batch.quad(lo[j-1],lo[j],hi[j],hi[j-1],col)
  }
  for(const k of [-1,1]){
    end(shell,k,.29,.48,.07,0,ink)
    end(shell,k,.48,.87,0,0,blue)
    end(shell,k,.87,.94,0,0,accent)
    end(shell,k,.94,1.12,0,0,white)
    end(shell,k,1.12,1.19,0,0,ink)
    end(glass,k,1.19,2.51,0,.105,0xffffff)
    end(shell,k,2.51,2.9,.105,.105,ink)
    end(shell,k,2.9,3.06,.105,.17,white)
    add(k*6.091,2.705,0,.14,.38,2.09,ink)
    add(k*6.171,.585,0,.023,.15,.57,accent)
    for(let i=0;i<4;i++)add(k*6.171,.692+i*.044,0,.02,.027,1.043,ink)
    add(k*6.141,.391,0,.098,.081,1.8,trim)
    add(k*6.165,1.025,0,.037,.047,1.91,0xb0bcc1)
    for(const i of [-1,1]){
      add(k*6.161,.696,i*.875,.034,.245,.435,ink)

      bars.push([[k*6.13,1.16,i*1.09],[k*6.03,2.54,i*1.09],.076,ink])
    }
    // Recessed lower panels, radiused wheel cut-outs and rubber arch trim.
    const skirt=(a,b)=>{
      for(const [y,h,col] of [[.29,.43,ink],[.43,.69,blue],[.69,.751,accent],[.751,1.16,white]])
        panel(shell,a,b,y,h,k,col)
    }
    skirt(-5.8,-3.83);skirt(-2.65,2);skirt(3.18,3.55);skirt(5.05,5.8)
    if(k>0)skirt(3.55,5.05)
    for(const x of axles){
      const arch=(i,r)=>[x+r*Math.cos(i*Math.PI/20),radius+r*Math.sin(i*Math.PI/20),k*1.43]
      for(let i=0;i<20;i++){
        const a=arch(i,.59),b=arch(i+1,.59)
        shell.quad(a,b,[b[0],1.16,b[2]],[a[0],1.16,a[2]],white)
        shell.quad(a,b,arch(i+1,.535),arch(i,.535),ink)
      }
      for(const s of [-1,1])add(x+s*.56,.385,k*1.407,.06,.19,.06,ink)
      add(x,.87,k*1.022,1.16,.53,.7,trim)
      add(x,.635,k*1.056,1.16,.71,.12,0x0c1014)
      add(x,.657,k*1.363,1.16,.718,.06,0x10151a)
      shadows.push([x,k*1.22,1.65,.93])
      gear.push([x,radius,k*1.22,radius,radius,.36,0x14151a])
    }
    for(const [a,b] of k<0?[[-5.8,3.55],[5.05,5.8]]:[[-5.8,5.8]]){
      panel(shell,a,b,1.16,1.235,k,ink)
      panel(glass,a,b,1.235,2.68,k,0xffffff)
    }
    panel(shell,-5.8,5.8,2.68,2.89,k,ink)
    panel(shell,-5.8,5.8,2.89,3.06,k,white)
    for(const x of [-5.78,-4.11,-2.48,-.9,.67,2.17,3.55,5.05,5.78])
      add(x,1.967,k*1.403,.084,1.48,.084,ink)
    for(const x of [-5.2,-1.74,1.35,5.43])lights.push([x,.512,k*1.44,.15,.046,.025,accent])
    for(const x of [-1.92,1.44,3.35]){
      add(x,.79,k*1.435,.014,.69,.009,trim)
      add(x+.096,.934,k*1.445,.121,.032,.019,trim)
    }

    // Seats, yellow stanchions, luggage rails and overhead cabin strips.
    for(const x of [-5.1,-4.42,-1.88,-1.22,-.56,.1,.76,1.42]){
      add(x,.788,k*.98,.56,.134,.52,0x24566a)
      add(x,1.092,k*1.21,.56,.61,.096,0x2e6779)
      add(x,.552,k*1.01,.12,.4,.29,trim)
    }
    for(const x of [-5.44,-3.89,-2.25,.41,1.83,3.38])
      add(x,1.56,k*.717,.037,2.41,.037,accent)
    add(-.76,2.348,k*.72,8.5,.046,.046,accent)
    for(let i=0;i<11;i++){
      const x=-4.56+i*.733
      add(x,2.236,k*.72,.03,.22,.024,trim)
      add(x,2.053,k*.72,.155,.025,.026,accent)
      for(const s of [-1,1])bars.push([[x,2.14,k*.72],[x+s*.068,2.06,k*.72],.02,accent])
    }
    lights.push([0,2.776,k*.78,10.83,.045,.115,dusk?0xffeaba:0xeae7d9])
    bars.push([[5.68,2.6,k*1.35],[6.05,2.59,k*1.67],.05,trim])
    add(6.05,2.352,k*1.67,.113,.432,.186,ink)
    add(5.99,2.352,k*1.67,.018,.383,.16,0x839ba5)
    bars.push([[6.18,1.2,k*.83],[6.165,1.45,k*.29],.022,ink],
      [[6.17,1.28,k*.6],[6.12,1.74,k*.125],.036,ink])
  }
  add(0,.337,0,11.77,.098,2.81,0x495463)
  add(0,2.93,0,11.68,.263,2.835,white)
  add(-.65,3.157,0,4.8,.205,1.82,0xc3cfd6)
  for(let i=0;i<22;i++)add(-2.7+i*.191,3.262,0,.083,.019,1.43,trim)
  add(shuttle.door,.352,-1.44,1.48,.08,.15,0xd8951c)
  for(let i=0;i<3;i++)add(shuttle.door,.393,-1.41-i*.037,1.46,.006,.013,trim)
  for(let i=0;i<6;i++)add(3.66+i*.255,.352,-1.517,.021,.021,.007,trim)
  add(5.82,1.112,0,.47,.24,2.42,trim)
  add(5.19,1.21,.61,.186,1.02,.59,ink)
  add(5.37,1.039,.61,.52,.117,.53,ink)
  const simple=group(bus),driver=group(bus)
  const wheel=mesh(fine,new T.TorusGeometry(.192,.021,6,24),new T.MeshStandardMaterial({color:ink}),5.814,1.48,.61)
  wheel.rotation.y=1.03
  bars.push([[5.814,1.48,.61],[5.91,1.16,.61],.065,ink])
  boxes(simple,paint,[[5.48,1.58,.61,.399,.548,.448,blue]])
  const head=new T.SphereGeometry(1,12,8)
  boxes(simple,paint,[[5.49,1.997,.61,.139,.174,.132,0xc08b64],[5.46,2.081,.61,.148,.12,.137,ink]],head)
  const arms=[]
  for(const k of [-1,1])arms.push([[5.46,1.737,.61+k*.22],[5.81,1.49,.61+k*.14],.095,blue])
  tubing(simple,paint,arms)
  boxes(bus,paint,parts).castShadow=true
  boxes(bus,lit,lights)
  tubing(fine,paint,bars)
  boxes(bus,paint,gear,new T.CylinderGeometry(1,1,1,32).rotateX(Math.PI/2))
  const body=shell.geometry()
  const skin=coachwork(body,dusk)
  mesh(bus,body,skin).castShadow=true
  mesh(bus,glass.geometry(),glazing)
  graphics(bus,parent.scale.x)
  pools(bus,shadows)
  if(dusk)pools(bus,[[8.3,0,8,4]],true)
  const step=group(bus,shuttle.door,0,-1.4)
  boxes(step,paint,[[0,.158,-.28,1.42,.124,.53,trim],[0,.212,-.53,1.42,.038,.06,accent]])
  const {wheel:sidewall,material}=runningGear(bus,dusk,step,wheels)
  const hubs=axles.map(x=>{
    const pivot=group(bus,x,radius,0)
    for(const k of [-1,1])mesh(pivot,sidewall,material,0,0,k*1.443).scale.z=k
    return pivot
  })
  const brakes=boxes(bus,lit,[-1,1].map(k=>[-6.193,.79,k*.875,.02,.052,.36,0xff2513]))
  const panels=[-1,1].map(k=>{
    const door=group(bus)
    const kick=surfaceBatch()
    for(const [a,b,col] of [[.361,.43,ink],[.43,.69,blue],[.69,.751,accent],[.751,.814,white]]){
      const u=k<0?.446:.54
      kick.quad([-.373,a,-.029],[.373,a,-.029],[.373,b,-.029],[-.373,b,-.029],col,
        [u,a/3.2,u+.058,a/3.2,u+.058,b/3.2,u,b/3.2])
    }
    mesh(door,kick.geometry(),skin)
    boxes(door,paint,[[0,.593,0,.746,.438,.048,trim],
      [-k*.354,1.53,-.03,.035,2.31,.025,0x0c1216],[0,.819,0,.74,.037,.061,ink],
      [k*.238,1.146,-.036,.056,.151,.03,trim],
      [0,2.613,0,.747,.144,.05,ink],...[-1,1].map(i=>[i*.345,1.68,0,.057,1.742,.05,ink])])
    mesh(door,new T.PlaneGeometry(.634,1.75),glazing,0,1.68,0)
    return {door,k}
  })
  return (p,distance,sources)=>{
    driver.visible=!!sources&&distance<48
    if(driver.visible&&!driver.children.length)standActor(driver,sources,0,dusk,true)
    simple.visible=!driver.visible
    bus.position.x=p.bus
    bus.userData.inspect=(p.camera===1||p.camera===2)&&p.bus===shuttle.stop
    step.visible=p.gate>0
    step.scale.z=p.gate
    fine.visible=distance<80
    for(const pivot of hubs)pivot.rotation.z=-p.bus/radius
    const target=p.stage==='leave'?(p.exit??220):shuttle.stop
    brakes.visible=p.bus===target||target-p.bus<=(p.velocity||0)**2/1.3+.04
    for(const {door,k} of panels)door.position.set(shuttle.door+k*(.375+.765*p.gate),0,-1.47-.054*Math.min(1,p.gate*7))
  }
}
