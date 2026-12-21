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

    function rebuild() {
      if (solid) G.w.removeSolid(solid);
      solid = G.w.addSolid({ x: plate.cx - plate.w / 2, y: plate.y, w: plate.w, h: plate.h, kind: 'solid', tag: 'plate' });
    }

    return {
      start() {
        G.world({ walls: false, floorY: JAM_Y });
        rebuild();
        const n = G.players.length;
        G.players.forEach((p, i) => {
          const x = plate.cx - plate.w / 2 + 80 + (i + 0.5) * ((plate.w - 160) / n);
          G.spawn(p, x, plate.y - 140 - (i % 2) * 40, { pushSpeed: 1050, pushCooldown: 0.8 });
        });
        for (let i = 0; i < 14; i++) bubbles.push({ x: G.rand(0, 1600), r: G.rand(8, 22), t: G.rand(0, 3) });
      },

      update(dt) {
        // тарелка сжимается после 12 секунд
        if (G.time > 12 && plate.w > plate.minW) {
          const nw = Math.max(plate.minW, plate.w - 14 * dt);
          if ((plate.w | 0) !== (nw | 0)) { plate.w = nw; rebuild(); }
          if (G.time > 12 && G.time < 12.1) G.status('Тарелка тает!');
        }
        G.step(dt);
        for (const p of G.players) {
          if (!p.out && p.body && p.body.y > JAM_Y + 10) {
            G.burst('drops', p.body.x, JAM_Y, { color: '#D7263D', n: 16, power: 1 });
            G.burst('ring', p.body.x, JAM_Y, { color: '#FF6F91', radius: 90 });
            G.eliminate(p, { fx: false });
          }
        }
        for (const b of bubbles) { b.t += dt; if (b.t > 3) { b.t = 0; b.x = G.rand(0, 1600); } }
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
          const dist = Math.abs(o.body.x - b.x) + Math.abs(o.body.y - b.y) * 0.5;
          if (dist < best) { best = dist; target = o; }
        }
        let dir = 0;
        if (target) dir = Math.sign(target.body.x - b.x);
        const margin = 90 + (1 - G.level) * 60;
        if (b.x < left + margin) dir = 1;
        if (b.x > right - margin) dir = -1;
        p.inp.x = dir * (0.6 + G.level * 0.4);
        p.inp.b = false;
        const room = Math.sign(target ? target.body.x - b.x : 1) > 0 ? right - b.x : b.x - left;   // сколько тарелки позади цели — рывок не должен унести самого бота за край
        if (target && best < 140 && d.think <= 0 && G.time > 1.8 && room > (60 + G.level * 260) * Math.max(0.15, 1 - Math.max(0, G.time - 14) / 20)) {   // к концу осторожность тает — финал не затягивается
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
        for (const b of bubbles) {
          const k = Math.sin(Math.min(1, b.t / 3) * Math.PI);
          ctx.beginPath(); ctx.arc(b.x, JAM_Y + 30 - k * 20, b.r * k, 0, Math.PI * 2);
          ctx.fillStyle = '#FF6F91'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
        }
        // ножка и тарелка
        D.slab(ctx, plate.cx - 40, plate.y + plate.h, 80, JAM_Y - plate.y - plate.h + 10, '#D9DCE6', 6);
        ctx.fillStyle = 'rgba(43,26,61,0.22)';
        ctx.beginPath(); ctx.ellipse(plate.cx + 8, plate.y + plate.h / 2 + 8, plate.w / 2 + 14, plate.h / 2 + 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(plate.cx, plate.y + plate.h / 2, plate.w / 2 + 14, plate.h / 2 + 10, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = G.INK; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(plate.cx, plate.y + plate.h / 2 - 3, plate.w / 2 - 40, plate.h / 2 - 6, 0, 0, Math.PI * 2);
        ctx.strokeStyle = '#4D6BFE'; ctx.lineWidth = 3; ctx.stroke();
        G.drawJellies(ctx, { skipOut: true });
      },
    };
  },
});
