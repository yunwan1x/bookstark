import * as T from 'three'
import {landingThreshold} from '../sim/regions.js'
import {surfaceBatch} from './structures.js'
import {wetMarking} from './wet-runway.js'
import {mesh} from './primitives.js'
import {papiUnits} from './papi.js'
import {canvas} from './terrain.js'

// Original straight-edged outlines, in metres on a 9 m grid. Horizontal
// strokes are deeper than the uprights for the pilot's foreshortened view.
// EASA CS ADR-DSN.L.525 Fig L-2 and Japan MLIT 設計要領 3.14.3.
// A shape consists of an outer contour followed by its open counters.
const glyphs={
  0:[[0,0,3,0,3,9,0,9],[.8,1.5,2.2,1.5,2.2,7.5,.8,7.5]],
  1:[[.3,0,1.1,0,1.1,9,.3,9,.3,1.6,0,1.6,0,.36]],
  2:[[0,0,3,0,3,3.05,.8,6.6,.8,7.5,3,7.5,3,9,0,9,0,6.4,2.2,2.85,2.2,1.5,.8,1.5,.8,2.4,0,2.4]],
  3:[[0,0,3,0,3,2.5,1.95,3.6,3,4.7,3,9,0,9,0,7.5,2.2,7.5,2.2,5.05,.82,3.6,2.2,2.15,2.2,1.5,0,1.5]],
  4:[[1.36,0,2.16,0,1.1,5.6,2.3,5.6,2.3,2.7,3.1,2.7,3.1,5.6,3.9,5.6,3.9,7.1,3.1,7.1,3.1,9,2.3,9,2.3,7.1,0,7.1]],
  5:[[0,0,3,0,3,1.5,.8,1.5,.8,2.7,3,2.7,3,9,0,9,0,7.5,2.2,7.5,2.2,4.2,0,4.2]],
  6:[[2.2,-.45,2.2,.62,.8,1.93,.8,3.5,3,3.5,3,9,0,9,0,1.5],[.8,5,2.2,5,2.2,7.5,.8,7.5]],
  7:[[0,0,3.5,0,1.18,9,.34,9,2.28,1.5,0,1.5]],
  8:[[0,0,3,0,3,3.2,2.26,3.9,3,4.6,3,9,0,9,0,4.6,.74,3.9,0,3.2],
    [.8,1.5,2.2,1.5,2.2,3.14,.8,3.14],[.8,4.66,2.2,4.66,2.2,7.5,.8,7.5]],
  L:[[0,0,.8,0,.8,7.5,3,7.5,3,9,0,9]],
  R:[[0,0,3,0,3,5.3,2.23,5.3,3,9,2.16,9,1.39,5.3,.8,5.3,.8,9,0,9],[.8,1.5,2.2,1.5,2.2,3.8,.8,3.8]],
  C:[[0,0,3,0,3,2.12,2.2,2.12,2.2,1.5,.8,1.5,.8,7.5,2.2,7.5,2.2,6.88,3,6.88,3,9,0,9]]
}
glyphs[9]=glyphs[6].map(loop=>loop.map((v,i)=>(i%2?9:3)-v))

function runwayEnd(r,reverse){
  const n=parseInt(r.runway,10),side=r.runway.replace(/^\d+/,'')
  const number=String(reverse?(n+17)%36+1:n).padStart(2,'0')
  const suffix=reverse?({L:'R',R:'L',C:'C'}[side]??''):side
  // The 34L/16R characters are twice the 07R/25L size. Keep the 6 m
  // separation between the letter and the two digits, and 12 m clear at
  // either end. Both ends are measured inward from their landing thresholds.
  const scale=r.id==='tokyo'?2:1,height=9*scale
  const first=48,digits=first+(suffix?height+6:0),last=digits+height
  const origin=landingThreshold(r,reverse)
  const station=d=>reverse?origin-d:origin+d
  const displacement=reverse?r.length-origin:origin
  const width=ch=>Math.max(...glyphs[ch][0].filter((v,i)=>i%2===0))*scale
  const gap=number==='11'?3.8:2.2
  const span=width(number[0])+gap+width(number[1])
  const chars=[
    [number[0],-span/2,last],
    [number[1],span/2-width(number[1]),last]
  ]
  if(suffix)chars.push([suffix,-width(suffix)/2,first+height])
  return {station,displacement,name:number+suffix,chars,scale,span,first,last}
}

// Build the mask once per end. Pad the hooks and give each mip a clear
// border. The reciprocal plate rotates as a unit, never mirroring a digit.
function designator(root,end,reverse,coat){
  const {station,name,chars,scale,span,first,last}=end
  const width=span+2*scale,length=last-first+2*scale
  const label=canvas(256,512),ctx=label.getContext('2d')
  ctx.fillStyle='#fff'
  const u=label.width/width,v=label.height/length
  for(const [letter,x,top] of chars){
    ctx.beginPath()
    for(const contour of glyphs[letter]){
      for(let i=0;i<contour.length;i+=2){
        const px=(width/2+x+contour[i]*scale)*u
        const py=(last+scale-top+contour[i+1]*scale)*v
        if(i)ctx.lineTo(px,py)
        else ctx.moveTo(px,py)
      }
      ctx.closePath()
    }
    ctx.fill('evenodd')
  }
  const mask=new T.CanvasTexture(label)
  mask.anisotropy=8
  const geometry=new T.PlaneGeometry(width,length).rotateX(-Math.PI/2)
  const m=mesh(root,geometry,paintMaterial(true),0,.004,-station((first+last)/2))
  m.name='Runway '+name
  if(reverse)m.rotation.y=Math.PI
  coat(m,mask)
}

function paintMaterial(masked=false){
  return new T.MeshStandardMaterial({color:0xeeeae1,roughness:.76,
    transparent:masked,depthWrite:!masked,polygonOffset:true,polygonOffsetUnits:-7,polygonOffsetFactor:-.34})
}

// Register the same asphalt grains and 5 m paving joints as the dry strip.
// Keep paint below the existing dry rubber decal at y=.017. The wet pass
// separately combines the wheel tracks, grooves, lamp and reflected scene.
function dryPaint(object,asphalt,mask){
  const {material,geometry}=object
  if(mask)material.alphaMap=mask
  if(!asphalt)return
  if(mask){
    mask.channel=1
    geometry.setAttribute('uv1',geometry.attributes.uv)
  }
  object.updateMatrix()
  const position=geometry.attributes.position,point=new T.Vector3()
  const uv=new T.BufferAttribute(new Float32Array(2*position.count),2)
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(object.matrix)
    uv.setXY(i,point.x/18,-point.z/18)
  }
  geometry.setAttribute('uv',uv)
  Object.assign(material,{map:asphalt,bumpMap:asphalt,bumpScale:.054})
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float across=abs(vMapUv.x*18.);
      float pixel=max(.001,fwidth(across));
      float seam=abs(fract(across*.2+.5)-.5)*5.;
      float joint=(1.-smoothstep(.007,.011+pixel,seam))*min(1.,.022/pixel);
      joint*=step(2.,across)*step(across,29.);
      float grain=sampledDiffuseColor.r;
      float loss=.29*(1.-smoothstep(.022,.105,grain));
      vec3 pigment=diffuse*(.73+.17*smoothstep(.022,.205,grain));
      diffuseColor.rgb=mix(pigment,diffuseColor.rgb,loss)*(1.-.54*joint);
    `).replace('#include <alphamap_fragment>',`
      #ifdef USE_ALPHAMAP
        diffuseColor.a*=texture2D(alphaMap,vAlphaMapUv).a;
      #endif
    `)
  }
}

export function markings(root,r,wetStrip,asphalt){
  const marks=surfaceBatch(),height=.004
  function coat(object,mask){
    object.receiveShadow=true
    if(wetStrip)wetMarking(wetStrip,object,mask)
    else dryPaint(object,asphalt,mask)
  }
  function stripe(x,s,w,l){
    const n=Math.ceil(l/60),left=x-w/2,right=x+w/2
    for(let i=0;i<n;i++){
      const a=-s-l/2+l*i/n,b=a+l/n
      marks.quad([left,height,a],[left,height,b],[right,height,b],[right,height,a])
    }
  }
  const half=Math.min(30,r.width/2),edge=r.width>=30?.9:.45
  const ends=[runwayEnd(r,false),runwayEnd(r,true)]
  const near=ends[0].station(0),far=ends[1].station(0)
  for(const sign of [-1,1])stripe(sign*(half-edge/2),(near+far)/2,edge,far-near)
  const count=r.width>=60?16:r.width>=45?12:r.width>=30?8:r.width>=23?6:4
  const key=Math.min(1.7,(half-edge)/count)
  for(const [index,end] of ends.entries()){
    const {station,displacement}=end
    // The landing distance includes the opposite displaced area. Paint
    // stops at its bar, leaving the intervening pavement for the arrows.
    const available=r.length-displacement
    // CS ADR-DSN.L.535 Fig L-3(B), permanent displacement. Use negative
    // landing distances before the bar. Rotate the head as a whole at 16R
    // so the two halves keep their upward winding on the reverse approach.
    for(let d=20;d+30<=displacement;d+=50){
      stripe(0,station(-d-17.5),.45,25)
      for(const sign of [-1,1]){
        const q=[[0,0],[sign*10/6,10],[sign*10/12,10],[0,5]]
        if(sign>0)q.reverse()
        marks.quad(...q.map(([x,offset])=>[index?-x:x,height,-station(-d-offset)]))
      }
    }
    // VHHH shows a bar at both ends. The GSI reference for 34L shows
    // the stripes beginning directly after the 6 m clear zone.
    if(displacement||r.id==='hk')stripe(0,station(.9),2*(half-edge),1.8)
    designator(root,end,!!index,coat)
    // Use this simulator's PAPI station on the flown approach. On the
    // reciprocal end use the 400 m long-runway estimate. Keep a 50 m
    // clearance to the next distance-coded touchdown group (L.540–545).
    const training=!index&&available>=2400
    const aim=training?papiUnits(r)[0].s-r.threshold:available>=2400?400:available>=1200?300:available>=800?250:150
    const aimLength=training?50:available>=1200?60:45
    const inner=Math.min(9,(half-edge)*.47)
    const aimWidth=Math.min(10,half-edge-inner)
    const groups=available>=2400?6:available>=1500?4:available>=1200?3:available>=900?2:1
    for(const sign of [-1,1]){
      for(let i=0;i<count/2;i++)stripe(sign*(1.5+2*i)*key,station(21),key,30)
      stripe(sign*(inner+aimWidth/2),station(aim+aimLength/2),aimWidth,aimLength)
      for(let i=1;i<=groups;i++){
        const start=i*150
        if(start+22.5>aim-50&&start<aim+aimLength+50)continue
        const bars=i===groups?1:i<=2?3:i<=4?2:1
        for(let j=0;j<bars&&inner+j*3.3+1.8<=half-edge;j++)
          stripe(sign*(inner+.9+j*3.3),station(start+11.25),1.8,22.5)
      }
    }
  }
  // Fit one symmetric rhythm from end to end, without a clipped dash
  // intruding into the reciprocal designator or landing on its letter.
  const first=ends[0].station(ends[0].last+12),last=ends[1].station(ends[1].last+12)
  const dash=r.id==='tokyo'?36:30,span=last-first-dash
  const intervals=Math.floor(span/(r.id==='tokyo'?60:50))
  if(intervals>0)for(let i=0;i<=intervals;i++)stripe(0,first+dash/2+span*i/intervals,.9,dash)
  const paint=mesh(root,marks.geometry(),paintMaterial())
  paint.name='Runway markings'
  coat(paint)
}
