import {svg} from '../ui/icons.js'
export const modes={free:'自由量距',height:'高度',gap:'净距',poly:'多段'}
export const colors={free:'#ffdb67',height:'#7ecbff',gap:'#7ff2c9',poly:'#d9b0ff'}
export function installMeasure(){
 const hud=document.createElement('section')
 hud.id='mHud'
 hud.hidden=true
 const panel=document.createElement('section')
 panel.id='measurePanel'
 panel.hidden=true
 panel.setAttribute('aria-label','测量模式')
 const buttons=(name,map)=>Object.entries(map).map(([key,text])=>`<button data-${name}="${key}">${name==='tool'?svg(key):''}${text}</button>`).join('')
 hud.innerHTML=`<svg id="mLayer" xmlns="http://www.w3.org/2000/svg" aria-label="点击场景选点，拖动端点调整"></svg>
 <div class="pill" id="mPaused">${svg('pause')}已暂停<span></span></div>
 <div class="pill" id="mViews">${buttons('mv',{0:'驾驶位',1:'俯视',2:'车外'})}</div>
 <div class="pill" id="mCam"><button id="mPlus" aria-label="放大">＋</button><button id="mHome" aria-label="回到本车" title="回到本车">${svg('home')}</button><button id="mMinus" aria-label="缩小">−</button></div>
 <div id="mHelp" role="status"></div>
 <div class="pill" id="mDock">${buttons('tool',modes)}<button id="mFinish" class="primary" hidden>完成</button><button id="mUndo" title="撤销上一步" aria-label="撤销上一步">${svg('undo')}<span>撤销</span></button></div>
`
 const toggle=(id,text)=>`<label>${text}<input type="checkbox" id="${id}" checked></label>`
 const range=(id,text,min,max)=>`<label for="${id}">${text}<output></output></label><input id="${id}" type="range" min="${min}" max="${max}" step="1">`
 panel.innerHTML=`<div id="mTop"><strong>${svg('ruler')}测量模式</strong><button id="mClose" aria-label="退出测量" title="退出测量 (Esc)">${svg('close')}</button></div>
 <div id="mScroll">
  <div id="mReadout"><div><span id="mKind"></span><b id="mReading"></b></div>
  <svg id="mDiagram" viewBox="0 0 116 86" aria-hidden="true"></svg></div>
  <div id="mDetail"></div>
  <form id="mEstimate" hidden><input id="mPropose" aria-label="估计距离，米" type="number" inputmode="decimal" placeholder="估计值（米）" min="0" step="any" required><button class="primary">揭晓</button></form>
  <output id="mResult" hidden></output>
  <div id="mSettings">
   <div id="mToggles">${toggle('mSnap','吸附关键点')}${toggle('mMirror','计入后视镜')}</div>
   <div id="mQuick">${buttons('quick',{near:'最近净距',roof:'车顶离地',width:'车位宽度',length:'车位长度'})}
    <button data-quick="entrance" style="grid-column:1/-1" hidden>入口净宽</button>
   </div>
   <details id="mMore"><summary>更多尺寸、关键点与估距练习</summary><label>先猜距离再揭晓<input id="mGuess" type="checkbox"></label>
    <div id="mSizes">${buttons('quick',{carL:'车长',carW:'车宽',wb:'轴距',eyes:'眼点高度'})}</div>
    <div id="mPreset"><select id="mPoint" aria-label="选择本车关键点"></select><button id="mUse">选作端点</button></div>
   </details>
  </div>
  <section id="mCompare" hidden>
   <div id="mSight"></div><div id="mFocus" class="seg">${buttons('mf',{0:'左镜',1:'内镜',2:'右镜',3:'正视'})}</div>
   ${range('mYaw','转头',-180,180)}${range('mPitch','俯仰',-40,35)}
   ${range('mHeight','坐高',-10,12)}${range('mSeat','座椅前后',-14,14)}
   <button id="mResetView">恢复原坐姿与视角</button>
  </section>
  <div id="mLogHeader"><b>测量记录</b><button id="mClear">清空</button></div>
  <div id="mList"></div>
  <div id="mNote"></div>
 </div>
 <button class="primary" id="mReturn">${svg('wheel')}回驾驶位对照</button>`
 document.getElementById('app').append(hud)
 document.body.append(panel)
 return {hud,panel}
}

// The plan is built from the same two world points as the reading. Keep the
// car upright and fit the selected segment even if the other point is far.
export function diagram(row,car,pose){
 const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
 const points=(row?.points||[]).map(p=>({x:(p.x-pose.x)*c+(p.z-pose.z)*s,z:-(p.x-pose.x)*s+(p.z-pose.z)*c}))
 const left=Math.min(-car.w*.85,...points.map(p=>p.x)),right=Math.max(car.w*.85,...points.map(p=>p.x))
 const front=Math.min(-car.l/2,...points.map(p=>p.z)),back=Math.max(car.l/2,...points.map(p=>p.z))
 const scale=Math.min(94/(right-left),68/(back-front))
 const x=58-(left+right)*scale/2,y=43-(front+back)*scale/2
 const path=points.map(p=>[x+p.x*scale,y+p.z*scale])
 return `<g transform="translate(${x} ${y}) scale(${car.w*scale/32} ${car.l*scale/68})" stroke="#a5bcc5" stroke-width="1.15" fill="#2c3940"><rect x="-16" y="-34" width="32" height="68" rx="9"/><path d="M-13-14Q0-20 13-14L10-5H-10ZM-10 17H10L13 24Q0 28-13 24Z" fill="#10181d"/><path d="M-16-11l-4 3 4 1M16-11l4 3-4 1M-10-5v22M10-5v22"/></g>`+
 (row?`<polyline fill="none" stroke="${row.color}" stroke-width="2" points="${path.map(p=>p.join(',')).join(' ')}"/>`+path.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.5" stroke="#182025" fill="${row.color}"/>`).join(''):'')
}
