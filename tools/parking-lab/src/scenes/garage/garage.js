import * as T from 'three'
import {sealRearLampSource} from '../../vehicles/sealdmi-control-lamps.js'
import {garageFinish,floorLighting,floorPaint} from './garage-light.js'
import {garageHeadlampGLSL,su7LampPoints} from '../../vehicles/su7-headlamps.js'
import {garageBeamBoxes,packGarageBeams,garageBeamOcclusionGLSL} from './beam-occluders.js'

// The architectural textures bake the fixed lighting, leaving the light budget
// and most of the draw calls for vehicles. Distances in the plans are metres.
const pi = Math.PI, jade = '#075743', white = '#f3f6ed'
function surface(w,h,paint) {
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  const c=canvas.getContext('2d')
  paint(c,w,h)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=12
  return new T.MeshBasicMaterial({map:tex})
}
const rect=(c,x,y,w,h,color)=>{c.fillStyle=color; c.fillRect(x,y,w,h)}
function label(c,s,x,y,size,color=white,weight=700) {
  c.font=weight+' '+size+'px Arial,"Noto Sans CJK SC","Microsoft YaHei",sans-serif'
  c.fillStyle=color; c.textAlign='center'; c.textBaseline='middle'
  c.fillText(s,x,y)
}
function gradient(c,x,y,x2,y2,...colors) {
  const g=c.createLinearGradient(x,y,x2,y2)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  return g
}
function spot(c,x,y,w,h,color) {
  c.save()
  c.translate(x,y); c.scale(w,h)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  rect(c,-1,-1,2,2,g); c.restore()
}
function speckle(c,w,h,amount=12) {
  const grain=document.createElement('canvas')
  grain.width=grain.height=256
  const g=grain.getContext('2d'), img=g.createImageData(256,256)
  let seed=78
  for(let i=0;i<img.data.length;i+=4) {
    seed=seed*16807%2147483647
    const value=seed%2?255:0
    img.data[i]=img.data[i+1]=img.data[i+2]=value
    img.data[i+3]=seed%amount
  }
  g.putImageData(img,0,0)
  rect(c,0,0,w,h,c.createPattern(grain,'repeat'))
}
function arrow(c,x,y,angle,scale,color=white) {
  c.save()
  c.translate(x,y); c.rotate(angle); c.scale(scale,scale)
  c.beginPath()
  for(const [X,Y] of [[0,-1],[.48,-.2],[.16,-.29],[.16,1],[-.16,1],[-.16,-.29],[-.48,-.2]]) c.lineTo(X,Y)
  c.closePath(); c.fillStyle=color; c.fill()
  c.restore()
}
// Align the open edge and numbers with the aisle, even for head-in parking.
function marking(b) {
  const parallel=Math.abs(Math.cos(b.yaw))<.01
  const yaw=parallel?(b.z>0?0:pi):b.yaw+(b.z*Math.cos(b.yaw)<0?pi:0)
  return parallel ? {w:b.l,l:b.w,yaw} : {w:b.w,l:b.l,yaw}
}
// Planar textures share one metric scale. Mirror alternate samples at the
// wrap boundary so high-frequency grain does not introduce a repeating seam.
function grain(c,image,w,h,repeat,opacity,blend='overlay'){
  if(!image?.width || !image?.height)return
  c.save()
  c.globalCompositeOperation=blend
  c.globalAlpha=opacity
  c.imageSmoothingQuality='high'
  for(let i=0;i<w/repeat;i++)for(let j=0;j<h/repeat;j++){
    c.save()
    c.translate((i+i%2)*repeat,(j+j%2)*repeat)
    c.scale(i%2?-1:1,j%2?-1:1)
    c.drawImage(image,0,0,repeat,repeat)
    c.restore()
  }
  c.restore()
}
function seeded(seed=1927){
  return ()=>((seed=seed*16807%2147483647)/2147483647)
}
// The parked cars are static, so a small colour footprint atlas can supply
// the rough, low frequency reflection on the epoxy without a second scene pass.
function reflectionAtlas(layout){
  const atlas=surface(1024,404,(c,w,h)=>{
    c.scale(w/46,h/18.2);c.translate(23,9.1)
    for(const car of layout.parked||[]){
      const colour=new T.Color(car.color).getStyle()
      c.save()
      c.translate(car.x,car.z);c.rotate(car.yaw)
      const x=car.w/2,z=car.l/2
      rect(c,-x,-z,car.w,car.l,colour)
      for(const side of [-1,1]){
        rect(c,side*(x-.13)-.096,-z+.03,.192,car.l-.06,'#151a21bb')
        rect(c,-x*.66,side*z-.28,x*1.32,.56,'#172332dd')
        rect(c,-x*.29,side*z-.18,x*.58,.36,'#224161')
        for(const t of [-1,1])rect(c,t*x*.74-.18,side*z-.09,.36,.18,side>0?'#c22a2d':'#d8e1e1')
      }
      c.restore()
    }
    for(const p of layout.pillars){
      rect(c,p.x-p.w/2,p.z-p.l/2,p.w,p.l,jade)
      rect(c,p.x-p.w/2,p.z-p.l/2,p.w,.1,'#c6c1a3')
    }
    for(const wall of layout.walls||[]){
      rect(c,wall.x-wall.w/2,wall.z-wall.l/2,wall.w,wall.l,'#526160')
    }
  })
  const map=atlas.map
  atlas.dispose()
  return map
}
// The partition replaces one stall. Keep the hatched area on the unused
// side and stop short of the next painted line, in both camera modes.
export function paintWallApron(c,layout){
  for(const wall of layout.walls||[]){
    const sign=Math.sign(wall.x-layout.target.x)
    const start=wall.x+sign*wall.w/2
    const end=Math.min(...layout.bays.filter(b=>b.z*wall.z>0&&(b.x-start)*sign>0)
      .map(b=>(b.x-start)*sign-b.w/2))
    if(!Number.isFinite(end)||end<.45)continue
    const length=Math.min(layout.target.l,wall.l)-.28,width=end-.28
    c.save()
    c.translate(start+sign*.14,layout.target.z-length/2)
    c.scale(sign,1)
    c.beginPath();c.rect(0,0,width,length);c.clip()
    c.strokeStyle='#f6be4dd9';c.lineWidth=.15;c.strokeRect(0,0,width,length)
    c.lineWidth=.085
    c.beginPath()
    for(let z=0;z<length+width;z+=.52){c.moveTo(0,z);c.lineTo(width,z-width)}
    c.stroke()
    c.restore()
  }
}
export function protrudes(layout,p){
  const t=layout.target
  return layout.kind==='protruding'&&p.z*t.z>0&&Math.abs(p.x-t.x)<(p.w+t.w)/2
}
// Cast-iron grates sit flush with the slab. A painted grating has no height
// or extra collision surface in the driving, measurement and sensor views.
function grate(c,x,z){
  c.save();c.translate(x,z)
  rect(c,-.33,-.15,.66,.30,'#222c30')
  rect(c,-.32,-.14,.64,.28,'#96a09d')
  rect(c,-.31,-.13,.62,.26,'#434a4d')
  for(let i=-6;i<=6;i++)for(let j of [-1,1]){
    rect(c,i*.046-.015,j*.06-.044,.03,.095,'#171c1f')
    rect(c,i*.046+.015,j*.06-.044,.009,.095,'#a9aba8')
  }
  c.restore()
}
// The free-drive layout opens an actual 7.4 m gap in the east wall. Keep
// both the fire-door hatching and the contact shadow on the two jambs.
function endApron(c,layout,sign){
  c.save();c.scale(sign,1)
  if(layout.portal&&sign>0){
    c.beginPath()
    for(const z of [-9.1,3.7])c.rect(21,z,2,5.4)
    c.clip()
  }
  rect(c,21.06,-8.93,1.83,17.86,'#455155')
  for(let i=-26;i<27;i++){
    c.beginPath();c.moveTo(21.06,i*.34);c.lineTo(22.89,i*.34+.22)
    c.lineWidth=.086;c.strokeStyle='#c2a55e';c.stroke()
  }
  for(let q of layout.aisle?[-5.6,layout.aisle.center]:[-doorX,doorX]){
    rect(c,21.06,q-.88,1.83,1.76,'#315951')
    for(let j=0;j<5;j++)rect(c,21.19+.34*j,q-.67,.19,1.34,'#c3d6cb')
  }
  c.restore()
}
function portalTracks(c){
  const wear=seeded(7401)
  spot(c,22.94,0,3.45,4.65,'#c1d3cc32')
  for(const side of [-1,1]){
    spot(c,23,side*3.7,1.53,.79,'#08131d89')
    // Paths converge from the wider ramp into the garage aisle. A few
    // long, broken tyre streaks carry grit back across the resin.
    for(const tyre of [-1,1])for(let i=0;i<38;i++){
      const x=16+wear()*5.5,u=tyre*.79+(wear()-.5)*.48
      const z=d=>side*(1.32+u+.48*(d-16)/7)
      c.beginPath();c.moveTo(x,z(x))
      const end=Math.min(23,x+.65+wear()*5)
      c.lineTo(end,z(end)+.07*(wear()-.5))
      c.lineWidth=.018+.084*wear();c.strokeStyle='#241d1710';c.stroke()
    }
  }
  rect(c,18.45,-.0575,4.55,.115,'#efb136')
  rect(c,22.84,-3.58,.047,7.16,'#1a252b')
  rect(c,22.89,-3.58,.021,7.16,'#bac3c3')
}
function floorMaterial(layout,textures,lights,deck,beams) {
  const lane=layout.aisle
  const floor=surface(4096,1620,(c,w,h)=>{
    rect(c,0,0,w,h,'#72777a')
    c.save()
    c.scale(w/46,h/18.2);c.translate(23,9.1)
    const {left,right,center}=lane||{left:-3.4,right:3.4,center:0}
    rect(c,-23,left,46,right-left,lane?'#606867':'#676c70')
    for(let dir of lane?[1]:[-1,1]) {
      // Soft tracks where tyres have dulled the epoxy.
      for(let z of lane?[center-.8,center+.8]:[.64,2.13]) {
        rect(c,-23,dir*z-.46,46,.92,gradient(c,0,dir*z-.46,0,dir*z+.46,'#080b0d00','#191c211b','#080b0d00'))
      }
    }
    // A shallow, flush drain runs along the wall, and rough traction paint
    // identifies the two end doors without putting props in a swept path.
    for(const sign of [-1,1])endApron(c,layout,sign)
    for(let b of layout.bays) {
      c.save()
      const {w,l,yaw}=marking(b)
      c.translate(b.x,b.z);c.rotate(yaw)
      rect(c,-w/2,-l/2,w,l,'#5a6364')
      rect(c,-w/2+.09,-l/2+.09,w-.18,l-.18,'#596366')
      // Wheel wear and drips are local to the bay, leaving the four
      // nominal marking axes and their measurement references untouched.
      const wear=seeded(997+787*Number(b.id))
      for(const side of [-1,1]){
        const u=side*(.75+wear()*.16)
        rect(c,u-.24,-l/2,.48,l,gradient(c,u-.24,0,u+.24,0,'#05091200','#05091226','#05091200'))
        for(let j=0;j<11;j++){
          spot(c,u+(wear()-.5)*.28,l*(wear()-.44)*.77,.04+wear()*.13,.18+wear()*.28,'#11212a12')
        }
      }
      for(let i=0;i<17;i++){
        spot(c,(wear()-.5)*.71,(wear()-.38)*l*.64,.017+wear()*.075,.015+wear()*.087,'#30261f5e')
      }
      c.scale(-.01,-.01)
      label(c,b.id,0,l*50-33,34,'#f3f4eddb')
      c.restore()
    }
    paintWallApron(c,layout)
    for(let x=-20;x<=20;x+=5) {
      // Expansion joints and a narrow, worn edge.
      rect(c,x-.017,-9.1,.018,18.2,'#1117148a')
      rect(c,x+.002,-9.1,.012,18.2,'#f7f9fa65')
      for(let z of lights) {
        spot(c,x,z,3.64,3.18,(lane?z!==center:z*z>10)?'#e7f2ff3e':'#f0f6ff5e')
        spot(c,x,z,2.4,.89,'#f4faff29')
      }
    }
    for(const bay of layout.parked||[]){
      c.save();c.translate(bay.x,bay.z);c.rotate(bay.yaw)
      spot(c,0,.1,bay.w*.99,bay.l*.74,'#131e279a')
      spot(c,0,0,bay.w*.86,bay.l*.64,'#141921b6')
      c.restore()
    }
    // Patches and manhole frames are flush with the epoxy.
    if(lane)for(let x=-18;x<=18;x+=6){
      grate(c,x,left+.52)
      grate(c,x+2.7,right-.4)
    }
    for(const [x,z] of lane?[[-10.8,-5.15],[9.8,-5.1]]:[[-10.8,-2.64],[9.8,2.62],[-18.5,2.55]]){
      c.save(); c.translate(x,z)
      for(const [radius,shade] of [[.344,'#282e34'],[.322,'#818889'],[.30,'#333b40'],[.285,'#646b6f']]){
        c.beginPath();c.arc(0,0,radius,0,pi*2);c.fillStyle=shade;c.fill()
      }
      c.clip();c.rotate(.48)
      for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++){
        c.save();c.translate(i*.054,j*.054);c.rotate((i+j)%2*pi*.5)
        rect(c,-.019,-.01,.038,.021,'#3b4346');rect(c,-.019,-.01,.038,.007,'#b3bdc1');c.restore()
      }
      c.restore()
    }
    // Flush trench gratings in front of the outer wall, not raised curbs.
    for(const side of [-1,1]){
      const z=side*8.98
      rect(c,-22.8,z-.094,45.6,.19,'#75818b')
      for(let i=-300;i<300;i++)rect(c,i*.075,z-.073,.041,.146,'#18232c')
    }
    const rand=seeded()
    for(const bay of layout.bays){
      c.save()
      c.translate(bay.x,bay.z)
      c.rotate(bay.yaw)
      for(let i=0;i<44;i++){
        const x=(i%2?1:-1)*(bay.w*.5+rand()*.08-.04)
        rect(c,x,(rand()-.5)*bay.l,.014+rand()*.018,.024+rand()*.08,'#18243526')
      }
      c.restore()
    }
    // Interrupted wheel scuffs in the aisle and carry-over dirt on the paint.
    // Use metre-scale strokes, leaving the stall markings readable.
    for(const sign of [-1,1]){
      for(let i=0;i<26;i++){
        const x=rand()*40-20,r=rand()*2.5+3
        c.save();c.translate(x,center+sign*(r+rand()*2));c.scale(1,sign)
        const start=pi*(1.5+rand()*.07),end=start+rand()*.38+.07
        for(let j=0;j<6;j++){
          c.beginPath();c.arc(0,0,r+j*.027,start+rand()*.05,end+rand()*.1)
          c.lineWidth=.018+rand()*.026;c.strokeStyle='#17222a0a';c.stroke()
        }
        c.restore()
      }
      for(let i=0;i<450;i++){
        const x=rand()*45-22.5
        spot(c,x,sign*(8.24+rand()*.59),.06+rand()*.11,.04+rand()*.15,'#22160923')
      }
    }
    for(let x of [-23,23]){
      const span=-Math.sign(x)*2
      const shade=gradient(c,x,0,x+span,0,'#091321b0','#09132129','#09132100')
      if(x>0&&layout.portal){
        for(const z of [-9.1,3.7])rect(c,x,z,span,5.4,shade)
        portalTracks(c)
      }else rect(c,x,-9.1,span,18.2,shade)
    }
    for(let z of [-9.1,9.1]) rect(c,-23,z,46,-Math.sign(z)*2,gradient(c,0,z,0,z-Math.sign(z)*2,'#10181fbb','#10181f29','#10181f00'))
    for(const p of layout.pillars) {
      spot(c,p.x,p.z,1.7,1.8,'#0b182391')
      spot(c,p.x,p.z,p.w*1.2,p.l*1.2,'#06141eda')
    }
    for(const wall of layout.walls||[]){
      const {x,z,w,l}=wall
      rect(c,x-w/2-.88,z-l/2,w+1.76,l,gradient(c,x-w/2-.88,0,x+w/2+.88,0,
        '#0b182300','#0b182322','#06141ecc','#0b182322','#0b182300'))
      spot(c,x,z-Math.sign(z)*l/2,.8,.72,'#06141e99')
    }
    c.restore()
    grain(c,textures.floor,w,h,946,.83)
    grain(c,textures.floor,w,h,1988,.21,'soft-light')
    speckle(c,w,h,12)
  })
  // Analytic strip-light highlights. Intersect the view ray with the
  // reflected ceiling; the lobes broaden towards grazing angles.
  const atlas=reflectionAtlas(layout)
  floor.addEventListener('dispose',()=>atlas.dispose())
  const rearLight=new T.Vector4(),mode=new T.Vector3()
  const sealRearOrigins=new T.Vector4(),sealRearModes=new T.Vector2()
  floor.userData.update=(pose,car,reverse,braking,stockSeal=false,rearFog=false)=>{
    sealRearModes.set(+(!!pose&&stockSeal&&reverse),+(!!pose&&stockSeal&&rearFog))
    if(!pose){mode.set(0,0,0);return}
    const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
    rearLight.set(pose.x-s*car.l/2,pose.z+c*car.l/2,c,s)
    mode.set(+(!stockSeal&&!!reverse),+!!braking,car.w*.30)
    if(stockSeal&&(reverse||rearFog)){
      const span=sealRearLampSource[0]*car.w/1.89,back=sealRearLampSource[2]*car.l/4.98
      const x=pose.x-s*back,z=pose.z+c*back,dx=c*span,dz=s*span
      sealRearOrigins.set(x+dx,z+dz,x-dx,z-dz)
    }
  }
  floor.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,deck,beams.uniforms)
    shader.uniforms.rearLight={value:rearLight}
    shader.uniforms.mode={value:mode}
    shader.uniforms.sealRearOrigins={value:sealRearOrigins}
    shader.uniforms.sealRearModes={value:sealRearModes}
    shader.uniforms.parkedAtlas={value:atlas}
    shader.uniforms.lightRows={value:new T.Vector4(...lights)}
    shader.vertexShader='varying vec3 vGarage;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGarage = position.xzy * vec3(1.,-1.,-1.);')
    shader.fragmentShader=garageBeamOcclusionGLSL+garageHeadlampGLSL+floorLighting+`
    uniform sampler2D parkedAtlas;
    uniform vec4 lightRows,rearLight,sealRearOrigins;
    uniform vec3 mode;
    uniform vec2 sealRearModes;
    varying vec3 vGarage;
    const vec2 rearFloorScale=vec2(46.,-18.2);
    float rearClear(vec2 floorPoint,vec2 lamp){
      vec2 offset=floorPoint/rearFloorScale+.5;
      vec2 toLamp=(lamp-floorPoint)/rearFloorScale;
      float clear=1.;
      for(int i=0;i<5;i++)clear*=1.-textureLod(parkedAtlas,offset+toLamp*float(i)*.20,0.).a;
      return clear;
    }
    // The lamps have individual continuous lobes, not a half-plane mask.
    // The left fog has only a small diffuse spill, not a projected beam.
    float sealRearSpill(vec2 floorPoint,vec2 lamp,bool fog){
      vec2 d=floorPoint-lamp;
      float back=dot(d,vec2(-rearLight.w,rearLight.z));
      float wing=abs(dot(d,rearLight.zw));
      float reach=fog?.98:1.75, width=fog?.48:.65;
      if(back<=0.||back>=reach||wing>=width)return 0.;
      float du=back-(fog?.24:.52);
      float fade=smoothstep(0.,.12,back)*(1.-smoothstep(reach*.7,reach,back))
        *(1.-smoothstep(width*.57,width,wing));
      return fade*rearClear(floorPoint,lamp)*exp(-(fog?6.2:2.8)*du*du-(fog?17.:9.5)*wing*wing);
    }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 d = cameraPosition-vGarage;
      float scuff=wear(vGarage.xz);
      vec3 pool=lampColour(vGarage);
      outgoingLight*=(.175+pool*.77)*(.92+scuff)*vec3(.936,1.005,.982);
      if(cameraPosition.y<3.){
      vec2 ray=-d.xz/max(.1,d.y);
      float roughness=clamp(dot(outgoingLight,vec3(.45,.5,.05))-.24,-.16,.16);
      vec2 hit = vGarage.xz+ray*(2.94+roughness*.21);
      // The epoxy has small-scale variation, but no periodic distortion.
      hit+=vec2(.11,-.07)*roughness+vec2(.28,-.36)*dFdx(roughness);
      float gloss=clamp(1.-roughness*2.25,.38,1.22);
      vec2 coord=vGarage.xz/vec2(46.,-18.2)+.5;
      vec2 slope=ray/vec2(46.,-18.2);
      vec4 reflected=textureLod(parkedAtlas,coord+slope*.23,1.75);
      reflected+=textureLod(parkedAtlas,coord+slope*.46,2.65);
      reflected+=textureLod(parkedAtlas,coord+slope*.74,3.4);
      reflected/=3.;
      float fresnel=1.-max(0.,normalize(d).y);
      if(planar>.5)outgoingLight=floorLustre(vGarage,scuff,outgoingLight,d,fresnel);
      else outgoingLight=mix(outgoingLight,reflected.rgb,reflected.a*.38*fresnel*gloss);
      vec4 rows=abs(vec4(hit.y)-lightRows);
      vec2 delta=vec2(abs(mod(hit.x+2.5,5.)-2.5),min(min(rows.x,rows.y),min(rows.z,rows.w)));
      float visible=(1.-smoothstep(21.,23.,abs(hit.x)))*(1.-smoothstep(2.45,3.,cameraPosition.y));
      float dist=min(1.,length(d)*.09);
      vec2 q=max(delta-vec2(.62,.04),vec2(0.))/(vec2(.85,.25)+dist*vec2(1.6,.42));
      float highlights=exp(-dot(q,q))*.26+exp(-16.*dot(q,q))*.38;
      outgoingLight+=vec3(.91,.96,1.)*highlights*visible*fresnel*gloss*(.91+scuff*1.19);
      }
      // Short diffuse pools cast by the rear lamps. Floor geometry stops at
      // the wall. Reject rays crossing a parked vehicle or column footprint.
      vec2 fromRear=vGarage.xz-rearLight.xy;
      if((mode.x+mode.y)>0. && dot(fromRear,fromRear)<6.25){
        float horizontal=dot(fromRear,rearLight.zw);
        float back=dot(fromRear,vec2(-rearLight.w,rearLight.z));
        float side=abs(horizontal)-mode.z;
        if(back>0. && back<1.75 && abs(side)<.87){
          float clear=rearClear(vGarage.xz,rearLight.xy+sign(horizontal)*mode.z*rearLight.zw);
          float white=exp(-2.8*(back-.52)*(back-.52)-5.1*side*side)*mode.x;
          float red=exp(-5.1*(back-.28)*(back-.28)-7.4*side*side)*mode.y;
          outgoingLight+=clear*smoothstep(.0,.12,back)*(white*vec3(.058,.065,.071)+red*vec3(.108,.003,.001));
        }
      }
      if(sealRearModes.x>.5)outgoingLight+=vec3(.058,.065,.071)
        *sealRearSpill(vGarage.xz,sealRearOrigins.xy,false);
      if(sealRearModes.y>.5)outgoingLight+=vec3(.029,.0012,.00025)
        *sealRearSpill(vGarage.xz,sealRearOrigins.zw,true);
      // Write light into the receiving surface, retaining epoxy texture and scuff.
      outgoingLight+=diffuseColor.rgb*su7GarageLight(vGarage,vec3(0.,1.,0.))*(.69+.22*scuff);
      #include <opaque_fragment>
    `)
  }
  return floor
}
// Fixture locations in metres from the centre of either end wall.
const doorX=4.61,hoseX=6.21

// Cut the returns into a single wall, keeping the aisle and the collision
// face clear. Coordinates follow the painter's convention (y from the top).
// Each quad has a flat normal for the headlamps and range camera.
function endWallGeometry(exit=false){
  const w=18.2,h=3.6,wall=new T.PlaneGeometry(w,h)
  const positions=[],uv=[],indices=[]
  function quad(...corners){
    const i=positions.length/3
    for(const [x,y,z] of corners){
      positions.push(x,h*.5-y,z)
      uv.push(.5+x/w,1-y/h)
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function surround(x,half,top,bottom,z=0){
    const corners=(a,t,b,d)=>[[x-a,t,d],[x-a,b,d],[x+a,b,d],[x+a,t,d]]
    let outer=corners(half,top,bottom,z)
    return (a,t,b,d=0)=>{
      const inner=corners(a,t,b,d)
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        if(i===1&&b===bottom&&d===z)continue // open at the floor
        quad(outer[i],outer[j],inner[j],inner[i])
      }
      outer=inner;bottom=b;z=d
    }
  }
  function panel(x,a,t,b,z=0){
    quad([x-a,t,z],[x-a,b,z],[x+a,b,z],[x+a,t,z])
  }
  if(exit){
    panel(0,doorX-.8,0,.23)
    for(const side of [-1,1])panel(side*3.755,.055,.23,h)
  }else panel(0,doorX-.8,0,h)
  for(const side of [-1,1]){
    const x=doorX*side,c=hoseX*side
    const margin=(w/2-hoseX-.8)/2
    panel(side*(w/2-margin),margin,0,h)
    const door=surround(x,.8,1.15,h)
    door(.67,.37*h,h)
    door(.648,.38*h,h,-.009)
    door(.63,.39*h,h-.009,-.074)
    panel(x,.63,.39*h,h-.009,-.074)
    const cabinet=surround(c,.8,0,h),y=.61*h
    cabinet(53/120,y-79/120,y+75/120)
    cabinet(50/120,y-77/120,y+74/120,-.009)
    cabinet(44/120,y-70/120,y+67/120,-.039)
    panel(c,44/120,y-70/120,y+67/120,-.039)
    // The eight folded blades follow the 100-unit vent painting below.
    const vent=surround(x,.8,0,1.15),t=.125*h,u=.012
    vent(54*u,t-3*u,t+47*u)
    vent(50*u,t,t+44*u,-.045)
    for(let i=0;i<8;i++){
      const top=t+i*5.3*u
      const blade=surround(x,50*u,top,top+5.3*u,-.045)
      blade(48*u,top+u,top+1.9*u,-.011)
      panel(x,48*u,top+u,top+1.9*u,-.011)
    }
    panel(x,50*u,t+8*5.3*u,t+44*u,-.045)
  }
  wall.setIndex(indices)
  wall.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  wall.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  wall.deleteAttribute('normal')
  wall.computeVertexNormals()
  return wall
}

function cabinet(c,x,y,r) {
  c.save()
  c.translate(x,y);c.scale(r/120,r/120)
  rect(c,-55,-77,110,158,'#10111955')
  rect(c,-53,-79,106,154,'#dbe2e1')
  rect(c,-50,-77,100,152,gradient(c,-50,0,50,0,'#772120','#b82d24','#942620'))
  rect(c,-44,-70,88,137,'#441a19')
  rect(c,-42,-68,84,133,gradient(c,-42,-68,42,65,'#352328','#664344','#322630'))
  c.strokeStyle='#dfbd94';c.lineWidth=4.7
  for(let i=0;i<5;i++){
    c.beginPath();c.arc(0,-25,33-6*i,0,2*pi);c.stroke()
  }
  rect(c,-4,-29,8,8,'#a8afa9')
  for(let i=0;i<2;i++){
    const u=-32+i*24
    rect(c,u+7,17,5,10,'#aba7a0')
    rect(c,u+3,17,17,3,'#b42317')
    c.beginPath();c.arc(u+10,32,10,Math.PI,2*pi);c.fillStyle='#c72b1e';c.fill()
    rect(c,u,32,20,30,gradient(c,u,0,u+20,0,'#7c1e13','#f3482a','#851a12'))
    rect(c,u,39,20,10,'#cdc4af')
    rect(c,u,61,20,3,'#212123')
  }
  rect(c,-42,-68,84,133,'#a5aeac33')
  rect(c,-42,-68,84,133,gradient(c,-34,-52,36,55,'#c9dbe13d','#ecffff06','#0b121c21'))
  rect(c,30,0,6,19,'#dbe1df')
  rect(c,-39,-29,78,25,'#8e180edc')
  label(c,'消火栓',0,-16,20,'#f5ede3')
  c.restore()
}
function vent(c,x,y,r){
  c.save()
  c.translate(x,y);c.scale(r/100,r/100)
  rect(c,-4,-3,108,50,'#afb5b6')
  rect(c,0,0,100,44,'#31393d')
  for(let i=0;i<8;i++){
    rect(c,1,1+i*5.3,98,2.55,'#80878b')
    rect(c,1,1+i*5.3,98,.9,'#e6e7e5')
  }
  for(const edge of [0,49,98])rect(c,edge,0,2,44,'#6f7779')
  c.restore()
}
// Close to the right mirror, formwork seams and tie marks give depth cues
// at metre scale. All the details stay on the inner face of the south wall.
function parallelWall(textures,bays){
  return surface(4096,320,(c,w,h)=>{
    const r=w/46,rand=seeded(6713)
    c.scale(r,h/3.6);c.translate(23,0)
    rect(c,-23,0,46,3.6,'#aaa9a2')
    for(let i=-10;i<10;i++)for(let j=0;j<3;j++){
      const x=i*2.4,y=j*1.2
      rect(c,x,y,2.4,1.2,'rgba(46,52,54,'+(rand()*.12)+')')
      for(let k=0;k<14;k++){
        const u=x+rand()*2.4,d=rand()*.64+.07
        rect(c,u,y,.004+rand()*.028,d,gradient(c,u,y,u,y+d,'#25242540','#31343700'))
      }
      rect(c,x,y,.015,1.2,'#283434a9')
      rect(c,x+.015,y,.008,1.2,'#e4e4d5')
      rect(c,x,y,2.4,.012,'#242a2da3')
      rect(c,x,y+.012,2.4,.008,'#f0eee5')
      for(let a of [.21,1.2,2.19])for(let b of [.18,1.02]){
        c.beginPath();c.arc(x+a,y+b,.024,0,2*pi);c.fillStyle='#c2c2bb';c.fill()
        c.beginPath();c.arc(x+a,y+b-.007,.019,0,2*pi);c.fillStyle='#3c4344';c.fill()
      }
    }
    rect(c,-23,3.38,46,.22,'#464a49')
    rect(c,-23,3.36,46,.018,'#bcbcb1')
    for(let x=-20;x<=20;x+=5)spot(c,x,.4,2.6,3.07,'#f1f5ed61')
    for(const b of bays)if(b.z>0){
      const x=-b.x
      rect(c,x-.603,1.41,1.21,.43,'#202826')
      rect(c,x-.582,1.43,1.17,.39,'#185d54')
      rect(c,x-.572,1.44,.358,.37,'#d0e5d4')
      c.save();c.translate(x,1.64);c.scale(.01,.01)
      label(c,'B',-39,0,28,'#20504d')
      label(c,b.id,16,0,34)
      c.restore()
      vent(c,x-1.92,.51,1.08)
      if(+b.id%3===0)cabinet(c,x+1.57,2.25,.95)
    }
    rect(c,-23,0,46,3.6,gradient(c,0,0,0,3.6,'#0b1b22ca','#10161709','#14191800','#0d1316a4'))
    c.setTransform(1,0,0,1,0,0)
    grain(c,textures.concrete,w,h,r*2.35,.83)
    grain(c,textures.wall,w,h,r*3.4,.36,'soft-light')
    speckle(c,w,h,15)
  })
}
// These recessed services belong to the closed end wall, so the UV cut
// for an actual exit removes them too. Paint the ferrules, clips and
// contact shading on the wall itself to preserve the ranging surface.
function riser(c,x,h,r,fire){
  const radius=(fire?.063:.047)*r
  const profile=(y,half,height,...colours)=>{
    rect(c,x-half,y,2*half,height,gradient(c,x-half,0,x+half,0,...colours))
  }
  rect(c,x-radius*1.3,0,radius*4,h,gradient(c,x-radius*1.3,0,x+radius*2.7,0,'#06101c00','#0e12199f','#0b111900'))
  const paint=fire?['#5b201c','#d14c37','#ec6b4e','#a23421','#521f1b']:['#3f484e','#9ba9ac','#c8d4d5','#647679','#354043']
  profile(0,radius,h,...paint)
  for(const y of [.146,.468,.714,.943]){
    const v=h*y
    rect(c,x-radius*2.04,v,4.08*radius,.054*r,'#2b3336')
    profile(v-.009*r,1.25*radius,.048*r,'#30363b','#bec9c8','#667779','#293134')
    for(const side of [-1,1])rect(c,x+side*1.65*radius-.009*r,v+.012*r,.018*r,.016*r,'#c9cfce')
  }
  for(const y of [.258,.963]){
    profile(h*y,radius*1.23,.079*r,...paint)
    rect(c,x-1.26*radius,h*y+2,2.52*radius,.013*r,'#1b1a1676')
  }
}
function walls(w,h,end,textures,bays=[],side=0,partitions=[]) {
  return surface(w,h,(c)=>{
    const width=end?18.2:46, r=w/width
    rect(c,0,0,w,h,'#d4d9d6')
    rect(c,0,h*.42,w,h*.31,jade)
    rect(c,0,h*.74,w,h*.016,'#158a83')
    rect(c,0,h*.91,w,h*.09,'#434d54')
    const rand=seeded(521)
    for(let i=0;i<width*42;i++){
      const x=rand()*w,y=rand()*h
      rect(c,x,y,r*.009,r*.019,'#0b121815')
      if(i%11===0)rect(c,x,y,r*.002,r*.15,'#0b121817')
    }
    for(let x=0;x<w;x+=2.5*r){
      rect(c,x,0,r*.012,h,'#16212b33')
      rect(c,x+r*.012,0,r*.008,h,'#ffffff6d')
    }
    for(let z of [.39,.744])rect(c,0,h*z,w,r*.006,'#202a3124')
    for(let i=-20;i<=20;i+=5) {
      const x=w/2+i*r
      rect(c,x,0,1.8,h,'#1b242e27')
      spot(c,x,h*.44,r*3,r*2.5,'#f6ffff42')
      if(!end) {
        label(c,side<0?'A 区':'B 区',x,h*.58,h*.136)
        label(c,'B2   PARKING',x,h*.684,h*.044,'#d4e4dc')
        // Keep fittings on the rear wall clear of partition joints.
        const open=(u)=>partitions.every(p=>side*p.z<0||Math.abs(p.x+side*(i+u))>.61+p.w/2)
        if(open(-1.38))vent(c,x-r*1.88,h*.21,r)
        if(i%10===0){if(open(1.39))cabinet(c,x+r*1.39,h*.62,r)}
        else {
          label(c,'慢  行',x+r*1.28,h*.568,r*.216,'#f5f9ee')
          label(c,'SLOW',x+r*1.28,h*.628,r*.101,'#b9ddd7')
        }
      }
    }
    if(!end)for(const bay of bays){
      if(Math.sign(bay.z)!==side)continue
      // The south-facing wall's U axis is reversed. Number plates are
      // vertically above their own floor markings, including narrow stalls.
      const u=w*.5-side*bay.x*r, v=.377*h
      rect(c,u-.413*r,v-.145*r,.83*r,.29*r,'#17262c')
      rect(c,u-.397*r,v-.13*r,.796*r,.26*r,side<0?'#12565e':'#96531f')
      label(c,bay.id,u,v+.013*r,.227*r)
    }
    if(end) {
      // The aisle terminates at a wall. The arrows point to the two
      // pedestrian doors, never into the wall as a vehicle exit.
      rect(c,w*.4,0,w*.2,h*.74,'#084339')
      rect(c,w*.403,0,w*.194,h*.74,gradient(c,w*.4,0,w*.6,0,'#075542','#096855','#064d40'))
      spot(c,w*.5,h*.27,r*2.42,h*.6,'#ecffdd44')
      label(c,'B2',w/2,h*.412,h*.348)
      label(c,'地下停车场',w/2,h*.641,h*.083,'#b6d7cd')
      rect(c,w*.311,h*.799,w*.378,h*.105,'#252e35')
      for(let sign of [-1,1]){
        for(let i=0;i<8;i++){
          const x=w*.5+sign*(.36+i*.39)*r
          c.beginPath()
          for(const [u,v] of [[0,0],[.147,0],[.322,.178],[.147,.352],[0,.352],[.174,.178]]){
            c.lineTo(x+sign*u*r,h*.803+v*r)
          }
          c.closePath();c.fillStyle='#f4bc41';c.fill()
        }
      }
      for(const side of [-1,1]){
        const x=w*.5+r*side*1.69
        for(let b=.136;b<=.67;b+=.253){
          rect(c,x-r*.01,h*b,r*.021,r*.024,'#202526a0')
          rect(c,x-r*.01,h*b,r*.021,r*.009,'#d9e0dbaa')
        }
        vent(c,w*.5+side*r*doorX-r*.6,h*.125,r*1.2)
        cabinet(c,w*.5+side*r*hoseX,h*.61,r)
        rect(c,w*.5+r*side*7.5,0,r*.05,h,'#525e62')
        rect(c,w*.5+r*side*7.5,0,r*.012,h,'#d5ded9')
      }
      for(let s of [-1,1]) {
        const x=w/2+s*r*3.05
        riser(c,w/2+s*2.062*r,h,r,s<0)
        arrow(c,x,h*.58,s*pi/2,r*.39)
        label(c,'步行出口',x,h*.449,r*.195,'#e8f8ee')
        spot(c,x,h*.296,r*.59,r*.66,'#f5d39148')
        c.beginPath();c.arc(x,h*.301,.335*r,0,2*pi);c.fillStyle='#b23722';c.fill()
        c.beginPath();c.arc(x,h*.301,.268*r,0,2*pi);c.fillStyle='#f7f7e8';c.fill()
        label(c,'5',x,h*.311,r*.429,'#212a32',900)
        const tx=w/2+s*r*doorX
        rect(c,tx-r*.67,h*.37,r*1.34,h*.63,'#202b32')
        rect(c,tx-r*.661,h*.374,r*1.322,h*.626,'#839095')
        rect(c,tx-r*.648,h*.38,r*1.296,h*.62,'#303a40')
        rect(c,tx-r*.63,h*.39,r*1.26,h*.61,gradient(c,0,h*.39,0,h,'#37454a','#788588','#616e72'))
        for (const e of [-1,1]){
          rect(c,tx+r*.594*e,h*.394,r*.018,h*.606,'#232c32')
          rect(c,tx+r*.594*e,h*.401,r*.006,h*.599,'#c2cace')
          rect(c,tx+r*.313*e-r*.20,h*.44,r*.403,r*.041,'#3d484b')
          for(const b of [.47,.85])rect(c,tx+r*.605*e,h*b,r*.029,r*.15,'#b8c4c6')
        }
        spot(c,tx,h*.332,r*.9,.205*h,'#8affbf44')
        rect(c,tx-.6,h*.39,1.2,h*.61,'#0c181f')
        rect(c,tx-r*.43,h*.297,r*.86,h*.059,'#138359')
        label(c,'安全出口',tx,h*.324,h*.043)
        for(let t of [-1,1]) {
          const windowX=tx+t*r*.313
          rect(c,windowX-.114*r,h*.489,r*.228,h*.204,'#bac4c3')
          rect(c,windowX-.105*r,h*.492,r*.21,h*.198,'#101b21')
          rect(c,windowX-.09*r,h*.496,r*.18,h*.19,gradient(c,windowX-.09*r,h*.5,windowX+.09*r,h*.65,'#192834','#42555b','#273743'))
          const lock=tx+t*r*.099
          rect(c,lock-r*.026,h*.72,r*.052,r*.235,'#2c393f')
          rect(c,lock-r*.021,h*.721,r*.042,r*.221,gradient(c,lock-.021*r,0,lock+.021*r,0,'#929c9d','#dae3e1','#768387'))
          rect(c,lock-r*.006,h*.765,r*.012,r*.034,'#182126')
          rect(c,lock,h*.735,r*.154*t,r*.031,'#21273288')
          rect(c,lock,h*.731,r*.154*t,r*.028,gradient(c,0,h*.731,0,h*.731+r*.028,'#707b7e','#eef3f2','#556268'))
          rect(c,tx+t*r*.069,h*.92,r*.48*t,h*.068,'#8f9da1')
        }
      }
    }
    // Beam pockets darken the top edge and produce slight vertical staining.
    for(let q=-22.5;q<=22.5;q+=5){
      const x=w/2+q*r
      spot(c,x,0,.91*r,.68*r,'#040b1391')
      for(let i=0;i<16;i++){
        const u=x-rand()*.41*r+.21*r,d=(.38+rand()*.67)*r
        rect(c,u,0,r*.008,d,gradient(c,0,0,0,d,'#151b2366','#22313700'))
      }
    }
    for(let i=0;i<width*5;i++){
      spot(c,rand()*w,h*.96,.03*r+rand()*.15*r,.01*r+rand()*.58*r,'#30222021')
    }
    rect(c,0,0,w,h*.54,gradient(c,0,0,0,h*.54,'#09121ec9','#19243553','#19243500'))
    rect(c,0,h*.7,w,h*.3,gradient(c,0,h*.7,0,h,'#09121e00','#09121e67'))
    // Keep the plaster cracks off the glazing and painted sheet metal.
    if(end){
      c.save();c.beginPath();c.rect(0,0,w,h)
      for(const side of [-1,1]){
        const x=w/2+side*doorX*r
        c.rect(x-.67*r,.37*h,1.34*r,.63*h)
        c.rect(x-.648*r,.125*h-.036*r,1.296*r,.6*r)
        c.rect(w/2+side*hoseX*r-53*r/120,.61*h-79*r/120,106*r/120,154*r/120)
      }
      c.clip('evenodd')
    }
    grain(c,textures.wall,w,h,r*3.55,.52,'soft-light')
    grain(c,textures.concrete,w,h,r*2.35,.24,'overlay')
    if(end)c.restore()
    speckle(c,w,h)
  })
}
// All four faces of the partition use the collision dimensions. Paint the
// rubber edge on the surface so a mirror can just clear the measured corner.
function partitionPaint(wall,textures,end){
  const length=end?wall.w:wall.l, r=200
  return surface(Math.round(length*r),Math.round(wall.h*r),(c,w,h)=>{
    rect(c,0,0,w,h,'#d3d6d2')
    rect(c,0,h*.42,w,h*.31,jade)
    rect(c,0,h*.74,w,h*.016,'#158a83')
    rect(c,0,h*.91,w,h*.09,'#434d54')
    if(!end){
      for(let x=w/2-1.25*r;x<w;x+=2.5*r){
        rect(c,x,0,2,h,'#131e2855')
        rect(c,x+2,0,2,h,'#ffffff72')
      }
      spot(c,w*.5,h*.46,w*.53,h*.62,'#ecfaff3d')
      label(c,wall.z<0?'A 区':'B 区',w/2,h*.564,r*.43)
      label(c,'B2   PARKING',w/2,h*.67,r*.14,'#d4e4dc')
    }
    grain(c,textures.wall,w,h,r*3.55,.5,'soft-light')
    grain(c,textures.concrete,w,h,r*2.35,.28)
    for(const x of end?[0]:[0,w-.12*r]){
      const top=h-1.35*r,b=end?w:.12*r
      c.save();c.beginPath();c.rect(x,top,b,h-top);c.clip()
      rect(c,x,top,b,h-top,'#222423')
      for(let y=top+.08*r;y<h+b;y+=.28*r){
        c.beginPath();c.moveTo(x,y);c.lineTo(x+b,y-b)
        c.lineTo(x+b,y-b+.14*r);c.lineTo(x,y+.14*r)
        c.closePath();c.fillStyle='#f5b51f';c.fill()
      }
      for(const y of [top+.07*r,top+.66*r,h-.09*r]){
        c.beginPath();c.arc(x+b/2,y,3.8,0,2*pi);c.fillStyle='#161a1d';c.fill()
        rect(c,x+b/2-2,y-2,4,2,'#e1e5df')
      }
      rect(c,x,top,b,h-top,gradient(c,x,0,x+b,0,'#1219126a','#ffffff26','#00121f85'))
      c.restore()
    }
    rect(c,0,0,w,h,gradient(c,0,0,0,h,'#071318ef','#19233121','#19131700','#0d161c83'))
    speckle(c,w,h)
  })
}
function partition(wall,textures){
  const {x,z,w,l,h}=wall
  const group=new T.Group()
  group.name='partition'
  group.userData.sensorLabel=wall.name
  group.position.set(x,0,z)
  const face=partitionPaint(wall,textures,false),end=partitionPaint(wall,textures,true)
  function panel(material,width,height,x,y,z,ry=0,rx=0){
    const mesh=new T.Mesh(new T.PlaneGeometry(width,height),material)
    mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,0,'YXZ')
    group.add(mesh)
  }
  for(const s of [-1,1]){
    panel(face,l,h,s*w/2,h/2,0,s*pi/2)
    // The far end normally meets the outer garage wall. Avoid coplanar paint.
    if((z+s*l/2)*s<9.1-1e-6)panel(end,w,h,0,h/2,s*l/2,s>0?0:pi)
  }
  panel(new T.MeshBasicMaterial({color:0x667378}),w,l,0,h,0,0,-pi/2)
  return group
}
function pillar(textures,zone,guard=false) {
  return surface(192,960,(c,w,h)=>{
    rect(c,0,0,w,h,'#dedfdb')
    const base=zone==='A'?'#12565e':'#96531f'
    rect(c,0,195,w,386,base)
    rect(c,20,258,w-40,2,'#c5e3d2')
    label(c,'B2',w/2,362,112)
    rect(c,20,450,w-40,2,'#c5e3d2')
    label(c,zone+' 区',w/2,514,52,'#fff3dd')
    const rand=seeded(4487)
    for(let i=0;i<480;i++){
      const x=rand()*w,y=rand()*h
      rect(c,x,y,rand()*1.7+1,rand()*4,'#0209111c')
      if(i%14===0)rect(c,x,y,1.4,rand()*23,'#0a161212')
    }
    for(const y of [574,721,900]){
      rect(c,0,y,w,1.3,'#30394233')
      rect(c,0,y+1,w,1,'#fffffe47')
    }
    rect(c,0,592,w,10,base)
    rect(c,0,899,w,61,'#464f57')
    const stripe=(x,y,width,height)=>{
      const img=textures.basement
      if(!img?.width)return
      const s=img.width*.484
      const step=width>45?120:83
      const fraction=Math.min(width/step,1)
      for(let n=0;n<height;n+=step){
        const h=Math.min(height-n,step)
        c.drawImage(img,img.width*.511+(.5-fraction*.5)*s,6,s*fraction,s*h/step,x,y+n,width,h)
      }
    }
    if(guard){
      // The rubber protector is included in the quoted column footprint.
      c.save();c.beginPath();c.rect(0,602,w,358);c.clip()
      rect(c,0,602,w,358,'#272822')
      for(let i=0;i<7;i++){
        const y=586+i*116
        c.beginPath();c.moveTo(0,y);c.lineTo(w,y-w);c.lineTo(w,y-w+58);c.lineTo(0,y+58)
        c.closePath();c.fillStyle='#f6b621';c.fill()
      }
      stripe(0,602,w,358)
      for(let i=0;i<420;i++)rect(c,rand()*w,602+rand()*358,rand()*13,rand()*3,'#50331832')
      for(let x of [13,w-13])for(let y of [622,774,925]){
        c.beginPath();c.arc(x,y,5,0,2*pi);c.fillStyle='#181c20';c.fill()
        rect(c,x-2,y-1,5,2,'#c5c1b1')
      }
      c.restore()
    }else for(let x of [0,w-32]) {
      c.save()
      rect(c,x-4,616,40,344,'#141921b9')
      c.beginPath();c.rect(x,617,32,343);c.clip()
      rect(c,x,617,32,343,'#ffb820')
      for(let i=0;i<7;i++) {
        c.beginPath()
        const y=610+i*65
        c.moveTo(x,y);c.lineTo(x+32,y-27);c.lineTo(x+32,y+7);c.lineTo(x,y+34);c.fillStyle='#141518';c.fill()
      }
      stripe(x,617,32,343)
      rect(c,x,617,32,343,gradient(c,x,0,x+32,0,'#0006097a','#ffffff32','#0006096a'))
      for(const y of [629,786,942]){
        c.beginPath();c.arc(x+16,y,4.3,0,2*pi);c.fillStyle='#141b21';c.fill()
        c.beginPath();c.arc(x+16,y,2.9,0,2*pi);c.fillStyle='#85888b';c.fill()
        rect(c,x+14,y-2,4,1,'#efefef')
      }
      for(let i=0;i<65;i++){
        rect(c,x+rand()*30,645+rand()*310,2+rand()*7,1+rand()*2,'#c9c0b080')
      }
      c.restore()
    }
    rect(c,0,0,w,h,gradient(c,0,0,w,0,'#000b1a5a','#000b1a08','#000b1a00','#000b1a08','#000b1a39'))
    rect(c,0,0,w,h*.3,gradient(c,0,0,0,h*.3,'#071620ec','#07162060','#07162000'))
    rect(c,0,h*.84,w,h*.16,gradient(c,0,h*.84,0,h,'#09122000','#0816208a'))
    grain(c,textures.wall,w,h,612,.43,'soft-light')
    grain(c,textures.concrete,w,h,784,.42)
    speckle(c,w,h,11)
  })
}
function parkingSign(narrow,exit=false) {
  return surface(1280,240,(c,w,h)=>{
    rect(c,0,0,w,h,'#093e40')
    rect(c,12,12,w-24,h-24,'#bfdbd5')
    rect(c,16,16,w-32,h-32,gradient(c,0,0,0,h,'#0a4642','#0a685e','#05534a'))
    rect(c,16,16,w-32,3,'#e2efe261')
    for(const x of [33,1247])for(const y of [32,208]) {
      c.beginPath();c.arc(x,y,4.2,0,2*pi);c.fillStyle='#a8b4b7';c.fill()
    }
    label(c,'慢',146,128,146,'#ffd778')
    label(c,exit?'出口 ↑':narrow?'窄道慢行':'前方尽头',553,127,125)
    rect(c,889,40,3,160,'#97bdb4')
    label(c,'B2',1070,132,148,'#fed378')
  })
}
function targetBay(bay) {
  const target=new T.Group()
  target.name='target'
  const mark=marking(bay)
  const mat=surface(Math.round(mark.w*180),Math.round(mark.l*180),(c,w,h)=>{
    rect(c,0,0,w,h,'#07edae3d')
    c.strokeStyle='#70ffcf';c.lineWidth=6
    c.shadowBlur=25;c.shadowColor='#12ffca'
    if(bay.exit){
      // This is a removable training overlay, not an extra marked stall.
      c.setLineDash([50,23])
      c.strokeRect(9,9,w-18,h-18)
      for(const x of [.2,.8])arrow(c,w*x,h/2,pi/2,135,'#c4ffe7')
      label(c,'驶出',w/2,h/2,124,'#eafff9')
      return
    }
    c.strokeRect(9,9,w-18,h-18)
    for(let x of [0,w]) for(let y of [0,h]) {
      rect(c,x,y,x?-125:125,y?-16:16,'#ccfff6')
      rect(c,x,y,x?-16:16,y?-125:125,'#ccfff6')
    }
    c.beginPath();c.arc(w/2,h/2,123,0,2*pi);c.stroke()
    label(c,'P',w/2,h/2+14,180,'#eafff9')
  })
  mat.transparent=true;mat.depthWrite=false
  const panel=new T.Mesh(new T.PlaneGeometry(mark.w-.12,mark.l-.12),mat)
  panel.rotation.x=-pi/2
  target.add(panel)
  target.position.set(bay.x,.009,bay.z)
  return target
}

// Sensors are visual occupancy indicators only. They follow a centre
// point over the bay and do not judge alignment, clearance, or collision.
export function coversDetector(bay,pose,car){
  const dx=bay.x-pose.x,dz=bay.z-pose.z
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  return Math.abs(c*dx+s*dz)<=car.w/2 && Math.abs(c*dz-s*dx)<=car.l/2
}
export function baySensors(layout){
  return layout.bays.map(bay=>({bay,static:layout.parked.some(p=>coversDetector(bay,p,p))}))
}

export function buildGarage(scene,layout,textures={},hdr=false) {
  const garage=new T.Group(),ceiling=new T.Group()
  const lane=layout.aisle,center=lane?.center??0
  const lights=lane?[-6.2,-.23,center,layout.slot.z]:[-6.2,-2.35,2.35,6.2]
  const boxes=packGarageBeams(garageBeamBoxes(layout))
  const occluders=new T.DataTexture(boxes.length?boxes:new Float32Array(4),
    Math.max(1,boxes.length/4),1,T.RGBAFormat,T.FloatType)
  occluders.needsUpdate=true
  const beams={uniforms:{su7DriverLamp:{value:new T.Vector3()},su7PassengerLamp:{value:new T.Vector3()},
    su7Right:{value:new T.Vector2(1,0)},su7BeamLevel:{value:0},
    su7Obstacles:{value:occluders},su7ObstacleCount:{value:boxes.length/8}}}
  garage.userData.headlamps=(pose,level,sourcePoints=su7LampPoints)=>{
    const u=beams.uniforms
    u.su7BeamLevel.value=level
    if(!level)return
    const [driver,passenger]=sourcePoints(pose)
    u.su7DriverLamp.value.fromArray(driver);u.su7PassengerLamp.value.fromArray(passenger)
    u.su7Right.value.set(Math.cos(pose.yaw),Math.sin(pose.yaw))
  }
  garage.userData.pauseHeadlamps=()=>{
    const u=beams.uniforms.su7BeamLevel,previous=u.value
    if(!previous)return
    u.value=0
    return ()=>{u.value=previous}
  }
  const finish=garageFinish(garage,textures,lights,hdr,beams)
  const girders=lane?[layout.pillars[0].z,lane.right+.3]:[-3.63,3.63]
  garage.name='garage';ceiling.name='ceiling'
  garage.userData.sensorLabel='车库结构'
  ceiling.userData.sensorLabel='顶棚及管线'
  garage.add(ceiling);scene.add(garage)
  scene.background=new T.Color(0x2e393f)
  scene.fog=new T.FogExp2(0x99a9af,.015)
  garage.add(new T.HemisphereLight(0xf3faff,0xacb3bd,2))
  const key=new T.DirectionalLight(0xfffbf2,1.45)
  key.position.set(-5,8,4)
  const fill=new T.DirectionalLight(0xe1f6ff,.6)
  fill.position.set(5,3,-4)
  garage.add(key,fill)
  function plane(group,mat,w,h,x,y,z,ry=0,rx=0,geometry=new T.PlaneGeometry(w,h)) {
    const m=new T.Mesh(geometry,mat)
    m.position.set(x,y,z);m.rotation.set(rx,ry,0,'YXZ')
    if(group===garage)m.userData.sensorLabel=y===0?'地面与车位线':(x?(x>0?'东墙':'西墙'):(z>0?'南墙':'北墙'))
    group.add(m)
    return m
  }
  const floor=floorMaterial(layout,textures,lights,finish.deck,beams)
  garage.userData.deck=plane(garage,floor,46,18.2,0,0,0,0,-pi/2)
  garage.userData.deck.add(floorPaint(layout,marking,finish.deck,floor,beams))
  const end=walls(3072,608,true,textures),profile=endWallGeometry()
  finish.apply(end,'wall')
  for(let s of [-1,1]) {
    plane(garage,end,18.2,3.6,s*23,1.8,0,-s*pi/2,0,s>0&&layout.portal?endWallGeometry(true):profile)
    const wall=lane&&s>0?parallelWall(textures,layout.bays):walls(4096,320,false,textures,layout.bays,s,layout.walls)
    finish.apply(wall,'wall')
    plane(garage,wall,46,3.6,0,1.8,s*9.1,s>0?pi:0)
  }
  for(const wall of layout.walls||[]){
    const part=partition(wall,textures)
    part.traverse(o=>{if(o.material?.map)finish.apply(o.material,'wall')})
    garage.add(part)
  }
  const target=layout.target||layout.bays.find(b=>b.target)
  if(target) garage.add(targetBay(target))
  const roof=surface(2048,812,(c,w,h)=>{
    rect(c,0,0,w,h,'#73777b')
    for(let x=-20;x<=20;x+=5) {
      for(let i=-2;i<=2;i++)rect(c,w/2+(x+i)*w/46,0,1,h,'#141b2655')
      for(let z of lights) {
        spot(c,w/2+x*w/46,h/2-z*h/18.2,133,94,'#e4ecf5d0')
      }
    }
    for(let x=-22.5;x<=22.5;x+=5){
      const u=w/2+x*w/46
      rect(c,u-28,0,56,h,gradient(c,u-28,0,u+28,0,'#11182500','#0d18278a','#11182500'))
    }
    for(const z of [lane?girders[0]:-3.75,-1.68,-.94,1.08,lane?girders[1]:3.75]){
      const v=h/2-z*h/18.2
      rect(c,0,v-38,w,76,gradient(c,0,v-38,0,v+38,'#11182500','#0d182779','#11182500'))
    }
    grain(c,textures.concrete,w,h,234,.64)
    speckle(c,w,h,18)
  })
  plane(ceiling,roof,46,18.2,0,3.6,0,0,pi/2)
  finish.apply(roof,'roof')
  const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(.5,.5,1,12)
  const matte=new T.MeshPhongMaterial({shininess:14,specular:0x43494c})
  const lamp=new T.MeshBasicMaterial()
  lamp.color.setRGB(2.04,2.29,2.41)
  const slab=surface(512,512,(c,w,h)=>{
    rect(c,0,0,w,h,'#afb3b3')
    grain(c,textures.concrete,w,h,512,.67)
    rect(c,0,0,w,3,'#20272c4f')
    rect(c,0,0,3,h,'#20272c39')
    for(const x of [26,486]) for(const y of [47,465]){
      rect(c,x,y,5,5,'#28323c89')
      rect(c,x,y+4,5,2,'#dadfe2db')
    }
  })
  slab.map.wrapS=slab.map.wrapT=T.MirroredRepeatWrapping
  // Repeating concrete grain is anchored in world metres on beam soffits
  // and sides, independently of the instanced beam length.
  slab.onBeforeCompile=shader=>{
    shader.vertexShader='varying float beamLight;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vec3 q=(instanceMatrix*vec4(position,1.)).xyz;
      vMapUv=abs(normal.y)>.5?q.xz/2.7:vec2(abs(normal.x)>.5?q.z:q.x,3.6-q.y)/2.7;
      float yMix=clamp((3.6-q.y)*2.,0.,1.);
      beamLight=(.37+.56*yMix)*(.82+.17*normal.z);
    `)
    shader.fragmentShader='varying float beamLight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight*=beamLight;
      #include <opaque_fragment>
    `)
  }
  const batches=new Map()
  const transform=new T.Object3D()
  function add(group,geo,mat,color,x,y,z,w,h,l,rx=0,ry=0,rz=0) {
    if(!batches.has(mat))batches.set(mat,{group,geo,instances:[]})
    transform.position.set(x,y,z);transform.scale.set(w,h,l);transform.rotation.set(rx,ry,rz)
    transform.updateMatrix()
    batches.get(mat).instances.push([transform.matrix.clone(),new T.Color(color)])
  }
  const col=lane?[pillar(textures,'A',true)]:[pillar(textures,'A'),pillar(textures,'B')]
  const pipe=new T.MeshPhongMaterial({specular:0x77706b,shininess:13})
  // Caps close the exposed cutaway in exterior views. Extents face out so
  // the visible inner masonry and the collision plane remain coincident.
  const cap=new T.MeshBasicMaterial({color:0x445058})
  // Each top strip belongs to an inward-facing wall. When the high
  // camera orbits outside that wall its back is culled. Cull the cap too,
  // otherwise a detached strip appears across the parked cars.
  cap.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 edgeCentre=instanceMatrix[3].xz;
      vec2 outward=normalize(edgeCentre);
      if(dot(cameraPosition.xz-edgeCentre,outward)>-.125)transformed=vec3(0.);
    `)
  }
  const capPlane=new T.PlaneGeometry()
  for(const sign of [-1,1]){
    add(garage,capPlane,cap,0xffffff,23.125*sign,3.6,0,.25,18.7,1,-pi/2)
    add(garage,capPlane,cap,0xffffff,0,3.6,9.225*sign,46,.25,1,-pi/2)
  }
  const columnGeometry=cube.clone()
  const {normal,uv}=columnGeometry.attributes
  for(let i=0;i<normal.count;i++) {
    if(Math.abs(normal.getY(i))>.9){
      if(lane)uv.setXY(i,uv.getX(i),.06+.2*uv.getY(i))
      else uv.setXY(i,.5,.96)
    }
  }
  let guard
  for(let p of layout.pillars) {
    const intrusion=protrudes(layout,p)
    if(intrusion)guard??=pillar(textures,p.z>0?'B':'A',true)
    add(garage,columnGeometry,intrusion?guard:col[+(p.z>center)],0xffffff,p.x,1.8,p.z,p.w,3.6,p.l)
  }
  const beam=(x,y,z,w,h,l,color)=>add(ceiling,cube,matte,color,x,y,z,w,h,l)
  const red=0xac3429,metal=0x78848b,iron=0x404952
  const cast=(x,y,z,w,h,l)=>add(ceiling,cube,slab,0xffffff,x,y,z,w,h,l)
  const utility=(x,y,z,len,diam,dir=0,color=red)=>
    add(ceiling,tube,pipe,color,x,y,z,diam,len,diam,dir===2?pi/2:0,0,dir===0?pi/2:0)
  for(const z of girders)cast(0,3.33,z,46,.54,.55)
  for(let x=-22.5;x<=22.5;x+=5) {
    cast(x,3.375,0,.4,.45,18.2)
    // Paired hanging rods and a lower rail support the service pipes.
    for(const z of [-1.32,-.53,.54,1.58]){
      beam(x,3.033,z,.021,.394,.021,metal)
      beam(x,3.143,z,.085,.02,.066,iron)
    }
    beam(x,2.84,-.93,.05,.047,.89,iron)
    for(const z of [-1.08,-.77]) {
      utility(x,2.93,z,.09,.155,0,metal)
      utility(x+1.07,2.93,z,.043,.135,0,0x741b1b)
      utility(x+1.12,2.93,z,.043,.135,0,0xc8523e)
    }
    utility(x-.24,3.016,0,18.2,.073,2)
    for(const z of [-8.22,-5.92,-3.11,-1.08,1.92,4.91,8.22]){
      utility(x-.24,3.016,z,.078,.082,2,0x7a2723)
      if(Math.abs(z)>2){
        utility(x-.24,2.943,z,.13,.022,1,metal)
        utility(x-.24,2.882,z,.018,.06,1,0xcd9345)
      }
    }
    // Seams and side flanges on segmented sheet-metal ducts.
    for(const q of [x,x+2.5]){
      if(q>=23)continue
      beam(q,3,1.06,.052,.349,.935,metal)
      for(const z of [.572,1.547])beam(q,2.854,z,.087,.032,.054,iron)
    }
    beam(x,2.802,1.06,.082,.046,1.13,iron)
    // A louvred grille is inset into alternate duct sections.
    if(x%10===2.5||x%10===-7.5){
      beam(x+1.3,2.836,1.06,1.01,.042,.676,0xd3d7d9)
      beam(x+1.3,2.808,1.06,.956,.014,.63,0x29323b)
      for(let j=-4;j<=4;j++)beam(x+1.3,2.796,1.06+j*.065,.937,.021,.032,0x9da7ac)
    }
    // External rails and crossbars on the service tray.
    beam(x,2.932,-1.72,.09,.047,.5,metal)
    for(const z of [-1.96,-1.48])beam(x,3.039,z,.014,.233,.019,metal)
    for(let i=0;i<13;i++){
      const q=x-2.4+i*.395
      if(Math.abs(q)<23)beam(q,2.987,-1.72,.038,.025,.37,0x78828a)
    }
  }
  beam(0,3,1.06,46,.303,.88,0xb8c2c7)
  for(const z of [.63,1.49])beam(0,2.84,z,46,.025,.044,0x687984)
  for(const z of [-1.91,-1.53])beam(0,3.029,z,46,.14,.029,0x8b9499)
  for(let i=0;i<5;i++)utility(0,3.04,-1.85+i*.065,46,.059,0,i===2?0x7c4532:0x1c262e)
  for(let z of [-1.08,-.77])utility(0,2.93,z,46,.116)
  for(let z of [-8.31,8.31]){
    utility(0,2.913,z,46,.091)
    utility(0,3.047,z,46,.078,0,0x798690)
  }
  if(layout.portal){
    // Mount one beam before the exit. On the last beam the bar would
    // obscure the ramp sign through the windscreen. Even its collars
    // clear the highest supported 2.35 m roof.
    const x=17.5,y=2.486
    utility(x,y,0,6.46,.119,2,0xe4af35)
    for(const side of [-1,1]){
      const z=side*2.89
      utility(x,2.828,z,.664,.016,1,metal)
      utility(x,3.127,z,.045,.086,1,iron)
      utility(x,y,z,.079,.15,2,metal)
      utility(x,y,side*3.238,.035,.13,2,iron)
      for(let i=0;i<6;i++)utility(x,y,side*(.255+i*.51),.252,.123,2,0x262826)
    }
  }
  // Recessed air intakes concealed in the major ceiling girders.
  for(const z of girders){
    for(let x=-20;x<=20;x+=5){
      beam(x,3.276,z-Math.sign(z-center)*.276,1.3,.224,.014,iron)
      for(let j=0;j<4;j++)beam(x,3.21+j*.05,z-Math.sign(z-center)*.29,1.28,.021,.017,metal)
    }
  }
  const halos=surface(128,64,(c,w,h)=>{
    spot(c,w/2,h/2,w/2,h/2,'#d8edff40')
  })
  halos.transparent=true;halos.blending=T.AdditiveBlending;halos.depthWrite=false
  const haloShape=new T.PlaneGeometry()
  for(let x=-20;x<=20;x+=5) {
    for(let z of lights) {
      for(let s of [-1,1])beam(x+.64*s,3.32,z,.024,.56,.024,metal)
      beam(x,3.016,z,1.639,.08,.19,0x8999a2)
      beam(x,2.976,z,1.64,.016,.196,0xbec7c8)
      for(const sign of [-1,1]){
        beam(x+sign*.797,2.958,z,.065,.046,.188,metal)
        add(ceiling,cube,lamp,0xffffff,x,2.954,z+sign*.046,1.53,.044,.073)
      }
      add(ceiling,haloShape,halos,0xffffff,x,2.92,z,2.8,1.18,1,pi*.5)
      add(ceiling,haloShape,halos,0xffffff,x,2.92,z,1.42,.78,1,0,pi*.5)
      add(ceiling,haloShape,halos,0xffffff,x,2.92,z,1.42,.78,1,0,-pi*.5)
    }
  }
  // Low-profile housings fixed under the beams. They stay above 2.35 m
  // and reflect a point detector directly over the centre of each bay.
  const sensors=baySensors(layout)
  const lamps=new T.InstancedMesh(new T.SphereGeometry(1,12,6),new T.MeshBasicMaterial(),sensors.length)
  lamps.name='Bay sensors'
  const redLens=new T.Color(0xff3e27),greenLens=new T.Color(0x2bff90)
  const amberGlow=new T.Color(0xff4a20),greenGlow=new T.Color(0x14ff86)
  const bloom=halos.clone()
  // Share the existing halo texture. The soft fringe appears from both directions.
  bloom.side=T.DoubleSide
  const glows=new T.InstancedMesh(haloShape,bloom,sensors.length*2)
  for(const [i,s] of sensors.entries()){
    const {x,z}=s.bay
    const side=Math.sign(z-center)
    const front=lane?girders[+(side>0)]-side*.42:side*3.21
    beam(x,3.14,front,.036,.89,.036,iron)
    beam(x,2.735,front,.187,.107,.154,0x232a30)
    beam(x,2.684,front,.199,.024,.178,0xdbe0dd)
    transform.position.set(x,2.643,front)
    transform.rotation.set(0,0,0)
    transform.scale.set(.092,.066,.083);transform.updateMatrix()
    lamps.setMatrixAt(i,transform.matrix)
    for(let j=0;j<2;j++){
      transform.rotation.y=j*pi/2
      transform.scale.set(.9,.7,1);transform.updateMatrix()
      glows.setMatrixAt(2*i+j,transform.matrix)
    }
  }
  ceiling.add(lamps,glows)
  garage.userData.updateSensors=(pose,car,reverse,braking,stockSeal,rearFog)=>{
    floor.userData.update(pose,car,reverse,braking,stockSeal,rearFog)
    for(const [i,s] of sensors.entries()){
      const occupied=s.static||!!pose&&coversDetector(s.bay,pose,car)
      if(s.state===occupied)continue
      s.state=occupied
      lamps.setColorAt(i,occupied?redLens:greenLens)
      glows.setColorAt(2*i,occupied?amberGlow:greenGlow)
      glows.setColorAt(2*i+1,occupied?amberGlow:greenGlow)
      lamps.instanceColor.needsUpdate=true
      glows.instanceColor.needsUpdate=true
    }
  }
  garage.userData.updateSensors()
  const sign=parkingSign(!!lane),out=layout.portal?parkingSign(false,true):null
  for(let x of [-13.6,13.6]) {
    // Keep the bottom rail above the maximum supported 2.35 m roof.
    beam(x,2.617,center,.12,.445,2.75,0x212633)
    beam(x,2.843,center,.135,.024,2.77,metal)
    beam(x,2.393,center,.135,.024,2.77,iron)
    for(let s of [-1,1]) {
      plane(ceiling,out&&s<0?out:sign,2.7,.423,x+s*.062,2.617,center,s*pi/2)
      beam(x,3.216,center+s*1.21,.033,.77,.033,metal)
    }
  }
  for(let [material,batch] of batches) {
    if(batch.geo===columnGeometry)finish.apply(material,'column')
    if(material===slab)finish.apply(material,'beam')
    if(material===pipe||material===matte)finish.apply(material,material===pipe?'pipe':'metal')
    const mesh=new T.InstancedMesh(batch.geo,material,batch.instances.length)
    batch.instances.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)
    })
    if(batch.geo===columnGeometry)Object.assign(mesh.userData,{
      sensorLabel:material===guard?'突出立柱':material===col[0]?'A 区立柱':'B 区立柱',splitSensor:true})
    batch.group.add(mesh)
  }
  return garage
}
