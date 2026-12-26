import * as T from 'three'
import {photo,surfaceMap,relief,signMaterial,canopyAtlas,hillsideMaterial,leafMaterial} from './highway-texture.js'

export function sequence(seed){
  let x=seed|0
  return ()=>{
    x=(Math.imul(x,1664525)+1013904223)>>>0
    return x/4294967296
  }
}

function canvasMap(width,height,paint){
  const image=document.createElement('canvas')
  image.width=width;image.height=height
  paint(image.getContext('2d'))
  const tex=new T.CanvasTexture(image)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=8
  return tex
}

// Meter-space UVs are also used for road paint. Keeping it in the asphalt
// pass avoids coplanar triangles and moiré on the horizon, including mirrors.
function roadMaterial(textures){
  const map=photo(textures.motorway,8)
  const grit=surfaceMap(textures.motorwaySurface)
  const mat=new T.MeshStandardMaterial({map,roughnessMap:grit,roughness:.9,metalness:0})
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 rock;varying vec3 profile;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      profile=rock;
    `)
    shader.fragmentShader='varying vec3 profile;\n'+shader.fragmentShader.replace('void main() {',relief+'void main() {').replace('#include <map_fragment>',`
      vec2 meter=vMapUv*4.;
      float x=abs(meter.x+7.125)-7.125;
      float lateral=abs(x);
      float z=meter.y;
      float dx=max(.001,fwidth(x)),dz=max(.001,fwidth(z));
      float laneId=floor(x/3.75+.5);
      float offset=x-laneId*3.75;
      float lane=abs(offset);
      float wave=sin(z*.17453293+.46*laneId);
      float shoulder=smoothstep(5.69,5.77,lateral);
      float edge=1.-smoothstep(.0,.68,min(abs(x+6.33),abs(x-8.97)));
      if(profile.x<0.&&x>3.75){
        float outer=profile.x< -1.5?9.375:5.625+3.75*profile.y;
        shoulder=smoothstep(outer+.07,outer+.15,x);
        edge=1.-smoothstep(.0,.65,abs(x-(8.97+profile.y*1.65)));
      }
      if(profile.z<0.&&meter.x>3.75){
        shoulder=0.;
        edge=0.;
      }
      // Separate wheel paths, a broad worn base and granular material.
      // 15, 30, 60 and 90 metres are all factors of the section length.
      vec2 uv=vec2(x+.024*sin(z*.17453293),z)*.5;
      vec4 surface=texture2D(roughnessMap,uv);
      vec3 base=texture2D(map,uv).rgb;
      float salt=clamp((base.g-.078)*2.,-.105,.175);
      float patina=texture2D(map,vec2(x*.146,z/90.+.67)).g;
      float spread=texture2D(map,vec2(x*.631,z/30.+.47)).r;
      float grains=texture2D(map,vec2(x*.33,z/60.)).g;
      float wheel=1.-smoothstep(.06,.43,abs(lane-.838+.051*wave+salt*.081));
      wheel*=1.-shoulder;
      float tar=abs(lane-1.43+.04*wave+.041*sin(z*.87266462)+.24*spread);
      float fix=(1.-smoothstep(.005,.041+dx,tar))*smoothstep(.41,.93,sin(z*.06981317+x*.72));
      float joint=1.-smoothstep(.004,.021+dx,abs(lane-1.73+salt*.055));
      float wear=clamp((grains-.072)*3.2+(spread-.089)*2.9,-.15,.19);
      float nearFade=1.-smoothstep(.06,.62,dz);
      vec3 pavement=mix(vec3(dot(base,vec3(.3,.55,.15))),base,.50)*.74+vec3(patina*.121);
      pavement*=vec3(.97,.996,1.)*(1.+salt*.87+wear-.108*wheel-.15*shoulder-.42*edge);
      pavement*=mix(1.,surface.a,nearFade)*(1.-(.244*fix+.26*joint)*nearFade);
      // An inset rectangle with a dark hot-bitumen seal. Keep all repairs
      // within their owning section. Edges break up at the aggregate scale.
      float repairedLane=floor(2.99*profile.x)-1.;
      float depot=profile.y>1.5?floor(profile.y+.0005):0.;
      float age=profile.y-depot;
      vec2 a=vec2(x-repairedLane*3.75-.42+.83*profile.z,z-23.-117.*age);
      vec2 b=abs(a)-vec2(.89+age*.49,2.61+10.81*profile.z);
      float rect=max(b.x,b.y)+.103*salt;
      float aa=max(.011,fwidth(rect));
      float resurfaced=1.-smoothstep(-aa,aa,rect);
      float bead=1.-smoothstep(.012,.051+aa,abs(rect));
      float fresh=profile.z>.43?.704:1.174;
      float tarBand=abs(x+1.437-3.75*repairedLane+.041*wave+.121*sin(z*.371+profile.x*31.)+.37*grains);
      float tear=(1.-smoothstep(.012,.04+dx,tarBand))*(1.-smoothstep(7.,26.,abs(a.y-21.)));
      pavement*=mix(1.,fresh,resurfaced)*(1.-.53*bead*nearFade-.42*tear*nearFade);
      if(profile.x>=0.&&profile.y<0.&&meter.x>9.42){
        // Cast concrete panels, expansion joints, wheel paths and oil
        // staining on the apron. The joint period divides the tile span.
        // The final lorry channel spans 8 m. Wheel paths narrow into
        // each booth. The stopped axle leaves a darker scrub patch.
        float wide=step(70.,x),pitch=6.5+1.5*wide;
        float track=abs(mod(x-mix(11.5,70.,wide),pitch)-.5*pitch);
        float u=mod(z+90.,180.)-90.;
        float inward=1.-smoothstep(20.,25.,abs(u));
        float halt=1.-smoothstep(1.2,8.,abs(u+(x<37.5?-4.4:4.4)));
        float shoulderDist=.5*pitch-track;
        vec2 edges=vec2(shoulderDist,abs(mod(z+2.5,5.)-2.5));
        vec2 pixel=vec2(dx,dz);
        vec2 cracks=clamp(.5+(vec2(.021)-edges)/pixel,0.,1.)*min(vec2(1.),.042/pixel);
        float seam=max(cracks.x,cracks.y);
        float halo=(1.-smoothstep(.02,.109+.041*wave,min(edges.x,edges.y)))*nearFade;
        float ax=abs(track-.811-.238*wide+.043*wave+.171*salt);
        float rubber=1.-smoothstep(.036,.436+.152*(1.-inward),ax);
        float stain=clamp(.37+3.58*patina+1.49*wear,0.,1.);
        float oil=(1.-smoothstep(.13,1.08,track))*stain;
        float dirt=inward*(1.-smoothstep(1.072,1.78,shoulderDist+.37*salt));
        float scrub=(.286+.043*inward+.108*halt+.423*wear)*rubber+(.13+.33*halt)*oil;
        vec3 slab=vec3(.327,.325,.304)*(1.+.99*salt+.72*wear);
        slab*=max(.22,1.-scrub-.43*dirt-.53*seam-.152*halo);
        wheel=rubber;
        pavement=mix(pavement,slab,clamp(-profile.y*2.,0.,1.));
      }
      // A six-metre stroke every fifteen metres. Box filtering keeps the
      // dashed separators thin in the distance even at low render resolution.
      float phase=abs(mod(z+7.5,15.)-7.5);
      float dash=mix(clamp(.5+(3.-phase)/dz,0.,1.),.4,smoothstep(4.,15.,dz));
      float lineDist=min(abs(lateral-1.875),abs(lateral-5.625));
      float white=min(min(.16/dx,1.),clamp(.5+(.080-lineDist+salt*.023)/dx,0.,1.));
      white*=mix(dash,1.,step(3.75,lateral));
      if(profile.z<0.&&meter.x>3.75)white*=dash;
      // Negative profiles encode a fourth lane or a single-lane ramp.
      if(profile.x<0. && x>3.75){
        float edge=profile.x< -1.5 ? 9.375 : 5.625+3.75*profile.y;
        float border=abs(x-edge);
        float dotted=0.;
        if(profile.x< -1.5)border=min(border,abs(x-5.625));
        else if(profile.y>.06)dotted=dash*clamp(.5+(.10-abs(x-5.625))/dx,0.,1.);
        white=min(.17/dx,max(dotted,clamp(.5+(.085-border)/dx,0.,1.)));
      }
      if(profile.x<0.){
        // A thermoplastic arrow in the acceleration lane, integrated in
        // the paint pass to avoid coplanar flicker at grazing angles.
        float along=mod(z+10.,96.)-10.;
        if(profile.x> -1.5&&profile.y>.99&&x>5.625&&along>0.&&along<6.){
          float side=z<0.?1.:-1.;
          float u=(x-7.5)*side;
          float tip=clamp((along-3.25)/2.75,0.,1.);
          float width=along>3.25?.53*(1.-tip):.14;
          white=max(white,clamp(.5+(width-abs(u+.31-.19*max(0.,along-1.8)))/dx,0.,1.));
        }
        float gap=abs(mod(z+.08,96.)-.08);
        float seal=1.-smoothstep(.028,.064+dz,gap);
        float joint=1.-smoothstep(.012,.018+dz,abs(gap-.092));
        float onDeck=step(1.5,-profile.x)*step(224.,z);
        pavement*=1.+(.24*joint-.63*seal)*onDeck*nearFade;
        white*=1.-onDeck*seal*nearFade;
      }
      float scuff=(1.-smoothstep(.021,.067,base.r+salt*.071))*nearFade;
      vec3 paint=vec3(.51,.505,.46)*(1.+salt*.63+wear*.68-.57*scuff);
      // Box-filter the service plaza's yellow hatching across a pixel.
      // At grazing angles 105 mm mesh strips break up into moving dots.
      if(depot>0.&&meter.x>40.4&&meter.x<45.72){
        float d=z+32.-depot;
        vec3 grid=d< -14.?vec3(-24.,-16.1,2.):d<10.5?vec3(-11.9,8.2,4.):vec3(12.7,23.,2.);
        float span=(grid.y-grid.x)/grid.z,t=(x-40.511)/5.098;
        vec2 bands=abs(fract((d-grid.x)/span+vec2(t,-t)+.5)-.5);
        float pixel=dx/5.098+dz/span;
        float w=.0525*length(vec2(1./5.098,1./span));
        vec2 cover=clamp(.5+(w-bands)/pixel,0.,min(1.,2.*w/pixel));
        float crossBand=mix(cover.x+cover.y-cover.x*cover.y,4.*w,smoothstep(.39,1.,pixel));
        float rim=abs(x-43.06)-2.549;
        float edgePaint=clamp(.5+(.048-abs(rim))/dx,0.,min(1.,.096/dx));
        float ends=clamp(.5+min(d-grid.x,grid.y-d)/dz,0.,1.);
        white=ends*max(edgePaint,crossBand*clamp(.5-rim/dx,0.,1.));
        paint=vec3(.894,.462,.015)*(1.+salt*.53+wear*.49-.44*scuff);
      }
      diffuseColor.rgb*=mix(pavement,paint,white);
    `).replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=clamp(surface.b-.105*wheel-.17*white-.062*resurfaced,.53,1.);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=reliefNormal(normal,uv,surface.rg,.52*(1.-.72*white)*nearFade);
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      // Damp the sky bounce on markings under an occluder as well as the
      // direct light, so the ACES shoulder does not wash shaded paint white.
      float sunWeight=dot(reflectedLight.directDiffuse,vec3(1.))/max(.015,dot(diffuseColor.rgb,vec3(1.)));
      float covered=1.-smoothstep(.012,.241,sunWeight);
      reflectedLight.indirectDiffuse*=1.-covered*white*.29;
      reflectedLight.indirectSpecular*=1.-covered*.47;
    `)
  }
  return mat
}

// The highway and the elevated city road share the same rolled W beam.
export const railSection=[[.068,.884],[0,.801],[.068,.724],[0,.647],[.068,.564],[.103,.569]]
export const railFinish=[0xa1aaab,0x939ea0,0x9da7a9,0x8e999b,0x9fa9a8]

// Metre-based mapping uses the local position before rebasing, so weathering
// remains fixed on the concrete or steel while the car crosses a section.
export function structureMaterial(image,metal,packed){
  const mat=new T.MeshStandardMaterial({map:photo(image),roughnessMap:surfaceMap(packed),vertexColors:true,side:T.DoubleSide,
    metalness:metal?.57:0,roughness:metal?.47:.94})
  mat.customProgramCacheKey=()=>metal?'road-metal':'road-masonry'
  mat.onBeforeCompile=shader=>{
    const varying='varying vec3 localPoint; varying vec3 axisN;\n'
    shader.vertexShader='attribute float level;\n'+varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      localPoint=position;localPoint.y-=level;axisN=normal;
    `)
    shader.fragmentShader=varying+shader.fragmentShader.replace('void main() {',relief+'void main() {').replace('#include <map_fragment>',`
      vec3 baseN=abs(axisN);
      vec3 p=localPoint;
      vec2 st=baseN.y>.66?p.xz:vec2(baseN.x>baseN.z?p.z:p.x,p.y);
      float luma=dot(vColor.rgb,vec3(.3,.59,.11));
      vec2 materialUv=st*${metal?'.85':'.25'};
      vec4 surface=texture2D(roughnessMap,materialUv);
      diffuseColor.rgb*=surface.a;
      ${metal?`
      vec3 zinc=texture2D(map,materialUv).rgb;
      float oxide=texture2D(map,st*.12+vec2(.121,.372)).r;
      float grain=clamp((zinc.g-.425)*1.32,-.26,.41);
      float fold=1.,bump=0.,patina=.0;
      diffuseColor.rgb*=vec3(.94,.963,.966)*(.89+grain+oxide*.21);
      float post=smoothstep(.27,.85,p.y);
      diffuseColor.rgb*=mix(vec3(.37,.31,.255),vec3(.86),post);
      // The rail is rolled from galvanised W-beam sections. A stamped
      // overlap, fastening heads and a shadow lip break the long highlights.
      if(vMapUv.x>1.5){
        float beam=vMapUv.y*4.;
        float end=min(beam,4.-beam);
        float roll=abs(p.y-.724);
        float px=clamp(fwidth(p.y)*.47,.0003,.021);
        float dx=clamp(fwidth(beam)*.52,.0003,.047);
        float detail=1.-smoothstep(.04,.32,fwidth(beam));
        // Round the stamped crests over 21 mm. Lower edges accumulate road
        // spray and the reverse bend receives less skylight than either lip.
        if(p.y>.569)fold=smoothstep(0.,.021+px,min(abs(roll-.077),roll));
        vec3 scale=texture2D(map,vec2(p.z*.235,p.y*.76)+vec2(.39,.11)).rgb;
        float dirt=1.-smoothstep(.56,.704,p.y);
        float channel=1.-smoothstep(.0,.069,roll);
        patina=clamp((.342-scale.r)*1.74+.53*(.35-oxide),-.13,.32);
        diffuseColor.rgb*=vec3(1.,.997,.974)*(1.01-patina-.21*channel-.24*dirt);
        // A section overlaps at its upstream end. Washers sit on the
        // sloping faces, with a short vertical rain trace below each pair.
        float lap=1.-smoothstep(.003,.013+dx,abs(beam-.156));
        float lip=1.-smoothstep(.002,.010+dx,abs(beam-.138));
        float joint=1.-smoothstep(.03,.195,end);
        float v=abs(p.y-.724)-.049;
        vec2 fastener=vec2(end-.081,v*1.19);
        float dist=length(fastener);
        float bolt=1.-smoothstep(.012,.018+px+dx*.33,dist);
        float washer=1.-smoothstep(.021,.027+px+dx*.43,dist);
        float drip=(1.-smoothstep(.0,.029+dx,abs(fastener.x)))*(1.-smoothstep(.0,.113,v+.044));
        float halo=(1.-smoothstep(.0,.053+px,dist));
        diffuseColor.rgb*=1.-detail*(.55*lap+.115*joint+.17*halo+.192*drip+.52*washer-.19*lip);
        diffuseColor.rgb+=vec3(.31,.32,.32)*bolt*detail;
        bump=clamp(grain*.092-patina*.057+detail*(lip*.08-lap*.176+bolt*fastener.y*41.*sign(p.y-.724)),-.72,.72);
      }
      `:`
      vec3 stone=texture2D(map,materialUv).rgb;
      vec3 patchy=texture2D(map,st*.069+vec2(.327,.341)).rgb;
      float ao=.57+.43*smoothstep(-.2,1.3,p.y);
      // Open sides admit daylight under the bridge; the bearings, corbels
      // and underside of the deck occlude both sun and sky.
      if(p.y>1.&&luma>.115){
        float overhang=smoothstep(3.75,5.36,p.y)*(1.-smoothstep(7.21,7.89,p.y));
        ao*=1.-.42*overhang;
        ao*=1.-.31*smoothstep(.73,.95,-axisN.y*(gl_FrontFacing?1.:-1.));
      }
      // Sheet joints and rain wash are attached to vertical formwork.
      vec2 seam=abs(mod(st+vec2(1.2,.6),vec2(2.4,1.2))-vec2(1.2,.6));
      vec2 footprint=max(fwidth(st),vec2(.001));
      vec2 line=clamp(.5+(.006-seam)/footprint,0.,1.)*min(.012/footprint,vec2(1.));
      float wash=(1.-smoothstep(.01,.17,seam.x))*smoothstep(.22,.61,patchy.r);
      ao*=1.-(1.-step(.66,baseN.y))*(.25*max(line.x,line.y)+.13*wash);
      vec3 mottling=clamp(.231+stone*1.18+patchy*.27,vec3(.245),vec3(1.53));
      diffuseColor.rgb*=mix(vec3(.82,.81,.78),vec3(.88,.865,.85),step(1.,p.y))*mottling*ao;
      `}
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=${metal?'clamp(surface.b+patina*.24-grain*.18,.342,.85)':'surface.b'};
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=reliefNormal(normal,materialUv,surface.rg,${metal?'.26':'.56'});
    `)
    if(metal)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      if(vMapUv.x>1.5){
        vec3 up=mat3(viewMatrix)*vec3(0.,1.,0.);
        normal=normalize(normal+up*((fold-1.)*dot(normal,up)+bump));
      }
    `)
  }
  return mat
}

export const signPixels=2048
export const signs={
  through:[0,0,1180,432],truck:[1180,0,868,432],
  belt:[0,432,875,336],reminder:[875,432,775,336],route:[1650,432,398,336],
  cars:[0,768,1180,432],heavy:[1180,768,868,432],
  guidance:[0,1200,1180,432],right:[1180,1200,868,432],
  marker:[0,1792,448,256],reflect:[448,1792,120,256],
}
export function signFaces(kind){
  if(kind===1)return [signs.cars,signs.heavy]
  if(kind===2)return [signs.guidance,signs.right]
  return [signs.through,signs.truck]
}
function signsAtlas(c,route='G3'){
  const white='#f5f8ea'
  const text=(str,x,y,size,width,weight='bold')=>{
    c.font=weight+' '+size+'px "Noto Sans CJK SC","Microsoft Yahei",sans-serif'
    c.fillStyle=white;c.textAlign='center';c.textBaseline='middle'
    c.fillText(str,x,y,width)
  }
  function box(x,y,w,h,r,color){
    c.fillStyle=color
    c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
  }
  const arrow=(x,y)=>{
    c.fillStyle=white
    c.beginPath();c.moveTo(x-14,y);c.lineTo(x+14,y);c.lineTo(x+14,y+56)
    c.lineTo(x+57,y+41);c.lineTo(x,y+107);c.lineTo(x-57,y+41);c.lineTo(x-14,y+56);c.fill()
  }
  function shield(x,y,k){
    c.save();c.translate(x,y);c.scale(k,k)
    box(0,0,234,180,15,white)
    box(6,6,222,168,10,'#00683e')
    box(6,6,222,55,9,'#bc302d');text('国家高速',117,30,39,194)
    text(route,117,112,81,202)
    c.restore()
  }
  for(const [name,[x,y,w,h]] of Object.entries(signs)){
    c.save();c.translate(x,y)
    if(name==='reflect'){
      box(0,0,w,h,0,'#e8e8da')
      box(15,24,w-30,h-48,4,'#1c2523')
      box(41,62,w-82,h-124,6,'#ffe3a2')
    }else{
      box(0,0,w,h,0,'#006340')
      box(8,8,w-16,h-16,21,white)
      box(17,17,w-34,h-34,14,'#006a45')
      if(name==='through'){
        shield(51,65,1.02)
        text('云 岭',513,122,159,340);text('青 川',934,122,159,340)
        text('Yunling',513,243,71,331);text('Qingchuan',934,243,71,388)
        arrow(291,292);arrow(883,292)
      }else if(name==='truck'){
        text('货 车 道',w/2,127,152,775);text('Trucks',w/2,239,75,553)
        arrow(w/2,292)
      }else if(name==='cars'){
        text('小 型 客 车 道',w/2,121,149,1015);text('Passenger Cars',w/2,240,74,957)
        arrow(291,292);arrow(883,292)
      }else if(name==='heavy'){
        text('客 货 车 道',w/2,121,145,771);text('Cars & Trucks',w/2,239,73,692)
        arrow(w/2,292)
      }else if(name==='guidance'){
        text('按 车 道 行 驶',w/2,127,147,1070);text('Keep in Lane',w/2,240,73,988)
        arrow(291,292);arrow(883,292)
      }else if(name==='right'){
        text('大车靠右',w/2,126,152,763);text('Trucks Keep Right',w/2,240,66,757)
        arrow(w/2,292)
      }else if(name==='belt'){
        text('系好安全带',w/2,115,138,757);text('Buckle Up',w/2,248,68,705)
      }else if(name==='reminder'){
        text('保持车距',w/2,115,138,657);text('Keep Distance',w/2,248,68,677)
      }else if(name==='route'){
        shield(55,52,1.24)
      }else if(name==='marker'){
        text(route,w/2,71,81,w-56)
        box(16,127,w-32,112,1,white)
      }
    }
    c.restore()
  }
  // Reuse a digit strip for kilometre markers along the entire route.
  c.fillStyle=white;c.fillRect(576,1792,1460,256)
  for(let i=0;i<10;i++){
    c.fillStyle='#065536';c.font='bold 208px sans-serif';c.textAlign='center';c.textBaseline='middle'
    c.fillText(String(i),648+146*i,1920,140)
    const x=i*200
    box(x,1632,200,160,0,white)
    box(x+7,1639,186,146,17,'#12633d')
    box(x+15,1647,170,130,14,white)
    c.fillStyle='#085839';c.font='bold 127px sans-serif'
    c.fillText(String(i),x+100,1715,141)
  }
}

export function highwayMaterials(textures,shade){
  const leaves=canopyAtlas(textures)
  const board=canvasMap(signPixels,signPixels,signsAtlas)
  board.userData.setRoute=route=>{
    if(board.userData.route===route)return
    board.userData.route=route
    signsAtlas(board.image.getContext('2d'),route)
    board.needsUpdate=true
  }
  board.userData.route='G3'
  const turf=hillsideMaterial(textures,shade)
  const houses=textures.hamlet&&textures.homestead?canvasMap(2048,1024,c=>{
    c.drawImage(textures.hamlet,0,0,1024,1024)
    c.drawImage(textures.homestead,1024,0,1024,1024)
  }):photo(null)
  return {
    pavement:roadMaterial(textures),
    stone:structureMaterial(textures.pier,false,textures.pierSurface),
    steel:structureMaterial(textures.zinc,true,textures.zincSurface),
    boards:signMaterial({map:board,emissive:0x080a08,emissiveMap:board,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
    land:turf,
    settlement:new T.MeshLambertMaterial({map:houses,vertexColors:true,side:T.DoubleSide}),
    foliage:leafMaterial(leaves),
  }
}
