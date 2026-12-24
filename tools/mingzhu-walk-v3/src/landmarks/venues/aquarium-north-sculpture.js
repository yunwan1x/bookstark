import {fishBody} from './aquarium-fauna.js';

// North public forecourt: original freestanding sculpture, not a photo texture or survey.
// https://youimg1.c-ctrip.com/target/10061f000001gqusn7170.jpg (full basin; date unknown)
// https://touch.travel.qunar.com/comment/3887519 (2015 post; frame and canopy only).
// The existing A7 cylinder has radius 1 and 12 sides: 6 × 4.1 are its *radii*.
// Work in the pool's own coordinates: u → visitor's right, v → visitor, y → up.
// This is a single static registered q geometry; no new solids, physics, water pass or actors.
export function aquariumNorthSculpture(T, observe) {
  const p=[],c=[],tri=[],palette=new Map();
  const rgb=k=>{if(!palette.has(k))palette.set(k,new T.Color(k));return palette.get(k);};
  const put=([u,y,v],paint)=>{p.push(-u,y,-v);rgb(paint).toArray(c,c.length);};
  const face=(vertices,paint)=>{const k=p.length/3;for(const v of vertices)put(v,paint);
    for(let j=1;j+1<vertices.length;j++)tri.push(k,k+j,k+j+1);};
  const feature=(name,build)=>{const lo=p.length/3;build();observe?.(name,lo,p.length/3);};
  // Reuse the aquarium's actual continuous-section mesher (as for its existing fauna).
  // Its normal geometry/attribute sink feeds this one combined vertex-colour geometry.
  // No per-stone/per-flipper Geometry, material, Object3D, texture or updater is created.
  const profile=(rows,project,paint,sides=12)=>{
    const k=p.length/3;
    fishBody({T,geometry(points,idx){for(let j=0;j<points.length;j+=3){
      const [u,h,v]=project(points[j],points[j+1],points[j+2]);p.push(-u,h,-v);}
      for(const j of idx)tri.push(k+j);
      return {setAttribute(_key,attr){for(const value of attr.array)c.push(value);}};
    }},rows,(up,length)=>rgb(paint(up,length)),sides);
  };
  const tau=2*Math.PI;
  // All radii interpolate the actual two ends of an original cylinder chord, not
  // a smooth circumscribed ellipse which would leak through its faceted edge.
  function rimPoint(k,t,scale,y){
    const a=tau*k/12,b=tau*(k+1)/12;
    return [6*scale*((1-t)*Math.sin(a)+t*Math.sin(b)),y,
      4.1*scale*((1-t)*Math.cos(a)+t*Math.cos(b))];
  }
  const limestone=[0x9d927f,0xb1a58c,0xa79b85,0xb6aa91,0x948b7c,0xb1a695];
  const caps=[0xbeb39d,0xcbbea2,0xbdb39f,0xc5b9a3];
  feature('broken rock surround',()=>{
    let n=0;
    for(let k=0;k<12;k++){
      const cuts=k%4===2?[0,.38,.68,1]:[0,[.46,.58,.52][k%3],1];
      for(let j=0;j+1<cuts.length;j++,n++){
        const l=cuts[j]+.006,r=cuts[j+1]-.006,h=[.92,.78,1.02,.84,.96,.76,.91][(n*3+k)%7];
        const il=.822+.009*(n%4),ir=.844-.012*(n%3);
        const border=(t,f,y)=>rimPoint(k,t,f,y);
        const bottom=[border(l,.994,.34),border(r,.991,.34),border(r-.013,ir,.34),border(l+.01,il,.34)];
        const joint=[border(l+.01,.998,h-.19),border(r-.010,.998,h-.13),border(r-.023,ir+.007,h-.16),border(l+.023,il-.006,h-.18)];
        const top=[border(l+.024,.959,h+.01),border(r-.031,.967,h-.037),border(r-.036,ir+.029,h+.021),border(l+.028,il+.021,h-.015)];
        for(let s=0;s<4;s++){const e=(s+1)%4;
          face([bottom[s],bottom[e],joint[e],joint[s]],limestone[(n+s)%6]);
          face([joint[s],joint[e],top[e],top[s]],limestone[(n+s+1)%6]);}
        const mid=border((l+r)/2,.907,h+.034);
        for(let s=0;s<4;s++)face([top[s],top[(s+1)%4],mid],caps[(n+Math.floor(s/2))%4]);
      }
    }
  });
  // Static cast waves, not splashing spray. White lips follow the mint-green volumes.
  for(const side of [-1,1])feature(side<0?'port wave':'starboard wave',()=>{
    for(const [i,v] of [[0,-.52],[1,.72]]){
      const z0=i?.68:.62, shift=i?.17:0;
      const rows=[[0,.025,.025,0],[.16,.23,.15,.015],[.58,.45,.23,.12],
        [1.08,.51,.31,.24],[1.55,.45,.37,.40],[1.96,.38,.40,.54],[2.16,.33,.31,.68],[2.29,.23,.19,.79],[2.35,.045,.065,.82]];
      profile(rows,(x,y,l)=>[side*((i?3.94:4.23)-l*(i?.67:1)-shift),
        z0+y*(i?.73:1),v+side*x-.10*l],
      up=>up>.61?0xe0e9db:up>.10?0xb0d5ce:up>-.53?0x8bbabb:0x75a8ab,10);
    }
  });
  feature('arched whale stock and flukes',()=>{
    const rows=[[0,.76,.48],[.24,.76,.48],[.62,.67,.46],[1.12,.60,.43],
      [1.7,.53,.41],[2.18,.46,.40],[2.60,.40,.36],[2.88,.34,.30],[3.04,.25,.22],[3.10,.09,.11]];
    profile(rows,(x,y,h)=>[.59-.019*h-.071*h*h+x,.46+h,.24-.12*h-y],
      (up,h)=>up<-.56?0xaebbbd:up<-.02?0x829299:up<.36?0x4b5961:0x283640,16);
    // One blade projects toward the visitor; the other turns back into the pool.
    // Unequal projected lengths give depth from the native north approach.
    for(const [du,dv,len,dip] of [[-.931,.365,2.10,.70], [.64,-.768,1.89,.28]]){
      const rows=[[0,.25,.23],[.19,.34,.21],[.40,.36,.17],[.62,.31,.13],
        [.80,.24,.085],[.94,.10,.049],[1,.012,.012]];
      profile(rows,(x,y,t)=>[-.05+du*t*len+dv*x,3.38+.22*Math.sin(Math.PI*t)-dip*t*t+y,
        -.08+dv*t*len-du*x],(up,t)=>up>.45&&t<.66?0x77888e:up>-.25?0x35434d:0x202b33,12);
    }
  });
  for(const s of [-1,1])feature(s<0?'port sea animal':'starboard sea animal',()=>{
    const sc=s<0?.80:1.03, lift=s<0?1.17:.91, back=s<0?-.91:-.55;
    const at=(x,y,l)=>[s*((s<0?3.88:4.23)-l*sc),.91+y*lift+.19*l,back+s*x-.055*l];
    const rows=[[0,.03,.035,.01],[.12,.16,.11,.02],[.42,.33,.23,.04],
      [.77,.38,.33,.11],[1.02,.38,.37,.22],[1.3,.33,.34,.37],
      [1.48,.26,.28,.57],[1.61,.22,.24,.78],[1.76,.205,.215,.88],
      [1.91,.17,.115,.84],[2.04,.055,.07,.86],[2.06,.009,.012,.86]];
    profile(rows,at,(up,l)=>l>1.99?0x333b3c:up>.32?(s<0?0x666661:0x806f65):up>-.28?0x655c55:0x45494a,12);
    for(const f of [-1,1]){
      const fin=[[0,.115,.070],[.16,.15,.065],[.40,.10,.048],[.56,.055,.036],[.63,.009,.012]];
      profile(fin,(x,y,t)=>at(f*(.23+t*.60)-x,.33-.55*t+y,1.06-t*.85),()=>0x53504c,8);
      const eye=[[-.038,.006,.005],[0,.030,.029],[.038,.006,.005]];
      profile(eye,(x,y,t)=>at(f*.168+x,.925+y,1.79+t),()=>0x222c30,8);
    }
  });
  const mesh=new T.BufferGeometry();mesh.setIndex(tri);
  mesh.setAttribute('position',new T.Float32BufferAttribute(p,3));
  mesh.setAttribute('color',new T.Float32BufferAttribute(c,3));
  mesh.computeVertexNormals();mesh.computeBoundingSphere();mesh.name='合肥海洋世界 · 北门静态仿岩池雕塑';
  return mesh;
}
