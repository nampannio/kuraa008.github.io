/* Мини-игра «Побег из газировки»: огромный стакан, экран сам едет вверх, желейки плывут.
   Джойстик — направление, «А» — гребок-рывок (тратит воздух). Большие пузыри — дыхание, маленькие — очки.
   Чем выше держишься, тем больше очков, но воздуха там мало. Мешают лёд, лимонные дольки и трубочка.
   Последние 15 с газировка бурлит (очки ×2), в самом конце стреляет пробка. */
ZH.registerGame({
  id: 'soda',
  name: 'Побег из газировки',
  goal: 'Плыви вверх: выше — больше очков. Лови большие пузыри, чтобы дышать, и не отставай!',
  controls: 'Джойстик — куда плыть · «Гребок» — рывок (тратит воздух), им можно таранить соперников и лёд',
  pad: { layout: 'run', a: 'Гребок' },
  time: 80,
  elimination: false,
  showScores: true,
  maps: [
    { id: 'lemon', name: 'Лимонад' },
    { id: 'ice', name: 'Много льда' },
    { id: 'straw', name: 'Трубочки' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const Z = G.roomy || 1, W = Math.round(1600 * Z), H = Math.round(900 * Z);
    const L = Math.round(110 * Z), RT = W - L;              // стенки стакана
    const TOP = Math.round(150 * Z), LOW = Math.round(765 * Z);   // выше не всплыть; ниже — отстал
    const R = 44, FINAL = 15;
    const clamp = G.clamp, rnd = G.rand;
    const map = G.map || 'lemon';
    const SKIN = { lemon: ['#FFE488', '#FFF0B0', '#F7D45A'], ice: ['#F6A8B8', '#FBC4CF', '#E98CA0'], straw: ['#BFE59A', '#D6F0B8', '#A5D47C'] }[map] || ['#FFE488', '#FFF0B0', '#F7D45A'];
    const CFG = { lemon: { ice: 2, lemon: 4, straw: 1 }, ice: { ice: 7, lemon: 1, straw: 1 }, straw: { ice: 2, lemon: 2, straw: 2 } }[map] || { ice: 3, lemon: 3, straw: 1 };

    const big = [], small = [], ice = [], lemons = [], straws = [], deco = [];
    let clock = 0, scroll = 0, speed = 0, bigT = 0, smallT = 0, strawT = 7, final = false, corkWarn = false, cork = null, ended = false, bg = null, bgK = 0;

    const burst = (kind, x, y, o) => G.burst(kind, x / Z, y / Z, Object.assign({}, o, { scale: ((o && o.scale) || 1) / Z }));
    const popup = (t, x, y, c) => G.popup(t, clamp(x / Z, 100, 1500), clamp(y / Z, 180, 800), c);
    // 0 — у дна экрана, 1 — у пены
    const height = (y) => clamp((LOW - y) / (LOW - TOP), 0, 1);
    const zone = (y) => (height(y) > 0.66 ? 3 : height(y) > 0.33 ? 2 : 1);

    for (let i = 0; i < 34; i++) deco.push({ x: rnd(L + 10, RT - 10), y: rnd(0, H), r: rnd(4, 13), v: rnd(30, 110), ph: Math.random() * TAU });

    function addBig(y) {
      big.push({ x: rnd(L + 70, RT - 70), y: y != null ? y : H + 40, r: 38, vy: -rnd(70, 110), ph: Math.random() * TAU, popY: rnd(TOP + (LOW - TOP) * 0.2, TOP + (LOW - TOP) * 0.65) });
    }
    function addSmall(y) {
      small.push({ x: rnd(L + 40, RT - 40), y: y != null ? y : -20, r: 17, vy: rnd(-25, 25), ph: Math.random() * TAU });
    }
    function addIce(y) {
      const s = rnd(64, 96);
      ice.push({ x: rnd(L + s, RT - s), y, s, vx: rnd(-60, 60), vy: 0, rot: rnd(-0.4, 0.4), spin: rnd(-0.4, 0.4), hot: 0, by: null });
    }
    function addLemon(y) {
      lemons.push({ x: rnd(L + 90, RT - 90), y, r: rnd(52, 66), vx: rnd(60, 140) * (Math.random() < 0.5 ? -1 : 1), rot: rnd(0, TAU), spin: rnd(-1.4, 1.4) });
    }
    function addStraw() {
      let x = rnd(L + 180, RT - 180);
      for (let i = 0; i < 5 && straws.some((s) => Math.abs(s.x - x) < 340); i++) x = rnd(L + 180, RT - 180);
      straws.push({ x, t: 0, len: rnd(0.34, 0.58) * (LOW - TOP) + TOP });
    }
    // 0 — опускается (предупреждение), 1 — сосёт
    const strawTip = (s) => s.t < 1.4 ? s.len * G.ease(s.t / 1.4) : s.t > 5.6 ? s.len * Math.max(0, 1 - (s.t - 5.6) / 0.6) : s.len;
    const sucking = (s) => s.t > 1.5 && s.t < 5.6;

    /* ---------- желейки ---------- */
    function drown(p, why) {
      const d = p.data;
      const lost = Math.min(p.score, Math.max(6, Math.round(p.score * 0.15)));
      p.score -= lost;
      burst('drops', d.x, Math.min(d.y, LOW), { color: p.color, n: 12, power: 0.8 });
      popup(why, d.x, d.y - 90, '#D7263D');
      if (lost) popup('−' + lost, d.x, d.y - 40, '#D7263D');
      G.sfx('slurp', { vol: 0.45, pitch: 0.8 }); G.buzz(p, 220); G.shake(5);
      d.down = 2; d.gulp = 0;
    }
    function respawn(p) {
      const d = p.data;
      let best = W / 2, far = -1;
      for (let i = 1; i < 9; i++) {
        const x = L + (RT - L) * i / 9;
        let near = 1e9;
        for (const o of G.players) if (o !== p && !(o.data.down > 0)) near = Math.min(near, Math.abs(x - o.data.x) + Math.abs(TOP + 120 - o.data.y));
        if (near > far) { far = near; best = x; }
      }
      d.down = 0; d.x = best; d.y = TOP + (LOW - TOP) * 0.3; d.vx = 0; d.vy = 0; d.air = 100; d.inv = 2.4; d.bubble = 2.4; d.stun = 0;
      G.sfx('plop', { vol: 0.5, pitch: 1.4 });
      burst('ring', d.x, d.y, { radius: 110, flat: 1, color: '#FFFFFF' });
    }
    function swim(p, dt) {
      const d = p.data, i = p.inp, free = !G.frozen && !(d.stun > 0);
      d.stun = Math.max(0, d.stun - dt); d.inv = Math.max(0, d.inv - dt); d.bubble = Math.max(0, d.bubble - dt);
      d.cool -= dt; d.dash = Math.max(0, d.dash - dt); d.bumpT = Math.max(0, d.bumpT - dt);
      if (d.down > 0) { d.down -= dt; if (d.down <= 0) respawn(p); return; }
      if (d.gulp > 0) {                       // едет по трубочке и вылетает внизу
        d.gulp -= dt;
        if (d.gulp <= 0) {
          d.y = LOW - (LOW - TOP) * 0.22; d.x = clamp(d.x + rnd(-260, 260), L + R, RT - R); d.vx = rnd(-200, 200); d.vy = -80; d.inv = 1.2;
          G.sfx('plop', { vol: 0.55, pitch: 0.7 }); popup('Тьфу!', d.x, d.y - 80, '#5D4E6D');
          burst('drops', d.x, d.y, { color: '#FFFFFF', n: 10, power: 0.7 });
          if (p.jelly) p.jelly.poke(0, -1, 1);
        }
        return;
      }
      let mx = free ? i.x : 0, my = free ? i.y : 0;
      const ml = Math.hypot(mx, my);
      if (ml > 1) { mx /= ml; my /= ml; }
      if (free && i.aPressed && d.cool <= 0) {
        const nx = ml > 0.2 ? mx / Math.hypot(mx, my) : 0, ny = ml > 0.2 ? my / Math.hypot(mx, my) : -1;
        d.cool = 0.6; d.dash = 0.28; d.vx = nx * 720; d.vy = ny * 720; d.air -= 4;
        G.sfx('whoosh', { vol: p.bot ? 0.1 : 0.35, pitch: 1.1 });
        burst('dust', d.x - nx * 40, d.y - ny * 40, { n: 5, power: 0.4 });
        if (p.jelly) p.jelly.poke(nx, ny, 0.6);
      }
      const k = Math.min(1, dt * (d.dash > 0 ? 1.2 : 4.2));
      d.vx += (mx * 340 - d.vx) * k;
      d.vy += (my * 320 - d.vy) * k;
      d.x += d.vx * dt;
      d.y += (d.vy + speed) * dt;
      if (d.x < L + R) { d.x = L + R; d.vx = Math.abs(d.vx) * 0.6; }
      if (d.x > RT - R) { d.x = RT - R; d.vx = -Math.abs(d.vx) * 0.6; }
      if (d.y < TOP) { d.y = TOP; d.vy = Math.max(0, d.vy); }
      // воздух и очки за высоту
      if (d.bubble <= 0) d.air -= (7 + (final ? 1.5 : 0)) * dt;
      d.acc += dt * [0, 0.45, 0.85, 1.4][zone(d.y)] * (final ? 2 : 1);
      while (d.acc >= 1) { d.acc -= 1; p.score++; }
      if (d.air < 30 && d.air + 7.5 * dt >= 30) { popup('Воздух!', d.x, d.y - 100, '#D7263D'); G.sfx('blip', { vol: 0.3, pitch: 0.7 }); G.buzz(p, 80); }
      if (d.air <= 0) drown(p, 'Буль-буль…');
      else if (d.y > LOW + 30) { if (d.bubble > 0) { d.y = LOW + 30; } else drown(p, 'Отстал!'); }
    }
    function hit(p, nx, ny, power, stun) {
      const d = p.data;
      d.vx = nx * power; d.vy = ny * power; d.stun = stun; d.dash = stun;
      if (p.jelly) p.jelly.poke(nx, ny, 1);
    }
    function crowd() {
      const list = G.players;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const p = list[i], q = list[j], a = p.data, b = q.data;
          if (a.down > 0 || b.down > 0 || a.gulp > 0 || b.gulp > 0) continue;
          let dx = b.x - a.x, dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          if (dist >= R * 2) continue;
          const nx = dx / dist, ny = dy / dist, push = (R * 2 - dist) / 2;
          a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
          if (a.bumpT > 0) continue;
          const ram = a.dash > 0 && !(a.stun > 0) && b.inv <= 0 ? [p, q, 1] : b.dash > 0 && !(b.stun > 0) && a.inv <= 0 ? [q, p, -1] : null;
          if (ram) {
            const s = ram[2];
            hit(ram[1], nx * s, ny * s + 0.3, 620, 0.35);
            ram[1].data.air -= 8; ram[0].data.dash = 0;
            G.sfx('bump', { vol: 0.55 }); G.buzz(ram[0], 30); G.buzz(ram[1], 90); G.shake(4);
            burst('stars', (a.x + b.x) / 2, (a.y + b.y) / 2, { n: 6, power: 0.6 });
            popup(G.pick(['Подвинься!', 'Бульк!', 'С дороги!']), b.x, b.y - 80, '#E8622A');
          } else {
            a.vx -= nx * 120; a.vy -= ny * 120; b.vx += nx * 120; b.vy += ny * 120;
            if (p.jelly) p.jelly.poke(-nx, -ny, 0.3);
            if (q.jelly) q.jelly.poke(nx, ny, 0.3);
          }
          a.bumpT = b.bumpT = 0.2;
        }
      }
    }

    /* ---------- предметы ---------- */
    function bubbles(dt) {
      for (let i = big.length - 1; i >= 0; i--) {
        const b = big[i];
        b.y += (b.vy + speed) * dt; b.x = clamp(b.x + Math.sin(clock * 2 + b.ph) * 30 * dt, L + 40, RT - 40);
        if (b.y < b.popY) { burst('ring', b.x, b.y, { radius: 46, flat: 1, color: '#FFFFFF' }); big.splice(i, 1); continue; }
        for (const p of G.players) {
          const d = p.data;
          if (d.down > 0 || d.gulp > 0 || d.air > 88) continue;
          if (Math.hypot(d.x - b.x, d.y - b.y) < R + b.r) {
            d.air = Math.min(100, d.air + 55); d.got++;
            G.sfx('plop', { vol: 0.5, pitch: 1.6 });
            burst('drops', b.x, b.y, { color: '#FFFFFF', n: 8, power: 0.5 });
            popup('Вдох!', b.x, b.y - 40, '#3C9BD0');
            if (p.jelly) p.jelly.poke(0, -1, 0.5);
            big.splice(i, 1);
            break;
          }
        }
      }
      for (let i = small.length - 1; i >= 0; i--) {
        const b = small[i];
        b.y += (b.vy + speed) * dt; b.x = clamp(b.x + Math.sin(clock * 3 + b.ph) * 26 * dt, L + 20, RT - 20);
        if (b.y > H + 30) { small.splice(i, 1); continue; }
        for (const p of G.players) {
          const d = p.data;
          if (d.down > 0 || d.gulp > 0) continue;
          if (Math.hypot(d.x - b.x, d.y - b.y) < R + b.r) {
            const n = final ? 4 : 2;
            p.score += n; d.air = Math.min(100, d.air + 3); d.got++;
            G.sfx('pop', { vol: 0.22, pitch: 1.3 + Math.random() * 0.4 });
            burst('stars', b.x, b.y, { n: 2, power: 0.3, scale: 0.6 });
            small.splice(i, 1);
            break;
          }
        }
      }
    }
    function obstacles(dt) {
      for (const c of ice) {
        c.hot = Math.max(0, c.hot - dt);
        const k = Math.min(1, dt * 1.1);
        c.vy -= c.vy * k; c.vx -= (c.vx - clamp(c.vx, -70, 70)) * k;
        c.x += c.vx * dt; c.y += (c.vy + speed * 1.15 + 12) * dt; c.rot += c.spin * dt;
        const h = c.s / 2;
        if (c.x < L + h) { c.x = L + h; c.vx = Math.abs(c.vx); }
        if (c.x > RT - h) { c.x = RT - h; c.vx = -Math.abs(c.vx); }
        if (c.y > H + c.s) { c.y = -c.s - rnd(0, 260); c.x = rnd(L + c.s, RT - c.s); c.vy = 0; c.vx = rnd(-60, 60); }
        for (const p of G.players) {
          const d = p.data;
          if (d.down > 0 || d.gulp > 0) continue;
          const dx = d.x - c.x, dy = d.y - c.y, dist = Math.hypot(dx, dy) || 1, min = R + h * 1.05;
          if (dist >= min) continue;
          const nx = dx / dist, ny = dy / dist;
          if (d.dash > 0 && !(d.stun > 0)) {                 // толкнул кубик в соперников
            c.vx = -nx * 640; c.vy = -ny * 640; c.hot = 0.7; c.by = p; c.spin = rnd(-5, 5); d.dash = 0; d.vx = nx * 180; d.vy = ny * 180;
            G.sfx('clunk', { vol: 0.5, pitch: 1.4 }); burst('stars', d.x - nx * R, d.y - ny * R, { n: 4, power: 0.5 });
          } else if (c.hot > 0 && c.by !== p && d.inv <= 0) {
            hit(p, nx, ny, 560, 0.55); d.air -= 10; c.hot = 0;
            G.sfx('crack', { vol: 0.5 }); G.shake(6); G.buzz(p, 120); popup('Льдом!', d.x, d.y - 80, '#3C9BD0');
          }
          d.x = c.x + nx * min; d.y = Math.max(TOP, c.y + ny * min);
          if (d.vx * nx + d.vy * ny < 0) { d.vx *= 0.5; d.vy *= 0.5; }
        }
      }
      for (const c of lemons) {
        c.x += c.vx * dt; c.y += speed * dt; c.rot += c.spin * dt;
        if (c.x < L + c.r) { c.x = L + c.r; c.vx = Math.abs(c.vx); }
        if (c.x > RT - c.r) { c.x = RT - c.r; c.vx = -Math.abs(c.vx); }
        if (c.y > H + c.r) { c.y = -c.r - rnd(40, 400); c.x = rnd(L + 90, RT - 90); }
        for (const p of G.players) {
          const d = p.data;
          if (d.down > 0 || d.gulp > 0 || d.inv > 0) continue;
          const dx = d.x - c.x, dy = d.y - c.y, dist = Math.hypot(dx, dy) || 1;
          if (dist >= R * 0.85 + c.r * 0.9) continue;
          hit(p, dx / dist, dy / dist + 0.2, 480, 0.7); d.inv = 1.3; d.air -= 10;
          G.sfx('splat', { vol: 0.35, pitch: 1.6 }); G.buzz(p, 100); G.shake(3);
          burst('drops', d.x, d.y, { color: '#FFE14D', n: 9, power: 0.6 });
          popup(G.pick(['Кисло!', 'Фу-у!', 'Ой, лимон!']), d.x, d.y - 80, '#C98A00');
        }
      }
      strawT -= dt;
      if (strawT <= 0 && straws.length < CFG.straw) { addStraw(); strawT = CFG.straw > 1 ? 2.6 : 6; }
      for (let i = straws.length - 1; i >= 0; i--) {
        const s = straws[i];
        const before = s.t;
        s.t += dt;
        if (before < 1.5 && s.t >= 1.5) G.sfx('slurp', { vol: 0.4 });
        if (s.t > 6.2) { straws.splice(i, 1); continue; }
        if (!sucking(s)) continue;
        const tip = strawTip(s);
        for (const p of G.players) {
          const d = p.data;
          if (d.down > 0 || d.gulp > 0 || d.inv > 0) continue;
          const dx = s.x - d.x, dy = tip + 30 - d.y, dist = Math.hypot(dx, dy) || 1;
          if (dist > 280 || d.y < tip - 40) continue;
          const pull = 1250 * (1 - dist / 340) * dt;
          d.vx += dx / dist * pull * 1.5; d.vy += dy / dist * pull * 1.5;
          d.x += dx / dist * pull * 0.12; d.y += dy / dist * pull * 0.12;
          if (dist < 46) {
            d.gulp = 1.1; d.x = s.x; d.air = Math.max(12, d.air - 15);
            G.sfx('slurp', { vol: 0.55, pitch: 1.2 }); G.buzz(p, 150);
            popup('Втянуло!', s.x, tip - 30, '#8A2BE2');
          }
        }
      }
    }

    /* ---------- боты ---------- */
    function bot(p, dt) {
      const d = p.data, i = p.inp, LV = G.level;
      i.a = false;
      if (d.x == null || d.down > 0 || d.gulp > 0) { i.x = i.y = 0; return; }
      d.think -= dt; d.react -= dt;
      if (d.think <= 0) {
        d.think = 0.2 + (1 - LV) * 0.5 + Math.random() * 0.15;
        let goal = null, best = -1e9;
        const hungry = d.air < d.need;
        if (hungry) {
          for (const b of big) {
            if (b.y > H || b.y - b.popY < 30) continue;
            let v = -Math.hypot(b.x - d.x, b.y - d.y);
            for (const o of G.players) if (o !== p && o.data.goal === b) v -= 220;
            if (v > best) { best = v; goal = b; }
          }
        }
        if (!goal) {
          const want = TOP + (LOW - TOP) * (hungry ? 0.6 : d.like);
          best = hungry ? -1e9 : 0;
          for (const b of small) {
            if (b.y < TOP - 30 || b.y > LOW) continue;
            let v = 380 - Math.hypot(b.x - d.x, b.y - d.y) - Math.abs(b.y - want) * 0.7;
            for (const o of G.players) if (o !== p && o.data.goal === b) v -= 300;
            if (v > best) { best = v; goal = b; }
          }
        }
        d.goal = goal;
        d.spot = rnd(L + 100, RT - 100);
        d.hunt = null;
        if (!hungry && Math.random() < LV * 0.3) {
          for (const o of G.players) if (o !== p && !(o.data.down > 0) && o.score > p.score && Math.hypot(o.data.x - d.x, o.data.y - d.y) < 230) { d.hunt = o; break; }
        }
      }
      const g = d.goal;
      let tx = g ? g.x : d.lane, ty = g ? g.y + speed * 0.3 : TOP + (LOW - TOP) * d.like;
      if (d.hunt) { tx = d.hunt.data.x; ty = d.hunt.data.y; }
      if (!g && Math.abs(tx - d.x) < 60) d.lane = d.spot;
      let vx = clamp((tx - d.x) / 110, -1, 1), vy = clamp((ty - d.y - speed * 0.4) / 110, -1, 1);
      // обходим неприятности
      const dodge = (x, y, r, w) => {
        const dx = d.x - x, dy = d.y - y, dist = Math.hypot(dx, dy) || 1;
        if (dist < r) { const k = w * (1 - dist / r); vx += dx / dist * k; vy += dy / dist * k; }
      };
      for (const c of lemons) dodge(c.x + c.vx * 0.25, c.y + 30, c.r + 130, 1 + LV * 2.2);
      for (const c of ice) dodge(c.x, c.y + 30, c.s + 80, 0.5 + LV * 1.4);
      for (const s of straws) if (d.y > strawTip(s) - 60) dodge(s.x, strawTip(s) + 30, 320, 0.8 + LV * 2.4);
      for (const o of G.players) if (o !== p && o !== d.hunt && !(o.data.down > 0)) dodge(o.data.x, o.data.y, 150, 0.8);
      if (d.y > LOW - 130) vy = -1;
      const len = Math.hypot(vx, vy);
      if (len > 1) { vx /= len; vy /= len; }
      i.x = vx; i.y = vy;
      // гребок: спастись, догнать пузырь, боднуть
      if (d.cool <= 0 && d.react <= 0 && d.air > 14) {
        const far = g && Math.hypot(tx - d.x, ty - d.y) > 230 && d.air < d.need;
        if (d.y > LOW - 110 || far || (d.hunt && Math.hypot(tx - d.x, ty - d.y) < 180)) {
          i.a = true; d.react = 0.3 + (1 - LV) * 0.7 + Math.random() * 0.3;
        }
      }
    }

    /* ---------- рисование ---------- */
    function paintBg(c) {
      // стакан с газировкой
      c.fillStyle = SKIN[0]; c.fillRect(L, -20, RT - L, H + 40);
      c.fillStyle = SKIN[1]; c.fillRect(L + 30, -20, 74, H + 40); c.fillRect(L + 124, -20, 20, H + 40);
      c.fillStyle = SKIN[2]; c.fillRect(RT - 130, -20, 130, H + 40);
      c.fillStyle = INK; c.fillRect(L - 14, -20, 14, H + 40); c.fillRect(RT, -20, 14, H + 40);
      c.fillStyle = '#FFFFFF'; c.fillRect(L - 8, -20, 5, H + 40); c.fillRect(RT + 3, -20, 5, H + 40);
      // пена сверху
      c.fillStyle = '#FFF8E7'; c.strokeStyle = INK; c.lineWidth = 4;
      c.beginPath(); c.moveTo(L, -20); c.lineTo(L, TOP - 62);
      const n = Math.round((RT - L) / 110), st = (RT - L) / n;
      for (let i = 0; i < n; i++) c.quadraticCurveTo(L + st * (i + 0.5), TOP - (i % 2 ? 22 : 34), L + st * (i + 1), TOP - 62);
      c.lineTo(RT, -20); c.closePath(); c.fill(); c.stroke();
    }
    function drawBg(ctx) {
      const m = ctx.getTransform ? ctx.getTransform() : null;
      const k = clamp((m && m.a) || 1, 0.3, 2);
      if (!bg || Math.abs(k - bgK) > 0.04) {
        bg = bg || document.createElement('canvas');
        bgK = k;
        bg.width = Math.ceil((RT - L + 40) * k); bg.height = Math.ceil(H * k);
        const c = bg.getContext('2d');
        c.setTransform(k, 0, 0, k, -(L - 20) * k, 0);
        paintBg(c);
        sprites.clear();
      }
      ctx.drawImage(bg, L - 20, 0, RT - L + 40, H);
    }
    // надписи и фигурки рисуем один раз в картинку: обводка текста в каждом кадре слишком дорогая
    const sprites = new Map();
    function sprite(ctx, key, x, y, w, h, paint, sw, sh) {
      let c = sprites.get(key);
      if (!c) {
        c = document.createElement('canvas');
        c.width = Math.ceil(w * bgK); c.height = Math.ceil(h * bgK);
        const q = c.getContext('2d');
        q.setTransform(bgK, 0, 0, bgK, w / 2 * bgK, h / 2 * bgK);
        paint(q);
        if (sprites.size > 300) sprites.clear();
        sprites.set(key, c);
      }
      ctx.drawImage(c, x - (sw || w) / 2, y - (sh || h) / 2, sw || w, sh || h);
    }
    function label(ctx, text, x, y, size, color, outline, font) {
      const w = text.length * size * 0.8 + outline * 2 + 12, h = size * 1.5 + outline * 2;
      sprite(ctx, 't' + text + '|' + size + '|' + color, x, y, w, h, (q) => D.text(q, text, 0, 0, { size, color, outline, font }));
    }

    function circle(ctx, x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
    function drawWater(ctx) {
      // мелкие пузырьки фона и зоны высоты
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.5; ctx.beginPath();
      for (const b of deco) circle(ctx, b.x + Math.sin(clock * 2 + b.ph) * 6, b.y, b.r);
      ctx.stroke();
      ctx.strokeStyle = INK; ctx.globalAlpha = 0.28; ctx.lineWidth = 4; ctx.setLineDash([18, 16]); ctx.beginPath();
      for (const f of [0.33, 0.66]) { const y = LOW - (LOW - TOP) * f; ctx.moveTo(L + 20, y); ctx.lineTo(RT - 20, y); }
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      for (let z = 3; z >= 1; z--) {
        const y = LOW - (LOW - TOP) * (z - 0.5) / 3;
        label(ctx, '×' + z * (final ? 2 : 1), RT - 56, y, 30 * Z, '#FFFFFF', 7 * Z);
      }
      // засечки на стекле бегут вниз — видно, что всплываем
      ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath();
      for (let y = scroll % 90; y < H; y += 90) { ctx.moveTo(L, y); ctx.lineTo(L + 26, y); ctx.moveTo(RT, y); ctx.lineTo(RT - 26, y); }
      ctx.stroke();
      // нижняя граница: отставать нельзя
      ctx.fillStyle = '#D7263D'; ctx.globalAlpha = 0.16 + 0.06 * Math.sin(clock * 6); ctx.fillRect(L, LOW, RT - L, H - LOW); ctx.globalAlpha = 1;
    }
    function drawItems(ctx) {
      // маленькие пузыри с сахарной звёздочкой
      for (const b of small) sprite(ctx, 'small', b.x, b.y, 42, 42, (q) => {
        q.beginPath(); q.arc(0, 0, 17, 0, TAU); q.fillStyle = '#FFF8E7'; q.fill(); q.lineWidth = 3; q.strokeStyle = INK; q.stroke();
        q.beginPath(); q.arc(0, 0, 6, 0, TAU); q.fillStyle = '#FF7F9E'; q.fill();
      });
      for (const b of big) {
        const w = 1 + Math.sin(clock * 5 + b.ph) * 0.06;
        sprite(ctx, 'big', b.x, b.y, 86, 86, (q) => {
          q.beginPath(); q.arc(0, 0, 38, 0, TAU); q.fillStyle = '#C8ECFF'; q.fill(); q.lineWidth = 4; q.strokeStyle = INK; q.stroke();
          q.beginPath(); q.ellipse(-12, -13, 9, 14, 0.7, 0, TAU); q.fillStyle = '#FFFFFF'; q.fill();
          D.text(q, 'O₂', 2, 6, { size: 24, color: '#2C6E9E' });
        }, 86 * w, 86 * (2 - w));
      }
      for (const c of lemons) {
        const size = c.r * 2 + 10;
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
        sprite(ctx, 'lemon' + (c.r | 0), 0, 0, size, size, (q) => {
          q.beginPath(); q.arc(0, 0, c.r, 0, TAU); q.fillStyle = '#FFC400'; q.fill(); q.lineWidth = 4; q.strokeStyle = INK; q.stroke();
          q.beginPath(); q.arc(0, 0, c.r - 10, 0, TAU); q.fillStyle = '#FFF6B8'; q.fill();
          q.beginPath();
          for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; q.moveTo(0, 0); q.lineTo(Math.cos(a) * (c.r - 12), Math.sin(a) * (c.r - 12)); }
          q.strokeStyle = '#F2B600'; q.lineWidth = 5; q.stroke();
        });
        ctx.restore();
        sprite(ctx, 'sour', c.x, c.y + 5, 48, 40, (q) => {
          q.fillStyle = INK; q.beginPath(); circle(q, -14, -9, 5); circle(q, 14, -9, 5); q.fill();
          q.beginPath(); q.moveTo(-12, 13); q.quadraticCurveTo(0, 3, 12, 13); q.lineWidth = 4; q.strokeStyle = INK; q.stroke();
        });
      }
      for (const c of ice) {
        const h = c.s / 2, size = c.s + 12;
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
        sprite(ctx, 'ice' + (c.s | 0) + (c.hot > 0 ? 'h' : ''), 0, 0, size, size, (q) => {
          D.rr(q, -h, -h, c.s, c.s, 16); q.fillStyle = c.hot > 0 ? '#8FD3FF' : '#DDF4FF'; q.fill(); q.lineWidth = 4; q.strokeStyle = INK; q.stroke();
          q.fillStyle = '#FFFFFF'; D.rr(q, -h + 9, -h + 9, c.s * 0.45, 10, 5); q.fill();
          D.rr(q, -h + 9, -h + 9, 10, c.s * 0.4, 5); q.fill();
        });
        ctx.restore();
      }
    }
    function drawStraws(ctx) {
      for (const s of straws) {
        const tip = strawTip(s);
        if (sucking(s)) {
          ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5; ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const u = 1 - ((clock * 1.4 + i / 4) % 1), r = 40 + u * 220;
            ctx.moveTo(s.x + Math.cos(0.35) * r, tip + 30 + Math.sin(0.35) * r); ctx.arc(s.x, tip + 30, r, 0.35, Math.PI - 0.35);
          }
          ctx.globalAlpha = 0.6; ctx.stroke(); ctx.globalAlpha = 1;
        }
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(s.x - 30, -20, 60, tip + 20);
        ctx.fillStyle = '#E5455E';
        for (let y = tip - 40; y > -60; y -= 72) { ctx.beginPath(); ctx.moveTo(s.x - 30, y); ctx.lineTo(s.x + 30, y - 30); ctx.lineTo(s.x + 30, y + 2); ctx.lineTo(s.x - 30, y + 32); ctx.closePath(); ctx.fill(); }
        ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeRect(s.x - 30, -20, 60, tip + 20);
        ctx.beginPath(); ctx.ellipse(s.x, tip, 32, 11, 0, 0, TAU); ctx.fillStyle = INK; ctx.fill();
        if (s.t < 1.5 && Math.sin(clock * 20) > -0.2) {
          ctx.beginPath(); ctx.arc(s.x, s.len + 34, 22, 0, TAU); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
          D.text(ctx, '!', s.x, s.len + 36, { size: 30, color: '#D7263D' });
        }
      }
    }
    function drawSwimmer(ctx, p, lead) {
      const d = p.data;
      if (d.x == null || d.down > 0) return;
      if (d.gulp > 0) return;
      const j = p.jelly;
      if (!j) return;
      const blink = d.inv > 0 && d.bubble <= 0 && Math.sin(clock * 30) > 0.3;
      G.drawJelly(ctx, p, { name: false, alpha: blink ? 0.5 : 1 });
      const x = j.x, y = j.y;
      if (d.bubble > 0) {
        ctx.beginPath(); ctx.arc(x, y, R + 22 + Math.sin(clock * 8) * 3, 0, TAU);
        ctx.fillStyle = 'rgba(200,236,255,0.4)'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      }
      // воздух
      const w = 80, by = y + R + 8, k = clamp(d.air / 100, 0, 1), bad = d.air < 30;
      D.rr(ctx, x - w / 2, by, w, 14, 7); ctx.fillStyle = bad && Math.sin(clock * 14) > 0 ? '#FFD0D6' : '#FFFFFF'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      if (k > 0.03) { D.rr(ctx, x - w / 2 + 3, by + 3, (w - 6) * k, 8, 4); ctx.fillStyle = bad ? '#D7263D' : '#3C9BD0'; ctx.fill(); }
      label(ctx, p.name, x, y - R - 24, 22 * Z, '#FFFFFF', 6 * Z, 'hand');
      if (lead) {
        const cy = y - R - 30 - 16 * Z + Math.sin(clock * 5) * 3;
        ctx.beginPath(); ctx.moveTo(x - 18, cy); ctx.lineTo(x - 22, cy - 24); ctx.lineTo(x - 8, cy - 13); ctx.lineTo(x, cy - 30); ctx.lineTo(x + 8, cy - 13); ctx.lineTo(x + 22, cy - 24); ctx.lineTo(x + 18, cy); ctx.closePath();
        ctx.fillStyle = '#FFD23F'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      }
    }
    // кто захлебнулся или уехал в трубочку — виден у дна с отсчётом, чтобы никто себя не терял
    function drawAway(ctx) {
      for (const p of G.players) {
        const d = p.data, t = d.down > 0 ? d.down : d.gulp;
        if (!(t > 0)) continue;
        const x = clamp(d.x, L + 80, RT - 80), y = LOW - 50;
        D.panel(ctx, x - 72, y - 34, 144, 68, { r: 18, fill: '#FFFFFF', lw: 4 });
        D.portrait(ctx, p.look, x - 40, y + 2, 52, clock);
        D.text(ctx, d.down > 0 ? String(Math.ceil(t)) : 'ой!', x + 26, y + 2, { size: 30, color: INK });
        label(ctx, p.name, x, y - 46, 22 * Z, '#FFFFFF', 6 * Z, 'hand');
      }
    }

    function drawCork(ctx) {
      if (!cork) return;
      const x = W / 2, y = cork.y;
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) circle(ctx, x + Math.sin(i * 2.4) * (60 + i * 16), y + 90 + i * 26 + Math.sin(clock * 9 + i) * 10, 26 + (i % 3) * 12);
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 150, y - 70); ctx.quadraticCurveTo(x, y - 140, x + 150, y - 70); ctx.lineTo(x + 112, y + 90); ctx.lineTo(x - 112, y + 90); ctx.closePath();
      ctx.fillStyle = '#D9A15C'; ctx.fill(); ctx.lineWidth = 6; ctx.stroke();
      ctx.fillStyle = '#B77F3E'; ctx.beginPath();
      for (const q of [[-80, -30], [20, -60], [70, 20], [-30, 45], [40, 60], [-60, 25]]) circle(ctx, x + q[0], y + q[1], 9);
      ctx.fill();
      D.text(ctx, 'ПУК-ХЛОП!', x, y, { size: 44, color: '#FFFFFF', outline: 10 });
    }

    function order() {
      const key = (p) => p.score * 1000 + p.data.got;
      const groups = [];
      for (const p of G.players.slice().sort((a, b) => key(b) - key(a))) {
        const last = groups[groups.length - 1];
        if (last && key(last[0]) === key(p)) last.push(p); else groups.push([p]);
      }
      return groups;
    }
    function decor(dt) {
      clock += dt;
      scroll += speed * dt;
      for (const b of deco) { b.y += (speed * 0.6 - b.v * (final ? 2.4 : 1)) * dt; if (b.y < TOP - 30) { b.y = H + 20; b.x = rnd(L + 10, RT - 10); } else if (b.y > H + 30) b.y = TOP; }
    }
    const place = (p, dt) => {
      const d = p.data;
      G.place(p, d.x, d.y, { r: R, dt: dt || 1 / 60, grounded: false, facing: d.vx < -10 ? -1 : 1 });
    };

    return {
      start() {
        const n = G.players.length;
        G.shuffle(G.players).forEach((p, i) => {
          const x = L + (RT - L) * (i + 0.5) / n, y = TOP + (LOW - TOP) * (0.5 + (i % 2) * 0.16);
          Object.assign(p.data, { x, y, vx: 0, vy: 0, air: 100, acc: Math.random(), cool: 0, dash: 0, stun: 0, inv: 1.5, bubble: 0, down: 0, gulp: 0, bumpT: 0, got: 0, think: Math.random() * 0.4, react: 1, goal: null, hunt: null, spot: x, lane: x, need: rnd(40, 58) + G.level * 8, like: rnd(0.12, 0.34) + (1 - G.level) * 0.2 });
          G.place(p, x, y, { r: R, grounded: false });
        });
        for (let i = 0; i < 3 + Math.round(n / 2); i++) addBig(rnd(TOP + (LOW - TOP) * 0.6, LOW));
        for (let i = 0; i < 6 + n; i++) addSmall(rnd(TOP, LOW - 60));
        for (let i = 0; i < Math.round(CFG.ice * Z); i++) addIce(rnd(-500, TOP));
        for (let i = 0; i < Math.round(CFG.lemon * Z); i++) addLemon(rnd(-700, TOP - 60));
      },

      idle(dt) {
        speed = ended ? 40 : 12;
        decor(dt);
        if (cork) cork.y -= 1400 * dt;
        for (const p of G.players) {
          const d = p.data;
          if (d.down > 0) { d.down = 0; d.y = TOP + 200; }
          d.gulp = 0;
          if (ended && p.place === 1) d.y += (TOP + 90 - d.y) * Math.min(1, dt * 3);
          place(p, dt);
        }
      },

      update(dt) {
        if (!final && G.left <= FINAL) {
          final = true;
          G.status('Газировка бурлит! Очки ×2');
          G.sfx('fanfare', { vol: 0.5 }); G.shake(10);
          for (let i = 0; i < 4; i++) addBig(H + 60 + i * 90);
        }
        if (final && G.left < FINAL - 4 && !corkWarn) G.status('');
        if (!corkWarn && G.left <= 6) { corkWarn = true; G.status('Сейчас бахнет пробка! Лови её!'); G.sfx('whistle', { vol: 0.4 }); }
        if (!cork && G.left <= 3) { cork = { y: H + 160, hit: new Set() }; G.status(''); G.sfx('crack', { vol: 0.8, pitch: 0.6 }); G.shake(14); }
        speed = 62 + Math.min(1, G.time / 65) * 48 + (final ? 55 : 0);
        decor(dt);
        for (const p of G.players) swim(p, dt);
        crowd();
        obstacles(dt);
        bubbles(dt);
        if (cork) {                              // пробка подбрасывает всех, кто рядом
          cork.y -= 420 * dt;
          if (Math.random() < dt * 20) burst('drops', W / 2 + rnd(-180, 180), cork.y + 90, { color: '#FFFFFF', n: 6, power: 0.8 });
          for (const p of G.players) {
            const d = p.data;
            if (d.down > 0 || d.gulp > 0 || cork.hit.has(p)) continue;
            if (Math.abs(d.x - W / 2) < 150 + R && Math.abs(d.y - cork.y) < 110 + R) {
              cork.hit.add(p); p.score += 10; d.vy = -700; d.dash = 0.4; d.inv = 2;
              popup('+10', d.x, d.y - 80, '#1E9E8F'); G.sfx('coin', { vol: 0.5 }); G.buzz(p, 100);
              if (p.jelly) p.jelly.poke(0, -1, 1);
            }
          }
        }
        for (const p of G.players) place(p, dt);
        bigT -= dt; smallT -= dt;
        const n = G.players.length;
        if (bigT <= 0 && big.length < Math.round(3 + n * 0.55) + (final ? 4 : 0)) { addBig(); bigT = (final ? 0.35 : 0.85) * 2 / (2 + n * 0.25); }
        if (smallT <= 0 && small.length < 9 + n * 2 + (final ? 10 : 0)) { addSmall(); smallT = (final ? 0.14 : 0.42) / Z; }
      },

      timeUp() {
        ended = true;
        G.status('');
        const res = order();
        for (const p of res[0]) {
          if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
          p.data.down = 0; p.data.gulp = 0; p.data.bubble = 0;
          burst('confetti', p.data.x, p.data.y - 60, { n: 50, power: 1 });
        }
        G.shake(8);
        G.finish(res);
      },

      bot,

      draw(ctx) {
        ctx.save();
        ctx.scale(1 / Z, 1 / Z);
        drawBg(ctx);
        drawWater(ctx);
        drawItems(ctx);
        let top = 0, leaders = 0;
        for (const p of G.players) { if (p.score > top) { top = p.score; leaders = 1; } else if (p.score === top) leaders++; }
        for (const p of G.players) drawSwimmer(ctx, p, top > 0 && leaders === 1 && p.score === top);
        drawStraws(ctx);
        drawCork(ctx);
        drawAway(ctx);
        ctx.restore();
      },

      destroy() { sprites.clear(); bg = null; big.length = small.length = ice.length = lemons.length = straws.length = deco.length = 0; },
    };
  },
});
