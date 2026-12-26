import {Int16BufferAttribute} from 'three'

// Pattern cut on the driver's own garment in its bind pose. Using body
// coordinates preserves the folds and avoids a second skin or any new
// maps. Only vertices belonging to the torso can carry reflective tape.
export function vestPattern(body,small){
  const {skinIndex:j,skinWeight:w}=body.geometry.attributes
  const cloth=body.skeleton.bones.map(b=>/^(hips|spine|chest|clavicle[RL])$/.test(b.name))
  const coords=new Int16Array(4*j.count)
  const scale=small?.938:1
  const buffer=new Int16BufferAttribute(coords,4,true)
  body.geometry.setAttribute('safetyCloth',buffer)
  return (i,p)=>{
    if(p.y<.79||p.y>1.56)return
    let v=0
    for(let k=0;k<4;k++)if(cloth[j.getComponent(i,k)])v+=w.getComponent(i,k)
    buffer.setXYZW(i,p.x/scale,(p.y/scale-.91)/.56,p.z/scale,v)
  }
}
export function vestFinish(shader){
  const varying='varying vec4 vest;\n'
  shader.vertexShader='attribute vec4 safetyCloth;\n'+varying+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nvest=safetyCloth;')
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float x=abs(vest.x), y=vest.y;
    float front=step(.0,vest.z);
    float collar=mix(.928+x*.88,.697+x*3.07,front);
    float edge=min(min(y,collar-y),min(vest.w-.54,1.036-y));
    if(edge>.0){
      float luminance=clamp(dot(diffuseColor.rgb,vec3(.26,.59,.15))*1.15+.22,.28,1.06);
      float shoulder=abs(x-.116-.027*(.79-y));
      float seam=front*(1.-smoothstep(.004,.009,x));
      vec3 fabric=vec3(.762,.968,.031);
      float band=min(abs(y-.201),abs(y-.411))*.56;
      if(y>.414)band=min(band,shoulder);
      float aa=clamp(fwidth(band),.001,.005);
      float tape=1.-smoothstep(.021-aa,.021+aa,band);
      vec3 dye=mix(fabric,vec3(.784,.858,.853),tape);
      float binding=max(seam,1.-smoothstep(.012,.019,edge));
      dye=mix(dye,vec3(.074,.125,.065),binding);
      diffuseColor.rgb=mix(diffuseColor.rgb,dye*luminance,smoothstep(.0,.007,edge));
    }
  `)
}
