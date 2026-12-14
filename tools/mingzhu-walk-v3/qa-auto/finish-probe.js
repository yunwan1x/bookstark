window.finishProbe={
 time(weather){__mzGame.setDaySky(weather);},
 read(){
  const gl=v7.getContext(),{calls,triangles}=v7.info.render,{geometries,textures}=v7.info.memory;
  return {calls,triangles,geometries,textures,programs:v7.info.programs.length,error:gl.getError(),lost:gl.isContextLost(),
   sky:__mzGame.weatherCfg.label,software:renderScale.software,shadows:v7.shadowMap.enabled,
   position:[o9,s9,c9],...window.rasterProbe.status()};
 },
 resolve(){
  const active=!!__mzStreetPass?.active,blend=__mzStreetPass?.blend||0;
  const p=_7.projectionMatrix.elements;
  return {active,blend,center:[p[8],p[9]],restored:v7.getRenderTarget()===null,
    speed:u9,controls:m9.size,error:v7.getContext().getError()};
 },
 bench(){
  const gl=v7.getContext(),pixel=new Uint8Array(4);
  const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  const frames=[];
  for(let i=0;i<4;i++){const t=performance.now();window.qa.tick(1,true);sync();if(i>0)frames.push(performance.now()-t);}
  return frames;
 }
};
