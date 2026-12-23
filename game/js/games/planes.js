/* Мини-игра «Салфетные самолётики» (id 'planes'): вид сбоку, желейки на самолётиках из салфеток над кухонным столом.
   Самолёт всегда летит вперёд, джойстик показывает, куда плавно довернуть. «А» — плевок горошиной, «Б» — бочка.
   Сбитый кувыркается и через 2 с снова в небе. Очки — за сбитых, за пуговицы и ягоды в воздухе. */
(function () {
  'use strict';
  if (!window.ZH) return;

  const TAU = Math.PI * 2, INK = '#2B1A3D';
  const W = 1600, FLOOR = 800, CEIL = 122, CRUISE = 285, HOT = 18;
  const OUCH = ['Мятая посадка!', 'Ой, горошина!', 'Кувырк!', 'Я лист!', 'Мама, штопор!'];
  const BRAG = ['Шлёп!', 'В яблочко!', 'Есть!', 'Ас!'];

  function any(a) { return a[(Math.random() * a.length) | 0]; }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function paint(c, fill, lw) { c.fillStyle = fill; c.fill(); c.lineWidth = lw || 3.5; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); }
  function dot(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); }
  function ell(c, x, y, rx, ry, fill, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fillStyle = fill; c.fill(); }
  function poly(c, pts, fill, lw) { c.beginPath(); pts.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0], q[1])); c.closePath(); paint(c, fill, lw); }
  const norm = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  const wdx = (d) => { if (d > W / 2) d -= W; else if (d < -W / 2) d += W; return d; };

  /* ---------- самолётик из салфетки, нос вправо ---------- */
  function artBack(col) {
    return (c) => { // дальнее крыло
      poly(c, [[30, 2], [-34, -30], [-50, -24], [-26, 4]], '#E8DFD0', 3.5);
      c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.moveTo(-36, -25); c.lineTo(8, -4); c.stroke();
    };
  }
  function artFront(col) {
    return (c) => {
      poly(c, [[66, 6], [-52, -6], [-60, 8], [-22, 24], [6, 17]], '#FFFDF6', 4);
      // клетчатая кайма салфетки
      c.save(); c.clip();
      c.fillStyle = col; c.fillRect(-64, 11, 130, 16);
      c.fillStyle = 'rgba(255,255,255,0.45)'; for (let x = -60; x < 40; x += 14) c.fillRect(x, 11, 7, 16);
      c.fillStyle = col; c.globalAlpha = 0.35; c.fillRect(-48, -8, 7, 36); c.globalAlpha = 1;
      c.restore();
      poly(c, [[66, 6], [-52, -6], [-60, 8], [-22, 24], [6, 17]], 'rgba(0,0,0,0)', 4);
      poly(c, [[34, 7], [-42, 5], [-46, 27], [-16, 17]], '#F4EEDF', 3.5);
      c.strokeStyle = col; c.lineWidth = 4; c.beginPath(); c.moveTo(-41, 22); c.lineTo(-18, 14); c.stroke();
      c.strokeStyle = 'rgba(43,26,61,0.3)'; c.lineWidth = 2; c.beginPath(); c.moveTo(66, 6); c.lineTo(-58, 7); c.stroke();
    };
  }
  function artButton(r, col, dark) {
    return (c) => {
      ell(c, 3, 4, r, r, 'rgba(43,26,61,0.25)');
      c.beginPath(); c.arc(0, 0, r, 0, TAU); paint(c, col, 3.5);
      c.beginPath(); c.arc(0, 0, r * 0.68, 0, TAU); c.strokeStyle = dark; c.lineWidth = 3; c.stroke();
      const k = r * 0.22; for (const q of [[-k, -k], [k, -k], [-k, k], [k, k]]) dot(c, q[0], q[1], r * 0.11, INK);
      ell(c, -r * 0.45, -r * 0.55, r * 0.25, r * 0.13, '#FFF', -0.7);
    };
  }
  function artBerry(c) {
    c.beginPath(); c.moveTo(0, 20); c.bezierCurveTo(-24, 6, -22, -16, 0, -10); c.bezierCurveTo(22, -16, 24, 6, 0, 20); c.closePath(); paint(c, '#F0294A', 3.5);
    for (const q of [[-9, -2], [3, -3], [11, 0], [-4, 6], [6, 8], [0, 14]]) dot(c, q[0], q[1], 1.6, '#FFE9A8');
    poly(c, [[-12, -11], [-3, -12], [0, -21], [4, -12], [13, -11], [2, -6]], '#4CBB5A', 3);
  }

  ZH.registerGame({
    id: 'planes',
    name: 'Салфетные самолётики',
    goal: 'Летай на самолётике из салфетки: сбивай соперников горошиной и лови пуговицы и ягоды. Больше очков — победа!',
    controls: 'Джойстик — куда лететь (вверх тормозит, вниз разгоняет), «А» — плевок, «Б» — бочка',
    pad: { layout: 'move', a: 'Плюнуть', b: 'Бочка' },
    time: 80,
    showScores: true,
    maps: [{ id: 'kettle', name: 'Чайник' }, { id: 'fan', name: 'Вентилятор' }, { id: 'garland', name: 'Гирлянда' }],

    create(G) {
      const n = G.players.length, map = G.map || 'kettle';
      const S = n <= 2 ? 1.34 : n <= 4 ? 1.22 : 1.08, R = Math.round(25 * S);
      let peas = [], picks = [], scraps = [];
      let clockT = 0, hot = false, leftTick = 99, statusT = 0, spawnT = 0, bigT = 14, demoT = 0;

      const steam = map === 'kettle' ? (n > 4 ? [430, 1180] : [800]) : [];
      const fans = map === 'fan' ? (n > 4 ? [{ x: 1560, y: 310, d: -1 }, { x: 40, y: 580, d: 1 }] : [{ x: 1560, y: 430, d: -1 }]) : [];
      const bulbs = [];
      if (map === 'garland') {
        const spans = [[170, 610, 345, 90], [990, 1430, 345, 90], [620, 980, 640, -50]];
        spans.forEach((s, j) => {
          const cnt = j < 2 ? 6 : 5;
          for (let i = 0; i < cnt; i++) {
            const u = i / (cnt - 1);
            bulbs.push({ x: s[0] + (s[1] - s[0]) * u, y: s[2] + Math.sin(u * Math.PI) * s[3], col: ['#FF4F79', '#FFD23F', '#3DB4F2', '#8EDB4F'][(i + j) % 4], sw: 0, span: j });
          }
        });
      }
      const gust = (f) => ((clockT + (f.d > 0 ? 3 : 0)) % 6) < 4.2;

      /* ---------- слои картинки ---------- */
      let K = 0, bg = null, sp = null;
      function sprite(k, fn, hw, hh, sc) {
        const c = mk(hw * 2 * k * sc, hh * 2 * k * sc), x = c.getContext('2d');
        x.scale(k * sc, k * sc); x.translate(hw, hh); fn(x); return c;
      }
      function build(k) {
        K = k;
        sp = {
          btn: sprite(k, artButton(17, '#FFD23F', '#D9981E'), 24, 24, 1), big: sprite(k, artButton(30, '#FFC21A', '#C77F0A'), 38, 38, 1),
          berry: sprite(k, artBerry, 26, 26, 1), back: [], front: [],
        };
        G.players.forEach((p, i) => { sp.back[i] = sprite(k, artBack(p.color), 72, 40, S); sp.front[i] = sprite(k, artFront(p.color), 72, 40, S); });
        bg = mk(1600 * k, 900 * k);
        const c = bg.getContext('2d'); c.scale(k, k);
        // стена в полоску
        c.fillStyle = '#CDEBF4'; c.fillRect(0, 0, 1600, 900);
        c.fillStyle = '#D9F1F8'; for (let x = 20; x < 1600; x += 80) c.fillRect(x, 0, 40, FLOOR);
        // большое окно с облаками
        rr(c, 530, 118, 540, 430, 26); paint(c, '#FFF8E7', 7);
        rr(c, 550, 138, 500, 390, 14); paint(c, '#9FD8F5', 4);
        c.save(); c.clip();
        dot(c, 960, 215, 44, '#FFE680');
        for (const q of [[640, 230, 1], [880, 370, 1.25], [640, 440, 0.8]]) for (const d of [[0, 0, 34], [36, -14, 42], [78, 2, 30], [40, 10, 36]]) dot(c, q[0] + d[0] * q[2], q[1] + d[1] * q[2], d[2] * q[2], '#FFFFFF');
        ell(c, 650, 545, 230, 80, '#8FD06A'); ell(c, 960, 555, 240, 100, '#6FBF5A');
        c.restore();
        c.fillStyle = INK; c.fillRect(796, 138, 8, 390); c.fillRect(550, 330, 500, 8);
        // полки с банками по бокам
        const jar = (x, y, w, h, col) => { rr(c, x, y - h, w, h, 14); paint(c, col, 4); rr(c, x - 4, y - h - 12, w + 8, 18, 6); paint(c, '#FFF8E7', 4); rr(c, x + 10, y - h * 0.66, w - 20, h * 0.34, 6); paint(c, '#FFF8E7', 2.5); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x + 8, y - h + 14, 6, h - 30); };
        for (const s of [[70, 250], [1260, 250], [120, 540], [1190, 540]]) { rr(c, s[0], s[1], 280, 16, 8); paint(c, '#C98B55', 4); }
        jar(100, 250, 70, 88, '#FF9FB6'); jar(190, 250, 60, 66, '#FFC27A'); jar(268, 250, 64, 104, '#A8E0C0');
        jar(1290, 250, 66, 96, '#C7B6F2'); jar(1376, 250, 74, 74, '#FFE07A'); jar(1466, 250, 56, 90, '#FF9FB6');
        jar(150, 540, 80, 70, '#FFE07A'); jar(270, 540, 60, 92, '#C7B6F2'); jar(1230, 540, 72, 82, '#A8E0C0'); jar(1340, 540, 90, 60, '#FFC27A');
        // стол со скатертью
        c.fillStyle = 'rgba(43,26,61,0.18)'; c.fillRect(0, FLOOR - 8, 1600, 10);
        c.fillStyle = '#E8485E'; c.fillRect(0, FLOOR, 1600, 100);
        c.fillStyle = 'rgba(255,255,255,0.35)'; for (let x = 0; x < 1600; x += 80) c.fillRect(x, FLOOR, 40, 100);
        for (let y = FLOOR + 18; y < 900; y += 40) c.fillRect(0, y, 1600, 20);
        c.fillStyle = INK; c.fillRect(0, FLOOR - 1, 1600, 5);
        for (const x of steam) kettleArt(c, x);
        if (map === 'garland') {
          c.lineCap = 'round';
          for (let j = 0; j < 3; j++) {
            const list = bulbs.filter((b) => b.span === j);
            c.beginPath(); c.moveTo(list[0].x - 26, list[0].y - 40);
            for (const b of list) c.lineTo(b.x, b.y - 20);
            c.lineTo(list[list.length - 1].x + 26, list[list.length - 1].y - 40);
            c.strokeStyle = INK; c.lineWidth = 9; c.stroke(); c.strokeStyle = '#4C9B5A'; c.lineWidth = 4; c.stroke();
            for (const e of [[list[0].x - 26, list[0].y - 40], [list[list.length - 1].x + 26, list[list.length - 1].y - 40]]) { c.beginPath(); c.arc(e[0], e[1], 9, 0, TAU); paint(c, '#D7E1EC', 3.5); }
          }
        }
      }
      function kettleArt(c, x) {
        const y = FLOOR + 6;
        ell(c, x, y + 4, 96, 12, 'rgba(43,26,61,0.3)');
        c.beginPath(); c.arc(x, y - 58, 56, Math.PI * 1.08, Math.PI * 1.92); c.lineCap = 'round'; c.lineWidth = 19; c.strokeStyle = INK; c.stroke(); c.lineWidth = 10; c.strokeStyle = '#FFD23F'; c.stroke();
        poly(c, [[x + 56, y - 30], [x + 112, y - 72], [x + 126, y - 58], [x + 74, y - 6]], '#4FA8E0', 5);
        c.beginPath(); c.moveTo(x - 72, y); c.bezierCurveTo(x - 94, y - 88, x + 94, y - 88, x + 72, y); c.closePath(); paint(c, '#4FA8E0', 5);
        ell(c, x - 34, y - 40, 14, 8, '#A9D8F5', -0.6);
        for (const q of [[-18, -18], [26, -34], [40, -10]]) dot(c, x + q[0], y + q[1], 7, '#FFF');
        rr(c, x - 24, y - 80, 48, 20, 9); paint(c, '#2F7FBF', 4);
        rr(c, x - 9, y - 93, 18, 16, 7); paint(c, '#FFD23F', 4);
      }

      /* ---------- появление ---------- */
      function spawnPlane(p, first) {
        const d = p.data, i = G.players.indexOf(p);
        let x, y, a;
        if (first) {
          const left = i % 2 === 0, row = (i / 2) | 0, rows = Math.ceil(n / 2);
          x = left ? 130 + (row % 2) * 110 : W - 130 - (row % 2) * 110;
          y = 180 + (rows > 1 ? row * 480 / (rows - 1) : 240);
          a = left ? 0 : Math.PI;
        } else {
          let bs = -1e9;
          for (let k = 0; k < 10; k++) {
            const tx = Math.random() * W, ty = G.rand(150, 420);
            let near = 1e4;
            for (const q of G.players) if (q !== p && !q.data.down) near = Math.min(near, Math.hypot(wdx(q.data.x - tx), q.data.y - ty));
            if (near > bs) { bs = near; x = tx; y = ty; }
          }
          a = Math.random() < 0.5 ? 0 : Math.PI;
        }
        Object.assign(d, { x, y, a, v: CRUISE, down: 0, safe: first ? 1.2 : 1.6, stall: false, roll: 0, stun: 0, trail: [], fx: 0, fy: 0, rot: 0 });
      }

      /* ---------- предметы ---------- */
      function addPick(kind) {
        for (let t = 0; t < 20; t++) {
          const x = G.rand(40, W - 40), y = G.rand(150, 720);
          if (G.players.some((p) => !p.data.down && Math.hypot(wdx(p.data.x - x), p.data.y - y) < 230 || (!p.data.down && Math.abs(p.data.y - y) < 40 && t < 12))) continue;
          if (picks.some((q) => Math.hypot(wdx(q.x - x), q.y - y) < 110) || bulbs.some((b) => Math.hypot(b.x - x, b.y - y) < 60)) continue;
          picks.push({ x, y, kind: kind || (Math.random() < 0.22 ? 'berry' : 'btn'), age: 0, vx: kind === 'big' ? (Math.random() < 0.5 ? -70 : 70) : 0 });
          return;
        }
      }
      const WORTH = { btn: 1, berry: 2, big: 5 };

      const inX = (x) => Math.max(150, Math.min(W - 150, x)); // надписи не уезжают за край

      /* ---------- бой ---------- */
      function fire(p) {
        const d = p.data;
        d.cd = 0.42;
        let a = d.a, best = 0.24;
        for (const q of G.players) {
          const e = q.data;
          if (q === p || e.down || e.safe > 0) continue;
          let dx = wdx(e.x - d.x), dy = e.y - d.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 540) continue;
          const t = dist / 760;
          dx += Math.cos(e.a) * e.v * t; dy += Math.sin(e.a) * e.v * t - 110 * t * t;
          const diff = Math.abs(norm(Math.atan2(dy, dx) - d.a));
          if (diff < best) { best = diff; a = Math.atan2(dy, dx); }
        }
        const sp0 = 620 + d.v * 0.5;
        peas.push({ x: d.x + Math.cos(d.a) * 56 * S, y: d.y + Math.sin(d.a) * 56 * S, vx: Math.cos(a) * sp0, vy: Math.sin(a) * sp0, t: 0.8, by: p });
        G.sfx('throw', { vol: 0.25, pitch: 1.5 });
        if (p.jelly) p.jelly.squash(0.35);
      }
      function scrap(x, y, col, k) {
        for (let i = 0; i < k && scraps.length < 120; i++) scraps.push({ x, y, vx: G.rand(-190, 190), vy: G.rand(-230, 60), t: 0, a: G.rand(0, 6), s: G.rand(8, 17), col: i % 2 ? col : '#FFFDF6' });
      }
      function shootDown(p, by) {
        const d = p.data;
        d.down = 2; d.fx = Math.cos(d.a) * d.v * 0.6; d.fy = -160; d.rot = 0; d.trail.length = 0;
        G.popup(any(OUCH), inX(d.x), d.y - 60, '#D7263D');
        G.sfx('splat', { vol: 0.55, pitch: 1.1 }); G.sfx('boing', { vol: 0.4, pitch: 0.6 }); G.buzz(p, 220); G.shake(6);
        scrap(d.x, d.y, p.color, 9);
        G.burst('stars', d.x, d.y, { n: 8, power: 0.8 });
        if (p.jelly) p.jelly.poke(1, 0, 1);
        if (by && by !== p) {
          G.addScore(by, hot ? 6 : 3, inX(d.x), d.y - 20);
          by.data.kills++; by.data.emote = any(BRAG); by.data.emoteT = 1;
          G.sfx('coin', { vol: 0.5, pitch: 0.9 }); G.buzz(by, 60);
        }
      }

      /* ---------- полёт ---------- */
      function fly(p, dt) {
        const d = p.data;
        if (d.down > 0) {
          d.down -= dt; d.fy += 850 * dt; d.rot += dt * 11 * (d.fx >= 0 ? 1 : -1);
          if (d.y < FLOOR - 26) { d.x = (d.x + d.fx * dt + W) % W; d.y = Math.min(FLOOR - 26, d.y + d.fy * dt); if (d.y >= FLOOR - 26) { G.burst('dust', d.x, FLOOR, { n: 9, power: 0.8 }); G.sfx('bump', { vol: 0.4 }); if (p.jelly) p.jelly.squash(1); } }
          if (d.down <= 0) { spawnPlane(p, false); G.burst('ring', d.x, d.y, { color: p.color, radius: 90 }); G.sfx('pop', { vol: 0.4 }); if (p.jelly && p.jelly.spawn) p.jelly.spawn(); }
          return;
        }
        d.safe = Math.max(0, d.safe - dt); d.cd = Math.max(0, d.cd - dt); d.rcd = Math.max(0, d.rcd - dt);
        d.roll = Math.max(0, d.roll - dt); d.stun = Math.max(0, d.stun - dt);
        const ix = G.frozen ? 0 : p.inp.x, iy = G.frozen ? 0 : p.inp.y;
        let want = null, rate = 3.7;
        if (Math.hypot(ix, iy) > 0.3 && d.stun <= 0) want = Math.atan2(iy, ix);
        else { want = Math.cos(d.a) >= 0 ? 0 : Math.PI; rate = 0.9; }
        // сваливание: без скорости нос падает сам
        if (!d.stall && d.v < 135) { d.stall = true; if (!p.bot) G.popup('Сваливание!', inX(d.x), d.y - 60, '#C56A00'); G.sfx('wobble', { vol: 0.3 }); }
        if (d.stall && d.v > 215) d.stall = false;
        if (d.stall) { want = Math.PI / 2; rate = 2.6; }
        // стол и потолок мягко отворачивают
        const low = d.y + Math.max(0, Math.sin(d.a)) * d.v * 0.34;
        if (low > FLOOR - 30) { want = Math.cos(d.a) >= 0 ? -0.55 : Math.PI + 0.55; rate = 5; d.stall = false; }
        else if (d.y < CEIL + 40 && Math.sin(want) < 0.1) { want = Math.cos(d.a) >= 0 ? 0.18 : Math.PI - 0.18; rate = 4; }
        let diff = norm(want - d.a);
        if (Math.abs(diff) > 2.7) { // разворот назад — петлёй: вверх, а если высоко, то вниз
          const up = d.y > 330 ? -1 : 1;
          diff = Math.abs(diff) * (Math.cos(d.a) >= 0 ? up : -up);
        }
        d.a = norm(d.a + Math.max(-rate * dt, Math.min(rate * dt, diff)));
        d.v += Math.sin(d.a) * 330 * dt + (CRUISE - d.v) * 0.75 * dt;
        d.v = Math.max(100, Math.min(540, d.v));
        let vx = Math.cos(d.a) * d.v, vy = Math.sin(d.a) * d.v + (d.stall ? 90 : 0);
        for (const sx of steam) if (Math.abs(wdx(d.x - sx)) < 85 && d.y > 210) {
          vy -= 175; d.v += (320 - d.v) * 1.4 * dt; d.stall = false;
        }
        for (const f of fans) if (gust(f) && Math.abs(d.y - f.y) < 130) vx += f.d * 180 * (1 - Math.abs(wdx(d.x - f.x)) / 2600);
        d.x = (d.x + vx * dt + W) % W;
        d.y += vy * dt;
        if (d.y < CEIL - 20) d.y = CEIL - 20;
        if (d.y > FLOOR - 26) {
          d.y = FLOOR - 26; d.a = Math.cos(d.a) >= 0 ? -0.7 : Math.PI + 0.7; d.v = Math.max(d.v * 0.85, 240); d.stall = false;
          G.burst('dust', d.x, FLOOR, { n: 7, power: 0.7 }); G.sfx('bump', { vol: 0.35, pitch: 1.3 }); if (p.jelly) p.jelly.squash(0.8);
        }
        for (const b of bulbs) {
          const dx = d.x - b.x, dy = d.y - b.y, dist = Math.hypot(dx, dy), min = 17 + 24 * S;
          if (dist < min && dist > 0.01) {
            d.x = b.x + dx / dist * min; d.y = b.y + dy / dist * min;
            if (d.stun <= 0) {
              d.a = Math.atan2(dy, dx); d.v = 240; d.stun = 0.35; b.sw = 1;
              G.sfx('ding', { vol: 0.35, pitch: G.rand(0.8, 1.4) }); G.sfx('bump', { vol: 0.3 }); if (p.jelly) p.jelly.poke(dx / dist, dy / dist, 0.9); G.buzz(p, 50);
            }
          }
        }
        d.trailT -= dt;
        if (d.trailT <= 0) { d.trailT = 0.045; d.trail.push({ x: d.x - Math.cos(d.a) * 55 * S, y: d.y - Math.sin(d.a) * 55 * S }); if (d.trail.length > 7) d.trail.shift(); }
      }

      function collect(p) {
        const d = p.data;
        if (d.down > 0) return;
        for (let i = picks.length - 1; i >= 0; i--) {
          const q = picks[i], rad = (q.kind === 'big' ? 34 : 20) + 30 * S;
          if (Math.hypot(wdx(q.x - d.x), q.y - d.y) > rad) continue;
          picks.splice(i, 1);
          const v = WORTH[q.kind] * (hot ? 2 : 1);
          G.addScore(p, v, q.x, q.y); d.got++;
          G.sfx(q.kind === 'btn' ? 'coin' : 'ding', { vol: q.kind === 'big' ? 0.7 : 0.3, pitch: q.kind === 'btn' ? G.rand(1.2, 1.5) : 1 });
          if (p.jelly) p.jelly.squash(0.4);
          if (q.kind === 'big') { G.burst('confetti', q.x, q.y, { n: 30, power: 0.8 }); G.buzz(p, 90); d.emote = 'Моя пуговица!'; d.emoteT = 1.2; }
          else G.burst('stars', q.x, q.y, { n: 4, power: 0.4 });
        }
      }

      function animate(dt) {
        for (const p of G.players) {
          const d = p.data;
          if (d.emoteT > 0) d.emoteT -= dt;
          if (p.jelly) p.jelly.update(Math.max(dt, 0.001), { x: 0, y: 0, vx: 0, vy: 0, grounded: true, facing: 1 });
        }
        for (const b of bulbs) if (b.sw > 0) b.sw = Math.max(0, b.sw - dt);
        for (let i = scraps.length - 1; i >= 0; i--) {
          const q = scraps[i];
          q.t += dt; q.vy += 320 * dt; q.vx *= 1 - dt * 1.5; q.vy *= 1 - dt * 1.5; q.x += q.vx * dt; q.y += q.vy * dt; q.a += dt * 6;
          if (q.t > 1.1) scraps.splice(i, 1);
        }
      }

      function say(t, s) { G.status(t); statusT = s || 2; }

      return {
        start() {
          if (G.fx) G.fx.floorY = FLOOR;
          G.players.forEach((p) => {
            p.score = 0;
            Object.assign(p.data, { cd: 0, rcd: 0, kills: 0, got: 0, emoteT: 0, trailT: 0, thinkT: Math.random() * 0.4, aim: 0, tgt: null, _pl: null });
            spawnPlane(p, true);
            G.place(p, 0, 0, { r: R });
          });
          for (let i = 0; i < Math.min(11, 4 + n); i++) addPick();
          say('На взлёт!', 2);
        },

        idle(dt) {
          clockT += dt; demoT -= dt;
          if (demoT <= 0 && G.time === 0) { demoT = 1.2; const p = any(G.players); if (p && p.jelly) p.jelly.squash(0.6); }
          animate(dt);
        },

        update(dt) {
          clockT += dt;
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
          if (!hot && G.left <= HOT) {
            hot = true; say('Пуговичный дождь! Всё ×2', 3);
            G.sfx('fanfare', { vol: 0.5 }); G.shake(8);
            picks.push({ x: 800, y: 260, kind: 'big', age: 0, vx: 90 });
          }
          const sec = Math.ceil(G.left);
          if (sec <= 5 && sec > 0 && sec !== leftTick) { leftTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }

          for (const p of G.players) {
            const d = p.data;
            if (!d.down) {
              if (p.inp.aPressed && d.cd <= 0) fire(p);
              if (p.inp.bPressed && d.rcd <= 0) {
                d.roll = 0.6; d.rcd = 3; d.v = Math.min(540, d.v + 110); d.stall = false;
                G.sfx('whoosh', { vol: 0.55 }); if (p.jelly) p.jelly.squash(0.6);
              }
            }
            fly(p, dt);
            collect(p);
          }
          for (let i = peas.length - 1; i >= 0; i--) {
            const q = peas[i];
            q.t -= dt; q.vy += 220 * dt;
            let gone = q.t <= 0 || q.y > FLOOR || q.y < 70;
            for (let s = 0; s < 2 && !gone; s++) {
              q.x = (q.x + q.vx * dt * 0.5 + W) % W; q.y += q.vy * dt * 0.5;
              for (const p of G.players) {
                const d = p.data;
                if (p === q.by || d.down > 0 || d.safe > 0) continue;
                if (Math.hypot(wdx(q.x - d.x), q.y - (d.y - 8 * S)) < 35 * S) {
                  if (d.roll > 0) { if (!q.miss) { q.miss = true; G.popup('Мимо!', d.x, d.y - 50, '#1E9E8F'); } continue; }
                  shootDown(p, q.by); gone = true; break;
                }
              }
              for (const b of bulbs) if (!gone && Math.hypot(q.x - b.x, q.y - b.y) < 20) { gone = true; b.sw = 1; G.sfx('ding', { vol: 0.2, pitch: 1.6 }); }
            }
            if (gone) peas.splice(i, 1);
          }
          for (let i = picks.length - 1; i >= 0; i--) {
            const q = picks[i];
            q.age += dt; q.x = (q.x + q.vx * dt + W) % W;
            if (q.age > (q.kind === 'big' ? 9 : 14)) picks.splice(i, 1);
          }
          spawnT -= dt; bigT -= dt;
          if (spawnT <= 0) {
            spawnT = hot ? 0.22 : 0.55;
            if (picks.length < Math.min(11, 4 + n) + (hot ? 5 : 0)) addPick();
          }
          if (bigT <= 0) { bigT = 17; addPick('big'); G.sfx('ding', { vol: 0.5, pitch: 0.8 }); say('Большая пуговица: +5!', 1.8); }
          animate(dt);
        },

        timeUp() {
          const top = Math.max(...G.players.map((p) => p.score));
          const tied = G.players.filter((p) => p.score === top);
          if (tied.length > 1) { // ничью решают сбитые
            tied.sort((a, b) => b.data.kills - a.data.kills || b.data.got - a.data.got || Math.random() - 0.5);
            G.addScore(tied[0], 1, tied[0].data.x, tied[0].data.y - 70);
          }
          let lead = null;
          for (const p of G.players) if (!lead || p.score > lead.score) lead = p;
          if (lead) {
            const d = lead.data;
            if (d.down > 0) spawnPlane(lead, false);
            d.emote = 'Ас кухни!'; d.emoteT = 9;
            if (lead.jelly && lead.jelly.celebrate) lead.jelly.celebrate();
            G.burst('confetti', d.x, d.y - 40, { n: 60, power: 1 });
          }
          peas = [];
          G.status(''); G.sfx('whistle', { vol: 0.6 }); G.shake(8);
        },

        bot(p, dt) {
          const d = p.data, L = G.level, inp = p.inp;
          inp.a = false; inp.b = false; inp.x = 0; inp.y = 0;
          if (d.x === undefined || d.down > 0) return;
          d.thinkT -= dt;
          if (d.thinkT <= 0 || (d.tgt && d.tgt.kind && picks.indexOf(d.tgt) < 0)) {
            d.thinkT = 1.3 - L * 0.7 + Math.random() * 0.4;
            let best = null, bs = 0;
            for (const q of picks) {
              const dist = Math.hypot(wdx(q.x - d.x), q.y - d.y), diff = Math.abs(norm(Math.atan2(q.y - d.y, wdx(q.x - d.x)) - d.a));
              let v = WORTH[q.kind] / (dist / 280 + diff * 0.5 + 0.5) * (1 + Math.random() * (1.2 - L));
              for (const o of G.players) if (o !== p && o.bot && o.data.tgt === q) v *= 0.55;
              if (v > bs) { bs = v; best = q; }
            }
            for (const o of G.players) {
              if (o === p || o.data.down > 0 || o.data.safe > 0) continue;
              const dist = Math.hypot(wdx(o.data.x - d.x), o.data.y - d.y), diff = Math.abs(norm(Math.atan2(o.data.y - d.y, wdx(o.data.x - d.x)) - d.a));
              let v = (0.8 + L * 1.6 + (n === 2 ? 1.2 : 0)) / (dist / 280 + diff * 0.6 + 0.5) * (1 + Math.random() * (1.2 - L));
              for (const u of G.players) if (u !== p && u.bot && u.data.tgt === o) v *= 0.6;
              if (v > bs) { bs = v; best = o; }
            }
            d.tgt = best;
            d.err = (Math.random() - 0.5) * (1 - L) * 0.9;
          }
          let a = Math.cos(d.a) >= 0 ? 0 : Math.PI;
          const t = d.tgt;
          if (t) {
            const enemy = !t.kind, e = enemy ? t.data : t;
            let dx = wdx(e.x - d.x), dy = e.y - d.y;
            const dist = Math.hypot(dx, dy);
            if (enemy) { const k = Math.min(0.6, dist / 700) * L; dx += Math.cos(e.a) * e.v * k; dy += Math.sin(e.a) * e.v * k; }
            a = Math.atan2(dy, dx) + d.err;
            // цель совсем рядом и сбоку — отлететь и зайти снова, а не крутиться вокруг
            if (dist < 130 && Math.abs(norm(a - d.a)) > 1.4) a = d.a;
            // вплотную за соперником — не таранить
            if (enemy && dist < 80) a = d.a - 0.8;
          }
          if (d.y > 670 && Math.sin(a) > -0.2) a = Math.cos(a) >= 0 ? -0.5 : Math.PI + 0.5;
          if (d.v < 180 && Math.sin(a) < -0.5) a = Math.cos(a) >= 0 ? 0.1 : Math.PI - 0.1;
          for (const b of bulbs) {
            const px = d.x + Math.cos(d.a) * d.v * 0.4, py = d.y + Math.sin(d.a) * d.v * 0.4;
            if (Math.hypot(px - b.x, py - b.y) < 70 && Math.random() < 0.3 + L) { a = d.a + (norm(Math.atan2(b.y - d.y, b.x - d.x) - d.a) > 0 ? -1.2 : 1.2); break; }
          }
          inp.x = Math.cos(a); inp.y = Math.sin(a);
          // стрелять, когда соперник по курсу
          if (d.cd <= 0) for (const o of G.players) {
            if (o === p || o.data.down > 0 || o.data.safe > 0) continue;
            const dx = wdx(o.data.x - d.x), dy = o.data.y - d.y, dist = Math.hypot(dx, dy);
            if (dist < 300 + L * 180 && Math.abs(norm(Math.atan2(dy, dx) - d.a)) < 0.22 && Math.random() < dt * (1.5 + L * L * 7)) { inp.a = true; break; }
          }
          if (d.rcd <= 0) for (const q of peas) {
            if (q.by === p) continue;
            const dx = wdx(d.x - q.x), dy = d.y - q.y;
            if (Math.hypot(dx, dy) < 190 && dx * q.vx + dy * q.vy > 0 && Math.random() < dt * L * L * 9) { inp.b = true; break; }
          }
        },

        draw(ctx) {
          const k = (window.JELLY && JELLY.pixelScale(ctx)) || 1;
          if (k !== K) build(k);
          ctx.drawImage(bg, 0, 0, 1600, 900);
          ctx.lineCap = 'round';
          // пар
          for (const x of steam) {
            for (let i = 0; i < 9; i++) {
              const u = (clockT * 0.45 + i / 9) % 1, y = FLOOR - 100 - u * 500;
              ctx.globalAlpha = 0.6 * (1 - u) * Math.min(1, u * 6);
              const px = x + Math.sin(u * 9 + i) * 34, rad = 22 + u * 36;
              dot(ctx, px, y, rad, '#FFF'); dot(ctx, px + rad * 0.7, y + 10, rad * 0.6, '#FFF');
            }
            ctx.globalAlpha = 0.8; ctx.strokeStyle = '#FFF'; ctx.lineWidth = 7;
            for (let i = 0; i < 4; i++) {
              const u = (clockT * 0.9 + i / 4) % 1, y = 700 - u * 430, px = x + (i % 2 ? 46 : -46);
              ctx.beginPath(); ctx.moveTo(px - 14, y + 12); ctx.lineTo(px, y - 4); ctx.lineTo(px + 14, y + 12); ctx.stroke();
            }
            ctx.globalAlpha = 1;
          }
          // вентиляторы и ветер
          for (const f of fans) {
            const on = gust(f);
            if (on) {
              ctx.strokeStyle = '#FFF'; ctx.lineWidth = 6; ctx.globalAlpha = 0.85;
              for (let i = 0; i < 12; i++) {
                const u = (clockT * 0.55 + i * 0.137) % 1, x = f.x + f.d * u * 1500, y = f.y - 115 + (i * 71) % 230;
                ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + f.d * 35, y - 9, x + f.d * 75, y); ctx.stroke();
              }
              ctx.globalAlpha = 1;
            }
            ctx.save(); ctx.translate(f.x, f.y);
            ctx.beginPath(); ctx.ellipse(0, 0, 40, 105, 0, 0, TAU); paint(ctx, '#FFF8E7', 6);
            ctx.scale(0.36, 1); ctx.rotate(on ? clockT * 16 : clockT * 0.7);
            for (let i = 0; i < 3; i++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.ellipse(0, -46, 30, 46, 0.3, 0, TAU); paint(ctx, '#57C9B0', 6); }
            dot(ctx, 0, 0, 20, INK);
            ctx.restore();
          }
          // лампочки
          for (const b of bulbs) {
            const x = b.x + Math.sin(b.sw * 20) * b.sw * 8, glow = (Math.floor(clockT * 2 + b.x * 0.02) % 2) ? 0.45 : 0.22;
            ctx.globalAlpha = glow; dot(ctx, x, b.y + 4, 28, b.col); ctx.globalAlpha = 1;
            ctx.fillStyle = INK; ctx.fillRect(x - 8, b.y - 22, 16, 12);
            ctx.beginPath(); ctx.ellipse(x, b.y + 3, 14, 18, 0, 0, TAU); paint(ctx, b.col, 4);
            ell(ctx, x - 5, b.y - 3, 3.5, 6, '#FFF', 0.4);
          }
          // пуговицы и ягоды
          for (const q of picks) {
            const s = q.kind === 'big' ? 76 : q.kind === 'berry' ? 52 : 48, pop = Math.min(1, q.age * 5);
            if ((q.age > (q.kind === 'big' ? 7 : 12)) && Math.floor(clockT * 8) % 2) continue;
            const w = s * pop * (q.kind === 'berry' ? 1 : 0.82 + Math.abs(Math.cos(clockT * 3 + q.x)) * 0.18);
            const y = q.y + Math.sin(clockT * 3 + q.x) * 4;
            ctx.drawImage(sp[q.kind], q.x - w / 2, y - s * pop / 2, w, s * pop);
            if (q.kind === 'big') G.draw.text(ctx, '+' + (hot ? 10 : 5), q.x, y - 46, { size: 24, color: '#C77F0A', outline: 6, outlineColor: '#FFF' });
          }
          // самолётики
          G.players.forEach((p, i) => {
            const d = p.data;
            if (d.x === undefined || !p.jelly) return;
            if (d.down <= 0) for (let j = 0; j < d.trail.length; j++) {
              const q = d.trail[j];
              ctx.globalAlpha = (j + 1) / d.trail.length * 0.8; dot(ctx, q.x, q.y, (2 + j * 0.8) * S, p.color);
            }
            ctx.globalAlpha = 1;
            if (d.down > 0 && d.down < 0.35) return;
            const dir = Math.cos(d.a) >= 0 ? 1 : -1;
            const xs = [d.x]; if (d.x < 90) xs.push(d.x + W); if (d.x > W - 90) xs.push(d.x - W);
            const alpha = d.safe > 0 && d.down <= 0 && Math.floor(clockT * 10) % 2 ? 0.5 : 1;
            for (const x of xs) {
              ctx.save();
              ctx.translate(x, d.y);
              if (d.down > 0) ctx.rotate(d.rot);
              else { ctx.scale(dir, 1); ctx.rotate(Math.atan2(Math.sin(d.a), Math.abs(Math.cos(d.a)))); }
              const roll = d.roll > 0 ? Math.cos((0.6 - d.roll) / 0.6 * TAU) : 1;
              if (d.stall) ctx.rotate(Math.sin(clockT * 26) * 0.09);
              ctx.globalAlpha = alpha;
              ctx.save(); ctx.scale(1, roll);
              ctx.drawImage(sp.back[i], -72 * S, -40 * S, 144 * S, 80 * S);
              ctx.restore();
              ctx.save(); ctx.translate(-6 * S, -13 * S * roll); ctx.rotate(d.roll > 0 ? (0.6 - d.roll) / 0.6 * TAU : 0);
              G.drawJelly(ctx, p, { name: false, alpha });
              ctx.restore();
              ctx.globalAlpha = alpha;
              ctx.scale(1, roll);
              ctx.drawImage(sp.front[i], -72 * S, -40 * S, 144 * S, 80 * S);
              ctx.restore();
              ctx.globalAlpha = 1;
              if (d.roll > 0) { ctx.strokeStyle = '#FFF'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, d.y, 56 * S, clockT * 14, clockT * 14 + 3.6); ctx.stroke(); }
            }
          });
          // горошины
          for (const q of peas) {
            ctx.strokeStyle = q.by.color; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.035, q.y - q.vy * 0.035); ctx.stroke();
            ctx.beginPath(); ctx.arc(q.x, q.y, 8.5, 0, TAU); paint(ctx, '#8EDB4F', 3.5); dot(ctx, q.x - 2.5, q.y - 2.5, 2.2, '#FFF');
          }
          for (const q of scraps) { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.fillStyle = q.col; ctx.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.strokeRect(-q.s / 2, -q.s / 4, q.s, q.s / 2); ctx.restore(); }
          // имена и реплики поверх всего
          for (const p of G.players) {
            const d = p.data;
            if (d.x === undefined || d.down > 0) continue;
            const x = Math.max(55, Math.min(W - 55, d.x)), y = d.y - 58 * S;
            G.draw.text(ctx, p.name, x, Math.max(92, y), { size: 21, font: 'hand', color: INK, outline: 6, outlineColor: p.bot ? '#FFF' : '#FFE9A8' });
            if (d.emoteT > 0) G.draw.text(ctx, d.emote, x, Math.max(116, y - 26), { size: 24, color: '#D7263D', outline: 7, outlineColor: '#FFF' });
            if (!p.bot && d.rcd <= 0) dot(ctx, d.x, d.y + 36 * S, 5, '#FFD23F');
          }
        },

        destroy() { peas = []; picks = []; scraps = []; bg = null; sp = null; },
      };
    },
  });
})();
