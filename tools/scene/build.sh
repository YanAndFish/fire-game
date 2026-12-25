#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cache=${CABIN_CACHE:?"请将 CABIN_CACHE 设为工作卷上的制作目录"}
mkdir -p "$cache"
cache=$(CDPATH= cd -- "$cache" && pwd)
export TMPDIR="$cache/tmp" TMP="$cache/tmp" TEMP="$cache/tmp"
export XDG_CACHE_HOME="$cache/cache" BLENDER_USER_RESOURCES="$cache/config"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p "$TMPDIR" "$XDG_CACHE_HOME" "$BLENDER_USER_RESOURCES" "$cache/render" "$cache/textures"
exec "${BLENDER_BIN:-blender}" --background --factory-startup --python-exit-code 1 \
  --python "$root/tools/scene/build.py" -- --cache "$cache" "$@"
