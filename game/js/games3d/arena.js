/* Помощник 3D-игр на одной площадке (не игра): стол в кухне, камера на всё поле, желейки, кольца команд, подписи, счёт.
   const A = KIT3D.arena(G, { hx, hz, h, yaw, pitch, team, paint(ctx, W, H, k), base, rim, table }) — hx/hz: половина длины и ширины поля. */
(function () {
  'use strict';
  var K = window.KIT3D;
  if (!K || !K.ok) return;
  var TAU = Math.PI * 2, PI = Math.PI;
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  K.arena = function (G, o) {
    var T3 = G.three, THREE = T3.THREE, V3 = THREE.Vector3, P = K.part, HX = o.hx, HZ = o.hz, own = [], YAW = o.yaw == null ? 0.16 : o.yaw, PITCH = o.pitch || 0.72;
    var A = { THREE: THREE, own: own, yaw: YAW, bodies: [], over: false, clock: 0, R: o.r || 0.95, status0: '' };
    A.keep = function (x) { own.push(x); return x; };
    var S = K.scene({ size: Math.max(HX, HZ) + 4, mapSize: 1024, fog: false, fov: 36 }), scene = A.scene = S.scene, camera = A.camera = S.camera;
    T3.view(scene, camera);
    var under = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), K.mat('#E3C9A2', { rough: 0.95 }));
    under.rotation.x = -PI / 2; under.position.y = o.floorY == null ? -0.5 : o.floorY; under.receiveShadow = true; scene.add(under);
    var room = K.kitchenRoom({ w: HX * 2 + 22, d: HZ * 2 + 20, h: 18 }); room.position.y = under.position.y + 0.04; scene.add(room);
    var CW = HX + 1.5, CD = HZ + 1.4;
    if (o.table !== false) {
      var c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * CD / CW);
      var x = c.getContext('2d'), k = c.width / (CW * 2), i, cell = 1.3 * k;
      x.fillStyle = o.base || '#FFF3E0'; x.fillRect(0, 0, c.width, c.height);
      if (o.check) { x.fillStyle = o.check; for (i = 0; i * cell < c.width; i += 2) x.fillRect(i * cell, 0, cell, c.height); for (i = 0; i * cell < c.height; i += 2) x.fillRect(0, i * cell, c.width, cell); }
      x.translate(c.width / 2, c.height / 2); x.lineJoin = x.lineCap = 'round';
      if (o.team) { x.fillStyle = 'rgba(255,79,121,0.42)'; x.fillRect(-HX * k, -HZ * k, HX * k, HZ * 2 * k); x.fillStyle = 'rgba(77,107,254,0.42)'; x.fillRect(0, -HZ * k, HX * k, HZ * 2 * k); }
      x.strokeStyle = '#FFF'; x.lineWidth = 10; x.strokeRect(-HX * k, -HZ * k, HX * 2 * k, HZ * 2 * k);
      if (o.paint) o.paint(x, k);
      var t = A.keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
      var top = new THREE.Mesh(new THREE.PlaneGeometry(CW * 2, CD * 2), K.lit({ map: t, roughness: 0.85 })); top.rotation.x = -PI / 2; top.receiveShadow = true; scene.add(top);
      var parts = [P(K.rbox(CW * 2 + 0.2, 0.46, CD * 2 + 0.2, 0.2, 2), '#8A5A33', [0, -0.26, 0])], loaf = o.rim || '#E3A45C';
      for (i = -1; i <= 1; i += 2) {
        parts.push(P(K.rbox(0.6, 0.7, HZ * 2 + 1.8, 0.27, 3), loaf, [i * (HX + 0.45), 0.28, 0]));
        parts.push(P(K.rbox(HX * 2 + 1.2, 0.7, 0.6, 0.27, 3), loaf, [0, 0.28, -(HZ + 0.45)]));
        parts.push(P(K.rbox(HX * 2 + 1.2, 0.3, 0.5, 0.13, 2), loaf, [0, 0.1, HZ + 0.45]));
        for (var j = 0; j < 5; j++) parts.push(P(K.rbox(0.64, 0.12, 0.3, 0.05, 1), '#FFD9A0', [i * (HX + 0.45), 0.63, -HZ * 0.8 + j * HZ * 0.4], [0, 0.6, 0]));
      }
      scene.add(K.build(parts, { outline: 0.05, cast: false }));
    }
    A.fx = K.fx(scene, { groundAt: o.fxGround || function () { return 0; }, max: 150 });

    /* камера: всё поле в кадре при любом окне */
    var cam = { dist: 40, asp: 0, cy: o.cy == null ? 0.8 : o.cy, tr: 0 }, pts = [], _v = new V3();
    [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { pts.push(new V3(a * (HX + 0.8), 0, b * (HZ + 0.7)), new V3(a * HX * (o.top || 0.9), o.h || 2.6, b * (HZ - 0.4))); }); });
    (o.fit || []).forEach(function (q) { pts.push(new V3(q[0], q[1], q[2])); });
    function place(d) { var cp = Math.cos(PITCH) * d; camera.position.set(Math.sin(YAW) * cp, cam.cy + Math.sin(PITCH) * d, Math.cos(YAW) * cp); camera.lookAt(0, cam.cy, 0); }
    A.cam = function (dt) {
      var asp = camera.aspect || 16 / 9;
      if (Math.abs(asp - cam.asp) > 0.001) {
        cam.asp = asp; var band = Math.max(1, (16 / 9) / asp), lo = 10, hi = 130;
        for (var it = 0; it < 22; it++) {
          var mid = (lo + hi) / 2, ok = true; place(mid); camera.updateMatrixWorld();
          for (var i = 0; i < pts.length; i++) { _v.copy(pts[i]).project(camera); if (Math.abs(_v.x) > 0.96 || _v.y > 0.78 / band || _v.y < -0.94 / band) { ok = false; break; } }
          if (ok) hi = mid; else lo = mid;
        }
        cam.dist = hi;
      }
      place(cam.dist);
      if (cam.tr > 0) { var s = cam.tr * cam.tr * 0.5, t = performance.now() / 1000; camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * s * 0.5; camera.position.y += (Math.sin(t * 59 + 1) + Math.sin(t * 37)) * s * 0.4; cam.tr = Math.max(0, cam.tr - dt * 2); }
    };
    A.shake = function (k) { cam.tr = Math.min(1, cam.tr + k); G.shake(k * 14); };

    /* желейки */
    var rings, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new V3(), _s = new V3();
    A.teams = o.team ? ZH.teams(G) : null; A.bump = [0, 0];
    A.side = function (t) { return t ? 1 : -1; };
    A.join = function (spot) {   // spot(p, i) → { x, z, face, y }
      var rg = A.keep(new THREE.RingGeometry(0.95, 1.3, 26)); rg.rotateX(-PI / 2);
      rings = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }), Math.max(1, G.players.length));
      rings.frustumCulled = false; rings.renderOrder = -1; rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(rings);
      G.players.forEach(function (p, i) {
        var d = p.data, s = spot(p, i); d.idx = i; p.score = 0;
        d.b = K.body({ r: A.R, x: s.x, y: (s.y || 0) + A.R, z: s.z, facing: s.face || 0, bounce: o.bounce || 0.1 }); d.b.tag = p;
        d.J = K.jelly(p.look, { r: A.R * 1.14, facing: s.face || 0 }); scene.add(d.J.group); d.J.spawn();
        d.emo = null; d.emoT = 0; d.stun = 0; d.hide = false; d.cd = 0;
        rings.setColorAt(i, K.color(o.team ? A.teams[d.team].col : p.color)); A.bodies.push(d.b);
      });
      if (o.team) A.teams.forEach(function (t, i) { var less = t.members.length < A.teams[1 - i].members.length; t.members.forEach(function (p, n) { p.data.n = n; p.data.k = less ? 1.1 : 1; }); });
      A.cam(0); A.anim(0);
    };
    A.inp = function (p) { return G.frozen || A.over ? ZERO : p.inp; };
    A.move = function (p, dt, m) {   // бег и прыжок; m — как у K.move. true — прыгнул
      var d = p.data, b = d.b, inp = A.inp(p); d.cd -= dt;
      if (d.stun > 0) { d.stun -= dt; if (b.grounded) { var f = Math.exp(-3 * dt); b.vx *= f; b.vz *= f; } return false; }
      if (K.move(b, inp, YAW, Object.assign({ dt: dt, speed: 9 * (d.k || 1), accel: 58, airAccel: 24, jump: 12.4 }, m))) {
        G.sfx('boing', { vol: 0.2, pitch: 1.15 + Math.random() * 0.2 }); A.fx.burst('dust', { x: b.x, y: b.y - A.R + 0.2, z: b.z }, { n: 4, power: 0.25 }); return true;
      }
      return false;
    };
    var CY = Math.cos(YAW), SY = Math.sin(YAW);
    A.aim = function (p, out) { var i = A.inp(p); out = out || {}; out.x = i.x * CY + i.y * SY; out.z = -i.x * SY + i.y * CY; out.l = Math.hypot(out.x, out.z); return out; };
    A.steer = function (p, x, z, k) {   // бот бежит к точке, возвращает расстояние
      var b = p.data.b, dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz);
      if (l < 0.3) { p.inp.x = p.inp.y = 0; return l; }
      var s = Math.min(1, l / 1.1) * (k == null ? 1 : k) / l; dx *= s; dz *= s;
      p.inp.x = dx * CY - dz * SY; p.inp.y = dx * SY + dz * CY; return l;
    };
    A.point = function (p, x, z) { var b = p.data.b, dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; p.inp.x = dx * CY - dz * SY; p.inp.y = dx * SY + dz * CY; };
    A.anim = function (dt) {
      for (var i = 0; i < G.players.length; i++) {
        var p = G.players[i], d = p.data, b = d.b; if (!d.J) continue;
        d.J.group.visible = !d.hide;
        var gy = o.groundAt ? o.groundAt(b.x, b.z) : 0;
        d.J.update(dt, { x: b.x, y: b.y - A.R + (d.lift || 0), z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, grounded: b.grounded, facing: b.facing, ground: d.ground != null ? d.ground : gy == null ? -50 : gy });
        if (d.hide || gy == null || d.noRing) _m.compose(_p.set(0, -999, 0), _q.identity(), _s.set(1, 1, 1)); else _m.compose(_p.set(b.x, gy + 0.05, b.z), _q.identity(), _s.set(1, 1, 1));
        rings.setMatrixAt(i, _m);
        if (d.emoT > 0 && (d.emoT -= dt) <= 0) d.emo = null;
      }
      rings.instanceMatrix.needsUpdate = true;
      for (i = 0; i < 2; i++) A.bump[i] = Math.max(0, A.bump[i] - dt * 1.6);
      A.clock += dt; A.fx.update(dt);
      if (sT > 0 && (sT -= dt) <= 0) A.say0('');
    };
    var sT = 0, _v2 = new V3();
    A.say0 = function (s, t) { if (s !== A.status0) { A.status0 = s; G.status(s); } sT = t || 0; };
    A.say = function (p, s, t) { p.data.emo = s; p.data.emoT = t || 1.1; };
    A.pop = function (s, x, y, z, col, size) { var r = T3.project(_v2.set(x, y, z)); if (r.visible !== false) G.popup(s, r.x, r.y, col, size); };
    A.disc = function (hex, op, r0, r1) {   // плоская метка на полу
      var g = A.keep(r0 ? new THREE.RingGeometry(r0, r1, 30) : new THREE.CircleGeometry(r1 || 1, 26)); g.rotateX(-PI / 2);
      var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: K.color(hex), transparent: true, opacity: op, depthWrite: false, toneMapped: false })); m.position.y = -999; m.renderOrder = -2; scene.add(m); return m;
    };
    A.goal = function (t, n, who) {   // очки команде
      A.teams[t].score += n; A.bump[t] = 1; if (who) who.score += n;
      A.teams[t].members.forEach(function (p) { if (!p.data.hide) p.data.J.celebrate(); });
    };
    A.finish = function () {
      if (A.over) return; A.over = true; A.say0('');
      if (o.team) { var a = A.teams[0], b = A.teams[1]; A.win = a.score === b.score ? -1 : a.score > b.score ? 0 : 1; G.finish(A.win < 0 ? [a.members.concat(b.members)] : [A.teams[A.win].members.slice(), A.teams[1 - A.win].members.slice()].filter(function (g) { return g.length; })); }
      else G.finish();
    };
    var cT = 0;
    A.idle = function (dt) {   // заставка и итоги: стоят, смотрят в камеру, победители радуются
      A.bodies.forEach(function (b) { var f = Math.exp(-5 * dt); b.vx *= f; b.vz *= f; });
      G.players.forEach(function (p) { if (!A.over) p.data.J.lookAt(camera.position); else if (cT <= 0 && (A.win === -1 || A.win == null ? p.place === 1 || A.win === -1 : p.data.team === A.win) && Math.random() < 0.6) p.data.J.celebrate(); });
      if (A.over && (cT -= dt) < -0.02) { cT = 1.2; if (A.win >= 0) for (var i = -1; i <= 1; i++) A.fx.burst('confetti', { x: i * HX * 0.5, y: 5, z: 0 }, { n: 16, colors: [A.teams[A.win].col, '#FFFFFF', '#FFD23F'] }); }
    };
    A.draw = function (ctx, extra) {
      var D = G.draw, tags = [], i, p, d, r; ctx.font = '21px Pangolin, cursive';
      for (i = 0; i < G.players.length; i++) { p = G.players[i]; d = p.data; if (!d.J || d.hide) continue; d.J.top(_v); _v.y += d.tagUp || 0; r = T3.project(_v); if (r.visible === false) continue; tags.push({ p: p, x: r.x, y: r.y - 4, w: Math.max(56, ctx.measureText(p.name).width + 12), h: 28 }); }
      K.declutter(tags, { gap: 2 });
      for (i = 0; i < tags.length; i++) {
        p = tags[i].p; d = p.data; var x = tags[i].x + tags[i].dx, y = tags[i].y + tags[i].dy - 12;
        D.text(ctx, p.name, x, y, { size: 21, font: 'hand', color: '#FFFFFF', outline: 6, outlineColor: o.team ? (d.team ? '#2A3AA8' : '#A8204A') : G.INK });
        if (extra) extra(ctx, p, x, y);
        if (d.emo) { ctx.font = '22px Pangolin, cursive'; var tw = ctx.measureText(d.emo).width + 22; ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x - tw / 2, y - 48, tw, 32, 14); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke(); D.text(ctx, d.emo, x, y - 32, { size: 22, font: 'hand' }); }
      }
      if (o.team) ZH.teamScore(G, ctx, A.teams, A.bump);
    };
    A.destroy = function () {
      try { A.fx.dispose && A.fx.dispose(); } catch (e) { /* */ }
      scene.traverse(function (q) { if (q.isLight && q.dispose) q.dispose(); }); K.dispose(scene);
      own.forEach(function (q) { try { q.dispose(); } catch (e) { /* */ } });
      G.players.forEach(function (p) { if (p.data) { p.data.J = null; p.data.b = null; } }); A.bodies.length = 0;
    };
    return A;
  };
  // ягода-мяч с личиком: общая для вышибал и баскетбола
  K.berryBall = function (A, col, r) {
    var THREE = A.THREE, P = K.part, parts = [P(new THREE.SphereGeometry(r, 20, 14), col, [0, 0, 0])], i;
    for (i = 0; i < 5; i++) parts.push(P(new THREE.ConeGeometry(r * 0.2, r * 0.55, 6), '#5DB544', [Math.cos(i * TAU / 5) * r * 0.3, r * 0.98, Math.sin(i * TAU / 5) * r * 0.3], [Math.sin(i * TAU / 5) * 1.1, 0, -Math.cos(i * TAU / 5) * 1.1]));
    for (i = -1; i <= 1; i += 2) { parts.push(P(new THREE.SphereGeometry(r * 0.15, 8, 6), '#2B1A3D', [i * r * 0.36, r * 0.15, r * 0.9])); parts.push(P(new THREE.SphereGeometry(r * 0.06, 6, 5), '#FFFFFF', [i * r * 0.36 - r * 0.04, r * 0.22, r * 1.01])); }
    var m = K.build(parts, { shiny: true, outline: 0.06 }); A.scene.add(m); return m;
  };
  void clamp;
})();
