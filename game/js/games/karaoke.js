/* Мини-игра «Караоке-кастрюля»: из кастрюли к каждому катятся ягоды-ноты А и Б — нажми вовремя.
   Ноты у всех одинаковые. Окна щедрые (телефон запаздывает): идеально ±110 мс, хорошо ±220 мс, людям сдвиг 60 мс.
   Мелодия и барабаны — свои, из SFX.play разной высоты, по игровому времени. */
(function () {
  'use strict';
  if (!window.ZH) return;

  const BPM = 112, BEAT = 60 / BPM, LEAD = 2.4, TRAVEL = 1.75;
  const PERFECT = 0.11, GOOD = 0.22, BIAS = 0.06;
  const COL = ['#FFB627', '#FF4F79'];          // 0 = «А» (кнопка jump), 1 = «Б» (push) — цвета как на пульте
  const LET = ['А', 'Б'];
  const Y_TOP = 262, Y_HIT = 610, Y_JEL = 706, Y_NAME = 784;
  const TAU = Math.PI * 2;

  // части песни: тактов, какие ритмы (в долях такта), аккорды (полутоны от до)
  const PARTS = [
    { id: 'a', title: 'Куплет', bars: 8, pats: [[0, 2], [0, 1, 2], [0, 2, 3], [0, 1, 2, 3]] },
    { id: 'b', title: 'Погромче!', bars: 6, pats: [[0, 1, 2, 3], [0, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 3]] },
    { id: 'solo', title: 'Соло! Быстрее!', bars: 5, pats: [[0, 0.5, 1, 1.5, 2, 3], [0, 1, 1.5, 2, 2.5, 3], [0, 0.5, 1, 2, 2.5, 3]] },
    { id: 'chorus', title: 'Общий хор! Очки ×2', bars: 7, pats: [[0, 1, 2, 2.5, 3], [0, 0.5, 1, 2, 3], [0, 1, 2, 3]] },
  ];
  const ROOTS = [0, 5, -3, -5];                 // C F Am G
  // своя мелодия: по восьмым, null — пауза
  const N = null;
  const MEL = {
    a: [[0, N, 4, 7, N, 4, 9, N], [9, N, 5, N, 12, 9, 7, N], [4, N, 9, 12, N, 9, 4, N], [7, 9, 7, N, 2, N, 4, N]],
    b: [[12, N, 7, 4, 7, N, 12, 14], [12, 9, N, 5, 9, N, 12, N], [16, N, 12, 9, 12, N, 16, N], [14, 11, 7, N, 11, 14, 19, N]],
    solo: [[0, 4, 7, 12, 16, 12, 7, 4], [5, 9, 12, 17, 12, 9, 5, 9], [9, 12, 16, 21, 16, 12, 9, 12], [7, 11, 14, 19, 14, 17, 19, 23]],
    chorus: [[16, N, 16, 14, 12, N, 7, 9], [17, N, 17, 16, 12, N, 9, N], [16, N, 12, 16, 21, N, 16, N], [19, 17, 14, N, 19, N, 23, N]],
  };

  ZH.registerGame({
    id: 'karaoke',
    name: 'Караоке-кастрюля',
    goal: 'Ягодка докатилась до кольца — жми её букву! Попадай в такт, копи серию и спой громче всех.',
    controls: 'Жёлтая ягода — «А», розовая — «Б». Не тарабань: лишнее нажатие сбивает серию.',
    pad: { layout: 'mash', a: 'А', b: 'Б', hint: 'Жми в такт!', about: 'две кнопки в такт' },
    time: 75, sets: false, elimination: false, showScores: false,

    create(G) {
      const D = G.draw, INK = G.INK;
      let notes = [], ev = [], evI = 0, total = 0, songEnd = 0, parts = [];
      let n = 1, laneW = 200, clock = 0, over = false, musicOff = false, curPart = -1, bannerT = 0, banner = '', beatK = 0, finished = false;
      let bg = null, bgK = 0;
      const lanes = [];
      const flyers = [];           // нотки над поющими
      for (let i = 0; i < 80; i++) flyers.push({ on: false, x: 0, y: 0, t: 0, c: '#fff', s: 1 });
      let flyI = 0;

      /* ---------- песня ---------- */
      function buildSong() {
        let t = 0, last = 0, same = 0;
        PARTS.forEach((part, pi) => {
          parts.push({ t, title: part.title, id: part.id });
          let prevPat = -1;
          for (let bar = 0; bar < part.bars; bar++) {
            const root = ROOTS[bar % 4];
            let k = (Math.random() * part.pats.length) | 0;
            if (pi === 0 && bar < 2) k = 0;                      // разогрев
            else if (k === prevPat) k = (k + 1) % part.pats.length;
            prevPat = k;
            for (const b of part.pats[k]) {
              let kind = Math.random() < 0.5 ? 0 : 1;
              if (pi === 0 && bar < 2) kind = (b === 0) ? 0 : 1;
              if (kind === last) { if (++same >= 3) { kind = 1 - kind; same = 0; } } else same = 0;
              last = kind;
              notes.push({ t: t + b * BEAT, kind, gold: part.id === 'chorus' });
            }
            const mel = MEL[part.id][bar % 4];
            for (let s = 0; s < 8; s++) {
              const at = t + s * BEAT / 2;
              if (mel[s] != null) ev.push({ t: at, s: 'ding', p: 523.25 * Math.pow(2, mel[s] / 12) / 1568, v: 0.55 });
              if (s % 4 === 0) { ev.push({ t: at, s: 'bump', p: 0.55, v: 0.55 }); ev.push({ t: at, s: 'ding', p: 130.8 * Math.pow(2, root / 12) / 1568, v: 0.5 }); }
              else if (s % 4 === 2) ev.push({ t: at, s: 'crack', p: 0.65, v: 0.2 });
              if (s % 2 === 1) ev.push({ t: at, s: 'tick', p: 2.4, v: 0.22 });
              else if (part.id === 'solo' || part.id === 'chorus') ev.push({ t: at, s: 'tick', p: 1.8, v: 0.12 });
            }
            t += 4 * BEAT;
          }
        });
        // финальный аккорд
        ev.push({ t, s: 'ding', p: 523.25 / 1568, v: 0.6 }, { t, s: 'ding', p: 659.25 / 1568, v: 0.5 }, { t, s: 'ding', p: 783.99 / 1568, v: 0.5 }, { t, s: 'fanfare', p: 1, v: 0.4 });
        // отсчёт перед песней
        for (let i = 3; i >= 1; i--) ev.push({ t: -i * BEAT, s: 'tick', p: 1, v: 0.6 });
        ev.sort((a, b) => a.t - b.t);
        songEnd = t;
        total = notes.length;
      }
      // без случайного разброса высоты, иначе мелодия фальшивит
      function tune(name, vol, pitch) {
        G.sfx(name, { vol, pitch, jitter: 0 });
      }
      const songT = () => G.time - LEAD;

      /* ---------- расстановка ---------- */
      function layout() {
        n = Math.max(1, G.players.length);
        laneW = Math.min(230, 1500 / n);
        G.players.forEach((p, i) => {
          const x = 800 + (i - (n - 1) / 2) * laneW;
          p.score = 0;
          p.data = {
            x, tx: 800 + (i - (n - 1) / 2) * Math.min(66, 430 / n), combo: 0, best: 0, perfect: 0, good: 0, miss: 0, head: 0,
            state: new Int8Array(total), judge: '', judgeT: 9, judgeC: '#fff', press: [0, 0], emo: null, emoT: 0, hop: 0, sway: i * 0.7,
            botI: 0, botAt: 0, botKind: -1, skill: 0.85 + Math.random() * 0.3, khe: 0,
          };
          lanes.push(p);
          G.place(p, x, Y_JEL, { r: 46 });
        });
      }
      function laneX(d, k) { return d.tx + (d.x - d.tx) * k; }   // k: 0 — у кастрюли, 1 — у кольца

      /* ---------- судейство ---------- */
      const mult = (c) => Math.min(4, 1 + Math.floor(c / 8));
      function say(d, text, color) { d.judge = text; d.judgeC = color; d.judgeT = 0; }
      function emote(d, s, t) { d.emo = s; d.emoT = t; }
      function miss(p, stray) {
        const d = p.data;
        if (!stray) d.miss++;
        const had = d.combo;
        d.combo = 0;
        say(d, stray ? 'Ой!' : 'Мимо', '#8B7D9E');
        if (d.khe <= 0 && (had >= 4 || Math.random() < 0.35)) {
          emote(d, 'Кхе!', 0.8); d.khe = 1.4;
          if (p.jelly) p.jelly.poke((Math.random() - 0.5) * 2, 0, 0.8);
          if (!p.bot) { G.sfx('clunk', { vol: 0.3, pitch: 1.5 }); G.buzz(p, 60); }
        }
      }
      function sing(p, note, perfect) {
        const d = p.data;
        d.combo++; d.best = Math.max(d.best, d.combo);
        if (perfect) d.perfect++; else d.good++;
        const m = mult(d.combo);
        p.score += (perfect ? 100 : 60) * m * (note.gold ? 2 : 1);
        say(d, perfect ? 'Идеально!' : 'Хорошо', perfect ? '#E0A100' : '#1E9E8F');
        d.hop = 1;
        if (p.jelly) p.jelly.squash(perfect ? 0.38 : 0.2);
        const x = d.x + (note.kind ? -1 : 1) * laneW * 0.16;
        G.burst('drops', x, Y_HIT, { color: COL[note.kind], n: perfect ? 9 : 5, power: perfect ? 0.6 : 0.35 });
        if (perfect) G.burst('ring', x, Y_HIT, { color: COL[note.kind], radius: 46 });
        for (let i = 0; i < (perfect ? Math.min(3, m) : 1); i++) {
          const f = flyers[flyI = (flyI + 1) % flyers.length];
          f.on = true; f.t = -i * 0.08; f.x = d.x + (Math.random() - 0.5) * 70; f.y = Y_JEL - 45; f.c = p.color; f.s = 0.8 + m * 0.12;
        }
        if (d.combo === 8 || d.combo === 16 || d.combo === 24) {
          if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
          emote(d, d.combo === 8 ? 'Ла-ла!' : d.combo === 16 ? 'Я звезда!' : 'А-а-а-а!', 1.2);
          G.burst('stars', d.x, Y_JEL - 40, { n: 8, power: 0.7 });
          G.sfx('coin', { vol: p.bot ? 0.12 : 0.3, pitch: 1 + m * 0.1 });
        }
      }
      function press(p, kind) {
        const d = p.data, now = songT() - (p.bot || p.offline ? 0 : BIAS);
        d.press[kind] = 0.14;
        if (songT() < -0.3 || songT() > songEnd + 0.4) return;
        let best = -1, bd = GOOD + 1e-9;
        for (let i = d.head; i < total && notes[i].t <= now + GOOD; i++) {
          if (d.state[i]) continue;
          const dt = Math.abs(notes[i].t - now);
          // своя буква в окне важнее чужой чуть ближе
          const better = best < 0 ? dt <= GOOD : (notes[i].kind === kind) !== (notes[best].kind === kind) ? notes[i].kind === kind : dt < bd;
          if (better && dt <= GOOD) { best = i; bd = dt; }
        }
        if (best < 0) { if (d.combo > 0 || Math.random() < 0.3) miss(p, true); p.score = Math.max(0, p.score - 10); return; }
        if (notes[best].kind !== kind) { d.state[best] = 2; miss(p); return; }
        d.state[best] = 1;
        sing(p, notes[best], bd <= PERFECT);
      }
      function expire(p) {
        const d = p.data, now = songT() - (p.bot || p.offline ? 0 : BIAS);
        while (d.head < total && (d.state[d.head] || notes[d.head].t < now - GOOD)) {
          if (!d.state[d.head]) { d.state[d.head] = 2; miss(p); }
          d.head++;
        }
      }

      /* ---------- боты: точные по силе, но с человеческими ошибками ---------- */
      function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random()); }
      function bot(p) {
        const d = p.data, t = songT(), LV = G.level == null ? 0.65 : G.level;
        p.inp.a = p.inp.b = false;
        if (d.botKind < 0) {
          while (d.botI < total && notes[d.botI].t < t - GOOD) d.botI++;
          if (d.botI >= total) return;
          const note = notes[d.botI++];
          if (Math.random() > 0.62 + 0.36 * LV) return;            // прозевал
          const sd = (0.17 - 0.12 * LV) * d.skill;
          d.botAt = note.t + gauss() * sd;
          d.botKind = Math.random() < (1 - LV) * 0.1 ? 1 - note.kind : note.kind;
        }
        if (t >= d.botAt - 0.008) { if (d.botKind === 0) p.inp.a = true; else p.inp.b = true; d.botKind = -1; }
      }

      /* ---------- общий шаг картинки ---------- */
      function animate(dt, dancing) {
        clock += dt;
        bannerT -= dt;
        const beat = ((dancing ? songT() : clock) / BEAT % 1 + 1) % 1;
        beatK = Math.pow(1 - beat, 3);
        for (const p of G.players) {
          const d = p.data;
          d.judgeT += dt; d.khe -= dt; d.press[0] -= dt; d.press[1] -= dt;
          if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
          d.hop = Math.max(0, d.hop - dt * 4);
          const loud = Math.min(3, mult(d.combo));
          const ph = (dancing ? songT() : clock) / BEAT * Math.PI + d.sway;
          const x = d.x + Math.sin(ph) * (loud > 1 ? 7 * loud : 3);
          const y = Y_JEL - Math.sin(d.hop * Math.PI) * 22 - (loud > 1 ? Math.abs(Math.sin(ph)) * 7 * (loud - 1) : 0);
          G.place(p, x, y, { r: 46, dt: dt || 1 / 60 });
        }
        for (const f of flyers) if (f.on) { f.t += dt; if (f.t > 1) f.on = false; }
      }

      /* ---------- рисование ---------- */
      function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
      const berry = [0, 1, 2].map((v) => {
        const c = mkCanvas(96, 96), x = c.getContext('2d'), col = v === 2 ? '#FFD23F' : COL[v];
        x.translate(48, 48);
        x.lineWidth = 5; x.strokeStyle = INK; x.fillStyle = col;
        if (v === 1) {   // вишенки-бугорки
          x.beginPath(); for (let i = 0; i <= 8; i++) { const a = i / 8 * TAU, m = (i - 0.5) / 8 * TAU; if (!i) x.moveTo(38, 0); else x.quadraticCurveTo(Math.cos(m) * 48, Math.sin(m) * 48, Math.cos(a) * 38, Math.sin(a) * 38); } x.fill(); x.stroke();
        } else { x.beginPath(); x.arc(0, 0, 40, 0, TAU); x.fill(); x.stroke(); }
        x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.ellipse(-17, -19, 11, 7, -0.7, 0, TAU); x.fill();
        x.fillStyle = 'rgba(43,26,61,0.18)'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(Math.cos(i) * 27, Math.sin(i) * 27, 3, 0, TAU); x.fill(); }
        if (v === 2) { x.fillStyle = '#FFFFFF'; x.beginPath(); x.arc(22, 22, 6, 0, TAU); x.fill(); }
        return c;
      });
      const letters = [0, 1].map((v) => {
        const c = mkCanvas(64, 64), x = c.getContext('2d');
        D.text(x, LET[v], 32, 34, { size: 36, color: '#FFFFFF', outline: 8 });
        return c;
      });

      function paintStatic(x) {
        // плитка кухни
        x.fillStyle = '#FFE6BC'; x.fillRect(0, 0, 1600, 900);
        x.fillStyle = '#FFF0D2';
        for (let j = 0; j < 8; j++) for (let i = 0; i < 14; i++) if ((i + j) % 2) x.fillRect(i * 120 - 20, j * 120 - 20, 120, 120);
        D.table(x, 752);
        // дорожки
        for (const p of G.players) {
          const d = p.data, w = laneW * 0.86, wt = Math.min(62, 420 / n);
          x.beginPath();
          x.moveTo(d.tx - wt / 2, Y_TOP - 30); x.lineTo(d.tx + wt / 2, Y_TOP - 30);
          x.lineTo(laneX(d, 1.12) + w / 2, Y_HIT + 42); x.lineTo(laneX(d, 1.12) - w / 2, Y_HIT + 42); x.closePath();
          x.fillStyle = '#FFF8E7'; x.fill();
          x.globalAlpha = 0.16; x.fillStyle = p.color; x.fill(); x.globalAlpha = 1;
          x.lineWidth = 3; x.strokeStyle = INK; x.stroke();
          for (let k = 0; k < 2; k++) {   // два кольца: слева «Б», справа «А»
            const hx = d.x + (k ? -1 : 1) * laneW * 0.16, r = Math.min(34, laneW * 0.17);
            x.beginPath(); x.arc(hx, Y_HIT, r, 0, TAU); x.fillStyle = '#FFFFFF'; x.fill();
            x.lineWidth = 8; x.strokeStyle = COL[k]; x.stroke(); x.lineWidth = 3; x.strokeStyle = INK;
            x.beginPath(); x.arc(hx, Y_HIT, r + 5, 0, TAU); x.stroke();
            D.text(x, LET[k], hx, Y_HIT + 1, { size: Math.round(r * 0.9), color: 'rgba(43,26,61,0.35)' });
          }
        }
        // кастрюля
        const W = Math.max(440, Math.min(560, n * 70 + 60));
        x.fillStyle = 'rgba(43,26,61,0.25)'; D.rr(x, 800 - W / 2 + 10, 112, W, 142, 44); x.fill();
        for (const s of [-1, 1]) { D.rr(x, 800 + s * (W / 2 + 18) - 34, 138, 68, 30, 15); x.fillStyle = '#2B1A3D'; x.fill(); }
        D.rr(x, 800 - W / 2, 102, W, 142, 44); x.fillStyle = '#D7263D'; x.fill(); x.lineWidth = 5; x.strokeStyle = INK; x.stroke();
        x.fillStyle = '#FFFFFF';
        for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(800 - W / 2 + 40 + i * (W - 80) / 8, i % 2 ? 208 : 188, 9, 0, TAU); x.fill(); }
        x.beginPath(); x.ellipse(800, 108, W / 2 - 4, 24, 0, 0, TAU); x.fillStyle = '#8E1535'; x.fill(); x.stroke();
        x.beginPath(); x.ellipse(800, 112, W / 2 - 22, 15, 0, 0, TAU); x.fillStyle = '#FF6F91'; x.fill();
      }

      function drawNote(ctx, x, y, s, note, rot, alpha) {
        const sz = 70 * s;
        ctx.globalAlpha = alpha;
        ctx.translate(x, y); ctx.rotate(rot);
        ctx.drawImage(berry[note.kind], -sz / 2, -sz / 2, sz, sz);
        ctx.rotate(-rot);
        if (note.gold) { ctx.beginPath(); ctx.arc(0, 0, sz * 0.52, 0, TAU); ctx.lineWidth = 4; ctx.strokeStyle = '#FFE14D'; ctx.stroke(); }
        ctx.drawImage(letters[note.kind], -sz * 0.36, -sz * 0.36, sz * 0.72, sz * 0.72);
        ctx.translate(-x, -y);
        ctx.globalAlpha = 1;
      }

      function draw(ctx) {
        const tr = ctx.getTransform && ctx.getTransform(), k = Math.min(2, Math.max(1, (tr && tr.a) || 1));
        if (!bg || Math.abs(k - bgK) > 0.05) {
          bgK = k; bg = mkCanvas(Math.ceil(1600 * k), Math.ceil(900 * k));
          const x = bg.getContext('2d'); x.scale(k, k); paintStatic(x);
        }
        ctx.drawImage(bg, 0, 0, 1600, 900);
        const t = songT(), playing = !G.frozen && !over;
        // пар и крышка пританцовывают
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (let i = 0; i < 6; i++) {
          const q = (clock * 0.5 + i / 6) % 1;
          ctx.beginPath(); ctx.arc(590 + i * 84 + Math.sin(clock * 2 + i) * 14, 108 - q * 30, 7 + 12 * Math.sin(q * Math.PI), 0, TAU); ctx.fill();
        }
        // морда кастрюли поёт в такт
        const mo = 8 + beatK * 14;
        ctx.fillStyle = '#2B1A3D';
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(800 + s * 54, 146, 8, 0, TAU); ctx.fill(); }
        ctx.beginPath(); ctx.ellipse(800, 172, 26 + beatK * 5, mo, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#FF7D9C'; ctx.beginPath(); ctx.ellipse(800, 172 + mo * 0.45, 14, mo * 0.4, 0, 0, TAU); ctx.fill();

        // ноты
        for (const p of G.players) {
          const d = p.data;
          for (let i = Math.max(0, d.head - 3); i < total; i++) {
            const note = notes[i], left = note.t - t;
            if (left > TRAVEL) break;
            const st = d.state[i];
            if (st === 1 || left < -0.45) continue;
            const q = 1 - left / TRAVEL, side = (note.kind ? -1 : 1) * laneW * 0.16;
            const y = Y_TOP - 24 + (Y_HIT - Y_TOP + 24) * q;
            const x = laneX(d, q) + side * Math.min(1, q);
            drawNote(ctx, x, y, (0.42 + 0.5 * Math.min(1, q)) * Math.min(1, laneW / 185), note, q * 7 * (note.kind ? -1 : 1), st === 2 || q > 1.13 ? 0.3 : Math.min(1, q * 8));
          }
          for (let k2 = 0; k2 < 2; k2++) if (d.press[k2] > 0) {
            ctx.beginPath(); ctx.arc(d.x + (k2 ? -1 : 1) * laneW * 0.16, Y_HIT, 36 + (0.14 - d.press[k2]) * 90, 0, TAU);
            ctx.lineWidth = 6; ctx.strokeStyle = COL[k2]; ctx.stroke();
          }
        }

        // желейки, серии, имена
        for (const p of G.players) {
          const d = p.data, m = mult(d.combo);
          G.drawJelly(ctx, p, { name: false, emote: d.emo, scale: 1 + (m - 1) * 0.045 });
          if (d.judgeT < 0.6) {
            const pop = d.judgeT < 0.12 ? 1.3 - d.judgeT * 2.5 : 1;
            D.text(ctx, d.judge, d.x, Y_HIT - 62 - d.judgeT * 26, { size: Math.round(Math.min(30, laneW * 0.12) * pop), color: d.judgeC, outline: 7, outlineColor: '#FFFFFF' });
          }
          const pw = Math.min(laneW - 10, 190);
          D.panel(ctx, d.x - pw / 2, Y_NAME - 20, pw, 62, { r: 14, lw: 3, shadow: false });
          D.text(ctx, p.name, d.x, Y_NAME - 2, { size: 20, font: 'hand' });
          D.text(ctx, String(p.score), d.x, Y_NAME + 24, { size: 25, });
          ctx.fillStyle = p.color; ctx.fillRect(d.x - pw / 2 + 12, Y_NAME + 37, pw - 24, 4);
          if (d.combo >= 3) D.text(ctx, 'серия ' + d.combo + (m > 1 ? ' ×' + m : ''), d.x, Y_NAME + 60, { size: 18, font: 'hand', color: '#FFFFFF', outline: 5 });
        }
        // нотки над поющими
        ctx.lineWidth = 3; ctx.strokeStyle = INK;
        for (const f of flyers) {
          if (!f.on || f.t < 0) continue;
          const x = f.x + Math.sin(f.t * 8 + f.x) * 12, y = f.y - f.t * 90, s = f.s;
          ctx.globalAlpha = 1 - f.t;
          ctx.fillStyle = f.c;
          ctx.beginPath(); ctx.ellipse(x, y, 9 * s, 7 * s, -0.4, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x + 8 * s, y - 2); ctx.lineTo(x + 8 * s, y - 26 * s); ctx.lineTo(x + 17 * s, y - 18 * s); ctx.stroke();
          ctx.globalAlpha = 1;
        }
        // название части и отсчёт
        if (playing && t < 0 && t > -3 * BEAT) {
          const c = Math.ceil(-t / BEAT);
          D.text(ctx, String(c), 800, 420, { size: 130, color: '#FFE14D', outline: 16 });
        }
        if (bannerT > 0 && !over) {
          const a = Math.min(1, bannerT / 0.3);
          ctx.globalAlpha = a;
          D.text(ctx, banner, 800, 302, { size: 46, color: '#FFE14D', outline: 11 });
          ctx.globalAlpha = 1;
        }
        // сколько песни прошло
        const prog = Math.max(0, Math.min(1, t / songEnd));
        D.rr(ctx, 1190, 24, 260, 18, 9); ctx.fillStyle = '#FFF8E7'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        if (prog > 0.02) { D.rr(ctx, 1190, 24, 260 * prog, 18, 9); ctx.fillStyle = '#FF4F79'; ctx.fill(); ctx.stroke(); }
        D.text(ctx, 'песня', 1320, 62, { size: 20, font: 'hand' });
      }

      function quiet() {   // общая мелодия мешала бы песне
        if (window.SFX && SFX.music) { SFX.music(false); musicOff = true; }
      }

      return {
        start() { buildSong(); layout(); if (G.fx) G.fx.floorY = 2000; },

        update(dt) {
          if (!musicOff) quiet();
          const t = songT();
          while (evI < ev.length && ev[evI].t <= t) {
            const e = ev[evI++];
            if (t - e.t < 0.2) tune(e.s, e.v, e.p);      // после лага не вываливаем всё разом
          }
          while (curPart + 1 < parts.length && t >= parts[curPart + 1].t - BEAT) {
            curPart++;
            banner = parts[curPart].title; bannerT = 2.2;
          }
          for (const p of G.players) {
            if (p.inp.aPressed) press(p, 0);
            if (p.inp.bPressed) press(p, 1);
            expire(p);
          }
          animate(dt, true);
          if (t > songEnd + 1.3 && !finished) { finished = true; over = true; G.finish(); }
        },

        idle(dt) {
          if (G.time > 0.5 && !over) over = true;
          animate(dt, false);
          if (!over) return;
          let best = -1;
          for (const p of G.players) best = Math.max(best, p.score);
          for (const p of G.players) {
            if (p.score !== best || !p.jelly || p.jelly.celebrating) continue;
            if (p.jelly.celebrate) p.jelly.celebrate();
            emote(p.data, 'Браво мне!', 1.2);
            G.burst('confetti', p.data.x, Y_JEL - 120, { n: 26, power: 0.8 });
          }
        },

        bot,
        timeUp() { over = true; G.finish(); },
        draw,

        destroy() {
          // вернуть фоновую мелодию, если она включена в настройках
          if (musicOff && window.SFX && SFX.music && location.pathname.indexOf('/dev/') < 0) {
            let on = true;
            try { on = JSON.parse(localStorage.getItem('zheleyki-host-settings') || '{}').music !== false; } catch (e) { /* по умолчанию играет */ }
            if (on) SFX.music(true, 'game');
          }
          bg = null; notes = []; ev = []; lanes.length = 0;
        },
      };
    },
  });
})();
