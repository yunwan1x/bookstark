"""Reproduce a trapped keyboard ball-in-hand position via an actual pool foul."""
import argparse
import hashlib
import json
import math
import re
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SHOOT, SNOOKER, UNDO, URL, configure, menu_action, open_game, preview, validate
from browser_eightball_rail_foul import PROBE as RAIL_PROBE, spec

PROBE = b"""
window.keyboardPlacement=(()=>{
  function put(b,x,z){
    Object.assign(b,{x,z,pocketed:false,vx:0,vz:0,wx:0,wz:0,wy:0,swerveX:0,swerveZ:0});
    b.mesh.visible=b.shadow.visible=true;b.mesh.position.set(x,game.ballR,z);b.shadow.position.set(x,.001,z);
  }
  function trap(s){
    window.railFoulProbe.place(...s);
    put(game.balls.find(b=>b.poolNum===2),-.599,.061);
    put(game.balls.find(b=>b.poolNum===9),-.721,-.061);
    updateScoreboardUI();renderPending=true;
  }
  function control(which){
    setupRack();
    game.aiLevel='pvp';game.turn=1;game.isBreakShot=false;
    const cue=getCueBall();
    for(const b of game.balls){
      if(b===cue)continue;
      b.pocketed=true;b.mesh.visible=b.shadow.visible=false;
    }
    game.snkBlackDecider=(which==='d');
    setCameraMode('tactical');
    startTurn(true);
    if(which==='rail'){
      const x=game.tableW/2-game.ballR-.073;
      put(cue,x,0);put(game.balls.find(b=>b.poolNum===2),x+game.ballR*1.34,game.ballR*1.72);
    }else if(which==='d'){
      const bx=-game.tableW/2+game.tableW*.21;
      put(cue,bx-.045,0);put(game.balls.find(b=>b.id==='black'),bx+.025,0);
    }else if(which==='touch'){
      put(game.balls.find(b=>b.poolNum===2),-.599,.061);
    }
    renderPending=true;
  }
  function board(){
    const c=getCueBall();
    return {cue:[c.x,c.z],phase:game.phase,turn:game.turn,cam:game.camMode,
      disabled:$('btnShootNow').disabled,hint:!$('placementHint').hidden,
      banner:$('broadcastBanner').hidden?'':$('broadcastBanner').textContent,
      deadline:game.shotDeadline,
      objects:game.balls.filter(b=>b!==c&&!b.pocketed).map(b=>[b.id,b.x,b.z])};
  }
  function expireNextArrow(){
    window.addEventListener('keydown',()=>{game.shotDeadline=performance.now()-1;},{once:true,capture:true});
  }
  return {trap,control,board,expireNextArrow};
})();
"""

KEY_TRACE = """
window.placementKeys=[];window.placementClicks=[];
for(const kind of ['keydown','keyup']){
  document.addEventListener(kind,e=>{
    if(e.code.startsWith('Arrow')||e.code==='Enter')placementKeys.push([kind,e.code,e.isTrusted,e.repeat]);
  },true);
}
document.addEventListener('pointerdown',e=>{
  if(e.target.id==='webglCanvas')placementClicks.push([e.pointerType,e.isTrusted]);
},true);
"""


def board(page):
    return page.evaluate('window.keyboardPlacement.board()')


def same_point(point, expected, tol=1.e-6):
    validate(math.dist(point, expected) < tol, (point,expected))


def still_placing(b):
    validate(b['phase']=='ball_in_hand' and b['cam']=='top' and b['hint'] and b['disabled'], b)


def native_point(page, x, z, *, touch=False, move=False):
    p=page.evaluate('q=>window.railFoulProbe.project(...q)',[x,z])
    validate(page.evaluate('q=>document.elementFromPoint(q.x,q.y)?.id==="webglCanvas"',p),p)
    if touch:
        page.touchscreen.tap(p['x'],p['y'])
    elif move:
        page.mouse.move(p['x'],p['y'])
    else:
        page.mouse.click(p['x'],p['y'])


def settletop(page):
    page.wait_for_function('window.railFoulProbe.settled()',timeout=15000)


def desktop(page, out, require_escape):
    page.goto(URL+'index.html')
    page.wait_for_selector('#gameRoot[data-ready="true"]')
    validate(page.evaluate("matchMedia('(pointer:fine)').matches && !!document.querySelector('canvas').getContext('webgl2')"),
             'expected desktop pointer and WebGL2')
    menu_action(page, MODE8)
    menu_action(page, '#aiDifficultySelect','pvp')
    page.evaluate('s=>window.keyboardPlacement.trap(s)',spec('soft'))
    menu_action(page, '[data-cam="top"]'); settletop(page)
    page.click('#btnResetSpin')
    slider=page.locator('#powerGaugeWrap').bounding_box()
    page.mouse.click(slider['x']+slider['width']/2,slider['y']+slider['height']-1)
    validate(page.locator('#powerPctText').inner_text()=='5%','wrong power')
    native_point(page,.30,0,move=True)
    menu_action(page, '[data-cam="tactical"]');page.click(SHOOT)
    page.wait_for_function('window.keyboardPlacement.board().phase==="ball_in_hand"',timeout=55000)
    initial=board(page)
    still_placing(initial);same_point(initial['cue'],[-.66,0])
    validate(initial['turn']==2 and '首碰后未碰库' in initial['banner'],initial)
    settletop(page)
    page.screenshot(path=out/'trap-before-arrow.png')
    points=[]
    directions=('ArrowRight','ArrowLeft','ArrowUp','ArrowDown')
    changed_points=([-.525,0],[-.66,0],[-.66,-.135],[-.66,0])
    for i,(direction,want) in enumerate(zip(directions,changed_points,strict=True)):
        page.keyboard.press(direction)
        b=board(page);still_placing(b)
        same_point(b['cue'],want if require_escape else initial['cue'])
        validate(b['objects']==initial['objects'] and b['deadline']==initial['deadline'],b)
        points.append(b)
        if i==0:page.screenshot(path=out/'trap-after-arrow.png')
    native_point(page,-.599,.061)
    occupied=board(page);still_placing(occupied);same_point(occupied['cue'],initial['cue'])
    native_point(page,0,.606)
    pocket=board(page);still_placing(pocket);same_point(pocket['cue'],initial['cue'])
    if require_escape:
        page.keyboard.down('ArrowRight')
        page.keyboard.up('ArrowRight')
        same_point(board(page)['cue'],[-.525,0])
        page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
        same_point(board(page)['cue'],[-.525,0])  # Releasing a key does not jump again.
        page.keyboard.press('ArrowRight');same_point(board(page)['cue'],[-.480,0])
        page.keyboard.press('ArrowLeft');same_point(board(page)['cue'],[-.525,0])
    pre_enter=board(page);still_placing(pre_enter)
    page.keyboard.press('Enter')
    confirmed=board(page);same_point(confirmed['cue'],pre_enter['cue'])
    validate(confirmed['phase']=='aiming' and confirmed['cam']=='tactical' and confirmed['turn']==2,confirmed)
    menu_action(page, UNDO)
    undo=board(page)
    validate(undo['phase']=='aiming' and undo['turn']==1 and undo['cam']=='tactical',undo)
    same_point(undo['cue'],[0,0])
    keys=page.evaluate('window.placementKeys')
    validate(all(k[2] and not k[3] for k in keys) and any(k[:2]==['keydown','Enter'] for k in keys),keys)
    clicks=page.evaluate('window.placementClicks');validate(clicks==[['mouse',True]]*2,clicks)
    shoot=page.evaluate('events');validate(['pointerdown','mouse',True] in shoot and ['pointerup','mouse',True] in shoot,shoot)
    page.evaluate('window.keyboardPlacement.control("rail")')
    rail0=board(page);still_placing(rail0)
    page.keyboard.press('ArrowRight');rail1=board(page);same_point(rail1['cue'],rail0['cue'])
    page.keyboard.press('ArrowLeft');rail2=board(page);same_point(rail2['cue'],[rail1['cue'][0]-.045,0])
    page.evaluate('window.keyboardPlacement.expireNextArrow()')
    page.keyboard.press('ArrowLeft')
    timed=board(page);still_placing(timed)
    validate(timed['turn']==2 and timed['deadline']>rail2['deadline'] and '超时' in timed['banner'],timed)
    menu_action(page, SNOOKER)
    page.evaluate('window.keyboardPlacement.control("d")')
    d0=board(page);still_placing(d0)
    page.keyboard.press('ArrowRight');d1=board(page);same_point(d1['cue'],d0['cue'])
    page.keyboard.press('ArrowLeft');d2=board(page);same_point(d2['cue'],[d1['cue'][0]-.045,0])
    return dict(initial=initial,arrows=points,pocket=pocket,occupied=occupied,confirmed=confirmed,undo=undo,
                keys=keys,clicks=clicks,shoot=shoot,rail=[rail0,rail1,rail2],timed=timed,d=[d0,d1,d2])


def mobile(page):
    open_game(page);menu_action(page, MODE8);menu_action(page, '#aiDifficultySelect','pvp')
    page.evaluate('window.keyboardPlacement.control("touch")');settletop(page)
    start=board(page)
    native_point(page,-.599,.061,touch=True)
    occupied=board(page);still_placing(occupied);same_point(start['cue'],occupied['cue'])
    native_point(page,-.50,-.23,touch=True)
    placed=board(page);same_point(placed['cue'],[-.50,-.23],.018)
    validate(placed['phase']=='aiming' and placed['cam']=='tactical' and not placed['hint'],placed)
    taps=page.evaluate('window.placementClicks');validate(taps==[['touch',True]]*2,taps)
    return dict(occupied=occupied,placed=placed,taps=taps)


def run(args):
    root=args.root.resolve();out=args.out.resolve();out.mkdir()
    paths=preview(root)
    if args.reference_app:
        validate(re.fullmatch('[0-9a-f]{40}',args.reference_app),'exact local source commit required')
        diff=subprocess.check_output(['git','-C',str(root),'diff','--name-only',args.reference_app,
                                      '--','tools/billiards-3d/web'],text=True).splitlines()
        validate(set(diff)<={'tools/billiards-3d/web/app.js'},diff)
        paths['app.js']=subprocess.check_output(['git','-C',str(root),'show',
                                                args.reference_app+':tools/billiards-3d/web/app.js'])
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()};errors=[];paths['app.js']+=RAIL_PROBE+PROBE
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=args.chromium,headless=True,
             args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium']=browser.version
        try:
            ctx=browser.new_context(viewport={'width':1040,'height':660},locale='zh-CN',service_workers='block')
            page=ctx.new_page();configure(page,paths,errors);page.add_init_script(KEY_TRACE)
            result['desktop']=desktop(page,out,args.require_escape);ctx.close()
            print('Desktop keys, rail/D boundaries, deadline, undo pass',flush=True)
            ctx=browser.new_context(viewport={'width':812,'height':375},has_touch=True,is_mobile=True,
                                     locale='zh-CN',service_workers='block')
            page=ctx.new_page();configure(page,paths,errors);page.add_init_script(KEY_TRACE)
            result['touch']=mobile(page);ctx.close()
            print('Touch placements pass',flush=True)
            validate(not errors,errors);result['passed']=True
        finally:
            browser.close();result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path);p.add_argument('out',type=Path);p.add_argument('--chromium',required=True)
    p.add_argument('--reference-app');p.add_argument('--require-escape',action='store_true')
    run(p.parse_args())
