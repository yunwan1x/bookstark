window.coverProbe={
  roads(){return __mzFlyover.zones.filter(r=>r[0]==='road'&&!String(r[1]).startsWith('yard-')).map(r=>[r[1],r[3],__mzFlyover.width(r),r[5]]);},
  mapped(){return __mzCover.mapped;},
  async ready(){return await __mzCover.ready;},
  read(x,z){
    const a=[...__mzCover.active.values()],results=[0,0,0],meshes=[0,0,0],bad=[];
    const species={};
    let grass=0,trees=0,hash=0;
    for(const tile of a){
      for(let i=0;i<3;i++)results[i]+=tile.coverage[i];
      for(const m of tile.group.children){
        if(m.name.startsWith('卫星地表'))meshes[0]++;
        if(!m.isInstancedMesh)continue;
        const mat=m.instanceMatrix.array;
        if(m.name==='田间作物与野草'){grass+=m.count;meshes[2]++;}
        else{trees+=m.count;meshes[1]++;species[m.name]=(species[m.name]??0)+m.count;}
        for(let i=0;i<mat.length;i+=16){
          const X=mat[i+12],Z=mat[i+14],c=__mzCover.at(X,Z);
          if((!c||m.name!=='田间作物与野草'&&c>4)&&bad.length<6)bad.push([X,Z,c]);
          hash=(hash+Math.imul(Math.round(X*100),Math.round(Z*100)))|0;
        }
      }
    }
    return {x,z,y:K(x,z),inBounds:__mzStreetBounds(x,z,.55),value:__mzCover.at(x,z),active:a.length,
      results,trees,grass,hash,bad,meshes,species,pending:__mzCover.pending,visible:__mzCover.root.visible,
      shared:__mzCover===__mzFlyover.cover,painted:__mzCover.painted};
  },
  check(){
    let count=0,fail=0,missed=[];
    for(const r of __mzFlyover.zones)if(r[0]==='road'){
      let [a,b]=r[5][0];
      for(const [X,Z] of r[5]){
        const n=Math.max(1,Math.ceil(Math.hypot(X-a,Z-b)/2));
        for(let i=1;i<=n;i++){
          const x=a+(X-a)*i/n,z=b+(Z-b)*i/n;
          count++;if(__mzCover.at(x,z)){fail++;if(missed.length<5)missed.push([r[1],r[2],r[3],x,z]);}
        }
        a=X;b=Z;
      }
    }
    return {count,fail,missed,protected:[[0,0],[606,-79],[-4844,-6614.7],[7302,-2356.5],[90000,0]].map(([x,z])=>__mzCover.at(x,z))};
  },
  move(x,z){
    o9=x;s9=z;a9=0;c9=0;u9=0;
    __mzSurvey.arrive(x,z);__mzResetView(c9,0);__mzGame.setDaySky('sunny');
    window.qa.tick(60,true);
    return this.read(x,z);
  },
  view(x,z,h,dx,dz,rise=0,fov=55,hide=false){
    const saved=[_7.fov,_7.aspect,F9.visible,P9.visible,__mzCover.root.visible];
    F9.visible=P9.visible=false;
    if(hide)__mzCover.root.visible=false;
    v7.setPixelRatio(1);v7.setSize(1440,810);
    _7.position.set(x,K(x,z)+h,z);_7.lookAt(x+dx,K(x+dx,z+dz)+rise,z+dz);
    _7.fov=fov;_7.aspect=16/9;_7.updateProjectionMatrix();v7.render(U,_7);
    const jpg=v7.domElement.toDataURL('image/jpeg',.94);
    [_7.fov,_7.aspect,F9.visible,P9.visible,__mzCover.root.visible]=saved;_7.updateProjectionMatrix();return jpg;
  }
};
