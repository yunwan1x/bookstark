import {Vector4} from 'three'

// Measured on the stock meshes, as fractions of height, length and width.
// The last entry selects the actual mounting surface. Sedans shine through
// the lower glass, the Golf through the top of the rear screen. The other
// hatches carry the lens in the black trailing edge of their spoiler.
const mounts={
  su7:     [.799,.375,.108,2],
  m03:     [.735,.395,.114,2],
  b17:     [.793,.373,.083,2],
  et5:     [.741,.356,.102,2],
  golf:    [.862,.413,.097,2],
  qinplus: [.750,.333,.092,2],
  yuanplus:[.938,.451,.112,15],
  seagull: [.940,.467,.104,15],
  songplus:[.938,.451,.118,15],
  magotan: [.762,.349,.108,2],
  g28:     [.770,.354,.104,2],
  xtrail:  [.938,.451,.112,15]
}

// Normalized centres and half extents of the visible projector area,
// checked from ahead against the close and clustered shells.
// Position is a rendering fit, not photometry. The ET5's lower projector
// is well below its running-light guide.
const projectors={
  su7:     [.410,.466,.041,.033],golf:    [.345,.442,.044,.032],
  b17:     [.340,.434,.046,.036],m03:     [.425,.385,.033,.039],
  et5:     [.426,.345,.028,.028],qinplus: [.355,.402,.034,.026],
  yuanplus:[.345,.390,.032,.026],seagull: [.302,.402,.034,.027],
  songplus:[.340,.458,.032,.024],magotan: [.420,.434,.045,.034],
  g28:     [.385,.446,.042,.036],xtrail:  [.420,.446,.044,.033]
}

// Use the shell itself as the depth-tested lens. The shader runs after
// ambient exposure and before tone mapping, fog and the coverage fade.
const centreStop=`
    vec2 pixel=max(fwidth(pos.xy),vec2(.00015));
    bool spoiler=stopMount.w>10.;
    // Once the lip is smaller than a pixel, its footprint can land
    // wholly on the glass immediately below. Keep it on that same car.
    bool subpixel=spoiler&&brakeLamp>.5&&pixel.y>.025&&abs(kind-2.)<.25&&pos.y<stopMount.x;
    if((abs(kind-stopMount.w)<.25||subpixel)&&abs(pos.x)<.2&&eyeLocal.z>0.){
      // The spoiler bows downwards and forwards towards the corners.
      float bend=spoiler?pos.x*pos.x:0.;
      vec2 q=abs(vec2(pos.x,pos.y-stopMount.x+.234*bend));
      float depth=abs(pos.z-stopMount.y+.214*bend);
      if(depth<(subpixel?.077:spoiler?.004:.052)&&q.y<.06){
        float aim=smoothstep(.18,.78,normalize(eyeLocal).z);
        float tip=smoothstep(.84,1.04,q.x/stopMount.z);
        vec2 lens=vec2(stopMount.z,.0085-.004*tip);
        // Integrate a narrow strip over a pixel. A distant lamp stays
        // visible without turning into a red band across the glass.
        vec2 rim=lens+vec2(.005,.003);
        vec2 cover=min(clamp(.5+(rim-q)/pixel,0.,1.),2.*rim/pixel);
        float surround=cover.x*cover.y*aim;
        if(!subpixel)gl_FragColor.rgb*=1.-vec3(.28,.63,.58)*surround;
        if(brakeLamp>.5){
          vec2 mask=min(clamp(.5+(lens-q)/pixel,0.,1.),2.*lens/pixel);
          float distant=smoothstep(.025,.066,pixel.y);
          float fill=subpixel?distant*min(.22,.016/pixel.y)*(1.-smoothstep(.48,1.09,q.y/pixel.y)):mask.y;
          float power=mask.x*fill*aim*(1.+.84*distant);
          // Individual LED wells only resolve close up. Blend them into
          // the guide as soon as their spacing approaches one pixel.
          float resolved=1.-smoothstep(.003,.011,pixel.x);
          float row=1.-smoothstep(.08,.99,q.y/lens.y);
          float cells=.575+.425*cos(549.78*pos.x);
          vec3 diode=vec3(.314,.003,.002)+vec3(2.03,.081,.017)*row*cells;
          gl_FragColor.rgb+=power*mix(vec3(2.07,.023,.007),diode,resolved);
        }
      }
    }
`

export function installStopLamp(material,base){
  const mount=mounts[base.id]
  material.uniforms.trafficProjector={value:new Vector4(...(projectors[base.id]||[.357,.437,.046,.035]))}
  material.uniforms.stopMount={value:mount?new Vector4(...mount):new Vector4(0,0,0,-1)}
  // Keep the raw pedal signal available to the simulation. The same
  // occupied flag masks stale pedal data on near and instanced parked cars.
  material.fragmentShader='uniform vec4 stopMount;\n'+material.fragmentShader
    .replaceAll('signalState.y','brakeLamp')
    .replace('vec3 pos=local/dimensions;',`vec3 pos=local/dimensions;
      float brakeLamp=occupied>.5?signalState.y:0.;`)
    .replace('gl_FragColor.a=trafficMix;','gl_FragColor.a=trafficMix;'+centreStop)
}
