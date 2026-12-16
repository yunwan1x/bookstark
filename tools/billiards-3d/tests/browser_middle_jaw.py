"""Actual Chromium: sweep visible middle-pocket jaw in both layouts.

Coordinates, simulation rates and speed are controlled fixtures, not a physical
calibration. The optional shot uses real touch on the canvas and strike button.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SHOOT, configure, menu_action, open_game, preview, validate

PROBE = b"""
window.jawProbe = (() => {
  const state=b=>({x:b.x,z:b.z,vx:b.vx,vz:b.vz,pocketed:b.pocketed});
  let live;
  function place(offset, half, side, cueShot=false, lead=0, parallel=false){
    setupRack();
    const cue=getCueBall();
    const object=game.balls.find(b=>game.mode==='eightball'?b.poolNum===1:b.id==='red-1');
    for(const b of game.balls){b.pocketed=true;b.mesh.visible=false;b.shadow.visible=false;}
    const R=game.ballR, face=game.tableH/2, gap=game.pocketR*1.08;
    const pos=[half*(gap-offset*R+lead*(.22-R)),side*(face-(parallel?.82*R:.22))];
    respotBall(cue,...(cueShot?pos:[-.65,0]));
    if(!cueShot)respotBall(object,...pos);
    return {b:cueShot?cue:object,face,R,gap};
  }
  function monitor(ball){
    const hits=[], pot=[], hit=sfx.cushionHit, drop=sfx.pocketDrop;
    sfx.cushionHit=function(strength){hits.push({strength,...state(ball)});return hit.call(this,strength);};
    sfx.pocketDrop=function(){pot.push(state(ball));return drop.call(this);};
    return {hits,pot,restore(){sfx.cushionHit=hit;sfx.pocketDrop=drop;}};
  }
  function hideBanner(){clearTimeout(bannerTimer);$('broadcastBanner').hidden=true;}
  function sample(offset,half,side,speed,rate,duration,keep=false,inwardX=0){
    const {b,face,R,gap}=place(offset,half,side,false,speed?inwardX/speed:0,!speed);
    const watch=monitor(b), priorStep=stepPhysics, priorAI=game.aiLevel, enabled=sfx.enabled;
    sfx.setEnabled(false);
    game.aiLevel='pvp';
    b.vx=b.wx=-inwardX*half;
    b.vz=b.wz=speed*side;
    const incoming=state(b);
    game.phase='moving';
    let firstAfter=null, simTime=0;
    try{
      for(let n=0;n<duration*rate&&!b.pocketed&&game.phase==='moving';n++){
        priorStep(1/rate);
        simTime=(n+1)/rate;
        if(watch.hits.length&&!firstAfter)firstAfter=state(b);
      }
      const result={offset,half,side,speed,rate,inwardX,face,R,gap,incoming,simTime,
           hits:watch.hits,pot:watch.pot,firstAfter,final:state(b)};
      if(keep){game.phase='aiming';hideBanner();renderPending=true;}
      return result;
    }finally{
      watch.restore();game.aiLevel=priorAI;sfx.setEnabled(enabled);
      if(!keep)setupRack();
    }
  }
  function prepareTouch(){
    const {b,face}=place(.35,1,1,true);
    hideBanner();updateScoreboardUI();
    const target=new THREE.Vector3(b.x,game.ballR,face-.03);
    const start=state(b), watch=monitor(b);
    live={b,watch,target,start,face,pointer:null};
    $('webglCanvas').addEventListener('pointerdown',e=>{live.pointer=[e.pointerType,e.isTrusted]},{once:true});
  }
  return {sample,prepareTouch,
    point(){const p=live.target.clone().project(camera);return {x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2};},
    touchState(){return {start:live.start,ball:state(live.b),pointer:live.pointer,angle:game.aimAngle,
      power:game.power,hits:live.watch.hits,pot:live.watch.pot,face:live.face,phase:game.phase};},
  };
})();
"""


def sample(page, *args):
    return page.evaluate('args=>window.jawProbe.sample(...args)', list(args))


def check_normal(row, outgoing=True):
    hit = row['hits'][0]
    # Unlike the engine, derive expected contact from the rendered front corner.
    nx = -row['offset'] * row['half']
    nz = -math.sqrt(1-row['offset']**2) * row['side']
    expected = (row['half']*row['gap']+nx*row['R'], row['side']*row['face']+nz*row['R'])
    gap = math.hypot(hit['x']-expected[0], hit['z']-expected[1])
    validate(gap<.0012 and abs(hit['strength']+hit['vz']*nz)<.004, row)
    if outgoing:
        reflected = row['firstAfter']
        given = (reflected['vx'], reflected['vz'])
        predicted = (1.8*hit['strength']*nx, hit['vz']+1.8*hit['strength']*nz)
        validate(math.dist(given,predicted)<.024, row)
        validate(math.hypot(*given) <= abs(hit['vz'])+.001,row)
    return gap


def assess(row, kind, require_jaw):
    if kind=='sideways-mouth':
        if require_jaw:
            hit=row['hits'][0]
            nx=-math.sqrt(1-.82**2)*row['half']
            contact_x=row['half']*row['gap']+row['R']*nx
            validate(not row['pot'] and abs(hit['x']-contact_x)<.00002
                     and abs(hit['z']*row['side']-(row['face']-.82*row['R']))<.00002
                     and abs(hit['vz'])<.00001 and row['firstAfter']['vz']*row['side']<-.5,row)
        return
    if kind in ('flat-oblique','fast-flat'):
        if require_jaw:
            hit=row['hits'][0]
            after=row['firstAfter']
            validate(not row['pot'] and abs(hit['z']*row['side']-(row['face']-row['R']))<.00001
                    and hit['x']*row['half']>=row['gap'] and abs(hit['strength']-abs(hit['vz']))<.00001
                    and abs(after['vx']-hit['vx'])<.025 and after['vz']*row['side']<-.4,row)
        return
    if kind in ('clean','fast-clean'):
        validate(not row['hits'] and len(row['pot'])==1,row)
    elif require_jaw:
        validate(bool(row['hits']),row)
        row['normal_position_error_m']=check_normal(row,outgoing=kind!='fast-graze')
        if kind in ('reject','fast-reject'):
            validate(not row['pot'] and row['firstAfter']['vz']*row['side']<-.19
                     and row['firstAfter']['vx']*row['half']<-.24,row)
        else:
            validate(len(row['pot'])==1,row)
    elif kind=='reject':
        # Equivalent C3 passes through a visibly intersecting jaw without feedback.
        validate(not row['hits'] and len(row['pot'])==1,row)
    if require_jaw and row['pot']:
        validate(row['pot'][0]['z']*row['side'] >= row['face']-1e-9,row)


def touch_shot(page,out,require_jaw):
    menu_action(page, '#aiDifficultySelect','pvp')
    page.evaluate('window.jawProbe.prepareTouch()')
    menu_action(page, '[data-cam="top"]')
    page.tap('#btnResetSpin')
    gauge=page.locator('#powerGaugeWrap').bounding_box()
    page.touchscreen.tap(gauge['x']+gauge['width']/2,gauge['y']+gauge['height']*.9)
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    point=page.evaluate('window.jawProbe.point()')
    page.touchscreen.tap(point['x'],point['y'])
    before=page.evaluate('window.jawProbe.touchState()')
    validate(before['pointer']==['touch',True] and abs(before['angle']-math.pi/2)<.03
             and 8<=before['power']<=13,before)
    page.screenshot(path=out/'touch-line.png')
    page.tap(SHOOT)
    page.wait_for_function('''()=>{const x=window.jawProbe.touchState();return x.hits.length||x.pot.length}''')
    after=page.evaluate('window.jawProbe.touchState()')
    events=page.evaluate('events')
    validate(['pointerdown','touch',True] in events and ['pointerup','touch',True] in events,events)
    if require_jaw:
        validate(bool(after['hits']) and not after['pot'] and after['ball']['vz']<0,after)
    else:
        validate(not after['hits'] and bool(after['pot']),after)
    return {'before':before,'first_contact':after,'events':events}


def run(args):
    out=args.out.resolve()
    out.mkdir()
    paths=preview(args.root.resolve())
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()}
    paths['app.js']+=PROBE
    errors=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium']=browser.version
        page=browser.new_context(viewport={'width':812,'height':375},has_touch=True,
                      is_mobile=True,locale='zh-CN',service_workers='block').new_page()
        configure(page,paths,errors)
        try:
            open_game(page)
            menu_action(page, '[data-cam="top"]')
            result['same_time_image']=sample(page,.35,1,1,.79,240,.40,True)
            page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
            page.screenshot(path=out/'jaw-after-400ms.png')
            for mode in ('snooker','eightball'):
                if mode=='eightball':
                    menu_action(page, MODE8)
                result[mode]=rows=[]
                cases=[('reject',.35,.79,240,1.2,0),('graze',.90,.79,240,1.2,0),
                       ('clean',1.04,.79,240,1.2,0),('fast-reject',.35,7.8,30,.12,0),
                       ('fast-graze',.97,7.8,30,.12,0),('fast-clean',1.06,7.8,30,.12,0),
                       ('flat-oblique',-.80,.8,240,.60,.5),('fast-flat',-.20,7.4,30,.12,3.7),
                       ('sideways-mouth',.82,0,45,.18,-2.2)]
                for half in (-1,1):
                    for side in (-1,1):
                        for name,offset,v,rate,duration,inward_x in cases:
                            row={'name':name,**sample(page,offset,half,side,v,rate,duration,False,inward_x)}
                            rows.append(row)
                            assess(row,name,args.require_jaw)
                print(mode,[(name,len([r for r in rows if r['name']==name and r['hits']]),
                                 len([r for r in rows if r['name']==name and r['pot']]))
                            for name,*_ in cases],flush=True)
            if args.live_input:
                result['touch']=touch_shot(page,out,args.require_jaw)
                print('trusted touch',result['touch']['first_contact'],flush=True)
            validate(not errors,errors)
            result['passed']=True
        finally:
            browser.close()
            result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--chromium',required=True)
    parser.add_argument('--require-jaw',action='store_true')
    parser.add_argument('--live-input',action='store_true')
    run(parser.parse_args())
