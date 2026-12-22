/* Мини-игра «Горячий пельмень»: пельмень на голове пыхтит и лопается — передай его касанием. Побеждает последний. */
ZH.registerGame({
  id: 'dumpling',
  name: 'Горячий пельмень',
  goal: 'Пельмень на голове вот-вот лопнет! Коснись соседа — и он прыгнет к нему. Побеждает последний.',
  controls: 'Джойстик — бег, «Прыжок» (можно дважды), «Толчок» — рывок. Вниз + прыжок — спрыгнуть с полки',
  pad: { layout: 'move', a: 'Прыжок', b: 'Толчок' },
  time: 80,
  elimination: true,
  maps: [
    { id: 'kitchen', name: 'Кухня' },
    { id: 'buffet', name: 'Буфет' },
    { id: 'stove', name: 'У плиты' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK;
    // большая компания — большая кухня: мир в Z раз больше и рисуется уменьшенным (экран не прокручивается)
    const Z = G.roomy || 1, W = Math.round(1600 * Z), FLOOR = Math.round(820 * Z), R = G.JR;
    const RUN = 560, RUN_HOT = 635;
    // расстановки: полки (проходятся снизу), номер мокрой полки, зефирные подушки, чайник
    const MAPS = {
      kitchen: {
        shelves: [[90, 640, 380], [1130, 640, 380], [560, 490, 480], [170, 340, 320], [1110, 340, 320]],
        wet: 2, pads: [[715, 170]], kettle: 1420,
      },
      buffet: {
        shelves: [[0, 650, 310], [1290, 650, 310], [340, 500, 330], [930, 500, 330], [580, 345, 440]],
        wet: 4, pads: [[710, 180]], kettle: 430,
      },
      stove: {
        shelves: [[210, 640, 430], [960, 640, 430], [610, 460, 380], [50, 430, 260], [1290, 430, 260]],
        wet: 0, pads: [[24, 150], [1426, 150]], kettle: 800,
      },
    };
    // этажи для 5–8: [левый край, ширина] в долях ширины, снизу вверх (первые 4 при 5–6, все 5 при 7–8)
    const BIG = {
      kitchen: {
        rows: [[[0.03, 0.27], [0.365, 0.27], [0.70, 0.27]], [[0.17, 0.26], [0.57, 0.26]], [[0.02, 0.25], [0.375, 0.25], [0.73, 0.25]],
          [[0.18, 0.25], [0.57, 0.25]], [[0.03, 0.22], [0.39, 0.22], [0.75, 0.22]]],
        wet: 3, pads: [0.33, 0.67], kettle: 0.88,
      },
      buffet: {
        rows: [[[0, 0.23], [0.27, 0.21], [0.52, 0.21], [0.77, 0.23]], [[0.12, 0.25], [0.63, 0.25]], [[0, 0.22], [0.36, 0.28], [0.78, 0.22]],
          [[0.15, 0.27], [0.58, 0.27]], [[0, 0.21], [0.38, 0.24], [0.79, 0.21]]],
        wet: 8, pads: [0.25, 0.75], kettle: 0.5,
      },
      stove: {
        rows: [[[0.08, 0.34], [0.58, 0.34]], [[0, 0.22], [0.35, 0.30], [0.78, 0.22]], [[0.13, 0.28], [0.59, 0.28]],
          [[0, 0.20], [0.37, 0.26], [0.80, 0.20]], [[0.17, 0.25], [0.58, 0.25]]],
        wet: 0, pads: [0.05, 0.95], kettle: 0.5,
      },
    };
    let M = MAPS[G.map] || MAPS.kitchen;
    if (Z > 1) {
      const B = BIG[G.map] || BIG.kitchen, shelves = [];
      B.rows.slice(0, Z > 1.3 ? 5 : 4).forEach((row, i) => {
        for (const q of row) shelves.push([Math.round(q[0] * W), FLOOR - 170 * (i + 1), Math.round(q[1] * W)]);
      });
      M = { shelves, wet: B.wet, pads: B.pads.map((f) => [Math.round(f * W - 80), 160]), kettle: Math.round(B.kettle * W) };
    }
    const surfaces = [{ x: 0, y: FLOOR, w: W }].concat(M.shelves.map((s) => ({ x: s[0], y: s[1], w: s[2] })));
    const SPOTS = [];          // куда убегать ботам
    for (const s of surfaces) {
      const n = Math.max(2, Math.round(s.w / 220));
      for (let i = 0; i < n; i++) SPOTS.push({ x: s.x + (i + 0.5) * s.w / n, y: s.y - R, s });
    }
    // цвета теста: от сырого до раскалённого
    const HOT = [];
    for (let i = 0; i < 24; i++) {
      const k = i / 23;
      const a = k < 0.5 ? [255, 240, 205] : [255, 176, 112], b = k < 0.5 ? [255, 176, 112] : [229, 40, 62];
      const t = k < 0.5 ? k * 2 : (k - 0.5) * 2;
      HOT.push('rgb(' + a.map((v, j) => Math.round(v + (b[j] - v) * t)).join(',') + ')');
    }

    let wetSolid = null;
    let bombs = [];
    const flyers = [];         // лопнувшие улетают кувырком
    const booms = [];
    const padSquash = M.pads.map(() => 0);
    let spawnDelay = 0.6, clock = 0, started = 0, bg = null, bgScale = 0;

    /* ---------- чайник: тишина → предупреждение → струя ---------- */
    const KET = { x: M.kettle, top: Math.round(FLOOR * 0.3), t: 0 };
    const steamPhase = () => { const t = KET.t % 6; return t < 3.4 ? 0 : t < 4.3 ? 1 : 2; };

    function steamLift(dt) {
      if (steamPhase() !== 2) return;
      for (const p of G.players) {
        const b = p.body;
        if (!b || p.out || Math.abs(b.x - KET.x) > 76 || b.y < KET.top) continue;
        if (b.vy > -900) b.vy = Math.max(-900, b.vy - 7500 * dt);
        b.grounded = false;
        p.data.air = 1;
        const cycle = (KET.t / 6) | 0;   // надпись одна на струю, а не на каждого
        if (KET.said !== cycle) { KET.said = cycle; G.sfx('whoosh', { vol: 0.4, pitch: 0.7 }); G.popup('Пш-ш-ш!', b.x, b.y - 90, '#3C9BD0'); }
      }
    }

    const alive = () => G.players.filter((p) => !p.out);
    const bombOf = (p) => bombs.find((q) => q.holder === p);
    const wanted = (n) => (n < 2 ? (started === 1 ? n : 0) : (started >= 6 && n >= 4 ? 2 : 1));   // один в игре — просто держится до «бабаха»

    function fuse(n) {
      let t = G.rand(8, 14) * (n >= 6 ? 1 : n >= 4 ? 0.92 : n === 3 ? 0.82 : 0.72);
      if (G.time > 55) t = Math.min(t, 6);
      if (G.time > 68) t = Math.min(t, 3);
      return t;
    }

    function giveNew() {
      const free = alive().filter((p) => !bombOf(p));
      if (!free.length) return;
      const p = G.pick(free);
      const d = fuse(alive().length);
      bombs.push({ holder: p, dur: d, t: 0, drop: 0.7, grace: 0, from: null, fromT: 0, beep: 0, hop: 0, hx: 0, hy: 0 });
      G.sfx('plop', { vol: 0.7 });
      G.popup('Лови!', p.body.x, p.body.y - 170, '#D7263D');
      G.buzz(p, 150);
    }

    function pass(q, to) {
      const from = q.holder;
      q.from = from; q.fromT = 0.7; q.grace = 0.25;
      q.hop = 0.18; q.hx = from.body.x; q.hy = from.body.y;
      q.holder = to;
      to.data.react = 0.1 + (1 - G.level) * 0.5;
      from.data.think = 0;
      G.sfx('plop', { vol: 0.7, pitch: 1.3 });
      G.buzz(to, 180); G.buzz(from, 40);
      G.burst('stars', (from.body.x + to.body.x) / 2, (from.body.y + to.body.y) / 2 - 30, { n: 6, power: 0.5 });
      G.popup('Держи!', to.body.x, to.body.y - 165, '#E8622A');
      if (to.jelly) to.jelly.poke(0, 1, 0.7);
    }

    function explode(q) {
      const p = q.holder, b = p.body;
      bombs.splice(bombs.indexOf(q), 1);
      const x = b.x, y = b.y;
      for (const o of G.players) {
        if (o === p || o.out || !o.body) continue;
        const dx = o.body.x - x, dy = o.body.y - y, dist = Math.hypot(dx, dy);
        if (dist > 300) continue;
        const k = 1 - dist / 420;
        const nx = dist > 1 ? dx / dist : (Math.random() < 0.5 ? -1 : 1);
        o.body.vx = nx * 1300 * k;
        o.body.vy = Math.min(o.body.vy, -750 * k - 150);
        o.body.grounded = false;
        o.stun = Math.max(o.stun || 0, 0.3);
        if (o.jelly) o.jelly.poke(nx, -0.4, 0.9);
      }
      G.burst('drops', x, y - R, { color: '#FFF1D0', n: 24, power: 1 });
      G.burst('drops', x, y, { color: p.color, n: 10, power: 0.8 });
      G.burst('dust', x, y - R, { n: 14, power: 1, scale: 2 });
      G.burst('dust', x, y, { n: 8, power: 0.8, scale: 1.4 });
      G.burst('ring', x, y, { radius: 220, flat: 1, color: '#FFFFFF' });
      G.burst('stars', x, y - R, { n: 10, power: 1 });
      G.sfx('splat', { vol: 0.9, pitch: 0.55 }); G.sfx('crack', { vol: 0.7, pitch: 0.6 });
      G.shake(14);
      booms.push({ x: Math.max(150 * Z, Math.min(W - 150 * Z, x)), y: Math.max(230 * Z, y - 40), t: 0 });
      flyers.push({ p, x, y, vx: (x < W / 2 ? -1 : 1) * G.rand(150, 500), vy: -1150, t: 0, spin: x < W / 2 ? -9 : 9 });
      spawnDelay = 1.1;
      G.eliminate(p, { fx: false });
      const rest = alive();
      if (rest.length === 1) {
        const w = rest[0];
        bombs.length = 0;
        if (w.jelly && w.jelly.celebrate) w.jelly.celebrate();
        w.data.win = true;
      }
    }

    function tickDecor(dt) {
      clock += dt;
      for (let i = 0; i < padSquash.length; i++) padSquash[i] = Math.max(0, padSquash[i] - dt * 3);
      for (let i = booms.length - 1; i >= 0; i--) if ((booms[i].t += dt) > 0.9) booms.splice(i, 1);
      for (let i = flyers.length - 1; i >= 0; i--) {
        const f = flyers[i];
        f.t += dt; f.vy += 1800 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.p.jelly) f.p.jelly.update(dt, { x: f.x, y: f.y, vx: f.vx, vy: f.vy, grounded: false, facing: f.vx < 0 ? -1 : 1 });
        if (f.t > 1.5) flyers.splice(i, 1);
      }
    }

    /* ---------- боты ---------- */
    function footing(b) {       // поверхность под телом
      let best = surfaces[0];
      for (const s of surfaces) if (b.x > s.x - 20 && b.x < s.x + s.w + 20 && s.y >= b.y + R - 14 && s.y < best.y) best = s;
      return best;
    }

    function press(p) { p.data.jump = true; }

    // добраться до точки (tx, ty — центр тела)
    function goTo(p, tx, ty) {
      const b = p.body, d = p.data, feet = b.y + R;
      let ax = tx;
      p.inp.y = 0;
      if (ty < b.y - 90) {          // выше: ищем ближайшую ступеньку
        let step = null, best = 1e9;
        for (const s of surfaces) {
          if (s.y > feet - 60 || s.y < feet - 340) continue;
          const cx = Math.max(s.x + 40, Math.min(s.x + s.w - 40, b.x));
          const cost = Math.abs(cx - b.x) + Math.abs(Math.max(s.x, Math.min(s.x + s.w, tx)) - cx) + Math.abs(s.y - R - ty);
          if (cost < best) { best = cost; step = s; }
        }
        if (step) {
          ax = Math.max(step.x + 50, Math.min(step.x + step.w - 50, tx));
          if (Math.abs(ax - b.x) < 170) {
            if (b.grounded) press(p);
            else if (b.vy > -200 && feet > step.y - 10 && d.air > 0) press(p);
          }
        }
      } else if (ty > b.y + 90 && b.grounded && b.ground && b.ground.kind === 'oneway') {
        const s = b.ground;
        if (tx > s.x - 40 && tx < s.x + s.w + 40) { p.inp.y = 1; press(p); }
      }
      const dx = ax - b.x;
      p.inp.x = Math.abs(dx) < 16 ? 0 : Math.sign(dx);
    }

    function chase(p, q, dt) {
      const b = p.body, d = p.data;
      d.think -= dt;
      let t = d.target;
      if (d.think <= 0 || !t || t.out || !t.body || bombOf(t) || (t === q.from && q.fromT > 0)) {
        let best = 1e9; t = null;
        for (const o of G.players) {
          if (o === p || o.out || !o.body || bombOf(o) || (o === q.from && q.fromT > 0)) continue;
          const c = Math.abs(o.body.x - b.x) + Math.abs(o.body.y - b.y) * 1.6 + (o === d.target ? -80 : 0);
          if (c < best) { best = c; t = o; }
        }
        d.target = t;
        d.think = 0.25 + (1 - G.level) * 0.7;
      }
      if (!t) { goTo(p, W / 2, FLOOR - R); return; }
      const lead = 0.22 * G.level;
      goTo(p, t.body.x + t.body.vx * lead, t.body.y);
      const dx = t.body.x - b.x, dy = t.body.y - b.y;
      if (Math.abs(dy) < 70 && Math.abs(dx) > 100 && Math.abs(dx) < 280 && d.cool <= 0) {
        d.cool = 0.4 + (1 - G.level);
        if (Math.random() < 0.25 + G.level * 0.6) { p.inp.x = Math.sign(dx); p.inp.y = 0; p.inp.b = true; }
      }
      if (dy < -60 && Math.abs(dx) < 190 && d.air > 0 && (b.grounded || b.vy > -150)) press(p);
    }

    function flee(p, dt) {
      const b = p.body, d = p.data;
      let h = null, near = 1e9;
      for (const q of bombs) {
        const o = q.holder;
        if (!o.body) continue;
        const c = Math.hypot(o.body.x - b.x, (o.body.y - b.y) * 1.2);
        if (c < near) { near = c; h = o; }
      }
      if (!h) {                 // пока тихо — гуляем порознь
        d.think -= dt;
        if (d.think <= 0 || !d.spot) { d.think = G.rand(0.8, 2); d.spot = G.pick(SPOTS); }
        goTo(p, d.spot.x, d.spot.y);
        return;
      }
      d.think -= dt;
      if (d.think <= 0 || !d.spot) {
        d.think = 0.3 + (1 - G.level) * 0.9 + Math.random() * 0.2;
        let best = -1e9;
        for (const s of SPOTS) {
          let v = Math.min(900, Math.hypot(s.x - h.body.x, (s.y - h.body.y) * 1.4))
            - Math.hypot(s.x - b.x, s.y - b.y) * 0.35 + Math.random() * (80 + (1 - G.level) * 500);
          if (s.x < 170 || s.x > W - 170) v -= 170;
          if ((h.body.x - b.x) * (s.x - b.x) > 0 && Math.abs(s.x - b.x) > Math.abs(h.body.x - b.x)) v -= 260;   // путь мимо горячего
          for (const o of G.players) if (o !== p && !o.out && o.body && Math.abs(o.body.x - s.x) < 130 && Math.abs(o.body.y - s.y) < 90) v -= 120;
          if (v > best) { best = v; d.spot = s; }
        }
      }
      if (near < 190 + G.level * 90) {
        let dir = Math.sign(b.x - h.body.x) || 1;
        const cornered = (dir < 0 && b.x < 230) || (dir > 0 && b.x > W - 230);
        if (cornered) {         // в углу — перепрыгнуть через горячего
          dir = -dir;
          if (d.air > 0 && (b.grounded || b.vy > -150)) press(p);
        } else if (h.body.y > b.y - 60 && d.cool <= 0) {
          d.cool = 0.45;
          if (Math.random() < 0.25 + G.level * 0.6) press(p);
        }
        p.inp.x = dir; p.inp.y = 0;
        if (cornered && near < 170 && Math.random() < dt * 5 * G.level) { p.inp.b = true; }
      } else goTo(p, d.spot.x, d.spot.y);
    }

    /* ---------- рисование ---------- */
    function paintBg(c) {
      c.lineWidth = 3; c.strokeStyle = INK;   // стену с посудой рисует страница
      // полки
      M.shelves.forEach((s, i) => {
        const x = s[0], y = s[1], w = s[2];
        for (const bx of [x + 36, x + w - 36]) {
          c.beginPath(); c.moveTo(bx - 14, y + 24); c.lineTo(bx + 14, y + 24); c.lineTo(bx, y + 58); c.closePath();
          c.fillStyle = '#A96E3F'; c.fill(); c.stroke();
        }
        D.slab(c, x, y, w, 28, i === M.wet ? '#B9E4F2' : '#E2B07A', 10);
        if (i === M.wet) {
          c.fillStyle = '#6EC6EA';
          for (let k = 0; k < Math.floor(w / 70); k++) {
            const dx = x + 40 + k * 70;
            c.beginPath(); c.ellipse(dx, y + 3, 26, 6, 0, 0, Math.PI * 2); c.fill(); c.lineWidth = 2; c.stroke();
            c.beginPath(); c.moveTo(dx - 6, y + 28); c.quadraticCurveTo(dx - 10, y + 44, dx, y + 46); c.quadraticCurveTo(dx + 10, y + 44, dx + 6, y + 28); c.fill(); c.stroke();
            c.fillStyle = '#FFFFFF'; c.fillRect(dx - 14, y, 10, 4); c.fillStyle = '#6EC6EA';
          }
          c.lineWidth = 3;
        }
      });
      // чайник
      const x = KET.x, y = FLOOR;
      c.lineWidth = 16; c.strokeStyle = INK; c.beginPath(); c.arc(x, y - 74, 46, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      c.lineWidth = 4;
      c.fillStyle = '#4D6BFE';
      c.beginPath(); c.moveTo(x + 40, y - 40); c.lineTo(x + 92, y - 84); c.lineTo(x + 102, y - 68); c.lineTo(x + 54, y - 18); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(x - 62, y); c.quadraticCurveTo(x - 70, y - 84, x, y - 88); c.quadraticCurveTo(x + 70, y - 84, x + 62, y); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#FFFFFF';
      for (const q of [[-30, -48], [8, -30], [26, -62], [-14, -14]]) { c.beginPath(); c.arc(x + q[0], y + q[1], 8, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#FFE14D'; c.beginPath(); c.arc(x, y - 92, 13, 0, Math.PI * 2); c.fill(); c.stroke();
    }

    function drawBg(ctx) {
      if (typeof document === 'undefined' || !document.createElement) { paintBg(ctx); return; }
      const m = ctx.getTransform ? ctx.getTransform() : null;
      const k = Math.max(0.35, Math.min(2, (m && m.a) || 1));   // масштаб уже с учётом отъезда камеры
      if (!bg || Math.abs(k - bgScale) > 0.05) {
        bg = bg || document.createElement('canvas');
        bgScale = k;
        bg.width = Math.ceil(W * k); bg.height = Math.ceil(900 * Z * k);
        const c = bg.getContext('2d');
        c.setTransform(k, 0, 0, k, 0, 0);
        paintBg(c);
      }
      ctx.drawImage(bg, 0, 0, W, 900 * Z);
    }

    function puff(ctx, x, y, r) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    function drawSteam(ctx) {
      const ph = steamPhase();
      if (!ph) return;
      const t = KET.t % 6;
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      const h = FLOOR - 100 - KET.top;
      const n = ph === 2 ? 12 : 4;
      const fade = ph === 2 ? Math.min(1, (6 - t) * 2) : 1;
      for (let i = 0; i < n; i++) {
        const k = (clock * (ph === 2 ? 1.3 : 0.9) + i / n) % 1;
        const rise = ph === 2 ? k * h : k * 70;
        ctx.globalAlpha = (1 - k) * 0.7 * fade;
        puff(ctx, KET.x + Math.sin(i * 2.3 + clock * 5) * (8 + k * 40), FLOOR - 100 - rise, ph === 2 ? 18 + k * 26 : 8 + k * 10);
      }
      ctx.globalAlpha = 1;
    }

    function drawPads(ctx) {
      M.pads.forEach((pd, i) => {
        const s = padSquash[i], h = 34 * (1 - s * 0.55), x = pd[0] - s * 8, w = pd[1] + s * 16;
        D.rr(ctx, x, FLOOR - h, w, h, 16); ctx.fillStyle = '#FFD1E3'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x + 14, FLOOR - h + 6, w - 28, 8, 4); ctx.fill();
      });
    }

    function dumpling(ctx, x, y, k, i) {
      const amp = k * k * 7;
      const pulse = 1 + Math.sin(clock * (6 + k * 22) + i) * (0.03 + k * 0.1);
      ctx.save();
      ctx.translate(x + Math.sin(clock * 61 + i) * amp, y + Math.cos(clock * 47 + i) * amp * 0.6);
      ctx.scale(pulse, 2 - pulse);
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
      ctx.fillStyle = HOT[Math.min(23, (k * 23) | 0)];
      ctx.beginPath();
      ctx.moveTo(-42, 8);
      ctx.quadraticCurveTo(-40, -18, -22, -22);
      ctx.quadraticCurveTo(-12, -36, 0, -28);
      ctx.quadraticCurveTo(12, -36, 22, -22);
      ctx.quadraticCurveTo(40, -18, 42, 8);
      ctx.quadraticCurveTo(0, 28, -42, 8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-18, -20); ctx.lineTo(-13, -10); ctx.moveTo(0, -27); ctx.lineTo(0, -15); ctx.moveTo(18, -20); ctx.lineTo(13, -10); ctx.stroke();
      // сердитая мордочка
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-12, -1, 4, 0, Math.PI * 2); ctx.arc(12, -1, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-19, -10); ctx.lineTo(-7, -5); ctx.moveTo(19, -10); ctx.lineTo(7, -5); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 9, 5 + k * 4, 2 + k * 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // пар: чем горячее, тем гуще
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      const n = 2 + ((k * 4) | 0);
      for (let j = 0; j < n; j++) {
        const u = (clock * (0.9 + k * 1.8) + j / n + i * 0.3) % 1;
        ctx.globalAlpha = (1 - u) * 0.85;
        puff(ctx, x + (j % 2 ? 1 : -1) * (30 + u * 26), y - 14 - u * 46, 5 + u * 9);
      }
      ctx.globalAlpha = 1;
    }

    function drawBoom(ctx, b) {
      const k = Math.min(1, b.t / 0.18), s = (0.3 + 0.7 * G.ease(k)) * (1 + b.t * 0.15);
      ctx.save();
      ctx.globalAlpha = b.t > 0.6 ? Math.max(0, (0.9 - b.t) / 0.3) : 1;
      ctx.translate(b.x, b.y); ctx.scale(s * Z, s * Z); ctx.rotate(-0.06);
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2, r = i % 2 ? 100 : 160 + (i % 6 ? 0 : 24);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.68);
      }
      ctx.closePath();
      ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
      D.text(ctx, 'Бабах!', 0, 4, { size: 54, color: '#D7263D', outline: 12 });
      ctx.restore();
    }

    return {
      start() {
        if (Z > 1) {      // частицы и надписи партия рисует в координатах экрана — переводим из мира
          const burst = G.burst, popup = G.popup;
          G.burst = (kind, x, y, o) => burst(kind, x / Z, y / Z, Object.assign({}, o, { scale: ((o && o.scale) || 1) / Z, radius: ((o && o.radius) || 70) / Z }));
          G.popup = (text, x, y, color) => popup(text, x / Z, y / Z, color);
        }
        const w = G.world({ width: W, height: FLOOR, floorY: FLOOR });
        if (G.fx) G.fx.floorY = FLOOR / Z;
        w.addSolid({ x: -100, y: -60, w: W + 200, h: 40 });      // потолок: не улетать за экран
        M.shelves.forEach((s, i) => {
          const q = w.addSolid({ x: s[0], y: s[1], w: s[2], h: 24, kind: 'oneway' });
          if (i === M.wet) wetSolid = q;
        });
        M.pads.forEach((pd, i) => w.addSolid({ x: pd[0], y: FLOOR - 30, w: pd[1], h: 30, kind: 'bouncy', bounce: 1450, tag: 'pad' + i }));
        w.on('bounce', (body, solid) => {
          const i = +String(solid.tag).slice(3);
          if (i >= 0) padSquash[i] = 1;
          if (body.tag) body.tag.data.air = 1;
        });
        if (G.fx) G.fx.surfaces = surfaces.slice(1).map((q) => ({ x: q.x / Z, y: q.y / Z, w: q.w / Z }));
        const n = G.players.length;
        started = n;
        const order = G.shuffle(G.players);
        order.forEach((p, i) => {
          G.spawn(p, 130 + (i + 0.5) * ((W - 260) / n), (180 + (i % 2) * 90) * Z, { pushSpeed: 1000, pushCooldown: 0.9 });
          Object.assign(p.data, { air: 1, think: 0, cool: 0, react: 0, hold: 0, jump: false });
        });
      },

      idle(dt) { KET.t = 0; G.step(dt); tickDecor(dt); },

      update(dt) {
        KET.t += dt;
        for (const p of G.players) {
          const b = p.body, d = p.data;
          if (p.out || !b) continue;
          const wet = b.grounded && b.ground === wetSolid;
          const hot = !!bombOf(p);
          p.ctrl.runSpeed = (hot ? RUN_HOT : RUN) + (wet ? 60 : 0);
          p.ctrl.accel = wet ? 1500 : 4400;
          p.ctrl.brake = wet ? 450 : 5200;
          if (b.grounded) { d.air = 1; }
          else if (p.inp.aPressed && d.air > 0 && p.ctrl._coy <= 0 && !(p.stun > 0)) {
            d.air = 0;
            b.vy = -980; p.ctrl._jumping = true; p.ctrl._buf = 0;
            G.sfx('boing', { vol: 0.3, pitch: 1.35 });
            G.burst('dust', b.x, b.y + R, { n: 4, power: 0.3 });
          }
        }
        steamLift(dt);
        G.step(dt);
        tickDecor(dt);

        const live = alive();
        if (bombs.length < wanted(live.length)) {
          spawnDelay -= dt;
          if (spawnDelay <= 0) { giveNew(); spawnDelay = bombs.length < wanted(live.length) ? 0.5 : 0; }
        }
        for (const q of bombs.slice()) {
          if (!bombs.includes(q)) continue;
          const p = q.holder;
          if (p.out || !p.body) { bombs.splice(bombs.indexOf(q), 1); continue; }
          q.hop = Math.max(0, q.hop - dt);
          if (q.fromT > 0) q.fromT -= dt;
          if (q.grace > 0) q.grace -= dt;
          if (q.drop > 0) { q.drop -= dt; continue; }   // ещё падает на голову
          q.t += dt;
          const k = q.t / q.dur;
          q.beep -= dt;
          if (q.beep <= 0) {
            q.beep = Math.max(0.3, 1.7 - 1.5 * k);
            G.sfx('whistle', { vol: 0.1 + k * 0.22, pitch: 0.65 + k * 0.6 });
          }
          if (q.t >= q.dur) { explode(q); if (alive().length < 2) break; continue; }
          if (q.grace > 0) continue;
          let to = null, best = R * 2 + 8;
          for (const o of G.players) {
            if (o === p || o.out || !o.body || bombOf(o) || (o === q.from && q.fromT > 0)) continue;
            const dist = Math.hypot(o.body.x - p.body.x, o.body.y - p.body.y);
            if (dist < best) { best = dist; to = o; }
          }
          if (to) pass(q, to);
        }
      },

      timeUp() {
        // страховка: уцелевшие без пельменя выше тех, кто с ним, дальше — кто дольше держался
        const rest = alive(), free = rest.filter((p) => !bombOf(p)), hot = rest.filter((p) => bombOf(p));
        const gone = G.players.filter((p) => p.out).sort((a, b) => b.outAt - a.outAt);
        bombs.length = 0;
        G.finish([free, hot].concat(gone.map((p) => [p])));
      },

      bot(p, dt) {
        const b = p.body, d = p.data;
        if (!b) return;
        d.cool -= dt;
        p.inp.b = false; d.jump = false;
        const q = bombOf(p);
        if (p.stun > 0) return;
        if (q && q.drop <= 0) {
          if (d.react > 0) { d.react -= dt; p.inp.x *= 0.5; }
          else chase(p, q, dt);
        } else flee(p, dt);
        p.inp.x *= Math.min(1, 0.7 + 0.32 * G.level);   // слабые бегают не в полную силу
        // кнопка прыжка: держим для высоты, перед вторым прыжком отпускаем
        if (d.hold > 0) d.hold -= dt;
        if (d.jump && d.hold <= 0.06) {
          if (p.inp.a) { p.inp.a = false; d.hold = 0; }
          else { p.inp.a = true; d.hold = 0.3; }
        } else if (d.hold <= 0) p.inp.a = false;
      },

      draw(ctx) {
        ctx.save();
        ctx.scale(1 / Z, 1 / Z);
        // стол-столешница
        ctx.fillStyle = '#C98B55'; ctx.fillRect(-600, FLOOR, W + 1200, 600);
        ctx.fillStyle = '#E2B07A'; ctx.fillRect(-600, FLOOR, W + 1200, 22);
        ctx.fillStyle = INK; ctx.fillRect(-600, FLOOR - 3, W + 1200, 5); ctx.fillRect(-600, FLOOR + 22, W + 1200, 3);
        drawBg(ctx);
        drawPads(ctx);
        drawSteam(ctx);
        // круг под горячим, чтобы его было видно в толпе
        for (const q of bombs) {
          const b = q.holder.body;
          if (!b) continue;
          ctx.beginPath(); ctx.ellipse(q.holder.jelly.x, q.holder.jelly.y + R - 2, 66 + Math.sin(clock * 9) * 5, 16, 0, 0, Math.PI * 2);
          ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke();
          ctx.lineWidth = 6; ctx.strokeStyle = '#FF7F32'; ctx.stroke();
        }
        for (const p of G.players) {
          if (p.out || !p.jelly) continue;
          const hot = !!bombOf(p);
          G.drawJelly(ctx, p, { name: hot ? false : null, emote: p.data.win ? 'Ура!' : null });
        }
        bombs.forEach((q, i) => {
          const j = q.holder.jelly;
          if (!j) return;
          let x = j.x, y = j.y - R - 30;
          if (q.drop > 0) { const u = Math.max(0, q.drop / 0.7); y -= u * u * 420; }
          if (q.hop > 0) {
            const u = q.hop / 0.18;
            x += (q.hx - x) * u; y += (q.hy - R - 30 - y) * u - Math.sin(u * Math.PI) * 60;
          }
          dumpling(ctx, x, y, Math.min(1, q.t / q.dur), i);
          D.text(ctx, q.holder.name, x, y - 52, { size: 26 * Z, font: 'hand', color: '#FFE14D', outline: 7 * Z });
        });
        for (const f of flyers) {
          if (!f.p.jelly) continue;
          ctx.save();
          ctx.translate(f.x, f.y); ctx.rotate(f.t * f.spin); ctx.translate(-f.x, -f.y);
          G.drawJelly(ctx, f.p, { name: false, alpha: Math.max(0, Math.min(1, (1.5 - f.t) * 2)) });
          ctx.restore();
        }
        for (const b of booms) drawBoom(ctx, b);
        ctx.restore();
      },
    };
  },
});
