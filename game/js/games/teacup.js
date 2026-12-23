/* Мини-игра «Чайные всадники»: желейки летают в чашках с салфеточными крыльями.
   «А» — взмах, джойстик — влево-вправо, «Б» — тяжёлое пике. Кто выше в столкновении — тот и прав:
   нижний роняет сахар (очки), а пустая чашка падает и возвращается через 2 с. Края экрана сквозные.
   Карты: простая, с паром из чайников, с падающими ложками. Последние 15 с — золотой сахар. */
ZH.registerGame({
  id: 'teacup',
  name: 'Чайные всадники',
  goal: 'Собирай сахар и тарань соперников сверху! Кто выше — тот победил, нижний рассыпает кубики.',
  controls: 'Жми «А» — взмах вверх (держи — планируешь) · джойстик — влево-вправо · «Пике» — камнем вниз. О потолок — бум!',
  pad: { layout: 'move', a: 'Взмах', b: 'Пике' },
  time: 80,
  elimination: false,
  showScores: true,
  maps: [
    { id: 'sky', name: 'Безе-облака' },
    { id: 'kettle', name: 'Пар из чайника' },
    { id: 'spoons', name: 'Падающие ложки' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const Z = G.roomy || 1, W = Math.round(1600 * Z), FLOOR = Math.round(812 * Z), CEIL = Math.round(132 * Z);
    const R = 38, HIT = 80, FOOT = 40, GRAV = 1500, FINAL = 15;
    const clamp = G.clamp, rnd = G.rand;
    const map = G.map || 'sky';

    // полки-безе: [левый край, высота, ширина] в долях поля
    const LAY = {
      sky: [[0.04, 0.73, 0.2], [0.39, 0.63, 0.22], [0.76, 0.73, 0.2], [0.17, 0.43, 0.17], [0.66, 0.43, 0.17]],
      kettle: [[-0.07, 0.55, 0.19], [0.88, 0.55, 0.19], [0.41, 0.5, 0.18], [0.14, 0.34, 0.13], [0.73, 0.34, 0.13]],
      spoons: [[0.1, 0.69, 0.22], [0.68, 0.69, 0.22], [0.39, 0.5, 0.22], [0.03, 0.38, 0.14], [0.83, 0.38, 0.14]],
    };
    const BIGROW = { sky: [[0.42, 0.34, 0.15]], kettle: [[0.42, 0.72, 0.16]], spoons: [[0.43, 0.76, 0.14]] };
    const lay = (LAY[map] || LAY.sky).concat(Z > 1 ? BIGROW[map] || BIGROW.sky : []);
    const SHELVES = [];
    for (const s of lay) {
      const q = { x: Math.round(s[0] * W), y: Math.round(s[1] * FLOOR), w: Math.round(s[2] * W) };
      SHELVES.push(q);
    }
    const KETTLES = map === 'kettle' ? [{ x: Math.round(W * 0.29), off: 0 }, { x: Math.round(W * 0.71), off: 3.2 }] : [];

    const cubes = [], spoons = [], warns = [];
    let clock = 0, spawnT = 0, spoonT = 3, final = false, ended = false, bg = null, bgK = 0, cubeImg = null, goldImg = null;

    const burst = (kind, x, y, o) => G.burst(kind, x / Z, y / Z, Object.assign({}, o, { scale: ((o && o.scale) || 1) / Z }));
    const popup = (t, x, y, c) => G.popup(t, clamp(x / Z, 90, 1510), Math.max(170, y / Z), c);
    const wrap = (x) => ((x % W) + W) % W;
    const wdx = (a, b) => { let d = b - a; if (d > W / 2) d -= W; else if (d < -W / 2) d += W; return d; };

    /* ---------- сахар ---------- */
    function addCube(x, y, vx, vy, o) {
      if (cubes.length >= 70) cubes.shift();
      cubes.push({ x: wrap(x), y, vx, vy, val: (o && o.val) || 1, wait: (o && o.wait) || 0, float: !!(o && o.float), rest: false, age: 0, ph: Math.random() * TAU });
    }
    function skySugar() {
      let x = 0, far = -1;
      for (let i = 0; i < 4; i++) {          // подальше от всех чашек
        const cx = rnd(60, W - 60);
        let near = 1e9;
        for (const p of G.players) if (p.data.x != null) near = Math.min(near, Math.abs(wdx(cx, p.data.x)));
        if (near > far) { far = near; x = cx; }
      }
      addCube(x, CEIL + rnd(30, 120), 0, rnd(70, 110), { float: true, val: final ? 2 : 1 });
    }
    function updateCubes(dt) {
      for (let i = cubes.length - 1; i >= 0; i--) {
        const c = cubes[i];
        c.wait -= dt;
        if (c.rest && (c.age += dt) > 11) { cubes.splice(i, 1); continue; }   // залежавшийся сахар тает
        if (!c.rest) {
          const py = c.y;
          if (c.float) c.x = wrap(c.x + Math.sin(clock * 2.4 + c.ph) * 45 * dt);
          else { c.vy = Math.min(700, c.vy + 1400 * dt); c.x = wrap(c.x + c.vx * dt); }
          c.y += c.vy * dt;
          if (c.y < CEIL + 20) { c.y = CEIL + 20; c.vy = Math.abs(c.vy) * 0.4; }
          let ground = c.y + 16 >= FLOOR ? FLOOR : 0;
          if (!ground && c.vy > 0) for (const s of SHELVES) if (c.x > s.x && c.x < s.x + s.w && py + 16 <= s.y && c.y + 16 >= s.y) { ground = s.y; break; }
          if (ground) {
            c.y = ground - 16;
            if (c.vy > 200) { c.vy *= -0.4; c.vx *= 0.6; } else { c.rest = true; c.float = false; c.vx = c.vy = 0; }
          }
        }
        if (c.wait > 0) continue;
        for (const p of G.players) {
          const d = p.data;
          if (d.down > 0 || d.stun > 0.25) continue;
          if (Math.abs(wdx(c.x, d.x)) < 52 && Math.abs(c.y - d.y) < 54) {
            p.score += c.val; d.got += c.val;
            d.squish = 0.18;
            G.sfx(c.val > 1 ? 'coin' : 'pop', { vol: 0.3, pitch: 1 + Math.min(0.8, p.score * 0.025) });
            burst('stars', c.x, c.y, { n: c.val > 1 ? 5 : 3, power: 0.35, scale: 0.7 });
            if (c.val > 1) popup('+' + c.val, c.x, c.y - 30, '#C98A00');
            cubes.splice(i, 1);
            break;
          }
        }
      }
    }

    /* ---------- удары ---------- */
    function scatter(p, k) {
      const d = p.data, lose = Math.min(p.score, k);
      p.score -= lose;
      for (let i = 0; i < lose; i++) addCube(d.x + rnd(-24, 24), d.y - 20, rnd(-330, 330), rnd(-600, -180), { wait: 0.55 });
      return lose;
    }
    function fall(p) {
      const d = p.data;
      d.down = 2; d.dive = 0; d.vy = -420; d.vx *= 0.3; d.spin = d.vx < 0 ? -7 : 7; d.rot = 0;
      G.sfx('splat', { vol: 0.55, pitch: 0.9 }); G.buzz(p, 220);
      burst('drops', d.x, d.y, { color: p.color, n: 12, power: 0.8 });
      popup(G.pick(['Ой-ой!', 'Мой чай!', 'Ма-а-ма!', 'Кувырк!']), d.x, d.y - 80, '#D7263D');
    }
    // получил по макушке; by — обидчик (или null: ложка)
    function hurt(p, by, heavy, dir) {
      const d = p.data, k = (heavy ? 5 : 3) * (final ? 2 : 1);
      G.shake(heavy ? 9 : 4);
      burst('stars', d.x, d.y - 30, { n: heavy ? 10 : 6, power: heavy ? 1 : 0.6 });
      if (p.jelly) p.jelly.poke(0, 1, 1);
      if (p.score <= 0) {
        if (by) { by.score += final ? 2 : 1; popup('+' + (final ? 2 : 1), by.data.x, by.data.y - 90, '#1E9E8F'); }
        fall(p);
        return;
      }
      const lose = scatter(p, k);
      popup('−' + lose, d.x, d.y - 70, '#D7263D');
      d.dive = 0; d.vy = heavy ? 560 : 400; d.vx = dir * (heavy ? 460 : 340); d.stun = heavy ? 0.55 : 0.4; d.inv = 1.3; d.squish = 0.3;
      G.sfx('crack', { vol: 0.45, pitch: 1.2 }); G.buzz(p, heavy ? 180 : 90);
    }
    function clashes() {
      const list = G.players;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const p = list[i], q = list[j], a = p.data, b = q.data;
          if (a.down > 0 || b.down > 0) continue;
          const dx = wdx(a.x, b.x), dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist >= HIT) continue;
          const nx = dist > 1 ? dx / dist : 1, ny = dist > 1 ? dy / dist : 0;
          const push = (HIT - dist) / 2;
          a.x = wrap(a.x - nx * push); b.x = wrap(b.x + nx * push);
          a.y -= ny * push; b.y += ny * push;
          const safe = a.inv > 0 || b.inv > 0;
          // пике выигрывает и «почти вровень»
          let win = null;
          if (a.dive > 0 && dy > -22 && !(b.dive > 0 && b.y < a.y)) win = p;
          else if (b.dive > 0 && dy < 22) win = q;
          else if (Math.abs(dy) > 17) win = dy > 0 ? p : q;
          if (win && !safe) {
            const lose = win === p ? q : p, w = win.data, heavy = w.dive > 0;
            const dir = wdx(w.x, lose.data.x) >= 0 ? 1 : -1;
            w.dive = 0; w.vy = -430; w.vx = -dir * 180; w.kos++;
            if (win.jelly) win.jelly.poke(0, -1, 0.6);
            G.sfx('bump', { vol: 0.6 }); G.buzz(win, 40);
            if (heavy) popup(G.pick(['БУМ!', 'Сверху!', 'Приехали!']), w.x, w.y - 60, '#E8622A');
            hurt(lose, win, heavy, dir);
          } else {                                   // лоб в лоб — просто отскочили
            const s = nx >= 0 ? 1 : -1;
            if (!a.bumpT) {
              a.vx = -s * 300; b.vx = s * 300;
              a.vy -= ny * 160; b.vy += ny * 160;
              G.sfx('bump', { vol: 0.25, pitch: 1.4 });
              if (p.jelly) p.jelly.poke(-s, 0, 0.5);
              if (q.jelly) q.jelly.poke(s, 0, 0.5);
              a.bumpT = b.bumpT = 0.15;
            }
          }
        }
      }
    }

    /* ---------- полёт ---------- */
    function fly(p, dt) {
      const d = p.data, i = p.inp, free = !G.frozen && !(d.stun > 0);
      d.stun = Math.max(0, d.stun - dt); d.inv = Math.max(0, d.inv - dt);
      d.cool = Math.max(0, d.cool - dt); d.flapCd -= dt; d.squish = Math.max(0, d.squish - dt);
      d.wing = Math.max(0, d.wing - dt * 3.4); d.bumpT = Math.max(0, d.bumpT - dt);
      if (d.down > 0) {                    // падает без чашки, потом возвращается
        d.down -= dt; d.vy = Math.min(900, d.vy + GRAV * dt); d.y = Math.min(FLOOR - 30, d.y + d.vy * dt);   // лежит на столе — себя видно
        d.x = wrap(d.x + d.vx * dt); d.rot += d.spin * dt;
        if (d.down <= 0) respawn(p);
        return;
      }
      const mx = free ? i.x : 0;
      if (free && i.aPressed && d.flapCd <= 0 && !(d.dive > 0.3)) {
        d.dive = 0; d.flapCd = 0.14; d.wing = 1; d.ground = false;
        d.vy = Math.max(-680, Math.min(d.vy * 0.3, 0) - 540);
        G.sfx('whoosh', { vol: p.bot ? 0.08 : 0.25, pitch: 1.5 });
        if (!p.bot) burst('dust', d.x, d.y + FOOT, { n: 3, power: 0.3, scale: 0.7 });
      }
      if (free && i.bPressed && d.cool <= 0 && !d.ground) {
        d.dive = 0.62; d.cool = 1.6; d.vy = 1150; d.vx *= 0.35;
        G.sfx('whistle', { vol: 0.2, pitch: 1.6 });
      }
      if (d.dive > 0) {
        d.dive -= dt; d.vy = 1150; d.vx += mx * 500 * dt;
        if (d.dive <= 0) d.vy = 520;
      } else {
        if (mx) d.vx += (mx * (d.ground ? 330 : 440) - d.vx) * Math.min(1, dt * (d.ground ? 9 : 4.5));
        else d.vx -= d.vx * Math.min(1, dt * (d.ground ? 9 : 1.6));
        d.vy = Math.min(i.a && free ? 330 : 640, d.vy + GRAV * dt);
      }
      if (Math.abs(mx) > 0.2) d.face = mx > 0 ? 1 : -1;
      const py = d.y;
      d.x = wrap(d.x + d.vx * dt);
      d.y += d.vy * dt;
      d.ground = false;
      // пар поднимает
      for (const k of KETTLES) {
        if (steamPhase(k) === 2 && Math.abs(wdx(k.x, d.x)) < 70 && d.y > CEIL + 190) {
          if (d.vy > -520 && !(d.dive > 0)) d.vy = Math.max(-520, d.vy - 3600 * dt);
        }
      }
      // потолок: кто долбит «А» без остановки — набивает шишку
      if (d.y < CEIL + 34) {
        d.y = CEIL + 34;
        if (d.vy < -60 && !G.frozen) {
          d.vy = 430; d.stun = 0.6;
          G.sfx('clunk', { vol: 0.45, pitch: 1.3 }); G.shake(3); G.buzz(p, 60);
          burst('stars', d.x, d.y - 40, { n: 5, power: 0.5 });
          popup('Бум!', d.x, d.y + 60, '#D7263D');
          const lost = scatter(p, 1);
          if (lost) popup('−1', d.x + 60, d.y + 40, '#D7263D');
        } else d.vy = Math.max(0, d.vy);
      }
      // стол и безе
      let ground = d.y + FOOT >= FLOOR ? FLOOR : 0;
      if (!ground && d.vy >= 0) {
        for (const s of SHELVES) if (d.x > s.x - 14 && d.x < s.x + s.w + 14 && py + FOOT <= s.y + 6 && d.y + FOOT >= s.y) { ground = s.y; break; }
      }
      if (ground) {
        d.y = ground - FOOT;
        if (d.dive > 0) {                  // промахнулся пике
          d.dive = 0; d.stun = 0.7; d.vx = 0; d.squish = 0.35;
          G.sfx('splat', { vol: 0.45 }); G.shake(5);
          burst('dust', d.x, ground, { n: 12, power: 0.9 });
          popup('Шлёп!', d.x, d.y - 70, '#5D4E6D');
          if (p.jelly) p.jelly.squash(1);
        } else if (d.vy > 420) { d.squish = 0.2; if (p.jelly) p.jelly.squash(0.6); }
        d.vy = 0; d.ground = true;
      }
    }
    function respawn(p) {
      const d = p.data;
      let best = W / 2, far = -1;
      for (let i = 1; i < 8; i++) {
        const x = W * i / 8;
        let near = 1e9;
        for (const o of G.players) if (o !== p && !(o.data.down > 0)) near = Math.min(near, Math.abs(wdx(x, o.data.x)));
        if (near > far) { far = near; best = x; }
      }
      d.down = 0; d.x = best; d.y = CEIL + 110; d.vx = 0; d.vy = -200; d.rot = 0; d.inv = 2; d.stun = 0;
      G.sfx('plop', { vol: 0.5, pitch: 1.3 });
      burst('ring', d.x, d.y, { radius: 90, flat: 1, color: '#FFFFFF' });
    }

    /* ---------- чайники и ложки ---------- */
    function steamPhase(k) {
      const per = final ? 4.6 : 6.4, t = (clock + k.off * per / 6.4) % per;
      return t < per - 3 ? 0 : t < per - 2.2 ? 1 : 2;
    }
    function updateSpoons(dt) {
      if (map !== 'spoons') return;
      spoonT -= dt;
      if (spoonT <= 0) {
        spoonT = (final ? 0.55 : G.time > 40 ? 1.1 : 1.6) / (Z > 1 ? Z : 1);
        const t = G.pick(G.players.filter((p) => !(p.data.down > 0)));
        const x = t && Math.random() < 0.4 ? wrap(t.data.x + rnd(-60, 60)) : rnd(50, W - 50);
        warns.push({ x, t: 0.9 });
      }
      for (let i = warns.length - 1; i >= 0; i--) {
        if ((warns[i].t -= dt) <= 0) { spoons.push({ x: warns[i].x, y: CEIL - 40, vy: 420, rot: rnd(-0.3, 0.3) }); warns.splice(i, 1); }
      }
      for (let i = spoons.length - 1; i >= 0; i--) {
        const s = spoons[i];
        s.vy += 900 * dt; s.y += s.vy * dt;
        for (const p of G.players) {
          const d = p.data;
          if (d.down > 0 || d.inv > 0) continue;
          if (Math.abs(wdx(s.x, d.x)) < 48 && Math.abs(s.y + 40 - d.y) < 54) {
            G.sfx('ding', { vol: 0.5, pitch: 0.6 });
            popup('Дзынь!', d.x, d.y - 100, '#4D6BFE');
            hurt(p, null, false, Math.random() < 0.5 ? -1 : 1);
            break;
          }
        }
        if (s.y > FLOOR - 20) { burst('dust', s.x, FLOOR, { n: 5, power: 0.5 }); G.sfx('clunk', { vol: 0.18, pitch: 1.6 }); spoons.splice(i, 1); }
      }
    }

    /* ---------- боты ---------- */
    function bot(p, dt) {
      const d = p.data, i = p.inp, L = G.level;
      i.a = false; i.b = false;
      if (d.down > 0 || d.x == null) { i.x = 0; return; }
      d.think -= dt; d.react -= dt;
      if (d.think <= 0) {
        d.think = 0.2 + (1 - L) * 0.6 + Math.random() * 0.15;
        let best = -1e9, goal = null;
        for (const c of cubes) {
          if (c.wait > 0.2) continue;
          let v = 500 * c.val - Math.abs(wdx(d.x, c.x)) - Math.abs(c.y - d.y) * 0.8;
          for (const o of G.players) if (o !== p && o.data.goal === c) v -= 260;       // не толпой за одним кубиком
          if (c === d.goal) v += 90;
          if (v > best) { best = v; goal = c; }
        }
        for (const o of G.players) {
          const b = o.data;
          if (o === p || b.down > 0 || b.inv > 0.4) continue;
          let v = 180 + Math.min(14, o.score) * 34 + (b.y - d.y) * 1.1 - Math.abs(wdx(d.x, b.x)) * 0.9;
          for (const q of G.players) if (q !== p && q.data.goal === o) v -= 220;
          if (o === d.goal) v += 70;
          if (v > best) { best = v; goal = o; }
        }
        d.goal = goal;
        d.err = rnd(-1, 1) * (1 - L) * 160;
        // кто-то заходит сверху?
        d.fear = null;
        for (const o of G.players) {
          const b = o.data;
          if (o === p || b.down > 0) continue;
          if (b.y < d.y - 24 && d.y - b.y < 220 && Math.abs(wdx(d.x, b.x)) < 130 && Math.random() < 0.35 + L * 0.6) { d.fear = o; break; }
        }
      }
      let tx = d.x, ty = FLOOR * 0.5;
      const g = d.goal, enemy = g && g.data;
      if (g) {
        if (enemy) { tx = enemy.x + enemy.vx * 0.2 * L; ty = enemy.y - 95; }
        else if (cubes.indexOf(g) >= 0) { tx = g.x; ty = g.y; }
        else { d.goal = null; d.think = 0; }
      }
      tx += d.err;
      let dx = wdx(d.x, tx);
      if (d.fear) { dx = -wdx(d.x, d.fear.data.x) || 1; dx = dx > 0 ? 200 : -200; ty = Math.min(ty, d.fear.data.y - 70); if (ty < CEIL + 130) ty = d.y + 150; }
      if (map === 'spoons') {
        for (const s of warns) { const k = wdx(s.x, d.x); if (Math.abs(k) < 70 && Math.random() < L) { dx = k >= 0 ? 160 : -160; break; } }
        for (const s of spoons) { const k = wdx(s.x, d.x); if (Math.abs(k) < 66 && s.y < d.y && Math.random() < L) { dx = k >= 0 ? 160 : -160; break; } }
      }
      for (const o of G.players) {             // не жмёмся к тем, за кем не охотимся
        if (o === p || o === d.goal || o.data.down > 0) continue;
        const k = wdx(o.data.x, d.x);
        if (Math.abs(k) < 130 && Math.abs(o.data.y - d.y) < 90) dx += (k >= 0 ? 1 : -1) * (130 - Math.abs(k)) * 0.8;
      }
      i.x = Math.abs(dx) < 14 ? 0 : clamp(dx / 90, -1, 1);
      ty = clamp(ty, CEIL + 120, FLOOR - FOOT);
      // взмах, когда ниже цели (с реакцией)
      const lag = (1 - L) * 0.16;
      if (d.react <= 0 && d.y > ty + 12 && d.vy > -110 && d.y > CEIL + 150 && d.flapCd <= 0) {
        i.a = true; d.react = 0.12 + lag + Math.random() * 0.08;
      } else if (d.y <= ty + 12 && d.vy > 200 && ty < d.y + 40) i.a = !p.inp.a && d.react <= 0;
      if (enemy && d.cool <= 0 && !d.ground && d.react <= 0.05) {
        const h = enemy.y - d.y, k = wdx(d.x, enemy.x + enemy.vx * 0.12);
        if (h > 60 && h < 330 && Math.abs(k) < 55 && Math.random() < dt * (1 + L * 7)) i.b = true;
      }
    }

    /* ---------- рисование ---------- */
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

    function makeCube(fill, shade, k) {
      const c = document.createElement('canvas');
      c.width = c.height = Math.ceil(44 * k);
      const x = c.getContext('2d');
      x.setTransform(k, 0, 0, k, 22 * k, 22 * k);
      x.lineWidth = 3; x.strokeStyle = INK; x.lineJoin = 'round';
      x.fillStyle = 'rgba(43,26,61,0.35)'; D.rr(x, -13, -11, 30, 30, 6); x.fill();
      x.fillStyle = fill; D.rr(x, -16, -15, 30, 30, 6); x.fill(); x.stroke();
      x.fillStyle = shade; D.rr(x, -12, 3, 22, 8, 3); x.fill();
      x.fillStyle = INK;
      for (const q of [[-7, -7], [4, -4], [-3, 1], [7, 6]]) { x.globalAlpha = 0.28; x.fillRect(q[0], q[1], 3, 3); }
      return c;
    }
    function paintBg(c) {
      c.lineJoin = 'round';
      // потолочная балка со скалками
      c.fillStyle = '#A96E3F'; c.strokeStyle = INK; c.lineWidth = 4;
      c.fillRect(-20, CEIL - 26, W + 40, 22); c.strokeRect(-20, CEIL - 26, W + 40, 22);
      c.fillStyle = '#FFF1D0'; c.lineWidth = 3;
      for (let x = 24; x < W; x += 74) { c.beginPath(); c.moveTo(x - 15, CEIL - 4); c.lineTo(x, CEIL + 14); c.lineTo(x + 15, CEIL - 4); c.closePath(); c.fill(); c.stroke(); }
      // безе
      for (const s of SHELVES) {
        const n = Math.max(3, Math.round(s.w / 54)), st = s.w / n;
        const puffs = (dx, dy, fill, line) => {
          c.beginPath();
          c.moveTo(s.x + dx, s.y + 6 + dy);
          for (let i = 0; i < n; i++) c.quadraticCurveTo(s.x + st * (i + 0.5) + dx, s.y - 14 + dy, s.x + st * (i + 1) + dx, s.y + 6 + dy);
          c.bezierCurveTo(s.x + s.w + 30 + dx, s.y + 24 + dy, s.x + s.w - 6 + dx, s.y + 44 + dy, s.x + s.w - 26 + dx, s.y + 32 + dy);
          for (let i = n - 1; i >= 1; i--) c.quadraticCurveTo(s.x + st * (i + 0.5) + dx, s.y + 56 + (i % 2) * 8 + dy, s.x + st * i + dx - 4, s.y + 30 + dy);
          c.bezierCurveTo(s.x - 4 + dx, s.y + 46 + dy, s.x - 32 + dx, s.y + 22 + dy, s.x + dx, s.y + 6 + dy);
          c.closePath();
          c.fillStyle = fill; c.fill();
          if (line) c.stroke();
        };
        for (const off of [0, -W, W]) {
          c.save(); c.translate(off, 0);
          puffs(9, 9, 'rgba(43,26,61,0.28)', false);
          c.lineWidth = 4; puffs(0, 0, '#FFF6E6', true);
          c.strokeStyle = '#F2B8C6'; c.lineWidth = 5; c.lineCap = 'round';
          for (let i = 0; i < n; i++) { c.beginPath(); c.arc(s.x + st * (i + 0.5), s.y + 17, 9, 0.3, 2.4); c.stroke(); }
          c.strokeStyle = INK;
          c.restore();
        }
      }
      // стол
      c.fillStyle = '#E2B07A'; c.fillRect(-20, FLOOR, W + 40, 900 * Z - FLOOR + 20);
      c.fillStyle = '#C98B55'; c.fillRect(-20, FLOOR + 26, W + 40, 900 * Z);
      c.fillStyle = INK; c.fillRect(-20, FLOOR - 3, W + 40, 5); c.fillRect(-20, FLOOR + 26, W + 40, 3);
      for (const k of KETTLES) {
        const x = k.x, y = FLOOR;
        c.lineWidth = 16; c.strokeStyle = INK; c.beginPath(); c.arc(x, y - 66, 44, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
        c.lineWidth = 4; c.fillStyle = '#4D6BFE';
        for (const q of [-1, 1]) { c.beginPath(); c.moveTo(x + q * 40, y - 40); c.lineTo(x + q * 92, y - 90); c.lineTo(x + q * 104, y - 74); c.lineTo(x + q * 54, y - 14); c.closePath(); if (q * (W / 2 - x) > 0) { c.fill(); c.stroke(); } }
        c.beginPath(); c.moveTo(x - 62, y); c.quadraticCurveTo(x - 70, y - 78, x, y - 82); c.quadraticCurveTo(x + 70, y - 78, x + 62, y); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#FFE14D'; c.beginPath(); c.arc(x, y - 86, 14, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#FFFFFF';
        for (const q of [[-30, -44], [6, -26], [28, -54], [-12, -12]]) { c.beginPath(); c.arc(x + q[0], y + q[1], 8, 0, TAU); c.fill(); }
      }
    }
    function drawBg(ctx) {
      const m = ctx.getTransform ? ctx.getTransform() : null;
      const k = clamp((m && m.a) || 1, 0.3, 2);
      if (!bg || Math.abs(k - bgK) > 0.04) {
        bg = bg || document.createElement('canvas');
        bgK = k;
        bg.width = Math.ceil(W * k); bg.height = Math.ceil(900 * Z * k);
        const c = bg.getContext('2d');
        c.setTransform(k, 0, 0, k, 0, 0);
        paintBg(c);
        sprites.clear();
        cubeImg = makeCube('#FFFDF6', '#E8DCC8', k * Z);
        goldImg = makeCube('#FFD23F', '#F0A020', k * Z);
      }
      ctx.drawImage(bg, 0, 0, W, 900 * Z);
    }
    function wing(ctx, side, up) {
      ctx.save();
      ctx.translate(side * 40, 14);
      ctx.scale(side, 1);
      ctx.rotate(0.28 - up * 1.05);
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(50, -24); ctx.lineTo(40, -6); ctx.lineTo(52, 2); ctx.lineTo(32, 6); ctx.lineTo(36, 18); ctx.lineTo(0, 10);
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(40, -15); ctx.moveTo(8, 5); ctx.lineTo(32, -1);
      ctx.strokeStyle = '#E5455E'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
    }
    function paintCup(q, color, face) {
      q.lineJoin = 'round';
      // ручка сзади
      q.beginPath(); q.arc(-face * 46, 18, 13, 0, TAU);
      q.lineWidth = 12; q.strokeStyle = INK; q.stroke(); q.lineWidth = 6; q.strokeStyle = '#FFF8E7'; q.stroke();
      q.beginPath(); q.moveTo(-48, 0); q.lineTo(48, 0); q.quadraticCurveTo(44, 40, 18, 40); q.lineTo(-18, 40); q.quadraticCurveTo(-44, 40, -48, 0); q.closePath();
      q.fillStyle = '#FFF8E7'; q.fill();
      q.beginPath(); q.moveTo(-45, 12); q.lineTo(45, 12); q.lineTo(40, 27); q.lineTo(-40, 27); q.closePath();
      q.fillStyle = color; q.fill();
      q.beginPath(); q.moveTo(-48, 0); q.lineTo(48, 0); q.quadraticCurveTo(44, 40, 18, 40); q.lineTo(-18, 40); q.quadraticCurveTo(-44, 40, -48, 0); q.closePath();
      q.lineWidth = 4; q.strokeStyle = INK; q.stroke();
      D.rr(q, -52, -6, 104, 11, 5.5); q.fillStyle = '#FFFFFF'; q.fill(); q.lineWidth = 3.5; q.stroke();
    }
    function drawRider(ctx, p, x, lead) {
      const d = p.data, down = d.down > 0;
      ctx.save();
      if (down) {
        ctx.translate(x, d.y); ctx.rotate(d.rot); ctx.translate(-x, -d.y);
      }
      if (d.inv > 0 && !down && Math.sin(clock * 30) > 0.3) ctx.globalAlpha = 0.5;
      const flap = d.wing > 0 ? Math.sin(d.wing * Math.PI) : (d.ground ? 0 : d.dive > 0 ? 1.1 : 0.12 + Math.sin(clock * 6 + d.ph) * 0.1);
      ctx.translate(x, d.y);
      if (!down) { wing(ctx, -1, flap); wing(ctx, 1, flap); }
      ctx.translate(-x, -d.y);
      const j = p.jelly;
      if (j) {                                  // желейка сидит в чашке
        const jx = j.x, jy = j.y;
        ctx.save();
        ctx.translate(x - jx, d.y - 8 - jy);
        j.draw(ctx, { name: '', alpha: ctx.globalAlpha });
        ctx.restore();
      }
      ctx.translate(x, d.y);
      const sq = d.squish > 0 ? Math.sin(d.squish * 22) * 0.12 : 0;
      ctx.scale(1 + sq, 1 - sq);
      if (!down) {
        sprite(ctx, 'cup' + p.color + d.face, 0, 0, 140, 100, (q) => paintCup(q, p.color, d.face));
        label(ctx, String(p.score), 0, 21, 23, '#FFFFFF', 6);
      }
      ctx.restore();
      if (down) { label(ctx, p.name, x, d.y - 66, 22 * Z, '#FFFFFF', 6 * Z, 'hand'); return; }
      if (d.dive > 0) {
        ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath();
        for (const q of [-34, 0, 34]) { ctx.moveTo(x + q, d.y - 92); ctx.lineTo(x + q, d.y - 128); }
        ctx.stroke();
      }
      label(ctx, p.name, x, d.y - 62, 22 * Z, '#FFFFFF', 6 * Z, 'hand');
      if (lead) {
        const y = d.y - 80 - 10 * Z + Math.sin(clock * 5) * 3;
        ctx.beginPath(); ctx.moveTo(x - 18, y); ctx.lineTo(x - 22, y - 24); ctx.lineTo(x - 8, y - 13); ctx.lineTo(x, y - 30); ctx.lineTo(x + 8, y - 13); ctx.lineTo(x + 22, y - 24); ctx.lineTo(x + 18, y); ctx.closePath();
        ctx.fillStyle = '#FFD23F'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      }
    }
    function drawSteam(ctx) {
      for (const k of KETTLES) {
        const ph = steamPhase(k);
        if (!ph) continue;
        const h = FLOOR - 90 - (CEIL + 160), n = ph === 2 ? 14 : 4;
        ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
        for (let i = 0; i < n; i++) {
          const u = (clock * (ph === 2 ? 1.1 : 0.9) + i / n) % 1;
          ctx.globalAlpha = (1 - u * 0.8) * 0.65;
          ctx.beginPath(); ctx.arc(k.x + Math.sin(i * 2.3 + clock * 5) * (8 + u * 40), FLOOR - 90 - u * (ph === 2 ? h : 70), ph === 2 ? 17 + u * 24 : 8 + u * 10, 0, TAU); ctx.fill(); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    function drawSpoons(ctx) {
      for (const w of warns) {
        const y = CEIL + 46 + Math.sin(clock * 20) * 4;
        ctx.beginPath(); ctx.arc(w.x, y, 20, 0, TAU); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        label(ctx, '!', w.x, y + 2, 28, '#D7263D', 0);
      }
      for (const s of spoons) {
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
        ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.fillStyle = '#C9D2DC';
        D.rr(ctx, -7, -54, 14, 70, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 34, 23, 31, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(-8, 26, 6, 14, 0.2, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }

    function step(dt) {
      clock += dt;
      for (const p of G.players) {
        fly(p, dt);
      }
      clashes();
      for (const p of G.players) {
        const d = p.data;
        G.place(p, d.x, d.y, { r: R, dt: dt || 1 / 60, grounded: d.ground, facing: d.face });
      }
    }

    function order() {
      const key = (p) => p.score * 1e6 + p.data.kos * 1000 + p.data.got;
      const groups = [];
      for (const p of G.players.slice().sort((a, b) => key(b) - key(a))) {
        const last = groups[groups.length - 1];
        if (last && key(last[0]) === key(p)) last.push(p); else groups.push([p]);
      }
      return groups;
    }

    return {
      start() {
        const n = G.players.length;
        G.shuffle(G.players).forEach((p, i) => {
          const x = W * (i + 0.5) / n, y = CEIL + 150 + (i % 2) * 170 * Z;
          Object.assign(p.data, { x, y, vx: 0, vy: 0, face: x < W / 2 ? 1 : -1, ground: false, dive: 0, cool: 0, flapCd: 0, stun: 0, inv: 1, down: 0, rot: 0, spin: 0, wing: 0, squish: 0, bumpT: 0, kos: 0, got: 0, think: Math.random() * 0.4, react: 0, goal: null, fear: null, err: 0, ph: i * 1.7 });
          G.place(p, x, y, { r: R, grounded: false });
        });
        for (let i = 0; i < 6 + n; i++) skySugar();
      },

      idle(dt) {
        clock += dt;
        for (const p of G.players) {
          const d = p.data;
          d.wing = Math.max(0, d.wing - dt * 3);
          if (ended) {                                  // финальный хоровод
            if (p.place === 1 && d.wing <= 0) d.wing = 1;
          }
          G.place(p, d.x, d.y, { r: R, dt, grounded: d.ground, facing: d.face });
        }
      },

      update(dt) {
        if (!final && G.left <= FINAL) {
          final = true;
          G.status('Сахарная буря! Всё вдвойне');
          G.sfx('fanfare', { vol: 0.5 }); G.shake(8);
          for (let i = 0; i < 6 + G.players.length; i++) skySugar();
        }
        if (final && G.left < FINAL - 4) G.status('');
        step(dt);
        updateCubes(dt);
        updateSpoons(dt);
        spawnT -= dt;
        const want = Math.round((5 + G.players.length) * (final ? 1.8 : 1));
        if (spawnT <= 0 && cubes.length < want) { skySugar(); spawnT = final ? 0.22 : 0.7 / Z; }
      },

      timeUp() {
        ended = true;
        G.status('');
        const res = order();
        for (const p of res[0]) {
          if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
          burst('confetti', p.data.x, p.data.y - 60, { n: 50, power: 1 });
        }
        G.finish(res);
      },

      bot,

      draw(ctx) {
        ctx.save();
        ctx.scale(1 / Z, 1 / Z);
        drawBg(ctx);
        drawSteam(ctx);
        for (const c of cubes) {
          if (c.age > 8.5 && Math.sin(clock * 22) > 0.2) continue;
          const bob = c.rest ? Math.sin(clock * 4 + c.ph) * 2 : 0;
          if (c.float) {                                   // салфетка-парашютик
            ctx.beginPath(); ctx.arc(c.x, c.y - 30, 18, Math.PI, 0); ctx.closePath();
            ctx.fillStyle = c.val > 1 ? '#FFB627' : '#FF8FA8'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
            ctx.beginPath(); ctx.moveTo(c.x - 16, c.y - 30); ctx.lineTo(c.x - 8, c.y - 12); ctx.moveTo(c.x + 16, c.y - 30); ctx.lineTo(c.x + 8, c.y - 12); ctx.lineWidth = 2; ctx.stroke();
          }
          ctx.drawImage(c.val > 1 ? goldImg : cubeImg, c.x - 22, c.y - 22 + bob, 44, 44);
        }
        let top = 0, leaders = 0;
        for (const p of G.players) { if (p.score > top) { top = p.score; leaders = 1; } else if (p.score === top) leaders++; }
        for (const p of G.players) {
          const d = p.data;
          if (d.x == null) continue;
          const lead = top > 0 && leaders === 1 && p.score === top;
          drawRider(ctx, p, d.x, lead);
          if (d.x < 110) drawRider(ctx, p, d.x + W, lead);
          else if (d.x > W - 110) drawRider(ctx, p, d.x - W, lead);
        }
        drawSpoons(ctx);
        ctx.restore();
      },

      destroy() { sprites.clear(); bg = cubeImg = goldImg = null; cubes.length = spoons.length = warns.length = 0; },
    };
  },
});
