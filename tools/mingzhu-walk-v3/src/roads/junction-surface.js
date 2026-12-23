import {cityFinish} from '../rendering/city-surfaces.js';

const arrows={
  straight:[[-.116,1.48],[.116,1.48],[.116,-.83],[.40,-.83],[0,-1.60],[-.40,-.83],[-.116,-.83]],
  left:[[-.116,1.48],[.116,1.48],[.116,.12],[.045,-.24],[-.222,-.55],[-.65,-.57],
    [-.65,-.85],[-1.40,-.462],[-.65,-.09],[-.65,-.35],[-.31,-.32],[-.116,.11]],
  straightLeft:[[-.116,1.48],[.116,1.48],[.116,-.83],[.40,-.83],[0,-1.60],[-.40,-.83],
    [-.116,-.83],[-.116,-.48],[-.65,-.53],[-.65,-.82],[-1.40,-.46],[-.65,-.10],
    [-.65,-.32],[-.31,-.29],[-.116,-.14]],
};
arrows.right=arrows.left.map(([x,z])=>[-x,z]);
arrows.straightRight=arrows.straightLeft.map(([x,z])=>[-x,z]);
arrows.reverse=[[.09,1.46],[-.13,1.46],[-.13,-.51],[-.24,-.78],[-.48,-.88],[-.71,-.77],[-.82,-.53],[-.82,-.18],[-.55,-.18],[-.93,.54],[-1.31,-.18],[-1.04,-.18],[-1.04,-.53],[-.86,-.95],[-.48,-1.11],[-.08,-.95],[.09,-.53]];
const rectangle=(x,z,width,length)=>[
  [x-width/2,z-length/2],[x+width/2,z-length/2],[x+width/2,z+length/2],[x-width/2,z+length/2],
];

export function junctionExits(site,arm,roadway){
  const turns=new Map();
  if(arm.outbound){
    // A divided junction's outbound carriageway is often not an incoming
    // arm. Its reachability was proved on the directed graph at build time.
    const cross=site.arms.find(a=>a.axis!==arm.axis);
    for(const [i,d] of ['left','straight','right'].entries()){
      if(arm.outbound&(1<<i))turns.set(d,d==='straight'?arm:cross);
    }
    return turns;
  }
  for(const exit of site.arms){
    if(exit===arm)continue;
    const angle=exit.yaw-arm.yaw-Math.PI,turn=Math.atan2(Math.sin(angle),Math.cos(angle));
    if(Math.abs(turn)>2.22)continue;
    const nearby=[0,-exit.inbound*.5-1.65,-exit.width-1.35,exit.inbound*.5+1.15];
    const paved=(u,name)=>[8,13].every(v=>roadway(...exit.at(u,v),exit.yaw,.34,true,name));
    const divided=exit.roadName&&exit.width-exit.inbound<.4&&[4,7,10,13,16].some(gap=>paved(-exit.width-gap,exit.roadName));
    const reachable=nearby.some(u=>paved(u))||divided;
    if(reachable)turns.set(Math.abs(turn)<.55?'straight':turn>0?'left':'right',exit);
  }
  return turns;
}

export function laneDirections(site,arm,roadway){
  const turns=arm.exits??junctionExits(site,arm,roadway);
  const lanes=arm.laneCount??Math.max(1,Math.round(arm.inbound/3.38));
  const shared=lanes<=2&&turns.has('straight');
  return Array.from({length:lanes},(_,lane)=>{
    const observed=arm.turns?.[lane]?.split(';');
    if(observed&&observed[0]!=='none'&&observed[0]){
      const can=d=>observed.includes(d==='straight'?'through':d)&&turns.has(d);
      if(observed.includes('reverse')&&[1.6,3.4,6,9,12,15].some(gap=>
        [6,11].every(v=>roadway(...arm.at(-arm.inbound/2-gap,v),arm.yaw,.4,true,arm.roadName))))return 'reverse';
      if(can('straight'))return can('left')?'straightLeft':can('right')?'straightRight':'straight';
      return can('left')?'left':can('right')?'right':null;
    }
    if(lanes===1&&turns.size>1)return turns.has('straight')?
      (turns.size===3?'all':turns.has('left')?'straightLeft':'straightRight'):'leftRight';
    if(!turns.has('straight')){
      if(turns.size===1)return turns.keys().next().value;
      return turns.size?lane<lanes/2?'left':'right':null;
    }
    if(lane===0&&turns.has('left'))return shared?'straightLeft':'left';
    if(lane===lanes-1&&turns.has('right'))return shared?'straightRight':'right';
    return turns.has('straight')?'straight':null;
  });
}

// Local u crosses the carriageway. Both signalised and ordinary crossings
// keep the painted edge off the kerb. Tint the wheel tracks without layering
// coplanar decals over the thermoplastic paint.
export function zebraSpan(width){return width>=9?3.86:width>=6?3.34:2.96;}
export function zebra(width,seed,draw){
 const n=Math.max(4,Math.round((width-.32)/.94)),step=(width-.32)/n;
 const span=zebraSpan(width);
 for(let i=0;i<n;i++){
  const u=(i+.5-n/2)*step,ink=(seed+i*17)%7===0?'#deded6':'#eeede5';
  const lane=Math.abs(u)/(width/2);
  const worn=(lane>.18&&lane<.36||lane>.68&&lane<.84);
  draw(u,0,step*.486,span,worn?'#d6d7d1':ink);
 }
 return {stripes:n,span};
}

// Local or world coordinates. One step spans one bay across the row.
// Keep placement separate from paint thickness, surface height and vehicles.
export function parkingRow({x,z,stepX,stepZ,count},divider,endMark){
  if(!Number.isSafeInteger(count)||count<0||![x,z,stepX,stepZ].every(Number.isFinite)||
    (count>0&&stepX===0&&stepZ===0))throw new RangeError('Invalid parking row');
  if(!count)return;
  // N bays have N+1 dividers. A row with closed ends also paints N centres.
  for(let i=0;i<=count;i++)divider(x+i*stepX,z+i*stepZ,i);
  if(endMark)for(let i=0;i<count;i++)endMark(x+(i+.5)*stepX,z+(i+.5)*stepZ,i);
}

export function junctionSurfaceMaterial(T){
  return cityFinish(new T.MeshStandardMaterial({vertexColors:true,roughness:.83,metalness:.02,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-1}),'roadPaint');
}

export function junctionSurface(T,root,site,ground,roadway,material){
  const positions=[],colours=[],colour=new T.Color(),built=[];
  const height=.210;
  function paint(arm,points,tint,layer=0,verify=false){
    const coords=points.map(([u,v])=>arm.at(u,v));
    if(verify&&coords.some(([x,z])=>!roadway(x,z,arm.yaw,.035)))return false;
    const order=T.triangulate(points.flat());
    colour.set(tint);
    for(let i=0;i<order.length;i+=3){
      const face=order.slice(i,i+3);
      const [a,b,c]=face.map(i=>points[i]);
      if((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0]))face.reverse();
      for(const i of face){
        const [x,z]=coords[i];
        positions.push(x,ground(x,z)+height+layer,z);
        colours.push(colour.r,colour.g,colour.b);
      }
    }
    return true;
  }
  for(const arm of site.arms){
    const result={arrows:[],drains:0}, center=(arm.inbound-arm.width)/2, edge=arm.inbound/2;
    if((arm.paint&1)&&!arm.authoredZebra){
      const {span,stripes}=zebra(arm.width,Math.abs(Math.floor(arm.x+arm.z)),
        (u,v,w,l,col)=>paint(arm,rectangle(center+u,-3.14+v,w,l),col));
      result.stripes=stripes;
      // Reflective studs sit in the approach gap, inside the carriageway.
      if(site.bike&&arm.width>=6.3){
        for(const side of [-1,1]){
          const u=center+side*(arm.width/2-.35);
          for(let j=0;j<3;j++)
            paint(arm,rectangle(u,-3.14+span/2+.18+j*.27,.146,.146),'#e2b954',.001,true);
        }
      }
    }
    if(arm.paint&2)paint(arm,rectangle(0,0,arm.inbound-.18,.36),'#ecebe4');
    if(arm.paint&2&&roadway){
      const lanes=arm.lanes??laneDirections(site,arm,roadway);
      for(const [lane,direction] of lanes.entries()){
        if(!direction)continue;
        const u=-edge+(lane+.5)*arm.inbound/lanes.length;
        for(const v of [9.25,21.4]){
          const scale=Math.min(1,arm.inbound/lanes.length/3);
          const glyphs=direction==='all'?['straightLeft','right']:direction==='leftRight'?['left','right']:[direction];
          for(const glyphName of glyphs){
            const glyph=arrows[glyphName].map(([x,z])=>[u+scale*x,v+z]);
            if(paint(arm,glyph,'#dddacc',glyphName===direction?.004:glyphName==='right'?.006:.004,true))result.arrows.push({direction,u,v});
          }
        }
      }
      for(const sign of [-1,1]){
        const u=center+sign*(arm.width/2-.35),v=sign===1?6.6:11.7;
        if(!paint(arm,rectangle(u,v,.60,.90),'#555653',.002,true))continue;
        paint(arm,rectangle(u,v,.44,.74),'#303538',.006);
        for(let i=0;i<9;i++)paint(arm,rectangle(u,v-.28+i*.07,.35,.035),i%3?'#616562':'#747671',.010);
        result.drains++;
      }
    }
    built.push(result);
  }
  root.userData.surface=built;
  if(!positions.length)return null;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material);
  mesh.name='路口标线与排水篦';mesh.receiveShadow=true;root.add(mesh);
  return geometry;
}
