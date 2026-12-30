import {rampEntry,interval} from '../model/entry.js'
import {motorway,motorwayPlan,guardRails} from '../scene/freeway.js'
import {solve,finish} from '../model/drive.js'
import {turnSignal} from '../model/signals.js'
import {ease,FPS} from '../model/vehicle.js'

const seconds=t=>t.toFixed(2)+' 秒'
const metres=d=>d.toFixed(1)+' 米'
function read(run,i){
  const f=run.frames[i],d=interval(f,run.car)
  const light=f.traffic[0]
  const side=d.behind>0?'白车在后 '+metres(d.behind):d.front>0?'白车在前 '+metres(d.front):'与白车并排'
  const phase=['仍在加速车道','车身正在跨线','整车进入主路'][d.zone]
  const result=d.headway?'按本车速度折算 '+seconds(d.headway):'白车快 '+Math.round((light.speed-f.speed)*3.6)+' km/h'
  return '<div class="eyebrow">'+phase+' · 沿路净距</div><p>'+side+'<br>'+result+
    '<br>银车在后 '+metres(d.rear)+'</p>'
}
// Playback can move past a contact while the middle vehicle stays
// fixed. A distance and its timestamp must describe the same pose.
function sceneTime(run,i){
  const hit=run.frames[i].contact
  if(hit)return seconds(hit.i/FPS)+'触及'+hit.label
  const entry=run.eventIndex.enter
  return seconds(i/FPS)+(i===entry?'入道':i>entry?'已入道':'')
}
function minContext(run,focus,i){
  const f=run.frames[i]
  if(f.contact)return '与'+f.contact.label+'外框相触'
  const g=interval(f,run.car)
  if(focus==='lead'&&g.front<=0&&g.behind<=0&&g.zone===0)return '相邻车道并排'
  return i===run.last?'片尾':''
}
function result(run,frame){
  const g=interval(frame,run.car)
  return '整车汇入时，前方 '+metres(g.front)+'（约 '+seconds(g.headway)+'），后方 '+metres(g.rear)+
    (g.front<50?'。此时跟车距离不足。':'。仍需观察前后车速。')
}
const width=11.61
export function viewports(entries,origin,focus='lead',fullRange=false){
  const centers=[]
  let extent=17.4
  for(const [c,f] of entries){
    const other=f.traffic.find(a=>a.id===focus)
    const middle=f.z-1.29
    const delta=other.z-middle
    centers.push(middle+(fullRange?delta/2:Math.sign(delta)*Math.min(4,Math.abs(delta)/2)))
    extent=Math.max(extent,fullRange?Math.abs(delta)+10.7:Math.min(21.42,Math.abs(delta)+9.4))
  }
  return {follow:true,centers,extentZ:extent,centerX:1.175,width}
}
export const merge=opts=>finish(prepareMerge(opts))
export function* prepareMerge({variant=0}={}){
  const plan=rampEntry(variant),{begin,signals}=plan
  const events=[
    {id:'intro',name:'入口',t:0,look:'蓝车从右侧匝道驶来',see:'主路在左，白车正从左后方接近。',effect:'注意标志和车道线，留意加速车道的剩余长度。'},
    {id:'signal',name:'示意',t:1.93,look:'打左转向灯，观察车流',see:'本例蓝车在加速段从 60 加速至 75 km/h。',effect:'应按限速和车流调节速度，打灯不代表享有优先权。'},
    {id:'look',name:'白车',t:4.03,look:'白车在左镜里变大了',see:'找靠近蓝车的前灯。白车速度为 98 km/h，每秒约追近 6.4 米。',effect:'特写供观察。行车要交替看前方，不能仅凭镜中大小判断距离。'},
    {id:'pass',name:'让行',t:7.9,look:'白车正移出左镜，已到身旁了吗？',see:'快速补看左侧，回看前方。',effect:'继续沿加速车道行驶，让主路白车先通过。'},
    {id:'space',name:'车距',t:10.36,look:'已经看见车尾，能跟进去吗？',see:'并入后还要有足够的跟车距离。',effect:'不要迫使主路车辆制动、转向或让路。'},
    {id:'rear',name:'后车',t:13.6,look:'后面还有一辆银车',see:'银车以 80 km/h 行驶，仍比本车稍快。',effect:'结合前后车的速度判断空隙会怎样变化。'},
    {id:'verify',name:'再看',t:16.05,look:'再确认前方、左镜和盲区',see:'留意其他车辆和剩余车道长度。',effect:'能平稳进入且不会妨碍主路车辆，才开始汇入。'},
    {id:'turn',name:'汇入',t:begin,look:'小幅向左转，观察车道线',see:'行驶快，方向盘小幅转动也能产生明显横移。',effect:'目视前方，保持平稳，避免急打方向。'},
    {id:'counter',name:'修正',t:begin+plan.span/2,look:'经过正中，接着轻微向右修正',see:'白条经过十二点时，虚线还在向右移。',effect:'等车身与车道平行，方向盘才回正。'},
    {id:'enter',name:'入道',t:0,look:'整车入道后，方向盘怎样回正？',see:'车身外框刚越过虚线中心时，方向盘还略向右偏。',effect:'看车头怎样摆直，再核对前后车距。'},
    {id:'straight',name:'回正',t:Math.ceil(signals[0][1]*FPS)/FPS,look:'方向回正，已关闭转向灯',see:'此例低于 100 km/h，同车道与前车不得少于 50 米。',effect:'这只是最低要求，还要看天气、路况和相对速度。'},
    {id:'review',name:'回看',t:28.12,look:'换一个时间汇入呢？',see:'把三组对齐到整车汇入的时刻。',effect:'比较与白车的距离。净距除以后车速度得到时间间隔，不能单凭秒数决定并线。'}
  ].filter(e=>!variant||!['pass','space','rear','verify'].includes(e.id)||e.t<begin)
  const b=yield* solve({...plan,id:'merge',name:'高速汇入',title:'高速入口的空隙',place:'高速入口',events,
    glass:{mirrorPitch:4.7},outdoor:motorway,diagram:motorwayPlan,surroundings:()=>[],cameraSolids:guardRails(),
    branchLabels:['等空隙','抢在前','紧跟入'],angleNames:{front:'前方跟拍',shoulder:'左侧窗',end:'主路跟拍'},
    animate(t,p){
      const middle=p.z-1.29,range=plan.traffic(t)[0].z-middle
      const center=middle+range/2,span=Math.max(16.2,Math.abs(range)+9.36)
      // Establish the blue car, then alternate the close mirror with
      // a forward look. Keep the seated eye fixed during the side check.
      const rise=ease(t/1.93)
      // The same continuous pan also applies when the learner locks the
      // side window and scrubs past the cuts at either end of this shot.
      const glance=-1.718-.247*ease((t-7.13)/1)+.624*ease((t-8.13)/1.4)-.377*ease((t-9.53)/1.12)
      const director=t<signals[0][0]?'intro':t<4?'wheel':t<5.27?'left':t<6.24?'driver':
        t<8.16?'left':t<9.46?'shoulder':
        t<10.96?'top':t<13.48?'driver':t<14.99?'left':t<15.9?'center':t<17.09?'driver':t<17.95?'shoulder':
        t<19.42?'driver':t<21.04?'wheel':t<27.95?'driver':'end'
      return {director,...turnSignal(t,signals),shoulder:glance,head:0,steerView:t>=21.04&&t<27.95,
        lenses:{
          intro:{pos:[-.57-.97*rise,2.96+2.42*rise,middle-8.86-3.59*rise],at:[2.51+.17*rise,.94-.33*rise,middle+3.96-.55*rise],fov:35},
          front:{pos:[4.179,1.89,middle-8.83],at:[p.x,.501,middle-1.2],fov:37},
          top:{pos:[1.45,35,center],at:[1.45,0,center],up:[0,0,-1],orthographic:span,fitWidth:width,cut:true,preserveZ:true},
          end:{pos:[3.362,1.39,middle+6.96-1.12*ease((t-28)/4)],at:[p.x,.648,middle-.29],fov:34}
        }}
    }
  })
  const full=b.frames.find(f=>interval(f,b.car).zone===2)
  const marker=full?.i??b.contact.i
  const gapAtEntry=full?interval(full,b.car):null
  events.find(e=>e.id==='enter').t=marker/FPS
  b.eventIndex.enter=marker
  const early={variant:1,focus:'lead',align:'time',inspect:'看 5.6 秒就转的后果'}
  const paired={variant:2,focus:'lead',align:'event',event:'enter',inspect:'对齐整车汇入的瞬间'}
  const later={focus:'lead',mark:false,proof:paired,inspect:paired.inspect}
  const correction={...later,correction:true}
  const midpoint=b.eventIndex.counter
  b.study={
    // The last frame shows current separation. Keep a separate reading
    // from each run's own entry event, including a run that never got in.
    sceneTime,minContext,entryDistances:gapAtEntry?{lead:gapAtEntry.front,trailing:gapAtEntry.rear,short:gapAtEntry.front<50}:null,
    finishLabel:'看片尾车距',outcomeTitle:'各组汇入情况',
    category:'主路车流',view:'left',preferred:211,lookRange:[174,226],anchorWheel:2,corners:[0,3],
    strip:true,simultaneous:true,shoulder:true,comparisonStart:242,
    find:'找白车前灯',tip:'点左镜里白车靠近蓝车的那盏前灯。',confirm:'点「从上面看」核对白车位置。后车快时，两车的纵向距离缩短得更快。',
    heading:'汇入时机',compare:'比较三次汇入',hypothesis:'三组车速计划相同。按「对齐整车汇入」比较前后净距。先触及的组停在接触点。',
    targets:[['lead','白车'],['trailing','银车']],focus:'lead',paired:{id:'enter',label:'对齐整车汇入'},
    measureNote:'以车身外框越过虚线中心为准。各栏同一比例。箭头指向画外车辆，黄线量两车外框最短距离，不含外镜。最小值可能出现在相邻车道并排时。结果按整车汇入时的前后净距计算。',
    contactResult:b.contact?'5.6 秒抢入，'+seconds(b.contact.i/30)+'时外框触及白车，未能汇入。':null,
    result:full?result(b,full):'',reading:read,viewport:viewports,
    question:'白车刚驶过，立即跟在后面汇入，车距就足够了吗？',
    answers:['不一定，要核对前后空间','够了，能看见白车车尾'],answer:0,
    why:'本例 10.4 秒向左转，整车汇入时前方仅约 31 米。低于 100 km/h 时，同车道与前车的距离不得少于 50 米。还要防止妨碍后车。',
    quizProof:paired,proof:early,inspect:early.inspect,loop:[263,359],detailEvent:'space',detailEvents:['look','pass','rear','turn','enter','straight'],
    pause:{label:'停看白车追近',view:'left',frame:211},
    alongside:{view:'left',frame:260},
    correctionPass:{
      start:b.eventIndex.turn,hold:Math.round(plan.end*FPS),rate:.5,
      caption(i,diagram){
        if(i<midpoint-21)return '留意方向盘顶端的白条怎样向左偏'
        if(i<midpoint+20)return diagram?'经过正中后，方向盘还要往右转':'白条经过正中，虚线还在向右移'
        if(i<midpoint+56)return '白条略偏右，方向盘在反向修正'
        return diagram?'看白条逐渐回到正上方':'车头逐渐摆直，方向盘慢慢回正'
      }
    },
    sections:{pass:{along:true},space:later,rear:later,verify:later,turn:correction,counter:correction,enter:correction,straight:correction,review:later}
  }
  return b
}
