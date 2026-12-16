"""Continuous Chromium replay: southern forecourt, Gate 1, and the 1F–B1 belt."""
import argparse
import functools
from http.server import ThreadingHTTPServer
import json
import math
from pathlib import Path
import threading
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from qa_mingzhu_core import Local, PROBE, go, move, pic, step

POSE = """get qaMallPose(){return {x:pe,z:me,y:t.position.y-1.68,yaw:he,floor:fe,
  lift:!!xe,door:Ae()??null,depart:cpDepart?.floor??null,
  ride:be?{from:be.from,progress:be.progress,seconds:be.beltTravelSeconds??null,
    lower:be.connection.lower,upper:be.connection.upper}:null};},
  get active(){return de},get elevatorFloor()"""
TRACE = r"""
const qaCoreState=qaCore.state.bind(qaCore);
qaCore.state=()=>({...qaCoreState(),
  pose:v9?.active?v9.qaMallPose:null,gate:Ubt()?.number??null,
  mode:H('mode').textContent, hint:H('mall-escalator-hint')?.hidden!==false?null:H('mall-escalator-hint').textContent
});
qaCore.mallWaypoints=()=>({
  from:e9.oufengMallFront, turn:e9.zhengdaSouthPaving, door:e9.zhengdaGateOneApron,
  threshold:Hbt.find(door=>door.number===1).at(.6)
});
qaCore.streetForward=(goal,enter)=>{
  let metres=0,shared=0,stalled=0;
  const trail=[];
  for(let i=0;i<650;i++){
    if(v9?.active){
      if(enter)return {state:qaCore.state(),metres,shared,trail};
      throw Error('entered before reaching the guided threshold');
    }
    if(!m9.has('KeyW'))throw Error('missing W keyboard input');
    if(Math.hypot(goal[0]-o9,goal[1]-s9)<.42&&!enter)return {state:qaCore.state(),metres,shared,trail};
    // Change only outside camera heading, exactly the intent of a mouse turn.
    __mzWalkYaw=__mzCamYaw=Math.atan2(goal[0]-o9,goal[1]-s9);
    const x=o9,z=s9,last=__mzTerrain(x,z,0).cost;
    qaCore.step(.1);
    if(Math.abs(a9)>.52)throw Error('route left ground floor');
    const moved=Math.hypot(o9-x,s9-z);
    metres+=moved;
    if(last===1)shared+=moved;
    stalled=moved<.025?stalled+1:0;
    if(i%10===0)trail.push([o9,s9,a9,last]);
    if(stalled>12)break;
  }
  throw Error('street movement stalled '+JSON.stringify({goal,metres,shared,trail,state:qaCore.state()}));
};
qaCore.indoorForward=(goal,board)=>{
  for(let i=0;i<800;i++){
    const q=v9.qaMallPose;
    if(!m9.has('KeyW'))throw Error('missing W keyboard input');
    if(board&&q.ride||Math.hypot(goal[0]-q.x,goal[1]-q.z)<.12)return qaCore.state();
    qaCore.step(.025);
  }
  throw Error('indoor movement stalled '+JSON.stringify({goal,state:qaCore.state()}));
};
"""


class MallPreview(Local):
    def do_GET(self):
        if urlsplit(self.path).path != '/game.js':
            return super().do_GET()
        src = (Path(self.directory) / 'game.js').read_text()
        anchor = 'get active(){return de},get elevatorFloor()'
        assert src.count(anchor)==1
        src = src.replace(anchor, POSE, 1).replace('requestAnimationFrame(q9)', 'qaSchedule()')
        body = (src + '\n' + PROBE + '\n' + TRACE).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'text/javascript; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def forward(page, js, point, special=False):
    page.keyboard.down('w')
    try:
        return page.evaluate(js, [point, special])
    finally:
        page.keyboard.up('w')


def indoors(page, destination, boarding=False):
    start = step(page, .055)['pose']
    yaw = math.atan2(destination[0]-start['x'], destination[1]-start['z'])
    turn = (yaw-start['yaw']+math.pi)%(2*math.pi)-math.pi
    if abs(turn)>.0003:
        move(page, 'a' if turn>0 else 'd', abs(turn)/1.92)
    forward(page, '([p,b])=>qaCore.indoorForward(p,b)', destination, boarding)
    end = step(page, .3)
    if not boarding:
        pose = end['pose']
        assert not pose['ride'] and math.hypot(destination[0]-pose['x'], destination[1]-pose['z'])<.45, end
    return end


def replay(page, out, result):
    result['start'] = go(page, 'oufengMallFront')  # The only location-selector setup.
    targets = page.evaluate('qaCore.mallWaypoints()')
    assert all(targets.get(key) for key in ('from','turn','door','threshold')), targets
    result['targets'] = targets
    page.evaluate("document.querySelector('#journalBtn').click()")
    page.locator('#journal-tabs [data-tab=walks]').click()
    card = page.locator('.journal-card').filter(has_text='从正大南侧前坪走到一号门')
    card.get_by_role('button', name='开始步行').click()
    assert '留意辅路来车' in step(page, .35)['route']
    pic(page, out, 'frontage-guide')

    road = '([p,e])=>qaCore.streetForward(p,e)'
    turn = forward(page, road, targets['turn'])
    result['turn'] = turn
    assert 10<turn['metres']<18 and 0<turn['shared']<5.5, turn
    assert '沿商场前场到一号门' in step(page, .22)['route'], turn
    pic(page, out, 'paved-apron')

    approach = forward(page, road, targets['door'])
    result['door'] = approach
    assert approach['metres']>65 and approach['shared']<.25 and approach['state']['gate']==1, approach
    assert 'zhengda-front-walk' in step(page, .22)['saved']
    pic(page, out, 'gate-1-approach')
    arrival = forward(page, road, targets['threshold'], True)
    result['arrival'] = arrival
    assert arrival['state']['pose']['floor']==0 and arrival['state']['pose']['door']==1, arrival
    assert '一号门内侧' in arrival['state']['status'] and arrival['shared']<.25, arrival
    pic(page, out, 'zhengda-first-floor')

    result['lobby'] = [indoors(page, pt) for pt in [(0,-10),(-19,-10),(-19,-17.15)]]
    assert '自动下 B1' in result['lobby'][-1]['hint'], result['lobby'][-1]
    pic(page, out, 'zhengda-down-approach')

    for name, start, end, board, dismount in (
        ('down', 0, -1, (-19,-19.23), (-19,-36.6)),
        ('up', -1, 0, (-19,-34.73), (-19,-17.5)),
    ):
        aboard = indoors(page, board, True)
        ride = aboard['pose']['ride']
        assert ride and ride['from']==start and [ride['lower'],ride['upper']]==[-1,0], aboard
        assert abs(ride['seconds']-math.hypot(16,5.8)/.52)<.01 and not aboard['pose']['lift'], aboard
        mid = step(page, ride['seconds']*.46)
        assert .42<mid['pose']['ride']['progress']<.54 and -3.4<mid['pose']['y']<-2.3, mid
        pic(page, out, 'zhengda-'+name+'-belt')
        landed = step(page, ride['seconds']*.65)
        assert landed['pose']['floor']==end and not landed['pose']['ride'] and not landed['pose']['lift'], landed
        foot = indoors(page, dismount)
        assert foot['pose']['depart'] is None and foot['pose']['floor']==end, foot
        result[name] = {'aboard':aboard,'mid':mid,'landed':landed,'dismounted':foot}
        pic(page, out, 'zhengda-'+name+'-landing')

    assert '去七层另乘观光电梯' in page.locator('#guide-ride').text_content()


def run(release, out, browser):
    out.mkdir()
    server = ThreadingHTTPServer(('127.0.0.1',0),functools.partial(MallPreview,directory=str(release.resolve())))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    errors = []
    result = {'errors':errors}
    try:
        with sync_playwright() as pw:
            chromium = pw.chromium.launch(executable_path=browser,headless=True,args=[
                '--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-accelerated-2d-canvas'])
            try:
                page = chromium.new_page(viewport={'width':1024,'height':640},service_workers='block')
                page.set_default_timeout(80000)
                page.on('pageerror',lambda error:errors.append(str(error)))
                page.route('**/*', lambda request: request.continue_() if request.request.url.startswith((base+'/','blob:','data:')) else request.abort())
                page.add_init_script("localStorage.setItem('mz-render-economy','1')")
                page.goto(base+'/',wait_until='domcontentloaded')
                page.wait_for_selector('#loading-screen.done',state='attached',timeout=160000)
                page.evaluate('qaCore.stop()')
                result['browser'] = chromium.version
                replay(page,out,result)
                assert not errors, errors
                print('PASS southern forecourt, automatic Gate 1 entry, and 1F–B1 escalator round trip')
            finally:
                chromium.close()
    except Exception as error:
        result['failure'] = str(error)
        raise
    finally:
        (out/'route.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
        server.shutdown()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('release',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--browser',required=True)
    opts = parser.parse_args()
    run(opts.release,opts.output,opts.browser)
