export const paiheRailKey='railHub10210657433';
export const paiheRailWay='1116378604';
export const paiheFrame=Object.freeze({spacing:19.78,length:19.22,zero:-8,bogieInset:2.60,wheelBottom:-.02,count:7});
const railhead=.21;
const charts=new WeakMap();

// The loading berth is on the first straight of one mapped private spur. The
// original renderer used a single chord through the terrain for that entire
// 1.25 km straight; its cars instead sampled terrain under themselves.
export function paiheRailProfile(site,rail,ground,linePose){
 const ref=site?.path?.[0],row=ref&&rail[Math.abs(ref)-1];
 if(site?.key!==paiheRailKey||site.path.length!==1||String(row?.[0])!==paiheRailWay||
    !row?.[3]||row[3].length<2)return null;
 let byGround=charts.get(row[3]);if(!byGround){byGround=new WeakMap();charts.set(row[3],byGround);}
 const old=byGround.get(ground);if(old&&old.ref===ref)return old;
 const src=ref<0?row[3].slice().reverse():row[3],base=linePose(src);
 const [a,b]=src,firstLen=Math.hypot(b[0]-a[0],b[1]-a[1]);
 if(firstLen<730||(a[2]??0)!==0||(b[2]??0)!==0)return null;
 const divisions=Math.ceil(firstLen/6),nx=(b[0]-a[0])/firstLen,nz=(b[1]-a[1])/firstLen;
 const groundAt=d=>ground(a[0]+nx*d,a[1]+nz*d);
 function level(d){
  if(d<=0||d>=firstLen)return groundAt(d);
  // Smooth only the vertical alignment. The blend ends at the old survey
  // point with identical height and leaves the remainder of the spur alone.
  const terrain=groundAt(d),weight=Math.min(1,d/18,(firstLen-d)/18);
  const smoothed=(groundAt(d-12)+2*groundAt(d-6)+3*terrain+2*groundAt(d+6)+groundAt(d+12))/9;
  return terrain+weight*(Math.max(terrain-.03,smoothed)-terrain+.09);
 }
 const absolute=[],relative=[];
 for(let i=0;i<=divisions;i++){
  const d=firstLen*i/divisions,x=a[0]+nx*d,z=a[1]+nz*d,y=level(d);
  absolute.push([x,z,y]);relative.push([x,z,i===0||i===divisions?0:y-ground(x,z)]);
 }
 for(const p of src.slice(2)){
  const [x,z,y=0]=p;absolute.push([x,z,ground(x,z)+y]);relative.push(p);
 }
 const surface=linePose(absolute),gaugeY=d=>surface.at(d).y+railhead;
 const {length,zero,bogieInset,wheelBottom}=paiheFrame,arm=length/2-bogieInset;
 const path={...base,railheadAt:gaugeY,at(d,span=1.2){
  const q=base.at(d,span),p=surface.at(d,span);
  return {...q,y:p.y-ground(q.x,q.z),pitch:p.pitch};
 },carAt(d){
  const q=base.at(d,8),lo=gaugeY(d+zero-arm),hi=gaugeY(d+zero+arm);
  const pitch=-Math.atan2(hi-lo,2*arm);
  // Place the existing four axles about the wagon's actual -8 m body origin,
  // compensating for rotation around an offset pivot rather than its centre.
  const y=(lo+hi)/2-wheelBottom*Math.cos(pitch)+zero*Math.sin(pitch);
  return {...q,y,pitch};
 }};
 const chart={ref,path,firstLen,railheadAt:gaugeY,points:ref<0?relative.reverse():relative};
 byGround.set(ground,chart);return chart;
}
