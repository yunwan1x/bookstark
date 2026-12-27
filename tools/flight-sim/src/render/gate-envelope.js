// All coordinates relative to the departure floor. Keep spring lines,
// hanger heights and light centres shared with the rest of the concourse.
export const span=68/3
export const height=x=>10.85-3.3*(2*((x+44)/span%1)-1)**2
const divisions=28,pitch=span/divisions,bay=38/6
const enamel=0xe2e1db,steel=0x899499,carbon=0x23313a,light=0xffefcf

// Pale ash-faced acoustic battens on a recessed charcoal liner. Four
// battens share a carrier. The sides remain visible at oblique angles.
function acoustic(skin,lining,l,u,r,v,z,t,index){
  const wood=[0xdfc9a5,0xe8d5b4,0xe5d1af,0xdcc7a7,0xe4cfad]
  const at=x=>u+(v-u)*(x-l)/pitch
  skin.quad([l,u+.064,z],[r,v+.064,z],[r,v+.064,t],[l,u+.064,t],0x574f43)
  for(let k=0;k<4;k++){
    const a=l+k*pitch/4+.008,b=a+pitch/4-.016
    const c=at(a),d=at(b),f=z+.012,g=t-.012
    const start=(index*4+k)*.187
    lining.quad([a,c,f],[b,d,f],[b,d,g],[a,c,g],wood[(4*index+k)%wood.length],
      [start,0,start+.172,0,start+.172,2,start,2])
    // Chamfer the groove shoulders to leave a 2 mm shadow line at
    // the throat. A full 16 mm view of the dark liner aliases at distance.
    const left=a-.007,right=b+.007,y=at(left)+.012,h=at(right)+.012
    skin.quad([a,c,f],[a,c,g],[left,y,g],[left,y,f],0x927753)
    skin.quad([b,d,g],[b,d,f],[right,h,f],[right,h,g],0x9c815f)
  }
}

// Curved plate girders. Connect neighbouring sections with identical
// end profiles, including both flanges and the recessed web.
function rib(girders,l,u,r,v,z){
  const section=[
    [-.15,.008],[.15,.008],[.15,-.075],[.037,-.075],[.037,-.397],
    [.15,-.397],[.15,-.465],[-.15,-.465],[-.15,-.397],
    [-.037,-.397],[-.037,-.075],[-.15,-.075]
  ]
  for(let k=0;k<section.length;k++){
    const [a,b]=section[k],[c,d]=section[(k+1)%section.length]
    const tint=k===3||k===9?0x849195:k===2||k===10?0x606e77:0xe6e7e2
    const h=Math.hypot(c-a,d-b)
    girders.quad([l,u+b,z+a],[r,v+b,z+a],[r,v+d,z+c],[l,u+d,z+c],tint,
      [l,0,r,0,r,h,l,h])
  }
}

export function roof({skin,lining,girders,glass,rod,solid,lit}){
  // Continuous caps bridge the glass head at 7.54 m and the raised
  // acoustic liner at each spring line, including the two inner valleys.
  for(let i=0;i<=3;i++)solid(-44+i*span,7.566,-73,.219,.134,38,0xb2babb)
  for(let i=0;i<3*divisions;i++){
    const l=-44+i*pitch,r=l+pitch,u=height(l),v=height(r)
    const dx=i%divisions-divisions/2
    const lantern=dx>=-2&&dx<2
    for(let j=0;j<6;j++){
      const z=-92+j*bay,t=z+bay
      if(lantern){
        glass.quad([l,u,z],[r,v,z],[r,v,t],[l,u,t])
        const m=(z+t)/2
        rod([l,u,m],[r,v,m],.063,steel)
        solid(l,u-.017,m,.062,.092,bay,steel)
      }
      else acoustic(skin,lining,l,u,r,v,z,t,i)
    }
    for(let j=0;j<=6;j++){
      const z=-92+j*bay
      rib(girders,l,u,r,v,z)
      if(dx===-14||i===divisions*3-1){
        const x=i===divisions*3-1?r:l
        solid(x,7.217,z,.55,.25,.504,steel)
      }
    }
    if(dx===-7||dx===7){
      // Pair each suspension shoe with an arch. Preserve the uninterrupted
      // diffuser centreline used by the floor and glazing reflections.
      solid(l,8.006,-73,.241,.151,37.7,0x69757a)
      solid(l,7.935,-73,.257,.067,37.7,carbon)
      lit(l,7.895,-73,.182,.046,37.62,light)
      for(let j=0;j<=6;j++){
        const z=Math.max(-91.8,Math.min(-54.2,-92+j*bay))
        solid(l,8.086,z,.237,.069,.22,steel)
        solid(l,u-.495,z,.234,.115,.26,steel)
        rod([l,8.1,z],[l,u-.503,z],.031,steel)
      }
    }
    // Standing-seam weather sheet, upstand at both sides of the lantern,
    // and a folded drip edge over the curtain wall.
    if(!lantern){
      skin.quad([l,u+.19,-92],[r,v+.19,-92],[r,v+.19,-54],[l,u+.19,-54],0xb8c2c4)
      solid(l,u+.206,-73,.035,.045,38,steel)
    }
    if(dx===-2||dx===2||i===0||i===divisions*3-1){
      const x=i===divisions*3-1?r:l
      solid(x,height(x)+.092,-73,.106,.243,38,steel)
    }
    for(const z of [-54,-92]){
      const front=z===-54
      if(!front){
        const y=l< -8.2&&r> -15.8?5.35:0
        skin.quad([l,y,z],[r,y,z],[r,v,z],[l,u,z],0x9ca9af)
      }
      const s=front?1:-1
      const lip=z+s*.28
      skin.quad([l,u-.16,lip],[r,v-.16,lip],[r,v+.19,lip],[l,u+.19,lip],enamel)
      for(const y of [-.16,.19]){
        skin.quad([l,u+y,z],[r,v+y,z],[r,v+y,lip],[l,u+y,lip],0xb0b6b4)
      }
      rod([l,u-.121,lip],[r,v-.121,lip],.047,carbon)
    }
  }
}

export function facade({solid,lit,glass,sign}){
  // Split side lights at the pressure caps, with a recessed kick plate.
  for(const x of [-44,24]){
    const dir=x<0?1:-1,levels=[0,3.2,5.55,7.54]
    for(let i=0;i<12;i++){
      const z=-92+i*bay/2,t=z+bay/2
      for(let k=1;k<levels.length;k++){
        const b=levels[k-1],h=levels[k]
        glass.quad([x,b,z],[x,b,t],[x,h,t],[x,h,z])
      }
      solid(x,3.77,z,.26,7.54,i%2?.084:.21,0x53636d)
      solid(x+dir*.13,3.77,z,.052,7.54,i%2?.056:.164,enamel)
      solid(x,.127,(z+t)/2,.31,.254,t-z,0x53636d)
      solid(x+dir*.154,.055,(z+t)/2,.032,.092,t-z,carbon)
    }
    for(const y of [.263,3.2,5.55]){
      solid(x,y,-73,.236,.103,38,steel)
      solid(x+dir*.124,y,-73,.041,.06,38,enamel)
    }
  }
  // Apertures 3.4 by 3.1 m. Keep mullions, sills and safety markings
  // outside the walkable opening, even at the top stair.
  for(const [l,r,count] of [[-44,-13.7,9],[-13.7,-10.3,1],[-10.3,10.8,6],[10.8,14.2,1],[14.2,24,3]]){
    const door=count===1,base=door?3.1:0,w=(r-l)/count
    for(let i=0;i<count;i++){
      const x=l+i*w
      // Split along real mullions, carrying the UVs across the extra
      // triangles needed to fit the curve at the head of each pane.
      const y=height(x)
      solid(x,(3.1+y)/2,-54,.092,y-3.1,.227,0x53636d)
      solid(x,(3.1+y)/2,-54.118,.067,y-3.1,.041,0xb5c1c4)
      const levels=door?[base,5.34,7]:[base,3.165,5.34,7]
      for(let k=1;k<levels.length;k++){
        const b=levels[k-1],t=levels[k]
        glass.quad([x,b,-54],[x+w,b,-54],[x+w,t,-54],[x,t,-54])
      }
      let a=x
      for(let k=Math.floor((x+44)/pitch)+1;a<x+w-1e-6;k++){
        const b=Math.min(-44+k*pitch,x+w)
        if(b-a>1e-6){
          const u=(a-x)/w,v=(b-x)/w
          glass.quad([a,7,-54],[b,7,-54],[b,height(b),-54],[a,height(a),-54],
            0xffffff,[u,0,v,0,v,1,u,1])
        }
        a=b
      }
      if(!door){
        if(i){
          solid(x,1.57,-54,.092,3.14,.227,0x53636d)
          solid(x,1.57,-54.118,.067,3.14,.041,0xb5c1c4)
        }
        solid(x+w/2,.124,-54,w,.248,.31,0x54636b)
        solid(x+w/2,.255,-54,w,.046,.36,0xc4ccca)
        solid(x+w/2,.062,-54.16,w,.091,.036,carbon)
        solid(x+w/2,1.01,-54.085,w,.053,.04,enamel)
        for(let k=0;k<8;k++)solid(x+(k+.5)*w/8,1.13,-54.01,.19,.037,.015,enamel)
      }
    }
    if(door){
      const x=(l+r)/2
      for(const s of [-1,1]){
        solid(x+s*1.81,1.55,-54,.22,3.1,.54,carbon)
        solid(x+s*1.83,1.55,-54.29,.17,3.1,.067,steel)
        lit(x+s*1.815,2.38,-54.33,.063,1.12,.024,0x73ffce)
      }
      solid(x,3.67,-54,4.21,1.14,.62,carbon)
      sign(x<0?'gate':'stairs',x,3.67,-54.316,4.07,x<0?.79:1.06)
      sign('hall',x,3.67,-53.684,4.07,1.06,1)
    }
  }
  for(const y of [3.165,5.34,7]){
    solid(-10,y,-54,68,.127,.204,0x596970)
    solid(-10,y,-54.112,68,.076,.045,0xb5c1c4)
    solid(-10,y,-53.89,68,.084,.038,steel)
  }
}

// At oblique angles the visible gap is narrower than a pixel. Close
// it along the local slope and integrate the joint in screen space.
// The physical liner and the chamfers remain in place for close views.
export function filterBattens(shader){
  const varying='varying vec2 batten;\n'
  const period=span/(divisions*4)
  shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float spacing=${period};
    float cell=(position.x+44.)/spacing;
    float range=length((modelViewMatrix*vec4(position,1.)).xyz);
    float fade=smoothstep(4.2,9.6,range);
    float dx=fade*(floor(cell+.5)-cell)*spacing;
    transformed.xy+=vec2(dx,-dx*normal.x/normal.y);
    batten=vec2((transformed.x+44.)/spacing,fade);`)
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <opaque_fragment>',`
    float width=max(.001,fwidth(batten.x));
    float seam=abs(fract(batten.x+.5)-.5);
    float groove=1.-smoothstep(0.,.041+.67*width,seam);
    float line=groove*min(1.,.085/width)*(1.-smoothstep(.45,1.,width));
    outgoingLight*=1.-batten.y*(.247*line+.032);
    #include <opaque_fragment>`)
}
