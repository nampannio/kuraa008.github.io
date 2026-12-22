/* Мини-игра «Венчик»: по разделочной доске проносится огромный венчик миксера.
   Низко (катится по доске) — прыгай. Высоко (над головами) — замри, не прыгай. Задел — улетел. */
ZH.registerGame({
  id: 'whisk',
  name: 'Венчик',
  goal: 'Венчик катится низко — прыгай! Летит высоко — замри и не прыгай! Каждый пережитый проход — очко.',
  controls: 'Одна кнопка — «Прыжок». Смотри на цвет подсказки: красная — прыгать, синяя — стоять',
  pad: { layout: 'tap', a: 'Прыжок' },
  time: 60,
  elimination: true,
  lastStanding: false,        // кто вылетел одним проходом — делят место
  showScores: true,

  create(G) {
    const BOARD_Y = 700, BOARD_X0 = 120, BOARD_X1 = 1480;
    const LEN = 320, BALLOON = 230, R = 68;
    const LOW = { top: BOARD_Y - 140, bot: BOARD_Y - 4, color: '#D7263D', sign: 'Прыгай!' };
    const HIGH = { top: BOARD_Y - 258, bot: BOARD_Y - 118, color: '#4D6BFE', sign: 'Замри!' };

    let whisks = [];
    let waveN = 0;
    let gap = 1.2;
    let wid = 0;
    let wave = 0;           // номер «волны выбывания» для ничьих
    let flyers = [];
    let done = false;

    const band = (w) => (w.type === 'low' ? LOW : HIGH);
    const warnTime = () => Math.max(0.55, 1.9 - G.time * 0.03);
    const speedNow = () => 830 + G.time * 9;

    function makeWhisk(type, dir, delay) {
      return { id: ++wid, type, dir, t: -(delay || 0), state: 'wait', warnT: waveN <= 1 ? 2.4 : (waveN === 2 ? 2.1 : warnTime()), speed: speedNow(), x: 0, spin: Math.random() * 6, dustT: 0 };
    }

    function nextWave() {
      waveN++;
      const dir = Math.random() < 0.5 ? 1 : -1;
      if (waveN === 1) return [makeWhisk('low', 1)];
      if (waveN === 2) return [makeWhisk('high', -1)];
      if (waveN === 3) return [makeWhisk('low', -1)];
      const r = Math.random();
      if (G.time < 20 || r < 0.42) return [makeWhisk(Math.random() < 0.6 ? 'low' : 'high', dir)];
      if (r < 0.64) return [makeWhisk('low', dir), makeWhisk('high', dir, 1.05)];
      if (r < 0.82) return [makeWhisk('high', dir), makeWhisk('low', dir, 0.95)];
      // два низких подряд — прыжок, прыжок (с двух сторон сразу нельзя: бывает неперепрыгиваемо)
      return [makeWhisk('low', dir), makeWhisk('low', dir, 1.15)];
    }

    function startX(w) { return w.dir > 0 ? -40 : 1640; }             // нос венчика за краем
    function peekX(w) { return w.dir > 0 ? 190 : 1410; }               // выглядывает из-за края

    function hitRect(w) {
      const x0 = Math.min(w.x, w.x - w.dir * LEN), x1 = Math.max(w.x, w.x - w.dir * LEN);
      const B = band(w);
      return { x0, x1, y0: B.top, y1: B.bot };
    }
    function circleHits(b, r, q) {
      const cx = G.clamp(b.x, q.x0, q.x1), cy = G.clamp(b.y, q.y0, q.y1);
      const dx = b.x - cx, dy = b.y - cy;
      return dx * dx + dy * dy < r * r;
    }

    function fling(p, w) {
      const b = p.body;
      const x = b.x, y = b.y;
      G.burst('drops', x, y, { color: p.color, n: 22, power: 1 });
      G.burst('drops', x, y, { color: '#FFF8E7', n: 8, power: 0.8 });
      G.burst('stars', x, y, { n: 6, power: 1, angle: w.dir > 0 ? 0 : Math.PI });
      G.sfx('splat', { vol: 0.7 });
      G.sfx('whoosh', { vol: 0.6, pitch: 1.3 });
      G.shake(9);
      G.buzz(p, 320);
      G.popup(G.pick(['Взбит!', 'Улетел!', 'Ой-ой!']), x, y - 110, G.CLOTH);
      if (p.jelly) p.jelly.poke(w.dir, -0.3, 1);
      p.data.wave = wave;
      G.eliminate(p, { fx: false });
      flyers.push({ p, x, y, vx: w.dir * G.rand(1500, 1900), vy: w.type === 'low' ? -G.rand(1300, 1500) : -G.rand(600, 800), rot: 0, vr: w.dir * G.rand(8, 13), t: 0 });
    }

    function finishNow() {
      if (done) return;
      done = true;
      // по очкам (пережитые проходы), при равенстве — живые выше, вылетевшие одним проходом делят место
      const key = (p) => p.score * 1000 + (p.out ? (p.data.wave || 0) : 999);
      const sorted = G.players.slice().sort((a, b) => key(b) - key(a));
      const order = [];
      for (const p of sorted) {
        const last = order[order.length - 1];
        if (last && key(last[0]) === key(p)) last.push(p); else order.push([p]);
      }
      for (const p of G.alive()) if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
      if (G.alive().length) G.sfx('win', { vol: 0.7 });
      G.finish(order);
    }

    function updateWhisks(dt, playing) {
      for (const w of whisks) {
        w.t += dt;
        w.spin += dt * (w.state === 'sweep' ? 26 : 12);
        if (w.state === 'wait' && w.t >= 0) {
          w.state = 'warn'; w.t = 0; w.x = startX(w);
          G.sfx('whistle', { vol: 0.6, pitch: w.type === 'low' ? 0.8 : 1.35 });
          G.sfx('wobble', { vol: 0.3, pitch: w.type === 'low' ? 0.7 : 1.2 });
        }
        if (w.state === 'warn') {
          const k = Math.min(1, w.t / 0.25);
          w.x = startX(w) + (peekX(w) - startX(w)) * k;
          if (w.t >= w.warnT) { w.state = 'sweep'; w.t = 0; G.sfx('whoosh', { vol: 0.55, pitch: w.type === 'low' ? 0.7 : 1.1 }); }
        } else if (w.state === 'sweep') {
          w.x += w.dir * w.speed * dt;
          // мука и крем из-под низкого венчика
          if (w.type === 'low' && w.x > BOARD_X0 && w.x < BOARD_X1) {
            w.dustT -= dt;
            if (w.dustT <= 0) {
              w.dustT = 0.05;
              G.burst('dust', w.x - w.dir * 60, BOARD_Y, { n: 2, power: 0.6, dir: -w.dir });
              if (Math.random() < 0.3) G.burst('drops', w.x - w.dir * 80, BOARD_Y - 30, { color: '#FFF8E7', n: 2, power: 0.5 });
            }
          }
          const tail = w.x - w.dir * LEN;
          if ((w.dir > 0 && tail > 1700) || (w.dir < 0 && tail < -100)) w.state = 'done';
          if (!playing) continue;
          const q = hitRect(w);
          const hit = [];
          for (const p of G.players) {
            const b = p.body;
            if (p.out || !b) continue;
            if (circleHits(b, b.r * 0.78, q)) hit.push(p);
            else if (p.data['pass' + w.id] !== true) {
              // венчик прошёл мимо игрока целиком — очко
              const passed = w.dir > 0 ? tail > b.x + b.r : tail < b.x - b.r;
              if (passed) {
                p.data['pass' + w.id] = true;
                G.addScore(p, 1, b.x, b.y - 100);
                G.sfx('coin', { vol: 0.25, pitch: 1 + Math.min(0.6, p.score * 0.03) });
              }
            }
          }
          if (hit.length) { wave++; for (const p of hit) fling(p, w); }
        }
      }
      whisks = whisks.filter((w) => w.state !== 'done');
    }

    function updateFlyers(dt) {
      for (const f of flyers) {
        f.t += dt;
        f.vy += 2200 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
        if (f.t < 0.5 && Math.random() < dt * 30) G.burst('drops', f.x, f.y, { color: f.p.color, n: 1, power: 0.4 });
        G.place(f.p, f.x, f.y, { grounded: false, dt });
      }
      flyers = flyers.filter((f) => f.y < 1300 && f.x > -400 && f.x < 2000);
    }

    return {
      start() {
        G.world({ walls: true, floorY: BOARD_Y });
        G.w.addSolid({ x: BOARD_X0, y: BOARD_Y, w: BOARD_X1 - BOARD_X0, h: 70, kind: 'solid', tag: 'board' });
        if (G.fx) G.fx.surfaces = [{ x: BOARD_X0, y: BOARD_Y, w: BOARD_X1 - BOARD_X0 }];
        const n = G.players.length;
        const sp = Math.min(165, (n > 6 ? 1300 : 1150) / Math.max(1, n));
        G.players.forEach((p, i) => {
          const x = 800 + (i - (n - 1) / 2) * sp;
          G.spawn(p, x, BOARD_Y - 120 - (i % 2) * 30, { runSpeed: 0, accel: 0, airAccel: 0, jumpSpeed: 1250, jumpCut: 1.8 });
          p.data.homeX = x;
          p.data.nerve = G.rand(0.4, 1.6);     // выдержка бота: у всех разная
        });
        gap = 1.8;
      },

      idle(dt) {
        G.step(dt);
        updateWhisks(dt, false);
        updateFlyers(dt);
      },

      update(dt) {
        for (const p of G.players) p.inp.bPressed = false;   // «Толчка» в этой игре нет (клавиатура/старый пульт)
        G.step(dt);
        // никто не уезжает со своего места
        for (const p of G.players) {
          const b = p.body;
          if (!b || p.out) continue;
          if (b.grounded && Math.abs(b.x - p.data.homeX) > 2) b.vx = (p.data.homeX - b.x) * 4;
          if (p.jelly) {
            const w = whisks.find((q) => q.state === 'warn' || q.state === 'sweep');
            p.jelly.lookAt(w ? w.x : null, w ? (band(w).top + band(w).bot) / 2 : null);
          }
        }

        if (!whisks.length) {
          gap -= dt;
          if (gap <= 0) {
            whisks = nextWave();
            gap = Math.max(0.4, 1.5 - G.time * 0.016);
            const types = whisks.map((w) => w.type);
            if (whisks.length === 1) G.status(types[0] === 'low' ? 'Низко — прыгай!' : 'Высоко — замри!');
            else if (types[0] === types[1]) G.status('Два низких — прыг, прыг!');
            else G.status(types[0] === 'low' ? 'Прыгай, потом замри!' : 'Замри, потом прыгай!');
          }
        }
        updateWhisks(dt, true);
        if (!whisks.length) G.status('');
        updateFlyers(dt);

        const alive = G.alive();
        if (G.players.length > 1 ? alive.length <= 1 : alive.length === 0) finishNow();
      },

      timeUp() { finishNow(); },

      // боты: на каждый венчик заранее решают, когда прыгать; слабые ошибаются во времени и путают высокий с низким
      bot(p, dt) {
        const b = p.body;
        if (!b) return;
        const d = p.data, L = G.level;
        if (d.hold > 0) { d.hold -= dt; if (d.hold <= 0) p.inp.a = false; return; }
        p.inp.a = false;
        d.plans = d.plans || {};
        for (const w of whisks) {
          if (w.state !== 'warn' && w.state !== 'sweep') continue;
          if (d.plans[w.id]) continue;
          // когда нос венчика доберётся до меня
          const edge = b.x - w.dir * b.r * 0.78;
          const fromX = w.state === 'warn' ? peekX(w) : w.x;
          const dist = (edge - fromX) * w.dir;
          const tA = (w.state === 'warn' ? Math.max(0, w.warnT - w.t) : 0) + dist / w.speed;
          const plan = { at: Infinity };
          // к концу раунда боты устают (каждый по-своему), иначе сильные доживают все вместе и делят первое место
          const f = G.clamp((G.time - 16) / 44, 0, 1), tired = f * f * (0.05 + L * 0.34) * (d.nerve || 1);
          if (w.type === 'low') {
            const miss = Math.random() < 0.015 + (1 - L) * 0.16 + tired;
            const noise = (Math.random() * 2 - 1) * (0.06 + (1 - L) * 0.14);
            let at = G.time + tA - 0.24 + noise;
            // один прыжок на два близких венчика
            for (const k in d.plans) if (Math.abs(d.plans[k].at - at) < 0.3) { at = Infinity; break; }
            if (!miss) plan.at = at;
          } else if (Math.random() < (1 - L) * 0.2 + tired * 0.4) {
            plan.at = G.time + tA - G.rand(0.1, 0.4);   // с перепугу прыгнул под высокий
          }
          d.plans[w.id] = plan;
        }
        if (!b.grounded) return;
        for (const k in d.plans) {
          const pl = d.plans[k];
          if (!pl.done && G.time >= pl.at) {
            pl.done = true;
            if (G.time - pl.at < 0.25) { p.inp.a = true; d.hold = 0.5; return; }
          }
        }
        // от скуки подпрыгивают, когда венчиков нет
        if (!whisks.length && gap > 0.6 && Math.random() < dt * 0.25) { p.inp.a = true; d.hold = 0.2; }
      },

      draw(ctx) {
        G.draw.table(ctx, 770);
        const k = window.JELLY && JELLY.sprite ? JELLY.pixelScale(ctx) : 0;
        const board = k ? JELLY.sprite('whisk-board', BOARD_X0 - 6, BOARD_Y - 6, BOARD_X1 - BOARD_X0 + 22, 92, k, drawBoard) : null;
        if (board) JELLY.stamp(ctx, board); else drawBoard(ctx);
        // подсказки и тени
        for (const w of whisks) if (w.state === 'warn' || w.state === 'sweep') drawGuide(ctx, w);
        for (const w of whisks) if (w.state !== 'wait') drawWhisk(ctx, w);
        G.drawJellies(ctx, { skipOut: true });
        for (const f of flyers) {
          ctx.save();
          ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.translate(-f.x, -f.y);
          G.drawJelly(ctx, f.p, { alpha: 1, name: false });
          ctx.restore();
        }
        for (const w of whisks) if (w.state === 'warn') drawSign(ctx, w);
      },
    };

    /* ---------------- рисование ---------------- */
    function drawBoard(ctx) {
      const x = BOARD_X0, y = BOARD_Y, w = BOARD_X1 - BOARD_X0, h = 70;
      ctx.fillStyle = 'rgba(43,26,61,0.25)';
      G.draw.rr(ctx, x + 10, y + 10, w, h, 22); ctx.fill();
      G.draw.rr(ctx, x, y, w, h, 22);
      ctx.fillStyle = '#E2B07A'; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#C98B55'; ctx.fillRect(x, y + 22, w, h);
      ctx.strokeStyle = 'rgba(43,26,61,0.2)'; ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const gx = x + 60 + i * 190;
        ctx.beginPath(); ctx.moveTo(gx, y + 34 + (i % 2) * 8); ctx.bezierCurveTo(gx + 50, y + 28, gx + 100, y + 48, gx + 160, y + 38); ctx.stroke();
      }
      ctx.restore();
      G.draw.rr(ctx, x, y, w, h, 22);
      ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 10, y + 22); ctx.lineTo(x + w - 10, y + 22); ctx.lineWidth = 3; ctx.stroke();
      // дырочка для гвоздика
      ctx.beginPath(); ctx.arc(x + w - 40, y + 46, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF8E7'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
    }

    function drawGuide(ctx, w) {
      const B = band(w);
      const cy = (B.top + B.bot) / 2;
      // пунктир по высоте прохода: красный — прыгать, синий — стоять
      const blink = w.state === 'warn' ? (Math.sin(w.t * 22) > -0.2 ? 1 : 0.35) : 0.35;
      ctx.globalAlpha = blink;
      ctx.setLineDash([26, 18]); ctx.lineDashOffset = -G.time * 120 * w.dir;
      ctx.strokeStyle = B.color; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(BOARD_X0, cy); ctx.lineTo(BOARD_X1, cy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      // тень венчика на доске
      if (w.state === 'sweep') {
        const sx = w.x - w.dir * BALLOON * 0.5;
        if (sx > BOARD_X0 - 100 && sx < BOARD_X1 + 100) {
          ctx.fillStyle = 'rgba(43,26,61,0.25)';
          ctx.beginPath(); ctx.ellipse(sx, BOARD_Y + 4, BALLOON * 0.6, w.type === 'low' ? 10 : 7, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    function drawSign(ctx, w) {
      const B = band(w);
      const x = w.dir > 0 ? 150 : 1450;
      const y = w.type === 'low' ? B.top - 120 : B.top - 70;
      const k = Math.min(1, w.t / 0.2);
      ctx.save();
      ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(w.dir * -0.05);
      G.draw.panel(ctx, -105, -38, 210, 76, { r: 14, fill: B.color, lw: 4 });
      G.draw.text(ctx, B.sign, 0, 2, { size: 36, color: '#FFFFFF' });
      // полоска-таймер: сколько осталось до проноса
      const left = Math.max(0, 1 - w.t / w.warnT);
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(-90, 26, 180 * left, 6);
      ctx.restore();
    }

    function drawWhisk(ctx, w) {
      const B = band(w);
      let cx = w.x, cy = (B.top + B.bot) / 2;
      if (w.state === 'warn') { cx += Math.sin(w.t * 60) * 5; cy += Math.cos(w.t * 47) * 4; }
      const d = w.dir;
      const collar = cx - d * BALLOON;
      const back = cx - d * LEN;
      // полосы скорости
      if (w.state === 'sweep') {
        ctx.strokeStyle = 'rgba(43,26,61,0.3)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          const yy = cy + i * 34;
          ctx.beginPath(); ctx.moveTo(back - d * 30, yy); ctx.lineTo(back - d * (130 + Math.abs(i) * -40), yy); ctx.stroke();
        }
      }
      // ручка
      const hx = Math.min(back, collar - d * 14), hw = Math.abs(collar - d * 14 - back);
      G.draw.rr(ctx, hx, cy - 19, hw, 38, 16);
      ctx.fillStyle = '#FF7F32'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; G.draw.rr(ctx, hx + 10, cy - 12, Math.max(0, hw - 20), 6, 3); ctx.fill();
      // хомутик
      G.draw.rr(ctx, Math.min(collar, collar - d * 22), cy - 24, 22, 48, 6);
      ctx.fillStyle = '#D9DCE6'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
      // проволочки: петли крутятся вокруг оси
      const N = 6;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < N; i++) {
          const ph = w.spin + (i / N) * Math.PI;
          const s = Math.cos(ph);
          const front = Math.sin(ph) > 0;
          if ((pass === 0) === front) continue;      // сначала задние, потом передние
          const h = R * s;
          ctx.beginPath();
          ctx.moveTo(collar, cy);
          ctx.bezierCurveTo(collar + d * 50, cy - h * 0.9, cx - d * 6, cy - h * 1.25, cx, cy);
          ctx.bezierCurveTo(cx - d * 6, cy + h * 1.25, collar + d * 50, cy + h * 0.9, collar, cy);
          ctx.lineCap = 'round';
          ctx.strokeStyle = G.INK; ctx.lineWidth = front ? 8 : 6; ctx.stroke();
          ctx.strokeStyle = front ? '#EEF0F5' : '#B9BECB'; ctx.lineWidth = front ? 3.5 : 2.5; ctx.stroke();
        }
      }
      // крем на проволоке
      ctx.fillStyle = '#FFF8E7'; ctx.strokeStyle = G.INK; ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        const t = (i + 1) / 4;
        const ex = collar + (cx - collar) * t, ey = cy + Math.sin(w.spin + i * 2) * R * 0.8 * Math.sin(t * Math.PI);
        ctx.beginPath(); ctx.arc(ex, ey, 7 - i, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
  },
});
