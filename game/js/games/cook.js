/* Мини-игра «Две кухни» (командная): собирай продукты по заказу, вари вместе и неси готовое блюдо на раздачу. */
ZH.registerGame({
  id: 'cook',
  name: 'Две кухни',
  goal: 'Команда на команду! Собери в кастрюлю всё, что нарисовано в заказе, дождись «Дзынь!» и отнеси блюдо в окошко раздачи.',
  controls: 'Джойстик — бег · «Взять» — взять из ящика, бросить в кастрюлю, отдать блюдо · «Рывок» — быстрее бежать и выбивать продукты у соперников',
  pad: { layout: 'move', a: 'Взять', b: 'Рывок', about: 'Смотри заказ своей команды. «Взять» у ящика — продукт в руки, у кастрюли — в кастрюлю. Готовое блюдо неси в окошко.' },
  time: 100, team: true,

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2, N = G.players.length, R = N > 6 ? 34 : 37;
    const X0 = 60, X1 = 1540, Y0 = 200, Y1 = 850, TT = ZH.teams(G), bump = [0, 0];
    const FOOD = [
      { id: 'tomato', col: '#F0435C' }, { id: 'carrot', col: '#FF8A1F' }, { id: 'cheese', col: '#FFD23F' }, { id: 'pea', col: '#7BC950' }, { id: 'mush', col: '#C9A07A' }, { id: 'berry', col: '#6C63FF' },
    ];
    const crates = [[800, 262], [800, 788], [640, 470], [960, 580], [640, 640], [960, 410]].map(([x, y], i) => ({ x, y, f: i, w: 92, h: 78, t: 0 }));
    const pots = [{ x: 330, y: 525, r: 66 }, { x: 1270, y: 525, r: 66 }];
    const windows = [{ x: X0 + 34, y: 330 }, { x: X1 - 34, y: 330 }];
    const solids = pots.concat(crates.map((c) => ({ x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h })));
    const T = ZH.topdown(G, { x0: X0, y0: Y0, x1: X1, y1: Y1, r: R, speed: 335, solids });
    const K = TT.map((t, i) => ({ i, need: [], got: [], cook: 0, state: 'fill', shake: 0, smoke: 0, n: 0, dish: 0 }));
    let clock = 0, sayT = 0, late = false, bg = null, bgK = 0;
    const flying = [];
    const say = (s, t) => { G.status(s); sayT = t || 2; };
    const REACH = 62;

    function order(k) { const n = k.n < 1 ? 2 : k.n < 4 ? 3 : 4, a = G.shuffle([0, 1, 2, 3, 4, 5]); k.need = a.slice(0, n); k.got = k.need.map(() => false); k.state = 'fill'; k.cook = 0; }
    function food(ctx, f, x, y, s) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.lineJoin = ctx.lineCap = 'round'; ctx.fillStyle = FOOD[f].col; ctx.beginPath();
      if (f === 0) { ctx.ellipse(0, 2, 20, 18, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#5DB544'; ctx.beginPath(); ctx.moveTo(-10, -13); ctx.lineTo(0, -8); ctx.lineTo(10, -13); ctx.lineTo(4, -19); ctx.lineTo(-4, -19); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      else if (f === 1) { ctx.moveTo(-12, -10); ctx.quadraticCurveTo(0, -20, 12, -10); ctx.lineTo(1, 24); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(-9, -27); ctx.moveTo(0, -15); ctx.lineTo(0, -29); ctx.moveTo(0, -15); ctx.lineTo(9, -27); ctx.lineWidth = 8; ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = '#5DB544'; ctx.stroke(); }
      else if (f === 2) { ctx.moveTo(-23, 14); ctx.lineTo(-23, -2); ctx.lineTo(14, -18); ctx.lineTo(23, -2); ctx.lineTo(23, 14); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-23, -2); ctx.lineTo(23, -2); ctx.stroke(); ctx.fillStyle = '#E5A91A'; for (const [a, b] of [[-10, 7], [8, 6]]) { ctx.beginPath(); ctx.arc(a, b, 4, 0, TAU); ctx.fill(); } }
      else if (f === 3) { ctx.moveTo(-25, -4); ctx.quadraticCurveTo(0, 30, 25, -8); ctx.quadraticCurveTo(0, 2, -25, -4); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#A8E57A'; for (const a of [-11, 0, 11]) { ctx.beginPath(); ctx.arc(a, 3 + (a ? 0 : 2), 6, 0, TAU); ctx.fill(); ctx.stroke(); } }
      else if (f === 4) { ctx.fillStyle = '#FFF4DF'; D.rr(ctx, -8, -2, 16, 22, 6); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#B5743F'; ctx.beginPath(); ctx.moveTo(-23, 1); ctx.quadraticCurveTo(-20, -24, 0, -24); ctx.quadraticCurveTo(20, -24, 23, 1); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      else { for (const [a, b] of [[-9, 6], [9, 6], [0, -8]]) { ctx.beginPath(); ctx.arc(a, b, 11, 0, TAU); ctx.fill(); ctx.stroke(); } }
      ctx.restore();
    }
    function dish(ctx, x, y, s) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(-32, -4); ctx.quadraticCurveTo(-26, 24, 0, 24); ctx.quadraticCurveTo(26, 24, 32, -4); ctx.closePath(); ctx.fillStyle = '#FFF'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -4, 32, 11, 0, 0, TAU); ctx.fillStyle = '#FF8A3D'; ctx.fill(); ctx.stroke(); ctx.lineCap = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; for (const a of [-10, 8]) { ctx.beginPath(); ctx.moveTo(a, -22); ctx.quadraticCurveTo(a + Math.sin(clock * 5 + a) * 8, -32, a, -42); ctx.stroke(); } ctx.restore();
    }
    function act(p) {
      const d = p.data, k = K[d.team], pot = pots[d.team], win = windows[d.team], at = (o, r) => Math.hypot(o.x - d.x, o.y - d.y) < r;
      if (d.hold === 'dish') {
        if (at(win, 130)) {
          const pts = k.need.length >= 4 ? 2 : 1; TT[k.i].score += pts; bump[k.i] = 1; p.score += 4; d.hold = null; k.n++; k.dish = 0;
          G.popup('+' + pts, win.x + (k.i ? -60 : 60), win.y - 60, '#C47A00', 56); G.burst('confetti', win.x, win.y, { n: 34, power: 0.8, colors: [TT[k.i].col, '#FFE14D', '#FFF'] }); G.sfx('ding', { vol: 0.8 }); G.sfx('coin', { vol: 0.5 });
          for (const q of TT[k.i].members) { if (q.jelly) q.jelly.celebrate(); G.buzz(q, 100); } order(k); say(G.pick(['Вкуснотища!', 'Заказ готов!', 'Шеф доволен!']), 1.4);
        }
        return;
      }
      if (at(pot, pot.r + REACH)) {
        if (d.hold == null) { if (k.state === 'done') { d.hold = 'dish'; k.state = 'empty'; k.dish = 1; G.sfx('grab', { vol: 0.6 }); G.buzz(p, 60); } return; }
        if (k.state !== 'fill') { G.popup('Уже варится!', pot.x, pot.y - 110, '#D7263D'); return; }
        const j = k.need.findIndex((f, i) => f === d.hold && !k.got[i]);
        flying.push({ f: d.hold, x: d.x, y: d.y - 50, tx: pot.x, ty: pot.y - 16, t: 0 });
        if (j < 0) { d.hold = null; k.smoke = 1.4; k.shake = 0.5; G.popup('Не то!', pot.x, pot.y - 110, '#D7263D'); G.sfx('back', { vol: 0.5 }); G.buzz(p, 200); const g = k.got.lastIndexOf(true); if (g >= 0) k.got[g] = false; return; }
        k.got[j] = true; d.hold = null; p.score += 2; k.shake = 0.3; G.sfx('plop', { vol: 0.6, pitch: 0.9 + j * 0.12 }); G.buzz(p, 60);
        if (k.got.every(Boolean)) { k.state = 'cook'; k.cook = 0; G.sfx('sizzle', { vol: 0.5 }); G.popup('Варится!', pot.x, pot.y - 120, '#1E9E8F'); }
        return;
      }
      let best = null, bd = 118;
      for (const c of crates) { const l = Math.hypot(c.x - d.x, c.y - d.y); if (l < bd) { bd = l; best = c; } }
      if (best) { d.hold = best.f; best.t = 0.3; G.sfx('pop', { vol: 0.4, pitch: 1 + best.f * 0.06 }); G.buzz(p, 30); }
      else if (d.hold != null) { d.hold = null; G.sfx('bump', { vol: 0.3 }); }   // выбросить лишнее
    }
    function bonk(p, q) {
      const d = q.data; if (d.safe > 0) return; d.safe = 1.6; q.jelly.poke(Math.sign(d.x - p.data.x) || 1, 0, 0.9); G.sfx('bump', { vol: 0.6 }); G.buzz(q, 120);
      if (d.hold != null) { if (d.hold === 'dish') { K[d.team].state = 'done'; G.popup('Блюдо снова в кастрюле!', d.x, d.y - 80, '#D7263D'); K[d.team].dish = 0; } else { flying.push({ f: d.hold, x: d.x, y: d.y - 50, tx: d.x + G.rand(-120, 120), ty: d.y + 40, t: 0 }); G.popup('Моё!', d.x, d.y - 80, '#D7263D'); } d.hold = null; p.score++; }
    }

    return {
      start() {
        if (G.fx) G.fx.floorY = 2000;
        for (const k of K) order(k);
        for (const t of TT) t.members.forEach((p, i) => { p.data.face = t.i ? -1 : 1; T.put(p, pots[t.i].x + (t.i ? -1 : 1) * (i % 2 ? 130 : -120), 525 + (i - (t.members.length - 1) / 2) * 110); p.data.hold = null; p.data.safe = 0; p.data.n = i; });
      },
      idle(dt) { for (const p of G.players) { p.data.vx = p.data.vy = 0; T.anim(p, dt); } },
      update(dt) {
        clock += dt; if ((sayT -= dt) <= 0 && sayT > -1) { G.status(''); sayT = -2; }
        if (!late && G.left <= 20) { late = true; say('Кухня закрывается! Поднажми!', 2.4); G.sfx('whistle', { vol: 0.5 }); }
        for (const k of K) {
          bump[k.i] = Math.max(0, bump[k.i] - dt * 2); k.shake -= dt; k.smoke -= dt;
          if (k.state === 'cook' && (k.cook += dt / 3.2) >= 1) { k.state = 'done'; G.sfx('ding', { vol: 0.8 }); G.popup('Дзынь!', pots[k.i].x, pots[k.i].y - 120, '#C47A00'); for (const p of TT[k.i].members) G.buzz(p, 90); }
        }
        for (const p of G.players) {
          const d = p.data; d.safe -= dt; d.hit = (d.hit || 0) - dt;
          const k = TT[d.team].members.length < TT[1 - d.team].members.length ? 1.14 : 1;
          T.drive(p, dt, { speed: 335 * k * (d.hold === 'dish' ? 0.88 : 1) });
          if (p.inp.bPressed && T.dash(p, 780, 0.2, 1.5)) d.hit = 0.25;
          if (p.inp.aPressed) act(p);
        }
        T.step(dt, { touch(a, b) { if (a.data.team === b.data.team) return; if (a.data.hit > 0) bonk(a, b); else if (b.data.hit > 0) bonk(b, a); }, pass: (a, b) => a.data.team === b.data.team && Math.hypot(a.data.x - b.data.x, a.data.y - b.data.y) < R });
        for (const c of crates) c.t -= dt;
        for (const f of flying) f.t += dt * 2.6; for (let i = flying.length; i--;) if (flying[i].t >= 1) flying.splice(i, 1);
        for (const p of G.players) T.anim(p, dt);
      },
      timeUp() {
        const v = K.map((k) => TT[k.i].score * 100 + (k.dish || k.state === 'done' ? 60 : k.state === 'cook' ? 50 : k.got.filter(Boolean).length * 8));
        if (v[0] === v[1]) { G.finish([G.players.slice()]); return; }
        const w = v[0] > v[1] ? 0 : 1; G.finish([TT[w].members, TT[1 - w].members]);
      },
      bot(p, dt) {
        const d = p.data, k = K[d.team], pot = pots[d.team], L = G.level, inp = p.inp; inp.a = inp.b = false;
        d.wait = (d.wait || 0) - dt; if (d.wait > 0) { inp.x = inp.y = 0; return; }
        let g, r;
        const mates = TT[d.team].members;
        if (d.hold === 'dish') { g = windows[d.team]; r = 118; }
        else if (d.hold != null) {
          if (k.state !== 'fill' || !k.need.some((f, i) => f === d.hold && !k.got[i])) { d.hold = null; return; }
          g = pot; r = pot.r + 52;
        } else if (k.state === 'fill') {
          const free = k.need.filter((f, i) => !k.got[i] && !mates.some((q) => q !== p && (q.data.hold === f || (q.bot && q.data.want === f && q.data.hold == null))));
          if (!free.includes(d.want)) d.want = free.sort((a, b) => Math.hypot(crates[a].x - d.x, crates[a].y - d.y) - Math.hypot(crates[b].x - d.x, crates[b].y - d.y))[0];
          if (d.want == null) { d.want = null; g = { x: pot.x + (d.n % 2 ? 1 : -1) * 120, y: pot.y + 130 }; r = 0; if (Math.hypot(g.x - d.x, g.y - d.y) < 40) { inp.x = inp.y = 0; return; } } else { g = crates[d.want]; r = 100; }
        } else {
          d.want = null;
          if (k.state === 'empty') { g = crates[(d.n * 2 + d.team) % 6]; r = 0; if (Math.hypot(g.x - d.x, g.y - d.y) < 130) { inp.x = inp.y = 0; return; } }
          else if (d.n === 0 || !mates.some((q) => q !== p && q.bot && q.data.n < d.n)) { g = pot; r = pot.r + 52; if (k.state === 'cook' && Math.hypot(g.x - d.x, g.y - d.y) < r) { inp.x = inp.y = 0; return; } }
          else { g = { x: pot.x + (d.team ? -170 : 170), y: pot.y + (d.n % 2 ? 120 : -120) }; r = 0; if (Math.hypot(g.x - d.x, g.y - d.y) < 50) { inp.x = inp.y = 0; return; } }
        }
        const l = T.steer(p, g.x, g.y, 0.7 + L * 0.3, dt);
        if (r && l < r) { inp.a = true; inp.x = inp.y = 0; d.wait = 0.15 + (1 - L) * G.rand(0.2, 0.7); return; }
        if (d.dashCd <= 0 && l > 260 && Math.random() < dt * L * 0.8) { T.dirTo(p, g.x, g.y); inp.b = true; }
        const f = d.hold == null && G.players.find((q) => q.data.team !== d.team && q.data.hold != null && q.data.safe <= 0 && Math.hypot(q.data.x - d.x, q.data.y - d.y) < 130);
        if (f && d.dashCd <= 0 && Math.random() < dt * 3 * L) { T.dirTo(p, f.data.x, f.data.y); inp.b = true; }
      },
      draw(ctx) {
        const m = ctx.getTransform().a || 1;
        if (!bg || Math.abs(bgK - m) > 0.05) {
          bgK = m; const S = Math.min(1.6, Math.max(0.4, m)); bg = document.createElement('canvas'); bg.width = 1600 * S; bg.height = 900 * S; const q = bg.getContext('2d'); q.scale(S, S); q.lineJoin = q.lineCap = 'round';
          q.fillStyle = '#B9774A'; D.rr(q, X0 - 24, Y0 - 24, X1 - X0 + 48, Y1 - Y0 + 48, 30); q.fill(); q.lineWidth = 5; q.strokeStyle = INK; q.stroke();
          D.rr(q, X0, Y0, X1 - X0, Y1 - Y0, 16); q.save(); q.clip(); q.fillStyle = '#FFF8EC'; q.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
          for (let y = 0; Y0 + y * 74 < Y1; y++) for (let x = 0; x < 20; x++) if ((x + y) % 2) { q.fillStyle = x < 10 ? '#FFD3DC' : '#D3DCFF'; q.fillRect(X0 + x * 74, Y0 + y * 74, 74, 74); }
          q.restore(); D.rr(q, X0, Y0, X1 - X0, Y1 - Y0, 16); q.lineWidth = 4; q.stroke();
          windows.forEach((w, i) => { q.beginPath(); q.arc(w.x + (i ? 34 : -34), w.y, 128, i ? Math.PI / 2 : -Math.PI / 2, i ? Math.PI * 1.5 : Math.PI / 2); q.closePath(); q.fillStyle = TT[i].light; q.fill(); q.setLineDash([14, 12]); q.lineWidth = 5; q.strokeStyle = TT[i].col; q.stroke(); q.setLineDash([]); D.panel(q, w.x - 30, w.y - 74, 60, 148, { r: 12, fill: '#E2B07A', lw: 4 }); D.panel(q, w.x - 18, w.y - 58, 36, 116, { r: 8, fill: '#FFF4DF', lw: 3, shadow: false }); });
          for (const c of crates) { D.slab(q, c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, '#C98B55', 10); D.rr(q, c.x - c.w / 2 + 9, c.y - c.h / 2 + 9, c.w - 18, c.h - 18, 7); q.fillStyle = '#7A4A2B'; q.fill(); q.lineWidth = 3; q.stroke(); }
        }
        ctx.drawImage(bg, 0, 0, 1600, 900);
        for (const c of crates) { const u = Math.max(0, c.t) * 0.8; food(ctx, c.f, c.x - 16, c.y + 6, 0.9 + u); food(ctx, c.f, c.x + 17, c.y + 9, 0.9 + u); food(ctx, c.f, c.x, c.y - 9, 1 + u); }
        for (const p of G.players) { const d = p.data; ctx.beginPath(); ctx.ellipse(d.x, d.y + R * 0.75, R * 1.15, R * 0.5, 0, 0, TAU); ctx.globalAlpha = 0.55; ctx.fillStyle = TT[d.team].col; ctx.fill(); ctx.globalAlpha = 1; }
        for (const k of K) {
          const q = pots[k.i], sx = k.shake > 0 ? Math.sin(clock * 60) * 5 : k.state === 'cook' ? Math.sin(clock * 34) * 2 : 0;
          ctx.save(); ctx.translate(q.x + sx, q.y); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.lineCap = 'round';
          ctx.fillStyle = 'rgba(43,26,61,0.25)'; ctx.beginPath(); ctx.arc(8, 12, q.r + 4, 0, TAU); ctx.fill();
          for (const s of [-1, 1]) { D.rr(ctx, s * (q.r + 8) - 13, -15, 26, 30, 9); ctx.fillStyle = '#6E6580'; ctx.fill(); ctx.stroke(); }
          ctx.beginPath(); ctx.arc(0, 0, q.r, 0, TAU); ctx.fillStyle = TT[k.i].col; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, q.r - 12, 0, TAU); ctx.fillStyle = k.state === 'fill' || k.state === 'empty' ? '#FFE9C2' : '#FF8A3D'; ctx.fill(); ctx.stroke();
          if (k.state === 'fill') { let j = 0; k.need.forEach((f, i) => { if (k.got[i]) { const a = j++ * 2.1 + clock * 0.6; food(ctx, f, Math.cos(a) * 24, Math.sin(a) * 24, 0.75); } }); }
          else if (k.state !== 'empty') { ctx.fillStyle = '#FFC48A'; for (let i = 0; i < 5; i++) { const a = i * 1.3, u = (clock * 1.4 + i * 0.37) % 1; ctx.beginPath(); ctx.arc(Math.cos(a) * 30, Math.sin(a) * 26, 4 + u * 9, 0, TAU); ctx.globalAlpha = 1 - u; ctx.fill(); ctx.stroke(); } ctx.globalAlpha = 1; }
          if (k.state === 'cook') { ctx.beginPath(); ctx.arc(0, 0, q.r + 14, -Math.PI / 2, -Math.PI / 2 + TAU * k.cook); ctx.lineWidth = 15; ctx.stroke(); ctx.lineWidth = 8; ctx.strokeStyle = '#FFE14D'; ctx.stroke(); }
          if (k.state === 'done') dish(ctx, 0, -10 - Math.abs(Math.sin(clock * 5)) * 14, 1.2);
          if (k.smoke > 0) { ctx.fillStyle = '#5A5170'; ctx.globalAlpha = Math.min(0.8, k.smoke); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-24 + i * 16, -30 - (1.4 - k.smoke) * 70 - (i % 2) * 14, 18, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; }
          ctx.restore();
        }
        const tags = [];
        for (const p of T.sorted()) { const d = p.data; G.drawJelly(ctx, p, { tags }); if (d.hold === 'dish') dish(ctx, d.x, d.y - R - 20, 1); else if (d.hold != null) food(ctx, d.hold, d.x, d.y - R - 22, 1.15); }
        if (Jelly.drawTags) Jelly.drawTags(ctx, tags);
        for (const f of flying) { const u = f.t; food(ctx, f.f, f.x + (f.tx - f.x) * u, f.y + (f.ty - f.y) * u - Math.sin(u * Math.PI) * 90, 1.1); }
        // заказы — бумажные чеки сверху
        for (const k of K) {
          const w = 60 + k.need.length * 66, cx = k.i ? 1370 - w : 232;
          D.panel(ctx, cx, 84, w, 84, { r: 12, fill: '#FFFDF6', lw: 4 }); ctx.fillStyle = TT[k.i].col; ctx.fillRect(cx + 4, 88, 14, 76);
          k.need.forEach((f, i) => { const fx = cx + 58 + i * 66; food(ctx, f, fx, 128, 1.15); if (k.got[i] || k.state !== 'fill') { ctx.lineWidth = 11; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(fx - 12, 142); ctx.lineTo(fx, 154); ctx.lineTo(fx + 22, 128); ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#3BB273'; ctx.stroke(); } });
        }
        ZH.teamScore(G, ctx, TT, bump);
      },
    };
  },
});
