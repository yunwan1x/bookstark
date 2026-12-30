import * as T from 'three'
import {landingThreshold} from '../sim/regions.js'
import {onPavement} from '../sim/taxiways.js'

// The airport batch uses +s down the selected runway, hence +local Z
// points back towards an arriving 07R / 34L pilot. Store both faces of
// each lamp once. Black on either side denotes a blanked-off aperture.
const white=0xfff1cc,red=0xff3020,green=0x1de578,endRed=0xe83025
const yellow=0xffbe4b,edgeWhite=0xfff6dc
const centre=1,edge=2,threshold=3,approach=4,touchdown=5

// EASA CS ADR-DSN.M.675–695. Code against remaining pavement, including
// the usable roll-out beyond a displaced threshold at the departing end.
function centreColour(left){
  if(left<=300)return red
  if(left>900)return white
  return Math.floor((left-300)/30)%2?white:red
}
function edgeColour(displaced,left){
  return displaced?red:left<=600?yellow:edgeWhite
}

export function runwayLamps(r,dusk,bulbs,posts){
  // Entry, approach and touchdown lights share the paint datum. The
  // remaining-distance colours and red end rows use physical pavement.
  const {length}=r,near=landingThreshold(r),far=landingThreshold(r,true)
  const half=r.width/2
  function lamp(x,h,s,type,front,power,back=0,reversePower=power){
    const c=new T.Color(back).multiplyScalar(reversePower)
    // Slot 5 is reserved for the apron floodlight axis. The fourth
    // component distinguishes these optics from PAPI and taxiway points.
    bulbs.push([x,h,s,front,power,null,new T.Vector4(c.r,c.g,c.b,type)])
  }
  // VHHH and RJTT AIP AD 2.14 for 07R/25L and 34L/16R give 60 m
  // edge and 30 m centre spacing. Flush fixtures at taxiway crossings
  // retain the same colour coding as the elevated lights beside them.
  for(let s=0;s<=length;s+=60)for(const sign of [-1,1]){
    const x=(half+.6)*sign,inset=onPavement(r,x,s)
    lamp(x,inset?.068:.54,s,edge,edgeColour(s<near,length-s),inset?.92:1.13,edgeColour(s>far,s))
    if(inset)posts.push([x,.026,-s,.44,.035,.34,0x797a79])
    else posts.push([x,.2,-s,.24,.4,.24,0xc59d44],[x,.43,-s,.35,.17,.35,0xbcbeb4])
  }
  for(let s=near+30;s<far;s+=30){
    lamp(0,.074,s,centre,centreColour(length-s),.72,centreColour(s))
    posts.push([0,.034,-s,.44,.045,.36,0x78797a])
  }

  // Avoid a premature red bar on rollout (160 m on 25L, 480 m on 34L).
  const greenPower=dusk?1.39:1
  const power=c=>c===green?greenPower:c===endRed?.93:.72
  for(const s of new Set([0,near,far,length]))for(let x=-half;x<=half;x+=2){
    let front=s===near?green:s===length?endRed:0
    let back=s===far?green:s===0?endRed:0
    if(x===0&&s===near&&near>0)back=centreColour(s)
    if(x===0&&s===far&&far<length)front=centreColour(length-s)
    lamp(x,.074,s,threshold,front,power(front),back,power(back))
    // A neutral cover stays visible at grazing angles. Only the optical
    // channels, not the entire casing, emit red or green.
    posts.push([x,.022,-s,.48,.054,.39,0x595c5c],[x,.055,-s,.29,.027,.16,0x303a3e])
  }

  for(const sign of [1,-1]){
    const start=sign>0?near:far
    // A 900 m pair of one-way white barrette rows. Use the inner
    // spacing of the touchdown stripes (18 m), on a 60 m rhythm.
    for(let d=60;d<=900;d+=60)for(const side of [-1,1])for(let j=0;j<3;j++){
      const x=side*(9+1.5*j),s=start+sign*d
      lamp(x,.063,s,touchdown,sign>0?white:0,.53,sign<0?white:0)
      posts.push([x,.028,-s,.34,.047,.29,0x606563])
    }
    // CAT II side rows at both Hong Kong ends. Both fields use
    // neutral supports, with no luminous rear faces. The
    // 34L service walkway continues only over its existing water inlet.
    const catII=r.id==='hk'
    for(let d=30;d<=900;d+=30){
      const s=start-sign*d,inset=s>=0&&s<=length
      const pier=s< -90||s>length+90
      const sideBars=catII&&d<=270
      const span=d===300?15:catII&&d===150?7.5:2
      function unit(x,tint,power){
        // At 16R's 480 m barrette, three white apertures face the
        // opposite way from red end lenses in the same housings. Retain
        // their distinct beam profiles, with one casing and one lit
        // aperture per viewing direction in both direct and wet passes.
        const endLens=(s===0||s===length)&&(x+half)%2===0
        const h=endLens?.074:inset?.073:.42
        // Share the centre aperture across the displaced area. Its
        // opposite face continues the remaining-distance code.
        const through=inset&&x===0&&s>0&&s<length
        const opposite=through?centreColour(sign>0?s:length-s):0
        if(sign>0)lamp(x,h,s,approach,tint,power,opposite,.72)
        else lamp(x,h,s,approach,opposite,.72,tint,power)
        if(endLens)return
        posts.push([x,h-.047,-s,.36,.079,.26,0x485157])
        if(inset)posts.push([x,.016,-s,.49,.035,.37,0x686c69])
        else if(!pier)posts.push([x,.038,-s,.14,.61,.14,0xb49456])
      }
      const pitch=span===2?1:1.5
      for(let x=-span;x<=span;x+=pitch)unit(x,0xffeacf,dusk?.64:.53)
      if(sideBars)for(const side of [-1,1]){
        if(pier)posts.push([side*10.5,.18,-s,3.54,.3,.43,0x858480],
          [side*10.5,-6,-s,.35,12.46,.35,0xbb9581])
        for(let j=0;j<3;j++)unit(side*(9+j*1.5),0xff4229,.78)
      }
      if(pier){
        posts.push([0,.18,-s,2*span+.9,.3,.43,0x858480])
        if(r.id==='tokyo'&&sign>0){
          posts.push([0,-.36,-s-14.5,2.8,.4,31,0x666961])
          for(const side of [-1,1])posts.push([side*1.12,-3.61,-s,.42,6.89,.42,0x484841])
        }
        for(const side of [-1,1])posts.push([side*(span-.4),-6,-s,.35,12.46,.35,0xbb9581])
      }
    }
  }
}

// FAA AC 150/5345-46F, Tables 3-1 and 3-2, L-850A/B/C/D and L-862.
// Slopes approximate the main beam and soft skirts. The low-angle
// scatter, distance roll-off and relative exposure are simulation choices.
// The same profile and outgoing direction drive the points and streaks.
export const runwayOptics=`
  attribute vec4 runwayFace;
  vec3 runwayLight(vec3 front,vec3 ray,float lateral,float range,float density){
    vec3 source=ray.z>0.?front:runwayFace.rgb;
    float type=runwayFace.w;
    float along=max(abs(ray.z),.0001);
    // Threshold green, edge and touchdown lenses toe in. The opposite
    // red end lens and the centreline are aimed straight down the runway.
    bool isEdge=type==2.;
    bool isThreshold=type==3.;
    bool isEnd=isThreshold&&source.r*.36>source.g;
    bool toe=isEdge||type==5.||(isThreshold&&!isEnd);
    float horizontal=abs(ray.x/along+(toe?sign(lateral)*.061:0.));
    float vertical=ray.y/along;
    float width=(isEnd||type==4.) ? .105 : .0875;
    float core=1.-smoothstep(width,width+.052,horizontal);
    float skirt=1.-smoothstep(width+.035,isEdge?.42:.29,horizontal);
    float high=isEnd?.082:isEdge?.123:.158;
    float upper=1.-smoothstep(high,high+.078,vertical);
    upper=mix(upper,1.-smoothstep(high+.055,.335,vertical),.14);
    float lower=smoothstep(-.071,-.003,vertical);
    float gain=(core*.83+skirt*.17)*upper*lower;
    return source*gain*min(1.,1340./max(8.,range))*apronTransmission(range,density);
  }`
