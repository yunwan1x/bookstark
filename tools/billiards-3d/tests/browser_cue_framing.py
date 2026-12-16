"""Compare short-landscape first-person framing in a real Chromium page."""
import argparse
import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SNOOKER, configure, menu_action, open_game, preview, validate


PROBE = b"""
window.cueFramingProbe = () => {
  const hud = [...document.querySelectorAll('.scoreboard, .top-right-hud button, .top-right-hud select, .hud-card')]
    .filter(e => e.getClientRects().length)
    .map(e => e.getBoundingClientRect());
  const width = innerWidth, height = innerHeight;
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const predicted = computeAimPrediction(game.aimAngle)?.hitBall?.id;
  const balls = game.balls.filter(b => !b.pocketed).map(b => {
    const world = b.mesh.getWorldPosition(new THREE.Vector3());
    const ndc = world.clone().project(camera);
    const edge = world.clone().addScaledVector(right,game.ballR).project(camera);
    const x = (1+ndc.x)*width/2, y = (1-ndc.y)*height/2;
    const radius = Math.abs(edge.x-ndc.x)*width/2;
    const radiusVisible = !hud.some(h => {
      const dx=Math.max(h.left-x,0,x-h.right), dy=Math.max(h.top-y,0,y-h.bottom);
      return Math.hypot(dx,dy) < radius;
    });
    return {id:b.id,x,y,radius,clear:radiusVisible,
            onScreen:x>=radius&&y>=radius&&x+radius<=width&&y+radius<=height};
  });
  const select = document.getElementById('aiDifficultySelect');
  const style = getComputedStyle(select);
  const painter = document.createElement('canvas').getContext('2d');
  painter.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const contentWidth = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 15;
  const options = [...select.options].map(o => ({
    value:o.value, text:o.text, width:painter.measureText(o.text).width,
    fits:painter.measureText(o.text).width <= contentWidth,
  }));
  return {size:[width,height],mode:game.mode,cam:game.camMode,phase:game.phase,predicted,balls,options,
          contentWidth, eye:camera.position.toArray(), fov:camera.fov,
          offset:camera.view?.enabled?camera.view.offsetY:0,
          ready:camera.position.distanceToSquared(camDesired)<.00001};
};
"""


def take(page, out, result, name):
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    page.wait_for_function("window.cueFramingProbe?.().ready")
    state = page.evaluate("window.cueFramingProbe()")
    if state['mode'] == 'eightball':
        # The difficulty selector is now in the modal, not in the scoreboard.
        page.tap('#btnGameMenu')
        menu = page.evaluate("window.cueFramingProbe()")
        state.update(options=menu['options'], contentWidth=menu['contentWidth'])
        page.tap('#btnCloseMenu')
    page.screenshot(path=out/(name+'.png'))
    result[name] = state
    hidden = [b['id'] for b in state['balls'] if not b['clear'] or not b['onScreen']]
    print(name, 'offset',state['offset'],'covered or cropped',hidden,flush=True)
    return state


def obscured(state):
    return {b['id'] for b in state['balls'] if not b['clear'] or not b['onScreen']}


def check_sightline(state):
    cue=next(b for b in state['balls'] if b['id']=='cue')
    target=next((b for b in state['balls'] if b['id']==state['predicted']),None)
    validate(cue['clear'] and cue['onScreen'] and cue['y']<=state['size'][1]*.85,cue)
    validate(target and target['clear'] and target['onScreen'],target)


def run(args):
    out = args.out.resolve()
    out.mkdir()
    paths = preview(args.root.resolve())
    result = {'source_hashes': {n:hashlib.sha256(paths[n]).hexdigest() for n in ('app.js','index.html')}}
    paths['app.js'] += PROBE
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium,headless=True,
             args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium'] = browser.version
        context=browser.new_context(viewport={'width':568,'height':320},device_scale_factor=1,
                                    has_touch=True,is_mobile=True,locale='zh-CN',service_workers='block')
        page=context.new_page()
        configure(page,paths,errors)
        try:
            open_game(page)
            menu_action(page, MODE8)
            menu_action(page, '[data-cam="aim"]')
            short = take(page,out,result,'eightball-568-aim')
            for value in ('novice','pro','pvp','master'):
                menu_action(page, '#aiDifficultySelect',value)
                validate(page.input_value('#aiDifficultySelect')==value,value)
            page.set_viewport_size({'width':480,'height':320})
            menu_action(page, '#btnNewMatch')
            edge = take(page,out,result,'eightball-480-aim')
            page.set_viewport_size({'width':812,'height':375})
            menu_action(page, SNOOKER)
            menu_action(page, '[data-cam="aim"]')
            medium = take(page,out,result,'snooker-812-aim')
            page.set_viewport_size({'width':1280,'height':720})
            desktop=take(page,out,result,'snooker-desktop-aim')
            page.set_viewport_size({'width':390,'height':844})
            portrait=take(page,out,result,'snooker-portrait-aim')
            validate(not errors,errors)
            validate(all(s['cam']=='aim' and s['phase']=='aiming' for s in (short,medium,desktop,portrait)),
                     'not in first-person aiming phase')
            if args.baseline:
                baseline=json.loads(args.baseline.read_text())
                for name,state in [('eightball-568-aim',short),('snooker-812-aim',medium)]:
                    old=baseline[name]
                    check_sightline(state)
                    validate(obscured(state)<obscured(old), (name,obscured(old),obscured(state)))
                    validate(state['fov']==old['fov'] and
                             max(abs(x-y) for x,y in zip(state['eye'],old['eye']))<.006,
                             'camera eye or lens changed')
                check_sightline(edge)
                for view in (short,edge):
                    validate(len(view['options'])==4 and all(o['fits'] for o in view['options']),view['options'])
                for name,state in [('snooker-desktop-aim',desktop),('snooker-portrait-aim',portrait)]:
                    old=baseline[name]
                    validate(state['offset']==old['offset']==0 and state['fov']==old['fov'],state)
                    validate(all(abs(new[c]-prev[c])<1 for new,prev in zip(state['balls'],old['balls'])
                                 for c in ('x','y')),name+' noncompact projection moved')
            result['passed']=True
        finally:
            result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
            browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--chromium',required=True)
    parser.add_argument('--baseline',type=Path)
    run(parser.parse_args())
