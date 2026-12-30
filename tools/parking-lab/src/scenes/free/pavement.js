import * as T from 'three'
import {worldLight} from '../../rendering/world-light.js'
import {tex,sheet,offset,rand} from '../city/geom.js'
import {tile} from '../outdoor/street-kit.js'
import {paintStencils} from './markings.js'

const lam=opts=>new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,...opts})
function coating(mat,road){
  mat.onBeforeCompile=s=>{
    s.uniforms.filmWear={value:road.userData.wear}
    const stripe=`
      varying vec2 stripePoint,stripeUV;
      #ifdef STREET_STRIPES
        varying float stripeBand;
      #endif
    `
    s.vertexShader=stripe+'attribute vec2 stripeAcross;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      stripeUV=uv;
      #ifdef STREET_STRIPES
        // Pad both sides in the road plane. Continue the physical UV
        // past each edge so 0 and 1 stay on the original survey lines.
        vec2 axis=stripeAcross;
        stripeBand=step(.0001,dot(axis,axis));
        vec2 centre=position.xz-axis*(uv.x-.5);
        float pad=min(3.,.12+.052*length(centre-cameraPosition.xz));
        float extra=(2.*uv.x-1.)*pad*stripeBand;
        transformed.xz+=extra*axis;
        stripeUV.x+=extra;
      #endif
      stripePoint=(modelMatrix*vec4(transformed,1.)).xz;
    `)
    s.fragmentShader=stripe+'uniform sampler2D filmWear;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 pore=texture2D(filmWear,stripePoint*.29).rgb;
      vec3 tread=texture2D(filmWear,stripePoint*.058).rgb;
      float worn=smoothstep(.44,.79,tread.r*.68+pore.b*.52);
      float closeUp=1.-smoothstep(14.,52.,length(vViewPosition));
      float chip=smoothstep(.42,.75,pore.b+.29*tread.r);
      float grain=clamp((pore.g-.5)*.79+(tread.g-.5)*.39,-.29,.28);
      float border=1.-smoothstep(.0,.091,min(min(stripeUV.x,1.-stripeUV.x),min(stripeUV.y,1.-stripeUV.y)));
      float coloured=step(vColor.g*2.3,vColor.r);
      float tyre=1.-smoothstep(.07,.35,abs(stripeUV.x-.5+.1*(tread.r-.5)));
      float faded=1.-smoothstep(.025,.097,abs(abs(stripeUV.x-.5)-.41));
      grain*=1.-.42*coloured;
      float fleck=smoothstep(.63,.83,pore.b+.26*tread.b-.16*pore.r);
      float edgeLoss=.45*chip*border+.37*fleck;
      diffuseColor.rgb*=clamp(.927+grain-.215*worn-closeUp*edgeLoss*(1.-.81*coloured),.18,1.09);
      float cycleWear=.104+.17*worn+.21*chip+.12*tyre+.14*faded*chip;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.078,.069),coloured*cycleWear);
    `).replace('#include <opaque_fragment>',`
      #include <opaque_fragment>
      #ifdef STREET_STRIPES
        // Intersect the pixel footprint with the painted interval, even
        // when both edges are within the same pixel. Leave all other
        // surfaces, including their depth and wet coverage, untouched.
        float span=max(.0001,length(vec2(dFdx(stripeUV.x),dFdy(stripeUV.x))));
        if(stripeBand>.5){
          float edge=abs(stripeUV.x-.5);
          float ink=clamp(.5+(.5-edge)/span,0.,1.)-max(0.,.5-(.5+edge)/span);
          if(ink<=.0)discard;
          gl_FragColor.a=ink;
        }
      #endif
    `)
  }
  return mat
}
function wall(images){
  const m=lam({map:tex(images.concrete,true)})
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      // On the ramp uv.y follows the height above the road, not sea level.
      vec2 st=vMapUv;
      float upright=1.-step(.6,abs(inverseTransformDirection(normalize(vNormal),viewMatrix).y));
      float wet=texture2D(map,st*vec2(4.13,.216)).g;
      float streak=smoothstep(.34,.7,wet);
      float foot=1.-smoothstep(.015,.44,st.y);
      float drip=1.-smoothstep(.01,.39,abs(st.y-1.15));
      float damp=upright*(foot*(.19+.32*streak)+.33*drip*streak+.11*streak);
      diffuseColor.rgb*=1.-vec3(.94,.98,1.)*damp;
    `)
  }
  return m
}
function yard(images){
  // Use the lower strip only. The top half of the showroom image is sky
  // and trees. Mirror the tile at joints and randomise the individual slabs.
  const image=images.courtfloor
  const map=tex(sheet(768,384,c=>c.drawImage(image,0,image.height*.55,image.width,image.height*.45,0,0,768,384)),true)
  map.wrapS=map.wrapT=T.MirroredRepeatWrapping
  const m=lam({map})
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 courtPos;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      courtPos=position.xz-vec2(690.,-374.);
    `)
    s.fragmentShader='varying vec2 courtPos;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 uv=courtPos/vec2(4.4,2.3);
      vec3 pour=texture2D(map,uv).rgb;
      float scuff=texture2D(map,courtPos.yx*vec2(.83,1.24)).r;
      vec2 g=(courtPos+vec2(1.62,.61))/vec2(3.2,3.5);
      vec2 ed=abs(fract(g+.5)-.5);
      vec2 seams=1.-smoothstep(vec2(.0018),vec2(.004)+fwidth(g),ed);
      float joint=max(seams.x,seams.y);
      float lip=min(5.-abs(courtPos.x),4.97-courtPos.y);
      float stains=1.-smoothstep(.0,.29+scuff*1.04,lip);
      float rut=1.-smoothstep(.06,.37,abs(abs(courtPos.x)-.81));
      vec2 local=abs((courtPos-vec2(-2.62,.97))/vec2(.74,.44));
      float repair=1.-smoothstep(.88,1.02,max(local.x,local.y)+.115*(scuff-.4));
      pour=mix(pour,texture2D(map,uv.yx*1.87).rgb*.73,repair);
      diffuseColor.rgb*=mix(pour,vec3(.32,.30,.27),.28)*(.99+.22*(scuff-.34)-.45*stains-.28*joint-.09*rut);
    `)
  }
  return m
}
function paving(images){
  const map=tile(images.paving,1,4,1,4)
  // Use metres for both surfaces, irrespective of the bend's tessellation.
  const mat=lam({map})
  mat.onBeforeCompile=s=>{
    const flag='flat varying float apronStone;\n'
    s.vertexShader=flag+'attribute float apron;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      apronStone=apron;
    `)
    // Integrate a 30 cm strip every four metres. A distant pixel can
    // cover multiple joints, so a distance to the nearest edge alone
    // would lose the inlays or break them into floating dashes.
    s.fragmentShader=flag+`
      float inlayLength(float x){
        return .30*floor(x*.25)+min(mod(x,4.),.30);
      }
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=vMapUv*4.;
      vec3 block=texture2D(map,p/vec2(1.74,1.91)).rgb;
      float sand=texture2D(map,p*.34+.51).g;
      diffuseColor.rgb*=(block*.82+vec3(.098,.094,.089))*(1.18+.28*sand);
      vec2 span=max(fwidth(p),vec2(.001));
      if(apronStone>.5){
        float z=p.y+2.15;
        float crossBand=(inlayLength(z+.5*span.y)-inlayLength(z-.5*span.y))/span.y;
        vec2 a=(vec2(0.,6.)-p.x)/span.x+.5;
        vec2 bands=clamp(a+.18/span.x,0.,1.)-clamp(a-.18/span.x,0.,1.);
        float stripe=clamp(bands.x+bands.y,0.,1.);
        vec3 stone=mix(vec3(1.),vec3(.79,.78,.75),smoothstep(5.82,6.18,p.x));
        stone=mix(stone,vec3(.54,.55,.58),clamp(crossBand,0.,1.));
        diffuseColor.rgb*=mix(stone,vec3(.47,.45,.44),stripe);
      }else if(vColor.r>vColor.b*2.35){
        float ridges=fract(p.x*10.81);
        float joint=abs(fract(p.y*2.704)-.5);
        float line=1.-smoothstep(.17,.27,abs(ridges-.5));
        float edge=smoothstep(.50,.73,ridges)-smoothstep(.73,.87,ridges);
        float near=1.-smoothstep(9.,27.,length(vViewPosition));
        diffuseColor.rgb*=1.18+near*((.59*line-.42*edge)*(1.-smoothstep(.37,.46,joint))-.43*step(.46,joint));
      }
    `)
  }
  return mat
}
export function groundMaterials(images,road){
  // Markings keep their opaque draw order, after the asphalt but before
  // contact shade and glass. Alpha in the target also carries wetness.
  const paint=lam({polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor})
  paint.defines={...paint.defines,STREET_STRIPES:1}
  paint.defaultAttributeValues={stripeAcross:[0,0]}
  const grate=new T.MeshStandardMaterial({map:tile(images.paving,3),metalness:.52,roughness:.62,
    vertexColors:true,side:T.DoubleSide})
  grate.bumpMap=grate.map;grate.bumpScale=.008
  const repair=lam({map:tex(images.city_repair,true,4)})
  repair.onBeforeCompile=s=>{
    s.uniforms.rainFilm=road.userData.rainFilm
    s.fragmentShader='uniform float rainFilm;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      #include <opaque_fragment>
      // A patch has a different aggregate but shares the same water film.
      gl_FragColor.a=1.-rainFilm*.52;
    `)
  }
  const contactMap=tex(sheet(512,256,c=>{
    c.scale(256/96,256/96)
    const penumbra=c.createRadialGradient(48,48,0,48,48,48)
    penumbra.addColorStop(0,'rgba(9,10,13,.94)')
    penumbra.addColorStop(.4,'rgba(9,10,13,.57)')
    penumbra.addColorStop(1,'rgba(9,10,13,0)')
    c.fillStyle=penumbra;c.fillRect(0,0,96,96)
    // Project the same photographed foliage that is used in the trees.
    // Tint just the alpha silhouettes, keeping gaps between the leaves.
    c.translate(96,0);c.beginPath();c.rect(0,0,96,96);c.clip()
    c.globalAlpha=.61;c.fillRect(0,0,96,96)
    const leaves=images.sprays
    if(!leaves)return
    const w=leaves.width/2,h=leaves.height/2
    for(let i=0;i<16;i++){
      const angle=i*2.39996,L=28+rand(i,7)*17,W=19+rand(i,4)*16
      c.save();c.translate(48,48);c.rotate(angle)
      c.globalAlpha=.68
      c.drawImage(leaves,i%2*w,i%3?0:h,w,h,-W/2,-L,W,L*.86)
      c.restore()
    }
    c.globalAlpha=1;c.globalCompositeOperation='source-in'
    c.fillStyle='#0c1823';c.fillRect(0,0,96,96)
  }))
  const contact=new T.MeshBasicMaterial({map:contactMap,vertexColors:true,side:T.DoubleSide,
    transparent:true,depthWrite:false,forceSinglePass:true})
  const crownLight=contact.userData.crownLight={value:1}
  contact.onBeforeCompile=s=>{
    s.uniforms.crownLight=crownLight
    s.vertexShader=s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv.x*=.5;')
    s.fragmentShader='uniform float crownLight;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      diffuseColor.a*=vColor.r*mix(1.,crownLight,step(.5,vMapUv.x));
    `)
  }
  return {contact,pave:wall(images),court:yard(images),pavers:paving(images),grate,repair,
    paint:coating(paint,road),streetInk:coating(paintStencils(),road)}
}
// Follow the longitudinal profile through a repair. A flat mesh on a banked
// or convex road would alternately float or disappear into the asphalt.
export function patch(b,r,s,x,w,l){
  const point=(u,v)=>{
    const p=r.pose(s+v,lateral(u))
    return [p.x,p.y+.003,p.z]
  }
  const lateral=u=>x+u*w
  const shade=rand(s,13)<.5?0xbabbbd:0x9b9b98
  const cut=rand(s,12)>.52
  const left=cut?[-.5,-.5,-.5,-.5]:[-.41,-.494,-.48,-.38]
  const right=cut?[.5,.5,.5,.5]:[.45,.5,.48,.406]
  for(let i=0;i<3;i++){
    const a=l*i/3,z=l*(i+1)/3
    b.quad('repair',point(left[i],a),point(right[i],a),point(right[i+1],z),point(left[i+1],z),shade,
      [0,a/3,w/3,a/3,w/3,z/3,0,z/3])
    if(!cut||r.kind==='highway')continue
    // A thin bitumen seal follows the saw cut on each side of the patch.
    const band=(u,v)=>{const p=point(u,v);p[1]+=.0015;return p}
    for(const h of [-.5,.5]){
      const d=.022/w
      b.quad('repair',band(h-d,a),band(h+d,a),band(h+d,z),band(h-d,z),0x686564,
        [0,a/3,.04,a/3,.04,z/3,0,z/3])
    }
  }
}
export function contact(b,p,w,d,height,strength=1){
  const at=(x,z)=>offset(p,x,height,z)
  const tint=new T.Color().setScalar(strength).getHex()
  b.quad('contact',at(-w,-d),at(w,-d),at(w,d),at(-w,d),tint)
}

// Split at the kerb so a shadow follows the road and the raised pavement.
// Use the contact pass, which is already culled from the small mirror feeds.
export function treeShadow(b,r,s,side){
  const dir=worldLight.sunDirW.value,yaw=r.pose(s).yaw
  const dx=Math.cos(yaw),dz=Math.sin(yaw)
  // Project the crown centre onto the two ground levels in this road's
  // local frame. Both halves of the same tree use an identical UV seam.
  const run=-(4.63+rand(s,3)*1.32)/dir.y
  const centre=.71+side*run*(dx*dir.x+dz*dir.z)
  const shift=run*(dz*dir.x-dx*dir.z)
  const radius=3.63+rand(s,side)*1.15
  const along=radius*(1.03+rand(s,22)*.33)
  const mirror=rand(s,13)<.5?-1:1
  const draw=(l,u,h)=>{
    l=Math.max(l,centre-radius)
    u=Math.min(u,centre+radius)
    if(u<=l)return
    const at=(d,x)=>{
      const t=s+shift+d
      const q=r.pose(t,side*(r.edge(t,side)+x))
      return [q.x,q.y+h,q.z]
    }
    const uv=x=>1.5+mirror*(x-centre)/radius*.494
    b.quad('contact',at(-along,l),at(-along,u),at(along,u),at(along,l),
      0xb0b0b0,[uv(l),0,uv(u),0,uv(u),1,uv(l),1])
  }
  draw(-r.width,0,.029)
  draw(0,3.54,.141)
}
