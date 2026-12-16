"""Unpacked Chromium checks. Install Python playwright; pass an existing Chromium.
Run against one clean checkout at a time. No package writes or remote requests.
"""
import argparse
import hashlib
import json
import mimetypes
import subprocess
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:47861/'
SHOOT = '#btnShootNow'
UNDO = '#btnUndoShot'
ROOT = '#gameRoot'
CLOCK = '#turnTimerText'
MODE8 = '[data-game="eightball"]'
SNOOKER = '[data-game="snooker"]'
TAP_EVENTS = """
window.events = [];
for (const kind of ['pointerdown','pointermove','pointerup','pointercancel','click']) {
  document.addEventListener(kind, e => {
    if (e.target.closest('#btnShootNow')) events.push([kind,e.pointerType,e.isTrusted]);
  },true);
}
"""
SOUND_EVENTS = """
window.soundAudit = [];
const nodes = new Map();
function key(node) {
  if (!nodes.has(node)) nodes.set(node,nodes.size + 1);
  return nodes.get(node);
}
for (const method of ['connect','disconnect']) {
  const orig = AudioNode.prototype[method];
  AudioNode.prototype[method] = function(...args) {
    const result = orig.apply(this,args);
    if (args[0] === this.context.destination || method === 'disconnect')
      soundAudit.push([method,key(this),this.context.state]);
    return result;
  };
}
const start = OscillatorNode.prototype.start;
OscillatorNode.prototype.start = function(...args) {
  const result = start.apply(this,args);
  soundAudit.push(['voice',key(this),this.context.state]);
  return result;
};
"""


def validate(ok, context):
    if not ok:
        raise AssertionError(context)


def preview(root):
    # Resolve the same file layout as build.py, in memory; no ZIP or build step.
    tool = root / 'tools/billiards-3d'
    web = tool / 'web'
    paths = {p.relative_to(web).as_posix(): p.read_bytes()
             for p in web.rglob('*') if p.is_file() and not p.is_symlink()
             and not p.match('opponent*.webp')
             and p.name not in {'club.webp', 'snooker-club.webp',
                                'opponent-rig.js', 'ruolan.glb',
                                'ruolan-avatar.webp', 'LICENSE-MakeHuman.txt'}}
    paths['three.module.min.js'] = (tool / 'vendor/three.module.min.js').read_bytes()
    paths['fa-solid-900.woff2'] = (root / 'static/webfonts/fa-solid-900.woff2').read_bytes()
    css = (root / 'static/css/font-awesome.min.css').read_bytes()
    paths['font-awesome.css'] = css.replace(b'../webfonts/', b'./')
    return paths


def configure(page, paths, failures):
    def handle(route):
        src = route.request.url
        name = urlparse(src).path.lstrip('/')
        if not src.startswith(URL) or name not in paths:
            failures.append('blocked request: ' + src)
            return route.abort()
        route.fulfill(body=paths[name], content_type=mimetypes.guess_type(name)[0]
                      or 'application/octet-stream')

    page.route('**/*', handle)
    page.on('pageerror', lambda err: failures.append(str(err)))
    page.on('console', lambda msg: failures.append(msg.text) if msg.type == 'error' else None)
    page.set_default_timeout(60000)
    page.add_init_script(TAP_EVENTS)


def open_game(page):
    page.goto(URL + 'index.html')
    page.wait_for_selector('#gameRoot[data-ready="true"]')
    page.evaluate('document.fonts.ready')
    page.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
    validate(page.evaluate("matchMedia('(pointer:coarse)').matches"), "no coarse pointer")
    validate(page.evaluate("!!document.querySelector('canvas').getContext('webgl2')"), "no WebGL2")


def menu_action(page, selector, value=None, **options):
    """Use the real menu with the same pointer type as the rest of the test."""
    activate = page.tap if page.evaluate("matchMedia('(pointer:coarse)').matches") else page.click
    activate('#btnGameMenu')
    validate(page.is_visible('#gameMenu'), 'menu did not open')
    if value is not None:
        page.select_option(selector, value, **options)
    else:
        activate(selector)
    if value is not None or selector == '#btnSoundToggle':
        activate('#btnCloseMenu')
    validate(not page.is_visible('#gameMenu'), 'menu did not close')


def layout(page):
    return page.evaluate("""() => {
        const box = s => document.querySelector(s).getBoundingClientRect();
        const score = box('#scoreboardSnooker'), tools = box('.top-right-hud');
        const controls = [...document.querySelectorAll('.top-right-hud button, .top-right-hud select')]
          .map(b => b.getBoundingClientRect()).filter(b=>b.width && b.height && b.top < score.bottom);
        return {width:innerWidth, left:score.left, gap:tools.left-score.right,
                controlGap:Math.min(...controls.map(b=>b.left))-score.right};
    }""")


def touch_path(page, delta, *, cancel=False, back=False, edge=False):
    box = page.locator(SHOOT).bounding_box()
    x = box['x'] + (3 if edge else box['width']/2)
    y = box['y'] + box['height']/2
    client = page.context.new_cdp_session(page)

    def event(kind, offset=0):
        points = ([{'x': x+offset, 'y': y, 'id': 1}]
                  if kind in ('touchStart','touchMove') else [])
        client.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points})
    event('touchStart')
    if delta:
        event('touchMove', delta)
        if back:
            event('touchMove')
    event('touchCancel' if cancel else 'touchEnd')
    client.detach()


def camera(page):
    return page.locator('#camSwitchGroup [data-cam]').evaluate_all(
        """els=>els.map(b=>[b.dataset.cam,b.classList.contains('is-active'),
                          b.getAttribute('aria-pressed')])""")


def check_cam(page, expected):
    state = camera(page)
    validate([v[0] for v in state if v[1]] == [expected], state)
    validate(all(str(v[1]).lower() == v[2] for v in state), state)


def low_power(page):
    b = page.locator('#powerGaugeWrap').bounding_box()
    page.touchscreen.tap(b['x']+b['width']/2, b['y']+b['height']-1)
    validate(page.locator('#powerPctText').inner_text() == '5%', 'failed to set power')


def shot(page, turn):
    page.tap(SHOOT)
    page.wait_for_function("document.querySelector('#btnShootNow').disabled", timeout=8000)
    page.wait_for_function("""n=>document.querySelector('#snkTurnLabel').textContent.includes(n)
                           && !document.querySelector('#btnShootNow').disabled""", arg=str(turn),
                           timeout=135000)


def baseline(page, out, save):
    save('layout', layout(page))
    save('camera', camera(page))
    page.screenshot(path=out/'baseline.png')
    touch_path(page, -55, back=True)
    save('return_drag_fired', page.is_disabled(SHOOT))
    save('touch_log', page.evaluate('events'))


def edge(page, out, save):
    save('layout',layout(page))
    page.screenshot(path=out/'landscape.png')
    low_power(page)
    touch_path(page,-10,edge=True)
    save('small_outside_release_fired', page.is_disabled(SHOOT))
    save('edge_log', page.evaluate('events'))
    menu_action(page, MODE8)
    menu_action(page, '#aiDifficultySelect','pvp')
    menu_action(page, '#btnNewMatch')
    # Add five seconds of synthetic early skew for at least two clock ticks.
    skewed=page.evaluate("""async () => {
        const perf=performance.now.bind(performance);
        Object.defineProperty(performance,'now',{configurable:true,value:()=>perf()-5000});
        try {
          await new Promise(r=>setTimeout(r,410));
          return document.querySelector('#turnTimerText').textContent;
        } finally { delete performance.now; }
    }""")
    save('simulated_early_tick',skewed)
    page.wait_for_function("document.querySelector('#p8TurnLabel').textContent.includes('2')",timeout=35000)
    save('natural_timeout',page.inner_text('#p8TurnLabel'))
    # Use real elapsed time and let the change land just after the turn-2 deadline,
    # but before the browser's next 150 ms interval can adjudicate the timeout.
    # An intentionally late UI task is bounded to the last ~1 s of that turn.
    page.wait_for_function("document.querySelector('#turnTimerText').textContent==='1s'",polling=35)
    race=page.evaluate("""() => {
        const sel=document.querySelector('#aiDifficultySelect');
        const before=document.querySelector('#p8TurnLabel').textContent;
        const deadline=performance.now()+1050;
        while(performance.now()<deadline) {}
        sel.value='pro'; sel.dispatchEvent(new Event('change',{bubbles:true}));
        return [before,document.querySelector('#p8TurnLabel').textContent,
                document.querySelector('#gameRoot').dataset.aiAction || '',
                !document.querySelector('#placementHint').hidden];
    }""")
    save('delayed_change_timing',race)
    page.screenshot(path=out/'after-ai-change.png')


def six(page, out, save):
    gaps=[]
    for w,h in [(621,360),(667,375),(740,360),(812,375),(844,390),(900,414)]:
        page.set_viewport_size({'width':w,'height':h})
        gaps.append(layout(page))
    save('landscape', gaps)
    validate(all(g['left']>=0 and g['gap']>=5.95 for g in gaps), gaps)
    page.set_viewport_size({'width': 812,'height':375})
    page.screenshot(path=out/'six-snooker.png')
    check_cam(page, 'tactical')
    for name in ['aim','top','tactical']:
        menu_action(page, f'[data-cam="{name}"]')
        check_cam(page, name)
    page.keyboard.press('v')
    check_cam(page, 'top')
    menu_action(page, '[data-cam="tactical"]')
    save('camera_sync', True)
    menu_action(page, '#aiDifficultySnooker', 'pvp')
    low_power(page)
    for name, move, flags in [('cancel',0,{'cancel':True}), ('release_outside',-55,{}),
                               ('out_and_back',-55,{'back':True})]:
        touch_path(page, move, **flags)
        validate(page.is_enabled(SHOOT), name)
        save(name + '_no_shot', True)
    shot(page, 2)
    score = page.inner_text('#snkP2Score')
    validate(int(score)>0, score)
    menu_action(page, UNDO)
    validate(page.inner_text('#snkP2Score') == '0' and '1' in page.inner_text('#snkTurnLabel'),
             'score/turn not restored')
    save('touch_undo', {'opponent_before_undo': score, 'after_undo': page.inner_text('#snkP2Score')})
    save('touch_log', page.evaluate('events'))
    shot(page, 2)
    shot(page, 1)
    menu_action(page, '#aiDifficultySnooker','master')
    menu_action(page, UNDO)
    page.wait_for_function("document.querySelector('#gameRoot').dataset.aiAction === 'walk'")
    page.wait_for_function("['watch','strike'].includes(document.querySelector('#gameRoot').dataset.aiAction)")
    save('ai_after_undo', page.get_attribute(ROOT,'data-ai-action'))
    menu_action(page, MODE8)
    menu_action(page, '#aiDifficultySelect', 'pvp')
    check_cam(page, 'tactical')
    validate(page.is_visible('#scoreboard15Ball') and not page.is_visible('#scoreboardSnooker'),
             'mode switch')
    menu_action(page, '#btnNewMatch')
    start = page.inner_text(CLOCK)
    validate(start == '25s', start)
    page.wait_for_function("document.querySelector('#turnTimerText').textContent==='23s'",polling=50)
    save('timer_start', [start, page.inner_text(CLOCK)])
    page.wait_for_timeout(1200)
    page.screenshot(path=out/'six-eightball.png')
    page.wait_for_function("document.querySelector('#p8TurnLabel').textContent.includes('2')",timeout=35000)
    check_cam(page,'top')
    validate(page.is_visible('#placementHint') and page.is_disabled(SHOOT), 'timeout placement')
    save('timeout', [page.inner_text('#p8TurnLabel'),page.inner_text(CLOCK)])
    page.screenshot(path=out/'six-timeout.png')
    # Deterministic race probe on real page: no edits to the game. Advance only the
    # monotonic time read during one change event, before the 150 ms interval tick.
    race = page.evaluate("""() => {
      const ai=document.querySelector('#aiDifficultySelect'), perf=performance.now.bind(performance);
      Object.defineProperty(performance,'now',{configurable:true,value:()=>perf()+26000});
      try {
        ai.value='pro'; ai.dispatchEvent(new Event('change',{bubbles:true}));
        return [document.querySelector('#p8TurnLabel').textContent,
                document.querySelector('#gameRoot').dataset.aiAction || '',
                !document.querySelector('#placementHint').hidden];
      } finally {delete performance.now;}
    }""")
    save('simulated_late_AI_takeover',race)
    validate('1' in race[0] and not race[1] and race[2], race)
    menu_action(page, SNOOKER)
    check_cam(page,'tactical')
    validate(page.is_enabled(SHOOT) and not page.is_visible('#placementHint'), 'round trip')
    save('switched_back', True)


def mute(page, out, save):
    low_power(page)
    page.tap(SHOOT)
    menu_action(page, '#btnSoundToggle')
    validate('volume-xmark' in page.get_attribute('#soundIcon', 'class'), 'mute indicator')
    menu_action(page, '#btnNewMatch')
    page.screenshot(path=out/'mute.png')
    graph = page.evaluate('soundAudit')
    save('first_graph', graph)
    validate(graph[0][0]=='connect' and graph[-1][:2]==['disconnect',graph[0][1]], graph)
    page.tap(SHOOT)
    validate(page.is_disabled(SHOOT), 'muted shot did not start')
    validate(page.evaluate('soundAudit')==graph, 'new sound while muted')
    save('muted_shot_no_new_voice',True)
    menu_action(page, '#btnNewMatch')
    menu_action(page, '#btnSoundToggle')
    validate('volume-high' in page.get_attribute('#soundIcon', 'class'), 'unmute indicator')
    validate(page.evaluate('soundAudit')==graph, 'old graph reconnected')
    page.tap(SHOOT)
    later = page.evaluate('soundAudit')[len(graph):]
    save('after_unmute',later)
    validate(later[0][0]=='connect' and later[0][1]!=graph[0][1]
             and any(a[0]=='voice' and a[2]=='running' for a in later), 'voice graph not renewed')


def run(args):
    out = args.out.resolve()
    out.mkdir()
    failures=[]
    result={}
    def save(name,value):
        print(name,value,flush=True)
        result[name]=value

    root=args.root.resolve()
    paths=preview(root)
    save('tested_commit',subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD']).decode().strip())
    save('web_hashes',{name:hashlib.sha256(paths[name]).hexdigest()
                       for name in ('app.js','index.html','styles.css')})
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium, headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        save('chromium',browser.version)
        context=browser.new_context(viewport={'width':667,'height':375}, device_scale_factor=1,
                                    is_mobile=True,has_touch=True,locale='zh-CN',service_workers='block')
        page=context.new_page()
        configure(page,paths,failures)
        if args.case=='mute':
            page.add_init_script(SOUND_EVENTS)
        try:
            open_game(page)
            {'baseline':baseline, 'six':six, 'mute':mute, 'edge':edge}[args.case](page,out,save)
            validate(not failures,failures)
            save('passed',True)
        except Exception:
            save('passed',False)
            page.screenshot(path=out/'failure.png',timeout=10000)
            raise
        finally:
            save('errors',failures)
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
            browser.close()


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case',choices=['baseline','six','mute','edge'])
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path,help='New results directory; must not exist')
    parser.add_argument('--chromium',help='Use an installed Chromium executable')
    run(parser.parse_args())
