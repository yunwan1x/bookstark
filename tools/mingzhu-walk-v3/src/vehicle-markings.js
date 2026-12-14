const caches=new WeakMap();

function lamps(T){
  if(!caches.has(T))caches.set(T,{
    box:new T.BoxGeometry(1,1,1),
    amber:new T.MeshBasicMaterial({color:0xffaa31,toneMapped:false}),
    red:new T.MeshBasicMaterial({color:0xff4935,toneMapped:false}),
  });
  return caches.get(T);
}

export function turnLamps(T,root,kind='sedan'){
  const {box,amber}=lamps(T);
  const sides=[-1,1].map(side=>[1,-1].map(end=>{
    const m=new T.Mesh(box,amber);
    m.name='转向灯 · '+(side<0?'右':'左')+(end>0?'前':'后');m.visible=false;
    root.add(m);return {m,side,end};
  }));
  function set(model){
    for(const pair of sides)for(const {m,side,end} of pair){
      if(model==='bus'){
        m.position.set(side*.98,end>0?1.03:1.12,end*4.377);
        m.scale.set(.22,.089,.035);
        m.rotation.y=0;
      }else{
        const suv=model==='suv',front=end>0;
        const x=suv?.755:.714,y=front?(suv?.845:.694):(suv?.982:.852);
        m.position.set(side*x,y,end*(suv?(front?2.236:2.264):(front?2.206:2.226)));
        m.scale.set(.158,.039,.034);
        m.rotation.y=side*end*.21;
      }
    }
  }
  set(kind);
  return {set,show(blink){
    for(const pair of sides)for(const {m,side} of pair)m.visible=blink===side||blink===2;
  }};
}

export function rearBrakeLamp(T,root,{x=0,y,z,width,height}){
  const {box,red}=lamps(T),m=new T.Mesh(box,red);
  m.name='刹车灯灯芯';m.visible=false;
  m.scale.set(width,height,.028);m.position.set(x,y,z);root.add(m);
  return m;
}
