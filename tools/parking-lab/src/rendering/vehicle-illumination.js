import * as T from 'three'
import {worldLight} from './world-light.js'
import {streetSunReceiver} from './street-sun.js'
import {cabinExposure,tunnelMix} from '../scenes/free/valley.js'
import {surfaceWater,finishWaterGLSL} from './vehicle-rain.js'
import {coverReflection} from './cover-reflection.js'
import {floorY} from '../scenes/free/network.js'

function uniforms(){
  return {coatLight:{value:new T.Vector2()},coatLamp:{value:new T.Vector3()},
    sunlight:{value:0},vehicleCloud:{value:0}}
}

// The bus and its driver can leave the personal car in a different
// lighting zone. Keep their exposure, location and probe independent.
export function journeyCoat(scene,layout,type){
  const body=uniforms(),deck=uniforms(),parked=new T.Vector3()
  const water=surfaceWater(layout)
  Object.assign(body,water.uniforms)
  body.doorFilm={value:new T.Vector3()}
  const local={day:1,info:null}
  deck.coatLight.value.set(0,cabinExposure(parked,local,floorY).y)
  let previous,streetLampLight,streetSun,sky
  const covers=[]
  // The fleet already indexed every fitting when the world was built.
  // Retain that query for this scene only, never traverse per frame.
  scene.traverse(o=>{
    if(o.userData.streetLampLight)streetLampLight=o.userData.streetLampLight
    if(o.userData.freeSun)streetSun=streetSunReceiver(o.userData.freeSun)
    if(o.userData.reflectedSky)sky=o.userData.reflectedSky
    for(const box of o.userData.reflectionCovers??[])covers.push({root:o,box})
  })
  const cover=coverReflection(covers,sky,type)
  return {body,deck,streetSun,cover,update(p,light,cloud,blades){
    const q=layout.session,own=q.bus?.personal?.pose
    if(own){
      // A new handover gets a new parked body, even if both vehicle
      // state objects were reused. Query the road only at handover.
      if(!previous||previous!==q.parkedBody)local.info=layout.net.nearest(own.x,own.z,own.y)
      previous=q.parkedBody
      local.day=q.day
      p=own
      light=cabinExposure(parked,local,p.y??0,cloud,worldLight.sunDirW.value)
    }else previous=null
    const air=q.air
    cover?.update(p)
    body.doorFilm.value.set(air?.opening||0,air?.beads||0,air?.condensation||0)
    water.update(p,own?local.info:q.info,blades)
    body.sunlight.value=light.x
    // Normalise the key by the fill. Only the diffuse component will
    // subsequently be multiplied by the fill, never the reflected scene.
    body.coatLight.value.set(Math.min(1,light.x/light.y),light.y)
    body.vehicleCloud.value=cloud*Math.min(1,light.x/.14)
    const lamp=body.coatLamp.value.set(0,0,0)
    if(q.day<.72){
      const strength=(.72-q.day)*(1-tunnelMix(own?local.info:q.info))
      if(strength>0)streetLampLight?.(p,lamp,strength)
    }
    return p
  }}
}

// Applied only to journey exteriors. Projectors, light guides, signals,
// reversing lights and registration plates keep the vehicle shader's
// independent exposure. The same mask includes rims and tyre sidewalls.
export function illuminateCoat(source){
  return 'uniform vec2 coatLight; uniform vec3 coatLamp;\n'+source
    .replace('float direct=max(dot(normalW,sDir),0.);',`$&
      bool passive=kind<3.5||(kind>5.5&&kind<7.5)||(kind>8.5&&kind<9.5)||kind>13.5;
      float solarVisibility=1.;
      #ifdef STREET_SUN
        if(passive&&coatLight.x>.001)solarVisibility=streetSunAt(p,.14);
      #endif
      if(passive)direct*=coatLight.x*solarVisibility;`)
    .replace('sunGlint*sunlight','sunGlint*sunlight*solarVisibility')
    .replace('L*=.79+.28*sunlight+.09*glass;',`
      if(passive){
        // Replace the directional lobe with softer overhead fill under
        // a roof. Preserve panel relief and the full sunlit response.
        if(kind<1.5)L*=1.+(1.-coatLight.x)*(.32+.19*max(up,0.));
        L*=1.07+.09*glass;
      }else $&`)
    .replace('float sunGlint=',`
      if(passive){
        paintBase*=coatLight.y;
        sunTint=mix(vec3(.847,.913,1.),sunTint,coatLight.x*solarVisibility);
      }
      $&`)
    .replace('c*=.40+.60*smoothstep',`
      if(passive&&coatLamp.y>.0001){
        float power=length(coatLamp);
        vec3 sourceDir=coatLamp/power;
        float diffuse=max(dot(normalW,sourceDir),0.);
        float glint=pow(max(dot(R,sourceDir),0.),kind<1.5?48.:96.);
        vec3 bounce=kind<1.5?.47*base+.026:kind<2.5?vec3(.009):.21*base;
        c+=vec3(1.,.715,.426)*power*(diffuse*bounce+glint*(.27+.42*gloss));
      }
      $&`)
}

// Apply only to the private vehicle, including its mirror copy. The
// exterior shader already approximates the interior along the view ray.
// At the open aperture suppress the near laminate, keeping that interior
// and the far pane. Never discard a fragment into the opaque car shell.
export function exteriorWindow(material){
  const varying='varying vec3 coatAxis;\n'
  material.vertexShader=varying+material.vertexShader.replace('local=position;',`$&
    coatAxis=abs(normal);`)
  material.fragmentShader=varying+'uniform vec3 doorFilm;\n'+finishWaterGLSL+material.fragmentShader
    .replace('vec3 env=reflectedLot(p,R,rough,probe(R,rough));',`
      #ifndef PANEL_TRIM
      // Keep polished shoulders distinct from the diffuse lower sills.
      // Vary the footprint of the existing environment sample only.
      float crownWet=smoothstep(.24,.94,up);
      float belt=smoothstep(.24,.65,pos.y);
      // A flat door reflects a much narrower slice of the street than
      // the tight return around a wheel arch. Soften only where a pixel
      // actually spans many directions on the rolling reflection cube.
      float daylight=smoothstep(.28,.86,coatLight.y)*(1.-max(0.,lotFrame.w));
      float bend=smoothstep(.026,.155,length(fwidth(R)));
      float polish=daylight*(1.-bend);
      if(kind<1.5){
        float buff=coatLight.x*(.13*belt+.17*crownWet);
        rough=rough*(1.-buff-.26*coatWater.x)+.031*(1.-belt);
        rough-=min(max(0.,rough-.018),polish*(.035+.027*belt));
      }else if(kind<2.5){
        rough*=1.-.28*coatLight.x-.21*coatWater.x;
        rough-=min(max(0.,rough-.009),.033*polish);
      }
      #endif
      $&`)
    .replace('gl_FragColor=vec4(c,1.);',`
      #ifndef PANEL_TRIM
      bool paneGlass=abs(kind-2.)<.25&&abs(pos.x)<.50&&pos.y>.54;
      if(paneGlass||kind<1.5){
        float doorFacing=coatAxis.x;
        bool side=paneGlass&&doorFacing>.64&&abs(pos.x)>.307&&pos.y>.558;
        // The imported panes have sloping posts. Follow the middle
        // of each mesh seam, leaving the Golf's fixed quarter intact.
        float h=pos.y-.70;
        float post=lampFamily==1.?.0412+.1056*h:lampFamily==2.?.0796+.0745*h:
          mix(.021,.044,clamp((pos.y-.64)/.306,0.,1.));
        float quarter=lampFamily==2.?-.1379+.096*h:-1.;
        bool driver=side&&pos.x<0.&&pos.z<post&&pos.z>quarter;
        float opening=driver?doorFilm.x:0.;
        float top=lampFamily==1.?.968:.946;
        float fall=(top-.58)*opening;
        float dist=top-pos.y-fall;
        float pixel=clamp(.6*fwidth(pos.y),.00045,.01);
        float pane=opening>.001?smoothstep(-pixel,pixel,dist):1.;
        vec3 laminate=c;
        if(paneGlass){
          // Retain the far pane and let the sky brighten the exposed rim.
          float rim=smoothstep(.60,.94,pos.y);
          laminate+=min(env,vec3(.8))*coatLight.x*(.012+.038*rim+.048*F);
          float paneCoat=daylight*(side?.138:.051)*(.6+.4*rim)*(1.-F5);
          laminate+=paneCoat*(env*vec3(.88,.96,1.)-c);
          float haze=doorFilm.z*smoothstep(.683,.947,pos.y);
          if(side)laminate=mix(laminate,vec3(.19,.228,.258)*coatLight.y,.39*haze);
        }else{
          float ledge=coatLight.x*belt*(.034+.084*F);
          laminate+=ledge*(min(env,vec3(.91))-.41*c);
          // The metallic basecoat falls away as the panel turns under
          // the belt. Trade that diffuse energy for the surroundings on
          // the clear outer coat, using the same reflected radiance.
          float flank=smoothstep(.46,.93,coatAxis.x);
          float facing=smoothstep(-.16,.27,up);
          float turn=flank*(1.-facing);
          float film=daylight*gloss*(.15+.30*flank+.106*belt)*(1.-F5);
          laminate*=1.-daylight*(.21*turn+.072*crownWet);
          laminate+=film*(min(env,vec3(1.17))-laminate);
          laminate*=1.-coatWater.x*(.066+.055*crownWet);
        }
        if(coatWater.x>.025&&pane>.001){
          bool flank=paneGlass?side:doorFacing>max(coatAxis.y,coatAxis.z);
          bool topPanel=coatAxis.y>.65&&(!paneGlass||pos.y>.946);
          bool front=pos.z<0.;
          float uphill=front?local.z:-local.z;
          // Rain follows the rising windshield, falling rear screen
          // and exposed crown. A sliding pane carries its own beads.
          vec2 uv=vec2(local.x,local.y);
          if(flank)uv=vec2(local.z,local.y+dimensions.y*fall)+(pos.x<0.?vec2(1.63,3.7):vec2(-2.9,1.2));
          else if(topPanel)uv.y=pos.y>.87?-local.z:uphill;
          else if(paneGlass)uv.y=!front&&lampFamily==2.?local.y:dot(vec2(local.y,uphill),vec2(.54,.84));
          if(!flank&&front&&pos.y<.87&&!paneGlass)uv.x+=.67;
          uv+=vec2(.711,-.193)*lampFamily;
          float wet=coatWater.x;
          if(driver&&coatWater.y>.5)wet=doorFilm.y;
          if(paneGlass&&!side&&front&&wipedGlass>.001)
            wet*=1.-.96*wipedGlass*sweptPane(local.xy);
          if(!paneGlass)wet*=smoothstep(.06,.29,pos.y)*(.65+.35*crownWet);
          float tilt=flank?.37*coatWater.w:clamp(pos.x*.32,-.15,.15);
          float vertical=topPanel?.12+.37*coatWater.w:1.;
          float px=length(fwidth(local))*.707;
          laminate=rainFinish(laminate,env,uv,wet,tilt,vertical,coatLight.y,px);
        }
        if(opening>.001){
          float edge=1.-smoothstep(.0006,.0013+pixel,abs(dist));
          vec3 inside=(base*vec3(1.54,1.38,1.33)+.003)*coatLight.y;
          c=mix(inside,laminate,pane)+vec3(.18,.29,.32)*edge*coatLight.y;
        }else c=laminate;
      }
      #endif
      $&`)
}
