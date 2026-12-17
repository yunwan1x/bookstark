import {printBoard} from '../landmarks/landmark-kit.js';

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
  for(let col=0;col<6;col++)for(let row=0;row<4;row++){
    const x=-1.45+col*.574,y=.59+row*.358;
    if(col===3&&row===2){
      hinge.position.x=x-.269;hinge.position.y=level+y;
      parcel.position.set(x,level+y-.035,.397);
      moving(hinge,.27,0,.128,.54,.333,.043,door);
      moving(hinge,.47,.043,.158,.045,.035,.018,ink);
    }else if(col===2&&row>=1&&row<=2)continue;
    else {box(x,y,.354,.542,.334,.038,(row+col)%4?door:'#b1beb0');box(x+.196,y+.034,.381,.052,.037,.014,ink);}
  }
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
