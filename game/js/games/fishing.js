/* Мини-игра «Рыбалка в супе»: желейки сидят на краю огромной кастрюли и удят.
   Джойстик влево/вправо — крючок, «Забросить»: закинуть → остановить на глубине → вытащить; клюнуло (!) — жми ещё раз.
   Фрикаделька +1, пельмень +2, золотая макаронина +5 (упирается — жми часто), перчинка цепляется сама: −2.
   Рыбки-морковки только дразнят (?). «Дёрнуть» — сорвать улов у соседа, чья леска рядом. Под конец суп закипает. */
ZH.registerGame({
  id: 'fishing',
  name: 'Рыбалка в супе',
  goal: 'Налови в кастрюле больше всех! Забрось крючок и, когда клюнет «!», жми «Забросить». Перчинку обходи стороной.',
  controls: 'Джойстик — вести крючок · «Забросить»: закинуть, остановить, подсечь · «Дёрнуть» — дёрнуть соседскую леску рядом',
  pad: { layout: 'move', a: 'Забросить', b: 'Дёрнуть' },
  time: 70,
  elimination: false,
  showScores: true,

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const LV = G.level == null ? 0.65 : G.level;
    const wide = G.players.length > 4;
    const L = wide ? 70 : 220, R = 1600 - L;            // стенки кастрюли
    const RIM = 322, SURF = 392, BOTTOM = 792;
    const REST = 362, LOW = BOTTOM - 36;                 // крючок: у поверхности и у самого дна
    const BOIL_T = 20;
    const clamp = G.clamp, rnd = (a, b) => a + Math.random() * (b - a);
    const KIND = [
      { name: 'Фрикаделька', pts: 1, r: 23, v: [35, 75] },
      { name: 'Пельмень', pts: 2, r: 27, v: [50, 100] },
      { name: 'Золотая макаронина', pts: 5, r: 30, v: [110, 165] },
      { name: 'Перчинка', pts: -2, r: 22, v: [45, 90] },
      { name: 'Морковка', pts: 0, r: 26, v: [90, 150] },
    ];
    const MEAT = 0, PELMEN = 1, GOLD = 2, PEPPER = 3, CARROT = 4;
    const items = [], bubbles = [], flames = [], flying = [];
    let clock = 0, boil = false, over = false, goldT = 6, spawnT = 0, bg = null, sprites = null, plopT = 0, best = -1e9;
    const dbg = G.fishingDbg = { casts: 0, bites: 0, caught: [0, 0, 0, 0], missed: 0, nibbles: 0, fooled: 0, yanks: 0, dodged: 0, goldLost: 0 };
    for (let i = 0; i < 46; i++) bubbles.push({ x: rnd(L + 20, R - 20), y: rnd(SURF, BOTTOM), r: rnd(3, 10), v: rnd(30, 70), ph: rnd(0, 6) });

    const say = (p, s, t) => { p.data.emo = s; p.data.emoT = t || 1.2; };
    const inWater = (d) => d.state !== 'idle';
    const speedK = () => (boil ? 1.55 : 1);

    /* ---------- живность ---------- */
    function spawn(kind) {
      const k = KIND[kind], side = Math.random() < 0.5 ? -1 : 1;
      items.push({
        kind, x: rnd(L + 70, R - 70), y: BOTTOM + 30, base: rnd(SURF + 70, LOW - 6),
        vx: rnd(k.v[0], k.v[1]) * side, ph: rnd(0, 6), held: null, rise: 0, dash: 0, target: null, nib: 0, shy: rnd(1, 4), life: 0,
      });
    }
    function wanted() {
      const n = G.players.length;
      return [Math.round(3 + n * 0.65), Math.round(2 + n * 0.45), 0, 2 + (n > 3 ? 1 : 0) + (n > 6 ? 1 : 0), n > 4 ? 3 : 2];
    }
    function stock(dt) {
      const have = [0, 0, 0, 0, 0];
      for (const it of items) have[it.kind]++;
      spawnT -= dt; goldT -= dt;
      if (spawnT <= 0) {
        spawnT = boil ? 0.25 : 0.55;
        const w = wanted(), need = [];
        for (let k = 0; k < 5; k++) if (have[k] < w[k]) need.push(k);
        if (need.length) spawn(G.pick(need));
      }
      if (goldT <= 0 && have[GOLD] < (G.players.length > 5 ? 2 : 1)) {
        goldT = boil ? 5 : 11;
        spawn(GOLD);
        G.popup('Золотая макаронина!', 800, 470, '#D7263D'); G.sfx('ding', { vol: 0.5, pitch: 1.4 });
      }
    }

    function release(it, dash) {
      it.held = null; it.base = clamp(it.y, SURF + 60, LOW);
      it.dash = dash == null ? 1 : dash; it.shy = 1.2;
    }

    function moveItems(dt) {
      for (const it of items) {
        it.life += dt; it.shy -= dt;
        if (it.held) {
          const d = it.held.data;
          it.x = d.hx + Math.sin(clock * 17) * (d.state === 'fight' ? 9 : 3);
          it.y = d.hy + KIND[it.kind].r * 0.7;
          continue;
        }
        it.dash = Math.max(0, it.dash - dt);
        if (it.kind === CARROT && teaser(it, dt)) continue;
        it.x += it.vx * speedK() * (1 + it.dash * 2.2) * dt;
        const r = KIND[it.kind].r;
        if (it.x < L + r + 8) { it.x = L + r + 8; it.vx = Math.abs(it.vx); }
        if (it.x > R - r - 8) { it.x = R - r - 8; it.vx = -Math.abs(it.vx); }
        const ty = it.base + Math.sin(clock * (boil ? 3.4 : 1.7) + it.ph) * (boil ? 30 : 14);
        it.y += (ty - it.y) * Math.min(1, dt * 2.2);
      }
    }

    // морковка подплывает к крючку, дёргает и удирает
    function teaser(it, dt) {
      if (!it.target) {
        if (it.shy > 0) return false;
        const free = G.players.filter((p) => (p.data.state === 'sink' || p.data.state === 'hold') && !p.data.nibbler && Math.abs(p.data.hx - it.x) < 420);
        if (!free.length) { it.shy = 0.5; return false; }
        it.target = G.pick(free); it.nib = 0;
      }
      const p = it.target, d = p.data;
      if (d.state !== 'sink' && d.state !== 'hold') { flee(it); return false; }
      const side = it.x < d.hx ? -1 : 1;
      const tx = d.hx + side * 30, ty = d.hy + 14;
      if (it.nib <= 0) {
        const dx = tx - it.x, dy = ty - it.y, l = Math.hypot(dx, dy) || 1, st = Math.min(l, 250 * speedK() * dt);
        it.x += dx / l * st; it.y += dy / l * st; it.vx = -side * Math.abs(it.vx);
        if (l < 6) {
          if (d.nibbler) { flee(it); return false; }
          it.nib = 0.75; d.nibbler = it; dbg.nibbles++;
          G.sfx('blip', { vol: 0.3, pitch: 1.6 });
        }
      } else {
        it.nib -= dt;
        it.x = tx + Math.sin(clock * 30) * 6; it.y = ty;
        if (it.nib <= 0) { G.popup('хи-хи!', it.x, it.y - 30, '#FF8A3D'); flee(it); }
      }
      return true;
    }
    function flee(it) {
      if (it.target && it.target.data.nibbler === it) it.target.data.nibbler = null;
      it.target = null; it.nib = 0; it.dash = 0.9; it.shy = rnd(3, 6); it.base = clamp(it.y + rnd(-90, 90), SURF + 60, LOW);
    }

    /* ---------- рыбак ---------- */
    function cast(p) {
      const d = p.data;
      d.state = 'sink'; dbg.casts++;
      d.swing = 0.3;
      G.sfx('throw', { vol: 0.25, pitch: 1.2 });
    }
    function splash(x, y, color, n) { G.burst('drops', x, y, { color, n: n || 8, power: 0.5 }); }

    function bite(p, it) {
      const d = p.data;
      d.back = d.state; d.state = 'bite'; d.item = it; it.held = p; it.target = null;
      d.win = it.kind === PEPPER ? 0.55 : it.kind === GOLD ? 0.85 : 1.05;
      d.biteX = d.hx; dbg.bites++;
      if (d.nibbler) flee(d.nibbler);
      G.sfx(it.kind === PEPPER ? 'sizzle' : 'plop', { vol: 0.45, pitch: 1.2 });
      G.buzz(p, it.kind === PEPPER ? 60 : 140);
    }
    function hook(p) {
      const d = p.data;
      if (d.item.kind === GOLD) {
        d.state = 'fight'; d.pull = 0.35; say(p, 'Упирается!', 1);
        G.sfx('wobble', { vol: 0.5, pitch: 1.3 }); G.shake(4);
      } else {
        d.state = 'reel';
        G.sfx('grab', { vol: 0.4 });
      }
      splash(d.hx, d.hy, '#FFE9A8', 5);
      if (p.jelly) p.jelly.poke(0, 1, 0.5);
    }

    function land(p) {
      const d = p.data, it = d.item;
      d.state = 'idle'; d.item = null; d.hy = REST;
      if (!it) return;
      items.splice(items.indexOf(it), 1);
      const k = KIND[it.kind];
      dbg.caught[it.kind]++;
      flying.push({ kind: it.kind, x: d.hx, y: SURF, tx: d.seat, ty: d.y, t: 0 });
      G.addScore(p, k.pts, d.seat, d.y - 90);
      splash(d.hx, SURF, '#FFD98A', 12);
      plop();
      if (it.kind === PEPPER) {
        d.hot = 2.6; say(p, G.pick(['ОСТРО!', 'Горю-у-у!', 'Воды!']), 1.8);
        if (p.jelly) p.jelly.poke(0, -1, 1);
        G.sfx('sizzle', { vol: 0.7 }); G.shake(7); G.buzz(p, 300);
      } else {
        say(p, G.pick(it.kind === GOLD ? ['МАКАРОНИЩЕ!', 'Золотая!'] : ['Ням!', 'Есть!', 'Моё!', 'Вкусно!']), 1.1);
        if (p.jelly) { if (it.kind === GOLD && p.jelly.celebrate) p.jelly.celebrate(); else p.jelly.squash(0.5); }
        G.sfx(it.kind === GOLD ? 'goal' : 'coin', { vol: it.kind === GOLD ? 0.7 : 0.45, pitch: it.kind === PELMEN ? 1.2 : 1 });
        if (it.kind === GOLD) { G.burst('confetti', d.seat, d.y - 40, { n: 30 }); G.shake(8); }
      }
    }
    function plop() { if (plopT <= 0) { G.sfx('splat', { vol: 0.3, pitch: 1.7 }); plopT = 0.12; } }

    function yank(p) {
      const d = p.data;
      d.cdB = 3.2; d.swing = 0.3;
      let q = null, near = 150;
      for (const o of G.players) {
        if (o === p || !inWater(o.data)) continue;
        const dist = Math.abs(o.data.hx - d.hx);
        if (dist < near) { near = dist; q = o; }
      }
      if (!q) { d.cdB = 0.8; G.sfx('whoosh', { vol: 0.2, pitch: 1.5 }); return; }
      const v = q.data;
      dbg.yanks++;
      if (v.item) { if (v.item.kind === GOLD) dbg.goldLost++; release(v.item); v.item = null; }
      if (v.nibbler) flee(v.nibbler);
      v.state = 'idle'; v.hy = REST; v.stun = 0.8;
      say(q, G.pick(['Эй!', 'Мой улов!', 'Ну всё!']), 1.2); say(p, 'Хе-хе', 0.8);
      if (q.jelly) q.jelly.poke(Math.sign(v.seat - d.seat) || 1, -0.5, 1);
      splash(v.hx, SURF, '#FFD98A', 10);
      G.popup('Дёрг!', v.hx, SURF - 20, '#D7263D');
      G.sfx('whoosh', { vol: 0.5 }); G.sfx('bump', { vol: 0.5 }); G.shake(5); G.buzz(q, 200);
    }

    function angler(p, dt) {
      const d = p.data, inp = p.inp;
      d.cdB -= dt; d.stun -= dt; d.swing -= dt;
      if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
      if (d.hot > 0) d.hot -= dt;
      const lock = d.state === 'bite' && d.item.kind !== PEPPER;
      const mv = lock ? 0 : d.state === 'fight' || d.state === 'reel' ? 130 : 430;
      d.hx = clamp(d.hx + clamp(inp.x, -1, 1) * mv * dt, d.min, d.max);
      const stunned = d.stun > 0 || d.hot > 1.2;
      const a = inp.aPressed && !stunned;
      if (inp.bPressed && !stunned && d.cdB <= 0) yank(p);

      if (d.state === 'idle') {
        d.hy += (REST - d.hy) * Math.min(1, dt * 12);
        if (a) cast(p);
      } else if (d.state === 'sink' || d.state === 'hold') {
        if (d.state === 'sink') {
          const was = d.hy;
          d.hy = Math.min(LOW, d.hy + 270 * speedK() * dt);
          if (was < SURF && d.hy >= SURF) { splash(d.hx, SURF, '#FFD98A', 6); plop(); }
          if (d.hy >= LOW) d.state = 'hold';
        }
        if (a) {
          if (d.nibbler) { dbg.fooled++; say(p, 'Обманули!', 1.2); flee(d.nibbler); d.state = 'reel'; }
          else d.state = d.state === 'sink' ? 'hold' : 'reel';
          return;
        }
        for (const it of items) {
          if (it.held || it.kind === CARROT || it.shy > 0 || it.y > BOTTOM) continue;
          if (Math.hypot(it.x - d.hx, it.y - (d.hy + 12)) < KIND[it.kind].r + 7) { bite(p, it); break; }
        }
      } else if (d.state === 'bite') {
        const it = d.item;
        d.win -= dt;
        if (it.kind === PEPPER) {
          if (Math.abs(d.hx - d.biteX) > 34) { dbg.dodged++; release(it, 0.3); d.item = null; d.state = d.back; G.popup('Увернулся!', d.hx, d.hy - 40, '#1E9E8F'); }
          else if (d.win <= 0 || a) hook(p);
        } else if (a) hook(p);
        else if (d.win <= 0) { dbg.missed++; release(it); d.item = null; d.state = d.back; G.popup('Уплыл…', d.hx, d.hy - 30, '#7A5A8E'); }
      } else if (d.state === 'fight') {
        if (a) { d.pull += 0.13; d.hy -= 16; d.swing = 0.12; G.sfx('blip', { vol: 0.25, pitch: 0.9 + d.pull }); if (p.jelly) p.jelly.poke(0, 1, 0.3); }
        d.pull -= (boil ? 0.3 : 0.24) * dt;
        if (Math.random() < dt * 9) splash(d.hx + rnd(-30, 30), Math.max(SURF, d.hy), '#FFE9A8', 2);
        if (d.pull >= 1) d.state = 'reel';
        else if (d.pull <= 0) { dbg.goldLost++; release(d.item, 1.4); d.item = null; d.state = 'idle'; say(p, 'Сорвалась!', 1.4); G.sfx('wobble', { vol: 0.5, pitch: 0.7 }); }
      } else if (d.state === 'reel') {
        d.hy -= 430 * speedK() * dt;
        if (d.hy <= REST) land(p);
        else if (a && !d.item) cast(p);
      }
    }

    /* ---------- декорации ---------- */
    function decor(dt) {
      clock += dt; plopT -= dt;
      const k = boil ? 2.6 : 1;
      for (let i = 0; i < (boil ? bubbles.length : 22); i++) {
        const b = bubbles[i];
        b.y -= b.v * k * dt;
        if (b.y < SURF + 4) { b.y = BOTTOM - 8; b.x = rnd(L + 20, R - 20); }
      }
      for (let i = flying.length - 1; i >= 0; i--) if ((flying[i].t += dt) > 0.55) flying.splice(i, 1);
      for (const p of G.players) {
        const d = p.data;
        if (d.hot > 0 && Math.random() < dt * 26) flames.push({ x: d.seat + d.face * 34, y: d.y + 8, vx: d.face * rnd(110, 240), vy: rnd(-50, 30), t: 0 });
      }
      for (let i = flames.length - 1; i >= 0; i--) {
        const f = flames[i]; f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.t > 0.42) flames.splice(i, 1);
      }
      for (const p of G.players) {
        const d = p.data;
        G.place(p, d.seat + (d.hot > 0 ? Math.sin(clock * 50) * 3 : 0), d.y - (d.hot > 1.8 ? Math.abs(Math.sin(clock * 16)) * 16 : 0),
          { r: d.r, facing: d.face, grounded: true, dt });
      }
    }

    /* ---------- боты ---------- */
    function press(p) { if (!p.data.was) p.data.want = true; }

    function choose(p) {
      const d = p.data;
      let pick = null, top = -1e9;
      for (const it of items) {
        if (it.held || it.kind === PEPPER || it.kind === CARROT || it.y > LOW + 20) continue;
        if (it.x < d.min - 40 || it.x > d.max + 40) continue;
        let v = KIND[it.kind].pts * (60 + LV * 90) - Math.abs(it.x - d.hx) * 0.5 - (it.y - SURF) * 0.2 + rnd(0, 60 + (1 - LV) * 320);
        for (const o of G.players) if (o !== p && o.data.goal === it) v -= 90 * LV;
        if (v > top) { top = v; pick = it; }
      }
      d.goal = pick;
      d.err = rnd(-1, 1) * (1 - LV) * 90;
    }

    function bot(p, dt) {
      const d = p.data, inp = p.inp;
      d.think -= dt;
      inp.x = 0; d.want = false;
      if (d.state === 'bite') {
        if (d.react == null) d.react = 0.16 + (1 - LV) * 0.45 + rnd(0, 0.3);
        d.react -= dt;
        if (d.item.kind === PEPPER) {
          if (d.react < 0.35 && d.dodge) inp.x = d.biteX > (d.min + d.max) / 2 ? -1 : 1;
        } else if (d.react <= 0) press(p);
      } else {
        d.react = null; d.dodge = Math.random() < 0.3 + LV * 0.65;
        if (d.state === 'fight') {
          d.tap -= dt;
          if (d.tap <= 0) { d.tap = 1 / (3.4 + LV * 4.6); press(p); }
        } else {
          let it = d.goal;
          if (!it || it.held || items.indexOf(it) < 0 || d.think <= 0) { choose(p); d.think = 1.1 + (1 - LV) * 1.4; it = d.goal; }
          if (it) {
            const eta = Math.max(0, it.y - d.hy) / 270;
            const tx = clamp(it.x + it.vx * speedK() * eta * LV + d.err, d.min, d.max);
            const dx = tx - d.hx;
            if (Math.abs(dx) > 9) inp.x = clamp(dx / 40, -1, 1) * (0.55 + LV * 0.45);
            if (d.state === 'idle') { if (Math.abs(dx) < 70 && d.stun <= 0) press(p); }
            else if (d.state === 'sink') { if (d.hy + 12 > it.y - 4) press(p); }
            else if (d.state === 'hold' && (it.y < d.hy - 45 || d.hy < it.y - 70)) press(p);
          }
          // обойти перчинку
          if (d.state === 'sink' || d.state === 'hold') for (const q of items) {
            if (q.kind === PEPPER && !q.held && Math.abs(q.y - d.hy) < 46 && Math.abs(q.x - d.hx) < 40 + LV * 55 && LV > 0.5) { inp.x = q.x > d.hx ? -1 : 1; break; }
          }
          if (d.nibbler) { d.want = false; if (Math.random() < dt * (1 - LV) * 2.5) press(p); }
        }
      }
      // соседа с уловом можно и дёрнуть
      inp.b = false;
      if (d.cdB <= 0 && d.state !== 'bite' && d.state !== 'fight') for (const o of G.players) {
        const v = o.data;
        if (o !== p && v.item && v.item.kind !== PEPPER && Math.abs(v.hx - d.hx) < 140 && Math.random() < dt * (v.item.kind === GOLD ? 1.2 : 0.2) * LV) { inp.b = true; break; }
      }
      inp.a = d.want; d.was = d.want;
    }

    /* ---------- рисование ---------- */
    function sprite(w, h, paint) {
      const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
      const x = c.getContext('2d'); x.setTransform(2, 0, 0, 2, w, h); x.lineJoin = x.lineCap = 'round'; x.strokeStyle = INK; x.lineWidth = 4;
      paint(x);
      return { c, w, h };
    }
    const dot = (x, a, b, r, col) => { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fillStyle = col; x.fill(); };
    const eyes = (x, a, b) => { dot(x, a - 8, b, 4, INK); dot(x, a + 8, b, 4, INK); dot(x, a - 9, b - 1.5, 1.4, '#FFF'); dot(x, a + 7, b - 1.5, 1.4, '#FFF'); };
    function makeSprites() {
      return [
        sprite(70, 66, (x) => {   // фрикаделька
          x.beginPath(); x.arc(0, 0, 27, 0, TAU); x.fillStyle = '#A8562E'; x.fill(); x.stroke();
          for (const q of [[-12, -14, 5], [13, -8, 4], [-16, 9, 4], [11, 15, 5], [0, -18, 3]]) dot(x, q[0], q[1], q[2], '#7D3B1D');
          dot(x, -10, -12, 4, '#D98A5A'); eyes(x, 0, 0);
          x.lineWidth = 3; x.beginPath(); x.arc(0, 6, 6, 0.2, Math.PI - 0.2); x.stroke();
        }),
        sprite(84, 68, (x) => {   // пельмень
          x.beginPath(); x.moveTo(-34, 8); x.quadraticCurveTo(-32, -15, -18, -18); x.quadraticCurveTo(-10, -30, 0, -23); x.quadraticCurveTo(10, -30, 18, -18);
          x.quadraticCurveTo(32, -15, 34, 8); x.quadraticCurveTo(0, 30, -34, 8); x.closePath(); x.fillStyle = '#FFF0CD'; x.fill(); x.stroke();
          x.lineWidth = 3; x.beginPath(); x.moveTo(-15, -17); x.lineTo(-10, -9); x.moveTo(0, -23); x.lineTo(0, -12); x.moveTo(15, -17); x.lineTo(10, -9); x.stroke();
          eyes(x, 0, 0); x.beginPath(); x.arc(0, 6, 5, 0.2, Math.PI - 0.2); x.stroke();
        }),
        sprite(90, 70, (x) => {   // золотая макаронина-рожок
          const path = () => { x.beginPath(); x.arc(0, 12, 26, Math.PI * 1.02, Math.PI * 1.98); };
          path(); x.lineWidth = 30; x.strokeStyle = INK; x.stroke();
          path(); x.lineWidth = 22; x.strokeStyle = '#FFC61A'; x.stroke();
          x.beginPath(); x.arc(0, 12, 31, Math.PI * 1.15, Math.PI * 1.6); x.lineWidth = 5; x.strokeStyle = '#FFF3A8'; x.stroke();
          x.strokeStyle = INK; x.lineWidth = 3; eyes(x, 0, -14);
          x.beginPath(); x.moveTo(-6, -6); x.quadraticCurveTo(2, -2, 8, -8); x.stroke();
        }),
        sprite(64, 76, (x) => {   // перчинка
          x.beginPath(); x.moveTo(-18, -16); x.quadraticCurveTo(0, -28, 18, -16); x.quadraticCurveTo(28, 6, 8, 22); x.quadraticCurveTo(0, 28, 4, 34);
          x.quadraticCurveTo(-30, 22, -18, -16); x.closePath(); x.fillStyle = '#E5232F'; x.fill(); x.stroke();
          x.lineWidth = 8; x.strokeStyle = '#3B8F4A'; x.beginPath(); x.moveTo(0, -21); x.quadraticCurveTo(0, -32, 10, -34); x.stroke();
          x.strokeStyle = INK; x.lineWidth = 3; x.beginPath(); x.moveTo(-14, -9); x.lineTo(-4, -4); x.moveTo(14, -9); x.lineTo(4, -4); x.stroke();
          eyes(x, 0, 1); x.beginPath(); x.arc(0, 15, 6, Math.PI + 0.3, TAU - 0.3); x.stroke();
        }),
        sprite(100, 56, (x) => {   // рыбка-морковка, носом вправо
          x.fillStyle = '#3BB273';
          for (const a of [-0.6, 0, 0.6]) { x.save(); x.translate(-24, 0); x.rotate(a); x.beginPath(); x.ellipse(-12, 0, 13, 5, 0, 0, TAU); x.fill(); x.stroke(); x.restore(); }
          x.beginPath(); x.moveTo(-28, -15); x.quadraticCurveTo(8, -20, 40, 0); x.quadraticCurveTo(8, 20, -28, 15); x.quadraticCurveTo(-36, 0, -28, -15); x.closePath();
          x.fillStyle = '#FF8A3D'; x.fill(); x.stroke();
          x.lineWidth = 3; x.beginPath(); x.moveTo(-14, -14); x.lineTo(-12, -6); x.moveTo(2, 15); x.lineTo(0, 7); x.stroke();
          dot(x, 16, -5, 6, '#FFF'); dot(x, 18, -5, 3, INK);
          x.beginPath(); x.arc(22, 3, 6, 0.3, 2.2); x.stroke();
        }),
      ];
    }
    function icon(ctx, kind, x, y, sc, flip) {
      const s = sprites[kind];
      if (flip < 0) { ctx.save(); ctx.translate(x, y); ctx.scale(-sc, sc); ctx.drawImage(s.c, -s.w, -s.h, s.w * 2, s.h * 2); ctx.restore(); }
      else ctx.drawImage(s.c, x - s.w * sc, y - s.h * sc, s.w * 2 * sc, s.h * 2 * sc);
    }

    function potPath(c) {
      c.beginPath(); c.moveTo(L - 22, RIM + 10); c.lineTo(L - 14, BOTTOM - 70);
      c.quadraticCurveTo(L - 8, BOTTOM + 22, L + 90, BOTTOM + 22); c.lineTo(R - 90, BOTTOM + 22);
      c.quadraticCurveTo(R + 8, BOTTOM + 22, R + 14, BOTTOM - 70); c.lineTo(R + 22, RIM + 10); c.closePath();
    }
    function paintBg(c) {
      c.lineJoin = 'round'; c.strokeStyle = INK;
      // ручки
      for (const s of [[L - 20, -1], [R + 20, 1]]) {
        c.lineWidth = 30; c.beginPath(); c.arc(s[0], RIM + 90, 40, -1.5, 1.5, s[1] < 0); c.stroke();
        c.lineWidth = 20; c.strokeStyle = '#D7263D'; c.stroke(); c.strokeStyle = INK;
      }
      c.fillStyle = 'rgba(43,26,61,0.25)'; c.save(); c.translate(10, 10); potPath(c); c.fill(); c.restore();
      potPath(c); c.fillStyle = '#4D6BFE'; c.fill(); c.lineWidth = 6; c.stroke();
      // суп в разрезе
      c.beginPath(); c.moveTo(L, SURF - 4); c.lineTo(L + 4, BOTTOM - 70); c.quadraticCurveTo(L + 10, BOTTOM, L + 90, BOTTOM);
      c.lineTo(R - 90, BOTTOM); c.quadraticCurveTo(R - 10, BOTTOM, R - 4, BOTTOM - 70); c.lineTo(R, SURF - 4); c.closePath();
      const g = c.createLinearGradient(0, SURF, 0, BOTTOM);
      g.addColorStop(0, '#FFCF5C'); g.addColorStop(0.55, '#F59E3B'); g.addColorStop(1, '#C9652A');
      c.fillStyle = g; c.fill(); c.lineWidth = 5; c.stroke();
      // укроп, кружочки морковки и лука на фоне
      c.lineWidth = 3;
      for (let i = 0; i < 26; i++) {
        const x = L + 40 + (i * 397 % (R - L - 80)), y = SURF + 70 + (i * 151 % (BOTTOM - SURF - 100));
        c.globalAlpha = 0.28;
        c.beginPath();
        if (i % 3 === 0) { c.arc(x, y, 15, 0, TAU); c.fillStyle = '#FF7A2F'; c.fill(); c.stroke(); }
        else if (i % 3 === 1) { c.arc(x, y, 17, 0.3, 4.4); c.strokeStyle = '#FFF4D8'; c.lineWidth = 7; c.stroke(); c.strokeStyle = INK; c.lineWidth = 3; }
        else { c.moveTo(x, y); c.lineTo(x + 18, y - 12); c.moveTo(x + 6, y - 4); c.lineTo(x + 5, y - 16); c.moveTo(x + 12, y - 8); c.lineTo(x + 22, y - 4); c.strokeStyle = '#2F7D3A'; c.lineWidth = 5; c.stroke(); c.strokeStyle = INK; c.lineWidth = 3; }
      }
      c.globalAlpha = 1;
      // белый горошек на боках кастрюли и плита
      for (let y = RIM + 160; y < BOTTOM - 40; y += 90) for (const x of [L - 8, R + 8]) dot(c, x, y, 5, '#FFFFFF');
      D.slab(c, L - 60, BOTTOM + 40, R - L + 120, 70, '#5B4E73', 16);
    }
    function background(ctx) {
      const m = ctx.getTransform ? ctx.getTransform() : null;
      const k = clamp((m && m.a) || 1, 0.5, 2);
      if (!bg || Math.abs(k - bg.k) > 0.05) {
        const c = bg ? bg.c : document.createElement('canvas');
        c.width = Math.ceil(1600 * k); c.height = Math.ceil(900 * k);
        const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0);
        paintBg(x);
        bg = { c, k };
      }
      ctx.drawImage(bg.c, 0, 0, 1600, 900);
    }

    function soupSurface(ctx) {
      const amp = boil ? 9 : 4, sp = boil ? 7 : 2.4;
      ctx.beginPath(); ctx.moveTo(L, SURF + 14);
      for (let x = L; x <= R; x += 24) ctx.lineTo(x, SURF + Math.sin(x * 0.028 + clock * sp) * amp + Math.sin(x * 0.011 - clock * sp * 0.6) * amp * 0.6);
      ctx.lineTo(R, SURF + Math.sin(R * 0.028 + clock * sp) * amp); ctx.lineTo(R, SURF + 14); ctx.closePath();
      ctx.fillStyle = boil ? '#FFB03B' : '#FFE08A'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    }

    function rim(ctx) {
      D.rr(ctx, L - 40, RIM, R - L + 80, 34, 16);
      ctx.fillStyle = '#7D93FF'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = '#C9D4FF'; D.rr(ctx, L - 20, RIM + 6, R - L + 40, 7, 4); ctx.fill();
    }

    function tackle(ctx, p) {
      const d = p.data, inw = inWater(d);
      const hand = { x: d.seat + d.face * 34, y: d.y + 6 };
      const bend = d.state === 'fight' ? 26 + Math.sin(clock * 30) * 8 : d.state === 'bite' ? 16 : 0;
      const tipY = 284 + bend - (d.swing > 0 ? d.swing * 80 : 0);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.quadraticCurveTo((hand.x + d.hx) / 2, tipY - 44, d.hx, tipY);
      ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = p.color; ctx.stroke();
      const jig = d.nibbler ? Math.sin(clock * 40) * 5 : d.state === 'bite' ? Math.sin(clock * 34) * 6 : 0;
      const hx = d.hx + jig, hy = d.hy;
      ctx.beginPath(); ctx.moveTo(d.hx, tipY); ctx.lineTo(hx, hy); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      // поплавок на поверхности
      if (inw && hy > SURF + 10) { dot(ctx, d.hx, SURF, 9, p.color); ctx.lineWidth = 3; ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy + 10); ctx.arc(hx - 8, hy + 10, 8, 0, Math.PI * 0.95);
      ctx.lineWidth = 7; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = '#FFFFFF'; ctx.stroke(); ctx.strokeStyle = INK;
      // цветной шарик у крючка — чтобы найти свой
      dot(ctx, hx, hy - 4, 7, p.color); ctx.lineWidth = 3; ctx.stroke();
    }

    function marks(ctx, p) {
      const d = p.data;
      if (d.state === 'bite') {
        const pep = d.item.kind === PEPPER, s = 1 + Math.sin(clock * 20) * 0.12;
        const x = d.hx + 46, y = d.hy - 26;
        dot(ctx, x, y, 24 * s, pep ? '#D7263D' : '#FFE14D'); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        D.text(ctx, '!', x, y + 1, { size: 32, color: pep ? '#FFFFFF' : INK });
        D.text(ctx, pep ? 'в сторону!' : p.name + ', жми!', d.hx, d.hy - 58, { size: 24, font: 'hand', color: '#FFFFFF', outline: 6 });
      } else if (d.nibbler) {
        D.text(ctx, '?', d.hx + 2, d.hy - 36, { size: 36, color: '#FFFFFF', outline: 8 });
      } else if (d.state === 'fight') {
        const w = 120, x = d.hx - w / 2, y = d.hy - 64;
        ctx.fillStyle = INK; D.rr(ctx, x - 3, y - 3, w + 6, 20, 10); ctx.fill();
        ctx.fillStyle = '#FFF8E7'; D.rr(ctx, x, y, w, 14, 7); ctx.fill();
        if (d.pull > 0.06) { ctx.fillStyle = '#FF8A3D'; D.rr(ctx, x, y, w * Math.min(1, d.pull), 14, 7); ctx.fill(); }
        D.text(ctx, 'жми-жми!', d.hx, y - 18, { size: 26, font: 'hand', color: '#FFE14D', outline: 7 });
      }
      if (d.cdB <= 0 && !over) {
        for (const o of G.players) if (o !== p && !p.bot && o.data.item && Math.abs(o.data.hx - d.hx) < 150) { D.text(ctx, 'дёрни!', d.seat, d.y + 62, { size: 22, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: '#D7263D' }); break; }
      }
    }

    return {
      start() {
        const n = G.players.length, slot = (R - L - 60) / n, r = n > 6 ? 42 : 48;
        const order = G.shuffle(G.players);
        order.forEach((p, i) => {
          const seat = L + 30 + slot * (i + 0.5), reach = Math.max(125, slot * 0.85);
          const min = Math.max(L + 30, seat - reach), max = Math.min(R - 30, seat + reach);
          const face = seat < 800 ? 1 : -1;
          p.score = 0;
          Object.assign(p.data, {
            seat, y: RIM - r * 0.72, r, face, min, max, hx: clamp(seat + face * 46, min, max), hy: REST,
            state: 'idle', back: 'hold', item: null, nibbler: null, win: 0, biteX: 0, pull: 0, cdB: 1.5, stun: 0, hot: 0, swing: 0, emo: null, emoT: 0,
            goal: null, err: 0, think: 0, react: null, tap: 0, want: false, was: false, dodge: false,
          });
          G.place(p, seat, p.data.y, { r, facing: face });
        });
        const w = wanted();
        for (let k = 0; k < 5; k++) for (let i = 0; i < w[k]; i++) { spawn(k); const it = items[items.length - 1]; it.y = it.base; }
      },

      idle(dt) {
        decor(dt); moveItems(dt);
        if (over && Math.random() < dt * 3) {
          const winners = G.players.filter((p) => p.score === best);
          const p = G.pick(winners);
          if (p && p.jelly && p.jelly.celebrate) { p.jelly.celebrate(); G.burst('confetti', p.data.seat, p.data.y - 60, { n: 16 }); }
        }
      },

      update(dt) {
        if (!boil && G.left <= BOIL_T) {
          boil = true; goldT = 0;
          G.status('Суп закипает! Всё быстрее!'); this.statusT = 3;
          G.sfx('whistle', { vol: 0.6 }); G.sfx('sizzle', { vol: 0.6 }); G.shake(8);
        }
        if (this.statusT > 0 && (this.statusT -= dt) <= 0) G.status('');
        for (const p of G.players) angler(p, dt);
        stock(dt);
        moveItems(dt);
        decor(dt);
      },

      bot,

      timeUp() {
        over = true; G.status('');
        for (const p of G.players) {   // что уже тащат — засчитываем (перчинку прощаем)
          if (p.data.state === 'reel' && p.data.item && p.data.item.kind !== PEPPER) land(p);
          p.data.state = 'idle'; p.data.item = null; p.data.nibbler = null; p.data.hy = REST;
        }
        for (const it of items) { it.held = null; it.target = null; }
        best = Math.max(...G.players.map((p) => p.score));
        for (const p of G.players) say(p, p.score === best ? 'Повар дня!' : G.pick(['Эх…', 'Ну вот', 'Добавки!']), 6);
        G.sfx('fanfare', { vol: 0.5 });
        G.finish();
      },

      draw(ctx) {
        if (!sprites) sprites = makeSprites();
        background(ctx);
        // пузыри
        ctx.lineWidth = 2.5; ctx.strokeStyle = '#FFF4D8';
        ctx.beginPath();
        for (let i = 0; i < (boil ? bubbles.length : 22); i++) { const b = bubbles[i]; const x = b.x + Math.sin(clock * 3 + b.ph) * 4; ctx.moveTo(x + b.r, b.y); ctx.arc(x, b.y, b.r, 0, TAU); }
        ctx.stroke();
        for (const it of items) {
          if (it.y > BOTTOM) continue;
          const wob = it.held ? 0.92 : 0.84;
          if (it.kind === GOLD) { ctx.globalAlpha = 0.35 + Math.sin(clock * 6) * 0.15; dot(ctx, it.x, it.y, 40, '#FFF6A8'); ctx.globalAlpha = 1; }
          icon(ctx, it.kind, it.x, it.y + (it.kind === CARROT ? Math.sin(clock * 8 + it.ph) * 2 : 0), wob, it.vx);
        }
        soupSurface(ctx);
        // пар над кастрюлей
        ctx.fillStyle = '#FFFFFF';
        const ns = boil ? 14 : 6;
        for (let i = 0; i < ns; i++) {
          const u = ((clock * (boil ? 0.7 : 0.35) + i / ns) % 1 + 1) % 1;   // clock бывает чуть меньше нуля на первом кадре
          ctx.globalAlpha = (1 - u) * 0.45;
          ctx.beginPath(); ctx.arc(L + 60 + ((i * 437) % (R - L - 120)) + Math.sin(clock + i) * 20, SURF - 10 - u * 120, 10 + u * 24, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        // язычки огня под кастрюлей
        for (let x = L + 80, i = 0; x < R - 60; x += 90, i++) {
          const h = (boil ? 30 : 17) + Math.sin(clock * 13 + i * 2) * 6;
          ctx.beginPath(); ctx.moveTo(x - 16, BOTTOM + 42); ctx.quadraticCurveTo(x - 12, BOTTOM + 40 - h * 0.6, x, BOTTOM + 40 - h); ctx.quadraticCurveTo(x + 12, BOTTOM + 40 - h * 0.6, x + 16, BOTTOM + 42); ctx.closePath();
          ctx.fillStyle = boil ? '#FF5A2F' : '#FF8A3D'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
        }
        rim(ctx);
        for (const p of G.players) {
          const d = p.data;
          if (!p.jelly) continue;
          G.drawJelly(ctx, p, { emote: d.emo });
          if (d.hot > 0) {
            ctx.globalAlpha = Math.min(0.5, d.hot * 0.35); dot(ctx, d.seat, d.y, d.r * 0.92, '#FF1F1F'); ctx.globalAlpha = 1;
          }
        }
        for (const p of G.players) tackle(ctx, p);
        for (const f of flames) {
          const k = f.t / 0.42;
          dot(ctx, f.x, f.y, 8 + k * 12, k < 0.35 ? '#FFE14D' : k < 0.7 ? '#FF8A3D' : '#D7263D'); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
        }
        for (const f of flying) {
          const k = f.t / 0.55;
          icon(ctx, f.kind, f.x + (f.tx - f.x) * k, f.y + (f.ty - f.y) * k - Math.sin(k * Math.PI) * 120, 1 - k * 0.4, 1);
        }
        for (const p of G.players) marks(ctx, p);
        // памятка: что сколько стоит
        if (!over) {
          D.panel(ctx, 1186, 8, 400, 66, { r: 14, lw: 3 });
          [[MEAT, '+1'], [PELMEN, '+2'], [GOLD, '+5'], [PEPPER, '−2']].forEach((q, i) => {
            const x = 1218 + i * 99;
            icon(ctx, q[0], x, 41, 0.46, 1);
            D.text(ctx, q[1], x + 48, 42, { size: 20, color: q[0] === PEPPER ? '#D7263D' : INK });
          });
        }
      },
    };
  },
});
