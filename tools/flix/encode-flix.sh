#!/bin/bash
# 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
#  HLS 鎵归噺杞爜鑴氭湰  鈥? 浣跨敤 RTX 4070 纭欢鍔犻€?#  杈撳嚭锛氭瘡鐗囦竴涓瓙鐩綍 index.m3u8 + seg*.ts锛堜笉鏄?MP4锛屾晠鏃?+faststart锛?#  鐩撮摼 mp4/m4v 鏀?flix/files 瑕佷紭鍖?moov 浣嶇疆锛氱敤鍚岀洰褰?remux-faststart.sh
#  鐢ㄦ硶锛?/encode-flix.sh [杈撳叆鐩綍] [杈撳嚭鐩綍]
#  绀轰緥锛?/encode-flix.sh ~/raw_videos ../html/flix/hls
# 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

INPUT_DIR="${1:-.}"          # 榛樿褰撳墠鐩綍
OUTPUT_DIR="${2:-../html/flix/hls}"  # 榛樿杈撳嚭鍒?flix 鎾斁鐩綍

# 鏀寔鐨勮緭鍏ユ牸寮?EXTS=("mp4" "mkv" "mov" "avi" "m4v" "wmv" "flv" "webm")

# HLS 鍙傛暟
HLS_TIME=6          # 姣忔绉掓暟
CRF=22              # 璐ㄩ噺 (18=楂樿川閲忓ぇ鏂囦欢 / 28=灏忔枃浠朵綆璐ㄩ噺)
PRESET=p4           # NVENC 棰勮 (p1鏈€蹇?鈫?p7鏈€鎱㈡渶濂?
AUDIO_BITRATE=128k

# 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
RESET='\033[0m'

log()  { echo -e "${GREEN}[鉁揮${RESET} $1"; }
warn() { echo -e "${YELLOW}[!]${RESET} $1"; }
err()  { echo -e "${RED}[鉁梋${RESET} $1"; }

# 妫€鏌?ffmpeg
if ! command -v ffmpeg &>/dev/null; then
    err "ffmpeg 鏈畨瑁咃紝璇峰厛瀹夎锛歴udo apt install ffmpeg"
    exit 1
fi

# 妫€鏌?NVENC 鏀寔
if ! ffmpeg -hide_banner -encoders 2>/dev/null | grep -q h264_nvenc; then
    warn "鏈娴嬪埌 h264_nvenc锛屽皢鍥為€€鍒?CPU 缂栫爜 (libx264)"
    ENCODER="libx264"
    EXTRA_ARGS="-preset medium"
else
    ENCODER="h264_nvenc"
    EXTRA_ARGS="-preset $PRESET -rc vbr -cq $CRF"
    log "妫€娴嬪埌 NVENC锛屼娇鐢?GPU 鍔犻€熺紪鐮?
fi

mkdir -p "$OUTPUT_DIR"

# 缁熻
TOTAL=0
DONE=0
SKIP=0
FAIL=0

# 鏀堕泦鎵€鏈夊尮閰嶆枃浠?FILES=()
for ext in "${EXTS[@]}"; do
    while IFS= read -r -d '' f; do
        FILES+=("$f")
    done < <(find "$INPUT_DIR" -maxdepth 1 -iname "*.${ext}" -print0)
done

TOTAL=${#FILES[@]}

if [ $TOTAL -eq 0 ]; then
    warn "鍦?$INPUT_DIR 涓病鏈夋壘鍒拌棰戞枃浠?
    exit 0
fi

echo ""
echo "  鈹屸攢鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹?
echo "  鈹? HLS 鎵归噺杞爜                        鈹?
echo "  鈹? 杈撳叆锛?INPUT_DIR"
echo "  鈹? 杈撳嚭锛?OUTPUT_DIR"
echo "  鈹? 缂栫爜鍣細$ENCODER"
echo "  鈹? 鍏?$TOTAL 涓枃浠?
echo "  鈹斺攢鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹?
echo ""

for INPUT_FILE in "${FILES[@]}"; do
    BASENAME=$(basename "$INPUT_FILE")
    # 鐢ㄦ枃浠跺悕锛堝幓鎵╁睍鍚嶏級浣滀负鐩綍鍚?    NAME="${BASENAME%.*}"
    DEST="$OUTPUT_DIR/$NAME"

    # 宸插瓨鍦ㄥ垯璺宠繃
    if [ -f "$DEST/index.m3u8" ]; then
        warn "璺宠繃锛堝凡瀛樺湪锛夛細$NAME"
        ((SKIP++))
        continue
    fi

    echo "鈹€鈹€鈹€ 寮€濮嬶細$BASENAME"
    mkdir -p "$DEST"

    ffmpeg -hide_banner -loglevel warning -stats \
        -hwaccel cuda -hwaccel_output_format cuda \
        -i "$INPUT_FILE" \
        -c:v $ENCODER $EXTRA_ARGS \
        -c:a aac -b:a $AUDIO_BITRATE \
        -vf "scale_cuda=trunc(iw/2)*2:trunc(ih/2)*2" \
        -hls_time $HLS_TIME \
        -hls_playlist_type vod \
        -hls_segment_type mpegts \
        -hls_segment_filename "$DEST/seg%04d.ts" \
        "$DEST/index.m3u8"

    if [ $? -eq 0 ]; then
        log "瀹屾垚锛?NAME"
        ((DONE++))
    else
        err "澶辫触锛?BASENAME"
        # 娓呯悊涓嶅畬鏁寸殑杈撳嚭
        rm -rf "$DEST"
        ((FAIL++))
    fi
    echo ""
done

echo "鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€"
echo "  瀹屾垚 $DONE / $TOTAL    璺宠繃 $SKIP    澶辫触 $FAIL"
echo "鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€"

