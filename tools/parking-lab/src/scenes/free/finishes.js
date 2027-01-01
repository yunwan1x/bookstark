import * as T from 'three'
import {Batch,tex} from '../city/geom.js'
import {photo,surfaceMap,relief} from '../highway/highway-texture.js'
import {roofFinish} from '../../rendering/roof-finish.js'

// A single opaque draw per cell, including the moving barrier. The scalar
// stays on the face rather than overloading the colour or the road UVs.
export const coats=new Map(['metal','teak','stone','enamel','rubber','foil','plastic','cloth','solidStone'].map((k,i)=>[k,i]))
// A baked slice and its meshes have identity local transforms. Three's
// scene update forces all descendants even with matrixAutoUpdate off.
// Walk the slice on first attachment and when its ancestor actually moves.
function updateBakedWorld(){
  if(!this.matrixWorldNeedsUpdate&&this.parent&&this.matrixWorld.equals(this.parent.matrixWorld))return
  T.Group.prototype.updateMatrixWorld.call(this,true)
}
export class StreetBatch extends Batch{
  freeze(){
    const root=this.root
    root.matrixAutoUpdate=false
    root.matrixWorldNeedsUpdate=true
    root.updateMatrixWorld=updateBakedWorld
    for(const mesh of root.children)mesh.matrixAutoUpdate=false
  }
  quad(id,a,b,c,d,tint,uv){
    const k=coats.get(id)
    if(k===undefined)return super.quad(id,a,b,c,d,tint,uv)
    super.quad('finish',a,b,c,d,tint,uv)
    const part=this.parts.get('finish')
    part.level??=[]
    part.level.push(k,k,k,k)
  }
  stripe(a,b,c,d,tint){
    super.quad('paint',a,b,c,d,tint)
    const part=this.parts.get('paint')
    ;(part.stripes??=[]).push(part.p.length/3-4)
  }
  *bake(){
    const road=this.parts.get('road')
    const paint=this.parts.get('paint')
    const forecourt=this.parts.get('pavers')?.forecourt
    if(road&&!road.level)road.level=new Float32Array(road.p.length/3)
    const facades=this.parts.get('blockPhoto')
    if(facades&&!facades.level)facades.level=new Float32Array(facades.p.length/3)
    yield* super.bake()
    for(const mesh of this.root.children){
      if(!mesh.isMesh)continue
      if(mesh.name==='pavers'){
        const tags=new Uint8Array(mesh.geometry.attributes.position.count)
        for(const i of forecourt??[])tags.fill(1,i,i+4)
        mesh.geometry.setAttribute('apron',new T.BufferAttribute(tags,1))
      }
      if(mesh.name==='paint'&&paint){
        // The CPU mesh keeps its exact width for measurement and picking.
        // Store a cross section at both ends, shared by neighbouring
        // strips on a bend. Other paint, including arrows, stays at zero.
        const axes=new Int16Array(paint.uv.length)
        const axis=(a,b)=>{
          for(let k=0;k<2;k++){
            const width=paint.p[3*b+2*k]-paint.p[3*a+2*k]
            axes[2*a+k]=axes[2*b+k]=Math.round(width*32767)
          }
        }
        for(const i of paint.stripes??[]){axis(i,i+1);axis(i+3,i+2)}
        mesh.geometry.setAttribute('stripeAcross',new T.BufferAttribute(axes,2,true))
        if(paint.stripes)mesh.geometry.boundingSphere.radius+=.55
      }
      if(mesh.name==='finish')mesh.castShadow=mesh.receiveShadow=true
      if(['entryPrint','blockPhoto','yardDoor','streetInk','pavers','court','repair','grate'].includes(mesh.name))mesh.receiveShadow=true
    }
  }
}
// Ceiling boards run along Z. The fronts and the small slats on the
// booth run upwards. Keep the joints at the same UV in reflections.
const teakTone=`
  st=vec2(uvw.y*.695,uvw.x*2.09+floor(uvw.x/.184)*.47);
  vec3 g=texture2D(grain,st).rgb;
  float figure=clamp((g.g-.548)*2.28,-.42,.29);
  float longGrain=texture2D(grain,st*vec2(.41,1.43)).g-.548;
  diffuseColor.rgb*=vec3(1.,.972,.923)*(.95+figure+.78*longGrain-.12*grit);
`

export function physicalTrim(images){
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
  const zinc=photo(images.zinc),zincData=surfaceMap(images.zincSurface)
  const concrete=photo(images.pier),stoneData=surfaceMap(images.pierSurface)
  const grain=surfaceMap(images.teak)
  // The two plazas borrow the same physical maps. Their paint is evaluated
  // in their own sloped coordinate system, not in the street frame.
  mat.userData.steel={map:zinc,roughnessMap:zincData}
  mat.userData.stone={map:concrete,roughnessMap:stoneData}
  roofFinish(mat,()=>({
    maps:{grain:{value:grain}},declare:'uniform sampler2D grain;\n',
    tone:`
      if(finishId==${coats.get('teak')}.){
        vec2 uvw=point.xz,st;
        float grit=0.;
        ${teakTone}
      }`
  }))
  mat.addEventListener('dispose',()=>{
    for(const t of [zinc,zincData,concrete,stoneData,grain])t.dispose()
  })
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{zinc:{value:zinc},zincData:{value:zincData},grain:{value:grain},
      concrete:{value:concrete},stoneData:{value:stoneData}})
    const common='varying vec3 piecePoint; flat varying vec3 pieceNormal; flat varying float finishId;\n'
    s.vertexShader=common+'attribute float level;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      bool closedFace=level==${coats.get('solidStone')}.;
      piecePoint=position;pieceNormal=normal;finishId=closedFace?${coats.get('stone')}.:level;
    `).replace('#include <project_vertex>',`
      #include <project_vertex>
      // The shared street material also draws two-sided sheets. Only a
      // closed stone shell with a flat normal per face can reject its
      // back faces here, before shading the relief and the joints.
      if(closedFace){
        vec3 toEye=isOrthographic?vec3(0.,0.,1.):-mvPosition.xyz;
        // Move only depth across the far plane. At grazing incidence
        // even a rounding difference cannot stretch an edge sideways.
        if(dot(normalMatrix*normal,toEye)<-.001)gl_Position.z=abs(gl_Position.w)+1.;
      }
    `)
    s.fragmentShader=common+'uniform sampler2D zinc,zincData,grain,concrete,stoneData;\n'+s.fragmentShader
      .replace('void main() {',relief+'void main() {')
      .replace('#include <map_fragment>',`
        vec3 side=abs(pieceNormal);
        bool top=side.y>.65;
        vec2 uvw=top?piecePoint.xz:vec2(side.x>side.z?piecePoint.z:piecePoint.x,piecePoint.y);
        float closeUp=1.-smoothstep(18.,78.,length(vViewPosition));
        float grit=1.-smoothstep(.06,1.04,piecePoint.y);
        vec2 st=uvw;
        vec2 bumpXY=vec2(.5);
        float power=0.,rough=.66,metal=.0;
        if(finishId<.5){
          st*=vec2(.59,1.12);
          vec4 packData=texture2D(zincData,st);
          float roll=texture2D(zinc,st).g-.42;
          float streak=texture2D(zinc,uvw*vec2(1.25,.15)).r-.34;
          diffuseColor.rgb*=.94+.62*roll+.24*streak-.10*grit;
          rough=clamp(.34+.31*(packData.b-.48)+.18*grit+.12*streak,.23,.71);
          metal=.56;bumpXY=packData.rg;power=.225;
        }else if(finishId<1.5){
          ${teakTone}
          rough=clamp(.53-figure*.36,.35,.77);bumpXY=g.rb;power=.41;
        }else if(finishId<2.5){
          st*=.44;
          vec4 packData=texture2D(stoneData,st);
          float fleck=texture2D(concrete,st).g-.36;
          float stain=texture2D(concrete,uvw*vec2(.72,.135)).r;
          vec2 f=abs(fract(uvw*vec2(.67,.89)+.5)-.5);
          vec2 seams=1.-smoothstep(vec2(.002),vec2(.015)+fwidth(uvw),f);
          float joint=top?0.:max(seams.x,seams.y);
          diffuseColor.rgb*=packData.a*(.94+clamp(fleck*1.28,-.32,.27)-.24*grit*stain-.28*joint*closeUp);
          diffuseColor.rgb*=1.-.16*grit-.21*closeUp*smoothstep(.37,.71,stain)*(1.-.53*side.y);
          rough=clamp(.72+.16*grit-.17*fleck+.09*stain,.54,.96);bumpXY=packData.rg;power=.53;
        }else{
          st*=2.17;
          vec4 micro=texture2D(zincData,st);
          float fleck=texture2D(zinc,st).g-.43;
          diffuseColor.rgb*=.96+fleck*.42-.22*grit;
          bumpXY=micro.rg;
          if(finishId<3.5){rough=.31+.17*grit+.12*fleck;metal=.19;power=.087;}
          else if(finishId<4.5){rough=.84;power=.4;}
          else if(finishId<5.5){rough=.27;metal=.11;power=.22;}
          else if(finishId<6.5){rough=.51+.13*fleck;power=.12;}
          else{rough=.91;diffuseColor.rgb*=.936+.55*fleck;power=.38;}
        }
      `)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=rough;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=metal;')
      .replace('#include <normal_fragment_maps>',`
        if(power*closeUp>.001)normal=reliefNormal(normal,st,bumpXY,power*closeUp);
      `)
      .replace('#include <emissivemap_fragment>',`
        if(abs(finishId-5.)<.4){
          float headOn=abs(dot(normal,normalize(vViewPosition)));
          totalEmissiveRadiance+=diffuseColor.rgb*(.09+.24*pow(headOn,6.));
        }
      `)
  }
  return mat
}

// Approximate the sky and neighbouring trees with a distant image, not a
// second scene render. Apply to the physical outer pane only. The interior
// and retail displays are independently visible behind that plane.
function streetGlass(images){
  const reflection=tex(images.courtfloor,false,2)
  reflection.wrapS=T.MirroredRepeatWrapping
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    depthWrite:false,forceSinglePass:true})
  mat.addEventListener('dispose',()=>reflection.dispose())
  const sun=mat.userData.daylight={value:1}
  mat.onBeforeCompile=s=>{
    s.uniforms.streetReflection={value:reflection}
    s.uniforms.daylight=sun
    const v='varying vec3 paneRay,paneNormal; varying vec2 paneUv;\n'
    s.vertexShader=v+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      paneRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
      paneNormal=mat3(modelMatrix)*normal;
      paneUv=uv;
    `)
    s.fragmentShader=v+'uniform sampler2D streetReflection;uniform float daylight;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 ray=normalize(paneRay),axis=normalize(paneNormal);
        vec3 r=reflect(ray,axis);
        float glancing=pow(1.-abs(dot(ray,axis)),3.);
        float d=atan(r.x,r.z)*.69;
        vec3 across=texture2D(streetReflection,vec2(d+.34,clamp(.533+.86*r.y,.08,.99)),.7).rgb;
        float edge=min(min(paneUv.x,1.-paneUv.x),min(paneUv.y,1.-paneUv.y));
        vec3 sky=mix(across,vec3(.42,.65,.88),smoothstep(.32,.52,r.y));
        diffuseColor.rgb*=vec3(.03,.061,.082)+sky*vec3(.61,.76,.85)*(.07+.93*daylight);
        diffuseColor.a=clamp(.147+.54*glancing+.09*smoothstep(.0,.46,r.y)+.15*(1.-smoothstep(.0,.029,edge)),.09,.7);
      `)
  }
  return mat
}

export function streetFinishes(images){
  return {finish:physicalTrim(images),entryGlass:streetGlass(images)}
}
