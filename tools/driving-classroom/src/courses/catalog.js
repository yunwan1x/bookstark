// Descriptors are cheap. Only the active course computes motion or owns a
// set of alternate routes. All times in this file are on the source clock.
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
export const courses=[bay,posts]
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
