/* ЖЕЛЕЙКИ — 3D «Вафельный пол» (id 'waffle'): клетка, на которую наступили, трещит и падает в сироп, потом выпекается заново.
   Три сердечка на каждого; с краёв вафля тает насовсем. Карты: 'plain' Венская; 'jam' С вареньем (липкие клетки держат дольше, но замедляют). */
(function () {
  'use strict';
  if (!window.ZH) return;
  var PI = Math.PI, TAU = PI * 2, HS = 1.28, SYR = -5.2;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  ZH.registerGame({
    id: 'waffle', dim: '3d', name: 'Вафельный пол',
    goal: 'Вафля хрустит под ногами и падает! Не стой на месте, прыгай по целым клеткам. Упал в сироп — минус сердечко, всего их три.',
    controls: 'Джойстик — бег · «Прыжок» — через дыры · «Топот» — отбросить соседей и расколоть клетки вокруг',
    pad: { layout: 'move', a: 'Прыжок', b: 'Топот', about: 'Клетка под тобой скоро упадёт — беги дальше. «Топот» отбрасывает соседей.' },
    time: 150, noTimer: true, elimination: true, showScores: false, maps: [{ id: 'plain', name: 'Венская вафля' }, { id: 'jam', name: 'С вареньем' }],
    create: function (G) {
      var K = window.KIT3D; if (!G.three || !K || !K.ok || !K.arena) return {};
      var N = G.players.length, RN = N > 6 ? 6 : N > 4 ? 5 : N > 2 ? 4 : 3, W = HS * 1.732, LV = G.level == null ? 0.65 : G.level, SPAN = (RN + 0.5) * W;
      var tiles = [], map = {}, jam = G.map === 'jam', started = false, edge = RN, edgeT = 26, warnT = 0;
      function key(q, r) { return q + ',' + r; }
      for (var q = -RN; q <= RN; q++) for (var r = Math.max(-RN, -q - RN); r <= Math.min(RN, -q + RN); r++) {
        var t = { i: tiles.length, q: q, r: r, ring: Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), x: W * (q + r / 2), z: HS * 1.5 * r, st: 0, t: 0, y: 0, gone: false, jam: false, s: 1 };
        if (jam && t.ring > 0 && Math.random() < 0.22) t.jam = true; tiles.push(t); map[key(q, r)] = t;
      }
      function tileAt(x, z) {
        var r = z / (HS * 1.5), q = x / W - r / 2, s = -q - r, a = Math.round(q), b = Math.round(r), c = Math.round(s), da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c - s);
        if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c;
        return map[key(a, b)] || null;
      }
      function solid(t) { return t && !t.gone && t.st < 2; }
      function ground(x, z) {   // стоит, пока хоть краем на целой клетке
        if (solid(tileAt(x, z))) return 0;
        for (var i = 0; i < 6; i++) if (solid(tileAt(x + Math.cos(i * TAU / 6) * 0.42, z + Math.sin(i * TAU / 6) * 0.42))) return 0;
        return null;
      }
      var A = K.arena(G, { hx: SPAN, hz: SPAN * 0.9, h: 2.4, top: 0.7, table: false, fit: [[0, SYR + 1.6, SPAN + 1.2], [-SPAN - 1.6, SYR + 1.6, 0]], floorY: SYR - 1.2, pitch: 0.84, yaw: 0.12, cy: -0.6, groundAt: ground, fxGround: function (x, z) { var g = ground(x, z); return g == null ? SYR : g; } });
      var THREE = A.THREE, P = K.part, R = A.R;
      // сковорода с сиропом
      (function () {
        var rad = SPAN + 1.6, parts = [P(new THREE.CylinderGeometry(rad, rad * 0.9, 2.4, 48, 1, true), '#5A5170', [0, SYR + 0.4, 0]), P(new THREE.TorusGeometry(rad, 0.34, 10, 56), '#6E6580', [0, SYR + 1.6, 0], [PI / 2, 0, 0]), P(K.rbox(8, 0.8, 1.9, 0.35, 3), '#2B1A3D', [rad + 3.8, SYR + 1.4, 0])];
        A.scene.add(K.build(parts, { outline: 0.06, cast: false }));
        var c = document.createElement('canvas'); c.width = c.height = 512; var x = c.getContext('2d'), i; x.fillStyle = '#C96A12'; x.fillRect(0, 0, 512, 512);
        for (i = 0; i < 26; i++) { x.strokeStyle = i % 2 ? 'rgba(255,196,90,0.5)' : 'rgba(120,52,6,0.35)'; x.lineWidth = rnd(5, 16); x.beginPath(); x.arc(256, 256, 14 + i * 11, rnd(0, 6), rnd(0, 6) + 2); x.stroke(); }
        var tex = A.keep(new THREE.CanvasTexture(c)); tex.encoding = THREE.sRGBEncoding; A.syrup = new THREE.Mesh(new THREE.CircleGeometry(rad * 0.97, 48), K.lit({ map: tex, roughness: 0.25 })); A.syrup.rotation.x = -PI / 2; A.syrup.position.y = SYR; A.scene.add(A.syrup);
      })();
      // клетка вафли — один меш на все
      var parts = [P(new THREE.CylinderGeometry(HS * 0.97, HS * 0.9, 0.62, 6), '#FFFFFF', [0, -0.31, 0])], a;
      for (a = 0; a < 3; a++) parts.push(P(K.rbox(HS * 1.6, 0.14, 0.17, 0.05, 1), '#FFF1D0', [0, 0.02, 0], [0, a * PI / 3, 0]));
      for (a = 0; a < 6; a++) parts.push(P(K.rbox(HS * 0.92, 0.16, 0.2, 0.05, 1), '#FFF1D0', [Math.sin(a * PI / 3 + PI / 6) * HS * 0.8, 0.02, Math.cos(a * PI / 3 + PI / 6) * HS * 0.8], [0, a * PI / 3 + PI / 6, 0]));
      var tm = K.build(parts, { outline: 0 }), geo = null; tm.traverse(function (o) { if (o.geometry && !geo) geo = o.geometry; });
      var mesh = new THREE.InstancedMesh(A.keep(geo), A.keep(K.lit({ vertexColors: true, roughness: 0.7 })), tiles.length); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); A.scene.add(mesh);
      var C0 = K.color('#E59A35'), C1 = K.color('#D98A26'), CJ = K.color('#F0567A'), CW = K.color('#B5561A'), CN = K.color('#FFE3A8'), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
      function drawTiles() {
        for (var i = 0; i < tiles.length; i++) {
          var t = tiles[i], sh = t.st === 1 ? Math.sin(A.clock * 55 + i) * 0.05 * Math.min(1, t.t * 3) : 0, hide = t.gone && t.st === 0 || t.st === 3;
          _q.setFromEuler(_e.set(t.st === 2 ? t.t * (i % 2 ? 1.6 : -1.3) : sh, 0, t.st === 2 ? t.t * (i % 3 - 1) * 1.7 : sh)); _s.setScalar(hide ? 0.0001 : t.s);
          _m.compose(_p.set(t.x + sh * 0.6, t.y, t.z), _q, _s); mesh.setMatrixAt(i, _m);
          _c.copy(t.jam ? CJ : i % 2 ? C0 : C1); if (t.st === 1) _c.lerp(CW, Math.min(1, t.t / t.hold)); else if (t.s < 1) _c.lerp(CN, 1 - t.s); else if (t.warn > 0) _c.lerp(CW, 0.4 + 0.4 * Math.sin(A.clock * 14)); mesh.setColorAt(i, _c);
        }
        mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      function crack(t, hold) { if (!t || t.gone || t.st) return; t.st = 1; t.t = 0; t.hold = hold * (t.jam ? 1.8 : 1); if (Math.random() < 0.5) G.sfx('crack', { vol: 0.18, pitch: 1.4 }); }
      function hold() { return Math.max(0.42, 0.95 - G.time * 0.006); }
      function stepTiles(dt) {
        for (var i = 0; i < tiles.length; i++) {
          var t = tiles[i];
          if (t.warn > 0 && (t.warn -= dt) <= 0) { t.gone = true; t.st = 2; t.t = 0; }
          if (t.st === 1) { if ((t.t += dt) > t.hold) { t.st = 2; t.t = 0; A.fx.burst('dust', { x: t.x, y: 0, z: t.z }, { n: 3, power: 0.3 }); } }
          else if (t.st === 2) { t.t += dt; t.y = -0.4 * t.t - 9 * t.t * t.t; if (t.y < SYR - 0.4) { t.st = t.gone ? 0 : 3; t.t = 0; t.y = 0; A.fx.burst('drops', { x: t.x, y: SYR + 0.2, z: t.z }, { color: '#E08A2A', n: 4, power: 0.4 }); if (t.gone) t.st = 0; } }
          else if (t.st === 3) { if ((t.t += dt) > 2.8 + G.time * 0.035) { t.st = 0; t.s = 0.2; t.y = 0; } }
          else if (t.s < 1) t.s = Math.min(1, t.s + dt * 3);
        }
        if (edge > 1 && G.time > edgeT) { edgeT = G.time + 15; tiles.forEach(function (t) { if (t.ring === edge) t.warn = 2.2 + Math.random() * 0.7; }); edge--; A.say0('Края тают! К середине!', 2.4); G.sfx('sizzle', { vol: 0.5 }); }
        if (edge === 1 && G.time > 105) tiles.forEach(function (t) { if (!t.gone && !(t.warn > 0)) t.warn = 6 + (t.ring ? 0 : 5) + Math.random() * 3; });
      }
      function safeTile(self) { var b = null, bs = -1e9; tiles.forEach(function (t) { if (!solid(t) || t.st || t.warn > 0) return; var s = -t.ring * 0.4 + Math.random(); G.players.forEach(function (p) { if (p !== self && !p.out && !p.data.hide) s -= Math.max(0, 5 - Math.hypot(p.data.b.x - t.x, p.data.b.z - t.z)); }); if (s > bs) { bs = s; b = t; } }); return b || map['0,0']; }
      function fall(p) {
        var d = p.data, b = d.b; d.lives--; A.fx.burst('drops', { x: b.x, y: SYR + 0.3, z: b.z }, { color: '#E08A2A', n: 26, power: 1 }); G.sfx('splat', { vol: 0.7, pitch: 0.7 }); G.buzz(p, 260); A.shake(0.2);
        d.hide = true; b.off = true; A.pop(d.lives > 0 ? 'Минус сердечко!' : 'Бульк!', b.x, 1, b.z, '#D7263D');
        if (d.lives <= 0) { G.eliminate(p, { fx: false }); return; } d.back = 1.1;
      }
      function stomp(p) {
        var b = p.data.b; p.data.sc = 2; G.sfx('bump', { vol: 0.6, pitch: 0.7 }); A.fx.burst('ring', { x: b.x, y: 0.1, z: b.z }, { color: p.color, n: 1 }); A.fx.burst('dust', { x: b.x, y: 0.2, z: b.z }, { n: 10, power: 0.8 }); p.data.J.squash(1); A.shake(0.18);
        tiles.forEach(function (t) { if (Math.hypot(t.x - b.x, t.z - b.z) < 2.7) crack(t, 0.75); });
        G.players.forEach(function (q) { if (q === p || q.out || q.data.hide) return; var e = q.data.b, x = e.x - b.x, z = e.z - b.z, l = Math.hypot(x, z) || 1; if (l > 3.6 || Math.abs(e.y - b.y) > 2) return; var f = 13 - l * 1.4; e.vx = x / l * f; e.vz = z / l * f; e.vy = 5.5; e.grounded = false; q.data.J.hit(0.6, x / l, z / l); G.buzz(q, 120); });
      }
      function all(dt, live) {
        if (live) {
          G.players.forEach(function (p) {
            var d = p.data, b = d.b; if (p.out) return; d.sc -= dt; d.safe -= dt;
            if (d.hide) { if ((d.back -= dt) <= 0) { var t = safeTile(p); d.hide = false; b.off = false; b.x = t.x; b.z = t.z; b.y = 7; b.vx = b.vy = b.vz = 0; d.safe = 1.4; d.J.spawn(); } return; }
            var on = b.grounded ? tileAt(b.x, b.z) : null;
            A.move(p, dt, { speed: on && on.jam ? 6 : 8.6 }); if (A.inp(p).bPressed && d.sc <= 0 && b.grounded) stomp(p);
            if (b.grounded && !(d.safe > 0)) { if (solid(on)) crack(on, hold()); else for (var i = 0; i < 6; i++) { var e = tileAt(b.x + Math.cos(i * TAU / 6) * 0.42, b.z + Math.sin(i * TAU / 6) * 0.42); if (solid(e)) { crack(e, hold()); break; } } }
          });
          stepTiles(dt);
        }
        K.step(A.bodies, dt, { groundAt: ground });
        if (live) G.players.forEach(function (p) { if (!p.out && !p.data.hide && p.data.b.y < SYR + 0.4) fall(p); });
        A.syrup.rotation.z += dt * 0.08; A.anim(dt); drawTiles();
      }
      return {
        start: function () { G.players.forEach(function (p) { p.data.lives = N > 6 ? 2 : 3; p.data.sc = 0; p.data.safe = 0; }); A.join(function (p, i) { var ring = N > 2 ? Math.min(RN - 1, 3) : 2, a = i / N * TAU, t = tileAt(Math.cos(a) * ring * W * 0.86, Math.sin(a) * ring * W * 0.86) || map['0,0']; return { x: t.x, z: t.z, face: Math.atan2(-t.x, -t.z) }; }); all(0, false); },
        update: function (dt) { if (!started) { started = true; A.say0('Беги! Вафля хрустит!', 2); G.sfx('whistle', { vol: 0.5 }); } all(dt, true); A.cam(dt); },
        idle: function (dt) { A.idle(dt); all(dt, false); A.cam(dt); }, timeUp: function () { A.finish(); },
        bot: function (p, dt) {
          var d = p.data, b = d.b, inp = p.inp; inp.a = inp.b = false; if (!b || p.out || d.hide) return;
          d.think = (d.think || 0) - dt; var here = tileAt(b.x, b.z), t = d.goal;
          if (!t || t.st || t.gone || t.warn > 0 || Math.hypot(t.x - b.x, t.z - b.z) < 0.6 || d.think <= 0) {
            var best = null, bs = -1e9;
            tiles.forEach(function (q) { if (!solid(q) || q.st || q.warn > 0) return; var l = Math.hypot(q.x - b.x, q.z - b.z); if (l > 7 || l < 1) return; var s = -Math.abs(l - 2.4) * 0.8 - q.ring * 0.12 + Math.random() * (1.2 + (1 - LV) * 2.4), free = 0; for (var i = 0; i < 6; i++) { var e = tileAt(q.x + Math.cos(i * TAU / 6) * W, q.z + Math.sin(i * TAU / 6) * W); if (solid(e) && !e.st) free++; } s += free * 0.45; if (d.goal && ((q.x - b.x) * b.vx + (q.z - b.z) * b.vz) > 0) s += 0.8; G.players.forEach(function (o) { if (o !== p && !o.out && !o.data.hide && Math.hypot(o.data.b.x - q.x, o.data.b.z - q.z) < 2) s -= 1.2; }); if (s > bs) { bs = s; best = q; } });
            d.goal = t = best; d.think = rnd(0.5, 1.1);
          }
          if (!t) { A.steer(p, 0, 0, 1); if (b.grounded && here && here.st === 1 && here.t > here.hold * 0.6) inp.a = true; return; }
          A.steer(p, t.x, t.z, 1); var l = Math.hypot(t.x - b.x, t.z - b.z) || 1, x = (t.x - b.x) / l, z = (t.z - b.z) / l;
          if (b.grounded && ground(b.x + x * 1.1, b.z + z * 1.1) == null && Math.random() < 0.35 + LV * 0.6) inp.a = true; if (!b.grounded && b.vy > 0) inp.a = true;
          if (d.sc <= 0 && b.grounded && Math.random() < dt * (0.5 + LV * 1.6) && G.players.some(function (o) { return o !== p && !o.out && !o.data.hide && Math.hypot(o.data.b.x - b.x, o.data.b.z - b.z) < 2.7; })) inp.b = true;
        },
        draw: function (ctx) { A.draw(ctx, function (c, p, x, y) { var n = p.data.lives; for (var i = 0; i < n; i++) { var hx = x + (i - (n - 1) / 2) * 20, hy = y - 21; c.beginPath(); c.moveTo(hx, hy + 7); c.bezierCurveTo(hx - 15, hy - 3, hx - 7, hy - 13, hx, hy - 5); c.bezierCurveTo(hx + 7, hy - 13, hx + 15, hy - 3, hx, hy + 7); c.fillStyle = '#FF4F79'; c.lineWidth = 5; c.strokeStyle = G.INK; c.lineJoin = 'round'; c.stroke(); c.fill(); } }); },
        destroy: A.destroy,
      };
    },
  });
})();
