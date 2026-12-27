import {stores} from '../sim/gate-layout.js'

const enamel=0xe2e1db,steel=0x899499,carbon=0x23313a,black=0x11191c,light=0xffefcf

export function storefronts({shop,solid,lit,rod,timber,glass,sign,rand}){
  for(const [index,[x,z,w,h]] of stores.entries()){
    const v=z+h
    // Plenum set back from the fascia. Each cartridge sits behind the
    // edge flashing, with paired retainers and a short cove light.
    solid(x,5.765,v-.758,2*w,.688,1.22,0x39454a)
    solid(x,5.506,v-.098,2*w,.077,.325,0x9a9e99)
    solid(x,6.131,v-.636,2*w,.077,1.493,0x9a9e99)
    const units=Math.ceil(w/1.5),pitch=2*w/units
    for(let i=0;i<units;i++){
      const u=x-w+(i+.5)*pitch
      solid(u,5.82,v-.133,pitch-.129,.463,.052,black)
      for(let j=0;j<6;j++){
        solid(u,5.641+j*.071,v-.074,pitch-.175,.031,.093,0x909899)
      }
      for(const side of [-1,1])solid(u+side*(pitch/2-.07),5.82,v-.059,.049,.477,.138,steel)
      lit(u,5.489,v+.069,pitch-.116,.024,.026,light)
    }
    if(index===2){
      // Recessed information bay directly opposite the aircraft portal.
      for(const end of [-1,1]){
        solid(x+end*3.888,2.71,-89,.222,5.42,6,carbon)
        lit(x+end*3.749,2.114,-89,.038,.042,6,light)
      }
      solid(x,5.34,-89,8,.16,6,steel)
      solid(x,4.42,v+.07,7.57,1.57,.17,carbon)
      sign('flight',x,4.42,v+.164,4,1.51,1)
      for(const du of [-2.1,2.1])lit(x+du,5.235,-89,.173,.04,5.8,light)
      continue
    }
    const cafe=index===1||index===4
    const edge=cafe?0x38261f:0x152934
    const fascia=w*2
    solid(x,2.71,z-1.45,fascia,5.42,2*h-2.9,edge)
    solid(x,4.55,v-1.5,fascia,1.76,3,edge)
    solid(x,3.7,v-.21,fascia,.096,.43,steel)
    // Two glazed doors with patch fittings, flanked by paired display
    // windows. Recessed stops and skirting meet the alcove piers.
    const finish=cafe?0x947353:0x9fabae
    solid(x,5.435,v-.136,fascia,.084,.315,0x59646a)
    solid(x,3.792,v-.023,fascia,.043,.101,finish)
    const width=w-.36,run=width-1
    for(const end of [-1,1]){
      const jamb=x+end
      const outer=x+end*width
      const middle=(jamb+outer)/2
      const handle=x+end*1.105
      solid(jamb,1.827,v-.063,.072,3.654,.126,finish)
      solid(middle,1.827,v-.065,.041,3.654,.091,finish)
      solid(middle,.115,v-.085,run,.23,.158,carbon)
      solid(middle,.226,v-.071,run,.038,.176,finish)
      solid(handle,1.143,v+.021,.031,.663,.031,finish)
      for(const y of [.86,1.426])solid(handle,y,v-.017,.037,.037,.097,finish)
      for(const y of [.088,3.558])solid(jamb-end*.144,y,v-.05,.222,.108,.07,finish)
      for(const [a,b] of [[jamb,jamb+end*.94],[jamb,middle],[middle,outer]]){
        const l=Math.min(a,b),r=Math.max(a,b)
        const depth=b===jamb+end*.94?v+.022:v-.05
        glass.quad([l,0,depth],[r,0,depth],[r,3.65,depth],[l,3.65,depth])
      }
    }
    lit(x,3.643,v-.33,fascia-.215,.032,.074,light)
    const name=[1,0,null,2,3][index]
    // A framed lightbox projects slightly forward of the fluted returns.
    // Give the sign atlas its own housing so the ink does not end mid-panel.
    solid(x,4.54,v+.04,7.08,1.512,.122,finish)
    solid(x,4.54,v+.106,6.98,1.431,.031,black)
    sign(name,x,4.54,v+.128,6.91,1.382,1)
    for(const end of [-1,1]){
      const gap=w-3.54,count=Math.ceil(gap/.196)
      for(let i=0;i<count;i++){
        const p=x+end*(3.54+(i+.5)*gap/count)
        solid(p,4.548,v+.027,gap/count*.68,1.435,.077,cafe?0x694839:0x324652)
      }
      // Wrap the return behind the glass with recessed shelf bays. These
      // are visible in oblique views where the flat photo ends abruptly.
      const inner=x+end*(w-.36)
      timber(inner-end*.031,1.794,v-1.59,.064,3.553,2.53,0xffeed8)
      for(const y of [.74,1.47,2.2]){
        solid(inner-end*.196,y,v-2.181,.278,.039,1.292,finish)
        lit(inner-end*.326,y-.023,v-2.181,.014,.011,1.24,light)
        for(let i=0;i<4;i++){
          const size=.242+.045*((index+i)%3)
          solid(inner-end*.178,y+.02+size/2,v-1.704-i*.31,.188,size,.234,
            (cafe?[0xba8250,0xe1b77d,0x695338]:[0x617982,0xb39d77,0xd8d6ca])[i%3])
        }
      }
    }
    for(const s of [-1,1]){
      solid(x+s*(w-.18),1.845,v-1.5,.36,3.69,3,edge)
      for(let k=-1;k<=1;k++)timber(x+s*(w-.18)+.088*k,1.84,v+.023,.064,3.68,.067,0xffeed8)
      lit(x+s*(w-.386),1.82,v-.38,.046,3.64,.066,light)
    }
    const l=x-w+.33,r=x+w-.33,b=cafe?.507:.006,t=cafe?.993:.493
    const u=index<2?.002:.122,q=index<2?.878:.998
    shop.quad([l,0,v-2.872],[r,0,v-2.872],[r,3.71,v-2.872],[l,3.71,v-2.872],0xffffff,[u,b,q,b,q,t,u,t])
    for(const k of [-1,1]){
      const mid=x+k*(1+run*.5),counter=run-.39
      timber(mid,.46,v-.956,counter-.06,.92,.94,0xfff2df)
      solid(mid,.964,v-.956,counter,.088,1.016,enamel)
      lit(mid,.856,v-.472,counter-.13,.033,.032,light)
      if(cafe){
        for(let j=-1;j<=1;j++){
          const a=mid+j*1.18
          rod([a,2.526,v-1],[a,3.7,v-1],.024,black)
          rod([a,2.415,v-1],[a,2.611,v-1],.414,0x935e32)
          lit(a,2.41,v-1,.284,.024,.284,light)
        }
        if(index===4){
          // Tea bar with a tiered tray of caddies in place of espresso machines.
          for(let row=0;row<2;row++){
            const y=1.044+row*.216,a=v-.786-row*.337
            timber(mid,(y+1.008)/2,a,3.122,y-1.008,.334,0xffecc9)
            for(let j=-4;j<=4;j++){
              const p=mid+j*.337
              rod([p,y,a],[p,y+.31,a],.218,j%2?0x545d44:0x995633)
              rod([p,y+.31,a],[p,y+.353,a],.226,0xb79a61)
            }
          }
          continue
        }
        solid(mid,1.24,v-1.021,1.47,.474,.674,steel)
        solid(mid,1.29,v-.662,1.294,.261,.053,carbon)
        for(const side of [-1,1]){
          solid(mid+side*.368,1.338,v-.626,.44,.089,.023,black)
          for(const j of [-1,0,1])lit(mid+side*.368+j*.113,1.351,v-.612,.047,.021,.012,light)
          solid(mid+side*.368,1.197,v-.58,.024,.127,.123,steel)
        }
        for(let i=0;i<5;i++)rod([mid-.484+i*.241,1.482,v-1],[mid-.484+i*.241,1.61,v-1],.109,enamel)
      }else{
        for(const side of [-1,1]){
          const post=mid+side*(counter/2-.128)
          solid(post,1.452,v-1.17,.036,.89,.04,finish)
          for(const y of [1.413,1.849])solid(post,y,v-.914,.037,.029,.566,finish)
        }
        for(let i=0;i<3;i++){
          const y=1+i*.436
          solid(mid,y,v-.91,counter-.112,.032,.632,finish)
          lit(mid,y-.009,v-.592,counter-.18,.013,.009,light)
          if(index===3){
            // Travel accessories on wider centres, with raised handles.
            for(let j=-3;j<=3;j++){
              const px=mid+j*(counter-.81)/6,tint=[0x253748,0xb78859,0x635d51,0x7c4740][(j+i+4)%4]
              solid(px,y+.162,v-.916,.407,.292,.276,tint)
              for(const e of [-1,1])solid(px+e*.084,y+.341,v-.916,.027,.076,.031,0x634830)
              solid(px,y+.376,v-.916,.19,.028,.031,0x634830)
              solid(px,y+.185,v-.773,.082,.034,.014,0xb9a074)
            }
            continue
          }
          for(let j=-7;j<=7;j++){
            const height=.131+rand()*.211
            const px=mid+j*(counter-.6)/14
            if(j%3===0){
              solid(px,y+.051+height,v-.95,.071,.07,.098,0x9d8d6a)
              solid(px,y+.068+height*.3,v-.823,.104,.076,.014,enamel)
            }
            solid(px,y+.016+height/2,v-.95,.153,height,.243,
              [0xa89166,0xecd9c2,0xa5504a,0xf6f4ed,0x2a4350][Math.floor(rand()*5)])
          }
        }
      }
    }
  }
}
