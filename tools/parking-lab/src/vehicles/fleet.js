// Dimensions in millimetres from the corresponding China-market configuration.
// The last values in each row are simulation assumptions, shown separately.
const records=[
 ['su7','小米 SU7 Max','2024 款 · 四驱超长续航高阶智驾版',[4997,1963,1440,3000,1693,1699,975,1022],'245/45 R19',0x54b7c7,1.115,432,5.7],
 ['golf','大众 高尔夫','2021 款 · 280TSI DSG Pro',[4296,1788,1471,2631,1535,1510,884,781],'225/45 R17',0x225eae,1.18,540,5.35],
 ['b17','日产 轩逸','2014 款 · 1.6XV CVT 尊享版',[4610,1760,1495,2700,1540,1540,895,1015],'195/60 R16',0xe2e2da,1.19,540,5.2],
 ['seal','比亚迪 海豹','2025 款 · 650 智驾版',[4800,1875,1460,2920,1620,1625,885,995],'235/45 R19',0x89afc3,1.15,540,5.7],
 ['et5','蔚来 ET5','2025 款 · 75 kWh',[4790,1960,1499,2888,1685,1685,897,1005],'245/45 R19',0xcabacb,1.19,540,5.9],
 ['l6','理想 L6','2025 款 · Pro 智能焕新版',[4925,1960,1735,2920,1696,1704,960,1045],'255/50 R20',0x7e908e,1.43,522,5.9],
 ['m03','小鹏 MONA M03','2024 款 · 620 超长续航版',[4780,1896,1445,2815,1628,1628,916,1049],'215/50 R18',0xa4c9db,1.14,486,5.3],
 ['sealdmi','比亚迪 海豹 DM-i','2023 款 · 1.5T 121 km 尊荣型',[4980,1890,1495,2900,1640,1650,970,1110],'225/50 R18',0x8fa2ba,1.18,540,5.6]
]
export const sources={
 su7:['https://s1.xiaomiev.com/activity-outer-assets/0328/env/SU7%E5%8F%82%E6%95%B0%E9%85%8D%E7%BD%AE%E8%A1%A8328.pdf','https://www.17vin.com/gonggao/434466/XMA7000MBEVA1.html','https://news.mydrivers.com/1/978/978363_5.htm'],
 golf:['https://www.17vin.com/model/t8ygc.html','https://www.17vin.com/gonggao/138615/FV7144MBDCG.html','https://uploads.vw-mms.de/system/production/files/vwn/015/376/file/994e0d2166a964782733649ad9f7d1d9a11177e0/The_new_Golf_-_International_vehicle_presentation.pdf?1575459470=#page=36'],
 b17:['https://cn.auto-che.com/v/dfl/dfl7168val1-270-dongfeng-nissan.html','https://shuce.com.cn/car_1378612.html','https://car.autohome.com.cn/config/spec/70177.html'],
 m03:['https://www.xiaopeng.com/news/company_news/5357.html?forcePlat=pc','https://www.17vin.com/gonggao/431809/NHQ7000BEVLA.html'],
 seal:['https://detail.zol.com.cn/2121/2120153/param.shtml','https://www.17vin.com/gonggao/427066/BYD7006BEVA10.html','https://www.byd.com/material/byd-site/in/product/seal/BYD%20SEAL%20Vehicle%20Specifications.pdf#page=2'],
 sealdmi:['https://detail.zol.com.cn/1966/1965620/param.shtml','https://www.17vin.com/gonggao/40300/BYD7151YT6HEV.html','https://car.autohome.com.cn/config/spec/64470.html','https://price.pcauto.com.cn/cars/image/7945646-1-m124681-o1.html','https://price.pcauto.com.cn/cars/image/7772700-1-m124681-o1.html'],
 l6:['https://car.autohome.com.cn/config/spec/72753.html','https://www.17vin.com/gonggao/441688/LXA6493SHEVX01.html','https://m.thepaper.cn/newsDetail_forward_33634133','https://manuals.lixiang.com/zh-cn/X042025PRO/20251031172028/topic-2024-A56D2DF8.html'],
 et5:['https://price.pcauto.com.cn/m134743/config.html','https://www.17vin.com/gonggao/425455/NAL7002BSEVC2.html','https://www.nio.com/cdn-static/luban/nextjs/images/default-large-files/NIO_ET5_Preisliste#page=12']
}
export const credits={
 su7:['2024 Xiaomi SU7 Max','Ddiaz Design','https://sketchfab.com/3d-models/2024-xiaomi-su7-max-db30dd1e254243b4ba002c6ce65df052','by-nc-sa'],
 golf:['GOLF · 海外高尔夫 8 外观','Itz_Henry / Velocita245','https://sketchfab.com/3d-models/golf-ed0c8161a9704f33b600993925610da0','by'],
 b17:['Nissan Sentra B17 · 海外同代外观','Davidson / Davidson741','https://sketchfab.com/3d-models/nissan-sentra-b17-4e261bd2d93a438ebdabf8cc6b41cf58','by']
}
export const fleet=records.map(([id,name,trim,mm,tyre,color,eye,lock,radius])=>{
 const [l,w,h,wb,track,rearTrack,front,rear]=mm.map(v=>v/1000)
 const [t,aspect,inches]=tyre.match(/\d+/g).map(Number)
 const tireRadius=(inches*12.7+t*aspect/100)/1000
 const R=Math.sqrt(radius**2-wb**2)-track/2
 const ratio=id==='m03'?14.2:lock/(Math.atan(wb/R)*180/Math.PI)
 return {id,name,trim,l,w,h,wb,track,rearTrack,front,rear,tyre,tireRadius,color,eye,lock,radius,ratio,suv:id==='l6',ev:!['b17','golf','sealdmi'].includes(id),phev:id==='sealdmi'}
})
export const drivable=c=>['su7','golf','seal','l6','sealdmi'].includes(c.id)
export function modelType(car){
 return car.id==='su7'?'同款 MOD':credits[car.id]?'同代 MOD':car.id?'外观近似':'教学样车'
}
export const licenseURL=key=>'https://creativecommons.org/licenses/'+key+'/4.0/'
export const provenance={
 su7:'单侧 432° 参考同年 Max 创始版媒体实测的总行程 2.4 圈。',
 golf:'单侧 540° 为模拟设定。',
 b17:'5.2 m 暂参考同代轩逸经典，单侧 540° 为模拟设定。',
 m03:'小鹏公布 14.2∶1、单侧 1.35 圈及最小半径 5.3 m。保留前两项作为固定比输入，计算出的半径和公布值有差异。',
 seal:'单侧 540° 为模拟设定。',
 sealdmi:'单侧 540° 和默认眼高 1.18 m 为模拟设定。',
 et5:'5.9 m 参考海外版转弯直径，单侧 540° 为模拟设定。',
 l6:'单侧 522° 参考同代总圈数报道。'
}
