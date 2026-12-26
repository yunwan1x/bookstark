import {rand} from '../city/geom.js'
import {foliageAt} from '../city/greenery.js'
import {tower} from './blocks.js'
import {riverX,riverWidth} from './valley.js'

// Second and third rows seen beyond a car park or across the river.
// A row is anchored in world coordinates so neither a turn nor loading
// the next street can change the silhouette behind it.
const rows=[
  // x, z, spacing, count, lowest floor count, extra floors, office
  [-832,-789,63,7,3,4],[-571,-717,53,6,4,4],
  [96,-310,51,10,6,7],[56,-383,47,11,7,10],
  [235,-153,62,3,5,4],[-90,-630,65,6,6,8],
  [420,-884,59,7,7,9],[391,-1246,0,1,8,8,true],
  [638,-1340,0,1,5,1],[829,-1331,62,8,9,11,true],
  [819,-1452,72,8,7,9],[634,-1138,59,10,6,8],
  [1096,-818,51,4,5,5],[1432,-799,46,5,6,7],
  [1871,-1430,0,1,4,2],[1570,-1515,51,5,7,6],
  [1575,-1207,57,9,6,7],[1900,-938,66,3,7,7],
  [1812,-694,51,4,6,7],[1865,-552,55,4,6,5],
  [2406,-1511,61,4,7,7],[2396,-1755,52,4,8,10,true],
  [2374,-1842,52,5,8,9],[2700,-1596,62,5,8,9,true],
  [2409,-1182,59,3,5,8],[2449,-555,61,4,5,8]
]
const belts=[
  // Start and end of uneven windbreaks behind the lots and quay.
  [99,-261,520,-277],[213,-160,413,-157],
  [472,-1452,460,-1050],[790,-1520,812,-1089],[565,-1131,812,-1135],
  [-936,-868,-361,-854],[-872,-837,-381,-815],[642,-1416,631,-1205],
  [-933,-980,-408,-973],[-1181,-1143,-795,-1185],[-595,-1238,-235,-1230],
  [1803,-1567,1802,-1280],[1800,-1420,1970,-1403],
  [1810,-1168,2014,-532],[1861,-1131,2047,-559],
  [1764,-1572,1765,-1173],[1840,-1258,1991,-1261],[1794,-1100,2011,-598],
  [2090,-1577,2200,-481],[2370,-1571,2433,-377],[2366,-1740,2500,-1728],
  [2033,-1679,2196,-1740],[2187,-332,2178,-98],[2338,-232,2436,-46]
]

export function cityBelt(net,put){
  const clear=(x,z,space)=>{
    const q=net.nearest(x,z)
    return (!q||q.dist>space)&&Math.abs(x-riverX(z))>riverWidth(z)+space*.6
  }
  for(const [x,z,step,n,low,spread,office] of rows){
    for(let i=0;i<n;i++){
      const seed=x*.39+z+i*41
      const p={x:x+step*i+11*rand(seed,3),y:-1.26,z:z+22*rand(seed,2)-11,yaw:(rand(seed,5)-.5)*.39}
      if(clear(p.x,p.z,40))put(p,b=>tower(b,p,seed,office,low+Math.floor(spread*rand(seed,6))))
    }
  }
  const greens=[0x99b07e,0xafb785,0x93a88c,0xbcc09a]
  for(const [a,z,u,v] of belts){
    const n=Math.ceil(Math.hypot(a-u,z-v)/6)
    for(let i=0;i<n;i++){
      const k=a+z*3+7.1*i
      const x=a+(u-a)*i/n+rand(k)*20-10,d=z+(v-z)*i/n+rand(k,1)*21-10
      if(!clear(x,d,26))continue
      const h=6+8*rand(k,2)+Math.sin(i*.33)*2
      const p={x,y:h*.43-.47,z:d,yaw:0}
      put(p,b=>foliageAt(b,p,h,[0,1,2,3,8,9][Math.floor(rand(k,3)*6)],k,greens[i%4]))
    }
  }
}
