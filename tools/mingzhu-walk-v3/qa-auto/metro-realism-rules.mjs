import assert from 'node:assert/strict';
import {metroCoverage,metroNetwork,metroReference,metroOperatingStations,metroOperatingPath,metroTerminals,auditedStationFlow} from '../src/metro/drive-metro.js';
import {metroPath} from '../src/metro/metro-guide.js';
import {platformTravelSign} from '../src/metro/station-wayfinding.js';

const names=['翡翠公园','繁华大道','徽园','明珠广场','天都路','南艳湖北','一六八中学','合肥大学','南艳湖南'];
const route=(names,terminal)=>({stops:names.map(name=>({name})),terminal});
const network=metroNetwork({
  7:route(names,['翡翠公园','南艳湖南']),
  3:route(['图书馆','繁华大道','大学城北'],['相城路','馆驿']),
},[]);
assert.equal(metroReference[7].length,14);
assert.deepEqual(metroCoverage(network,'7'),{operating:14,playable:9,unbuilt:['要素大市场','滨湖医院','紫庐','嵩山路','省文化和非遗馆']});
assert.equal(metroCoverage(network,'3').operating,40);
assert.equal(metroCoverage(network,'3').playable,3);
const fromMingzhu={line:7,index:3};
assert.deepEqual(metroPath(network,fromMingzhu,'南艳湖南'),[{line:'7',direction:1,from:'明珠广场',towards:'省文化和非遗馆',count:5,to:'南艳湖南'}]);
assert.equal(metroPath(network,fromMingzhu,'翡翠公园')[0].towards,'翡翠公园');
for(const name of metroCoverage(network,'7').unbuilt){
  assert(!network.lines.get('7').some(station=>station.name===name));
  assert.equal(metroPath(network,fromMingzhu,name),null);
}
const transfer=metroPath(network,{line:3,index:0},'明珠广场');
assert.deepEqual(transfer.map(leg=>[leg.line,leg.to]),[['3','繁华大道'],['7','明珠广场']]);
assert.equal(transfer[1].towards,'省文化和非遗馆');
console.log('Metro reality rules pass: checked both directions, one transfer and five reference-only stations.');

const official=metroOperatingStations();
assert.equal(Object.keys(metroReference).length,9);
assert.equal(official.size,204);
assert.equal([...official.values()].filter(lines=>lines.length>1).length,20);
assert.equal(Object.values(metroReference).flat().length,225);
assert.deepEqual(official.get('合肥南站'),['1','4','5']);
assert.deepEqual(official.get('北雁湖'),['4','6']);
assert.deepEqual(official.get('青龙岗'),['6']);
assert.deepEqual(official.get('义城'),['5']);
for(const unbuilt of ['紫云湖','市博物馆','合肥四中','五里墩S1'])assert(!official.has(unbuilt));
assert.deepEqual(official.get('合肥西站'),['3','S1']);
assert.deepEqual(metroTerminals('4',[{name:'图书馆'},{name:'天鹅湖'}]),['烧脉岗','综保区']);
assert.deepEqual(metroTerminals('4',[{name:'天鹅湖'},{name:'图书馆'}]),['综保区','烧脉岗']);
assert.deepEqual(metroOperatingPath('明珠广场','新桥2号航站楼').map(p=>[p.line,p.to]),[
 ['7','繁华大道'],['3','合肥西站'],['S1','新桥2号航站楼'],
]);
assert.deepEqual(metroOperatingPath('南艳湖南','紫庐').map(p=>[p.line,p.to,p.count]),[['7','紫庐',3]]);
assert.equal(metroPath(network,fromMingzhu,'紫庐'),null);
assert.equal(metroOperatingPath('明珠广场','合肥四中'),null);
assert.deepEqual(metroOperatingPath('南艳湖南','南艳湖南'),[]);
console.log('Public network passes: 204 unique stations, 20 interchanges, 9 operating lines, verified transfers and endpoint orientation.');
const officialEnds=Object.values(metroReference).flatMap(line=>[line[0],line.at(-1)]);
for(const from of officialEnds)for(const to of officialEnds){
 const path=metroOperatingPath(from,to);assert(path,from+' → '+to);
 let cursor=from;
 for(const leg of path){
  const line=metroReference[leg.line],index=line.indexOf(leg.from);
  assert.equal(leg.from,cursor);
  assert.equal(leg.count,leg.via.length);
  assert.equal(leg.towards,line.at(leg.direction>0?-1:0));
  assert.deepEqual(leg.via,Array.from({length:leg.count},(_,i)=>line[index+leg.direction*(i+1)]));
  cursor=leg.to;
 }
 assert.equal(cursor,to);
}
console.log('Every operational terminus can be reached from every other terminus with physically ordered stops.');

assert.match(auditedStationFlow('繁华大道',7).steps.join(' '),/7 号线站台.*站厅.*3 号线方向通道/);
assert.match(auditedStationFlow('繁华大道',3).steps.join(' '),/3 号线站台.*站厅.*7 号线方向通道/);
assert.match(auditedStationFlow('合肥南站',4).verified,/1、5 号线同方向同站台/);
assert.match(auditedStationFlow('合肥南站',1).limit,/B1 可进入 1、4 号线.*站厅可换乘 5 号线.*未还原 1、5 号线同台换乘/);
for(const line of [3,'3','S1']){
 const west=auditedStationFlow('合肥西站',line);
 assert.deepEqual(west,{title:'合肥西站 · 公共换乘公告（现实参考）',steps:['2026 年 12 月 26 日起，E、F、J 口新增开放。','E、F 口面向铁路到达旅客换乘；J 口提供公共接驳服务。','实际开放情况以运营方公告及现场标识为准。'],
  verified:'12 月 25 日发布的公告确认上述新增服务。11 月报道曾提及 C 口；新公告未说明其状态是否变更，不据此判断当前开闭。',
  limit:'游戏中，3 号线和 S1 线可在站厅换乘。地面示意入口不对应真实出口编号，通往国铁站的换乘通道尚未还原。以上为公共参考，不作现实路线指引。',
  source:'https://www.thepaper.cn/newsDetail_forward_34788646',sourceName:'合肥市人民政府发布 · 2026-12-25 公告',
  references:[{source:'https://www.thepaper.cn/newsDetail_forward_34788645',sourceName:'轨道交通公告转发 · 2026-12-25'},{source:'https://ah.people.com.cn/n2/2026/1120/c337309-41755786.html',sourceName:'合肥晚报（人民网转载） · 2026-11-20 历史报道'}]});
}
assert.equal(auditedStationFlow('合肥西站',10),null);
assert.match(auditedStationFlow('合肥大学',7).verified,/B 口/);
assert.match(auditedStationFlow('南艳湖北',7).limit,/没有将接驳站绑定到 B 口/);
assert.equal(auditedStationFlow('南艳湖南',7),null);
for(const line of [2,'2'])assert.deepEqual(auditedStationFlow('三里庵',line),{"title":"三里庵站 · 公共商业服务公告（现实参考）","steps":[],"verified":"2026 年 12 月 25 日发布的公告介绍了三里庵站相关的公共商业服务，包括便利零售、特色餐饮、零售文创和便民服务。","limit":"仅作公告当时的公共服务类别参考，不代表实时营业情况，也不是出行指引。游戏保留原有模拟站点与交互，不据此改变游戏。","source":"https://www.thepaper.cn/newsDetail_forward_34788646","sourceName":"合肥市人民政府发布 · 2026-12-25 公告"});
for(const line of [1,3,4,5,6,7,8,'S1',0,10,null,undefined])assert.equal(auditedStationFlow('三里庵',line),null);
assert.equal(auditedStationFlow('三里庵站',2),null);
console.log('Station evidence: verified transfers, same-direction platforms and separation of the two lake stops.');

const renderStops=names.map(name=>({name}));
assert.deepEqual(platformTravelSign(7,renderStops,3,1),{direction:'省文化和非遗馆',next:'天都路',playable:true});
assert.deepEqual(platformTravelSign(7,renderStops,8,1),{direction:'省文化和非遗馆',next:'',playable:false});
assert.equal(platformTravelSign(4,[{name:'图书馆'},{name:'天鹅湖'}],0,-1).direction,'烧脉岗');
console.log('Platform sign direction distinguishes published termini from the edge of the playable model.');
