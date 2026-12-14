window.facilityQA={
 samples:{},
 async scan(){
  const core=await fetch(new URL('./assets/blocks.json',import.meta.url)).then(r=>r.json());
  const stats={},seeds=new Set(),pairs=new Set(),types=new Set();
  const entries=[];
  for(const [seed,x,z] of [...core,...__mzFill.stream.doors]){
   const door=__mzBuildings.nearby(x,z).find(d=>!d.bay&&d.seed===seed);
   if(!door)throw Error('lost door '+seed);
   if(seeds.has(seed))throw Error('duplicate '+seed);
   seeds.add(seed);
   const f=door.facility;
   if(!f)continue;
   entries.push(door);
   stats[f.type]=(stats[f.type]||0)+1;
   if(f.bridge)pairs.add(Math.min(seed,f.bridge.seed));
   if(door.spec)types.add(door.spec);
  }
  for(const d of entries){
   const f=d.facility;
   if(d.levels<2)continue;
   if(f.type==='hospital'&&d.spec&&f.bridge&&f.wing==='门诊楼'&&f.garage&&d.size>=1)this.samples.hospital??=d;
   if(f.type==='school'&&d.spec&&d.levels>=3&&f.scale==='大学')this.samples.school??=d;
   if(f.type==='mall'&&d.levels>=5&&f.garage&&d.size>0)this.samples.mall??=d;
   if(f.type==='hotel'&&d.spec&&d.levels>=5)this.samples.hotel??=d;
   if(f.type==='industry'&&f.wing==='生产厂房'&&d.size>=1)this.samples.industry??=d;
   if(f.type==='office'&&d.seed>=2**41&&d.levels>=5)this.samples.office??=d;
  }
  this.plans=await import('./building-plan.js');
  return {stats,entrances:seeds.size,count:__mzBuildings.facilityCount,venues:__mzBuildings.venues.length,links:pairs.size,samples:Object.keys(this.samples),types:[...types]};
 },
 go(key){
  qbt();day.select(1);
  const d=this.samples[key];__mzBusExit(...d.coords);
  __mzUseStreet({door:d,ready:true});window.qa.tick(2);
  return {name:d.name,levels:d.levels,size:d.size,spec:d.spec,side:S9?.detail?.startsWith('右')?1:-1,facility:d.facility};
 },
 floor(n){
  const p=this.plans.corridorPlan(S9.visit,1,n);
  return {D:p.D,z:p.doors[0].z,first:p.doors[0].name,title:this.plans.floorProgram(S9.visit,n)?.label};
 },
 arrived(){return [S9.visit.seed,o9,s9,S9.visit.x,S9.visit.z];},
 gl(){return v7.getContext().getError();}
};
