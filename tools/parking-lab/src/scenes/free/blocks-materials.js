import * as T from 'three'
import {coats} from './finishes.js'
import {sheet,tex,label,cell,Batch,rand} from '../city/geom.js'
import {signboards} from '../city/neighbourhood.js'
import {canopyAtlas,leafMaterial} from '../highway/highway-texture.js'

// Repack the existing photos once per world. Both sides of a 100 m block
// share one facade draw, one alpha-tested canopy and the road's solid batch.
const rect={
  shop:[0,0,1024,1024],fascia:[0,1024,1024,640],
  blocks:[1024,0,768,768],towers:[1024,768,768,768],
  kit:[1536,1536,512,512],hamlet:[1024,1536,512,512],
  homestead:[0,1664,384,384],schedule:[384,1664,320,384],
  station:[704,1664,320,94],banner:[704,1758,320,116],
  notice:[704,1874,320,174],stone:[1792,0,256,256],bark:[1792,256,256,256],
  brick:[1792,512,256,256],plaster:[1792,768,256,256],roof:[1792,1024,256,256],
  meter:[1792,1280,128,128],drain:[1920,1280,128,128],
  cover:[1792,1408,128,128],timber:[1920,1408,128,128]
}

function transit(c){
  function card(name,paint){
    const [x,y,w,h]=rect[name]
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip()
    paint(w,h);c.restore()
  }
  card('station',(w,h)=>{
    c.fillStyle='#106759';c.fillRect(0,0,w,h)
    c.fillStyle='#e6f2e9';c.fillRect(7,7,306,3);c.fillRect(7,84,306,3)
    label(c,'明 珠 路 站',w*.5,33,36,'#ffffff',w-20)
    label(c,'12  ·  37  ·  126  路',w*.5,68,24,'#e6f2e9')
  })
  card('schedule',(w,h)=>{
    c.fillStyle='#e7efe9';c.fillRect(0,0,w,h)
    c.fillStyle='#0a6359';c.fillRect(0,0,w,56)
    label(c,'明珠路站',84,29,30)
    label(c,'公交线路导乘图',232,29,18)
    // Keep the destination blinds on the three coaches and the platform
    // display in agreement. Line 37 terminates at this stop.
    for(const [i,n,end] of [[0,'12','滨河公园'],[1,'37','明珠路站'],[2,'126','长青大道']]){
      const y=81+i*102
      c.fillStyle=i===1?'#257693':'#417644';c.fillRect(10,y-14,58,30)
      label(c,n,39,y,23);label(c,'开往  '+end,145,y,18,'#173837')
      label(c,'06:00 – 21:30',266,y,12,'#31494c')
      c.fillRect(29,y+30,261,4)
      const stops=i===1?['榆林巷','南岸','商街','小学','明珠路']:['商街','小学','明珠路','长青路',end]
      for(const [j,name] of stops.entries()){
        const x=30+j*65,here=name==='明珠路'
        c.fillStyle=here?'#b72b30':'#236f65'
        c.beginPath();c.arc(x,y+32,here?8:5,0,2*Math.PI);c.fill()
        label(c,name,x,y+60,16,here?'#ac3832':'#31494c',53,600)
      }
    }
  })
  card('banner',(w,h)=>{
    c.fillStyle='#235753';c.fillRect(0,0,w,h)
    c.fillStyle='#88b984'
    for(let i=0;i<24;i++)c.fillRect(i*16,h-10-((17*i)%29),12,48)
    label(c,'绿色出行',w*.5,37,39)
    label(c,'公交优先    低碳生活',w*.5,72,18,'#e7f8ce')
  })
  card('notice',(w,h)=>{
    c.fillStyle='#dbd0ac';c.fillRect(0,0,w,h)
    c.fillStyle='#833d31';c.fillRect(0,0,w,45)
    label(c,'社区公告栏',w*.5,24,25)
    const titles=['便民服务','社区通知','消防安全','垃圾分类']
    for(let j=0;j<4;j++){
      const x=8+77*j
      c.fillStyle=['#bac9ce','#dcd5b7','#e2c7ae','#c4d2be'][j];c.fillRect(x,54,71,111)
      label(c,titles[j],x+35,70,14,j===2?'#82322d':'#324945',65)
      for(let i=0;i<8;i++){
        c.fillStyle='#59605f';c.fillRect(x+7,86+i*9,55-((i+2*j)%4)*4,3)
      }
    }
  })

}

// Bark is packed once in the existing stone atlas. Wavy ridges wrap the
// circumference of each trunk instead of restarting on each polygon.
function bark(c){
  const [x,y,w,h]=rect.bark
  const pixels=c.createImageData(w,h)
  const grain=Array.from({length:w},(_,i)=>rand(i,23))
  const column=(u,scale)=>grain[Math.floor((u+256)/scale)%(256/scale)]
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const u=i+1.9*Math.sin(j*.138+i*.037)+3.79*Math.sin(.039*j+.061*i)+1.17*Math.sin(j*.37+i*.55)
    const split=column(u,2),k=(j*w+i)*4
    const tone=73+column(u,8)*39+split*37+column(u+.9,1)*41+rand(k)*79
    const value=split<.19?tone*.68:tone
    pixels.data[k]=value
    pixels.data[k+1]=value*.898
    pixels.data[k+2]=value*.781
    pixels.data[k+3]=255
  }
  c.putImageData(pixels,x,y)
}

export function blockMaterials(images){
  const atlas=sheet(2048,2048,c=>{
    c.imageSmoothingQuality='high'
    c.fillStyle='#c7c4be';c.fillRect(0,0,2048,2048)
    const boards=signboards(),sign=boards.getContext('2d')
    sign.fillStyle='#75483a';sign.fillRect(0,768,512,128)
    label(sign,'明 珠 小 学',255,833,63,'#ffe7a8',454)
    const photos={shop:images.city_shop,blocks:images.city_blocks,towers:images.city_towers,
      fascia:boards,kit:images.city_kit,hamlet:images.hamlet,homestead:images.homestead,
      stone:images.pier}
    for(const [key,img] of Object.entries(photos))if(img)c.drawImage(img,...rect[key])
    // Both driving modes use the same cast iron and kerb grating.
    for(const [key,img,i] of [['cover',images.paving,2],['drain',images.paving,3],
      ['brick',images.courtyard,2],['plaster',images.courtyard,3],
      ['timber',images.courtyard,0],['roof',images.fixtures,1],['meter',images.fixtures,2]]){
      if(!img)continue
      const w=img.width/2,h=img.height/2
      c.drawImage(img,i%2*w+3,Math.floor(i/2)*h+3,w-6,h-6,...rect[key])
    }
    bark(c)
    transit(c)
  })
  const canopy=canopyAtlas(images)
  if(canopy.image?.getContext){
    const image=canopy.image
    canopy.image=sheet(1536,1536,c=>c.drawImage(image,0,0,1536,1536))
    canopy.needsUpdate=true
  }
  const blockPhoto=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:tex(atlas,false,4),emissive:0x101112})
  const shopLight=blockPhoto.userData.shopLight={value:0}
  blockPhoto.onBeforeCompile=shader=>{
    shader.uniforms.shopLight=shopLight
    const varying='varying float lampFalloff;varying vec3 facadePoint;flat varying float floorKey;\n'
    shader.vertexShader=varying+'attribute float level;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      lampFalloff=level;facadePoint=position;
      // The two provoking vertices are on the upper edge of a panel.
      // Keep the floor identity fixed as the view and the shadows move.
      floorKey=dot(normal,position)*.317+position.y*.173+color.b*1.23;
    `)
    shader.fragmentShader=varying+'uniform float shopLight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      if(vMapUv.x>.875 && vMapUv.y>.75 && vMapUv.y<.875 && vColor.b>.66){
        // Lime wash is translucent where it has worn off the bark.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.761,.69)*vColor.rgb,
          smoothstep(.028,.57,sampledDiffuseColor.g)*.6);
      }
      if(vMapUv.x<.875 && facadePoint.y>.15 && facadePoint.y<5.6){
        // Low splash marks and vertical rain streaks. The mineral sample
        // lives in the unused margin of the same building photo atlas.
        vec2 uv=vec2(facadePoint.x+facadePoint.z,facadePoint.y);
        float rain=texture2D(map,vec2(.878,.878)+.118*fract(uv*vec2(.32,.037))).g;
        float damp=1.-smoothstep(.15,.76+rain,uv.y);
        float ledge=1.-smoothstep(.08,.85,abs(uv.y-3.72));
        diffuseColor.rgb*=clamp(.93+.18*rain-damp*(.25+.23*rain)-.16*ledge,.52,1.11);
      }
      if(vMapUv.x>.875 && vMapUv.y>.375 && vMapUv.y<.75){
        // The narrow right strip contains the brickwork, plaster and tiles.
        vec2 p=vec2(facadePoint.x+facadePoint.z,facadePoint.y);
        vec2 stainUV=.003+fract(p*vec2(.268,.47))*.119;
        float grit=texture2D(map,vec2(.875,.875)+stainUV).r;
        float base=1.-smoothstep(.02,.39+grit*.7,p.y);
        diffuseColor.rgb*=clamp(.84+.5*grit-.29*base,.5,1.21);
      }
      if(vMapUv.x>.8334 && vMapUv.x<.9166 && vMapUv.y<.0833){
        float slat=fract(facadePoint.y*13.);
        float nearDoor=1.-smoothstep(12.,30.,length(vViewPosition));
        diffuseColor.rgb*=1.+nearDoor*(.16*smoothstep(.18,.76,slat)-.38*step(.87,slat));
      }
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.92,.64,.34)*lampFalloff*shopLight;
      // Only the bus lightboxes, never the wall notices below the ad.
      if(vMapUv.y<.1875 && vMapUv.x>.1875 && vMapUv.x<.5 &&
        (vMapUv.x<.34375 || vMapUv.y>.085)){
        totalEmissiveRadiance+=sampledDiffuseColor.rgb*vec3(.91,.98,.95)*shopLight;
      }
      if(vMapUv.x>.5 && vMapUv.x<.875 && vMapUv.y>.25){
        // Undo photoUV's one-pixel gutter, then cell()'s half-percent
        // border. Each swatch shows four storeys. Group office bays into
        // suites and mask residential glow away from the stone surrounds.
        bool home=vMapUv.y>.625;
        vec2 uv=(vMapUv*2048.-vec2(1025.,home?1281.:513.))/766.;
        vec2 grid=clamp((fract(uv*2.)-.01)/.98,.001,.999);
        vec2 pos=grid*vec2(home?2.:3.,4.);
        vec2 frame=fract(pos);
        vec2 edge=abs(frame-.5);
        vec2 pane=home?vec2(.325,.30):vec2(.442,.39);
        vec2 mask=1.-smoothstep(pane,pane+.072,edge);
        float clearPane=mask.x*mask.y;
        float suite=floorKey+dot(floor(pos),vec2(.431,.737));
        float room=fract(suite);
        float mood=fract(suite*3.683);
        // A shaded reveal under the lintel and a shallow grazing-angle
        // sky reflection. Stone piers and opaque spandrels stay matte.
        float sky=1.-abs(dot(normal,normalize(vViewPosition)));
        float openSky=smoothstep(2.,26.,facadePoint.y);
        float shade=smoothstep(.54,.87,frame.y);
        diffuseColor.rgb*=1.-clearPane*(.29*shade+.21*mood);
        diffuseColor.rgb+=vec3(.077,.111,.16)*sky*sky*clearPane*(.19+.81*openSky);
        if(shopLight>.0){
          float occupied=step(home?.53:.76,room);
          float glass=smoothstep(.012,.15,sampledDiffuseColor.g)
            *(1.-smoothstep(.38,.65,sampledDiffuseColor.g));
          vec3 spectrum=mix(vec3(1.38,.782,.402),vec3(.81,.94,1.),home?mood*mood:mood);
          vec3 light=.07+min(sampledDiffuseColor.rgb,vec3(.35))*1.75;
          totalEmissiveRadiance+=light*spectrum*glass*clearPane*occupied*shopLight;
        }
      }
      if(vMapUv.x<.5 && vMapUv.y>.1875){
        bool windowPane=vMapUv.y>.5;
        vec3 glow=sampledDiffuseColor.rgb;
        float lit=windowPane?smoothstep(.031,.36,glow.g):smoothstep(.12,.57,max(glow.g,glow.r));
        vec3 spectrum=windowPane?vec3(1.26,.93,.64):vec3(1.72,1.61,1.49);
        if(windowPane){
          // All five folded panes of the entrance share a single tenant.
          vec2 shop=vec2(vMapUv.x*4.,(vMapUv.y-.5)*8.);
          float tone=fract(dot(floor(shop),vec2(.618,.274)));
          float shade=smoothstep(.65,.98,fract(shop.y));
          diffuseColor.rgb*=1.-.46*shade;
          spectrum=mix(vec3(1.19,.812,.48),vec3(.77,.86,.94),tone);
          lit*=(.62+.4*tone)*(1.-.36*shade);
        }
        totalEmissiveRadiance+=spectrum*glow*shopLight*lit;
      }
    `)
  }
  return {
    blockPhoto,
    blockLeaf:leafMaterial(canopy)
  }
}

const square=[0,0,1,0,1,1,0,1]
export function photoUV(id,src=square){
  const [x,y,w,h]=rect[id]
  const out=[]
  for(let i=0;i<8;i+=2)out.push((x+1+src[i]*(w-2))/2048,1-(y+h-1-src[i+1]*(h-2))/2048)
  return out
}

// The commercial facades encode a tile in the integer part of U. Divide
// repeated panels at pane boundaries before packing into a shared atlas.
// Clamping would turn an eight-floor office into four oversized floors.
export function towerFace(b,a,c,d,e,uv,colour){
  const kind=Math.floor(uv[0]/32)
  const [x,y,r,,,t]=cell(kind,2)
  const u=uv[0]-kind*32,w=uv[2]-uv[0],v=uv[1],h=uv[5]-v
  const at=(i,j)=>{
    const along=(i-u)/w,up=(j-v)/h
    return a.map((x,k)=>(x+(c[k]-x)*along)*(1-up)+(e[k]+(d[k]-e[k])*along)*up)
  }
  for(let i=u;i<u+w-.00001;){
    const p=Math.min(Math.floor(i)+1,u+w)
    const x1=x+(i%1)*(r-x),x2=x1+(p-i)*(r-x)
    for(let j=v;j<v+h-.00001;){
      const q=Math.min(Math.floor(j)+1,v+h)
      const y1=y+(j%1)*(t-y),y2=y1+(q-j)*(t-y)
      b.quad('blockPhoto',at(i,j),at(p,j),at(p,q),at(i,q),colour,
        photoUV('towers',[x1,y1,x2,y1,x2,y2,x1,y2]))
      j=q
    }
    i=p
  }
}

// Keep the calibrated shopfront, gate, tree and house geometry. Normalize
// their *local* frames just once. Rebuilding an evicted tile only transforms
// positions; it never needs to recreate a texture or allocate a new mesh.
// The door is already recessed in the training-street mesh. Keep the
// handle proud of the glass and leave the original door jambs in place.
function display(b,p,j){
  if(Math.abs(p[j]-p[j+3])>.015||Math.abs(p[j+2]-p[j+5])<.64||p[j+7]-p[j+1]<2.5)return
  const depth=p[j]<-.1?.092:.028
  const at=(i,d)=>[p[i]+d,p[i+1],p[i+2]]
  const face=[0,3,6,9].map(i=>at(j+i,-.013))
  const back=[0,3,6,9].map(i=>at(j+i,depth))
  b.quad('entryGlass',...face,0xf1f8ff)
  for(let i=0;i<4;i++){
    const n=(i+1)%4
    b.quad('trim',face[i],face[n],back[n],back[i],i===0?0x737777:0x343c41)
    p[j+i*3]+=depth
  }
}
function model(origin,source){
  const b=new Batch({})
  const cs=Math.cos(origin.yaw),sn=Math.sin(origin.yaw)
  for(const [id,part] of source.parts){
    if(id==='pave'||id==='lineShade')continue
    const {p,c,uv,idx}=part
    if(id==='towers'){
      const at=i=>{
        const x=p[i]-origin.x,z=p[i+2]-origin.z
        return [cs*x+sn*z,p[i+1]-origin.y,cs*z-sn*x]
      }
      for(let i=0;i<p.length;i+=12){
        towerFace(b,at(i),at(i+3),at(i+6),at(i+9),uv.slice(i*2/3,i*2/3+8),
          new T.Color(c[i],c[i+1],c[i+2]).getHex())
      }
      continue
    }
    // In a furnished shop the glass is already folded around the door.
    // Its interior uses the same merchandise atlas, with its own depth.
    const photo=id==='slab'?'stone':id==='retail'?'shop':id
    const name=id==='leaf'?'blockLeaf':id==='trim'||id==='entryGlass'?id:rect[photo]?'blockPhoto':'solid'
    const out=partFor(b,name),base=out.p.length/3
    for(let j=0;j<p.length;j+=3){
      const x=p[j]-origin.x,y=p[j+1]-origin.y,z=p[j+2]-origin.z
      out.p.push(cs*x+sn*z,y,cs*z-sn*x)
      // Darken the bases of walls and the edges of planting pockets.
      const f=id==='leaf'||id==='entryGlass'?1:.69+.31*Math.min(1,Math.max(0,y)*1.12)
      out.c.push(c[j]*f,c[j+1]*f,c[j+2]*f)
    }
    for(let j=0;j<idx.length;j++)out.idx.push(base+idx[j])
    if(id==='shop')for(let j=base*3;j<out.p.length;j+=12)display(b,out.p,j)
    const repeat=id==='slab'||id==='bark'
    if(name==='blockPhoto'){
      for(let j=0;j<uv.length;j+=8)out.uv.push(...photoUV(photo,repeat?square:uv.slice(j,j+8)))
    }else{
      for(let j=0;j<uv.length;j++)out.uv.push(id==='leaf'?uv[j]:square[j%8])
    }
  }
  for(const part of b.parts.values()){
    for(const key of ['p','uv','c'])part[key]=new Float32Array(part[key])
    part.idx=new Uint16Array(part.idx)
  }
  return b.parts
}
function partFor(b,name){
  let out=b.parts.get(name)
  if(!out)b.parts.set(name,out={p:[],idx:[],c:[],uv:[]})
  return out
}
const catalogues=new WeakMap()
// Linear tints for mineral, sand and cool grey reveals. Apply on the
// way out of the template cache so repeated plots retain their address.
const finishes=[[.96,.9,.8],[.8,.85,.91],[.72,.75,.72],[.91,.78,.65],[.96,.96,.93]]
export function place(b,key,frame,draw,scale=1,seed){
  let library=catalogues.get(b.m)
  if(!library)catalogues.set(b.m,library=new Map())
  let parts=library.get(key)
  if(!parts){
    const source=new Batch({})
    const origin=draw(source)
    library.set(key,parts=model(origin,source))
  }
  const {x,y,z,yaw}=frame,cs=Math.cos(yaw),sn=Math.sin(yaw)
  for(const [name,part] of parts){
    const out=partFor(b,name==='trim'?'finish':name)
    const base=out.p.length/3,p=part.p
    if(name==='trim'){
      out.level??=[]
      for(let j=0;j<p.length;j+=12){
        // Distinguish the broad sloping cloth from its narrow support arms.
        const cloth=Math.abs(p[j+5]-p[j+2])>1&&Math.abs(p[j+6]-p[j])>.82&&p[j+7]>p[j+1]+.32
        const k=coats.get(cloth?'cloth':'metal')
        out.level.push(k,k,k,k)
      }
    }
    for(let j=0;j<p.length;j+=3){
      const across=p[j],along=p[j+2]*scale
      out.p.push(x+cs*across-sn*along,y+p[j+1],z+sn*across+cs*along)
    }
    for(let j=0;j<part.idx.length;j++)out.idx.push(base+part.idx[j])
    for(let j=0;j<part.uv.length;j++)out.uv.push(part.uv[j])
    if(name==='blockPhoto'&&seed!==undefined){
      const coat=finishes[Math.floor(rand(seed,64)*finishes.length)]
      for(let j=0;j<part.c.length;j+=12){
        const k=j*2/3,u=part.uv[k],v=part.uv[k+1]
        // Leave entrance signs, the shop merchandise and street trees
        // untouched. Decal colours on a given wall are continuous.
        if(u>.5&&u<.875&&v>.25){
          for(let i=j;i<j+12;i+=3)out.c.push(part.c[i]*coat[0],part.c[i+1]*coat[1],part.c[i+2]*coat[2])
        }else for(let i=j;i<j+12;i++)out.c.push(part.c[i])
      }
    }else for(let j=0;j<part.c.length;j++)out.c.push(part.c[j])
  }
}
