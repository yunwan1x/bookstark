#!/usr/bin/env bash
# Foreground command for a single long Cycles job on this Linux host.
# No timer, restart policy, deployment, server build or user configuration.
set -euo pipefail
cd "$(dirname "$0")/.."
tool="$PWD"
root="$(cd ../.. && pwd)"
job="${1:?use a short job id, then render.sh parameters}"
shift
[[ "$job" =~ ^[0-9a-z][0-9a-z-]{1,44}$ ]] || exit 2
source "$root/deploy/docker/build-common.sh"
bookstark_build_limits native
folder="$root/artifacts/driving-classroom/jobs"
mkdir -p "$folder"
unit="classroom-cycles-$job"
log="$folder/$job.log"
if systemctl is-active --quiet "$unit"; then
  echo "$unit is running. Check $log" >&2
  exit 75
fi
# Let a large render finish even if its terminal is briefly disconnected.
# The transient command is collected on completion and never restarted.
systemd-run --quiet --wait --collect --unit="$unit" --working-directory="$tool" \
  -p CPUQuota="$BUILD_CPU_QUOTA" -p MemoryMax="$BUILD_MEMORY_MAX" -p MemorySwapMax="$BUILD_SWAP_MAX" \
  -p StandardOutput="append:$log" -p StandardError="append:$log" \
  --setenv=HOME="$HOME" --setenv=PATH="$PATH" --setenv=CLASSROOM_CYCLES_THREADS="$BUILD_GO_PROCS" \
  -- /bin/sh "$root/deploy/docker/check-limits.sh" "$BUILD_CPU_US" "$BUILD_MEMORY_MIB" "$BUILD_SWAP_MIB" \
    "$tool/scripts/render.sh" "$@"
tail -5 "$log"
