"""Audition a word splice from two existing recordings of the same coach."""
import numpy as np
import wave
def restore_tone(a,b,start=2.38,source=7.75,length=.246,rate=48000):
    # Restore bái from the earlier take of 白线. The onsets are both
    # silent, and the return fade lies in the fricative of 线.
    def sec(t):return round(t*rate)
    out=a.copy()
    i,k,n=sec(start),sec(source),sec(length)
    base=out[i:i+n]
    patch=b[k:k+n]
    gain=np.clip(np.sqrt(np.mean(base**2)/np.mean(patch**2)),.70,1.60)
    w=np.ones(n)
    w[:sec(.011)]=np.linspace(0,1,sec(.011))
    w[-sec(.025):]=np.linspace(1,0,sec(.025))
    base[:]=base*(1-w)+patch*w*gain
    return out
def rack_phrase(take,rate=48000):
    """Leave the last syllable of 移 audible before the camera change."""
    at=lambda t:round(t*rate)
    # Both edits are inside short stops, never in a voiced syllable.
    p=np.concatenate([take[at(4.008):at(4.652)],take[at(4.692):at(5.231)],take[at(5.255):at(5.820)]]).copy()
    t=np.arange(len(p))/rate+4.008+.064
    p*=np.interp(t,[5.419,5.49,5.70,5.755],[1,1.69,1.69,1])
    return p

if __name__=='__main__':
    from narrate import read,rate,root
    directory=root/'reviews/21/voice'
    directory.mkdir(parents=True,exist_ok=True)
    a,b=read('bayEmergence'),read('bayDiction')
    for name,source in [('original',a),('splice',restore_tone(a,b))]:
        with wave.open(str(directory/(name+'.wav')),'wb') as f:
            f.setparams((1,2,rate,len(source),'NONE','NONE'))
            f.writeframes(np.round(np.clip(source,-1,1)*32767).astype('<i2').tobytes())

def rear_overhang(take,rate=48000):
    """Restore the rising tone of 悬 on the coach's alternate noun phrase.
    Remap pitch marks on the final vowel only, keeping each double pulse
    intact. The sibilant and the preceding words remain unchanged.
    """
    s=lambda t:round(t*rate)
    voice=take.copy()
    # Periods measured on this particular close-mic take.
    def period(t):
        return rate/np.interp(t,[3.986,4.020,4.048,4.075,4.13,4.19],[129,118,114,109,110,106])
    start,end=3.994,4.206
    peaks=[]
    j=s(start)
    while j<s(end):
        peaks.append(j)
        j+=round(period(j/rate))
    x=peaks[0]
    mixdown=np.zeros_like(voice)
    weight=np.zeros_like(voice)
    while x<s(end):
        i=min(peaks,key=lambda p:abs(p-x))
        n=round(period(i/rate))
        window=np.hanning(n*2)
        weight[x-n:x+n]+=window
        mixdown[x-n:x+n]+=take[i-n:i+n]*window
        x+=round(rate/np.interp(x/rate,[3.994,4.033,4.089,4.145,4.20],[128,114,120,142,151]))
    a,b=peaks[0],s(end)
    k=np.interp(np.arange(a,b)/rate,[start,start+.023,end-.016,end],[0,1,1,0])*np.minimum(1,weight[a:b])
    voice[a:b]=take[a:b]*(1-k)+mixdown[a:b]/np.maximum(weight[a:b],.02)*k
    return voice
