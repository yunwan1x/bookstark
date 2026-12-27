// Three.js metres, z = -station. Keep pedestrian barriers independent:
// low wheels, overhead wings and an open hangar have different clearances.
export function obstacle(root,kind,x,z,w,d,top,bottom=0,angle=0){
  const box={kind,x,z,hx:w/2,hz:d/2,bottom,top,angle}
  root.userData.obstacles?.push(box)
  return box
}

// Shared with the exterior of the walkable stand.
export const stationHalls=[[-12,-140,6,18,96,13.56,1.5],[-10,-73,3,68/3,38,13.15,3.3]]

// Same transform as the instanced ramp jets. Split swept surfaces along
// their span so the gaps beside the engines and behind the wings stay free.
export function parkedObstacles(root,stands){
  for(const [x,z,angle,scale,,variant] of stands){
    const short=variant===0,cargo=variant===2
    const sx=scale*(short?.93:1),sz=scale*(short?.89:1)
    const c=Math.cos(angle),s=Math.sin(angle)
    function part(u,v,w,d,low,high){
      obstacle(root,'aircraft',x+u*sx*c+v*sz*s,z-u*sx*s+v*sz*c,w*sx,d*sz,high*scale,low*scale,angle)
    }
    part(1.5,0,3,3.6,3.6,7.5)
    part(26.5,0,47,5.94,3.33,cargo?10:9.27)
    part(53,0,6,4.7,4.2,9.15)
    part(60,0,8,2.4,6.45,9)
    part(55,0,12,.86,8.56,short?19.56:18.05)
    part(8,0,1.4,1.3,0,3.4)
    for(const k of [-1,1]){
      part(32.5,k*5.38,4.7,2.4,0,4.7)
      const f=cargo?.84:1
      part(21.7+3.51*f,k*10.27,7.02*f,3.71*f,3-1.85*f,5)
      if(cargo)part(30.95,k*19.72,5.9,3.12,2.3,5.7)
      // [span station, leading edge, trailing edge, height, half thickness]
      function foil([v,a,b,y,h],[V,A,B,Y,H],n){
        for(let i=0;i<n;i++){
          const l=i/n,r=(i+1)/n
          const left=a+l*(A-a),right=b+r*(B-b)
          part((left+right)/2,k*(v+(V-v)*(l+r)/2),right-left,(V-v)/n,
            y-h+l*(Y-H-y+h),Y+H-(1-r)*(Y+H-y-h))
        }
      }
      const bend=[18,32,37.6,5.46,.38]
      foil([2,21,36,4.74,.8],bend,5)
      foil(bend,[31,40.2,42,6.92,.16],4)
      foil([1,51.25,58.1,7.38,.34],[12.8,61.93,63.61,8.69,.12],4)
      if(!cargo)part(41.9,k*31.9,3.4,1.8,6.8,short?10.66:8.86)
    }
  }
}
