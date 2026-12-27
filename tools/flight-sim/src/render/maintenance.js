import * as T from 'three'
import {boxes,mesh,paint,unlit} from './primitives.js'
import {surfaceBatch,structural,tubing} from './structures.js'
import {pools} from './apron.js'

// All positions are relative to the centre of the maintenance bay. The equipment
// is free standing, so it remains clear of either airframe during a model change.
export function workshop(root,atlas){
  const frames=[],edges=[],shades=[],tires=[],hubs=[],lit=[],faces=surfaceBatch()
  const gunmetal=0x38404a,steel=0xa6abae,safety=0xd6992f,ivory=0xd1d1c9
  const part=(...args)=>frames.push(args)
  const rail=(a,b,r,col=steel)=>edges.push([a,b,r,col])
  function front(a,b,c,d,index){
    const x=.005+.5*(index%2),y=index>1?.005:.505
    faces.quad(a,b,c,d,0xffffff,[x,y,x+.49,y,x+.49,y+.49,x,y+.49])
  }
  function cabinet(x,z,y,w,h,d,index,dir=-1){
    const tone=[0x70191b,0x727e87,0xb17b1b,0x434943][index]
    part(x,y+h/2,z,w,h,d,tone)
    const edge=z+dir*(d*.5+.006),l=x-w*.5*dir,r=x+w*.5*dir
    front([l,y,edge],[r,y,edge],[r,y+h,edge],[l,y+h,edge],index)
    part(x,y+h+.015,z,w+.05,.041,d+.045,gunmetal)
    for(const p of [l,r])part(p,y+h/2,edge,.038,h,.044,index===3?steel:tone)
    shades.push([x,z,w*1.85,d*2.46])
  }
  const wheel=(x,z,r)=>{
    tires.push([x,r,z,r*2,r*.76,r*2,0x1a1a1e])
    hubs.push([x,r,z,r*1.13,r*.81,r*1.13,0x949697])
    shades.push([x,z,r*3.4,r*4])
  }
  // Folded aluminium work platforms with intermediate handrails, toe guards
  // and outriggers. The wheels are below the platform rather than on its sides.
  function stairs(x,z,k){
    const rise=.202,run=.254,width=1.24,h=k*rise,L=k*run
    const corner=z+L,foot=.29
    part(x,foot,z+(L+1.5)*.5,width,.12,L+1.5,gunmetal)
    part(x,h-.08,corner+.73,width+.055,.16,1.6,gunmetal)
    part(x,h+.5,corner+1.45,width,.055,.055,safety)
    part(x,h+.99,corner+1.45,width,.055,.055,safety)
    for(let i=1;i<=k;i++){
      const mid=z+(i-.5)*run
      part(x,rise*i-.026,mid,width,.052,run,steel)
      part(x,rise*i-.018,mid-run*.5,width,.036,.022,i===1||i===k?safety:gunmetal)
    }
    for(const s of [-1,1]){
      const p=x+s*width*.5
      for(const f of [z+.28,corner+1.26])wheel(p,f,.164)
      rail([p,.115,z],[p,h-.056,corner],.107)
      for(const dh of [.52,1.02]){
        rail([p,.146+dh,z],[p,h+dh,corner],.047,safety)
        rail([p,h+dh,corner],[p,h+dh,corner+1.46],.047,safety)
      }
      for(const shift of [0,1.45])rail([p,foot,corner+shift],[p,h+1.02,corner+shift],.064)
      for(const t of [.02,.51])rail([p,.116+h*t,z+L*t],[p,1.17+h*t,z+L*t],.046,safety)
      rail([p,foot,corner+1.45],[p,h,corner],.067)
      rail([p,foot,z+1.2],[p,h,corner],.058)
    }
    shades.push([x,z+L*.5+.62,3.4,L*1.38+1.6])
  }
  function power(x,z){
    const w=1.47,d=2.76,y=.54,h=1.08
    part(x,y-.121,z,w+.11,.236,d+.16,gunmetal)
    cabinet(x,z,y,w,h,d,2)
    for(const side of [-1,1]){
      const p=x+side*(w/2+.01),u=z+side*d*.496,v=z-side*d*.496
      front([p,y,u],[p,y,v],[p,y+h,v],[p,y+h,u],2)
      part(p,y+.11,z,.035,.117,d-.11,ivory)
      for(const wheelZ of [z-.9,z+.9]){
        wheel(x+side*.764,wheelZ,.278)
        part(p,.591,wheelZ,.33,.064,.818,gunmetal)
      }
      rail([x+side*.57,.34,z-1.387],[x,.48,z-2.81],.1,gunmetal)
      part(p,.333,z-d*.5-.044,.099,.099,.058,0xb73b0b)
    }
    part(x,.478,z-2.87,.176,.073,.2,gunmetal)
    // Coiled delivery cable on the equipment's rear face.
    for(let j=0;j<4;j++){
      const coil=mesh(root,new T.TorusGeometry(.271+.039*j,.031,5,30),cable,x,.967,z+1.444)
      coil.scale.y=1.12
    }
  }
  const cable=paint(0x171820,.69,.04)
  power(7.35,-27)
  stairs(5.5,-23.2,13)
  cabinet(9.51,-23.28,.163,1.28,1.04,.68,0)
  for(const s of [-.48,.48])for(const dz of [-.272,.272])wheel(9.51+s,-23.28+dz,.089)
  stairs(-12.48,-16.9,8)
  stairs(26,27,12)
  power(-31,13.5)
  // Parts racks, power cabinets, service counter and enclosed tool stores.
  for(const [x,z,n] of [[-82,99,6],[-43,100,8],[13,101,4],[47,99,8],[78,101,4]]){
    for(let i=0;i<n;i++){
      const p=x+i*2.82
      cabinet(p,z,.1,2.74,2.36,1.13,3)
      if((i+n)%4!==0)cabinet(p,z,2.52,2.74,2.36,1.13,i%3?3:1)
      for(const height of [.172,2.48])part(p,height,z-.636,2.794,.134,.147,0xc67d29)
      part(p-1.396,2.47,z-.61,.126,5,.135,0x405979)
    }
    const p=x-3.417
    cabinet(p,z,.118,2.08,2.34,1.31,1)
    part(p,2.86,z,2.46,.111,1.8,steel)
    cabinet(x+1,z-3,.11,1.77,1.23,.81,0)
    cabinet(x+3,z-3,.11,1.77,1.23,.81,0)
    part(x+2,1.39,z-3,4.21,.082,.958,ivory)
    for(const end of [x-4.195,x+n*2.78-1.79]){
      part(end,.55,z-2,.17,1.12,.17,safety)
      part(end,.939,z-2,.186,.21,.186,gunmetal)
    }
    shades.push([x+n*1.42-1,z,n*4.17,8.06])
  }
  // Door guides, ribbed steel shutters, bollards, leaf seals and service roads.
  for(const side of [-1,1]){
    const x=side*107.48,z=side===1?-18:-54
    for(let j=1;j<=52;j++)part(x,j*.341,z,.084,.034,35.9,j%7===0?0x313940:0x555f69)
    part(x,1.83,z,.495,.18,35.6,gunmetal)
    part(x,.196,z,.215,.32,35.8,gunmetal)
    for(let w=-7;w<=7;w++){
      part(x-side*.085,2.41,z+w*2.17,.133,.81,1.961,0x2c3840)
      part(x-side*.183,2.43,z+w*2.17,.089,.637,1.77,0x8babb8)
    }
    for(const end of [-1,1]){
      const zz=z+end*17.59
      part(x-side*.34,9,zz,.89,18,.49,gunmetal)
      for(let i=0;i<7;i++)
        part(x-side*.82,.303+i*.43,zz,.126,.43,.475,i%2?gunmetal:safety)
      part(x-side*1.56,.712,zz,.212,1.426,.212,safety)
      part(x-side*1.56,1.122,zz,.229,.192,.229,gunmetal)
      part(x-side*.85,3.91,zz,.376,.854,.47,steel)
      lit.push([x-side*1.051,4.07,zz,.122,.22,.27,0x9edde0])
      shades.push([x-side*1.39,zz,5.12,2.108])
    }
    for(const z0 of [z-12,z,z+12]){
      rail([x-side*.11,16,z0],[x-side*1.4,16.75,z0],.1)
      part(x-side*1.31,16.65,z0,1,.24,3.13,gunmetal)
      lit.push([x-side*1.31,16.503,z0,.8,.09,2.9,0xfff8db])
    }
  }
  structural(boxes(root,paint(0xf6f5f1,.48,.33),frames))
  tubing(root,paint(0xffffff,.42,.4),edges)
  boxes(root,unlit(0xffffff),lit)
  const axle=new T.CylinderGeometry(.5,.5,1,16).rotateZ(Math.PI/2)
  for(const items of [tires,hubs])structural(boxes(root,paint(0xffffff,.64,.22),items,axle))
  mesh(root,faces.geometry(),new T.MeshStandardMaterial({map:atlas,roughness:.49,metalness:.19,side:T.DoubleSide}))
  pools(root,shades)
}

// North-light glazing and the underslung bridge crane sit below the existing
// triangulated roof without reducing the clearance envelope over the tail.
export function gantry(root){
  const beams=[],glass=[],steel=0x465262,yellow=0xb47f28,hangers=[]
  for(let j=-5;j<5;j++){
    const z=j*18+9
    for(let k=-6;k<6;k++){
      const x=k*16+8
      glass.push([x,33.75,z,15.57,.11,3.78,k%3?0xf7f5ec:0xe9f0fd])
      for(let f=-2;f<=2;f++)beams.push([x+f*3.18,33.59,z,.097,.13,3.87,steel])
      for(const s of [-1,1])beams.push([x,33.46,z+s*1.91,16,.64,.23,steel])
    }
  }
  for(const s of [-1,1]){
    const x=s*52
    // Continuous rails carried by the roof above the crane.
    beams.push([x,27.12,0,.77,.71,211,steel])
    for(let z=-90;z<=90;z+=18){
      beams.push([x,28.16,z,.51,1.44,.59,steel])
      hangers.push([[x-2.98,29.3,z],[x,27.266,z],.19,steel],[[x+2.98,29.3,z],[x,27.266,z],.19,steel])
    }
    const z=-18+s*1.42
    beams.push([0,26.09,z,105,1.206,.406,yellow],[0,25.485,z,105,.136,.528,0x714720])
    for(let i=-50;i<=50;i+=4)beams.push([i,26.09,z,.097,1.219,.499,0x8f581e])
  }
  for(let i=0;i<18;i++)beams.push([i*.22-40,25.143,-18,.214,.72,2.38,i%2?0x24282b:0xf4ab2d])
  beams.push([-38,24.439,-18,3.94,.75,2.38,steel],[-38,20.648,-18,1.26,.566,.62,0xd69d46])
  for(const sign of [-1,1]){
    beams.push([-38+.376*sign,22.33,-18,.051,3.42,.051,0x323535])
  }
  const hook=mesh(root,new T.TorusGeometry(.284,.077,6,18,Math.PI*1.55),paint(0x414645,.44,.59),-38,20.124,-18)
  hook.rotation.z=1.51
  boxes(root,paint(0xffffff,.52,.42),beams)
  tubing(root,paint(0xbabfc7,.55,.44),hangers)
  boxes(root,unlit(0xffffff),glass)
}

// Uneven sky illumination across the film and weathering at the kick rail.
export function wallLight(material){
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 wall;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwall=position;')
    shader.fragmentShader='varying vec3 wall;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float h=wall.y;
      float u=abs(wall.x)>107.9?wall.z:wall.x;
      float bay=sin(7.23*floor((u+108.)/18.));
      float windowBand=smoothstep(10.66,11.2,h);
      float highLight=windowBand*(1.-smoothstep(29.,34.,h)*.66);
      float frame=1.-smoothstep(.013,.024,abs(fract((u+.08)/9.)-.5));
      outgoingLight*=mix(vec3(.42,.43,.45),vec3(.82,.87,.93),smoothstep(.08,6.7,h));
      outgoingLight*=.9+.087*bay;
      outgoingLight+=(.22+.23*bay)*highLight*diffuseColor.rgb;
      outgoingLight*=1.-.4*frame*windowBand;
      #include <opaque_fragment>`)
  }
  return material
}
