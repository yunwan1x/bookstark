// The board redraws only when one of the rooks changes square or is sliding between squares.
export function gardenDetails(k,{T,root,materials,floor}){
  const benchX=.96,benchZ=.27,wood='#8c7452';
  k.box(benchX,.64,benchZ,.74,.065,.56,wood);k.cyl(benchX,.39,benchZ,.145,.44,.145,'#515951');k.solid(benchX,benchZ,.37,.28,.67);
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=432;
  const g=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const board=new T.Mesh(materials.panel,new T.MeshStandardMaterial({map:texture,roughness:.82}));
  board.name='河界象棋盘';board.rotation.x=-Math.PI/2;board.scale.set(.47,.50,1);board.position.set(benchX,floor(benchX,benchZ)+.676,benchZ);root.add(board);
  const pieces=[[4,0,'将'],[3,0,'士'],[4,3,'卒'],[1,2,'炮'],[4,9,'帅'],[4,6,'兵'],[1,7,'炮']];
  function paint(red,black){
    g.fillStyle='#dbc394';g.fillRect(0,0,384,432);g.strokeStyle='#66513a';g.lineWidth=2;
    const X=x=>27+x*41,Y=y=>26+y*42;
    function line(x,y,xx,yy){g.beginPath();g.moveTo(X(x),Y(y));g.lineTo(X(xx),Y(yy));g.stroke();}
    for(let y=0;y<10;y++)line(0,y,8,y);
    for(let x=0;x<9;x++){line(x,0,x,x===0||x===8?9:4);if(x>0&&x<8)line(x,5,x,9);}
    for(const y of [0,7]){line(3,y,5,y+2);line(5,y,3,y+2);}
    g.textAlign='center';g.textBaseline='middle';g.font='22px serif';g.fillStyle='#735d3d';g.fillText('楚 河',109,215);g.fillText('漢 界',274,215);
    [...pieces,[0,red,'车'],[8,black,'車']].forEach(([x,y,c],i)=>{
      g.beginPath();g.arc(X(x),Y(y),16,0,2*Math.PI);g.fillStyle='#f2dfad';g.fill();g.strokeStyle=i>=4&&i!==8?'#994430':'#3f453b';g.lineWidth=2.7;g.stroke();
      g.fillStyle=g.strokeStyle;g.font='bold 21px serif';g.fillText(c,X(x),Y(y)+1);});
    texture.needsUpdate=true;
  }
  const color=['#ab9e86','#b6a78b','#b0a289','#a59b84'];
  for(let row=0;row<7;row++)for(let col=0;col<12;col++){
    const x=(col-5.5)*.485+(row%2)*.13,z=.52+row*.382;
    k.box(x,.146,z,.471,.029,.370,color[(row*5+col*3)%4]);
  }
  for(const x of [-2.98,2.98])for(let j=0;j<15;j++)k.box(x,.158,.46+j*.16,.16,.023,.074,'#606459');
  const lampGlass=new T.MeshBasicMaterial({color:0xffd493,toneMapped:false});
  for(const x of [-2.73,2.73]){
    k.box(x,2.56,1.17,.28,.32,.18,'#47534d');
    const lens=new T.Mesh(materials.unit,lampGlass);lens.scale.set(.248,.16,.045);lens.position.set(x,floor(x,1.29)+2.53,1.29);root.add(lens);
  }
  const lamp=new T.PointLight(0xffc98e,0,9,2);lamp.name='棋廊夜灯';lamp.position.set(.4,floor(0,0)+2.60,.6);root.add(lamp);
  let last='',oldWeather;
  return (time,near,weather)=>{
    if(weather!==oldWeather){oldWeather=weather;const intensity=weather==='night'?11:weather==='dusk'?6:weather==='rain'?3:0;
      lamp.intensity=intensity;lamp.visible=intensity>0;lampGlass.color.setHex(intensity?0xffdf9e:0xb4b4a5);}
    if(near>15&&last)return;
    const turn=Math.floor(time/4.6)%4,progress=Math.max(0,Math.min(1,(time%4.6-1.45)/.85));
    const p=Math.round(progress*10)/10,key=turn+'-'+p;if(key===last)return;last=key;
    paint(turn===0?9-3*p:turn===1?6:turn===2?6+3*p:9,turn===0?0:turn===1?3*p:turn===2?3:3-3*p);
  };
}
