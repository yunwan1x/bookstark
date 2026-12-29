"""Produce an offline ZIP for BookStark and a direct-open single HTML file."""
from pathlib import Path
import base64,json,hashlib,subprocess,sys,zipfile,re
tool=Path(__file__).resolve().parents[1]
out=tool/'dist'
base=tool.parents[1]/'artifacts'/'driving-classroom'
downloads=base/'downloads'
downloads.mkdir(exist_ok=True,parents=True)
qa=len(sys.argv)>2 and sys.argv[2]=='--debug'
if qa:
    downloads=base/'reviews'/'local-builds'
    downloads.mkdir(exist_ok=True,parents=True)
subprocess.run(['node','scripts/build.mjs']+(['--debug'] if qa else []),cwd=tool,check=True)
config=json.loads((out/'tool.json').read_text())
assert config['entry']=='index.html'
assert not any(config['permissions'][k] for k in ('read_files','save_files','socket_tcp'))
key='driving-classroom-'+(sys.argv[1] if len(sys.argv)>1 else config['version'])
assert re.fullmatch('[a-zA-Z0-9.-]+',key)
mimes={'.glb':'model/gltf-binary','.jpg':'image/jpeg','.mp3':'audio/mpeg','.webm':'video/webm','.mp4':'video/mp4','.webp':'image/webp','.png':'image/png'}
files=[out/'tool.json',out/'index.html',out/'NOTICE.txt']+sorted((out/'media').iterdir())
mb=1024**2
assert len(files)<=256 and sum(f.stat().st_size for f in files)<=256*mb
manifest={}
target=downloads/(key+'.zip')
temp=target.with_suffix('.zip.partial')
with zipfile.ZipFile(temp,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for f in files:
        name=f.relative_to(out).as_posix()
        assert f.is_file() and not f.is_symlink() and f.stat().st_size<=64*mb
        data=f.read_bytes()
        if f.parent!=out:
            assert f.suffix in mimes and re.fullmatch('[a-zA-Z0-9_.-]+',f.name)
        entry=zipfile.ZipInfo(name,date_time=(2026,1,1,0,0,0))
        entry.external_attr=(0o100644<<16)
        z.writestr(entry,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
        manifest[name]={'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()}
if temp.stat().st_size>64*mb:raise ValueError('ZIP exceeds BookStark limit')
with zipfile.ZipFile(temp) as z:
    assert z.testzip() is None and len(z.namelist())==len(files)
    assert set(z.namelist())==set(manifest)
temp.replace(target)
single=downloads/(key+'.html')
first,tail=(out/'index.html').read_bytes().split(b'<!--LOCAL-->')
tmp=single.with_suffix('.html.partial')
with tmp.open('wb') as handle:
    handle.write(first)
    for f in files:
        if f.parent==out:continue
        handle.write(('<script type="application/octet-stream" data-type="'+mimes[f.suffix]+'" data-media="'+f.name+'">').encode())
        handle.write(base64.b64encode(f.read_bytes()))
        handle.write(b'</script>')
    handle.write(tail)
tmp.replace(single)
summary={'zip':target.stat().st_size,'html':single.stat().st_size,'count':len(files),'expanded':sum(f.stat().st_size for f in files),
         'digest':hashlib.sha256(target.read_bytes()).hexdigest()}
print(key,json.dumps(summary))
(downloads/(key+'.manifest.json')).write_text(json.dumps({**summary,'entries':manifest},indent=2))
