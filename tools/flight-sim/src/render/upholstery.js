import * as T from 'three'
import {rounded} from './interior-materials.js'

// Keep the head cover continuous over the upper return of the cushion.
// Each station is (height, depth) relative to the headrest dimensions.
function drape(){
  const path=[[-.304,-.636],[-.248,-.632],[-.15,-.63],[.18,-.606],[.35,-.586],
    [.451,-.567],[.505,-.467],[.527,-.366],[.528,.25],[.521,.415],[.48,.533],[.31,.561]]
  const g=new T.PlaneGeometry(1,1,12,path.length-1),p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),[y,z]=path[Math.floor(i/13)]
    const falloff=Math.max(0,.5-y)
    const folds=.017*Math.cos(x*31+.7*y)+.015*Math.cos(x*14-y)
    const corner=Math.max(0,(Math.abs(x)-.298)*4.9)**2
    const hem=Math.max(0,(-y-.073)*4.3)
    p.setXYZ(i,x*(1-.048*hem),y+hem*(.133*corner+.036*x*x+.012*Math.sin(11*x)),z+falloff*folds-(z<0?.37:.12)*x*x)
  }
  g.computeVertexNormals()
  return g
}

function padded(kind,compact,distant=false){
  if(kind==='cover')return drape()
  const pillow=kind==='pillow'||kind==='bolster',arm=kind==='arm'
  const div=distant?5:18
  const g=pillow?new T.BoxGeometry(1,1,1,div,div,1):rounded(1,1,1,arm?.15:.16,arm?3:kind==='head'?compact?5:7:distant?3:compact?5:9)
  const p=g.attributes.position,n=g.attributes.normal
  const colors=[]
  for(let i=0;i<p.count;i++){
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    let ao=1
    const u=Math.abs(x)*2,v=Math.abs(y)*2
    if(pillow){
      const volume=Math.max(0,(1-u*u)*(1-v*v))
      const ripple=(Math.sin(31*x+4*y)+.33*Math.sin(77*x-6*y))*v**6
        +.69*Math.cos(44*y-5*x)*u**5
      z*=.031+(1.43+ripple*.36)*volume**.48
      x*=.964+.051*v**4
      y*=.943+.094*u**4
      ao=(.76+.3*Math.sqrt(volume)+.045*ripple)*(.58+.42*Math.min(1,(y+.5)*5))
    }else if(kind==='back'||kind==='head'){
      const head=kind==='head'
      const wings=u**3*(1-.34*v*v)
      const lumbar=Math.exp(-((y+.173)**2)*23)
      z-=(head?.33:.26)*wings+(head?.046:.128)*lumbar
      x*=1-(head?.012:.048)*y
      const contact=head?Math.max(0,1-u*1.46):Math.min(1,.83*lumbar+(y+.5)**6)
      const underHead=1-Math.min(1,(.5-y)*5)
      ao=head?1-.36*contact-.16*v**5:1-.41*contact-.37*underHead-.27*(.5-y)**3
    }else if(kind==='seat'){
      y-=.09*(1-u*u)*(1-4*z*z)
      ao=.97-.57*(z+.5)**2-.21*u**4
    }
    p.setXYZ(i,x,y,z)
    colors.push(ao,ao,ao)
  }
  if(!arm){
    const original=n.clone()
    g.computeVertexNormals()
    // Smooth the discontinuity at the seams of BoxGeometry's six UV islands.
    for(let i=0;i<n.count;i++){
      const mix=Math.abs(original.getX(i))+Math.abs(original.getY(i))+Math.abs(original.getZ(i))
      if(mix>1.01)n.setXYZ(i,original.getX(i),original.getY(i),original.getZ(i))
    }
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return g
}

// Batch each upholstery cut. Stitched
// seams use the panel coordinates while the weave repeats independently.
function stitched(material,kind){
  const stripe=kind==='pillow',back=kind==='back',cover=kind==='cover'
  const pillow=stripe||kind==='bolster'
  material.customProgramCacheKey=()=>'sewing-'+kind
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 sewing;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      sewing=${back||kind==='head'||pillow?'position.xy+vec2(.5)':'uv'};
      vMapUv*=vec2(${back?'1.65,2.13':cover?'.96,1.1':'1.36,1.2'});
      vNormalMapUv=vRoughnessMapUv=vAoMapUv=vMapUv;`)
    shader.fragmentShader='varying vec2 sewing;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 edge=min(sewing,1.-sewing);
      float band=min(edge.x,edge.y);
      float aa=min(.045,max(.001,fwidth(band)*.72));
      float seam=band-${cover?'.036':pillow?'.038':'.067'};
      ${back?`seam=min(abs(seam),abs(sewing.y-.462)+max(0.,.185-edge.x)); `:''}
      float recess=1.-smoothstep(.001,.005+aa,abs(seam));
      float thread=1.-smoothstep(.0007,.002+aa,abs(seam-.009));
      float dash=smoothstep(.11,.32,fract((sewing.x+sewing.y)*54.));
      diffuseColor.rgb*=1.+(.2*dash*thread-.25*recess)*min(1.,.004/aa);
      ${cover?`
      vec2 crest=(sewing-vec2(.5,.853))*vec2(1.,1.23);
      float ring=abs(length(crest)-.046);
      float mark=min(ring,abs(crest.y+abs(crest.x)*.53)+max(0.,abs(crest.x)-.031));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.336,.102),1.-smoothstep(.002,.006+aa*.3,mark));`:''}
      ${stripe?`
      float s=abs(sewing.x-.5);
      vec3 dye=mix(vec3(.071,.093,.166),vec3(.78,.735,.618),smoothstep(.052,.058,s));
      dye=mix(dye,vec3(.75,.46,.104),smoothstep(.138,.143,s));
      dye=mix(dye,vec3(.97,.92,.81),smoothstep(.203,.208,s));
      dye=mix(dye,vec3(.095,.104,.147),smoothstep(.307,.312,s));
      dye=mix(dye,vec3(.53,.518,.473),smoothstep(.39,.395,s));
      diffuseColor.rgb*=dye;`:''}
    `)
  }
  return material
}

// Rows beyond the close inspection range keep the same dye and seams but
// use a low-poly shell. Repack only at half-metre boundaries along the aisle.
function rowDetail(root,mesh,items,kind){
  const far=new T.InstancedMesh(padded(kind,true,true),mesh.material,items.length)
  root.add(far)
  const transforms=mesh.instanceMatrix.array.slice(),dyes=mesh.instanceColor.array.slice()
  const matrix=new T.Matrix4(),color=new T.Color()
  let last
  const sync=z=>{
    z=Math.round(z*2)/2
    if(z===last)return
    last=z
    mesh.count=far.count=0
    for(let i=0;i<items.length;i++){
      const target=Math.abs(items[i][2]-z)<6.2?mesh:far
      target.setMatrixAt(target.count,matrix.fromArray(transforms,i*16))
      target.setColorAt(target.count++,color.fromArray(dyes,i*3))
    }
    for(const obj of [mesh,far]){
      obj.visible=obj.count>0
      if(!obj.visible)continue
      obj.instanceMatrix.needsUpdate=true
      obj.instanceColor.needsUpdate=true
      obj.boundingSphere=null
    }
  }
  root.userData.rows.push(sync)
}
export function upholsteryBatch(root,finish,{compact=false,leather=false}={}){
  const groups=new Map()
  function add(kind,...item){
    if(!groups.has(kind))groups.set(kind,[])
    groups.get(kind).push(item)
  }
  function build(){
    const matrix=new T.Object3D()
    for(const [kind,items] of groups){
      const hide=kind==='arm'||leather&&['back','head','seat'].includes(kind)
      const options=kind==='cover'?{side:T.DoubleSide}:{vertexColors:true}
      const fabric=stitched(finish(hide?'leather':'wool',options),kind)
      const mesh=new T.InstancedMesh(padded(kind,compact),fabric,items.length)
      items.forEach(([x,y,z,w,h,d,pitch,color,yaw=0,roll=0],i)=>{
        matrix.position.set(x,y,z)
        const wrinkle=kind==='cover'?Math.sin(x*41+z*13)*.024:0
        matrix.rotation.set(pitch,yaw,roll+wrinkle,'YXZ')
        matrix.scale.set(w,h,d)
        matrix.updateMatrix()
        mesh.setMatrixAt(i,matrix.matrix)
        mesh.setColorAt(i,new T.Color(color))
      })
      root.add(mesh)
      if(items.length>16&&!['head','cover','arm'].includes(kind))rowDetail(root,mesh,items,kind)
    }
  }
  return {add,build}
}
