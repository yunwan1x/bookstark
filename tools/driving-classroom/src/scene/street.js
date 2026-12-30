import {outdoorsKit,random,tint} from './outdoor-mesh.js'
const flagstone=[.508,.51,.992,.993]
const granite=[.005,.51,.488,.992]
const cover=[.004,.009,.492,.487]
export function greenery(g,rng,x,z,scale){
  const {quad}=g
  const rod=(a,b,r,r2,color,n)=>g.rod(a,b,r,r2,color,n,'bough')
  // A narrow view of the actual planting footprint when the full crown
  // would hide the road. It is excluded from shadows and reflections.
  for(let j=0;j<6;j++){
    const a=2.39996*j+x*.23+z*.31,dx=Math.sin(a),dz=Math.cos(a)
    const half=.59*scale,y=2.41+.075*j
    const pt=(u,v)=>[x+half*(dx*u-dz*v)+dx*.425,y+.21*v,z+half*(dz*u+dx*v)+dz*.425]
    const k=j%2*.5
    quad('crown',pt(-1,-1),pt(1,-1),pt(1,1),pt(-1,1),tint(0xc3d69c,.68+j*.033),[k+.008,.508,k+.49,.992])
  }
  function spray(x,y,z,w,h,az,tilt,tone){
    const k=Math.floor(rng()*4),u=k%2*.5,v=Math.floor(k/2)*.5
    function pt(i,j){
      const a=i*w/2,b=j*h/2*Math.sin(tilt)
      return [x+a*Math.cos(az)-b*Math.sin(az),y+j*h/2*Math.cos(tilt),z+a*Math.sin(az)+b*Math.cos(az)]
    }
    quad('spray',pt(-1,-1),pt(1,-1),pt(1,1),pt(-1,1),tone,[u+.005,v+.005,u+.495,v+.495])
  }
  const trunk=0x625747
  const bend=.16*Math.sin(z*1.835+x)
  const p=[x+.10*scale+bend,(2.56+.25*Math.sin(z))*scale,z+.16-.52*bend]
  rod([x,.125,z],p,.164*scale,.117*scale,trunk,10)
  rod([x,.143,z],[x+.046,1.08*scale,z+.066],.168*scale,.152*scale,0xc6c4b8,10)
  const a0=rng()*6
  for(let j=0;j<7;j++){
    const a=a0+j*2.39996,dist=scale*(.74+.32*rng())
    const c=Math.cos(a),s=Math.sin(a)
    const end=[p[0]+dist*c,p[1]+scale*(.62+.634*rng()),p[2]+dist*s]
    const off=[p[0]-.062,p[1]-.66+.097*j,p[2]-.035]
    rod(off,end,(.091-.04*(j%2))*scale,.043*scale,trunk)
    const tip=[end[0]+dist*c*.68,end[1]+scale*(.79+1.2*rng()),end[2]+dist*s*.68]
    rod(end,tip,.044*scale,.013*scale,trunk)
    if(Math.abs(z)<24)for(const k of [-1,1]){
      const knot=[tip[0]-k*s*.72,tip[1]-.11+.442*rng(),tip[2]+c*k*.72]
      rod(end,knot,.024,.006,trunk,5)
      spray(...knot,scale*2.64,scale*2.2,a+1.22*k,.54*k,tint(0xb8c89d,.66+.27*rng()))
    }
    spray(...tip,scale*3.15,scale*2.76,a,.36+rng()*.8,tint(0xdae5ad,.61+.35*rng()))
  }
  for(let i=0;i<6;i++)spray(x+.48*(rng()-.5),(5.9+rng())*scale,z+.65*(rng()-.5),
    4*scale,3.62*scale,a0+i*.86,-1.1+rng()*2.4,tint(0xd5dfb8,.78+.21*rng()))
}
export function sidewalk(g,rng,dir,x){
  const {floor,box,quad,rod}=g
  const at=d=>x+dir*d
  for(let i=-50;i<=50;i++){
    const z=.997*i,dy=.145+(rng()-.5)*.003
    const shade=tint(0xf3f0e8,.91+rng()*.2)
    box('paving',at(.085),dy/2,z,.17,dy,.989,shade,granite)
    box('basic',at(.096),.064,z,.14,.128,.997,0x635e58)
    if(i%3===0){
      floor('paving',at(2.35),z,4.36,2.992,.133,tint(0xd0ceca,.94+.07*rng()),flagstone)
      floor('paving',at(5.94),z,2.93,2.992,.132,tint(0xdedbd4,.85+.12*rng()),flagstone)
    }
  }
  floor('bed',at(1.226),0,1.303,100,.152,0xb7b18f,[0,0,.82,54])
  for(const d of [.57,1.89])box('paving',at(d),.159,0,.083,.12,100,0xb6aea3,granite)
  for(let i=-7;i<=7;i++){
    const z=i*7.24+(dir>0?1.68:-2.31)
    const x0=at(1.234)
    greenery(g,rng,x0,z,.91+.19*rng())
    for(let k=0;k<9;k++){
      const xx=x0+.485*(rng()-.5),zz=z+.837*(k-4)
      const h=.35+rng()*.326
      for(let l=0;l<3;l++){
        const a=rng()*3.14,bx=.61*Math.sin(a),bz=.61*Math.cos(a)
        const v=rng()>.5?.004:.505
        quad('hedge',[xx-bx,.1,zz-bz],[xx+bx,.1,zz+bz],[xx+bx,h,zz+bz],[xx-bx,h,zz-bz],
          tint(0xb9b86f,.71+.22*rng()),[.504,v,.993,v+.487])
      }
    }
    if(i%3===-1||i%3===2){
      const pole=[at(.38),6.56,z+1.95]
      rod([pole[0],.11,pole[2]],pole,.082,.039,0x545a5c,9)
      rod(pole,[at(-1.18),6.9,pole[2]],.041,.031,0x484a44)
      box('basic',at(-1.35),6.9,pole[2],.81,.095,.281,0x3d4143)
      box('basic',at(-1.35),6.846,pole[2],.672,.029,.228,0xb3b0a4)
    }
  }
  // Freestanding shopfront piers, plinths, projecting balconies and
  // window recesses give the moving camera real parallax at the sidewalk.
  function elevation(key,d,low,high,a,b,color,uv){
    if(dir<0)[a,b]=[b,a]
    quad(key,[at(d),low,a],[at(d),low,b],[at(d),high,b],[at(d),high,a],color,uv)
  }
  for(let j=-3;j<=3;j++){
    const start=18*j-9
    const wall=6.05+1.27*rng(),storeys=2+Math.floor(4*rng())
    const type=j%2===0?'apt':'estate',base=tint(0xd8d5c8,.76+.24*rng())
    const roof=3.74+3.1*storeys
    box('roof',at(wall+4.46),roof/2,start+9,8.8,roof,17.92,0x7a756d)
    for(const d of [.13,8.76])box('basic',at(wall+d),roof+.159,start+9,.18,.321,17.91,0xaea69c)
    for(const z of [start+.1,start+17.79])box('basic',at(wall+4.46),roof+.153,z,8.67,.302,.16,0xbfb7ad)
    const ducts=j%3===0?[4.31,6.3]:j%3===1?[12.4]:[3.17,5.28,14.6]
    for(const dz of ducts){
      const z=start+dz
      box('roof',at(wall+2.11),roof+.36,z,1.72,.77,1.12,0xc6c2b5)
      for(const d of [1.72,2.48])box('basic',at(wall+d),roof+.772,z,.57,.06,.61,0x494847)
    }
    // Assign each shopfront once per 36 m. Awnings and recessed trim
    // are independent geometry, with their own sun shadows.
    for(let k=0;k<4;k++){
      const shop=[6,2,7,4,1,5,0,3][(j*4+k+(dir<0?19:16))%8]
      const z=start+4.5*k,v=.25*Math.floor(shop/2),u=(shop%2)*.5
      const frameColor=[0x7e664c,0x495555,0x434549,0x7e8c89][(shop+Math.abs(j))%4]
      if([0,1,5,6].includes(shop)){
        const eave=shop===0||shop===1?0x4f6352:0x825548
        const edge=wall-.94
        quad('basic',[at(wall),3.348,z],[at(edge),2.945,z],[at(edge),2.945,z+4.5],[at(wall),3.348,z+4.5],eave)
        box('basic',at(edge),2.886,z+2.25,.036,.123,4.48,eave)
      }
      for(const q of [1.38,3.12])box('basic',at(wall-.046),1.67,z+q,.096,2.435,.049,frameColor)
      elevation('shop',wall,.28,3.41,z+.04,z+4.46,tint(0xb5bdc4,.86+rng()*.29),[u+.008,v+.008,u+.491,v+.241])
      box('basic',at(wall-.1),1.824,z,.5,3.65,.267,base)
      box('basic',at(wall-.19),.2,z+2.25,.44,.377,4.43,0x63605c)
      box('basic',at(wall-.27),3.54,z+2.25,.86,.29,4.46,tint(0x383c3d,.86+rng()*.32))
      for(const y of [.54,2.66])box('basic',at(wall-.037),y,z+2.25,.076,.046,4.43,0x444442)
    }
    elevation(type,wall,3.62,3.62+storeys*3.09,start,start+18,0xf3f4f5,[.012,.013,.989,.989])
    for(let n=0;n<=storeys;n++)box('basic',at(wall-.13),3.69+3.09*n,start+9,.54,.23,17.96,base)
    for(let n=0;n<=4;n++)box('basic',at(wall-.082),3.67+1.55*storeys,start+n*4.5,.21,3.09*storeys,.23,base)
  }
}
export function streetSolids(right=2.4,left=-7.06){
  const shapes=[]
  for(const dir of [1,-1]){
    const edge=dir>0?right:left
    for(let i=-7;i<=7;i++){
      const z=i*7.24+(dir>0?1.68:-2.31)
      shapes.push({x:edge+dir*1.226,z,w:1.72,l:7.24,h:1.05},
        {x:edge+dir*1.234,z,w:.64,l:.61,h:5.52})
      if(i%3===-1||i%3===2)shapes.push({x:edge+dir*.38,z:z+1.95,w:.39,l:.39,h:6.99})
    }
  }
  return shapes
}
export function street({drain,marks,curb=true}){
  return args=>{
    const g=outdoorsKit(args),rng=random(7454)
    const {box,floor,quad}=g
    // Carry the foundation under the expansion joints between shops.
    floor('bed',0,0,124,181,-.127,0x868b73,[0,0,28,45])
    floor('asphalt',-1.81,0,30,181,0,0xc6c7cc)
    if(curb){
      for(const s of [1,-1])sidewalk(g,random(s>0?7454:22832),s,s>0?2.4:-7.06)
    }
    for(const m of marks)floor('paint',m.x,m.z,m.w,m.l,.003,m.color||0xeae9df)
    if(drain){
      for(const z of [drain.z,-8.26,4.17,18.15,-19.51]){
        const {x,w,l}=drain
        floor('iron',x,z,w+.042,l+.052,.004,0x342e2b)
        floor('iron',x,z,w,l,.006,0x111214)
        for(const s of [-1,1]){
          box('iron',x+s*(w/2-.009),.008,z,.022,.012,l,0x978b78)
          box('iron',x,.008,z+s*(l/2-.009),w,.012,.022,0xa3957f)
        }
        for(let j=-4;j<=4;j++)box('iron',x+w*.099*j,.008,z,.015,.012,l-.029,j%3===1?0x787773:0x908c80)
        box('iron',x,.009,z,w,.012,.026,0x878783)
      }
    }
    for(const z of [-4.73,12.31,-20.11])
      floor('cover',-2.47,z,.73,.73,.0035,0xd9d0c6,cover)
    // A distant street wall at either end of this short training block.
    for(const sign of [-1,1])for(let j=-4;j<=4;j++){
      const z=61*sign+(j%3)*5,high=7+8*rng()
      {
        const x=15*j-10
        quad('estate',[x,0,z],[x+15,0,z],[x+15,high,z],[x,high,z],0xb9b9b5)
      }
    }
    return g.finish()
  }
}
