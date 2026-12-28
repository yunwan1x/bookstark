// All three forecourts sit on straight sections. Stations increase along
// the aisle and depth is measured outwards from its centreline.
export const mall={s:288,first:-5,last:11,pitch:12,near:12.72}
export const park={s:234,near:12.72,step:18.23,end:30.37,half:15.64,top:.183}
export function plazaPlot(r,s,side){
  if(r.id==='mallLot'&&side===1)
    return s+9>mall.s+(mall.first-.5)*mall.pitch&&s-9<mall.s+(mall.last+.5)*mall.pitch
  return r.id==='parkLot'&&side===-1&&Math.abs(s-park.s)<park.half+9
}
