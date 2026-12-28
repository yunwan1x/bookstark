import * as T from 'three'
import {standingWater} from '../free/road-water.js'
import {photo,surfaceMap,relief} from '../highway/highway-texture.js'

// City wear is a linear three-channel texture: a wide aerial road scan,
// fine mottling and isolated broken aggregate. Use different metric scales
// for these layers and the original highway normal map.
export function asphalt(textures,journey=false){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
    map:photo(textures.motorway,8),roughnessMap:surfaceMap(textures.motorwaySurface),metalness:0})
  if(journey){
    mat.defines={...mat.defines,JOURNEY_TRACKS:1}
    mat.userData.rainFilm={value:0}
    mat.userData.storm={value:0}
  }
  const wearMap=surfaceMap(textures.city_wear)
  // The scan is a two metre square. Only the shoulder has trapped litter.
  // Preserve the neutral base colour in traffic lanes and in tunnels.
  const gutter=photo(textures.city_gutter,2)
  mat.userData.gutter=gutter
  mat.userData.wear=wearMap
  mat.addEventListener('dispose',()=>{wearMap.dispose();gutter.dispose()})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.cityWear={value:wearMap}
    shader.uniforms.kerbPhoto={value:gutter}
    shader.vertexShader='attribute vec2 roadSides; varying vec2 kerbMetres;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      kerbMetres=roadSides;
    `)
    shader.fragmentShader='uniform sampler2D kerbPhoto; varying vec2 kerbMetres;\n'+shader.fragmentShader
    if(journey){
      shader.uniforms.rainFilm=mat.userData.rainFilm
      shader.uniforms.storm=mat.userData.storm
      shader.vertexShader='attribute float level,roadRoof; varying float laneWidth,skyAccess;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        laneWidth=level;skyAccess=1.-roadRoof;
      `)
      shader.fragmentShader=standingWater+'\nuniform float rainFilm,storm; varying float laneWidth,skyAccess;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        gl_FragColor.a=1.-water;
      `)
    }
    shader.fragmentShader='uniform sampler2D cityWear;\n'+shader.fragmentShader
      .replace('void main() {',relief+'void main() {')
      .replace('#include <map_fragment>',`
        vec2 uv=vMapUv;
        // The original scan is narrower than a two-lane journey tile.
        // Register colour, roughness and normal at the aggregate scale,
        // independently of the survey used for water and tyre tracks.
        vec2 grainUV=uv;
        #ifdef JOURNEY_TRACKS
          grainUV=uv*1.66;
        #endif
        vec4 surface=texture2D(roughnessMap,grainUV);
        vec3 stone=texture2D(map,grainUV).rgb;
        #ifdef JOURNEY_TRACKS
          stone=mix(stone,min(stone,vec3(.123)),.57);
        #endif
        float cover=1.-smoothstep(16.,82.,abs(vViewPosition.z));
        vec2 sheet=uv*vec2(.207,.164);
        float tyre=texture2D(cityWear,sheet+vec2(.243,.16)).r-.5;
        vec3 pores=texture2D(cityWear,uv*vec2(1.06,1.24)+.29).rgb;
        vec2 scatter=texture2D(cityWear,vec2(-uv.y,uv.x)*.439+.61).gb;
        float wear=smoothstep(.21,.66,scatter.y+.44*tyre);
        float dirt=(pores.g-.5)*.49+(scatter.x-.5)*.54+tyre*.85;
        vec3 bitumen=mix(stone,vec3(.093,.096,.101),.34);
        bitumen*=vec3(.946,.945,.94)+dirt;
        bitumen*=mix(vec3(.83,.81,.79),vec3(1.),wear);
        #ifdef JOURNEY_TRACKS
          // Street UVs are surveyed from the centreline, in 6.2 m tiles.
          // World-projected junction aprons have zero lane width.
          vec2 m=uv*6.2;
          float width=abs(laneWidth);
          float centre=laneWidth<0.?0.:width*.5;
          float x=abs(m.x+.09*sin(m.y*.27)+.13*tyre);
          float across=min(abs(x-centre),abs(x-centre-width));
          float rubber=1.-smoothstep(.052,.36+.12*pores.g,abs(across-.804));
          float strip=1.-smoothstep(.26,1.38,abs(across-.803));
          float faded=clamp(.79+tyre*.83+(pores.b-.5)*.41,.18,1.08);
          float rut=(.169*rubber+.121*strip)*faded*cover*step(.5,width);
          float seal=smoothstep(.53,.78,scatter.y+.28*tyre)*cover;
          // A thin film follows wheel paths, irregular depressions and kerbs.
          float pool=smoothstep(.36,.74,scatter.x+.68*tyre+.14*pores.b);
          float water=rainFilm*skyAccess*clamp(.30+.55*pool+.23*rubber+.16*pores.g,.0,.94);
          float standing=0.;
          if(rainFilm>.0&&skyAccess>.99&&cover>.0){
            float grain=.84*(pores.g-.5)+.82*(scatter.y-.44)+.71*tyre;
            standing=standingWater(m,laneWidth,grain,storm)*cover;
            water=mix(water,.904+.094*rainFilm,standing);
          }
          // Parallel paving passes meet close to the lane division.
          // Interrupt the sealed joint in resurfaced stretches and fade
          // it before the seam could be narrower than a screen pixel.
          float jointDist=abs(abs(m.x)-width+.19+.025*tyre+.018*pores.g);
          float joint=(1.-smoothstep(.012,.041,jointDist))*step(3.5,width)*step(width,4.3);
          joint*=smoothstep(.28,.59,scatter.x+.23*tyre)*cover;
          bitumen*=1.-rut-.123*seal-.19*standing-.18*joint;
          bitumen*=1.+min(.04,.11*tyre)*cover;
          bitumen*=1.-water*vec3(.55,.49,.43);
          bitumen+=vec3(.014,.011,.007)*smoothstep(.65,.95,pores.b+tyre)*cover;
        #endif
        // A brushed concrete drainage course with intermittent bitumen
        // pointing. Both edges follow the surveyed road width into bays.
        float vergeDistance=min(kerbMetres.x,kerbMetres.y);
        float bounded=step(.5,kerbMetres.x+kerbMetres.y);
        float shoulder=bounded*cover*(1.-smoothstep(.27,.99,vergeDistance));
        float dampEdge=0.;
        if(shoulder>.001){
          #ifdef JOURNEY_TRACKS
            vec2 survey=uv*6.2;
          #else
            vec2 survey=uv*5.2;
          #endif
          vec3 litter=texture2D(kerbPhoto,survey*.5+.32*vec2(tyre,scatter.x)).rgb;
          float channel=.19+.04*(pores.g-.5)+.02*tyre;
          float cement=1.-smoothstep(channel-.018,channel+.018,vergeDistance);
          float gap=1.-smoothstep(.006,.031,abs(fract(survey.y*.63)-.5));
          float seam=1.-smoothstep(.012,.049,abs(vergeDistance-channel));
          float toe=1.-smoothstep(.0,.125,vergeDistance);
          dampEdge=clamp(.34+.62*scatter.y+.41*tyre,.09,.97)*shoulder;
          vec3 drain=mix(bitumen,vec3(.155,.148,.128)*(.51+pores.g),cement);
          float swept=smoothstep(.22,.72,scatter.x+.39*tyre);
          drain=mix(drain,litter*1.45,clamp(.14+swept*.81,0.,1.));
          drain*=max(.18,1.-.49*seam-.54*toe-.52*gap*cement-.19*dampEdge);
          bitumen=mix(bitumen,drain,shoulder);
          #ifdef JOURNEY_TRACKS
            water=mix(water,rainFilm*skyAccess*(.55+.32*swept),shoulder);
          #endif
        }
        diffuseColor.rgb*=bitumen*mix(1.,surface.a,cover*.41);
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(surface.b-.072*wear+.18*tyre,.59,.995);
        #ifdef JOURNEY_TRACKS
          roughnessFactor=clamp(roughnessFactor-.36*rut-.076*seal,.47,.995);
        #endif
        roughnessFactor=max(.42,roughnessFactor-.19*dampEdge);
        #ifdef JOURNEY_TRACKS
          roughnessFactor=mix(roughnessFactor,.235-.126*standing,water);
        #endif
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        float reliefDepth=.37*cover;
        #ifdef JOURNEY_TRACKS
          reliefDepth*=1.-.95*standing;
        #endif
        normal=reliefNormal(normal,grainUV,surface.rg,reliefDepth);
      `)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        reflectedLight.indirectSpecular*=.67;
        #ifdef JOURNEY_TRACKS
          reflectedLight.indirectSpecular*=1.-.64*water;
        #endif
      `)
  }
  return mat
}
