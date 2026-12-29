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
export const fixtures={
  b17:[[.392,-3.577],[.717,.934]],
  golf:[[.47,-3.497],[.714,.705]]
}
export function plates(parent,id,model='b17'){
  let n=17
  for(const c of id)n=(n*131+c.codePointAt(0))%999983
  const number='示'+series[n%7]+(17+n%81)+series[Math.floor(n/11)%7]+(10+(n*37)%89)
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
    const cx=(k-3)*.054+(k<2?-.01:.005)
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
    part.name='Reg_'+id+(s===1?'Rear':'Front')
    const [y,z]=fixtures[model][s===1?1:0]
    part.position.set(0,y,z+s*.016)
    part.rotation.y=s===1?0:Math.PI
    parent.add(part)
  }
}
