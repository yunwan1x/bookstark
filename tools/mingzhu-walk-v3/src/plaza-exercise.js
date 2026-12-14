function fanGeometry(T){
  const vertices=[],colors=[],ink=new T.Color();
  for(let i=0;i<16;i++){
    const a=-1.24+i*2.48/16,b=a+2.48/16;
    const point=(angle,r,depth)=>[Math.sin(angle)*r,-Math.cos(angle)*r,depth];
    const pleat=i%2?.019:0,next=(i+1)%2?.019:0;
    const tri=(p,q,r,color)=>{vertices.push(...p,...q,...r);ink.set(color);for(let j=0;j<3;j++)colors.push(ink.r,ink.g,ink.b);};
    const A=point(a,.086,0),B=point(b,.086,0),C=point(a,.38,pleat),D=point(b,.38,next);
    const red=i%2?'#a13d34':'#ce5950';tri(A,C,D,red);tri(A,D,B,red);
    tri([0,0,0],point(a,.31,pleat+.002),point(a+.013,.31,pleat+.002),'#d6b678');
    tri(point(a,.33,pleat+.001),point(b,.33,next+.001),point(b,.346,next+.001),'#dfad6d');
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();return geometry;
}
export function fanExercise(k,{T,root,materials,seated,floor,coachPlayer}){
  const template=fanGeometry(T),paper=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.89});
  const cast=[[0,-2.65,2],[-1.35,-.45,0],[1.35,-.45,3],[-2.20,1.35,1],[.25,1.35,0],[2.68,1.35,2]].map(([x,z,style],i)=>{
    const person=seated(style);person.group.name=i?'跟练居民'+i:'扇舞领队';person.group.rotation.y=i?Math.PI:0;
    person.group.position.set(x,floor(x,z)+.14,z);root.add(person.group);
    const fan=new T.Mesh(template,paper);fan.name='折扇'+i;fan.position.set(0,-.24,0);fan.castShadow=true;
    person.rig.forearmR.add(fan);return {person,fan};
  });
  k.box(-2.51,.41,-2.46,.42,.54,.33,'#545650');k.solid(-2.51,-2.46,.21,.17,.72);
  for(const y of [.30,.53])k.cyl(-2.51,y,-2.284,.20,.02,.20,'#333d39',0,Math.PI/2);
  for(const side of [-1,1])for(let j=0;j<3;j++)k.box(side*3.24,.15,-1.9+j*1.8,.12,.018,.68,'#bea888');
  function sweep(rig,t){
    const a=Math.sin(t*1.12),b=Math.cos(t*1.12);
    rig.armR.rotation.x=-.91-.66*a;rig.armR.rotation.z=(.59+.57*b);rig.forearmR.rotation.x=-.56+.34*b;
    rig.armL.rotation.x=-.42+.36*a;rig.armL.rotation.z=(-.41+.27*a);rig.forearmL.rotation.x=-.52-.28*b;
    rig.torso.rotation.y=.28*b;rig.head.rotation.y=.15*b;rig.torso.rotation.z=.055*a;
  }
  let joined=false,start=0,now=0,wet=false,anchor;
  const near=(x,z)=>!wet&&Math.abs(x)<2.1&&z>2.3&&z<5.8;
  return {near,label:()=>joined?'结束跟练':'跟练广场扇舞',leave(){joined=false;},
    use(toast){joined=!joined;if(joined){start=now;anchor=null;}
      toast(joined?'跟上领队的动作':'已结束跟练',joined?'抬臂、转身、收扇。走开可随时结束。':'广场舞队会继续排练。');},
    update(t,dt,distance,weather,x,z,driving){
      wet=weather==='rain';now=t;
      if(joined){anchor??=[x,z];if(!near(x,z)||driving||Math.hypot(x-anchor[0],z-anchor[1])>.70||t-start>=22)joined=false;}
      for(const [i,{person,fan}] of cast.entries()){
        person.group.visible=distance<53;if(!person.group.visible)continue;
        const phase=t-i*.16;
        person.pose({time:t,walk:0,stride:0});
        if(wet){fan.scale.x=.18;person.rig.forearmR.rotation.x=-.71;}
        else {fan.scale.x=.70+.30*Math.cos(phase*1.12);fan.rotation.z=.48*Math.sin(phase*1.12);sweep(person.rig,phase);}
      }
      if(joined)coachPlayer(rig=>sweep(rig,t-.22),template,paper,t);
    }};
}
