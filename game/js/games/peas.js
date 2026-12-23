/* Мини-игра «Горох-отбивайка»: круглый стол, вид сверху. У каждого своя сторона с миской супа за спиной,
   желейка бегает вдоль борта с крышкой от кастрюли и отбивает горох. Пропустил — из миски минус, последнему отбившему плюс. */
ZH.registerGame({
  id: 'peas',
  name: 'Горох-отбивайка',
  goal: 'Не пускай горох в свою миску супа! Отбил и соперник пропустил — тебе очко, ему минус. Золотая горошина даёт +3.',
  controls: 'Джойстик — вдоль своего борта · А — резкий отбив с подкруткой · Б — широкая крышка на секунду',
  pad: { layout: 'move', a: 'Отбей!', b: 'Шире!', about: 'Веди джойстик туда, куда должна бежать желейка. «Отбей!» жми в момент касания.' },
  time: 80,
  maps: [
    { id: 'table', name: 'Кухонный стол' },
    { id: 'salt', name: 'Солонка посередине' },
    { id: 'fan', name: 'Вентилятор' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const MAP = G.map || 'table';
    const n = G.players.length;
    const SIDES = Math.max(2, n);
    const BIG = SIDES > 4;
    const JR = BIG ? 28 : 34;
    const LID_H = BIG ? 70 : 82;                 // где «лицо» крышки (отступ от борта внутрь)
    const JELLY_H = BIG ? 30 : 38;
    const SPEED = 540;
    const TYPES = {
      pea: { r: 13, k: 1, loss: 1, gain: 1 },
      corn: { r: 14, k: 1.42, loss: 1, gain: 1 },
      meat: { r: 23, k: 0.74, loss: 2, gain: 1 },
      gold: { r: 16, k: 1.12, loss: 1, gain: 3 },
    };
    const CX = 800, CY = 500;

    /* ---------- стол ---------- */
    const verts = [];
    if (SIDES === 2) {
      verts.push([1420, 815], [180, 815], [180, 185], [1420, 185]);       // низ, лево, верх, право
    } else {
      const raw = [];
      for (let k = 0; k < SIDES; k++) { const a = Math.PI / 2 - Math.PI / SIDES + TAU * k / SIDES; raw.push([Math.cos(a), Math.sin(a)]); }
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const v of raw) { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); }
      const sy = 660 / (y1 - y0), sx = Math.min(1300 / (x1 - x0), sy * 1.45);
      for (const v of raw) verts.push([CX + (v[0] - (x0 + x1) / 2) * sx, 170 + (v[1] - y0) * sy]);
    }
    let mx = 0, my = 0;
    for (const v of verts) { mx += v[0] / verts.length; my += v[1] / verts.length; }
    const sides = verts.map((a, i) => {
      const b = verts[(i + 1) % verts.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const tx = (b[0] - a[0]) / len, ty = (b[1] - a[1]) / len;
      const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
      let nx = -ty, ny = tx;
      if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
      return { i, mx: cx, my: cy, tx, ty, nx, ny, len, owner: null };
    });
    // кому какая сторона
    if (SIDES === 2) { if (G.players[0]) { sides[1].owner = G.players[0]; } if (G.players[1]) sides[3].owner = G.players[1]; }
    else G.players.forEach((p, i) => { sides[i].owner = p; });
    let minLen = 1e9;
    for (const s of sides) if (s.owner) minLen = Math.min(minLen, s.len);
    const HM = Math.min(SIDES === 2 ? 230 : 210, minLen / 2 - 34);       // половина «устья» миски — одинаковая у всех
    const LID = Math.min(BIG ? 50 : 62, HM * 0.55);
    const WIDE = Math.min(BIG ? 90 : 112, HM - 4);

    /* ---------- состояние ---------- */
    let balls = [];
    let serveT = 1.2, serveBag = [], splashes = [], saltA = 0, predT = 0, lastSec = 99;
    let fanA = 0, fanNext = 6, fanOn = 0, hot = false, final = null, idSeq = 0;

    function setPos(p) {
      const d = p.data, s = d.side;
      d.x = s.mx + s.tx * d.s + s.nx * JELLY_H;
      d.y = s.my + s.ty * d.s + s.ny * JELLY_H;
    }

    function baseSpeed() { return 330 + 170 * Math.min(1, G.time / 70) + (G.left <= 15 ? 55 : 0); }
    function ballTarget() {
      return Math.min(9, 1 + Math.floor(SIDES / 2.5) + Math.floor(G.time / 24) + (G.left <= 15 ? 2 : 0));
    }

    function newType() {
      if (G.time < 10) return 'pea';
      const r = Math.random();
      if (r < (G.left <= 15 ? 0.14 : 0.07) && !balls.some((b) => b.type === 'gold')) return 'gold';
      if (r < 0.3) return 'corn';
      if (r < 0.42) return 'meat';
      return 'pea';
    }

    function serve() {
      if (!serveBag.length) serveBag = G.shuffle(sides.filter((s) => s.owner).slice());
      const s = serveBag.pop();
      const tx = s.mx + s.tx * G.rand(-HM * 0.7, HM * 0.7), ty = s.my + s.ty * G.rand(-HM * 0.7, HM * 0.7);
      const x = CX + G.rand(-40, 40), y = (verts.length ? my : CY) + G.rand(-30, 30) + (MAP === 'salt' ? (s.my > my ? 80 : -80) : 0);
      const l = Math.hypot(tx - x, ty - y) || 1;
      const type = newType();
      balls.push({ id: ++idSeq, type, r: TYPES[type].r, x, y, dx: (tx - x) / l, dy: (ty - y) / l, sp: 0, boost: 1, spin: 0, wait: 0.85, hit: null, quiet: 0, hitN: 0, rot: 0 });
      G.sfx('plop', { vol: 0.35, pitch: type === 'meat' ? 0.7 : type === 'gold' ? 1.5 : 1.15 });
      if (type === 'gold') { G.status('Золотая горошина: +3!'); predT = 0; }
    }

    let statusT = 0;
    function say(t, s) { G.status(t); statusT = s || 2; }

    /* ---------- физика горошин ---------- */
    function lidFace(p) { const d = p.data; return LID_H + (d.swing > 0 ? Math.sin(Math.min(1, (0.22 - d.swing) / 0.22) * Math.PI) * 24 : 0); }

    function lidHit(b, side, p) {
      const d = p.data, T = TYPES[b.type];
      const u = (b.x - side.mx) * side.tx + (b.y - side.my) * side.ty;
      let vn = -(b.dx * side.nx + b.dy * side.ny);         // наружу от борта
      let vt = b.dx * side.tx + b.dy * side.ty;
      vn = Math.abs(vn);
      vt += d.vs / SPEED * 0.45 + (u - d.s) / d.half * 0.42 + G.rand(-0.05, 0.05);
      vt = G.clamp(vt, -vn * 1.6 - 0.35, vn * 1.6 + 0.35);
      vn = Math.max(vn, 0.45);
      const l = Math.hypot(vn, vt);
      b.dx = (side.nx * vn + side.tx * vt) / l;
      b.dy = (side.ny * vn + side.ty * vt) / l;
      const face = lidFace(p) + b.r + 1;
      const h = (b.x - side.mx) * side.nx + (b.y - side.my) * side.ny;
      b.x += side.nx * (face - h); b.y += side.ny * (face - h);
      b.hit = p; b.quiet = 0; b.hitN++; b.age = 0; b.spin = 0;
      d.saves++; d.bump = 0.2; predT = 0;
      const smash = d.swing > 0;
      if (smash) {
        b.boost = b.type === 'meat' ? 1.3 : 1.45;
        const curl = Math.abs(d.vs) > 60 ? Math.sign(d.vs) : (u > d.s ? 1 : -1);
        const rot = side.tx * -b.dy + side.ty * b.dx;           // в какую сторону вращать, чтобы увести по ходу крышки
        b.spin = curl * (rot >= 0 ? 1 : -1) * 1.15;
        d.swing = 0.001; d.cd = 0.35;
        G.sfx('pop', { vol: 0.8, pitch: 0.75 });
        G.shake(4);
        G.burst('stars', b.x, b.y, { n: 7, power: 0.8, angle: Math.atan2(b.dy, b.dx) });
        G.buzz(p, 50);
      } else {
        b.boost = Math.max(1, b.boost * 0.8);
        G.sfx('clunk', { vol: 0.28, pitch: b.type === 'meat' ? 0.8 : 1.5 });
        G.buzz(p, 20);
      }
      G.burst('ring', b.x, b.y, { color: '#FFF8E7', radius: smash ? 55 : 28 });
      if (p.jelly) p.jelly.squash(smash ? 0.55 : 0.25);
      void T;
    }

    function reflect(b, nx, ny) {
      const k = b.dx * nx + b.dy * ny;
      if (k < 0) { b.dx -= 2 * k * nx; b.dy -= 2 * k * ny; return true; }
      return false;
    }

    const POST_R = BIG ? 24 : 32;
    const SALT_R = BIG ? 46 : 58;

    function concede(b, side) {
      const q = side.owner, T = TYPES[b.type], mult = G.left <= 15 ? 2 : 1;
      const loss = T.loss * mult, gain = T.gain * mult;
      G.addScore(q, -loss, b.x + side.nx * 60, b.y + side.ny * 60);
      const k = b.hit;
      if (k && k !== q) {
        k.data.goals++;
        G.addScore(k, gain, k.data.x, k.data.y - 70);
        if (Math.random() < 0.6 || b.type !== 'pea') { k.data.emote = G.pick(['Ха!', 'Лови!', 'Вкусно!', 'С добавкой!']); k.data.emoteT = 1; }
        if (b.type === 'gold' && k.jelly) k.jelly.celebrate();
      }
      q.data.emote = G.pick(['Ой!', 'Мой суп!', 'Ай!', 'Плюх!', 'Горячо!']); q.data.emoteT = 1.1;
      q.data.flash = 0.5;
      if (q.jelly) q.jelly.poke(side.nx, side.ny, 0.9);
      const px = b.x - side.nx * 14, py = b.y - side.ny * 14;
      splashes.push({ x: px, y: py, t: 0, big: b.type === 'meat' || b.type === 'gold' });
      G.burst('drops', px, py, { color: b.type === 'gold' ? '#FFD23F' : '#F59A2E', n: b.type === 'pea' ? 9 : 18, power: 0.6 });
      if (b.type === 'gold') G.burst('confetti', b.x, b.y, { n: 24, power: 0.6 });
      G.sfx('splat', { vol: 0.55, pitch: b.type === 'meat' ? 0.65 : 1.1 });
      G.sfx('coin', { vol: 0.3, pitch: k && k !== q ? 1.2 : 0.7 });
      G.shake(b.type === 'pea' ? 4 : 9);
      G.buzz(q, 150);
    }

    // true — горошина кончилась (в миске)
    function moveBall(b, dt) {
      if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0) b.sp = baseSpeed() * TYPES[b.type].k; return false; }
      b.quiet += dt; b.age = (b.age || 0) + dt;
      b.sp += (baseSpeed() * TYPES[b.type].k - b.sp) * Math.min(1, dt * 1.5);
      b.boost = 1 + (b.boost - 1) * Math.exp(-0.9 * dt);
      if (b.spin) {
        const a = b.spin * dt, c = Math.cos(a), s = Math.sin(a), x = b.dx;
        b.dx = x * c - b.dy * s; b.dy = x * s + b.dy * c;
        b.spin *= Math.exp(-2.2 * dt);
        if (Math.abs(b.spin) < 0.05) b.spin = 0;
      }
      if (fanOn > 0) {
        b.dx += Math.cos(fanA) * 0.5 * dt; b.dy += Math.sin(fanA) * 0.5 * dt;
        const l = Math.hypot(b.dx, b.dy) || 1; b.dx /= l; b.dy /= l;
      }
      // залежалась между бортами — подталкиваем к чьей-нибудь миске
      if (b.quiet > 5) {
        const own = sides.filter((s) => s.owner), s = G.pick(own);
        const l = Math.hypot(s.mx - b.x, s.my - b.y) || 1;
        b.dx = (s.mx - b.x) / l; b.dy = (s.my - b.y) / l; b.quiet = 1; b.spin = 0;
      }
      const v = b.sp * b.boost, steps = Math.max(1, Math.ceil(v * dt / 6)), h = dt / steps;
      b.rot += v * dt * 0.03;
      for (let k = 0; k < steps; k++) {
        const ox = b.x, oy = b.y;
        b.x += b.dx * v * h; b.y += b.dy * v * h;
        for (const s of sides) {
          const hN = (b.x - s.mx) * s.nx + (b.y - s.my) * s.ny;
          if (hN > LID_H + 40 + b.r) continue;
          const out = b.dx * s.nx + b.dy * s.ny < 0;
          const u = (b.x - s.mx) * s.tx + (b.y - s.my) * s.ty;
          const q = s.owner;
          if (q && out) {
            const h0 = (ox - s.mx) * s.nx + (oy - s.my) * s.ny;
            if (h0 >= LID_H - 8 && hN < lidFace(q) + b.r && Math.abs(u - q.data.s) <= q.data.half + b.r * 0.6) { lidHit(b, s, q); break; }
          }
          if (q && Math.abs(u) <= HM) {
            if (hN < b.r * 0.3) { concede(b, s); return true; }
          } else if (hN < b.r && out) {
            reflect(b, s.nx, s.ny);
            b.x += s.nx * (b.r - hN); b.y += s.ny * (b.r - hN);
            G.sfx('bump', { vol: 0.12, pitch: 1.7 });
          }
        }
        // столбики в углах
        for (const c of verts) {
          const dx = b.x - c[0], dy = b.y - c[1], rr = POST_R + b.r;
          if (dx * dx + dy * dy < rr * rr) {
            const l = Math.hypot(dx, dy) || 1;
            reflect(b, dx / l, dy / l);
            b.x = c[0] + dx / l * rr; b.y = c[1] + dy / l * rr;
            G.sfx('bump', { vol: 0.18, pitch: 1.4 });
          }
        }
        if (MAP === 'salt') {
          const dx = b.x - mx, dy = b.y - my, rr = SALT_R + b.r;
          if (dx * dx + dy * dy < rr * rr) {
            const l = Math.hypot(dx, dy) || 1;
            if (reflect(b, dx / l, dy / l)) {
              const a = G.rand(-0.35, 0.35), c = Math.cos(a), sn = Math.sin(a), x = b.dx;
              b.dx = x * c - b.dy * sn; b.dy = x * sn + b.dy * c;
              G.sfx('ding', { vol: 0.25, pitch: 1.3 }); saltA += 0.6;
            }
            b.x = mx + dx / l * rr; b.y = my + dy / l * rr;
          }
        }
      }
      // страховка: улетела за стол — возвращаем
      if (!(b.x > -50 && b.x < 1650 && b.y > -50 && b.y < 950)) { b.x = mx; b.y = my; b.wait = 0.5; }
      return false;
    }

    /* ---------- желейки ---------- */
    function movePlayer(p, dt, live) {
      const d = p.data, s = d.side;
      if (!s) return;
      let ix = 0, iy = 0;
      if (live && !G.frozen) { ix = p.inp.x || 0; iy = p.inp.y || 0; }
      const m = Math.hypot(ix, iy);
      let v = 0;
      if (m > 0.18) {
        const c = (ix * s.tx + iy * s.ty) / m;
        v = (Math.abs(c) > 0.3 ? Math.sign(c) * Math.min(1, m * 1.2) : c * m) * SPEED;
      }
      d.vs += (v - d.vs) * Math.min(1, dt * 18);
      d.s += d.vs * dt;
      d.half += ((d.wide > 0 ? WIDE : LID) - d.half) * Math.min(1, dt * 14);
      const lim = Math.max(0, HM - d.half);
      if (d.s > lim) { d.s = lim; d.vs = 0; } else if (d.s < -lim) { d.s = -lim; d.vs = 0; }
      d.swing = Math.max(0, d.swing - dt); d.cd = Math.max(0, d.cd - dt);
      d.wide = Math.max(0, d.wide - dt); d.wcd = Math.max(0, d.wcd - dt);
      d.bump = Math.max(0, d.bump - dt); d.flash = Math.max(0, d.flash - dt);
      if (d.emoteT > 0) d.emoteT -= dt;
      if (live && !G.frozen) {
        if (p.inp.aPressed && d.cd <= 0) { d.swing = 0.22; d.cd = 0.55; G.sfx('whoosh', { vol: 0.18, pitch: 1.6 }); }
        if (p.inp.bPressed && d.wcd <= 0) {
          d.wide = 1.2; d.wcd = 7;
          G.sfx('boing', { vol: 0.45, pitch: 0.8 }); d.emote = 'Шире!'; d.emoteT = 0.8;
          if (p.jelly) p.jelly.squash(0.5);
        }
      }
      setPos(p);
      if (p.jelly && balls.length) {
        let near = null, nd = 1e9;
        for (const b of balls) { const dd = (b.x - d.x) * (b.x - d.x) + (b.y - d.y) * (b.y - d.y); if (dd < nd) { nd = dd; near = b; } }
        p.jelly.lookAt(near.x, near.y);
      }
      G.place(p, d.x, d.y, { r: JR, dt, facing: d.vs * s.tx < -30 ? -1 : d.vs * s.tx > 30 ? 1 : (s.mx > mx ? -1 : 1) });
    }

    /* ---------- боты ---------- */
    // где и когда горошина дойдёт до чьей-то крышки (одна прикидка на всех ботов)
    function predict(b) {
      let x = b.x, y = b.y, dx = b.dx, dy = b.dy, spin = b.spin, t = Math.max(0, b.wait);
      const v = (b.wait > 0 ? baseSpeed() * TYPES[b.type].k : b.sp * b.boost) || 300;
      const step = 0.04;
      for (let k = 0; k < 80; k++) {
        t += step;
        if (spin) { const a = spin * step, c = Math.cos(a), s = Math.sin(a), ox = dx; dx = ox * c - dy * s; dy = ox * s + dy * c; spin *= 0.916; }
        x += dx * v * step; y += dy * v * step;
        for (const s of sides) {
          const h = (x - s.mx) * s.nx + (y - s.my) * s.ny;
          const out = dx * s.nx + dy * s.ny < 0;
          if (!out) continue;
          const u = (x - s.mx) * s.tx + (y - s.my) * s.ty;
          if (s.owner && h < LID_H + b.r && Math.abs(u) <= HM + 20) return { side: s, u, t };
          if (h < b.r) { const kk = dx * s.nx + dy * s.ny; dx -= 2 * kk * s.nx; dy -= 2 * kk * s.ny; }
        }
        if (MAP === 'salt') {
          const ax = x - mx, ay = y - my, l = Math.hypot(ax, ay);
          if (l < SALT_R + b.r) { const kk = (dx * ax + dy * ay) / (l || 1); if (kk < 0) { dx -= 2 * kk * ax / l; dy -= 2 * kk * ay / l; } }
        }
      }
      return null;
    }
    function predictAll() { for (const b of balls) { b.pred = predict(b); b.predAt = G.time; } }

    function botThink(p, dt) {
      const d = p.data, s = d.side, L = G.level;
      p.inp.a = false; p.inp.b = false;
      if (!s) { p.inp.x = 0; p.inp.y = 0; return; }
      let best = null, bt = 1e9, second = 1e9;
      const lag = 0.06 + (1 - L) * 0.32;
      for (const b of balls) {
        const q = b.pred;
        if (!q || q.side !== s || (b.wait <= 0 && b.age < lag)) continue;
        const t = q.t - (G.time - b.predAt);
        // золотую и тяжёлую бережём особо
        const w = t - (b.type === 'gold' ? 0.12 : b.type === 'meat' ? 0.08 : 0);
        if (w < bt) { second = bt; bt = w; best = b; } else if (w < second) second = w;
      }
      let target = d.rest;
      if (best) {
        const key = best.id + ':' + best.hitN;
        if (d.key !== key) {
          d.key = key;
          const g = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
          d.err = g * (1 - L) * LID * 3.4 + G.rand(-8, 8);
          if (Math.random() < (1 - L) * 0.16) d.err += (Math.random() < 0.5 ? -1 : 1) * d.half * 2.2;   // зевнул
          d.smash = Math.random() < L * 0.65;
          d.aim = G.rand(-0.55, 0.55) * d.half;
          d.widen = Math.random() < L * 0.45;
        }
        target = best.pred.u + d.err + d.aim;
        const t = best.pred.t - (G.time - best.predAt);
        if (d.smash && t < 0.14 && t > -0.05 && d.cd <= 0) p.inp.a = true;
        if (d.widen && d.wcd <= 0 && t < 0.45 && (second - bt < 0.5 || Math.abs(best.pred.u - d.s) > d.half + 40 || best.type === 'gold')) p.inp.b = true;
      }
      const diff = target - d.s;
      const k = G.clamp(diff / 26, -1, 1) * (0.62 + 0.38 * L);
      const go = Math.abs(diff) > 6 ? k : 0;
      p.inp.x = s.tx * go; p.inp.y = s.ty * go;
    }

    /* ---------- неподвижный стол ---------- */
    let layer = null, layerK = 0;
    function path(c, pts) { c.beginPath(); pts.forEach((v, i) => (i ? c.lineTo(v[0], v[1]) : c.moveTo(v[0], v[1]))); c.closePath(); }
    function paintLayer(c) {
      const out = (k, dy) => verts.map((v) => { const dx = v[0] - mx, ey = v[1] - my, l = Math.hypot(dx, ey) || 1; return [v[0] + dx / l * k, v[1] + ey / l * k + (dy || 0)]; });
      c.lineJoin = 'round';
      path(c, out(20, 14)); c.fillStyle = 'rgba(43,26,61,0.35)'; c.fill();
      path(c, out(20)); c.fillStyle = '#8A5A33'; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
      path(c, verts); c.fillStyle = '#F4D7A1'; c.fill(); c.stroke();
      c.save(); path(c, verts); c.clip();
      // доски столешницы
      c.strokeStyle = 'rgba(138,90,51,0.28)'; c.lineWidth = 3;
      for (let y = 100; y < 900; y += 74) {
        c.beginPath(); c.moveTo(60, y); c.lineTo(1540, y); c.stroke();
        for (let x = 140 + (y % 3) * 90; x < 1500; x += 330) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 74); c.stroke(); }
      }
      // кружевная салфетка в середине
      c.beginPath(); for (let k = 0; k <= 72; k++) { const a = TAU * k / 72, r = 120 + Math.abs(Math.sin(a * 9)) * 16; const x = mx + Math.cos(a) * r, y = my + Math.sin(a) * r; k ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.fillStyle = '#FFF8E7'; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(43,26,61,0.35)'; c.stroke();
      c.beginPath(); c.arc(mx, my, 92, 0, TAU); c.setLineDash([8, 12]); c.stroke(); c.setLineDash([]);
      // дорожка желейки на каждой стороне
      for (const s of sides) {
        if (!s.owner) continue;
        const col = s.owner.color;
        c.save(); c.translate(s.mx, s.my); c.rotate(Math.atan2(s.ty, s.tx));
        const dir = (-s.ty) * s.nx + s.tx * s.ny > 0 ? 1 : -1;
        c.globalAlpha = 0.3; c.fillStyle = col; D.rr(c, -HM, dir > 0 ? 0 : -JELLY_H * 2, HM * 2, JELLY_H * 2, 18); c.fill();
        c.globalAlpha = 1; c.setLineDash([10, 10]); c.lineWidth = 3; c.strokeStyle = 'rgba(43,26,61,0.35)';
        c.beginPath(); c.moveTo(-HM, dir * JELLY_H); c.lineTo(HM, dir * JELLY_H); c.stroke(); c.setLineDash([]);
        c.restore();
      }
      c.restore();
      // борта-устья: миска супа за спиной
      for (const s of sides) {
        c.save(); c.translate(s.mx, s.my); c.rotate(Math.atan2(s.ty, s.tx));
        const dir = (-s.ty) * s.nx + s.tx * s.ny > 0 ? 1 : -1;      // +1 — «внутрь» это +y
        c.scale(1, dir);
        if (s.owner) {
          // вытянутая миска снаружи борта
          c.beginPath(); c.moveTo(-HM, 0); c.bezierCurveTo(-HM, -68, -HM * 0.55, -64, 0, -64); c.bezierCurveTo(HM * 0.55, -64, HM, -68, HM, 0); c.closePath();
          c.fillStyle = s.owner.color; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
          c.beginPath(); c.moveTo(-HM + 14, -3); c.bezierCurveTo(-HM + 14, -52, -HM * 0.5, -50, 0, -50); c.bezierCurveTo(HM * 0.5, -50, HM - 14, -52, HM - 14, -3); c.closePath();
          c.fillStyle = '#F59A2E'; c.fill(); c.lineWidth = 3; c.stroke();
          c.fillStyle = '#FFD23F';
          for (let k = -3; k <= 3; k++) { c.beginPath(); c.ellipse(k * HM * 0.22, -16 - (k & 1) * 12, 9, 5, k, 0, TAU); c.fill(); }
          c.fillStyle = '#6FBF4A';
          for (let k = -2; k <= 2; k++) c.fillRect(k * HM * 0.3 + 14, -34 + (k & 1) * 10, 9, 5);
        } else {
          c.beginPath(); c.moveTo(-s.len / 2 + 30, -8); c.lineTo(s.len / 2 - 30, -8); c.lineCap = 'round';
          c.lineWidth = 26; c.strokeStyle = INK; c.stroke(); c.lineWidth = 18; c.strokeStyle = '#C98B55'; c.stroke();
        }
        c.restore();
        // стенка по бокам от миски
        if (s.owner && s.len / 2 - HM > 20) {
          c.lineCap = 'round';
          for (const k of [-1, 1]) {
            const x0 = s.mx + s.tx * k * (HM + 8), y0 = s.my + s.ty * k * (HM + 8), x1 = s.mx + s.tx * k * (s.len / 2 - 6), y1 = s.my + s.ty * k * (s.len / 2 - 6);
            c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
            c.lineWidth = 20; c.strokeStyle = INK; c.stroke(); c.lineWidth = 12; c.strokeStyle = '#C98B55'; c.stroke();
          }
        }
      }
      // столбики-пряники
      for (const v of verts) {
        c.beginPath(); c.arc(v[0] + 4, v[1] + 7, POST_R, 0, TAU); c.fillStyle = 'rgba(43,26,61,0.3)'; c.fill();
        c.beginPath(); c.arc(v[0], v[1], POST_R, 0, TAU); c.fillStyle = '#C98B55'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
        c.beginPath(); c.arc(v[0], v[1], POST_R * 0.55, 0, TAU); c.lineWidth = 3; c.strokeStyle = '#FFF8E7'; c.stroke();
      }
    }
    function drawLayer(ctx) {
      const t = ctx.getTransform(), k = Math.min(2, Math.max(0.3, Math.hypot(t.a, t.b)));
      if (!layer || Math.abs(k - layerK) > 0.02) {
        layerK = k;
        if (!layer) layer = document.createElement('canvas');
        layer.width = Math.ceil(1600 * k); layer.height = Math.ceil(900 * k);
        const c = layer.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); paintLayer(c);
      }
      ctx.drawImage(layer, 0, 0, 1600, 900);
    }

    /* ---------- рисование подвижного ---------- */
    function drawLid(ctx, p) {
      const d = p.data, s = d.side;
      const h = lidFace(p) - 12 - (d.bump > 0 ? Math.sin(d.bump / 0.2 * Math.PI) * 7 : 0);
      const x = s.mx + s.tx * d.s + s.nx * h, y = s.my + s.ty * d.s + s.ny * h;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(Math.atan2(s.ty, s.tx));
      const dir = (-s.ty) * s.nx + s.tx * s.ny > 0 ? 1 : -1;
      ctx.scale(1, dir);
      const w = d.half;
      ctx.fillStyle = 'rgba(43,26,61,0.25)'; D.rr(ctx, -w + 4, -8 + 7 * dir, w * 2, 22, 11); ctx.fill();
      // купол крышки
      ctx.beginPath(); ctx.moveTo(-w, 4); ctx.quadraticCurveTo(-w * 0.55, 24, 0, 24); ctx.quadraticCurveTo(w * 0.55, 24, w, 4); ctx.closePath();
      ctx.fillStyle = d.wide > 0 ? '#FFE14D' : '#DDE1EA'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
      D.rr(ctx, -w, -4, w * 2, 12, 6); ctx.fillStyle = p.color; ctx.fill(); ctx.stroke();
      // ручка на куполе
      ctx.beginPath(); ctx.arc(0, 16, 7, 0, TAU); ctx.fillStyle = INK; ctx.fill();
      ctx.restore();
    }

    function drawBall(ctx, b) {
      const r = b.r;
      if (b.wait > 0) {
        const k = b.wait / 0.85;
        ctx.beginPath(); ctx.arc(b.x, b.y, r + 8 + k * 40, 0, TAU); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath();
        const ax = b.x + b.dx * (r + 62), ay = b.y + b.dy * (r + 62);
        ctx.moveTo(ax, ay); ctx.lineTo(ax - b.dx * 24 - b.dy * 15, ay - b.dy * 24 + b.dx * 15); ctx.lineTo(ax - b.dx * 24 + b.dy * 15, ay - b.dy * 24 - b.dx * 15); ctx.closePath();
        ctx.fillStyle = '#FF4F79'; ctx.fill(); ctx.stroke();
      }
      if (b.wait <= 0 && b.boost > 1.12) {
        ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = r * 1.1;
        ctx.beginPath(); ctx.moveTo(b.x - b.dx * r, b.y - b.dy * r); ctx.lineTo(b.x - b.dx * r * 3.4, b.y - b.dy * r * 3.4); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(43,26,61,0.25)'; ctx.beginPath(); ctx.arc(b.x + 4, b.y + 7, r, 0, TAU); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = INK;
      if (b.type === 'corn') {
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.dy, b.dx));
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r * 0.85, 0, 0, TAU); ctx.fillStyle = '#FFC21A'; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(-r * 0.7, 0, r * 0.45, r * 0.5, 0, 0, TAU); ctx.fillStyle = '#FFF2B0'; ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU);
        ctx.fillStyle = b.type === 'meat' ? '#9C4A2F' : b.type === 'gold' ? '#FFD23F' : '#7ED04B'; ctx.fill(); ctx.stroke();
        if (b.type === 'meat') {
          ctx.fillStyle = '#6E2F1E';
          for (let k = 0; k < 5; k++) { const a = b.rot + k * 1.26; ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * r * 0.55, b.y + Math.sin(a) * r * 0.55, 3.5, 0, TAU); ctx.fill(); }
        }
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(b.x - r * 0.33, b.y - r * 0.36, r * 0.27, 0, TAU); ctx.fill();
        if (b.type === 'gold') {
          ctx.lineWidth = 3; ctx.strokeStyle = '#FFF8E7'; ctx.beginPath();
          for (let k = 0; k < 4; k++) { const a = b.rot * 0.4 + k * Math.PI / 2; ctx.moveTo(b.x + Math.cos(a) * (r + 6), b.y + Math.sin(a) * (r + 6)); ctx.lineTo(b.x + Math.cos(a) * (r + 17), b.y + Math.sin(a) * (r + 17)); }
          ctx.stroke();
        }
      }
    }

    // счёт супа — табличка на миске
    function drawScore(ctx, p) {
      const d = p.data, s = d.side;
      if (!s) return;
      // миска внизу-вверху — табличка сбоку от устья, чтобы не закрывать суп
      // сверху под табличкой висит имя — сдвигаем её вбок по миске
      const off = s.ny > 0.45 ? HM * 0.66 * (s.ty < 0 ? -1 : 1) : 0;
      const x = s.mx - s.nx * 30 + s.tx * off, y = G.clamp(s.my - s.ny * 30 + s.ty * off, 140, 872);
      const k = 1 + (d.flash > 0 ? d.flash * 0.7 : 0);
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
      D.panel(ctx, -34, -23, 68, 46, { r: 14, fill: d.flash > 0 ? '#FF8FA8' : '#FFF8E7', lw: 4, shadow: false });
      D.text(ctx, String(p.score), 0, 1, { size: 28 });
      ctx.restore();
    }

    function drawSalt(ctx) {
      ctx.save(); ctx.translate(mx, my);
      ctx.fillStyle = 'rgba(43,26,61,0.28)'; ctx.beginPath(); ctx.arc(7, 10, SALT_R, 0, TAU); ctx.fill();
      ctx.rotate(saltA);
      ctx.beginPath(); ctx.arc(0, 0, SALT_R, 0, TAU); ctx.fillStyle = '#FFF8E7'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, SALT_R * 0.68, 0, TAU); ctx.fillStyle = '#DDE1EA'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = INK;
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6; ctx.beginPath(); ctx.arc(Math.cos(a) * SALT_R * 0.36, Math.sin(a) * SALT_R * 0.36, 5, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function drawFan(ctx) {
      // вентилятор в середине стола показывает, куда дует
      const a = fanA, warn = fanOn <= 0 && fanNext < 1.6;
      if (fanOn <= 0 && !warn) return;
      ctx.save(); ctx.translate(mx, my); ctx.rotate(a);
      const sh = (G.time * (fanOn > 0 ? 260 : 60)) % 120;
      ctx.lineCap = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = fanOn > 0 ? 'rgba(78,150,220,0.75)' : 'rgba(78,150,220,0.4)';
      ctx.beginPath();
      for (let r = -2; r <= 2; r++) for (let k = 0; k < 3; k++) {
        const x = -200 + k * 130 + sh + (r & 1) * 40, y = r * 52;
        ctx.moveTo(x, y); ctx.lineTo(x + 38, y); ctx.lineTo(x + 24, y - 11); ctx.moveTo(x + 38, y); ctx.lineTo(x + 24, y + 11);
      }
      ctx.stroke(); ctx.lineCap = 'butt';
      ctx.restore();
    }

    function order() {
      const list = G.players.slice().sort((a, b) => (b.score - a.score) || (b.data.saves - a.data.saves));
      const out = [];
      for (const p of list) {
        const last = out[out.length - 1];
        if (last && last[0].score === p.score && last[0].data.saves === p.data.saves) last.push(p); else out.push([p]);
      }
      return out;
    }

    function tickSplash(dt) { for (let i = splashes.length - 1; i >= 0; i--) { splashes[i].t += dt; if (splashes[i].t > 0.6) splashes.splice(i, 1); } }

    return {
      start() {
        G.players.forEach((p) => {
          const side = sides.find((s) => s.owner === p) || null;
          Object.assign(p.data, { side, s: 0, vs: 0, half: LID, swing: 0, cd: 0, wide: 0, wcd: 1, bump: 0, flash: 0, saves: 0, goals: 0, emoteT: 0, rest: G.rand(-25, 25), key: '', x: 0, y: 0 });
          p.score = 10;
          if (side) { setPos(p); G.place(p, p.data.x, p.data.y, { r: JR }); }
        });
        say(MAP === 'salt' ? 'Солонка путает карты!' : MAP === 'fan' ? 'Берегись вентилятора!' : 'Береги суп!', 2.5);
      },

      idle(dt) {
        for (const p of G.players) movePlayer(p, dt, false);
        tickSplash(dt);
        if (final) final.t += dt;
      },

      update(dt) {
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        for (const p of G.players) movePlayer(p, dt, true);
        if (MAP === 'fan') {
          if (fanOn > 0) fanOn -= dt;
          else {
            const before = fanNext; fanNext -= dt;
            if (before > 1.6 && fanNext <= 1.6) { fanA = G.rand(0, TAU); say('Сейчас подует!', 1.5); G.sfx('whoosh', { vol: 0.4, pitch: 0.6 }); }
            if (fanNext <= 0) { fanOn = 3.2; fanNext = G.rand(4.5, 7); G.sfx('whoosh', { vol: 0.7, pitch: 0.8 }); }
          }
        }
        if (!hot && G.left <= 15) { hot = true; say('Жара! Все очки вдвое!', 3); G.sfx('whistle', { vol: 0.5 }); G.shake(6); serveT = 0; }
        const sec = Math.ceil(G.left);
        if (sec <= 5 && sec > 0 && sec !== lastSec) { lastSec = sec; G.sfx('tick', { vol: 0.5, pitch: 1.2 }); }
        serveT -= dt;
        if (serveT <= 0 && balls.length < ballTarget()) { serve(); serveT = hot ? 0.45 : 0.9; }
        for (let i = balls.length - 1; i >= 0; i--) if (moveBall(balls[i], dt)) { balls.splice(i, 1); serveT = Math.max(serveT, 0.35); }
        tickSplash(dt);
        predT -= dt;
        if (predT <= 0) { predT = 0.1; predictAll(); }
      },

      bot: botThink,

      timeUp() {
        const groups = order();
        final = { t: 0, win: groups[0] };
        for (const p of groups[0]) {
          if (p.jelly) p.jelly.celebrate();
          p.data.emote = 'Мой суп цел!'; p.data.emoteT = 9;
          G.burst('confetti', p.data.x, p.data.y - 30, { n: 45, power: 0.8 });
        }
        balls = [];
        G.status('');
        G.sfx('whistle', { vol: 0.6 });
        G.finish(groups);
      },

      draw(ctx) {
        drawLayer(ctx);
        if (MAP === 'salt') drawSalt(ctx);
        if (MAP === 'fan') drawFan(ctx);
        for (const sp of splashes) {
          const k = sp.t / 0.6;
          ctx.globalAlpha = 1 - k;
          ctx.beginPath(); ctx.arc(sp.x, sp.y, 14 + k * (sp.big ? 90 : 55), 0, TAU);
          ctx.lineWidth = 9 * (1 - k) + 2; ctx.strokeStyle = '#FFF2B0'; ctx.stroke();
          ctx.globalAlpha = 1;
        }
        for (const p of G.players) if (p.data.side) drawScore(ctx, p);
        for (const p of G.players) if (p.data.side) G.drawJelly(ctx, p, { emote: p.data.emoteT > 0 ? p.data.emote : null });
        for (const p of G.players) if (p.data.side) drawLid(ctx, p);
        for (const b of balls) drawBall(ctx, b);
        // на заставке — стрелки, куда ехать джойстиком
        if (G.time === 0) {
          for (const p of G.players) {
            const d = p.data, s = d.side;
            if (!s || p.bot) continue;
            for (const k of [-1, 1]) {
              const x = d.x + s.tx * k * (JR + 36), y = d.y + s.ty * k * (JR + 36);
              ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(s.ty * k, s.tx * k));
              ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-8, -17); ctx.lineTo(-8, 17); ctx.closePath();
              ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
            }
          }
        }
      },

      destroy() {
        balls = []; splashes = [];
        if (layer) { layer.width = layer.height = 0; layer = null; }
      },
    };
  },
});
