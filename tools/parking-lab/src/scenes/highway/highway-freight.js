// UV calibration uses the original square cab plates, whose origin is the
// top-left. The geometry and axle positions are in metres. The two projection
// plates meet around a rolled front corner, never across a wheel or a light.
export const siding=10,doors=11,cowl=12,door=13,tyre=14,mirror=15,hardware=16,lampL=17,lampR=18,flap=19
export const underbody=21
const white=0xffffff,black=0x1c2023
const coord=(x,y)=>[x/1254,1-y/1254]
const panel=(a,b,c,d)=>[coord(a,b),coord(c,b),coord(c,d),coord(a,d)].flat()
const sideZ=x=>-4.35+(x-738)*.00266
const sideY=y=>.51+(1032-y)*.00249

// Atlas coordinates in the original 1774 by 887 undercarriage photo.
// Use the image only for surface finish. Tanks curve under the cab, the
// electrical enclosure sits behind the side guards, with separate brackets.
export const chassisUV=(a,b,c,d)=>[a,b,c,b,c,d,a,d].map((q,i)=>i%2?1-q/887:q/1774)
// Small parts belong to the near mesh only. They share its material and
// instance transform, including in the driver's side mirror.
function serviceFittings({quad,box},d){
  function stud(x,y,z,r,depth,paint){
    const edge=(i,u,size)=>[d*(x+u),y+Math.cos(i*Math.PI/3)*size,z+Math.sin(i*Math.PI/3)*size]
    for(let i=0;i<6;i++){
      quad(0x42474b,hardware,edge(i,0,r),edge(i+1,0,r),edge(i+1,depth,r*.86),edge(i,depth,r*.86))
      quad(paint,hardware,edge(i,depth,r*.86),edge(i+1,depth,r*.86),
        edge(i+1,depth+.001,.0001),edge(i,depth+.001,.0001))
    }
  }
  function pipe(points,r,paint){
    let prev
    for(const [z,y,x] of points){
      const ring=Array.from({length:7},(_,i)=>[d*(x+r*Math.cos(i*Math.PI/3)),y+r*Math.sin(i*Math.PI/3),z])
      if(prev)for(let j=0;j<6;j++)quad(paint,0,prev[j],prev[j+1],ring[j+1],ring[j])
      prev=ring
    }
  }
  // Flanged frame behind the tank and the service tray.
  for(const y of [.956,1.106]){
    box(0x34383a,d*1.063,y,-.35,.137,.022,5.824)
    box(0x535555,d*1.135,y,-.35,.019,.014,5.824,hardware)
  }
  pipe([[-3.218,1.022,1.092],[-2.972,1.038,1.12],[-2.594,1.061,1.114],
    [-1.67,1.05,1.109],[-1.49,1.009,1.115],[-.56,1.02,1.131],
    [-.255,.919,1.138],[.176,.931,1.167],[.318,.983,1.147],[2.325,1.031,1.122]],.018,0x262529)
  pipe([[-.613,.796,1.117],[-.334,.884,1.134],[-.142,.892,1.133],[.019,.844,1.128],[.152,.865,1.103]],.014,0x393537)
  for(const z of [-3.026,-2.331,-1.21,-.467,.286,.932,1.614,2.229]){
    box(0x474b4e,d*1.135,1.031,z,.039,.145,.063,hardware)
    stud(1.153,1.063,z,.013,.009,0xb4b2aa)
    stud(1.153,.996,z,.013,.009,0xa4a3a1)
  }
  // Capped step and hand holes at the gap behind the cab.
  for(const y of [.545,.725,.886]){
    box(0x484642,d*1.097,y,-3.098,.132,.026,.284)
    box(0x969798,d*1.163,y+.006,-3.098,.014,.028,.286,hardware)
    for(let i=0;i<8;i++)box(0x18191b,d*1.135,y+.014,-3.2+i*.029,.042,.003,.015)
  }
  // The tool chest is recessed behind the outer rails. Form the return,
  // the pressed channels and two over-centre latches separately.
  box(0x25282a,d*1.041,.72,1.16,.162,.486,2.111)
  for(const y of [.489,.957])box(0x575552,d*1.126,y,1.172,.031,.015,2.106,hardware)
  for(let i=0;i<9;i++){
    const z=.266+i*.225
    const profile=[[-.037,1.125],[-.025,1.138],[.025,1.138],[.037,1.125]]
    for(let j=1;j<profile.length;j++){
      const a=profile[j-1],b=profile[j],point=(p,y)=>[d*p[1],y,z+p[0]]
      quad(j===2?0x343333:0x292a2c,0,point(a,.566),point(a,.81),point(b,.81),point(b,.566))
    }
  }
  for(const z of [.475,1.856]){
    box(0x15181a,d*1.143,.886,z,.026,.109,.083)
    box(0x9a9b95,d*1.162,.877,z,.024,.079,.039,hardware)
    box(0xc1bbae,d*1.161,.919,z,.027,.021,.081,hardware)
    stud(1.173,.87,z,.013,.007,0x444746)
  }
}
export function serviceBay({quad,box},d,detail,compact=false){
  const segment=(p,q,start,end,u,v,width,w)=>quad(white,underbody,
    [d*p[0],p[1],start],[d*p[0],p[1],end],[d*q[0],q[1],end],[d*q[0],q[1],start],
    chassisUV(u,v,width,w))
  // Leave the stiffening straps and filler neck proud of the rounded skin.
  const rim=[[.882,.417,436],[1.024,.422,421],[1.106,.444,396],
    [1.149,.501,350],[1.163,.586,309],[1.163,.863,142],
    [1.138,.939,87],[1.085,.981,51],[.917,1.006,27]]
  for(let i=1;i<rim.length;i++){
    const a=rim[i-1],b=rim[i]
    segment(a,b,-2.901,-.627,8,a[2],877,b[2])
  }
  box(0x595957,d*.871,.708,-1.764,.308,.556,2.268)
  for(const end of [-2.9,-.628])for(let i=1;i<rim.length;i++){
    const a=rim[i-1],b=rim[i]
    quad(0x78796e,hardware,[d*.83,.72,end],[d*a[0],a[1],end],
      [d*b[0],b[1],end],[d*.83,.72,end])
  }
  if(detail===2){
    segment([1.124,.497],[1.124,.954],.143,2.201,931,427,1754,9)
    segment([1.096,.655],[1.096,.944],-.61,.12,12,819,877,458)
    for(let i=0;i<4;i++){
      const z=-3.255+i*1.46
      segment([1.075,.957],[1.075,1.122],z,z+1.46,4,799,879,524)
    }
    for(const z of [-2.562,-.965]){
      for(let j=1;j<rim.length;j++){
        const a=rim[j-1],b=rim[j]
        const cross=[[-.049,.001],[-.047,.009],[-.04,.009],[-.037,.014],
          [.037,.014],[.04,.009],[.047,.009],[.049,.001]]
        const at=(p,i)=>[d*(p[0]+cross[i][1]),p[1],z+cross[i][0]]
        for(let i=1;i<cross.length;i++)quad(i===4?0x85827c:i%2?0x2c2e2d:0x5c5b55,
          i===4?hardware:0,at(a,i-1),at(a,i),at(b,i),at(b,i-1))
      }
    }
    if(!compact)serviceFittings({quad,box},d)
  }
}

// A corner is defined by its elevation in the two projection plates, the
// half-width of the cab, and the start of the side of the door. The top of
// the screen leans back whereas the sill and bumper stay nearly vertical.
const profiles=[
  [783,821,1.197,207,457],[688,751,1.212,211,462],
  [548,640,1.206,234,454],[497,572,1.199,252,440],
  [345,415,1.19,281,432],[206,305,1.155,331,423],
  [103,225,1.132,374,415],[66,171,1.117,395,405],
  [41,155,1.082,423,384],[28,150,1.046,443,360]
]
export function cabinSkin({quad,box,loft},detail,paint,chrome,turnLeft,turnRight,fairing){
  const corner=detail===2?[0,.49,.84,.956,1]:[0,.863,1]
  for(const d of [-1,1]){
    const xyz=([sy,fy,w,x],u)=>[d*w*u,sideY(sy),sideZ(x)-.083*(1-u**8)-.023*(1-u*u)]
    const frontUV=([sy,fy,w,x,half],u)=>coord(627-d*half*u,fy)
    for(let j=1;j<profiles.length;j++){
      const a=profiles[j-1],b=profiles[j]
      for(let k=1;k<corner.length;k++){
        const l=corner[k-1],r=corner[k]
        quad(white,cowl,xyz(a,l),xyz(a,r),xyz(b,r),xyz(b,l),
          [...frontUV(a,l),...frontUV(a,r),...frontUV(b,r),...frontUV(b,l)])
      }
      const end=([sy,fy,w])=>[d*w,sideY(sy),-3.484]
      quad(white,door,xyz(a,1),end(a),end(b),xyz(b,1),
        [...coord(a[3],a[0]),...coord(1054,a[0]),...coord(1054,b[0]),...coord(b[3],b[0])])
    }
    const top=profiles.at(-1),edge=xyz(top,1)
    quad(white,paint,edge,xyz(top,0),[0,edge[1],-3.484],[edge[0],edge[1],-3.484])
    // Lower step and fender. Terminate the metal at the arch instead of
    // painting an immobile second wheel behind the rotating tyre.
    const flank=(x,y)=>[d*1.197,sideY(y),sideZ(x)]
    function strip(a,b,c,e){
      quad(white,door,flank(a,b),flank(c,b),flank(c,e),flank(a,e),panel(a,b,c,e))
    }
    strip(207,1081,494,783)
    strip(991,1052,1046,783)
    // Fill both front quarter panels down to a circular wheel opening.
    // The lip overlaps this edge but never covers the rotating sidewall.
    const cut=[494,535,548,568,605,662,738,814,871,908,928,941,991]
    const arch=x=>1032-Math.sqrt(Math.max(0,.538**2-((x-738)*.00266)**2))/.00249
    for(let j=1;j<cut.length;j++){
      const a=cut[j-1],b=cut[j],u=arch(a),v=arch(b)
      quad(white,door,flank(a,u),flank(b,v),flank(b,783),flank(a,783),
        [...coord(a,u),...coord(b,v),...coord(b,783),...coord(a,783)])
    }
    // Exposed step tread, indicator repeaters and low mud flaps.
    if(detail){
      box(0x88888a,d*1.187,.443,-5.278,.091,.031,.477,chrome)
      box(0xb56b1d,d*1.206,sideY(815),sideZ(360),.022,.055,.138,d<0?turnLeft:turnRight)
      box(0x181b1c,d*1.19,.689,-3.71,.064,.68,.115)
      box(black,d*1.157,sideY(576),sideZ(867),.151,.067,.277)
      const n=detail===2?24:10
      const arc=(i,r,x)=>[d*x,.51+Math.sin(Math.PI*i/n)*r,-4.35-r*Math.cos(Math.PI*i/n)]
      for(let j=0;j<n;j++){
        for(const [x,r,b,h,col] of [[1.226,.533,1.226,.588,black],[1.226,.533,.92,.533,0x0d1014],[1.226,.588,1.194,.60,0x47494a]]){
          quad(col,0,arc(j,r,x),arc(j+1,r,x),arc(j+1,h,b),arc(j,h,b))
        }
      }
      // Two outboard mirrors with independent glass, stems, and rubber caps.
      for(const [y,h] of [[2.486,.453],[2.098,.232]]){
        // Rounded rear shell and recessed mirrors around a narrow seal.
        const shell=(angle,x,dy,z)=>{
          const dx=Math.cos(angle),yy=Math.sin(angle)
          return [d*(1.39+x*(.62*Math.sign(dx)+.38*dx)),y+dy*((h*.5-.031)*Math.sign(yy)+.031*yy),z]
        }
        const facets=detail===2?16:8
        for(let i=0;i<facets;i++){
          const a=(i+.5)*2*Math.PI/facets,b=(i+1.5)*2*Math.PI/facets
          const ring=(x,dy,z)=>[shell(a,x,dy,z),shell(b,x,dy,z)]
          const layers=[[.003,.01,-5.693],[.073,.84,-5.679],[.101,.984,-5.637],
            [.107,1,-5.562],[.101,.977,-5.51],[.089,.91,-5.518],[0,0,-5.53]]
          for(let k=1;k<layers.length;k++){
            const [p,q]=ring(...layers[k-1]),[r,s]=ring(...layers[k])
            quad(k===5?0x090b0e:0x191e24,k===6?mirror:0,p,q,s,r)
          }
        }
      }
      for(const [y,z] of [[2.812,-5.45],[1.896,-5.683]]){
        box(0x202325,d*1.249,y,z,.278,.036,.051)
        box(0x181c21,d*1.137,y,z+.053,.072,.078,.161)
        box(0x181c21,d*1.38,y+(y<2?.073:-.079),-5.583,.033,.196,.04)
        box(0x222629,d*1.385,y,(z-5.583)/2,.047,.036,Math.abs(z+5.583)+.036)
      }
    }
  }
  box(0x242527,0,1.677,-3.503,2.21,2.32,.07)
  // Under the headlamps and bumper the radiator recedes by 6 cm.
  const nose=[[.343,1158,-5.883,1.186],[.42,1120,-5.899,1.206],
    [.794,931,-5.899,1.219],[.828,904,-5.853,1.195],[sideY(783),821,sideZ(207)-.047,1.197]]
  for(let j=1;j<nose.length;j++){
    const [ay,a,az,ax]=nose[j-1],[by,b,bz,bx]=nose[j]
    for(const d of [-1,1]){
      quad(white,cowl,[0,ay,az],[d*ax,ay,az+.032],[d*bx,by,bz+.032],[0,by,bz],panel(627,a,627-d*454,b))
      quad(white,paint,[d*ax,ay,az+.032],[d*1.19,ay,sideZ(211)],[d*1.19,by,sideZ(211)],[d*bx,by,bz+.032])
    }
  }
  const y=sideY(28)-.008
  if(fairing)fairing()
  else loft(white,paint,[[-5.108,y,y+.003,1.037,1.036],[-4.89,y,y+.196,1.099,1.066],
    [-4.53,y,3.512,1.117,1.077],[-4.23,y,3.663,1.125,1.082],[-3.55,y,3.749,1.11,1.068]])
  if(detail)for(const x of [-.97,.97])box(0xdc8b33,x,2.998,-5.12,.068,.042,.044)
}

// Cargo panels. The rear and the two sides have different material scales.
// Keep lighting on the locking bars independent from that on the door leaves.
export function cargoSkin({box,quad},detail,chrome){
  box(0xc3c8c9,0,2.476,1.311,2.426,2.714,9.011)
  box(0x888e8c,0,3.811,1.313,2.488,.081,9.061,chrome)
  box(0x6c7276,0,1.194,1.313,2.49,.149,9.064,chrome)
  quad(white,doors,[-1.21,1.26,5.833],[1.21,1.26,5.833],[1.21,3.78,5.833],[-1.21,3.78,5.833])
  for(const d of [-1,1]){
    const side=(z,y)=>[d*1.223,y,z]
    quad(white,siding,side(-3.18,1.233),side(5.812,1.233),side(5.812,3.783),side(-3.18,3.783))
    if(detail<2)continue
    for(const x of [.224,.702]){
      const bar=(i,y)=>[d*x+.016*Math.cos(i*Math.PI/4),y,5.86+.016*Math.sin(i*Math.PI/4)]
      for(let i=0;i<8;i++)quad(0xacaea8,chrome,bar(i,1.356),bar(i+1,1.356),bar(i+1,3.67),bar(i,3.67))
      for(const y of [1.367,2.177,2.678,3.665])box(0x979892,d*x,y,5.852,.067,.063,.056,chrome)
      box(0x545657,d*x,2.006,5.875,.054,.138,.037,chrome)
      box(0x777972,d*(x+.119),2.008,5.888,.238,.034,.022,chrome)
      box(0x242421,d*(x+.223),2.008,5.893,.124,.043,.027)
    }
    for(const y of [1.68,2.529,3.44])box(0x979894,d*1.113,y,5.85,.126,.049,.027,chrome)
  }
}


// A single cover contains three optical cells. Mirror the UV direction so the
// amber section always stays outboard. The plate and stop signals are separate.
export function rearFittings({box,quad},detail,chrome){
  for(const d of [-1,1]){
    const tag=d<0?lampL:lampR
    const corner=(u,v,z)=>[d*(.529+u*.621),.778+.199*v,z]
    box(0x16191a,d*.8395,.876,5.804,.633,.213,.106)
    quad(white,tag,corner(0,0,5.865),corner(1,0,5.865),corner(1,1,5.865),corner(0,1,5.865),
      [0,.041,1,.041,1,.958,0,.958])
    if(!detail)continue
    box(0x3b4042,d*.312,.878,5.856,.032,.174,.032)
    box(0x171b1b,d*.217,1.009,5.869,.107,.035,.084)
    box(0xaaa899,d*.218,.994,5.899,.074,.014,.012,chrome)
    box(0x2d3237,d*.963,.276,5.281,.508,.209,.028,flap)
    box(0x747871,d*.96,.339,5.297,.479,.037,.013,chrome)
    box(0x292b2b,d*1.164,.404,5.743,.042,.159,.222)
    if(detail<2)continue
    for(const x of [.346,.642,1.124]){
      for(const y of [.329,.475,1.107])box(0x474c50,d*x,y,5.863,.021,.016,.017,chrome)
    }
    box(0x343a3a,d*1.08,.659,5.775,.136,.048,.095)
    box(0x861219,d*1.08,.658,5.825,.117,.035,.016)
    for(const y of [.347,.465])box(0x484b4c,d*.572,y,5.854,1.14,.012,.009,chrome)
  }
}
