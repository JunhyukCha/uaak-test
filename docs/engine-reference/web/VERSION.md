# Web — Version Reference

이 게임의 "엔진"은 브라우저. 원본 틀의 Vite·TypeScript 설명 대신, 우리 게임이 실제로 쓰는 것만 적음.

| Field | Value |
|-------|-------|
| **Engine** | Web (no bundler: the files as they are) |
| **`engine.version`** | 없음. 정해진 브라우저 버전이 없고 빌드 과정도 없음 |
| **Language** | JavaScript. 파일마다 `window.이름`과 `module.exports`를 둘 다 내보냄 |
| **Rendering** | Canvas 2D (`game.js`) |
| **Audio** | Web Audio. 효과음은 코드로 만듦 |
| **Libraries** | onnxruntime-web 1.22.0, RNNoise(`@shiguredo/rnnoise-wasm`). 파일이 `lib/`에 들어 있음 |
| **Models** | Silero VAD v5, ZIPA small CTC, 우리가 학습한 `fingerprint.onnx`·`follow.json`·`letters.json` |
| **Tests** | Node로 도는 `tools/test/`, Playwright로 도는 `tools/browser/` |
| **Written** | 2026-12-22 |

- `package.json`이 없음. `npm` 명령은 쓰지 않음.
- `index.html`을 파일로 바로 열면(`file://`) 소리 모델을 못 받음. `python3 -m http.server`로 열기.
- 라이브러리 파일의 출처와 라이선스는 `README.md`.
- 브라우저 기능을 새로 쓸 때는 기억에 기대지 말고 MDN에서 지금 되는지 확인하기.
