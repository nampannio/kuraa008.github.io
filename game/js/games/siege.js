/* Мини-игра «Осада десертов»: у каждого замок из сладостей и катапульта-ложка. Все стреляют разом, блоки рушатся. */
ZH.registerGame({
  id: 'siege',
  name: 'Осада десертов',
  goal: 'Разноси чужие замки ягодами из ложки! Выбил кусок — очко, попал в хозяина — три.',
  controls: 'Джойстик: ← → наклон ложки, ↑ ↓ сила. «Огонь!» — выстрел, «Щит» — крышка на секунду',
  pad: { layout: 'move', a: 'Огонь!', b: 'Щит', about: '← → наклоняют ложку, ↑ ↓ меняют силу. Пунктир показывает, куда полетит. Ящик на парашюте — особый снаряд' },
  time: 80,
  showScores: true,
  maps: [
    { id: 'fan', name: 'Вентилятор' },
    { id: 'shelf', name: 'Качающаяся полка' },
    { id: 'wall', name: 'Багет посередине' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK;
    const map = G.map === 'shelf' || G.map === 'wall' ? G.map : 'fan';
    const GRAV = 900, VMIN = 380, VMAX = 1400, AMIN = 0.12, AMAX = Math.PI - 0.12;
    const FLOOR = 812, SHELF = 462, COLS = 5, ROWS = 5;
    const N = Math.max(2, G.players.length);
    // где стоят замки: [x, ярус 0 — стол, 1 — полки]
    const LAYOUT = {
      2: [[210, 0], [1390, 0]],
      3: [[190, 0], [800, 0], [1410, 0]],
      4: [[170, 0], [590, 0], [1010, 0], [1430, 0]],
      5: [[180, 0], [800, 0], [1420, 0], [470, 1], [1130, 1]],
      6: [[180, 0], [680, 0], [1210, 0], [390, 1], [920, 1], [1420, 1]],
      7: [[170, 0], [590, 0], [1010, 0], [1430, 0], [380, 1], [800, 1], [1220, 1]],
      8: [[140, 0], [545, 0], [950, 0], [1355, 0], [245, 1], [650, 1], [1055, 1], [1460, 1]],
    };
    const slots = LAYOUT[Math.min(8, N)];
    const two = N > 4;
    const CW = N <= 2 ? 48 : N === 3 ? 44 : N === 4 ? 40 : N <= 6 ? 34 : 32;
    const CH = N <= 2 ? 42 : N === 3 ? 38 : N === 4 ? 35 : N <= 6 ? 31 : 29;
    const JRr = Math.round(CH * 0.9);
    // план замка снизу вверх: w вафля, c печенье, m зефир, j желе
    const PLAN = ['wcwcw', 'c...c', 'c...c', 'wwwww', 'm.j.m'];
    const HP = { w: 2, c: 2, m: 1, j: 2 };

    const castles = [], shots = [], debris = [], crates = [], booms = [];
    let clock = 0, wind = 0, windT = 0, crateT = 6, finale = false, bg = null, bgK = 0;
    const sprites = {};
    const swing = { x: 800, y: two ? 205 : 430, w: two ? 190 : 250, h: 24 };
    const walls = [];
    if (map === 'wall') {
      if (slots.some((s) => !s[1] && Math.abs(s[0] - 800) < 100)) {
        const xs = slots.filter((s) => !s[1]).map((s) => s[0]).sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i++) walls.push({ x: (xs[i] + xs[i + 1]) / 2 - 22, y: two ? 590 : 520, w: 44, h: FLOOR - (two ? 590 : 520) });
      } else walls.push({ x: 778, y: two ? 340 : 440, w: 44, h: FLOOR - (two ? 340 : 440) });
    }

    const mult = () => (finale ? 2 : 1);

    /* ---------- замки ---------- */
    function makeCastle(slot, p) {
      const cx = slot[0], fy = slot[1] ? SHELF : FLOOR;
      const c = { cx, fy, upper: !!slot[1], p, x0: cx - COLS * CW / 2, w: COLS * CW, grid: [], full: 0, build: 3, att: null, razed: false, flash: 0 };
      for (let r = 0; r < ROWS; r++) {
        c.grid.push([]);
        for (let i = 0; i < COLS; i++) {
          const t = PLAN[r][i];
          c.grid[r].push(t === '.' ? null : { t, hp: HP[t], born: 0 });
          if (t !== '.') c.full++;
        }
      }
      c.ox = cx; c.oy = fy - ROWS * CH - 16;
      return c;
    }
    const bx = (c, i) => c.x0 + i * CW;
    const by = (c, r) => c.fy - (r + 1) * CH;
    const countBlocks = (c) => { let n = 0; for (const row of c.grid) for (const b of row) if (b) n++; return n; };

    // кто держится: снизу вверх. Опирается на блок под собой, или подвешен между опорами, или выступает на один кирпич
    function stable(c, grid) {
      const ok = [];
      for (let r = 0; r < ROWS; r++) {
        ok.push([false, false, false, false, false]);
        const direct = [];
        for (let i = 0; i < COLS; i++) direct.push(!!grid[r][i] && (r === 0 || ok[r - 1][i]));
        for (let i = 0; i < COLS; i++) {
          if (!grid[r][i]) continue;
          let l = 99, rr = 99;
          for (let k = i; k >= 0 && grid[r][k]; k--) if (direct[k]) { l = i - k; break; }
          for (let k = i; k < COLS && grid[r][k]; k++) if (direct[k]) { rr = k - i; break; }
          ok[r][i] = direct[i] || l <= 1 || rr <= 1 || (l < 99 && rr < 99);
        }
      }
      return ok;
    }

    function award(p, n, x, y) {
      if (!p || !n) return;
      p.score += n * mult();
      const d = p.data;
      d.pend += n * mult(); d.px = x; d.py = y;
    }

    function fallLoose(c, by_, vx) {
      const ok = stable(c, c.grid);
      for (let r = 0; r < ROWS; r++) for (let i = 0; i < COLS; i++) {
        const b = c.grid[r][i];
        if (!b || ok[r][i]) continue;
        c.grid[r][i] = null;
        debris.push({ t: b.t, x: bx(c, i) + CW / 2, y: by(c, r) + CH / 2, vx: vx * 0.15 + G.rand(-70, 70), vy: G.rand(-90, 0), a: 0, va: G.rand(-5, 5), life: 0, floor: c.fy, by: by_, c, w: CW, h: CH });
        if (by_ && by_ !== c.p) { by_.data.blocks++; award(by_, 1, bx(c, i) + CW / 2, by(c, r)); }
      }
    }

    function breakCell(c, r, i, s, vx, vy) {
      const b = c.grid[r][i];
      if (!b) return;
      c.grid[r][i] = null;
      const x = bx(c, i) + CW / 2, y = by(c, r) + CH / 2;
      debris.push({ t: b.t, x, y, vx: vx * 0.35 + G.rand(-120, 120), vy: vy * 0.15 - G.rand(120, 320), a: 0, va: G.rand(-9, 9), life: 0, floor: c.fy, by: s, c, w: CW * 0.85, h: CH * 0.85 });
      G.burst('dust', x, y, { n: 3, power: 0.5, scale: 0.8 });
      if (s && s !== c.p) { s.data.blocks++; award(s, 1, x, y); }
    }

    // взрыв снаряда по замку: прямой блок получает dmg, соседи в радиусе — по единице
    function damage(c, x, y, dmg, rad, s, vx, vy) {
      let main = null, best = 1e9;
      const hit = [];
      for (let r = 0; r < ROWS; r++) for (let i = 0; i < COLS; i++) {
        const b = c.grid[r][i];
        if (!b) continue;
        const d = Math.hypot(bx(c, i) + CW / 2 - x, by(c, r) + CH / 2 - y);
        if (d < best) { best = d; main = [r, i]; }
        if (d < rad) hit.push([r, i]);
      }
      if (!main) return;
      c.att = s; c.flash = 0.25; c.build = Math.max(c.build, 1.5);
      for (const [r, i] of hit.concat([main])) {
        const b = c.grid[r][i];
        if (!b) continue;
        b.hp -= r === main[0] && i === main[1] ? dmg : 1;
        if (b.hp <= 0) breakCell(c, r, i, s, vx, vy);
      }
      fallLoose(c, s, vx);
      if (!c.razed && countBlocks(c) <= c.full * 0.3) {
        c.razed = true;
        if (s && s !== c.p) { award(s, 3, c.cx, c.fy - 3 * CH); G.popup('Разнесли!', c.cx, c.fy - ROWS * CH, '#D7263D'); }
        G.shake(9); G.sfx('crack', { vol: 0.7, pitch: 0.6 });
      }
    }

    function hurtHost(c, s, vx) {
      const p = c.p;
      if (!p || p === s || p.data.hurt > 0) return;
      p.data.hurt = 1.4;
      if (p.jelly) p.jelly.poke(vx > 0 ? 1 : -1, -0.3, 1);
      G.popup(G.pick(['Прямо в желе!', 'Ой-ой!', 'Шлёп!', 'В яблочко!']), c.cx, p.data.hy - 50, '#7A4DD8');
      G.burst('stars', c.cx, p.data.hy, { n: 9, power: 0.8 });
      G.burst('drops', c.cx, p.data.hy, { color: p.color, n: 9, power: 0.6 });
      G.sfx('splat', { vol: 0.7, pitch: 1.2 });
      G.shake(6); G.buzz(p, 220);
      if (s) { s.data.hits++; award(s, 3, c.cx, p.data.hy - 20); G.buzz(s, 90); }
    }

    function rebuild(c) {
      const spots = [];
      for (let r = 0; r < ROWS && !spots.length; r++) for (let i = 0; i < COLS; i++) {
        const t = PLAN[r][i];
        if (t === '.' || c.grid[r][i]) continue;
        const test = c.grid.map((row) => row.slice());
        test[r][i] = { t };
        if (stable(c, test)[r][i]) spots.push([r, i]);
      }
      if (!spots.length) return;
      const [r, i] = G.pick(spots), t = PLAN[r][i];
      c.grid[r][i] = { t, hp: HP[t], born: 0.35 };
      if (countBlocks(c) > c.full * 0.6) c.razed = false;
    }

    /* ---------- стрельба ---------- */
    const speedOf = (pw) => VMIN + pw * (VMAX - VMIN);

    function launch(p) {
      const d = p.data, c = d.c, type = d.ammo;
      const sp = speedOf(d.pw);
      const n = type === 'triple' ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const a = d.a + (k - (n - 1) / 2) * 0.075;
        shots.push({ x: c.ox + Math.cos(a) * 26, y: c.oy - Math.sin(a) * 26, vx: Math.cos(a) * sp, vy: -Math.sin(a) * sp, type: type || 'berry', r: type === 'nut' ? 19 : type === 'triple' ? 9 : 12, p, t: 0, dead: false, col: p.color, pierce: type === 'nut' ? 2 : 0, spin: 0 });
      }
      d.ammo = null;
      d.load = 0;
      d.kick = 1;
      G.sfx('whoosh', { vol: 0.4, pitch: type === 'nut' ? 0.7 : 1.1 + Math.random() * 0.2 });
      if (p.jelly) p.jelly.squash(0.6);
    }

    function inRect(s, r) {
      const nx = Math.max(r.x, Math.min(r.x + r.w, s.x)), ny = Math.max(r.y, Math.min(r.y + r.h, s.y));
      return (s.x - nx) ** 2 + (s.y - ny) ** 2 < s.r * s.r;
    }

    function bounceRect(s, r, px, py) {
      // с какой стороны прилетел — оттуда и отскок
      if (px < r.x || px > r.x + r.w) s.vx = -s.vx * 0.5; else s.vy = -s.vy * 0.5;
      s.x = px; s.y = py;
      G.sfx('bump', { vol: 0.35, pitch: 0.9 });
      G.burst('stars', s.x, s.y, { n: 4, power: 0.4 });
    }

    function impact(s, c) {
      if (s.type === 'goo') {
        damage(c, s.x, s.y, 2, CW * 1.4, s.p, s.vx, s.vy);
        if (c.p && c.p !== s.p) { c.p.data.slow = 5; G.popup('Залип!', c.cx, c.oy - 20, '#3F9B3A'); }
        booms.push({ x: s.x, y: s.y, t: 0, col: '#8ED86A', r: 70 });
        G.sfx('splat', { vol: 0.8, pitch: 0.6 });
      } else if (s.type === 'nut') {
        damage(c, s.x, s.y, 4, CW * 1.55, s.p, s.vx, s.vy);
        booms.push({ x: s.x, y: s.y, t: 0, col: '#FFD36B', r: 80 });
        G.sfx('crack', { vol: 0.8, pitch: 0.7 }); G.shake(8);
      } else {
        const sp = Math.hypot(s.vx, s.vy);
        damage(c, s.x, s.y, sp > 560 ? 2 : 1, s.type === 'triple' ? CW * 0.6 : CW * 1.1, s.p, s.vx, s.vy);
        booms.push({ x: s.x, y: s.y, t: 0, col: s.col, r: 40 });
        G.sfx('splat', { vol: 0.45, pitch: 1.1 });
        G.burst('drops', s.x, s.y, { color: s.col, n: 7, power: 0.5 });
        G.shake(3);
      }
    }

    function stepShot(s, h) {
      const px = s.x, py = s.y;
      s.t += h;
      s.vy += GRAV * h;
      if (map === 'fan') s.vx += wind * h;
      s.x += s.vx * h; s.y += s.vy * h;
      if (s.x < -60 || s.x > 1660 || s.y > 900 || s.t > 7) { s.dead = true; return; }
      for (const w of walls) if (inRect(s, w)) { bounceRect(s, w, px, py); if (Math.abs(s.vx) + Math.abs(s.vy) < 220) s.dead = true; return; }
      if (map === 'shelf' && inRect(s, swing)) { bounceRect(s, swing, px, py); return; }
      for (const k of crates) {
        if (!k.dead && Math.hypot(k.x - s.x, k.y - s.y) < s.r + 30) {
          k.dead = true;
          s.p.data.ammo = k.kind;
          G.popup({ goo: 'Липкий кисель!', triple: 'Тройной горох!', nut: 'Тяжёлый орех!' }[k.kind], k.x, k.y - 40, '#C25A00');
          G.burst('confetti', k.x, k.y, { n: 14, power: 0.6 });
          G.sfx('ding', { vol: 0.7 });
          G.buzz(s.p, 90);
        }
      }
      for (const c of castles) {
        const own = c.p === s.p;
        // крышка-щит
        if (c.p && c.p.data.shield > 0) {
          const rx = c.w / 2 + 26, ry = c.fy - c.oy + 34;
          const e = ((s.x - c.cx) / rx) ** 2 + ((s.y - c.fy) / ry) ** 2, was = ((px - c.cx) / rx) ** 2 + ((py - c.fy) / ry) ** 2;
          if (!own && s.y < c.fy && e < 1 && was >= 1) {
            let nx = (s.x - c.cx) / (rx * rx), ny = (s.y - c.fy) / (ry * ry);
            const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m;
            const vn = s.vx * nx + s.vy * ny;
            s.vx = (s.vx - 2 * vn * nx) * 0.55; s.vy = (s.vy - 2 * vn * ny) * 0.55;
            s.x = px; s.y = py;
            G.sfx('ding', { vol: 0.5, pitch: 0.6 }); G.burst('stars', s.x, s.y, { n: 5, power: 0.5 });
            G.popup('Дзынь!', s.x, s.y - 20, '#2E86C8');
            return;
          }
        }
        if (own) continue;
        if (s.x < c.x0 - s.r || s.x > c.x0 + c.w + s.r || s.y < c.fy - ROWS * CH - s.r || s.y > c.fy + s.r) continue;
        if (c.p && Math.hypot(c.cx - s.x, c.p.data.hy - s.y) < s.r + JRr * 0.9) {
          hurtHost(c, s.p, s.vx);
          impact(s, c);
          s.dead = true;
          return;
        }
        for (let r = 0; r < ROWS; r++) for (let i = 0; i < COLS; i++) {
          const b = c.grid[r][i];
          if (!b || !inRect(s, { x: bx(c, i), y: by(c, r), w: CW, h: CH })) continue;
          if (b.t === 'j' && s.type === 'berry' && Math.hypot(s.vx, s.vy) < 620) {   // желе пружинит слабый выстрел
            b.hp--; if (b.hp <= 0) { breakCell(c, r, i, s.p, s.vx, s.vy); fallLoose(c, s.p, s.vx); }
            bounceRect(s, { x: bx(c, i), y: by(c, r), w: CW, h: CH }, px, py);
            G.sfx('boing', { vol: 0.45, pitch: 1.2 });
            return;
          }
          impact(s, c);
          if (s.pierce > 0) { s.pierce--; s.vx *= 0.6; s.vy *= 0.6; } else s.dead = true;
          return;
        }
      }
    }

    function updateWorld(dt) {
      clock += dt;
      if (map === 'fan') {
        windT -= dt;
        if (windT <= 0) {
          windT = 9;
          wind = (Math.random() < 0.5 ? -1 : 1) * G.rand(110, finale ? 320 : 250);
          G.sfx('whoosh', { vol: 0.5, pitch: 0.5 });
        }
      }
      if (map === 'shelf') swing.x = 800 + Math.sin(clock * (finale ? 1.25 : 0.85)) * (two ? 560 : 330) - swing.w / 2;
      for (let i = booms.length - 1; i >= 0; i--) if ((booms[i].t += dt) > 0.3) booms.splice(i, 1);
      for (let i = debris.length - 1; i >= 0; i--) {
        const q = debris[i];
        q.vy += 1500 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt;
        const c = q.c;
        if (c.p && q.vy > 160 && q.life === 0 && Math.hypot(q.x - c.cx, q.y - c.p.data.hy) < JRr * 0.9) { hurtHost(c, q.by, q.vx); q.vy = -q.vy * 0.3; q.life = 0.01; }
        const onPlank = q.floor === FLOOR || Math.abs(q.x - c.cx) < c.w / 2 + 24;
        const fl = onPlank ? q.floor : FLOOR;
        if (q.y > fl - q.h / 2 && q.vy > 0) { q.y = fl - q.h / 2; q.vy = q.vy > 200 ? -q.vy * 0.3 : 0; q.vx *= 0.6; q.va *= 0.4; q.life += 0.01; }
        if (q.life > 0) q.life += dt;
        if (q.life > 0.8 || q.y > 920) debris.splice(i, 1);
      }
    }

    /* ---------- боты ---------- */
    function simulate(c, a, sp, tx, ty, T) {
      let x = c.ox + Math.cos(a) * 26, y = c.oy - Math.sin(a) * 26, vx = Math.cos(a) * sp, vy = -Math.sin(a) * sp;
      const s = { x: 0, y: 0, r: 12 };
      for (let t = 0; t < T * 0.92; t += 1 / 40) {
        vy += GRAV / 40; if (map === 'fan') vx += wind / 40; x += vx / 40; y += vy / 40;
        s.x = x; s.y = y;
        for (const w of walls) if (inRect(s, w)) return false;
        if (map === 'shelf') {
          const sx = 800 + Math.sin((clock + t) * (finale ? 1.25 : 0.85)) * (two ? 560 : 330) - swing.w / 2;
          if (x > sx && x < sx + swing.w && y > swing.y - 12 && y < swing.y + swing.h + 12) return false;
        }
      }
      return true;
    }

    function solve(p, tx, ty) {
      const c = p.data.c, dx = tx - c.ox, dy = ty - c.oy;
      let fallback = null;
      const order = [1.15, 1.35, 0.95, 1.6, 1.9, 0.75, 2.2];
      const start = Math.random() < 0.5 ? 0 : 1;
      for (let k = 0; k < order.length; k++) {
        const T = order[(k + start) % order.length];
        const vx = (dx - (map === 'fan' ? 0.5 * wind * T * T : 0)) / T, vy = (dy - 0.5 * GRAV * T * T) / T;
        const a = Math.atan2(-vy, vx), sp = Math.hypot(vx, vy);
        if (a < AMIN || a > AMAX || sp < VMIN || sp > VMAX) continue;
        const sol = { a, pw: (sp - VMIN) / (VMAX - VMIN) };
        if (simulate(c, a, sp, tx, ty, T)) return sol;
        fallback = fallback || sol;
      }
      return fallback;
    }

    function plan(p) {
      const d = p.data, c = d.c, lv = G.level;
      let tx, ty, crate = null;
      if (!d.ammo && Math.random() < 0.18 + lv * 0.15) crate = crates.find((k) => !k.dead && k.y > 120 && k.y < 560);
      if (crate) {
        tx = crate.x; ty = crate.y + 40;
      } else {
        let best = -1e9, foe = null;
        for (const o of castles) {
          if (o === c) continue;
          const left = countBlocks(o) / o.full;
          const v = Math.random() * 100 + (o.p ? Math.min(45, o.p.score * 1.2) : 0) + left * 25 - (o === d.last ? 0 : 6) - Math.abs(o.cx - c.cx) * 0.012;
          if (v > best) { best = v; foe = o; }
        }
        if (!foe) return;
        d.last = foe;
        if (foe.p && Math.random() < 0.25 + lv * 0.45) { tx = foe.cx; ty = foe.p.data.hy; }
        else {
          const cells = [];
          for (let r = 0; r < ROWS; r++) for (let i = 0; i < COLS; i++) if (foe.grid[r][i]) cells.push([r, i]);
          if (cells.length) { const [r, i] = G.pick(cells); tx = bx(foe, i) + CW / 2; ty = by(foe, r) + CH / 2; }
          else { tx = foe.cx; ty = foe.fy - CH; }
        }
      }
      const sol = solve(p, tx, ty);
      if (!sol) { d.aim = { a: c.cx < 800 ? 0.9 : 2.25, pw: 0.6 }; return; }
      const err = 0.012 + (1 - lv) * (1 - lv) * 0.12 + (1 - lv) * 0.02;
      d.aim = { a: sol.a + (Math.random() - Math.random()) * err * 1.6, pw: sol.pw + (Math.random() - Math.random()) * err * 0.9 };
      d.wait = 0.15 + (1 - lv) * 1.3 + Math.random() * 0.5;
    }

    /* ---------- рисование ---------- */
    function blockSprite(t, color) {
      const key = t + (t === 'j' ? color : '');
      if (sprites[key]) return sprites[key];
      const k = 2, cv = document.createElement('canvas');
      cv.width = CW * k; cv.height = CH * k;
      const c = cv.getContext('2d');
      c.scale(k, k);
      const w = CW - 2, h = CH - 2;
      c.lineWidth = 2.5; c.strokeStyle = INK;
      if (t === 'w') {
        D.rr(c, 1, 1, w, h, 5); c.fillStyle = '#F2B65A'; c.fill();
        c.save(); c.clip(); c.strokeStyle = '#C47D28'; c.lineWidth = 3; c.beginPath();
        for (let x = -CH; x < CW + CH; x += 12) { c.moveTo(x, 0); c.lineTo(x + CH, CH); c.moveTo(x + CH, 0); c.lineTo(x, CH); }
        c.stroke(); c.restore();
      } else if (t === 'c') {
        D.rr(c, 1, 1, w, h, 9); c.fillStyle = '#C98B55'; c.fill();
        c.fillStyle = '#5A3420';
        for (const q of [[0.25, 0.3], [0.68, 0.22], [0.5, 0.62], [0.8, 0.7], [0.18, 0.76]]) { c.beginPath(); c.ellipse(CW * q[0], CH * q[1], 3.6, 2.8, q[0] * 3, 0, Math.PI * 2); c.fill(); }
      } else if (t === 'm') {
        D.rr(c, 1, 1, w, h, Math.min(w, h) * 0.45); c.fillStyle = '#FFD9E6'; c.fill();
        c.fillStyle = '#FFFFFF'; D.rr(c, 6, 4, w - 14, 7, 4); c.fill();
        c.fillStyle = '#FF9FBE'; D.rr(c, 4, h * 0.6, w - 6, 5, 2); c.fill();
      } else {
        D.rr(c, 1, 1, w, h, 8); c.fillStyle = color; c.fill();
        c.fillStyle = 'rgba(255,255,255,0.6)'; D.rr(c, 6, 5, w * 0.35, 7, 4); c.fill();
        c.beginPath(); c.arc(w * 0.72, h * 0.65, 3.5, 0, Math.PI * 2); c.fill();
      }
      D.rr(c, 1, 1, w, h, t === 'm' ? Math.min(w, h) * 0.45 : t === 'c' ? 9 : t === 'j' ? 8 : 5); c.stroke();
      sprites[key] = cv;
      return cv;
    }

    function paintBg(c) {
      c.fillStyle = '#FFE1C4'; c.fillRect(0, 0, 1600, FLOOR);
      c.fillStyle = '#FFD3AE';
      for (let x = 0; x < 1600; x += 160) c.fillRect(x, 0, 80, FLOOR);
      // окно с вечерним небом
      c.lineWidth = 5; c.strokeStyle = INK;
      c.fillStyle = '#9BD3F0'; D.rr(c, 650, 130, 300, 230, 20); c.fill(); c.stroke();
      c.fillStyle = '#FFFFFF';
      for (const q of [[720, 190, 26], [748, 184, 34], [782, 194, 24], [870, 270, 20], [894, 264, 28], [920, 274, 18]]) { c.beginPath(); c.arc(q[0], q[1], q[2], 0, Math.PI * 2); c.fill(); }
      c.beginPath(); c.moveTo(800, 132); c.lineTo(800, 358); c.moveTo(652, 245); c.lineTo(948, 245); c.stroke();
      // гирлянда флажков
      c.lineWidth = 3; c.beginPath(); c.moveTo(0, 86); c.quadraticCurveTo(400, 150, 800, 92); c.quadraticCurveTo(1200, 150, 1600, 86); c.stroke();
      const cols = ['#FF5C7A', '#FFD23F', '#2BB89C', '#4D6BFE', '#FF8A2B'];
      for (let i = 1; i < 20; i++) {
        const x = i * 80, u = (x % 800) / 800, y = 2 * u * (1 - u) * 60 + 88 + (1 - 2 * u * (1 - u)) * 1;
        c.fillStyle = cols[i % 5]; c.beginPath(); c.moveTo(x - 17, y); c.lineTo(x + 17, y + 2); c.lineTo(x, y + 36); c.closePath(); c.fill(); c.stroke();
      }
      // стол со скатертью
      c.fillStyle = '#D7263D'; c.fillRect(0, FLOOR, 1600, 100);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      for (let x = 0; x < 1600; x += 56) c.fillRect(x, FLOOR, 28, 100);
      c.fillRect(0, FLOOR + 28, 1600, 24);
      c.fillStyle = INK; c.fillRect(0, FLOOR - 3, 1600, 6);
      // полки верхнего яруса
      for (const s of slots) {
        if (!s[1]) continue;
        const w = COLS * CW + 36, x = s[0] - w / 2;
        c.lineWidth = 3; c.strokeStyle = INK; c.fillStyle = '#A96E3F';
        for (const q of [x + 22, x + w - 22]) { c.beginPath(); c.moveTo(q - 11, SHELF + 18); c.lineTo(q + 11, SHELF + 18); c.lineTo(q, SHELF + 46); c.closePath(); c.fill(); c.stroke(); }
        D.slab(c, x, SHELF, w, 22, '#E2B07A', 9);
      }
      // багет
      for (const w of walls) {
        c.lineWidth = 4; c.strokeStyle = INK; c.fillStyle = 'rgba(43,26,61,0.2)'; D.rr(c, w.x + 8, w.y + 8, w.w, w.h - 8, 22); c.fill();
        c.fillStyle = '#E3A24F'; D.rr(c, w.x, w.y, w.w, w.h, 22); c.fill(); c.stroke();
        c.strokeStyle = '#FFE0A8'; c.lineWidth = 8; c.lineCap = 'round';
        for (let y = w.y + 34; y < w.y + w.h - 20; y += 46) { c.beginPath(); c.moveTo(w.x + 10, y + 14); c.lineTo(w.x + w.w - 10, y - 4); c.stroke(); }
      }
    }

    function drawBg(ctx) {
      const m = ctx.getTransform();
      const k = Math.max(0.35, Math.min(2, m.a || 1));
      if (!bg || Math.abs(k - bgK) > 0.05) {
        bg = bg || document.createElement('canvas');
        bgK = k;
        bg.width = Math.ceil(1600 * k); bg.height = Math.ceil(900 * k);
        const c = bg.getContext('2d');
        c.setTransform(k, 0, 0, k, 0, 0);
        paintBg(c);
      }
      ctx.drawImage(bg, 0, 0, 1600, 900);
    }

    function drawFan(ctx) {
      const s = Math.sign(wind) || 1, str = Math.min(1, Math.abs(wind) / 300);
      const x = s > 0 ? 60 : 1540, y = two ? 165 : 250;
      ctx.lineWidth = 4; ctx.strokeStyle = INK;
      ctx.fillStyle = '#FFF8E7'; ctx.beginPath(); ctx.arc(x, y, 48, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4D6BFE';
      for (let i = 0; i < 4; i++) {
        const a = clock * (6 + str * 14) * s + i * Math.PI / 2;
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 22, y + Math.sin(a) * 22, 21, 11, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#FFD23F'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // струйки ветра
      ctx.lineCap = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(77,107,254,0.45)';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const u = ((clock * (0.18 + str * 0.35) * s + i * 0.137) % 1 + 1) % 1;
        const wx = u * 1600, wy = 130 + (i * 71) % 300;
        ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 24 * s, wy - 8, wx + (40 + str * 60) * s, wy);
      }
      ctx.stroke();
      // стрелка силы ветра
      const n = 1 + Math.round(str * 2);
      D.text(ctx, 'Ветер ' + (s > 0 ? '→'.repeat(n) : '←'.repeat(n)), 800, 100, { size: 28, font: 'hand', color: '#FFF', outline: 7 });
    }

    function drawSwing(ctx) {
      ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(swing.x + 24, swing.y); ctx.lineTo(swing.x + 24 + (800 - swing.x - swing.w / 2) * 0.25, 76); ctx.moveTo(swing.x + swing.w - 24, swing.y); ctx.lineTo(swing.x + swing.w - 24 + (800 - swing.x - swing.w / 2) * 0.25, 76); ctx.stroke();
      D.slab(ctx, swing.x, swing.y, swing.w, swing.h, '#B9793F', 9);
      // баночки на полке
      const col = ['#FF5C7A', '#FFD23F', '#7BD15B'];
      for (let i = 0; i < 3; i++) {
        const x = swing.x + 30 + i * (swing.w - 90) / 2;
        ctx.fillStyle = col[i]; D.rr(ctx, x, swing.y - 30, 30, 30, 7); ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#FFF8E7'; D.rr(ctx, x - 2, swing.y - 37, 34, 9, 4); ctx.fill(); ctx.stroke();
      }
    }

    function drawCastle(ctx, c) {
      const p = c.p, color = p ? p.color : '#B8B0C8';
      // стойка катапульты от самого стола — ложка не повисает в воздухе, когда крышу снесли
      if (p) {
        ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.fillStyle = '#B98556';
        ctx.beginPath(); ctx.moveTo(c.ox - 11, c.fy); ctx.lineTo(c.ox - 5, c.oy + 4); ctx.lineTo(c.ox + 5, c.oy + 4); ctx.lineTo(c.ox + 11, c.fy); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      // задняя стенка комнаты
      D.rr(ctx, c.x0 + CW * 0.6, c.fy - 3.2 * CH, c.w - CW * 1.2, 3.2 * CH - 2, 16); ctx.fillStyle = '#EFC7A2'; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(43,26,61,0.45)'; ctx.stroke();
      if (p && p.jelly) {
        G.drawJelly(ctx, p, { name: false });
        if (p.data.slow > 0) {
          ctx.fillStyle = 'rgba(122,206,82,0.8)';
          for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.ellipse(c.cx + i * JRr * 0.7, p.data.hy - JRr * 0.5 + Math.sin(clock * 3 + i) * 4 + Math.abs(i) * 8, 9, 14, 0, 0, Math.PI * 2); ctx.fill(); }
        }
      }
      for (let r = 0; r < ROWS; r++) for (let i = 0; i < COLS; i++) {
        const b = c.grid[r][i];
        if (!b) continue;
        let x = bx(c, i), y = by(c, r), w = CW, h = CH;
        if (b.born > 0) { const k = 1 - b.born / 0.35, s = 0.4 + 0.6 * G.ease(k); x += w * (1 - s) / 2; y += h * (1 - s) - (1 - k) * 30; w *= s; h *= s; }
        ctx.drawImage(blockSprite(b.t, color), x, y, w, h);
        if (b.hp < HP[b.t]) {
          ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath();
          ctx.moveTo(x + w * 0.45, y + 2); ctx.lineTo(x + w * 0.6, y + h * 0.4); ctx.lineTo(x + w * 0.4, y + h * 0.6); ctx.lineTo(x + w * 0.52, y + h - 3);
          ctx.moveTo(x + w * 0.6, y + h * 0.4); ctx.lineTo(x + w * 0.82, y + h * 0.5); ctx.stroke();
        }
      }
      // имя под замком и флажок цвета хозяина
      const name = p ? p.name : 'Мишень';
      const ly = c.upper ? SHELF + 34 : FLOOR + 14;
      ctx.font = '22px Pangolin, cursive';
      const tw = Math.min(170, ctx.measureText(name).width + 24);
      D.rr(ctx, c.cx - tw / 2, ly - 13, tw, 26, 9); ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      D.text(ctx, name, c.cx, ly + 1, { size: 20, font: 'hand', color: '#FFF', outline: 4 });
    }

    function drawSpoon(ctx, c) {
      const p = c.p;
      if (!p) return;
      const d = p.data, x = c.ox, y = c.oy;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-d.a + d.kick * (Math.cos(d.a) >= 0 ? -0.6 : 0.6));
      ctx.fillStyle = '#D9E1EA';
      D.rr(ctx, -30, -5, 52, 10, 5); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(27, 0, 16, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (d.load >= 1) ammoArt(ctx, 27, 0, d.ammo || 'berry', p.color, 1);
      ctx.restore();
      // зарядка
      if (d.load < 1) {
        ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 4; ctx.strokeStyle = d.slow > 0 ? '#7ACE52' : '#FFD23F'; ctx.beginPath(); ctx.arc(x, y, 9, -Math.PI / 2, -Math.PI / 2 + d.load * Math.PI * 2); ctx.stroke();
      }
    }

    function ammoArt(ctx, x, y, type, col, k) {
      ctx.lineWidth = 2.5; ctx.strokeStyle = INK;
      if (type === 'nut') {
        ctx.fillStyle = '#B9773B'; ctx.beginPath(); ctx.arc(x, y, 17 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y - 17 * k); ctx.quadraticCurveTo(x - 8 * k, y, x, y + 17 * k); ctx.moveTo(x - 11 * k, y - 6 * k); ctx.lineTo(x - 8 * k, y + 2 * k); ctx.moveTo(x + 9 * k, y - 4 * k); ctx.lineTo(x + 7 * k, y + 6 * k); ctx.stroke();
      } else if (type === 'triple') {
        ctx.fillStyle = '#8BD34A';
        for (const q of [[-7, 4], [7, 4], [0, -7]]) { ctx.beginPath(); ctx.arc(x + q[0] * k, y + q[1] * k, 7.5 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      } else if (type === 'goo') {
        ctx.fillStyle = '#8ED86A'; ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = (i % 2 ? 10 : 15) * k; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 11 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x - 4 * k, y - 4 * k, 3 * k, 0, Math.PI * 2); ctx.fill();
      }
    }

    function drawAim(ctx, c) {
      const p = c.p, d = p.data;
      if (p.bot || p.offline) return;
      const sp = speedOf(d.pw);
      let x = c.ox + Math.cos(d.a) * 26, y = c.oy - Math.sin(d.a) * 26, vx = Math.cos(d.a) * sp, vy = -Math.sin(d.a) * sp;
      ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.fillStyle = p.color;
      const h = 1 / 60;
      let dist = 0, k = 0;
      for (let t = 0; t < 0.9 && k < 13; t += h) {
        vy += GRAV * h; if (map === 'fan') vx += wind * h;
        const px = x, py = y;
        x += vx * h; y += vy * h;
        dist += Math.hypot(x - px, y - py);
        if (dist > 30) { dist = 0; k++; ctx.beginPath(); ctx.arc(x, y, 7.5 - k * 0.33, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      }
      if (G.time < 9 && !G.frozen) D.text(ctx, '← → наклон   ↑ ↓ сила', Math.max(150, Math.min(1450, c.ox)), c.oy - 70, { size: 24, font: 'hand', color: '#FFE14D', outline: 7 });
      D.text(ctx, Math.round(20 + d.pw * 80) + '%', c.ox - Math.sign(Math.cos(d.a) || 1) * 56, c.oy - 6, { size: 24, font: 'hand', color: '#FFF', outline: 6 });
    }

    function drawDome(ctx, c) {
      const p = c.p;
      if (!p || p.data.shield <= 0) return;
      const rx = c.w / 2 + 26, ry = c.fy - c.oy + 34, a = Math.min(1, p.data.shield * 4);
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.ellipse(c.cx, c.fy, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.fillStyle = 'rgba(160,222,255,0.3)'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = p.color; ctx.beginPath(); ctx.ellipse(c.cx, c.fy, rx - 6, ry - 6, 0, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 6; ctx.strokeStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(c.cx, c.fy, rx - 18, ry - 18, 0, Math.PI * 1.1, Math.PI * 1.35); ctx.stroke();
      ctx.fillStyle = '#FFD23F'; ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(c.cx, c.fy - ry - 6, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function drawCrate(ctx, k) {
      const x = k.x, y = k.y;
      ctx.lineWidth = 3; ctx.strokeStyle = INK;
      ctx.beginPath(); ctx.moveTo(x - 34, y - 46); ctx.lineTo(x - 18, y - 12); ctx.moveTo(x + 34, y - 46); ctx.lineTo(x + 18, y - 12); ctx.moveTo(x, y - 46); ctx.lineTo(x, y - 24); ctx.stroke();
      ctx.fillStyle = '#FF5C7A'; ctx.beginPath(); ctx.moveTo(x - 42, y - 44); ctx.quadraticCurveTo(x, y - 106, x + 42, y - 44);
      ctx.quadraticCurveTo(x + 28, y - 56, x + 14, y - 44); ctx.quadraticCurveTo(x, y - 56, x - 14, y - 44); ctx.quadraticCurveTo(x - 28, y - 56, x - 42, y - 44); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF8E7'; D.rr(ctx, x - 26, y - 24, 52, 50, 12); ctx.fill(); ctx.stroke();
      ammoArt(ctx, x, y + 1, k.kind, '#FF5C7A', 1.1);
    }

    function hostY(c, p, dt) {
      // хозяин сидит на фундаменте; выбили фундамент — садится на стол
      const g = c.grid[0];
      const base = (g[1] || g[2] || g[3]) ? c.fy - CH : c.fy;
      const target = base - JRr;
      p.data.vyh = Math.min(600, p.data.vyh + 1800 * dt);
      if (p.data.hy < target) p.data.hy = Math.min(target, p.data.hy + p.data.vyh * dt);
      else { p.data.hy = target; p.data.vyh = 0; }
      G.place(p, c.cx, p.data.hy, { r: JRr, dt, grounded: true, facing: Math.cos(p.data.a) >= 0 ? 1 : -1 });
    }

    function tickCastles(dt) {
      for (const c of castles) {
        c.flash = Math.max(0, c.flash - dt);
        for (const row of c.grid) for (const b of row) if (b && b.born > 0) b.born -= dt;
        if (c.p) hostY(c, c.p, dt);
      }
    }

    return {
      start() {
        const order = G.shuffle(G.players);
        slots.forEach((s, i) => castles.push(makeCastle(s, order[i] || null)));
        if (G.fx) { G.fx.floorY = FLOOR; G.fx.surfaces = []; }
        for (const c of castles) {
          const p = c.p;
          if (!p) continue;
          const right = c.cx < 800 || (c.cx === 800 && Math.random() < 0.5);
          Object.assign(p.data, { c, a: right ? 0.85 : Math.PI - 0.85, pw: 0.5, load: 0.5, shield: 0, scd: 2, hurt: 1, slow: 0, ammo: null, kick: 0, pend: 0, pt: 0, px: 0, py: 0, blocks: 0, hits: 0, hy: c.fy - CH - JRr, vyh: 0, aim: null, wait: G.rand(0.4, 1.6), last: null, press: 0, seen: null });
          G.place(p, c.cx, p.data.hy, { r: JRr });
        }
      },

      idle(dt) { clock += dt; tickCastles(dt); },

      update(dt) {
        if (!finale && G.left <= 15) {
          finale = true; windT = Math.min(windT, 1); crateT = 0;
          G.popup('Штурм! Очки ×2', 800, 250, '#D7263D'); G.sfx('fanfare', { vol: 0.5 }); G.shake(8);
        }
        G.status(finale ? 'Штурм: очки ×2, ложки быстрее' : '');
        updateWorld(dt);
        for (const c of castles) {
          const p = c.p;
          c.build -= dt;
          if (c.build <= 0) {
            rebuild(c);
            c.build = countBlocks(c) < c.full * 0.45 ? 0.4 : 1.15;
          }
          if (!p) continue;
          const d = p.data, i = p.inp;
          d.hurt = Math.max(0, d.hurt - dt);
          d.slow = Math.max(0, d.slow - dt);
          d.shield = Math.max(0, d.shield - dt);
          d.scd = Math.max(0, d.scd - dt);
          d.kick = Math.max(0, d.kick - dt * 5);
          d.load = Math.min(1, d.load + dt / ((finale ? 1.05 : 1.6) * (d.slow > 0 ? 2.2 : 1)));
          const ix = Math.abs(i.x) < 0.2 ? 0 : i.x, iy = Math.abs(i.y) < 0.25 ? 0 : i.y;
          d.a = Math.max(AMIN, Math.min(AMAX, d.a - Math.sign(ix) * Math.pow(Math.abs(ix), 1.7) * 1.5 * dt));
          d.pw = Math.max(0, Math.min(1, d.pw - Math.sign(iy) * Math.pow(Math.abs(iy), 1.7) * 0.6 * dt));
          if (i.aPressed) d.press = 0.3;
          d.press = Math.max(0, d.press - dt);
          if (d.press > 0 && d.load >= 1) { d.press = 0; launch(p); }
          if (i.bPressed && d.scd <= 0) {
            d.shield = 1.2; d.scd = 8;
            G.sfx('ding', { vol: 0.5, pitch: 0.8 }); if (p.jelly) p.jelly.squash(0.4);
          }
          if (d.pend) {
            d.pt += dt;
            if (d.pt > 0.22) { G.popup('+' + d.pend, d.px, d.py - 20, p.color === '#FFFFFF' ? '#1E9E8F' : p.color); d.pend = 0; d.pt = 0; }
          }
        }
        crateT -= dt;
        if (crateT <= 0) {
          crateT = finale ? 4 : 9;
          if (crates.length < 2) {
            const x = G.rand(360, 1240);
            crates.push({ x0: x, x, y: -20, t: 0, kind: G.pick(['goo', 'triple', 'nut']), dead: false });
          }
        }
        for (let i = crates.length - 1; i >= 0; i--) {
          const k = crates[i];
          k.t += dt; k.y += 58 * dt; k.x = k.x0 + Math.sin(k.t * 1.4) * 46 + (map === 'fan' ? wind * 0.12 : 0);
          if (k.dead || k.y > FLOOR - 26) crates.splice(i, 1);
        }
        for (const s of shots) { for (let k = 0; k < 3 && !s.dead; k++) stepShot(s, dt / 3); s.spin += dt * 9; }
        for (let i = shots.length - 1; i >= 0; i--) if (shots[i].dead) shots.splice(i, 1);
        tickCastles(dt);
      },

      timeUp() {
        const key = (p) => p.score * 10000 + p.data.hits * 100 + p.data.blocks;
        const list = G.players.slice().sort((a, b) => key(b) - key(a));
        const order = [];
        for (const p of list) {
          const last = order[order.length - 1];
          if (last && key(last[0]) === key(p)) last.push(p); else order.push([p]);
        }
        for (const p of order[0] || []) if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
        G.status('');
        G.finish(order);
      },

      bot(p, dt) {
        const d = p.data, lv = G.level;
        p.inp.a = false; p.inp.b = false;
        if (!d.c) return;
        // щит: заметить летящее в свой замок
        if (d.scd <= 0) for (const s of shots) {
          if (s.p === p || d.seen === s) continue;
          const t = 0.3, x = s.x + s.vx * t, y = s.y + s.vy * t + GRAV * t * t / 2;
          if (Math.abs(x - d.c.cx) < d.c.w / 2 + 20 && y > d.c.oy - 20 && y < d.c.fy + 30) {
            d.seen = s;
            if (Math.random() < lv * lv * 0.8) p.inp.b = true;
          }
        }
        if (!d.aim) plan(p);
        if (!d.aim) { p.inp.x = 0; p.inp.y = 0; return; }
        const ea = d.a - d.aim.a, ep = d.aim.pw - d.pw;
        const axis = (e) => Math.abs(e) < 0.006 ? 0 : Math.sign(e) * Math.max(0.3, Math.min(1, Math.abs(e) * 6));
        p.inp.x = axis(ea);
        p.inp.y = -axis(ep);
        d.wait -= dt;
        if (d.wait <= 0 && d.load >= 1 && ((Math.abs(ea) < 0.025 && Math.abs(ep) < 0.025) || d.wait < -1.8)) {
          p.inp.a = true; p.inp.x = 0; p.inp.y = 0; d.aim = null; d.wait = 0.5;
        }
      },

      draw(ctx) {
        drawBg(ctx);
        if (map === 'fan') drawFan(ctx);
        if (map === 'shelf') drawSwing(ctx);
        for (const c of castles) drawCastle(ctx, c);
        for (const c of castles) drawSpoon(ctx, c);
        for (const q of debris) {
          ctx.save();
          ctx.translate(q.x, q.y); ctx.rotate(q.a);
          ctx.globalAlpha = q.life > 0.45 ? Math.max(0, 1 - (q.life - 0.45) / 0.35) : 1;
          ctx.drawImage(blockSprite(q.t, q.c.p ? q.c.p.color : '#B8B0C8'), -q.w / 2, -q.h / 2, q.w, q.h);
          ctx.restore();
        }
        for (const k of crates) drawCrate(ctx, k);
        for (const s of shots) {
          // хвост
          ctx.strokeStyle = s.col; ctx.lineCap = 'round'; ctx.lineWidth = s.r * 0.9; ctx.globalAlpha = 0.45;
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.05, s.y - s.vy * 0.05); ctx.stroke(); ctx.globalAlpha = 1;
          ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.spin);
          ammoArt(ctx, 0, 0, s.type, s.col, 1);
          ctx.restore();
        }
        for (const c of castles) drawDome(ctx, c);
        for (const c of castles) if (c.p) drawAim(ctx, c);
        for (const b of booms) {
          const k = b.t / 0.3;
          ctx.globalAlpha = 1 - k;
          ctx.beginPath();
          for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = b.r * (0.35 + k * 0.75) * (i % 2 ? 0.62 : 1); ctx.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); }
          ctx.closePath(); ctx.fillStyle = b.col; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
          ctx.globalAlpha = 1;
        }
      },

      destroy() { for (const k in sprites) delete sprites[k]; bg = null; },
    };
  },
});
