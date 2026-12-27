import * as T from 'three'

// The centre and both radius pairs were measured on the four atlas tiles.
// Sample only the tyre, cap and rim lip. The spoke openings are real holes.
const tiles=[
  [313,323,232,237,307,311], [938,317,221,225,305,311],
  [313,943,208,213,305,307], [939,941,228,230,307,308]
]
// A narrow strip wrapped in wheel coordinates avoids using another
// model's sidewall size. The two relief edges are lit separately.
let sealRubber
export function sealSidewall(){
  if(sealRubber)return sealRubber
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas')
  canvas.width=3072;canvas.height=160
  const c=canvas.getContext('2d')
  c.fillStyle='#808080';c.fillRect(0,0,3072,160)
  c.textAlign='center';c.textBaseline='middle'
  const mark=(str,x,y,size,span)=>{
    c.font='900 '+size+'px Arial,sans-serif'
    for(const [dx,dy,ink] of [[0,-2,'#e5e5e5'],[2,2,'#434343'],[0,0,'#606060']]){
      c.fillStyle=ink;c.fillText(str,x+dx,y+dy,span)
    }
  }
  mark('GitiControl P10',1536,76,49,514)
  mark('225/50 R18',2304,76,49,388)
  mark('Giti',768,84,72,285)
  mark('OUTSIDE',488,91,23,143)
  mark('RADIAL TUBELESS',1991,98,19,209)
  for(const a of [90,960,1851,2548]){
    const n=a===90?277:215
    for(let i=0;i<n;i+=3){
      c.fillStyle='#747474';c.fillRect(a+i,63,1,33)
    }
    c.fillStyle='#999999';c.fillRect(a,97,n,2)
  }
  const map=new T.CanvasTexture(canvas)
  map.anisotropy=8;map.wrapS=T.RepeatWrapping;map.needsUpdate=true
  sealRubber=map
  return map
}

export function wheelSpec(car,r){
  const style=car.id==='su7'||car.id==='seagull'||car.id==='g28'?0:car.id==='songplus'||car.id==='magotan'?2:car.suv?1:car.id==='golf'||car.id==='b17'?2:car.id==='sealdmi'?4:3
  const [x,y,a,b,u,v]=tiles[style===4?2:style]
  const inches=Number(/R\s*(\d+)/.exec(car.tyre)?.[1])||18
  const lip=Math.min(.825,Math.max(.62,(inches*.0127+(style===4?.0215:.011))/r))
  return {r,lip,style,
    centres:new T.Vector4(x/1254,1-y/1254,a/1254,b/1254),
    sidewall:new T.Vector4(u/1254,v/1254,r,lip)}
}
const rubber=6,black=7,sidewall=16,face=17,disk=18,spoke=19,edge=20,bore=21,caliper=22
// One draw call per wheel including the non-rotating caliper. Local X is
// the axle, +X is outboard. Offset and shoulder radii are fractions of
// tyre width and radius. The tread rests on the existing loaded plane.
export function roadWheel({r,lip,style},width){
  const positions=[],materials=[],indices=[]
  function vertex(x,rad,a,k){
    positions.push(width*x,r*rad*Math.cos(a),r*rad*Math.sin(a))
    return materials.push(k)-1
  }
  function join(a,b,c,d,k){
    // Triangles crossing material IDs would interpolate through the lamp
    // and plate shader branches on the fasteners. Split the edge instead.
    if(k!==undefined){
      const tag=i=>{
        if(materials[i]===k)return i
        positions.push(positions[i*3],positions[i*3+1],positions[i*3+2])
        return materials.push(k)-1
      }
      a=tag(a);b=tag(b);c=tag(c);d=tag(d)
    }
    indices.push(a,b,c,c,d,a)
  }
  function drum(k,path,n=48){
    let ring
    for(const [rad,x,finish=k] of path){
      const next=Array.from({length:n},(_,i)=>vertex(x,rad,2*i*Math.PI/n,finish))
      if(ring)for(let i=0;i<n;i++){
        const j=(i+1)%n
        join(ring[i],ring[j],next[j],next[i])
      }
      ring=next
    }
  }
  if(style===4){
    // Four circumferential drainage channels with a rounded contact crown.
    const rolling=[[lip,-.431],[.865,-.5],[.949,-.478],[.978,-.438],[.994,-.395],[.998,-.361]]
    for(const x of [-.254,-.087,.087,.254]){
      rolling.push([1,x-.025],[.997,x-.019],[.983,x-.014],[.983,x+.014],
        [.997,x+.019],[1,x+.025])
    }
    rolling.push([.998,.361],[.994,.395],[.983,.429],[.969,.447])
    drum(sidewall,rolling,72)
    drum(sidewall,[[.969,.447],[.944,.469],[.893,.493],[.867,.5],[.81,.493],
      [lip+.026,.477],[lip,.45]],72)
    drum(bore,[[lip,-.431],[lip-.017,-.404],[lip-.025,.43]])
    drum(face,[[lip,.452],[lip-.007,.466],[lip-.02,.462],[lip-.026,.44]],72)
    drum(disk,[[.014,.109],[lip*.646,.109],[lip*.67,.101],[lip*.67,.04],[.014,.04]],64)
    drum(disk,[[.01,.195],[lip*.353,.195],[lip*.372,.17],[lip*.372,.12]])
    drum(bore,[[.115,.113],[.181,.196],[lip*.357,.291],[lip*.342,.363]])
  }else{
    // Recess each groove between two contact ribs. Forty sectors hold
    // the rolling silhouette to about 1 mm, with finer cuts on the lip
    // and fewer segments on the small cap and recessed brake parts.
    const rolling=[[lip,-.431],[.865,-.50],[.956,-.474],[.989,-.418],[1,-.352]]
    for(const x of width<.21?[-.225,0,.225]:[-.254,-.087,.087,.254])
      rolling.push([1,x-.032],[.982,x,black],[1,x+.032])
    rolling.push([1,.352],[.989,.418],[.972,.447])
    drum(rubber,rolling,40)
    drum(sidewall,[[.972,.447],[.938,.48],[.874,.5],[lip+.03,.479],[lip,.452]],40)
    drum(black,[[lip,-.431],[lip-.03,-.425],[lip-.046,.425]],24)
    drum(face,[[lip,.447],[lip-.013,.464],[lip-.029,.463],[lip-.046,.431],[lip-.051,.393]])
    drum(disk,[[.015,.134],[lip*.75,.134],[lip*.775,.127],[lip*.775,.070],[.015,.07]],36)
    drum(bore,[[.12,.122],[.17,.203],[lip*.339,.303],[lip*.33,.382]],24)
  }
  if(style===4){
    // 2023 18-inch DM-i wheels: machined fork around a recessed graphite
    // blade, a tapered aperture at the root and five countersunk nuts.
    drum(bore,[[lip*.35,.348],[lip*.33,.374],[lip*.15,.401]])
    drum(edge,[[lip*.149,.416],[lip*.139,.435],[lip*.132,.436],[lip*.128,.43]])
    drum(bore,[[lip*.131,.43],[.001,.433]])
    // The cap inscription lies just forward of its circular boss.
    const mark=[ // open 'B', central 'Y' and unclosed vertical edge on the 'D'
      [[-83,13],[-44,13],[-40,10],[-39,4],[-42,0],[-83,0]],
      [[-42,0],[-39,-4],[-39,-9],[-43,-13],[-83,-13]],
      [[-24,13],[-24,3],[-20,0],[20,0],[24,3],[24,13]],
      [[0,0],[0,-13]],[[39,13],[75,13],[82,9],[83,-8],[76,-13],[39,-13]]
    ]
    for(const path of mark){
      let last
      for(let j=0;j<path.length;j++){
        const [u,v]=path[j],[a,b]=path[Math.max(0,j-1)],[c,d]=path[Math.min(path.length-1,j+1)]
        const t=Math.atan2(d-b,c-a)
        const next=[-1,1].map(side=>{
          const x=u-side*3.7*Math.sin(t),y=v+side*3.7*Math.cos(t)
          return vertex(.435,lip*.00126*Math.hypot(x,y),Math.atan2(x,y),edge)
        })
        if(last)join(...last,next[1],next[0])
        last=next
      }
    }
    for(let i=0;i<5;i++){
      const centre=(i+.25)*Math.PI*.4
      const nutAngle=centre+Math.PI*.2
      const bolt=(rad,x,k,n,prior)=>{
        const ring=Array.from({length:n},(_,j)=>{
          const a=2*Math.PI*j/n,dx=.247+rad*Math.cos(a),dy=rad*Math.sin(a)
          return vertex(x,lip*Math.hypot(dx,dy),nutAngle+Math.atan2(dy,dx),k)
        })
        if(prior)for(let j=0;j<n;j++){
          const m=(j+1)%n
          join(prior[j],prior[m],ring[m],ring[j],k)
        }
        return ring
      }
      let hole
      for(const [radius,x,k] of [[.093,.386,bore],[.084,.419,bore],[.076,.422,bore],[.069,.418,black],[.066,.394,black]])
        hole=bolt(radius,x,k,14,hole)
      let hex
      for(const [radius,x,k] of [[.061,.392,bore],[.059,.431,bore],[.047,.444,disk],[.001,.444,disk]])
        hex=bolt(radius,x,k,6,hex)
      for(const hand of [-1,0,1]){
        // The 2023 18-inch wheel has five dark cast Ys with a diamond-cut
        // land, not a polished triangle covering the whole load-bearing
        // web. The root land is narrower than that web; the outer tips
        // keep their original silhouette. Angles below are half-widths.
        const sections=hand?[
          [.151,.425,.137,.165,.136],[.174,.428,.133,.165,.132],
          [.19,.436,.15,.154,.111],[.261,.446,.196,.147,.090],
          [.318,.453,.223,.154,.077],[.33,.454,.222,.158,.080],
          [.335,.454,.166,.199,.113],[.364,.457,.173,.202,.116],
          [.382,.457,.202,.187,.109],[.411,.458,.239,.166,.082],
          [.448,.46,.272,.142,.067],[.509,.461,.317,.109,.049],
          [.669,.459,.378,.086,.029],[.842,.455,.417,.068,.022],[.977,.441,.451,.061,.015]
        ]:[
          [.344,.396,0,.141,.024],[.431,.391,0,.106,.028],
          [.682,.403,0,.062,.019],[.737,.415,0,.06,.017],[.754,.438,0,.057,.014],
          [.978,.447,0,.052,.016]
        ]
        let prev
        for(const [rad,x,angle,q,t] of sections){
          const pt=(dy,dx,k)=>vertex(x+dx,lip*rad,centre+hand*angle+dy,k)
          const metal=hand||rad>.738?spoke:bore
          const row=[pt(-q*1.08,-.147,bore),pt(-q,-.022,bore),pt(-t-.004,-.009,bore),
            pt(-t,.001,metal),pt(0,.002,metal),pt(t,.001,metal),pt(t+.004,-.009,bore),
            pt(q,-.022,bore),pt(q*1.08,-.147,bore)]
          if(prev)for(let j=0;j<row.length;j++){
            const m=(j+1)%row.length
            join(prev[j],prev[m],row[m],row[j],(j===3||j===4)?metal:bore)
          }
          prev=row
        }
      }
    }
  }else{
    drum(face,[[lip*.33,.382],[lip*.301,.403],[lip*.14,.413],[lip*.113,.42],[.001,.421]],32)
    // Bevelled vanes from the hub flange to the rim. Each section is a
    // curve along its spoke rather than a radial decal.
    const count=[5,6,10,10][style],split=style===0||style===3
    for(let i=0;i<count;i++)for(const hand of split?[-1,1]:[0]){
      const a=(i+.25)*2*Math.PI/count
      const sweep=style===1?.32:style===0?.15:style===2?.023:.09
      const apex=style===1?.263:style===2?.094:style===0?.059:.037
      const path=[
        [.27,.380,.141,split?hand*.071:0],
        [.43,.395,style===1?.228:split?.059:.132,hand*(style===0?.039:.081)],
        [.68,.454,apex,hand*(style===0?.134:.112)+sweep*.43],
        [.952,.433,apex*1.14,hand*(style===0?.295:.142)+sweep]
      ]
      let last
      for(const [f,x,q,da] of path){
        const p=(d,z,k)=>vertex(x+z,lip*f,a+da+d*q,k)
        const ring=[p(-1.17,-.116,bore),p(-1,-.017,edge),p(-.83,0,edge),
          p(.82,0,spoke),p(1,-.017,edge),p(1.13,-.116,bore)]
        if(last)for(let j=0;j<ring.length;j++){
          const n=(j+1)%ring.length
          join(last[j],last[n],ring[n],ring[j])
        }
        last=ring
      }
    }
  }
  // Rounded fixed calliper over the trailing sector of the rotor.
  let last
  if(style===4){
    // Cast slider on the forward side. The relief, raised end caps and
    // guide pins share surface 22 so their carrier can cancel wheel spin.
    for(let i=0;i<=32;i++){
      const t=i/16-1,a=-1.535+.426*t
      const q=Math.sqrt(1-.954*Math.pow(Math.abs(t),7))
      const d=.014*Math.cos(4*t)+.028*Math.exp(-(((Math.abs(t)-.69)/.123)**2))
      const next=[[.014,-.171],[.191,-.171],[.229,-.158],[.24+d,-.12],[.24+d,-.09],
        [.218,-.073],[.198,-.068],[.198,.046],[.224,.051],[.24+d,.074],
        [.234+d,.11],[.215,.129],[.186,.139],[.052,.139],[.024,.094],[.014,-.171]]
        .map(([x,r])=>vertex(x,(.654+r*q)*lip,a,caliper))
      if(last)for(let j=1;j<next.length;j++)join(last[j-1],last[j],next[j],next[j-1])
      last=next
    }
    for(const hand of [-1,1])for(const pin of [0,1]){
      let prev
      for(const [x,r] of [[.202,.044],[.246,.043],[.258,.034],[.257,.026],[.272,.026],[.272,.0001]]){
        const row=Array.from({length:15},(_,i)=>{
          const b=i*Math.PI/7,y=hand*.161+r*Math.cos(b),z=.63+pin*.09+r*Math.sin(b)
          return vertex(x,lip*Math.hypot(y,z),Math.atan2(-z,y),caliper)
        })
        if(prev)for(let j=1;j<row.length;j++)join(prev[j-1],prev[j],row[j],row[j-1])
        prev=row
      }
    }
  }else for(let i=0;i<=12;i++){
    const a=1.56+(i-6)*.077
    const round=Math.sqrt(1-Math.min(1,Math.abs(i-6)/6)**7)
    const next=[[.66-.12*round,.118],[.66-.12*round,.192],[.66-.088*round,.236],
      [.66+.116*round,.231],[.66+.16*round,.192],[.66+.16*round,.026]]
      .map(([y,x])=>vertex(x,y*lip,a,caliper))
    if(last)for(let j=1;j<next.length;j++)join(last[j-1],last[j],next[j],next[j-1])
    last=next
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('surface',new T.Float32BufferAttribute(materials,1))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export const wheelFinish=`
uniform vec4 alloyCentre,tyreSize;
uniform float style;
uniform sampler2D alloy;
vec3 badge(vec2 st){
  return texture2D(alloy,alloyCentre.xy+alloyCentre.zw*st).rgb;
}
void wheelSurface(float k,vec3 v,inout vec3 base,inout float gloss,inout float rough,inout float L){
  vec2 uv=vec2(-v.z,v.y)/tyreSize.z;
  float a=length(uv),r=tyreSize.w;
  vec2 axis=uv/max(.001,a);
  float spin=atan(axis.x,axis.y)*.159155;
  if(k<16.5){
    float t=clamp((a-r)/(1.-r),0.,1.);
    #ifdef SEAL_LAMPS
    float side=step(.1004,v.x)*(1.-smoothstep(.962,.975,a));
    float mark=texture2D(alloy,vec2(spin+.5,t)).r;
    float ribs=cos((a-r)*850.)*(1.-smoothstep(.078,.142,a-r));
    float bead=band(a-r-.029,.005,.002)+band(a-r-.049,.0015,.0015);
    float rimShade=smoothstep(.018,.11,a-r);
    float grit=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
    float ridge=band(a-r-.057,.0012,.002)+band(t-.596,.003,.004)+band(t-.923,.009,.007);
    float compound=.061+.019*rimShade+.256*(mark-.5)+.009*ribs-.022*bead+.031*ridge;
    compound+=.025*smoothstep(.91,.966,a)+grit*.017;
    float x=abs(v.x);
    float channel=band(x-.057,.004,.0014)+band(x-.0196,.004,.0014);
    float lateral=fract(spin*72.+3.4*v.x+4.6*abs(v.x)*step(0.,v.x));
    float siping=band(lateral-.5,.034,.054)*smoothstep(.024,.072,x);
    float shoulder=band(fract(101.*spin)-.5,.032,.076)*smoothstep(.08,.106,x);
    float roll=(.091+.026*grit)*mix(1.,.195,min(1.,channel+.85*siping+shoulder));
    base=vec3(.976,.953,.931)*mix(roll,compound,side);
    L=.497+.695*L+.126*axis.y;
    gloss=.052;rough=.442;
    #else
    vec2 px=alloyCentre.xy+axis*mix(alloyCentre.zw,tyreSize.xy,.058+.89*t);
    vec3 rubber=texture2D(alloy,px).rgb;
    base=vec3(.008,.009,.011)+rubber*.73;
    rough=.56;gloss=.027;
    #endif
  }else if(k<17.5){
    base=style==4.?vec3(.606,.62,.638):.031+badge(axis*min(.997,a/r))*.87;
    gloss=.48;rough=.056;
  }else if(k<18.5){
    float track=.117*smoothstep(.21,.52,a/r)+.019*sin(a*1336.);
    float holes=length(fract(vec2(spin*31.,a/r*17.+.5*sin(spin*194.78)))-.5);
    base=vec3(.036+track)*(.24+.68*smoothstep(.063,.229,holes));
    gloss=.144;rough=.28;L*=.71;
    if(style==4.){
      float rotor=smoothstep(.372,.406,a/r)*(1.-smoothstep(.625,.668,a/r));
      float bevel=band(a/r-.392,.012,.01);
      float d=a/r;
      float detail=1.-smoothstep(.003,.013,fwidth(d));
      float score=.034*cos(468.*d)+.036*cos(606.*d)+.021*sin(1094.*d)*detail;
      float rub=.063*cos(132.*d)+.037*sin(247.*d);
      float patina=.036+smoothstep(.38,.646,d)*.17;
      float metal=.085+rotor*(.32+score+rub+.145*axis.y)+.16*bevel;
      float shadow=.39+.61*smoothstep(.07,.40,abs(fract(spin*5.+.25)-.5));
      base=mix(vec3(1.,.966,.932),vec3(.91,.758,.629),patina)*max(.031,metal)*shadow;
      L=.378+.671*L;gloss=.156;rough=.241;
      if(a<.32*r){
        float boltFace=step(.097,v.x);
        base=mix(vec3(.024,.025,.031),vec3(.452,.46,.481),boltFace);
        gloss=.15+.473*boltFace;rough=.129;
      }
    }
  }else if(k<21.5){
    vec3 finish=style<1.5?vec3(.134,.143,.154):vec3(.317,.334,.351);
    base=k<19.5?finish:k<20.5?mix(finish,vec3(.53),.59):vec3(.024,.027,.030);
    gloss=k<20.5?.49:.084;rough=.082;
    if(style==4.){
      if(k<19.5){
        // Satin machined aluminium still reflects the environment but
        // doesn't read as an evenly lit white insert in the side view.
        base=vec3(.621,.637,.653);gloss=.63;rough=.112;L=.48+.62*L;
      }else{
        base=k<20.5?vec3(.836,.842,.86):vec3(.008,.009,.013);
        gloss=k<20.5?.76:.136;L=k<20.5?.626+.387*L:L+.184;rough=.064;
      }
    }
  }else{
    base=lampFamily==1.?vec3(.53,.025,.013):vec3(.108,.11,.124);
    if(style==4.){
      float relief=smoothstep(.589,.669,a/r)*(1.-smoothstep(.744,.81,a/r));
      float rim=smoothstep(.216,.247,v.x/.225);
      float gap=(1.-smoothstep(.058,.106,abs(axis.y)))*relief;
      float pin=smoothstep(.257,.267,v.x/.225);
      float granule=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
      base=vec3(.538,.528,.505)*(.34+.391*rim+.345*relief-.159*gap-.42*pin+.107*granule);
      L=.266+.953*L;
    }
    gloss=.12;rough=.18;
  }
  L*=.71+.25*smoothstep(.035,.32,a);
}`
