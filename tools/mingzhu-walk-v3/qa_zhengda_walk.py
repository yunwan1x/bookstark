"""Chromium replay through Zhengda Gate 1, the B1/2F escalators and the Euro Street approach."""
import argparse
import functools
import hashlib
from http.server import ThreadingHTTPServer
import json
import math
from pathlib import Path
import threading
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from qa_mingzhu_core import Local, PROBE, go, move, pic, step

POSE = """get qaMallPose(){return {x:pe,z:me,y:t.position.y-1.68,yaw:he,floor:fe,
  lift:!!xe,liftTiming:xe?{from:xe.from,to:xe.destination,elapsed:xe.elapsed,duration:xe.duration}:null,
  door:Ae()??null,depart:cpDepart?.floor??null,
  ride:be?{from:be.from,progress:be.progress,seconds:be.beltTravelSeconds??null,
    lower:be.connection.lower,upper:be.connection.upper}:null};},
  get active(){return de},get elevatorFloor()"""
TRACE = r"""
const qaCoreState=qaCore.state.bind(qaCore);
qaCore.state=()=>({...qaCoreState(),
  pose:v9?.active?v9.qaMallPose:null,gate:Ubt()?.number??null,
  mode:H('mode').textContent, hint:H('mall-escalator-hint')?.hidden!==false?null:H('mall-escalator-hint').textContent,
  compass:H('compass-dir').textContent, landmarksVisible:!H('landmark-count').hidden,
  interaction:H('indoor-prompt').hidden?null:H('indoor-prompt').textContent
});
qaCore.gatePoint=(number,distance)=>Hbt.find(door=>door.number===number).at(distance);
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


def frontage(page, out, result, pictures=True):
    result['start'] = go(page, 'oufengMallFront')  # The only location-selector setup.
    targets = page.evaluate('qaCore.mallWaypoints()')
    assert all(targets.get(key) for key in ('from','turn','door','threshold')), targets
    result['targets'] = targets
    page.evaluate("document.querySelector('#journalBtn').click()")
    page.locator('#journal-tabs [data-tab=walks]').click()
    card = page.locator('.journal-card').filter(has_text='从正大南侧前坪走到一号门')
    card.get_by_role('button', name='开始步行').click()
    assert '留意辅路来车' in step(page, .35)['route']
    if pictures:
        pic(page, out, 'frontage-guide')

    road = '([p,e])=>qaCore.streetForward(p,e)'
    turn = forward(page, road, targets['turn'])
    result['turn'] = turn
    assert 10<turn['metres']<18 and 0<turn['shared']<5.5, turn
    assert '沿商场前场到一号门' in step(page, .22)['route'], turn
    if pictures:
        pic(page, out, 'paved-apron')

    approach = forward(page, road, targets['door'])
    result['door'] = approach
    assert approach['metres']>65 and approach['shared']<.25 and approach['state']['gate']==1, approach
    assert 'zhengda-front-walk' in step(page, .22)['saved']
    if pictures:
        pic(page, out, 'gate-1-approach')
    arrival = forward(page, road, targets['threshold'], True)
    result['arrival'] = arrival
    assert arrival['state']['pose']['floor']==0 and arrival['state']['pose']['door']==1, arrival
    assert '一号门内侧' in arrival['state']['status'] and arrival['shared']<.25, arrival
    if pictures:
        pic(page, out, 'zhengda-first-floor')


def b1_escalator(page, out, result, round_trip=True, verify_turn=False):
    result['lobby'] = [indoors(page, pt) for pt in [(0,-10),(-19,-10),(-19,-17.15)]]
    assert '自动下 B1' in result['lobby'][-1]['hint'], result['lobby'][-1]
    if round_trip and not verify_turn:
        pic(page, out, 'zhengda-down-approach')

    legs = (
        ('down', 0, -1, (-19,-19.23), (-19,-36.6), '1F', 'B1'),
        ('up', -1, 0, (-19,-34.73), (-19,-17.5), 'B1', '1F'),
    )
    for name, start, end, board, dismount, from_floor, to_floor in legs[:2 if round_trip else 1]:
        if verify_turn and name=='up':
            # The player just left the belt facing into B1; no lift or reposition.
            wrong = step(page,.1)
            assert wrong['pose']['floor']==-1 and math.cos(wrong['pose']['yaw'])<-.99, wrong
            assert wrong['hint']=='先转向扶梯，踏上后自动上 1F', wrong
            assert wrong['interaction']=='快捷上 1F（F）', wrong
            pic(page,out,'b1-turn-first')
            quarter = math.pi/(2*1.92)
            side = move(page,'a',quarter)
            assert side['hint']==wrong['hint'] and not side['pose']['ride'], side
            ready = move(page,'a',quarter)
            assert math.cos(ready['pose']['yaw'])>.99 and ready['hint']=='踏上扶梯，自动上 1F', ready
            assert ready['interaction']==wrong['interaction'] and not ready['pose']['ride'], ready
            assert math.hypot(ready['pose']['x']-wrong['pose']['x'],ready['pose']['z']-wrong['pose']['z'])<.06
            result['returnHeading'] = {'facingAway':wrong,'sideOn':side,'facingBelt':ready}
            pic(page,out,'b1-facing-belt')
            print('PASS B1: the regular hint changes after an actual turn; shortcut remains available but unused',flush=True)
        aboard = indoors(page, board, True)
        ride = aboard['pose']['ride']
        assert ride and ride['from']==start and [ride['lower'],ride['upper']]==[-1,0], aboard
        assert abs(ride['seconds']-math.hypot(16,5.8)/.52)<.01 and not aboard['pose']['lift'], aboard
        assert aboard['compass']==f'扶梯 · {from_floor} → {to_floor}', aboard
        mid = step(page, ride['seconds']*.46)
        assert .42<mid['pose']['ride']['progress']<.54 and -3.4<mid['pose']['y']<-2.3, mid
        if not verify_turn or name=='up':
            pic(page, out, 'zhengda-'+name+'-belt')
        landed = step(page, ride['seconds']*.65)
        assert landed['pose']['floor']==end and not landed['pose']['ride'] and not landed['pose']['lift'], landed
        foot = indoors(page, dismount)
        assert foot['pose']['depart'] is None and foot['pose']['floor']==end, foot
        assert foot['compass']==f'室内 · {to_floor}', foot
        result[name] = {'aboard':aboard,'mid':mid,'landed':landed,'dismounted':foot}
        if not verify_turn:
            pic(page, out, 'zhengda-'+name+'-landing')

    assert '去七层另乘观光电梯' in page.locator('#guide-ride').text_content()


def replay(page, out, result):
    frontage(page, out, result)
    b1_escalator(page, out, result)


def euro_b1(page, out, result, round_trip=False):
    # One initial setup at the existing public waiting point. After this all
    # transfers use player movement and the original gate and belt.
    result['start'] = go(page, 'oufengWestLink')
    targets = page.evaluate('qaCore.mallWaypoints()')
    page.evaluate("document.querySelector('#journalBtn').click()")
    page.locator('#journal-tabs [data-tab=walks]').click()
    card = page.locator('.journal-card').filter(has_text='欧风街西口走到正大一号门')
    card.get_by_role('button',name='开始步行').click()
    first = step(page,.35)
    assert '沿斑马线过街' in first['route'] and first['routeDistance'].startswith('2/4'), first
    if not round_trip:
        pic(page,out,'euro-crosswalk')

    road = '([p,e])=>qaCore.streetForward(p,e)'
    cross = forward(page,road,targets['from'])
    at_forecourt = step(page,.25)
    assert 21<cross['metres']<24, cross
    assert '留意辅路来车' in at_forecourt['route'] and at_forecourt['routeDistance'].startswith('3/4'), at_forecourt
    assert not at_forecourt['saved'], at_forecourt
    result['cross'] = cross
    result['atForecourt'] = at_forecourt
    if not round_trip:
        pic(page,out,'forecourt-continues')

    turn = forward(page,road,targets['turn'])
    at_apron = step(page,.25)
    assert '沿商场前场到一号门' in at_apron['route'] and at_apron['routeDistance'].startswith('4/4'), at_apron
    assert 10<turn['metres']<18 and 0<turn['shared']<5.5, turn
    result['turn'] = turn
    result['atApron'] = at_apron
    door = forward(page,road,targets['door'])
    completed = step(page,.25)
    assert door['metres']>65 and door['shared']<.25 and completed['gate']==1, door
    assert not completed['pose'] and completed['route'] is None and completed['saved']==['oufeng-zhengda-door'], completed
    toast = page.locator('#game-toast').inner_text()
    assert '步行完成' in toast and '已到一号门外' in toast and 'B1 扶梯' in toast, toast
    result['door'] = door
    result['completionToast'] = toast
    if not round_trip:
        pic(page,out,'gate-1-outside-handoff')

    entry = forward(page,road,targets['threshold'],True)
    inside = step(page,.15)
    assert inside['pose']['door']==1 and inside['pose']['floor']==0, inside
    assert inside['compass']=='室内 · 1F' and not inside['landmarksVisible'] and inside['route'] is None, inside
    result['arrival'] = entry
    result['firstFloor'] = inside
    result['outdoorMetres'] = sum(x['metres'] for x in (cross,turn,door,entry))
    print('PASS one journal guide from Euro Street to outdoors Gate 1; automatic 1F entry',flush=True)
    b1_escalator(page,out,result,round_trip=round_trip,verify_turn=round_trip)


def euro_return(page, out, result):
    euro_b1(page,out,result,round_trip=True)
    result['mallReturn'] = [indoors(page,pt) for pt in [(-19,-10),(0,-10),(0,-2.4)]]
    move(page,'w',1.25)
    outdoor = step(page,.2)
    assert outdoor['pose'] is None and outdoor['key']=='mallGateOne', outdoor
    assert outdoor['landmarksVisible'] and '°' in outdoor['compass'] and outdoor['route'] is None, outdoor
    assert outdoor['saved']==['oufeng-zhengda-door'], outdoor
    result['reenteredStreet'] = outdoor
    print('PASS automatic 1F return and the original Gate 1 back to street',flush=True)
    targets = page.evaluate('qaCore.mallWaypoints()')
    west = page.evaluate('qaCore.targets().south')
    road = '([p,e])=>qaCore.streetForward(p,e)'
    # Reverse the same two surveyed in-game legs. No second location picker,
    # no claimed reverse journal navigation and no traffic state manipulation.
    result['returnApron'] = forward(page,road,targets['turn'])
    result['returnForecourt'] = forward(page,road,targets['from'])
    result['returnCrosswalk'] = forward(page,road,west)
    assert result['returnApron']['metres']>65 and abs(result['returnApron']['shared'])<.25
    assert 10<result['returnForecourt']['metres']<18 and 21<result['returnCrosswalk']['metres']<24
    end = step(page,.3)
    assert not end['pose'] and math.hypot(end['x']-west[0],end['z']-west[1])<1, end
    assert end['saved']==['oufeng-zhengda-door'] and end['route'] is None, end
    result['returnFinish'] = end
    result['returnOutdoorMetres'] = sum(result[k]['metres'] for k in ('returnApron','returnForecourt','returnCrosswalk'))
    pic(page,out,'euro-west-return')


def retail(page, out, result):
    frontage(page, out, result, pictures=False)
    street = result['start']
    assert street['landmarksVisible'] and '°' in street['compass'], street
    entry = step(page, .1)
    assert entry['compass']=='室内 · 1F' and not entry['landmarksVisible'], entry
    result['firstFloor'] = entry

    # Reuse the existing eastern aisle, including its detour around the casework.
    points = [(0,-10),(16,-10),(16,-19),(20,-22),(20,-27.4)]
    result['upperApproach'] = [indoors(page, pt) for pt in points]
    assert all(q['compass']=='室内 · 1F' for q in result['upperApproach'])
    assert '自动上 2F' in result['upperApproach'][-1]['hint']
    print('PASS street, Gate 1 and indoor 1F display',flush=True)

    def ride(direction, start, end, board, dismount):
        aboard = indoors(page, board, True)
        belt = aboard['pose']['ride']
        assert belt['from']==start and (belt['lower'],belt['upper'])==(0,1), aboard
        assert not aboard['pose']['lift'] and abs(belt['seconds']-math.hypot(13,5.8)/.52)<.01, aboard
        assert aboard['compass']==f'扶梯 · {start+1}F → {end+1}F' and not aboard['landmarksVisible'], aboard
        mid = step(page, .46*belt['seconds'])
        assert 2.45<mid['pose']['y']<3.4 and mid['compass']==aboard['compass'], mid
        if direction=='up':
            pic(page, out, 'upper-escalator-up')
        level = step(page, .65*belt['seconds'])
        assert level['pose']['floor']==end and not level['pose']['ride'] and not level['pose']['lift'], level
        assert level['compass']==f'室内 · {end+1}F' and not level['landmarksVisible'], level
        foot = indoors(page, dismount)
        assert foot['pose']['depart'] is None and foot['pose']['floor']==end, foot
        result[direction] = {'aboard':aboard,'mid':mid,'landed':level,'dismounted':foot}

    ride('up',0,1,(20,-29.27),(20,-43.65))
    paths = [(23,-43.65),(23,-24),(23,-17),(22.53,-17)]
    result['counterApproach'] = [indoors(page, pt) for pt in paths]
    at_counter = result['counterApproach'][-1]
    assert at_counter['compass']=='室内 · 2F' and at_counter['pose']['floor']==1, at_counter
    assert at_counter['action']=='选购 · 庐州茶饮 F' and at_counter['interaction']==at_counter['action'], at_counter
    pic(page, out, '2f-counter')
    print('PASS naturally boarded 1F–2F and reached the existing counter',flush=True)
    page.keyboard.press('f')  # Existing store interaction, never used for a ride.
    dialog = page.locator('.mz-counter[open]')
    assert dialog.get_attribute('aria-label')=='庐州茶饮'
    result['counter'] = {'name':dialog.get_attribute('aria-label'),'items':dialog.locator('[data-sku]').all_text_contents()}
    assert result['counter']['items'] and '0 件' in dialog.locator('summary').inner_text()
    before = dialog.locator('output').inner_text()
    dialog.get_by_role('button',name='返回').click()
    dialog.wait_for(state='detached')
    # This Chromium context emulates touch. Verify a trusted browser tap opens
    # the same counter from the visible control, without making a purchase.
    button = page.locator('#touch-ride')
    assert button.is_visible() and button.inner_text()=='选购 · 庐州茶饮'
    page.evaluate("""() => {
      window.retailTap=null;
      document.getElementById('touch-ride').addEventListener('touchend',
        e=>window.retailTap={trusted:e.isTrusted, touches:e.changedTouches.length},{once:true});
    }""")
    button.tap()
    assert dialog.get_attribute('aria-label')=='庐州茶饮'
    result['counter']['touch'] = page.evaluate('retailTap')
    assert result['counter']['touch']=={'trusted':True,'touches':1}
    assert dialog.locator('output').inner_text()==before and '0 件' in dialog.locator('summary').inner_text()
    page.screenshot(path=out/'2f-counter-menu.png')
    dialog.get_by_role('button',name='返回').click()
    dialog.wait_for(state='detached')
    print('PASS same counter by keyboard and trusted touch, no purchase',flush=True)

    for pt in [(23,-17),(23,-24),(23,-43.65),(20,-43.65)]:
        indoors(page, pt)
    ride('down',1,0,(20,-41.74),(20,-27.4))
    for pt in [(20,-22),(16,-19),(16,-10),(0,-10),(0,-2.4)]:
        indoors(page, pt)
    move(page,'w',1.25)
    result['backOutside'] = step(page,.2)
    outside = result['backOutside']
    assert not outside['pose'] and outside['key']=='mallGateOne' and '°' in outside['compass'] and outside['landmarksVisible'], outside
    pic(page,out,'gate-1-compass-restored')


def mall_control(page, text, touch):
    competing = page.evaluate("""() => ({
      routeMarkerHidden:document.getElementById('street-target').hidden,
      switchTargetHidden:document.getElementById('nearby-prompt').hidden,
    })""")
    assert all(competing.values()), competing
    control = page.locator('#touch-ride' if touch else '#indoor-prompt')
    other = page.locator('#indoor-prompt' if touch else '#touch-ride')
    assert control.is_visible() and not other.is_visible() and control.inner_text()==text+('' if touch else ' F')
    hits = control.evaluate("""element=>{
      const rect=element.getBoundingClientRect(), range=document.createRange();
      range.selectNodeContents(element);
      return {
        width:rect.width,height:rect.height,inView:rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight,
        textFits:Array.from(range.getClientRects()).every(r=>r.left>=rect.left-.5&&r.right<=rect.right+.5&&r.top>=rect.top-.5&&r.bottom<=rect.bottom+.5),
        points:[.25,.5,.75].map(t=>element.contains(document.elementFromPoint(rect.x+rect.width*t,rect.y+rect.height/2))),
      };
    }""")
    assert hits['inView'] and hits['textFits'], hits
    if touch:
        assert hits['width']>=44 and hits['height']>=44 and all(hits['points']),hits
    return control, hits, competing


def mall_interact(page, touch, control):
    event = 'touchend' if touch else 'keydown'
    page.evaluate("""type=>{
      window.qaGatePress=null;
      const target=type==='touchend'?document.getElementById('touch-ride'):window;
      target.addEventListener(type,e=>window.qaGatePress={trusted:e.isTrusted,kind:e.type},{once:true});
    }""",event)
    if touch:
        control.tap()
    else:
        page.keyboard.press('f')
    state = step(page,.25)
    pressed = page.evaluate('qaGatePress')
    assert pressed=={'trusted':True,'kind':event},pressed
    return state, pressed


def doors(page, out, result, inside_exit=False):
    # One real Chromium page; change pointer capabilities without moving the player.
    cdp = page.context.new_cdp_session(page)
    names = {1:('mallGateOne','一'),2:('mallFurong2','二'),3:('mallFurong3','三')}
    cases = (
        (1,1,False,1024,640),
        (1 if inside_exit else 2,2,False,1024,640),
        (3,3,True,390,844),
        (1,1,True,568,320),
    )
    result['doors'] = []
    road = '([p,e])=>qaCore.streetForward(p,e)'
    for number,exit_number,touch,width,height in cases:
        key,cn = names[number]
        exit_key,exit_cn = names[exit_number]
        page.set_viewport_size({'width':width,'height':height})
        cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':True,'maxTouchPoints':1} if touch else {'enabled':False})
        assert page.evaluate("matchMedia('(pointer:coarse)').matches")==touch
        outside = go(page,key)
        assert not outside['gate'] and '号门（1F）' not in outside['action'], outside
        target = page.evaluate('n=>qaCore.gatePoint(n,5.4)',number)
        walked = forward(page,road,target)
        near = step(page,.2)
        text = f'进正大广场 · {cn}号门（1F）'
        assert near['gate']==number and near['action']==text+' F' and not near['pose'], near
        control, hits, competing = mall_control(page,text,touch)
        device = 'touch' if touch else 'keyboard'
        if not inside_exit:
            pic(page,out,f'gate-{number}-{device}')
        entered, pressed = mall_interact(page,touch,control)
        assert entered['pose']['floor']==0 and entered['pose']['door']==number and entered['compass']=='室内 · 1F',entered

        record = {'number':number,'outboundDoor':exit_number,'size':[width,height],
                  'trigger':near,'input':pressed,'target':hits,'competing':competing,'entry':entered}
        if inside_exit:
            if exit_number!=number:
                record['crossDoor'] = [indoors(page, pt) for pt in [(0,-3.95),(-31.8,-3.95)]]
            interior = step(page,.2)
            leave_text = f'从{exit_cn}号门回街面'
            assert interior['pose']['floor']==0 and interior['pose']['door']==exit_number, interior
            assert interior['interaction']==leave_text+' F' and not interior['hint'],interior
            assert interior['action']==('出正大广场 F' if exit_number==1 else f'从 {exit_number} 号门出商场 F'),interior
            control, exit_hits, markers = mall_control(page,leave_text,touch)
            pic(page,out,f'leave-gate-{exit_number}-{device}')
            returned, exited_input = mall_interact(page,touch,control)
            record.update({'interior':interior,'exitInput':exited_input,'exitTarget':exit_hits,'exitCompeting':markers})
        else:
            page.keyboard.press('f')  # Existing C5 independent exit check.
            returned = step(page,.3)
        assert not returned['pose'] and returned['key']==exit_key and returned['gate']==exit_number,returned
        expected = page.evaluate('n=>qaCore.gatePoint(n,5.4)',exit_number)
        assert math.hypot(returned['x']-expected[0],returned['z']-expected[1])<.25, returned
        assert '°' in returned['compass'] and '回街面' not in (returned['interaction'] or ''),returned
        away = page.evaluate('n=>qaCore.gatePoint(n,12)',exit_number)
        moved = forward(page,road,away)
        off = step(page,.2)
        assert not off['gate'] and text not in off['action'],off
        result['doors'].append({**record,'exit':returned,'off':off,'metres':walked['metres']+moved['metres']})
        print(f'PASS Gate {number} → {exit_number}: {device} at {width}×{height}',flush=True)


def exits(page, out, result):
    doors(page,out,result,inside_exit=True)
    # Separate negative case, starting at the existing gate. Never jump inside
    # or jump floors: normal F opens the actual 1F–7F elevator.
    page.set_viewport_size({'width':900,'height':560})
    go(page,'mallGateOne')
    approach = page.evaluate('qaCore.gatePoint(1,5.4)')
    forward(page,'([p,e])=>qaCore.streetForward(p,e)',approach)
    page.keyboard.press('f')
    step(page,.2)
    far = indoors(page,(0,-8.2))
    assert not far['pose']['door'] and '回街面' not in (far['interaction'] or ''),far
    assert page.locator('#touch-ride').inner_text()=='互动'
    page.keyboard.press('f')
    still_inside = step(page,.2)
    assert still_inside['pose']['floor']==0 and not still_inside['pose']['door'],still_inside
    lobby = indoors(page,(0,-11.59))
    assert lobby['action']=='乘电梯去七楼 F' and not lobby['pose']['door'],lobby
    page.keyboard.press('f')
    moving = step(page,.45)
    assert moving['pose']['lift'] and moving['compass']=='电梯 · 1F → 7F' and not moving['interaction'],moving
    assert page.locator('#touch-ride').inner_text()=='互动'
    page.keyboard.press('f')
    still_lifting = step(page,.2)
    assert still_lifting['pose']['lift'] and not still_lifting['interaction'],still_lifting
    arrived = step(page,4.6)
    assert arrived['pose']['floor']==6 and arrived['compass']=='室内 · 7F' and '回街面' not in (arrived['interaction'] or ''),arrived
    result['negative'] = {'away':far,'keyAway':still_inside,'elevatorLobby':lobby,'elevatorMoving':moving,
                          'keyInLift':still_lifting,'seventhFloor':arrived}


def public_elevator(page, out, result):
    # Use the real Gate 1 once, then walk between the original elevator
    # ranges and touch/key controls. No floor selector or injected position.
    cdp = page.context.new_cdp_session(page)
    cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':False})
    assert not page.evaluate("matchMedia('(pointer:coarse)').matches")
    go(page,'mallGateOne')
    approach = page.evaluate('qaCore.gatePoint(1,5.4)')
    forward(page,'([p,e])=>qaCore.streetForward(p,e)',approach)
    control, _, _ = mall_control(page,'进正大广场 · 一号门（1F）',False)
    entered, _ = mall_interact(page,False,control)
    assert entered['pose']['floor']==0 and entered['pose']['door']==1,entered
    assert entered['interaction']=='从一号门回街面 F',entered
    result['entry'] = entered

    def hidden_lift(state, floor):
        assert state['pose']['floor']==floor and not state['pose']['door'],state
        assert not state['interaction'] and not state['hint'],state
        assert page.locator('#touch-ride').inner_text()=='互动'
        return state

    def ride(floor, to, current):
        hidden_lift(current,floor)
        first = current['pose']['liftTiming']
        assert current['compass']==f'电梯 · {floor+1}F → {to+1}F',current
        assert first and [first['from'],first['to']]==[floor,to] and abs(first['duration']-4.6)<1e-9,first
        # A second, real F while moving has no effect on the route or elapsed time.
        page.keyboard.press('f')
        later = hidden_lift(step(page,.5),floor)
        timing = later['pose']['liftTiming']
        assert timing and abs(timing['elapsed']-first['elapsed']-.5)<1e-6,timing
        almost = hidden_lift(step(page,timing['duration']-timing['elapsed']-.07),floor)
        assert almost['pose']['liftTiming']['elapsed']<first['duration']
        landed = step(page,.12)
        assert not landed['pose']['lift'] and not landed['pose']['ride'] and landed['pose']['floor']==to,landed
        assert landed['compass']==f'室内 · {to+1}F' and not landed['landmarksVisible'],landed
        return {'start':current,'repeatF':later,'beforeArrival':almost,'arrival':landed}

    result['away1'] = hidden_lift(indoors(page,(0,-8.12)),0)
    page.keyboard.press('f')
    assert not hidden_lift(step(page,.2),0)['pose']['lift']
    lobby = indoors(page,(0,-11.6))
    assert lobby['action']=='乘电梯去七楼 F' and lobby['interaction']=='观光电梯 · 去七楼 F',lobby
    control, hits, markers = mall_control(page,'观光电梯 · 去七楼',False)
    pic(page,out,'zhengda-elevator-up-keyboard')
    moving, pressed = mall_interact(page,False,control)
    result['up'] = {'lobby':lobby,'input':pressed,'target':hits,'markers':markers,**ride(0,6,moving)}
    print('PASS 1F keyboard → original public elevator → 7F',flush=True)

    page.set_viewport_size({'width':390,'height':844})
    cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':True,'maxTouchPoints':1})
    assert page.evaluate("matchMedia('(pointer:coarse)').matches")
    result['away7'] = hidden_lift(indoors(page,(0,-9.25)),6)
    lobby = indoors(page,(0,-6.4))
    assert lobby['action']=='回一层 F' and lobby['interaction']=='观光电梯 · 回一层 F',lobby
    page.set_viewport_size({'width':568,'height':320})
    step(page,.1)
    _, compact, _ = mall_control(page,'观光电梯 · 回一层',True)
    page.set_viewport_size({'width':390,'height':844})
    step(page,.1)
    control, hits, markers = mall_control(page,'观光电梯 · 回一层',True)
    pic(page,out,'zhengda-elevator-down-touch')
    moving, pressed = mall_interact(page,True,control)
    result['down'] = {'lobby':lobby,'input':pressed,'target':hits,'landscapeTarget':compact,'markers':markers,**ride(6,0,moving)}
    assert math.hypot(result['down']['arrival']['pose']['x'],result['down']['arrival']['pose']['z']+11.6)<.08
    print('PASS 7F touch → original public elevator → 1F; compact touch also fits',flush=True)

    exit_lobby = indoors(page,(0,-2.36))
    assert exit_lobby['pose']['door']==1 and exit_lobby['interaction']=='从一号门回街面 F',exit_lobby
    control, _, _ = mall_control(page,'从一号门回街面',True)
    ended, pressed = mall_interact(page,True,control)
    assert not ended['pose'] and ended['key']=='mallGateOne' and '°' in ended['compass'],ended
    assert not ended['interaction'] or '观光电梯' not in ended['interaction'],ended
    result['exit'] = {'lobby':exit_lobby,'input':pressed,'arrival':ended}


def run(release, out, browser, exercise=replay):
    out.mkdir()
    server = ThreadingHTTPServer(('127.0.0.1',0),functools.partial(MallPreview,directory=str(release.resolve())))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    errors = []
    result = {'errors':errors,'gameSHA256':hashlib.sha256((release/'game.js').read_bytes()).hexdigest()}
    try:
        with sync_playwright() as pw:
            chromium = pw.chromium.launch(executable_path=browser,headless=True,args=[
                '--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-accelerated-2d-canvas'])
            try:
                size = {'width':900,'height':560} if exercise in (retail,euro_return) else {'width':1024,'height':640}
                page = chromium.new_page(viewport=size,service_workers='block',has_touch=exercise in (retail,doors,exits,public_elevator))
                page.set_default_timeout(80000)
                page.on('pageerror',lambda error:errors.append(str(error)))
                page.route('**/*', lambda request: request.continue_() if request.request.url.startswith((base+'/','blob:','data:')) else request.abort())
                page.add_init_script("localStorage.setItem('mz-render-economy','1')")
                page.goto(base+'/',wait_until='domcontentloaded')
                page.wait_for_selector('#loading-screen.done',state='attached',timeout=160000)
                page.evaluate('qaCore.stop()')
                result['browser'] = chromium.version
                exercise(page,out,result)
                assert not errors, errors
                print('PASS '+{
                    retail:'southern forecourt, Gate 1, 1F–2F, existing shop and exit',
                    euro_b1:'one guide from Euro Street through Gate 1, then the existing B1 escalator',
                    replay:'southern forecourt, Gate 1 and 1F–B1 round trip',
                    doors:'actual Gate 1/2/3 labels, trusted keyboard and touch, and returning outside',
                    euro_return:'B1 turning guidance and one-trip return to the Euro Street waiting point',
                    exits:'actual indoor exit doors, keyboard/touch and no ground-floor exit in the lift',
                    public_elevator:'public 1F–7F elevator with trusted keyboard/touch, unchanged timing and exit',
                }[exercise])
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
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--retail',action='store_true',help='replay up to existing 2F retail, then walk back outside')
    mode.add_argument('--euro-b1',action='store_true',help='follow one guide from Euro Street, enter at Gate 1, then take the B1 belt')
    mode.add_argument('--doors',action='store_true',help='verify the three ground-floor entrance prompts, keyboard and touch')
    mode.add_argument('--euro-return',action='store_true',help='verify the B1 turn and walk out to the original Euro Street waiting point')
    mode.add_argument('--exits',action='store_true',help='verify legitimate indoor exit labels with keyboard/touch and the lift negative case')
    mode.add_argument('--public-elevator',action='store_true',help='verify the existing public elevator prompts, keyboard up and touch down')
    opts = parser.parse_args()
    exercise = next((fn for enabled,fn in (
        (opts.retail,retail),(opts.euro_b1,euro_b1),(opts.doors,doors),(opts.euro_return,euro_return),(opts.exits,exits),
        (opts.public_elevator,public_elevator)
    ) if enabled),replay)
    run(opts.release,opts.output,opts.browser,exercise)
