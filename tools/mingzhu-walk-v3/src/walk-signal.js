// Pedestrian countdowns share a digit atlas. Updating a lamp only moves its UV window.
let sheet;
function atlas(T) {
  if(sheet)return sheet;
  const canvas=document.createElement('canvas');
  canvas.width=704;canvas.height=384;
  const g=canvas.getContext('2d');
  for(let state=0;state<2;state++)for(let digit=0;digit<10;digit++){
    const x=digit*64,y=state*192;g.fillStyle='#182221';g.fillRect(x,y,64,192);
    g.fillStyle=state?'#70ffad':'#ff795e';g.textAlign='center';
    g.font='700 83px monospace';g.fillText(String(digit),x+32,y+127,62);
  }
  for(let state=0;state<2;state++){
    g.save();g.translate(640,state*192);g.fillStyle='#182221';g.fillRect(0,0,64,192);
    g.strokeStyle=g.fillStyle=state?'#70ffad':'#ff795e';g.lineWidth=6;g.lineCap='round';
    g.beginPath();g.arc(32,45,8,0,Math.PI*2);g.fill();
    for(const path of state?[[32,63,26,95,13,132],[26,95,41,109,47,132],[30,67,43,82,53,76],[30,68,17,84,13,102]]:
      [[32,63,32,99,23,133],[32,98,42,133],[30,68,18,78,18,100],[34,68,46,78,46,100]]){
      g.beginPath();g.moveTo(path[0],path[1]);for(let i=2;i<path.length;i+=2)g.lineTo(path[i],path[i+1]);g.stroke();
    }g.restore();
  }
  sheet=new T.CanvasTexture(canvas);sheet.colorSpace=T.SRGBColorSpace;return sheet;
}
export function walkDisplay(T,parent,x,y,z,angle,width=.49,symbol=false){
  const root=new T.Group();root.name="人行横道倒计时";root.position.set(x,y,z);root.rotation.y=angle;parent.add(root);
  const frame=new T.Mesh(new T.BoxGeometry(width*(symbol?1.62:1.13),width*.71,.10),new T.MeshStandardMaterial({color:0x273632,roughness:.68}));
  root.add(frame);
  const geom=new T.PlaneGeometry(width/2,width*.61),mat=new T.MeshBasicMaterial({map:atlas(T),toneMapped:false});
  const digits=(symbol?[0,2,-2]:[-1,1]).map(s=>{const panel=new T.Mesh(geom.clone(),mat);panel.position.set(s*width*.25,0,.052);root.add(panel);return panel.geometry.attributes.uv;});
  let latest=-1;
  return (walk,sec)=>{
    const n=Math.max(0,Math.min(99,sec|0)),key=n+100*Number(walk);
    if(latest===key)return;latest=key;
    digits.forEach((uv,i)=>{
      const d=i===2?10:i?n%10:Math.floor(n/10),v=walk?0:.5;
      uv.setXY(0,(d+.01)/11,v+.495);uv.setXY(1,(d+.99)/11,v+.495);
      uv.setXY(2,(d+.01)/11,v+.005);uv.setXY(3,(d+.99)/11,v+.005);uv.needsUpdate=true;
    });
  };
}
export function secondsUntilChange(time,isWalk){
  const t=Math.floor(time),now=isWalk(t);
  let s=1;while(s<99 && isWalk(t+s)===now)s++;
  return s;
}
