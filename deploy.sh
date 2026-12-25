#!/usr/bin/env bash
set -euo pipefail


# Always operate on this checkout, even when invoked from another directory.
cd "$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source deploy/docker/build-common.sh
bookstark_build_lock

DEPLOY_TRANSPORT="${DEPLOY_TRANSPORT:-registry}"
case "$DEPLOY_TRANSPORT" in
    registry|ssh|local) ;;
    *) echo "DEPLOY_TRANSPORT must be registry, ssh or local" >&2; exit 1 ;;
esac

required=(docker git tar)
if [ "$DEPLOY_TRANSPORT" != local ]; then required+=(ssh); fi
for tool in "${required[@]}"; do
    command -v "$tool" >/dev/null || { echo "Missing tool: $tool" >&2; exit 1; }
done
if ! command -v go >/dev/null && [ -x /usr/local/go/bin/go ]; then
    export PATH="/usr/local/go/bin:$PATH"
fi
if command -v go >/dev/null && command -v upx >/dev/null && \
    command -v python3 >/dev/null && command -v systemd-run >/dev/null && \
    [ -d /run/systemd/system ] && [ -f /sys/fs/cgroup/cgroup.controllers ]; then
    BUILD_MODE="native"
else
    BUILD_MODE="docker"
fi
bookstark_build_limits "$BUILD_MODE"

# Deploy only a clean, named branch with a configured source remote.
GIT_REMOTE="${GIT_REMOTE:-origin}"
GIT_BRANCH="$(git symbolic-ref --quiet --short HEAD)" || {
    echo "Deployment requires a branch checkout (not detached HEAD)." >&2; exit 1;
}
git remote get-url "${GIT_REMOTE}" >/dev/null
if [ -n "$(git status --porcelain --untracked-files=normal)" ]; then
    echo "Deployment requires a clean worktree. Commit or remove all changes first:" >&2
    git status --short >&2
    exit 1
fi

# This exact revision is used for the source push, binary metadata, immutable
# build snapshot and container image label. Never accept an external override.
COMMIT="$(git rev-parse HEAD)"

IMAGE="changhui/bookstark"
REMOTE="${REMOTE:-root@cloud.vs2010wy.top}"
REMOTE_PORT="${REMOTE_PORT:-22}"
REMOTE_DIR="${REMOTE_DIR:-/root}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
BUILD_DIR="$(mktemp -d -t bookstark-release.XXXXXX)"
trap 'rm -rf -- "${BUILD_DIR}"' EXIT
SOURCE_DIR="${BUILD_DIR}/source"
ARTIFACT_DIR="${BUILD_DIR}/artifacts"
mkdir -p "${SOURCE_DIR}" "${ARTIFACT_DIR}"

# Version from argument, otherwise use an exact tag at HEAD or an immutable
# commit-derived tag. Never reuse an unrelated historical tag or "latest".
VERSION="${1:-}"
if [ -z "$VERSION" ]; then
    VERSION="$(git tag --points-at "${COMMIT}" --sort=-version:refname | head -n 1)"
fi
if [ -z "$VERSION" ]; then
    VERSION="git-${COMMIT:0:12}"
fi
if [[ ! "$VERSION" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]]; then
    echo "Invalid Docker image tag: ${VERSION}" >&2
    exit 1
fi

FULL_IMAGE="${IMAGE}:${VERSION}"

echo "=== Deploy BookStark ==="
echo "Image: ${FULL_IMAGE}"

# 1. Publish the exact source revision before producing an image.
echo ""
echo "[1/4] Publishing source revision ${COMMIT}..."
git push --set-upstream "${GIT_REMOTE}" "HEAD:${GIT_BRANCH}"
REMOTE_COMMIT="$(git ls-remote "${GIT_REMOTE}" "refs/heads/${GIT_BRANCH}" | awk '{print $1}')"
if [ "$REMOTE_COMMIT" != "$COMMIT" ]; then
    echo "Remote ${GIT_REMOTE}/${GIT_BRANCH} is ${REMOTE_COMMIT:-missing}, expected ${COMMIT}." >&2
    exit 1
fi

# Build from an immutable archive so build.py can regenerate sw.js and asset
# hashes without changing the checkout that was just pushed.
git archive --format=tar "${COMMIT}" | tar -xf - -C "${SOURCE_DIR}"

# 2. Build the binary and image from that exact snapshot.
echo ""
echo "[2/4] Building image from ${COMMIT} (${BUILD_MODE})..."
if [ "$BUILD_MODE" = native ]; then
    # Do not compile in docker build: BuildKit does not inherit this shell's
    # systemd cgroup. --wait propagates build/OOM failure.
    systemd-run --quiet --wait --pipe --collect \
        --unit="bookstark-deploy-build" \
        --working-directory="${SOURCE_DIR}" \
        --property="MemoryMax=${BUILD_MEMORY_MAX}" \
        --property="MemoryHigh=${BUILD_MEMORY_MAX}" \
        --property="MemorySwapMax=${BUILD_SWAP_MAX}" \
        --property="CPUQuota=${BUILD_CPU_QUOTA}" \
        --setenv="PATH=$PATH" \
        --setenv="GOPATH=$(go env GOPATH)" \
        --setenv="GOCACHE=$(go env GOCACHE)" \
        --setenv="GOPROXY=$(go env GOPROXY)" \
        --setenv="GOFLAGS=-p=${BUILD_GO_PACKAGES}" \
        --setenv="GOMAXPROCS=${BUILD_GO_PROCS}" \
        --setenv="GOMEMLIMIT=${BUILD_GO_MEMORY}" \
        --setenv="CGO_ENABLED=0" \
        --setenv="COMMIT=${COMMIT}" \
        sh deploy/docker/check-limits.sh "$BUILD_CPU_US" "$BUILD_MEMORY_MIB" "$BUILD_SWAP_MIB" \
        python3 -u build.py --build --upx --tags timetzdata --output "${ARTIFACT_DIR}/bookstark"

    # The Docker stage only copies the finished binary; no second compilation.
    cp /etc/ssl/certs/ca-certificates.crt "${ARTIFACT_DIR}/ca-certificates.crt"
    docker build \
        --build-arg "COMMIT=${COMMIT}" \
        -f "${PWD}/deploy/docker/Dockerfile.release" \
        -t "${FULL_IMAGE}" \
        "${ARTIFACT_DIR}"
else
    bookstark_docker_build "$SOURCE_DIR" "$COMMIT" "$FULL_IMAGE"
fi

echo ""
echo "[3/4] Preparing image (${DEPLOY_TRANSPORT})..."
target=(ssh -p "${REMOTE_PORT}" "${REMOTE}")
if [ "$DEPLOY_TRANSPORT" = ssh ]; then
    docker save "${FULL_IMAGE}" | gzip -1 | ssh -p "${REMOTE_PORT}" "${REMOTE}" 'gunzip | docker load'
elif [ "$DEPLOY_TRANSPORT" = registry ]; then
    docker push "${FULL_IMAGE}"
else
    # The current Docker daemon also runs the service. Never infer this
    # from hostname or fall back here on a failed push or SSH connection.
    target=()
    [ "$(docker image inspect "${FULL_IMAGE}" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}')" = "$COMMIT" ]
fi

# 4. Use the same Compose update and revision check on either target.
echo ""
echo "[4/4] Deploying BookStark..."
"${target[@]}" bash -s "${FULL_IMAGE}" "${REMOTE_DIR}" "${COMPOSE_FILE}" "${DEPLOY_TRANSPORT}" "${COMMIT}" <<'REMOTE_SCRIPT'
set -euo pipefail
IMAGE="$1"
REMOTE_DIR="$2"
COMPOSE_FILE="$3"
DEPLOY_TRANSPORT="$4"
EXPECTED_COMMIT="$5"

cd "${REMOTE_DIR}"
if [ "$DEPLOY_TRANSPORT" = local ]; then
    exec 8>>.bookstark-compose.lock
    flock -w 30 8
    docker compose -f "${COMPOSE_FILE}" config --services | grep -Fx bookstark >/dev/null
fi

# Update image in compose file
sed -i "s|image: changhui/bookstark:.*|image: ${IMAGE}|" "${COMPOSE_FILE}"


echo "Updated ${COMPOSE_FILE} -> image: ${IMAGE}"

# Restart service
if [ "$DEPLOY_TRANSPORT" = registry ]; then
    docker compose -f "${COMPOSE_FILE}" pull bookstark
fi
docker compose -f "${COMPOSE_FILE}" up -d --no-build --no-deps bookstark

RUNNING_IMAGE="$(docker inspect bookstark --format '{{.Config.Image}}')"
RUNNING_COMMIT="$(docker inspect bookstark --format '{{index .Config.Labels "org.opencontainers.image.revision"}}')"
if [ "$RUNNING_IMAGE" != "$IMAGE" ] || [ "$RUNNING_COMMIT" != "$EXPECTED_COMMIT" ]; then
    echo "Deployment verification failed: image=${RUNNING_IMAGE}, revision=${RUNNING_COMMIT}" >&2
    exit 1
fi

echo "=== Deploy complete: ${IMAGE} (${RUNNING_COMMIT}) ==="
REMOTE_SCRIPT

echo ""
echo "Done! ${FULL_IMAGE} deployed from ${COMMIT}."
