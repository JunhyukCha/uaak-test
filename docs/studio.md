# 감독·프로듀서·심사·기획 흐름

[Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) 1.3.0(MIT)의 핵심 부분을 **줄이지 않고 원래대로** 가져온 것. 써 보고 복잡하면 줄이기로 함(2026-12-22). 게임과 사이트는 이 흐름의 파일을 하나도 읽지 않음.

## 어떻게 쓰나

말로 하면 됨. 괄호 안은 Claude가 읽는 명령 이름.

| 하고 싶은 것 | 이렇게 말하기 |
| --- | --- |
| 다음에 뭘 할지 | "다음에 뭐 해?" (`next-step`) |
| 지금 어디까지 됐는지 | "지금 상태 점검해줘" (`project-stage-detect`) |
| 다음 단계로 넘어가도 되는지 심사 | "단계 심사해줘" (`gate-check`) |
| 새 기능 기획하기 | "○○ 기획하자" (`design-system`, 작은 건 `quick-design`) |
| 기획 검토 | "이 기획 검토해줘" (`design-review`) |
| 일을 나누고 순서 정하기 | "할 일로 나눠줘" (`create-epics`, `create-stories`, `sprint-plan`) |
| 만들기와 끝내기 | "다음 할 일 만들어줘" (`dev-story`, `story-done`) |
| 일이 불어났는지 | "일이 너무 커졌나?" (`scope-check`, `cut`) |
| 돌아보기 회의 | "이번에 한 거 돌아보자" (`retrospective`, `milestone-review`) |
| 한 사람에게 묻기 | "감독한테 물어봐", "프로듀서는 뭐래?" |

Claude Code에서 직접 쓸 때는 `/next-step`처럼 쳐도 됨.

## 단계 일곱 개

`Concept`(생각) → `Systems Design`(기획 문서) → `Technical Setup`(기술 결정) → `Pre-Production`(준비) → `Production`(만들기) → `Polish`(다듬기) → `Release`(출시)

넘어갈 때마다 심사하고, 감독·프로듀서·기술 감독·아트 감독 넷이 따로 봄. 심사는 의견이라 넘어갈지는 사용자가 정함.

**지금은 `Concept`.** 게임은 이미 돌아가지만 이 흐름이 찾는 문서가 아직 없어서임. 원래 순서대로면 새 코드를 쓰기 전에 컨셉 문서, 아트 문서, 시스템 목록, 시스템마다 기획 문서, 기술 결정 문서, 화면 설계, 할 일 목록이 차례로 필요함.

`CLAUDE.md`의 "만드는 순서" 네 개는 **무엇을 만들지**, 이 일곱 단계는 **어떻게 진행할지**라서 둘 다 씀.

## 줄이는 법

`project.yaml`의 `rigor` 한 단어만 바꾸면 됨. "간소화해줘"라고 말해도 됨.

| 값 | 어떻게 되나 |
| --- | --- |
| `full` (지금) | 문서 전부. 작업마다 관련 감독이 보고, 단계 심사는 네 명 |
| `standard` | 문서는 절반쯤. 감독은 단계 심사 때만, 기술 감독과 프로듀서 둘 |
| `minimal` | 한 장짜리 기획서만. 감독 심사 없음. 원본의 기본값 |

파일마다 허락을 묻는 게 번거로우면 `automation`을 `collaborative`에서 `guided`로. 큰 결정만 물어봄.

통째로 빼려면 "감독 흐름 빼줘". 커밋 하나라 `git revert` 한 번이면 됨. 그 뒤에 만든 기획 문서(`design/gdd/` 등)는 남음.

## 우리 저장소에 맞춘 곳

원본 파일은 한 글자도 고치지 않음. 맞춘 건 아래뿐.

- **`project.yaml`:** 우리 게임 정보. 웹 게임, 코드는 맨 위 폴더, 시험은 `tools/test`, 목소리 조작.
- **`docs/engine-reference/web/VERSION.md`:** 원본은 Vite와 TypeScript 설명이라 우리가 실제로 쓰는 것으로 새로 씀.
- **`.gitignore`, `.gitattributes`:** 원본에서 이 흐름에 필요한 줄만.
- **`CLAUDE.md`:** 원본의 `CLAUDE.md`는 가져오지 않고, 우리 것에 짧은 규칙만 더함.

원본 그대로인 곳: `.claude/docs/`, `.claude/scripts/`, `.claude/hooks/`, `.claude/engines/`, `.claude/genres/`, `design/CLAUDE.md`, `design/registry/`, `docs/CLAUDE.md`, `docs/COLLABORATIVE-DESIGN-PRINCIPLE.md`, `docs/architecture/`, `docs/registry/`. `.claude/skills/`, `.claude/agents/`, `.claude/rules/`에는 우리가 만든 것도 섞여 있는데, 우리 것은 한국어로 적혀 있음.

## 설정이 저절로 안 읽히는 곳

원본의 명령 51개는 시작할 때 `project.yaml`을 저절로 읽음. 그런데 Claude 프로젝트의 스레드에서는 이 부분이 막혀 있고(2026-12-22에 `next-step`을 돌려 보고 앎), 그러면 원본은 가장 가벼운 `minimal`로 움직임. 그래서 `CLAUDE.md`에 "`project.yaml`을 직접 읽기"를 적어 둠. 컴퓨터에서 Claude Code로 이 폴더를 열고 믿는 폴더로 허락하면 저절로 읽힐 것(아직 안 해 봄).

## 우리 것과 겹치는 곳

- **그림 기준:** 우리 것은 `design/art.md`, 이 흐름이 찾는 건 `design/art/art-bible.md`. 아트 문서를 만들 차례가 되면 `design/art.md`의 내용을 바탕으로 쓰고, 둘 중 어느 쪽을 기준으로 둘지 그때 묻기.
- **해 본 느낌 정리:** 우리 `playtest`를 먼저 쓰기. 원본의 `playtest-report`는 심사에 기록이 필요할 때만.
- **스테이지 만들기:** 규칙과 숫자는 우리 `stage-design`이 맞음. 원본의 `team-level`은 여러 AI에게 의견을 들을 때.

## 안 가져온 것

- **자동 검사 15개.** 없어도 흐름이 돌아감. 대신 원본이 자동으로 해 주던 것(시작할 때 지난 상황 보여 주기, 큰 문서 통째로 읽기 막기, 올리기 전 검사)은 안 됨. `.claude/hooks/yaml-helper.sh`는 이름만 그 폴더에 있고 자동 검사가 아니라 설정을 읽는 도구임.
- **게임 엔진 AI 15개와 엔진 설정 명령.** 고도, 유니티, 언리얼을 안 씀.
- **이야기, 세계관, 적 AI, 아이템 경제, 시즌 운영.** 우리 게임에 없음.
- **네트워크, 보안, 번역, 출시.** 온라인 멀티와 스팀 때 가져오기.
- **새 게임 자동 만들기(`prototype`).** 이미 만드는 게임이 있음.

원본 글에 이런 이름이 아직 나옴. 없는 AI나 명령이 나오면 건너뛰고, 건너뛰었다고 말하기.
