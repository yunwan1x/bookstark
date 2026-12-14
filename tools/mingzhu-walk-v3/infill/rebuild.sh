#!/usr/bin/env bash
# Reproduce the current Hefei area. Keep a previously built game for bootstrapping
# the browser survey, and keep the historic geometry separate from new layers.
set -euo pipefail
cd "$(dirname "$0")/.."
export GIS_DIR="${GIS_DIR:-/tmp/mz3103}" PYTHONPATH="$PWD${PYTHONPATH:+:$PYTHONPATH}"
geo="${GEO_PYTHON:-/tmp/mz3103/venv/bin/python}"
export COVER_DIR="${COVER_DIR:-/tmp/mz3115/cover}"
for f in item.json wc.tif dem.tif B04.tif B08.tif SCL.tif; do
  [[ -s "$COVER_DIR/$f" ]] || { echo "缺少地表输入 $COVER_DIR/$f" >&2; exit 1; }
done
for f in anhui.osm.pbf anhui/processed_hefei20220919_all.shp mz3101-sentinel.tif base.json; do
  [[ -s "$GIS_DIR/$f" ]] || { echo "缺少地理输入 $GIS_DIR/$f" >&2; exit 1; }
done
for f in bookstark-mingzhu-walk-{3.102.0,3.114.1,3.121.1,3.122.0}.zip qa-auto/building-survey.json infill/blocks.json src/assets/campus.json base/assets/site-map.json;do
  [[ -s "$f" ]] || { echo "缺少基准文件 $f" >&2;exit 1; }
done
"$geo" -c 'import rasterio,numpy,scipy,shapely,pyproj,shapefile,osmium'
node infill/verify.mjs --baseline
"$geo" infill/extract.py houses ways
"$geo" infill/guide-data.py
"$geo" infill/zones.py
"$geo" infill/compile.py
"$geo" infill/transport.py
"$geo" infill/hub_map.py
node infill/routes.mjs
"$geo" infill/audit.py
MZ_QUICK=1 python3 build_v3.py
node qa_auto.mjs building-survey,cover-roads
node -e "require('node:assert/strict').equal(require('./qa-auto/building-survey.json').missing.length,0)"
"$geo" infill/blocks.py
MZ_QUICK=1 python3 build_v3.py
node qa_auto.mjs campus
node infill/fit-yards.mjs qa-auto/campus.json
node qa-auto/check-planting.mjs qa-auto/campus.json
cp qa-auto/campus.json src/assets/campus.json
BASELINE=3.122.0 node qa_auto.mjs retail-survey
"$geo" infill/streetscape.py
"$geo" infill/cover.py
"$geo" infill/hubs.py
"$geo" infill/verify-hubs.py
"$geo" infill/street_context.py
# Reuse the same projected core as the outer street build, or bootstrap
# that geometry from the current district if the working GIS cache is new.
if [[ ! -s "$GIS_DIR/drive-core.json" ]]; then
  MZ_DRIVE_CORE=1 MZ_QUICK=1 python3 build_v3.py
  node infill/drive-grid.mjs release/assets "$GIS_DIR/drive-core.json"
fi
"$geo" infill/road_evidence.py
"$geo" infill/cover-report.py
node qa-cover/test.mjs
MZ_QUICK=1 python3 build_v3.py
MZ_SURVEY=1 NO_SHOTS=1 node qa_auto.mjs streetscape
python3 infill/check_streetscape.py
python3 build_v3.py
node infill/verify.mjs
node qa-auto/lane-rules.mjs
node infill/drive-grid.mjs
node qa_auto.mjs lane-audit
node qa_auto.mjs outer-map,lane-audit mobile
node qa_auto.mjs streetscape,arcades,bay-shop,gardens
ARCADE=1 node qa_auto.mjs bay-shop mobile
node qa_auto.mjs bay-shop,walking-verge mobile
node qa-auto/runway-rules.mjs
node qa-auto/flight-physics.mjs
node qa-auto/transport-forms.mjs
node qa-auto/cover-rules.mjs
node qa-auto/district-mods.mjs
node qa-auto/street-rules.mjs
node qa-auto/simulation-rules.mjs
node qa-auto/elevated-rules.mjs
node qa_auto.mjs air-hub,flyover,rail-hub,port-hub,park-hub
node qa_auto.mjs hub-fleet,hub-places
node qa_auto.mjs air-hub,flyover,rail-hub,port-hub,park-hub mobile
node qa_auto.mjs cover,cover-flight
node qa_auto.mjs cover,cover-flight mobile
node qa_auto.mjs elevated
node qa_auto.mjs plazas
node qa_auto.mjs gate-route
node qa_auto.mjs elevated mobile
node qa_auto.mjs plazas mobile
node qa_auto.mjs infill,signals,sections,clearance
node qa_auto.mjs campus-check,runyuan
node qa_auto.mjs kit,facilities
node qa_auto.mjs commerce
node qa_auto.mjs commerce mobile
