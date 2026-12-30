import * as T from 'three'
import {rad} from '../sim/regions.js'
import {earthRadius,localToGeo} from '../sim/globe.js'
import {mercatorOrigin,wrapped,earthGrid,paintTiles,terrainBed,canUpdateTerrain} from './earth-grid.js'
import {openTiles} from './geo-tiles.js'
import {canvas} from './terrain.js'
import {earthWeather,distantClouds,groundShadow,farBase} from './earth-weather.js'

// Rotate east, up and south into the Earth-centred frame.
function basis({lat,lon}){
  const u=lon*rad,v=lat*rad
  const c=Math.cos(u),s=Math.sin(u),a=Math.cos(v),b=Math.sin(v)
  return new T.Matrix4().makeBasis(new T.Vector3(-s,c,0),new T.Vector3(a*c,a*s,b),new T.Vector3(b*c,b*s,-a))
}
function sheet(resolution){
  const map=new T.CanvasTexture(canvas(resolution,resolution))
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

export async function earth(scene,a,night,sunset,software,materials,light,weatherMap){
  const tiles=await openTiles(a.launch?.onlineTerrain===true)
  const overview=sheet(software?1024:1536),detail=sheet(software?1024:1536)
  // Borrow the sky's sheet. The weather renderer owns its lifetime.
  const weather=earthWeather(weatherMap,light,sunset)
  // Keep sunlight in the geographic east/up/south frame of the mesh.
  const daylight=light.clone().applyAxisAngle(new T.Vector3(0,1,0),-a.region.bearing*rad).normalize()
  const uniforms={...weather.uniforms,origin:{value:new T.Vector3()},
    daylight:{value:daylight},vegetation:{value:materials.forest},streets:{value:materials.streets},
    overview:{value:overview},detail:{value:detail},
    ranges:{value:new T.Vector2()},haze:{value:scene.fog.color},density:{value:0},
    time:{value:0},dark:{value:+night}}
  const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute float height;
      uniform mat4 cloudChart;
      varying vec2 weatherXZ;
      varying vec2 metres;
      varying vec3 face,relative;
      varying float relief;
      void main(){
        metres=uv;
        weatherXZ=(cloudChart*vec4(position,1.)).xz;
        relief=height;
        face=normal;
        vec4 p=modelViewMatrix*vec4(position,1.);
        relative=p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 metres;
      varying vec3 face,relative;
      varying float relief;
      uniform sampler2D overview,detail;
      uniform vec3 haze,daylight;
      uniform vec2 ranges;
      uniform float density,time,dark;
      varying vec2 weatherXZ;
      uniform sampler2D streets,vegetation;
      uniform vec3 origin;
      vec2 earthUV(vec2 m){return origin.xy+m*origin.z;}
      ${night?'uniform sampler2D weather;uniform float dusk;':groundShadow(sunset,software)}
      float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
      void main(){
        vec2 uv=metres/(2.*ranges.x)+.5;
        vec2 fine=metres/(2.*ranges.y)+.5;
        vec2 d=abs(fine-.5);
        vec3 rgb=mix(texture2D(detail,fine).rgb,texture2D(overview,uv).rgb,smoothstep(.345,.495,max(d.x,d.y)));
        vec2 geo=earthUV(metres);
        vec3 terrain=texture2D(weather,geo*20.).rgb;
        vec3 roughness=texture2D(weather,geo*3.).rgb;
        float slope=dot(normalize(face),daylight);
        float shore=smoothstep(-.004,.015,rgb.b-rgb.r);
        float water=(1.-smoothstep(.8,9.,relief+(terrain.r-.5)*14.))*max(shore,1.-smoothstep(.0,.035,rgb.g));
        float shade=.57+.79*max(0.,slope);
        vec3 land=rgb*shade*vec3(1.02,1.14,1.07);
        float textureLight=dot(rgb,vec3(.3,.54,.16));
        float town=smoothstep(.075,.199,textureLight+roughness.r*.11-.055)*(1.-smoothstep(60.,380.,relief));
        vec2 valley=geo*16.+.112*roughness.rr;
        vec3 canopy=texture2D(vegetation,valley).rgb;
        vec3 city=texture2D(streets,geo*32.).rgb;
        vec3 surface=mix(canopy,city,town);
        float detailShade=dot(surface,vec3(.28,.60,.12));
        float ridge=.42*(roughness.g-.5)+.4*(terrain.g-.5)+.35*(terrain.b-.5);
        float highland=smoothstep(58.,380.,relief);
        land=land*(.72+1.34*detailShade+ridge*(.69+highland))+.125*surface;
        land=mix(land,land*vec3(.64,.82,.76),highland*.35);
        float swell=sin(geo.x*(267.*6.2831853)+sin(geo.y*(89.*6.2831853)+time*.16)*6.+time*.23);
        vec3 sea=vec3(.011,.07,.119)*(.71+min(1.,textureLight*7.)+.035*swell);
        float wave=texture2D(weather,geo*184.+vec2(time*.0042,0.)).a;
        sea*=.82+.21*wave+.35*(roughness.r-.4)+.2*terrain.r;
        sea+=vec3(.004,.009,.012)*smoothstep(.57,.81,wave);
        vec3 color=mix(land,mix(rgb,sea,.83),water);
        ${night?'':`float filterWidth=max(length(dFdx(weatherXZ)),length(dFdy(weatherXZ)));
        color*=shadowThrough(weatherXZ,relief,filterWidth);`}
        color*=mix(vec3(1.),vec3(.84,.60,.49),dusk);
        float lights=step(.82,hash(floor(fract(geo)*564.)))*smoothstep(.1,.35,textureLight)*(1.-water);
        color=mix(color,color*vec3(.055,.081,.175)+vec3(.55,.27,.08)*lights,dark);
        float t=length(relative)*density;
        gl_FragColor=vec4(mix(color,haze,1.-exp(-t*t)),1.);
        #include <colorspace_fragment>
      }`})
  const ground=new T.Mesh(new T.BufferGeometry(),material)
  ground.name='Spherical terrain'
  ground.matrixAutoUpdate=false
  ground.frustumCulled=false
  ground.renderOrder=-12
  scene.add(ground)
  const clouds=night?null:distantClouds(scene,uniforms)
  const far=410000
  const spin=new T.Matrix4(),rotation=new T.Matrix4(),up=new T.Vector3(0,1,0)
  const offset=new T.Vector3(),local=new T.Vector3()
  let center,anchor,near,prev,revision=-1,last=-Infinity
  let terrain=tiles.snapshot(),inspection=null,grid
  function needsRefresh(){
    return ground.visible&&performance.now()-last>550&&tiles.status().revision!==revision
  }
  function move(fix,x,s,region){
    spin.makeRotationY(region.bearing*rad).multiply(basis(fix).transpose())
    rotation.multiplyMatrices(spin,anchor)
    offset.copy(up).applyMatrix4(rotation).sub(up).multiplyScalar(earthRadius)
    offset.add(local.set(x,-region.elevation,-s))
    ground.matrix.copy(rotation).setPosition(offset)
    ground.matrixWorldNeedsUpdate=true
  }
  function draw(camera,observer,atField,frame){
    const x=observer?observer.x:atField?0:a.x,s=observer?observer.s:atField?0:a.s
    const fix=observer||atField?localToGeo(a.region,x,s):a.route
    const alt=Math.max(0,camera.position.y+a.region.elevation)
    ground.visible=Math.hypot(x,s)>5400||alt>380
    if(clouds)clouds.visible=false
    if(!ground.visible)return
    tiles.update(fix.lat,fix.lon,alt,observer?.heading??(a.region.bearing+a.yaw/rad+360)%360)
    const state=tiles.status()
    const desired=alt>4800?54500:alt>2100?32500:15400
    const p=mercatorOrigin(fix.lat,fix.lon)
    const replace=!center||!!inspection!==!!observer||prev!==a.region||desired!==near||
      Math.hypot(wrapped(p.u-center.u),p.v-center.v)*center.scale>desired*.24
    const now=performance.now()
    // Never load a new peak through the airframe during a low pass.
    // Moving the inspection camera must never replace the paused aircraft's
    // collision data with an unrelated area's high-resolution tiles.
    const publish=state.demRevision!==(observer?inspection:terrain)?.revision&&
      (replace||now-last>550)&&(observer||canUpdateTerrain(a,terrain,tiles))
    if(replace||publish||state.revision!==revision&&now-last>550){
      if(replace){
        center=p
        prev=a.region
        near=desired
        anchor=basis(center)
      }
      if(replace||publish){
        if(observer){
          if(publish)inspection=tiles.snapshot()
        }else{
          inspection=null
          if(publish)terrain=tiles.snapshot()
        }
        const field=mercatorOrigin(a.region.lat,a.region.lon)
        const airport={x:wrapped(field.u-center.u)*center.scale,z:(field.v-center.v)*center.scale}
        const geo=ground.geometry
        grid=earthGrid(center,far,near*.31,software?116:180,inspection||terrain,airport,grid)
        if(!geo.index){
          const buffer=(array,size)=>new T.BufferAttribute(array,size).setUsage(T.DynamicDrawUsage)
          geo.setAttribute('position',buffer(grid.positions,3))
          geo.setAttribute('uv',buffer(grid.uv,2))
          geo.setAttribute('height',buffer(grid.height,1))
          geo.setIndex(new T.BufferAttribute(grid.indices,1))
          if(clouds){clouds.geometry.dispose();clouds.geometry=geo}
        }else{
          geo.attributes.position.needsUpdate=true
          geo.attributes.height.needsUpdate=true
          if(replace)geo.attributes.uv.needsUpdate=true
          geo.boundingSphere=null
        }
        geo.computeVertexNormals()
      }
      for(const [map,radius] of [[overview,far],[detail,near]]){
        paintTiles(map.image,tiles.tiles,center,radius)
        map.needsUpdate=true
      }
      uniforms.ranges.value.set(far,near)
      uniforms.origin.value.set((center.u*256)%1,-(center.v*256)%1,256/center.scale)
      revision=state.revision
      last=now
    }
    uniforms.density.value=scene.fog.density
    uniforms.time.value=a.time
    move(fix,x,s,a.region)
    if(clouds){
      weather.update(ground.matrix,frame,camera.position)
      clouds.visible=uniforms.cloudAltitude.value>farBase&&camera.far>43100
      clouds.matrix.copy(ground.matrix)
      clouds.matrixWorldNeedsUpdate=true
    }
  }
  function surface(x,s,airport,observing=false){
    const d=Math.hypot(x,s-a.region.threshold)
    if(d<9000)return airport(x,s)
    const p=x===a.x&&s===a.s?a.route:localToGeo(a.region,x,s)
    const source=observing&&inspection||terrain
    const bed=terrainBed(source.sample(p.lat,p.lon),d)-a.region.elevation
    // Each airport has a rectangular footprint. Its own sampler returns
    // sea level outside that footprint, including the far corners of VHHH.
    return Math.max(airport(x,s),bed)
  }
  function dispose(){
    tiles.dispose()
    if(clouds){
      if(clouds.geometry!==ground.geometry)clouds.geometry.dispose()
      clouds.removeFromParent()
      clouds.material.dispose()
    }
    overview.dispose()
    detail.dispose()
    ground.geometry.dispose()
    material.dispose()
    ground.removeFromParent()
  }
  return {tiles,draw,surface,dispose,needsRefresh}
}
