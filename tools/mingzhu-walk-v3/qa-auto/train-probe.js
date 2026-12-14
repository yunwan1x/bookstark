window.platformTest={
 get(){return {...E9.station,signal:E9.qaSignal(),action:H('ride').textContent,guide:H('metro-open').innerText};},
 wait(direction,name){
  for(let n=0;n<1800;n++){
   const s=E9.qaSignal();
   if(name?s.leave&&E9.station.name===name:s.board===direction)break;
   window.qa.tick(5);
  }
  return this.get();
 },
 position(at){E9.qaPosition(at);window.qa.tick(3);return this.get();},
 leg(){return __mzStations.controls.path(E9.station,'明珠广场')?.[0];}
};
