/* Мини-игра «Жмурки в темноте» (по-казахски — «Соқыр теке»). Один с повязкой на глазах ищет, остальные прячутся в темноте.
   На экране темно для всех: видны шаги (кто бежит — шумит), блеск глаз и ответы «Тут!» на «Ау!». Кого поймали — тот и водит. */
ZH.registerGame({
  id: 'blind',
  name: 'Жмурки в темноте',
  goal: 'Один водит с повязкой на глазах, остальные прячутся в темноте. Бежишь — шумишь, крадёшься — тебя не слышно. Поймали — теперь водишь ты!',
  controls: 'Джойстик — бег, чуть-чуть — красться · Прячешься: «А» — бросить горошину и обмануть, «Б» — удрать · Водишь: «А» — крикнуть «Ау!», «Б» — прыгнуть вперёд',
  pad: { layout: 'move', a: 'Ау! / Горошина', b: 'Рывок', about: 'Чуть наклони джойстик — крадёшься бесшумно. «А»: водишь — «Ау!», прячешься — горошина для обмана. «Б» — рывок.' },
  time: 100,
  showScores: true,
  maps: [{ id: 'room', name: 'Бабушкина комната' }, { id: 'store', name: 'Кладовая с пищалками' }],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2, STORE = G.map === 'store', N = G.players.length;
    const k = N > 6 ? 1 : N > 4 ? 0.92 : 0.84, W = 1500 * k, H = 700 * k, X0 = 800 - W / 2, Y0 = 440 - H / 2, R = 36;
    const at = (x, y) => [X0 + x * W, Y0 + y * H];
    const solids = [], decor = [];
    const box = (kind, x, y, w, h, col) => { const [a, b] = at(x, y); const s = { x: a - w / 2, y: b - h / 2, w, h, kind, col }; solids.push(s); decor.push(s); };
    const round = (kind, x, y, r, col) => { const [a, b] = at(x, y); const s = { x: a, y: b, r, kind, col }; solids.push(s); decor.push(s); };
    const squeaks = [];
    if (STORE) {
      box('shelf', 0.2, 0.28, 210, 66, '#C98B55'); box('shelf', 0.8, 0.28, 210, 66, '#C98B55'); box('shelf', 0.2, 0.74, 210, 66, '#C98B55'); box('shelf', 0.8, 0.74, 210, 66, '#C98B55');
      round('sack', 0.42, 0.5, 48, '#E3C492'); round('sack', 0.58, 0.5, 48, '#E3C492'); round('jar', 0.5, 0.16, 40, '#FF8A3D'); round('jar', 0.5, 0.86, 40, '#2EC4B6');
      for (const [x, y] of [[0.34, 0.5], [0.66, 0.5], [0.5, 0.33], [0.5, 0.68], [0.08, 0.5], [0.92, 0.5]]) { const [a, b] = at(x, y); squeaks.push({ x: a, y: b, t: 0 }); }
    } else {
      round('table', 0.5, 0.5, 92, '#E2B07A'); round('chair', 0.38, 0.36, 36, '#FF8A5C'); round('chair', 0.62, 0.66, 36, '#FF8A5C');
      box('sofa', 0.16, 0.2, 230, 84, '#8E6BD6'); box('chest', 0.86, 0.2, 170, 80, '#C98B55'); box('sofa', 0.84, 0.82, 230, 84, '#3BB273'); round('sack', 0.14, 0.78, 54, '#E3C492');
      round('jar', 0.35, 0.8, 34, '#FF6F91'); round('jar', 0.66, 0.2, 34, '#4D6BFE');
    }
    const T = ZH.topdown(G, { x0: X0, y0: Y0, x1: X0 + W, y1: Y0 + H, r: R, speed: 300, solids });
    let seek = null, light = 1, lightT = 3, turnT = 0, clock = 0, rings = [], peas = [], heatT = 0, heat = 0, callT = 0, turns = 0, pic = null, picK = 0, last = null, sayT = 0;
    const TURN = 22;

    function noise(x, y, col, big, fake) { rings.push({ x, y, t: 0, col, big: big || 1, fake }); if (rings.length > 60) rings.shift(); G.sfx('bump', { vol: big > 1 ? 0.3 : 0.12, pitch: 1.7 }); }
    function say(p, text, t) { p.data.say = text; p.data.sayT = t || 1; }
    function nextTurn(p) {
      seek = p; turns++; p.data.turns = (p.data.turns || 0) + 1;
      lightT = 3.4; turnT = TURN; callT = 1; rings = []; peas = [];
      p.data.vx = p.data.vy = 0;
      G.status('Водит ' + p.name + '. Прячемся!'); sayT = 2.6;
      G.sfx('whistle', { vol: 0.5 }); G.buzz(p, 300);
      last = null;
    }
    function fewest(not) {
      const l = G.shuffle(G.players.filter((p) => p !== not));
      return l.sort((a, b) => (a.data.turns || 0) - (b.data.turns || 0))[0] || not;
    }
    function caught(p) {
      const s = seek;
      G.addScore(s, 3, p.data.x, p.data.y - 90);
      G.popup('Попался!', p.data.x, p.data.y - 50, '#D7263D');
      G.burst('stars', p.data.x, p.data.y, { n: 12, power: 0.9 }); G.burst('confetti', s.data.x, s.data.y - 30, { n: 20, power: 0.7 });
      G.sfx('goal', { vol: 0.6 }); G.shake(8); G.buzz(p, 300);
      if (s.jelly) s.jelly.celebrate();
      say(s, 'Поймал!', 1.4); say(p, 'Ой!', 1.4);
      nextTurn(p);
    }

    function bot(p, dt) {
      const d = p.data, L = G.level, inp = p.inp;
      inp.a = inp.b = false;
      d.think = (d.think || 0) - dt;
      if (p === seek) {
        if (lightT > 0) { inp.x = inp.y = 0; return; }
        if (callT <= 0 && d.think <= 0) { inp.a = true; d.think = 0.4; return; }
        if (last && clock - last.t < 2.6 + L) {
          const dist = T.steer(p, last.x, last.y, 1, dt);
          if (dist < 170 && dist > 60 && d.dashCd <= 0 && Math.random() < dt * (1 + L * 4)) { T.dirTo(p, last.x, last.y); inp.b = true; }
          if (dist < 40) last = null;
        } else {
          if (!d.goal || Math.hypot(d.goal.x - d.x, d.goal.y - d.y) < 60 || d.think < -3) { d.goal = T.spot(60); d.think = 0; }
          T.steer(p, d.goal.x, d.goal.y, 0.85, dt);
        }
        return;
      }
      const s = seek.data, ds = Math.hypot(s.x - d.x, s.y - d.y), far = (x, y) => Math.min(520, Math.hypot(s.x - x, s.y - y)) + Math.random() * 160 - Math.hypot(d.x - x, d.y - y) * 0.25;
      if (lightT > 0) {
        if (!d.goal || d.goalTurn !== turns) { d.goal = T.spot(56, far); d.goalTurn = turns; }
        T.steer(p, d.goal.x, d.goal.y, 1, dt); return;
      }
      if (ds < 150 + L * 90) {   // рядом водящий: уходим, но не бегом, пока не совсем впритык
        if (!d.goal || d.think <= 0) { d.goal = T.spot(56, far); d.think = 0.9; }
        T.steer(p, d.goal.x, d.goal.y, ds < 120 ? 1 : 0.5, dt);
        if (ds < 105 && d.dashCd <= 0 && Math.random() < dt * 4) { d.dx = (d.x - s.x) / ds; d.dy = (d.y - s.y) / ds; inp.b = true; }
        if (ds < 260 && d.peaCd <= 0 && Math.random() < dt * L) inp.a = true;
      } else if (d.goal && Math.hypot(d.goal.x - d.x, d.goal.y - d.y) > 40 && d.think > -4) T.steer(p, d.goal.x, d.goal.y, L > 0.4 || Math.random() < 0.985 ? 0.5 : 1, dt);
      else { inp.x = inp.y = 0; if (d.think < -G.rand(3, 9)) { d.goal = T.spot(56, far); d.think = 0; } }
    }

    function floor(q) {
      q.fillStyle = '#C98B55'; D.rr(q, X0 - 26, Y0 - 26, W + 52, H + 52, 34); q.fill(); q.lineWidth = 5; q.strokeStyle = INK; q.stroke();
      D.rr(q, X0, Y0, W, H, 18); q.fillStyle = STORE ? '#EFD9B4' : '#F7D9C4'; q.fill(); q.save(); q.clip();
      q.strokeStyle = 'rgba(43,26,61,0.14)'; q.lineWidth = 3; q.beginPath();
      for (let y = Y0 + 58; y < Y0 + H; y += 58) { q.moveTo(X0, y); q.lineTo(X0 + W, y); }
      for (let i = 0; i < 60; i++) { const r = i % 12, x = X0 + ((i * 317) % W), y = Y0 + r * 58; q.moveTo(x, y); q.lineTo(x, y + 58); }
      q.stroke();
      if (!STORE) { q.beginPath(); q.ellipse(800, 440, W * 0.28, H * 0.36, 0, 0, TAU); q.fillStyle = '#FF9DB0'; q.fill(); q.lineWidth = 10; q.strokeStyle = '#FFF4E0'; q.stroke(); q.lineWidth = 3; q.strokeStyle = INK; q.stroke(); }
      q.restore();
      for (const s of decor) {
        q.fillStyle = 'rgba(43,26,61,0.25)';
        if (s.r) { q.beginPath(); q.arc(s.x + 8, s.y + 10, s.r, 0, TAU); q.fill(); q.beginPath(); q.arc(s.x, s.y, s.r, 0, TAU); } else { D.rr(q, s.x + 8, s.y + 10, s.w, s.h, 16); q.fill(); D.rr(q, s.x, s.y, s.w, s.h, 16); }
        q.fillStyle = s.col; q.fill(); q.lineWidth = 4; q.strokeStyle = INK; q.stroke();
        q.lineWidth = 3;
        if (s.kind === 'table') { q.beginPath(); q.arc(s.x, s.y, s.r * 0.72, 0, TAU); q.fillStyle = '#FFF8E7'; q.fill(); q.stroke(); q.beginPath(); q.arc(s.x, s.y, 26, 0, TAU); q.fillStyle = '#FF6F91'; q.fill(); q.stroke(); }
        else if (s.kind === 'chair' || s.kind === 'jar') { q.beginPath(); q.arc(s.x, s.y, s.r * 0.62, 0, TAU); q.fillStyle = 'rgba(255,255,255,0.45)'; q.fill(); q.stroke(); }
        else if (s.kind === 'sofa') { for (const e of [0, 1]) { D.rr(q, s.x + 26 + e * (s.w - 52) / 2, s.y + 24, (s.w - 52) / 2, s.h - 30, 12); q.fillStyle = 'rgba(255,255,255,0.28)'; q.fill(); q.stroke(); D.rr(q, s.x + 4 + e * (s.w - 30), s.y + 8, 22, s.h - 14, 10); q.fillStyle = s.col; q.fill(); q.stroke(); } }
        else if (s.kind === 'sack') { q.beginPath(); q.arc(s.x, s.y, s.r * 0.36, 0, TAU); q.fillStyle = '#FFFDF6'; q.fill(); q.stroke(); }
        else for (let i = 0; i < 3; i++) { q.beginPath(); q.arc(s.x + s.w * (0.22 + i * 0.28), s.y + s.h / 2, 18, 0, TAU); q.fillStyle = ['#FF4F79', '#FFE14D', '#2EC4B6'][i]; q.fill(); q.stroke(); }
      }
    }
    function band(ctx, p) {   // повязка на глазах
      const d = p.data, y = d.y + 1, w = R * 0.9, f = d.face || 1;
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.fillStyle = '#D7263D';
      ctx.beginPath(); ctx.moveTo(d.x - f * w * 0.95, y - 4); ctx.lineTo(d.x - f * (w + 26), y - 12 + Math.sin(clock * 9) * 4); ctx.lineTo(d.x - f * (w + 20), y + 8 + Math.sin(clock * 9 + 1) * 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      D.rr(ctx, d.x - w, y - 11, w * 2, 22, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(d.x + i * w * 0.55, y, 3.5, 0, TAU); ctx.fill(); }
    }

    return {
      start() {
        if (G.fx) G.fx.floorY = 2000;
        G.players.forEach((p, i) => { const a = i / N * TAU; T.put(p, 800 + Math.cos(a) * W * 0.36, 440 + Math.sin(a) * H * 0.36); Object.assign(p.data, { stepT: 0, blink: G.rand(0.5, 2.5), peaCd: 0, sayT: 0, near: 0, alive: 0 }); });
        nextTurn(G.pick(G.players));
      },
      idle(dt) { for (const p of G.players) { p.data.vx = p.data.vy = 0; T.anim(p, dt); } if (G.time > 1) light += (1 - light) * Math.min(1, dt * 5); },
      update(dt) {
        clock += dt; callT -= dt; heatT -= dt;
        if ((sayT -= dt) <= 0 && sayT > -1) { G.status(''); sayT = -2; }
        if (lightT > 0) { lightT -= dt; if (lightT <= 0) { G.sfx('clunk', { vol: 0.5, pitch: 0.7 }); G.status('Темно! Кто где?'); sayT = 1.6; } } else turnT -= dt;
        light += ((lightT > 0 ? 1 : 0) - light) * Math.min(1, dt * 7);
        for (const p of G.players) {
          const d = p.data, s = p === seek;
          d.peaCd -= dt; d.sayT -= dt;
          if (s && lightT > 0) { d.vx = d.vy = 0; d.face = Math.sin(clock * 14) > 0 ? 1 : -1; continue; }
          T.drive(p, dt, { speed: s ? 335 : 300 });
          if (p.inp.bPressed && T.dash(p, s ? 760 : 700, 0.2, s ? 2.2 : 3.2) && !s && lightT <= 0) noise(d.x, d.y, p.color, 1.7);
          if (p.inp.aPressed && lightT <= 0) {
            if (s) {
              if (callT <= 0) {
                callT = 5; say(p, 'Ау!', 1.1); G.sfx('emote', { vol: 0.6, pitch: 0.8 });
                for (const q of G.players) if (q !== p) { say(q, G.pick(['Тут!', 'Ку-ку!', 'Я здесь!', 'Хи-хи!']), 1.1); q.data.sayX = q.data.x; q.data.sayY = q.data.y; if (!last || Math.hypot(q.data.x - d.x, q.data.y - d.y) < Math.hypot(last.x - d.x, last.y - d.y)) last = { x: q.data.x, y: q.data.y, t: clock }; }
              }
            } else if (d.peaCd <= 0) { d.peaCd = 5; const x = d.dx != null ? d.dx : d.face, y = d.dy || 0; peas.push({ x: d.x, y: d.y, vx: x * 620, vy: y * 620, t: 0, col: p.color }); G.sfx('throw', { vol: 0.25 }); }
          }
        }
        T.step(dt, {
          touch(a, b) { if (lightT <= 0 && (a === seek || b === seek)) d_hit = a === seek ? b : a; },
          wall(p, s, v) { if (lightT <= 0 && v > 190) { noise(p.data.x, p.data.y, p.color, 1.4); if (p === seek) say(p, 'Ай!', 0.6); if (p.jelly) p.jelly.squash(0.4); } },
        });
        if (d_hit) { const p = d_hit; d_hit = null; caught(p); }
        // шум шагов, пищалки, очки за прятки
        let near = 1e9;
        for (const p of G.players) {
          const d = p.data, sp = Math.hypot(d.vx, d.vy);
          T.anim(p, dt);
          if (p === seek || lightT > 0) continue;
          const ds = Math.hypot(d.x - seek.data.x, d.y - seek.data.y); near = Math.min(near, ds);
          if (sp > 190 && (d.stepT -= dt) <= 0) { d.stepT = 0.3; noise(d.x, d.y + R * 0.6, p.color); last = { x: d.x + G.rand(-1, 1) * 60 * (1.1 - G.level), y: d.y + G.rand(-1, 1) * 60 * (1.1 - G.level), t: clock }; }
          for (const q of squeaks) if (q.t <= 0 && Math.hypot(q.x - d.x, q.y - d.y) < 44) { q.t = 1.5; noise(q.x, q.y, p.color, 2); last = { x: q.x, y: q.y, t: clock }; G.sfx('boing', { vol: 0.4, pitch: 2 }); G.popup('Пи-и!', q.x, q.y - 40, '#FFE14D'); }
          if ((d.blink -= dt) < -0.3) d.blink = G.rand(1.6, 2.6);
          if (ds < 190 && (d.near -= dt) <= 0) { d.near = 0.7; G.buzz(p, 40); }
          if ((d.alive += dt) >= 5) { d.alive = 0; G.addScore(p, 1, d.x, d.y - 60); }
        }
        if (heatT <= 0 && lightT <= 0) { heatT = 0.25; heat = near < 130 ? 3 : near < 260 ? 2 : near < 420 ? 1 : 0; }
        for (const q of squeaks) q.t -= dt;
        for (const q of peas) {
          q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.exp(-2.2 * dt); q.vy *= Math.exp(-2.2 * dt);
          q.x = G.clamp(q.x, X0 + 20, X0 + W - 20); q.y = G.clamp(q.y, Y0 + 20, Y0 + H - 20);
          if (q.t > (q.n || 0) * 0.28 + 0.3 && (q.n || 0) < 3) { q.n = (q.n || 0) + 1; noise(q.x, q.y, q.col, 1, true); last = { x: q.x, y: q.y, t: clock }; }
        }
        peas = peas.filter((q) => q.t < 1.3);
        for (const r of rings) r.t += dt; rings = rings.filter((r) => r.t < 0.95);
        if (turnT <= 0 && lightT <= 0) {
          for (const p of G.players) if (p !== seek) G.addScore(p, 2, p.data.x, p.data.y - 60);
          G.popup('Никого!', seek.data.x, seek.data.y - 70, '#D7263D'); nextTurn(fewest(seek));
        }
      },
      bot,
      draw(ctx) {
        const m = ctx.getTransform().a || 1;
        if (!pic || Math.abs(picK - m) > 0.05) { picK = m; const K = Math.min(1.6, Math.max(0.4, m)); pic = document.createElement('canvas'); pic.width = 1600 * K; pic.height = 900 * K; const q = pic.getContext('2d'); q.scale(K, K); q.lineJoin = 'round'; floor(q); }
        ctx.drawImage(pic, 0, 0, 1600, 900);
        for (const q of squeaks) { ctx.beginPath(); ctx.ellipse(q.x, q.y, 26, q.t > 1.2 ? 12 : 20, 0, 0, TAU); ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); ctx.beginPath(); ctx.arc(q.x + 6, q.y - 4, 3, 0, TAU); ctx.fillStyle = INK; ctx.fill(); }
        const tags = [], hide = Math.max(0, light * 1.15 - 0.15);
        if (hide > 0.02) for (const p of T.sorted()) if (p !== seek) G.drawJelly(ctx, p, { alpha: hide, tags: hide > 0.7 ? tags : undefined, name: hide > 0.7 ? p.name : false });
        const dark = (1 - light) * 0.9;
        if (dark > 0.01) {
          ctx.globalAlpha = dark; ctx.fillStyle = '#1A1033'; ctx.fillRect(-500, -500, 2600, 1900); ctx.globalAlpha = 1;
          for (const r of rings) {
            const u = r.t / 0.95;
            ctx.globalAlpha = (1 - u) * (1 - light); ctx.strokeStyle = r.col; ctx.lineWidth = 7 * (1 - u) + 2;
            ctx.beginPath(); ctx.arc(r.x, r.y, 14 + u * 52 * r.big, 0, TAU); ctx.stroke();
            ctx.fillStyle = r.col; ctx.beginPath(); ctx.ellipse(r.x, r.y, 13, 9, 0, 0, TAU); ctx.fill();
          }
          for (const q of peas) { ctx.globalAlpha = 1 - light; ctx.fillStyle = '#8EDB4F'; ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, TAU); ctx.fill(); }
          for (const p of G.players) {
            const d = p.data; if (p === seek) continue;
            if (d.blink < 0) { ctx.globalAlpha = (1 - light) * Math.sin(Math.min(1, -d.blink / 0.3) * Math.PI); for (const s of [-1, 1]) { ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.ellipse(d.x + s * 11, d.y, 7, 9, 0, 0, TAU); ctx.fill(); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(d.x + s * 11, d.y, 4, 0, TAU); ctx.fill(); } }
          }
          ctx.globalAlpha = 1;
        }
        // водящий виден всегда: вокруг него «холодно — тепло — горячо»
        if (seek) {
          const d = seek.data, HOT = ['#5BC0EB', '#FFE14D', '#FF8A3D', '#FF3B4E'][heat];
          if (dark > 0.05) { ctx.globalAlpha = 0.2 * (1 - light); ctx.fillStyle = HOT; ctx.beginPath(); ctx.arc(d.x, d.y, 74 + Math.sin(clock * (4 + heat * 4)) * 6, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
          G.drawJelly(ctx, seek, { tags });
          band(ctx, seek);
          if (dark > 0.5) D.text(ctx, ['Холодно', 'Теплее', 'Тепло!', 'Горячо!'][heat], d.x, d.y + R + 24, { size: 24, font: 'hand', color: HOT, outline: 6 });
        }
        if (Jelly.drawTags) Jelly.drawTags(ctx, tags);
        for (const p of G.players) {
          const d = p.data; if (!(d.sayT > 0)) continue;
          const x = p === seek || light > 0.5 ? d.x : d.sayX || d.x, y = (p === seek || light > 0.5 ? d.y : d.sayY || d.y) - 74, w = 34 + d.say.length * 14;
          D.panel(ctx, x - w / 2, y - 22, w, 40, { r: 14, lw: 3, fill: '#FFF', shadow: false }); D.text(ctx, d.say, x, y - 1, { size: 25, font: 'hand', color: p === seek ? '#D7263D' : INK });
        }
        if (lightT <= 0 && turnT > 0) { D.rr(ctx, 620, 852, 360 * Math.min(1, turnT / TURN), 14, 7); ctx.fillStyle = turnT < 5 ? '#FF4F79' : '#FFE14D'; if (N < 9 && turnT > 0.3) { ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); } }
      },
    };
    var d_hit;
  },
});
