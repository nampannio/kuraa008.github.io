/* ЖЕЛЕЙКИ — 3D «Ягодные вышибалы» (id 'dodge', командная): хватай ягоду, кидай в чужую команду, уворачивайся или лови.
   Карты: 'cloth' Открытый стол; 'cubes' Сахарные укрытия. */
(function () {
  'use strict';
  if (!window.ZH) return;
  var PI = Math.PI, BR = 0.58, COLS = ['#FF3B5C', '#8E5BE8', '#FF8A1F', '#3BB273', '#FF6FA8', '#4D6BFE', '#FFC22E', '#E5283E'];
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  ZH.registerGame({
    id: 'dodge', dim: '3d', name: 'Ягодные вышибалы',
    goal: 'Команда на команду! Хватай ягоды и кидай в соперников: попадание — очко. Летит в тебя — прыгай или лови!',
    controls: 'Джойстик — бег и прицел · «Прыжок» — перепрыгнуть ягоду · «Бросок» — кинуть. Пустые руки: нажми «Бросок» прямо перед ударом — поймаешь!',
    pad: { layout: 'move', a: 'Прыжок', b: 'Бросок', about: 'Подбеги к ягоде — она сама окажется в руках. «Бросок» — кинуть. С пустыми руками «Бросок» ловит летящую ягоду.' },
    time: 80, team: true, maps: [{ id: 'cloth', name: 'Открытый стол' }, { id: 'cubes', name: 'Сахарные укрытия' }],
    create: function (G) {
      var K = window.KIT3D; if (!G.three || !K || !K.ok || !K.arena) return {};
      var Z = G.roomy || 1, N = G.players.length, HX = 10.5 * (1 + (Z - 1) * 0.45), HZ = 5.4 * Z, LV = G.level == null ? 0.65 : G.level, cubes = G.map === 'cubes';
      var A = K.arena(G, { hx: HX, hz: HZ, team: true, base: cubes ? '#EAF6FF' : '#FFF3E0', check: cubes ? 'rgba(46,196,182,0.18)' : 'rgba(255,138,61,0.2)', pitch: 0.7,
        paint: function (x, k) { x.lineWidth = 12; x.beginPath(); x.moveTo(0, -HZ * k); x.lineTo(0, HZ * k); x.stroke(); x.beginPath(); x.arc(0, 0, 1.9 * k, 0, 7); x.stroke(); } });
      var THREE = A.THREE, solids = [], balls = [], R = A.R, late = false, started = false;
      if (cubes) {
        var parts = [];
        [[0.42, -0.52], [0.42, 0.52], [0.72, 0]].forEach(function (q) { [-1, 1].forEach(function (s) {
          var x = s * q[0] * HX, z = q[1] * HZ, w = 0.8, h = 1.9;
          solids.push({ min: { x: x - w, y: -1, z: z - 1.1 }, max: { x: x + w, y: h, z: z + 1.1 } });
          parts.push(K.part(K.rbox(w * 2, h, 2.2, 0.18, 2), '#FFFFFF', [x, h / 2, z]), K.part(K.rbox(w * 2 + 0.03, 0.3, 2.23, 0.1, 1), s < 0 ? '#FF9DB5' : '#A9B8FF', [x, h * 0.55, z]));
        }); });
        A.scene.add(K.build(parts, { outline: 0.05 }));
      }
      function ball(i) { var b = { i: i, m: K.berryBall(A, COLS[i % COLS.length], BR), sh: A.disc('#2B1A3D', 0.28, 0, 0.6), x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, by: null, team: -1, who: null, on: false, idle: 0, lock: 0, cand: 0 }; balls.push(b); return b; }
      var base = clamp(Math.round(N * 0.7) + 1, 3, 6);
      for (var i = 0; i < base + 2; i++) ball(i);
      function put(b, x, z, y) { b.on = true; b.by = null; b.team = -1; b.x = x; b.z = z; b.y = y || BR; b.vx = b.vy = b.vz = 0; b.idle = 0; }
      function spot(p) { var t = A.teams[p.data.team].members, n = t.indexOf(p), s = A.side(p.data.team); return { x: s * HX * (n % 2 ? 0.82 : 0.6), z: (n - (t.length - 1) / 2) * Math.min(2.7, HZ * 1.6 / t.length), face: -s * PI / 2 }; }
      function foes(p) { return A.teams[1 - p.data.team].members.filter(function (q) { return !q.data.hide && !(q.data.safe > 0); }); }
      function hold(p) { for (var i = 0; i < balls.length; i++) if (balls[i].by === p) return balls[i]; return null; }
      function clear(x0, z0, x1, z1) { for (var i = 0; i < solids.length; i++) { var s = solids[i]; for (var q = 0.1; q < 0.95; q += 0.1) { var x = x0 + (x1 - x0) * q, z = z0 + (z1 - z0) * q; if (x > s.min.x - 0.4 && x < s.max.x + 0.4 && z > s.min.z - 0.4 && z < s.max.z + 0.4) return false; } } return true; }

      function toss(p, b) {
        var d = p.data, o = d.b, a = A.aim(p), s = -A.side(d.team), dx = s, dz = 0;
        if (a.l > 0.3) { dx = a.x / a.l; dz = a.z / a.l; if (dx * s < 0.15) { dx = s * 0.4; var l0 = Math.hypot(dx, dz); dx /= l0; dz /= l0; } }
        var best = null, bs = 0.72;   // доводка: ближайший по направлению соперник
        foes(p).forEach(function (q) { var x = q.data.b.x - o.x, z = q.data.b.z - o.z, l = Math.hypot(x, z) || 1, c = (x * dx + z * dz) / l - l * 0.004; if (c > bs) { bs = c; best = q; } });
        var V = 21, y0 = o.y + 1.1, T, tx, tz;
        if (best) { var e = best.data.b, l = Math.hypot(e.x - o.x, e.z - o.z); T = l / V; tx = e.x + e.vx * T * 0.65; tz = e.z + e.vz * T * 0.65; dx = tx - o.x; dz = tz - o.z; l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; T = l / V; } else T = 0.6;
        b.by = null; b.team = d.team; b.who = p; b.lock = 0.2; b.x = o.x + dx * 0.9; b.z = o.z + dz * 0.9; b.y = y0; b.vx = dx * V; b.vz = dz * V; b.vy = clamp((R + 0.2 - y0) / T + 9 * T, -8, 9); b.idle = 0;
        o.facing = Math.atan2(dx, dz); d.J.poke(dx, dz, 0.8); d.cd = 0.35; p.data.holdT = 0;
        G.sfx('throw', { vol: 0.6, pitch: 1.1 }); G.buzz(p, 50);
      }
      function struck(p, b) {
        var d = p.data, o = d.b, l = Math.hypot(b.vx, b.vz) || 1, nx = b.vx / l, nz = b.vz / l;
        if (d.grab > 0 && !hold(p)) {   // поймал
          b.by = p; b.team = -1; A.goal(d.team, 1, p); A.pop('Поймано! +1', o.x, 3.6, o.z, '#1E9E8F'); G.sfx('ding', { vol: 0.6 }); G.sfx('grab', { vol: 0.7 }); A.fx.burst('stars', { x: o.x, y: 2, z: o.z }, { n: 12, power: 0.8 }); G.buzz(p, 160); A.say(p, 'Ловлю!', 1.2); if (b.who) A.say(b.who, 'Эй!', 1);
          return;
        }
        var h = hold(p); if (h) { h.by = null; h.vx = rnd(-2, 2); h.vz = rnd(-2, 2); h.vy = 5; h.lock = 0.4; }
        A.goal(1 - d.team, 1, b.who); A.pop('+1', o.x, 3.4, o.z, A.teams[1 - d.team].col, 60);
        A.fx.burst('drops', { x: b.x, y: b.y, z: b.z }, { color: COLS[b.i % COLS.length], n: 20, power: 0.9 }); A.fx.burst('stars', { x: o.x, y: 1.6, z: o.z }, { n: 8, power: 0.7 });
        G.sfx('splat', { vol: 0.8 }); A.shake(0.4); G.buzz(p, 260); if (b.who) G.buzz(b.who, 100);
        d.J.hit(1, nx, nz); o.vx = nx * 11; o.vz = nz * 11; o.vy = 8; o.grounded = false; d.stun = 0.9; d.down = 0.9; d.safe = 3; A.say(p, G.pick(['Ай!', 'Мимо… нет!', 'Липко!', 'Ой-ой!']), 1);
        b.team = -1; b.vx *= -0.22; b.vz *= -0.22; b.vy = 6; b.lock = 0.3;
      }
      function stepBall(b, dt) {
        if (!b.on) { b.m.position.y = -999; b.sh.position.y = -999; return; }
        b.lock -= dt;
        if (b.by) {
          var o = b.by.data.b; b.x = o.x; b.z = o.z; b.y = o.y + R * 1.75; b.idle = 0;
        } else {
          var n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / n;
          for (var s = 0; s < n && !b.by; s++) {
            var px = b.x, pz = b.z;
            b.vy -= 18 * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
            if (Math.abs(b.x) > HX - BR) { b.x = Math.sign(b.x) * (HX - BR); b.vx *= -0.5; b.team = b.y > 3 ? b.team : -1; }
            if (Math.abs(b.z) > HZ - BR) { b.z = Math.sign(b.z) * (HZ - BR); b.vz *= -0.6; }
            if (b.y < BR) { b.y = BR; b.team = -1; b.vy = b.vy < -3 ? -b.vy * 0.45 : 0; b.vx *= 0.8; b.vz *= 0.8; }
            if (b.y <= BR + 0.02) { var f = Math.exp(-1.7 * h); b.vx *= f; b.vz *= f; }
            for (var i = 0; i < solids.length; i++) {
              var q = solids[i]; if (b.x < q.min.x - BR || b.x > q.max.x + BR || b.z < q.min.z - BR || b.z > q.max.z + BR || b.y > q.max.y + BR) continue;
              if (b.team >= 0) { A.fx.burst('dust', { x: b.x, y: b.y, z: b.z }, { n: 5, power: 0.4 }); G.sfx('bump', { vol: 0.4 }); }
              b.team = -1;
              if (px <= q.min.x - BR || px >= q.max.x + BR) { b.x = px; b.vx *= -0.45; } else if (pz <= q.min.z - BR || pz >= q.max.z + BR) { b.z = pz; b.vz *= -0.45; } else { b.y = q.max.y + BR; b.vy = Math.abs(b.vy) * 0.3; b.vx += Math.sign(b.x - (q.min.x + q.max.x) / 2) * 1.5; }
            }
            for (i = 0; i < G.players.length; i++) {
              var p = G.players[i], d = p.data, e = d.b; if (d.hide || d.stun > 0) continue;
              var dx = b.x - e.x, dy = b.y - (e.y + 0.15), dz = b.z - e.z, rr = R + BR;
              if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
              if (b.team >= 0) { if (d.team !== b.team && !(d.safe > 0)) { struck(p, b); break; } }
              else if (b.lock <= 0 && !hold(p)) { b.by = p; d.holdT = 0; G.sfx('pop', { vol: 0.4, pitch: 1.2 }); G.buzz(p, 40); break; }
            }
          }
          b.idle += dt;
          if (b.team < 0 && b.idle > 7 && b.lock <= 0) { b.idle = 3; b.vx += -Math.sign(b.x || 1) * 5; b.vz += rnd(-3, 3); b.vy = 4; }   // залежалась — перекатывается
        }
        b.m.position.set(b.x, b.y, b.z); if (b.by) b.m.rotation.set(0, A.yaw, 0); else { b.m.rotation.x += b.vz * dt / BR; b.m.rotation.z -= b.vx * dt / BR; }
        b.sh.position.set(b.x, 0.04, b.z); var sc = clamp(1.2 - b.y * 0.09, 0.5, 1.1); b.sh.scale.set(sc, 1, sc);
      }
      function limits() {
        G.players.forEach(function (p) { var b = p.data.b, s = A.side(p.data.team); if (b.x * s < R + 0.1) { b.x = s * (R + 0.1); if (b.vx * s < 0) b.vx = 0; } });
      }
      function all(dt, live) {
        if (live) G.players.forEach(function (p) {
          var d = p.data, inp = A.inp(p); d.safe -= dt; d.grab -= dt;
          if (d.hide) { if ((d.back -= dt) <= 0) { var s = spot(p), b = d.b; d.hide = false; b.off = false; b.x = A.side(d.team) * HX * 0.88; b.z = s.z; b.y = R; b.vx = b.vy = b.vz = 0; b.facing = s.face; d.stun = 0; d.safe = 1.6; d.J.spawn(); } return; }
          if (d.down > 0 && (d.down -= dt) <= 0) { d.hide = true; d.back = 0.7; d.b.off = true; A.fx.burst('drops', { x: d.b.x, y: 0.8, z: d.b.z }, { color: p.color, n: 18, power: 0.6 }); return; }
          A.move(p, dt);
          var h = hold(p); if (h) d.holdT = (d.holdT || 0) + dt;
          if (inp.bPressed && d.cd <= 0 && d.stun <= 0) { if (h) toss(p, h); else { d.grab = 0.32; d.cd = 0.6; d.J.squash(0.5); G.sfx('whoosh', { vol: 0.2, pitch: 1.7 }); } }
          else if (h && d.holdT > 7) toss(p, h);
        });
        K.step(A.bodies, dt, { solids: solids, bounds: { minX: -HX, maxX: HX, minZ: -HZ, maxZ: HZ } }); limits();
        balls.forEach(function (b) { stepBall(b, dt); });
        G.players.forEach(function (p) { var d = p.data; d.tagUp = hold(p) ? 1.1 : 0; if (d.safe > 0 && !d.hide && d.J) d.J.group.visible = true; });
        A.anim(dt);
        G.players.forEach(function (p) { var d = p.data; if (d.safe > 0 && d.safe < 1.7 && !d.hide) d.J.group.visible = Math.sin(A.clock * 26) > -0.3; });
      }
      return {
        start: function () { A.join(spot); for (var i = 0; i < base; i++) put(balls[i], 0, (i - (base - 1) / 2) * HZ * 1.7 / base); G.players.forEach(function (p) { p.data.safe = p.data.grab = 0; }); all(0, false); },
        update: function (dt) {
          if (!started) { started = true; A.say0('Хватай ягоды!', 2); G.sfx('whistle', { vol: 0.5 }); }
          if (!late && G.left <= 26) { late = true; A.say0('Ещё две ягоды! Не зевай!', 2.6); G.sfx('fanfare', { vol: 0.4 }); put(balls[base], -HX * 0.4, 0, 9); put(balls[base + 1], HX * 0.4, 0, 9); }
          all(dt, true); A.cam(dt);
        },
        idle: function (dt) { A.idle(dt); all(dt, false); A.cam(dt); },
        timeUp: function () { A.finish(); },
        bot: function (p, dt) {
          var d = p.data, b = d.b, inp = p.inp, s = A.side(d.team); inp.a = inp.b = false; if (!b || d.hide || d.stun > 0) return;
          var i, q, t = null, tt = 1e9;
          for (i = 0; i < balls.length; i++) { q = balls[i]; if (q.team !== 1 - d.team || !q.on) continue; var rx = b.x - q.x, rz = b.z - q.z, v2 = q.vx * q.vx + q.vz * q.vz, tm = (rx * q.vx + rz * q.vz) / v2; if (tm < 0 || tm > 0.8) continue; if (Math.hypot(rx - q.vx * tm, rz - q.vz * tm) < 1.9 && tm < tt) { tt = tm; t = q; } }
          if (t && d.seen !== t.i + ':' + t.who.score + ':' + (t.vx | 0)) { d.seen = t.i + ':' + t.who.score + ':' + (t.vx | 0); var r = Math.random(); d.plan = r < LV * 0.38 ? 'jump' : r < LV * 0.55 ? 'catch' : r < LV * 0.85 ? 'side' : 'none'; if (hold(p) && d.plan === 'catch') d.plan = 'jump'; }
          if (t && d.plan === 'jump' && tt < 0.3) { inp.a = true; return; }
          if (t && d.plan === 'catch' && tt < 0.17) { inp.b = true; inp.x = inp.y = 0; return; }
          if (t && d.plan === 'side') { var side = (b.x - t.x) * t.vz - (b.z - t.z) * t.vx > 0 ? 1 : -1, l = Math.hypot(t.vx, t.vz); A.steer(p, b.x + t.vz / l * side * 3, b.z - t.vx / l * side * 3, 1); return; }
          var h = hold(p);
          if (h) {
            d.wait = (d.wait == null ? rnd(0.5, 1.8 - LV) : d.wait) - dt;
            var f = foes(p).sort(function (x, y) { return Math.hypot(x.data.b.x - b.x, x.data.b.z - b.z) - Math.hypot(y.data.b.x - b.x, y.data.b.z - b.z); })[0];
            if (!f) { A.steer(p, s * HX * 0.4, b.z, 0.6); return; }
            var e = f.data.b, open = clear(b.x, b.z, e.x, e.z);
            if (d.wait <= 0 && open) { A.point(p, e.x + rnd(-1, 1) * (1 - LV) * 5, e.z + rnd(-1, 1) * (1 - LV) * 7); inp.b = true; d.wait = null; return; }
            A.steer(p, s * HX * 0.3, open ? e.z * 0.6 + Math.sin(A.clock * 2 + d.idx) * 1.5 : e.z + (b.z > e.z ? 3 : -3), 0.85); return;
          }
          var best = null, bd = 1e9;
          for (i = 0; i < balls.length; i++) { q = balls[i]; if (!q.on || q.by || q.team >= 0 || (q.x * s < 0.4 && Math.abs(q.x) > 0.9)) continue; var c = Math.hypot(q.x - b.x, q.z - b.z); A.teams[d.team].members.forEach(function (m) { if (m !== p && !m.data.hide && !hold(m) && Math.hypot(q.x - m.data.b.x, q.z - m.data.b.z) < c) c += 5; }); if (c < bd) { bd = c; best = q; } }
          if (best) A.steer(p, s * Math.max(best.x * s, 0.6) + best.vx * 0.2, best.z + best.vz * 0.2, 0.85 + LV * 0.15);
          else { if (!d.roam || Math.random() < dt * 0.8) d.roam = { x: s * HX * rnd(0.45, 0.9), z: rnd(-0.8, 0.8) * HZ }; A.steer(p, d.roam.x, d.roam.z, 0.7); }
        },
        draw: function (ctx) { A.draw(ctx); }, destroy: A.destroy,
      };
    },
  });
})();
