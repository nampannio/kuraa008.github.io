/* ЖЕЛЕЙКИ — 3D-мини-игра «Пирожковый переполох» (id 'pies').
   2.5D: играется как 2D-игра сверху (движение по плоскости XZ), но желейки, печь, пирожки и тарелки — объёмные.
   Камера неподвижная, сверху под углом ~57°, вся пекарня видна целиком.
   Печь в центре выстреливает горячие пирожки (вишня, капуста, яблоко). Подбери (просто пробеги), неси стопкой до 3 штук
   на голове (чем больше — тем медленнее) и положи на свою тарелку: очко за пирожок.
   Б — шлепок: соседу рядом — его стопка рассыпается; если рядом никого — бросаешь верхний пирожок вперёд
   (так можно закинуть пирожок на свою тарелку издалека, а подгоревший — подкинуть на чужую: там он отнимет очко).
   А — прыжок (через скалку, на прилавки). Золотой пирожок ×3 раз в ~15 с. Подгоревший на тарелке — −1 и дым.
   Чужая тарелка: постой у неё — медленно утащишь верхний пирожок (хозяин рядом — не дадут).
   Карты (G.map): 'bakery' Пекарня — катится скалка; 'fair' Ярмарка — прилавки и кот-воришка; 'wet' Скользкий пол — всё скользит, скалка и кот.
   Договор — SPEC.md, «3D-игры». API набора — шапка js/kit3d.js. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = {
    bakery: { name: 'Пекарня', w: 34, d: 20, rug: 'bakery', slip: false, pin: true, cat: false, items: [] },
    fair: { name: 'Ярмарка', w: 36, d: 21, rug: 'fair', slip: false, pin: false, cat: true,
      items: [['stall', -7, -4, 0], ['stall', 7, -4, 1], ['stall', -7, 4, 2], ['stall', 7, 4, 3]] },
    wet: { name: 'Скользкий пол', w: 34, d: 20, rug: 'wet', slip: true, pin: true, cat: true, items: [],
      puddles: [[-8, -4.5, 2.2], [9, 3.5, 2.6], [-4, 5.5, 1.6], [5, -6, 1.8], [-13, 2, 1.5], [13.5, -3, 1.4]] },
  };
  var MAP_LIST = ['bakery', 'fair', 'wet'];

  var SPEED = 8.4, SPF = [1, 0.9, 0.8, 0.7], MAXSTACK = 3, JUMP = 11.5;
  var PLATE_R = 1.75, DEP_R = 2.0, GUARD_R = 2.9, STEAL_T = 1.6;
  var SLAP_R = 2.35, SLAP_CD = 0.55, STUN = 0.55, PICK_R = 1.25;
  var BURNT_P = 0.13, GOLD_EVERY = 15, MAXI = 240, MAXPUFF = 150;
  var GRAV = -22, PSC = 1.3, STK = 0.46;
  var T_NORMAL = 0, T_GOLD = 1, T_BURNT = 2;
  var VAL = [1, 3, 0];
  var FILL_NAMES = ['вишня', 'капуста', 'яблоко'];
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function angDiff(a, b) { var d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function darker(hex, k) {
    var h = String(hex || '#888888').replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16) || 0, r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = r * (1 - k) + 43 * k; g = g * (1 - k) + 26 * k; b = b * (1 - k) + 61 * k;
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }

  ZH.registerGame({
    id: 'pies', dim: '3d',
    name: 'Пирожковый переполох',
    goal: 'Печь стреляет пирожками! Собирай их стопкой на голове и неси на свою тарелку. Больше пирожков — победа, поровну — кто успел раньше.',
    controls: 'Джойстик — бег · «Прыжок» — через скалку · «Шлепок» — выбить пирожки у соседа или бросить верхний. Золотой = 3, горелый на тарелке = −1. Постой у чужой тарелки — стащишь пирожок.',
    pad: { layout: 'move', a: 'Прыжок', b: 'Шлепок' },
    time: 75, elimination: false, showScores: true,
    maps: MAP_LIST.map(function (id) { return { id: id, name: MAPS[id].name }; }),

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.6 : G.level;
      var MAP = MAPS[G.map] || MAPS[MAP_LIST[0]];
      // при 5–8 участниках арена чуть больше и прилавки/лужи раздвинуты; при 7–8 — ещё два прилавка симметрично
      var R = G.roomy || 1, KS = 1 + (R - 1) * 0.5;
      if (R > 1) {
        var extra = R > 1.3 ? (MAP.items.length ? [['stall', -9, 0, 1], ['stall', 9, 0, 2]] : [['stall', 0, -5, 1], ['stall', 0, 5, 2]]) : [];
        MAP = Object.assign({}, MAP, { w: MAP.w * KS, d: MAP.d * KS,
          items: MAP.items.map(function (it) { return [it[0], it[1] * KS, it[2] * KS, it[3]]; }).concat(extra.map(function (it) { return [it[0], it[1] * KS, it[2] * KS, it[3]]; })),
          puddles: MAP.puddles && MAP.puddles.map(function (q) { return [q[0] * KS, q[1] * KS, q[2]]; }) });
      }
      var AW = MAP.w, AD = MAP.d, HX = AW / 2, HZ = AD / 2;
      var SLIP = !!MAP.slip;
      var own = [];   // свои геометрии/материалы/текстуры вне сцены — освободить в destroy
      function keep(x) { own.push(x); return x; }

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 6, mapSize: 1024, fog: false, fov: 38 });
      var scene = S.scene, camera = S.camera, lights = S.lights;
      T3.view(scene, camera);

      var under = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), K.mat('#E3C9A2', { rough: 0.95 }));
      under.rotation.x = -PI / 2; under.position.y = -0.03; under.receiveShadow = true; scene.add(under);
      var room = K.kitchenRoom({ w: AW + 16, d: AD + 9.2, h: 16 });
      scene.add(room);

      // коврик-арена: свой рисунок на каждую карту
      function rugTex(kind) {
        var c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * AD / AW);
        var x = c.getContext('2d'), W = c.width, H = c.height, i, j;
        if (kind === 'fair') {
          x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H);
          var cs = 22;
          for (j = 0; j * cs < H; j++) for (i = 0; i * cs < W; i++) {
            if (i % 2 && j % 2) x.fillStyle = '#2EC4B6'; else if (i % 2 || j % 2) x.fillStyle = '#93E0D8'; else continue;
            x.fillRect(i * cs, j * cs, cs, cs);
          }
          x.strokeStyle = '#FFB627'; x.lineWidth = 22; x.strokeRect(11, 11, W - 22, H - 22);
          x.strokeStyle = '#FFFFFF'; x.lineWidth = 4; x.setLineDash([12, 10]); x.strokeRect(26, 26, W - 52, H - 52); x.setLineDash([]);
        } else if (kind === 'wet') {
          x.fillStyle = '#BFE6F2'; x.fillRect(0, 0, W, H);
          x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 3;
          for (i = 0; i <= W; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
          for (j = 0; j <= H; j += 32) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
          x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineCap = 'round';
          for (i = 0; i < 14; i++) { var sx = Math.random() * W, sy = Math.random() * H; x.lineWidth = 3 + Math.random() * 5; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + 26, sy - 18); x.stroke(); }
          x.strokeStyle = '#FFD23F'; x.lineWidth = 18; x.strokeRect(9, 9, W - 18, H - 18);
          x.strokeStyle = '#2B1A3D'; x.lineWidth = 6; x.setLineDash([18, 18]); x.strokeRect(9, 9, W - 18, H - 18); x.setLineDash([]);
        } else {
          x.fillStyle = '#F3D9A4'; x.fillRect(0, 0, W, H);
          for (i = 0; i < 70; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.15 + Math.random() * 0.3) + ')'; x.beginPath(); x.arc(Math.random() * W, Math.random() * H, 3 + Math.random() * 14, 0, TAU); x.fill(); }
          x.strokeStyle = 'rgba(201,139,85,0.35)'; x.lineWidth = 2;
          for (i = 0; i < 12; i++) { var wx = Math.random() * W, wy = Math.random() * H; x.beginPath(); x.moveTo(wx, wy); x.lineTo(wx + 14, wy - 22); x.stroke(); for (j = 0; j < 3; j++) { x.beginPath(); x.ellipse(wx + 5 + j * 4, wy - 8 - j * 6, 3, 6, -0.6, 0, TAU); x.stroke(); } }
          x.strokeStyle = '#D7263D'; x.lineWidth = 12; x.strokeRect(6, 6, W - 12, H - 12);
          x.strokeStyle = '#FFFFFF'; x.lineWidth = 3; x.setLineDash([10, 8]); x.strokeRect(18, 18, W - 36, H - 36); x.setLineDash([]);
        }
        var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        return t;
      }
      var rugT = keep(rugTex(MAP.rug));
      var rugM = keep(K.lit({ map: rugT, roughness: SLIP ? 0.12 : 0.85, metalness: 0 }));
      var rug = new THREE.Mesh(new THREE.PlaneGeometry(AW + 0.8, AD + 0.8), rugM);
      rug.rotation.x = -PI / 2; rug.position.y = 0.012; rug.receiveShadow = true; scene.add(rug);
      // бортик по краю — видно, где кончается арена
      (function () {
        var w = 0.42, h = 0.3, c = MAP.rug === 'wet' ? '#E9EEF2' : '#C98B55';
        scene.add(K.build([
          P(K.rbox(AW + 0.8 + w * 2, h, w, 0.12, 2), c, [0, h / 2, -HZ - 0.4 - w / 2]),
          P(K.rbox(AW + 0.8 + w * 2, h, w, 0.12, 2), c, [0, h / 2, HZ + 0.4 + w / 2]),
          P(K.rbox(w, h, AD + 0.8, 0.12, 2), c, [-HX - 0.4 - w / 2, h / 2, 0]),
          P(K.rbox(w, h, AD + 0.8, 0.12, 2), c, [HX + 0.4 + w / 2, h / 2, 0]),
        ], { outline: 0.035 }));
      })();

      /* ---------------- печь ---------------- */
      var solids = [];
      var OS = 0.85;   // печь пониже, чтобы не закрывала желеек за ней
      var oven = new THREE.Group(); oven.scale.setScalar(OS); scene.add(oven);
      (function () {
        var parts = [
          P(K.rbox(5.8, 0.6, 4.4, 0.2, 2), '#8A5A33', [0, 0.3, 0]),
          P(K.rbox(5.0, 2.6, 3.8, 0.55, 3), '#F3E6D0', [0, 1.9, 0]),
          P(K.rbox(5.12, 0.28, 3.92, 0.12, 2), '#D7263D', [0, 3.15, 0]),
          P(new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, PI / 2), '#F3E6D0', [0, 3.2, 0], null, [2.45, 1.35, 1.8]),
          P(new THREE.CylinderGeometry(0.62, 0.7, 0.5, 20), '#8A5A33', [0, 4.55, 0]),
          P(new THREE.TorusGeometry(0.62, 0.12, 8, 20), '#5C3A1E', [0, 4.8, 0], [PI / 2, 0, 0]),
          // устье печи (тёмная арка) спереди
          P(new THREE.CylinderGeometry(1.0, 1.0, 0.3, 22, 1, false, -PI / 2, PI), '#3A1F1A', [0, 1.75, 1.84], [PI / 2, 0, 0], [1.15, 1, 1]),
          P(K.rbox(2.3, 0.5, 0.3, 0.05, 1), '#3A1F1A', [0, 1.5, 1.84]),
          P(K.rbox(2.9, 0.22, 0.5, 0.08, 2), '#C8553D', [0, 1.2, 1.98]),
          // труба
          P(new THREE.CylinderGeometry(0.42, 0.5, 2.4, 14), '#C8553D', [1.55, 4.3, -0.9]),
          P(K.rbox(1.15, 0.3, 1.15, 0.08, 2), '#8A5A33', [1.55, 5.55, -0.9]),
        ];
        // расписные цветочки на беленой печи
        var FC = ['#FF4F79', '#2EC4B6', '#FFB627', '#9B5DE5'];
        [[-1.75, 2.35], [1.75, 2.35], [-1.9, 1.35], [1.9, 1.35]].forEach(function (f, i) {
          for (var k = 0; k < 5; k++) { var a = k * TAU / 5; parts.push(P(new THREE.SphereGeometry(0.13, 8, 6), FC[i], [f[0] + Math.cos(a) * 0.2, f[1] + Math.sin(a) * 0.2, 1.93], null, [1, 1, 0.4])); }
          parts.push(P(new THREE.SphereGeometry(0.1, 8, 6), '#FFE14D', [f[0], f[1], 1.97], null, [1, 1, 0.5]));
        });
        // поленница слева и лопата справа
        for (var i = 0; i < 5; i++) parts.push(P(new THREE.CylinderGeometry(0.26, 0.26, 1.6, 10), i % 2 ? '#A86E3F' : '#8A5A33', [-3.25 + (i > 2 ? 0.28 : 0) + (i % 3) * 0.0, 0.28 + (i > 2 ? 0.46 : 0), -0.9 + (i % 3) * 0.56 + (i > 2 ? 0.28 : 0)], [0, 0, PI / 2], [1, 1, 1]));
        parts.push(P(K.rbox(0.18, 3.6, 0.18, 0.06, 1), '#C98B55', [2.95, 1.9, 1.0], [0.25, 0, -0.18]));
        parts.push(P(K.rbox(1.0, 1.1, 0.1, 0.12, 2), '#D9A066', [3.27, 0.55, 1.42], [0.25, 0, -0.18]));
        oven.add(K.build(parts, { outline: 0.05 }));
      })();
      solids.push({ min: { x: -2.9 * OS, y: 0, z: -2.2 * OS }, max: { x: 2.9 * OS, y: 4.6 * OS, z: 2.2 * OS }, oven: true });
      // огонь в устье (свой материал — мерцает)
      var fireM = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.5, 0.1), toneMapped: false }));
      var fireBase = new THREE.Color(1, 0.48, 0.1), fireGold = new THREE.Color(1, 0.86, 0.2);
      var fire1 = new THREE.Mesh(keep(new THREE.CircleGeometry(0.88, 20, 0, PI)), fireM); fire1.position.set(0, 1.75, 2.0); fire1.scale.set(1.15, 1, 1); oven.add(fire1);
      var fire2 = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.0, 0.42)), fireM); fire2.position.set(0, 1.55, 2.0); oven.add(fire2);
      var OVEN_TOP = { x: 0, y: 4.75 * OS, z: 0 };

      /* ---------------- препятствия и украшения по картам ---------------- */
      var covers = [];
      function stall(x, z, v) {
        var GOODS = [['#FF3B3B', '#FF3B3B', '#8EDB4F'], ['#FFB627', '#FF6F91'], ['#E0A15E', '#C98B55'], ['#9B5DE5', '#FF4F79', '#2EC4B6']];
        var CL = ['#D7263D', '#4D6BFE', '#FF8A3D', '#9B5DE5'][v % 4];
        var parts = [P(K.rbox(3.6, 1.45, 1.8, 0.18, 3), '#C98B55', [0, 0.72, 0]),
          P(K.rbox(3.8, 0.14, 2.0, 0.06, 2), '#FFFFFF', [0, 1.5, 0]),
          P(K.rbox(3.82, 0.5, 2.02, 0.06, 2), CL, [0, 1.22, 0])];
        for (var i = 0; i < 4; i++) parts.push(P(K.rbox(0.36, 0.52, 2.04, 0.04, 1), '#FFFFFF', [-1.35 + i * 0.9, 1.22, 0]));
        var g = GOODS[v % 4];
        for (i = 0; i < 5; i++) parts.push(P(new THREE.SphereGeometry(0.26, 10, 8), g[i % g.length], [-1.3 + i * 0.62, 1.82, (i % 2 ? 0.35 : -0.35)]));
        var m = K.build(parts, { outline: 0.045 });
        m.position.set(x, 0, z); scene.add(m);
        solids.push({ min: { x: x - 1.85, y: 0, z: z - 0.95 }, max: { x: x + 1.85, y: 1.57, z: z + 0.95 } });
        covers.push({ x: x, z: z });
      }
      MAP.items.forEach(function (it) { if (it[0] === 'stall') stall(it[1], it[2], it[3]); });

      // украшения вне арены
      (function () {
        var parts = [], i;
        function sack(x, z, s, rot) {
          parts.push(P(new THREE.SphereGeometry(1, 14, 10), '#EFE3C8', [x, 0.75 * s, z], [0, rot, 0], [0.8 * s, 0.85 * s, 0.65 * s]));
          parts.push(P(new THREE.CylinderGeometry(0.25 * s, 0.4 * s, 0.5 * s, 10), '#EFE3C8', [x, 1.65 * s, z]));
          parts.push(P(new THREE.TorusGeometry(0.28 * s, 0.06 * s, 6, 14), '#C8553D', [x, 1.5 * s, z], [PI / 2, 0, 0]));
          parts.push(P(K.rbox(0.7 * s, 0.4 * s, 0.05, 0.05, 1), '#4D6BFE', [x + Math.sin(rot) * 0.5 * s, 0.8 * s, z + Math.cos(rot) * 0.52 * s], [0, rot, 0]));
        }
        if (MAP.rug === 'bakery') {
          sack(-HX - 2.6, -HZ + 2.2, 1.1, 0.5); sack(-HX - 2.3, -HZ + 4.6, 0.9, 0.9); sack(HX + 2.6, HZ - 2.5, 1.1, -0.6); sack(HX + 2.4, -HZ + 3.0, 0.95, -0.3);
          // стеллаж с хлебом слева
          var rx = -HX - 3.2, rz = 2.6;
          parts.push(P(K.rbox(1.6, 0.16, 4.4, 0.05, 1), '#C98B55', [rx, 1.0, rz]), P(K.rbox(1.6, 0.16, 4.4, 0.05, 1), '#C98B55', [rx, 2.2, rz]));
          for (i = 0; i < 4; i++) parts.push(P(K.rbox(0.14, 2.6, 0.14, 0.04, 1), '#8A5A33', [rx + (i % 2 ? 0.7 : -0.7), 1.3, rz + (i > 1 ? 2.1 : -2.1)]));
          for (i = 0; i < 4; i++) parts.push(P(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.22, 1.1, 4, 10) : new THREE.CylinderGeometry(0.22, 0.22, 1.5, 10), '#D9A066', [rx, 1.32, rz - 1.5 + i * 1.0], [PI / 2, 0, 0.1 * i]));
          for (i = 0; i < 5; i++) parts.push(P(new THREE.SphereGeometry(0.34, 12, 8), i % 2 ? '#E0A15E' : '#C98B55', [rx + (i % 2 ? 0.25 : -0.25), 2.55, rz - 1.6 + i * 0.8], null, [1, 0.7, 1]));
        } else if (MAP.rug === 'fair') {
          // гирлянда флажков над задним краем и ящики с яблоками по бокам
          var FL = ['#FF4F79', '#FFB627', '#2EC4B6', '#9B5DE5', '#4D6BFE', '#8EDB4F'];
          for (i = 0; i < 18; i++) {
            var fx0 = -HX - 1 + i * (AW + 2) / 17, sag = Math.sin(i / 17 * PI) * 0.9;
            parts.push(P(new THREE.ConeGeometry(0.42, 0.9, 3), FL[i % FL.length], [fx0, 4.4 - sag, -HZ - 1.6], [PI, 0, 0], [1, 1, 0.25]));
          }
          parts.push(P(new THREE.CylinderGeometry(0.04, 0.04, AW + 3, 6), '#5C3A1E', [0, 4.85, -HZ - 1.6], [0, 0, PI / 2]));
          [[-HX - 2.6, -3], [-HX - 2.6, 3.5], [HX + 2.6, -2], [HX + 2.6, 4]].forEach(function (c, k) {
            parts.push(P(K.rbox(2.0, 1.0, 1.6, 0.1, 2), '#D9A066', [c[0], 0.5, c[1]]));
            for (var q = 0; q < 6; q++) parts.push(P(new THREE.SphereGeometry(0.3, 10, 8), k % 2 ? '#8EDB4F' : '#FF3B3B', [c[0] - 0.55 + (q % 3) * 0.55, 1.12, c[1] + (q > 2 ? 0.35 : -0.35)]));
          });
        } else {
          // ведро со шваброй и знак «мокрый пол»
          var bx = -HX - 2.6, bz = -3;
          parts.push(P(new THREE.CylinderGeometry(0.9, 0.7, 1.4, 18, 1, true), '#4D6BFE', [bx, 0.7, bz]));
          parts.push(P(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 18), '#BFE6F2', [bx, 1.2, bz]));
          parts.push(P(new THREE.TorusGeometry(0.9, 0.06, 6, 20), '#2B1A3D', [bx, 1.4, bz], [PI / 2, 0, 0]));
          parts.push(P(K.rbox(0.14, 4.2, 0.14, 0.05, 1), '#C98B55', [bx + 0.3, 2.3, bz], [0, 0, -0.2]));
          for (i = 0; i < 8; i++) parts.push(P(new THREE.SphereGeometry(0.22, 8, 6), '#FFFFFF', [bx + rnd(-0.6, 0.6), 1.35 + rnd(0, 0.2), bz + rnd(-0.6, 0.6)]));
          var sx2 = HX + 2.4, sz2 = 3;
          parts.push(P(K.rbox(1.2, 2.0, 0.1, 0.06, 1), '#FFD23F', [sx2, 1.0, sz2 + 0.35], [-0.25, 0, 0]));
          parts.push(P(K.rbox(1.2, 2.0, 0.1, 0.06, 1), '#FFD23F', [sx2, 1.0, sz2 - 0.35], [0.25, 0, 0]));
          parts.push(P(new THREE.ConeGeometry(0.36, 0.6, 3), '#2B1A3D', [sx2, 1.15, sz2 + 0.62], [-PI / 2 - 0.25, 0, 0], [1, 1, 0.15]));
          parts.push(P(K.rbox(1.3, 0.16, 1.4, 0.05, 1), '#8A5A33', [HX + 2.6, 0.08, -4]));
          for (i = 0; i < 3; i++) parts.push(P(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 12), ['#FF6F91', '#2EC4B6', '#FFB627'][i], [HX + 2.2 + i * 0.4, 0.5, -4 + (i - 1) * 0.35]));
        }
        if (parts.length) scene.add(K.build(parts, { outline: 0.045 }));
      })();
      // лужи на скользком полу (украшение + ещё скользче)
      var puddles = MAP.puddles || [];
      var pudM = null;
      if (puddles.length) {
        pudM = keep(K.lit({ color: K.color('#8FD3FF'), transparent: true, opacity: 0.5, roughness: 0.02, metalness: 0.1, depthWrite: false }));
        var pudG = keep(new THREE.CircleGeometry(1, 28));
        puddles.forEach(function (q, i) {
          var m = new THREE.Mesh(pudG, pudM); m.rotation.x = -PI / 2; m.position.set(q[0], 0.02, q[1]);
          m.scale.set(q[2], q[2] * (0.7 + (i % 3) * 0.12), 1); m.receiveShadow = true; scene.add(m);
        });
      }
      var bounds = { minX: -HX, maxX: HX, minZ: -HZ, maxZ: HZ };

      /* ---------------- пирожки: три InstancedMesh (корочка, начинка в разрезе, обводка) ---------------- */
      var crustGeo = new THREE.SphereGeometry(1, 14, 8), cp = crustGeo.attributes.position, ci;
      for (ci = 0; ci < cp.count; ci++) {
        var vx0 = cp.getX(ci), vy0 = cp.getY(ci), vz0 = cp.getZ(ci);
        var yy = vy0 > 0 ? vy0 * 0.34 : vy0 * 0.1;
        if (vy0 > 0.55 && Math.abs(vz0) < 0.35) yy += Math.max(0, Math.sin(vx0 * 26)) * 0.025;   // защип по шву
        cp.setXYZ(ci, vx0 * 0.6 * (1 - 0.12 * vy0 * vy0), yy + 0.1, vz0 * 0.37);
      }
      crustGeo.computeVertexNormals();
      var olGeo = crustGeo.clone(), op = olGeo.attributes.position, on = olGeo.attributes.normal;
      for (ci = 0; ci < op.count; ci++) op.setXYZ(ci, op.getX(ci) + on.getX(ci) * 0.045, op.getY(ci) + on.getY(ci) * 0.045, op.getZ(ci) + on.getZ(ci) * 0.045);
      var fillGeo = new THREE.SphereGeometry(1, 10, 5); fillGeo.scale(0.34, 0.08, 0.1); fillGeo.translate(0, 0.43, 0);
      var crustMat = K.lit({ roughness: 0.32, metalness: 0 });   // блестит, как смазанный яйцом
      var fillMat = K.lit({ roughness: 0.25, metalness: 0 });
      var olMat = new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), side: THREE.BackSide });
      function imesh(geo, mt, shadow) {
        var m = new THREE.InstancedMesh(geo, mt, MAXI);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXI * 3), 3);
        m.count = 0; m.frustumCulled = false; m.castShadow = !!shadow; m.receiveShadow = false;
        scene.add(m); return m;
      }
      var iCrust = imesh(crustGeo, crustMat, true), iFill = imesh(fillGeo, fillMat, false), iOl = imesh(olGeo, olMat, false);
      var CRUST = [K.color('#E8A85A'), K.color('#FFD23F'), K.color('#4A2E22')];
      var FILLC = [K.color('#D2143A'), K.color('#7BCB5A'), K.color('#FFC23C')];
      var FILL_GOLD = K.color('#FFF3B0'), FILL_BURNT = K.color('#1E1010'), WHITE_C = new THREE.Color(1, 1, 1);
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s3 = new V3(), _p3 = new V3();
      var nI = 0;
      function inst(x, y, z, yaw, tx, tz, sc, type, kind) {
        if (nI >= MAXI) return;
        _e.set(tx, yaw, tz, 'YXZ'); _q.setFromEuler(_e);
        sc *= PSC;
        _m4.compose(_p3.set(x, y, z), _q, _s3.set(sc, sc, sc));
        iCrust.setMatrixAt(nI, _m4); iFill.setMatrixAt(nI, _m4); iOl.setMatrixAt(nI, _m4);
        iCrust.setColorAt(nI, CRUST[type]); iFill.setColorAt(nI, type === T_BURNT ? FILL_BURNT : (type === T_GOLD ? FILL_GOLD : FILLC[kind]));
        iOl.setColorAt(nI, WHITE_C);
        nI++;
      }
      function flushInst() {
        iCrust.count = iFill.count = iOl.count = nI;
        iCrust.instanceMatrix.needsUpdate = iFill.instanceMatrix.needsUpdate = iOl.instanceMatrix.needsUpdate = true;
        iCrust.instanceColor.needsUpdate = iFill.instanceColor.needsUpdate = iOl.instanceColor.needsUpdate = true;
      }

      // сияние под золотым пирожком
      var glowC = document.createElement('canvas'); glowC.width = glowC.height = 64;
      (function () { var x = glowC.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,230,120,0.95)'); g.addColorStop(0.5, 'rgba(255,200,60,0.45)'); g.addColorStop(1, 'rgba(255,200,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); })();
      var glowT = keep(new THREE.CanvasTexture(glowC));
      var glowM = keep(new THREE.MeshBasicMaterial({ map: glowT, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
      var glowG = keep(new THREE.PlaneGeometry(3.2, 3.2)); glowG.rotateX(-PI / 2);
      var glows = [];
      for (ci = 0; ci < 3; ci++) { var gm = new THREE.Mesh(glowG, glowM); gm.visible = false; gm.renderOrder = 1; scene.add(gm); glows.push(gm); }

      /* ---------------- пар, дым, мука: пул шариков в одном InstancedMesh ---------------- */
      var puffGeo = new THREE.IcosahedronGeometry(1, 1);
      var puffMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
      var iPuff = new THREE.InstancedMesh(puffGeo, puffMat, MAXPUFF);
      iPuff.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      iPuff.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXPUFF * 3), 3);
      iPuff.count = 0; iPuff.frustumCulled = false; iPuff.renderOrder = 2; scene.add(iPuff);
      var puffs = [], puffI = 0;
      for (ci = 0; ci < MAXPUFF; ci++) puffs.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, max: 1, s: 0.3, c: null });
      var C_STEAM = new THREE.Color(1, 1, 1), C_SMOKE = K.color('#5E5560'), C_FLOUR = K.color('#FFF4E2'), C_GOLDP = K.color('#FFE680'), C_SOAP = K.color('#DDF6FF');
      function puff(x, y, z, s, col, vy, spread, life) {
        var q = puffs[puffI]; puffI = (puffI + 1) % MAXPUFF;
        q.on = true; q.x = x; q.y = y; q.z = z; q.t = 0; q.max = life || 1.1; q.s = s; q.c = col;
        q.vx = rnd(-1, 1) * (spread || 0.3); q.vz = rnd(-1, 1) * (spread || 0.3); q.vy = vy == null ? 1.3 : vy;
      }
      function updatePuffs(dt) {
        var n = 0;
        for (var i = 0; i < MAXPUFF; i++) {
          var q = puffs[i]; if (!q.on) continue;
          q.t += dt; if (q.t >= q.max) { q.on = false; continue; }
          q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vy *= Math.exp(-0.6 * dt);
          var k = q.t / q.max, s = q.s * (0.45 + k * 0.9) * (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
          _m4.compose(_p3.set(q.x, q.y, q.z), _q.identity(), _s3.set(s, s, s));
          iPuff.setMatrixAt(n, _m4); iPuff.setColorAt(n, q.c); n++;
        }
        iPuff.count = n; iPuff.instanceMatrix.needsUpdate = true; if (iPuff.instanceColor) iPuff.instanceColor.needsUpdate = true;
      }

      var fx = K.fx(scene, { groundAt: function () { return 0; }, max: 220 });

      /* ---------------- тарелки игроков ---------------- */
      var plates = [], plateProto = keep(K.plate(1.75));
      var ringGeo = keep(new THREE.RingGeometry(1.9, 2.25, 36)); ringGeo.rotateX(-PI / 2);
      // места пирожков в горке на тарелке (16 видимых)
      var SLOTS = [];
      (function () {
        SLOTS.push({ x: 0, y: 0, z: 0, yaw: 0.3 });
        var i;
        for (i = 0; i < 6; i++) { var a = i * TAU / 6; SLOTS.push({ x: Math.cos(a) * 0.95, y: 0.02, z: Math.sin(a) * 0.95, yaw: -a + PI / 2 }); }
        for (i = 0; i < 5; i++) { a = i * TAU / 5 + 0.4; SLOTS.push({ x: Math.cos(a) * 0.52, y: 0.38, z: Math.sin(a) * 0.52, yaw: -a + PI / 2 + 0.3 }); }
        for (i = 0; i < 3; i++) { a = i * TAU / 3 + 1; SLOTS.push({ x: Math.cos(a) * 0.28, y: 0.74, z: Math.sin(a) * 0.28, yaw: -a }); }
        SLOTS.push({ x: 0, y: 1.08, z: 0, yaw: 1.2 });
      })();
      function platePos(i, n) {
        var a = PI + i * TAU / n, rx = HX - 2.3, rz = HZ - 2.1;
        return { x: Math.cos(a) * rx, z: Math.sin(a) * rz };
      }
      function makePlate(p, i, n) {
        var pp = platePos(i, n);
        var m = new THREE.Mesh(plateProto.geometry, plateProto.material); m.castShadow = m.receiveShadow = true;
        m.add(new THREE.Mesh(plateProto.children[0].geometry, plateProto.children[0].material));
        m.position.set(pp.x, 0.02, pp.z); scene.add(m);
        var rm = keep(new THREE.MeshBasicMaterial({ color: K.color(p.color || '#FF4F79'), transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
        var ring = new THREE.Mesh(ringGeo, rm); ring.position.set(pp.x, 0.03, pp.z); ring.renderOrder = -1; scene.add(ring);
        // флажок с цветом игрока за тарелкой
        var side = pp.x > 0.5 ? 1 : (pp.x < -0.5 ? -1 : 1);
        var fx0 = pp.x - side * 0.9, fz0 = pp.z - 2.05;
        var flag = K.build([P(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), '#F3DEB0', [0, 1.3, 0]),
          P(K.rbox(1.1, 0.7, 0.07, 0.06, 1), p.color || '#FF4F79', [0.58, 2.25, 0]),
          P(new THREE.SphereGeometry(0.11, 8, 6), '#FFD23F', [0, 2.64, 0])], { outline: 0.03 });
        flag.position.set(fx0, 0, fz0); flag.rotation.y = 0.35; scene.add(flag);
        var pl = { owner: p, x: pp.x, z: pp.z, fx: fx0, fz: fz0, items: [], pend: 0, stealBy: null, stealK: 0, catK: 0, flash: 0, bump: 0, ring: ring, flag: flag, rm: rm, warnT: 0, side: side, guarded: 0 };
        plates.push(pl);
        return pl;
      }
      function plateSum(pl) { var s = 0; for (var i = 0; i < pl.items.length; i++) s += VAL[pl.items[i].t]; return s; }
      function recalc(p) { var d = p.data, was = p.score; p.score = (d.plate ? plateSum(d.plate) : 0) + (d.adj || 0); if (p.score !== was) d.scoreT = G.time; }

      /* ---------------- камера: неподвижный угол ---------------- */
      var PITCH = 1.0, camC = new V3(0, 0, 0.9), cam = { dist: 34, trauma: 0 };
      function camUpdate(dt, snap) {
        var tf = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9;
        // HUD партии вписан в полосу 16:9 — на узком экране по вертикали считаем по ней
        var want = Math.max((HX + 1.6) / (tf * asp), (HZ * 0.86 + 4.4) / (tf * Math.min(1, asp / (16 / 9))));
        cam.dist += (want - cam.dist) * (snap ? 1 : 1 - Math.exp(-2 * dt));
        camera.position.set(camC.x, Math.sin(PITCH) * cam.dist, camC.z + Math.cos(PITCH) * cam.dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.5, t = performance.now() / 1000;
          camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * s * 0.5;
          camera.position.z += (Math.sin(t * 59 + 1) + Math.sin(t * 37)) * s * 0.5;
          cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        }
        camera.lookAt(camC);
      }
      if (lights) lights.follow(new V3(0, 0, 0));

      /* ---------------- состояние ---------------- */
      G.piesState = function () { return { pies: pies, plates: plates, cat: cat, pin: pin }; };   // для прогонов
      var dbg = G.piesDbg = { shots: 0, picks: 0, dep: 0, depGold: 0, burntDep: 0, slaps: 0, tosses: 0, steals: 0, pinHits: 0, catSteals: 0, catSlaps: 0, gold: 0, lost: 0, jumps: 0 };
      var pies = [], piePool = [];
      var bodies = [], over = false, greeted = false, warned = false, lastStatus = '', statusT = 0, celebT = 0, sndT = 0, pickSndT = 0;
      var ovenT = 0.6, ovenWind = -1, goldT = 9, goldWind = -1, nextGold = false, ovenPuffT = 0, volley = 0, finalGold = false;
      var _v = new V3(), _v2 = new V3();

      function newPie(type, kind) {
        var o = piePool.pop() || {};
        o.type = type; o.kind = kind == null ? (Math.random() * 3) | 0 : kind; o.state = 'floor';
        o.x = o.y = o.z = o.vx = o.vy = o.vz = 0; o.yaw = Math.random() * TAU; o.spin = 0; o.tilt = 0; o.hot = 0; o.age = 0; o.steamT = Math.random() * 0.3;
        o.noP = null; o.noPT = 0; o.thrower = null; o.fromOven = false; o.ground = 0; o.carrier = null;
        o.ax = o.ay = o.az = 0; o.at = 0; o.adur = 0.3; o.toPlate = null; o.toHead = null; o.bonus = false; o.glow = 0;
        pies.push(o); return o;
      }
      function killPie(o) { o.state = 'gone'; }
      function sweepPies() {
        var j = 0;
        for (var i = 0; i < pies.length; i++) { var o = pies[i]; if (o.state === 'gone') { o.carrier = o.toHead = o.toPlate = o.noP = o.thrower = null; piePool.push(o); } else pies[j++] = o; }
        pies.length = j;
      }
      function solidAt(x, z, pad) {
        for (var i = 0; i < solids.length; i++) { var s = solids[i]; if (x > s.min.x - pad && x < s.max.x + pad && z > s.min.z - pad && z < s.max.z + pad) return s; }
        return null;
      }
      function freeSpot(margin) {
        for (var k = 0; k < 20; k++) {
          var x = rnd(-HX + margin, HX - margin), z = rnd(-HZ + margin, HZ - margin), ok = !solidAt(x, z, 0.9);
          for (var i = 0; ok && i < plates.length; i++) if ((plates[i].x - x) * (plates[i].x - x) + (plates[i].z - z) * (plates[i].z - z) < 2.9 * 2.9) ok = false;
          if (ok) return { x: x, z: z };
        }
        return { x: rnd(-HX + 2, -4), z: rnd(-HZ + 2, HZ - 2) };
      }
      // выстрел печи: пирожок летит по дуге в свободную точку
      function shoot(type) {
        var sp = freeSpot(1.4), o = newPie(type), T = type === T_GOLD ? 1.7 : rnd(0.95, 1.35);
        if (type === T_GOLD) { var tries = 0; while (tries++ < 6 && Math.hypot(sp.x, sp.z) > Math.min(HX, HZ) * 1.1) sp = freeSpot(2.5); }
        o.state = 'fly'; o.fromOven = true;
        o.x = OVEN_TOP.x + rnd(-0.3, 0.3); o.y = OVEN_TOP.y; o.z = OVEN_TOP.z + rnd(-0.3, 0.3);
        o.vx = (sp.x - o.x) / T; o.vz = (sp.z - o.z) / T; o.vy = (0.05 - o.y - 0.5 * GRAV * T * T) / T;
        o.spin = rnd(5, 9) * (Math.random() < 0.5 ? -1 : 1); o.hot = 7;
        dbg.shots++;
        for (var i = 0; i < 3; i++) puff(OVEN_TOP.x + rnd(-0.3, 0.3), OVEN_TOP.y + 0.2, OVEN_TOP.z, 0.45, type === T_BURNT ? C_SMOKE : C_STEAM, 2.2, 0.6, 0.9);
        if (type === T_GOLD) { dbg.gold++; G.sfx('fanfare', { vol: 0.35, pitch: 1.3 }); fx.burst('stars', { x: o.x, y: o.y, z: o.z }, { color: '#FFD23F', n: 8, power: 0.8 }); }
        else if (sndT <= 0) { G.sfx('pop', { vol: 0.3, pitch: 0.7 + Math.random() * 0.3 }); sndT = 0.08; }
        return o;
      }

      /* ---------------- скалка ---------------- */
      var pin = { state: 'off', t: 0, next: rnd(10, 13), x: 0, z: 0, rot: 0, sp: 8.5, hitSet: [] };
      var pinMesh = null, pinWarn = null, pinWarnM = null, pinWarnT = null;
      if (MAP.pin) {
        pinMesh = K.build([
          P(new THREE.CylinderGeometry(0.62, 0.62, 4.8, 22), '#E9C38E', [0, 0, 0], [0, 0, PI / 2]),
          P(new THREE.CylinderGeometry(0.64, 0.64, 0.12, 22), '#D9A066', [-1.2, 0, 0], [0, 0, PI / 2]),
          P(new THREE.CylinderGeometry(0.64, 0.64, 0.12, 22), '#D9A066', [1.2, 0, 0], [0, 0, PI / 2]),
          P(new THREE.CylinderGeometry(0.2, 0.22, 1.1, 12), '#C98B55', [-2.95, 0, 0], [0, 0, PI / 2]),
          P(new THREE.CylinderGeometry(0.2, 0.22, 1.1, 12), '#C98B55', [2.95, 0, 0], [0, 0, PI / 2]),
          P(new THREE.SphereGeometry(0.3, 12, 8), '#D7263D', [-3.6, 0, 0]),
          P(new THREE.SphereGeometry(0.3, 12, 8), '#D7263D', [3.6, 0, 0]),
          P(K.rbox(0.3, 0.06, 1.24, 0.02, 1), '#FFF4E2', [0.4, 0.6, 0]),
        ], { outline: 0.045 });
        pinMesh.visible = false; scene.add(pinMesh);
        var wc = document.createElement('canvas'); wc.width = 64; wc.height = 256;
        (function () {
          var x = wc.getContext('2d'); x.fillStyle = 'rgba(215,38,61,0.35)'; x.fillRect(0, 0, 64, 256);
          x.fillStyle = 'rgba(255,255,255,0.85)';
          for (var k = 0; k < 4; k++) { var y0 = 20 + k * 64; x.beginPath(); x.moveTo(10, y0); x.lineTo(32, y0 + 26); x.lineTo(54, y0); x.lineTo(54, y0 + 14); x.lineTo(32, y0 + 40); x.lineTo(10, y0 + 14); x.closePath(); x.fill(); }
        })();
        pinWarnT = keep(new THREE.CanvasTexture(wc)); pinWarnT.wrapT = THREE.RepeatWrapping; pinWarnT.repeat.set(1, AD / 6);
        pinWarnM = keep(new THREE.MeshBasicMaterial({ map: pinWarnT, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
        pinWarn = new THREE.Mesh(keep(new THREE.PlaneGeometry(6.4, AD + 0.6)), pinWarnM);
        pinWarn.rotation.x = -PI / 2; pinWarn.position.y = 0.035; pinWarn.visible = false; pinWarn.renderOrder = 0; scene.add(pinWarn);
      }
      function pinStart() {
        var side = Math.random() < 0.5 ? -1 : 1;
        pin.x = side * rnd(5.4, HX - 3.6); pin.z = -HZ - 1.2; pin.state = 'warn'; pin.t = 0; pin.hitSet.length = 0;
        pinWarn.position.x = pin.x; pinWarn.visible = true;
        setStatus('Скалка катится! Прыгай или отходи!', 3);
        G.sfx('whistle', { vol: 0.5 });
      }
      function updatePin(dt, live) {
        if (!pinMesh) return;
        if (pin.state === 'off') {
          if (live) { pin.next -= dt; if (pin.next <= 0 && G.left > 6) pinStart(); }
          return;
        }
        pin.t += dt;
        if (pin.state === 'warn') {
          pinWarnM.opacity = 0.45 + 0.4 * Math.abs(Math.sin(pin.t * 7)); pinWarnT.offset.y -= dt * 1.5;
          if (pin.t >= 1.6) { pin.state = 'roll'; pin.t = 0; pinMesh.visible = true; G.sfx('whoosh', { vol: 0.5, pitch: 0.6 }); }
          return;
        }
        // катится к камере
        pin.z += pin.sp * dt; pin.rot += pin.sp / 0.62 * dt;
        var pop = Math.min(1, pin.t / 0.25);
        pinMesh.position.set(pin.x, 0.62 * pop, pin.z); pinMesh.rotation.set(pin.rot, 0, 0); pinMesh.scale.setScalar(Math.max(0.01, pop));
        pinWarnM.opacity = Math.max(0, pinWarnM.opacity - dt * 0.8); pinWarnT.offset.y -= dt * 1.5;
        if (Math.random() < dt * 14 && pin.z < HZ) puff(pin.x + rnd(-2.4, 2.4), 0.2, pin.z - 0.5, 0.35, C_FLOUR, 0.8, 0.8, 0.7);
        if (live) {
          for (var i = 0; i < G.players.length; i++) {
            var p = G.players[i], d = p.data, b = d.b; if (!b || d.flat > 0) continue;
            if (Math.abs(b.x - pin.x) < 2.4 + 0.75 && Math.abs(b.z - pin.z) < 0.62 + 0.7 && b.y - b.r < 0.75 && pin.hitSet.indexOf(p) < 0) {
              pin.hitSet.push(p); flatten(p);
            }
          }
          for (i = 0; i < pies.length; i++) {
            var o = pies[i]; if (o.state !== 'floor') continue;
            if (Math.abs(o.x - pin.x) < 2.6 && Math.abs(o.z - pin.z) < 0.9) { o.state = 'fly'; o.fromOven = true; o.vx = (o.x < pin.x ? -1 : 1) * rnd(4, 7); o.vy = rnd(5, 7); o.vz = pin.sp * 0.6; o.spin = rnd(-10, 10); }
          }
        }
        if (pin.z > HZ + 7) { pin.state = 'off'; pin.next = rnd(11, 15); pinMesh.visible = false; pinWarn.visible = false; }
      }
      function flatten(p) {
        var d = p.data, b = d.b;
        dbg.pinHits++;
        d.flat = 1.1; d.stun = Math.max(d.stun, 1.1); b.vx = b.vz = 0;
        scatter(p, 0, 1);
        d.J.hit(0.9, 0, 1);
        fx.burst('dust', { x: b.x, y: 0, z: b.z }, { power: 1, n: 10 });
        for (var k = 0; k < 4; k++) puff(b.x + rnd(-1, 1), 0.3, b.z + rnd(-1, 1), 0.5, C_FLOUR, 1, 1, 0.8);
        G.sfx('splat', { vol: 0.6, pitch: 0.7 }); G.sfx('wobble', { vol: 0.4 });
        G.buzz(p, 220); cam.trauma = Math.min(1, cam.trauma + 0.35);
        popAt('Раскатали!', b.x, 2.4, b.z, '#C98B55');
      }

      /* ---------------- кот-воришка ---------------- */
      var cat = { state: 'off', next: rnd(11, 14), x: 0, z: 0, vx: 0, vz: 0, face: 0, t: 0, carry: null, target: null, tPlate: null, grabT: 0, ph: 0, side: 1, thinkT: 0, hidden: 0 };
      var catMesh = null, catTail = null;
      if (MAP.cat) {
        catMesh = new THREE.Group();
        var cb = K.build([
          P(new THREE.SphereGeometry(1, 16, 12), '#F28C28', [0, 0.62, 0], null, [0.55, 0.45, 0.85]),
          P(new THREE.SphereGeometry(1, 16, 12), '#FFF4E2', [0, 0.5, 0.12], null, [0.4, 0.32, 0.6]),
          P(new THREE.SphereGeometry(0.46, 16, 12), '#F28C28', [0, 1.05, 0.78]),
          P(new THREE.SphereGeometry(0.22, 10, 8), '#FFF4E2', [0, 0.95, 1.15], null, [1.2, 0.8, 0.8]),
          P(new THREE.ConeGeometry(0.17, 0.34, 4), '#F28C28', [-0.24, 1.47, 0.74], [0, PI / 4, -0.25]),
          P(new THREE.ConeGeometry(0.17, 0.34, 4), '#F28C28', [0.24, 1.47, 0.74], [0, PI / 4, 0.25]),
          P(new THREE.SphereGeometry(0.11, 10, 8), '#FFFFFF', [-0.17, 1.13, 1.16]),
          P(new THREE.SphereGeometry(0.11, 10, 8), '#FFFFFF', [0.17, 1.13, 1.16]),
          P(new THREE.SphereGeometry(0.06, 8, 6), '#2B1A3D', [-0.17, 1.13, 1.25]),
          P(new THREE.SphereGeometry(0.06, 8, 6), '#2B1A3D', [0.17, 1.13, 1.25]),
          P(new THREE.SphereGeometry(0.06, 8, 6), '#FF6F91', [0, 1.0, 1.3]),
          P(K.rbox(0.36, 0.06, 0.1, 0.02, 1), '#C25E10', [0, 0.95, 0.02], [0, 0, 0]),
          P(K.rbox(0.42, 0.06, 0.1, 0.02, 1), '#C25E10', [0, 1.0, -0.3]),
          P(new THREE.CylinderGeometry(0.11, 0.11, 0.4, 8), '#F28C28', [-0.28, 0.2, 0.45]),
          P(new THREE.CylinderGeometry(0.11, 0.11, 0.4, 8), '#F28C28', [0.28, 0.2, 0.45]),
          P(new THREE.CylinderGeometry(0.11, 0.11, 0.4, 8), '#F28C28', [-0.28, 0.2, -0.45]),
          P(new THREE.CylinderGeometry(0.11, 0.11, 0.4, 8), '#F28C28', [0.28, 0.2, -0.45]),
          P(K.rbox(0.9, 0.12, 0.14, 0.04, 1), '#D7263D', [0, 0.82, 0.62], [0.5, 0, 0]),
        ], { outline: 0.04 });
        catMesh.add(cb);
        catTail = K.build([P(new THREE.CylinderGeometry(0.08, 0.11, 1.0, 8), '#F28C28', [0, 0.5, 0]), P(new THREE.SphereGeometry(0.11, 8, 6), '#FFF4E2', [0, 1.0, 0])], { outline: 0.03 });
        catTail.position.set(0, 0.75, -0.78); catTail.rotation.x = -0.6;
        catMesh.add(catTail);
        catMesh.scale.setScalar(1.25); catMesh.visible = false; scene.add(catMesh);
      }
      function catStart() {
        cat.side = Math.random() < 0.5 ? -1 : 1;
        cat.x = cat.side * (HX + 2.2); cat.z = rnd(-HZ + 3, HZ - 3); cat.vx = cat.vz = 0;
        cat.state = 'in'; cat.t = 0; cat.carry = null; cat.target = null; cat.tPlate = null; cat.grabT = 0; cat.thinkT = 0;
        catMesh.visible = true;
        setStatus('Кот-воришка! Шлёпни его!', 3);
        G.sfx('wobble', { vol: 0.5, pitch: 1.8 });
      }
      function catPick() {
        // золотой на полу > тарелка с горкой (хозяин далеко) > ближайший пирожок
        var best = null, bs = -1, i, o;
        for (i = 0; i < pies.length; i++) { o = pies[i]; if (o.state === 'floor' && o.type === T_GOLD) { best = o; bs = 99; } }
        cat.tPlate = null;
        if (!best) {
          for (i = 0; i < plates.length; i++) {
            var pl = plates[i]; if (!pl.items.length) continue;
            var ob = pl.owner.data.b, od = ob ? Math.hypot(ob.x - pl.x, ob.z - pl.z) : 99;
            var sc = pl.items.length + (od > 6 ? 3 : 0) - Math.hypot(pl.x - cat.x, pl.z - cat.z) * 0.1;
            if (sc > bs) { bs = sc; cat.tPlate = pl; }
          }
          if (!cat.tPlate) {
            var bd = 1e9;
            for (i = 0; i < pies.length; i++) { o = pies[i]; if (o.state !== 'floor' || o.type === T_BURNT) continue; var dd = Math.hypot(o.x - cat.x, o.z - cat.z); if (dd < bd) { bd = dd; best = o; } }
          }
        }
        cat.target = best;
      }
      function catSteer(tx, tz, sp, dt) {
        var dx = tx - cat.x, dz = tz - cat.z, l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        var s = solidAt(cat.x + dx * 1.4, cat.z + dz * 1.4, 0.6);
        if (s) { var a = Math.atan2(dx, dz); for (var k = 1; k <= 4; k++) { var a2 = a + k * 0.5 * (cat.side || 1); if (!solidAt(cat.x + Math.sin(a2) * 1.4, cat.z + Math.cos(a2) * 1.4, 0.6)) { dx = Math.sin(a2); dz = Math.cos(a2); break; } } }
        var acc = (SLIP ? 10 : 40) * dt;
        var dvx = dx * sp - cat.vx, dvz = dz * sp - cat.vz, dl = Math.hypot(dvx, dvz);
        if (dl > acc) { dvx *= acc / dl; dvz *= acc / dl; }
        cat.vx += dvx; cat.vz += dvz;
        return l;
      }
      function updateCat(dt, live) {
        if (!catMesh) return;
        if (cat.state === 'off') {
          if (live) { cat.next -= dt; if (cat.next <= 0 && G.left > 8) catStart(); }
          return;
        }
        cat.t += dt; cat.ph += dt * (Math.hypot(cat.vx, cat.vz) * 2.2 + 2);
        if (!live) { cat.vx *= Math.exp(-6 * dt); cat.vz *= Math.exp(-6 * dt); }
        else if (cat.state === 'in') {
          cat.thinkT -= dt;
          if (cat.thinkT <= 0 || (cat.target && cat.target.state !== 'floor')) { cat.thinkT = 0.5; catPick(); }
          var tx, tz;
          if (cat.tPlate) { tx = cat.tPlate.x; tz = cat.tPlate.z; } else if (cat.target) { tx = cat.target.x; tz = cat.target.z; } else { tx = cat.side * (HX + 3); tz = cat.z; }
          var l = catSteer(tx, tz, 5.6, dt);
          if (!cat.tPlate && !cat.target && Math.abs(cat.x) > HX + 1.5 && cat.t > 2) { cat.state = 'off'; catMesh.visible = false; cat.next = rnd(10, 14); }
          else if (l < (cat.tPlate ? 1.2 : 0.9)) { cat.state = 'grab'; cat.grabT = 0; }
          if (cat.t > 16) cat.state = 'out';
        } else if (cat.state === 'grab') {
          cat.vx *= Math.exp(-10 * dt); cat.vz *= Math.exp(-10 * dt);
          cat.grabT += dt;
          if (cat.tPlate) { cat.tPlate.catK = cat.grabT / 0.9; cat.tPlate.warnT = 0.3; }
          if (cat.grabT >= 0.9) {
            var got = null;
            if (cat.tPlate && cat.tPlate.items.length) {
              var pl = cat.tPlate, it = pl.items.pop(), o = newPie(it.t, it.k);
              o.state = 'cat'; got = o; recalc(pl.owner); pl.catK = 0; pl.bump = 1;
              popAt('Кот украл!', pl.x, 2.2, pl.z, '#F28C28'); G.buzz(pl.owner, 120);
            } else if (cat.target && cat.target.state === 'floor' && Math.hypot(cat.target.x - cat.x, cat.target.z - cat.z) < 1.6) { got = cat.target; got.state = 'cat'; }
            if (cat.tPlate) cat.tPlate.catK = 0;
            if (got) { cat.carry = got; dbg.catSteals++; G.sfx('slurp', { vol: 0.5, pitch: 1.4 }); cat.state = 'out'; cat.side = cat.x < 0 ? -1 : 1; }
            else { cat.state = 'in'; cat.thinkT = 0; }
          }
        } else if (cat.state === 'out' || cat.state === 'flee') {
          var tx2 = cat.side * (HX + 4);
          catSteer(tx2, cat.z, cat.state === 'flee' ? 11 : 6.2, dt);
          if (Math.abs(cat.x) > HX + 3.5) {
            if (cat.carry) { killPie(cat.carry); cat.carry = null; dbg.lost++; }
            cat.state = 'off'; catMesh.visible = false; cat.next = rnd(12, 16);
          }
        }
        cat.x += cat.vx * dt; cat.z += cat.vz * dt;
        var sp = Math.hypot(cat.vx, cat.vz);
        if (sp > 0.3) cat.face += angDiff(Math.atan2(cat.vx, cat.vz), cat.face) * Math.min(1, dt * 10);
        // столкновение с печью/прилавками
        var s = solidAt(cat.x, cat.z, 0.5);
        if (s) {
          var ex = [cat.x - (s.min.x - 0.5), (s.max.x + 0.5) - cat.x, cat.z - (s.min.z - 0.5), (s.max.z + 0.5) - cat.z], m = 0;
          for (var q = 1; q < 4; q++) if (ex[q] < ex[m]) m = q;
          if (m === 0) cat.x = s.min.x - 0.5; else if (m === 1) cat.x = s.max.x + 0.5; else if (m === 2) cat.z = s.min.z - 0.5; else cat.z = s.max.z + 0.5;
        }
        cat.z = clamp(cat.z, -HZ + 0.6, HZ - 0.6);
        var bob = Math.abs(Math.sin(cat.ph)) * 0.12 * Math.min(1, sp / 3);
        catMesh.position.set(cat.x, bob, cat.z); catMesh.rotation.y = cat.face;
        catMesh.rotation.z = cat.state === 'grab' ? Math.sin(cat.t * 18) * 0.06 : 0;
        catTail.rotation.z = Math.sin(cat.t * (cat.state === 'flee' ? 20 : 6)) * 0.5;
        catTail.rotation.x = cat.state === 'flee' ? 0.3 : -0.6;
        if (cat.carry) {
          var c = cat.carry; c.x = cat.x + Math.sin(cat.face) * 1.6; c.z = cat.z + Math.cos(cat.face) * 1.6; c.y = 1.0 + bob; c.yaw = cat.face + PI / 2;
        }
      }
      function slapCat(p) {
        var b = p.data.b;
        dbg.catSlaps++;
        if (cat.carry) {
          var o = cat.carry; cat.carry = null;
          o.state = 'fly'; o.vx = rnd(-3, 3); o.vy = 7; o.vz = rnd(-3, 3); o.spin = rnd(-9, 9); o.noP = null;
        }
        if (cat.tPlate) cat.tPlate.catK = 0;
        cat.state = 'flee'; cat.side = cat.x < 0 ? -1 : 1;
        var dx = cat.x - b.x, dz = cat.z - b.z, l = Math.hypot(dx, dz) || 1;
        cat.vx = dx / l * 9; cat.vz = dz / l * 9;
        G.sfx('wobble', { vol: 0.55, pitch: 2.2 }); G.sfx('bump', { vol: 0.4 });
        fx.burst('stars', { x: cat.x, y: 1.4, z: cat.z }, { n: 5, power: 0.6 });
        popAt('Мяу!', cat.x, 2.2, cat.z, '#F28C28');
        p.data.J.celebrate();
      }

      /* ---------------- игроки ---------------- */
      function makeBody(p, i, n) {
        var d = p.data, pl = makePlate(p, i, n);
        var dx = -pl.x, dz = -pl.z, l = Math.hypot(dx, dz) || 1;
        var sx = pl.x + dx / l * 2.6, sz = pl.z + dz / l * 2.6;
        d.plate = pl;
        d.b = K.body({ x: sx, y: 0.95, z: sz, r: 0.95, mass: 1, bounce: 0.1 }); d.b.tag = p;
        d.b.facing = Math.atan2(dx, dz);
        d.J = K.jelly(p.look, { r: 1.08, facing: d.b.facing });
        scene.add(d.J.group);
        Object.assign(d, { stack: [], slapCd: 0, stun: 0, slapInv: 0, flat: 0, swx: 0, swz: 0, swvx: 0, swvz: 0, pvx: 0, pvz: 0,
          stealT: 0, stealPl: null, adj: 0, think: 0, goal: null, gx: 0, gz: 0, stuckT: 0, strafe: Math.random() < 0.5 ? 1 : -1,
          dumb: 0, seed: Math.random(), emo: null, emoT: 0, slapAnim: 0, wasG: true, bTarget: null });
        d.J.update(0, { body: d.b });
        d.J.spawn();
        recalc(p);
      }
      function headBase(p, out) { var d = p.data; d.J.top(out); out.y -= 0.12; return out; }
      function stackValue(d) { var s = 0; for (var i = 0; i < d.stack.length; i++) s += VAL[d.stack[i].type]; return s; }
      function popAt(text, x, y, z, col) { var pr = T3.project(_v2.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function emote(p, s, t) { p.data.emo = s; p.data.emoT = t || 1.2; }

      // уронить стопку: пирожки разлетаются вокруг
      function scatter(p, dirx, dirz) {
        var d = p.data, b = d.b;
        if (!d.stack.length) return;
        headBase(p, _v);
        for (var i = 0; i < d.stack.length; i++) {
          var o = d.stack[i], a = Math.random() * TAU, sp = rnd(3, 6);
          o.state = 'fly'; o.carrier = null;
          o.x = _v.x; o.y = _v.y + i * STK; o.z = _v.z;
          o.vx = Math.cos(a) * sp + (dirx || 0) * 4; o.vz = Math.sin(a) * sp + (dirz || 0) * 4; o.vy = rnd(6, 9);
          o.spin = rnd(-12, 12); o.noP = p; o.noPT = 0.45; o.thrower = null;
        }
        d.stack.length = 0;
        fx.burst('drops', { x: _v.x, y: _v.y, z: _v.z }, { color: '#E0A15E', n: 9, power: 0.55 });
      }

      function slapOrToss(p) {
        var d = p.data, b = d.b, best = null, bs = 1e9, i;
        var fs = Math.sin(b.facing || 0), fc = Math.cos(b.facing || 0);
        for (i = 0; i < G.players.length; i++) {
          var q = G.players[i]; if (q === p) continue;
          var qb = q.data.b; if (!qb || q.data.flat > 0) continue;
          var dx = qb.x - b.x, dz = qb.z - b.z, dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > SLAP_R || Math.abs(qb.y - b.y) > 1.7) continue;
          var front = (dx * fs + dz * fc) / (dist || 1);
          var sc = dist - front * 0.8 - (q.data.stack.length ? 0.6 : 0);
          if (sc < bs) { bs = sc; best = q; }
        }
        // кот рядом — шлёпнуть кота
        if (catMesh && cat.state !== 'off' && cat.state !== 'flee' && Math.hypot(cat.x - b.x, cat.z - b.z) < SLAP_R + 0.3 && (!best || bs > 1.2)) {
          d.slapCd = SLAP_CD; d.slapAnim = 0.25; d.J.poke(fs, fc, 0.5); G.sfx('whoosh', { vol: 0.35, pitch: 1.3 });
          slapCat(p); return;
        }
        if (best) {
          var v = best.data, vb = v.b, nx = vb.x - b.x, nz = vb.z - b.z, l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
          d.slapCd = SLAP_CD; d.slapAnim = 0.25;
          d.J.poke(nx, nz, 0.55);
          b.vx += nx * 3; b.vz += nz * 3;
          G.sfx('whoosh', { vol: 0.35, pitch: 1.3 });
          if (v.slapInv > 0) return;
          dbg.slaps++;
          var had = v.stack.length;
          scatter(best, nx, nz);
          v.stun = Math.max(v.stun, had ? STUN : 0.3); v.slapInv = 0.9;
          vb.vx += nx * (SLIP ? 13 : 9); vb.vz += nz * (SLIP ? 13 : 9); vb.vy = Math.max(vb.vy, 4);
          v.J.hit(had ? 0.7 : 0.45, nx, nz);
          v.stealT = 0;
          fx.burst('stars', { x: vb.x, y: 1.8, z: vb.z }, { n: 4, power: 0.5 });
          G.sfx('splat', { vol: 0.4, pitch: 1.5 }); G.sfx('bump', { vol: 0.45, pitch: 1.2 });
          G.buzz(best, had ? 120 : 60); G.buzz(p, 40);
          if (had) { popAt('Шлёп!', vb.x, 3, vb.z, '#FF6F91'); emote(best, 'Ой!', 0.9); }
          cam.trauma = Math.min(1, cam.trauma + (had ? 0.18 : 0.08));
          return;
        }
        if (d.stack.length) { toss(p); return; }
        // шлепок по воздуху
        d.slapCd = 0.3; d.slapAnim = 0.2; d.J.poke(fs, fc, 0.35); G.sfx('whoosh', { vol: 0.2, pitch: 1.6 });
      }
      function toss(p) {
        var d = p.data, b = d.b, o = d.stack.pop();
        headBase(p, _v);
        var fs = Math.sin(b.facing || 0), fc = Math.cos(b.facing || 0);
        o.state = 'fly'; o.carrier = null; o.thrower = p; o.noP = p; o.noPT = 0.6;
        o.x = _v.x + fs * 0.3; o.y = _v.y + d.stack.length * STK + 0.1; o.z = _v.z + fc * 0.3;
        o.vx = fs * 5.2 + b.vx * 0.45; o.vz = fc * 5.2 + b.vz * 0.45; o.vy = 6.5; o.spin = rnd(8, 12) * (Math.random() < 0.5 ? -1 : 1);
        d.slapCd = 0.35; d.slapAnim = 0.2; d.J.poke(fs, fc, 0.3);
        dbg.tosses++;
        G.sfx('throw', { vol: 0.4, pitch: 1.1 });
      }

      // пирожок прилетел на тарелку
      function landOnPlate(o, pl, how) {
        var p = pl.owner;
        o.state = 'anim'; o.toPlate = pl; o.toHead = null; o.at = 0; o.adur = how === 'toss' ? 0.12 : 0.3;
        o.ax = o.x; o.ay = o.y; o.az = o.z; pl.pend++;
      }
      function arriveOnPlate(o, pl) {
        var p = pl.owner;
        pl.pend = Math.max(0, pl.pend - 1); pl.bump = 1;
        if (o.type === T_BURNT) {
          p.data.adj = (p.data.adj || 0) - 1; recalc(p); dbg.burntDep++;
          for (var k = 0; k < 6; k++) puff(pl.x + rnd(-0.6, 0.6), 0.6, pl.z + rnd(-0.6, 0.6), 0.55, C_SMOKE, 1.6, 0.4, 1.4);
          G.sfx('sizzle', { vol: 0.5 }); G.buzz(p, 120);
          popAt('Подгорел! −1', pl.x, 2.4, pl.z, '#5A3B2E');
          if (p.data.J) { p.data.J.hit(0.35); emote(p, 'Фу!', 1.1); }
          killPie(o); return;
        }
        pl.items.push({ t: o.type, k: o.kind });
        recalc(p); dbg.dep++;
        if (o.type === T_GOLD) {
          dbg.depGold++;
          popAt('+3!', pl.x, 2.4, pl.z, '#E0A100');
          G.sfx('coin', { vol: 0.7 }); G.sfx('goal', { vol: 0.35, pitch: 1.2 });
          fx.burst('confetti', { x: pl.x, y: 1.5, z: pl.z }, { n: 24, colors: ['#FFD23F', '#FFFFFF', p.color || '#FF4F79'] });
          if (p.data.J) p.data.J.celebrate();
        } else {
          popAt('+1', pl.x, 2.2, pl.z, '#1E9E8F');
          G.sfx('ding', { vol: 0.28, pitch: 1 + Math.min(0.6, pl.items.length * 0.02) });
        }
        fx.burst('drops', { x: pl.x, y: 0.6, z: pl.z }, { color: '#F6D7A7', n: 3, power: 0.2 });
        killPie(o);
      }
      function deposit(p) {
        var d = p.data, pl = d.plate;
        for (var i = d.stack.length - 1; i >= 0; i--) {
          var o = d.stack[i];
          headBase(p, _v);
          o.x = _v.x; o.y = _v.y + i * STK; o.z = _v.z; o.carrier = null;
          landOnPlate(o, pl, 'walk');
          o.at = -(d.stack.length - 1 - i) * 0.09;   // по очереди
        }
        d.stack.length = 0;
      }
      function slotPos(pl, idx, out) {
        var s = SLOTS[Math.min(idx, SLOTS.length - 1)];
        out.set(pl.x + s.x, 0.12 + s.y + (idx >= SLOTS.length ? (idx - SLOTS.length + 1) * 0.06 : 0), pl.z + s.z);
        return out;
      }

      /* ---------------- управление ---------------- */
      function control(p, dt) {
        var d = p.data, b = d.b, inp = G.frozen ? ZERO : p.inp;
        d.slapCd -= dt; d.slapInv -= dt; d.slapAnim -= dt;
        var acc = SLIP ? 9 : 60, air = SLIP ? 8 : 30;
        if (SLIP && puddles.length) for (var i = 0; i < puddles.length; i++) { var q = puddles[i]; if ((b.x - q[0]) * (b.x - q[0]) + (b.z - q[1]) * (b.z - q[1]) < q[2] * q[2]) { acc = 4; break; } }
        if (d.stun > 0) { d.stun -= dt; K.move(b, ZERO, 0, { dt: dt, speed: 0.01, accel: SLIP ? 4 : 22, airAccel: 6, jump: 0 }); return; }
        var spd = SPEED * SPF[Math.min(MAXSTACK, d.stack.length)];
        if (K.move(b, inp, 0, { dt: dt, speed: spd, accel: acc, airAccel: air, jump: JUMP })) {
          dbg.jumps++; G.sfx('boing', { vol: 0.3, pitch: 1 + Math.random() * 0.2 - d.stack.length * 0.08 });
        }
        if (inp.bPressed && d.slapCd <= 0) slapOrToss(p);
      }

      /* ---------------- пирожки: полёт, пол, подбор, анимации ---------------- */
      function updatePies(dt, live) {
        var i, j, o, p, d, b, k;
        for (i = 0; i < pies.length; i++) {
          o = pies[i]; o.age += dt; if (o.hot > 0) o.hot -= dt; if (o.noPT > 0) { o.noPT -= dt; if (o.noPT <= 0) o.noP = null; }
          if (o.state === 'fly') {
            var py = o.y;
            o.vy += GRAV * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.yaw += o.spin * dt;
            // стены арены
            if (o.x < -HX + 0.4) { o.x = -HX + 0.4; o.vx = Math.abs(o.vx) * 0.4; }
            if (o.x > HX - 0.4) { o.x = HX - 0.4; o.vx = -Math.abs(o.vx) * 0.4; }
            if (o.z < -HZ + 0.4) { o.z = -HZ + 0.4; o.vz = Math.abs(o.vz) * 0.4; }
            if (o.z > HZ - 0.4) { o.z = HZ - 0.4; o.vz = -Math.abs(o.vz) * 0.4; }
            // препятствия: сверху — лечь на прилавок, сбоку — отскочить; с печи — скатиться
            var s = solidAt(o.x, o.z, 0.25);
            if (s && o.y < s.max.y + 0.05) {
              if (!s.oven && py >= s.max.y - 0.02 && o.vy < 0) { o.y = s.max.y; o.state = 'floor'; o.ground = s.max.y; o.vx = o.vz = o.vy = 0; landFx(o); continue; }
              var ex = [o.x - (s.min.x - 0.25), (s.max.x + 0.25) - o.x, o.z - (s.min.z - 0.25), (s.max.z + 0.25) - o.z], m = 0;
              for (k = 1; k < 4; k++) if (ex[k] < ex[m]) m = k;
              if (m === 0) { o.x = s.min.x - 0.26; o.vx = -Math.abs(o.vx) * 0.4 - 1; } else if (m === 1) { o.x = s.max.x + 0.26; o.vx = Math.abs(o.vx) * 0.4 + 1; }
              else if (m === 2) { o.z = s.min.z - 0.26; o.vz = -Math.abs(o.vz) * 0.4 - 1; } else { o.z = s.max.z + 0.26; o.vz = Math.abs(o.vz) * 0.4 + 1; }
            }
            if (o.y <= 0 && o.vy < 0) {
              o.y = 0;
              // попал на тарелку?
              var hit = null;
              for (j = 0; j < plates.length; j++) { var pl = plates[j]; if ((o.x - pl.x) * (o.x - pl.x) + (o.z - pl.z) * (o.z - pl.z) < PLATE_R * PLATE_R) { hit = pl; break; } }
              if (hit && !o.thrower) {   // случайно рассыпанные на тарелку не идут — скатываются с края
                var ux = o.x - hit.x, uz = o.z - hit.z, ul = Math.hypot(ux, uz) || 1;
                o.x = hit.x + ux / ul * (PLATE_R + 0.15); o.z = hit.z + uz / ul * (PLATE_R + 0.15); o.vx = ux / ul * 2; o.vz = uz / ul * 2;
              } else if (hit && live && !o.fromOven) {
                landOnPlate(o, hit, 'toss');
                if (o.thrower && o.thrower !== hit.owner && o.type === T_BURNT) { popAt('Подкинул!', o.thrower.data.b.x, 3, o.thrower.data.b.z, '#5A3B2E'); o.thrower.data.J.celebrate(); }
                continue;
              }
              if (o.vy < -6 && !o.fromOven) { o.vy = -o.vy * 0.3; o.vx *= 0.6; o.vz *= 0.6; continue; }
              o.state = 'floor'; o.ground = 0; o.vy = 0;
              var keepK = SLIP ? 0.55 : 0.15; o.vx *= keepK; o.vz *= keepK; o.fromOven = false;
              landFx(o);
            }
          } else if (o.state === 'floor') {
            if (o.vx || o.vz) {
              o.x += o.vx * dt; o.z += o.vz * dt;
              var fr = Math.exp(-(SLIP ? 0.9 : 8) * dt); o.vx *= fr; o.vz *= fr;
              if (Math.abs(o.vx) + Math.abs(o.vz) < 0.05) o.vx = o.vz = 0;
              if (o.x < -HX + 0.4 || o.x > HX - 0.4) { o.x = clamp(o.x, -HX + 0.4, HX - 0.4); o.vx = -o.vx * 0.5; }
              if (o.z < -HZ + 0.4 || o.z > HZ - 0.4) { o.z = clamp(o.z, -HZ + 0.4, HZ - 0.4); o.vz = -o.vz * 0.5; }
              if (o.ground < 0.1) { var s2 = solidAt(o.x, o.z, 0.25); if (s2) { o.x -= o.vx * dt * 1.5; o.z -= o.vz * dt * 1.5; o.vx = -o.vx * 0.4; o.vz = -o.vz * 0.4; } }
              o.yaw += (o.vx + o.vz) * dt * 0.6;
            }
            // пар над горячими, дымок над подгоревшими
            o.steamT -= dt;
            if (o.steamT <= 0) {
              if (o.type === T_BURNT) { o.steamT = rnd(0.25, 0.45); puff(o.x + rnd(-0.2, 0.2), o.ground + 0.4, o.z, 0.2, C_SMOKE, 1.1, 0.15, 1.2); }
              else if (o.hot > 0) { o.steamT = rnd(0.3, 0.55); puff(o.x + rnd(-0.3, 0.3), o.ground + 0.45, o.z + rnd(-0.1, 0.1), 0.17, C_STEAM, 1.2, 0.12, 1.0); }
              else if (o.type === T_GOLD) { o.steamT = 0.35; fx.burst('stars', { x: o.x + rnd(-0.5, 0.5), y: o.ground + 0.8, z: o.z + rnd(-0.5, 0.5) }, { color: '#FFD23F', n: 1, power: 0.2 }); }
              else o.steamT = 1;
            }
          } else if (o.state === 'anim') {
            o.at += dt;
            if (o.at < 0) continue;
            var kk = Math.min(1, o.at / o.adur);
            if (o.toPlate) {
              slotPos(o.toPlate, o.toPlate.items.length + Math.max(0, o.toPlate.pend - 1), _v);
              o.x = o.ax + (_v.x - o.ax) * kk; o.z = o.az + (_v.z - o.az) * kk; o.y = o.ay + (_v.y - o.ay) * kk + Math.sin(kk * PI) * 1.0;
              if (kk >= 1) arriveOnPlate(o, o.toPlate);
            } else if (o.toHead) {
              var th = o.toHead, tdd = th.data;
              if (!tdd.b || tdd.stack.length >= MAXSTACK) { o.state = 'fly'; o.vx = rnd(-2, 2); o.vz = rnd(-2, 2); o.vy = 4; o.toHead = null; continue; }
              headBase(th, _v); _v.y += tdd.stack.length * STK;
              o.x = o.ax + (_v.x - o.ax) * kk; o.z = o.az + (_v.z - o.az) * kk; o.y = o.ay + (_v.y - o.ay) * kk + Math.sin(kk * PI) * 1.2;
              if (kk >= 1) { o.state = 'carry'; o.carrier = th; o.toHead = null; tdd.stack.push(o); }
            }
          }
        }
        if (!live) return;
        // подбор: пробежал — взял (если в стопке есть место)
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; b = d.b;
          if (!b || d.stun > 0 || d.flat > 0 || d.stack.length >= MAXSTACK) continue;
          var feet = b.y - b.r;
          for (j = 0; j < pies.length && d.stack.length < MAXSTACK; j++) {
            o = pies[j];
            if (o.state !== 'floor' && !(o.state === 'fly' && !o.fromOven && o.age > 0.25 && o.vy < 2)) continue;
            if (o.noP === p) continue;
            var dx = o.x - b.x, dz = o.z - b.z;
            if (dx * dx + dz * dz > PICK_R * PICK_R) continue;
            if (o.y - feet > 1.45 || feet - o.y > 2.2) continue;
            o.state = 'carry'; o.carrier = p; o.vx = o.vy = o.vz = 0; o.thrower = null;
            d.stack.push(o); dbg.picks++;
            d.J.squash(0.25);
            if (pickSndT <= 0) { G.sfx('grab', { vol: 0.35, pitch: 0.9 + d.stack.length * 0.15 }); pickSndT = 0.05; }
            if (o.type === T_GOLD) { popAt('Золотой!', b.x, 3.4, b.z, '#E0A100'); G.sfx('coin', { vol: 0.5, pitch: 1.3 }); emote(p, 'Моё!', 1); }
            else if (o.type === T_BURNT && !p.bot) { emote(p, 'Фу, горелый!', 1.2); }
          }
        }
      }
      function landFx(o) {
        if (sndT <= 0) { G.sfx('plop', { vol: 0.28, pitch: 0.8 + Math.random() * 0.4 }); sndT = 0.06; }
        fx.burst('dust', { x: o.x, y: o.ground, z: o.z }, { power: 0.25, n: 3 });
      }

      /* ---------------- тарелки: отдать, утащить ---------------- */
      function updatePlates(dt, live) {
        var i, j, p, d, b, pl;
        for (i = 0; i < plates.length; i++) { pl = plates[i]; pl.bump = Math.max(0, pl.bump - dt * 3); pl.warnT -= dt; pl.stealBy = null; pl.stealK = 0; }
        if (!live) return;
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; b = d.b; if (!b) continue;
          var mine = d.plate, hx = b.x - mine.x, hz = b.z - mine.z;
          if (d.stack.length && d.stun <= 0 && hx * hx + hz * hz < DEP_R * DEP_R && b.y - b.r < 1.2) deposit(p);
          // кража: стоишь у чужой тарелки, хозяина рядом нет
          var at = null;
          if (d.stack.length < MAXSTACK && d.stun <= 0 && d.flat <= 0) {
            for (j = 0; j < plates.length; j++) {
              pl = plates[j]; if (pl === mine || !pl.items.length) continue;
              var sx = b.x - pl.x, sz = b.z - pl.z;
              if (sx * sx + sz * sz < DEP_R * DEP_R && b.y - b.r < 1.2) { at = pl; break; }
            }
          }
          if (at) {
            var ob = at.owner.data.b, guard = ob && at.owner.data.stun <= 0 && Math.hypot(ob.x - at.x, ob.z - at.z) < GUARD_R;
            if (d.stealPl !== at) { d.stealPl = at; d.stealT = 0; }
            if (guard) { d.stealT = Math.max(0, d.stealT - dt * 2); at.guarded = 0.3; }
            else {
              d.stealT += dt;
                  if (d.stealT > 0.35) { if (at.warnT <= 0) G.buzz(at.owner, 60); at.warnT = 0.3; }
              if (d.stealT >= STEAL_T) {
                d.stealT = 0;
                var it = at.items.pop(), o = newPie(it.t, it.k);
                slotPos(at, at.items.length, _v);
                o.x = _v.x; o.y = _v.y; o.z = _v.z; o.state = 'anim'; o.toHead = p; o.toPlate = null; o.at = 0; o.adur = 0.35; o.ax = o.x; o.ay = o.y; o.az = o.z;
                recalc(at.owner); at.bump = 1; dbg.steals++;
                popAt('Украл!', at.x, 2.4, at.z, '#9B5DE5'); G.sfx('slurp', { vol: 0.45 }); G.buzz(at.owner, 160);
                emote(at.owner, 'Эй!', 1.2);
              }
            }
            if (d.stealT > 0.35 && at.stealK < d.stealT / STEAL_T) { at.stealK = d.stealT / STEAL_T; at.stealBy = p; }
          } else { d.stealPl = null; d.stealT = 0; }
        }
        for (i = 0; i < plates.length; i++) if (plates[i].guarded > 0) plates[i].guarded -= dt;
      }

      /* ---------------- печь ---------------- */
      function updateOven(dt, live) {
        var t = G.time || 0, k = 0;
        ovenPuffT -= dt;
        if (ovenPuffT <= 0) { ovenPuffT = 0.35; puff(1.55 * OS + rnd(-0.1, 0.1), 5.9 * OS, -0.9 * OS, 0.35, C_STEAM, 1.4, 0.25, 1.6); }
        var flick = 0.85 + Math.sin(performance.now() * 0.013) * 0.08 + Math.sin(performance.now() * 0.031) * 0.07;
        if (live) {
          sndT -= dt; pickSndT -= dt;
          var n = G.players.length, cap = 5 + Math.round(n * 1.3), floorN = 0, i;
          for (i = 0; i < pies.length; i++) { var o = pies[i]; if (o.state === 'floor' || (o.state === 'fly' && o.fromOven)) floorN++; }
          // золотой: раз в ~15 с и обязательно под конец
          goldT -= dt;
          if (!finalGold && G.left <= 10 && G.left > 4) { finalGold = true; goldT = Math.min(goldT, 0); }
          if (goldT <= 0 && goldWind < 0) { goldWind = 0.9; G.sfx('ding', { vol: 0.55, pitch: 1.5 }); setStatus('Золотой пирожок — ×3!', 2.6); }
          if (goldWind >= 0) {
            goldWind -= dt; k = 1 - Math.max(0, goldWind) / 0.9;
            if (goldWind < 0) { shoot(T_GOLD); goldT = GOLD_EVERY + rnd(-2, 2); ovenWind = -1; ovenT = 0.8; }
          } else {
            var interval = (1.45 - Math.min(0.6, n * 0.08)) * (G.left < 10 ? 0.7 : 1);
            if (volley > 0) interval = 0.22;
            ovenT -= dt;
            if (ovenT <= 0 && ovenWind < 0 && (floorN < cap || volley > 0)) ovenWind = 0.22;
            if (ovenWind >= 0) {
              ovenWind -= dt; k = 1 - Math.max(0, ovenWind) / 0.22;
              if (ovenWind < 0) { shoot(Math.random() < BURNT_P && dbg.shots > 2 ? T_BURNT : T_NORMAL); ovenT = interval; if (volley > 0) volley--; }
            }
          }
        }
        // печь «пыхтит»: дышит, перед выстрелом приседает и выпрыгивает
        var br = Math.sin(t * 2.4) * 0.015, sq = k > 0 ? (k < 0.8 ? -0.08 * (k / 0.8) : 0.12 * (1 - (k - 0.8) / 0.2)) : 0;
        oven.scale.set(OS * (1 - sq * 0.5 + br * 0.5), OS * (1 + sq + br), OS * (1 - sq * 0.5 + br * 0.5));
        var gold = goldWind >= 0;
        fireM.color.copy(gold ? fireGold : fireBase).multiplyScalar(flick * (1 + k * 0.6));
      }

      /* ---------------- желейки: стопка на голове, реакции ---------------- */
      function updateJelly(p, dt) {
        var d = p.data, b = d.b, J = d.J; if (!J || !b) return;
        J.update(dt, { body: b, ground: b.groundY == null ? 0 : b.groundY });
        if (d.flat > 0) d.flat = Math.max(0, d.flat - dt);
        if (d.flat > 0) {
          var k = d.flat > 0.85 ? (1.1 - d.flat) / 0.25 : (d.flat < 0.3 ? d.flat / 0.3 : 1);
          k = clamp(k, 0, 1);
          J.group.scale.set(1 + 0.7 * k, 1 - 0.78 * k + Math.sin(d.flat * 30) * 0.03 * k, 1 + 0.7 * k);
          J.ouch = Math.max(J.ouch, 0.2); J.ouchKind = 2;
        } else J.group.scale.set(1, 1, 1);
        // качание стопки (пружина от ускорения тела)
        var idt = dt > 0 ? 1 / dt : 0, ax = (b.vx - d.pvx) * idt, az = (b.vz - d.pvz) * idt;
        d.pvx = b.vx; d.pvz = b.vz;
        ax = clamp(ax, -120, 120); az = clamp(az, -120, 120);
        d.swvx += (-ax * 0.004 - d.swx * 55 - d.swvx * 5.5) * dt; d.swvz += (-az * 0.004 - d.swz * 55 - d.swvz * 5.5) * dt;
        d.swx = clamp(d.swx + d.swvx * dt, -0.6, 0.6); d.swz = clamp(d.swz + d.swvz * dt, -0.6, 0.6);
        if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
        // тяжёлая стопка — желейка пыхтит
        if (d.stack.length >= MAXSTACK && Math.random() < dt * 1.2) puff(b.x, 2.6, b.z, 0.14, C_STEAM, 1.0, 0.2, 0.6);
      }
      function drawStack(p) {
        var d = p.data; if (!d.stack.length || !d.J) return;
        headBase(p, _v);
        var t = (G.time || 0) + d.seed * 10;
        for (var i = 0; i < d.stack.length; i++) {
          var o = d.stack[i], h = i + 1;
          o.x = _v.x + d.swx * h * 0.6; o.z = _v.z + d.swz * h * 0.6; o.y = _v.y + i * STK;
          o.yaw = (d.b.facing || 0) + PI / 2 + Math.sin(t * 1.3 + i) * 0.12 + (i % 2 ? 1.25 : 0);   // крест-накрест, чтобы стопку было видно сверху
          inst(o.x, o.y, o.z, o.yaw, d.swz * h * 0.5, -d.swx * h * 0.5, 0.88, o.type, o.kind);
        }
      }

      /* ---------------- боты ---------------- */
      function blocked(x, z, pad) {
        if (x < -HX + 0.6 || x > HX - 0.6 || z < -HZ + 0.6 || z > HZ - 0.6) return true;
        return !!solidAt(x, z, pad);
      }
      function nearestPlayerDist(x, z, except) {
        var best = 1e9;
        for (var i = 0; i < G.players.length; i++) { var q = G.players[i]; if (q === except || !q.data.b) continue; var dd = Math.hypot(q.data.b.x - x, q.data.b.z - z); if (dd < best) best = dd; }
        return best;
      }
      function botDecide(p) {
        var d = p.data, b = d.b, n = d.stack.length, i, o, s, dist;
        var top = n ? d.stack[n - 1] : null;
        var best = null, bs = 0;
        // горелый сверху — избавиться: подкинуть лидеру или просто выкинуть
        if (top && top.type === T_BURNT && !(d.dumb > 0)) {
          var tp = null, ts = -1e9;
          if (LV > 0.4) for (i = 0; i < plates.length; i++) { var pl = plates[i]; if (pl === d.plate) continue; var sc = pl.owner.score * 2 - Math.hypot(pl.x - b.x, pl.z - b.z) * 0.5; if (sc > ts) { ts = sc; tp = pl; } }
          d.goal = { k: 'dump', pl: tp && Math.hypot(tp.x - b.x, tp.z - b.z) < 16 ? tp : null };
          return;
        }
        // защитить свою тарелку
        var mp = d.plate;
        for (i = 0; i < G.players.length; i++) {
          var q = G.players[i]; if (q === p || !q.data.b) continue;
          if (q.data.stealPl === mp && q.data.stealT > 0.2 && Math.hypot(mp.x - b.x, mp.z - b.z) < 14 && LV > 0.2) { d.goal = { k: 'chase', q: q }; return; }
        }
        if (catMesh && cat.state !== 'off' && cat.state !== 'flee' && (cat.tPlate === mp || cat.carry) && Math.hypot(cat.x - b.x, cat.z - b.z) < 10 && LV > 0.3) { d.goal = { k: 'cat' }; return; }
        // домой
        if (n > 0) {
          dist = Math.hypot(mp.x - b.x, mp.z - b.z);
          s = stackValue(d) * (n >= MAXSTACK ? 6 : 0.55 + 0.25 * n) / (dist + 1.5);
          if (top && top.type === T_GOLD) s *= 3;
          if (s > bs) { bs = s; best = { k: 'home' }; }
        }
        // пирожки на полу
        if (n < MAXSTACK) for (i = 0; i < pies.length; i++) {
          o = pies[i]; if (o.state !== 'floor' && !(o.state === 'fly' && o.fromOven && o.vy < 0)) continue;
          var v = VAL[o.type];
          if (o.type === T_BURNT) { if (d.dumb > 0 && ((o.kind + d.seed * 3) | 0) % 2 === 0) v = 1; else continue; }
          dist = Math.hypot(o.x - b.x, o.z - b.z);
          var other = nearestPlayerDist(o.x, o.z, p);
          if (other < dist * 0.55) v *= 0.45;
          if (o.ground > 0.5) v *= 0.75;
          if (o.state === 'fly') v *= 0.8;
          s = v / (dist + 2.5);
          if (o.type === T_GOLD) s *= 1.6;
          if (s > bs) { bs = s; best = { k: 'pie', o: o }; }
        }
        // догнать соседа со стопкой и шлёпнуть
        if (LV > 0.35) for (i = 0; i < G.players.length; i++) {
          q = G.players[i]; if (q === p || !q.data.b || !q.data.stack.length || q.data.stun > 0) continue;
          var qt = q.data.stack[q.data.stack.length - 1]; if (qt.type === T_BURNT && q.data.stack.length === 1) continue;
          dist = Math.hypot(q.data.b.x - b.x, q.data.b.z - b.z); if (dist > 8) continue;
          s = stackValue(q.data) * 0.4 * LV / (dist + 2);
          if (s > bs) { bs = s; best = { k: 'chase', q: q }; }
        }
        // утащить с чужой тарелки
        if (LV >= 0.3 && n < MAXSTACK) for (i = 0; i < plates.length; i++) {
          pl = plates[i]; if (pl === mp || pl.items.length < 2) continue;
          var ob = pl.owner.data.b; if (ob && Math.hypot(ob.x - pl.x, ob.z - pl.z) < 9) continue;
          dist = Math.hypot(pl.x - b.x, pl.z - b.z);
          s = VAL[pl.items[pl.items.length - 1].t] * 0.25 * (0.5 + LV) / (dist + 3.5);
          if (d.goal && d.goal.k === 'steal' && d.goal.pl === pl && d.stealPl !== pl) s *= 0.5;
          if (s > bs) { bs = s; best = { k: 'steal', pl: pl }; }
        }
        if (!best) {
          // ждём у печи, откуда полетят пирожки
          var a = Math.atan2(mp.z, mp.x) + d.strafe * 0.3;
          best = { k: 'go', x: Math.cos(a) * 5.5, z: Math.sin(a) * 4 };
        }
        d.goal = best;
      }
      function botBrain(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        inp.a = false; inp.b = false;
        if (!b) return;
        if (d.stun > 0 || d.flat > 0) { inp.x = inp.y = 0; return; }
        d.think -= dt; if (d.dumb > 0) d.dumb -= dt;
        if (d.think <= 0) {
          d.think = 0.12 + (1 - LV) * 0.35 + Math.random() * 0.12;
          if (LV < 0.45 && Math.random() < 0.05) d.dumb = 3;   // слабые иногда путают горелые пирожки
          botDecide(p);
        }
        var g = d.goal, tx = b.x, tz = b.z, stop = 0.3, wantSlap = false, wantToss = false;
        if (g) {
          if (g.k === 'pie') {
            var o = g.o;
            if (o.state !== 'floor' && o.state !== 'fly') { d.think = 0; }
            else { tx = o.x; tz = o.z; stop = 0; if (o.ground > 0.5 && Math.hypot(o.x - b.x, o.z - b.z) < 2.6 && b.grounded) inp.a = true; }
          } else if (g.k === 'home') { tx = d.plate.x; tz = d.plate.z; stop = 0.6; if (!d.stack.length) d.think = 0; }
          else if (g.k === 'steal') {
            tx = g.pl.x; tz = g.pl.z; stop = 0.5;
            g.t = (g.t || 0) + dt;
            if (!g.pl.items.length || d.stack.length >= MAXSTACK || g.pl.guarded > 0 || g.t > 5) { d.think = 0; if (g.t > 5 || g.pl.guarded > 0) d.goal = { k: 'go', x: b.x * 0.5, z: b.z * 0.5 }; }
          } else if (g.k === 'chase') {
            var qb = g.q.data.b;
            if (!qb || (!g.q.data.stack.length && g.q.data.stealPl !== d.plate) || g.q.data.stun > 0) d.think = 0;
            else { tx = qb.x + qb.vx * 0.15; tz = qb.z + qb.vz * 0.15; stop = 0; if (Math.hypot(qb.x - b.x, qb.z - b.z) < SLAP_R - 0.3) wantSlap = true; }
          } else if (g.k === 'cat') {
            if (cat.state === 'off' || cat.state === 'flee') d.think = 0;
            else { tx = cat.x; tz = cat.z; stop = 0; if (Math.hypot(cat.x - b.x, cat.z - b.z) < SLAP_R) wantSlap = true; }
          } else if (g.k === 'dump') {
            if (!d.stack.length || d.stack[d.stack.length - 1].type !== T_BURNT) d.think = 0;
            else if (g.pl) {
              var dd = Math.hypot(g.pl.x - b.x, g.pl.z - b.z);
              tx = g.pl.x; tz = g.pl.z; stop = 0;
              var face = Math.abs(angDiff(Math.atan2(g.pl.x - b.x, g.pl.z - b.z), b.facing || 0));
              if (dd < 5.2 && dd > 3.2 && face < 0.35) wantToss = true;
              if (dd < 3.2) { tx = b.x - (g.pl.x - b.x); tz = b.z - (g.pl.z - b.z); }   // слишком близко — отойти
            } else {
              // выкинуть подальше от своей тарелки
              tx = -d.plate.x * 0.3; tz = -d.plate.z * 0.3;
              if (Math.hypot(b.x - d.plate.x, b.z - d.plate.z) > 5) wantToss = true;
            }
          } else if (g.k === 'go') { tx = g.x; tz = g.z; stop = 1; }
        }
        // ловкие боты закидывают пирожки на свою тарелку издалека
        if (g && g.k === 'home' && LV > 0.7 && d.stack.length && d.stack[d.stack.length - 1].type !== T_BURNT) {
          var hd = Math.hypot(d.plate.x - b.x, d.plate.z - b.z), hf = Math.abs(angDiff(Math.atan2(d.plate.x - b.x, d.plate.z - b.z), b.facing || 0));
          if (hd > 4.2 && hd < 4.9 && hf < 0.15 && Math.hypot(b.vx, b.vz) > 4 && Math.random() < 0.5) wantToss = true;
        }
        // кто-то со стопкой рядом — шлёпнуть (не всегда)
        if (!wantSlap && d.slapCd <= 0) {
          for (var i = 0; i < G.players.length; i++) {
            var q = G.players[i]; if (q === p || !q.data.b || !q.data.stack.length || q.data.slapInv > 0) continue;
            if (Math.hypot(q.data.b.x - b.x, q.data.b.z - b.z) < SLAP_R - 0.4 && Math.random() < dt * (0.5 + 2.5 * LV)) { wantSlap = true; break; }
          }
        }
        // скалка: отойти из полосы или прыгнуть
        if (pin.state !== 'off' && Math.abs(b.x - pin.x) < 3.3) {
          var ahead = b.z - pin.z;
          if (pin.state === 'warn' || ahead > 3) {
            if (Math.random() < 0.3 + 0.7 * LV) { tx = b.x + (b.x < pin.x ? -4 : 4); if (Math.abs(tx) > HX - 1) tx = b.x + (b.x < pin.x ? 4 : -4) * 2; tz = b.z; stop = 0; }
          } else if (ahead > 0 && ahead < 1.7 + (1 - LV) * 0.8 && b.grounded && Math.random() < 0.35 + 0.6 * LV) inp.a = true;
        }
        var gx = tx - b.x, gz = tz - b.z, l = Math.hypot(gx, gz);
        if (l > stop + 0.05) {
          gx /= l; gz /= l;
          if (blocked(b.x + gx * 1.6, b.z + gz * 1.6, 0.9)) {   // объезд печи и прилавков
            var base = Math.atan2(gx, gz), ok = false;
            for (var k2 = 1; k2 <= 5 && !ok; k2++) for (var sg = -1; sg <= 1; sg += 2) {
              var a = base + sg * d.strafe * k2 * 0.5;
              if (!blocked(b.x + Math.sin(a) * 1.6, b.z + Math.cos(a) * 1.6, 0.9)) { gx = Math.sin(a); gz = Math.cos(a); ok = true; break; }
            }
          }
          if (Math.hypot(b.vx, b.vz) < 1.0) d.stuckT += dt; else d.stuckT = 0;
          if (d.stuckT > 0.7) { d.stuckT = 0; d.strafe = -d.strafe; inp.a = true; d.think = 0; }
          var mag = 0.7 + 0.3 * LV;
          if (SLIP && l < 3) mag *= 0.6;   // на скользком — тормозить заранее
          inp.x = gx * mag; inp.y = gz * mag;
        } else { inp.x = inp.y = 0; d.stuckT = 0; }
        if ((wantSlap || wantToss) && d.slapCd <= 0) inp.b = true;
      }

      /* ---------------- общий шаг ---------------- */
      function onLand(b, sp) {
        if (sp <= 8) return;
        fx.burst('dust', { x: b.x, y: b.groundY || 0, z: b.z }, { power: Math.min(1, sp / 16), n: 5 });
        var q = b.tag;
        if (q && q.data.stack.length >= 2 && sp > 12 && Math.random() < 0.5) {   // жёсткое приземление — верхний пирожок слетает
          var o = q.data.stack.pop(); headBase(q, _v);
          o.state = 'fly'; o.carrier = null; o.x = _v.x; o.y = _v.y + q.data.stack.length * STK; o.z = _v.z;
          o.vx = rnd(-3, 3); o.vz = rnd(-3, 3); o.vy = 5; o.noP = q; o.noPT = 0.4; o.spin = 8; o.thrower = null;
          emote(q, 'Ой-ой!', 0.8);
        }
      }
      var stepOpts = { gravity: -32, solids: solids, bounds: bounds, onLand: onLand };
      function stepAll(dt, live) {
        var i, p;
        if (live) {
          for (i = 0; i < G.players.length; i++) { p = G.players[i]; if (p.data.b) control(p, dt); }
          K.step(bodies, dt, stepOpts);
        } else {
          for (i = 0; i < G.players.length; i++) { p = G.players[i]; var b = p.data.b; if (!b) continue; b.vx *= 0.85; b.vz *= 0.85; if (b.y > b.r) { b.vy -= 32 * dt; b.y = Math.max(b.r, b.y + b.vy * dt); } else { b.y = b.r; b.vy = 0; b.grounded = true; } }
        }
        updatePies(dt, live);
        updatePlates(dt, live);
        updatePin(dt, live);
        updateCat(dt, live);
        updateOven(dt, live);
        for (i = 0; i < G.players.length; i++) updateJelly(G.players[i], dt);
        sweepPies();
        // все пирожки — в инстансы
        nI = 0;
        var gi = 0;
        for (i = 0; i < pies.length; i++) {
          var o = pies[i];
          if (o.state === 'carry') continue;
          var tilt = o.state === 'fly' ? Math.sin(o.age * 9) * 0.5 : 0;
          inst(o.x, o.y, o.z, o.yaw, tilt, 0, o.state === 'anim' && o.toPlate ? 0.85 : 1, o.type, o.kind);
          if (o.type === T_GOLD && (o.state === 'floor' || o.state === 'fly') && gi < glows.length) {
            var gm = glows[gi++]; gm.visible = true; gm.position.set(o.x, (o.state === 'floor' ? o.y : 0) + 0.04, o.z);
            var gs = 0.8 + Math.sin((G.time || 0) * 6) * 0.15; gm.scale.set(gs, 1, gs);
          }
        }
        for (; gi < glows.length; gi++) glows[gi].visible = false;
        for (i = 0; i < G.players.length; i++) drawStack(G.players[i]);
        for (i = 0; i < plates.length; i++) {
          var pl = plates[i], m = Math.min(pl.items.length, SLOTS.length), bump = 1 + pl.bump * 0.12;
          for (var j = 0; j < m; j++) {
            var sl = SLOTS[j], it = pl.items[j];
            inst(pl.x + sl.x * bump, 0.12 + sl.y * bump, pl.z + sl.z * bump, sl.yaw, 0, 0, 0.9, it.t, it.k);
          }
          pl.ring.material.opacity = pl.warnT > 0 ? 0.5 + 0.45 * Math.abs(Math.sin((G.time || 0) * 14)) : 0.85;
        }
        flushInst();
        updatePuffs(dt);
        fx.update(dt);
      }

      function setStatus(s, dur) { if (s !== lastStatus) { G.status(s); lastStatus = s; } statusT = dur || 0; }

      /* ---------------- 2D поверх ---------------- */
      function drawArc(ctx, x, y, r, k, col) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = 'rgba(255,248,231,0.92)'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, -PI / 2, -PI / 2 + TAU * clamp(k, 0, 1)); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
      }

      return {
        start: function () {
          var n = G.players.length;
          G.players.forEach(function (p, i) { p.score = 0; makeBody(p, i, n); });
          bodies = G.players.map(function (p) { return p.data.b; });
          camUpdate(0, true);
          stepAll(0, false);
        },

        update: function (dt) {
          if (!greeted) {
            greeted = true; volley = 2 + Math.ceil(G.players.length / 2); ovenT = 0.2;
            for (var i = 0; i < G.players.length; i++) if (G.players[i].data.J) G.players[i].data.J.lookAt(null);
            setStatus('Печь растопилась — лови пирожки!', 2.5);
          }
          stepAll(dt, true);
          camUpdate(dt, false);
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
          if (!warned && G.left <= 10) { warned = true; setStatus('Последние 10 секунд — печь работает на всю!', 3); }
        },

        idle: function (dt) {
          stepAll(dt, false);
          camUpdate(dt, false);
          celebT -= dt;
          var best = -1e9, i;
          for (i = 0; i < G.players.length; i++) if (G.players[i].score > best) best = G.players[i].score;
          for (i = 0; i < G.players.length; i++) {
            var p = G.players[i], d = p.data; if (!d.J) continue;
            if (!over) d.J.lookAt(camera.position);
            else if (p.score === best && celebT <= 0 && Math.random() < 0.6) d.J.celebrate();
          }
          if (over && celebT <= 0) {
            celebT = 1.3;
            for (i = 0; i < G.players.length; i++) {
              var q = G.players[i]; if (q.score !== best || !q.data.plate) continue;
              fx.burst('confetti', { x: q.data.plate.x, y: 3, z: q.data.plate.z }, { n: 20, colors: [q.color || '#FF4F79', '#FFFFFF', '#FFD23F'] });
            }
          }
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
        },

        bot: botBrain,

        timeUp: function () {
          over = true; celebT = 0.2; setStatus('');
          // пирожки в полёте к тарелкам засчитываем сразу
          for (var i = 0; i < pies.length; i++) { var o = pies[i]; if (o.state === 'anim' && o.toPlate) arriveOnPlate(o, o.toPlate); }
          sweepPies();
          // поровну — выше тот, кто набрал раньше
          G.finish(G.players.slice().sort(function (a, b) { return (b.score - a.score) || ((a.data.scoreT || 0) - (b.data.scoreT || 0)); }));
        },

        draw: function (ctx) {
          var D = G.draw, i, p, d, pr, x, y, t = G.time || 0;
          // тарелки: портрет и счёт у флажка
          for (i = 0; i < plates.length; i++) {
            var pl = plates[i]; p = pl.owner;
            pr = T3.project(_v.set(pl.x, 0.3, pl.z)); if (pr.visible === false) continue;
            x = pr.x + pl.side * 138; y = pr.y - 6;
            var s = 1 + pl.bump * 0.25, w = 104 * s, h = 46 * s;
            ctx.fillStyle = 'rgba(43,26,61,0.85)'; D.rr(ctx, x - w / 2 + 4, y - h / 2 + 5, w, h, 16); ctx.fill();
            ctx.fillStyle = '#FFF8E7'; D.rr(ctx, x - w / 2, y - h / 2, w, h, 16); ctx.fill();
            ctx.lineWidth = 4; ctx.strokeStyle = p.color || G.INK; ctx.stroke();
            D.portrait(ctx, p.look, x - w / 2 + 24 * s, y, 36 * s, t);
            D.text(ctx, String(p.score), x + 18 * s, y + 1, { size: Math.round(28 * s), color: p.score < 0 ? G.CLOTH : G.INK });
            if (pl.stealK > 0 || pl.catK > 0) {
              var k = Math.max(pl.stealK, pl.catK);
              drawArc(ctx, x + w / 2 + 14, y, 15, k, pl.catK > pl.stealK ? '#F28C28' : '#9B5DE5');
              if (Math.floor(t * 6) % 2 === 0) D.text(ctx, pl.catK > pl.stealK ? 'Кот!' : 'Воруют!', x, y - h / 2 - 14, { size: 22, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: G.CLOTH });
            } else if (pl.guarded > 0) D.text(ctx, 'Охраняет!', x, y - h / 2 - 14, { size: 20, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: '#1E9E8F' });
          }
          // имена над головами (над стопкой), облачка
          for (i = 0; i < G.players.length; i++) {
            p = G.players[i]; d = p.data; if (!d.J || !d.b) continue;
            d.J.top(_v); _v.y += d.stack.length * STK + 0.1;
            pr = T3.project(_v); if (pr.visible === false) continue;
            x = pr.x; y = pr.y - 16;
            D.text(ctx, p.name, x, y, { size: 21, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: darker(p.color, 0.45) });
            if (d.stack.length >= MAXSTACK) D.text(ctx, 'полно!', x, y - 22, { size: 17, font: 'hand', color: '#FFE14D', outline: 4 });
            if (d.emo) {
              ctx.font = '22px Pangolin, cursive';
              var tw = ctx.measureText(d.emo).width + 22, ey = y - (d.stack.length >= MAXSTACK ? 58 : 40);
              ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x - tw / 2, ey - 16, tw, 32, 14); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
              D.text(ctx, d.emo, x, ey, { size: 22, font: 'hand' });
            }
          }
          // золотой пирожок на полу — метка «×3»
          for (i = 0; i < pies.length; i++) {
            var o = pies[i]; if (o.type !== T_GOLD || (o.state !== 'floor' && o.state !== 'fly')) continue;
            pr = T3.project(_v.set(o.x, o.y + 1.3, o.z)); if (pr.visible === false) continue;
            var bob = Math.sin(t * 6) * 5;
            D.text(ctx, '×3', pr.x, pr.y - 10 + bob, { size: 26, color: '#FFD23F', outline: 6 });
          }
          // кот с добычей
          if (catMesh && cat.state !== 'off' && cat.carry) {
            pr = T3.project(_v.set(cat.x, 2.3, cat.z));
            if (pr.visible !== false) D.text(ctx, 'Держи вора!', clamp(pr.x, 90, 1510), pr.y, { size: 22, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: '#F28C28' });
          }
        },

        destroy: function () {
          try { fx.dispose(); } catch (e) { /* уже освобождено */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          K.dispose(scene);
          [crustGeo, olGeo, fillGeo, crustMat, fillMat, olMat, puffGeo, puffMat].concat(own).forEach(function (x) { try { if (x && x.dispose) x.dispose(); } catch (e) { /* */ } });
          try { K.dispose(plateProto); } catch (e) { /* */ }
          for (var i = 0; i < G.players.length; i++) { var d = G.players[i].data; if (d) { d.J = null; d.b = null; d.stack = []; d.plate = null; d.goal = null; } }
          pies.length = 0; piePool.length = 0; plates.length = 0;
        },
      };
    },
  });
})();
