/* Мини-игра «Укради вишенку» (командная): у каждой команды на подставке своя вишня. Утащи чужую к себе, свою не отдай. */
ZH.registerGame({
  id: 'flag',
  name: 'Укради вишенку',
  goal: 'Команда на команду! Прокрадись на чужую половину, хватай вишню и неси на свою подставку. Рывком сбивай воришек.',
  controls: 'Джойстик — бег · «Рывок» — сбить с ног соперника, вишня выпадет · «Пас» — бросить вишню своим',
  pad: { layout: 'move', a: 'Рывок', b: 'Пас', about: 'Возьми чужую вишню и принеси на свою подставку. «Рывок» сбивает соперника, «Пас» бросает вишню вперёд.' },
  time: 90, team: true,
  maps: [{ id: 'cloth', name: 'Скатерть' }, { id: 'belt', name: 'Конвейер' }],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2, N = G.players.length, BELT = G.map === 'belt';
    const W = N > 4 ? 1500 : 1340, H = N > 4 ? 730 : 680, X0 = 800 - W / 2, Y0 = 470 - H / 2, CY = 470, R = N > 6 ? 35 : 38;
    const TT = ZH.teams(G), bump = [0, 0], solids = [];
    const mir = (x, y, w, h, kind) => { solids.push({ x: 800 - x - w / 2, y: CY + y - h / 2, w, h, kind }, { x: 800 + x - w / 2, y: CY - y - h / 2, w, h, kind }); };
    if (BELT) { mir(W * 0.3, 0, 60, 150, 'box'); mir(W * 0.21, H * 0.31, 130, 56, 'choc'); mir(W * 0.21, -H * 0.31, 130, 56, 'choc'); }
    else { mir(W * 0.13, H * 0.2, 56, 170, 'choc'); mir(W * 0.3, -H * 0.24, 160, 58, 'box'); mir(W * 0.3, H * 0.3, 160, 58, 'box'); solids.push({ x: 800, y: CY, r: 58, kind: 'jar' }); }
    const T = ZH.topdown(G, { x0: X0, y0: Y0, x1: X0 + W, y1: Y0 + H, r: R, speed: 340, solids });
    const base = [{ x: X0 + 96, y: CY }, { x: X0 + W - 96, y: CY }];
    const cherry = TT.map((t, i) => ({ i, x: base[i].x, y: base[i].y, by: null, home: true, t: 0, vx: 0, vy: 0, z: 0, lock: 0, last: null }));
    let clock = 0, sayT = 0, bg = null, bgK = 0, gold = false;
    const say = (s, t) => { G.status(s); sayT = t || 2; };

    function drop(p, vx, vy) {
      const c = cherry.find((q) => q.by === p); if (!c) return;
      c.by = null; c.last = p; c.lock = 0.35; c.t = 0; c.vx = vx || 0; c.vy = vy || 0; c.x = p.data.x; c.y = p.data.y;
      G.sfx('pop', { vol: 0.5 });
    }
    function goHome(c, p) {
      c.home = true; c.by = null; c.vx = c.vy = 0; c.x = base[c.i].x; c.y = base[c.i].y;
      G.burst('ring', c.x, c.y, { color: TT[c.i].col, radius: 90 }); G.sfx('ding', { vol: 0.5 });
      if (p) { p.score++; G.popup('Спасли!', p.data.x, p.data.y - 70, '#1E9E8F'); }
    }
    function goal(p, c) {
      const t = TT[p.data.team], pts = gold ? 2 : 1;
      t.score += pts; bump[t.i] = 1; p.score += 5;
      G.popup('+' + pts, base[t.i].x, base[t.i].y - 90, '#C47A00', 60); G.burst('confetti', base[t.i].x, base[t.i].y - 40, { n: 40, power: 0.9, colors: [t.col, t.light, '#FFE14D'] });
      G.sfx('goal', { vol: 0.7 }); G.shake(8); say(t.name + ' уносит вишню!', 2);
      for (const q of t.members) { if (q.jelly) q.jelly.celebrate(); G.buzz(q, 120); }
      c.home = true; c.by = null; c.x = base[c.i].x; c.y = base[c.i].y; c.lock = 1.2;
    }
    function knock(p, q) {   // p сбил q
      const d = q.data; if (d.stun > 0 || d.safe > 0) return;
      const l = Math.hypot(d.x - p.data.x, d.y - p.data.y) || 1, x = (d.x - p.data.x) / l, y = (d.y - p.data.y) / l;
      const had = cherry.some((c) => c.by === q);
      drop(q, x * 260, y * 260); d.stun = 0.9; d.safe = 2; d.vx = x * 620; d.vy = y * 620;
      q.jelly.poke(x, y, 1); G.burst('stars', d.x, d.y - 20, { n: 8, power: 0.6 }); G.sfx('bump', { vol: 0.7 }); G.buzz(q, 200); G.buzz(p, 60);
      if (had) { p.score += 2; G.popup('Отбили!', d.x, d.y - 70, '#D7263D'); G.shake(4); }
    }

    return {
      start() {
        if (G.fx) G.fx.floorY = 2000;
        for (const t of TT) t.members.forEach((p, i) => { const s = t.i ? -1 : 1; p.data.face = s; T.put(p, base[t.i].x + s * (120 + (i % 2) * 90), CY + (i - (t.members.length - 1) / 2) * 110); p.data.stun = 0; p.data.safe = 0; p.data.n = i; });
      },
      idle(dt) { for (const p of G.players) { p.data.vx = p.data.vy = 0; T.anim(p, dt); } },
      update(dt) {
        clock += dt; if ((sayT -= dt) <= 0 && sayT > -1) { G.status(''); sayT = -2; }
        if (!gold && G.left <= 25) { gold = true; say('Вишни теперь по 2 очка!', 2.4); G.sfx('fanfare', { vol: 0.4 }); }
        for (let i = 0; i < 2; i++) bump[i] = Math.max(0, bump[i] - dt * 2);
        for (const p of G.players) {
          const d = p.data, c = cherry.find((q) => q.by === p);
          d.stun -= dt; d.safe -= dt;
          if (d.stun > 0) { d.vx *= Math.exp(-4 * dt); d.vy *= Math.exp(-4 * dt); d.dash = 0; continue; }
          const small = TT[d.team].members.length < TT[1 - d.team].members.length ? 1.1 : 1;
          T.drive(p, dt, { speed: 340 * small * (c ? 0.84 : 1) });
          if (p.inp.aPressed && T.dash(p, c ? 640 : 860, 0.2, c ? 2.2 : 1.5)) d.hit = 0.26;
          d.hit -= dt;
          if (p.inp.bPressed && c) { const x = d.dx != null ? d.dx : d.face, y = d.dy || 0; drop(p, x * 760, y * 760); G.sfx('throw', { vol: 0.5 }); }
        }
        T.step(dt, { touch(a, b) { if (a.data.team === b.data.team) return; if (a.data.hit > 0 && !(a.data.stun > 0)) knock(a, b); else if (b.data.hit > 0 && !(b.data.stun > 0)) knock(b, a); } });
        if (BELT) for (const p of G.players) { const d = p.data; if (Math.abs(d.x - 800) < 90) d.y = G.clamp(d.y + (d.x < 800 ? -1 : 1) * 130 * dt, Y0 + R, Y0 + H - R); }
        for (const c of cherry) {
          c.lock -= dt;
          if (c.by) { c.x = c.by.data.x; c.y = c.by.data.y; if (Math.hypot(c.x - base[1 - c.i].x, c.y - base[1 - c.i].y) < 74) goal(c.by, c); continue; }
          if (!c.home) {
            c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; const k = Math.exp(-2.6 * dt); c.vx *= k; c.vy *= k;
            if (c.x < X0 + 30 || c.x > X0 + W - 30) c.vx *= -0.7; if (c.y < Y0 + 30 || c.y > Y0 + H - 30) c.vy *= -0.7;
            c.x = G.clamp(c.x, X0 + 30, X0 + W - 30); c.y = G.clamp(c.y, Y0 + 30, Y0 + H - 30);
            for (const s of solids) { if (s.r) { const l = Math.hypot(c.x - s.x, c.y - s.y) || 1; if (l < s.r + 24) { c.x = s.x + (c.x - s.x) / l * (s.r + 24); c.y = s.y + (c.y - s.y) / l * (s.r + 24); } } else if (c.x > s.x - 22 && c.x < s.x + s.w + 22 && c.y > s.y - 22 && c.y < s.y + s.h + 22) { const l = c.x - s.x + 22, r = s.x + s.w + 22 - c.x, u = c.y - s.y + 22, b = s.y + s.h + 22 - c.y, m = Math.min(l, r, u, b); if (m === l) { c.x -= l; c.vx *= -0.6; } else if (m === r) { c.x += r; c.vx *= -0.6; } else if (m === u) { c.y -= u; c.vy *= -0.6; } else { c.y += b; c.vy *= -0.6; } } }
            if (c.t > 9) { goHome(c); continue; }
          }
          for (const p of G.players) {
            const d = p.data; if (d.stun > 0 || (c.lock > 0 && (c.home || c.last === p)) || Math.hypot(d.x - c.x, d.y - c.y) > R + 26) continue;
            if (d.team === c.i) { if (!c.home) { goHome(c, p); break; } continue; }
            if (cherry.some((q) => q.by === p)) continue;
            c.by = p; c.home = false; c.vx = c.vy = 0; d.safe = Math.max(d.safe, 0.9); p.score++; G.sfx('grab', { vol: 0.6 }); G.buzz(p, 80); for (const q of TT[c.i].members) G.buzz(q, 60);
            G.popup('Моё!', d.x, d.y - 74, '#D7263D'); break;
          }
        }
        for (const p of G.players) T.anim(p, dt);
      },
      timeUp() {
        if (TT[0].score === TT[1].score) { G.finish([G.players.slice()]); return; }
        const w = TT[0].score > TT[1].score ? 0 : 1; G.finish([TT[w].members, TT[1 - w].members]);
      },
      bot(p, dt) {
        const d = p.data, L = G.level, inp = p.inp, me = d.team, mine = cherry[me], their = cherry[1 - me]; inp.a = inp.b = false;
        if (d.stun > 0) { inp.x = inp.y = 0; return; }
        const near = (x, y, r) => G.players.find((q) => q.data.team !== me && q.data.stun <= 0 && q.data.safe <= 0 && Math.hypot(q.data.x - x, q.data.y - y) < r);
        const k = 0.82 + L * 0.18;
        if (their.by === p) {
          T.steer(p, base[me].x, base[me].y, k, dt);
          const f = near(d.x, d.y, 130); if (f && d.dashCd <= 0 && Math.random() < dt * 5 * L) { T.dirTo(p, base[me].x, base[me].y); inp.a = true; }
          return;
        }
        const def = d.n % 2 === 1 || (TT[me].members.length === 1 && mine.by);
        let g = null;
        if (mine.by && (def || Math.hypot(mine.x - d.x, mine.y - d.y) < 420)) g = mine;                      // догоняем вора
        else if (!mine.home && !mine.by && Math.hypot(mine.x - d.x, mine.y - d.y) < (def ? 2000 : 320)) g = mine;
        else if (def) { const f = G.players.filter((q) => q.data.team !== me).sort((a, b) => Math.hypot(a.data.x - base[me].x, a.data.y - CY) - Math.hypot(b.data.x - base[me].x, b.data.y - CY))[0]; if (f && Math.abs(f.data.x - base[me].x) < W * 0.46) g = f.data; else g = { x: base[me].x + (me ? -150 : 150), y: CY + Math.sin(clock * 0.9 + d.n) * 150 }; }
        else if (their.by) { const q = their.by.data; g = { x: q.x + (me ? 90 : -90), y: q.y + (d.n > 1 ? 80 : -80) }; }
        else { if (d.lane == null || Math.random() < dt * 0.15) d.lane = G.pick([-1, 0, 1]); g = Math.abs(d.x - their.x) > W * 0.34 ? { x: 800 + (me ? -60 : 60), y: CY + d.lane * H * 0.38 } : their; if (Math.abs(d.x - 800) < 90 || (me ? d.x < 800 : d.x > 800)) g = their; }
        T.steer(p, g.x, g.y, k, dt);
        const f = near(d.x, d.y, 150);
        if (f && d.dashCd <= 0 && Math.random() < dt * (1 + 7 * L) * (cherry.some((c) => c.by === f) ? 2 : 0.7)) { T.dirTo(p, f.data.x + f.data.vx * 0.1, f.data.y + f.data.vy * 0.1); inp.a = true; }
      },
      draw(ctx) {
        const m = ctx.getTransform().a || 1;
        if (!bg || Math.abs(bgK - m) > 0.05) {
          bgK = m; const K = Math.min(1.6, Math.max(0.4, m)); bg = document.createElement('canvas'); bg.width = 1600 * K; bg.height = 900 * K; const q = bg.getContext('2d'); q.scale(K, K); q.lineJoin = q.lineCap = 'round';
          q.fillStyle = '#C98B55'; D.rr(q, X0 - 22, Y0 - 22, W + 44, H + 44, 34); q.fill(); q.lineWidth = 5; q.strokeStyle = INK; q.stroke();
          D.rr(q, X0, Y0, W, H, 18); q.save(); q.clip();
          q.fillStyle = '#FFE3E9'; q.fillRect(X0, Y0, W / 2, H); q.fillStyle = '#E1E8FF'; q.fillRect(800, Y0, W / 2, H);
          for (let y = 0; y * 62 < H; y++) for (let x = -13; x < 13; x++) if ((x + y) & 1) { q.fillStyle = x < 0 ? 'rgba(255,79,121,0.13)' : 'rgba(77,107,254,0.13)'; q.fillRect(800 + x * 62, Y0 + y * 62, 62, 62); }
          if (BELT) { q.fillStyle = '#6E6580'; q.fillRect(710, Y0, 180, H); q.fillStyle = '#5A5170'; q.fillRect(797, Y0, 6, H); }
          else { q.setLineDash([22, 20]); q.lineWidth = 9; q.strokeStyle = '#FFF'; q.beginPath(); q.moveTo(800, Y0); q.lineTo(800, Y0 + H); q.stroke(); q.setLineDash([]); }
          q.restore();
          TT.forEach((t, i) => { const b = base[i]; q.beginPath(); q.arc(b.x, b.y, 74, 0, TAU); q.fillStyle = t.light; q.fill(); q.lineWidth = 4; q.strokeStyle = INK; q.stroke(); q.beginPath(); q.arc(b.x, b.y, 56, 0, TAU); q.setLineDash([12, 12]); q.lineWidth = 6; q.strokeStyle = t.col; q.stroke(); q.setLineDash([]); });
          for (const s of solids) {
            const c = s.kind === 'choc' ? '#7A4A2B' : s.kind === 'jar' ? '#FF8A3D' : '#F2C078';
            q.fillStyle = 'rgba(43,26,61,0.25)'; if (s.r) { q.beginPath(); q.arc(s.x + 8, s.y + 10, s.r, 0, TAU); } else D.rr(q, s.x + 8, s.y + 10, s.w, s.h, 14); q.fill();
            if (s.r) { q.beginPath(); q.arc(s.x, s.y, s.r, 0, TAU); } else D.rr(q, s.x, s.y, s.w, s.h, 14); q.fillStyle = c; q.fill(); q.lineWidth = 4; q.strokeStyle = INK; q.stroke(); q.lineWidth = 3;
            if (s.r) { q.beginPath(); q.arc(s.x, s.y, s.r * 0.66, 0, TAU); q.fillStyle = '#FFC48A'; q.fill(); q.stroke(); }
            else { const cx = Math.max(1, Math.round(s.w / 56)), cy = Math.max(1, Math.round(s.h / 56)); for (let i = 0; i < cx; i++) for (let j = 0; j < cy; j++) { D.rr(q, s.x + 8 + i * (s.w - 8) / cx, s.y + 8 + j * (s.h - 8) / cy, (s.w - 8) / cx - 8, (s.h - 8) / cy - 8, 7); q.fillStyle = s.kind === 'choc' ? '#96603B' : '#FFDDA6'; q.fill(); q.stroke(); } }
          }
        }
        ctx.drawImage(bg, 0, 0, 1600, 900);
        if (BELT) { ctx.save(); ctx.beginPath(); ctx.rect(710, Y0, 180, H); ctx.clip(); ctx.lineWidth = 7; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = '#FFE14D'; ctx.beginPath(); const o = (clock * 130) % 90; for (let y = -90; y < H + 90; y += 90) { ctx.moveTo(735, Y0 + y - o + 16); ctx.lineTo(753, Y0 + y - o); ctx.lineTo(771, Y0 + y - o + 16); ctx.moveTo(829, Y0 + y + o - 16); ctx.lineTo(847, Y0 + y + o); ctx.lineTo(865, Y0 + y + o - 16); } ctx.stroke(); ctx.restore(); }
        const fruit = (c, x, y, s) => {
          ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(0, -18); ctx.quadraticCurveTo(4, -40, 20, -46); ctx.stroke(); ctx.beginPath(); ctx.ellipse(30, -44, 13, 7, 0.3, 0, TAU); ctx.fillStyle = '#6CC24A'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fillStyle = TT[c.i].col; ctx.fill(); ctx.lineWidth = 4; ctx.stroke(); ctx.beginPath(); ctx.ellipse(-9, -9, 6, 4, -0.7, 0, TAU); ctx.fillStyle = '#FFF'; ctx.fill(); ctx.restore();
        };
        for (const p of G.players) { const d = p.data; ctx.beginPath(); ctx.ellipse(d.x, d.y + R * 0.75, R * 1.15, R * 0.5, 0, 0, TAU); ctx.globalAlpha = 0.55; ctx.fillStyle = TT[d.team].col; ctx.fill(); ctx.globalAlpha = 1; }
        for (const c of cherry) if (!c.by) { ctx.fillStyle = 'rgba(43,26,61,0.25)'; ctx.beginPath(); ctx.ellipse(c.x + 4, c.y + 22, 24, 9, 0, 0, TAU); ctx.fill(); fruit(c, c.x, c.y - (c.home ? 6 + Math.sin(clock * 3) * 4 : 0), c.home ? 1.15 : 1); if (!c.home) { ctx.beginPath(); ctx.arc(c.x, c.y, 40, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - c.t / 9)); ctx.lineWidth = 6; ctx.strokeStyle = TT[c.i].col; ctx.stroke(); } }
        const tags = [];
        for (const p of T.sorted()) { G.drawJelly(ctx, p, { tags, emote: p.data.stun > 0 ? 'Ой!' : null }); const c = cherry.find((q) => q.by === p); if (c) fruit(c, p.data.x, p.data.y - R - 26 + Math.sin(clock * 12) * 3, 0.95); }
        if (Jelly.drawTags) Jelly.drawTags(ctx, tags);
        ZH.teamScore(G, ctx, TT, bump);
      },
    };
  },
});
