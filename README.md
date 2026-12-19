# 우아악벧 (가제) · 시험판

이상한 소리로 조종하는 협동 바보 게임의 혼자 하기 시험판.

- 게임이 정해 주는 소리 4개(벧 점프, 우~ 오른쪽, 이~ 왼쪽, 팍 박치기)를 3번씩 따라 하면 그 소리로 캐릭터가 움직여요.
- 내 소리끼리 너무 비슷하면 그 소리만 다시 해 달라고 해요. 언어와 상관없이 동작해요.
- 테스트 화면에서 내가 녹음한 소리를 다시 들어 볼 수 있어요.
- 소리 인식은 전부 브라우저 안에서 해요. 녹음한 소리는 이 기기의 브라우저에만 저장돼요.

마이크는 https 주소나 PC 크롬에서만 열려요.

## 소리 인식 (voice.js)

- 목소리 시작·끝: [Silero VAD](https://github.com/snakers4/silero-vad) v5 (MIT), [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT)로 브라우저에서 실행
- 어떤 소리인지: 소리 앞부분 0.13~0.28초를 방 소음을 뺀 MFCC로 바꿔, 보정 때 낸 내 소리 3개씩과 DTW로 비교. 확실하면 빨리, 애매하면 조금 더 듣고 결정
- 한 번 낸 소리는 끝날 때까지 명령 하나

`lib/` 안의 파일: `ort.wasm.min.js`, `ort-wasm-simd-threaded.*` (onnxruntime-web 1.22.0), `silero_vad_v5.onnx`.
