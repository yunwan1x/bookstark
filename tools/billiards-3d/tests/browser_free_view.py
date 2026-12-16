"""Exercise the camera through the real buttons, keys, mouse and Chromium touch input.
Unpacked preview only. Append diagnostics in memory; never write to web or dist.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import URL, configure, preview, validate

PROBE = b"""
window.viewTouchLog = [];
for (const kind of ['pointerdown','pointermove','pointercancel','pointerup']) {
  document.addEventListener(kind, e => {
    if (e.pointerType === 'touch') viewTouchLog.push([kind,e.pointerId,e.clientX,e.clientY,e.isTrusted]);
  }, true);
}
window.viewShots = 0;
const viewHit = sfx.cueHit;
sfx.cueHit = function(...args) { ++window.viewShots; return viewHit.apply(this, args); };
window.viewState = () => ({
  cam: game.camMode, phase: game.phase, mode: game.mode, turn: game.turn,
  view: [freeView.x, freeView.z, freeView.radius, freeView.yaw, freeView.pitch],
  held: [freeView.pointers.size, freeView.keys.size], shots: viewShots,
  play: [game.aimAngle, game.spinX, game.spinY, game.elevDeg, game.power],
  pull: game.pullBack, clock: game.shotDeadline, menu: !!$('gameMenu')?.open,
  offset: !!camera.view?.enabled, eye: camera.position.toArray(),
  cue: [getCueBall().x, getCueBall().z],
  controls: [$('btnShootNow').disabled, $('btnFreeView').disabled],
});
window.viewExpire = () => { game.shotDeadline = performance.now() - 1; };
window.viewPoint = (x,z) => {
  camera.updateMatrixWorld();
  const v = new THREE.Vector3(x,game.ballR,z).project(camera);
  return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
};
window.dropViewCapture = () => {
  for(const id of freeView.pointers.keys()) canvas.releasePointerCapture(id);
};
"""


def state(page):
    return page.evaluate("viewState()")


def drag(page, button, x, y, dx, dy):
    page.mouse.move(x, y)
    page.mouse.down(button=button)
    page.mouse.move(x + dx, y + dy, steps=2)
    page.mouse.up(button=button)


def desktop(page, out):
    kb, mouse = page.keyboard, page.mouse
    initial = state(page)
    page.click('#btnFreeView')
    baseline = state(page)
    validate(baseline['cam'] == 'free' and not baseline['offset'] and baseline['controls'] == [True, False], baseline)
    drag(page, 'left', 510, 300, -124, 32)
    rotated = state(page)
    validate(all(x != y for x,y in zip(rotated['view'][3:], baseline['view'][3:])), rotated)
    drag(page, 'right', 510, 300, 41, -16)
    panned = state(page)
    validate(panned['view'][:2] != rotated['view'][:2], panned)
    mouse.wheel(0, -120)
    page.wait_for_function(f"viewState().view[2] < {baseline['view'][2]}")
    zoomed = state(page)
    page.screenshot(path=out/'desktop-orbit.png')
    for code, axis in [('w', 0), ('ArrowRight', 3), ('-', 2)]:
        old = state(page)
        kb.press(code)
        validate(state(page)['view'][axis] != old['view'][axis], (old, state(page)))
    kb.press('r')
    validate(state(page)['view'] == baseline['view'], state(page))
    kb.press('Space')
    page.click('#btnGameMenu')
    kb.press('f')
    kb.press('ArrowLeft')
    kb.press('Escape')
    restored = state(page)
    validate(not restored['menu'] and restored['view'] == baseline['view'] and restored['cam'] == 'free', restored)
    validate(restored['play'] == initial['play'] and restored['clock'] == initial['clock'] and not restored['shots'], restored)
    # Losing pointer capture during an orbit must not leak the remaining movement.
    mouse.move(480, 292)
    mouse.down()
    mouse.move(456, 287)
    page.evaluate('dropViewCapture()')
    before = state(page)
    mouse.move(416, 313)
    mouse.up()
    validate(state(page)['view'] == before['view'] and state(page)['held'] == [0, 0], state(page))
    kb.press('Escape')
    back = state(page)
    validate(back['cam'] == 'tactical' and back['play'] == initial['play'] and back['controls'] == [False, False], back)
    # Original controls: right-drag and wheel adjust aim, not the camera.
    mouse.move(480, 300)
    old = state(page)
    mouse.down(button='right')
    mouse.move(510, 300)
    mouse.up(button='right')
    aimed = state(page)
    validate(aimed['play'][0] != old['play'][0], aimed)
    mouse.wheel(0, 120)
    page.wait_for_function(f"viewState().play[0] != {aimed['play'][0]}")
    mouse.down()
    mouse.move(510, 363)
    validate(state(page)['pull'] > .14, state(page))
    kb.press('f')
    kb.press('f')
    mouse.up()
    validate(not state(page)['shots'] and not state(page)['pull'], state(page))
    kb.down('Space')
    kb.press('f')
    kb.up('Space')
    validate(not state(page)['shots'] and not state(page)['pull'], state(page))
    kb.press('v')
    validate(state(page)['cam'] == 'top', state(page))
    kb.press('f')
    kb.press('Escape')
    x, y = page.evaluate('viewPoint(.09,.19)')
    mouse.move(x, y)
    pointed = state(page)
    expected = math.atan2(.19-pointed['cue'][1], .09-pointed['cue'][0])
    validate(abs(pointed['play'][0]-expected) < .02 and pointed['cam'] == 'top', pointed)
    kb.press('Space')
    kb.press('f')
    moving = state(page)
    validate(moving['shots'] == 1 and moving['phase'] == 'moving' and moving['cam'] == 'free', moving)
    page.wait_for_function("([x,z])=>viewState().cue[0]!==x || viewState().cue[1]!==z", arg=moving['cue'])
    return {'initial': initial, 'zoomed': zoomed, 'returned': back, 'pointed': pointed, 'moving': moving}


def touch(page, out):
    client = page.context.new_cdp_session(page)
    def send(kind, *points):
        cursor = page.evaluate('viewTouchLog.length')
        client.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [
            dict(id=i, x=x, y=y) for i,x,y in points]})
        # CDP can acknowledge before Chromium dispatches both fingers' moves.
        # Synchronize on trusted input, never on the camera result being tested.
        if kind == 'touchMove':
            page.wait_for_function('''([cursor, points]) => {
              const moves = viewTouchLog.slice(cursor).filter(([kind,,,,ok])=>ok && kind==='pointermove');
              return new Set(moves.map(e=>e[1])).size === points.length &&
                points.every(([,x,y])=>moves.some(([,,a,b])=>Math.hypot(a-x,b-y)<1));
            }''', arg=[cursor,points], timeout=4000)
            page.evaluate('new Promise(resolve=>requestAnimationFrame(resolve))')
    page.tap('#btnFreeView')
    base = state(page)
    send('touchStart', (11, 310, 198))
    send('touchMove', (11, 264, 219))
    send('touchEnd')
    orbit = state(page)
    validate(base['view'][3:] != orbit['view'][3:], orbit)
    send('touchStart', (21, 290, 190), (22, 450, 190))
    send('touchMove', (21, 250, 190), (22, 490, 190))
    pinch = state(page)
    validate(pinch['view'][2] < base['view'][2] and pinch['view'][:2] == base['view'][:2], pinch)
    send('touchMove', (21, 267, 179), (22, 507, 179))
    pan = state(page)
    validate(pan['view'][:2] != pinch['view'][:2] and abs(pan['view'][2]-pinch['view'][2]) < .001, pan)
    send('touchCancel')
    after = state(page)
    validate(after['held'] == [0,0] and after['play'] == base['play'] and not after['shots'], after)
    page.screenshot(path=out/'phone-free.png')
    page.tap('#btnFreeViewReset')
    validate(state(page)['view'] == base['view'], state(page))
    page.tap('#btnGameMenu')
    page.tap('[data-game=eightball]')
    page.tap('#btnGameMenu')
    page.select_option('#aiDifficultySelect', 'pvp')
    page.tap('[data-cam=free]')
    send('touchStart', (31, 340, 202))
    page.evaluate('viewExpire()')
    page.wait_for_function("viewState().phase==='ball_in_hand'")
    send('touchMove', (31, 304, 203))
    send('touchEnd')
    placing = state(page)
    validate(placing['cam'] == 'top' and placing['controls'] == [True,True] and placing['held'] == [0,0], placing)
    page.keyboard.press('f')
    validate(state(page)['cam'] == 'top', state(page))
    x,y = page.evaluate('viewPoint(-.49,.14)')
    page.touchscreen.tap(x,y)
    placed = state(page)
    validate(placed['cam'] == 'free' and placed['phase'] == 'aiming' and math.dist(placed['cue'],[-.49,.14]) < .02, placed)
    page.tap('#btnFreeView')
    validate(state(page)['cam'] == 'tactical', state(page))
    page.touchscreen.tap(400, 186)
    page.tap('#btnShootNow')
    shot = state(page)
    validate(shot['shots'] == 1 and shot['phase'] == 'moving', shot)
    client.detach()
    return {'base': base, 'pinched': pinch, 'panned': pan, 'placing': placing, 'placed': placed, 'shot': shot}


def main(args):
    paths = preview(args.root)
    data = {key: hashlib.sha256(paths[key]).hexdigest() for key in ('app.js','index.html','styles.css','free-view.js')}
    paths['app.js'] += PROBE
    args.out.mkdir()
    data['errors'] = errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chromium, headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        data['browser'] = browser.version
        try:
            for test,width,height in [(desktop,1040,640),(touch,740,380)]:
                if args.only and args.only != test.__name__:
                    continue
                mobile = test == touch
                with browser.new_context(viewport=dict(width=width,height=height), locale='zh-CN',
                        is_mobile=mobile, has_touch=mobile, service_workers='block') as context:
                    page = context.new_page()
                    configure(page, paths, errors)
                    page.set_default_timeout(15000)
                    page.goto(URL+'index.html')
                    page.wait_for_function("typeof viewState==='function'")
                    page.evaluate('document.fonts.ready')
                    try:
                        data[test.__name__] = test(page,args.out)
                        validate(not errors, errors)
                        print(test.__name__, 'PASS', flush=True)
                    except Exception:
                        print('diagnostic', state(page), errors, flush=True)
                        page.screenshot(path=args.out/'failure.png')
                        raise
                    finally:
                        if mobile:
                            data['touchTrace'] = page.evaluate('viewTouchLog')
        finally:
            browser.close()
            (args.out/'result.json').write_text(json.dumps(data, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--chromium',required=True)
    parser.add_argument('--only',choices=('desktop','touch'))
    main(parser.parse_args())
