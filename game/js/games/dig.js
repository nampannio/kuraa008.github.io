/* Мини-игра «Раскопки в торте» (id 'dig'): разрез огромного торта. Копай ходы, собирай цукаты и вишни,
   неси наверх на своё блюдце. Орех или шоколад над пустотой падает и плющит. Под конец снизу поднимается глазурь. */
(function () {
  'use strict';
  if (!window.ZH) return;

  const TAU = Math.PI * 2, INK = '#2B1A3D', CAP = 6, HOT = 24;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // материалы: 0 пусто, 1 бисквит, 2 крем, 3 варенье, 4 вафля, 5 кисель, 6 шоколадный бисквит
  const DIG = [0, 0.17, 0.1, 0.26, 0.45, 0, 0.21];
  const BASE = ['#000', '#F3C46B', '#FFF0D2', '#E4425F', '#DC9A45', '#A45BD0', '#9A5A3C'];
  const DARK = ['#000', '#D99B43', '#F2D3A0', '#B9243F', '#A96A24', '#7B38A8', '#6E3A24'];
  const OUCH = ['Плюх!', 'Я блинчик!', 'Ой, орех!', 'Расплющило!', 'Уф-ф…'];
  const YUM = ['Моё!', 'В блюдце!', 'Ням!', 'Богатство!'];

  function any(a) { return a[(Math.random() * a.length) | 0]; }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function paint(c, fill, lw) { c.fillStyle = fill; c.fill(); c.lineWidth = lw || 3.5; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); }
  function dot(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); }
  function ell(c, x, y, rx, ry, fill, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fillStyle = fill; c.fill(); }
  // постоянный «случай» для клетки, чтобы перерисовка не меняла узор
  function seeded(s) { let a = (s * 9301 + 49297) % 233280; return () => { a = (a * 9301 + 49297) % 233280; return a / 233280; }; }

  /* ---------- картинки (начало координат — центр, размер под клетку 60) ---------- */
  function artCandy(c) { // цукат: +1
    c.beginPath(); c.moveTo(-13, -4); c.quadraticCurveTo(-8, -16, 6, -13); c.quadraticCurveTo(17, -7, 12, 7); c.quadraticCurveTo(2, 17, -9, 10); c.quadraticCurveTo(-16, 4, -13, -4); c.closePath();
    paint(c, '#FF9F1C', 3.5); ell(c, -4, -6, 5, 3, '#FFD58A', -0.5); dot(c, 4, 3, 2, '#FFF'); dot(c, -5, 5, 1.6, '#FFE3A8');
  }
  function artCherry(c) { // вишня: +3
    c.lineCap = 'round'; c.beginPath(); c.moveTo(-6, 0); c.quadraticCurveTo(-2, -16, 8, -18); c.moveTo(8, 2); c.quadraticCurveTo(10, -10, 8, -18);
    c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = '#5DBB4A'; c.stroke();
    c.beginPath(); c.arc(-7, 6, 10, 0, TAU); paint(c, '#E0183C', 3.5); c.beginPath(); c.arc(8, 8, 10, 0, TAU); paint(c, '#F0294A', 3.5);
    ell(c, -10, 2, 3, 2, '#FFF', -0.6); ell(c, 5, 4, 3, 2, '#FFF', -0.6);
  }
  function artGold(c) { // золотая ягода: +5
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, k = i % 2 ? 9 : 19; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k + 1); }
    c.closePath(); paint(c, '#FFD23F', 3.5); dot(c, 0, 1, 6, '#FFF3B0'); dot(c, -2, -1, 2, '#FFF');
  }
  function artNut(c) {
    c.beginPath(); c.moveTo(0, -27); c.bezierCurveTo(19, -23, 30, -6, 26, 9); c.bezierCurveTo(21, 26, -21, 26, -26, 9); c.bezierCurveTo(-30, -6, -19, -23, 0, -27); c.closePath();
    paint(c, '#B9733F', 4.5);
    c.beginPath(); c.moveTo(-23, -5); c.quadraticCurveTo(0, -17, 23, -5); c.quadraticCurveTo(20, -23, 0, -25); c.quadraticCurveTo(-20, -23, -23, -5); c.closePath(); c.fillStyle = '#8A4E27'; c.fill();
    c.strokeStyle = '#8A4E27'; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-11, 0); c.quadraticCurveTo(-14, 10, -9, 17); c.moveTo(9, -2); c.quadraticCurveTo(13, 8, 8, 18); c.stroke();
    ell(c, -13, -13, 6, 3.5, '#E3B488', -0.6);
    face(c, 4);
  }
  function artChoc(c) {
    rr(c, -27, -26, 54, 52, 10); paint(c, '#6B3522', 4.5);
    rr(c, -19, -19, 38, 37, 6); paint(c, '#83442C', 3);
    c.strokeStyle = '#B0694A'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-14, 6); c.lineTo(-14, -14); c.lineTo(8, -14); c.stroke();
    face(c, 2);
  }
  function face(c, y) {
    dot(c, -8, y, 4.5, '#FFF'); dot(c, 8, y, 4.5, '#FFF'); dot(c, -7, y + 1, 2.3, INK); dot(c, 7, y + 1, 2.3, INK);
    c.lineWidth = 3; c.strokeStyle = INK; c.lineCap = 'round'; c.beginPath(); c.moveTo(-13, y - 8); c.lineTo(-4, y - 5); c.moveTo(13, y - 8); c.lineTo(4, y - 5); c.stroke();
    c.beginPath(); c.arc(0, y + 13, 5, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
  }

  ZH.registerGame({
    id: 'dig',
    name: 'Раскопки в торте',
    goal: 'Копай торт, бери цукаты и вишни и неси на своё блюдце наверх! Глубже — дороже. Орехи сверху плющат!',
    controls: 'Джойстик — копать, «А» — бур-рывок, «Б» — толкнуть орех или соседа',
    pad: { layout: 'move', a: 'Бур', b: 'Толкнуть' },
    time: 80,
    showScores: true,
    maps: [{ id: 'nuts', name: 'Ореховый' }, { id: 'jelly', name: 'Желейный' }, { id: 'waffle', name: 'Вафельный' }],

    create(G) {
      const n = G.players.length, map = G.map || 'nuts';
      const CS = n <= 2 ? 64 : n <= 4 ? 59 : 54;
      const C = n <= 2 ? 19 : n <= 4 ? 23 : 28;
      const ROWS = n <= 2 ? 10 : n <= 4 ? 11 : 12; // ряд 0 — воздух над тортом
      // низ торта выше полоски очков
      const N = C * ROWS, X0 = Math.round((1600 - C * CS) / 2), Y0 = 826 - ROWS * CS, R = Math.round(CS * 0.45);
      const PX = (x) => X0 + (x + 0.5) * CS, PY = (y) => Y0 + (y + 0.5) * CS;
      const K60 = CS / 60;

      const mat = new Uint8Array(N), item = new Uint8Array(N), dmg = new Float32Array(N), rockAt = new Array(N).fill(null);
      let rocks = [], flyers = [], crumbs = [], dirty = new Set();
      let clockT = 0, hot = false, glaze = 0, flooded = ROWS, spawnT = 0, leftTick = 99, statusT = 0, demoT = 0, rockT = 6;
      const plates = [];
      for (let i = 0; i < n; i++) plates.push({ c: Math.max(1, Math.min(C - 2, Math.round((i + 0.5) * C / n - 0.5))), loot: [], bump: 0 });

      /* ---------- торт ---------- */
      const LAYERS = map === 'jelly' ? [1, 2, 1, 5, 6, 3, 1, 5, 2, 6, 3, 6] : map === 'waffle' ? [1, 2, 4, 1, 3, 2, 4, 6, 2, 3, 4, 6] : [1, 2, 1, 3, 6, 2, 1, 6, 2, 3, 6, 6];
      for (let r = 1; r < ROWS; r++) for (let c = 0; c < C; c++) mat[r * C + c] = LAYERS[r - 1];
      if (map === 'jelly') { // в киселе есть сухие перемычки
        for (let r = 1; r < ROWS; r++) for (let c = 0; c < C; c++) if (mat[r * C + c] === 5 && (c + r * 2) % 7 === 0) mat[r * C + c] = 1;
      }
      if (map === 'waffle') { // готовые ходы
        for (let k = 0; k < n + 1; k++) {
          const c = Math.round((k + 0.5) * C / (n + 1) - 0.5), depth = 3 + ((k * 3) % (ROWS - 5));
          for (let r = 1; r <= depth; r++) mat[r * C + c] = 0;
        }
        for (const r of [4, ROWS - 3]) for (let c = 2; c < C - 2; c++) if ((c + r) % 9 < 6) mat[r * C + c] = 0;
      }
      // орехи и шоколад: не под самым верхом, не друг на друге
      function addRock(c, r) {
        const i = r * C + c;
        if (rockAt[i] || mat[i] === 0 || mat[i] === 5) return false;
        if (r + 1 < ROWS && (mat[i + C] === 0 || rockAt[i + C])) return false;
        const q = { c, r, y: r, st: 0, t: 0, v: 0, ox: 0, kind: Math.random() < 0.6 ? 0 : 1, fell: 0 };
        rocks.push(q); rockAt[i] = q; item[i] = 0; return true;
      }
      const wantRocks = Math.round(C * (ROWS - 1) * (map === 'nuts' ? 0.082 : 0.052));
      for (let t = 0, got = 0; t < 600 && got < wantRocks; t++) if (addRock((Math.random() * C) | 0, 2 + ((Math.random() * (ROWS - 3)) | 0))) got++;

      function valueAt(r) {
        const f = (r - 1) / (ROWS - 2), q = Math.random();
        if (f < 0.35) return q < 0.92 ? 1 : 3;
        if (f < 0.7) return q < 0.5 ? 1 : q < 0.95 ? 3 : 5;
        return q < 0.55 ? 3 : 5;
      }
      const wantItems = 16 + n * 5;
      function addItem(deep) {
        for (let t = 0; t < 30; t++) {
          const c = (Math.random() * C) | 0, u = deep ? Math.sqrt(Math.random()) : Math.random();
          const r = 1 + Math.min(ROWS - 2, (u * (ROWS - 1)) | 0), i = r * C + c;
          if (r >= flooded || mat[i] === 0 || item[i] || rockAt[i]) continue;
          if (G.players.some((p) => p.data.cx != null && Math.abs(p.data.cx - c) + Math.abs(p.data.cy - r) < 3)) continue;
          item[i] = valueAt(r); return true;
        }
        return false;
      }
      for (let k = 0; k < wantItems; k++) addItem(false);
      // у каждого блюдца по одному лёгкому цукату прямо под ногами
      for (const pl of plates) { const i = C + pl.c; if (!rockAt[i] && mat[i]) item[i] = 1; }

      /* ---------- слои картинки ---------- */
      let K = 0, bg = null, bx = null, sp = null;
      function sprite(k, fn, half) {
        const c = mk(half * 2 * k, half * 2 * k), x = c.getContext('2d');
        x.scale(k, k); x.translate(half, half); fn(x); return c;
      }
      // узор материала внутри клетки
      function matFill(c, m, x, y, rnd, col, row) {
        c.fillStyle = BASE[m]; c.fillRect(x, y, CS, CS);
        if (m === 1 || m === 6) {
          for (let k = 0; k < 9; k++) ell(c, x + 4 + rnd() * (CS - 8), y + 4 + rnd() * (CS - 8), 1.5 + rnd() * 3.5, 1 + rnd() * 2.4, DARK[m], rnd() * 3);
          for (let k = 0; k < 3; k++) ell(c, x + 6 + rnd() * (CS - 12), y + 6 + rnd() * (CS - 12), 1.5 + rnd() * 2, 1.2, m === 1 ? '#FFDD96' : '#BE7C58', rnd() * 3);
          if (m === 6 && rnd() < 0.5) ell(c, x + CS * (0.2 + rnd() * 0.6), y + CS * (0.2 + rnd() * 0.6), 4, 3, '#4A2416', rnd());
        } else if (m === 2) {
          c.strokeStyle = DARK[2]; c.lineWidth = 4; c.lineCap = 'round';
          for (let k = 0; k < 3; k++) { const yy = y + CS * (0.2 + k * 0.3), x1 = x + 5 + rnd() * 10; c.beginPath(); c.moveTo(x1, yy); c.quadraticCurveTo(x1 + CS * 0.25, yy - 8, x1 + CS * 0.5, yy); c.stroke(); }
          if (rnd() < 0.45) { c.fillStyle = any2(rnd, ['#FF4F79', '#4DB8FF', '#8EDB4F']); c.fillRect(x + rnd() * (CS - 8), y + rnd() * (CS - 6), 7, 3); }
        } else if (m === 3) {
          for (let k = 0; k < 5; k++) ell(c, x + 6 + rnd() * (CS - 12), y + 6 + rnd() * (CS - 12), 2.4, 1.6, '#FFC9A0', rnd() * 3);
          ell(c, x + CS * (0.25 + rnd() * 0.4), y + CS * 0.3, 10, 3.5, '#FF8A9C', -0.25);
          ell(c, x + CS * (0.3 + rnd() * 0.5), y + CS * 0.75, 7, 4, DARK[3], 0.3);
        } else if (m === 4) {
          c.strokeStyle = DARK[4]; c.lineWidth = 4; const s = CS / 3;
          for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) { c.fillStyle = '#C98534'; c.fillRect(x + q * s + 4, y + k * s + 4, s - 8, s - 8); c.fillStyle = '#F2B863'; c.fillRect(x + q * s + 4, y + k * s + s - 7, s - 8, 3); }
        } else if (m === 5) {
          for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(x + 8 + rnd() * (CS - 16), y + 8 + rnd() * (CS - 16), 2 + rnd() * 5, 0, TAU); c.strokeStyle = '#D9A6F5'; c.lineWidth = 2.5; c.stroke(); }
          ell(c, x + CS * 0.35, y + CS * 0.28, 11, 3.5, '#C98BEA', -0.2);
        }
      }
      function any2(rnd, a) { return a[(rnd() * a.length) | 0]; }
      const at = (c, r) => (r < 0 || r >= ROWS || c < 0 || c >= C) ? -1 : mat[r * C + c];
      function cell(i) {
        const c = bx, col = i % C, row = (i / C) | 0;
        if (row === 0) return;
        const x = X0 + col * CS, y = Y0 + row * CS, m = mat[i], rnd = seeded(i + 7);
        c.save(); c.beginPath(); c.rect(x, y, CS, CS); c.clip();
        if (m) {
          matFill(c, m, x, y, rnd, col, row);
          // волнистая граница слоя
          const above = row > 1 ? LAYERS[row - 2] : 0;
          if (above && above !== m && at(col, row - 1) !== 0) {
            c.beginPath(); c.moveTo(x, y);
            for (let k = 0; k <= 8; k++) { const xx = x + k * CS / 8; c.lineTo(xx, y + 6 + Math.sin(xx * 0.075 + row * 2) * 4); }
            c.lineTo(x + CS, y); c.closePath(); c.fillStyle = BASE[above]; c.fill();
            c.beginPath(); for (let k = 0; k <= 8; k++) { const xx = x + k * CS / 8; c[k ? 'lineTo' : 'moveTo'](xx, y + 6 + Math.sin(xx * 0.075 + row * 2) * 4); }
            c.strokeStyle = 'rgba(43,26,61,0.35)'; c.lineWidth = 2.5; c.stroke();
          }
          if (dmg[i] > 0.05) { // трещины
            c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath();
            for (let k = 0; k < 2 + dmg[i] * 4; k++) { const a = rnd() * TAU; c.moveTo(x + CS / 2, y + CS / 2); c.lineTo(x + CS / 2 + Math.cos(a) * CS * 0.22, y + CS / 2 + Math.sin(a) * CS * 0.22); c.lineTo(x + CS / 2 + Math.cos(a + 0.3) * CS * 0.45 * dmg[i], y + CS / 2 + Math.sin(a + 0.3) * CS * 0.45 * dmg[i]); }
            c.stroke();
          }
        } else {
          c.fillStyle = '#5A2F2A'; c.fillRect(x, y, CS, CS);
          for (let k = 0; k < 6; k++) dot(c, x + rnd() * CS, y + rnd() * CS, 1.5 + rnd() * 2, '#75423A');
          // края соседнего теста свисают в ход
          for (let s = 0; s < 4; s++) {
            const dd = DIRS[s], nm = at(col + dd[0], row + dd[1]);
            if (nm === 0 || (nm === -1 && row + dd[1] < ROWS && col + dd[0] >= 0 && col + dd[0] < C)) continue;
            const col2 = nm > 0 ? BASE[nm] : '#E7A95A';
            c.save(); c.translate(x + CS / 2, y + CS / 2); c.rotate([0, Math.PI, Math.PI / 2, -Math.PI / 2][s]);
            const h = CS / 2;
            c.beginPath(); c.moveTo(h + 2, -h - 2); c.lineTo(h - 7, -h - 2);
            for (let k = 0; k < 4; k++) { const y1 = -h + k * CS / 4; c.quadraticCurveTo(h - 12 - rnd() * 5, y1 + CS / 8, h - 7, y1 + CS / 4); }
            c.lineTo(h + 2, h + 2); c.closePath(); c.fillStyle = col2; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
            c.restore();
          }
          if (at(col, row - 1) > 0) { c.fillStyle = 'rgba(43,26,61,0.3)'; c.fillRect(x, y + 9, CS, 7); }
        }
        if (row === 1 && m) { // розовая помадка сверху
          c.beginPath(); c.moveTo(x - 2, y - 2); c.lineTo(x + CS + 2, y - 2); c.lineTo(x + CS + 2, y + 11);
          const d1 = 10 + rnd() * 16;
          c.quadraticCurveTo(x + CS * 0.82, y + 13, x + CS * 0.7, y + 11); c.bezierCurveTo(x + CS * 0.68, y + d1 + 12, x + CS * 0.38, y + d1 + 12, x + CS * 0.36, y + 12);
          c.quadraticCurveTo(x + CS * 0.2, y + 9, x - 2, y + 11); c.closePath(); paint(c, '#FF86B3', 3);
          ell(c, x + CS * 0.5, y + 6, CS * 0.22, 2.5, '#FFC2DA');
          c.fillStyle = any2(rnd, ['#FFE14D', '#4DB8FF', '#FFF']); c.fillRect(x + rnd() * (CS - 10), y + 3, 8, 3.5);
        }
        c.restore();
        if (row === 1 && m) { c.fillStyle = INK; c.fillRect(x, y - 2, CS, 4); }
      }
      function build(k) {
        K = k;
        sp = {
          1: sprite(k, artCandy, 24), 3: sprite(k, artCherry, 24), 5: sprite(k, artGold, 24),
          nut: sprite(k, artNut, 34), choc: sprite(k, artChoc, 34),
        };
        bg = mk(1600 * k, 900 * k);
        bx = bg.getContext('2d'); bx.scale(k, k);
        const c = bx, w = C * CS, top = Y0 + CS, h = (ROWS - 1) * CS;
        // стойка и тень торта
        c.fillStyle = 'rgba(43,26,61,0.25)'; rr(c, X0 - 14, top + 16, w + 40, h + 2, 30); c.fill();
        rr(c, X0 - 30, top + h - 8, w + 60, 26, 13); paint(c, '#F4F1FA', 5);
        rr(c, X0 - 12, top - 4, w + 24, h + 8, 20); paint(c, '#E7A95A', 6);
        for (let i = C; i < N; i++) cell(i);
        // блюдца на крыше торта
        G.players.forEach((p, i) => {
          const pl = plates[i], x = PX(pl.c), y = top - 5;
          ell(c, x + 3, y + 5, CS * 0.92, 11, 'rgba(43,26,61,0.3)');
          c.beginPath(); c.ellipse(x, y, CS * 0.92, 12, 0, 0, TAU); paint(c, '#FFF8E7', 4);
          c.beginPath(); c.ellipse(x, y - 1, CS * 0.66, 7, 0, 0, TAU); paint(c, p.color, 3);
        });
        dirty.clear();
      }
      function touch(i) {
        dirty.add(i);
        const c = i % C, r = (i / C) | 0;
        for (const d of DIRS) if (at(c + d[0], r + d[1]) >= 0) dirty.add((r + d[1]) * C + c + d[0]);
      }

      /* ---------- добыча ---------- */
      const posX = (d) => d.cx + (d.tx - d.cx) * d.m, posY = (d) => d.cy + (d.ty - d.cy) * d.m;
      const carried = (d) => d.carry.reduce((a, b) => a + b, 0);
      function crumbsAt(c, r, col, k) {
        for (let j = 0; j < k && crumbs.length < 110; j++) crumbs.push({ x: PX(c) + G.rand(-14, 14), y: PY(r) + G.rand(-14, 14), vx: G.rand(-150, 150), vy: G.rand(-230, -40), t: 0, s: G.rand(4, 9), col });
      }
      function take(p, i) {
        const d = p.data, v = item[i];
        if (!v || d.carry.length >= CAP || d.noPick > 0) return false;
        item[i] = 0; d.carry.push(v);
        G.sfx(v > 1 ? 'coin' : 'pop', { vol: 0.35, pitch: v === 5 ? 1.5 : 1.1 });
        if (v === 5) G.popup('Золото!', PX(i % C), PY((i / C) | 0) - 26, '#C98A00');
        if (d.carry.length === CAP) G.popup('Полные ручки — наверх!', PX(i % C), PY((i / C) | 0) - 60, INK);
        return true;
      }
      // рассыпать k штук добычи по пустым клеткам рядом
      function scatter(p, k) {
        const d = p.data, c0 = Math.round(posX(d)), r0 = Math.round(posY(d));
        const q = [r0 * C + c0], seen = new Set(q), free = [];
        for (let h = 0; h < q.length && free.length < k + 8; h++) {
          const i = q[h], c = i % C, r = (i / C) | 0;
          if (h > 0 && !item[i] && r < flooded) free.push(i);
          for (const dd of DIRS) {
            const x = c + dd[0], y = r + dd[1];
            if (at(x, y) !== 0 || y >= flooded || rockAt[y * C + x]) continue;
            const j = y * C + x;
            if (!seen.has(j)) { seen.add(j); q.push(j); }
          }
        }
        for (; k > 0 && d.carry.length; k--) {
          const v = d.carry.pop();
          if (!free.length) continue;
          const j = free.splice((Math.random() * Math.min(free.length, 6)) | 0, 1)[0];
          flyers.push({ x: PX(posX(d)), y: PY(posY(d)), i: j, v, t: 0 });
        }
      }
      function squash(p) {
        const d = p.data;
        d.flat = 2; d.safe = 3.2; d.dash = 0;
        if (d.m > 0.5) { d.cx = d.tx; d.cy = d.ty; } d.tx = d.cx; d.ty = d.cy; d.m = 0;
        d.noPick = 2.6;
        scatter(p, d.carry.length);
        G.popup(any(OUCH), PX(d.cx), PY(d.cy) - 40, '#D7263D');
        G.sfx('splat', { vol: 0.7, pitch: 0.7 }); G.buzz(p, 250); G.shake(9);
        G.burst('drops', PX(d.cx), PY(d.cy), { n: 14, color: p.color, power: 0.8 });
        G.burst('stars', PX(d.cx), PY(d.cy), { n: 7, power: 0.7 });
      }
      function bonk(by, p, k) {
        const d = p.data;
        if (d.flat > 0 || d.safe > 0 || p === by) return false;
        d.stun = 0.6; d.safe = 1.6; d.noPick = 1.2;
        const had = d.carry.length;
        scatter(p, k);
        if (p.jelly) p.jelly.poke(by.data.dx, by.data.dy, 1);
        G.popup(had ? 'Эй, моё!' : 'Ой!', PX(posX(d)), PY(posY(d)) - 40, '#D7263D');
        G.sfx('bump', { vol: 0.7 }); G.buzz(p, 120); G.shake(4);
        G.burst('stars', PX(posX(d)), PY(posY(d)), { n: 6, power: 0.6 });
        return true;
      }
      function push(p) {
        const d = p.data;
        const x = posX(d) + d.dx, y = posY(d) + d.dy;
        for (const q of G.players) {
          if (q === p) continue;
          if (Math.abs(posX(q.data) - x) < 0.8 && Math.abs(posY(q.data) - y) < 0.8 || Math.abs(posX(q.data) - posX(d)) < 0.6 && Math.abs(posY(q.data) - posY(d)) < 0.6) {
            if (bonk(p, q, 2)) {
              // сдвинуть на клетку, если там пусто
              const e = q.data, c = Math.round(posX(e)) + d.dx, r = Math.round(posY(e)) + d.dy;
              if (at(c, r) === 0 && r < flooded && !rockAt[r * C + c]) { e.cx = Math.round(posX(e)); e.cy = Math.round(posY(e)); e.tx = c; e.ty = r; e.m = 0.01; }
              if (p.jelly) p.jelly.squash(0.6);
              return;
            }
          }
        }
        if (d.dx) {
          const c = Math.round(posX(d)) + d.dx, r = Math.round(posY(d));
          if (c >= 0 && c < C) {
            const q = rockAt[r * C + c], c2 = c + d.dx;
            if (q && q.st < 2 && at(c2, r) === 0 && !rockAt[r * C + c2]) {
              rockAt[r * C + c] = null; rockAt[r * C + c2] = q; q.c = c2; q.ox = -d.dx; q.st = 0; q.by = p;
              if (p.jelly) p.jelly.squash(0.8);
              G.sfx('clunk', { vol: 0.6 }); G.burst('dust', PX(c), PY(r) + CS * 0.35, { n: 6, power: 0.6 });
              return;
            }
          }
        }
        G.sfx('whoosh', { vol: 0.25, pitch: 1.5 });
        if (p.jelly) p.jelly.poke(-d.dx, -d.dy, 0.5);
      }

      /* ---------- движение ---------- */
      function enterable(x, y) { return x >= 0 && x < C && y >= 0 && y < flooded && !rockAt[y * C + x]; }
      function moveSpeed(d) {
        let v = d.cy === 0 && d.ty === 0 ? 7 : 5.2;
        v -= d.carry.length * 0.22;
        if (mat[d.ty * C + d.tx] === 5 || mat[d.cy * C + d.cx] === 5) v *= 0.45;
        return d.dash > 0 ? v * 2.3 : v;
      }
      function want(p) {
        const ix = p.inp.x, iy = p.inp.y, ax = Math.abs(ix), ay = Math.abs(iy);
        const out = [];
        if (ax > 0.3) out.push([Math.sign(ix), 0, ax]);
        if (ay > 0.3) out.push([0, Math.sign(iy), ay]);
        if (out.length === 2 && ay > ax) out.reverse();
        return out;
      }
      function walk(p, dt) {
        const d = p.data;
        const dirs = G.frozen ? [] : want(p);
        d.digging = -1;
        if (d.dash > 0 && !dirs.length) dirs.push([d.dx, d.dy, 1]);
        let rest = dt;
        for (let guard = 0; guard < 3 && rest > 0.0001; guard++) {
          if (d.tx !== d.cx || d.ty !== d.cy) {
            const w = dirs[0];
            if (w && w[0] === d.cx - d.tx && w[1] === d.cy - d.ty) { const a = d.cx, b = d.cy; d.cx = d.tx; d.cy = d.ty; d.tx = a; d.ty = b; d.m = 1 - d.m; d.dx = w[0]; d.dy = w[1]; }
            const v = moveSpeed(d), need = (1 - d.m) / v;
            if (rest < need) { d.m += rest * v; rest = 0; }
            else { rest -= need; d.cx = d.tx; d.cy = d.ty; d.m = 0; }
            take(p, Math.round(posY(d)) * C + Math.round(posX(d)));
            continue;
          }
          take(p, d.cy * C + d.cx);
          if (!dirs.length) break;
          let went = false;
          for (let k = 0; k < dirs.length && !went; k++) {
            const [sx, sy] = dirs[k], x = d.cx + sx, y = d.cy + sy;
            if (k === 0) { d.dx = sx; d.dy = sy; if (sx) d.face = sx; }
            if (!enterable(x, y)) continue;
            const i = y * C + x, m = mat[i];
            d.dx = sx; d.dy = sy; if (sx) d.face = sx;
            if (m && m !== 5) {
              let time = DIG[m] * (1 + d.carry.length * 0.07);
              if (d.dash > 0) time *= 0.2;
              const was = dmg[i];
              dmg[i] += rest / time; d.digging = i; went = true;
              if (dmg[i] >= 1) {
                mat[i] = 0; dmg[i] = 0; touch(i);
                crumbsAt(x, y, BASE[m], 5);
                G.sfx(m === 4 ? 'crack' : 'plop', { vol: m === 4 ? 0.3 : 0.16, pitch: G.rand(0.8, 1.4) });
                d.tx = x; d.ty = y; d.m = 0; take(p, i); rest *= 0.3;
              } else {
                if (((was * 3) | 0) !== ((dmg[i] * 3) | 0)) { dirty.add(i); crumbsAt(x, y, BASE[m], 2); if (p.jelly) p.jelly.squash(0.25); }
                rest = 0;
              }
            } else { d.tx = x; d.ty = y; d.m = 0; went = true; }
          }
          if (!went) break;
        }
      }

      function bank(p, i, dt) {
        const d = p.data, pl = plates[i];
        d.bankT -= dt;
        if (!d.carry.length || d.bankT > 0 || Math.round(posY(d)) !== 0 || Math.abs(posX(d) - pl.c) > 1.1) return;
        const v = d.carry.pop(), pts = v * (hot ? 2 : 1);
        d.bankT = 0.09; pl.loot.push(v); if (pl.loot.length > 9) pl.loot.shift(); pl.bump = 1;
        d.banked += pts;
        G.addScore(p, pts, PX(posX(d)) + G.rand(-20, 20), PY(0) - 40 - d.carry.length * 8);
        G.sfx('coin', { vol: 0.5, pitch: 1 + (CAP - d.carry.length) * 0.08 });
        flyers.push({ x: PX(posX(d)), y: PY(0), tx: PX(pl.c), ty: PY(0) + CS * 0.25, v, t: 0 });
        if (!d.carry.length) { d.emote = any(YUM); d.emoteT = 1; if (p.jelly && p.jelly.celebrate) p.jelly.celebrate(); G.burst('confetti', PX(pl.c), PY(0) - 20, { n: 14, power: 0.6 }); }
      }

      function stepRocks(dt) {
        for (const q of rocks) {
          if (q.ox) q.ox = Math.sign(q.ox) * Math.max(0, Math.abs(q.ox) - dt * 7);
          const below = q.r + 1;
          const held = below >= ROWS || mat[below * C + q.c] !== 0 || rockAt[below * C + q.c] !== null;
          if (q.st === 0) {
            if (!held && !q.ox) { q.st = 1; q.t = 0.75; G.sfx('wobble', { vol: 0.25 }); }
          } else if (q.st === 1) {
            if (held) q.st = 0;
            else if ((q.t -= dt) <= 0) { q.st = 2; q.v = 2; q.fell = 0; }
          } else {
            q.v = Math.min(9, q.v + 16 * dt);
            let move = q.v * dt;
            if (q.y >= q.r && held) { move = 0; }
            else q.y += move;
            while (q.y >= q.r + 1) {
              const j = (q.r + 1) * C + q.c;
              rockAt[q.r * C + q.c] = null; rockAt[j] = q; q.r++; q.fell++;
              if (item[j]) item[j] = 0;
              const nx = q.r + 1;
              if (nx >= ROWS || mat[nx * C + q.c] !== 0 || rockAt[nx * C + q.c]) { q.y = q.r; move = 0; break; }
            }
            for (const p of G.players) {
              const d = p.data;
              if (d.flat > 0 || d.safe > 0) continue;
              const dy = posY(d) - q.y;
              if (Math.abs(posX(d) - q.c) < 0.62 && dy > -0.25 && dy < 0.85) {
                squash(p);
                if (q.by && q.by !== p) G.addScore(q.by, 2, PX(q.c), PY(q.y) - 40);
              }
            }
            if (move === 0) {
              q.st = 0; q.y = q.r; q.by = null;
              G.sfx('bump', { vol: Math.min(0.8, 0.25 + q.fell * 0.15), pitch: 0.6 }); G.shake(Math.min(10, 2 + q.fell * 2));
              G.burst('dust', PX(q.c), PY(q.r) + CS * 0.4, { n: 8, power: 0.7 });
              // дно киселя и орех на орехе: больше не трясётся
            }
          }
        }
      }

      function flood(dt) {
        const max = (ROWS - 1) * 0.55;
        glaze = Math.min(max, glaze + max / (HOT - 4) * dt);
        const line = Math.ceil(ROWS - glaze);
        if (line >= flooded) return;
        flooded = line;
        for (let c = 0; c < C; c++) item[line * C + c] = 0;
        G.sfx('slurp', { vol: 0.5, pitch: 0.8 }); G.shake(5);
        G.players.forEach((p) => {
          const d = p.data;
          if (Math.max(d.cy, d.ty) < flooded) return;
          const c = Math.round(posX(d));
          G.burst('drops', PX(c), PY(posY(d)), { n: 12, color: '#FF86B3', power: 0.9 });
          if (d.carry.length) d.carry.splice(0, Math.ceil(d.carry.length / 2));
          d.cx = d.tx = c; d.cy = d.ty = 0; d.m = 0; d.stun = 1; d.safe = 2; d.path = null;
          if (p.jelly && p.jelly.spawn) p.jelly.spawn();
          G.popup('Буль! Выплюнуло наверх', PX(c), PY(0) - 40, '#D9457A'); G.buzz(p, 200);
        });
        flyers = flyers.filter((f) => f.tx != null || ((f.i / C) | 0) < flooded);
      }

      /* ---------- боты: самый дешёвый путь по торту ---------- */
      const cost = new Float32Array(N), from = new Int16Array(N), done = new Uint8Array(N);
      function underRock(i) {
        for (let k = 1; k <= 3; k++) {
          const j = i - C * k;
          if (j < 0) return 0;
          if (rockAt[j]) return rockAt[j].st > 0 ? 6 : k === 1 ? 1.2 : 0.4;
          if (mat[j] !== 0) return 0;
        }
        return 0;
      }
      function routes(start, smart) {
        cost.fill(1e9); done.fill(0); from.fill(-1); cost[start] = 0;
        const open = [start];
        while (open.length) {
          let bi = 0;
          for (let k = 1; k < open.length; k++) if (cost[open[k]] < cost[open[bi]]) bi = k;
          const i = open[bi]; open[bi] = open[open.length - 1]; open.pop();
          if (done[i]) continue;
          done[i] = 1;
          const c = i % C, r = (i / C) | 0;
          for (const dd of DIRS) {
            const x = c + dd[0], y = r + dd[1];
            if (!enterable(x, y)) continue;
            const j = y * C + x, m = mat[j];
            const w = cost[i] + (y === 0 ? 0.15 : 0.2) + (m === 5 ? 0.25 : DIG[m]) + (smart ? underRock(j) : 0);
            if (w < cost[j]) { cost[j] = w; from[j] = i; open.push(j); }
          }
        }
      }
      function pathTo(j) { const out = []; while (from[j] >= 0) { out.push(j); j = from[j]; } return out.reverse(); }
      function think(p, idx) {
        const d = p.data, L = G.level, here = d.ty * C + d.tx, pl = plates[idx];
        routes(here, Math.random() < 0.35 + L * 0.65);
        const home = cost[pl.c], load = carried(d);
        let back = d.carry.length >= CAP || (d.carry.length && (load >= 5 + L * 5 + d.greed || G.left < home * 1.25 + 3.5 - L));
        if (hot && load >= 3 && Math.random() < 0.6) back = true;
        let best = -1;
        if (!back) {
          let bs = 0;
          for (let i = 0; i < N; i++) {
            if (!item[i] || cost[i] >= 1e9) continue;
            let v = item[i] / (0.9 + cost[i]) * (1 + Math.random() * (1.1 - L));
            for (const q of G.players) if (q !== p && q.bot && q.data.goal === i) v *= 0.45;
            if (v > bs) { bs = v; best = i; }
          }
          if (best < 0) back = d.carry.length > 0;
        }
        if (back) best = pl.c;
        if (best < 0 || cost[best] >= 1e9) { // гуляем
          const opts = [];
          for (let i = 0; i < N; i++) if (cost[i] < 3) opts.push(i);
          best = opts.length ? any(opts) : here;
        }
        d.goal = best; d.path = pathTo(best);
      }

      function animate(dt) {
        for (const p of G.players) {
          const d = p.data;
          if (d.emoteT > 0) d.emoteT -= dt;
          const dig = d.digging >= 0 ? Math.sin(clockT * 34) * 3 : 0;
          G.place(p, PX(posX(d)) + d.dx * dig, PY(posY(d)) + 2 + d.dy * dig, { r: R, dt: Math.max(dt, 0.001), facing: d.face, grounded: true });
        }
        for (const pl of plates) if (pl.bump > 0) pl.bump = Math.max(0, pl.bump - dt * 4);
        for (let i = crumbs.length - 1; i >= 0; i--) {
          const q = crumbs[i];
          q.t += dt; q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
          if (q.t > 0.55) crumbs.splice(i, 1);
        }
        for (let i = flyers.length - 1; i >= 0; i--) {
          const f = flyers[i];
          f.t += dt * (f.tx != null ? 3.5 : 2);
          if (f.t >= 1) {
            if (f.tx == null && !item[f.i] && ((f.i / C) | 0) < flooded) item[f.i] = f.v;
            flyers.splice(i, 1);
          }
        }
      }

      function say(t, s) { G.status(t); statusT = s || 2; }

      return {
        start() {
          if (G.fx) G.fx.floorY = 830;
          G.players.forEach((p, i) => {
            const c = plates[i].c;
            Object.assign(p.data, { cx: c, cy: 0, tx: c, ty: 0, m: 0, dx: 0, dy: 1, face: c > C / 2 ? -1 : 1, carry: [], banked: 0, dash: 0, cd: 0, pcd: 0, flat: 0, stun: 0, safe: 0, noPick: 0, bankT: 0, digging: -1, emoteT: 0, path: null, goal: -1, thinkT: 0.2 + Math.random() * 0.3, greed: Math.random() * 3, _pl: null });
            p.score = 0;
            G.place(p, PX(c), PY(0), { r: R });
          });
          say('Копаем!', 2);
        },

        idle(dt) {
          clockT += dt; demoT -= dt;
          if (demoT <= 0 && G.time === 0) { demoT = 1.4; const p = any(G.players); if (p && p.jelly) p.jelly.squash(0.6); }
          for (const p of G.players) p.data.digging = -1;
          animate(dt);
        },

        update(dt) {
          clockT += dt;
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
          if (!hot && G.left <= HOT) {
            hot = true; say('Глазурь поднимается! Всё донесённое — вдвойне', 3.5);
            G.sfx('fanfare', { vol: 0.5 }); G.shake(10);
          }
          const sec = Math.ceil(G.left);
          if (sec <= 5 && sec > 0 && sec !== leftTick) { leftTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }
          if (hot) flood(dt);

          G.players.forEach((p, idx) => {
            const d = p.data;
            d.cd = Math.max(0, d.cd - dt); d.pcd = Math.max(0, d.pcd - dt); d.noPick = Math.max(0, d.noPick - dt);
            d.safe = Math.max(0, d.safe - dt); d.dash = Math.max(0, d.dash - dt);
            if (d.flat > 0) { d.flat -= dt; d.digging = -1; if (d.flat <= 0 && p.jelly && p.jelly.spawn) p.jelly.spawn(); return; }
            if (d.stun > 0) { d.stun -= dt; d.digging = -1; if (d.tx !== d.cx || d.ty !== d.cy) { d.m += dt * 7; if (d.m >= 1) { d.cx = d.tx; d.cy = d.ty; d.m = 0; } } return; }
            if (p.inp.aPressed && d.cd <= 0) {
              const w = want(p)[0];
              if (w) { d.dx = w[0]; d.dy = w[1]; if (w[0]) d.face = w[0]; }
              d.dash = 0.36; d.cd = 2.4; d.hitList = [];
              G.sfx('whoosh', { vol: 0.55 }); G.sfx('crack', { vol: 0.2 });
              if (p.jelly) p.jelly.squash(0.8);
            }
            if (p.inp.bPressed && d.pcd <= 0) { d.pcd = 0.55; push(p); }
            walk(p, dt);
            if (d.dash > 0) {
              if (Math.random() < 0.6) crumbsAt(posX(d), posY(d), '#FFF3C4', 1);
              for (const q of G.players) if (q !== p && d.hitList.indexOf(q) < 0 && Math.abs(posX(q.data) - posX(d)) < 0.7 && Math.abs(posY(q.data) - posY(d)) < 0.7) {
                if (bonk(p, q, Math.ceil(q.data.carry.length / 2))) d.hitList.push(q);
              }
            }
            bank(p, idx, dt);
          });
          stepRocks(dt);

          // торт «допекает» новую добычу и новые орехи
          spawnT -= dt; rockT -= dt;
          if (spawnT <= 0) {
            spawnT = 0.45;
            let have = 0;
            for (let i = 0; i < N; i++) if (item[i]) have++;
            if (have < wantItems) addItem(true);
          }
          if (rockT <= 0) {
            rockT = hot ? 1.6 : 3.5;
            if (rocks.length < wantRocks * 1.4) {
              for (let t = 0; t < 12; t++) {
                const c = (Math.random() * C) | 0, r = 2 + ((Math.random() * (ROWS - 3)) | 0);
                if (G.players.some((p) => Math.abs(p.data.cx - c) + Math.abs(p.data.cy - r) < 4)) continue;
                if (addRock(c, r)) break;
              }
            }
          }
          animate(dt);
        },

        timeUp() {
          const top = Math.max(...G.players.map((p) => p.score));
          const tied = G.players.filter((p) => p.score === top);
          if (tied.length > 1) { // ничью решает то, что в руках
            tied.sort((a, b) => carried(b.data) - carried(a.data) || Math.random() - 0.5);
            G.addScore(tied[0], 1, PX(posX(tied[0].data)), PY(posY(tied[0].data)) - 70);
          }
          let lead = null;
          for (const p of G.players) if (!lead || p.score > lead.score) lead = p;
          if (lead) {
            const d = lead.data; d.flat = 0; d.emote = 'Главный кладоискатель!'; d.emoteT = 9;
            if (lead.jelly && lead.jelly.celebrate) lead.jelly.celebrate();
            G.burst('confetti', PX(posX(d)), PY(posY(d)) - 40, { n: 50, power: 0.9 });
          }
          G.status(''); G.sfx('whistle', { vol: 0.6 }); G.shake(8);
        },

        bot(p, dt) {
          const d = p.data, L = G.level, inp = p.inp, idx = G.players.indexOf(p);
          inp.a = false; inp.b = false; inp.x = 0; inp.y = 0;
          if (d.cx === undefined || d.flat > 0 || d.stun > 0) return;
          d.thinkT -= dt;
          if (d.thinkT <= 0 || !d.path) { d.thinkT = 0.9 - L * 0.55 + Math.random() * 0.2; think(p, idx); }
          // слабый бот иногда замирает и чешет затылок
          d.nap = (d.nap || 0) - dt;
          if (d.nap < -2 && Math.random() < dt * (1 - L) * 0.5) d.nap = 0.6;
          if (d.nap > 0) return;
          const here = d.ty * C + d.tx;
          // увернуться от ореха над головой
          const q = d.ty > 0 ? (rockAt[here - C] || (d.ty > 1 && mat[here - C] === 0 ? rockAt[here - 2 * C] : null)) : null;
          if (q && q.st > 0 && Math.random() < 0.25 + L * 0.75) {
            const s = enterable(d.tx + 1, d.ty) ? (enterable(d.tx - 1, d.ty) && d.tx > C / 2 ? -1 : 1) : -1;
            inp.x = s; d.path = null; d.thinkT = 0.3;
            if (L > 0.6 && d.cd <= 0) inp.a = true;
            return;
          }
          // толкнуть соседа с добычей, буром пробить дорогу
          for (const o of G.players) {
            if (o === p || o.data.safe > 0 || o.data.flat > 0) continue;
            const ox = posX(o.data) - posX(d), oy = posY(o.data) - posY(d);
            if (o.data.carry.length > 1 && Math.abs(ox) + Math.abs(oy) < 1.3 && d.pcd <= 0 && Math.random() < dt * L * 4) {
              if (Math.abs(ox) > Math.abs(oy)) inp.x = Math.sign(ox); else inp.y = Math.sign(oy);
              d.dx = inp.x; d.dy = inp.y; inp.b = true;
              return;
            }
          }
          const path = d.path;
          if (!path) return;
          while (path.length && path[0] === d.cy * C + d.cx && d.cx === d.tx && d.cy === d.ty) path.shift();
          let next = path[0];
          if (next === here && (d.cx !== d.tx || d.cy !== d.ty)) next = path[1] === undefined ? next : path[1];
          if (next === undefined) { d.path = null; return; }
          const nx = next % C, ny = (next / C) | 0;
          const fx = next === here ? d.cx : d.tx, fy = next === here ? d.cy : d.ty;
          if (Math.abs(nx - fx) + Math.abs(ny - fy) > 1) { d.path = null; return; }
          inp.x = nx - fx; inp.y = ny - fy;
          if (rockAt[next]) { d.path = null; return; }
          if (d.cd <= 0 && path.length > 2 && Math.random() < dt * L * 1.2 && path[2] - path[1] === path[1] - path[0] && mat[next]) inp.a = true;
        },

        draw(ctx) {
          const k = (window.JELLY && JELLY.pixelScale(ctx)) || 1;
          if (k !== K) build(k);
          if (dirty.size) { for (const i of dirty) cell(i); dirty.clear(); }
          ctx.drawImage(bg, 0, 0, 1600, 900);
          // добыча
          const big = K60 * 1.02;
          for (let i = C; i < N; i++) {
            const v = item[i];
            if (!v && !(i < C)) continue;
            const x = PX(i % C), y = PY((i / C) | 0), s = 48 * big * (1 + (v === 5 ? Math.sin(clockT * 6 + i) * 0.12 : 0));
            if (mat[i] && mat[i] !== 5) { ell(ctx, x, y + 1, 20 * K60, 19 * K60, 'rgba(43,26,61,0.35)'); }
            ctx.drawImage(sp[v], x - s / 2, y - s / 2 + (mat[i] ? 0 : Math.sin(clockT * 4 + i) * 3), s, s);
            if (v > 1 && ((clockT * 1.3 + i * 0.37) % 2) < 0.18) { ctx.fillStyle = '#FFF'; ctx.fillRect(x + 8, y - 17, 3, 11); ctx.fillRect(x + 4, y - 13, 11, 3); }
          }
          for (let c = 0; c < C; c++) if (item[c]) ctx.drawImage(sp[item[c]], PX(c) - 24 * big, PY(0) - 18 * big, 48 * big, 48 * big);
          // орехи и шоколад
          for (const q of rocks) {
            const sh = q.st === 1 ? Math.sin(clockT * 42) * 4 : 0, s = 68 * K60 * 1.02;
            const x = PX(q.c + q.ox) + sh, y = PY(q.y);
            ctx.drawImage(q.kind ? sp.choc : sp.nut, x - s / 2, y - s / 2, s, s);
            if (q.st === 1) G.draw.text(ctx, '!', x, y - CS * 0.45, { size: 26, color: '#E8263C', outline: 6, outlineColor: '#FFF' });
          }
          // блюдца с добычей
          G.players.forEach((p, i) => {
            const pl = plates[i], x = PX(pl.c), y = PY(0) + CS * 0.34 - pl.bump * 4;
            pl.loot.forEach((v, j) => ctx.drawImage(sp[v], x - 40 + (j % 5) * 17 - (j >= 5 ? -8 : 0), y - 18 - (j >= 5 ? 11 : 0), 28, 28));
            if (p.data.carry && p.data.carry.length >= 3 && Math.abs(posX(p.data) - pl.c) + posY(p.data) > 1.5) {
              const ay = PY(0) - 30 + Math.sin(clockT * 7 + i) * 5;
              ctx.beginPath(); ctx.moveTo(x - 14, ay - 12); ctx.lineTo(x + 14, ay - 12); ctx.lineTo(x, ay + 8); ctx.closePath(); paint(ctx, p.color, 4);
            }
          });
          // глазурь снизу
          if (glaze > 0) {
            const top = PY(ROWS - glaze) - CS / 2, l = X0 - 10, r = X0 + C * CS + 10, bot = Y0 + ROWS * CS + 4;
            ctx.beginPath(); ctx.moveTo(l, bot); ctx.lineTo(l, top);
            for (let x = l; x < r; x += 40) ctx.quadraticCurveTo(x + 20, top + Math.sin(x * 0.05 + clockT * 4) * 11, x + 40, top);
            ctx.lineTo(r, bot); ctx.closePath();
            ctx.globalAlpha = 0.93; ctx.fillStyle = '#FF86B3'; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
            ctx.fillStyle = '#FFC2DA'; for (let j = 0; j < C; j += 2) if (top + 24 < bot) ctx.fillRect(PX(j) + Math.sin(clockT + j) * 9, top + 15, 24, 6);
          }
          // желейки
          const list = G.players.filter((p) => p.jelly).slice().sort((a, b) => b.data.flat - a.data.flat);
          for (const p of list) {
            const d = p.data;
            const x = PX(posX(d)), y = PY(posY(d));
            // ободок цвета игрока
            ctx.strokeStyle = p.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y + R * 0.95, R * 1.05, R * 0.36, 0, 0, TAU); ctx.stroke();
            if (d.flat > 0) {
              ctx.save(); ctx.translate(x, y + R); ctx.scale(1.35, 0.34); ctx.translate(-x, -(y + R));
              G.drawJelly(ctx, p, { name: false });
              ctx.restore();
              for (let j = 0; j < 3; j++) { const a = clockT * 6 + j * TAU / 3; dot(ctx, x + Math.cos(a) * 24, y - 4 + Math.sin(a) * 8, 5, '#FFD23F'); }
            } else {
              // бур
              if (d.dash > 0 || d.digging >= 0) {
                ctx.save(); ctx.translate(x + d.dx * R * 1.05, y + d.dy * R * 1.05); ctx.rotate(Math.atan2(d.dy, d.dx));
                const sc = d.dash > 0 ? 1.35 : 0.9; ctx.scale(sc, sc);
                ctx.beginPath(); ctx.moveTo(-4, -13); ctx.lineTo(19, 0); ctx.lineTo(-4, 13); ctx.closePath(); paint(ctx, '#D7E1EC', 3.5);
                ctx.lineWidth = 2.5; ctx.beginPath(); const ph = (clockT * 8) % 1; ctx.moveTo(ph * 10, -9 + ph * 4); ctx.lineTo(ph * 10 + 4, 9 - ph * 4); ctx.stroke();
                ctx.restore();
              }
              G.drawJelly(ctx, p, { emote: d.emoteT > 0 ? d.emote : null, alpha: d.safe > 0 && d.stun <= 0 && Math.floor(clockT * 10) % 2 ? 0.55 : 1 });
            }
            // добыча за спиной и сколько она стоит
            if (d.carry && d.carry.length) {
              const bxx = x - d.face * R * 0.95;
              d.carry.forEach((v, j) => ctx.drawImage(sp[v], bxx - 13 - d.face * (j % 2) * 9, y + R * 0.5 - 13 - ((j / 2) | 0) * 13, 27, 27));
              G.draw.text(ctx, '+' + carried(d) * (hot ? 2 : 1), x + d.face * R * 0.9, y + R * 0.8, { size: 22, color: INK, outline: 6, outlineColor: '#FFF' });
            }
            if (d.cd <= 0 && !p.bot) dot(ctx, x + R * 0.9, y - R * 0.9, 5, '#FFD23F');
          }
          for (const f of flyers) {
            const tx = f.tx != null ? f.tx : PX(f.i % C), ty = f.tx != null ? f.ty : PY((f.i / C) | 0);
            const x = f.x + (tx - f.x) * f.t, y = f.y + (ty - f.y) * f.t - Math.sin(f.t * Math.PI) * 70;
            ctx.drawImage(sp[f.v], x - 24, y - 24, 48, 48);
          }
          for (const q of crumbs) { ctx.fillStyle = q.col; ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); }
        },

        destroy() { rocks = []; flyers = []; crumbs = []; bg = null; bx = null; sp = null; },
      };
    },
  });
})();
