/* Мини-игра «Тарелка-сумо»: столкни всех с тарелки в кипящий джем. Образец для остальных игр. */
ZH.registerGame({
  id: 'sumo',
  name: 'Тарелка-сумо',
  goal: 'Столкни всех с тарелки в кипящий джем. Тарелка понемногу уменьшается.',
  controls: 'Джойстик — бег, «Прыжок», «Толчок» — рывок в сторону',
  pad: { layout: 'move', a: 'Прыжок', b: 'Толчок' },
  time: 60,
  elimination: true,          // выбывание: последний оставшийся — победитель

  create(G) {
    const JAM_Y = 760;
    const plate = { cx: 800, y: 560, w: 1000, minW: 360, h: 34 };
    let solid = null;
    let bubbles = [];
    let sinking = [];          // упавшие в джем: тонут с пузырями, а не исчезают мгновенно
    let steam = [];            // пар над кастрюлей
    let dripT = 0;             // капли с тающего края тарелки
    let duelSaid = false, duelT = 0;
    const OOPS = ['Ой-ой!', 'Мама!', 'Держусь!', 'Ай!'];

    function rebuild() {
      if (solid) G.w.removeSolid(solid);
      solid = G.w.addSolid({ x: plate.cx - plate.w / 2, y: plate.y, w: plate.w, h: plate.h, kind: 'solid', tag: 'plate' });
    }

    function tickDecor(dt) {
      for (const b of bubbles) { b.t += dt; if (b.t > 3) { b.t = 0; b.x = G.rand(0, 1600); } }
      for (const s of steam) { s.t += dt; if (s.t > 4) { s.t = 0; s.x = G.rand(0, 1600); } }
      for (const s of sinking) s.t += dt;
      sinking = sinking.filter((s) => s.t < 1.6);
    }

    // желе у самого края тарелки — пугается
    function nearEdge(p) {
      const b = p.body;
      if (!b || !b.grounded) return false;
      return Math.abs(b.x - plate.cx) > plate.w / 2 - 46;
    }

    return {
      start() {
        G.world({ walls: false, floorY: JAM_Y });
        const n = G.players.length;
        // впятером и больше тарелка шире; тает она с новой ширины и за то же время
        plate.w = plate.w0 = n > 6 ? 1360 : n > 4 ? 1200 : 1000;
        rebuild();
        G.players.forEach((p, i) => {
          const x = plate.cx - plate.w / 2 + 80 + (i + 0.5) * ((plate.w - 160) / n);
          G.spawn(p, x, plate.y - 140 - (i % 2) * 40, { pushSpeed: 1050, pushCooldown: 0.8 });
        });
        for (let i = 0; i < 14; i++) bubbles.push({ x: G.rand(0, 1600), r: G.rand(8, 22), t: G.rand(0, 3) });
        for (let i = 0; i < 7; i++) steam.push({ x: G.rand(0, 1600), t: G.rand(0, 4), w: G.rand(0.7, 1.3) });
      },

      idle(dt) { G.step(dt); tickDecor(dt); },

      update(dt) {
        // тарелка сжимается после 12 секунд
        if (G.time > 12 && plate.w > plate.minW) {
          const nw = Math.max(plate.minW, plate.w - 14 * dt * (plate.w0 - plate.minW) / 640);
          if ((plate.w | 0) !== (nw | 0)) { plate.w = nw; rebuild(); }
          if (G.time > 12 && G.time < 12.1) G.status('Тарелка тает!');
          // с тающих краёв капает в джем
          dripT -= dt;
          if (dripT <= 0) {
            dripT = 0.35;
            const side = Math.random() < 0.5 ? -1 : 1;
            G.burst('drops', plate.cx + side * (plate.w / 2 + 6), plate.y + plate.h, { color: '#D9DCE6', n: 2, power: 0.25 });
          }
        }
        if (G.time > 15 && G.statusText === 'Тарелка тает!') G.status('');   // надпись не висит до конца раунда
        G.step(dt);
        for (const p of G.players) {
          if (!p.out && p.body && p.body.y > JAM_Y + 10) {
            G.burst('drops', p.body.x, JAM_Y, { color: '#D7263D', n: 16, power: 1 });
            G.burst('ring', p.body.x, JAM_Y, { color: '#FF6F91', radius: 90 });
            G.popup('Буль!', p.body.x, JAM_Y - 70, '#D7263D');
            sinking.push({ p, x: p.body.x, t: 0 });
            G.eliminate(p, { fx: false });
          }
        }
        // остались двое — объявляем финальную схватку (один раз)
        if (!duelSaid && G.players.length > 2 && G.alive().length === 2) {
          duelSaid = true;
          G.status('Финальная схватка!');
          G.sfx('whistle', { vol: 0.5 });
        }
        if (duelSaid && G.statusText === 'Финальная схватка!' && (duelT += dt) > 2.5) G.status('');
        tickDecor(dt);
      },

      // боты: идут к ближайшему сопернику, толкают вплотную, не подходят к краю
      bot(p, dt) {
        const d = p.data;
        const b = p.body;
        if (!b) return;
        d.think = (d.think || 0) - dt;
        const left = plate.cx - plate.w / 2, right = plate.cx + plate.w / 2;
        let target = null, best = 1e9;
        for (const o of G.players) {
          if (o === p || o.out || !o.body) continue;
          let dist = Math.abs(o.body.x - b.x) + Math.abs(o.body.y - b.y) * 0.5;
          // впятером и больше: не наваливаться всей толпой на одного
          if (G.players.length > 4) for (const q of G.players) if (q !== p && q !== o && !q.out && q.bot && q.data.foe === o) dist += 240;
          if (dist < best) { best = dist; target = o; }
        }
        d.foe = target;
        let dir = 0;
        if (target) dir = Math.sign(target.body.x - b.x);
        const margin = 90 + (1 - G.level) * 60;
        if (b.x < left + margin) dir = 1;
        if (b.x > right - margin) dir = -1;
        p.inp.x = dir * (0.6 + G.level * 0.4);
        p.inp.b = false;
        const room = Math.sign(target ? target.body.x - b.x : 1) > 0 ? right - b.x : b.x - left;   // сколько тарелки позади цели — рывок не должен унести самого бота за край
        if (target && best < (G.players.length > 4 ? 140 + 480 : 140) && target && Math.abs(target.body.x - b.x) < 140 && d.think <= 0 && G.time > 1.8 && room > (60 + G.level * 260) * Math.max(0.15, 1 - Math.max(0, G.time - 14) / 20)) {   // к концу осторожность тает — финал не затягивается
          d.think = 0.5 + (1 - G.level) * 1.2;
          if (Math.random() < 0.35 + G.level * 0.45) { p.inp.x = Math.sign(target.body.x - b.x); p.inp.b = true; }
        }
        p.inp.a = Math.random() < dt * (0.3 + G.level);
      },

      draw(ctx) {
        const D = G.draw;
        // кастрюля с джемом внизу
        ctx.fillStyle = '#B81D35';
        ctx.fillRect(-400, JAM_Y, 2400, 400);
        ctx.fillStyle = '#D7263D';
        ctx.beginPath();
        ctx.moveTo(-400, JAM_Y);
        for (let x = -400; x <= 2000; x += 40) ctx.lineTo(x, JAM_Y + Math.sin(x * 0.02 + G.time * 3) * 7);
        ctx.lineTo(2000, 1200); ctx.lineTo(-400, 1200); ctx.closePath(); ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
        ctx.beginPath();
        for (const b of bubbles) {
          const k = Math.sin(Math.min(1, Math.max(0, b.t / 3)) * Math.PI);
          if (k <= 0.01) continue;
          ctx.moveTo(b.x + b.r * k, JAM_Y + 30 - k * 20); ctx.arc(b.x, JAM_Y + 30 - k * 20, b.r * k, 0, Math.PI * 2);
        }
        ctx.fillStyle = '#FF6F91'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
        // пар над кипящим джемом
        ctx.lineCap = 'round';
        for (const s of steam) {
          const k = s.t / 4;
          ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, Math.max(0, k)) * Math.PI)) * 0.45;
          ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 10 * s.w;
          ctx.beginPath();
          for (let i = 0; i <= 6; i++) {
            const yy = JAM_Y - 10 - k * 160 - i * 14;
            const xx = s.x + Math.sin(i * 0.9 + G.time * 2 + s.x) * 12 * s.w;
            if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // упавшие тонут: желе уходит в джем, сверху — пузыри
        for (const s of sinking) {
          if (!s.p.jelly) continue;
          const k = Math.min(1, s.t / 1.2);
          ctx.save();
          ctx.beginPath(); ctx.rect(s.x - 200, JAM_Y - 400, 400, 400 + Math.sin(s.x * 0.02 + G.time * 3) * 7); ctx.clip();
          ctx.translate(s.x - s.p.jelly.x, JAM_Y - 10 + k * 110 - s.p.jelly.y);
          G.drawJelly(ctx, s.p, { name: false, alpha: 1 });
          ctx.restore();
          if (s.t > 0.3) {
            const q = (s.t - 0.3) / 1.3;
            for (let i = 0; i < 3; i++) {
              const r = (6 + i * 3) * Math.sin(Math.min(1, q * 1.5 + i * 0.2) * Math.PI);
              if (r <= 0) continue;
              ctx.beginPath(); ctx.arc(s.x + (i - 1) * 24, JAM_Y - 6 - i * 4, r, 0, Math.PI * 2);
              ctx.fillStyle = '#FF6F91'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
            }
          }
        }
        // ножка и тарелка
        D.slab(ctx, plate.cx - 40, plate.y + plate.h, 80, JAM_Y - plate.y - plate.h + 10, '#D9DCE6', 6);
        ctx.fillStyle = 'rgba(43,26,61,0.22)';
        ctx.beginPath(); ctx.ellipse(plate.cx + 8, plate.y + plate.h / 2 + 8, plate.w / 2 + 14, plate.h / 2 + 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(plate.cx, plate.y + plate.h / 2, plate.w / 2 + 14, plate.h / 2 + 10, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(plate.cx, plate.y + plate.h / 2 - 3, plate.w / 2 - 40, plate.h / 2 - 6, 0, 0, Math.PI * 2);
        ctx.strokeStyle = '#4D6BFE'; ctx.lineWidth = 3; ctx.stroke();
        // у края — испуганная реплика над головой
        for (const p of G.players) {
          if (p.out || !p.jelly) continue;
          let emote = null;
          if (G.time > 1 && nearEdge(p)) emote = OOPS[G.players.indexOf(p) % OOPS.length];
          G.drawJelly(ctx, p, { emote });
        }
      },
    };
  },
});
