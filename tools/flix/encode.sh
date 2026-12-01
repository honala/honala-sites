#!/bin/bash
# HLS batch encoder (Linux)
# Usage: ./encode.sh [input_dir] [output_dir]

INPUT_DIR="${1:-.}"
OUTPUT_DIR="${2:-./videos}"

EXTS=("mp4" "mkv" "mov" "avi" "m4v" "wmv" "flv" "webm")
HLS_TIME=6
CRF=22
PRESET=p4
AUDIO_BITRATE=128k

if ! command -v ffmpeg &>/dev/null; then
  echo "ffmpeg not found"; exit 1
fi

if ! ffmpeg -hide_banner -encoders 2>/dev/null | grep -q h264_nvenc; then
  ENCODER="libx264"
  EXTRA_ARGS="-preset medium -crf 23"
else
  ENCODER="h264_nvenc"
  EXTRA_ARGS="-preset $PRESET -rc vbr -cq $CRF"
fi

mkdir -p "$OUTPUT_DIR"
FILES=()
for ext in "${EXTS[@]}"; do
  while IFS= read -r -d '' f; do FILES+=("$f"); done < <(find "$INPUT_DIR" -maxdepth 1 -iname "*.${ext}" -print0)
done

for INPUT_FILE in "${FILES[@]}"; do
  BASENAME=$(basename "$INPUT_FILE")
  NAME="${BASENAME%.*}"
  DEST="$OUTPUT_DIR/$NAME"
  if [ -f "$DEST/index.m3u8" ]; then
    echo "skip $NAME"; continue
  fi
  mkdir -p "$DEST"
  ffmpeg -hide_banner -loglevel warning -stats \
    -i "$INPUT_FILE" \
    -c:v $ENCODER $EXTRA_ARGS \
    -c:a aac -b:a $AUDIO_BITRATE \
    -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" \
    -hls_time $HLS_TIME \
    -hls_playlist_type vod \
    -hls_segment_type mpegts \
    -hls_segment_filename "$DEST/seg%04d.ts" \
    "$DEST/index.m3u8" || rm -rf "$DEST"
done
