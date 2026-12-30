import {cell} from '../city/geom.js'
import {photoUV} from './blocks-materials.js'
import {groundCover} from './planting.js'

// The offices face the far side of the grove. The last stems stand
// 35 m from the aisle, between the driver and this second pedestrian
// route. One frontage belongs to the same street tile as its tower.
export function officeCourt(b,{pt,pos,block,panel},i,wall){
  const dark=0x424748,stone=i%2?0xc9bfb1:0xbdbcb2
  const brass=i%2?0xa17b56:0x788889
  const face=41.5+[0,1.35,.52,1.86][i]
  const half=[16.7,18.45,14.89,17.23][i]
  const h=i===2?4.83:8.34,top=4.16
  const floor=(x,d,y,w,l,c)=>{
    const a=d-l/2,z=d+l/2
    b.quad('pavers',pt(x,y,a),pt(x,y,z),pt(x+w,y,z),pt(x+w,y,a),c,
      [x/4,a/4,x/4,z/4,(x+w)/4,z/4,(x+w)/4,a/4])
  }
  // The promenade meets the neighbouring bay exactly at half the
  // 49 m tower spacing. All porch slabs overlap the foot of the tower.
  floor(36,0,.072,3.1,49,0xa2a49d)
  floor(39.1,0,.072,wall-39,half*2+2.3,0xc9c2b2)
  block(36,.023,0,.18,.148,49,0x777977,'stone')
  block((face+wall)*.5+.085,h*.5-.06,0,wall-face+.17,h+.12,2*half,stone,'stone')
  block((face+wall)*.5-.12,h+.12,0,wall-face+.64,.26,2*half+.4,dark)
  // The taller podiums have one continuous upper floor and an exposed
  // return at either end. Use one storey of the four-storey photo.
  if(h>5){
    const uv=cell([1,3,0,2][i],2)
    uv[5]=uv[7]=uv[1]+(uv[5]-uv[1])*.25
    const crop=photoUV('towers',uv)
    for(let j=-2;j<=2;j++){
      const w=half*.4,d=j*w
      panel('blockPhoto',face-.04,top+.26,d,w-.16,h-top-.64,0xd7e2dc,crop)
    }
    for(const side of [-1,1]){
      const x=side*(half+.031)
      b.quad('blockPhoto',pt(face+.18,top+.26,x),pt(wall-.25,top+.26,x),
        pt(wall-.25,h-.38,x),pt(face+.18,h-.38,x),0xb0babe,crop)
    }
    block(face-.23,h-.15,0,.56,.37,2*half+.25,stone,'stone')
  }
  // The lobby is recessed between two projecting shop fronts. Keep
  // their photos on the outer face of each return, behind the glass.
  const entry=4.15,w=(half-entry)*.5
  panel('blockPhoto',face-.085,.12,0,2*entry,3.91,0xb6b8ae,photoUV('shop',cell(4,2,4)))
  panel('entryGlass',face-.33,.15,0,2*entry,3.86,0xadbdbb)
  for(const side of [-1,1]){
    const shops=side<0?[3,7,6,0]:[1,6,3,7]
    block(face-.41,2.1,side*(entry+w),.66,4.2,w*2,0x393e3e)
    for(let j=0;j<2;j++){
      const d=side*(entry+(j+.5)*w)
      panel('blockPhoto',face-.79,.22,d,w-.14,3.56,0xb6b3a2,photoUV('shop',cell(shops[(i+j)%4],2,4)))
    }
    panel('entryGlass',face-.88,.18,side*(entry+w),2*w,3.62,0x91a3a7)
    block(face-.86,3.88,side*(entry+w),.59,.32,2*w,brass)
    for(const d of [entry,entry+w,half-.19]){
      block(face-.77,(h+.04)/2,side*d,1.27,h-.03,.386,stone,'stone')
    }
  }
  const edge=39.42+(i%2)*.59
  block((face+edge)/2,top,0,face-edge+.18,.31,2*half+.64,dark)
  block(edge,top+.03,0,.18,.39,2*half+.86,brass)
  for(const d of [-entry,entry]){
    block(edge+.36,2.06,d,.38,4.12,.43,stone,'stone')
    block(edge+.36,.23,d,.58,.39,.63,dark)
  }
  // Two pairs share a sheltered walk. Leave an open cross-view down the
  // central court between them. The planters sit on the outside edge.
  const link=i%2?1:-1,end=(24.5+half)*.5
  block(41,top,link*end,2.07,.26,24.5-half,brass)
  block(41,2.06,link*(half+2.7),.33,4.12,.37,stone,'stone')
  for(const side of [-1,1]){
    const d=side*(half-5.34)
    block(39.66,.37,d,1.09,.66,7.32,stone,'stone')
    block(39.66,.72,d,1.18,.12,7.47,dark)
    for(let j=-2;j<=2;j++){
      groundCover(b,pos(39.66,.676,d+j*1.39),1.26+.21*Math.cos(j+i),j%2?10:6,d+j)
    }
  }
}
