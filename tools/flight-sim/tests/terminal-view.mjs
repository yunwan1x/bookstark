import {appendFile} from 'node:fs/promises'

// Reproducible eye-level captures using the production camera and geometry.
const poses={
  'lamp':[1,8.95,102.695,7.658,104.23,-.431],
  'lead':[1,12.829,102.32,10,105.085,-.204],
  'taxi-back':[1,20.27,102.24,23.4,105.22,-.182],
  'bus-wide':[1,-15.77,99.96,-19.82,105.2,-.115],
  'front-door':[1,8.77,102.49,9.7,105.01,-.288],
  'ramp':[1,-31.17,102.62,-54.66,109.05,-.035],
  'taxi-front':[1,13.45,101.25,9.75,105.085,-.158],
  'taxi-profile':[1,16.6,100.48,16.6,105.085,-.151],
  'taxi-rear':[1,26.86,101.71,30.65,105.085,-.162],
  'taxi-wheel':[1,11.7,102.55,10.74,104.19,-.524],
  queue:[1,50.3,101.45,40,105,-.067],
  dropoff:[2,13.57,100.93,8,104.79,-.135],
  'drop-near':[2,-10.7,101.4,-6.52,104.79,-.153],
  road:[1,-1.55,101.4,5.48,109.32,-.032],
  canopy:[2,-18.35,99,-31,103,.12],
  'bus-cab':[1,-13.82,101.3,-19.8,105.2,-.012],
  'bus-door':[1,-19.4,100.1,-19.8,104.12,-.025],
  'bus-tail':[1,-32.27,100.82,-26,105,-.02],
  garage:[0,3,29,24,29,-.023],
  'car-bay':[0,3.25,31,7.54,35,-.123],
  'train-door':[0,13,60.2,19.1,56,-.035],
  'rail-cab':[0,-.44,60.66,-4.9,55.67,-.058],
  curb:[2,1.3,100.5,-17,95,.097],
  departures:[2,1.2,94.5,-3,64,.066],
  counters:[2,0,72.3,6,60,.012],
  kiosk:[2,.15,79,2.1,76,-.117],
  security:[2,0,54.8,.66,47,-.022],
  border:[2,.1,41,-1.21,35,.039],
  mall:[2,0,16.7,-26,20,.052],
  retail:[2,-16,16,-16.8,23,.026],
  duty:[2,-16,21.5,-23,28.6,-.059],
  food:[2,12.5,21.4,13.76,30,-.024],
  club:[2,-41,21,-45,23,-.026],
  pier:[2,45,9.36,47.8,2,.01],
  belt:[2,1.2,12,32,12,-.042],
  junction:[2,-1,6.4,1,-20,.075],
  stairs:[2,25.83,17.5,26.84,26.5,-.245],
  lift:[2,-36,78,-35.95,72,-.089],
  immigration:[1,1.51,33.4,-.79,38,-.061],
  luggage:[1,2,44,14.3,50,-.114],
  claim:[1,6.5,48.15,9.5,50.29,-.212],
  customs:[1,.2,60.4,1.21,66,.016],
  arrivals:[1,-.18,72,6,88,.037],
  pickup:[1,18,99,34,105,-.015],
  bus:[1,-21,99,-34,105,.01],
  rail:[0,0,82,-6.4,69,-.012],
  train:[0,0,60,12,56,-.033],
  parking:[0,0,38,13,25,-.021],
  link:[2,0,-12,0,20,.071],
  terminal:[2,0,90,-3,59,.035,true]
}
export async function terminalView(p,base,records){
  const model=process.env.TERMINAL_MODEL||'b748'
  await p.evaluate(x=>window.boardingScene(...x),[model,model==='a380'?'circuitJP':'circuit',process.env.GATE_WEATHER||'day'])
  // Prime shadow maps and glass before the first reflection lookup.
  await p.evaluate(()=>window.walkFrame('curb',0,{time:4.25}).then(()=>true))
  const run=process.env.TERMINAL_DRIVE_BY==='1'
  const transfer=process.env.TERMINAL_SEQUENCE==='transfer'
  const shots=transfer||run?Array.from({length:transfer?48:40},(_,i)=>'frame-'+String(i).padStart(2,'0')):
    process.env.TERMINAL_VIEWS?.split(',')||Object.keys(poses)
  for(const [i,key] of shots.entries()){
    // Follow the same traffic at fixed simulation times. The observer
    // stays on the waiting strip between the two nearest bollards.
    const n=Number(key.slice(6)),t=3.28+(transfer?Math.min(n,23):i)/12
    const u=-22+5.35*t
    const pose=transfer&&n>=24?[...poses.claim,false,1.18+(n-24)/12]:
      run||transfer?[1,3.49,102.19,1.1+.84*u,109.06,-.088,false,t]:poses[key]
    records[key]=await p.evaluate(async ([level,u,d,x,z,pitch,ui=false,time=4.25])=>{
      document.querySelector('#app').classList.toggle('clean',!ui)
      const yaw=Math.atan2(x-u,z-d)
      const {walk:w}=await window.walkFrame(d<0?'gate':'curb',0,{level,x:u-12,z:-92-d,first:true,
        yaw,facing:yaw,pitch,height:[-4.8,0,5.6][level],boardTime:12,time})
      return {level,x:w.x,z:w.z,yaw:w.yaw,pitch:w.pitch,zone:w.zone,time:w.time}
    },pose)
    await p.screenshot({path:base+'/'+key+'.png',timeout:160000})
    await appendFile(base+'/captures.ndjson',JSON.stringify({key,model,weather:process.env.GATE_WEATHER||'day',...records[key]})+'\n')
    console.log(key,records[key].zone,new Date().toTimeString().slice(0,8))
  }
}
