// A single flock uses three instanced geometries for articulated bodies, feathers and feet.
export function plazaPigeons(k,{T,root,materials,floor}){
  const flock=new T.Group();flock.name='喷泉旁的鸽群';root.add(flock);
  const batches=new Map(),parts=[],birds=[];
  const coat=new T.MeshStandardMaterial({roughness:.86});
  function node(parent,x,y,z){const n=new T.Object3D();n.position.set(x,y,z);parent.add(n);return n;}
  function part(parent,geometry,x,y,z,w,h,d,color,pitch=0){
    const n=node(parent,x,y,z);n.scale.set(w,h,d);n.rotation.x=pitch;
    if(!batches.has(geometry))batches.set(geometry,[]);
    batches.get(geometry).push({n,color});
    return n;
  }
  for(let i=0;i<8;i++){
    const a=i*2.4,x=Math.cos(a)*(1.1+(i%3)*.34),z=Math.sin(a)*1.23;
    const base=node(flock,x,0,z);base.name='池畔灰鸽'+(i+1);
    const body=node(base,0,.208,0),head=node(body,0,.032,.14),wings=[],feet=[];
    const tint=['#81858a','#6b7176','#a39e95','#787d7b'][i%4];
    const ball=(p,...a)=>part(p,materials.ball,...a),box=(p,...a)=>part(p,materials.unit,...a);
    ball(body,0,0,0,.155,.168,.334,tint,-.18);
    ball(head,0,.047,.014,.118,.156,.125,i%2?'#546b68':'#626f73',.11);
    ball(head,0,.136,.039,.121,.111,.128,'#737a7e');
    box(head,0,.125,.119,.030,.031,.066,'#746960',-.09);
    for(const s of [-1,1]){
      ball(head,s*.056,.15,.066,.014,.014,.016,'#d7af6d');ball(head,s*.063,.15,.066,.006,.009,.009,'#292c2d');
      const wing=node(body,s*.062,.035,.005);wings.push(wing);
      ball(wing,s*.057,-.009,-.018,.146,.048,.237,tint,.12);
      ball(wing,s*.128,-.006,-.062,.16,.026,.195,'#62686c',.11);
      for(const dz of [-.035,.012])box(wing,s*.092,.014,dz,.103,.009,.014,'#434c54',.12);
      const foot=node(base,s*.04,.13,0);feet.push(foot);box(foot,0,-.051,-.005,.013,.09,.018,'#b08075');box(foot,0,-.088,.009,.028,.012,.061,'#b18276');
    }
    for(let f=-2;f<=2;f++){const tail=ball(body,f*.022,-.016,-.208,.061,.024,.19,'#666c72',-.11);tail.rotation.y=-f*.08;}
    birds.push({base,body,head,wings,feet,x,z,phase:'ground',t:0,yaw:i*1.28,dx:4.1+Math.cos(a)*2.0,dz:-4.1+Math.sin(a)*1.85});
  }
  for(const [geo,slots] of batches){
    const mesh=new T.InstancedMesh(geo,coat,slots.length);mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
    slots.forEach(({color},i)=>mesh.setColorAt(i,new T.Color(color)));parts.push({mesh,slots});
  }
  return {update(time,dt,near,weather,px,pz){
    flock.visible=near<56&&weather!=='night';
    for(const {mesh} of parts)mesh.visible=flock.visible;
    if(!flock.visible)return;
    birds.forEach((b,i)=>{
      const ground=b.phase==='ground',nearPlayer=Math.hypot(px-b.x,pz-b.z)<2.25+i*.075;
      if(ground&&(nearPlayer||weather==='rain')){b.phase='out';b.t=0;}
      if(b.phase==='perch'&&!nearPlayer&&weather!=='rain'&&b.t>4.8+i*.38){b.phase='back';b.t=0;}
      b.t+=dt;
      let progress=0,lift=0,flapping=false;
      if(b.phase==='out'||b.phase==='back'){
        const back=b.phase==='back',f=Math.min(1,b.t/(1.9+i*.073)),p=f*f*(3-2*f);
        progress=back?1-p:p;lift=Math.sin(Math.PI*f)*(1.55+.10*i);flapping=true;
        b.yaw=Math.atan2(back?-b.dx:b.dx,back?-b.dz:b.dz);
        if(f===1){b.phase=back?'ground':'perch';b.t=0;}
      }else if(b.phase==='perch')progress=1;
      const x=b.x+progress*b.dx,z=b.z+progress*b.dz;
      b.base.position.set(x,floor(x,z)+.15+lift,z);b.base.rotation.y=b.yaw;
      const peck=flapping?0:Math.pow(Math.max(0,Math.sin(time*2.5+i*1.83)),4);
      b.body.rotation.x=flapping?-.12:peck*.42;b.head.rotation.x=peck*.58;b.head.position.y=.032-peck*.04;
      for(const foot of b.feet)foot.rotation.x=flapping?1.20:0;
      b.wings.forEach((w,j)=>{const s=j?1:-1;w.scale.x=flapping?1.60:1;w.rotation.z=s*(flapping?Math.sin(time*24+i*.9)*.94:-1.1);w.rotation.y=s*(flapping?.05:.74);});
    });
    // Matrices stay relative to the landmark. Its position and yaw are applied once by the renderer.
    flock.updateMatrix();flock.matrixWorld.copy(flock.matrix);
    for(const child of flock.children)child.updateMatrixWorld(true);
    for(const {mesh,slots} of parts){slots.forEach(({n},i)=>mesh.setMatrixAt(i,n.matrixWorld));mesh.instanceMatrix.needsUpdate=true;}
  }};
}
