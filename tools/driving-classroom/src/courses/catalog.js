// Descriptors are cheap. Only the active course computes motion or owns a
// set of alternate routes. All times in this file are on the source clock.
import {prepareTurn} from './turn.js'
import {voice as turnVoice} from './turn-voice.js'
import {prepareUturn} from './uturn.js'
import {voice as uturnVoice} from './uturn-voice.js'
import {prepareRamp} from './ramp.js'
import {voice as rampVoice} from './ramp-voice.js'
import {prepareEncounter} from './encounter.js'
import {voice as encounterVoice} from './encounter-voice.js'
import {prepareBlind} from './blind.js'
import {voice as blindVoice} from './blind-voice.js'
import {prepareMerge} from './merge.js'
import {voice as mergeVoice} from './merge-voice.js'
import {prepareOverhang} from './overhang.js'
import {voice as overhangVoice} from './overhang-voice.js'
import {prepareExit} from './exit.js'
import {voice as exitVoice} from './exit-voice.js'
import {prepareParallel} from './parallel.js'
import {voice as parallelVoice} from './parallel-voice.js'
import {preparePosts} from './posts.js'
import {voice as postsVoice} from './posts-voice.js'
import {prepareBay} from './bay.js'
import {voice} from './bay-voice.js'
import {voice as differentVoice} from './bay-adjusted-voice.js'
import {routes} from '../model/routes.js'

const bay={
  id:'bay',place:'地下车库',name:'右侧倒车入库',
  objective:'在右镜里找到库口，对照车尾转入和车头外摆。',
  prepare:prepareBay,voice,adjustedVoice:differentVoice,focus:'east',
  key:({startX=0,startZ=0,shift=0})=>[startX,startZ,shift].join('/')
}
const posts={
  id:'posts',place:'地下车库',name:'双柱窄位',
  objective:'车尾已经过柱，两边外镜还剩多少空间？',
  prepare:preparePosts,voice:postsVoice,focus:'gateR',
  key:({variant=0})=>String(variant)
}
const parallel={
  id:'parallel',place:'林荫街道',name:'侧方停车',
  objective:'看右镜里的路沿，改变反打时机，核对车头和后轮的空间。',
  prepare:prepareParallel,voice:parallelVoice,focus:'ahead',
  key:({variant=0})=>String(variant)
}
const exit={
  id:'exit',place:'地下车库',name:'狭窄车位驶出',
  objective:'向右开出车位，核对白车前角、右后轮和对面车头的距离。',
  prepare:prepareExit,voice:exitVoice,focus:'east',
  key:({variant=0})=>String(variant)
}
const turn={
  id:'turn',place:'小区道路',name:'直角转弯',
  objective:'在右镜找反光带，比较弯道内侧前后轮和外侧车头的余量。',
  prepare:prepareTurn,voice:turnVoice,focus:'edge',
  key:({variant=0})=>String(variant)
}
const uturn={
  id:'uturn',place:'封闭园区',name:'窄路掉头',
  objective:'停稳后换向，从左镜看车尾，比较多退与少退一米的结果。',
  prepare:prepareUturn,voice:uturnVoice,focus:'rail',
  key:({variant=0})=>String(variant)
}
const ramp={
  id:'ramp',place:'小区出口',name:'地库坡道',
  objective:'横杆看得见，闸前白线呢？看一眼坡顶，再核对停车位置。',
  prepare:prepareRamp,voice:rampVoice,focus:'stopLine',
  key:({variant=0})=>String(variant)
}
const encounter={
  id:'encounter',simultaneous:true,place:'小区支路',name:'窄路会车',
  objective:'等对向白车通过，检查左镜和盲区，再绕过停放的红车。',
  prepare:prepareEncounter,voice:encounterVoice,focus:'incoming',
  key:({variant=0})=>String(variant)
}
const blind={
  id:'blind',simultaneous:true,place:'园区双车道',name:'左侧盲区',
  objective:'红车开出左镜后去了哪里？停在同一帧，转头确认。',
  prepare:prepareBlind,voice:blindVoice,focus:'along',
  key:({variant=0})=>String(variant)
}
const merge={
  id:'merge',simultaneous:true,place:'高速入口',name:'高速汇入',
  objective:'看主路白车的相对速度，对照汇入时前后两段车距。',
  prepare:prepareMerge,voice:mergeVoice,focus:'lead',
  key:({variant=0})=>String(variant)
}
const overhang={
  id:'overhang',simultaneous:true,place:'楼顶车场',name:'不同车型',
  objective:'把两台车的后轴对齐，看后悬如何改变车尾距墙的余量。',
  prepare:prepareOverhang,voice:overhangVoice,focus:'backWall',
  key:({variant=0})=>String(variant)
}
export const courses=[bay,posts,parallel,exit,turn,uturn,ramp,encounter,blind,merge,overhang]
export function openCourse(id,config={}){
  const entry=courses.find(c=>c.id===id)
  if(!entry)throw Error('课程不存在')
  const cache=routes(entry.prepare,entry.key)
  const record=cache.read(config)
  if(record.id!==id||record.name!==entry.name||!record.events.length||
     record.frames.length!==record.last+1||record.eventIndex[record.events[0].id]!==0){
    throw Error('课程信息与运动记录不一致')
  }
  return {entry,cache,record}
}
