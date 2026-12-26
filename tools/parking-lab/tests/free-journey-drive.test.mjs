import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {floorY} from '../src/scenes/free/network.js'
import {createState,shiftGear,step} from '../src/physics/motor.js'
import {curvature,assess} from '../src/physics/physics.js'

const {cos,sin,abs,hypot,PI}=Math
const dt=1/30,east=PI/2,south=PI,west=3*PI/2
const clamp=v=>Math.max(0,Math.min(1,v))

// A single car from departure to re-parking. Disable NPC motion and signal
// phases for this road clearance test. Signal poles, gates, changing parking
// occupancy, all static bodies and the local obstacle query remain live.
function journey(car,route,t){
  const layout=freeLayout(car,false,[],{getItem:()=>'{"seed":33}',setItem(){}})
  const s=createState(layout,car),{session,net}=layout
  session.traffic.update=()=>{}
  layout.advance(s,0)
  const axle=car.l/2-car.rear
  const rear=()=>({x:s.pose.x-axle*sin(s.pose.yaw),z:s.pose.z+axle*cos(s.pose.yaw)})
  const down=new Set(),passed=new Set(),roads=new Set()
  let gap=Infinity,peak=0,climb=0,descent=0
  const position=()=>[s.gear,s.pose.x,s.pose.z,s.pose.yaw*180/PI,s.wheel,s.v,s.gap]
    .map(v=>typeof v==='string'?v:v.toFixed(3)).join(' ')
  function frame(target,gas=0,brake=1){
    const before=s.pose,previousSpeed=s.v
    layout.advance(s,dt)
    const hit=step(s,layout,car,{target,held:true,gas,brake,creep:true,physicalContact:true},dt)
    if(hit!=null||s.hit||s.rigid||!(s.gap>0))assert.fail(position()+' '+JSON.stringify(s.contact))
    const p=s.pose,d=dt*Math.max(abs(previousSpeed),abs(s.v))
    // Body centre describes a slightly longer arc than the rear axle.
    if(hypot(p.x-before.x,p.y-before.y,p.z-before.z)>1.2*d+.001||abs(p.yaw-before.yaw)>.26*d+.0001)
      assert.fail('Discontinuous motion at '+position())
    gap=Math.min(gap,s.gap)
    peak=Math.max(peak,p.y)
    climb=Math.max(climb,p.gradeAngle)
    descent=Math.min(descent,p.gradeAngle)
    roads.add(session.info.road.id)
    for(const g of session.gates){
      if(layout.obstacles.includes(g.box))down.add(g.side)
      if(abs(p.x-g.box.x)<.14&&abs(p.z-g.box.z)<1){
        assert.ok(g.angle===1&&down.has(g.side))
        passed.add(g.side)
      }
    }
  }
  // Invert the car's own steering calibration. The normal steering rack
  // rate and brake response apply throughout, including stationary turns.
  function wheel(k){
    if(!k)return 0
    let lo=-car.lock,hi=car.lock
    for(let j=0;j<16;j++){
      const mid=(lo+hi)/2
      if(curvature(car,mid)<k)lo=mid
      else hi=mid
    }
    return (lo+hi)/2
  }
  function shift(gear){
    assert.equal(abs(s.v),0)
    frame(s.wheel)
    assert.equal(shiftGear(s,gear,false,true),undefined)
  }
  function go(gear,remaining,demand,limit=1.3){
    if(s.gear!==gear)shift(gear)
    const target=demand()
    for(let j=0;j<110&&s.wheel!==target;j++)frame(target)
    assert.equal(s.wheel,target)
    const variable=typeof limit==='function'
    const timeout=Math.ceil((remaining()/(variable?4:limit)*2+12)/dt)
    for(let i=0;i<timeout;i++){
      const d=remaining()
      if(d<.012&&!s.v)break
      const aim=d<.012?0:Math.min(variable?limit():limit,Math.sqrt(1.86*d))
      const error=aim-abs(s.v)
      frame(demand(),clamp(error*1.1),aim?clamp(-error*1.7):1)
    }
    assert.ok(!s.v&&abs(remaining())<.06,'Missed stop at '+position())
  }
  // All waypoints refer to the rear axle. Track a point ahead on the
  // desired line (behind in reverse) and stop on its perpendicular.
  function straight(gear,x,z,yaw,limit){
    const a=sin(yaw),b=cos(yaw),sign=gear==='R'?-1:1
    const left=()=>sign*((x-rear().x)*a-(z-rear().z)*b)
    go(gear,left,()=>{
      const lateral=(x-rear().x)*b+(z-rear().z)*a
      const delta=yaw-s.pose.yaw,L=limit>4?13:3.8
      return wheel(2*(lateral*cos(delta)+sign*L*sin(delta))/(L*L+lateral*lateral))
    },limit)
  }
  function turn(gear,radius,yaw){
    const dir=Math.sign(yaw-s.pose.yaw)
    const hold=wheel((gear==='R'?-dir:dir)/radius)
    go(gear,()=>dir*radius*(yaw-s.pose.yaw),()=>hold)
  }
  function toward(target){
    const p=rear(),x=target.x-p.x,z=target.z-p.z
    return wheel(2*(x*cos(s.pose.yaw)+z*sin(s.pose.yaw))/(x*x+z*z))
  }
  function follow(road,end,offset,limit,dir=1){
    const station=()=>{
      const p=rear(),q=net.nearest(p.x,p.z,s.pose.y)
      if(q?.road!==road)assert.fail('Off '+road.id+' at '+position())
      return q.s
    }
    go('D',()=>dir*(end-station()),()=>{
      const at=station()+dir*3.6
      return toward(road.pose(at,offset(at)))
    },limit)
  }
  function motorway(){
    // Overlapping exit, rest and main lanes have the same graph endpoints.
    // Track the chosen lane across each junction using the measured vehicle
    // position. This only moves the look-ahead point, never the car.
    let length=0,progress=8
    const legs=['qingToll','merge','G3','serviceLane','G40','emergencyLane','G40north',
      'leave','tollApproach','binToll'].map(id=>{
      const road=net.get(id),start=length
      const speed=road.kind==='toll'?5:road.kind==='service'?5.2:road.custom?13:23
      length+=road.length
      return {road,start,end:length,speed,site:net.express.sites.find(site=>site.road===road)}
    })
    function point(d){
      const {road,start}=legs.findLast(l=>l.start<=d)
      return road.drivePose?.(d-start)??road.pose(d-start,road.custom?0:6.15)
    }
    function advance(){
      const at=point(progress),p=rear(),dx=p.x-at.x,dz=p.z-at.z
      const error=dx*cos(at.yaw)+dz*sin(at.yaw)
      if(abs(error)>1.6)assert.fail('Departed motorway lane at '+position()+' '+error)
      progress+=dx*sin(at.yaw)-dz*cos(at.yaw)
      return progress
    }
    const target=()=>toward(point(progress+4.5+.78*s.v))
    function speed(){
      const i=legs.findLastIndex(l=>l.start<=progress)
      const {end,speed}=legs[i],next=legs[i+1]
      return next?Math.min(speed,Math.sqrt(next.speed**2+1.6*(end-progress))):speed
    }
    for(const {start,site} of legs){
      if(!site)continue
      const stop=net.places.find(p=>p.key===site.key)
      go('D',()=>start+stop.s-axle-advance(),target,speed)
      shift('P')
      assert.ok(hypot(stop.x-s.pose.x,stop.z-s.pose.z)<.15,site.name)
      if(site.toll){
        assert.match(net.express.actionLabel,site.entry?/取卡/:/缴费/)
        net.express.action()
        for(let i=0;i<30;i++)frame(0)
        assert.equal(site.sim.gates[1],1)
      }else assert.equal(layout.atSite(s.pose)?.key,site.key)
    }
    go('D',()=>length-25-advance(),target,speed)
    const receipt=net.express.snapshot()
    assert.ok(receipt.paid>5&&!receipt.receipt)
    straight('D',2628.2,-1606,south,4.8)
  }
  function park(bay){
    shift('P')
    frame(0)
    const error=assess(s.pose,car,bay)
    assert.ok(s.hold&&error.inside&&abs(error.angle)<1,JSON.stringify(error))
    assert.ok(abs(error.lateral)<.05&&abs(error.longitudinal)<.05)
  }

  const D='D',R='R'
  assert.equal(layout.target.id,'026')
  assert.ok(assess(s.pose,car,layout.target).inside)
  assert.equal(s.gear,'P')
  assert.equal(s.pose.y,floorY)
  straight(D,0,6.3,0)
  turn(D,4.6,east)
  straight(D,124.6,1.79,east,2.45)
  turn(D,7.4,0)
  assert.deepEqual([...passed],[1])
  assert.equal(s.pose.y,0)
  const village=net.get('village')
  follow(village,village.length-43,()=>2,6.9)
  if(route==='outer'||route==='express'){
    // Through the school zone, bus stop, business district and both bridges.
    straight(D,-163,-510,0,7.5)
    straight(D,-159.375,-1606.375,0,9.4)
    turn(D,8,east)
    if(route==='express'){
      straight(D,1190,-1618.125,east,9.4)
      turn(D,10,0)
      motorway()
      assert.ok(peak>6.7&&roads.has('G3')&&roads.has('G40'))
    }else{
      straight(D,1180,-1614.375,east,9.4)
      straight(D,2620.1,-1614,east,9.4)
      turn(D,8,south)
      assert.ok(roads.has('south'))
    }
    const bridge=net.get('bridge')
    follow(bridge,bridge.length-7,()=>1.78,7.2)
    assert.ok(peak>3.6&&roads.has('school')&&roads.has('avenue')&&roads.has('bridge'))
  }else{
    straight(D,-163,-450.1,0,7.5)
    turn(D,8,east)
    // Reverse between the two occupied bays. Leave using the opposite
    // sequence of steering angles, then continue along the same street.
    const slot=net.bays.find(b=>b.reserved&&b.road.id==='shops')
    const radius=4.14,shiftBy=3.03,theta=Math.acos(1-shiftBy/(2*radius))
    straight(D,slot.x-axle+2*radius*sin(theta),slot.z-shiftBy,east,5.2)
    turn(R,radius,east-theta)
    turn(R,radius,east)
    park(slot)
    const neighbours=net.bays.filter(b=>b.road===slot.road&&b.side===slot.side&&abs(abs(b.s-slot.s)-slot.l)<.01)
    assert.equal(neighbours.length,2)
    assert.ok(neighbours.every(b=>b.busy&&layout.obstacles.includes(b.car)))
    turn(D,radius,east-theta)
    turn(D,radius,east)
    if(route==='inner'){
      // Give the front overhang room on the second tight 90-degree bend.
      const hutong=net.get('hutong'),old=net.get('old')
      straight(D,710,-458.8,east,5.2)
      follow(hutong,hutong.length-5,at=>.78+.59*clamp((Math.min(abs(at-327),abs(at-479))-18)/32),3.4)
      straight(D,1660,-302.7,east,3.9)
      follow(old,old.length-9,()=>1.29,4.7)
      turn(D,7,south)
    }else{
      // The yard is a dead end. Back out under power for the three-point turn.
      straight(D,685.35,-458.1,east,5.2)
      turn(D,4.35,south)
      straight(D,689.7,-379.5,south,2.4)
      assert.equal(session.info.road.id,'yard')
      straight(R,689.7,-453.75,south,2.1)
      turn(R,7.05,west)
      straight(D,-159,-461.9,west,5.2)
      turn(D,8,south)
      straight(D,-167,-428,south,4.2)
      follow(village,38,()=>-2,6.9,-1)
      straight(D,128,-9.19,south,4)
      turn(D,7.4,west)
    }
  }
  if(route!=='yard'){
    straight(D,2488,-9.5,south,9.4)
    turn(D,7,west)
    straight(D,158,-2.5,west,9.4)
    assert.ok(roads.has('river')&&roads.has('home'))
  }
  straight(D,20,-1.79,west,2.45)
  straight(D,-4.8,-.3,west,2.35)
  turn(R,4.8,2*PI)
  straight(R,0,layout.target.z+axle,2*PI)
  park(layout.target)
  assert.deepEqual([...passed],[1,-1])
  assert.ok(session.gates.every(g=>g.angle===0))
  assert.ok(climb>.115&&descent<-.115)
  assert.equal(s.pose.y,floorY)
  assert.equal(session.info.road.id,'garage')
  // Direct return goes via Binhe, avoiding the optional old-town stops.
  const expected={yard:3366,inner:6429,outer:8823,express:27199}[route]
  assert.ok(abs(session.metres-expected)<10,session.metres+' m')
  assert.ok(gap>.1,'Minimum clearance '+gap)
  t.diagnostic(car.id+' '+route+' '+session.metres.toFixed(1)+' m, minimum clearance '+(gap*100).toFixed(1)+' cm')
}

for(const car of driverCars)test(car.id+' drives out of B2, parallel parks, reverses out of the yard and parks in 026',
  t=>journey(car,'yard',t))
const saloon=driverCars.find(c=>c.id==='su7')
test('B2 to shops, right-angle alley, S-bend, river and back to 026',t=>journey(saloon,'inner',t))
test('B2 to school, avenue, bridges, river and back to 026',t=>journey(saloon,'outer',t))
test('B2 to both tolls, service area and emergency bay, across the bridges and back to 026',
  t=>journey(saloon,'express',t))
