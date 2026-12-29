import {bayGrid,blocks} from '../../src/model/bay-layout.js'
import {group,box,disk,rod,ring,tube,material,bright,fold,mesh,panel,PI,H} from './kit.mjs'
const grey=material('Concrete',0xa6a8a3,.82),white=material('Wall',0xcccfc9,.72)
const wallBand=material('Band',0x386770,.58),stripe=material('PaintLine',0xf4f1e3,.57)
const matte=material('Black',0x1f2122,.58),steel=material('Steel',0x78807e,.54,.57)
const duct=material('Duct',0x868d91,.45,.63),pipe=material('Pipe',0x9d241c,.383,.32)
const caution=material('SafetyYellow',0xe4ad3c,.47),rubber=material('Rail',0x292a27,.73)
const fire=material('Firebox',0x912521,.43,.38),glass=material('Fireglass',0x2b3a3c,.18,.32)
const lamp=bright('Fluorescent',0xf1f9ff,5.5),exit=bright('Exit',0x68e79c,1.2)
const letter=material('SignWhite',0xe4e6dc,.51)
// The slab and ceiling are stripped in the analysis view. Show the actual
// cross section at the saw plane, distinct from an unlit hole in the floor.
const crossSection=material('PierCap',0x919895,.87,.03)
const joint=material('Joint',0x555652,.86)
const floor=material('Floor',0x939793,.265,.15)
function digits(g,s,x,y,z,scale=1,m=letter) {
  const words={B:'1111111',0:'1111110',1:'0110000',2:'1101101',3:'1111001',4:'0110011',5:'1011011',6:'1011111',7:'1110000',8:'1111111',9:'1111011'}
  for(let i=0;i<s.length;i++){
    const code=words[s[i]]
    if(s[i]==='B'){
      const anchor=group(g,'Level',[x+(i-(s.length-1)/2)*.191*scale,y,z])
      anchor.scale.setScalar(scale)
      box(anchor,m,[.032,.25,.002],[-.061,0,0])
      for(const d of [-1,1]){
        const pts=[[-.071,0,0],[.021,0,0],[.055,.017*d,0],[.069,.055*d,0],[.054,.094*d,0],[.021,.111*d,0],[-.074,.111*d,0]]
        tube(anchor,m,.014,pts,18,5)
      }
      continue
    }
    for(let a=0;a<7;a++)if(code[a]==='1'){
      const dx=[0,1,1,0,-1,-1,0][a],dy=[2,1,-1,-2,-1,1,0][a]
      box(g,m,dx?[.025*scale,.117*scale,.002]:[.118*scale,.024*scale,.002],
        [x+((i-(s.length-1)/2)*.191+dx*.06)*scale,y+dy*.059*scale,z])
    }

  }
}
function exitType(g,x,y,s=1){
  // Two monoline ideographs, 出 and 口. Keep these as physical glyphs in
  // both renders rather than a camera-facing label in the web player.
  const ink=(cx,cy,w,h)=>box(g,exit,[w*s,h*s,.0025],[x+cx*s,y+cy*s,.002])
  ink(-.089,0,.016,.146)
  for(const t of [-1,1]){
    ink(-.089+.052*t,.035,.015,.052)
    ink(-.089+.058*t,-.041,.015,.058)
    ink(.078+.058*t,0,.016,.128)
  }
  ink(-.089,.011,.117,.015)
  ink(-.089,-.063,.129,.016)
  for(const t of [-1,1])ink(.078,.055*t,.129,.017)
}
function wallUnits(g,x,s){
  const p=group(g,'BayNumber',[x,1.566,s===1?5.594:-11.216],[0,s===1?PI:0,0])
  const slot=Math.round(x/2.64)+(s===1?32:65)
  digits(p,String(slot).padStart(3,'0'),.031,0,0,.728)
  box(p,letter,[.007,.212,.003],[-.224,0,.001])
}
function lobby(g,x,dir){
  const f=group(g,'Lobby',[x,0,-2.564],[0,dir*H,0])
  box(f,wallBand,[3.664,3.452,.026],[0,1.728,.004])
  box(f,matte,[1.967,2.327,.076],[0,1.159,.008],.011)
  for(const d of [-1,1]){
    box(f,steel,[.948,2.265,.04],[.479*d,1.135,.041],.009)
    box(f,glass,[.203,.756,.012],[d*.293,1.508,.064],.004)
    box(f,duct,[.924,.276,.012],[.476*d,.188,.062])
    rod(f,steel,.018,[.088*d,.81,.114],[.088*d,1.326,.114])
    for(const h of [.845,1.285])rod(f,steel,.017,[.088*d,h,.059],[.088*d,h,.115])
  }
  box(f,matte,[.593,.214,.123],[0,2.478,.013],.008)
  exitType(group(f,'ExitSign',[0,2.476,.077]),0,0,.826)
  for(const d of [-1,1]){
    const a=group(f,'Guard',[d*1.33,0,.521])
    disk(a,steel,.08,.955,[0,.478,0])
    disk(a,steel,.112,.035,[0,.018,0])
    for(const y of [.78,.887])disk(a,caution,.081,.055,[0,y,0])
  }
}
function column(parent,x,z,low) {
  const g=group(parent,'Pier',[x,0,z])
  box(g,white,[.475,3.44,.604],[0,1.72,0],.009)
  box(g,crossSection,[.475,.013,.604],[0,3.445,0],.005)
  box(g,wallBand,[.479,.636,.608],[0,1.672,0])
  box(g,wallBand,[.48,.03,.608],[0,1.301,0])
  box(g,steel,[.481,.12,.613],[0,.061,0],.006)
  for(const s of [-1,1]){
    const face=group(g,'PierFace',[0,0,s*.306],[0,s===-1?PI:0,0])
    digits(face,'B2',0,1.71,.001,1.01)
    box(face,letter,[.306,.01,.002],[0,1.51,.001])
    for(const k of [-1,1]){
      box(face,rubber,[.084,.965,.025],[k*.204,.53,.001],.006)
      box(face,rubber,[.024,.965,.093],[k*.234,.53,-.033],.006)
      for(let i=0;i<5;i++){
        const y=.159+i*.177
        box(face,caution,[.069,.076,.002],[k*.201,y,.015],0,[0,0,k*.46])
        box(face,caution,[.002,.074,.069],[k*.247,y,-.036],0,[-k*.46,0,0])
      }
      if(!low)for(const y of [.09,.993])disk(face,steel,.007,.006,[k*.206,y,.016],[H,0,0],8)
    }
  }
}
// Same mould as the built-in bays. Extra posts must stay instanced so
// that the renderer, ray tests and lesson layouts agree about placement.
export function sparePier(){
  const base=group(null,'SparePier')
  column(base,0,0,false)
  fold(base,{uv:true})
  planarUV(base)
  return base
}
export function stop(parent,x,z){
  box(parent,rubber,[bayGrid.blockWidth,bayGrid.blockHeight,bayGrid.blockDepth],[x,.052,z],.021)
  for(const s of [-1,1]){
    box(parent,caution,[.122,.009,.125],[x+s*.151,.104,z],.004)
    box(parent,caution,[.122,.06,.006],[x+s*.151,.054,z-.075])
    disk(parent,steel,.017,.004,[x+s*.25,.106,z],[],10)
  }
}
function fixture(parent,x,z,short=false){
  const g=group(parent,'Strip',[x,2.928,z],[0,short?H:0,0])
  box(g,steel,[1.375,.069,.174],[0,.038,0])
  for(const s of [-1,1]){
    rod(g,steel,.006,[.523*s,.044,0],[.523*s,.58,0],6)
    box(g,lamp,[1.242,.024,.046],[0,-.01,s*.038])
    box(g,grey,[.041,.061,.152],[s*.651,.015,0])
  }
}
function pipes(parent,z,low){
  for(const [i,r] of [.074,.039,.044].entries()){
    const y=3.035-i*.008,d=z+i*.21
    rod(parent,i===2?white:pipe,r,[-27,y,d],[32,y,d],low?10:16)
    for(let j=-4;j<=5;j++){
      const x=j*5.8+.428
      rod(parent,i===2?steel:fire,r+.013,[x-.045,y,d],[x+.045,y,d],12)
      if(i!==0)continue
      box(parent,steel,[.052,.04,.788],[x,y-.106,d+.224])
      for(const dz of [-.121,.57])rod(parent,steel,.007,[x,y-.122,d+dz],[x,3.52,d+dz],6)
      if(!low)for(const k of [1.04,3.98]){
        disk(parent,pipe,.017,.117,[x+k,y-.092,d],[],8)
        disk(parent,steel,.025,.011,[x+k,y-.155,d],[],8)
      }
    }
  }
}
function ducts(parent,z,low){
  box(parent,duct,[59,.335,.97],[1,2.969,z])
  for(let j=-18;j<22;j++){
    const x=1.6*j
    box(parent,steel,[.025,.364,1.002],[x,2.969,z])
    if(j%3===0){
      for(const s of [-1,1])rod(parent,steel,.011,[x,2.757,z+s*.526],[x,3.51,z+s*.526],6)
      box(parent,steel,[.08,.035,1.25],[x,2.776,z])
    }
    if(j%5===0){
      box(parent,matte,[.93,.176,1.005],[x+.7,2.942,z])
      for(let i=0;i<5;i++)box(parent,duct,[.918,.015,1.016],[x+.7,2.88+i*.032,z])
    }
  }
}
function cabinet(g,x,z){
  const f=group(g,'Hose',[x,0,z],[0,PI,0])
  box(f,fire,[.83,1.54,.25],[0,.95,.119],.012)
  box(f,glass,[.735,1.33,.022],[0,.97,.25])
  box(f,fire,[.74,.162,.027],[0,.96,.251])
  box(f,letter,[.414,.025,.002],[0,.99,.266])
  for(let k=0;k<4;k++)box(f,letter,[.056,.013,.002],[(k-1.5)*.087,.93,.266])
  disk(f,steel,.027,.03,[.315,.75,.273],[H,0,0])
  rod(f,pipe,.061,[.562,0,0],[.562,3.51,0])
}
function planarUV(group){
  for(const part of group.children){
    if(!part.isMesh)continue
    const {normal,position,uv}=part.geometry.attributes
    const scale=part.material===floor?6.11:part.material===grey?3.5:2.39
    for(let i=0;i<uv.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      const top=Math.abs(normal.getY(i))>.6
      uv.setXY(i,(top||Math.abs(normal.getZ(i))>.62?x:z)/scale,(top?z:y)/scale)
    }
  }
}
export function garage(low=false){
  const root=group(null,'Garage'),base=group(root,'Foundation'),ceil=group(root,'Ceiling'),lines=group(root,'Marking')
  const props=group(root,'Services')
  box(base,floor,[59,.16,19.8],[0,-.08,-3])
  box(base,white,[59,3.58,.25],[0,1.771,5.76])
  box(base,white,[59,3.58,.25],[0,1.771,-11.38])
  for(const z of [-11.24,5.618]){
    box(base,wallBand,[60,.566,.026],[0,1.58,z])
    box(base,steel,[60,.161,.049],[0,.082,z])
    box(base,wallBand,[60,.041,.022],[0,1.21,z])
    for(let i=-5;i<=5;i++)box(base,grey,[.021,3.5,.039],[i*5.3,1.75,z-.002])
  }
  box(ceil,grey,[59,.255,19.8],[1,3.625,-3])
  for(let i=-4;i<=4;i++){
    const x=3.96+i*7.92
    column(base,x,i===0?-.265:.36,low)
    if(i!==0&&i!==-1)column(base,x,-5.84,low)
    box(ceil,white,[.464,.353,18.55],[x,3.352,-2.63])
    box(ceil,grey,[.141,.16,18.55],[x+3.96,3.431,-2.63])
    if(i%2===0)cabinet(props,x-1.38,5.595)
  }
  for(const x of [-27.6,27.6])box(base,white,[.23,3.55,18],[x,1.77,-2.9])
  for(const d of [-1,1])lobby(props,-d*27.472,d)
  for(let i=-10;i<=10;i++){
    const x=bayGrid.pitch*(.5+i)
    for(const s of [-1,1]){
      const z0=s===1?0:bayGrid.oppositeZ
      const off=s===1?0:bayGrid.oppositeX
      if(Math.abs(i)<10)wallUnits(props,i*bayGrid.pitch+off,s)
      box(lines,stripe,[.1,.0019,5.401],[x+off,.001,z0+s*2.8])
      box(lines,stripe,[1.026,.002,.1],[x+off,.001,z0+s*.05])
      for(const block of blocks(i+1,s))stop(props,block.x,block.z)
    }
    if(i%2===0)box(base,joint,[.012,.0006,18.18],[x,.0003,-2.816])
  }
  for(const z of [-6.02,-.59,4.65])box(base,joint,[57,.0004,.018],[0,.0003,z])
  for(const z of [-9.7,-4.83,.763,4.64])pipes(ceil,z,low)
  for(const z of [-6.87,-1.026,3.774])ducts(ceil,z,low)
  for(let i=-5;i<=6;i++){
    const x=i*5.28-1.5
    for(const z of [-8.586,-2.889,2.18])fixture(ceil,x,z,false)
    if(i%3!==1)continue
    const p=group(ceil,'Sign',[x+1.82,2.507,-2.64],[0,H,0])
    box(p,matte,[1.409,.327,.074],[0,0,0],.014)
    for(const s of [-1,1]){
      rod(p,steel,.008,[.554*s,.11,0],[.554*s,.943,0],6)
      const g=group(p,'Wayfinding',[0,0,s*.04],[0,s===1?0:PI,0])
      digits(g,'B2',-.405,0,0,.782)
      exitType(g,.096,0,.978)
      box(g,exit,[.215,.026,.006],[.455,0,0])
      for(const d of [-1,1])box(g,exit,[.105,.026,.006],[.455+s*.079,.033*d,0],0,[0,0,-s*d*.72])
      box(g,letter,[.008,.185,.003],[-.11,0,0])
    }
  }
  for(const g of [base,ceil,lines,props]){fold(g,{uv:true});planarUV(g)}
  return root
}
