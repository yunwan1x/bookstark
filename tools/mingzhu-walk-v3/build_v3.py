#!/usr/bin/env python3
"""Assemble the local BookStark game package from the bundled base and current 3.x sources."""
import argparse
import base64
import json
from pathlib import Path
import re
import shutil
import tempfile
import os
import subprocess
import zipfile

from scripts.sources import expand_entry, read_source, stage_modules
from scripts.build_pool_map import fit_junctions
from scripts.build_zoo_map import fit_zoo_roads
from scripts.build_dashu_map import join_changjiang_carriageways
from scripts.pack_maps import pack_map, pack_placements

ROOT = Path(__file__).resolve().parent
BASE = ROOT / "base"
SOURCE = ROOT / "src"
RELEASE = ROOT / "release"
VERSION = "3.138.190"


def engine_assets():
    engine = (BASE / "engine.js").read_text()
    match = re.search(r'Jt.toByteArray\(`([a-zA-Z0-9+/=]{100000,})`\).buffer', engine)
    if not match:
        raise ValueError("Could not identify the physics engine WASM")
    wasm = base64.b64decode(match[1])
    (RELEASE / "assets" / "physics.wasm").write_bytes(wasm)
    loader = """(yield fetch(new URL('./assets/physics.wasm',import.meta.url)).then(response=>{
  if(!response.ok)throw Error('街区碰撞数据加载失败');
  return response.arrayBuffer();
}))"""
    (RELEASE / "engine.js").write_text(engine[:match.start()] + loader + engine[match.end():])


def build_game():
    for texture in ("cloud-field.webp", "ground-cover.webp"):
        shutil.copyfile(SOURCE / "assets" / texture, RELEASE / "assets" / texture)
    game = expand_entry("core/game.js.in")
    subprocess.run(["node", "--check", "--input-type=module"], input=game, text=True, check=True)
    (RELEASE / "game.js").write_text(game)


def build_gameplay():
    game = expand_entry("gameplay/gameplay.js.in")
    target = RELEASE / "gameplay.js"
    target.write_text(game)
    if shutil.which("bun"):
        # Preserve shared imports, including the singleton fleet catalogue.
        compact = subprocess.check_output(
            ["bun","build","./gameplay.js","--target=browser","--minify","--external=./*"],cwd=RELEASE)
        target.write_bytes(compact)


def build_audio():
    folder = SOURCE / "audio"
    cues = json.loads((folder / "voices.json").read_text())
    bank = base64.b64encode((folder / "voices.mp3").read_bytes()).decode("ascii")
    audio = read_source("audio.js").replace("/* voice-index */{}", json.dumps(cues, ensure_ascii=False))
    (RELEASE / "audio.js").write_text(audio.replace("VOICE_MP3_BASE64", bank))


def build_interface():
    (RELEASE / "index.html").write_text(expand_entry("ui/index.html.in"))
    styles = ("base.css", "interface.css", "view-guide.css")
    (RELEASE / "style.css").write_text("\n".join(map(read_source, styles)))


def bundle_scenes():
    """Join entry-only modules without duplicating shared state or changing game.js bindings."""
    if not shutil.which("bun"):
        (RELEASE / "scenes.js").unlink(missing_ok=True)
        return
    entry = RELEASE / "game.js"
    game = entry.read_text()
    modules = {p.name:p for p in RELEASE.glob("*.js") if p != entry}
    refs = re.compile(r"""['"]\./([\w-]+[.]js)['"]""")
    dependencies = {name: set(refs.findall(module.read_text()))
                    for name, module in modules.items() if name != "scenes.js"}
    shared = set().union(*dependencies.values())
    # Retain independent entry points used by the map and scene inspection tools.
    standalone = {"audio.js","gameplay.js","olympic-stadium.js","street-lighting.js","ad-art.js",
                  "bridge-weather.js","neighborhood-scenes.js","city-commerce.js","intersection-life.js"}
    shared.update(standalone)
    imports = re.compile(r"^import (\{[^}]+\}) from '(\./[\w-]+[.]js)';$",re.M)
    selected = [(bindings,source) for bindings,source in imports.findall(game) if source[2:] not in shared]
    if not selected:
        return
    # Keep the ZIP within BookStark's file limit. Inline only leaf modules
    # whose callers are all included in this bundle. Preserve shared imports.
    roots = {source[2:] for _, source in selected}
    external = standalone | set(refs.findall(game))
    for name, deps in dependencies.items():
        if name not in roots:
            external.update(deps)
    leaves = {name for name in shared - external if dependencies.get(name) == set()}
    # Inline small consumer-only helpers while their shared dependencies
    # (district state and official metro data) keep a single owner.
    leaves.update(n for n in {"street-detail-art.js","station-wayfinding.js"} & (shared - external)
                  if dependencies[n] <= shared)
    shared.difference_update(leaves)
    combined = RELEASE / "scenes.js"
    script = "".join(f"export {bindings} from '{source}';\n" for bindings,source in selected)
    with tempfile.NamedTemporaryFile(mode="w",suffix=".js",dir=RELEASE) as builder:
        builder.write(script)
        builder.flush()
        subprocess.run(["bun","build",builder.name,"--target=browser","--minify","--outfile",str(combined),
                        *["--external=./"+name for name in sorted(shared)]],cwd=RELEASE,check=True,stdout=subprocess.DEVNULL)
    def redirect(match):
        if match[2][2:] in roots:
            return f"import {match[1]} from './scenes.js';"
        return match[0]

    game = imports.sub(redirect, game)
    for name in roots:
        modules[name].unlink()
    for name in leaves:
        modules[name].unlink()
    entry.write_text(game)


def write_manifest(version):
    manifest = json.loads((BASE / "manifest.template.json").read_text())
    manifest['permissions']['network']=True
    manifest.update(
        version=version,
        description="走访合肥明珠广场、天鹅湖、淮河路、逍遥津、大蜀山、翡翠湖、骆岗公园和罍街。可开车听广播、骑车、乘公交地铁、逛场馆，从合肥西站东广场步行进站，也能在骆岗登机观景和驾驶客机。",
        notes="桃花店站前广场可观看合武绕行线上的游戏货列：一台货运机车牵引三节罐车，在原股道上双向运行，在区间两端停稳换灯，再沿原路返回。原有站内机车体验和轨道保留。",
    )
    (RELEASE / "tool.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


def bundle(version):
    write_manifest(version)
    delivered = ROOT / f"bookstark-mingzhu-walk-{version}.zip"
    # Keep the previous archive readable while assembling and compressing its replacement.
    with tempfile.TemporaryDirectory(dir=ROOT, prefix=".package-") as tmp:
        candidate = Path(tmp) / delivered.name
        with zipfile.ZipFile(candidate, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            for file in sorted(RELEASE.rglob("*")):
                if file.is_file():
                    name = file.relative_to(RELEASE).as_posix()
                    member = zipfile.ZipInfo(name, date_time=(2026, 12, 10, 0, 0, 0))
                    member.compress_type = zipfile.ZIP_DEFLATED
                    archive.writestr(member, file.read_bytes(), compresslevel=9)
        if not os.getenv("MZ_QUICK") and shutil.which("7z"):
            staging = Path(tmp) / "content"
            shutil.copytree(RELEASE, staging)
            members = sorted(p.relative_to(staging).as_posix() for p in staging.rglob("*") if p.is_file())
            for member in members:
                os.utime(staging / member, (1796860800, 1796860800))
            packed = Path(tmp) / "deflate.zip"
            subprocess.run(["7z", "a", "-tzip", "-mm=Deflate", "-mx=9", "-mfb=258",
                            "-mpass=12", "-mtc=off", str(packed), *members],
                           cwd=staging, stdout=subprocess.DEVNULL, check=True)
            if packed.stat().st_size < candidate.stat().st_size:
                packed.replace(candidate)
        if advzip := (not os.getenv("MZ_QUICK") and shutil.which("advzip")):
            packed = Path(tmp) / "recompressed.zip"
            shutil.copyfile(candidate, packed)
            result = subprocess.run([advzip, "-z", "-4", "-i", "6", str(packed)],
                                    stdout=subprocess.DEVNULL, check=False)
            if result.returncode == 0 and packed.stat().st_size < candidate.stat().st_size:
                packed.replace(candidate)
        # Mirrored from source/internal/toolpackage/package.go (MaxFiles).
        with zipfile.ZipFile(candidate) as archive:
            count = len(archive.infolist())
            if count > 256:
                raise ValueError(f"BookStark allows 256 files, found {count}. Check scene bundling and Bun.")
        candidate.replace(delivered)
    print(f"{delivered.name} ({delivered.stat().st_size:,} bytes)")


def compile_scripts(only=None, embedded_inputs=None):
    with tempfile.TemporaryDirectory() as folder:
        stage_modules(Path(folder))
        _compile_scripts(Path(folder), only, embedded_inputs)


def _compile_scripts(staged, only, embedded_inputs):
    """Common Bun pipeline for a full build or selected pre-merge output names."""
    if shutil.which("bun"):
        modules = [p for p in sorted(staged.glob("*.js")) if p.name != "integration.js" and
                   ((RELEASE / p.name).is_file() if only is None else p.name in only)]
        if modules:
            subprocess.run(["bun","build","--target=browser","--minify","--external","./*","--outdir",str(RELEASE),
                            *["./"+p.name for p in modules]],cwd=staged,stdout=subprocess.DEVNULL,check=True)

        def combine(name, external):
            if only is not None and name not in only:
                return
            # For a preview seed record actual transitive inputs, not just the
            # named helper: some (e.g. metro-kit) import other inline modules.
            cmd = ["bun", "build", "./"+name, "--target=browser", "--minify",
                   *["--external="+p for p in external], "--outfile", str(RELEASE/name)]
            with tempfile.TemporaryDirectory() as temp:
                meta = Path(temp) / "inputs.json"
                if embedded_inputs is not None:
                    cmd.append("--metafile="+str(meta))
                subprocess.run(cmd, cwd=staged, stdout=subprocess.DEVNULL, check=True)
                if embedded_inputs is not None:
                    embedded_inputs[name] = sorted(json.loads(meta.read_text())["inputs"])

        # Keep the new catalogs inside the consumer modules. Share the
        # renderer, clock, map and material caches across bundle boundaries.
        for entry, embedded in (("station-details","station-restroom"),("station-hall","station-security"),("district-mods","precinct-kits"),("tenants","market-mix"),("building-life","frontage-plan"),("metro-art", "metro-kit"), ("shared-cycles", "mobility-kit"), ("cyclists", "rider-districts"), ("roof-profile", "estate-kit"), ("building-plan", "home-kit"), ("room-furniture", "interior-parts"), ("city-rooms", "facility-annex"), ("cycle-bays", "connection-bays"), ("swan-traffic", "jingkai-fleet"), ("pedestrian-links", "footfall-pilot"), ("elevated-signs", "elevated-fleet"), ("street-life", "city-sidewalk-animals"), ("rolling-stock", "paihe-auto-loading"), ("hub-kit", "paihe-rail-level"),
                                ("infill-transport","hefei-north-hsr-pair")):
            files = [staged / (n + ".js") for n in (entry, embedded)]
            extras = {"swan-traffic":["city-ground-fleet"],"pedestrian-links":["city-footfall"],"building-plan":["facility-plan","decor-styles"],
                      "room-furniture":["facility-parts","decor-details"],
                      "city-rooms":["room-surfaces","museum-art","museum-catalog"],
                      "rolling-stock":["hefei-north-freight","hefei-north-shunt"],
                      "infill-transport":["hefei-xin-lixin-service","hefei-taodong-west-service","hefei-feidong-yunhewan-freight","hefei-taohuadian-freight","hefei-changanji-passenger"]}
            files.extend(staged / (name+".js") for name in extras.get(entry,()))
            if only is not None and files[0].name not in only:
                continue
            deps = set(re.findall(r"from '(\./[\w-]+\.js)'", "\n".join(f.read_text() for f in files)))
            deps.difference_update("./"+p.name for p in files[1:])
            if entry == "rolling-stock":
                # Reuse the tiny commuter mesh factory, not the other road actor systems.
                deps.discard("./jingkai-fleet.js")
                deps.add("./street-navigation.js")
            if entry == "shared-cycles":
                deps.discard("./two-wheel.js")
            if entry == "metro-art":
                deps -= {"./metro-passage.js", "./metro-guide.js"}
                deps.add('./daily-life.js')
            combine(files[0].name, sorted(deps))
            for part in files[1:]:
                (RELEASE / part.name).unlink(missing_ok=only is not None)
        # Keep a single shared fleet identity and shader cache across renderers.
        combine("fleet-art.js", ["./city-kit.js", "./texture-image.js"])
        # Inline only the pure controller. Keep the shared pedestrian and
        # traffic modules external to avoid duplicate clocks or asset state.
        deps = re.findall(r"from '(\./[\w-]+\.js)'", read_source("junction-signals.js"))
        combine("junction-signals.js", [p for p in deps if p != "./signal-plan.js"])
    for file, name, scales in (
        ("street-equipment-sites.js", "equipmentSites", [10, 10, 1000, 0]),
        ("street-locations.js", "roadSigns", [10, 10, 1000, 0, 0, 0]),
        ("street-families.js", "familyPaths", [100, 100, 100000, 100, 0]),
        ("civic-sites.js", "civicSites", [10, 10, 1000, 0, 0]),
        ("retail-streets.js", "retailStreets", [100, 100, 10000, 100]),
        ("courier-streets.js", "courierStreets", [100, 100, 100000, 100, 100]),
        ("order-stops.js", "orderStops", [100, 100, 100000, 0, 1]),
    ):
        if only is not None and file not in only:
            continue
        (RELEASE / file).write_text(pack_placements((staged / file).read_text(), name, scales))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-deps", type=Path, help="Folder containing installed glTF Transform 4.2 and meshoptimizer dependencies")
    parser.add_argument("--no-zip", action="store_true", help="Prepare a reusable world for preview_v3.py; do not write or optimize a ZIP")
    args = parser.parse_args()
    if args.no_zip:
        from preview_v3 import fingerprints, save_cache
        if args.model_deps or os.getenv("MZ_DRIVE_CORE") or not shutil.which("bun"):
            parser.error("--no-zip requires Bun, prebuilt models and the complete world")
        prepared = fingerprints()
    (RELEASE / "assets").mkdir(parents=True, exist_ok=True)
    # The repository ships the five optimized GLBs and decoder so that
    # a clean build needs neither a previous release nor an asset download.
    cached = ROOT / "prebuilt"
    if cached.is_dir():
        if not args.model_deps:
            shutil.copytree(cached, RELEASE, dirs_exist_ok=True)
        else:
            shutil.copyfile(cached / "CITY-ASSET-LICENSE.txt", RELEASE / "CITY-ASSET-LICENSE.txt")
    if args.model_deps:
        subprocess.run(
            ["node", str(ROOT / "scripts" / "optimize-models.mjs"), str(args.model_deps),
             str(ROOT / "assets" / "models"), str(BASE / "assets"), str(RELEASE)], check=True,
        )
    if not (RELEASE / "assets" / "chapel.glb").exists():
        parser.error("Run with --model-deps to build the compact GLB files")
    for name in ("district", "footprints", "routes", "site-map", "terrain"):
        source = (BASE / "assets" / (name + ".json")).read_bytes()
        if name == "district":
            district = json.loads(source)
            # The mall frontage is 欧风北街, not the adjoining north–south 欧风东街.
            # https://www.thepaper.cn/newsDetail_forward_22113391 (步仙路 to 欧风东街)
            # https://feng.ifeng.com/c/8xAgNeSax3w (金寨路 junction, October 2026)
            frontage, = (r for r in district["features"] if r[:2] == ["road", "1209430387"])
            frontage[2] = "欧风北街"
            # A purpose-built Pavilion replaces the generic extrusion, but keeps
            # its site-map POI and nearby buildings. The scene owns its collider.
            pavilion = lambda row: row[0] == "building" and str(row[1]) == "333027581"
            if sum(pavilion(row) for row in district["features"]) != 1:
                raise ValueError("Missing or duplicate Huiyuan Expo Pavilion footprint")
            district["features"] = [row for row in district["features"] if not pavilion(row)]
            swan = json.loads((SOURCE / "assets/swan-map.json").read_text())
            district["features"].extend(swan["features"])
            district["roadDetails"].update(swan["roadDetails"])
            district["buildingLevels"].update(swan["buildingLevels"])
            district["swanMap"] = {key: value for key, value in swan.items()
                                   if key not in ("features", "roadDetails", "buildingLevels")}
            culture = json.loads((SOURCE / "assets/culture-park.json").read_text())
            replaced = {key for layer in ("buildings", "pools", "paving", "trails") for key in culture[layer]}
            replaced.add("318705767")
            district["features"] = [row for row in district["features"] if row[1] not in replaced]
            for key in replaced:
                district["roadDetails"].pop(key, None)
                district["buildingLevels"].pop(key, None)
            district["cultureMap"] = culture
            feicui = json.loads((SOURCE / "assets/feicui-map.json").read_text())
            district["features"].extend(feicui.pop("features"))
            district["roadDetails"].update(feicui.pop("roadDetails"))
            district["buildingLevels"].update(feicui.pop("buildingLevels"))
            district["ecology"]["surfaces"] = [row for row in district["ecology"]["surfaces"] if row[0] != "r1300837"]
            district["feicuiMap"] = feicui
            qingyuan = json.loads((SOURCE / "assets/qingyuan-map.json").read_text())
            replaced = {"596492242", "486295750", "486296718", "474264258"}
            district["features"] = [row for row in district["features"] if str(row[1]) not in replaced]
            district["features"].extend(qingyuan.pop("features"))
            district["roadDetails"].update(qingyuan.pop("roadDetails"))
            district["buildingLevels"].update(qingyuan.pop("buildingLevels"))
            district["qingyuanMap"] = qingyuan
            nanyan = json.loads((SOURCE / "assets/nanyan-map.json").read_text())
            replaced = {"89764855", *nanyan["ponds"]}
            district["features"] = [row for row in district["features"] if str(row[1]) not in replaced]
            water_shapes = {"r10098285", *("w" + key for key in replaced)}
            district["ecology"]["surfaces"] = [row for row in district["ecology"]["surfaces"]
                if row[0] not in water_shapes]
            district["features"].extend(nanyan.pop("features"))
            district["roadDetails"].update(nanyan.pop("roadDetails"))
            district["buildingLevels"].update(nanyan.pop("buildingLevels"))
            district["nanyanMap"] = nanyan
            luogang = json.loads((SOURCE / "assets/luogang-map.json").read_text())
            district["features"].extend(luogang.pop("features"))
            district["roadDetails"].update(luogang.pop("roadDetails"))
            district["buildingLevels"].update(luogang.pop("buildingLevels"))
            district["luogangMap"] = luogang
            south = json.loads((SOURCE / "assets/hefei-south-map.json").read_text())
            district["features"].extend(south.pop("features"))
            district["roadDetails"].update(south.pop("roadDetails"))
            district["buildingLevels"].update(south.pop("buildingLevels"))
            district["southMap"] = south
            leijie = json.loads((SOURCE / "assets/leijie-map.json").read_text())
            district["features"].extend(leijie.pop("features"))
            district["roadDetails"].update(leijie.pop("roadDetails"))
            district["buildingLevels"].update(leijie.pop("buildingLevels"))
            district["leijieMap"] = leijie
            dashu = json.loads((SOURCE / "assets/dashu-map.json").read_text())
            zoo = json.loads((SOURCE / "assets/zoo-map.json").read_text())
            fit_zoo_roads(dashu, zoo)
            dashu["zoo"] = zoo
            district["features"].extend(dashu.pop("features"))
            district["roadDetails"].update(dashu.pop("roadDetails"))
            district["buildingLevels"].update(dashu.pop("buildingLevels"))
            district["dashuMap"] = dashu
            botanic = json.loads((SOURCE / "assets/botanic-map.json").read_text())
            fit_junctions(botanic)
            botanic["pool"] = json.loads((SOURCE / "assets/pool-map.json").read_text())
            district["features"].extend(botanic.pop("features"))
            district["roadDetails"].update(botanic.pop("roadDetails"))
            district["buildingLevels"].update(botanic.pop("buildingLevels"))
            district["botanicMap"] = botanic
            old = json.loads((SOURCE / "assets/old-town-map.json").read_text())
            # The museum from this surveyed footprint has a tiled facade and its own doorway.
            district["features"].extend(row for row in old.pop("features") if str(row[1]) != "1461698904")
            district["roadDetails"].update(old.pop("roadDetails"))
            district["buildingLevels"].update(old.pop("buildingLevels"))
            district["oldTownMap"] = old
            join_changjiang_carriageways(district["features"])
            fill = json.loads((ROOT / "infill/ground.json").read_text())
            district["features"].extend(fill.pop("roads"))
            district["roadDetails"].update(fill.pop("details"))
            fill["guidance"] = json.loads((ROOT / "infill/guide-data.json").read_text())
            fill["regional"] = json.loads((ROOT / "infill/regional.json").read_text())
            fill["transport"] = json.loads((ROOT / "infill/transport.json").read_text())
            fill.update(json.loads((ROOT / "infill/routes.json").read_text()))
            blocks = json.loads((ROOT / "infill/blocks.json").read_text())
            fill["districts"] = {k:v for k,v in blocks.items() if k!="doors"}
            retail_plan = json.loads((ROOT / "infill/streetscape.json").read_text())
            fill["districts"].update(walks=retail_plan["walks"], arcades=retail_plan["arcades"], refit=retail_plan["refit"])
            fill["districts"]["facilities"] = json.loads((ROOT / "infill/facility-lots.json").read_text())
            fill["districts"]["context"] = json.loads((ROOT / "infill/street-context.json").read_text())
            district["infill"] = fill
            from scripts.pack_streets import compile_sections
            # Reuse the original MZ03 outlines on foot. Each new bridge has a
            # single height profile shared by traffic, collision and the mesh.
            if not os.getenv("MZ_DRIVE_CORE"):
                outer = json.loads((ROOT / "infill/outer.json").read_bytes())
                transit = fill["transport"]
                profiles = outer.pop("profiles")
                for deck in transit["decks"]:
                    if deck[0] in profiles:
                        deck[-1] = profiles[deck[0]]
                transit["decks"].extend(outer.pop("extra"))
                transit["access"].update(outer.pop("access"))
                fill["outer"] = outer
            from scripts.bridge_clearance import separate_road_decks
            from scripts.bridge_piers import correct_deck_piers
            from scripts.parallel_bridge_fit import fit_parallel_landing
            surface_ways = [*district["features"], *fill.get("outer", {}).get("roads", [])]
            raised = separate_road_decks(fill["transport"], surface_ways)
            fit_parallel_landing(fill["transport"], surface_ways)
            correct_deck_piers(fill["transport"], raised)
            compile_sections(district,report=os.getenv("MZ_ROAD_REPORT"))
            from scripts.pack_swan_in77 import split_swan_in77
            split_swan_in77(district)
            shutil.copyfile(ROOT / "infill/flight.bin", RELEASE / "assets/hefei-air.bin")
            source = json.dumps(district, ensure_ascii=False, separators=(",", ":")).encode()
        if name == "site-map":
            sites = json.loads(source)
            estate = next(site for site in sites if site["source"] == "way/846186629")
            wayfinding = json.loads((SOURCE / "assets" / "runyuan-wayfinding.json").read_text())
            for block in wayfinding["additionalBlocks"]:
                estate["blocks"].append({**block, "name": f"华地·润园-{block['number']}栋", "source": "腾讯地图楼栋标注"})
            entrances = {number: pose for number, *pose in wayfinding["doors"]}
            estate["blocks"].sort(key=lambda block: block["number"])
            assert len(entrances) == len(estate["blocks"]) == 24
            roofs = {item["id"]: item for item in json.loads((BASE / "assets" / "footprints.json").read_bytes())
                     if item["site"] == "846186629"}
            for block in estate["blocks"]:
                block["entrance"] = entrances[block["number"]]
                roof = roofs[block.get("roof") or block["estimatedRoof"]]
                # The lift serves the floors drawn on the existing model facade.
                podium_height = 48 + round(roof["area"]) % 6 * 3.1
                block["floors"] = round(roof.get("heightEstimate", podium_height) / 3.12)
            estate["note"] += wayfinding["source"]
            fozhang = next(site for site in sites if site.get("key") == "huadiFozhangShops")
            fozhang["note"] += "旧模型记录 2019-07-31 影像中的「淮南牛肉汤」字样；只作历史参考，不代表该跨现店。可进入的店铺为游戏模拟。"
            source = json.dumps(sites, ensure_ascii=False).encode()
        path_file = RELEASE / "assets" / (name + "-paths.bin") if name in ("district", "footprints", "site-map") else None
        packed = pack_map(source, path_file) if name != "terrain" else source
        (RELEASE / "assets" / (name + ".json")).write_bytes(packed)
    if not os.getenv("MZ_DRIVE_CORE"):
        subprocess.run(["node", "--no-warnings", "infill/traffic-controls.mjs", "--pack"], cwd=ROOT, check=True)
    licences = (BASE / "THIRD-PARTY-LICENSES.txt").read_text(encoding="utf-8").rstrip()
    (RELEASE / "THIRD-PARTY-LICENSES.txt").write_text(licences + """

Additional ground and aerial layers · OSM contributors, ODbL 1.0
Anhui extract via Geofabrik, 2026-12-11 https://download.geofabrik.de/asia/china/anhui.html
CMAB · Zhang, Y., Zhao, H. and Long, Y. (2025). A Multi-Attribute Building Dataset of China
https://doi.org/10.6084/m9.figshare.27992417.v2  CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
Hefei subset via https://huggingface.co/datasets/DannHiroaki/China-Building-Footprints-CMAB-Mirror
Reprojected, locally aligned, simplified and filtered footprints. Heights and uses are estimates.
Hefei airborne terrain · Contains modified Copernicus Sentinel data 2025
Sentinel-2 L2A TCI, B04, B08 and SCL S2A_50SNA_20251009_0_L2A, 2025-10-09, 10 metres per pixel.
Sentinel-2 Cloud-Optimized GeoTIFFs accessed 2026-12-12 from https://registry.opendata.aws/sentinel-2-l2a-cogs/
https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/50/S/NA/2025/10/S2A_50SNA_20251009_0_L2A/TCI.tif
EPSG:32650 subset (507000,3505000)-(537000,3535000), WebP, combined in-game with local map features.

Ground and airborne land cover · ESA WorldCover 2021 v200
© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021).
Zanaga et al., 2022. https://doi.org/10.5281/zenodo.7254221  CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
Tile N30E117. Reprojected to the Hefei grid, classified, filtered and combined with
2025 Sentinel-2 vegetation indices, OSM exclusions and GLO-30 local relief.
Tree species, positions, heights and crop patterns are procedural estimates.

OpenStreetMap geographic data
© OpenStreetMap contributors · https://www.openstreetmap.org/copyright
The OpenStreetMap data in the map assets is available under the Open Database
License (ODbL) 1.0 · https://opendatacommons.org/licenses/odbl/1-0/

Swan Lake district map references
Shoreline and islands · https://www.openstreetmap.org/relation/2338893
Hefei Grand Theatre footprint · https://www.openstreetmap.org/way/88785654
Theatre access street · https://www.openstreetmap.org/way/290169192
Tian’e Lake metro entrance B · https://www.openstreetmap.org/node/9434711372
Green Axis walking links · https://www.openstreetmap.org/way/408995185
Olympic stadium footprint · https://www.openstreetmap.org/way/290171418
Anhui TV Centre architectural reference · https://www.ndateam.com/cn/anhui-hefei-tv-center
The aluminium panel's raster glyphs were drawn using LXGW Seal, under SIL Open
Font License 1.1 · https://github.com/lxgw/LxgwSeal/blob/main/OFL.txt

Hechai 1972 cultural park · https://www.binhugroup.cn/display.php?id=5582
Appliance museum entrance and interior · https://pdf.dfcfw.com/pdf/H2_AN202108021507609291_1.pdf#page=87
The two hall footprints and the pedestrian axis · https://www.openstreetmap.org/way/623042132
https://www.openstreetmap.org/way/623042133 · https://www.openstreetmap.org/way/1460944496

Anhui Culture and Museum Park · https://www.openstreetmap.org/relation/20987650
Museum of Anhui · https://www.openstreetmap.org/way/318703618
Anhui Geological Museum · https://www.openstreetmap.org/way/318703617
Pedestrian bridge · https://www.openstreetmap.org/way/318705767

Feicui Lake and western streets
Shoreline and island · https://www.openstreetmap.org/relation/1300837
Feicui Park · https://www.openstreetmap.org/way/859830385
East pedestrian bridge · https://www.openstreetmap.org/way/330070947
West pedestrian bridge · https://www.openstreetmap.org/way/835974847
Hefei University of Technology west gate · https://www.openstreetmap.org/node/3358975564

Anhui University Qingyuan Campus · https://www.openstreetmap.org/relation/20701346
North stadium · https://www.openstreetmap.org/way/474264258
Wendiange Library · https://www.openstreetmap.org/way/596492242
Qingyuan Campus metro · https://www.openstreetmap.org/node/3473112197
Metro entrances · https://www.openstreetmap.org/node/8570567789
https://www.openstreetmap.org/node/8570567787 · https://www.openstreetmap.org/node/8570567788

Nanyan Lake and Li Ning Sports Park
Shoreline and islands · https://www.openstreetmap.org/relation/10098285
Park boundary · https://www.openstreetmap.org/way/89764855
Sports park and football pitch · https://www.openstreetmap.org/way/1305650562
https://www.openstreetmap.org/way/1305650564
Lakeside reading room · https://www.openstreetmap.org/way/1461526314
Metro entrance samples · https://www.openstreetmap.org/node/13986111650
https://www.openstreetmap.org/node/13986126267

Luogang Park and the former airport
Historical runway 14/32 · https://www.icao.int/sites/default/files/APAC/Documents/edocs/FASID/AOP1.pdf#page=9
A320ceo proportions and primary cockpit reference · https://www.aircraft.airbus.com/en/aircraft/a320-family/a320ceo
Cockpit displays · https://www.airbus.com/en/products-services/commercial-aircraft/cockpits
Park and gardens · https://www.openstreetmap.org/relation/20671180
https://www.openstreetmap.org/relation/20671181
Runway lawn · https://www.openstreetmap.org/relation/20671183
Former terminal · https://www.openstreetmap.org/way/1256899859
Hangar Theatre · https://www.openstreetmap.org/way/983213816
Park gate 27 · https://www.openstreetmap.org/node/13452039011
West access and service road · https://www.openstreetmap.org/way/873176114
https://www.openstreetmap.org/way/1211933159
Beacon tower · https://www.openstreetmap.org/node/11103921340
Huancui Lake · https://www.openstreetmap.org/way/1464080065
Begonia Bay · https://www.openstreetmap.org/way/1256899880

Hefei South Railway Station and Wanghu
Terminal outline · https://www.openstreetmap.org/way/328506500
Squares · https://www.openstreetmap.org/way/324758295
https://www.openstreetmap.org/way/373715187
Wanghu Park · https://www.openstreetmap.org/way/217636126
Line 4 station · https://www.openstreetmap.org/node/7284562662

Leijie and the South Second Ring green corridor
East market block · https://www.openstreetmap.org/way/422751293
South market block · https://www.openstreetmap.org/way/1491796347
Green corridor · https://www.openstreetmap.org/way/217636134
Market lane · https://www.openstreetmap.org/way/802404851
Ningguo South Road · https://www.openstreetmap.org/way/422751292
Shuiyangjiang Road · https://www.openstreetmap.org/way/92356541

Dashu Mountain and the western street connection
Forest · https://www.openstreetmap.org/way/217633712
Park · https://www.openstreetmap.org/way/909019199
Banbian Street · https://www.openstreetmap.org/way/807157981
Changjiang West Road, western connection · https://www.openstreetmap.org/way/347306486
Westbound carriageway · https://www.openstreetmap.org/way/512320919
Frontage road · https://www.openstreetmap.org/way/347306491
Commercial bodywork visual references (original geometry, no photo files included)
Ankai · https://www.jac.com.cn/news/20251022/6612.html
Junling · https://www.chinatruck.org/pic/202103/23743.html
Kangling · https://www.chinatruck.org/product/truck/23247.html
Reference for the mountain tour bus · https://m.thepaper.cn/newsDetail_forward_30347630
Eastern hiking steps · https://www.openstreetmap.org/way/1461778351
Summit and elevation · https://www.openstreetmap.org/node/2720857095
Broadcast tower · https://www.openstreetmap.org/way/266469921

Hefei Wildlife Park and public approaches
Park outline · https://www.openstreetmap.org/way/909019198
East entrance path · https://www.openstreetmap.org/way/356901736
South entrance path · https://www.openstreetmap.org/way/356901737
East parking · https://www.openstreetmap.org/way/807519763
South parking · https://www.openstreetmap.org/way/499788539

Botanical Garden, Dongpu Reservoir and the western metro corridor
Hefei Botanical Garden · https://www.openstreetmap.org/relation/20682569
Dongpu Reservoir · https://www.openstreetmap.org/relation/2048090
Hefei Metro Line 2 · https://www.openstreetmap.org/relation/7949335
Changjiang West Road Viaduct · https://www.openstreetmap.org/way/192093908
Daputou Market · https://www.openstreetmap.org/way/807675487

Shegang Road and the 2002 community bus corridor
Shegang Road · https://www.openstreetmap.org/way/804833157
Golden Pond · https://www.openstreetmap.org/relation/11108444
Shuyuan · https://www.openstreetmap.org/way/804642517
Taiyangwan · https://www.openstreetmap.org/way/804832067
Shuxifu · https://www.openstreetmap.org/way/804829757

Copernicus DEM GLO-30 · N31 E117
Adapted elevation grid produced using Copernicus WorldDEM-30 © DLR e.V.
2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under
COPERNICUS by the European Union and ESA; all rights reserved.
The organisations in charge of the Copernicus programme by law or by
delegation do not incur any liability for any use of the Copernicus
WorldDEM-30.
https://registry.opendata.aws/copernicus-dem/
https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf

Home paintings · Courtesy National Gallery of Art, Washington
https://www.nga.gov/artworks/free-images-and-open-access
https://github.com/NationalGalleryOfArt/opendata
The game selects from 640 Open Access paintings and fetches a small JPEG
from the game WebDAV library on entering a furnished home. Only image IDs
and brief catalog details are packaged. Original offline prints are drawn locally.

Indoor surface textures · ambientCG (CC0 1.0)
Tiles040 · https://ambientcg.com/view?id=Tiles040
WoodFloor051 · https://ambientcg.com/view?id=WoodFloor051
Metal010 · https://ambientcg.com/view?id=Metal010
Fabric030 · https://ambientcg.com/view?id=Fabric030
Adapted into a tiled WebP atlas and tinted in the game. Original OpenAI ImageGen
textures supply terrazzo, granite, porcelain, brushed steel, rubber, woven
upholstery, ribbed and perforated metal, brick, laminate, resin, seat vinyl and
the boarding bridge's embossed metal floor. A second compact OpenAI ImageGen
atlas supplies cast concrete, powder-coated metal, glazed ceramics, quartz,
two carpets, molded conveyor rubber and railway seat moquette.

Street material detail · OpenAI ImageGen
Asphalt, sidewalk pavers, granite, concrete, sign sheeting, facing brick,
automotive trim and cotton twill share one compact grayscale WebP atlas.

Character art · OpenAI ImageGen
Original animated-film Chinese residents. ImageGen face and wardrobe sheets
informed the hand-shaped head, body, footwear, clothes and hair mesh designs.
The wardrobe sheet supplies the fabric grains. The distant figures are rendered
from the same stylized 3D meshes and share one lightweight texture.
""", encoding="utf-8")
    for name in ("models", "chapel", "characters", "cartoon-mesh", "cartoon-faces", "cartoon-population", "trees", "traffic-flow", "texture-image", "commercial", "static-passenger-fleet", "static-passenger-shapes", "fleet-art", "vehicle-markings", "atmosphere", "district", "journal", "rain", "touch", "retail", "interior-finishes", "indoor-activities", "sams-north-plaza", "sams-tiandu-sign", "warehouse-shopping", "swan-lake", "swan-shore-life", "swan-theatre-plaza", "swan-mobility", "swan-streets", "swan-traffic", "jingkai-fleet", "city-surfaces", "transit-frontage",
                 "ground-finishes", "venue-walk", "venue-cues", "hefei-theatre", "theatre-foyer", "broadcast-centre", "aquarium-room", "aquarium-fauna", "aquarium-north-sculpture", "zhonghuan-art-south-core", "hechai-round-trim", "aquatics-room", "runyuan-study", "olympic-stadium", "stadium-approach", "hechai-walk", "hechai-exhibitions",
                 "culture-park", "anhui-fame-museum", "ustc-emergency-tower", "museum-collection", "museum-models", "museum-interiors", "museum-room", "xiyou-memorial-exterior", "anlan-preview", "market-simulation",
                 "feicui-lake", "feicui-terrain", "feicui-streets", "player-bike",
                 "qingyuan-campus", "qingyuan-terrain", "campus-track",
                 "qingyuan-transit", "bus-journey", "regional-fares",
                 "courier-shifts", "bicycle-navigation", "street-lighting", "road-gardens", "street-sections", "road-clearance", "drive-surface", "water-surface", "lake-reflections", "city-commerce",
                 "junction-surface", "vehicle-surfaces", "facade-finishes", "pedestrian-links", "footfall-pilot", "city-footfall", "city-ground-fleet", "elevated-fleet", "city-sidewalk-animals", "dashu-shuttle", "dashu-frontage", "zoo-entry", "zoo-parking",
                 "nanyan-lake", "nanyan-access", "nanyan-greenway", "nanyan-terrain", "nanyan-football", "nanyan-streets", "arena-stands", "basketball-activity",
                 "luogang-park", "luogang-terrain", "luogang-terminal", "luogang-transit", "luogang-airport",
                 "rail-landmarks", "rail-yard", "transport-profiles", "vehicle-shell", "ship-model", "regional-park", "ride-window", "harbour", "rolling-stock", "paihe-auto-loading", "paihe-rail-level", "hefei-north-freight", "hefei-north-shunt", "regional-system", "regional-rail", "terminal-fitout", "terminal-plan", "terminal-shell", "airport-fleet", "airport-plan", "airfield", "hub-interior", "hub-kit", "terminal-two", "terminal-transfer", "terminal-shuttle", "airport-aircraft", "airport-boarding", "airport-arrivals", "airport-ground", "airport-cabin", "airport-cockpit", "airport-flight", "infill", "outer-city", "infill-transport", "hefei-north-hsr-pair", "hefei-xin-lixin-service", "hefei-taodong-west-service", "hefei-feidong-yunhewan-freight", "hefei-taohuadian-freight", "hefei-changanji-passenger", "flight-city", "airport-trainer",
                 "hefei-south", "south-terrain", "south-mobility", "south-rail", "south-arrivals", "south-concourse", "rail-cabin", "leijie", "dashu-terrain", "dashu-park", "wildlife-park", "zoo-observations", "zoo-animals", "botanic-terrain", "botanic-transit", "botanic-garden", "pool-transit", "pool-streets",
                 "old-town", "old-town-terrain", "old-town-metro", "heritage-architecture", "old-town-venues", "reading-room", "render-budget", "roof-profile",
                 "taxi", "taxi-network", "taxi-world", "roadside", "roadside-sites",
                 "market-mix","frontage-plan","trip-legs","behavior-mods","street-detail-plan","street-details","street-detail-art","city-simulation","land-cover","expressway-kit","toll-plaza","elevated-guide","elevated-signs","district-mods","precinct-kits","estate-kit","home-kit","decor-styles","decor-details","museum-art","museum-catalog","facility-plan","facility-parts","facility-annex","room-surfaces","interior-parts","tenants","shop-counter","city-dispatch","city-race","motor-pool","dispatch-world","city-contracts","toy-catalog","toy-models","toy-shows","home-television","green-party","driver-cabin","car-radio","drive-impact","auto-travel","drive-map","drive-map-canvas","drive-metro","camera-modes","city-kit","building-life","campus","venue-style","special-venue","venue-parts","venue-activities","city-props","city-rooms","building-plan","room-furniture","metro-art","metro-kit","connection-bays","mobility-kit","roaming-traffic","street-navigation","block-activities","street-sound","road-water","parking-garages","intersection-life","daily-life","community-bus","bus-driver","neighborhood-scenes","bridge-weather", "shop-layout", "retail-streets", "shop-signs", "shop-life", "shop-materials", "interiors", "indoor-prints", "fresh-market", "cinema-service",
                 "neighborhoods", "community-traffic", "community-street", "community-sites", "walk-signal", "landmarks", "landmark-kit", "runyuan-porch", "runyuan-gates", "runyuan-grade", "station-details", "station-restroom", "station-lift", "station-hall", "station-security", "station-circulation", "metro-ride", "bus-cabin", "cycle-bays", "shared-cycles", "sams-worksite", "cyclists", "rider-districts", "rider-routes", "parcel-lockers", "gate-residents", "chess-garden", "platform-passengers", "station-wayfinding", "plaza-pigeons", "plaza-exercise", "construction-lift", "map-paths", "area-atlas", "world-finish", "view-light", "olympic-hall", "street-equipment", "street-equipment-sites", "regional-audio", "bridge-details", "shoreline", "ad-art", "city-media", "venue-room", "venue-doors", "food-menu", "food-orders", "meal-service", "street-locations", "stall-market", "road-furniture", "junction-sites", "junction-signals", "civic-life", "civic-sites", "civic-catalog", "civic-art", "civic-models", "civic-activity", "courier", "courier-streets", "street-families", "place-markers", "order-stops", "street-life", "street-animals", "district-markers", "home-furniture","home-north","home-details","runyuan-home", "runyuan-square", "runyuan-tower", "runyuan-gardens"):
        (RELEASE / (name + ".js")).write_text(read_source(name + ".js"))
    shutil.copyfile(SOURCE / "assets" / "interior-photos.webp", RELEASE / "assets" / "interior-photos.webp")
    shutil.copyfile(SOURCE / "assets" / "street-campaigns.webp", RELEASE / "assets" / "street-campaigns.webp")
    shutil.copyfile(SOURCE / "assets" / "fleet-brands.webp", RELEASE / "assets" / "fleet-brands.webp")
    shutil.copyfile(ROOT / "infill" / "cover.bin", RELEASE / "assets" / "hefei-cover.bin")
    shutil.copyfile(SOURCE / "assets" / "hefei-sentinel.webp", RELEASE / "assets" / "hefei-sentinel.webp")
    shutil.copyfile(SOURCE / "assets" / "hedge-atlas.webp", RELEASE / "assets" / "hedge-atlas.webp")
    for asset in ("verge-leaves.webp", "shop-windows.webp"):
        shutil.copyfile(SOURCE/"assets"/asset, RELEASE/"assets"/asset)
    shutil.copyfile(SOURCE / "assets" / "tree-canopy.webp", RELEASE / "assets" / "tree-canopy.webp")
    shutil.copyfile(SOURCE / "assets" / "venue-surfaces.webp", RELEASE / "assets" / "venue-surfaces.webp")
    shutil.copyfile(SOURCE / "assets" / "venue-finish-details.webp", RELEASE / "assets" / "venue-finish-details.webp")
    shutil.copyfile(SOURCE / "assets" / "city-surface-atlas.webp", RELEASE / "assets" / "city-surface-atlas.webp")
    from scripts.pack_buildings import pack_buildings,surfaces
    pack_buildings(RELEASE)
    shutil.copyfile(SOURCE/"assets"/"campus.json", RELEASE/"assets"/"campus.json")
    for asset in ("city-props.bin",*(s+".webp" for s in surfaces),"character-distance.webp", "character-cloth.webp", "tv-seal-screen.webp"):
        shutil.copyfile(SOURCE / "assets" / asset, RELEASE / "assets" / asset)
    for asset in ("character-faces.webp", "character-surface.webp", "character-hair-flow.webp", "character-bodies.bin"):
        (RELEASE / "assets" / asset).unlink(missing_ok=True)
    (RELEASE / "resident-model-data.js").unlink(missing_ok=True)
    (RELEASE / "airport-materials.js").unlink(missing_ok=True)
    (RELEASE / "assets" / "airport-materials.webp").unlink(missing_ok=True)
    (RELEASE / "assets" / "interior-finishes.webp").unlink(missing_ok=True)
    (RELEASE / "assets" / "tree-atlas.webp").unlink(missing_ok=True)
    embedded_inputs = {} if args.no_zip else None
    compile_scripts(embedded_inputs=embedded_inputs)
    build_game()
    engine_assets()
    build_gameplay()
    build_audio()
    build_interface()
    # The previous version's modular bodies can be recovered from its ZIP.
    for index in range(4):
        (RELEASE / "assets" / f"char-{index}.glb").unlink(missing_ok=True)
    from scripts.pack_tv import pack_tv
    pack_tv(RELEASE)
    subprocess.run(['node','--no-warnings','infill/retail-profiles.mjs','--pack'],cwd=ROOT,check=True)
    if args.no_zip:
        loose = {p.name:p.read_bytes() for p in RELEASE.glob("*.js") if p.name != "scenes.js"}
        bundle_scenes()
        write_manifest(VERSION)
        save_cache(prepared, loose, embedded_inputs)
    else:
        bundle_scenes()
        bundle(VERSION)


if __name__ == "__main__":
    main()
