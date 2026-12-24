import {printBoard} from '../landmarks/landmark-kit.js';

// Fixed parcel locker compartments share the original grid and door/handle
// recipe. Keep the two cabinet profiles separate: the interactive courtyard
// has reserved screen/hinged cells, while the street variant has variable rows
// and optional close-range handles. The cabinet shell, collisions and parcel
// state are still owned by the caller.
const parcelGrids={
  courtyard:{first:0,last:5,rows:()=>4,x:col=>-1.45+col*.574,
    y:row=>.59+row*.358,height:()=>.334,panel:[.354,.542,.038],handle:[.196,.034,.381,.052,.037,.014]},
  street:{first:-2,last:2,rows:(col,variant)=>variant&&col?(variant===2?6:Math.abs(col)===2?3:4):5,x:col=>col*.375,
    y:(row,n)=>.162+(row+.5)*(1.86/n),height:n=>1.86/n-.021,panel:[.274,.35,.032],handle:[.12,0,.298,.032,.065,.016]}
};
export function parcelDoorGrid(box,profile,paint,handlePaint,{variant=0,handles=true,reserved}={}){
  const p=parcelGrids[profile],[z,width,depth]=p.panel,[offset,lift,handleZ,handleW,handleH,handleD]=p.handle;
  for(let col=p.first;col<=p.last;col++){
    const count=p.rows(col,variant),x=p.x(col),height=p.height(count);
    for(let row=0;row<count;row++){
      const y=p.y(row,count);
      // Reserved cells may construct the original moving door in-place.
      if(reserved?.(col,row,x,y))continue;
      box(x,y,z,width,height,depth,paint(col,row));
      if(handles)box(x+offset,lift?y+lift:y,handleZ,handleW,handleH,handleD,handlePaint);
    }
  }
}

export function parcelLockers(k,{T,root,materials,floor}) {
  const ink='#425f59',edge='#687970',door='#94aa9c';
  const level=floor(0,0),height=(x,y,z)=>level+y-floor(x,z);
  const box=(x,y,z,...args)=>k.box(x,height(x,y,z),z,...args);
  box(0,1.16,0,3.58,2.08,.65,ink);k.solid(0,0,1.80,.34,2.3);
  box(0,.19,.02,3.70,.22,.76,'#85877c');
  box(0,2.34,-.01,3.86,.11,1.01,edge);box(0,2.27,.47,3.86,.06,.065,'#d5cba2');
  for(const x of [-1.13,.99])box(x,.27,.51,.82,.17,.30,'#98988c');
  const hinge=new T.Group();hinge.name='开启的快递格门';hinge.position.set(.22,level+1.30,.343);root.add(hinge);
  const moving=(parent,x,y,z,w,h,d,color)=>{
    const mesh=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color,roughness:.76}));
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
  };
  const parcel=moving(root,.48,level+1.25,.351,.41,.21,.13,'#bf9a67');parcel.name='牛皮纸包裹';
  moving(parcel,0,.015,.51,.14,.97,.04,'#ddbd84');
  parcelDoorGrid(box,'courtyard',(col,row)=>(row+col)%4?door:'#b1beb0',ink,{reserved(col,row,x,y){
    if(col===3&&row===2){
      hinge.position.x=x-.269;hinge.position.y=level+y;
      parcel.position.set(x,level+y-.035,.397);
      moving(hinge,.27,0,.128,.54,.333,.043,door);
      moving(hinge,.47,.043,.158,.045,.035,.018,ink);
      return true;
    }
    return col===2&&row>=1&&row<=2;
  }});
  box(-.30,1.13,.36,.54,.693,.055,'#42544f');
  k.face(-.30,height(-.30,1.20,.398),.398,.43,.36,printBoard({tag:'POST',title:'取件',sub:'触屏取件',color:'#294847'}),0,true);
  k.face(0,height(0,2.02,.34),.339,3.35,.33,(g,w,h)=>{
    g.fillStyle='#405b51';g.fillRect(0,0,w,h);g.fillStyle='#f0e9cb';g.textAlign='center';
    g.font='bold '+Math.floor(h*.66)+'px sans-serif';g.fillText('华地润园　邻里快递柜',w/2,h*.76,w*.87);
  });
  let state='ready',openness=0;
  function setState(s){state=s;parcel.visible=s!=='collected';}
  return {
    near:(x,z)=>Math.abs(x)<1.79&&z>.49&&z<2.45,
    label:()=>state==='ready'?'开启快递柜':state==='open'?'领取包裹':state==='collected'?'关闭柜门':'取件已完成',
    use(toast){
      if(state==='ready'){setState('open');toast('取件柜已打开','绿屏右侧的小格内有一件牛皮纸包裹。');}
      else if(state==='open'){setState('collected');toast('已取出包裹','请随手关上柜门。');}
      else if(state==='collected'){state='closed';toast('柜门已关闭','本次取件完成。');}
    },
    update(time,dt,near,weather,x,z){
      // An unattended or completed transaction resets only after the resident steps away.
      if(Math.hypot(x,z)>3.9&&state!=='ready')state='closed';
      const target=state==='open'||state==='collected'?1:0;
      openness+=Math.sign(target-openness)*Math.min(Math.abs(target-openness),dt*2.5);
      hinge.rotation.y=-1.56*openness;
      if(!openness&&state==='closed'&&Math.hypot(x,z)>3.9)setState('ready');
    },
    get state(){return state;}
  };
}
