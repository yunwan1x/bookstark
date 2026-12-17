// Both the GPU rain and reflective pavement use the same local deck and canopy cross sections.
const deckGrid=new Map(),deckSegments=[],cell=(x,z)=>Math.floor(x/64)+','+Math.floor(z/64);
export const roof={line:{value:new Float32Array([0,0,1,0])},size:{value:new Float32Array([0,0,-10000])},gate:{value:0}};
export const shelterGLSL=`
uniform vec4 roofLine; uniform vec3 roofSize; uniform float gateLevel;
float sheltered(vec3 p){
 vec2 d=p.xz-roofLine.xy,axis=roofLine.zw;
 float deck=step(abs(dot(d,axis)),roofSize.x)*step(abs(dot(d,vec2(axis.y,-axis.x))),roofSize.y)*step(p.y,roofSize.z);
 vec2 g=p.xz-vec2(628.05,-32.16);
 float gate=step(abs(g.x),1.29)*step(abs(g.y),1.15)*step(p.y,gateLevel+2.2);
 vec2 booth=p.xz-vec2(629.4,-36.85);
 float eaves=step(abs(booth.x),2.16)*step(abs(booth.y),1.99)*step(p.y,gateLevel+3.7);
 return max(deck,max(gate,eaves));
}`;
export function noteDeck(s,u,width,along,len,ground,main,id){
  const dx=(u.x-s.x)/len,dz=(u.z-s.z)/len;
  const a={x:s.x,z:s.z,y:ground(s.x,s.z)+s.rise,dy:ground(u.x,u.z)+u.rise-ground(s.x,s.z)-s.rise,
    dx,dz,len,along,w:width/2,main,id};const pad=a.w+32;
  deckSegments.push(a);
  for(let ix=Math.floor((Math.min(s.x,u.x)-pad)/64);ix<=Math.floor((Math.max(s.x,u.x)+pad)/64);ix++)
    for(let iz=Math.floor((Math.min(s.z,u.z)-pad)/64);iz<=Math.floor((Math.max(s.z,u.z)+pad)/64);iz++){
      const key=ix+','+iz;if(!deckGrid.has(key))deckGrid.set(key,[]);deckGrid.get(key).push(a);}
}
export function bridgeLightSites(ground,beamDepth){
  const sites=[];
  for(const a of deckSegments){
    const station=(spacing,offset,emit)=>{
      for(let along=Math.ceil((a.along-offset)/spacing)*spacing+offset;along<a.along+a.len-.0001;along+=spacing){
        const d=along-a.along,y=a.y+a.dy*d/a.len,x=a.x+a.dx*d,z=a.z+a.dz*d;
        if(y-ground(x,z)>3.4)emit(x,z,y,Math.floor(along/spacing)%2===0?1:-1);
      }
    };
    station(21,9,(x,z,floor,side)=>{
      const beam=a.main?beamDepth(z):0;
      if(floor-beam-ground(x,z)<3.4)return;
      sites.push({x:x+a.dz*side*a.w*.43,y:floor-.58-beam,z:z-a.dx*side*a.w*.43,
        yaw:Math.atan2(a.dx,a.dz),kind:'underpass',floor,housing:true});
    });
    const wide=a.w>=9.5,ramp=a.w<3.8;
    station(wide?36:ramp?26:32,16,(x,z,floor,side)=>{
      for(const edge of wide?[-1,1]:[side]){
      const offset=(a.w-.34)*edge,base={x:x+a.dz*offset,y:floor+.09,z:z-a.dx*offset};
      const nx=-a.dz*edge,nz=a.dx*edge;
      const reach=ramp?1.16:wide?2.35:1.85;
      sites.push({x:base.x+nx*reach,y:floor+(ramp?6.1:wide?9.75:7.6),z:base.z+nz*reach,
        base,yaw:Math.atan2(nx,nz),kind:'deck',floor,housing:true});
      }
    });
  }
  return sites;
}
export function deckAt(x,z,y,overhead=false){
  let best=null,min=Infinity;
  for(const a of deckGrid.get(cell(x,z))??[]){
    const rx=x-a.x,rz=z-a.z,q=rx*a.dx+rz*a.dz,side=rx*a.dz-rz*a.dx;
    const height=a.y+a.dy*Math.max(0,Math.min(1,q/a.len));
    if(overhead&&height<y+1.25)continue;
    const dist=Math.hypot(side,Math.max(-q,q-a.len,0));
    const score=dist+(y===undefined?0:Math.abs(height-y)*.17);
    if(score>=min)continue;min=score;
    best={a,q,side,dist,height,chain:a.along+q};
  }return best;
}
export function streetShelter(T,scene,m,ground,audio){
  roof.gate.value=ground(628.05,-32.16);
  const drips=new T.InstancedMesh(m.ball,new T.MeshBasicMaterial({color:0xa4c8ca,transparent:true,opacity:.47,depthWrite:false}),36);
  drips.frustumCulled=false;drips.name='桥沿落水';scene.add(drips);const matrix=new T.Object3D(),traces=new WeakMap();
  let lastNote=-4;
  function axle(id,x,z,y,t,under,distance,known){
    const h=known??deckAt(x,z,y),old=traces.get(id);
    if(!h||h.dist>h.a.w+.45||Math.abs(y-h.height)>1.45){traces.delete(id);return;}
    const index=Math.floor((h.chain-11)/37);
    if(old&&old.road===h.a.id&&old.index!==index&&t-old.t<1&&Math.hypot(x-old.x,z-old.z)<12&&Math.abs(old.chain-h.chain)<12&&t-lastNote>.25){
      audio.bridgeJoint(under,1-Math.min(.94,distance/56));lastNote=t;
    }
    traces.set(id,{index,chain:h.chain,x,z,t,road:h.a.id});
  }
  const player={};
  return (x,z,y,t,rain,driving,traffic)=>{
    const travelDeck=deckAt(x,z,y),h=deckAt(x,z,y,true)??travelDeck,a=h?.a;
    if(a){roof.line.value.set([a.x+a.dx*a.len/2,a.z+a.dz*a.len/2,a.dx,a.dz]);roof.size.value.set([a.len/2+.04,a.w,h.height-.4]);}
    else roof.size.value[2]=-10000;
    const under=a&&h.dist<a.w&&y<h.height-1.7,gate=(Math.abs(x-628.05)<1.29&&Math.abs(z+32.16)<1.15)||(Math.abs(x-629.4)<2.16&&Math.abs(z+36.85)<1.99);
    if(driving)axle(player,x,z,y,t,false,0,travelDeck);else traces.delete(player);
    if(a&&under)for(const {actor} of traffic){const p=actor.position;if(!p||p.speed<.4)continue;const d=Math.hypot(p.x-x,p.z-z);if(d<50)axle(actor,p.x,p.z,p.y,t,true,d);}
    drips.visible=!!(rain&&a&&h.dist<a.w+20&&h.height-ground(x,z)>2);
    if(drips.visible){let count=0;const near=Math.round((h.chain-4)/13);
      for(const j of [near-2,near-1,near,near+1,near+2]){if((j%3+3)%3!==1)continue;
        const q=j*13+4-a.along;if(q<0||q>a.len)continue;
        for(const sign of [-1,1]){const cx=a.x+a.dx*q+sign*(a.w+.05)*a.dz,cz=a.z+a.dz*q-sign*(a.w+.05)*a.dx,base=ground(cx,cz),span=a.y+a.dy*q/a.len-base-.3;
          for(let i=0;i<8&&count<36;i++){const f=(t*1.22+i*.127)%1;matrix.position.set(cx+.035*Math.sin(i*17),base+.10+span*(1-f*f),cz+i*.017);
            matrix.scale.set(.026,.13+.37*f,.026);matrix.updateMatrix();drips.setMatrixAt(count++,matrix.matrix);}}}
      drips.count=count;drips.instanceMatrix.needsUpdate=true;}
    return gate?'gateRoof':under?'underDeck':'';
  };
}
