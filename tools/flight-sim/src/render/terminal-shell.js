import * as T from 'three'
import {surfaceBatch} from './structures.js'
import {mesh} from './primitives.js'
import {stairs,levels,lifts,deckNames} from '../sim/terminal.js'

const steel=0xb2b7b9,metal=0x697983,white=0xe2e1da,dark=0x1b3040,black=0x17202a,led=0xfff0ce
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
function rectangles(level,add){
  const xs=[-54,-43,-39,25,29,54],ds=[0,19,31,64,76,96]
  for(let i=1;i<xs.length;i++)for(let j=1;j<ds.length;j++){
    const l=xs[i-1],d=ds[j-1],r=xs[i],v=ds[j]
    if(stairs.some(([x,z,i])=>i===level&&x-1===l&&z===d))continue
    add(l,d,r,v)
  }
}
// The light field includes only local occlusion. Moving shadows and
// mirror images use the same scene geometry as the main view.
export function concourseFloor(root,level,tile,night){
  const c=document.createElement('canvas')
  c.width=2048;c.height=2048
  const g=c.getContext('2d')
  g.scale(2048/108,2048/96);g.translate(54,0)
  g.fillStyle=level===0?'#918e89':night?'#9b9189':'#bfb9af'
  g.fillRect(-54,0,108,96)
  function glow(x,d,w,h,color){
    g.save()
    g.translate(x,d);g.scale(w,h)
    const pool=g.createRadialGradient(0,0,.016,0,0,1)
    pool.addColorStop(0,color)
    pool.addColorStop(1,'transparent')
    g.fillStyle=pool;g.fillRect(-1,-1,2,2);g.restore()
  }
  for(let x=-50;x<54;x+=9)for(let d=4;d<96;d+=8)
    glow(x,d,5.7,5.1,'rgba(255,230,193,.17)')
  for(const side of [-1,1])glow(54*side,48,4,118,'rgba(7,16,27,.47)')
  glow(0,0,140,2.91,'rgba(13,22,29,.48)')
  if(level===2){
    for(const x of [-42,-17,13])glow(x,19.68,13,6,'rgba(246,183,115,.42)')
    for(const x of [-36,-12,12,36])glow(x,62,13,5,'rgba(24,27,30,.38)')
  }
  if(level)glow(0,96,126,10,night?'rgba(8,15,35,.45)':'rgba(206,231,253,.49)')
  const shade=(x,d,w,l,yaw=0)=>{
    if(typeof yaw!=='number'||!w||!l)return
    if(w>.044&&l>.044){
      glow(x,d,.77*w+.45,.71*l+.48,'rgba(7,11,25,.36)')
      if(Math.min(w,l)<.8)glow(x,d,.69*w+.15,.69*l+.15,'rgba(10,15,22,.39)')
    }
    g.save();g.translate(x,d);g.rotate(yaw)
    for(const [r,alpha] of [[.24,.026],[.14,.049],[.077,.12],[.031,.43]]){
      g.fillStyle='rgba(24,27,34,'+alpha+')'
      g.fillRect(-w/2-r,-l/2-r,w+r*2,l+r*2)
    }
    g.restore()
  }
  const finish=()=>{
    const map=new T.CanvasTexture(c)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
    const sheet=surfaceBatch()
    rectangles(level,(l,d,r,v)=>{
      const a=(l+54)/108,b=(r+54)/108,u=1-d/96,t=1-v/96
      sheet.quad([l,0,-d],[r,0,-d],[r,0,-v],[l,0,-v],0xffffff,[a,u,b,u,b,t,a,t])
    })
    const m=new T.MeshStandardMaterial({map,roughness:level===0?.69:.46,envMapIntensity:.38})
    const polish={on:{value:0},image:{value:null},size:{value:new T.Vector2()}}
    m.customProgramCacheKey=()=>String(level)
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{glaze:polish.on,refl:polish.image,pixels:polish.size,rock:{value:tile}})
      s.vertexShader='varying vec2 loc;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nloc=vec2(position.x,-position.z);')
      s.fragmentShader='varying vec2 loc; uniform vec2 pixels; uniform float glaze; uniform sampler2D rock,refl;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 plane=vec2(loc.x-12.,-92.-loc.y);
        vec2 uv=plane/1.2;
        float fw=clamp(.5*length(fwidth(uv)),.0003,.25);
        vec2 seams=abs(fract(uv+.5)-.5);
        float joint=(1.-smoothstep(.0007,.0044+fw,min(seams.x,seams.y)))*min(1.,.0065/fw);
        vec3 grain=texture2D(rock,plane/1.72).rgb;
        vec2 slab=floor(uv);
        float tileShade=fract(sin(dot(slab,vec2(3.57,45.7)))*143.);
        float polishVariation=texture2D(rock,plane/6.9+vec2(.064*tileShade,.074)).r;
        float scuff=smoothstep(.394,.692,polishVariation);
        vec3 base=grain*.82+.329+.089*tileShade-.274*joint;
        base*=mix(vec3(.934,.942,.955),vec3(1.064,1.04,1.),scuff);
        ${level===1?`
        // A dark stone surround follows the safety line at radius 3.706.
        float hall=1.-smoothstep(7.62,8.,abs(loc.y-52.));
        vec2 delta=abs(vec2(abs(loc.x)-17.,loc.y-52.));
        float edge=length(vec2(max(delta.x-10.5,0.),delta.y));
        float reveal=1.-smoothstep(3.88-fw,3.88+fw,edge);
        float lead=1.-smoothstep(.49-fw,.49+fw,abs(abs(loc.x)-2.56));
        float graphite=max(reveal,hall*lead);
        vec3 fleck=texture2D(rock,plane/1.09).rgb;
        base=mix(base,vec3(.524,.558,.574)+grain*.66+fleck*.302-.31*joint,hall);
        base*=mix(vec3(1.),vec3(.16,.183,.206),graphite);`:''}
        float across=min(abs(loc.y-85.),abs(loc.y-16.7));
        float line=abs(min(abs(loc.x),across)-2.55);
        float border=1.-smoothstep(.083-fw*.45,.087+fw*.45,line);
        float brass=(1.-smoothstep(.009,.011+fw,abs(line-.057)))*min(1.,.023/fw);
        ${level===1?'border*=1.-hall;brass*=1.-hall;':''}
        vec3 ink=mix(vec3(1.),vec3(.234,.286,.287),border);
        vec3 bounce=vec3(.246,.212,.169);
        float pools=.5+.5*cos(.7854*loc.y);
        float aisle=.5+.5*cos(.698*loc.x-3.14159);
        base*=.884+.16*aisle;
        outgoingLight=(outgoingLight+diffuseColor.rgb*bounce*(.94+.38*pools))*base*ink;
        ${level===0?`
        if(loc.y<52.){
          // Match the three rows and pitch of the strips in transport().
          float dx=max(0.,abs(loc.x-clamp(floor(loc.x/8.075+.5),-6.,6.)*8.075)-1.39);
          float dz=min(abs(loc.y-10.93),min(abs(loc.y-28.8),abs(loc.y-40.8)));
          float poolB=exp(-.1*dx*dx-.145*dz*dz);
          vec3 dye=mix(vec3(.624,.68,.753),vec3(1.217,1.145,1.03),poolB);
          outgoingLight*=mix(dye,vec3(1.),smoothstep(48.,52.,loc.y));
        }`:''}
        outgoingLight=mix(outgoingLight,vec3(.48,.354,.187),brass);
        if(glaze>.001){
          vec2 p=gl_FragCoord.xy/pixels;
          float angle=clamp(abs(dot(normalize(vViewPosition),normal)),.0,1.);
          float blur=1.38-.51*scuff+(.49+grain.g)*angle+log2(float(textureSize(refl,0).x)/480.);
          vec3 sceneColor=textureLod(refl,vec2(p.x,1.-p.y)+.005*(grain.rg-.45),max(.0,blur)).rgb;
          float weight=(.104+.227*pow(1.-angle,3.))*(1.-.75*joint)*(.75+.43*scuff);
          weight*=1.-.19*clamp((grain.g-.42)*1.8,-.39,.41);
          weight*=mix(.87,1.,smoothstep(1.5,8.,loc.y));
          // A less polished finish by the food counter.
          ${level===2?'weight*=1.-.37*(1.-smoothstep(7.7,8.5,abs(loc.x-12.5)))*smoothstep(19.,20.5,loc.y)*(1.-smoothstep(32.7,33.2,loc.y));':''}
          outgoingLight=mix(outgoingLight,sceneColor,weight*glaze);
        }
        #include <opaque_fragment>`)
    }
    const floor=mesh(root,sheet.geometry(),m)
    floor.name='Terminal stone '+level
    floor.receiveShadow=true
    return polish
  }
  return {shade,finish}
}

function doors(k,height){
  const {box,sign,animate,hk}=k
  for(const x of [0,-32,32]){
    for(const s of [-1,1]){
      box(x+s*3,1.767,96,.171,3.534,.356,steel,'alloy')
      animate(({box})=>{
        box(0,1.658,0,2.997,3.294,.023,0x8db7bd,'glass')
        for(const e of [-1,1])box(e*1.476,1.67,0,.052,3.314,.068,metal,'alloy')
        for(const h of [.11,.916,3.22])box(0,h,0,2.97,h===.916?.067:.154,.051,steel,'alloy')
        return (obj,t,w)=>{
          const dist=Math.hypot(Math.max(0,Math.abs(w.x+12-x)-2.45),w.z+188)
          obj.position.set(x+s*(1.493+2.935*ease((3.4-dist)/2)),0,-95.94)
        }
      })
    }
    box(x,3.527,96,6.1,.417,.439,black)
    box(x,3.338,96,.458,.116,.477,dark,'alloy')
    box(x,(height+3.76)/2,96,6,height-3.76,.055,0xb1dbdf,'glass')
    for(const s of [-1,1]){
      const exterior=height>7
      const main=exterior?(hk?'離港大堂':'出発ロビー'):(hk?'到達大堂':'到着ロビー')
      sign(x,3.544,96+s*.224,5.94,.35,(x<0?'01':x>0?'03':'02')+'   /   '+(s>0?main+(exterior?'   Departures':'   Arrivals'):'出口    Exit'),'',s>0?'N':'S')
    }
  }
}
function walls(k,level,h){
  const {box,post}=k
  const facade=(l,r,d,y=0)=>{
    const n=Math.ceil((r-l)/3.25),w=(r-l)/n
    for(let i=0;i<n;i++){
      const u=l+i*w
      box(u+w/2,(h+y)/2,d,w,h-y,.035,0xbde6ee,'glass')
      box(u,(h+y)/2,d,.10,h-y,.277,metal,'alloy')
      for(const dy of [.16,1.026,3.51,6.84])if(dy<h-y)
        box(u+w/2,y+dy,d,w,.103,.174,steel,'alloy')
      if(i%3===0)post(u,(h+y)/2,d,.293,h-y,white)
    }
  }
  if(level){
    for(const [a,b] of [[-54,-35],[-29,-3],[3,29],[35,54]])facade(a,b,96)
    doors(k,h)
    // The kerb continues around the bend, behind the terminal wings.
    for(const s of [-1,1]){
      box(s*91,-.165,104,74,.282,16,0x3a414a)
      box(s*91,-.035,99.44,74,.082,6.9,0xbdbab2,'stone')
      box(s*91,.42,111,74,.884,.32,0x9b9d9d)
      box(s*91,3.82,83,74,9.47,26,0x566977,'alloy')
      box(s*88,5.33,99.57,68,.29,7.1,steel,'alloy')
      for(let i=0;i<12;i++){
        const u=s*(57+i*6)
        box(u,.003,106.6,2.75,.022,.14,white)
        post(u,2.62,101.67,.32,5.24,steel)
        box(u,5.16,99.64,5.732,.055,.174,led,'lit')
        if(i%2===0){
          post(u,3.6,111,.127,7.2,metal)
          box(u,7.19,110.12,.125,.114,1.92,metal)
          box(u,7.1,109.42,.28,.053,.73,led,'lit')
        }
        for(let j=0;j<3;j++)box(u,j*2.65+1.63,96.047,5.823,2.14,.071,0x294457,'alloy')
      }
    }
    // A low service parapet behind the kerb.
    box(0,-.36,103.8,108,.634,15.6,0x808182)
    box(0,.484,111.46,108,1.185,.302,metal,'alloy')
  }else box(0,h/2,96,108,h,.3,metal)
  if(level===2){
    facade(-54,-32,0);facade(36,54,0)
    // The existing gate shop returns run 6 m beyond the floor joint.
    // Line the same opening, keeping the 6.62 m through path clear.
    box(0,.003,0,7.55,.006,.145,steel,'brushed')
    for(const s of [-1,1]){
      box(0,.007,.044*s,7.55,.003,.019,black,'rubber')
      for(let j=0;j<6;j++){
        const d=-j-.5
        box(3.736*s,1.087,d,.067,1.963,.99,0xf1eddf,'terrazzo')
        box(3.736*s,.056,d,.092,.112,.996,metal,'brushed')
        for(let k=0;k<8;k++)box(3.717*s,3.673,d-.443+k*.125,.105,3.006,.087,0xefdcc5,'oak')
      }
      box(3.668*s,2.125,-3,.084,.049,6,led,'lit')
      box(3.644*s,1.006,-3,.085,.086,5.95,steel,'brushed')
      for(const d of [-.09,-5.91])box(3.663*s,2.619,d,.239,5.238,.163,steel,'brushed')
    }
    for(let j=0;j<8;j++)box(0,5.218,-.375-j*.75,3.88,.056,.735,0xfff7e4,'oak')
    box(0,4.42,-3.839,7.47,1.49,.021,0x14293c)
    // Only the gate identifier is repeated in the inner reveal.
    for(const s of [-1,1]){
      box(s*2.535,4.43,-3.805,2.36,1.413,.062,0x243549,'brushed')
      for(let j=-5;j<=5;j++)box(2.535*s,4.419+j*.113,-3.756,2.155,.043,.085,0x586973,'brushed')
    }
    k.sign(0,4.418,-3.795,2.239,1.183,'G0'+(k.a.ground.stand+1),'','N',0xfac34a,0x142a39)
    for(const [a,b] of [[-32,-3.77],[3.77,36]])box((a+b)/2,h/2,0,b-a,h,.245,white)
    // Slotted ventilation panels and a continuous warm cove above the way out.
    for(const [a,b] of [[-32,-3.77],[3.77,36]]){
      const x=(a+b)/2,w=b-a
      box(x,4.6,.204,w,8.74,.168,0xb0aaa0,'terrazzo')
      for(let i=0;i<Math.ceil(w/1.82);i++)box(a+.028+i*1.82,2.26,.296,.024,4.52,.015,metal)
      box(x,4.61,.28,w,.33,.28,dark)
      box(x,4.444,.412,w,.052,.12,led,'lit')
      for(let i=a+.07;i<b;i+=.268)box(i,6.8,.297,.114,4.13,.209,0xf4e9d7,'oak')
      for(const v of [x-6.2,x+6.2]){
        box(v,1.31,.329,2.12,2.62,.124,metal,'alloy')
        for(const s of [-1,1]){
          box(v+s*.497,1.29,.41,.967,2.48,.06,0xc0c6c6,'alloy')
          box(v+s*.366,1.61,.453,.137,.601,.041,0x233241)
          box(v+s*.145,1.074,.495,.035,.51,.097,steel,'alloy')
        }
        k.sign(v,2.83,.44,1.4,.26,'STAFF ONLY','','N')
      }
    }
    box(0,7.15,0,7.55,3.73,.245,white)
    box(0,4.32,.29,7.32,1.33,.198,dark)
    k.sign(0,4.29,.185,6.723,1.018,k.hk?'商店  ·  餐飲':'ショップ   レストラン','Shopping   ·   Dining','S')
    k.sign(0,4.32,.393,7.21,1.216,k.hk?'前往登機口    ↑':'搭乗口    ↑','G0'+(1+k.a.ground.stand)+'     Boarding gate','N')
  }else box(0,h/2,0,108,h,.245,white)
  for(const s of [-1,1]){
    box(s*54,h*.5,48,.23,h,96,level?0xc2c6c4:0x707777)
    box(s*53.86,.141,48,.091,.282,96,metal,'alloy')
    for(let j=0;j<24;j++){
      const d=j*4+2
      box(s*53.85,h*.5,d,.085,h,3.978,level?0xe8e5dd:0x8b9395,'polymer')
      if(j%2===0)post(s*53.73,h*.5,d,.332,h,steel)
      if(level){
        box(s*53.74,2.11,d,.089,3.91,3.964,0xe7e4dc,'terrazzo')
        box(s*53.61,3.87,d,.23,.315,4,metal,'alloy')
        box(s*53.54,3.72,d,.12,.046,3.946,led,'lit')
        if(level===2)for(let l=0;l<5;l++)box(s*53.72,4.45+l*.54,d,.11,.452,3.992,0xceb699,'oak')
      }
    }
  }
}

// L1 covers the column lines with primary girders at 44 and 60 m.
// The secondary ribs stop at the reveals. No lowered soffit crosses a well.
export function reclaimRoof(k,h){
  const {box}=k
  for(const d of [44,60]){
    box(0,h-.292,d,108,.582,.925,0xd8d5cb,'girder')
    for(let i=-11;i<=11;i++){
      const x=(4*i+.5)*1.13,z=d+(d===44?.635:-.635)
      box(x,h-.178,z,.181,.128,.184,0x40484e,'alloy')
      box(x,h-.244,z,.137,.014,.129,0xfff4dd,'lit')
    }
    for(const s of [-1,1])box(0,h-.498,d+s*.465,108,.021,.032,0xb3afaa,'brushed')
  }
  for(let i=-47;i<=47;i++){
    const x=i*1.13,span=15.08
    box(x,h-.126,52,.188,.251,span,0xddd9cf)
    box(x,h-.074,52,.314,.128,span,0xc0c1bc)
    box(x,h-.258,52,.196,.026,span,0xd5d7d5)
    if(i===47||Math.abs((i+48)%4-1.5)>1)continue
    // Staggered linear lamps between acoustic baffles, on a continuous rail.
    const centre=x+.565
    box(centre,h-.105,52,.286,.054,span,0x36414a,'alloy')
    for(const offset of [-.121,.121])
      box(centre+offset,h-.151,52,.035,.047,span,0xa8aaab,'brushed')
    for(let j=-4;j<=4;j++){
      const d=52+j*1.66
      box(centre,h-.146,d,.193,.035,1.554,0xfff5e7,'lit')
      box(centre,h-.152,d+.794,.215,.041,.039,0x42454b)
    }
  }
}
function ceiling(k,level,h){
  const {box,post,tube}=k
  if(level===2){
    // Six shallow vaults. Veneer strips are interleaved with roof glazing.
    for(let bay=-3;bay<3;bay++){
      const x=bay*18+9
      for(let i=-18;i<18;i++){
        const dx=i*.5+.25,y=9.13-1.387*(dx/9)**2
        const pane=Math.abs(dx)<1.53
        box(x+dx,y,48,.49,pane?.11:.281,96,pane?0xc4edff:0xffe0bb,pane?'glass':'walnut')
        if(pane)box(x+dx-.25,y-.058,48,.052,.13,96,steel)
      }
      for(let d=0;d<=96;d+=8){
        for(let i=-6;i<6;i++){
          const p=t=>[x+t*1.5,8.782-1.387*(t/6)**2,d]
          tube(p(i),p(i+1),.315,white)
          if(i%2===0)tube(p(i),[x+i*1.5,7.21,d],.047,steel)
        }
        box(x,7.23,d,18,.171,.241,0xc7cdcf,'alloy')
      }
      for(const s of [-1,1]){
        const u=x+s*4.7
        box(u,7.047,48,.247,.171,96,dark,'alloy')
        box(u,6.952,48,.189,.031,95.95,led,'lit')
        for(let i=0;i<12;i++)box(u,6.933,4+i*8,.239,.021,.06,black)
      }
    }
    for(const s of [-1,1]){
      for(const d of [8,24,40,56,72,88]){
        const x=s*53.52
        post(x,3.658,d,.512,7.316,0xd9dcde)
        tube([x,5.2,d],[x-3.74*s,7.31,d],.254,metal)
      }
    }
    for(let i=-3;i<=3;i++)for(const d of [0,96])if(i&&!(d===96&&Math.abs(i)===2))post(i*18,3.703,d,.441,7.406,white)
  }else{
    rectangles(level+1,(a,d,b,f)=>box((a+b)/2,h+.14,(d+f)/2,b-a,.28,f-d,level?0x68747a:0x888887))
    if(!level){
      for(let u=-50;u<54;u+=8){
        const length=u===-42?64:96
        box(u,h-.197,length/2,.436,.397,length,0x989997,'stone')
        for(const s of [-1,1])tube([u+s*.33,h-.253,0],[u+s*.33,h-.253,length],.081,s<0?0x942c23:0x5d666c)
      }
    }
    if(level)reclaimRoof(k,h)
    for(let u=-52;u<54;u+=4)for(let d=2;d<96;d+=4){
      const hole=stairs.some(([x,z,i])=>i===level+1&&Math.abs(x+1-u)<4&&Math.abs(z+6-d)<8)
      if(hole)continue
      if(level){
        box(u,h-.04,d,3.979,.069,3.982,white,'polymer')
        if(d>44&&d<60)continue
        for(let i=-3;i<=3;i++)box(u+i*.5,h-.087,d,.02,.024,3.926,0x8d9598)
      }
      if(d%8===2){
        box(u,h-.13,d,3.15,.107,.24,metal)
        box(u,h-.19,d,3.043,.022,.18,led,'lit')
      }
    }
  }
}
function shaft(k,level,h){
  const {box,post,round,animate,sign}=k
  for(const pos of lifts){
    const [u,d,low]=pos
    if(level<low)continue
    box(u,h/2,d-1.44,3.05,h,.102,0xbea990,'oak')
    box(u,h/2+1.32,d+1.404,3.09,h-2.64,.15,dark,'alloy')
    for(const s of [-1,1]){
      box(u+s*1.469,h/2,d,.114,h,2.85,metal,'alloy')
      box(u+s*1.19,1.321,d+1.397,.715,2.642,.183,0x9ba1a4,'brushed')
      animate(({box})=>{
        box(0,1.27,0,.888,2.54,.067,0xd7dfe1,'brushed')
        box(s*.432,1.27,0,.023,2.54,.081,dark)
        return (obj,t,w)=>{
          const active=w.ride?.lift===pos
          const r=active?t-w.ride.at:0
          let open=active?1-ease((r-.93)/.51)+ease((r-4.94)/.51):0
          if(active&&level!==w.ride.from&&level!==w.ride.to)open=0
          obj.position.set(u+s*(.45+.86*open),0,-d-1.329)
        }
      })
    }
    round(u+1.146,1.206,d+1.503,.167,.473,.052,black,'polymer')
    for(const y of [1.144,1.289])round(u+1.146,y,d+1.54,.079,.081,.022,led,'lit')
    sign(u,2.92,d+1.487,2.44,.436,deckNames[level]+'    電梯   Lift','','N')
    box(u,2.6,d,2.82,.12,2.73,led,'lit')
    for(const s of [-1,1])post(u+s*1.434,h/2,d-1.4,.115,h,white)
  }
}
export function shell(k,level){
  const h=[4.35,5.2,9][level]
  ceiling(k,level,h)
  shaft(k,level,h)
  walls(k,level,h)
}
