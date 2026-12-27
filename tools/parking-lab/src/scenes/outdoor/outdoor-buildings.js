import * as T from 'three'
import {photo} from '../highway/highway-texture.js'
import {rough,streetBatch,tile} from './street-kit.js'
import {shopFront} from './street-extension.js'

// Coordinates in the four original orthographic street photographs.
// Map the upper floors and street level independently. A bay with a
// projecting lintel uses just the corresponding part of the source.
const shops=[
  [[.022,.309],[.363,.650],[.712,.985]],
  [[.004,.296],[.360,.667],[.722,.995]],
  [[.023,.307],[.358,.646],[.691,.976]],
  [[.009,.304],[.351,.652],[.701,.998]]
]
const bands=[[.772,.831],[.745,.824],[.768,.826],[.741,.826]]
// Isolated pharmacy cross, fruit, coffee and print-shop names from the
// existing signs. A small projecting blade is legible along the street.
const blades=[
  [2,.722,.777,.776,.822],[1,.395,.752,.514,.811],
  [0,.175,.775,.245,.824],[1,.5,.745,.622,.813]
]
// Bay edges and the sill and lintel of each floor measured on the source,
// bottom floor first. Floor height and window spacing vary in the photos.
const glazing=[
  [[.179,.327],[.530,.666],[.696,.833]],
  [[.003,.164],[.504,.685],[.701,.874]],
  [[.176,.312],[.690,.835]],
  [[.147,.316],[.330,.505],[.673,.858]]
]
const apertures=[
  [[.712,.580],[.554,.408],[.380,.230],[.203,.059]],
  [[.692,.578],[.519,.403],[.335,.219],[.145,.028]],
  [[.708,.603],[.568,.444],[.404,.285],[.245,.119]],
  [[.707,.593],[.517,.416],[.353,.263],[.190,.086]]
]

// Collect coplanar and projecting panels by material. A whole city block
// requires only one draw per finish in each of the mirrors.
function surfaces(parent){
  const packets=new Map()
  function face(m,points,u0=0,v0=0,u1=1,v1=1,tint=1){
    if(!packets.has(m))packets.set(m,{xyz:[],uv:[],index:[],color:[]})
    const {xyz,uv,index,color}=packets.get(m),n=xyz.length/3
    for(const p of points){
      xyz.push(...p)
      color.push(tint,tint,tint)
    }
    uv.push(u0,1-v1,u1,1-v1,u1,1-v0,u0,1-v0)
    index.push(n,n+1,n+2,n,n+2,n+3)
  }
  return {face,finish(){
    for(const [m,{xyz,uv,index,color}] of packets){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.setAttribute('color',new T.Float32BufferAttribute(color,3))
      g.setIndex(index);g.computeVertexNormals()
      const mesh=new T.Mesh(g,m)
      mesh.receiveShadow=mesh.castShadow=true
      mesh.name='Urban facade'
      parent.add(mesh)
    }
  }}
}

function skin(map,isShop=false){
  const m=rough(map,0xffffff,.006,.787,.021)
  m.vertexColors=true
  m.envMapIntensity=.84
  if(isShop){
    // The glass and the signage have different reflections. Keep the
    // shaded interior of the shop visible when looking through the window.
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <map_fragment>',`
          // Keep the vertical resolution of raking views along the street
          // while the driver moves. Preserve the full anisotropic footprint
          // across the shorter, foreshortened dimension.
          float facing=abs(dot(normalize(vNormal),normalize(vViewPosition)));
          float scaleY=mix(.58,1.,smoothstep(.09,.73,facing));
          vec2 scaleUV=vec2(mix(.78,1.,facing),scaleY);
          diffuseColor*=textureGrad(map,vMapUv,dFdx(vMapUv)*scaleUV,dFdy(vMapUv)*scaleUV);
          float doorway=.54+.46*smoothstep(.0,.074,vMapUv.y);
          float eave=1.-.32*exp(-abs(vMapUv.y-.268)*84.);
          float head=1.-.135*exp(-abs(vMapUv.y-.174)*191.);
          diffuseColor.rgb*=doorway*eave*head;
        `)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          float frontGlass=1.-smoothstep(.143,.188,vMapUv.y);
          float lighting=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          roughnessFactor=mix(.66,.224,frontGlass*(1.-smoothstep(.17,.48,lighting)));
        `)
        .replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          totalEmissiveRadiance+=diffuseColor.rgb*mix(.084,.35,smoothstep(.19,.55,lighting))
            *(1.-smoothstep(.22,.3,vMapUv.y));
        `)
    }
    m.customProgramCacheKey=()=> 'podium'
  }
  return m
}

function streets(spec){
  const list=[...(spec.buildings||[])]
  if(spec.theme!=='hutong')for(const s of [-1,1]){
    for(const z of [-1,1])for(let i=0;i<2;i++){
      const front=shopFront(z)
      const style=(i+2+(s>0?2:0)+(z>0?1:0))%4
      list.push({x:s*(30.54+11.5*i),z:front+z*3.26,w:11.05,h:12.9+style*1.42,l:6.52,
        style,face:z>0?'-z':'+z',shops:3})
    }
    // Offset the far end of the street. A small cross-street continues
    // between the two shops, with another block beyond it.
    list.push({x:s*55,z:s*5.1,w:8.3,l:12.4,h:13.7,face:s>0?'-x':'+x',style:s>0?0:2})
    list.push({x:s*57,z:-s*10.3,w:8.7,l:12.2,h:18.5,face:s>0?'-x':'+x',style:s>0?1:3})
  }
  return list
}

export function buildUrbanBuildings(spec,textures,ceiling){
  const geometry=surfaces(ceiling),batch=streetBatch(ceiling)
  const paint=(color,roughness=.79,metalness=.04)=>new T.MeshStandardMaterial({color,roughness,metalness})
  const ash=paint(0x777772),dark=paint(0x302e2b),weather=paint(0xb0aca1)
  const roof=paint(0xb6b3a8),chrome=paint(0x807f77,.23,.41)
  const aged=paint(0x958573),frame=paint(0x353538,.49,.22)
  const gray=paint(0x4b4947),glass=paint(0x232527,.26,.22)
  const gradient=skin(tile(textures.estates,3,4,.838))
  const estate=[0,1,2].map(i=>skin(tile(textures.estates,i,4,[.832,.828,.834][i])))
  const streetside=[1,2,3,4].map(n=>skin(photo(textures['facade'+n],16,false),true))
  const ac=skin(tile(textures.fixtures,3))
  const signColor=[0x797369,0x975740,0x56534f,0x8e928e].map(c=>paint(c))
  const local=streets(spec),alley=spec.theme==='hutong'
  let rnd=20267
  const rand=()=> (rnd=rnd*16807%2147483647)/2147483647
  function facade(b,angle){
    const along=Math.abs(Math.sin(angle))<.5
    const span=along?b.w:b.l,d=(along?b.l:b.w)/2
    const c=Math.cos(angle),s=Math.sin(angle)
    const at=(u,y,push=0)=>[b.x+c*u+s*(d+push),y,b.z-s*u+c*(d+push)]
    const strip=(m,left,right,low,top,z=0,...uv)=>geometry.face(m,[
      at(left,low,z),at(right,low,z),at(right,top,z),at(left,top,z)],...uv)
    const piece=(m,u,y,w,h,l,push=0,shadow=true,pitch=0)=>
      batch.add(m,...at(u,y,push),w,h,l,angle,shadow,pitch)
    return {span,at,strip,piece}
  }

  function shopsAt(b,angle,id,idx){
    const {span,piece,strip,at}=facade(b,angle)
    const mat=streetside[id],half=span/2
    const level=3.9,low=spec.theme==='lot'&&b.z<0&&b.z<-8?.025:.16
    const bottom=.721
    const [v0,v1]=bands[id]
    const y=v=>level-(v-bottom)*(level-low)/(1-bottom)
    strip(mat,-half,half,low,level,0,.002,bottom,.998,.999)
    piece(signColor[id],0,level,span+.13,.129,.27,.089)
    piece(ash,0,low*.5,span,low,.304,.023)
    const [a,c]=[y(v1),y(v0)]
    for(const [i,[u0,u1]] of shops[id].entries()){
      const left=(u0-.5)*span,right=(u1-.5)*span,w=right-left,u=(left+right)/2
      const high=a-low
      piece(dark,u,.5*(a+c),w+.021,c-a+.031,.134,.061)
      strip(mat,left,right,a,c,.129,u0,v0,u1,v1)
      piece(frame,u,c+.012,w+.013,.028,.189,.083)
      piece(dark,u,a-.036,w+.018,.067,.121,.056)
      const [bay,l,top,r,bottomEdge]=blades[id]
      if(i===bay&&Math.abs(b.x)<23){
        const x=left+.094,y=(a+c)/2,h=Math.min(.44,(c-a)*.79)
        const near=.257,far=near+h*(r-l)/(bottomEdge-top)
        piece(frame,x,y,.108,h+.049,far-near+.046,(near+far)/2)
        for(const side of [-1,1]){
          piece(gray,x,y+side*h*.379,.056,.039,.182,.185)
          const edge=x+side*.057
          const [from,to]=side>0?[far,near]:[near,far]
          geometry.face(mat,[at(edge,y-h/2,from),at(edge,y-h/2,to),
            at(edge,y+h/2,to),at(edge,y+h/2,from)],l,top,r,bottomEdge)
        }
      }
      for(const x of [left+.023,right-.023]){
        piece(gray,x,(low+a)*.5,.061,high,.12,.032)
        piece(chrome,x+.026,(low+a)*.5,.012,high,.018,.093,false)
      }
      // Threshold, separate door casing and twin tubular pull handles.
      piece(weather,u,low+.043,w+.047,.086,.208,.082)
      piece(frame,u,low+high*.892,w,.051,.052,.024)
      if((idx+i)%3!==1){
        piece(frame,u,low+high*.45,.034,high*.89,.067,.021)
        for(const dx of [-.091,.091])piece(chrome,u+dx,low+high*.43,.021,.57,.031,.059,false)
      }
      if((i+idx*7)%4===1||id===1&&i<2){
        const awning=id===1?(i===0?signColor[1]:paintCanopy):signColor[id]
        const z=.496,y0=a-.015,y1=a-.173
        piece(awning,u,.5*(y0+y1),w+.03,.038,.518,.256,true,.311)
        piece(awning,u,y1-.037,w+.031,.083,.024,z)
        if(id===1){
          // Replicate the canvas pitch and the original coloured valance
          // at its physical depth rather than duplicating a store sign.
          geometry.face(mat,[at(left,y1,z+.011),at(right,y1,z+.011),at(right,y0+.02,.014),at(left,y0+.02,.014)],
            u0,.829,u1,.842)
          strip(mat,left,right,y1-.081,y1,z+.014,u0,.84,u1,.853)
        }
        for(const dx of [-1,1])piece(frame,u+dx*(w*.5-.094),y1-.065,.021,.022,.495,.239,false,-.29)
      }
      if(i!==2){
        const next=shops[id][i+1][0]
        const u=(u1+next)*.5
        piece(signColor[id],(u-.5)*span,level*.5,(next-u1)*span*.85,level,.14,.051)
        strip(mat,(u1-.5)*span,(next-.5)*span,low,level,.124,u1,bottom,next,.998,.93)
      }
    }
    return level
  }
  const paintCanopy=paint(0x2c5849)

  function apartment(b,angle,id,idx,base,near){
    const {span,strip,piece}=facade(b,angle)
    const floors=Math.max(1,Math.round((b.h-base)/3.02))
    const rise=(b.h-base)/floors
    const cells=Math.max(1,Math.round(span/(base?11.7:9.15)))
    const width=span/cells
    const mat=base?streetside[id]:estate[(id+idx)%3]
    for(let i=0;i<cells;i++){
      const x=i*width-span/2
      const left=x+.002,right=x+width-.002
      for(let f=0;f<floors;){
        const count=Math.min(floors-f,base?4:3)
        const v=base?.718:1.0
        strip(mat,left,right,base+f*rise,base+(f+count)*rise,0,.001,v*(1-count/(base?4:3)),.999,v,.86+rand()*.18)
        f+=count
      }
      if(!near)continue
      for(let f=0;f<floors;f++){
        const y=base+f*rise
        if(base){
          const [v1,v0]=apertures[id][f%4]
          const level=v=>y+rise*(4*(1-v/.718)-f%4)
          const a=level(v1),b=level(v0)
          for(const [j,[l,r]] of glazing[id].entries()){
            const w=(r-l)*width,u=x+(l+r)*width/2
            const enclosed=id===1||id===3&&j!==2
            const recess=id===2||id===0&&j===1||id===3&&j===2
            const z=enclosed?.194:recess?.023:.087
            const lip=z+(recess?.238:.093)
            // Solid returns under the actual photographed pane. Reusing its
            // precise crop avoids drawing a second frame next to the first.
            piece(enclosed?weather:ash,u,(a+b)*.5,w+.024,b-a,z+.006,z/2-.006)
            strip(mat,x+l*width,x+r*width,a,b,z,l,v0,r,v1,enclosed?1.03:.94)
            piece(ash,u,a-.047,w+.12,.094,lip+.019,lip*.5-.013)
            piece(weather,u,b+.046,w+.127,.092,lip+.056,lip*.5)
            for(const s of [-1,1]){
              piece(weather,u+s*(w*.5+.019),(a+b)*.5,.052,b-a,lip*.84,lip*.407)
            }
            if(enclosed){
              piece(chrome,u,(a+b)*.5,.03,b-a,.048,z+.015)
              piece(ash,u,a+.037,w,.049,.083,z+.009)
            }else if(recess||id===0&&(f+i+j)%3!==2){
              piece(frame,u,a+.79,w,.029,.034,lip-.05)
              for(let k=0;k<8;k++)piece(frame,u+w*(k-3.5)/8,a+.4,.013,.79,.021,lip-.048,false)
            }
          }
        }else{
          piece(ash,x+width*.5,y+.006,width,.083,.17,.061)
        }
        if((f+idx+i)%3!==0&&rise>1.3){
          const dx=base?[.482,.381,.092,.585][id]:.308
          const u=x+width*dx,y0=y+.391+(f%2)*.189
          piece(aged,u,y0,.805,.561,.278,.137)
          strip(ac,u-.398,u+.398,y0-.274,y0+.274,.279)
          for(const side of [-1,1])piece(gray,u+.253*side,y0-.299,.041,.049,.316,.148)
        }
      }
    }
    if(near){
      piece(chrome,-span*.5+.094,(b.h+base)*.5,.062,b.h-base,.069,.033)
      for(let h=base+.67;h<b.h;h+=2.98)piece(ash,-span*.5+.094,h,.091,.032,.097,.043)
    }
  }

  function building(b,index,near=false){
    const {x,z,w,l,h}=b
    const face=b.face||(w>=l?(z<0?'+z':'-z'):(x<0?'+x':'-x'))
    const angle={'+z':0,'-z':Math.PI,'+x':Math.PI*.5,'-x':-Math.PI*.5}[face]
    const id=b.style??index%4
    const retail=near&&!alley&&b.shops!==0&&h>=6
    const base=retail?shopsAt(b,angle,id,index):0
    apartment(b,angle,id,index,base,near&&Math.abs(x)<35)
    for(const delta of [Math.PI*.5,Math.PI,Math.PI*1.5]){
      const {span,strip,piece}=facade(b,angle+delta)
      const gable=delta!==Math.PI
      const mat=gable?gradient:estate[(index+2)%3]
      const tint=.77+rand()*.22
      strip(mat,-span/2,span/2,.0,h,0,0,0,Math.max(1,Math.round(span/(gable?7.4:10.6))),
        Math.max(1,Math.round(h/9.12)),tint)
      if(near&&gable){
        piece(ash,0,.22,span,.44,.063,.025)
        piece(chrome,span/2-.17,h/2,.096,h,.087,.048)
      }
    }
    batch.add(roof,x,h+.102,z,w+.194,.217,l+.194)
    batch.add(weather,x,h-.026,z,w+.282,.094,l+.282)
    if(h>8.8){
      const pw=Math.min(4.3,w*.33),pl=Math.min(2.93,l*.54),ph=1.18+rand()*1.74
      batch.add(aged,x+w*(rand()-.5)*.51,h+ph/2,z,pw,ph,pl)
    }
  }
  local.forEach((b,i)=>building(b,i,true))

  // Full blocks beyond all four sides of the practice area. The open
  // street visible at a turn is the same one reflected behind the car.
  let n=61
  function far(x,z,w,l,floors){
    building({x,z,w,l,h:.16+floors*3.13,shops:0},n++)
  }
  for(const side of [-1,1]){
    for(const j of [-2,-1,0,1,2]){
      const x=j*14.8+1.31*Math.sin(j)
      if(spec.sceneryRoads?.length&&side===1&&x>-16&&x<6)continue
      const h=alley?3+((j+5)%3):4+Math.floor(3*rand())
      far(x,side*(15.6+rand()*2.1),13.92,7.08,h)
    }
    if(alley){
      far(side*39,1.56,6.77,15.94,4)
      for(const z of [-1,1])far(side*31,z*8.5,13.95,7.74,3)
    }
    for(let j=-2;j<=2;j++){
      far(j*20,side*(36+rand()*3.7),19.8,11.06,7+Math.floor(rand()*6))
      far(side*65.7,j*19+1.55,7.17,20.3,7+Math.floor(rand()*6))
    }
  }
  geometry.finish()
  batch.finish()
}
