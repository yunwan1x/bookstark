# Shared by local image builds, deploy.sh and the multi-platform release job.
BUILD_SWAP_MAX="${BUILD_SWAP_MAX:-192M}"
BUILD_GO_MEMORY="${BUILD_GO_MEMORY:-300MiB}"

bookstark_build_lock() {
    command -v flock >/dev/null || { echo "BookStark builds require flock." >&2; return 1; }
    exec 9>"/tmp/bookstark-deploy-${UID}.lock"
    flock -n 9 || { echo "Another BookStark build or deployment is running." >&2; return 1; }
}

# Docker takes RAM + swap as one value. systemd takes swap separately.
bookstark_mib() {
    if [[ $1 == 0 ]]; then
        echo 0
    elif [[ $1 =~ ^(0|[1-9][0-9]*)(M|G)$ ]]; then
        local size=${BASH_REMATCH[1]}
        if [[ ${BASH_REMATCH[2]} == G ]]; then size=$((size * 1024)); fi
        echo "$size"
    else
        echo "Expected an integer size such as 192M or 1G, got '$1'." >&2
        return 1
    fi
}

bookstark_build_limits() {
    local cpus bytes kib capacity
    case "$1" in
        docker)
            # The Docker daemon may run in a VM or on another machine.
            capacity=$(docker info --format '{{.NCPU}} {{.MemTotal}}') || return 1
            read -r cpus bytes <<< "$capacity"
            ;;
        native)
            cpus=$(getconf _NPROCESSORS_ONLN) || return 1
            kib=$(awk '/^MemTotal:/ {print $2}' /proc/meminfo) || return 1
            [[ $kib =~ ^[1-9][0-9]*$ ]] || { echo "Cannot read MemTotal." >&2; return 1; }
            bytes=$((kib * 1024))
            ;;
        *) echo "Unknown build mode: $1" >&2; return 1 ;;
    esac
    if [[ ! $cpus =~ ^[1-9][0-9]*$ || ! $bytes =~ ^[1-9][0-9]*$ ]] || (( bytes < 2 * 1024 * 1024 )); then
        echo "Cannot determine build host CPU count and total memory." >&2
        return 1
    fi

    # systemd counts percentages of one CPU. BuildKit uses a 100000 µs period.
    BUILD_CPU_QUOTA="$((cpus * 50))%"
    BUILD_CPU_US=$((cpus * 50000))
    BUILD_MEMORY_MIB=$((bytes / 2 / 1024 / 1024))
    BUILD_MEMORY_MAX="${BUILD_MEMORY_MIB}M"
    BUILD_SWAP_MIB=$(bookstark_mib "$BUILD_SWAP_MAX") || return 1
    BUILD_TOTAL_MIB=$((BUILD_MEMORY_MIB + BUILD_SWAP_MIB))

    # Let Go use a fractional last core, but budget at least 1 GiB per extra compiler.
    BUILD_GO_PROCS=$(((cpus + 1) / 2))
    BUILD_GO_PACKAGES=$((BUILD_MEMORY_MIB / 1024))
    if (( BUILD_GO_PACKAGES < 1 )); then BUILD_GO_PACKAGES=1; fi
    if (( BUILD_GO_PACKAGES > BUILD_GO_PROCS )); then BUILD_GO_PACKAGES=$BUILD_GO_PROCS; fi
    echo "BookStark: 50% of $cpus CPUs and $((bytes / 1048576)) MiB RAM. CPUQuota=$BUILD_CPU_QUOTA MemoryMax=$BUILD_MEMORY_MAX SwapMax=$BUILD_SWAP_MAX"
    echo "Go: GOMAXPROCS=$BUILD_GO_PROCS GOFLAGS=-p=$BUILD_GO_PACKAGES GOMEMLIMIT=$BUILD_GO_MEMORY"
}

bookstark_docker_build() {
    local context="$1" commit="$2" image="$3" builder
    # Use the same daemon we measured, even if another Buildx builder is selected.
    builder=$(docker context show) || return 1
    local limits=(
        --builder "$builder"
        --resource cpu-period=100000 --resource "cpu-quota=$BUILD_CPU_US"
        --resource "memory=${BUILD_MEMORY_MIB}m" --resource "memory-swap=${BUILD_TOTAL_MIB}m"
    )

    # Check the actual builder on every invocation, even if all image layers are cached.
    if ! docker buildx build "${limits[@]}" --no-cache --output=type=cacheonly -f - "$context/deploy/docker" <<CHECK
FROM alpine:latest
COPY check-limits.sh /check-limits.sh
RUN sh /check-limits.sh $BUILD_CPU_US $BUILD_MEMORY_MIB $BUILD_SWAP_MIB
CHECK
    then
        echo "Cannot verify limits. Check Buildx --resource, cgroup v2 and Alpine image access." >&2
        return 1
    fi

    docker buildx build "${limits[@]}" --load \
        --build-arg "COMMIT=$commit" \
        --build-arg "GOMAXPROCS=$BUILD_GO_PROCS" \
        --build-arg "GOFLAGS=-p=$BUILD_GO_PACKAGES" \
        --build-arg "GOMEMLIMIT=$BUILD_GO_MEMORY" \
        --build-arg "GO_BUILDER_IMAGE=${DOCKER_GO_IMAGE:-golang:1.26-alpine}" \
        --build-arg "ALPINE_MIRROR=${DOCKER_ALPINE_MIRROR:-}" \
        --build-arg "GOPROXY=${DOCKER_GOPROXY:-https://proxy.golang.org,direct}" \
        -f "$context/Dockerfile" -t "$image" "$context"
}
