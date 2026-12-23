/* Мини-игра «Желейный забег»: жми левую и правую кнопки по очереди, добеги до кухонного полотенца.
   Дорожки — деревянные полки одна над другой. Лужи киселя тормозят, ложки подбрасывают. */
ZH.registerGame({
  id: 'race',
  name: 'Желейный забег',
  goal: 'Жми левую и правую кнопки по очереди и добеги до полотенца первым. Кисель тормозит, ложка подбрасывает!',
  controls: 'Две кнопки по очереди: левая, правая, левая, правая… Одна и та же кнопка подряд почти не двигает',
  pad: { layout: 'mash', a: 'Правая', b: 'Левая' },
  time: 40,
  showScores: false,

  create(G) {
    const X0 = 170;          // старт (центр желе), мир 1600×900
    const TRACK = 1230;      // длина пути в пикселях до полотенца
    const IMP = 13;          // прибавка скорости за правильное нажатие
    const SAME = 2.2;        // за то же самое нажатие подряд
    const FRICTION = 1.2;
    const VMAX = 200;
    const AIRT = 0.9;        // полёт после ложки

    let n = 1, laneH = 100, top0 = 160, r = 40;
    let obstacles = [];
    let order = [];
    let endAt = 0;           // когда закрыть раунд после финиша
    let cutAt = 0;           // не дольше N секунд после первого финиша
    let hintT = 0;

    const floorY = (i) => top0 + i * laneH + laneH - 20;

    function layout() {
      n = Math.max(1, G.players.length);
      const avail = 664;
      laneH = Math.min(124, avail / n);
      top0 = 158 + (avail - laneH * n) / 2;
      r = Math.max(24, Math.min(44, Math.floor(laneH * 0.36)));
    }

    function makeObstacles() {
      obstacles = [];
      let x = 200 + G.rand(0, 60);
      let k = 0;
      while (x < TRACK - 170) {
        const spoon = Math.random() < 0.42;
        if (spoon) {
          obstacles.push({ k: 'spoon', x, w: 90 });
          // иногда прямо за ложкой — лужа, чтобы перелететь
          if (Math.random() < 0.55) { obstacles.push({ k: 'kisel', x: x + G.rand(120, 175), w: G.rand(80, 110) }); x += 330; }
          else x += G.rand(210, 300);
        } else {
          obstacles.push({ k: 'kisel', x, w: G.rand(90, 140) });
          x += G.rand(220, 320);
        }
        if (++k > 12) break;
      }
    }

    function progress(p) { return p.data.x; }

    function buildOrder() {
      const done = order.slice();
      const rest = G.players.filter((p) => p.data.fin == null).sort((a, b) => progress(b) - progress(a));
      return done.concat(rest);
    }

    function placeP(p, dt) {
      const d = p.data;
      const hop = d.air > 0 ? Math.sin(Math.PI * (1 - d.air / AIRT)) * 110 : 0;
      const bump = d.fin == null && d.v > 20 ? Math.abs(Math.sin(G.time * 17 + d.lane)) * Math.min(6, d.v / 30) : 0;
      G.place(p, X0 + d.x, floorY(d.lane) - r - hop - bump, { r, grounded: d.air <= 0, facing: 1, dt });
    }

    function tap(p, which) {
      const d = p.data;
      if (d.fin != null) return;
      let imp;
      if (d.last && d.last === which) {
        imp = SAME; d.streak = 0; d.same++;
        if (d.same === 3 && !p.bot && G.time - d.hintAt > 3) {
          d.hintAt = G.time;
          G.popup('По очереди!', X0 + d.x, floorY(d.lane) - r * 2.6, '#D7263D');
          G.buzz(p, 60);
        }
      } else {
        d.same = 0;
        d.streak = Math.min(d.streak + 1, 12);
        imp = IMP * (1 + d.streak * 0.03);
      }
      if (d.slow > 0) imp *= 0.6;
      d.v = Math.min(VMAX, d.v + imp);
      d.last = which;
      if (!p.bot && d.same === 0) G.sfx('blip', { vol: 0.1, pitch: which === 'A' ? 1.3 : 0.95 });
      if (d.streak === 10 && !p.bot) { d.streak = 11; G.popup('Разогнался!', X0 + d.x, floorY(d.lane) - r * 2.6, '#1E9E8F'); }
    }

    function runStep(p, dt) {
      const d = p.data;
      const y = floorY(d.lane);
      // нажатия за кадр
      let na = p.inp.aTaps - d.seenA, nb = p.inp.bTaps - d.seenB;
      d.seenA = p.inp.aTaps; d.seenB = p.inp.bTaps;
      let nextFirst = d.last === 'A' ? 'B' : 'A';
      while (na > 0 || nb > 0) {
        if (nextFirst === 'A' && na > 0) { tap(p, 'A'); na--; nextFirst = 'B'; }
        else if (nextFirst === 'B' && nb > 0) { tap(p, 'B'); nb--; nextFirst = 'A'; }
        else if (na > 0) { tap(p, 'A'); na--; }
        else { tap(p, 'B'); nb--; }
      }
      // трение: в киселе вязко, в воздухе почти нет
      const fr = d.fin != null ? 2.6 : d.air > 0 ? 0.35 : FRICTION;
      d.v *= Math.exp(-fr * dt);
      if (d.slow > 0 && d.air <= 0 && d.v > 55) d.v += (55 - d.v) * Math.min(1, dt * 7);   // в киселе вязнут
      if (d.v < 0.5) d.v = 0;
      d.x += d.v * dt;
      if (d.fin != null) d.x = Math.min(d.x, TRACK + 115);

      // полёт
      if (d.air > 0) {
        d.air -= dt;
        if (d.air <= 0) {
          d.air = 0;
          if (p.jelly) p.jelly.squash(0.8);
          G.burst('dust', X0 + d.x, y, { n: 8, power: 0.8, dir: 0 });
          G.sfx('bump', { vol: 0.35, pitch: 1.1 });
        }
      }
      d.slow = Math.max(0, d.slow - dt);

      if (d.fin == null) {
        for (let j = 0; j < obstacles.length; j++) {
          const o = obstacles[j];
          if (o.k === 'kisel') {
            if (d.air <= 0 && d.x >= o.x && d.x <= o.x + o.w) {
              if (d.slow <= 0) {
                G.burst('drops', X0 + d.x, y - 6, { color: '#FF6F91', n: 9, power: 0.7 });
                G.sfx('splat', { vol: 0.4, pitch: 1.1 });
                G.buzz(p, 50);
                if (p.jelly) p.jelly.squash(0.6);
              }
              d.slow = 0.12;
            }
          } else if (!d.hit[j] && d.air <= 0 && d.x >= o.x && d.x <= o.x + 55) {
            d.hit[j] = G.time;
            d.air = AIRT;
            d.v = Math.max(d.v, 150) + 25;
            if (d.v > VMAX) d.v = VMAX;
            G.sfx('boing', { vol: 0.6, pitch: 1.05 });
            G.burst('stars', X0 + d.x, y - 14, { n: 4, power: 0.7 });
            G.buzz(p, 80);
            if (p.jelly) p.jelly.squash(0.5);
          }
        }
        // пыль из-под ног на бегу
        d.dust -= dt;
        if (d.v > 70 && d.air <= 0 && d.slow <= 0 && d.dust <= 0) {
          d.dust = 0.22;
          G.burst('dust', X0 + d.x - r * 0.6, y, { n: 2, power: 0.4, dir: -1, scale: r / 48 });
        }
        // финиш
        if (d.x >= TRACK) {
          d.fin = G.time; d.x = Math.max(d.x, TRACK);
          d.v = Math.max(d.v, 120);
          order.push(p);
          const pl = order.length;
          G.burst('confetti', X0 + TRACK, y - 50, { n: 24, power: 1 });
          G.burst('ring', X0 + TRACK, y, { color: '#FFFFFF', radius: 80 });
          G.sfx(pl === 1 ? 'fanfare' : 'ding', { vol: 0.55, pitch: pl === 1 ? 1.2 : 1 });
          G.sfx('cloth', { vol: 0.5 });
          G.buzz(p, 220);
          if (p.jelly) p.jelly.celebrate();
          if (pl === 1) { G.shake(5); cutAt = G.time + 14; G.status('Финиш! Добегайте до полотенца'); }
          if (pl === n && !endAt) endAt = G.time + 1.6;
        }
      }
    }

    function drawLanes(ctx) {
      const D = G.draw;
      for (let i = 0; i < n; i++) {
        const y = top0 + i * laneH, h = laneH - 8, fy = floorY(i);
        D.slab(ctx, 40, y, 1520, h, i % 2 ? '#E2B07A' : '#D9A06A', 10);
        // доски и годовые линии
        ctx.strokeStyle = 'rgba(43,26,61,0.12)'; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 60 + ((i * 83) % 190); x < 1540; x += 190) { ctx.moveTo(x, y + 6); ctx.lineTo(x + 30, y + h - 6); }
        ctx.stroke();
        // пол дорожки
        ctx.fillStyle = '#8A5A33'; ctx.fillRect(43, fy, 1514, y + h - fy - 3);
        ctx.strokeStyle = G.INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(43, fy); ctx.lineTo(1557, fy); ctx.stroke();
        // старт: шахматная лента
        const sq = Math.max(8, Math.floor((fy - y - 10) / 6));
        for (let k = 0; k * sq < fy - y - 8; k++) {
          ctx.fillStyle = k % 2 ? G.INK : '#FFFFFF';
          ctx.fillRect(X0 - 46, y + 6 + k * sq, 14, Math.min(sq, fy - y - 8 - k * sq));
        }
        ctx.strokeStyle = G.INK; ctx.lineWidth = 2; ctx.strokeRect(X0 - 46, y + 6, 14, fy - y - 8);
      }
    }

    function drawSpoon(ctx) {
      ctx.lineWidth = 3; ctx.strokeStyle = G.INK;
      G.draw.rr(ctx, -62, -5, 124, 10, 5); ctx.fillStyle = '#C98B55'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-62, -2, 30, 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#E8EAF2'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-66, -4, 15, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF'; ctx.fill();
    }

    return {
      start() {
        layout();
        makeObstacles();
        order = []; endAt = 0; cutAt = 0; hintT = 0;
        G.players.forEach((p, i) => {
          p.data = {
            lane: i, x: 0, v: 0, last: null, streak: 0, same: 0, air: 0, slow: 0, fin: null, dust: 0, hintAt: -9,
            hit: {}, seenA: p.inp.aTaps, seenB: p.inp.bTaps,
            skill: 0.86 + Math.random() * 0.26, bt: 1 + Math.random() * 0.4, stall: 0,
          };
          placeP(p, 1 / 60);
        });
        G.status('Жми левую и правую по очереди!');
      },

      // заставка и итоги: желе стоят на старте, счётчики нажатий синхронизируем
      idle(dt) {
        for (const p of G.players) {
          const d = p.data;
          if (d.seenA == null) continue;
          d.seenA = p.inp.aTaps; d.seenB = p.inp.bTaps;
          if (d.fin != null && G.time > 0) { d.v *= Math.exp(-3 * dt); d.x += d.v * dt; d.x = Math.min(d.x, TRACK + 115); }
          placeP(p, dt);
        }
      },

      update(dt) {
        hintT += dt;
        if (hintT > 6 && hintT < 10 && order.length === 0) G.status('Жми по очереди — так быстрее всего!');
        else if (hintT >= 10 && G.statusText === 'Жми по очереди — так быстрее всего!') G.status('');   // не висит до финиша
        for (const p of G.players) {
          runStep(p, dt);
          placeP(p, dt);
        }
        if (endAt && G.time >= endAt) { endAt = 0; cutAt = 0; G.finish(buildOrder()); return; }
        if (cutAt && G.time >= cutAt) { cutAt = 0; G.finish(buildOrder()); }
      },

      timeUp() { G.finish(buildOrder()); },

      // бот: частота нажатий от G.level, иногда повторяет кнопку или спотыкается
      bot(p, dt) {
        const d = p.data;
        if (d.fin != null) { p.inp.a = p.inp.b = false; return; }
        d.bt -= dt;
        if (p.inp.a || p.inp.b) { p.inp.a = p.inp.b = false; return; }   // отпускаем, чтобы следующее нажатие было новым
        if (d.stall > 0) { d.stall -= dt; return; }
        if (d.bt > 0) return;
        const rate = (3.2 + 4.4 * G.level) * d.skill;
        d.bt = (1 / rate) * (0.78 + Math.random() * 0.44);
        if (Math.random() < 0.008 + (1 - G.level) * 0.02) { d.stall = 0.3 + Math.random() * 0.5; return; }
        let next = d.last === 'A' ? 'B' : 'A';
        if (Math.random() < 0.03 + (1 - G.level) * 0.14) next = d.last || 'A';   // сбился
        if (next === 'A') p.inp.a = true; else p.inp.b = true;
      },

      draw(ctx) {
        const D = G.draw;
        const t = G.time;
        // полки, старт и пол дорожек не меняются — одна картинка на весь раунд
        const k = window.JELLY && JELLY.sprite ? JELLY.pixelScale(ctx) : 0;
        const lanes = k ? JELLY.sprite('race-lanes|' + n + '|' + laneH + '|' + top0, 34, top0 - 6, 1540, laneH * n + 16, Math.min(k, 2), drawLanes) : null;
        if (lanes) JELLY.stamp(ctx, lanes); else drawLanes(ctx);
        const spoon = k ? JELLY.sprite('race-spoon', -96, -18, 164, 36, k, drawSpoon) : null;
        // препятствия
        for (let i = 0; i < n; i++) {
          const fy = floorY(i);
          const pl = G.players[i];
          for (let j = 0; j < obstacles.length; j++) {
            const o = obstacles[j];
            const ox = X0 + o.x;
            if (o.k === 'kisel') {
              const wob = Math.sin(t * 4 + j + i) * 2;
              ctx.beginPath();
              ctx.moveTo(ox, fy);
              ctx.bezierCurveTo(ox + o.w * 0.1, fy - 11 - wob, ox + o.w * 0.3, fy - 14, ox + o.w * 0.5, fy - 12 + wob);
              ctx.bezierCurveTo(ox + o.w * 0.7, fy - 14, ox + o.w * 0.9, fy - 10 + wob, ox + o.w, fy);
              ctx.closePath();
              ctx.fillStyle = '#FF6F91'; ctx.fill();
              ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
              ctx.fillStyle = 'rgba(255,255,255,0.7)';
              ctx.fillRect(ox + o.w * 0.22, fy - 8, o.w * 0.2, 3);
            } else {
              const hitT = pl && pl.data.hit ? G.time - (pl.data.hit[j] || -9) : 9;
              const press = hitT < 0.5 ? Math.sin(Math.min(1, hitT / 0.5) * Math.PI) : 0;
              ctx.save();
              ctx.translate(ox, fy);
              // подпорка
              ctx.fillStyle = '#8A5A33';
              ctx.beginPath(); ctx.moveTo(48, 0); ctx.lineTo(62, -18); ctx.lineTo(76, 0); ctx.closePath(); ctx.fill();
              ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
              // ручка + ложка
              ctx.translate(62, -18);
              ctx.rotate(0.2 - press * 0.45);
              if (spoon) JELLY.stamp(ctx, spoon); else drawSpoon(ctx);
              ctx.restore();
            }
          }
          // полотенце на финише
          const y = top0 + i * laneH, h = laneH - 8, fx = X0 + TRACK;
          const fin = pl && pl.data.fin;
          const top = y + 6, bot = fy;
          if (fin == null) {
            ctx.save();
            for (let k = 0; k * 14 < bot - top; k++) {
              const yy = top + k * 14;
              const sw = Math.sin(t * 3 + k * 0.5 + i) * 2;
              ctx.fillStyle = k % 2 ? '#FFFFFF' : '#D7263D';
              ctx.fillRect(fx - 14 + sw, yy, 28, Math.min(14, bot - yy));
            }
            ctx.restore();
            ctx.strokeStyle = G.INK; ctx.lineWidth = 3; ctx.strokeRect(fx - 14, top, 28, bot - top);
          } else {
            const tt = Math.min(2, G.time - fin);
            const sw = Math.sin(tt * 9) * Math.exp(-tt * 1.6);
            for (let half = 0; half < 2; half++) {
              ctx.save();
              ctx.translate(fx, half ? bot : top);
              ctx.rotate((half ? 1 : -1) * (0.5 + 0.4 * sw) * Math.min(1, tt * 6));
              const len = (bot - top) / 2;
              for (let k = 0; k * 14 < len; k++) {
                ctx.fillStyle = (k + half) % 2 ? '#FFFFFF' : '#D7263D';
                const yy = half ? -k * 14 - 14 : k * 14;
                ctx.fillRect(-14, yy, 28, 14);
              }
              ctx.strokeStyle = G.INK; ctx.lineWidth = 3;
              ctx.strokeRect(-14, half ? -len : 0, 28, len);
              ctx.restore();
            }
            // номер места
            const place = order.indexOf(pl) + 1;
            const cx = 1505, cy = y + h / 2 - 2, rr = Math.min(24, h * 0.34);
            ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2);
            ctx.fillStyle = place === 1 ? '#FFE14D' : place === 2 ? '#E8EAF2' : place === 3 ? '#E2A15C' : '#FFFFFF';
            ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
            D.text(ctx, String(place), cx, cy + 1, { size: Math.floor(rr * 1.15) });
          }
        }
        // желе: сверху вниз
        const ps = G.players.slice().sort((a, b) => a.data.lane - b.data.lane);
        // на тесных дорожках бирка над головой залезает на соседа сверху — подписываем имя сбоку, у спины
        const side = n >= 6;
        for (const p of ps) {
          const d = p.data;
          let emote = null;
          if (d.slow > 0 && d.air <= 0 && d.fin == null) emote = 'Вязко!';
          else if (d.air > AIRT * 0.5) emote = 'Уи-и!';
          G.drawJelly(ctx, p, side ? { name: false, emote } : { emote });
          if (side && p.jelly) {
            const jx = p.jelly.x, jy = p.jelly.y;
            ctx.font = '18px Pangolin, cursive';
            const behind = jx - r - 10 - ctx.measureText(p.name).width > 46;   // на старте сзади места нет — пишем впереди
            G.draw.text(ctx, p.name, behind ? jx - r - 10 : jx + r + 10, jy + r * 0.2, { size: 18, font: 'hand', align: behind ? 'right' : 'left', color: '#FFF8E7', outline: 5 });
          }
        }
      },
    };
  },
});
