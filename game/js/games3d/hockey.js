/* ЖЕЛЕЙКИ — 3D-мини-игра «Хоккей на масле» (id 'hockey', командная).
   Огромная сковорода-каток, вместо шайбы — кусок масла: скользит, отскакивает от бортиков и тает
   (меньше и быстрее, после гола — свежий). Ворота — открытые тостеры. До 5 голов или по времени; ничья — «золотой гол» 15 с.
   Джойстик — скольжение по инерции · «Прыжок» · «Удар»: держи — копи силу, отпусти у масла — удар; рядом соперник — толчок.
   Раз в ~15 с: клубника (один гигантский удар) или солонка (пятно, где не скользко).
   Карты (G.map): 'rink' Каток; 'donuts' Пончики-отбойники; 'hill' Горка посередине. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = {
    rink: { name: 'Сковорода-каток' },
    donuts: { name: 'Пончики-отбойники', donuts: true },
    hill: { name: 'Горка посередине', hill: true },
  };
  var MAP_LIST = ['rink', 'donuts', 'hill'];
  var TEAMS = [
    { name: 'Клубника', who: 'клубники', col: '#FF4F79', dark: '#A8204A', tint: 'rgba(255,79,121,0.20)' },
    { name: 'Мята', who: 'мяты', col: '#2EC4B6', dark: '#14756C', tint: 'rgba(46,196,182,0.22)' },
  ];
  var REG_TIME = 80, GOLD_TIME = 15, WIN_GOALS = 5;
  var R = 0.95, SPEED = 8.6, JUMP = 11.5, CHARGE_T = 0.75, BR0 = 1.15, BR_MIN = 0.62;
  var LINES = {
    goal: ['Гооол!', 'В тостер!', 'Поджарил!', 'Масло дома!'],
    own: ['Ой, не туда…', 'Это не я!', 'Оно само!'],
    hit: ['Ай!', 'Эй!', 'Мой бок!', 'Скользко!'],
    big: ['Ягодная мощь!', 'Берегись!'],
  };
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }

  ZH.registerGame({
    id: 'hockey', dim: '3d',
    name: 'Хоккей на масле',
    goal: 'Загоните кусок масла в тостер соперника! Пять голов — победа. Масло тает и разгоняется.',
    controls: 'Джойстик — скольжение · «Прыжок» · «Удар»: держи и отпусти у масла — чем дольше, тем сильнее. Рядом соперник — толчок',
    pad: { layout: 'move', a: 'Прыжок', b: 'Удар' },
    time: REG_TIME, elimination: false, showScores: false, team: true,
    maps: MAP_LIST.map(function (id) { return { id: id, name: MAPS[id].name }; }),

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.65 : G.level;
      var MAP = MAPS[G.map] || MAPS.rink;
      var Z = G.roomy || 1;
      var HX = 14.5 * Z, HZ = 8.4 * Z, CR = 4.2, GW = 7 + (Z - 1) * 5;
      var BIG = Z > 1;   // 5–8 участников: в «золотом голе» ворота разъезжаются, масло быстрее, вратарей нет
      var gate = GW / 2, gateTo = GW / 2;   // половина проёма: сейчас и куда едет
      var GATE_MAX = Math.min(GW / 2 * 1.75, HZ - CR - 0.15);
      var own = [];
      function keep(x) { own.push(x); return x; }

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 4, mapSize: 1024, fog: false, fov: 38 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);
      var under = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), K.mat('#E3C9A2', { rough: 0.95 }));
      under.rotation.x = -PI / 2; under.position.y = -0.04; under.receiveShadow = true; scene.add(under);
      scene.add(K.kitchenRoom({ w: HX * 2 + 18, d: HZ * 2 + 12, h: 16 }));

      // дно сковороды: рисуется один раз
      (function () {
        var c = document.createElement('canvas'); c.width = 768; c.height = Math.round(768 * HZ / HX);
        var x = c.getContext('2d'), W = c.width, H = c.height, k = W / (HX * 2), i;
        x.fillStyle = '#8C84A8'; x.fillRect(0, 0, W, H);
        x.fillStyle = TEAMS[0].tint; x.fillRect(0, 0, W / 2, H);
        x.fillStyle = TEAMS[1].tint; x.fillRect(W / 2, 0, W / 2, H);
        x.lineCap = 'round';
        for (i = 0; i < 70; i++) {   // разводы масла
          x.strokeStyle = 'rgba(255,240,190,' + (0.06 + Math.random() * 0.14) + ')'; x.lineWidth = 3 + Math.random() * 9;
          var sx = Math.random() * W, sy = Math.random() * H;
          x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + 20, sy - 16, sx + 46, sy - 8); x.stroke();
        }
        x.strokeStyle = '#FFF4D8'; x.lineWidth = 7;
        x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2, H); x.stroke();
        x.beginPath(); x.arc(W / 2, H / 2, 3.1 * k, 0, TAU); x.stroke();
        for (i = 0; i < 2; i++) {   // вратарские дуги
          x.strokeStyle = TEAMS[i].col; x.lineWidth = 9;
          x.beginPath(); x.arc(i ? W : 0, H / 2, (GW / 2 + 0.6) * k, i ? PI / 2 : -PI / 2, i ? PI * 1.5 : PI / 2); x.stroke();
        }
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        t.repeat.set(1 / (HX * 2), 1 / (HZ * 2)); t.offset.set(0.5, 0.5);
        var s = new THREE.Shape(), a = HX, b = HZ, r = CR;
        s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -PI / 2, 0, false);
        s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, PI / 2, false);
        s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, PI / 2, PI, false);
        s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, PI, PI * 1.5, false);
        var m = new THREE.Mesh(new THREE.ShapeGeometry(s, 10), K.lit({ map: t, roughness: 0.6, metalness: 0 }));
        m.rotation.x = -PI / 2; m.position.y = 0.012; m.receiveShadow = true; scene.add(m);
      })();

      // бортик сковороды (с проёмами у ворот) и ручка
      var sides = [];
      (function () {
        var parts = [], pts = [], i, j, n;
        function arc(cx, cz, a0, a1) { for (j = 0; j <= 8; j++) { var a = a0 + (a1 - a0) * j / 8; pts.push([cx + Math.cos(a) * (CR + 0.3), cz + Math.sin(a) * (CR + 0.3)]); } }
        arc(HX - CR, -HZ + CR, -PI / 2, 0); arc(HX - CR, HZ - CR, 0, PI / 2); arc(-HX + CR, HZ - CR, PI / 2, PI); arc(-HX + CR, -HZ + CR, PI, PI * 1.5);
        pts.push(pts[0]);
        function seg(ax, az, bx, bz) {
          var dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.05) return;
          var yaw = Math.atan2(-dz, dx), mx = (ax + bx) / 2, mz = (az + bz) / 2;
          parts.push(P(K.rbox(l + 0.28, 0.75, 0.6, 0.2, 2), '#3F3656', [mx, 0.37, mz], [0, yaw, 0]));
          parts.push(P(K.rbox(l + 0.3, 0.16, 0.68, 0.07, 1), '#6D6488', [mx, 0.8, mz], [0, yaw, 0]));
        }
        for (i = 0; i < pts.length - 1; i++) {
          var a = pts[i], b = pts[i + 1];
          if (Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[0]) > HX) {   // боковая сторона с воротами
            var sg = b[1] > a[1] ? 1 : -1;
            sides.push({ x: a[0], sz: -sg, end: Math.abs(a[1]) }, { x: a[0], sz: sg, end: Math.abs(b[1]) });
          } else {
            n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
            for (j = 0; j < n; j++) seg(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n, a[0] + (b[0] - a[0]) * (j + 1) / n, a[1] + (b[1] - a[1]) * (j + 1) / n);
          }
        }
        parts.push(P(K.rbox(1.3, 0.5, 4.2, 0.24, 2), '#8A5A33', [HX * 0.45, 0.6, -HZ - 2.7]));
        parts.push(P(K.rbox(0.8, 0.3, 1.0, 0.1, 2), '#B0B8C4', [HX * 0.45, 0.55, -HZ - 0.75]));
        scene.add(K.build(parts, { outline: 0.05 }));
      })();
      function sideRim(q) {
        var m = K.build([P(K.rbox(0.6, 0.75, 1, 0.2, 2), '#3F3656', [0, 0.37, 0]), P(K.rbox(0.68, 0.16, 1.02, 0.07, 1), '#6D6488', [0, 0.8, 0])], { outline: 0.05 });
        m.position.x = q.x; scene.add(m); q.mesh = m;
      }
      sides.forEach(sideRim);
      function fitSides() {
        for (var i = 0; i < sides.length; i++) {
          var q = sides[i], from = gate + 0.2, len = q.end + 0.15 - from;
          q.mesh.visible = len > 0.15;
          q.mesh.scale.z = Math.max(0.01, len); q.mesh.position.z = q.sz * (from + len / 2);
        }
      }
      fitSides();

      // ворота-тостеры
      var toasters = [];
      [-1, 1].forEach(function (sd, t) {
        var col = TEAMS[t].col, g = GW / 2, parts = [];
        parts.push(P(K.rbox(2.6, 2.1, GW + 1.4, 0.5, 3), '#E9EEF2', [1.75, 1.05, 0]));
        parts.push(P(K.rbox(0.1, 1.45, GW - 0.2, 0.04, 1), '#2B1A3D', [0.42, 0.78, 0]));   // открытая пасть
        for (var i = 0; i < 4; i++) parts.push(P(K.rbox(0.06, 1.15, 0.16, 0.02, 1), '#FF8A3D', [0.35, 0.75, -g + 0.9 + i * (GW - 1.8) / 3]));
        parts.push(P(K.rbox(0.8, 2.0, 0.5, 0.2, 2), col, [0.2, 1.0, -g - 0.25]));
        parts.push(P(K.rbox(0.8, 2.0, 0.5, 0.2, 2), col, [0.2, 1.0, g + 0.25]));
        parts.push(P(K.rbox(0.8, 0.45, GW + 1.0, 0.18, 2), col, [0.2, 1.95, 0]));
        parts.push(P(K.rbox(0.5, 0.12, GW - 1.0, 0.05, 1), '#2B1A3D', [1.3, 2.12, 0]));
        parts.push(P(K.rbox(0.5, 0.12, GW - 1.0, 0.05, 1), '#2B1A3D', [2.3, 2.12, 0]));
        parts.push(P(new THREE.SphereGeometry(0.3, 12, 8), '#FFD23F', [2.0, 1.2, g + 0.85]));
        var m = K.build(parts, { shiny: true, outline: 0.05 });
        m.position.set(sd * HX, 0, 0); if (sd < 0) m.rotation.y = PI;
        scene.add(m); toasters.push({ mesh: m, sd: sd, bump: 0 });
      });
      var toast = K.build([P(K.rbox(0.35, 1.7, 1.9, 0.16, 2), '#C98B55', [0, 0, 0]), P(K.rbox(0.4, 1.4, 1.6, 0.14, 2), '#FFE3A8', [0, -0.02, 0])], { outline: 0.05 });
      toast.visible = false; scene.add(toast);
      var toastS = { t: 9, x: 0, team: 0 };

      /* ---------------- препятствия ---------------- */
      var bumpers = [];
      [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { bumpers.push({ x: sx * HX, z: sz * GW / 2, r: 0.35, post: true }); }); });
      if (MAP.donuts) {
        var spots = [[-0.36, -0.48], [0.36, 0.48], [0.36, -0.48], [-0.36, 0.48]];
        spots.forEach(function (s, i) {
          var m = K.donut(['#FF6F91', '#9B5DE5', '#FFB627', '#4D6BFE'][i]); m.scale.setScalar(1.25);
          m.position.set(s[0] * HX, 0, s[1] * HZ); scene.add(m);
          bumpers.push({ x: s[0] * HX, z: s[1] * HZ, r: 1.35, mesh: m, bump: 0 });
        });
      }
      var HR = MAP.hill ? HZ * 0.68 : 0, HH = 1.0;
      function ground(x, z) { if (!HR) return 0; var k = 1 - (x * x + z * z) / (HR * HR); return k > 0 ? HH * k : 0; }
      if (HR) {
        var hg = new THREE.RingGeometry(0.01, HR, 40, 8), hp = hg.attributes.position, hi;
        for (hi = 0; hi < hp.count; hi++) { var vx = hp.getX(hi), vy = hp.getY(hi); hp.setZ(hi, Math.max(0, HH * (1 - (vx * vx + vy * vy) / (HR * HR)))); }
        hg.computeVertexNormals();
        var hc = document.createElement('canvas'); hc.width = hc.height = 256;
        (function () {   // кольца и стрелки «вниз по склону»
          var x = hc.getContext('2d'), i;
          var RC = ['#8F83B8', '#A195C9', '#B8AEDA', '#D3CCEA', '#EDE9F8'];
          for (i = 0; i < 5; i++) { x.fillStyle = RC[i]; x.beginPath(); x.arc(128, 128, 128 * (1 - i * 0.19), 0, TAU); x.fill(); }
          x.translate(128, 128); x.strokeStyle = '#FFF4D8'; x.lineWidth = 7; x.lineCap = x.lineJoin = 'round';
          for (i = 0; i < 8; i++) { x.rotate(TAU / 8); x.beginPath(); x.moveTo(72, -13); x.lineTo(92, 0); x.lineTo(72, 13); x.stroke(); }
        })();
        var ht = keep(new THREE.CanvasTexture(hc)); ht.encoding = THREE.sRGBEncoding;
        var hill = new THREE.Mesh(hg, K.lit({ map: ht, roughness: 0.6 }));
        hill.rotation.x = -PI / 2; hill.position.y = 0.02; hill.receiveShadow = true; scene.add(hill);
        var hr = new THREE.Mesh(new THREE.RingGeometry(HR - 0.1, HR + 0.14, 48), new THREE.MeshBasicMaterial({ color: K.color('#FFF4D8'), toneMapped: false }));
        hr.rotation.x = -PI / 2; hr.position.y = 0.03; scene.add(hr);
      }

      /* ---------------- масло, следы, клубника, соль ---------------- */
      var butterMesh = K.build([
        P(K.rbox(2.3, 1.15, 1.7, 0.32, 3), '#FFE14D', [0, 0, 0]),
        P(K.rbox(0.75, 1.19, 1.74, 0.1, 2), '#FFF4D8', [-0.45, 0, 0]),
        P(K.rbox(0.24, 1.21, 1.76, 0.04, 1), '#4D6BFE', [-0.45, 0, 0]),
        P(new THREE.SphereGeometry(0.13, 8, 6), '#2B1A3D', [0.3, 0.6, -0.22], null, [1, 0.5, 1]),
        P(new THREE.SphereGeometry(0.13, 8, 6), '#2B1A3D', [0.3, 0.6, 0.32], null, [1, 0.5, 1]),
        P(K.rbox(0.1, 0.06, 0.3, 0.02, 1), '#2B1A3D', [0.72, 0.58, 0.05]),
      ], { shiny: true, outline: 0.07 });
      scene.add(butterMesh);
      var ball = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, r: BR0, yaw: 0, spin: 0, age: 0, last: null, big: 0, still: 0, ax: 0, az: 0, squash: 0, in: false };
      var SMEAR = 60, smears = [], smI = 0, smT = 0;
      var smG = new THREE.CircleGeometry(1, 12); smG.rotateX(-PI / 2);
      var smM = new THREE.MeshBasicMaterial({ color: K.color('#FFE98A'), transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false });
      var iSm = new THREE.InstancedMesh(smG, smM, SMEAR); iSm.frustumCulled = false; iSm.count = 0; iSm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(iSm);
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p3 = new V3(), _s3 = new V3(), _v = new V3(), _v2 = new V3();
      for (var si = 0; si < SMEAR; si++) smears.push({ x: 0, y: 0, z: 0, s: 0, t: 9 });
      function updateSmears(dt) {
        var n = 0;
        for (var i = 0; i < SMEAR; i++) {
          var q = smears[i]; if (q.t >= 2.5) continue;
          q.t += dt; var k = q.s * Math.max(0, 1 - q.t / 2.5);
          _m4.compose(_p3.set(q.x, q.y, q.z), _q.identity(), _s3.set(k, 1, k)); iSm.setMatrixAt(n++, _m4);
        }
        iSm.count = n; iSm.instanceMatrix.needsUpdate = true;
      }

      var berryMesh = K.build([
        P(new THREE.SphereGeometry(0.75, 14, 10), '#E5283E', [0, 0, 0], null, [1, 1.15, 1]),
        P(new THREE.ConeGeometry(0.55, 0.3, 6), '#3BB273', [0, 0.92, 0]),
        P(new THREE.SphereGeometry(0.07, 6, 5), '#FFE9A8', [0.3, 0.2, 0.68]),
        P(new THREE.SphereGeometry(0.07, 6, 5), '#FFE9A8', [-0.34, -0.15, 0.65]),
        P(new THREE.SphereGeometry(0.07, 6, 5), '#FFE9A8', [0.02, -0.45, 0.6]),
      ], { shiny: true, outline: 0.06 });
      berryMesh.visible = false; scene.add(berryMesh);
      var shaker = K.build([
        P(new THREE.CylinderGeometry(0.7, 0.85, 1.9, 16), '#F4FBFF', [0, 0, 0]),
        P(new THREE.SphereGeometry(0.72, 16, 8, 0, TAU, 0, PI / 2), '#B0B8C4', [0, 0.95, 0]),
        P(new THREE.SphereGeometry(0.12, 6, 5), '#2B1A3D', [-0.25, 0.15, 0.76]),
        P(new THREE.SphereGeometry(0.12, 6, 5), '#2B1A3D', [0.25, 0.15, 0.76]),
      ], { shiny: true, outline: 0.05 });
      shaker.visible = false; scene.add(shaker);
      var saltM = keep(K.lit({ color: K.color('#FFFFFF'), roughness: 0.9 }));
      var saltPatch = new THREE.Mesh(new THREE.CircleGeometry(1, 30), new THREE.MeshBasicMaterial({ color: K.color('#FFFFFF'), transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
      saltPatch.rotation.x = -PI / 2; saltPatch.visible = false; scene.add(saltPatch);
      var grains = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.1, 0.16), saltM, 50); grains.visible = false; grains.frustumCulled = false; scene.add(grains);
      var SALT_R = 3.3;
      var salt = { on: false, t: 0, x: 0, z: 0 }, berry = { on: false, t: 0, x: 0, z: 0 };
      var evT = 9, evN = Math.random() < 0.5 ? 0 : 1;

      var fx = K.fx(scene, { groundAt: ground, max: 180 });

      /* ---------------- камера ---------------- */
      var PITCH = 1.0, camC = new V3(0, 0, 0.7), cam = { dist: 40, trauma: 0 };
      function camUpdate(dt, snap) {
        var tf = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9;
        var want = Math.max((HX + 3.1) / (tf * asp), (HZ * 0.84 + 3.1) / (tf * Math.min(1, asp / (16 / 9))));
        cam.dist += (want - cam.dist) * (snap ? 1 : 1 - Math.exp(-2 * dt));
        camera.position.set(0, Math.sin(PITCH) * cam.dist, camC.z + Math.cos(PITCH) * cam.dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.6, t = performance.now() / 1000;
          camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * s * 0.5;
          camera.position.z += (Math.sin(t * 59 + 1) + Math.sin(t * 37)) * s * 0.5;
          cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        }
        camera.lookAt(camC);
      }

      /* ---------------- игроки и команды ---------------- */
      var teams = [{ score: 0, members: [], bump: 0 }, { score: 0, members: [], bump: 0 }];
      var ringG = new THREE.RingGeometry(0.95, 1.35, 28); ringG.rotateX(-PI / 2);
      var ringM = TEAMS.map(function (t) { return new THREE.MeshBasicMaterial({ color: K.color(t.col), transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }); });
      var bodies = [], stepOpts = { gravity: -32, groundAt: ground };
      var goalT = 0, over = false, golden = false, finishAt = false, winner = -1, celebT = 0, lastStatus = '', statusT = 0, greeted = false;
      var sndT = 0, popT = null;
      var dbg = G.hockeyDbg = { kicks: 0, giant: 0, shoves: 0, whiffs: 0, goals: [0, 0], own: 0, berry: 0, salt: 0, unstuck: 0 };

      function setStatus(s, dur) { if (s !== lastStatus) { G.status(s); lastStatus = s; } statusT = dur || 0; }
      function popAt(text, x, y, z, col) { var pr = T3.project(_v2.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function say(p, s, t) { p.data.emo = s; p.data.emoT = t || 1.2; }

      function spawnPos(p) {
        var tm = teams[p.data.team], n = tm.members.length, i = tm.members.indexOf(p), sd = p.data.team ? 1 : -1;
        // нападающий у центра, дальше «ёлочкой» к своим воротам
        var fr = n === 1 ? 0.35 : [0.2, 0.62, 0.44, 0.74][i];
        var zz = n === 1 ? 0 : [-0.1, 0.05, 0.6, -0.6][i];
        return { x: sd * HX * fr, z: zz * HZ };
      }
      function placeAll() {
        G.players.forEach(function (p) {
          var d = p.data, b = d.b, s = spawnPos(p);
          b.x = s.x; b.z = s.z; b.y = ground(s.x, s.z) + R; b.vx = b.vy = b.vz = 0; b.facing = d.team ? -PI / 2 : PI / 2;
          d.charge = -1; d.stun = 0; d.cd = 0.3;
          d.J.spawn();
        });
      }
      function freshButter() {
        ball.r = BR0; ball.x = 0; ball.z = rnd(-1, 1); ball.y = 9; ball.vy = 0; ball.in = false;
        ball.vx = HR ? rnd(-0.6, 0.6) : 0; ball.vz = 0; ball.age = 0; ball.big = 0; ball.still = 0; ball.ax = 0; ball.az = 0; ball.last = null; ball.yaw = 0; ball.spin = 0;
        butterMesh.visible = true;
      }

      // борт: скруглённый прямоугольник. Возвращает true и нормаль наружу в wn
      var wn = { x: 0, z: 0 };
      function wall(o, rad) {
        var cx = clamp(o.x, -HX + CR, HX - CR), cz = clamp(o.z, -HZ + CR, HZ - CR);
        var dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz), lim = CR - rad;
        if (d <= lim || d < 1e-6) return false;
        wn.x = dx / d; wn.z = dz / d; o.x = cx + wn.x * lim; o.z = cz + wn.z * lim;
        return true;
      }

      function kickReach() { return ball.r + 2.0; }
      function hurry() { return golden && BIG; }
      function ballNear(b) { return !ball.in && ball.y < ground(ball.x, ball.z) + 2.5 && Math.hypot(ball.x - b.x, ball.z - b.z) < kickReach() && b.y - ground(b.x, b.z) < 2.8; }
      function foeNear(p) {
        var b = p.data.b, best = null, bd = 2.7, list = teams[1 - p.data.team].members;
        for (var i = 0; i < list.length; i++) {
          var o = list[i].data.b, d = Math.hypot(o.x - b.x, o.z - b.z);
          var front = ((o.x - b.x) * Math.sin(b.facing) + (o.z - b.z) * Math.cos(b.facing)) / (d || 1);
          if (d - front * 0.6 < bd && Math.abs(o.y - b.y) < 1.8) { bd = d - front * 0.6; best = list[i]; }
        }
        return best;
      }

      function kick(p, pw) {
        var d = p.data, b = d.b;
        var fx0 = Math.sin(b.facing), fz0 = Math.cos(b.facing);
        var tx = ball.x - b.x, tz = ball.z - b.z, tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        // куда смотрит, с доводкой к маслу; смотрит совсем от масла — бьём от себя
        var dx = fx0 * 0.65 + tx * 0.35, dz = fz0 * 0.65 + tz * 0.35;
        if (fx0 * tx + fz0 * tz < -0.3) { dx = fx0 * 0.45 + tx * 0.55; dz = fz0 * 0.45 + tz * 0.55; }
        var l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        // если уже почти в ворота — чуть подправляем
        var gx = (d.team ? -HX : HX) - ball.x, gz = -ball.z, gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl;
        if (dx * gx + dz * gz > 0.82) { dx += gx * 0.6; dz += gz * 0.6; l = Math.hypot(dx, dz); dx /= l; dz /= l; }
        var sp = (10 + 13 * pw + (BR0 - ball.r) * 9) * (hurry() ? 1.3 : 1);
        if (d.berry) { sp = 34; d.berry = false; ball.big = 1.1; dbg.giant++; say(p, pick(LINES.big), 1.2); G.sfx('goal', { vol: 0.3, pitch: 1.6 }); fx.burst('confetti', { x: ball.x, y: 1.5, z: ball.z }, { n: 18, colors: ['#E5283E', '#FF6F91', '#FFE9A8'] }); }
        ball.vx = dx * sp; ball.vz = dz * sp; ball.vy = pw > 0.7 ? 4 : 0; ball.last = p; ball.spin = rnd(-14, 14) * (0.4 + pw); ball.squash = 1; ball.still = 0;
        dbg.kicks++;
        d.J.poke(dx, dz, 0.5 + pw * 0.3);
        fx.burst('drops', { x: ball.x, y: ball.y, z: ball.z }, { color: '#FFE14D', n: 5 + (pw * 8 | 0), power: 0.3 + pw * 0.5, dir: { x: dx, z: dz } });
        G.sfx('splat', { vol: 0.35 + pw * 0.3, pitch: 1.7 - pw * 0.6 }); G.sfx('bump', { vol: 0.3 + pw * 0.3 });
        if (pw > 0.75 || sp > 30) { fx.burst('stars', { x: ball.x, y: 1.6, z: ball.z }, { n: 6, power: 0.8 }); cam.trauma = Math.min(1, cam.trauma + 0.3); G.shake(4); }
        G.buzz(p, 40 + pw * 60);
      }
      function shove(p, q) {
        var d = p.data, b = d.b, v = q.data, o = v.b;
        var nx = o.x - b.x, nz = o.z - b.z, l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        dbg.shoves++;
        o.vx = nx * 12; o.vz = nz * 12; o.vy = 4.5; o.grounded = false;
        v.stun = 0.4; v.charge = -1; v.J.hit(0.6, nx, nz);
        b.vx -= nx * 2; b.vz -= nz * 2; d.J.poke(nx, nz, 0.5);
        fx.burst('stars', { x: o.x, y: o.y + 0.8, z: o.z }, { n: 4, power: 0.5 });
        fx.burst('drops', { x: o.x, y: o.y, z: o.z }, { color: q.color, n: 6, power: 0.4 });
        G.sfx('splat', { vol: 0.45, pitch: 1.4 }); G.sfx('bump', { vol: 0.5 });
        G.buzz(q, 120); G.buzz(p, 40);
        if (Math.random() < 0.6) say(q, pick(LINES.hit), 0.9);
        cam.trauma = Math.min(1, cam.trauma + 0.15);
      }
      function release(p, pw) {
        var d = p.data, b = d.b;
        d.charge = -1; d.cd = 0.3; d.swing = 0.25;
        if (ballNear(b)) { kick(p, pw); return; }
        var q = foeNear(p);
        if (q) { d.cd = 0.8; shove(p, q); return; }
        dbg.whiffs++; d.J.poke(Math.sin(b.facing), Math.cos(b.facing), 0.35); G.sfx('whoosh', { vol: 0.2, pitch: 1.5 });
      }

      function control(p, dt) {
        var d = p.data, b = d.b, inp = G.frozen ? ZERO : p.inp;
        d.cd -= dt; d.swing -= dt;
        var gy = ground(b.x, b.z);
        if (HR && b.grounded && gy > 0) { b.vx += b.x * 2 * HH / (HR * HR) * 20 * dt; b.vz += b.z * 2 * HH / (HR * HR) * 20 * dt; }
        if (d.stun > 0) { d.stun -= dt; var f = Math.exp(-1.6 * dt); b.vx *= f; b.vz *= f; return; }
        var salted = salt.on && Math.hypot(b.x - salt.x, b.z - salt.z) < SALT_R;
        var moving = Math.abs(inp.x) + Math.abs(inp.y) > 0.2;
        var sp = SPEED * d.spdK * (d.charge >= 0 ? 0.8 : 1);
        if (K.move(b, inp, 0, { dt: dt, speed: sp, accel: salted ? 60 : (moving ? 24 : 8), airAccel: moving ? 14 : 2, jump: JUMP })) G.sfx('boing', { vol: 0.25, pitch: 1 + Math.random() * 0.2 });
        if (inp.bPressed && d.cd <= 0 && d.charge < 0) {
          if (!ballNear(b) && Math.hypot(ball.x - b.x, ball.z - b.z) > kickReach() + 1.5 && foeNear(p)) release(p, 0);
          else d.charge = 0;
        }
        if (d.charge >= 0) {
          if (inp.b) {
            d.charge = Math.min(1, d.charge + dt / CHARGE_T);
            var tx = ball.x - b.x, tz = ball.z - b.z, l = Math.hypot(tx, tz);
            if (l < kickReach() + 0.8 && l > ball.r + 0.8 && !ball.in) { b.vx += tx / l * 7 * dt; b.vz += tz / l * 7 * dt; }   // подтягивает к маслу
          } else release(p, d.charge);
        }
      }

      // столкновения желеек: свои мягко расходятся, чужие пружинят
      function jellyHits() {
        for (var i = 0; i < bodies.length; i++) for (var j = i + 1; j < bodies.length; j++) {
          var a = bodies[i], c = bodies[j], dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= 4 * R * R || d2 < 1e-6) continue;
          var d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = 2 * R - d, same = a.tag.data.team === c.tag.data.team;
          var k = same ? 0.2 : 0.5;
          a.x -= nx * pen * k; a.z -= nz * pen * k; c.x += nx * pen * k; c.z += nz * pen * k;
          var rv = (c.vx - a.vx) * nx + (c.vz - a.vz) * nz;
          if (rv >= 0) continue;
          var jm = -rv * (same ? 0.15 : 0.7);
          a.vx -= nx * jm; a.vz -= nz * jm; c.vx += nx * jm; c.vz += nz * jm;
          if (!same && -rv > 8) { a.tag.data.J.poke(-nx, -nz, 0.5); c.tag.data.J.poke(nx, nz, 0.5); if (sndT <= 0) { G.sfx('bump', { vol: 0.35 }); sndT = 0.1; } }
        }
        for (i = 0; i < bodies.length; i++) {
          var b = bodies[i];
          if (hurry()) {   // вратарей нет: в своей вратарской стоять нельзя
            var hs = b.tag.data.team ? 1 : -1, qx = b.x - hs * HX, ql = Math.hypot(qx, b.z), qr = gate + 1.2;
            if (ql < qr && ql > 1e-6) { b.x = hs * HX + qx / ql * qr; b.z = b.z / ql * qr; var qv = (b.vx * qx + b.vz * b.z * ql / qr) / ql; if (qv < 0) { b.vx -= qv * qx / ql; b.vz -= qv * b.z / qr; } }
          }
          if (wall(b, R)) { var vn = b.vx * wn.x + b.vz * wn.z; if (vn > 0) { b.vx -= 1.4 * vn * wn.x; b.vz -= 1.4 * vn * wn.z; if (vn > 7) b.tag.data.J.poke(-wn.x, -wn.z, 0.5); } }
          for (var u = 0; u < bumpers.length; u++) {
            var m = bumpers[u]; if (b.y - ground(m.x, m.z) > 2.4 && !m.post) continue;
            var ex = b.x - m.x, ez = b.z - m.z, e = Math.hypot(ex, ez), lim = m.r + R * 0.85;
            if (e >= lim || e < 1e-6) continue;
            ex /= e; ez /= e; b.x = m.x + ex * lim; b.z = m.z + ez * lim;
            var v2 = b.vx * ex + b.vz * ez;
            if (v2 < 0) { b.vx -= (m.post ? 1.3 : 1.9) * v2 * ex; b.vz -= (m.post ? 1.3 : 1.9) * v2 * ez; if (!m.post && v2 < -3) { m.bump = 1; b.tag.data.J.poke(ex, ez, 0.7); G.sfx('boing', { vol: 0.3, pitch: 0.8 }); } }
          }
        }
      }

      function updateBall(dt, live) {
        ball.squash = Math.max(0, ball.squash - dt * 4); ball.big = Math.max(0, ball.big - dt);
        var gy = ground(ball.x, ball.z), rest = gy + 0.575 * ball.r / BR0 + 0.03;
        if (ball.y > rest || ball.vy > 0) { ball.vy -= 30 * dt; ball.y += ball.vy * dt; if (ball.y <= rest) { ball.y = rest; if (ball.vy < -5) { ball.vy *= -0.3; ball.squash = 0.8; G.sfx('plop', { vol: 0.4 }); fx.burst('drops', { x: ball.x, y: gy + 0.2, z: ball.z }, { color: '#FFE14D', n: 8, power: 0.4 }); } else ball.vy = 0; } }
        else { ball.y = rest; ball.vy = 0; }
        if (live && !ball.in) {
          ball.age += dt; ball.r = Math.max(BR_MIN, BR0 - ball.age * 0.016);
          var steps = 3, h = dt / steps, i, j;
          for (var s = 0; s < steps; s++) {
            var salted = salt.on && Math.hypot(ball.x - salt.x, ball.z - salt.z) < SALT_R;
            var fr = Math.exp(-(salted ? 3.2 : (hurry() ? 0.16 : 0.42)) * h); ball.vx *= fr; ball.vz *= fr;
            if (HR && ground(ball.x, ball.z) > 0) { ball.vx += ball.x * 2 * HH / (HR * HR) * 24 * h; ball.vz += ball.z * 2 * HH / (HR * HR) * 24 * h; }
            ball.x += ball.vx * h; ball.z += ball.vz * h;
            var inMouth = Math.abs(ball.z) < gate - 0.3 - ball.r * 0.2 && Math.abs(ball.x) > HX - ball.r;
            if (inMouth) {
              if (Math.abs(ball.x) > HX + 0.1) { score(ball.x > 0 ? 0 : 1); break; }
            } else if (wall(ball, ball.r)) {
              var vn = ball.vx * wn.x + ball.vz * wn.z;
              if (vn > 0) { ball.vx -= 1.85 * vn * wn.x; ball.vz -= 1.85 * vn * wn.z; hitFx(vn); }
            }
            for (j = 0; j < bumpers.length; j++) {
              var m = bumpers[j], ex = ball.x - m.x, ez = ball.z - m.z, e = Math.hypot(ex, ez), lim = m.r + ball.r * 0.92;
              if (e >= lim || e < 1e-6) continue;
              ex /= e; ez /= e; ball.x = m.x + ex * lim; ball.z = m.z + ez * lim;
              var v2 = ball.vx * ex + ball.vz * ez;
              if (v2 < 0) { var bk = m.post ? 1.8 : 2.15; ball.vx -= bk * v2 * ex; ball.vz -= bk * v2 * ez; if (!m.post) m.bump = 1; hitFx(-v2); }
            }
            // желейки ведут масло собой
            for (i = 0; i < bodies.length; i++) {
              var b = bodies[i]; if (b.y - ground(b.x, b.z) > 1.9) continue;   // в прыжке пролетает над маслом
              var dx = ball.x - b.x, dz = ball.z - b.z, d = Math.hypot(dx, dz), min = ball.r + R * 0.85;
              if (d >= min || d < 1e-6 || ball.y - gy > 2) continue;
              dx /= d; dz /= d;
              var pen = min - d; ball.x += dx * pen * 0.85; ball.z += dz * pen * 0.85; b.x -= dx * pen * 0.15; b.z -= dz * pen * 0.15;
              var rv = (ball.vx - b.vx) * dx + (ball.vz - b.vz) * dz;
              if (rv < 0) {
                ball.vx -= 1.3 * rv * dx; ball.vz -= 1.3 * rv * dz; b.vx += 0.12 * rv * dx; b.vz += 0.12 * rv * dz; ball.last = b.tag;
                if (rv < -9) { b.tag.data.J.poke(-dx, -dz, 0.7); hitFx(-rv); G.buzz(b.tag, 60); }
              }
            }
          }
          if (!ball.in) wallSafe();
          var sp = Math.hypot(ball.vx, ball.vz), top = ball.big > 0 ? 36 : 19 + (hurry() ? 7 : 0) + (BR0 - ball.r) * 16;
          if (sp > top) { ball.vx *= top / sp; ball.vz *= top / sp; }
          // застряло на месте — подпрыгивает само
          if (Math.hypot(ball.x - ball.ax, ball.z - ball.az) > 2.5) { ball.ax = ball.x; ball.az = ball.z; ball.still = 0; }
          else if ((ball.still += dt) > 5) {
            ball.still = 0; dbg.unstuck++;
            var l = Math.hypot(ball.x, ball.z) || 1;
            ball.vx = -ball.x / l * 9 + rnd(-3, 3); ball.vz = -ball.z / l * 9 + rnd(-3, 3); ball.vy = 9;
            G.sfx('sizzle', { vol: 0.5 }); popAt('Шкворч!', ball.x, 2, ball.z, '#E0A100');
          }
          smT -= dt;
          if (smT <= 0 && sp > 2 && ball.y - rest < 0.2) { smT = 0.07; var q = smears[smI]; smI = (smI + 1) % SMEAR; q.x = ball.x; q.y = ground(ball.x, ball.z) + 0.05; q.z = ball.z; q.s = ball.r * 0.55; q.t = 0; }
          if (ball.big > 0 && Math.random() < dt * 30) fx.burst('drops', { x: ball.x, y: ball.y, z: ball.z }, { color: '#E5283E', n: 1, power: 0.1 });
          ball.yaw += ball.spin * dt; ball.spin *= Math.exp(-0.9 * dt);
        }
        var k = ball.r / BR0, sq = ball.squash * 0.28 * Math.sin(ball.squash * 9);
        butterMesh.position.set(ball.x, ball.y, ball.z); butterMesh.rotation.y = ball.yaw;
        butterMesh.scale.set(k * (1 + sq), k * (1 - sq), k * (1 + sq));
      }
      function wallSafe() { if (!(Math.abs(ball.z) < gate - 0.3 - ball.r * 0.2 && Math.abs(ball.x) > HX - ball.r)) wall(ball, ball.r); }
      function hitFx(v) {
        if (v < 4) return;
        ball.squash = Math.min(1, v / 14); ball.spin += rnd(-4, 4);
        if (sndT <= 0) { G.sfx('bump', { vol: Math.min(0.55, v / 30), pitch: 1.3 }); sndT = 0.08; }
        if (v > 10) { fx.burst('drops', { x: ball.x, y: ball.y, z: ball.z }, { color: '#FFE14D', n: 5, power: 0.35 }); cam.trauma = Math.min(1, cam.trauma + 0.12); }
      }

      function score(team) {
        ball.in = true; butterMesh.visible = false;
        var tm = teams[team]; tm.score++; tm.bump = 1; dbg.goals[team]++;
        var sd = team ? -1 : 1, ts = toasters[team ? 0 : 1]; ts.bump = 1;
        toastS.t = 0; toastS.x = sd * (HX + 1.8); toastS.team = team;
        var who = ball.last, mine = who && who.data.team === team;
        if (who && !mine) dbg.own++;
        if (who) { say(who, pick(mine ? LINES.goal : LINES.own), 1.8); if (mine) who.score++; }
        setStatus(golden ? 'Золотой гол! Победа ' + TEAMS[team].who + '!' : 'ГОЛ! Забивает ' + TEAMS[team].name + (who && !mine ? ' (чужими руками)' : ''), 2);
        G.sfx('goal', { vol: 0.8 }); G.sfx('fanfare', { vol: 0.4, pitch: 1.1 }); G.sfx('ding', { vol: 0.5, pitch: 0.8 });
        for (var i = 0; i < 3; i++) fx.burst('confetti', { x: sd * (HX - 1), y: 2 + i, z: (i - 1) * 1.6 }, { n: 22, colors: [TEAMS[team].col, '#FFFFFF', '#FFD23F'] });
        fx.burst('drops', { x: sd * HX, y: 1, z: ball.z }, { color: '#FFE14D', n: 22, power: 1 });
        fx.burst('stars', { x: sd * HX, y: 2.5, z: 0 }, { n: 10, power: 1 });
        fx.burst('ring', { x: sd * (HX - 1), y: 0, z: 0 }, { color: TEAMS[team].col, radius: 5 });
        cam.trauma = 1; G.shake(12);
        G.players.forEach(function (p) { p.data.charge = -1; if (p.data.team === team) p.data.J.celebrate(); else p.data.J.hit(0.3); G.buzz(p, p.data.team === team ? 250 : 80); });
        goalT = 2.1;
        finishAt = golden || tm.score >= WIN_GOALS;
      }

      /* ---------------- события ---------------- */
      function eventSpot() { return { x: rnd(-HX * 0.6, HX * 0.6), z: rnd(-HZ * 0.62, HZ * 0.62) }; }
      function updateEvents(dt) {
        evT -= dt;
        if (evT <= 0 && G.left > 5) {
          evT = rnd(13, 17);
          var s = eventSpot();
          if (evN++ % 2 === 0) {
            berry.on = true; berry.t = 0; berry.x = s.x; berry.z = s.z; berryMesh.visible = true; dbg.berry++;
            setStatus('Клубника на льду! Кто схватит — ударит за пятерых', 3); G.sfx('pop', { vol: 0.6 });
          } else {
            salt.on = true; salt.t = 0; salt.x = s.x; salt.z = s.z; dbg.salt++;
            saltPatch.position.set(s.x, ground(s.x, s.z) + 0.07, s.z); saltPatch.visible = grains.visible = shaker.visible = true;
            for (var i = 0; i < 50; i++) { var a = Math.random() * TAU, d = Math.sqrt(Math.random()) * SALT_R, gx = s.x + Math.cos(a) * d, gz = s.z + Math.sin(a) * d; _m4.compose(_p3.set(gx, ground(gx, gz) + 0.09, gz), _q.identity(), _s3.set(1, 1, 1)); grains.setMatrixAt(i, _m4); }
            grains.instanceMatrix.needsUpdate = true;
            setStatus('Солонка! На соли не скользко', 3); G.sfx('sizzle', { vol: 0.5 });
          }
        }
        if (berry.on) {
          berry.t += dt;
          var y = ground(berry.x, berry.z) + 0.9 + Math.max(0, 1 - berry.t / 0.6) * 9 + Math.abs(Math.sin(berry.t * 4)) * 0.3;
          berryMesh.position.set(berry.x, y, berry.z); berryMesh.rotation.y = berry.t * 2;
          if (berry.t > 0.6) for (var j = 0; j < G.players.length; j++) {
            var p = G.players[j], b = p.data.b;
            if (Math.hypot(b.x - berry.x, b.z - berry.z) > 1.7) continue;
            p.data.berry = true; berry.on = false; berryMesh.visible = false; say(p, 'Моя ягодка!', 1.3);
            G.sfx('coin', { vol: 0.6, pitch: 1.2 }); p.data.J.celebrate(); fx.burst('stars', { x: b.x, y: 2.4, z: b.z }, { color: '#FF4F79', n: 7 });
            break;
          }
          if (berry.t > 11) { berry.on = false; berryMesh.visible = false; }
        }
        if (salt.on) {
          salt.t += dt;
          var grow = Math.min(1, salt.t / 0.4), fade = salt.t > 9 ? Math.max(0, 1 - (salt.t - 9)) : 1;
          saltPatch.scale.setScalar(SALT_R * grow * fade + 0.01);
          shaker.visible = salt.t < 1.4;
          shaker.position.set(salt.x, 4.5 + Math.sin(salt.t * 22) * 0.25, salt.z); shaker.rotation.z = PI - 0.4 + Math.sin(salt.t * 22) * 0.3;
          if (salt.t > 10) { salt.on = false; saltPatch.visible = grains.visible = false; }
        }
      }

      /* ---------------- боты ---------------- */
      var roleT = 0;
      function assignRoles() {
        for (var t = 0; t < 2; t++) {
          var list = teams[t].members.slice(), gx = t ? HX : -HX;
          list.sort(function (p, q) { return chase(p) - chase(q); });
          if (!list.length) continue;
          var att = list.shift(); att.data.role = 'att';
          list.sort(function (p, q) { return Math.abs(p.data.b.x - gx) - Math.abs(q.data.b.x - gx); });
          if (list.length && !hurry()) list.shift().data.role = 'def';
          list.forEach(function (p, i) { p.data.role = 'sup'; p.data.lane = i % 2 ? -1 : 1; });
        }
      }
      function chase(p) { var b = p.data.b; return Math.hypot(ball.x - b.x, ball.z - b.z) - (p.data.role === 'att' ? 1.5 : 0) + (p.data.stun > 0 ? 6 : 0); }

      function steer(p, tx, tz, k) {
        var b = p.data.b, dx = tx - b.x, dz = tz - b.z, l = Math.hypot(dx, dz);
        if (l < 0.5) { p.inp.x = 0; p.inp.y = 0; return l; }
        var s = Math.min(1, l / 1.6) * k / l;
        // обходим пончики
        for (var i = 4; i < bumpers.length; i++) {
          var m = bumpers[i], ex = m.x - b.x, ez = m.z - b.z, e = Math.hypot(ex, ez);
          if (e < m.r + 2.2 && ex * dx + ez * dz > 0) { var side = ex * dz - ez * dx > 0 ? 1 : -1; dx += -ez / e * side * l * 0.9; dz += ex / e * side * l * 0.9; s = k / (Math.hypot(dx, dz) || 1); }
        }
        p.inp.x = dx * s; p.inp.y = dz * s;
        if (BIG && p.data.role !== 'att') {   // большая команда: не липнем друг к другу
          for (var j = 0; j < bodies.length; j++) {
            var o = bodies[j]; if (o === b) continue;
            var ox = b.x - o.x, oz = b.z - o.z, od = Math.hypot(ox, oz);
            if (od < 4.5 && od > 0.01) { var w = (4.5 - od) / 4.5 * 1.2 / od; p.inp.x += ox * w; p.inp.y += oz * w; }
          }
        }
        return l;
      }

      function bot(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        if (!b) return;
        if (ball.in) { var sp0 = spawnPos(p); steer(p, sp0.x, sp0.z, 0.6); inp.a = inp.b = false; return; }
        d.think -= dt;
        if (d.think <= 0) { d.think = 0.08 + (1 - LV) * 0.28; d.err = rnd(-1, 1) * (1 - LV) * 0.75; d.wob = rnd(-1, 1); }
        var side = d.team ? -1 : 1, goalX = side * HX, lead = 0.1 + LV * 0.2;
        var bx = ball.x + ball.vx * lead, bz = clamp(ball.z + ball.vz * lead, -HZ + 1, HZ - 1);
        bx = clamp(bx, -HX + 1, HX - 1);
        var gx = goalX - bx, gz = d.wob * gate * 0.5 - bz, gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl;
        var dist = Math.hypot(ball.x - b.x, ball.z - b.z);
        var k = 0.72 + LV * 0.28, tx, tz;
        var mine = (ball.x * side) < 0;   // масло на нашей половине
        inp.a = false;
        if (d.role === 'att' || d.berry) {
          var behind = (bx - b.x) * gx + (bz - b.z) * gz;   // >0 — мы позади масла относительно чужих ворот
          tx = bx - gx * (ball.r + 0.9); tz = bz - gz * (ball.r + 0.9);
          if (behind < 0.2) { var sd = (b.x - bx) * -gz + (b.z - bz) * gx > 0 ? 1 : -1; tx += -gz * sd * 2.6; tz += gx * sd * 2.6; }
          else if (dist < ball.r + 2.2) { tx = bx + gx * 2; tz = bz + gz * 2; }
        } else if (d.role === 'def') {
          var ox = -goalX;
          if (mine && Math.abs(ball.x - ox) < HX * 0.6) { tx = bx + (ox - bx) * 0.18; tz = bz * 0.8; }
          else { tx = ox + side * (HX * 0.3); tz = clamp(bz * 0.5, -gate, gate); }
        } else {   // принимает пас: впереди масла, с краю
          tx = clamp(bx + side * HX * 0.38, -HX * 0.8, HX * 0.8);
          tz = d.lane * HZ * 0.55 * (bz * d.lane > HZ * 0.25 ? -0.6 : 1);
        }
        if (berry.on && d.role !== 'def' && Math.hypot(berry.x - b.x, berry.z - b.z) < 7 + LV * 5) { tx = berry.x; tz = berry.z; }
        // не лезем всей толпой
        if (d.role !== 'att' && !(d.role === 'def' && mine) && Math.hypot(tx - ball.x, tz - ball.z) < 4.5) {
          var ax = tx - ball.x, az = tz - ball.z, al = Math.hypot(ax, az) || 1; tx = ball.x + ax / al * 4.8; tz = ball.z + az / al * 4.8;
        }
        steer(p, clamp(tx, -HX + 1.2, HX - 1.2), clamp(tz, -HZ + 1.2, HZ - 1.2), k);

        // удар: целимся в чужие ворота с ошибкой, копим и отпускаем
        if (inp.b) {
          d.holdT -= dt;
          var c = Math.cos(d.err), s = Math.sin(d.err);
          inp.x = (gx * c - gz * s) * k; inp.y = (gx * s + gz * c) * k;
          if (d.holdT <= 0 || dist > kickReach() + 1.2) inp.b = false;
          return;
        }
        if (d.cd > 0 || d.stun > 0) return;
        if (dist < kickReach() - 0.25) {
          var ux = (ball.x - b.x) / (dist || 1), uz = (ball.z - b.z) / (dist || 1);
          var good = ux * gx + uz * gz > 0.35;
          if (good && Math.random() < dt * (2.5 + LV * 9)) { inp.b = true; d.holdT = rnd(0.05, 0.2 + LV * 0.5); }
          else if (!good && ux * side > -0.1 && Math.random() < dt * (0.5 + LV * 2)) { inp.b = true; d.holdT = 0.05; }
        } else if (dist < 7 && foeNear(p) && Math.random() < dt * (0.2 + LV * 0.9)) { inp.b = true; d.holdT = 0; }
      }

      /* ---------------- кадр ---------------- */
      function updateJelly(p, dt) {
        var d = p.data, b = d.b;
        d.J.update(dt, { x: b.x, y: b.y - R, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, grounded: b.grounded, facing: b.facing, ground: ground(b.x, b.z) });
        d.ring.position.set(b.x, ground(b.x, b.z) + 0.08, b.z);
        var s = d.charge >= 0 ? 1 + d.charge * 0.5 : (d.berry ? 1.25 + Math.sin((G.time || 0) * 10) * 0.12 : 1);
        d.ring.scale.set(s, 1, s);
        if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
      }
      function stepAll(dt, live) {
        var i, p;
        sndT -= dt;
        if (live) {
          for (i = 0; i < G.players.length; i++) control(G.players[i], dt);
        } else {
          for (i = 0; i < bodies.length; i++) { var f = Math.exp(-4 * dt); bodies[i].vx *= f; bodies[i].vz *= f; }
        }
        K.step(bodies, dt, stepOpts);
        jellyHits();
        updateBall(dt, live && goalT <= 0);
        for (i = 0; i < G.players.length; i++) updateJelly(G.players[i], dt);
        updateSmears(dt);
        for (i = 0; i < bumpers.length; i++) { var m = bumpers[i]; if (!m.mesh) continue; m.bump = Math.max(0, m.bump - dt * 3); var s = 1.25 * (1 + Math.sin(m.bump * 12) * m.bump * 0.18); m.mesh.scale.set(s, 1.25, s); }
        if (gate !== gateTo) {
          gate = Math.min(gateTo, gate + dt * 2.6);
          fitSides();
          for (i = 0; i < 4; i++) bumpers[i].z = (i % 2 ? 1 : -1) * gate;   // штанги едут вместе с тостерами
          for (i = 0; i < 2; i++) toasters[i].mesh.scale.z = gate / (GW / 2);
          if (Math.random() < dt * 25) fx.burst('dust', { x: (Math.random() < 0.5 ? -1 : 1) * HX, y: 0.3, z: (Math.random() < 0.5 ? -1 : 1) * gate }, { n: 3, power: 0.6 });
        }
        for (i = 0; i < 2; i++) { var ts = toasters[i]; ts.bump = Math.max(0, ts.bump - dt * 2); ts.mesh.scale.y = 1 + Math.sin(ts.bump * 18) * ts.bump * 0.18; teams[i].bump = Math.max(0, teams[i].bump - dt * 1.2); }
        toastS.t += dt;
        toast.visible = toastS.t < 1.3;
        if (toast.visible) { toast.position.set(toastS.x, 2 + Math.sin(toastS.t / 1.3 * PI) * 4.5, 0); toast.rotation.set(0, 0, toastS.t * 7); }
        fx.update(dt);
      }

      function result() {
        var sa = teams[0].score, sb = teams[1].score, A = teams[0].members.slice(), B = teams[1].members.slice();
        winner = sa === sb ? -1 : (sa > sb ? 0 : 1);
        over = true; celebT = 0.1; setStatus('');
        butterMesh.visible = winner < 0 && !ball.in;
        if (winner < 0) G.finish([A.concat(B)]);
        else G.finish([winner === 0 ? A : B, winner === 0 ? B : A].filter(function (g) { return g.length; }));
      }

      /* ---------------- 2D поверх ---------------- */
      function toastIcon(ctx, x, y, s) {
        var D = G.draw;
        ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
        ctx.beginPath(); ctx.moveTo(-28, 34); ctx.lineTo(-28, -12); ctx.bezierCurveTo(-46, -36, -16, -44, 0, -40); ctx.bezierCurveTo(16, -44, 46, -36, 28, -12); ctx.lineTo(28, 34); ctx.closePath();
        ctx.fillStyle = '#FFE3A8'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#C98B55'; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
        D.text(ctx, 'ГОЛ!', 0, 2, { size: 15, color: '#D7263D' });
        ctx.restore();
      }
      function drawBoard(ctx) {
        var D = G.draw;
        for (var t = 0; t < 2; t++) {
          var T = TEAMS[t], px = t ? 1190 : 200, bump = teams[t].bump;
          if (toastS.team === t && toastS.t < 1.7) {
            var u = Math.min(1, toastS.t / 0.35), back = toastS.t > 1.35 ? (toastS.t - 1.35) / 0.35 : 0;
            toastIcon(ctx, px + 105, 90 + G.ease(u) * 58 - back * 60, 1);
          }
          D.panel(ctx, px, 10, 210, 84, { r: 18, fill: T.col, lw: 4 });
          D.text(ctx, T.name, px + 74, 52, { size: 22, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: T.dark });
          ctx.save(); ctx.translate(px + 172, 52); ctx.scale(1 + bump * 0.45, 1 + bump * 0.45);
          D.text(ctx, String(teams[t].score), 0, 0, { size: 46, color: '#FFFFFF', outline: 9 });
          ctx.restore();
        }
        if (golden && !over) D.text(ctx, BIG ? 'Ворота шире!' : 'Золотой гол!', 800, 150, { size: 30 + (BIG && gate < gateTo ? 14 : 0), color: '#FFD23F', outline: 8 });
      }

      function draw(ctx) {
        var D = G.draw, i, p, d, pr, tags = [];
        ctx.font = '21px Pangolin, cursive';
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; if (!d.J) continue;
          d.J.top(_v); pr = T3.project(_v); if (pr.visible === false) continue;
          tags.push({ p: p, x: pr.x, y: pr.y - 4, w: Math.max(56, ctx.measureText(p.name).width + 12), h: 28 });
        }
        K.declutter(tags, { gap: 2 });
        for (i = 0; i < tags.length; i++) {
          p = tags[i].p; d = p.data;
          var x = tags[i].x + tags[i].dx, y = tags[i].y + tags[i].dy - 12, T = TEAMS[d.team];
          D.text(ctx, p.name, x, y, { size: 21, font: 'hand', color: '#FFFFFF', outline: 6, outlineColor: T.dark });
          if (d.charge >= 0) {
            var w = 62, c = d.charge;
            ctx.fillStyle = G.INK; D.rr(ctx, x - w / 2 - 3, y - 30, w + 6, 16, 8); ctx.fill();
            ctx.fillStyle = '#FFF8E7'; D.rr(ctx, x - w / 2, y - 27, w, 10, 5); ctx.fill();
            if (c > 0.05) { ctx.fillStyle = c > 0.95 ? '#D7263D' : (c > 0.55 ? '#FF8A3D' : '#FFD23F'); D.rr(ctx, x - w / 2, y - 27, w * c, 10, 5); ctx.fill(); }
          } else if (d.emo) {
            ctx.font = '22px Pangolin, cursive';
            var tw = ctx.measureText(d.emo).width + 22;
            ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x - tw / 2, y - 48, tw, 32, 14); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
            D.text(ctx, d.emo, x, y - 32, { size: 22, font: 'hand' });
          }
        }
        drawBoard(ctx);
        if (over) {
          var title = winner < 0 ? 'Ничья!' : 'Победа ' + TEAMS[winner].who + '!';
          D.panel(ctx, 470, 8, 660, 92, { r: 20, fill: winner < 0 ? G.BUTTER : TEAMS[winner].col, lw: 4 });
          D.text(ctx, title, 800, 38, { size: 30, color: '#FFFFFF', outline: 7 });
          D.text(ctx, TEAMS[0].name + '  ' + teams[0].score + ' : ' + teams[1].score + '  ' + TEAMS[1].name, 800, 76, { size: 24, font: 'hand', color: '#FFFFFF', outline: 5 });
        }
      }

      return {
        start: function () {
          G.players.forEach(function (p, i) { p.data.team = i % 2; p.score = 0; teams[i % 2].members.push(p); });
          G.players.forEach(function (p, i) {
            var d = p.data, tm = teams[d.team], other = teams[1 - d.team];
            d.spdK = tm.members.length < other.members.length ? 1.09 : 1;
            d.b = K.body({ r: R }); d.b.tag = p; d.b.ghost = true;   // столкновения желеек — свои (jellyHits)
            d.J = K.jelly(p.look, { r: 1.1, facing: d.team ? -PI / 2 : PI / 2 }); scene.add(d.J.group);
            d.ring = new THREE.Mesh(ringG, ringM[d.team]); d.ring.renderOrder = -1; scene.add(d.ring);
            Object.assign(d, { charge: -1, cd: 0, swing: 0, stun: 0, berry: false, role: '', lane: 1, think: 0, err: 0, wob: 0, holdT: 0, emo: null, emoT: 0 });
          });
          bodies = G.players.map(function (p) { return p.data.b; });
          placeAll(); freshButter();
          assignRoles(); camUpdate(0, true); stepAll(0, false);
        },

        update: function (dt) {
          if (!greeted) {
            greeted = true;
            G.players.forEach(function (p) { p.data.J.lookAt(null); });
            var a = teams[0].members.length, b = teams[1].members.length;
            setStatus(a === b || !a || !b ? 'Клубника против мяты! До пяти голов' : TEAMS[a < b ? 0 : 1].name + ': вас меньше — вы быстрее!', 3);
            G.sfx('whistle', { vol: 0.5 });
          }
          roleT -= dt; if (roleT <= 0) { roleT = 0.45; assignRoles(); }
          stepAll(dt, true);
          camUpdate(dt, false);
          if (goalT > 0) {
            goalT -= dt;
            if (goalT <= 0) {
              if (finishAt) { result(); return; }
              placeAll(); freshButter(); G.sfx('whistle', { vol: 0.4 });
            }
          } else updateEvents(dt);
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
          if (G.left <= 0 && !golden && teams[0].score === teams[1].score && goalT <= 0) {   // ничья: добавочное время
            golden = true; G.time -= GOLD_TIME; G.left = GOLD_TIME; evT = 99;
            setStatus(BIG ? 'Золотой гол! Ворота шире, вратарей нет!' : 'Ничья! Золотой гол — 15 секунд!', 3.5); G.sfx('fanfare', { vol: 0.5, pitch: 1.3 });
            if (BIG) { gateTo = GATE_MAX; cam.trauma = 0.7; G.shake(8); G.sfx('whoosh', { vol: 0.7, pitch: 0.5 }); G.sfx('wobble', { vol: 0.5, pitch: 0.6 }); }
            placeAll(); freshButter();
          }
        },

        idle: function (dt) {
          stepAll(dt, false);
          camUpdate(dt, false);
          celebT -= dt;
          G.players.forEach(function (p) {
            var d = p.data;
            if (!over) d.J.lookAt(camera.position);
            else if ((winner < 0 || d.team === winner) && celebT <= 0 && Math.random() < 0.6) d.J.celebrate();
          });
          if (over && celebT <= 0) {
            celebT = 1.2;
            if (winner >= 0) for (var i = -1; i <= 1; i++) fx.burst('confetti', { x: i * HX * 0.5, y: 5, z: rnd(-3, 3) }, { n: 22, colors: [TEAMS[winner].col, '#FFFFFF', '#FFD23F'] });
          }
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
        },

        bot: bot,
        timeUp: function () { result(); },
        draw: draw,

        destroy: function () {
          try { fx.dispose && fx.dispose(); } catch (e) { /* */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          K.dispose(scene);
          own.concat([ringG, smG, smM], ringM).forEach(function (x) { try { x.dispose(); } catch (e) { /* */ } });
          G.players.forEach(function (p) { var d = p.data; if (d) { d.J = null; d.b = null; d.ring = null; } });
          bodies.length = 0;
        },
      };
    },
  });
})();
