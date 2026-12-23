/* Мини-игра «Башня из желе»: у каждого своя колонка, сверху ездит слой желе — бросай, свисающее отрезается. */
ZH.registerGame({
  id: 'stack',
  name: 'Башня из желе',
  goal: 'Строй башню из желе: жми «Бросить», когда слой над башней. Что свесилось — отрежется. Чем выше, тем быстрее едет слой.',
  controls: 'Одна большая кнопка — бросить слой',
  pad: { layout: 'tap', a: 'Бросить' },
  time: 75,
  showScores: true,

  create(G) {
    const D = G.draw, INK = G.INK;
    const GROUND = 790, CARD_Y0 = 100, CARD_Y1 = 826;
    let n = 1, cw = 300, half = 144, W0 = 150, LH = 50, JR = 40, SGAP = 100;

    const shades = {};
    const lighter = (c) => shades[c] || (shades[c] = mix(c, '#FFFFFF', 0.2));
    let sprK = 0;                 // масштаб для картинок улёгшихся слоёв

    function mix(a, b, k) {
      if (typeof a !== 'string' || a.length !== 7) return a || '#FF4F79';
      const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
      const f = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
      return 'rgb(' + f(16) + ',' + f(8) + ',' + f(0) + ')';
    }

    function topOf(st) { const l = st.layers[st.layers.length - 1]; return l; }
    function towerTop(st) { return GROUND - st.layers.length * LH; }           // верх готовой башни
    function sliderTop(st) { return towerTop(st) - LH - SGAP; }                // верх ездящего слоя
    function rmax(st) { return Math.max(12, half - st.sw / 2 + 8); }
    function speedOf(st) { return (cw - 12) * Math.min(3.0, 0.85 + 0.075 * (st.layers.length - 1)); }
    function scr(st, x, y) { return [st.cx + x, y + st.cam]; }     // в координаты экрана (для частиц и всплывашек)

    function newTower(st) {
      st.layers = [{ x: 0, w: W0, fall: 0, vf: 0, sqT: 0, sqA: 0.9, landed: true }];
      st.streak = 0;
    }
    function say(st, p, text, t) { p.data.emote = text; p.data.emoteT = t || 1.1; }

    function mkDebris(st, x, top, w, h, vx, vr) {
      st.debris.push({ x, y: top + h / 2, w, h, vx, vy: G.rand(-120, 40), rot: 0, vr });
    }

    /* ---------- бросок ---------- */
    function drop(p) {
      const st = p.data.st;
      if (!st || !st.active || st.cd > 0) return;
      const top = topOf(st);
      const nx = st.sx, w = st.sw, dxs = nx - top.x;
      const l = Math.max(nx - w / 2, top.x - top.w / 2), r = Math.min(nx + w / 2, top.x + top.w / 2);
      const ov = r - l;
      const sTop = sliderTop(st), restTop = GROUND - (st.layers.length + 1) * LH;
      st.active = false;
      st.err = null; st.prevRel = null;

      if (ov <= 3) {
        // промах: слой падает целиком, ширина не меняется, но время потеряно
        mkDebris(st, nx, sTop, w, LH, st.sdir * G.rand(40, 90), st.sdir * G.rand(1, 3));
        st.cd = 1.15; st.streak = 0;
        say(st, p, 'Мимо!', 1.1);
        G.sfx('wobble', { vol: 0.5, pitch: 0.8 }); G.sfx('back', { vol: 0.4 });
        G.buzz(p, 120);
        const s = scr(st, nx, sTop + LH / 2);
        G.burst('stars', s[0], s[1], { n: 4, power: 0.4, color: '#D7263D', scale: 0.8 });
        return;
      }
      const perfect = Math.abs(dxs) <= Math.max(4, top.w * 0.035);
      let nxL, nw;
      if (perfect) {
        nxL = top.x; nw = Math.min(W0, top.w + (st.streak >= 1 ? 8 : 0)); st.streak++;
      } else {
        nxL = (l + r) / 2; nw = ov; st.streak = 0;
        // отрезанный кусок летит вниз
        const cutW = w - ov;
        if (cutW > 1) {
          const dir = dxs > 0 ? 1 : -1;
          const cxd = dir > 0 ? r + cutW / 2 : l - cutW / 2;
          mkDebris(st, cxd, sTop, cutW, LH, dir * G.rand(50, 120), dir * G.rand(1.5, 4));
          const s = scr(st, dir > 0 ? r : l, sTop + LH / 2);
          G.burst('drops', s[0], s[1], { n: 5 + Math.min(8, Math.round(cutW / 12)), power: 0.5, color: p.color, scale: 0.7, dir });
          G.sfx('splat', { vol: p.bot ? 0.14 : 0.3, pitch: 1.1 });
        }
      }

      if (nw < 20) {
        // слишком узко — башня рассыпается, начинаем заново с широкого слоя (этаж не засчитан)
        mkDebris(st, nxL, sTop, nw, LH, st.sdir * G.rand(30, 70), st.sdir * 2);
        st.layers.forEach((ly, i) => {
          mkDebris(st, ly.x, GROUND - (i + 1) * LH, ly.w, LH, G.rand(-220, 220), G.rand(-3, 3));
          const dd = st.debris[st.debris.length - 1]; dd.vy = -G.rand(100, 520);
        });
        const s = scr(st, 0, GROUND - st.layers.length * LH / 2);
        G.burst('drops', s[0], s[1], { n: 20, power: 0.9, color: p.color });
        G.popup('Башня рухнула!', s[0], Math.max(190, s[1] - 60), '#D7263D');
        G.sfx('crack', { vol: 0.7 }); G.sfx('splat', { vol: 0.6, pitch: 0.7 });
        G.shake(5); G.buzz(p, 280);
        say(st, p, 'Ой-ой!', 1.3);
        newTower(st);
        st.cd = 0.9; st.sway = 0; st.streak = 0;
        return;
      }

      st.layers.push({ x: nxL, w: nw, fall: restTop - sTop, vf: 120, sqT: 99, sqA: 0, landed: false, perfect, dx: dxs });
      G.addScore(p, 1);
      p.data.lastT = G.time;
      st.cd = 0.34;
      G.sfx('whoosh', { vol: p.bot ? 0.1 : 0.25, pitch: 1.4 });
      G.buzz(p, 20);
    }

    function landed(p, ly, i) {
      const st = p.data.st;
      ly.landed = true; ly.sqT = 0; ly.sqA = ly.perfect ? 0.55 : 0.9;
      const top = GROUND - (i + 1) * LH;
      const sL = scr(st, ly.x - ly.w / 2, top + LH), sR = scr(st, ly.x + ly.w / 2, top + LH);
      G.burst('dust', sL[0], sL[1], { n: 2, power: 0.35, dir: -1 });
      G.burst('dust', sR[0], sR[1], { n: 2, power: 0.35, dir: 1 });
      st.sway += 2 + Math.min(7, Math.abs(ly.dx || 0) * 0.08);
      if (p.jelly) p.jelly.squash(ly.perfect ? 0.8 : 0.45);
      if (ly.perfect) {
        const s = scr(st, ly.x, top + LH / 2);
        G.burst('stars', s[0], s[1], { n: 8, power: 0.7 });
        G.burst('ring', s[0], s[1] + LH / 2, { color: '#FFE9A8', radius: 80 });
        G.popup('Идеально!', s[0], s[1] - 30, '#1E9E8F');
        G.sfx('coin', { vol: p.bot ? 0.2 : 0.6 }); G.sfx('pop', { vol: p.bot ? 0.2 : 0.45, pitch: 1.3 + Math.min(st.streak, 6) * 0.07 });
        if (!p.bot) G.buzz(p, 60);
        say(st, p, st.streak >= 3 ? 'Мастер!' : 'Идеально!', 1.0);
      } else {
        G.sfx('bump', { vol: p.bot ? 0.1 : 0.3, pitch: 1.0 + Math.min(i, 14) * 0.03 });
      }
      if (i >= 8 && Math.random() < 0.5) G.sfx('wobble', { vol: 0.18, pitch: 1 + i * 0.01 });
    }

    /* ---------- шаг колонки ---------- */
    function tick(p, dt, live) {
      const st = p.data.st;
      if (!st) return;
      const top = topOf(st);
      // ездящий слой
      if (st.cd > 0) {
        st.cd -= dt;
        if (st.cd <= 0 && !st.active) {
          st.active = true; st.sw = top.w; st.popT = 0;
          const R = rmax(st);
          st.sx = (Math.random() < 0.5 ? -1 : 1) * R; st.sdir = st.sx > 0 ? -1 : 1;
          if (p.data.tempo == null) { p.data.tempo = G.rand(0.5, 1.45); p.data.acc = G.rand(0.55, 1.8); }   // у каждого бота свой темп и меткость
          st.botWait = G.rand(1.0, 1.8) * (1.7 - G.level) * p.data.tempo;     // боты «целятся» как люди, а не стреляют сразу
          st.err = null; st.prevRel = null;
        }
      }
      if (st.active) {
        st.popT += dt;
        st.speed = speedOf(st);
        const R = rmax(st);
        st.sx += st.sdir * st.speed * dt;
        if (st.sx > R) { st.sx = R; st.sdir = -1; } else if (st.sx < -R) { st.sx = -R; st.sdir = 1; }
      }
      // падающие слои
      st.layers.forEach((ly, i) => {
        if (ly.fall > 0) {
          ly.vf += 3400 * dt; ly.fall -= ly.vf * dt;
          if (ly.fall <= 0) { ly.fall = 0; if (live) landed(p, ly, i); else { ly.landed = true; } }
        }
        ly.sqT += dt;
      });
      st.sway *= Math.exp(-3.2 * dt);
      // обломки
      for (let i = st.debris.length - 1; i >= 0; i--) {
        const d = st.debris[i];
        d.vy += 2600 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
        if (d.y + d.h / 2 >= GROUND) {
          const s = scr(st, d.x, GROUND);
          if (live || true) G.burst('drops', s[0], s[1] - 4, { n: 4 + Math.min(6, Math.round(d.w / 18)), power: 0.4, color: p.color, scale: 0.7 });
          if (live && (!p.bot || Math.random() < 0.4)) G.sfx('splat', { vol: 0.2, pitch: 0.9 + Math.random() * 0.3 });
          st.debris.splice(i, 1);
        }
      }
      // камера
      const target = Math.max(0, st.layers.length * LH - 320);
      st.cam += (target - st.cam) * Math.min(1, dt * 3.5);
      // желе едет на слое (или стоит на башне)
      let jx, jy;
      if (st.active) { jx = st.sx; jy = sliderTop(st) - JR; }
      else { const ty = towerTop(st) - JR; jx = top.x; jy = ty; }
      if (st.jx == null) { st.jx = jx; st.jy = jy; }
      const k = st.active ? 1 : Math.min(1, dt * 16);
      st.jx += (jx - st.jx) * k; st.jy += (jy - st.jy) * k;
      G.place(p, st.cx + st.jx, st.jy, { r: JR, dt, facing: st.active ? st.sdir : 1 });
      if (p.data.emoteT > 0) p.data.emoteT -= dt;
    }

    return {
      start() {
        n = Math.max(1, G.players.length);
        cw = Math.min(300, 1560 / n);
        half = (cw - 12) / 2;
        W0 = (cw - 12) * 0.55;
        LH = G.clamp(cw * 0.21, 34, 50);
        JR = G.clamp((cw - 12) * 0.17, 26, 44);
        SGAP = LH * 2;
        if (G.fx) G.fx.floorY = GROUND;
        const x0 = G.VW / 2 - (n * cw) / 2;
        G.players.forEach((p, i) => {
          const st = { cx: x0 + i * cw + cw / 2, layers: [], debris: [], cam: 0, sx: 0, sdir: 1, sw: W0, active: false, cd: 0.5, sway: 0, popT: 0, speed: 100, streak: 0, jx: null, jy: null, err: null, prevRel: null, botWait: 0 };
          newTower(st);
          p.data.st = st; p.data.lastT = 1e9; p.data.emoteT = 0;
          G.place(p, st.cx, GROUND - LH - JR, { r: JR });
        });
        G.status('Жми «Бросить», когда слой над башней!');
        this._sT = 4;
      },

      idle(dt) { for (const p of G.players) tick(p, dt, false); },

      update(dt) {
        if (this._sT > 0) { this._sT -= dt; if (this._sT <= 0) G.status(''); }
        for (const p of G.players) {
          if (p.inp.aPressed) drop(p);
          tick(p, dt, true);
        }
      },

      timeUp() {
        const ps = G.players.slice().sort((a, b) => (b.score - a.score) || (a.data.lastT - b.data.lastT));
        const groups = [];
        for (const p of ps) {
          const last = groups[groups.length - 1];
          if (last && last[0].score === p.score && (p.score === 0 || last[0].data.lastT === p.data.lastT)) last.push(p); else groups.push([p]);
        }
        G.finish(groups);
        const w = ps[0];
        if (w && w.score > 0 && w.jelly && w.jelly.celebrate) {
          w.jelly.celebrate();
          const st = w.data.st;
          G.burst('confetti', st.cx, 300, { n: 40, power: 0.8 });
        }
      },

      bot(p, dt) {
        const st = p.data.st, L = G.level;
        p.inp.a = false; p.inp.b = false;
        if (!st || !st.active) { if (st) { st.err = null; st.prevRel = null; } return; }
        if (st.botWait > 0) { st.botWait -= dt; return; }
        const top = topOf(st);
        if (st.err == null) {
          const acc = p.data.acc || 1;
          st.err = (Math.random() * 2 - 1) * (0.03 + (1 - L) * 0.4) * st.sw * acc;
          if (Math.random() < (0.015 + (1 - L) * 0.1) * acc) st.err = (Math.random() < 0.5 ? -1 : 1) * G.rand(0.45, 0.75) * st.sw;   // зазевался
          const R = rmax(st);
          st.err = G.clamp(st.err, -R - top.x + 4, R - top.x - 4);   // цель должна быть достижима для слоя
        }
        const rel = (st.sx - top.x) - st.err;
        const tol = Math.max(1.5, st.speed * dt * 0.55);
        if (Math.abs(rel) <= tol || (st.prevRel != null && st.prevRel * rel < 0)) { p.inp.a = true; st.err = null; st.prevRel = null; }
        else st.prevRel = rel;
      },

      draw(ctx) {
        const tm = G.time;
        sprK = window.JELLY && JELLY.sprite ? JELLY.pixelScale(ctx) : 0;
        G.players.forEach((p) => {
          const st = p.data.st;
          if (!st) return;
          const col = p.color;
          const cardX = st.cx - cw / 2 + 6, cardW = cw - 12, cardH = CARD_Y1 - CARD_Y0;
          // жёсткая тень карточки
          ctx.fillStyle = 'rgba(43,26,61,0.9)'; D.rr(ctx, cardX + 8, CARD_Y0 + 8, cardW, cardH, 14); ctx.fill();
          ctx.save();
          D.rr(ctx, cardX, CARD_Y0, cardW, cardH, 14); ctx.clip();
          ctx.fillStyle = G.PAPER; ctx.fillRect(cardX, CARD_Y0, cardW, cardH);
          ctx.save();
          ctx.translate(0, st.cam);
          // линейки-этажи и отметки высоты
          ctx.strokeStyle = 'rgba(77,107,254,0.14)'; ctx.lineWidth = 2; ctx.beginPath();
          const kMin = Math.floor((-st.cam - 200) / LH), kMax = Math.ceil((GROUND + 100 - 0) / LH);
          for (let k = 1; k <= 60; k++) {
            const y = GROUND - k * LH;
            if (y + st.cam < CARD_Y0 - 4 || y + st.cam > CARD_Y1) continue;
            ctx.moveTo(cardX, y); ctx.lineTo(cardX + cardW, y);
          }
          ctx.stroke();
          void kMin; void kMax;
          for (let k = 5; k <= 60; k += 5) {
            const y = GROUND - k * LH;
            if (y + st.cam < CARD_Y0 + 10 || y + st.cam > CARD_Y1) continue;
            ctx.setLineDash([8, 8]); ctx.strokeStyle = 'rgba(215,38,61,0.45)'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(cardX, y); ctx.lineTo(cardX + cardW, y); ctx.stroke(); ctx.setLineDash([]);
            D.text(ctx, String(k), cardX + 22, y - 14, { size: 20, color: '#D7263D' });
          }
          // стол и тарелка
          ctx.fillStyle = G.WOOD; ctx.fillRect(cardX - 4, GROUND, cardW + 8, 600);
          ctx.fillStyle = '#8A5A33'; ctx.fillRect(cardX - 4, GROUND + 30, cardW + 8, 600);
          ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cardX - 4, GROUND); ctx.lineTo(cardX + cardW + 4, GROUND); ctx.moveTo(cardX - 4, GROUND + 30); ctx.lineTo(cardX + cardW + 4, GROUND + 30); ctx.stroke();
          ctx.fillStyle = 'rgba(43,26,61,0.25)'; ctx.beginPath(); ctx.ellipse(st.cx + 8, GROUND + 14, half * 0.96, 15, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(st.cx, GROUND + 6, half * 0.96, 15, 0, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
          ctx.beginPath(); ctx.ellipse(st.cx, GROUND + 5, half * 0.8, 8, 0, 0, Math.PI * 2); ctx.strokeStyle = '#4D6BFE'; ctx.lineWidth = 2; ctx.stroke();

          // башня
          const cnt = st.layers.length;
          st.layers.forEach((ly, i) => {
            const top = GROUND - (i + 1) * LH - ly.fall;
            if (top + st.cam > CARD_Y1) return;          // уехал под нижний край карточки
            const sq = ly.sqA * Math.exp(-6 * ly.sqT) * Math.cos(ly.sqT * 24);
            const ox = st.sway * Math.sin(tm * 13 + i * 0.5) * Math.min(1, i / Math.max(3, cnt - 1));
            const s = i === cnt - 1 || i === cnt - 2 ? sq : sq * 0.3;
            const x = st.cx + ly.x, w = ly.w, alt = i & 1;
            // слой перестал дрожать — берём картинку: ширина и цвет у него больше не меняются
            const spr = sprK && Math.abs(s) < 0.004 ? JELLY.sprite('layer|' + col + '|' + alt + '|' + w.toFixed(1) + '|' + LH.toFixed(1), -w / 2 - 3, -3, w + 6, LH + 6, sprK, (c) => drawLayer(c, 0, 0, w, LH, col, alt, 0, 0)) : null;
            if (spr) ctx.drawImage(spr.c, x + ox + spr.x, top + spr.y, spr.w, spr.h);
            else drawLayer(ctx, x, top, w, LH, col, alt, s, ox);
          });

          // направляющие и ездящий слой
          if (st.active) {
            const sTop = sliderTop(st), sx = st.cx + st.sx;
            ctx.setLineDash([6, 8]); ctx.strokeStyle = 'rgba(43,26,61,0.35)'; ctx.lineWidth = 2;
            const yEnd = towerTop(st) - LH;
            ctx.beginPath();
            ctx.moveTo(sx - st.sw / 2, sTop + LH); ctx.lineTo(sx - st.sw / 2, yEnd);
            ctx.moveTo(sx + st.sw / 2, sTop + LH); ctx.lineTo(sx + st.sw / 2, yEnd);
            ctx.stroke(); ctx.setLineDash([]);
            const pop = G.ease(st.popT / 0.2);
            ctx.save(); ctx.translate(sx, sTop + LH); ctx.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop); ctx.translate(-sx, -(sTop + LH));
            drawLayer(ctx, sx, sTop, st.sw, LH, col, cnt & 1, 0, 0);
            ctx.restore();
          }

          // обломки
          for (const d of st.debris) {
            ctx.save(); ctx.translate(st.cx + d.x, d.y); ctx.rotate(d.rot);
            drawLayer(ctx, 0, -d.h / 2, d.w, d.h, col, 0, 0, 0);
            ctx.restore();
          }

          // желе
          G.drawJelly(ctx, p, { emote: p.data.emoteT > 0 ? p.data.emote : null });
          ctx.restore();
          ctx.restore();
          // рамка карточки и счётчик
          D.rr(ctx, cardX, CARD_Y0, cardW, cardH, 14); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
          D.text(ctx, String(p.score), cardX + 16, CARD_Y0 + 26, { size: 34, align: 'left', color: INK, outline: 6, outlineColor: '#FFFFFF' });
        });
      },
    };

    function drawLayer(ctx, x, top, w, h, color, alt, sq, ox) {
      const sx = 1 + 0.16 * sq, sy = 1 - 0.3 * sq;
      const ww = Math.max(2, w * sx), hh = h * sy;
      const y = top + (h - hh), left = x + ox - ww / 2;
      const rad = Math.min(12, hh * 0.35, ww / 2);
      D.rr(ctx, left, y, ww, hh, rad);
      ctx.fillStyle = alt ? lighter(color) : color; ctx.fill();
      // тёмная полоса снизу — та же форма нижнего края, но без clip (он дорогой, а слоёв десятки)
      const y0 = y + hh * 0.74, cy = y + hh - rad, a0 = y0 > cy ? Math.asin((y0 - cy) / rad) : 0;
      ctx.beginPath();
      if (y0 > cy) {
        ctx.arc(left + ww - rad, cy, rad, a0, Math.PI / 2);
        ctx.arc(left + rad, cy, rad, Math.PI / 2, Math.PI - a0);
      } else {
        ctx.moveTo(left + ww, y0); ctx.arc(left + ww - rad, cy, rad, 0, Math.PI / 2);
        ctx.arc(left + rad, cy, rad, Math.PI / 2, Math.PI); ctx.lineTo(left, y0);
      }
      ctx.closePath(); ctx.fillStyle = 'rgba(43,26,61,0.16)'; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      D.rr(ctx, left + ww * 0.1, y + hh * 0.16, Math.max(4, ww * 0.28), Math.max(3, hh * 0.13), 3); ctx.fill();
      D.rr(ctx, left, y, ww, hh, rad); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke();
    }
  },
});
