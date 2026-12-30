"""The guide walls end before the barrier. Check the unobstructed tarmac
from the same camera on both sides of the wall centreline."""
from PIL import Image
from pathlib import Path
import sys,json
import numpy as np
def measure(folder,i,x):
    data=np.asarray(Image.open(Path(folder)/('ramp-top-'+str(i)+'.png')).convert('L'))
    assert data.shape==(798,1419)
    means=[round(data[270:303,x+off-2:x+off+2].mean().item(),2) for off in [-13,0,13]]
    return dict(samples=means,gap=round((means[0]+means[2])/2-means[1],2))
proof=[]
for i,x in [(478,610),(1080,565)]:
    a,b=(measure(folder,i,x) for folder in sys.argv[1:3])
    proof.append(dict(frame=i,x=x,old=a,new=b))
print(json.dumps(proof,indent=2))
assert all(abs(r['new']['gap'])<12 for r in proof)
