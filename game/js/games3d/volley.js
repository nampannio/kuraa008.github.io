/* ЖЕЛЕЙКИ — 3D-мини-игра «Зефирный волейбол» (id 'volley', командная).
   Две команды по обе стороны сетки из спагетти, натянутой между двумя солонками. Огромный зефир летает
   высоко и медленно; коснулся твоей половины — очко соперникам. С каждым перелётом зефир быстрее и румянее,
   поджарился — взрывной отскок. Подаёт сторона, пропустившая очко (подача сама).
   Джойстик — бег · «Прыжок» · «Удар»: в прыжке у сетки — гас вниз, на земле — высокий пас вперёд.
   Можно просто подбегать под зефир: он отскакивает от желейки.
   Карты (G.map): 'cloth' Скатерть; 'double' Два зефира; 'jelly' Желейный пол. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = {
    cloth: { name: 'Скатерть', base: '#FFF3E0', check: 'rgba(215,38,61,0.20)' },
    double: { name: 'Два зефира', base: '#F0F6FF', check: 'rgba(77,107,254,0.20)', two: true },
    jelly: { name: 'Желейный пол', base: '#BFF0C8', check: 'rgba(59,178,115,0.22)', springy: true },
  };
  var MAP_LIST = ['cloth', 'double', 'jelly'];
  var TEAMS = [
    { name: 'Клубника', who: 'клубники', col: '#FF4F79', dark: '#A8204A', tint: 'rgba(255,79,121,0.24)' },
    { name: 'Черника', who: 'черники', col: '#4D6BFE', dark: '#2A3AA8', tint: 'rgba(77,107,254,0.24)' },
  ];
  var REG_TIME = 80, GOLD_TIME = 20, SECOND_AT = 20;
  var R = 0.95, SPEED = 9.2, BR = 1.15, GB = 12;   // радиус желейки, бег, радиус и «лёгкая» тяжесть зефира
  var HOT = 7;                                     // с какого перелёта зефир поджарен
  var LINES = {
    point: ['Есть!', 'Очко!', 'Прямо в скатерть!', 'Ням!'],
    lose: ['Ой-ой…', 'Я почти!', 'Мимо!', 'Ну вот…'],
    spike: ['Гас!', 'Получай!', 'Бабах!', 'Лови!'],
    block: ['Блок!', 'Не пройдёт!'],
  };
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  // отражение от стенок ±lim без шагов по времени
  function fold(v, lim) {
    var p = 4 * lim, m = ((v + lim) % p + p) % p;
    return (m > 2 * lim ? p - m : m) - lim;
  }

  ZH.registerGame({
    id: 'volley', dim: '3d',
    name: 'Зефирный волейбол',
    goal: 'Не дайте зефиру упасть на свою половину! Уроните его соперникам — очко.',
    controls: 'Бегите под зефир — отскочит сам. «Прыжок» и «Удар» у сетки — гас вниз. «Удар» на земле — высокий пас вперёд',
    pad: { layout: 'move', a: 'Прыжок', b: 'Удар' },
    time: REG_TIME, elimination: false, showScores: false, team: true,
    maps: MAP_LIST.map(function (id) { return { id: id, name: MAPS[id].name }; }),

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.65 : G.level;
      var mapId = MAPS[G.map] ? G.map : 'cloth', MAP = MAPS[mapId];
      var Z = G.roomy || 1, duel = G.players.length <= 2;
      var HX = duel ? 8.6 : 10.4 * (1 + (Z - 1) * 0.5);   // длина половины
      var HZ = duel ? 3.6 : 5.0 * Z;                      // половина ширины
      var NH = MAP.springy ? 4.4 : 3.3;                   // верх сетки
      var JUMP = MAP.springy ? 15 : 12.6;
      var APEX = MAP.springy ? 9.4 : 8.4;
      var own = [];
      function keep(x) { own.push(x); return x; }

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 4, mapSize: 1024, fog: false, fov: 36 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);
      var under = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), K.mat('#E3C9A2', { rough: 0.95 }));
      under.rotation.x = -PI / 2; under.position.y = -0.5; under.receiveShadow = true; scene.add(under);
      scene.add((function () { var room = K.kitchenRoom({ w: HX * 2 + 22, d: HZ * 2 + 20, h: 18 }); room.position.y = -0.46; return room; })());

      // скатерть с разметкой: рисуется один раз
      var CW = HX + 1.6, CD = HZ + 1.5;
      (function () {
        var c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * CD / CW);
        var x = c.getContext('2d'), W = c.width, H = c.height, k = W / (CW * 2), i;
        x.fillStyle = MAP.base; x.fillRect(0, 0, W, H);
        x.fillStyle = MAP.check;
        var cell = 1.3 * k;
        for (i = 0; i * cell < W; i += 2) x.fillRect(i * cell, 0, cell, H);
        for (i = 0; i * cell < H; i += 2) x.fillRect(0, i * cell, W, cell);
        var x0 = W / 2 - HX * k, z0 = H / 2 - HZ * k, cw = HX * k, ch = HZ * 2 * k;
        x.fillStyle = TEAMS[0].tint; x.fillRect(x0, z0, cw, ch);
        x.fillStyle = TEAMS[1].tint; x.fillRect(W / 2, z0, cw, ch);
        if (MAP.springy) {   // блики желе
          x.fillStyle = 'rgba(255,255,255,0.45)';
          for (i = 0; i < 46; i++) { x.beginPath(); x.ellipse(Math.random() * W, Math.random() * H, 6 + Math.random() * 30, 4 + Math.random() * 9, -0.5, 0, TAU); x.fill(); }
        }
        x.strokeStyle = '#FFFFFF'; x.lineWidth = 11; x.lineJoin = 'round';
        x.strokeRect(x0, z0, cw * 2, ch);
        x.beginPath(); x.moveTo(W / 2, z0); x.lineTo(W / 2, z0 + ch); x.stroke();
        x.setLineDash([22, 18]); x.lineWidth = 7;
        for (i = -1; i <= 1; i += 2) { x.beginPath(); x.moveTo(W / 2 + i * HX * 0.42 * k, z0); x.lineTo(W / 2 + i * HX * 0.42 * k, z0 + ch); x.stroke(); }
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        var top = new THREE.Mesh(new THREE.PlaneGeometry(CW * 2, CD * 2), K.lit({ map: t, roughness: MAP.springy ? 0.3 : 0.9 }));
        top.rotation.x = -PI / 2; top.position.y = 0; top.receiveShadow = true; scene.add(top);
      })();

      // борта-багеты, толщина стола и угощения вокруг
      (function () {
        var parts = [], side = MAP.springy ? '#3BB273' : '#C98B55', i;
        parts.push(P(K.rbox(CW * 2 + 0.2, 0.46, CD * 2 + 0.2, 0.2, 2), MAP.springy ? '#8FDDA8' : '#8A5A33', [0, -0.26, 0]));
        var loaf = MAP.springy ? '#FF8FB1' : '#E3A45C';
        for (i = -1; i <= 1; i += 2) {
          parts.push(P(K.rbox(0.6, 0.55, HZ * 2 + 1.2, 0.27, 3), loaf, [i * (HX + 0.55), 0.24, 0]));
          parts.push(P(K.rbox(HX * 2 + 0.4, 0.55, 0.6, 0.27, 3), loaf, [0, 0.24, -(HZ + 0.55)]));
          parts.push(P(K.rbox(HX * 2 + 0.4, 0.22, 0.4, 0.1, 2), side, [0, 0.05, i * (HZ + 0.55)]));
          for (var j = 0; j < 5; j++) parts.push(P(K.rbox(0.64, 0.12, 0.3, 0.05, 1), '#FFD9A0', [i * (HX + 0.55), 0.5, -HZ * 0.8 + j * HZ * 0.4], [0, 0.6, 0]));
        }
        // угощения на полу вокруг стола — в том же меше, что и стол: без лишних вызовов отрисовки
        function jar(x, z, col) {
          parts.push(P(new THREE.CylinderGeometry(1, 1.1, 2.1, 20), col, [x, 0.6, z]));
          parts.push(P(new THREE.CylinderGeometry(1.12, 1.16, 0.75, 20), '#FFF4D8', [x, 0.55, z]));
          parts.push(P(new THREE.CylinderGeometry(1.05, 1.05, 0.4, 20), '#FFFFFF', [x, 1.85, z]));
          parts.push(P(new THREE.CylinderGeometry(1.08, 1.08, 0.14, 20), '#D7263D', [x, 1.62, z]));
        }
        function donut(x, z, col) {
          parts.push(P(new THREE.TorusGeometry(1.1, 0.55, 12, 26), '#E3A45C', [x, 0.08, z], [PI / 2, 0, 0]));
          parts.push(P(new THREE.TorusGeometry(1.1, 0.5, 10, 26), col, [x, 0.3, z], [PI / 2, 0, 0], [1, 1, 0.75]));
          for (var k = 0; k < 14; k++) parts.push(P(K.rbox(0.09, 0.08, 0.3, 0.03, 1), k % 2 ? '#FFFFFF' : '#FFD23F', [x + Math.cos(k * 2.4) * (0.85 + k % 3 * 0.24), 0.76, z + Math.sin(k * 2.4) * (0.85 + k % 3 * 0.24)], [0, k, 0]));
        }
        jar(-HX * 0.62, -CD - 1.7, '#E5283E');
        jar(HX + 3.4, -HZ * 0.5, '#FFB627');
        donut(-HX - 3.3, -HZ * 0.2, '#FF6F91');
        var cx = -HX * 0.08, cz = -CD - 2.3;   // торт
        parts.push(P(new THREE.CylinderGeometry(2.1, 2.3, 0.2, 26), '#B8E6E0', [cx, -0.36, cz]));
        parts.push(P(new THREE.CylinderGeometry(1.7, 1.75, 1.5, 26), '#FFD3DF', [cx, 0.45, cz]));
        parts.push(P(new THREE.CylinderGeometry(1.8, 1.8, 0.3, 26), '#FFFFFF', [cx, 1.3, cz]));
        for (i = 0; i < 9; i++) parts.push(P(new THREE.SphereGeometry(0.22, 10, 8), '#FFFFFF', [cx + Math.cos(i * TAU / 9) * 1.45, 1.5, cz + Math.sin(i * TAU / 9) * 1.45]));
        parts.push(P(new THREE.SphereGeometry(0.42, 14, 10), '#D7263D', [cx, 1.75, cz]));
        var ux = HX * 0.55, uz = -CD - 1.8;   // чашка какао
        parts.push(P(new THREE.CylinderGeometry(1.05, 0.85, 1.9, 22), '#FF8FB1', [ux, 0.5, uz]));
        parts.push(P(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 22), '#8A4B2A', [ux, 1.45, uz]));
        parts.push(P(new THREE.TorusGeometry(0.55, 0.18, 8, 18), '#FF8FB1', [ux + 1.15, 0.6, uz]));
        scene.add(K.build(parts, { outline: 0.05, cast: false }));
      })();

      // сетка из спагетти между двумя солонками
      var net = new THREE.Group(); scene.add(net);
      (function () {
        var parts = [], i, j, pz = HZ + 0.55;
        function strand(y0, rad, col, sag, ph) {
          var pts = [];
          for (j = 0; j <= 10; j++) { var u = j / 10; pts.push(new V3(Math.sin(u * 17 + ph) * 0.05, y0 - Math.sin(u * PI) * sag + Math.sin(u * 23 + ph) * 0.045, -pz + u * pz * 2)); }
          parts.push(P(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, rad, 6, false), col, [0, 0, 0]));
        }
        var rows = MAP.springy ? 5 : 4, bottom = NH - (MAP.springy ? 2.9 : 2.3);
        strand(NH - 0.08, 0.16, '#FFD23F', 0.14, 0);
        for (i = 0; i < rows; i++) strand(bottom + (NH - 0.6 - bottom) * i / (rows - 1), 0.07, '#FFE38A', 0.1, i * 2.1);
        var nv = Math.round(pz * 2 / 0.85);
        for (i = 1; i < nv; i++) parts.push(P(new THREE.CylinderGeometry(0.045, 0.045, NH - bottom, 5), '#FFE9A8', [0, (NH + bottom) / 2 - 0.1, -pz + i * pz * 2 / nv], [0, 0, Math.sin(i * 3) * 0.04]));
        for (i = 1; i < 6; i++) parts.push(P(new THREE.SphereGeometry(0.2, 10, 8), '#D7263D', [0, NH - 0.06 - Math.sin(i / 6 * PI) * 0.14, -pz + i * pz * 2 / 6]));
        net.add(K.build(parts, { outline: 0.035, receive: false }));
        parts = [];
        for (i = -1; i <= 1; i += 2) {
          var z = i * (pz + 0.35), h = NH + 0.2;
          parts.push(P(new THREE.CylinderGeometry(0.5, 0.68, h, 18), '#F4FBFF', [0, h / 2, z]));
          parts.push(P(new THREE.CylinderGeometry(0.56, 0.56, 0.3, 18), '#B0B8C4', [0, h + 0.1, z]));
          parts.push(P(new THREE.SphereGeometry(0.52, 18, 8, 0, TAU, 0, PI / 2), '#C9D0DA', [0, h + 0.22, z]));
          parts.push(P(new THREE.CylinderGeometry(0.6, 0.63, h * 0.3, 18), i < 0 ? '#3BB273' : '#FF8A3D', [0, h * 0.42, z]));
          for (j = -1; j <= 1; j += 2) parts.push(P(new THREE.SphereGeometry(0.1, 8, 6), '#2B1A3D', [j * 0.2, h * 0.68, z + 0.55]));
        }
        scene.add(K.build(parts, { shiny: true, outline: 0.05, cast: false }));
      })();

      var fx = K.fx(scene, { groundAt: function () { return 0; }, max: 160 });

      /* ---------------- зефиры, тени и места падения ---------------- */
      var discG = keep(new THREE.CircleGeometry(1, 28)); discG.rotateX(-PI / 2);
      var rimG = keep(new THREE.RingGeometry(0.82, 1, 32)); rimG.rotateX(-PI / 2);
      function flat(geo, hex, op, order) {
        var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: K.color(hex), transparent: true, opacity: op, depthWrite: false, toneMapped: false }));
        m.position.y = -999; m.renderOrder = order; scene.add(m); return m;
      }
      var teamCol = [K.color(TEAMS[0].col), K.color(TEAMS[1].col)];
      var zefG = (function () {
        var pts = [new THREE.Vector2(0.001, -0.9), new THREE.Vector2(0.72, -0.9), new THREE.Vector2(0.98, -0.8), new THREE.Vector2(1.12, -0.55),
          new THREE.Vector2(1.08, 0), new THREE.Vector2(1.12, 0.55), new THREE.Vector2(0.98, 0.8), new THREE.Vector2(0.72, 0.9), new THREE.Vector2(0.001, 0.9)];
        return new THREE.LatheGeometry(pts, 24);
      })();
      function makeBall(i) {
        var mat = keep(K.lit({ vertexColors: true, roughness: 0.7 }));
        var parts = [P(zefG.clone(), '#FFF6F0', [0, 0, 0])];
        for (var s = -1; s <= 1; s += 2) {
          parts.push(P(new THREE.SphereGeometry(0.16, 10, 8), '#2B1A3D', [s * 0.36, 0.2, 1.04], null, [1, 1.25, 0.6]));
          parts.push(P(new THREE.SphereGeometry(0.05, 6, 5), '#FFFFFF', [s * 0.36 - 0.05, 0.28, 1.15]));
          parts.push(P(new THREE.SphereGeometry(0.17, 10, 8), '#FF9DB5', [s * 0.65, -0.1, 0.89], null, [1, 0.65, 0.4]));
        }
        parts.push(P(new THREE.TorusGeometry(0.17, 0.05, 6, 12, PI), '#2B1A3D', [0, -0.04, 1.09], [0, 0, PI]));
        var mesh = K.build(parts, { mat: mat, outline: 0.07 });
        mesh.position.y = -999; scene.add(mesh);
        return {
          i: i, mesh: mesh, mat: mat, state: 'off', t: 0, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ang: 0,
          side: 0, crossed: 0, touches: 0, ts: 1, last: null, lock: 0, freeze: 0, squash: 0, traj: 0, rally: 0, spiked: false, trail: 0,
          land: { x: 0, z: 0, t: 1, side: 0 },
          fill: flat(discG, '#2B1A3D', 0.26, -3), rim: flat(rimG, '#FFFFFF', 0.95, -2),
        };
      }
      var balls = [makeBall(0)];
      if (MAP.two) balls.push(makeBall(1));
      var toastC = K.color('#A85A1E'), freshC = K.color('#FFFFFF'), goldC = K.color('#FFC266');

      var ripples = [], ripI = 0;
      if (MAP.springy) {
        for (var ri = 0; ri < 6; ri++) ripples.push({ m: flat(rimG, '#FFFFFF', 0.7, -1), t: 9 });
      }
      function ripple(x, z) {
        if (!ripples.length) return;
        var q = ripples[ripI]; ripI = (ripI + 1) % ripples.length; q.t = 0; q.m.position.set(x, 0.05, z);
      }

      /* ---------------- камера ---------------- */
      var YAW = duel ? 0.2 : 0.24, PITCH = 0.52;
      var cam = { dist: 40, asp: 0, trauma: 0, cy: 2.6 };
      var _cv = new V3(), fitPts = [];
      (function () {
        var i, j;
        for (i = -1; i <= 1; i += 2) {
          for (j = -1; j <= 1; j += 2) fitPts.push(new V3(i * (HX + 0.7), 0, j * (HZ + 0.6)), new V3(i * (HX - 0.6), 3.4, j * (HZ - 0.6)));
          fitPts.push(new V3(i * HX * 0.7, APEX + 0.6, 0));
        }
      })();
      function place(dist) {
        var cp = Math.cos(PITCH) * dist;
        camera.position.set(Math.sin(YAW) * cp, cam.cy + Math.sin(PITCH) * dist, Math.cos(YAW) * cp);
        camera.lookAt(0, cam.cy, 0);
      }
      function fit() {
        var asp = camera.aspect || 16 / 9; cam.asp = asp;
        var band = Math.max(1, (16 / 9) / asp);   // узкий экран: HUD живёт в полосе 16:9
        var lo = 12, hi = 120;
        for (var it = 0; it < 22; it++) {
          var mid = (lo + hi) / 2, ok = true;
          place(mid); camera.updateMatrixWorld();
          for (var i = 0; i < fitPts.length; i++) {
            _cv.copy(fitPts[i]).project(camera);
            if (Math.abs(_cv.x) > 0.96 || _cv.y > 0.76 / band || _cv.y < -0.93 / band) { ok = false; break; }
          }
          if (ok) hi = mid; else lo = mid;
        }
        cam.dist = hi;
      }
      function camUpdate(dt) {
        if (Math.abs((camera.aspect || 16 / 9) - cam.asp) > 0.001) fit();
        place(cam.dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.55, t = performance.now() / 1000;
          camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * s * 0.5;
          camera.position.y += (Math.sin(t * 59 + 1) + Math.sin(t * 37)) * s * 0.4;
          cam.trauma = Math.max(0, cam.trauma - dt * 2);
        }
      }
      var CY = Math.cos(YAW), SY = Math.sin(YAW);

      /* ---------------- игроки и команды ---------------- */
      var teams = [{ score: 0, members: [], bump: 0, fumble: 0, delay: 0, errx: 0, errz: 0, key: '' }, { score: 0, members: [], bump: 0, fumble: 0, delay: 0, errx: 0, errz: 0, key: '' }];
      var rings = null, bodies = [], stepOpts = { gravity: -32 };
      var over = false, golden = false, winner = -1, celebT = 0, clock = 0, statusT = 0, lastStatus = '', greeted = false, sndT = 0, trajN = 0;
      var dbg = G.volleyDbg = { rallies: [], points: [0, 0], touch: 0, pass: 0, spike: 0, block: 0, boom: 0, net: 0, cross: 0 };
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p3 = new V3(), _s3 = new V3(), _v = new V3(), _v2 = new V3();

      function setStatus(s, dur) { if (s !== lastStatus) { G.status(s); lastStatus = s; } statusT = dur || 0; }
      function popAt(text, x, y, z, col) { var pr = T3.project(_v2.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function say(p, s, t) { p.data.emo = s; p.data.emoT = t || 1.1; }
      function sideOf(team) { return team ? 1 : -1; }
      function restFace(team) { return team ? -PI / 2 + 0.85 : PI / 2 - 0.55; }

      function spawnPos(p) {
        var tm = teams[p.data.team], n = tm.members.length, i = tm.members.indexOf(p), sd = sideOf(p.data.team);
        var fr = n === 1 ? 0.55 : [0.3, 0.72, 0.52, 0.86][i % 4];
        var zz = n === 1 ? 0 : (n === 2 ? [0.35, -0.35][i] : [0.05, -0.1, 0.65, -0.65][i % 4]);
        return { x: sd * HX * fr, z: zz * HZ };
      }

      /* ---------------- полёт зефира ---------------- */
      // где и через сколько секунд зефир коснётся скатерти (по формуле, с учётом бортов и сетки)
      function predict(b) {
        var disc = b.vy * b.vy + 2 * GB * Math.max(0, b.y - BR), t = (b.vy + Math.sqrt(disc)) / GB;
        var limX = HX - BR, x = b.x + b.vx * t, z = fold(b.z + b.vz * t, HZ - BR + 0.5);
        if (b.vx && b.x * b.vx < 0) {
          var tn = -b.x / b.vx;
          if (tn < t && b.y + b.vy * tn - GB * tn * tn / 2 - BR * 0.6 < NH) x = -b.vx * 0.45 * (t - tn) + (b.x < 0 ? -0.6 : 0.6);
        }
        x = fold(x, limX);
        b.land.x = x; b.land.z = z; b.land.t = t / b.ts; b.land.side = x < 0 ? 0 : 1;
      }
      // бросить по дуге в точку (tx, tz), верх дуги — apex; при перелёте выше сетки
      function lob(b, tx, tz, apex) {
        for (var i = 0; i < 8; i++) {
          var vy = Math.sqrt(2 * GB * Math.max(0.6, apex - b.y));
          var T = (vy + Math.sqrt(vy * vy + 2 * GB * Math.max(0, b.y - BR))) / GB;
          b.vx = (tx - b.x) / T; b.vz = (tz - b.z) / T; b.vy = vy;
          if (b.x * tx >= 0) return;
          var tn = -b.x / b.vx;
          if (b.y + vy * tn - GB * tn * tn / 2 - BR * 0.6 > NH + 0.35) return;
          apex += 0.9;
        }
      }
      // гас: круто вниз, но так, чтобы пройти над сеткой
      function smash(b, tx, tz) {
        var T = 0.62;
        for (var i = 0; i < 16; i++) {
          b.vx = (tx - b.x) / T; b.vz = (tz - b.z) / T; b.vy = (BR - b.y + GB * T * T / 2) / T;
          var tn = -b.x / b.vx;
          if (tn < 0 || b.y + b.vy * tn - GB * tn * tn / 2 - BR * 0.6 > NH + 0.2) return;
          T += 0.08;
        }
      }
      function setHeat(b) { b.ts = (1 + Math.min(10, b.crossed) * 0.05) * (golden ? 1.12 : 1); }
      function tint(b) {
        var k = clamp(b.crossed / HOT, 0, 1);
        if (k < 0.5) b.mat.color.copy(freshC).lerp(goldC, k * 2);
        else b.mat.color.copy(goldC).lerp(toastC, (k - 0.5) * 2);
      }

      function serve(b, team) {
        var sd = sideOf(team), m = teams[team].members;
        var who = m.length ? m[(Math.random() * m.length) | 0] : null;
        b.state = 'serve'; b.t = 0; b.side = team; b.crossed = golden ? 3 : 0; b.touches = 0; b.last = null; b.rally = 0; b.spiked = false;
        b.x = sd * HX * 0.68; b.z = who ? clamp(who.data.b.z, -HZ * 0.6, HZ * 0.6) : 0; b.y = 6.4; b.vx = b.vy = b.vz = 0; b.spin = 0; b.ang = 0; b.squash = 0; b.freeze = 0; b.lock = 0;
        setHeat(b); tint(b);
        fx.burst('stars', { x: b.x, y: b.y, z: b.z }, { n: 6, power: 0.4 });
        G.sfx('pop', { vol: 0.5, pitch: 1.2 });
      }
      function launchServe(b) {
        var opp = 1 - b.side, sd = sideOf(opp);
        b.state = 'fly'; b.traj = ++trajN;
        lob(b, sd * HX * rnd(0.4, 0.75), rnd(-0.6, 0.6) * HZ, APEX + 1.1);
        predict(b);
        G.sfx('whoosh', { vol: 0.35, pitch: 0.8 });
      }

      // направление джойстика в мире
      function aim(inp, out) {
        out.x = inp.x * CY + inp.y * SY; out.z = -inp.x * SY + inp.y * CY;
        return out;
      }
      var _aim = { x: 0, z: 0 };

      function afterHit(b, p) {
        b.last = p; b.lock = 0.12; b.traj = ++trajN; p.data.touchCd = 0.4;
        if (b.side === p.data.team) b.touches++;
        predict(b);
      }
      function boom(b, p) {   // поджаренный зефир взрывается от касания
        dbg.boom++;
        fx.burst('stars', { x: b.x, y: b.y, z: b.z }, { n: 12, power: 1, color: '#FF8A3D' });
        fx.burst('confetti', { x: b.x, y: b.y, z: b.z }, { n: 24, colors: ['#FF8A3D', '#FFD23F', '#FFF4D8', '#A85A1E'] });
        fx.burst('dust', { x: b.x, y: b.y, z: b.z }, { n: 10, power: 1 });
        G.sfx('splat', { vol: 0.6, pitch: 0.6 }); G.sfx('clunk', { vol: 0.5, pitch: 0.7 });
        cam.trauma = Math.min(1, cam.trauma + 0.5); G.shake(7);
        popAt('Бабах!', b.x, b.y + 1.5, b.z, '#FF8A3D');
        for (var i = 0; i < G.players.length; i++) {
          var q = G.players[i], o = q.data.b, dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz);
          if (q === p || d > 4.5 || d < 0.01) continue;
          o.vx += dx / d * 9; o.vz += dz / d * 9; o.vy = 5; o.grounded = false; q.data.stun = 0.35; q.data.J.hit(0.5, dx / d, dz / d); G.buzz(q, 90);
        }
        b.freeze = 0.09; b.squash = 1;
      }

      function bodyTouch(b, p) {
        var d = p.data, o = d.b, team = d.team, opp = sideOf(1 - team), sd = -opp;
        var air = !o.grounded && o.y > R + 0.7, blocked = air && Math.abs(o.x) < 2.6 && b.spiked;
        dbg.touch++;
        if (blocked) {
          dbg.block++;
          lob(b, opp * HX * rnd(0.2, 0.5), clamp(b.z + rnd(-2, 2), -HZ + 1, HZ - 1), Math.max(NH + BR + 1.2, b.y + 1));
          say(p, pick(LINES.block), 1); G.sfx('bump', { vol: 0.6, pitch: 0.8 }); cam.trauma = Math.min(1, cam.trauma + 0.3);
        } else {
          var far = Math.abs(o.x) > HX * 0.42, keepIt = b.side === team && b.touches === 0 && far;
          var off = clamp(b.z - o.z, -1.5, 1.5), tz = clamp(o.z + off * 2 + o.vz * 0.35 + rnd(-1.6, 1.6), -HZ + 1, HZ - 1);
          var tx = keepIt ? sd * HX * rnd(0.16, 0.34) : opp * HX * rnd(0.3, 0.8);
          lob(b, tx, tz, keepIt ? Math.max(APEX - 1, b.y + 2) : Math.max(APEX, b.y + 1.5));
          G.sfx('boing', { vol: 0.4, pitch: 0.75 + Math.random() * 0.15 });
        }
        b.spiked = false; b.squash = 0.8; b.spin = rnd(-2.5, 2.5);
        d.J.squash(0.7); o.vy = Math.min(o.vy, 0) - 2;
        fx.burst('dust', { x: b.x, y: b.y - BR * 0.6, z: b.z }, { n: 6, power: 0.3 });
        G.buzz(p, 50);
        if (b.crossed >= HOT) boom(b, p);
        afterHit(b, p);
      }

      function canReach(b, p) {
        var o = p.data.b, dy = b.y - o.y;
        return b.state === 'fly' && Math.hypot(b.x - o.x, b.z - o.z) < 2.75 + p.data.bonus && dy > -1.6 && dy < 3.5 && (b.x - 0) * sideOf(p.data.team) > -1.1;
      }
      function strike(b, p, inp) {
        var d = p.data, o = d.b, opp = sideOf(1 - d.team);
        aim(inp, _aim);
        var air = !o.grounded && o.y > R + 0.55;
        var spike = air && Math.abs(o.x) < HX * 0.55 && b.y > NH + 0.45;
        var tz = clamp((Math.abs(_aim.z) > 0.25 ? _aim.z * HZ : rnd(-0.7, 0.7) * HZ), -HZ + 1, HZ - 1);
        var depth = clamp(0.55 + _aim.x * opp * 0.3 + rnd(-0.1, 0.1), 0.25, 0.85);
        if (spike) {
          dbg.spike++;
          smash(b, opp * HX * depth, tz);
          b.spiked = true; b.freeze = 0.09; b.squash = 1; b.spin = opp * -8;
          say(p, pick(LINES.spike), 1);
          G.sfx('splat', { vol: 0.75, pitch: 0.75 }); G.sfx('whoosh', { vol: 0.6, pitch: 1.4 });
          fx.burst('stars', { x: b.x, y: b.y, z: b.z }, { n: 10, power: 0.9 });
          cam.trauma = Math.min(1, cam.trauma + 0.45); G.shake(6); G.buzz(p, 110);
        } else {
          dbg.pass++;
          lob(b, opp * HX * depth, tz, Math.max(APEX + 0.3, b.y + 2));
          b.spiked = false; b.squash = 0.7; b.freeze = 0.035; b.spin = opp * -3;
          G.sfx('bump', { vol: 0.55, pitch: 1.15 }); G.sfx('boing', { vol: 0.25, pitch: 1.3 });
          fx.burst('dust', { x: b.x, y: b.y, z: b.z }, { n: 7, power: 0.45 });
          G.buzz(p, 60);
        }
        fx.burst('drops', { x: b.x, y: b.y, z: b.z }, { color: p.color, n: 7, power: 0.45 });
        d.swing = 0; d.J.poke(opp, _aim.z, 0.8);
        if (b.crossed >= HOT) boom(b, p);
        afterHit(b, p);
      }

      function point(b) {
        var lost = b.x < 0 ? 0 : 1, win = 1 - lost, tm = teams[win];
        tm.score++; tm.bump = 1; dbg.points[win]++; dbg.rallies.push(+b.rally.toFixed(1));
        b.state = 'dead'; b.t = 0; b.y = BR * 0.55; b.side = lost;
        var who = b.last;
        if (who && who.data.team === win) { who.score++; say(who, pick(LINES.point), 1.6); }
        teams[lost].members.forEach(function (p) { if (Math.random() < 0.5) say(p, pick(LINES.lose), 1.3); G.buzz(p, 70); });
        tm.members.forEach(function (p) { p.data.J.celebrate(); G.buzz(p, 180); });
        fx.burst('drops', { x: b.x, y: 0.5, z: b.z }, { color: '#FFF4E8', n: 18, power: 0.8 });
        fx.burst('dust', { x: b.x, y: 0.3, z: b.z }, { n: 12, power: 0.9 });
        fx.burst('stars', { x: b.x, y: 1.2, z: b.z }, { n: 8, power: 0.7, color: TEAMS[win].col });
        for (var i = 0; i < 2; i++) fx.burst('confetti', { x: sideOf(win) * HX * (0.35 + i * 0.35), y: 3, z: rnd(-2, 2) }, { n: 16, colors: [TEAMS[win].col, '#FFFFFF', '#FFD23F'] });
        ripple(b.x, b.z);
        popAt('+1', b.x, 2.4, b.z, TEAMS[win].col);
        G.sfx('plop', { vol: 0.8, pitch: 0.7 }); G.sfx('goal', { vol: 0.45, pitch: 1.2 });
        cam.trauma = Math.min(1, cam.trauma + 0.55); G.shake(8);
      }

      function updateBall(b, dt) {
        b.squash = Math.max(0, b.squash - dt * 3.2);
        if (b.state === 'serve') {
          b.t += dt; b.y = 6.4 + Math.sin(b.t * 5) * 0.25; predict(b);
          b.land.x = b.x; b.land.z = b.z; b.land.side = b.side; b.land.t = 1.6;
          if (b.t > 1.25) launchServe(b);
          return;
        }
        if (b.state === 'dead') {
          b.t += dt;
          if (b.t > 1.5 && !golden) serve(b, b.side);
          return;
        }
        if (b.state !== 'fly') return;
        b.rally += dt; b.lock -= dt;
        if (b.freeze > 0) { b.freeze -= dt; return; }
        var n = Math.max(1, Math.ceil(dt * b.ts * 120 - 1e-6)), h = dt * b.ts / n;
        for (var s = 0; s < n; s++) {
          var px = b.x;
          b.x += b.vx * h; b.z += b.vz * h; b.y += (b.vy - GB * h / 2) * h; b.vy -= GB * h;
          var lx = HX - BR, lz = HZ - BR + 0.5;
          if (b.x > lx) { b.x = 2 * lx - b.x; b.vx = -Math.abs(b.vx); b.squash = 0.4; } else if (b.x < -lx) { b.x = -2 * lx - b.x; b.vx = Math.abs(b.vx); b.squash = 0.4; }
          if (b.z > lz) { b.z = 2 * lz - b.z; b.vz = -Math.abs(b.vz); } else if (b.z < -lz) { b.z = -2 * lz - b.z; b.vz = Math.abs(b.vz); }
          // сетка
          if (px * b.x <= 0 && px !== b.x) {
            if (b.y - BR * 0.6 < NH) {
              dbg.net++;
              b.x = px < 0 ? -0.6 : 0.6; b.vx = (px < 0 ? -1 : 1) * Math.max(1.2, Math.abs(b.vx) * 0.45); b.vy = Math.max(b.vy * 0.4, 2.5);
              b.squash = 0.8; netHit = 1; b.spiked = false; b.traj = ++trajN;
              G.sfx('wobble', { vol: 0.5, pitch: 1.4 });
              fx.burst('drops', { x: 0, y: NH - 0.2, z: b.z }, { color: '#FFD23F', n: 6, power: 0.3 });
            } else {
              var side = b.x < 0 ? 0 : 1;
              if (side !== b.side) {
                b.side = side; b.touches = 0; b.crossed++; dbg.cross++; setHeat(b); tint(b);
                if (b.crossed === HOT) { popAt('Поджарился!', b.x, b.y + 1.5, b.z, '#A85A1E'); G.sfx('sizzle', { vol: 0.6 }); }
              }
            }
          }
          // желейки
          if (b.lock <= 0) for (var i = 0; i < G.players.length; i++) {
            var p = G.players[i], d = p.data, o = d.b;
            if (d.touchCd > 0 || d.stun > 0 || o.x * b.x < 0 && Math.abs(b.x) > 0.9) continue;
            var dx = b.x - o.x, dy = b.y - (o.y + 0.45), dz = b.z - o.z, rr = BR + 1.05 + d.bonus * 0.5;
            if (dx * dx + dy * dy + dz * dz >= rr * rr || b.y < o.y - 0.7) continue;
            if (b.vy > 1 && dy > 0) continue;
            bodyTouch(b, p); break;
          }
          if (b.freeze > 0) break;
          if (b.y <= BR) { b.y = BR; point(b); return; }
        }
        predict(b);
        b.ang += b.spin * dt; b.spin *= Math.exp(-3.5 * dt); b.ang *= Math.exp(-2.6 * dt);   // кувыркнулся и выровнялся лицом вверх
        if (b.crossed >= HOT) { b.trail -= dt; if (b.trail <= 0) { b.trail = 0.09; fx.burst('dust', { x: b.x, y: b.y + 0.4, z: b.z }, { n: 2, power: 0.2 }); } }
        else if (b.spiked) { b.trail -= dt; if (b.trail <= 0) { b.trail = 0.05; fx.burst('drops', { x: b.x, y: b.y, z: b.z }, { color: '#FFFFFF', n: 1, power: 0.05 }); } }
      }
      var netHit = 0;

      function drawBall(b) {
        var fill = b.fill, rim = b.rim;
        if (b.state === 'off' || (b.state === 'dead' && b.t > 0.9) || (over && b.state !== 'dead')) {
          b.mesh.position.y = -999; fill.position.y = rim.position.y = -999; return;
        }
        var sq = b.squash * 0.3 * Math.cos(b.squash * 11);
        if (b.state === 'dead') {   // расплющился о скатерть
          var k = Math.min(1, b.t / 0.12), out = b.t > 0.6 ? Math.max(0.01, 1 - (b.t - 0.6) / 0.3) : 1;
          b.mesh.scale.set((1 + 0.55 * k) * out, (1 - 0.6 * k) * out, (1 + 0.55 * k) * out);
          b.mesh.position.set(b.x, 0.45, b.z); b.mesh.rotation.set(0, YAW, 0);
          fill.position.y = rim.position.y = -999; return;
        }
        b.mesh.position.set(b.x, b.y, b.z);
        b.mesh.rotation.set(0, YAW, b.ang + Math.sin(clock * 2 + b.i * 2) * 0.1);
        b.mesh.scale.set(1 + sq * 0.8, 1 - sq, 1 + sq * 0.8);
        var L = b.land, left = clamp(L.t / 1.8, 0, 1), rs = 1.15 + left * 2.1;
        var blink = L.t < 0.45 ? 1 + Math.sin(clock * 30) * 0.08 : 1;
        rim.material.color.copy(teamCol[L.side]); fill.material.color.copy(teamCol[L.side]);
        rim.position.set(L.x, 0.05, L.z); rim.scale.set(rs * blink, 1, rs * blink);
        var fs = 0.45 + (1 - left) * 0.75;   // тёмная тень-цель растёт навстречу сжимающемуся кольцу
        fill.position.set(L.x, 0.035, L.z); fill.scale.set(fs, 1, fs);
      }

      /* ---------------- желейки ---------------- */
      function control(p, dt) {
        var d = p.data, b = d.b, inp = G.frozen ? ZERO : p.inp;
        d.touchCd -= dt; d.swing -= dt; d.cd -= dt;
        if (d.stun > 0) { d.stun -= dt; var f = Math.exp(-2.5 * dt); b.vx *= f; b.vz *= f; return; }
        var moving = Math.abs(inp.x) + Math.abs(inp.y) > 0.25;
        if (K.move(b, inp, YAW, { dt: dt, speed: SPEED * d.spdK, accel: moving ? 58 : 46, airAccel: 22, jump: JUMP, variable: false })) {
          G.sfx('boing', { vol: 0.2, pitch: 1.15 + Math.random() * 0.2 });
          fx.burst('dust', { x: b.x, y: 0.2, z: b.z }, { n: 4, power: 0.25 });
          if (MAP.springy) ripple(b.x, b.z);
        }
        if (!moving) {
          var want = restFace(d.team), df = Math.atan2(Math.sin(want - b.facing), Math.cos(want - b.facing));
          b.facing += df * (1 - Math.exp(-7 * dt));
        }
        if (inp.bPressed && d.cd <= 0) {
          d.swing = 0.22; d.cd = 0.34;
          d.J.poke(-sideOf(d.team), 0, 0.6); G.sfx('whoosh', { vol: 0.18, pitch: 1.7 });
        }
        if (d.swing > 0) for (var i = 0; i < balls.length; i++) {
          var q = balls[i];
          if (q.lock <= 0 && canReach(q, p)) { strike(q, p, inp); break; }
        }
      }

      function limits() {
        var i, j;
        for (i = 0; i < bodies.length; i++) {
          var b = bodies[i], sd = sideOf(b.tag.data.team);
          if (b.x * sd < 0.85) { b.x = sd * 0.85; if (b.vx * sd < 0) b.vx = 0; }
          if (b.x * sd > HX - 0.55) { b.x = sd * (HX - 0.55); if (b.vx * sd > 0) b.vx = 0; }
          if (b.z > HZ - 0.4) { b.z = HZ - 0.4; if (b.vz > 0) b.vz = 0; } else if (b.z < -HZ + 0.4) { b.z = -HZ + 0.4; if (b.vz < 0) b.vz = 0; }
        }
        for (i = 0; i < bodies.length; i++) for (j = i + 1; j < bodies.length; j++) {
          var a = bodies[i], c = bodies[j], dx = c.x - a.x, dz = c.z - a.z, d2 = dx * dx + dz * dz;
          if (d2 >= 3.4 || d2 < 1e-6 || Math.abs(c.y - a.y) > 1.6) continue;
          var d = Math.sqrt(d2), pen = (1.84 - d) * 0.3;
          a.x -= dx / d * pen; a.z -= dz / d * pen; c.x += dx / d * pen; c.z += dz / d * pen;
        }
      }

      function updateJelly(p, dt) {
        var d = p.data, b = d.b;
        d.J.update(dt, { x: b.x, y: b.y - R, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, grounded: b.grounded, facing: b.facing, ground: 0 });
        if (MAP.springy) { if (!d.wasG && b.grounded && d.fall > 7) { ripple(b.x, b.z); G.sfx('wobble', { vol: 0.2, pitch: 1.5 }); } d.wasG = b.grounded; d.fall = -b.vy; }
        var s = d.swing > 0 ? 1.45 : 1;
        _m4.compose(_p3.set(b.x, 0.05, b.z), _q.identity(), _s3.set(s, 1, s)); rings.setMatrixAt(d.idx, _m4);
        if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
      }

      function stepAll(dt, live) {
        var i;
        clock += dt; sndT -= dt;
        if (live) for (i = 0; i < G.players.length; i++) control(G.players[i], dt);
        else for (i = 0; i < bodies.length; i++) { var f = Math.exp(-5 * dt); bodies[i].vx *= f; bodies[i].vz *= f; }
        K.step(bodies, dt, stepOpts);
        limits();
        if (live) for (i = 0; i < balls.length; i++) updateBall(balls[i], dt);
        for (i = 0; i < balls.length; i++) drawBall(balls[i]);
        for (i = 0; i < G.players.length; i++) updateJelly(G.players[i], dt);
        rings.instanceMatrix.needsUpdate = true;
        for (i = 0; i < 2; i++) teams[i].bump = Math.max(0, teams[i].bump - dt * 1.4);
        for (i = 0; i < ripples.length; i++) {
          var q = ripples[i]; if (q.t > 0.6) { q.m.position.y = -999; continue; }
          q.t += dt; var k = q.t / 0.6; q.m.scale.set(0.8 + k * 3, 1, 0.8 + k * 3); q.m.material.opacity = 0.75 * Math.max(0, 1 - k);
        }
        netHit = Math.max(0, netHit - dt * 1.8);
        net.position.x = Math.sin(netHit * 26) * netHit * 0.22;
        fx.update(dt);
      }

      /* ---------------- боты ---------------- */
      // раз на каждую новую траекторию команда «решает», прозевает ли она этот мяч
      function teamThink() {
        for (var t = 0; t < 2; t++) {
          var tm = teams[t], q = ballFor(t);
          var key = q ? q.i + ':' + q.traj : '';
          if (key === tm.key) continue;
          tm.key = key; tm.errx = tm.errz = 0; tm.delay = 0; tm.fumble = 0;
          if (!q) continue;
          var pm = 0.05 + (1 - LV) * 0.2 + q.crossed * 0.028 + (q.spiked ? 0.2 : 0) + (golden ? 0.1 : 0);
          if (q.crossed === 0) pm *= 0.35;   // подачу берут почти всегда
          pm += Math.max(0, q.rally - 10) * 0.03;
          tm.delay = 0.08 + (1 - LV) * 0.2;
          if (Math.random() < pm) {
            var a = Math.random() * TAU, m = rnd(2.8, 4.6);
            tm.fumble = 1; tm.errx = Math.cos(a) * m; tm.errz = Math.sin(a) * m; tm.delay += rnd(0.2, 0.7);
          }
          tm.at = clock;
        }
      }
      // ближайший по времени зефир, который падает на сторону t
      function ballFor(t) {
        var best = null;
        for (var i = 0; i < balls.length; i++) {
          var q = balls[i];
          if ((q.state !== 'fly' && q.state !== 'serve') || q.land.side !== t) continue;
          if (q.state === 'serve') continue;
          if (!best || q.land.t < best.land.t) best = q;
        }
        return best;
      }
      function steer(p, tx, tz, k) {
        var b = p.data.b, dx = tx - b.x, dz = tz - b.z, l = Math.hypot(dx, dz);
        if (l < 0.25) { p.inp.x = 0; p.inp.y = 0; return l; }
        var s = Math.min(1, l / 1.2) * k / l; dx *= s; dz *= s;
        p.inp.x = dx * CY - dz * SY; p.inp.y = dx * SY + dz * CY;
        return l;
      }
      function reachCost(p, q) { var b = p.data.b; return Math.hypot(q.land.x - b.x, q.land.z - b.z) + (p.data.stun > 0 ? 8 : 0); }

      function bot(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        if (!b) return;
        inp.a = inp.b = false;
        var tm = teams[d.team], sd = sideOf(d.team), q = ballFor(d.team), k = 0.78 + LV * 0.22;
        var list = tm.members, i = list.indexOf(p);
        var taker = null, best = 1e9;
        if (q) for (var j = 0; j < list.length; j++) {
          var o = list[j]; if (o.offline && !o.bot && o.afk) continue;
          var c = reachCost(o, q); if (c < best) { best = c; taker = o; }
        }
        if (taker === p) {
          if (clock - tm.at < tm.delay) { p.inp.x = p.inp.y = 0; return; }
          var lx = q.land.x + tm.errx, lz = q.land.z + tm.errz;
          var near = Math.abs(q.land.x) < HX * 0.45 && !tm.fumble;
          // где встать: чуть позади места падения (подальше от сетки)
          var tx = lx + sd * 0.45, tz = lz;
          // прыжок на гас: зефир над сеткой и вот-вот окажется на высоте удара
          var tHit = q.land.t - 0.3;
          if (near && b.grounded && tHit > 0.2 && tHit < 0.5) {
            var ft = tHit * q.ts, yAt = q.y + q.vy * ft - GB * ft * ft / 2, xAt = q.x + q.vx * ft, zAt = q.z + q.vz * ft;
            if (yAt > NH + 0.6 && yAt < NH + 3.6 && xAt * sd > 0.2 && Math.hypot(xAt - b.x, zAt - b.z) < 2.8 && d.jumpKey !== tm.key) {
              d.jumpKey = tm.key;
              if (Math.random() < 0.3 + LV * 0.6) inp.a = true;
            }
          }
          if (!b.grounded) { inp.a = true; tx = q.x + sd * 0.5; tz = q.z; }
          steer(p, sd * clamp(tx * sd, 0.9, HX - 0.6), clamp(tz, -HZ + 0.5, HZ - 0.5), tm.fumble ? k * 0.8 : k);
          if (!tm.fumble && d.cd <= 0 && canReach(q, p) && q.lock <= 0) {
            var good = !b.grounded ? q.y > NH + 0.45 : (q.vy < 0 && q.y - b.y < 2.6);
            if (good && d.hitKey !== tm.key) {
              d.hitKey = tm.key;
              if (!b.grounded || Math.random() < 0.25 + LV * 0.4) { inp.b = true; d.aimZ = rnd(-1, 1); }
            }
          }
          if (inp.b) { inp.x = -sd * 0.2; inp.y = d.aimZ; }
          return;
        }
        // остальные расходятся по площадке и ждут
        var n = list.length, sp = spawnPos(p), hx = sp.x, hz = sp.z;
        if (q) {
          var front = i % 2 === 0;
          hx = sd * HX * (front ? 0.24 : 0.7);
          hz = n <= 2 ? (q.land.z > 0 ? -0.35 : 0.35) * HZ : [0.5, -0.5, -0.15, 0.15][i % 4] * HZ * 1.3;
          if (Math.hypot(hx - q.land.x, hz - q.land.z) < 3.2) hz = q.land.z + (q.land.z > 0 ? -3.4 : 3.4);
        }
        steer(p, hx, clamp(hz, -HZ + 0.8, HZ - 0.8), k * 0.75);
      }

      function result() {
        if (over) return;
        var sa = teams[0].score, sb = teams[1].score, A = teams[0].members.slice(), B = teams[1].members.slice();
        winner = sa === sb ? -1 : (sa > sb ? 0 : 1);
        over = true; celebT = 0.1; setStatus('');
        if (winner < 0) G.finish([A.concat(B)]);
        else G.finish([winner === 0 ? A : B, winner === 0 ? B : A].filter(function (g) { return g.length; }));
      }

      function startGolden() {
        golden = true; G.time -= GOLD_TIME; G.left = GOLD_TIME;
        setStatus('Ничья! Золотой зефир: следующее очко решает', 3.5); G.sfx('fanfare', { vol: 0.5, pitch: 1.3 });
        cam.trauma = 0.5;
        if (balls[1]) { balls[1].state = 'off'; }
        serve(balls[0], Math.random() < 0.5 ? 0 : 1);
      }

      /* ---------------- 2D поверх ---------------- */
      function drawBoard(ctx) {
        var D = G.draw;
        for (var t = 0; t < 2; t++) {
          var T = TEAMS[t], px = t ? 1188 : 196, bump = teams[t].bump;
          D.panel(ctx, px, 10, 216, 90, { r: 20, fill: T.col, lw: 4 });
          D.text(ctx, T.name, px + (t ? 138 : 78), 56, { size: 24, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: T.dark });
          ctx.save(); ctx.translate(px + (t ? 42 : 174), 56); ctx.scale(1 + bump * 0.55, 1 + bump * 0.55);
          D.text(ctx, String(teams[t].score), 0, 0, { size: 52, color: '#FFFFFF', outline: 9 });
          ctx.restore();
        }
        var hot = 0;
        for (var i = 0; i < balls.length; i++) if (balls[i].state === 'fly') hot = Math.max(hot, balls[i].crossed);
        if (golden && !over) D.text(ctx, 'Золотой зефир!', 800, 150, { size: 32, color: '#FFD23F', outline: 8 });
        else if (hot >= 3 && !over) D.text(ctx, (hot >= HOT ? 'Поджарен! ' : 'Жарче! ') + '×' + hot, 800, 148, { size: 24 + Math.min(10, hot), color: hot >= HOT ? '#FF8A3D' : '#FFD23F', outline: 7 });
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
          if (d.emo) {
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

      var firstSide = Math.random() < 0.5 ? 0 : 1, secondOn = false;

      return {
        start: function () {
          G.players.forEach(function (p, i) { p.data.team = i % 2; p.score = 0; teams[i % 2].members.push(p); });
          var rg = keep(new THREE.RingGeometry(0.9, 1.28, 28)); rg.rotateX(-PI / 2);
          rings = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }), Math.max(1, G.players.length));
          rings.frustumCulled = false; rings.renderOrder = -1; rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(rings);
          G.players.forEach(function (p, i) {
            var d = p.data, tm = teams[d.team], other = teams[1 - d.team], less = tm.members.length < other.members.length;
            d.idx = i; d.spdK = less ? 1.1 : 1; d.bonus = less ? 0.35 : 0;
            var s = spawnPos(p);
            d.b = K.body({ r: R, x: s.x, y: R, z: s.z, facing: restFace(d.team), bounce: MAP.springy ? 0.42 : 0.1 });
            d.b.tag = p; d.b.ghost = true;
            d.J = K.jelly(p.look, { r: 1.1, facing: restFace(d.team) }); scene.add(d.J.group); d.J.spawn();
            rings.setColorAt(i, teamCol[d.team]);
            Object.assign(d, { touchCd: 0, swing: 0, cd: 0, stun: 0, emo: null, emoT: 0, jumpKey: '', hitKey: '', aimZ: 0, wasG: true, fall: 0 });
          });
          bodies = G.players.map(function (p) { return p.data.b; });
          serve(balls[0], firstSide); predict(balls[0]);
          balls[0].land.x = balls[0].x; balls[0].land.z = balls[0].z; balls[0].land.side = firstSide;
          fit(); camUpdate(0); stepAll(0, false);
        },

        update: function (dt) {
          if (!greeted) {
            greeted = true;
            var a = teams[0].members.length, b = teams[1].members.length;
            setStatus(a === b || !a || !b ? 'Уроните зефир на чужую половину!' : TEAMS[a < b ? 0 : 1].name + ': вас меньше — вы быстрее!', 3);
            G.sfx('whistle', { vol: 0.5 });
          }
          if (over) return;
          if (balls[1] && !secondOn && G.time >= SECOND_AT && !golden) {
            secondOn = true;
            serve(balls[1], balls[0].land.side);
            setStatus('Второй зефир!', 2.5); G.sfx('fanfare', { vol: 0.4, pitch: 1.4 });
          }
          teamThink();
          stepAll(dt, true);
          camUpdate(dt);
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
          var tied = teams[0].score === teams[1].score;
          if (golden) {
            if (!tied) { if (balls[0].state !== 'dead' || balls[0].t > 0.8) result(); }
            else if (G.left <= 0.06) {   // золотое время вышло: проигрывает та половина, куда падает зефир
              teams[1 - balls[0].land.side].score++; result();
            }
          } else if (G.left <= 0.001) {
            if (tied) startGolden(); else result();
          }
        },

        idle: function (dt) {
          stepAll(dt, false);
          camUpdate(dt);
          celebT -= dt;
          G.players.forEach(function (p) {
            var d = p.data;
            if (!over) d.J.lookAt(camera.position);
            else if ((winner < 0 || d.team === winner) && celebT <= 0 && Math.random() < 0.6) d.J.celebrate();
          });
          if (over && celebT <= 0) {
            celebT = 1.2;
            if (winner >= 0) for (var i = -1; i <= 1; i++) fx.burst('confetti', { x: i * HX * 0.5, y: 5, z: rnd(-2, 2) }, { n: 18, colors: [TEAMS[winner].col, '#FFFFFF', '#FFD23F'] });
          }
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
        },

        bot: bot,
        timeUp: function () {
          if (teams[0].score === teams[1].score) teams[1 - balls[0].land.side].score++;
          result();
        },
        draw: draw,

        destroy: function () {
          try { fx.dispose && fx.dispose(); } catch (e) { /* */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          K.dispose(scene);
          zefG.dispose();
          own.forEach(function (x) { try { x.dispose(); } catch (e) { /* */ } });
          G.players.forEach(function (p) { var d = p.data; if (d) { d.J = null; d.b = null; } });
          bodies.length = 0;
        },
      };
    },
  });
})();
