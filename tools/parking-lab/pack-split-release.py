#!/usr/bin/env python3
"""Package a frozen parking-lab web build. Does not build or publish it."""
import argparse
from collections import deque
from hashlib import sha256
from html.parser import HTMLParser
import io
import json
import os
from pathlib import Path, PurePosixPath
import posixpath
import re
import stat
import subprocess
import tempfile
from urllib.parse import urlsplit
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

MIB = 1024 * 1024
ZIP_LIMIT, TOTAL_LIMIT, FILE_LIMIT, ENTRY_LIMIT, MAX_MEMBERS = 64*MIB, 256*MIB, 64*MIB, 20*MIB, 256
LEGACY_HTML_SHA = "4c037337bdb7bcc60afef4f95f8c907bddfa78cf121100a6281006a64c3d8b19"
TOOL_5180_SHA = "fbf66e333cf452e2767c5656528ea8ea132fa40a90427a6a0607d3afa95c410c"
ATTRIBUTION_5203_SHA = "aa5b83d5c3e1e93a9572934111a6d8aba4b9f640a5cf7c701bf2d847f6b8d216"
ATTRIBUTION_5215_SHA = "9ba2c56525968ce8a27703f07e6e90aab690bb54ca46b1df54c660c69f396791"
TOOL_5291_SHA = "eb4a801d87501e9f7cab082e33d07be4980a7504c4a81af33654c983c83050dc"
TOOL_5290_SHA = "3113b6f79c82db8cd4ed2249812d215d3ea432aade140633e5a4f450d95867aa"
TOOL_5280_SHA = "5ab68bcff78f9489a1186dd09cab9fc3685ab7aba5072e80efc625146bb25857"
TOOL_5270_SHA = "6f883e47241bf28b9b27e05057fc6a4909a23ca8ebb3f40f69fcb12c09234be1"
TOOL_5260_SHA = "fea8127174ee608f8abea3ae4b584b6bf64302119b9f4f9da0f36a5a1b3bd593"
ATTRIBUTION_5260_SHA = "7fb62a04a5d7d007dc5042a11a58f916e2ef78bf0e3d799ca8dce42c598c45df"
TOOL_5250_SHA = "5840dc600ecdfaa919ea69bde610a1a71e3b2a8e19cced1e3a3bf8d93b70fc0b"
ATTRIBUTION_5250_SHA = "d19c078361e700459c7e421e148e5e42bc2e9f64b77be3017986cb563e0a0d7d"
TOOL_5240_SHA = "8a50520b25b26d73273624bb6f2840d1d56661fcd29d742ee0972c70b96ebf84"
ATTRIBUTION_5240_SHA = "d19c078361e700459c7e421e148e5e42bc2e9f64b77be3017986cb563e0a0d7d"
TOOL_5230_SHA = "f44b2e2973a0923d8991762ea9a38217a08a7bbad0c4985c559578e4931b81e0"
ATTRIBUTION_5230_SHA = "a84651c1d6bcd325ae4191de2a3d5fb3835698b06e69df8270f35ba130edf66c"
TOOL_5220_SHA = "33dbf55fbf7771457761a7a0cc2811e7f9fcfcdda7074a1d7c6fefa255159074"
TOOL_5216_SHA = "f2c29768e39ca32b0143516cced88c6fbcfe1327dffe36aed9dc613fef6c65ce"
TOOL_5215_SHA = "5426c241289eb58cc3e253876886c5e37292e8134dcf492d6aa4d88bc8feb3e4"
TOOL_5214_SHA = "d7a733929215379792157566c2eb31316357680d4ece52bdd60f52351a1e451a"
TOOL_5213_SHA = "3845786478f951f8462e8a245722e80a587b1101dda50189a850f58448ccbca6"
TOOL_5212_SHA = "8198c110c245201f785bfc23e8c3aa5bdb65739c50898a2d750e4692a267d16a"
TOOL_5211_SHA = "90160525de8174247e3092c1fddbdb0eb2cf98d268561a9f793dd90d874eba43"
TOOL_5210_SHA = "95cee181cc4be5b7d33a22c040e549955352561b6aaa9cbdbf5d489b4f4b8dee"
TOOL_5203_SHA = "b3c2f27515324258557e57814d932da69e9442d1d8b9372866ea5dae0270a02e"
ATTRIBUTION_5202_SHA = "dc0fd9e97353b33739829ca08ed16348a098e31d73abf90fb6f6638ce583b7a3"
TOOL_5202_SHA = "51883bedf8bef8f3265275e4a464bcef669e6befaf79a0ff8dc449ff50c1ff4e"
TOOL_5201_SHA = "d42be5e37e31e2086b0a8515706a5c38988dfc6a1b8d5f7ead8c59ae1ddcc370"
TOOL_5200_SHA = "4c2554992d33ea95bb8bb300243983a092a8903ee3812e41a06035bba80db66c"
TOOL_5190_SHA = "ad4f1d7bf9e9be2f40d93ca2664c03bff03d6376a65c39cb6ed5985df79bac94"
TOOL_5170_SHA = "b48252dcc4ee37e0ed14a630ae168dca4a7a87fd2ed2a9800a5d868845abb3cc"
ATTRIBUTION_5170_SHA = "6940968dbf27df1ecc22950946ac16b0f466b538340d98d85dda4113be855650"
TOOL_5160_SHA = "e7b0afa9a04bf8dbb30b138ebf7b37a95185fda718cfc9dd937e37bcf98ff6d4"
ATTRIBUTION_5160_SHA = "efbeac8306b87163231e47afb17ee2f6585c5e94d520d11827170c0a395e45a2"
TOOL_5150_SHA = "1c144fc9260f986319f3613793a56bcc0386195d0d8ce54d395a12ee0489a22b"
ATTRIBUTION_5150_SHA = "ac66d18189c9247c553aff5275ad18e6373f4ff7514530b0b25cc125768eb153"
TOOL_5140_SHA = "a84b8fb16d7643361259fb3b07fa47d2ab21d71a80ed3d1e460fc50160a381ca"
ATTRIBUTION_5140_SHA = "0b1ceb9591f6adc5e28fb84553429121c9b9c6fabb980c8b1d9ca5e581131ca9"
TOOL_5130_SHA = "6511e66b53543e0c0c6edee0e50d265a6ef12b3c33b7e106a05df2984b704c4a"
ATTRIBUTION_5130_SHA = "11259c4edc564a56b5b3be5934438781e6f33729723c47924d85bb18492674de"
TOOL_5120_SHA = "fcc658a1864cee15f3c21005c5937babe0be4efe722d00b2d54715a28ce46a5f"
ATTRIBUTION_5120_SHA = "e36af6767d5fe14dfa22244c7831557f9a0361d3e8908983e45ca2fbb786f870"
TOOL_5110_SHA = "029329fe51fb9be438bb143364fb5aad7c1b44c8ea2b68ac9c790ef911ba979a"
TOOL_5100_SHA = "80fefdb62b8cfcee951caa84e2626c6f4d51901572ce657253d65f7864274d11"
ATTRIBUTION_5100_SHA = "4038c816be698f844e6fc80db7eb12e513484fdf19eb82976adafc3d4d73ebf2"
TOOL_590_SHA = "a7debbddcf8c7a0cdaf91e30ff5c6380b5044a7317cc781933ea7b910e00a389"
ATTRIBUTION_590_SHA = "8859a84d4d7074449f187f1d41cbe93955edc355056d441ae3f6c058e5d17cae"
TOOL_580_SHA = "31ed6ef4876586f640cb762cb931e715fac3b91e3a02f3e2778cc9439273ed4c"
ATTRIBUTION_580_SHA = "c80c2f141aa49ed4d302eaccc3e4caf25f78ba8e553321a3b32917c584cce8da"
TOOL_570_SHA = "a2827a777cf5acc1c38ab573a439576c36cacd2c8501cede17c20d4deb1bb075"
TOOL_542_SHA = "b9444f2347cc115c119f2f772a8738ec6772b20177c5eb3fe8a304a572fe33ff"
ATTRIBUTION_SHA = "259fbad474e82d531b26d3daf2056ea0a4129040191199357bd223249353bcc9"
MIT_SHA = "8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc"
THREE_VERSION = "0.185.1"
THREE_RUNTIME_SHA = "fddcf8e37ff6fcd956cc3f54f03ab684e428a40a632cbb7bba507dcabf80505d"
HEX = re.compile(r"[a-f0-9]{64}\Z")
NAME = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]*(?:/[A-Za-z0-9_][A-Za-z0-9_.-]*)*\Z")
PATH_SUFFIX = r"(?:m?js|css|json|avif|webp|png|jpe?g|svg|mp3|bin|wasm|woff2?|ttf)"
HASHED_REF = re.compile(r"(['\"])((?:(?:\.{1,2}/)+|/)?(?:assets/)?[a-f0-9]{64}\." + PATH_SUFFIX + r")\1")
JS_REF = re.compile(r"\b(?:from\s*|import\s*(?:\(\s*)?|new\s+URL\s*\()\s*(['\"])([^'\"\s]+)\1")
CSS_REF = re.compile(r"\burl\(\s*(['\"]?)([^)'\"\s]+)\1\s*\)|@import\s*(['\"])([^'\"\s]+)\3", re.I)

def need(ok, reason):
    if not ok:
        raise ValueError(reason)

def digest(data):
    return sha256(data).hexdigest()

def safe(name):
    need(isinstance(name, str) and len(name) <= 512 and NAME.fullmatch(name), "unsafe package path: " + repr(name))
    return name

def read_plain(path, cap):
    path = Path(path)
    need(path.is_file() and not path.is_symlink(), "not a regular input: " + str(path))
    with path.open("rb") as fd:
        data = fd.read(cap+1)
    need(0 < len(data) <= cap, "invalid input size: " + str(path))
    return data

def under(root, name, cap=FILE_LIMIT):
    current = root
    for part in PurePosixPath(safe(name)).parts:
        current = current / part
        need(not current.is_symlink(), "symlink not allowed in staging: " + name)
    return read_plain(current, cap)

def parse_json(body):
    def unique(pairs):
        result = {}
        for k,v in pairs:
            need(k not in result, "duplicate JSON key: " + k)
            result[k]=v
        return result
    return json.loads(body, object_pairs_hook=unique)

class Markup(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.refs = []
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if tag=="base":
            raise ValueError("staging entry must not override the platform resource base")
        keys={"script":["src","data-mesh","data-city-src","data-audio"],"link":["href"],"img":["src"],"source":["src"],"video":["src","poster"],"audio":["src"],"track":["src"]}.get(tag,[])
        for k in keys:
            if a.get(k):
                self.refs.append(a[k])
        if tag in {"img","source"} and a.get("srcset"):
            need(not a["srcset"].startswith("data:"),"data: srcset not part of the split contract")
            self.refs.extend(x.strip().split()[0] for x in a["srcset"].split(",") if x.strip())

def resolve(source, raw, *, optional=False):
    # Runtime APIs are not implicitly packaged. Only known external static syntax
    # gets here; none of the parking release program's static inputs can be external.
    if raw.startswith(("#","data:","blob:")):
        return None
    if optional and raw in {"three"}:
        raise ValueError("unresolved bare Three import in " + source)
    u=urlsplit(raw)
    need(not u.scheme and not u.netloc and not u.path.startswith("/") and not u.query and not u.fragment,
         "non-portable static resource in " + source + ": " + raw)
    return safe(posixpath.normpath(posixpath.join(posixpath.dirname(source), u.path)))

def reference_graph(objects, declared, engine):
    refs={name:set(declared.get(name, [])) for name in objects}
    for name,data in objects.items():
        suffix=PurePosixPath(name).suffix
        if suffix not in {".html",".js",".mjs",".css"}: continue
        content=data.decode("utf-8")
        literals=[m.group(2) for m in HASHED_REF.finditer(content)]
        if suffix==".html":
            p=Markup();p.feed(content);p.close();literals+=p.refs
            need(len(data)<=256*1024,"index.html >256 KiB split budget")
            need(not re.search(r"data:(?:image|application)/[^,;\s]+;base64,[A-Za-z0-9+/]{4096}",content),
                 "large embedded image/model remains in index.html")
        if suffix in {".js",".mjs"}:
            literals.extend(m.group(2) for m in JS_REF.finditer(content)
                            if m.group(2).startswith(("./","../","/","http:","https:")) or m.group(2)=="three")
        if suffix==".css":
            literals.extend(m.group(2) or m.group(4) for m in CSS_REF.finditer(content))
        for raw in literals:
            dest=resolve(name,raw,optional=suffix in {".js",".mjs"})
            if dest: refs[name].add(dest)
        need(refs[name] <= objects.keys(),"resource(s) missing for "+name+": "+", ".join(sorted(refs[name]-objects.keys())))
    # Descriptor-only links on binary/texture assets must have the same constraints.
    for name, links in refs.items():
        need(links <= objects.keys(),"unknown manifest dependency in "+name)
    reachable=set()
    todo=deque(["index.html"])
    while todo:
        name=todo.popleft()
        if name in reachable: continue
        reachable.add(name);todo.extend(refs[name]-reachable)
    need(reachable==objects.keys(),"not reachable from entry: "+", ".join(sorted(objects.keys()-reachable)))
    business={p for p in reachable if p!=engine and PurePosixPath(p).suffix in {".js",".mjs"}}
    need(len(business)>=2,"need multiple business JS modules/chunks, not a single app bundle")
    need(engine in reachable and any(engine in refs[p] for p in business),"application does not import the one engine")
    need(not (refs[engine] & business),"vendor engine cannot depend on application code")
    need(any(PurePosixPath(p).suffix==".css" for p in refs["index.html"]),"entry must link separate CSS")
    need(any(PurePosixPath(p).suffix==".bin" for p in reachable),"no packed model in the asset graph")
    return refs

def record_hash(rec, path):
    k=PurePosixPath(path).stem
    h=rec.get("sha256",rec.get("hash",k))
    need(isinstance(h,str) and HEX.fullmatch(h),"missing asset SHA256: "+path)
    need(not HEX.fullmatch(k) or h==k,"content-address path/hash mismatch: "+path)
    return h

def packing_inputs(args):
    root=args.root.absolute()
    need(root.is_dir() and not root.is_symlink(),"invalid staging root")
    reuse_root=args.reuse_assets_from.absolute() if args.reuse_assets_from else None
    if reuse_root is not None:
        need(reuse_root.is_dir() and not reuse_root.is_symlink() and reuse_root!=root,"invalid reuse input root")
    raw=read_plain(args.inventory,MIB)
    need(digest(raw)==args.inventory_sha,"inventory SHA256 does not match frozen handoff")
    manifest=parse_json(raw)
    desc=manifest if isinstance(manifest,dict) else {}
    rows=desc.get("assets",desc.get("files"))
    need(isinstance(rows,list) and 0<len(rows)<=MAX_MEMBERS-4,"invalid runtime inventory")
    need(desc.get("schema")==1,"unsupported inventory schema")
    entry_desc=desc.get("entry",{})
    if isinstance(entry_desc,str): entry_desc={"path":entry_desc}
    need(isinstance(entry_desc,dict),"invalid entry descriptor")
    entry_path=safe(args.entry or entry_desc.get("path") or "index.html")
    entry_pin=args.entry_sha or entry_desc.get("sha256")
    need(isinstance(entry_pin,str) and HEX.fullmatch(entry_pin),"need frozen entry SHA256")
    entry=under(root,entry_path,ENTRY_LIMIT)
    need(digest(entry)==entry_pin and entry_pin!=LEGACY_HTML_SHA,"entry SHA mismatch or legacy HTML")
    need(entry_desc.get("bytes",len(entry))==len(entry),"entry size differs from inventory")
    engine_desc=desc.get("engine",{})
    if isinstance(engine_desc,str): engine_desc={"path":engine_desc}
    need(isinstance(engine_desc,dict),"invalid engine descriptor")
    stage_engines=[row.get("path") for row in rows if isinstance(row,dict) and row.get("role") in {"engine","vendor-engine","three"}]
    engine=safe(args.engine or engine_desc.get("path") or (stage_engines[0] if len(stage_engines)==1 else None))
    need(desc.get("three_version",engine_desc.get("version"))==THREE_VERSION,"unexpected/unpinned Three.js version")
    origin=desc.get("source",{})
    if not origin and args.source_root:
        repo=args.source_root.absolute()
        def git(*argv):
            return subprocess.check_output(["git","--no-optional-locks","-C",str(repo),*argv],
                                           stderr=subprocess.STDOUT).decode().strip()
        paths=("LICENSE","tools/parking-lab","static/vendor/three/0.185.1","tools/radio/web/sources.js",
               "tools/radio/web/lib/hls.min.js","tools/radio/web/lib/LICENSE")
        need(not git("status","--porcelain=v1","--untracked-files=normal","--",*paths),
             "pin a clean parking/vendor source or supply a reviewed manifest provenance")
        origin={"git_sha":git("rev-parse","HEAD"),"tree":git("rev-parse","HEAD^{tree}"),
                "patch_sha256":digest(b"")}
    need(isinstance(origin,dict) and re.fullmatch(r"[a-f0-9]{40}",str(origin.get("git_sha","")))
         and re.fullmatch(r"[a-f0-9]{40}",str(origin.get("tree","")))
         and HEX.fullmatch(str(origin.get("patch_sha256",""))),"missing frozen git/tree/patch provenance")
    assets={"index.html":entry}; declared={}; roles={}; domains={}; seen={}
    def deps(row):
        v=row.get("imports",row.get("depends_on",[]))
        need(isinstance(v,list),"invalid dependency inventory")
        # Imports use archive-root names in the frozen inventory.
        return {safe(x) for x in v}
    declared["index.html"]=deps(entry_desc)
    for row in rows:
        need(isinstance(row,dict),"invalid inventory row")
        path=safe(row.get("path",row.get("name")))
        need(path.startswith("assets/") and path not in assets,"bad or duplicate asset path: "+path)
        suffix=PurePosixPath(path).suffix
        need(re.fullmatch(r"\."+PATH_SUFFIX,suffix),"unsupported runtime asset type: "+path)
        want=record_hash(row,path)
        local=root/path
        asset_root=(reuse_root if reuse_root is not None and row.get("reused_v1") is True and
                    not local.exists() and not local.is_symlink() else root)
        body=under(asset_root,path)
        need(row.get("bytes",row.get("size"))==len(body) and digest(body)==want,"asset bytes/hash drift: "+path)
        need(want not in seen,"duplicate asset bytes at "+path+" and "+seen.get(want,""))
        seen[want]=path;assets[path]=body
        role=row.get("role","engine" if path==engine else "unspecified")
        need(isinstance(role,str) and len(role)<=160,"invalid asset role: "+path)
        roles[path]=role
        domain=row.get("domains",row.get("domain",row.get("groups",[])))
        if isinstance(domain,str): domain=[domain]
        need(isinstance(domain,list) and all(isinstance(v,str) and len(v)<=100 for v in domain),
             "invalid domain inventory for "+path)
        if domain: domains[path]=domain
        declared[path]=deps(row)
    need(engine in assets and PurePosixPath(engine).suffix in {".mjs",".js"},"engine must be a staged JS module")
    need([p for p,r in roles.items() if r in {"engine","vendor-engine","three"}]==[engine]
         or roles[engine]=="unspecified" and not any(r in {"engine","vendor-engine","three"} for r in roles.values()),
         "inventory must name one engine, not multiple")
    need(digest(assets[engine])==THREE_RUNTIME_SHA,"changed Three.js output; approve an updated engine lock first")
    refs=reference_graph(assets,declared,engine)
    tool=read_plain(args.tool_json,16*1024)
    # Includes complete third-party license texts, including OFL 1.1.
    attr=read_plain(args.attribution,20*1024)
    lic=read_plain(args.three_mit,1081)
    version_line = re.compile(rb'(?m)^  "version": "[0-9A-Za-z.+-]+",\n')
    expected = None
    for number, tool_hash, attr_hash in (
        (b'5.29.1', TOOL_5291_SHA, ATTRIBUTION_5260_SHA),
        (b'5.29.0', TOOL_5290_SHA, ATTRIBUTION_5260_SHA),
        (b'5.28.0', TOOL_5280_SHA, ATTRIBUTION_5260_SHA),
        (b'5.27.0', TOOL_5270_SHA, ATTRIBUTION_5260_SHA),
        (b'5.26.0', TOOL_5260_SHA, ATTRIBUTION_5260_SHA),
        (b'5.25.0', TOOL_5250_SHA, ATTRIBUTION_5250_SHA),
        (b'5.24.0', TOOL_5240_SHA, ATTRIBUTION_5240_SHA),
        (b'5.23.0', TOOL_5230_SHA, ATTRIBUTION_5230_SHA),
        (b'5.22.0', TOOL_5220_SHA, ATTRIBUTION_5215_SHA),
        (b'5.21.6', TOOL_5216_SHA, ATTRIBUTION_5215_SHA),
        (b'5.21.5', TOOL_5215_SHA, ATTRIBUTION_5215_SHA),
        (b'5.21.4', TOOL_5214_SHA, ATTRIBUTION_5203_SHA),
        (b'5.21.3', TOOL_5213_SHA, ATTRIBUTION_5203_SHA),
        (b'5.21.2', TOOL_5212_SHA, ATTRIBUTION_5203_SHA),
        (b'5.21.1', TOOL_5211_SHA, ATTRIBUTION_5203_SHA),
        (b'5.21.0', TOOL_5210_SHA, ATTRIBUTION_5203_SHA),
        (b'5.20.3', TOOL_5203_SHA, ATTRIBUTION_5203_SHA),
        (b'5.20.2', TOOL_5202_SHA, ATTRIBUTION_5202_SHA),
        (b'5.20.1', TOOL_5201_SHA, ATTRIBUTION_5170_SHA),
        (b'5.20.0', TOOL_5200_SHA, ATTRIBUTION_5170_SHA),
        (b'5.19.0', TOOL_5190_SHA, ATTRIBUTION_5170_SHA),
        (b'5.18.0', TOOL_5180_SHA, ATTRIBUTION_5170_SHA),
        (b'5.17.0', TOOL_5170_SHA, ATTRIBUTION_5170_SHA),
        (b'5.16.0', TOOL_5160_SHA, ATTRIBUTION_5160_SHA),
        (b'5.15.0', TOOL_5150_SHA, ATTRIBUTION_5150_SHA),
        (b'5.14.0', TOOL_5140_SHA, ATTRIBUTION_5140_SHA),
        (b'5.13.0', TOOL_5130_SHA, ATTRIBUTION_5130_SHA),
        (b'5.12.0', TOOL_5120_SHA, ATTRIBUTION_5120_SHA),
        (b'5.11.0', TOOL_5110_SHA, ATTRIBUTION_5100_SHA),
        (b'5.10.0', TOOL_5100_SHA, ATTRIBUTION_5100_SHA),
        (b'5.9.0', TOOL_590_SHA, ATTRIBUTION_590_SHA),
        (b'5.8.0', TOOL_580_SHA, ATTRIBUTION_580_SHA),
        (b'5.7.0', TOOL_570_SHA, ATTRIBUTION_SHA),
        (b'5.4.2', TOOL_542_SHA, ATTRIBUTION_SHA),
    ):
        normalized, replacements = version_line.subn(b'  "version": "'+number+b'",\n',tool)
        if replacements == 1 and digest(normalized) == tool_hash:
            expected = attr_hash
            break
    need(expected is not None,"tool.json differs from verified metadata beyond the version field")
    need(digest(attr)==expected,"attribution does not match the verified tool metadata")
    need(len(lic)==1081 and digest(lic)==MIT_SHA,"not the exact repository Three.js 0.185.1 MIT notice")
    metadata=parse_json(tool)
    version=args.version or metadata.get("version","")
    need(metadata.get("entry")=="index.html" and
         re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[A-Za-z0-9.-]+)?",version),
         "invalid version or entry")
    metadata["version"]=version
    tool=version_line.sub(('  "version": "'+version+'",\n').encode(),tool)
    assets.update({"tool.json":tool,"ATTRIBUTION.md":attr,"licenses/three-MIT.txt":lic})
    return assets,{"input_sha256":args.inventory_sha,"entry_input_sha256":entry_pin,"tool_version":metadata["version"],
                   "engine":{"path":engine,"version":THREE_VERSION,"sha256":digest(assets[engine])},
                   "dependencies":{k:sorted(v) for k,v in sorted(refs.items())},"roles":roles,
                   "domains":domains,"source":origin,"includes_original_attribution":True,"runtime_qa":"not-run"}

def archive(fileobj, objects):
    need(0 < len(objects) <= MAX_MEMBERS,"market member limit")
    need(sum(map(len,objects.values()))<=TOTAL_LIMIT,"market expanded size limit")
    with ZipFile(fileobj,"w",compression=ZIP_DEFLATED,compresslevel=6,allowZip64=False) as out:
        for name in sorted(objects):
            safe(name)
            data=objects[name]
            need(0<len(data)<=(ENTRY_LIMIT if name=="index.html" else FILE_LIMIT),"member size exceeds market limit")
            z=ZipInfo(name,(1980,1,1,0,0,0));z.create_system=3;z.external_attr=(stat.S_IFREG|0o644)<<16
            out.writestr(z,data,compress_type=ZIP_DEFLATED,compresslevel=6)
    need(fileobj.tell()<=ZIP_LIMIT,"market compressed size limit")

def verify(fileobj, objects):
    infos=[]
    with ZipFile(fileobj,"r") as check:
        need(check.namelist()==sorted(objects),"unexpected, duplicate or missing ZIP members")
        for item in check.infolist():
            ok=stat.S_ISREG(item.external_attr>>16) and not item.is_dir()
            name=item.filename;data=check.read(name)
            need(ok and data==objects[name] and item.file_size==len(data),"ZIP readback mismatch for "+name)
            infos.append({"path":name,"bytes":len(data),"compressed_bytes":item.compress_size,"sha256":digest(data)})
    return infos

def publish_local(target, objects):
    need(target.suffix==".zip" and target.parent.is_dir() and not target.parent.is_symlink(),
         "output must be a new .zip in an existing regular directory")
    need(not target.exists() and not target.is_symlink(),"refusing to overwrite "+str(target))
    name=None
    try:
        with tempfile.NamedTemporaryFile(dir=target.parent,prefix="."+target.name+".pending.",delete=False) as out:
            name=Path(out.name)
            archive(out,objects);out.flush();os.fsync(out.fileno())
        with name.open("rb") as wrapped:
            members=verify(wrapped,objects)
            wrapped.seek(0);zip_hash=sha256()
            while block:=wrapped.read(MIB): zip_hash.update(block)
        size=name.stat().st_size
        os.link(name,target)  # fails if the requested path appeared during the build
        fd=os.open(target.parent,os.O_RDONLY|os.O_DIRECTORY)
        try: os.fsync(fd)
        finally: os.close(fd)
        return {"zip_bytes":size,"zip_sha256":zip_hash.hexdigest(),
                "unpacked_bytes":sum(x["bytes"] for x in members),"members":members}
    finally:
        if name is not None: name.unlink(missing_ok=True)

def self_test():
    images={"assets/tex.webp":b"RIFF-test-data", "assets/car.bin":b"signed synthetic", "assets/coach.mp3":b"audio fixture"}
    sample={"index.html":b'<link rel="stylesheet" href="./assets/app.css"><script type="module" src="./assets/main.mjs"></script>'
                         b'<script type="application/json" data-audio="assets/coach.mp3">{}</script>',
            "assets/app.css":b'body{background:url("./tex.webp")}',"assets/main.mjs":b'import {a} from "./engine.mjs";import "./chunks/drive.mjs";',
            "assets/engine.mjs":b'export const a=1;', "assets/chunks/drive.mjs":b'const car=new URL("../car.bin", import.meta.url);', **images}
    e="assets/engine.mjs"
    assert len(reference_graph(sample,{},e))==len(sample)
    good=io.BytesIO();archive(good,sample);a=good.getvalue()
    other=io.BytesIO();archive(other,sample);assert other.getvalue()==a
    assert len(verify(good,sample))==len(sample)
    def rejects(action):
        try: action()
        except ValueError: return
        raise AssertionError("bad fixture passed")
    for required in ("assets/car.bin","assets/coach.mp3"):
        rejects(lambda:reference_graph({p:b for p,b in sample.items() if p!=required},{},e))
    rejects(lambda:reference_graph({**sample,"assets/app.css":b"body{background:url(/tex.webp);}"},{},e))
    rejects(lambda:reference_graph({**sample,"assets/main.mjs":b'import "three";'},{},e))
    rejects(lambda:reference_graph({**sample,"index.html":b'<base href="/"><script src="./assets/main.mjs"></script>'},{},e))
    rejects(lambda:reference_graph({**sample,"assets/orphan.bin":b"orphan"},{},e))
    rejects(lambda:safe("../not-in-package"))
    rejects(lambda:verify(good,{**sample,"assets/car.bin":b"altered"}))
    print("fixture only: varied module graph, repeatable ZIP, 8 rejection guards; no application or market runtime tested")

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--self-test",action="store_true")
    p.add_argument("--root",type=Path,help="staging root containing entry and relative assets/")
    p.add_argument("--inventory",type=Path,help="frozen staging inventory JSON")
    p.add_argument("--reuse-assets-from",type=Path,help="optional ordinary read-only object root for inventory records explicitly marked reused_v1")
    p.add_argument("--inventory-sha")
    p.add_argument("--source-root",type=Path,help="derive missing provenance from a clean committed source checkout")
    p.add_argument("--entry",help="staging entry source filename (archive name is always index.html)")
    p.add_argument("--entry-sha",help="entry SHA, if not in the inventory")
    p.add_argument("--engine",help="staging engine path, if not in the inventory")
    p.add_argument("--tool-json",type=Path)
    p.add_argument("--attribution",type=Path)
    p.add_argument("--three-mit",type=Path)
    p.add_argument("--version",help="optional explicit trial version; default keeps the source manifest version")
    p.add_argument("--out",type=Path)
    args=p.parse_args()
    if args.self_test:
        self_test();return
    for field in ("root","inventory","inventory_sha","tool_json","attribution","three_mit","out"):
        if not getattr(args,field): p.error("required: --"+field.replace("_","-"))
    try:
        objects,report=packing_inputs(args)
        report.update(publish_local(args.out.absolute(),objects))
    except (OSError,ValueError,subprocess.CalledProcessError) as err:
        p.exit(1,str(err)+"\n")
    print(json.dumps(report,sort_keys=True,ensure_ascii=False,indent=2))
if __name__=="__main__":
    main()
