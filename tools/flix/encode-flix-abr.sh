#!/bin/bash
# 多码率 HLS（VOD）：master.m3u8 + v0/v1/v2。非直播，需预先转码再放入 flix/files。
# 用法：./encode-flix-abr.sh [输入目录] [输出目录]

set -euo pipefail
INPUT_DIR="${1:-.}"
OUTPUT_DIR="${2:-../html/flix/files}"
HLS_TIME="${HLS_TIME:-6}"
PRESET="${PRESET:-p4}"
CQ="${CQ:-22}"

if ! command -v ffmpeg &>/dev/null; then
  echo "ffmpeg not found" >&2
  exit 1
fi
mkdir -p "$OUTPUT_DIR"

if ffmpeg -hide_banner -encoders 2>/dev/null | grep -q h264_nvenc; then
  USE_NVENC=1
  echo "[*] ABR: h264_nvenc"
else
  USE_NVENC=0
  echo "[!] ABR: libx264 fallback"
fi

files=()
for ext in mp4 mkv mov avi m4v wmv flv webm; do
  while IFS= read -r -d '' f; do
    files+=("$f")
  done < <(find "$INPUT_DIR" -maxdepth 1 -iname "*.${ext}" -print0)
done

if [[ ${#files[@]} -eq 0 ]]; then
  echo "[!] No videos in $INPUT_DIR"
  exit 0
fi

for INPUT_FILE in "${files[@]}"; do
  BASENAME=$(basename "$INPUT_FILE")
  NAME="${BASENAME%.*}"
  DEST="$OUTPUT_DIR/$NAME"
  if [[ -f "$DEST/master.m3u8" ]]; then
    echo "[!] Skip exists: $NAME"
    continue
  fi
  mkdir -p "$DEST"
  echo "[*] ABR: $BASENAME"
  (
    cd "$DEST"
    if [[ "$USE_NVENC" -eq 1 ]]; then
      CQ1=$((CQ + 2)); [[ $CQ1 -gt 51 ]] && CQ1=51
      CQ2=$((CQ + 4)); [[ $CQ2 -gt 51 ]] && CQ2=51
      ffmpeg -hide_banner -loglevel warning -stats -y \
        -hwaccel cuda -hwaccel_output_format cuda \
        -i "$INPUT_FILE" \
        -filter_complex "[0:v]split=3[v1][v2][v3];[v1]scale_cuda=-2:1080[v1o];[v2]scale_cuda=-2:720[v2o];[v3]scale_cuda=-2:480[v3o]" \
        -map "[v1o]" -map 0:a \
          -c:v:0 h264_nvenc -preset "$PRESET" -rc vbr -cq "$CQ" \
          -b:v:0 5M -maxrate:v:0 5.5M -bufsize:v:0 8M \
          -c:a:0 aac -b:a:0 128k \
        -map "[v2o]" -map 0:a \
          -c:v:1 h264_nvenc -preset "$PRESET" -rc vbr -cq "$CQ1" \
          -b:v:1 2.5M -maxrate:v:1 2.8M -bufsize:v:1 4M \
          -c:a:1 aac -b:a:1 128k \
        -map "[v3o]" -map 0:a \
          -c:v:2 h264_nvenc -preset "$PRESET" -rc vbr -cq "$CQ2" \
          -b:v:2 900k -maxrate:v:2 1.1M -bufsize:v:2 2M \
          -c:a:2 aac -b:a:2 96k \
        -f hls -hls_time "$HLS_TIME" -hls_list_size 0 -hls_playlist_type vod \
        -hls_flags independent_segments -hls_segment_type mpegts \
        -hls_segment_filename "v%v/seg%03d.ts" \
        -master_pl_name master.m3u8 \
        -var_stream_map "v:0,a:0 v:1,a:1 v:2,a:2" \
        "v%v/stream.m3u8"
    else
      ffmpeg -hide_banner -loglevel warning -stats -y \
        -i "$INPUT_FILE" \
        -filter_complex "[0:v]split=3[v1][v2][v3];[v1]scale=-2:1080:flags=lanczos[v1o];[v2]scale=-2:720:flags=lanczos[v2o];[v3]scale=-2:480:flags=lanczos[v3o]" \
        -map "[v1o]" -map 0:a \
          -c:v:0 libx264 -preset medium -b:v:0 5M -maxrate:v:0 5.5M -bufsize:v:0 8M \
          -c:a:0 aac -b:a:0 128k \
        -map "[v2o]" -map 0:a \
          -c:v:1 libx264 -preset medium -b:v:1 2.5M -maxrate:v:1 2.8M -bufsize:v:1 4M \
          -c:a:1 aac -b:a:1 128k \
        -map "[v3o]" -map 0:a \
          -c:v:2 libx264 -preset medium -b:v:2 900k -maxrate:v:2 1.1M -bufsize:v:2 2M \
          -c:a:2 aac -b:a:2 96k \
        -f hls -hls_time "$HLS_TIME" -hls_list_size 0 -hls_playlist_type vod \
        -hls_flags independent_segments -hls_segment_type mpegts \
        -hls_segment_filename "v%v/seg%03d.ts" \
        -master_pl_name master.m3u8 \
        -var_stream_map "v:0,a:0 v:1,a:1 v:2,a:2" \
        "v%v/stream.m3u8"
    fi
  ) && echo "[+] OK: $NAME" || { echo "[-] Fail: $BASENAME"; rm -rf "$DEST"; }
done
