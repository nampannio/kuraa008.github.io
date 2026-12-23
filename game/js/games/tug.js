/* Мини-игра «Перетяни спагетти»: две команды тянут огромную макаронину над миской соуса.
   Ритм общий на команду: по шкале бежит вилка, жми «А» в зелёной зоне. «Б» — упереться. */
ZH.registerGame({
  id: 'tug',
  name: 'Перетяни спагетти',
  goal: 'Жми «Тяни!», когда вилка вашей команды в зелёной зоне. Вся команда попала разом — супер-рывок. Утащите соперников в соус!',
  controls: 'А — рывок (один раз за проход вилки) · Б — держи, чтобы упереться, пока тянет соперник',
  pad: { layout: 'mash', a: 'Тяни!', b: 'Упрись', hint: 'Тяни, когда вилка в зелёном!', about: 'Один раз за проход вилки — в зелёной зоне. «Упрись» держи, пока тянут соперники.' },
  time: 80,
  team: true,
  maps: [
    { id: 'sauce', name: 'Скользкий соус' },
    { id: 'fan', name: 'Вентилятор' },
    { id: 'cat', name: 'Кот-воришка' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const MAP = G.map || 'sauce';
    const TABLE = 724, JR = 44, JY = TABLE - JR, ROPE = JY + 16;
    const WIN = 200, FRONT = 260, GAP = 92, KICK = 150;
    const TEAMS = [
      { name: 'Клубничные', color: '#D7263D', light: '#FF6F91', sign: -1 },   // тянут влево
      { name: 'Черничные', color: '#3E55D6', light: '#5BC0EB', sign: 1 },
    ];
    const T = TEAMS.map((t, i) => ({ i, ...t, members: [], c: i ? 0.5 : 0, zc: 0.68, zw: 0.24, cycle: 0, hits: 0, allDone: false, won: 0, flash: 0, slick: 0, pullT: 0 }));

    let pos = 0, vel = 0, age = 0, pause = 0, fallen = -1, banner = null, lastSec = 99, hot = false, statusT = 0, over = false;
    let evT = 7, evWarn = false, wind = 0, windDir = 1, catT = -1, slickNext = 0;

    function say(t, s) { G.status(t); statusT = s || 2; }
    function period() { return (1.55 - 0.45 * Math.min(1, G.time / 65)) * (G.left <= 15 ? 0.86 : 1); }

    function newZone(t) {
      const shrink = 1 - 0.22 * Math.min(1, G.time / 75);
      t.zw = G.rand(0.19, 0.29) * shrink;
      t.zc = G.rand(0.48, 0.97 - t.zw / 2);
    }
    function newCycle(t) {
      t.cycle++; t.hits = 0; t.allDone = false;
      newZone(t);
      for (const p of t.members) { p.data.pressed = false; p.data.mark = -1; p.data.plan = null; }
    }

    /* ---------- рывки ---------- */
    function braced(t) {
      if (!t.members.length) return 0;
      let n = 0;
      for (const p of t.members) if (p.data.brace) n++;
      return n / t.members.length;
    }
    function yank(t, str) {
      const o = T[1 - t.i];
      let k = 1;
      if (str > 0 && !(o.slick > 0)) k = 1 - 0.72 * braced(o);
      const ramp = 1 + Math.min(2, age / 18) + (G.left <= 15 ? 0.5 : 0);
      vel += t.sign * str * k * KICK * ramp;
      if (str > 0 && k < 0.7) { o.flash = 0.35; G.sfx('clunk', { vol: 0.35, pitch: 0.9 }); }
    }

    function press(p) {
      const d = p.data, t = T[d.team];
      if (d.brace) return;
      if (d.pressed) {
        // повторное нажатие за проход — только ноги заплетаются
        if (d.slip <= 0) slip(p, t, 0.05);
        return;
      }
      d.pressed = true; d.mark = t.c;
      const off = Math.abs(t.c - t.zc);
      const n = t.members.length;
      if (off <= t.zw / 2) {
        const perfect = off <= t.zw * 0.17;
        d.good = perfect ? 2 : 1;
        p.score++;
        t.hits++;
        d.pullT = 0.35;
        t.pullT = 0.3;
        yank(t, (perfect ? 1.35 : 1) / n);
        G.sfx(perfect ? 'pop' : 'blip', { vol: 0.45, pitch: perfect ? 1.3 : 1 });
        G.buzz(p, perfect ? 70 : 35);
        if (p.jelly) p.jelly.squash(0.5);
        d.say = perfect ? 'В точку!' : 'Тяни!'; d.sayT = 0.6; d.sayC = '#1E9E8F';
        if (t.hits >= n && !t.allDone && (n > 1 || perfect)) superPull(t);
      } else {
        d.good = 0;
        slip(p, t, 0.12);
      }
    }
    function slip(p, t, str) {
      const d = p.data;
      d.slip = 0.7;
      yank(t, -str * (t.slick > 0 ? 2.2 : 1) / t.members.length);
      d.say = 'Мимо!'; d.sayT = 0.6; d.sayC = '#D7263D';
      if (p.jelly) p.jelly.poke(t.sign * -1, 0.4, 0.8);
      G.sfx('wobble', { vol: 0.3, pitch: 1.3 });
    }
    function superPull(t) {
      t.allDone = true;
      const n = t.members.length;
      yank(t, 0.16 + 0.12 * Math.min(4, n));
      t.pullT = 0.6;
      banner = { t: 0, team: t.i, text: n > 1 ? 'Раз-два, взяли!' : 'Ух, мощно!' };
      G.sfx('whoosh', { vol: 0.7, pitch: 0.8 });
      G.sfx('boing', { vol: 0.5, pitch: 0.7 });
      G.shake(7);
      for (const p of t.members) { p.data.pullT = 0.5; G.buzz(p, 120); G.burst('dust', p.data.x + t.sign * -20, TABLE, { n: 4, power: 0.7, dir: -t.sign }); }
    }

    function winPull(i) {
      const t = T[i];
      t.won++;
      pause = 3;
      fallen = 1 - i;
      vel = 0;
      const o = T[fallen];
      G.burst('drops', 800, TABLE, { color: '#E0432C', n: 50, power: 1 });
      G.burst('confetti', 800, 60, { n: 60, power: 0.9, colors: [t.color, t.light, '#FFE14D', '#FFFFFF'] });
      G.sfx('splat', { vol: 0.9, pitch: 0.65 });
      G.sfx('goal', { vol: 0.8 });
      G.shake(14);
      for (const p of t.members) { if (p.jelly) p.jelly.celebrate(); G.buzz(p, 150); }
      for (const p of o.members) { G.buzz(p, 300); p.data.brace = false; }
      say(t.won >= 3 && t.won - o.won > 0 ? t.name + ' берут матч! Играем до гудка' : t.name + ' перетянули!', 2.8);
    }

    function resetPull() {
      pos = 0; vel = 0; age = 0; fallen = -1;
      for (const t of T) { t.c = t.i ? 0.5 : 0; newCycle(t); }
      for (const p of G.players) { p.data.stam = 1; p.data.slip = 0; }
      G.sfx('whistle', { vol: 0.4 });
    }

    /* ---------- сюрпризы карт ---------- */
    function mapEvents(dt) {
      for (const t of T) t.slick = Math.max(0, t.slick - dt);
      if (wind > 0) {
        wind -= dt;
        const down = T[windDir > 0 ? 0 : 1];          // кого тащит против
        vel += windDir * KICK * 0.34 * dt * (1 - 0.75 * braced(down));
      }
      if (catT >= 0) catT += dt;
      if (catT > 1.6) catT = -1;
      evT -= dt;
      if (!evWarn && evT <= 1.6) {
        evWarn = true;
        if (MAP === 'fan') { windDir = Math.random() < 0.5 ? -1 : 1; say(windDir > 0 ? 'Сейчас подует вправо ▶' : '◀ Сейчас подует влево', 1.6); G.sfx('whoosh', { vol: 0.35, pitch: 0.6 }); }
        else if (MAP === 'cat') { say('Кот идёт! Упрись!', 1.6); G.sfx('emote', { vol: 0.6, pitch: 1.6 }); }
        else { slickNext = pos < -20 ? 0 : pos > 20 ? 1 : (slickNext ^ 1); say('Соус ползёт к команде «' + T[slickNext].name + '»!', 1.6); }
      }
      if (evT > 0) return;
      evT = G.rand(8, 11); evWarn = false;
      if (MAP === 'fan') { wind = 3.4; G.sfx('whoosh', { vol: 0.8, pitch: 0.75 }); }
      else if (MAP === 'cat') {
        catT = 0;
        const a = braced(T[0]), b = braced(T[1]);
        // кто хуже упёрся, того и утащило; поровну — кот помогает отстающим
        const dir = a > b + 0.05 ? -1 : b > a + 0.05 ? 1 : (pos > 0 ? -1 : 1);
        vel += dir * KICK * (0.45 + Math.abs(a - b) * 0.5) * (1 + Math.min(1, age / 20));
        G.sfx('grab', { vol: 0.7 }); G.shake(8);
        G.popup('Мяу!', 800, ROPE - 20, '#FF7A1A');
      } else {
        T[slickNext].slick = 5;
        G.sfx('splat', { vol: 0.7, pitch: 0.9 });
        G.burst('drops', 800 + T[slickNext].sign * 360, TABLE, { color: '#E0432C', n: 24, power: 0.7 });
      }
    }

    /* ---------- боты ---------- */
    function bot(p, dt) {
      const d = p.data, t = T[d.team], o = T[1 - d.team], L = G.level;
      p.inp.a = false; p.inp.x = 0; p.inp.y = 0;
      if (pause > 0) { p.inp.b = false; return; }
      if (!d.plan) {
        const g = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
        let at;
        if (Math.random() < (1 - L) * 0.3 + 0.06) at = t.zc + (Math.random() < 0.6 ? -1 : 1) * t.zw * G.rand(0.6, 1.1);
        else at = t.zc + g * t.zw * (0.3 + (1 - L) * 0.42);
        d.plan = { at: G.clamp(at, 0.03, 0.97), done: false };
      }
      if (!d.plan.done && !d.pressed && t.c >= d.plan.at) { d.plan.done = true; p.inp.a = true; }
      // упереться, пока тянет соперник (или пока кот/ветер)
      if (d.seen !== o.cycle) {
        d.seen = o.cycle;
        const losing = pos * t.sign < -50;
        d.willBrace = Math.random() < L * (losing ? 0.7 : 0.38);
        d.braceEarly = G.rand(0.02, 0.12);
      }
      let hold = d.willBrace && o.c > o.zc - o.zw / 2 - d.braceEarly && o.c < o.zc + o.zw / 2 + 0.03;
      if (MAP === 'cat' && evWarn && evT < 0.5 && L > 0.3 && (d.n & 1) === 0) hold = true;
      if (MAP === 'fan' && wind > 0 && windDir === -t.sign && L > 0.5 && d.stam > 0.5) hold = true;
      // перед своей зелёной зоной отпускаем
      if (!d.pressed && t.c > t.zc - t.zw && t.c < t.zc + t.zw / 2) hold = false;
      p.inp.b = hold && d.stam > 0.05;
    }

    /* ---------- желейки ---------- */
    function animate(dt, live) {
      for (const t of T) {
        t.flash = Math.max(0, t.flash - dt); t.pullT = Math.max(0, t.pullT - dt);
        t.members.forEach((p, i) => {
          const d = p.data;
          d.slip = Math.max(0, d.slip - dt); d.pullT = Math.max(0, d.pullT - dt); d.sayT = Math.max(0, d.sayT - dt);
          let x = 800 + t.sign * (FRONT + i * GAP) + pos, y = JY;
          if (fallen === t.i) {
            const k = Math.min(1, (3 - pause) / 0.7);
            x += (800 + t.sign * (20 + i * 62) - x) * k * (i < 3 ? 1 : 0.8);
            y += Math.sin(k * Math.PI) * -110 + k * 40;
          } else {
            x += t.sign * (d.pullT > 0 ? Math.sin(d.pullT * 9) * 16 : 0) + (d.brace ? t.sign * 10 : 0);
            if (d.slip > 0) { x -= t.sign * Math.sin(d.slip / 0.7 * Math.PI) * 24; y += 6; }
            if (d.brace) y += 7;
          }
          d.x = x; d.y = y;
          if (p.jelly) p.jelly.lookAt(800 + pos, ROPE);
          G.place(p, x, y, { r: JR, dt, facing: -t.sign });
        });
      }
      if (banner) { banner.t += dt; if (banner.t > 1.1) banner = null; }
      void live;
    }

    /* ---------- рисование ---------- */
    let layer = null, layerK = 0;
    function paintLayer(c) {
      D.table(c, TABLE);
      // миска соуса посередине
      c.fillStyle = 'rgba(43,26,61,0.25)'; c.beginPath(); c.ellipse(808, TABLE + 52, 232, 52, 0, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(575, TABLE + 14); c.bezierCurveTo(590, TABLE + 110, 1010, TABLE + 110, 1025, TABLE + 14); c.closePath();
      c.fillStyle = '#FFF8E7'; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
      c.strokeStyle = '#5BC0EB'; c.lineWidth = 10; c.beginPath(); c.moveTo(594, TABLE + 44); c.bezierCurveTo(660, TABLE + 76, 940, TABLE + 76, 1006, TABLE + 44); c.stroke();
      c.beginPath(); c.ellipse(800, TABLE + 14, 225, 36, 0, 0, TAU); c.fillStyle = '#FFF8E7'; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
      c.beginPath(); c.ellipse(800, TABLE + 16, 204, 27, 0, 0, TAU); c.fillStyle = '#E0432C'; c.fill(); c.lineWidth = 3; c.stroke();
      c.fillStyle = '#FF7A52';
      for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(650 + i * 37, TABLE + 14 + (i % 3 - 1) * 9, 12, 4, 0, 0, TAU); c.fill(); }
      c.fillStyle = '#3F9B45';
      for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(690 + i * 72, TABLE + 20 - (i & 1) * 12, 10, 5, i, 0, TAU); c.fill(); }
      // черта победы на столе
      c.setLineDash([14, 12]); c.lineWidth = 6;
      for (const t of TEAMS) {
        const x = 800 + t.sign * WIN;
        c.strokeStyle = t.color; c.beginPath(); c.moveTo(x, TABLE - 150); c.lineTo(x, TABLE - 8); c.stroke();
      }
      c.setLineDash([]);
    }
    function drawLayer(ctx) {
      const m = ctx.getTransform(), k = Math.min(2, Math.max(0.3, Math.hypot(m.a, m.b)));
      if (!layer || Math.abs(k - layerK) > 0.02) {
        layerK = k;
        if (!layer) layer = document.createElement('canvas');
        layer.width = Math.ceil(1600 * k); layer.height = Math.ceil(900 * k);
        const c = layer.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); paintLayer(c);
      }
      ctx.drawImage(layer, 0, 0, 1600, 900);
    }

    function pasta(ctx) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const left = Math.min(800 + pos - 40, 800 + pos - FRONT - (T[0].members.length - 1) * GAP - 70);
      const right = Math.max(800 + pos + 40, 800 + pos + FRONT + (T[1].members.length - 1) * GAP + 70);
      const tense = Math.max(T[0].pullT, T[1].pullT);
      const path = () => {
        ctx.beginPath();
        for (let x = left, k = 0; ; x += 26, k++) {
          const xx = Math.min(x, right);
          const y = ROPE + Math.sin((xx - pos) * 0.045 + G.time * 9) * (2 + tense * 16)
            + (fallen >= 0 ? Math.max(0, 1 - Math.abs(xx - 800) / 320) * 60 : 0);
          k ? ctx.lineTo(xx, y) : ctx.moveTo(xx, y);
          if (xx >= right) break;
        }
      };
      path(); ctx.lineWidth = 26; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = 17; ctx.strokeStyle = '#FFD75E'; ctx.stroke();
      ctx.lineWidth = 4; ctx.strokeStyle = '#FFF2B0'; ctx.stroke();
      // бант-метка посередине
      const x = 800 + pos, y = ROPE + (fallen >= 0 ? Math.max(0, 1 - Math.abs(pos) / 320) * 60 : 0);
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.fillStyle = '#FF4F79';
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - 34, y - 22); ctx.lineTo(x - 34, y + 20); ctx.lineTo(x, y);
      ctx.lineTo(x + 34, y - 22); ctx.lineTo(x + 34, y + 20); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 10, 0, TAU); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.stroke();
    }

    function drawCat(ctx, noodle) {
      // сидит за миской; лапой тянет свой конец макаронины
      const warn = evWarn && evT > 0;
      const k = catT >= 0 ? Math.sin(Math.min(1, catT / 1.6) * Math.PI) : 0;
      const up = warn ? Math.min(1, (1.6 - evT) * 2) : catT >= 0 ? Math.min(1, (1.6 - catT) * 2) : 0;
      const x = 800, y = 470 - up * 40 + k * 30;
      ctx.lineCap = 'round';
      // третий конец макаронины — поверх стола; сам кот — за столом
      if (noodle) {
        if (up <= 0) return;
        ctx.beginPath(); ctx.moveTo(x, y + 70); ctx.quadraticCurveTo(x + 30, (y + ROPE) / 2 + 40, 800 + pos, ROPE);
        ctx.lineWidth = 18; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 10; ctx.strokeStyle = '#FFD75E'; ctx.stroke();
        return;
      }
      // туловище с хвостом: кот сидит за миской и тянется вверх вместе с головой
      const by = TABLE + 60, q = 0.8 + up * 0.35;
      ctx.lineWidth = 4; ctx.strokeStyle = INK;
      const tw = Math.sin(G.time * 3) * 26;
      ctx.beginPath(); ctx.moveTo(x + 70, by); ctx.bezierCurveTo(x + 210, by - 20, x + 130 + tw, by - 170, x + 190 + tw, by - 210);
      ctx.lineWidth = 34; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 26; ctx.strokeStyle = '#F59A2E'; ctx.stroke();
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.fillStyle = '#F59A2E';
      ctx.beginPath(); ctx.moveTo(x - 40 * q, y + 20); ctx.bezierCurveTo(x - 60 * q, y + 110, x - 118, by - 90, x - 104, by); ctx.lineTo(x + 104, by); ctx.bezierCurveTo(x + 118, by - 90, x + 60 * q, y + 110, x + 40 * q, y + 20); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF8E7'; ctx.beginPath(); ctx.ellipse(x, by - 60, 48, 84, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.moveTo(x + e * (98 - i * 7), by - 30 - i * 34); ctx.lineTo(x + e * (66 - i * 5), by - 36 - i * 34); } ctx.lineWidth = 7; ctx.strokeStyle = '#C96F12'; ctx.stroke();
      ctx.save(); ctx.translate(x, y); ctx.scale(0.8 + up * 0.35, 0.8 + up * 0.35);
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.fillStyle = '#F59A2E';
      ctx.beginPath(); ctx.moveTo(-58, -20); ctx.lineTo(-52, -78); ctx.lineTo(-16, -48); ctx.lineTo(16, -48); ctx.lineTo(52, -78); ctx.lineTo(58, -20); ctx.bezierCurveTo(80, 60, -80, 60, -58, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF8E7'; ctx.beginPath(); ctx.ellipse(0, 20, 32, 20, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      if (warn || catT >= 0) { for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 24, -10, 9, 0, TAU); ctx.fill(); } }
      else { for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 24, -10, 10, 0.15, Math.PI - 0.15); ctx.stroke(); } }
      ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(8, 10); ctx.lineTo(0, 19); ctx.closePath(); ctx.fill();
      ctx.beginPath(); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.moveTo(s * 34, 16 + i * 8); ctx.lineTo(s * 78, 8 + i * 13); } ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
      if (warn) D.text(ctx, '!', x + 96, y - 50, { size: 70, color: '#FFE14D', outline: 12 });
    }

    function drawFan(ctx) {
      const active = wind > 0, warn = evWarn && evT > 0;
      const x = windDir > 0 ? 470 : 1130, y = 440;
      ctx.lineWidth = 4; ctx.strokeStyle = INK;
      ctx.fillStyle = '#C98B55'; D.rr(ctx, x - 12, y + 40, 24, 70, 8); ctx.fill(); ctx.stroke();
      D.rr(ctx, x - 46, y + 100, 92, 20, 10); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 68, 0, TAU); ctx.fillStyle = '#FFF8E7'; ctx.fill(); ctx.stroke();
      const a = G.time * (active ? 22 : warn ? 8 : 1);
      ctx.fillStyle = '#5BC0EB';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x + Math.cos(a + i * TAU / 3) * 30, y + Math.sin(a + i * TAU / 3) * 30, 30, 16, a + i * TAU / 3, 0, TAU); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(x, y, 12, 0, TAU); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.stroke();
      if (active) {
        ctx.lineCap = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(78,150,220,0.75)'; ctx.beginPath();
        for (let i = 0; i < 9; i++) {
          const d = 90 + ((G.time * 620 + i * 137) % 540), yy = 380 + (i % 5) * 62;
          ctx.moveTo(x + windDir * d, yy); ctx.lineTo(x + windDir * (d + 70), yy);
        }
        ctx.stroke();
      }
    }

    function drawSlick(ctx) {
      for (const t of T) {
        if (t.slick <= 0) continue;
        const x = 800 + t.sign * (FRONT + (t.members.length - 1) * GAP / 2) + pos, w = 90 + t.members.length * 46;
        ctx.beginPath(); ctx.ellipse(x, TABLE + 4, w * Math.min(1, t.slick), 20, 0, 0, TAU);
        ctx.fillStyle = '#E0432C'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        D.text(ctx, 'Скользко!', x, TABLE + 46, { size: 30, color: '#FFF', outline: 8, font: 'hand' });
      }
    }

    function fork(ctx, x, y) {
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const k of [-10, 0, 10]) { ctx.moveTo(x + k, y + 34); ctx.lineTo(x + k, y + 16); }
      ctx.moveTo(x - 10, y + 16); ctx.lineTo(x + 10, y + 16); ctx.moveTo(x, y + 16); ctx.lineTo(x, y - 26);
      ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = '#E8ECF4'; ctx.stroke();
    }

    function drawGauge(ctx, t) {
      const x = t.i ? 930 : 70, y = 142, w = 600, h = 148;
      const bx = x + 26, bw = w - 52, by = y + 54, bh = 40;
      D.panel(ctx, x, y, w, h, { r: 18, fill: t.flash > 0 ? '#FFE9A8' : '#FFF8E7', lw: 4 });
      D.text(ctx, t.name, x + w / 2, y + 28, { size: 30, color: t.color });
      D.rr(ctx, bx, by, bw, bh, 12); ctx.fillStyle = '#E8D3B5'; ctx.fill();
      const zx = bx + (t.zc - t.zw / 2) * bw, zw = t.zw * bw;
      ctx.fillStyle = '#4CC96B'; ctx.fillRect(zx, by, zw, bh);
      ctx.fillStyle = '#C8F5A0'; ctx.fillRect(zx + zw * 0.33, by, zw * 0.34, bh);
      D.rr(ctx, bx, by, bw, bh, 12); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      // кто где нажал
      for (let i = 0; i < t.members.length; i++) {
        const p = t.members[i], d = p.data;
        if (d.mark < 0) continue;
        const mx = bx + d.mark * bw;
        ctx.fillStyle = d.good ? '#1E9E8F' : '#D7263D'; ctx.fillRect(mx - 3, by - 4, 6, bh + 8);
        D.portrait(ctx, p.look, mx, by + bh + 24 - (i & 1) * 4, 34, G.time);
      }
      if (pause <= 0) fork(ctx, bx + t.c * bw, by + bh / 2 - 4);
    }

    function drawScore(ctx) {
      D.panel(ctx, 700, 168, 200, 96, { r: 18, fill: '#FFE9A8', lw: 4 });
      D.text(ctx, String(T[0].won), 746, 218, { size: 62, color: TEAMS[0].color });
      D.text(ctx, ':', 800, 214, { size: 50 });
      D.text(ctx, String(T[1].won), 854, 218, { size: 62, color: TEAMS[1].color });
    }

    function drawStamina(ctx, p) {
      const d = p.data, t = T[d.team];
      const x = d.x - 32, y = TABLE + 8 + (d.n & 1) * 0;
      if (fallen === t.i) return;
      D.rr(ctx, x, y, 64, 12, 6); ctx.fillStyle = '#FFF8E7'; ctx.fill();
      ctx.fillStyle = d.locked ? '#B5A8C0' : '#FFC21A'; if (d.stam > 0.03) ctx.fillRect(x, y + 1, 64 * d.stam, 10);
      D.rr(ctx, x, y, 64, 12, 6); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    }

    return {
      start() {
        const humans = G.players.filter((p) => !p.bot), bots = G.players.filter((p) => p.bot);
        humans.forEach((p, i) => { p.data.team = i % 2; T[i % 2].members.push(p); });
        for (const p of bots) { const i = T[0].members.length <= T[1].members.length ? 0 : 1; p.data.team = i; T[i].members.push(p); }
        for (const t of T) {
          newZone(t);
          t.members.forEach((p, i) => {
            Object.assign(p.data, { n: i, pressed: false, mark: -1, good: 0, plan: null, brace: false, stam: 1, locked: false, slip: 0, pullT: 0, sayT: 0, say: '', seen: -1, x: 800 + t.sign * (FRONT + i * GAP), y: JY });
            p.score = 0;
            G.place(p, p.data.x, JY, { r: JR, facing: -t.sign });
          });
        }
        say(MAP === 'fan' ? 'Берегитесь сквозняка!' : MAP === 'cat' ? 'Кто-то мяукает…' : 'Соус скользкий!', 2.5);
      },

      idle(dt) { animate(dt, false); },

      update(dt) {
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        if (!hot && G.left <= 15) { hot = true; say('Последние 15 секунд — рывки сильнее!', 2.5); G.sfx('whistle', { vol: 0.5 }); G.shake(5); }
        const sec = Math.ceil(G.left);
        if (sec <= 5 && sec > 0 && sec !== lastSec) { lastSec = sec; G.sfx('tick', { vol: 0.5, pitch: 1.2 }); }

        if (pause > 0) {
          pause -= dt;
          if (pause <= 0) resetPull();
          animate(dt, true);
          return;
        }
        age += dt;
        const per = period();
        for (const t of T) {
          t.c += dt / per;
          if (t.c >= 1) { t.c -= 1; newCycle(t); }
        }
        // команда без людей и ботов (играют в одиночку) — тянет поварёнок-невидимка
        for (const t of T) if (!t.members.length) {
          if (t.ghost !== t.cycle && t.c >= t.zc) { t.ghost = t.cycle; if (Math.random() < 0.65) { t.pullT = 0.3; yank(t, 1); } }
        }
        for (const t of T) for (const p of t.members) {
          const d = p.data;
          // упор
          if (d.locked && !p.inp.b && d.stam > 0.3) d.locked = false;
          d.brace = !!p.inp.b && !d.locked && d.stam > 0;
          if (d.brace) { d.stam -= dt / 1.7; if (d.stam <= 0) { d.stam = 0; d.locked = true; d.brace = false; d.say = 'Уф…'; d.sayT = 0.7; d.sayC = '#2B1A3D'; } }
          else d.stam = Math.min(1, d.stam + dt / 5);
          if (p.inp.aPressed) press(p);
        }
        mapEvents(dt);
        vel *= Math.exp(-(MAP === 'sauce' ? 2.6 : 3) * dt);
        pos += vel * dt;
        if (pos <= -WIN) { pos = -WIN; winPull(0); }
        else if (pos >= WIN) { pos = WIN; winPull(1); }
        animate(dt, true);
      },

      bot,

      timeUp() {
        if (over) return;
        over = true;
        let w = -1;
        if (T[0].won !== T[1].won) w = T[0].won > T[1].won ? 0 : 1;
        else if (Math.abs(pos) > 4) w = pos < 0 ? 0 : 1;       // поровну — у кого бант ближе
        G.status('');
        G.sfx('whistle', { vol: 0.6 });
        if (w >= 0) {
          for (const p of T[w].members) { if (p.jelly) p.jelly.celebrate(); p.data.say = 'Ура!'; p.data.sayT = 9; p.data.sayC = '#1E9E8F'; G.burst('confetti', p.data.x, p.data.y - 40, { n: 18, power: 0.7 }); }
          if (T[w].members.length && T[1 - w].members.length) G.finish([T[w].members.slice(), T[1 - w].members.slice()]);
          else G.finish(T[w].members.length ? [G.players.slice()] : null);
        } else G.finish([G.players.slice()]);
      },

      draw(ctx) {
        if (MAP === 'fan') drawFan(ctx);
        if (MAP === 'cat') drawCat(ctx);
        drawLayer(ctx);
        if (MAP === 'cat') drawCat(ctx, true);
        drawSlick(ctx);
        for (const p of G.players) if (p.jelly && !p.out) G.drawJelly(ctx, p);
        pasta(ctx);
        // ладошки на макаронине и запас упора
        for (const t of T) for (const p of t.members) {
          const d = p.data;
          if (fallen !== t.i) {
            ctx.fillStyle = p.color; ctx.strokeStyle = INK; ctx.lineWidth = 3;
            for (const k of [-18, 18]) { ctx.beginPath(); ctx.arc(d.x + k, ROPE + 2, 11, 0, TAU); ctx.fill(); ctx.stroke(); }
          }
          drawStamina(ctx, p);
          if (d.brace) D.text(ctx, 'Упор!', d.x, TABLE + 36, { size: 26, color: '#FFE14D', outline: 7, font: 'hand' });
          if (d.sayT > 0) D.text(ctx, d.say, d.x, d.y - 118 - (d.n & 1) * 30, { size: 30, color: d.sayC, outline: 7, outlineColor: '#FFF', font: 'hand' });
        }
        for (const t of T) drawGauge(ctx, t);
        drawScore(ctx);
        if (banner && G.time > 0) {
          const k = Math.min(1, banner.t * 8);
          const t = T[banner.team];
          ctx.save(); ctx.translate(800 + t.sign * 340, 345); ctx.scale(k, k); ctx.rotate(t.sign * 0.05);
          D.text(ctx, banner.text, 0, 0, { size: 58, color: t.light, outline: 13 });
          ctx.restore();
        }
      },

      destroy() {
        if (layer) { layer.width = layer.height = 0; layer = null; }
      },
    };
  },
});
