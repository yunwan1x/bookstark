import * as T from 'three'

// Insets keep sampling inside each panel when the mip chain is minified.
// Atlas coordinates run from the lower left of each photograph.
export const panelUV={
  shaft:[.008,.508,.491,.991],cab:[.506,.505,.994,.996],
  roof:[.006,.008,.493,.492],bridge:[.507,.009,.992,.492],
  cabin:[.004,.665,.997,.995],bus:[.004,.351,.996,.656],services:[.004,.005,.996,.34]
}
export function panel(area,u=0,v=0,r=1,t=1) {
  const [x,y,a,b]=panelUV[area]
  const l=x+u*(a-x),h=x+r*(a-x),lo=y+v*(b-y),hi=y+t*(b-y)
  return [l,lo,h,lo,h,hi,l,hi]
}

// The glazing reflects the environment probe. Attenuate transmitted light
// under the eaves, with separate blind and lighting values for each pane.
export function curtainWall(texture,dusk,station){
  const mat=new T.MeshStandardMaterial({map:texture,vertexColors:true,side:T.DoubleSide,
    roughness:.23,metalness:.23,envMapIntensity:.68,
    emissiveMap:texture,emissive:dusk?0xffd29a:0x9bb9c5,emissiveIntensity:dusk?.86:.078})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.litAtNight={value:+dusk}
    shader.uniforms.entrance={value:station+148}
    shader.vertexShader='varying vec3 location; varying float axis;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      location=position;
      axis=abs(normal.x);`)
    shader.fragmentShader='uniform float litAtNight,entrance; varying vec3 location; varying float axis;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(abs(abs(location.x)-331.)<.03&&abs(location.z+entrance)<1.96&&location.y<3.29)discard;
      // Project a ray through the facade to two interior planes. The glazing
      // stays fixed to the wall while ceiling lights and furniture slide behind.
      vec3 sight=location-cameraPosition;
      vec3 local=axis>.5?sight.zyx:sight;
      vec2 slope=local.xy/max(abs(local.z),.7);
      vec2 w=vec2(axis>.5?location.z:location.x,location.y);
      vec2 nearRow=w+slope*2.8;
      vec2 farRow=w+slope*8.6;
      float lit=litAtNight;
      float grazing=clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.);
      float glass=smoothstep(4.42,5.1,w.y)*(1.-smoothstep(.87,1.04,vMapUv.y));
      float bay=floor(w.x/19.5);
      float unit=fract(sin(bay*4.08+floor(w.y/6.5)*1.73)*421.28);
      float cells=fract(sin(floor(w.x/3.25)*14.3+floor(w.y/6.5)*.26)*320.73);
      float onDuty=smoothstep(.15,.34,unit);
      float thickness=clamp(length(fwidth(w)),.02,1.);
      float detail=1.-smoothstep(.25,1.,thickness);
      float floorY=mod(farRow.y+.7,6.5);
      float inner=mod(farRow.x,9.75);
      float pillars=1.-smoothstep(.19,.21+thickness,abs(inner-4.875));
      float boards=step(2.55,floorY)*step(floorY,3.7)*step(inner,3.4);
      float roofLamp=1.-smoothstep(.065,.09+thickness,abs(floorY-5.55));
      float led=roofLamp*step(.41,mod(farRow.x,4.875));
      float front=mod(nearRow.y+.7,6.5);
      float chair=step(.14,front)*step(front,1.03)*step(.14,mod(nearRow.x,.74));
      float rail=1.-smoothstep(.04,.065+thickness,abs(front-1.15));
      float tint=smoothstep(.15,.86,fract((bay+5.)*.371));
      vec3 lamp=mix(vec3(.53,.84,1.),vec3(1.,.663,.341),tint);
      vec3 hall=lamp*(.041+.22*lit)*(.24+.76*onDuty)*(.52+.48*smoothstep(.7,5.,floorY));
      hall+=lamp*(led*(.52+1.85*lit)+.1*pillars)*detail*(.33+.67*onDuty);
      hall=mix(hall,vec3(.018,.045,.065),boards*.87*detail);
      hall*=1.-.8*chair*detail;
      hall+=rail*vec3(.22,.28,.33)*detail;
      vec3 reflection=outgoingLight*mix(.73,1.13,cells);
      reflection+=vec3(.095,.16,.21)*grazing*grazing*(1.-.56*lit);
      vec3 combined=reflection*.77+hall*(.76-.51*grazing);
      outgoingLight=mix(outgoingLight*.82,combined,glass);
      outgoingLight*=mix(.7,1.,smoothstep(.0,6.,location.y));
      #include <opaque_fragment>`)
  }
  return mat
}

export function cladding(texture,roughness=.55,metalness=.13,glow=0) {
  return new T.MeshStandardMaterial({map:texture,vertexColors:true,roughness,metalness,
    side:T.DoubleSide,emissiveMap:glow?texture:null,emissive:0xffdcb1,emissiveIntensity:glow})
}
