// UVs are measured on the two 1254-square source sheets, from the top left.
// The body and lenses share one draw, including at night and in mirrors.
import {cabinSkin,hardware,cowl,door,flap,underbody,chassisUV,serviceBay} from '../scenes/highway/highway-freight.js'
const paint=1,glass=2,left=5,right=6,plate=7,chrome=8
const white=0xbdbcb9,ink=0x15191b,seal=0x090c0f,metal=0x888d8d,amber=0xdf8823
const sides=[-1,1]
export const deflector=22,coachPanel=23,lorryPanel=24,railFace=25,coachWindow=26,frontPlate=27
// Slide the driver's pair aft on their carrier to clear the left A-post.
export const truckMirrorOffset=.135
const uv=(x,y)=>[x/1254,1-y/1254]
const rect=(x,y,X,Y)=>[...uv(x,y),...uv(X,y),...uv(X,Y),...uv(x,Y)]
const curve=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const face=(m,k,points,map)=>m.quad(0xffffff,k,...points,map)

export const coachOptics=`
  if(part==${deflector}.){
    vec2 q=decalUV;
    vec3 grain=panelColor(vec2(1.,2.),vec2(.221+.096*q.x,.573+.071*q.y));
    float edge=smoothstep(.0,.14,q.y)*smoothstep(.0,.17,1.-q.x);
    diffuseColor.rgb=truckPaint*(.62+grain.r*.49+.17*edge);
    metalnessFactor=.21;roughnessFactor=.39;
  }
  if(part>=${coachPanel}.&&part<=${coachWindow}.){
    bool bus=part==${coachPanel}.||part==${coachWindow}.;
    vec3 scan=panelColor(vec2(bus?0.:1.,2.),decalUV);
    vec2 px=vec2(decalUV.x,1.-decalUV.y)*1254.;
    vec3 V=normalize(vViewPosition);
    vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
    float rim=pow(max(0.,1.-abs(dot(V,normal))),3.);
    bool running=state.z<64.;
    float ruby=smoothstep(.038,.18,scan.r-max(scan.g,scan.b));
    float lens=0.,brake=0.,signal=0.,direction=0.;
    if(bus){
      if(px.y>727.&&px.y<925.){
        float ribbon=smoothstep(.021,.103,scan.r-scan.g);
        scan=mix(scan,truckPaint*(.67+scan.r*2.9),ribbon);
      }
      if(px.y<680.&&px.x<640.){
        // Measure the circular projectors, not the surrounding white
        // paint or the chrome reflector between the two lenses.
        vec2 q=vec2(abs(px.x-333.5),px.y);
        direction=sign(333.5-px.x);
        lens=1.-smoothstep(9.,17.,distance(q,vec2(216.5,531.)));
        signal=1.-smoothstep(.62,1.,length((q-vec2(247.,503.))/vec2(16.,9.)));
      }else if(px.y<680.){
        float wing=abs(px.x-955.);
        direction=sign(px.x-955.);
        if(wing>226.&&px.y>310.&&px.y<555.){
          // The amber reflector is a diagonal insert bounded by a
          // dark perimeter. Preserve the red lens above and below it.
          vec2 led=vec2((wing-256.)/14.,(px.y-421.+.51*(wing-256.))/10.);
          signal=1.-smoothstep(.66,1.,max(abs(led.x),abs(led.y)));
          brake=ruby*(1.-signal);
        }
        if(px.y<46.&&abs(px.x-955.)<81.)brake=ruby;
      }
    }else if(px.x>635.&&px.y>465.&&px.y<515.){
      // The plate and the black lamp housings are on the same scan line.
      float band=1.-smoothstep(16.,20.,abs(px.y-491.));
      float wing=abs(px.x-941.);
      direction=sign(px.x-941.);
      signal=band*(1.-smoothstep(12.,16.,abs(wing-261.)));
      brake=band*ruby*(1.-smoothstep(30.,34.,abs(wing-210.)));
    }else if(px.x<624.&&px.y>1045.&&px.y<1141.&&abs(px.x-313.)>185.){
      direction=sign(313.-px.x);
      vec2 q=vec2(abs(px.x-313.),px.y);
      lens=1.-smoothstep(10.,20.,distance(q,vec2(255.,1088.)));
      signal=1.-smoothstep(.76,1.,length((q-vec2(297.,1075.))/vec2(8.,23.)));
    }
    float alloy=smoothstep(.17,.48,min(scan.r,min(scan.g,scan.b)));
    diffuseColor.rgb=scan*(bus?.736:.78);
    metalnessFactor=bus?.17:.22+.22*alloy;
    roughnessFactor=part==${railFace}.?.55:(bus?.328:.424);
    if(part==${coachWindow}.){
      diffuseColor.rgb=scan*.405;
      metalnessFactor=.41;roughnessFactor=.172;
    }
    vec3 skyLight=texture2D(roadSky,atmosphereUV(R,roadRotation),1.7).rgb;
    float horizon=smoothstep(.05,.24,R.y+.047*sin(R.z*31.));
    float shine=part==${coachWindow}.?.083+.31*rim:.008+.077*rim;
    #ifdef JOURNEY_LIGHT
      shine*=vehicleExposure;
    #endif
    totalEmissiveRadiance+=mix(vec3(.02,.032,.029),skyLight,horizon)*shine;
    if(running){
      float beam=.35;
      #ifdef JOURNEY_LIGHT
        beam+=1.32*(1.-smoothstep(.46,.78,vehicleExposure));
      #endif
      if(state.w>1.)beam=state.w-2.;
      totalEmissiveRadiance+=vec3(.91,.935,1.)*lens*beam;
      totalEmissiveRadiance+=vec3(1.,.009,.002)*brake*(.067+1.13*state.y);
      if(state.x*direction>.5||state.x>2.)totalEmissiveRadiance+=vec3(1.64,.314,.009)*signal;
    }
  }
`

function ribbon(m,col,k,a,b){
  for(let i=1;i<a.length;i++)m.quad(col,k,a[i-1],a[i],b[i],b[i-1])
}
function parallel(m,col,k,a,b,x,y,z){
  const move=([u,v,w])=>[u+x,v+y,w+z]
  m.quad(col,k,a,b,move(b),move(a))
}

function steeringWheel(m,x,y,z){
  const rim=(w,h,depth)=>curve(20,u=>{
    const a=u*Math.PI*2
    return [x+w*Math.cos(a),y+h*Math.sin(a),z+depth*Math.sin(a)]
  })
  ribbon(m,ink,0,rim(.211,.103,.183),rim(.18,.088,.156))
  m.box(ink,x,y,z,.377,.034,.072)
  m.box(ink,x,y-.028,z-.036,.122,.088,.16)
}

function seat(m,x,y,z,driver){
  const {box}=m
  const col=driver?0x1c2023:0x202a34
  // Rounded shoulders, a reclined cushion and cloth antimacassar.
  // The dark piping and fabric meet along the same curved section.
  const strip=(level,w,z0,d)=>[[-w*.78,-d],[-w,-d*.49],[-w,d*.54],
    [-w*.78,d],[w*.78,d],[w,d*.54],[w,-d*.49],[w*.78,-d],[-w*.78,-d]]
    .map(([u,v])=>[x+u,y+level,z+z0+v])
  let a=strip(-.57,.187,-.121,.086)
  for(const [h,w,d,r,c] of [[-.106,.212,-.011,.089,col],[.044,.18,.016,.076,col],
    [.106,.154,.024,.072,driver?col:0x6d777a],[.152,.125,.027,.008,driver?col:0x899397]]){
    const b=strip(h,w,d,r)
    ribbon(m,c,0,a,b)
    a=b
  }
  m.quad(col,0,a[0],a[3],a[4],a[7])
  if(driver)box(col,x,y-.584,z-.19,.411,.11,.45)
  else if(z< -3.6){
    box(col,x,y-.576,z-.268,.417,.133,.443)
    box(ink,x,1.841,z-.23,.196,.325,.201)
    box(0x454546,x,1.928,z-.481,.427,.436,.025)
  }
}

function interior(m){
  const {box}=m
  if(!m.driving)box(ink,0,1.647,.24,2.38,.09,11.06)
  box(ink,0,3.32,0,2.27,.07,10.52)
  if(!m.driving)box(0x323738,0,1.363,-5.328,2.12,.35,.47)
  seat(m,-.594,2.069,-4.819,true)
  if(!m.driving)steeringWheel(m,-.594,1.81,-5.367)
  for(const s of sides){
    box(0x373d40,s*.939,3.092,.32,.49,.14,10.2)
    box(0xb8aa88,s*.684,3.022,.32,.028,.014,10.12)
    for(let i=0;i<12;i++){
      if(i===6&&s>0)continue
      const z=-4.12+i*.853+(m.driving&&!i?.169:0)
      for(const x of [.921,.474])seat(m,s*x,2.625,z)
      if(i)box(0x202a34,s*.699,1.906,-4.29+i*.853,.872,.448,.328)
    }
    // Pleated returns between the deeply tinted window panels.
    for(let i=0;i<7;i++)for(let j=0;j<4;j++){
      const z=-4.438+1.396*i+j*.039
      box(j%2?0x8e8780:0x514e4b,s*(1.181-(j%2)*.023),2.68,z,.041,1.12,.043)
    }
  }
}

const flankWidth=y=>1.274-.022*Math.max(0,1.3-y)-.035*Math.max(0,y-1.45)-.427*Math.max(0,y-3.31)
function coachEnds(m,windows,detail){
  const pane=windows||m,n=detail===2?22:detail?14:8
  // Height, half-width, longitudinal station, image row, half-width
  // in the atlas, wrap at the corners. The fascia rolls into the walls.
  const nose=[
    [.355,1.167,-5.889,658,267,.087],[.446,1.216,-5.95,641,271,.095],
    [.636,1.238,-5.962,596,274,.112],[.697,1.247,-5.937,571,274,.118],
    [.742,1.251,-5.955,560,274,.12],[1.02,1.265,-5.983,489,274,.134],
    [1.191,1.267,-5.996,465,274,.158],[1.48,1.265,-5.989,398,273,.173],
    [1.794,1.257,-5.953,342,271,.184],[2.555,1.244,-5.856,199,264,.198],
    [3.126,1.224,-5.683,68,242,.206],[3.303,1.191,-5.562,42,234,.205],
    [3.436,1.145,-5.482,19,227,.213],[3.519,1.063,-5.361,9,210,.18]]
  const rear=[
    [.355,1.167,5.896,653,275,.095],[.445,1.223,5.977,636,279,.133],
    [.799,1.25,5.985,563,281,.15],[.842,1.253,5.939,556,281,.13],
    [.894,1.258,5.96,545,281,.137],[1.173,1.265,5.979,479,281,.156],
    [1.335,1.267,5.969,446,281,.155],[1.786,1.269,5.968,356,281,.158],
    [2.098,1.263,5.965,288,281,.167],[2.412,1.255,5.946,223,279,.177],
    [3.236,1.216,5.849,55,264,.186],[3.413,1.178,5.766,24,249,.199],
    [3.513,1.059,5.653,18,220,.16]]
  for(const rows of [nose,rear]){
    const front=rows===nose,sign=front?-1:1,mid=front?333:952
    const wall=front?-5.28:5.379
    const row=(r,u)=>[r[1]*u,r[0],r[2]-sign*r[5]*(.38*u*u+.62*u**10)]
    const tex=(r,u)=>uv(mid+sign*r[4]*u,r[3])
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i]
      const clear=front?i===9||i===10:i===10
      for(let j=1;j<=n;j++){
        const u=Math.sin((.5-(j-1)/n)*Math.PI),v=Math.sin((.5-j/n)*Math.PI)
        const xyz=[row(a,u),row(a,v),row(b,v),row(b,u)]
        const window=clear&&(front||Math.abs((u+v)/2)<=.858)
        face(window?pane:m,window?coachWindow:coachPanel,xyz,[...tex(a,u),...tex(a,v),...tex(b,v),...tex(b,u)])
      }
      for(const s of sides){
        const end=r=>[s*flankWidth(r[0]),r[0],wall]
        const A=row(a,s),B=row(b,s),C=end(b),D=end(a)
        if(m.driving&&front&&clear){
          // The small fixed pane alongside the A-post leaves the kerb
          // visible between the door jamb and the edge of the windscreen.
          const edge=(p,r)=>p.map((w,i)=>w+(r[i]-w)*.354)
          const L=edge(A,D),H=edge(B,C)
          m.quad(ink,0,A,B,H,L)
          pane.quad(white,coachWindow,L,H,C,D)
        }else if(front&&a[0]>=1.48&&b[0]<=3.436)m.quad(ink,0,A,B,C,D)
        else{
          const y=r=>Math.max(923,1004-64*(r[0]-.355))
          face(m,coachPanel,[A,D,C,B],rect(313,y(a),382,y(b)))
        }
      }
    }
    // Close roof skin behind the curved header, including the rolled ends.
    for(let j=1;j<=n;j++){
      const r=rows.at(-1),u=i=>Math.cos(Math.PI*i/n)
      const line=i=>[flankWidth(r[0])*u(i),r[0],wall]
      m.quad(white,0,row(r,u(j)),row(r,u(j-1)),line(j-1),line(j))
    }
  }
  // The yellow registration inserts sample the live plate atlas.
  m.box(ink,-.015,.507,-5.976,.554,.23,.017)
  m.box(white,-.015,.507,-5.992,.44,.14,.011,frontPlate)
  m.box(ink,.019,.588,5.987,.536,.25,.019)
  m.box(white,.019,.588,6.002,.44,.22,.011,plate)
}

export function coachBody(m,windows,detail){
  const {box,loft}=m,near=detail===2,pane=windows||m
  coachEnds(m,windows,detail)
  box(ink,0,.674,0,1.447,.74,11.468)
  if(m.driving){
    box(ink,-.519,1.045,-5.029,1.354,.069,1.502)
    box(ink,-.477,1.645,.559,1.432,.131,9.876)
    for(const [a,b] of [[-4.379,.373],[1.215,5.438]])box(ink,.715,1.645,(a+b)*.5,.97,.131,b-a)
  }else{
    box(0x2a2f32,0,1.243,.025,2.4,.15,11.054)
    box(ink,0,1.644,-5.379,2.323,.311,.706)
    box(ink,0,1.645,.016,2.387,.131,10.823)
  }
  // Both ends share these shoulder stations with the side glass. The
  // roof used to protrude through the black seals at the tops of bays.
  const crown=(z,h)=>[[-1.21,3.292],[-1.206,3.325],[-1.189,h-.128],
    [-1.156,h-.053],[-flankWidth(h),h],[flankWidth(h),h],[1.156,h-.053],
    [1.189,h-.128],[1.206,3.325],[1.21,3.292]].map(([x,y])=>[x,y,z])
  let previous=crown(-5.28,3.519)
  for(const [z,h] of [[-5.081,3.565],[-4.758,3.594],[5.062,3.594],[5.379,3.513]]){
    const next=crown(z,h)
    ribbon(m,white,0,previous,next)
    previous=next
  }
  loft(0xbebfbb,0,[[-2.79,3.59,3.63,.878,.858],[-2.451,3.59,3.829,1.024,.957],
    [1.864,3.59,3.829,1.024,.957],[2.273,3.59,3.625,.868,.833]])
  if(near)interior(m)
  for(const s of sides){
    const edge=(x,y,z)=>[s*x,y,z]
    const hull=(y,z)=>edge(flankWidth(y),y,z)
    const open=m.driving&&s>0
    const wall=(z,t,y,h,u,v,U,V,panel=m,part=coachPanel)=>{
      // Use the same cut lines in the skirt, glazing and baggage doors.
      // Preserve the painted ribbon on the moving luggage hatch.
      const line=a=>u+(U-u)*(a-z)/(t-z)
      const draw=(a,b,dest)=>face(dest,part,[hull(y,a),hull(y,b),hull(h,b),hull(h,a)],
        rect(line(a),v,line(b),V))
      if(!open)return draw(z,t,panel)
      const parts=[[-4.46,.384],[1.204,5.4]]
      for(const [lo,hi] of parts){
        const a=Math.max(z,lo),b=Math.min(t,hi)
        if(b<=a)continue
        if(z===-2.755&&h<1.5&&a<.384)draw(a,b,m.hatch)
        else draw(a,b,panel)
      }
    }
    // Skirt panels terminate at the actual arch openings. Shallow crown
    // keeps the highlight moving across the surface as the observer turns.
    for(const [z,t] of [[-5.28,-4.005],[3.295,5.379]]){
      wall(z,t,.355,1.16,298,1020,393,924)
      wall(z,t,1.16,1.944,305,807,388,751)
    }
    wall(-2.755,2.045,.355,1.426,18,1023,995,809)
    wall(-2.755,2.045,1.426,1.944,18,809,995,717)
    for(const z of [-3.38,2.67]){
      const arch=(r,x)=>curve(detail?20:10,u=>edge(x,.51+r*Math.sin(u*Math.PI),z+r*Math.cos(u*Math.PI)))
      const a=arch(.566,1.257),b=arch(.625,1.275)
      ribbon(m,ink,0,a,b)
      // Continue the skirt grain across the metal above the wheel arch.
      const join=p=>hull(1.16,p[2])
      const archUV=p=>uv(311+71*(p[2]-z+.625),807+88*(1.16-p[1]))
      for(let i=1;i<b.length;i++){
        const pts=[b[i-1],b[i],join(b[i]),join(b[i-1])]
        face(m,coachPanel,pts,pts.flatMap(archUV))
      }
      if(z<0)wall(z-.625,z+.625,1.16,1.944,66,807,138,751)
      else{
        // The livery crosses the arch without stretching the side marker.
        wall(2.045,3.295,1.16,1.426,995,862,1225,809)
        wall(2.045,3.295,1.426,1.944,995,809,1225,717)
      }
      ribbon(m,ink,0,a,arch(.57,.73))
      box(ink,s*.74,.736,z,.12,.809,1.236)
      box(ink,s*1.066,.375,z+.623,.367,.431,.035)
      box(amber,s*1.268,.674,z-.747,.024,.052,.121)
    }
    // Rear-mounted engine intake, split slats and emergency hatch.
    const side=(x,z,t,y,h,u,v,U,V)=>face(m,coachPanel,
      [edge(x,y,z),edge(x,y,t),edge(x,h,t),edge(x,h,z)],rect(u,v,U,V))
    side(1.277,3.533,5.255,1.014,1.833,738,431,1177,302)
    side(1.267,3.373,5.293,.396,1.033,723,553,1176,444)
    if(near)for(let i=0;i<6;i++)box(0x787976,s*1.28,1.212+i*.099,4.402,.02,.011,1.526)
    // Seven bays in the glazing. The prints supply curtains and dark
    // passengers behind the reflections. The seats retain depth up close.
    const cuts=[15,359,687,997,1245]
    for(let i=0;i<7;i++){
      const k=[1,3,2,0,1,2,3][s>0?i:6-i]
      const z=-4.46+1.406*i,t=z+1.406
      const a=cuts[k],b=cuts[k+1],reversed=i===4||i===6
      wall(z,t,1.919,3.299,reversed?b:a,1251,reversed?a:b,1055,pane,coachWindow)
      box(seal,s*1.233,2.605,z,.058,1.365,.044)
    }
    const A=hull(1.923,-5.28),B=hull(3.293,-5.28)
    if(!open)face(pane,coachWindow,[A,hull(1.923,-4.455),hull(3.293,-4.455),B],rect(33,1241,184,1062))
    for(const [a,b] of open?[[-4.46,.384],[1.204,5.379]]:[[-5.25,5.378]]){
      for(const [y,x] of [[1.953,1.252],[3.264,1.213]])box(seal,s*x,y,(a+b)/2,.026,.087,b-a)
      box(0x5e6365,s*1.263,1.896,(a+b)/2,.015,.022,b-a)
    }
    box(ink,s*1.236,2.621,5.375,.056,1.321,.077)
    for(const z of [-4.873,-1.3,2.44,4.873])box(amber,s*1.217,3.319,z,.023,.047,.092)
    if(s>0&&!open)for(const z of [-4.884,.794]){
      const low=z<0?.505:.681
      box(seal,1.267,(1.963+low)/2,z,.032,1.963-low,.823)
      box(0x263843,1.287,(2.003+low)/2,z,.015,1.865-low,.746,glass)
      for(const a of [-1,1])box(0x1b2023,1.262,1.837,z+a*.41,.026,2.827,.039)
      box(0x77787a,1.297,1.213,z+.278,.026,.047,.119,chrome)
      box(0x58595a,1.289,low+.039,z,.022,.056,.801)
    }
    // Wrap the mirror case in the same paint as the coach. The mirror
    // face points rearwards and reflects independently of the housing.
    const stem=(x,y,z,r)=>curve(8,u=>edge(x+r*Math.cos(u*Math.PI*2),y+r*Math.sin(u*Math.PI*2),z))
    const arm=[stem(1.16,3.156,-5.335,.061),stem(1.319,3.167,-5.554,.05),
      stem(1.363,3.125,-5.873,.039),stem(1.373,2.974,-5.943,.043)]
    for(let i=1;i<arm.length;i++)ribbon(m,ink,0,arm[i-1],arm[i])
    const mirror=(k,z)=>curve(near?20:10,u=>{
      const round=t=>Math.sign(t)*Math.abs(t)**.53
      return edge(1.373+.106*k*round(Math.cos(2*u*Math.PI)),2.762+.268*k*round(Math.sin(2*u*Math.PI)),z)
    })
    const cap=mirror(.76,-6.043),rim=mirror(1,-5.979),back=mirror(.985,-5.873),gasket=mirror(.87,-5.86)
    const sample=p=>uv(35+(s*p[0]-1.373)*235,147-(p[1]-2.762)*294)
    for(let j=1;j<cap.length;j++){
      const pts=[cap[j-1],cap[j],edge(1.373,2.762,-6.055),edge(1.373,2.762,-6.055)]
      face(m,coachPanel,pts,pts.flatMap(sample))
    }
    ribbon(m,white,0,cap,rim)
    ribbon(m,white,0,rim,back)
    ribbon(m,ink,0,back,gasket)
    ribbon(m,0x404952,chrome,gasket,mirror(0,-5.859))
    if(near){
      const P=(x,y)=>edge(x,y,-5.993+.156*x**4)
      if(!m.driving){
        parallel(m,ink,0,P(.967,1.476),P(.142,1.662),0,.027,0)
        parallel(m,ink,0,P(.263,1.613),P(.791,1.68),0,.022,0)
      }
      for(let i=0;i<5;i++)box(0x484d50,s*.803,3.823,-2.197+.285*i,.016,.025,.163)
    }
  }
}

// The GRP fairing is a rolled shell. Its sides flatten onto the cab
// rails and turn in at the rear, leaving the support brackets exposed.
function fairing(m,detail){
  const base=3.002
  const stations=[[-5.11,3.014,1.046],[-5.013,3.084,1.078],[-4.883,3.221,1.099],
    [-4.686,3.398,1.113],[-4.482,3.542,1.12],[-4.286,3.639,1.12],
    [-4.048,3.702,1.12],[-3.827,3.727,1.118],[-3.612,3.742,1.111],[-3.565,3.731,1.096]]
  for(const s of sides){
    const section=([z,h,w])=>{
      const roll=Math.min(.133,(h-base)*.46)
      return [[0,h],[w-roll-.048,h-.012],[w-.49*roll,h-.024-.11*roll],
        [w-.21*roll,h-.017-.37*roll],[w-.008,h-.009-roll],
        [w-.004,base+.014],[w-.034,base]].map(([x,y])=>[s*x,Math.max(base,y),z])
    }
    let last=section(stations[0])
    const map=([,y,z])=>[(z+5.11)/1.545,(y-base)/.74]
    for(const station of stations.slice(1)){
      const next=section(station)
      for(let i=1;i<next.length;i++){
        const corners=[last[i-1],last[i],next[i],next[i-1]]
        face(m,deflector,corners,corners.flatMap(map))
      }
      last=next
    }
    const centre=[0,base,-3.565]
    for(let i=1;i<last.length;i++)m.quad(0x412a29,0,last[i-1],last[i],centre,centre)
    if(!detail)continue
    m.box(0x482121,1.085*s,3.012,-4.27,.064,.034,1.441)
    m.box(0x303438,s*.799,3.326,-3.526,.046,.637,.041,hardware)
    for(const z of [-4.77,-4.327,-3.873]){
      m.box(0x623531,s*1.113,3.056,z,.017,.094,.062,hardware)
      m.box(0xb0b3b0,s*1.124,3.08,z,.01,.019,.021,chrome)
    }
  }
}

// Open steel stake body. Keep real gaps in the upper rack even at the
// motorway LOD. Frame and sideguards leave both steering axles clear.
export function stakeBody(m,detail,pane){
  const {box}=m
  // Cab survey rows and the two window jambs on each line.
  const jambs=new Map([[497,[344,344]],[345,[358,877]],[206,[388,898]],[103,[438,880]]])
  // The upper windscreen and side door stay on the original cab survey.
  // Roll the lower grille and optical inserts over its existing sections.
  const cab={...m,box(col,x,y,z,w,h,l,tag){
    if(m.driving&&x< -1.08&&y>1.86&&z< -5.34)z+=truckMirrorOffset
    // Roll the exterior pull into the hinge transform with the painted door.
    const onLeaf=m.driving&&Math.abs(x)>1.08&&y>1.11&&y<2.84&&z>-5.257&&z< -3.894
    const skin=onLeaf?m.doors[+(x>0)]:m
    skin.box(col,x,y,z,w,h,l,tag)
  },quad(col,part,a,b,c,d,map){
    if(m.driving&&a[0]< -1.28&&a[1]>1.86&&a[2]< -5.45){
      const slide=p=>[p[0],p[1],p[2]+truckMirrorOffset]
      return m.quad(col,part,slide(a),slide(b),slide(c),slide(d),map)
    }
    if(pane&&part===door){
      if(m.driving&&a[1]>1.11&&c[1]<2.84){
        const moving=m.doors[+(a[0]>0)]
        const split=(p,z)=>[p[0],p[1],z]
        const at=(p,q,z,u,v)=>u+(v-u)*(z-p[2])/(q[2]-p[2])
        const cuts=[-5.257,-3.894]
        for(const [i,part] of [m,moving,m].entries()){
          const l=i?cuts[i-1]:a[2],h=i===2?b[2]:cuts[i]
          const L=i?cuts[i-1]:d[2],H=i===2?c[2]:cuts[i]
          const low=z=>at(a,b,z,map[0],map[2]),high=z=>at(d,c,z,map[6],map[4])
          const skin=i===1&&a[1]>1.81?part.pane:part
          face(skin,door,[split(a,l),split(a,h),split(d,H),split(d,L)],
            [low(l),map[1],low(h),map[3],high(H),map[5],high(L),map[7]])
        }
        return
      }
      const low=Math.round((1-map[1])*1254),high=Math.round((1-map[5])*1254)
      const bottom=jambs.get(low),top=jambs.get(high)
      if(bottom&&top){
        const lower=[map[0]*1254,...bottom,map[2]*1254],upper=[map[6]*1254,...top,map[4]*1254]
        const cut=(p,x)=>[p[0],p[1],-4.35+(x-738)*.00266]
        for(let k=0;k<3;k++)face(k===1?pane:m,door,
          [cut(a,lower[k]),k===2?b:cut(a,lower[k+1]),k===2?c:cut(d,upper[k+1]),cut(d,upper[k])],
          [...uv(lower[k],low),...uv(lower[k+1],low),...uv(upper[k+1],high),...uv(upper[k],high)])
        return
      }
    }
    if(part!==cowl)return m.quad(col,part,a,b,c,d,map)
    // The lower insert already carries both wipers. End the upper
    // glass survey above its wiper blades to avoid a second pair.
    if(Math.max(a[1],b[1],c[1],d[1])>1.845){
      const target=pane&&c[1]<2.83&&Math.abs(a[0])<1.07?pane:m
      return target.quad(col,part,a,b,c,d,map.map((v,i)=>i%2?Math.max(v,1-496/1254):v))
    }
    const points=[a,b,c,d]
    face(m,lorryPanel,points,points.flatMap(([x,y])=>uv(313-252*x,1250-(y-.343)*390)))
  }}
  cabinSkin(cab,detail,paint,chrome,left,right,()=>fairing(m,detail))
  if(pane){
    if(!m.driving)box(0x22272b,0,1.642,-5.322,2.255,.394,.515)
    box(0x1b1e22,0,2.854,-4.398,2.06,.112,1.656)
    box(0x2a2826,0,2.061,-3.581,2.176,1.452,.124)
    for(const s of sides){
      seat(m,s*.614,2.221,-4.514,true)
      if(m.driving)continue
      const doorEdge=(y,z)=>[1.123*s,y,z]
      const beltline=[doorEdge(1.839,-5.489),doorEdge(1.839,-5.398),doorEdge(2.218,-3.98),doorEdge(2.218,-3.513)]
      const sill=beltline.map(([,y,z])=>[1.119*s,y-.04,z])
      ribbon(m,0x394045,0,beltline,sill)
      ribbon(m,0x24272b,0,sill,sill.map(([x,,z])=>[x,1.347,z]))
      ribbon(m,ink,0,beltline,beltline.map(([,y,z])=>[1.19*s,y,z]))
      box(0x33363c,s*1.085,2.528,-3.708,.061,.609,.422)
      box(0x312d2c,s*.956,2.305,-3.812,.151,.963,.32)
      box(0x222526,s*1.114,1.419,-4.763,.096,.436,1.603)
    }
    if(!m.driving){
      box(0x202325,-.614,1.795,-5.191,.141,.348,.137)
      box(0x26282b,-.614,1.841,-5.357,.539,.125,.29)
      steeringWheel(m,-.614,1.938,-5.118)
    }
  }
  box(ink,0,.727,.311,1.36,.513,10.959)
  box(0x35383a,0,1.13,1.252,2.469,.152,9.294,hardware)
  box(0x8a7b78,0,1.235,1.252,2.45,.123,9.294,paint)
  box(seal,-.043,.473,-5.909,.636,.182,.018)
  box(white,-.043,.473,-5.925,.44,.14,.011,frontPlate)
  for(const s of sides){
    const rail=(x,y,z,w,h,l,c=0xaeb4bc,k=paint)=>box(c,s*x,y,z,w,h,l,k)
    const point=(x,y,z)=>[s*x,y,z]
    const skin=(x,z,t,y,h,map,k=railFace)=>face(m,k,[
      point(x,y,z),point(x,y,t),point(x,h,t),point(x,h,z)],map)
    if(detail===2){
      // Scale only the longitudinal span of the existing tank and
      // service tray. The four-axle frame has a much shorter clear bay.
      const bay=z=>.518*z+.163
      const fit=([x,y,z])=>[x,y,bay(z)]
      serviceBay({
        quad:(c,k,a,b,d,e,map)=>m.quad(c,k,fit(a),fit(b),fit(d),fit(e),map),
        box:(c,x,y,z,w,h,l,k)=>box(c,x,y,bay(z),w,h,l*.518,k)
      },s,detail,true)
      rail(.942,.731,.763,.349,.45,1.066,ink,0)
      rail(1.021,.974,-.73,.302,.031,.146,metal,hardware)
      rail(1.042,1.006,-.73,.137,.034,.099,ink,0)
    }else rail(.976,.774,-.12,.446,.567,2.631,0x495154,hardware)
    for(const y of [.511,.762]){
      rail(1.215,y,-.039,.059,.103,2.839,metal,hardware)
      if(detail===2){
        for(const z of [-1.457,-.038]){
          skin(1.246,z,z+1.419,y-.046,y+.042,chassisUV(928,y>.6?627:845,1730,y>.6?529:734),underbody)
        }
        rail(1.239,y+.046,-.039,.015,.011,2.84,metal,chrome)
        for(const z of [-1.119,-.135,.936]){
          rail(1.247,y,z,.014,.09,.096,metal,hardware)
          for(const dz of [-.029,.029])rail(1.258,y,z+dz,.012,.021,.021,metal,chrome)
        }
      }
    }
    for(const z of [-2.25,2.25,3.6]){
      rail(.97,1.055,z,.534,.063,1.24,ink,0)
      rail(.955,.536,z+.589,.516,.764,.069,0x272727,flap)
    }
    const pitch=9.312/6
    for(let i=0;i<6;i++){
      const z=-3.35+i*pitch
      rail(1.206,1.724,z+pitch/2,.072,.982,pitch-.021)
      // A shallow, pressed corrugation throws a real highlight at oblique
      // angles. Align the ridges and hinge plates with the sideboard scan.
      const cuts=detail===2?[3,51,71,169,186,246,269,381,399,461,478,558,577,623]:[3,623]
      const bevel=(u,j)=>[1.265-(j%4===2||j%4===3?.021:0),z+u*pitch/626]
      for(let j=1;j<cuts.length;j++){
        const a=cuts[j-1],b=cuts[j],[x,p]=bevel(a,j-1),[X,q]=bevel(b,j)
        face(m,lorryPanel,[point(x,1.187,p),point(X,1.187,q),point(X,2.251,q),point(x,2.251,p)],
          rect(a,622,b,3))
      }
      rail(1.221,3.051,z,.064,1.71,.084)
      skin(1.257,z-.042,z+.042,2.23,3.891,rect(924,1247,951,634))
      if(detail)for(let j=0;j<4;j++){
        const at=z+.191+j*.389
        rail(1.214,3.057,at,.051,1.655,.043)
        if(detail===2)skin(1.242,at-.021,at+.021,2.248,3.874,rect(814,1220,843,641))
      }
      if(detail===2){
        for(const t of [.174,.747,1.359]){
          rail(1.272,1.252,z+t,.024,.036,.099,0x68514a,hardware)
          rail(1.258,1.168,z+t,.018,.066,.04,0x433433,hardware)
        }
      }
      rail(1.26,1.11,z+.181,.023,.052,.123,amber,0)
    }
    for(const y of [2.238,2.48,3.047,3.739,3.861]){
      rail(1.233,y,1.3,.069,.082,9.357)
      if(detail)for(let j=0;j<3;j++){
        const z=-3.368+j*3.117
        skin(1.27,z,z+3.117,y-.041,y+.041,rect(642,892,1247,870))
      }
    }
    for(const z of [-3.327,5.901]){
      rail(1.21,2.576,z,.106,2.675,.107)
      for(const y of [2.252,2.48,3.047,3.739,3.861]){
        rail(.607,y,z,1.159,.081,.058)
        face(m,railFace,[point(0,y-.04,z+.032),point(1.2,y-.04,z+.032),
          point(1.2,y+.04,z+.032),point(0,y+.04,z+.032)],rect(642,892,1247,870))
      }
      for(let i=1;i<=5;i++){
        const x=i*.21
        rail(x,3.021,z,.053,1.683,.051)
        if(detail)face(m,railFace,[point(x-.026,2.232,z+.027),point(x+.026,2.232,z+.027),
          point(x+.026,3.833,z+.027),point(x-.026,3.833,z+.027)],rect(924,1243,950,647))
      }
    }
    rail(.621,1.731,5.908,1.213,1.019,.088)
    if(detail){
      // Latches align with the two rods printed on the tailgate.
      const rod=(y,r)=>curve(8,t=>point(.202+r*Math.cos(t*Math.PI*2),y,5.974+r*Math.sin(t*Math.PI*2)))
      ribbon(m,0x7c7770,hardware,rod(1.181,.016),rod(2.228,.016))
      for(const y of [1.211,1.51,1.808,2.123,2.207])rail(.202,y,5.988,.081,.029,.021,metal,hardware)
      rail(.427,1.535,5.984,.354,.026,.025,0xa3a092,hardware)
    }
    rail(.742,.745,5.843,.11,.621,.122,ink,0)
    if(detail)for(const z of [-1.119,-.135,.936])rail(1.171,.778,z,.066,.581,.079,metal,hardware)
  }
  const rear=(z,y,h,v,V,w=1.259)=>face(m,lorryPanel,[[-w,y,z],[w,y,z],[w,h,z],[-w,h,z]],rect(630,v,1251,V))
  rear(5.958,1.158,2.24,452,4)
  rear(5.925,.618,1.163,552,454)
  box(ink,0,.461,5.892,2.406,.174,.13,hardware)
  rear(5.961,.378,.549,593,557,1.203)
  box(seal,.011,.858,5.942,.544,.381,.024)
  box(white,.011,.858,5.962,.44,.22,.011,plate)
}
