// 하드웨어 구조(분해도) 카드: Otto를 mm 단위 3D 상자·원통으로 정의하고 등각 투영해 SVG로 그린다.
// 좌표: x = 앞(얼굴 쪽), y = 로봇 왼쪽, z = 위. 보이는 면은 앞(+x)·왼쪽(+y)·위(+z).
// 형태·조립 순서 참고: ref/OttoDIYHumanoidmanual.pdf(발 → 다리 → 몸통·서보 → 팔 → 머리). 치수는 3D 형상(ui-twin.js)과 같은 비율의 개념도.
// 그리기 방식은 SMARS 콘솔(twin/smars_console.html)의 분해도와 같다.
import { PINMAP } from './ui-pins.js';

export function initExplode() {
  const svg = document.getElementById('ottoXp'), btn = document.getElementById('btnOttoXp');
  if (!svg || !btn) return;
  const K = 1.25, CX = Math.cos(Math.PI / 6) * K, SY = Math.sin(Math.PI / 6) * K;
  const P = (x, y, z) => [(x - y) * CX, (x + y) * SY - z * K];
  const f1 = v => Math.round(v * 10) / 10;
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f))));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  };
  const parts = []; let cur;
  const begin = (part, off, opts = {}) => { cur = { part, off, inner: !!opts.inner, title: opts.title || '', svg: '', pts: [], lbl: '' }; parts.push(cur); };
  const poly = (pts3, fill, extra = '') => {
    const pp = pts3.map(p => P(...p)); cur.pts.push(...pp);
    cur.svg += `<polygon points="${pp.map(p => f1(p[0]) + ',' + f1(p[1])).join(' ')}" fill="${fill}" ${extra}/>`;
  };
  const EDGE = 'stroke="#1d2330" stroke-width=".6" stroke-linejoin="round"';
  const box = (x0, y0, z0, x1, y1, z1, col) => {
    poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], shade(col, .86), EDGE);   // 왼쪽 면(+y)
    poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], shade(col, .68), EDGE);   // 앞면(+x)
    poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], shade(col, 1.06), EDGE);  // 윗면
  };
  const N = 28;
  const ring = (fn, r, n = N) => Array.from({ length: n }, (_, i) => fn(r, 2 * Math.PI * i / n));
  const band = (q, col, test) => {
    for (let i = 0; i < N; i++) {
      const a = 2 * Math.PI * i / N, b = 2 * Math.PI * (i + 1) / N, m = (a + b) / 2;
      if (!test(m)) continue;
      const c = shade(col, .62 + .3 * Math.max(0, Math.sin(m)));
      poly([q(a, 0), q(b, 0), q(b, 1), q(a, 1)], c, `stroke="${c}" stroke-width=".5"`);
    }
  };
  // x축 원통(초음파 송수신부): 가까운 쪽(+x) 마구리
  const cylX = (cy, cz, r, x0, x1, col) => {
    band((t, e) => [e ? x1 : x0, cy + r * Math.cos(t), cz + r * Math.sin(t)], col, m => Math.cos(m) + Math.sin(m) > 0);
    poly(ring((rr, t) => [x1, cy + rr * Math.cos(t), cz + rr * Math.sin(t)], r), shade(col, .85), EDGE);
    poly(ring((rr, t) => [x1 + .1, cy + rr * Math.cos(t), cz + rr * Math.sin(t)], r * .7), '#3a3f4c');
  };
  // y축 원통(팔 서보 혼): 가까운 쪽(+y) 마구리
  const cylY = (cx, cz, r, y0, y1, col) => {
    band((t, e) => [cx + r * Math.cos(t), e ? y1 : y0, cz + r * Math.sin(t)], col, m => Math.cos(m) + Math.sin(m) > 0);
    poly(ring((rr, t) => [cx + rr * Math.cos(t), y1, cz + rr * Math.sin(t)], r), shade(col, .95), EDGE);
  };
  // z축 원통(부저·다리 서보 혼·터치 패드): 윗면 마구리
  const cylZ = (cx, cy, r, z0, z1, col) => {
    band((t, e) => [cx + r * Math.cos(t), cy + r * Math.sin(t), e ? z1 : z0], col, m => Math.cos(m) + Math.sin(m) > 0);
    poly(ring((rr, t) => [cx + rr * Math.cos(t), cy + rr * Math.sin(t), z1], r), shade(col, 1.05), EDGE);
  };
  // SG90 서보: 파란 몸통 + 고정 날개 + 출력축 혼(축 방향 axis: 'x' | 'y' | 'z-' 아래)
  const SERVO = '#3b5bdb';
  const servo = (x0, y0, z0, axis, side = 1) => {
    if (axis === 'zdown') {          // 다리 서보: 몸통 바닥에서 축이 아래로(다리 윗부분을 돌린다)
      box(x0, y0, z0, x0 + 23, y0 + 12, z0 + 22, SERVO); box(x0 - 5, y0, z0 + 16, x0 + 28, y0 + 12, z0 + 18, SERVO);
      cylZ(x0 + 6, y0 + 6, 3.5, z0 - 4, z0, '#e8eaf0');
    } else if (axis === 'x') {       // 발목 서보: 축이 앞(+x)으로
      box(x0, y0, z0, x0 + 22, y0 + 12, z0 + 23, SERVO); box(x0 + 16, y0, z0 - 5, x0 + 18, y0 + 12, z0 + 28, SERVO);
      cylX(y0 + 6, z0 + 17, 3.5, x0 + 22, x0 + 26, '#e8eaf0');
    } else {                         // 팔 서보: 축이 바깥 옆(±y)으로
      box(x0, y0, z0, x0 + 23, y0 + 12, z0 + 22, SERVO);
      if (side > 0) cylY(x0 + 17, z0 + 11, 3.5, y0 + 12, y0 + 16, '#e8eaf0');
    }
  };
  const label = (n, at, dx, dy, text, color, anchor = 'start') => {
    const [ax, ay] = P(...at), lx = ax + dx, ly = ay + dy;
    if (n === '') {
      cur.lbl += `<g class="lbl"><line x1="${f1(ax)}" y1="${f1(ay)}" x2="${f1(lx)}" y2="${f1(ly)}" class="xpl"/><text x="${f1(lx + (anchor === 'end' ? -3 : 3))}" y="${f1(ly + 3.5)}" class="xps" text-anchor="${anchor}">${text}</text></g>`;
      cur.pts.push([lx + (anchor === 'end' ? -60 : 60), ly]); return;
    }
    const tx = anchor === 'end' ? lx - 14 : lx + 14;
    cur.lbl += `<g class="lbl"><line x1="${f1(ax)}" y1="${f1(ay)}" x2="${f1(lx)}" y2="${f1(ly)}" class="xpl"/><circle cx="${f1(ax)}" cy="${f1(ay)}" r="2.2" class="xpd"/>`
      + `<circle cx="${f1(lx)}" cy="${f1(ly)}" r="10" fill="${color}"/><text x="${f1(lx)}" y="${f1(ly + 4)}" class="xpn">${n}</text><text x="${f1(tx)}" y="${f1(ly + 4.5)}" class="xpt" text-anchor="${anchor}">${text}</text></g>`;
    cur.pts.push([lx + (anchor === 'end' ? -170 : 170), ly], [lx - 12, ly - 12], [lx, ly + 12]);
  };

  // 치수(mm): 발 56×38×10 / 다리 28×26×34 / 몸통 76×92×56 / 머리 80×96×68 / SG90 23×12×22
  const WHITE = '#eef0f4', GREEN = '#2f9e44', TEAL = '#1c7ed6';

  // ---- 팔(오른쪽, 몸 뒤에 가려지는 쪽) ----
  begin('8', [0, -24, 0], { title: '⑧ 오른팔: 팔 서보 혼에 끼운다' });
  box(-9, -56, 52, 9, -47, 98, WHITE); box(-10, -58, 42, 10, -46, 52, TEAL);
  // ---- 발 ----
  for (const s of [-1, 1]) {
    const y0 = s > 0 ? 10 : -48;
    begin('1', [0, 22 * s, -140], { title: `① ${s > 0 ? '왼' : '오른'}발: 발목 서보 혼에 끼운다` });
    box(-22, y0, 0, 34, y0 + 38, 10, WHITE);
    if (s > 0) label(1, [34, 48, 5], 36, 30, '발 ×2', '#adb5bd');
  }
  // ---- 발목 서보 ----
  for (const s of [-1, 1]) {
    begin('2', [10, 58 * s, -85], { title: `② ${s > 0 ? '왼' : '오른'}발목 서보 SG90 (${s > 0 ? 'D4' : 'D5'}): 다리 안 아래쪽, 축이 앞을 향해 발을 좌우로 기울인다` });
    servo(-12, s > 0 ? 19 : -31, 14, 'x');
    if (s > 0) label(2, [-12, 31, 25], -40, 12, '발목 서보 ×2', SERVO, 'end');
  }
  // ---- 다리 ----
  for (const s of [-1, 1]) {
    begin('3', [0, 14 * s, -88], { title: `③ ${s > 0 ? '왼' : '오른'}다리: 아래에 발목 서보가 들어가고, 위는 다리 서보 혼에 끼운다` });
    const y0 = s > 0 ? 12 : -38;
    box(-14, y0, 12, 14, y0 + 26, 46, WHITE);
    poly([[14.05, y0 + 4, 16], [14.05, y0 + 22, 16], [14.05, y0 + 22, 40], [14.05, y0 + 4, 40]], '#c9ced8', EDGE);   // 서보 창
    if (s > 0) label(3, [-14, 38, 30], -50, -12, '다리 ×2', '#adb5bd', 'end');
  }
  // ---- 다리(엉덩이) 서보 ----
  for (const s of [-1, 1]) {
    begin('4', [0, 10 * s, -40], { inner: true, title: `④ ${s > 0 ? '왼' : '오른'}다리 서보 SG90 (${s > 0 ? 'D2' : 'D3'}): 몸통 바닥에 끼우고 축이 아래로 다리를 돌린다` });
    servo(-12, s > 0 ? 19 : -31, 52, 'zdown');
    if (s > 0) label(4, [11, 31, 62], 96, 2, '다리 서보 ×2', SERVO);
  }

  // ---- 몸통(뒤·오른쪽 벽과 바닥) ----
  begin('5', [0, 0, 0], { title: '⑤ 몸통: 다리 서보 2개·팔 서보 2개·나노 쉴드·모듈이 들어간다' });
  box(-38, -46, 48, 38, 46, 52, WHITE); box(-38, -46, 52, -35, 46, 104, WHITE); box(-38, -46, 52, 38, -43, 104, WHITE);
  const bodyBack = cur;

  // ---- 나노 + 확장 쉴드(몸통 뒤 벽에 세움) ----
  begin('6', [-95, 0, 35], { inner: true, title: '⑥ 아두이노 나노 + 확장 쉴드: 몸통 뒤쪽에 세워 단다. 모든 부품 선이 여기로 모인다' });
  box(-35, -30, 56, -33, 30, 98, GREEN);
  for (const z of [92, 62]) for (let y = -27; y <= 24; y += 4.2) box(-33, y, z - 4, -31, y + 3, z, '#f1c40f');
  box(-33, -9, 66, -30, 9, 88, TEAL); box(-30, -6, 70, -29, 6, 80, '#212529');
  label(6, [-33, 30, 98], -40, -16, '나노 + 확장 쉴드', GREEN, 'end');

  // ---- 모듈: BLE, MPU6050, 부저 ----
  begin('13', [-60, 60, 45], { inner: true, title: '⑬ BLE 모듈 OTTO2 (D11·D12): 몸통 안 빈 곳에 고정' });
  box(-28, 10, 52, -10, 36, 54, '#7048e8'); box(-26, 14, 54, -18, 26, 55.5, '#212529');
  label(13, [-28, 36, 53], -30, 20, 'BLE 모듈', '#7048e8', 'end');
  begin('14', [-75, 75, 5], { inner: true, title: '⑭ MPU6050 기울기 센서 (A4·A5 I2C): 몸통 바닥에 평평하게 고정(넘어짐 감지)' });
  box(0, 10, 52, 20, 26, 53.6, '#1c7ed6'); box(6, 15, 53.6, 13, 21, 55, '#212529');
  label(14, [0, 26, 53], -40, 20, 'MPU6050', '#1c7ed6', 'end');
  begin('15', [-135, 0, 70], { inner: true, title: '⑮ 수동 부저 (D13)' });
  cylZ(-8, -20, 6, 52, 61, '#343a40'); cylZ(-8, -20, 1.5, 61, 61.4, '#868e96');
  label(15, [-14, -20, 58], -40, 4, '부저', '#e64980', 'end');

  // ---- 팔 서보(몸통 안 위쪽 양옆) ----
  for (const s of [-1, 1]) {
    begin('7', s > 0 ? [0, 70, 62] : [0, -12, 0], { inner: true, title: `⑦ ${s > 0 ? '왼' : '오른'}팔 서보 SG90 (${s > 0 ? 'D6' : 'D7'}): 몸통 위쪽 옆벽에, 축이 바깥을 향한다` });
    servo(-12, s > 0 ? 30 : -42, 80, 'y', s);
    if (s > 0) label(7, [-12, 42, 100], -36, -8, '팔 서보 ×2', SERVO, 'end');
  }

  // ---- 몸통(앞·왼쪽 벽) ----
  const bf = { ...bodyBack, svg: '', pts: [], lbl: '' }; parts.push(bf); cur = bf;
  box(-38, 43, 52, 38, 46, 104, WHITE); box(35, -46, 52, 38, 46, 104, WHITE);
  cylY(5, 91, 4.5, 46, 46.2, '#c9ced8');
  label(5, [38, -30, 60], 40, 36, '몸통', '#adb5bd');

  // ---- 왼팔 ----
  begin('8', [0, 100, -10], { title: '⑧ 왼팔: 팔 서보 혼에 끼운다' });
  box(-9, 47, 52, 9, 56, 98, WHITE); box(-10, 46, 42, 10, 58, 52, TEAL);
  label(8, [-11, 58, 60], -40, 10, '팔 ×2', TEAL, 'end');

  // ---- 머리 ----
  begin('10', [85, 0, 120], { title: '⑩ 초음파 센서 HC-SR04 (D8·D9): 머리 앞 두 구멍에 눈처럼 끼운다' });
  box(36, -24, 142, 38, 24, 164, '#1971c2');
  const usBack = cur;
  begin('9', [0, 0, 120], { title: '⑨ 머리: 아래가 열린 상자. 몸통 위에 덮어 끼운다' });
  box(-40, -48, 104, 40, 48, 172, WHITE);
  for (const y of [-19.5, 19.5]) poly(ring((rr, t) => [40.05, y + rr * Math.cos(t), 153 + rr * Math.sin(t)], 11.5), '#c9ced8', EDGE);
  label(9, [-40, 48, 160], -40, -10, '머리', '#adb5bd', 'end');
  const us2 = { ...usBack, svg: '', pts: [], lbl: '' }; parts.push(us2); cur = us2;
  for (const y of [-19.5, 19.5]) cylX(y, 153, 8.5, 38, 47, '#ced4da');
  label(10, [47, -19.5, 162], 50, -20, '초음파 센서 (눈)', '#1971c2');
  const HEART = [0x66, 0xff, 0xff, 0xff, 0x7e, 0x3c, 0x18, 0x00];   // 위 행부터(입모양 대신 포스터의 하트)
  begin('11', [70, 0, 70], { title: '⑪ LED 매트릭스 8×8 MAX7219 (A1·A2·A3): LED 홀더에 넣어 머리 앞 아래쪽에' });
  box(40, -18, 108, 43, 18, 142, '#343a40');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const y = -14.5 + i * 4.15, z = 110.5 + j * 4.15, on = (HEART[7 - j] >> i) & 1;
    poly(ring((rr, t) => [43.1, y + rr * Math.cos(t), z + rr * Math.sin(t)], 1.4, 8), on ? '#ff6b6b' : '#5c1d1d');
  }
  label(11, [43, -18, 120], 56, 18, 'LED 매트릭스', '#fa5252');
  begin('12', [0, 0, 185], { title: '⑫ 터치 센서 (A0): 머리 윗면 가운데' });
  box(-9, -9, 172, 9, 9, 173.6, '#2b8a3e'); cylZ(0, 0, 5.5, 173.6, 174.6, '#e9ecef');
  label(12, [9, 9, 174], 50, -10, '터치 센서', '#40c057');

  // ---- 분해 위치(화면 px)로 바꿔 그리기 ----
  const offPx = o => { const a = P(0, 0, 0), b = P(...o); return [b[0] - a[0], b[1] - a[1]]; };
  let mn = [1e9, 1e9], mx = [-1e9, -1e9], amn = [1e9, 1e9], amx = [-1e9, -1e9];
  const groups = parts.map(p => {
    const [dx, dy] = offPx(p.off);
    p.css = `--dx:${f1(dx)}px;--dy:${f1(dy)}px`;
    for (const q of p.pts) {
      mn = [Math.min(mn[0], q[0] + dx), Math.min(mn[1], q[1] + dy)]; mx = [Math.max(mx[0], q[0] + dx), Math.max(mx[1], q[1] + dy)];
      amn = [Math.min(amn[0], q[0]), Math.min(amn[1], q[1])]; amx = [Math.max(amx[0], q[0]), Math.max(amx[1], q[1])];
    }
    return `<g class="xp${p.inner ? ' inner' : ''}" data-part="${p.part}" style="${p.css}">${p.title ? `<title>${p.title}</title>` : ''}${p.svg}</g>`;
  });
  // 조립 방향 안내선
  const guides = [[[0, 0, 120], [0, 0, 140]], [[0, 0, 185], [0, 0, 173]], [[85, 0, 120], [44, 0, 153]], [[70, 0, 70], [42, 0, 125]], [[0, 100, -10], [0, 52, 75]], [[0, 70, 62], [0, 36, 91]],
    [[0, 14, -88], [0, 25, 30]], [[0, 22, -140], [6, 29, 5]], [[-95, 0, 35], [-34, 0, 77]], [[10, 58, -85], [0, 25, 25]], [[0, 10, -40], [0, 25, 52]]].map(([o, at]) => {
    const a = P(...at), b = P(at[0] + o[0], at[1] + o[1], at[2] + o[2]);
    return `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"/>`;
  });
  const pad = 14, W = mx[0] - mn[0] + 2 * pad, H = mx[1] - mn[1] + 2 * pad;
  svg.setAttribute('viewBox', `${f1(mn[0] - pad)} ${f1(mn[1] - pad)} ${f1(W)} ${f1(H)}`);
  const ac = [(amn[0] + amx[0]) / 2, (amn[1] + amx[1]) / 2], vc = [mn[0] - pad + W / 2, mn[1] - pad + H / 2];
  const sc = Math.min(W / (amx[0] - amn[0] + 30), H / (amx[1] - amn[1] + 30), 2.4);
  svg.innerHTML = `<style>#ottoXp.assembled .xpall{transform:translate(${f1(vc[0])}px,${f1(vc[1])}px) scale(${f1(sc)}) translate(${f1(-ac[0])}px,${f1(-ac[1])}px);}</style>`
    + `<g class="xpguide">${guides.join('')}</g>`
    + `<g class="xpall">${groups.join('')}${parts.filter(p => p.lbl).map(p => `<g class="xp xplbl" style="${p.css}">${p.lbl}</g>`).join('')}</g>`;

  // 목록의 핀 배지(핀 연결 카드와 같은 PINMAP)
  document.querySelectorAll('#ottoXpList [data-pins]').forEach(el => {
    el.innerHTML = el.dataset.pins.split(',').map(s => {
      const [id, idx] = s.split(':'); const e = PINMAP.find(x => x.id === id); if (!e) return '';
      const pins = idx == null ? e.pins : idx.split('+').map(i => e.pins[+i]);
      return `<span class="xpchip" style="border-color:${e.color};color:${e.color}">${pins.map(p => p.p).join('·')}</span>`;
    }).join(' ');
  });

  btn.addEventListener('click', () => {
    const on = svg.classList.toggle('assembled');
    btn.textContent = on ? '분해도 보기' : '조립된 모습 보기';
  });
  const items = document.querySelectorAll('#ottoXpList li');
  const hl = part => {
    svg.querySelectorAll('.xp').forEach(g => g.classList.toggle('hl', part != null && g.dataset.part === part));
    items.forEach(li => li.classList.toggle('hl', part != null && li.dataset.part === part));
  };
  svg.querySelectorAll('.xp:not(.xplbl)').forEach(g => { g.addEventListener('mouseenter', () => hl(g.dataset.part)); g.addEventListener('mouseleave', () => hl(null)); });
  items.forEach(li => { li.addEventListener('mouseenter', () => hl(li.dataset.part)); li.addEventListener('mouseleave', () => hl(null)); });
}
