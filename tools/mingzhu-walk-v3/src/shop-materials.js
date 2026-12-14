import { atlasUV } from './shop-signs.js';

export function portalMaterial(THREE, camera, weather, people = false) {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: people ? .80 : .69, metalness: .025, vertexColors: people,
  });
  if(!people)material.defines={...material.defines,MZ_BEVELED:1};
  material.customProgramCacheKey = () => people ? 'mingzhu-shop-people' : 'mingzhu-shop-fitout';
  material.onBeforeCompile = shader => {
    shader.uniforms.shopProjection = { value: camera.projectionMatrix };
    shader.uniforms.shopDark = weather;
    shader.vertexShader = `
      attribute vec4 shopFrame;
      attribute vec4 shopOpening;
      varying vec3 shopLocal;
      varying vec4 shopGate;
      varying vec4 shopRect;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      shopLocal=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      shopLocal.xz-=shopFrame.xy;
      shopGate=shopFrame;
      shopRect=shopOpening;
    `);
    shader.fragmentShader = `
      uniform mat4 shopProjection;
      uniform float shopDark;
      varying vec3 shopLocal;
      varying vec4 shopGate;
      varying vec4 shopRect;
    ` + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        vec2 gateNormal=shopGate.zw;
        vec2 gateRight=vec2(gateNormal.y,-gateNormal.x);
        float gateDepth=dot(gateNormal,shopLocal.xz);
        gl_FragDepth=gl_FragCoord.z;
        if(gateDepth < -.005 && shopRect.w >= 0.) {
          // Project the room through one opening and reserve a short depth
          // interval in front of the existing opaque building wall.
          vec2 localEye=cameraPosition.xz-shopGate.xy;
          float eyeDepth=dot(gateNormal,localEye);
          if(eyeDepth < .035) discard;
          float aperture=eyeDepth/(eyeDepth-gateDepth);
          vec3 hit=mix(vec3(localEye.x,cameraPosition.y,localEye.y),shopLocal,aperture);
          float guide=dot(gateRight,hit.xz);
          if(abs(guide)>shopRect.y || hit.y<shopRect.x || hit.y>shopRect.z) discard;
          // Preserve depth precision several kilometres from the world origin.
          vec4 clip=shopProjection*vec4(-vViewPosition*mix(aperture,1.,.046),1.);
          gl_FragDepth=.5+.5*clip.z/clip.w;
        }
      `)
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        if (gateDepth < -.005 && shopRect.w >= 0.) {
          float shadeAtBack=mix(.95,.62,smoothstep(.28,4.8,-gateDepth));
          float shadeAtEdges=max(.68,1.-pow(abs(dot(gateRight,shopLocal.xz))/shopRect.y,2.)*.22);
          diffuseColor.rgb*=shadeAtBack*shadeAtEdges;
        }
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        if (gateDepth < -.005) {
          float fromWall = dot(gateRight,shopLocal.xz);
          float softFalloff = max(.30, 1.0-max(abs(fromWall) / max(.2,shopRect.y)-.15,0.)*.36);
          float lower = smoothstep(shopRect.x,shopRect.x+.71,shopLocal.y);
          vec3 tungsten = mix(vec3(1.,.68,.36),vec3(.77,.89,.95),max(0.,shopRect.w));
          totalEmissiveRadiance += tungsten*diffuseColor.rgb
            * (mix(.38,.82,shopDark)*(lower*.31+.74)*softFalloff);
        }
      `);
  };
  return material;
}

export function windowGlass(THREE, weather, tint = 0xc7def1) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { shopDark: weather, tint: { value: new THREE.Color(tint) } },
    vertexShader: `
      varying vec2 glassUV;
      varying vec3 glassWorld;
      varying vec3 glassFront;
      void main() {
        mat4 placement=modelMatrix;
        #ifdef USE_INSTANCING
          placement=placement*instanceMatrix;
        #endif
        vec4 transformed=placement*vec4(position,1.);
        glassUV=uv;
        glassWorld=transformed.xyz;
        glassFront=normalize(mat3(placement)*vec3(0.,0.,1.));
        gl_Position=projectionMatrix*viewMatrix*transformed;
      }
    `,
    fragmentShader: `
      uniform float shopDark;
      uniform vec3 tint;
      varying vec2 glassUV;
      varying vec3 glassWorld;
      varying vec3 glassFront;
      void main() {
        vec3 viewDir=normalize(cameraPosition-glassWorld);
        vec3 normal=gl_FrontFacing?glassFront:-glassFront;
        float angle=max(0.,dot(viewDir,normal));
        float reflection=pow(1.-angle,2.7);
        float sky=clamp((reflect(-viewDir,normal).y+.22)*1.2,0.,1.);
        float rim=pow(clamp(abs(glassUV.x-.5)*2.,0.,1.),13.);
        float stripe=1.-smoothstep(.015,.032,abs(glassUV.y+.17*glassUV.x-.67));
        float bands=1.-smoothstep(.05,.096,abs(glassUV.y-.47));
        vec3 reflected=mix(vec3(.38,.49,.51),tint,sky);
        reflected=mix(reflected,vec3(.45,.57,.64),shopDark*.66);
        vec2 inset=min(glassUV,1.-glassUV);
        vec2 aa=max(fwidth(glassUV),vec2(.001));
        float shade=1.-smoothstep(.0,.135,1.-glassUV.y);
        float gasket=1.-smoothstep(.003,.019+aa.x,min(inset.x,inset.y));
        float sill=1.-smoothstep(.003,.015+aa.y,abs(glassUV.y-.024));
        float close=1.-smoothstep(9.,36.,distance(glassWorld,cameraPosition));
        float darken=max(shade*.67,gasket*.81)*close;
        float light=.053+reflection*.26+stripe*.05+rim*.058+bands*.027;
        reflected=mix(reflected,vec3(.055,.067,.072),darken);
        gl_FragColor=vec4(reflected+sill*.26*close,min(.67,light+darken*.44));
      }
    `,
  });
}

export function signSurface(THREE, atlas, weather, time) {
  const material = new THREE.MeshBasicMaterial({ map: atlas.texture, toneMapped: false });
  material.customProgramCacheKey=()=>time?'street-shop-signs':'near-shop-prints';
  material.onBeforeCompile = shader => {
    shader.uniforms.shopDark = weather;
    shader.fragmentShader = 'uniform float shopDark;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb *= mix(.94,1.09,shopDark);',
    );
    if(time){
      shader.uniforms.shopMinute=time;
      shader.vertexShader='attribute vec3 shopSchedule; varying vec3 schedule;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n schedule=shopSchedule;');
      shader.fragmentShader='uniform float shopMinute; varying vec3 schedule;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`#include <color_fragment>
        float span=mod(schedule.y-schedule.x+1440.,1440.);
        float elapsed=mod(shopMinute-schedule.x+1440.,1440.);
        if(span>0.&&elapsed>=span){
          float dim=schedule.z>.5?mix(.47,.20,shopDark):mix(.81,.43,shopDark);
          diffuseColor.rgb*=dim;
        }`);
    }
  };
  return material;
}

export function makeBatch(THREE, scene, geometry, material, name, capacity, portal = false, colors = false) {
  const data = geometry.clone();
  const mesh = new THREE.InstancedMesh(data, material, capacity);
  mesh.name = name;
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const frames = portal ? new Float32Array(capacity * 4) : null;
  const limits = portal ? new Float32Array(capacity * 4) : null;
  if (portal) {
    data.setAttribute('shopFrame', new THREE.InstancedBufferAttribute(frames, 4));
    data.setAttribute('shopOpening', new THREE.InstancedBufferAttribute(limits, 4));
  }
  if (colors) mesh.setColorAt(0, new THREE.Color(0xffffff));
  let length = 0;
  return {
    mesh,
    clear() { length = 0; },
    add(matrix, shop, shade) {
      if (length >= capacity) throw new RangeError(name + ' instance capacity');
      const index = length++;
      mesh.setMatrixAt(index, matrix);
      if (shade) mesh.setColorAt(index, shade);
      if (!portal) return;
      let pos = index * 4;
      frames[pos] = shop.x;
      frames[pos + 1] = shop.z;
      frames[pos + 2] = shop.sin;
      frames[pos + 3] = shop.cos;
      limits[pos] = shop.floor - .009;
      limits[pos + 1] = shop.portalWidth;
      limits[pos + 2] = shop.base + shop.height;
      limits[pos + 3] = shop.legacy ? -1 : shop.theme.category === 'pharmacy' || shop.theme.category === 'grocery' ? .85 : .14;
    },
    flush() {
      mesh.count = length;
      mesh.visible = length > 0;
      if (!length) return;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (portal) {
        data.attributes.shopFrame.needsUpdate = true;
        data.attributes.shopOpening.needsUpdate = true;
      }
    },
  };
}

export function streetPanels(THREE, textureMaterial, atlas, shops) {
  const xyz = [], uv = [], schedule=[];
  for (const shop of shops) {
    if (shop.legacy) continue;
    function panel(width, height, u, y, v, tile, window = false, angle = 0) {
      const [u0, v0, u1, v1] = atlasUV(tile);
      const px = shop.x + u * shop.cos + v * shop.sin;
      const pz = shop.z - u * shop.sin + v * shop.cos;
      const xAxis=Math.cos(shop.yaw+angle),zAxis=-Math.sin(shop.yaw+angle);
      // Winding keeps the front of the board visible from the pavement.
      for (const [x, h, tx, ty] of [
        [-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1],
        [-1, -1, u0, v0], [1, 1, u1, v1], [-1, 1, u0, v1],
      ]) {
        xyz.push(px + xAxis * x * width * .5, y + h * height * .5, pz + zAxis * x * width * .5);
        uv.push(tx, ty);
        schedule.push(...shop.hours,Number(window));
      }
    }
    const feature = shop.themeId < 3;
    const tall = shop.type === 'mall' || shop.type === 'xingjie';
    const height = tall ? .69 : .51 + (shop.seed % 3) * .055;
    const panelWidth = shop.width * (feature ? .98 : shop.seed % 5 === 0 ? .80 : .95);
    const signY = shop.base + shop.height + height * .53;
    // Keep the base model's older lettering visible above the game tenant.
    if(shop.fozhangBay===1)panel(1.52,.328,0,shop.base+shop.height-.296,.132,shop.themeId);
    else panel(panelWidth, height, 0, signY, .06, shop.themeId);
    if(shop.refit&&!shop.short&&shop.seed%3!==1){
      const u=(shop.seed%2?1:-1)*(shop.portalWidth-.18);
      for(const side of [-1,1])panel(.68,.42,u+side*.057,shop.base+shop.height-.527,.733,
          shop.themeId,false,side*Math.PI/2);
    }
    if(shop.district){
      const side=shop.seed%2?1:-1;
      const signWidth=shop.district==='leijie'?.73:.84;
      const hanger=side*(shop.portalWidth-.16);
      for(const face of [-1,1])panel(signWidth,.51,hanger+face*.043,shop.floor+2.68,.72,
        shop.themeId,false,face*Math.PI/2);
    }
    // A painted rear pane appears on distant shops. The projected room
    // renders in front of it whenever the player approaches.
    panel(shop.portalWidth * 2 - .016, shop.base + shop.height - shop.floor, 0,
      (shop.base + shop.height + shop.floor) * .5, -.263,
      shop.seed % 3 ? atlas.windowDay : atlas.windowNight,true);

  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('shopSchedule', new THREE.Float32BufferAttribute(schedule, 3));
  geometry.computeBoundingSphere();
  const object = new THREE.Mesh(geometry, textureMaterial);
  object.name = '沿街商铺招牌';
  return object;
}
