import * as T from 'three'

// Only for an orthographic view from below a flat, opaque roof. Every
// panel sees the same ground hemisphere. Keep the real geometry, material
// tint and UVs, but integrate the broad lighting lobes once per capture.
export function roofFinish(material,make){
  let projected
  material.addEventListener('dispose',()=>projected?.dispose())
  material.userData.underside=(ground,environment)=>{
    if(!projected){
      const {maps,declare,tone}=make()
      const varying='varying vec3 point; flat varying vec3 pigment; flat varying float finishId;\n'
      projected=new T.ShaderMaterial({
        side:material.side,vertexColors:true,
        uniforms:{...maps,fill:{value:new T.Color()},gloss:{value:new T.Color()}},
        vertexShader:varying+`
          attribute float level;
          void main(){
            point=position;
            pigment=color;
            finishId=level;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader:varying+declare+`
          uniform vec3 fill,gloss;
          void main(){
            vec4 diffuseColor=vec4(pigment,1.);
            ${tone}
            gl_FragColor=vec4(diffuseColor.rgb*fill+gloss,1.);
          }`
      })
    }
    const {fill,gloss}=projected.uniforms,m=material.metalness
    // Diffuse and nadir radiance approximated from makeOutdoorPMREM.
    // Metals tint the reflected light. Dielectrics keep a neutral F0.
    fill.value.setRGB(.276,.29,.296).multiplyScalar(environment).add(ground)
    gloss.value.setRGB(.24,.25,.25).multiplyScalar(environment)
    fill.value.lerp(gloss.value,m).multiply(material.color)
    gloss.value.multiplyScalar(.036*(1-m))
    return projected
  }
}
