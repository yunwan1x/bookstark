#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
program=scripts/blender/render.py
if [[ " $* " == *" --course pilot "* ]]; then
  if [[ -e ../../artifacts/driving-classroom/production/pilot/.pause ]]; then
    echo "Pilot paused before loading frames" >&2
    exit 75
  fi
  program=../../artifacts/driving-classroom/production/pilot/resume.py
fi
exec 8>../../artifacts/driving-classroom/production/.cycles.lock
flock -n 8 || { echo "Another classroom shot is rendering" >&2; exit 75; }
exec blender --background --factory-startup --threads "${CLASSROOM_CYCLES_THREADS:-1}" --python-exit-code 1 --python "$program" -- "$@"
