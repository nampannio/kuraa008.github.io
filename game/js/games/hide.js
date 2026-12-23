/* Мини-игра «Кто тут желейка?» (id 'hide'): прятки на виду, вид сверху.
   По столу бродит толпа одинаковых желеек, среди них — игроки. Сначала найди себя (стик + вибрация),
   потом тихо делай дела у сахарницы, чайника и вазочки и шлёпай тех, кто выдал себя.
   Двойники и игроки двигаются одним и тем же кодом: одна скорость, один разгон. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2;
  var INK = '#2B1A3D';
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function any(a) { return a[(Math.random() * a.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var PLAY = 80, SHOW = 4;                // игра, потом «а вот и они»
  var SPEED = 112, ACCEL = 800;
  var TASK_T = 2.8;
  var HIT_PTS = 3, VICTIM_PTS = 2, MISS_PTS = 2, TASK_PTS = 2, SET_PTS = 2;

  ZH.registerGame({
    id: 'hide',
    name: 'Кто тут желейка?',
    goal: 'Найди себя в толпе близнецов! Тихо постой у сахарницы, чайника и вазочки и шлёпни того, кто тоже живой игрок.',
    controls: 'Стик — идти (себя узнаешь по вибрации у вещей). «А» — шлёпнуть соседа, двойника шлёпать нельзя! «Б» — держи и веди себя как все.',
    pad: { layout: 'move', a: 'Шлёп', b: 'Как все' },
    time: PLAY + SHOW,

    create: function (G) {
      var D = G.draw;
      var n = G.players.length;
      var Z = 1 + ((G.roomy || 1) - 1) * 0.5;
      var W = 1600 * Z, H = 900 * Z, R = 38;
      var X0 = 56 * Z, X1 = 1544 * Z, Y0 = 138 * Z, Y1 = 806 * Z;
      var total = Math.round(clamp(20 + n, 23, 30));

      var STATIONS = [
        { id: 0, name: 'Сахарница', x: 250 * Z, y: 270 * Z, ding: 0 },
        { id: 1, name: 'Чайник', x: 1350 * Z, y: 270 * Z, ding: 0 },
        { id: 2, name: 'Вазочка', x: 800 * Z, y: 665 * Z, ding: 0 },
      ];
      var RING = 135, OBJ_R = 50;
      var OBST = STATIONS.map(function (s) { return { x: s.x, y: s.y, r: OBJ_R, kind: s.id }; });
      [[470, 505, 34, 'salt'], [1135, 500, 40, 'cup'], [800, 330, 44, 'lemon'], [215, 690, 46, 'donut'], [1390, 680, 34, 'pepper']]
        .forEach(function (o) { OBST.push({ x: o[0] * Z, y: o[1] * Z, r: o[2], kind: o[3] }); });

      var crowdLook = window.WARDROBE ? WARDROBE.defaultLook() : {};
      crowdLook.flavor = 'mango'; crowdLook.hat = 'none'; crowdLook.acc = 'none'; crowdLook.filling = 'none'; crowdLook.shape = 'dome';

      var mem = [];          // все желейки на столе
      var seq = 0;
      var fliers = [];       // разоблачённые улетают
      var swipes = [];       // взмахи ложкой
      var stage = 0;         // 0 — игра, 1 — показ «кто был кто», 2 — конец
      var sayT = 0, mul = 1, leaveT = 0, order = null, showT = 0;
      var minDoubles = Math.max(10, total - n - 9);
      var bg = null, bgK = 0, spr = null, sprK = 0, items = {}, sorted = [];

      function say(s, t) { G.status(s); sayT = t || 2; }

      function freeSpot(far) {
        for (var i = 0; i < 40; i++) {
          var x = rnd(X0 + 60, X1 - 60), y = rnd(Y0 + 50, Y1 - 40), ok = true;
          for (var j = 0; j < OBST.length; j++) if (Math.hypot(OBST[j].x - x, OBST[j].y - y) < OBST[j].r + R + 8) { ok = false; break; }
          if (ok && i < 25) for (var k = 0; k < mem.length; k++) if (Math.hypot(mem[k].x - x, mem[k].y - y) < R * (far || 2.3)) { ok = false; break; }
          if (ok) return { x: x, y: y };
        }
        return { x: (X0 + X1) / 2, y: (Y0 + Y1) / 2 };
      }
      function brainNew() { return { t: rnd(0, 1.2), mode: 'stand', a: 0, tx: 0, ty: 0, stay: 0, n: 0 }; }
      function addMember(x, y) {
        var m = { id: seq++, x: x, y: y, vx: 0, vy: 0, face: Math.random() < 0.5 ? -1 : 1, ph: rnd(0, TAU), owner: null, brain: brainNew(),
          flag: 0, stun: 0, sq: 0, leaving: false, gone: false, born: 0, swing: 0 };
        mem.push(m); return m;
      }

      /* ---------- как бродит двойник (тем же «мозгом» пользуются боты и кнопка «Как все») ---------- */
      var DIR = { x: 0, y: 0 };
      function snap(a) { return Math.random() < 0.45 ? Math.round(a / (Math.PI / 4)) * (Math.PI / 4) : a; }
      function pickAct(m, b, want) {
        var r = Math.random();
        if (want != null && r < 0.55) r = 0.7;
        if (r < 0.3) { b.mode = 'stand'; b.t = rnd(0.4, 2.6); }
        else if (r < 0.6) { b.mode = 'walk'; b.t = rnd(0.5, 2.6); b.a = snap(rnd(0, TAU)); }
        else if (r < 0.88) {
          var s = STATIONS[want != null ? want : (Math.random() * 3) | 0], a = rnd(0, TAU), d = rnd(OBJ_R + R + 2, RING - 8);
          b.mode = 'go'; b.tx = clamp(s.x + Math.cos(a) * d, X0 + R, X1 - R); b.ty = clamp(s.y + Math.sin(a) * d, Y0 + R, Y1 - R);
          b.stay = want != null ? rnd(TASK_T + 0.3, TASK_T + 1.6) : rnd(1.8, 4.6); b.t = 16;
        } else { b.mode = 'wiggle'; b.n = 2 + ((Math.random() * 3) | 0); b.t = 0.28; b.a = snap(rnd(0, TAU)); }
      }
      function think(m, b, dt, want) {
        b.t -= dt;
        if (b.t <= 0) {
          if (b.mode === 'wiggle' && b.n > 0) { b.n--; b.a += Math.PI * rnd(0.5, 1.5); b.t = rnd(0.18, 0.38); }
          else pickAct(m, b, want);
        }
        if (b.mode === 'stand') { DIR.x = 0; DIR.y = 0; return DIR; }
        if (b.mode === 'go') {
          var dx = b.tx - m.x, dy = b.ty - m.y, l = Math.hypot(dx, dy);
          if (l < 16) { b.mode = 'stand'; b.t = b.stay; DIR.x = 0; DIR.y = 0; return DIR; }
          var an = Math.atan2(dy, dx);
          // обходим вещи сбоку
          for (var i = 0; i < OBST.length; i++) {
            var o = OBST[i], ox = o.x - m.x, oy = o.y - m.y, od = Math.hypot(ox, oy);
            if (od < o.r + R + 34 && od < l && (ox * dx + oy * dy) / (od * l + 1) > 0.75) { an += (ox * dy - oy * dx) > 0 ? 0.95 : -0.95; break; }
          }
          DIR.x = Math.cos(an); DIR.y = Math.sin(an); return DIR;
        }
        if (b.mode === 'walk') b.a += rnd(-1.4, 1.4) * dt;
        var cx = Math.cos(b.a), cy = Math.sin(b.a);
        if ((m.x < X0 + 70 && cx < 0) || (m.x > X1 - 70 && cx > 0)) { b.a = Math.PI - b.a; cx = -cx; }
        if ((m.y < Y0 + 70 && cy < 0) || (m.y > Y1 - 60 && cy > 0)) { b.a = -b.a; cy = -cy; }
        DIR.x = cx; DIR.y = cy; return DIR;
      }

      function score(p, pts) {
        var was = p.score;
        p.score = Math.max(0, p.score + pts);
        if (p.score !== was) p.data.at = G.time;
        return p.score - was;
      }
      function popW(text, x, y, col) { G.popup(text, x / Z, y / Z, col); }

      /* ---------- шлепок ---------- */
      function slap(p, m) {
        var d = p.data;
        d.cd = 2.2;
        var best = null, bd = R * 2 + 40;
        for (var i = 0; i < mem.length; i++) {
          var q = mem[i];
          if (q === m || (q.owner && q.owner.data.safe > 0)) continue;
          var dist = Math.hypot(q.x - m.x, q.y - m.y);
          if (dist < bd) { bd = dist; best = q; }
        }
        m.sq = 0.5;
        if (!best) {
          d.cd = 0.8; swipes.push({ x: m.x, y: m.y, a: m.face > 0 ? 0 : Math.PI, t: 0 });
          m.swing = 1.2; G.sfx('whoosh', { vol: 0.25, pitch: 1.3 }); return;
        }
        var ang = Math.atan2(best.y - m.y, best.x - m.x);
        swipes.push({ x: m.x, y: m.y, a: ang, t: 0 });
        m.swing = 1.2; G.sfx('whoosh', { vol: 0.35 });
        best.sq = 1;
        if (best.owner) {
          d.hits++;
          var v = best.owner, gain = score(p, HIT_PTS * mul), lost = score(v, -VICTIM_PTS);
          popW('+' + gain, m.x, m.y - 70, '#1E9E8F');
          if (lost) popW(String(lost), best.x, best.y + 10, '#D7263D');
          unmask(v, best, ang);
          say(p.name + ' ' + any(['раскрывает', 'прихлопывает', 'узнаёт в лицо', 'вычисляет']) + ': ' + v.name + '!', 2.2);
        } else {
          d.miss++; d.cd = 3.6;
          var l2 = score(p, -MISS_PTS);
          m.flag = 2; m.stun = 1.8; m.vx = 0; m.vy = 0; d.prog = 0;
          popW(l2 ? String(l2) : 'мимо!', m.x, m.y - 96, '#D7263D');
          popW(any(['Я двойник!', 'За что?!', 'Ой!', 'Я мимо проходил!', 'Обидно!']), best.x, best.y - 60, INK);
          G.sfx('boing', { vol: 0.5, pitch: 0.7 }); G.buzz(p, 220);
          G.burst('dust', best.x / Z, best.y / Z, { n: 6, power: 0.6 });
        }
      }

      function unmask(v, m, ang) {
        var d = v.data;
        mem.splice(mem.indexOf(m), 1);
        d.m = null; d.dead = 2.5; d.prog = 0;
        fliers.push({ p: v, x: m.x, y: m.y, vx: Math.cos(ang) * 190, vy: Math.sin(ang) * 120 - 120, t: 0 });
        G.sfx('splat', { vol: 0.7 }); G.sfx('crack', { vol: 0.4 }); G.shake(7); G.buzz(v, 420);
        G.burst('drops', m.x / Z, m.y / Z, { n: 18, power: 0.9, color: v.color });
        G.burst('stars', m.x / Z, m.y / Z, { n: 8, power: 0.8 });
      }

      // новое тело: тихо «вселяемся» в двойника подальше от чужих, а с края выходит свежий двойник
      function respawn(p) {
        var best = null, bs = -1e9;
        for (var i = 0; i < mem.length; i++) {
          var m = mem[i];
          if (m.owner || m.leaving) continue;
          var near = 600;
          for (var j = 0; j < n; j++) { var q = G.players[j].data.m; if (q) near = Math.min(near, Math.hypot(q.x - m.x, q.y - m.y)); }
          var s = near + Math.random() * 220;
          if (s > bs) { bs = s; best = m; }
        }
        if (!best) { var sp = freeSpot(); best = addMember(sp.x, sp.y); }
        best.owner = p; best.flag = 0; best.stun = 0; p.data.m = best; p.data.safe = 2; p.data.cd = 1.5;
        if (G.left - SHOW > 20) {
          var left = Math.random() < 0.5, nm = addMember(left ? X0 + R : X1 - R, rnd(Y0 + 120, Y1 - 120));
          nm.brain.mode = 'walk'; nm.brain.a = left ? 0 : Math.PI; nm.brain.t = 1.5;
        }
        G.buzz(p, 120); p.data.buzzT = 0.35; p.data.buzzN = 2;
        popW('Ищи себя!', W / 2, H - 190 * Z, p.color);
      }

      /* ---------- дела у трёх мест ---------- */
      function tasks(p, m, dt) {
        var d = p.data, st = null, i;
        for (i = 0; i < 3; i++) if (Math.hypot(STATIONS[i].x - m.x, STATIONS[i].y - m.y) < RING) { st = STATIONS[i]; break; }
        if (st !== d.at3) { d.at3 = st; d.prog = 0; if (st) { G.buzz(p, 60); } }
        if (!st || d.done[st.id] || Math.hypot(m.vx, m.vy) > 18 || m.stun > 0) { d.prog = 0; return; }
        var was = d.prog;
        d.prog += dt;
        if (Math.floor(was / 0.9) !== Math.floor(d.prog / 0.9) && d.prog < TASK_T) G.buzz(p, 30);
        if (d.prog < TASK_T) return;
        d.prog = 0; d.done[st.id] = true; d.tasks++;
        var g = score(p, TASK_PTS * mul);
        st.ding = 1.4; st.who = p;
        G.sfx('ding', { vol: 0.5, pitch: 1 + st.id * 0.15 }); G.buzz(p, 180);
        popW('+' + g + ' дело!', st.x, st.y - 90, '#1E9E8F');
        if (d.done[0] && d.done[1] && d.done[2]) {
          var b = score(p, SET_PTS * mul);
          d.done = [false, false, false];
          say(p.name + ': все три дела! +' + b, 2.4); G.sfx('coin', { vol: 0.6 });
        }
        // боты замечают, кто стоял у места в этот момент
        for (i = 0; i < n; i++) {
          var o = G.players[i];
          if (o === p || !o.bot || !o.data.sus) continue;
          for (var k = 0; k < mem.length; k++) {
            var q = mem[k];
            if (Math.hypot(q.x - st.x, q.y - st.y) < RING && Math.hypot(q.vx, q.vy) < 18) o.data.sus[q.id] = (o.data.sus[q.id] || 0) + 0.3 * G.level;
          }
        }
      }

      function move(m, dx, dy, dt) {
        var tvx = dx * SPEED, tvy = dy * SPEED, ex = tvx - m.vx, ey = tvy - m.vy, el = Math.hypot(ex, ey), step = ACCEL * dt;
        if (el <= step) { m.vx = tvx; m.vy = tvy; } else { m.vx += ex / el * step; m.vy += ey / el * step; }
        m.x += m.vx * dt; m.y += m.vy * dt;
        if (m.vx > 18) m.face = 1; else if (m.vx < -18) m.face = -1;
        m.ph += Math.hypot(m.vx, m.vy) * dt * 0.085;
      }

      function collide() {
        var i, j, a, b, dx, dy, d, min = R * 1.75, push;
        for (i = 0; i < mem.length; i++) {
          a = mem[i];
          for (j = i + 1; j < mem.length; j++) {
            b = mem[j];
            dx = b.x - a.x; dy = b.y - a.y;
            if (dx > min || dx < -min || dy > min || dy < -min) continue;
            d = Math.hypot(dx, dy);
            if (d >= min) continue;
            if (d < 0.01) { dx = 1; dy = 0; d = 1; }
            push = (min - d) * 0.5 / d;
            a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
          }
          for (j = 0; j < OBST.length; j++) {
            var o = OBST[j], mn = o.r + R * 0.8;
            dx = a.x - o.x; dy = (a.y - o.y) * 1.15;
            d = Math.hypot(dx, dy);
            if (d < mn && d > 0.01) { a.x += dx / d * (mn - d); a.y += dy / d * (mn - d) / 1.15; }
          }
          a.x = clamp(a.x, X0 + R, X1 - R); a.y = clamp(a.y, Y0 + R * 0.8, Y1 - R * 0.8);
        }
      }

      // честная подсказка: проходишь мимо вещи или трёшься о край — телефон вздрагивает
      function hint(p, m, dt) {
        var d = p.data, near = -1, i;
        for (i = 0; i < OBST.length; i++) if (Math.hypot(OBST[i].x - m.x, OBST[i].y - m.y) < OBST[i].r + R + 20) { near = i; break; }
        if (near < 0 && (m.x < X0 + R + 10 || m.x > X1 - R - 10 || m.y < Y0 + R + 6 || m.y > Y1 - R - 6)) near = 100;
        d.hintT -= dt;
        if (near >= 0 && near !== d.near && d.hintT <= 0) { G.buzz(p, 45); d.hintT = 0.45; }
        d.near = near;
        if (d.buzzN > 0) { d.buzzT -= dt; if (d.buzzT <= 0) { d.buzzN--; d.buzzT = 0.3; G.buzz(p, 100); } }
      }

      function sim(dt, live) {
        var i, m, p, dir;
        for (i = mem.length - 1; i >= 0; i--) {
          m = mem[i];
          if (m.flag > 0) m.flag -= dt;
          if (m.swing > 0) m.swing -= dt;
          if (m.sq > 0) m.sq = Math.max(0, m.sq - dt * 3);
          if (m.born < 1) m.born += dt * 3;
          p = m.owner;
          var dx = 0, dy = 0;
          if (m.stun > 0) m.stun -= dt;
          else if (m.leaving) {
            var side = m.x < W / 2 ? -1 : 1;
            dx = side;
            if (m.x < X0 + R + 4 || m.x > X1 - R - 4) { G.burst('dust', m.x / Z, m.y / Z, { n: 6, power: 0.5 }); mem.splice(i, 1); continue; }
          } else if (p && live && !p.inp.b) {
            var ix = p.inp.x, iy = p.inp.y, l = Math.hypot(ix, iy);
            if (l > 0.3) { dx = ix / l; dy = iy / l; }
            m.brain.mode = 'stand'; m.brain.t = 0;
          } else {
            dir = think(m, m.brain, dt);
            dx = dir.x; dy = dir.y;
          }
          move(m, dx, dy, dt);
        }
        collide();
        for (i = 0; i < STATIONS.length; i++) if (STATIONS[i].ding > 0) STATIONS[i].ding -= dt;
        for (i = swipes.length - 1; i >= 0; i--) { swipes[i].t += dt; if (swipes[i].t > 0.3) swipes.splice(i, 1); }
        for (i = fliers.length - 1; i >= 0; i--) {
          var f = fliers[i];
          f.t += dt;
          if (f.t < 0.7) { f.x = clamp(f.x + f.vx * dt, X0 + R, X1 - R); f.y = clamp(f.y + f.vy * dt, Y0 + R, Y1 - R); f.vy += 340 * dt; }
          if (f.p.jelly) f.p.jelly.update(dt, { x: 0, y: 0, vx: 0, vy: 0, grounded: true, facing: 1 });
          if (f.t > 2.2) fliers.splice(i, 1);
        }
      }

      function reveal() {
        stage = 1; showT = 0; G.status('А вот и они!'); sayT = 99;
        G.sfx('whistle', { vol: 0.5 }); G.sfx('win', { vol: 0.6 });
        fliers.length = 0;
        for (var i = 0; i < n; i++) {
          var p = G.players[i];
          if (!p.data.m) respawnQuiet(p);
          var m = p.data.m;
          m.flag = 0; m.leaving = false;
          G.burst('confetti', m.x / Z, m.y / Z - 30, { n: 10, power: 0.7 });
          if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
          G.buzz(p, 200);
        }
        order = G.players.slice().sort(function (a, b) { return (b.score - a.score) || (a.data.at - b.data.at); });
      }
      function respawnQuiet(p) {
        var m = null;
        for (var i = 0; i < mem.length; i++) if (!mem[i].owner) { m = mem[i]; break; }
        if (!m) { var s = freeSpot(); m = addMember(s.x, s.y); }
        m.owner = p; p.data.m = m; p.data.dead = 0;
      }

      /* ---------- картинки ---------- */
      function circ(c, x, y, rx, ry, fill, lw) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fillStyle = fill; c.fill(); if (lw !== 0) { c.lineWidth = lw || 4; c.strokeStyle = INK; c.stroke(); } }
      function shadow(c, x, y, rx) { circ(c, x + 8, y + 10, rx, rx * 0.5, 'rgba(43,26,61,0.22)', 0); }
      function drawItem(c, kind) {
        var i;
        if (kind === 0) {          // сахарница
          shadow(c, 0, 22, 60);
          c.beginPath(); c.arc(-56, -4, 20, 0, TAU); c.moveTo(76, -4); c.arc(56, -4, 20, 0, TAU); c.lineWidth = 14; c.strokeStyle = INK; c.stroke(); c.lineWidth = 7; c.strokeStyle = '#8FD3F4'; c.stroke();
          circ(c, 0, 4, 56, 44, '#8FD3F4');
          circ(c, 0, -24, 46, 18, '#5BC0EB');
          circ(c, 0, -28, 36, 12, '#FFFFFF', 3);
          for (i = 0; i < 3; i++) { D.rr(c, -30 + i * 20, -44 + (i % 2) * 8, 18, 16, 3); c.fillStyle = '#FFF'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); }
          for (i = 0; i < 5; i++) circ(c, -34 + i * 17, 16 + (i % 2) * 8, 5, 5, '#FFF', 0);
        } else if (kind === 1) {   // чайник
          shadow(c, 0, 24, 62);
          c.beginPath(); c.moveTo(40, 0); c.quadraticCurveTo(82, -4, 80, -42); c.lineTo(62, -40); c.quadraticCurveTo(62, -16, 38, -22); c.closePath(); c.fillStyle = '#FF6F91'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
          c.beginPath(); c.arc(-48, 0, 26, 0, TAU); c.lineWidth = 16; c.strokeStyle = INK; c.stroke(); c.lineWidth = 8; c.strokeStyle = '#FF6F91'; c.stroke();
          circ(c, 0, 0, 52, 48, '#FF6F91');
          circ(c, 0, -34, 34, 14, '#FF4F79');
          circ(c, 0, -48, 11, 11, '#FFE9A8');
          circ(c, -20, -6, 8, 16, 'rgba(255,255,255,0.6)', 0);
        } else if (kind === 2) {   // вазочка с конфетами
          shadow(c, 0, 26, 58);
          circ(c, 0, 32, 30, 12, '#B455D6');
          c.beginPath(); c.moveTo(-60, -10); c.quadraticCurveTo(-52, 34, 0, 34); c.quadraticCurveTo(52, 34, 60, -10); c.closePath(); c.fillStyle = '#CE93E8'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
          circ(c, 0, -10, 60, 18, '#E4BDF5');
          var cols = ['#FF4F79', '#8EDB4F', '#FFE14D', '#4D6BFE', '#FF8A3D'];
          for (i = 0; i < 5; i++) circ(c, -34 + i * 17, -18 - (i % 2) * 12, 14, 13, cols[i], 3);
        } else if (kind === 'salt' || kind === 'pepper') {
          var salt = kind === 'salt';
          shadow(c, 0, 20, 34);
          D.rr(c, -24, -36, 48, 66, 16); c.fillStyle = salt ? '#FFF8E7' : '#6B4A3A'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
          D.rr(c, -20, -50, 40, 22, 9); c.fillStyle = '#C9CFDC'; c.fill(); c.stroke();
          for (i = 0; i < 3; i++) circ(c, -9 + i * 9, -40, 2.5, 2.5, INK, 0);
          circ(c, -12, -4, 4, 16, 'rgba(255,255,255,0.55)', 0);
        } else if (kind === 'cup') {
          shadow(c, 0, 24, 46);
          c.beginPath(); c.arc(38, 2, 18, 0, TAU); c.lineWidth = 14; c.strokeStyle = INK; c.stroke(); c.lineWidth = 7; c.strokeStyle = '#2EC4B6'; c.stroke();
          circ(c, 0, 4, 40, 36, '#2EC4B6'); circ(c, 0, -10, 36, 17, '#FFF8E7'); circ(c, 0, -8, 29, 12, '#8A4B2E', 3);
        } else if (kind === 'lemon') {
          shadow(c, 0, 14, 48);
          circ(c, 0, 0, 50, 38, '#FFE14D'); circ(c, 52, 2, 9, 7, '#FFE14D'); circ(c, -18, -12, 16, 8, 'rgba(255,255,255,0.65)', 0);
          c.beginPath(); c.ellipse(-30, -38, 20, 9, -0.5, 0, TAU); c.fillStyle = '#8EDB4F'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
        } else {                   // пончик
          shadow(c, 0, 14, 52);
          circ(c, 0, 4, 52, 40, '#E2B07A'); circ(c, 0, -3, 45, 30, '#FF8FA8', 3); circ(c, 0, -3, 15, 10, '#8A5A33', 3);
          var sc = ['#4D6BFE', '#FFE14D', '#FFF', '#2EC4B6'];
          for (i = 0; i < 9; i++) { var a = i / 9 * TAU; circ(c, Math.cos(a) * 30, -3 + Math.sin(a) * 20, 5, 3, sc[i % 4], 0); }
        }
      }

      function makeItem(kind, k) {
        var c = document.createElement('canvas'); c.width = Math.ceil(200 * k); c.height = Math.ceil(160 * k);
        var x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 100 * k, 90 * k); x.lineJoin = x.lineCap = 'round';
        drawItem(x, kind); return c;
      }
      function makeBg(k) {
        var c = bg || document.createElement('canvas');
        c.width = Math.ceil(1600 * k); c.height = Math.ceil(900 * k);
        var x = c.getContext('2d');
        x.setTransform(k, 0, 0, k, 0, 0); x.lineJoin = x.lineCap = 'round';
        var tx = 40, ty = 122, tw = 1520, th = 706;
        x.fillStyle = 'rgba(43,26,61,0.9)'; D.rr(x, tx + 9, ty + 9, tw, th, 34); x.fill();
        D.rr(x, tx, ty, tw, th, 34); x.fillStyle = '#C98B55'; x.fill(); x.lineWidth = 5; x.strokeStyle = INK; x.stroke();
        x.save(); D.rr(x, tx + 16, ty + 16, tw - 32, th - 32, 22); x.clip();
        x.fillStyle = '#FBEBD0'; x.fillRect(tx, ty, tw, th);
        x.fillStyle = 'rgba(215,38,61,0.13)';
        for (var i = 0; i < 17; i += 2) x.fillRect(tx + 16 + i * 92, ty, 92, th);
        for (var j = 0; j < 8; j += 2) x.fillRect(tx, ty + 16 + j * 92, tw, 92);
        x.restore();
        x.lineWidth = 3; x.strokeStyle = INK; D.rr(x, tx + 16, ty + 16, tw - 32, th - 32, 22); x.stroke();
        STATIONS.forEach(function (s, i) {
          var sx = s.x / Z, sy = s.y / Z, rr = RING / Z;
          x.beginPath(); x.arc(sx, sy, rr, 0, TAU); x.fillStyle = ['rgba(91,192,235,0.22)', 'rgba(255,111,145,0.2)', 'rgba(180,85,214,0.2)'][i]; x.fill();
          x.setLineDash([14, 12]); x.lineWidth = 3.5; x.strokeStyle = 'rgba(43,26,61,0.6)'; x.stroke(); x.setLineDash([]);
          D.text(x, s.name, sx, sy + rr - 22, { size: 24, font: 'hand', color: INK, outline: 6, outlineColor: '#FFF8E7' });
        });
        bg = c; bgK = k;
      }
      function makeSprite(k) {
        var c = document.createElement('canvas'), w = R * 3.2, h = R * 3.2;
        c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
        var x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0);
        var j = new Jelly(crowdLook, { r: R });
        j.update(0, { x: w / 2, y: h - R * 1.45, vx: 0, vy: 0, grounded: true, facing: 1 });
        j.draw(x, { noShadow: true, name: '' });
        spr = { c: c, w: w, h: h, fy: h - R * 0.45 }; sprK = k;
      }

      function drawMember(ctx, m) {
        var sp = Math.hypot(m.vx, m.vy) / SPEED;
        var hop = Math.abs(Math.sin(m.ph)) * 7 * sp;
        var sq = m.sq * 0.35 + (sp > 0.2 ? (Math.abs(Math.sin(m.ph)) - 0.5) * 0.08 : Math.sin(G.time * 2.4 + m.id) * 0.018);
        var fy = m.y + R * 0.72;
        ctx.fillStyle = 'rgba(43,26,61,0.2)';
        ctx.beginPath(); ctx.ellipse(m.x, fy + 2, R * 0.95, R * 0.28, 0, 0, TAU); ctx.fill();
        var k = m.born < 1 ? Math.max(0.05, m.born) : 1;
        var sx = (1 + sq) * k * m.face, sy = (1 - sq) * k;
        ctx.save();
        ctx.translate(m.x, fy - hop);
        ctx.scale(sx, sy);
        ctx.drawImage(spr.c, -spr.w / 2, -spr.fy, spr.w, spr.h);
        ctx.restore();
        if (m.flag > 0) {
          var y = m.y - R * 1.3, g = Math.min(1, (2 - m.flag) * 6), wv = Math.sin(G.time * 12) * 5;
          ctx.beginPath(); ctx.moveTo(m.x, y); ctx.lineTo(m.x, y - 52 * g); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(m.x + 2, y - 52 * g); ctx.quadraticCurveTo(m.x + 24, y - 52 * g + wv, m.x + 46, y - 40 * g); ctx.lineTo(m.x + 2, y - 26 * g); ctx.closePath();
          ctx.fillStyle = '#D7263D'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
        }
      }

      function drawRevealed(ctx, p, x, y, scale, spin) {
        if (!p.jelly) return;
        p.jelly.x = 0; p.jelly.y = 0;
        ctx.save(); ctx.translate(x, y);
        if (spin) ctx.rotate(spin);
        ctx.scale(scale, scale);
        try { p.jelly.draw(ctx, { noShadow: true, name: '' }); } catch (e) {}
        ctx.restore();
      }
      function tag(ctx, text, x, y, col) {
        ctx.font = '28px Pangolin, cursive';
        var w = ctx.measureText(text).width + 24;
        D.panel(ctx, x - w / 2, y - 20, w, 40, { r: 10, fill: '#FFF8E7', lw: 3, shadow: false });
        ctx.fillStyle = col; ctx.fillRect(x - w / 2 + 7, y + 11, w - 14, 5);
        D.text(ctx, text, x, y - 1, { size: 28, font: 'hand' });
      }

      function drawCards(ctx) {
        var x0 = 440, cw = Math.min(230, 1150 / n), i, k;
        x0 += (1150 - cw * n) / 2;
        for (i = 0; i < n; i++) {
          var p = G.players[i], x = x0 + i * cw, d = p.data;
          D.panel(ctx, x + 4, 840, cw - 8, 56, { r: 12, fill: d.dead > 0 ? '#F3C9CF' : '#FFF8E7', lw: 3, shadow: false });
          D.portrait(ctx, p.look, x + 30, 871, 36, G.time);
          D.text(ctx, String(p.score), x + cw - 14, 860, { size: 27, align: 'right' });
          if (cw >= 180) D.text(ctx, p.name.length > 9 ? p.name.slice(0, 8) + '…' : p.name, x + 54, 857, { size: 19, font: 'hand', align: 'left' });
          for (k = 0; k < 3; k++) {
            var dx = x + 62 + k * 22;
            ctx.beginPath(); ctx.arc(dx, 881, 8, 0, TAU);
            ctx.fillStyle = d.done && d.done[k] ? ['#5BC0EB', '#FF6F91', '#B455D6'][k] : '#FFF'; ctx.fill();
            ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
          }
        }
      }

      return {
        start: function () {
          var i;
          for (i = 0; i < total; i++) {
            var s = freeSpot(2.4), m = addMember(s.x, s.y);
            m.born = 1; m.brain.t = rnd(0, 2); m.brain.mode = 'stand';
          }
          // игроки — случайные места в толпе
          var idx = [];
          for (i = 0; i < mem.length; i++) idx.push(i);
          idx = G.shuffle(idx);
          G.players.forEach(function (p, j) {
            var m = mem[idx[j]];
            m.owner = p;
            var d = p.data;
            d.m = m; d.cd = 0; d.dead = 0; d.safe = 0; d.prog = 0; d.done = [false, false, false]; d.at3 = null; d.near = -1;
            d.hits = 0; d.miss = 0; d.tasks = 0; d.hintT = 0; d.buzzN = 0; d.buzzT = 0; d.at = 0; d.sus = {}; d.bb = brainNew(); d.think = rnd(0.5, 1.5); d.aim = null; d.tap = 0;
            p.jelly = new Jelly(p.look, { r: R });
          });
          say('Шевели стиком и найди себя!', 6);
        },

        idle: function (dt) {
          sim(dt, false);
          if (stage) for (var i = 0; i < n; i++) if (G.players[i].jelly) G.players[i].jelly.update(dt, { x: 0, y: 0, vx: 0, vy: 0, grounded: true, facing: 1 });
        },

        update: function (dt) {
          var i, p, m;
          if (sayT > 0) { sayT -= dt; if (sayT <= 0) G.status(''); }
          if (!stage && G.time >= PLAY) reveal();
          if (stage) {
            showT += dt;
            for (i = 0; i < n; i++) if (G.players[i].jelly) G.players[i].jelly.update(dt, { x: 0, y: 0, vx: 0, vy: 0, grounded: true, facing: 1 });
            for (i = 0; i < mem.length; i++) if (!mem[i].owner) mem[i].flag = 0;
            if (stage === 1 && showT > SHOW - 0.1) { stage = 2; G.finish(order); }
            return;
          }
          var left = PLAY - G.time;
          if (mul === 1 && left <= 15) { mul = 2; say('Горячо! Все очки ×2!', 3); G.sfx('whistle', { vol: 0.5, pitch: 1.3 }); G.shake(5); }
          if (left <= 20) {
            leaveT -= dt;
            if (leaveT <= 0) {
              var free = mem.filter(function (q) { return !q.owner && !q.leaving; });
              if (free.length > minDoubles) { any(free).leaving = true; if (!this.told) { this.told = true; say('Двойники расходятся — прячься!', 2.5); } }
              leaveT = 1.4;
            }
          }
          sim(dt, true);
          for (i = 0; i < n; i++) {
            p = G.players[i];
            var d = p.data;
            if (d.cd > 0) d.cd -= dt;
            if (d.safe > 0) d.safe -= dt;
            if (d.dead > 0) { d.dead -= dt; if (d.dead <= 0) respawn(p); continue; }
            m = d.m;
            if (!m) continue;
            hint(p, m, dt);
            tasks(p, m, dt);
            if (p.inp.aPressed && m.stun <= 0 && d.cd <= 0) {
              if (G.time < 4) say('Шлёпать пока рано — сначала найди себя!', 1.5);
              else slap(p, m);
            }
          }
        },

        timeUp: function () {
          if (!stage) reveal();
          stage = 2;
          G.finish(order);
        },

        /* ---------- боты: живут как двойники, ходят по делам, иногда шлёпают подозрительных ---------- */
        bot: function (p, dt) {
          var d = p.data, m = d.m, L = G.level, i;
          p.inp.a = false; p.inp.b = false;
          if (!m || stage) { p.inp.x = 0; p.inp.y = 0; return; }
          // куда идти: к несделанному делу
          if (d.want == null || d.done[d.want]) {
            var todo = [0, 1, 2].filter(function (k) { return !d.done[k]; });
            d.want = todo.length ? any(todo) : 0;
            d.bb.t = Math.min(d.bb.t, rnd(0.3, 2));
          }
          var dir = think(m, d.bb, dt, d.want), dx = dir.x, dy = dir.y;
          if (d.prog > 0 && d.prog < TASK_T) { dx = 0; dy = 0; }

          d.think -= dt;
          if (d.think <= 0) {
            d.think = rnd(0.25, 0.45);
            var best = null, bs = 1;
            for (i = 0; i < mem.length; i++) {
              var q = mem[i];
              if (q === m) continue;
              var dist = Math.hypot(q.x - m.x, q.y - m.y);
              var s = d.sus[q.id] || 0;
              if (q.flag > 0 || q.swing > 0) s = Math.max(s, 0.55 + L * 0.9 * Math.random() + 0.25);   // сам засветился
              if (dist < 230) {
                // чутьё: живой игрок чуть подозрительнее двойника, но ошибиться легко
                s += (q.owner ? 0.04 + 0.07 * L : 0.02 - 0.012 * L) * Math.random() * 1.6;
              }
              d.sus[q.id] = s * 0.955;
              if (s > bs && dist < 340 && !q.leaving) { bs = s; best = q; }
            }
            // изредка бот просто ошибается
            if (!best && Math.random() < 0.012) for (i = 0; i < mem.length; i++) if (mem[i] !== m && Math.hypot(mem[i].x - m.x, mem[i].y - m.y) < 120) { best = mem[i]; break; }
            if (best !== d.aim) { d.aim = best; d.tap = 0.75 - 0.45 * L + rnd(0, 0.3); d.chase = 3.5; }
          }
          if (d.aim) {
            var a = d.aim, ax = a.x - m.x, ay = a.y - m.y, al = Math.hypot(ax, ay) || 1;
            d.chase -= dt;
            if (mem.indexOf(a) < 0 || d.chase <= 0 || al > 420) { if (a) d.sus[a.id] = 0; d.aim = null; }
            else if (G.time > 5 && d.cd <= 0) {
              if (al > R * 2 + 20) { dx = ax / al; dy = ay / al; }
              else {
                d.tap -= dt;
                if (d.tap <= 0) {
                  // шлепок достаётся ближайшему — бывает, что не тому
                  p.inp.a = true; d.sus[a.id] = 0; d.aim = null;
                }
              }
            }
          }
          p.inp.x = dx; p.inp.y = dy;
        },

        draw: function (ctx) {
          var k = (window.JELLY && JELLY.pixelScale(ctx)) || 1, i, m;
          if (!bg || bgK !== k) makeBg(k);
          if (!spr || sprK !== Math.min(3, k / Z)) {
            var sk = Math.min(3, k / Z);
            makeSprite(sk);
            OBST.forEach(function (o) { items[o.kind] = makeItem(o.kind, sk); });
          }
          ctx.drawImage(bg, 0, 0, 1600, 900);
          ctx.save();
          ctx.scale(1 / Z, 1 / Z);
          ctx.lineJoin = 'round'; ctx.lineCap = 'round';

          sorted.length = 0;
          for (i = 0; i < mem.length; i++) sorted.push(mem[i]);
          for (i = 0; i < OBST.length; i++) sorted.push(OBST[i]);
          sorted.sort(function (a, b) { return a.y - b.y; });
          if (stage) ctx.globalAlpha = Math.max(0.35, 1 - showT * 1.2);
          for (i = 0; i < sorted.length; i++) {
            m = sorted[i];
            if (m.kind !== undefined) ctx.drawImage(items[m.kind], m.x - 100, m.y - 90, 200, 160);
            else if (!(stage && m.owner)) drawMember(ctx, m);
          }
          ctx.globalAlpha = 1;

          // взмахи ложкой
          for (i = 0; i < swipes.length; i++) {
            var w = swipes[i], u = w.t / 0.3, a = w.a - 1.2 + u * 2.4, ex = w.x + Math.cos(a) * 92, ey = w.y + Math.sin(a) * 92;
            ctx.beginPath(); ctx.moveTo(w.x + Math.cos(a) * 26, w.y + Math.sin(a) * 26); ctx.lineTo(ex, ey); ctx.lineWidth = 14; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 7; ctx.strokeStyle = '#E2B07A'; ctx.stroke();
            ctx.beginPath(); ctx.ellipse(ex, ey, 22, 16, a, 0, TAU); ctx.fillStyle = '#E2B07A'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
          }
          // сделанные дела: звенит само место, а не тот, кто его делал
          for (i = 0; i < 3; i++) {
            var st = STATIONS[i];
            if (st.ding > 0) {
              var t = 1.4 - st.ding;
              ctx.beginPath(); ctx.arc(st.x, st.y, 60 + t * 90, 0, TAU);
              ctx.globalAlpha = Math.max(0, st.ding / 1.4); ctx.lineWidth = 9; ctx.strokeStyle = '#FFE14D'; ctx.stroke(); ctx.globalAlpha = 1;
              D.portrait(ctx, st.who.look, st.x, st.y - 112 - t * 14, 48, G.time);
            }
          }
          // разоблачённые
          for (i = 0; i < fliers.length; i++) {
            var f = fliers[i], u2 = Math.min(1, f.t / 0.7);
            ctx.globalAlpha = f.t > 1.8 ? Math.max(0, (2.2 - f.t) / 0.4) : 1;
            drawRevealed(ctx, f.p, f.x, f.y - Math.sin(u2 * Math.PI) * 60, 1.2, u2 < 1 ? u2 * TAU : 0);
            tag(ctx, f.p.name + ' — пойман!', clamp(f.x, X0 + 130, X1 - 130), f.y - 100, f.p.color);
            ctx.globalAlpha = 1;
          }
          // финал: каждый показывает своё настоящее лицо
          if (stage) {
            var g = G.ease(showT / 0.5);
            for (i = 0; i < n; i++) {
              var p = G.players[i];
              m = p.data.m;
              if (!m) continue;
              ctx.beginPath(); ctx.ellipse(m.x, m.y + R * 0.8, R * 1.5 * g, R * 0.6 * g, 0, 0, TAU);
              ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
              drawRevealed(ctx, p, m.x, m.y, 1 + 0.25 * g, 0);
              tag(ctx, p.name, clamp(m.x, X0 + 90, X1 - 90), m.y - R * 2.3, p.color);
            }
          }
          ctx.restore();
          drawCards(ctx);
        },

        destroy: function () {
          if (bg) bg.width = bg.height = 0;
          if (spr) spr.c.width = spr.c.height = 0;
          for (var key in items) items[key].width = items[key].height = 0;
          bg = null; spr = null; items = {}; mem.length = 0; fliers.length = 0;
        },
      };
    },
  });
})();
