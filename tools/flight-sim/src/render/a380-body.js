import * as T from 'three'
import {jet,clamp} from '../sim/aero.js'
import {a380} from '../sim/models.js'
import {group,mesh} from './primitives.js'
import {lathe,mix,patch,strut,tau,weld} from './airframe-geometry.js'
import {loftStation} from './fuselage.js'

// A380-800 overall envelope from Airbus AC 2-2-0, sheet 1. The intermediate
// loft sections are a visual fit, in metres from the model reference centre.
// z, half breadth, crown, keel and height of the maximum beam.
const stations=[
  [-a380.length/2,.002,-.277,-.281,-.279],[-36.29,.55,.218,-.778,-.28],
  [-36.05,1.01,.59,-1.147,-.294],[-35.62,1.486,.966,-1.605,-.314],
  [-34.87,1.893,1.249,-1.97,-.296],[-34.23,2.095,1.545,-2.234,-.214],
  [-33.53,2.253,2.095,-2.459,-.104],[-33,2.37,2.67,-2.627,.015],
  [-32.21,2.62,3.396,-2.829,.17],[-31,2.97,4.02,-3.049,.371],
  [-29,3.37,4.78,-3.205,.565],[-27.7,3.51,5.06,-3.24,.626],
  [-25.46,3.57,5.17,-3.24,.69],[14.74,3.57,5.17,-3.24,.69],
  [17.12,3.543,5.17,-3.018,.778],[19.3,3.419,5.143,-2.574,.985],
  [21,3.18,5.03,-2.083,1.182],[24,2.758,4.76,-1.07,1.627],
  [27,2.293,4.444,-.014,2.028],[30,1.775,4.197,.87,2.468],
  [32,1.351,4.04,1.538,2.707],[34, .944,3.817,2.197,2.979],
  [35.69,.568,3.615,2.584,3.116],[a380.length/2,.388,3.485,2.814,3.149]
]
const section=z=>loftStation(z,stations)
function bodyPoint(z,a,[w,top,bottom,mid]=section(z)){
  const c=Math.cos(a),y=mid+c*(c>0?top-mid:mid-bottom)
  // Broad lower sidewalls and a gently rounded upper deck shoulder.
  const x=w*Math.sin(a)*(1+.068*c*c*clamp((w-2)/1.45,0,1))
  return [x,y,z,.5+z/jet.length,1-(5.5-y)/9.5]
}

function belly(parent,m){
  const shape=[[-15,2.21,-.92,-2.81],[-13,3.39,-.61,-3.21],
    [-10,4.068,-.347,-3.403],[-7.4,4.635,-.183,-3.523],
    [-3.5,4.907,-.081,-3.597],[.2,4.978,-.032,-3.591],
    [4,4.866,-.133,-3.56],[7.2,4.581,-.264,-3.449],
    [10.9,4.18,-.53,-3.32],[13.68,3.613,-.74,-3.18],[16,2.54,-.93,-2.934]]
  for(const side of [-1,1]){
    const point=(i,a,offset=0)=>{
      const [z,w,hi,lo]=shape[i]
      const y=mix(lo,hi,(1+Math.sin(a))/2)
      const x=(w+offset)*Math.max(0,Math.cos(a))**.696
      return [x*side,y,z,.5+z/jet.length,1-(5.5-y)/9.5]
    }
    mesh(parent,patch(40,shape.length-1,(u,v,i,j)=>point(j,Math.PI*(u-.5)),side<0),m.body)
    for(const a of [-.74,-.37,.37])mesh(parent,patch(1,8,(u,v,i,j)=>
      point(j+1,a+.01*u,.008),side<0),m.seam)
    for(const j of [2,4,6,8])mesh(parent,patch(20,1,(u,v)=>{
      const a=-1.54+2.44*u,[x,y,z]=point(j,a,.011)
      return [x,y+.011*Math.sin(a),z+v*.023]
    },side<0),m.seam)
  }
}

// Front windscreens sit below the upper cabin, flanked by two smaller
// panes. Locate the centre post on the actual crown, then follow the loft
// around the cheek. Each post is shared by its two adjacent panes.
function cockpit(parent,m,side){
  const posts=[[[1.34,0],[2.15,0]],[[1.29,-33.74],[2.197,-32.87]],
    [[1.277,-32.49],[2.094,-32.06]],[[1.392,-31.41],[2.044,-31.244]]]
  function panePoint(j,u,v,offset){
    const post=(k,d)=>mix(posts[k][0][d],posts[k][1][d],v)
    const y=mix(post(j,0),post(j+1,0),u)
    let z=mix(post(j,1),post(j+1,1),u)
    if(!j){
      let lo=-35,hi=-32.9
      for(let k=0;k<18;k++){
        const mid=(lo+hi)/2
        if(section(mid)[1]<y)lo=mid
        else hi=mid
      }
      z=mix(hi,post(1,1),u*u)
    }
    const row=section(z),angle=Math.acos(clamp((y-row[3])/(row[1]-row[3]),0,1))
    const [x]=bodyPoint(z,angle,row)
    return [side*(x+offset*Math.sin(angle)),y+offset*Math.cos(angle),z-.71*offset]
  }
  for(let j=0;j<3;j++){
    for(const [mat,inset,d] of [[m.frame,0,.019],[m.carbon,.026,.03],[m.glass,.058,.043]]){
      mesh(parent,patch(10,6,(u,v)=>{
        const corner=.032*Math.max(0,Math.abs(v-.5)*6-2)**2
        const s=mix(inset+corner,1-inset-corner,u)
        return panePoint(j,s,mix(inset,1-inset,v),d)
      },side>0),mat)
    }
  }
  const pivot=panePoint(0,.76,.012,.075)
  mesh(parent,new T.SphereGeometry(.052,8,6),m.titanium,...pivot)
  strut(parent,m.carbon,pivot,panePoint(0,.47,.129,.086),.021)
  for(let i=0;i<4;i++){
    const end=k=>panePoint(0,.071+.204*k,.138-.009*k,.071)
    strut(parent,m.carbon,end(i),end(i+1),.019)
  }
  for(const [z,a] of [[-34.16,1.59],[-33.68,1.78],[-32.62,1.74]]){
    const [x,y]=bodyPoint(z,a)
    const base=[(x+.014)*side,y,z],elbow=[(x+.155)*side,y-.019,z-.132]
    mesh(parent,new T.SphereGeometry(1,12,8),m.frame,...base).scale.set(.061,.088,.132)
    strut(parent,m.steel,base,elbow,.047,.031)
    strut(parent,m.titanium,elbow,[elbow[0],elbow[1],z-.358],.028,.017)
  }
}

export function doubleDeck(root,m){
  const body=group(root),rows=[]
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1][0],b=stations[i][0],count=Math.max(2,Math.ceil((b-a)/(a< -28?.14:1.25)))
    for(let k=0;k<count;k++){
      const z=mix(a,b,k/count)
      rows.push([z,section(z)])
    }
  }
  rows.push([a380.length/2,section(a380.length/2)])
  mesh(body,patch(96,rows.length-1,(u,v,i,j)=>bodyPoint(rows[j][0],(u-.5)*tau,rows[j][1]),true),m.body)
  belly(body,m)
  for(const side of [-1,1])cockpit(body,m,side)
  mesh(body,lathe([[36.292,.372],[36.365,.351],[36.365,.287],[36.19,.264]],40),m.titanium,0,3.149)
  mesh(body,new T.CircleGeometry(.286,32),m.dark,0,3.149,36.204)
  for(const z of [-21.5,-9.2,7.1,12.53]){
    const y=section(z)[1]
    for(const side of [-1,1])mesh(body,patch(1,1,(u,v)=>
      [side*.021,y-.026+.336*v,z+.167*v+.319*u*(1-.65*v)],side>0),m.white)
  }
  return weld(body)
}
