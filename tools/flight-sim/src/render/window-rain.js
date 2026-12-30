import * as T from 'three'

// Both decks share the same water film. Scale each runback distance before
// wrapping it. Each fast/slow field wraps at 16 m (256 cells), independent
// of the original 32 m flow used by the smaller drops and the windshield.
export function windowRain(){
  const load=new T.Vector4(),flow=new T.Vector4(),tracks=new T.Vector4()
  const outside={value:null},size=new T.Vector2(),buffer=new T.Vector2()
  let enabled=false
  function release(){
    outside.value?.dispose()
    outside.value=null
    size.set(0,0)
  }
  return {
    uniforms:{paneLoad:{value:load},paneFlow:{value:flow},paneTracks:{value:tracks},paneOutside:outside,paneSize:{value:size}},
    refraction(active){
      enabled=active
      if(!enabled)release()
    },
    // Copy the opaque scene and atmospheric veil once, immediately before
    // drawing the main-deck glass. Do not render a second view of the scene.
    capture(renderer){
      if(!enabled||Math.max(load.x,load.y)<.001||renderer.getRenderTarget()){
        size.set(0,0)
        return
      }
      const {x,y}=renderer.getDrawingBufferSize(buffer)
      // Bound the transient colour attachment even on high-DPI monitors.
      if(!x||!y||x*y>4194304){release();return}
      if(outside.value?.image.width!==x||outside.value.image.height!==y){
        release()
        const colour=outside.value=new T.FramebufferTexture(x,y)
        colour.magFilter=colour.minFilter=T.LinearFilter
      }
      renderer.copyFramebufferToTexture(outside.value)
      size.set(x,y)
    },
    release,
    sync(film){
      if(!film){
        load.set(0,0,0,0)
        flow.set(0,0,0,0)
        tracks.set(0,0,0,0)
        release()
        return
      }
      load.set(film.left,film.right,film.feedL%32/32,film.feedR%32/32)
      flow.set(film.z%32,film.y%32,film.vz,film.vy)
      // Approximate the greater resistance of the smaller moving beads.
      // Only the integrated physical travel advances these patterns.
      tracks.set(.625*film.z%16,.625*film.y%16,1.125*film.z%16,1.125*film.y%16)
    }
  }
}

// Stay on the existing transparent laminate pass. Small beads pin to
// the pane. Heavier drops travel in local metres, leaving a thin wake.
export const paneRain=`
  uniform vec4 paneLoad;
  uniform vec4 paneFlow;
  uniform sampler2D paneOutside;
  uniform vec2 paneSize;
  vec3 paneSeed(vec2 cell){
    vec2 index=mod(cell,256.);
    vec3 seed=fract(vec3(index,index.x+index.y)*vec3(.12821,.16381,.18917));
    return fract((seed.yzx*13.79+seed.zxy*3.17)*(seed+.314));
  }
  vec4 paneLens(vec2 grid,vec2 direction,float spread,float load,float pixel,float supply,
                float cohort,vec2 travel,out float radius){
    vec3 seed=paneSeed(floor(grid));
    vec2 delta=fract(grid)-.5-(seed.xy-.5)*(.75-.39*spread);
    radius=mix(.036,.112,seed.z*seed.z)*mix(1.,.45,spread);
    if(cohort!=0.){
      // Split one population by size. The two fields start at the same
      // cell positions, so no extra drops are created at rest.
      if((seed.z<.69)!=(cohort<0.))return vec4(0.);
      // Contact-line resistance varies along the path of each drop. The
      // maximum slope is .032 * 2pi * 3 < 1, so a drop cannot reverse
      // against the driving flow. Whole cycles survive a cell wrap.
      float rate=floor(1.+3.*seed.x);
      delta-=.032*sin(6.2831853*(seed.yx+rate*fract(travel)));
    }
    float coverage=smoothstep(0.,.21,load-.78*fract(dot(seed,vec3(7.3,2.1,5.6))));
    if(spread==0.){
      // Only incident rain replenishes attached beads. Integer cycles
      // keep this continuous across the wrapped supply coordinate.
      float age=fract(supply*floor(3.+7.*seed.z)+seed.x);
      coverage*=smoothstep(.0,.036,age)*(1.-smoothstep(.8,1.,age));
      radius*=.59+.41*smoothstep(.0,.67,age);
    }
    float axial=dot(delta,direction);
    float lateral=dot(delta,vec2(-direction.y,direction.x));
    float reach=spread*mix(.108,.276,seed.x);
    float behind=clamp(-axial/max(.001,reach),0.,1.);
    float trail=spread*(1.-smoothstep(.43,1.,behind))*step(axial,0.);
    float wake=1.-smoothstep(.003,.013+pixel,abs(lateral+.012*behind*(seed.z-.5)));
    float stretch=1.+spread*(.36+1.29*seed.x);
    vec2 shape=(delta-direction*axial*(1.-1./stretch))/radius;
    // A small tail forms where the contact line sticks. Vary the local
    // curvature between cells without making the shape flicker in time.
    float tip=clamp(-axial/(radius*stretch),0.,1.);
    shape+=(shape-direction*dot(direction,shape))*tip*tip*spread*(.41+.67*seed.z);
    shape.x+=.18*(seed.x-.5)*shape.y;
    float r=length(shape);
    float aa=clamp(pixel/radius,.13,1.);
    float edge=1.-smoothstep(.91-.55*aa,.91+.55*aa,r);
    float opacity=max(edge,.29*trail*wake);
    // The lower meniscus catches the sky. The top edge and wake remain
    // darker, with a small blurred highlight from the interior light strip.
    float arc=smoothstep(.07,.76,-shape.y-.36*shape.x);
    float glint=1.-smoothstep(.06,.38+.34*aa,length(shape-vec2(.24,.45)));
    float lit=clamp(edge*(arc+.94*glint)+.29*trail*wake,0.,1.);
    float resolved=min(1.,1.5*radius/max(.001,pixel));
    return vec4(opacity*coverage*resolved,lit,shape);
  }
  vec2 paneDrops(vec2 grid,vec2 direction,float spread,float load,float pixel,float supply){
    float radius;
    return paneLens(grid,direction,spread,load,pixel,supply,0.,vec2(0.),radius).xy;
  }

  // Only the mapped MeshBasicMaterial of cabinWindows uses the laminate.
  // The exterior windshield keeps the standard PBR lighting pipeline.
  #if defined(USE_MAP) && !defined(STANDARD)
  uniform vec4 paneTracks;
  vec3 paneDisplay(vec3 colour){
    #ifdef TONE_MAPPING
      return toneMapping(colour);
    #else
      return colour;
    #endif
  }
  // Apply the active tone curve to the glass and the glint separately.
  // Captured pixels have already passed through that curve once. Leave
  // the normal output colour-space conversion to the material.
  #undef TONE_MAPPING
  vec4 wetPane(vec4 glass,vec3 point,vec3 ray,vec3 normal,float level,float lamp,float distanceToPane,
               vec2 aperture,float rim){
    glass.rgb=paneDisplay(glass.rgb);
    float load=point.x<0.?paneLoad.x:paneLoad.y;
    if(load<.001||distanceToPane>2.05)return glass;
    // Trace from the scratch pane to the outer surface. Offset the patterns
    // of the four sides while keeping each patch fixed to the airframe.
    vec2 m=point.zy-ray.zy*(.024/max(.36,abs(dot(ray,normal))));
    m+=vec2(sign(point.x)*.917,step(.22,abs(normal.y))*1.113);
    vec2 stepX=dFdx(m),stepY=dFdy(m);
    float pixel=max(length(stepX),length(stepY));
    float speed=length(paneFlow.zw);
    vec2 direction=speed>.0001?paneFlow.zw/speed:vec2(0.,-1.);
    float shear=smoothstep(.015,.195,speed);
    float supply=point.x<0.?paneLoad.z:paneLoad.w;
    float pinR,slowR,beadR,runR;
    vec4 pin=paneLens(m*109.,direction,0.,load,pixel*109.,supply,0.,vec2(0.),pinR);
    vec4 slow=paneLens((m-.5*paneFlow.xy)*48.,direction,.12+.43*shear,load,pixel*48.,0.,0.,vec2(0.),slowR);
    vec4 bead=paneLens((m-paneTracks.xy)*16.,direction,.6+.4*shear,load,pixel*16.,0.,-1.,paneTracks.xy*16.,beadR);
    vec4 run=paneLens((m-paneTracks.zw)*16.,direction,.6+.4*shear,load,pixel*16.,0.,1.,paneTracks.zw*16.,runR);
    pin.x*=.73*(1.-smoothstep(.0007,.0025,pixel));
    vec4 drop=pin;
    float radius=pinR/109.;
    if(slow.x>drop.x){drop=slow;radius=slowR/48.;}
    if(bead.x>drop.x){drop=bead;radius=beadR/16.;}
    if(run.x>drop.x){drop=run;radius=runR/16.;}
    float mask=drop.x*(.36+.08*level)*(1.-smoothstep(.9,2.05,distanceToPane));
    vec2 dw;
    mat2 basis;
    float clearance,footprint;
    if(paneSize.x>0.){
      // The shared rounded cut-out uses Euclidean distance in this metric.
      // Compute perspective-correct pixel steps before diverging on coverage.
      vec2 q=aperture*vec2(.99,1.51);
      float w=gl_FragCoord.w;
      dw=vec2(dFdx(w),dFdy(w))/w;
      basis=mat2(dFdx(q*w)/w-q*dw.x,dFdy(q*w)/w-q*dw.y);
      footprint=max(.000001,length(basis[0])+length(basis[1]));
      clearance=max(0.,-rim-1.5*footprint);
      mask*=1.62*smoothstep(0.,footprint,clearance);
    }
    if(mask<=0.)return glass;
    vec3 gleam=mix(vec3(.32,.49,.71),vec3(.96,.84,.61),.6*level);
    vec3 water=paneDisplay(mix(vec3(.012,.019,.032),gleam*(.39+.37*level+.34*lamp),drop.y));
    if(paneSize.x>0.){
      // Project local curvature through each side's actual orientation.
      // Resolve small beads over fewer pixels than a large running drop.
      vec2 slope=drop.zw;
      vec2 bend=vec2(dot(stepX,slope),dot(stepY,slope))/max(pixel,.000001);
      float edge=smoothstep(.29,1.,length(slope));
      float reach=min((1.8+1.06*edge)*radius/max(pixel,.000001),.033*min(paneSize.x,paneSize.y));
      vec2 pos=gl_FragCoord.xy;
      vec2 stepPx=clamp(-bend*(reach/max(1.,length(bend))),.5-pos,paneSize-.5-pos);
      // Bound the entire sample segment to the inside of the aperture,
      // including perspective foreshortening and the bilinear footprint.
      float span=length(basis*stepPx)+clearance*abs(dot(dw,stepPx));
      stepPx*=min(1.,clearance/max(.000001,span));
      vec3 outside=sRGBTransferEOTF(texture2D(paneOutside,(pos+stepPx)/paneSize)).rgb;
      vec3 inner=sRGBTransferEOTF(texture2D(paneOutside,(pos+.72*stepPx)/paneSize)).rgb;
      float reflection=.025+.22*edge*edge+.10*drop.y;
      water=mix(mix(outside,inner,.32),water,reflection);
    }
    float alpha=mask+glass.a*(1.-mask);
    return vec4(mix(glass.rgb,water,mask/max(.0001,alpha)),alpha);
  }
  // p and rim are the exact aperture and signed distance already computed
  // by cabinWindows, including the sloped upper deck and nose panels.
  #define wetLaminate(c,m,r,n,l,s,d) wetPane(c,m,r,n,l,s,d,p,rim)
  #endif
`
