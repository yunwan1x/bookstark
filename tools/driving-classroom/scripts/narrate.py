"""Edit reviewed words on the original motion time base. No voice keys in the package."""
import json,subprocess,os
from pathlib import Path
from speech_edit import restore_tone,rack_phrase
import numpy as np

tool=Path(__file__).resolve().parents[1]
root=tool.parents[1]/'artifacts'/'driving-classroom'
tracks=root/'sources/audio'
edition=root/'production/voice-v7'
edition.mkdir(exist_ok=True,parents=True)
rate=48000
def read(name):
    a=subprocess.check_output(['ffmpeg','-threads','1','-v','error','-i',str(tracks/(name+'.wav')),'-ac','1','-ar',str(rate),'-f','f32le','-'])
    return np.frombuffer(a,dtype='<f4')
def sec(n):return round(n*rate)
def save(name,s):
    subprocess.run(['ffmpeg','-threads','1','-loglevel','error','-ar',str(rate),'-ac','1','-f','f32le','-i','pipe:0','-c:a','libmp3lame','-b:a','112k','-threads','1','-y',str(edition/name)],input=s.astype('<f4').tobytes(),check=True)
def fade(a,x,y):
    n=min(len(a),sec(x));m=min(len(a),sec(y))
    a[:n]*=np.sin(np.linspace(0,np.pi/2,n))**2
    a[-m:]*=np.cos(np.linspace(0,np.pi/2,m))**2
    return a
def clip(a,x,y):
    p=fade(a[sec(x):sec(y)].copy(),.014,.022)
    rms=np.sqrt(np.mean(p**2))
    return p*min(.092/max(.0001,rms),.795/max(.0001,np.abs(p).max()))
def mix(name,duration,lines,edits,room='garage'):
    n=sec(duration)
    voice=np.zeros(n,dtype='f')
    for at,take,x,y,*level in edits:
        p=clip(take,x,y)
        if level:p*=level[0]
        v=voice[sec(at):sec(at)+len(p)]
        v+=p[:len(v)]
    roomtone=read(room)
    roomtone=roomtone*np.float32(.0055/np.sqrt(np.mean(roomtone**2)))
    bed=np.zeros(n,dtype='f')
    for j in range(0,n,len(roomtone)-sec(2)):
        p=fade(roomtone.copy(),2 if j else .16,2)
        v=bed[j:j+len(p)]
        v+=p[:len(v)]
    bed=fade(bed,.12,.5)
    full=(bed+voice)
    peak=np.abs(full).max()
    if peak>.94:full*=.94/peak
    print(name,duration,'peak',peak,'rms',np.sqrt(np.mean(full**2)))
    save(name+'.mp3',full)
    (tool/'src/courses'/(name+'-voice.js')).write_text('export const voice = '+json.dumps(lines,ensure_ascii=False,indent=2)+'\n')
def bay(adjusted=False):
    v,d,q,c=map(read,['bayVoice','bayEmergence','bayStudy','bayClearance'])
    lines=[
      [.32,3.68,'一定要先确认周围安全，再倒车。'],
      [5.49,6.58,'看右镜，'],
      [6.66,9.07,'等近处的白线露出拐角。'],
      [9.34,12.71,'向右转方向盘，注意车尾往哪边走。'],
      [13.05,15.11,'你猜，还要留意哪边？'],
      [15.32,16.55,'看左前角。'],
      [16.66,19.97,'它和对面的车，先靠近，再分开。'],
      [20.18,23.20,'再看两边的间距，别只盯着右镜。'],
      [23.27,24.65,'车身快要摆正了，'],
      [24.76,26.44,'逐渐回正方向盘。'],
      [28.06,31.78,'慢慢往后倒。看不清车尾，就停下来确认。'],
      [32.45,34.22,'停稳，检查四周。'],
      [34.42,37.65,'换辆车，或者换个坐姿，参照点也会变。']]
    edits=[
      [.255,q,33.689,35.79],[2.795,v,3.005,3.89],[5.38,d,.20,3.97],[9.12,v,9.12,12.88],
      [12.94,c,.33,2.62],[15.23,c,2.98,4.18],[16.49,c,4.42,7.98],
      [20.01,v,20.22,21.84],[21.55,v,21.98,23.65],[23.16,v,23.93,25.52],[24.56,v,25.56,27.61],
      [28,v,28,31.91],[32.32,v,32.32,37.94]]
    if adjusted:
        lines[1:3]=[[5.79,9.06,'看右镜，还能找到那个线角吗？']]
        edits[2]=[5.64,read('baySight'),.06,3.61]
    else:
        d=restore_tone(d,read('bayDiction'),rate=rate)
        r=read('bayRack')
        lines[3:6]=[
          [9.22,10.64,'方向盘向右转。'],
          # The first full turn is frame 323 (10.766... s). Do not round
          # its timestamp past that frame, or keep the phrase on the hold.
          [10.68,11.37,'一圈了。'],
          [11.37,12.72,'前轮还朝右。'],
          [12.90,14.50,'右镜里，拐角往左移。'],
          [14.59,15.66,'再看车头'],
          [15.66,16.52,'再看车头的左前角。']]
        edits[2:6]=[
          [5.38,d,.20,3.97],[9.085,r,.23,3.91],
          [12.79,rack_phrase(r,rate),0,1.748],
          [14.53,r,5.89,7.005],[15.66,r,7.115,7.94]]
    mix('bay-adjusted' if adjusted else 'bay',38,lines,edits)
if __name__=='__main__':
    import sys
    if '--adjusted-only' not in sys.argv:bay()
    bay(True)
