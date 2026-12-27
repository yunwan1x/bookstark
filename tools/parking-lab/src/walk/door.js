import * as T from 'three'
import {kit} from '../scenes/city/people.js'

// Front shut, B-pillar, sill, belt, upper glass corners and inside
// grip inset in body coordinates. X points right and the nose is -Z.
const cuts={
  su7:[-.204,.041,.194,.638,-.039,.064,.943,.174],
  golf:[-.19,.074,.18,.631,-.047,.092,.94,.141],
  sealdmi:[-.21,.018,.146,.634,-.007,.044,.944,.133]
}
// Try the widest usable opening first. The same angles and landing
// offsets drive the obstacle sweep and the character's stance.
export const doorAngles=[1.025,.83,.636,.505]
export function landingOffset({end,z},angle){
  return Math.min(.586,Math.max(.32,(end-z)*Math.sin(angle)*.605))
}
export function doorFrame(car,side){
  if(car.heavy){
    const coach=car.heavy==='coach',centre=coach?-4.884:-4.67
    return {side,x:side*(coach?1.27:1.2),z:centre-.57,end:centre+.57,
      sill:coach?.36:.45,seatY:coach?1.49:1.62,belt:1.92,glassInset:.14}
  }
  const [a,b,c,d,e,f,g,glassInset]=cuts[car.id]||cuts.su7
  const {l,w,h}=car
  return {x:side*w*.469,z:a*l,end:b*l,sill:c*h,belt:d*h,topFront:e*l,topBack:f*l,top:g*h,
    side,glassInset,seatY:Math.min(.428,h-1.058)}
}

// The stock shells are shared by the parked cars and mirrors. Clip a
// private copy on the shut lines, including triangles spanning the opening.
// Keep uncut triangles indexed and interpolate every attribute at a cut.
export function splitShell(source,frame){
  const {x,z,end,sill,belt,topFront,topBack,top,side}=frame
  const planes=[
    [side,0,0,-Math.abs(x)*.642],
    [0,1,0,-sill],[0,-1,0,top],
    [0,0,1,-z],
    [0,-(topFront-z)/(top-belt),1,-z+(topFront-z)*belt/(top-belt)],
    [0,0,-1,end,(topBack-end)/(top-belt)]
  ]
  return splitPanels(source,planes,end,belt)
}

// Both apertures are cut from the same stock triangles. The optional
// fifth coefficient describes the rake above the door's belt line.
export function splitPanels(source,planes,end=0,belt=0){
  const position=source.attributes.position
  const fields=Object.entries(source.attributes),extra=[],fixed=[],moving=[]
  const count=position.count,idx=source.index?.array
  const coords=i=>i<count?null:extra[i-count]
  function dist(i,p){
    const vertex=coords(i)
    if(p[4])return end+p[4]*Math.max(0,(vertex?vertex.position[1]:position.getY(i))-belt)-(vertex?vertex.position[2]:position.getZ(i))
    if(vertex){
      const v=vertex.position
      return p[0]*v[0]+p[1]*v[1]+p[2]*v[2]+p[3]
    }
    return p[0]*position.getX(i)+p[1]*position.getY(i)+p[2]*position.getZ(i)+p[3]
  }
  function read(i,key,a,k){return i<count?a.getComponent(i,k):coords(i)[key][k]}
  function intersect(i,j,t){
    const vertex={}
    for(const [key,a] of fields){
      const v=[]
      for(let k=0;k<a.itemSize;k++){
        const x=read(i,key,a,k),y=read(j,key,a,k)
        v.push(x+(y-x)*t)
      }
      if(key==='normal'){
        const inv=1/(Math.hypot(...v)||1)
        for(let k=0;k<3;k++)v[k]*=inv
      }
      vertex[key]=v
    }
    extra.push(vertex)
    return count+extra.length-1
  }
  function fan(p,out){for(let i=2;i<p.length;i++)out.push(p[0],p[i-1],p[i])}
  const total=idx?.length||count
  for(let i=0;i<total;i+=3){
    const a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2
    let reject=false
    for(const p of planes)if(dist(a,p)<0&&dist(b,p)<0&&dist(c,p)<0){reject=true;break}
    if(reject){fixed.push(a,b,c);continue}
    let polygon=[a,b,c]
    for(const p of planes){
      const inside=[],outside=[]
      for(let j=0;j<polygon.length;j++){
        const m=polygon[j],n=polygon[(j+1)%polygon.length],u=dist(m,p),v=dist(n,p)
        ;(u>=0?inside:outside).push(m)
        if((u>=0)!==(v>=0)){
          const k=intersect(m,n,u/(u-v))
          inside.push(k);outside.push(k)
        }
      }
      fan(outside,fixed)
      polygon=inside
      if(!polygon.length)break
    }
    fan(polygon,moving)
  }
  function build(indices){
    const swap=new Int32Array(count+extra.length).fill(-1),keys=[]
    for(let j=0;j<indices.length;j++){
      const i=indices[j]
      if(swap[i]===-1){swap[i]=keys.length;keys.push(i)}
      indices[j]=swap[i]
    }
    const geometry=new T.BufferGeometry()
    for(const [name,a] of fields){
      const size=a.itemSize,values=new Float32Array(keys.length*size)
      for(let j=0;j<keys.length;j++)for(let k=0;k<size;k++)values[j*size+k]=read(keys[j],name,a,k)
      geometry.setAttribute(name,new T.BufferAttribute(values,size))
    }
    return geometry.setIndex(indices)
  }
  return {shell:build(fixed),door:build(moving)}
}

function cabin(car,frame){
  const b=kit(),cloth=0x40434a,trim=0x20232a,edge=0x777b81
  const {w}=car,{side,z,end,belt,sill,seatY}=frame
  const span=end-z,mid=(z+end)/2
  b.box(0,.158,.13,w*.84,.069,2.51,trim)
  b.box(w*.427*side,sill+.005,mid,.167,.076,span+.08,trim)
  b.box(w*.433*side,sill+.05,mid,.082,.012,span*.81,edge)
  b.box(-w*.425*side,.565,mid,.09,.68,span+.32,trim)
  b.box(0,.709,z+.088,w*.86,.383,.339,trim)
  b.box(0,.453,-.162,.246,.262,.913,0x303339)
  b.box(0,.587,-.117,.204,.032,.421,cloth)
  b.box(0,.584,1.119,w*.78,.608,.251,cloth,0,.15)
  for(const d of [-1,1]){
    const x=w*.211*d
    b.box(x,(seatY+.076)/2,end-.224,.491,seatY-.292,.465,trim)
    b.egg(x,seatY-.126,end-.234,.281,.072,.272,cloth)
    b.egg(x,seatY+.326,end+.055,.259,.398,.11,trim,0,.157)
    b.egg(x,seatY+.308,end-.012,.225,.357,.083,cloth,0,.157)
    b.egg(x,seatY+.735,end+.113,.154,.108,.083,trim)
    b.box(x,seatY+.597,end+.09,.108,.154,.034,edge)
    b.box(w*.407*d,.568,end+.656,.1,.657,.965,trim)
  }
  const x=-w*.211
  b.cyl(x,belt-.14,z+.335,.067,.052,.27,trim,0,1.23)
  b.add(new T.TorusGeometry(.171,.018,6,30),trim,x,belt-.09,z+.46,0,-.31)
  return b.mesh()
}
function panel(frame){
  const b=kit(),trim=0x24262c,{side,x,z,end,belt,sill}=frame
  const h=belt-sill,mid=(z+end)/2,span=end-z
  b.box(x-side*.068,sill+h*.486,mid,.108,h*.954,span-.05,trim)
  b.box(x-side*.126,sill+h*.63,mid,.027,h*.322,span*.84,0x41434a)
  b.box(x-side*.142,sill+h*.53,mid,.084,.061,span*.64,trim)
  b.box(x-side*.17,sill+h*.56,mid+.057,.068,.022,.218,0x17181b)
  b.box(x-side*.147,sill+h*.748,mid-.201,.019,.029,.132,0xb6b6b9)
  b.box(x-side*.133,sill+h*.212,mid+.079,.051,.083,span*.61,0x37383d)
  b.box(x-side*.12,sill+h*.816,mid,.031,.01,span*.832,0x858789)
  b.box(x-side*.118,sill+.069,end-.127,.017,.044,.132,0xba3333)
  return b.mesh()
}

export function frontDoor(car,player,frame){
  const shell=player.children[0],original=shell.geometry
  // An installed local vehicle may be an arbitrary hierarchy.
  if(!original?.attributes?.surface||!cuts[car.id])return null
  const pieces=splitShell(original,frame),pivot=new T.Group()
  const moving=new T.Mesh(pieces.door,shell.material)
  const trim=panel(frame),interior=cabin(car,frame)
  moving.castShadow=shell.castShadow
  pivot.name='Front door'
  pivot.position.set(frame.x,0,frame.z)
  for(const m of [moving,trim]){
    m.position.copy(pivot.position).multiplyScalar(-1)
    pivot.add(m)
  }
  player.add(pivot,interior)
  function swing(angle){
    pivot.visible=interior.visible=Math.abs(angle)>.001
    shell.geometry=pivot.visible?pieces.shell:original
    pivot.rotation.y=angle
  }
  swing(0)
  return {swing,dispose(){
    swing(0)
    player.remove(pivot,interior)
    for(const g of [pieces.shell,pieces.door,trim.geometry,interior.geometry])g.dispose()
  }}
}
