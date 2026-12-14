window.hubs={
 names(id){return __mzRegional.sites.filter(s=>s.group===id&&s.door).map(s=>s.key);},
 stock(key){const s=__mzRegional.sites.find(s=>s.key===key);return {cranes:s.model?.cranes?.length,vehicles:s.model?.vehicles?.length,length:s.model?.route?.length};},
 site(key){const s=__mzRegional.sites.find(s=>s.key===key||s.key===key.split("-")[0]);return s&&{door:s.door,visible:s.node?.visible,inside:__mzStreetBounds(o9,s9,.42),clear:__mzDoorClear(o9,s9,0),entry:__mzRegional.door(o9,s9)?.key};},
 state(){return {forward:S9?.transportView?.forward,external:S9?.transportView?.external,x:o9,z:s9,level:a9,interior:C9,ride:S9?.ride,rail:S9?.railway,south:S9?.status,mode:S9?.mode,prompt:S9?.prompt,pos:S9?.position,airport:S9?.airport,stat:__mzLuogang.airfield.stat,action:__mzShownAction?.key};},
 place(...pose){S9.positionAt(...pose);},
 quick(where){__mzAirportQuick(where);},
 photo(from,target,time=11,site='air'){
  // Comparable daytime reference shots, independent of previous QA trip lengths.
  day.select(1);__mzGame.setDaySky('sunny');
  const a=__mzLuogang.airfield;
  const [key,subject]=site.split('/');
  const s=__mzRegional.sites.find(s=>s.key===key);
  const node=key==='south'?U.getObjectByName('合肥南站 · 开卷形站房'):
    subject==='stock'?s.model.stock.root.children[0]:subject?s.model[subject]:null;
  if(s){
   if(subject==='stock')s.track.call(time-12);
   s.model.update(time,{x:s.x,z:s.z,flight:false,distance:0});
  }
  const cv=([u,y,d])=>{
   if(node){const v=node.localToWorld(new __mzTHREE.Vector3(u,y,d));return [v.x,v.y,v.z];}
   if(s){const [x,z]=s.at(u,d);return [x,K(s.x,s.z)+y,z];}
   const [x,z]=site==='air'?a.plan.at(u,d):[u,d];return [x,K(x,z)+y,z];};
  const [x,y,z]=cv(from);
  if(subject==='barge'||subject==='tug'){
    const [cx,cy,cz]=cv([0,0,0]),hit=[];
    U.updateMatrixWorld(true);
    const V=__mzTHREE.Vector3,M=__mzTHREE.Matrix4;
    function mesh(o,mat,id){
     const g=o.geometry,p=g.attributes.position;
     if(!p)return;
     if(!g.boundingSphere)g.computeBoundingSphere();
     const c=g.boundingSphere.center.clone().applyMatrix4(mat);
     if(Math.hypot(c.x-cx,c.z-cz)>g.boundingSphere.radius*mat.getMaxScaleOnAxis()+.2)return;
     const index=g.index,read=i=>new V().fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(mat);
     for(let j=0;j<(index?.count??p.count);j+=3){
      const a=read(j),b=read(j+1),c=read(j+2);
      const t=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
      if(Math.abs(t)<.00002)continue;
      const u=((b.z-c.z)*(cx-c.x)+(c.x-b.x)*(cz-c.z))/t,v=((c.z-a.z)*(cx-c.x)+(a.x-c.x)*(cz-c.z))/t;
      if(u>=0&&v>=0&&u+v<=1){
        const H=u*a.y+v*b.y+(1-u-v)*c.y-cy;
        if(H>-.9)hit.push([Math.round(H*100)/100,o.name,o.parent.name,o.parent.parent?.name,o.material?.color?.getHexString(),id]);
      }
     }
    }
    U.traverseVisible(o=>{
     if(!o.isMesh)return;
     let p=o;while(p){if(p===node)return;p=p.parent;}
     if(!o.isInstancedMesh)mesh(o,o.matrixWorld,0);
     else if(o.count<4000){const m=new M();for(let j=0;j<o.count;j++){o.getMatrixAt(j,m);mesh(o,m.premultiply(o.matrixWorld),j);}}
    });
    window.lastBoatTest=[cx,cy,cz,K(cx,cz),hit.slice(0,16)];
  }
  const camera=_7.clone();camera.position.set(x,y,z);camera.lookAt(...cv(target));
  camera.fov=54;camera.far=5200;camera.updateProjectionMatrix();w7.position.copy(camera.position);
  if(site==='air')a.update({x,z},time,0);
  const size=v7.getSize(new __mzTHREE.Vector2()),scale=v7.getPixelRatio();
  try{
  v7.setPixelRatio(1);v7.setSize(1440,900,false);camera.aspect=1.6;camera.updateProjectionMatrix();
  v7.render(U,camera);
  return v7.domElement.toDataURL('image/jpeg',.94).split(',')[1];
  }finally{v7.setPixelRatio(scale);v7.setSize(size.x,size.y,false);}
 }
};
