import {splitStaticBatch} from './airport-batches.js'
import {onPavement} from '../sim/taxiways.js'
import * as T from 'three'
import {surfaceBatch} from './structures.js'
import {boxes, mesh} from './primitives.js'
import {concourse} from './concourse.js'
import {airfield,wetReflections} from './airfield.js'
import {canvas} from './terrain.js'

export function markings(root,r) {
  const marks=surfaceBatch()
  function stripe(x,s,w,l){
    const n=Math.ceil(l/60),left=x-w/2,right=x+w/2
    for(let i=0;i<n;i++){
      const a=-s-l/2+l*i/n,b=a+l/n
      marks.quad([left,.031,a],[left,.031,b],[right,.031,b],[right,.031,a])
    }
  }
  for(const sign of [-1,1])stripe(sign*29.3,r.length/2,.63,r.length)
  // Displaced threshold lead-in arrows end before the threshold bar.
  if(r.threshold>=50){
    const arrow=(x,s,stem)=>{
      if(stem)stripe(x,s-16,.62,24)
      for(const sign of [-1,1]){
        const a=x+sign*4.4
        const q=[[x,-s],[a,10-s],[a-sign*1.02,10-s],[x,2.31-s]]
        if(sign>0)q.reverse()
        marks.quad(...q.map(([u,z])=>[u,.031,z]))
      }
    }
    for(let s=r.threshold-43;s>30;s-=40)arrow(0,s,true)
    for(const x of [-22,-11,0,11,22])arrow(x,r.threshold-5,false)
  }
  for(const reverse of [false,true]) {
    const station=s=>reverse?r.length-s:r.threshold+s
    for(const sign of [-1,1]){
      for(let i=0;i<8;i++)stripe(sign*(2.2+i*3.2),station(23),1.8,34)
      for(const s of [150,300,450,600,750,900]){
        if(s===300)stripe(sign*13,station(s),6,46)
        else for(let j=0;j<(s<300?3:s<=600?2:1);j++)stripe(sign*(10+j*2.9),station(s),1.9,23)
      }
    }
    stripe(0,station(.7),60,1.4)
    const label=canvas(512,512),ctx=label.getContext('2d')
    const number=(parseInt(r.runway,10)+17)%36+1
    const name=reverse?String(number).padStart(2,'0')+(r.runway[2]==='R'?'L':'R'):r.runway
    ctx.textAlign='center'
    ctx.fillStyle='#eeeade'
    ctx.font='bold 226px sans-serif'
    ctx.fillText(name.slice(0,2),256,213)
    ctx.fillText(name[2],256,443)
    const decal=new T.CanvasTexture(label)
    decal.colorSpace=T.SRGBColorSpace
    decal.anisotropy=8
    const mat=new T.MeshLambertMaterial({map:decal,transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-.43,polygonOffsetUnits:-7})
    const m=mesh(root,new T.PlaneGeometry(23,46).rotateX(-Math.PI/2),mat,0,.028,-station(72))
    if(reverse)m.rotation.y=Math.PI
  }
  for(let i=r.threshold+118;i<r.length-109;i+=60)stripe(0,i,.9,30)
  const mat=new T.MeshStandardMaterial({color:0xe9e6d7,roughness:.76,
    polygonOffset:true,polygonOffsetUnits:-7,polygonOffsetFactor:-.34})
  const paint=mesh(root,marks.geometry(),mat)
  paint.name='Runway markings'
  paint.receiveShadow=true
}

export function airfieldLights(root,r,dusk,bulbs) {
  const posts=[]
  for(let s=0;s<=r.length;s+=15){
    if(s%60===0)for(const sign of [-1,1]){
      if(onPavement(r,30.6*sign,s)){
        bulbs.push([30.6*sign,.068,s,0xfff6dc,.92])
        posts.push([30.6*sign,.026,-s,.44,.035,.34,0x797a79])
        continue
      }
      bulbs.push([30.6*sign,.54,s,s>r.length-610?0xffbe4b:0xfff6dc,1.13])
      posts.push([30.6*sign,.2,-s,.24,.4,.24,0xc59d44],[30.6*sign,.43,-s,.35,.17,.35,0xfff9ec])
    }
    if(s<=r.threshold||s===r.length)continue
    const c=s>r.length-300?0xff3020:s>r.length-900&&s%30?0xff4322:0xfff1cc
    bulbs.push([0,.074,s,c,.72])
    posts.push([0,.034,-s,.44,.045,.36,0x78797a])
  }
  for(let x=-30;x<=30;x+=2) {
    for(const [s,tint,power] of [[r.threshold,0x1de578,dusk?1.39:1],[r.length,0xe83025,.93]]){
      posts.push([x,.022,-s,.48,.054,.39,0x595c5c],[x,.055,-s,.29,.034,.16,tint])
      bulbs.push([x,.074,s,tint,power])
    }
  }
  for(let s=30;s<=900;s+=30){
    const span=s%150===0?16:2,station=r.threshold-s
    const approachLamp=(x,tint,power)=>{
      // Inset over the displaced threshold, raised on the approach piers.
      const h=station>=0?.073:.42
      posts.push([x,h-.042,-station,.41,.10,.28,tint])
      if(station>=0)posts.push([x,.019,-station,.54,.044,.42,0x666864])
      else if(station>=-90)
        posts.push([x,.114,-station,.15,.49,.15,0xb49456])
      bulbs.push([x,h,station,tint,power])
    }
    for(let x=-span;x<=span;x+=2){
      if(s<=270&&Math.abs(x)>=9&&Math.abs(x)<=12)continue
      approachLamp(x,0xffeacf,dusk?.73:.55)
    }
    if(s<=270)for(const sign of [-1,1]){
      if(station< -90){
        posts.push([sign*10.4,.18,-station,3.52,.3,.43,0x858480],
          [sign*10.4,-6,-station,.35,12.46,.35,0xbb9581])
      }
      for(let j=0;j<3;j++)approachLamp(sign*(9+j*1.4),0xff4229,.9)
    }
    if(station<-90){
      posts.push([0,.18,-station,span*2+.9,.3,.43,0x858480])
      if(r.id==='tokyo'){
        posts.push([0,-.36,-station-14.5,2.8,.4,31,0x666961])
        for(const sign of [-1,1])posts.push([sign*1.12,-3.61,-station,.42,6.89,.42,0x484841])
      }
      for(const sign of [-1,1])posts.push([sign*(span-.4),-6,-station,.35,12.46,.35,0xbb9581])
    }
  }
  for(let i=0;i<4;i++){
    const x=-46-8*i
    posts.push([x,.42,-r.threshold-320,1.6,.85,1.55,0xb3312e])
    bulbs.push([x,.85,r.threshold+319.1,i<2?0xff2c13:0xfff3de,1.42])
  }
  const fixtures=boxes(root,new T.MeshLambertMaterial(),posts)
  fixtures.name='Runway light fixtures'
  fixtures.castShadow=fixtures.receiveShadow=true
  const positions=[],colors=[],powers=[]
  for(const [x,h,s,color,power] of bulbs) {
    positions.push(x,h,-s)
    colors.push(...new T.Color(color).toArray())
    powers.push(power)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('power',new T.Float32BufferAttribute(powers,1))
  const m=new T.ShaderMaterial({
    vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{intensity:{value:dusk?1.09:.33}},
    vertexShader:`attribute float power;varying vec3 tint;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float z=max(8.,-v.z);
        tint=color*power*min(1.,1340./z);
        gl_Position=projectionMatrix*vec4(v.xyz*(1.-min(2.1/z,.02)),1.);
        gl_PointSize=clamp((2.91+815./z)*power*clamp(projectionMatrix[1][1]*.28,1.,2.18),1.55,22.);
      }`,
    fragmentShader:`uniform float intensity; varying vec3 tint;
      void main(){
        float d=length(gl_PointCoord.xy-.5)*2.;
        float a=exp(-4.41*d*d)*.56+exp(-22.*d*d)*1.36;
        gl_FragColor=vec4(tint,intensity*a);
      }`
  })
  root.add(new T.Points(g,m))
}

export function airport(root,r,tarmac,dusk,wet,materials,a) {
  const side=r.id==='hk'?-1:1,bulbs=[]
  const strip=airfield(root,r,side,tarmac,wet,bulbs,a)
  markings(root,r)
  const first=root.children.length
  concourse(root,r,side,dusk,bulbs,materials)
  for(const batch of root.children.slice(first))splitStaticBatch(batch,660)
  airfieldLights(root,r,dusk,bulbs)
  wetReflections(root,bulbs,wet)
  return strip
}
