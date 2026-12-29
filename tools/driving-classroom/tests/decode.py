"""Check a viewing file, its decoder timestamps and the camera cuts."""
import sys, json, subprocess, pathlib, numpy as np
from pathlib import Path
base=Path(__file__).resolve().parents[3]/'artifacts'/'driving-classroom'
name,course,out=sys.argv[1:4]
src=base/'downloads'/(name+'.mp4')
manifest=base/'production'/(name+'.media.json')
clip=json.load(open(manifest if manifest.exists() else base/'production'/course/'media.json'))
out=base/'reviews'/out
out.mkdir(parents=True,exist_ok=True)
def probe(*args):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-threads','1',*args,'-of','json',str(src)]))
report=probe('-show_entries','stream=codec_name,nb_frames,width,height,duration,start_time,avg_frame_rate')
data=probe('-select_streams','v','-show_entries','frame=best_effort_timestamp_time,pict_type')
times=np.array([float(t['best_effort_timestamp_time']) for t in data['frames']])
fps=clip['fps']
err=np.max(np.abs(times-np.arange(len(times))/fps))
assert err<.00001 and len(times)==clip['frames']
assert len(report['streams'])==2
assert all(abs(float(s['duration'])-len(times)/fps)<.036 for s in report['streams'])
first,last=clip['first'],clip['last']
samples=sorted(set(i for i in [first,last,78,178,264,322,415,440,475,493,565,603,623,654,731,745,795,932,960,1070]+[i+d for i,k in clip['cuts'] for d in [-1,0,1]] if first<=i<=last))
select='+'.join('eq(n,'+str(i-first)+')' for i in samples)
subprocess.run(['ffmpeg','-v','error','-threads','1','-i',str(src),'-filter_threads','1','-vf',"select='"+select+"'",
    '-fps_mode','passthrough','-threads','1','-y',str(out/'decoded-%04d.png')],check=True)
for j,i in enumerate(samples,1):(out/('decoded-%04d.png'%j)).replace(out/('f%04d.png'%i))
report.update(timing_error_us=round(float(err*1e6),4),count=len(times),samples=samples)
print(json.dumps(report))
(out/'probe.json').write_text(json.dumps(report,indent=2))
