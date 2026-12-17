// Reusable formwork travels between the ground cradle and the fourth-floor roof deck.
export function constructionLift({T,root,materials,k,floor,arm,trolley,cable,hook,tx,tz}){
  const from={yaw:-1.16,reach:17},to={yaw:-.36,reach:20};
  const station=({yaw,reach})=>[tx+Math.cos(yaw)*reach,tz-Math.sin(yaw)*reach];
  const [gx,gz]=station(from),[rx,rz]=station(to);
  const ground=floor(gx,gz)+.53,roof=floor(17,4)+12.61,clear=17.65,slingHeight=1.57;
  for(const x of [-.86,.86]){
    k.box(gx+x,.30,gz,.24,.30,1.66,'#87795f');k.box(rx+x,12.50,rz,.24,.16,1.66,'#937f66');
  }
  k.solid(gx,gz,1.39,.81,.53);
  const load=new T.Group();load.name='吊运中的周转模板';root.add(load);
  const boxes=[],colors=[],tmp=new T.Object3D();
  function plank(x,y,z,w,h,d,color){
    tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.updateMatrix();boxes.push(tmp.matrix.clone());colors.push(color);
  }
  for(let i=0;i<4;i++){
    plank(0,.05+i*.105,0,2.48,.072,1.22,i%2?'#b19372':'#bd9b6c');
    for(const x of [-.94,.94])plank(x,.092+i*.105,0,.09,.04,1.25,'#766c59');
  }
  for(const x of [-.84,.84])plank(x,.24,0,.083,.49,1.25,'#58686a');
  const shape=new T.InstancedMesh(materials.unit,new T.MeshStandardMaterial({roughness:.84}),boxes.length);
  boxes.forEach((m,i)=>{shape.setMatrixAt(i,m);shape.setColorAt(i,new T.Color(colors[i]));});
  shape.castShadow=shape.receiveShadow=true;load.add(shape);
  const sling=new T.Group();sling.name='四点吊索';load.add(sling);
  const line=new T.MeshStandardMaterial({color:0x676a61,roughness:.77});
  for(const x of [-.84,.84])for(const z of [-.61,.61]){
    const h=slingHeight-.46,len=Math.hypot(x,h,z),wire=new T.Mesh(materials.round,line);
    wire.position.set(x/2,.46+h/2,z/2);wire.rotation.set(Math.acos(h/len),Math.atan2(-x,-z),0,'YXZ');
    wire.scale.set(.039,len,.039);sling.add(wire);
  }
  arm.name='塔吊回转臂';hook.name='吊钩';
  const blend=(a,b,p)=>a+(b-a)*p,curve=p=>{p=Math.max(0,Math.min(1,p));return p*p*(3-2*p);};
  return time=>{
    // The return trip retrieves the same stack. Both end points have a dwell for the signaller.
    const phase=(time%68+68)%68,returning=phase>34,t=returning?68-phase:phase;
    const transfer=curve((t-11)/11),up=curve((t-3)/8),down=curve((t-22)/8);
    const y=blend(blend(ground,clear,up),roof,down);
    arm.rotation.y=blend(from.yaw,to.yaw,transfer);
    const reach=blend(from.reach,to.reach,transfer);trolley.position.x=cable.position.x=hook.position.x=reach;
    const wx=tx+Math.cos(arm.rotation.y)*reach,wz=tz-Math.sin(arm.rotation.y)*reach;
    load.position.set(wx,y,wz);load.rotation.y=arm.rotation.y+.5;
    const released=t<1.7||t>31.7;
    const slack=t<3?1-curve(t/3):t>30?curve((t-30)/4):0;
    const hookY=y+slingHeight+slack*1.85,length=arm.position.y-hookY-.48;
    cable.scale.set(.034,length,.034);cable.position.y=-length/2-.40;hook.position.y=hookY-arm.position.y;
    // Folded slings stay with the panels while the hook is detached.
    sling.scale.y=released?.30:1-slack*.69;
    return {signal:t<5||t>29,returning};
  };
}
