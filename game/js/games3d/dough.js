/* ЖЕЛЕЙКИ — 3D-мини-игра «Ком из теста» (id 'dough').
   Желейка катит ком теста, стоя на нём сверху (перебирает ножками). Ком вбирает всё мелкое на столе и растёт:
   сначала посыпку, горошинки и орехи, потом ягоды и печенье, потом чашки. Прилипшее видно на шаре.
   Закатил ком в печь — испеклась булка, очки по размеру (крупная — с премией), и начинай новый. Неиспечённое не считается.
   Большой ком медленнее, зато при ударе выбивает из меньшего куски (их можно подобрать).
   «Рывок» — разгон за щепотку теста. «Бросок» — пустить ком, как шар в боулинге: сбивает соперников и возвращается;
   пока желейка без кома, она беззащитна. Последние 15 секунд печь платит вдвое.
   Карты (G.map): 'flour' Мучной стол; 'tilt' Наклонная доска с горками; 'honey' Лужи мёда.
   Всё мелкое — InstancedMesh с общим бюджетом. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = {
    flour: { name: 'Мучной стол', flour: true },
    tilt: { name: 'Наклонная доска', tilt: true },
    honey: { name: 'Лужи мёда', honey: true },
  };
  var MAP_LIST = ['flour', 'tilt', 'honey'];
  var TIME = 80, HOT = 15;
  var R0 = 0.95, MMAX = 80, STUCK = 22, MIN_BAKE = 4;
  /* мелочь на столе: need — каким должен быть ком, чтобы забрать; m — сколько теста даёт; n — сколько лежит (×площадь) */
  var KINDS = [
    { id: 'sprinkle', need: 0, m: 0.35, r: 0.28, n: 130, y: 0.11 },
    { id: 'pea', need: 0, m: 0.7, r: 0.3, n: 42, y: 0.28 },
    { id: 'nut', need: 1.1, m: 1.1, r: 0.36, n: 24, y: 0.27 },
    { id: 'berry', need: 1.45, m: 2.2, r: 0.52, n: 18, y: 0.45 },
    { id: 'cookie', need: 1.7, m: 3.2, r: 0.68, n: 12, y: 0.17 },
    { id: 'cup', need: 2.2, m: 6.5, r: 0.9, n: 7, y: 0.62 },
    { id: 'crumb', need: 0, m: 1, r: 0.36, n: 0, y: 0.26 },
  ];
  var CRUMB = 6;
  var SPR = ['#FF4F79', '#2EC4B6', '#FFD23F', '#4D6BFE', '#FF8A3D', '#9B5DE5'];
  var LINES = {
    hit: ['Мой ком!', 'Эй!', 'Ой-ой!', 'Крошки!'],
    bake: ['Пышная!', 'Из печи!', 'Моя булка!', 'Румяная!'],
    big: ['Вот это каравай!', 'Ого-го!', 'Королевская!'],
  };
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function radius(m) { return R0 + 0.22 * Math.sqrt(m); }
  function worth(m, hot) { return Math.round(m * (1 + m / 80)) * (hot ? 2 : 1); }
  function darker(hex, k) {
    var n = parseInt(String(hex || '#888888').slice(1), 16) || 0, r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + ((r * (1 - k) + 43 * k) | 0) + ',' + ((g * (1 - k) + 26 * k) | 0) + ',' + ((b * (1 - k) + 61 * k) | 0) + ')';
  }

  ZH.registerGame({
    id: 'dough', dim: '3d',
    name: 'Ком из теста',
    goal: 'Накатай ком побольше и закати в печь: чем крупнее булка, тем больше очков! Неиспечённое не считается.',
    controls: 'Джойстик — катить · «Рывок» — разгон за щепотку теста · «Бросок» — пустить ком в соперника (он вернётся)',
    pad: { layout: 'move', a: 'Рывок', b: 'Бросок' },
    time: TIME, elimination: false, showScores: false,
    maps: MAP_LIST.map(function (id) { return { id: id, name: MAPS[id].name }; }),

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.6 : G.level;
      var MAP = MAPS[G.map] || MAPS.flour;
      var Z = G.roomy || 1;
      var small = G.players.length <= 2;
      var HX = small ? 13.2 : 15.2 * Z, HZ = small ? 8 : 8.9 * Z;
      var AREA = (HX * HZ) / (15.2 * 8.9);
      var own = [];
      function keep(x) { own.push(x); return x; }

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 4, mapSize: 1024, fog: false, fov: 36 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);
      var under = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), K.mat('#E3C9A2', { rough: 0.95 }));
      under.rotation.x = -PI / 2; under.position.y = -1.6; under.receiveShadow = true; scene.add(under);
      var room = K.kitchenRoom({ w: HX * 2 + 20, d: HZ * 2 + 13, h: 16 });
      room.position.y = -1.55; scene.add(room);
      room.traverse(function (o) { o.castShadow = false; });
      var root = new THREE.Group(); scene.add(root);   // всё, что лежит на доске (на «Наклонной» качается целиком)

      /* ---------------- горки и лужи ---------------- */
      var hills = [], pools = [];
      if (MAP.tilt) hills = [[0, 0, 4.4, 1.15], [-HX * 0.55, HZ * 0.45, 3.3, 0.8], [HX * 0.55, -HZ * 0.45, 3.3, 0.8]];
      function ground(x, z) {
        var h = 0;
        for (var i = 0; i < hills.length; i++) { var q = hills[i], dx = x - q[0], dz = z - q[1], k = 1 - (dx * dx + dz * dz) / (q[2] * q[2]); if (k > 0) h += q[3] * k * k; }
        return h;
      }
      var poolSpots = MAP.honey ? [[0, 0, 3.1], [-0.55, -0.42, 2.1], [0.55, 0.42, 2.1], [0.5, -0.5, 1.7], [-0.5, 0.5, 1.7]]
        : (MAP.flour ? [[-0.42, -0.3, 3], [0.42, 0.3, 3], [0.1, -0.62, 2], [-0.12, 0.62, 2]] : []);
      poolSpots.forEach(function (s) { pools.push({ x: s[0] * HX, z: s[1] * HZ, r: s[2] }); });
      function inPool(x, z) { for (var i = 0; i < pools.length; i++) { var q = pools[i]; if ((x - q.x) * (x - q.x) + (z - q.z) * (z - q.z) < q.r * q.r * 0.82) return true; } return false; }

      /* ---------------- доска ---------------- */
      (function () {
        var c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * HZ / HX);
        var x = c.getContext('2d'), W = c.width, H = c.height, k = W / (HX * 2), i, j;
        var base = MAP.tilt ? '#E5AE6E' : (MAP.honey ? '#F3D9A4' : '#EBCB98');
        x.fillStyle = base; x.fillRect(0, 0, W, H);
        var bw = H / 7;
        for (i = 0; i < 7; i++) {   // доски
          x.fillStyle = i % 2 ? 'rgba(138,90,51,0.10)' : 'rgba(255,248,231,0.14)'; x.fillRect(0, i * bw, W, bw);
          x.fillStyle = 'rgba(138,90,51,0.35)'; x.fillRect(0, i * bw, W, 2.5);
          x.strokeStyle = 'rgba(138,90,51,0.18)'; x.lineWidth = 2;
          for (j = 0; j < 9; j++) { var gx = Math.random() * W, gy = i * bw + Math.random() * bw; x.beginPath(); x.moveTo(gx, gy); x.bezierCurveTo(gx + 40, gy - 6, gx + 80, gy + 7, gx + 130, gy + Math.random() * 6 - 3); x.stroke(); }
        }
        function blob(cx, cy, r, col) {
          x.fillStyle = col; x.beginPath();
          for (var a = 0; a <= 24; a++) { var an = a / 24 * TAU, rr = r * (1 + Math.sin(an * 3 + cx) * 0.08 + Math.sin(an * 5 + cy) * 0.06); x[a ? 'lineTo' : 'moveTo'](cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); }
          x.closePath(); x.fill();
        }
        // мука повсюду
        for (i = 0; i < (MAP.flour ? 1800 : 500); i++) {
          x.fillStyle = 'rgba(255,255,255,' + (0.25 + Math.random() * 0.5) + ')';
          x.beginPath(); x.arc(Math.random() * W, Math.random() * H, 0.6 + Math.random() * 2.2, 0, TAU); x.fill();
        }
        pools.forEach(function (q) {
          var px = (q.x + HX) * k, py = (q.z + HZ) * k, pr = q.r * k;
          if (MAP.honey) {
            blob(px, py, pr * 1.05, '#B86A0C'); blob(px, py, pr * 0.95, '#F2A51A'); blob(px - pr * 0.12, py - pr * 0.1, pr * 0.6, '#FFC23C');
            x.strokeStyle = '#FFF0B0'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.arc(px, py, pr * 0.6, PI * 1.05, PI * 1.45); x.stroke();
          } else {
            blob(px, py, pr * 1.05, 'rgba(255,255,255,0.45)'); blob(px, py, pr * 0.88, 'rgba(255,255,255,0.8)');
            x.strokeStyle = 'rgba(190,160,120,0.45)'; x.lineWidth = 4; x.beginPath(); x.arc(px, py, pr * 0.5, 0.4, 2.6); x.stroke(); x.beginPath(); x.arc(px, py, pr * 0.3, 3.4, 5.6); x.stroke();
          }
        });
        hills.forEach(function (q) {   // горки: кольца, чтобы было видно склон
          var px = (q[0] + HX) * k, py = (q[1] + HZ) * k, RC = ['#D99A55', '#E8B06A', '#F4C987', '#FFDFA6', '#FFEFC8'];
          for (var n = 0; n < 5; n++) { x.fillStyle = RC[n]; x.beginPath(); x.arc(px, py, q[2] * 0.93 * k * (1 - n * 0.19), 0, TAU); x.fill(); }
          x.strokeStyle = '#8A5A33'; x.lineWidth = 4; x.beginPath(); x.arc(px, py, q[2] * 0.93 * k, 0, TAU); x.stroke();
        });
        // след скалки и круг посередине
        x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 8; x.setLineDash([24, 20]); x.beginPath(); x.arc(W / 2, H / 2, 3.4 * k, 0, TAU); x.stroke(); x.setLineDash([]);
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        var g = new THREE.PlaneGeometry(HX * 2, HZ * 2, hills.length ? 48 : 1, hills.length ? 30 : 1); g.rotateX(-PI / 2);
        var gp = g.attributes.position;
        for (i = 0; i < gp.count; i++) gp.setY(i, ground(gp.getX(i), gp.getZ(i)));
        g.computeVertexNormals();
        var m = new THREE.Mesh(g, K.lit({ map: t, roughness: 0.75, metalness: 0 }));
        m.receiveShadow = true; m.renderOrder = 10; root.add(m);

        var parts = [], rim = MAP.tilt ? '#8A5A33' : '#C98B55';
        parts.push(P(K.rbox(HX * 2 + 1.4, 1.4, HZ * 2 + 1.4, 0.3, 2), '#8A5A33', [0, -0.74, 0]));
        parts.push(P(K.rbox(HX * 2 + 1.5, 0.75, 0.7, 0.3, 3), rim, [0, 0.2, -HZ - 0.35]));
        parts.push(P(K.rbox(HX * 2 + 1.5, 0.55, 0.7, 0.26, 3), rim, [0, 0.1, HZ + 0.35]));
        parts.push(P(K.rbox(0.7, 0.65, HZ * 2 + 0.2, 0.3, 3), rim, [-HX - 0.35, 0.16, 0]));
        parts.push(P(K.rbox(0.7, 0.65, HZ * 2 + 0.2, 0.3, 3), rim, [HX + 0.35, 0.16, 0]));
        root.add(K.build(parts, { outline: 0.05, cast: false }));
      })();

      /* ---------------- печи ---------------- */
      var ovens = [], ovenParts;
      (function () {
        var parts = ovenParts = [];
        parts.push(P(K.rbox(5.0, 2.7, 2.6, 0.7, 3), '#D96A4B', [0, 1.25, 0]));
        parts.push(P(K.rbox(5.3, 0.5, 2.9, 0.22, 2), '#F6E3C0', [0, 2.66, 0]));
        parts.push(P(K.rbox(1.0, 1.7, 1.0, 0.2, 2), '#B85038', [1.6, 3.4, -0.4]));
        parts.push(P(K.rbox(1.3, 0.35, 1.3, 0.14, 2), '#F6E3C0', [1.6, 4.3, -0.4]));
        parts.push(P(K.rbox(3.3, 2.05, 0.2, 0.09, 2), '#2B1A3D', [0, 1.05, 1.31]));
        parts.push(P(K.rbox(2.9, 1.7, 0.1, 0.04, 1), '#8A2E14', [0, 0.96, 1.42]));
        [-1.0, -0.33, 0.33, 1.0].forEach(function (fx0, i) {
          parts.push(P(new THREE.ConeGeometry(0.34, i % 2 ? 1.15 : 0.8, 8), '#FF8A2B', [fx0, i % 2 ? 0.72 : 0.55, 1.45], null, [1, 1, 0.35]));
          parts.push(P(new THREE.ConeGeometry(0.18, i % 2 ? 0.65 : 0.45, 8), '#FFD23F', [fx0, i % 2 ? 0.48 : 0.38, 1.55], null, [1, 1, 0.35]));
        });
        parts.push(P(new THREE.SphereGeometry(0.22, 10, 8), '#FFFFFF', [-1.9, 2.15, 1.32], null, [1, 1, 0.5]));
        parts.push(P(new THREE.SphereGeometry(0.22, 10, 8), '#FFFFFF', [1.9, 2.15, 1.32], null, [1, 1, 0.5]));
      })();
      function makeOven(x, z, yaw, mx, mz) {
        ovens.push({ yaw: yaw, x: x, z: z, mx: mx, mz: mz, bump: 0, smoke: Math.random() * 2, sx: x + Math.cos(yaw) * 1.6 - Math.sin(yaw) * 0.4, sz: z - Math.sin(yaw) * 1.6 - Math.cos(yaw) * 0.4 });
      }
      makeOven(-HX - 1.75, 0, PI / 2, -HX + 0.6, 0);
      makeOven(HX + 1.75, 0, -PI / 2, HX - 0.6, 0);
      if (!small) makeOven(0, -HZ - 1.75, 0, 0, -HZ + 0.6);
      /* ---------------- общие инстансы ---------------- */
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
      var _p3 = new V3(), _s3 = new V3(), _v = new V3(), _v2 = new V3(), UP = new V3(0, 1, 0), _ax = new V3();
      function hull(geo, w) {   // обводка для инстансов: оболочка по сглаженным нормалям
        var g = geo.clone(); g.computeVertexNormals();
        var p = g.attributes.position, n = geo.attributes.normal, map = {}, keys = [], i, a, l;
        for (i = 0; i < p.count; i++) {
          var key = Math.round(p.getX(i) * 100) + ',' + Math.round(p.getY(i) * 100) + ',' + Math.round(p.getZ(i) * 100);
          keys[i] = key; a = map[key] || (map[key] = [0, 0, 0]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i);
        }
        for (i = 0; i < p.count; i++) { a = map[keys[i]]; l = Math.hypot(a[0], a[1], a[2]) || 1; p.setXYZ(i, p.getX(i) + a[0] / l * w, p.getY(i) + a[1] / l * w, p.getZ(i) + a[2] / l * w); }
        return g;
      }
      var vcM = keep(K.lit({ vertexColors: true, roughness: 0.4, metalness: 0 }));
      var sprM = keep(K.lit({ vertexColors: true, roughness: 0.4, metalness: 0 }));
      var inkM = keep(new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), side: THREE.BackSide }));
      function imesh(geo, mt, max, shadow) {
        var m = new THREE.InstancedMesh(geo, mt, max);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.count = 0; m.frustumCulled = false; m.castShadow = !!shadow; root.add(m); return m;
      }
      function merged(parts) { var m = K.build(parts, { outline: false }); return keep(m.geometry); }

      var geos = [
        merged([P(new THREE.BoxGeometry(0.62, 0.19, 0.19), '#FFFFFF', [0, 0, 0])]),
        merged([P(new THREE.SphereGeometry(0.3, 7, 5), '#7BCB3A', [0, 0, 0]), P(new THREE.SphereGeometry(0.08, 4, 3), '#EFFFD0', [-0.12, 0.23, 0.14])]),
        merged([P(new THREE.SphereGeometry(0.3, 7, 5), '#C77B3C', [0, 0, 0], null, [1.25, 0.9, 0.95]), P(new THREE.SphereGeometry(0.2, 7, 3, 0, TAU, 0, PI / 2), '#7A4A28', [0, 0.14, 0], null, [1.5, 0.9, 1.15])]),
        merged([P(new THREE.SphereGeometry(0.46, 8, 5), '#E5283E', [0, 0.08, 0], null, [1, 0.9, 1]), P(new THREE.ConeGeometry(0.4, 0.55, 8, 1, true), '#E5283E', [0, -0.3, 0], [PI, 0, 0]), P(new THREE.BoxGeometry(0.72, 0.07, 0.17), '#2F9E62', [0, 0.5, 0]), P(new THREE.BoxGeometry(0.72, 0.07, 0.17), '#3BB273', [0, 0.51, 0], [0, PI / 3, 0]), P(new THREE.BoxGeometry(0.72, 0.07, 0.17), '#3BB273', [0, 0.52, 0], [0, -PI / 3, 0]), P(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 4), '#2F8F5B', [0, 0.62, 0]), P(new THREE.OctahedronGeometry(0.08), '#FFE9A8', [-0.2, 0.16, 0.41]), P(new THREE.OctahedronGeometry(0.08), '#FFE9A8', [0.22, -0.04, 0.4])]),
        merged([P(new THREE.CylinderGeometry(0.68, 0.72, 0.3, 11), '#E2A255', [0, 0, 0]), P(new THREE.SphereGeometry(0.13, 5, 3), '#5A3220', [0.28, 0.15, 0.1], null, [1, 0.6, 1]), P(new THREE.SphereGeometry(0.13, 5, 3), '#5A3220', [-0.26, 0.15, 0.24], null, [1, 0.6, 1]), P(new THREE.SphereGeometry(0.13, 5, 3), '#5A3220', [-0.08, 0.15, -0.3], null, [1, 0.6, 1])]),
        merged([P(new THREE.CylinderGeometry(0.66, 0.5, 1.2, 10), '#FFF8E7', [0, 0, 0]), P(new THREE.CylinderGeometry(0.675, 0.64, 0.24, 10, 1, true), '#D7263D', [0, 0.18, 0]), P(new THREE.CylinderGeometry(0.54, 0.54, 0.06, 10), '#8A4B25', [0, 0.6, 0]), P(new THREE.TorusGeometry(0.33, 0.11, 4, 8), '#FFF8E7', [0.66, 0, 0])]),
        merged([P(new THREE.SphereGeometry(0.38, 7, 5), '#FFD98C', [0, 0, 0], null, [1.15, 0.7, 1])]),
      ];
      var OUTLINE = [0, 0, 0, 0.06, 0.06, 0.07, 0];
      var items = [], iK = [], iO = [], kCap = [];
      KINDS.forEach(function (kd, k) {
        var n = k === CRUMB ? 60 : Math.round(kd.n * AREA);
        var cap = n + G.players.length * STUCK;
        kCap[k] = cap;
        // посыпке — свой материал: у неё цвет на экземпляр, общий с остальными красит их в чёрный
        iK[k] = imesh(geos[k], k === 0 ? sprM : vcM, cap, false);
        if (OUTLINE[k]) iO[k] = imesh(keep(hull(geos[k], OUTLINE[k])), inkM, cap, false);
        if (k === 0) { iK[0].setColorAt(0, K.color('#FFFFFF')); }
        for (var i = 0; i < n; i++) items.push({ k: k, on: false, x: 0, z: 0, y: 0, yaw: rnd(0, TAU), m: kd.m, t: 0, c: SPR[i % SPR.length], fall: 0, vx: 0, vz: 0, wait: 0 });
      });
      var sprC = SPR.map(function (h) { return K.color(h); });
      // из нескольких мест берём то, где мелочи меньше: иначе она копится у края, куда редко заезжают
      function freeSpot(it) {
        var best = 1e9, bx = 0, bz = 0;
        for (var c = 0; c < 5; c++) {
          trySpot(it);
          var n = 0;
          for (var i = 0; i < items.length; i++) { var o = items[i]; if (o !== it && o.on && Math.abs(o.x - it.x) < 2.6 && Math.abs(o.z - it.z) < 2.6) n += 1 + (o.k > 1 ? 2 : 0); }
          if (n < best) { best = n; bx = it.x; bz = it.z; }
        }
        it.x = bx; it.z = bz;
      }
      function trySpot(it) {
        for (var i = 0; i < 20; i++) {
          it.x = rnd(-HX + 1, HX - 1); it.z = rnd(-HZ + 1, HZ - 1);
          var bad = false, j;
          for (j = 0; j < ovens.length; j++) if (Math.hypot(it.x - ovens[j].mx, it.z - ovens[j].mz) < 2.6) bad = true;
          for (j = 0; j < balls.length; j++) if (balls[j].state !== 'off' && Math.hypot(it.x - balls[j].x, it.z - balls[j].z) < balls[j].r + 2) bad = true;
          if (!bad) return;
        }
      }
      function placeItem(it, fall) { freeSpot(it); it.on = true; it.fall = fall ? 0.7 : 0; it.vx = it.vz = 0; it.yaw = rnd(0, TAU); it.wait = 0; }

      /* ---------------- комья ---------------- */
      var ballG = (function () {
        var g = new THREE.SphereGeometry(1, 20, 14), p = g.attributes.position, col = new Float32Array(p.count * 3), i;
        for (i = 0; i < p.count; i++) {
          var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          var b = 1 + Math.sin(x * 5 + y * 3) * 0.028 + Math.sin(z * 6 - y * 4) * 0.028 + Math.sin((x + z) * 9) * 0.012;
          p.setXYZ(i, x * b, y * b, z * b);
          var swirl = Math.sin(Math.atan2(z, x) * 2 + y * 6) > 0.72 ? 0.72 : 1;
          var v = swirl * (0.95 + Math.sin(x * 23 + z * 17) * Math.sin(y * 19) * 0.07);
          col[i * 3] = v; col[i * 3 + 1] = v; col[i * 3 + 2] = v;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.computeVertexNormals();
        return keep(g);
      })();
      var ballM = keep(K.lit({ vertexColors: true, roughness: 0.6, metalness: 0 }));
      var N = G.players.length;
      var iBall = imesh(ballG, ballM, N, true);
      var iBallO = imesh(keep(hull(ballG, 0.05)), inkM, N, false);
      var ringG = keep(new THREE.RingGeometry(0.86, 1.2, 28)); ringG.rotateX(-PI / 2);
      var ringM = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
      var iRing = imesh(ringG, ringM, N * 2 + 3, false);   // кольца игроков и коврики перед печами iRing.renderOrder = -1;
      var ovenGeo = merged(ovenParts);
      var iOven = imesh(ovenGeo, vcM, 3, false), iOvenO = imesh(keep(hull(ovenGeo, 0.07)), inkM, 3, false);
      iOven.count = iOvenO.count = ovens.length;
      // ножки: по две на желейку
      var footG = keep(new THREE.SphereGeometry(0.33, 7, 5)); footG.scale(1, 0.65, 1.3);
      var footM = keep(K.lit({ roughness: 0.35, metalness: 0 }));
      var iFoot = imesh(footG, footM, N * 2, false), iFootO = imesh(keep(hull(footG, 0.07)), inkM, N * 2, false);
      iFootO.visible = N <= 4;   // в толпе обводка ножек не видна, а вызов отрисовки стоит
      // булки из печи
      var bunGeo = merged([
        P(new THREE.SphereGeometry(1, 16, 10), '#D98A38', [0, 0, 0], null, [1, 0.72, 1]),
        P(new THREE.SphereGeometry(0.8, 14, 8), '#F2B45A', [0, 0.17, 0], null, [1, 0.72, 1]),
        P(K.rbox(1.2, 0.12, 0.16, 0.05, 1), '#FFE7B0', [0, 0.72, 0], [0, 0.7, 0]),
        P(K.rbox(1.2, 0.12, 0.16, 0.05, 1), '#FFE7B0', [0, 0.72, 0], [0, -0.7, 0]),
      ]);
      var iBun = imesh(bunGeo, vcM, 16, true), iBunO = imesh(keep(hull(bunGeo, 0.06)), inkM, 16, false);
      var buns = [];

      var fx = K.fx(scene, { groundAt: function (x, z) { return ground(x, z); }, max: 200 });
      var balls = [], greeted = false, over = false, hot = false, winners = null, celebT = 0, statusT = 0, lastStatus = '', sndT = 0, clock = 0;
      var tiltA = 0, tiltX = 0, tiltZ = 0;
      var dbg = G.doughDbg = { eaten: 0, bakes: [], knocks: 0, throws: 0, strikes: 0, dashes: 0 };

      function setStatus(s, dur) { if (s !== lastStatus) { G.status(s); lastStatus = s; } statusT = dur || 0; }
      function popAt(text, x, y, z, col) { _v2.set(x, y, z).applyMatrix4(root.matrixWorld); var pr = T3.project(_v2); if (pr.visible !== false) G.popup(text, clamp(pr.x, 90, 1510), clamp(pr.y, 130, 850), col); }
      function say(b, s, t) { b.emo = s; b.emoT = t || 1.1; }
      function sfx(n, o) { if (sndT <= 0) { G.sfx(n, o); sndT = 0.05; } }

      function setR(b) { b.r = radius(b.m); }
      function newBall(b) { b.m = 0; b.stuck.length = 0; b.slot = 0; setR(b); b.grow = 1; b.tier = 0; }

      /* ---------------- прилипание ---------------- */
      function stick(b, it) {
        // места на шаре — равномерной спиралью, чтобы прилипшее было видно с любой стороны
        var slot = b.slot++ % STUCK, sy = 1 - (slot + 0.5) * 2 / STUCK, sr = Math.sqrt(1 - sy * sy), sa = slot * 2.39996;
        var dir = new V3(Math.cos(sa) * sr, sy, Math.sin(sa) * sr);
        var rot = new THREE.Quaternion().setFromUnitVectors(UP, dir);
        rot.multiply(_q2.setFromAxisAngle(UP, rnd(0, TAU)));
        var piece = { k: it.k, dir: dir, rot: rot, c: it.c, slot: slot };
        for (var i = 0; i < b.stuck.length; i++) if (b.stuck[i].slot === slot) {   // место занято: крупное заменяет мелкое
          if (it.k >= b.stuck[i].k || b.stuck[i].k === CRUMB) b.stuck[i] = piece;
          return;
        }
        b.stuck.push(piece);
      }
      var TIER_MSG = ['', 'Теперь и ягоды!', 'Теперь и чашки!'];
      function eat(b, it) {
        it.on = false; it.wait = it.k === CRUMB ? 0 : rnd(3, 6);
        var add = it.m;
        stick(b, it);
        b.m = Math.min(MMAX, b.m + add); setR(b); b.grow = Math.min(1.6, b.grow + 0.1 + it.k * 0.04);
        dbg.eaten++;
        if (it.k >= 3 && it.k < CRUMB) { if (it.k === 5) popAt('Чашка!', it.x, b.r * 2 + 1, it.z, '#D7263D'); G.sfx('pop', { vol: 0.45, pitch: 1.3 - it.k * 0.1 }); G.buzz(b.p, 40); }
        else sfx('pop', { vol: 0.14, pitch: 1.3 + Math.random() * 0.5 });
        var tier = b.r >= KINDS[5].need ? 2 : (b.r >= KINDS[3].need ? 1 : 0);
        if (tier > b.tier) { b.tier = tier; say(b, TIER_MSG[tier], 1.6); G.sfx('ding', { vol: 0.35, pitch: 0.9 + tier * 0.2 }); fx.burst('stars', { x: b.x, y: b.r * 2, z: b.z }, { n: 6, power: 0.6 }); }
      }

      // выбить кусок: часть теста разлетается крошками
      function knock(b, part, nx, nz) {
        var lost = Math.min(b.m, Math.max(1.5, b.m * part));
        if (b.m < 1.5) return 0;
        b.m -= lost; setR(b);
        var n = clamp(Math.round(lost / 1.6), 2, 9), each = lost / n, i, made = 0;
        for (i = 0; i < items.length && made < n; i++) {
          var it = items[i]; if (it.k !== CRUMB || it.on) continue;
          var a = Math.atan2(nz, nx) + rnd(-1.3, 1.3), sp = rnd(8, 14);
          it.on = true; it.m = each * 0.9; it.x = b.x + Math.cos(a) * b.r; it.z = b.z + Math.sin(a) * b.r; it.vx = Math.cos(a) * sp; it.vz = Math.sin(a) * sp; it.fall = 0.45; it.t = 0.45; it.yaw = rnd(0, TAU);
          made++;
        }
        for (i = 0; i < 4 && b.stuck.length; i++) b.stuck.pop();
        b.grow = 0.7; dbg.knocks++;
        fx.burst('drops', { x: b.x, y: b.r, z: b.z }, { color: '#FFF0C8', n: 12, power: 0.8 });
        return lost;
      }

      /* ---------------- рывок, бросок, печь ---------------- */
      function dash(b) {
        var inp = b.p.inp, dx = inp.x, dz = inp.y, l = Math.hypot(dx, dz);
        if (l < 0.3) { dx = Math.sin(b.facing); dz = Math.cos(b.facing); l = 1; }
        dx /= l; dz /= l;
        var mounted = b.state === 'ride';
        var o = mounted ? b : b.j;
        var sp = mounted ? speedOf(b) * 1.75 : 15;
        o.vx = dx * sp; o.vz = dz * sp;
        b.dashT = 0.34; b.cdA = 1.3; dbg.dashes++;
        if (mounted && b.m >= 4) {   // щепотка теста остаётся позади
          b.m -= 1.2; setR(b);
          for (var i = 0; i < items.length; i++) { var it = items[i]; if (it.k !== CRUMB || it.on) continue; it.on = true; it.m = 0.8; it.x = clamp(b.x - dx * (b.r + 0.8), -HX + 0.5, HX - 0.5); it.z = clamp(b.z - dz * (b.r + 0.8), -HZ + 0.5, HZ - 0.5); it.vx = it.vz = 0; it.fall = 0; break; }
        }
        fx.burst('dust', { x: o.x, y: ground(o.x, o.z) + 0.2, z: o.z }, { n: 9, power: 0.7 });
        G.sfx('whoosh', { vol: 0.35, pitch: 1.2 });
      }
      function throwBall(b) {
        var inp = b.p.inp, dx = inp.x, dz = inp.y, l = Math.hypot(dx, dz);
        if (l < 0.3) { dx = Math.sin(b.facing); dz = Math.cos(b.facing); l = 1; }
        dx /= l; dz /= l;
        // доводка к ближайшему чужому кому или печи по курсу
        var best = 0.9, tx = 0, tz = 0;
        function aim(x, z) { var ex = x - b.x, ez = z - b.z, e = Math.hypot(ex, ez) || 1, c = (ex * dx + ez * dz) / e; if (c > best && e < 15) { best = c; tx = ex / e; tz = ez / e; } }
        balls.forEach(function (o) { if (o !== b && o.state !== 'off') { if (o.state === 'ride') aim(o.x, o.z); else aim(o.j.x, o.j.z); } });
        ovens.forEach(function (o) { aim(o.mx, o.mz); });
        if (tx || tz) { dx = tx; dz = tz; }
        b.state = 'thrown'; b.st = 0; b.vx = dx * 21; b.vz = dz * 21; b.struck = {};
        var j = b.j; j.x = b.x - dx * 0.5; j.z = b.z - dz * 0.5; j.y = b.r * 1.8; j.vy = 6; j.vx = -dx * 3; j.vz = -dz * 3;
        b.cdB = 2.2; dbg.throws++;
        say(b, 'Лети!', 0.8);
        G.sfx('whoosh', { vol: 0.6, pitch: 0.7 }); G.buzz(b.p, 50);
      }
      function mount(b) {
        var j = b.j;
        b.state = 'ride'; b.vx = j.vx * 0.5; b.vz = j.vz * 0.5; b.x = j.x; b.z = j.z; b.hop = 0.3;
        b.J.squash(0.4);
        G.sfx('boing', { vol: 0.3, pitch: 1.3 });
      }
      function bake(b, ov) {
        var pts = worth(b.m, hot);
        var bx = b.x, bz = b.z, br = b.r;
        G.addScore(b.p, pts);
        b.best = Math.max(b.best, b.m); b.baked++; dbg.bakes.push(Math.round(b.m));
        ov.bump = 1;
        popAt('+' + pts + (hot ? ' ×2!' : ''), ov.mx, 4.2, ov.mz, hot ? '#D7263D' : '#1E9E8F');
        if (buns.length >= 16) buns.shift();
        buns.push({ x: ov.mx, z: ov.mz, r: Math.min(2.1, 0.5 + br * 0.6), t: 0, vx: (ov.mx > 1 ? -1 : (ov.mx < -1 ? 1 : rnd(-1, 1))) * 1.2, vz: ov.mz < -1 ? 1.2 : rnd(-1, 1), y: 1.2, vy: 9 });
        fx.burst('confetti', { x: ov.mx, y: 3, z: ov.mz }, { n: 12 + Math.min(20, pts / 3 | 0), colors: [b.p.color || '#FF4F79', '#FFFFFF', '#FFD23F'] });
        fx.burst('dust', { x: ov.mx, y: 0.5, z: ov.mz }, { n: 14, power: 1 });
        fx.burst('stars', { x: ov.mx, y: 2.5, z: ov.mz }, { n: 6, power: 0.8 });
        say(b, pick(b.m >= 30 ? LINES.big : LINES.bake), 1.5);
        G.sfx('ding', { vol: 0.7, pitch: 1.1 }); if (b.m >= 20) G.sfx('fanfare', { vol: 0.4, pitch: 1.3 });
        G.buzz(b.p, 120); if (b.m >= 30) G.shake(7);
        b.J.celebrate();
        var was = b.state;
        newBall(b);
        b.hidden = 0.8;
        if (was === 'ride') { b.state = 'ride'; b.j.x = bx; b.j.z = bz; b.x = bx; b.z = bz; b.vx *= 0.2; b.vz *= 0.2; }
        else { b.state = 'ride'; b.x = b.j.x; b.z = b.j.z; b.vx = b.vz = 0; }
      }

      /* ---------------- движение ---------------- */
      function speedOf(b) { return clamp(9.6 - (b.r - R0) * 1.9, 5.8, 9.6); }
      function walls(o, r, bounce) {
        if (o.x > HX - r) { o.x = HX - r; if (o.vx > 0) o.vx *= -bounce; }
        if (o.x < -HX + r) { o.x = -HX + r; if (o.vx < 0) o.vx *= -bounce; }
        if (o.z > HZ - r) { o.z = HZ - r; if (o.vz > 0) o.vz *= -bounce; }
        if (o.z < -HZ + r) { o.z = -HZ + r; if (o.vz < 0) o.vz *= -bounce; }
      }
      function slope(o, dt, k) {
        if (!MAP.tilt) return;
        var h = 0.25, gx = (ground(o.x + h, o.z) - ground(o.x - h, o.z)) / (2 * h), gz = (ground(o.x, o.z + h) - ground(o.x, o.z - h)) / (2 * h);
        o.vx += (tiltX * 7 - gx * 22) * k * dt; o.vz += (tiltZ * 7 - gz * 22) * k * dt;
      }
      function roll(b, dx, dz) {
        var d = Math.hypot(dx, dz); if (d < 1e-4) return;
        _ax.set(dz / d, 0, -dx / d);
        b.q.premultiply(_q.setFromAxisAngle(_ax, d / b.r)).normalize();
        b.step += d * 1.5;
      }
      function control(b, dt, live) {
        var p = b.p, inp = live && !G.frozen ? p.inp : ZERO, j = b.j;
        b.cdA -= dt; b.cdB -= dt; b.dashT -= dt; b.inv -= dt; b.stun -= dt; b.hidden -= dt; b.hop = Math.max(0, b.hop - dt);
        b.grow += (1 - b.grow) * Math.min(1, dt * 6);
        if (live && b.stun <= 0) {
          if (inp.aPressed && b.cdA <= 0) dash(b);
          if (inp.bPressed && b.state === 'ride' && b.cdB <= 0 && b.hidden <= 0) throwBall(b);
        }
        var ix = b.stun > 0 ? 0 : inp.x, iz = b.stun > 0 ? 0 : inp.y, il = Math.hypot(ix, iz);
        if (il > 1) { ix /= il; iz /= il; il = 1; }
        var me = b.state === 'ride' ? b : j;
        if (il > 0.2) b.facing = Math.atan2(ix, iz);
        var inHoney = MAP.honey && inPool(me.x, me.z), inFlour = MAP.flour && inPool(me.x, me.z);
        var top = (b.state === 'ride' ? speedOf(b) : 8.6) * (inHoney && b.dashT <= 0 ? 0.45 : 1);
        var acc = b.state === 'ride' ? clamp(34 - (b.r - R0) * 11, 13, 34) : 55;
        if (inFlour) { acc *= 0.28; top *= 1.12; }
        if (b.dashT <= 0) {
          var dvx = ix * top - me.vx, dvz = iz * top - me.vz, dl = Math.hypot(dvx, dvz), a = acc * (il > 0.1 ? 1 : (inFlour ? 0.4 : 0.7)) * (b.stun > 0 ? 0.4 : 1) * dt;
          if (dl > a) { dvx *= a / dl; dvz *= a / dl; }
          me.vx += dvx; me.vz += dvz;
        }
        if (b.state === 'ride') {
          slope(b, dt, 1);
          var ox = b.x, oz = b.z;
          b.x += b.vx * dt; b.z += b.vz * dt;
          walls(b, b.r, 0.45);
          roll(b, b.x - ox, b.z - oz);
          j.x = b.x; j.z = b.z; j.vx = b.vx; j.vz = b.vz;
        } else {
          j.x += j.vx * dt; j.z += j.vz * dt;
          walls(j, 0.8, 0.2);
          var gy = ground(j.x, j.z);
          j.vy -= 30 * dt; j.y += j.vy * dt; if (j.y < gy) { if (j.vy < -5) b.J.squash(0.5); j.y = gy; j.vy = 0; }
          // сам ком
          b.st += dt;
          var bx = b.x, bz = b.z;
          if (b.state === 'thrown') {
            var f = Math.exp(-(inPool(b.x, b.z) && MAP.honey ? 3 : 0.9) * dt); b.vx *= f; b.vz *= f;
            slope(b, dt, 0.5);
            if (b.st > 0.85 || Math.hypot(b.vx, b.vz) < 6) b.state = 'back';
          } else {
            var ex = j.x - b.x, ez = j.z - b.z, e = Math.hypot(ex, ez) || 1, sp = Math.min(15, 4 + b.st * 8);
            var k = Math.min(1, dt * 5); b.vx += (ex / e * sp - b.vx) * k; b.vz += (ez / e * sp - b.vz) * k;
            if (e < b.r + 0.7 && b.stun <= 0) { mount(b); return; }
            if (b.st > 4) { b.x = j.x; b.z = j.z; mount(b); return; }
          }
          b.x += b.vx * dt; b.z += b.vz * dt;
          walls(b, b.r, 0.8);
          roll(b, b.x - bx, b.z - bz);
        }
      }

      function eatAll(dt) {
        var i, n;
        for (i = 0; i < items.length; i++) {
          var it = items[i];
          if (!it.on) {
            if (it.k !== CRUMB && it.wait > 0) { it.wait -= dt; if (it.wait <= 0) placeItem(it, true); }
            continue;
          }
          if (it.vx || it.vz) {
            it.x = clamp(it.x + it.vx * dt, -HX + 0.5, HX - 0.5); it.z = clamp(it.z + it.vz * dt, -HZ + 0.5, HZ - 0.5);
            var f = Math.exp(-4 * dt); it.vx *= f; it.vz *= f; if (Math.abs(it.vx) + Math.abs(it.vz) < 0.2) it.vx = it.vz = 0;
          }
          if (it.fall > 0) { it.fall -= dt; continue; }
          var kd = KINDS[it.k];
          for (n = 0; n < balls.length; n++) {
            var b = balls[n];
            if (b.state === 'off' || b.hidden > 0) continue;
            var dx = it.x - b.x, dz = it.z - b.z, d2 = dx * dx + dz * dz, reach = b.r * 0.82 + kd.r;
            if (d2 > reach * reach) continue;
            if (b.r >= kd.need) { eat(b, it); break; }
            if (it.k >= 4) {   // ещё мал: большая вещь отодвигается и мешает
              var d = Math.sqrt(d2) || 1, push = reach - d;
              b.x -= dx / d * push * 0.7; b.z -= dz / d * push * 0.7; it.x = clamp(it.x + dx / d * push * 0.3, -HX + 0.7, HX - 0.7); it.z = clamp(it.z + dz / d * push * 0.3, -HZ + 0.7, HZ - 0.7);
              var vn = (b.vx * dx + b.vz * dz) / d; if (vn > 0) { b.vx -= vn * dx / d * 1.2; b.vz -= vn * dz / d * 1.2; if (vn > 4) { sfx('bump', { vol: 0.3, pitch: 1.5 }); say(b, 'Пока мал!', 0.8); } }
            }
          }
        }
      }

      function knockOff(o, nx, nz, stun) {   // жертву сшибает с кома
        if (o.state === 'ride') {
          o.state = 'back'; o.st = -0.3; var j = o.j; j.y = o.r * 1.8; j.vy = 7; j.vx = nx * 8; j.vz = nz * 8; o.vx = nx * 4; o.vz = nz * 4;
        } else { o.j.vx = nx * 10; o.j.vz = nz * 10; o.j.vy = 6; }
        o.stun = stun; o.inv = stun + 1.2; o.J.hit(1, nx, nz);
      }
      function clashes() {
        var i, n;
        for (i = 0; i < balls.length; i++) {
          var a = balls[i];
          for (n = 0; n < balls.length; n++) {
            var b = balls[n]; if (a === b) continue;
            // брошенный ком бьёт всё чужое
            if (a.state === 'thrown' && a.hidden <= 0 && !a.struck[n]) {
              var tx = b.state === 'ride' ? b.x : b.j.x, tz = b.state === 'ride' ? b.z : b.j.z;
              var ex = tx - a.x, ez = tz - a.z, e = Math.hypot(ex, ez) || 1;
              if (e < a.r + (b.state === 'ride' ? b.r : 0.8) && b.inv <= 0) {
                a.struck[n] = 1; ex /= e; ez /= e;
                var lost = knock(b, clamp(0.3 * a.r / b.r + 0.08, 0.15, 0.5), ex, ez);
                knockOff(b, ex, ez, 0.9);
                dbg.strikes++; say(a, 'Страйк!', 1.2); say(b, pick(LINES.hit), 1);
                popAt(lost > 8 ? 'СТРАЙК!' : 'Бац!', tx, b.r * 2 + 1.5, tz, '#D7263D');
                fx.burst('stars', { x: tx, y: b.r + 0.5, z: tz }, { n: 8, power: 1 });
                G.sfx('splat', { vol: 0.7, pitch: 0.9 }); G.sfx('bump', { vol: 0.6, pitch: 0.7 }); G.shake(8); G.buzz(b.p, 200); G.buzz(a.p, 60);
                a.vx *= 0.5; a.vz *= 0.5;
              }
            }
            if (n < i || a.state !== 'ride' || b.state !== 'ride') {
              // пешую желейку просто расталкивает
              if (a.state === 'ride' && b.state !== 'ride') {
                var px = b.j.x - a.x, pz = b.j.z - a.z, pd = Math.hypot(px, pz) || 1;
                if (pd < a.r + 0.7) {
                  px /= pd; pz /= pd; var av = a.vx * px + a.vz * pz;
                  b.j.x = a.x + px * (a.r + 0.7); b.j.z = a.z + pz * (a.r + 0.7);
                  if (av > 4 && b.inv <= 0 && a.r > 1.35) { b.stun = 0.7; b.inv = 1.8; b.j.vx = px * 11; b.j.vz = pz * 11; b.j.vy = 7; b.J.hit(0.8, px, pz); say(b, 'Раздавят!', 0.9); G.sfx('splat', { vol: 0.5, pitch: 1.4 }); G.buzz(b.p, 120); }
                }
              }
              continue;
            }
            var dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = a.r + b.r;
            if (d >= min || d < 1e-5) continue;
            dx /= d; dz /= d;
            var ma = a.r * a.r * a.r, mb = b.r * b.r * b.r, ka = mb / (ma + mb), kb = ma / (ma + mb), pen = min - d;
            a.x -= dx * pen * ka; a.z -= dz * pen * ka; b.x += dx * pen * kb; b.z += dz * pen * kb;
            var va = a.vx * dx + a.vz * dz, vb = b.vx * dx + b.vz * dz, rv = va - vb;
            if (rv <= 0) continue;
            var imp = 1.7 * rv;
            a.vx -= dx * imp * ka; a.vz -= dz * imp * ka; b.vx += dx * imp * kb; b.vz += dz * imp * kb;
            if (rv < 5) { if (rv > 2) sfx('bump', { vol: 0.25 }); continue; }
            var dashed = a.dashT > 0 || b.dashT > 0;
            // кто больше — тот и выбивает куски; при равных удар достаётся тому, кого таранят
            var big = a.r > b.r * 1.04 ? a : (b.r > a.r * 1.04 ? b : (va > -vb ? a : b));
            var vic = big === a ? b : a, s = vic === b ? 1 : -1;
            if (vic.inv <= 0) {
              var lost2 = knock(vic, (dashed ? 0.3 : 0.18) + (big.r - vic.r > 0.4 ? 0.1 : 0), dx * s, dz * s);
              vic.inv = 1.3; vic.stun = 0.25; vic.J.hit(0.6, dx * s, dz * s); say(vic, pick(LINES.hit), 1);
              if (lost2 > 5) popAt('Отломилось!', vic.x, vic.r * 2 + 1.5, vic.z, '#D7263D');
              G.buzz(vic.p, 140); G.shake(Math.min(9, 3 + lost2 / 3));
            }
            fx.burst('stars', { x: a.x + dx * a.r, y: Math.min(a.r, b.r), z: a.z + dz * a.r }, { n: 5, power: 0.7 });
            a.J.squash(0.3); b.J.squash(0.3); sfx('bump', { vol: 0.6, pitch: 0.8 });
          }
        }
      }
      function ovenCheck() {
        for (var i = 0; i < balls.length; i++) {
          var b = balls[i];
          if (b.state === 'off' || b.hidden > 0 || b.m < MIN_BAKE) continue;
          for (var k = 0; k < ovens.length; k++) {
            var o = ovens[k];
            if (Math.hypot(b.x - o.mx, b.z - o.mz) < b.r + 0.75) { bake(b, o); break; }
          }
        }
      }

      /* ---------------- боты ---------------- */
      function goalOven(b) {
        var best = null, bd = 1e9;
        for (var i = 0; i < ovens.length; i++) { var d = Math.hypot(ovens[i].mx - b.x, ovens[i].mz - b.z) + (ovens[i].bump > 0 ? 4 : 0); if (d < bd) { bd = d; best = ovens[i]; } }
        return best;
      }
      function newPlan(b) { b.want = rnd(12, 24) + LV * rnd(4, 20); }
      function think(b) {
        var sp = speedOf(b), ov = goalOven(b), od = Math.hypot(ov.mx - b.x, ov.mz - b.z);
        b.mode = 'eat';
        var urgent = G.left < od / sp + 1.6 + (1 - LV) * 1.5;
        var hotNow = G.left < HOT;
        if (b.m >= MIN_BAKE && (b.m >= b.want * (hotNow ? 0.55 : 1) || urgent || (b.m > 10 && od < 4.5 && Math.random() < 0.15 + LV * 0.3))) { b.mode = 'bake'; b.tx = ov.mx; b.tz = ov.mz; return; }
        var best = -1, bx = 0, bz = 0, i;
        for (i = (Math.random() * 3) | 0; i < items.length; i += 2) {
          var it = items[i]; if (!it.on || b.r < KINDS[it.k].need) continue;
          var v = (it.m + 0.6) / (Math.hypot(it.x - b.x, it.z - b.z) + 3) * (1 + rnd(0, 1.5 - LV));
          // соседняя мелочь ценнее одиночной и чужой ком по соседству отпугивает
          for (var n = 0; n < balls.length; n++) { var o = balls[n]; if (o !== b && Math.hypot(it.x - o.x, it.z - o.z) < o.r + 2.5) v *= 0.55; }
          if (v > best) { best = v; bx = it.x; bz = it.z; }
        }
        b.tx = bx; b.tz = bz;
      }
      function bot(p, dt) {
        var b = p.data.ball, inp = p.inp;
        inp.a = false; inp.b = false;
        if (!b) return;
        b.think -= dt;
        var me = b.state === 'ride' ? b : b.j;
        if (b.think <= 0) { b.think = 0.18 + (1 - LV) * 0.45 + Math.random() * 0.1; think(b); b.err = rnd(-1, 1) * (1 - LV) * 0.55; }
        if (b.state !== 'ride') {   // бежим навстречу своему кому
          var rx = b.x - me.x, rz = b.z - me.z, rl = Math.hypot(rx, rz) || 1;
          inp.x = rx / rl; inp.y = rz / rl;
          return;
        }
        var dx = b.tx - b.x, dz = b.tz - b.z, l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        // в печь заходим и мимо больших комьев не лезем
        for (var i = 0; i < balls.length; i++) {
          var o = balls[i]; if (o === b) continue;
          var ex = o.x - b.x, ez = o.z - b.z, e = Math.hypot(ex, ez) || 1;
          var gap = e - o.r - b.r;
          if (o.r > b.r * 1.08 && gap < 3 && b.m > 5) { var w = (3 - gap) / 3 * (0.6 + LV); dx -= ex / e * w; dz -= ez / e * w; }
          else if (o.r < b.r * 0.9 && o.m > 8 && gap < 3.5 && o.state === 'ride' && b.mode !== 'bake') {   // таран
            dx = ex / e; dz = ez / e;
            if (b.cdA <= 0 && Math.random() < dt * (0.6 + LV * 3)) inp.a = true;
          }
          // бросок в того, кто богаче
          var tx = o.state === 'ride' ? o.x : o.j.x, tz = o.state === 'ride' ? o.z : o.j.z, td = Math.hypot(tx - b.x, tz - b.z);
          if (b.cdB <= 0 && o.m > 12 && o.m > b.m * 0.9 && td > o.r + b.r + 1 && td < 9 + LV * 2 && Math.random() < dt * (0.08 + LV * 0.4)) {
            var ax = (tx - b.x) / td, az = (tz - b.z) / td, c = Math.cos(b.err), s = Math.sin(b.err);
            inp.x = ax * c - az * s; inp.y = ax * s + az * c; inp.b = true; return;
          }
        }
        var c2 = Math.cos(b.err * 0.6), s2 = Math.sin(b.err * 0.6), k = 0.74 + LV * 0.26;
        l = Math.hypot(dx, dz) || 1;
        inp.x = (dx * c2 - dz * s2) / l * k; inp.y = (dx * s2 + dz * c2) / l * k;
        if (b.mode === 'bake' && b.cdA <= 0 && G.left < 6 && Math.random() < dt * LV * 4) inp.a = true;
      }

      /* ---------------- кадр ---------------- */
      var cnt = [];
      function setM(mesh, i, x, y, z, q, sx, sy, sz) { _m4.compose(_p3.set(x, y, z), q, _s3.set(sx, sy, sz)); mesh.setMatrixAt(i, _m4); }
      var ID_Q = new THREE.Quaternion(), yawQ = new THREE.Quaternion();
      function render(dt) {
        var i, k, n;
        for (k = 0; k < KINDS.length; k++) cnt[k] = 0;
        function put(k, x, y, z, q, s, c) {
          var j = cnt[k]; if (j >= kCap[k]) return;
          setM(iK[k], j, x, y, z, q, s, s, s);
          if (iO[k]) iO[k].setMatrixAt(j, _m4);
          if (k === 0) iK[0].setColorAt(j, c);
          cnt[k] = j + 1;
        }
        for (i = 0; i < items.length; i++) {
          var it = items[i]; if (!it.on) continue;
          var kd = KINDS[it.k], s = it.k === CRUMB ? clamp(0.7 + it.m * 0.25, 0.7, 1.7) : 1;
          var y = ground(it.x, it.z) + kd.y * s + (it.fall > 0 ? it.fall * it.fall * (it.k === CRUMB ? 14 : 18) : 0);
          yawQ.setFromAxisAngle(UP, it.yaw);
          put(it.k, it.x, y, it.z, yawQ, s, it.k === 0 ? sprC[SPR.indexOf(it.c)] : null);
        }
        var nb = 0, nr = 0, nf = 0;
        for (n = 0; n < balls.length; n++) {
          var b = balls[n], gy = ground(b.x, b.z), j = b.j;
          var sc = b.r * b.grow * (b.hidden > 0 ? Math.max(0.05, 1 - b.hidden / 0.8) : 1);
          var cy = gy + sc * 0.96;
          setM(iBall, nb, b.x, cy, b.z, b.q, sc, sc, sc); iBallO.setMatrixAt(nb, _m4); iBall.setColorAt(nb, b.tint); nb++;
          for (i = 0; i < b.stuck.length; i++) {
            var st = b.stuck[i];
            _v.copy(st.dir).applyQuaternion(b.q);
            _q2.copy(b.q).multiply(st.rot);
            var out = sc * 1.01 + (st.k === 0 ? 0.07 : 0.16);
            if (cy + _v.y * out < gy + 0.1) continue;   // то, что сейчас под комом, не рисуем
            var ss = st.k === 0 ? 1.2 : Math.min(1.2, 0.35 + sc * 0.32);
            put(st.k, b.x + _v.x * out, cy + _v.y * out, b.z + _v.z * out, _q2, ss, st.k === 0 ? sprC[SPR.indexOf(st.c)] : null);
          }
          // кольцо хозяина под комом (и под пешей желейкой)
          var rs = b.r * 1.08 + 0.15;
          setM(iRing, nr, b.x, gy + 0.07, b.z, ID_Q, rs, 1, rs); iRing.setColorAt(nr++, b.col);
          if (b.state !== 'ride') { setM(iRing, nr, j.x, ground(j.x, j.z) + 0.09, j.z, ID_Q, 1.2, 1, 1.2); iRing.setColorAt(nr++, b.col); }
          // желейка и ножки
          var riding = b.state === 'ride';
          var top = gy + sc * 1.93 - 0.12;
          var jy = riding ? top + 0.28 + Math.abs(Math.sin(b.step)) * 0.14 + Math.sin(b.hop / 0.3 * PI) * 0.9 : j.y;
          var spd = Math.hypot(j.vx, j.vz);
          b.J.update(dt, { x: j.x, y: jy, z: j.z, vx: j.vx * (riding ? 0.6 : 1), vy: riding ? 0 : j.vy, vz: j.vz * (riding ? 0.6 : 1), grounded: riding || j.y <= ground(j.x, j.z) + 0.05, facing: over ? 0 : b.facing, ground: riding ? top : ground(j.x, j.z) });
          var fwx = Math.sin(b.facing), fwz = Math.cos(b.facing), ph = riding ? b.step : b.step + clock * spd * 1.5;
          yawQ.setFromAxisAngle(UP, b.facing);
          for (i = 0; i < 2; i++) {
            var side = i ? 1 : -1, a = ph + i * PI, amp = Math.min(1, spd / 3);
            var fz = Math.cos(a) * 0.5 * amp + 0.35, lift = Math.max(0, Math.sin(a)) * 0.45 * amp;
            setM(iFoot, nf, j.x + fwx * fz + fwz * side * 0.55, jy - 0.08 + lift, j.z + fwz * fz - fwx * side * 0.55, yawQ, 1, 1, 1);
            iFootO.setMatrixAt(nf, _m4); iFoot.setColorAt(nf, b.col); nf++;
          }
        }
        for (k = 0; k < KINDS.length; k++) {
          iK[k].count = cnt[k]; iK[k].instanceMatrix.needsUpdate = true;
          if (iO[k]) { iO[k].count = cnt[k]; iO[k].instanceMatrix.needsUpdate = true; }
        }
        if (iK[0].instanceColor) iK[0].instanceColor.needsUpdate = true;
        iBall.count = iBallO.count = nb; iRing.count = nr; iFoot.count = iFootO.count = nf;
        [iBall, iBallO, iRing, iFoot, iFootO].forEach(function (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
        // булки
        var bn = 0;
        for (i = 0; i < buns.length; i++) {
          var u = buns[i]; u.t += dt; if (u.t > 3.2) continue;
          u.vy -= 24 * dt; u.y += u.vy * dt; var floor = ground(u.x, u.z) + u.r * 0.6;
          if (u.y < floor) { u.y = floor; u.vy = u.vy < -4 ? -u.vy * 0.35 : 0; u.vx *= 0.6; u.vz *= 0.6; }
          u.x = clamp(u.x + u.vx * dt, -HX + 1, HX - 1); u.z = clamp(u.z + u.vz * dt, -HZ + 1, HZ - 1);
          var us = u.r * Math.min(1, u.t / 0.2) * (u.t > 2.6 ? Math.max(0.01, 1 - (u.t - 2.6) / 0.6) : 1);
          yawQ.setFromAxisAngle(UP, Math.sin(u.t * 9) * 0.3 * Math.max(0, 1 - u.t));
          setM(iBun, bn, u.x, u.y, u.z, yawQ, us, us, us); iBunO.setMatrixAt(bn, _m4); bn++;
        }
        iBun.count = iBunO.count = bn; iBun.instanceMatrix.needsUpdate = iBunO.instanceMatrix.needsUpdate = true;
        // печи и коврики
        for (i = 0; i < ovens.length; i++) {
          var o = ovens[i]; o.bump = Math.max(0, o.bump - dt * 1.6);
          var w = Math.sin(o.bump * 16) * o.bump * 0.12;
          yawQ.setFromAxisAngle(UP, o.yaw);
          setM(iOven, i, o.x, 0, o.z, yawQ, 1 - w, 1 + w, 1 - w); iOvenO.setMatrixAt(i, _m4);
          o.smoke -= dt;
          if (o.smoke <= 0) { o.smoke = hot ? 0.45 : 1.6; fx.burst('dust', { x: o.sx, y: 4.7, z: o.sz }, { n: hot ? 4 : 2, power: 0.35 }); }
          var ps = 1 + Math.sin(clock * (hot ? 9 : 3) + i) * (hot ? 0.14 : 0.06);
          ps *= 1.75;
          setM(iRing, iRing.count, o.mx, ground(o.mx, o.mz) + 0.05, o.mz, ID_Q, ps, 1, ps); iRing.setColorAt(iRing.count++, hot ? hotCol : warmCol);
        }
        iRing.instanceMatrix.needsUpdate = iRing.instanceColor.needsUpdate = iOven.instanceMatrix.needsUpdate = iOvenO.instanceMatrix.needsUpdate = true;
      }
      var hotCol = K.color('#FF2D55'), warmCol = K.color('#FF8A2B');

      function stepAll(dt, live) {
        clock += dt; sndT -= dt;
        var i;
        if (MAP.tilt) {
          tiltA += dt * (live ? 0.33 : 0.15);
          tiltX = Math.sin(tiltA); tiltZ = Math.sin(tiltA * 0.63 + 1.2) * 0.8;
          root.rotation.z = -tiltX * 0.04; root.rotation.x = tiltZ * 0.035;
        }
        root.updateMatrixWorld();
        for (i = 0; i < balls.length; i++) {
          var b = balls[i];
          control(b, dt, live);
          if (b.emoT > 0) { b.emoT -= dt; if (b.emoT <= 0) b.emo = null; }
        }
        if (live) { clashes(); eatAll(dt); ovenCheck(); }
        render(dt);
        fx.update(dt);
      }

      /* ---------------- камера ---------------- */
      var PITCH = 0.98, camC = new V3(0, 0, 0), camAsp = 0, camD = 40;
      // самая высокая точка — желейка на огромном коме у дальнего борта; всё это должно помещаться в кадр
      var FIT = [];
      [-1, 1].forEach(function (s) {
        FIT.push([s * (HX + 3.4), 1, 0], [s * (HX + 0.7), 0, HZ + 0.7], [s * (HX - 1), 0.5, -HZ], [s * (HX - 2.9), 8.1, -HZ + 2.9], [s * (HX - 2.9), 8.1, HZ - 2.9]);
      });
      function place(dist, z) { camC.z = z; camera.position.set(0, Math.sin(PITCH) * dist, z + Math.cos(PITCH) * dist); camera.lookAt(camC); camera.updateMatrixWorld(); }
      function fits() {
        for (var i = 0; i < FIT.length; i++) { _v.set(FIT[i][0], FIT[i][1], FIT[i][2]).project(camera); if (Math.abs(_v.x) > 0.97 || _v.y > 0.88 || _v.y < -0.9) return false; }
        return true;
      }
      function camUpdate() {
        var asp = camera.aspect || 16 / 9;
        if (Math.abs(asp - camAsp) < 0.001) return;
        camAsp = asp;
        // на узком и широком окне кадрируем полосу 16:9, где живут подписи и таймер
        var fov = camera.fov, band = Math.min(1, asp / (16 / 9));
        camera.aspect = 16 / 9; camera.updateProjectionMatrix();
        var found = false;
        for (var d = 24; d < 90 && !found; d += 0.4) for (var z = 1.5; z > -5; z -= 0.25) { place(d, z); if (fits()) { camD = d; found = true; break; } }
        camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix();
        place(camD / band, camC.z);
      }

      function standings() {
        var list = balls.slice().sort(function (a, b) { return (b.p.score - a.p.score) || (b.best - a.best) || (b.m - a.m); });
        var groups = [];
        list.forEach(function (b) {
          var g = groups[groups.length - 1], h = g && g[0].data.ball;
          if (h && h.p.score === b.p.score && Math.abs(h.best - b.best) < 0.05 && Math.abs(h.m - b.m) < 0.05) g.push(b.p); else groups.push([b.p]);
        });
        return groups;
      }

      /* ---------------- 2D поверх ---------------- */
      function proj(x, y, z) { _v.set(x, y, z).applyMatrix4(root.matrixWorld); return T3.project(_v); }
      function draw(ctx) {
        var D = G.draw, i, b, pr, tags = [], t = G.time || 0;
        if (MAP.tilt && !over) {   // куда сейчас клонится доска
          D.panel(ctx, 690, 846, 220, 40, { r: 12, fill: '#FFF8E7', lw: 3, shadow: false });
          D.text(ctx, 'Уклон', 750, 867, { size: 24, font: 'hand' });
          ctx.save(); ctx.translate(845, 866); ctx.rotate(Math.atan2(tiltZ, tiltX));
          var al = 14 + 20 * Math.min(1, Math.hypot(tiltX, tiltZ));
          ctx.beginPath(); ctx.moveTo(-al, -5); ctx.lineTo(al - 12, -5); ctx.lineTo(al - 12, -13); ctx.lineTo(al + 4, 0); ctx.lineTo(al - 12, 13); ctx.lineTo(al - 12, 5); ctx.lineTo(-al, 5); ctx.closePath();
          ctx.fillStyle = '#FF8A2B'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke(); ctx.restore();
        }
        ctx.font = '21px Pangolin, cursive';
        for (i = 0; i < balls.length; i++) {
          b = balls[i];
          b.J.top(_v); _v.applyMatrix4(root.matrixWorld); pr = T3.project(_v); if (pr.visible === false) continue;
          tags.push({ b: b, x: pr.x, y: Math.max(138, pr.y - 2), w: Math.max(70, ctx.measureText(b.p.name).width + 16), h: 52 });
        }
        K.declutter(tags, { gap: 2 });
        for (i = 0; i < ovens.length; i++) {
          var o = ovens[i];
          pr = proj(o.x, 3.2, o.z); if (pr.visible === false) continue;
          var ox = clamp(pr.x, 70, 1530), oy = clamp(pr.y, 112, 860), pulse = hot ? 1 + Math.sin(t * 10) * 0.08 : 1;
          D.panel(ctx, ox - 52 * pulse, oy - 18 * pulse, 104 * pulse, 36 * pulse, { r: 12, fill: hot ? '#D7263D' : '#FFF8E7', lw: 3 });
          D.text(ctx, hot ? 'ПЕЧЬ ×2' : 'ПЕЧЬ', ox, oy + 1, { size: 20, color: hot ? '#FFFFFF' : G.INK });
        }
        for (i = 0; i < tags.length; i++) {
          b = tags[i].b;
          var x = tags[i].x + tags[i].dx, y = tags[i].y + tags[i].dy;
          D.text(ctx, b.p.name, x, y - 37, { size: 21, font: 'hand', color: '#FFFFFF', outline: 6, outlineColor: darker(b.p.color, 0.45) });
          // очки и сколько стоит ком прямо сейчас
          var val = b.m >= MIN_BAKE ? '+' + worth(b.m, hot) : '';
          ctx.font = '19px "Dela Gothic One", sans-serif';
          var s1 = String(b.p.score), w1 = ctx.measureText(s1).width + 18, w2 = val ? ctx.measureText(val).width + 18 : 0, wx = x - (w1 + w2 + (val ? 3 : 0)) / 2;
          D.panel(ctx, wx, y - 24, w1, 26, { r: 9, fill: '#FFF8E7', lw: 3, shadow: false });
          D.text(ctx, s1, wx + w1 / 2, y - 11, { size: 19 });
          if (val) {
            D.panel(ctx, wx + w1 + 3, y - 24, w2, 26, { r: 9, fill: b.m >= 30 ? '#FF8A2B' : G.BUTTER, lw: 3, shadow: false });
            D.text(ctx, val, wx + w1 + 3 + w2 / 2, y - 11, { size: 19 });
          }
          if (b.emo) {
            ctx.font = '22px Pangolin, cursive';
            var tw = ctx.measureText(b.emo).width + 22, ey = y - 66;
            ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x - tw / 2, ey - 16, tw, 32, 14); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
            D.text(ctx, b.emo, x, ey, { size: 22, font: 'hand' });
          }
        }
      }

      return {
        start: function () {
          var n = G.players.length, turn = rnd(0, TAU);
          G.players.forEach(function (p, i) {
            p.score = 0;
            var a = turn + i / n * TAU;
            var col = K.color(p.color || '#FF4F79');
            var b = {
              p: p, x: n === 2 ? (i ? 1 : -1) * HX * 0.45 : Math.cos(a) * HX * 0.62, z: n === 2 ? 0 : Math.sin(a) * HZ * 0.62,
              vx: 0, vz: 0, q: new THREE.Quaternion().setFromEuler(_e.set(rnd(0, 6), rnd(0, 6), rnd(0, 6))), m: 0, r: R0, stuck: [], slot: 0, grow: 1, tier: 0,
              state: 'ride', st: 0, struck: {}, facing: 0, cdA: 0, cdB: 1, dashT: 0, inv: 0, stun: 0, hidden: 0, hop: 0, step: 0,
              best: 0, baked: 0, think: rnd(0, 0.4), mode: 'eat', tx: 0, tz: 0, err: 0, want: 20, emo: null, emoT: 0,
              col: col, tint: K.color('#FFE9C0').clone().lerp(col, 0.46),
            };
            b.facing = Math.atan2(-b.x, -b.z);
            b.j = { x: b.x, z: b.z, y: 0, vx: 0, vz: 0, vy: 0 };
            b.J = K.jelly(p.look, { r: 0.98, facing: b.facing }); root.add(b.J.group);
            b.J.group.traverse(function (o) { o.castShadow = false; });   // пятно-тень у желе своё: так меньше вызовов
            newPlan(b);
            p.data.ball = b; balls.push(b);
          });
          items.forEach(function (it) { if (it.k !== CRUMB) placeItem(it, false); });
          camUpdate(); stepAll(0, false);
          balls.forEach(function (b) { b.J.spawn(); });
        },

        update: function (dt) {
          if (!greeted) {
            greeted = true;
            balls.forEach(function (b) { b.J.lookAt(null); });
            setStatus('Катай тесто — и в печь!', 2.8);
            G.sfx('whistle', { vol: 0.45 });
          }
          if (!hot && G.left <= HOT) { hot = true; setStatus('Печь раскалилась: всё вдвойне!', 3); G.sfx('sizzle', { vol: 0.7 }); G.sfx('fanfare', { vol: 0.4, pitch: 1.2 }); G.shake(6); }
          if (hot && G.left <= 5.5 && !this.warned) { this.warned = true; setStatus('Скорее в печь — сырое не считается!', 4); G.sfx('tick', { vol: 0.8 }); }
          var was = balls.map(function (b) { return b.baked; });
          stepAll(dt, true);
          balls.forEach(function (b, i) { if (b.baked !== was[i]) newPlan(b); });
          camUpdate();
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
        },

        idle: function (dt) {
          stepAll(dt, false);
          camUpdate();
          celebT -= dt;
          balls.forEach(function (b) {
            if (!over) b.J.lookAt(camera.position);
            else if (winners.indexOf(b.p) >= 0 && celebT <= 0) b.J.celebrate();
          });
          if (over && celebT <= 0) {
            celebT = 1.2;
            winners.forEach(function (p) { var b = p.data.ball; if (b) fx.burst('confetti', { x: b.j.x, y: b.r * 2 + 3, z: b.j.z }, { n: 26, colors: [p.color || '#FF4F79', '#FFFFFF', '#FFD23F'] }); });
          }
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
        },

        bot: bot,

        timeUp: function () {
          over = true; celebT = 0.2; setStatus('');
          var g = standings(); winners = g[0];
          G.finish(g);
        },

        draw: draw,

        destroy: function () {
          try { fx.dispose(); } catch (e) { /* */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          K.dispose(scene);
          own.forEach(function (x) { try { x.dispose(); } catch (e) { /* */ } });
          G.players.forEach(function (p) { if (p.data) p.data.ball = null; });
          balls.length = 0; items.length = 0; buns.length = 0;
        },
      };
    },
  });
})();
