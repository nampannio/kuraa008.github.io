/* Мини-игра «Горячая сковорода»: ярусы печенек крошатся под ногами, внизу шкворчит сковорода.
   Встал на печеньку — она трескается и через ~0.6 с осыпается. Упал в сковороду — выбыл. */
ZH.registerGame({
  id: 'pan',
  name: 'Горячая сковорода',
  goal: 'Печенька под тобой трескается и осыпается. Не стой на месте и не падай на раскалённую сковороду!',
  controls: 'Джойстик — бег, «Прыжок» — прыжок, вниз + «Прыжок» — спрыгнуть на ярус ниже',
  pad: { layout: 'run', a: 'Прыжок' },
  time: 70,
  elimination: true,
  lastStanding: false,        // конец раунда считаем сами: кто упал одновременно — делят место

  create(G) {
    const PAN_Y = 812;              // уровень масла
    const TW = 96, TH = 34;         // печенька
    const LOAD_T = 0.6;             // сколько можно простоять на печеньке, пока она не треснет насквозь
    const CRACK_T = 0.6;            // треснувшая печенька осыпается через столько секунд
    const HEAT_AT = 30;             // с этого момента печеньки трескаются сами
    const TIERS = [
      { y: 340, x0: 80, n: 15 },
      { y: 510, x0: 80, n: 15 },
      { y: 680, x0: 80, n: 15 },
    ];
    const COOKIE = ['#E8B06A', '#E3A65C', '#EDBB78'];
    const CRUMBS = ['#E8B06A', '#C98B55', '#8A5A33', '#F6D39A'];

    let tiles = [];
    let steam = [];
    let bubbles = [];
    let wave = 0;
    let heatT = 0;
    let sizzleCd = 0;
    let heatAnnounced = false;
    let done = false;
    let sprK = 0;                   // масштаб для картинок-печенек

    function seeded(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

    function makeTile(ti, i) {
      const T = TIERS[ti];
      const x = T.x0 + i * TW;
      const r = seeded(ti * 31 + i * 7 + 3);
      const chips = [];
      const nc = 3 + ((r() * 3) | 0);
      for (let k = 0; k < nc; k++) chips.push({ dx: 14 + r() * (TW - 34), dy: 8 + r() * (TH - 16), r: 3.5 + r() * 3 });
      // трещины: ломаные из центра
      const cracks = [];
      for (let k = 0; k < 3; k++) {
        const pts = [{ x: TW / 2 + (r() - 0.5) * 10, y: TH / 2 }];
        const ang = (k / 3) * Math.PI * 2 + r();
        for (let s = 1; s <= 3; s++) pts.push({ x: TW / 2 + Math.cos(ang) * s * 15 + (r() - 0.5) * 10, y: TH / 2 + Math.sin(ang) * s * 6 + (r() - 0.5) * 5 });
        cracks.push(pts);
      }
      return {
        tier: ti, x, y: T.y, w: TW, state: 'ok', t: 0, dmg: 0, loaded: false, seed: r() * 100,
        color: COOKIE[(i + ti) % COOKIE.length], chips, cracks,
        solid: G.w.addSolid({ x, y: T.y, w: TW, h: TH, kind: 'oneway', tag: 'cookie' }),
        fx: 0, fy: 0, vy: 0, vx: 0, rot: 0, vr: 0, spread: 0,
      };
    }

    // нагрузка: пока на печеньке стоят, она трещит; набрала 1 — треснула насквозь и скоро осыплется
    function load(t, dt) {
      if (t.state !== 'ok') return;
      if (!t.loaded && t.dmg < 0.05) G.sfx('crack', { vol: 0.15, pitch: 1.3 + Math.random() * 0.3 });
      t.loaded = true;
      t.dmg += dt / LOAD_T;
      if (t.dmg >= 1) crack(t);
    }
    function crack(t) {
      if (t.state !== 'ok') return;
      t.state = 'crack'; t.t = 0; t.dmg = 1;
      G.sfx('crack', { vol: 0.4, pitch: 0.9 + Math.random() * 0.3 });
      G.burst('dust', t.x + TW / 2, t.y, { n: 4, power: 0.4 });
    }

    function crumble(t) {
      t.state = 'fall';
      if (t.solid) { G.w.removeSolid(t.solid); t.solid = null; }
      t.fx = t.x; t.fy = t.y; t.vy = 60; t.vx = (Math.random() - 0.5) * 80; t.vr = (Math.random() - 0.5) * 5;
      G.burst('confetti', t.x + TW / 2, t.y + TH / 2, { n: 12, power: 0.7, colors: CRUMBS, scale: 1.2 });
      G.burst('dust', t.x + TW / 2, t.y + TH, { n: 6, power: 0.6 });
      G.sfx('crack', { vol: 0.45, pitch: 0.65 + Math.random() * 0.2 });
    }

    function puff(x, y, n, power) {
      for (let i = 0; i < n; i++) {
        steam.push({ x: x + G.rand(-30, 30), y: y - G.rand(0, 20), r: G.rand(14, 26) * (power || 1), vy: -G.rand(80, 170), vx: G.rand(-30, 30), t: 0, life: G.rand(0.8, 1.4) });
      }
      if (steam.length > 90) steam.splice(0, steam.length - 90);
    }

    function sizzle(vol) {
      if (sizzleCd > 0) return;
      sizzleCd = 0.12;
      G.sfx('sizzle', { vol, pitch: 0.9 + Math.random() * 0.3 });
    }

    // есть ли опора (целая или треснувшая печенька) на ярусе ti в точке x
    function supportAt(ti, x) {
      for (const t of tiles) if (t.tier === ti && (t.state === 'ok' || t.state === 'crack') && x >= t.x - 4 && x <= t.x + TW + 4) return true;
      return false;
    }
    function tierOfFeet(feet) {
      for (let i = 0; i < TIERS.length; i++) if (Math.abs(TIERS[i].y - feet) < 14) return i;
      return -1;
    }

    // жарится: шлёп в масло, пар, выпрыгивает с экрана
    function fry(p) {
      const b = p.body;
      const x = b.x;
      wave++;
      p.data.wave = wave;
      G.burst('drops', x, PAN_Y, { color: p.color, n: 18, power: 1 });
      G.burst('ring', x, PAN_Y + 6, { color: '#F2B33D', radius: 90, flat: 0.3 });
      puff(x, PAN_Y, 7, 1.3);
      G.sfx('sizzle', { vol: 0.9, pitch: 1.1 });
      G.sfx('splat', { vol: 0.5, pitch: 0.8 });
      G.shake(8);
      G.buzz(p, 300);
      G.popup(G.pick(['Горячо!', 'Ай-ай!', 'Пш-ш-ш!']), x, PAN_Y - 120, G.CLOTH);
      if (p.jelly) p.jelly.poke(0, -1, 1);
      G.eliminate(p, { fx: false });
      p.data.fly = { x, y: PAN_Y - 30, vx: (x < 800 ? -1 : 1) * G.rand(200, 420), vy: -G.rand(1500, 1750), rot: 0, vr: (x < 800 ? -1 : 1) * G.rand(5, 9) };
    }

    // итог: живые вместе, дальше по волнам падения (кто упал позже — выше; упавшие разом делят место)
    function finishNow() {
      if (done) return;
      done = true;
      const alive = G.alive();
      const out = G.players.filter((p) => p.out);
      const byWave = {};
      for (const p of out) (byWave[p.data.wave || 0] = byWave[p.data.wave || 0] || []).push(p);
      const order = [];
      if (alive.length) order.push(alive);
      Object.keys(byWave).map(Number).sort((a, b) => b - a).forEach((k) => order.push(byWave[k]));
      for (const p of alive) {
        if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
      }
      if (alive.length) G.sfx('win', { vol: 0.7 });
      G.finish(order);
    }

    function updateFx(dt) {
      for (const s of steam) { s.t += dt; s.y += s.vy * dt; s.x += s.vx * dt; s.r += dt * 14; }
      steam = steam.filter((s) => s.t < s.life);
      for (const b of bubbles) {
        b.t += dt * (1 + heatT * 0.8);
        if (b.t > b.life) { b.t = 0; b.x = G.rand(40, 1560); b.life = G.rand(0.6, 1.4); }
      }
      if (sizzleCd > 0) sizzleCd -= dt;
      // летящие (выпрыгнувшие со сковороды) желе
      for (const p of G.players) {
        const f = p.data.fly;
        if (!f) continue;
        f.vy += 2600 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
        if (Math.random() < dt * 20 && f.vy < 400) puff(f.x, f.y + 30, 1, 0.6);
        G.place(p, f.x, f.y, { grounded: false, dt });
        if (f.y > 1200) { p.data.fly = null; p.data.gone = true; }
      }
    }

    return {
      start() {
        G.world({ walls: true, floorY: PAN_Y });
        tiles = [];
        // впятером и больше в каждом ярусе на печеньку больше
        const wide = G.players.length > 4;
        for (const T of TIERS) { T.n = wide ? 16 : 15; T.x0 = wide ? 32 : 80; }
        TIERS.forEach((T, ti) => { for (let i = 0; i < T.n; i++) tiles.push(makeTile(ti, i)); });
        if (G.fx) G.fx.surfaces = TIERS.map((T) => ({ x: T.x0, y: T.y, w: T.n * TW }));
        const n = G.players.length;
        const T0 = TIERS[0], left = T0.x0 + 40, span = T0.n * TW - 80;
        G.players.forEach((p, i) => {
          const x = left + (i + 0.5) * (span / n);
          // всемером и ввосьмером начинают через одного на верхнем и среднем ярусе
          const Ts = n > 6 ? TIERS[i % 2] : T0;
          G.spawn(p, x, Ts.y - 60 - (n > 6 ? 0 : (i % 2) * 30), { runSpeed: 540, jumpSpeed: 1120 });
        });
        for (let i = 0; i < 22; i++) bubbles.push({ x: G.rand(40, 1560), r: G.rand(5, 12), t: G.rand(0, 1), life: G.rand(0.6, 1.4) });
        G.status('Прыгай с печеньки на печеньку!');
      },

      idle(dt) {
        G.step(dt);
        updateFx(dt);
      },

      update(dt) {
        if (G.time > 3 && G.time < 3.1 && !heatAnnounced) G.status('');
        for (const p of G.players) p.inp.bPressed = false;   // «Толчка» в этой игре нет
        G.step(dt);

        // кто стоит на печеньке — та трескается
        for (const t of tiles) t.loaded = false;
        for (const p of G.players) {
          const b = p.body;
          if (p.out || !b || !b.grounded) continue;
          const feet = b.y + b.r;
          for (const t of tiles) {
            if (t.state !== 'ok') continue;
            if (Math.abs(t.y - feet) < 10 && t.x < b.x + b.r * 0.62 && t.x + TW > b.x - b.r * 0.62 && !t.loaded) load(t, dt);
          }
        }

        // жар: после HEAT_AT печеньки трескаются сами, всё чаще
        if (G.time > HEAT_AT) {
          if (!heatAnnounced) { heatAnnounced = true; G.status('Сковорода раскаляется!'); G.sfx('sizzle', { vol: 0.8, pitch: 0.7 }); G.shake(4); }
          if (G.time > HEAT_AT + 3 && G.statusText === 'Сковорода раскаляется!') G.status('');
          heatT = Math.min(1, (G.time - HEAT_AT) / 25);
          const rate = 0.6 + heatT * 2.6;                       // печенек в секунду
          if (Math.random() < dt * rate) {
            const ok = tiles.filter((t) => t.state === 'ok');
            if (ok.length) crack(G.pick(ok));
          }
        }

        for (const t of tiles) {
          if (t.state === 'crack') {
            t.t += dt;
            if (t.t >= CRACK_T) crumble(t);
          } else if (t.state === 'fall') {
            t.vy += 2600 * dt; t.fy += t.vy * dt; t.fx += t.vx * dt; t.rot += t.vr * dt; t.spread += dt * 60;
            if (t.fy > PAN_Y - 10) {
              t.state = 'gone';
              puff(t.fx + TW / 2, PAN_Y, 2, 0.8);
              G.burst('drops', t.fx + TW / 2, PAN_Y, { color: '#F2B33D', n: 5, power: 0.5 });
              sizzle(0.25);
            }
          }
        }

        // упал в сковороду
        for (const p of G.players) {
          if (!p.out && p.body && p.body.y > PAN_Y - 12) fry(p);
        }

        updateFx(dt);

        const alive = G.alive();
        if (G.players.length > 1 ? alive.length <= 1 : alive.length === 0) finishNow();
      },

      timeUp() { finishNow(); },

      // боты: идут на целую печеньку рядом, перепрыгивают дыры; сильные выбирают «устойчивые» места и не толпятся
      bot(p, dt) {
        const b = p.body;
        if (!b) return;
        const d = p.data, L = G.level;
        const feet = b.y + b.r;
        const myTier = tierOfFeet(feet);
        d.think = (d.think || 0) - dt;
        if (d.hold > 0) d.hold -= dt;

        if (d.think <= 0 || !d.target || d.target.state === 'fall' || d.target.state === 'gone') {
          d.think = 0.12 + (1 - L) * 0.4 + Math.random() * 0.12;
          d.err = (Math.random() - 0.5) * (1 - L) * 70;
          let best = null, bestC = 1e9;
          for (const t of tiles) {
            if (t.state !== 'ok') continue;
            const cx = t.x + TW / 2;
            const dy = t.y - feet;            // >0 — ниже меня
            if (dy < -190) continue;          // на два яруса вверх не допрыгнуть
            if (dy < -20 && (!b.grounded || L < 0.5)) continue;   // наверх лезут только сильные
            let c = Math.abs(cx - b.x) / 540 + t.dmg * (0.3 + 0.6 * L);
            if (dy > 20) c += 0.5 + (dy / 180) * 0.45;   // вниз — терять ярусы
            if (dy < -20) c += 0.55;
            // не толпиться
            for (const o of G.players) {
              if (o === p || o.out || !o.body) continue;
              if (Math.abs(o.body.x - cx) < 80 && Math.abs(o.body.y + o.body.r - t.y) < 30) c += 0.6 * L + 0.2;
            }
            // думать наперёд: рядом должны остаться целые печеньки
            if (L > 0.5) {
              let nb = 0;
              for (const u of tiles) if (u !== t && u.tier === t.tier && u.state === 'ok' && Math.abs(u.x - t.x) <= TW * 2.1) nb++;
              c += (4 - Math.min(4, nb)) * 0.18 * L;
            }
            c += Math.random() * (1 - L) * 1.2;
            if (c < bestC) { bestC = c; best = t; }
          }
          d.target = best;
        }

        const t = d.target;
        let want = false, drop = false, hop = false;
        p.inp.y = 0;
        if (!t) {
          // спасаться некуда — бегаем туда-сюда
          p.inp.x = Math.sin(G.time * 2 + (d.seed || (d.seed = Math.random() * 9))) * 0.8;
        } else {
          const tx = t.x + TW / 2 + d.err * 0.4;
          const dx = tx - b.x;
          const dir = Math.sign(dx) || 1;
          p.inp.x = Math.abs(dx) < 10 ? 0 : G.clamp(dx / 50, -1, 1) * (0.75 + 0.25 * L);
          if (b.grounded) {
            d.groundT = (d.groundT || 0) + dt;
            const above = t.y < feet - 20, below = t.y > feet + 20;
            if (above) {
              if (Math.abs(dx) < 150) want = true;
            } else if (!below && myTier >= 0) {
              // дыра впереди — прыгаем (слабые замечают поздно)
              const look = b.r * 0.5 + 18 + L * 40;
              if (Math.abs(dx) > 30 && !supportAt(myTier, b.x + dir * look)) want = Math.random() < 0.55 + L * 0.45;
            } else if (below && myTier >= 0 && Math.abs(dx) < 46 && supportAt(myTier, b.x)) {
              drop = true;              // прямо над целью — спрыгнуть сквозь печеньку
            }
            // не стоять: подпрыгивать с печеньки на печеньку (слабые зазеваются)
            if (!want && !drop && !below && d.groundT > 0.04 + (1 - L) * 0.4 + (d.lazy || 0)) {
              want = true; hop = true;
              d.lazy = Math.random() < (1 - L) * 0.5 ? G.rand(0.1, 0.5) : 0;
            }
          } else d.groundT = 0;
        }
        if ((want || drop) && !p.inp.a && b.grounded) {
          p.inp.a = true; d.hold = drop ? 0.1 : hop ? 0.05 : 0.42;
          if (drop) p.inp.y = 1;
        } else if (p.inp.a && d.hold <= 0) {
          p.inp.a = false;
        }
      },

      draw(ctx) {
        sprK = window.JELLY && JELLY.sprite ? JELLY.pixelScale(ctx) : 0;
        drawPan(ctx);
        // выпрыгнувшие со сковороды
        for (const p of G.players) {
          const f = p.data.fly;
          if (!f || !p.jelly) continue;
          ctx.save();
          ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.translate(-f.x, -f.y);
          G.drawJelly(ctx, p, { alpha: 1, name: false });
          ctx.restore();
        }
        for (const t of tiles) if (t.state === 'ok' || t.state === 'crack') drawCookie(ctx, t);
        for (const t of tiles) if (t.state === 'fall') drawFalling(ctx, t);
        G.drawJellies(ctx, { skipOut: true });
        drawSteam(ctx);
      },
    };

    function cookieShape(ctx, x, y, w, h) {
      G.draw.rr(ctx, x, y, w, h, 13);
    }

    function drawCookie(ctx, t) {
      let ox = 0, oy = 0, k = Math.min(0.75, t.dmg * 0.75);
      if (t.state === 'crack') {
        const c = Math.min(1, t.t / CRACK_T);
        k = 0.75 + c * 0.25;
        ox = Math.sin(G.time * 80 + t.seed) * 2.5 * (0.5 + c);
        oy = c * 4;
      } else if (t.loaded) ox = Math.sin(G.time * 90 + t.seed) * 1.2;
      const x = t.x + 3 + ox, y = t.y + oy, w = TW - 6;
      // сама печенька не меняется — рисуем один раз в картинку, живыми остаются только трещины
      const spr = sprK ? JELLY.sprite('cookie|' + t.tier + '|' + t.x + '|' + t.color, -2, -2, TW + 8, TH + 13, sprK, (c) => cookieBody(c, t, 0, 0, TW - 6)) : null;
      if (spr) ctx.drawImage(spr.c, x + spr.x, y + spr.y, spr.w, spr.h); else cookieBody(ctx, t, x, y, w);
      if (k > 0) {
        ctx.strokeStyle = G.INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
        const seg = 1 + Math.floor(k * 3.99);
        ctx.beginPath();
        for (const pts of t.cracks) {
          ctx.moveTo(x + pts[0].x, y + pts[0].y);
          for (let s = 1; s < Math.min(pts.length, seg + 1); s++) ctx.lineTo(x + pts[s].x, y + pts[s].y);
        }
        ctx.stroke();
      }
    }

    function cookieBody(ctx, t, x, y, w) {
      ctx.fillStyle = 'rgba(43,26,61,0.22)';
      cookieShape(ctx, x + 6, y + 7, w, TH); ctx.fill();
      cookieShape(ctx, x, y, w, TH);
      ctx.fillStyle = t.color; ctx.fill();
      // поджаристый низ
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#C98B55'; ctx.fillRect(x, y + TH - 9, w, 9);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + 10, y + 5, w - 30, 4);
      ctx.restore();
      cookieShape(ctx, x, y, w, TH);
      ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
      for (const c of t.chips) {
        ctx.beginPath(); ctx.arc(x + c.dx, y + c.dy, c.r, 0, Math.PI * 2);
        ctx.fillStyle = '#5B3A29'; ctx.fill();
      }
    }

    function drawFalling(ctx, t) {
      const w = (TW - 6) / 2;
      for (let s = -1; s <= 1; s += 2) {
        const cx = t.fx + TW / 2 + s * (w / 2 + t.spread * 0.4), cy = t.fy + TH / 2;
        ctx.save();
        ctx.translate(cx, cy); ctx.rotate(t.rot * s * 0.8 + s * t.spread * 0.01);
        G.draw.rr(ctx, -w / 2, -TH / 2, w, TH, 10);
        ctx.fillStyle = t.color; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
        ctx.beginPath(); ctx.arc(-s * 6, 2, 4, 0, Math.PI * 2); ctx.fillStyle = '#5B3A29'; ctx.fill();
        ctx.restore();
      }
    }

    function drawPan(ctx) {
      const top = PAN_Y - 34;
      const hot = heatT;
      // ручка уходит за правый край
      ctx.fillStyle = 'rgba(43,26,61,0.25)';
      G.draw.rr(ctx, -50, top + 10, 1730, 400, 46); ctx.fill();
      // корпус
      G.draw.rr(ctx, -60, top, 1720, 400, 46);
      ctx.fillStyle = '#3D3547'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
      // кромка
      ctx.strokeStyle = '#6A5F78'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-30, top + 10); ctx.lineTo(1630, top + 10); ctx.stroke();
      // масло
      const oil = hot > 0.5 ? '#F08A2E' : hot > 0.15 ? '#F29E35' : '#F2B33D';
      ctx.beginPath();
      ctx.moveTo(-20, PAN_Y + 4);
      for (let x = -20; x <= 1620; x += 32) ctx.lineTo(x, PAN_Y + Math.sin(x * 0.018 + G.time * (2 + hot * 4)) * (3 + hot * 3));
      ctx.lineTo(1620, PAN_Y + 120); ctx.lineTo(-20, PAN_Y + 120); ctx.closePath();
      ctx.fillStyle = oil; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
      // блики на масле
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const x = 120 + i * 270 + Math.sin(G.time * 0.7 + i) * 30;
        ctx.moveTo(x, PAN_Y + 22); ctx.lineTo(x + 50, PAN_Y + 22);
      }
      ctx.stroke();
      // пузырьки-шкварки
      ctx.beginPath();
      for (const b of bubbles) {
        const k = Math.sin(Math.min(1, b.t / b.life) * Math.PI);
        if (k <= 0.05) continue;
        ctx.moveTo(b.x + b.r * k, PAN_Y + 6 - k * 6); ctx.arc(b.x, PAN_Y + 6 - k * 6, b.r * k, 0, Math.PI * 2);
      }
      ctx.fillStyle = '#FFF3C4'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = G.INK; ctx.stroke();
      // марево над сковородой
      ctx.strokeStyle = hot > 0.3 ? 'rgba(215,38,61,0.4)' : 'rgba(43,26,61,0.18)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 9; i++) {
        const x0 = 90 + i * 180 + Math.sin(i * 3.1) * 40;
        const ph = (G.time * (0.6 + hot) + i * 0.37) % 1;
        const y0 = PAN_Y - 20 - ph * 70;
        ctx.globalAlpha = Math.sin(ph * Math.PI);
        ctx.beginPath();
        for (let s = 0; s <= 6; s++) {
          const yy = y0 - s * 9, xx = x0 + Math.sin(s * 1.3 + G.time * 5 + i) * 6;
          if (s === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawSteam(ctx) {
      for (const s of steam) {
        const a = 1 - s.t / s.life;
        ctx.globalAlpha = Math.max(0, a) * 0.9;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = G.INK; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  },
});
