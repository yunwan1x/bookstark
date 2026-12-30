import * as T from 'three'

// Fictional local teaching plates. Draw the same registration on both ends.
// Coordinates below are small stroke paths in a 6 by 10 unit character cell.
export const glyphs={
  '/':['6009'],R:['09005061635414','2469'],F:['090060','0454'],Z:['00600969'],N:['09006960'],I:['3039'],S:['615010010314546568591809'],L:['000969'],P:['09005061635404'],D:['09004062674909'],V:['003960'],E:['60000969','0454'],T:['0060','3039'],U:['000819596860'],
  示:['1151','0363','333919','2508','4568'],
  A:['09204069','1454'],B:['0009','005061635414','145465685909'],C:['6150100108195968'],G:['61501001081959686434'],
  K:['0009','600469'],H:['0009','6069','0464'],M:['0900356069'],X:['0069','0960'],
  0:['105061685919080110'],1:['023039','1959'],2:['0110506163080969'],3:['005061635463685909','2454'],
  4:['40500666','5059'],5:['600004546568591908'],6:['60100108195968655404'],
  7:['006029'],8:['105061635414030110','145465685919080514'],9:['6454140301105061685919']
}
const ink=new T.MeshStandardMaterial({name:'Registration',color:0xf4f4ec,roughness:.44})
const series=['A','B','H','K','M','X','C']
export const mountOffset=.086
export const fixtures={
  b17:[[.392,-3.577],[.777,.920,-.148]],
  golf:[[.47,-3.497],[.714,.705]]
}
export function registration(id){
  let n=17
  for(const c of id)n=(n*131+c.codePointAt(0))%999983
  return '示'+series[n%7]+(17+n%81)+series[Math.floor(n/11)%7]+(10+(n*37)%89)
}
function center(k){return (k-3)*.054+(k<2?-.01:.005)}
// Preserve strokes in the editable Cycles export. Only the real-time
// surface replaces them with their pixel coverage at smaller scales.
export function plates(parent,id,model='b17'){
  const number=registration(id)
  const coords=[],indices=[]
  function stroke(x,y,z,w,d=.0071){
    const len=Math.hypot(z-x,w-y)
    if(len<1e-5)return
    const dx=d*.5*(z-x)/len,dy=d*.5*(w-y)/len
    const i=coords.length/3
    coords.push(x-dx+dy,y-dy-dx,0,z+dx+dy,w+dy-dx,0,z+dx-dy,w+dy+dx,0,x-dx-dy,y-dy+dx,0)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(let k=0;k<7;k++){
    const cx=center(k)
    const x=u=>cx+(+u-3)*.0062,y=v=>(4.5-v)*.0094
    for(const line of glyphs[number[k]]){
      for(let t=0;t<line.length-2;t+=2)stroke(x(line[t]),y(line[t+1]),x(line[t+2]),y(line[t+3]))
    }
  }
  stroke(-.085,-.0002,-.085,.0002,.01)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));g.setIndex(indices);g.computeVertexNormals()
  for(const s of [-1,1]){
    const part=new T.Mesh(g,ink)
    part.userData.registration=number
    part.name='Reg_'+id+(s===1?'Rear':'Front')
    const [y,z,angle=0]=fixtures[model][s===1?1:0]
    part.position.set(0,y-Math.sin(angle)*s*.016,z+Math.cos(angle)*s*.016)
    part.rotation.set(angle,s===1?0:Math.PI,0)
    parent.add(part)
  }
}

// One 8-bit coverage map per vehicle, shared by both bumpers and all
// cameras. Work in the plate's own plane, +Y up, in metres. This keeps
// the small lettering attached through mirrors and at grazing angles.
const width=512,height=160,pitch=.432/width
export function plateMask(number){
  const mask=new Uint8Array(width*height)
  function trace(x,y,u,v,diameter){
    const radius=diameter*.5/pitch
    x=x/pitch+width/2-.5;y=y/pitch+height/2-.5
    u=u/pitch+width/2-.5;v=v/pitch+height/2-.5
    const dx=u-x,dy=v-y,inv=1/Math.max(1e-10,dx*dx+dy*dy)
    const r=radius+.5
    const left=Math.max(0,Math.ceil(Math.min(x,u)-r)),right=Math.min(width-1,Math.max(x,u)+r)
    const top=Math.min(height-1,Math.max(y,v)+r)
    for(let b=Math.max(0,Math.ceil(Math.min(y,v)-r));b<=top;b++){
      for(let a=left;a<=right;a++){
        const t=Math.min(1,Math.max(0,((a-x)*dx+(b-y)*dy)*inv))
        const px=a-x-t*dx,py=b-y-t*dy
        const weight=Math.min(1,r-Math.sqrt(px*px+py*py))
        if(weight>0)mask[b*width+a]=Math.max(mask[b*width+a],Math.round(weight*255))
      }
    }
  }
  for(let k=0;k<number.length;k++){
    const cx=center(k),c=number[k],pen=c==='示'?.0082:.0096
    for(const path of glyphs[c]){
      const line=[]
      for(let j=0;j<path.length;j+=2)line.push([cx+(+path[j]-3)*.00627,(4.5-path[j+1])*.0093])
      let from=line[0]
      function to(point){trace(...from,...point,pen);from=point}
      // Round the bends of the stamped bowls. The diagonal feet, the
      // corners of a 4 and the open ends remain separate strokes.
      for(let j=1;j<line.length-1;j++){
        const [x,y]=line[j],a=line[j-1],b=line[j+1]
        const unit=p=>[p[0]-x,p[1]-y]
        const u=unit(a),v=unit(b),l=Math.hypot(...u),r=Math.hypot(...v)
        if('BC0235689'.includes(c)&&l*r>0&&(u[0]*v[0]+u[1]*v[1])/(l*r)<-.2){
          const d=Math.min(.01,l*.48,r*.48)
          to([x+d*u[0]/l,y+d*u[1]/l])
          for(let i=1;i<=5;i++){
            const t=i/5,first=d*(1-t)**2/l,last=d*t*t/r
            to([x+u[0]*first+v[0]*last,y+u[1]*first+v[1]*last])
          }
        }else to([x,y])
      }
      to(line.at(-1))
    }
  }
  trace(-.084,0,-.084,0,.012)
  // The single continuous rim should integrate out gradually as its
  // projected width falls below a pixel.
  for(let j=0;j<height;j++){
    const y=Math.abs(j+.5-height/2)*pitch-.05
    for(let i=0;i<width;i++){
      const x=Math.abs(i+.5-width/2)*pitch-.201
      if(x<.005&&y<.005)continue
      const a=Math.max(x,0),b=Math.max(y,0)
      const gap=Math.abs(Math.sqrt(a*a+b*b)-.009)
      const cover=Math.min(1,.5+(.00175-gap)/pitch)
      if(cover>0)mask[j*width+i]=Math.round(cover*255)
    }
  }
  return {mask,width,height,pitch}
}
export function plateSurfaces(){
  const materials=new Map(),plane=new T.PlaneGeometry(width*pitch,height*pitch)
  return {
    attach(part){
      const number=part.userData.registration
      if(!materials.has(number)){
        const {mask}=plateMask(number)
        const t=new T.DataTexture(mask,width,height,T.RedFormat)
        t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
        t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
        const m=ink.clone()
        m.map=t
        materials.set(number,m)
      }
      part.material=materials.get(number)
      part.geometry=plane
    },
    dispose(){
      plane.dispose()
      for(const m of materials.values()){m.map.dispose();m.dispose()}
      materials.clear()
    }
  }
}
