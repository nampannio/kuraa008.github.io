/* Мини-игра «Гольф горошиной»: мини-гольф на кухонном столе, все бьют одновременно, лунки — формочки для желе. */
ZH.registerGame({
  id: 'golf',
  name: 'Гольф горошиной',
  goal: 'Закати свою горошину в формочку! Кто раньше и за меньше ударов — тот богаче. Чужие горошины можно сбивать.',
  controls: 'Джойстик — куда бить. Держи «А» — копится сила, отпусти — удар',
  pad: { layout: 'run', a: 'Удар' },
  time: 82,
  showScores: true,

  create(G) {
    const D = G.draw, INK = G.INK;
    const Z = G.roomy > 1.3 ? 1.16 : G.roomy > 1 ? 1.08 : 1;
    const W = 1600 * Z, X0 = 40 * Z, Y0 = 92 * Z, X1 = 1560 * Z, Y1 = 826 * Z;
    const BR = 16, TH = 9, CUP = 30, MAXV = 1450, CHARGE = 1.1, HOLE_T = 24;
    const ORDER = [10, 8, 7, 6, 5, 4, 3, 2];
    const CELL = 25, GC = Math.ceil(W / CELL), GR = Math.ceil(900 * Z / CELL);
    const TAU = Math.PI * 2;

    /* ---------- поля (координаты 1600×900) ----------
       w — вилки-бортики [x1,y1,x2,y2], mill — венчики [x,y,длина,скорость], ramp — ложки [x,y,угол], jam/ice — лужи [x,y,rx,ry] */
    const COURSES = [
      { name: 'Две вилки', cup: [1380, 460], w: [[500, 92, 500, 560], [920, 360, 920, 826]] },
      { name: 'Венчик-мельница', cup: [1400, 460], w: [[800, 92, 800, 240], [800, 680, 800, 826]], mill: [[800, 460, 190, 1.5]] },
      { name: 'Варенье', cup: [1390, 300], w: [[640, 470, 1000, 470]], jam: [[800, 270, 190, 140], [830, 700, 220, 100], [1180, 560, 110, 120]] },
      { name: 'Ледышка', cup: [1420, 640], w: [[700, 230, 880, 420], [880, 520, 700, 710], [1190, 500, 1190, 826]], ice: [[860, 460, 480, 340]] },
      { name: 'Ложка-трамплин', cup: [1300, 260], w: [[820, 92, 820, 660]], ramp: [[640, 270, 0]] },
      { name: 'Змейка', cup: [1390, 210], w: [[400, 92, 400, 600], [740, 320, 740, 826], [1080, 92, 1080, 600]] },
      { name: 'Подкова', cup: [1140, 460], w: [[990, 260, 990, 660], [990, 260, 1340, 260], [990, 660, 1340, 660]] },
      { name: 'Две мельницы', cup: [1420, 300], w: [[820, 390, 820, 530]], mill: [[620, 310, 150, 1.7], [1060, 610, 150, -1.7]] },
      { name: 'Сладкий каток', cup: [1390, 460], w: [[1040, 370, 1040, 550]], ice: [[650, 460, 330, 200]], jam: [[1260, 250, 130, 100], [1260, 670, 130, 100]] },
      { name: 'Зубочистки', cup: [1430, 460], w: [[520, 280, 520, 370], [520, 550, 520, 640], [760, 420, 760, 510], [760, 130, 760, 230], [760, 700, 760, 800], [1000, 270, 1000, 370], [1000, 550, 1000, 650], [1240, 380, 1240, 540]] },
      { name: 'Двойной прыжок', cup: [1420, 690], w: [[560, 92, 560, 700], [1080, 240, 1080, 826]], ramp: [[410, 300, 0], [930, 620, 0]] },
    ];

    let queue = G.shuffle(COURSES), holeNo = 0, H = null, holeT = 0, waitT = 0, doneT = -1, clock = 0, statusT = 0;
    let bg = null, bgK = 0, bgFor = null, balls = [], burst0 = null, popup0 = null, rankN = 0, winText = '';
    const say = (t, s) => { G.status(t); statusT = s || 2; };
    const dbl = () => G.left <= 15;

    /* ---------- построение поля ---------- */
    function build(c) {
      const flip = Math.random() < 0.5;
      const fy = (y) => (flip ? 918 - y : y) * Z, fx = (x) => x * Z;
      const h = {
        name: c.name,
        cup: { x: fx(c.cup[0]), y: fy(c.cup[1]) },
        walls: (c.w || []).map((q) => ({ x1: fx(q[0]), y1: fy(q[1]), x2: fx(q[2]), y2: fy(q[3]) })),
        mills: (c.mill || []).map((q) => ({ x: fx(q[0]), y: fy(q[1]), l: q[2] * Z, s: flip ? -q[3] : q[3] })),
        ramps: (c.ramp || []).map((q) => ({ x: fx(q[0]), y: fy(q[1]), dx: Math.cos(q[2]), dy: Math.sin(flip ? -q[2] : q[2]) })),
        jam: (c.jam || []).map((q) => ({ x: fx(q[0]), y: fy(q[1]), rx: q[2] * Z, ry: q[3] * Z })),
        ice: (c.ice || []).map((q) => ({ x: fx(q[0]), y: fy(q[1]), rx: q[2] * Z, ry: q[3] * Z })),
        dist: null,
      };
      h.dist = distField(h);
      return h;
    }
    function segDist2(px, py, s) {
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      let t = ((px - s.x1) * dx + (py - s.y1) * dy) / (dx * dx + dy * dy || 1);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - s.x1 - dx * t, ey = py - s.y1 - dy * t;
      return ex * ex + ey * ey;
    }
    // «сколько ещё катиться» до лунки в обход вилок — для ботов и утешительных очков
    function distField(h) {
      const d = new Float32Array(GC * GR).fill(1e9), blocked = new Uint8Array(GC * GR);
      for (let r = 0; r < GR; r++) for (let c = 0; c < GC; c++) {
        const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL;
        if (x < X0 || x > X1 || y < Y0 || y > Y1) blocked[r * GC + c] = 1;
        else for (const s of h.walls) if (segDist2(x, y, s) < (BR + TH) * (BR + TH)) { blocked[r * GC + c] = 1; break; }
      }
      const links = h.ramps.map((q) => ({ from: cell(q.x, q.y), to: cell(q.x + q.dx * 440, q.y + q.dy * 440) }));
      const open = [cell(h.cup.x, h.cup.y)];
      d[open[0]] = 0;
      for (let head = 0; head < open.length; head++) {
        const i = open[head], c = i % GC, r = (i / GC) | 0;
        const relax = (j, cost) => { if (!blocked[j] && d[i] + cost < d[j] - 0.01) { d[j] = d[i] + cost; open.push(j); } };
        if (c > 0) relax(i - 1, CELL);
        if (c < GC - 1) relax(i + 1, CELL);
        if (r > 0) relax(i - GC, CELL);
        if (r < GR - 1) relax(i + GC, CELL);
        if (c > 0 && r > 0) relax(i - GC - 1, CELL * 1.41);
        if (c < GC - 1 && r > 0) relax(i - GC + 1, CELL * 1.41);
        if (c > 0 && r < GR - 1) relax(i + GC - 1, CELL * 1.41);
        if (c < GC - 1 && r < GR - 1) relax(i + GC + 1, CELL * 1.41);
        for (const l of links) if (l.to === i) relax(l.from, CELL * 2);
      }
      return d;
    }
    function cell(x, y) {
      return Math.max(0, Math.min(GR - 1, (y / CELL) | 0)) * GC + Math.max(0, Math.min(GC - 1, (x / CELL) | 0));
    }
    const far = (b) => { const v = H.dist[cell(b.x, b.y)]; return v < 1e8 ? v : Math.hypot(b.x - H.cup.x, b.y - H.cup.y) + 200; };

    /* ---------- физика горошины (та же у ботов при прикидке) ---------- */
    const inPool = (list, x, y) => { for (const q of list) { const ex = (x - q.x) / q.rx, ey = (y - q.y) / q.ry; if (ex * ex + ey * ey < 1) return true; } return false; };

    // возвращает: 0 — катится, 1 — упала в лунку; b.ev — что случилось (для звуков)
    function stepBall(b, dt, tm) {
      b.ev = 0;
      if (b.cd > 0) b.cd -= dt;
      if (b.air > 0) {
        b.air -= dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
      } else {
        let v = Math.hypot(b.vx, b.vy);
        if (v > 0) {
          let dec = 360 + 0.45 * v;
          if (H.jam.length && inPool(H.jam, b.x, b.y)) dec = 1150 + 2.2 * v;
          else if (H.ice.length && inPool(H.ice, b.x, b.y)) dec = 70 + 0.1 * v;
          const nv = v - dec * dt, k = nv > 8 ? nv / v : 0;
          b.vx *= k; b.vy *= k; v *= k;
        }
        b.x += b.vx * dt; b.y += b.vy * dt;
        for (const s of H.walls) {
          const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
          let t = ((b.x - s.x1) * dx + (b.y - s.y1) * dy) / (dx * dx + dy * dy || 1);
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = b.x - s.x1 - dx * t, ey = b.y - s.y1 - dy * t, d = Math.hypot(ex, ey);
          if (d >= BR + TH || d < 0.01) continue;
          const nx = ex / d, ny = ey / d, vn = b.vx * nx + b.vy * ny;
          b.x += nx * (BR + TH - d); b.y += ny * (BR + TH - d);
          if (vn < 0) { b.vx -= 1.75 * vn * nx; b.vy -= 1.75 * vn * ny; if (vn < -120) b.ev = 1; }
        }
        for (const m of H.mills) {
          const a = m.s * tm, cs = Math.cos(a) * m.l, sn = Math.sin(a) * m.l;
          const x1 = m.x - cs, y1 = m.y - sn;
          let t = ((b.x - x1) * cs * 2 + (b.y - y1) * sn * 2) / (4 * m.l * m.l);
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const px = x1 + cs * 2 * t, py = y1 + sn * 2 * t, ex = b.x - px, ey = b.y - py, d = Math.hypot(ex, ey);
          if (d >= BR + 13 || d < 0.01) continue;
          const nx = ex / d, ny = ey / d, wx = -m.s * (py - m.y), wy = m.s * (px - m.x);
          const vn = (b.vx - wx) * nx + (b.vy - wy) * ny;
          b.x += nx * (BR + 13 - d); b.y += ny * (BR + 13 - d);
          if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; b.ev = 2; }
        }
      }
      if (b.x < X0 + BR) { b.x = X0 + BR; b.vx = Math.abs(b.vx) * 0.75; b.ev = 1; }
      if (b.x > X1 - BR) { b.x = X1 - BR; b.vx = -Math.abs(b.vx) * 0.75; b.ev = 1; }
      if (b.y < Y0 + BR) { b.y = Y0 + BR; b.vy = Math.abs(b.vy) * 0.75; b.ev = 1; }
      if (b.y > Y1 - BR) { b.y = Y1 - BR; b.vy = -Math.abs(b.vy) * 0.75; b.ev = 1; }
      if (b.air > 0) return 0;
      const cx = H.cup.x - b.x, cy = H.cup.y - b.y, cd = Math.hypot(cx, cy), v = Math.hypot(b.vx, b.vy);
      if (cd < CUP && v < 640) return 1;
      if (cd < CUP + 22 && v < 420) { b.vx += cx / (cd || 1) * 800 * dt; b.vy += cy / (cd || 1) * 800 * dt; }
      else if (cd < CUP) { b.vx += cx / (cd || 1) * 2400 * dt; b.vy += cy / (cd || 1) * 2400 * dt; b.ev = 3; }   // перелетела по краю
      for (const q of H.ramps) {
        if (b.cd > 0 || v < 200 || Math.hypot(b.x - q.x, b.y - q.y) > 46) continue;
        if (b.vx * q.dx + b.vy * q.dy < v * 0.35) continue;
        const nv = Math.max(660, Math.min(880, v));
        b.vx = q.dx * nv; b.vy = q.dy * nv; b.air = 0.6; b.cd = 1; b.ev = 4;
      }
      return 0;
    }

    /* ---------- лунки по очереди ---------- */
    function teeSpot(i, n) {
      const col = i % 2, rows = Math.ceil(n / 2), r = (i / 2) | 0;
      return { x: (135 + col * 92) * Z, y: (460 + (r - (rows - 1) / 2) * 128) * Z };
    }
    function placeBall(s, spot) {
      Object.assign(s, { x: spot.x, y: spot.y, vx: 0, vy: 0, air: 0, cd: 0, sunk: 0, charging: false, charge: 0, chargeT: 0, strokes: 0, plan: null, think: 0 });
      s.still = true;
    }
    function nextHole() {
      if (!queue.length) queue = G.shuffle(COURSES);
      H = build(queue.pop());
      holeNo++; holeT = 0; doneT = -1; rankN = 0; waitT = holeNo === 1 ? 0.6 : 1.5;
      const n = balls.length, spots = G.shuffle(balls.map((s, i) => i));
      balls.forEach((s, i) => {
        placeBall(s, teeSpot(spots[i], n));
        s.made = false; s.extra = false;
        s.aim = G.rand(-1.1, 1.1);
        s.start = Math.max(200, far(s));
        s.jx = s.x - 40; s.jy = s.y;
      });
      say((holeNo > 1 ? 'Поле ' + holeNo + ': ' : '') + H.name + (dbl() ? ' — всё вдвое!' : ''), 2.6);
      if (holeNo > 1) { G.sfx('whistle', { vol: 0.5 }); G.shake(4); }
    }

    function give(s, pts, label, x, y) {
      const k = dbl() ? 2 : 1;
      s.p.score += pts * k;
      G.popup(label + '+' + pts * k, x, y, '#1E9E8F');
    }

    function sink(s) {
      const p = s.p;
      s.sunk = 1; s.vx = s.vy = 0; s.charging = false;
      G.burst('ring', H.cup.x, H.cup.y, { color: p.color, radius: 120 });
      G.burst('drops', H.cup.x, H.cup.y, { color: p.color, n: 16, power: 0.8 });
      G.sfx('plop', { vol: 0.8, pitch: 0.7 }); G.sfx('coin', { vol: 0.6, pitch: 1 + rankN * 0.08 });
      G.buzz(p, 160); G.shake(5);
      if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
      if (!s.made) {
        s.made = true;
        p.data.time = (p.data.time || 0) + holeT;
        const base = ORDER[rankN] || 2, bonus = Math.max(0, 6 - s.strokes);
        rankN++;
        const ace = s.strokes === 1;
        give(s, base + bonus, ace ? 'С ОДНОГО! ' : rankN === 1 ? 'Первая! ' : '', H.cup.x, H.cup.y - 50 - (rankN % 3) * 34);
        if (ace) { G.burst('confetti', H.cup.x, H.cup.y - 20, { n: 40, power: 0.9 }); G.sfx('fanfare', { vol: 0.5 }); say(p.name + ' — с одного удара!', 2); }
        else if (rankN === 1) say(p.name + ' первым в формочке! ' + 'Бери добавку!', 2);
        s.emote = G.pick(ace ? ['Ба-бах!', 'Гений!'] : ['Есть!', 'Бульк!', 'В яблочко!', 'Моя!']);
      } else {
        give(s, 3, 'Добавка! ', H.cup.x, H.cup.y - 60);
        s.emote = 'Ещё одна!';
      }
      s.emoteT = 1.4;
      s.back = 1.1;
      if (balls.every((q) => q.made) && doneT < 0) doneT = 5;
    }

    function endHole() {
      // не закатившим — утешительные очки за близость
      for (const s of balls) {
        if (s.made) continue;
        const c = Math.round(3 * G.clamp(1 - far(s) / s.start, 0, 1));
        if (c > 0) give(s, c, 'Близко! ', s.x, s.y - 40);
        s.p.data.time = (s.p.data.time || 0) + HOLE_T;
      }
    }

    function shoot(s) {
      const v = 140 + s.charge * (MAXV - 140);
      s.vx = Math.cos(s.aim) * v; s.vy = Math.sin(s.aim) * v;
      s.strokes++; s.charging = false; s.still = false;
      if (s.p.jelly) s.p.jelly.squash(0.3 + s.charge * 0.5);
      G.sfx('bump', { vol: s.p.bot ? 0.25 : 0.55, pitch: 1.7 - s.charge * 0.7 });
      G.burst('dust', s.x, s.y, { n: 3 + Math.round(s.charge * 6), power: 0.4 + s.charge * 0.5 });
      if (s.charge > 0.92) { G.shake(5); G.popup(G.pick(['Шарах!', 'Ух!', 'Полетела!']), s.x, s.y - 40, '#E8622A'); }
    }

    // сила ходит туда-сюда: 0 → 1 → 0
    const chargeAt = (t) => { const u = (t / CHARGE) % 2; return u <= 1 ? u : 2 - u; };

    function control(s, dt) {
      const p = s.p, i = p.inp;
      if (i.x * i.x + i.y * i.y > 0.12) {
        const want = Math.atan2(i.y, i.x);
        let da = Math.atan2(Math.sin(want - s.aim), Math.cos(want - s.aim));
        s.aim += G.clamp(da, -12 * dt, 12 * dt);
      }
      if (G.frozen || waitT > 0 || s.sunk) return;
      const ready = s.still && s.air <= 0;
      if (s.charging) {
        if (!i.a) { shoot(s); return; }
        s.chargeT += dt; s.charge = chargeAt(s.chargeT);
      } else if (ready && i.a) {
        s.charging = true; s.chargeT = 0; s.charge = 0;
      }
    }

    function collideBalls() {
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (a.sunk || a.air > 0) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j];
          if (b.sunk || b.air > 0) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
          if (d >= BR * 2 || d < 0.01) continue;
          const nx = dx / d, ny = dy / d, push = (BR * 2 - d) / 2;
          a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
          const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rv >= 0) continue;
          const imp = -rv * 0.95;
          a.vx -= nx * imp; a.vy -= ny * imp; b.vx += nx * imp; b.vy += ny * imp;
          if (imp > 220) {
            G.sfx('bump', { vol: Math.min(0.6, imp / 1500), pitch: 1.4 });
            G.burst('stars', (a.x + b.x) / 2, (a.y + b.y) / 2, { n: 4, power: 0.5 });
            if (a.p.jelly) a.p.jelly.poke(-nx, -ny, 0.6);
            if (b.p.jelly) b.p.jelly.poke(nx, ny, 0.6);
            G.buzz(a.p, 60); G.buzz(b.p, 60);
            if (imp > 600) G.popup('Бац!', (a.x + b.x) / 2, (a.y + b.y) / 2 - 30, '#D7263D');
          }
        }
      }
    }

    function moveBalls(dt) {
      const N = 4, h = dt / N;
      for (let k = 0; k < N; k++) {
        const tm = clock + h * k;
        for (const s of balls) {
          if (s.sunk) continue;
          const r = stepBall(s, h, tm);
          if (s.ev === 1 && clock - s.snd > 0.12) { s.snd = clock; G.sfx('tick', { vol: 0.35, pitch: 0.7 }); }
          else if (s.ev === 2 && clock - s.snd > 0.25) { s.snd = clock; G.sfx('crack', { vol: 0.3, pitch: 1.4 }); G.popup('Дзынь!', s.x, s.y - 30, '#4D6BFE'); }
          else if (s.ev === 4) { G.sfx('boing', { vol: 0.6, pitch: 1.2 }); G.popup('Прыг!', s.x, s.y - 40, '#E8622A'); }
          if (r === 1) sink(s);
        }
        collideBalls();
      }
      for (const s of balls) {
        if (s.sunk) continue;
        const was = s.still;
        s.still = s.air <= 0 && s.vx * s.vx + s.vy * s.vy < 55 * 55;
        if (s.still && !was) { s.vx = s.vy = 0; }
      }
    }

    function jellies(dt) {
      for (const s of balls) {
        // желейка семенит следом за своей горошиной и встаёт позади удара
        const tx = s.sunk ? H.cup.x + Math.cos(balls.indexOf(s) * TAU / balls.length) * 80 : s.x - Math.cos(s.aim) * 42;
        const ty = s.sunk ? H.cup.y + Math.sin(balls.indexOf(s) * TAU / balls.length) * 70 : s.y - Math.sin(s.aim) * 42;
        const k = Math.min(1, dt * (s.still || s.sunk ? 9 : 5));
        s.jx += (tx - s.jx) * k; s.jy += (ty - s.jy) * k;
        G.place(s.p, s.jx, s.jy - 8, { r: 26, dt, facing: Math.cos(s.aim) < 0 ? -1 : 1 });
        if (s.emoteT > 0) s.emoteT -= dt;
      }
    }

    /* ---------- боты ---------- */
    function simulate(s, ang, power, delay) {
      const v = 140 + power * (MAXV - 140);
      const b = { x: s.x, y: s.y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, air: 0, cd: 0, ev: 0 };
      const dt = 1 / 50;
      for (let i = 0; i < 200; i++) {
        if (stepBall(b, dt, clock + delay + i * dt)) return -100 + i * 0.1;
        if (b.air <= 0 && b.vx * b.vx + b.vy * b.vy < 55 * 55) break;
      }
      return far(b);
    }
    // направление вниз по полю расстояний: куда вообще катить
    function downhill(x, y) {
      let px = x, py = y;
      for (let k = 0; k < 7; k++) {
        let best = H.dist[cell(px, py)], bx = px, by = py;
        for (let a = 0; a < 8; a++) {
          const nx = px + Math.cos(a * TAU / 8) * CELL * 1.2, ny = py + Math.sin(a * TAU / 8) * CELL * 1.2;
          const v = H.dist[cell(nx, ny)];
          if (v < best) { best = v; bx = nx; by = ny; }
        }
        px = bx; py = by;
      }
      return Math.atan2(py - y, px - x);
    }
    function botPlan(s) {
      const L = G.level, pl = s.plan;
      const total = 14 + Math.round(L * 40);
      for (let k = 0; k < 5 && pl.i < total; k++, pl.i++) {
        let a, pw;
        if (pl.i < 5) { a = pl.base; pw = 0.2 + pl.i * 0.18; }
        else if (pl.i < 9) { a = Math.atan2(H.cup.y - s.y, H.cup.x - s.x); pw = 0.25 + (pl.i - 5) * 0.2; }
        else if (pl.i < total * 0.7) { a = pl.base + G.rand(-1.1, 1.1); pw = G.rand(0.15, 1); }
        else { a = pl.best.a + G.rand(-0.16, 0.16); pw = G.clamp(pl.best.pw + G.rand(-0.12, 0.12), 0.05, 1); }
        const v = simulate(s, a, pw, 0.25 + pw * CHARGE) + Math.random() * (1 - L) * 160;
        if (v < pl.best.v) pl.best = { v, a, pw };
      }
      if (pl.i >= total) {
        pl.a = pl.best.a + G.rand(-1, 1) * (0.015 + (1 - L) * 0.14);
        pl.pw = G.clamp(pl.best.pw * (1 + G.rand(-1, 1) * (0.03 + (1 - L) * 0.2)), 0.03, 0.99);
        pl.ready = true; pl.t = 0;
      }
    }

    /* ---------- рисование ---------- */
    function paintBg(c) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.fillStyle = 'rgba(43,26,61,0.9)'; D.rr(c, X0 - 6, Y0 - 2, X1 - X0 + 22, Y1 - Y0 + 18, 30); c.fill();
      D.rr(c, X0 - 12, Y0 - 12, X1 - X0 + 24, Y1 - Y0 + 24, 30);
      c.fillStyle = '#8FCF6A'; c.fill(); c.save(); c.clip();
      // «газон»-скатерть в полоску
      c.fillStyle = 'rgba(255,255,255,0.13)';
      for (let x = X0 - 12; x < X1; x += 180) c.fillRect(x, Y0 - 12, 90, Y1 - Y0 + 24);
      c.restore();
      c.lineWidth = 12; c.strokeStyle = INK; D.rr(c, X0 - 12, Y0 - 12, X1 - X0 + 24, Y1 - Y0 + 24, 30); c.stroke();
      c.lineWidth = 5; c.strokeStyle = '#C98B55'; c.stroke();
      // подставки на старте
      c.lineWidth = 3; c.strokeStyle = INK;
      D.rr(c, 78 * Z, 180 * Z, 196 * Z, 560 * Z, 40); c.fillStyle = 'rgba(255,233,168,0.65)'; c.fill(); c.setLineDash([14, 12]); c.stroke(); c.setLineDash([]);
      for (const q of H.ice) {
        c.beginPath(); c.ellipse(q.x, q.y, q.rx, q.ry, 0, 0, TAU); c.fillStyle = '#CDEFFB'; c.fill(); c.lineWidth = 4; c.stroke();
        c.strokeStyle = '#FFFFFF'; c.lineWidth = 7;
        for (let k = -2; k <= 2; k++) { const x = q.x + k * q.rx * 0.3, y = q.y - k * q.ry * 0.12; c.beginPath(); c.moveTo(x - 30, y + 30); c.lineTo(x + 20, y - 20); c.stroke(); }
        c.strokeStyle = INK;
        D.text(c, 'лёд', q.x, q.y + q.ry - 30, { size: 26, font: 'hand', color: '#3C7FA0' });
      }
      for (const q of H.jam) {
        c.beginPath();
        for (let k = 0; k <= 40; k++) { const a = k / 40 * TAU, w = 1 + Math.sin(a * 7) * 0.05; c.lineTo(q.x + Math.cos(a) * q.rx * w, q.y + Math.sin(a) * q.ry * w); }
        c.closePath(); c.fillStyle = '#B8234F'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
        c.fillStyle = '#E0527A';
        for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(q.x + Math.cos(k * 2.4) * q.rx * 0.55, q.y + Math.sin(k * 2.4) * q.ry * 0.55, 7 + (k % 3) * 3, 0, TAU); c.fill(); }
        D.text(c, 'варенье', q.x, q.y, { size: 26, font: 'hand', color: '#FFE9F0' });
      }
      // ложки-трамплины
      for (const q of H.ramps) {
        c.save(); c.translate(q.x, q.y); c.rotate(Math.atan2(q.dy, q.dx));
        c.fillStyle = 'rgba(43,26,61,0.25)'; c.beginPath(); c.ellipse(8, 12, 52, 38, 0, 0, TAU); c.fill();
        c.lineWidth = 26; c.strokeStyle = INK; c.beginPath(); c.moveTo(-40, 0); c.lineTo(-120, 0); c.stroke();
        c.lineWidth = 18; c.strokeStyle = '#D9DCE6'; c.stroke();
        c.beginPath(); c.ellipse(0, 0, 52, 40, 0, 0, TAU); c.fillStyle = '#D9DCE6'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
        c.beginPath(); c.ellipse(4, 0, 38, 28, 0, 0, TAU); c.fillStyle = '#F2F4FA'; c.fill(); c.stroke();
        c.strokeStyle = '#E8622A'; c.lineWidth = 9;
        for (const x of [-16, 8]) { c.beginPath(); c.moveTo(x, -15); c.lineTo(x + 16, 0); c.lineTo(x, 15); c.stroke(); }
        c.restore();
      }
      // формочка для желе — лунка
      const cx = H.cup.x, cy = H.cup.y;
      const flower = (r, k, fill) => { c.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, w = r + Math.abs(Math.sin(a * 4)) * k; c.lineTo(cx + Math.cos(a) * w, cy + Math.sin(a) * w); } c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); };
      c.fillStyle = 'rgba(43,26,61,0.25)'; c.beginPath(); c.arc(cx + 7, cy + 9, CUP + 20, 0, TAU); c.fill();
      flower(CUP + 12, 9, '#FF8FB1');
      c.beginPath(); c.arc(cx, cy, CUP, 0, TAU); c.fillStyle = '#4A2440'; c.fill(); c.stroke();
      c.beginPath(); c.arc(cx, cy, CUP - 9, 0, TAU); c.fillStyle = '#2B1A3D'; c.fill();
      // вилки-бортики
      for (const s of H.walls) {
        const l = Math.hypot(s.x2 - s.x1, s.y2 - s.y1), a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
        const line = (x1, y1, x2, y2, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
        c.save();
        c.translate(7, 9); line(s.x1, s.y1, s.x2, s.y2, TH * 2 + 4, 'rgba(43,26,61,0.3)'); c.translate(-7, -9);
        c.translate(s.x1, s.y1); c.rotate(a);
        line(0, 0, l, 0, TH * 2 + 6, INK);
        line(0, 0, l, 0, TH * 2 - 2, '#D9DCE6');
        line(6, -3, l - 6, -3, 3, '#FFFFFF');
        if (l > 170) {   // ручка и зубчики
          line(12, 0, l * 0.42, 0, TH * 2 - 2, '#FF7F32');
          c.strokeStyle = INK; c.lineWidth = 3;
          for (const y of [-3.5, 3.5]) { c.beginPath(); c.moveTo(l - 60, y); c.lineTo(l + 2, y); c.stroke(); }
        }
        c.restore();
      }
    }
    function drawBg(ctx) {
      const k = Math.max(0.35, Math.min(2, ctx.getTransform().a || 1));
      if (!bg || bgFor !== H || Math.abs(k - bgK) > 0.02) {
        bg = bg || document.createElement('canvas');
        bgK = k; bgFor = H;
        const w = Math.ceil(1600 * Z * k), h = Math.ceil(900 * Z * k);
        if (bg.width !== w || bg.height !== h) { bg.width = w; bg.height = h; }
        const c = bg.getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
        c.setTransform(k, 0, 0, k, 0, 0);
        paintBg(c);
      }
      ctx.drawImage(bg, 0, 0, 1600 * Z, 900 * Z);
    }
    function drawMills(ctx) {
      ctx.lineCap = 'round';
      for (const m of H.mills) {
        const a = m.s * clock, cs = Math.cos(a) * m.l, sn = Math.sin(a) * m.l;
        ctx.beginPath(); ctx.moveTo(m.x - cs + 8, m.y - sn + 10); ctx.lineTo(m.x + cs + 8, m.y + sn + 10); ctx.strokeStyle = 'rgba(43,26,61,0.25)'; ctx.lineWidth = 24; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(m.x - cs, m.y - sn); ctx.lineTo(m.x + cs, m.y + sn); ctx.strokeStyle = INK; ctx.lineWidth = 28; ctx.stroke();
        ctx.strokeStyle = '#FFD23F'; ctx.lineWidth = 19; ctx.stroke();
        // петли венчика на концах
        ctx.lineWidth = 4; ctx.strokeStyle = INK;
        for (const e of [-1, 1]) for (const r of [12, 22]) { ctx.beginPath(); ctx.ellipse(m.x + cs * e * 0.78, m.y + sn * e * 0.78, m.l * 0.2, r, a, 0, TAU); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(m.x, m.y, 18, 0, TAU); ctx.fillStyle = '#FF4F79'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
      }
    }
    function drawBall(ctx, s) {
      const lift = s.air > 0 ? Math.sin((1 - s.air / 0.6) * Math.PI) : 0, r = BR * (1 + lift * 0.8), y = s.y - lift * 46;
      ctx.fillStyle = 'rgba(43,26,61,0.3)'; ctx.beginPath(); ctx.ellipse(s.x + 4, s.y + 9, BR, BR * 0.6, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(s.x, y, r, 0, TAU); ctx.fillStyle = '#FFF'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(s.x, y, r - 4.5, 0, TAU); ctx.fillStyle = s.p.color; ctx.fill();
      ctx.beginPath(); ctx.arc(s.x - r * 0.28, y - r * 0.32, r * 0.2, 0, TAU); ctx.fillStyle = '#FFF'; ctx.fill();
    }
    function drawAim(ctx, s) {
      if (s.sunk || !s.still || waitT > 0) return;
      const cs = Math.cos(s.aim), sn = Math.sin(s.aim);
      const len = s.charging ? 50 + s.charge * 170 : 60;
      ctx.lineCap = 'round';
      ctx.setLineDash([2, 17]);
      ctx.beginPath(); ctx.moveTo(s.x + cs * 26, s.y + sn * 26); ctx.lineTo(s.x + cs * (26 + len), s.y + sn * (26 + len));
      ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.stroke(); ctx.strokeStyle = s.p.color; ctx.lineWidth = 7; ctx.stroke();
      ctx.setLineDash([]);
      const tx = s.x + cs * (len + 40), ty = s.y + sn * (len + 40);
      ctx.beginPath(); ctx.moveTo(tx + cs * 12, ty + sn * 12); ctx.lineTo(tx - sn * 11, ty + cs * 11); ctx.lineTo(tx + sn * 11, ty - cs * 11); ctx.closePath();
      ctx.fillStyle = s.p.color; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      if (s.charging) {
        D.rr(ctx, s.x - 36, s.y + 24, 72, 14, 7); ctx.fillStyle = '#FFF'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
        if (s.charge > 0.03) { D.rr(ctx, s.x - 34, s.y + 26, 68 * s.charge, 10, 5); ctx.fillStyle = s.charge > 0.85 ? '#D7263D' : s.charge > 0.5 ? '#FF7F32' : '#2EC4B6'; ctx.fill(); }
      }
    }

    return {
      start() {
        if (Z > 1) {
          burst0 = G.burst; popup0 = G.popup;
          G.burst = (kind, x, y, o) => burst0(kind, x / Z, y / Z, Object.assign({}, o, { scale: ((o && o.scale) || 1) / Z, radius: ((o && o.radius) || 70) / Z }));
          G.popup = (text, x, y, color) => popup0(text, x / Z, y / Z, color);
        }
        if (G.fx) G.fx.floorY = 1300;
        balls = G.players.map((p) => ({ p, snd: 0, emote: null, emoteT: 0, back: 0 }));
        nextHole();
        for (const s of balls) G.place(s.p, s.jx, s.jy, { r: 26 });
      },

      idle(dt) { clock += dt; jellies(dt); },

      update(dt) {
        clock += dt;
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        if (waitT > 0) waitT -= dt; else holeT += dt;
        for (const s of balls) {
          control(s, dt);
          if (s.sunk && s.back > 0) {
            s.back -= dt;
            if (s.back <= 0 && holeT < HOLE_T - 2) {   // добавка: новая горошина на старте
              const made = s.made;
              let spot = teeSpot(balls.indexOf(s), balls.length);
              placeBall(s, spot);
              s.made = made; s.extra = true;
              G.sfx('pop', { vol: 0.4 });
              G.burst('ring', s.x, s.y, { color: s.p.color, radius: 60 });
            }
          }
        }
        moveBalls(dt);
        jellies(dt);
        if (doneT > 0) doneT -= dt;
        const over = holeT >= HOLE_T || (doneT !== -1 && doneT <= 0);
        if (over && G.left > 9) { endHole(); nextHole(); }
      },

      bot(p, dt) {
        const s = balls.find((q) => q.p === p);
        if (!s) return;
        const i = p.inp;
        if (s.sunk || !s.still || waitT > 0) { i.x = i.y = 0; if (!s.charging) i.a = false; s.plan = null; s.think = G.rand(0.15, 0.5) + (1 - G.level) * 0.7; return; }
        if (!s.plan) {
          i.a = false;
          s.think -= dt;
          if (s.think > 0) return;
          s.plan = { i: 0, base: downhill(s.x, s.y), best: { v: 1e9, a: 0, pw: 0.5 }, ready: false, t: 0 };
        }
        const pl = s.plan;
        if (!pl.ready) { botPlan(s); return; }
        s.aim = s.aim + G.clamp(Math.atan2(Math.sin(pl.a - s.aim), Math.cos(pl.a - s.aim)), -7 * dt, 7 * dt);
        i.x = i.y = 0;
        pl.t += dt;
        if (s.charging) {
          if (s.charge >= pl.pw - 0.008 || s.chargeT > CHARGE) i.a = false;
        } else if (pl.t > 0.3) { s.aim = pl.a; i.a = true; }
      },

      timeUp() {
        if (holeT > 4) endHole();
        const tm = (p) => p.data.time || 0;
        const order = G.players.slice().sort((a, b) => (b.score - a.score) || (tm(a) - tm(b)));
        const groups = [];
        for (const p of order) {
          const last = groups[groups.length - 1];
          if (last && last[0].score === p.score && Math.abs(tm(last[0]) - tm(p)) < 0.05) last.push(p); else groups.push([p]);
        }
        const w = order[0];
        if (w) {
          if (w.jelly && w.jelly.celebrate) w.jelly.celebrate();
          const s = balls.find((q) => q.p === w);
          if (s) { s.emote = 'Чемпион лунок!'; s.emoteT = 9; G.burst('confetti', s.jx, s.jy - 40, { n: 50, power: 0.9 }); }
          winText = w.name + ' — лучший игрок в горошину!';
        }
        G.status('');
        G.sfx('whistle', { vol: 0.6 });
        G.finish(groups);
      },

      draw(ctx) {
        ctx.save();
        ctx.scale(1 / Z, 1 / Z);
        drawBg(ctx);
        drawMills(ctx);
        // флажок над лункой
        const fx = H.cup.x, fy = H.cup.y, wv = Math.sin(clock * 5) * 5;
        ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(fx + 4, fy - 6); ctx.lineTo(fx + 4, fy - 96); ctx.stroke();
        ctx.lineWidth = 3.5; ctx.strokeStyle = '#E2B07A'; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(fx + 8, fy - 96); ctx.quadraticCurveTo(fx + 32, fy - 90 + wv, fx + 58, fy - 80 + wv); ctx.lineTo(fx + 8, fy - 64); ctx.closePath();
        ctx.fillStyle = '#D7263D'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        D.text(ctx, String(holeNo), fx + 24, fy - 79 + wv * 0.4, { size: 20, color: '#FFF' });
        const list = balls.slice().sort((a, b) => a.jy - b.jy);
        for (const s of list) G.drawJelly(ctx, s.p, { emote: s.emoteT > 0 ? s.emote : null });
        for (const s of balls) drawAim(ctx, s);
        for (const s of balls) if (!s.sunk) drawBall(ctx, s);
        ctx.restore();
        // таймер поля
        const left = Math.max(0, Math.ceil(Math.min(doneT >= 0 ? doneT : HOLE_T - holeT, HOLE_T - holeT, G.left)));
        const last = G.left <= 9 || G.left - (HOLE_T - holeT) <= 9;
        const t = 'Поле ' + holeNo + ': ещё ' + (last ? Math.ceil(G.left) : left) + ' с' + (dbl() ? '  ×2' : '');
        D.panel(ctx, 1200, 18, 340, 40, { r: 12, fill: dbl() ? '#FFE14D' : '#FFF8E7', lw: 3, shadow: false });
        D.text(ctx, t, 1370, 39, { size: 24, font: 'hand' });
        if (waitT > 0 && holeNo > 1) D.text(ctx, H.name + '!', 800, 450, { size: 84, color: '#FFE14D', outline: 16 });
        if (winText && G.frozen) D.text(ctx, winText, 800, 130, { size: 40, color: '#FFE14D', outline: 10 });
      },

      destroy() { if (bg) { bg.width = bg.height = 0; bg = null; } balls = []; H = null; },
    };
  },
});
