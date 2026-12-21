/* Мини-игра «Тостер»: реакция. Тостер гудит, тосты выпрыгивают в случайный момент — жми «Хвать!» ПОСЛЕ прыжка.
   Нажал раньше — фальстарт и минус очко. Бывают обманки: тостер щёлкнул, а тост только дёрнулся. */
ZH.registerGame({
  id: 'toaster',
  name: 'Тостер',
  goal: 'Жди, пока тосты выпрыгнут, и первым жми «Хвать!». Нажал раньше — ожёгся и теряешь очко. Тостер любит дразниться!',
  controls: 'Одна большая кнопка «Хвать!»',
  pad: { layout: 'tap', a: 'Хвать!' },
  time: 60,
  showScores: true,

  create(G) {
    const ROUNDS = 6;
    const CX = 800;
    const FLOOR = 772;                 // ноги желе
    const BODY = { x: 560, y: 430, w: 480, h: 260 };
    const SLOTS = [660, 940];          // центры двух гнёзд
    const SLIT_Y = 446;                // середина гнезда
    const TOAST_H = 132, TOAST_W = 120, RISE = 150;

    let n = 1, r = 48, spacing = 180;
    let roundNo = 0;
    let phase = 'intro', pT = 0;
    let humLen = 3, fakes = [];
    let popCount = 0;
    let fakeAnim = null;               // {slot, t}
    let popped = false;
    let bigT = 0;
    let rest = 0;                      // для финального ожидания
    let tilt = [0.06, -0.05];
    let lastWinner = null;
    let bodyJit = 0;

    const px = (i) => CX + (i - (n - 1) / 2) * spacing;

    function layout() {
      n = Math.max(1, G.players.length);
      spacing = Math.min(190, 1500 / n);
      r = Math.max(30, Math.min(48, Math.floor(spacing * 0.3)));
    }

    function placeP(p, dt) {
      const d = p.data;
      const k = d.hop > 0 ? Math.min(1, d.hop) : 0;
      const h = d.hop > 0 ? Math.sin(Math.PI * k) * 62 : 0;
      G.place(p, px(d.idx), FLOOR - r - h, { r, grounded: h < 1.5, facing: px(d.idx) < CX ? 1 : -1, dt });
    }

    function beginRound() {
      roundNo++;
      if (popped) G.sfx('clunk', { vol: 0.4, pitch: 1.3 });
      phase = 'intro'; pT = 0; popCount = 0; fakeAnim = null; lastWinner = null;
      humLen = G.rand(1.3, 3.2);
      // обманки внутри ожидания
      fakes = [];
      const nf = Math.random() < 0.55 ? (Math.random() < 0.35 ? 2 : 1) : 0;
      let t = G.rand(0.6, 1.1);
      for (let i = 0; i < nf; i++) {
        if (t > humLen - 0.7) break;
        fakes.push({ at: t, done: false, slot: Math.random() < 0.5 ? 0 : 1 });
        t += G.rand(0.9, 1.4);
      }
      for (const p of G.players) {
        const d = p.data;
        d.pressed = false; d.burned = false; d.react = 0; d.plan = null; d.rank = 0; d.emoteT = 0;
      }
      G.status('Заход ' + roundNo + ' из ' + ROUNDS);
    }

    function startHum() {
      phase = 'hum'; pT = 0; popped = false;
      tilt = [G.rand(-0.09, 0.09), G.rand(-0.09, 0.09)];
      G.status('Тостер гудит. Жди!');
      G.sfx('wobble', { vol: 0.5, pitch: 0.8 });
    }

    function startPop() {
      phase = 'pop'; pT = 0; popped = true; bigT = 0.9;
      G.status('Хвать!');
      G.sfx('pop', { vol: 0.9, pitch: 0.9 });
      G.sfx('boing', { vol: 0.6, pitch: 1.1 });
      G.sfx('clunk', { vol: 0.5, pitch: 1.2 });
      G.shake(7);
      for (const x of SLOTS) {
        G.burst('confetti', x, SLIT_Y, { n: 10, power: 1, colors: ['#F2C27B', '#C98B55', '#FFE9A8'], scale: 0.7 });
        G.burst('stars', x, SLIT_Y - 40, { n: 4, power: 0.6 });
      }
      for (const p of G.humans()) G.buzz(p, 30);
    }

    function endPop() {
      phase = 'result'; pT = 0;
      const win = lastWinner;
      G.status(win ? win.name + ' хватает быстрее всех!' : 'Никто не успел!');
      if (!win) G.sfx('back', { vol: 0.4 });
    }

    function press(p) {
      const d = p.data;
      d.hop = 0.0001;                              // подпрыгнул — видно, кто нажал
      G.sfx('blip', { vol: p.bot ? 0.12 : 0.22, pitch: 1.1 + (d.idx % 4) * 0.1 });
      const x = px(d.idx), y = FLOOR - r * 2.4;
      if (phase === 'hum') {
        if (d.burned) return;
        d.burned = true; d.emoteT = 1.2;
        G.addScore(p, -1, x, y);
        G.popup('Рано! Жди тост', x, y - 34, '#D7263D');
        G.burst('stars', x, FLOOR - r, { n: 7, power: 0.9 });
        G.burst('drops', x, FLOOR - r, { color: '#FF7F32', n: 8, power: 0.8 });
        G.sfx('sizzle', { vol: 0.6 });
        G.sfx('lose', { vol: 0.35, pitch: 1.1 });
        G.buzz(p, 250);
        if (p.jelly) { p.jelly.poke(0, -1, 0.9); p.jelly.squash(0.7); }
        return;
      }
      if (phase === 'pop') {
        if (d.burned || d.pressed) return;
        d.pressed = true;
        d.react = Math.round(pT * 1000);
        d.rank = ++popCount;
        if (d.rank === 1) {
          lastWinner = p;
          G.addScore(p, 2, x, y);
          G.burst('confetti', x, FLOOR - r * 2, { n: 18, power: 1 });
          G.sfx('ding', { vol: 0.7 });
          G.sfx('coin', { vol: 0.5 });
          G.buzz(p, 180);
          if (p.jelly) p.jelly.celebrate();
          G.shake(3);
        } else if (d.rank === 2) {
          G.addScore(p, 1, x, y);
          G.sfx('coin', { vol: 0.35, pitch: 0.9 });
          G.buzz(p, 90);
        } else {
          G.buzz(p, 40);
        }
        // все нажали — конец захода раньше
        if (G.players.every((q) => q.data.pressed || q.data.burned)) endPop();
      }
    }

    function updateTaps() {
      const list = G.shuffle(G.players);
      for (const p of list) {
        const d = p.data;
        const na = p.inp.aTaps - d.seenA;
        d.seenA = p.inp.aTaps;
        if (na > 0 && !p.out) press(p);
      }
    }

    const game = {
      start() {
        layout();
        roundNo = 0; rest = 0; bigT = 0; bodyJit = 0;
        G.players.forEach((p, i) => {
          p.data = { idx: i, hop: 0, seenA: p.inp.aTaps, pressed: false, burned: false, react: 0, rank: 0, emoteT: 0, plan: null };
          placeP(p, 1 / 60);
        });
        beginRound();
        for (const p of G.players) if (p.jelly) p.jelly.lookAt(CX, 380);
      },

      idle(dt) {
        for (const p of G.players) {
          const d = p.data;
          if (d.idx == null) continue;
          d.seenA = p.inp.aTaps;
          if (d.hop > 0) { d.hop += dt / 0.4; if (d.hop >= 1) d.hop = 0; }
          placeP(p, dt);
        }
      },

      update(dt) {
        pT += dt;
        if (bigT > 0) bigT -= dt;
        for (const p of G.players) {
          const d = p.data;
          if (d.hop > 0) { d.hop += dt / 0.4; if (d.hop >= 1) d.hop = 0; }
          if (d.emoteT > 0) d.emoteT -= dt;
        }
        updateTaps();

        if (phase === 'intro') {
          if (pT >= (roundNo === 1 ? 1.1 : 0.7)) startHum();
        } else if (phase === 'hum') {
          bodyJit = Math.min(1, pT / humLen);
          for (const f of fakes) {
            if (!f.done && pT >= f.at) {
              f.done = true;
              fakeAnim = { slot: f.slot, t: 0 };
              G.sfx('tick', { vol: 0.7, pitch: 1.5 });
              G.sfx('bump', { vol: 0.4, pitch: 1.6 });
              G.shake(2);
              for (const p of G.humans()) G.buzz(p, 15);
              f.when = pT;
            }
          }
          if (pT >= humLen) startPop();
        } else if (phase === 'pop') {
          if (pT >= 1.5) endPop();
        } else if (phase === 'result') {
          if (pT >= 1.2) {
            if (roundNo >= ROUNDS) { phase = 'done'; pT = 0; G.status('Тосты закончились!'); }
            else beginRound();
          }
        } else if (phase === 'done') {
          if (pT >= 1.2) { G.finish(); return; }
        }
        if (fakeAnim) { fakeAnim.t += dt / 0.4; if (fakeAnim.t >= 1) fakeAnim = null; }
        for (const p of G.players) placeP(p, dt);
      },

      timeUp() { G.finish(); },

      // бот: реакция от G.level (слабые ~600 мс, сильные ~220 мс); иногда фальстарт или ведётся на обманку
      bot(p, dt) {
        const d = p.data;
        if (p.inp.a) { p.inp.a = false; return; }
        if (!d.plan || d.plan.round !== roundNo) {
          const lv = G.level;
          const rt = (0.64 - 0.42 * lv) + G.rand(-0.07, 0.12);
          d.plan = {
            round: roundNo,
            rt: Math.max(0.16, rt),
            early: Math.random() < (1 - lv) * 0.18 + 0.03 ? G.rand(0.5, 1.4) : -1,
            bite: Math.random() < (1 - lv) * 0.3 ? G.rand(0.08, 0.3) : -1,
            done: false,
          };
        }
        const pl = d.plan;
        if (pl.done || d.burned || d.pressed) return;
        if (phase === 'hum') {
          if (pl.early >= 0 && pT >= pl.early) { pl.done = true; p.inp.a = true; return; }
          if (pl.bite >= 0) {
            for (const f of fakes) if (f.done && f.when != null && pT >= f.when + pl.bite) { pl.done = true; p.inp.a = true; return; }
          }
        } else if (phase === 'pop') {
          if (pT >= pl.rt) { pl.done = true; p.inp.a = true; }
        }
      },

      draw(ctx) {
        const D = G.draw;
        const t = G.time;
        // разделочная доска под тостером
        D.slab(ctx, 470, 692, 660, 34, '#E2B07A', 14);
        // тост-стол
        D.table(ctx, FLOOR - 16);

        // провод
        ctx.strokeStyle = G.INK; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(BODY.x + BODY.w - 4, BODY.y + BODY.h - 30);
        ctx.bezierCurveTo(1160, BODY.y + BODY.h + 30, 1180, 640, 1330, 705); ctx.stroke();
        D.rr(ctx, 1320, 690, 46, 34, 8); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
        ctx.lineCap = 'butt';

        // тостер дрожит, пока гудит
        let jx = 0, jy = 0;
        if (phase === 'hum') { const a = 0.6 + bodyJit * 3.2; jx = Math.sin(t * 61) * a; jy = Math.sin(t * 47 + 1) * a * 0.6; }
        else if (phase === 'pop' && pT < 0.3) { jx = Math.sin(t * 80) * 4 * (1 - pT / 0.3); }
        ctx.save();
        ctx.translate(jx, jy);

        // тень + корпус
        ctx.fillStyle = 'rgba(43,26,61,0.22)'; D.rr(ctx, BODY.x + 12, BODY.y + 12, BODY.w, BODY.h, 40); ctx.fill();
        D.rr(ctx, BODY.x, BODY.y, BODY.w, BODY.h, 40); ctx.fillStyle = '#D9DCE6'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
        // блик (плоское пятно)
        D.rr(ctx, BODY.x + 34, BODY.y + 86, 30, 150, 15); ctx.fillStyle = '#FFFFFF'; ctx.fill();
        // гнёзда
        for (const sx of SLOTS) {
          D.rr(ctx, sx - 76, SLIT_Y - 14, 152, 30, 15); ctx.fillStyle = G.INK; ctx.fill();
          if (phase === 'hum' || phase === 'intro') {
            const hot = 0.5 + 0.5 * Math.sin(t * 9 + sx);
            ctx.fillStyle = hot > 0.45 ? '#FF7F32' : '#D7263D';
            ctx.fillRect(sx - 58, SLIT_Y - 2, 116, 4);
          }
        }
        // рычаг
        const leverUp = popped && phase !== 'intro' ? 1 : 0;
        const lv = phase === 'hum' ? (fakeAnim ? 12 * Math.sin(fakeAnim.t * Math.PI) : 0) : 0;
        const ly = leverUp ? BODY.y + 110 : BODY.y + 170 - lv;
        D.rr(ctx, BODY.x + BODY.w - 6, BODY.y + 100, 20, 150, 10); ctx.fillStyle = '#8A5A33'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
        D.rr(ctx, BODY.x + BODY.w - 14, ly, 36, 26, 10); ctx.fillStyle = '#D7263D'; ctx.fill(); ctx.stroke();
        // ручка-регулятор и лампа
        ctx.beginPath(); ctx.arc(BODY.x + 150, BODY.y + 190, 38, 0, Math.PI * 2); ctx.fillStyle = '#FFE9A8'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
        ctx.save(); ctx.translate(BODY.x + 150, BODY.y + 190); ctx.rotate(-0.9 + (phase === 'hum' ? Math.min(1, pT / humLen) * 1.8 : (popped ? 1.9 : 0)));
        ctx.fillStyle = G.INK; ctx.fillRect(-4, -34, 8, 28); ctx.restore();
        const lampCol = phase === 'pop' || phase === 'result' || phase === 'done' ? '#2EC4B6' : (fakeAnim ? '#FFB627' : '#D7263D');
        ctx.beginPath(); ctx.arc(BODY.x + BODY.w - 130, BODY.y + 190, 22, 0, Math.PI * 2); ctx.fillStyle = lampCol; ctx.fill(); ctx.stroke();
        // ножки
        D.rr(ctx, BODY.x + 40, BODY.y + BODY.h - 6, 70, 20, 8); ctx.fillStyle = G.INK; ctx.fill();
        D.rr(ctx, BODY.x + BODY.w - 110, BODY.y + BODY.h - 6, 70, 20, 8); ctx.fill();

        // тосты: выглядывают из гнёзд, рисуем под обрезкой
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, 1600, SLIT_Y + 2); ctx.clip();
        for (let i = 0; i < 2; i++) {
          let up = 0;
          if (popped && phase === 'intro') up = RISE * Math.max(0, 1 - pT / 0.45);
          else if (popped) {
            const tt = Math.max(0, pT - i * 0.05);
            if (phase === 'pop') up = RISE * (1 - Math.exp(-9 * tt) * Math.cos(13 * tt));
            else up = RISE;
          }
          if (fakeAnim && fakeAnim.slot === i && !popped) up = 26 * Math.sin(fakeAnim.t * Math.PI);
          const top = SLIT_Y + 14 - up;     // верх тоста
          if (up > 0.5 || popped) game._toast(ctx, SLOTS[i], top, tilt[i] * Math.min(1, up / 60), t, i);
        }
        ctx.restore();
        ctx.restore();

        // номер захода: тосты-кружочки
        for (let i = 0; i < ROUNDS; i++) {
          const x = CX + (i - (ROUNDS - 1) / 2) * 52, y = 150;
          const done = i < roundNo - 1 || (i === roundNo - 1 && (phase === 'result' || phase === 'done'));
          const cur = i === roundNo - 1;
          ctx.beginPath(); D.rr(ctx, x - 17, y - 19, 34, 38, 12);
          ctx.fillStyle = done ? '#F2C27B' : (cur ? '#FFFFFF' : 'rgba(255,255,255,0.45)'); ctx.fill();
          ctx.lineWidth = cur ? 4 : 3; ctx.strokeStyle = G.INK; ctx.stroke();
        }

        // подсказки крупно
        if (phase === 'pop' && bigT > 0) {
          const k = Math.min(1, (0.9 - bigT) / 0.12);
          ctx.save(); ctx.translate(CX, 245); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); ctx.rotate(-0.05);
          D.text(ctx, 'Хвать!', 0, 0, { size: 104, color: '#D7263D', outline: 16, outlineColor: '#FFFFFF' });
          ctx.restore();
        } else if (phase === 'hum') {
          D.text(ctx, fakeAnim ? 'Щёлк! Это обман' : 'Жди…', CX, 262 - (fakeAnim ? 0 : 0), { size: fakeAnim ? 44 : 52, color: G.INK, outline: 10, outlineColor: '#FFE9A8' });
        }

        // желе
        const ps = G.players.slice().sort((a, b) => a.data.idx - b.data.idx);
        for (const p of ps) {
          const d = p.data;
          const emote = d.emoteT > 0 ? 'Ай!' : (phase === 'pop' && d.rank === 1 ? 'Хвать!' : null);
          G.drawJelly(ctx, p, { emote });
        }
        // реакция под желе
        if (phase === 'result' || phase === 'done' || phase === 'pop' || phase === 'hum') {
          for (const p of ps) {
            const d = p.data;
            let label = null, col = G.INK, fill = '#FFFFFF';
            if (d.burned) { label = 'Рано!'; col = '#D7263D'; }
            else if (d.pressed) { label = d.react + ' мс'; if (d.rank === 1) { fill = G.BUTTER; } }
            else if (phase === 'result' || phase === 'done') { label = 'Проспал'; col = '#7A6A88'; }
            if (!label) continue;
            const x = px(d.idx);
            ctx.font = '26px Pangolin, cursive';
            const w = Math.max(84, ctx.measureText(label).width + 26);
            D.panel(ctx, x - w / 2, FLOOR + 14, w, 36, { r: 8, fill, lw: 3, shadow: false });
            D.text(ctx, label, x, FLOOR + 33, { size: 26, font: 'hand', color: col });
          }
        }
      },

      _toast(ctx, x, top, rot, t, i) {
        ctx.save();
        ctx.translate(x, top + TOAST_H / 2);
        ctx.rotate(rot + Math.sin(t * 5 + i) * 0.015);
        ctx.translate(-TOAST_W / 2, -TOAST_H / 2);
        const w = TOAST_W, h = TOAST_H;
        ctx.beginPath();
        ctx.moveTo(8, h);
        ctx.lineTo(8, 52);
        ctx.bezierCurveTo(-14, 52, -14, 4, 28, 4);
        ctx.lineTo(w - 28, 4);
        ctx.bezierCurveTo(w + 14, 4, w + 14, 52, w - 8, 52);
        ctx.lineTo(w - 8, h);
        ctx.closePath();
        ctx.fillStyle = '#C98B55'; ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
        // мякиш
        ctx.save();
        ctx.translate(w / 2, h / 2 + 4); ctx.scale(0.8, 0.8); ctx.translate(-w / 2, -h / 2 - 4);
        ctx.beginPath();
        ctx.moveTo(8, h - 6);
        ctx.lineTo(8, 52);
        ctx.bezierCurveTo(-14, 52, -14, 4, 28, 4);
        ctx.lineTo(w - 28, 4);
        ctx.bezierCurveTo(w + 14, 4, w + 14, 52, w - 8, 52);
        ctx.lineTo(w - 8, h - 6);
        ctx.closePath();
        ctx.fillStyle = '#FBE3A8'; ctx.fill();
        ctx.restore();
        // подрумянивание: полоски решётки
        ctx.strokeStyle = 'rgba(138,90,51,0.55)'; ctx.lineWidth = 4;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) { ctx.moveTo(34, 40 + k * 22); ctx.lineTo(w - 34, 40 + k * 22); }
        ctx.stroke();
        ctx.restore();
      },
    };
    return game;
  },
});
