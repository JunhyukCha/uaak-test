# 학습·시험 코드

게임에는 안 쓰이고, 소리 판정을 다시 학습하거나 점수를 잴 때만 씀. 스크립트들이 `/home/claude/...` 경로를 쓰므로 먼저 한 번 실행:

```
bash tools/setup.sh
pip install scikit-learn onnxruntime soundfile pyarrow scipy numba
```

플레이어의 실제 목소리 녹음은 **공개 저장소라서 넣지 않음**. `d1`·`d2`·`d3` 녹음을 읽는 스크립트(`user_follow.js`, `user_dump.js`, `falsefire.js`, `rule_sim.py`, `loo.js`, `text_eval.js`, `diag/*`, `cls/test_user.py`)는 게임의 "진단 저장" 파일이 있어야 돌아감.

## 시험 자료 받기 (공개 녹음)

| 자료 | 어디에 둘지 | 쓰임 |
| --- | --- | --- |
| Speech Commands v2 (parquet: path, label, opus) | `data/sc/train.parquet`, `data/sc/test.parquet` | 학습(train), 83명 시험(test) |
| ESC-50 (parquet: filename, category, audio) | `data/esc/0.parquet`, `data/esc/1.parquet` | 생활 소음. 23종은 시험용, 27종은 학습용 |
| [AudioMNIST](https://github.com/soerenab/AudioMNIST) | `data/AudioMNIST` | 83명 시험 |
| MSWC 7개 언어 (`eval/train/dl_mswc.sh`) | `data/mswc/x/<언어>/` | fingerprint 모델 학습에만 |

그다음 `python3 eval/prep_test_data.py` → `sc_test.npz`, `esc_sel.npz`.

parquet 대신 원본 압축 파일로도 됨: `eval/prep_raw.py` 맨 위에 적힌 세 파일을 `data/raw/`에 받고 실행. 숫자를 고를 때 쓰는 다른 73명(`sc_dev.npz`, `AudioMNIST2`)도 같이 만듦. 이렇게 만든 83명 시험은 79% / 13% / 3%로, `CLAUDE.md`의 점수(80% / 15% / 3%)와 거의 같음.

## 따라하기 판정(`lib/follow.json`) 다시 학습하기

```
cd /home/claude/qbe/run && python3 gen_train3.py                 # 학습용 393명 녹음 만들기 → eval/sessions_train3
cd ../follow
node dump.js /home/claude/eval/sessions_train3 t3_0.json 0 2     # 실제 엔진을 돌려 특징 뽑기 (2개로 나눠서)
node dump.js /home/claude/eval/sessions_train3 t3_1.json 1 2
DROP=17,18,22,23,26 python3 train_follow.py "t3_*.json" follow_new.json
```

학습 단계는 같은 특징 파일로 돌리면 지금 게임에 있는 모델(반올림 전)과 똑같이 나오는 것을 확인함. `lib/follow.json`은 크기를 줄이려고 숫자를 유효숫자 6자리로 반올림한 것.

## 점수 재기 (83명)

```
cd /home/claude/eval && OUT=/home/claude/eval/sessions3 GAMELIKE=1 python3 gen.py
cd ../qbe/follow
MODEL=/home/claude/bbet/lib/follow.json node dump.js /home/claude/eval/sessions3 te_0.json 0 2
MODEL=/home/claude/bbet/lib/follow.json node dump.js /home/claude/eval/sessions3 te_1.json 1 2
python3 score_follow.py "te_*.json"
```

기준값 바꿔 보기: `SET=fOk=0.2,fSure=0.6 MODEL=... node dump.js ...`

## 스테이지를 목소리로 달려 보기 (`eval/play_sim.js`)

가짜 플레이어가 화면을 보고 외칠 말을 정하고, 그 말은 실제 사람 녹음으로 나감. 진짜 엔진이 듣고 진짜 스테이지가 움직임. 사이사이 친구 말과 잡음이 섞임. 브라우저 없이 돌아감. 상황에 맞는 말의 기준을 낮추는 것(`voice.js`의 `lean`)처럼 게임과 소리가 얽힌 것을 잴 때 씀.

```
cd /home/claude/eval && for p in 0 1 2 3; do python3 play_people.py test $p 4 & done; wait      # 한 번만. dev도 같은 방법으로
CAP=60 node play_sim.js test lean=0 ""      # 끈 것과 지금 것을 차례로. 하나에 2분쯤
```

숫자는 `dev`(73명)로 고르고, 마지막에 `test`(83명)로 한 번만 확인하기. 사람마다 똑같이 한 표. 가짜 플레이어의 습관은 만든 것이라 **절댓값보다 앞뒤 차이**를 보기. 조용한 방과 시끄러운 방(개 짖는 소리, 아기 울음이 계속 나는 방도 있음)을 나눠서 보여 줌.

## 브라우저 시험 (`browser/`)

Playwright로 실제 페이지를 열고 가짜 마이크에 녹음을 흘려 넣음. `FAKE_MIC=소리.wav python3 browser/heard_test.py <주소>`

| 파일 | 확인하는 것 |
| --- | --- |
| `match_test.js` | **한 게임 전체를 목소리로**(친구가 적은 말 → 3번 외치기 → 스테이지 → 점수, 4판). Speech Commands 시험 녹음 폴더를 줌: `node browser/match_test.js <폴더> [말한 사람]`. 한 판에 2분쯤, 4판이면 8분쯤. `SAME=1`은 말을 안 바꾸는 게임과 새로고침 뒤에도 소리가 남는지(1분 반). `ROUNDS=1`은 한 판만, `GAMES=fishing,volley`처럼 적으면 골라 하기로 그 게임들만 |
| `heard_test.py` | 따라하기 전체. 검사를 일부러 고장 내도 안 멈추는지 |
| `hang_test.py` | 새로고침을 반복해도 "확인 중…"에서 안 멈추는지 |
| `words_test.py` | 단어 직접 적기 → 따라하기 → 게임 |
| `phontest2.py` | 글자 확인 테스트를 세 번 드나들어도 되는지 |
| `preload_test.py` | 페이지를 열면 모델을 바로 받는지 |
| `roll_test.py` | 🎲 다시 뽑기 |
| `ride_test.js` | 욕조 타기: 키보드로 달리기 → 욕조 → 점수까지, 외친 말이 앞길을 안 가리는지, PC와 휴대폰, 혼자와 넷. 소리 모델 없이 30초 |
| `games_test.js` | 골라 하기와 작은 게임 23개: 고르는 그림, 네 말 설명, 점수까지, 외친 말의 크기와 자리, PC와 세운 휴대폰, 혼자와 넷, 판마다 새 게임이 나오는지. `node browser/games_test.js [이름들] [스크린샷 폴더]`. 소리 모델 없이 35초 |
| `shout_test.js` | 외친 말: 키보드로 뜨고 사라지는지, 넷이 한꺼번에 외쳐도 캐릭터·별·땅을 안 가리는지. 소리 모델 없이 15초 |

## 규칙 시험 (`test/`)

`node tools/test/rules_test.js`: 단어 뽑기와 검사, 판 순서, 점수, 스테이지(달리기, 욕조 타기)를 끝까지 갈 수 있는지, 늦게 알아들어도 되는지, 캐릭터 두 명도 되는지. 브라우저 없이 1초. `node tools/test/mini_test.js [이름들]`: 작은 게임마다 늦게 외치는 사람, 작게만·크게만 외치는 사람, 4명, 느린 컴퓨터로 끝까지 해 보고 걸린 초·별·실수를 표로 보여 줌. 모두 20초. `node tools/test/reach.js`는 지금 숫자로 얼마나 멀리, 높이 뛰는지 보여 줌.

## 폴더

- `eval/` 시험 녹음 만들기, 엔진 점수, 길게 끄는 소리 시험. `eval/train/` fingerprint 모델 학습, `eval/cls/` 우·이·팍·벧 전용 모델(`preset.onnx`) 학습. 전용 모델은 생성 음성 약 1,100개가 있어야 다시 학습할 수 있는데 여기엔 없음
- `qbe/` 따라하기 판정. `zipa/` 글자 검사(발음 받아쓰기) 시험. `words/` 단어 100개와 서로 다른지 검사. `tts/` 생성 음성 자르기
