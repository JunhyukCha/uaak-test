for l in ta ka vi zh-CN ar mn id; do
  f=$(curl -s -m 30 "https://huggingface.co/api/datasets/MLCommons/ml_spoken_words/tree/main/data/wav/$l/train/audio" | python3 -c "import json,sys; print(json.load(sys.stdin)[0]['path'])")
  curl -s -L -m 3000 -o "$l.tar.gz" "https://huggingface.co/datasets/MLCommons/ml_spoken_words/resolve/main/$f" && echo "$l ok $(du -h $l.tar.gz | cut -f1)"
done
echo ALLDONE
