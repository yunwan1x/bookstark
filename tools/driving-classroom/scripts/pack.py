"""Produce an offline ZIP for BookStark and a direct-open single HTML file."""
from pathlib import Path
import base64,json,hashlib,subprocess,sys,zipfile,re
tool=Path(__file__).resolve().parents[1]
out=tool/'dist'
base=tool.parents[1]/'artifacts'/'driving-classroom'
downloads=base/'downloads'
downloads.mkdir(exist_ok=True,parents=True)
flags=sys.argv[2:]
if flags not in ([],['--debug'],['--cinema']):
    raise ValueError('Use pack.py [name [--debug|--cinema]]')
qa='--debug' in flags
# Direct-open extended films have their own artifact, never a BookStark ZIP.
cinema='--cinema' in flags
if qa:
    downloads=base/'reviews'/'local-builds'
    downloads.mkdir(exist_ok=True,parents=True)
subprocess.run(['node','scripts/build.mjs']+(['--debug'] if qa else []),cwd=tool,check=True)
config=json.loads((out/'tool.json').read_text())
assert config['entry']=='index.html'
assert not any(config['permissions'][k] for k in ('read_files','save_files','socket_tcp'))
key='driving-classroom-'+(sys.argv[1] if len(sys.argv)>1 else config['version'])+('-cinema' if cinema else '')
assert re.fullmatch('[a-zA-Z0-9.-]+',key)
mimes={'.avif':'image/avif','.glb':'model/gltf-binary','.jpg':'image/jpeg','.mp3':'audio/mpeg','.webm':'video/webm','.mp4':'video/mp4','.webp':'image/webp','.png':'image/png'}
files=[out/'tool.json',out/'index.html',out/'NOTICE.txt']+sorted((out/'media').iterdir())
mb=1024**2
manifest={}
for f in files:
    name=f.relative_to(out).as_posix()
    assert f.is_file() and not f.is_symlink()
    if f.parent!=out:
        assert f.suffix in mimes and re.fullmatch('[a-zA-Z0-9_.-]+',f.name)
    manifest[name]={'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
expanded=sum(e['bytes'] for e in manifest.values())
if not cinema:
    assert len(files)<=256 and expanded<=256*mb
    target=downloads/(key+'.zip')
    temp=target.with_suffix('.zip.partial')
    with zipfile.ZipFile(temp,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for f in files:
            assert f.stat().st_size<=64*mb
            name=f.relative_to(out).as_posix()
            entry=zipfile.ZipInfo(name,date_time=(2026,1,1,0,0,0))
            entry.external_attr=0o100644<<16
            z.writestr(entry,f.read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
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
        with f.open('rb') as stream:
            while chunk:=stream.read(3*mb):
                handle.write(base64.b64encode(chunk))
        handle.write(b'</script>')
    handle.write(tail)
tmp.replace(single)
with single.open('rb') as stream:
    html_sha=hashlib.file_digest(stream,'sha256').hexdigest()
summary={'html':single.stat().st_size,'count':len(files),'expanded':expanded,'html_sha256':html_sha}
if not cinema:
    summary.update(zip=target.stat().st_size,digest=hashlib.sha256(target.read_bytes()).hexdigest())
print(key,json.dumps(summary))
(downloads/(key+'.manifest.json')).write_text(json.dumps({**summary,'entries':manifest},indent=2))
