// 시뮬레이션 "내 코드": 바이브코딩으로 만든 아두이노 코드(.ino)를 브라우저에서 돌려 3D Otto로 확인한다.
// 엔진은 js/arduino_sim.js(일반 스크립트, window.ArduinoSim — 원본은 SMARS 저장소 twin/web/arduino_sim.js)를 쓴다.
// 가상 배선은 firmware/otto_fat/config.h와 같다: 다리 YL D2·YR D3·RL D4·RR D5, 팔 L D6·R D7(오른팔은 반대로 장착),
// 부저 D13(수동형, tone), 초음파 Trig D8·Echo D9, 터치 A0(눌림 HIGH), 소리 A6, 매트릭스 DIN A3·CS A2·CLK A1,
// MPU6050 I2C 0x68(앞뒤 기울기 = ay, 좌우 = ax), 블루투스 SoftwareSerial RX D11·TX D12 9600.

const PINS = { YL: 2, YR: 3, RL: 4, RR: 5, ARM_L: 6, ARM_R: 7, BUZ: 13, TRIG: 8, ECHO: 9, TOUCH: 14, SOUND: 20 };
const LIBS = ['Servo', 'LedControl', 'Otto', 'Wire'];
const LS_CODE = 'otto.simCode';

const EXAMPLES = {
  otto: `// Otto 라이브러리(OttoDIYLib)로 걷기·노래·입모양
#include <Otto.h>
Otto Otto;

#define LeftLeg 2
#define RightLeg 3
#define LeftFoot 4
#define RightFoot 5
#define Buzzer 13

void setup() {
  Otto.init(LeftLeg, RightLeg, LeftFoot, RightFoot, true, Buzzer);
  Otto.home();
  Otto.putMouth(smile);
  Otto.sing(S_connection);
}

void loop() {
  Otto.walk(2, 1000, FORWARD);   // 앞으로 2걸음
  Otto.turn(2, 1000, LEFT);      // 왼쪽으로 돌기
  Otto.sing(S_happy);
  Otto.walk(2, 1000, BACKWARD);  // 뒤로 2걸음
  Otto.moonwalker(2, 1000, 25, LEFT);
  Otto.home();
  delay(500);
}`,
  sensor: `// 초음파로 앞이 막히면 멈추고, 머리 터치로 다시 출발 (Servo 직접 제어)
#include <Servo.h>
Servo yl, yr, rl, rr;
const int TRIG = 8, ECHO = 9, TOUCH = A0, BUZ = 13;
bool go = true;

long distanceCm() {
  digitalWrite(TRIG, LOW); delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 30000) / 58;
}

void stepForward() {           // 걷기 한 주기(1초): Otto.cpp walk와 같은 진동
  for (int t = 0; t < 1000; t += 20) {
    float ph = 2 * PI * t / 1000.0;
    yl.write(90 + 30 * sin(ph));
    yr.write(90 + 30 * sin(ph));
    rl.write(94 + 20 * sin(ph - PI / 2));
    rr.write(86 + 20 * sin(ph - PI / 2));
    delay(20);
  }
}

void setup() {
  yl.attach(2); yr.attach(3); rl.attach(4); rr.attach(5);
  pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT); pinMode(TOUCH, INPUT);
  Serial.begin(9600);
}

void loop() {
  long d = distanceCm();
  Serial.println(d);
  if (digitalRead(TOUCH) == HIGH) { go = true; tone(BUZ, 1500, 100); }
  if (d > 0 && d < 15) {
    go = false;
    yl.write(90); yr.write(90); rl.write(90); rr.write(90);
    tone(BUZ, 440, 200);
    delay(300);
  }
  if (go) stepForward();
}`,
  matrix: `// LED 매트릭스(MAX7219)에 웃는 얼굴, 팔 흔들기
#include <LedControl.h>
#include <Servo.h>
LedControl lc = LedControl(A3, A1, A2, 1);   // DIN, CLK, CS, 개수
Servo armL, armR;
byte smile[8] = { 0x00, 0x24, 0x24, 0x00, 0x81, 0x42, 0x3C, 0x00 };

void setup() {
  lc.shutdown(0, false);
  lc.setIntensity(0, 1);
  lc.clearDisplay(0);
  for (int r = 0; r < 8; r++) lc.setRow(0, r, smile[r]);
  armL.attach(6); armR.attach(7);
}

void loop() {
  armL.write(150); armR.write(30);   // 오른팔은 반대로 달려 있어 30 = 들기
  delay(500);
  armL.write(90); armR.write(90);
  delay(500);
}`,
};

export function initCode(ctx, twin) {
  const { $ } = ctx;
  const card = $('#cardCode');
  if (!card) return;
  const src = $('#cdSrc');
  const errBox = $('#cdErr');

  if (!window.ArduinoSim) {
    errBox.className = 'err'; errBox.textContent = 'js/arduino_sim.js를 불러오지 못해 내 코드 시뮬레이션을 쓸 수 없습니다.';
    $('#cdRun').disabled = true; $('#cdCheck').disabled = true;
    return;
  }
  const { Sim, check, MPU6050Device, pinName } = window.ArduinoSim;

  // ---------- 가상 세계(센서) ----------
  const world = { dist: 80, touch: false, touchUntil: 0, pitch: 0, roll: 0, loudUntil: 0 };
  let sim = null, running = false, toneHz = 0, dirty = true;

  const touchOn = () => world.touch || performance.now() < world.touchUntil;
  const P = () => ({ buz: PINS.BUZ, trig: PINS.TRIG, echo: PINS.ECHO });
  function makeSim() {
    const s = new Sim({
      board: 'nano', libs: LIBS, robotName: 'Otto', toneWarn: null,
      baud: { serial: 9600, soft: 9600, serialWhy: 'Otto 블루투스(BLE) 모듈과 USB 시리얼은 9600 baud입니다.' },
      onSerial: (line, port) => out(line, port),
      onWarn: (m) => logLine(`주의: ${m}`, 'warn'),
      onError: (m) => {
        running = false; setUi();
        logLine(`실행 오류: ${m}`, 'err');
        const mm = /^\(대략 (\d+)번째 줄\) ([\s\S]*)$/.exec(m);
        showErr([{ line: mm ? +mm[1] : null, msg: mm ? mm[2] : m }], [], '실행 중 오류로 멈췄습니다');
      },
      onPins: () => { dirty = true; },
      pins: P,
      measure: () => (world.dist > 250 ? -1 : Math.max(2, Math.round(world.dist + (Math.random() - 0.5) * 1.2))),
      digital: (p) => (p === PINS.TOUCH ? (touchOn() ? 1 : 0) : null),
      analog: (p) => (p === PINS.SOUND || p === -1 ? (performance.now() < world.loudUntil ? 700 + Math.random() * 200 : 40 + Math.random() * 30) : null),
    });
    const r = (d) => (d * Math.PI) / 180;
    // 펌웨어 config.h 축 매핑: 앞뒤(pitch) = ay, 좌우(roll) = ax, 위 = az
    s.h.i2c = { 0x68: new MPU6050Device(s, () => ({
      ax: Math.sin(r(world.roll)), ay: Math.sin(r(world.pitch)), az: Math.cos(r(world.pitch)) * Math.cos(r(world.roll)),
    })) };
    return s;
  }

  // ---------- 3D 연결 ----------
  function face() {
    if (!sim) return { kind: 'mouth', id: 10 };
    if (sim.matrixText) return { kind: 'text', text: sim.matrixText };
    if (sim.mouth === 'mtx' && sim.ottoMtx) return { kind: 'matrix', rows: sim.ottoMtx.slice() };
    if (typeof sim.mouth === 'number' && sim.mouth >= 0) return { kind: 'mouth', id: sim.mouth };
    const m = sim.matrices[0];
    if (m) return { kind: 'matrix', rows: m.view(0) };
    return { kind: 'matrix', rows: [0, 0, 0, 0, 0, 0, 0, 0] };
  }
  function direct() {
    const a = (p) => (sim ? sim.servoAngle(p) : null);
    const ar = a(PINS.ARM_R);
    return {
      legs: [a(PINS.YL), a(PINS.YR), a(PINS.RL), a(PINS.RR)],
      arms: [a(PINS.ARM_L), ar == null ? null : 180 - ar],   // 오른팔은 반대로 장착(config.h ARM_DIR_R -1)
      face: face(), dist: world.dist > 250 ? null : world.dist, touch: touchOn(),
      pitch: world.pitch, roll: world.roll,
    };
  }
  const onTravel = (d) => {   // 앞으로 걸은 만큼 장애물이 가까워진다
    world.dist = Math.max(2, Math.min(300, world.dist - d));
    $('#cdDist').value = Math.round(world.dist); $('#cdDistOut').textContent = `${Math.round(world.dist)} cm`;
  };
  const onTouch = () => { world.touchUntil = performance.now() + 400; logLine('머리 터치(0.4초)', 'sys'); };

  // ---------- 핀 표시·소리 ----------
  setInterval(() => {
    if (!sim || !dirty) return;
    dirty = false;
    toneHz = sim.toneOn ? (sim.toneFreq || 2000) : 0;
    const parts = [];
    for (const [k, p] of Object.entries(sim.servos)) parts.push(`${pinName(+k)} ${Math.round(p.angle())}°`);
    sim.pins.forEach((p, i) => { if (p.used && p.mode === 1 && !sim.servos[i]) parts.push(`${pinName(i)} ${p.pwm != null ? 'PWM ' + p.pwm : p.v ? 'HIGH' : 'LOW'}`); });
    if (toneHz) parts.push(`부저 ${Math.round(toneHz)}Hz`);
    $('#cdPins').textContent = parts.length ? `핀 출력: ${parts.join(' · ')}` : '핀 출력: (아직 없음)';
  }, 60);
  let ac = null, osc = null, gain = null, curHz = 0;
  const ensureAudio = () => {
    if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ac = new AC(); gain = ac.createGain(); gain.gain.value = 0; gain.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  };
  ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { if ($('#cdSound').checked) ensureAudio(); }, { capture: true }));
  setInterval(() => {
    const hz = running && $('#cdSound').checked ? toneHz : 0;
    if (hz === curHz) return;
    curHz = hz;
    const a = hz ? ensureAudio() : ac; if (!a) return;
    const t = a.currentTime;
    if (hz) {
      if (!osc) { osc = a.createOscillator(); osc.type = 'square'; osc.connect(gain); osc.start(); }
      osc.frequency.setValueAtTime(Math.max(31, Math.min(12000, hz)), t);
      gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0.05, t, 0.004);
    } else { gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, 0.006); }
  }, 15);

  // ---------- 출력 ----------
  const outBox = $('#cdOut');
  function logLine(text, cls = '') {
    const d = document.createElement('div');
    d.className = cls; d.textContent = text;
    outBox.append(d);
    while (outBox.childElementCount > 300) outBox.firstElementChild.remove();
    outBox.scrollTop = outBox.scrollHeight;
  }
  const out = (line, port) => logLine(`${port === 'Serial' ? '' : port + ': '}${line}`, 'rx');
  $('#cdOutClr').addEventListener('click', () => { outBox.textContent = ''; });

  // ---------- 오류 표시 ----------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function showErr(errors, warnings, title) {
    if (!errors.length && !warnings.length && !title) { errBox.className = 'hidden'; errBox.innerHTML = ''; return; }
    errBox.className = errors.length ? 'err' : warnings.length ? 'warn' : 'ok';
    const item = (e, k) => `<span class="it" data-line="${e.line || ''}">${k} ${e.line ? `<b>${e.line}번째 줄</b> ` : ''}${esc(e.msg)}</span>`;
    errBox.innerHTML = `<div><strong>${esc(title || (errors.length ? `오류 ${errors.length}개 — 고친 뒤 다시 실행하세요` : '오류 없음'))}</strong></div>`
      + errors.map((e) => item(e, '✖')).join('') + warnings.map((e) => item(e, '⚠')).join('');
  }
  errBox.addEventListener('click', (e) => {
    const it = e.target.closest('.it'); const n = it && +it.dataset.line; if (!n) return;
    const lines = src.value.split('\n');
    const a = lines.slice(0, n - 1).reduce((s, l) => s + l.length + 1, 0);
    src.focus(); src.setSelectionRange(a, a + (lines[n - 1] || '').length);
    src.scrollTop = Math.max(0, (n - 4) * (parseFloat(getComputedStyle(src).lineHeight) || 18));
  });
  function doCheck(quietOk) {
    const c = check(src.value, { libs: LIBS, robotName: 'Otto', board: 'nano' });
    if (c.errors.length || c.warnings.length || !quietOk) showErr(c.errors, c.warnings, c.errors.length ? null : c.warnings.length ? '오류 없음 · 확인할 점' : '오류 없음 — 실행할 수 있습니다');
    else showErr([], [], null);
    return c;
  }

  // ---------- 실행·멈춤 ----------
  function setUi() {
    $('#cdStop').disabled = !running;
    $('#cdRun').textContent = running ? '▶ 고친 코드 실행' : '▶ 코드 실행';
    $('#cdState').textContent = running ? '실행 중' : sim ? '멈춤' : '';
  }
  function run() {
    if (ctx.robot.connected) { ctx.toast('로봇(또는 기본 펌웨어 시뮬레이션)에 연결되어 있습니다. 내 코드는 연결을 해지한 뒤 실행하세요.', 'warn'); return; }
    const c = doCheck(true);
    if (c.errors.length) { logLine(`오류 ${c.errors.length}개 — 코드 칸 아래 목록을 보고 고친 뒤 다시 실행하세요.`, 'err'); return; }
    if (sim) sim.stop();
    sim = makeSim();
    try { sim.compile(src.value); } catch (e) { showErr(e.errors || [{ line: e.line, msg: e.message }], []); return; }
    sim.start().then(() => { if (running) { running = false; setUi(); } });
    running = true; dirty = true;
    twin?.setDirect(direct, { onTravel, onTouch });
    logLine('— 코드를 실행합니다 —', 'sys');
    setUi();
  }
  function stop(msg = '코드를 멈췄습니다.') {
    if (!sim) return;
    sim.stop(); running = false; toneHz = 0;
    logLine(`— ${msg} —`, 'sys');
    setUi();
  }
  $('#cdRun').addEventListener('click', run);
  $('#cdStop').addEventListener('click', () => stop());
  $('#cdCheck').addEventListener('click', () => {
    const c = doCheck(false);
    logLine(c.errors.length ? `오류 ${c.errors.length}개를 찾았습니다.` : '오류를 찾지 못했습니다.', c.errors.length ? 'err' : 'sys');
  });
  $('#cdExit').addEventListener('click', () => {
    if (sim) sim.stop();
    sim = null; running = false; toneHz = 0;
    twin?.clearDirect();
    $('#cdPins').textContent = '';
    setUi();
  });
  // 실제 로봇·기본 펌웨어 시뮬레이션에 연결하면 시뮬레이션을 끝내고 3D를 돌려준다
  ctx.link.on('status', (s) => { if (s === 'connected' && sim) $('#cdExit').click(); });

  // ---------- 코드 입력 ----------
  try { src.value = localStorage.getItem(LS_CODE) || EXAMPLES.otto; } catch { src.value = EXAMPLES.otto; }
  let saveT = 0, liveT = 0;
  src.addEventListener('input', () => {
    clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(LS_CODE, src.value); } catch {} }, 500);
    clearTimeout(liveT); liveT = setTimeout(() => { if (src.value.trim()) doCheck(true); else showErr([], [], null); }, 800);
  });
  src.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); return; }
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const a = src.selectionStart, b = src.selectionEnd;
      src.value = src.value.slice(0, a) + '  ' + src.value.slice(b); src.selectionStart = src.selectionEnd = a + 2;
      src.dispatchEvent(new Event('input'));
    }
    e.stopPropagation();   // 화살표·스페이스가 로봇 조종 단축키로 가지 않게
  });
  $('#cdFile').addEventListener('click', () => $('#cdFileIn').click());
  $('#cdFileIn').addEventListener('change', async () => {
    const f = $('#cdFileIn').files[0]; if (!f) return;
    src.value = await f.text(); $('#cdFileIn').value = '';
    src.dispatchEvent(new Event('input'));
    logLine(`코드 파일을 불러왔습니다: ${f.name}`, 'sys');
  });
  $('#cdExample').addEventListener('change', () => {
    const k = $('#cdExample').value; $('#cdExample').value = '';
    if (!EXAMPLES[k]) return;
    if (src.value.trim() && src.value !== EXAMPLES[k] && !confirm('지금 코드를 예제로 바꿀까요?')) return;
    src.value = EXAMPLES[k]; src.dispatchEvent(new Event('input'));
  });

  // ---------- 터미널(코드의 Serial로 보내기) ----------
  const sendTerm = () => {
    const v = $('#cdTermIn').value;
    if (!sim || !running) { ctx.toast('코드를 먼저 실행하세요.', 'warn'); return; }
    sim.feed(v + '\n'); logLine(`→ ${v}`, 'tx'); $('#cdTermIn').value = '';
  };
  $('#cdTermSend').addEventListener('click', sendTerm);
  $('#cdTermIn').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') sendTerm(); });

  // ---------- 센서 조작 ----------
  const dist = $('#cdDist');
  dist.addEventListener('input', () => { world.dist = Number(dist.value); $('#cdDistOut').textContent = `${dist.value} cm${world.dist > 250 ? ' (감지 없음)' : ''}`; });
  const tb = $('#cdTouch');
  const press = (on) => (e) => { e.preventDefault(); world.touch = on; tb.classList.toggle('active', on); };
  tb.addEventListener('pointerdown', press(true));
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => tb.addEventListener(ev, press(false)));
  $('#cdFallF').addEventListener('click', () => { world.pitch = 80; world.roll = 0; });
  $('#cdFallS').addEventListener('click', () => { world.pitch = 0; world.roll = 85; });
  $('#cdStand').addEventListener('click', () => { world.pitch = 0; world.roll = 0; twin?.resetPose(); });
  $('#cdLoud').addEventListener('click', () => { world.loudUntil = performance.now() + 300; });
  try { if (localStorage.getItem('otto.simSound') === '0') $('#cdSound').checked = false; } catch {}
  $('#cdSound').addEventListener('change', () => { try { localStorage.setItem('otto.simSound', $('#cdSound').checked ? '1' : '0'); } catch {} });
  setUi();
  doCheck(true);
}
