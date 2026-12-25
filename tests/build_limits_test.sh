#!/usr/bin/env bash
# Exercise both image build paths without a Docker daemon, systemd unit or registry.
set -euo pipefail
cd "$(dirname -- "${BASH_SOURCE[0]}")/.."
unset BUILD_SWAP_MAX BUILD_GO_MEMORY
# Legacy host-specific settings must not override the 50% policy.
export BUILD_CPU_QUOTA=800% BUILD_MEMORY_MAX=16G BUILD_MEMORY_HIGH=12G
source deploy/docker/build-common.sh

docker() {
    case "$1" in
        info) echo "$mock_capacity"; return "${info_status:-0}" ;;
        context) echo test-host ;;
        buildx)
            echo "$*"
            if [[ "$*" == *"--no-cache"* ]]; then
                cat
                return "${probe_status:-0}"
            fi
            ;;
        *) return 1 ;;
    esac
}

build_image() {
    bookstark_build_limits docker || return 1
    bookstark_docker_build ./snapshot abc1234 bookstark:test
}

check_limits() {
    local mock_capacity="$1" cpu="$2" ram="$3" procs="$4" packages="$5" output
    local flags="--resource cpu-period=100000 --resource cpu-quota=$cpu --resource memory=${ram}m --resource memory-swap=$((ram + 192))m"
    output=$(build_image)
    [[ $output == *"buildx build --builder test-host $flags --no-cache"* ]]
    [[ $output == *"check-limits.sh $cpu $ram 192"* ]]
    [[ $output == *"buildx build --builder test-host $flags --load"* ]]
    [[ $output == *"--build-arg GOMAXPROCS=$procs --build-arg GOFLAGS=-p=$packages --build-arg GOMEMLIMIT=300MiB"* ]]
    [[ $output == *"COMMIT=abc1234"*"-f ./snapshot/Dockerfile -t bookstark:test ./snapshot"* ]]
}

# Host CPUs and bytes, quota per 100 ms, RAM in MiB, Go threads and package jobs.
check_limits '1 1073741824'    50000  512  1 1
check_limits '2 2071691264'   100000  987  1 1
check_limits '3 8589934592'   150000 4096  2 2
check_limits '4 4294967296'   200000 2048  2 2
check_limits '8 4294967296'   400000 2048  4 2
check_limits '8 17179869184'  400000 8192  4 4
check_limits '16 34359738368' 800000 16384 8 8

# Native Linux reports memory in KiB. Use an odd core count to catch truncation.
(
    getconf() { echo 3; }
    awk() { echo 4194304; }
    bookstark_build_limits native
    [[ $BUILD_CPU_QUOTA == 150% && $BUILD_CPU_US == 150000 ]]
    [[ $BUILD_MEMORY_MAX == 2048M && $BUILD_MEMORY_MIB == 2048 ]]
    [[ $BUILD_GO_PROCS == 2 && $BUILD_GO_PACKAGES == 2 ]]
)

mock_capacity='2 2147483648'
no_swap=$(BUILD_SWAP_MAX=0 build_image)
[[ $no_swap == *'memory=1024m --resource memory-swap=1024m'* ]]
if rejected=$(probe_status=1 build_image 2>&1); then
    echo "A failed resource check must stop the build." >&2
    exit 1
fi
[[ $rejected == *"--no-cache"* && $rejected != *"--load"* ]]
for mock_capacity in '' '0 4294967296' '4 0' 'unknown 1234' '2 1234' '2 unlimited'; do
    if invalid=$(build_image 2>&1); then
        echo "Invalid host capacity accepted: $mock_capacity" >&2
        exit 1
    fi
    [[ $invalid != *"buildx build"* ]]
done
if mock_capacity='2 2147483648' info_status=1 build_image; then exit 1; fi
echo "BookStark build limit tests passed."
