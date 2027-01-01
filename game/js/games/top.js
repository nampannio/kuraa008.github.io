/* Помощник плоских игр «вид сверху» (не игра): бег, рывок, мебель, толкучка и обход препятствий для ботов.
   const T = ZH.topdown(G, { x0, y0, x1, y1, r, speed, solids: [{ x, y, w, h }, { x, y, r }] }) — прямоугольник задают левым верхним углом, круг — центром. */
ZH.topdown = function (G, o) {
  const T = { x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1, r: o.r || 38, speed: o.speed || 330, solids: o.solids || [], off: (p) => p.out };
  // ближайшая точка препятствия → нормаль и глубина; null — не касается
  function push(s, x, y, r) {
    if (s.gone) return null;
    let dx, dy, d, lim = r;
    if (s.r != null) { dx = x - s.x; dy = y - s.y; lim = r + s.r; }
    else {
      const cx = G.clamp(x, s.x, s.x + s.w), cy = G.clamp(y, s.y, s.y + s.h);
      dx = x - cx; dy = y - cy;
      if (!dx && !dy) {
        const e = [x - s.x, s.x + s.w - x, y - s.y, s.y + s.h - y], m = e.indexOf(Math.min(...e));
        return { nx: m === 0 ? -1 : m === 1 ? 1 : 0, ny: m === 2 ? -1 : m === 3 ? 1 : 0, pen: e[m] + r };
      }
    }
    d = Math.hypot(dx, dy);
    if (d >= lim) return null;
    return d > 1e-6 ? { nx: dx / d, ny: dy / d, pen: lim - d } : { nx: 1, ny: 0, pen: lim };
  }
  T.put = function (p, x, y, spawn) {
    const d = p.data;
    d.x = x; d.y = y; d.vx = d.vy = 0; d.dash = 0; d.dashCd = 0; d.face = d.face || (x < 800 ? 1 : -1);
    if (!p.jelly) p.jelly = new Jelly(p.look, { r: T.r });
    if (spawn !== false && p.jelly.spawn) p.jelly.spawn();
    p.jelly.update(0, { x, y, vx: 0, vy: 0, grounded: true, facing: d.face });
  };
  // стик → скорость. o: { speed, x, y } — своя скорость или свои направления вместо пульта
  T.drive = function (p, dt, k) {
    const d = p.data; k = k || {};
    let x = k.x != null ? k.x : p.inp.x, y = k.y != null ? k.y : p.inp.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    if (l < 0.15) x = y = 0;
    d.dash -= dt; d.dashCd -= dt;
    if (Math.abs(x) > 0.15) d.face = x > 0 ? 1 : -1;
    if (l > 0.15) { d.dx = x / Math.max(1e-6, Math.hypot(x, y)); d.dy = y / Math.max(1e-6, Math.hypot(x, y)); }
    if (d.dash > 0) return;
    const sp = k.speed || T.speed, a = 1 - Math.exp(-(k.grip || 11) * dt);
    d.vx += (x * sp - d.vx) * a; d.vy += (y * sp - d.vy) * a;
  };
  T.dash = function (p, sp, t, cd) {
    const d = p.data;
    if (d.dashCd > 0) return false;
    d.dash = t || 0.18; d.dashCd = cd || 1.4;
    const x = d.dx != null ? d.dx : d.face, y = d.dy || 0;
    d.vx = x * (sp || 820); d.vy = y * (sp || 820);
    G.sfx('whoosh', { vol: 0.35, pitch: 1.2 }); G.burst('dust', d.x - x * 20, d.y + T.r * 0.6, { n: 4, power: 0.4 });
    if (p.jelly) p.jelly.squash(0.4);
    return true;
  };
  // шаг всех: o.wall(p, solid) — ударился о мебель, o.touch(p, q, сила) — столкнулись
  T.step = function (dt, k) {
    k = k || {};
    const list = G.players.filter((p) => p.data.x != null && !T.off(p)), n = Math.max(1, Math.ceil(dt * 90)), h = dt / n, r = T.r;
    for (let it = 0; it < n; it++) {
      for (const p of list) {
        const d = p.data;
        if (d.stuck) continue;
        d.x += d.vx * h; d.y += d.vy * h;
      }
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i].data, b = list[j].data, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
        if (l >= r * 1.9 || l < 1e-6 || (k.pass && k.pass(list[i], list[j]))) continue;
        const nx = dx / l, ny = dy / l, pen = r * 1.9 - l, wa = a.stuck ? 0 : b.stuck ? 1 : 0.5;
        a.x -= nx * pen * wa; a.y -= ny * pen * wa; b.x += nx * pen * (1 - wa); b.y += ny * pen * (1 - wa);
        const rv = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rv > 0) {
          a.vx -= nx * rv * 0.8 * wa * 2; a.vy -= ny * rv * 0.8 * wa * 2; b.vx += nx * rv * 0.8 * (1 - wa) * 2; b.vy += ny * rv * 0.8 * (1 - wa) * 2;
          if (rv > 260) { list[i].jelly.poke(-nx, -ny, 0.6); list[j].jelly.poke(nx, ny, 0.6); }
        }
        if (k.touch) k.touch(list[i], list[j], rv);
      }
      for (const p of list) {
        const d = p.data;
        if (d.stuck) continue;
        for (const s of T.solids) {
          const q = push(s, d.x, d.y, r * 0.86);
          if (!q) continue;
          d.x += q.nx * q.pen; d.y += q.ny * q.pen;
          const vn = d.vx * q.nx + d.vy * q.ny;
          if (vn < 0) { d.vx -= q.nx * vn * 1.15; d.vy -= q.ny * vn * 1.15; if (k.wall && vn < -120) k.wall(p, s, -vn); }
        }
        d.x = G.clamp(d.x, T.x0 + r, T.x1 - r); d.y = G.clamp(d.y, T.y0 + r, T.y1 - r);
      }
    }
    for (const p of list) p.stats.dist += Math.hypot(p.data.vx, p.data.vy) * dt;
  };
  T.anim = function (p, dt, k) {
    const d = p.data; k = k || {};
    if (p.jelly) p.jelly.update(dt, { x: d.x, y: d.y - (d.hop || 0), vx: d.vx * 0.7, vy: 0, grounded: !(d.hop > 4), facing: k.facing || d.face, groundY: d.y + T.r });
  };
  T.free = function (x, y, m) { return x > T.x0 + m && x < T.x1 - m && y > T.y0 + m && y < T.y1 - m && !T.solids.some((s) => push(s, x, y, m)); };
  T.spot = function (m, far) {   // свободная точка; far(x, y) — чем больше, тем лучше
    let bx = (T.x0 + T.x1) / 2, by = (T.y0 + T.y1) / 2, bs = -1e9;
    for (let i = 0; i < 40; i++) {
      const x = G.rand(T.x0 + m, T.x1 - m), y = G.rand(T.y0 + m, T.y1 - m);
      if (!T.free(x, y, m)) continue;
      const s = far ? far(x, y) : Math.random();
      if (s > bs) { bs = s; bx = x; by = y; }
      if (!far) break;
    }
    return { x: bx, y: by };
  };
  // бот идёт к точке, огибая мебель. k — как сильно жмёт стик (0..1). Возвращает расстояние
  T.steer = function (p, tx, ty, k, dt) {
    const d = p.data;
    let x = tx - d.x, y = ty - d.y;
    const dist = Math.hypot(x, y);
    if (dist < 10) { p.inp.x = p.inp.y = 0; return dist; }
    x /= dist; y /= dist;
    const look = Math.min(dist, 170);
    for (const s of T.solids) {
      for (let q = 30; q <= look; q += 35) {
        const hit = push(s, d.x + x * q, d.y + y * q, T.r + 8);
        if (!hit) continue;
        const cx = s.r != null ? s.x : s.x + s.w / 2, cy = s.r != null ? s.y : s.y + s.h / 2;
        const side = d.side || (x * (cy - d.y) - y * (cx - d.x) > 0 ? -1 : 1), w = 1.6 * (1 - q / (look + 60));
        d.side = side; d.sideT = 0.5;
        const nx = x - y * side * w, ny = y + x * side * w, l = Math.hypot(nx, ny);
        x = nx / l; y = ny / l;
        break;
      }
    }
    if ((d.sideT = (d.sideT || 0) - (dt || 0.016)) <= 0) d.side = 0;
    // упёрся в угол — полсекунды идёт вбок
    // смотрим на настоящий сдвиг: у стены скорость остаётся, а желейка стоит на месте
    const moved = Math.hypot(d.x - d.lx, d.y - d.ly);
    d.lx = d.x; d.ly = d.y;
    d.slowT = moved < 40 * (dt || 0.016) ? (d.slowT || 0) + (dt || 0.016) : 0;
    if (d.slowT > 0.45) { d.slowT = 0; d.escT = 0.45; d.escA = Math.atan2(y, x) + (Math.random() < 0.5 ? 1.7 : -1.7); }
    if ((d.escT = (d.escT || 0) - (dt || 0.016)) > 0) { x = Math.cos(d.escA); y = Math.sin(d.escA); }
    k = k == null ? 1 : k;
    p.inp.x = x * k; p.inp.y = y * k;
    return dist;
  };
  T.dirTo = function (p, tx, ty) { const d = p.data, l = Math.hypot(tx - d.x, ty - d.y) || 1; d.dx = (tx - d.x) / l; d.dy = (ty - d.y) / l; };
  // тень + желейка + имя; рисовать по порядку y, чтобы нижние были впереди
  T.sorted = function () { return G.players.filter((p) => p.jelly && p.data.x != null).sort((a, b) => a.data.y - b.data.y); };
  return T;
};
// команды: 1-й, 3-й, 5-й… — в первой. Возвращает [{ i, name, col, light, members }]
ZH.TEAMS2 = [{ name: 'Клубника', col: '#FF4F79', light: '#FFC2D2' }, { name: 'Черника', col: '#4D6BFE', light: '#C6D0FF' }];
ZH.teams = function (G) {
  const T = ZH.TEAMS2.map((t, i) => Object.assign({ i, members: [], score: 0 }, t));
  G.players.forEach((p, i) => { p.data.team = i % 2; T[i % 2].members.push(p); });
  return T;
};
// счёт команд сверху: слева и справа от таймера
ZH.teamScore = function (G, ctx, T, bump) {
  T.forEach((t, i) => {
    const x = i ? 1150 : 232, w = 218, k = 1 + 0.25 * Math.max(0, (bump && bump[i]) || 0);
    G.draw.panel(ctx, x, 14, w, 56, { r: 16, fill: t.col, lw: 4 });
    G.draw.text(ctx, t.name, x + (i ? 142 : 76), 43, { size: 24, font: 'hand', color: '#FFF', outline: 5 });
    ctx.save(); ctx.translate(x + (i ? 36 : w - 36), 42); ctx.scale(k, k); G.draw.text(ctx, String(t.score), 0, 0, { size: 34, color: '#FFF', outline: 7 }); ctx.restore();
  });
};
