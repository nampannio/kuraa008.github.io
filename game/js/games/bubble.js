/* Мини-игра «Мыльная мойка»: выдувай пузыри, запирай в них соперников и лопай. Цепочка пузырей — множитель. */
ZH.registerGame({
  id: 'bubble',
  name: 'Мыльная мойка',
  goal: 'Запри соперника в мыльный пузырь и лопни прыжком! Пузыри рядом лопаются цепочкой — очки растут.',
  controls: 'Джойстик — бег, «Прыжок» — прыг и отскок от пузыря, «Дуть» — пузырь (держи дольше — больше). Поймали? Качай джойстик!',
  pad: { layout: 'move', a: 'Прыжок', b: 'Дуть', about: 'Держи «Дуть», чтобы надуть большой пузырь. В пузыре — качай джойстиком влево-вправо' },
  time: 80,
  showScores: true,
  maps: [
    { id: 'sink', name: 'Раковина' },
    { id: 'rack', name: 'Сушилка для посуды' },
    { id: 'tub', name: 'Ванночка с пеной' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK;
    const Z = G.roomy || 1, W = Math.round(1600 * Z), FLOOR = Math.round(820 * Z), R = G.JR;
    const map = G.map === 'rack' || G.map === 'tub' ? G.map : 'sink';
    const CEIL = Math.round(96 * Z);
    const STEPY = 170;

    // этажи: [левый край, ширина] в долях ширины, снизу вверх
    const ROWS = {
      sink: [[[0.02, 0.20], [0.40, 0.20], [0.78, 0.20]], [[0.19, 0.23], [0.58, 0.23]], [[0.02, 0.17], [0.40, 0.20], [0.81, 0.17]]],
      rack: [[[0.09, 0.30], [0.61, 0.30]], [[0.00, 0.20], [0.37, 0.26], [0.80, 0.20]], [[0.14, 0.24], [0.62, 0.24]]],
      tub: [[[0.11, 0.21], [0.68, 0.21]], [[0.37, 0.26]], [[0.02, 0.21], [0.77, 0.21]], [[0.27, 0.19], [0.54, 0.19]]],
    };
    const rowsDef = ROWS[map].slice();
    if (Z > 1.3 && map !== 'tub') rowsDef.push([[0.30, 0.16], [0.54, 0.16]]);
    const shelves = [];
    const yOf = (i) => map === 'tub' ? FLOOR - [165, 300, 390, 530][i] : FLOOR - STEPY * (i + 1);
    rowsDef.forEach((row, i) => { for (const q of row) shelves.push({ x: Math.round(q[0] * W), y: yOf(i), w: Math.round(q[1] * W), i }); });
    const PADS = (map === 'sink' ? [0.30, 0.70] : map === 'tub' ? [0.05, 0.50, 0.95] : [0.50]).map((f) => ({ x: Math.round(f * W - 70), w: 140, s: 0 }));
    const VENTS = map === 'rack' ? [Math.round(W * 0.29), Math.round(W * 0.71)] : [];
    const surfaces = [{ x: 0, y: FLOOR, w: W }].concat(shelves);

    const bubbles = [], cherries = [], splashes = [];
    let clock = 0, cherryT = 1, tapT = 5, sinkSide = 0, flow = 1, flowT = 0, bg = null, bgK = 0, finale = false;
    const TAP = { x: Math.round(W * 0.14), phase: 0 };   // кран: 0 тихо, 1 капает, 2 льёт
    const sprites = {};

    const mult = () => (G.left <= 15 ? 2 : 1);
    const free = (p) => !!p.body && !p.data.cage;

    /* ---------- пузыри ---------- */
    function newBubble(o) {
      const b = Object.assign({ x: 0, y: 0, vx: 0, vy: 0, r: 40, tr: 40, owner: null, who: null, cherry: null, t: 0, age: 0, life: 6, popT: -1, by: null, chain: null, ride: 0, seed: Math.random() * 7, dead: false }, o);
      bubbles.push(b);
      return b;
    }

    function blow(p) {
      const d = p.data, b = p.body, c = Math.min(1, d.charge / 1.1);
      d.charge = -1;
      d.cool = 0.35 + c * 0.3;
      if (!b) return;
      const f = p.ctrl ? p.ctrl.facing : 1;
      let dx = f, dy = 0;
      if (p.inp.y < -0.4) { dy = -1; dx = Math.abs(p.inp.x) > 0.35 ? f * 0.9 : 0; }
      else if (p.inp.y > 0.6 && !b.grounded) { dy = 1; dx = Math.abs(p.inp.x) > 0.35 ? f * 0.8 : 0; }
      const m = Math.hypot(dx, dy); dx /= m; dy /= m;
      const r = 38 + c * 56, sp = 820 - c * 470;
      const own = bubbles.filter((q) => q.owner === p && !q.who && !q.cherry && !q.dead);
      if (own.length >= 3) pop(own[0], null);
      newBubble({ x: b.x + dx * (R + r * 0.5), y: b.y + dy * (R + r * 0.5) - 6, vx: dx * sp, vy: dy * sp, r: r * 0.6, tr: r, owner: p, life: 4.5 + c * 3.5 });
      G.sfx('plop', { vol: 0.4, pitch: 1.6 - c * 0.8 });
      if (p.jelly) p.jelly.poke(-dx, -dy, 0.35 + c * 0.3);
    }

    function capture(q, b) {
      const d = q.data, body = q.body;
      d.cage = b; d.wig = 0; d.dir = 0; d.charge = -1; d.ride = null;
      b.who = q; b.tr = Math.max(b.tr, 78); b.t = 0; b.age = 0; b.life = 5.5;
      b.vx = b.vx * 0.25 + body.vx * 0.2; b.vy = -60;
      b.x = (b.x + body.x) / 2; b.y = (b.y + body.y) / 2;
      d._pl = { x: b.x, y: b.y };
      G.despawn(q);
      G.sfx('plop', { vol: 0.8, pitch: 0.7 });
      G.popup(G.pick(['Буль!', 'Оп!', 'Попался!']), b.x, b.y - b.tr - 30, '#2E86C8');
      G.buzz(q, 200);
      if (b.owner && b.owner !== q) { b.owner.data.caught++; b.owner.score += mult(); }
    }

    function release(q, b, popped) {
      const d = q.data;
      d.cage = null;
      const x = Math.max(R, Math.min(W - R, b.x)), y = Math.max(CEIL + R, Math.min(FLOOR - R, b.y));
      G.spawn(q, x, y, { pushCooldown: 99 }, { spawnAnim: false });
      q.ctrl._pushCd = 1e9;
      q.body.vy = popped ? 120 : -500;
      q.stun = popped ? 0.9 : 0;
      d.inv = popped ? 2.2 : 1.6;
    }

    function pop(b, by, chain) {
      if (b.dead) return;
      b.dead = true;
      const x = b.x, y = b.y, filled = !!(b.who || b.cherry);
      G.burst('ring', x, y, { radius: b.r * 1.7, color: '#FFFFFF' });
      G.burst('drops', x, y, { color: '#BFE9FF', n: filled ? 16 : 7, power: filled ? 0.8 : 0.4 });
      splashes.push({ x, y, r: b.r, t: 0 });
      G.sfx('pop', { vol: filled ? 0.7 : 0.35, pitch: 0.9 + (chain ? chain.n * 0.18 : 0) });
      if (by) {
        chain = chain || { n: 0, links: 0 };
        chain.links++;
        if (filled) {
          chain.n = Math.min(4, chain.n + 1);
          const base = b.who ? 3 : (b.cherry.gold ? 5 : 2);
          G.addScore(by, base * chain.n * mult(), x, y - 20);
          by.data.pops++;
          if (b.who && b.owner && b.owner !== by && b.owner !== b.who) b.owner.score += mult();
          if (chain.n > 1) { G.popup('Цепочка ×' + chain.n + '!', x, y - 80, '#D7263D'); G.shake(5 + chain.n * 2); G.burst('stars', x, y, { n: 8 + chain.n * 3, power: 1 }); G.sfx('ding', { vol: 0.6, pitch: 0.9 + chain.n * 0.15 }); }
          else G.shake(4);
          G.buzz(by, 80);
        }
        // соседние пузыри лопаются следом
        for (const o of bubbles) {
          if (o.dead || o.popT >= 0 || o.who === by) continue;
          if (Math.hypot(o.x - x, o.y - y) < o.r + b.r + 55) { o.popT = 0.14; o.by = by; o.chain = chain; }
        }
      }
      if (b.who) {
        const q = b.who;
        release(q, b, !!by);
        if (by) { G.buzz(q, 220); if (q.jelly) q.jelly.poke(0, 1, 1); }
      } else if (b.cherry && !by) {
        cherries.push({ x, y, vx: 0, vy: -100, gold: b.cherry.gold, t: 0 });
      }
    }

    function updateBubbles(dt) {
      for (const b of bubbles) {
        if (b.dead) continue;
        b.t += dt; b.age += dt;
        b.r += (b.tr - b.r) * Math.min(1, dt * 9);
        if (b.popT >= 0) { b.popT -= dt; if (b.popT <= 0) { pop(b, b.by, b.chain); continue; } }
        const full = b.who || b.cherry;
        b.vx *= Math.exp(-(full ? 1.2 : 1.7) * dt);
        const target = b.ride > 0 ? -190 : full ? -75 : -55;
        b.vy += (target - b.vy) * Math.min(1, dt * (full ? 1.5 : 2.4));
        if (full) b.vx += Math.sin(clock * 1.7 + b.seed) * 30 * dt;
        for (const vx of VENTS) if (Math.abs(b.x - vx) < 70) b.vy -= 420 * dt;
        if (map === 'tub' && b.y > FLOOR - 130) b.vx += flow * 220 * dt;
        if (TAP.phase === 2 && Math.abs(b.x - TAP.x) < 45 + b.r * 0.5) b.vy += 1100 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.7; }
        if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.7; }
        if (b.y < CEIL + b.r) { b.y = CEIL + b.r; b.vy = 20; b.vx += (b.x < W / 2 ? 1 : -1) * 18 * dt; }
        if (b.y > FLOOR - b.r) { b.y = FLOOR - b.r; b.vy = -Math.abs(b.vy) * 0.5; }
        if (b.t > b.life) pop(b, null);
      }
      // полные пузыри сбиваются в кучку, но не налезают друг на друга
      for (let i = 0; i < bubbles.length; i++) for (let j = i + 1; j < bubbles.length; j++) {
        const a = bubbles[i], c = bubbles[j];
        if (a.dead || c.dead) continue;
        const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy), min = (a.r + c.r) * 0.92;
        if (d > min || d < 0.01) continue;
        const k = (min - d) / d * 0.5 * Math.min(1, dt * 10);
        a.x -= dx * k; a.y -= dy * k; c.x += dx * k; c.y += dy * k;
      }
    }

    function touches(dt) {
      for (const b of bubbles) {
        if (b.dead) continue;
        let ridden = false;
        for (const p of G.players) {
          if (b.dead) break;
          if (!free(p) || p === b.who) continue;
          const body = p.body, dx = body.x - b.x, dy = body.y - b.y, d = Math.hypot(dx, dy);
          if (b.who || b.cherry) {
            if (d < b.r + R * 0.75 && b.age > (b.who ? 0.4 : 0.2) && !(p.stun > 0)) {
              pop(b, p);
              body.vy = Math.min(body.vy, -620); body.grounded = false;
              if (p.ctrl) p.ctrl._jumping = false;
            }
            continue;
          }
          // пустой пузырь: сверху можно ехать как на лифте
          const feet = body.y + R, top = b.y - b.r;
          if (body.vy >= -40 && Math.abs(dx) < b.r * 0.9 + 10 && feet > top - 14 && feet < b.y - b.r * 0.15 && b.age > 0.12 && (p.data.ride === b || !p.data.ride)) {
            if (p.inp.a && p.data.ride !== b) {           // отскок
              body.vy = -1320; p.ctrl._jumping = false;
              G.sfx('boing', { vol: 0.45, pitch: 1.3 });
              pop(b, null);
            } else {
              ridden = true;
              p.data.ride = b;
              body.y = top - R + 6; body.vy = Math.min(0, b.vy); body.grounded = true; body.ground = null;
              body.x += b.vx * dt;
              if (p.jelly) p.jelly.squash(0.1);
            }
            continue;
          }
          if (p.data.ride === b) p.data.ride = null;
          if (d < b.r + R * 0.55 && b.age > 0.05) {
            if (p !== b.owner && p.data.inv <= 0) capture(p, b);
            else if (dy > b.r * 0.55 && body.vy < -200) pop(b, null);
            else if (d > 1) { b.vx -= dx / d * 420 * dt; b.vy -= dy / d * 260 * dt; }
          }
          if (b.who) break;
        }
        if (b.dead) continue;
        b.ride = ridden ? b.ride + dt : 0;
        if (b.ride > 2.2) pop(b, null);
      }
      for (const p of G.players) if (p.data.ride && (p.data.ride.dead || p.data.ride.who || p.data.ride.cherry)) p.data.ride = null;
    }

    /* ---------- вишни ---------- */
    function updateCherries(dt) {
      cherryT -= dt;
      const cap = 2 + Math.ceil(G.players.length / 2) + (finale ? 3 : 0);
      if (cherryT <= 0) {
        cherryT = (finale ? 0.8 : 2.3) / Z;
        if (cherries.length < cap) cherries.push({ x: G.rand(80, W - 80), y: -40, vx: G.rand(-60, 60), vy: 0, gold: Math.random() < (finale ? 0.25 : 0.08), t: 0 });
      }
      for (let i = cherries.length - 1; i >= 0; i--) {
        const c = cherries[i];
        c.t += dt;
        const py = c.y;
        c.vy = Math.min(300, c.vy + 700 * dt);
        c.x += c.vx * dt; c.y += c.vy * dt;
        if (c.x < 24 || c.x > W - 24) { c.vx = -c.vx; c.x = Math.max(24, Math.min(W - 24, c.x)); }
        if (c.vy > 0) for (const s of surfaces) {
          if (py + 20 <= s.y && c.y + 20 >= s.y && c.x > s.x && c.x < s.x + s.w) { c.y = s.y - 20; c.vy = c.vy > 120 ? -c.vy * 0.4 : 0; c.vx *= 0.8; break; }
        }
        if (map === 'tub' && c.y > FLOOR - 40) c.x += flow * 120 * dt;
        let gone = c.t > 11;
        for (const b of bubbles) {
          if (gone) break;
          if (b.dead || b.who || b.cherry) continue;
          if (Math.hypot(b.x - c.x, b.y - c.y) < b.r + 16) {
            b.cherry = c; b.tr = Math.max(b.tr, 56); b.t = 0; b.age = 0; b.life = 7; b.vx *= 0.3;
            G.sfx('plop', { vol: 0.5, pitch: 1.2 });
            gone = true;
          }
        }
        if (!gone && c.t > 0.3) for (const p of G.players) {
          if (!free(p) || p.stun > 0 || (p.body.grounded && Math.abs(p.body.vx) < 60)) continue;   // стоящему вишня сама не засчитывается
          if (Math.hypot(p.body.x - c.x, p.body.y - c.y) < R + 14) {
            G.addScore(p, (c.gold ? 3 : 1) * mult(), c.x, c.y - 20);
            G.sfx('coin', { vol: 0.35, pitch: c.gold ? 1.4 : 1 });
            gone = true; break;
          }
        }
        if (gone) cherries.splice(i, 1);
      }
    }

    function tickWorld(dt) {
      clock += dt;
      for (const q of PADS) q.s = Math.max(0, q.s - dt * 3);
      for (let i = splashes.length - 1; i >= 0; i--) if ((splashes[i].t += dt) > 0.3) splashes.splice(i, 1);
      if (map === 'tub') {
        flowT += dt;
        if (flowT > 9) { flowT = 0; flow = -flow; G.sfx('whoosh', { vol: 0.4, pitch: 0.6 }); G.popup(flow > 0 ? 'Течение → ' : '← Течение', W / 2, FLOOR - 90, '#1C6FA8'); }
      }
      if (map === 'sink') {
        tapT -= dt;
        const was = TAP.phase;
        TAP.phase = tapT > 1.2 ? 0 : tapT > 0 ? 1 : 2;
        if (was !== 2 && TAP.phase === 2) G.sfx('whoosh', { vol: 0.5, pitch: 0.55 });
        if (tapT < -1.8) { tapT = G.rand(5, 8); sinkSide ^= 1; TAP.x = W * (sinkSide ? G.rand(0.78, 0.92) : G.rand(0.08, 0.22)); TAP.phase = 0; }
      }
    }

    /* ---------- боты ---------- */
    function goTo(p, tx, ty) {
      const b = p.body, d = p.data, feet = b.y + R;
      let ax = tx;
      p.inp.y = 0;
      if (ty < b.y - 100) {
        let step = null, best = 1e9;
        for (const s of surfaces) {
          if (s.y > feet - 60 || s.y < feet - 270) continue;
          const cx = Math.max(s.x + 40, Math.min(s.x + s.w - 40, b.x));
          const cost = Math.abs(cx - b.x) + Math.abs(Math.max(s.x, Math.min(s.x + s.w, tx)) - cx) + Math.abs(s.y - R - ty);
          if (cost < best) { best = cost; step = s; }
        }
        if (step) {
          ax = Math.max(step.x + 50, Math.min(step.x + step.w - 50, tx));
          if (Math.abs(ax - b.x) < 170 && b.grounded) d.jump = true;
        } else if (b.grounded && Math.abs(tx - b.x) < 150) d.jump = true;
      } else if (ty > b.y + 90 && b.grounded && b.ground && b.ground.kind === 'oneway') {
        const s = b.ground;
        if (tx > s.x - 40 && tx < s.x + s.w + 40) { p.inp.y = 1; d.jump = true; }
      }
      const dx = ax - b.x;
      p.inp.x = Math.abs(dx) < 16 ? 0 : Math.sign(dx);
    }

    function pickTarget(p) {
      const b = p.body, d = p.data;
      let best = 1e9, t = null;
      const cost = (x, y) => Math.abs(x - b.x) + Math.abs(y - b.y) * 1.5;
      for (const q of bubbles) {
        if (q.dead || !(q.who || q.cherry)) continue;
        const c = cost(q.x, q.y) - (q.who ? 600 : 250) - (q.owner === p ? 150 : 0);
        if (c < best && (q.y > b.y - 520)) { best = c; t = { kind: 'pop', o: q }; }
      }
      for (const c0 of cherries) {
        const c = cost(c0.x, c0.y) + 60 + (c0.y < 60 ? 600 : 0) - (c0.gold ? 250 : 0);
        if (c < best) { best = c; t = { kind: 'cherry', o: c0 }; }
      }
      for (const o of G.players) {
        if (o === p || !free(o) || o.data.inv > 0) continue;
        const c = cost(o.body.x, o.body.y) - 100 - Math.min(120, o.score * 4) + Math.random() * 280;
        if (c < best) { best = c; t = { kind: 'foe', o }; }
      }
      d.tg = t;
    }

    function botPlay(p, dt) {
      const b = p.body, d = p.data, lv = G.level;
      d.think -= dt;
      const t0 = d.tg;
      const stale = !t0 || (t0.kind === 'pop' && (t0.o.dead || !(t0.o.who || t0.o.cherry))) || (t0.kind === 'cherry' && !cherries.includes(t0.o)) || (t0.kind === 'foe' && (!free(t0.o) || t0.o.data.inv > 0));
      if (d.think <= 0 || stale) { d.think = 0.3 + (1 - lv) * 0.7 + Math.random() * 0.3; pickTarget(p); }
      const t = d.tg;
      if (!t) { goTo(p, d.home, FLOOR - R); return; }
      const o = t.o, tx = t.kind === 'foe' ? o.body.x : o.x, ty = t.kind === 'foe' ? o.body.y : o.y;
      const dx = tx - b.x, dy = ty - b.y;
      if (t.kind === 'foe') {
        if (Math.abs(dx) > 260 || Math.abs(dy) > 110) goTo(p, tx - Math.sign(dx) * 200, ty);
        else { p.inp.x = Math.abs(dx) < 110 ? -Math.sign(dx) : 0; p.inp.y = 0; }
      } else {
        goTo(p, tx, ty);
        if (Math.abs(dx) < 120 && dy < -50 && dy > -330 && b.grounded) d.jump = true;
        if (t.kind === 'pop' && dy < -300 && Math.abs(dx) < 120 && b.grounded && d.cool <= 0 && d.charge < 0) { d.hold = 0.2; }
      }
      // стрелять: по сопернику спереди или сверху
      const foe = t.kind === 'foe' ? o : null;
      if (d.charge < 0 && d.cool <= 0 && d.blow <= 0) {
        let aim = null;
        for (const q of G.players) {
          if (q === p || !free(q) || q.data.inv > 0) continue;
          const ex = q.body.x - b.x, ey = q.body.y - b.y;
          if ((Math.abs(ey) < 80 && Math.abs(ex) < 460) || (ey < -60 && ey > -360 && Math.abs(ex) < 130)) { aim = q; if (q === foe) break; }
        }
        // у вишни рядом — тоже пузырь
        if (!aim && cherries.some((c) => Math.abs(c.y - b.y) < 60 && Math.abs(c.x - b.x) < 300 && Math.abs(c.x - b.x) > 90)) aim = 'cherry';
        if (aim && Math.random() < dt * (1.2 + lv * 4)) { d.aim = aim; d.blow = 0.08 + Math.random() * (Math.random() < 0.35 ? 0.7 : 0.25); }
      }
      if (d.blow > 0) {
        d.blow -= dt;
        p.inp.b = true;
        const a = d.aim;
        if (a && a !== 'cherry' && a.body) {
          const ex = a.body.x - b.x, ey = a.body.y - b.y;
          const miss = Math.random() < (1 - lv) * 0.02;
          if (ey < -90 && Math.abs(ex) < 180) { p.inp.y = -1; if (Math.abs(ex) < 70) p.inp.x = 0; else p.inp.x = Math.sign(ex) * 0.4; }
          else p.inp.x = (miss ? -1 : 1) * Math.sign(ex || 1) * 0.2;
        }
        if (d.blow <= 0) p.inp.b = false;
      }
      // уворот от чужого пузыря
      for (const q of bubbles) {
        if (q.dead || q.owner === p || q.who || q.cherry) continue;
        const ex = b.x - q.x;
        if (Math.abs(q.y - b.y) < 70 && Math.abs(ex) < 230 && ex * q.vx > 0 && Math.abs(q.vx) > 150 && b.grounded && d.dodged !== q) {
          d.dodged = q;
          if (Math.random() < lv * 0.75) d.jump = true;
        }
      }
    }

    /* ---------- рисование ---------- */
    function bubbleSprite(color) {
      if (sprites[color]) return sprites[color];
      const c = document.createElement('canvas'), S = 200, m = S / 2;
      c.width = c.height = S;
      const x = c.getContext('2d'), r = 92;
      const g = x.createRadialGradient(m, m, r * 0.35, m, m, r);
      g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(0.75, 'rgba(160,222,255,0.22)'); g.addColorStop(1, 'rgba(120,200,255,0.55)');
      x.fillStyle = g; x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = color; x.lineWidth = 9; x.beginPath(); x.arc(m, m, r - 7, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = INK; x.lineWidth = 5; x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = '#FFFFFF'; x.lineCap = 'round'; x.lineWidth = 11; x.beginPath(); x.arc(m, m, r - 24, Math.PI * 1.08, Math.PI * 1.38); x.stroke();
      x.lineWidth = 8; x.beginPath(); x.arc(m, m, r - 24, Math.PI * 1.48, Math.PI * 1.54); x.stroke();
      x.lineWidth = 5; x.strokeStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.arc(m, m, r - 22, Math.PI * 0.18, Math.PI * 0.32); x.stroke();
      sprites[color] = c;
      return c;
    }

    function drawBubble(ctx, x, y, r, color, seed) {
      const w = 1 + Math.sin(clock * 5 + seed) * 0.035, s = r * 200 / 184;
      ctx.drawImage(bubbleSprite(color), x - s * w, y - s * (2 - w), s * 2 * w, s * 2 * (2 - w));
    }

    function cherryArt(ctx, x, y, gold, k) {
      ctx.lineWidth = 3; ctx.strokeStyle = INK;
      ctx.beginPath(); ctx.moveTo(x - 9 * k, y + 2 * k); ctx.quadraticCurveTo(x - 4 * k, y - 22 * k, x + 8 * k, y - 24 * k); ctx.moveTo(x + 11 * k, y + 4 * k); ctx.quadraticCurveTo(x + 9 * k, y - 14 * k, x + 8 * k, y - 24 * k); ctx.stroke();
      ctx.fillStyle = '#4CBB5A'; ctx.beginPath(); ctx.ellipse(x + 17 * k, y - 24 * k, 10 * k, 5 * k, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = gold ? '#FFC83D' : '#E8244F';
      for (const q of [[-9, 6], [11, 8]]) {
        ctx.beginPath(); ctx.arc(x + q[0] * k, y + q[1] * k, 12 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x + (q[0] - 4) * k, y + (q[1] - 4) * k, 3.2 * k, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = gold ? '#FFC83D' : '#E8244F';
      }
    }

    function plate(c, s) {
      const { x, y, w } = s;
      c.lineWidth = 4; c.strokeStyle = INK;
      // тень
      c.fillStyle = 'rgba(43,26,61,0.22)'; D.rr(c, x + 8, y + 10, w, 30, 14); c.fill();
      const kind = map === 'rack' ? (s.i % 2 ? 'board' : 'plate') : (s.i % 2 ? 'sponge' : 'plate');
      if (kind === 'sponge') {
        c.fillStyle = '#FFD94A'; D.rr(c, x, y, w, 36, 10); c.fill(); c.stroke();
        c.fillStyle = '#3FB36B'; D.rr(c, x + 2, y + 2, w - 4, 11, 6); c.fill();
        c.fillStyle = '#D9A91E';
        for (let i = 0; i * 29 < w - 24; i++) { c.beginPath(); c.ellipse(x + 16 + i * 29, y + 22 + (i % 3) * 3, 5, 3.5, 0, 0, Math.PI * 2); c.fill(); }
      } else if (kind === 'board') {
        D.slab(c, x, y, w, 30, '#D89A5B', 10);
        c.strokeStyle = '#A86D34'; c.lineWidth = 3;
        for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(x + 14, y + i * 9 + 2); c.lineTo(x + w - 20, y + i * 9 + 2); c.stroke(); }
      } else {
        // тарелка с донышком
        c.fillStyle = '#FFFDF6';
        c.beginPath(); c.moveTo(x + 4, y); c.lineTo(x + w - 4, y); c.quadraticCurveTo(x + w + 6, y + 6, x + w - 18, y + 18);
        c.lineTo(x + w * 0.72, y + 30); c.lineTo(x + w * 0.28, y + 30); c.lineTo(x + 18, y + 18); c.quadraticCurveTo(x - 6, y + 6, x + 4, y); c.closePath(); c.fill(); c.stroke();
        const col = ['#4D6BFE', '#FF5C7A', '#2BB89C', '#FF8A2B', '#9B6BE8'][(s.i * 2 + Math.round(x / 300)) % 5];
        c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.moveTo(x + 14, y + 11); c.lineTo(x + w - 14, y + 11); c.stroke();
        c.fillStyle = col;
        for (let i = 0; i * 44 < w - 60; i++) { c.beginPath(); c.arc(x + 36 + i * 44, y + 22, 3.5, 0, Math.PI * 2); c.fill(); }
      }
    }

    function paintBg(c) {
      const H = 900 * Z;
      const wall = map === 'rack' ? ['#FFE3B8', '#F6D29B'] : map === 'tub' ? ['#BFEBE3', '#A6DDD4'] : ['#CFE9F7', '#B9DCEF'];
      c.fillStyle = wall[0]; c.fillRect(0, 0, W, FLOOR);
      c.fillStyle = wall[1];
      const T = 100;
      for (let i = 0; i * T < W; i++) for (let j = 0; j * T < FLOOR; j++) {
        if ((i + j) % 2) c.fillRect(i * T, j * T, T, T);
      }
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 4;
      c.beginPath();
      for (let x = T; x < W; x += T) { c.moveTo(x, 0); c.lineTo(x, FLOOR); }
      for (let y = T; y < FLOOR; y += T) { c.moveTo(0, y); c.lineTo(W, y); }
      c.stroke();
      c.strokeStyle = INK; c.lineWidth = 4;
      if (map === 'rack') {
        // прутья сушилки и тарелки ребром
        for (let x = 60; x < W; x += 150) {
          c.strokeStyle = INK; c.lineWidth = 14; c.beginPath(); c.moveTo(x, FLOOR); c.lineTo(x, FLOOR - 120); c.arc(x + 25, FLOOR - 120, 25, Math.PI, 0); c.lineTo(x + 50, FLOOR); c.stroke();
          c.strokeStyle = '#C9D2DC'; c.lineWidth = 7; c.stroke();
        }
        for (let i = 0; i < 4; i++) {
          const x = W * (0.12 + i * 0.255), y = FLOOR - 70;
          c.fillStyle = ['#FFFDF6', '#FFD1DC', '#D7F0FF', '#FFF0B8'][i]; c.strokeStyle = INK; c.lineWidth = 4;
          c.beginPath(); c.ellipse(x, y, 34, 68, 0.12, 0, Math.PI * 2); c.fill(); c.stroke();
          c.beginPath(); c.ellipse(x, y, 20, 46, 0.12, 0, Math.PI * 2); c.stroke();
        }
        for (const vx of VENTS) {
          c.fillStyle = '#8A97A8'; D.rr(c, vx - 70, FLOOR - 14, 140, 18, 8); c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
          for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(vx + i * 26 - 6, FLOOR - 9); c.lineTo(vx + i * 26 + 6, FLOOR - 2); c.stroke(); }
        }
      } else {
        // борт раковины/ванночки по бокам
        const col = map === 'tub' ? '#FFFDF6' : '#C9D2DC';
        for (const x of [-30, W - 22]) { c.fillStyle = col; D.rr(c, x, FLOOR - 330, 52, 360, 24); c.fill(); c.stroke(); }
      }
      if (map === 'tub') {
        // уточка и бутылочки на полке у стены
        const dx = W * 0.5, dy = 170;
        c.fillStyle = '#FFD83D'; c.beginPath(); c.ellipse(dx, dy, 52, 34, 0, 0, Math.PI * 2); c.fill(); c.stroke();
        c.beginPath(); c.arc(dx + 32, dy - 34, 24, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = '#FF8A2B'; c.beginPath(); c.moveTo(dx + 52, dy - 38); c.lineTo(dx + 76, dy - 32); c.lineTo(dx + 52, dy - 24); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = INK; c.beginPath(); c.arc(dx + 38, dy - 40, 4, 0, Math.PI * 2); c.fill();
        D.slab(c, dx - 110, dy + 34, 220, 20, '#E2B07A', 8);
      }
      // дно
      const floorCol = map === 'sink' ? '#AEBBC9' : map === 'rack' ? '#C98B55' : '#FFFDF6';
      c.fillStyle = floorCol; c.fillRect(0, FLOOR, W, H - FLOOR);
      c.fillStyle = INK; c.fillRect(0, FLOOR - 3, W, 6);
      c.strokeStyle = 'rgba(43,26,61,0.25)'; c.lineWidth = 3;
      for (let x = 40; x < W; x += 120) { c.beginPath(); c.moveTo(x, FLOOR + 18); c.lineTo(x + 70, FLOOR + 18); c.stroke(); }
      if (map === 'sink') {
        c.fillStyle = '#6E7C8C'; c.beginPath(); c.ellipse(W / 2, FLOOR + 30, 80, 16, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
        for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(W / 2 + i * 26, FLOOR + 20); c.lineTo(W / 2 + i * 26, FLOOR + 40); c.stroke(); }
      }
      for (const s of shelves) plate(c, s);
    }

    function drawBg(ctx) {
      const m = ctx.getTransform();
      const k = Math.max(0.35, Math.min(2, m.a || 1));
      if (!bg || Math.abs(k - bgK) > 0.05) {
        bg = bg || document.createElement('canvas');
        bgK = k;
        bg.width = Math.ceil(W * k); bg.height = Math.ceil(900 * Z * k);
        const c = bg.getContext('2d');
        c.setTransform(k, 0, 0, k, 0, 0);
        paintBg(c);
      }
      ctx.drawImage(bg, 0, 0, W, 900 * Z);
      // поля за краями мира
      ctx.fillStyle = map === 'sink' ? '#AEBBC9' : map === 'rack' ? '#C98B55' : '#FFFDF6';
      ctx.fillRect(-500, FLOOR + 2, 500, 500); ctx.fillRect(W, FLOOR + 2, 500, 500); ctx.fillRect(-500, 900 * Z - 2, W + 1000, 300);
    }

    function drawTap(ctx) {
      const x = TAP.x, top = 84 * Z;
      ctx.lineWidth = 4; ctx.strokeStyle = INK;
      if (TAP.phase === 2) {
        const bot = FLOOR, w = 30 + Math.sin(clock * 30) * 3;
        ctx.fillStyle = 'rgba(105,190,240,0.75)';
        ctx.beginPath(); ctx.moveTo(x - w, top + 44); ctx.quadraticCurveTo(x - w * 0.6, (top + bot) / 2, x - w * 1.2, bot); ctx.lineTo(x + w * 1.2, bot); ctx.quadraticCurveTo(x + w * 0.6, (top + bot) / 2, x + w, top + 44); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        for (let i = 0; i < 6; i++) { const u = (clock * 2.2 + i / 6) % 1; ctx.beginPath(); ctx.arc(x + Math.sin(i * 7) * 16, top + 60 + u * (bot - top - 70), 5, 0, Math.PI * 2); ctx.fill(); }
      } else if (TAP.phase === 1) {
        ctx.fillStyle = '#69BEF0';
        for (let i = 0; i < 3; i++) { const u = (clock * 1.8 + i / 3) % 1; ctx.beginPath(); ctx.arc(x + (i - 1) * 14, top + 56 + u * u * 260, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      }
      ctx.fillStyle = '#D9E1EA';
      D.rr(ctx, x - 20, -40, 40, top + 70, 14); ctx.fill(); ctx.stroke();
      D.rr(ctx, x - 40, top + 14, 80, 34, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = TAP.phase ? '#D7263D' : '#4D6BFE'; ctx.beginPath(); ctx.arc(x, top - 6, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    function drawPads(ctx) {
      for (const q of PADS) {
        const h = 36 * (1 - q.s * 0.55), x = q.x - q.s * 8, w = q.w + q.s * 16;
        ctx.lineWidth = 4; ctx.strokeStyle = INK;
        if (map === 'tub') {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          for (let i = 0; i < 5; i++) { const cx = x + 18 + i * (w - 36) / 4; ctx.moveTo(cx + 28, FLOOR - h * 0.5); ctx.arc(cx, FLOOR - h * 0.5, 22 + (i % 2) * 8, 0, Math.PI * 2); }
          ctx.stroke(); ctx.fill();
        } else {
          D.rr(ctx, x, FLOOR - h, w, h, 14); ctx.fillStyle = '#FF8FB1'; ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x + 14, FLOOR - h + 6, w - 28, 8, 4); ctx.fill();
        }
      }
    }

    function drawWater(ctx) {
      // неглубокая вода с течением, поверх ног
      ctx.fillStyle = 'rgba(90,190,235,0.42)';
      ctx.beginPath(); ctx.moveTo(0, FLOOR);
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, FLOOR - 30 + Math.sin(x * 0.03 - clock * 3 * flow) * 7);
      ctx.lineTo(W, FLOOR); ctx.closePath(); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 9; i++) {
        const x = (((i * W / 9 + clock * 160 * flow) % W) + W) % W;
        ctx.beginPath(); ctx.moveTo(x - 14 * flow, FLOOR - 20); ctx.lineTo(x + 12 * flow, FLOOR - 12); ctx.lineTo(x - 14 * flow, FLOOR - 4); ctx.lineTo(x - 4 * flow, FLOOR - 12); ctx.closePath(); ctx.fill();
      }
    }

    return {
      start() {
        if (Z > 1) {
          const burst = G.burst, popup = G.popup;
          G.burst = (kind, x, y, o) => burst(kind, x / Z, y / Z, Object.assign({}, o, { scale: ((o && o.scale) || 1) / Z, radius: ((o && o.radius) || 70) / Z }));
          G.popup = (text, x, y, color) => popup(text, x / Z, y / Z, color);
        }
        const w = G.world({ width: W, height: FLOOR, floorY: FLOOR });
        if (G.fx) { G.fx.floorY = FLOOR / Z; G.fx.surfaces = shelves.map((s) => ({ x: s.x / Z, y: s.y / Z, w: s.w / Z })); }
        w.addSolid({ x: -100, y: CEIL - 100, w: W + 200, h: 40 });
        for (const s of shelves) w.addSolid({ x: s.x, y: s.y, w: s.w, h: 24, kind: 'oneway' });
        PADS.forEach((q, i) => w.addSolid({ x: q.x, y: FLOOR - 30, w: q.w, h: 30, kind: 'bouncy', bounce: 1500, tag: 'pad' + i }));
        w.on('bounce', (body, solid) => { const i = +String(solid.tag).slice(3); if (i >= 0) PADS[i].s = 1; });
        const n = G.players.length;
        G.shuffle(G.players).forEach((p, i) => {
          const x = 120 + (i + 0.5) * ((W - 240) / n);
          Object.assign(p.data, { cage: null, ride: null, charge: -1, cool: 0.6, inv: 1, wig: 0, dir: 0, pops: 0, caught: 0, think: 0, hold: 0, jump: false, blow: 0, aim: null, tg: null, home: x, wt: 0, held: false });
          G.spawn(p, x, (i % 2 ? 300 : 600) * Z, { pushCooldown: 99 });
          p.ctrl._pushCd = 1e9;
        });
      },

      idle(dt) {
        G.step(dt); tickWorld(dt);
        for (const p of G.players) if (p.data.cage) G.place(p, p.data.cage.x, p.data.cage.y + 6, { grounded: false, dt });
      },

      update(dt) {
        if (!finale && G.left <= 15) { finale = true; cherryT = 0; G.popup('Пенная буря! Очки ×2', W / 2, 250 * Z, '#D7263D'); G.sfx('fanfare', { vol: 0.5 }); G.shake(6); }
        G.status(finale ? 'Пенная буря: очки ×2' : '');
        for (const p of G.players) {
          const d = p.data;
          d.inv = Math.max(0, d.inv - dt);
          d.cool -= dt;
          if (d.cage) {
            // раскачка: смены направления джойстика
            const dir = p.inp.x > 0.45 ? 1 : p.inp.x < -0.45 ? -1 : 0;
            if (dir && dir !== d.dir) { d.wig += 0.115; d.dir = dir; d.cage.vx += dir * 70; if (p.jelly) p.jelly.poke(dir, 0, 0.5); }
            if (p.inp.aPressed) d.wig += 0.035;
            d.wig = Math.max(0, d.wig - dt * 0.12);
            if (d.wig >= 1) { const b = d.cage; b.who = null; release(p, b, false); pop(b, null); G.popup('Свобода!', p.body.x, p.body.y - 110, '#1E9E8F'); G.sfx('pop', { vol: 0.6, pitch: 1.3 }); }
            continue;
          }
          if (!p.body) continue;
          p.ctrl.runSpeed = d.charge >= 0 ? 400 : 560;
          // пузырь надувается, пока держат «Дуть»
          if (p.stun > 0) d.charge = -1;
          else if (d.charge < 0) { if (p.inp.b && !d.held && d.cool <= 0) d.charge = 0; else if (p.inp.bPressed && d.cool <= 0) d.charge = 0; }
          if (d.charge >= 0) {
            d.charge += dt;
            if (!p.inp.b || d.charge > 1.8) blow(p);
          }
          d.held = p.inp.b;
          if (d.ride && p.inp.aPressed) {
            const b = d.ride;
            d.ride = null;
            p.body.vy = -1320; p.body.grounded = false; p.ctrl._jumping = false; p.ctrl._coy = 0; p.ctrl._buf = 0;
            G.sfx('boing', { vol: 0.45, pitch: 1.3 });
            pop(b, null);
          }
          for (const vx of VENTS) if (Math.abs(p.body.x - vx) < 70 && p.body.y > FLOOR - 200) { if (p.body.vy > -520) p.body.vy -= 3000 * dt; p.body.grounded = false; }
          if (TAP.phase === 2 && Math.abs(p.body.x - TAP.x) < 46 && !p.body.grounded) p.body.vy += 1800 * dt;
          if (map === 'tub' && p.body.y > FLOOR - R - 12) p.body.x = Math.max(R, Math.min(W - R, p.body.x + flow * 170 * dt));
        }
        G.step(dt);
        tickWorld(dt);
        updateBubbles(dt);
        touches(dt);
        updateCherries(dt);
        for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].dead) bubbles.splice(i, 1);
        for (const p of G.players) if (p.data.cage) G.place(p, p.data.cage.x, p.data.cage.y + 6 + Math.sin(clock * 4 + p.data.cage.seed) * 3, { grounded: false, dt });
      },

      timeUp() {
        const key = (p) => p.score * 10000 + p.data.pops * 100 + p.data.caught;
        const list = G.players.slice().sort((a, b) => key(b) - key(a));
        const order = [];
        for (const p of list) {
          const last = order[order.length - 1];
          if (last && key(last[0]) === key(p)) last.push(p); else order.push([p]);
        }
        const w = order[0];
        if (w) for (const p of w) if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
        G.finish(order);
      },

      bot(p, dt) {
        const d = p.data, lv = G.level;
        d.jump = false;
        if (d.cage) {
          p.inp.a = false; p.inp.b = false; p.inp.y = 0;
          d.wt -= dt;
          if (d.wt <= 0) { d.wt = 0.34 - lv * 0.19 + Math.random() * 0.16; p.inp.x = p.inp.x > 0 ? -1 : 1; }
          return;
        }
        if (!p.body || p.stun > 0) { p.inp.b = false; return; }
        botPlay(p, dt);
        if (lv < 0.5) p.inp.x *= 0.82;
        // прыжок: нажать-отпустить
        if (d.hold > 0) d.hold -= dt;
        if (d.jump && d.hold <= 0.06) {
          if (p.inp.a) { p.inp.a = false; d.hold = 0; }
          else { p.inp.a = true; d.hold = 0.3; }
        } else if (d.hold <= 0) p.inp.a = false;
      },

      draw(ctx) {
        ctx.save();
        ctx.scale(1 / Z, 1 / Z);
        drawBg(ctx);
        if (map !== 'tub') drawPads(ctx);
        if (map === 'sink') drawTap(ctx);
        if (VENTS.length) {
          ctx.fillStyle = '#FFFFFF';
          for (const vx of VENTS) for (let i = 0; i < 6; i++) {
            const u = (clock * 0.7 + i / 6) % 1;
            ctx.globalAlpha = (1 - u) * 0.55;
            ctx.beginPath(); ctx.arc(vx + Math.sin(i * 2.4 + clock * 3) * (10 + u * 34), FLOOR - 24 - u * 260, 9 + u * 16, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
        for (const c of cherries) cherryArt(ctx, c.x, c.y, c.gold, 1);
        for (const p of G.players) {
          if (!p.jelly || p.data.cage) continue;
          const inv = p.data.inv > 0 && p.stun <= 0 && Math.sin(clock * 22) > 0.2;
          G.drawJelly(ctx, p, { alpha: inv ? 0.6 : 1 });
          if (p.data.charge >= 0 && p.body) {
            const c = Math.min(1, p.data.charge / 1.1), r = 38 + c * 56, f = p.ctrl.facing, up = p.inp.y < -0.4;
            drawBubble(ctx, p.body.x + (up ? 0 : f * (R + r * 0.45)), p.body.y - (up ? R + r * 0.55 : 6), r * (0.5 + c * 0.5), p.color, 1);
          }
        }
        for (const p of G.players) if (p.data.cage && p.jelly) G.drawJelly(ctx, p, {});
        for (const b of bubbles) {
          if (b.cherry) cherryArt(ctx, b.x, b.y + 4 + Math.sin(clock * 3 + b.seed) * 4, b.cherry.gold, 1.1);
          // пузырь в конце жизни мигает
          if (!(b.life - b.t < 1 && Math.sin(clock * 24) > 0.4 && b.who)) drawBubble(ctx, b.x, b.y, b.r, b.owner ? b.owner.color : '#FFFFFF', b.seed);
        }
        for (const p of G.players) {
          const b = p.data.cage;
          if (!b) continue;
          const y = b.y + b.r + 10, w = 92;
          D.rr(ctx, b.x - w / 2, y, w, 15, 7); ctx.fillStyle = '#FFF8E7'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
          if (p.data.wig > 0.03) { ctx.fillStyle = '#2BB89C'; D.rr(ctx, b.x - w / 2 + 2, y + 2, (w - 4) * Math.min(1, p.data.wig), 11, 5); ctx.fill(); }
          if (!p.bot && !p.offline) D.text(ctx, '← Качай! →', b.x, y + 36, { size: 26 * Z, font: 'hand', color: '#FFE14D', outline: 7 * Z });
        }
        for (const s of splashes) {
          const k = s.t / 0.3;
          ctx.globalAlpha = 1 - k; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = 'round';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r0 = s.r * (0.9 + k * 0.5), r1 = r0 + 18; ctx.moveTo(s.x + Math.cos(a) * r0, s.y + Math.sin(a) * r0); ctx.lineTo(s.x + Math.cos(a) * r1, s.y + Math.sin(a) * r1); }
          ctx.stroke(); ctx.globalAlpha = 1;
        }
        if (map === 'tub') { drawWater(ctx); drawPads(ctx); }
        ctx.restore();
      },
    };
  },
});
