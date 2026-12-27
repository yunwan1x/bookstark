import {markings,cabGlass} from './terminal-underground.js'
import {car,passing} from './terminal-traffic.js'
import {street} from './terminal-curb.js'
import {coach} from './terminal-coach.js'
// L1 kerbside and the two B1 rail termini flanking the car-park passage.
// In plan +d points inland. The station is entered walking towards smaller d.
const ink=0x132338,steel=0x81919d,silver=0xbec7c9,ivory=0xe6e4da,coal=0x1b2228
const windowTint=0xb4ced9,blue=0x19689a,teal=0x136c70,amber=0xffbf37
const white=0xfff1d5,red=0xc53931,mint=0x66f4ba,black=0x10191f
const steelSkin='brushed',paintwork='lacquer',glazing='glazing',alloy='alloy',rubber='rubber',lit='lit',poly='polymer'
const sides=[-1,1],pi=Math.PI
const words=(k,hk,jp)=>k.hk?hk:jp
const installations=[]
function place(u,d,w,l,build){
  installations.push({rect:[u,d,w/2,l/2],build:k=>build(k,u,d)})
}
function overhead(k,u,d,w,a,b,back='',en='',y=3.12,bg=ink){
  for(const s of sides)k.post(u+s*(w*.5-.22),(4.35+y)/2,d,.047,4.35-y,steel)
  k.box(u,y,d,w,.739,.168,black,alloy)
  k.sign(u,y,d+.088,w-.062,.685,a,b,'N',bg)
  k.sign(u,y,d-.088,w-.062,.685,back||a,back?en:b,'S',back?ink:bg)
  k.box(u,y-.371,d,w-.19,.024,.082,white,lit)
}
function info(k,u,d,w,y,side=1){
  const h=w*9/16
  k.round(u,y,d,w+.104,h+.105,.16,coal,poly)
  k.screen(u,y,d+side*.084,w,h,'rail',side>0?'N':'S')
  k.box(u-w*.45,y-h*.5-.026,d+side*.082,.048,.013,.007,mint,lit)
}

// L1 walking stops at d=102.72. Low street furniture and vehicles stay
// entirely beyond it. The suspended signs share the underside of L2.
export function pickup(k){
  // Jointed stone apron, drainage slot and a warning strip at the kerb.
  k.box(0,.003,99.514,108,.006,7.028,0xb8b7b1,'stone')
  for(let i=-17;i<=17;i++)k.box(i*3,.007,99.506,.014,.004,7.009,steel)
  for(const d of [98.34,100.69])k.box(0,.007,d,108,.004,.014,steel)
  k.box(0,.009,102.486,108,.014,.307,0xe8bd53,rubber)
  for(const d of [102.398,102.486,102.574])k.box(0,.019,d,108,.008,.028,amber)
  k.box(0,.009,102.919,108,.015,.168,coal)
  for(const d of [102.865,102.918,102.971])k.box(0,.019,d,108,.008,.021,silver,alloy)
  k.box(0,.061,103.12,107.98,.122,.214,silver,'stone')
  k.box(0,.127,103.121,107.98,.014,.137,amber)
  for(let j=-12;j<=12;j++)if(j)k.box(j*4.22,.023,107.37,2.46,.01,.103,ivory)
  // A hatched no-stopping box faces the parapet, not a crosswalk.
  for(const s of sides){
    k.box(0,.026,105.172+s*1.624,5.63,.01,.077,amber)
    k.box(2.776*s,.026,105.172,.077,.01,3.248,amber)
  }
  for(let i=-4;i<=4;i++){
    const x=i*.81,mid=Math.sign(x)*Math.max(0,(Math.abs(x)+1.599-2.744)*.5)
    k.box(x-mid,.026,105.172+mid,.081,.01,Math.SQRT2*(3.198-2*Math.abs(mid)),amber,'matte',pi/4)
  }
  for(const s of sides){
    const u=s*32
    const title=s===1?words(k,'的士','タクシー'):words(k,'巴士','バス')
    const sub=s===1?'Taxi':'Airport bus'
    k.box(u,3.056,102.756,6.691,.963,.222,ink,alloy)
    k.sign(u,3.056,102.639,6.604,.894,title,sub)
    k.sign(u,3.056,102.873,6.604,.894,words(k,'抵港大堂','到着ロビー'),'Arrivals','N')
    for(const sign of sides)k.post(u+2.741*sign,4.334,102.756,.063,1.731,silver)
    for(let i=0;i<10;i++){
      const x=s*(4.45+i*5.157)
      k.post(x,.518,103.186,.193,.887,steel)
      k.post(x,.815,103.186,.197,.103,amber,lit)
      k.post(x,.957,103.186,.198,.066,coal,rubber)
    }
    for(let i=0;i<2;i++){
      const x=s*((s<0?16.35:19.92)+i*15.65)
      k.post(x,1.555,103.166,.092,3.016,steel)
      k.round(x,2.735,103.166,1.262,1.179,.131,ink,alloy)
      k.sign(x,2.735,103.092,1.213,1.114,(s===1?'T':'A')+(i+1),sub,'S',ink,amber)
    }
  }
  for(const d of [99.27,104.51,109.51]){
    k.box(0,4.724,d,108,.302,.506,steel,alloy)
    for(let j=-6;j<=6;j++)k.box(8.231*j,4.561,d,4.773,.032,.11,white,lit)
  }
  for(let j=0;j<6;j++)car(k,9.541+j*7.134+.227*Math.sin(1.899*j),105.085+.097*Math.sin(j*1.47),pi/2,j,true)
  coach(k,-23.27,105.105,1)
  coach(k,-38.92,105.105,2)
  street(k,1)
  passing(k,1)
}

// Car park. Keep an unobstructed pedestrian strip through all four banks.
// Lines are in the floor layer. Wheel stops and occupied bays are solid.
const pitch=2.79
const rows=[5,17.1,22.9,35]
function bollard(k,u,d){
  k.post(u,.039,d,.355,.078,coal)
  k.post(u,.56,d,.135,.964,steel,steelSkin)
  k.post(u,1.054,d,.143,.024,black,rubber)
  for(const a of sides)for(const b of sides)k.post(u+a*.092,.086,d+b*.092,.031,.016,silver)
  for(const y of [.779,.939])k.post(u,y,d,.14,.076,amber)
}
function payPoint(k,u,d){
  k.box(u,.154,d,1.064,.306,.83,steel,alloy)
  k.round(u,1.08,d,.973,1.72,.776,silver,poly)
  k.box(u,1.233,d+.392,.881,1.039,.031,ink)
  k.sign(u,1.42,d+.411,.766,.45,words(k,'繳費','精算'),'Parking payment','N',blue)
  k.box(u,.949,d+.42,.437,.089,.046,black)
  k.box(u,.95,d+.447,.321,.016,.011,mint,lit)
  k.box(u,.56,d+.389,.625,.17,.045,coal,rubber)
  k.box(u,1.896,d+.068,1.071,.142,.876,blue)
  k.box(u,1.816,d+.479,.891,.016,.041,white,lit)
  k.round(u,.815,d+.419,.276,.126,.045,black,poly)
  k.box(u,.819,d+.446,.185,.059,.013,teal,paintwork)
  for(const a of sides){
    k.box(u+a*.329,.859,d+.416,.147,.222,.051,silver,steelSkin)
    for(let i=-1;i<=1;i++)k.box(u+a*.329,.857+i*.041,d+.444,.107,.013,.007,coal)
  }
  for(let i=-4;i<=4;i++)k.box(u+i*.061,.56,d+.413,.038,.103,.011,steel,alloy)
}
for(const s of sides){
  for(let row=0;row<rows.length;row++){
    const d=rows[row],dir=row%2?1:-1
    for(let j=0;j<16;j++){
      const u=s*(6.3+j*pitch)
      const key=(row*71+j*43+(s+1)*13)%103
      if(key%5<=1){
        place(u,d,2.064,4.646,k=>car(k,u,d,dir>0?0:pi,key))
      }
      place(u,d+dir*2.036,1.785,.184,k=>{
        const z=d+dir*2.036
        k.round(u,.063,z,1.785,.126,.184,coal,rubber)
        for(const a of sides)k.post(u+a*.326,.127,z,.066,.012,silver)
        for(const end of sides)k.box(u+end*.616,.128,z,.344,.011,.172,amber)
      })
    }
  }
  for(const d of [5,17,23,35,45])place(3.99*s,d,.355,.355,bollard)
  for(const x of [5.92,19.87,33.82,47.77])for(const d of [20,42.795]){
    place(s*x,d,1.024,1.024,(k,u)=>{
      const tint=s>0?teal:blue
      k.box(u,2.09,d,.861,4.18,.861,0xb7b7ae,'stone')
      k.box(u,.462,d,1.02,.924,1.02,coal,rubber)
      for(const h of [.239,.626])k.box(u,h,d,1.024,.149,1.024,amber)
      k.box(u,2.111,d,.873,1.752,.873,tint)
      for(const sign of sides)k.sign(u,2.171,d+sign*.442,.816,1.153,s>0?'B':'A','B1',sign>0?'N':'S',tint)
      k.box(u,4.118,d,2.02,.441,1.917,steel)
    })
  }
  place(s*5.9,47.81,1.071,1.012,payPoint)
}
// The end wall is set back from the first bank of wheel stops.
for(const s of sides)place(s*27.75,.237,52.2,.442,(k,u)=>{
  const tint=s>0?teal:blue
  k.box(u,.587,.198,52.2,1.174,.171,steel,steelSkin)
  k.box(u,1.544,.207,52.2,.761,.196,tint)
  k.box(u,1.199,.315,52.2,.043,.024,white,lit)
  for(let i=0;i<8;i++){
    const x=s*(3.375+i*6.73)
    k.box(x,3.123,.171,6.705,2.419,.162,0xd3d2c8,'terrazzo')
    k.box(x,2.926,.264,4.387,.893,.093,steel,steelSkin)
    k.box(x,2.926,.322,4.235,.758,.045,coal)
    for(let j=-2;j<=2;j++)k.box(x,2.926+j*.14,.375,4.23,.079,.092,0x717d83)
    const zone=s>0?'B':'A'
    k.sign(s*(6.3+(.5+2*i)*pitch),1.601,.312,2.553,.541,
      zone+(i*2+1)+'   /   '+zone+(i*2+2),'','N',tint)
  }
})
function garage(k){
  if(k.root)markings(k.root,rows,pitch)
  for(const d of rows){
    const dir=d===5||d===22.9?-1:1
    for(const s of sides){
      for(let j=0;j<=16;j++)k.box(s*(6.3+(j-.5)*pitch),.012,d,.062,.015,5.241,ivory)
      k.box(s*(6.3+7.5*pitch),.012,d+dir*2.59,pitch*16,.015,.075,ivory)
    }
  }
  for(const s of sides){
    k.box(s*3.241,.014,26,.088,.017,51,amber)
    for(let j=0;j<11;j++)k.box(s*3.069,.014,1.625+4.725*j,.046,.017,2.363,ivory)
  }
  for(const d of [11.04,28.929,39.857,47.876]){
    for(let j=-4;j<=4;j++)k.box(.597*j,.013,d,.341,.014,4.141,0xc2c1b7)
    for(const s of sides){
      const x=15.12*s
      k.box(x,.012,d,3.53,.018,.169,ivory)
      for(const a of sides)k.box(x+1.381*s,.012,d+a*.359,1.187,.018,.171,ivory,'matte',-a*s*.65)
    }
  }
  for(const d of [10.93,28.8,40.8]){
    k.box(0,3.986,d,107.8,.48,.584,0xb1b1ac,'stone')
    for(const z of [-.481,.481]){
      k.tube([-53.8,3.893,d+z],[53.8,3.893,d+z],.131,z<0?red:steel)
      for(let i=-5;i<=5;i++){
        const x=i*9.273
        k.box(x,3.792,d+z,.103,.064,.493,steel,alloy)
        k.post(x,4.044,d+z*1.354,.031,.431,silver)
        k.tube([x-.117,3.893,d+z],[x+.117,3.893,d+z],.158,z<0?0xaa492d:ink)
      }
    }
    for(let i=-6;i<=6;i++){
      const x=i*8.075
      k.box(x,3.704,d,3.456,.103,.214,steel,steelSkin)
      k.box(x,3.623,d,3.317,.068,.139,white,lit)
    }
  }
  overhead(k,0,47.095,7.46,words(k,'停車場    ↑','駐車場    ↑'),'Car park     A   /   B',
    words(k,'客運大樓    ↑','ターミナル    ↑'),'Terminal')
  for(const s of sides)overhead(k,15*s,39.915,6.481,s>0?'←   B':'A   →',
    words(k,'泊車區','駐車区画'),s>0?'B   →':'←   A','B1',3.14,s>0?teal:blue)
}

// Two stub-end tracks. The trackbed and half-height platform barrier occupy
// the same strip. The centre passage leads between the buffers to parking.
const cars=[10.12,24.57,39.02],windowPitch=1.697
function railcar(k,u,d,color,end){
  const l=14.131
  k.round(u,.248,d,l,.415,2.801,coal,rubber)
  k.round(u,.736,d,l,.784,2.906,silver,steelSkin)
  k.box(u,2.581,d,l-.12,.221,2.714,0xd8d2bc)
  k.box(u,1.858,d, l-.17,1.374,.083,0x576870)
  for(const sign of sides)k.box(u+sign*6.925,1.906,d,.193,1.507,2.716,coal)
  k.box(u,2.459,d+.751,l-.421,.032,.211,white,lit)
  k.round(u,2.941,d,l,.572,2.909,ivory,paintwork)
  k.round(u,3.346,d,9.562,.284,2.168,steel,alloy)
  for(let j=-7;j<=7;j++)k.box(u+.517*j,3.464,d,.261,.062,1.956,0x47525a,alloy)
  for(const side of sides){
    const z=d+side*1.44,face=side>0?'N':'S'
    k.box(u,1.088,z,l-.16,.249,.056,color,alloy)
    k.box(u,2.769,z,l-.16,.063,.044,color)
    for(const a of sides)k.box(u+a*6.894,1.956,z,.248,1.582,.091,ivory,paintwork)
    k.box(u,2.672,z,l-.232,.145,.082,black,rubber)
    k.box(u,.839,z,l-.271,.041,.047,color,paintwork)
    for(let j=0;j<8;j++){
      const x=u+(j-3.5)*windowPitch
      if(j===1||j===6){
        for(const a of sides)k.box(x+.82*a,1.856,z,.058,1.528,.088,coal,rubber)
        // Twin pocket doors with window rubbers and high-contrast seals.
        for(const s of sides){
          const a=x+s*.397
          k.box(a,1.444,z,.781,2.376,.093,silver,steelSkin)
          k.round(a,1.921,z+.049*side,.553,1.026,.039,coal,rubber)
          k.round(a,1.921,z+.068*side,.509,.977,.014,windowTint,glazing)
          k.box(a,1.076,z+.051*side,.78,.183,.026,color)
          k.box(a+s*.36,1.443,z+.051*side,.024,2.331,.021,amber)
        }
        k.box(x,1.436,z+side*.044,.022,2.339,.033,coal,rubber)
        k.box(x,2.634,z+side*.062,1.627,.119,.056,steel,steelSkin)
        k.box(x,2.654,z+side*.096,.296,.047,.023,amber,lit)
        if(side>0){
          const no=cars.indexOf(Math.abs(u))+1
          k.sign(x+.582,2.519,z+.064,.279,.169,'0'+no,'','N',ink)
          for(const a of sides)k.round(x+a*.136,1.29,z+.058,.079,.172,.028,coal,rubber)
        }
      }else{
        // Real recesses on the platform side, solid reveal on the far side.
        for(const a of sides){
          k.box(x+a*.767,1.928,z,.169,1.437,.083,ivory,paintwork)
          k.box(x+a*.683,1.928,z+.044*side,.059,1.063,.029,black,rubber)
          k.box(x,1.927+a*.594,z,1.463,.266,.097,silver,steelSkin)
          k.box(x,1.927+a*.48,z+side*.055,1.393,.055,.034,coal,rubber)
        }
        if(side<0||end&&j===(end>0?7:0)){
          k.round(x,1.929,z,1.374,.945,.092,0x688593,glazing)
        }else{
          k.box(x,1.928,z+.044,1.368,.926,.018,0x6d9cae,'glass')
          k.box(x,2.339,z+.063,1.317,.047,.016,steel,alloy)
          k.box(x,2.224,z-.96,1.687,.162,.093,0xd1c9b5)
          k.box(x,2.148,z-.875,1.649,.019,.108,white,lit)
          for(const a of sides){
            k.round(x+a*.306,1.464,z-1.122,.571,.673,.205,color,'linen')
            k.round(x+a*.306,1.731,z-1.009,.398,.158,.042,ivory,'linen')
          }
          k.post(x-.513,1.79,z-.437,.036,1.358,silver,steelSkin)
        }
        k.box(x,1.922,z+side*.074,.031,.923,.025,coal)
      }
    }
    k.sign(u,2.928,z+.034*side,2.841,.32,words(k,'機場快綫','空港線')+'   Airport Express','',face,color)
  }
  if(!end)return
  const nose=u+end*l/2
  k.round(nose,1.698,d,.157,2.916,2.781,silver,paintwork)
  k.round(nose+.086*end,1.933,d,.161,2.154,2.648,black,rubber)
  k.round(nose+.141*end,1.949,d,.038,1.167,2.466,0x536575,glazing)
  if(k.root)cabGlass(k.root,nose,end,d)
  k.round(nose+.171*end,2.691,d,.081,.386,2.317,black,poly)
  k.sign(nose+.218*end,2.681,d,2.237,.292,'Airport Express','',end>0?'E':'W',black,amber)
  k.round(nose+.169*end,1.269,d,.413,.293,2.581,color,paintwork)
  k.box(nose+.361*end,1.348,d,.042,.034,2.251,silver,steelSkin)
  for(const s of sides){
    const arm=[nose+.362*end,1.664,d+s*.587]
    k.tube([nose+.394*end,1.398,d+s*.187],arm,.033,black)
    k.tube([nose+.383*end,1.514,d+s*.31],[nose+.318*end,1.819,d+s*.986],.027,black)
    k.round(nose+.172*end,.933,d+s*.982,.115,.328,.529,coal,rubber)
    for(const j of sides)k.round(nose+.238*end,.957,d+s*.982+j*.108,.029,.101,.169,white,lit)
    k.round(nose+.239*end,.853,d+s*.982,.026,.037,.421,red,lit)
    k.tube([nose+.297*end,1.382,d+s*1.231],[nose+.192*end,2.507,d+s*1.178],.078,black)
  }
  k.box(nose+.244*end,.419,d,.465,.302,.492,coal,alloy)
}
function terminus(k,centre){
  const s=Math.sign(centre),u=s*28.023,color=s>0?teal:blue
  // The track back wall also closes the parking hall. Keep its protection
  // rail inside the existing collision footprint on the parking side.
  k.box(u,2.134,52.138,51.75,4.268,.184,0xb8bebf,'stone')
  k.box(u,.501,52.024,51.75,1.002,.045,steel,steelSkin)
  k.box(u,1.514,52.03,51.75,.795,.041,color)
  for(const x of [7.2,18.1,29,39.9,49]){
    const zone=s>0?'B':'A'
    k.sign(s*x,1.523,52.004,3.156,.611,'B1    /    '+zone,'','S',color)
    k.box(s*x,3.111,52.035,4.378,.911,.029,coal)
    for(let j=-2;j<=2;j++)k.box(s*x,3.111+j*.155,52.012,4.278,.088,.022,0x697780)
  }
  k.box(u,2.299,52.239,51.75,.211,.029,color)
  k.box(u,1.847,52.239,51.75,.755,.029,ink)
  k.box(u,.078,54.69,51.75,.156,4.85,coal,rubber)
  for(const j of sides)k.box(u,.189,55.18+.738*j,51.75,.103,.097,steel,alloy)
  for(const x of cars)railcar(k,s*x,55.18,color,x===10.12?-s:0)
  for(const x of [17.345,31.795]){
    k.box(s*x,1.643,55.18,.449,2.686,2.567,black,rubber)
    for(let j=-2;j<=2;j++)k.box(s*x+j*.069,1.698,55.18,.037,2.782,2.727,coal,rubber)
  }
  for(const j of sides){
    k.box(s*2.199,.578,55.18+j*.719,.374,.964,.245,steel,alloy)
    k.box(s*1.951,.796,55.18+j*.719,.294,.611,.325,amber)
  }
  // The half-height gates follow the train doors, including the long
  // stretch beyond the last carriage. No fixed post spans a doorway.
  const doors=cars.flatMap(x=>sides.map(j=>x+j*2.5*windowPitch))
  let last=2.151
  for(const pos of [...doors,53.892+.947]){
    const gap=pos-.947-last,n=Math.ceil(gap/2.17),step=gap/n
    for(let j=0;j<n;j++){
      const x=s*(last+(j+.5)*step)
      k.box(x-s*step/2,.704,57.095,.109,1.408,.201,silver,steelSkin)
      k.box(x,.811,57.095,step-.059,1.147,.038,0x85b6c8,'glass')
      k.box(x,.127,57.095,step,.254,.223,silver,steelSkin)
      k.box(x,1.014,57.095,step,.056,.084,color)
      k.box(x,1.401,57.095,step,.093,.211,silver,steelSkin)
      k.box(x,1.448,57.095,step-.077,.012,.144,white,lit)
    }
    if(pos>54)break
    const x=s*pos
    for(const a of sides){
      k.box(x+a*.891,.706,57.095,.151,1.412,.252,steel,steelSkin)
      k.box(x+a*.891,1.433,57.095,.147,.048,.238,amber,lit)
      k.box(x+a*.408,.753,57.095,.802,1.244,.051,0x96bbc7,'glass')
      k.box(x+a*.408,.135,57.095,.802,.182,.127,coal,rubber)
      k.box(x+a*.408,1.348,57.095,.802,.061,.116,color,alloy)
      k.box(x+a*.408,1.011,57.095,.802,.112,.067,color)
      k.box(x+a*.024,.781,57.095,.033,1.152,.098,amber)
      k.sign(x+a*.408,1.019,57.135,.442,.094,a>0?'←':'→','','N',color)
    }
    last=pos+.947
  }
  k.box(s*1.79,.593,54.615,.123,1.186,5.209,steel,alloy)
  k.box(s*1.79,1.304,54.615,.092,.244,5.209,0x8bc2cd,'glass')
  k.box(s*1.79,1.429,54.615,.154,.041,5.209,amber)
  // Directional bars stop at the tactile warning fields by each gate.
  k.box(u,.012,57.835,51.75,.023,.403,0x946822,rubber)
  for(let i=0;i<115;i++){
    const x=2.148+(i+.5)*.45
    k.box(s*x,.022,57.835,.441,.018,.391,0xd99d35,rubber)
  }
  let start=2.148
  const guide=stop=>{
    for(let j=0;j<4;j++)k.box(s*(start+stop)/2,.034,57.704+.086*j,stop-start,.009,.031,amber)
  }
  for(const pos of doors){
    guide(pos-.89)
    for(let j=-7;j<=7;j++)for(const z of [-.119,0,.119])
      k.post(s*pos+j*.116,.034,57.835+z,.056,.009,amber,rubber)
    start=pos+.89
    for(const a of sides){
      const x=s*pos+1.098*a
      k.box(x,.009,58.744,.059,.013,1.004,color)
      for(const b of sides)k.box(x+b*.116,.009,58.347,.046,.014,.347,color,'matte',-b*.72)
    }
    k.box(s*pos,.012,58.719,.047,.014,.915,ivory)
    for(const b of sides)k.box(s*pos+b*.108,.012,59.059,.042,.014,.338,ivory,'matte',b*.72)
  }
  guide(53.898)
  for(const x of [6.61,24.57,39.02]){
    const id=s>0?'1':'2'
    overhead(k,s*x,57.943,6.254,id+'    '+(s>0?words(k,'市區','都心方面'):words(k,'中央車站','中央駅')),
      s>0?'City Centre':'Central Station','','',3.125,color)
  }
}
for(const s of sides)place(27.805*s,54.615,52.216,5.23,terminus)

function machine(k,u,d){
  k.box(u,.121,d,1.132,.242,.83,steel,alloy)
  k.round(u,.614,d,1.165,.859,.922,silver,steelSkin)
  k.box(u,1.424,d-.116,1.123,.965,.624,ivory,paintwork)
  // Raised screen surround, a shaded recess and a separate receipt flap.
  const id=(u>0?3:0)+1+Math.round((Math.abs(u)-2.198)/1.208)
  const tint=u>0?teal:blue
  k.box(u,1.427,d+.211,1.099,.699,.109,black,rubber)
  k.box(u,1.772,d+.338,1.104,.058,.209,steel,steelSkin)
  k.box(u,1.743,d+.395,1.011,.013,.041,white,lit)
  k.box(u,.476,d+.458,1.023,.021,.018,coal)
  k.round(u-.294,.892,d+.462,.319,.121,.061,coal,rubber)
  k.box(u-.294,.911,d+.496,.252,.014,.012,white,lit)
  k.box(u,.591,d+.484,.783,.048,.041,silver,steelSkin)
  for(const a of sides){
    k.box(u+a*.503,.724,d+.461,.013,.442,.01,steel)
    for(const y of [.491,.944])k.box(u+a*.48,y,d+.467,.019,.018,.009,black)
  }
  info(k,u,d+.253,.939,1.427)
  k.box(u,1.921,d-.126,1.174,.316,.739,tint)
  k.sign(u-.086,1.921,d+.247,.851,.259,words(k,'車票','きっぷ'),'Tickets','N',tint)
  k.sign(u+.44,1.921,d+.247,.209,.161,'0'+id,'','N',ink)
  k.round(u-.293,1.047,d+.389,.304,.067,.184,ink,poly)
  k.box(u-.293,1.082,d+.389,.23,.008,.147,mint,lit)
  k.box(u,.674,d+.462,.741,.168,.043,black,rubber)
  k.box(u,.721,d+.493,.634,.014,.029,amber,lit)
  k.box(u+.331,.885,d+.476,.162,.112,.041,coal)
  k.box(u+.331,.885,d+.499,.127,.018,.009,mint,lit)
  for(let i=0;i<3;i++)for(let j=0;j<4;j++)
    k.box(u+.013+i*.055,.965-j*.046,d+.47,.045,.034,.021,j===3?teal:coal)
  k.box(u,.29,d+.459,.734,.116,.025,steel,steelSkin)
  for(let i=-4;i<=4;i++)k.box(u+i*.072,.29,d+.473,.046,.075,.008,coal)
}
function turnstile(k,u,d){
  k.round(u,.531,d,.349,1.02,1.787,silver,steelSkin)
  k.box(u,.168,d,.354,.189,1.776,coal,rubber)
  k.round(u,1.004,d,.372,.131,1.802,black,poly)
  k.round(u,1.079,d+.574,.232,.036,.311,teal,poly)
  for(const dir of sides){
    k.round(u,1.084,d+.574*dir,.202,.043,.273,coal,rubber)
    k.box(u,1.106,d+.574*dir,.173,.007,.234,0x22535a,paintwork)
    k.box(u,1.112,d+.676*dir,.142,.008,.013,mint,lit)
    for(let i=-1;i<=1;i++)k.box(u,1.111,d+.569*dir+.031*i,.061+i*.017,.005,.009,ivory)
    k.box(u,1.072,d+.831*dir,.204,.014,.045,mint,lit)
    k.box(u,.767,d+.885*dir,.272,.223,.046,black)
    k.sign(u,.767,d+.912*dir,.235,.187,'↑','',dir>0?'N':'S',0x112e30,mint)
  }
  for(const s of sides){
    k.box(u+s*.175,.578,d,.006,.645,1.535,coal)
    k.box(u+s*.179,.578,d,.006,.625,1.511,silver,steelSkin)
    for(const z of [-.48,.48])k.round(u+s*.182,.708,d+z,.008,.065,.144,black,poly)
  }
}

for(const s of sides){
  // A recessed end-wall garden closes the two long platform views.
  place(s*53.55,61.58,.564,6.934,(k,u,d)=>{
    k.box(u,.255,d,.564,.51,6.934,ivory,'terrazzo')
    k.box(u,2.032,d,.238,3.076,6.911,ivory,'oak')
    k.photo(u-s*.123,2.024,d,6.611,2.871,8,s>0?'W':'E')
    k.box(u-s*.156,3.503,d,.135,.057,6.629,white,lit)
  })
  for(const x of [2.198,3.406,4.614])place(s*x,75.073,1.174,1.016,machine)
  for(let i=0;i<6;i++)place(s*(1.774+1.663*i),72,.372,1.816,turnstile)
  // Low glazed returns separate the paid concourse from the ticket lobby.
  const end=s>0?53.866:32.852
  const len=end-10.27
  place(s*(end+10.27)/2,72,len,.202,(k,u)=>{
    k.box(u,.628,72,len,1.175,.044,0x8db9c6,'glass')
    k.box(u,.146,72,len,.292,.202,silver,alloy)
    k.box(u,1.25,72,len,.077,.144,steel,alloy)
    for(let j=0;j<Math.floor(len/2);j++)
      k.post(s*(10.38+2*j),.636,72,.077,1.221,silver)
  })
  for(const x of s<0?[17.8,27.24]:[17.8,27.24,39.14,47.5]){
    place(s*x,66.24,4.856,.71,k=>{
      for(let i=-3;i<=3;i++)k.seat(s*x+i*.694,0,66.24,0,s<0?blue:teal)
    })
  }
  for(const x of [12.5,31.738,49.5])for(const d of [65,79.63,92]){
    place(s*x,d,1.01,1.01,(k,u)=>{
      k.post(u,2.163,d,.879,4.326,ivory,'stone')
      k.post(u,.18,d,1.01,.36,silver,alloy)
      k.post(u,2.03,d,.891,.512,s>0?teal:blue,poly)
      k.post(u,4.159,d,1.291,.372,steel,alloy)
      k.post(u,3.965,d,1.291,.032,white,lit)
    })
  }
  place(s*8.664,80.053,3.831,.976,(k,u,d)=>{
    k.box(u,.133,d,3.831,.266,.976,steel,alloy)
    for(const sign of sides)k.post(u+sign*1.621,1.387,d,.111,2.543,silver)
    info(k,u,d+.135,3.651,1.73)
    info(k,u,d-.135,3.651,1.73,-1)
  })
}

export const transportBlocks=installations.map(item=>item.rect)
export function transport(k){
  for(const item of installations)item.build(k)
  garage(k)
  overhead(k,0,52.648,3.472,words(k,'↑    停車場','↑    駐車場'),'Car park',
    words(k,'機場快綫','空港線'),'Airport Express')
  overhead(k,0,61.783,8.461,words(k,'月台','のりば'),'←   1    Platforms    2   →',
    words(k,'出口','出口'),'Exit')
  overhead(k,0,72,7.431,words(k,'入閘    ↑','改札    ↑'),'Airport Express',
    words(k,'出口    ↑','出口    ↑'),'Exit',3.218,teal)
  for(const s of sides){
    overhead(k,s*5.503,83.113,7.832,words(k,'售票','きっぷうりば'),'Tickets',
      words(k,'客運大樓','ターミナル'),'Terminal    L1')
  }
  // A west-facing marker is visible as passengers leave the lower landing.
  k.box(-19,3.157,86,.189,.922,6.42,ink)
  for(const s of sides)k.post(-19,3.973,86+s*2.838,.045,.753,silver)
  k.sign(-19.098,3.157,86,6.31,.852,words(k,'機場快綫    ↑','空港線    ↑'),'Airport Express','W')
  k.sign(-18.901,3.157,86,6.31,.852,words(k,'客運大樓    ↑','ターミナル    ↑'),'Terminal    L1','E')
}
