import {oppositeWindows} from './opposite-windows.js'

// The exterior has a continuous pressure hull. Trace the transmitted ray
// in deck metres behind the laminate without opening holes in that hull.
// At distance the unresolved seats use the same seat,
// coaming and window dimensions in cockpit-entry and a380-shell. Register
// the eye line to each exterior sill, independently of the walk camera.
export const deckOrigin=wide=>wide?[0,.17,-30.48]:[0,1.827,-30.62]

export function deckTransmission(wide,crew=false){
  const [,height,z]=deckOrigin(wide)
  return `
  ${crew?`uniform sampler2D crewImage;
  uniform mat4 crewMatrix;
  uniform vec3 crewEye;
  uniform float crewMix;`:''}
  uniform vec3 glassCabin;
  uniform vec2 legendOutput;
  varying vec3 paneSight,paneNormal;
  float padContour(vec2 p,vec2 size,float radius){
    vec2 q=abs(p)-size+radius;
    return length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
  }
  ${oppositeWindows(wide)}
  vec3 behindPane(vec3 look,float ct,float pixel,vec3 apronSpill){
    vec3 travel=normalize(paneSight);
    vec3 start=panePoint+.023*refract(travel,normalize(paneNormal),1./1.5)/ct;
    start-=vec3(0.,${height},${z});
    vec3 inv=(2.*step(vec3(0.),travel)-1.)/max(abs(travel),vec3(.0001));
    float width=clamp(pixel,.002,.094);
    vec3 trim=${wide?'vec3(.59,.72,.84)':'vec3(.94,.77,.621)'};
    vec3 sun=glassLight*vec3(.94,.968,1.);
    vec3 lamp=glassCabin.x*vec3(.27,.182,.095);
    vec3 bounce=glassCabin.y*vec3(.052,.022,.009)+glassCabin.z*vec3(.006,.015,.022);
    vec3 light=sun*.114+lamp+apronSpill;
    // A diagonal view can see daylight through the far side windows.
    // The narrow gap between the two appears behind the moving headrest.
    vec2 farSide=farWindow(start,travel,width);
    float aperture=farSide.x;
    float depth=farSide.y;
    vec3 across=inverseTransformDirection(-look,viewMatrix);
    vec3 exterior=glassScene(across);
    // Secondary light on the rear liner from the instrument units and
    // engraved legends. Trace it to the bulkhead instead of tinting an
    // entire pane. The dash shades the upper part of the partition.
    vec3 wall=start+travel*((-.67-start.z)*inv.z);
    float span=abs(wall.x);
    float lateral=1.-smoothstep(.91,1.54,span);
    float pool=1./(1.+1.9*dot(wall.xy-vec2(0.,.97),wall.xy-vec2(0.,.97)));
    float row=lateral*(1.-smoothstep(1.29,1.93,wall.y));
    vec3 engraving=vec3(.0088,.0052,.0027)*legendOutput.x;
    vec3 spill=(bounce*(.24+.3*pool)+engraving)*(.39+.61*row);
    vec3 rear=light*trim*.078+spill*trim;
    rear+=light*.13*(1.-smoothstep(.0,.21,abs(aperture-.109)));
    rear*=.62+.38*smoothstep(-.031,.025,aperture);
    rear=mix(rear,exterior*vec3(.38,.48,.50),1.-smoothstep(-width,width,aperture));
    // A secondary camera, such as a pavement reflection, has its own
    // projected frame. Never paste the main view into that reflection.
    float resolved=${crew?`crewMix*(1.-smoothstep(.35,.8,
      distance(crewEye,panePoint-paneSight-vec3(0.,${height},${z}))))`:'0.'};
    // Project both seatbacks at their own depth. The upholstered head
    // rests stand aft of the harness and the shoulder fairings.
    for(int j=0;j<2;j++){
      float t=(${wide?'-2.104':'-1.948'}+.139*float(j)-start.z)*inv.z;
      vec3 p=start+travel*t;
      vec2 local=vec2(abs(p.x)-${wide?'.823':'.846'},p.y);
      float seat=j==1?padContour(local-vec2(0.,1.43),vec2(.212,.117),.052):
                      padContour(local-vec2(0.,.927),vec2(.253,.414),.073);
      float dist=1.-smoothstep(-width,width,seat);
      float seam=1.-smoothstep(.001,.005+width,abs(seat+.024));
      float belt=(1.-smoothstep(.019,.026+width,abs(abs(local.x)-.18)))*float(j==0);
      vec3 wool=trim*(light+bounce)*(.58+.42*smoothstep(.81,1.54,local.y));
      wool*=1.-.29*seam-.63*belt;
      wool*=.59+.41*smoothstep(-.002,.051,-seat);
      if(t>0.&&t<depth)rear=mix(rear,wool,dist*(1.-resolved));
    }
    ${crew?`if(resolved>0.){
      // Sample through the inner interface after the laminate's lateral
      // shift. The transparent target contains premultiplied linear light.
      vec4 q=crewMatrix*vec4(start,1.);
      vec2 uv=.5+.5*q.xy/max(.001,q.w);
      if(q.w>0.&&max(abs(uv.x-.5),abs(uv.y-.5))<.5){
        vec4 crew=texture2D(crewImage,uv);
        rear=rear*(1.-resolved*crew.a)+crew.rgb*resolved;
      }
    }`:''}
    // The glare shield has a padded, swept lip and a demist slot
    // following the windscreen sill. The pedestal lies below this lip.
    float down=(1.182-start.y)*inv.y;
    vec3 panel=start+travel*down;
    float side=abs(panel.x);
    float aft=panel.z+2.788-.164*max(side-.48,0.);
    float fore=panel.z+3.88-.37*side*side;
    float hood=max(max(aft,-fore),side-1.35);
    float edge=1.-smoothstep(.012,.069+width,abs(aft+.044));
    float vent=(1.-smoothstep(.013,.018+width,abs(fore-.213)))*
      smoothstep(.039,.084,side)*(1.-smoothstep(.917,1.085,side));
    // The rolled edge catches more of the legends than the matt top.
    vec3 pad=(sun*.021+lamp*.082+bounce*.074+apronSpill*.092+
              engraving*(.24+.48*edge))*(.89-.68*vent+.48*edge);
    pad*=.4+.6*smoothstep(-.011,.17,fore);
    // In a steep downward view the centre pedestal and carpet receive
    // indirect instrument light, never a second reflection of the sky.
    if(travel.y<0.&&down>0.&&down<depth){
      float well=(.647-start.y)*inv.y;
      vec3 consolePoint=start+travel*well;
      float aisle=padContour(consolePoint.xz-vec2(0.,-2.618),vec2(.29,.45),.041);
      vec3 carpet=.036*light+.074*bounce+.18*engraving;
      vec3 centre=light*trim*(.19+.07*cos(61.*consolePoint.z))+bounce*.59+engraving*.72;
      vec3 bottom=mix(centre,carpet,smoothstep(-width,width,aisle));
      rear=mix(rear,bottom,smoothstep(.31,.71,-travel.y));
      rear=mix(rear,pad,1.-smoothstep(-width,width,hood));
    }
    float up=(2.04-start.y)*inv.y;
    if(up>0.&&up<depth&&travel.y>0.){
      vec3 roof=start+travel*up;
      float visor=padContour(roof.xz-vec2(0.,-2.04),vec2(.457,.928),.08);
      vec3 ceiling=.15*trim*light+vec3(.003,.0021,.0011)*legendOutput.y;
      rear=mix(.048*light+.08*bounce+vec3(.0055,.0032,.0017)*legendOutput.y,ceiling,smoothstep(-width,width,visor));
    }
    return mix(rear,(light+lamp*.08)*.105,.78*smoothstep(.019,.108,pixel));
  }`
}

// Only front panels carry the second V interval. Flush fixings and
// the twin-row centre rail on the 747 share the alloy with probes.
// Spacing is estimated from exterior photos.
export function windowRetainers(frame,wide){
  frame.customProgramCacheKey=()=>wide?'a380-retainer':'b748-retainer'
  frame.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 frameUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nframeUV=uv;')
    shader.fragmentShader='varying vec2 frameUV;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float frontGlass=step(1.99,frameUV.y);
        float centreRail=frontGlass*(1.-step(1.99,frameUV.x));
        vec2 st=frameUV-vec2(2.,0.)+2.*vec2(centreRail,-frontGlass);
        vec2 rim=min(st,1.-st);
        float band=min(rim.x,rim.y);
        float aa=max(.0004,.64*fwidth(band));
        float retainer=max(centreRail,step(1.99,frameUV.x));
        float border=1.-smoothstep(.003-aa,.006+aa,band);
        float edge=1.-smoothstep(.001,.002+aa,abs(band-${wide?'.020':'.038'}));
        float bead=1.-smoothstep(.0007,.0014+aa,abs(band-.0067));
        float detail=(1.-smoothstep(.004,.036,aa))*retainer;
        vec3 alloy=mix(vec3(.272,.269,.26),vec3(.51,.493,.462),edge);
        alloy*=1.-.51*border-.39*bead;
        vec2 extent=mix(${wide?'vec2(1.53,1.22)':'vec2(1.315,1.14)'},vec2(.124,1.23),centreRail);
        vec2 spacing=extent/${wide?'vec2(12.,8.)':'vec2(31.,24.)'};
        vec2 station=st*extent;
        vec2 boundary=rim*extent;
        vec2 along=mod(station,spacing)-.5*spacing;
        float railX=abs(station.x-.062);
        float across=${wide?'.019':'.021'};
        bool sideRow=boundary.x<boundary.y||centreRail>.5;
        vec2 hole=sideRow?vec2((boundary.x-across)*sign(.5-st.x),along.y):
                          vec2(along.x,(boundary.y-across)*sign(.5-st.y));
        if(centreRail>.5)hole.x=(railX-.018)*sign(st.x-.5);
        float gap=sideRow?boundary.y:boundary.x;
        vec2 metricAA=max(vec2(.0001),.61*fwidth(station));
        float feather=max(metricAA.x,metricAA.y);
        float resolved=frontGlass*(1.-smoothstep(.003,.012,feather));
        float reach=resolved*smoothstep(.029,.056,gap);
        ${wide?'':'reach*=centreRail>.5?1.:step(.063,st.x);'}
        float radius=${wide?'.011':'.0063'};
        float r=length(hole);
        float pit=1.-smoothstep(radius-feather,radius+feather,r);
        float lip=1.-smoothstep(.0006,.0014+feather,abs(r-radius));
        float socket=1.-smoothstep(.001,.0022+feather,r);
        float tool=clamp((.34*pit+.52*lip+.61*socket)*reach,0.,1.);
        float join=centreRail*(1.-smoothstep(.0004,.0014+metricAA.x,railX));
        alloy=mix(alloy,vec3(.34,.336,.32),centreRail);
        alloy*=1.-.64*join;
        float trim=max(detail,centreRail*(1.-smoothstep(.01,.048,feather)));
        diffuseColor.rgb=mix(diffuseColor.rgb,alloy,trim);
        diffuseColor.rgb*=1.-${wide?'.24':'.82'}*tool;`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.389+.23*border-.116*edge,trim);
        roughnessFactor=mix(roughnessFactor,.63,tool);`)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // The countersink follows the surface, including the opposite
        // pane's mirrored coordinates. Avoid normalizing a zero vector.
        vec3 ex=-dFdx(vViewPosition),ey=-dFdy(vViewPosition);
        vec2 sx=dFdx(station),sy=dFdy(station);
        vec3 tangentRim=(sy.y*ex-sx.y*ey)*hole.x+(sx.x*ey-sy.x*ex)*hole.y;
        float orient=sign(sx.x*sy.y-sy.x*sx.y);
        tangentRim*=orient*inversesqrt(max(dot(tangentRim,tangentRim),1.e-22));
        normal=normalize(normal-tangentRim*(.37*reach*lip));`)
  }
}
