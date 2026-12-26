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
| ESC-50 (parquet: filename, category, audio) | `data/esc/0.parquet`, `data/esc/1.parquet` | 생활 소음. **시험용**(23종). 상업 이용 금지라 학습에는 쓰지 않음. 그 안의 ESC-10(CC BY 3.0) 중 시험에 안 쓰는 5종만 학습에 씀 |
| [AudioMNIST](https://github.com/soerenab/AudioMNIST) | `data/AudioMNIST` | 83명 시험 |
| MSWC 7개 언어 (`eval/train/dl_mswc.sh`) | `data/mswc/x/<언어>/` | fingerprint 모델 학습에만 |

그다음 `python3 eval/prep_test_data.py` → `sc_test.npz`, `esc_sel.npz`.

parquet 대신 원본 압축 파일로도 됨: `eval/prep_raw.py` 맨 위에 적힌 세 파일을 `data/raw/`에 받고 실행. 숫자를 고를 때 쓰는 다른 73명(`sc_dev.npz`, `AudioMNIST2`)도 같이 만듦. 이렇게 만든 83명 시험은 79% / 13% / 3%로, `CLAUDE.md`의 점수(80% / 15% / 3%)와 거의 같음.

## 따라하기 판정(`lib/follow.json`, `lib/letters.json`) 다시 학습하기

한 사람당 네 말을 3번씩 따라 하고, 그 뒤에 같은 말을 여러 번 외치는 녹음을 만들어 진짜 엔진에 돌림. `follow.json`은 소리만 보고, `letters.json`은 0.28초와 0.4초에 발음 확인 모델이 들은 것까지 봄. 소리마다 특징을 두 번 뽑음: 따라하기 3개만 있을 때와, 그 앞에서 배운 소리가 섞였을 때(잘못 배운 것도 그대로). 시험에 쓰는 83명은 들어가지 않음. 학습에 넣는 소음은 `noises.py`에 있고, **팔 때도 써도 되는 것만** 넣기.

```
cd /home/claude/bbet/tools/qbe/follow && python3 sc_train.py                                  # data/raw의 Speech Commands에서 학습용 사람 고르기
for s in train dev; do for p in 0 1 2 3; do python3 gen_learn.py $s $p 4 & done; wait; done    # 444판, 88판
mkdir -p /home/claude/learn && cd /home/claude/learn
T=/home/claude/bbet/tools/qbe/follow
node $T/dump_learn.js base && python3 $T/train_learn.py base /home/claude/bbet/lib/letters.json   # 1분. 발음 127개를 숫자 64개로 줄이는 표. 이걸 바꾸면 아래도 모두 다시
node $T/dump_learn.js dev && node $T/dump_learn.js train                                       # 5분, 30분. 급하면 `ORT=`에 onnxruntime-node를 부르는 파일을 주면 2.5배 빠름
python3 $T/train_learn.py follow_new.json /home/claude/bbet/lib/letters.json                   # 2분. dev 점수도 보여 줌
```

- 무엇을 배울지는 지금 들어 있는 모델이 정하므로, 모델이 바뀌면 특징도 조금 달라짐. 지금 모델은 바로 전 모델로 뽑은 특징으로 학습함(`git show 57a0627:lib/follow.json > old.json`, `MODEL=old.json node … dump_learn.js`).
- 배운 예시가 많을수록 **틀린 소리도** 가장 가까운 예시와 가까워짐. 그래서 예시 개수를 특징으로 같이 줌. 이것 없이 예시만 늘리면 친구 말에 반응이 13% → 23%로 늘어남.
- "예시와 비슷할수록 더 믿기"를 규칙으로 걸어 둠(`BETTER`). 없을 때는 배운 소리와 거의 똑같은 소리를 오히려 의심해서, 늘 똑같이 말하는 사람이 달리기에서 막혔음.
- 다 돌린 뒤에는 아래 83명 점수, `eval/play_sim.js`, 목소리로 하는 `browser/match_test.js`를 모두 보기. 위의 문제는 `match_test.js`에서만 보였음.
- 예전 방식(따라하기 3개만, `qbe/run/gen_train3.py` → `dump.js` → `train_follow.py`)은 비교할 때를 위해 남겨 둠.

## 점수 재기 (83명)

```
cd /home/claude/eval && OUT=/home/claude/eval/sessions3 GAMELIKE=1 python3 gen.py
cd /home/claude/bbet/tools/qbe/follow
MODEL=/home/claude/bbet/lib/follow.json node dump.js /home/claude/eval/sessions3 te_0.json 0 2
MODEL=/home/claude/bbet/lib/follow.json node dump.js /home/claude/eval/sessions3 te_1.json 1 2
python3 score_follow.py "te_*.json"
```

발음 확인 모델 없이: `LETTERS=0`. 예전 엔진과 비교: `VOICE=다른폴더/voice.js`(스테이지 시험은 `REPO=다른폴더`). 기준값 바꿔 보기: `SET=fOk=0.2,fSure=0.6 MODEL=... node dump.js ...`

## 스테이지를 목소리로 달려 보기 (`eval/play_sim.js`)

가짜 플레이어가 화면을 보고 외칠 말을 정하고, 그 말은 실제 사람 녹음으로 나감. 진짜 엔진이 듣고 진짜 스테이지가 움직임. 사이사이 친구 말과 잡음이 섞임. 브라우저 없이 돌아감. 상황에 맞는 말의 기준을 낮추는 것(`voice.js`의 `lean`)처럼 게임과 소리가 얽힌 것을 잴 때 씀.

```
cd /home/claude/bbet/tools/eval && for p in 0 1 2 3; do python3 play_people.py test $p 4 & done; wait      # 한 번만. dev도 같은 방법으로
CAP=60 node play_sim.js test lean=0 ""      # 끈 것과 지금 것을 차례로. 하나에 2분쯤
LETTERS=0 CAP=60 node play_sim.js test      # 발음 확인 모델 없이(느린 휴대폰)
for s in 0 1 2; do SEED=$s CAP=60 JSON_OUT=new$s.json node play_sim.js dev; done      # 예전 것도 REPO=, JSON_OUT=old$s.json으로 똑같이
python3 compare.py old0.json,old1.json,old2.json new0.json,new1.json,new2.json         # 사람마다 짝지어 비교. 오차까지
```

**비교는 `compare.py`로, `SEED` 셋 이상으로.** 말을 모두 합친 비율은 속기 쉬움: 못 알아들은 사람이 같은 말을 수십 번 되풀이해서 몇 사람이 숫자를 끌고 감. 추락은 판마다 크게 달라서 두 번만 돌리면 우연한 차이(1분에 0.4번)도 진짜처럼 보임. 잘 알아들으면 구덩이에 더 자주 가서 추락이 같이 늘기도 하니 "끝까지"와 "초"를 같이 보기.

숫자는 `dev`(73명)로 고르고, 마지막에 `test`(83명)로 한 번만 확인하기. 사람마다 똑같이 한 표. 가짜 플레이어의 습관은 만든 것이라 **절댓값보다 앞뒤 차이**를 보기. 조용한 방과 시끄러운 방(개 짖는 소리, 아기 울음이 계속 나는 방도 있음)나눠서 보여 줌.

게임하면서 배우기(`learn`)를 잴 때는 녹음이 더 많이 든 묶음으로 네 스테이지를 이어서 달림. 뒤쪽 판일수록 배운 소리가 쌓임. 방금 배운 것과 똑같은 녹음이 나오면 그 예시는 가리고 판정함(진짜 사람은 똑같이 두 번 말하지 못함).

```
for p in 0 1 2 3; do TAKES=24 python3 play_people.py test $p 4 & done; wait                      # people_test24
for p in 0 1 2 3; do SHIFT=1 TAKES=24 python3 play_people.py test $p 4 & done; wait              # people_test24x: 게임 중에는 모두 더 빠르고 높고 크게 말함
STAGE=run,ride,run,ride CAP=60 node play_sim.js test24 learn=0 ""                                 # 하나에 4분쯤
```

## 브라우저 시험 (`browser/`)

Playwright로 실제 페이지를 열고 가짜 마이크에 녹음을 흘려 넣음. `FAKE_MIC=소리.wav python3 browser/heard_test.py <주소>`

| 파일 | 확인하는 것 |
| --- | --- |
| `match_test.js` | **한 게임 전체를 목소리로**(친구가 적은 말 → 3번 외치기 → 스테이지 → 점수, 4판). Speech Commands 시험 녹음 폴더를 줌: `node browser/match_test.js <폴더> [말한 사람]`. 녹음은 누구나 받을 수 있음(110MB, 저장소 밖에 풀기): `https://storage.googleapis.com/download.tensorflow.org/data/speech_commands_test_set_v0.02.tar.gz`. 한 판에 2분쯤, 4판이면 8분쯤. `SAME=1`은 말을 안 바꾸는 게임과 새로고침 뒤에도 소리가 남는지(1분 반). `ROUNDS=1`은 한 판만, `GAMES=fishing,volley`처럼 적으면 골라 하기로 그 게임들만 |
| `heard_test.py` | 따라하기 전체. 검사를 일부러 고장 내도 안 멈추는지 |
| `hang_test.py` | 새로고침을 반복해도 "확인 중…"에서 안 멈추는지 |
| `words_test.py` | 단어 직접 적기 → 따라하기 → 게임 |
| `phontest2.py` | 글자 확인 테스트를 세 번 드나들어도 되는지 |
| `models_test.js` | 페이지를 열면 모델 5개를 한꺼번에 바로 받는지, 큰 모델이 안 왔어도 게임이 시작되는지, 게임 중에 멈추지 않는지, 한 번 받은 모델을 사이트를 새로 올린 뒤에도 다시 안 받는지, 모델이 고장 나도 계속되는지. 40초 |
| `roll_test.py` | 🎲 다시 뽑기 |
| `ride_test.js` | 욕조 타기: 키보드로 달리기 → 욕조 → 점수까지, 외친 말이 앞길을 안 가리는지, PC와 휴대폰, 혼자와 넷. 소리 모델 없이 30초 |
| `games_test.js` | 골라 하기와 작은 게임 23개: 고르는 그림, 네 말 설명, 점수까지, 외친 말의 크기와 자리, PC와 세운 휴대폰, 혼자와 넷, 판마다 새 게임이 나오는지, 마지막 점수 뒤의 큰 그림. `node browser/games_test.js [이름들] [스크린샷 폴더]`. 소리 모델 없이 35초 |
| `front_test.js` | 처음 화면: 적은 말이 그림 속에서 날아가는지, PC·넓은 모니터·휴대폰(세로, 가로)·태블릿에서 "게임 시작"이 바로 보이고 옆으로 안 넘치는지, 키보드만으로 되는지, 게임 중 도구를 누른 뒤에도 스페이스가 점프인지, 움직임 줄이기. 한 게임의 카드가 낮은 노트북 창과 주소창이 보이는 휴대폰에서도 다 들어가고 불 켜진 말이 안 잘리는지. 30초 |
| `duo_test.js` | 친구랑 둘이: 두 브라우저로 방 만들기부터 4판 점수까지, 두 화면이 같은지, 서로 목소리가 들리는지, 나가기·다시 들어오기·세 번째 사람·없는 방·다른 버전, 카드가 모든 화면에 들어가는지. 연결 서버는 시험이 흉내 내므로 **서로 다른 집끼리 이어지는지는 못 봄**. `ONLY=game,voices,trouble`로 일부만 |
| `shout_test.js` | 외친 말: 키보드로 뜨고 사라지는지, 넷이 한꺼번에 외쳐도 캐릭터·별·땅을 안 가리는지. 소리 모델 없이 15초 |

## 규칙 시험 (`test/`)

`node tools/test/voice_test.js`: 소리 엔진의 0.28초와 0.4초 판정. 분명한 소리는 안 기다리는지, 짧은 말이 늦게 나가지 않는지, 발음 확인 모델이 늦거나 오류를 내거나 느린 휴대폰이어도 멈추지 않는지, 예전에 저장한 말도 되는지. 모델 없이 5초.

`node tools/test/rules_test.js`: 단어 뽑기와 검사, 판 순서, 점수, 스테이지(달리기, 욕조 타기)를 끝까지 갈 수 있는지, 늦게 알아들어도 되는지, 캐릭터 두 명도 되는지. 브라우저 없이 1초. `node tools/test/models_test.js`: `lib/`의 모델이 `models.js`의 표와 같은지, 다르면 넣을 줄을 알려 줌. `node tools/test/mini_test.js [이름들]`: 작은 게임마다 늦게 외치는 사람, 작게만·크게만 외치는 사람, 4명, 느린 컴퓨터로 끝까지 해 보고 걸린 초·별·실수를 표로 보여 줌. 모두 20초. `node tools/test/reach.js`는 지금 숫자로 얼마나 멀리, 높이 뛰는지 보여 줌.

`node tools/test/sync_test.js [이름]`: 둘이 할 때 두 컴퓨터가 끝까지 같은 게임을 하는지, 게임마다. 느리고 고르지 않은 인터넷, 다른 화면 속도, 12초 숨은 창도. 3초.

## 폴더

- `eval/` 시험 녹음 만들기, 엔진 점수, 길게 끄는 소리 시험. `eval/train/` fingerprint 모델 학습, `eval/cls/` 우·이·팍·벧 전용 모델(`preset.onnx`) 학습. 전용 모델은 생성 음성 약 1,100개가 있어야 다시 학습할 수 있는데 여기엔 없음
- `qbe/` 따라하기 판정. `zipa/` 글자 검사(발음 받아쓰기) 시험. `words/` 단어 100개와 서로 다른지 검사. `tts/` 생성 음성 자르기
