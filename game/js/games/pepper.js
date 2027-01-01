/* Мини-игра «Перцовые бомбочки» (id 'pepper'): вид сверху на противень в клетку.
   «А» — положить перчинку (через 2 с бабахает крестом), «Б» — пнуть её. Подбили — взлетел и через 2,5 с вернулся.
   Никто не выбывает насовсем: всю партию идёт охота за очками. Печенье вырастает заново. */
(function () {
  'use strict';
  if (!window.ZH) return;

  const TAU = Math.PI * 2, INK = '#2B1A3D';
  const CS = 65, ROWS = 11, Y0 = 96, R = 27;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const FUSE = 2, FLAME = 0.45, KICK = 7.5;
  const OUCH = ['Апчхи!', 'Ой, остро!', 'Я чили!', 'Воды-ы!', 'Горю-ю!', 'Перчит!', 'Ай, попа!'];
  const BRAG = ['Приправил!', 'Остро вышло!', 'Ха!', 'Кушай перчик!'];
  const PERKS = {
    range: { name: 'Крест длиннее', col: '#FF8A2B' },
    more: { name: '+1 перчинка', col: '#4CBB5A' },
    fast: { name: 'Быстрые ножки', col: '#3DB4F2' },
    glove: { name: 'Прихватка-щит', col: '#FF4F79' },
  };

  function any(a) { return a[(Math.random() * a.length) | 0]; }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function paint(c, fill, lw) { c.fillStyle = fill; c.fill(); c.lineWidth = lw || 3.5; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); }
  function dot(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); }

  /* ---------- картинки (рисуются один раз, начало координат — центр клетки) ---------- */
  function artCookie(c) {
    c.fillStyle = 'rgba(43,26,61,0.35)'; rr(c, -24, -21, 54, 52, 17); c.fill();
    c.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = i / 14 * TAU, k = 27 + (i % 2) * 2.5;
      const x = Math.cos(a) * k * 1.04, y = Math.sin(a) * k - 2;
      if (i) c.quadraticCurveTo(Math.cos(a - 0.22) * 33, Math.sin(a - 0.22) * 32 - 2, x, y); else c.moveTo(x, y);
    }
    c.closePath(); paint(c, '#E8A857');
    dot(c, -3, -6, 17, '#F2BC6C');
    [[-12, -10, 5], [9, -13, 4], [13, 6, 5.5], [-7, 11, 4.5], [1, -1, 3]].forEach((q) => { dot(c, q[0], q[1], q[2], '#6B3A24'); dot(c, q[0] - 1.5, q[1] - 1.5, q[2] * 0.3, '#A86B45'); });
    c.strokeStyle = 'rgba(43,26,61,0.45)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-23, 1); c.lineTo(-14, 3); c.lineTo(-12, 10); c.stroke();
  }
  // формочка для печенья: металлическая звезда/цветок — не разрушается
  function artPillar(c) {
    c.fillStyle = 'rgba(43,26,61,0.4)'; rr(c, -24, -22, 56, 56, 14); c.fill();
    rr(c, -29, -31, 58, 60, 13); paint(c, '#9FB3C8');
    rr(c, -29, -31, 58, 46, 13); paint(c, '#D7E1EC');
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU - Math.PI / 2, k = i % 2 ? 11 : 19;
      c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k * 1.15, -8 + Math.sin(a) * k);
    }
    c.closePath(); paint(c, '#8EA4BC', 3);
    c.strokeStyle = '#FFFFFF'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(-21, -18); c.quadraticCurveTo(-20, -24, -12, -25); c.stroke();
  }
  function artPepper(c) {
    c.fillStyle = 'rgba(43,26,61,0.3)'; c.beginPath(); c.ellipse(5, 20, 23, 9, 0, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-8, -15); c.bezierCurveTo(20, -28, 33, -2, 20, 15); c.bezierCurveTo(10, 27, -8, 26, -23, 27);
    c.bezierCurveTo(-18, 20, -20, 17, -21, 10); c.bezierCurveTo(-26, -5, -20, -17, -8, -15); c.closePath(); paint(c, '#E8263C', 4);
    c.beginPath(); c.moveTo(-14, -12); c.quadraticCurveTo(-4, -24, 8, -15); c.quadraticCurveTo(-2, -9, -14, -12); c.closePath(); paint(c, '#4CBB5A', 3);
    c.beginPath(); c.moveTo(-2, -18); c.quadraticCurveTo(-4, -30, 8, -31); c.lineWidth = 7; c.strokeStyle = INK; c.lineCap = 'round'; c.stroke(); c.lineWidth = 3; c.strokeStyle = '#4CBB5A'; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.ellipse(13, -7, 3.5, 8, -0.6, 0, TAU); c.fill();
    dot(c, -9, 1, 4.5, '#FFF'); dot(c, 8, 1, 4.5, '#FFF'); dot(c, -8, 2, 2.4, INK); dot(c, 7, 2, 2.4, INK);
    c.lineWidth = 3; c.strokeStyle = INK; c.beginPath(); c.moveTo(-15, -6); c.lineTo(-4, -3); c.moveTo(14, -6); c.lineTo(3, -3); c.stroke();
    c.beginPath(); c.arc(-1, 14, 6, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
  }
  function artFlame(c) {
    function blob(k, n, fill, lw) {
      c.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = i / n * TAU, m = i - 0.5;
        const b = m / n * TAU;
        if (i) c.quadraticCurveTo(Math.cos(b) * k * 1.3, Math.sin(b) * k * 1.3, Math.cos(a) * k * 0.86, Math.sin(a) * k * 0.86);
        else c.moveTo(k * 0.86, 0);
      }
      c.closePath(); if (lw) paint(c, fill, lw); else { c.fillStyle = fill; c.fill(); }
    }
    blob(30, 9, '#E8263C', 3.5); blob(22, 8, '#FF8A2B'); blob(13, 7, '#FFD23F'); dot(c, 0, 0, 5, '#FFF3C4');
    [[-14, -9], [16, 8], [-6, 17], [11, -15]].forEach((q) => dot(c, q[0], q[1], 3, '#FFF3C4'));
  }
  function artPerk(kind) {
    return function (c) {
      c.fillStyle = 'rgba(43,26,61,0.3)'; c.beginPath(); c.ellipse(4, 22, 23, 8, 0, 0, TAU); c.fill();
      c.beginPath(); c.arc(0, -2, 24, 0, TAU); paint(c, '#FFF8E7', 4);
      c.beginPath(); c.arc(0, -2, 18, 0, TAU); c.fillStyle = PERKS[kind].col; c.fill();
      c.lineCap = 'round'; c.lineJoin = 'round';
      if (kind === 'range') {
        c.strokeStyle = '#FFF'; c.lineWidth = 6; c.beginPath(); c.moveTo(-12, -2); c.lineTo(12, -2); c.moveTo(0, -14); c.lineTo(0, 10); c.stroke(); dot(c, 0, -2, 5, '#FFD23F');
      } else if (kind === 'more') {
        c.save(); c.translate(0, -1); c.scale(0.5, 0.5); artPepper(c); c.restore();
        c.strokeStyle = '#FFF'; c.lineWidth = 4; c.beginPath(); c.moveTo(8, -13); c.lineTo(18, -13); c.moveTo(13, -18); c.lineTo(13, -8); c.stroke();
      } else if (kind === 'fast') {
        c.beginPath(); c.moveTo(-5, -14); c.lineTo(4, -14); c.lineTo(4, -3); c.quadraticCurveTo(15, -1, 14, 8); c.lineTo(-7, 8); c.closePath(); paint(c, '#FFF', 3);
        c.strokeStyle = '#FFF'; c.lineWidth = 3; c.beginPath(); c.moveTo(-16, -7); c.lineTo(-9, -7); c.moveTo(-17, 0); c.lineTo(-10, 0); c.stroke();
      } else {
        c.beginPath(); c.moveTo(-9, 10); c.lineTo(-9, -5); c.quadraticCurveTo(-8, -17, 3, -15); c.quadraticCurveTo(10, -13, 9, -3);
        c.quadraticCurveTo(17, -7, 15, 1); c.lineTo(8, 10); c.closePath(); paint(c, '#FFE9A8', 3);
      }
    };
  }

  ZH.registerGame({
    id: 'pepper',
    name: 'Перцовые бомбочки',
    goal: 'Клади перчинки, взрывай печенье и соперников! Сам из-под взрыва — беги. Побеждает тот, у кого больше очков.',
    controls: '«А» — положить перчинку, «Б» — пнуть её. В печенье спрятаны бонусы',
    pad: { layout: 'move', a: 'Перчинка', b: 'Пинок' },
    time: 80,
    showScores: true,
    maps: [{ id: 'tray', name: 'Противень' }, { id: 'bricks', name: 'Кирпичики' }, { id: 'yards', name: 'Дворики' }],

    create(G) {
      const n = G.players.length;
      const C = n > 6 ? 23 : n > 4 ? 21 : n > 2 ? 17 : 15, N = C * ROWS;
      const X0 = Math.round((1600 - C * CS) / 2);
      const PX = (c) => X0 + (c + 0.5) * CS, PY = (r) => Y0 + (r + 0.5) * CS;
      const map = G.map || 'tray';

      const wall = new Uint8Array(N), cookie = new Uint8Array(N), grow = new Float32Array(N);
      const perk = new Array(N).fill(null), flameT = new Float32Array(N), flameBy = new Array(N).fill(null);
      const bombAt = new Array(N).fill(null);
      let bombs = [], crumbs = [], growT = 1, clockT = 0, hot = false, leftTick = 99, statusT = 0, demoT = 0;
      const cm = (C - 1) / 2;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < C; c++) {
          let w = false;
          if (map === 'bricks') { const k = Math.round(Math.abs(c - cm) + (C % 4 === 3 ? 0 : 0)); w = r % 2 === 1 && ((k + (r >> 1) * 2 + 1) % 4 < 2); }
          else if (map === 'yards') {
            const k = Math.round(Math.abs(c - cm));
            if ((r === 2 || r === 8) && (k + 2) % 4 === 0) w = true;
            if ((r === 1 || r === 3 || r === 7 || r === 9) && (k + 2) % 4 === 0) w = true;
            if ((r === 2 || r === 8) && ((k + 2) % 4 === 1 || (k + 2) % 4 === 3) && c > 0 && c < C - 1) w = true;
            if (r === 5 && k % 4 === 0 && c > 0 && c < C - 1) w = true;
          } else w = c % 2 === 1 && r % 2 === 1;
          wall[r * C + c] = w ? 1 : 0;
        }
      }
      // точки появления: углы и середины сторон
      const mc = C >> 1, mr = ROWS >> 1;
      const SPAWNS = [[0, 0], [C - 1, ROWS - 1], [C - 1, 0], [0, ROWS - 1], [mc, 0], [mc, ROWS - 1], [0, mr], [C - 1, mr]];
      for (const s of SPAWNS) wall[s[1] * C + s[0]] = 0;
      function nearSpawn(c, r) {
        const k = Math.max(2, Math.min(8, n));
        for (let i = 0; i < k; i++) if (Math.abs(SPAWNS[i][0] - c) + Math.abs(SPAWNS[i][1] - r) <= 2) return true;
        return false;
      }
      let freeCells = 0;
      for (let i = 0; i < N; i++) {
        if (wall[i]) continue;
        freeCells++;
        if (!nearSpawn(i % C, (i / C) | 0) && Math.random() < 0.72) cookie[i] = 1;
      }
      const wantCookies = Math.round(freeCells * 0.5);

      /* ---------- слои ---------- */
      let K = 0, sp = null, bg = null;
      function sprite(k, fn, half) {
        const c = mk(half * 2 * k, half * 2 * k), x = c.getContext('2d');
        x.scale(k, k); x.translate(half, half); fn(x); return c;
      }
      function build(k) {
        K = k;
        sp = {
          cookie: sprite(k, artCookie, 40), pillar: sprite(k, artPillar, 40), pepper: sprite(k, artPepper, 40),
          flame: sprite(k, artFlame, 40),
          range: sprite(k, artPerk('range'), 34), more: sprite(k, artPerk('more'), 34), fast: sprite(k, artPerk('fast'), 34), glove: sprite(k, artPerk('glove'), 34),
        };
        bg = mk(1600 * k, 900 * k);
        const c = bg.getContext('2d'); c.scale(k, k);
        const w = C * CS, h = ROWS * CS;
        c.fillStyle = 'rgba(43,26,61,0.9)'; rr(c, X0 - 16, Y0 - 6, w + 40, h + 26, 26); c.fill();
        rr(c, X0 - 16, Y0 - 16, w + 32, h + 30, 24); paint(c, '#8C93A8', 5);
        rr(c, X0 - 6, Y0 - 6, w + 12, h + 12, 12); paint(c, '#5E6478', 4);
        for (let r = 0; r < ROWS; r++) for (let q = 0; q < C; q++) {
          c.fillStyle = (q + r) % 2 ? '#F4DDB4' : '#FBE8C4'; c.fillRect(X0 + q * CS, Y0 + r * CS, CS, CS);
        }
        // мука на пергаменте
        c.fillStyle = 'rgba(255,255,255,0.7)';
        for (let i = 0; i < 420; i++) { c.beginPath(); c.arc(X0 + Math.random() * w, Y0 + Math.random() * h, 0.8 + Math.random() * 2.4, 0, TAU); c.fill(); }
        for (let i = 0; i < N; i++) if (wall[i]) c.drawImage(sp.pillar, PX(i % C) - 40, PY((i / C) | 0) - 40, 80, 80);
      }

      /* ---------- клетки ---------- */
      const inside = (c, r) => c >= 0 && r >= 0 && c < C && r < ROWS;
      const solid = (c, r) => !inside(c, r) || wall[r * C + c] === 1 || cookie[r * C + c] === 1 || bombAt[r * C + c] !== null;
      const cellOf = (d) => Math.round(d.y) * C + Math.round(d.x);

      /* ---------- движение по клеткам: у углов само доворачивает ---------- */
      // ax: 0 — по x, 1 — по y; возвращает, сдвинулись ли
      function moveAxis(d, ax, s, dist) {
        const u = ax ? d.y : d.x, v = ax ? d.x : d.y;
        const cu = Math.round(u), lane = Math.round(v), off = lane - v;
        const free = (a, l) => ax ? !solid(l, a) : !solid(a, l);
        let moved = false;
        if (Math.abs(off) > 0.001) {
          // не в ряду: если впереди свободно из ближайшего ряда — доворачиваем к нему
          const other = lane + (off > 0 ? -1 : 1);
          let target = null;
          if (free(cu + s, lane)) target = lane;
          else if (Math.abs(off) > 0.2 && free(cu + s, other) && free(cu, other)) target = other;
          if (target === null) return false;
          const m = Math.min(dist, Math.abs(target - v)), nv = v + Math.sign(target - v) * m;
          if (ax) d.x = nv; else d.y = nv;
          dist -= m; moved = m > 0;
          if (dist <= 0.0001 || Math.abs((ax ? d.x : d.y) - target) > 0.001) return moved;
        }
        const l2 = Math.round(ax ? d.x : d.y);
        let nu = u + s * dist;
        if (!free(cu + s, l2)) nu = s > 0 ? Math.min(nu, Math.max(u, cu)) : Math.max(nu, Math.min(u, cu));
        if (Math.abs(nu - u) > 0.0001) moved = true;
        if (ax) d.y = nu; else d.x = nu;
        return moved;
      }
      function walk(p, dt) {
        const d = p.data, ix = G.frozen ? 0 : p.inp.x, iy = G.frozen ? 0 : p.inp.y;
        const axx = Math.abs(ix), ayy = Math.abs(iy);
        d.moving = false;
        if (Math.max(axx, ayy) < 0.3) return;
        const dist = (3.5 + d.fast * 0.5) * dt;
        const first = axx >= ayy ? 0 : 1;
        for (let k = 0; k < 2; k++) {
          const ax = k ? 1 - first : first, val = ax ? iy : ix;
          if (Math.abs(val) < 0.3) continue;
          const s = val > 0 ? 1 : -1;
          if (moveAxis(d, ax, s, dist)) { d.dx = ax ? 0 : s; d.dy = ax ? s : 0; d.moving = true; if (!ax) d.face = s; return; }
          if (k === 0) { d.dx = ax ? 0 : s; d.dy = ax ? s : 0; if (!ax) d.face = s; }
        }
      }

      /* ---------- перчинки и взрывы ---------- */
      const rangeOf = (d) => d.range + (hot ? 2 : 0);
      function placeBomb(p) {
        const d = p.data, i = cellOf(d);
        if (bombAt[i] || d.live >= d.more) return false;
        const b = { x: i % C, y: (i / C) | 0, t: hot ? 1.8 : FUSE, age: 0, owner: p, range: rangeOf(d), vx: 0, vy: 0, i, dead: false };
        bombs.push(b); bombAt[i] = b; d.live++;
        G.sfx('plop', { vol: 0.45, pitch: 1.2 });
        if (p.jelly) p.jelly.squash(0.5);
        return true;
      }
      function kick(p) {
        const d = p.data;
        const c = Math.round(d.x), r = Math.round(d.y);
        let b = null;
        if (inside(c + d.dx, r + d.dy)) b = bombAt[(r + d.dy) * C + c + d.dx];
        if (!b) b = bombAt[r * C + c];
        if (!b) return false;
        b.vx = d.dx; b.vy = d.dy; b.kicker = p;
        G.sfx('whoosh', { vol: 0.5, pitch: 1.3 }); G.sfx('bump', { vol: 0.4 });
        G.burst('dust', PX(b.x), PY(b.y) + 14, { n: 5, power: 0.6 });
        if (p.jelly) p.jelly.squash(0.7);
        return true;
      }
      function rollBombs(dt) {
        for (const b of bombs) {
          if (!b.vx && !b.vy) continue;
          const cx = Math.round(b.x), cy = Math.round(b.y), nx = cx + b.vx, ny = cy + b.vy;
          let stop = solid(nx, ny) && !(inside(nx, ny) && bombAt[ny * C + nx] === b);
          if (!stop) for (const q of G.players) {
            const e = q.data;
            if (!e.dead && q !== b.kicker && Math.round(e.x) === nx && Math.round(e.y) === ny) stop = true;
          }
          let x = b.x + b.vx * KICK * dt, y = b.y + b.vy * KICK * dt;
          if (stop && ((x - cx) * b.vx > 0 || (y - cy) * b.vy > 0)) { x = cx; y = cy; b.vx = b.vy = 0; G.sfx('bump', { vol: 0.25, pitch: 1.3 }); }
          b.x = x; b.y = y;
          const i = Math.round(y) * C + Math.round(x);
          if (i !== b.i && !bombAt[i]) { bombAt[b.i] = null; bombAt[i] = b; b.i = i; }
          if (flameT[b.i] > 0) b.t = Math.min(b.t, 0.02);
        }
      }
      function explode(b) {
        b.dead = true; bombAt[b.i] = null; b.owner.data.live--;
        const c0 = b.i % C, r0 = (b.i / C) | 0;
        flame(b.i, b.owner);
        for (const dd of DIRS) {
          for (let k = 1; k <= b.range; k++) {
            const c = c0 + dd[0] * k, r = r0 + dd[1] * k;
            if (!inside(c, r)) break;
            const i = r * C + c;
            if (wall[i]) break;
            if (cookie[i]) { crumble(i, b.owner); flame(i, b.owner); break; }
            if (bombAt[i]) bombAt[i].t = Math.min(bombAt[i].t, 0.07);
            else if (perk[i] && flameT[i] <= 0) perk[i] = null;
            flame(i, b.owner);
          }
        }
        G.sfx('splat', { vol: 0.55, pitch: 0.75 }); G.sfx('sizzle', { vol: 0.35 });
        G.shake(4);
        G.burst('ring', PX(c0), PY(r0), { color: '#FF8A2B', radius: 90 });
      }
      function flame(i, by) { flameT[i] = FLAME; flameBy[i] = by; }
      function crumble(i, by) {
        const c = i % C, r = (i / C) | 0;
        cookie[i] = 0;
        for (let k = 0; k < 4 && crumbs.length < 90; k++) crumbs.push({ x: PX(c), y: PY(r), vx: G.rand(-160, 160), vy: G.rand(-260, -60), t: 0, s: G.rand(5, 10) });
        G.addScore(by, hot ? 2 : 1);
        if (Math.random() < 0.3) {
          const q = Math.random();
          perk[i] = q < 0.33 ? 'range' : q < 0.62 ? 'more' : q < 0.84 ? 'fast' : 'glove';
        }
      }
      function regrow(dt) {
        for (let i = 0; i < N; i++) {
          if (grow[i] <= 0) continue;
          grow[i] -= dt;
          if (grow[i] <= 0) {
            grow[i] = 0;
            if (cellFree(i, 1)) { cookie[i] = 1; perk[i] = null; G.burst('dust', PX(i % C), PY((i / C) | 0) + 18, { n: 4, power: 0.4 }); }
          }
        }
        growT -= dt;
        if (growT > 0) return;
        growT = hot ? 0.18 : 0.42;
        let have = 0;
        for (let i = 0; i < N; i++) if (cookie[i] || grow[i] > 0) have++;
        if (have >= wantCookies) return;
        for (let t = 0; t < 14; t++) {
          const i = (Math.random() * N) | 0;
          // у точек появления не растёт: иначе печенье запирало желейку в углу без выхода
          if (!nearSpawn(i % C, (i / C) | 0) && cellFree(i, 2)) { grow[i] = 1.2; break; }
        }
      }
      function cellFree(i, gap) {
        if (wall[i] || cookie[i] || bombAt[i] || flameT[i] > 0 || perk[i]) return false;
        const c = i % C, r = (i / C) | 0;
        for (const p of G.players) { const d = p.data; if (!d.dead && Math.abs(d.x - c) + Math.abs(d.y - r) < gap) return false; }
        return true;
      }

      /* ---------- попадания, возвращение ---------- */
      function hit(p, by) {
        const d = p.data;
        if (d.glove) {
          d.glove = false; d.safe = 1.5;
          G.popup('Прихватка спасла!', PX(d.x), PY(d.y) - 50, '#FF4F79');
          G.sfx('ding', { vol: 0.5 });
          return;
        }
        d.dead = 2.5; d.fly = { x: PX(d.x), y: PY(d.y), vx: G.rand(-90, 90), t: 0 };
        const loss = Math.min(p.score, 2);
        p.score -= loss;
        if (d.range > 2) d.range--;
        if (d.more > 1) d.more--;
        if (d.fast > 0) d.fast--;
        G.popup(any(OUCH), PX(d.x), PY(d.y) - 46, '#D7263D');
        G.sfx('boing', { vol: 0.6, pitch: 0.7 }); G.buzz(p, 220); G.shake(8);
        G.burst('drops', PX(d.x), PY(d.y), { n: 14, color: p.color, power: 0.9 });
        G.burst('stars', PX(d.x), PY(d.y), { n: 7, power: 0.8 });
        if (by && by !== p) {
          const gain = hot ? 10 : 5;
          G.addScore(by, gain, PX(d.x), PY(d.y) - 90);
          by.data.emote = any(BRAG); by.data.emoteT = 1.1; by.data.frags++;
          G.sfx('coin', { vol: 0.5 }); G.buzz(by, 60);
        }
      }
      function respawn(p) {
        const d = p.data;
        let best = null, bs = -1e9;
        for (const s of SPAWNS) {
          let near = 30;
          for (const q of G.players) if (q !== p && !q.data.dead) near = Math.min(near, Math.abs(q.data.x - s[0]) + Math.abs(q.data.y - s[1]));
          for (const b of bombs) near = Math.min(near, (Math.abs(b.x - s[0]) + Math.abs(b.y - s[1])) * 0.7);
          if (flameT[s[1] * C + s[0]] > 0 || bombAt[s[1] * C + s[0]]) near = -10;
          const sc = near + Math.random() * 2;
          if (sc > bs) { bs = sc; best = s; }
        }
        cookie[best[1] * C + best[0]] = 0;
        d.x = best[0]; d.y = best[1]; d.dead = 0; d.fly = null; d.safe = 2; d.path = null; d._pl = null; d.goal = -1;
        if (p.jelly && p.jelly.spawn) p.jelly.spawn();
        G.burst('ring', PX(d.x), PY(d.y), { color: p.color, radius: 80 });
        G.sfx('pop', { vol: 0.5 });
      }

      /* ---------- боты ---------- */
      const danger = new Float32Array(N), seen = new Int16Array(N), prev = new Int16Array(N), queue = new Int16Array(N), eff = [];
      function crossCells(i, range, fn) {
        const c0 = i % C, r0 = (i / C) | 0;
        fn(i);
        for (const dd of DIRS) for (let k = 1; k <= range; k++) {
          const c = c0 + dd[0] * k, r = r0 + dd[1] * k;
          if (!inside(c, r) || wall[r * C + c]) break;
          fn(r * C + c);
          if (cookie[r * C + c]) break;
        }
      }
      // danger[i] — через сколько секунд клетка загорится (99 — никогда)
      function calcDanger(extra, extraRange) {
        danger.fill(99);
        for (let i = 0; i < N; i++) if (flameT[i] > 0) danger[i] = 0;
        const list = bombs.filter((b) => !b.dead).map((b) => ({ i: b.i, t: b.t, range: b.range }));
        if (extra >= 0) list.push({ i: extra, t: FUSE, range: extraRange });
        // цепные взрывы: соседняя перчинка рванёт вместе с первой
        for (let pass = 0; pass < 2; pass++) for (const a of list) crossCells(a.i, a.range, (k) => { for (const b of list) if (b.i === k && b.t > a.t) b.t = a.t; });
        for (const a of list) crossCells(a.i, a.range, (k) => { if (a.t < danger[k]) danger[k] = a.t; });
      }
      // обход в ширину по клеткам, куда успеваем; возвращает число пройденных
      function bfs(from, speed, block) {
        seen.fill(-1);
        seen[from] = 0; queue[0] = from; prev[from] = -1;
        let h = 0, tail = 1;
        while (h < tail) {
          const i = queue[h++], c = i % C, r = (i / C) | 0, ds = seen[i] + 1, ta = ds / speed;
          for (const dd of DIRS) {
            const x = c + dd[0], y = r + dd[1];
            if (solid(x, y)) continue;
            const j = y * C + x;
            if (seen[j] >= 0 || j === block) continue;
            if (danger[j] < 99 && ta + 0.3 >= danger[j] && ta < danger[j] + FLAME + 0.1) continue;
            seen[j] = ds; prev[j] = i; queue[tail++] = j;
          }
        }
        return tail;
      }
      function pathTo(j) { const path = []; while (prev[j] >= 0) { path.push(j); j = prev[j]; } path.reverse(); return path; }
      function safestPath(p, from) {
        const cnt = bfs(from, 3.5 + p.data.fast * 0.5, -1);
        for (let k = 0; k < cnt; k++) if (danger[queue[k]] >= 99) return pathTo(queue[k]);
        let best = from;
        for (let k = 0; k < cnt; k++) if (danger[queue[k]] > danger[best]) best = queue[k];
        return pathTo(best);
      }
      function think(p) {
        const d = p.data, L = G.level, here = cellOf(d);
        calcDanger(-1, 0);
        if (danger[here] < 99) {
          // слабые боты иногда зевают, пока до взрыва далеко
          if (danger[here] > 1.2 && Math.random() > 0.35 + L * 0.65) return;
          d.path = safestPath(p, here); d.goal = -1; d.flee = true;
          return;
        }
        d.flee = false;
        const speed = 3.5 + d.fast * 0.5, cnt = bfs(here, speed, -1);
        let best = -1, bs = 0.05, bombHere = 0;
        const can = d.live < d.more, range = rangeOf(d);
        for (let k = 0; k < cnt; k++) {
          const i = queue[k];
          if (danger[i] < 99) continue;
          const c = i % C, r = (i / C) | 0;
          let v = 0, targets = 0;
          if (perk[i]) v += 5;
          if (can) crossCells(i, range, (j) => {
            if (cookie[j]) targets += 1;
            const jc = j % C, jr = (j / C) | 0;
            for (const q of G.players) if (q !== p && !q.data.dead && !q.data.safe && Math.round(q.data.x) === jc && Math.round(q.data.y) === jr) targets += 2 + L * 4;
          });
          v += targets;
          // охота: подойти поближе к сопернику
          if (can) for (const q of G.players) if (q !== p && !q.data.dead) { const dd = Math.abs(q.data.x - c) + Math.abs(q.data.y - r); if (dd < 4) v += (4 - dd) * 0.25 * L; }
          for (const q of G.players) if (q !== p && q.bot && q.data.goal >= 0) { const g = q.data.goal; if (Math.abs(g % C - c) + Math.abs(((g / C) | 0) - r) < 3) v -= 1; }
          const sc = v / (1.5 + seen[i] * 0.45) + Math.random() * (1.2 - L) * 0.5;
          if (sc > bs && v > 0) { bs = sc; best = i; bombHere = targets; }
        }
        if (best < 0) {
          // нечего делать — гуляем
          best = queue[(Math.random() * cnt) | 0];
          if (danger[best] < 99) best = here;
        }
        d.goal = best; d.wantBomb = bombHere > 0;
        d.path = pathTo(best);
      }
      function canEscape(p, i) {
        calcDanger(i, rangeOf(p.data));
        const speed = 3.5 + p.data.fast * 0.5, cnt = bfs(i, speed, -1);
        for (let k = 0; k < cnt; k++) if (danger[queue[k]] >= 99 && seen[queue[k]] / speed < FUSE - 0.45) return true;
        return false;
      }
      function botKick(p) {
        const d = p.data, c = Math.round(d.x), r = Math.round(d.y);
        for (const dd of DIRS) {
          const x = c + dd[0], y = r + dd[1];
          if (!inside(x, y) || !bombAt[y * C + x] || bombAt[y * C + x].vx || bombAt[y * C + x].vy) continue;
          // есть ли соперник на прямой за перчинкой
          for (let k = 1; k < 7; k++) {
            const qx = x + dd[0] * k, qy = y + dd[1] * k;
            if (solid(qx, qy)) break;
            for (const q of G.players) if (q !== p && !q.data.dead && Math.round(q.data.x) === qx && Math.round(q.data.y) === qy) { d.dx = dd[0]; d.dy = dd[1]; return true; }
          }
        }
        return false;
      }

      function say(t, s) { G.status(t); statusT = s || 2; }

      function animate(dt) {
        for (const p of G.players) {
          const d = p.data;
          if (d.emoteT > 0) d.emoteT -= dt;
          if (d.safe > 0) d.safe = Math.max(0, d.safe - dt);
          if (d.fly) { d.fly.t += dt; continue; }
          G.place(p, PX(d.x), PY(d.y) - 4, { r: R, dt: Math.max(dt, 0.001), facing: d.face, grounded: true });
        }
        for (let i = crumbs.length - 1; i >= 0; i--) {
          const q = crumbs[i];
          q.t += dt; q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
          if (q.t > 0.7) crumbs.splice(i, 1);
        }
      }

      return {
        start() {
          if (G.fx) G.fx.floorY = Y0 + ROWS * CS;
          G.players.forEach((p, i) => {
            const s = SPAWNS[i % SPAWNS.length];
            Object.assign(p.data, { x: s[0], y: s[1], dx: 0, dy: 1, face: s[0] > mc ? -1 : 1, range: 2, more: 1, fast: 0, glove: false, live: 0, dead: 0, safe: 1, fly: null, path: null, goal: -1, thinkT: Math.random() * 0.3, frags: 0, emoteT: 0, _pl: null });
            p.score = 0;
            G.place(p, PX(s[0]), PY(s[1]) - 4, { r: R });
          });
          say('Перчим противень!', 2.5);
        },

        idle(dt) {
          clockT += dt; demoT -= dt;
          if (demoT <= 0 && G.time === 0) {
            demoT = 1.6;
            const p = any(G.players);
            if (p && p.jelly) p.jelly.squash(0.6);
          }
          if (G.time > 0) for (let i = 0; i < N; i++) if (flameT[i] > 0) flameT[i] -= dt;
          animate(dt);
        },

        update(dt) {
          clockT += dt;
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
          if (!hot && G.left <= 20) {
            hot = true; say('Жгучий финал! Крест длиннее, за попадания ×2', 3);
            G.sfx('fanfare', { vol: 0.5 }); G.shake(8);
          }
          const sec = Math.ceil(G.left);
          if (sec <= 5 && sec > 0 && sec !== leftTick) { leftTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }

          for (const p of G.players) {
            const d = p.data;
            if (d.dead) { d.dead -= dt; if (d.dead <= 0) respawn(p); continue; }
            walk(p, dt);
            if (p.inp.aPressed) placeBomb(p);
            if (p.inp.bPressed) kick(p);
            const i = cellOf(d), k = perk[i];
            if (k) {
              perk[i] = null;
              if (k === 'range') d.range = Math.min(6, d.range + 1);
              else if (k === 'more') d.more = Math.min(4, d.more + 1);
              else if (k === 'fast') d.fast = Math.min(3, d.fast + 1);
              else d.glove = true;
              G.popup(PERKS[k].name, PX(d.x), PY(d.y) - 46, INK);
              G.sfx('coin', { vol: 0.45, pitch: 1.2 }); G.buzz(p, 40);
              G.burst('stars', PX(d.x), PY(d.y), { n: 6, power: 0.6, color: PERKS[k].col });
              if (p.jelly) p.jelly.squash(0.5);
            }
          }
          rollBombs(dt);
          for (const b of bombs) { b.t -= dt; b.age += dt; }
          for (let pass = 0; pass < 2; pass++) for (const b of bombs) if (!b.dead && b.t <= 0) explode(b);
          bombs = bombs.filter((b) => !b.dead);
          for (let i = 0; i < N; i++) if (flameT[i] > 0) flameT[i] -= dt;
          for (const p of G.players) {
            const d = p.data;
            if (d.dead || d.safe > 0) continue;
            const c = Math.round(d.x), r = Math.round(d.y), i = r * C + c;
            // чуть прощаем: край пламени не жжёт
            if (flameT[i] > 0.06 && Math.abs(d.x - c) < 0.42 && Math.abs(d.y - r) < 0.42) hit(p, flameBy[i]);
          }
          regrow(dt);
          animate(dt);
        },

        timeUp() {
          // ничья за первое место — решает меткость
          const top = Math.max(...G.players.map((p) => p.score));
          const tied = G.players.filter((p) => p.score === top);
          if (tied.length > 1) {
            tied.sort((a, b) => b.data.frags - a.data.frags);
            if (tied[0].data.frags > tied[1].data.frags) G.addScore(tied[0], 1, PX(tied[0].data.x), PY(tied[0].data.y) - 80);
          }
          let lead = null;
          for (const p of G.players) if (!lead || p.score > lead.score) lead = p;
          if (lead) {
            const d = lead.data;
            if (d.dead) respawn(lead);
            if (lead.jelly && lead.jelly.celebrate) lead.jelly.celebrate();
            G.burst('confetti', PX(d.x), PY(d.y) - 40, { n: 50, power: 0.9 });
            d.emote = 'Шеф по перцу!'; d.emoteT = 9;
          }
          // прощальный салют из перца по всему противню
          for (let i = 0; i < N; i++) if (!wall[i] && Math.random() < 0.18) flameT[i] = 0.3 + Math.random() * 0.5;
          G.status(''); G.sfx('whistle', { vol: 0.6 }); G.shake(10);
        },

        bot(p, dt) {
          const d = p.data, L = G.level, inp = p.inp;
          inp.a = false; inp.b = false; inp.x = 0; inp.y = 0;
          if (d.dead || d.x === undefined) return;
          d.thinkT -= dt; d.kickT = (d.kickT || 0) - dt;
          const here = cellOf(d);
          if (d.thinkT <= 0 || !d.path) { d.thinkT = 0.5 - L * 0.32 + Math.random() * 0.12; think(p); }
          if (!d.flee && d.wantBomb && here === d.goal && d.live < d.more) {
            if (canEscape(p, here) || Math.random() < (1 - L) * 0.04) {
              inp.a = true; d.wantBomb = false; d.goal = -1;
              calcDanger(here, rangeOf(d));
              d.path = safestPath(p, here); d.flee = true; d.thinkT = 0.2;
            } else {
              d.wantBomb = false;
              // заперт в кармане из печенья — выход один: рвануть и получить своё
              calcDanger(-1, 0);
              d.trap = bfs(here, 3.5 + d.fast * 0.5, -1) <= 5 ? (d.trap || 0) + 1 : 0;
              if (d.trap > 5) { d.trap = 0; inp.a = true; d.goal = -1; }
            }
          }
          if (d.kickT <= 0 && !d.flee) { d.kickT = 0.5; if (Math.random() < L * 0.7 && botKick(p)) inp.b = true; }
          const path = d.path;
          if (!path) return;
          while (path.length) {
            const j = path[0];
            if (Math.abs(d.x - j % C) < 0.09 && Math.abs(d.y - ((j / C) | 0)) < 0.09) path.shift(); else break;
          }
          if (!path.length) {
            // дойти до центра своей клетки
            const dx = Math.round(d.x) - d.x, dy = Math.round(d.y) - d.y;
            if (Math.abs(dx) > 0.09) inp.x = Math.sign(dx) * 0.7; else if (Math.abs(dy) > 0.09) inp.y = Math.sign(dy) * 0.7;
            return;
          }
          const j = path[0], jx = j % C, jy = (j / C) | 0;
          // не шагать в огонь
          if (flameT[j] > 0 && !(flameT[here] > 0)) return;
          const dx = jx - d.x, dy = jy - d.y;
          if (Math.abs(dx) + Math.abs(dy) > 1.8) { d.path = null; return; }
          if (Math.abs(dx) >= Math.abs(dy)) inp.x = Math.sign(dx); else inp.y = Math.sign(dy);
        },

        draw(ctx) {
          const k = (window.JELLY && JELLY.pixelScale(ctx)) || 1;
          if (k !== K) build(k);
          ctx.drawImage(bg, 0, 0, 1600, 900);
          if (hot) {
            ctx.strokeStyle = Math.floor(clockT * 3) % 2 ? '#E8263C' : '#FF8A2B'; ctx.lineWidth = 9;
            rr(ctx, X0 - 11, Y0 - 11, C * CS + 22, ROWS * CS + 20, 18); ctx.stroke();
          }
          for (let i = 0; i < N; i++) {
            if (cookie[i]) ctx.drawImage(sp.cookie, PX(i % C) - 40, PY((i / C) | 0) - 40, 80, 80);
            else if (grow[i] > 0) {
              const s = 80 * (0.25 + 0.55 * (1 - grow[i] / 1.2)) * (1 + Math.sin(clockT * 14 + i) * 0.06);
              ctx.globalAlpha = 0.55; ctx.drawImage(sp.cookie, PX(i % C) - s / 2, PY((i / C) | 0) - s / 2, s, s); ctx.globalAlpha = 1;
            }
            if (perk[i] && !cookie[i]) ctx.drawImage(sp[perk[i]], PX(i % C) - 34, PY((i / C) | 0) - 34 + Math.sin(clockT * 4 + i) * 3, 68, 68);
          }
          for (const b of bombs) {
            const x = PX(b.x), y = PY(b.y), fast = b.t < 0.7;
            const w = 1 + Math.sin(b.age * (fast ? 26 : 11)) * (fast ? 0.16 : 0.08);
            const sw = 84 * w, sh = 84 * (2 - w);
            ctx.drawImage(sp.pepper, x - sw / 2, y - sh / 2 - 2, sw, sh);
            // ободок цвета хозяина и тающий фитиль
            ctx.strokeStyle = b.owner.color; ctx.lineWidth = 5; ctx.beginPath();
            ctx.arc(x, y, 31, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, b.t / FUSE)); ctx.stroke();
            dot(ctx, x + 8 + Math.sin(clockT * 40) * 2, y - 32, fast ? 6 : 4, Math.floor(clockT * 12) % 2 ? '#FFD23F' : '#FF8A2B');
          }
          for (let i = 0; i < N; i++) {
            if (!(flameT[i] > 0)) continue;
            const s = 80 * Math.min(1, 0.45 + flameT[i] * 3) * (1 + Math.sin(clockT * 30 + i) * 0.08);
            ctx.drawImage(sp.flame, PX(i % C) - s / 2, PY((i / C) | 0) - s / 2, s, s);
          }
          for (const q of crumbs) { ctx.fillStyle = '#C98B55'; ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); }
          const list = G.players.filter((p) => p.jelly && !p.data.fly).sort((a, b) => a.data.y - b.data.y);
          for (const p of list) {
            const d = p.data;
            const x = PX(d.x), y = PY(d.y);
            // кружок цвета игрока под ногами
            ctx.strokeStyle = p.color; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(x, y + 22, 29, 10, 0, 0, TAU); ctx.stroke();
            G.drawJelly(ctx, p, { emote: d.emoteT > 0 ? d.emote : null, alpha: d.safe > 0 && Math.floor(clockT * 10) % 2 ? 0.45 : 1 });
            if (d.glove) { ctx.strokeStyle = '#FF4F79'; ctx.lineWidth = 4; ctx.setLineDash([9, 8]); ctx.beginPath(); ctx.arc(x, y - 2, 38, clockT * 2, clockT * 2 + TAU); ctx.stroke(); ctx.setLineDash([]); }
          }
          for (const p of G.players) {
            const d = p.data, f = d.fly;
            if (!f || !p.jelly) continue;
            const h = f.t * 620 - f.t * f.t * 300;
            const x = f.x + f.vx * f.t, y = f.y - h;
            if (f.t < 1.9 && y > -60) {
              ctx.save();
              ctx.translate(x, y); ctx.rotate(f.t * 9 * (f.vx > 0 ? 1 : -1)); ctx.translate(-p.jelly.x, -p.jelly.y);
              G.drawJelly(ctx, p, { name: false });
              ctx.restore();
            }
            // метка «скоро вернусь»
            if (d.dead > 0) {
              dot(ctx, f.x, f.y, 18, '#FFF8E7'); ctx.lineWidth = 4; ctx.strokeStyle = p.color; ctx.beginPath(); ctx.arc(f.x, f.y, 18, -Math.PI / 2, -Math.PI / 2 + TAU * (d.dead / 2.5)); ctx.stroke();
              G.draw.text(ctx, String(Math.ceil(d.dead)), f.x, f.y + 1, { size: 20 });
            }
          }
        },

        destroy() { bombs = []; crumbs = []; bg = null; sp = null; },
      };
    },
  });
})();
