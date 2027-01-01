/* Мини-игра «Магниты на холодильнике»: дверца без гравитации, у каждого полюс + или −.
   Разные притягиваются, одинаковые отталкиваются. Собирай скрепки и монетки, выбивай соперников за край. */
ZH.registerGame({
  id: 'magnet',
  name: 'Магниты на холодильнике',
  goal: 'Унеси больше всех скрепок и монеток! «А» меняет полюс: разные тянутся, одинаковые отлетают. Выбивай соперников за край дверцы.',
  controls: 'Джойстик — подруливать, «А» — сменить полюс + / −, «Б» — толчок. От крепкого удара добыча рассыпается.',
  pad: { layout: 'move', a: 'Полюс', b: 'Толчок', about: 'Джойстик слегка подталкивает. «А» — сменить полюс, «Б» — толкнуть всех вокруг.' },
  time: 80,
  showScores: true,
  maps: [
    { id: 'letters', name: 'Азбука' },
    { id: 'cactus', name: 'Кактусы' },
    { id: 'shake', name: 'Хлопающая дверца' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const MAP = G.map || 'letters';
    const N = G.players.length;
    const DW = N <= 2 ? 1100 : N <= 4 ? 1260 : 1390, DH = N <= 2 ? 650 : N <= 4 ? 676 : 696;
    const CX = 800, CY = 468, X0 = CX - DW / 2, Y0 = CY - DH / 2, X1 = X0 + DW, Y1 = Y0 + DH;
    const R = 37, JR_ = 27;
    const RED = '#F0435C', BLUE = '#3D74FF';

    const fx0 = DW / 1390, fy0 = DH / 696;
    const big = [], cacti = [];
    const bigAt = (x, y, ch, pol, r) => big.push({ x: CX + x * fx0, y: CY + y * fy0, ch, pol, r: r || 60, hum: 0 });
    const cacAt = (x, y) => cacti.push({ x: CX + x * fx0, y: CY + y * fy0, r: 40, hit: 0 });
    if (MAP === 'cactus') {
      bigAt(0, 20, 'Щ', 1, 64);
      cacAt(-390, 165); cacAt(390, 165); cacAt(0, -235);
    } else if (MAP === 'shake') {
      bigAt(-300, 0, 'Ю', 1, 62); bigAt(300, 0, 'Ф', -1, 62);
    } else {
      bigAt(-350, -125, 'Ж', 1); bigAt(350, -125, 'О', -1); bigAt(0, 160, 'Я', N % 2 ? 1 : -1);
    }

    let items = [], rings = [], pops = [], clock = 0, statusT = 0, spawnT = 0, late = false;
    let flipT = 14, flipWarn = false, shakeT = 9, shakeWarn = 0, wob = 0, wobX = 0, wobY = 0;
    let bg = null, bgK = 0, icons = null;
    const stuck = new Float32Array(N * N);

    function say(text, t) { G.status(text); statusT = t || 2; }
    const inside = (x, y, m) => x > X0 + m && x < X1 - m && y > Y0 + m && y < Y1 - m;

    function safeSpot(self) {
      let bx = CX, by = CY, bs = -1e9;
      for (let t = 0; t < 24; t++) {
        const x = G.rand(X0 + 110, X1 - 110), y = G.rand(Y0 + 100, Y1 - 100);
        let s = 500;
        for (const q of G.players) if (q !== self && !(q.data.dead > 0)) s = Math.min(s, Math.hypot(q.data.x - x, q.data.y - y));
        for (const m of big) s = Math.min(s, (Math.hypot(m.x - x, m.y - y) - m.r) * 1.4);
        for (const c of cacti) s = Math.min(s, (Math.hypot(c.x - x, c.y - y) - c.r) * 1.4);
        if (s > bs) { bs = s; bx = x; by = y; }
      }
      return { x: bx, y: by };
    }

    /* ---------- скрепки и монетки ---------- */
    function addItem(x, y, vx, vy, val, wait) {
      if (items.length > 70) items.shift();
      items.push({ x, y, vx, vy, val, wait: wait || 0, rot: Math.random() * TAU, born: clock });
    }
    function spawnItem() {
      let x = CX, y = CY;
      for (let t = 0; t < 14; t++) {
        x = G.rand(X0 + 80, X1 - 80); y = G.rand(Y0 + 80, Y1 - 80);
        if (big.some((m) => Math.hypot(m.x - x, m.y - y) < m.r + 30) || cacti.some((c) => Math.hypot(c.x - x, c.y - y) < 75)) continue;
        if (G.players.some((p) => Math.hypot(p.data.x - x, p.data.y - y) < 130)) continue;
        break;
      }
      const gold = Math.random() < (late ? 0.25 : 0.12);
      addItem(x, y, 0, 0, (gold ? 3 : 1) * (late ? 2 : 1), 0);
    }
    // рассыпать часть добычи: монетки по 3, остальное скрепки
    function scatter(p, frac, dirx, diry) {
      const d = p.data;
      let n = Math.min(d.clips, Math.ceil(d.clips * frac));
      if (n <= 0) return 0;
      d.clips -= n;
      const lost = n;
      let pieces = 0;
      while (n > 0 && pieces < 14) {
        const v = pieces >= 9 || n >= 9 ? Math.min(n, Math.max(3, Math.ceil(n / Math.max(1, 14 - pieces)))) : 1;
        n -= v; pieces++;
        const a = Math.atan2(diry, dirx) + G.rand(-1.5, 1.5), s = G.rand(180, 420);
        addItem(d.x, d.y, Math.cos(a) * s, Math.sin(a) * s, v, 0.55);
      }
      d.clips += n;
      G.sfx('coin', { vol: 0.5, pitch: 0.7 });
      return lost - n;
    }

    function hurt(p, frac, dx, dy, by) {
      const d = p.data;
      if (d.immune > 0) return;
      if (by) { d.by = by; d.byT = clock; }
      const n = scatter(p, frac, dx, dy);
      if (n) G.popup('−' + n, d.x, d.y - 50, '#D7263D');
      d.emote = G.pick(['Ой!', 'Моё!', 'Эй!', 'Ух!']); d.emoteT = 0.9;
      if (p.jelly) p.jelly.poke(-dx, -dy, 0.8);
      G.buzz(p, 120);
      d.immune = 0.45;
    }

    function fall(p) {
      const d = p.data;
      d.dead = 2; d.fx = d.x; d.fy = d.y;
      const bx = G.clamp(d.x, X0 + 70, X1 - 70), by = G.clamp(d.y, Y0 + 70, Y1 - 70);
      // добыча остаётся на дверце у того самого края
      let n = d.clips, k = 0;
      d.clips = 0;
      while (n > 0 && k < 16) {
        const v = Math.min(n, Math.max(1, Math.ceil(n / (16 - k))));
        n -= v; k++;
        const a = Math.atan2(CY - by, CX - bx) + G.rand(-0.9, 0.9), s = G.rand(120, 330);
        addItem(bx, by, Math.cos(a) * s, Math.sin(a) * s, v, 0.5);
      }
      const q = d.by;
      if (q && q !== p && q.data.idleT <= 3.5 && clock - d.byT < 3.5) {
        const pts = late ? 8 : 4;
        q.data.bonus += pts; q.data.kos++;
        G.popup('За край! +' + pts, G.clamp(d.x, X0 + 140, X1 - 140), G.clamp(d.y, Y0 + 90, Y1 - 40), '#C47A00');
        q.data.emote = G.pick(['Пока-пока!', 'Ха!', 'Лети!']); q.data.emoteT = 1.2;
        G.buzz(q, 90);
      } else G.popup('Ой, край!', G.clamp(d.x, X0 + 140, X1 - 140), G.clamp(d.y, Y0 + 90, Y1 - 40), '#D7263D');
      d.by = null;
      G.shake(9);
      G.sfx('whistle', { vol: 0.35, pitch: 0.7 }); G.sfx('splat', { vol: 0.6, pitch: 0.7 });
      G.buzz(p, 260);
      G.burst('drops', G.clamp(d.x, X0, X1), G.clamp(d.y, Y0, Y1), { color: p.color, n: 16, power: 0.9 });
    }

    function push(p) {
      const d = p.data;
      d.pushCd = 2.4;
      rings.push({ x: d.x, y: d.y, t: 0, col: d.pol > 0 ? RED : BLUE });
      G.sfx('whoosh', { vol: 0.55, pitch: 1.1 });
      for (const q of G.players) {
        const e = q.data;
        if (q === p || e.dead > 0 || e.immune > 0.6) continue;
        const dx = e.x - d.x, dy = e.y - d.y, l = Math.hypot(dx, dy) || 1;
        if (l > 180) continue;
        const k = 620 * (1 - l / 300);
        e.vx += dx / l * k; e.vy += dy / l * k;
        e.by = p; e.byT = clock; e.unmag = 0.25;
        if (l < 125) hurt(q, 0.3, dx / l, dy / l, p);
        if (q.jelly) q.jelly.poke(-dx / l, -dy / l, 0.7);
        G.shake(4);
      }
      for (const it of items) {
        const dx = it.x - d.x, dy = it.y - d.y, l = Math.hypot(dx, dy) || 1;
        if (l < 160) { it.vx += dx / l * 260; it.vy += dy / l * 260; it.wait = Math.max(it.wait, 0.25); }
      }
      if (p.jelly) p.jelly.squash(0.7);
    }

    function flip(p) {
      const d = p.data;
      d.pol = -d.pol; d.polCd = 0.28; d.flipA = 0.3;
      G.sfx('blip', { vol: 0.4, pitch: d.pol > 0 ? 1.4 : 0.85 });
    }

    /* ---------- физика ---------- */
    function forces(dt) {
      const P = G.players;
      for (let i = 0; i < N; i++) {
        const a = P[i].data;
        if (a.dead > 0) continue;
        for (let j = i + 1; j < N; j++) {
          const b = P[j].data, k = i * N + j;
          if (b.dead > 0) continue;
          const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 0.01, nx = dx / l, ny = dy / l;
          if (l < 240 && a.unmag <= 0 && b.unmag <= 0) {
            const att = a.pol !== b.pol;
            let f = (att ? 620 : 980) * (1 - l / 240);
            if (att && l < 100) f *= 0.3;
            const s = att ? 1 : -1;
            a.vx += nx * f * s * dt; a.vy += ny * f * s * dt;
            b.vx -= nx * f * s * dt; b.vy -= ny * f * s * dt;
            // слиплись надолго — щелчок и врозь
            if (att && l < R * 2 + 10) {
              stuck[k] += dt;
              if (stuck[k] > 0.6) {
                stuck[k] = 0; a.unmag = b.unmag = 0.7;
                a.vx -= nx * 260; a.vy -= ny * 260; b.vx += nx * 260; b.vy += ny * 260;
                G.burst('stars', (a.x + b.x) / 2, (a.y + b.y) / 2, { n: 6, power: 0.6 });
                G.sfx('clunk', { vol: 0.4, pitch: 1.5 });
              }
            } else stuck[k] = Math.max(0, stuck[k] - dt);
          }
          if (l < R * 2) {
            const o = (R * 2 - l) / 2;
            a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
            const va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny, rel = va - vb;
            if (rel > 0) {
              const imp = rel * 0.95;
              a.vx -= nx * imp; a.vy -= ny * imp; b.vx += nx * imp; b.vy += ny * imp;
              if (rel > 200) {
                G.sfx('bump', { vol: Math.min(0.7, rel / 900) });
                P[i].jelly.poke(-nx, -ny, rel / 800); P[j].jelly.poke(nx, ny, rel / 800);
              }
              // кто влетел быстрее — тот молодец, добыча сыплется у второго
              if (rel > 330) {
                G.shake(Math.min(8, rel / 100));
                G.burst('stars', (a.x + b.x) / 2, (a.y + b.y) / 2, { n: 5, power: 0.8 });
                if (va > 170) hurt(P[j], 0.3, nx, ny, P[i]);
                if (-vb > 170) hurt(P[i], 0.3, -nx, -ny, P[j]);
              } else if (rel > 80) { if (va > -vb) { b.by = P[i]; b.byT = clock; } else { a.by = P[j]; a.byT = clock; } }
            }
          }
        }
      }
      for (const p of P) {
        const a = p.data;
        if (a.dead > 0) continue;
        for (const m of big) {
          const dx = m.x - a.x, dy = m.y - a.y, l = Math.hypot(dx, dy) || 0.01, nx = dx / l, ny = dy / l, gap = l - m.r - R;
          const att = a.pol !== m.pol;
          if (gap < 190 && a.unmag <= 0) {
            const f = (att ? 520 : -900) * (1 - Math.max(0, gap) / 190) * (att && gap < 20 ? 0.4 : 1);
            a.vx += nx * f * dt; a.vy += ny * f * dt;
          }
          if (att && gap < 7) {
            a.cling += dt;
            if (a.cling > 0.55) {
              a.cling = 0; a.unmag = 0.9; a.vx -= nx * 390; a.vy -= ny * 390; m.hum = 0.3;
              G.sfx('boing', { vol: 0.4, pitch: 1.3 });
            }
          }
          if (gap < 0) {
            a.x += nx * gap; a.y += ny * gap;
            const vn = a.vx * nx + a.vy * ny;
            if (vn > 0) { a.vx -= nx * vn * 1.8; a.vy -= ny * vn * 1.8; if (vn > 180) { m.hum = 0.3; G.sfx('clunk', { vol: Math.min(0.5, vn / 800) }); if (p.jelly) p.jelly.squash(0.5); } }
          }
        }
        for (const c of cacti) {
          const dx = a.x - c.x, dy = a.y - c.y, l = Math.hypot(dx, dy) || 0.01, nx = dx / l, ny = dy / l;
          if (l >= c.r + R - 4) continue;
          a.x = c.x + nx * (c.r + R - 4); a.y = c.y + ny * (c.r + R - 4);
          a.vx = nx * 470; a.vy = ny * 470; a.unmag = 0.5; c.hit = 0.4;
          if (a.immune <= 0) {
            a.stun = 0.6;
            const who = a.by && a.by.data.idleT <= 3.5 && clock - a.byT < 2.5 ? a.by : null;
            hurt(p, 0.5, nx, ny, who);
            if (who) { const pts = late ? 4 : 2; who.data.bonus += pts; G.popup('На кактус! +' + pts, c.x, c.y - 70, '#C47A00'); }
            a.emote = 'Колется!'; a.emoteT = 1; a.immune = 0.9;
            G.sfx('crack', { vol: 0.6, pitch: 1.3 }); G.shake(6);
          }
        }
      }
    }

    function stepPlayers(dt) {
      for (const p of G.players) {
        const d = p.data;
        if (d.emoteT > 0) d.emoteT -= dt;
        if (d.flipA > 0) d.flipA -= dt;
        if (d.dead > 0) {
          d.dead -= dt;
          if (d.dead <= 0) {
            const s = safeSpot(p);
            d.x = s.x; d.y = s.y; d.vx = d.vy = 0; d.immune = 1.6; d.unmag = 1; d.pushCd = 0.5;
            d.dead = 0; p.data._pl = null;
            if (p.jelly.spawn) p.jelly.spawn();
            G.burst('ring', d.x, d.y, { color: p.color, radius: 90 });
            G.sfx('pop', { vol: 0.5 });
          }
          continue;
        }
        d.immune -= dt; d.unmag -= dt; d.polCd -= dt; d.pushCd -= dt; d.stun -= dt;
        let ix = 0, iy = 0;
        if (!G.frozen && !(d.stun > 0)) {
          ix = p.inp.x; iy = p.inp.y;
          if (p.inp.aPressed && d.polCd <= 0) flip(p);
          if (p.inp.bPressed && d.pushCd <= 0) push(p);
        }
        const l = Math.hypot(ix, iy);
        // кто давно не трогает пульт, тот «засыпает» и добычу не притягивает
        d.idleT = p.bot || p.offline || l > 0.2 || p.inp.a || p.inp.b || G.frozen ? 0 : d.idleT + dt;
        if (l > 1) { ix /= l; iy /= l; }
        d.vx += ix * 560 * dt; d.vy += iy * 560 * dt;
      }
    }
    function integrate(dt) {
      const drag = Math.exp(-1.15 * dt);
      for (const p of G.players) {
        const d = p.data;
        if (d.dead > 0) continue;
        d.vx *= drag; d.vy *= drag;
        const v = Math.hypot(d.vx, d.vy);
        if (v > 700) { d.vx *= 700 / v; d.vy *= 700 / v; }
        d.x += d.vx * dt; d.y += d.vy * dt;
        if (!G.frozen && (d.x < X0 - 8 || d.x > X1 + 8 || d.y < Y0 - 8 || d.y > Y1 + 8)) {
          // только что появившихся за край не выпускаем
          if (d.immune > 0.6) { d.x = G.clamp(d.x, X0, X1); d.y = G.clamp(d.y, Y0, Y1); d.vx *= -0.5; d.vy *= -0.5; }
          else fall(p);
        }
      }
    }
    function stepItems(dt) {
      const drag = Math.exp(-2.4 * dt);
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.wait -= dt;
        let taker = null;
        if (it.wait <= 0 && !G.frozen) {
          let best = 96;
          for (const p of G.players) {
            const d = p.data;
            if (d.dead > 0 || d.stun > 0 || d.idleT > 3.5) continue;
            const l = Math.hypot(d.x - it.x, d.y - it.y);
            if (l < best) { best = l; taker = p; }
          }
          if (taker) {
            const d = taker.data, dx = d.x - it.x, dy = d.y - it.y, l = best || 1;
            if (l < R + 12) {
              d.clips += it.val; items.splice(i, 1);
              G.sfx(it.val >= 3 ? 'coin' : 'pop', { vol: it.val >= 3 ? 0.5 : 0.25, pitch: 1.2 + Math.random() * 0.3 });
              if (it.val >= 3) G.popup('+' + it.val, d.x, d.y - 50, '#C47A00');
              continue;
            }
            it.vx += dx / l * 2400 * dt; it.vy += dy / l * 2400 * dt;
          }
        }
        it.vx *= drag; it.vy *= drag;
        it.x += it.vx * dt; it.y += it.vy * dt;
        if (it.x < X0 + 22) { it.x = X0 + 22; it.vx = Math.abs(it.vx) * 0.6; }
        if (it.x > X1 - 22) { it.x = X1 - 22; it.vx = -Math.abs(it.vx) * 0.6; }
        if (it.y < Y0 + 22) { it.y = Y0 + 22; it.vy = Math.abs(it.vy) * 0.6; }
        if (it.y > Y1 - 22) { it.y = Y1 - 22; it.vy = -Math.abs(it.vy) * 0.6; }
      }
    }
    function sync(dt) {
      for (const p of G.players) {
        const d = p.data;
        const s = d.clips + d.bonus;
        p.score = s;
        if (d.dead > 0) continue;
        G.place(p, d.x, d.y - 9, { r: JR_, dt: Math.max(dt, 1 / 120), grounded: true, facing: d.vx < 0 ? -1 : 1 });
      }
    }

    /* ---------- боты ---------- */
    // кактус на прямой до цели: напролом не дойти, бот так и топтался бы напротив
    const behind = (a, b) => cacti.some((c) => {
      const dx = b.x - a.x, dy = b.y - a.y, k = G.clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return Math.hypot(a.x + dx * k - c.x, a.y + dy * k - c.y) < c.r + R + 10;
    });
    function botThink(p) {
      const d = p.data, L = G.level;
      let tx = CX, ty = CY, bs = -1e9, foe = null;
      for (const it of items) {
        const l = Math.hypot(it.x - d.x, it.y - d.y);
        let s = (it.val + 1) * 260 / (l + 130) + Math.random() * (1.2 - L) * 1.4;
        if (!inside(it.x, it.y, 75)) s *= 0.6;
        if (behind(d, it)) s *= 0.25;
        for (const q of G.players) if (q !== p && q.bot && q.data.goalIt === it) s *= 0.7;
        if (s > bs) { bs = s; tx = it.x; ty = it.y; d.goalIt = it; }
      }
      for (const q of G.players) {
        const e = q.data;
        if (q === p || e.dead > 0 || e.immune > 0.3 || behind(d, e)) continue;
        const l = Math.hypot(e.x - d.x, e.y - d.y);
        const edge = Math.min(e.x - X0, X1 - e.x, e.y - Y0, Y1 - e.y);
        const s = (e.clips * 0.55 + (edge < 140 ? 5 : 0)) * L * 130 / (l + 160);
        if (s > bs) { bs = s; foe = q; d.goalIt = null; }
      }
      d.foe = foe; d.tx = tx; d.ty = ty;
    }
    function bot(p, dt) {
      const d = p.data, L = G.level, inp = p.inp;
      inp.a = false; inp.b = false;
      if (d.dead > 0) { inp.x = inp.y = 0; return; }
      d.think -= dt;
      if (d.think <= 0) { d.think = 0.2 + (1 - L) * 0.45 + Math.random() * 0.15; botThink(p); }
      let tx = d.tx, ty = d.ty;
      const foe = d.foe && !(d.foe.data.dead > 0) ? d.foe.data : null;
      if (foe) {
        // заходим со стороны центра, чтобы толкать к краю
        const ox = foe.x - CX, oy = foe.y - CY, l = Math.hypot(ox, oy) || 1;
        tx = foe.x - ox / l * 50; ty = foe.y - oy / l * 50;
      }
      const look = 0.25 + 0.3 * L;
      const px = d.x + d.vx * look, py = d.y + d.vy * look, m = 45 + 45 * L;
      let danger = !inside(px, py, m);
      for (const c of cacti) {
        const l = Math.hypot(px - c.x, py - c.y);
        if (l < c.r + R + 40 * L) { danger = true; tx = d.x + (d.x - c.x) * 3; ty = d.y + (d.y - c.y) * 3; }
      }
      if (!inside(px, py, m)) { tx = CX; ty = CY; }
      const dx = tx - d.x, dy = ty - d.y, l = Math.hypot(dx, dy) || 1;
      const sp = danger ? 520 : foe ? 430 : 300;
      let ix = dx / l * sp - d.vx, iy = dy / l * sp - d.vy;
      const il = Math.hypot(ix, iy) || 1, k = Math.min(1, il / 180) * (0.7 + 0.3 * L);
      inp.x = ix / il * k; inp.y = iy / il * k;
      // полюс: от опасных соседей отталкиваемся, к цели тянемся
      d.polT -= dt;
      if (d.polT <= 0) {
        d.polT = 0.3 + (1 - L) * 0.7 + Math.random() * 0.2;
        let want = d.pol, near = 210;
        for (const q of G.players) {
          const e = q.data;
          if (q === p || e.dead > 0) continue;
          const r = Math.hypot(e.x - d.x, e.y - d.y);
          if (r < near) { near = r; want = (e === foe && r > 100) ? -e.pol : e.pol; }
        }
        for (const mg of big) {
          const gap = Math.hypot(mg.x - d.x, mg.y - d.y) - mg.r - R;
          if (gap < 70) want = mg.pol;
        }
        if (want !== d.pol && Math.random() < 0.35 + 0.6 * L) inp.a = true;
        if (Math.random() < 0.05 * (1 - L)) inp.a = true;
      }
      if (d.pushCd <= 0) {
        for (const q of G.players) {
          const e = q.data;
          if (q === p || e.dead > 0 || e.immune > 0.3) continue;
          const r = Math.hypot(e.x - d.x, e.y - d.y);
          if (r > 130) continue;
          const toEdge = Math.min(e.x - X0, X1 - e.x, e.y - Y0, Y1 - e.y) < 170;
          if (Math.random() < dt * (0.3 + 3.5 * L) * (toEdge ? 3 : e.clips > 3 ? 1.2 : 0.3)) inp.b = true;
        }
      }
    }

    /* ---------- рисование ---------- */
    function makeIcons(k) {
      const make = (w, paint) => {
        const c = document.createElement('canvas'); c.width = c.height = Math.ceil(w * k);
        const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, c.width / 2, c.height / 2); g.lineCap = 'round'; g.lineJoin = 'round'; paint(g);
        return c;
      };
      const clip = (col) => make(52, (g) => {
        g.rotate(-0.6);
        const path = () => { g.beginPath(); g.moveTo(-4, -7); g.lineTo(-4, 9); g.arc(0, 9, 4, Math.PI, 0, true); g.lineTo(4, -12); g.arc(-2.5, -12, 6.5, 0, Math.PI, true); g.lineTo(-9, 11); g.arc(0, 11, 9, Math.PI, 0, true); g.lineTo(9, -7); };
        path(); g.strokeStyle = INK; g.lineWidth = 7.5; g.stroke(); path(); g.strokeStyle = col; g.lineWidth = 3.5; g.stroke();
      });
      const coin = make(52, (g) => {
        g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.fillStyle = '#FFC93C'; g.fill(); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
        g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.lineWidth = 2.5; g.strokeStyle = '#B9790A'; g.stroke();
        g.beginPath();
        for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? 3.5 : 8.5; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        g.closePath(); g.fillStyle = INK; g.fill();
        g.fillStyle = '#FFF4C2'; g.beginPath(); g.arc(-7, -8, 3, 0, TAU); g.fill();
      });
      icons = { clips: [clip('#C9D2E8'), clip('#8EE0C8'), clip('#FFB3C6')], coin };
    }

    function paintBg(k) {
      bgK = k;
      bg = bg || document.createElement('canvas');
      bg.width = Math.round(1600 * k); bg.height = Math.round(900 * k);
      const g = bg.getContext('2d');
      g.setTransform(k, 0, 0, k, 0, 0);
      const box = (x, y, w, h, r, fill, lw) => { D.rr(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); } };
      // пол кухни далеко внизу: туда и падают
      g.fillStyle = '#F3DDB8'; g.fillRect(0, 0, 1600, 900);
      g.fillStyle = '#E9CC9C';
      for (let y = 0; y < 900; y += 60) for (let x = ((y / 60) % 2) * 60; x < 1600; x += 120) g.fillRect(x, y, 60, 60);
      // дверца
      box(X0 - 2, Y0 + 14, DW + 20, DH + 10, 46, 'rgba(43,26,61,0.45)', 0);
      box(X0 - 16, Y0 - 16, DW + 32, DH + 32, 44, '#9FD8CF', 6);
      box(X0, Y0, DW, DH, 30, '#F6FBF7', 5);
      g.fillStyle = '#E7F3EE'; D.rr(g, X0 + 26, Y0 + 26, DW - 52, DH - 52, 22); g.fill();
      g.setLineDash([16, 14]); g.lineWidth = 4; g.strokeStyle = 'rgba(215,38,61,0.45)'; D.rr(g, X0 + 26, Y0 + 26, DW - 52, DH - 52, 22); g.stroke(); g.setLineDash([]);
      // блик эмали
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.beginPath(); g.moveTo(X0 + 140, Y0 + 8); g.lineTo(X0 + 250, Y0 + 8); g.lineTo(X0 + 90, Y1 - 8); g.lineTo(X0 + 40, Y1 - 8); g.closePath(); g.fill();
      // записка и детский рисунок — бледные, чтобы не мешать
      g.save(); g.globalAlpha = 0.6;
      g.translate(X0 + DW * 0.17, Y0 + DH * 0.8); g.rotate(-0.07);
      box(-80, -55, 160, 115, 6, '#FFE9A8', 3);
      D.text(g, 'купить', 0, -22, { size: 28, font: 'hand' }); D.text(g, 'молоко!', 0, 14, { size: 28, font: 'hand' });
      g.restore();
      g.save(); g.globalAlpha = 0.55;
      g.translate(X0 + DW * 0.82, Y0 + DH * 0.78); g.rotate(0.06);
      box(-85, -65, 170, 130, 4, '#FFFFFF', 3);
      box(-40, -8, 60, 55, 2, '#FFB36B', 3);
      g.beginPath(); g.moveTo(-50, -8); g.lineTo(-10, -45); g.lineTo(30, -8); g.closePath(); g.fillStyle = '#FF6F91'; g.fill(); g.stroke();
      g.beginPath(); g.arc(52, -34, 16, 0, TAU); g.fillStyle = '#FFD23F'; g.fill(); g.stroke();
      g.fillStyle = '#8EDB4F'; g.fillRect(-75, 47, 150, 10);
      g.restore();
      // ручка сбоку
      box(X0 - 46, CY - 130, 24, 260, 12, '#D9DCE6', 4);
      box(X0 - 30, CY - 110, 18, 22, 4, '#D9DCE6', 3); box(X0 - 30, CY + 88, 18, 22, 4, '#D9DCE6', 3);
    }

    function drawBig(ctx, m) {
      const col = m.pol > 0 ? RED : BLUE, sc = 1 + Math.sin(m.hum * 40) * m.hum * 0.3;
      ctx.save(); ctx.translate(m.x, m.y); ctx.scale(sc, sc);
      ctx.fillStyle = 'rgba(43,26,61,0.28)'; ctx.beginPath(); ctx.arc(7, 10, m.r, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, m.r, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, m.r - 10, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke();
      D.text(ctx, m.ch, 0, 2, { size: m.r * 1.05, color: '#FFFFFF', outline: 10, outlineColor: INK });
      ctx.beginPath(); ctx.arc(m.r * 0.72, -m.r * 0.72, 19, 0, TAU); ctx.fillStyle = '#FFF8E7'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
      sign(ctx, m.r * 0.72, -m.r * 0.72, m.pol, 9, INK, 4.5);
      ctx.restore();
    }
    function sign(ctx, x, y, pol, s, col, w) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y);
      if (pol > 0) { ctx.moveTo(x, y - s); ctx.lineTo(x, y + s); }
      ctx.stroke(); ctx.lineCap = 'butt';
    }
    function drawCactus(ctx, c) {
      const sc = 1 + Math.sin(c.hit * 40) * c.hit * 0.35;
      ctx.save(); ctx.translate(c.x, c.y); ctx.scale(sc, sc);
      ctx.fillStyle = 'rgba(43,26,61,0.28)'; ctx.beginPath(); ctx.arc(7, 10, c.r, 0, TAU); ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, r = i % 2 ? c.r - 3 : c.r + 13; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.closePath(); ctx.fillStyle = '#4CBB5A'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, c.r - 11, 0, TAU); ctx.fillStyle = '#7ED36A'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-10, -3, 4, 0, TAU); ctx.arc(10, -3, 4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-17, -13); ctx.lineTo(-6, -8); ctx.moveTo(17, -13); ctx.lineTo(6, -8); ctx.moveTo(-8, 13); ctx.quadraticCurveTo(0, 6, 8, 13); ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(c.r * 0.55, -c.r * 0.7, 9, 0, TAU); ctx.fillStyle = '#FF6F91'; ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // силовые линии: фиолетовые бегут навстречу (тянет), оранжевые врозь (толкает)
    function links(ctx) {
      ctx.lineCap = 'round';
      const P = G.players;
      for (let pass = 0; pass < 2; pass++) {
        const att = pass === 0;
        ctx.beginPath();
        for (let i = 0; i < N; i++) {
          const a = P[i].data;
          if (a.dead > 0 || a.unmag > 0) continue;
          const link = (bx, by, br, pol, max) => {
            const dx = bx - a.x, dy = by - a.y, l = Math.hypot(dx, dy) || 1, gap = l - br - R;
            if (gap > max || gap < 8 || (a.pol !== pol) !== att) return;
            const nx = dx / l, ny = dy / l;
            for (let k = 0; k < 2; k++) {
              let t = (clock * 1.6 + k / 2) % 1;
              if (!att) t = 1 - t;
              // уголки идут от краёв к середине (тянет) или от середины (толкает)
              for (let side = 0; side < 2; side++) {
                const u = side ? R + gap - t * gap / 2 : R + t * gap / 2;
                const x = a.x + nx * u, y = a.y + ny * u, s = (side ? -1 : 1) * (att ? 1 : -1);
                ctx.moveTo(x - nx * s * 7 - ny * 8, y - ny * s * 7 + nx * 8); ctx.lineTo(x, y); ctx.lineTo(x - nx * s * 7 + ny * 8, y - ny * s * 7 - nx * 8);
              }
            }
          };
          for (let j = i + 1; j < N; j++) { const b = P[j].data; if (!(b.dead > 0) && !(b.unmag > 0)) link(b.x, b.y, R, b.pol, 160); }
          for (const m of big) link(m.x, m.y, m.r, m.pol, 130);
        }
        ctx.strokeStyle = att ? 'rgba(143,80,230,0.75)' : 'rgba(255,122,20,0.8)'; ctx.lineWidth = 4.5; ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }
    function drawPlayer(ctx, p) {
      const d = p.data;
      if (d.dead > 0) {
        const t = (2 - d.dead) / 0.6;
        if (t < 1) {
          ctx.save(); ctx.translate(d.fx, d.fy); ctx.rotate(t * 7); ctx.scale(1 - t, 1 - t);
          ctx.beginPath(); ctx.arc(0, 0, R + 2, 0, TAU); ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
          ctx.restore();
        }
        return;
      }
      const col = d.pol > 0 ? RED : BLUE;
      const pop = d.flipA > 0 ? 1 + d.flipA : 1;
      ctx.globalAlpha = d.immune > 0.6 && ((clock * 10) | 0) % 2 ? 0.55 : 1;
      ctx.fillStyle = 'rgba(43,26,61,0.3)'; ctx.beginPath(); ctx.arc(d.x + 6, d.y + 9, R + 3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(d.x, d.y, (R + 3) * pop, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(d.x, d.y, (R - 6) * pop, 0, TAU); ctx.fillStyle = '#FFF8E7'; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke();
      ctx.globalAlpha = 1;
      G.drawJelly(ctx, p, { name: false, alpha: d.immune > 0.6 && ((clock * 10) | 0) % 2 ? 0.5 : 1 });
      // значок полюса
      ctx.beginPath(); ctx.arc(d.x, d.y + R - 2, 15, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
      sign(ctx, d.x, d.y + R - 2, d.pol, 8, '#FFFFFF', 4.5);
      if (d.idleT > 3.5) D.text(ctx, 'Хр-р… шевельнись!', d.x, d.y + R + 30, { size: 22, font: 'hand', color: '#FFF8E7', outline: 6, outlineColor: INK });
      // толчок готов
      if (d.pushCd <= 0 && !p.bot) { ctx.beginPath(); ctx.arc(d.x, d.y, R + 10, -2.4, -0.75); ctx.lineWidth = 4; ctx.strokeStyle = '#FFC21A'; ctx.stroke(); }
    }
    // гроздь добычи вокруг магнита
    function drawCluster(ctx, p) {
      const d = p.data;
      if (d.dead > 0 || d.clips <= 0) return;
      const n = Math.min(10, d.clips);
      for (let i = 0; i < n; i++) {
        const a = 0.35 + (i % 6) * 0.45 + (i >= 6 ? 0.22 : 0), rr = R + 9 + (i >= 6 ? 13 : 0), side = i % 2 ? 1 : -1;
        const ang = Math.PI / 2 + side * a + Math.sin(clock * 3 + i) * 0.05;
        const x = d.x + Math.cos(ang) * rr, y = d.y + Math.sin(ang) * rr;
        const img = i % 5 === 4 ? icons.coin : icons.clips[i % 3];
        const s = i % 5 === 4 ? 32 : 35;
        ctx.drawImage(img, x - s / 2, y - s / 2, s, s);
      }
    }

    return {
      start() {
        if (G.fx) G.fx.floorY = 2000;      // вид спереди без пола: капли летят вниз
        G.players.forEach((p, i) => {
          const a = i / N * TAU - Math.PI / 2 + (N === 2 ? Math.PI / 2 : 0.3);
          const d = p.data;
          d.x = CX + Math.cos(a) * DW * 0.36; d.y = CY + Math.sin(a) * DH * 0.34;
          for (const c of cacti.concat(big)) { const l = Math.hypot(d.x - c.x, d.y - c.y); if (l < c.r + R + 30) { d.x += (d.x - c.x || 1) / (l || 1) * 70; d.y += (d.y - c.y) / (l || 1) * 70; } }
          d.vx = d.vy = 0; d.idleT = 0; d.pol = i % 2 ? -1 : 1; d.clips = 0; d.bonus = 0; d.kos = 0; d.dead = 0; d.immune = 1; d.unmag = 0; d.cling = 0; d.stun = 0;
          d.polCd = 0; d.pushCd = 1; d.flipA = 0; d.think = 0; d.polT = 0.5; d.tx = CX; d.ty = CY; d.foe = null; d.goalIt = null; d.by = null; d.byT = -9;
          G.place(p, d.x, d.y - 9, { r: JR_ });
        });
        for (let i = 0; i < 8 + N; i++) spawnItem();
        say('Разные тянутся, одинаковые отлетают!', 3);
      },

      idle(dt) { clock += dt; sync(dt); },

      update(dt) {
        clock += dt;
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        if (!late && G.left <= 15) { late = true; say('Золотая лихорадка: всё ×2!', 2.6); G.sfx('fanfare', { vol: 0.5 }); for (let i = 0; i < 5; i++) spawnItem(); }
        // буквы меняют полюс
        if (MAP === 'letters') {
          flipT -= dt;
          if (flipT <= 1.4 && !flipWarn) { flipWarn = true; say('Буквы меняют полюс!', 1.6); G.sfx('tick', { vol: 0.7 }); }
          if (flipWarn) for (const m of big) m.hum = 0.12;
          if (flipT <= 0) { flipT = late ? 8 : 14; flipWarn = false; for (const m of big) { m.pol = -m.pol; m.hum = 0.4; rings.push({ x: m.x, y: m.y, t: 0, col: m.pol > 0 ? RED : BLUE }); } G.sfx('wobble', { vol: 0.7 }); }
        }
        if (MAP === 'shake') {
          shakeT -= dt;
          if (shakeT <= 1.5 && !shakeWarn) {
            shakeWarn = 1;
            const a = Math.floor(Math.random() * 4) * Math.PI / 2;
            wobX = Math.cos(a); wobY = Math.sin(a);
            say('Дверца вот-вот хлопнет!', 1.5); G.sfx('tick', { vol: 0.8, pitch: 0.8 });
          }
          if (shakeT <= 0) {
            shakeT = late ? 6 : 10; shakeWarn = 0; wob = 0.7;
            for (const p of G.players) {
              const d = p.data;
              if (d.dead > 0) continue;
              d.vx += wobX * 390; d.vy += wobY * 390; d.unmag = 0.4;
              if (p.jelly) p.jelly.poke(-wobX, -wobY, 1);
              G.buzz(p, 180);
            }
            for (const it of items) { it.vx += wobX * G.rand(250, 450); it.vy += wobY * G.rand(250, 450); }
            G.shake(14); G.sfx('splat', { vol: 0.7, pitch: 0.55 }); G.sfx('clunk', { vol: 0.8 });
          }
        }
        stepPlayers(dt);
        const h = Math.min(dt, 1 / 30) / 2;
        for (let s = 0; s < 2; s++) { forces(h); integrate(h); }
        stepItems(dt);
        spawnT -= dt;
        const want = 9 + Math.ceil(N * 1.5);
        if (spawnT <= 0 && items.length < want) { spawnT = (late ? 0.28 : 0.6) * (N > 4 ? 0.7 : 1); spawnItem(); }
        for (const m of big) m.hum = Math.max(0, m.hum - dt);
        for (const c of cacti) c.hit = Math.max(0, c.hit - dt);
        for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > 0.4) rings.splice(i, 1); }
        wob = Math.max(0, wob - dt);
        sync(dt);
      },

      timeUp() {
        sync(1 / 60);
        const order = G.players.slice().sort((a, b) => b.score - a.score || b.data.kos - a.data.kos || b.data.clips - a.data.clips);
        const w = order[0];
        if (w && w.jelly && !(w.data.dead > 0)) { w.jelly.celebrate(); G.burst('confetti', w.data.x, w.data.y - 30, { n: 40, power: 0.8 }); }
        G.sfx('whistle', { vol: 0.6 });
        G.finish(order.every((p) => !p.score) ? null : order);
      },

      bot,

      draw(ctx) {
        const k = JELLY.pixelScale(ctx) || 1;
        if (!bg || Math.abs(k - bgK) > 0.02) { paintBg(k); makeIcons(k); }
        ctx.save();
        if (wob > 0) ctx.translate(wobX * Math.sin(wob * 30) * wob * 22, wobY * Math.sin(wob * 30) * wob * 22);
        ctx.drawImage(bg, 0, 0, 1600, 900);
        links(ctx);
        for (const c of cacti) drawCactus(ctx, c);
        for (const m of big) drawBig(ctx, m);
        for (const it of items) {
          const s = it.val >= 3 ? 44 + (it.val >= 6 ? 8 : 0) : 42, img = it.val >= 3 ? icons.coin : icons.clips[(it.rot * 2 | 0) % 3];
          const pop = Math.min(1, (clock - it.born) * 4 + 0.3);
          ctx.fillStyle = 'rgba(43,26,61,0.18)'; ctx.beginPath(); ctx.ellipse(it.x + 4, it.y + 12, 13 * pop, 6 * pop, 0, 0, TAU); ctx.fill();
          ctx.drawImage(img, it.x - s * pop / 2, it.y - s * pop / 2 + Math.sin(clock * 3 + it.rot) * 2, s * pop, s * pop);
          if (late && it.val >= 2) { ctx.beginPath(); ctx.arc(it.x, it.y, 24, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = '#FFB000'; ctx.stroke(); }
        }
        const list = G.players.slice().sort((a, b) => a.data.y - b.data.y);
        for (const p of list) { drawPlayer(ctx, p); drawCluster(ctx, p); }
        for (const r of rings) {
          const t = r.t / 0.4;
          ctx.globalAlpha = 1 - t;
          ctx.beginPath(); ctx.arc(r.x, r.y, 40 + 140 * G.ease(t), 0, TAU);
          ctx.lineWidth = 12 * (1 - t) + 3; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 8 * (1 - t) + 1; ctx.strokeStyle = r.col; ctx.stroke();
          ctx.globalAlpha = 1;
        }
        for (const p of list) {
          const d = p.data;
          if (d.dead > 0) continue;
          D.text(ctx, p.name, d.x, d.y - R - 28, { size: 22, font: 'hand', color: '#FFF8E7', outline: 6, outlineColor: INK });
          if (d.emoteT > 0) D.text(ctx, d.emote, d.x, d.y - R - 54, { size: 28, color: '#FFE14D', outline: 8, outlineColor: INK });
          if (d.clips > 0) {
            ctx.beginPath(); ctx.arc(d.x + R + 6, d.y - R + 4, 16, 0, TAU); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
            D.text(ctx, String(d.clips), d.x + R + 6, d.y - R + 5, { size: 18 });
          }
        }
        // стрелка: куда хлопнет дверца
        if (shakeWarn && ((clock * 8) | 0) % 2) {
          ctx.save(); ctx.translate(CX, CY); ctx.rotate(Math.atan2(wobY, wobX));
          ctx.beginPath(); ctx.moveTo(-90, -28); ctx.lineTo(20, -28); ctx.lineTo(20, -64); ctx.lineTo(100, 0); ctx.lineTo(20, 64); ctx.lineTo(20, 28); ctx.lineTo(-90, 28); ctx.closePath();
          ctx.fillStyle = '#FF8A2B'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      },

      destroy() { bg = null; icons = null; items = []; rings = []; },
    };
  },
});
