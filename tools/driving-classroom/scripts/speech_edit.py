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
