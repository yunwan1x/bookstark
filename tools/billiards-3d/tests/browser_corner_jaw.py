"""Actual Chromium probes around the four visible corner pockets.

The oracle measures the closest point on the rendered rubber boxes, not the
physics solver. Controlled placements and speeds are diagnostics; the optional
shot separately uses the canvas and strike button via real browser touch.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import MODE8, SHOOT, configure, menu_action, open_game, preview, validate

PROBE = b"""
window.cornerProbe = (()=>{
  const state=b=>({x:b.x,z:b.z,vx:b.vx,vz:b.vz,pocketed:b.pocketed});
  let live;
  function set(xR,zR,sx,sz,cueShot=false){
    setupRack();
    const r=game.ballR, X=game.tableW/2,Z=game.tableH/2;
    const pos=[sx*(X+xR*r),sz*(Z+zR*r)];
    const cue=getCueBall(), obj=game.balls.find(b=>game.mode==='eightball'?b.poolNum===1:b.id==='red-1');
    for(const b of game.balls){b.pocketed=true;b.mesh.visible=false;b.shadow.visible=false;}
    respotBall(cue,...(cueShot?pos:[-.24,0]));
    if(!cueShot)respotBall(obj,...pos);
    const boxes=tableGroup.children.filter(m=> m.geometry?.type==='BoxGeometry' &&
      Math.abs(m.geometry.parameters.height-1.35*r)<1e-9 && m.position.x*sx>0 &&
      (m.position.z===0 || m.position.z*sz>0)).map(m=>{
      const {width,depth}=m.geometry.parameters;
      return [m.position.x-width/2,m.position.x+width/2,m.position.z-depth/2,m.position.z+depth/2];
    });
    if(boxes.length!==2)throw Error('did not resolve the two rendered cushions');
    return {b:cueShot?cue:obj,r,X,Z,boxes};
  }
  function observe(b){
    const hit=sfx.cushionHit, drop=sfx.pocketDrop, events=[];
    sfx.cushionHit=function(strength){events.push({kind:'cushion',strength,...state(b)});return hit.call(this,strength);};
    sfx.pocketDrop=function(){events.push({kind:'pocket',...state(b)});return drop.call(this);};
    return {events,reset(){sfx.cushionHit=hit;sfx.pocketDrop=drop;}};
  }
  function sample(xR,zR,heading,speed,sx,sz,dt=.004166666666666667,still=false){
    // Offset pair is measured from the visible long jaw in ball radii.
    if(xR===null)xR=-(1.18*game.pocketR/game.ballR-.80);
    if(zR===null)zR=-(1+.1944/game.ballR);
    const {b,...geom}=set(xR,zR,sx,sz);
    const audit=observe(b), enabled=sfx.enabled, priorAI=game.aiLevel;
    b.vx=b.wx=Math.cos(heading*Math.PI/180)*speed*sx;
    b.vz=b.wz=Math.sin(heading*Math.PI/180)*speed*sz;
    const incoming=state(b);
    game.aiLevel='pvp';sfx.setEnabled(false);game.phase='moving';
    let after=null;
    try {
      for(let n=0;n<.43/dt&&!b.pocketed&&game.phase==='moving';n++){
        stepPhysics(dt);
        if(audit.events.length&&!after)after=state(b);
        if(audit.events.length)break;
      }
      if(still){game.phase='aiming';clearTimeout(bannerTimer);$('broadcastBanner').hidden=true;renderPending=true;}
      return {incoming,after,events:audit.events,final:state(b),...geom};
    }finally{audit.reset();sfx.setEnabled(enabled);game.aiLevel=priorAI;if(!still)setupRack();}
  }
  function prepare(){
    const r=game.ballR,gap=1.18*game.pocketR;
    const {b,X,Z}=set(-(gap/r-.80),-(1+.1944/r),1,1,true);
    const watch=observe(b), target=new THREE.Vector3(b.x,r,Z-.055);
    live={b,watch,target,pointer:null};
    $('webglCanvas').addEventListener('pointerdown',e=>{live.pointer=[e.pointerType,e.isTrusted];},{once:true});
    clearTimeout(bannerTimer);$('broadcastBanner').hidden=true;updateScoreboardUI();
  }
  return {sample,prepare,point(){const v=live.target.clone().project(camera);
    return {x:(1+v.x)*innerWidth/2,y:(1-v.y)*innerHeight/2};},
    touch(){return {events:live.watch.events,ball:state(live.b),angle:game.aimAngle,power:game.power,pointer:live.pointer};}};
})();
"""

CASES = [
    ('overlap-long', None, None, 90, .81, 'cushion'),
    ('hard-long', -2.35, -1.30, 58, 2.6, 'cushion'),
    ('hard-short', -1.30, -2.35, 32, 2.6, 'cushion'),
    ('sideways-long', -.90, -1.35, 139, 2.2, 'cushion'),
    ('sideways-short', -1.35, -.90, -49, 2.2, 'cushion'),
    ('flat-long', -3.60, -1.60, 71, 2.1, 'cushion'),
    ('flat-short', -1.60, -3.60, 19, 2.1, 'cushion'),
    ('clean', -2, -2, 45, .85, 'pocket'),
    ('clean-fast', -2.5, -2.5, 45, 7.8, 'pocket'),
]


def sample(page, *arg):
    return page.evaluate('arg=>window.cornerProbe.sample(...arg)', list(arg))


def relative(box, x, z):
    x0,x1,z0,z1=box
    return x-min(x1,max(x0,x)), z-min(z1,max(z0,z))


def assess(row, expected, strict):
    event = row['events'][0]
    if not strict:
        if row['name']=='overlap-long':
            validate(event['kind']=='pocket',row)
        return
    validate(event['kind']==expected,row)
    if expected=='pocket':
        validate(max(abs(event['x'])-row['X'],abs(event['z'])-row['Z'])>=-1e-8,row)
        return
    delta=min((relative(b,event['x'],event['z']) for b in row['boxes']),key=lambda d:math.hypot(*d))
    dist=math.hypot(*delta)
    validate(abs(dist-row['r'])<.00025,row)
    nx,nz=(d/dist for d in delta)
    incident=event['vx']*nx+event['vz']*nz
    validate(incident<-.02 and abs(event['strength']+incident)<.006,row)
    if row['dt']<.01 and not row['after']['pocketed'] and len(row['events'])==1:
        post=row['after']
        predicted=[event['vx']-1.8*incident*nx,event['vz']-1.8*incident*nz]
        validate(math.dist((post['vx'],post['vz']),predicted)<.026,row)
    row['contact_distance_error_m']=abs(dist-row['r'])


def live_shot(page,out,strict):
    menu_action(page, '#aiDifficultySelect','pvp')
    page.evaluate('window.cornerProbe.prepare()')
    menu_action(page, '[data-cam="top"]')
    page.tap('#btnResetSpin')
    gauge=page.locator('#powerGaugeWrap').bounding_box()
    page.touchscreen.tap(gauge['x']+gauge['width']/2,gauge['y']+.9*gauge['height'])
    page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    p=page.evaluate('window.cornerProbe.point()')
    page.touchscreen.tap(p['x'],p['y'])
    before=page.evaluate('window.cornerProbe.touch()')
    validate(before['pointer']==['touch',True] and abs(before['angle']-math.pi/2)<.026 and 8<=before['power']<=13,before)
    page.screenshot(path=out/'corner-touch-aim.png')
    page.tap(SHOOT)
    page.wait_for_function('window.cornerProbe.touch().events.length>0')
    now=page.evaluate('window.cornerProbe.touch()')
    pointer_events=page.evaluate('events')
    validate(now['events'][0]['kind']==('cushion' if strict else 'pocket'),now)
    validate(['pointerdown','touch',True] in pointer_events and ['pointerup','touch',True] in pointer_events,pointer_events)
    return {'aim':before,'first':now,'pointer_events':pointer_events}


def run(args):
    out=args.out.resolve(); out.mkdir()
    paths=preview(args.root.resolve())
    result={'app_sha256':hashlib.sha256(paths['app.js']).hexdigest()}
    errors=[]; paths['app.js']+=PROBE
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        result['chromium']=browser.version
        page=browser.new_context(viewport={'width':812,'height':375},has_touch=True,is_mobile=True,
                                 locale='zh-CN',service_workers='block').new_page()
        configure(page,paths,errors)
        try:
            open_game(page)
            if args.jaw_image:
                menu_action(page, '[data-cam="top"]')
                row=sample(page,-2.35,-1.30,58,2.6,1,1,1/240,True)
                result['frozen_first_event']=row
                validate(row['events'][0]['kind']==('cushion' if args.require_corner else 'pocket'),row)
                page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
                page.screenshot(path=out/'corner-first-event.png')
                if args.image_only:
                    validate(not errors,errors)
                    result['passed']=True
                    return
            for mode in ('snooker','eightball'):
                if mode=='eightball': menu_action(page, MODE8)
                rows=[]; result[mode]=rows
                for name,x,z,angle,speed,expected in CASES:
                    for sx,sz in ((1,1),(-1,1),(1,-1),(-1,-1)):
                        dt=.033 if name=='clean-fast' else 1/240
                        row={'name':name,'sign':[sx,sz],'dt':dt,**sample(page,x,z,angle,speed,sx,sz,dt)}
                        rows.append(row)
                        assess(row,expected,args.require_corner)
                print(mode,[(name,[v['events'][0]['kind'] for v in rows if v['name']==name]) for name,*_ in CASES],flush=True)
            if args.live_input:
                result['live']=live_shot(page,out,args.require_corner)
                print('trusted touch',result['live']['first'],flush=True)
            validate(not errors,errors)
            result['passed']=True
        finally:
            browser.close()
            result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path); p.add_argument('out',type=Path)
    p.add_argument('--chromium',required=True)
    p.add_argument('--live-input',action='store_true'); p.add_argument('--require-corner',action='store_true')
    p.add_argument('--jaw-image',action='store_true'); p.add_argument('--image-only',action='store_true')
    args=p.parse_args()
    if args.image_only: args.jaw_image=True
    run(args)
