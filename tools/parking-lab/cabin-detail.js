import * as T from 'three'
import {worldLight} from './world-light.js'

// Sections are in metres. Each section
// specifies two coordinates, shadow tint and the finish of the next face.
const rubber=1,satin=2,cloth=3,grille=4,light=5,threadX=6,threadZ=7,perf=8
const dark=0x090c0f,seal=0x17191c,steel=0x90989d,edge=0xc8ced2

function trimShapes(car,quad){
  const panel=car.suv?0x655247:car.id==='seal'?0x3b4656:0x363b41
  function sweep(map,section,low,high,count=1) {
    for(let i=0;i<count;i++){
      const a=low+(high-low)*i/count,b=low+(high-low)*(i+1)/count
      for(let j=1;j<section.length;j++){
        const [x,y,c,k]=section[j-1],[u,v,d]=section[j]
        quad(map(a,x,y),map(a,u,v),map(b,u,v),map(b,x,y),c,d,k)
      }
    }
  }
  // Rounded bezels with a real bevel and a filled face. map(u,v,d) maps
  // panel-local coordinates and relief along the inward surface normal.
  function bezel(map,cx,cy,W,H,r,rings,fill,material=rubber,segments=7) {
    let last
    for(const [inset,d,color,k] of rings){
      const pts=[],R=Math.max(r-inset,.0005)
      for(let corner=0;corner<4;corner++){
        const x=cx+(W/2-r)*(corner===0||corner===3?1:-1)
        const y=cy+(H/2-r)*(corner<2?1:-1)
        for(let j=0;j<=segments;j++){
          const t=(corner+j/segments)*Math.PI/2
          pts.push(map(x+R*Math.cos(t),y+R*Math.sin(t),d))
        }
      }
      for(let i=0;i<pts.length;i++){
        const j=(i+1)%pts.length
        if(last)quad(last[i],pts[i],pts[j],last[j],color,color,k)
      }
      last=pts
    }
    // Quad strips bridge top and bottom of the rounded rectangle.
    for(let i=0,n=last.length;i<n/2-1;i++)
      quad(last[i],last[i+1],last[n-i-2],last[n-i-1],fill,fill,material)
  }

  const seat=(map,x,y,W,H)=>{
    const frame=Math.min(.088,W*.22,H*.21)
    bezel(map,x,y,W,H,frame,[
      [0,-.108],[.004,-.035,seal],[.010,-.006,0x2b2f35],[.019,.005,0x373c43],
      [.028,.009,0x42474e],[.031,.009,0x7d7a76,threadZ],[.034,.008,0x353a41],
      [.044,.005,0x2d3238],[frame-.018,-.009,0x23262b],[frame-.010,-.016,dark]
    ],0x202328,perf)
    const a=H/2-frame+.011,b=W/2-frame+.011
    sweep((u,v,d)=>map(x+u,y+v,d),[
      [-a,-.016,dark,perf],[-a+.018,-.005,0x32363c,perf],[-a*.36,-.002,panel,perf],
      [-a*.34,-.012,0x17191d,perf],[-a*.31,-.004,panel,perf],[a*.31,-.004,0x2c3036,perf],
      [a*.34,-.013,dark,perf],[a*.37,-.004,0x34383f,perf],[a-.017,-.006,panel,perf],[a,-.016,dark,perf]
    ],-b,b,6)
  }
  return {bezel,sweep,seat,panel}
}

// Estimated passenger backrest above the existing cushion. Kept separate
// for testing the second leg of rays reflected in the centre mirror.
export function addPassengerSeat(car,quad){
  const {bezel,sweep,seat,panel}=trimShapes(car,quad)
  const {w,h}=car,x=.23*w,top=.69*h
  const slope=y=>.018+.23*(y-.29*h)
  const back=(u,v,d)=>[x+(u-x)*(1-.12*((v-.29*h)/(.4*h))**2),v,slope(v)-d]
  seat(back,x,.477*h,.288*w,.426*h)
  // Back shell with a shallow map pocket, visible when leaning behind.
  const rear=(u,v,d)=>back(u,v,-.108-d)
  bezel(rear,x,.477*h,.288*w,.426*h,.082,
    [[0,0],[.016,.012,0x24262a],[.032,.013,panel]],0x171a1d)
  bezel(rear,x,.40*h,.229*w,.182*h,.04,
    [[0,.013],[.004,.022,seal],[.011,.026,0x47494d]],0x24262a)
  // Two nearly vertical posts and a padded head restraint with a stitched edge.
  const z=slope(top)+.035
  for(const sign of [-1,1]){
    const rod=(y,dx,dz)=>[x+sign*.068+dx,y,z+dz]
    sweep(rod,[[0,-.007,steel,satin],[.007,0,0x6a7076,satin],[0,.007,steel,satin],
      [-.007,0,0x6a7076,satin],[0,-.007,steel,satin]],top-.025,top+.087)
  }
  const head=(u,v,d)=>[u,v,z-.052-d-.08*(v-.781*h)+.036*((u-x)/(.077*w))**2]
  bezel(head,x,.781*h,.154*w,.14*h,.058,[
    [0,-.087],[.003,-.045,0x25282d],[.006,-.016,0x2f3339],[.011,-.001,panel],
    [.016,.005,0x7d7975,threadX],[.020,.007,0x3f4348],[.034,.013,0x33373d],[.046,.016,0x2e3237]
  ],0x2c3035,0,8)
  bezel((u,v,d)=>head(u,v,-.087-d),x,.781*h,.154*w,.14*h,.058,
    [[0,0],[.010,.009,0x2c3035],[.020,.013,panel],[.030,.015,0x2e3237]],0x22262b,0,8)
}

export function addTrim({car,base,back,crown,shoulder,width,fw,ft,rear,quad}){
  const {w,h}=car
  const piping=car.suv?0xe3b487:car.id==='golf'?0x688bbb:0x61bdbb
  const {bezel,sweep,seat,panel}=trimShapes(car,quad)
  // The header starts at the same crown used for visibility checks.
  const roof=(x,z,d)=>[x,crown+d,z]
  const span=width(crown)
  sweep(roof,[
    [ft,0,dark,rubber],[ft+.006,0,seal],[ft+.013,.004,0x393b3c,cloth],
    [ft+.026,.006,0x555652,cloth],[ft+.12,.014,0x37393a,cloth],
    [back-.06,.014,0x434445,cloth],[back,0,seal]
  ],-span,span)
  for(const side of [-1,1]){
    const x=w*.204*side
    const screen=(u,v,d)=>roof(u,v,.011-d)
    bezel(screen,x,ft+.115,w*.21,.17,.025,[
      [0,0],[.002,.004,dark],[.005,.006,0x57585a,cloth],[.01,.008,0x47484b,cloth]
    ],0x3c3e40,cloth)
    bezel(screen,x,ft+.117,w*.112,.102,.012,[[0,.008],[.002,.009,seal],[.004,.010,0x555659,cloth]],0x333537,cloth)
    // Padded A post, weatherstrips and the rolled edge above each door.
    const pillar=(t,dx,dz)=>[side*(width(base+t*(crown-base))+dx),base+(crown-base)*t,fw+t*(ft-fw)+dz]
    sweep(pillar,[
      [-.055,0,dark,rubber],[-.05,.001,0x202327],[-.045,.004,0x0e1014,rubber],
      [-.041,.006,0x2d2f32,cloth],[-.039,.009,0x626163,cloth],
      [-.036,.015,0x696969,cloth],[-.030,.023,0x545354,cloth],
      [-.023,.030,0x454548,cloth],[-.017,.034,0x303134,cloth],
      [-.014,.036,0x212327],[-.011,.037,0x090b0f,rubber],
      [-.009,.041,0x3f4449,rubber],[-.006,.046,0x1f2329,rubber],
      [0,.055,dark]
    ],0,1)
    sweep((z,x,d)=>[side*(span-x),crown+d,z],[
      [-.015,0,dark,rubber],[.004,0,0x202126],[.011,.002,0x070709],
      [.017,.001,0x3f4349,cloth],[.022,.001,0x646565,cloth],[.065,.015,0x252527]
    ],ft+.025,back)
    // B-pillar lap belt and height adjuster stay within the post.
    const post=(u,v,d)=>[side*(width(v)-d),v,shoulder+u]
    sweep((y,u,d)=>post(u,y,d),[
      [-.025,.008,dark],[-.024,.016,0x242931,cloth],[-.022,.018,0x45494e,cloth],
      [.022,.018,0x34363c,cloth],[.025,.014,0x25272f],[.026,.007,dark]
    ],base-.27,crown-.11)
    bezel(post,0,crown-.138,.088,.135,.014,[
      [0,.006],[.004,.015,0x22262b],[.009,.023,0x505459]
    ],0x33383e)
    bezel(post,0,crown-.169,.069,.027,.011,[
      [0,.024],[.002,.026,steel,satin],[.005,.027,0x303238]
    ],dark)
  }
  // A shallow brow curls around each door. Keep the original clearance
  // for the binnacle and the centre display, under the windscreen lip.
  const wrap=x=>.041*(x/(.45*w))**8
  const dash=(x,z,d)=>[x,base-d,fw+z+wrap(x)*(z/.30)]
  sweep(dash,[
    [0,0,dark,rubber],[.009,0,0x17191b],[.013,.001,dark],[.025,.004,0x303338],
    [.050,.006,0x41464b],[.15,.009,0x34363b],[.21,.011,0x3d4044],
    [.24,.012,0x2e3136],[.246,.0124,0x393c40,threadX],[.247,.0125,0x4c4d50],
    [.25,.013,0x202225],[.252,.0132,0x141619],[.254,.013,0x44474c],
    [.257,.013,0x404347,threadX],[.258,.013,0x43464a],[.271,.014,0x3a3d41],
    [.284,.017,0x32363c],[.294,.021,0x303338],[.299,.027,0x222529],
    [.301,.037,0x15171b],[.301,.045,0x14161a],[.297,.05,dark],
    [.296,.052,0x353739,satin],[.298,.054,steel,satin],[.298,.056,0x343a40],
    [.293,.057,dark,light],[.293,.060,piping],[.292,.062,dark],[.287,.068,0x24282c],
    [.287,.100,0x32353b],[.288,.131,0x181a1c],[.290,.134,dark],
    [.293,.137,0x535960,satin],[.293,.140,0x92979a,satin],[.292,.142,0x363a3c],
    [.285,.145,dark],[.28,.148,0x292c31],[.277,.155,panel],[.266,.219,0x24262c],
    [.264,.223,0x07080b],[.262,.226,0x191b1f],[.24,.32,0x111316],[.15,base-.06,dark]
  ],-width(base),width(base),20)
  for(const side of [-1,1]){
    // Recessed demisters on the upper dash.
    const deck=(x,z,d)=>dash(x,z,.006+(z-.05)*.030-d)
    bezel(deck,side*w*.213,.078,w*.35,.035,.014,[
      [0,.0008],[.001,.0016,0x141618],[.003,.001,0x21252b]
    ],dark,grille)
    for(const z of [.074,.083])
      sweep(deck,[[z,.001,0x191a20],[z+.0016,.002,0x393c41]],side*w*.04,side*w*.385,6)
    // Veneer and air register, with balanced light/dark louvres.
    const dashFace=(x,y,d)=>[side*x,base+y,fw+.288+wrap(x)+d]
    const x=.363*w
    bezel(dashFace,x,-.099,w*.084,.083,.017,[
      [0,0],[.003,.009,dark],[.005,.011,steel,satin],[.007,.011,edge,satin],
      [.010,.007,0x474c53,satin],[.014,.004,dark]
    ],0x090b0f)
    for(let i=-2;i<=2;i++){
      const y=-.099+.010*i
      sweep(dashFace,[
        [y-.003,.006,0x0f1217],[y-.001,.011,0x363a3e,satin],
        [y+.001,.011,0x686c71,satin],[y+.003,.006,0x24262b]
      ],x-w*.033,x+w*.033,4)
    }
    bezel(dashFace,x,-.099,.045,.012,.005,[
      [0,.009],[.0015,.014,0x353739],[.003,.015,edge,satin]
    ],steel,satin)
  }
  for(const side of [-1,1]) for(const front of [true,false]){
    // Door top, belt weatherstrip and wrapped shoulder. The outer lip is the
    // original sill height; all decorative pieces are on the cabin side.
    const sill=h*(front?.62:.65),start=front?fw:shoulder,end=front?shoulder:back
    const door=(z,y,d)=>[side*(width(sill)-d),sill+y,z]
    sweep(door,[
      [-.006,-.067,dark],[-.002,-.010,seal,rubber],[0,0,0x3d4245,rubber],
      [-.001,.005,0x111418],[-.005,.009,dark],[-.006,.012,0x24272b,satin],
      [-.007,.015,steel,satin],[-.010,.018,0x41474d],[-.011,.018,dark],
      [-.011,.023,0x3c3f43],[-.013,.034,0x41464b],[-.016,.043,0x4a4c50,threadZ],
      [-.0165,.044,0x41464b],[-.018,.047,0x141618],[-.019,.048,0x3e4144],
      [-.021,.051,0x414349,threadZ],[-.022,.052,0x43464a],[-.026,.056,0x383a40],
      [-.031,.059,0x222629],[-.039,.060,0x191a1d],[-.045,.059,0x101113],
      [-.048,.057,dark],[-.051,.055,0x0f1113,light],[-.054,.055,piping],
      [-.059,.054,0x0d1012],[-.067,.052,0x282a2d],[-.083,.052,panel],
      [-.141,.057,0x2e3238],[-.151,.059,0x161719],[-.154,.06,0x494d52,satin],
      [-.155,.062,edge,satin],[-.159,.062,steel,satin],[-.162,.056,dark],
      [-.165,.052,0x111216],[-.17,.049,0x272832],[-.214,.047,0x272a32],
      [-.276,.05,0x0c0f12],[-.28,.048,0x24252b],[-.37,.039,0x141519],
      [-sill+.065,.008,dark]
    ],start,end)
    const cx=start+(front?.49:.36)
    // Recessed latch cup, polished release lever and index mark.
    bezel(door,cx,-.106,.222,.072,.033,[
      [0,.053],[.002,.060,0x17191d],[.004,.062,0x444a54],
      [.007,.062,0x26292d],[.013,.059,0x0a0b0f]
    ],0x090b0e)
    const handle=(u,v,d)=>door(cx+u,-.103+v+.009*u/.08,.060+d+.014*(1-(u/.082)**2))
    sweep(handle,[
      [.016,-.008,0x22262a],[.015,-.001,0x565f66,satin],[.014,.002,edge,satin],
      [.013,.004,0xe1e5e7,satin],[.010,.006,0x90979c,satin],
      [.006,.008,0x777d84,satin],[0,.009,0x51565d,satin],[-.007,.009,steel,satin],
      [-.009,.008,edge,satin],[-.012,.006,0x42474d,satin],[-.013,.002,0x17181c],
      [-.012,-.004,dark]
    ],-.082,.082,10)
    for(const u of [-.082,.082])
      bezel((v,d,t)=>handle(u+Math.sign(u)*t,v,d),0,.002,.030,.015,.006,
        [[0,0],[.002,.001,0x797f87,satin]],0x454a4f,satin,2)
    // Speaker below the raised armrest.
    bezel(door,cx-.072,-.36,.159,.145,.065,[
      [0,.032],[.003,.052,seal],[.005,.053,0x676c70,satin],[.008,.053,0x34373d,satin],
      [.011,.052,dark]
    ],0x33373a,grille,6)
    bezel(door,cx+.235,-.36,.37,.126,.033,[
      [0,.036],[.006,.052,seal],[.011,.062,0x24262c],[.015,.055,dark]
    ],0x0c0d0f)
    const length=end-cx-.042
    const rest=(u,y,d)=>{
      const rise=.046*Math.max(0,1-u/.26)**2
      const taper=Math.min(1,u*8,(length-u)*19)
      return door(cx+u,y+rise,.045+d*taper)
    }
    sweep(rest,[
      [-.201,0,dark],[-.201,.057,0x202228],[-.202,.067,0x121419],
      [-.203,.083,0x44494d],[-.205,.090,0x41444a,threadZ],
      [-.206,.091,0x36393d],[-.209,.095,0x31353b],[-.214,.098,0x22242a],
      [-.222,.100,0x292c31],[-.238,.100,0x212328],[-.246,.098,0x121316],
      [-.247,.096,0x5e6065,satin],[-.249,.093,0x393a3e],[-.251,.090,0x17181c],
      [-.266,.064,0x101113],[-.272,.002,dark]
    ],0,length,18)
    if(front&&length>.39){
      const keys=(u,v,d)=>rest(u,-.200+d,v)
      bezel(keys,.244,.037,.190,.058,.013,[
        [0,-.002],[.002,.001,0x181b20],[.003,.002,0x606469,satin],[.006,.002,dark]
      ],0x15171b)
      const driver=side===-1
      for(const x of driver?[.217,.27]:[.237])for(const v of driver?[.026,.048]:[.037]){
        bezel(keys,x,v,.042,.019,.004,[
          [0,.002],[.001,.004,dark],[.002,.008,0x41454a]
        ],0x242931,rubber,2)
        sweep(keys,[[v-.006,.0081,0xa8acb0],[v+.006,.0081,0xb2b9bb]],x-.012,x-.010)
      }
    }
  }

  // The passenger glove compartment sits behind the lower stitched ridge.
  const glove=(u,v,d)=>[u,base+v,fw+.259+d+wrap(u)*.80]
  bezel(glove,.23*w,-.258,.296*w,.195,.031,[
    [0,-.011],[.003,.019,dark],[.006,.022,0x32353a],[.012,.025,0x2d3036]
  ],0x1b1d21)
  bezel(glove,.225*w,-.197,.114,.032,.011,[
    [0,.026],[.003,.028,0x0a0c0e],[.006,.027,0x45494d,satin]
  ],0x15181c)

  // Low cushions and the console stay below all sight lines to the windows.
  // Keep the rear backrests under the same parcel shelf and head restraint
  // silhouettes used when checking visibility through the rear aperture.
  const bench=rear-.41
  for(const side of [-1,1]){
    const x=w*.229*side
    const backrest=(u,v,d)=>[u,v,bench-.019-.16*(.61*h-v)-d]
    seat(backrest,x,.445*h,.314*w,.336*h)
    seat((u,v,d)=>[u,.294*h-.067*v+d,bench-.365+v],x,0,.314*w,.597)
    // Webbing and small catches are confined to the lower backrest.
    const strap=(y,u,d)=>backrest(x+side*(.135*w+(y-.60*h)*.19+u),y,d)
    sweep(strap,[[-.023,.012,0x292c31],[-.021,.013,0x53565e,cloth],
      [.021,.013,0x393b40,cloth],[.023,.012,0x151619]],.289*h,.606*h)
    bezel((u,v,d)=>strap(v,u,d),0,.316*h,.057,.068,.011,
      [[0,.014],[.005,.022,0x53565b,satin]],0x121317)
  }
  seat((u,v,d)=>[u,v,bench-.06-d],0,.437*h,.143*w,.32*h)
  seat((u,v,d)=>[u,.29*h+d,bench-.37+v],0,0,.143*w,.59)
  seat((u,v,d)=>[u,.29*h-.10*v+d,v-.106],w*.23,0,w*.307,.548)
  const consoleTop=(u,v,d)=>[u,.36*h+d,v]
  bezel(consoleTop,0,-.08,.235,.836,.043,[
    [0,-.43],[.001,-.02,0x15171b],[.004,-.004,0x36393f],
    [.005,-.001,steel,satin],[.009,0,0x303438,satin]
  ],0x111417)
  bezel(consoleTop,0,.113,.226,.426,.032,[
    [0,.001],[.005,.046,0x25272d],[.015,.057,panel],[.018,.058,0x585960],
    [.021,.058,0x383b41]
  ],0x303237)
}

let neutralLeather
function leatherTex(textures) {
  if (textures?.leather) {
    const tex = new T.Texture(textures.leather)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.needsUpdate = true
    return tex
  }
  if (!neutralLeather) {
    neutralLeather = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)
    neutralLeather.wrapS = neutralLeather.wrapT = T.RepeatWrapping
    neutralLeather.needsUpdate = true
  }
  return neutralLeather
}

// Local coordinates keep the real photographic Nappa leather grain, perforations,
// thread and speaker holes registered to the car through head and vehicle movement.
export function trimMaterial(car, textures = null) {
  return new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,
    uniforms:{
      size:{value:new T.Vector3(car.w,car.h,car.l)},
      leatherMap:{value:leatherTex(textures)},
      outdoorEnv:worldLight.outdoorEnv,
      sunDirLocal:worldLight.sunDirLocal,
      alleyShade:worldLight.alleyShade,
    },
    vertexShader:`
      attribute float finish;
      varying vec3 albedo,local,eye,vNorm;
      varying float kind;
      void main(){
        local=position; albedo=color; kind=finish; vNorm=normal;
        vec4 p=modelMatrix*vec4(local,1.);
        eye=(cameraPosition-p.xyz)*mat3(modelMatrix);
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform vec3 size,sunDirLocal;
      uniform sampler2D leatherMap;
      uniform float outdoorEnv,alleyShade;
      varying vec3 albedo,local,eye,vNorm;
      varying float kind;
      float hash3(vec3 p){
        vec3 n=fract(p*vec3(.1031,.11369,.13787));
        n+=dot(n,n.yzx+19.19);
        return fract((n.x+n.y)*n.z);
      }
      float vnoise(vec3 p){
        vec3 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        float a=mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y);
        float b=mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y);
        return mix(a,b,f.z)-.5;
      }
      float triLeather(vec3 p, vec3 n){
        vec3 w=abs(n); w=pow(w,vec3(4.)); w/=max(w.x+w.y+w.z,1e-4);
        float sx=texture2D(leatherMap,p.zy).r;
        float sy=texture2D(leatherMap,p.xz).r;
        float sz=texture2D(leatherMap,p.xy).r;
        return sx*w.x+sy*w.y+sz*w.z-.5;
      }
      void main(){
        vec3 V=normalize(eye),dx=dFdx(local),dy=dFdy(local);
        // Smooth crease-aware vertex normal removes all faceted origami edges on seats & headrests!
        vec3 N=normalize(length(vNorm)>.01?vNorm:cross(dx,dy));
        N*=dot(N,V)<0.?-1.:1.;
        float pixel=max(length(dx),length(dy));
        vec3 pos=local/size;
        float aaFine=1.-smoothstep(.00035,.0032,pixel);
        float aaMid=1.-smoothstep(.001,.005,pixel);

        // Real photographic Nappa leather pebble grain & analytic bump gradient via triplanar texture
        vec3 lp=local*7.2;
        float l0=triLeather(lp,N);
        vec3 lGrad=vec3(
          triLeather(lp+vec3(.004,0,0),N)-l0,
          triLeather(lp+vec3(0,.004,0),N)-l0,
          triLeather(lp+vec3(0,0,.004),N)-l0
        )*2.6*aaFine;
        float grain=l0*aaFine+.22*vnoise(local*240.)*aaMid;
        float k=floor(kind+.5);
        float bumpAmt=(k==0.||k==8.?.42:k==3.?.35:k==1.?.16:0.);
        vec3 Np=normalize(N-lGrad*bumpAmt);
        vec3 R=reflect(-V,Np);
        float ndv=clamp(dot(Np,V),0.,1.);
        float edge=1.-ndv;
        float side=abs(pos.x);
        float skylight=.56+.44*smoothstep(.32,.62,pos.y);
        float window=.84+.16*smoothstep(.04,.35,side)-.18*smoothstep(.38,.448,side);
        float bounce=skylight*window*(.86+.18*Np.y-.10*Np.z-.10*abs(pos.z));
        float shine=.5+.5*cos(local.x*5.+local.z*3.2);
        float reflected=.15+.46*smoothstep(.12,.52,R.y)+.18*shine;
        vec3 c=albedo*bounce;

        // World-synced outdoor afternoon sunlight entering windshield & side windows
        vec3 sL=normalize(sunDirLocal);
        float windMask=smoothstep(.26,-.12,pos.z)*smoothstep(.30,.58,pos.y);
        float sideMask=smoothstep(.14,.40,side)*smoothstep(.34,.62,pos.y);
        float sunExpose=clamp(max(windMask,sideMask*.85),0.,1.)*(1.-alleyShade*.42);
        float sunDiff=max(dot(Np,sL),0.)*sunExpose;
        vec3 H=normalize(V+sL);
        float nh=max(dot(Np,H),0.);
        vec3 skyFill=mix(vec3(.24,.30,.38),vec3(.48,.62,.80),smoothstep(-.1,.7,Np.y))*skylight;

        if(outdoorEnv>.5){
          c=albedo*(bounce*.66+skyFill*.46+vec3(1.10,.98,.82)*sunDiff*.82);
        }
        if(k==2.){
          // Brushed satin aluminum / chrome vents, bezels & door handles
          float brush=vnoise(vec3(local.x*90.,local.y*1100.,local.z*1100.))*aaFine;
          float strip=1.-smoothstep(.04,.26,abs(R.y-.58));
          vec3 envTint=outdoorEnv>.5?mix(vec3(.28,.32,.36),vec3(.68,.78,.90),smoothstep(.0,.6,R.y)):vec3(.25,.27,.31);
          c=mix(c,vec3(.24,.26,.28),.18)*(.46+.85*reflected+brush*.18)
            +envTint*strip*(.55+.45*shine);
          if(outdoorEnv>.5){
            c+=vec3(1.15,1.06,.92)*pow(nh,44.)*(.38+.62*sunExpose)*(1.+brush*.25);
          }
        }else if(k==3.){
          // Soft Alcantara / woven A-pillar & headliner textile with velvet Fresnel
          c*=1.+.32*grain;
          vec3 velvet=outdoorEnv>.5?vec3(.028,.034,.044):vec3(.013,.014,.016);
          c+=velvet*pow(edge,2.4)*skylight;
        }else if(k==4.){
          // Perforated speaker grille & upper dash demister vents
          vec2 uv=(abs(N.x)>.7?local.zy:local.xz)*365.;
          uv.x+=.5*mod(floor(uv.y),2.);
          float d=length(fract(uv)-.5);
          float coverage=mix(smoothstep(.20,.36,d),.68,smoothstep(.0007,.0022,pixel));
          c*=.08+.94*coverage+.12*grain;
        }else if(k==5.){
          c=albedo*(outdoorEnv>.5?.82:1.);
        }else if(k>=6.&&k<7.5){
          // Raised contrast double-stitching thread catching light
          float t=(k==6.?local.x:local.z)*127.;
          float twine=1.-smoothstep(.19,.35,abs(fract(t)-.50));
          vec3 threadTint=outdoorEnv>.5?vec3(.38,.35,.31)*(1.+.45*sunDiff):vec3(.32,.29,.26);
          c+=threadTint*mix(twine,.50,smoothstep(.002,.005,pixel));
        }else{
          // Luxury Nappa leather (k=0) & perforated seat insert leather (k=8)
          float holeMask=1.;
          if(k>7.5){
            vec2 puv=(abs(N.y)>.6?local.xz:local.xy)*135.;
            puv.x+=.5*mod(floor(puv.y),2.);
            float pd=length(fract(puv)-.5);
            holeMask=mix(smoothstep(.14,.26,pd),.84,smoothstep(.0015,.0045,pixel));
          }
          float fres=.04+.96*pow(edge,4.2);
          float sheen=(.12+.88*fres)*reflected;
          c*=(1.+.34*grain)*(.38+.62*holeMask);
          if(outdoorEnv>.5){
            vec3 skyGlare=mix(vec3(.45,.56,.70),vec3(.92,.95,1.),smoothstep(.1,.7,R.y));
            float leatherSpec=pow(nh,28.)*(.06+.17*sunExpose)*holeMask;
            c+=(k==1.?.014:.062)*skyGlare*sheen*(1.+grain*.38)*holeMask
              +vec3(1.,.95,.86)*(k==1.?.25:1.)*leatherSpec;
          }else{
            c+=(k==1.?.011:.046)*vec3(.84,.89,1.)*sheen*(1.+grain*.45)*holeMask;
          }
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}
