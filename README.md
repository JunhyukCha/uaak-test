# 우아악벧 (가제) · 시험판

이상한 소리로 조종하는 협동 바보 게임의 혼자 하기 시험판.

- 게임이 정해 주는 소리 4개(벧 점프, 우~ 오른쪽, 이~ 왼쪽, 팍 박치기)를 3번씩 따라 하면 그 소리로 캐릭터가 움직여요.
- 내 소리끼리 너무 비슷하면 그 소리만 다시 해 달라고 해요. 언어와 상관없이 동작해요.
- 테스트 화면에서 내가 녹음한 소리를 다시 들어 볼 수 있어요.
- 소리 인식은 전부 브라우저 안에서 해요. 녹음한 소리는 이 기기의 브라우저에만 저장돼요.

마이크는 https 주소나 PC 크롬에서만 열려요.

## 소리 인식 (voice.js)

- 목소리 시작·끝: [Silero VAD](https://github.com/snakers4/silero-vad) v5 (MIT), [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT)로 브라우저에서 실행
- 시작 시점: 소리 자체의 최고 크기 기준으로 되짚어 찾기 (10 ms 단위)
- 어떤 소리인지: 소리 앞부분 0.13 / 0.2 / 0.28초를 두 가지로 보고, 보정 때 낸 내 소리 3개씩과 비교
  - `lib/fingerprint.onnx`: 이 게임용으로 학습한 작은 네트워크(40만 파라미터). 8개 언어·약 13만 개 녹음(Speech Commands 학습셋, MSWC 아랍어·중국어·인도네시아어·몽골어·조지아어·타밀어·베트남어)을 잡음·울림을 섞어 학습, "같은 소리면 가까운 128개 숫자"를 냄
  - 방 소음을 뺀 MFCC + DTW
  - 확실하면 0.13초에, 애매하면 조금 더 듣고 결정
- 시끄러운 방에서만 [RNNoise](https://github.com/xiph/rnnoise) (BSD-3, [@shiguredo/rnnoise-wasm](https://github.com/shiguredo/rnnoise-wasm) Apache-2.0) 소음 제거를 켬
- 한 번 낸 소리는 끝날 때까지 명령 하나

`lib/` 안의 파일: `ort.wasm.min.js`, `ort-wasm-simd-threaded.*` (onnxruntime-web 1.22.0), `silero_vad_v5.onnx`, `fingerprint.onnx`, `rnnoise.js`.
