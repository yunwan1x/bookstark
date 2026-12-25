#!/usr/bin/env bash
# Local image only. Never push source, publish images or start services.
set -euo pipefail
cd "$(dirname -- "${BASH_SOURCE[0]}")/../.."
source deploy/docker/build-common.sh

if (( $# > 1 )) || [[ ${1:-} == -* ]]; then
    echo "Usage: ./deploy/docker/build.sh [image:tag]" >&2
    exit 2
fi
bookstark_build_lock
bookstark_build_limits docker
commit=unknown
if git rev-parse --verify HEAD >/dev/null 2>&1; then
    commit=$(git rev-parse HEAD)
    changes=$(git status --porcelain)
    if [[ -n "$changes" ]]; then commit+=-dirty; fi
fi
bookstark_docker_build . "$commit" "${1:-bookstark:local}"
