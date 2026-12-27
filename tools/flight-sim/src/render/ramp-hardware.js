import * as T from 'three'

const tau=Math.PI*2,dark=0x303640,alloy=0xa5abb1,chrome=0xcad1d5
// The parked fleet has no moving parts. Keep gear, flight controls and
// engine details in the body batch shared by each aircraft type.
export function hardware(body){
  function rod(a,b,r,tint=alloy,n=6){
    const direction=new T.Vector3().subVectors(new T.Vector3(...a),new T.Vector3(...b)).normalize()
    const right=new T.Vector3(0,0,1)
    if(Math.abs(direction.z)>.88)right.set(1,0,0)
    right.cross(direction).normalize()
    const up=new T.Vector3().crossVectors(direction,right)
    const p=(a,i)=>new T.Vector3(...a).addScaledVector(right,r*Math.cos(i*tau/n))
      .addScaledVector(up,r*Math.sin(i*tau/n)).toArray()
    for(let j=0;j<n;j++)body.quad(p(a,j),p(b,j),p(b,j+1),p(a,j+1),tint)
  }
  function gear(side,short){
    // A single steering barrel carries the twin nose wheels. The wing
    // units use dual tyres on each axle, with the brakes on the inside.
    const steel=0x69737d,tire=0x242830
    function wheel(x,z,r,w){
      const q=(i,m,d)=>[x+Math.cos(i*tau/20)*r*m,r+Math.sin(i*tau/20)*r*m,z+d*side*w]
      const band=(r0,d0,r1,d1,c)=>{
        for(let i=0;i<20;i++)body.quad(q(i,r0,d0),q(i,r1,d1),q(i+1,r1,d1),q(i+1,r0,d0),c)
      }
      band(.33,-1,.864,-1,tire)
      band(.864,-1,1,-.685,0x30343b)
      band(1,-.685,1,.685,tire)
      band(1,.685,.864,1,0x35393e)
      band(.864,1,.574,1,0x262a32)
      band(.574,1,.488,1.029,alloy)
      band(.488,1.029,.342,.824,steel)
      band(.342,.824,.199,.911,alloy)
      band(.199,.911,.154,1.18,steel)
      band(.154,1.18,0,1.18,chrome)
      for(let j=0;j<20;j+=2)
        body.quad(q(j,.282,1.07),q(j,.36,1.07),q(j+.59,.36,1.07),q(j+.59,.282,1.07),dark)
    }
    wheel(8,.356*side,.54,.216)
    if(side===1){
      rod([8,.54,-.57],[8,.54,.57],.118,steel)
      rod([8,.55,0],[8,2.12,0],.138,chrome,10)
      rod([8,1.43,0],[8,3.61,0],.205,alloy,10)
      rod([8,1.42,0],[8,1.56,0],.241,steel,10)
      rod([8,1.89,0],[9.83,3.78,0],.103,steel)
      rod([8,2.683,0],[8.89,2.843,0],.041,dark)
    }
    for(const y of [1.94,2.47])rod([8,y,-.19*side],[8,y,.19*side],.137,alloy)
    for(const y of [.682,1.474])rod([8.1,y,.079*side],[8.47,1.14,.079*side],.059,steel)
    rod([7.86,.511,.158*side],[7.78,2.94,.158*side],.025,dark)
    body.quad([7.32,3.426,.56*side],[8.55,3.426,.56*side],[8.55,2.674,.7*side],[7.32,2.674,.7*side],0xb6bec4)
    body.quad([7.34,2.763,.685*side],[8.52,2.763,.685*side],[8.52,2.729,.699*side],[7.34,2.729,.699*side],steel)
    const z=side*5.38,x=short?32.72:32.45
    for(const u of short?[32,33.44]:[31,32.45,33.9]){
      for(const t of [-1,1])wheel(u,z+t*.45,.705,.254)
      rod([u,.705,z-.47],[u,.705,z+.47],.189,steel)
    }
    rod([x-(short?.76:1.52),.838,z],[x+(short?.76:1.52),.838,z],.231,steel)
    rod([x,.71,z],[x,2.826,z],.207,chrome,10)
    rod([x,2.003,z],[x,5.172,z],.284,alloy,10)
    for(const y of [1.028,1.973,2.54])rod([x,y,z],[x,y+.163,z],.328,steel,10)
    rod([x,1.734,z],[x-2.991,4.766,z*.62],.129,alloy)
    rod([x,3.329,z],[x-1.733,3.517,z*.776],.061,dark)
    for(const t of [-1,1]){
      rod([x+.184,1.17,z+t*.135],[x+.712,1.616,z+t*.135],.082,steel)
      rod([x+.712,1.616,z+t*.135],[x+.225,2.155,z+t*.135],.089,steel)
      rod([x-.217,1.134,z+t*.211],[x-.291,4.614,z+t*.211],.039,dark)
    }
    body.quad([x-1.098,4.512,z+side*.893],[x+1.112,4.512,z+side*.893],
      [x+1.112,2.72,z+side*1.092],[x-1.098,2.72,z+side*1.092],0x969ca0)
  }

  function engine(i,side,cargo,barrel){
    const x0=i?28:21.7,h0=3+i*.86,z0=side*(10.27+9.45*i),sc=cargo?.84:1
    const p=(x,y,z)=>[x0+x*sc,h0+y*sc,z0+z*sc]
    const duct=(rings,n=32)=>barrel(rings.map(([x,r,tint])=>[x0+x*sc,h0,r*sc,tint]),z0,n)
    duct([[1.58,.001],[1.58,1.47,0x101419],[.78,1.465,0x212831],[.22,1.476,0x394551],
      [.047,1.507,0x969fa8],[0,1.59,0xbac2c5],[.073,1.701,0xd4d9d8],[.44,1.791,0xc4cacd],
      [.47,1.797,0x495565],[1.83,1.852],[2.765,1.855],[2.805,1.848,0x687283],
      [3.01,1.848],[4.83,1.669],[4.88,1.657,0x5f6b75],[5.31,1.35,0x8c969f],
      [5.32,1.14,0x343a42],[4.61,1,0x23282b],[6.42,.87,0x787f85],[6.47,.58,0x151c21],
      [7.02,.14,0x302b2a]])
    const fan=(a,r,x)=>p(x,r*Math.cos(a),r*Math.sin(a))
    for(let j=0;j<20;j++){
      const a=j*tau/20
      for(let k=0;k<4;k++){
        const blade=(t,w)=>fan(a+.46*t*t+.267*w,.271+1.182*t,1.302-.237*t+.22*w)
        const u=k/4,v=(k+1)/4
        body.quad(blade(u,0),blade(u,1),blade(v,1),blade(v,0),0x434b55)
        body.quad(blade(u,0),blade(u,.072),blade(v,.072),blade(v,0),0x89919a)
      }
    }
    duct([[.804,.004],[.846,.149,dark],[.985,.26,dark],[1.287,.338,0x242932],[1.55,.351,0x23262e]],20)
    for(let j=0;j<13;j++){
      const mark=(k,w)=>fan(k*.392,.039+.017*k+w,.792+.087*(k/12)**2+.073*k/12)
      body.quad(mark(j,0),mark(j,.027),mark(j+1,.027),mark(j+1,0),0xd4d4c5)
    }
    // The pylon is a closed saddle. Keep its cheek above the intake.
    const cap=i?3.301:2.967,sections=[[1.06,1.71,1.94,.111],[3.8,1.243,2.16,.32],
      [6.24,1.046,cap,.352],[9.6,1.934,cap,.118]]
    for(let j=0;j<3;j++){
      const at=(n,t,v)=>p(sections[n][0],sections[n][t],v*sections[n][3])
      for(const v of [-1,1])body.quad(at(j,1,v),at(j,2,v),at(j+1,2,v),at(j+1,1,v),0xadb5bc)
      for(const t of [1,2])body.quad(at(j,t,-1),at(j,t,1),at(j+1,t,1),at(j+1,t,-1),t===1?0x606a77:chrome)
    }
  }
  return {gear,engine,rod}
}
