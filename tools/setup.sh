#!/usr/bin/env bash
# The scripts use fixed paths under /home/claude. This lays the repository out there (nothing that exists is overwritten).
set -e
REPO=$(cd "$(dirname "$0")/.." && pwd); W=/home/claude
mkdir -p $W/eval/models $W/data/sc $W/data/esc $W/data/mswc $W/diag
[ -e $W/bbet ] || ln -s "$REPO" $W/bbet
for d in eval qbe zipa diag words tts; do cp -rn "$REPO/tools/$d" $W/; done
cp -n "$REPO"/lib/silero_vad_v5.onnx "$REPO"/lib/fingerprint.onnx "$REPO"/lib/preset.onnx $W/eval/models/
cp -n "$REPO/tools/eval/sc_good.json" $W/data/sc/
[ -d $W/eval/node_modules/onnxruntime-web ] || (cd $W/eval && npm init -y >/dev/null && npm install --silent onnxruntime-web@1.22.0)
echo "ready: $W"
