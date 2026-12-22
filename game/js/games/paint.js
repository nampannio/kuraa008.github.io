/* Мини-игра «Варенье по скатерти»: вид сверху, каждое желе красит клетки скатерти своим вареньем. */
ZH.registerGame({
  id: 'paint',
  name: 'Варенье по скатерти',
  goal: 'Едь по скатерти и закрашивай клетки своим вареньем — можно перекрашивать чужие. Половник — большая клякса, ложка — ускорение.',
  controls: 'Джойстик — куда ехать',
  pad: { layout: 'stick' },
  time: 45,
  showScores: true,

  create(G) {
    const D = G.draw, INK = G.INK;
    const COLS = 32, ROWS = 14, CS = 50, X0 = 0, Y0 = 90;
    const FW = COLS * CS, FH = ROWS * CS, TOTAL = COLS * ROWS;
    const BASE_SPEED = 440, BRUSH = 30, BRUSH_BIG = 46;

    const owner = new Int8Array(TOTAL).fill(-1);
    const born = new Float32Array(TOTAL).fill(-9);
    let counts = [];
    let bonuses = [], waves = [], bonusT = 5, statusT = 0, leftTick = 99;
    let cols = [];          // цвета по игрокам: [основной, второй оттенок для шахматки]

    function mix(a, b, k) {
      if (typeof a !== 'string' || a.length !== 7) return a || '#FF4F79';
      const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
      const f = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
      return 'rgb(' + f(16) + ',' + f(8) + ',' + f(0) + ')';
    }
    function say(text, t) { G.status(text); statusT = t || 2; }

    /* ---------- закраска ---------- */
    function paintCell(idx, c, r) {
      const i = r * COLS + c, o = owner[i];
      if (o === idx) return 0;
      if (o >= 0) { counts[o]--; G.players[o].score = counts[o]; }
      owner[i] = idx; counts[idx]++; G.players[idx].score = counts[idx];
      born[i] = G.time;
      return o >= 0 ? 2 : 1;
    }
    // круглая кисть; возвращает 0 — ничего, 1 — закрасили новое, 2 — были чужие клетки
    function brush(idx, x, y, rad) {
      const c0 = Math.max(0, Math.floor((x - rad - X0) / CS)), c1 = Math.min(COLS - 1, Math.floor((x + rad - X0) / CS));
      const r0 = Math.max(0, Math.floor((y - rad - Y0) / CS)), r1 = Math.min(ROWS - 1, Math.floor((y + rad - Y0) / CS));
      let res = 0;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const cx = X0 + c * CS + CS / 2, cy = Y0 + r * CS + CS / 2;
          if ((cx - x) * (cx - x) + (cy - y) * (cy - y) <= rad * rad) res = Math.max(res, paintCell(idx, c, r));
        }
      }
      return res;
    }
    function cellAt(x, y) {
      const c = Math.floor((x - X0) / CS), r = Math.floor((y - Y0) / CS);
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return -2;
      return owner[r * COLS + c];
    }

    /* ---------- движение ---------- */
    function moveAndAnimate(dt, painting) {
      for (const p of G.players) {
        if (p.ctrl && p.body) p.ctrl.update(dt, G.ctrlInput(p));
      }
      if (G.w) G.w.step(dt);
      for (const p of G.players) {
        const b = p.body;
        if (!b || !p.jelly) continue;
        const d = p.data;
        const idx = d.idx;
        // след: от прошлой точки к новой шагами
        if (painting) {
          const rad = d.boost > 0 ? BRUSH_BIG : BRUSH;
          const lx = d.lx != null ? d.lx : b.x, ly = d.ly != null ? d.ly : b.y;
          const dist = Math.hypot(b.x - lx, b.y - ly);
          const steps = Math.max(1, Math.ceil(dist / 16));
          let res = 0;
          for (let s = 1; s <= steps; s++) res = Math.max(res, brush(idx, lx + (b.x - lx) * s / steps, ly + (b.y - ly) * s / steps, rad));
          d.fxT = (d.fxT || 0) - dt;
          if (res && d.fxT <= 0) {
            d.fxT = res === 2 ? 0.1 : 0.16;
            G.burst('stars', b.x, b.y + 14, { n: 1, power: 0.25, color: p.color, scale: 0.55 });
            if (!p.bot && (d.plopT = (d.plopT || 0) - 0.16) <= 0) { d.plopT = 0.28; G.sfx('plop', { vol: 0.18, pitch: res === 2 ? 1.25 : 1 }); }
          }
        }
        d.lx = b.x; d.ly = b.y;
        // ложка: ускорение
        if (d.boost > 0) {
          d.boost -= dt;
          if (p.ctrl) p.ctrl.runSpeed = BASE_SPEED * 1.55;
          d.sparkT = (d.sparkT || 0) - dt;
          if (d.sparkT <= 0) { d.sparkT = 0.12; G.burst('dust', b.x, b.y + 20, { n: 2, power: 0.4, dir: b.vx > 0 ? -1 : 1 }); }
          if (d.boost <= 0 && p.ctrl) p.ctrl.runSpeed = BASE_SPEED;
        }
        // желе: вид сбоку, но бежит «по земле»
        const sp = Math.hypot(b.vx, b.vy);
        const vxEff = Math.abs(b.vx) >= Math.abs(b.vy) * 0.6 ? b.vx : (p.ctrl && p.ctrl.facing < 0 ? -1 : 1) * Math.abs(b.vy) * 0.6;
        const q = G.w ? G.w.lerp(b) : b;
        p.jelly.update(dt, { x: q.x, y: q.y, vx: sp > 30 ? vxEff : 0, vy: 0, grounded: true, facing: p.ctrl ? p.ctrl.facing : 1 });
        if (d.emoteT > 0) d.emoteT -= dt;
      }
    }

    /* ---------- бонусы ---------- */
    function spawnBonus() {
      const kind = Math.random() < 0.5 ? 'ladle' : 'spoon';
      for (let tries = 0; tries < 12; tries++) {
        const x = G.rand(X0 + 140, X0 + FW - 140), y = G.rand(Y0 + 110, Y0 + FH - 110);
        let ok = true;
        for (const o of bonuses) if (Math.hypot(o.x - x, o.y - y) < 260) ok = false;
        for (const p of G.players) if (p.body && Math.hypot(p.body.x - x, p.body.y - y) < 130) ok = false;
        if (!ok) continue;
        bonuses.push({ kind, x, y, t: 0, life: 10 });
        G.sfx('blip', { vol: 0.4, pitch: 1.5 });
        G.burst('ring', x, y, { color: '#FFE9A8', radius: 70 });
        if (kind === 'ladle') say('Появился половник!', 1.6); else say('Появилась ложка!', 1.6);
        return;
      }
    }
    function takeBonus(p, o) {
      const b = p.body, d = p.data;
      if (o.kind === 'ladle') {
        waves.push({ idx: d.idx, p, x: o.x, y: o.y, t: 0 });
        G.sfx('splat', { vol: 0.8, pitch: 0.8 }); G.sfx('slurp', { vol: 0.5 });
        G.shake(6); G.buzz(p, 160);
        G.burst('drops', o.x, o.y, { n: 24, power: 0.9, color: p.color });
        G.burst('ring', o.x, o.y, { color: p.color, radius: 170 });
        d.emote = 'Кляксааа!'; d.emoteT = 1.2;
      } else {
        d.boost = 5;
        G.sfx('whoosh', { vol: 0.6, pitch: 1.4 }); G.sfx('boing', { vol: 0.4, pitch: 1.4 });
        G.burst('stars', b.x, b.y, { n: 8, power: 0.7, color: '#FFC21A' });
        G.buzz(p, 120);
        d.emote = 'Ух-ты!'; d.emoteT = 1.0;
        if (p.jelly) p.jelly.squash(0.6);
      }
    }

    function tickWaves(dt) {
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i];
        w.t += dt;
        const k = G.ease(w.t / 0.4);
        brush(w.idx, w.x, w.y, 28 + 140 * k);
        if (w.t >= 0.4) waves.splice(i, 1);
      }
    }

    /* ---------- боты ---------- */
    function pickTarget(p) {
      const b = p.body, d = p.data, L = G.level, idx = d.idx;
      let best = null, bs = -1e9;
      const K = 5 + Math.floor(L * 20);
      const vx = b.vx, vy = b.vy, vl = Math.hypot(vx, vy) || 1;
      for (let s = 0; s < K; s++) {
        const c = (Math.random() * COLS) | 0, r = (Math.random() * ROWS) | 0;
        const o = owner[r * COLS + c];
        if (o === idx) continue;
        const x = X0 + c * CS + CS / 2, y = Y0 + r * CS + CS / 2;
        const dist = Math.hypot(x - b.x, y - b.y);
        let fresh = 0;
        for (const dd of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
          const cc = c + dd[0], rr = r + dd[1];
          if (cc >= 0 && rr >= 0 && cc < COLS && rr < ROWS && owner[rr * COLS + cc] !== idx) fresh++;
        }
        const align = ((x - b.x) * vx + (y - b.y) * vy) / (dist * vl + 1);
        let sc = (o === -1 ? 1 : 1.7) * 200 + fresh * 14 * L - dist * 0.32 + align * 40 * L;
        // впятером и больше: не лезть туда, куда уже бежит другой бот
        if (G.players.length > 4) for (const q of G.players) if (q !== p && q.bot && q.data.tgt && Math.abs(q.data.tgt.x - x) < 220 && Math.abs(q.data.tgt.y - y) < 220) sc -= 110;
        if (sc > bs) { bs = sc; best = { x, y }; }
      }
      // бонусы
      for (const o of bonuses) {
        const dist = Math.hypot(o.x - b.x, o.y - b.y);
        const sc = (o.kind === 'ladle' ? 330 : 250) - dist * 0.25;
        if (Math.random() < 0.3 + 0.6 * L && sc > bs) { bs = sc; best = { x: o.x, y: o.y, bonus: o }; }
      }
      return best || { x: G.rand(120, 1480), y: G.rand(Y0 + 80, Y0 + FH - 80) };
    }

    return {
      start() {
        G.world({ topDown: true });
        G.w.addSolid({ x: -400, y: -400, w: 2400, h: 400 + Y0, kind: 'solid', tag: 'wall' });
        G.w.addSolid({ x: -400, y: Y0 + FH, w: 2400, h: 400, kind: 'solid', tag: 'wall' });
        if (G.fx) G.fx.floorY = Y0 + FH;
        const n = G.players.length;
        counts = new Array(n).fill(0);
        // цвета: одинаковые вкусы различаем оттенком
        const seen = {};
        cols = G.players.map((p) => {
          const k = p.color;
          seen[k] = (seen[k] || 0) + 1;
          const base = seen[k] === 1 ? k : (seen[k] % 2 ? mix(k, '#FFFFFF', 0.25 * (seen[k] >> 1)) : mix(k, '#2B1A3D', 0.22 * (seen[k] >> 1)));
          return [base, mix(base, '#FFFFFF', 0.14), seen[k] > 1];
        });
        G.players.forEach((p, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          const x = X0 + FW / 2 + Math.cos(a) * 560, y = Y0 + FH / 2 + Math.sin(a) * 240;
          G.spawn(p, x, y, { runSpeed: BASE_SPEED, accel: 3000, brake: 3600 }, { r: 36 });
          p.data.idx = i; p.data.boost = 0; p.data.lx = x; p.data.ly = y;
          brush(i, x, y, 75);       // домашняя клякса
        });
        say('Красим скатерть!', 3);
      },

      idle(dt) { moveAndAnimate(dt, false); },

      update(dt) {
        for (const p of G.players) p.inp.bPressed = false;   // кнопок нет: Shift на клавиатуре не должен давать рывок
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        // бонусы
        bonusT -= dt;
        if (bonusT <= 0 && bonuses.length < 2) { bonusT = G.rand(5, 8); spawnBonus(); }
        for (let i = bonuses.length - 1; i >= 0; i--) {
          const o = bonuses[i];
          o.t += dt;
          if (o.t > o.life) { bonuses.splice(i, 1); continue; }
          for (const p of G.players) {
            if (!p.body) continue;
            if (Math.hypot(p.body.x - o.x, p.body.y - o.y) < 64) { takeBonus(p, o); bonuses.splice(i, 1); break; }
          }
        }
        moveAndAnimate(dt, true);
        tickWaves(dt);
        // отсчёт последних секунд
        const sec = Math.ceil(G.left);
        if (sec <= 5 && sec !== leftTick && sec > 0) { leftTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.2 }); if (sec === 5) say('Последние секунды!', 2); }
      },

      timeUp() {
        let lead = null;
        for (const p of G.players) if (!lead || p.score > lead.score) lead = p;
        if (lead && lead.body) {
          if (lead.jelly && lead.jelly.celebrate) lead.jelly.celebrate();
          G.burst('confetti', lead.body.x, lead.body.y - 30, { n: 40, power: 0.8 });
        }
        G.sfx('whistle', { vol: 0.6 });
      },

      bot(p, dt) {
        const b = p.body, d = p.data, L = G.level;
        if (!b) return;
        d.think = (d.think || 0) - dt;
        const t = d.tgt;
        if (!t || d.think <= 0 || Math.hypot(t.x - b.x, t.y - b.y) < 34 || (t.bonus && bonuses.indexOf(t.bonus) < 0)) {
          d.tgt = pickTarget(p);
          d.think = 0.6 + (1 - L) * 1.1;
        }
        const tx = d.tgt.x - b.x, ty = d.tgt.y - b.y, l = Math.hypot(tx, ty) || 1;
        const k = 0.72 + 0.28 * L;
        p.inp.x = tx / l * k; p.inp.y = ty / l * k;
        p.inp.a = false; p.inp.b = false;
      },

      draw(ctx) {
        // кромка скатерти и жёсткая тень
        ctx.fillStyle = 'rgba(43,26,61,0.9)'; ctx.fillRect(X0 + 8 - 10, Y0 + 8 - 10, FW + 20, FH + 20);
        ctx.fillStyle = G.CLOTH; ctx.fillRect(X0 - 10, Y0 - 10, FW + 20, FH + 20);
        ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeRect(X0 - 10, Y0 - 10, FW + 20, FH + 20);
        // клетки
        const tm = G.time;
        // соседние клетки одного цвета в строке (своего — по шахматке) красим без лишних вызовов:
        // сначала полосой цвет «чётных», потом поверх только «нечётные»; только что закрашенные — поштучно
        for (let r = 0; r < ROWS; r++) {
          const y = Y0 + r * CS;
          for (let c = 0; c < COLS;) {
            const o = owner[r * COLS + c];
            let e = c + 1;
            while (e < COLS && owner[r * COLS + e] === o) e++;
            ctx.fillStyle = o < 0 ? '#FFF8E7' : cols[o] ? cols[o][0] : '#FF4F79';
            ctx.fillRect(X0 + c * CS, y, (e - c) * CS, CS);
            c = e;
          }
          let last = null;
          for (let c = (r + 1) & 1; c < COLS; c += 2) {
            const o = owner[r * COLS + c];
            const col = o < 0 ? '#F6CDD2' : cols[o] ? cols[o][1] : '#FF4F79';
            if (col !== last) ctx.fillStyle = last = col;
            ctx.fillRect(X0 + c * CS, y, CS, CS);
          }
        }
        // свежая краска чуть «вспухает»
        for (let i = 0; i < COLS * ROWS; i++) {
          const o = owner[i], age = tm - born[i];
          if (o < 0 || !(age < 0.22)) continue;
          const c = i % COLS, r = (i / COLS) | 0, g = (1 - age / 0.22) * 6;
          ctx.fillStyle = cols[o] ? cols[o][(c + r) & 1] : '#FF4F79';
          ctx.fillRect(X0 + c * CS - g, Y0 + r * CS - g, CS + g * 2, CS + g * 2);
        }
        // одинаковый вкус у двух игроков: второго отличаем косой штриховкой
        ctx.beginPath();
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const o = owner[r * COLS + c];
            if (o >= 0 && cols[o] && cols[o][2]) { const x = X0 + c * CS, y = Y0 + r * CS; ctx.moveTo(x + 8, y + CS - 8); ctx.lineTo(x + CS - 8, y + 8); }
          }
        }
        ctx.strokeStyle = 'rgba(43,26,61,0.3)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt';
        // границы территорий
        ctx.beginPath();
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const o = owner[r * COLS + c];
            const x = X0 + c * CS, y = Y0 + r * CS;
            if (c + 1 < COLS && owner[r * COLS + c + 1] !== o) { ctx.moveTo(x + CS, y); ctx.lineTo(x + CS, y + CS); }
            if (r + 1 < ROWS && owner[(r + 1) * COLS + c] !== o) { ctx.moveTo(x, y + CS); ctx.lineTo(x + CS, y + CS); }
          }
        }
        ctx.strokeStyle = 'rgba(43,26,61,0.5)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeRect(X0, Y0, FW, FH);

        // бонусы
        for (const o of bonuses) drawBonus(ctx, o);

        // желе (по глубине)
        const list = G.players.filter((p) => p.jelly).sort((a, b) => (a.body ? a.body.y : 0) - (b.body ? b.body.y : 0));
        for (const p of list) {
          const b = p.body;
          if (b && p.data.boost > 0) {
            // полосы скорости
            ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
            const dir = b.vx >= 0 ? -1 : 1;
            for (let k = 0; k < 3; k++) { const yy = b.y - 20 + k * 24; ctx.beginPath(); ctx.moveTo(b.x + dir * 50, yy); ctx.lineTo(b.x + dir * (80 + (k % 2) * 18), yy); ctx.stroke(); }
          }
          G.drawJelly(ctx, p, { emote: p.data.emoteT > 0 ? p.data.emote : null });
        }

        // полоса процентов
        const by = Y0 + FH + 10, bh = 26;      // выше полоски очков внизу экрана — не налезает
        ctx.fillStyle = 'rgba(43,26,61,0.9)'; ctx.fillRect(X0 + 6, by + 6, FW - 12, bh);
        ctx.fillStyle = '#FFF8E7'; ctx.fillRect(X0 + 0, by, FW, bh);
        let x = X0;
        const painted = counts.reduce((s, v) => s + v, 0);
        G.players.forEach((p, i) => {
          const w = FW * counts[i] / TOTAL;
          if (w < 0.5) return;
          ctx.fillStyle = cols[i][0]; ctx.fillRect(x, by, w, bh);
          if (w > 62) D.text(ctx, Math.round(100 * counts[i] / TOTAL) + '%', x + w / 2, by + bh / 2 + 1, { size: 19, color: '#FFFFFF', outline: 5 });
          x += w;
        });
        ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeRect(X0, by, FW, bh);
        ctx.lineWidth = 2.5;
        x = X0;
        ctx.beginPath();
        G.players.forEach((p, i) => { x += FW * counts[i] / TOTAL; if (counts[i] > 0 && x < X0 + FW - 1) { ctx.moveTo(x, by); ctx.lineTo(x, by + bh); } });
        ctx.stroke();
        void painted;
      },
    };

    function drawBonus(ctx, o) {
      const t = o.t, life = o.life;
      const appear = G.ease(t / 0.35), blink = life - t < 2 && Math.floor(t * 8) % 2 === 0;
      ctx.save();
      ctx.translate(o.x, o.y + Math.sin(t * 4) * 4);
      ctx.scale(appear, appear);
      if (blink) ctx.globalAlpha = 0.45;
      // жёсткая тень и вращающееся кольцо
      ctx.fillStyle = 'rgba(43,26,61,0.25)'; ctx.beginPath(); ctx.ellipse(8, 30, 34, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.setLineDash([10, 10]); ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.arc(0, 0, 54, 0, Math.PI * 2); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.restore();
      ctx.rotate(-0.7);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (o.kind === 'ladle') {
        // ручка и ковш (половник)
        ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, 62); ctx.strokeStyle = INK; ctx.lineWidth = 15; ctx.stroke();
        ctx.strokeStyle = '#D9DCE6'; ctx.lineWidth = 8; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -10, 26, 0, Math.PI * 2); ctx.fillStyle = '#D9DCE6'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -10, 17, 0, Math.PI * 2); ctx.fillStyle = '#FF4F79'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
      } else {
        // деревянная ложка
        ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, 64); ctx.strokeStyle = INK; ctx.lineWidth = 14; ctx.stroke();
        ctx.strokeStyle = '#C98B55'; ctx.lineWidth = 7; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, -8, 19, 28, 0, 0, Math.PI * 2); ctx.fillStyle = '#C98B55'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(-5, -14, 4, 11, 0.1, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
      }
      ctx.restore();
      // ценник
      ctx.save();
      ctx.translate(o.x, o.y + 78);
      ctx.scale(appear, appear);
      if (blink) ctx.globalAlpha = 0.45;
      const label = o.kind === 'ladle' ? 'Половник' : 'Ложка';
      ctx.font = '22px Pangolin, cursive';
      const tw = ctx.measureText(label).width + 22;
      D.panel(ctx, -tw / 2, -16, tw, 32, { r: 8, fill: G.BUTTER, lw: 3, shadow: false });
      D.text(ctx, label, 0, 1, { size: 22, font: 'hand' });
      ctx.restore();
    }
  },
});
