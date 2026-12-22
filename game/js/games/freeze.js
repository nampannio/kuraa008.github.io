/* Мини-игра «Холодильник смотрит»: беги к холодильнику, пока дверца закрыта, и замри, когда она открывается.
   Держишь A — бежишь. Дверца дрожит — сейчас откроется (или обманет). Кто двигался при открытой дверце — отлетает назад. */
ZH.registerGame({
  id: 'freeze',
  name: 'Холодильник смотрит',
  goal: 'Беги к холодильнику, пока дверца закрыта. Дверца дрожит — отпусти кнопку: свет внутри включится, и холодильник увидит каждого, кто бежит!',
  controls: 'Держи большую кнопку — бежишь, отпустил — замер',
  pad: { layout: 'tap', a: 'Бежать' },
  time: 60,

  create(G) {
    const X0 = 130;           // старт
    const FIN = 1240;         // у холодильника
    const RUN = 145;          // скорость бега, пикселей в секунду
    const GRACE = 0.24;       // сколько после открытия можно ещё не успеть замереть
    const FR_X = 1330, FR_W = 250, FR_TOP = 120, FR_BOT = 836;   // холодильник
    const DOOR_TOP = 372, DOOR_BOT = 830;
    const FLOOR_Y0 = 290, FLOOR_Y1 = 840;   // пол
    const EYE = { x: 1455, y: 248 };

    let n = 1, laneH = 90, top0 = 300, r = 36;
    let order = [];
    let st = 'closed', stT = 0, stDur = 2.2, stId = 0, fake = false, cycles = 0;
    let open = 0;             // 0..1 — угол дверцы
    let eyeOpen = 0.05, eyeTarget = 0.05;
    let look = { x: 800, y: 500 };
    let beam = null;          // {p, t} — взгляд на пойманного
    let cutAt = 0, endAt = 0;
    let shakeT = 0;

    const footY = (i) => top0 + i * laneH + laneH * 0.88;

    function layout() {
      n = Math.max(1, G.players.length);
      const avail = 540;
      laneH = Math.min(104, avail / n);
      top0 = 296 + (avail - laneH * n) / 2;
      r = Math.max(24, Math.min(42, Math.floor(laneH * 0.46)));
    }

    function setState(s, dur) {
      st = s; stT = 0; stDur = dur; stId++;
      if (s === 'closed') { eyeTarget = 0.05; G.status('Беги! Держи кнопку'); }
      else if (s === 'warn') {
        eyeTarget = 0.3; G.status('Дверца дрожит!');
        G.sfx('wobble', { vol: 0.7, pitch: 1.1 });
        G.sfx('tick', { vol: 0.6, pitch: 0.9 });
      } else if (s === 'fake') {
        eyeTarget = 0.55;
        G.sfx('clunk', { vol: 0.4, pitch: 1.2 });
        G.sfx('bump', { vol: 0.25, pitch: 1.4 });
      } else if (s === 'open') {
        eyeTarget = 1; G.status('Замри!');
        G.sfx('whoosh', { vol: 0.6, pitch: 0.7 });
        G.sfx('clunk', { vol: 0.7, pitch: 0.8 });
        G.sfx('ding', { vol: 0.4, pitch: 0.8 });
        G.shake(5);
        for (const p of G.players) if (!p.bot) G.buzz(p, 120);
      } else if (s === 'closing') {
        eyeTarget = 0.3;
        G.sfx('clunk', { vol: 0.5, pitch: 1 });
      }
    }

    function nextClosed() {
      const base = Math.max(1.0, 2.6 - G.time * 0.012);
      setState('closed', G.rand(base * 0.6, base + 1.1));
    }

    function buildOrder() {
      const rest = G.players.filter((p) => p.data.fin == null).sort((a, b) => b.data.x - a.data.x);
      return order.concat(rest);
    }

    function placeP(p, dt) {
      const d = p.data;
      let x = X0 + d.x, y = footY(d.lane) - r, grounded = true;
      if (d.fly) {
        const k = Math.min(1, d.fly.t / d.fly.dur);
        y -= Math.sin(k * Math.PI) * 150;
        grounded = false;
      } else if (d.fin != null) {
        // победитель подпрыгивает у холодильника
        const hop = Math.max(0, Math.sin((G.time - d.fin) * 6 + d.lane)) * 8;
        y -= hop; grounded = hop < 1;
      }
      G.place(p, x, y, { r, grounded, facing: d.fly ? -1 : 1, dt });
    }

    function caught(p) {
      const d = p.data;
      const x = X0 + d.x, y = footY(d.lane);
      d.caughtN++;
      beam = { p, t: 0.55 };
      G.burst('stars', x, y - r, { n: 8, power: 0.9 });
      G.sfx('whoosh', { vol: 0.6, pitch: 1.2 });
      G.sfx('sizzle', { vol: 0.3 });
      G.buzz(p, 300);
      G.popup('Попался!', x, y - r * 2.7, '#D7263D');
      d.v = 0; d.asleep = false;
      const back = Math.min(d.x, Math.max(190, d.x * 0.45));
      if (back < 40) { d.dizzy = 0.6; if (p.jelly) { p.jelly.poke(1, 0, 0.9); p.jelly.squash(0.8); } return; }
      d.fly = { t: 0, dur: 0.75, from: d.x, to: d.x - back };
    }

    function runStep(p, dt) {
      const d = p.data;
      if (d.fin != null) {
        d.x += (FIN + 30 - d.x) * Math.min(1, dt * 5);
        return;
      }
      if (d.fly) {
        d.fly.t += dt;
        const k = Math.min(1, d.fly.t / d.fly.dur);
        const e = 1 - Math.pow(1 - k, 2);
        d.x = d.fly.from + (d.fly.to - d.fly.from) * e;
        if (k >= 1) {
          d.fly = null; d.dizzy = 0.7;
          const y = footY(d.lane);
          G.burst('drops', X0 + d.x, y - 6, { color: p.color, n: 12, power: 1 });
          G.burst('dust', X0 + d.x, y, { n: 8, power: 0.9, dir: 0 });
          G.sfx('splat', { vol: 0.55, pitch: 0.9 });
          if (p.jelly) p.jelly.squash(1);
        }
        return;
      }
      if (d.dizzy > 0) { d.dizzy -= dt; d.v = 0; return; }
      const want = p.inp.a && !p.out;
      const target = want ? RUN : 0;
      d.v += (target - d.v) * Math.min(1, dt * (want ? 9 : 28));
      if (d.v < 2) d.v = 0;
      // увидел ли холодильник
      if (st === 'open' && stT > GRACE && (want || d.v > 35)) { caught(p); return; }
      d.x += d.v * dt;
      d.dust -= dt;
      if (d.v > 80 && d.dust <= 0) {
        d.dust = 0.2;
        G.burst('dust', X0 + d.x - r * 0.6, footY(d.lane), { n: 2, power: 0.4, dir: -1, scale: r / 48 });
      }
      if (d.x >= FIN - X0) {
        d.fin = G.time; d.x = FIN - X0;
        order.push(p);
        const pl = order.length;
        const y = footY(d.lane);
        G.burst('confetti', X0 + d.x, y - 60, { n: 20, power: 1 });
        G.sfx(pl === 1 ? 'fanfare' : 'ding', { vol: 0.55, pitch: pl === 1 ? 1.2 : 1 });
        G.buzz(p, 200);
        if (p.jelly) p.jelly.celebrate();
        G.popup(pl + '-е место', X0 + d.x - 20, y - r * 2.7, pl === 1 ? '#1E9E8F' : '#2B1A3D');
        if (pl === 1) { cutAt = G.time + 18; G.shake(4); }
        if (pl === n && !endAt) endAt = G.time + 1.6;
      }
    }

    const game = {
      start() {
        layout();
        order = []; cutAt = 0; endAt = 0; beam = null; cycles = 0; open = 0; shakeT = 0;
        G.players.forEach((p, i) => {
          p.data = { lane: i, x: 0, v: 0, fin: null, fly: null, dizzy: 0, dust: 0, caughtN: 0, seenId: -1, rt: 0.3, asleep: false, stT: 0 };
          placeP(p, 1 / 60);
        });
        st = 'closed'; stT = 0; stDur = 2.4; stId = 1; eyeOpen = 0.05; eyeTarget = 0.05;
        G.status('Держи кнопку — беги к холодильнику!');
      },

      idle(dt) {
        // анимация двери и желе на заставке/итогах
        open += (0 - open) * Math.min(1, dt * 6);
        eyeOpen += (eyeTarget - eyeOpen) * Math.min(1, dt * 10);
        for (const p of G.players) if (p.data.lane != null) { if (p.data.fin != null) runStep(p, dt); placeP(p, dt); }
      },

      update(dt) {
        stT += dt;
        shakeT += dt;
        // автомат холодильника
        if (st === 'closed' && stT >= stDur) {
          cycles++;
          fake = cycles > 1 && Math.random() < 0.3;
          const warn = Math.max(0.5, 0.78 - G.time * 0.005) + G.rand(-0.05, 0.1);
          setState('warn', fake ? warn * 0.9 : warn);
        } else if (st === 'warn' && stT >= stDur) {
          if (fake) setState('fake', 0.7); else setState('open', G.rand(1.1, 2.1));
        } else if (st === 'fake' && stT >= stDur) {
          setState('closing', 0.2);
        } else if (st === 'open' && stT >= stDur) {
          setState('closing', 0.35);
        } else if (st === 'closing' && stT >= stDur) {
          nextClosed();
        }
        // дверца
        let to = 0;
        if (st === 'open') to = 1;
        else if (st === 'fake') to = Math.sin(Math.min(1, stT / stDur) * Math.PI) * 0.22;
        else if (st === 'warn') to = 0.03 * Math.sin(stT * 55);
        open += (to - open) * Math.min(1, dt * (st === 'open' ? 18 : 14));
        if (st === 'warn' && Math.floor(stT * 6) !== Math.floor((stT - dt) * 6)) G.sfx('tick', { vol: 0.35, pitch: 1 + stT * 0.5 });
        eyeOpen += (eyeTarget + (st === 'warn' ? 0.12 * Math.sin(stT * 30) : 0) - eyeOpen) * Math.min(1, dt * 14);

        for (const p of G.players) {
          runStep(p, dt);
          placeP(p, dt);
          if (p.data.dizzy > 0 || p.data.fly) { /* оглушён */ }
        }
        if (beam) { beam.t -= dt; if (beam.t <= 0) beam = null; }

        // взгляд: на пойманного, иначе на самого близкого к холодильнику бегущего
        let tgt = null;
        if (beam) tgt = beam.p;
        else {
          let best = -1;
          for (const p of G.players) if (p.data.fin == null && !p.data.fly && p.data.v > 5 && p.data.x > best) { best = p.data.x; tgt = p; }
          if (!tgt) for (const p of G.players) if (p.data.fin == null && p.data.x > best) { best = p.data.x; tgt = p; }
        }
        if (tgt) {
          const lx = X0 + tgt.data.x, ly = footY(tgt.data.lane) - r;
          look.x += (lx - look.x) * Math.min(1, dt * 10); look.y += (ly - look.y) * Math.min(1, dt * 10);
        }

        if (endAt && G.time >= endAt) { endAt = 0; cutAt = 0; G.finish(buildOrder()); return; }
        if (cutAt && G.time >= cutAt) { cutAt = 0; G.finish(buildOrder()); }
      },

      timeUp() { G.finish(buildOrder()); },

      // боты: замечают дрожь дверцы с реакцией от G.level, иногда дремлют
      bot(p, dt) {
        const d = p.data;
        if (d.fin != null) { p.inp.a = false; return; }
        if (d.seenId !== stId) {
          d.seenId = stId; d.stT = 0;
          if (st === 'warn') {
            d.rt = Math.max(0.1, 0.52 - 0.3 * G.level + G.rand(-0.06, 0.16));
            d.asleep = Math.random() < 0.26 + (1 - G.level) * 0.7;   // зазевался: на сильном ~каждый 5-й цикл, на слабом чаще половины
          } else if (st === 'closed') {
            d.resume = G.rand(0.05, 0.22) + (1 - G.level) * G.rand(0, 0.45);
          }
        }
        d.stT += dt;
        if (st === 'closed') { if (d.stT >= (d.resume || 0)) p.inp.a = true; }
        else if (st === 'warn') { if (!d.asleep && d.stT >= d.rt) p.inp.a = false; }
        else if (st === 'open') { if (!d.asleep && d.stT >= 0.03) p.inp.a = false; }
        else if (st === 'fake' || st === 'closing') {
          if (!d.asleep && p.inp.a && d.stT >= 0.05) p.inp.a = false;
        }
      },

      draw(ctx) {
        const D = G.draw;
        const t = G.time;
        // пол, дорожки, старт и коврик не меняются — одна картинка
        const k = window.JELLY && JELLY.sprite ? JELLY.pixelScale(ctx) : 0;
        const floor = k ? JELLY.sprite('freeze-floor|' + n + '|' + laneH + '|' + top0, 14, 282, 1414, 566, Math.min(k, 2), game._floor) : null;
        if (floor) JELLY.stamp(ctx, floor); else game._floor(ctx);

        // свет из открытой дверцы
        if (open > 0.5) {
          ctx.fillStyle = 'rgba(255,233,168,0.38)';
          ctx.beginPath(); ctx.moveTo(FR_X + 4, DOOR_TOP + 10); ctx.lineTo(FR_X + 4, DOOR_BOT - 10);
          ctx.lineTo(FIN - 150, FLOOR_Y1); ctx.lineTo(FIN - 150, FLOOR_Y0 + 30); ctx.closePath(); ctx.fill();
        }

        // холодильник
        ctx.fillStyle = 'rgba(43,26,61,0.22)'; D.rr(ctx, FR_X + 10, FR_TOP + 10, FR_W, FR_BOT - FR_TOP, 22); ctx.fill();
        D.rr(ctx, FR_X, FR_TOP, FR_W, FR_BOT - FR_TOP, 22); ctx.fillStyle = '#F4F1F8'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
        // лампа-светофор на крыше
        const lampCol = st === 'open' ? '#D7263D' : (st === 'warn' ? (Math.floor(t * 8) % 2 ? '#FFB627' : '#FFE14D') : '#2EC4B6');
        D.rr(ctx, FR_X + 95, FR_TOP - 34, 60, 34, 10); ctx.fillStyle = lampCol; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
        // морозилка с глазом
        D.rr(ctx, FR_X + 22, FR_TOP + 20, FR_W - 44, 214, 28); ctx.fillStyle = '#C9D8EC'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
        game._eye(ctx, t);
        // линия между дверями
        ctx.beginPath(); ctx.moveTo(FR_X, DOOR_TOP - 12); ctx.lineTo(FR_X + FR_W, DOOR_TOP - 12); ctx.lineWidth = 4; ctx.stroke();

        // основная дверца
        const jx = (st === 'warn' ? Math.sin(shakeT * 70) * 3 : 0);
        if (open > 0.04) {
          // нутро
          D.rr(ctx, FR_X + 10, DOOR_TOP, FR_W - 20, DOOR_BOT - DOOR_TOP, 10);
          ctx.fillStyle = open > 0.5 ? '#FFF3B8' : '#3A2A4D'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
          if (open > 0.5) {
            // полки с банками
            const shelf = [DOOR_TOP + 150, DOOR_TOP + 290, DOOR_TOP + 420];
            ctx.lineWidth = 5;
            for (const sy of shelf) { ctx.beginPath(); ctx.moveTo(FR_X + 12, sy); ctx.lineTo(FR_X + FR_W - 12, sy); ctx.stroke(); }
            const jars = [
              [0, '#FF4F79', 34, 52], [1, '#8EDB4F', 40, 44], [2, '#FFB627', 36, 60], [3, '#9B5DE5', 44, 40],
              [0, '#FFFFFF', 38, 76], [1, '#4D6BFE', 36, 48], [2, '#FF7F32', 42, 42], [3, '#2EC4B6', 34, 56],
              [0, '#FFE14D', 46, 36], [1, '#FF6F91', 38, 58], [2, '#8EDB4F', 34, 40],
            ];
            for (let row = 0; row < 3; row++) {
              const base = shelf[row] - 3;
              for (let c = 0; c < 3; c++) {
                const j = jars[(row * 3 + c) % jars.length];
                const jx2 = FR_X + 30 + c * 64 + (row % 2) * 12;
                const jh = j[3], jw = j[2] * 0.85;
                D.rr(ctx, jx2, base - jh, jw, jh, 8); ctx.fillStyle = j[1]; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
                ctx.fillStyle = G.INK; ctx.fillRect(jx2 + 3, base - jh - 6, jw - 6, 7);
              }
            }
          }
        }
        // створка двери
        {
          const th = open * 1.25;
          const W = FR_W - 10;
          const freeX = FR_X + 5 + W * Math.cos(th) + jx;
          const pad = 34 * Math.sin(th);
          const x0 = FR_X + 5 + jx;
          ctx.beginPath();
          ctx.moveTo(x0, DOOR_TOP); ctx.lineTo(freeX, DOOR_TOP - pad);
          ctx.lineTo(freeX, DOOR_BOT + pad); ctx.lineTo(x0, DOOR_BOT); ctx.closePath();
          ctx.fillStyle = open > 0.3 ? '#E1E7F2' : '#F4F1F8'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
          const dw = freeX - x0;
          if (dw > 90) {
            // ручка
            D.rr(ctx, x0 + 18, DOOR_TOP + 60, 14, 130, 7); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
            // магниты и записка
            const mg = [[x0 + 70, DOOR_TOP + 40, '#FF4F79'], [x0 + 140, DOOR_TOP + 110, '#4D6BFE'], [x0 + 60, DOOR_TOP + 250, '#8EDB4F'], [x0 + 150, DOOR_TOP + 340, '#FFB627']];
            for (const m of mg) { if (m[0] + 34 < freeX - 8) { D.rr(ctx, m[0], m[1], 34, 34, 10); ctx.fillStyle = m[2]; ctx.fill(); ctx.lineWidth = 3; ctx.stroke(); } }
            if (dw > 170) {
              ctx.save(); ctx.translate(x0 + dw * 0.5 + 14, DOOR_TOP + 190); ctx.rotate(-0.07);
              D.panel(ctx, -66, -38, 132, 76, { r: 6, fill: G.BUTTER, lw: 3, shadow: false });
              D.text(ctx, 'Не трогать!', 0, -8, { size: 22, font: 'hand' });
              D.text(ctx, 'Я смотрю', 0, 16, { size: 20, font: 'hand' });
              ctx.restore();
            }
          }
        }

        // луч взгляда на пойманного
        if (beam && beam.p.jelly) {
          const bx = X0 + beam.p.data.x, by = footY(beam.p.data.lane) - r;
          ctx.fillStyle = 'rgba(215,38,61,0.35)';
          ctx.beginPath(); ctx.moveTo(EYE.x - 26, EYE.y + 8); ctx.lineTo(EYE.x + 26, EYE.y + 8); ctx.lineTo(bx, by); ctx.closePath(); ctx.fill();
        }

        // желе: сзади вперёд
        const ps = G.players.slice().sort((a, b) => a.data.lane - b.data.lane);
        for (const p of ps) {
          const d = p.data;
          const emote = d.fly || d.dizzy > 0.2 ? 'Ой!' : null;
          // впятером-вшестером и больше дорожки узкие: бирки налезали бы на соседа — имя пишем сбоку
          const side = n >= 6;
          G.drawJelly(ctx, p, side ? { name: false, emote } : { emote });
          if (side && p.jelly) {
            const jx = p.jelly.x, jy = p.jelly.y;
            ctx.font = '18px Pangolin, cursive';
            const behind = jx - r - 10 - ctx.measureText(p.name).width > 30;   // на старте сзади места нет — пишем впереди
            G.draw.text(ctx, p.name, behind ? jx - r - 10 : jx + r + 10, jy + r * 0.2, { size: 18, font: 'hand', align: behind ? 'right' : 'left', color: '#FFF8E7', outline: 5 });
          }
        }

        // крупная подсказка
        if (st === 'open') D.text(ctx, 'Замри!', 700, 215, { size: 84, color: '#D7263D', outline: 14, outlineColor: '#FFFFFF' });
        else if (st === 'warn') D.text(ctx, 'Дверца дрожит…', 700, 215, { size: 54, color: G.INK, outline: 10, outlineColor: '#FFE9A8' });
      },

      _floor(ctx) {
        const D = G.draw;
        // пол: клетчатая плитка
        ctx.fillStyle = '#F4F1F8'; ctx.fillRect(20, FLOOR_Y0, 1400, FLOOR_Y1 - FLOOR_Y0);
        const ts = 55;
        ctx.fillStyle = '#C9D8EC';
        for (let yy = 0; FLOOR_Y0 + yy * ts < FLOOR_Y1; yy++) {
          for (let xx = (yy % 2); 20 + xx * ts < 1420; xx += 2) {
            const w = Math.min(ts, 1420 - (20 + xx * ts)), h = Math.min(ts, FLOOR_Y1 - (FLOOR_Y0 + yy * ts));
            if (w > 0 && h > 0) ctx.fillRect(20 + xx * ts, FLOOR_Y0 + yy * ts, w, h);
          }
        }
        ctx.strokeStyle = G.INK; ctx.lineWidth = 4; ctx.strokeRect(20, FLOOR_Y0, 1400, FLOOR_Y1 - FLOOR_Y0);
        // линии дорожек
        ctx.strokeStyle = 'rgba(43,26,61,0.18)'; ctx.lineWidth = 2; ctx.setLineDash([14, 12]);
        ctx.beginPath();
        for (let i = 0; i <= n; i++) { const y = top0 + i * laneH + laneH * 0.9; ctx.moveTo(X0 - 60, y); ctx.lineTo(FIN + 70, y); }
        ctx.stroke(); ctx.setLineDash([]);
        // старт и коврик
        for (let k = 0; k < 14; k++) { ctx.fillStyle = k % 2 ? G.INK : '#FFFFFF'; ctx.fillRect(X0 - 62, top0 + 4 + k * ((laneH * n) / 14), 12, (laneH * n) / 14); }
        D.slab(ctx, FIN - 24, top0 + 6, 126, laneH * n + 8, '#FFFFFF', 6);
        ctx.fillStyle = '#D7263D';
        for (let yy = 0; yy * 24 < laneH * n + 8; yy++) for (let xx = (yy % 2); xx < 5; xx += 2) {
          const h = Math.min(24, laneH * n + 8 - yy * 24);
          ctx.fillRect(FIN - 24 + xx * 25.2, top0 + 6 + yy * 24, 25.2, h);
        }
        ctx.strokeStyle = G.INK; ctx.lineWidth = 3; ctx.strokeRect(FIN - 24, top0 + 6, 126, laneH * n + 8);
      },

      _eye(ctx, t) {
        const D = G.draw;
        const e = eyeOpen;
        const cx = EYE.x, cy = EYE.y;
        if (e < 0.12) {
          // закрыт: дуга с ресницами и «z»
          ctx.beginPath(); ctx.arc(cx, cy - 26, 62, 0.25 * Math.PI, 0.75 * Math.PI);
          ctx.lineWidth = 6; ctx.strokeStyle = G.INK; ctx.lineCap = 'round'; ctx.stroke();
          for (let k = -2; k <= 2; k++) {
            const a = Math.PI / 2 + k * 0.28;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 62, cy - 26 + Math.sin(a) * 62);
            ctx.lineTo(cx + Math.cos(a) * 80, cy - 26 + Math.sin(a) * 80); ctx.lineWidth = 4; ctx.stroke();
          }
          ctx.lineCap = 'butt';
          D.text(ctx, 'z', cx + 70, cy - 44 - Math.sin(t * 2) * 4, { size: 30, font: 'hand', color: G.INK });
          D.text(ctx, 'z', cx + 92, cy - 70 - Math.sin(t * 2 + 1) * 4, { size: 22, font: 'hand', color: G.INK });
          return;
        }
        const ry = 66 * Math.min(1, e);
        ctx.save();
        ctx.beginPath(); ctx.ellipse(cx, cy, 76, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF'; ctx.fill();
        ctx.clip();
        // радужка по направлению взгляда
        const dx = look.x - cx, dy = look.y - cy, dist = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, dist / 500);
        const px = cx + (dx / dist) * 34 * k, py = cy + (dy / dist) * Math.min(24, ry * 0.45) * k;
        ctx.beginPath(); ctx.arc(px, py, 38, 0, Math.PI * 2);
        ctx.fillStyle = st === 'open' ? '#D7263D' : '#4D6BFE'; ctx.fill();
        ctx.beginPath(); ctx.arc(px, py, 18, 0, Math.PI * 2); ctx.fillStyle = G.INK; ctx.fill();
        ctx.beginPath(); ctx.arc(px - 9, py - 10, 6, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
        ctx.restore();
        ctx.beginPath(); ctx.ellipse(cx, cy, 76, ry, 0, 0, Math.PI * 2);
        ctx.lineWidth = 6; ctx.strokeStyle = G.INK; ctx.stroke();
        // бровь: сердитая, когда смотрит
        const ang = st === 'open' ? 0.2 : (st === 'warn' ? 0.08 : 0);
        ctx.save(); ctx.translate(cx, cy - ry - 16 + (st === 'open' ? 6 : 0));
        ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.strokeStyle = G.INK;
        ctx.beginPath(); ctx.moveTo(-62, -ang * 120 * 0.5 - 4); ctx.lineTo(0, ang * 120 * 0.5 + 4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(62, -ang * 120 * 0.5 - 4); ctx.lineTo(0, ang * 120 * 0.5 + 4); ctx.stroke();
        ctx.restore(); ctx.lineCap = 'butt';
      },
    };
    return game;
  },
});
