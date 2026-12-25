#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cache=${CABIN_CACHE:?"请先将 CABIN_CACHE 设为工作卷上的制作目录"}
mkdir -p "$cache"
cache=$(CDPATH= cd -- "$cache" && pwd)
export TMPDIR="$cache"
export TMP="$cache"
export TEMP="$cache"
export PYTHONDONTWRITEBYTECODE=1
exec "${BLENDER_BIN:-blender}" --background --factory-startup --python-exit-code 1   --python "$root/tools/blender/build_sample.py" -- --cache "$cache" "$@"
