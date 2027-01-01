/* Мини-игра «Одной лакрицей»: напарники связаны тянущейся лакричной верёвкой и ею, как неводом, сгребают горох в свою миску.
   Верёвка — цепочка точек (verlet, шаг 1/120): тянется только на растяжение, поэтому на ходу сама выгибается мешком. */
ZH.registerGame({
  id: 'tied',
  name: 'Одной лакрицей',
  goal: 'Вы с напарником связаны лакрицей. Разойдитесь пошире и вдвоём загребите горох в свою миску!',
  controls: 'Джойстик — бег · «Рывок» — толкнуть чужих и уронить их верёвку · «Подтянуть» — дёрнуть напарника к себе · Верёвка гребёт, только когда тянете её к своей миске',
  pad: { layout: 'move', a: 'Рывок', b: 'Подтянуть', about: 'Верёвкой сгребай горох в свою миску. Вишня даёт 3, перчинка отнимает. «Рывок» роняет чужую верёвку.' },
  time: 90, team: true,
  maps: [{ id: 'cloth', name: 'Скатерть' }, { id: 'salt', name: 'Солонки' }],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2, N = G.players.length, SALT = G.map === 'salt';
    const X0 = 40, Y0 = 96, X1 = 1560, Y1 = 846, CX = 800, CY = 471, CORNER = 90;
    const R = N > 6 ? 34 : 38, H = 1 / 120, NP = 14, BR = 72;
    const NT = N < 4 ? N : Math.floor(N / 2);
    const LEN = NT > 2 ? 390 : 440;
    const STYLE = [
      { name: 'Клубника', col: '#FF4F79', light: '#FFC2D2' }, { name: 'Черника', col: '#4D6BFE', light: '#C6D0FF' },
      { name: 'Лайм', col: '#5FBF2F', light: '#D6F2BE' }, { name: 'Апельсин', col: '#FF8A1F', light: '#FFD9B0' },
    ];
    // миски чуть отступают от бортика: мешок верёвки должен доехать до середины миски
    const SPOTS = NT <= 2 ? [[230, CY], [1370, CY]]
      : NT === 3 ? [[240, 280], [1360, 280], [CX, 700]]
      : [[250, 265], [1350, 265], [250, 677], [1350, 677]];
    const TYPES = {
      pea: { r: 13, pts: 1, col: '#7ED04B' },
      berry: { r: 14, pts: 1, col: '#7B5BD6' },
      cherry: { r: 23, pts: 3, col: '#D7263D' },
      pepper: { r: 15, pts: -1, col: '#E8321E' },
      gold: { r: 46, pts: 8, col: '#FFD23F' },
    };
    const shakers = SALT ? [[CX, CY, 56], [500, 300, 40], [1100, 642, 40], [1100, 300, 40], [500, 642, 40]].map((a) => ({ x: a[0], y: a[1], r: a[2] })) : [];
    const solids = shakers.slice();
    const T = ZH.topdown(G, { x0: X0, y0: Y0, x1: X1, y1: Y1, r: R, speed: 330, solids });

    /* ---------- команды ---------- */
    const TT = STYLE.slice(0, NT).map((s, i) => ({ i, name: s.name, col: s.col, light: s.light, members: [], score: 0, bump: 0, bx: SPOTS[i][0], by: SPOTS[i][1], br: BR, got: [], plan: null }));
    const shift = (Math.random() * Math.max(1, NT)) | 0;   // кому достанется тройка — случай
    G.players.forEach((p, i) => { const t = TT[(i + shift) % NT]; p.data.team = t.i; p.data.n = t.members.length; t.members.push(p); });

    const ropes = [];
    let peas = [], drops = [], clock = 0, acc = 0, sackT = 3, sayT = 0, gold = null, goldSaid = false, layer = null, layerK = 0;
    const tally = { made: 0, taken: 0, byRope: 0, byBody: 0 };
    const say = (s, t) => { G.status(s); sayT = t || 2; };

    function makeRope(t, a, b, len) {
      const q = { team: t, a, b, len, x: new Float64Array(NP), y: new Float64Array(NP), px: new Float64Array(NP), py: new Float64Array(NP), slack: 0, safe: 0, d: 0, ax: a.x, ay: a.y, bx: b.x, by: b.y };
      for (let i = 0; i < NP; i++) { const k = i / (NP - 1); q.x[i] = q.px[i] = a.x + (b.x - a.x) * k; q.y[i] = q.py[i] = a.y + (b.y - a.y) * k; }
      return q;
    }

    /* ---------- стол ---------- */
    // точку радиуса r держим на столе; углы скруглены, чтобы там ничего не застревало
    function inside(o, r) {
      let x = G.clamp(o.x, X0 + r, X1 - r), y = G.clamp(o.y, Y0 + r, Y1 - r);
      const cx = x < X0 + CORNER ? X0 + CORNER : x > X1 - CORNER ? X1 - CORNER : null;
      const cy = y < Y0 + CORNER ? Y0 + CORNER : y > Y1 - CORNER ? Y1 - CORNER : null;
      if (cx != null && cy != null) {
        const l = Math.hypot(x - cx, y - cy), m = CORNER - r;
        if (l > m) { x = cx + (x - cx) / l * m; y = cy + (y - cy) / l * m; }
      }
      o.x = x; o.y = y;
    }
    const clampX = (x) => G.clamp(x, X0 + R, X1 - R), clampY = (y) => G.clamp(y, Y0 + R, Y1 - R);

    /* ---------- горох ---------- */
    function add(type, x, y, vx, vy) {
      const k = TYPES[type], o = { type, r: k.r, x, y, vx: vx || 0, vy: vy || 0, rot: Math.random() * TAU, rope: -9, roped: null };
      inside(o, o.r); peas.push(o); tally.made++;
      return o;
    }
    function freeSpot() {
      let best = null, bs = -1e9;
      for (let i = 0; i < 30; i++) {
        const x = G.rand(260, 1340), y = G.rand(Y0 + 120, Y1 - 120);
        if (shakers.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 80) || TT.some((t) => Math.hypot(t.bx - x, t.by - y) < 260)) continue;
        // не на голову игрокам и не в кучу; от всех мисок примерно поровну
        const near = TT.reduce((m, t) => Math.min(m, Math.hypot(t.bx - x, t.by - y)), 1e9), far = TT.reduce((m, t) => Math.max(m, Math.hypot(t.bx - x, t.by - y)), 0);
        let s = -(far - near) * 0.5 + Math.random() * 400;
        for (const p of G.players) if (Math.hypot(p.data.x - x, p.data.y - y) < 130) s -= 200;
        for (const o of peas) if (Math.hypot(o.x - x, o.y - y) < 120) s -= 25;
        for (const q of drops) if (Math.hypot(q.x - x, q.y - y) < 220) s -= 600;
        if (s > bs) { bs = s; best = { x, y }; }
      }
      return best || { x: CX + G.rand(-200, 200), y: CY + G.rand(-200, 200) };
    }
    function pile(x, y) {
      const n = 7 + NT;
      const cherry = Math.random() < 0.55 ? 1 : 0, pepper = Math.random() < 0.45 ? 1 : 0, berry = Math.random() < 0.6;
      for (let i = 0; i < n + cherry + pepper; i++) {
        const type = i < cherry ? 'cherry' : i < cherry + pepper ? 'pepper' : berry && i % 3 === 0 ? 'berry' : 'pea';
        const a = i * 2.4, r = 14 * Math.sqrt(i) + 4;
        add(type, x + Math.cos(a) * r, y + Math.sin(a) * r, Math.cos(a) * 60, Math.sin(a) * 60);
      }
      G.burst('dust', x, y, { n: 10, power: 0.8 }); G.sfx('splat', { vol: 0.3, pitch: 1.5 });
    }

    function capture(o, t) {
      const pts = TYPES[o.type].pts;
      t.score = Math.max(0, t.score + pts); t.bump = 1; tally.taken++;
      if (clock - o.rope < 1.5) tally.byRope += pts; else tally.byBody += pts;
      if (t.got.length > 26) t.got.shift();
      t.got.push({ c: TYPES[o.type].col, x: G.rand(-36, 36), y: G.rand(-30, 30), r: Math.min(16, o.r * 0.7) });
      for (const p of t.members) p.score = t.score;
      G.popup((pts > 0 ? '+' : '') + pts, t.bx + G.rand(-55, 55), t.by - t.br + G.rand(-22, 14), pts < 0 ? '#D7263D' : pts > 1 ? '#C47A00' : '#1E9E8F');
      if (pts < 0) { G.sfx('sizzle', { vol: 0.35 }); for (const p of t.members) G.buzz(p, 120); }
      else if (o.type === 'gold') {
        G.sfx('goal', { vol: 0.8 }); G.shake(10); say(t.name + ': золотая вишня в миске!', 2.4);
        G.burst('confetti', t.bx, t.by - 30, { n: 60, power: 1, colors: [t.col, t.light, '#FFE14D'] });
        for (const p of t.members) { if (p.jelly) p.jelly.celebrate(); G.buzz(p, 300); }
      } else {
        G.sfx('plop', { vol: 0.45, pitch: 0.9 + Math.random() * 0.4 });
        if (pts > 1) { G.burst('stars', t.bx, t.by, { n: 8, power: 0.6 }); for (const p of t.members) G.buzz(p, 60); }
      }
    }

    /* ---------- физика верёвки и гороха ---------- */
    const tmp = { x: 0, y: 0 };
    function stepRope(q, k) {
      const x = q.x, y = q.y, px = q.px, py = q.py;
      const ax = q.ax + (q.a.x - q.ax) * k, ay = q.ay + (q.a.y - q.ay) * k, bx = q.bx + (q.b.x - q.bx) * k, by = q.by + (q.b.y - q.by) * k;
      for (let i = 1; i < NP - 1; i++) {
        let vx = (x[i] - px[i]) * 0.9, vy = (y[i] - py[i]) * 0.9;
        const v = Math.hypot(vx, vy);
        if (v > 7) { vx *= 7 / v; vy *= 7 / v; }
        px[i] = x[i]; py[i] = y[i];
        x[i] += vx + ((x[i - 1] + x[i + 1]) / 2 - x[i]) * 0.025;
        y[i] += vy + ((y[i - 1] + y[i + 1]) / 2 - y[i]) * 0.025;
      }
      x[0] = px[0] = ax; y[0] = py[0] = ay; x[NP - 1] = px[NP - 1] = bx; y[NP - 1] = py[NP - 1] = by;
      const rest = Math.max(q.len * (q.slack > 0 ? 1.1 : 1), Math.hypot(bx - ax, by - ay) * 1.01) / (NP - 1);
      for (let it = 0; it < 8; it++) {
        if (it & 1) for (const s of shakers) wrapRope(x, y, s);
        for (let j = 0; j < NP - 1; j++) {
          const i = it & 1 ? NP - 2 - j : j, dx = x[i + 1] - x[i], dy = y[i + 1] - y[i], l = Math.hypot(dx, dy);
          if (l <= rest) continue;
          const f = (l - rest) / l, wa = i === 0 ? 0 : i + 1 === NP - 1 ? 1 : 0.5;
          x[i] += dx * f * wa; y[i] += dy * f * wa; x[i + 1] -= dx * f * (1 - wa); y[i + 1] -= dy * f * (1 - wa);
        }
      }
      for (let i = 1; i < NP - 1; i++) {
        tmp.x = x[i]; tmp.y = y[i]; inside(tmp, 8); x[i] = tmp.x; y[i] = tmp.y;
      }
    }
    // солонка держит верёвку отрезками: та огибает её, а не перепрыгивает между точками
    function wrapRope(x, y, s) {
      const m = s.r + 8;
      for (let i = 0; i < NP - 1; i++) {
        const sx = x[i + 1] - x[i], sy = y[i + 1] - y[i];
        const u = G.clamp(((s.x - x[i]) * sx + (s.y - y[i]) * sy) / (sx * sx + sy * sy || 1), 0, 1);
        const dx = x[i] + sx * u - s.x, dy = y[i] + sy * u - s.y, d = Math.hypot(dx, dy) || 0.01;
        if (d >= m) continue;
        const k = Math.min(m - d, 5) / d;
        if (i > 0) { x[i] += dx * k; y[i] += dy * k; }
        if (i < NP - 2) { x[i + 1] += dx * k; y[i + 1] += dy * k; }
      }
    }
    // горошину проверяем по отрезкам, а не по точкам: между точками она не проскочит
    function ropeVsPea(q, o) {
      const x = q.x, y = q.y, m = o.r + 8, heavy = o.type === 'gold';
      const taut = heavy ? G.clamp((q.d / q.len - 0.68) / 0.18, 0, 1) : 1;
      for (let i = 0; i < NP - 1; i++) {
        const ax = x[i], ay = y[i], sx = x[i + 1] - ax, sy = y[i + 1] - ay;
        const u = G.clamp(((o.x - ax) * sx + (o.y - ay) * sy) / (sx * sx + sy * sy || 1), 0, 1);
        const dx = o.x - ax - sx * u, dy = o.y - ay - sy * u, d2 = dx * dx + dy * dy;
        if (d2 >= m * m) continue;
        // пока верёвку тянут прочь от своей миски, горох перекатывается через неё: так и заводят невод за кучку
        if (!heavy) {
          const t = TT[q.team], bx = t.bx - o.x, by = t.by - o.y;
          const vx = (x[i] - q.px[i]) * (1 - u) + (x[i + 1] - q.px[i + 1]) * u, vy = (y[i] - q.py[i]) * (1 - u) + (y[i + 1] - q.py[i + 1]) * u;
          if ((vx * bx + vy * by) / (Math.hypot(bx, by) || 1) < -60 * H) continue;
        }
        const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, pen = m - d;
        const give = heavy ? 1 - taut : o.type === 'cherry' ? 0.2 : 0.08;   // сколько уступает сама верёвка
        const wa = (1 - u) * give * pen, wb = u * give * pen;
        if (i > 0) { x[i] -= nx * wa; y[i] -= ny * wa; }
        if (i < NP - 2) { x[i + 1] -= nx * wb; y[i + 1] -= ny * wb; }
        const push = pen * (heavy ? taut * 0.5 : 1 - give);
        o.x += nx * push; o.y += ny * push;
        const rvx = ((x[i] - q.px[i]) * (1 - u) + (x[i + 1] - q.px[i + 1]) * u) / H, rvy = ((y[i] - q.py[i]) * (1 - u) + (y[i + 1] - q.py[i + 1]) * u) / H;
        const gap = (rvx - o.vx) * nx + (rvy - o.vy) * ny;
        if (gap > 0 && push > 0) { const g = Math.min(gap, 700) * (heavy ? taut * 0.25 : 1); o.vx += nx * g; o.vy += ny * g; }
        if (push > 0.05) { o.rope = clock; o.roped = q.team; }
      }
    }
    function stepPeas() {
      const fr = Math.exp(-3.4 * H), frG = Math.exp(-7 * H);
      for (const o of peas) {
        const k = o === gold ? frG : fr;
        o.vx *= k; o.vy *= k;
        const v = Math.hypot(o.vx, o.vy), vm = o === gold ? 240 : 720;
        if (v > vm) { o.vx *= vm / v; o.vy *= vm / v; }
        // от бортика скатывается сама, чтобы было чем подцепить
        const e = o.r + 46;
        if (o.x < X0 + e) o.vx += 130 * H; else if (o.x > X1 - e) o.vx -= 130 * H;
        if (o.y < Y0 + e) o.vy += 130 * H; else if (o.y > Y1 - e) o.vy -= 130 * H;
        o.x += o.vx * H; o.y += o.vy * H; o.rot += v * H / o.r;
      }
      for (let i = 0; i < peas.length; i++) {
        const a = peas[i];
        for (let j = i + 1; j < peas.length; j++) {
          const b = peas[j], m = a.r + b.r, dx = b.x - a.x, dy = b.y - a.y;
          if (dx >= m || dx <= -m || dy >= m || dy <= -m) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 >= m * m) continue;
          const d = Math.sqrt(d2) || 0.01, nx = d2 ? dx / d : 1, ny = d2 ? dy / d : 0, pen = (m - d) * 0.5;
          const wa = a === gold ? 0.04 : b === gold ? 0.96 : b.r * b.r / (a.r * a.r + b.r * b.r);
          a.x -= nx * pen * wa; a.y -= ny * pen * wa; b.x += nx * pen * (1 - wa); b.y += ny * pen * (1 - wa);
          const rv = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (rv > 0) { a.vx -= nx * rv * wa; a.vy -= ny * rv * wa; b.vx += nx * rv * (1 - wa); b.vy += ny * rv * (1 - wa); }
        }
      }
      // желейки и зефирки пихают горох еле-еле: телом много не сгребёшь
      for (const t of TT) for (const a of t.bodies) {
        for (const o of peas) {
          if (o === gold) continue;
          const m = R * 0.75 + o.r, dx = o.x - a.x, dy = o.y - a.y;
          if (dx >= m || dx <= -m || dy >= m || dy <= -m) continue;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d >= m) continue;
          const nx = dx / d, ny = dy / d;
          o.x += nx * (m - d) * 0.05; o.y += ny * (m - d) * 0.05;
          const gap = (a.vx * nx + a.vy * ny) * 0.4 - (o.vx * nx + o.vy * ny);
          if (gap > 0) { o.vx += nx * gap * 0.12; o.vy += ny * gap * 0.12; }
        }
      }
      for (const q of ropes) {
        if (q.slack > 0) continue;
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (let i = 0; i < NP; i++) { x0 = Math.min(x0, q.x[i]); x1 = Math.max(x1, q.x[i]); y0 = Math.min(y0, q.y[i]); y1 = Math.max(y1, q.y[i]); }
        for (const o of peas) { const m = o.r + 8; if (o.x > x0 - m && o.x < x1 + m && o.y > y0 - m && o.y < y1 + m) ropeVsPea(q, o); }
      }
      for (let i = peas.length - 1; i >= 0; i--) {
        const o = peas[i];
        for (const s of shakers) {
          const dx = o.x - s.x, dy = o.y - s.y, d = Math.hypot(dx, dy) || 0.01, m = s.r + o.r;
          if (d >= m) continue;
          o.x = s.x + dx / d * m; o.y = s.y + dy / d * m;
          const vn = (o.vx * dx + o.vy * dy) / d;
          if (vn < 0) { o.vx -= dx / d * vn * 1.5; o.vy -= dy / d * vn * 1.5; }
        }
        inside(o, o.r);
        for (const t of TT) {
          const dx = t.bx - o.x, dy = t.by - o.y, d = Math.hypot(dx, dy);
          if (d > t.br + 14) continue;
          if (d < t.br - (o === gold ? 24 : 4)) { peas.splice(i, 1); if (o === gold) dropGold(); capture(o, t); break; }
          o.vx += dx / (d || 1) * 260 * H; o.vy += dy / (d || 1) * 260 * H;   // за край миски закатывается сама
        }
      }
    }
    function dropGold() { const i = solids.indexOf(gold); if (i >= 0) solids.splice(i, 1); gold = null; }

    /* ---------- связка ---------- */
    // натянулась — тянет обоих; зефир тяжёлый, его сдвинуть труднее
    function tension(dt) {
      for (const q of ropes) {
        const a = q.a, b = q.b, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
        q.d = l; q.slack -= dt; q.safe -= dt;
        const lim = q.len * (q.slack > 0 ? 1.45 : 1);   // провисшая тоже не бесконечная
        if (l <= lim) continue;
        const ex = l - lim, over = Math.max(0, l - q.len * 1.25);
        const move = Math.min(dt * 900, ex * (1 - Math.pow(0.92, dt * 120)) + over * Math.min(0.5, dt * 6));   // после провисания стягивается без рывка
        const wa = a.zef ? 0.25 : b.zef ? 0.75 : 0.5, nx = dx / l, ny = dy / l;
        a.x += nx * move * wa; a.y += ny * move * wa; b.x -= nx * move * (1 - wa); b.y -= ny * move * (1 - wa);
        // гасим разбег врозь
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv > 0) { const k = Math.min(1, dt * 4) * rv; a.vx += nx * k * wa; a.vy += ny * k * wa; b.vx -= nx * k * (1 - wa); b.vy -= ny * k * (1 - wa); }
      }
    }
    function cutRopes() {
      for (const p of G.players) {
        const d = p.data;
        if (!(d.hit > 0)) continue;
        for (const q of ropes) {
          if (q.team === d.team || q.slack > 0 || q.safe > 0) continue;
          for (let i = 0; i < NP - 1; i++) {
            const ax = q.x[i], ay = q.y[i], sx = q.x[i + 1] - ax, sy = q.y[i + 1] - ay;
            const u = G.clamp(((d.x - ax) * sx + (d.y - ay) * sy) / (sx * sx + sy * sy || 1), 0, 1);
            if (Math.hypot(d.x - ax - sx * u, d.y - ay - sy * u) > R * 0.8) continue;
            q.slack = 1.5; q.safe = 3.5;
            G.popup('Уронили!', d.x, d.y - 70, '#D7263D'); G.sfx('wobble', { vol: 0.6 }); G.burst('stars', d.x, d.y, { n: 7, power: 0.6 }); G.shake(4);
            for (const m of TT[q.team].members) G.buzz(m, 160);
            break;
          }
        }
      }
    }

    /* ---------- боты и зефир ---------- */
    // держаться сбоку от ведущего, поперёк его хода: так верёвка остаётся развёрнутой
    function followPoint(t, lead, a, gap) {
      const h = lead.data || lead, off = a.n - h.n, nx = -h.hy, ny = h.hx;
      const s = (a.x - h.x) * nx * off + (a.y - h.y) * ny * off >= 0 ? 1 : -1;
      return { x: clampX(h.x + nx * s * off * gap + h.vx * 0.12), y: clampY(h.y + ny * s * off * gap + h.vy * 0.12) };
    }
    function heading(a, dt) {
      const v = Math.hypot(a.vx, a.vy);
      if (a.hx == null) { a.hx = a.x < CX ? 1 : -1; a.hy = 0; }
      if (v < 90) return;
      // важна только ось хода: развернулся назад — напарник не обегает кругом
      const w = a.vx * a.hx + a.vy * a.hy < 0 ? -v : v;
      const k = Math.min(1, dt * 3.5), x = a.hx + (a.vx / w - a.hx) * k, y = a.hy + (a.vy / w - a.hy) * k, l = Math.hypot(x, y) || 1;
      a.hx = x / l; a.hy = y / l;
    }
    function moveZef(t, dt) {
      const z = t.zef, p = t.members[0], d = p.data;
      const g = t.plan ? planPoint(t, t.plan, z) : followPoint(t, p, z, t.len * 0.74), dx = g.x - z.x, dy = g.y - z.y, l = Math.hypot(dx, dy);
      const moving = Math.hypot(d.vx, d.vy) > 60;
      const sp = l < 14 || !t.plan && !moving && l < 120 ? 0 : Math.min(300, l * 3.4);
      const a = 1 - Math.exp(-5 * dt);
      z.vx += (dx / (l || 1) * sp - z.vx) * a; z.vy += (dy / (l || 1) * sp - z.vy) * a;
      if (z.pull > 0) { z.vx = z.vy = 0; }
      z.x += z.vx * dt; z.y += z.vy * dt;
      for (const s of solids) {
        const qx = z.x - s.x, qy = z.y - s.y, m = Math.hypot(qx, qy) || 1, lim = s.r + R * 0.8;
        if (m < lim) { z.x = s.x + qx / m * lim; z.y = s.y + qy / m * lim; }
      }
      z.x = clampX(z.x); z.y = clampY(z.y);
    }

    // куда сгребать: ценная кучка, до которой недалеко и от которой недалеко до своей миски
    function makePlan(t, L) {
      let cx = 0, cy = 0;
      for (const p of t.members) { cx += p.data.x / t.members.length; cy += p.data.y / t.members.length; }
      let best = null, bs = 0;
      for (const o of peas) {
        if (TYPES[o.type].pts < 0) continue;
        let v = 0, sx = 0, sy = 0, sw = 0;
        for (const q of peas) {
          if (Math.abs(q.x - o.x) > 120 || Math.abs(q.y - o.y) > 120) continue;
          const pts = TYPES[q.type].pts;
          v += pts < 0 ? -1.5 : pts;
          if (pts > 0) { sx += q.x * pts; sy += q.y * pts; sw += pts; }
        }
        let s = v / (0.7 + (Math.hypot(o.x - cx, o.y - cy) * 0.6 + Math.hypot(o.x - t.bx, o.y - t.by)) / 500);
        if (TT.some((u) => u !== t && u.plan && Math.hypot(u.plan.cx - o.x, u.plan.cy - o.y) < 150)) s *= 0.7;
        s *= 1 + (Math.random() - 0.5) * (1.8 - 1.7 * L);
        if (s > bs) { bs = s; best = o === gold ? { x: o.x, y: o.y, gold: true } : { x: sx / sw, y: sy / sw }; }
      }
      if (!best) best = { x: CX + G.rand(-250, 250), y: CY + G.rand(-180, 180) };
      let ux = t.bx - best.x, uy = t.by - best.y;
      const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
      const gp = best.gold ? 0.9 : 0.55 + 0.25 * L, deep = t.len / 2 * Math.sqrt(1 - gp * gp);   // на сколько провисает мешок
      const back = deep + 60, nx = -uy, ny = ux;
      let side = 0;
      for (const p of t.members) side += ((p.data.x - cx) * nx + (p.data.y - cy) * ny) * (p.data.n - (t.bodies.length - 1) / 2);
      return { cx: best.x, cy: best.y, ux, uy, side: side < 0 ? -1 : 1, x: best.x - ux * back, y: best.y - uy * back, go: true, t: 0, gold: !!best.gold, gap: gp, past: deep + 20 };
    }
    function planPoint(t, pl, p) {
      const off = ((p.data || p).n - (t.bodies.length - 1) / 2) * pl.side, gap = t.len * pl.gap * (t.bodies.length === 3 ? 0.72 : 1);
      return { x: clampX(pl.x - pl.uy * off * gap), y: clampY(pl.y + pl.ux * off * gap) };
    }
    function think(t, dt) {
      const L = G.level, bots = t.members.filter((p) => p.bot || p.offline || G.demo);
      if (!bots.length) { t.plan = null; return; }
      // живой напарник рулит — боты подстраиваются
      t.lead = t.members.find((p) => !bots.includes(p) && p.data.still < 2.2) || null;
      for (const p of t.members) p.data.tow = null;
      if (t.lead) { t.plan = null; return; }
      let pl = t.plan;
      if (!pl || pl.t > 9) pl = t.plan = makePlan(t, L);
      pl.t += dt;
      // напарник застыл — тащим его на лакрице на его место
      for (const p of t.members) if (!bots.includes(p) && p.data.still > 2.2) p.data.tow = planPoint(t, pl, p);
      let worst = 0;
      for (const p of bots) { const g = planPoint(t, pl, p); worst = Math.max(worst, Math.hypot(g.x - p.data.x, g.y - p.data.y)); }
      if (pl.go) {
        if (worst < 60 + 60 * (1 - L) || pl.t > 3.6) pl.go = false;
      } else {
        const v = (150 + 110 * L) * (worst > (t.bodies.length === 3 ? 200 : 130) ? 0.35 : 1) * (pl.gold ? 0.7 : 1);
        pl.x += pl.ux * v * dt; pl.y += pl.uy * v * dt;
        if ((pl.x - t.bx) * pl.ux + (pl.y - t.by) * pl.uy > pl.past) t.plan = null;
      }
    }

    function bot(p, dt) {
      const d = p.data, L = G.level, inp = p.inp, t = TT[d.team];
      inp.a = inp.b = false;
      if (d.stun > 0) { inp.x = inp.y = 0; return; }
      d.dawdle -= dt;
      if (Math.random() < dt * (1 - L) * 0.5) d.dawdle = G.rand(0.3, 0.9);
      let g = null, k = 0.68 + 0.32 * L;
      if (t.lead) {
        const h = t.lead.data;
        g = followPoint(t, t.lead, d, t.len * (0.62 + 0.14 * L));
        const dist = Math.hypot(g.x - d.x, g.y - d.y);
        T.steer(p, g.x, g.y, Math.min(1, dist / 90), dt);
        // подмешиваем ход напарника, чтобы не отставать
        inp.x += h.vx / T.speed * L; inp.y += h.vy / T.speed * L;
        const l = Math.hypot(inp.x, inp.y);
        if (l > 1) { inp.x /= l; inp.y /= l; }
      } else if (t.plan) {
        g = planPoint(t, t.plan, p);
        const dist = Math.hypot(g.x - d.x, g.y - d.y);
        T.steer(p, g.x, g.y, k * Math.min(1, dist / (t.plan.go ? 60 : 45)), dt);
        if (d.dawdle > 0) inp.x = inp.y = 0;
      }
      // напарник отстал или заснул — дёргаем
      if (d.pullCd <= 0 && !t.lead) {
        const far = ropes.some((q) => q.team === t.i && (q.a === d || q.b === d) && q.d > q.len * (t.members.some((m) => m.data.still > 2.2) ? 0.95 : 1.12));
        if (far && Math.random() < dt * (1 + 3 * L)) inp.b = true;
      }
      if (d.dashCd <= 0 && Math.random() < dt * (0.15 + 1.1 * L)) {
        for (const q of ropes) {
          if (q.team === d.team || q.slack > 0 || q.safe > 0) continue;
          const m = NP >> 1, x = q.x[m], y = q.y[m];
          if (Math.hypot(x - d.x, y - d.y) < 150) { T.dirTo(p, x, y); inp.a = true; inp.x = d.dx; inp.y = d.dy; break; }
        }
      }
    }

    function order() {
      const out = [];
      let last = null;
      for (const t of TT.slice().sort((a, b) => b.score - a.score)) {
        if (t.score === last) out[out.length - 1].push(...t.members); else out.push(t.members.slice());
        last = t.score;
      }
      return out;
    }

    function animAll(dt) {
      for (const p of G.players) T.anim(p, dt);
      for (const t of TT) if (t.zef) { const z = t.zef; z.bob += dt * (2 + Math.hypot(z.vx, z.vy) / 40); }
    }

    /* ---------- рисование ---------- */
    function paintLayer(c) {
      c.lineJoin = c.lineCap = 'round';
      const rr = (x, y, w, h, r) => D.rr(c, x, y, w, h, r);
      rr(X0 - 14, Y0 - 2, X1 - X0 + 28, Y1 - Y0 + 26, CORNER + 14); c.fillStyle = 'rgba(43,26,61,0.3)'; c.fill();
      rr(X0 - 14, Y0 - 14, X1 - X0 + 28, Y1 - Y0 + 28, CORNER + 14); c.fillStyle = '#C98B55'; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
      rr(X0, Y0, X1 - X0, Y1 - Y0, CORNER); c.fillStyle = '#FFF4DC'; c.fill(); c.stroke();
      c.save(); rr(X0, Y0, X1 - X0, Y1 - Y0, CORNER); c.clip();
      c.fillStyle = 'rgba(46,196,182,0.13)';
      for (let x = X0 + 30; x < X1; x += 128) c.fillRect(x, Y0, 64, Y1 - Y0);
      for (let y = Y0 + 20; y < Y1; y += 128) c.fillRect(X0, y, X1 - X0, 64);
      c.setLineDash([12, 14]); c.lineWidth = 3; c.strokeStyle = 'rgba(43,26,61,0.22)'; rr(X0 + 22, Y0 + 22, X1 - X0 - 44, Y1 - Y0 - 44, CORNER - 20); c.stroke(); c.setLineDash([]);
      c.restore();
      for (const t of TT) {
        const BR = t.br;
        c.beginPath(); c.arc(t.bx + 5, t.by + 9, BR + 14, 0, TAU); c.fillStyle = 'rgba(43,26,61,0.25)'; c.fill();
        c.beginPath(); c.arc(t.bx, t.by, BR + 14, 0, TAU); c.fillStyle = t.col; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
        c.beginPath(); c.arc(t.bx, t.by, BR - 4, 0, TAU); c.fillStyle = t.light; c.fill(); c.lineWidth = 4; c.stroke();
        c.strokeStyle = '#FFF'; c.lineWidth = 6; c.beginPath(); c.arc(t.bx, t.by, BR + 5, 3.5, 4.5); c.stroke();
      }
      for (const s of shakers) {
        c.beginPath(); c.arc(s.x + 7, s.y + 11, s.r, 0, TAU); c.fillStyle = 'rgba(43,26,61,0.28)'; c.fill();
        c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fillStyle = '#FFF'; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
        c.beginPath(); c.arc(s.x, s.y, s.r * 0.7, 0, TAU); c.fillStyle = '#CFC7DA'; c.fill(); c.lineWidth = 4; c.stroke();
        c.fillStyle = INK;
        for (let k = 0; k < 7; k++) { const a = k * TAU / 6, m = k === 6 ? 0 : s.r * 0.4; c.beginPath(); c.arc(s.x + Math.cos(a) * m, s.y + Math.sin(a) * m, 4.5, 0, TAU); c.fill(); }
      }
    }
    function drawLayer(ctx) {
      const k = Math.min(1.6, Math.max(0.4, ctx.getTransform().a || 1));
      if (!layer || Math.abs(k - layerK) > 0.05) {
        layerK = k;
        if (!layer) layer = document.createElement('canvas');
        layer.width = 1600 * k; layer.height = 900 * k;
        const c = layer.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); paintLayer(c);
      }
      ctx.drawImage(layer, 0, 0, 1600, 900);
    }

    function drawRope(ctx, q) {
      const t = TT[q.team], x = q.x, y = q.y, down = q.slack > 0;
      const path = (dy) => {
        ctx.beginPath(); ctx.moveTo(x[0], y[0] + dy);
        for (let i = 1; i < NP - 1; i++) ctx.quadraticCurveTo(x[i], y[i] + dy, (x[i] + x[i + 1]) / 2, (y[i] + y[i + 1]) / 2 + dy);
        ctx.lineTo(x[NP - 1], y[NP - 1] + dy);
      };
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.globalAlpha = down ? 0.45 : 1;
      if (!down) { path(9); ctx.lineWidth = 15; ctx.strokeStyle = 'rgba(43,26,61,0.2)'; ctx.stroke(); }
      const thin = down ? 0.7 : 1 - G.clamp((q.d / q.len - 1) * 1.4, 0, 0.35);   // растянутая лакрица тоньше
      path(0);
      ctx.lineWidth = 18 * thin; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = 11 * thin; ctx.strokeStyle = t.col; ctx.stroke();
      ctx.setLineDash([4, 13]); ctx.lineWidth = 9 * thin; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      if (down) D.text(ctx, 'провисла', x[NP >> 1], y[NP >> 1] - 24, { size: 24, font: 'hand', color: '#FFF', outline: 6 });
    }

    function drawPea(ctx, o) {
      const r = o.r;
      ctx.fillStyle = 'rgba(43,26,61,0.22)'; ctx.beginPath(); ctx.arc(o.x + 3, o.y + 6, r, 0, TAU); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.lineCap = 'round';
      if (o.type === 'pepper') {
        ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot);
        ctx.beginPath(); ctx.moveTo(-r, -r * 0.55); ctx.quadraticCurveTo(r * 0.5, -r * 1.1, r * 1.5, r * 0.5); ctx.quadraticCurveTo(r * 0.1, r * 0.35, -r, r * 0.55); ctx.closePath();
        ctx.fillStyle = TYPES.pepper.col; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r, 0); ctx.quadraticCurveTo(-r * 1.4, -r * 0.2, -r * 1.5, -r * 0.8); ctx.lineWidth = 7; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = '#6CC24A'; ctx.stroke();
        ctx.restore();
        return;
      }
      ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.fillStyle = TYPES[o.type].col; ctx.fill(); ctx.lineWidth = o === gold ? 5 : 3; ctx.stroke();
      if (o.type === 'cherry' || o === gold) {
        ctx.beginPath(); ctx.moveTo(o.x, o.y - r * 0.6); ctx.quadraticCurveTo(o.x + 3, o.y - r * 1.4, o.x + r * 0.7, o.y - r * 1.55); ctx.lineWidth = 4; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(o.x + r * 1.05, o.y - r * 1.5, r * 0.45, r * 0.24, 0.3, 0, TAU); ctx.fillStyle = '#6CC24A'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
      } else if (o.type === 'berry') {
        const x = o.x + Math.cos(o.rot) * r * 0.4, y = o.y + Math.sin(o.rot) * r * 0.4;
        ctx.beginPath(); ctx.arc(x, y, 3.5, 0, TAU); ctx.fillStyle = INK; ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(o.x - r * 0.34, o.y - r * 0.36, r * 0.25, 0, TAU); ctx.fill();
      if (o === gold) {
        D.text(ctx, '+' + TYPES.gold.pts, o.x, o.y + 4, { size: 30, color: '#FFF', outline: 7 });
        ctx.lineWidth = 5; ctx.strokeStyle = '#E39A00'; ctx.beginPath();
        for (let k = 0; k < 6; k++) { const a = clock * 1.3 + k * TAU / 6; ctx.moveTo(o.x + Math.cos(a) * (r + 10), o.y + Math.sin(a) * (r + 10)); ctx.lineTo(o.x + Math.cos(a) * (r + 22), o.y + Math.sin(a) * (r + 22)); }
        ctx.stroke();
      }
    }

    function drawZef(ctx, t) {
      const z = t.zef, w = R * 1.75, h = R * 1.5, s = 1 + Math.sin(z.bob) * 0.05;
      ctx.save(); ctx.translate(z.x, z.y + R * 0.75); ctx.scale(1 / s, s);
      D.rr(ctx, -w / 2, -h, w, h, R * 0.55); ctx.fillStyle = '#FFF'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      D.rr(ctx, -w / 2 + 6, -h * 0.4, w - 12, h * 0.4 - 6, 10); ctx.fillStyle = t.light; ctx.fill();
      ctx.fillStyle = INK;
      const ex = G.clamp(z.vx / 60, -4, 4);
      for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(k * w * 0.18 + ex, -h * 0.6, 5, 0, TAU); ctx.fill(); }
      ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(ex, -h * 0.5, 7, 0.3, Math.PI - 0.3); ctx.stroke();
      ctx.restore();
      D.text(ctx, 'Зефир', z.x, z.y - R * 1.15, { size: 20, font: 'hand', color: '#FFF', outline: 5 });
    }

    function drawBadge(ctx, t) {
      const n = t.members.length, w = 74 + n * 40, up = t.by > CY + 60;
      const x = t.bx, y = up ? t.by - t.br - 44 : t.by + t.br + 44;
      const k = 1 + 0.25 * Math.max(0, t.bump);
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
      // кто-то зашёл под табличку — просвечивает
      if (t.bodies && TT.some((u) => u.bodies.some((a) => Math.abs(a.x - x) < w / 2 + R * 0.6 && a.y - y > -30 && a.y - y < R * 2))) ctx.globalAlpha = 0.45;
      D.panel(ctx, -w / 2, -26, w, 52, { r: 16, fill: t.light, lw: 4, shadow: false });
      t.members.forEach((p, i) => D.portrait(ctx, p.look, -w / 2 + 26 + i * 40, 0, 40, clock));
      D.text(ctx, String(t.score), w / 2 - 34, 2, { size: 34 });
      ctx.restore();
    }
    // в начале — чья миска
    function drawHints(ctx) {
      if (G.time > 5) return;
      const humans = G.players.filter((p) => !p.bot);
      for (const t of TT) {
        const mine = t.members.filter((p) => !p.bot);
        if (!mine.length) continue;
        const up = t.by > CY + 60, dir = up ? -1 : 1, y = t.by + dir * (t.br + 92 + Math.sin(clock * 6) * 9);
        ctx.beginPath(); ctx.moveTo(t.bx, y - dir * 16); ctx.lineTo(t.bx - 26, y + dir * 16); ctx.lineTo(t.bx + 26, y + dir * 16); ctx.closePath();
        ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke();
        const s = humans.length === 1 ? 'Твоя миска' : 'Миска: ' + mine.map((p) => p.name).join(' и ');
        D.text(ctx, s, G.clamp(t.bx, 250, 1350), y + dir * 44, { size: 32, font: 'hand', color: '#FFF', outline: 8 });
      }
    }

    return {
      start() {
        if (G.fx) G.fx.floorY = 2000;
        for (const t of TT) {
          t.len = t.members.length === 3 ? LEN * 0.7 : LEN;
          if (t.members.length === 3) t.br = BR + 11;   // тройке строиться труднее — миска у неё пошире
          let ux = CX - t.bx, uy = CY - t.by;
          const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
          const solo = t.members.length === 1, count = solo ? 2 : t.members.length, gap = t.len * 0.62;
          const at = (i) => ({ x: clampX(t.bx + ux * 150 - uy * (i - (count - 1) / 2) * gap), y: clampY(t.by + uy * 150 + ux * (i - (count - 1) / 2) * gap) });
          t.members.forEach((p, i) => {
            const s = at(i), d = p.data;
            d.face = ux < 0 ? -1 : 1; T.put(p, s.x, s.y);
            Object.assign(d, { stun: 0, hit: 0, pull: 0, pullCd: 0, still: 0, dawdle: 0, tow: null, hx: ux, hy: uy });
            p.score = 0;
          });
          t.zef = null;
          if (solo) { const s = at(1); t.zef = { zef: true, n: 1, x: s.x, y: s.y, vx: 0, vy: 0, pull: 0, bob: Math.random() * 6 }; }
          t.bodies = t.members.map((p) => p.data).concat(t.zef ? [t.zef] : []);
          for (let i = 0; i + 1 < t.bodies.length; i++) ropes.push(makeRope(t.i, t.bodies[i], t.bodies[i + 1], t.len));
        }
        for (let i = 0; i < Math.max(2, NT); i++) { const s = freeSpot(); pile(s.x, s.y); }
        say('Горох в свою миску!', 3);
      },

      idle(dt) { for (const p of G.players) p.data.vx = p.data.vy = 0; animAll(dt); },

      update(dt) {
        clock += dt;
        if (sayT > 0) { sayT -= dt; if (sayT <= 0) G.status(''); }
        for (const t of TT) t.bump = Math.max(0, t.bump - dt * 3);

        // мешок: сначала тень, потом кучка
        sackT -= dt;
        const cap = 20 + NT * 14;
        if (sackT <= 0 && peas.length + drops.length * 10 < cap) {
          const s = freeSpot(); drops.push({ x: s.x, y: s.y, t: 1.3 });
          sackT = (peas.length < 10 ? 1 : 5.4 - NT * 0.7);
        }
        for (let i = drops.length - 1; i >= 0; i--) if ((drops[i].t -= dt) <= 0) { pile(drops[i].x, drops[i].y); drops.splice(i, 1); }
        if (!goldSaid && G.left <= 15) {
          goldSaid = true; gold = add('gold', CX, SALT ? CY - 150 : CY); solids.push(gold);
          say('Золотая вишня! Толкайте натянутой верёвкой', 3.5); G.sfx('fanfare', { vol: 0.45 }); G.burst('ring', gold.x, gold.y, { color: '#FFD23F', radius: 140 });
          for (const t of TT) t.plan = null;
        }

        for (const t of TT) {
          for (const p of t.members) {
            const d = p.data;
            heading(d, dt);
            d.still = Math.hypot(p.inp.x, p.inp.y) > 0.2 || p.inp.a || p.inp.b ? 0 : d.still + dt;
          }
          think(t, dt);
        }
        for (const p of G.players) {
          const d = p.data, t = TT[d.team];
          d.stun -= dt; d.hit -= dt; d.pullCd -= dt;
          if (d.stun > 0) { d.vx *= Math.exp(-4 * dt); d.vy *= Math.exp(-4 * dt); d.dash = 0; d.dashCd -= dt; continue; }
          T.drive(p, dt, t.members.length === 3 ? { speed: 350 } : null);
          if (d.tow && d.still > 2.2) {
            const dx = d.tow.x - d.x, dy = d.tow.y - d.y, l = Math.hypot(dx, dy) || 1, v = Math.min(190, l * 3);
            d.vx = dx / l * v; d.vy = dy / l * v;
          }
          if (p.inp.aPressed && T.dash(p, 820, 0.2, 2.2)) d.hit = 0.24;
          if (p.inp.bPressed && d.pullCd <= 0) {
            d.pullCd = 3;
            for (const m of t.bodies) if (m !== d) { m.pull = 0.32; m.to = d; }
            G.sfx('boing', { vol: 0.45, pitch: 1.3 }); G.popup('Ко мне!', d.x, d.y - 70, '#1E9E8F'); if (p.jelly) p.jelly.squash(0.5);
          }
        }
        for (const t of TT) for (const a of t.bodies) {
          if (!(a.pull > 0)) continue;
          a.pull -= dt;
          const dx = a.to.x - a.x, dy = a.to.y - a.y, l = Math.hypot(dx, dy);
          if (l > R * 3) { a.x += dx / l * 620 * dt; a.y += dy / l * 620 * dt; }
        }
        for (const t of TT) if (t.zef) moveZef(t, dt);
        tension(dt);
        T.step(dt, {
          touch(a, b) {
            const x = a.data, y = b.data;
            if (x.team === y.team) return;
            const hit = x.hit > 0 ? [a, b] : y.hit > 0 ? [b, a] : null;
            if (!hit || hit[1].data.stun > 0) return;
            const p = hit[0].data, q = hit[1].data, l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
            q.vx = (q.x - p.x) / l * 680; q.vy = (q.y - p.y) / l * 680; q.stun = 0.4;
            hit[1].jelly.poke((q.x - p.x) / l, (q.y - p.y) / l, 1); G.sfx('bump', { vol: 0.6 }); G.buzz(hit[1], 140); G.buzz(hit[0], 50);
          },
        });

        const n = Math.floor((acc + dt) / H);
        acc += dt - n * H;
        for (let s = 1; s <= n; s++) {
          for (const q of ropes) stepRope(q, s / n);
          stepPeas();
        }
        if (n) for (const q of ropes) { q.ax = q.a.x; q.ay = q.a.y; q.bx = q.b.x; q.by = q.b.y; }
        cutRopes();
        animAll(dt);
      },

      bot,

      timeUp() {
        const groups = order();
        for (const p of groups[0]) if (p.jelly) p.jelly.celebrate();
        G.status(''); G.sfx('whistle', { vol: 0.6 });
        G.finish(groups);
      },

      draw(ctx) {
        drawLayer(ctx);
        // горох, что уже в мисках
        for (const t of TT) for (const g of t.got) { ctx.beginPath(); ctx.arc(t.bx + g.x, t.by + g.y, g.r, 0, TAU); ctx.fillStyle = g.c; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke(); }
        for (const q of drops) {
          const k = 1 - q.t / 1.3;
          ctx.fillStyle = 'rgba(43,26,61,0.25)'; ctx.beginPath(); ctx.ellipse(q.x, q.y, 30 + 55 * k, (30 + 55 * k) * 0.75, 0, 0, TAU); ctx.fill();
          const y = q.y - 70 - (1 - k) * 90;
          ctx.save(); ctx.translate(q.x, y); ctx.rotate(Math.sin(clock * 14) * 0.08 + Math.max(0, k - 0.65) * 5);
          ctx.beginPath(); ctx.moveTo(-14, -30); ctx.lineTo(14, -30); ctx.quadraticCurveTo(48, 6, 30, 34); ctx.quadraticCurveTo(0, 46, -30, 34); ctx.quadraticCurveTo(-48, 6, -14, -30); ctx.closePath();
          ctx.fillStyle = '#D9B27C'; ctx.fill(); ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-18, -28); ctx.lineTo(18, -28); ctx.lineWidth = 9; ctx.strokeStyle = '#D7263D'; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, 10, 11, 0, TAU); ctx.fillStyle = '#7ED04B'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
          ctx.restore();
        }
        // кольца под ногами — цвет связки
        for (const t of TT) for (const a of t.bodies) {
          ctx.beginPath(); ctx.ellipse(a.x, a.y + R * 0.7, R * 1.2, R * 0.55, 0, 0, TAU);
          ctx.fillStyle = t.col; ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.strokeStyle = t.col; ctx.stroke();
        }
        for (const q of ropes) drawRope(ctx, q);
        for (const o of peas) drawPea(ctx, o);
        const list = T.sorted().map((p) => ({ y: p.data.y, p })).concat(TT.filter((t) => t.zef).map((t) => ({ y: t.zef.y, t }))).sort((a, b) => a.y - b.y);
        const tags = [];
        for (const e of list) {
          if (e.t) drawZef(ctx, e.t);
          else G.drawJelly(ctx, e.p, { tags, emote: e.p.data.stun > 0 ? 'Ой!' : null });
        }
        if (Jelly.drawTags) Jelly.drawTags(ctx, tags);
        for (const t of TT) drawBadge(ctx, t);
        drawHints(ctx);
      },

      destroy() { peas = []; drops = []; if (layer) { layer.width = layer.height = 0; layer = null; } },

      // для проверки на стенде
      peek: () => ({ teams: TT, ropes, peas, tally, gold }),
    };
  },
});
