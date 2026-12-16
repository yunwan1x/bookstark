"""Verify ball visibility, fixture visibility and pointer placement in Chromium.

Preview only. Appended JS reads scene state for measurement; all gameplay input
uses the page controls except advancing the clock to reach the free-ball state.
"""
import argparse
import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SHOOT, configure, menu_action, open_game, preview, validate


PROBE = b"""
window.viewportProbe = (point = [.36, 0]) => {
  const root = scene.getObjectByName('club-walnut-room');
  const fixture = root.getObjectByName('club-overhead-fixture');
  const meshes = [];
  root.traverseVisible(node => { if (node.isMesh) meshes.push(node); });
  const hud = [...document.querySelectorAll('.scoreboard, .top-right-hud, .hud-card, .placement-hint, .touch-aim-hint')]
    .filter(el => el.getClientRects().length)
    .map(el => [el.id || el.className, el.getBoundingClientRect()]);
  const project = (v) => {
    const ndc = v.clone().project(camera);
    const x = (1 + ndc.x) * innerWidth / 2, y = (1 - ndc.y) * innerHeight / 2;
    const blocked = hud.filter(([,b]) => x > b.left && x < b.right && y > b.top && y < b.bottom);
    return {x, y, hud: blocked.map(([name]) => name),
            onScreen: x >= 0 && x < innerWidth && y >= 0 && y < innerHeight && Math.abs(ndc.z) <= 1};
  };
  const caster = new THREE.Raycaster();
  const hits = (v) => {
    caster.set(camera.position, v.clone().sub(camera.position).normalize());
    return caster.intersectObjects(meshes, false).some(hit => hit.distance < camera.position.distanceTo(v) - .001);
  };
  const balls = game.balls.filter(b => !b.pocketed).map(b => {
    const v = b.mesh.getWorldPosition(new THREE.Vector3());
    return {id: b.id, ...project(v), model: hits(v)};
  });
  const cue = getCueBall();
  const bed = new THREE.Vector3(point[0], 0, point[1]);
  const target = new THREE.Vector3(point[0], game.ballR, point[1]);
  const hit = computeAimPrediction(game.aimAngle)?.hitBall;
  return {phase: game.phase, view: game.camMode, mode: game.mode,
          ready: camera.position.distanceToSquared(camDesired) < .00001,
          cue: [cue.x, cue.z], predicted: hit?.id || null,
          fixture: fixture?.visible === true, light: tableSpot.visible,
          target: project(target), bedHit: hits(bed), balls};
};
"""


def record(page, out, name, result):
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    page.wait_for_function('window.viewportProbe?.().ready')
    snapshot = page.evaluate('window.viewportProbe()')
    snapshot['screenshot'] = name + '.png'
    page.screenshot(path=out/snapshot['screenshot'])
    result[name] = snapshot
    print(name, snapshot['view'], 'covered:', [b['id'] for b in snapshot['balls']
          if b['model'] or b['hud'] or not b['onScreen']], 'fixture:', snapshot['fixture'], flush=True)
    return snapshot


def clear_balls(state):
    blocked = [b for b in state['balls'] if b['model'] or b['hud'] or not b['onScreen']]
    validate(not blocked, blocked)


def check_compact_groups(page):
    labels = page.locator('.scoreboard-15 .group-label-compact').evaluate_all('''els => els.map(el => {
      const b=el.getBoundingClientRect(), parent=el.parentElement.getBoundingClientRect();
      const full=el.previousElementSibling;
      return {short:el.textContent,full:full.textContent,keptForAccess:!full.hidden &&
              getComputedStyle(full).clipPath!=='none',shortDecorative:el.getAttribute('aria-hidden')==='true',
              fits:b.width>0 && b.left>=parent.left-1 && b.right<=parent.right+1};
    })''')
    validate(len(labels)==2 and all(x['short']=='待定花色' and '花色' in x['full'] and
             x['keptForAccess'] and x['shortDecorative'] and x['fits'] for x in labels),labels)
    return labels


def check_aim_target(state):
    aim = next((b for b in state['balls'] if b['id'] == state['predicted']),None)
    validate(aim and aim['onScreen'] and not aim['hud'] and not aim['model'], aim)
    validate(state['fixture'] and state['light'], 'fixture or light missing in aiming view')


def run(args):
    out = args.out.resolve()
    out.mkdir()
    paths = preview(args.root.resolve())
    result = {'tested_app_sha256': hashlib.sha256(paths['app.js']).hexdigest()}
    paths['app.js'] += PROBE
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium, headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium'] = browser.version
        context = browser.new_context(viewport={'width':667,'height':375}, device_scale_factor=1,
                         is_mobile=True,has_touch=True,locale='zh-CN',service_workers='block')
        page = context.new_page()
        configure(page,paths,errors)
        try:
            open_game(page)
            for w,h in [(667,375),(390,844),(568,320),(812,375),(1280,720)]:
                page.set_viewport_size({'width':w,'height':h})
                page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
                state = record(page,out,f'snooker-{w}x{h}-tactical',result)
                clear_balls(state)
                validate(state['fixture'] and state['light'], 'fixture or light missing in tactical view')
            menu_action(page, MODE8)
            validate(page.locator('.scoreboard-15 .group-label-full').first.is_visible(),'wide label hidden')
            validate(page.locator('.scoreboard-15 .group-label-compact').first.is_hidden(),'wide label compact')
            for w,h in [(568,320),(812,375)]:
                page.set_viewport_size({'width':w,'height':h})
                menu_action(page, '#btnNewMatch')
                state = record(page,out,f'eightball-{w}x{h}-tactical',result)
                clear_balls(state)
                result[f'eightball-{w}x{h}-labels'] = check_compact_groups(page)
                menu_action(page, '[data-cam="aim"]')
                check_aim_target(record(page,out,f'eightball-{w}x{h}-aim',result))
                menu_action(page, '[data-cam="tactical"]')

            menu_action(page, '#aiDifficultySelect','pvp')
            menu_action(page, '#btnNewMatch')
            # Accelerate the existing timeout; placement and confirmation still use
            # the actual raycaster and trusted touchscreen interactions below.
            page.evaluate("""async () => {
              const clock=performance.now.bind(performance);
              Object.defineProperty(performance,'now',{configurable:true,value:()=>clock()+26000});
              try { await new Promise(resolve=>setTimeout(resolve,230)); }
              finally { delete performance.now; }
            }""")
            page.wait_for_function("!document.querySelector('#placementHint').hidden")
            state = record(page,out,'eightball-812x375-free-ball',result)
            clear_balls(state)
            validate(state['view']=='top' and not state['fixture'] and state['light'] and not state['bedHit'],state)
            obj = next(b for b in state['balls'] if b['id']=='pool-1')
            page.touchscreen.tap(obj['x'],obj['y'])
            validate(page.is_disabled(SHOOT), 'occupied tap incorrectly placed the cue ball')
            target = state['target']
            validate(target['onScreen'] and not target['hud'],target)
            page.touchscreen.tap(target['x'],target['y'])
            page.wait_for_function("!document.querySelector('#btnShootNow').disabled")
            state = record(page,out,'eightball-812x375-placed',result)
            validate(state['view']=='tactical' and state['fixture']
                     and abs(state['cue'][0]-.36)<.02 and abs(state['cue'][1])<.02,state)
            clear_balls(state)
            validate(not errors, errors)
            result['passed'] = True
        finally:
            result['errors'] = errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
            browser.close()


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--chromium',required=True)
    run(parser.parse_args())
