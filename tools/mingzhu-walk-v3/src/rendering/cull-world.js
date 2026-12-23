function __mzCullWorld(viewX=o9,viewZ=s9,overview=f9){
    const low=__mzLowDetail();
    let e=(overview?2600:low?335:x7?520:960)+6;
    __mzCullWanzhiParking(viewX,viewZ,e);
    __mzCullFameMuseum(viewX,viewZ,e);
    for(let[t,[n,r,i=e]]of W){
      let a=Math.min(i,e,t.userData.facadeDetail&&(x7||overview)?270:Infinity);
      t.visible=(viewX-n)**2+(viewZ-r)**2<a*a
    }
    for(let e of N7)xbt(e,viewX,viewZ,overview);
    syncShangzeCaps();
    for(let{mesh:e,parts:t}of ybt){
      let n=0;
      for(let p of t){
        let vis=xbt(p,viewX,viewZ,overview);
        n+=+vis;
        p.mesh.visible=!1;
      }
      e.visible=n>0;
    }
    let smallLim=overview?1400:low?160:x7?240:440,bigLim=overview?2600:low?365:x7?520:920;
    for(let item of __mzExtraCull){
      let lim=(item.radius<18?smallLim:bigLim)+item.radius;
      item.obj.visible=(viewX-item.x)**2+(viewZ-item.z)**2<lim*lim;
    }
}