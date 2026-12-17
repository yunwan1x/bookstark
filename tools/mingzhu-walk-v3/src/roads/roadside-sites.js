export const roadsideCooldown=180000;

// Local anchors on the packaged street centerlines. The working bays are fitted clear of the lane.
export const roadsideSites=[
  {id:'runyuan',name:'润园 · 北海路',at:[747,-25],way:'88779522',direction:1,fault:'tyre',pay:36},
  {id:'sams',name:'山姆以东 · 繁华大道',at:[1499,284],way:'1209430391',direction:1,fault:'battery',pay:42},
  {id:'arena',name:'奥体 · 北侧辅路',at:[345,-2103],way:'290630485',direction:1,fault:'heat',pay:46},
  {id:'swan',name:'天鹅湖 · 西岸林荫道',at:[-576,-3919],way:'115320975',direction:1,fault:'battery',pay:40},
  {id:'feicui',name:'翡翠公园 · 北侧支路',at:[-2712,-318],way:'1537097901',direction:1,fault:'tyre',pay:36},
  {id:'qingyuan',name:'磬苑 · 翡翠路',at:[-3204,2099],way:'feicui-road-493388198-0',direction:1,fault:'heat',pay:46},
  {id:'nanyan',name:'南艳湖 · 清潭路',at:[2674,1688],way:'nanyan-road-195695461-0',direction:1,fault:'tyre',pay:38},
  {id:'luogang',name:'骆岗公园 · 庐州大道',at:[7091,-1086],way:'873176114',direction:1,fault:'battery',pay:42},
  {id:'south',name:'合肥南站东 · 庐州大道',at:[6659,-2244],way:'513484695',direction:1,fault:'heat',pay:46},
  {id:'leijie',name:'罍街 · 水阳江路',at:[6029,-4424],way:'92356541',direction:1,fault:'tyre',pay:38},
];

export const roadsideFaults={
  tyre:{title:'轮胎故障',kit:'换胎工具箱',colour:'#d19038',line:'轮胎出了点状况，我先把车停到边上了。'},
  battery:{title:'车辆无法启动',kit:'检测箱',colour:'#668985',line:'重新点火也没有反应，正等巡修师傅。'},
  heat:{title:'车辆温度异常',kit:'巡修工具包',colour:'#a7653f',line:'仪表提示温度异常，车已经熄火了。'},
};
export const roadsideSite=id=>roadsideSites.find(x=>x.id===id);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clip=(f,lo,hi)=>Math.min(hi,Math.max(lo,f));
const ease=f=>{f=clip(f,0,1);return f*f*(3-2*f);};

export function fitRoadside(nav,details,widthFor,walkable,ground){
  const sites=[];
  for(const row of roadsideSites){
    const edges=nav.segments
      .filter(s=>s.way===row.way&&s.len>=132&&(row.direction===1?s.forward:s.backward))
      .map(edge=>{
        const a=nav.nodes[row.direction===1?edge.a:edge.b],b=nav.nodes[row.direction===1?edge.b:edge.a];
        const sx=(b.x-a.x)/edge.len,sz=(b.z-a.z)/edge.len;
        const along=clip((row.at[0]-a.x)*sx+(row.at[1]-a.z)*sz,72,edge.len-48);
        return {edge,a,sx,sz,along,gap:Math.hypot(a.x+sx*along-row.at[0],a.z+sz*along-row.at[1])};
      }).sort((a,b)=>a.gap-b.gap);
    for(const edge of edges){
      if(edge.gap>120)break;
      const {a,sx,sz}=edge,heading=Math.atan2(sx,sz);
      const width=widthFor(edge.edge.type,details[row.way]??{});
      const lane=Math.max(.70,Math.min(1.68,width*.225));
      const fault=roadsideFaults[row.fault];
      function siteAt(base,sideOffset,walkOffset){
        const point=(along,right=sideOffset)=>{
          const m=base+along;
          const x=a.x+m*sx-right*sz,z=a.z+m*sz+right*sx;
          return {x,z,y:ground(x,z)};
        };
        const car=point(0),truck=point(-7.9),walkSide=sideOffset+walkOffset;
        const workAt=row.fault==='tyre'?-.94:2.02;
        const owner=point(1.1,walkSide),work=point(workAt,walkSide),crew=point(workAt,sideOffset+1.52);
        const tools=point(-10.05,walkSide),board=point(.25,sideOffset+1.18);
        const arrival=point(5.15,walkSide);
        const playerBay=point(9.65,walkSide+1.56);
        const leave=Math.min(66,edge.edge.len-base-4.0),lead=Math.min(101,base-3.5);
        return {...row,heading,width,lane,fault,kind:row.fault,point,sideOffset,walkSide,car,truck,owner,work,crew,tools,board,arrival,playerBay,lead,leave};
      }
      function hasSpace(site){
        const s=site.sideOffset;
        const points=[site.owner,site.work,site.crew,site.tools,site.arrival,site.playerBay];
        for(const center of [0,-7.9])for(const x of [-1.02,0,1.02])for(const z of [-2.14,0,2.14])
          points.push(site.point(center+z,s+x));
        for(let at=-10.05;at<=5.15;at+=.68)for(const offset of [-.25,.25])
          points.push(site.point(at,site.walkSide+offset));
        return points.every(p=>walkable(p.x,p.z)&&Math.abs(p.y-site.car.y)<.55)&&
          // Keep the complete pull-in and merge out of obstacles such as raised retaining walls.
          [-21,-16,-12,-7.9,0,5,11,17,26].every(along=>{
            const p=site.point(along,s);return walkable(p.x,p.z);
          });
      }
      const options=[0,8,-8,16,-16,25,-25,34,-34,44,-44].flatMap(shift=>{
        const base=clip(edge.along+shift,72,edge.edge.len-48);
        return [1.85,2.95,3.9].flatMap(bay=>[2.65,3.18,3.74].map(walk=>[base,width*.5+bay,walk]));
      });
      for(const option of options){
        const site=siteAt(...option);
        if(hasSpace(site)){sites.push(site);break;}
      }
      if(sites.at(-1)?.id===row.id)break;
    }
  }
  return sites;
}

export function roadsideLeg(site,kind,vehicle){
  const entering=kind==='enter';
  const support=vehicle==='support';
  const start=entering?-site.lead:support?-7.9:0,goal=entering?-7.9:site.leave;
  const laneAt=run=>{
    const t=entering?ease((run+33)/25.1):1-ease((run-start-4)/24);
    return site.point(run,site.lane+(site.sideOffset-site.lane)*t);
  };
  function at(run){
    const p=laneAt(run),u=laneAt(Math.max(start,run-.92)),v=laneAt(Math.min(goal,run+.92));
    const heading=distance(u,v)>.0001?Math.atan2(v.x-u.x,v.z-u.z):site.heading;
    const bend=heading-site.heading;
    return {...p,heading,width:site.width,bend:Math.abs(Math.atan2(Math.sin(bend),Math.cos(bend))),street:site.name,
      halfLength:support?2.24:2.18,halfWidth:support?1.02:.95};
  }
  return {run:start,goal,pose:at(start),at,speed:0,braking:true,phaseLimit:entering?10.8:9.9,paused:''};
}
