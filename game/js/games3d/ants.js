/* ЖЕЛЕЙКИ — 3D-мини-игра «Торт и муравьи» (id 'ants').
   В середине стола большой торт, со всех сторон ползут муравьи и растаскивают его по кусочку.
   «А» — прыжок (сверху — шлёп, подряд без земли дороже), «Б» — рывок: смахивает муравьёв со стола.
   Муравей с кусочком стоит дороже и возвращает его в торт. Генерал крепкий — бить несколько раз. Волны нарастают, 80 с.
   Все муравьи — два InstancedMesh (тело и чернильная обводка). */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var TIME = 80, R = 0.9, SPEED = 9.2, JUMP = 11.5, MAXA = 64, SLICES = 16, CR = 3.1, LH = 0.85;
  var LINES = { squash: ['Шлёп!', 'Не трогай торт!', 'Брысь!', 'Кыш!'], combo: ['Двойной!', 'Тройной!', 'Желе-молот!'] };
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }

  ZH.registerGame({
    id: 'ants', dim: '3d',
    name: 'Торт и муравьи',
    goal: 'Муравьи растаскивают торт! Прыгай на них сверху и смахивай со стола. За муравья с кусочком — больше.',
    controls: 'Джойстик — бежать · «А» — прыжок и шлёп сверху · «Б» — рывок, смахивает муравьёв',
    pad: { layout: 'move', a: 'Прыжок', b: 'Рывок' },
    time: TIME, elimination: false, showScores: true,

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.65 : G.level;
      var Z = G.roomy || 1, n = G.players.length;
      var HX = 13.5 * Z, HZ = 8.2 * Z;
      var own = [];
      function keep(x) { own.push(x); return x; }

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 3, mapSize: 768, fog: false, fov: 38 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);
      var room = K.kitchenRoom({ w: HX * 2 + 22, d: HZ * 2 + 18, h: 18 }); room.position.y = -6.4; scene.add(room);
      room.traverse(function (o) { if (o.isMesh) o.receiveShadow = false; });
      scene.add(K.table(HX * 2 + 1, HZ * 2 + 1, { h: 6, color: '#1E8C7E' }));
      var plate = K.plate(CR + 1.25); plate.position.y = 0.01; plate.scale.y = 0.45; scene.add(plate);
      // утварь по углам стола — за пределами беготни не мешает
      (function () {
        function put(o, x, z, s) { o.position.set(x, 0, z); o.scale.setScalar(s); scene.add(o); }
        put(K.cup(), -HX + 0.7, -HZ + 0.7, 1.2); put(K.jar('#E5283E'), HX - 0.7, -HZ + 0.7, 1);
      })();

      /* ---------------- торт из долек ---------------- */
      function wedge(r0, h, y0, parts, col) {
        var s = new THREE.Shape(), a = TAU / SLICES * 0.485;
        s.moveTo(0.12, 0); s.absarc(0, 0, r0, -a, a, false); s.lineTo(0.12, 0);
        var g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 4 });
        g.rotateX(-PI / 2);
        parts.push(P(g, col, [0, y0, 0]));
      }
      function cakeLayer(top) {
        var parts = [];
        wedge(CR, LH * 0.62, 0, parts, '#F6D7A7');
        if (!top) wedge(CR * 1.005, LH * 0.38, LH * 0.62, parts, '#D7263D');
        else {
          wedge(CR * 1.02, LH * 0.38, LH * 0.62, parts, '#FF8FB0');
          parts.push(P(new THREE.SphereGeometry(0.25, 8, 6), '#FFF8EE', [CR * 0.82, LH + 0.08, 0]));
          parts.push(P(new THREE.SphereGeometry(0.17, 8, 6), '#C8102E', [CR * 0.82, LH + 0.33, 0]));
        }
        var m = K.build(parts, { outline: false });
        keep(m.geometry);
        return m.geometry;
      }
      var vcm = keep(K.lit({ vertexColors: true, roughness: 0.5 }));
      var inkM = keep(new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), side: THREE.BackSide, toneMapped: false }));
      function inflate(g, w) {
        var o = keep(g.clone()), p = o.attributes.position, nr = o.attributes.normal;
        for (var i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + nr.getX(i) * w, p.getY(i) + nr.getY(i) * w, p.getZ(i) + nr.getZ(i) * w);
        return o;
      }
      function inst(geo, mat, count) {
        var m = new THREE.InstancedMesh(geo, mat, count);
        m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m);
        return m;
      }
      var cakeGeo = [cakeLayer(false), cakeLayer(true)];
      var cakeI = [inst(cakeGeo[0], vcm, SLICES), inst(cakeGeo[1], vcm, SLICES)];
      var cakeO = [inst(inflate(cakeGeo[0], 0.05), inkM, SLICES), inst(inflate(cakeGeo[1], 0.05), inkM, SLICES)];
      cakeI[0].castShadow = cakeI[1].castShadow = true;
      // порядок, в котором пропадают дольки: сначала весь верхний ярус, потом нижний
      var PIECES = SLICES * 2, pieces = PIECES, order = [];
      for (var q = 0; q < SLICES; q++) order.push((q * 5) % SLICES);
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p3 = new V3(), _s3 = new V3(), _v = new V3(), _v2 = new V3();
      var cakeBump = 0;
      function drawCake() {
        var sq = 1 + Math.sin(cakeBump * 20) * cakeBump * 0.07;
        for (var L = 0; L < 2; L++) {
          for (var i = 0; i < SLICES; i++) {
            var idx = order[i], rank = (L === 1 ? 0 : SLICES) + i;   // чем меньше rank, тем раньше унесут
            var on = rank >= PIECES - pieces;
            _q.setFromEuler(_e.set(0, idx / SLICES * TAU, 0));
            _m4.compose(_p3.set(0, 0.12 + L * LH, 0), _q, _s3.set(on ? sq : 0.0001, on ? 1 / sq : 0.0001, on ? sq : 0.0001));
            cakeI[L].setMatrixAt(i, _m4); cakeO[L].setMatrixAt(i, _m4);
          }
          cakeI[L].instanceMatrix.needsUpdate = cakeO[L].instanceMatrix.needsUpdate = true;
        }
      }

      /* ---------------- муравьи ---------------- */
      var antGeo = (function () {
        var C = '#8A3B22', D = '#5A2414', parts = [];
        function ball(r, x, y, z, col, sx, sy, sz) { parts.push(P(new THREE.SphereGeometry(r, r < 0.2 ? 6 : 8, r < 0.2 ? 4 : 6), col, [x, y, z], null, [sx || 1, sy || 1, sz || 1])); }
        ball(0.46, 0, 0.56, -0.56, C, 1, 0.9, 1.15);
        ball(0.27, 0, 0.5, 0.05, D);
        ball(0.38, 0, 0.62, 0.52, C);
        for (var s = -1; s <= 1; s += 2) {
          ball(0.14, s * 0.17, 0.76, 0.82, '#FFFFFF'); ball(0.07, s * 0.18, 0.77, 0.94, '#2B1A3D');
          parts.push(P(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 4, 1, true), D, [s * 0.22, 1.14, 0.66], [0.3, 0, -s * 0.45]));
          ball(0.08, s * 0.34, 1.4, 0.75, D);
          for (var k = -1; k <= 1; k++) {
            parts.push(P(new THREE.BoxGeometry(0.62, 0.1, 0.1), D, [s * 0.46, 0.34, 0.05 + k * 0.3], [0, -s * k * 0.4, -s * 0.6]));
            parts.push(P(new THREE.BoxGeometry(0.1, 0.22, 0.1), D, [s * 0.72, 0.11, 0.05 + k * 0.46]));
          }
        }
        var m = K.build(parts, { outline: false });
        return keep(m.geometry);
      })();
      var iAnt = inst(antGeo, vcm, MAXA), iAntO = inst(inflate(antGeo, 0.065), inkM, MAXA);
      var shG = keep(new THREE.CircleGeometry(0.8, 14)); shG.rotateX(-PI / 2);
      var shM = keep(new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }));
      var iSh = inst(shG, shM, MAXA);
      var crumbGeo = (function () {
        var m = K.build([P(K.rbox(0.75, 0.3, 0.55, 0.1, 1), '#F6D7A7', [0, 0, 0]), P(K.rbox(0.77, 0.16, 0.57, 0.06, 1), '#FF8FB0', [0, 0.2, 0]), P(new THREE.SphereGeometry(0.13, 7, 5), '#C8102E', [0, 0.36, 0])], { outline: false });
        return keep(m.geometry);
      })();
      var iCr = inst(crumbGeo, vcm, MAXA), iCrO = inst(inflate(crumbGeo, 0.05), inkM, MAXA);
      var helmGeo = (function () {
        var m = K.build([
          P(new THREE.CylinderGeometry(0.34, 0.4, 0.3, 14), '#FFD23F', [0, 0, 0]),
          P(new THREE.CylinderGeometry(0.46, 0.46, 0.07, 16), '#D7263D', [0, -0.16, 0]),
          P(new THREE.SphereGeometry(0.14, 8, 6), '#D7263D', [0, 0.26, 0]),
        ], { outline: false });
        return keep(m.geometry);
      })();
      var iHelm = inst(helmGeo, vcm, 4), iHelmO = inst(inflate(helmGeo, 0.04), inkM, 4);

      var ringG = keep(new THREE.RingGeometry(0.98, 1.34, 26)); ringG.rotateX(-PI / 2);
      var ringM = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
      var iRing = inst(ringG, ringM, n);
      var fx = K.fx(scene, { groundAt: function () { return 0.02; }, max: 160 });

      /* ---------------- камера ---------------- */
      var PITCH = 0.98, camC = new V3(0, 0, 1.0), trauma = 0;
      function camUpdate(dt) {
        var tf = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9;
        var dist = Math.max((HX + 3.7) / (tf * asp), (HZ * 0.84 + 3.8) / (tf * Math.min(1, asp / (16 / 9))));
        camera.position.set(0, Math.sin(PITCH) * dist, camC.z + Math.cos(PITCH) * dist);
        if (trauma > 0) {
          var t = performance.now() / 1000, s = trauma * trauma * 0.6;
          camera.position.x += Math.sin(t * 61) * s; camera.position.z += Math.sin(t * 47) * s;
          trauma = Math.max(0, trauma - dt * 1.8);
        }
        camera.lookAt(camC);
      }

      /* ---------------- ход игры ---------------- */
      var ants = [], bodies = [], time = 0, spawnT = 1.2, wave = 0, waveT = 2.5, final = false, over = false, newCakeT = 0, statusT = 0, leftTick = 99, greeted = false, celebT = 0, champ = null, press = 1;
      var dbg = G.antsDbg = { taken: 0, lost: 0, gone: 0, stomp: 0, dash: 0, gens: 0, min: 32 };
      function setStatus(s, t) { G.status(s); statusT = t || 2; }
      function popAt(text, x, y, z, col) { var pr = T3.project(_v2.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function say(p, s) { p.data.emo = s; p.data.emoT = 1; }

      function spawnAnt(angle, general) {
        if (ants.length >= MAXA) return;
        var a = angle == null ? Math.random() * TAU : angle, c = Math.cos(a), s = Math.sin(a);
        // точка на краю стола под этим углом
        var k = Math.min(HX / (Math.abs(c) || 1e-3), HZ / (Math.abs(s) || 1e-3));
        ants.push({ x: c * k, z: s * k, y: 0, vx: 0, vy: 0, vz: 0, yaw: 0, state: 'walk', t: 0, stun: 0, crumb: 0, general: !!general,
          hp: general ? 3 + Math.floor(n / 2) : 1, max: general ? 3 + Math.floor(n / 2) : 1, hits: null, phase: Math.random() * 9, flash: 0 });
      }
      function radius(a) { return a.general ? 1.35 : 0.68; }
      function alive(a) { return a.state === 'walk' || a.state === 'grab' || a.state === 'carry'; }
      function giveBack(a) {
        if (!a.crumb) return 0;
        var k = a.crumb; a.crumb = 0;
        if (newCakeT > 0) return k;      // старый торт уже кончился, ждём новый
        pieces = Math.min(PIECES, pieces + k); cakeBump = 1;
        fx.burst('stars', { x: 0, y: LH * 2 + 0.6, z: 0 }, { n: 4, color: '#FFD23F', power: 0.5 });
        return k;
      }
      function kill(a, p, how, dx, dz) {
        var d = p.data, carried = giveBack(a), m = final ? 2 : 1;
        var pts = how === 'stomp' ? 2 + Math.min(3, d.combo - 1) : 1;
        if (carried) pts += 3;
        if (a.general) pts = 8;
        G.addScore(p, pts * m); d.kills++;
        popAt('+' + pts * m, a.x, 1.6, a.z, '#1E9E8F');
        if (a.general) {
          a.hits.forEach(function (o) { if (o !== p) { G.addScore(o, 3 * m); popAt('+' + 3 * m, o.data.b.x, 2.6, o.data.b.z, '#1E9E8F'); } });
          setStatus(p.name + ' разжаловал генерала!', 2.5); G.sfx('fanfare', { vol: 0.5 }); trauma = 0.9; G.shake(9);
          fx.burst('confetti', { x: a.x, y: 1.5, z: a.z }, { n: 34 });
        }
        dbg[how]++; if (a.general) dbg.gens++;
        if (how === 'stomp') {
          a.state = 'squash'; a.t = 0;
          fx.burst('dust', { x: a.x, y: 0.2, z: a.z }, { n: 8, power: 0.7 }); fx.burst('stars', { x: a.x, y: 0.8, z: a.z }, { n: 4, power: 0.5 });
          G.sfx('splat', { vol: 0.45, pitch: 1.2 + d.combo * 0.12 });
        } else {
          a.state = 'fly'; a.t = 0; a.vx = dx * 19; a.vz = dz * 19; a.vy = 7;
          fx.burst('stars', { x: a.x, y: 0.8, z: a.z }, { n: 5, power: 0.6 });
          G.sfx('bump', { vol: 0.45, pitch: 1.3 }); G.sfx('whoosh', { vol: 0.3, pitch: 1.5 });
        }
        if (Math.random() < 0.18) say(p, pick(LINES.squash));
        G.buzz(p, carried ? 80 : 35);
      }
      function damage(a, p, how, dx, dz) {
        var d = p.data;
        if (a.general) {
          if (d.genCd > 0) return;
          d.genCd = 0.55; a.hp--; a.flash = 0.3; a.stun = 0.35;
          if (!a.hits) a.hits = [];
          if (a.hits.indexOf(p) < 0) a.hits.push(p);
          if (a.hp > 0) {
            G.addScore(p, final ? 2 : 1);
            a.x = clamp(a.x + dx * 0.9, -HX, HX); a.z = clamp(a.z + dz * 0.9, -HZ, HZ);
            if (a.crumb) { a.crumb--; if (newCakeT <= 0) { pieces = Math.min(PIECES, pieces + 1); cakeBump = 1; } }
            G.sfx('clunk', { vol: 0.5 }); trauma = Math.min(1, trauma + 0.25);
            fx.burst('stars', { x: a.x, y: 1.6, z: a.z }, { n: 4 });
            return;
          }
        }
        kill(a, p, how, dx, dz);
      }

      function moveAnts(dt, live) {
        var hurry = 1 + Math.min(1, time / TIME) * 0.45 + Math.max(0, press - 1) * 0.22;
        for (var i = ants.length - 1; i >= 0; i--) {
          var a = ants[i];
          a.t += dt; a.phase += dt; if (a.flash > 0) a.flash -= dt;
          if (a.state === 'squash') { if (a.t > 0.6) ants.splice(i, 1); continue; }
          if (a.state === 'fly' || a.state === 'drop') {
            a.vy -= 26 * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
            if (a.state === 'fly' && a.y < 0 && Math.abs(a.x) < HX && Math.abs(a.z) < HZ) { a.y = 0; a.vy = Math.abs(a.vy) * 0.4; }
            if (a.y < -6 || a.t > 1.6) ants.splice(i, 1);
            continue;
          }
          if (!live) continue;
          if (a.stun > 0) { a.stun -= dt; continue; }
          var r = Math.hypot(a.x, a.z) || 1, dx, dz, sp;
          if (a.state === 'walk') {
            if (r < CR + 0.9) { if (pieces > 0 && newCakeT <= 0) { a.state = 'grab'; a.t = 0; } continue; }
            dx = -a.x / r; dz = -a.z / r; sp = (a.general ? 1.6 : 2.6) * hurry;
          } else if (a.state === 'grab') {
            if (a.t > (a.general ? 1.3 : 0.8)) {
              var take = Math.min(pieces, a.general ? 3 : 1);
              if (take > 0) { dbg.taken += take; pieces -= take; dbg.min = Math.min(dbg.min, pieces); a.crumb = take; a.state = 'carry'; cakeBump = 1; G.sfx('plop', { vol: 0.25, pitch: 0.8 }); if (pieces === 0) cakeGone(); }
              else a.state = 'walk';
            }
            continue;
          } else {
            // к ближайшему краю
            var ex = HX - Math.abs(a.x), ez = HZ - Math.abs(a.z);
            dx = ex < ez * 1.25 ? (a.x >= 0 ? 1 : -1) : a.x / r * 0.35; dz = ex < ez * 1.25 ? a.z / r * 0.35 : (a.z >= 0 ? 1 : -1);
            sp = (a.general ? 1.15 : 1.85) * hurry;
          }
          var w = Math.sin(a.phase * 3.2) * 0.35, l = Math.hypot(dx - dz * w, dz + dx * w) || 1;
          var ux = (dx - dz * w) / l, uz = (dz + dx * w) / l;
          a.x += ux * sp * dt; a.z += uz * sp * dt; a.yaw = Math.atan2(ux, uz);
          if (a.state === 'carry' && (Math.abs(a.x) >= HX || Math.abs(a.z) >= HZ)) {
            dbg.lost += a.crumb; popAt('Утащили!', a.x, 1, a.z, '#D7263D'); G.sfx('lose', { vol: 0.25 });
            a.state = 'drop'; a.t = 0; a.vx = ux * 3; a.vz = uz * 3; a.vy = 2;
          }
        }
        // не слипаются в один ком
        for (var j = 0; j < ants.length; j++) {
          var b = ants[j]; if (!alive(b)) continue;
          for (var k = j + 1; k < ants.length; k++) {
            var c = ants[k]; if (!alive(c)) continue;
            var ox = c.x - b.x, oz = c.z - b.z, od = Math.hypot(ox, oz), min = radius(b) + radius(c);
            if (od >= min || od < 1e-4) continue;
            var push = (min - od) * 0.25 / od; b.x -= ox * push; b.z -= oz * push; c.x += ox * push; c.z += oz * push;
          }
        }
      }
      function cakeGone() {
        if (newCakeT > 0) return;
        newCakeT = 4; press = 0.6; dbg.gone++;
        setStatus('Торт растащили! Всем −5. Несём новый…', 3.5);
        G.players.forEach(function (p) { p.score = Math.max(0, p.score - 5); p.data.J.hit(0.5); G.buzz(p, 250); });
        G.sfx('lose', { vol: 0.6 }); trauma = 1; G.shake(10);
      }
      function director(dt) {
        if (newCakeT > 0) { newCakeT -= dt; if (newCakeT <= 0) { pieces = PIECES; cakeBump = 1; setStatus('Свежий торт! Берегите', 2); G.sfx('ding', { vol: 0.5 }); fx.burst('confetti', { x: 0, y: 3, z: 0 }, { n: 30 }); } }
        var k = time / TIME;
        // напор подстраивается под стол: торт цел — муравьёв больше и шаг быстрее, почти съели — передышка
        var full = pieces / PIECES;
        if (newCakeT <= 0) press = clamp(press + dt * (full > 0.8 ? 0.055 : full > 0.55 ? 0.02 : full > 0.3 ? -0.03 : -0.1), 0.6, 1 + n * 0.25);
        spawnT -= dt;
        if (spawnT <= 0) {
          var rate = (0.55 + 0.28 * n) * (0.8 + 1.3 * k) * (final ? 1.35 : 1) * press;
          spawnT = rnd(0.7, 1.3) / rate;
          spawnAnt();
        }
        waveT -= dt;
        if (waveT <= 0 && G.left > 5) {
          wave++; waveT = final ? 7 : 13;
          var side = Math.random() * TAU, m = Math.round((2 + n * 0.7 + wave) * (0.5 + press * 0.5));
          for (var i = 0; i < m; i++) spawnAnt(side + rnd(-0.45, 0.45));
          var gen = wave % 2 === 0;
          if (gen) { spawnAnt(side, true); if (wave >= 6 && n > 4) spawnAnt(side + PI, true); }
          var cs = Math.cos(side), sn = Math.sin(side);
          var from = Math.abs(cs) > Math.abs(sn) ? (cs > 0 ? 'справа' : 'слева') : (sn > 0 ? 'снизу' : 'сверху');
          setStatus(gen ? 'Волна ' + wave + '! Генерал идёт ' + from : 'Волна ' + wave + '! Лезут ' + from, 2.6);
          G.sfx('whistle', { vol: 0.35, pitch: gen ? 0.7 : 1.1 });
        }
      }

      /* ---------------- игроки ---------------- */
      function control(p, dt) {
        var d = p.data, b = d.b, inp = G.frozen ? ZERO : p.inp;
        d.dashCd -= dt; d.genCd -= dt;
        if (d.dashT > 0) {
          d.dashT -= dt;
          b.vx = Math.sin(b.facing) * 19; b.vz = Math.cos(b.facing) * 19;
          if (Math.random() < dt * 40) fx.burst('dust', { x: b.x, y: 0.2, z: b.z }, { n: 1, power: 0.4 });
          if (d.dashT <= 0) { b.vx *= 0.35; b.vz *= 0.35; }
        } else if (K.move(b, inp, 0, { dt: dt, speed: SPEED, accel: 70, airAccel: 45, jump: JUMP })) G.sfx('boing', { vol: 0.2, pitch: 1.1 + Math.random() * 0.2 });
        if (inp.bPressed && d.dashCd <= 0) { d.dashT = 0.2; d.dashCd = 1.0; d.J.poke(Math.sin(b.facing), Math.cos(b.facing), 0.6); G.sfx('whoosh', { vol: 0.3 }); }
      }
      function hits() {
        for (var i = 0; i < G.players.length; i++) {
          var p = G.players[i], d = p.data, b = d.b;
          if (b.grounded) d.combo = 0;
          for (var j = 0; j < ants.length; j++) {
            var a = ants[j]; if (!alive(a)) continue;
            var dx = a.x - b.x, dz = a.z - b.z, dist = Math.hypot(dx, dz), rr = radius(a), top = a.general ? 2.1 : 1.1;
            var ux = dist > 1e-4 ? dx / dist : Math.sin(b.facing), uz = dist > 1e-4 ? dz / dist : Math.cos(b.facing);
            if (b.vy < -2 && b.y - R < top && dist < R * 0.85 + rr) {
              d.combo++;
              b.vy = a.general ? 11 : 9; b.grounded = false; d.J.squash(0.7);
              if (d.combo >= 2 && d.combo <= 4) say(p, LINES.combo[d.combo - 2]);
              damage(a, p, 'stomp', ux, uz);
              break;
            }
            if (d.dashT > 0 && b.y - R < 1 && dist < R + rr + 0.25) { damage(a, p, 'dash', Math.sin(b.facing), Math.cos(b.facing)); continue; }
            if (b.y - R < 0.5 && dist < R * 0.8 + rr && dist > 1e-4) {   // упёрся — муравей топчется, но не гибнет
              a.x += ux * (R * 0.8 + rr - dist); a.z += uz * (R * 0.8 + rr - dist);
              a.x = clamp(a.x, -HX + 0.1, HX - 0.1); a.z = clamp(a.z, -HZ + 0.1, HZ - 0.1);
            }
          }
          // торт не пропускает
          var cd = Math.hypot(b.x, b.z), lim = CR + R * 0.7, ch = pieces > SLICES ? LH * 2 : pieces > 0 ? LH : 0.1;
          if (cd < lim && b.y - R < ch - 0.15 && cd > 1e-4) {
            b.x = b.x / cd * lim; b.z = b.z / cd * lim;
            var vn = (b.vx * b.x + b.vz * b.z) / lim; if (vn < 0) { b.vx -= vn * b.x / lim; b.vz -= vn * b.z / lim; }
          }
        }
      }

      /* ---------------- боты ---------------- */
      function bot(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        if (!b) return;
        inp.a = false; inp.b = false;
        d.think -= dt;
        if (d.think <= 0 || (d.target && !alive(d.target))) {
          d.think = 0.25 + (1 - LV) * 0.45;
          d.err = rnd(-1, 1) * (1 - LV) * 1.4;
          var best = null, bs = 0;
          for (var i = 0; i < ants.length; i++) {
            var a = ants[i]; if (!alive(a)) continue;
            var s = (a.crumb ? 3 : a.general ? 2.4 : a.state === 'grab' ? 1.6 : 1) / (Math.hypot(a.x - b.x, a.z - b.z) + 2.5);
            if (!a.general) for (var k = 0; k < G.players.length; k++) { var o = G.players[k]; if (o !== p && o.bot && o.data.target === a) s *= 0.35; }
            if (s > bs) { bs = s; best = a; }
          }
          d.target = best;
        }
        var t = d.target, tx, tz;
        if (t) { tx = t.x + d.err; tz = t.z - d.err; }
        else { var an = Math.atan2(b.z, b.x) || 0; tx = Math.cos(an) * (CR + 3); tz = Math.sin(an) * (CR + 3); }
        var dx = tx - b.x, dz = tz - b.z, l = Math.hypot(dx, dz);
        // торт на пути — обходим по кругу
        if (b.grounded && l > 2) {
          var along = clamp(-(b.x * dx + b.z * dz) / (l * l), 0, 1), nx = b.x + dx * along, nz = b.z + dz * along;
          if (Math.hypot(nx, nz) < CR + R) { var side = b.x * dz - b.z * dx > 0 ? 1 : -1, br = Math.hypot(b.x, b.z) || 1; dx = -b.z / br * side + b.x / br * 0.35; dz = b.x / br * side + b.z / br * 0.35; }
        }
        var dl = Math.hypot(dx, dz) || 1, spd = l < 0.35 ? l / 0.35 : 1;
        inp.x = dx / dl * spd * (0.78 + LV * 0.22); inp.y = dz / dl * spd * (0.78 + LV * 0.22);
        if (t && b.grounded && l < 3.6 && l > 0.8 && Math.random() < dt * (1.5 + LV * 7)) {
          if (d.dashCd <= 0 && l < 3 && Math.random() < 0.4) inp.b = true; else inp.a = true;
        }
      }

      /* ---------------- кадр ---------------- */
      function sync(dt) {
        var i, a, na = 0, nc = 0, nh = 0, ns = 0;
        time += G.frozen ? 0 : dt;
        cakeBump = Math.max(0, cakeBump - dt * 2.5);
        drawCake();
        for (i = 0; i < ants.length && na < MAXA; i++) {
          a = ants[i];
          var s = (a.general ? 1.9 : 1) * Math.min(1, a.state === 'walk' ? 0.4 + a.t * 3 : 1), sy = 1, y = a.y;
          if (a.state === 'squash') { sy = 0.18; s *= 1.2; if (a.t > 0.4) s *= Math.max(0, 1 - (a.t - 0.4) * 5); }
          var wob = alive(a) && a.stun <= 0 ? Math.sin(a.phase * 16) : 0;
          var fl = a.flash > 0 ? 1 + Math.sin(a.flash * 40) * 0.15 : 1;
          if (a.state === 'fly' || a.state === 'drop') _e.set(a.t * 9, a.yaw, a.t * 7);
          else _e.set(a.state === 'grab' ? Math.sin(a.t * 14) * 0.22 - 0.15 : 0, a.state === 'grab' ? Math.atan2(-a.x, -a.z) : a.yaw, wob * 0.07);
          _q.setFromEuler(_e);
          _m4.compose(_p3.set(a.x, y + Math.abs(wob) * 0.07, a.z), _q, _s3.set(s * fl, s * sy * fl, s * fl));
          iAnt.setMatrixAt(na, _m4); iAntO.setMatrixAt(na, _m4); na++;
          if (alive(a) || a.state === 'squash') { _m4.compose(_p3.set(a.x, 0.03, a.z), _q.identity(), _s3.set(s, 1, s)); iSh.setMatrixAt(ns++, _m4); }
          if (a.crumb && nc < MAXA) {
            _q.setFromEuler(_e.set(0, a.yaw, wob * 0.12));
            var cs = a.general ? 1.5 : 1;
            _m4.compose(_p3.set(a.x - Math.sin(a.yaw) * 0.35 * s, y + 1.2 * s, a.z - Math.cos(a.yaw) * 0.35 * s), _q, _s3.setScalar(cs));
            iCr.setMatrixAt(nc, _m4); iCrO.setMatrixAt(nc, _m4); nc++;
          }
          if (a.general && a.state !== 'squash' && nh < 4) {
            _q.setFromEuler(_e.set(-0.15, a.yaw, 0));
            _m4.compose(_p3.set(a.x + Math.sin(a.yaw) * 1.0, y + 2.1, a.z + Math.cos(a.yaw) * 1.0), _q, _s3.setScalar(1.6));
            iHelm.setMatrixAt(nh, _m4); iHelmO.setMatrixAt(nh, _m4); nh++;
          }
        }
        iAnt.count = iAntO.count = na; iSh.count = ns; iCr.count = iCrO.count = nc; iHelm.count = iHelmO.count = nh;
        iAnt.instanceMatrix.needsUpdate = iAntO.instanceMatrix.needsUpdate = iSh.instanceMatrix.needsUpdate = true;
        iCr.instanceMatrix.needsUpdate = iCrO.instanceMatrix.needsUpdate = iHelm.instanceMatrix.needsUpdate = iHelmO.instanceMatrix.needsUpdate = true;
        for (i = 0; i < G.players.length; i++) {
          var p = G.players[i], d = p.data, b = d.b;
          d.J.update(dt, { x: b.x, y: b.y - R, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, grounded: b.grounded, facing: b.facing, ground: 0 });
          if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
          var rs = d.dashCd > 0 ? 0.82 : 1;
          _m4.compose(_p3.set(b.x, 0.05 + i * 0.002, b.z), _q.identity(), _s3.set(rs, 1, rs)); iRing.setMatrixAt(i, _m4);
        }
        iRing.instanceMatrix.needsUpdate = true;
        fx.update(dt);
      }
      var stepOpts = { gravity: -32, bounds: { minX: -HX + 0.2, maxX: HX - 0.2, minZ: -HZ + 0.2, maxZ: HZ - 0.2 } };

      function finishCake() {
        if (over) return;
        over = true; setStatus('', 0);
        var bonus = Math.round(pieces / PIECES * 10);
        if (bonus > 0) { G.players.forEach(function (p) { p.score += bonus; }); popAt('Торт цел: всем +' + bonus, 0, 4, 0, '#1E9E8F'); }
        var list = G.players.slice().sort(function (a, b) { return (b.score - a.score) || (b.data.kills - a.data.kills); });
        var groups = [];
        list.forEach(function (p) { var g = groups[groups.length - 1]; if (g && g[0].score === p.score && g[0].data.kills === p.data.kills) g.push(p); else groups.push([p]); });
        champ = list[0]; champ.data.J.celebrate(); G.sfx('fanfare', { vol: 0.6 }); G.shake(6);
        G.finish(groups);
      }

      /* ---------------- 2D поверх ---------------- */
      function draw(ctx) {
        var D = G.draw, i, p, d, pr, tags = [];
        // генералы: полоска здоровья
        for (i = 0; i < ants.length; i++) {
          var a = ants[i]; if (!a.general || !alive(a)) continue;
          pr = T3.project(_v.set(a.x, 3.4, a.z)); if (pr.visible === false) continue;
          ctx.fillStyle = G.INK; D.rr(ctx, pr.x - 48, pr.y - 9, 96, 18, 8); ctx.fill();
          ctx.fillStyle = '#FFF8E7'; D.rr(ctx, pr.x - 44, pr.y - 5, 88, 10, 5); ctx.fill();
          ctx.fillStyle = '#D7263D'; D.rr(ctx, pr.x - 44, pr.y - 5, 88 * a.hp / a.max, 10, 5); ctx.fill();
          D.text(ctx, 'Генерал', pr.x, pr.y - 22, { size: 20, font: 'hand', color: '#FFD23F', outline: 6 });
        }
        ctx.font = '21px Pangolin, cursive';
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; if (!d.J) continue;
          d.J.top(_v); pr = T3.project(_v); if (pr.visible === false) continue;
          tags.push({ p: p, x: pr.x, y: pr.y - 2, w: Math.max(60, ctx.measureText(p.name).width + 16), h: 26 });
        }
        K.declutter(tags, { gap: 2 });
        for (i = 0; i < tags.length; i++) {
          p = tags[i].p; d = p.data;
          var x = tags[i].x + tags[i].dx, y = tags[i].y + tags[i].dy - 12;
          D.text(ctx, p.name, x, y, { size: 21, font: 'hand', color: '#FFFFFF', outline: 7, outlineColor: G.INK });
          ctx.fillStyle = p.color; D.rr(ctx, x - 18, y + 11, 36, 6, 3); ctx.fill();
          if (d.emo) D.text(ctx, d.emo, x, y - 28, { size: 23, font: 'hand', color: '#FFD23F', outline: 7 });
        }
        // сколько торта осталось
        D.panel(ctx, 1218, 16, 364, 52, { r: 14, fill: '#FFF8E7', lw: 3, shadow: false });
        D.text(ctx, 'Торт', 1254, 43, { size: 22, font: 'hand' });
        ctx.fillStyle = G.INK; D.rr(ctx, 1292, 30, 276, 24, 10); ctx.fill();
        if (pieces > 0) { ctx.fillStyle = pieces <= 8 ? '#D7263D' : '#FF8FB0'; D.rr(ctx, 1296, 34, 268 * pieces / PIECES, 16, 7); ctx.fill(); }
        if (over && champ) {
          D.panel(ctx, 470, 80, 660, 88, { r: 20, fill: G.BUTTER, lw: 4 });
          D.text(ctx, 'Главный по торту — ' + champ.name + '!', 800, 112, { size: 30 });
          D.text(ctx, pieces > 0 ? 'Спасено долек: ' + pieces + ' из ' + PIECES : 'От торта остались одни крошки', 800, 146, { size: 24, font: 'hand' });
        }
      }

      return {
        start: function () {
          G.players.forEach(function (p, i) {
            var d = p.data, a = i / n * TAU + PI / 4;
            p.score = 0;
            d.b = K.body({ x: Math.cos(a) * (CR + 3.2), z: Math.sin(a) * (CR + 2.6), r: R }); d.b.tag = p;
            d.J = K.jelly(p.look, { r: 1 }); scene.add(d.J.group);
            Object.assign(d, { dashT: 0, dashCd: 0, genCd: 0, combo: 0, kills: 0, think: 0, err: 0, target: null, emo: null, emoT: 0 });
            d.b.facing = Math.atan2(d.b.x, d.b.z);
            iRing.setColorAt(i, K.color(p.color));
          });
          if (iRing.instanceColor) iRing.instanceColor.needsUpdate = true;
          bodies = G.players.map(function (p) { return p.data.b; });
          for (var i = 0; i < 3 + n / 2; i++) spawnAnt();
          camUpdate(0); sync(0.016);
        },

        update: function (dt) {
          if (!greeted) { greeted = true; setStatus('Руки прочь от торта!', 2.5); G.sfx('go', { vol: 0.6 }); }
          if (!final && G.left <= 15) { final = true; waveT = 0; setStatus('Муравьиный штурм! Очки ×2', 3); G.sfx('fanfare', { vol: 0.5 }); trauma = 0.7; }
          var sec = Math.ceil(G.left);
          if (sec <= 5 && sec > 0 && sec !== leftTick) { leftTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }
          director(dt);
          moveAnts(dt, true);
          for (var i = 0; i < G.players.length; i++) control(G.players[i], dt);
          K.step(bodies, dt, stepOpts);
          hits();
          sync(dt); camUpdate(dt);
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        },

        idle: function (dt) {
          for (var i = 0; i < bodies.length; i++) { var f = Math.exp(-5 * dt); bodies[i].vx *= f; bodies[i].vz *= f; }
          K.step(bodies, dt, stepOpts);
          moveAnts(dt, false);
          if (!over) G.players.forEach(function (p) { p.data.J.lookAt(camera.position); });
          else {
            celebT -= dt;
            if (celebT <= 0 && champ) { celebT = 1.2; champ.data.J.celebrate(); fx.burst('confetti', { x: champ.data.b.x, y: 4, z: champ.data.b.z }, { n: 30, colors: [champ.color, '#FFFFFF', '#FFD23F'] }); }
          }
          if (G.time > 0 && !over) G.players.forEach(function (p) { p.data.J.lookAt(null); });
          sync(dt); camUpdate(dt);
        },

        bot: bot,
        timeUp: finishCake,
        draw: draw,

        destroy: function () {
          try { fx.dispose && fx.dispose(); } catch (e) { /* */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          K.dispose(scene);
          own.forEach(function (x) { try { x.dispose(); } catch (e) { /* */ } });
          G.players.forEach(function (p) { var d = p.data; if (d) { d.J = null; d.b = null; d.target = null; } });
          bodies.length = 0; ants.length = 0;
        },
      };
    },
  });
})();
