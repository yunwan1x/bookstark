"""Exercise a held key across a real in-browser pool turn handoff."""
import argparse
import hashlib
import json
import math
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SHOOT, SNOOKER, URL, configure, preview, validate

PROBE = b"""
window.keyTurnProbe={
  prepare(place=false){
    setupRack();
    game.aiLevel='pvp';game.turn=1;
    setCameraMode('tactical');startTurn(place);
    canvas.focus({preventScroll:true});
  },
  armDeadline(){game.shotDeadline=performance.now()+120;},
  viewSettled:()=>camera.position.distanceToSquared(camDesired)<.0025,
  board(){
    const c=getCueBall();
    return {turn:game.turn,phase:game.phase,mode:game.mode,cam:game.camMode,cue:[c.x,c.z],
      angle:game.aimAngle,deadline:game.shotDeadline,hidden:$('broadcastBanner').hidden,
      banner:$('broadcastBanner').textContent,hint:!$('placementHint').hidden,disabled:$('btnShootNow').disabled};
  }
};
"""
TRACE = """
window.keyTurnEvents=[];
for (const type of ['keydown','keyup']) document.addEventListener(type,e=>{
  if (e.code.startsWith('Arrow') || e.code==='Enter') {
    keyTurnEvents.push({type,code:e.code,repeat:e.repeat,trusted:e.isTrusted,target:e.target.id});
  }
},true);
window.keyTurnActivations=[];
document.addEventListener('click',e=>{
  if(e.target.closest('#btnShootNow'))keyTurnActivations.push({detail:e.detail,trusted:e.isTrusted});
},true);
"""


def state(page):
    return page.evaluate('window.keyTurnProbe.board()')


def reset(page, place):
    page.evaluate('p=>window.keyTurnProbe.prepare(p)',place)
    page.evaluate('keyTurnEvents.length=0')
    return state(page)


def expire(page):
    page.evaluate('window.keyTurnProbe.armDeadline()')
    page.wait_for_function('window.keyTurnProbe.board().turn===2',timeout=8000)
    q=state(page)
    validate(q['phase']=='ball_in_hand' and '超时' in q['banner'] and not q['hidden'] and q['hint'] and q['disabled'],q)
    return q


def capture(page, path):
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    page.wait_for_function('window.keyTurnProbe.viewSettled()',timeout=12000)
    page.screenshot(path=path)


def relayed(page, key, out, guard):
    start=reset(page,key=='ArrowDown')
    page.keyboard.down(key)
    held=state(page)
    expired=expire(page)
    if key=='Enter':capture(page,out/'placement-awarded.png')
    page.keyboard.down(key)  # Playwright sends a genuine DOM keydown with repeat=true.
    leaked=state(page)
    if key=='Enter':capture(page,out/'after-held-enter.png')
    page.keyboard.up(key)
    if key=='Enter':
        validate(leaked['phase']==('ball_in_hand' if guard else 'aiming') and leaked['turn']==2,leaked)
        if guard:
            validate(leaked['hint'] and leaked['disabled'] and leaked['cam']=='top',leaked)
        else:
            validate(not leaked['hint'] and not leaked['disabled'] and leaked['cam']=='tactical',leaked)
    else:
        validate(leaked['phase']=='ball_in_hand' and leaked['turn']==2
                 and math.dist(leaked['cue'],[-.66,0 if guard else .045])<1e-6,leaked)
    # One fresh press starts a normal new input. Same-turn repeats are still wanted.
    if leaked['phase']=='ball_in_hand':
        page.keyboard.down('ArrowRight')
        single=state(page)
        page.keyboard.down('ArrowRight')
        repeat=state(page)
        page.keyboard.up('ArrowRight')
        validate(abs(single['cue'][0]+.615)<1e-6 and abs(repeat['cue'][0]+.57)<1e-6,[single,repeat])
        page.keyboard.press('Enter')
        fresh=state(page)
        validate(fresh['phase']=='aiming' and fresh['turn']==2 and fresh['cue']==repeat['cue'],fresh)
    else:
        single=repeat=fresh=None
    events=page.evaluate('window.keyTurnEvents')
    validate([(e['type'],e['code'],e['repeat'],e['trusted']) for e in events[:3]]
             ==[('keydown',key,False,True),('keydown',key,True,True),('keyup',key,False,True)],events)
    return dict(start=start,held=held,awarded=expired,repeat=leaked,singleFresh=single,
                regularRepeat=repeat,fresh=fresh,events=events)


def after_confirm(page, guard):
    reset(page,True)
    page.keyboard.down('ArrowRight')
    preview=state(page)
    page.keyboard.press('Enter')
    confirm=state(page)
    validate(confirm['phase']=='aiming' and confirm['cue']==preview['cue'],confirm)
    page.keyboard.down('ArrowRight')
    repeat=state(page)
    page.keyboard.up('ArrowRight')
    diff=repeat['angle']-confirm['angle']
    validate(abs(diff-(0 if guard else .018))<1e-6,[confirm,repeat])
    page.keyboard.press('ArrowRight')
    fresh=state(page)
    validate(abs(fresh['angle']-repeat['angle']-.018)<1e-6,[repeat,fresh])
    return dict(preview=preview,confirm=confirm,repeat=repeat,fresh=fresh,events=page.evaluate('window.keyTurnEvents'))


def after_game_switch(page, guard):
    reset(page,False)
    page.keyboard.down('ArrowRight')
    page.click(SNOOKER)
    new_game=state(page)
    validate(new_game['mode']=='snooker' and new_game['phase']=='aiming',new_game)
    page.keyboard.down('ArrowRight')
    held=state(page)
    page.keyboard.up('ArrowRight')
    validate(abs(held['angle']-new_game['angle']-(0 if guard else .018))<1e-6,[new_game,held])
    page.keyboard.press('ArrowRight')
    fresh=state(page)
    validate(abs(fresh['angle']-held['angle']-.018)<1e-6,[held,fresh])
    events=page.evaluate('window.keyTurnEvents')
    validate([e['repeat'] for e in events if e['type']=='keydown']==[False,True,False]
             and all(e['trusted'] for e in events),events)
    return dict(newGame=new_game,held=held,fresh=fresh,events=events)


def run(args):
    root=args.root.resolve();out=args.out.resolve();out.mkdir()
    paths=preview(root);errors=[]
    if args.reference_app:
        validate(len(args.reference_app)==40 and set(args.reference_app)<=set('abcdef0123456789'),'exact commit required')
        diff=subprocess.check_output(['git','-C',str(root),'diff','--name-only',args.reference_app,
                                     '--','tools/billiards-3d/web'],text=True).splitlines()
        validate(set(diff)<={'tools/billiards-3d/web/app.js'},diff)
        paths['app.js']=subprocess.check_output(['git','-C',str(root),'show',
                                  args.reference_app+':tools/billiards-3d/web/app.js'])
    result=dict(app_sha256=hashlib.sha256(paths['app.js']).hexdigest())
    paths['app.js']+=PROBE
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=args.chromium,headless=True,
              args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        page=browser.new_context(viewport={'width':1040,'height':660},locale='zh-CN',service_workers='block').new_page()
        result['chromium']=browser.version
        configure(page,paths,errors);page.add_init_script(TRACE)
        try:
            page.goto(URL+'index.html')
            page.wait_for_function("document.querySelector('#snkOpponentName').textContent.includes('若岚')")
            validate(page.evaluate("!!document.querySelector('canvas').getContext('webgl2')"),'no WebGL2')
            page.click(MODE8);page.select_option('#aiDifficultySelect','pvp')
            for key in ('Enter','ArrowDown'):
                result[key]=relayed(page,key,out,args.guard)
                print(key,result[key]['awarded']['phase'],result[key]['repeat']['phase'],
                      result[key]['repeat']['cue'],flush=True)
            result['confirmThenAim']=after_confirm(page,args.guard)
            result['modeSwitch']=after_game_switch(page,args.guard)
            page.locator(SHOOT).focus()
            page.keyboard.press('Enter')
            page.wait_for_function("window.keyTurnProbe.board().phase==='moving'",timeout=8000)
            clicks=page.evaluate('window.keyTurnActivations')
            validate(clicks==[{'detail':0,'trusted':True}],clicks)
            result['normalKeyboardShot']={'board':state(page),'clicks':clicks}
            validate(not errors,errors);result['passed']=True
        finally:
            result['lastTrace']=page.evaluate('window.keyTurnEvents ?? []')
            browser.close();result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--chromium',required=True);p.add_argument('--reference-app')
    p.add_argument('--guard',action='store_true')
    run(p.parse_args())
