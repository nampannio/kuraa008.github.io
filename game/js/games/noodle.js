/* Мини-игра «Лапша-змейка»: желейка ползёт и тянет за собой лапшу. Кто врезался головой в чужую — рассыпался на еду. */
ZH.registerGame({
  id: 'noodle',
  name: 'Лапша-змейка',
  goal: 'Ешь горошины и сыр — лапша растёт. Врезался в чужую лапшу — рассыпался. Подставляй свою!',
  controls: 'Джойстик — куда ползти, «Рывок» — быстрее, но лапша тратится. Очки: лучшая длина в см + 25 за каждого, кто в тебя врезался',
  pad: { layout: 'run', a: 'Рывок' },
  time: 80,
  showScores: true,
  maps: [
    { id: 'cloth', name: 'Скатерть' },
    { id: 'plates', name: 'Тарелки' },
    { id: 'wrap', name: 'Сквозная' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK;
    const Z = G.roomy > 1.3 ? 1.25 : G.roomy > 1 ? 1.12 : 1;
    const X0 = 30 * Z, Y0 = 92 * Z, X1 = 1570 * Z, Y1 = 826 * Z, FW = X1 - X0, FH = Y1 - Y0;
    const WRAP = G.map === 'wrap';
    const HR = 30, HIT = 26, SP = 10, CAP = 220;
    const L0 = 220, LMAX = 2150, KILL = 25;
    const CELL = 48, GC = Math.ceil(1600 * Z / CELL) + 1, GR = Math.ceil(900 * Z / CELL) + 1;
    const gHead = new Int32Array(GC * GR).fill(-1), gNext = new Int32Array(8 * CAP), gX = new Float32Array(8 * CAP), gY = new Float32Array(8 * CAP), gW = new Int8Array(8 * CAP);
    const PLATES = G.map === 'plates'
      ? (Z > 1 ? [[0.2, 0.27, 92], [0.8, 0.27, 92], [0.5, 0.5, 120], [0.2, 0.75, 92], [0.8, 0.75, 92], [0.5, 0.1, 62], [0.5, 0.9, 62]]
        : [[0.22, 0.28, 90], [0.78, 0.28, 90], [0.5, 0.5, 115], [0.22, 0.74, 90], [0.78, 0.74, 90]])
        .map((q) => ({ x: X0 + q[0] * FW, y: Y0 + q[1] * FH, r: q[2] }))
      : [];
    const FOOD_BASE = Math.round(46 * Z * Z);
    let food = [], S = [], clock = 0, shrimpT = 9, foodT = 0, hot = false, statusT = 0, endT = -1, bg = null, bgK = 0;
    let burst0 = null, popup0 = null;

    const say = (t, s) => { G.status(t); statusT = s || 2; };
    const cm = (len) => Math.round(len / 10);
    const recount = (s) => { s.p.score = cm(s.best) + s.kills * KILL; };
    const dx_ = (a, b) => { let d = b - a; if (WRAP) { if (d > FW / 2) d -= FW; else if (d < -FW / 2) d += FW; } return d; };
    const dy_ = (a, b) => { let d = b - a; if (WRAP) { if (d > FH / 2) d -= FH; else if (d < -FH / 2) d += FH; } return d; };
    const d2 = (ax, ay, bx, by) => { const x = dx_(ax, bx), y = dy_(ay, by); return x * x + y * y; };
    const wrapX = (x) => (x < X0 ? x + FW : x >= X1 ? x - FW : x);
    const wrapY = (y) => (y < Y0 ? y + FH : y >= Y1 ? y - FH : y);

    function solidAt(x, y, m) {
      if (!WRAP && (x < X0 + m || x > X1 - m || y < Y0 + m || y > Y1 - m)) return true;
      for (const q of PLATES) if ((x - q.x) * (x - q.x) + (y - q.y) * (y - q.y) < (q.r + m) * (q.r + m)) return true;
      return false;
    }

    /* ---------- лапша ---------- */
    function reset(s, x, y, ang) {
      s.x = x; s.y = y; s.a = ang; s.len = L0; s.alive = true; s.safe = 2; s.n = 0; s.head = 0; s.dead = 0;
      // сразу уложить хвост позади головы
      const n = Math.ceil(L0 / SP);
      for (let i = n; i >= 0; i--) {
        let px = x - Math.cos(ang) * i * SP, py = y - Math.sin(ang) * i * SP;
        if (WRAP) { px = wrapX(px); py = wrapY(py); } else { px = G.clamp(px, X0 + 14, X1 - 14); py = G.clamp(py, Y0 + 14, Y1 - 14); }
        push(s, px, py);
      }
      s.p.data._pl = null;
      if (s.p.jelly) s.p.jelly.spawn && s.p.jelly.spawn();
    }
    function push(s, x, y) {
      s.head = (s.head + 1) % CAP;
      s.px[s.head] = x; s.py[s.head] = y;
      if (s.n < CAP) s.n++;
    }
    const count = (s) => Math.min(s.n, Math.ceil(s.len / SP) + 1);
    // i-я точка от головы
    const at = (s, i) => (s.head - i + CAP * 2) % CAP;

    function safeSpot() {
      let best = null, bv = -1;
      for (let t = 0; t < 26; t++) {
        const x = G.rand(X0 + 90, X1 - 90), y = G.rand(Y0 + 90, Y1 - 90);
        if (solidAt(x, y, 80)) continue;
        let near = 600 * 600;
        for (const o of S) {
          if (!o.alive) continue;
          near = Math.min(near, d2(x, y, o.x, o.y) * 0.45);
          for (let i = 0, n = count(o); i < n; i += 6) { const k = at(o, i); near = Math.min(near, d2(x, y, o.px[k], o.py[k])); }
        }
        if (near > bv) { bv = near; best = { x, y }; }
      }
      return best || { x: X0 + 200, y: Y0 + 200 };
    }
    // направление от точки, где свободнее всего
    function openAngle(x, y) {
      let ba = Math.atan2((Y0 + Y1) / 2 - y, (X0 + X1) / 2 - x), bv = -1;
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2 + (i ? 0 : 0.01);
        let free = 0;
        for (let d = 60; d <= 420; d += 60) { if (solidAt(x + Math.cos(a) * d, y + Math.sin(a) * d, HR)) break; free = d; }
        const v = free + Math.random() * 40;
        if (v > bv) { bv = v; ba = a; }
      }
      return ba;
    }

    /* ---------- еда ---------- */
    function addFood(x, y, type, val, color) {
      if (food.length > 420) food.shift();
      food.push({ x, y, type, v: val, color: color || null, t: Math.random() * 6, age: 0 });
    }
    function spawnFood(type) {
      for (let t = 0; t < 12; t++) {
        const x = G.rand(X0 + 36, X1 - 36), y = G.rand(Y0 + 36, Y1 - 36);
        if (solidAt(x, y, 26)) continue;
        addFood(x, y, type, type === 'shrimp' ? 220 : type === 'cheese' ? 46 : 18);
        return true;
      }
      return false;
    }

    function eat(s, f) {
      const k = hot ? 2 : 1;
      s.len = Math.min(LMAX, s.len + f.v * k);
      if (s.len > s.best) s.best = s.len;
      recount(s);
      const p = s.p;
      if (p.jelly) p.jelly.squash(f.type === 'pea' || f.type === 'crumb' ? 0.2 : 0.55);
      if (f.type === 'shrimp') {
        G.sfx('coin', { vol: 0.7 }); G.shake(5); G.buzz(p, 120);
        G.burst('stars', s.x, s.y, { n: 12, power: 0.8, color: '#FFC21A' });
        G.burst('ring', s.x, s.y, { color: '#FFC21A', radius: 130 });
        G.popup('Креветка! +' + cm(f.v * k) + ' см', s.x, s.y - 70, '#E8622A');
        s.emote = 'Ням-ням!'; s.emoteT = 1.3;
        say(p.name + ' хватает золотую креветку!', 2);
      } else {
        if (!p.bot) G.sfx('plop', { vol: 0.25, pitch: f.type === 'cheese' ? 0.9 : 1.4 });
        if (f.type === 'cheese') { G.burst('stars', s.x, s.y, { n: 3, power: 0.3, color: '#FFD23F' }); G.popup('Сыр!', s.x, s.y - 60, '#B8860B'); }
      }
    }

    function die(s, killer) {
      if (!s.alive) return;
      const p = s.p;
      // рассыпаемся на кусочки вдоль всей лапши — их подберут другие
      const n = count(s), step = 4;
      const each = Math.min(40, s.len * 0.65 / Math.max(1, Math.floor(n / step)));
      for (let i = 0; i < n; i += step) {
        const k = at(s, i);
        let x = s.px[k] + G.rand(-14, 14), y = s.py[k] + G.rand(-14, 14);
        if (WRAP) { x = wrapX(x); y = wrapY(y); } else { x = G.clamp(x, X0 + 20, X1 - 20); y = G.clamp(y, Y0 + 20, Y1 - 20); }
        if (!solidAt(x, y, 6)) addFood(x, y, 'crumb', each, p.color);
      }
      G.burst('drops', s.x, s.y, { n: 18, power: 0.9, color: p.color });
      G.burst('ring', s.x, s.y, { radius: 110, color: p.color });
      G.sfx('splat', { vol: 0.65, pitch: 0.9 + Math.random() * 0.3 });
      G.shake(7); G.buzz(p, 220);
      G.popup(G.pick(['Шлёп!', 'Ой-ой!', 'Разварился!', 'Бульк!', 'Всмятку!']), s.x, s.y - 40, '#D7263D');
      s.alive = false; s.dead = 2; s.n = 0; s.len = L0;
      if (killer && killer !== s) {
        killer.kills++; recount(killer);
        G.popup('+' + KILL, killer.x, killer.y - 70, '#1E9E8F');
        killer.emote = G.pick(['Ха-ха!', 'Подвинься!', 'Моя лапша!', 'Вкусно!']); killer.emoteT = 1.3;
        G.sfx('boing', { vol: 0.4, pitch: 1.5 });
        G.buzz(killer.p, 60);
      }
    }

    /* ---------- шаг ---------- */
    function steer(s, dt) {
      const p = s.p;
      let ix = G.frozen ? 0 : p.inp.x, iy = G.frozen ? 0 : p.inp.y;
      if (ix * ix + iy * iy > 0.09) {
        let da = Math.atan2(iy, ix) - s.a;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const turn = (s.dash ? 3.6 : 4.3) * dt;
        s.a += G.clamp(da, -turn, turn);
      }
    }

    function move(s, dt) {
      const p = s.p;
      s.dash = !!p.inp.a && s.len > L0 + 30;
      steer(s, dt);
      let v = (hot ? 275 : 235) * (s.dash ? 1.7 : 1);
      if (s.dash) {
        s.len = Math.max(L0, s.len - 95 * dt);
        s.dropT -= dt;
        if (s.dropT <= 0 && s.n > 2) {
          s.dropT = 0.28;
          const k = at(s, count(s) - 1);
          addFood(s.px[k], s.py[k], 'crumb', 16, p.color);
        }
        s.dustT -= dt;
        if (s.dustT <= 0) { s.dustT = 0.1; G.burst('dust', s.x - Math.cos(s.a) * 30, s.y - Math.sin(s.a) * 30, { n: 2, power: 0.35 }); }
        if (!s.wasDash) G.sfx('whoosh', { vol: p.bot ? 0.18 : 0.4, pitch: 1.4 });
      }
      s.wasDash = s.dash;
      let nx = s.x + Math.cos(s.a) * v * dt, ny = s.y + Math.sin(s.a) * v * dt;
      if (WRAP) {
        const wx = wrapX(nx), wy = wrapY(ny);
        if (wx !== nx || wy !== ny) p.data._pl = null;
        nx = wx; ny = wy;
      } else {
        const m = HR - 6;
        if (nx < X0 + m || nx > X1 - m) { s.a = Math.PI - s.a; nx = G.clamp(nx, X0 + m, X1 - m); bonk(s); }
        if (ny < Y0 + m || ny > Y1 - m) { s.a = -s.a; ny = G.clamp(ny, Y0 + m, Y1 - m); bonk(s); }
      }
      for (const q of PLATES) {
        const ex = nx - q.x, ey = ny - q.y, d = Math.hypot(ex, ey) || 1, min = q.r + HR - 10;
        if (d < min) {
          nx = q.x + ex / d * min; ny = q.y + ey / d * min;
          // скользим по краю тарелки в ту сторону, куда и так смотрели
          const t = Math.atan2(ex, -ey), side = Math.cos(t - s.a) >= 0 ? t : t + Math.PI;
          let da = Math.atan2(Math.sin(side - s.a), Math.cos(side - s.a));
          s.a += da;
          bonk(s);
        }
      }
      s.x = nx; s.y = ny;
      const k = s.head;
      if (d2(s.px[k], s.py[k], nx, ny) >= SP * SP) push(s, nx, ny);
    }
    function bonk(s) {
      if (clock - s.bonkT < 0.35) return;
      s.bonkT = clock;
      if (s.p.jelly) s.p.jelly.squash(0.45);
      if (!s.p.bot) G.sfx('bump', { vol: 0.25 });
    }

    function cellOf(x, y) {
      const c = Math.max(0, Math.min(GC - 1, (x / CELL) | 0)), r = Math.max(0, Math.min(GR - 1, (y / CELL) | 0));
      return r * GC + c;
    }
    function buildGrid() {
      gHead.fill(-1);
      let m = 0;
      for (let si = 0; si < S.length; si++) {
        const s = S[si];
        if (!s.alive || s.safe > 0) continue;
        const n = count(s);
        for (let i = 3; i < n; i++) {
          const k = at(s, i), x = s.px[k], y = s.py[k], c = cellOf(x, y);
          gX[m] = x; gY[m] = y; gW[m] = si; gNext[m] = gHead[c]; gHead[c] = m; m++;
        }
      }
    }
    // чья лапша в радиусе rad (кроме своей); -1 — никакой
    function hitAt(x, y, rad, self) {
      const c = (x / CELL) | 0, r = (y / CELL) | 0, r2 = rad * rad;
      for (let j = r - 1; j <= r + 1; j++) {
        if (j < 0 || j >= GR) continue;
        for (let i = c - 1; i <= c + 1; i++) {
          if (i < 0 || i >= GC) continue;
          for (let m = gHead[j * GC + i]; m >= 0; m = gNext[m]) {
            if (gW[m] === self) continue;
            const ex = gX[m] - x, ey = gY[m] - y;
            if (ex * ex + ey * ey < r2) return gW[m];
          }
        }
      }
      return -1;
    }

    function collide() {
      buildGrid();
      const dead = [];
      for (let i = 0; i < S.length; i++) {
        const s = S[i];
        if (!s.alive || s.safe > 0) continue;
        const h = hitAt(s.x, s.y, HIT + 2, i);
        if (h >= 0) { dead.push([s, S[h]]); continue; }
        // лоб в лоб: рассыпается тот, у кого короче
        for (let j = 0; j < S.length; j++) {
          const o = S[j];
          if (j === i || !o.alive || o.safe > 0 || d2(s.x, s.y, o.x, o.y) > 40 * 40) continue;
          if (s.len <= o.len + 15) dead.push([s, s.len < o.len - 15 ? o : null]);
          break;
        }
      }
      for (const q of dead) die(q[0], q[1]);
    }

    /* ---------- боты ---------- */
    function botThink(s) {
      const L = G.level, i = S.indexOf(s);
      // цель: вкусное и близкое, куда не ползут другие боты
      let tx = (X0 + X1) / 2, ty = (Y0 + Y1) / 2, best = -1e9;
      for (let j = 0; j < food.length; j++) {
        const f = food[j];
        let v = (f.type === 'shrimp' ? 700 : f.type === 'cheese' ? 150 : f.type === 'crumb' ? 40 + f.v * 3 : 40) - Math.sqrt(d2(s.x, s.y, f.x, f.y));
        const ex = dx_(s.x, f.x), ey = dy_(s.y, f.y);
        v += 90 * (ex * Math.cos(s.a) + ey * Math.sin(s.a)) / (Math.hypot(ex, ey) + 1);
        for (const o of S) if (o !== s && o.p.bot && o.tf === f) v -= 220;
        v += Math.random() * (1 - L) * 500;
        if (v > best) { best = v; tx = f.x; ty = f.y; s.tf = f; }
      }
      // охота: подрезать соседа
      let hunt = null;
      if (s.len > 330 && Math.random() < L * 0.55) {
        for (const o of S) {
          if (o === s || !o.alive || o.safe > 0) continue;
          const lead = 130;
          const ax = o.x + Math.cos(o.a) * lead, ay = o.y + Math.sin(o.a) * lead;
          if (d2(s.x, s.y, ax, ay) < 230 * 230) { hunt = o; tx = ax; ty = ay; break; }
        }
      }
      const want = Math.atan2(dy_(s.y, ty), dx_(s.x, tx));
      const look = 70 + L * 120;
      let ba = s.a, bv = -1e9;
      const DA = [0, 0.45, -0.45, 1, -1, 1.7, -1.7, 2.6, -2.6];
      for (let c = -1; c < DA.length; c++) {
        let a = c < 0 ? want : s.a + DA[c];
        const off = Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want)));
        let v = -off * 100;
        for (let d = 34; d <= look; d += 30) {
          let x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
          if (WRAP) { x = wrapX(x); y = wrapY(y); }
          if (solidAt(x, y, HR - 8) || hitAt(x, y, HIT + 12, i) >= 0) { v -= 900 * (1 - d / (look + 40)); break; }
        }
        v += Math.random() * (1 - L) * 160;
        if (v > bv) { bv = v; ba = a; }
      }
      s.ba = ba;
      s.bdash = s.len > 340 && L > 0.5 && bv > -200 && ((hunt && Math.random() < L) || (s.tf && s.tf.type === 'shrimp'));
    }

    /* ---------- рисование ---------- */
    function paintBg(c) {
      c.lineJoin = 'round';
      c.fillStyle = 'rgba(43,26,61,0.9)'; D.rr(c, X0 - 6, Y0 - 2, FW + 24, FH + 20, 34); c.fill();
      D.rr(c, X0 - 10, Y0 - 10, FW + 20, FH + 20, 32);
      c.fillStyle = '#FFF3D6'; c.fill(); c.save(); c.clip();
      const T = 92;
      c.fillStyle = WRAP ? 'rgba(46,196,182,0.14)' : 'rgba(215,38,61,0.11)';
      for (let x = X0 - 10; x < X1 + 10; x += T * 2) c.fillRect(x, Y0 - 10, T, FH + 20);
      for (let y = Y0 - 10; y < Y1 + 10; y += T * 2) c.fillRect(X0 - 10, y, FW + 20, T);
      c.restore();
      if (WRAP) {
        // сквозная: пунктир и стрелки по краям
        c.setLineDash([26, 20]); c.lineWidth = 7; c.strokeStyle = '#2EC4B6';
        D.rr(c, X0 - 4, Y0 - 4, FW + 8, FH + 8, 26); c.stroke(); c.setLineDash([]);
        c.fillStyle = '#2EC4B6'; c.strokeStyle = INK; c.lineWidth = 3;
        const arrow = (x, y, a) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(16, 0); c.lineTo(-10, -16); c.lineTo(-10, 16); c.closePath(); c.fill(); c.stroke(); c.restore(); };
        for (let k = 1; k < 4; k++) { arrow(X0 + 6, Y0 + FH * k / 4, Math.PI); arrow(X1 - 6, Y0 + FH * k / 4, 0); arrow(X0 + FW * k / 4, Y0 + 6, -Math.PI / 2); arrow(X0 + FW * k / 4, Y1 - 6, Math.PI / 2); }
      } else {
        c.lineWidth = 18; c.strokeStyle = INK; D.rr(c, X0 - 5, Y0 - 5, FW + 10, FH + 10, 28); c.stroke();
        c.lineWidth = 10; c.strokeStyle = '#C98B55'; c.stroke();
      }
      for (const q of PLATES) {
        const circ = (x, y, r, fill, lw) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); } };
        circ(q.x + 8, q.y + 10, q.r, 'rgba(43,26,61,0.28)');
        circ(q.x, q.y, q.r, '#FFFFFF', 5);
        circ(q.x, q.y, q.r * 0.78, '#8FD3F4', 3);
        circ(q.x, q.y, q.r * 0.66, '#F4FBFF', 3);
        c.fillStyle = '#4D6BFE';
        for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; c.beginPath(); c.arc(q.x + Math.cos(a) * q.r * 0.885, q.y + Math.sin(a) * q.r * 0.885, 5, 0, Math.PI * 2); c.fill(); }
        // вилка на тарелке
        c.save(); c.translate(q.x, q.y); c.rotate(0.7); c.lineCap = 'round';
        const h = q.r * 0.45;
        const fork = (w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(0, h); c.lineTo(0, -h * 0.2); c.moveTo(-h * 0.25, -h); c.lineTo(-h * 0.25, -h * 0.35); c.quadraticCurveTo(0, 0, h * 0.25, -h * 0.35); c.lineTo(h * 0.25, -h); c.moveTo(0, -h); c.lineTo(0, -h * 0.2); c.stroke(); };
        fork(13, INK); fork(7, '#D9DCE6');
        c.restore();
      }
    }
    function drawBg(ctx) {
      const k = Math.max(0.35, Math.min(2, ctx.getTransform().a || 1));
      if (!bg || Math.abs(k - bgK) > 0.02) {
        bg = bg || document.createElement('canvas');
        bgK = k;
        bg.width = Math.ceil(1600 * Z * k); bg.height = Math.ceil(900 * Z * k);
        const c = bg.getContext('2d');
        c.setTransform(k, 0, 0, k, 0, 0);
        paintBg(c);
      }
      ctx.drawImage(bg, 0, 0, 1600 * Z, 900 * Z);
    }

    function paintFood(type, color) {
      return (c) => {
        c.strokeStyle = INK;
        const circ = (x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); c.stroke(); };
        if (type === 'pea') {
          c.lineWidth = 3; circ(0, 0, 10, '#7CC93E');
          c.fillStyle = '#D6F2A8'; c.beginPath(); c.arc(-3, -3, 3, 0, Math.PI * 2); c.fill();
        } else if (type === 'crumb') {
          c.lineCap = 'round';
          c.beginPath(); c.moveTo(-10, 4); c.quadraticCurveTo(-2, -12, 3, 0); c.quadraticCurveTo(6, 8, 11, -3);
          c.lineWidth = 13; c.strokeStyle = INK; c.stroke(); c.lineWidth = 7; c.strokeStyle = color; c.stroke();
        } else if (type === 'cheese') {
          c.lineWidth = 3.5;
          c.beginPath(); c.moveTo(-18, 12); c.lineTo(18, 12); c.lineTo(18, -4); c.lineTo(-18, 6); c.closePath(); c.fillStyle = '#FFC21A'; c.fill(); c.stroke();
          c.beginPath(); c.moveTo(-18, 6); c.lineTo(10, -15); c.lineTo(18, -4); c.closePath(); c.fillStyle = '#FFE14D'; c.fill(); c.stroke();
          c.fillStyle = '#E89B12'; for (const q of [[-6, 7, 3], [8, 5, 4]]) { c.beginPath(); c.arc(q[0], q[1], q[2], 0, Math.PI * 2); c.fill(); }
        } else {
          c.lineCap = 'round'; c.lineJoin = 'round';
          c.beginPath(); c.arc(0, 0, 17, -0.2, Math.PI * 1.45);
          c.lineWidth = 24; c.strokeStyle = INK; c.stroke(); c.lineWidth = 17; c.strokeStyle = '#FFB627'; c.stroke();
          c.lineWidth = 3; c.strokeStyle = '#E8622A';
          for (let k = 0; k < 4; k++) { const a = 0.4 + k * 0.9; c.beginPath(); c.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); c.lineTo(Math.cos(a) * 24, Math.sin(a) * 24); c.stroke(); }
          c.lineWidth = 3; c.strokeStyle = INK;
          c.beginPath(); c.moveTo(17, -3); c.lineTo(32, -12); c.lineTo(29, 6); c.closePath(); c.fillStyle = '#FF7F32'; c.fill(); c.stroke();
          c.fillStyle = INK; c.beginPath(); c.arc(-2, -17, 3.5, 0, Math.PI * 2); c.fill();
        }
      };
    }
    function drawFood(ctx) {
      const k = JELLY.pixelScale(ctx);
      for (const f of food) {
        const s = JELLY.sprite('noodle|' + f.type + '|' + (f.color || ''), -40, -36, 80, 72, k, paintFood(f.type, f.color));
        const pop = f.age < 0.25 ? f.age / 0.25 : 1;
        if (f.type === 'shrimp') {
          const bob = Math.sin(clock * 5) * 6, r = 40 + Math.sin(clock * 7) * 5;
          ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,210,63,0.45)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
          if (s) ctx.drawImage(s.c, f.x + s.x * 1.15, f.y + bob + s.y * 1.15, s.w * 1.15, s.h * 1.15);
        } else if (s) ctx.drawImage(s.c, f.x + s.x * pop, f.y + Math.sin(clock * 3 + f.t) * 2 + s.y * pop, s.w * pop, s.h * pop);
      }
    }

    function tracePath(ctx, s) {
      const n = count(s);
      let lx = s.x, ly = s.y;
      ctx.beginPath(); ctx.moveTo(lx, ly);
      for (let i = 0; i < n; i++) {
        const k = at(s, i), x = s.px[k], y = s.py[k];
        if (Math.abs(x - lx) > 200 || Math.abs(y - ly) > 200) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        lx = x; ly = y;
      }
    }
    function drawNoodle(ctx, s) {
      if (!s.alive) return;
      ctx.globalAlpha = s.safe > 0 && !G.frozen ? (Math.floor(clock * 10) % 2 ? 0.4 : 0.75) : 1;
      tracePath(ctx, s);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = INK; ctx.lineWidth = 27; ctx.stroke();
      ctx.strokeStyle = s.p.color; ctx.lineWidth = 19; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,231,0.55)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.globalAlpha = 1;
    }

    return {
      start() {
        if (Z > 1) {      // частицы и надписи партия рисует в координатах экрана — переводим из мира
          burst0 = G.burst; popup0 = G.popup;
          G.burst = (kind, x, y, o) => burst0(kind, x / Z, y / Z, Object.assign({}, o, { scale: ((o && o.scale) || 1) / Z, radius: ((o && o.radius) || 70) / Z }));
          G.popup = (text, x, y, color) => popup0(text, x / Z, y / Z, color);
        }
        if (G.fx) G.fx.floorY = 1300;
        const n = G.players.length;
        G.players.forEach((p, i) => {
          const s = { p, px: new Float32Array(CAP), py: new Float32Array(CAP), kills: 0, best: L0, dropT: 0, dustT: 0, bonkT: -9, think: 0, ba: 0, bdash: false, tf: null, emote: null, emoteT: 0 };
          S.push(s);
          // по кругу, носом по часовой стрелке
          const a = i / n * Math.PI * 2 - Math.PI * 0.75;
          let x = (X0 + X1) / 2 + Math.cos(a) * FW * 0.34, y = (Y0 + Y1) / 2 + Math.sin(a) * FH * 0.34;
          for (const q of PLATES) { const d = Math.hypot(x - q.x, y - q.y) || 1; if (d < q.r + 70) { x = q.x + (x - q.x) / d * (q.r + 70); y = q.y + (y - q.y) / d * (q.r + 70); } }
          reset(s, x, y, a + Math.PI / 2);
          s.ba = s.a;
          recount(s);
          G.place(p, x, y, { r: HR + 2, facing: Math.cos(s.a) < 0 ? -1 : 1 });
        });
        for (let i = 0; i < FOOD_BASE; i++) spawnFood(i % 7 === 0 ? 'cheese' : 'pea');
        say('Очки: лучшая длина + 25 за каждого, кто в тебя врезался', 5);
      },

      idle(dt) {
        clock += dt;
        for (const s of S) {
          if (s.alive) G.place(s.p, s.x, s.y, { r: HR + 2, dt, facing: Math.cos(s.a) < 0 ? -1 : 1 });
        }
      },

      update(dt) {
        clock += dt;
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        if (!hot && G.left <= 15) {
          hot = true; say('Обед кончается! Еда растит вдвое, все быстрее!', 3);
          G.sfx('fanfare', { vol: 0.5 }); G.shake(6);
          for (let i = 0; i < 20 * Z; i++) spawnFood(i % 3 === 0 ? 'cheese' : 'pea');
          shrimpT = 0.5;
        }
        shrimpT -= dt;
        if (shrimpT <= 0) {
          shrimpT = hot ? 6 : 14;
          if (spawnFood('shrimp')) {
            const f = food[food.length - 1];
            say('Золотая креветка!', 1.8);
            G.sfx('ready', { vol: 0.6 });
            G.burst('ring', f.x, f.y, { color: '#FFC21A', radius: 160 });
          }
        }
        foodT -= dt;
        if (foodT <= 0 && food.length < FOOD_BASE + (hot ? 24 : 0)) { foodT = 0.18; spawnFood(Math.random() < 0.14 ? 'cheese' : 'pea'); }

        for (const s of S) {
          if (s.emoteT > 0) s.emoteT -= dt;
          if (!s.alive) {
            s.dead -= dt;
            if (s.dead <= 0) {
              const q = safeSpot();
              reset(s, q.x, q.y, openAngle(q.x, q.y));
              s.ba = s.a;
              G.burst('ring', q.x, q.y, { color: s.p.color, radius: 100 });
              G.sfx('pop', { vol: 0.4 });
            }
            continue;
          }
          if (s.safe > 0) s.safe -= dt;
          move(s, dt);
        }
        collide();
        for (let j = food.length - 1; j >= 0; j--) {
          const f = food[j];
          f.age += dt;
          if (f.type === 'crumb' && f.age > 14) { food.splice(j, 1); continue; }
          if (f.age < 0.45 && f.type === 'crumb') continue;   // чтобы рывок не подбирал свои же крошки
          const rad = f.type === 'shrimp' ? 50 : f.type === 'cheese' ? 44 : 38;
          for (const s of S) {
            if (!s.alive || d2(s.x, s.y, f.x, f.y) > rad * rad) continue;
            food.splice(j, 1);
            eat(s, f);
            break;
          }
        }
        for (const s of S) if (s.alive) G.place(s.p, s.x, s.y, { r: HR + 2, dt, facing: Math.cos(s.a) < 0 ? -1 : 1 });
      },

      bot(p, dt) {
        const s = S.find((q) => q.p === p);
        if (!s || !s.alive) { p.inp.x = p.inp.y = 0; p.inp.a = false; return; }
        s.think -= dt;
        if (s.think <= 0) { s.think = 0.07 + (1 - G.level) * 0.22; botThink(s); }
        p.inp.x = Math.cos(s.ba); p.inp.y = Math.sin(s.ba);
        p.inp.a = s.bdash && s.len > 300;
      },

      timeUp() {
        const order = S.slice().sort((a, b) => (b.p.score - a.p.score) || (b.kills - a.kills) || (b.len - a.len));
        const groups = [];
        for (const s of order) {
          const last = groups[groups.length - 1];
          if (last && last.q.p.score === s.p.score && last.q.kills === s.kills && Math.round(last.q.len) === Math.round(s.len)) last.g.push(s.p);
          else groups.push({ q: s, g: [s.p] });
        }
        endT = clock;
        const w = order[0];
        if (w) {
          if (w.p.jelly && w.p.jelly.celebrate) w.p.jelly.celebrate();
          w.emote = 'Длиннее всех!'; w.emoteT = 9;
          G.burst('confetti', w.x, w.y - 40, { n: 50, power: 0.9 });
        }
        G.status('');
        G.sfx('whistle', { vol: 0.6 });
        G.finish(groups.map((g) => g.g));
      },

      draw(ctx) {
        ctx.save();
        ctx.scale(1 / Z, 1 / Z);
        drawBg(ctx);
        drawFood(ctx);
        for (const s of S) drawNoodle(ctx, s);
        const list = S.filter((s) => s.alive && s.p.jelly).sort((a, b) => a.y - b.y);
        for (const s of list) G.drawJelly(ctx, s.p, { emote: s.emoteT > 0 ? s.emote : null, alpha: s.safe > 0 && !G.frozen ? 0.75 : 1 });
        // длина под головой
        const lead = S.reduce((m, s) => (!m || s.p.score > m.p.score ? s : m), null);
        for (const s of list) {
          D.text(ctx, cm(s.len) + ' см', s.x, s.y + HR + 20, { size: 20 * Z, font: 'hand', color: s === lead ? '#FFE14D' : '#FFF8E7', outline: 6 * Z });
        }
        // пока ждём возвращения
        for (const s of S) if (!s.alive) D.text(ctx, s.p.name + ': ' + Math.max(1, Math.ceil(s.dead)), s.x, s.y, { size: 26 * Z, font: 'hand', color: '#FFF8E7', outline: 7 * Z });
        ctx.restore();
        // итоговая формула: на финише видно, из чего сложились очки
        if (endT >= 0 && lead) {
          const t = lead.p.name + ': ' + cm(lead.best) + ' см + ' + lead.kills + ' × ' + KILL + ' = ' + lead.p.score;
          ctx.font = '30px Pangolin, cursive';
          const w = ctx.measureText(t).width + 48;
          D.panel(ctx, 800 - w / 2, 832, w, 50, { r: 14, fill: G.BUTTER, lw: 4 });
          D.text(ctx, t, 800, 858, { size: 30, font: 'hand' });
        }
      },

      destroy() { if (bg) { bg.width = bg.height = 0; bg = null; } food = []; S = []; },
    };
  },
});
