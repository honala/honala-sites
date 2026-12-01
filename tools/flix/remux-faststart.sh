#!/bin/bash
# 无损重封装：把 moov 移到文件头（+faststart），仅适合根目录下的 .mp4 / .m4v 直链文件。
# HLS（m3u8+ts）不需要本脚本。
# 用法：./remux-faststart.sh [目录]   默认 ../html/flix/files

set -euo pipefail
TARGET="${1:-../html/flix/files}"

if ! command -v ffmpeg &>/dev/null; then
  echo "ffmpeg not found" >&2
  exit 1
fi
if [[ ! -d "$TARGET" ]]; then
  echo "Not a directory: $TARGET" >&2
  exit 1
fi

shopt -s nullglob
done=0 fail=0
for f in "$TARGET"/*.mp4 "$TARGET"/*.m4v "$TARGET"/*.MP4 "$TARGET"/*.M4V; do
  [[ -f "$f" ]] || continue
  base=$(basename "$f")
  dir=$(dirname "$f")
  tmp="$dir/.faststart-tmp-$$-${base}"
  echo "[*] Remux: $base"
  if ffmpeg -hide_banner -loglevel error -y -i "$f" -c copy -movflags +faststart "$tmp"; then
    mv -f "$tmp" "$f"
    echo "[+] OK: $base"
    ((done++)) || true
  else
    rm -f "$tmp"
    echo "[-] Failed: $base" >&2
    ((fail++)) || true
  fi
done

echo "faststart remux done=$done fail=$fail"
