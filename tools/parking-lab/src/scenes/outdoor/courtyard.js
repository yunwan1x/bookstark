import * as T from 'three'
import {block,cover,rough,streetBatch,tile} from './street-kit.js'
import {alleyLines} from '../garage/alley-lines.js'

// One small enamel plate per occupied frontage. Pack all house numbers
// and the gate notice together, with a gutter for the mirror mip levels.
function housePlates(entries){
  const canvas=document.createElement('canvas')
  canvas.width=4*160
  canvas.height=Math.ceil(entries.length/4)*112
  const c=canvas.getContext('2d')
  entries.forEach(({number,uv},i)=>{
    const x=i%4*160,y=Math.floor(i/4)*112
    c.save();c.translate(x,y)
    const tint=c.createLinearGradient(0,0,14,112)
    tint.addColorStop(0,number?'#2d6595':'#ebe6dc')
    tint.addColorStop(1,number?'#133964':'#c6bdac')
    c.fillStyle=tint;c.fillRect(0,0,160,112)
    const ink=number?'#eceee6':'#922d24'
    c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(9,9,142,94)
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle'
    c.font='bold 25px "Microsoft YaHei",sans-serif'
    c.fillText(number?'榆 林 巷':'院门前',80,29)
    c.font=number?'bold 64px Arial,sans-serif':'bold 30px "Microsoft YaHei",sans-serif'
    c.fillText(number||'请勿停车',80,number?72:70)
    for(const a of [16,144])for(const b of [16,96]){
      c.fillStyle='#222422';c.fillRect(a-2,b-1,4,4)
      c.fillStyle='#b9b4a3';c.fillRect(a-2,b-2,4,3)
    }
    c.restore()
    for(let j=0;j<8;j+=2){
      uv[j]=(x+4+152*uv[j])/canvas.width
      uv[j+1]=1-(y+108-104*uv[j+1])/canvas.height
    }
  })
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=8
  return rough(texture,0xffffff,0,.46,.13)
}

// Masonry uses a separate weathering scale from the brick courses. Lichen
// belongs at the foot of a wall and is never repeated at head height.
function masonry(textures,resources){
  const brick=tile(textures.courtyard,2,3,1,12)
  const plaster=tile(textures.courtyard,3,3,1,12)
  resources.push(plaster)
  const m=rough(brick,0xffffff,0,.91)
  m.onBeforeCompile=shader=>{
    shader.uniforms.plasterMap={value:plaster}
    shader.vertexShader='varying vec3 wallPoint;varying vec3 wallFace;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        wallPoint=(modelMatrix*vec4(position,1.)).xyz;
        wallFace=normal;`)
    shader.fragmentShader='uniform sampler2D plasterMap;varying vec3 wallPoint;varying vec3 wallFace;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        float h=wallPoint.y;
        float u=abs(wallFace.x)>.5?wallPoint.z+.23*wallPoint.x:wallPoint.x-.19*wallPoint.z;
        // The source is 621 texels high. Join the ten damp courses at
        // y=235 to eight dry courses from y=306 to y=23. An arbitrary
        // crop would cut the face of a brick halfway up every repeat.
        float row=h/.068;
        float layer=max(0.,floor((row-10.)/8.));
        vec2 grout=vec2(u/1.354,row*.0576);
        float v=row<10.?(.0395+row*.05813):(.5064+fract((row-10.)/8.)*.456);
        vec2 masonryUV=vec2(grout.x+(row<10.?.0:.197+.397*layer),v);
        vec2 du=dFdx(grout),dv=dFdy(grout);
        vec2 d=vec2(u/2.64,h/2.64);
        vec3 brickColour=textureGrad(map,masonryUV,du,dv).rgb;
        vec3 sand=texture2D(plasterMap,vec2(u,h)*2.63).rgb;
        vec3 renderCoat=texture2D(plasterMap,d).rgb;
        float pores=clamp((sand.r-.42)*.34,-.095,.126);
        brickColour*=1.+pores;
        float randomness=texture2D(plasterMap,vec2(u*.153,.27+.19*h)).r;
        float paint=smoothstep(.3,.85,.64*sin(.467*u+.39*wallPoint.z)+.17*cos(2.2*u)+randomness-.26);
        paint*=smoothstep(.19,.69,h+randomness*.5);
        float dust=.77+.19*smoothstep(.0,.49,h)+.18*randomness;
        float damp=smoothstep(0.,.31,h);
        float contact=dust*(.53+.47*damp)*(1.-.29*smoothstep(2.13,2.38,h));
        diffuseColor.rgb*=mix(brickColour*vec3(1.31,1.32,1.31),
            renderCoat*(.42+.39*brickColour+pores),paint)*contact;
      `).replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        // Mortar is inset from the fired surface. Derive the direction
        // from the real wall so the lips also shade correctly in mirrors.
        float crisp=1.-smoothstep(.004,.029,fwidth(h));
        float recess=(1.-smoothstep(.22,.4,brickColour.g))*(1.-paint);
        vec3 pxView=dFdx(-vViewPosition),pyView=dFdy(-vViewPosition);
        vec3 a=cross(pyView,normal),b=cross(normal,pxView);
        float det=dot(pxView,a);
        vec3 grad=(dFdx(recess+pores)*a+dFdy(recess+pores)*b)*.0025;
        normal=normalize(normal-crisp*sign(det)*grad/max(1.e-8,abs(det)));
      `)
  }
  m.customProgramCacheKey=()=> 'brick coursing'
  return m
}

export function courtyard(root,ceiling,textures,resources,spec,pavingMap){
  const batch=streetBatch(root)
  const roof=rough(tile(textures.fixtures,1),0xdad8d3,.029,.77)
  const wall=masonry(textures,resources)
  const timber=rough(tile(textures.courtyard,0),0xf3ddd1,.023,.76)
  const steel=rough(tile(textures.courtyard,1),0xefeae0,.022,.71,.092)
  // Clone keeps a private Texture/transform but reuses this world's Source.
  const stone=rough(pavingMap?.clone()??tile(textures.paving,0),0xb7b4ab,.015)
  const meter=rough(tile(textures.fixtures,2),0xfaf5ef,.014,.69,.11)
  const tone=c=>new T.MeshStandardMaterial({color:c,roughness:.83})
  const seal=tone(0x29282a),wood=tone(0x593c30),cement=tone(0x79776e),tube=tone(0x53534e)
  const rust=tone(0x554842)
  const cylinders=[],mount=new T.Object3D(),panels=new Map(),plates=[]
  let serial=0,house=10

  // The doors are flush to the swept obstacle plane. Mortar, conduit and
  // frames have millimetre relief, large canopies are above the vehicle.
  function decorate(o,along,sign,gated=false){
    const span=along?o.w:o.l
    if(span<5.2)return
    const k=serial++
    const angle=along?(sign>0?0:Math.PI):sign*Math.PI*.5
    const point=(offset,y,push)=>{
      const depth=sign*((along?o.l:o.w)/2+push)
      return [o.x+(along?offset:depth),y,o.z+(along?depth:offset)]
    }
    const put=(m,u,y,a,b,c,push,shadow=true,pitch=0)=>
      batch.add(m,...point(u,y,push),a,b,c,angle,shadow,pitch)
    const sheet=(material,u,y,a,b,push)=>{
      // Group coplanar fixtures by photograph instead of drawing each
      // door, meter and plate separately in the convex mirror.
      if(!panels.has(material))panels.set(material,[])
      const half=(along?sign:-sign)*a/2
      const positions=[...point(u-half,y-b/2,push),...point(u+half,y-b/2,push),
        ...point(u+half,y+b/2,push),...point(u-half,y+b/2,push)]
      const uv=[0,0,1,0,1,1,0,1]
      panels.get(material).push({positions,uv})
      return uv
    }
    const conduit=(u,base,top,radius)=>{
      if(top<=base)return
      const lift=radius+.002
      mount.position.set(...point(u,(base+top)*.5,lift))
      mount.scale.set(radius,top-base,radius)
      mount.updateMatrix()
      cylinders.push(mount.matrix.clone())
      // The shadow line sits behind the tube on the masonry.
      put(tube,u+.003,(base+top)*.5,2.46*radius,top-base,.002,.0012,false)
      const clips=top-base>.83?[.31,.84]:[.24,.775]
      for(const ratio of clips){
        const y=base+ratio*(top-base)
        put(cement,u,y,4.1*radius,.017,.006,.003,false)
        put(cement,u,y,2.33*radius,.019,.006,2.*radius+.003,false)
        for(const sign of [-1,1])put(rust,u+sign*radius*1.59,y,.005,.005,.003,.007,false)
      }
    }
    const bays=gated?1:Math.max(1,Math.round(span/10.7))
    const bw=span/bays,h=o.h||2.35
    for(let i=0;i<bays;i++){
      const c=bw*(i+.5)-span/2
      const u=gated?0:c+.79*Math.sin(i*4.79+k*1.52)
      const red=!gated&&(i+k)%3!==1
      const W=gated?4.85:red?1.91:2.41,H=gated?2.26:red?2.04:2.15
      const lintel=red?wood:tube
      // Leave the junction mirror and both returns of the alley clear.
      const [x,,z]=point(u,0,0)
      const cm=spec.convexMirror
      const obstructs=cm&&Math.hypot(cm.x-x,cm.z-z)<W/2+.57
      if(!obstructs){
        put(seal,u,H/2+.029,W+.13,H+.17,.004,.002,false)
        sheet(red?timber:steel,u,H/2+.043,W,H,.005)
        put(seal,u,H/2+.043,.011,H,.004,.007,false)
        for(const d of [-1,1]){
          put(lintel,u+d*(W*.5+.043),H/2+.039,.077,H+.11,.013,.007)
          put(cement,u+d*(W*.5+.127),H*.5+.076,.072,H+.15,.007,.0035)
          put(stone,u+d*(W*.5+.097),.128,.203,.256,.009,.011)
          if(!red){
            // Galvanised straps hinge on the jambs; the centre bolt
            // closes both steel leaves just below the glazed transom.
            for(const y of [.36,1.57]){
              put(tube,u+d*(W*.5-.114),y,.292,.042,.007,.011,false)
              put(cement,u+d*W*.5,y,.028,.113,.015,.016,false)
            }
            put(tube,u+d*.083,1.026,.023,.226,.015,.019,false)
          }
        }
        if(!red)put(cement,u,1.198,.34,.034,.012,.013,false)
        if(spec.theme==='hutong'){
          // Opposite side of the door to the electricity meter.
          const side=(k+i)%2===0?-1:1
          const p=u+side*(W*.5+.39)
          if(Math.abs(p-c)+.19<bw/2){
            const width=gated?.368:.312
            put(tube,p,1.73,width+.009,width*.688+.009,.014,.007,false)
            const uv=sheet(plates,p,1.73,width,width*.688,.016)
            plates.push({number:gated?'':String(++house),uv})
          }
        }
        put(lintel,u,H+.105,W+.34,.122,.018,.009)
        put(stone,u,.037,W+.29,.074,.031,.013,false)
        // Projecting tiles with a pitched soffit above the lintel.
        const y=Math.max(h+.048,H+.17)
        put(wood,u,y,W+.48,.104,.231,.062)
        const hood=cover(root,block(W+.616,.078,.574,1.25,1.26),roof,...point(u,y+.087,.086))
        hood.rotation.set(.245,angle,0,'YXZ')
        for(let j=0;j<9;j++)put(lintel,u+(j-4)*(W+.25)/9,y-.061,.073,.064,.169,.053)
        if(red)for(const d of [-1,1]){
          const ring=cover(root,new T.TorusGeometry(.066,.008,6,23),rust,...point(u+d*.087*W,H*.542,.026),null,false)
          ring.rotation.y=angle
        }
      }
      if(gated||bw<6.4)continue
      const meterX=c+((k+i)%2===0?1:-1)*bw*.344
      conduit(meterX-.078,.016,1.20,.0112)
      conduit(meterX+.079,1.62,h-.108,.0085)
      put(tube,meterX,1.41,.423,.436,.026,.013)
      put(cement,meterX,1.638,.435,.02,.035,.0175)
      sheet(meter,meterX,1.41,.417,.43,.027)
    }
    // Dark line of the weather seal along the foot of the masonry.
    put(seal,0,.015,span,.03,.004,.002,false)
    put(tube,0,h-.108,span,.019,.012,.006,false)
  }
  function build(o,detail=true){
    const {x,w,l,z,name}=o,h=o.h||2.35
    const body=cover(root,block(w,h,l,1.6),wall,x,h*.5,z,name)
    body.name='Courtyard boundary'
    if(h>=2.1){
      cover(root,block(w+.166,.081,l+.166,1.23,1.24),roof,x,h+.052,z)
      batch.add(wood,x,h-.022,z,w+.088,.068,l+.088)
      batch.add(cement,x,h-.066,z,w+.026,.029,l+.026)
    }
    if(detail){
      const along=w>=l
      const sign=(along?z:x)<0?1:-1
      decorate(o,along,sign,o.kind==='gate')
      if(Math.min(w,l)>6.8)decorate(o,!along,(along?x:z)<0?1:-1)
    }
  }
  function finish(){
    batch.finish()
    for(const [material,faces] of panels){
      const m=material===plates?housePlates(plates):material
      const geometry=new T.BufferGeometry(),indices=[]
      geometry.setAttribute('position',new T.Float32BufferAttribute(faces.flatMap(f=>f.positions),3))
      geometry.setAttribute('uv',new T.Float32BufferAttribute(faces.flatMap(f=>f.uv),2))
      for(let n=0;n<4*faces.length;n+=4)indices.push(n,n+1,n+2,n,n+2,n+3)
      geometry.setIndex(indices)
      geometry.computeVertexNormals()
      const mesh=cover(root,geometry,m,0,0,0,null,false)
      mesh.name=material===plates?'Courtyard addresses':'Courtyard panels'
    }
    panels.clear()
    if(cylinders.length){
      const pipes=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,10),tone(0x83827b),cylinders.length)
      pipes.name='Meter conduit'
      cylinders.forEach((m,i)=>pipes.setMatrixAt(i,m))
      pipes.receiveShadow=true
      root.add(pipes)
    }
    if(spec.theme!=='hutong')return
    const line=tone(0x211e1a)
    // Softly sagging overhead drops from one building to its neighbour.
    for(const {radius,points} of alleyLines){
      const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
      cover(ceiling,new T.TubeGeometry(curve,24,radius,5,false),line,0,0,0,null,false)
    }
  }
  return {build,finish}
}
