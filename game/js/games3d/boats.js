/* ЖЕЛЕЙКИ — 3D «Суповой флот» (id 'boats', командная): миски-кораблики стреляют фрикадельками. Три попадания — на дно, команде очко.
   Карты: 'calm' Тихий супчик; 'whirl' Водоворот (кто-то размешивает суп). */
(function () {
  'use strict';
  if (!window.ZH) return;
  var PI = Math.PI, TAU = PI * 2, BR = 1.45, V = 19;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function turn(a, b) { return Math.atan2(Math.sin(b - a), Math.cos(b - a)); }
  ZH.registerGame({
    id: 'boats', dim: '3d', name: 'Суповой флот',
    goal: 'Флот на флот! Плавай в миске и стреляй фрикадельками. Три попадания — кораблик идёт на дно, твоей команде очко.',
    controls: 'Джойстик — куда плыть · «Огонь» — выстрел вперёд · «Турбо» — рывок: протарань соперника! Сухарик чинит миску и даёт тройной выстрел',
    pad: { layout: 'move', a: 'Огонь', b: 'Турбо', about: 'Пушка стреляет туда, куда смотрит нос. «Турбо» — разогнаться и протаранить. Собирай сухарики.' },
    time: 90, team: true, maps: [{ id: 'calm', name: 'Тихий супчик' }, { id: 'whirl', name: 'Водоворот' }],
    create: function (G) {
      var K = window.KIT3D; if (!G.three || !K || !K.ok || !K.arena) return {};
      var Z = G.roomy || 1, HX = 13.5 * (1 + (Z - 1) * 0.5), HZ = 7.4 * Z, LV = G.level == null ? 0.65 : G.level, whirl = G.map === 'whirl', started = false, late = false;
      function wave(x, z) { return Math.sin(x * 0.5 + A0.clock * 1.6) * 0.1 + Math.sin(z * 0.62 - A0.clock * 1.25) * 0.09; }
      var A0 = { clock: 0 };
      var A = K.arena(G, { hx: HX, hz: HZ, h: 2.2, team: true, table: false, floorY: -1.6, pitch: 0.8, cy: 0.2, groundAt: function () { return 0; } }); A0 = A;
      var THREE = A.THREE, P = K.part, R = A.R, shots = [], rocks = [], crumbs = [], soup;
      (function () {
        var parts = [], i, c = document.createElement('canvas'); c.width = c.height = 512; var x = c.getContext('2d'); x.fillStyle = '#E98A22'; x.fillRect(0, 0, 512, 512);
        for (i = 0; i < 70; i++) { x.fillStyle = i % 3 ? 'rgba(255,205,110,0.5)' : 'rgba(224,112,24,0.35)'; var X = Math.random() * 512, Y = Math.random() * 512, q = rnd(8, 34); [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]].forEach(function (d) { x.beginPath(); x.ellipse(X + d[0], Y + d[1], q * 1.5, q * 0.7, 0.3, 0, TAU); x.fill(); }); }
        for (i = 0; i < 60; i++) { x.fillStyle = i % 2 ? '#5DB544' : '#8EDB4F'; x.save(); x.translate(rnd(12, 500), rnd(12, 500)); x.rotate(rnd(0, 6)); x.fillRect(-5, -3, 10, 6); x.restore(); }
        var t = A.keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(HX / 6, HZ / 6);
        soup = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2 + 2, HZ * 2 + 2), K.lit({ map: t, roughness: 0.3 })); soup.rotation.x = -PI / 2; soup.receiveShadow = true; A.scene.add(soup);
        // кастрюля-гусятница
        for (i = -1; i <= 1; i += 2) { parts.push(P(K.rbox(1.1, 2.6, HZ * 2 + 3.4, 0.4, 3), i < 0 ? '#FF4F79' : '#4D6BFE', [i * (HX + 1.1), -0.35, 0])); parts.push(P(K.rbox(HX * 2 + 1.4, i < 0 ? 2.6 : 1.7, 1.1, 0.4, 3), '#FFF4E0', [0, i < 0 ? -0.35 : -0.8, i * (HZ + 1.1)])); parts.push(P(K.rbox(2.4, 0.6, 3.6, 0.28, 3), '#6E6580', [i * (HX + 2.4), 0.2, 0])); }
        A.scene.add(K.build(parts, { outline: 0.06, cast: false, shiny: true }));
      })();
      // пельмени-островки
      (whirl ? [[-0.52, -0.5], [0.52, 0.5], [-0.52, 0.5], [0.52, -0.5]] : [[0, -0.42], [0, 0.48], [-0.42, 0.1], [0.42, -0.06]]).forEach(function (q, i) {
        var parts = [P(new THREE.SphereGeometry(1.5, 20, 12), '#FFF0D0', [0, 0, 0], null, [1, 0.62, 1])]; for (var j = 0; j < 11; j++) parts.push(P(new THREE.SphereGeometry(0.34, 8, 6), '#F6DCA8', [Math.cos(j * TAU / 11) * 1.5, -0.05, Math.sin(j * TAU / 11) * 1.5], null, [1, 0.6, 1]));
        for (j = -1; j <= 1; j += 2) parts.push(P(new THREE.SphereGeometry(0.13, 8, 6), '#2B1A3D', [j * 0.36, 0.55, 1.12])); parts.push(P(new THREE.TorusGeometry(0.15, 0.045, 6, 12, PI), '#2B1A3D', [0, 0.42, 1.24], [0, 0, PI]));
        var m = K.build(parts, { outline: 0.05 }); A.scene.add(m); rocks.push({ x: q[0] * HX, z: q[1] * HZ, r: 1.75, m: m, i: i });
      });
      var spin = null; if (whirl) { spin = new THREE.Group(); for (var w = 0; w < 4; w++) { var tr = new THREE.Mesh(A.keep(new THREE.TorusGeometry(1.1 + w * 1.05, 0.09, 6, 30, PI * 1.25)), K.mat('#FFE0A0')); tr.rotation.set(-PI / 2, 0, w * 1.7); tr.position.y = 0.05; spin.add(tr); } var hole = new THREE.Mesh(A.keep(new THREE.CircleGeometry(0.95, 24)), K.mat('#8A3F0A')); hole.rotation.x = -PI / 2; hole.position.y = 0.04; spin.add(hole); A.scene.add(spin); }
      function bowl(t) {
        var g = new THREE.Group(), col = A.teams[t].col, pr = [[0.001, -0.5], [0.8, -0.46], [1.25, -0.05], [1.45, 0.5], [1.34, 0.5], [1.12, 0.06], [0.001, 0.0]].map(function (q) { return new THREE.Vector2(q[0], q[1]); });
        var parts = [P(new THREE.LatheGeometry(pr, 26), '#FFFFFF', [0, 0, 0]), P(new THREE.TorusGeometry(1.4, 0.12, 8, 30), col, [0, 0.5, 0], [PI / 2, 0, 0]), P(new THREE.CylinderGeometry(1.37, 1.25, 0.24, 26, 1, true), col, [0, 0.14, 0])];
        parts.push(P(new THREE.CylinderGeometry(0.26, 0.42, 1.3, 14), '#FF8A1F', [0, 0.72, 1.5], [PI / 2 - 0.12, 0, 0]), P(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 12), '#2B1A3D', [0, 0.8, 2.12], [PI / 2 - 0.12, 0, 0]), P(new THREE.ConeGeometry(0.16, 0.5, 6), '#5DB544', [0, 0.72, 0.72], [-PI / 2, 0, 0]));
        parts.push(P(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), '#E2B07A', [-0.75, 1.5, -0.9]), P(K.rbox(0.08, 0.7, 1, 0.03, 1), col, [-0.75, 2.4, -1.4]));
        g.add(K.build(parts, { outline: 0.05, shiny: true })); A.scene.add(g); return g;
      }
      var ballG = A.keep(new THREE.SphereGeometry(0.42, 12, 9)), ballM = K.mat('#9A5328');
      for (var i = 0; i < 26; i++) { var bm = new THREE.Mesh(ballG, ballM); bm.castShadow = true; bm.position.y = -999; A.scene.add(bm); shots.push({ m: bm, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, p: null }); }
      for (i = 0; i < 3; i++) { var cm = K.build([P(K.rbox(1.1, 0.8, 1.1, 0.16, 2), '#E8A94E', [0, 0, 0]), P(K.rbox(0.9, 0.12, 0.9, 0.05, 1), '#FFE3A8', [0, 0.4, 0])], { outline: 0.05 }); cm.position.y = -999; A.scene.add(cm); crumbs.push({ m: cm, on: false, t: 4 + i * 5, x: 0, z: 0 }); }
      function harbor(p) { var t = A.teams[p.data.team].members, n = t.indexOf(p), s = A.side(p.data.team); return { x: s * (HX - 2.4), z: (n - (t.length - 1) / 2) * Math.min(3.6, HZ * 1.7 / t.length), y: 0.3, face: -s * PI / 2 }; }
      function hurt(q, by, nx, nz) {
        var d = q.data; if (d.hide || d.sink > 0 || d.safe > 0) return; d.hp--; d.J.hit(0.8, nx, nz); G.buzz(q, 180); if (by) { by.score++; G.buzz(by, 60); }
        A.fx.burst('drops', { x: d.b.x, y: 1, z: d.b.z }, { color: '#9A5328', n: 12, power: 0.8 }); A.fx.burst('stars', { x: d.b.x, y: 1.8, z: d.b.z }, { n: 6, power: 0.6 }); G.sfx('clunk', { vol: 0.6 }); A.shake(0.2);
        if (d.hp > 0) { d.safe = 0.7; A.say(q, G.pick(['Течь!', 'Ай!', 'Держимся!']), 0.9); return; }
        d.sink = 1.3; A.goal(1 - d.team, 1, by); A.pop('На дно! +1', d.b.x, 3.4, d.b.z, A.teams[1 - d.team].col, 50); G.sfx('goal', { vol: 0.5 }); G.sfx('slurp', { vol: 0.7 }); A.shake(0.4); if (by) A.say(by, 'Потопили!', 1.3);
      }
      function shoot(p) {
        var d = p.data, b = d.b, n = d.triple > 0 ? 3 : 1; d.cd = 1.15; if (d.triple > 0) d.triple--;
        var f = b.facing, best = null, bs = 0.5; A.teams[1 - d.team].members.forEach(function (q) { var e = q.data; if (e.hide || e.sink > 0) return; var x = e.b.x - b.x, z = e.b.z - b.z, l = Math.hypot(x, z), g = Math.abs(turn(f, Math.atan2(x + e.b.vx * l / V * 0.7, z + e.b.vz * l / V * 0.7))); if (l < 17 && g < bs) { bs = g; best = { a: Math.atan2(x + e.b.vx * l / V * 0.7, z + e.b.vz * l / V * 0.7), l: l }; } });
        if (best) f = best.a;
        for (var i = 0; i < n; i++) { var s = shots.filter(function (q) { return !q.on; })[0]; if (!s) break; var a = f + (i - (n - 1) / 2) * 0.22, T = (best ? clamp(best.l, 5, 15) : 11) / V; s.on = true; s.p = p; s.x = b.x + Math.sin(a) * 2; s.z = b.z + Math.cos(a) * 2; s.y = 1.2; s.vx = Math.sin(a) * V; s.vz = Math.cos(a) * V; s.vy = 9 * T - 0.5 / T; }
        b.vx -= Math.sin(f) * 2.4; b.vz -= Math.cos(f) * 2.4; d.J.poke(-Math.sin(f), -Math.cos(f), 0.6); d.kick = 1; G.sfx('pop', { vol: 0.6, pitch: 0.6 }); G.sfx('throw', { vol: 0.4 }); A.fx.burst('dust', { x: b.x + Math.sin(f) * 2.2, y: 1.2, z: b.z + Math.cos(f) * 2.2 }, { n: 6, power: 0.4 }); G.buzz(p, 60);
      }
      function sail(p, dt) {
        var d = p.data, b = d.b, inp = A.inp(p); d.cd -= dt; d.tcd -= dt; d.safe -= dt; d.ram -= dt; d.kick = Math.max(0, (d.kick || 0) - dt * 4);
        if (d.sink > 0) { d.sink -= dt; b.vx *= 0.96; b.vz *= 0.96; if (d.sink <= 0) { d.hide = true; d.back = 1.2; A.fx.burst('drops', { x: b.x, y: 0.3, z: b.z }, { color: '#F5A03C', n: 22, power: 0.9 }); } return; }
        if (d.hide) { if ((d.back -= dt) <= 0) { var h = harbor(p); d.hide = false; b.x = h.x; b.z = h.z; b.vx = b.vz = 0; b.facing = h.face; d.hp = 3; d.safe = 2; d.J.spawn(); } return; }
        var a = A.aim(p), f = b.facing;
        if (a.l > 0.2) { var df = turn(f, Math.atan2(a.x, a.z)); b.facing += clamp(df, -4.4 * dt, 4.4 * dt); f = b.facing; var th = Math.min(1, a.l) * (Math.cos(df) * 0.6 + 0.4) * 19 * d.k; b.vx += Math.sin(f) * th * dt; b.vz += Math.cos(f) * th * dt; }
        if (d.ram > 0) { b.vx += Math.sin(f) * 44 * dt; b.vz += Math.cos(f) * 44 * dt; if (Math.random() < dt * 40) A.fx.burst('drops', { x: b.x - Math.sin(f) * 1.3, y: 0.2, z: b.z - Math.cos(f) * 1.3 }, { color: '#FFE0A0', n: 2, power: 0.4 }); }
        var fw = b.vx * Math.sin(f) + b.vz * Math.cos(f), sx = b.vx - Math.sin(f) * fw, sz = b.vz - Math.cos(f) * fw, ks = Math.exp(-3.2 * dt), kf = Math.exp(-2.1 * dt); b.vx = Math.sin(f) * fw * kf + sx * ks; b.vz = Math.cos(f) * fw * kf + sz * ks;
        if (whirl) { var l = Math.hypot(b.x, b.z) || 1; if (l < 6.5) { var pw = (6.5 - l) * 2.2; b.vx += (-b.x / l * 0.55 - b.z / l) * pw * dt; b.vz += (-b.z / l * 0.55 + b.x / l) * pw * dt; } if (l < 1.3 && !(d.safe > 0)) { hurt(p, null, 0, 1); var o = rnd(0, TAU); b.vx = Math.sin(o) * 15; b.vz = Math.cos(o) * 15; d.safe = Math.max(d.safe, 0.8); A.say(p, 'Закружило!', 1); } }
        if (inp.aPressed && d.cd <= 0) shoot(p);
        if (inp.bPressed && d.tcd <= 0) { d.tcd = 2.6; d.ram = 0.5; G.sfx('whoosh', { vol: 0.5, pitch: 0.8 }); G.buzz(p, 60); d.J.squash(0.5); }
      }
      function live(p) { return !p.data.hide && !(p.data.sink > 0); }
      function float(dt) {
        var n = Math.max(1, Math.ceil(dt * 90)), h = dt / n, L = G.players.filter(live), i, j;
        for (var s = 0; s < n; s++) {
          L.forEach(function (p) {
            var b = p.data.b; b.x += b.vx * h; b.z += b.vz * h;
            rocks.forEach(function (r) { var x = b.x - r.x, z = b.z - r.z, l = Math.hypot(x, z) || 0.01, m = r.r + BR; if (l < m) { b.x = r.x + x / l * m; b.z = r.z + z / l * m; var v = (b.vx * x + b.vz * z) / l; if (v < 0) { b.vx -= 1.5 * v * x / l; b.vz -= 1.5 * v * z / l; if (v < -4) G.sfx('bump', { vol: 0.35 }); } } });
            var lx = HX - BR + 0.3, lz = HZ - BR + 0.3; if (Math.abs(b.x) > lx) { b.x = Math.sign(b.x) * lx; b.vx *= -0.4; } if (Math.abs(b.z) > lz) { b.z = Math.sign(b.z) * lz; b.vz *= -0.4; }
          });
          for (i = 0; i < L.length; i++) for (j = i + 1; j < L.length; j++) {
            var a = L[i].data, c = L[j].data, x = c.b.x - a.b.x, z = c.b.z - a.b.z, l = Math.hypot(x, z) || 0.01, pen = BR * 2 - l; if (pen <= 0) continue; x /= l; z /= l;
            a.b.x -= x * pen / 2; a.b.z -= z * pen / 2; c.b.x += x * pen / 2; c.b.z += z * pen / 2; var rv = (a.b.vx - c.b.vx) * x + (a.b.vz - c.b.vz) * z; if (rv > 0) { a.b.vx -= rv * x * 0.8; a.b.vz -= rv * z * 0.8; c.b.vx += rv * x * 0.8; c.b.vz += rv * z * 0.8; }
            if (a.team !== c.team) { if (a.ram > 0 && !(c.rammed > A.clock)) { c.rammed = A.clock + 1; c.b.vx += x * 9; c.b.vz += z * 9; hurt(L[j], L[i], x, z); } if (c.ram > 0 && !(a.rammed > A.clock)) { a.rammed = A.clock + 1; a.b.vx -= x * 9; a.b.vz -= z * 9; hurt(L[i], L[j], -x, -z); } }
          }
        }
      }
      function balls(dt) {
        shots.forEach(function (s) {
          if (!s.on) { s.m.position.y = -999; return; } s.vy -= 18 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; var i;
          for (i = 0; i < rocks.length; i++) if (s.y < 1.1 && Math.hypot(s.x - rocks[i].x, s.z - rocks[i].z) < rocks[i].r) { s.on = false; rocks[i].hit = 1; G.sfx('plop', { vol: 0.4 }); break; }
          for (i = 0; i < G.players.length && s.on; i++) { var p = G.players[i], d = p.data; if (d.team === s.p.data.team || !live(p) || s.y > 2.7) continue; if (Math.hypot(s.x - d.b.x, s.z - d.b.z) < BR + 0.25) { s.on = false; if (!(d.safe > 0)) { d.b.vx += s.vx * 0.22; d.b.vz += s.vz * 0.22; } hurt(p, s.p, s.vx / V, s.vz / V); } }
          if (s.y < 0 && s.on) { s.on = false; A.fx.burst('drops', { x: s.x, y: 0.2, z: s.z }, { color: '#FFC46A', n: 8, power: 0.6 }); G.sfx('plop', { vol: 0.25, pitch: 1.3 }); } if (Math.abs(s.x) > HX + 3) s.on = false;
          s.m.position.set(s.x, s.on ? s.y : -999, s.z);
        });
        crumbs.forEach(function (c) {
          if (!c.on) { c.m.position.y = -999; if ((c.t -= dt) <= 0) { for (var i = 0; i < 12; i++) { c.x = rnd(-0.55, 0.55) * HX; c.z = rnd(-0.8, 0.8) * HZ; if (rocks.every(function (r) { return Math.hypot(r.x - c.x, r.z - c.z) > 3.2; }) && (!whirl || Math.hypot(c.x, c.z) > 3)) break; } c.on = true; c.age = 0; } return; }
          c.age += dt; c.m.position.set(c.x, 0.25 + wave(c.x, c.z) + Math.max(0, 1 - c.age * 2.5) * 6, c.z); c.m.rotation.set(Math.sin(A.clock * 1.4) * 0.15, A.clock * 0.5, 0.1);
          G.players.forEach(function (p) { if (!c.on || !live(p) || Math.hypot(p.data.b.x - c.x, p.data.b.z - c.z) > BR + 0.7) return; c.on = false; c.t = rnd(6, 10); p.data.hp = Math.min(3, p.data.hp + 1); p.data.triple = 3; A.pop('Хрусть! Тройной!', c.x, 2.8, c.z, '#C47A00'); G.sfx('crack', { vol: 0.6 }); G.sfx('ready', { vol: 0.4 }); G.buzz(p, 80); });
        });
      }
      function all(dt, on) {
        if (on) { G.players.forEach(function (p) { sail(p, dt); }); float(dt); balls(dt); }
        soup.material.map.offset.set(A.clock * 0.012, Math.sin(A.clock * 0.3) * 0.03); if (spin) spin.rotation.y += dt * 2.4;
        rocks.forEach(function (r) { r.hit = Math.max(0, (r.hit || 0) - dt * 3); r.m.position.set(r.x, 0.12 + wave(r.x, r.z) - r.hit * 0.25, r.z); r.m.rotation.set(Math.sin(A.clock + r.i) * 0.06, A.yaw, Math.cos(A.clock * 0.9 + r.i) * 0.06); });
        G.players.forEach(function (p) {
          var d = p.data, b = d.b, y = wave(b.x, b.z), u = d.sink > 0 ? 1 - d.sink / 1.3 : 0, B = d.boat; b.y = 0.28 + y + R - u * 2.4; b.grounded = true; d.ground = b.y - R; d.noRing = true;
          B.visible = !d.hide; B.position.set(b.x, 0.42 + y - u * 2.4, b.z); var f = b.facing, fw = b.vx * Math.sin(f) + b.vz * Math.cos(f); B.rotation.set(-fw * 0.014 - (d.kick || 0) * 0.14 + u * 0.5 + Math.sin(A.clock * 1.7 + d.idx) * 0.03, f, u * 0.9 + Math.cos(A.clock * 1.4 + d.idx) * 0.04, 'YXZ');
        });
        A.anim(dt);
      }
      return {
        start: function () { A.join(harbor); G.players.forEach(function (p) { var d = p.data; d.boat = bowl(d.team); d.hp = 3; d.sink = d.tcd = d.safe = d.ram = d.triple = d.rammed = 0; }); all(0, false); },
        update: function (dt) {
          if (!started) { started = true; A.say0('Полный вперёд!', 2); G.sfx('whistle', { vol: 0.5 }); }
          if (!late && G.left <= 25) { late = true; A.say0('Сухариков стало больше!', 2.4); crumbs.forEach(function (c) { c.t = Math.min(c.t, 0.5); }); }
          all(dt, true); A.cam(dt);
        },
        idle: function (dt) { A.idle(dt); all(dt, false); A.cam(dt); }, timeUp: function () { A.finish(); },
        bot: function (p, dt) {
          var d = p.data, b = d.b, inp = p.inp; inp.a = inp.b = false; if (!b || !live(p)) { inp.x = inp.y = 0; return; }
          var foe = null, fd = 1e9; A.teams[1 - d.team].members.forEach(function (q) { if (!live(q)) return; var l = Math.hypot(q.data.b.x - b.x, q.data.b.z - b.z) + (q.data.hp - 1) * 1.5; if (l < fd) { fd = l; foe = q; } });
          var crumb = null, cd = 9; crumbs.forEach(function (c) { if (c.on) { var l = Math.hypot(c.x - b.x, c.z - b.z) * (d.hp < 2 ? 0.5 : 1); if (l < cd) { cd = l; crumb = c; } } });
          d.sw = d.sw || (Math.random() < 0.5 ? 1 : -1); if (Math.random() < dt * 0.25) d.sw *= -1;
          var tx, tz;
          if (crumb && (d.hp < 3 || cd < 5)) { tx = crumb.x; tz = crumb.z; }
          else if (foe) { var e = foe.data.b, x = e.x - b.x, z = e.z - b.z, l = Math.hypot(x, z) || 1; if (l > 9 || d.cd < 0.25) { tx = e.x; tz = e.z; } else { tx = b.x + (-z / l * d.sw * 5) + x / l * (l - 7); tz = b.z + (x / l * d.sw * 5) + z / l * (l - 7); } }
          else { tx = 0; tz = 0; }
          rocks.concat(whirl ? [{ x: 0, z: 0, r: 2.6 }] : []).forEach(function (r) { var x = b.x - r.x, z = b.z - r.z, l = Math.hypot(x, z) || 1; if (l < r.r + 3.2) { tx += x / l * 5; tz += z / l * 5; } });
          A.steer(p, tx, tz, 0.8 + LV * 0.2);
          if (foe) { var g = Math.abs(turn(b.facing, Math.atan2(foe.data.b.x - b.x, foe.data.b.z - b.z))), dd = Math.hypot(foe.data.b.x - b.x, foe.data.b.z - b.z); if (g < 0.45 && dd < 14 && d.cd <= 0 && Math.random() < dt * (1.2 + LV * 5)) inp.a = true; if (g < 0.2 && dd < 6 && d.tcd <= 0 && Math.random() < dt * (0.4 + LV * 1.5)) inp.b = true; }
        },
        draw: function (ctx) { A.draw(ctx, function (c, p, x, y) { var n = p.data.hp; if (p.data.sink > 0) return; for (var i = 0; i < 3; i++) { c.beginPath(); c.arc(x + (i - 1) * 17, y - 21, 6.5, 0, TAU); c.fillStyle = i < n ? '#7BE07B' : '#6E6580'; c.fill(); c.lineWidth = 3; c.strokeStyle = G.INK; c.stroke(); } }); },
        destroy: A.destroy,
      };
    },
  });
})();
