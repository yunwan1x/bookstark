import {cityFinish} from '../rendering/city-surfaces.js';
import {actor,model,rollingCase,walk} from '../gameplay/daily-life.js';
import {pathLine} from '../landmarks/parks/feicui-lake.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';

export function transitBoard(kit,root,x,z,yaw,{title,rows,color='#304a63',width=2.7,height=1.62,level=1.92,postDepth=.16,vectorArrows=false}){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const panel=(d)=>[x+s*d,z+c*d];
  for(const side of [-1,1]){
    const X=x+c*side*(width*.45),Z=z-s*side*(width*.45);
    kit.box(X,level*.54,Z,.11,level*1.10,postDepth,'#637277',yaw);
    kit.box(X,.062,Z,.25,.12,.26,'#8d9190',yaw);
    kit.solid(X,Z,.085,.10,level*1.12,0,yaw);
  }
  kit.box(x,level,z,width+.045,height+.045,.125,'#77868b',yaw);
  const [X,Z]=panel(.067);
  kit.face(X,level,Z,width,height,(g,w,h)=>{
    g.fillStyle=color;g.fillRect(0,0,w,h);g.fillStyle='#e4ebde';
    g.font=`bold ${Math.round(h*.158)}px sans-serif`;g.textBaseline='middle';
    g.fillText(title,w*.058,h*.175,w*.87);
    const spacing=h*.60/rows.length;
    for(const [i,[arrow,label]] of rows.entries()){
      const line=h*.38+i*spacing;
      g.fillStyle=i%2?'#ffffff10':'#ffffff1c';g.fillRect(w*.039,line-spacing*.41,w*.922,spacing*.82);
      g.fillStyle='#edead5';g.font=`bold ${Math.round(spacing*.54)}px sans-serif`;
      // Some mobile fonts have CJK text but no diagonal arrow glyphs.
      const turn=vectorArrows?{'↖':-.25,'↗':.25,'↓':1}[arrow]:undefined;
      if(typeof turn==='number'){
        const r=Math.min(w*.042,spacing*.31);
        g.save();g.translate(w*.12,line);g.rotate(turn*Math.PI);g.scale(r,r);
        g.beginPath();g.moveTo(0,-1);
        g.lineTo(.78,-.22);g.lineTo(.52,.04);g.lineTo(.19,-.29);g.lineTo(.19,.92);
        g.lineTo(-.19,.92);g.lineTo(-.19,-.29);g.lineTo(-.52,.04);g.lineTo(-.78,-.22);
        g.closePath();g.fill();g.restore();
      }else g.fillText(arrow,w*.069,line,w*.16);
      g.fillText(label,w*.236,line,w*.70);
    }
    g.fillStyle='#f1ede224';g.fillRect(w*.039,h*.275,w*.922,Math.max(1,h*.012));
  },yaw,true,384);
  const face=root.children.at(-1);
  face.name=title+' · '+rows.map(([,label])=>label).join(' / ');
  cityFinish(face.material,'sign');
}

export function tactileStrip(kit,points,elevation,warning=true){
  const path=pathLine(points),base='#ae8d50',top='#c9a65c',width=.39;
  for(let d=0;d<path.length;d+=.35){
    const span=Math.min(.35,path.length-d),[x,z,yaw]=path.at(d+span*.5);
    kit.box(x,elevation,z,width,.022,Math.max(.012,span-.005),base,yaw);
    for(const offset of [-.114,-.039,.039,.114])kit.box(x+Math.cos(yaw)*offset,elevation+.015,z-Math.sin(yaw)*offset,.031,.013,Math.max(.010,span-.025),top,yaw);
  }
  if(!warning)return;
  const [x,z,yaw]=path.at(path.length),c=Math.cos(yaw),s=Math.sin(yaw);
  kit.box(x+s*.26,elevation,z+c*.26,1.16,.023,.50,base,yaw);
  for(let i=-4;i<=4;i++)for(let j=1;j<5;j++)kit.cyl(x+c*i*.107+s*j*.10,elevation+.016,z-s*i*.107+c*j*.10,.044,.015,.044,top);
}

// Each route turns around at a real waiting spot. Pool the actors and luggage as the camera changes zones.
export function arrivingPeople(ctx,parent,ground,routes,limit=9){
  const root=new ctx.T.Group();root.name='场站 · 进出与等候客流';parent.add(root);
  const journeys=routes.map((route,i)=>({...route,path:pathLine(route.points),offset:route.offset??i*5.17}));
  const seats=[],colors=['#6c818a','#9d655f','#686877','#777f69'];
  function draw(slot,trip,x,z,yaw,time,phase,dwelling){
    if(!seats[slot])seats[slot]={person:actor(ctx,root,slot%4)};
    const state=seats[slot],a=state.person,s=Math.sin(yaw),c=Math.cos(yaw);
    const y=ground(x,z)+(trip.height?.(x,z)??.095);
    a.group.name=dwelling&&trip.waitingName?trip.waitingName:trip.name;
    a.group.visible=true;walk(a,time,x,y,z,yaw,dwelling?0:.72);
    if(dwelling){a.rig.head.rotation.x=-.11;a.rig.head.rotation.y=.18*Math.sin(time*1.14+phase);}
    if(trip.case){
      const bag=state.bag??=model(ctx,root,'候车旅客的拉杆箱',k=>rollingCase(k,colors[slot%colors.length]));
      const X=x+c*.33-s*.54,Z=z-s*.33-c*.54;
      bag.visible=true;bag.position.set(X,ground(X,Z)+(trip.height?.(X,Z)??.095),Z);
      bag.rotation.set(dwelling?0:-.13,yaw,0);a.rig.armR.rotation.x=.32;a.rig.forearmR.rotation.x=.57;
    }else if(state.bag)state.bag.visible=false;
  }
  return (p,time)=>{
    root.visible=!p.overview;
    if(!root.visible)return;
    let used=0;
    for(const trip of journeys){
      if(used>=limit)break;
      const pace=trip.pace??.94,go=trip.path.length/pace,wait=trip.wait??4.2,span=go*2+wait+(trip.hide??0);
      const phase=((time+trip.offset)%span+span)%span;
      if(phase>go*2+wait)continue;
      const back=phase>=go+wait,dwelling=phase>=go&&!back;
      const s=back?(go*2+wait-phase)*pace:Math.min(phase*pace,trip.path.length);
      const [x,z,direction]=trip.path.at(s);
      if(Math.hypot(p.x-x,p.z-z)>88)continue;
      const yaw=dwelling?(trip.facing??direction):direction+(back?Math.PI:0);
      draw(used++,trip,x,z,yaw,time,phase,dwelling);
    }
    for(let i=used;i<seats.length;i++){
      seats[i].person.group.visible=false;if(seats[i].bag)seats[i].bag.visible=false;
    }
  };
}

export function metroFrontage(ctx,parent,ground,portals){
  const routes=[];
  for(const {x,z,sin,cos,depth,yaw,profile,station} of portals){
    const at=(u,v)=>[x+cos*u+sin*v,z-sin*u+cos*v];
    for(const side of [1,-1]){
      const lane=side*.68;
      routes.push({name:'进出站乘客',waitingName:'进出站等候',
        points:[at(lane*1.45,-1.52),at(lane,.27),at(lane,depth+.87)],
        facing:yaw,pace:side===1?1.12:.94,wait:1.14,
        hide:station.lines.length>1?1.3:4+(profile.seed%5),offset:profile.seed%19+side*3.39,
        case:station.name==='合肥南站'&&side>0,height:()=>.205});
    }
  }
  return arrivingPeople(ctx,parent,ground,routes,10);
}
