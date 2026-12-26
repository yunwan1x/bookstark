import {cell} from '../city/geom.js'

// Narrow shelves and equipment against the rear wall. The front and
// side faces have their own depth, also seen when walking behind a counter.
const wood=0x875632,walnut=0x513526,steel=0x757d7f,brass=0xc68947,glass=0xcee5e1
const light=0xffe6a7,ink=0x1c272b,cream=0xead7b8
export function bottle({rod,point,b},x,y,d,h,tint,wrap,brand){
  const bands=[[0,.184],[.205,.184],[.638,.182],[.768,.18],[.907,.081],[.966,.08]]
  for(let i=1;i<bands.length;i++){
    const [low,r]=bands[i-1],[high,u]=bands[i]
    rod([x,y+h*low,d],[x,y+h*high,d],h*r,i===2?wrap:tint,7,h*u,'indoor')
  }
  rod([x,y+.959*h,d],[x,y+h,d],.102*h,wrap,8,.102*h,'indoor')
  if(brand===undefined)return
  const [u,v,w,,,,,z]=cell(brand,4,2,.003)
  const uv=j=>u+(w-u)*j/3
  const p=(a,f)=>point(x+.196*h*Math.sin(a),y+f*h,d-.196*h*Math.cos(a))
  for(const turn of [0,Math.PI])for(let j=0;j<3;j++){
    const a=turn+(j-1.5)*Math.PI/4,r=a+Math.PI/4
    b.quad('shelf',p(a,.208),p(r,.208),p(r,.63),p(a,.63),0xffffff,
      [uv(j),v,uv(j+1),v,uv(j+1),z,uv(j),z])
  }
}
function teaBack(t){
  const {room,box,rod,detail}=t
  room(72.218,2.349,-.438,.528,4.384,6.939,walnut)
  room(71.925,.657,-.44,1.003,1.01,6.751,wood)
  box(71.913,1.176,-.44,1.12,.094,6.807,cream,'counter')
  for(let j=0;j<7;j++){
    const d=-3.252+.939*j
    room(71.397,.694,d,.034,.873,.896,j%2?0xa87d50:0xa57041)
    room(71.371,.999,d,.046,.042,.265,brass)
  }
  for(const h of [1.984,2.836,3.622]){
    room(71.763,h,-.434,.578,.084,6.811,wood)
    box(71.475,h-.058,-.427,.031,.026,6.492,light,'lit')
  }
  for(let i=0;i<19;i++){
    const z=-3.538+.344*i
    const c=[0xe1d3ad,0x53765f,0x7b3430,0xdeb659][Math.floor(i/5)]
    rod([71.708,2.027,z],[71.708,2.377,z],.117,c,8,.117,'indoor')
    rod([71.708,2.374,z],[71.708,2.405,z],.122,brass,8,.122,'indoor')
    room(71.588,2.204,z,.014,.129,.085,cream)
    if(i<8)rod([71.702,2.873,z],[71.702,3.211,z],.094,cream,9,.152,'indoor')
  }
  for(const d of [-2.844,-2.234,.814]){
    rod([71.666,1.21,d],[71.666,1.679,d],.183,steel,10,.181,'indoor')
    rod([71.666,1.677,d],[71.666,1.7,d],.187,ink,10)
    room(71.45,1.542,d,.109,.043,.051,ink)
  }
  detail('bakery',71.668,3.21,.982,3.073,.642)
  room(71.7,3.217,.986,.043,.678,3.237,wood)
  for(let j=0;j<9;j++)room(71.655,1.388,1.371+j*.158,.118,.319,.125,glass)
}
function gifts(t){
  const {room,box,detail}=t
  room(72.177,2.289,19.587,.437,4.152,8.733,walnut)
  for(let i=0;i<5;i++){
    room(71.682,.323,16.243+i*1.704,.987,.352,1.682,wood)
    room(71.634,1.782,15.432+i*1.69,.814,3.084,.085,wood)
  }
  room(71.634,1.782,23.861,.814,3.084,.085,wood)
  for(const y of [.499,1.124,1.749,2.374,3.003]){
    room(71.645,y,19.635,.879,.059,8.464,wood)
    box(71.308,y-.04,19.625,.075,.026,8.316,light,'lit')
  }
  const colors=[0xa44829,0xdfc492,0x647b58,0xb88741]
  for(let i=0;i<5;i++)for(let j=0;j<4;j++){
    const d=16.265+i*1.689,y=.539+j*.625,c=colors[(i+j)%4]
    for(let n=-1;n<=1;n++){
      const z=d+n*.486
      room(71.578,y+.208,z,.386,.41,.436,c)
      room(71.373,y+.206,z,.041,.391,.065,cream)
      room(71.363,y+.295,z,.051,.073,.421,brass)
      if(j%2)room(71.556,y+.429,z,.392,.05,.445,walnut)
    }
  }
  detail('market',71.844,3.664,19.598,3.749,.828)
}
export function backwall(t){
  teaBack(t)
  gifts(t)
}
