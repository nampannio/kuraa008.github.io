/* ЖЕЛЕЙКИ — 3D «Ягодный баскетбол» (id 'basket', командная): забрось арбузик в чужую чашку. Издалека — 3 очка, вблизи — 2.
   Карты: 'cups' Чашки стоят; 'ride' Чашки катаются. */
(function () {
  'use strict';
  if (!window.ZH) return;
  var PI = Math.PI, TAU = PI * 2, BR = 0.72, GB = 22, HY = 3.5, HR = 1.25;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  ZH.registerGame({
    id: 'basket', dim: '3d', name: 'Ягодный баскетбол',
    goal: 'Команда на команду! Забрось ягоду в чашку соперников. Издалека — 3 очка, вблизи — 2. В прыжке бросок точнее!',
    controls: 'Джойстик — бег · «Прыжок» · «Бросок» — в чашку, а если смотришь на своего — пас ему. Без ягоды «Бросок» — рывок: отними ягоду!',
    pad: { layout: 'move', a: 'Прыжок', b: 'Бросок', about: 'С ягодой: «Бросок» — кинуть в чужую чашку или пас своему. Без ягоды: рывок, чтобы отнять.' },
    time: 90, team: true, maps: [{ id: 'cups', name: 'Чашки стоят' }, { id: 'ride', name: 'Чашки катаются' }],
    create: function (G) {
      var K = window.KIT3D; if (!G.three || !K || !K.ok || !K.arena) return {};
      var Z = G.roomy || 1, N = G.players.length, HX = 11 * (1 + (Z - 1) * 0.4), HZ = 5.6 * Z, LV = G.level == null ? 0.65 : G.level, ride = G.map === 'ride', FAR = HX * 0.86;
      var A = K.arena(G, { hx: HX, hz: HZ, h: HY + 1.2, top: 0.95, team: true, base: ride ? '#EFE8FF' : '#FFEFD2', check: ride ? 'rgba(142,91,232,0.16)' : 'rgba(255,182,39,0.24)', pitch: 0.66, cy: 1.4,
        paint: function (x, k) { x.lineWidth = 11; x.beginPath(); x.moveTo(0, -HZ * k); x.lineTo(0, HZ * k); x.stroke(); x.beginPath(); x.arc(0, 0, 2 * k, 0, TAU); x.stroke(); x.save(); x.beginPath(); x.rect(-HX * k, -HZ * k, HX * 2 * k, HZ * 2 * k); x.clip(); x.setLineDash([26, 20]); for (var s = -1; s <= 1; s += 2) { x.beginPath(); x.arc(s * (HX - 1.6) * k, 0, FAR * k, 0, TAU); x.stroke(); } x.restore(); } });
      var THREE = A.THREE, P = K.part, R = A.R, late = false, started = false, balls = [], solids = [];
      // чашки на подставках: hoops[t] — чашка команды t, в неё бросают соперники
      var hoops = [0, 1].map(function (t) {
        var g = new THREE.Group(), col = A.teams[t].col, s = A.side(t), parts = [], i;
        parts.push(P(new THREE.CylinderGeometry(1.0, 1.2, 0.36, 22), '#C98B55', [0, 0.18, 0]), P(new THREE.CylinderGeometry(0.28, 0.34, HY - 1.2, 14), '#FFFFFF', [0, (HY - 1.2) / 2 + 0.2, 0]));
        for (i = 0; i < 4; i++) parts.push(P(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 14), col, [0, 0.6 + i * 0.55, 0]));
        parts.push(P(new THREE.CylinderGeometry(HR + 0.05, 0.72, 1.3, 26, 1, true), col, [0, HY - 0.65, 0]), P(new THREE.CylinderGeometry(0.72, 0.6, 0.14, 22), col, [0, HY - 1.32, 0]));
        parts.push(P(new THREE.CylinderGeometry(HR - 0.06, 0.66, 1.2, 26, 1, true).scale(-1, 1, 1), '#FFF4E0', [0, HY - 0.62, 0]));
        parts.push(P(new THREE.TorusGeometry(HR + 0.03, 0.13, 10, 30), '#FFFFFF', [0, HY, 0], [PI / 2, 0, 0]), P(new THREE.TorusGeometry(0.42, 0.13, 8, 18), col, [s * (HR + 0.32), HY - 0.6, 0]));
        g.add(K.build(parts, { outline: 0.05, shiny: true })); g.position.set(s * (HX - 1.6), 0, 0); A.scene.add(g);
        var so = { min: { x: 0, y: -1, z: 0 }, max: { x: 0, y: HY - 0.6, z: 0 } }; solids.push(so);
        return { t: t, g: g, x: s * (HX - 1.6), z: 0, so: so, bump: 0 };
      });
      function setHoops() { hoops.forEach(function (h) { h.z = ride ? Math.sin(A.clock * 0.8 + h.t * PI) * HZ * 0.55 : 0; h.g.position.z = h.z; h.so.min.x = h.x - 0.62; h.so.max.x = h.x + 0.62; h.so.min.z = h.z - 0.62; h.so.max.z = h.z + 0.62; });
        // чашка наверху: прыгающих мягко отодвигает вбок
        A.bodies.forEach(function (b) { if (b.y + R < HY - 1.5 || b.y - R > HY) return; hoops.forEach(function (h) { var x = b.x - h.x, z = b.z - h.z, l = Math.hypot(x, z) || 0.01, m = R + 1.05; if (l >= m) return; b.x += x / l * Math.min(m - l, 0.22); b.z += z / l * Math.min(m - l, 0.22); var v = (b.vx * x + b.vz * z) / l; if (v < 0) { b.vx -= v * x / l; b.vz -= v * z / l; } }); });
      }
      var COL = ['#3BB273', '#FF8A1F'];
      for (var i = 0; i < 2; i++) balls.push({ i: i, m: K.berryBall(A, COL[i], BR), sh: A.disc('#2B1A3D', 0.3, 0, 0.75), x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, by: null, last: null, lock: 0, on: false, wait: 0, shot: null, spin: 0, stuck: 0 });
      function drop(b) { b.on = true; b.by = null; b.shot = null; b.last = null; b.x = 0; b.z = b.i ? HZ * 0.4 : (balls[1].on ? -HZ * 0.4 : 0); b.y = 8; b.vx = b.vz = b.vy = 0; b.lock = 0; b.stuck = 0; }
      function spot(p) { var t = A.teams[p.data.team].members, n = t.indexOf(p), s = A.side(p.data.team); return { x: s * HX * (n % 2 ? 0.55 : 0.3), z: (n - (t.length - 1) / 2) * Math.min(2.8, HZ * 1.6 / t.length), face: -s * PI / 2 }; }
      function hold(p) { for (var i = 0; i < 2; i++) if (balls[i].by === p) return balls[i]; return null; }
      function arc(b, tx, ty, tz, apex) { apex = Math.max(apex, ty + 0.6, b.y + 0.5); b.vy = Math.sqrt(2 * GB * (apex - b.y)); var T = b.vy / GB + Math.sqrt(2 * (apex - ty) / GB); b.vx = (tx - b.x) / T; b.vz = (tz - b.z) / T; return T; }
      function toss(p, b) {
        var d = p.data, o = d.b, h = hoops[1 - d.team], a = A.aim(p), dist = Math.hypot(h.x - o.x, h.z - o.z), mate = null, bs = 0.8;
        if (a.l > 0.3) A.teams[d.team].members.forEach(function (q) { if (q === p) return; var x = q.data.b.x - o.x, z = q.data.b.z - o.z, l = Math.hypot(x, z) || 1, c = (x * a.x + z * a.z) / l / a.l; if (c > bs && l > 2) { bs = c; mate = q; } });
        if (mate && ((h.x - o.x) * a.x + (h.z - o.z) * a.z) / dist / a.l > 0.86) mate = null;   // смотрит на чашку — это бросок
        b.by = null; b.last = p; b.lock = 0.45; b.y = o.y + R * 1.8; b.stuck = 0; d.cd = 0.4;
        if (mate) { var e = mate.data.b; b.shot = null; arc(b, e.x + e.vx * 0.5, 1.6, e.z + e.vz * 0.5, Math.max(3.4, b.y + 0.6)); G.sfx('throw', { vol: 0.5 }); A.say(mate, 'Лови!', 0.8); }
        else {
          var air = !o.grounded, press = 0; G.players.forEach(function (q) { if (q.data.team !== d.team && Math.hypot(q.data.b.x - o.x, q.data.b.z - o.z) < 2.6) press = 1; });
          var err = (0.1 + dist * 0.062) * (air ? 0.62 : 1.15) + press * 0.35 + Math.min(1, Math.hypot(o.vx, o.vz) / 9) * 0.25; if (dist < 4) err *= 0.5;
          var ang = Math.random() * TAU, e2 = err * Math.sqrt(Math.random()) * 1.25;
          b.shot = { p: p, pts: dist > FAR ? 3 : 2 }; arc(b, h.x + Math.cos(ang) * e2, HY, h.z + Math.sin(ang) * e2 + (ride ? Math.cos(A.clock * 0.8 + h.t * PI) * 0.8 * HZ * 0.55 * 0.8 : 0), HY + 1.6 + dist * 0.16);
          G.sfx('whoosh', { vol: 0.5, pitch: 0.9 }); A.say(p, 'Бросаю!', 0.7);
        }
        b.spin = 6; o.facing = Math.atan2(b.vx, b.vz); d.J.squash(0.6); G.buzz(p, 60);
      }
      function score(b, h) {
        var t = 1 - h.t, pts = (b.shot ? b.shot.pts : 2) * (late ? 2 : 1), who = b.shot ? b.shot.p : b.last && b.last.data.team === t ? b.last : null;
        A.goal(t, pts, who); h.bump = 1; A.pop('+' + pts, h.x, HY + 1.8, h.z, A.teams[t].col, 64); A.fx.burst('confetti', { x: h.x, y: HY + 0.6, z: h.z }, { n: 30, colors: [A.teams[t].col, '#FFFFFF', '#FFD23F'] }); A.fx.burst('stars', { x: h.x, y: HY + 0.4, z: h.z }, { n: 12, power: 1 });
        G.sfx('goal', { vol: 0.6 }); G.sfx('plop', { vol: 0.7 }); A.shake(0.4); A.teams[t].members.forEach(function (p) { G.buzz(p, 140); }); if (who) A.say(who, pts > 2 ? 'Издалека!' : 'Есть!', 1.4);
        A.say0(A.teams[t].name + ': точно в чашку!', 1.8); b.on = false; b.wait = 1.1; b.by = null;
      }
      function stepBall(b, dt) {
        if (!b.on) { b.m.position.y = b.sh.position.y = -999; if (b.wait > 0 && (b.wait -= dt) <= 0 && !A.over) drop(b); return; }
        b.lock -= dt;
        if (b.by) { var o = b.by.data.b; b.x = o.x; b.z = o.z; b.y = o.y + R * 1.85; b.stuck = 0; }
        else {
          var n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / n; b.stuck += dt;
          for (var s = 0; s < n && b.on && !b.by; s++) {
            var py = b.y; b.vy -= GB * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
            if (Math.abs(b.x) > HX - BR) { b.x = Math.sign(b.x) * (HX - BR); b.vx *= -0.6; } if (Math.abs(b.z) > HZ - BR) { b.z = Math.sign(b.z) * (HZ - BR); b.vz *= -0.6; }
            if (b.y < BR) { b.y = BR; if (b.vy < -4) G.sfx('bump', { vol: Math.min(0.4, -b.vy * 0.03), pitch: 1.2 }); b.vy = b.vy < -2 ? -b.vy * 0.62 : 0; b.vx *= 0.86; b.vz *= 0.86; b.shot = null; }
            for (var i = 0; i < 2 && b.on; i++) {
              var c = hoops[i], dx = b.x - c.x, dz = b.z - c.z, l = Math.hypot(dx, dz) || 0.001;
              if (py >= HY && b.y < HY && b.vy < 0 && l < HR - 0.12) { score(b, c); break; }
              if (Math.abs(b.y - HY) < BR + 0.1 && Math.abs(l - HR) < 0.45 && b.vy < 0 && l > HR - 0.12) { b.vy = Math.abs(b.vy) * 0.45 + 1; var out = Math.random() < 0.42 ? -1 : 1; b.vx = dx / l * out * rnd(1, 2.6); b.vz = dz / l * out * rnd(1, 2.6); b.y = HY + BR + 0.12; c.bump = 0.6; G.sfx('ding', { vol: 0.3, pitch: 0.7 }); }   // об край: внутрь или наружу
              else if (b.y < HY - 0.1 && b.y > HY - 1.6 && l < HR + BR * 0.8 && l > 0.2) { b.x = c.x + dx / l * (HR + BR * 0.8); b.z = c.z + dz / l * (HR + BR * 0.8); var vn = (b.vx * dx + b.vz * dz) / l; if (vn < 0) { b.vx -= 1.6 * vn * dx / l; b.vz -= 1.6 * vn * dz / l; } }
              else if (b.y <= HY - 1.6 && l < 0.5 + BR) { b.x = c.x + dx / l * (0.5 + BR); b.z = c.z + dz / l * (0.5 + BR); b.vx += dx / l * 2; }
            }
            // дотянулись несколько — мяч у того, кто ближе, а не у первого по списку (иначе у сторон разные шансы)
            if (b.on && b.lock <= 0) { var got = null, gd = R + BR; G.players.forEach(function (q) {
              var e = q.data.b, y = b.y - (e.y + 0.3), l = Math.hypot(b.x - e.x, b.z - e.z);
              if (q.data.stun > 0 || hold(q) || l > gd || y < -1.4 || y > 1.7) return; got = q; gd = l; });
            if (got) { var p = got, d = p.data;
              if (b.shot && b.shot.p.data.team !== d.team && b.vy > 0) A.pop('Блок!', b.x, b.y + 1, b.z, '#1E9E8F');
              b.by = p; b.shot = null; d.holdT = 0; G.sfx('grab', { vol: 0.5 }); G.buzz(p, 70);
            } }
          }
          if (b.on && b.stuck > 10) { b.on = false; b.wait = 0.3; }
        }
        if (!b.on) { b.m.position.y = b.sh.position.y = -999; return; }
        b.m.position.set(b.x, b.y, b.z); if (b.by) b.m.rotation.set(0, A.yaw, 0); else { b.m.rotation.x += b.vz * dt * 0.8; b.m.rotation.z -= b.vx * dt * 0.8; }
        b.sh.position.set(b.x, 0.04, b.z); var k = clamp(1.25 - b.y * 0.07, 0.5, 1.1); b.sh.scale.set(k, 1, k);
      }
      function steal(p, q) {
        var b = hold(q), d = q.data; if (!b || d.safe > 0) return;
        b.by = p; p.data.holdT = 0; d.stun = 0.45; d.safe = 0; p.data.safe = 1; var x = d.b.x - p.data.b.x, z = d.b.z - p.data.b.z, l = Math.hypot(x, z) || 1; d.b.vx = x / l * 9; d.b.vz = z / l * 9; d.b.vy = 5; d.b.grounded = false;
        d.J.hit(0.7, x / l, z / l); A.fx.burst('stars', { x: d.b.x, y: 2, z: d.b.z }, { n: 8, power: 0.7 }); G.sfx('bump', { vol: 0.7 }); G.buzz(q, 200); G.buzz(p, 100); A.pop('Отобрали!', d.b.x, 3.6, d.b.z, '#D7263D'); A.say(p, 'Моё!', 1); A.shake(0.25);
      }
      function all(dt, live) {
        setHoops();
        if (live) G.players.forEach(function (p) {
          var d = p.data, inp = A.inp(p), h = hold(p); d.safe -= dt; d.dash -= dt; if (h) d.holdT = (d.holdT || 0) + dt;
          if (d.dash > 0) d.cd -= dt; else A.move(p, dt, { speed: (h ? 7.9 : 9.2) * d.k });
          if (inp.bPressed && d.stun <= 0 && d.cd <= 0) {
            if (h) toss(p, h);
            else { var a = A.aim(p), f = d.b.facing, x = a.l > 0.3 ? a.x / a.l : Math.sin(f), z = a.l > 0.3 ? a.z / a.l : Math.cos(f); d.dash = 0.2; d.cd = 1.1; d.b.vx = x * 18; d.b.vz = z * 18; d.J.poke(x, z, 0.6); G.sfx('whoosh', { vol: 0.35, pitch: 1.3 }); A.fx.burst('dust', { x: d.b.x, y: 0.3, z: d.b.z }, { n: 5, power: 0.4 }); }
          } else if (h && d.holdT > 9) toss(p, h);
        });
        K.step(A.bodies, dt, { solids: solids, bounds: { minX: -HX, maxX: HX, minZ: -HZ, maxZ: HZ } });
        if (live) G.players.forEach(function (p) { if (!(p.data.dash > -0.05)) return; G.players.forEach(function (q) { if (q.data.team !== p.data.team && !hold(p) && Math.hypot(q.data.b.x - p.data.b.x, q.data.b.y - p.data.b.y, q.data.b.z - p.data.b.z) < R * 2.25) steal(p, q); }); });
        balls.forEach(function (b) { stepBall(b, dt); });
        hoops.forEach(function (h) { h.bump = Math.max(0, h.bump - dt * 2.2); h.g.rotation.z = Math.sin(h.bump * 20) * h.bump * 0.12; });
        G.players.forEach(function (p) { p.data.tagUp = hold(p) ? 1.35 : 0; }); A.anim(dt);
      }
      return {
        start: function () { A.join(spot); G.players.forEach(function (p) { p.data.safe = p.data.dash = 0; }); drop(balls[0]); if (N > 5) { balls[1].on = true; drop(balls[1]); balls[0].z = -HZ * 0.4; } balls.forEach(function (b) { if (b.on) b.y = 6; }); all(0, false); },
        update: function (dt) {
          if (!started) { started = true; A.say0('Кидай в чашку соперников!', 2.2); G.sfx('whistle', { vol: 0.5 }); }
          if (!late && G.left <= 25) { late = true; A.say0('Последние секунды: очки вдвойне!', 2.6); G.sfx('fanfare', { vol: 0.4 }); }
          all(dt, true); A.cam(dt);
        },
        idle: function (dt) { A.idle(dt); all(dt, false); A.cam(dt); }, timeUp: function () { A.finish(); },
        bot: function (p, dt) {
          var d = p.data, b = d.b, inp = p.inp, s = A.side(d.team), h = hoops[1 - d.team], my = hoops[d.team]; inp.a = inp.b = false; if (!b || d.stun > 0) return;
          var k = 0.82 + LV * 0.18, ball = hold(p), near = G.players.filter(function (q) { return q.data.team !== d.team && Math.hypot(q.data.b.x - b.x, q.data.b.z - b.z) < 2.8; }).length;
          if (ball) {
            var dist = Math.hypot(h.x - b.x, h.z - b.z); if (d.want == null) d.want = Math.random() < 0.25 ? FAR + 0.3 : rnd(3.2, 6);
            if (dist < d.want || (near && dist < 7 && Math.random() < dt * 2) || d.holdT > 5) { if (b.grounded && !d.up) { inp.a = true; d.up = true; } A.point(p, h.x, h.z); if (d.up && (b.vy < 2.5 && !b.grounded)) { inp.b = true; d.up = false; d.want = null; } else if (b.grounded && d.holdT > 6.5) { inp.b = true; d.up = false; d.want = null; } inp.a = inp.a || !b.grounded; return; }
            d.up = false;
            if (near && Math.random() < dt * LV) { var m = A.teams[d.team].members.filter(function (q) { return q !== p && Math.abs(q.data.b.x - h.x) < Math.abs(b.x - h.x); })[0]; if (m) { A.point(p, m.data.b.x, m.data.b.z); inp.b = true; return; } }
            A.steer(p, h.x + s * 1.5, h.z + Math.sin(A.clock + d.idx) * 1.6, k); return;
          }
          d.up = false;
          var free = null, bd = 1e9; balls.forEach(function (q) { if (!q.on || q.by) return; var T = Math.min(1, Math.max(0, (q.y - 1.5) / 7)), c = Math.hypot(q.x + q.vx * T - b.x, q.z + q.vz * T - b.z); A.teams[d.team].members.forEach(function (m) { if (m !== p && !hold(m) && Math.hypot(q.x - m.data.b.x, q.z - m.data.b.z) < c - 0.5) c += 4; }); if (c < bd) { bd = c; free = q; } });
          var foe = null; balls.forEach(function (q) { if (q.on && q.by && q.by.data.team !== d.team && (!foe || Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(foe.x - b.x, foe.z - b.z))) foe = q; });
          if (free && bd < 12) { A.steer(p, free.x + free.vx * 0.35, free.z + free.vz * 0.35, k); if (free.y > 2.6 && free.y < 4.2 && bd < 1.8 && Math.random() < dt * 5) inp.a = true; return; }
          if (foe) {
            var e = foe.by.data.b, l = Math.hypot(e.x - b.x, e.z - b.z);
            if (d.n % 2 && l > 4) { A.steer(p, (e.x + my.x) / 2, (e.z + my.z) / 2, k); return; }
            A.steer(p, e.x + e.vx * 0.2, e.z + e.vz * 0.2, k); if (l < 3.4 && d.cd <= 0 && Math.random() < dt * (0.6 + LV * 2.6)) { A.point(p, e.x + e.vx * 0.12, e.z + e.vz * 0.12); inp.b = true; } return;
          }
          A.steer(p, -s * HX * (0.25 + 0.2 * (d.n % 3)), (d.n % 2 ? 1 : -1) * HZ * 0.55, k * 0.8);   // открывается под пас
        },
        draw: function (ctx) { A.draw(ctx); }, destroy: A.destroy,
      };
    },
  });
})();
