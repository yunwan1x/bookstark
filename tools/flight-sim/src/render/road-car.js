import * as T from 'three'
import {motion,rollingRadius as R} from './terminal-traffic.js'

const black=0x101519,seal=0x15181a,chrome=0xb3bcc0,ivory=0xe5e7df
const sides=[-1,1],tau=Math.PI*2,axles=[-1.325,1.367]
const mix=(a,b,f)=>a+(b-a)*f
const lerp=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t))
const line=(n,f=x=>x)=>Array.from({length:n+1},(_,i)=>f(i/n))
const arc=(x,z)=>Math.sqrt(Math.max(0,.355**2-(x-z)**2))
const sill=x=>Math.max(.198,...axles.map(z=>Math.abs(x-z)>.355?0:.312+arc(x,z)))
const shoulder=x=>.881-.027*x-.027*Math.max(0,x-1)**2
const width=(x,y)=>.88-.043*Math.max(0,Math.abs(x)-1)**2
  -.081*Math.max(0,(Math.abs(x)-2.015)/.23)**2-.325*(y-.587)**2
const endRoll=x=>Math.max(0,(Math.abs(x)-2.03)/.214)**2
const skin=(x,y)=>width(x,y)-.018*Math.max(0,1-(shoulder(x)-y)/.053)**2
  -.022*Math.max(0,1-(y-.198)/.116)**2
const flankX=(x,y)=>x-Math.sign(x)*endRoll(x)*(.029+.063*((y-.57)/.46)**2)
function deck(x,s){
  const a=Math.abs(s),h=shoulder(x)
  const folds=.008*Math.min(1,10*(1-a))*Math.min(1,Math.abs(x))*Math.exp(-((a-.71)**2)/.014)
  return [flankX(x,h)+Math.sign(x)*.041*(1-a**4)*endRoll(x),
    h+.033*(1-a*a)+.024*(1-a**16)+folds-.028*endRoll(x),s*skin(x,h)]
}
function flank(x,f,s){
  const y=mix(sill(x),shoulder(x),f)
  return [flankX(x,y),y-.028*endRoll(x)*f**4,s*skin(x,y)]
}

// Sections share normals along a curve but keep separate edges at seams.
export function panels(){
  const layers=new Map()
  function patch(name,col,U,V,point,out,tex){
    if(!layers.has(name))layers.set(name,{p:[],c:[],uv:[],ix:[]})
    const {p,c,uv,ix}=layers.get(name),start=p.length/3,n=U.length
    const color=new T.Color(col)
    for(const [j,v] of V.entries())for(const [i,u] of U.entries()){
      const pos=point(u,v)
      p.push(...pos);c.push(...color)
      if(tex)uv.push(...tex(u,v))
      if(!j||!i)continue
      const d=start+j*n+i,a=d-n-1,b=a+1,e=d-1
      const front=typeof out==='boolean'?out:normalFaces(p,a,b,e,typeof out==='function'?out(...pos):out)
      // Radial sections converge at a single point. Skip the zero-area
      // triangles on their caps, particularly on small fittings.
      if(!coincident(p,a,b))ix.push(a,front?b:d,front?d:b)
      if(!coincident(p,e,d))ix.push(a,front?d:e,front?e:d)
    }
  }
  return {layers,patch}
}
function coincident(p,a,b){
  return p[3*a]===p[3*b]&&p[3*a+1]===p[3*b+1]&&p[3*a+2]===p[3*b+2]
}
function normalFaces(p,a,b,c,n){
  const A=new T.Vector3().fromArray(p,3*a)
  return new T.Vector3().fromArray(p,3*b).sub(A)
    .cross(new T.Vector3().fromArray(p,3*c).sub(A)).dot(new T.Vector3(...n))>=0
}

export function body(g,spec={}){
  // Keep outer panels clear of the wheel wells down to the rocker.
  const X=[-2.244,-2.216,-2.155,-2.06,-1.91]
  for(const z of axles){
    X.push(z-.405,z-.356,...line(spec.cab===false?12:20,t=>z-.354999*Math.cos(t*Math.PI)),z+.356,z+.405)
    if(z<0)X.push(-.82,-.56,-.3,0,.3,.61,.81)
  }
  X.push(1.942,2.06,2.155,2.216,2.244)
  // One continuous transverse loft keeps normals across the shoulder.
  // The closing panels use the same stations right down to the skirt.
  const F=[0,.063,.17,.38,.61,.8,.92,.968],D=[.36,.58,.71,.84,.939,.982,1]
  const A=[...D.map(v=>-v).reverse(),0,...D]
  const section=[...F.map(v=>v-2),...A,...F.map(v=>2-v).reverse()]
  g.patch('paint',0xffffff,X,section,(x,v)=>Math.abs(v)<=1?deck(x,v):flank(x,2-Math.abs(v),Math.sign(v)),false)
  for(const s of sides)g.patch('trim',black,X,[0,1],(x,t)=>{
    const p=flank(x,0,s)
    p[2]=mix(.575*s,p[2],t)
    return p
  },[0,-1,0])
  for(const s of sides)g.patch('paint',0xffffff,A,[...F,1],(a,f)=>{
    const x=s*2.244,[u,y,z]=flank(x,f,a)
    const q=deck(x,a)
    return [u+s*(1-a**4)*(.041+.017*Math.sin(f*Math.PI)),
      y+f**5*(q[1]-shoulder(x)+.028),z]
  },[s,0,0])
}

// Meridional sections describe both tyre beads, the shoulder, tread
// grooves and the slightly convex pressed hub. Axis along local Z.
export function wheels(g,spec={}){
  const privateCar=spec.cab===false
  const angles=line(privateCar?24:32,t=>tau*t)
  const profile=privateCar?[[.245,.632],[.305,.661],[R,.688],[R,.725],[.31,.729],[.31,.733],
    [R,.738],[R,.797],[.308,.832],[.285,.852]]:[[.245,.632],[.295,.641],[.313,.67],[R,.699],[R,.716],[.31,.718],
    [.31,.724],[R,.727],[R,.767],[.31,.77],[.31,.776],[R,.778],[R,.798],[.308,.832],[.285,.852]]
  for(const x of axles)for(const s of sides){
    const at=(a,r,z)=>[x+r*Math.cos(a),R+r*Math.sin(a),s*z]
    g.patch('rubber',0x232326,angles,profile,(a,[r,z])=>at(a,r,z),s>0)
    g.patch('wheels',0xffffff,angles,[[.285,.852],[.256,.858],[.218,.849],[.211,.862],
      [.203,.862],[.186,.848],[.103,.858],[.057,.871],[0,.873]],
      (a,[r,z])=>at(a,r,z),s>0,
      (a,[r])=>[.25+.245*r*Math.cos(a)/.285,.255+.239*r*Math.sin(a)/.285])
    // The dark liner is recessed into the opening behind the tyre.
    g.patch('trim',0x111315,line(21,a=>a*Math.PI),[0,.352],
      (a,r)=>at(a,r,.612),s<0)
    g.patch('trim',0x151619,line(21,a=>a*Math.PI),[.341,.355],(a,r)=>{
      const q=at(a,r,0)
      q[2]=s*(width(q[0],q[1])-.007)
      return q
    },s<0)
    // Pressed wheel lip rolls into the black liner, above the sidewall.
    const moulding=privateCar&&spec.wagon
    g.patch(moulding?'trim':'paint',moulding?0x313536:0xffffff,line(20,t=>Math.PI*t),
      [[.353,-.004],[.361,.008],[moulding?.406:.378,-.002]],(a,[r,z])=>{
      const q=at(a,r,0)
      q[2]=s*(skin(q[0],q[1])+z)
      return q
    },s<0)
  }
}

function part(g,name,color,x,y,z,w,h,l,r=.007){
  const a=w*.5,b=h*.5,c=l*.5
  r=Math.min(r,a*.8,b*.8,c*.8)
  // Four small bevels in the section retain a highlight at walking distance.
  const ring=[[a-r,c],[-a+r,c],[-a,c-r],[-a,-c+r],[-a+r,-c],[a-r,-c],[a,-c+r],[a,c-r],[a-r,c]]
  g.patch(name,color,ring,[-b,b],([i,j],v)=>[x+i,y+v,z+j],false)
  for(const s of sides)g.patch(name,color,ring,[0,1],([i,j],v)=>[x+i*v,y+s*b,z+j*v],s>0)
}
export function underside(g){
  part(g,'trim',0x161717,0,.242,0,4.36,.152,1.19)
  for(const s of sides){
    part(g,'trim',0x282827,0,.204,.741*s,1.927,.057,.195)
    for(const x of axles)part(g,'trim',0x212428,x-.378,.246,.737*s,.046,.264,.217)
  }
  g.patch('shadow',0xffffff,[-2.75,2.75],[-1.34,1.34],(x,z)=>[x,.0036,z],[0,1,0])
}

export const shadowSource=`
  varying vec2 at;
  void main(){
    vec2 dy=abs(at)-vec2(1.72,.48);
    float shade=1.-smoothstep(.055,.815,length(max(dy,0.)));
    vec2 hub=vec2((abs(at.x-.021)-1.346)*.82,abs(at.y)-.746);
    float contact=1.-smoothstep(.089,.305,length(hub));
    float occlusion=mix(.745*shade,.98,contact);
    gl_FragColor=vec4(.0015,.002,.003,occlusion);
    #include <colorspace_fragment>
  }
`

function frame({wagon,cab,hk}){
  const h=wagon?(cab?1.569:1.632):cab?1.464:1.398
  const back=wagon?-1.992:cab?-1.602:-2.019,tail=wagon?(cab?-1.728:-1.618):cab?-1.063:-.764
  const nose=cab?1.158:1.311,front=wagon?.486:cab?.54:.342
  const top=(x,z)=>h+.018-.035*((x-(front+tail)*.5)/(front-tail)*2)**2-.025*z*z
  const edge=(a,t)=>{
    const x=a>0?nose:back,tip=a>0?front:tail
    const y=shoulder(x),w=width(x,y)-.013
    return [mix(x,tip,t),mix(y-.009,top(tip,1),t),mix(w,.689,t)+.017*Math.sin(t*Math.PI)]
  }
  function pane(a,u,t){
    const [x,y,w]=edge(a,t),q=1-u*u
    return [x+a*(q*(.089-.052*t)+.044*t*(1-t)),y+.024*q,u*w]
  }
  const pillar=wagon?.617:cab?.54:.574
  return {top,edge,pane,h,front,tail,pillar,metal:cab&&hk?'silver':'paint'}
}
const span=line(14,t=>t*2-1)
export function roof(g,spec){
  const {top,front,tail,metal,pane}=frame(spec)
  const steps=line(10,t=>mix(tail,front,t))
  const crown=(x,v)=>[x,top(x,v)+.064-.026*v**6,v*.715]
  g.patch(metal,0xffffff,steps,span,crown,[0,1,0])
  for(const s of sides){
    const x0=s>0?front:tail
    const brow=(u,t)=>{
      const p=lerp(pane(s,u,1),crown(x0,u),t)
      p[0]+=s*.025*Math.sin(Math.PI*t)
      return p
    }
    const drip=(x,t,q)=>[x,top(x,q)-.029+t*.067,q*(.69+(t===.43?.033:t*.025))]
    g.patch(metal,0xffffff,span,[0,.4,1],brow,[s,1,0])
    g.patch(metal,0xffffff,steps,[0,.43,1],(x,t)=>drip(x,t,s),[0,0,s])
    // Return the rolled front/rear header into each side gutter.
    for(const q of sides)g.patch(metal,0xffffff,[0,1],[[0,0],[.4,.43],[1,1]],
      (u,[v,t])=>lerp(brow(q,v),drip(x0,t,q),u),[s,0,q])
    if(!spec.cab&&spec.wagon){
      // Roof rails rise clear of the gutter and return into the roof pads.
      g.patch('trim',0x8b969e,line(12),line(8,t=>t*tau),(t,a)=>{
        const x=mix(tail+.055,front-.031,t)
        const lift=.084*Math.min(1,7*t,7*(1-t))
        return [x,top(x,s*.852)+.057+lift+.021*Math.sin(a),s*(.61+.032*Math.cos(a))]
      },s>0)
    }
  }
  if(!spec.cab&&spec.wagon)g.patch('paint',0xffffff,span,
    [[.016,0],[-.143,.013],[-.174,.023],[-.168,.044],[0,.039]],(u,[x,h])=>
      [tail+x*(1-.24*u*u),top(tail,u)+.024+h-.014*u**6,.706*u],(x,y,z)=>[-1,y-top(tail,z/.706)-.046,0])
}

export function glass(g,spec){
  const {pane,edge,top,metal,pillar}=frame(spec)
  for(const s of sides){
    const window=(u,t)=>pane(s,u,t)
    const normal=[s,.65,0]
    // Map each pane independently for the edge frit and shaded upper band.
    // Tint is encoded by the material's linear vertex colour.
    g.patch('glass',s>0?0xb1c6c1:0x738788,span,[.061,.27,.58,.8,.941],window,normal,
      (u,t)=>[(u+1)/2,(t-.061)/.88])
    for(const tt of [[0,.061],[.941,1]])
      g.patch('trim',seal,span,tt,window,normal)
    for(const side of sides){
      // Curved side glass follows the taper of the pillars as it rises.
      const face=(f,t)=>{
        const a=edge(-1,t),b=edge(1,t)
        const [x,y,z]=lerp(a,b,f)
        const off=4*f*(1-f)
        return [x,y+off*.035*t,side*(z+.014*off)]
      }
      const v=side>0?1:-1
      if(s>0){
        const n=[0,0,v],W=line(6),S=line(10)
        g.patch('trim',seal,S,[0,.056],face,n)
        g.patch('trim',seal,S,[.937,1],face,n)
        const cargo=spec.wagon&&!spec.cab
        if(cargo)g.patch('trim',black,[.271,.305],W,face,n)
        const rear=cargo?[[.134,.271],[.305,pillar-.025]]:[[.134,pillar-.025]]
        for(const [l,r] of [...rear,[pillar+.025,.957]])
          g.patch('glass',l>pillar?0x99ada7:0x728989,line(5,t=>mix(l,r,t)),[.056,.24,.47,.7,.937],face,n,
            (u,t)=>[(u-l)/(r-l),(t-.056)/.881])
        g.patch('trim',black,[pillar-.025,pillar+.025],W,face,n)
        g.patch('trim',black,[.112,.134],W,face,n)
        // Rear quarter, gasket, and two A-post colour surfaces.
        g.patch(metal,0xffffff,[0,.051,.112],W,face,n)
        g.patch(metal,0xffffff,[.969,.985,1],W,face,n)
        g.patch('trim',seal,[.957,.969],W,face,n)
        g.patch('trim',chrome,S,[.008,.025],(u,t)=>{
          const p=face(u,t);p[2]+=.005*v;return p
        },n)
        g.patch('trim',seal,S,[0,1],(f,t)=>{
          const [x,y,z]=face(f,1)
          return [x,mix(y,top(x,1)+.01,t),z]
        },n)
      }
      g.patch('trim',black,[0,.031],line(5),(i,t)=>{
        const p=pane(s,side*(1-i),t);p[0]+=.002*s;return p
      },normal)
    }
  }
}

export function cockpit(g,spec){
  const {edge,h,tail,front,top}=frame(spec),x0=edge(-1,0)[0]
  // The shelf stops behind the rear seats. Leave the footwell dark and
  // open between the front and rear rows, with a separate headliner.
  part(g,'trim',0x272827,(x0-1.05)/2,.959,0,-1.05-x0,.097,1.478,.038)
  // Mask the continuous painted deck only within the cabin. Follow the
  // crown and both screen bases, including the longer fastback glass.
  const cross=[-.982,-.939,-.84,-.71,-.58,0,.58,.71,.84,.939,.982]
  g.patch('trim',0x15171a,line(7),cross,(f,u)=>{
    const x=mix(x0-.048*(1-u*u),edge(1,0)[0]+.048*(1-u*u),f)
    const p=deck(x,u)
    p[1]+=.008
    return p
  },[0,1,0])
  g.patch('trim',0x48494a,line(5,t=>mix(tail,front,t)),[-1,0,1],
    (x,z)=>[x,top(x,z)-.035+.019*z*z,z*.689],[0,-1,0])
  // Bow the dash from the centre stack to both A pillars.
  g.patch('trim',0x202326,line(16,t=>2*t-1),[[.688,.892],[.717,.974],[.78,1.007],[1.092,.942]],
    (v,[x,y])=>[x+.05*v*v,y-.033*v*v,v*.782],true)
  g.patch('trim',0x222325,line(14,t=>Math.PI*t),[[.66,1],[.792,1],[.98,.24]],
    (t,[x,r])=>[x,.982+.102*r*Math.sin(t),.367+.238*r*Math.cos(t)],false)
  part(g,'trim',0x12171a,.668,1.012,.367,.017,.082,.392)
  for(const side of sides){
    part(g,'trim',0x15171a,.702,.956,.094*side,.028,.056,.16)
    part(g,'trim',0x383939,front-.071,h-.059,.389*side,.13,.032,.421)
  }
  if(spec.cab){
    part(g,'trim',0x202228,.766,1.051,.014,.096,.102,.173)
    part(g,'trim',0x5c2823,.818,1.058,.014,.011,.049,.137)
  }
  for(const s of sides)for(const x of [-1.034,-.04]){
    const ht=h-(x<-.5?.24:.201)
    const seat=(y,a,b,color,w)=>g.patch('trim',color,line(spec.cab?14:10,t=>t*tau),[-1,-.76,.43,.89,1],
      (t,v)=>{
        const rad=Math.abs(v)===1?.18:v===.89?.81:1
        return [x-.025*v+Math.sin(t)*a*rad,y+v*b,s*.399+w*Math.cos(t)*rad]
      },true)
    seat(.984,.088,.168,0x282c2d,.246)
    for(const q of sides)part(g,'trim',0x626361,x,1.153+(ht-1.153)/2,.399*s+.076*q,.012,ht-1.115,.012)
    seat(ht-.043,.067,.094,spec.cab?0x79766d:0x373638,.139)
    seat(ht+.007,.068,.047,spec.cab?0x89857e:0x434343,.142)
  }
  g.patch('trim',black,line(22,t=>tau*t),line(6,t=>tau*t),(t,v)=>{
    const r=.163+.015*Math.sin(v)
    return [.558-.064*Math.cos(t)+.015*Math.cos(v),.981+r*Math.cos(t),.38+r*Math.sin(t)]
  },true)
  part(g,'trim',0x212228,.577,1.004,.38,.057,.077,.25)
  part(g,'trim',black,front-.047,h-.144,0,.04,.07,.237)
  part(g,'trim',0x586161,front-.069,h-.144,0,.009,.055,.212)
  part(g,'trim',black,front-.041,h-.078,0,.02,.085,.024)
}

// Rear combination lamps wrap farther than the headlamps. Both UVs begin
// at the outer amber indicator, even on the mirrored passenger side.
function endX(s,z){
  return s*(2.277-.017*z*z-.18*Math.max(0,(Math.abs(z)-.71)/.14)**3.1)
}
// Raised surrounds, recesses and badges share a rounded outline. Positive
// depth follows the exterior normal at either end of the car.
function relief(g,color,x,y,z,w,h,profile,power=.37){
  const sign=Math.sign(x),shape=a=>Math.sign(a)*Math.abs(a)**power
  g.patch('trim',color,line(20,t=>tau*t),profile,(t,[r,d])=>
    [x+sign*d,y+h*.5*r*shape(Math.sin(t)),z+w*.5*r*shape(Math.cos(t))],[sign,0,0])
}
export function lamps(g,spec={}){
  const sport=spec.cab===false&&!spec.wagon
  const crossover=spec.cab===false&&spec.wagon
  for(const s of sides){
    const y=s>0?.641:.753
    for(const side of sides){
      const at=(t,v)=>{
        const z=side*mix(.853,s>0?(sport?.292:.385):.331,t)
        const bulge=.012*(1-(2*v-1)**2)
        if(crossover)return [endX(s,z)+s*bulge,
          y+(s>0?.016+.023*(1-t)+(v-.5)*.117:-.028+(v-.5)*(.138+.131*(1-t))),z]
        if(sport){
          // Narrow swept lens, climbing outwards along the wing crease.
          const rise=s>0?.055:.071
          return [endX(s,z)+s*bulge,y+rise*(1-t)**2+(v-.5)*(.057+.051*t),z]
        }
        return [endX(s,z)+s*bulge,y+(v-.5)*(s>0?.171:.183)-.012*(1-t),z]
      }
      const n=(x,y,z)=>[s,0,.4*z]
      const rim=line(13,t=>t*1.046-.019),border=[-.053,1.054]
      function housing(t,v,f=0){
        const p=at(t,v)
        p[0]-=s*(.008+.057*f)
        p[2]-=side*.092*f
        return p
      }
      g.patch('trim',seal,rim,border,housing,n)
      // Close the back of the indicator where the lens wraps around the
      // fender. The inside edge overlaps the stamped body on both axles.
      g.patch('trim',seal,[0,1],border,(f,v)=>housing(rim[0],v,f),[-s,0,side])
      for(const v of border)g.patch('trim',seal,rim,[0,1],(t,f)=>housing(t,v,f),[0,v-.5,0])
      g.patch('optics',0xffffff,line(13),[0,.08,.54,.92,1],at,n,
        (t,v)=>[.009+.982*t,(s>0?.755:.505)+v*.24])
    }
    if(s===1){
      if(crossover){
        relief(g,0x191f23,2.244,.62,0,.789,.244,[[1,0],[.96,.04],[0,.034]],.41)
        relief(g,0xabb4b6,2.266,.62,0,.791,.245,[[1,0],[.97,.032],[.914,.039],[.88,.019]],.41)
        for(let i=-6;i<=6;i++)part(g,'trim',0x636b71,2.289,.623,i*.052,.021,.2-.00152*i*i,.012)
        relief(g,chrome,2.29,.626,0,.117,.068,[[1,0],[.88,.017],[0,.012]],.514)
        continue
      }
      if(sport){
        // A narrow upper slot, separate from the wide lower cooling duct.
        relief(g,black,2.234,.627,0,.642,.112,[[1,0],[.936,.054],[0,.048]],.31)
        relief(g,chrome,2.281,.631,0,.094,.061,[[1,0],[.831,.02],[.633,.012],[0,.006]],.81)
        for(const q of sides)g.patch('trim',0xd9dede,line(8),[0,.013],(t,d)=>{
          const z=q*mix(.306,.734,t)
          return [endX(s,z)+.015,.68+.032*t*t+d,z]
        },[1,0,0])
        continue
      }
      part(g,'trim',black,2.255,y,0,.051,.201,.79)
      g.patch('optics',0xf0f2f3,span,[0,1],(t,v)=>[2.286-.005*t*t,y+.176*(v-.5),.375*t],
        [1,0,0],(u,v)=>[.75+u*.237,.109+v*.266])
      relief(g,chrome,2.272,y,0,.812,.216,[[1,0],[.985,.018],[.943,.025],[.923,.01]],.186)
      for(const a of [-1,0,1])g.patch('trim',0x949a9d,span,[[0,0],[.005,.007],[.009,.001]],
        (t,[h,d])=>[2.289+d-.005*t*t,y+.05*a+h-.005,.374*t],[1,0,0])
      relief(g,chrome,2.294,y,0,.099,.078,[[1,0],[.873,.013],[.772,.009],[0,.008]],.82)
      relief(g,0x21303b,2.303,y,0,.069,.052,[[1,0],[0,.012]],.82)
    }
  }
}

export function valance(g,spec){
  for(const s of sides){
    const high=s>0?.531:.525
    const contour=[[-.836,1.787],[-.874,1.87],[-.86,2.042],[-.828,2.154],[-.76,2.269],[-.556,2.291],
      [0,2.31],[.556,2.291],[.76,2.269],[.828,2.154],[.86,2.042],[.874,1.87],[.836,1.787]]
    g.patch(spec.cab?'trim':'paint',spec.cab?0x252828:0xe4e4e4,contour,[0,.1,.38,.45,.8,1],([z,x],f)=>{
      const k=f===0?.971:f===1?.96:f===.38?.986:1
      return [(x-(1-k))*s,mix(high-.145,high,f),z*k]
    },(x,y,z)=>[s,0,z*1.5])
    // Tie the fog lamps and reflectors into the lower bumper and wing.
    const skirt=[[-.806,1.834],[-.839,2.034],[-.776,2.17],[-.711,2.243],[-.564,2.254],
      [0,2.252],[.564,2.254],[.711,2.243],[.776,2.17],[.839,2.034],[.806,1.834]]
    g.patch('paint',0xffffff,skirt,[[.203,-.072,.934],[.237,-.017,.981],[.302,0,1],[.38,.001,1],[.422,-.015,.984]],
      ([z,x],[y,d,k])=>[s*(x+d),y,z*k],(x,y,z)=>[s,0,z*1.5])
    if(spec.cab)g.patch('trim',0x686c6d,contour,[0,.011],([z,x],f)=>
      [s*(x+.002),high-.036+f,z*1.002],s<0)
    if(s>0){
      if(!spec.cab&&!spec.wagon){
        relief(g,black,2.221,.304,0,1.336,.179,[[1,0],[.95,.048],[.838,.059],[0,.052]],.324)
        g.patch('optics',0x82888b,span,[0,1],(t,v)=>[2.279-.005*t*t,.242+.122*v,t*(.588-.087*v)],
          [1,0,0],(t,v)=>[.75+t*.242,.061+.248*v])
        for(const q of sides)g.patch('trim',chrome,line(8),[-.008,.008],(t,d)=>
          [2.287-.106*t*t,.247+d+.147*t**4,q*(.351+.398*t)],[1,0,0])
        continue
      }
      relief(g,0x222627,2.235,.296,0,.98,.147,[[1,0],[.975,.035],[.898,.043],[.821,.026],[0,.026]])
      for(const h of [.278,.309])part(g,'trim',0x404449,2.265,h,0,.015,.009,.823)
      for(const q of sides){
        relief(g,seal,2.216,.297,q*.608,.212,.108,[[1,0],[.92,.043],[.8,.053],[0,.053]])
        relief(g,0xa6a498,2.269,.297,q*.608,.157,.069,[[1,0],[.829,.009],[0,.012]])
      }
    }else{
      // The rear apron curls under the exhaust and two inset reflectors.
      g.patch('trim',0x292b2b,span,[[.218,2.207],[.227,2.259],[.273,2.272],[.284,2.232]],
        (u,[y,x])=>[-x+.051*u**4,y+.024*u*u,.717*u],[-1,0,0])
      relief(g,0x888c8e,-2.245,.246,-.384,.132,.074,[[1,0],[.957,.049],[.771,.048]],.751)
      relief(g,0x121515,-2.284,.246,-.384,.113,.065,[[1,.008],[0,0]],.751)
      for(const q of sides){
        relief(g,0x303236,-2.224,.332,q*.609,.234,.068,[[1,0],[.919,.047],[0,.045]])
        relief(g,0xa52218,-2.271,.332,q*.609,.194,.044,[[1,0],[0,.004]])
      }
    }
  }
  const {pane}=frame(spec)
  // Trunk shut line follows both returns of the lid into the tail panel.
  for(const side of sides)g.patch('trim',seal,line(12,t=>mix(-2.244,pane(-1,side,0)[0],t)),[-.004,.004],(x,e)=>{
    const p=deck(x,side*(.84+e))
    p[1]+=.002
    return p
  },[0,1,0])
  g.patch('trim',seal,span,[-.004,.004],(t,e)=>[-2.231+.038*t**4,.865+e-.018*t*t,.565*t],[-1,0,0])
  // A shadowed, stamped licence pocket with a separate release and lock.
  relief(g,0x393838,-2.222,.674,0,.608,.216,[[1,0],[.979,.047],[.871,.053],[.761,.032],[0,.032]],.275)
  relief(g,chrome,-2.239,.801,0,.678,.037,[[1,0],[.905,.058],[0,.06]],.248)
  part(g,'trim',black,-2.28,.772,0,.036,.02,.174)
  relief(g,chrome,-2.24,.861,0,.081,.062,[[1,0],[.878,.021],[.608,.013],[0,.009]],.82)
  relief(g,black,-2.25,.861,0,.045,.033,[[1,0],[0,.004]],.82)
  // High-mounted stop lamp sits inside the glass, above the parcel shelf.
  const [bx,by]=pane(-1,0,.185)
  part(g,'trim',black,bx+.089,by,0,.116,.053,.307)
  part(g,'trim',0x961c14,bx+.029,by+.002,0,.015,.029,.269)
  for(let j=0;j<7;j++)g.patch('trim',0x574337,span,[-.0018,.0018],(u,e)=>{
    const p=pane(-1,u*.952,.227+.086*j+e)
    p[0]+=.003
    return p
  },[-1,1,0])
  for(const s of sides)g.patch('trim',0x242022,line(16,t=>1.119+t*1.125),[-.003,.003],(x,v)=>{
    const p=deck(x,s*(.84+v))
    p[1]+=.002
    return p
  },[0,1,0])
}

export function doors(g,spec){
  const {pane,edge,pillar}=frame(spec)
  const base=edge(-1,0)[0],length=edge(1,0)[0]-base
  const centre=base+pillar*length
  for(const s of sides){
    function strip(c,x,z,start,end,at){
      g.patch('trim',c,line(9,t=>mix(x,z,t)),[start,end],(a,y)=>[a,y,s*(skin(a,y)+at)], [0,0,s])
    }
    if(spec.cab||spec.wagon){
      if(spec.cab){
        strip(seal,-.993,1.017,.412,.481,.009)
        strip(0x888d8f,-.983,1.01,.472,.485,.012)
      }else{
        strip(0x272b2f,-.957,.992,.21,.316,.005)
        strip(0x929a9b,-.947,.98,.287,.304,.009)
      }
    }else{
      g.patch('paint',0xffffff,line(12,t=>mix(-.942,.998,t)),[[0,0],[.049,.019],[.104,.003]],(x,[h,d])=>{
        const y=.302+h-.049*x
        return [x,y,s*(skin(x,y)+d)]
      },[0,0,s])
    }
    if(spec.cab&&!spec.hk){
      strip(0x25405a,-.976,.998,.482,.502,.011)
      strip(0xd2a357,-.977,.998,.502,.516,.011)
    }
    strip(0x39393b,-.971,1.01,.234,.253,.006)
    for(const x of [-1.28,centre,1.017])g.patch('trim',0x242022,[-.0035,.0035],line(14),(e,t)=>{
      const a=x+e+(x< -1?.267*(1-t)**1.44:x>0?-.064*(1-t)**3:0)
      const y=mix(x< -1?.565:.232,shoulder(x),t)
      return [a,y,s*(skin(a,y)+.004)]
    },[0,0,s])
    for(const x of [-.966,centre+.163]){
      const y=shoulder(x)-.126
      const loop=line(16,t=>t*tau)
      // Rolled pocket with a separate arched grip on each door.
      g.patch('trim',seal,loop,[[1,.001],[.939,.008],[.846,.006],[0,.004]],(t,[r,d])=>{
        const u=x+.107*r*Math.cos(t),v=y+.036*r*Math.sin(t)
        return [u,v,s*(skin(u,v)+d)]
      },s>0)
      const grip=[[-1,0],[-.86,.022],[-.63,.028],[.62,.028],[.87,.024],[1,0]]
      g.patch('trim',chrome,grip,line(8,t=>tau*t),([a,d],t)=>{
        const u=x+.079*a,v=y+.005+.012*Math.sin(t)
        return [u,v,s*(skin(u,v)+.003+d+.009*Math.cos(t))]
      },s>0)
    }
    part(g,'trim',black,.872,.95,s*.848,.114,.054,.168)
    const shell=line(20,t=>t*tau)
    const soften=a=>Math.sign(a)*Math.abs(a)**.685
    const mirror=(t,r,x)=>{
      const z=r*soften(Math.sin(t)),v=r*soften(Math.cos(t))
      return [x-.023*z,1.011+.063*v+.009*z,s*(.932+.098*z)]
    }
    g.patch('trim',0x171d20,shell,[[.859,.782],[1,.801],[.996,.831]],
      (t,[r,x])=>mirror(t,r,x),s>0)
    g.patch('paint',0xffffff,shell,[[.996,.831],[.786,.874],[.421,.904],[0,.914]],
      (t,[r,x])=>mirror(t,r,x),s>0)
    g.patch('trim',0x97aebd,shell,[.859,.637,0],(t,r)=>mirror(t,r,.775+.007*r*r),s<0)
    part(g,'trim',0xd79846,1.674,.675,.86*s,.098,.035,.02)
    // Two blades laid along the lower edge of the curved windscreen.
    g.patch('trim',black,line(6,v=>.42*s-.357+.647*v),[.08,.109],(u,v)=>{
      const p=pane(1,u,v-.04*u);p[0]+=.012;return p
    },[1,1,0])
    g.patch('trim',0x34373a,line(6),[-.011,.011],(f,e)=>{
      const u=s*.42+.303*(1-f)
      const p=pane(1,u,mix(.036,.095-.04*u,f)+e)
      p[0]+=.018
      return p
    },[1,1,0])
  }
}

export function markings(g,spec){
  const {h}=frame(spec)
  for(const s of sides){
    // Three.js axis +Z faces the pedestrian. Left and right door
    // type must read normally from outside, not as mirrored lettering.
    const y=s>0?.427:.673
    const x=s>0?2.32:-2.277
    part(g,'trim',black,x-s*.014,y,0,.023,.151,.443)
    g.patch('plate',0xffffff,[0,1],[0,1],(u,v)=>[x,y+(v-.5)*.118,s*(.5-u)*.423],
      [s,0,0],(u,v)=>[(s>0?0:.5)+.005+.49*u,.5+(.05+.9*v)/24])
    if(!spec.cab)continue
    g.patch('label',0xffffff,line(6),line(8),(u,v)=>{
      const a=-.565+s*(u-.5)*.317,b=.64+(v-.5)*.27
      return [a,b,s*(width(a,b)+.004)]
    },[0,0,s],(u,v)=>[.5+.47*u,.029+.427*v])
    g.patch('label',0xffffff,[0,1],[0,1],(u,v)=>[-.275+s*.097,h+.16+.133*(v-.5),s*(.5-u)*.449],
      [s,0,0],(u,v)=>[.015+.444*u,.045+.135*v])
    g.patch('label',0xffffff,[0,1],[0,1],(u,v)=>[-.275+s*(u-.5)*.155,h+.16+.092*(v-.5),s*.251],
      [0,0,s],(u,v)=>[.025+.159*u,.214+.099*v])
  }
  if(spec.cab){
    part(g,'trim',seal,-.275,h+.081,0,.234,.032,.525)
    part(g,'trim',ivory,-.275,h+.16,0,.187,.142,.499,.017)
    if(spec.hk)g.patch('label',0xffffff,[0,1],[0,1],(u,v)=>[2.301,.638+.158*(v-.5),.226+.19*(.5-u)],
      [1,0,0],(u,v)=>[.215+.207*u,.232+.173*v])
  }
}

export function tagSheet(hk,canvas=document.createElement('canvas')){
  canvas.width=1024;canvas.height=2048
  const g=canvas.getContext('2d')
  g.textAlign='center';g.textBaseline='middle'
  function text(t,x,y,w,h,c){
    g.font='bold '+h+'px "Noto Sans CJK SC",Arial,sans-serif'
    if(!hk&&x>600){
      g.strokeStyle='#10283e';g.lineWidth=18;g.lineJoin='round'
      g.strokeText(t,x,y,w)
    }
    g.fillStyle=c;g.fillText(t,x,y,w)
  }
  // Invented registrations are local scenery, unrelated to actual cabs.
  for(let j=0;j<12;j++)for(let n=0;n<2;n++){
    const x=512*n,y=(11-j)*2048/24
    g.fillStyle=n&&hk?'#f4bf35':'#f5f2e7'
    g.fillRect(x,y,512,2048/24)
    const plate=hk?['SY','JV','KP','WD','GY','XR'][j%6]+'  '+(1856+719*j):
      '品川   '+(12+j)+' - '+(81-j*3)
    text(plate,x+256,y+43,479,77,hk?'#15141a':'#214439')
  }
  g.translate(0,2048);g.scale(1,-2)
  g.fillStyle='#fff5dc';g.fillRect(11,40,465,150)
  g.fillStyle='#fdf6dc';g.fillRect(20,213,177,119)
  g.fillStyle='#18705c';g.beginPath();g.arc(326,323,83,0,tau);g.fill()
  g.save();g.scale(1,-1)
  text('TAXI',243,-122,399,133,hk?'#bd131b':'#126482')
  text(hk?'的士':'空車',107,-275,159,79,hk?'#bd131b':'#15648a')
  text('4',325,-342,95,84,'white')
  text('SEATS',325,-281,122,31,'white')
  text(hk?'的士':'タクシー',748,-342,407,205,'white')
  text('TAXI',748,-151,394,183,'white')
  g.restore()
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return map
}

// A narrow canopy reflection on the clear coat is view-dependent. Let the
// environment contribute a wider lobe. Screens and upholstery are not paint.
export function finish(id,night,level,atlas,tags,spin){
  if(id==='shadow'||id==='beam')return new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexShader:`
      varying vec2 at;
      void main(){
        at=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,fragmentShader:id==='shadow'?shadowSource:`
        varying vec2 at;
        void main(){
          float dist=at.x-2.33;
          float center=abs(at.y)-.528;
          float pool=smoothstep(.08,1.71,dist)*(1.-smoothstep(1.51,5.71,dist));
          pool*=exp(-center*center/(.127+.134*dist));
          gl_FragColor=vec4(.885,.785,.544,.269*pool);
          #include <colorspace_fragment>
        }`})
  if(id==='plate'||id==='label'){
    const m=new T.MeshBasicMaterial({map:tags,alphaTest:.36,toneMapped:false,
      color:night?0xd4d6cd:0xf8f7f4})
    if(id==='plate')m.onBeforeCompile=s=>{
      s.vertexShader='attribute float tag;\n'+s.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nvMapUv.y+=tag/24.;')
    }
    return m
  }
  const coat=['silver','paint'].includes(id),glass=id==='glass'
  const dials=id==='optics'||id==='wheels',wheel=id==='wheels'||id==='rubber'
  const m=new T.MeshStandardMaterial({
    map:dials?atlas:null,vertexColors:true,
    roughness:coat?.244:dials?.331:wheel?.884:.508,
    metalness:coat?.19:dials?.312:.067,envMapIntensity:coat?(level===2?1.14:.78):.61
  })
  if(glass){
    m.transparent=true
    m.depthWrite=false
    m.opacity=.61
    m.roughness=.099
    m.metalness=.24
    m.envMapIntensity=level===2?.91:.59
  }
  m.customProgramCacheKey=()=>['street',id,night,level,!!spin].join('-')
  m.onBeforeCompile=s=>{
    if(wheel&&spin)rotateWheels(s,spin)
    let code=''
    if(wheel){
      // Deform after rotation, so the loaded footprint stays on the road.
      s.vertexShader='varying float tyreHeight;\n'+(s.vertexShader||'').replace('#include <project_vertex>',`
        transformed.y=max(0.,transformed.y-.009*(1.-smoothstep(.01,.074,transformed.y)));
        tyreHeight=transformed.y;
        #include <project_vertex>`)
      s.fragmentShader='varying float tyreHeight;\n'+s.fragmentShader
    }
    if(coat||glass){
      // Positions in terminal coordinates are stable through the airport's
      // yaw, including when the floor reflection camera draws a second time.
      const varying='varying vec3 deckPoint; varying vec2 deckAxis;\n'+(glass?'varying vec2 glazing;\n':'')
      s.vertexShader=varying+(s.vertexShader||'').replace('#include <project_vertex>',`
        ${glass?'glazing=uv;':''}
        deckPoint=(instanceMatrix*vec4(transformed,1.)).xyz;
        deckAxis=modelMatrix[0].xz;
        #include <project_vertex>`)
      s.fragmentShader=varying+s.fragmentShader
      // Project the actual three ceiling strips on each level. Soften by
      // projected pixel width and roughness to avoid flicker in long views.
      const [height,d1,d2,d3,pitch,half,edge]=[
        [3.623,10.93,28.8,40.8,8.075,1.66,52.0],
        [4.561,99.27,104.51,109.51,8.231,2.386,111.59],
        [5.395,97.75,101.675,105.998,8.0,4.0,107.64]
      ][level??1]
      code=`
        vec3 V=normalize(vViewPosition);
        vec3 R=normalize(reflect(-V,normal)*mat3(viewMatrix));
        R.xz=R.xz*mat2(deckAxis,vec2(-deckAxis.y,deckAxis.x));
        float fresnel=pow(1.-clamp(dot(V,normal),0.,1.),5.);
        vec2 hit=deckPoint.xz+R.xz*((${height}-deckPoint.y)/max(R.y,.085));
        vec3 gap=abs(vec3(${d1},${d2},${d3})+hit.y);
        float strip=min(gap.x,min(gap.y,gap.z));
        float blur=${coat?'.14':'.065'}+min(2.,fwidth(hit.y)*.6);
        float lamp=(1.-smoothstep(.02,.114+blur,strip))*.148/blur;
        ${level===2?'':`lamp*=1.-smoothstep(${half}-.31,${half}+.31,abs(mod(hit.x+${pitch/2},${pitch})-${pitch/2}));`}
        float ceiling=smoothstep(.09,.36,R.y)*smoothstep(-${edge.toFixed(2)}-.42,-${edge.toFixed(2)}+.42,hit.y);
        ceiling*=1.-smoothstep(52.,55.,abs(hit.x));
        float panels=(1.-smoothstep(.05,.37,abs(R.y-.07)))*${level?'1.':'.28'};
        vec3 scene=vec3(.42,.56,.69)*(${night?'.035':'.21'}*panels);
        scene+=ceiling*(vec3(.985,.879,.734)*lamp*${night?'.48':'.33'}+
          vec3(.76,.81,.85)*${night?'.045':'.125'});
      `
    }
    if(glass)code+=`
      vec2 margin=min(glazing,1.-glazing);
      float frit=1.-smoothstep(.004,.019,min(margin.x*1.88,margin.y));
      float band=smoothstep(.766,1.,glazing.y);
      float tint=1.-smoothstep(.14,.46,diffuseColor.r);
      vec3 laminate=vec3(.009,.017,.018)+outgoingLight*.071+scene*(.367+.49*fresnel);
      laminate*=mix(vec3(1.),vec3(.41,.59,.63),band);
      outgoingLight=mix(laminate,vec3(.006,.008,.009),frit);
      diffuseColor.a=clamp(.465+.239*tint+fresnel*.47+.235*band+.42*frit,.44,.97);
    `
    if(coat)code+=`
      float skirt=smoothstep(.18,.69,deckPoint.y);
      outgoingLight=(outgoingLight*.87+diffuseColor.rgb*${night?'.224':'.065'})*
        (.62+.38*skirt)* (1.-.13*ceiling)+scene*(.204+.71*fresnel);
    `
    if(dials)code+=`
      outgoingLight=outgoingLight*.63+diffuseColor.rgb*${id==='optics'?(night?'1.17':'.57'):'.34'};
    `
    else if(id==='trim'||id==='rubber')code+='outgoingLight=outgoingLight*.76+diffuseColor.rgb*.151;'
    if(wheel)code+=`
      outgoingLight*=(.23+.77*smoothstep(.008,.135,tyreHeight))*
        (1.-.52*smoothstep(.411,.623,tyreHeight));
    `
    if(id==='optics'&&night&&level)code+=`
      vec2 lens=vMapUv;
      float bright=smoothstep(.17,.29,lens.x)*step(.75,lens.y);
      float rearGlow=step(.504,lens.y)*(1.-step(.75,lens.y))*smoothstep(.18,.28,lens.x);
      outgoingLight+=vec3(1.,.918,.78)*bright*(.42+diffuseColor.g*2.97);
      outgoingLight+=vec3(.77,.022,.009)*rearGlow*diffuseColor.r;
    `
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',code+'\n#include <opaque_fragment>')
  }
  return m
}

function rotateWheels(s,spin){
  s.uniforms.turn=spin
  s.vertexShader='uniform float turn;\n'+s.vertexShader
    .replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      mat2 roll=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
      objectNormal.xy=roll*objectNormal.xy;`)
    .replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 axle=vec2(position.x>0.?1.367:-1.325,${R});
      transformed.xy=roll*(transformed.xy-axle)+axle;`)
}

export function prototype(spec,night=false){
  const g=panels()
  for(const draw of [body,wheels,underside,roof,glass,cockpit,lamps,valance,doors,markings])draw(g,spec)
  if(night&&spec.level)g.patch('beam',0xffffff,[2.33,8.04],[-2.18,2.18],(x,z)=>[x,.009,z],[0,1,0])
  return g.layers
}

// One instanced draw per finish and shape, including the wheels. Parked
// vehicles never upload their matrices a second time.
export function motorPool(root,vehicles,atlas,night,tags=tagSheet(vehicles[0].hk)){
  const level=vehicles[0].level,runs=new Map()
  for(const car of vehicles){
    const key=[car.cab,car.moving,car.wagon].join('/')
    if(!runs.has(key))runs.set(key,[])
    runs.get(key).push(car)
  }
  const pose=new T.Object3D(),updates=[]
  for(const cars of runs.values()){
    const first=cars[0],pieces=[],spin=first.moving?{value:0}:null
    for(const [id,{p,c,uv,ix}] of prototype(first,night)){
      const geom=new T.BufferGeometry()
      geom.setAttribute('position',new T.Float32BufferAttribute(p,3))
      geom.setAttribute('color',new T.Float32BufferAttribute(c,3))
      if(uv.length)geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      if(id==='plate')geom.setAttribute('tag',new T.InstancedBufferAttribute(
        Float32Array.from(cars,q=>(q.index+(q.level===2?6:0))%12),1))
      geom.setIndex(ix)
      geom.computeVertexNormals()
      const paint=finish(id,night,level,atlas,tags,spin)
      const mesh=new T.InstancedMesh(geom,paint,cars.length)
      mesh.name=(first.moving?'Traffic':first.cab?'Taxi':'Parking')+' '+id
      if(id==='paint')cars.forEach(({color},i)=>mesh.setColorAt(i,new T.Color(color)))
      mesh.receiveShadow=!paint.transparent&&!!paint.isMeshStandardMaterial
      mesh.castShadow=id==='paint'||id==='silver'
      if(id==='shadow')mesh.renderOrder=level?-2:1
      if(spin)mesh.frustumCulled=false
      root.add(mesh)
      pieces.push(mesh)
    }
    function update(t){
      cars.forEach((car,i)=>{
        const p=motion(car,t)
        pose.rotation.set(0,car.yaw,p.grade,'YXZ')
        pose.position.set(p.u,p.y,-car.d)
        pose.updateMatrix()
        if(spin)spin.value=p.roll%tau
        for(const mesh of pieces)mesh.setMatrixAt(i,pose.matrix)
      })
      for(const mesh of pieces)mesh.instanceMatrix.needsUpdate=true
    }
    update(0)
    if(spin)updates.push(update)
  }
  return t=>{for(const fn of updates)fn(t)}
}
