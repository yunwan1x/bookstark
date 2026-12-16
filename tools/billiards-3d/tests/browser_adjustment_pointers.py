"""Real Chromium touch ownership probe on exact unpacked Bookstark source."""
import argparse
import hashlib
import json
import math
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import SHOOT, URL, configure, open_game, preview, validate

PROBE=b"""
window.pointerShotLog=[];
const pointerAuditCueHit=sfx.cueHit;
sfx.cueHit=function(n){pointerShotLog.push({n,power:game.power,spin:[game.spinX,game.spinY]});return pointerAuditCueHit.call(this,n);};
window.pointerSelected=()=>({power:game.power,spin:[game.spinX,game.spinY],mode:game.mode,phase:game.phase,shots:[...pointerShotLog]});
"""
TRACE="""
window.pointerAudit=[];
for(const name of ['pointerdown','pointermove','pointerup','pointercancel','blur','resize']){
  window.addEventListener(name,e=>{
    pointerAudit.push({type:name,id:e.pointerId??null,t:e.pointerType??null,p:e.isPrimary??null,
      b:e.button??null,buttons:e.buttons??null,tr:e.isTrusted,x:e.clientX??null,y:e.clientY??null,target:(e.target?.id||e.target?.tagName||'window')});
  },true);
}
"""


def state(page):
    return page.evaluate('window.pointerSelected()')


def x_y(rect, fx=.5, fy=.5):
    return rect['x']+rect['width']*fx,rect['y']+rect['height']*fy


def inject(client, kind, *points):
    client.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[dict(id=i,x=x,y=y) for i,x,y in points]})


def around(n,m,slack=1):
    validate(abs(n-m)<=slack,(n,m))


def multi_touch(page, result, out, owned):
    g=page.locator('#powerGaugeWrap').bounding_box()
    sp=page.locator('#cueBallPad').bounding_box()
    gx,gy=x_y(g,.5,.8); gx2,gy2=x_y(g,.5,.69); px,py=x_y(sp)
    py2=min(page.viewport_size['height']-6,max(py+10,g['y']+g['height']+.02))
    c=page.context.new_cdp_session(page)
    seq=[]
    inject(c,'touchStart',(11,gx,gy),(17,px,py));seq.append(state(page))
    inject(c,'touchMove',(11,gx,gy),(17,px+7,py2));seq.append(state(page))
    page.screenshot(path=out/'same-time.png')
    inject(c,'touchMove',(11,gx,gy));seq.append(state(page))  # id17 alone releases
    inject(c,'touchMove',(11,gx2,gy2));seq.append(state(page))
    inject(c,'touchEnd');result['power']=seq
    around(seq[0]['power'],20)
    validate(abs(seq[1]['spin'][1])>.17,seq)
    if owned:
        around(seq[1]['power'],20);around(seq[2]['power'],20);around(seq[3]['power'],31)
    else:
        validate(seq[1]['power']<seq[0]['power']-8,seq)
        validate(seq[3]['power']==seq[2]['power'],seq)
    print('simultaneous',seq,flush=True)
    angles=[]
    hit=page.locator('#webglCanvas').bounding_box()
    cx,cy=x_y(hit,.52,.57)
    inject(c,'touchStart',(31,px,py),(37,cx,cy));angles.append(state(page))
    inject(c,'touchMove',(31,px,py),(37,cx+25,cy+14));angles.append(state(page))
    inject(c,'touchMove',(31,px,py));angles.append(state(page))
    inject(c,'touchMove',(31,px+sp['width']*.17,py-sp['height']*.12));angles.append(state(page))
    inject(c,'touchEnd');result['spin']=angles
    validate(math.hypot(*angles[0]['spin'])<.07,angles)
    if owned:
        validate(math.hypot(*angles[1]['spin'])<.07 and math.hypot(*angles[2]['spin'])<.07,angles)
        validate(.22<angles[3]['spin'][0]<.45 and .14<angles[3]['spin'][1]<.35,angles)
    else:
        validate(math.hypot(*angles[1]['spin'])>.65 and angles[3]['spin']==angles[2]['spin'],angles)
    print('unrelated',angles,flush=True)
    events=page.evaluate('window.pointerAudit')
    result['events']=events
    starts=[e for e in events if e['type']=='pointerdown' and e['t']=='touch']
    validate(len(starts)==4 and [e['p'] for e in starts]==[True,False,True,False] and all(e['tr'] for e in starts),events)
    for pair in (starts[:2],starts[2:]):
        first,other=pair
        otherup=next(i for i,e in enumerate(events) if i>events.index(other) and e['type']=='pointerup' and e['id']==other['id'])
        validate(any(e['id']==first['id'] and e['type']=='pointermove' and e['tr'] for e in events[otherup+1:]), events)
    validate(not state(page)['shots'] and state(page)['phase']=='aiming',state(page))
    c.detach()



def life(page, result):
    c=page.context.new_cdp_session(page)
    g=page.locator('#powerGaugeWrap').bounding_box()
    px,py=x_y(g,.5,.44)
    inject(c,'touchStart',(41,px,py))
    cancel_pre=state(page)
    inject(c,'touchCancel')
    page.wait_for_function("pointerAudit.some(e=>e.type==='pointercancel' && e.t==='touch' && e.tr)")
    inject(c,'touchStart',(42,410,200))
    inject(c,'touchMove',(42,454,217))
    inject(c,'touchEnd')
    validate(state(page)['power']==cancel_pre['power'],state(page))

    px,py=x_y(g,.5,.32)
    n=page.evaluate("pointerAudit.filter(e=>e.type==='resize').length")
    inject(c,'touchStart',(51,px,py))
    resize_pre=state(page)
    page.set_viewport_size({'width':846,'height':393})
    page.wait_for_function("n=>pointerAudit.filter(e=>e.type==='resize' && e.tr).length>n",arg=n)
    after_g=page.locator('#powerGaugeWrap').bounding_box()
    x,y=x_y(after_g,.5,.70)
    inject(c,'touchMove',(51,x,y))
    resized=state(page)
    inject(c,'touchEnd')
    validate(resized['power']==resize_pre['power'],[resize_pre,resized])
    result['cancellation']={'cancelled':cancel_pre,'beforeResize':resize_pre,'afterResize':resized}

    x,y=x_y(after_g,.5,.72)
    fire=x_y(page.locator(SHOOT).bounding_box())
    inject(c,'touchStart',(61,x,y),(67,*fire))
    inject(c,'touchMove',(61,x,y))
    inject(c,'touchEnd')
    control=state(page)
    validate(not control['shots'] and control['phase']=='aiming',control)
    around(control['power'],28)
    page.tap(SHOOT)
    page.wait_for_function('window.pointerSelected().shots.length===1')
    launch=state(page)
    validate(launch['shots'][0]['power']==control['power']
             and launch['shots'][0]['spin']==control['spin'],[control,launch])
    result['shot']={'before':control,'actual':launch}
    result['events']=page.evaluate('window.pointerAudit')
    shot_touches=[e for e in result['events'] if e['type']=='pointerdown' and e['target']=='btnShootNow']
    validate([e['p'] for e in shot_touches]==[False,True] and all(e['tr'] for e in shot_touches),shot_touches)
    c.detach()


def desktop_context(browser,paths,errors):
    ctx=browser.new_context(viewport={'width':1030,'height':680},locale='zh-CN',service_workers='block')
    page=ctx.new_page();configure(page,paths,errors);page.add_init_script(TRACE)
    page.goto(URL+'index.html')
    page.wait_for_function("document.querySelector('#snkOpponentName').textContent.includes('若岚')")
    validate(page.evaluate("!!document.querySelector('canvas').getContext('webgl2')"),'desktop no WebGL2')
    g=page.locator('#powerGaugeWrap').bounding_box()
    initial=state(page)
    page.mouse.click(*x_y(g,.5,.15),button='right')
    no_right=state(page);validate(no_right['power']==initial['power'],no_right)
    page.keyboard.press('Escape')
    page.mouse.move(*x_y(g,.5,.35));page.mouse.down()
    pressed=state(page);around(pressed['power'],65)
    page.mouse.move(*x_y(g,.5,.62))
    dragged=state(page);around(dragged['power'],38)

    # Headless tab activation does not reliably produce a native Window blur.
    # Inject that control event explicitly; the adjacent mouse events are trusted.
    page.evaluate("window.dispatchEvent(new FocusEvent('blur'))")
    page.mouse.move(*x_y(g,.5,.22));page.mouse.up()
    after_blur=state(page);validate(after_blur['power']==dragged['power'],[after_blur,dragged])
    page.mouse.click(*x_y(g,.5,.57))
    rearmed=state(page);around(rearmed['power'],43)
    page.mouse.move(*x_y(g,.5,.45));page.mouse.down(button='left')
    page.mouse.down(button='right')
    page.mouse.move(*x_y(g,.5,.54))
    chord=state(page);around(chord['power'],46)
    page.mouse.up(button='left')
    page.mouse.move(*x_y(g,.5,.24))
    right_only=state(page);validate(right_only['power']==chord['power'],[chord,right_only])
    page.mouse.up(button='right')
    traces=page.evaluate('window.pointerAudit');ctx.close()
    validate(any(e['type']=='blur' and e['target']=='window' and not e['tr'] for e in traces),traces)
    validate(all(any(e['type']=='pointermove' and e['t']=='mouse' and e['tr'] and e['buttons']==m
                     for e in traces) for m in (1,2,3)),traces)
    return {'initial':initial,'rightClick':no_right,'leftDown':pressed,'leftDrag':dragged,
            'blur':after_blur,'blurDelivery':'scripted Window FocusEvent, not trusted OS blur',
            'newClick':rearmed,'chord':chord,'rightAfterLeftRelease':right_only,'events':traces}


def run(args):
    root=args.root.resolve();out=args.out.resolve();out.mkdir()
    paths=preview(root)
    if args.reference_app:
        if len(args.reference_app)!=40 or any(c not in 'abcdef0123456789' for c in args.reference_app):
            raise ValueError('an exact immutable local SHA is required')
        d=subprocess.check_output(['git','-C',str(root),'diff','--name-only',args.reference_app,
                                   '--','tools/billiards-3d/web'],text=True).splitlines()
        validate(set(d)<={'tools/billiards-3d/web/app.js'},d)
        paths['app.js']=subprocess.check_output(['git','-C',str(root),'show',
                                                args.reference_app+':tools/billiards-3d/web/app.js'])
    errors=[];result=dict(app_sha256=hashlib.sha256(paths['app.js']).hexdigest())
    paths['app.js']+=PROBE
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=args.chromium,headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader',
                  '--enable-features=SyntheticPointerActions'])
        ctx=b.new_context(viewport={'width':812,'height':375},has_touch=True,is_mobile=True,
                          locale='zh-CN',service_workers='block')
        page=ctx.new_page()
        result['chromium']=b.version
        configure(page,paths,errors);page.add_init_script(TRACE)
        try:
            open_game(page)
            multi_touch(page,result,out,args.require_ownership)
            if args.require_ownership:
                life(page,result)
                ctx.close()
                result['desktop']=desktop_context(b,paths,errors)
            validate(not errors,errors);result['passed']=True
        finally:
            if not page.is_closed():
                result['events']=page.evaluate('window.pointerAudit ?? []')
            b.close();result['errors']=errors
            (out/'result.json').write_text(json.dumps(result,indent=2)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--chromium',required=True);p.add_argument('--reference-app')
    p.add_argument('--require-ownership',action='store_true')
    run(p.parse_args())
