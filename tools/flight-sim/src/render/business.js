import {consolePad,sidePad,seatOffset} from '../sim/seat-support.js'
import {occupiedUpper} from '../sim/cabin-riders.js'
import {seats} from '../sim/passengers.js'
import {screen,placard} from './cabin-finishes.js'
import {upholsteryBatch} from './upholstery.js'

export function business(deck,finish,rows,blocks,shades,add,textiles){
  const {add:seat,build}=upholsteryBatch(deck,finish)
  const chrome=0xb5b8b6,dark=0x333d46
  const upper=blocks.length===2
  for(const x of blocks)for(const [i,z] of rows.entries()){
    const side=Math.sign(x)||1
    shades.push([x,z-.16,2.31,2.18])
    // Veneered divider with a thin edge band and a recessed satin inlay.
    const span=upper?1.551:1.409
    add(x,.586,z+.214,span-.031,1.172,.161,0xa29e96)
    add(x,.96,z+.218,span,.519,.157,0xf7e4ce,0,'walnut')
    add(x,1.22,z+.219,span-.018,.012,.14,chrome,0,'alloy')
    add(x,1.199,z+.297,span-.032,.005,.004,0xa79172,0,'alloy')
    add(x,.466,z-.226,.288,.546,1.09,0x85888a)
    add(x,.724,z-.226,.312,.062,1.096,0xb4b1ad)
    add(x,.763,z-.159,.291,.023,.864,0x464a4b)
    add(x,.763,z-.663,.271,.018,.127,0x262e35)
    for(const sign of [-1,1]){
      seat('arm',x+consolePad.offset*sign,consolePad.y,z-.355,.138,consolePad.height,consolePad.depth,0,0x666565)
      add(x+.071*sign,.773,z-.66,.11,.009,.089,chrome,0,'alloy')
      add(x+.071*sign,.779,z-.66,.098,.007,.078,0x1a2023)
      for(const k of [-1,0,1]){
        add(x+.071*sign+.027*k,.785,z-.66,.022,.009,.051,0x52565a)
        add(x+.071*sign+.027*k,.79,z-.67,.012,.002,.004,k?chrome:0x7fc4ef)
      }
    }
    placard(deck,((upper?81:4)+i)+(x===0?'  D  G':side>0?'  H  K':'  A  C'),x,1.044,z+.081,.209,.038,Math.PI,'#cac5bc','#1b2531')
    add(x,1.046,z+.111,.234,.029,.061,chrome,0,'alloy')
    for(const d of [-1,1]){
      const u=x+side*d*seatOffset(upper),angle=side*d*.078
      const jitter=Math.sin(i*2.38+u*2.345)
      seat('seat',u,.476,z-.243,.564,.144,.629,.025,0x8a8782,angle)
      seat('back',u,.858,z+.017,.568,.751,.197,.154,0x837f7d,angle)
      seat('head',u,1.26,z+.029,.56,.298,.198,.158,0x86837e,angle)
      seat('cover',u,1.26,z+.029,.308,.298,.198,.158,0xfff9ec,angle)
      seat('arm',u+side*d*sidePad.offset,sidePad.y,z-.254,.091,sidePad.height,sidePad.depth,0,0x504f4d,angle)
      // Keep the aisle seats reserved for the boarding party free of loose cushions.
      if(upper?!occupiedUpper('b748',u,z):!seats.some(s=>s.row===z&&Math.abs(s.x-u)<.01))
        seat('pillow',u+.043*jitter,.729,z-.235,.433,.366,.16,.277+.11*jitter,0xfffbf2,angle,-.125*jitter)
      add(u,.259,z-.176,.563,.329,.576,dark)
      add(u+side*d*.294,.513,z-.196,.072,.412,.818,0x939591,angle)
      add(u,.82,z+.312,.532,.545,.087,0xd3cebf)
      textiles.quad([u-.253,.613,z+.358],[u+.253,.613,z+.358],[u+.253,1.078,z+.358],[u-.253,1.078,z+.358],0xeae7e3,screen)
      seat('arm',u,.263,z+.492,.491,.092,.43,0,0x5e6165)
      add(u,.132,z+.492,.444,.189,.315,dark)
      add(u,.481,z+.323,.44,.018,.064,0x4a4847)
      add(u+side*d*.272,.715,z-.605,.056,.026,.131,chrome,angle,'alloy')
    }
  }
  build()
}
