const link=(href,title)=>'<a href="'+href+'" target="_blank" rel="noopener noreferrer">'+title+'</a>'
export function credits(){
  const cc=link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')
  return '<h3>车辆模型与许可</h3><p>'+
    link('https://sketchfab.com/3d-models/nissan-sentra-b17-4e261bd2d93a438ebdabf8cc6b41cf58','Nissan Sentra B17')+
    '　'+link('https://sketchfab.com/a0930582398','Davidson')+'　'+cc+'<br>'+
    link('https://sketchfab.com/3d-models/golf-ed0c8161a9704f33b600993925610da0','GOLF')+
    '　'+link('https://sketchfab.com/Itz_Henry','Itz_Henry')+'　'+cc+'</p>'+
    '<p>原始模型来自 '+link('https://huggingface.co/datasets/allenai/objaverse','AllenAI Objaverse')+
    ' 保存的 Sketchfab 文件。课程按车型比例重整几何，改编车漆、灯组、座舱、镜面、车轮和仪表，制作动画并精简网页网格。品牌仅用于标识车型。</p>'+
    '<p>车库和街道由课程脚本搭建，地面、门窗、建筑、天空和植被的基础纹理由本项目用 ImageGen 生成。虚构教练配音和场景环境声由 Sound 生成，经编排、剪辑和混音。场景使用 Blender Cycles 和 Three.js。</p>'+
    '<details><summary>Three.js 开源许可</summary><pre>'+__THREE_LICENSE__+'</pre></details>'
}
export function guidance(){
  return '<h3>观察与安全</h3><p>倒车前应确认车后及周围安全。后视镜存在盲区，看不清时要先停下确认。所有数字都针对当前示例，不能作为实车通用参照点。</p>'+
    '<p>'+link('https://www.samr.gov.cn/zljds/zcfg/art/2023/art_5c212e15369443b3b2bea4e17a1c565b.html','道路交通安全法实施条例第五十条')+
    ' · '+link('https://szjj.sz.gov.cn/m/YD_JTAQ/YD_AQCS/content/post_4452040.html','深圳交警的倒车安全提醒')+
    ' · '+link('https://www.gov.uk/guidance/the-highway-code/using-the-road-159-to-203','观察方法参考第 202 条')+'</p>'
}
