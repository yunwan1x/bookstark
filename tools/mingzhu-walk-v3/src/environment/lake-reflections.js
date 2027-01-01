const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const nightLamp={main:0xffdcb3,local:0xffc994,path:0xffd394};
const hash=n=>{const f=Math.sin(n*12.9898+78.233)*43758.5453;return f-Math.floor(f);};

function outsideDistance([l,n,r,s],x,z){
  return Math.hypot(Math.max(l-x,0,x-r),Math.max(n-z,0,z-s));
}

function shorelineDistance(outline,x,z,edges){
  let inside=false,closest=Infinity;
  const count=edges?edges.length:outline.length-1;
  for(let j=0;j<count;j++){
    const i=edges?edges[j]:j+1;
    const [a,b]=outline[i-1],[c,d]=outline[i],dx=c-a,dz=d-b;
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
    const q=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
    closest=Math.min(closest,(x-a-dx*q)**2+(z-b-dz*q)**2);
  }
  return inside?0:Math.sqrt(closest);
}

function reflectionBuildings(T,features,levels,bounds,ground,skip){
  const vertices=[],faces=[],shades=[];
  for(const [kind,id,,,height,ring] of features){
    if(kind!=='building'||ring.length<4||skip?.has(String(id))||outsideDistance(bounds,...ring[0])>580)continue;
    const floors=Number(levels[id])||Math.max(2,Math.round(height/3.25)||3);
    const h=height>=4?height:floors*3.25,seed=hash(ring[0][0]+ring[0][1]*.29);
    const y=Math.min(...ring.map(p=>ground(...p)))-.16;
    for(let j=1;j<ring.length;j++){
      const [x,z]=ring[j-1],[X,Z]=ring[j],dx=X-x,dz=Z-z,len=Math.hypot(dx,dz);
      if(len<.2)continue;
      const cells=Math.max(1,Math.round(len/(h>66?3.35:3.95)));
      const tone=(.76+seed*.28)*(.85+.15*Math.abs(dx)/len);
      const corners=[[x,y,z,0,0],[X,y,Z,cells,0],[X,y+h,Z,cells,floors],[x,y+h,z,0,floors]];
      for(const i of [0,1,2,0,2,3]){
        const [px,py,pz,u,v]=corners[i];vertices.push(px,py,pz);faces.push(u,v,seed+j*.012);
        shades.push(tone*(1.02+seed*.17),tone,tone*(1.07-seed*.11));
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('wall',new T.Float32BufferAttribute(faces,3));
  geometry.setAttribute('wallTone',new T.Float32BufferAttribute(shades,3));
  const light={value:0};
  const material=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{light},
    vertexShader:`attribute vec3 wall,wallTone;varying vec3 face,shade;
      void main(){face=wall;shade=wallTone;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float light;varying vec3 face,shade;
      void main(){
        vec2 grid=fract(face.xy),id=floor(face.xy);
        float seed=fract(sin(dot(id+face.z,vec2(12.9898,78.233)))*43758.5453);
        vec2 edge=max(vec2(.13,.17)-grid,grid-vec2(.86,.81));
        float pane=1.-smoothstep(0.,.065,max(edge.x,edge.y));
        vec3 stone=shade*mix(vec3(.33,.35,.35),vec3(.022,.032,.043),light);
        vec3 glass=mix(vec3(.11,.19,.23),vec3(.020,.035,.050),light);
        vec3 glow=mix(vec3(1.,.65,.30),vec3(.61,.77,1.),smoothstep(.88,1.,seed));
        gl_FragColor=vec4(mix(stone,glass,pane)+glow*pane*light*smoothstep(.69,.91,seed)*.73,1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(geometry,material);mesh.name='映在水中的周边建筑';
  return {mesh,light};
}

// Only the fixed lamp test uses this transient index. A segment beyond
// the padded z band can neither cross the horizontal ray nor be in reach.
function lampSites(sites,surfaces,[left,top,right,bottom]){
  const reach=58,band=z=>Math.floor(z/128);
  const tests=surfaces.map(({outline,bounds})=>{
    const bins=new Map();
    for(let i=1;i<outline.length;i++){
      const a=outline[i-1][1],b=outline[i][1];
      for(let k=band(Math.min(a,b)-reach);k<=band(Math.max(a,b)+reach);k++){
        if(!bins.has(k))bins.set(k,[]);
        bins.get(k).push(i);
      }
    }
    return (x,z)=>outsideDistance(bounds,x,z)<reach&&
      shorelineDistance(outline,x,z,bins.get(band(z))??[])<reach;
  });
  // Snapshot before later traffic-sign work appends combined poles.
  const positions=[];
  for(const site of sites){
    const {x,z}=site;
    if(x<left-reach||x>right+reach||z<top-reach||z>bottom+reach||!nightLamp[site.kind])continue;
    if(tests.some(test=>test(x,z)))positions.push({x,y:site.y,z,kind:site.kind});
  }
  return positions;
}

function lightsInWater(T,positions){
  const material=new T.MeshBasicMaterial({color:0xffffff});
  const lamps=new T.InstancedMesh(new T.SphereGeometry(1,6,4),material,positions.length);
  const pose=new T.Object3D(),colour=new T.Color();
  for(const [i,site] of positions.entries()){
    const path=site.kind==='path';
    pose.position.set(site.x,site.y,site.z);pose.scale.set(path?.47:.67,path?.19:.24,path?.47:.67);
    pose.updateMatrix();lamps.setMatrixAt(i,pose.matrix);lamps.setColorAt(i,colour.set(nightLamp[site.kind]));
  }
  if(positions.length)lamps.computeBoundingSphere();
  return {lamps,material};
}

export function lakeReflections(T,sky,areas,features,levels,ground,sites,planting){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),sun=sky.material.uniforms;
  const skyDome=sky.clone();
  skyDome.material=sky.material.clone();skyDome.material.uniforms=sun;
  skyDome.material.vertexShader=sky.material.vertexShader.replace(/(gl_Position=.*?;)/,'$1 gl_Position.z=gl_Position.w*.99998;');
  skyDome.material.fragmentShader=sky.material.fragmentShader.replace('vec4(radiance,1.)','vec4(pow(radiance,vec3(2.2)),1.)');
  scene.add(skyDome,new T.HemisphereLight(0xbccbd3,0x656e66,1.22));
  const projection=new T.Matrix4(),forward=new T.Vector3(),up=new T.Vector3(),target=new T.Vector3();
  const previousPoint=new T.Vector3(),previousHeading=new T.Vector3();
  let texture,active,stamp=-1,previousDark=-1,previousRain=-1,views=0;
  let lastViewRevision,lastUpdateX,lastUpdateY,lastUpdateZ,lastUpdateFX,lastUpdateFY,lastUpdateFZ;
  const groups=areas.map(({water,trees=[],mirrorObjects=[],skip})=>{
    const group=new T.Group(),bodies=water.surfaces;
    const bounds=bodies.reduce(([l,n,r,s],{bounds:[L,N,R,S]})=>[Math.min(l,L),Math.min(n,N),Math.max(r,R),Math.max(s,S)],
      [Infinity,Infinity,-Infinity,-Infinity]);
    const city=reflectionBuildings(T,features,levels??{},bounds,ground,skip);
    group.add(city.mesh);
    const treeline=trees.length?planting.reflection(trees,ground):null;
    if(treeline)group.add(treeline.root);
    const positions=lampSites(sites,bodies,bounds);
    for(const object of mirrorObjects){
      if(!object.isMesh)continue;
      object.updateWorldMatrix(true,false);
      // Keep the exact arches and tower edges, with the same animated facade material.
      const copy=object.clone(false);
      copy.matrix.copy(object.matrixWorld);copy.matrixAutoUpdate=false;copy.visible=true;
      copy.castShadow=copy.receiveShadow=false;group.add(copy);
    }
    group.visible=false;scene.add(group);
    for(const body of bodies){
      body.uniforms.dusk=sun.dusk;body.uniforms.sunDirection=sun.sunDirection;
      body.uniforms.mirrorProjection.value=projection;
      body.group=group;
    }
    return {bodies,group,city,treeline,positions,bulbs:null};
  });
  const waters=groups.flatMap(group=>group.bodies);
  function choose(view){
    const {x,y,z}=view.position;
    let closest=145,best;
    if(forward.y>.39)return;
    for(const body of waters){
      const [l,n,r,s]=body.bounds;
      if(!body.water.parent.visible||y<body.level+.13||outsideDistance(body.bounds,x,z)>closest)continue;
      const centreX=(l+r)*.5-x,centreZ=(n+s)*.5-z;
      const along=centreX*forward.x+centreZ*forward.z;
      if(along< -Math.hypot(r-l,s-n)*.43-7)continue;
      const distance=shorelineDistance(body.outline,x,z);
      if(distance<=closest){closest=distance;best=body;}
    }
    return best;
  }
  function mirror(view,level){
    camera.position.copy(view.position);
    camera.position.y=2*level-camera.position.y;
    up.setFromMatrixColumn(view.matrixWorld,1);
    camera.up.set(-up.x,up.y,-up.z);
    target.set(forward.x,-forward.y,forward.z).add(camera.position);
    camera.lookAt(target);
    camera.near=view.near;camera.far=view.far;
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(view.projectionMatrix);
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    // Replace the near plane by the water plane in reflected camera space.
    const m=camera.matrixWorldInverse.elements,p=camera.projectionMatrix.elements;
    const a=m[4],b=m[5],c=m[6],d=camera.position.y-level+.018;
    const qx=(Math.sign(a)+p[8])/p[0],qy=(Math.sign(b)+p[9])/p[5],qw=(1+p[10])/p[14];
    const inv=2/(a*qx+b*qy-c+d*qw);
    p[2]=a*inv;p[6]=b*inv;p[10]=c*inv+1-.0001;p[14]=d*inv;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    skyDome.position.copy(camera.position);
  }
  return {
    get views(){return views;},get active(){return active;},waters,
    update(renderer,view,time,dark,wet,overview,smooth,constrained=false,viewRevision){
      view.updateMatrixWorld();view.getWorldDirection(forward);
      // Only a discrete view reset with a real jump since the last update
      // may bring the existing reflection render forward. Consume every
      // observed edge, even when this view has no active reflection.
      let discreteJump=false;
      if(Number.isSafeInteger(viewRevision)&&viewRevision>=0){
        const {x,y,z}=view.position;
        if(lastViewRevision!==undefined&&viewRevision!==lastViewRevision){
          const dx=x-lastUpdateX,dy=y-lastUpdateY,dz=z-lastUpdateZ;
          discreteJump=dx*dx+dy*dy+dz*dz>.45||
            forward.x*lastUpdateFX+forward.y*lastUpdateFY+forward.z*lastUpdateFZ<.9989;
        }
        lastViewRevision=viewRevision;
        lastUpdateX=x;lastUpdateY=y;lastUpdateZ=z;
        lastUpdateFX=forward.x;lastUpdateFY=forward.y;lastUpdateFZ=forward.z;
      }else lastViewRevision=undefined;
      const next=overview?null:choose(view);
      const changed=next!==active;
      if(changed){
        if(active){active.uniforms.mirrorWeight.value=0;active.group.visible=false;}
        active=next;
      }
      if(!active)return;
      const width=smooth?320:544,height=clamp(Math.round(width/view.aspect),136,smooth?390:528);
      const resize=!texture||texture.width!==width||texture.height!==height;
      const moved=view.position.distanceToSquared(previousPoint)>.45||forward.dot(previousHeading)<.9989;
      const weather=Math.abs(dark-previousDark)>.08||Math.abs(wet-previousRain)>.20;
      const interval=constrained?.43:smooth?.18:.11;
      if(!changed&&!resize&&!weather&&time-stamp<interval){
        if(!discreteJump||!moved)return;
        // Preserve the original first-night allocation frame. Only a
        // repaint of already available resources may bypass cadence.
        const row=groups.find(g=>g.group===active.group);
        if(dark>.31&&!row.bulbs&&row.positions?.length)return;
      }
      if(!changed&&!resize&&!weather&&!moved&&time-stamp<(constrained?.78:smooth?.48:.32))return;
      texture??=new T.RenderTarget(width,height);
      if(resize)texture.setSize(width,height);
      const row=groups.find(g=>g.group===active.group),urban=dark>.40?dark:.38*dark;
      row.group.visible=true;
      row.city.light.value=urban;
      if(row.treeline)row.treeline.material.color.setScalar(1-dark*.82);
      // Nothing from the daytime mirror is deferred. On the first night
      // view build the local lamp instances before this same render pass.
      if(dark>.31&&!row.bulbs&&row.positions?.length){
        row.bulbs=lightsInWater(T,row.positions);
        row.group.add(row.bulbs.lamps);
        row.positions=null;
      }
      if(row.bulbs){
        row.bulbs.lamps.visible=dark>.31;
        row.bulbs.material.color.setScalar(clamp(dark*1.48,0,1));
      }
      mirror(view,active.level);
      const previous=renderer.getRenderTarget();
      try{renderer.setRenderTarget(texture);renderer.render(scene,camera);views++;}
      finally{renderer.setRenderTarget(previous);}
      active.uniforms.mirrorMap.value=texture.texture;
      active.uniforms.mirrorWeight.value=.97;
      previousPoint.copy(view.position);previousHeading.copy(forward);
      previousDark=dark;previousRain=wet;stamp=time;
    },
  };
}
