/* Мини-игра «Музыкальные тарелки»: пока играет патефон, тарелки под крышками едут по кругу; музыка стихла — занимай!
   Тарелок меньше, чем желеек: кому не хватило, тот выбыл. */
ZH.registerGame({
  id: 'chairs',
  name: 'Музыкальные тарелки',
  goal: 'Пока играет патефон — танцуй. Музыка стихла, крышки взлетели — скорее на тарелку! Тарелок всегда меньше, чем желеек.',
  controls: 'Джойстик — бег · «Рывок» — быстрый бросок вперёд · «Толчок» — отпихнуть всех вокруг · Патефон умеет обманывать: икнёт и играет дальше',
  pad: { layout: 'move', a: 'Рывок', b: 'Толчок', about: 'Музыка стихла — займи тарелку. «Рывок» — бросок вперёд, «Толчок» — отпихнуть соседей.' },
  time: 150, noTimer: true, elimination: true,

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2, N = G.players.length, CX = 800, CY = 452, R = 38;
    const RX = N > 6 ? 660 : N > 4 ? 590 : 510, RY = N > 6 ? 330 : N > 4 ? 310 : 290, PR = 58;
    const COLS = ['#FF6F91', '#FFB627', '#8EDB4F', '#2EC4B6', '#4D6BFE', '#B455D6', '#FF8A3D'];
    const center = { x: CX, y: CY, r: 78 }, T = ZH.topdown(G, { x0: CX - RX - 80, y0: Math.max(128, CY - RY - 70), x1: CX + RX + 80, y1: CY + RY + 70, r: R, speed: 370, solids: [center] });
    let plates = [], st = 'music', t = 0, dur = 6, ang = 0, spin = 0.6, fake = -1, beat = 0, bi = 0, round = 0, notes = [], waves = [], groove = 0, clock = 0, sad = [];
    const TUNE = [0, 4, 7, 4, 9, 7, 4, 2, 0, 4, 7, 12, 11, 7, 9, 5];

    function setup() {
      round++;
      const n = G.alive().length, out = n >= 7 ? 2 : 1, m = Math.max(1, n - out);
      T.solids.length = 1; plates = [];
      const rx = Math.min(RX - 120, 210 + m * 44), ry = Math.min(RY - 70, 150 + m * 20);
      for (let i = 0; i < m; i++) { const q = { a: i / m * TAU, x: 0, y: 0, r: PR, by: null, lid: 0, col: COLS[(i + round) % COLS.length], pop: 0, rx, ry }; plates.push(q); T.solids.push(q); }
      st = 'music'; t = 0; dur = G.rand(4.2, 8.2) * (round > 4 ? 0.85 : 1); fake = Math.random() < 0.45 && round > 1 ? dur * G.rand(0.4, 0.7) : -1;
      spin = (Math.random() < 0.5 ? -1 : 1) * (0.42 + round * 0.05);
      for (const p of G.players) { p.data.seat = null; p.data.stuck = false; p.data.react = 0.12 + (1 - G.level) * G.rand(0.1, 0.55) + G.rand(0, 0.16); }
      move(0); G.status('');
    }
    function move(dt) { ang += spin * dt; for (const q of plates) { q.x = CX + Math.cos(q.a + ang) * q.rx; q.y = CY + Math.sin(q.a + ang) * q.ry; } }
    function stop() {
      st = 'grab'; t = 0; G.status('Тарелки! Скорее!'); G.sfx('go', { vol: 0.7 }); G.shake(4);
      for (const q of plates) { q.gone = true; q.pop = 0.001; G.burst('ring', q.x, q.y, { color: q.col, radius: 80 }); }
      for (const p of G.players) if (!p.out) G.buzz(p, 100);
    }
    function sit(p, q) {
      const d = p.data; q.by = p; d.seat = q; d.stuck = true; d.vx = d.vy = 0; d.x = q.x; d.y = q.y - 8;
      p.score++; if (p.jelly) { p.jelly.squash(0.8); } G.sfx('plop', { vol: 0.6, pitch: 0.9 + plates.indexOf(q) * 0.07 }); G.buzz(p, 60); G.popup('Моя!', q.x, q.y - 80, '#1E9E8F');
      if (plates.every((r) => r.by)) end();
    }
    function end() {
      if (st !== 'grab') return;
      st = 'over'; t = 0; G.status('');
      const left = G.alive().filter((p) => !p.data.seat);
      if (left.length === G.alive().length) return;   // никто не сел — просто новый круг
      for (const p of left) { G.popup('Без тарелки!', p.data.x, p.data.y - 70, '#D7263D'); G.burst('drops', p.data.x, p.data.y, { color: p.color, n: 14, power: 0.8 }); sad.push(p); }
      for (const p of G.alive()) if (p.data.seat && p.jelly) p.jelly.celebrate();
      for (const p of left) { p.outAt0 = G.time; G.eliminate(p, { fx: false }); }
    }
    function shove(p) {
      const d = p.data; if (d.pushCd > 0 || d.stuck) return;
      d.pushCd = 1.6; waves.push({ x: d.x, y: d.y, t: 0, col: p.color }); G.sfx('whoosh', { vol: 0.4 });
      for (const q of G.players) {
        if (q === p || q.out || q.data.stuck) continue;
        const dx = q.data.x - d.x, dy = q.data.y - d.y, l = Math.hypot(dx, dy);
        if (l < 135 && l > 0) { q.data.vx = dx / l * 720; q.data.vy = dy / l * 720; q.data.dash = 0.2; q.jelly.poke(dx / l, dy / l, 0.9); G.buzz(q, 80); G.sfx('bump', { vol: 0.5 }); }
      }
    }

    return {
      start() {
        if (G.fx) G.fx.floorY = 2000;
        G.players.forEach((p, i) => { const a = i / N * TAU + 0.3; T.put(p, CX + Math.cos(a) * RX, CY + Math.sin(a) * RY); p.data.pushCd = 0; });
        setup();
      },
      idle(dt) { for (const p of G.players) { if (!p.data.stuck) p.data.vx = p.data.vy = 0; if (p.data.x != null) T.anim(p, dt); } },
      update(dt) {
        t += dt; clock += dt;
        const hush = fake > 0 && t > fake && t < fake + 0.55;
        if (st === 'music') {
          if (!hush) {
            move(dt); groove = Math.min(1, groove + dt * 4);
            if ((beat -= dt) <= 0) { beat = 0.21; const n = TUNE[bi++ % TUNE.length]; G.sfx('blip', { vol: 0.42, pitch: 0.75 * Math.pow(2, n / 12) }); if (bi % 4 === 1) G.sfx('bump', { vol: 0.3, pitch: 0.8 }); notes.push({ x: CX + 26, y: CY - 90, vx: G.rand(-90, 90), t: 0, k: bi % 3, col: G.pick(COLS) }); }
          } else { groove = Math.max(0, groove - dt * 9); if (!plates.hush) { plates.hush = 1; G.sfx('wobble', { vol: 0.5, pitch: 0.6 }); G.popup('Ик!', CX, CY - 130, '#FF8A3D'); } }
          if (t > dur) stop();
        } else {
          groove = Math.max(0, groove - dt * 8);
          if (st === 'grab' && t > 7) end();
          if (st === 'over' && t > 1.9 && G.alive().length > 1) setup();
        }
        for (const q of plates) if (q.pop > 0) q.pop += dt;
        for (const p of G.players) {
          const d = p.data; if (p.out) continue;
          d.pushCd -= dt;
          if (d.stuck) continue;
          T.drive(p, dt);
          if (p.inp.aPressed) T.dash(p, 880, 0.18, 1.3);
          if (p.inp.bPressed) shove(p);
        }
        T.step(dt);
        if (st === 'grab') for (const q of plates) {
          if (q.by) continue;
          let best = null, bd = PR * 0.8;
          for (const p of G.players) { if (p.out || p.data.stuck) continue; const l = Math.hypot(p.data.x - q.x, p.data.y - q.y); if (l < bd) { bd = l; best = p; } }
          if (best) sit(best, q);
        }
        for (const p of G.players) { p.data.hop = !p.out && !p.data.stuck && st === 'music' ? Math.abs(Math.sin(clock * 7.5 + p.data.x * 0.01)) * 12 * groove : 0; T.anim(p, dt); }
        for (const n of notes) { n.t += dt; n.x += n.vx * dt; n.y -= 90 * dt; } notes = notes.filter((n) => n.t < 1.4);
        for (const w of waves) w.t += dt; waves = waves.filter((w) => w.t < 0.35);
      },
      timeUp() { G.finish(); },
      bot(p, dt) {
        const d = p.data, inp = p.inp, L = G.level; inp.a = inp.b = false;
        if (d.stuck) { inp.x = inp.y = 0; return; }
        d.think = (d.think || 0) - dt;
        if (st === 'music') {   // танцует вокруг рядом с тарелками
          if (d.think <= 0) { d.think = G.rand(0.5, 1.3); d.tr = G.rand(0.75, 1.02); d.want = Math.atan2((d.y - CY) / RY, (d.x - CX) / RX) + Math.sign(spin) * G.rand(0.25, 0.8); }
          T.steer(p, CX + Math.cos(d.want) * RX * d.tr, CY + Math.sin(d.want) * RY * d.tr, 0.7, dt); return;
        }
        if (st !== 'grab' || t < d.react) { inp.x *= 0.9; inp.y *= 0.9; return; }
        let best = null, bs = 1e9;
        for (const q of plates) {
          if (q.by) continue;
          let s = Math.hypot(q.x - d.x, q.y - d.y);
          for (const o of G.players) if (o !== p && !o.out && !o.data.stuck && Math.hypot(q.x - o.data.x, q.y - o.data.y) < s - 30) s += 110 * L;
          if (s < bs) { bs = s; best = q; }
        }
        if (!best) return;
        const l = T.steer(p, best.x, best.y, 1, dt);
        if (l > 170 && l < 420 && d.dashCd <= 0 && Math.random() < dt * (1 + 5 * L)) { T.dirTo(p, best.x, best.y); inp.a = true; }
        if (d.pushCd <= 0 && l < 200 && Math.random() < dt * 5 * L && G.players.some((o) => o !== p && !o.out && !o.data.stuck && Math.hypot(o.data.x - d.x, o.data.y - d.y) < 115)) inp.b = true;
      },
      draw(ctx) {
        // круглый стол со скатертью
        ctx.fillStyle = 'rgba(43,26,61,0.25)'; ctx.beginPath(); ctx.ellipse(CX + 10, CY + 22, RX + 96, RY + 90, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(CX, CY, RX + 96, RY + 86, 0, 0, TAU); ctx.fillStyle = '#C98B55'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(CX, CY, RX + 70, RY + 62, 0, 0, TAU); ctx.fillStyle = '#FFF1D6'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
        ctx.setLineDash([26, 26]); ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(255,111,145,0.55)'; ctx.beginPath(); ctx.ellipse(CX, CY, RX + 44, RY + 38, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        if (plates.length) { ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(43,26,61,0.1)'; ctx.beginPath(); ctx.ellipse(CX, CY, plates[0].rx, plates[0].ry, 0, 0, TAU); ctx.stroke(); }
        for (const q of plates) {
          ctx.fillStyle = 'rgba(43,26,61,0.22)'; ctx.beginPath(); ctx.ellipse(q.x + 6, q.y + 12, PR + 6, (PR + 6) * 0.8, 0, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.ellipse(q.x, q.y + 4, PR + 6, (PR + 6) * 0.8, 0, 0, TAU); ctx.fillStyle = '#FFF'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
          ctx.beginPath(); ctx.ellipse(q.x, q.y + 4, PR - 12, (PR - 12) * 0.8, 0, 0, TAU); ctx.lineWidth = 6; ctx.strokeStyle = q.col; ctx.stroke();
        }
        for (const w of waves) { ctx.globalAlpha = 1 - w.t / 0.35; ctx.lineWidth = 8; ctx.strokeStyle = w.col; ctx.beginPath(); ctx.arc(w.x, w.y, 40 + w.t * 290, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
        // патефон
        const bob = Math.sin(clock * 15) * 5 * groove;
        ctx.save(); ctx.translate(CX, CY); ctx.scale(1 + bob * 0.006, 1 - bob * 0.006);
        ctx.fillStyle = 'rgba(43,26,61,0.25)'; D.rr(ctx, -72, -36, 160, 110, 18); ctx.fill();
        D.rr(ctx, -80, -44, 160, 110, 18); ctx.fillStyle = '#B5541C'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(-16, 6, 56, 42, 0, 0, TAU); ctx.fillStyle = INK; ctx.fill();
        ctx.save(); ctx.translate(-16, 6); ctx.scale(1, 0.75); ctx.rotate(st === 'music' ? clock * 5 * groove : 0); ctx.beginPath(); ctx.arc(0, 0, 20, 0, TAU); ctx.fillStyle = '#FF4F79'; ctx.fill(); ctx.strokeStyle = '#FFF'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(18, 0); ctx.stroke(); ctx.restore();
        ctx.beginPath(); ctx.moveTo(52, 10); ctx.quadraticCurveTo(70, -40, 34, -62); ctx.lineWidth = 14; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 7; ctx.strokeStyle = '#FFB627'; ctx.stroke();
        ctx.save(); ctx.translate(30, -72 + bob); ctx.rotate(-0.5 + bob * 0.02); ctx.beginPath(); ctx.moveTo(0, 12); ctx.quadraticCurveTo(-20, -30, -62, -52); ctx.quadraticCurveTo(0, -92, 56, -46); ctx.quadraticCurveTo(20, -24, 14, 12); ctx.closePath(); ctx.fillStyle = '#FFB627'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke(); ctx.beginPath(); ctx.ellipse(-3, -52, 58, 20, -0.04, 0, TAU); ctx.fillStyle = '#E8890C'; ctx.fill(); ctx.stroke(); ctx.restore();
        ctx.restore();
        for (const n of notes) { ctx.globalAlpha = Math.min(1, 2.4 - n.t * 1.8); ctx.save(); ctx.translate(n.x, n.y); ctx.rotate(Math.sin(n.t * 6) * 0.3); ctx.fillStyle = n.col; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(9, -34); ctx.lineTo(26, -26); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 2, 12, 9, -0.3, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); } ctx.globalAlpha = 1;
        const tags = [], items = T.sorted().map((p) => ({ y: p.data.y, p })).concat(plates.map((q) => ({ y: q.y + 1, q })));
        items.sort((a, b) => a.y - b.y);
        for (const it of items) {
          if (it.p) { G.drawJelly(ctx, it.p, { tags, alpha: it.p.out ? 0.35 : 1, emote: st === 'over' && it.p.data.seat && t < 1.4 ? 'Ура!' : null }); continue; }
          const q = it.q, u = q.pop; if (u > 0.7) continue;
          ctx.save(); ctx.translate(q.x + u * 120, q.y - u * 620); ctx.rotate(u * 5); ctx.globalAlpha = 1 - Math.max(0, u - 0.4) / 0.3;
          ctx.beginPath(); ctx.moveTo(-PR, 10); ctx.bezierCurveTo(-PR, -76, PR, -76, PR, 10); ctx.quadraticCurveTo(0, 34, -PR, 10); ctx.fillStyle = '#C3CEDC'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, -60, 9, 0, TAU); ctx.fillStyle = q.col; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-34, -8); ctx.quadraticCurveTo(-32, -36, -14, -44); ctx.lineWidth = 6; ctx.strokeStyle = '#FFF'; ctx.stroke(); ctx.restore();
        }
        if (Jelly.drawTags) Jelly.drawTags(ctx, tags);
      },
    };
  },
});
