// A forecourt belongs to an address. Scenery and parked cars share this
// source, so changing the street alignment moves the bays and their occupants.
import {edge,far} from './route.js'

export const forecourts=[
  [54,1,2],[104,-1,1],[198,1,2],[302,-1,2],[432,1,1],[464,-1,2],
  [644,-1,2],[882,1,1],[950,-1,2],[1098,1,2],[1184,-1,1],[1278,1,2],
  [1454,-1,1],[1566,1,2],[1652,-1,2],[1796,-1,1],[1908,1,2],[2120,-1,1],
  [2250,1,2],[5760,1,1],[5810,-1,2],[5940,1,1],[6116,-1,1],[6210,1,2],[6314,-1,2]
]
export const lotAt=(s,side)=>forecourts.find(([k,d])=>s===k&&d===side)
export const kerb=(s,side)=>side>0?edge(s):far(s)
export const school=(s,side)=>side===1&&s>=701&&s<=794
export const entrance=(s,side)=>side>0&&(s===756||s===6408)
export const lotMid=(s,side)=>kerb(s,side)+6.08*side
