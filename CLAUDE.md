# ottobot

Otto DIY 휴머노이드(Fat 버전) 로봇 — Arduino Nano 펌웨어 + HC-05 블루투스 웹 컨트롤러. 참고 자료는 `ref/`.

## 하네스: Otto 로봇 펌웨어·웹 개발

**목표:** LED 매트릭스·터치·초음파·MPU6050 기울기·블루투스로 동작하는 Otto 펌웨어와 웹 컨트롤러를 하나의 프로토콜 계약 아래에서 개발·검증한다.

**호출 조건:** 펌웨어, 웹 컨트롤러, 통신 프로토콜, 센서·동작 기능 추가·수정, QA 관련 작업을 요청받으면 `otto-orchestrator` 스킬을 사용한다. 핀 번호 확인 같은 단순 질문에는 직접 답해도 된다.

**변경 이력:**
| 날짜 | 변경 내용 | 대상 | 사유 |
| --- | --- | --- | --- |
| 2026-11-23 | Harness v2로 처음 구성 | 전체 | - |
| 2026-11-24 | 실물 진단 반영: 블루투스 HC-05→BLE(otto2, Web Bluetooth), 서보·팔 좌우·매트릭스 방향 확정, D2 트림 −10 EEPROM 저장, 초음파 불량, USB(FTDI) 중복 데이터 대응 | otto-hardware, otto-web, otto-firmware, otto-qa, otto-orchestrator, 에이전트 2종 | 핀 진단(tools/pin_check) 결과 |
| 2026-11-24 | 첫 실행 반영: otto-lib-api에 프로토콜 번호↔라이브러리 상수 변환표, QA 체크리스트에 id 변환 항목, 빌드 기본 FQBN uno(Optiboot)+Flash 한도 97% | otto-hardware, otto-qa, otto-firmware(compile.py) | 제스처·노래 번호 오매핑 결함, Nano 정의 Flash 98% |
| 2026-11-24 | BLE 실측(OTTO2 대문자, FFE1 notify·FFE2 write, 연속 송신 시 끊김→줄 간격 20ms, SoftwareSerial 반이중), Flash 실측 한도 30,720B를 compile.py가 업로드 전에 강제, 웹 번들(file:// 실행) | otto-hardware, otto-firmware(compile.py) | BLE 무응답·부팅 멈춤 진단 |
| 2026-11-26 | 웹에 3D 형상 카드(ui-twin.js, three.js 로컬 묶음 web/vendor)와 카드 블록 배치(layout.js) 추가 | otto-web | 사용자 요청(통합 허브 세션) |
| 2026-11-27 | 웹 핀 연결 카드를 아두이노 나노 확장 쉴드(실물 배선 사진 ref/led matrix 회로도.jpg 배치: 위 디지털 G·V·S, 가운데 나노·RX TX/I2C 헤더, 아래 아날로그 G·V·S) 그림으로 바꾸고 표에 '쉴드 단자' 열 추가. 핀 번호는 그대로 | otto-web(web/js/ui-pins.js, index.html, style.css, bundle.js) | 사용자 요청(통합 허브 세션) |
| 2026-11-28 | 핀 연결 그림 위쪽 부품 블록을 헤더 순서(왼쪽 D13 → 오른쪽 D2: 부저·BLE·초음파·팔·다리)로 놓고 블록 안 선 출발점도 핀 번호 순으로 해서 연결선이 꼬이지 않게 함 | otto-web(web/js/ui-pins.js, bundle.js) | 사용자 요청(통합 허브 세션) |
| 2026-11-28 | 핀 연결 그림 아날로그 쪽 연결선 끝을 V·S 사이에서 S 칸(맨 아래)으로 옮김 | otto-web(web/js/ui-pins.js, bundle.js) | 사용자 요청(통합 허브 세션) |
| 2026-12-01 | 웹에 '내 코드 시뮬레이션' 카드(ui-code.js + 엔진 js/arduino_sim.js, SMARS 원본의 복사본): .ino를 브라우저에서 실행해 3D Otto로 확인, 실행 전 오류 검사. ui-twin.js 직접 모드(setDirect) | otto-web(web/js/ui-code.js, ui-twin.js, app.js, index.html, style.css, bundle.js, arduino_sim.js) | 사용자 요청(통합 허브 세션) |
| 2026-12-01 | 데모 로봇과 내 코드를 연결 방식 '시뮬레이션 (하드웨어 없이)' 하나로 합침(SMARS 콘솔과 같은 방식). '가상 로봇 프로그램' 선택: 기본 펌웨어(기존 데모 로봇, 연결 버튼으로 접속) / 내 코드(코드 입력 카드, 연결 버튼 숨김). 기본 펌웨어 연결 중 내 코드로 바꾸면 연결을 끊고 넘어감, 정지 버튼이 내 코드 실행도 멈춤. 내부 값은 그대로 'demo'(저장값 'code'는 시뮬레이션·내 코드로 읽음), 선택은 localStorage `simProg`. 코드 카드는 3D 카드 위 한 줄 전체(.code-card 1/-1) | otto-web(web/js/app.js, demo-robot.js, ui-code.js, ui-twin.js, ble-transport.js, index.html, style.css, bundle.js) | 사용자 요청(통합 허브 세션) |
| 2026-12-01 | 시뮬레이션 '가상 로봇 프로그램'은 열 때마다 기본 펌웨어로 시작(저장된 '내 코드'·예전 'code' 저장값도 기본 펌웨어로) | otto-web(web/js/app.js, bundle.js) | 사용자 요청(통합 허브 세션) |
| 2026-12-04 | 웹 핀 연결 카드 앞에 '하드웨어 구조 (분해도)' 카드(ui-explode.js): 부품을 mm 단위 상자·원통으로 정의해 등각 투영한 SVG, 분해↔조립 전환, 부품 15개(발·발목 서보·다리·다리 서보·몸통·나노 쉴드·팔 서보·팔·머리·초음파·LED 매트릭스·터치·BLE·MPU6050·부저), 목록 핀 배지는 PINMAP 공유, 조립 순서 요약. 형태·순서 참고 ref/OttoDIYHumanoidmanual.pdf, SMARS 콘솔 분해도와 같은 방식 | otto-web(web/js/ui-explode.js, app.js, index.html, style.css, bundle.js) | 사용자 요청(통합 허브 세션) |
