import {bottle} from './service-backwall.js'
import {merchandise} from './service-products.js'
import {cafeTables} from './service-props.js'
import {foliageAt} from '../city/greenery.js'
const dark=0x25302f,ink=0x131b20,oak=0xb88453,teal=0x295a59,cream=0xf4dfbd
const pine=0x24433d,latte=0xc18556,walnut=0x623e2c,brass=0xd89440,steel=0x86999a
const pale=0xe5e4d9,ice=0xa4d6cc,led=0xffdc97
function plant(t,x,d,h=1){
  const {b,basis,point,shade,rod}=t
  shade(x,.152,d,1.121,1.173)
  rod([x,.146,d],[x,.643,d],.211,0xede4d4,12,.287,'indoor')
  rod([x,.644,d],[x,.667,d],.26,0x50362b,10)
  const [X,Y,Z]=point(x,.637+h*.484,d)
  foliageAt(b,{x:X,y:Y,z:Z,yaw:basis(d).yaw},h,7,1.54,0xdce6b7)
}
function terminal({room,detail},x,y,d,k){
  room(x,y+.022,d,.256,.044,.249,ink)
  room(x,y+.146,d,.047,.293,.056,steel)
  room(x,y+.324,d,.071,.328,.536,dark)
  detail('display',x+k*.038,y+.324,d,.511,.302,-k)
  room(x+k*.168,y+.026,d,.178,.052,.408,dark)
  for(let i=-2;i<=2;i++)room(x+k*.168+.029*i,y+.055,d,.021,.009,.364,steel)
}
function brochure({room,detail,shade},x,d){
  shade(x,.15,d,1.264,1.012)
  room(x,.214,d,.533,.128,.729,dark)
  room(x+.153,.896,d,.046,1.363,.683,oak)
  for(let i=0;i<4;i++){
    const y=.399+i*.29
    room(x+.023,y,d,.274,.042,.709,walnut)
    for(let j=-1;j<=1;j++){
      const z=d+j*.219
      room(x+.013,y+.118,z,.057,.191,.189,pale)
      detail(['map','lounge','gift'][(i+j+1)%3],x-.019,y+.144,z,.171,.132)
    }
    room(x-.059,y+.056,d,.047,.101,.729,brass)
  }
  detail('info',x+.089,1.623,d,.706,.298)
}
function desk(t){
  const {room,box,shade,detail,rod}=t,x=68.745,d=10.5
  shade(x,.15,d,2.86,7.964)
  room(x,.301,d,.876,.299,5.722,walnut)
  room(x,.681,d,.941,.741,5.884,teal)
  for(let j=-20;j<=20;j++){
    box(x-.488,.707,d+j*.142,.079,.691,.069,oak,'timber')
  }
  for(const k of [-1,1]){
    rod([x,.157,d+2.897*k],[x,1.065,d+2.897*k],.482,teal,15,.482,'indoor')
    rod([x,1.062,d+2.897*k],[x,1.193,d+2.897*k],.549,cream,16,.549,'counter')
    terminal(t,x-.016,1.19,d+k*1.396,1)
  }
  box(x,1.127,d,1.099,.134,5.801,cream,'counter')
  box(x-.535,.386,d,.04,.043,5.941,led,'lit')
  room(x-.581,.736,d,.076,.588,2.047,pine)
  detail('help',x-.624,.743,d,2.012,.561)
  // Desk bell, stamp, stationery, two stacked maps.
  rod([x-.274,1.197,d],[x-.274,1.247,d],.085,brass,10,.05,'indoor')
  room(x,1.232,d-.566,.314,.079,.344,pale)
  room(x,1.279,d-.555,.312,.027,.348,0x297078)
  room(x-.283,1.293,d+2.452,.128,.181,.117,oak)
  for(let j=0;j<4;j++)rod([x-.29,1.342,d+2.412+j*.022],[x-.277,1.493,d+2.395+j*.042],.012,ink)
  for(const k of [-1,1])plant(t,69.187,d+4.113*k,1.422)
  brochure(t,67.994,6.431)
  for(const k of [-1,1])for(let j=0;j<2;j++){
    const u=65.41+j*1.742,z=d+k*1.213
    shade(u,.148,z,.704,.739)
    rod([u,.145,z],[u,.178,z],.153,ink,9)
    rod([u,.17,z],[u,1.161,z],.031,brass,8)
    rod([u,1.15,z],[u,1.204,z],.057,walnut,8)
    if(j)room(u-.87,1.108,z,1.74,.064,.034,teal)
  }
}
// Rings follow the upholstered corners. The back leans away from the
// occupant, while the seat, piping and foot frame stay on the floor's grade.
function cushion({point,b},x,y,d,w,h,l,c,lean=0){
  const r=Math.min(.063,w*.296,h*.304,l*.327)
  let prior
  for(const [u,g] of [[0,.46],[r,.996],[h-r,1],[h,.46]]){
    const ring=[]
    for(let j=0;j<4;j++)for(let i=0;i<3;i++){
      const a=(j+i*.5)*Math.PI/2
      ring.push(point(x+lean*u+(j===1||j===2?-1:1)*(w/2-r)+g*r*Math.cos(a),
        y+u,d+(j<2?1:-1)*(l/2-r)+g*r*Math.sin(a)))
    }
    if(prior)for(let j=0;j<ring.length;j++){
      const a=(j+1)%ring.length
      b.quad('indoor',prior[j],prior[a],ring[a],ring[j],c)
    }
    if(!prior||u===h){
      for(let j=1;j<ring.length-1;j+=2){
        const cap=[ring[0],ring[j],ring[j+1],ring[j+2]]
        b.quad('indoor',...(!prior?cap.reverse():cap),c)
      }
    }
    prior=ring
  }
}
function lounge(t){
  const {room,box,rod,shade,detail}=t
  // The seats face out through the glass; keep the aisle on the far side.
  for(const x of [59.91,63.39]){
    for(const d of [15.482,16.406,17.33,19.53,20.454,21.378]){
      shade(x,.15,d,1.42,1.24)
      room(x-.029,.413,d,.65,.102,.719,walnut)
      cushion(t,x-.103,.451,d,.652,.165,.712,teal)
      cushion(t,x+.181,.459,d,.155,.797,.735,teal,.137)
      cushion(t,x+.242,1.145,d,.186,.204,.643,0x397269,.136)
      for(const k of [-1,1]){
        for(const a of [-1,1]){
          const foot=[x-.032+a*.273,.142,d+k*.317]
          rod(foot,[x-.032+a*.216,.411,d+k*.317],.028,dark,6,.023,'indoor')
        }
        box(x,.581,d+k*.373,.597,.388,.067,oak,'timber')
        cushion(t,x-.015,.761,d+k*.372,.659,.088,.105,latte)
      }
    }
    plant(t,x,18.43,.943)
  }
  box(57.22,3.668,18.749,.369,.848,3.337,walnut,'timber')
  detail('lounge',57.407,3.668,18.749,3.286,.817,-1)
  // Upright luggage with a telescoping handle next to the window seat.
  const x=59.658,d=14.693
  room(x,.533,d,.482,.629,.241,0xac5727)
  for(const k of [-1,1]){
    rod([x+k*.159,.859,d],[x+k*.159,1.218,d],.017,steel)
    rod([x+k*.166,.208,d-.117],[x+k*.166,.208,d+.1],.058,ink,8)
  }
  room(x,1.2,d,.359,.068,.078,dark)
  for(let i=0;i<6;i++)room(x-.186+i*.074,.513,d-.13,.022,.447,.018,brass)
  // Along the wall below the mural.
  room(66.423,.357,23.167,5.881,.432,.641,walnut)
  for(let i=-3;i<=3;i++){
    cushion(t,66.423+.842*i,.559,23.063,.841,.155,.733,teal)
    cushion(t,66.423+.842*i,.624,23.435,.841,.772,.171,teal)
  }
  shade(66.423,.152,23.227,7.483,2.229)
  for(const a of [64.458,66.446,68.425]){
    rod([a,.154,22.193],[a,1.012,22.193],.061,walnut,8)
    rod([a,.994,22.193],[a,1.06,22.193],.557,oak,16,.557,'timber')
    shade(a,.148,22.193,1.666,1.7)
  }
}
function cafe(t){
  const {room,box,rod,detail,shade}=t
  const x=68.29
  box(x,.636,.013,1.121,.979,5.733,oak,'timber')
  box(x,1.149,.013,1.246,.118,5.901,pale,'counter')
  for(let i=0;i<31;i++)room(x-.595,.663,-2.616+.172*i,.068,.812,.041,walnut)
  shade(x,.15,0,2.33,7.161)
  terminal(t,x,1.203,1.894,1)
  room(x-.287,1.312,1.19,.147,.216,.372,ink)
  detail('receiptRoll',x-.365,1.318,1.19,.35,.178)
  box(69.809,3.785,.004,4.93,.911,6.76,walnut,'timber')
  box(67.318,3.383,0,.073,.054,6.71,led,'lit')
  detail('tea',67.333,3.815,0,3.477,.81)
  detail('order',67.638,.701,1.614,1.244,.469)
  for(const a of [-1,1]){
    room(68.814,2.794,1.315*a,.115,.976,2.41,ink)
    detail(a>0?'cafe':'order',68.749,2.794,1.315*a,2.366,.914)
    for(const k of [-1,1])room(68.813,3.325,a*1.315+k*.842,.031,.153,.042,dark)
  }
  room(x,1.553,-1.334,.664,.681,1.422,ink)
  room(x-.317,1.69,-1.334,.09,.264,1.471,steel)
  for(let i=-2;i<=2;i++){
    const d=-1.32+i*.224
    rod([x-.377,1.59,d],[x-.377,1.498,d],.034,steel)
    rod([x-.374,1.219,d],[x-.374,1.379,d],.05,pale,9,.074,'indoor')
    rod([x,1.895,d],[x,2.062,d],.068,cream,8,.082,'indoor')
  }
  t.materials.cafeSet=t.materials.solid.clone()
  const seat=(...args)=>box(...args,'cafeSet')
  for(const [a,d] of cafeTables){
      shade(a,.15,d,2.29,2.31)
      rod([a,.156,d],[a,.887,d],.074,walnut,9,.074,'cafeSet')
      rod([a,.881,d],[a,.958,d],.572,oak,20,.572,'cafeSet')
      for(const k of [-1,1]){
        const z=d+k*.81
        for(const m of [-1,1])seat(a+m*.178,.359,z,.052,.416,.283,dark)
        seat(a,.598,z,.478,.118,.488,latte)
        seat(a,.813,z+k*.211,.479,.579,.084,oak)
      }
      rod([a,3.247,d],[a,4.505,d],.013,walnut)
      rod([a,3.113,d],[a,3.391,d],.265,brass,12,.093,'indoor')
      rod([a,3.004,d],[a,3.157,d],.093,led,8,.133,'lit')
  }
  plant(t,60.877,4.315,.893)
}
function convenience(t){
  const {room,box,detail,shade,rod}=t
  box(70.449,3.82,19.359,3.764,.874,8.35,walnut,'timber')
  detail('market',68.558,3.811,19.392,4.216,.841)
  box(68.541,3.371,19.392,.109,.042,8.217,led,'lit')
  const packs=[0xa53324,0xf0ce7b,0x45735c,0xf7eacf,0xae622f]
  merchandise(t)
  for(let i=0;i<2;i++){
    const d=3.76+i*1.393
    room(71.754,1.352,d,.985,2.392,1.307,steel)
    room(71.241,1.298,d,.059,1.815,1.202,ink)
    room(71.096,2.367,d,.346,.382,1.307,steel)
    detail(i?'drink':'water',70.918,2.367,d,1.289,.376)
    if(!i){
      room(71.134,1.543,d,.176,.319,1.203,pale)
      room(71.023,.938,d,.461,.049,1.192,steel)
      for(const k of [-1,1]){
        const z=d+.247*k
        detail(k>0?'tap0':'tap1',71.04,1.571,z,.311,.181)
        rod([71.2,1.437,z],[70.989,1.437,z],.043,steel)
        rod([70.991,1.436,z],[70.991,1.322,z],.041,k>0?0xb33b26:navyBlue,8)
      }
      for(let j=-9;j<=9;j++)room(71.002,.964,d+j*.056,.293,.009,.018,ink)
      rod([70.996,.968,d-.244],[70.996,1.114,d-.244],.047,cream,10,.066,'indoor')
      rod([70.996,1.113,d-.244],[70.996,1.115,d-.244],.058,0xb4cecd,10)
    }else{
      for(let j=0;j<5;j++){
        const y=.485+.343*j
        room(71.127,y,d,.28,.026,1.155,steel)
        for(let n=-3;n<=3;n++){
          if(j===2&&n===-2||j===3&&n>1)continue
          const z=d+.149*n
          bottle(t,71.126,y+.013,z,.277,j<3?ice:packs[j-2],j<3?[teal,0x25648f,pale][j]:packs[j],j<3?6:7)
        }
      }
      box(70.958,1.268,d,.012,1.743,1.175,0xa9d8e0,'glass')
      for(const k of [-1,1]){
        room(71.099,1.266,d+k*.59,.326,1.827,.054,dark)
        box(70.994,1.268,d+k*.55,.021,1.703,.023,0xddffff,'lit')
      }
      for(const y of [.389,2.153])room(71.099,y,d,.326,.078,1.226,dark)
      room(70.915,1.239,d-.517,.063,.637,.055,steel)
    }
  }
}
const navyBlue=0x3258a7
export function furnish(t){
  desk(t)
  lounge(t)
  cafe(t)
  convenience(t)
  plant(t,58.033,12.933,1.294)
  plant(t,58.203,7.711,1.121)
}
