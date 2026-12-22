/* Мини-игра «Ягодный дождь»: сверху сыплются ягоды и подлянки, ловим телом. Платформер: стол и доски-полки. */
ZH.registerGame({
  id: 'berries',
  name: 'Ягодный дождь',
  goal: 'Лови ягоды телом: клубника +1, черника +2, золотая вишня +5. Красный перец оглушает, лёд — скользко!',
  controls: 'Джойстик — бег, «Прыжок» — на полки',
  pad: { layout: 'run', a: 'Прыжок' },
  time: 45,
  showScores: true,

  create(G) {
    const D = G.draw, INK = G.INK;
    const FLOOR = 820;
    // доски-полки: до самой верхней можно допрыгнуть ступеньками (шаг ≤ 170 px)
    const SHELVES = [
      { x: 60, y: 650, w: 420 },
      { x: 1120, y: 650, w: 420 },
      { x: 510, y: 495, w: 580 },
      { x: 140, y: 340, w: 330 },
      { x: 1130, y: 340, w: 330 },
    ];
    const TYPES = {
      straw:  { r: 27, pts: 1, w: 56, life: 3.4 },
      blue:   { r: 23, pts: 2, w: 21, life: 3.4 },
      gold:   { r: 31, pts: 5, w: 5, life: 4.6 },
      pepper: { r: 28, pts: 0, w: 11, life: 3.6 },
      ice:    { r: 26, pts: 0, w: 9, life: 3.6 },
    };
    const STORMS = [15, 31];

    let items = [];
    let sprK = 0;          // масштаб для картинок предметов
    let spawnT = 0.6, stormT = 0, stormIdx = 0, statusT = 0, frame = 0, goldSeen = false;

    function say(text, t) { G.status(text); statusT = t || 2; }

    function pickKind() {
      let w = TYPES, tot = 0, list = [];
      const storm = stormT > 0;
      let peppers = 0;
      for (const it of items) if (it.kind === 'pepper') peppers++;
      for (const k in w) {
        let ww = w[k].w;
        if (storm) ww = k === 'blue' ? 40 : k === 'gold' ? 10 : k === 'straw' ? 45 : 2;
        if (k === 'pepper' && peppers >= 4) ww = 0;
        list.push([k, ww]); tot += ww;
      }
      let r = Math.random() * tot;
      for (const e of list) { r -= e[1]; if (r <= 0) return e[0]; }
      return 'straw';
    }

    function spawnItem(kind, x) {
      const T = TYPES[kind];
      items.push({
        kind, x: x != null ? x : G.rand(70, 1530), y: -40, vy: G.rand(60, 180), r: T.r, state: 'fall',
        t: 0, ph: G.rand(0, 6.28), rot: G.rand(-0.5, 0.5), vr: G.rand(-2.2, 2.2), bounces: 0, sitT: 0, life: T.life,
      });
      if (kind === 'gold' && !goldSeen) { goldSeen = true; say('Золотая вишня!', 1.8); }
    }

    /* ---------- ловля ---------- */
    function collect(p, it) {
      const b = p.body, d = p.data;
      const x = it.x, y = it.y;
      if (it.kind === 'pepper') {
        if (p.stun > 0) return false;             // уже пыхтит — перец пролетает насквозь
        p.stun = 1.2; d.slip = 0; d.combo = 0;
        d.emote = 'Остро!'; d.emoteT = 1.3;
        G.sfx('sizzle', { vol: 0.7 }); G.sfx('bump', { vol: 0.45, pitch: 0.6 });
        G.shake(5); G.buzz(p, 300);
        G.burst('stars', b.x, b.y - 20, { n: 8, power: 0.8, color: '#D7263D' });
        G.burst('dust', b.x, b.y + b.r * 0.4, { n: 6, power: 0.6 });
        if (p.jelly) p.jelly.poke(0, 1, 0.95);
        G.popup('Ай, остро!', b.x, b.y - 100, '#D7263D');
        return true;
      }
      if (it.kind === 'ice') {
        d.slip = 2.4;
        d.emote = 'Скользко!'; d.emoteT = 1.2;
        G.sfx('crack', { vol: 0.6 }); G.sfx('whoosh', { vol: 0.35, pitch: 1.5 });
        G.burst('stars', x, y, { n: 8, power: 0.7, color: '#BDEBFF' });
        G.burst('ring', b.x, b.y + b.r, { color: '#BDEBFF', radius: 80 });
        G.popup('Скользко!', b.x, b.y - 100, '#3C9BD0');
        G.buzz(p, 80);
        return true;
      }
      const T = TYPES[it.kind];
      const now = G.time;
      d.combo = (now - (d.lastCatch || -9) < 1.1) ? (d.combo || 0) + 1 : 0;
      d.lastCatch = now;
      G.addScore(p, T.pts, x, y - 36);
      const colors = { straw: '#FF3B5C', blue: '#4D6BFE', gold: '#FFC21A' };
      G.burst('drops', x, y, { n: it.kind === 'gold' ? 14 : 6, power: 0.55, color: colors[it.kind], scale: 0.75 });
      if (p.jelly) { p.jelly.squash(it.kind === 'gold' ? 0.7 : 0.3); }
      if (it.kind === 'gold') {
        G.sfx('coin', { vol: 0.8 }); G.sfx('fanfare', { vol: 0.3, pitch: 1.7 });
        G.burst('confetti', b.x, b.y - 30, { n: 22, power: 0.6, colors: ['#FFC21A', '#FFE9A8', '#FFFFFF', '#FF6F91'] });
        G.shake(3); G.buzz(p, 120);
        if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
        d.emote = 'Ура!'; d.emoteT = 1.0;
      } else if (it.kind === 'blue') {
        G.sfx('pop', { vol: 0.5, pitch: 1.35 + Math.min(d.combo, 5) * 0.06 });
        G.buzz(p, 25);
      } else {
        G.sfx('pop', { vol: 0.4, pitch: 1.0 + Math.min(d.combo, 6) * 0.08 });
        G.buzz(p, 15);
      }
      if (d.combo === 4) { G.popup('Серия!', b.x, b.y - 130, '#FF6F91'); G.sfx('blip', { vol: 0.4, pitch: 1.6 }); }
      return true;
    }

    /* ---------- простая физика предметов ---------- */
    function stepItems(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.t += dt; it.rot += it.vr * dt;
        if (it.state === 'fall') {
          const py = it.y;
          const vmax = it.kind === 'gold' ? 430 : 650;
          it.vy = Math.min(it.vy + 820 * dt, vmax);
          it.y += it.vy * dt;
          it.x += Math.sin(it.t * 2.4 + it.ph) * 16 * dt;
          let sy = null;
          for (const s of SHELVES) {
            if (it.x > s.x - 4 && it.x < s.x + s.w + 4 && py + it.r <= s.y + 6 && it.y + it.r >= s.y && (sy == null || s.y < sy)) sy = s.y;
          }
          if (sy == null && it.y + it.r >= FLOOR) sy = FLOOR;
          if (sy != null) {
            it.y = sy - it.r;
            const soft = it.kind === 'straw' || it.kind === 'blue' || it.kind === 'gold';
            if (soft && it.vy > 330 && it.bounces < 1) {
              it.vy = -it.vy * 0.36; it.bounces++;
              G.burst('drops', it.x, it.y + it.r, { n: 2, power: 0.25, color: it.kind === 'blue' ? '#4D6BFE' : it.kind === 'gold' ? '#FFC21A' : '#FF3B5C', scale: 0.55 });
            } else {
              it.state = 'sit'; it.vy = 0; it.sitT = 0; it.vr *= 0.2;
              if (it.kind === 'pepper' || it.kind === 'ice') G.burst('dust', it.x, it.y + it.r, { n: 3, power: 0.3 });
            }
          }
        } else {
          it.sitT += dt;
          if (it.sitT > it.life) { items.splice(i, 1); }
        }
      }
    }

    function applySlip(p, dt) {
      const d = p.data, c = p.ctrl;
      if (!c || !d.base) return;
      if (d.slip > 0) {
        d.slip -= dt;
        c.accel = 1000; c.brake = 240; c.airBrake = 260; c.runSpeed = d.base.runSpeed * 1.08;
        d.iceT = (d.iceT || 0) - dt;
        if (d.iceT <= 0 && p.body) { d.iceT = 0.16; G.burst('stars', p.body.x, p.body.y + p.body.r, { n: 1, power: 0.2, color: '#BDEBFF', scale: 0.55 }); }
      } else if (c.accel !== d.base.accel) {
        c.accel = d.base.accel; c.brake = d.base.brake; c.airBrake = d.base.airBrake; c.runSpeed = d.base.runSpeed;
      }
    }

    function tickPlayers(dt) {
      for (const p of G.players) {
        const d = p.data;
        if (d.emoteT > 0) d.emoteT -= dt;
        applySlip(p, dt);
        if (p.stun > 0 && p.body && p.jelly) {
          d.puffT = (d.puffT || 0) - dt;
          if (d.puffT <= 0) {
            d.puffT = 0.15;
            G.burst('dust', p.body.x + G.rand(-26, 26), p.body.y - p.body.r * 0.6, { n: 2, power: 0.3, dir: Math.random() < 0.5 ? -1 : 1 });
            p.jelly.poke(G.rand(-1, 1), G.rand(-1, 0), 0.4);
          }
        }
      }
    }

    function catches() {
      const n = G.players.length;
      for (let k = 0; k < n; k++) {
        const p = G.players[(k + frame) % n];
        const b = p.body;
        if (p.out || !b) continue;
        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          const dx = it.x - b.x, dy = it.y - b.y, rr = b.r + it.r * 0.8;
          if (dx * dx + dy * dy < rr * rr) { if (collect(p, it)) items.splice(i, 1); }
        }
      }
    }

    /* ---------- боты ---------- */
    function landingOf(it) {
      if (it.state === 'sit') return { y: it.y + it.r, t: 0 };
      let sy = FLOOR;
      for (const s of SHELVES) if (it.x > s.x - 6 && it.x < s.x + s.w + 6 && it.y + it.r <= s.y + 6 && s.y < sy) sy = s.y;
      const dd = Math.max(0, sy - it.r - it.y), g = 820, v = Math.max(0, it.vy);
      return { y: sy, t: (-v + Math.sqrt(v * v + 2 * g * dd)) / g };
    }
    function hgap(s, x) { return Math.max(s.x - x, 0, x - (s.x + s.w)); }
    function hazardNear(x, y) {
      for (const h of items) {
        if (h.kind !== 'pepper' && !(h.kind === 'ice' && G.level > 0.6)) continue;
        const l = landingOf(h);
        if (Math.abs(h.x - x) < 85 && Math.abs(l.y - y) < 90) return true;
      }
      return false;
    }
    function threatDir(p) {
      const b = p.body, footY = b.y + b.r;
      for (const h of items) {
        if (h.kind !== 'pepper' && !(h.kind === 'ice' && G.level > 0.6)) continue;
        const dx = b.x - h.x;
        if (Math.abs(dx) > 100 + G.level * 25) continue;
        let danger = false;
        if (h.state === 'sit') danger = Math.abs(h.y - b.y) < 100;
        else { const l = landingOf(h); danger = Math.abs(l.y - footY) < 90 && h.y < b.y + 30 && h.y > b.y - 430; }
        if (danger) {
          let dir = dx === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(dx);
          if (b.x < 110) dir = 1; else if (b.x > 1490) dir = -1;
          return dir;
        }
      }
      return 0;
    }
    function pickTarget(p) {
      const b = p.body, L = G.level, d = p.data;
      const surf = (b.grounded && b.ground) ? b.ground.y : (d.surf != null ? d.surf : FLOOR);
      let best = null, bs = 0;
      for (const it of items) {
        if (it.kind === 'pepper' || it.kind === 'ice') continue;
        const T = TYPES[it.kind], lan = landingOf(it);
        const rise = surf - lan.y;
        let cost = Math.abs(it.x - b.x) / 540 + 0.1;
        if (rise > 60) cost += 0.45 * Math.ceil(rise / 165) + 0.2; else if (rise < -60) cost += 0.25;
        const avail = lan.t + (it.state === 'sit' ? it.life - it.sitT : it.life);
        if (cost > avail + 0.1) continue;
        let v = T.pts;
        if (hazardNear(it.x, lan.y)) v *= 0.3;
        let sc = v / (cost + 0.35) * (1 + (Math.random() - 0.5) * (1 - L) * 2.2);
        if (G.players.length > 4) for (const o of G.players) if (o !== p && o.bot && o.data.tgt === it) sc *= 0.1;
        if (sc > bs) { bs = sc; best = it; }
      }
      return best;
    }

    return {
      start() {
        G.world({ height: FLOOR });
        for (const s of SHELVES) G.w.addSolid({ x: s.x, y: s.y, w: s.w, h: 22, kind: 'oneway', tag: 'shelf' });
        if (G.fx) G.fx.surfaces = SHELVES.map((s) => ({ x: s.x, y: s.y, w: s.w }));
        const n = G.players.length;
        G.players.forEach((p, i) => {
          const x = n > 1 ? 150 + i * (1300 / (n - 1)) : 800;
          G.spawn(p, x, FLOOR - 50, { runSpeed: 600, accel: 4600, jumpSpeed: 1250 });
          const c = p.ctrl;
          p.data.base = { accel: c.accel, brake: c.brake, airBrake: c.airBrake, runSpeed: c.runSpeed };
          p.data.slip = 0; p.data.combo = 0;
        });
        say('Лови ягоды, берегись перца!', 4);
      },

      idle(dt) { G.step(dt); tickPlayers(dt); },

      update(dt) {
        frame++;
        for (const p of G.players) p.inp.bPressed = false;   // «Толчка» в этой игре нет (на клавиатуре Shift давал рывок)
        // подсказки и ливни
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        if (stormIdx < STORMS.length && G.time >= STORMS[stormIdx]) {
          stormIdx++; stormT = 2.6; say('Ягодный ливень!', 2.6); G.sfx('whoosh', { vol: 0.6, pitch: 0.8 }); G.shake(3);
        }
        if (stormT > 0) stormT -= dt;
        // сыплем
        const k = G.clamp(G.time / 45, 0, 1);
        const mult = 0.55 + 0.12 * G.players.length;
        spawnT -= dt;
        let guard = 0;
        while (spawnT <= 0 && guard++ < 8) {
          spawnItem(pickKind());
          spawnT += (0.74 - 0.4 * k) / mult * (stormT > 0 ? 0.28 : 1);
        }
        G.step(dt);
        stepItems(dt);
        tickPlayers(dt);
        catches();
        for (const p of G.players) if (p.body && p.body.grounded && p.body.ground) p.data.surf = p.body.ground.y;
      },

      bot(p, dt) {
        const b = p.body, d = p.data, inp = p.inp, L = G.level;
        if (!b) return;
        if (p.stun > 0) { inp.x = 0; inp.y = 0; inp.a = false; d.jh = false; return; }
        if (b.grounded && b.ground) d.surf = b.ground.y;
        const surf = d.surf != null ? d.surf : FLOOR;
        d.think = (d.think || 0) - dt;
        if (d.fleeT > 0) d.fleeT -= dt;
        if (d.think <= 0 || !d.tgt || items.indexOf(d.tgt) < 0) {
          d.think = 0.08 + (1 - L) * 0.6;
          d.tgt = pickTarget(p);
          if (Math.random() < 0.3 + 0.7 * L) { const f = threatDir(p); if (f) { d.fleeT = 0.4; d.fleeDir = f; } }
        }
        let mx = 0, jump = false, down = false;
        const it = d.tgt;
        if (d.fleeT > 0) {
          mx = d.fleeDir;
        } else if (it) {
          const lan = landingOf(it);
          const rise = surf - lan.y;
          const dx = it.x - b.x;
          if (Math.abs(rise) <= 60) {
            mx = Math.abs(dx) < 10 ? 0 : Math.sign(dx) * Math.min(1, 0.4 + Math.abs(dx) / 80);
          } else if (rise > 60) {
            let best = null, bc = 1e9;
            for (const s of SHELVES) {
              const up = surf - s.y;
              if (up < 40 || up > 235 || s.y < lan.y - 15) continue;
              const cost = Math.abs(s.y - lan.y) * 1.3 + hgap(s, it.x) * 0.6 + hgap(s, b.x) * 0.9;
              if (cost < bc) { bc = cost; best = s; }
            }
            if (best) {
              const tx = Math.min(Math.max(it.x, best.x + 50), best.x + best.w - 50);
              const ddx = tx - b.x;
              mx = Math.abs(ddx) < 14 ? 0 : Math.sign(ddx);
              if (b.grounded && b.x > best.x + 28 && b.x < best.x + best.w - 28) jump = true;
            } else mx = Math.sign(dx);
          } else {
            mx = Math.sign(dx) * (Math.abs(dx) < 10 ? 0 : 1);
            if (Math.abs(dx) < 260 && b.grounded && b.ground && b.ground.kind === 'oneway') { down = true; jump = true; }
          }
        } else {
          // делать нечего — идём к центру (впятером и больше — каждый к своему месту, чтобы не толпиться)
          const n = G.players.length, hx = n > 4 ? 150 + G.players.indexOf(p) * (1300 / (n - 1)) : 800;
          mx = Math.abs(hx - b.x) < (n > 4 ? 50 : 120) ? 0 : Math.sign(hx - b.x) * 0.6;
        }
        // ягода падает прямо над головой — подпрыгнуть навстречу (сильные делают это чаще и точнее)
        if (it && it.state === 'fall' && !jump && b.grounded && d.hopFor !== it && Math.abs(it.x - b.x) < 45 && it.y < b.y - 70 && it.y > b.y - 260 && it.vy > 0) {
          d.hopFor = it;
          if (Math.random() < 0.2 + 0.75 * L) jump = true;
        }
        if (!jump && b.grounded && Math.random() < dt * 0.12 * (1 - L)) jump = true;   // неумелые подпрыгивают зря
        inp.x = mx * (0.42 + 0.58 * L);
        inp.y = down ? 1 : 0;
        if (jump && b.grounded && !d.jh) { d.jh = true; inp.a = true; }
        else if (d.jh) {
          if (!down && b.vy < 0 && !b.grounded) inp.a = true;
          else { d.jh = false; inp.a = false; }
        } else inp.a = false;
      },

      draw(ctx) {
        sprK = window.JELLY && JELLY.sprite ? JELLY.pixelScale(ctx) : 0;
        // стол
        D.table(ctx, FLOOR);
        // полки
        for (const s of SHELVES) {
          ctx.fillStyle = '#8A5A33';
          for (const bx of [s.x + 44, s.x + s.w - 44]) {
            ctx.beginPath(); ctx.moveTo(bx - 16, s.y + 22); ctx.lineTo(bx + 16, s.y + 22); ctx.lineTo(bx, s.y + 66); ctx.closePath();
            ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke();
          }
          D.slab(ctx, s.x, s.y, s.w, 22, '#E2B07A', 8);
          ctx.strokeStyle = 'rgba(43,26,61,0.2)'; ctx.lineWidth = 2; ctx.beginPath();
          for (let gx = s.x + 40; gx < s.x + s.w - 40; gx += 90) { ctx.moveTo(gx, s.y + 8); ctx.lineTo(gx + 34, s.y + 8); }
          ctx.stroke();
        }
        // предметы
        for (const it of items) drawItem(ctx, it);
        // ледяные «катки» под скользящими
        for (const p of G.players) {
          const b = p.body;
          if (!b || !(p.data.slip > 0)) continue;
          ctx.globalAlpha = Math.min(1, p.data.slip * 2);
          D.rr(ctx, b.x - 62, b.y + b.r - 5, 124, 14, 7); ctx.fillStyle = '#CDEFFF'; ctx.fill();
          ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
          ctx.globalAlpha = 1;
        }
        // желе
        const list = G.players.filter((p) => p.jelly);
        for (const p of list) G.drawJelly(ctx, p, { emote: p.data.emoteT > 0 ? p.data.emote : null });
        // оглушённые: краснеют и пыхтят
        const tm = G.time;
        for (const p of list) {
          const b = p.body;
          if (!b || !(p.stun > 0)) continue;
          ctx.save();
          ctx.globalAlpha = 0.3 + 0.12 * Math.sin(tm * 30);
          ctx.beginPath(); ctx.arc(b.x, b.y + 2, b.r * 0.82, 0, Math.PI * 2); ctx.fillStyle = '#D7263D'; ctx.fill();
          ctx.globalAlpha = 1;
          for (let i = 0; i < 3; i++) {
            const ph = (tm * 2.2 + i / 3) % 1, side = i % 2 ? 1 : -1;
            const px = b.x + side * (b.r * 0.9 + ph * 22), py = b.y - b.r * 0.3 - ph * 60;
            ctx.globalAlpha = 1 - ph;
            ctx.beginPath(); ctx.arc(px, py, 7 + ph * 10, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
            ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
          }
          ctx.restore();
        }
      },
    };

    /* ---------- рисование предметов ---------- */
    function outline(ctx, w) { ctx.lineWidth = w || 3; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); }
    function sparkle(ctx, x, y, s, rot, fill) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, -s); ctx.lineTo(s * 0.28, -s * 0.28); ctx.lineTo(s, 0); ctx.lineTo(s * 0.28, s * 0.28);
      ctx.lineTo(0, s); ctx.lineTo(-s * 0.28, s * 0.28); ctx.lineTo(-s, 0); ctx.lineTo(-s * 0.28, -s * 0.28); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill(); outline(ctx, 2); ctx.restore();
    }

    // сам предмет не меняется — берём из картинки, живыми остаются поворот, кольца и искры
    function itemBody(ctx, kind, r) {
      const ok = sprK && (kind !== 'blue' || JELLY.fontReady('15px "Dela Gothic One"', '2'));
      const spr = ok ? JELLY.sprite('berry|' + kind, -r * 1.6, -r * 1.7, r * 3.2, r * 3.4, sprK, (c) => paintItem(c, kind, r)) : null;
      if (spr) JELLY.stamp(ctx, spr); else paintItem(ctx, kind, r);
    }
    function paintItem(ctx, kind, r) {
      if (kind === 'pepper') {
        // стебель
        ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.8); ctx.lineTo(-r * 0.85, -r * 1.35);
        ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.stroke();
        ctx.strokeStyle = '#4FBF3F'; ctx.lineWidth = 5; ctx.stroke();
        // стручок
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, -r * 0.9);
        ctx.bezierCurveTo(r * 0.8, -r * 1.05, r * 0.95, r * 0.45, -r * 0.15, r * 1.35);
        ctx.bezierCurveTo(-r * 0.6, r * 0.5, -r * 0.95, -r * 0.5, -r * 0.5, -r * 0.9);
        ctx.closePath(); ctx.fillStyle = '#C1121F'; ctx.fill(); outline(ctx, 3);
        ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.2, r * 0.12, r * 0.4, 0.25, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill();
      } else if (kind === 'ice') {
        D.rr(ctx, -r, -r, r * 2, r * 2, 8); ctx.fillStyle = '#CDEFFF'; ctx.fill(); outline(ctx, 3);
        D.rr(ctx, -r * 0.55, -r * 0.55, r * 1.1, r * 1.1, 5); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r * 0.75, -r * 0.2); ctx.lineTo(-r * 0.2, -r * 0.75);
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.stroke();
      } else if (kind === 'straw') {
        ctx.beginPath();
        ctx.moveTo(0, r * 1.05);
        ctx.bezierCurveTo(r * 1.3, r * 0.45, r * 1.15, -r * 0.9, 0, -r * 0.75);
        ctx.bezierCurveTo(-r * 1.15, -r * 0.9, -r * 1.3, r * 0.45, 0, r * 1.05);
        ctx.closePath(); ctx.fillStyle = '#FF3B5C'; ctx.fill(); outline(ctx, 3);
        ctx.fillStyle = '#FFE9A8';
        for (const sp of [[-0.4, -0.15], [0.4, -0.15], [0, 0.2], [-0.35, 0.55], [0.35, 0.55]]) {
          ctx.beginPath(); ctx.ellipse(sp[0] * r, sp[1] * r, 2.2, 3.2, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.75); ctx.lineTo(-r * 0.6, -r * 1.15); ctx.lineTo(-r * 0.2, -r * 0.6); ctx.lineTo(0, -r * 1.3);
        ctx.lineTo(r * 0.2, -r * 0.6); ctx.lineTo(r * 0.6, -r * 1.15); ctx.closePath();
        ctx.fillStyle = '#4FBF3F'; ctx.fill(); outline(ctx, 2.5);
        ctx.beginPath(); ctx.ellipse(-r * 0.5, -r * 0.1, r * 0.12, r * 0.28, 0.3, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
      } else if (kind === 'blue') {
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = '#4D6BFE'; ctx.fill(); outline(ctx, 3);
        ctx.beginPath(); ctx.arc(0, -r * 0.42, r * 0.3, 0, Math.PI * 2); ctx.fillStyle = '#2F45C9'; ctx.fill(); outline(ctx, 2);
        ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.1, r * 0.16, r * 0.3, 0.4, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
        D.text(ctx, '2', r * 0.25, r * 0.35, { size: 15, color: '#FFFFFF', outline: 4 });
      } else {
        ctx.lineCap = 'round';
        for (const sx of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(sx * r * 0.45, r * 0.15); ctx.quadraticCurveTo(sx * r * 0.4, -r * 0.7, 0, -r * 1.1);
          ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = '#4FBF3F'; ctx.lineWidth = 3.5; ctx.stroke();
        }
        ctx.beginPath(); ctx.ellipse(r * 0.35, -r * 1.1, r * 0.5, r * 0.22, 0.5, 0, Math.PI * 2); ctx.fillStyle = '#4FBF3F'; ctx.fill(); outline(ctx, 2.5);
        for (const c of [[-0.5, 0.35], [0.5, 0.45]]) {
          ctx.beginPath(); ctx.arc(c[0] * r, c[1] * r, r * 0.64, 0, Math.PI * 2); ctx.fillStyle = '#FFC21A'; ctx.fill(); outline(ctx, 3);
          ctx.beginPath(); ctx.ellipse((c[0] - 0.25) * r, (c[1] - 0.2) * r, r * 0.1, r * 0.22, 0.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
        }
      }
    }

    function drawItem(ctx, it) {
      const t = it.t, r = it.r;
      const blink = it.state === 'sit' && it.life - it.sitT < 1 && Math.floor(it.sitT * 10) % 2 === 0;
      ctx.save();
      if (blink) ctx.globalAlpha = 0.35;
      const bob = it.state === 'sit' ? Math.sin(t * 6 + it.ph) * 1.5 : 0;
      ctx.translate(it.x, it.y + bob);
      // жёсткая тень
      ctx.fillStyle = 'rgba(43,26,61,0.2)';
      ctx.beginPath(); ctx.ellipse(5, r * 0.5 + 6, r * 0.8, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();

      if (it.kind === 'pepper') {
        // кольцо-предупреждение и «!»
        ctx.save();
        ctx.setLineDash([9, 9]); ctx.lineDashOffset = -t * 40;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2); ctx.strokeStyle = '#D7263D'; ctx.lineWidth = 3.5; ctx.stroke();
        ctx.restore();
        D.text(ctx, '!', 0, -r * 2.1 - Math.abs(Math.sin(t * 7)) * 5, { size: 30, color: '#D7263D', outline: 7, outlineColor: '#FFFFFF' });
        ctx.rotate(it.rot * 0.5 + 0.5 + Math.sin(t * 11) * 0.12);
        itemBody(ctx, 'pepper', r);
      } else if (it.kind === 'ice') {
        ctx.rotate(it.rot * 0.4 + 0.2);
        itemBody(ctx, 'ice', r);
      } else if (it.kind === 'straw') {
        ctx.rotate(it.rot * 0.4 + Math.sin(t * 3 + it.ph) * 0.12);
        itemBody(ctx, 'straw', r);
      } else if (it.kind === 'blue') {
        ctx.rotate(it.rot * 0.3);
        itemBody(ctx, 'blue', r);
      } else {
        // золотая вишня
        const pulse = 1 + Math.sin(t * 8) * 0.05;
        ctx.scale(pulse, pulse);
        ctx.rotate(Math.sin(t * 3) * 0.12);
        itemBody(ctx, 'gold', r);
        sparkle(ctx, -r * 1.2, -r * 0.5 + Math.sin(t * 5) * 3, 7 + Math.sin(t * 6) * 2, t, '#FFFFFF');
        sparkle(ctx, r * 1.25, -r * 0.1, 6 + Math.sin(t * 7 + 1) * 2, -t * 1.3, '#FFE9A8');
        sparkle(ctx, r * 0.1, -r * 1.55, 5 + Math.sin(t * 5 + 2) * 2, t * 0.8, '#FFFFFF');
      }
      ctx.restore();
    }
  },
});
