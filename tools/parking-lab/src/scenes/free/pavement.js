import * as T from 'three'
import {tex,sheet,offset,rand} from '../city/geom.js'
import {tile} from '../outdoor/street-kit.js'
import {paintStencils} from './markings.js'

const lam=opts=>new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,...opts})
function coating(mat,road){
  mat.onBeforeCompile=s=>{
    s.uniforms.filmWear={value:road.userData.wear}
    s.vertexShader='varying vec2 stripePoint; varying vec2 stripeUV;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      stripePoint=position.xz;stripeUV=uv;
    `)
    s.fragmentShader='uniform sampler2D filmWear; varying vec2 stripePoint; varying vec2 stripeUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 pore=texture2D(filmWear,stripePoint*.29).rgb;
      vec3 tread=texture2D(filmWear,stripePoint*.058).rgb;
      float worn=smoothstep(.44,.79,tread.r*.68+pore.b*.52);
      float closeUp=1.-smoothstep(14.,52.,length(vViewPosition));
      float chip=smoothstep(.42,.75,pore.b+.29*tread.r);
      float grain=clamp((pore.g-.5)*.58+(tread.g-.5)*.32,-.24,.29);
      float border=1.-smoothstep(.0,.091,min(min(stripeUV.x,1.-stripeUV.x),min(stripeUV.y,1.-stripeUV.y)));
      float coloured=step(vColor.g*2.3,vColor.r);
      grain*=1.-.7*coloured;
      diffuseColor.rgb*=.969+grain-.18*worn-.48*closeUp*chip*border*(1.-.73*coloured);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.158,.082,.065),coloured*(.073+.12*worn+.20*chip));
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
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=vMapUv*4.;
      vec3 block=texture2D(map,p/vec2(1.74,1.91)).rgb;
      float sand=texture2D(map,p*.34+.51).g;
      diffuseColor.rgb*=(block*.82+vec3(.098,.094,.089))*(1.18+.28*sand);
      if(vColor.r>vColor.b*2.35){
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
  const paint=lam({polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1})
  const grate=new T.MeshStandardMaterial({map:tile(images.paving,3),metalness:.52,roughness:.62,
    vertexColors:true,side:T.DoubleSide})
  grate.bumpMap=grate.map;grate.bumpScale=.008
  const repair=lam({map:tex(images.city_repair,true,4)})
  const contactMap=tex(sheet(384,192,c=>{
    c.scale(2,2)
    const penumbra=c.createRadialGradient(48,48,0,48,48,48)
    penumbra.addColorStop(0,'rgba(9,10,13,.94)')
    penumbra.addColorStop(.4,'rgba(9,10,13,.57)')
    penumbra.addColorStop(1,'rgba(9,10,13,0)')
    c.fillStyle=penumbra;c.fillRect(0,0,96,96)
    // The second half of the atlas is a feathered crown shadow.
    c.translate(96,0)
    c.fillRect(0,0,96,96)
    c.globalAlpha=.81
    for(let i=0;i<342;i++){
      const a=rand(i,7)*Math.PI*2,d=Math.sqrt(rand(i,3))*37,r=1.05+rand(i,4)*5
      const x=48+d*Math.cos(a),y=48+d*Math.sin(a)
      const g=c.createRadialGradient(x,y,0,x,y,r)
      g.addColorStop(0,'#152023e8');g.addColorStop(.59,'#151c20b7');g.addColorStop(1,'#15212b00')
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
    }
  }))
  const contact=new T.MeshBasicMaterial({map:contactMap,vertexColors:true,side:T.DoubleSide,
    transparent:true,depthWrite:false,forceSinglePass:true})
  contact.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv.x*=.5;')
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','diffuseColor.a*=vColor.r;')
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
  for(let i=0;i<3;i++){
    const a=l*i/3,z=l*(i+1)/3,left=[-.41,-.494,-.48,-.38],right=[.45,.5,.48,.406]
    b.quad('repair',point(left[i],a),point(right[i],a),point(right[i+1],z),point(left[i+1],z),0xbabbbd,
      [0,a/3,w/3,a/3,w/3,z/3,0,z/3])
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
  const radius=3.27+rand(s,side)*1.43
  const along=radius*(.98+rand(s,22)*.36)
  const shade=0xe0e0e0
  const draw=(l,u,h)=>{
    const at=(d,x)=>{
      const q=r.pose(s+d,side*(r.edge(s+d,side)+x))
      return [q.x,q.y+h,q.z]
    }
    const uv=x=>1.5+(x-.31)/(radius*2)
    b.quad('contact',at(-along,l),at(-along,u),at(along,u),at(along,l),
      shade,[uv(l),0,uv(u),0,uv(u),1,uv(l),1])
  }
  draw(.31-radius,0,.029)
  draw(0,Math.min(3.54,.31+radius),.141)
}
