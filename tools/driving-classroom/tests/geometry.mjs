import {bay} from '../src/courses/bay.js'
import {mirror,aperture,lensPoint,reflectedGoal} from '../src/model/optics.js'
import {tyres,local,outline,obstacle,rad} from '../src/model/vehicle.js'
const branches=[0,-.3,.3].map(shift=>bay({shift})),b=branches[0],g=mirror()
const $=k=>document.querySelector(k),m=$('#map').getContext('2d'),c=$('#glass').getContext('2d')
const colors=['#4ae3c8','#ffa466','#c0a3ff']
function poly(pts,fill,stroke,w=.032,dash=[]){
 m.beginPath();for(const [x,,z] of pts)m.lineTo(x,z);m.setLineDash(dash)
 if(fill){m.fillStyle=fill;m.fill()} if(stroke){m.lineWidth=w;m.strokeStyle=stroke;m.stroke()}m.setLineDash([])
}
function label(s,x,z,col='#eaf5f3'){
 m.save();m.translate(x,z);m.scale(1/57,1/57);m.fillStyle=col;m.font='22px Arial,sans-serif';m.textAlign='center';m.fillText(s,0,0);m.restore()
}
const at=(x,z)=>[x,0,z]
function circle(pt,r,fill){m.beginPath();m.arc(pt[0],pt[2],r,0,Math.PI*2);m.fillStyle=fill;m.fill()}
const rays=[]
for(let y=0;y<230;y++)for(let x=0;x<386;x++){
 const u=(x+.5)/386,v=(y+.5)/230
 if(!aperture(g,u,v))continue
 const {p,ray}=lensPoint(g,u,v)
 const q=p.clone().addScaledVector(ray,-p.y/ray.y)
 rays.push([4*(y*386+x),p.x,p.z,q.x,q.z])
}
function draw(){
 const i=Number($('#scrub').value),p=b.frames[i],hit=reflectedGoal(b,p,g)
 $('output').textContent=p.t.toFixed(2)+' s   /   '+p.gear+'   '+Math.round(p.wheel)+'°'
 m.resetTransform();m.clearRect(0,0,1260,810);m.translate(435,486);m.scale(57,57)
 for(let k=-10;k<15;k++){poly([at(k,-10),at(k,9)],null,'#263740',.01);poly([at(-10,k),at(15,k)],null,'#263740',.01)}
 for(let k=-4;k<6;k++){
   const x=1.32+k*2.64
   poly([at(x,5.5),at(x,.05)],null,'#a2afb3',.1)
   poly([at(x-.513,.05),at(x+.513,.05)],null,'#b6c6ca',.1)
 }
 for(const o of b.objects){
   const a=obstacle(o)
   poly([...a,a[0]],o.car?'#415661':'#725338','#a6b8bd')
   if(o.car){
     m.save();m.translate(o.x,o.z);m.rotate(o.yaw)
     m.fillStyle='#2a3c49';m.fillRect(-.72,-1.21,1.44,2.59)
     m.fillStyle='#556872';m.fillRect(-.68,-.65,1.36,1.45)
     m.fillStyle='#a5bbc9';for(const x of [-.75,.42])m.fillRect(x,-2.06,.33,.14);m.restore()
     label(o.label,o.x,o.z+.14)
   }
 }
 const point=b.goal.point
 for(const [j,br] of branches.entries()){
   poly(br.frames.filter(f=>!(f.i%5)).map(f=>tyres(f,br.car)[3]),null,colors[j],j?.045:.075,j?[.16,.10]:[])
 }
 poly(b.frames.filter(f=>!(f.i%5)).map(f=>outline(f,b.car)[0]),null,'#f9d482',.058,[.12,.095])
 const verts=outline(p,b.car)
 poly([...verts,verts[0]],'#306777','#8edfd7',.045)
 m.save();m.translate(p.x,p.z);m.rotate(p.yaw)
 m.fillStyle='#183748';m.fillRect(-.71,-2.5,1.42,2.67)
 m.fillStyle='#498499';m.fillRect(-.67,-1.91,1.34,1.62)
 for(const x of [-.73,.35]){m.fillStyle='#efebcc';m.fillRect(x,-3.5,.38,.15)}
 for(const [j,pt] of [[-.77,-2.7],[.77,-2.7],[-.77,0],[.77,0]].entries()){
   m.save();m.translate(...pt);m.rotate(p.front[j]||0);m.fillStyle='#091217';m.fillRect(-.11,-.32,.22,.64);m.restore()
 }
 m.restore()
 const pole=local(p,g.center.x,g.center.z)
 const foot=u=>{const {p:h,ray}=lensPoint(g,u,.5),v=h.addScaledVector(ray,11);return local(p,v.x,v.z)}
 poly([pole,foot(0),foot(1),pole],'#6bc6ea32','#7dd4ee',.024)
 if(hit)poly([pole,point],null,'#fff1cd',.037,[.14,.12])
 circle(pole,.108,'#9bdfff');circle(point,.128,'#ffc270')
 label('右镜',pole[0]+.04,pole[2]+.84,'#a4d9ff')
 label('目标车位',0,4.94,'#c8d9df')
 label('左前角外摆',1.05,-5.38,'#f8d591')
 label('右后轮轨迹',9.34,-1.13,'#72e7d4')
 const img=c.createImageData(386,230),v=img.data
 const pillar=b.objects.find(o=>o.id==='pillar'),colX=pillar.x-.245,colZ=pillar.z-.31
 for(const [n,sx,sz,x,z] of rays){
   const [a,,d]=local(p,x,z),[X,,Z]=local(p,sx,sz)
   const l=Math.abs(a-1.32-2.64*Math.round((a-1.32)/2.64)),line=d>=0&&d<=5.5&&(l<=.05||l<=.513&&d<=.1)
   let k=line?0xe9e8da:d>=0?0x476775:0x37505c
   const t=(colX-X)/(a-X),tt=(colX+.49-X)/(a-X)
   if((t>0&&t<1&&Z+(d-Z)*t>=colZ&&Z+(d-Z)*t<=colZ+.62)||(tt>0&&tt<1&&Z+(d-Z)*tt>=colZ&&Z+(d-Z)*tt<=colZ+.62))k=0xb08d56
   if(x<.87)k=0x377686
   v[n]=k>>16;v[n+1]=k>>8&255;v[n+2]=k&255;v[n+3]=255
 }
 c.putImageData(img,0,0)
 if(hit){c.beginPath();c.arc(hit.u*386,hit.v*230,11,0,Math.PI*2);c.strokeStyle='#ffbd71';c.lineWidth=3;c.stroke()}
 $('#vis').innerHTML=hit?'<em>白线内角可见</em>　镜内横向 '+Math.round(hit.u*100)+'% · 纵向 '+Math.round(hit.v*100)+'%':p.t<7?'线角在柱脚后方，还看不见。':'线角已移出镜框。'
 $('#data').innerHTML=branches.map((br,j)=>'<span style="color:'+colors[j]+'">'+['基准','提前','推迟'][j]+'　'+Math.round(br.min.east.d*100)+' cm</span>').join('　')+'<br>右邻车最小净距 · 车身矩形估算'
}
$('#scrub').oninput=draw
for(const btn of document.querySelectorAll('button'))btn.onclick=()=>{$('#scrub').value=Math.round(btn.dataset.t*30);draw()}
draw()
