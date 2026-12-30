import assert from 'node:assert/strict'

// Eye-level positions in the simulator, using the production walking camera.
const views={
  concourse:['gate',-8.6,-80.52,-14.3,-61,.104,1.2],
  roof:['gate',-16.2,-75.7,-21,-53,.321,3],
  runwayglass:['gate',-19.3,-59.75,-15.48,-54.94,.01,1.1],
  kiosk:['gate',-15.23,-64.95,-16.56,-62.49,-.116,2.34],
  queuefront:['gate',-11.75,-68.86,-12.07,-62.31,.09,2],
  stone:['gate',-14.78,-70.18,-11.47,-64.19,-.41,1.9],
  seats:['gate',-22.06,-69.47,-25.91,-67.49,-.194,3],
  cafe:['gate',-23.76,-81.16,-34.1,-86,.028,2],
  boulevard:['gate',-5.2,-79.4,-30.31,-77,.08,5],
  entrancehall:['gate',12.5,-56.18,10.6,-80,.084,3],
  canopy:['entrance',12.5,-45.7,12.5,-58.4,.43,3.1],
  join:['bridge',-12.06,-31.85,-9.17,-27.4,-.046,14.26],
  ramp:['bridge',-11.68,-52.74,-12.38,-41.95,.036,3.2],
  centre:['gate',-12,-77,-12,-54,-.055,0,false],
  start:['gate',-9.8,-77.6,-12,-62,.012,0,false],
  follow:['gate',-9.8,-77.6,-12,-62,.012,.31,true,true,true],
  hall:['gate',-9.3,-75.4,-12.9,-57,.069],
  line:['gate',-13.78,-60,-11.5,-67,-.12,1.25],
  reader:['gate',-12.31,-60.48,-10.97,-62.46,-.154,3.29],
  guests:['gate',-11.12,-67.36,-12,-74.55,-.064,1.4],
  handle:['bridge',-12.85,-43.6,-11.73,-44.87,-.239],
  scan:['gate',-11.95,-61.54,-10.73,-62.43,-.313,3.2],
  lounge:['gate',-20.6,-62.81,-26.91,-66.64,-.115,4],
  sit:['cabin',-1.1,-24.51,-1.94,-23.48,-.59,64],
  stow:['cabin',-1.12,-24.85,-1.86,-23.51,-.56,51.73],
  faces:['gate',-11.11,-67.92,-11.88,-72.85,-.201,1.62],
  aisle:['cabin',-1.11,-26.6,-1.82,-25.26,-.325,64],
  grip:['bridge',-12.59,-41.62,-11.62,-44.56,-.241,.31],
  queue:['gate',-13.2,-60.05,-11.73,-64.73,-.106],
  face:['gate',-12.4,-62.89,-11.76,-65.12,-.14],
  bridge:['bridge',-12,-51,-12,-28,-.044],
  traveller:['bridge',-12.49,-42.05,-11.62,-44.9,-.21],
  portrait:['bridge',-12.32,-43.45,-11.62,-44.82,-.145],
  shops:['gate',-11.8,-70,-16,-87,.063],
  across:['gate',9.65,-78.5,-11.8,-65,.036],
  counter:['gate',-14.2,-65.75,-16.3,-61,-.043],
  junction:['bridge',-12.45,-30.6,-9.2,-27.7,-.08,13],
  sill:['bridge',-9.8,-27.7,-3.06,-27.7,-.069,18.8],
  entry:['cabin',-.56,-27.23,-4.12,-27.78,-.07,20.77],
  seated:['cabin',-1.27,-21.9,-1.94,-25.6,-.16,64],
  cabin:['cabin',-1.2,-27.24,-1.45,-22,-.155,64],
  approach:['apron',9.9,-35.1,-9,-54,.244],
  stairs:['entrance',12.5,-50.8,12.5,-56,.21],
  outside:['apron',-19,-24.9,-7.5,-31,.4],
  airport:['apron',-24.7,-39.8,-3.9,-29,.296]
}

// Read the actual saved seatbacks and aisle, including the final lighting
// pass. This catches a frozen material even if the four dimmers move.
async function seatExposure(png){
  const shot=new Image()
  shot.src='data:image/png;base64,'+png
  await shot.decode()
  const {width:w,height:h}=shot,canvas=new OffscreenCanvas(w,h)
  const ctx=canvas.getContext('2d')
  ctx.drawImage(shot,0,0)
  const {data}=ctx.getImageData(Math.round(.31*w),Math.round(.343*h),Math.round(.371*w),Math.round(.585*h))
  let sum=0
  for(let i=0;i<data.length;i+=4)sum+=data[i]+data[i+1]+data[i+2]
  return +(sum*4/(3*data.length)).toFixed(3)
}

export async function gateView(page,base,records){
  const setting=process.env.GATE_LIGHT
  if(setting!=null)assert.match(setting,/^[0-3]$/)
  const level=setting==null?null:Number(setting)
  for(const model of (process.env.GATE_MODELS||'b748').split(',')){
    const airport=model==='a380'?'circuitJP':'circuit'
    const readings={}
    await page.evaluate(args=>window.boardingScene(...args),[model,airport,process.env.GATE_WEATHER||'day'])
    for(const label of (process.env.GATE_VIEWS?.split(',')||Object.keys(views))){
      const name=model+'-'+label
      // Seek back to the same intermediate step after full output once.
      // A one-way clock, or a stale output left by another view, must fail.
      const elapsed={cold:0,rising:.75,steady:1.5,seek:.75}[label]
      const view=elapsed===undefined?views[label]:[...views.seated.slice(0,6),elapsed]
      assert.ok(view,'Unknown boarding camera '+label)
      const pose=await page.evaluate(([v,level])=>window.boardingFrame(v,{level}),[view,level])
      assert.ok(pose.lighting.external)
      assert.deepEqual(pose.lighting.levels,Array(4).fill(level??3))
      const output=Math.min([0,.185,.49,1][level??3],Math.round(pose.boardTime*120)/180)
      for(const v of pose.lighting.output)assert.ok(Math.abs(v-output)<1e-8,name+' '+v+' vs '+output)
      records[name]=pose
      const png=await page.screenshot({path:base+'/'+name+'.png',timeout:90000})
      if(elapsed!==undefined)readings[label]=pose.exposure=await page.evaluate(seatExposure,png.toString('base64'))
      console.log(name,pose,new Date().toTimeString().slice(0,8))
    }
    const {cold,rising,steady,seek}=readings
    if((level??3)===3&&[cold,rising,steady].every(Number.isFinite))
      assert.ok(cold<rising&&rising<steady,model+' cabin lamps '+JSON.stringify(readings))
    if(Number.isFinite(rising)&&Number.isFinite(seek))
      assert.ok(Math.abs(seek-rising)<.1,model+' cabin seek '+JSON.stringify(readings))
    if(process.env.GATE_ROUTE){
      const result=await page.evaluate(()=>window.gateTrip())
      console.log('apron to flight deck',result)
      records[model+'-route']=result
      await page.screenshot({path:base+'/'+model+'-depart.png',timeout:90000})
    }
  }
}
