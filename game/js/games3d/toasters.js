/* ЖЕЛЕЙКИ — 3D-мини-игра «Тосты-пушки» (id 'toasters').
   Вид сверху под углом. Желейка едет в тостере на колёсиках и палит тостами. Тост один раз рикошетит.
   Стены из печенья крошатся. Три попадания — тостер сломан, желейка улетает на салфетке-парашюте.
   Б — тост, А — форсаж. Под конец края стола уходят в джем (упал в джем — минус сердце и прыжок обратно).
   Карты (G.map): 'table' Стол, 'maze' Вафельный лабиринт, 'melt' Тает.
   Договор — SPEC.md, «3D-игры». API набора — шапка js/kit3d.js. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = { table: { name: 'Стол' }, maze: { name: 'Вафельный лабиринт' }, melt: { name: 'Тает' } };
  var MAP_LIST = ['table', 'maze', 'melt'];

  var CS = 1.6;                       // клетка стола и стены
  var SPEED = 6.4, DASH = 15, DASH_T = 0.22, DASH_CD = 2.2;
  var SHOT_CD = 0.9, TSPEED = 12.5, TLIFE = 1.8, TR = 0.36, PR = 0.92, HP = 3, INVUL = 1.5;
  var MAXT = 48, MAXPUFF = 140, WARN = 3;
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };
  var HURT = ['Ай, корочка!', 'Меня подрумянили!', 'Крошки в глазах!', 'Это был мой бок!', 'Горячо!'];
  var BOOM = ['Приятного аппетита!', 'С пылу с жару!', 'Хрусть!', 'Завтрак подан!'];
  var BYE = ['Я ещё вернусь!', 'Лечу домой!', 'Ой, высоко!', 'Без меня не доедайте!'];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function angDiff(a, b) { var d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pickOf(a) { return a[(Math.random() * a.length) | 0]; }
  function darker(hex, k) {
    var h = String(hex || '#888888').replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16) || 0, r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + ((r * (1 - k) + 43 * k) | 0) + ',' + ((g * (1 - k) + 26 * k) | 0) + ',' + ((b * (1 - k) + 61 * k) | 0) + ')';
  }

  ZH.registerGame({
    id: 'toasters', dim: '3d',
    name: 'Тосты-пушки',
    goal: 'Стреляй тостами из своего тостера. Три попадания — и соперник улетает на салфетке. Останься последним!',
    controls: 'Джойстик — ехать и целиться · «Тост!» — выстрел (отскакивает один раз) · «Форсаж» — рывок. Печенье крошится, края стола тонут в джеме.',
    pad: { layout: 'move', a: 'Форсаж', b: 'Тост!' },
    time: 75, elimination: true, showScores: false,
    maps: MAP_LIST.map(function (id) { return { id: id, name: MAPS[id].name }; }),

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.6 : G.level;
      var MAP = MAPS[G.map] ? G.map : 'table';
      var Z = G.roomy || 1;
      var COLS = Z > 1.3 ? 23 : (Z > 1 ? 21 : 19), ROWS = Z > 1.3 ? 15 : (Z > 1 ? 13 : 11);
      var NC = COLS * ROWS, HX = COLS * CS / 2, HZ = ROWS * CS / 2;
      var own = [];
      function keep(x) { own.push(x); return x; }

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 3, mapSize: 1024, fog: false, fov: 36 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);
      if (S.lights) S.lights.follow(new V3(0, 0, 0));

      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s3 = new V3(), _p3 = new V3();
      var _v = new V3(), _v2 = new V3();
      var ZM = new THREE.Matrix4().makeScale(0, 0, 0);
      function setInst(m, i, x, y, z, rx, ry, rz, sx, sy, sz) {
        _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
        _m4.compose(_p3.set(x, y, z), _q, _s3.set(sx, sy, sz));
        m.setMatrixAt(i, _m4);
      }
      function imesh(geo, mt, n, cast, rec) {
        var m = new THREE.InstancedMesh(geo, mt, n);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false; m.castShadow = !!cast; m.receiveShadow = !!rec;
        for (var i = 0; i < n; i++) m.setMatrixAt(i, ZM);
        scene.add(m); return m;
      }
      var olM = keep(new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), side: THREE.BackSide }));
      function inflate(g, w) {
        var c = g.clone(), p = c.attributes.position, n = c.attributes.normal;
        for (var i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * w, p.getY(i) + n.getY(i) * w, p.getZ(i) + n.getZ(i) * w);
        return c;
      }

      // джемовое море под столом
      var seaM = keep(K.lit({ color: K.color('#C9264E'), roughness: 0.18 }));
      var sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(320, 320)), seaM);
      sea.rotation.x = -PI / 2; sea.position.y = -1.25; sea.renderOrder = 11; scene.add(sea);
      (function () {   // островки и ягоды в джеме вокруг стола
        var parts = [], i;
        for (i = 0; i < 34; i++) {
          var a = i / 34 * TAU + rnd(-0.08, 0.08), rx = HX + rnd(2.2, 9), rz = HZ + rnd(2, 6);
          var x = Math.cos(a) * rx * 1.08, z = Math.sin(a) * rz * 1.08;
          if (Math.abs(x) < HX + 1.2 && Math.abs(z) < HZ + 1.2) continue;
          if (i % 3) parts.push(P(new THREE.SphereGeometry(rnd(0.45, 0.9), 10, 8), i % 2 ? '#8E1535' : '#FF4F79', [x, -1.15, z]));
          else {
            parts.push(P(new THREE.CylinderGeometry(1.2, 1.2, 0.3, 14), '#D9A066', [x, -1.1, z]));
            parts.push(P(new THREE.CylinderGeometry(0.75, 0.75, 0.32, 14), '#F3D9A4', [x, -1.08, z]));
          }
        }
        scene.add(K.build(parts, { outline: 0.05, cast: false }));
      })();

      /* ---------------- стол из плиток ---------------- */
      var tileG = keep(K.rbox(CS * 0.985, 0.9, CS * 0.985, 0.16, 2));
      var tiles = imesh(tileG, keep(K.lit({ roughness: 0.9 })), NC, false, true);
      var tileOl = imesh(keep(inflate(tileG, 0.05)), olM, NC, false, false);
      tiles.renderOrder = 10;
      var TC = MAP === 'maze' ? ['#FFF1D0', '#F6D690'] : (MAP === 'melt' ? ['#DDF6FF', '#9FDDEF'] : ['#FFF8E7', '#FF9FB6']);
      var tc0 = K.color(TC[0]), tc1 = K.color(TC[1]), tcWarn = K.color('#E8264A');
      var sink = new Float32Array(NC), ringOf = new Int8Array(NC), tileState = new Int8Array(NC); // 0 цел, 1 дрожит, 2 тонет/утонул
      var i, c, r;
      for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
        i = r * COLS + c; ringOf[i] = Math.min(c, r, COLS - 1 - c, ROWS - 1 - r);
        tiles.setColorAt(i, (c + r) % 2 ? tc1 : tc0);
      }
      function cx(c) { return (c + 0.5) * CS - HX; }
      function cz(r) { return (r + 0.5) * CS - HZ; }
      function colOf(x) { return clamp(Math.floor((x + HX) / CS), 0, COLS - 1); }
      function rowOf(z) { return clamp(Math.floor((z + HZ) / CS), 0, ROWS - 1); }
      function idxAt(x, z) { return rowOf(z) * COLS + colOf(x); }
      function setTile(i) {
        var c = i % COLS, r = (i / COLS) | 0, t = G.time || 0, y = -0.45, rx = 0, rz = 0;
        if (tileState[i] === 1) { y += Math.sin(t * 34 + i) * 0.05; rx = Math.sin(t * 29 + i * 2) * 0.04; }
        if (tileState[i] === 2) { var s = sink[i]; y -= s * s * 3.2; rx = s * 0.7 * ((i % 3) - 1); rz = s * 0.7 * ((i % 5) - 2) * 0.5; }
        var k = sink[i] >= 1 ? 0 : 1;
        setInst(tiles, i, cx(c), y, cz(r), rx, 0, rz, k, k, k);
        setInst(tileOl, i, cx(c), y, cz(r), rx, 0, rz, k, k, k);
      }
      for (i = 0; i < NC; i++) setTile(i);
      function tilesDirty() { tiles.instanceMatrix.needsUpdate = tileOl.instanceMatrix.needsUpdate = true; if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true; }

      /* ---------------- стены: печенье или вафли ---------------- */
      var wall = new Int8Array(NC), wallSq = new Float32Array(NC);
      var waffle = MAP === 'maze';
      var wallMesh = K.build(waffle ? [
        P(K.rbox(1.46, 0.95, 1.46, 0.14, 2), '#E9A94E', [0, 0.47, 0]),
        P(K.rbox(1.4, 0.16, 0.14, 0.05, 1), '#B9762C', [0, 0.97, -0.36]),
        P(K.rbox(1.4, 0.16, 0.14, 0.05, 1), '#B9762C', [0, 0.97, 0.36]),
        P(K.rbox(0.14, 0.16, 1.4, 0.05, 1), '#B9762C', [-0.36, 0.97, 0]),
        P(K.rbox(0.14, 0.16, 1.4, 0.05, 1), '#B9762C', [0.36, 0.97, 0]),
      ] : [
        P(new THREE.CylinderGeometry(0.76, 0.8, 0.42, 14), '#D99A52', [0, 0.22, 0]),
        P(new THREE.CylinderGeometry(0.7, 0.76, 0.42, 14), '#E8B066', [0.03, 0.66, -0.02]),
        P(new THREE.DodecahedronGeometry(0.17), '#5C3A1E', [0.3, 0.87, 0.22], [0.3, 0.5, 0], [1, 0.55, 0.8]),
        P(new THREE.DodecahedronGeometry(0.1), '#6B4224', [-0.36, 0.87, 0.14], [0, 1.2, 0], [1.2, 0.55, 0.8]),
        P(new THREE.DodecahedronGeometry(0.14), '#5C3A1E', [-0.08, 0.87, -0.36], [0, 2.1, 0], [1.3, 0.55, 0.9]),
        P(new THREE.DodecahedronGeometry(0.08), '#5C3A1E', [0.36, 0.87, -0.24], [0, 0.4, 0], [1, 0.55, 1]),
        P(new THREE.DodecahedronGeometry(0.09), '#6B4224', [-0.12, 0.87, 0.4], [0, 0.9, 0], [1, 0.55, 1]),
        P(new THREE.DodecahedronGeometry(0.11), '#5C3A1E', [0.02, 0.87, 0.02], [0, 1.7, 0], [1.1, 0.55, 0.85]),
      ], { outline: false });
      var wallG = keep(wallMesh.geometry);
      var walls = imesh(wallG, wallMesh.material, NC, true, true);
      var wallOl = imesh(keep(inflate(wallG, 0.055)), olM, NC, false, false);
      var cWhite = new THREE.Color(1, 1, 1), cCrack = new THREE.Color(0.62, 0.45, 0.38);
      for (i = 0; i < NC; i++) walls.setColorAt(i, cWhite);
      function setWall(i) {
        var c = i % COLS, r = (i / COLS) | 0, h = wall[i];
        var k = h > 0 ? 1 : 0, sq = wallSq[i], w = 1 + sq * 0.25, hh = (h === 1 ? 0.68 : 1) * (1 - sq * 0.35);
        var yaw = waffle ? 0 : (i * 2.399) % TAU;
        setInst(walls, i, cx(c), 0, cz(r), 0, yaw, 0, k * w, k * hh, k * w);
        setInst(wallOl, i, cx(c), 0, cz(r), 0, yaw, 0, k * w, k * hh, k * w);
      }
      function wallsDirty() { walls.instanceMatrix.needsUpdate = wallOl.instanceMatrix.needsUpdate = true; if (walls.instanceColor) walls.instanceColor.needsUpdate = true; }

      // раскладка: рисуем четверть и отражаем — всем поровну
      (function () {
        var mc = (COLS - 1) / 2, mr = (ROWS - 1) / 2;
        function put(c, r) {
          var list = [[c, r], [COLS - 1 - c, r], [c, ROWS - 1 - r], [COLS - 1 - c, ROWS - 1 - r]];
          for (var k = 0; k < 4; k++) if (list[k][0] >= 0 && list[k][1] >= 0) wall[list[k][1] * COLS + list[k][0]] = 2;
        }
        var c, r;
        if (MAP === 'maze') {
          for (r = 1; r <= mr; r += 2) for (c = 2; c <= mc; c += 2) {
            var d = Math.random();
            if (d < 0.14) continue;   // проход
            put(c, r);
            if (d < 0.34 && c + 1 <= mc) put(c + 1, r); else if (d > 0.55 && r + 1 <= mr) put(c, r + 1);
          }
        } else {
          var n = Math.round((MAP === 'melt' ? 6 : 11) * NC / 209);
          for (var k = 0; k < n; k++) {
            c = 2 + ((Math.random() * (mc - 1)) | 0); r = 1 + ((Math.random() * mr) | 0);
            put(c, r);
            if (Math.random() < 0.8) put(c + (Math.random() < 0.5 ? 1 : 0), r + (Math.random() < 0.5 ? 1 : 0));
          }
          put(mc | 0, (mr | 0) - 2);
        }
        for (var i = 0; i < NC; i++) if (ringOf[i] === 0) wall[i] = 0;
      })();

      /* ---------------- тосты ---------------- */
      function toastGeo() {
        var s = new THREE.Shape();
        s.moveTo(-0.34, -0.4); s.lineTo(0.34, -0.4); s.lineTo(0.34, 0.12);
        s.bezierCurveTo(0.58, 0.22, 0.44, 0.5, 0, 0.45); s.bezierCurveTo(-0.44, 0.5, -0.58, 0.22, -0.34, 0.12); s.lineTo(-0.34, -0.4);
        var ex = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: false, curveSegments: 6 });
        ex.translate(0, 0, -0.09);
        var m = K.build([P(ex, '#C0752C'), P(ex, '#FFDF8F', [0, -0.005, 0], null, [0.78, 0.78, 1.18])], { outline: false });
        ex.dispose();
        return m;
      }
      var tm = toastGeo(), toastG = keep(tm.geometry), toastMat = tm.material;
      var toastOlG = keep(toastG.clone()); toastOlG.scale(1.14, 1.13, 1.4);
      var flatG = keep(toastG.clone()); flatG.rotateX(-PI / 2);
      var flatOlG = keep(toastOlG.clone()); flatOlG.rotateX(-PI / 2);
      var iToast = imesh(flatG, toastMat, MAXT, true, false), iToastOl = imesh(flatOlG, olM, MAXT, false, false);
      var toasts = [], tid = 0;
      for (i = 0; i < MAXT; i++) toasts.push({ on: false, x: 0, z: 0, vx: 0, vz: 0, t: 0, b: 1, spin: 0, owner: null, id: 0 });

      /* ---------------- дым и пар ---------------- */
      var puffG = keep(new THREE.IcosahedronGeometry(1, 1));
      var puffM = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
      var iPuff = imesh(puffG, puffM, MAXPUFF, false, false);
      var C_STEAM = new THREE.Color(1, 1, 1), C_SMOKE = K.color('#5E5560'), C_JAM = K.color('#FF4F79'), C_CRUMB = K.color('#E8B066'), C_DASH = K.color('#FFF4E2');
      for (i = 0; i < MAXPUFF; i++) iPuff.setColorAt(i, C_STEAM);
      var puffs = [], puffI = 0;
      for (i = 0; i < MAXPUFF; i++) puffs.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, max: 1, s: 0.3 });
      function puff(x, y, z, s, col, vy, spread, life) {
        var q = puffs[puffI];
        q.on = true; q.x = x; q.y = y; q.z = z; q.t = 0; q.s = s; q.max = life || 0.9;
        q.vx = rnd(-1, 1) * (spread || 0.3); q.vz = rnd(-1, 1) * (spread || 0.3); q.vy = vy == null ? 1.2 : vy;
        iPuff.setColorAt(puffI, col); iPuff.instanceColor.needsUpdate = true;
        puffI = (puffI + 1) % MAXPUFF;
      }
      function updatePuffs(dt) {
        for (var i = 0; i < MAXPUFF; i++) {
          var q = puffs[i];
          if (!q.on) { iPuff.setMatrixAt(i, ZM); continue; }
          q.t += dt; if (q.t >= q.max) { q.on = false; iPuff.setMatrixAt(i, ZM); continue; }
          q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
          var k = q.t / q.max, s = q.s * (0.5 + k) * (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
          setInst(iPuff, i, q.x, q.y, q.z, 0, 0, 0, s, s, s);
        }
        iPuff.instanceMatrix.needsUpdate = true;
      }
      var fx = K.fx(scene, { groundAt: function (x, z) { return Math.abs(x) < HX && Math.abs(z) < HZ && tileState[idxAt(x, z)] !== 2 ? 0 : -1.2; }, max: 160 });

      /* ---------------- бонусы и лужи ---------------- */
      var KINDS = ['double', 'shield', 'jam'];
      var KNAME = { double: 'Двойной тост', shield: 'Масло-щит', jam: 'Банка джема' };
      var KCOL = { double: '#FFB627', shield: '#FFE14D', jam: '#FF4F79' };
      var ringG = keep(new THREE.RingGeometry(0.72, 0.98, 24)); ringG.rotateX(-PI / 2);
      var items = [];
      KINDS.forEach(function (kind) {
        for (var n = 0; n < 2; n++) {
          var g = new THREE.Group(), obj;
          if (kind === 'double') {
            obj = new THREE.Group();
            for (var k = 0; k < 2; k++) { var m = new THREE.Mesh(toastG, toastMat); m.add(new THREE.Mesh(toastOlG, olM)); m.position.set(k ? 0.3 : -0.3, 0.75, k ? 0.12 : -0.12); m.rotation.z = k ? -0.2 : 0.2; obj.add(m); }
          } else if (kind === 'shield') {
            obj = K.build([P(K.rbox(1.25, 0.16, 0.9, 0.07, 1), '#FFFFFF', [0, 0.35, 0]), P(K.rbox(0.9, 0.5, 0.6, 0.12, 2), '#FFE14D', [0, 0.68, 0]), P(K.rbox(0.36, 0.5, 0.62, 0.08, 1), '#FFF3B0', [0.3, 0.7, 0])], { outline: 0.045 });
          } else {
            obj = K.build([P(new THREE.CylinderGeometry(0.46, 0.46, 0.85, 14), '#E8264A', [0, 0.62, 0]), P(new THREE.CylinderGeometry(0.5, 0.5, 0.22, 14), '#FFF4E2', [0, 1.14, 0]),
              P(new THREE.CylinderGeometry(0.47, 0.47, 0.36, 14), '#FFFFFF', [0, 0.6, 0]), P(new THREE.SphereGeometry(0.14, 8, 6), '#D7263D', [0, 0.6, 0.45])], { outline: 0.045 });
          }
          var ring = new THREE.Mesh(ringG, keep(new THREE.MeshBasicMaterial({ color: K.color(KCOL[kind]), toneMapped: false })));
          ring.position.y = 0.04; g.add(ring); g.add(obj); g.visible = false; scene.add(g);
          items.push({ kind: kind, g: g, obj: obj, on: false, x: 0, z: 0, t: 0 });
        }
      });
      var pudG = keep(new THREE.CircleGeometry(1, 22)); pudG.rotateX(-PI / 2);
      var pudM = keep(K.lit({ color: K.color('#C9264E'), transparent: true, opacity: 0.8, roughness: 0.05, depthWrite: false }));
      var puds = [];
      for (i = 0; i < 6; i++) {
        var pm = new THREE.Group();
        for (var j = 0; j < 4; j++) { var disk = new THREE.Mesh(pudG, pudM); disk.position.set(j ? Math.cos(j * 2.1) * 0.75 : 0, 0.03 + j * 0.002, j ? Math.sin(j * 2.1) * 0.6 : 0); disk.scale.setScalar(j ? 0.55 : 1); pm.add(disk); }
        pm.visible = false; scene.add(pm);
        puds.push({ m: pm, on: false, x: 0, z: 0, t: 0, owner: null });
      }

      /* ---------------- игроки ---------------- */
      var shieldG = keep(new THREE.SphereGeometry(1.45, 16, 12));
      var shieldM = keep(new THREE.MeshBasicMaterial({ color: K.color('#FFE14D'), transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false }));
      var wheelSpin = [];
      function makeToaster(col) {
        var parts = [
          P(K.rbox(1.6, 0.22, 2.0, 0.08, 2), '#5C3A1E', [0, 0.36, 0]),
          P(K.rbox(0.3, 0.72, 2.0, 0.14, 2), col, [-0.68, 0.76, 0]),
          P(K.rbox(0.3, 0.72, 2.0, 0.14, 2), col, [0.68, 0.76, 0]),
          P(K.rbox(1.2, 0.6, 0.3, 0.12, 2), col, [0, 0.7, -0.84]),
          P(K.rbox(1.2, 0.5, 0.3, 0.1, 2), col, [0, 0.66, 0.84]),
          P(K.rbox(0.34, 0.1, 2.02, 0.04, 1), '#E9EEF2', [-0.68, 1.15, 0]),
          P(K.rbox(0.34, 0.1, 2.02, 0.04, 1), '#E9EEF2', [0.68, 1.15, 0]),
          // пушка-носик
          P(K.rbox(0.86, 0.22, 0.55, 0.06, 1), '#E9EEF2', [0, 0.96, 1.02]),
          P(K.rbox(0.66, 0.05, 0.3, 0.02, 1), '#3A1F1A', [0, 1.08, 1.04]),
          // рычажок и ручка настройки
          P(K.rbox(0.14, 0.14, 0.34, 0.05, 1), '#2B1A3D', [0.45, 0.78, -1.08]),
          P(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12), '#FFF4E2', [-0.4, 0.68, -1.02], [PI / 2, 0, 0]),
        ];
        [[-0.85, 0.66], [0.85, 0.66], [-0.85, -0.66], [0.85, -0.66]].forEach(function (w) {
          parts.push(P(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), '#2B1A3D', [w[0], 0.34, w[1]], [0, 0, PI / 2]));
          parts.push(P(new THREE.CylinderGeometry(0.13, 0.13, 0.27, 8), '#FFF4E2', [w[0], 0.34, w[1]], [0, 0, PI / 2]));
        });
        return K.build(parts, { outline: 0.05, shiny: true });
      }
      function makeChute(col) {
        var dome = new THREE.SphereGeometry(1.25, 12, 5, 0, TAU, 0, PI * 0.3);
        var parts = [P(dome, function (i, x, y, z) { return (Math.floor((Math.atan2(z, x) / TAU + 1) * 12) % 2) ? '#FFFFFF' : col; }, [0, -0.35, 0])];
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
          parts.push(P(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 4), '#5C3A1E', [s[0] * 0.5, -0.05, s[1] * 0.5], [s[1] * 0.45, 0, -s[0] * 0.45]));
        });
        var m = K.build(parts, { outline: false, cast: false });
        dome.dispose(); m.material = keep(K.lit({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }));
        m.visible = false; scene.add(m); return m;
      }

      var list = [];
      function makePlayer(p, i, n) {
        var d = p.data;
        var a = PI + i * TAU / n + (n === 4 ? PI / 4 : 0);
        var x = Math.cos(a) * (HX - 2.2 * CS), z = Math.sin(a) * (HZ - 1.7 * CS);
        if (n === 2) { x = (i ? 1 : -1) * (HX - 2.2 * CS); z = 0; }
        for (var k = 0; k < NC; k++) if (wall[k] && Math.hypot(cx(k % COLS) - x, cz((k / COLS) | 0) - z) < 2.7) wall[k] = 0;
        var h = Math.atan2(-x, -z);
        var toaster = makeToaster(p.color || '#FF4F79');
        scene.add(toaster);
        var ready = new THREE.Mesh(toastG, toastMat); ready.add(new THREE.Mesh(toastOlG, olM)); ready.position.set(0, 1.18, 1.0); ready.scale.setScalar(0.72); toaster.add(ready);
        var shield = new THREE.Mesh(shieldG, shieldM); shield.visible = false; scene.add(shield);
        var J = K.jelly(p.look, { r: 0.92, facing: 0 });
        J.group.rotation.order = 'YXZ';
        scene.add(J.group);
        Object.assign(d, {
          idx: i, x: x, z: z, y: 0, vx: 0, vz: 0, h: h, hp: HP, cd: 0.6, dashCd: 1, dashT: 0, invul: 0, shield: false, dbl: 0, buf: 0,
          hop: null, dealt: 0, kb: 0, shake: 0, emo: null, emoT: 0, deadT: 0, dead: false, fire: 0, slow: false, puffT: 0,
          toaster: toaster, ready: ready, sm: shield, J: J, chute: makeChute(p.color || '#FF4F79'), cx: 0, cz: 0, cy: 0, cvx: 0, cvz: 0,
          think: Math.random() * 0.3, hold: 1.8 + Math.random() * 1.6, goal: { x: x, z: z }, dodgeT: 0, ddx: 0, ddz: 0, seen: {}, aimErr: 0, aimT: 0, strafe: i % 2 ? 1 : -1, stuck: 0, tgt: null, wantFire: 0,
        });
        p.score = 0;
        list.push(p);
        J.update(0, { x: x, y: 0.78, z: z, vx: 0, vy: 0, vz: 0, grounded: true, facing: 0, ground: null });
        J.spawn();
      }

      function emote(d, s, t) { d.emo = s; d.emoT = t || 1.4; }
      function popAt(text, x, y, z, col) { var pr = T3.project(_v2.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }

      /* ---------------- состояние ---------------- */
      var cam = { dist: 0, trauma: 0 }, over = false, celebT = 0, statusT = 0, lastStatus = '', sndT = 0, itemT = 3.5, firstBlood = false, clock = 0;
      var maxRing = Math.floor((ROWS - 5) / 2), melt = MAP === 'melt';
      var shrinkAt = melt ? 7 : 36, shrinkEvery = ((melt ? 56 : 70) - WARN - shrinkAt) / Math.max(1, maxRing - 1);
      var warned = 0, sunk = 0, warnT = 0;
      function setStatus(s, dur) { if (s !== lastStatus) { G.status(s); lastStatus = s; } statusT = dur || 0; }

      /* ---------------- стены и пол ---------------- */
      function solidTile(x, z) {   // по чему можно ехать
        if (Math.abs(x) >= HX || Math.abs(z) >= HZ) return false;
        var i = idxAt(x, z);
        return !(tileState[i] === 2 && sink[i] > 0.15);
      }
      function wallAt(x, z) { if (Math.abs(x) >= HX || Math.abs(z) >= HZ) return -1; var i = idxAt(x, z); return wall[i] > 0 ? i : -1; }
      function crumble(i, all) {
        if (wall[i] <= 0) return;
        var x = cx(i % COLS), z = cz((i / COLS) | 0);
        wall[i] = all ? 0 : wall[i] - 1; wallSq[i] = 1;
        for (var k = 0; k < (wall[i] ? 3 : 6); k++) puff(x + rnd(-0.6, 0.6), rnd(0.4, 1), z + rnd(-0.6, 0.6), rnd(0.16, 0.34), C_CRUMB, rnd(0.6, 2.2), 1.8, 0.6);
        if (wall[i]) walls.setColorAt(i, cCrack);
        else fx.burst('drops', { x: x, y: 0.7, z: z }, { color: waffle ? '#E9A94E' : '#D99A52', n: 7, power: 0.35 });
        if (sndT <= 0) { G.sfx('plop', { vol: 0.45, pitch: wall[i] ? 1.3 : 0.7 }); sndT = 0.07; }
        setWall(i); wallsDirty();
      }
      // круг против клеток печенья
      function pushOut(d, rad) {
        var c0 = colOf(d.x), r0 = rowOf(d.z), hit = false;
        for (var r = r0 - 1; r <= r0 + 1; r++) for (var c = c0 - 1; c <= c0 + 1; c++) {
          if (c < 0 || r < 0 || c >= COLS || r >= ROWS || !wall[r * COLS + c]) continue;
          var bx = cx(c), bz = cz(r), qx = clamp(d.x, bx - 0.68, bx + 0.68), qz = clamp(d.z, bz - 0.68, bz + 0.68);
          var dx = d.x - qx, dz = d.z - qz, l = Math.hypot(dx, dz);
          if (l >= rad) continue;
          if (l > 1e-4) { d.x += dx / l * (rad - l); d.z += dz / l * (rad - l); }
          else if (Math.abs(d.x - bx) > Math.abs(d.z - bz)) d.x = bx + (d.x < bx ? -1 : 1) * (0.68 + rad);
          else d.z = bz + (d.z < bz ? -1 : 1) * (0.68 + rad);
          hit = true;
        }
        return hit;
      }

      /* ---------------- урон ---------------- */
      function hurt(p, from, dx, dz) {
        var d = p.data;
        if (d.dead || d.invul > 0) return;
        if (d.shield) {
          d.shield = false; d.invul = 0.45; d.sm.visible = false;
          popAt('Соскользнуло!', d.x, 2.8, d.z, '#E0A100'); G.sfx('boing', { vol: 0.5, pitch: 1.6 });
          fx.burst('drops', { x: d.x, y: 1.4, z: d.z }, { color: '#FFE14D', n: 10, power: 0.5 });
          return;
        }
        d.hp--; d.invul = INVUL; d.shake = 0.5;
        d.vx += dx * 7; d.vz += dz * 7; d.kb = 0.16;
        d.J.hit(0.9, dx, dz);
        cam.trauma = Math.min(1, cam.trauma + 0.35);
        G.sfx('splat', { vol: 0.55, pitch: 1.15 }); G.sfx('bump', { vol: 0.5 });
        G.buzz(p, 160);
        fx.burst('stars', { x: d.x, y: 2.2, z: d.z }, { n: 6, power: 0.7 });
        for (var k = 0; k < 7; k++) puff(d.x + rnd(-0.7, 0.7), rnd(0.8, 1.6), d.z + rnd(-0.7, 0.7), rnd(0.12, 0.3), C_CRUMB, rnd(1, 3), 2.5, 0.6);
        if (from && from !== p) { from.data.dealt++; G.buzz(from, 40); }
        if (d.hp <= 0) die(p, from, dx, dz);
        else { emote(d, pickOf(HURT), 1.1); if (!firstBlood) { firstBlood = true; popAt('Первая крошка!', d.x, 3.4, d.z, '#D7263D'); } }
      }
      function die(p, from, dx, dz) {
        var d = p.data;
        d.dead = true; d.hp = 0; d.deadT = 0; d.hop = null; d.shield = false; d.sm.visible = false; d.ready.visible = false;
        d.cx = d.x; d.cz = d.z; d.cy = Math.max(0.5, d.y + 0.5);
        // улетает к ближайшему боковому краю
        d.cvx = (d.x < 0 ? -1 : 1) * rnd(1.4, 2.4); d.cvz = rnd(-0.6, 0.6);
        d.J.celebrate(); emote(d, pickOf(BYE), 2.6);
        G.sfx('wobble', { vol: 0.6, pitch: 0.8 }); G.sfx('whoosh', { vol: 0.6, pitch: 0.7 });
        popAt('Тостер всё!', d.x, 3.2, d.z, '#2B1A3D');
        for (var k = 0; k < 12; k++) puff(d.x + rnd(-0.8, 0.8), rnd(0.3, 1.4), d.z + rnd(-0.8, 0.8), rnd(0.4, 0.8), C_SMOKE, rnd(0.8, 2), 0.8, 1.4);
        fx.burst('confetti', { x: d.x, y: 1.2, z: d.z }, { n: 26, colors: ['#E9EEF2', '#2B1A3D', p.color || '#FF4F79', '#C0752C'] });
        cam.trauma = Math.min(1, cam.trauma + 0.3);
        if (from && from !== p && !from.data.dead) emote(from.data, pickOf(BOOM), 1.5);
        G.eliminate(p, { fx: false });
      }
      function dunk(p) {   // съехал в джем
        var d = p.data;
        fx.burst('drops', { x: d.x, y: -0.6, z: d.z }, { color: '#FF4F79', n: 20, power: 0.9 });
        for (var k = 0; k < 6; k++) puff(d.x + rnd(-0.8, 0.8), -0.5, d.z + rnd(-0.8, 0.8), 0.4, C_JAM, rnd(1, 3), 1.2, 0.7);
        G.sfx('splat', { vol: 0.6, pitch: 0.6 }); G.buzz(p, 200);
        popAt('Бултых!', d.x, 2, d.z, '#C9264E');
        d.invul = 0;
        d.shield = false; d.sm.visible = false;
        hurt(p, null, 0, 0);
        if (d.dead) return;
        var mx = HX - (warned + 0.7) * CS, mz = HZ - (warned + 0.7) * CS;
        var tx = clamp(d.x, -mx, mx), tz = clamp(d.z, -mz, mz), c0 = colOf(tx), r0 = rowOf(tz);
        if (wall[r0 * COLS + c0]) crumble(r0 * COLS + c0, true);
        d.hop = { x: d.x, z: d.z, tx: tx, tz: tz, t: 0 }; d.invul = 1.5; d.vx = d.vz = 0;
      }

      /* ---------------- выстрел и тосты ---------------- */
      function launch(p, a, ang) {
        var t = null;
        for (var i = 0; i < MAXT; i++) if (!toasts[i].on) { t = toasts[i]; break; }
        if (!t) return;
        var d = p.data, sx = Math.sin(ang), sz = Math.cos(ang);
        t.on = true; t.x = d.x + sx * 0.9 + sz * a; t.z = d.z + sz * 0.9 - sx * a; t.vx = sx * TSPEED; t.vz = sz * TSPEED;
        t.t = 0; t.b = 1; t.spin = Math.random() * TAU; t.owner = p; t.id = ++tid;
        if (wallAt(t.x, t.z) >= 0) { crumble(wallAt(t.x, t.z)); t.on = false; }
      }
      function lineFree(x0, z0, x1, z1) {
        var dx = x1 - x0, dz = z1 - z0, n = Math.ceil(Math.hypot(dx, dz) / 0.55);
        for (var i = 1; i < n; i++) if (wallAt(x0 + dx * i / n, z0 + dz * i / n) >= 0) return false;
        return true;
      }
      function shoot(p) {
        var d = p.data, ang = d.h;
        if (!p.bot && !p.offline) {   // пальцем на телефоне целиться трудно — чуть доводим
          var best = 0.24, ba = null;
          for (var i = 0; i < list.length; i++) {
            var q = list[i].data; if (list[i] === p || q.dead) continue;
            var dist = Math.hypot(q.x - d.x, q.z - d.z), a = Math.atan2(q.x - d.x, q.z - d.z), e = Math.abs(angDiff(a, d.h));
            if (dist < 16 && e < best && lineFree(d.x, d.z, q.x, q.z)) { best = e; ba = a; }
          }
          if (ba != null) ang = ba;
        }
        if (d.dbl > 0) { d.dbl--; launch(p, 0.34, ang + 0.07); launch(p, -0.34, ang - 0.07); }
        else launch(p, 0, ang);
        d.cd = SHOT_CD; d.fire = 0.18; d.buf = 0;
        d.vx -= Math.sin(ang) * 2.2; d.vz -= Math.cos(ang) * 2.2;
        G.sfx('throw', { vol: 0.45, pitch: 0.9 + Math.random() * 0.25 });
        if (sndT <= 0) { G.sfx('pop', { vol: 0.35, pitch: 0.8 }); sndT = 0.05; }
        for (var k = 0; k < 3; k++) puff(d.x + Math.sin(ang) * 1.4, 1.2, d.z + Math.cos(ang) * 1.4, 0.2, C_STEAM, 1, 1, 0.45);
      }
      function updateToasts(dt) {
        for (var i = 0; i < MAXT; i++) {
          var t = toasts[i]; if (!t.on) continue;
          t.t += dt; t.spin += dt * 14;
          if (t.t > TLIFE) { t.on = false; puff(t.x, 1, t.z, 0.25, C_CRUMB, 0.3, 0.6, 0.4); continue; }
          for (var s = 0; s < 3 && t.on; s++) {
            var h = dt / 3, nx = t.x + t.vx * h, nz = t.z + t.vz * h, bounce = 0;
            var wx = wallAt(nx + (t.vx > 0 ? TR : -TR), t.z);
            if (wx >= 0 || Math.abs(nx) > HX - TR) { bounce = 1; if (wx >= 0) crumble(wx); t.vx = -t.vx; nx = t.x; }
            var wz = wallAt(t.x, nz + (t.vz > 0 ? TR : -TR));
            if (wz >= 0 || Math.abs(nz) > HZ - TR) { bounce = 1; if (wz >= 0 && wz !== wx) crumble(wz); t.vz = -t.vz; nz = t.z; }
            t.x = nx; t.z = nz;
            if (bounce) {
              if (t.b <= 0) { t.on = false; fx.burst('dust', { x: t.x, y: 1, z: t.z }, { n: 4, power: 0.2 }); break; }
              t.b--; G.sfx('bump', { vol: 0.22, pitch: 1.6 });
            }
            for (var j = 0; j < list.length; j++) {
              var p = list[j], d = p.data;
              if (p === t.owner || d.dead || d.hop) continue;
              var dx = d.x - t.x, dz = d.z - t.z;
              if (dx * dx + dz * dz < (PR + TR) * (PR + TR)) {
                t.on = false;
                var l = Math.hypot(t.vx, t.vz) || 1;
                fx.burst('dust', { x: t.x, y: 1.1, z: t.z }, { n: 5, power: 0.4, color: '#E8B066' });
                hurt(p, t.owner, t.vx / l, t.vz / l);
                break;
              }
            }
          }
        }
      }
      function drawToasts() {
        for (var i = 0; i < MAXT; i++) {
          var t = toasts[i];
          if (!t.on) { iToast.setMatrixAt(i, ZM); iToastOl.setMatrixAt(i, ZM); continue; }
          var rx = Math.sin(t.spin * 0.7) * 0.25;
          setInst(iToast, i, t.x, 1.0, t.z, rx, t.spin, 0, 1.05, 1.05, 1.05);
          setInst(iToastOl, i, t.x, 1.0, t.z, rx, t.spin, 0, 1.05, 1.05, 1.05);
        }
        iToast.instanceMatrix.needsUpdate = iToastOl.instanceMatrix.needsUpdate = true;
      }

      /* ---------------- тостеры ---------------- */
      function control(p, dt) {
        var d = p.data, inp = G.frozen ? ZERO : p.inp;
        d.cd -= dt; d.dashCd -= dt; d.invul -= dt; d.fire -= dt; d.shake = Math.max(0, d.shake - dt);
        if (d.hop) {
          var H = d.hop; H.t += dt / 0.75; var k = Math.min(1, H.t);
          d.x = H.x + (H.tx - H.x) * k; d.z = H.z + (H.tz - H.z) * k; d.y = Math.sin(k * PI) * 3.2 - (1 - k) * (1 - k) * 1.2;
          if (k >= 1) { d.hop = null; d.y = 0; d.J.squash(0.8); G.sfx('splat', { vol: 0.3 }); fx.burst('dust', { x: d.x, y: 0, z: d.z }, { n: 8, power: 0.6 }); }
          return;
        }
        var ix = clamp(+inp.x || 0, -1, 1), iz = clamp(+inp.y || 0, -1, 1), m = Math.min(1, Math.hypot(ix, iz));
        if (m > 0.15) d.h += angDiff(Math.atan2(ix, iz), d.h) * Math.min(1, dt * 14);
        if (inp.aPressed && d.dashCd <= 0) {
          d.dashCd = DASH_CD; d.dashT = DASH_T;
          G.sfx('whoosh', { vol: 0.5, pitch: 1.2 });
          d.J.poke(Math.sin(d.h), Math.cos(d.h), 0.6);
        }
        if (inp.bPressed) d.buf = 0.25; else d.buf -= dt;
        if (d.buf > 0 && d.cd <= 0) shoot(p);
        d.slow = false;
        for (var i = 0; i < puds.length; i++) { var u = puds[i]; if (u.on && u.owner !== p && (u.x - d.x) * (u.x - d.x) + (u.z - d.z) * (u.z - d.z) < 4.4) d.slow = true; }
        var sp = m > 0.15 ? (m < 0.35 ? m * 0.25 : m) * SPEED * (d.slow ? 0.45 : 1) : 0;   // лёгкое касание — только повернуть ствол
        var tx = m > 0.15 ? ix / m * sp : 0, tz = m > 0.15 ? iz / m * sp : 0;
        if (d.dashT > 0) {
          d.dashT -= dt; var ds = DASH * (d.slow ? 0.5 : 1);
          d.vx = Math.sin(d.h) * ds; d.vz = Math.cos(d.h) * ds;
          if (Math.random() < dt * 40) puff(d.x - Math.sin(d.h) * 1.1, 0.35, d.z - Math.cos(d.h) * 1.1, 0.3, C_DASH, 0.5, 0.6, 0.45);
        } else if (d.kb > 0) { d.kb -= dt; d.vx *= Math.exp(-5 * dt); d.vz *= Math.exp(-5 * dt); }
        else {
          var acc = 38 * dt, dvx = tx - d.vx, dvz = tz - d.vz, dl = Math.hypot(dvx, dvz);
          if (dl > acc) { dvx *= acc / dl; dvz *= acc / dl; }
          d.vx += dvx; d.vz += dvz;
        }
        d.x = clamp(d.x + d.vx * dt, -HX + PR, HX - PR);
        d.z = clamp(d.z + d.vz * dt, -HZ + PR, HZ - PR);
        pushOut(d, PR);
      }
      function separate() {
        for (var i = 0; i < list.length; i++) {
          var a = list[i].data; if (a.dead || a.hop) continue;
          for (var j = i + 1; j < list.length; j++) {
            var b = list[j].data; if (b.dead || b.hop) continue;
            var dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), m = PR * 2;
            if (l >= m) continue;
            var nx = l > 1e-4 ? dx / l : 1, nz = l > 1e-4 ? dz / l : 0, o = (m - l) / 2;
            a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
            var rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
            if (rv < -3) { a.J.poke(-nx, -nz, 0.5); b.J.poke(nx, nz, 0.5); G.sfx('bump', { vol: 0.35, pitch: 0.9 }); }
            if (rv < 0) { a.vx += nx * rv * 0.6; a.vz += nz * rv * 0.6; b.vx -= nx * rv * 0.6; b.vz -= nz * rv * 0.6; }
          }
        }
      }
      function updatePlayer(p, dt) {
        var d = p.data, t = G.time || 0, J = d.J; if (!J) return;
        if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
        var tm = d.toaster;
        if (d.dead) {
          d.deadT += dt;
          // обломки тостера заваливаются и тонут
          var k = Math.min(1, d.deadT * 4);
          tm.rotation.z = k * 0.55 * d.strafe; tm.position.y = -Math.max(0, d.deadT - 1.6) * 0.9;
          tm.visible = d.deadT < 2.6;
          if (tm.visible && Math.random() < dt * 9) puff(d.x + rnd(-0.4, 0.4), 1, d.z + rnd(-0.4, 0.4), 0.4, C_SMOKE, 1.8, 0.3, 1.1);
          // салфетка-парашют
          var up = d.deadT < 0.55;
          d.cy += (up ? 11 * (1 - d.deadT / 0.55) : (d.deadT < 3.6 ? -0.65 : -3.2)) * dt;
          if (!up) { d.cx += d.cvx * dt; d.cz += d.cvz * dt; }
          var sw = up ? 0 : Math.sin(d.deadT * 3.2) * 0.45;
          var vis = d.cy > -2.4 && d.deadT < 6;
          J.group.visible = vis; d.chute.visible = vis && !up; J.group.rotation.x = -0.3;
          if (vis) {
            J.update(dt, { x: d.cx + sw, y: d.cy, z: d.cz, vx: sw * 3, vy: 0, vz: 0, grounded: true, facing: 0, ground: null });
            var o = clamp((d.deadT - 0.55) * 4, 0, 1);
            d.chute.position.set(d.cx + sw, d.cy + J.height + 1.25, d.cz);
            d.chute.rotation.z = -sw * 0.35; d.chute.scale.set(o, o, o);
          }
          return;
        }
        var sh = d.shake > 0 ? Math.sin(d.shake * 60) * d.shake * 0.35 : 0, fire = Math.max(0, d.fire) / 0.18;
        var sp = Math.hypot(d.vx, d.vz), bob = sp > 1 ? Math.abs(Math.sin(t * 17 + d.idx)) * 0.06 : 0;
        tm.position.set(d.x + sh, d.y + bob, d.z); tm.rotation.set(0, d.h, sh * 0.3);
        tm.scale.set(1 + fire * 0.12, 1 - fire * 0.12, 1 - fire * 0.1);
        d.ready.visible = d.cd <= 0;
        d.sm.visible = d.shield; if (d.shield) { d.sm.position.set(d.x, d.y + 1.1, d.z); var ps = 1 + Math.sin(t * 5) * 0.03; d.sm.scale.set(ps, ps, ps); }
        J.update(dt, { x: d.x + sh, y: d.y + bob + 0.78, z: d.z, vx: d.vx * 0.5, vy: 0, vz: d.vz * 0.5, grounded: !d.hop, facing: Math.sin(d.h) * 0.5, ground: null });
        // откинулась на спинку — лицо видно сверху
        J.group.rotation.x = -0.42;
        d.puffT -= dt;
        if (d.puffT <= 0 && d.hp < HP) {
          d.puffT = d.hp === 1 ? 0.14 : 0.4;
          puff(d.x - Math.sin(d.h) * 0.7, 1.2, d.z - Math.cos(d.h) * 0.7, d.hp === 1 ? 0.34 : 0.22, C_SMOKE, 1.7, 0.3, 0.9);
        }
      }

      /* ---------------- бонусы ---------------- */
      function freeCell() {
        for (var k = 0; k < 30; k++) {
          var c = warned + 1 + ((Math.random() * (COLS - 2 * warned - 2)) | 0), r = warned + 1 + ((Math.random() * (ROWS - 2 * warned - 2)) | 0);
          var x = cx(c), z = cz(r), ok = !wall[r * COLS + c];
          for (var i = 0; ok && i < list.length; i++) if (!list[i].data.dead && Math.hypot(list[i].data.x - x, list[i].data.z - z) < 3.2) ok = false;
          for (i = 0; ok && i < items.length; i++) if (items[i].on && Math.hypot(items[i].x - x, items[i].z - z) < 3.5) ok = false;
          if (ok) return { x: x, z: z };
        }
        return null;
      }
      function spawnItem() {
        var on = 0, i;
        for (i = 0; i < items.length; i++) if (items[i].on) on++;
        if (on >= (Z > 1.3 ? 4 : 3)) return;
        var kind = pickOf(KINDS), it = null;
        for (i = 0; i < items.length; i++) if (!items[i].on && (items[i].kind === kind || !it)) { it = items[i]; if (it.kind === kind) break; }
        var c = it && freeCell(); if (!c) return;
        it.on = true; it.x = c.x; it.z = c.z; it.t = 0; it.g.visible = true; it.g.position.set(c.x, 0, c.z);
        G.sfx('ding', { vol: 0.25, pitch: 1.3 });
      }
      function removeItem(it) { it.on = false; it.g.visible = false; }
      function takeItem(p, it) {
        var d = p.data;
        removeItem(it);
        popAt(KNAME[it.kind] + '!', d.x, 3.1, d.z, '#2B1A3D');
        G.sfx('grab', { vol: 0.5, pitch: 1.2 }); G.buzz(p, 60); d.J.celebrate();
        fx.burst('stars', { x: d.x, y: 2, z: d.z }, { n: 5, power: 0.4 });
        if (it.kind === 'double') { d.dbl = 5; d.cd = 0; }
        else if (it.kind === 'shield') d.shield = true;
        else {   // банка летит под ближайшего соперника
          var best = null, bd = 1e9;
          for (var i = 0; i < list.length; i++) { var q = list[i].data; if (list[i] === p || q.dead) continue; var dd = Math.hypot(q.x - d.x, q.z - d.z); if (dd < bd) { bd = dd; best = list[i]; } }
          if (!best) return;
          var u = null;
          for (i = 0; i < puds.length; i++) if (!puds[i].on) { u = puds[i]; break; }
          if (!u) u = puds[0];
          u.on = true; u.t = 7; u.owner = p; u.x = best.data.x + best.data.vx * 0.25; u.z = best.data.z + best.data.vz * 0.25;
          u.m.visible = true; u.m.position.set(u.x, 0, u.z);
          fx.burst('drops', { x: u.x, y: 0.5, z: u.z }, { color: '#C9264E', n: 18, power: 0.7 });
          G.sfx('splat', { vol: 0.45, pitch: 0.8 }); emote(best.data, 'Липко!', 1.4);
        }
      }
      function updateItems(dt, live) {
        var i, j, t = G.time || 0;
        if (live) { itemT -= dt; if (itemT <= 0) { itemT = 4.5 - list.length * 0.15; spawnItem(); } }
        for (i = 0; i < items.length; i++) {
          var it = items[i]; if (!it.on) continue;
          it.t += dt;
          var k = Math.min(1, it.t * 3);
          it.obj.rotation.y += dt * 2; it.obj.position.y = Math.sin(t * 4 + i) * 0.12 + 0.1; it.g.scale.setScalar(k);
          if (!solidTile(it.x, it.z) || wallAt(it.x, it.z) >= 0) { removeItem(it); continue; }
          if (live) for (j = 0; j < list.length; j++) { var d = list[j].data; if (!d.dead && !d.hop && Math.hypot(d.x - it.x, d.z - it.z) < PR + 0.7) { takeItem(list[j], it); break; } }
        }
        for (i = 0; i < puds.length; i++) {
          var u = puds[i]; if (!u.on) continue;
          u.t -= dt;
          var s = Math.min(1, u.t / 0.6, (7 - u.t) * 5 + 0.3) * 1.9;
          if (u.t <= 0 || !solidTile(u.x, u.z)) { u.on = false; u.m.visible = false; } else u.m.scale.set(s, 1, s);
        }
      }

      /* ---------------- стол уходит в джем ---------------- */
      function updateTable(dt, live) {
        var i, moved = false;
        if (live && warned === sunk && warned < maxRing && G.time >= shrinkAt + warned * shrinkEvery) {
          for (i = 0; i < NC; i++) if (ringOf[i] === warned) { tileState[i] = 1; tiles.setColorAt(i, (i % 2) ? tcWarn : tc1); }
          warned++; warnT = WARN;
          setStatus(warned === 1 ? (melt ? 'Стол тает! Уезжай с красных клеток!' : 'Края стола тонут в джеме!') : 'Стол ещё меньше!', 2.6);
          G.sfx('whistle', { vol: 0.45 });
        }
        if (live && warned > sunk) {
          warnT -= dt;
          if (warnT <= 0) {
            for (i = 0; i < NC; i++) if (ringOf[i] === sunk) { tileState[i] = 2; sink[i] = 0.001 + Math.random() * 0.12; if (wall[i]) crumble(i, true); }
            sunk++; G.sfx('splat', { vol: 0.6, pitch: 0.55 }); cam.trauma = Math.min(1, cam.trauma + 0.3);
          }
        }
        for (i = 0; i < NC; i++) {
          if (tileState[i] === 1) { setTile(i); moved = true; }
          else if (tileState[i] === 2 && sink[i] < 1) {
            var was = sink[i]; sink[i] = Math.min(1, sink[i] + dt * 1.1); setTile(i); moved = true;
            if (was < 0.5 && sink[i] >= 0.5 && Math.random() < 0.18) puff(cx(i % COLS), -0.6, cz((i / COLS) | 0), 0.6, C_JAM, 1.6, 0.5, 0.7);
          }
          if (wallSq[i] > 0) { wallSq[i] = Math.max(0, wallSq[i] - dt * 4); setWall(i); wallsDirty(); }
        }
        if (moved) tilesDirty();
        if (live) for (i = 0; i < list.length; i++) { var d = list[i].data; if (!d.dead && !d.hop && !solidTile(d.x, d.z)) dunk(list[i]); }
      }

      /* ---------------- боты ---------------- */
      var pd = new Float32Array(NC), pq = new Int16Array(NC * 6), inQ = new Uint8Array(NC);
      var NB = [1, 0, -1, 0, 0, 1, 0, -1];
      function cost(i) { return tileState[i] === 2 ? 1e4 : (tileState[i] === 1 ? 14 : 1) + wall[i] * 2.5; }
      // следующая клетка по дороге к цели (сквозь печенье можно — его прострелим)
      function nextCell(fromI, toI) {
        var i, head = 0, tail = 0, N = pq.length;
        pd.fill(1e9); inQ.fill(0); pd[toI] = 0; pq[tail++] = toI;
        while (head !== tail) {
          var u = pq[head]; head = (head + 1) % N; inQ[u] = 0;
          var c = u % COLS, r = (u / COLS) | 0, step = pd[u] + cost(u);
          for (var k = 0; k < 8; k += 2) {
            var nc = c + NB[k], nr = r + NB[k + 1];
            if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
            var v = nr * COLS + nc;
            if (step < pd[v]) { pd[v] = step; if (!inQ[v]) { inQ[v] = 1; pq[tail] = v; tail = (tail + 1) % N; } }
          }
        }
        var bc = fromI % COLS, br = (fromI / COLS) | 0, best = fromI, bd = pd[fromI];
        for (i = 0; i < 8; i += 2) {
          var x = bc + NB[i], y = br + NB[i + 1];
          if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
          var w = y * COLS + x;
          if (pd[w] + cost(w) * 0.01 < bd) { bd = pd[w] + cost(w) * 0.01; best = w; }
        }
        return best;
      }
      // клетка рядом, куда соперник не достаёт
      function findCover(d, e) {
        var c0 = colOf(d.x), r0 = rowOf(d.z), best = null, bs = 1e9;
        for (var r = r0 - 2; r <= r0 + 2; r++) for (var c = c0 - 2; c <= c0 + 2; c++) {
          if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
          var i = r * COLS + c; if (wall[i] || tileState[i]) continue;
          var x = cx(c), z = cz(r), s = Math.hypot(x - d.x, z - d.z);
          if (s < bs && !lineFree(e.x, e.z, x, z) && lineFree(d.x, d.z, x, z)) { bs = s; best = i; }
        }
        return best;
      }
      function think(p) {
        var d = p.data, i, best = null, bs = 1e9;
        for (i = 0; i < list.length; i++) {
          var q = list[i].data; if (list[i] === p || q.dead) continue;
          var s = Math.hypot(q.x - d.x, q.z - d.z) + q.hp * 1.6 - (d.tgt === list[i] ? 2.5 : 0) - (lineFree(d.x, d.z, q.x, q.z) ? 3 : 0);
          if (s < bs) { bs = s; best = list[i]; }
        }
        d.tgt = best;
        var me = idxAt(d.x, d.z);
        d.mode = 'fight';
        // сначала спастись с тонущих клеток
        if (ringOf[me] < warned) {
          var mx = HX - (warned + 0.8) * CS, mz = HZ - (warned + 0.8) * CS;
          var ni = nextCell(me, idxAt(clamp(d.x, -mx, mx), clamp(d.z, -mz, mz)));
          d.goal.x = cx(ni % COLS); d.goal.z = cz((ni / COLS) | 0); d.mode = 'flee'; return;
        }
        if (!best) { d.goal.x = d.x; d.goal.z = d.z; return; }
        var e = best.data, dist = Math.hypot(e.x - d.x, e.z - d.z), see = lineFree(d.x, d.z, e.x, e.z), dest = null;
        // бонус по дороге
        if (LV > 0.3) for (i = 0; i < items.length; i++) {
          var it = items[i]; if (!it.on || ringOf[idxAt(it.x, it.z)] < warned) continue;
          var id = Math.hypot(it.x - d.x, it.z - d.z);
          if (id < 4 + 5 * LV && id < dist * 0.9) { dest = idxAt(it.x, it.z); d.mode = 'item'; break; }
        }
        if (dest == null && see && (d.cd > 0.35 || d.hold > 0.5) && LV > 0.3 && (d.hp < 3 || Math.random() < 0.5) && dist < 12) { dest = findCover(d, e); if (dest != null) d.mode = 'cover'; }
        if (dest == null && see && dist < 9.5) {   // кружим вокруг соперника
          if (Math.random() < 0.2) d.strafe = -d.strafe;
          var nx = (e.x - d.x) / (dist || 1), nz = (e.z - d.z) / (dist || 1), rad = dist < 5 ? -1 : (dist > 7.5 ? 0.7 : 0);
          var gx = d.x + (-nz * d.strafe + nx * rad) * 2.2, gz = d.z + (nx * d.strafe + nz * rad) * 2.2;
          if (wallAt(gx, gz) >= 0 || !solidTile(gx, gz) || ringOf[idxAt(gx, gz)] < warned) { d.strafe = -d.strafe; gx = d.x; gz = d.z; }
          d.goal.x = gx; d.goal.z = gz; return;
        }
        if (dest == null) dest = idxAt(e.x, e.z);
        var n = nextCell(me, dest);
        d.goal.x = cx(n % COLS); d.goal.z = cz((n / COLS) | 0);
      }
      function botBrain(p, dt) {
        var d = p.data, inp = p.inp;
        inp.a = false; inp.b = false;
        if (d.dead || d.hop || !d.J) { inp.x = inp.y = 0; return; }
        d.think -= dt; d.dodgeT -= dt; d.aimT -= dt; d.wantFire -= dt; d.hold -= dt;
        if (d.think <= 0) { d.think = 0.16 + (1 - LV) * 0.3 + Math.random() * 0.1; think(p); }
        // уклонение: каждый тост замечаем один раз и не всегда
        var i;
        if (d.dodgeT <= 0 && d.mode !== 'flee') for (i = 0; i < MAXT; i++) {
          var t = toasts[i]; if (!t.on || t.owner === p) continue;
          var rx = t.x - d.x, rz = t.z - d.z, v2 = t.vx * t.vx + t.vz * t.vz, tca = -(rx * t.vx + rz * t.vz) / v2;
          if (tca < 0.08 || tca > 0.55) continue;
          var mx = rx + t.vx * tca, mz = rz + t.vz * tca;
          if (mx * mx + mz * mz > 2.6 || d.seen[t.id]) continue;
          d.seen[t.id] = 1;
          if (Math.random() > 0.2 + 0.75 * LV * LV) continue;
          var l = Math.sqrt(v2), px = -t.vz / l, pz = t.vx / l, side = (mx * px + mz * pz) > 0 ? -1 : 1;
          if (wallAt(d.x + px * side * 1.6, d.z + pz * side * 1.6) >= 0 || !solidTile(d.x + px * side * 2, d.z + pz * side * 2)) side = -side;
          d.ddx = px * side; d.ddz = pz * side; d.dodgeT = 0.3;
          if (LV > 0.75 && d.dashCd <= 0 && tca < 0.3 && solidTile(d.x + d.ddx * 4, d.z + d.ddz * 4)) { d.h = Math.atan2(d.ddx, d.ddz); inp.a = true; }
          break;
        }
        var gx = d.goal.x - d.x, gz = d.goal.z - d.z, gl = Math.hypot(gx, gz), mag = gl > 0.35 ? 0.62 + 0.38 * LV : 0;
        if (mag) { gx /= gl; gz /= gl; }
        // прицел
        var e = d.tgt && !d.tgt.data.dead ? d.tgt.data : null, aim = null;
        if (e && d.cd <= 0.12 && d.hold <= 0 && d.mode !== 'flee') {
          var dist = Math.hypot(e.x - d.x, e.z - d.z);
          if (dist < 14 && lineFree(d.x, d.z, e.x, e.z)) {
            if (d.aimT <= 0) { d.aimT = 0.7; d.aimErr = rnd(-1, 1) * (0.05 + (1 - LV) * 0.45); d.wantFire = -((1 - LV) * 0.5) - 0.08; }
            var lead = dist / TSPEED * LV;
            aim = Math.atan2(e.x + e.vx * lead - d.x, e.z + e.vz * lead - d.z) + d.aimErr;
          }
        }
        if (aim == null && d.cd <= 0 && mag) {   // печенье на пути — прострелить
          var wi = wallAt(d.x + gx * 1.7, d.z + gz * 1.7);
          if (wi >= 0) aim = Math.atan2(cx(wi % COLS) - d.x, cz((wi / COLS) | 0) - d.z);
        }
        if (d.dodgeT > 0) { inp.x = d.ddx; inp.y = d.ddz; }
        else if (aim != null) {
          if (Math.abs(angDiff(aim, d.h)) < 0.12) { if (d.cd <= 0 && d.wantFire < -0.05) { inp.b = true; d.aimT = 0; d.hold = 0.9 + Math.random() * 1.4 + (1 - LV) * 1.2 + (list.length < 5 ? 0.7 : 0); } }
          inp.x = Math.sin(aim) * 0.25; inp.y = Math.cos(aim) * 0.25;
        } else { inp.x = gx * mag; inp.y = gz * mag; }
        // застрял
        if (mag && d.dodgeT <= 0 && aim == null && Math.hypot(d.vx, d.vz) < 0.8) d.stuck += dt; else d.stuck = 0;
        if (d.stuck > 0.6) { d.stuck = 0; d.strafe = -d.strafe; d.ddx = -gz * d.strafe - gx * 0.4; d.ddz = gx * d.strafe - gz * 0.4; d.dodgeT = 0.35; }
      }

      /* ---------------- камера ---------------- */
      var PITCH = 1.05;
      function camUpdate(dt, snap) {
        var tf = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9;
        var ex = HX - sunk * CS * 0.7, ez = HZ - sunk * CS * 0.7;
        var want = Math.max((ex + 1.0) / (tf * asp), (ez * Math.sin(PITCH) + 3.3) / (tf * Math.min(1, asp / (16 / 9))));
        cam.dist += (want - cam.dist) * (snap ? 1 : 1 - Math.exp(-0.8 * dt));
        camera.position.set(0, Math.sin(PITCH) * cam.dist, 0.5 + Math.cos(PITCH) * cam.dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.55, t = performance.now() / 1000;
          camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * s * 0.5;
          camera.position.z += (Math.sin(t * 59 + 1) + Math.sin(t * 37)) * s * 0.5;
          cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        }
        camera.lookAt(0, 0, 0.5);
      }

      function stepAll(dt, live) {
        var i;
        clock += dt; sndT -= dt;
        if (live) {
          for (i = 0; i < list.length; i++) if (!list[i].data.dead) control(list[i], dt);
          separate();
          for (i = 0; i < list.length; i++) if (!list[i].data.dead && !list[i].data.hop) pushOut(list[i].data, PR);
          updateToasts(dt);
        }
        updateTable(dt, live);
        updateItems(dt, live);
        for (i = 0; i < list.length; i++) updatePlayer(list[i], dt);
        drawToasts();
        updatePuffs(dt);
        fx.update(dt);
        sea.position.y = -1.25 + Math.sin(clock * 1.3) * 0.05;
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
      }

      return {
        start: function () {
          var n = G.players.length;
          G.players.forEach(function (p, i) { makePlayer(p, i, n); });
          for (var i = 0; i < NC; i++) setWall(i);
          wallsDirty(); tilesDirty();
          camUpdate(0, true);
          stepAll(0, false);
        },

        update: function (dt) {
          stepAll(dt, true);
          camUpdate(dt, false);
        },

        idle: function (dt) {
          if (G.time > 0.5 && !over) { over = true; celebT = 0.2; setStatus(''); for (var k = 0; k < MAXT; k++) toasts[k].on = false; }
          stepAll(dt, false);
          camUpdate(dt, false);
          celebT -= dt;
          for (var i = 0; i < list.length; i++) {
            var p = list[i], d = p.data; if (d.dead || !d.J) continue;
            if (!over) d.J.lookAt(camera.position);
            else if (celebT <= 0 && (p.place === 1 || !p.place)) {
              d.J.celebrate();
              fx.burst('confetti', { x: d.x, y: 2.5, z: d.z }, { n: 30, colors: [p.color || '#FF4F79', '#FFFFFF', '#FFD23F'] });
              G.sfx('pop', { vol: 0.3, pitch: 1.4 });
              if (!d.emo) emote(d, 'Бутерброд мой!', 1.6);
            }
          }
          if (celebT <= 0) celebT = 1.2;
        },

        bot: botBrain,

        timeUp: function () {
          var sorted = list.slice().sort(function (a, b) {
            var x = a.data, y = b.data;
            if (a.out !== b.out) return a.out ? 1 : -1;
            if (a.out) return b.outAt - a.outAt;
            return (y.hp - x.hp) || (y.dealt - x.dealt);
          });
          var groups = [];
          sorted.forEach(function (p) {
            var g = groups[groups.length - 1], q = g && g[0];
            if (q && !p.out && !q.out && q.data.hp === p.data.hp && q.data.dealt === p.data.dealt) g.push(p); else groups.push([p]);
          });
          G.finish(groups);
        },

        draw: function (ctx) {
          var D = G.draw, i, p, d, pr, t = G.time || 0, labels = [];
          for (i = 0; i < list.length; i++) {
            p = list[i]; d = p.data; if (!d.J || !d.J.group.visible) continue;
            d.J.top(_v); _v.y += d.dead ? 0.9 : 0.15;
            pr = T3.project(_v); if (pr.visible === false) continue;
            labels.push({ x: pr.x, y: pr.y - 4, w: Math.max(66, p.name.length * 12 + 10), h: d.dead ? 24 : 40, p: p });
          }
          K.declutter(labels, { gap: 2 });
          for (i = 0; i < labels.length; i++) {
            var L = labels[i]; p = L.p; d = p.data;
            var x = L.x + L.dx, y = L.y + L.dy;
            if (!d.dead) {
              for (var h = 0; h < HP; h++) {   // сердечки-тостики
                var hx = x - 24 + h * 24, on = h < d.hp;
                ctx.fillStyle = on ? '#FFB627' : 'rgba(43,26,61,0.45)'; D.rr(ctx, hx - 8, y - 14, 17, 15, 5); ctx.fill();
                ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
                if (on) { ctx.fillStyle = '#FFE9A8'; D.rr(ctx, hx - 4, y - 10, 9, 8, 3); ctx.fill(); }
              }
              y -= 27;
              if (d.dbl > 0) D.text(ctx, '×2', x + 46, y + 27, { size: 20, color: '#FFD23F', outline: 5 });
            } else y -= 6;
            D.text(ctx, p.name, x, y, { size: 21, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: darker(p.color, 0.45) });
            if (d.emo) {
              ctx.font = '21px Pangolin, cursive';
              var tw = ctx.measureText(d.emo).width + 22, ey = y - 32, ex = clamp(x, tw / 2 + 6, 1594 - tw / 2);
              ctx.fillStyle = '#FFFFFF'; D.rr(ctx, ex - tw / 2, ey - 16, tw, 31, 14); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
              D.text(ctx, d.emo, ex, ey, { size: 21, font: 'hand' });
            }
          }
          for (i = 0; i < items.length; i++) {
            var it = items[i]; if (!it.on) continue;
            pr = T3.project(_v.set(it.x, 2.0, it.z)); if (pr.visible === false) continue;
            D.text(ctx, KNAME[it.kind], pr.x, pr.y + Math.sin(t * 4 + i) * 3, { size: 18, font: 'hand', color: '#FFFFFF', outline: 5 });
          }
        },

        destroy: function () {
          try { fx.dispose(); } catch (e) { /* уже освобождено */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          K.dispose(scene);
          own.forEach(function (x) { try { if (x && x.dispose) x.dispose(); } catch (e) { /* */ } });
          for (var i = 0; i < G.players.length; i++) { var d = G.players[i].data; if (d) { d.J = null; d.toaster = null; d.chute = null; d.sm = null; d.ready = null; d.tgt = null; } }
          list.length = 0; toasts.length = 0; items.length = 0; puds.length = 0;
        },
      };
    },
  });
})();
