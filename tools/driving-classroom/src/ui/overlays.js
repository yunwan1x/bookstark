import {clearance,objectName,warning,wheelName} from '../model/measures.js'
import {tyres,outline,obstacle,local,rad,deg,clamp} from '../model/vehicle.js'
const tint=['#9eeadb','#ffcf68','#74bdf8','#42f5be']
const flavors=['','#ffb978','#c8a7ff']
export const pathColor=(branch=0,wheel=3)=>flavors[branch]||tint[wheel]
const shortName={inside:'右后轮',ahead:'前车',behind:'后车',edge:'路沿',gateR:'右柱',gateL:'左柱',east:'右车身',west:'左车身',opposite:'对面车头',wall:'后墙',blocks:'轮挡',mirrors:'外镜'}
export const layers={past:'已驶路径',future:'预测路径',wheels:'四轮轨迹',sweep:'车身扫过区域',blind:'驾驶位盲区',gap:'最近点与净距',cutaway:'透明车身',angle:'前轮转角'}
const fonts='font-family="Arial, sans-serif" font-size="18" font-weight="600"'
import {centimeters as money} from './readout.js'
export {money}
export function drawOverlay(ctx,record,i,options){
  const {project,mark,shot}=ctx,f=record.frames[i],car=record.car
  const {showTarget,index=0,cols=1,branch=index,detail}=options
  const checks=detail?{gap:true}:options.checks
  const W=1280/cols,H=720
  const scale=clamp(850/(options.screenWidth||960),1,cols===1?2.65:2.3)
  const compact=scale>1.35
  const at=p=>[p.x*W,p.y*H],xy=p=>at(project(p))
  const svg=[],callouts=[]
  function dot(p,c,r=6,ring=1.7){
    svg.push('<circle data-clearance="" cx="'+p[0]+'" cy="'+p[1]+'" r="'+r+'" stroke="'+c+'" fill="#0d171c85" stroke-width="'+ring+'"/>')
  }
  function line(points,c,dash='',width=3,opacity=1,fill='none',avoid=false){
    if(!points.length)return
    const path=points.map(v=>xy(v).map(x=>x.toFixed(1)).join(',')).join(' ')
    svg.push('<polyline '+(avoid?'data-wheel="" ':'')+'points="'+path+'" stroke-linecap="round" stroke-linejoin="round" fill="'+fill+'" stroke="'+c+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'" opacity="'+opacity+'"/>')
  }
  function badge(p,s,col,origin=null,kind='measure'){
    const len=Math.max(84,Array.from(s).reduce((a,b)=>a+(b.charCodeAt(0)>128?19:11),22))
    const k=Math.min(scale,(W-14)/len)
    const x=clamp(p[0],k*len/2+5,W-k*len/2-5),y=clamp(p[1],22*k,H-22*k)
    callouts.push('<g data-callout="'+kind+'" '+(origin?'data-origin="'+origin.join(',')+'" ':'')+'transform="translate('+x+' '+y+') scale('+k+')"><rect x="-'+len/2+'" y="-18" width="'+len+'" height="35" rx="9" fill="#10191ded" stroke="'+col+'" stroke-opacity=".56"/><text y="6" text-anchor="middle" fill="'+col+'" '+fonts+'>'+s+'</text></g>')
  }
  if(shot.axleSide&&options.ruler){
    // In a true side projection, longitudinal distances are undistorted.
    // The vertical witness lines run through the visible hub and bumper.
    const axle=xy(local(f,-car.tr/2,0,car.radius))
    const end=xy(local(f,-car.width/2,car.rear,.498))
    const measure=(a,b,y,title,color,offset,kind)=>{
      const path='M '+a[0]+' '+a[1]+' V '+y+' H '+b[0]+' V '+b[1]
      for(const [paint,d] of [['#101e23a6',6],[color,2.5]])svg.push(
        '<path d="'+path+'" fill="none" stroke="'+paint+'" stroke-width="'+d+'" stroke-linejoin="round"/>')
      for(const [x] of [a,b])svg.push('<path d="M '+(x-5)+' '+(y+9)+' l10 -18" fill="none" stroke="'+color+'" stroke-width="4"/>')
      badge([(a[0]+b[0])/2,y+offset],title,color,null,kind)
    }
    const row=cols>1?509:594
    measure(axle,end,row,'后悬 '+money(car.rear,'backWall'),'#89f8dc',39*scale,'overhang')
    dot(axle,'#89f8dc',6,3)
    const g=clearance(record,'backWall',i)
    if(Math.abs(f.yaw)<.00001){
      const wall=xy(local(f,-car.width/2,car.rear+g.d,.94))
      if(wall[0]<W-7){
        const contact=g.d<1e-6
        if(contact)dot(end,'#ff916e',17,5)
        measure(end,wall,cols>1?211:195,contact?'外框触墙':'距墙 '+money(g.d,'backWall'),
          contact?'#ffad8b':'#ffdb7a',-40*scale,'wall')
      }
    }
  }
  const studyWheel=record.study?.anchorWheel??3
  const overhead=shot.key==='top'||(shot.key==='orbit'&&shot.pos.y-shot.at.y>shot.pos.distanceTo(shot.at)*.56)
  if(overhead){
    const course=record.frames
    const steps=detail?[]:course.filter((_,k)=>k%6===0||k===i||k===record.last)
    if(checks.sweep){
      for(let k=1;k<steps.length;k+=2){
        if(steps[k].s<.002||Math.abs(steps[k].s-course.at(-1).s)<.002)continue
        const q=outline(steps[k],car)
        line([...q,q[0]],'none','',0,.006,'#ffd28e')
      }
      for(const c of record.study?.corners||[0,2])line(steps.map(p=>outline(p,car)[c]),'#f9bb6d','7 8',2.4,.98)
    }
    if(checks.blind&&options.blindPolygons){
      for(const shape of options.blindPolygons)line(shape,'none','',0,.27,'#f2948d')
    }
    if(checks.past||checks.future||checks.wheels){
      for(const j of checks.wheels?[0,1,2,3]:[studyWheel]){
        for(const [yes,visible] of [[true,checks.past||checks.wheels],[false,checks.future||checks.wheels]]){
          if(!visible)continue
          const pts=steps.filter(p=>yes?p.i<=i:p.i>=i).map(p=>tyres(p,car)[j])
          const col=pathColor(branch,j)
          line(pts,'#051a20',yes?'':'11 8',6.4,.58)
          line(pts,col,yes?'':'11 8',j===studyWheel?4.1:2.9,1)
        }
      }
    }
    if(checks.angle){
      tyres(f,car).forEach((p,j)=>{
        const a=f.yaw+(f.front[j]||0),x=Math.sin(a),z=-Math.cos(a)
        const A=[p[0]-.32*x,0,p[2]-.32*z],B=[p[0]+.32*x,0,p[2]+.32*z]
        line([A,B],'#102025','',14,1,'none',true)
        line([A,B],tint[j],'',4.2)
        if(j<2&&cols===1){const q=xy(B);badge([q[0]+(j?75:66)*scale,q[1]-17*scale],(Math.abs(f.front[j]*deg)<.05?0:f.front[j]*deg).toFixed(1)+'°',tint[j],q,'angle')}
      })
    }
    if(checks.gap||cols>1){
      const focus=options.focus||record.study?.focus||((f.t>=12&&f.t<19)?'opposite':f.t<12?null:'east')
      const g=clearance(record,focus,i)||f.gaps[0]
      if(g){
        const outlineId=g.id==='inside'&&detail?(f.contact?.kind==='body'?f.contact.id:'inside'):g.id
        if(record.study&&['ahead','behind','east','west','opposite','inside','boll','outer','westWall','land','rail','incoming','parked','along','lead','trailing','backWall','guard'].includes(outlineId)&&(detail||g.d<.6)){
          // Show the two corners whose projected edges define the reading.
          const neighbour=record.obstacles(f).find(o=>o.id===outlineId)
          if(neighbour)for(const corners of [outline(f,car),obstacle(neighbour)]){
            const shape=[...corners,corners[0]]
            line(shape,'#08161a','8 6',3.7,.77)
            line(shape,'#ffdd9c','8 6',1.75,.97)
          }
        }
        const a=xy(g.from),b=xy(g.to)
        line([g.from,g.to],'#071617','',7.8)
        line([g.from,g.to],'#ffd268','',3.8,1,'none',Math.hypot(a[0]-b[0],a[1]-b[1])<172)
        dot(a,'#ffd268',5.5,3);dot(b,'#ffd268',5.5,3)
        const paired=!detail&&f.contact?.bothRear&&f.contact.touches.some(t=>t.id===g.id)
        if(paired){
          for(const t of f.contact.touches){
            if(t.id===g.id)continue
            const pair=f.gaps.find(v=>v.id===t.id)
            if(pair)dot(xy(pair.from),'#ffd268',5.5,3)
          }
        }
        const label=paired?'两侧挡轮器':(g.id==='edge'||g.id==='divider'||g.id==='inside'||g.id==='innerFront'?wheelName(g.wheel)+'至':g.part?g.part+'至':['ahead','behind','outer','boll','westWall','land','rail','incoming','parked','along','lead','trailing','backWall','guard'].includes(g.id)?'外接框至':'')+objectName(record,g.id)
        const offScreen=record.study?.paired&&!record.study?.ruler&&shot.key==='top'&&!detail&&(b[1]<1||b[1]>H-1)
        if(offScreen){
          const front=b[1]<0
          const text=(front?'↑ ':'↓ ')+objectName(record,g.id)+'  '+money(g.d,g.id)
          badge([W/2,front?62*scale:H-62*scale],text,'#ffdb83',b,'outside')
        }else if(detail){
          const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2]
          const small=scale>1.4
          const dx=small?-215:-253,dy=small?-188:-141
          const x=mid[0]+dx,y=mid[1]+dy
          const text=shot.treadDetail?wheelName(g.wheel)+'至'+(g.id.startsWith('stop.')?'挡块':objectName(record,g.id)):label
          svg.push('<path d="M'+x+','+y+' h84 L'+mid[0]+','+mid[1]+'" fill="none" stroke="#ffda91" stroke-width="2.5"/>')
          badge([x,y],text+'  '+money(g.d,g.id),'#ffda91')
        }else if(!options.externalReadings)badge([(a[0]+b[0])/2+(cols===1?116*scale:56),(a[1]+b[1])/2-(cols===1?0:40*scale)],(cols===1?label+'  ':(record.study?.targets.find(row=>row[0]===options.focus)?.[1]||shortName[options.focus]||'')+' ')+money(g.d,g.id),'#ffda91',[(a[0]+b[0])/2,(a[1]+b[1])/2])
      }
    }
  }
  if(checks.axles&&shot.profile&&f.contacts){
    for(const j of [0,2]){
      const pt=f.contacts[j],p=xy(pt)
      const color=pt[2]<=0?'#91efca':'#ffcf68'
      dot(p,color,6,3)
      const text=(j===0?'前轮':'后轮')+(pt[2]<=0?'在平地':'在坡上')
      badge([p[0],p[1]+86*Math.sqrt(scale)],text,color,p,'axle')
    }
  }
  if(overhead&&f.contact&&options.focus){
    const pairs=f.contact.touches||[{id:f.contact.id}]
    for(const {id} of pairs){
      if(detail&&detail.id!==id&&!(detail.id==='inside'&&f.contact.kind==='body'))continue
      const hit=f.gaps.find(v=>v.id===id)
      if(!hit)continue
      const q=xy(hit.from)
      if(q[0]<0||q[0]>W||q[1]<0||q[1]>H)continue
      dot(q,'#161818',12.2,7);dot(q,'#ff9162',12,4.3)
    }
  }
  if(showTarget&&mark?.visible&&(shot.glass||overhead||shot.key==='orbit')){
    if(shot.key==='top'&&checks.gap){
      const rear=tyres(f,car)[studyWheel],target=typeof record.goal.point==='function'?record.goal.point(f):record.goal.point
      line([rear,target],'#172228','3 6',5.4)
      line([rear,target],'#f5f4ca','3 6',2.5)
      dot(xy(rear),tint[studyWheel],6,3)
    }
    const p=at(mark)
    svg.push('<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+(cols===1?21*Math.sqrt(scale):10)+'" fill="none" stroke="#183030" stroke-width="6"/><circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+(cols===1?21*Math.sqrt(scale):10)+'" fill="none" stroke="#ffd96f" stroke-width="3.4"/>')
    if(cols===1){
      // The farther end of the bay appears above the near corner. Keep
      // it visible so the learner can compare both painted junctions.
      const below=shot.glass?p[1]<H-108*scale:p[1]<95||shot.key==='top'
      const dy=shot.glass?34*scale+30*Math.sqrt(scale):(below?57:51)*Math.sqrt(scale)
      badge([p[0]+(shot.glass?-53*scale:0),p[1]+(below?dy:-dy)],shot.key==='top'&&record.goal.planLabel?record.goal.planLabel:compact?(record.goal.short||'库口内角'):record.goal.label,'#ffdf82',p,'goal')
    }
  }
  if(options.quizLabel){
    const red=car.id==='golf'
    badge([W/2,58],(red?'两厢 · ':'三厢 · ')+options.quizLabel,red?'#ffb8ae':'#a4ddff',null,'model')
  }else if(cols>1&&!options.externalReadings){
    const col=pathColor(index)
    const near=clearance(record,options.focus)
    badge([W/2,47],record.branchLabels?.[index]||['基准','提前','推迟'][index]+(compact?'':'   '+(record.shift?Math.abs(record.shift*100).toFixed(0)+' cm':'原时机')),col)
    // The stops and a parked car's rear corners occupy the foot of
    // the image. Group the result with its branch header above the lane.
    badge([W/2,47+49*scale],f.contact?warning(f.contact):'最小 '+money(near.d)+(compact?'':' · 已行 '+f.s.toFixed(1)+' m'),f.contact?'#ffab8a':col)
  }
  if(cols>1){
    svg.push('<line stroke="#0f1a1f" stroke-width="4" x1="0" y1="0" x2="0" y2="720"/>')
  }
  return '<g clip-path="url(#slice'+index+')"><g transform="translate('+(index*W)+' 0)">'+svg.concat(callouts).join('')+'</g></g>'
}
export function clipDefs(n){
  const w=1280/n
  return '<defs>'+Array.from({length:n},(_,i)=>'<clipPath id="slice'+i+'"><rect x="'+(w*i)+'" width="'+w+'" height="720"/></clipPath>').join('')+'</defs>'
}
