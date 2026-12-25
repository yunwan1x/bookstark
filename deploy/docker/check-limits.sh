#!/bin/sh
# Runs inside the BuildKit probe or the systemd unit that will run the compiler.
set -eu
group="/sys/fs/cgroup$(sed -n 's/^0:://p' /proc/self/cgroup)"

check_limit() {
    actual=$(cat "$group/$1")
    if [ "$actual" != "$2" ]; then
        echo "Unexpected $1 limit '$actual', expected '$2'." >&2
        exit 1
    fi
    echo "$1 = $actual"
}

check_limit cpu.max "$1 100000"
check_limit memory.max "$(($2 * 1048576))"
check_limit memory.swap.max "$(($3 * 1048576))"
shift 3
if [ "$#" -gt 0 ]; then exec "$@"; fi
