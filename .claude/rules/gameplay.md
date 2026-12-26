---
paths:
  - "/stage.js"
  - "/ride.js"
  - "/mini.js"
  - "/games/*.js"
  - "/match.js"
  - "/words.js"
  - "/config.js"
  - "/sync.js"
---

# 게임 동작 코드 규칙

- **숫자를 코드 중간에 박지 않기.** 느낌을 정하는 숫자는 `config.js`(그러면 조절판에도 나옴), 점수와 판 수는 `match.js` 맨 위, 땅·상자·길·오리·별 자리는 `stage.js`와 `ride.js`의 `LEVELS`, 작은 게임의 숫자는 그 파일 맨 위 `N`.
- **시간이 걸리는 건 모두 `dt`로 계산하기.** 느린 컴퓨터에서도 같은 속도로 움직여야 함.
- **화면, 소리, 마이크를 모르게 두기.** 일어난 일은 `fx(이름, 플레이어, 값)`으로만 알리고, 그리기와 효과음은 `game.js`, `ride_draw.js`, `mini_draw.js`가 함. `games/`는 그림이 같은 파일에 있지만 `under`, `over` 안에만 두고, 거기서 규칙을 바꾸지 않기.
- **상태는 `createStage`, `createMatch`, 작은 게임의 `make(g)` 안에만 두기.** 파일 바깥 변수에 두면 여러 명일 때 섞이고 시험도 못 함.
- **판 결과를 바꾸는 랜덤은 `rnd`를 인자로 받기** (`match.js`의 `plan`처럼). 작은 게임은 `Math.random` 대신 `g.rnd`, `g.any`, `g.pick`. 시험할 수 있고, 둘이 할 때 두 컴퓨터가 같은 결과를 냄. 어긋나는지는 `tools/test/sync_test.js`가 봐 줌.
- **남은 시간을 줄일 때는 0에서 멈추기** (`Math.max(0, t - dt)`). 그냥 빼면 조금 모자란 음수가 되어 `if (t)`가 계속 참이 됨. 작은 게임을 만들며 두 번 틀린 곳.
- **새 규칙마다 `tools/test/rules_test.js`에 시험 하나.** 작은 게임은 `tools/test/mini_test.js`가 저절로 다 시험함. 캐릭터가 두 명일 때도 확인하기.

출처: Claude Code Game Studios의 `gameplay-code.md` (MIT)를 우리 파일에 맞게 고침.
