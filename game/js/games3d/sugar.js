/* ЖЕЛЕЙКИ — 3D-мини-игра «Кубики сахара» (id 'sugar').
   На поднос падают кубики сахара. «Б» — схватить, донести до своего блюдца — кубик сам встаёт в башню (чем выше этаж, тем дороже).
   Башня из 5 кубиков получает глазурь и стоит навсегда. «А» — прыжок, на бегу — прыжок-таран: соперник роняет кубик.
   Время от времени по подносу идёт волна чая: размывает низ недостроенных башен и сносит тех, кто не подпрыгнул.
   Карты (G.map): 'tray' Поднос; 'picnic' Пикник с пончиками (пончики-препятствия, волны чаще). */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = { tray: { name: 'Чайный поднос', cloth: '#FF8FA8' }, picnic: { name: 'Пикник с пончиками', cloth: '#3FBF8F', donuts: true } };
  var TIME = 80, FULL = 5, CS = 0.92, MAXCUBE = 420, GOLD_BONUS = 5;
  var JR = 0.95, SPEED = 8.2, CARRY = 6.9, JUMP = 11.5;
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };
  var SLOTS = [[0, 0], [-1.05, 0], [1.05, 0], [0, -1.05], [0, 1.05], [-1.05, -1.05], [1.05, -1.05], [-1.05, 1.05], [1.05, 1.05]];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }

  ZH.registerGame({
    id: 'sugar', dim: '3d',
    name: 'Кубики сахара',
    goal: 'Носи кубики сахара на своё блюдце и строй башни — чем выше, тем дороже. Башню из пяти чай уже не размоет!',
    controls: 'Джойстик — бег · Б — схватить кубик · А — прыжок (через волну!), на бегу — таран: соперник роняет кубик',
    pad: { layout: 'move', a: 'Прыжок', b: 'Хвать!', about: 'Схвати кубик и беги к своему блюдцу. Прыжок на бегу толкает соперника. Через волну чая прыгай.' },
    time: TIME, elimination: false, showScores: false,
    maps: [{ id: 'tray', name: MAPS.tray.name }, { id: 'picnic', name: MAPS.picnic.name }],

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.65 : G.level;
      var MAP = MAPS[G.map] || MAPS.tray;
      var Z = 1 + ((G.roomy || 1) - 1) * 0.6;
      var HX = 13.6 * Z, HZ = 8.8 * Z;
      var N = G.players.length;
      var own = [];
      function keep(x) { own.push(x); return x; }

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 4, mapSize: 1024, fog: false, fov: 38 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);
      var room = K.kitchenRoom({ w: HX * 2 + 18, d: HZ * 2 + 12, h: 16 });
      room.position.y = -1.56; scene.add(room);

      // поднос: деревянный борт, ручки; клетчатая салфетка рисуется один раз
      (function () {
        var parts = [P(K.rbox(HX * 2 + 0.8, 1.5, HZ * 2 + 0.8, 0.6, 3), '#C98B55', [0, -0.78, 0])];
        [-1, 1].forEach(function (s) {
          parts.push(P(K.rbox(HX * 2 + 1.5, 0.55, 0.55, 0.24, 2), '#8A5A33', [0, 0.02, s * (HZ + 0.5)]));
          parts.push(P(K.rbox(0.55, 0.55, HZ * 2 + 0.5, 0.24, 2), '#8A5A33', [s * (HX + 0.5), 0.02, 0]));
          parts.push(P(new THREE.TorusGeometry(1.8, 0.28, 8, 20, PI), '#8A5A33', [s * (HX + 0.7), 0.1, 0], [-PI / 2, 0, s > 0 ? -PI / 2 : PI / 2]));
        });
        scene.add(K.build(parts, { outline: 0.06 }));
        var W = 1024, H = Math.round(1024 * HZ / HX), k = W / (HX * 2), i, j;
        var c = document.createElement('canvas'); c.width = W; c.height = H;
        var x = c.getContext('2d'), step = 2.2 * k;
        x.fillStyle = '#C9B48E'; x.fillRect(0, 0, W, H);
        x.globalAlpha = 0.45; x.fillStyle = MAP.cloth;
        for (i = 0; i * step < W; i += 2) x.fillRect(i * step, 0, step, H);
        for (j = 0; j * step < H; j += 2) x.fillRect(0, j * step, W, step);
        x.globalAlpha = 1;
        x.strokeStyle = 'rgba(43,26,61,0.35)'; x.lineWidth = 6; x.setLineDash([18, 14]); x.strokeRect(16, 16, W - 32, H - 32);
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        var m = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), K.lit({ map: t, roughness: 0.85, metalness: 0 }));
        m.rotation.x = -PI / 2; m.position.y = 0.01; m.receiveShadow = true; scene.add(m);
      })();

      /* ---------------- блюдца ---------------- */
      var bases = [];
      for (var bi = 0; bi < N; bi++) {
        var ang = PI + TAU * bi / N + (N === 2 ? 0 : PI / N);
        bases.push({ x: Math.cos(ang) * (HX - 3), z: Math.sin(ang) * (HZ - 2.5), towers: [], i: bi });
      }
      (function () {
        var parts = [], pts = [[0, 0], [1.6, 0], [1.9, 0.05], [2.35, 0.2], [2.45, 0.27], [2.25, 0.27], [1.8, 0.11], [0, 0.11]];
        bases.forEach(function (b, i) {
          var g = new THREE.LatheGeometry(pts.map(function (v) { return new THREE.Vector2(v[0], v[1]); }), 32);
          var col = G.players[i].color;
          parts.push(P(g, function (j, x, y) { var d = Math.sqrt((x - 0) * (x - 0)); void d; return y > 0.18 ? col : '#FFFFFF'; }, [b.x, 0.02, b.z]));
        });
        var m = K.build(parts, { shiny: true, outline: 0.045 }); scene.add(m);
      })();

      /* ---------------- пончики ---------------- */
      var bumpers = [];
      if (MAP.donuts) {
        [[0, 0, '#FF6F91'], [-0.3, 0.42, '#9B5DE5'], [0.3, -0.42, '#FFB627']].forEach(function (q) {
          var m = K.donut(q[2]); m.scale.setScalar(1.4); m.position.set(q[0] * HX, 0, q[1] * HZ); scene.add(m);
          bumpers.push({ x: q[0] * HX, z: q[1] * HZ, r: 1.45, mesh: m, bump: 0 });
        });
      }

      /* ---------------- кубики (InstancedMesh) ---------------- */
      function inst(geo, mat, max, cast) {
        var m = new THREE.InstancedMesh(geo, mat, max);
        m.frustumCulled = false; m.count = 0; m.castShadow = !!cast; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m;
      }
      var iCube = inst(new THREE.BoxGeometry(CS, CS, CS), K.lit({ color: K.color('#FFFFFF'), roughness: 0.75 }), MAXCUBE, true);
      var iEdge = inst(new THREE.BoxGeometry(CS + 0.11, CS + 0.11, CS + 0.11), new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), side: THREE.BackSide, toneMapped: false }), MAXCUBE);
      var WHITE = K.color('#E9E4F6'), GOLD = K.color('#FFB300');
      var pcol = G.players.map(function (p) { return K.color(p.color); });
      iCube.setColorAt(0, WHITE);
      var shG = new THREE.CircleGeometry(0.75, 16); shG.rotateX(-PI / 2);
      var iShade = inst(shG, new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }), 40);
      var ringG = new THREE.RingGeometry(0.95, 1.35, 28); ringG.rotateX(-PI / 2);
      var iRing = inst(ringG, new THREE.MeshBasicMaterial({ color: K.color('#FFFFFF'), depthWrite: false, toneMapped: false }), N);
      for (var ri = 0; ri < N; ri++) iRing.setColorAt(ri, pcol[ri]);
      iRing.count = N;

      /* ---------------- чайники и волна ---------------- */
      var pots = [-1, 1].map(function (s) {
        var m = K.build([
          P(new THREE.SphereGeometry(1.5, 20, 14), '#5BC0EB', [0, 1.4, 0], null, [1, 0.92, 1]),
          P(new THREE.CylinderGeometry(0.22, 0.4, 2.0, 12), '#5BC0EB', [1.8, 1.9, 0], [0, 0, -0.95]),
          P(new THREE.TorusGeometry(0.8, 0.2, 8, 18, PI * 1.3), '#5BC0EB', [-1.4, 1.5, 0], [0, 0, PI * 0.35]),
          P(new THREE.CylinderGeometry(0.75, 0.85, 0.25, 18), '#FFF8E7', [0, 2.75, 0]),
          P(new THREE.SphereGeometry(0.3, 10, 8), '#FF4F79', [0, 3.05, 0]),
        ], { shiny: true, outline: 0.05 });
        m.position.set(s * (HX + 2.3), -0.4, -HZ * 0.35); if (s > 0) m.rotation.y = PI;
        scene.add(m); return { mesh: m, s: s, tilt: 0 };
      });
      var waveG = new THREE.Group(); waveG.visible = false; scene.add(waveG);
      var teaM = new THREE.MeshBasicMaterial({ color: K.color('#C9762F'), transparent: true, opacity: 0.82, toneMapped: false });
      var crest = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, HZ * 2, 14, 1), teaM);
      crest.rotation.x = PI / 2; crest.scale.set(0.95, 1, 1.15); waveG.add(crest);
      var trail = new THREE.Mesh(new THREE.PlaneGeometry(1, HZ * 2), new THREE.MeshBasicMaterial({ color: K.color('#D9903F'), transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false }));
      trail.rotation.x = -PI / 2; trail.visible = false; scene.add(trail);
      var iFoam = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 8, 6), new THREE.MeshBasicMaterial({ color: K.color('#FFF1DA'), toneMapped: false }), 26);
      iFoam.frustumCulled = false; waveG.add(iFoam);

      var fx = K.fx(scene, { groundAt: function () { return 0; }, max: 170 });
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p3 = new V3(), _s3 = new V3(), _v = new V3(), _v2 = new V3(), _e = new THREE.Euler();

      /* ---------------- камера (неподвижная, весь поднос в кадре) ---------------- */
      var PITCH = 0.98, camC = new V3(0, 0, 0.9), cam = { trauma: 0 };
      function camUpdate(dt) {
        var tf = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9;
        var dist = Math.max((HX + 4.2) / (tf * asp), (HZ * 0.84 + 3.4) / (tf * Math.min(1, asp / (16 / 9))));
        camera.position.set(0, Math.sin(PITCH) * dist, camC.z + Math.cos(PITCH) * dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.6, t = performance.now() / 1000;
          camera.position.x += Math.sin(t * 71) * s; camera.position.z += Math.sin(t * 59) * s;
          cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        }
        camera.lookAt(camC);
      }

      /* ---------------- состояние ---------------- */
      var cubes = [], spawnT = 0.2, over = false, sndT = 0, statusT = 0, rain = false, lastTick = -1;
      var waveN = 0, waveEvery = MAP.donuts ? 14.5 : 17, waveAt = 14, wave = { on: false, warn: false, x: 0, dir: 1, speed: 0 };
      var bodies = [];
      var dbg = G.sugarDbg = { picked: 0, placed: 0, towers: 0, rams: 0, waves: 0, washed: 0, swept: 0, dodged: 0, gold: 0 };
      function setStatus(s, d) { G.status(s); statusT = d || 0; }
      function popAt(text, x, y, z, col) { var pr = T3.project(_v2.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function say(p, s, t) { p.data.emo = s; p.data.emoT = t || 1.2; }

      function towerValue(t) { var v = 0; for (var i = 0; i < t.cubes.length; i++) v += i + 1 + (t.cubes[i].gold ? GOLD_BONUS : 0); return v; }
      function rescore(i) {
        var v = 0, b = bases[i];
        for (var k = 0; k < b.towers.length; k++) v += towerValue(b.towers[k]);
        G.players[i].score = v;
      }

      function spawnCube() {
        var x = 0, z = 0, tries = 0, ok = false;
        while (!ok && tries++ < 20) {
          x = rnd(-HX * 0.68, HX * 0.68); z = rnd(-HZ * 0.68, HZ * 0.68); ok = true;
          for (var i = 0; i < bases.length; i++) if (Math.hypot(x - bases[i].x, z - bases[i].z) < 3.6) ok = false;
          for (i = 0; i < bumpers.length; i++) if (Math.hypot(x - bumpers[i].x, z - bumpers[i].z) < 2.2) ok = false;
          for (i = 0; i < cubes.length; i++) if (cubes[i].state !== 'stack' && Math.hypot(x - cubes[i].x, z - cubes[i].z) < 1.8) ok = false;
        }
        var gold = G.time > 8 && Math.random() < (rain ? 0.14 : 0.07);
        cubes.push({ x: x, z: z, y: 12, vx: 0, vy: 0, vz: 0, yaw: rnd(0, TAU), state: 'fall', gold: gold, by: -1, lid: false, roll: 0 });
        if (gold) { setStatus('Золотой кубик: +' + GOLD_BONUS + '!', 2); G.sfx('ding', { vol: 0.5, pitch: 1.4 }); }
      }

      function pickUp(p, c) {
        var d = p.data;
        c.state = 'carried'; c.by = d.n; d.cube = c; dbg.picked++;
        G.sfx('grab', { vol: 0.5, pitch: 1.3 }); G.buzz(p, 30);
        d.J.squash(0.5);
      }
      function dropCube(p, vx, vz) {
        var d = p.data, c = d.cube;
        if (!c) return;
        d.cube = null; c.state = 'fall'; c.by = -1;
        c.vx = vx + rnd(-2, 2); c.vz = vz + rnd(-2, 2); c.vy = 6;
      }
      function place(p) {
        var d = p.data, c = d.cube, b = bases[d.n];
        var t = b.towers[b.towers.length - 1];
        if (!t || (t.cubes.length >= FULL && b.towers.length < SLOTS.length)) {
          var s = SLOTS[b.towers.length];
          t = { x: b.x + s[0], z: b.z + s[1], cubes: [], done: false }; b.towers.push(t);
        }
        d.cube = null; d.picking = null;
        var lv = t.cubes.length + 1;
        c.state = 'stack'; c.by = d.n; c.x = t.x; c.z = t.z; c.yaw = rnd(-0.12, 0.12); c.drop = 1.4; c.y = 0.13 + CS * (lv - 0.5);
        t.cubes.push(c); dbg.placed++; if (c.gold) dbg.gold++;
        var got = lv + (c.gold ? GOLD_BONUS : 0);
        rescore(d.n);
        popAt('+' + got, t.x, c.y + 1.4, t.z, p.color);
        G.sfx('clunk', { vol: 0.45, pitch: 0.9 + lv * 0.14 }); G.buzz(p, 40);
        fx.burst('dust', { x: t.x, y: c.y - CS / 2, z: t.z }, { n: 4, power: 0.35 });
        if (lv === FULL && !t.done) {
          t.done = true; dbg.towers++;
          say(p, pick(['Готово!', 'Неразмокаемая!', 'Башня!']), 1.5);
          d.J.celebrate(); G.sfx('coin', { vol: 0.7 }); G.sfx('fanfare', { vol: 0.25, pitch: 1.4 });
          fx.burst('confetti', { x: t.x, y: c.y + 1, z: t.z }, { n: 22, colors: [p.color, '#FFFFFF', '#FFD23F'] });
        }
      }

      function ram(p, q) {
        var d = p.data, b = d.b, o = q.data.b;
        var nx = o.x - b.x, nz = o.z - b.z, l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        dbg.rams++;
        d.dash = 0;
        o.vx = nx * 12; o.vz = nz * 12; o.vy = 6; o.grounded = false;
        b.vx *= 0.3; b.vz *= 0.3;
        q.data.stun = 0.7; q.data.J.hit(0.7, nx, nz);
        if (q.data.cube) { dropCube(q, nx * 4, nz * 4); say(q, pick(['Мой кубик!', 'Эй!', 'Ах ты!']), 1); }
        fx.burst('stars', { x: o.x, y: 1.6, z: o.z }, { n: 5, power: 0.6 });
        G.sfx('splat', { vol: 0.5, pitch: 1.3 }); G.sfx('bump', { vol: 0.5 });
        G.shake(5); cam.trauma = Math.min(1, cam.trauma + 0.2);
        G.buzz(q, 140); G.buzz(p, 50);
      }

      function control(p, dt) {
        var d = p.data, b = d.b, inp = G.frozen ? ZERO : p.inp;
        d.dashCd -= dt; d.dash -= dt;
        if (d.stun > 0) { d.stun -= dt; var f = Math.exp(-1.8 * dt); b.vx *= f; b.vz *= f; return; }
        var sp = d.cube ? CARRY : SPEED;
        var moving = Math.hypot(inp.x, inp.y) > 0.35;
        var jumped = K.move(b, inp, 0, { dt: dt, speed: d.dash > 0 ? 14 : sp, accel: moving ? 55 : 40, airAccel: d.dash > 0 ? 4 : 26, jump: JUMP });
        if (jumped) {
          G.sfx('boing', { vol: 0.25, pitch: 1 + Math.random() * 0.2 });
          if (moving && d.dashCd <= 0 && !d.cube) {   // прыжок-таран (только с пустыми руками)
            d.dash = 0.38; d.dashCd = 1.3;
            b.vx = Math.sin(b.facing) * 14; b.vz = Math.cos(b.facing) * 14; b.vy = 8;
            G.sfx('whoosh', { vol: 0.45 });
          }
        }
        if (inp.bPressed && !d.cube) {
          var best = null, bd = 2.1;
          for (var i = 0; i < cubes.length; i++) {
            var c = cubes[i]; if (c.state !== 'loose') continue;
            var dd = Math.hypot(c.x - b.x, c.z - b.z);
            if (dd < bd && b.y < 3) { bd = dd; best = c; }
          }
          if (best) pickUp(p, best); else d.J.poke(Math.sin(b.facing), Math.cos(b.facing), 0.3);
        }
        if (d.cube && Math.hypot(b.x - bases[d.n].x, b.z - bases[d.n].z) < 3 && b.y < JR + 1.2) place(p);
      }

      function collide() {
        var i, j, k;
        for (i = 0; i < G.players.length; i++) {
          var p = G.players[i], d = p.data, b = d.b;
          if (d.dash > 0) for (j = 0; j < G.players.length; j++) {
            var q = G.players[j]; if (q === p || q.data.stun > 0) continue;
            var o = q.data.b;
            if (Math.hypot(o.x - b.x, o.z - b.z) < 2.3 && Math.abs(o.y - b.y) < 1.8) { ram(p, q); break; }
          }
          for (j = 0; j < bumpers.length; j++) {
            var m = bumpers[j]; if (b.y > 2.2) continue;
            var ex = b.x - m.x, ez = b.z - m.z, e = Math.hypot(ex, ez), lim = m.r + JR * 0.8;
            if (e >= lim || e < 1e-6) continue;
            ex /= e; ez /= e; b.x = m.x + ex * lim; b.z = m.z + ez * lim;
            var vn = b.vx * ex + b.vz * ez;
            if (vn < 0) { b.vx -= 1.8 * vn * ex; b.vz -= 1.8 * vn * ez; if (vn < -4) { m.bump = 1; d.J.poke(ex, ez, 0.6); G.sfx('boing', { vol: 0.3, pitch: 0.8 }); } }
          }
          for (j = 0; j < bases.length; j++) for (k = 0; k < bases[j].towers.length; k++) {
            var t = bases[j].towers[k]; if (!t.cubes.length || b.y - JR > t.cubes.length * CS) continue;
            var tx = b.x - t.x, tz = b.z - t.z, tl = Math.hypot(tx, tz), min = CS * 0.6 + JR * 0.95;
            if (tl >= min || tl < 1e-6) continue;
            b.x = t.x + tx / tl * min; b.z = t.z + tz / tl * min;
          }
          // рассыпанные кубики отодвигаются телом, а не проходят сквозь желейку
          for (j = 0; j < cubes.length; j++) {
            var lc = cubes[j]; if (lc.state !== 'loose' || b.y - JR > CS) continue;
            var lx = lc.x - b.x, lz = lc.z - b.z, ll = Math.hypot(lx, lz), need = JR * 0.95 + CS * 0.55;
            if (ll >= need) continue;
            if (ll < 1e-4) { lx = Math.sin(b.facing); lz = Math.cos(b.facing); ll = 1; }
            lc.x = clamp(b.x + lx / ll * need, -HX + 0.8, HX - 0.8); lc.z = clamp(b.z + lz / ll * need, -HZ + 0.8, HZ - 0.8);
          }
        }
      }

      function updateCubes(dt) {
        for (var i = cubes.length - 1; i >= 0; i--) {
          var c = cubes[i];
          if (c.drop > 0) c.drop = Math.max(0, c.drop - dt * 6);
          if (c.state === 'fall') {
            c.vy -= 30 * dt; c.y += c.vy * dt; c.x += c.vx * dt; c.z += c.vz * dt;
            c.x = clamp(c.x, -HX + 0.8, HX - 0.8); c.z = clamp(c.z, -HZ + 0.8, HZ - 0.8);
            if (c.y <= CS / 2) {
              c.y = CS / 2;
              if (c.vy < -7) { c.vy *= -0.25; c.vx *= 0.4; c.vz *= 0.4; if (sndT <= 0) { G.sfx('plop', { vol: 0.3, pitch: 1.5 }); sndT = 0.12; } fx.burst('dust', { x: c.x, y: 0.15, z: c.z }, { n: 3, power: 0.3 }); }
              else { c.state = 'loose'; c.vy = c.vx = c.vz = 0; }
            }
          } else if (c.state === 'washed') {
            c.roll += dt; c.x += c.vx * dt; c.vy -= 24 * dt; c.y = Math.max(0.2, c.y + c.vy * dt); c.yaw += dt * 6;
            if (c.roll > 0.8 || Math.abs(c.x) > HX) cubes.splice(i, 1);
          }
        }
        for (i = 0; i < bumpers.length; i++) { var m = bumpers[i]; m.bump = Math.max(0, m.bump - dt * 3); var s = 1.4 * (1 + Math.sin(m.bump * 12) * m.bump * 0.18); m.mesh.scale.set(s, 1.4, s); }
      }

      /* ---------------- волна ---------------- */
      function washBase(b) {
        var lost = 0;
        for (var k = 0; k < b.towers.length; k++) {
          var t = b.towers[k];
          if (t.done || !t.cubes.length) continue;
          var gone = t.cubes.splice(0, Math.min(2, t.cubes.length));
          gone.forEach(function (c) { c.state = 'washed'; c.roll = 0; c.vx = wave.dir * rnd(7, 11); c.vy = rnd(1, 4); });
          t.cubes.forEach(function (c, i) { var ny = 0.13 + CS * (i + 0.5); c.drop = Math.min(2, c.y - ny); c.y = ny; });
          lost += gone.length;
          fx.burst('drops', { x: t.x, y: 0.6, z: t.z }, { color: '#C9762F', n: 12, power: 0.6 });
        }
        if (lost) { dbg.washed += lost; rescore(b.i); var p = G.players[b.i]; say(p, pick(['Размыло!', 'Моя башня!', 'Ну нет!']), 1.4); G.buzz(p, 200); popAt('−' + lost + (lost === 1 ? ' кубик' : lost < 5 ? ' кубика' : ' кубиков'), b.x, 3, b.z, '#D7263D'); }
      }
      function updateWave(dt) {
        var i;
        if (!wave.on && !wave.warn && waveAt - G.time <= 2.6 && waveAt < TIME - 4) {
          wave.warn = true; wave.dir = waveN % 2 ? -1 : 1; waveN++;
          G.players.forEach(function (p) { p.data.dodge = Math.random() < 0.35 + LV * 0.6; p.data.jumpAt = rnd(0.12, 0.26); });
          setStatus(wave.dir > 0 ? 'Чай слева! Прыгай! ▶' : '◀ Чай справа! Прыгай!', 2.6);
          G.sfx('whistle', { vol: 0.5, pitch: 0.8 });
        }
        for (i = 0; i < 2; i++) {
          var pt = pots[i], act = wave.warn && pt.s === -wave.dir;
          pt.tilt += ((act || (wave.on && pt.s === -wave.dir) ? 1 : 0) - pt.tilt) * Math.min(1, dt * 4);
          pt.mesh.rotation.z = -pt.tilt * 0.75;
          pt.mesh.position.y = -0.4 + pt.tilt * 1.2 + (act ? Math.sin(G.time * 26) * 0.12 : 0);
        }
        if (wave.warn && G.time >= waveAt) {
          wave.warn = false; wave.on = true; wave.x = -wave.dir * (HX + 1); wave.speed = (HX * 2 + 2) / 2.3; waveAt += waveEvery;
          G.players.forEach(function (p) { p.data.wet = false; });
          bases.forEach(function (b) { b.wet = false; });
          dbg.waves++; G.sfx('slurp', { vol: 0.8, pitch: 0.7 }); G.sfx('whoosh', { vol: 0.6, pitch: 0.6 }); G.shake(5);
        }
        waveG.visible = wave.on;
        if (!wave.on) { trail.visible = trail.visible && (trail.material.opacity -= dt * 0.35) > 0.02; return; }
        wave.x += wave.dir * wave.speed * dt;
        var x0 = -wave.dir * HX, edge = clamp(wave.x, -HX, HX), len = Math.abs(edge - x0);
        trail.visible = len > 0.2; trail.material.opacity = 0.38; trail.scale.x = Math.max(0.01, len); trail.position.set((x0 + edge) / 2, 0.05, 0);
        crest.position.set(0, 0.1, 0); waveG.position.x = wave.x; waveG.visible = Math.abs(wave.x) < HX + 0.6;
        for (i = 0; i < 26; i++) {
          var fz = -HZ + (i + 0.5) / 26 * HZ * 2, s = 0.8 + Math.sin(G.time * 11 + i * 1.7) * 0.35;
          _m4.compose(_p3.set(wave.dir * 0.35, 1.05 + Math.sin(G.time * 9 + i) * 0.2, fz), _q.identity(), _s3.set(s, s, s)); iFoam.setMatrixAt(i, _m4);
        }
        iFoam.instanceMatrix.needsUpdate = true;
        G.players.forEach(function (p) {
          var d = p.data, b = d.b;
          if (d.wet || (b.x - wave.x) * wave.dir > 0.8) return;
          d.wet = true;
          if (b.y > JR + 0.75) { dbg.dodged++; say(p, pick(['Хоп!', 'Мимо!', 'Не достал!']), 0.9); return; }
          dbg.swept++;
          b.vx = wave.dir * 15; b.vy = 7; b.grounded = false; d.stun = 0.85; d.dash = 0;
          d.J.hit(0.8, wave.dir, 0); dropCube(p, wave.dir * 6, 0);
          fx.burst('drops', { x: b.x, y: 1, z: b.z }, { color: '#C9762F', n: 9, power: 0.6 });
          G.buzz(p, 180);
        });
        bases.forEach(function (bs) { if (!bs.wet && (bs.x - wave.x) * wave.dir <= 0) { bs.wet = true; washBase(bs); } });
        cubes.forEach(function (c) {
          if (c.state === 'loose' && Math.abs(c.x - wave.x) < 1) { c.state = 'washed'; c.roll = 0; c.vx = wave.dir * rnd(8, 14); c.vy = 4; }
        });
        if (wave.x * wave.dir > HX + 1.5) wave.on = false;
      }

      /* ---------------- боты ---------------- */
      function steer(p, tx, tz) {
        var b = p.data.b, dx = tx - b.x, dz = tz - b.z, l = Math.hypot(dx, dz) || 1;
        for (var i = 0; i < bumpers.length; i++) {
          var m = bumpers[i], ex = m.x - b.x, ez = m.z - b.z, e = Math.hypot(ex, ez);
          if (e < m.r + 2 && ex * dx + ez * dz > 0) { var side = ex * dz - ez * dx > 0 ? 1 : -1; dx += -ez / e * side * l * 0.9; dz += ex / e * side * l * 0.9; }
        }
        var n = Math.hypot(dx, dz) || 1, k = 0.7 + LV * 0.3;
        p.inp.x = dx / n * k; p.inp.y = dz / n * k;
        return l;
      }
      function bot(p, dt) {
        var d = p.data, b = d.b, inp = p.inp, i;
        if (!b) return;
        d.holdA -= dt; inp.a = d.holdA > 0; inp.b = false;
        inp.x = inp.y = 0;
        if (d.stun > 0) return;
        d.think -= dt;
        var base = bases[d.n];
        // прыжок через волну
        if (wave.on && d.dodge && !d.wet && b.grounded) {
          var gap = (b.x - wave.x) * wave.dir;
          if (gap > 0 && gap < wave.speed * d.jumpAt + 0.8) { d.holdA = 0.35; inp.a = true; }
        }
        if (d.cube) { steer(p, base.x, base.z); return; }
        if (d.think <= 0) {
          d.think = 0.18 + (1 - LV) * 0.45 + Math.random() * 0.1;
          d.prey = null; d.goal = null;
          // кто-то несёт кубик рядом — тараним
          if (d.dashCd <= 0 && Math.random() < 0.12 + LV * 0.22) {
            var pd = 7;
            for (i = 0; i < G.players.length; i++) {
              var q = G.players[i]; if (q === p || !q.data.cube) continue;
              var dd = Math.hypot(q.data.b.x - b.x, q.data.b.z - b.z) - Math.min(3, q.score / 12);
              if (dd < pd) { pd = dd; d.prey = q; }
            }
          }
          if (!d.prey) {
            var best = null, bs = 1e9;
            for (i = 0; i < cubes.length; i++) {
              var c = cubes[i]; if (c.state !== 'loose' && c.state !== 'fall') continue;
              var s = Math.hypot(c.x - b.x, c.z - b.z) + 0.35 * Math.hypot(c.x - base.x, c.z - base.z) - (c.gold ? 6 : 0) + (c.state === 'fall' ? 2 : 0);
              for (var j = 0; j < G.players.length; j++) {   // не бежим всей толпой за одним кубиком
                var o = G.players[j]; if (o === p || o.data.goal !== c) continue;
                if (Math.hypot(c.x - o.data.b.x, c.z - o.data.b.z) < Math.hypot(c.x - b.x, c.z - b.z)) s += 9;
              }
              if (s < bs) { bs = s; best = c; }
            }
            d.goal = best;
          }
        }
        if (d.prey) {
          if (!d.prey.data.cube) { d.prey = null; return; }
          var o2 = d.prey.data.b, l2 = steer(p, o2.x + o2.vx * 0.2, o2.z + o2.vz * 0.2);
          if (l2 < 4.2 && b.grounded && d.dashCd <= 0) { d.holdA = 0.2; inp.a = true; }
          return;
        }
        var g = d.goal;
        if (g && (g.state === 'loose' || g.state === 'fall')) {
          var l = steer(p, g.x, g.z);
          if (g.state === 'loose' && l < 1.6) { inp.b = !d.bWas; }
          else if (g.state === 'fall' && l < 1) { inp.x = inp.y = 0; }
        } else steer(p, base.x * 0.4, base.z * 0.4);
        d.bWas = inp.b;
      }

      /* ---------------- кадр ---------------- */
      function writeInstances() {
        var n = 0, sh = 0, i, c;
        function put(x, y, z, yaw, sx, sy, sz, col, rz) {
          if (n >= MAXCUBE) return;
          _e.set(0, yaw, rz || 0); _q.setFromEuler(_e);
          _m4.compose(_p3.set(x, y, z), _q, _s3.set(sx, sy, sz));
          iCube.setMatrixAt(n, _m4); iEdge.setMatrixAt(n, _m4); iCube.setColorAt(n, col); n++;
        }
        for (i = 0; i < cubes.length; i++) {
          c = cubes[i];
          if (c.state === 'carried') {
            var d = G.players[c.by].data, b = d.b;
            c.x = b.x; c.z = b.z; c.y = b.y + 2.25 + Math.sin(G.time * 10) * 0.06;
          }
          var k = c.state === 'washed' ? Math.max(0.2, 1 - c.roll) : 1;
          var wob = c.gold && c.state === 'loose' ? Math.abs(Math.sin(G.time * 5)) * 0.25 : 0;
          put(c.x, c.y + (c.drop || 0) + wob, c.z, c.yaw, k, k, k, c.gold ? GOLD : WHITE, c.state === 'washed' ? c.roll * 7 : 0);
          if (c.state === 'fall' && c.y > 1.2 && sh < 40) {
            var sc = clamp(1.2 - c.y / 14, 0.35, 1);
            _m4.compose(_p3.set(c.x, 0.07, c.z), _q.identity(), _s3.set(sc, 1, sc)); iShade.setMatrixAt(sh++, _m4);
          }
        }
        // глазурь на достроенных башнях
        for (i = 0; i < bases.length; i++) for (var t = 0; t < bases[i].towers.length; t++) {
          var tw = bases[i].towers[t];
          if (tw.done && tw.cubes.length) { var top = tw.cubes[tw.cubes.length - 1]; put(tw.x, top.y + (top.drop || 0) + CS / 2 + 0.11, tw.z, top.yaw, 1.14, 0.26, 1.14, pcol[i], 0); }
        }
        iCube.count = iEdge.count = n; iShade.count = sh;
        iCube.instanceMatrix.needsUpdate = iEdge.instanceMatrix.needsUpdate = iShade.instanceMatrix.needsUpdate = true;
        if (iCube.instanceColor) iCube.instanceColor.needsUpdate = true;
      }
      function updateJellies(dt) {
        for (var i = 0; i < G.players.length; i++) {
          var p = G.players[i], d = p.data, b = d.b;
          d.J.update(dt, { x: b.x, y: b.y - JR, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, grounded: b.grounded, facing: b.facing, ground: 0 });
          _m4.compose(_p3.set(b.x, 0.09, b.z), _q.identity(), _s3.set(1, 1, 1)); iRing.setMatrixAt(i, _m4);
          if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
        }
        iRing.instanceMatrix.needsUpdate = true;
      }
      function physics(dt) {
        K.step(bodies, dt, { gravity: -32, bounds: { minX: -HX, maxX: HX, minZ: -HZ, maxZ: HZ } });
        collide();
      }

      function result() {
        if (over) return;
        over = true; wave.on = false; waveG.visible = false; trail.visible = false;
        G.players.forEach(function (p, i) { rescore(i); if (p.data.cube) dropCube(p, 0, 0); });
        var list = G.players.slice().sort(function (a, b) { return (b.score - a.score) || (count(b) - count(a)); });
        var groups = [];
        list.forEach(function (p) {
          var g = groups[groups.length - 1];
          if (g && g[0].score === p.score && count(g[0]) === count(p)) g.push(p); else groups.push([p]);
        });
        groups[0].forEach(function (p) { p.data.J.celebrate(); say(p, 'Сладкая победа!', 9); });
        setStatus('');
        G.finish(groups);
      }
      function count(p) { var n = 0; bases[p.data.n].towers.forEach(function (t) { n += t.cubes.length; }); return n; }

      /* ---------------- 2D поверх ---------------- */
      function draw(ctx) {
        var D = G.draw, i, p, d, pr, tags = [];
        ctx.font = '22px Pangolin, cursive';
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; if (!d.J) continue;
          d.J.top(_v); if (d.cube) _v.y += 1.3;
          pr = T3.project(_v); if (pr.visible === false) continue;
          var label = p.name + '  ' + p.score;
          tags.push({ p: p, label: label, x: clamp(pr.x, 80, 1520), y: Math.max(112, pr.y - 4), w: ctx.measureText(label).width + 26, h: 30 });
        }
        K.declutter(tags, { gap: 2 });
        for (i = 0; i < tags.length; i++) {
          p = tags[i].p; d = p.data;
          var x = tags[i].x + tags[i].dx, y = tags[i].y + tags[i].dy - 14, w = tags[i].w;
          ctx.fillStyle = p.color; D.rr(ctx, x - w / 2, y - 15, w, 30, 12); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
          D.text(ctx, tags[i].label, x, y + 1, { size: 22, font: 'hand', color: '#FFFFFF', outline: 5 });
          if (d.emo && !over) {
            var tw = ctx.measureText(d.emo).width + 22;
            ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x - tw / 2, y - 50, tw, 30, 13); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
            D.text(ctx, d.emo, x, y - 35, { size: 22, font: 'hand' });
          }
        }
        // подсказка «своё блюдце» тем, кто несёт кубик
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i];
          if (!p.data.cube || p.bot) continue;
          pr = T3.project(_v.set(bases[i].x, 0.4, bases[i].z + 2.3));
          D.text(ctx, 'сюда!', pr.x, pr.y + Math.sin(G.time * 8) * 4, { size: 28, font: 'hand', color: p.color, outline: 8, outlineColor: '#FFFFFF' });
        }
      }

      return {
        start: function () {
          G.players.forEach(function (p, i) {
            var d = p.data, base = bases[i];
            p.score = 0;
            var bx = base.x * 0.6, bz = base.z * 0.6;
            d.b = K.body({ x: bx, z: bz, r: JR, facing: Math.atan2(-bx, -bz) }); d.b.tag = p;
            d.J = K.jelly(p.look, { r: 1.05, facing: d.b.facing }); scene.add(d.J.group); d.J.spawn();
            Object.assign(d, { n: i, cube: null, stun: 0, dash: 0, dashCd: 0, emo: null, emoT: 0, think: rnd(0, 0.4), goal: null, prey: null, holdA: 0, dodge: false, jumpAt: 0.2, wet: false, bWas: false });
          });
          bodies = G.players.map(function (p) { return p.data.b; });
          for (var i = 0; i < N + 2; i++) { spawnCube(); var c = cubes[cubes.length - 1]; c.y = 4 + i * 1.2; c.gold = false; }
          updateJellies(0.001); writeInstances(); camUpdate(0);
        },

        update: function (dt) {
          sndT -= dt;
          if (!rain && G.left <= 15) { rain = true; setStatus('Сладкий дождь! Кубики сыплются!', 2.5); G.sfx('fanfare', { vol: 0.5, pitch: 1.2 }); G.shake(5); }
          var sec = Math.ceil(G.left);
          if (sec <= 5 && sec > 0 && sec !== lastTick) { lastTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }
          spawnT -= dt;
          var free = 0;
          for (var i = 0; i < cubes.length; i++) if (cubes[i].state === 'loose' || cubes[i].state === 'fall') free++;
          if (spawnT <= 0 && free < N + 1 + (rain ? N : 0)) { spawnCube(); spawnT = (rain ? 0.7 : 1.7) * 2.4 / (N + 0.4); }
          for (i = 0; i < G.players.length; i++) control(G.players[i], dt);
          physics(dt);
          updateWave(dt);
          updateCubes(dt);
          updateJellies(dt);
          writeInstances();
          fx.update(dt);
          camUpdate(dt);
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        },

        idle: function (dt) {
          G.players.forEach(function (p) { var b = p.data.b, f = Math.exp(-5 * dt); b.vx *= f; b.vz *= f; if (!over) p.data.J.lookAt(camera.position); });
          physics(dt);
          updateCubes(dt);
          updateJellies(dt);
          writeInstances();
          if (over && Math.random() < dt * 2.5) {
            var top = G.players.reduce(function (a, b) { return b.score > a.score ? b : a; });
            top.data.J.celebrate();
            fx.burst('confetti', { x: rnd(-HX * 0.5, HX * 0.5), y: 5, z: rnd(-4, 4) }, { n: 20, colors: [top.color, '#FFFFFF', '#FFD23F'] });
          }
          fx.update(dt); camUpdate(dt);
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        },

        bot: bot,
        timeUp: result,
        draw: draw,
        destroy: function () {
          G.players.forEach(function (p) { if (p.data.J) { scene.remove(p.data.J.group); p.data.J.dispose(); p.data.J = null; p.data.b = null; } });
          fx.dispose();
          K.dispose(scene);
          [iCube, iEdge, iShade, iRing, iFoam].forEach(function (m) { if (m.dispose) m.dispose(); });
          own.forEach(function (t) { t.dispose(); });
          cubes.length = 0;
        },
      };
    },
  });
})();
