"""Local Chromium replay from a fresh --no-zip build. No old archive or remote URLs."""
import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import threading
import time
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

POSE = """get qaWalkPose(){return [pe,me,he,ge,Le()?.key];},
    get station(){"""
PROBE = r"""
let qaPaused=false,qaFrame;
const qaBehaviorOnly=window.__mzQaBehaviorOnly===true;
function qaBehaviorFrame(timestamp){
  // Private local browser harness only. Run the same native game callback,
  // but do not submit its WebGL draw while bootstrapping a behavior replay.
  const original=v7.render;
  try{v7.render=()=>{};q9(timestamp);}finally{v7.render=original;}
}
function qaSchedule(){if(!qaPaused)qaFrame=requestAnimationFrame(qaBehaviorOnly?qaBehaviorFrame:q9);}
window.qaCore={
  stop(){qaPaused=true;cancelAnimationFrame(qaFrame);},
  state(){
    return { x:o9,z:s9,key:w9,level:a9,station:E9?.station??null,
      hall:E9?.active?E9.qaWalkPose:null,ride:__mzLiftRide?.entry.key??null,
      action:H('ride').textContent,status:H('status').textContent,
      pill:H('metro-open').querySelector('span').textContent,
      route:H('walk-hud').hidden?null:H('walk-title').textContent,
      routeDistance:H('walk-distance').textContent,
      saved:JSON.parse(localStorage.getItem('mingzhu.v3.journal')||'{}').walks??[] };
  },
  step(seconds,draw=false){
    if(draw&&qaBehaviorOnly)throw Error('behavior-only replay does not provide rendered evidence');
    const original=v7.render;
    try{
      v7.render=()=>{};
      let left=seconds;
      do{
        const duration=Math.min(.05,left);left-=duration;
        if(left<1e-8&&draw)v7.render=original;
        q9(vxt+1000*duration);
      }while(left>1e-8);
    }finally{v7.render=original;}
    return this.state();
  },
  async followD1(){
    const {oufengApproach}=await import('./district.js');
    let metres=0,stuck=0;
    const labels=new Set();
    for(let i=0;i<3300;i++){
      const state=this.state(),{x,z}=state;
      if(state.saved.includes('d1-oufeng'))return {finish:state,metres,labels:[...labels]};
      if(!m9.has('KeyW')||d9||Math.abs(a9)>.65||E9?.active||v9?.active)throw Error('not walking the existing D1 ground route');
      const turn=oufengApproach(x,z);
      if(turn)labels.add(turn[2]);
      const [u,v]=turn??e9.oufengDTower;
      __mzCamYaw=__mzWalkYaw=Math.atan2(u-x,v-z);
      this.step(.075);
      const moved=Math.hypot(o9-x,s9-z);
      metres+=moved;
      stuck=moved<.015?stuck+1:0;
      if(stuck>=12)break;
    }
    throw Error('D1 walk did not reach the D tower: '+JSON.stringify(this.state()));
  },
  targets(){
    const curbSouth=r0(-202.62,10.2),curbNorth=r0(-203.32,-12.5);
    const diag=[];
    for(let i=0;i<=1.00001;i+=.05){
      const x=curbSouth[0]*(1-i)+curbNorth[0]*i,z=curbSouth[1]*(1-i)+curbNorth[1]*i;
      if(!__mzDoorClear(x,z,0))diag.push({frac:i,x,z});
    }
    return {south:e9.oufengWestLink,north:e9.oufengMallFront??null,curbNorth,curbSouth,invalid:diag};
  },
  walk(goal,tolerance){
    if(!m9.has('KeyW'))throw Error('not using actual keyboard intent');
    const trace=[];let traveled=0,stalls=0;
    for(let i=0;i<210;i++){
      const dist=Math.hypot(goal[0]-o9,goal[1]-s9);
      if(dist<tolerance)return {state:this.state(),trace,traveled,remaining:dist};
      const yaw=Math.atan2(goal[0]-o9,goal[1]-s9);
      // Aim the same camera direction as mouse drag; never change spawn, road
      // level, journey state or physics. KeyW drives existing movement.
      __mzWalkYaw=yaw;__mzCamYaw=yaw;
      const x=o9,z=s9;
      const next=this.step(.075);
      if(next.station||Math.abs(a9)>.65)throw Error('left ground sidewalk');
      const moved=Math.hypot(o9-x,s9-z);
      traveled+=moved;
      if(moved<.02&&++stalls>12)throw Error('physics stopped near '+JSON.stringify({x:o9,z:s9,goal}));
      if(moved>=.02)stalls=0;
      if(i%10===0)trace.push([o9,s9]);
    }
    throw Error('walking did not reach destination '+JSON.stringify(this.state()));
  },
};
"""


class Local(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/game.js':
            src = (Path(self.directory) / 'game.js').read_text()
            assert src.count('get station(){') == 1
            src = src.replace('get station(){', POSE, 1).replace('requestAnimationFrame(q9)','qaSchedule()')
            body = (src + '\n' + PROBE).encode()
            self.send_response(200)
            self.send_header('Content-Type','text/javascript; charset=utf-8')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif path == '/favicon.ico':
            self.send_response(204)
            self.end_headers()
        else:
            super().do_GET()


def step(p, dt=.10, draw=False):
    return p.evaluate('([dt,draw])=>qaCore.step(dt,draw)', [dt,draw])


def go(p, key):
    p.evaluate("""key => {
      const s = document.querySelector('#place');
      s.value = key;
      if(s.value!==key)throw Error('unknown scene '+key);
      document.querySelector('#go').click();
      document.activeElement.blur();
    }""",key)
    return step(p)


def move(p,key,dt):
    p.keyboard.down(key)
    try:
        return step(p,dt)
    finally:
        p.keyboard.up(key)


def pic(p,directory,name):
    info=step(p,.05,True)
    p.wait_for_timeout(180)
    p.screenshot(path=directory / (name+'.png'))
    return info


def hall(p,out,explicit=False,pics=True):
    p.evaluate("document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close())")
    go(p,'metro')
    p.keyboard.press('f')
    start=step(p)
    assert start['ride']=='metro' and not start['station']['viaLift'] and start['station']['exit']=='metro',start
    p.keyboard.press('f')
    assert 'D1 口' in step(p)['pill']
    turn=math.pi/(2*1.9)
    move(p,'d',turn)
    move(p,'w',5.65/3.7)
    move(p,'a',turn)
    move(p,'w',49/3.7)
    mid=move(p,'w',9.4/3.7)
    assert 'B 口' in mid['pill'],mid
    if pics and not explicit:
        pic(p,out,'line7-B-stair')
    approach=move(p,'w',11.4/3.7)
    assert approach['hall'][4]=='metroB' and 'B 口' in approach['pill'],approach
    assert '从 B 口出站' in approach['action'],approach
    if pics and not explicit:
        pic(p,out,'line7-B-approach')
    p.keyboard.press('n')
    assert p.locator('#metro-board').evaluate('(el)=>el.open')
    guide=p.locator('#metro-exit-info').inner_text()
    assert '已走到 B 口通道' in guide,guide
    assert p.locator('#metro-exits [data-exit=metroB]').get_attribute('aria-pressed')=='true'
    assert p.locator('#metro-exits [data-exit=metro]:not([data-direct=true])').get_attribute('aria-pressed')=='false'
    if pics and not explicit:
        p.screenshot(path=out/'line7-B-guide.png')
    if explicit:
        p.locator('#metro-exits [data-exit=metroC]:not([data-direct=true])').click(timeout=12000)
        chosen=step(p)
        assert chosen['station']['exit']=='metroC' and 'C 口' in chosen['pill'],chosen
    else:
        p.keyboard.press('Escape')
    p.keyboard.press('f')
    chosen=step(p)
    want='metroC' if explicit else 'metroB'
    assert chosen['ride']==want,chosen
    p.keyboard.press('f')
    landing=step(p)
    assert landing['key']==want and not landing['station'],landing
    if pics and not explicit:
        pic(p,out,'line7-B-ground')
    return {'approach':approach,'guide':guide,'landing':landing}


def ground(p,out,pics=True):
    p.evaluate("document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close())")
    start=go(p,'oufengWestLink')
    targets=p.evaluate('qaCore.targets()')
    print('Ground targets:',targets,flush=True)
    assert targets['north'] is not None,targets
    p.evaluate("document.querySelector('#journalBtn').click()")
    p.locator('#journal-tabs [data-tab=walks]').click(timeout=12000)
    p.locator('.journal-card').filter(has_text='从欧风街西口走到正大南侧').get_by_role('button',name='开始步行').click(timeout=12000)
    in_progress=step(p,.4)
    assert '沿斑马线过街' in (in_progress['route'] or ''),in_progress
    if pics:
        pic(p,out,'oufeng-to-zhengda-crossing')
    p.keyboard.down('w')
    try:
        trace=p.evaluate('destination=>qaCore.walk(destination,.8)',targets['north'])
    finally:
        p.keyboard.up('w')
    finish=step(p,.5)
    assert 'oufeng-zhengda-crossing' in finish['saved'],finish
    assert trace['traveled']>18 and trace['remaining']<1,trace
    if pics:
        pic(p,out,'zhengda-south-forecourt')
    return {'targets':targets,'start':start,'walk':trace,'finish':finish}


def d1_handoff(p,out,pics):
    start=go(p,'mingzhuD1Guide')
    assert start['key']=='mingzhuD1Guide' and not start['station'] and not start['saved'],start
    p.evaluate("document.querySelector('#journalBtn').click()")
    p.locator('#journal-tabs [data-tab=walks]').click(timeout=12000)
    p.locator('.journal-card').filter(has_text='从 D1 走到欧风街').get_by_role('button',name='开始步行').click(timeout=12000)
    initial=step(p,.3)
    assert initial['route']=='沿站口向西' and initial['routeDistance']=='下一提示点 6 m',initial
    distance_box=p.locator('#walk-distance').evaluate("""node=>{
      const rect=node.getBoundingClientRect(),r=document.createRange();
      r.selectNodeContents(node);
      const text=Array.from(r.getClientRects());
      return {viewport:[innerWidth,innerHeight],inView:rect.width>0&&rect.height>0&&
        rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight,
        textFits:text.length>0&&text.every(t=>t.left>=rect.left-.5&&t.right<=rect.right+.5)};
    }""")
    assert distance_box['inView'] and distance_box['textFits'],distance_box
    if pics:
        pic(p,out,'d1-waypoint-distance')
    p.keyboard.down('w')
    try:
        walked=p.evaluate('qaCore.followD1()')
    finally:
        p.keyboard.up('w')
    finish=walked['finish']
    assert 420<walked['metres']<440 and finish['saved']==['d1-oufeng'] and not finish['route'],walked
    assert '观察来车，过北海路' in walked['labels'] and finish['key']==start['key'],walked
    toast=p.locator('#game-toast')
    message=toast.inner_text()
    assert '步行完成' in message and '欧风北街西口等候区' in message and '从手记开启「欧风街西口走到正大一号门」' in message,message
    # A resize during the temporary toast can clear the frozen QA canvas.
    # Test the narrow layout from a separate, fixed-width start.
    p.wait_for_timeout(270)
    box=toast.evaluate("""node=>{
      const box=node.getBoundingClientRect(),r=document.createRange();
      r.selectNodeContents(node);
      const text=Array.from(r.getClientRects());
      return {viewport:[innerWidth,innerHeight],visible:!node.hidden&&box.width>0&&box.height>0,
        box:[box.left,box.top,box.right,box.bottom],opacity:getComputedStyle(node).opacity,
        textFits:box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight&&
          text.length>0&&text.every(rect=>rect.left>=box.left-.5&&rect.right<=box.right+.5)};
    }""")
    assert box['visible'] and box['textFits'] and toast.inner_text()==message,box
    if pics:
        pic(p,out,'d1-to-euro-handoff')
    return {'start':start,'initial':initial,'distanceBox':distance_box,'walk':walked,'handoff':message,'toastBox':box}


def run(root,out,browser,pics,d1_only=False,d1_width=1024,behavior_only=False):
    pics=pics and not behavior_only
    out.mkdir()
    handler=functools.partial(Local,directory=str(root.resolve()))
    srv=ThreadingHTTPServer(('127.0.0.1',0),handler)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{srv.server_port}'
    errors=[]
    try:
        with sync_playwright() as pw:
            chromium=pw.chromium.launch(executable_path=browser,headless=True,args=[
              '--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-accelerated-2d-canvas'])
            try:
                view={'width':390,'height':844} if d1_only and d1_width==390 else {'width':1024,'height':640}
                p=chromium.new_page(viewport=view,service_workers='block')
                p.set_default_timeout(80000)
                p.on('pageerror',lambda error:errors.append(str(error)))
                p.route('**/*',lambda route:route.continue_() if route.request.url.startswith((base+'/','blob:','data:')) else route.abort())
                p.add_init_script("localStorage.setItem('mz-render-economy','1')")
                if behavior_only:
                    p.add_init_script("window.__mzQaBehaviorOnly=true")
                start=time.monotonic()
                p.goto(base+'/',wait_until='domcontentloaded')
                p.wait_for_selector('#loading-screen.done',state='attached',timeout=160000)
                p.evaluate('qaCore.stop()')
                res={'browser':chromium.version,'errors':errors,
                     'mode':'behavior-only' if behavior_only else 'normal',
                     'visualEvidence':pics,'startupWallSeconds':round(time.monotonic()-start,3),
                     'replayClock':'existing fixed game steps (not native FPS)'}
                actions=(('D1',lambda:d1_handoff(p,out,pics)),) if d1_only else (
                    ('B',lambda:hall(p,out,pics=pics)),
                    ('C',lambda:hall(p,out,explicit=True,pics=pics)),
                    ('ground',lambda:ground(p,out,pics=pics)),
                )
                for name,fn in actions:
                    try:
                        res[name]=fn()
                        print(name,'PASS',flush=True)
                    except Exception as e:
                        res[name]={'error':str(e),'state':p.evaluate('qaCore.state()')}
                        print(name,'FAIL',res[name],flush=True)
                        if pics:
                            p.screenshot(path=out/('diagnostic-'+name+'.png'))
                with (out/'route-check.json').open('x',encoding='utf8') as f:
                    json.dump(res,f,ensure_ascii=False,indent=2)
                return int(bool(errors or any('error' in res[k] for k,_ in actions)))
            finally:
                chromium.close()
    finally:
        srv.shutdown()
        srv.server_close()


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('release',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('--browser')
    cli.add_argument('--no-screenshots',action='store_true')
    cli.add_argument('--behavior-only',action='store_true',
        help='local behavior QA only: skip WebGL draws during startup and omit screenshots; not visual, loading or FPS evidence')
    cli.add_argument('--d1-handoff',action='store_true',help='verify the existing D1 walk and its optional west-curb handoff')
    cli.add_argument('--d1-width',type=int,choices=(390,1024),default=1024,help='fixed viewport width for the D1 replay')
    args=cli.parse_args()
    raise SystemExit(run(args.release,args.output,args.browser,not args.no_screenshots,
                         args.d1_handoff,args.d1_width,args.behavior_only))
