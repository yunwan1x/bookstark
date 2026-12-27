// L2 coordinates in metres from the junction with the original departure hall.
// Share one layout between the renderer and the walking controller. The arch,
// pendant fittings and blade signs have headroom and need no collision boxes.
const silver=0xb7c0c3,ink=0x172a39,black=0x111b21,oak=0xffe7c2,ivory=0xe9dfca
const pale=0xfffcf5
const brass=0xc19c63,warm=0xffe6b4,green=0x1b4844,navy=0x24435c
const shops=[
  [-52,-30,-41,green,'VIP   LOUNGE','貴賓室','ラウンジ'],
  [-28,-5,-16,ink,'DUTY   FREE','免稅店','免税店'],
  [4,21,12.5,0x633524,'GARDEN   KITCHEN','花園餐廳','ガーデンキッチン']
]
const sides=[-1,1]

function layout(add){
  for(const [left,right,door,col,en,hk,jp] of shops){
    const width=right-left
    add((left+right)/2,33.13,width,.67,store,left,right,door,col,en,hk,jp)
    for(const s of sides){
      const edge=s<0?left:right,stop=door+s*2.12
      add(edge-s*.094,26.26,.556,13.48)
      add((edge+stop)/2,19.42,Math.abs(edge-stop),.38)
      add(stop+s*.55,20.44,.85,.85,tree)
    }
  }
  // Staff stand in the gap between the worktops and the display walls.
  add(-45,22.54,4.08,1.08,counter,green)
  add(-23,28.58,4.08,1.08,counter,ink)
  add(12.5,29.1,8.3,1.08,counter,0x693c2c)
  add(-41,32.42,11,1.12,coffee)
  add(12.5,32.42,10,1.12,kitchen)
  for(const x of [-25.51,-19,-13,-7.5]){
    add(x,32.45,3.82,1.1,wallCase,x>-16)
  }
  for(const x of [-23,-9.5]){
    add(x,23.95,5.7,1.46,island,x>-16)
    add(x,20.87,1.38,1.38,showcase,x>-16)
  }
  add(-9.5,28.66,5.7,1.46,island,false)
  for(const x of [-48.5,-34]){
    for(const d of [26.5,30]){
      add(x,d,1,.72,loungeTable)
      for(const s of sides)add(x+s*1.38,d,1.08,1,clubChair,-s)
    }
  }
  add(-34,22.54,4.1,1,reading)
  for(const x of [7.45,17.55]){
    for(const d of [22.7,26.35]){
      add(x,d,2.62,1.05,dining)
      for(const offset of [-.73,.73])for(const s of sides)
        add(x+offset,d+s*.96,.67,.7,diner,s)
    }
  }
  for(const x of [-50.85,-31.18,-26.95,-6.05,5.1,19.9])add(x,30.52,.85,.85,tree)
  for(const s of sides){
    add(s*49,3.4,4.08,1.08,counter,ink,true)
    add(s*45,.19,3.95,.352,gate,s)
    for(const edge of sides){
      add(s*45+edge*1.33,3.4,.42,1.47,reader)
      for(const d of [4.55,7.4])add(s*45+edge*1.33,d,.31,.31,barrier,d===4.55)
      add(s*45+edge*1.33,5.975,.014,2.56)
    }
    for(const d of [7.5,12.24]){
      add(s*40,d,4.14,1.56,bank,6)
      add(s*50,d,4.14,1.56,bank,6)
    }
    for(const x of [37.28,52.72])add(s*x,7.5,.85,.85,tree)
    for(const x of [11,25,32])add(s*x,5.45,4.83,1.56,bank,7)
    for(const x of [7.65,28.5])add(s*x,5.45,.85,.85,tree)
  }
}

export const airsideBlocks=[]
layout((x,d,w,h)=>airsideBlocks.push([x,d,w/2,h/2]))
export function airside(k){
  layout((x,d,w,h,draw,...args)=>draw?.(k,x,d,w,h,...args))
}

function tree(k,x,d){k.plant(x,0,d)}
function store(k,x,d,w,h,l,r,door,col,en,hk,jp){
  const {box,sign,tube}=k
  const cafe=col===0x633524
  box(x,2.43,d,w,4.86,.26,col)
  // Travertine upper wall and a continuous brass cove above the service bay.
  const count=Math.ceil(w/1.53)
  for(let i=0;i<count;i++){
    const a=l+(i+.5)*w/count
    box(a,2.794,32.985,w/count-.012,3.96,.029,cafe?0xf3d7b3:pale,'terrazzo')
    box(a,1.98,33.27,w/count-.016,3.87,.046,0xe4d8c1,'terrazzo')
  }
  for(const y of [.86,3.628,4.611]){
    box(x,y,32.93,w,.081,.093,brass,'alloy')
    box(x,y-.046,32.912,w-.11,.016,.042,warm,'lit')
  }
  box(x,4.197,33.238,w,.526,.085,oak,'walnut')
  box(x,4.479,33.265,w,.032,.053,warm,'lit')
  box(x,4.95,26.09,w,.26,14.29,pale,'linen')
  box(x,4.27,19.39,w,1.31,.55,col,'lacquer')
  box(x,4.975,19.15,w,.112,.219,brass,'alloy')
  box(x,3.615,19.345,w,.119,.548,brass,'alloy')
  box(x,3.548,19.184,w-.18,.036,.064,warm,'lit')
  if(col===ink){
    // Accent panel between the two freestanding display ranges.
    box(door,2.054,32.876,1.923,3.086,.068,ink)
    box(door,2.09,32.849,1.734,2.842,.043,brass,'alloy')
    box(door,2.09,32.825,1.649,2.755,.022,green)
    sign(door,1.587,32.807,1.486,.575,'TRAVEL',k.hk?'旅行精選':'旅のセレクション','S',green,warm)
    for(let i=0;i<19;i++){
      const angle=i*Math.PI*2/19,c=Math.cos(angle),s=Math.sin(angle)
      tube([door+c*.249,2.522+s*.249,32.789],[door+c*.589,2.522+s*.589,32.789],.034,brass)
    }
  }
  const nameWidth=en.length>14?8.3:6.94
  sign(door,4.255,19.104,nameWidth,1.131,en,k.hk?hk:jp,'S',col,warm)
  sign(door,4.2,19.68,3.81,.85,k.hk?'離境大堂':'出発ロビー','Departures','N')
  // Framed shopfront glazing and a pair of slim display piers leave a
  // 4.24 m opening. No transparent pane spans the shop entrance.
  for(const s of sides){
    const end=s<0?l:r,jamb=door+s*2.12,run=Math.abs(end-jamb)
    const piers=Math.ceil(run/2.55),pitch=run/piers
    box(end-s*.106,2.41,26.26,.212,4.82,13.48,col)
    returns(k,end,s,col,en,k.hk?hk:jp,cafe)
    for(let i=0;i<piers;i++){
      const u=jamb+s*(i+.5)*pitch
      box(u,1.83,19.42,pitch-.048,3.46,.023,0xc3dcdb,'glass')
      box(u,1.045,19.403,pitch-.052,.043,.012,brass,'alloy')
      box(u,.076,19.42,pitch,.152,.19,col)
      if(i<piers-1)box(u+s*pitch/2,1.78,19.42,.054,3.56,.12,brass,'alloy')
    }
    for(const u of [jamb+s*.18,end-s*.18]){
      box(u,1.785,19.42,.36,3.57,.34,col)
      for(let n=-1;n<=1;n++)box(u+n*.102,1.78,19.246,.054,3.56,.032,oak,'walnut')
    }
    const slats=Math.floor((run-nameWidth/2+2.12)/.243)
    for(let i=0;i<slats;i++)box(end-s*(i+.5)*.243,4.259,19.098,.095,1.21,.073,brass,'alloy')
    // Warm interior illumination and a soffit over the clear central aisle.
    for(const z of [21,25.2,29.4]){
      const u=(jamb+end)/2
      box(u,4.74,z,run-.59,.122,.207,black)
      box(u,4.674,z,run-.67,.025,.152,warm,'lit')
    }
    tube([door+s*1.16,3.566,19.6],[door+s*1.16,4.75,20.81],.048,brass)
  }
  for(let i=-5;i<=5;i++)box(door+i*.29,4.731,26.31,.134,.18,12.93,oak,'walnut')
}

// Wrap both sides of the street corner. On the inner face the
// illuminated recesses sit above a continuous timber dado.
function returns({box,sign,photo,hk},x,s,col,en,title,cafe){
  const face=s>0?'E':'W'
  const edge=(a,y,d,w,h,l,c,m)=>box(x+a*s,y,d,w,h,l,c,m)
  for(let i=0;i<10;i++){
    const d=20.194+1.348*i
    edge(.023,2.37,d,.046,4.52,1.338,i%3?pale:0xf0dfca,'terrazzo')
    edge(-.231,.68,d,.05,1.36,1.337,0xeadbc4,'oak')
    edge(-.24,3.068,d,.057,3.32,1.334,cafe?0xe0c6a8:pale,col===green?'linen':'terrazzo')
    if(i%2===0){
      edge(-.283,2.303,d+.672,.08,4.606,.108,brass,'alloy')
      edge(-.33,2.275,d+.672,.017,3.95,.022,warm,'lit')
    }
  }
  for(const [y,h] of [[.139,.27],[1.376,.076],[3.806,.158],[4.578,.424]]){
    edge(.076,y,26.26,.092,h,13.48,col)
    edge(-.295,y,26.26,.092,h,13.48,brass,'alloy')
  }
  for(const a of [.124,-.351])edge(a,3.729,26.26,.028,.044,13.48,warm,'lit')
  for(const d of [20.39,24.78,29.17]){
    edge(.084,2.22,d+1.29,.086,2.605,3.804,col)
    edge(.127,2.22,d+1.29,.036,2.441,3.657,brass,'alloy')
    edge(.151,2.22,d+1.29,.048,2.318,3.542,col,'lacquer')
    const main=d===20.39?en:d===24.78?'L2   /   AIRSIDE':title
    // A product or destination lightbox faces the concourse, leaving
    // the bilingual name below it and real brass jambs at the ends.
    const featured=d===20.39&&(x===-5||x===4||x===-30)
    if(featured){
      const index=cafe?3:col===ink?0:hk?6:7
      edge(.174,2.638,d+1.29,.009,1.386,2.106,brass,'brushed')
      photo(x+s*.183,2.638,d+1.29,2.01,1.34,index,face,index===0?[0,.32,1,.68]:undefined)
      for(const j of sides)for(let i=0;i<4;i++)
        edge(.176,2.638,d+1.29+j*(1.17+i*.15),.012,1.386,.045,brass,'brushed')
    }
    sign(x+s*.18,featured?1.504:2.236,d+1.29,3.397,featured?.748:1.157,main,d===20.39?title:d===24.78?'DEPARTURES':en,face,col,warm)
    for(let i=-2;i<=2;i++)edge(.084,2.365,d+3.49+i*.081,.166,4.729,.038,oak,'walnut')
  }
  for(const d of [22.25,27.642]){
    // A regional print by reception, with planting in the rear niche.
    // Image plane is 7 mm clear of its mat, inside the projecting rim.
    const art=col===green||cafe&&d>25
    const width=art?2.49:2.17
    edge(-.286,2.534,d,.064,1.804,width,col,'lacquer')
    edge(-.329,2.534,d,.031,1.666,width-.115,art?ivory:oak,art?'linen':'walnut')
    if(art){
      const index=cafe||d>25?8:hk?6:7
      photo(x-s*.351,2.534,d,2.25,1.5,index,s>0?'W':'E')
      for(const j of sides){
        edge(-.348,2.534+j*.786,d,.041,.046,2.377,brass,'brushed')
        edge(-.348,2.534,d+j*1.155,.041,1.563,.047,brass,'brushed')
      }
      if(index===8){
        edge(-.346,1.717,d,.051,.127,2.36,green,'lacquer')
        edge(-.349,3.307,d,.044,.017,2.24,warm,'lit')
      }
      continue
    }
    for(let i=-5;i<=5;i++){
      const size=.24+.89*Math.cos(i*.66)**2
      edge(-.354,2.499+.181*Math.sin(i),d+i*.158,.03,size,.112,
        i%3?brass:ivory,'alloy')
    }
  }
}

function counter(k,x,d,w,h,col,gate=false){
  const {box,round,sign}=k,s=gate?1:-1
  box(x,.471,d,w-.22,.942,h-.174,col)
  box(x,.098,d,w-.19,.135,h-.132,silver,'brushed')
  const front=d+s*.463,count=Math.round(w/.42)
  for(let i=0;i<count;i++)
    box(x+(i-(count-1)/2)*(w-.13)/count,.551,front,(w-.13)/count-.011,.792,.063,pale,gate?'walnut':'oak')
  round(x,1.01,d,w,.113,h,pale,'terrazzo')
  box(x,.945,front+s*.036,w-.16,.025,.042,warm,'lit')
  const text=gate?(x<0?'G07':'G08'):x<-30?'VIP':x<0?'Cashier':'Order'
  const local=gate?(k.hk?'登機閘口':'搭乗口'):x<-30?(k.hk?'接待':'受付'):x<0?(k.hk?'收銀':'会計'):(k.hk?'點餐':'ご注文')
  box(x,.552,front+s*.044,1.66,.57,.039,col,'lacquer')
  sign(x,.552,front+s*.066,1.557,.491,text,local,gate?'N':'S',col)
  for(const u of w>5?[x-2.48,x+2.48]:[x-.87,x+.87]){
    box(u,1.167,d,.072,.214,.103,black)
    round(u,1.361,d,.548,.316,.067,ink,'polymer')
    box(u,1.364,d-s*.036,.49,.265,.009,0x39536a)
    box(u,1.081,d-s*.223,.4,.028,.156,black)
    round(u+.35,1.132,d+s*.207,.128,.142,.199,black,'polymer')
    box(u+.35,1.208,d+s*.23,.08,.011,.082,0x75d7bf,'lit')
  }
}

function gate(k,x,d,w,h,s){
  const {box,sign,screen,round,tube}=k,id=s<0?'G07':'G08'
  const local=k.hk?'登機閘口':'搭乗口'
  for(const side of sides){
    box(x+side*1.86,1.58,d,.21,3.16,.32,silver,'alloy')
    box(x+side*.875,1.55,d,1.746,3.1,.046,0xb6ced2,'glass')
    box(x+side*.875,1.08,d+.032,1.733,.084,.018,ivory)
    box(x+side*.875,.11,d+.034,1.733,.22,.046,silver,'alloy')
    box(x+side*.036,1.56,d,.065,3.12,.114,ink)
    box(x+side*1.86,2.15,d+.171,.052,.675,.01,0xffbb50,'lit')
    box(x+side*1.86,1.57,d+.152,.131,3.14,.028,ink,'alloy')
    for(let i=0;i<5;i++)box(x+side*(.174+i*.347),1.224,d+.053,.181,.051,.027,ivory)
    const a=x+s*1.9+side*3.64
    tube([a,4.04,3.4],[a,9,3.4],.051,silver)
    for(const u of [x,x+s*4])box(u+side*1.16,3.894,3.4,.107,.137,.126,silver,'alloy')
  }
  box(x,3.29,d,w,.43,.32,ink)
  sign(x,3.28,d+.168,2.85,.36,id+'   /   Gate','','N')
  box(x+s*1.9,4.01,3.4,8.42,.19,.42,ink)
  box(x+s*1.9,3.906,3.4,8.26,.028,.096,warm,'lit')
  round(x,3,3.4,3.81,1.76,.346,ink)
  sign(x,3,3.587,3.57,1.36,id,local+'   /   Gate','N',0xffca37,ink)
  round(x+s*4,3,3.4,3.82,1.76,.359,black)
  // Match the screen atlas. Side grilles cover the inactive width.
  screen(x+s*4,3,3.6,2.912,1.638,id.toLowerCase(),'N')
  for(const j of sides)for(let i=-3;i<=3;i++)
    box(x+s*4+j*1.682,3+i*.073,3.582,.201,.024,.012,0x455660,'alloy')
  // Side-facing blade visible when walking down the shopping street.
  const u=x-s*2.48
  box(u+s*.331,3.866,3.4,.647,.08,.086,silver,'alloy')
  box(u,3.43,3.4,.175,1.153,2.57,ink)
  sign(u-s*.096,3.43,3.4,2.38,.983,id,'',s<0?'E':'W',ink,0xffca37)
}
function reader({box,round,post},x,d,w,h){
  round(x,.11,d,w-.058,.22,h-.12,black,'rubber')
  round(x,.585,d,w-.052,.833,h-.074,silver,'brushed')
  round(x,1.02,d,w,.093,h,black,'polymer')
  box(x,1.071,d+.32,.248,.012,.343,0x163a40)
  box(x,1.081,d+.32,.192,.008,.034,0x77ecba,'lit')
  box(x,.9,d+.704,.261,.038,.021,0x8effc3,'lit')
  post(x,1.221,d-.432,.056,.353,silver)
  round(x,1.468,d-.432,.374,.192,.079,ink,'polymer')
  box(x,1.47,d-.387,.34,.143,.016,green)
  for(let i=-1;i<=1;i++)
    box(x,1.471+i*.029,d-.377,.185+i*.029,.009,.007,0x9ec9bf,'lit')
  for(const s of sides){
    box(x+s*.187,.58,d,.008,.62,1.163,ink)
    box(x+s*.193,.58,d,.01,.604,1.147,0xbac5cb,'brushed')
    for(let i=0;i<4;i++)box(x+s*.201,.38+i*.023,d+.34,.006,.012,.259,ink)
  }
}
function barrier({post,box},x,d,w,h,belt){
  post(x,.026,d,.31,.052,silver)
  post(x,.49,d,.053,.906,silver)
  post(x,.947,d,.082,.137,ink,'polymer')
  if(belt)box(x,.939,d+1.425,.014,.079,2.85,navy,'wool')
}
function bank({seat,box},x,d,w,h,count){
  for(const s of sides){
    box(x,.299,d+s*.416,w-.271,.084,.122,silver,'alloy')
    for(let i=0;i<count;i++)
      seat(x+(i-(count-1)/2)*.69,0,d+s*.42,s<0?0:Math.PI,count===7?0x425664:navy)
  }
}

// Hospitality lounge. Oak end cheeks, leather shell, raised lumbar bolster.
function clubChair({round,box},x,d,w,h,s){
  box(x,.12,d,.83,.24,.82,ink)
  round(x,.361,d,.963,.253,.873,0xa2734f,'leather')
  round(x-s*.407,.72,d,.209,.9,.941,0x956449,'leather')
  round(x-s*.309,.662,d,.189,.372,.701,0xeec995,'linen')
  for(const j of sides){
    round(x,.413,d+j*.443,.99,.615,.109,green,'leather')
    box(x,.717,d+j*.443,1.014,.04,.112,pale,'oak')
  }
}
function loungeTable({post,round,box},x,d,w,h){
  // Diffuser and spun brass lip above each pair of lounge chairs.
  post(x,3.68,d,.023,2.29,brass)
  post(x,2.552,d,.211,.108,brass)
  post(x,2.433,d,.583,.173,pale,'linen')
  post(x,2.365,d,.613,.05,brass)
  post(x,2.336,d,.558,.018,warm,'lit')
  post(x,.038,d,.511,.076,ink)
  post(x,.312,d,.064,.555,brass)
  round(x,.614,d,w,.065,h,pale,'terrazzo')
  box(x+.169,.659,d,.241,.024,.304,navy)
  post(x-.266,.654,d,.182,.017,ivory)
  post(x-.266,.715,d,.107,.113,ivory,'polymer')
  post(x-.266,.774,d,.09,.005,0x432211,'matte')
}
function reading({box,sign,hk},x,d,w,h){
  box(x,.385,d,w,.77,h,oak,'walnut')
  box(x,1.125,d+.389,w,.712,.143,green)
  sign(x,1.188,d+.307,2.2,.423,'PRESS',hk?'報刊':'新聞・雑誌','S',green)
  for(let i=-5;i<=5;i++){
    box(x+.33*i,.798,d-.121,.266,.061,.34,[ivory,0x9e6851,navy][(i+5)%3])
    box(x+.33*i,.832,d-.243,.237,.012,.032,brass)
  }
}
function coffee({box,round,post,sign,hk},x,d,w,h){
  box(x,.482,d,w,.964,h,oak,'walnut')
  box(x,.999,d,w,.07,h,pale,'terrazzo')
  sign(x,2.685,32.954,4.78,.746,hk?'茶與咖啡':'お飲み物','Tea  &  coffee','S',green)
  for(const s of sides){
    const u=x+s*2.91
    round(u,1.369,d,1.629,.672,.82,silver,'brushed')
    box(u,1.368,d-.422,1.49,.524,.046,ink)
    for(const j of sides){
      post(u+j*.366,1.178,d-.49,.128,.204,ivory)
      box(u+j*.366,1.503,d-.458,.373,.053,.022,warm,'lit')
      post(u+j*.366,1.853,d,.367,.294,0x482b20,'glass')
      post(u+j*.366,2.014,d,.39,.033,ink)
    }
    for(let i=0;i<6;i++)
      post(x+s*(.238+i*.21),1.161,d,.153,.256,ivory,'polymer')
  }
}
function diner({seat},x,d,w,h,s){seat(x,0,d,s<0?Math.PI:0,0x996541)}
function dining({post,round,box},x,d,w,h){
  round(x,.772,d,w,.071,h,pale,'oak')
  for(const j of sides){
    const u=x+j*.727
    post(u,.036,d,.501,.072,ink)
    post(u,.404,d,.073,.687,silver)
    for(const s of sides){
      post(u,.824,d+s*.267,.29,.032,ivory,'polymer')
      post(u+.267,.894,d+s*.185,.098,.17,0xaaa37b,'glass')
      box(u-.21,.819,d+s*.267,.024,.019,.229,silver,'alloy')
    }
    post(u,3.76,d,.026,2.136,black)
    for(let i=0;i<=4;i++)post(u,2.804-.064*i,d,.218+.089*i,.074,0xa56937)
    post(u,2.506,d,.535,.018,warm,'lit')
    post(u,2.879,d,.082,.089,brass)
    post(u,.852,d+.267,.211,.028,0xbb733b,'polymer')
    post(u,.885,d+.26,.179,.046,0x61874c,'polymer')
    post(u,.934,d+.26,.21,.063,0xe5ab68,'polymer')
  }
  box(x,.983,d,.267,.349,.079,ink)
  for(const s of sides)for(let j=0;j<3;j++)
    box(x,.981+j*.04,d+s*.041,.182-j*.021,.012,.008,brass)
}
function kitchen({box,post,screen,sign,hk,round,photo},x,d,w,h){
  // Tiled splashback, warming shelf and suspended extractor baffles.
  for(let j=0;j<5;j++)for(let i=-9;i<=9;i++)
    box(x+i*.52,1.108+j*.192,d+.514,.509,.182,.033,j%2?ivory:0xdbcbb8,'stone')
  for(let i=-21;i<=21;i++)box(x+i*.224,2.089,d-.563,.173,.154,.043,0x424f56,'alloy')
  for(const side of sides){
    const u=x+side*4.55
    post(u,1.429,d,.036,.827,brass)
    box(u,1.818,d,.882,.051,.606,oak,'walnut')
    for(let i=-1;i<=1;i++){
      post(u+i*.261,1.278,d,.207,.428,0x713e22,'polymer')
      post(u+i*.261,1.493,d,.214,.046,brass)
    }
    // Countertop: espresso grinder and twin urns, with a glazed pastry case
    // and serving trays opposite. The middle remains clear at the register.
    const a=x+side*1.205,b=29.078
    if(side===1){
      round(a,1.12,b,1.48,.106,.698,ink,'polymer')
      for(const dir of sides){
        const v=a+dir*.351
        post(v,1.411,b,.469,.51,silver,'brushed')
        post(v,1.656,b,.48,.048,black)
        post(v,1.826,b,.38,.292,0x5d3021,'lacquer')
        post(v,1.991,b,.398,.062,black)
        round(v,1.423,b-.235,.311,.338,.129,ink,'polymer')
        box(v,1.49,b-.303,.18,.075,.018,0xadedcb,'lit')
        post(v,1.218,b-.307,.112,.107,ivory)
      }
    }else{
      box(a,1.111,b,1.57,.088,.754,brass,'alloy')
      box(a,1.494,b-.365,1.561,.682,.023,0xdce9ea,'glass')
      for(const dir of sides){
        box(a+dir*.768,1.495,b,.038,.688,.717,silver,'alloy')
        box(a+dir*.742,1.495,b-.336,.013,.667,.021,warm,'lit')
      }
      for(let i=0;i<=2;i++){
        const y=1.163+i*.331
        box(a,y,b,1.536,.034,.754,ivory,'stone')
        box(a,y-.007,b-.38,1.541,.022,.012,brass,'alloy')
        if(i===2)break
        // Use a different strip in each chilled bay. The cake plates in
        // the wings are on the customer side of the photographic inserts.
        box(a,y+.1655,b+.173,1.013,.297,.052,ink,'lacquer')
        photo(a,y+.1655,b+.14,.977,.287,5,'S',i?[0,.01,1,.311]:[0,.577,1,.345])
        for(const j of sides){
          box(a+j*.506,y+.1655,b,.017,.297,.554,silver,'brushed')
          const at=a+j*.628
          post(at,y+.037,b-.091,.219,.042,ivory,'polymer')
          if(i)for(let k=-1;k<=1;k++)
            round(at+.047*k,y+.104-.021*Math.abs(k),b-.087+.029*Math.abs(k),.084,.092,.124,0xc1772f,'polymer')
          else{
            post(at,y+.118,b-.085,.182,.116,0x843e22,'polymer')
            post(at,y+.184,b-.085,.193,.036,0xffdda6,'polymer')
            post(at,y+.219,b-.085,.061,.042,0xb7352c,'lacquer')
          }
        }
      }
    }
  }
  box(x,.466,d,w,.932,h,silver,'brushed')
  box(x,.98,d,w,.096,h,ink,'stone')
  box(x,2.086,d,w-.726,.262,h,silver,'brushed')
  box(x,1.947,d-.414,w-.879,.03,.085,warm,'lit')
  for(let i=-3;i<=3;i++){
    box(x+i,1.092,d,.815,.16,.675,silver,'alloy')
    box(x+i,1.175,d,.72,.026,.565,[0xb67330,0x844429,0x6e8341][(i+4)%3])
  }
  for(const side of sides){
    const u=x+side*6.955
    // Keep the menu lines outside the extractor hood. The photograph
    // sits above the lettering, inside a separate brushed-metal frame.
    box(u,2.081,32.944,2.471,3.63,.062,pale,'oak')
    box(u,2.929,32.891,2.228,1.535,.078,brass,'brushed')
    photo(u,2.929,32.844,2.13,1.42,side<0?4:3,'S')
    box(u,3.698,32.801,2.263,.081,.188,green,'lacquer')
    box(u,3.648,32.734,2.101,.024,.036,warm,'lit')
    for(let j=0;j<3;j++){
      box(u,.932+j*.486,32.902,2.211,.469,.047,green,'lacquer')
      sign(u,.932+j*.486,32.874,2.128,.414,
        (side<0?['Croissant','Fruit bowl','Sandwich']:['Coffee','Earl Grey','Matcha latte'])[j],'','S',green,warm)
    }
  }
  for(const j of [-1,0,1]){
    const u=x+j*3.32
    box(u,3.143,d-.093,3.188,1.553,.174,black)
    for(const s of sides)post(u+s*.97,4.339,d-.093,.062,.986,silver)
    if(!j)screen(x,3.143,d-.19,2.52,1.4175,'food')
    else sign(u,3.143,d-.19,3.05,1.393,j<0?(hk?'取餐':'お渡し'):(hk?'飲品':'お飲み物'),j<0?'Pick up':'Drinks','S',0x673521)
  }
}

// Duty free. Put the tall cases on the back wall, leaving sight lines
// between waist-high gondolas and a full-depth centre aisle.
const accents=[0xab683e,0x38515a,0x9d4351,0xcdad77,0x47685f,0xc4a7a2]
function stock({box,post,round},x,y,d,n,travel,offset){
  const dir=offset===3&&d<31?1:-1
  for(let i=0;i<n;i++){
    const u=x+(i-(n-1)/2)*(travel?.531:.306)
    // Group products in short runs, varying the package, cap and label.
    const sku=Math.floor(i/2)+offset,tone=accents[sku%accents.length]
    if(travel){
      const h=.19+.035*(sku%3)
      round(u,y+h*.5,d,.374,h,.212,tone,'leather')
      round(u,y+h*.776,d+dir*.085,.366,h*.44,.079,tone,'leather')
      box(u,y+h*.56,d+dir*.123,.061,.052,.021,brass,'alloy')
      for(const s of sides)box(u+s*.075,y+h+.043,d,.017,.105,.023,0x422819)
      round(u,y+h+.094,d,.172,.024,.034,0x422819,'leather')
    }else if(sku%3===0){
      const h=.189+.042*(sku%4)
      box(u,y+h/2,d,.142,h,.131,tone,'lacquer')
      box(u,y+h*.58,d+dir*.066,.101,.053,.007,ivory)
      box(u,y+h*.58,d+dir*.071,.059,.014,.004,brass,'alloy')
      box(u,y+h-.016,d,.144,.012,.135,brass,'alloy')
    }else{
      // Flacons sit on the shelf. Build upward from a weighted base so
      // shoulder, atomiser neck, ferrule and cap meet without overlapping.
      const style=(sku*3+i%2+offset)%5
      const h=[.148,.093,.213,.128,.172][style]
      const width=[.139,.167,.107,.154,.123][style]
      const cap=[black,brass,0x664036,0xecd0a2,0xb6c2cd][style]
      const neck=[.041,.026,.052,.032,.038][style]
      let top=y
      const layer=(diameter,height,colour,finish)=>{
        post(u,top+height/2,d,diameter,height,colour,finish)
        top+=height
      }
      layer(width,.012,0xe4ceb2,'lacquer')
      if(style===1||style===3){
        const depth=width*.71
        round(u,top+h/2,d,width,h,depth,tone,'lacquer')
        box(u,top+h*.54,d+dir*(depth/2+.002),width*.48,h*.47,.004,ivory)
        top+=h
      }else{
        const band=h*.27
        layer(width,h*.36,tone,'lacquer')
        layer(width,band,style===2?0xe3c69e:ivory,'polymer')
        layer(width,h*.37,tone,'lacquer')
      }
      layer(width*.79,.017,tone,'lacquer')
      layer(width*.54,.013,tone,'lacquer')
      layer(.035,neck,style%2?brass:silver,'alloy')
      layer(.046,.011,brass,'alloy')
      layer([.074,.059,.048,.087,.064][style],[.039,.042,.042,.036,.057][style],
        cap,style===0||style===2?'lacquer':'alloy')
    }
  }
}
function wallCase(k,x,d,w,depth,travel){
  const h=depth-.11
  const {box,sign,hk}=k
  box(x,1.645,d+.35,w,3.29,.292,ink)
  box(x,.341,d,w,.682,h,pale,'oak')
  const label=x<-24?['FRAGRANCE','香水','フレグランス']:x<-16?['BEAUTY','美妝','コスメ']:
    x<-10?['LEATHER','皮具','レザー']:['TRAVEL','旅行配件','トラベル用品']
  sign(x,2.943,d+.185,w-.12,.539,label[0],label[hk?1:2],'S',ink,warm)
  box(x,1.637,d+.174,w-.206,1.912,.047,pale,'terrazzo')
  box(x,2.629,d,w,.092,h,brass,'alloy')
  for(let j=-1;j<=1;j++){
    box(x+j*1.169,.337,d-.504,1.15,.562,.043,oak,'walnut')
    box(x+j*1.169,.517,d-.529,.344,.026,.027,brass,'alloy')
  }
  for(const s of sides)box(x+s*(w/2-.057),1.657,d,.114,3.31,h,brass,'alloy')
  // Match the three shelf cuts in the atlas. The travel bay at the
  // far end remains modelled throughout, including the higher fourth row.
  const range=x<-24?0:x<-16?1:x<-10?2:null
  const featured=range!==null
  for(let j=0;j<(featured?3:4);j++){
    const y=.728+j*(featured?.618:.49)
    box(x,y,d,w-.179,.073,h,pale,'terrazzo')
    box(x,y-.041,d-.44,w-.24,.028,.079,warm,'lit')
    if(!featured){
      stock(k,x,y+.037,d-.14,6,true,j+Math.floor(-x))
      continue
    }
    const centre=y+.309
    box(x,centre,d+.105,1.826,.545,.061,ink,'lacquer')
    const crop=[[0,.646,1,.344],[0,.318,1,.33],[0,0,1,.32]][j]
    k.photo(x,centre,d+.068,1.785,.531,range,'S',crop)
    for(const side of sides){
      const u=x+side*1.36
      box(x+side*.923,centre,d-.136,.034,.546,.619,brass,'brushed')
      box(u,y+.057,d-.19,.788,.041,.452,0xf2e1c8,'oak')
      stock(k,u,y+.0775,d-.21,travel?1:2,travel,j+range+side+1)
      box(u,y+.082,d-.429,.236,.119,.028,ink,'lacquer')
      box(u,y+.092,d-.446,.151,.037,.008,ivory)
    }
    box(x,y+.065,d-.391,1.815,.061,.038,brass,'brushed')
    box(x,y+.129,d-.369,1.812,.106,.016,0xdce9ea,'glass')
  }
}
function island(k,x,d,w,h,travel){
  const {box,round,sign,post}=k
  // Floor island with overhead task lights and a lit product header.
  box(x,3.447,d,w-.06,.129,.244,ink)
  for(const s of sides){
    post(x+s*2.184,4.125,d,.029,1.413,brass)
    box(x+s*1.762,3.367,d,1.929,.041,.186,warm,'lit')
    box(x+s*(w/2-.036),.515,d,.059,.741,h-.16,brass,'brushed')
    if(s===(x<-16?1:-1)){
      // A tightly cropped pair of samples on the aisle end of each gondola.
      const id=travel?2:x<-16?0:1
      const crop=[[.231,.313,.426,.332],[.156,.636,.46,.36],[.376,.646,.373,.344]][id]
      const width=[.738,.738,.62][id]
      box(x+s*(w/2-.011),.515,d,.013,.667,width+.096,ink,'lacquer')
      k.photo(x+s*(w/2-.001),.515,d,width,.56,id,s>0?'E':'W',crop)
    }
  }
  box(x,3.113,d,2.974,.581,.151,ink)
  sign(x,3.11,d-.083,2.871,.503,travel?'BAGS  &  LEATHER':x<-16?'FRAGRANCE':'SKIN CARE','','S',ink,warm)
  for(let i=-5;i<=5;i++)box(x+i*.479,.52,d,.045,.617,h-.062,brass,'alloy')
  box(x,.117,d,w-.293,.234,h-.178,ink)
  box(x,.56,d,w-.123,.766,h-.115,0xe8d7bc,'oak')
  box(x,.856,d,w-.095,.041,h-.091,warm,'lit')
  round(x,.953,d,w,.09,h,pale,'terrazzo')
  box(x,1.16,d,w-.173,.324,.435,ink)
  box(x,1.318,d,w-.161,.049,.474,brass,'alloy')
  stock(k,x,1.3425,d,travel?9:16,travel,1)
  for(const s of sides)stock(k,x,.998,d+s*.445,travel?10:17,travel,s+2)
}
function showcase({post,animate},x,d,w,h,blue){
  post(x,.109,d,w-.067,.218,black)
  post(x,.461,d,w-.119,.627,pale,'terrazzo')
  post(x,.791,d,w,.049,brass)
  post(x,.825,d,w-.039,.023,warm,'lit')
  // A freestanding suitcase slowly rotates with the display turntable.
  animate(({post,bag})=>{
    post(0,.025,0,1.211,.05,ink)
    bag(0,.05,0,0,blue?navy:0xb27743)
    return (object,t)=>{
      object.position.set(x,.836,-d)
      object.rotation.y=t*.198+(blue?Math.PI:0)
    }
  })
}
