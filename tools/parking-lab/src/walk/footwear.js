import * as T from 'three'

// Local coordinates on the original leather trainer, before skinning.
// Worn seams, a rubber toe cap, eyelets and alternating flat laces travel
// with the two toe joints. No additional texture or shoe draw call.
const shoeShader=`
  varying vec3 shoeP;
  float lineAt(float x,float w,float blur){return 1.-smoothstep(w-blur,w+blur,abs(x));}
  vec3 shoe(vec3 c){
    if(shoeP.y>.146||shoeP.z<-.059)return c;
    vec3 q=shoeP*1000.;
    float x=abs(q.x),y=q.y,z=q.z;
    float a=clamp(max(fwidth(q.x),fwidth(q.z))*.64,.42,4.);
    float vamp=smoothstep(32.,63.,z)*(1.-smoothstep(129.,141.,z));
    float margin=1.-smoothstep(124.,149.,y);
    float tongue=23.+.054*(119.-z);
    float sole=22.-.018*z+9.*smoothstep(155.,219.,z);
    float grain=sin(q.z*2.4)*cos(2.1*q.x);
    float perforation=length(mod(q.xz+vec2(3.*floor(q.z/5.),0.),vec2(6.,5.))-vec2(3.,2.5));
    float curve=z-193.+.016*x*x;
    float tip=(1.-smoothstep(31.,41.,x))*smoothstep(121.,149.,z);
    c*=.815+.029*grain;
    c*=1.-.28*tip*lineAt(perforation,.78,a);
    c*=1.-.46*lineAt(curve,1.,a)-.18*lineAt(curve-4.,.47,a);
    c*=1.-.26*vamp*lineAt(x-tongue,1.,a);
    c*=1.-.23*vamp*(1.-smoothstep(tongue-2.,tongue,x));
    float d=mod(z-2.,16.)-8.;
    float holes=length(vec2(x-19.,d));
    c*=1.-.62*vamp*lineAt(holes,3.9,a);
    c+=vec3(.135*vamp*lineAt(holes-3.44,.67,a));
    float over=mod(z+.388*q.x-10.,16.)-8.;
    float under=mod(z-.388*q.x-10.,16.)-8.;
    float lace=min(abs(over),abs(under));
    float top=vamp*(1.-smoothstep(18.,22.,x));
    c*=1.-top*.58*lineAt(lace,4.5,a);
    vec3 weave=vec3(.78,.8,.81)*(.94+.05*grain);
    c=mix(c,weave*.79,top*lineAt(under,2.83,a));
    c=mix(c,weave,top*lineAt(over,2.95,a));
    c*=1.-.49*smoothstep(39.,44.,x)*lineAt(x+q.y*.37-69.,1.31,a);
    c=mix(vec3(.36,.40,.429),c,smoothstep(sole-3.,sole+1.,y));
    c*=1.-.49*lineAt(y-sole,1.,a);
    c*=.54+.46*smoothstep(7.,31.,y);
    return c*(.93+.07*margin);
  }
`

export function shoeCoordinates(body,short){
  const a=new T.BufferAttribute(new Int16Array(body.geometry.attributes.position.count*3),3,true)
  body.geometry.setAttribute('trainer',a)
  return (i,{x,y,z})=>{
    const f=z+(short?.048:.059)
    const v=Math.abs(x)-(short?.089:.123)-(short?-.035:.207)*f
    a.setXYZ(i,v,Math.min(y,1),f*(short?1.083:1))
  }
}
export function trainerFinish(shader){
  shader.vertexShader='attribute vec3 trainer; varying vec3 shoeP;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nshoeP=trainer;')
  shader.fragmentShader=shoeShader+shader.fragmentShader.replace('#include <map_fragment>',
    '#include <map_fragment>\ndiffuseColor.rgb=shoe(diffuseColor.rgb);')
}
