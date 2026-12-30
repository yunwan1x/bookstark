#!/usr/bin/env bash
# Use an isolated native Go test fixture and an existing archive of the same
# repository. This does not build an image, deploy a server or create a listing.
set -euo pipefail
tool="$(cd "$(dirname "$0")/.." && pwd)"
root="$(cd "$tool/../.." && pwd)"
work="${CLASSROOM_SCRATCH:-/tmp/driveclass}"
app="$work/book"
if [[ ! -f "$app/browser_integration_test.go" || -e "$app/.git" || "$(realpath "$app")" == "$root" ]]; then
    echo 'An isolated BookStark test snapshot is required.' >&2
    exit 2
fi
export NODE_PATH="$tool/node_modules"
export PATH="$work/go/bin:$PATH" GOPATH="$work/gopath" GOCACHE="$work/gocache" GOTOOLCHAIN=local
cp "$tool/tests/bookstark.cjs" "$app/tests/browser/classroom.cjs"
cd "$app"
if [[ "$1" == compile ]]; then
    cp "$tool/tests/bookstark.go.in" "$app/classroom_browser_test.go"
    source deploy/docker/build-common.sh
    bookstark_build_lock
    bookstark_build_limits native
    systemd-run --wait --pipe --collect --quiet --working-directory="$app" \
      -p CPUQuota="$BUILD_CPU_QUOTA" -p MemoryMax="$BUILD_MEMORY_MAX" -p MemorySwapMax="$BUILD_SWAP_MAX" \
      --setenv=PATH="$PATH" --setenv=GOPATH="$GOPATH" --setenv=GOTOOLCHAIN=local --setenv=GOCACHE="$GOCACHE" \
      --setenv=GOMEMLIMIT="$BUILD_GO_MEMORY" --setenv=GOMAXPROCS="$BUILD_GO_PROCS" \
      -- /bin/sh deploy/docker/check-limits.sh "$BUILD_CPU_US" "$BUILD_MEMORY_MIB" "$BUILD_SWAP_MIB" \
        "$work/go/bin/go" test -buildvcs=false -p="$BUILD_GO_PACKAGES" -c -o "$work/book.test" .
else
    export BOOKSTARK_BROWSER_TEST=1 CLASSROOM_ZIP="$1" CLASSROOM_RESULTS="$2"
    mkdir -p "$CLASSROOM_RESULTS"
    limit=8m
    # Each outdoor entry initializes new shaders with the CPU renderer.
    if [[ "${OFFLINE_UNITS:-}" == all ]]; then limit=16m; fi
    "$work/book.test" -test.run '^TestDrivingClassroomBrowser$' -test.v -test.timeout="$limit"
fi
