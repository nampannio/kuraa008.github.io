/* ЖЕЛЕЙКИ — 3D-мини-игра «Кухонный картинг» (id 'kart').
   Желейки в машинках-маслёнках и тёрках гоняют по трассе на разделочной доске: кто больше проехал за 80 с, тот и победил.
   Джойстик — куда ехать · «А» — прыжок (с поворотом — занос с ускорением) · «Б» — предмет из баночки: капля масла назад или перец.
   Где нет бортика — можно слететь в варенье, через секунду вернёшься. Карты: 'ring' Кольцо, 'eight' Восьмёрка. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = { ring: { name: 'Кольцо' }, eight: { name: 'Восьмёрка' } };
  var TIME = 80, KR = 0.9, N = 240, SPEED = 10.5;
  var LINES = { hit: ['Ой, скользко!', 'Кружусь!', 'Маслооо!'], fall: ['В варенье!', 'Буль!', 'Сладко…'], boost: ['Вжух!', 'Перчик!', 'Газу!'] };
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function angDiff(a, b) { var d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; }

  ZH.registerGame({
    id: 'kart', dim: '3d',
    name: 'Кухонный картинг',
    goal: 'Гони по разделочной доске! Кто проедет больше кругов — победил. Баночки на трассе дают масло или перец.',
    controls: 'Джойстик — куда ехать · «А» — прыжок (в повороте даёт ускорение) · «Б» — бросить масло или съесть перец',
    pad: { layout: 'move', a: 'Прыжок', b: 'Предмет' },
    time: TIME, elimination: false, showScores: false,
    maps: [{ id: 'ring', name: MAPS.ring.name }, { id: 'eight', name: MAPS.eight.name }],

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.65 : G.level;
      var map = G.map === 'eight' ? 'eight' : 'ring';
      var Z = G.roomy || 1;
      var HX = 15 * Z, HZ = 8.6 * Z, TW = 2.6 + (Z - 1) * 1.6;

      /* ---------------- осевая линия трассы ---------------- */
      var px = new Float32Array(N), pz = new Float32Array(N), tx = new Float32Array(N), tz = new Float32Array(N);
      var LEN = 0;
      (function () {
        var a = HX - TW - 1.7, b = HZ - TW - 1.5, raw = [], i, M = 1200;
        for (i = 0; i <= M; i++) {
          var t = i / M * TAU, c = Math.cos(t), s = Math.sin(t);
          if (map === 'eight') raw.push([a * Math.sin(t), b * Math.sin(2 * t)]);
          else raw.push([a * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 0.55), b * (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), 0.55)]);
        }
        var acc = [0];
        for (i = 1; i <= M; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
        LEN = acc[M];
        var j = 0;
        for (i = 0; i < N; i++) {
          var want = i / N * LEN;
          while (acc[j + 1] < want) j++;
          var k = (want - acc[j]) / (acc[j + 1] - acc[j] || 1);
          px[i] = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * k; pz[i] = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * k;
        }
        for (i = 0; i < N; i++) {
          var dx = px[(i + 1) % N] - px[(i + N - 1) % N], dz = pz[(i + 1) % N] - pz[(i + N - 1) % N], l = Math.hypot(dx, dz) || 1;
          tx[i] = dx / l; tz[i] = dz / l;
        }
      })();
      var SEG = LEN / N;
      // открытые участки без бортика: слетишь — искупаешься. side: +1 — правый край по ходу, -1 — левый
      var gaps = map === 'eight'
        ? [{ i: Math.round(N * 0.25), w: 10, side: 0 }, { i: Math.round(N * 0.75), w: 10, side: 0 }]
        : [{ i: Math.round(N * 0.25), w: 13, side: 0 }, { i: Math.round(N * 0.75), w: 13, side: 0 }];
      gaps.forEach(function (g) {   // наружная сторона поворота
        var i = g.i, nx = -tz[i], nz = tx[i];
        g.side = (nx * px[i] + nz * pz[i]) > 0 ? 1 : -1;
      });
      function inGap(i, side) {
        for (var k = 0; k < gaps.length; k++) {
          var g = gaps[k], d = Math.abs(i - g.i); d = Math.min(d, N - d);
          if (d <= g.w && side === g.side) return true;
        }
        return false;
      }

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 4, mapSize: 768, fog: false, fov: 38 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);
      var own = [];
      function keep(x) { own.push(x); return x; }
      var room = K.kitchenRoom({ w: HX * 2 + 20, d: HZ * 2 + 13, h: 16 }); room.position.y = -0.6; scene.add(room);
      room.traverse(function (o) { if (o.isMesh) o.receiveShadow = false; });   // пол под доской — без теней, дешевле

      // доска с нарисованной трассой
      (function () {
        var c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * HZ / HX);
        var x = c.getContext('2d'), W = c.width, H = c.height, k = W / (HX * 2), i;
        var X = function (v) { return W / 2 + v * k; }, Y = function (v) { return H / 2 + v * k; };
        x.fillStyle = '#E9B36E'; x.fillRect(0, 0, W, H);
        x.strokeStyle = 'rgba(160,100,50,0.28)'; x.lineWidth = 4;
        for (i = 0; i < 60; i++) { var sy = Math.random() * H, sx = Math.random() * W; x.beginPath(); x.moveTo(sx, sy); x.bezierCurveTo(sx + 60, sy - 7, sx + 110, sy + 7, sx + 190, sy); x.stroke(); }
        function path() { x.beginPath(); for (i = 0; i <= N; i++) x[i ? 'lineTo' : 'moveTo'](X(px[i % N]), Y(pz[i % N])); }
        // варенье за открытыми краями
        gaps.forEach(function (g) {
          x.beginPath();
          for (var q = -g.w - 3; q <= g.w + 3; q++) { var j = (g.i + q + N) % N, o = g.side * (TW + 0.8); x[q === -g.w - 3 ? 'moveTo' : 'lineTo'](X(px[j] - tz[j] * o), Y(pz[j] + tx[j] * o)); }
          x.lineCap = 'round'; x.lineJoin = 'round';
          x.strokeStyle = '#2B1A3D'; x.lineWidth = 1.6 * k + 10; x.stroke();
          x.strokeStyle = '#E5283E'; x.lineWidth = 1.6 * k; x.stroke();
          x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = 0.4 * k; x.stroke();
        });
        x.lineJoin = 'round'; x.lineCap = 'round';
        path(); x.strokeStyle = '#2B1A3D'; x.lineWidth = TW * 2 * k + 12; x.stroke();
        path(); x.strokeStyle = '#A8705A'; x.lineWidth = TW * 2 * k; x.stroke();
        path(); x.strokeStyle = '#FFE9C4'; x.lineWidth = 6; x.setLineDash([26, 30]); x.stroke(); x.setLineDash([]);
        // стрелки по ходу и клетчатый старт
        x.strokeStyle = '#FFD23F'; x.lineWidth = 10;
        for (i = 20; i < N; i += 30) {
          var ax = X(px[i]), ay = Y(pz[i]), a = Math.atan2(tz[i], tx[i]);
          x.save(); x.translate(ax, ay); x.rotate(a); x.beginPath(); x.moveTo(-14, -20); x.lineTo(10, 0); x.lineTo(-14, 20); x.stroke(); x.restore();
        }
        x.save(); x.translate(X(px[0]), Y(pz[0])); x.rotate(Math.atan2(tz[0], tx[0]));
        var cell = TW * 2 * k / 8;
        for (i = 0; i < 8; i++) for (var j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#2B1A3D' : '#FFFFFF'; x.fillRect((j - 1) * cell, -TW * k + i * cell, cell, cell); }
        x.restore();
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        var top = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), K.lit({ map: t, roughness: 0.75, metalness: 0 }));
        top.rotation.x = -PI / 2; top.position.y = 0.012; top.receiveShadow = true; scene.add(top);
        scene.add(K.build([
          P(K.rbox(HX * 2 + 0.9, 0.6, HZ * 2 + 0.9, 0.28, 3), '#C98B55', [0, -0.31, 0]),
          P(K.rbox(3.2, 0.5, 4, 0.22, 2), '#C98B55', [HX + 1.6, -0.34, 0]),
          P(new THREE.CylinderGeometry(0.55, 0.55, 0.56, 18), '#8A5A33', [HX + 2.2, -0.33, 0]),
        ], { outline: 0.06, receive: false }));
      })();

      // бортики-карамельки: два InstancedMesh (красный и белый)
      (function () {
        var spots = [[], []], i, s;
        for (i = 0; i < N; i += 3) for (s = -1; s <= 1; s += 2) {
          if (inGap(i, s)) continue;
          var o = s * (TW + 0.28), x = px[i] - tz[i] * o, z = pz[i] + tx[i] * o, clash = false;
          for (var j = 0; j < N; j += 2) { var d = Math.abs(i - j); d = Math.min(d, N - d); if (d > 24 && Math.hypot(px[j] - x, pz[j] - z) < TW + 0.5) { clash = true; break; } }
          if (!clash) spots[((i / 3) | 0) % 2].push([x, z, Math.atan2(-tz[i], tx[i])]);
        }
        var geo = K.rbox(SEG * 3 * 0.92, 0.42, 0.46, 0.18, 2);
        var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), one = new V3(1, 1, 1), p3 = new V3();
        ['#FF4F79', '#FFFFFF'].forEach(function (col, n) {
          var im = new THREE.InstancedMesh(geo, K.mat(col, { rough: 0.45 }), spots[n].length);
          spots[n].forEach(function (v, k) { m4.compose(p3.set(v[0], 0.22, v[1]), q.setFromAxisAngle(up, v[2]), one); im.setMatrixAt(k, m4); });
          im.castShadow = false; im.receiveShadow = false; scene.add(im);
        });
      })();

      // угощения внутри трассы — чтобы середина не пустовала
      (function () {
        function put(o, x, z, s) { o.position.set(x, 0, z); if (s) o.scale.setScalar(s); scene.add(o); }
        var a = HX - TW - 1.7, b = HZ - TW - 1.5;
        if (map === 'ring') {
          put(K.plate(3), 0, 0); put(K.cake(2, 1.7), 0, 0);
          put(K.donut('#FF6F91'), -a * 0.5, 0.4, 1.3); put(K.cup(), a * 0.5, -0.3, 1.1);
        } else {
          put(K.cake(1.3, 1.1), -a * 0.52, 0); put(K.donut('#9B5DE5'), a * 0.52, 0, 1.3);
          put(K.cookie({ r: 1 }), 0, -b * 0.85); put(K.jar('#E5283E'), 0, b * 0.8, 0.8);
        }
      })();

      /* ---------------- предметы на трассе ---------------- */
      var BOXN = 8, boxes = [];
      for (var bi = 0; bi < BOXN; bi++) {
        var si = Math.round((bi + 0.6) * N / BOXN) % N, off = ((bi % 3) - 1) * TW * 0.55;
        boxes.push({ x: px[si] - tz[si] * off, z: pz[si] + tx[si] * off, wait: 0 });
      }
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p3 = new V3(), _s3 = new V3(), _v = new V3(), _v2 = new V3();
      var jarG = (function () {
        var m = K.build([
          P(new THREE.CylinderGeometry(0.46, 0.46, 0.75, 12), '#FFD23F', [0, 0, 0]),
          P(new THREE.CylinderGeometry(0.52, 0.52, 0.22, 12), '#D7263D', [0, 0.48, 0]),
          P(K.rbox(0.5, 0.3, 0.06, 0.03, 1), '#FFF8E7', [0, 0, 0.46]),
        ], { outline: false });
        return keep(m.geometry);
      })();
      var jarMat = keep(K.lit({ vertexColors: true, roughness: 0.25 }));
      var iJar = new THREE.InstancedMesh(jarG, jarMat, BOXN); iJar.frustumCulled = false; scene.add(iJar);
      var inkMat = keep(new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), side: THREE.BackSide, toneMapped: false }));
      var iJarO = new THREE.InstancedMesh(jarG, inkMat, BOXN); iJarO.frustumCulled = false; scene.add(iJarO);

      var OILN = 16, oils = [];
      var oilG = keep(new THREE.CylinderGeometry(1, 1.12, 0.09, 18));
      var oilMat = keep(K.lit({ color: K.color('#FFC400'), roughness: 0.12 }));
      var iOil = new THREE.InstancedMesh(oilG, oilMat, OILN); iOil.count = 0; iOil.frustumCulled = false; scene.add(iOil);

      var ringG = new THREE.RingGeometry(1.05, 1.42, 26); ringG.rotateX(-PI / 2);
      var ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
      var iRing = new THREE.InstancedMesh(ringG, ringMat, G.players.length); iRing.frustumCulled = false; scene.add(iRing);

      var fx = K.fx(scene, { groundAt: function () { return 0.05; }, max: 140 });

      /* ---------------- камера ---------------- */
      var PITCH = 0.98, camC = new V3(0, 0, 0.8), trauma = 0;
      function camUpdate(dt) {
        var tf = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9;
        var dist = Math.max((HX + 4.2) / (tf * asp), (HZ * 0.84 + 2.4) / (tf * Math.min(1, asp / (16 / 9))));
        camera.position.set(0, Math.sin(PITCH) * dist, camC.z + Math.cos(PITCH) * dist);
        if (trauma > 0) {
          var t = performance.now() / 1000, s = trauma * trauma * 0.6;
          camera.position.x += Math.sin(t * 61) * s; camera.position.z += Math.sin(t * 47) * s;
          trauma = Math.max(0, trauma - dt * 1.8);
        }
        camera.lookAt(camC);
      }

      /* ---------------- машинки ---------------- */
      function kartMesh(color, kind) {
        var parts = [];
        if (kind === 0) {   // маслёнка
          parts.push(P(K.rbox(1.7, 0.5, 2.3, 0.24, 3), '#FFFFFF', [0, 0.48, 0]));
          parts.push(P(K.rbox(1.82, 0.24, 2.42, 0.11, 2), color, [0, 0.33, 0]));
          parts.push(P(K.rbox(1.15, 0.45, 0.55, 0.18, 2), color, [0, 0.82, -0.82]));
          parts.push(P(K.rbox(0.85, 0.28, 0.45, 0.1, 2), '#FFE14D', [0, 0.82, 0.82]));
        } else {   // тёрка
          parts.push(P(K.rbox(1.7, 0.55, 2.3, 0.16, 3), '#C9D6E2', [0, 0.5, 0]));
          parts.push(P(K.rbox(1.82, 0.18, 2.42, 0.08, 2), color, [0, 0.29, 0]));
          for (var h = 0; h < 6; h++) parts.push(P(new THREE.SphereGeometry(0.1, 6, 5), '#5E6478', [h % 2 ? 0.86 : -0.86, 0.55, -0.7 + ((h / 2) | 0) * 0.7], null, [0.5, 1, 1]));
          parts.push(P(new THREE.TorusGeometry(0.46, 0.14, 8, 18, PI), color, [0, 0.72, -0.95]));
          parts.push(P(K.rbox(1.2, 0.22, 0.34, 0.1, 2), color, [0, 0.85, 0.95]));
        }
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
          parts.push(P(new THREE.CylinderGeometry(0.38, 0.38, 0.34, 12), '#3A2A52', [s[0] * 0.95, 0.36, s[1] * 0.78], [0, 0, PI / 2]));
          parts.push(P(new THREE.CylinderGeometry(0.15, 0.15, 0.38, 8), '#FFF4D8', [s[0] * 0.95, 0.36, s[1] * 0.78], [0, 0, PI / 2]));
        });
        var m = K.build(parts, { shiny: true, outline: 0.06 });
        m.rotation.order = 'YXZ';
        return m;
      }

      G.kartDbg = { falls: 0 };
      var bodies = [], greeted = false, final = false, over = false, statusT = 0, leftTick = 99, celebT = 0, winner = null;
      var ITEMS = { oil: 'масло', pepper: 'перец' };
      function setStatus(s, t) { G.status(s); statusT = t || 2; }
      function say(p, s) { p.data.emo = s; p.data.emoT = 1.1; }

      function nearest(d, b) {
        var best = d.i, bd = 1e9;
        for (var q = -8; q <= 14; q++) {
          var j = (d.i + q + N) % N, e = (px[j] - b.x) * (px[j] - b.x) + (pz[j] - b.z) * (pz[j] - b.z);
          if (e < bd) { bd = e; best = j; }
        }
        return best;
      }
      function place(p, i, lane) {
        var d = p.data, b = d.b;
        d.i = i; b.x = px[i] - tz[i] * lane; b.z = pz[i] + tx[i] * lane; b.y = 0; b.vx = b.vz = b.vy = 0;
        d.h = Math.atan2(tx[i], tz[i]); d.speed = 0; d.fall = 0; d.spin = 0;
      }
      function fall(p, side) {
        var d = p.data, b = d.b;
        G.kartDbg.falls++;
        d.fall = 1.1; b.vy = 3; d.boost = 0;
        say(p, pick(LINES.fall));
        G.sfx('splat', { vol: 0.6, pitch: 0.8 }); G.buzz(p, 200); trauma = Math.min(1, trauma + 0.3);
        fx.burst('drops', { x: b.x, y: 0.4, z: b.z }, { color: '#D7263D', n: 18, power: 0.8 });
        b.x += -tz[d.i] * side * 0.8; b.z += tx[d.i] * side * 0.8;
      }

      function control(p, dt) {
        var d = p.data, b = d.b, inp = G.frozen ? ZERO : p.inp;
        d.hopCd -= dt; d.oilSafe -= dt;
        if (d.fall > 0) {
          d.fall -= dt; b.vy -= 18 * dt; b.y = Math.max(-0.3, b.y + b.vy * dt);   // тонет по колёса, но остаётся на виду
           b.x = clamp(b.x + b.vx * dt * 0.3, -HX + 0.5, HX - 0.5); b.z = clamp(b.z + b.vz * dt * 0.3, -HZ + 0.5, HZ - 0.5);
          if (d.fall <= 0) { place(p, d.i, 0); b.y = 2.5; d.safe = 1; G.sfx('pop', { vol: 0.4 }); fx.burst('ring', { x: b.x, y: 0.1, z: b.z }, { color: p.color, radius: 2.2 }); }
          return;
        }
        var mag = Math.min(1, Math.hypot(inp.x, inp.y)), diff = 0;
        if (d.spin > 0) { d.spin -= dt; mag = 0; }
        else if (mag > 0.25) {
          var want = Math.atan2(inp.x, inp.y);
          diff = angDiff(want, d.h);
          var rate = 4.6 * dt;
          d.h += clamp(diff, -rate, rate);
        }
        // отстающих подгоняет ветерок, чтобы гонка не разваливалась
        var rub = 1 + clamp((lead - d.prog) / N * 0.35, 0, 0.14);
        var max = SPEED * rub * (d.boost > 0 ? 1.45 : 1) * (final ? 1.12 : 1) * d.topK;
        var target = mag > 0.25 ? max * (0.45 + 0.55 * Math.max(0, Math.cos(diff))) : (d.boost > 0 ? max : 0);
        d.speed += clamp(target - d.speed, -(mag > 0.25 ? 16 : 9) * dt, (d.boost > 0 ? 40 : 14) * dt);
        d.boost -= dt; d.safe -= dt;
        var grip = d.spin > 0 ? 0.8 : (b.y > 0.02 ? 2 : 7), g = 1 - Math.exp(-grip * dt);
        b.vx += (Math.sin(d.h) * d.speed - b.vx) * g; b.vz += (Math.cos(d.h) * d.speed - b.vz) * g;
        b.x += b.vx * dt; b.z += b.vz * dt;
        if (inp.aPressed && d.hopCd <= 0 && b.y <= 0.001 && d.spin <= 0) {
          b.vy = 7.5; d.hopCd = 1.5; d.drift = Math.abs(diff) > 0.35;
          G.sfx('boing', { vol: 0.25, pitch: 1.2 });
        }
        if (b.y > 0 || b.vy > 0) {
          b.vy -= 30 * dt; b.y += b.vy * dt;
          if (Math.abs(diff) > 0.35) d.drift = true;
          if (b.y <= 0) {
            b.y = 0; b.vy = 0;
            if (d.hopCd > 0.5) {
              d.boost = Math.max(d.boost, d.drift ? 0.85 : 0.3);
              fx.burst(d.drift ? 'stars' : 'dust', { x: b.x, y: 0.3, z: b.z }, { n: d.drift ? 5 : 6, power: 0.5, color: p.color });
              if (d.drift) G.sfx('whoosh', { vol: 0.35, pitch: 1.4 });
              d.J.squash(0.6);
            }
          }
        }
        if (inp.bPressed && d.item) useItem(p);
        // где мы на трассе
        var j = nearest(d, b), dj = j - d.i;
        if (dj > N / 2) dj -= N; else if (dj < -N / 2) dj += N;
        d.i = j; d.prog += dj;
        var ox = b.x - px[j], oz = b.z - pz[j], lat = -ox * tz[j] + oz * tx[j], side = lat > 0 ? 1 : -1, lim = TW - KR * 0.85;
        if (Math.abs(lat) > lim) {
          if (inGap(j, side)) { if (Math.abs(lat) > TW + 0.55 && b.y <= 0.05) fall(p, side); }
          else {
            var push = (Math.abs(lat) - lim) * side; b.x -= -tz[j] * push; b.z -= tx[j] * push;
            var vn = (-b.vx * tz[j] + b.vz * tx[j]) * side;
            if (vn > 0) {
              b.vx -= -tz[j] * side * vn * 1.3; b.vz -= tx[j] * side * vn * 1.3; d.speed *= 1 - Math.min(0.3, vn * 0.025);
              if (vn > 5) { d.J.poke(tz[j] * side, -tx[j] * side, 0.6); G.sfx('bump', { vol: 0.25 }); fx.burst('dust', { x: b.x, y: 0.4, z: b.z }, { n: 4, power: 0.5 }); }
            }
          }
        }
        if (Math.abs(b.x) > HX - 0.5) b.x = clamp(b.x, -HX + 0.5, HX - 0.5);
        if (Math.abs(b.z) > HZ - 0.5) b.z = clamp(b.z, -HZ + 0.5, HZ - 0.5);
        if (d.boost > 0 && Math.random() < dt * 30) fx.burst('dust', { x: b.x - Math.sin(d.h) * 1.3, y: 0.4, z: b.z - Math.cos(d.h) * 1.3 }, { n: 1, power: 0.3 });
      }

      function useItem(p) {
        var d = p.data, b = d.b;
        if (d.item === 'oil') {
          if (oils.length >= OILN) oils.shift();
          oils.push({ x: b.x - Math.sin(d.h) * 2, z: b.z - Math.cos(d.h) * 2, t: 14, owner: p });
          G.sfx('plop', { vol: 0.6 });
        } else {
          d.boost = 1.8; say(p, pick(LINES.boost));
          G.sfx('sizzle', { vol: 0.5 }); G.sfx('whoosh', { vol: 0.5 });
          fx.burst('confetti', { x: b.x, y: 1.6, z: b.z }, { n: 12, colors: ['#E5283E', '#FF8A2B', '#FFD23F'] });
        }
        d.item = null;
      }

      function hazards(dt, live) {
        var i, k, p, d, b;
        for (i = oils.length - 1; i >= 0; i--) {
          var o = oils[i]; o.t -= dt;
          if (o.t <= 0) { oils.splice(i, 1); continue; }
          if (!live) continue;
          for (k = 0; k < G.players.length; k++) {
            p = G.players[k]; d = p.data; b = d.b;
            if (d.fall > 0 || d.safe > 0 || b.y > 0.25 || (o.owner === p && o.t > 13) || Math.hypot(b.x - o.x, b.z - o.z) > 1.5) continue;
            d.spin = 0.9; d.safe = 1.6; d.boost = 0; say(p, pick(LINES.hit));
            d.J.hit(0.7); G.sfx('wobble', { vol: 0.6 }); G.buzz(p, 180);
            fx.burst('drops', { x: b.x, y: 0.6, z: b.z }, { color: '#FFD23F', n: 12, power: 0.6 });
            oils.splice(i, 1); break;
          }
        }
        for (i = 0; i < boxes.length; i++) {
          var q = boxes[i];
          if (q.wait > 0) { q.wait -= dt; continue; }
          if (!live) continue;
          for (k = 0; k < G.players.length; k++) {
            p = G.players[k]; d = p.data; b = d.b;
            if (d.item || d.fall > 0 || Math.hypot(b.x - q.x, b.z - q.z) > 1.55) continue;
            d.item = Math.random() < 0.35 + clamp((lead - d.prog) / N, 0, 0.45) ? 'pepper' : 'oil';
            d.hold = 0; q.wait = final ? 2 : 3.5;
            G.sfx('coin', { vol: 0.45 }); fx.burst('stars', { x: q.x, y: 1.2, z: q.z }, { n: 5, power: 0.5 });
            break;
          }
        }
        // машинки толкаются
        for (i = 0; i < bodies.length; i++) for (k = i + 1; k < bodies.length; k++) {
          var a = bodies[i], c = bodies[k], dx = c.x - a.x, dz = c.z - a.z, dist = Math.hypot(dx, dz);
          if (dist >= KR * 2.1 || dist < 1e-4 || Math.abs(c.y - a.y) > 0.9 || a.tag.data.fall > 0 || c.tag.data.fall > 0) continue;
          var nx = dx / dist, nz = dz / dist, pen = (KR * 2.1 - dist) * 0.5;
          a.x -= nx * pen; a.z -= nz * pen; c.x += nx * pen; c.z += nz * pen;
          var rv = (c.vx - a.vx) * nx + (c.vz - a.vz) * nz;
          if (rv < 0) {
            var j = -rv * 0.7; a.vx -= nx * j; a.vz -= nz * j; c.vx += nx * j; c.vz += nz * j;
            if (rv < -5) { a.tag.data.J.poke(-nx, -nz, 0.5); c.tag.data.J.poke(nx, nz, 0.5); G.sfx('bump', { vol: 0.3 }); G.buzz(a.tag, 50); G.buzz(c.tag, 50); }
          }
        }
      }

      /* ---------------- боты ---------------- */
      function bot(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        if (!b) return;
        inp.a = false; inp.b = false;
        d.think -= dt;
        if (d.think <= 0) { d.think = 0.5 + Math.random(); d.lane = rnd(-0.6, 0.6) * TW; d.err = rnd(-1, 1) * (1 - LV) * 0.45; }
        var look = Math.round((2.6 + d.speed * 0.2) / SEG), j = (d.i + look) % N, lane = d.lane;
        // возле открытого края держимся от него подальше
        if (inGap(j, 1)) lane = Math.min(lane, -TW * 0.1 * LV);
        if (inGap(j, -1)) lane = Math.max(lane, TW * 0.1 * LV);
        // за баночкой, если пусто; объехать масло
        var k;
        if (!d.item) for (k = 0; k < boxes.length; k++) {
          var q = boxes[k]; if (q.wait > 0) continue;
          var ex = q.x - b.x, ez = q.z - b.z, e = Math.hypot(ex, ez);
          if (e < 7 && ex * tx[d.i] + ez * tz[d.i] > 0) { lane = -(q.x - px[j]) * tz[j] + (q.z - pz[j]) * tx[j]; lane = clamp(lane, -TW * 0.6, TW * 0.6); }
        }
        var gx = px[j] - tz[j] * lane, gz = pz[j] + tx[j] * lane;
        for (k = 0; k < oils.length; k++) {
          var o = oils[k], ox = o.x - b.x, oz = o.z - b.z, od = Math.hypot(ox, oz);
          if (od < 4.5 && ox * Math.sin(d.h) + oz * Math.cos(d.h) > 0 && Math.random() < 0.3 + LV * 0.7 && od < 3 && b.y === 0 && d.hopCd <= 0) inp.a = true;
        }
        var dx = gx - b.x, dz = gz - b.z, l = Math.hypot(dx, dz) || 1, c = Math.cos(d.err), s = Math.sin(d.err);
        inp.x = (dx * c - dz * s) / l; inp.y = (dx * s + dz * c) / l;
        var turn = Math.abs(angDiff(Math.atan2(inp.x, inp.y), d.h));
        if (turn > 0.45 && d.hopCd <= 0 && Math.random() < dt * (0.4 + LV * 3)) inp.a = true;
        if (d.item) {
          d.hold += dt;
          if (d.item === 'pepper') { if (d.hold > 0.4 && turn < 0.3) inp.b = true; }
          else {
            var behind = false;
            for (k = 0; k < bodies.length; k++) { var v = bodies[k]; if (v === b) continue; var vx = v.x - b.x, vz = v.z - b.z; if (Math.hypot(vx, vz) < 6 && vx * Math.sin(d.h) + vz * Math.cos(d.h) < -1) behind = true; }
            if ((behind && d.hold > 0.6 * (1.5 - LV)) || d.hold > 6) inp.b = true;
          }
        }
      }

      /* ---------------- кадр ---------------- */
      var lead = 0, time = 0;
      function sync(dt) {
        var i, p, d, b;
        time += dt;
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; b = d.b;
          var vis = d.fall > 0 ? Math.max(0.1, d.fall) : 1;
          var yaw = d.h + (d.spin > 0 ? d.spin * 14 : 0);
          d.kart.position.set(b.x, b.y, b.z);
          d.kart.rotation.set(d.fall > 0 ? (1.1 - d.fall) * 2 : -Math.min(0.25, b.y * 0.2), yaw, clamp(angDiff(Math.atan2(b.vx, b.vz), d.h), -0.5, 0.5) * (d.speed > 3 ? 0.35 : 0));
          d.kart.scale.setScalar(vis < 1 ? 0.4 + vis * 0.6 : 1);
          d.J.group.scale.setScalar(vis < 1 ? 0.4 + vis * 0.6 : 1);
          d.J.update(dt, { x: b.x, y: b.y + 0.66, z: b.z, vx: b.vx * 0.5, vy: b.vy, vz: b.vz * 0.5, grounded: b.y <= 0.001, facing: yaw, ground: null });
          if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
          var rs = d.fall > 0 ? 0.001 : (d.boost > 0 ? 1.2 + Math.sin(time * 30) * 0.1 : 1);
          _m4.compose(_p3.set(b.x, 0.06 + i * 0.002, b.z), _q.identity(), _s3.set(rs, 1, rs)); iRing.setMatrixAt(i, _m4);
        }
        iRing.instanceMatrix.needsUpdate = true;
        for (i = 0; i < boxes.length; i++) {
          var q = boxes[i], s = q.wait > 0 ? 0.001 : 1;
          _q.setFromEuler(_e.set(0.15, time * 1.8 + i, 0));
          _m4.compose(_p3.set(q.x, 0.85 + Math.sin(time * 3 + i) * 0.18, q.z), _q, _s3.setScalar(s)); iJar.setMatrixAt(i, _m4);
          _m4.compose(_p3, _q, _s3.setScalar(s * 1.13)); iJarO.setMatrixAt(i, _m4);
        }
        iJar.instanceMatrix.needsUpdate = iJarO.instanceMatrix.needsUpdate = true;
        for (i = 0; i < oils.length; i++) {
          var o = oils[i], os = Math.min(1.25, (14 - o.t) * 6 + 0.2) * Math.min(1, o.t);
          _m4.compose(_p3.set(o.x, 0.07, o.z), _q.identity(), _s3.set(os, 1, os)); iOil.setMatrixAt(i, _m4);
        }
        iOil.count = oils.length; iOil.instanceMatrix.needsUpdate = true;
        fx.update(dt);
      }
      function order() { return G.players.slice().sort(function (a, b) { return b.data.prog - a.data.prog; }); }
      function laps(d) { return Math.max(0, d.prog / N); }
      function finishRace() {
        if (over) return;
        over = true; setStatus('', 0);
        var o = order(); winner = o[0];
        o.forEach(function (p) { p.score = Math.round(laps(p.data) * 100) / 100; });
        winner.data.J.celebrate(); G.sfx('fanfare', { vol: 0.6 }); G.shake(6);
        G.finish(o);
      }

      /* ---------------- 2D поверх ---------------- */
      function draw(ctx) {
        var D = G.draw, i, p, d, pr, tags = [];
        ctx.font = '21px Pangolin, cursive';
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; if (!d.J) continue;
          d.J.top(_v); pr = T3.project(_v); if (pr.visible === false) continue;
          tags.push({ p: p, x: pr.x, y: pr.y - 2, w: Math.max(60, ctx.measureText(p.name).width + 16), h: 26 });
        }
        K.declutter(tags, { gap: 2 });
        var rank = order();
        for (i = 0; i < tags.length; i++) {
          p = tags[i].p; d = p.data;
          var x = tags[i].x + tags[i].dx, y = tags[i].y + tags[i].dy - 12;
          D.text(ctx, p.name, x, y, { size: 21, font: 'hand', color: '#FFFFFF', outline: 7, outlineColor: G.INK });
          ctx.fillStyle = p.color; D.rr(ctx, x - 18, y + 11, 36, 6, 3); ctx.fill();
          if (d.item) {
            var ix = x + tags[i].w / 2 + 10;
            ctx.beginPath(); ctx.arc(ix, y, 15, 0, TAU); ctx.fillStyle = d.item === 'oil' ? '#FFD23F' : '#E5283E'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
            D.text(ctx, d.item === 'oil' ? 'М' : 'П', ix, y + 1, { size: 17, color: '#FFFFFF', outline: 4 });
          }
          if (d.emo) D.text(ctx, d.emo, x, y - 28, { size: 23, font: 'hand', color: '#FFD23F', outline: 7 });
        }
        // табло гонки снизу
        var n = rank.length, cw = Math.min(186, 1130 / n), x0 = 1010 - cw * n / 2;
        for (i = 0; i < n; i++) {
          p = rank[i];
          var cx = x0 + i * cw;
          D.panel(ctx, cx + 4, 842, cw - 8, 50, { r: 12, fill: i === 0 ? G.BUTTER : '#FFFFFF', lw: 3, shadow: false });
          ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(cx + 28, 867, 14, 0, TAU); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
          D.text(ctx, String(i + 1), cx + 28, 868, { size: 17, color: '#FFFFFF', outline: 4 });
          D.text(ctx, laps(p.data).toFixed(1) + (cw > 170 ? ' кр.' : ''), cx + cw - 14, 868, { size: cw > 170 ? 26 : 23, align: 'right' });
        }
        if (over && winner) {
          D.panel(ctx, 470, 8, 660, 92, { r: 20, fill: G.BUTTER, lw: 4 });
          D.text(ctx, 'Первым пришёл ' + winner.name + '!', 800, 40, { size: 30 });
          D.text(ctx, laps(winner.data).toFixed(1) + ' круга по доске', 800, 78, { size: 24, font: 'hand' });
        }
      }

      return {
        start: function () {
          var n = G.players.length;
          G.players.forEach(function (p, i) {
            var d = p.data;
            p.score = 0;
            d.b = K.body({ r: KR }); d.b.tag = p;
            d.J = K.jelly(p.look, { r: 0.82 }); scene.add(d.J.group);
            d.kart = kartMesh(p.color, i % 2); scene.add(d.kart);
            Object.assign(d, { i: 0, prog: 0, h: 0, speed: 0, boost: 0, spin: 0, safe: 0, oilSafe: 0, fall: 0, hopCd: 0, drift: false, item: null, hold: 0, think: 0, lane: 0, err: 0, emo: null, emoT: 0,
              topK: p.bot ? 0.9 + LV * 0.08 : 1 });
            var row = (i / 2) | 0, idx = (N - 4 - row * Math.ceil(2.4 / SEG)) % N;
            place(p, idx, (i % 2 ? 1 : -1) * TW * 0.45);
            d.prog = idx - N;
            iRing.setColorAt(i, K.color(p.color));
          });
          if (iRing.instanceColor) iRing.instanceColor.needsUpdate = true;
          bodies = G.players.map(function (p) { return p.data.b; });
          camUpdate(0); sync(0.016);
          void n;
        },

        update: function (dt) {
          if (!greeted) { greeted = true; setStatus('Поехали! Кто дальше — тот и шеф', 3); G.sfx('go', { vol: 0.6 }); }
          if (!final && G.left <= 15) {
            final = true; setStatus('Последние 15 секунд — газ в пол!', 3); G.sfx('fanfare', { vol: 0.5 }); trauma = 0.6;
            boxes.forEach(function (q) { q.wait = 0; });
          }
          var sec = Math.ceil(G.left);
          if (sec <= 5 && sec > 0 && sec !== leftTick) { leftTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }
          lead = -1e9;
          G.players.forEach(function (p) { lead = Math.max(lead, p.data.prog); });
          for (var i = 0; i < G.players.length; i++) control(G.players[i], dt);
          hazards(dt, true);
          G.players.forEach(function (p) { p.score = Math.max(0, Math.floor(p.data.prog)); });
          sync(dt); camUpdate(dt);
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        },

        idle: function (dt) {
          if (over) {
            // после финиша докатываются сами по трассе
            G.players.forEach(function (p) { bot(p, dt); var was = G.frozen; G.frozen = false; control(p, dt * 0.6); G.frozen = was; });
            celebT -= dt;
            if (celebT <= 0 && winner) { celebT = 1.2; winner.data.J.celebrate(); fx.burst('confetti', { x: winner.data.b.x, y: 4, z: winner.data.b.z }, { n: 30, colors: [winner.color, '#FFFFFF', '#FFD23F'] }); }
          }
          sync(dt); camUpdate(dt);
        },

        bot: bot,
        timeUp: finishRace,
        draw: draw,

        destroy: function () {
          try { fx.dispose && fx.dispose(); } catch (e) { /* */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          K.dispose(scene);
          own.concat([ringG, ringMat]).forEach(function (x) { try { x.dispose(); } catch (e) { /* */ } });
          G.players.forEach(function (p) { var d = p.data; if (d) { d.J = null; d.b = null; d.kart = null; } });
          bodies.length = 0;
        },
      };
    },
  });
})();
