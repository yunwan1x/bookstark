window.guideTest={
  plan(){
    const {plans,forks,stats}=__mzElevated;
    const wrong=[];
    for(const f of forks){
      const node=__mzNavigation.nodes[f.node];
      for(const e of f.exits)if(!node.edges.some(([,s])=>s.way===e.way))wrong.push([f.node,e.way]);
    }
    return {plans,forks,stats,wrong};
  },
  move(id,d=24,weather='sunny'){
    const p=__mzElevated.plans.find(p=>p.id===id);
    const x=p.x-p.dx*d,z=p.z-p.dz*d,heading=Math.atan2(p.dx,p.dz);
    o9=x;s9=z;a9=__mzFill.transit.deckLevel(x,z,p.h,5)??Il(x,z,p.h)??p.h;c9=heading;u9=0;
    __mzSurvey.arrive(x,z);__mzResetView(heading,.002);__mzGame.setDaySky(weather);
    window.qa.tick(24,true);
    const s=__mzElevated.active.get(p);
    return {active:s?.group.visible,dir:s?.group.rotation.y,message:__mzElevated.message,count:__mzElevated.active.size,weather:__mzGame.weather,pos:[o9,s9,a9],cabin:cabinState()};
  },
  capture(id,d,offset,height,fov){
    const p=__mzElevated.plans.find(p=>p.id===id);
    const x=p.x-p.dx*d-p.dz*offset,z=p.z-p.dz*d+p.dx*offset;
    const y=(__mzFill.transit.deckLevel(x,z,p.h,6)??Il(x,z,p.h)??p.h)+K(x,z);
    const saved=[_7.fov,_7.aspect,F9.visible,P9.visible];
    F9.visible=P9.visible=false;
    v7.setPixelRatio(1);v7.setSize(1600,900);
    _7.position.set(x,(offset?p.y:y)+height,z);_7.lookAt(p.x,p.y+4.15,p.z);
    _7.fov=fov;_7.aspect=16/9;_7.updateProjectionMatrix();v7.render(U,_7);
    const jpg=v7.domElement.toDataURL('image/jpeg',.96);
    [_7.fov,_7.aspect,F9.visible,P9.visible]=saved;_7.updateProjectionMatrix();return jpg;
  },
};
Object.assign(window.guideTest,{
  audit(){
    const details=[],old=[a9,o9,s9,c9,u9];let samples=0;
    for(const p of __mzElevated.plazas){
      const {lanes,rows,islands}=p.layout;
      let hits=0,barriers=0;const faults=[];
      const h=Math.atan2(p.dx,p.dz);
      for(const l of lanes){
        let prev;
        for(let m=(rows.length-1)*6;m>=0;m--){
          const i=Math.min(rows.length-2,Math.floor(m/6)),a=rows[i],b=rows[i+1],f=m/6-i;
          const value=k=>a[k]+(b[k]-a[k])*f;
          const v=value('v'),u=value('center')+l.x*(1-value('spread'));
          const x=p.x-u*p.dz-v*p.dx,z=p.z+u*p.dx-v*p.dz;
          const expected=value('level')+Math.max(0,p.y-p.h-K(x,z))*(1-value('spread'));
          a9=prev?.level??expected;
          const level=__mzCanMove(x,z,h,prev);
          if(level===null||!Number.isFinite(level)||Math.abs(level-expected)>.25){
            hits++;
            if(faults.length<7)faults.push({lane:l.x,u,v,x,z,level,expected,site:!!__mzSiteBlocked(x,z,a9,true),gate:__mzElevated.blocked(x,z,a9,true),collider:!!B9.intersectionWithShape({x,y:a9+1,z},{x:0,y:0,z:0,w:1},V9)});
          }
          prev={x,z,y:K(x,z)+expected,level:expected,heading:h,...Cy};
          samples++;
        }
      }
      for(const u of islands){
        const x=p.x-u*p.dz,z=p.z+u*p.dx;
        if(__mzElevated.blocked(x,z,p.y-K(x,z),true))barriers++;
      }
      details.push({name:p.name,id:p.osm,dir:p.flow,count:lanes.length,planned:p.layout.base,span:p.layout.right-p.layout.left,barriers,hits,faults});
    }
    [a9,o9,s9,c9,u9]=old;
    return {details,samples};
  },
  stage(id,index,d){
    const p=__mzElevated.plazas.find(p=>p.osm===id);
    this.target=p;
    const x=index===null?0:p.layout.lanes.at(index).x;
    o9=p.x-p.dx*d-p.dz*x;s9=p.z-p.dz*d+p.dx*x;c9=Math.atan2(p.dx,p.dz);u9=0;
    a9=__mzElevated.level(o9,s9,0,8)??0;
    __mzSurvey.arrive(o9,s9);__mzResetView(c9,.003);window.qa.tick(15,true);
    return this.progress();
  },
  progress(){
    const p=this.target,x=o9-p.x,z=s9-p.z;
    return {v:-p.dx*x-p.dz*z,u:-p.dz*x+p.dx*z,level:a9,speed:u9,cabin:__mzCabinOn,paid:__mzDispatch.state.cash};
  },
});
window.guideTest.space=()=>__mzElevated.plazas.map(p=>{
  const check={osm:p.osm,name:p.name,flow:p.flow,low:Infinity,high:-Infinity,obstacles:[]};
  for(let side of [-1,1])for(let d=1;d<48;d+=2){
    const u=side*d;
    for(let v=-18;v<=18;v+=9){
      const x=p.x-p.dz*u-p.dx*v,z=p.z+p.dx*u-p.dz*v,diff=K(x,z)-p.y;
      check.low=Math.min(check.low,diff);check.high=Math.max(check.high,diff);
      const near=__mzNavigation.nearby({x,z},s=>s.way!==p.way&&s.type!=='motorway_link',null,1)[0];
      const obs=__mzAtlas.waterAt(x,z)?'water':__mzFill.blocked(x,z,0,true)?'bldg':near&&near.gap<(near.s.type==='motorway'?9:6)?[near.s.way,near.s.type,near.s.name,near.gap]:null;
      if(obs){check.obstacles.push([u,v,obs]);break;}
    }
  }
  return check;
});
window.guideTest.cross=function(id){
  const p=__mzElevated.plazas.find(item=>item.osm===id);
  const sample=v=>{
    const r=p.layout.rows.find(t=>t.v===v);
    return [p.x-p.dx*v-p.dz*r.center,p.z-p.dz*v+p.dx*r.center];
  };
  this.target=p;
  const from=sample(63),to=sample(-63);
  o9=from[0];s9=from[1];a9=__mzElevated.level(o9,s9,2,12)??0;
  c9=Math.atan2(p.dx,p.dz);u9=0;
  __mzSurvey.arrive(o9,s9);__mzResetView(c9,.003);window.qa.tick(5);
  __mzStartAuto({text:p.name,task:true,coords:to});
  let start=__mzAuto.active,ticks=0,peak=0,atGate,slow=0;
  while(__mzAuto.active&&ticks<1000){
    window.qa.tick(1);ticks++;
    const c=this.progress();
    if(Math.abs(c.v)<10){peak=Math.max(peak,Math.abs(c.speed));if(!atGate||Math.abs(c.v)<Math.abs(atGate.v))atGate=c;}
    if(Math.abs(c.speed)<.01)slow++;
  }
  const gap=Math.hypot(to[0]-o9,to[1]-s9);
  const result={id,start,ticks,atGate,slow,peak,gap,active:__mzAuto.active,end:this.progress()};
  __mzStopAuto();return result;
};
