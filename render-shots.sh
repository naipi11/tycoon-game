#!/bin/bash
# Render Lantern Market Tycoon screenshots from the real game code (headless shell).
# Usage: render-shots.sh <outdir> — writes 1-title.jpg .. 4-profit.jpg
# Deterministic: same code renders byte-identical JPGs across runs.
# Serves game/ on :8080 first (serve.ts), then screenshots each ?shot= scene.
set -euo pipefail
OUT="${1:?outdir required}"
CHROME="$HOME/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"
ROOT="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
cd "$ROOT"
node serve.ts --port 8080 >/tmp/tycoon-serve.log 2>&1 &
SERVE_PID=$!
trap 'kill $SERVE_PID 2>/dev/null || true' EXIT
for i in $(seq 1 50); do
  curl -s -o /dev/null http://localhost:8080/index.html && break
  sleep 0.2
done
for shot in title build play profit; do
  case "$shot" in
    title) n=1; seed=7;;
    # The build shot is seed 60: the tour-bus Day 8 where the $410
    # morning cannot pay both the $360 pin and the $150 booking. The other shots stay seed 7.
    build) n=2; seed=60;;
    play) n=3; seed=60;;
    profit) n=4; seed=60;;
  esac
  "$CHROME" --headless --disable-gpu --no-sandbox --hide-scrollbars \
    --window-size=1280,720 \
    --screenshot="$OUT/$n-$shot.png" \
    --virtual-time-budget=15000 \
    "http://localhost:8080/index.html?shot=$shot&seed=$seed" >/dev/null 2>&1
  # PNG -> JPEG quality 85 (keeps each shot well under the 256 KiB cap)
  python3 -c "
from PIL import Image
im = Image.open('$OUT/$n-$shot.png').convert('RGB')
im.save('$OUT/$n-$shot.jpg', 'JPEG', quality=85)
" && rm "$OUT/$n-$shot.png"
  echo "$n-$shot.jpg $(stat -c%s "$OUT/$n-$shot.jpg") bytes sha256 $(sha256sum "$OUT/$n-$shot.jpg" | cut -d' ' -f1)"
done
