---
paths:
  - "/stage.js"
  - "/ride.js"
  - "/match.js"
  - "/words.js"
  - "/config.js"
---

# 게임 동작 코드 규칙

- **숫자를 코드 중간에 박지 않기.** 느낌을 정하는 숫자는 `config.js`(그러면 조절판에도 나옴), 점수와 판 수는 `match.js` 맨 위, 땅·상자·길·오리·별 자리는 `stage.js`와 `ride.js`의 `LEVELS`.
- **시간이 걸리는 건 모두 `dt`로 계산하기.** 느린 컴퓨터에서도 같은 속도로 움직여야 함.
- **화면, 소리, 마이크를 모르게 두기.** 일어난 일은 `fx(이름, 플레이어, 값)`으로만 알리고, 그리기와 효과음은 `game.js`와 `ride_draw.js`가 함.
- **상태는 `createStage`, `createMatch` 안에만 두기.** 파일 바깥 변수에 두면 여러 명일 때 섞이고 시험도 못 함.
- **판 결과를 바꾸는 랜덤은 `rnd`를 인자로 받기** (`match.js`의 `plan`처럼). 시험할 수 있고, 멀티 때 모두 같은 결과를 낼 수 있음.
- **새 규칙마다 `tools/test/rules_test.js`에 시험 하나.** 캐릭터가 두 명일 때도 확인하기.

출처: Claude Code Game Studios의 `gameplay-code.md` (MIT)를 우리 파일에 맞게 고침.
