import * as T from 'three'
import scriptMark from '../../assets/cola.svg'

import {marks} from './brand-marks.js'
import {classic} from '../sim/brands.js'

function label(g,text,x,y,size,max,weight=800){
  g.font=weight+' '+size+'px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif'
  g.textBaseline='middle'
  g.textAlign='center'
  g.lineWidth=size*.035
  g.strokeStyle=g.fillStyle
  g.lineJoin='round'
  if(weight>=800)g.strokeText(text,x,y,max)
  g.fillText(text,x,y,max)
}
function vector(g,design,x,y,size){
  if(design.image){
    const img=design.image,s=size/Math.max(img.width,img.height)
    g.drawImage(img,x-img.width*s/2,y-img.height*s/2,img.width*s,img.height*s)
  }else if(marks[design.id]){
    g.save()
    if(design.id==='chinasouthernairlines'){
      // Separate the kapok from the tail-shaped surround in the source.
      const flower=marks[design.id].split('M24 ')[0]
      g.translate(x,y)
      g.scale(size/10.4,size/10.4)
      g.translate(-14.8,-12.73)
      const contour=new Path2D(flower.slice(flower.lastIndexOf('M')))
      g.lineJoin='round'
      g.fillStyle=g.strokeStyle='#fff'
      g.lineWidth=.58
      g.stroke(contour)
      g.fillStyle='#c90226'
      g.fill(contour)
      g.fillStyle='#fff9eb'
      g.fill(new Path2D(flower),'evenodd')
    }else{
      g.translate(x-size/2,y-size/2)
      g.scale(size/24,size/24)
      g.fill(new Path2D(marks[design.id]))
    }
    g.restore()
  }
}
function cola(g,y){
  g.save()
  g.translate(10,y+5)
  g.scale(2028/615.08,502/192.94)
  const paths=new DOMParser().parseFromString(scriptMark,'image/svg+xml')
  for(const path of paths.querySelectorAll('path'))g.fill(new Path2D(path.getAttribute('d')))
  g.restore()
}
const pale=color=>{
  const n=parseInt(color.slice(1),16)
  return .2126*(n>>16)+.7152*((n>>8)&255)+.0722*(n&255)>162
}
export const hasBadge=d=>!!(d&&(marks[d.id]||d.image))
// The upper half holds titles. The lower half holds a square tail badge
// or a second wide title. Repainting keeps the WebGL texture allocation.
export function signature(design=classic,target){
  const c=target?.image||document.createElement('canvas')
  c.width=2048
  c.height=1024
  const map=target||new T.CanvasTexture(c)
  map.anisotropy=8
  map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  const g=c.getContext('2d')
  g.fillStyle='#fffdf8'
  if(design.id==='cola'){
    cola(g,0)
    cola(g,512)
    return map
  }
  const icon=hasBadge(design)
  const {paint,name,sub}=design
  const contrast=pale(paint)?'#142031':'#fffef9'
  const dark=design.design===3
  g.fillStyle=dark?contrast:pale(paint)?'#182b38':paint
  const gap=icon?Math.max(0,4-Array.from(name).length)*155:0
  if(icon)vector(g,design,262+gap,241,442)
  if(!dark&&design.category==='航空出行')g.fillStyle='#132b4a'
  const width=icon?1472:1980
  const x=icon?1264-gap*.25:1024
  const extra=sub&&name.toLowerCase()!==sub.toLowerCase()
  label(g,name,x,extra?177:238,extra?340:446,width)
  if(extra)label(g,sub,x,427,132,width,800)
  g.fillStyle=contrast
  if(icon)vector(g,design,1024,768,488)
  else label(g,name,1024,758,456,1992)
  return map
}
function enamel(g,x,y,d){
  const {paint,trim,design}=d,paper='#fafbf9'
  g.fillStyle=design===3?paint:paper
  g.fillRect(0,0,4096,512)
  const stripe=(depth,color)=>{
    g.beginPath()
    const level=v=>y(v-depth)
    g.moveTo(0,level(-1.08))
    if(design===1){
      g.lineTo(x(13),level(-1.08))
      g.quadraticCurveTo(x(22),level(-1.08),x(27),level(5.7))
    }else if(design===2){
      g.lineTo(x(-12),level(-2.32))
      g.lineTo(x(6),level(-1.52))
      g.lineTo(x(27),level(5.8))
    }else{
      g.bezierCurveTo(x(-29),level(-2.15),x(-19),level(.5),x(-7),level(-.9))
      g.bezierCurveTo(x(8),level(-2.74),x(14),level(-1.84),x(26),level(4.83))
    }
    g.lineTo(4096,level(7.2));g.lineTo(4096,512);g.lineTo(0,512)
    g.closePath()
    g.fillStyle=color;g.fill()
  }
  stripe(0,trim)
  stripe(design===2?.7:.21,paper)
  stripe(design===2?.81:.35,paint)
  if(design===1)stripe(.97,paper)
  if(design===3)stripe(.75,trim)
}
export function fuselagePaint(g,x,y,design=classic){
  if(design.id==='chinasouthernairlines'){
    // The window stripe runs through the lower cabin glazing. The bottom
    // edges drop around the nose. Stagger the tapered aft ends at the doors.
    g.fillStyle='#fafbf9'
    g.fillRect(0,0,4096,512)
    function ribbon(high,low,z,color,bow=0){
      const path=(h,b)=>y(h-b)
      g.beginPath()
      g.moveTo(0,path(high,bow))
      g.bezierCurveTo(x(-34),path(high,bow),x(-32.4),y(high),x(-26),y(high))
      g.lineTo(x(z),y(high))
      g.lineTo(x(z-.74),y(low))
      g.lineTo(x(-26),y(low))
      g.bezierCurveTo(x(-32.4),y(low),x(-34),path(low,bow),0,path(low,bow))
      g.closePath()
      g.fillStyle=color
      g.fill()
    }
    ribbon(.978,.262,20.21,'#0877b7',.27)
    ribbon(.299,.192,19.39,'#d39a41',.27)
    ribbon(.221,-.845,18.71,'#092960',.41)
    ribbon(-.82,-.923,17.98,'#deb35e',.42)
    ribbon(-.899,-1.572,17.28,'#0778b8',.46)
    return
  }
  if(design.id!=='cola')return enamel(g,x,y,design)
  g.fillStyle='#ed0a20'
  g.fillRect(0,0,4096,512)
  // Two offset curves form a tapered ribbon below the cabin windows.
  function wave(depth,color) {
    g.beginPath()
    g.moveTo(0,y(-1.39-depth*.44))
    g.bezierCurveTo(x(-30),y(-2.2-depth*.68),x(-18),y(1.17-depth*1.23),x(-7),y(-.69-depth))
    g.bezierCurveTo(x(6),y(-2.96-depth*.68),x(17),y(-2.23-depth*.44),x(26),y(-.57-depth*.85))
    g.bezierCurveTo(x(34),y(.91-depth*1.2),x(35),y(1.81-depth*.43),4096,y(2.31-depth*.15))
    g.lineTo(4096,512);g.lineTo(0,512);g.closePath()
    g.fillStyle=color;g.fill()
  }
  wave(0,'#fffcf5')
  wave(.32,'#a80b1a')
  wave(.51,'#fffefa')
}

// The mesh side determines reading direction. Sample both sides at the
// same physical station, with a clear margin around passenger windows.
const ink=(mask='')=>`
  vec2 extent=abs(markUv-.5);
  vec4 decal=texture2D(signature,vec2(markUv.x,markUv.y*.5+offsetV));
  float label=${mask}decal.a*step(max(extent.x,extent.y),.496);
  diffuseColor.rgb=mix(diffuseColor.rgb,decal.rgb*.94,label);`
export const markings={
  body:`
    float offsetV=.5;
    vec2 markUv=vec2(.5-sign(p.x)*(p.z-titleFrame.x)/titleFrame.z,.5+(p.y-titleFrame.y)/titleFrame.w);
    `+ink(),
  nacelle:`
    float offsetV=0.;
    vec2 dim=mix(vec2(2.71,.873),vec2(6.04,1.51),badge);
    vec2 markUv=vec2(.5-sign(p.x)*(p.z+.44)/dim.x,.5+(p.y-.04)/dim.y);
    `+ink('(1.-bareCowling)*')+`
    float line=abs(p.y+.765-.19*cos((p.z+.65)*1.51));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.923,.88),(1.-badge)*(1.-smoothstep(.077,.109,line)));`,
  fin:`
    float offsetV=0.;
    vec2 pTail=p.zy-mix(vec2(31.72,8.55),vec2(28.25,11.45),airbus);
    vec2 local=mix(vec2(dot(pTail,vec2(.811,.585)),dot(pTail,vec2(-.585,.811))),pTail,badge);
    vec2 dim=mix(mix(vec2(8.2,2.62),vec2(7.2,2.45),airbus),vec2(4.,1.)*mix(4.96,6.12,airbus),badge);
    vec2 markUv=vec2(.5-sideSign*local.x/dim.x,.5+local.y/dim.y);
    `+ink()
}
