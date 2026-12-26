const dark=0x464740,amber=0xe7ae3c
// The exposed side wall has a single descending cap. Interpolate both
// endpoints of each section, including at the mouth of the covered ramp.
export function retainingWall(b,r,s,t,side){
  const point=(d,x,y)=>{
    const p=r.pose(d,side*x)
    return [p.x,p.y+y,p.z]
  }
  const band=(id,x,h,H,col,scale=3)=>{
    const y=(f,d)=>typeof f==='function'?f(d):f
    const a=y(h,s),c=y(h,t),u=y(H,s),v=y(H,t)
    b.quad(id,point(s,x,a),point(t,x,c),point(t,x,v),point(s,x,u),col,
      [s/scale,a/scale,t/scale,c/scale,t/scale,v/scale,s/scale,u/scale])
  }
  const top=(id,x,w,h,c)=>{
    const a=typeof h==='function'?h(s):h,z=typeof h==='function'?h(t):h
    b.quad(id,point(s,x,a),point(s,x+w,a),point(t,x+w,z),point(t,x,z),c,
      [x/4,s/4,(x+w)/4,s/4,(x+w)/4,t/4,x/4,t/4])
  }
  if(s>=67){
    band('stone',3.7,-.02,.122,0x8c847b)
    top('pavers',3.7,12.5,.12,0xece9e3)
    top('stone',3.7,.21,.124,0xb9b8b0)
    top('pave',4, .13,.124,0x5f5a51)
    return
  }
  const cap=d=>d<42?3.59:.122+3.468*(67-d)/25
  band('pave',3.7,-.06,cap,0xe4dfd0)
  band('pave',4.07,-.46,cap,0x9d988e)
  band('stone',3.663,d=>cap(d)-.119,cap,0x686864)
  top('pave',3.66,.45,cap,0xc2b9a9)
  if(s>60){
    const a=point(s,4.07,0),d=point(t,4.07,0),e=point(s,12.47,0),f=point(t,12.47,0)
    a[1]=d[1]=e[1]=f[1]=.12
    b.quad('pave',a,e,f,d,0xbcb7ad,[1,s/4,3,s/4,3,t/4,1,t/4])
  }
  if(s>=42){
    const edge=(d,x)=>{const p=point(d,x,0);p[1]=.01;return p}
    b.quad('pave',edge(s,4.07),edge(s,18),edge(t,18),edge(t,4.07),0x8a9775)
    if(!(s%4)&&s<62){
      const p=r.pose(s,side*4.64)
      b.cuboid({...p,y:.28},.92,.56,3.9,0x676e4e,'pave')
      const a=point(s-2,4.43,0),v=point(s+2,4.43,0)
      a[1]=v[1]=.23
      b.quad('blockLeaf',a,v,[v[0],1.29,v[2]],[a[0],1.29,a[2]],0xbabf96,[.503,.252,.747,.252,.747,.497,.503,.497])
    }
  }
  if(s>=66)return
  band('rubber',3.598,0,.14,dark)
  top('rubber',3.598,.1,.14,0xaaa295)
  band('enamel',3.682,.14,.198,amber)
  if(s<59){
    band('enamel',3.682,.205,.56,0x364949)
    band('enamel',3.684,.56,.825,0x157664)
    band('enamel',3.684,.884,.92,0x287668)
    if(s%7===2||s%11===3){
      // Broken rubbing marks follow the tyre-side strip, above the kerb.
      const p=(d,h)=>point(s+d,3.678,h)
      for(let i=0;i<3;i++){
        const y=.29+.033*i+.057*Math.sin(s*.94)
        const a=.1+i*.13,z=.94-i*.07
        b.quad('rubber',p(a,y),p(z,y+.023),p(z,y+.026),p(a+.21,y+.012),i===1?0x212625:0x32332e)
      }
    }
    if(s%3===1){
      const q=(d,y)=>point(d,3.671,y)
      b.quad('enamel',q(s,.195),q(s+.22,.195),q(s+.434,.554),q(s+.214,.554),amber)
      b.quad('foil',q(s+.35,.649),q(s+.63,.649),q(s+.63,.762),q(s+.35,.762),0xffde8a)
    }
    if(s<42){
      for(const h of [2.68,2.79])band('metal',3.612,h,h+.064,0x555e5c)
      if(s%6===0){
        const p=r.pose(s+.18,side*3.62)
        b.cuboid({...p,y:p.y+2.76},.16,.365,.084,0x404444,'metal')
      }
    }
  }
  if(s%4===0&&s<56){
    const q=(d,y)=>point(d,3.679,y)
    b.quad('solid',q(s,.94),q(s+.018,.94),q(s+.018,cap(s)-.13),q(s,cap(s)-.13),0x8c8981)
  }
}

export function rampEquipment(b,r){
  const pos=(s,z,h)=>{
    const p=r.pose(s,z)
    return {...p,y:p.y+h}
  }
  const part=(s,z,y,w,h,l,c,id)=>b.cuboid(pos(s,z,y),w,h,l,c,id)
  for(const d of [4,10,16,22,28,34,40]){
    for(const z of [-1.7,1.7]){
      part(d,z,3.279,1.94,.103,.287,dark,'cover')
      part(d,z,3.218,1.74,.042,.211,0xffefd6,'lamps')
    }
    for(const z of [-3.33,3.33])part(d,z,3.17,.424,.37,.279,0xb0afaa,'cover')
  }
  part(42,0,3.471,8.2,.45,.48,0x9b9b8f,'cover')
  for(const side of [-1,1]){
    part(42,side*3.9,1.77,.398,3.68,.49,0xada699,'pave')
    for(let i=0;i<9;i++)part(42.27,side*3.92,.18+i*.33,.368,.323,.066,i%2?dark:amber,'rubber')
    for(let i=0;i<6;i++){
      const a=side*i*.593,c=side*(i+1)*.593
      const at=(s,x)=>{const p=pos(s,x,.014);return [p.x,p.y,p.z]}
      b.quad('grate',at(6.11,a),at(6.11,c),at(6.4,c),at(6.4,a),0xffffff)
    }
  }
}
