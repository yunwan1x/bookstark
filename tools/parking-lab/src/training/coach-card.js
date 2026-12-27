import {advance} from '../physics/physics.js'
import {carMetrics} from '../scenes/outdoor/outdoor-layout.js'

// Precompute sample poses per segment so manual driving highlights the active mnemonic phase.
const phaseCache = new WeakMap()
function routeSamples(layout, car) {
  let hit = phaseCache.get(layout)
  if (hit && hit.car === car) return hit.samples
  const samples = []
  let p = {...layout.start}
  for (let i = 0; i < (layout.route?.length || 0); i++) {
    const {wheel, ds} = layout.route[i]
    const n = Math.max(4, Math.ceil(Math.abs(ds) / 0.45))
    let a = p
    for (let k = 1; k <= n; k++) {
      const b = advance(p, car, wheel, ds * k / n)
      const dx = b.x-a.x, dz = b.z-a.z, dyaw = 1.6*(b.yaw-a.yaw)
      samples.push({seg:i, a, end:k===n?b:null, dx, dz, dyaw, length2:dx*dx+dz*dz+dyaw*dyaw})
      a = b
    }
    p = a
  }
  phaseCache.set(layout, {car, samples})
  return samples
}

function activePhaseIndex(layout, car, {pose,v}) {
  const phases = layout.phases || []
  if (!phases.length) return 0
  const pts = routeSamples(layout, car)
  let best = Infinity, seg = 0, stop
  // At each stop the two legs share a sampled pose. Project onto the
  // connecting lines so the first centimetres of the new leg count too.
  for (const {a,dx,dz,dyaw,length2,seg:i,end} of pts) {
    const x = pose.x-a.x, z = pose.z-a.z, angle = 1.6*(pose.yaw-a.yaw)
    const t = Math.max(0,Math.min(1,(x*dx+z*dz+angle*dyaw)/(length2||1)))
    const d = (x-t*dx)**2+(z-t*dz)**2+(angle-t*dyaw)**2
    if (d < best) { best = d; seg = i; stop = end }
  }
  if (!v && stop && Math.hypot(stop.x-pose.x,stop.z-pose.z,1.6*(stop.yaw-pose.yaw))<.075) seg++
  return Math.min(phases.length - 1, seg)
}

export function createOutdoorCard({el, onToggleXray, onDemo, onRefresh}) {
  let collapsed = true
  let expanded = false
  let lastKey = ''

  function bindEvents(state) {
    const collapseBtn = el.querySelector('[data-oc="collapse"]')
    const expandBtn = el.querySelector('[data-oc="detail"]')
    const reopenBtn = el.querySelector('[data-oc="reopen"]')
    const xrayBtn = el.querySelector('[data-oc="xray"]')
    const demoBtn = el.querySelector('[data-oc="demo"]')
    if (collapseBtn) collapseBtn.onclick = () => { collapsed = true; expanded = false; lastKey = ''; onRefresh() }
    if (reopenBtn) reopenBtn.onclick = () => { collapsed = false; lastKey = ''; onRefresh() }
    if (expandBtn) expandBtn.onclick = () => { expanded = !expanded; lastKey = ''; onRefresh() }
    if (xrayBtn) xrayBtn.onclick = () => onToggleXray()
    if (demoBtn) demoBtn.onclick = () => onDemo()
  }

  return {
    reset() { expanded = false; lastKey = '' },
    sync({visible, layout, car, s, xray, glancing}) {
      if(glancing){el.hidden=true;return}
      if (!visible || !layout?.outdoor || !layout.phases?.length) {
        el.hidden = true
        return
      }
      el.hidden = false
      const idx = activePhaseIndex(layout, car, s)
      const ph = layout.phases[idx]
      const m = carMetrics(car)
      const gapCm = Math.round((s.gap || 0) * 100)
      const key = `${layout.outdoorKind}|${car.id}|${idx}|${collapsed}|${expanded}|${!!xray}|${collapsed?"":gapCm}`
      if (key === lastKey) return
      lastKey = key

      el.classList.toggle('collapsed', collapsed)
      el.classList.toggle('expanded', expanded && !collapsed)

      if (collapsed) {
        el.innerHTML = `<button type="button" class="ocPillBtn" data-oc="reopen" aria-label="展开老手口诀与原理"><b>口诀</b><span>${ph.label}</span></button>`
        bindEvents()
        return
      }

      const gapBadge = `<em${gapCm<20?' class="warn"':''}>最近净距 ${gapCm} cm${layout.includeMirrors?'（含镜）':''}</em>`

      el.innerHTML = `
        <div class="ocHead">
          <span class="ocStage">阶段 ${idx + 1}/${layout.phases.length} · ${ph.label}</span>
          <div class="ocHeadBtns">
            <button type="button" data-oc="detail" aria-expanded="${expanded}">${expanded ? '简略' : '原理'}</button>
            <button type="button" data-oc="collapse" aria-label="收起口诀卡片">收起</button>
          </div>
        </div>
        <div class="ocKoujue">${ph.koujue}</div>
        <div class="ocSub">${car.name} 轴距 ${car.wb.toFixed(2)} m · 内轮差 ${m.innerDiff.toFixed(2)} m · ${gapBadge}</div>
        ${expanded ? `
          <div class="ocDetail">
            <p><b>结构原理：</b>${ph.principle}</p>
            <p><b class="ocAmber">车内参照：</b>${ph.ref}</p>
            <p><b class="ocCoral">新手雷区：</b>${ph.trap}</p>
            <div class="ocActions">
              <button type="button" data-oc="xray" class="${xray ? 'active' : ''}">${xray ? '关闭原理透视' : '俯视原理透视'}</button>
              <button type="button" data-oc="demo">看标准示范</button>
            </div>
          </div>
        ` : ''}
      `
      bindEvents()
    },
  }
}
