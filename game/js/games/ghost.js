/* Мини-игра «Призрак кладовой»: вид сверху, тёмная кладовая.
   Один — невидимый призрак (его выдают подмигивания, мука и вибрация), остальные светят фонариками.
   Подержал призрака в луче — поймал и сам стал призраком. */
ZH.registerGame({
  id: 'ghost',
  name: 'Призрак кладовой',
  goal: 'Призрак, крадь печенье и пугай! Остальные — поймайте его лучом фонарика. Поймал — сам стал призраком.',
  controls: 'Джойстик — ходить и светить. «А»: призраку — «Бу!», с фонариком — яркая вспышка. Себя ищи по вибрации, подмигиванию и следам муки.',
  pad: { layout: 'run', a: 'Бу! / Вспышка', about: 'Джойстик — ходить, фонарик светит туда, куда идёшь. «А» — пугнуть или вспыхнуть.' },
  time: 80,
  showScores: true,
  maps: [
    { id: 'pantry', name: 'Кладовая' },
    { id: 'bulb', name: 'Мигающая лампочка' },
    { id: 'kefir', name: 'Разлитый кефир' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const MAP = G.map || 'pantry';
    const X0 = 24, Y0 = 92, X1 = 1576, Y1 = 826;
    const R = 30, DK = 0.25;
    const duel = G.players.length <= 2;
    const HOLD = duel ? 0.75 : 0.9;                       // сколько держать в луче
    const CAP = duel ? 13 : 17;                           // смена призрака по времени
    const RANGE = duel ? 390 : G.players.length > 5 ? 285 : 330;
    const HALF = 0.47;

    const LAYOUT = {
      pantry: [[230, 228, 250, 58], [620, 196, 58, 216], [930, 228, 290, 58], [1376, 204, 58, 200], [258, 470, 58, 206],
        [500, 572, 290, 58], [1012, 516, 58, 214], [1190, 590, 236, 58], [776, 386, 158, 72]],
      bulb: [[196, 290, 290, 58], [196, 566, 290, 58], [1116, 290, 290, 58], [1116, 566, 290, 58],
        [620, 188, 58, 214], [924, 516, 58, 214], [736, 420, 130, 84]],
      kefir: [[296, 216, 58, 224], [250, 582, 260, 58], [640, 288, 320, 58], [640, 592, 320, 58], [1246, 216, 58, 224], [1090, 582, 260, 58]],
    };
    const PUDDLES = MAP === 'kefir' ? [[520, 450, 112], [1100, 400, 124], [800, 170, 80], [810, 478, 96], [130, 430, 82], [1470, 560, 90]] : [];
    const shelves = LAYOUT[MAP] || LAYOUT.pantry;

    let ghost = null;
    let meter = 0, grace = 0, roleT = 0, booCd = 0, winkT = 2, wink = 0, reveal = 0, didSomething = false;
    let clue = { x: 800, y: 450, t: -9 };
    let prints = [], cookies = [], cookieT = 0, booFx = null, banner = null, statusT = 0;
    let bulbT = 4, bulb = 0, stepLast = null, late = false, clock = 0;
    let bg = null, bgK = 0;
    const dark = document.createElement('canvas'); dark.width = 1600 * DK; dark.height = 900 * DK;
    const dg = dark.getContext('2d');
    // пятна света: градиент один раз вокруг нуля, дальше только сдвигаем
    function glow(r, core) {
      const gr = dg.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(core, 'rgba(0,0,0,0.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      return gr;
    }
    const beamGlow = glow(RANGE * 1.12, 0.62), flashGlow = glow(RANGE * 1.35 * 1.12, 0.62), haloGlow = glow(92, 0.3), cookieGlow = glow(56, 0.3);
    function say(text, t) { G.status(text); statusT = t || 2.2; }

    /* ---------- геометрия ---------- */
    function hitsShelf(x, y, r) {
      for (const s of shelves) {
        const cx = Math.max(s[0], Math.min(x, s[0] + s[2])), cy = Math.max(s[1], Math.min(y, s[1] + s[3]));
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) < r * r) return true;
      }
      return false;
    }
    function collide(d) {
      for (const s of shelves) {
        const cx = Math.max(s[0], Math.min(d.x, s[0] + s[2])), cy = Math.max(s[1], Math.min(d.y, s[1] + s[3]));
        let nx = d.x - cx, ny = d.y - cy;
        const q = nx * nx + ny * ny;
        if (q >= R * R) continue;
        if (q > 0.01) { const l = Math.sqrt(q); d.x = cx + nx / l * R; d.y = cy + ny / l * R; }
        else {
          const l = d.x - s[0], r = s[0] + s[2] - d.x, t = d.y - s[1], b = s[1] + s[3] - d.y, m = Math.min(l, r, t, b);
          if (m === l) d.x = s[0] - R; else if (m === r) d.x = s[0] + s[2] + R; else if (m === t) d.y = s[1] - R; else d.y = s[1] + s[3] + R;
        }
      }
      d.x = G.clamp(d.x, X0 + R, X1 - R); d.y = G.clamp(d.y, Y0 + R, Y1 - R);
    }
    function ray(x, y, dx, dy, max) {
      let best = max;
      if (dx > 0) best = Math.min(best, (X1 - x) / dx); else if (dx < 0) best = Math.min(best, (X0 - x) / dx);
      if (dy > 0) best = Math.min(best, (Y1 - y) / dy); else if (dy < 0) best = Math.min(best, (Y0 - y) / dy);
      const ix = 1 / (dx || 1e-6), iy = 1 / (dy || 1e-6);
      for (const s of shelves) {
        let a = (s[0] - x) * ix, b = (s[0] + s[2] - x) * ix, c = (s[1] - y) * iy, e = (s[1] + s[3] - y) * iy;
        if (a > b) { const t = a; a = b; b = t; }
        if (c > e) { const t = c; c = e; e = t; }
        const lo = a > c ? a : c, hi = b < e ? b : e;
        if (hi >= lo && lo > 0 && lo < best) best = lo;
      }
      return best;
    }
    function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; }
    function coneOf(h) {
      const fl = h.flash > 0;
      return { r: RANGE * (fl ? 1.35 : 1), h: HALF * (fl ? 1.6 : 1) };
    }
    function sees(h, x, y) {
      const c = coneOf(h), dx = x - h.x, dy = y - h.y, l = Math.hypot(dx, dy);
      if (l > c.r + 14) return false;
      if (l < 62) return true;
      if (Math.abs(angDiff(Math.atan2(dy, dx), h.a)) > c.h + 18 / l) return false;
      return ray(h.x, h.y, dx / l, dy / l, l) >= l - 2;
    }
    const RAYS = 20;
    function castCone(h) {
      const c = coneOf(h);
      if (!h.poly) h.poly = new Float32Array((RAYS + 1) * 2);
      for (let i = 0; i <= RAYS; i++) {
        const a = h.a - c.h + 2 * c.h * i / RAYS, dx = Math.cos(a), dy = Math.sin(a);
        const l = ray(h.x, h.y, dx, dy, c.r), e = l < c.r ? l + 14 : l;
        h.poly[i * 2] = h.x + dx * e; h.poly[i * 2 + 1] = h.y + dy * e;
      }
    }

    /* ---------- поиск пути для ботов ---------- */
    const GS = 52, GW = Math.ceil((X1 - X0) / GS), GH = Math.ceil((Y1 - Y0) / GS);
    const blocked = new Uint8Array(GW * GH), queue = new Int16Array(GW * GH);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) blocked[j * GW + i] = hitsShelf(X0 + (i + 0.5) * GS, Y0 + (j + 0.5) * GS, R - 4) ? 1 : 0;
    const cell = (x, y) => G.clamp(((y - Y0) / GS) | 0, 0, GH - 1) * GW + G.clamp(((x - X0) / GS) | 0, 0, GW - 1);
    function freeLine(x, y, tx, ty) {
      const dx = tx - x, dy = ty - y, l = Math.hypot(dx, dy);
      for (let s = 26; s < l; s += 26) if (hitsShelf(x + dx * s / l, y + dy * s / l, R - 3)) return false;
      return true;
    }
    function steer(d, tx, ty, out) {
      if (!freeLine(d.x, d.y, tx, ty)) {
        const goal = cell(tx, ty);
        if (d.goal !== goal) {
          d.goal = goal;
          const f = d.field || (d.field = new Int16Array(GW * GH));
          f.fill(-1); f[goal] = 0; queue[0] = goal;
          for (let h = 0, n = 1; h < n; h++) {
            const c = queue[h], i = c % GW, j = (c / GW) | 0;
            if (i > 0 && f[c - 1] < 0 && !blocked[c - 1]) { f[c - 1] = f[c] + 1; queue[n++] = c - 1; }
            if (i < GW - 1 && f[c + 1] < 0 && !blocked[c + 1]) { f[c + 1] = f[c] + 1; queue[n++] = c + 1; }
            if (j > 0 && f[c - GW] < 0 && !blocked[c - GW]) { f[c - GW] = f[c] + 1; queue[n++] = c - GW; }
            if (j < GH - 1 && f[c + GW] < 0 && !blocked[c + GW]) { f[c + GW] = f[c] + 1; queue[n++] = c + GW; }
          }
        }
        const me = cell(d.x, d.y), i = me % GW, j = (me / GW) | 0;
        let best = me, bv = d.field[me] < 0 ? 1e9 : d.field[me];
        const look = (c) => { const v = d.field[c]; if (v >= 0 && v < bv) { bv = v; best = c; } };
        if (i > 0) look(me - 1); if (i < GW - 1) look(me + 1); if (j > 0) look(me - GW); if (j < GH - 1) look(me + GW);
        if (best !== me) { tx = X0 + (best % GW + 0.5) * GS; ty = Y0 + (((best / GW) | 0) + 0.5) * GS; }
      }
      const dx = tx - d.x, dy = ty - d.y, l = Math.hypot(dx, dy) || 1;
      out.x = dx / l; out.y = dy / l;
      return l;
    }
    function freePoint(far) {
      let x = 800, y = 450;
      for (let t = 0; t < 30; t++) {
        x = G.rand(X0 + 60, X1 - 60); y = G.rand(Y0 + 60, Y1 - 60);
        if (hitsShelf(x, y, 44)) continue;
        if (far && Math.hypot(x - far.x, y - far.y) < 280) continue;
        if (cookies.some((c) => Math.hypot(c.x - x, c.y - y) < 170)) continue;
        return { x, y };
      }
      return { x, y };
    }

    /* ---------- роли ---------- */
    function setGhost(p, why) {
      const old = ghost;
      ghost = p;
      const d = p.data;
      d.turns++; meter = 0; roleT = 0; grace = 1.7; reveal = 1.7; booCd = 0.8; winkT = 2.4; wink = 0; didSomething = false;
      for (const q of G.players) { q.data.flash = 0; q.data.goal = -1; q.data.tgt = null; q.data.hold = 0; }
      prints.length = 0; stepLast = { x: d.x, y: d.y };
      clue = { x: d.x, y: d.y, t: -9 };
      if (old && old !== p) { old.data.stun = 1.0; old.data.flashCd = 1; }
      banner = { p, t: 0, why };
      say('Призрак — ' + p.name + '!', 2.4);
      G.buzz(p, 350);
      G.sfx('wobble', { vol: 0.6, pitch: 0.7 });
      G.burst('ring', d.x, d.y, { color: '#D9C8FF', radius: 140 });
    }
    function nextGhost() {
      let best = null, bs = 1e9;
      for (const p of G.players) {
        if (p === ghost) continue;
        const s = p.data.turns * 100 + p.score + Math.random() * 3;
        if (s < bs) { bs = s; best = p; }
      }
      return best;
    }
    function score(p, n, x, y) { G.addScore(p, late ? n * 2 : n, x, y - 40); }

    function doCatch() {
      let who = null, bs = 0;
      for (const p of G.players) if (p !== ghost && p.data.hold > bs) { bs = p.data.hold; who = p; }
      if (!who) return;
      const g = ghost.data;
      who.data.catches++;
      score(who, 4, g.x, g.y);
      G.popup('Поймал луч!', g.x, g.y - 80, '#C47A00');
      G.burst('confetti', g.x, g.y, { n: 26, power: 0.7 });
      G.burst('stars', g.x, g.y, { n: 10, power: 0.9 });
      G.sfx('goal', { vol: 0.6 }); G.shake(9);
      g.emote = 'Попался!'; g.emoteT = 1.2;
      setGhost(who, 'catch');
    }
    function boo() {
      const g = ghost.data;
      booCd = 2.6; reveal = Math.max(reveal, 0.7);
      booFx = { x: g.x, y: g.y, t: 0 };
      clue = { x: g.x, y: g.y, t: clock };
      let n = 0;
      for (const p of G.players) {
        const d = p.data;
        if (p === ghost || d.stun > 0 || d.scaredCd > 0 || Math.hypot(d.x - g.x, d.y - g.y) > 108) continue;
        d.stun = 1.4; d.scaredCd = 4; d.emote = G.pick(['Ой!', 'Мама!', 'А-а-а!', 'Ик!']); d.emoteT = 1.3;
        const l = Math.hypot(d.x - g.x, d.y - g.y) || 1;
        d.vx = (d.x - g.x) / l * 520; d.vy = (d.y - g.y) / l * 520;
        if (p.jelly) p.jelly.squash(0.8);
        G.buzz(p, 260);
        n++;
      }
      if (n) { score(ghost, 2 * n, g.x, g.y); didSomething = true; G.shake(8); G.sfx('splat', { vol: 0.7, pitch: 0.7 }); }
      G.sfx('wobble', { vol: 0.8, pitch: 1.5 });
    }

    /* ---------- ход ---------- */
    function move(p, dt) {
      const d = p.data, isG = p === ghost;
      let ix = 0, iy = 0;
      if (!G.frozen && !(d.stun > 0)) { ix = p.inp.x; iy = p.inp.y; }
      const l = Math.hypot(ix, iy);
      if (l > 1) { ix /= l; iy /= l; }
      let slip = false;
      for (const u of PUDDLES) if ((d.x - u[0]) ** 2 + (d.y - u[1]) ** 2 < u[2] * u[2]) slip = true;
      const sp = isG ? 318 : 268;
      const k = Math.min(1, dt * (slip ? (l > 0.2 ? 2.2 : 0.7) : 11));
      d.vx += (ix * sp * (slip ? 1.2 : 1) - d.vx) * k; d.vy += (iy * sp * (slip ? 1.2 : 1) - d.vy) * k;
      d.x += d.vx * dt; d.y += d.vy * dt;
      collide(d);
      if (l > 0.22) d.a += G.clamp(angDiff(Math.atan2(iy, ix), d.a), -9 * dt, 9 * dt);
      d.slip = slip;
    }
    function separate() {
      const P = G.players;
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        if (P[i] === ghost || P[j] === ghost) continue;
        const a = P[i].data, b = P[j].data, dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy, m = R * 1.7;
        if (q >= m * m || q < 0.01) continue;
        const l = Math.sqrt(q), push = (m - l) / 2 / l;
        a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
      }
    }
    function animate(dt) {
      for (const p of G.players) {
        const d = p.data;
        if (d.emoteT > 0) d.emoteT -= dt;
        G.place(p, d.x, d.y, { r: R, dt: Math.max(dt, 1 / 120), facing: Math.cos(d.a) < 0 ? -1 : 1 });
        castCone(d);
      }
    }

    /* ---------- боты ---------- */
    const dir = { x: 0, y: 0 };
    function ghostBot(p, dt) {
      const d = p.data, L = G.level, inp = p.inp;
      let danger = 1e9, near = null, nd = 1e9;
      for (const q of G.players) {
        if (q === p) continue;
        const h = q.data, dist = Math.hypot(h.x - d.x, h.y - d.y);
        if (dist < nd) { nd = dist; near = q; }
        if (h.stun > 0) continue;
        const looking = Math.abs(angDiff(Math.atan2(d.y - h.y, d.x - h.x), h.a)) < 0.9;
        const eff = dist * (looking ? 0.75 : 1.5);
        if (eff < danger) danger = eff;
      }
      d.think -= dt;
      const scared = meter > 0.04 || danger < 120 + 110 * L;
      if (d.think <= 0 || !d.tgt || Math.hypot(d.tgt.x - d.x, d.tgt.y - d.y) < 30) {
        d.think = scared ? 0.25 + 0.4 * (1 - L) : 0.8 + 0.8 * (1 - L);
        let best = null, bs = -1e9;
        const list = cookies.concat([freePoint(), freePoint(), freePoint()]);
        for (const c of list) {
          let min = 700;
          for (const q of G.players) if (q !== p) min = Math.min(min, Math.hypot(q.data.x - c.x, q.data.y - c.y));
          const s = (c.cookie ? 260 : 0) + min * (scared ? 1.6 : 0.4 + 0.5 * L) - Math.hypot(c.x - d.x, c.y - d.y) * (scared ? 0.1 : 0.55) + Math.random() * 200 * (1 - L);
          if (s > bs) { bs = s; best = c; }
        }
        d.tgt = best;
      }
      steer(d, d.tgt.x, d.tgt.y, dir);
      let ix = dir.x, iy = dir.y;
      if (near && nd < 170 && (meter > 0 || booCd > 0)) { ix += (d.x - near.data.x) / nd * L * 1.4; iy += (d.y - near.data.y) / nd * L * 1.4; }
      const l = Math.hypot(ix, iy) || 1, k = 0.8 + 0.2 * L;
      inp.x = ix / l * k; inp.y = iy / l * k;
      // «Бу!»: подкрался — пугай
      if (booCd <= 0 && near && nd < 98 && near.data.stun <= 0 && near.data.scaredCd <= 0 && grace <= 0.4 && Math.random() < dt * (1.2 + 6 * L)) inp.a = true;
      else inp.a = false;
    }
    function hunterBot(p, dt) {
      const d = p.data, L = G.level, inp = p.inp;
      d.think -= dt;
      // бот знает только то, что видно всем: следы, подмигивания, шум и луч
      const fresh = clock - clue.t < 3.5 && grace <= 0;
      if (d.think <= 0 || !d.tgt) {
        d.think = 0.3 + 0.7 * (1 - L) + Math.random() * 0.2;
        if (fresh) {
          const e = 50 + 130 * (1 - L);
          d.tgt = { x: G.clamp(clue.x + G.rand(-e, e), X0 + 40, X1 - 40), y: G.clamp(clue.y + G.rand(-e, e), Y0 + 40, Y1 - 40), clue: true };
        } else if (!d.tgt || d.tgt.clue || Math.hypot(d.tgt.x - d.x, d.tgt.y - d.y) < 90) {
          d.tgt = cookies.length && Math.random() < 0.6 ? G.pick(cookies) : freePoint(d);
        }
      }
      const dist = steer(d, d.tgt.x, d.tgt.y, dir);
      let a = Math.atan2(dir.y, dir.x), mag = 0.78 + 0.22 * L;
      if (d.tgt.clue && dist < 210) { a += Math.sin(clock * (3 + L * 2) + d.seed) * 0.9; mag = dist < 110 ? 0.28 : 0.55; }
      inp.x = Math.cos(a) * mag; inp.y = Math.sin(a) * mag;
      inp.a = d.flashCd <= 0 && d.tgt.clue && dist < RANGE * 1.2 && (meter > 0.15 || Math.random() < dt * (0.3 + L));
      inp.b = false;
    }

    /* ---------- рисование ---------- */
    function paintBg(k) {
      bgK = k;
      bg = bg || document.createElement('canvas');
      bg.width = Math.round(1600 * k); bg.height = Math.round(900 * k);
      const g = bg.getContext('2d');
      g.setTransform(k, 0, 0, k, 0, 0);
      const box = (x, y, w, h, r, fill, lw) => { D.rr(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); if (lw !== 0) { g.lineWidth = lw || 4; g.strokeStyle = INK; g.stroke(); } };
      box(X0 - 14, Y0 - 14, X1 - X0 + 28, Y1 - Y0 + 28, 22, '#7A4E38', 5);
      g.save(); D.rr(g, X0, Y0, X1 - X0, Y1 - Y0, 12); g.clip();
      // половицы
      for (let j = 0, y = Y0; y < Y1; y += 62, j++) {
        g.fillStyle = j % 2 ? '#C98F5E' : '#D49C69'; g.fillRect(X0, y, X1 - X0, 62);
        g.fillStyle = 'rgba(43,26,61,0.28)'; g.fillRect(X0, y, X1 - X0, 3);
        for (let x = X0 + (j * 137) % 260; x < X1; x += 260) g.fillRect(x, y, 3, 62);
      }
      // лужи кефира
      for (const u of PUDDLES) {
        g.beginPath();
        for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU, r = u[2] * (1 + 0.09 * Math.sin(a * 3 + u[0]) + 0.05 * Math.sin(a * 5)); const x = u[0] + Math.cos(a) * r, y = u[1] + Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        g.fillStyle = '#F4F1E4'; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(u[0] - u[2] * 0.3, u[1] - u[2] * 0.35, u[2] * 0.3, u[2] * 0.14, -0.4, 0, TAU); g.fill();
      }
      // половик и мешки по углам
      box(640, 700, 320, 90, 14, '#B8476B', 4); g.fillStyle = '#FFD9A0';
      for (let x = 662; x < 940; x += 40) g.fillRect(x, 712, 14, 66);
      const sack = (x, y, s) => {
        g.fillStyle = 'rgba(43,26,61,0.35)'; g.beginPath(); g.ellipse(x + 8, y + 30 * s, 46 * s, 20 * s, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(x - 36 * s, y + 34 * s); g.quadraticCurveTo(x - 52 * s, y - 14 * s, x - 14 * s, y - 28 * s); g.lineTo(x - 24 * s, y - 48 * s); g.lineTo(x + 24 * s, y - 48 * s); g.lineTo(x + 14 * s, y - 28 * s); g.quadraticCurveTo(x + 52 * s, y - 14 * s, x + 36 * s, y + 34 * s); g.closePath();
        g.fillStyle = '#E9CF9B'; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
        g.fillStyle = '#9B5A3C'; g.fillRect(x - 17 * s, y - 33 * s, 34 * s, 8 * s);
        D.text(g, 'МУКА', x, y + 6 * s, { size: 17 * s, font: 'hand' });
      };
      sack(78, 150, 1); sack(1522, 778, 1); sack(96, 770, 0.8);
      g.restore();
      // полки: тень, доска, банки
      const JAR = ['#FF4F79', '#FFC21A', '#8EDB4F', '#FF8A2B', '#B67BE8', '#4DC3FF'];
      shelves.forEach((s, n) => {
        const [x, y, w, h] = s;
        box(x + 10, y + 12, w, h, 10, 'rgba(43,26,61,0.4)', 0);
        box(x, y, w, h, 10, '#9B5A3C', 5);
        box(x + 7, y + 7, w - 14, h - 14, 6, '#B9754D', 0);
        const long = w >= h, len = long ? w : h, cnt = Math.max(2, Math.floor((len - 16) / 46));
        for (let i = 0; i < cnt; i++) {
          const t = (i + 0.5) / cnt, cx = long ? x + 8 + (w - 16) * t : x + w / 2, cy = long ? y + h / 2 : y + 8 + (h - 16) * t;
          const col = JAR[(n * 5 + i) % JAR.length];
          if ((n + i) % 4 === 3) { box(cx - 17, cy - 17, 34, 34, 6, '#F2E2BC', 3); g.fillStyle = col; g.fillRect(cx - 17, cy - 5, 34, 10); continue; }
          g.beginPath(); g.arc(cx, cy, 19, 0, TAU); g.fillStyle = col; g.fill(); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
          g.beginPath(); g.arc(cx, cy, 11, 0, TAU); g.fillStyle = (n + i) % 2 ? '#FFF1D6' : '#E8E8F2'; g.fill(); g.lineWidth = 2.5; g.stroke();
          g.fillStyle = '#FFF'; g.beginPath(); g.arc(cx - 11, cy - 10, 3.5, 0, TAU); g.fill();
        }
      });
    }

    function drawCookie(ctx, c) {
      const k = G.ease((clock - c.born) / 0.35), y = c.y + Math.sin(clock * 3 + c.x) * 3;
      ctx.fillStyle = 'rgba(43,26,61,0.3)'; ctx.beginPath(); ctx.ellipse(c.x + 5, c.y + 18, 22 * k, 9 * k, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(c.x, y, 22 * k, 0, TAU); ctx.fillStyle = '#E8A34E'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = '#5B2E22'; ctx.beginPath();
      ctx.arc(c.x - 8, y - 6, 4.5 * k, 0, TAU); ctx.arc(c.x + 7, y - 2, 4 * k, 0, TAU); ctx.arc(c.x - 2, y + 9, 4 * k, 0, TAU); ctx.fill();
      if (c.eat > 0) { ctx.beginPath(); ctx.arc(c.x, y, 30, -Math.PI / 2, -Math.PI / 2 + TAU * c.eat / 0.45); ctx.lineWidth = 6; ctx.strokeStyle = '#FFF8E7'; ctx.stroke(); }
    }
    function drawGhost(ctx, x, y, color, alpha, scared) {
      const bob = Math.sin(clock * 5) * 4;
      ctx.save(); ctx.translate(x, y + bob - 6); ctx.globalAlpha = alpha;
      if (scared) ctx.translate(Math.sin(clock * 47) * 4, 0);
      ctx.beginPath();
      ctx.moveTo(-34, 34);
      ctx.bezierCurveTo(-40, -22, -28, -46, 0, -46); ctx.bezierCurveTo(28, -46, 40, -22, 34, 34);
      for (let i = 0; i < 4; i++) { const a = 34 - i * 17, w = Math.sin(clock * 8 + i * 1.7) * 3; ctx.quadraticCurveTo(a - 8.5, 46 + w - (i % 2) * 20, a - 17, 34); }
      ctx.closePath();
      ctx.fillStyle = '#F4EEFF'; ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = color; ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath();
      ctx.ellipse(-12, -15, 6, scared ? 11 : 8, 0, 0, TAU); ctx.ellipse(12, -15, 6, scared ? 11 : 8, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 8, 8, scared ? 12 : 7, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function drawDark(ctx, amount) {
      dg.setTransform(1, 0, 0, 1, 0, 0);
      dg.globalCompositeOperation = 'source-over';
      dg.clearRect(0, 0, dark.width, dark.height);
      dg.fillStyle = 'rgba(42,24,72,' + amount + ')';
      dg.fillRect((X0 - 2) * DK, (Y0 - 2) * DK, (X1 - X0 + 4) * DK, (Y1 - Y0 + 4) * DK);
      dg.globalCompositeOperation = 'destination-out';
      dg.setTransform(DK, 0, 0, DK, 0, 0);
      const spot = (x, y, r, gr) => { dg.setTransform(DK, 0, 0, DK, x * DK, y * DK); dg.fillStyle = gr; dg.fillRect(-r, -r, r * 2, r * 2); };
      for (const p of G.players) {
        if (p === ghost) continue;
        const d = p.data;
        spot(d.x, d.y, 92, haloGlow);
        if (d.stun > 0 || !d.poly) continue;
        if (d.idleT >= 4) continue;
        dg.setTransform(DK, 0, 0, DK, d.x * DK, d.y * DK);
        dg.fillStyle = d.flash > 0 ? flashGlow : beamGlow;
        dg.beginPath(); dg.moveTo(0, 0);
        for (let i = 0; i <= RAYS; i++) dg.lineTo(d.poly[i * 2] - d.x, d.poly[i * 2 + 1] - d.y);
        dg.closePath(); dg.fill();
      }
      dg.globalAlpha = 0.7;
      for (const c of cookies) spot(c.x, c.y, 56, cookieGlow);
      dg.globalAlpha = 1;
      ctx.drawImage(dark, 0, 0, 1600, 900);
    }

    return {
      start() {
        if (G.fx) G.fx.floorY = 2000;
        const n = G.players.length;
        G.players.forEach((p, i) => {
          const a = i / n * TAU - Math.PI / 2;
          const d = p.data;
          d.x = 800 + Math.cos(a) * 600; d.y = 460 + Math.sin(a) * 280; d.vx = 0; d.vy = 0;
          collide(d);
          d.a = a + Math.PI; d.stun = 0; d.idleT = 0; d.flash = 0; d.flashCd = 1; d.scaredCd = 0; d.turns = 0; d.catches = 0; d.lit = 0; d.hold = 0; d.think = 0; d.seed = i * 1.9; d.goal = -1; d.tgt = null; d.near = 0;
          G.place(p, d.x, d.y, { r: R });
          castCone(d);
        });
        const want = duel ? 3 : 3 + Math.floor(n / 3);
        for (let i = 0; i < want; i++) { const q = freePoint(); cookies.push({ x: q.x, y: q.y, born: -1, eat: 0, cookie: true }); }
        setGhost(G.pick(G.players), 'start');
      },

      idle(dt) { clock += dt; animate(dt); },

      update(dt) {
        clock += dt;
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        if (!late && G.left <= 15) { late = true; say('Полночь! Все очки ×2', 2.6); G.sfx('whistle', { vol: 0.5 }); }
        const g = ghost.data;
        for (const p of G.players) {
          const d = p.data;
          p.inp.bPressed = false;
          if (d.stun > 0) d.stun -= dt;
          if (d.scaredCd > 0) d.scaredCd -= dt;
          if (d.flash > 0) d.flash -= dt;
          if (d.flashCd > 0) d.flashCd -= dt;
          if (p !== ghost && p.inp.aPressed && d.flashCd <= 0 && !(d.stun > 0)) {
            d.flash = 0.7; d.flashCd = 5;
            G.sfx('blip', { vol: 0.5, pitch: 1.8 });
          }
          d.idleT = p.bot || p.offline || Math.hypot(p.inp.x, p.inp.y) > 0.2 || p.inp.a ? 0 : d.idleT + dt;
          move(p, dt);
        }
        separate();
        animate(dt);
        grace -= dt; reveal -= dt; booCd -= dt;
        roleT += dt;
        if (ghost.inp.aPressed && booCd <= 0) boo();

        // следы муки
        if (Math.hypot(g.x - stepLast.x, g.y - stepLast.y) > 64) {
          const a = Math.atan2(g.y - stepLast.y, g.x - stepLast.x);
          stepLast.x = g.x; stepLast.y = g.y;
          g.foot = -(g.foot || 1);
          prints.push({ x: g.x - Math.sin(a) * 13 * g.foot, y: g.y + Math.cos(a) * 13 * g.foot + 14, a, t: clock, life: g.slip ? 6 : 3 });
          if (prints.length > 50) prints.shift();
          if (grace <= 0 && clock - clue.t > 0.5) clue = { x: g.x, y: g.y, t: clock };
        }
        while (prints.length && clock - prints[0].t > prints[0].life) prints.shift();
        // подмигивание
        winkT -= dt; wink -= dt;
        if (winkT <= 0) {
          winkT = late ? 3.8 : 3.2; wink = 0.45;
          if (grace <= 0) clue = { x: g.x, y: g.y, t: clock };
          G.buzz(ghost, 60);
          G.sfx('pop', { vol: 0.3, pitch: 0.6 });
        }
        // лампочка
        if (MAP === 'bulb') {
          bulbT -= dt; bulb -= dt;
          if (bulbT <= 0) { bulbT = late ? 6.5 : 9; bulb = 1.6; G.sfx('tick', { vol: 0.8, pitch: 0.7 }); say('Лампочка мигает!', 1.6); }
          if (bulb > 0 && bulb < 0.8) { reveal = Math.max(reveal, 0.05); clue = { x: g.x, y: g.y, t: clock }; }
        }

        // лучи
        let lit = 0;
        for (const p of G.players) {
          if (p === ghost) continue;
          const d = p.data;
          if (d.stun <= 0 && d.idleT < 4 && sees(d, g.x, g.y)) {
            lit++;
            if (grace <= 0) { d.hold += dt * (d.flash > 0 ? 1.6 : 1); d.lit += dt; }
          } else if (meter <= 0) d.hold = 0;
          // дрожь в ладони: призрак рядом
          const dist = Math.hypot(d.x - g.x, d.y - g.y);
          d.near -= dt;
          if (dist < 250 && d.near <= 0 && grace <= 0) { d.near = 0.3 + dist / 320; G.buzz(p, 35); }
        }
        if (lit && grace <= 0) {
          const boost = G.players.some((p) => p !== ghost && p.data.flash > 0 && sees(p.data, g.x, g.y)) ? 1.6 : 1;
          if (meter <= 0) { G.sfx('crack', { vol: 0.35, pitch: 1.6 }); G.buzz(ghost, 70); }
          meter += dt / HOLD * boost * Math.min(1.6, 1 + 0.25 * (lit - 1));
          clue = { x: g.x, y: g.y, t: clock };
          if (meter >= 1) doCatch();
        } else meter = Math.max(0, meter - dt * 0.7);

        // печенье
        for (let i = cookies.length - 1; i >= 0; i--) {
          const c = cookies[i], gd = ghost.data;
          if (Math.hypot(gd.x - c.x, gd.y - c.y) < 48) c.eat += dt; else c.eat = Math.max(0, c.eat - dt);
          if (c.eat >= 0.45) {
            cookies.splice(i, 1); cookieT = 2.5; didSomething = true;
            score(ghost, 1, c.x, c.y);
            clue = { x: c.x, y: c.y, t: clock };
            G.burst('drops', c.x, c.y, { n: 10, power: 0.5, color: '#E8A34E' });
            G.burst('ring', c.x, c.y, { color: '#FFE9A8', radius: 66 });
            G.sfx('crack', { vol: 0.8 }); G.popup('Хрум!', c.x, c.y - 70, '#9B5A3C');
          }
        }
        const want = duel ? 3 : 3 + Math.floor(G.players.length / 3);
        if (cookies.length < want) {
          cookieT -= dt;
          if (cookieT <= 0) { cookieT = 2.5; const q = freePoint(ghost.data); cookies.push({ x: q.x, y: q.y, born: clock, eat: 0, cookie: true }); }
        }
        // слишком долго не поймали — смена
        if (roleT > CAP && meter <= 0 && G.players.length > 1 && G.left > 4) {
          const gd = ghost.data;
          if (didSomething) { score(ghost, 2, gd.x, gd.y); G.popup('Неуловимо!', gd.x, gd.y - 80, '#7B4FD0'); }
          const nx = nextGhost();
          if (nx) setGhost(nx, 'time');
        }
        if (booFx) { booFx.t += dt; if (booFx.t > 0.8) booFx = null; }
        if (banner) { banner.t += dt; if (banner.t > 1.7) banner = null; }
      },

      timeUp() {
        const order = G.players.slice().sort((a, b) => b.score - a.score || b.data.catches - a.data.catches || b.data.lit - a.data.lit);
        const w = order[0];
        if (w && w.jelly) { w.jelly.celebrate(); G.burst('confetti', w.data.x, w.data.y - 30, { n: 40, power: 0.8 }); }
        G.sfx('whistle', { vol: 0.6 });
        const none = order.every((p) => !p.score && !p.data.lit);
        G.finish(none ? null : order);
      },

      bot(p, dt) {
        if (p === ghost) ghostBot(p, dt); else hunterBot(p, dt);
      },

      draw(ctx) {
        const k = JELLY.pixelScale(ctx) || 1;
        if (!bg || Math.abs(k - bgK) > 0.02) paintBg(k);
        ctx.drawImage(bg, 0, 0, 1600, 900);
        for (const c of cookies) drawCookie(ctx, c);

        const flashOn = MAP === 'bulb' && bulb > 0 && (bulb < 0.8 || ((bulb * 12) | 0) % 2 === 0);
        // тёплый свет лучей на полу
        ctx.fillStyle = 'rgba(255,214,110,0.2)';
        for (const p of G.players) {
          const d = p.data;
          if (p === ghost || d.stun > 0 || d.idleT >= 4 || !d.poly) continue;
          ctx.fillStyle = d.flash > 0 ? 'rgba(255,244,190,0.36)' : 'rgba(255,214,110,0.2)';
          ctx.beginPath(); ctx.moveTo(d.x, d.y);
          for (let i = 0; i <= RAYS; i++) ctx.lineTo(d.poly[i * 2], d.poly[i * 2 + 1]);
          ctx.closePath(); ctx.fill();
        }
        // охотники с фонариками
        const list = G.players.filter((p) => p !== ghost && p.jelly).sort((a, b) => a.data.y - b.data.y);
        for (const p of list) {
          const d = p.data;
          ctx.fillStyle = 'rgba(43,26,61,0.35)'; ctx.beginPath(); ctx.ellipse(d.x + 4, d.y + R - 2, R, 10, 0, 0, TAU); ctx.fill();
          G.drawJelly(ctx, p, { name: false });
          ctx.save(); ctx.translate(d.x + Math.cos(d.a) * 30, d.y + 8 + Math.sin(d.a) * 20); ctx.rotate(d.a);
          ctx.fillStyle = '#4D6BFE'; ctx.lineWidth = 3; ctx.strokeStyle = INK;
          ctx.fillRect(-12, -6, 18, 12); ctx.strokeRect(-12, -6, 18, 12);
          ctx.fillStyle = d.stun > 0 || d.idleT >= 4 ? '#8A809A' : '#FFE14D';
          ctx.beginPath(); ctx.moveTo(6, -7); ctx.lineTo(16, -11); ctx.lineTo(16, 11); ctx.lineTo(6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
        }

        drawDark(ctx, flashOn ? 0.12 : 0.8);

        // очертания полок видны всегда
        ctx.strokeStyle = 'rgba(196,172,255,0.42)'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (const s of shelves) ctx.rect(s[0], s[1], s[2], s[3]);
        ctx.stroke();

        // следы муки
        ctx.fillStyle = '#FFF6E6';
        for (const q of prints) {
          const left = 1 - (clock - q.t) / q.life;
          if (left <= 0) continue;
          ctx.globalAlpha = Math.min(0.85, left * 1.2);
          ctx.beginPath(); ctx.ellipse(q.x, q.y, 11, 7, q.a, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(q.x + Math.cos(q.a) * 15, q.y + Math.sin(q.a) * 15, 4, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;

        // призрак: виден только в луче, при «Бу!», смене ролей и подмигивании
        if (ghost) {
          const g = ghost.data;
          let a = 0;
          if (meter > 0.01) a = 0.55 + 0.45 * meter;
          if (reveal > 0) a = Math.max(a, Math.min(0.95, reveal * 2));
          if (wink > 0) a = Math.max(a, 0.5 * Math.sin(Math.PI * wink / 0.45));
          if (G.frozen && G.left <= 0) a = 1;
          if (a > 0.02) drawGhost(ctx, g.x, g.y, ghost.color, a, meter > 0.01);
          if (meter > 0.01) {
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.arc(g.x, g.y - 6, 58, 0, TAU); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
            ctx.beginPath(); ctx.arc(g.x, g.y - 6, 58, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, meter)); ctx.lineWidth = 6; ctx.strokeStyle = '#FFE14D'; ctx.stroke();
            ctx.lineCap = 'butt';
          }
        }

        // имена охотников
        for (const p of list) {
          const d = p.data;
          D.text(ctx, p.name, d.x, d.y - R - 26, { size: 22, font: 'hand', color: '#FFF8E7', outline: 6, outlineColor: INK });
          if (d.idleT >= 4) D.text(ctx, 'Фонарик уснул', d.x, d.y + R + 24, { size: 20, font: 'hand', color: '#D9C8FF', outline: 5, outlineColor: INK });
          if (d.emoteT > 0) D.text(ctx, d.emote, d.x, d.y - R - 52, { size: 30, color: '#FFE14D', outline: 8, outlineColor: INK });
        }

        if (booFx) {
          const t = booFx.t / 0.8;
          ctx.globalAlpha = 1 - t * t;
          ctx.beginPath(); ctx.arc(booFx.x, booFx.y, 40 + 80 * G.ease(t * 2), 0, TAU); ctx.lineWidth = 7; ctx.strokeStyle = '#F4EEFF'; ctx.stroke();
          D.text(ctx, 'БУ!', booFx.x, booFx.y - 80 - t * 30, { size: 56, color: '#FFFFFF', outline: 11, outlineColor: INK });
          ctx.globalAlpha = 1;
        }

        if (MAP === 'bulb') {
          ctx.beginPath(); ctx.moveTo(1500, 90); ctx.lineTo(1500, 122); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
          ctx.beginPath(); ctx.arc(1500, 140, 20, 0, TAU); ctx.fillStyle = flashOn ? '#FFF27A' : '#8C7FA8'; ctx.fill(); ctx.stroke();
        }

        // кто сейчас призрак
        if (ghost) {
          D.panel(ctx, 1210, 16, 366, 58, { r: 14, fill: '#F4EEFF', lw: 4 });
          D.portrait(ctx, ghost.look, 1244, 47, 42, clock);
          D.text(ctx, 'Призрак: ' + ghost.name, 1274, 46, { size: 25, font: 'hand', align: 'left' });
          if (!G.frozen) {
            const left = G.clamp(1 - roleT / CAP, 0, 1);
            ctx.fillStyle = '#B9A4EA'; ctx.fillRect(1222, 66, 342 * left, 4);
          }
        }
        if (banner && !G.frozen) {
          const g = banner.p.data, t = banner.t;
          const y = g.y - 132 - Math.sin(Math.min(1, t * 3) * Math.PI) * 18;
          ctx.globalAlpha = t > 1.3 ? Math.max(0, (1.7 - t) / 0.4) : 1;
          D.text(ctx, banner.p.name + ', ты призрак!', G.clamp(g.x, 210, 1390), Math.max(150, y), { size: 34, color: '#E8DCFF', outline: 9, outlineColor: INK });
          ctx.globalAlpha = 1;
        }
      },

      destroy() { bg = null; dark.width = dark.height = 1; prints = []; cookies = []; },
    };
  },
});
