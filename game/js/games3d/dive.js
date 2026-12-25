/* ЖЕЛЕЙКИ — 3D-мини-игра «Прыжок с полки» (id 'dive', каждый за себя).
   Желейки прыгают с верхней кухонной полки и долго летят к столу. Джойстик — рулить, «Зонтик» (держать) —
   медленнее и точнее, «Нырок» — рывок вниз: сверху можно сбить соперника. По пути пончики-кольца (серия
   умножает) и ягоды, внизу торт-мишень 5/3/1. Три прыжка подряд, последнее приземление вдвое дороже.
   Приземлившиеся прыгают по торту и мешают остальным.
   Карты: 'kitchen' Кухня; 'hood' Вытяжка (столбы пара); 'pantry' Буфет (проходы между полками, колец больше). */
(function () {
  'use strict';
  if (!window.ZH) return;

  var PI = Math.PI, TAU = PI * 2, INK = '#2B1A3D';
  var MAPS = { kitchen: 'Кухня', hood: 'Вытяжка', pantry: 'Буфет' };
  var H = 84, JUMPS = 3, R = 0.85, SPREAD = 8, CT = 1.3;     // высота полки, радиус желейки, разброс стаи, верх торта
  var FALL = 5.6, FALL_UMB = 2.8, DIVE_V = 15, DIVE_T = 0.42, DIVE_CD = 2.2;
  var C5 = 1.35, C3 = 2.7, C1 = 4.3;                           // кольца мишени
  var RING_R = 1.75;                                           // радиус пончика (пролёт засчитывается внутри)
  var STEP = 1 / 120;
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function ease(k) { return k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) * (2 - 2 * k) / 2; }

  ZH.registerGame({
    id: 'dive', dim: '3d',
    name: 'Прыжок с полки',
    goal: 'Прыгайте с верхней полки! Пролетайте сквозь пончики, хватайте ягоды и приземляйтесь в центр торта. Три прыжка.',
    controls: 'Джойстик — рулить · держите «Зонтик» — падать медленно и точно · «Нырок» — вниз, сверху сбивает соперника',
    pad: { layout: 'move', a: 'Зонтик', b: 'Нырок' },
    time: 130, noTimer: true, sets: false, elimination: false, showScores: true,
    maps: Object.keys(MAPS).map(function (id) { return { id: id, name: MAPS[id] }; }),

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.65 : G.level;
      var MAP = MAPS[G.map] ? G.map : 'kitchen';
      var Z = 1 + ((G.roomy || 1) - 1) * 0.7;
      var HX = 9.4 * Z, HZ = 5.6 * Z;
      var own = [];
      function keep(x) { own.push(x); return x; }

      var S = K.scene({ size: Math.max(HX, HZ) + 5, mapSize: 1024, fog: false, fov: 40 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);

      var _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3();
      var _v = new V3(), _v2 = new V3(), _c = new THREE.Color();
      function compose(x, y, z, rx, ry, rz, sx, sy, sz) {
        _e.set(rx, ry, rz); _q.setFromEuler(_e);
        return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy == null ? sx : sy, sz == null ? sx : sz));
      }

      /* ---------- обводка для пачек: та же форма, раздутая по сглаженным нормалям ---------- */
      var inkMat = keep(new THREE.MeshBasicMaterial({ color: K.color(INK), side: THREE.BackSide, toneMapped: false }));
      function inked(g, w) {
        var o = g.clone(), p = o.attributes.position, n = g.attributes.normal, map = {}, keys = [], i, a;
        for (i = 0; i < p.count; i++) {
          var k = Math.round(p.getX(i) * 300) + ',' + Math.round(p.getY(i) * 300) + ',' + Math.round(p.getZ(i) * 300);
          keys[i] = k; a = map[k] || (map[k] = [0, 0, 0]);
          a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i);
        }
        for (i = 0; i < p.count; i++) {
          a = map[keys[i]]; var l = Math.hypot(a[0], a[1], a[2]) || 1;
          p.setXYZ(i, p.getX(i) + a[0] / l * w, p.getY(i) + a[1] / l * w, p.getZ(i) + a[2] / l * w);
        }
        return keep(o);
      }
      var vcm = keep(K.lit({ vertexColors: true, roughness: 0.35 }));
      var lines = [];
      // пачка одинаковых предметов: тело + обводка, всего два вызова отрисовки
      function pool(parts, n, w, colored) {
        var tmp = K.build(parts, { outline: false }), g = keep(tmp.geometry);
        var m = new THREE.InstancedMesh(g, vcm, n);
        m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        var o = null;
        if (w) {
          o = new THREE.InstancedMesh(inked(g, w), inkMat, n); o.frustumCulled = false; o.instanceMatrix = m.instanceMatrix; o.renderOrder = 5;
          scene.add(o); lines.push(o);
        }
        for (var i = 0; i < n; i++) { m.setMatrixAt(i, compose(0, -999, 0, 0, 0, 0, 0.001)); if (colored) m.setColorAt(i, _c.set('#FFFFFF')); }
        scene.add(m);
        return {
          mesh: m, n: n,
          set: function (i, mat) { m.setMatrixAt(i, mat); },
          color: function (i, c) { m.setColorAt(i, c); if (m.instanceColor) m.instanceColor.needsUpdate = true; },
          count: function (k) { m.count = k; if (o) o.count = k; m.instanceMatrix.needsUpdate = true; },
        };
      }

      /* ---------------- комната: стол, стены, убранство ---------------- */
      function canvas(w, h, draw) {
        var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        return t;
      }
      (function () {
        var cloth = K.gingham('#E2545F', 8).clone(); keep(cloth);
        cloth.repeat.set((HX * 2 + 14) / 9, (HZ * 2 + 14) / 9); cloth.needsUpdate = true;
        var table = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2 + 14, HZ * 2 + 14), K.lit({ map: cloth, roughness: 0.9 }));
        table.rotation.x = -PI / 2; table.receiveShadow = true; scene.add(table);
        var floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), K.mat('#E3C9A2', { rough: 0.95 }));
        floor.rotation.x = -PI / 2; floor.position.y = -0.3; scene.add(floor);

        var TILE = { kitchen: ['#FFF1D6', '#FFE6BE', '#F4D3A4'], hood: ['#E2F1F2', '#CBE6E9', '#A9CFD6'], pantry: ['#F6E3CF', '#EDD2B5', '#D8B08C'] }[MAP];
        function tiles(rx, ry) {
          var t = canvas(256, 256, function (x) {
            x.fillStyle = TILE[2]; x.fillRect(0, 0, 256, 256);
            for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) {
              x.fillStyle = TILE[(i + j) % 2]; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
              x.fillStyle = 'rgba(255,255,255,0.45)'; x.fillRect(i * 64 + 7, j * 64 + 7, 22, 4);
            }
          });
          t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
          return t;
        }
        var wh = H + 40, ww = HX * 2 + 8, wd = HZ * 2 + 12;
        function wall(w, x, z, ry) {
          var m = new THREE.Mesh(new THREE.PlaneGeometry(w, wh), new THREE.MeshBasicMaterial({ map: tiles(w / 9, wh / 9), color: K.color('#F4EEE6') }));
          m.position.set(x, wh / 2 - 0.3, z); m.rotation.y = ry; scene.add(m);
        }
        wall(ww, 0, -HZ - 3, 0);
        wall(wd, -HX - 4, 3, PI / 2);
        wall(wd, HX + 4, 3, -PI / 2);
      })();

      // полочки с банками и крючки со сковородками на стенах — по ним видно скорость
      var decoShelf = pool([
        P(K.rbox(3.6, 0.3, 1.1, 0.1, 1), '#B9814F', [0, 0, 0.5]),
        P(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 10), '#FF6F91', [-1.1, 0.7, 0.5]),
        P(new THREE.CylinderGeometry(0.5, 0.5, 0.22, 10), '#FFF4D8', [-1.1, 1.36, 0.5]),
        P(new THREE.CylinderGeometry(0.38, 0.38, 0.8, 10), '#2EC4B6', [0.1, 0.55, 0.5]),
        P(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 10), '#D7263D', [0.1, 1.03, 0.5]),
        P(new THREE.SphereGeometry(0.55, 10, 8), '#FFD23F', [1.2, 0.6, 0.5], null, [1, 0.85, 1]),
      ], 24, 0.06);
      var decoPan = pool([
        P(new THREE.CylinderGeometry(1.1, 1.0, 0.35, 16), '#5B506E', [0, 0, 0.35], [PI / 2, 0, 0]),
        P(new THREE.CylinderGeometry(0.82, 0.82, 0.1, 16), '#7A6E8E', [0, 0, 0.55], [PI / 2, 0, 0]),
        P(K.rbox(0.36, 1.9, 0.26, 0.1, 1), '#8A5A33', [0, 1.9, 0.3]),
        P(new THREE.SphereGeometry(0.18, 8, 6), '#D9E2EA', [0, 2.95, 0.35]),
      ], 24, 0.06);
      var deco = [];
      (function () {
        var n = 0;
        for (var y = 7; y < H + 6; y += 5.5, n++) {
          var side = n % 3;   // 0 — задняя стена, 1 — левая, 2 — правая
          var t = rnd(-0.75, 0.75);
          deco.push({ kind: n % 2, y: y, x: side === 0 ? t * HX : (side === 1 ? -HX - 4 : HX + 4), z: side === 0 ? -HZ - 3 : t * HZ, ry: side === 0 ? 0 : (side === 1 ? PI / 2 : -PI / 2) });
          if (side !== 0) deco.push({ kind: (n + 1) % 2, y: y + 2.7, x: rnd(-0.8, 0.8) * HX, z: -HZ - 3, ry: 0 });
        }
      })();

      /* ---------------- торт-мишень ---------------- */
      var cake = new THREE.Group(); scene.add(cake);
      (function () {
        var parts = [
          P(new THREE.CylinderGeometry(C1 + 0.55, C1 + 0.65, 0.25, 40), '#FFFFFF', [0, 0.14, 0]),
          P(new THREE.CylinderGeometry(C1, C1 + 0.05, CT - 0.2, 40), '#C9793F', [0, (CT - 0.2) / 2 + 0.2, 0]),
          P(new THREE.CylinderGeometry(C1 + 0.04, C1 + 0.04, 0.28, 40), '#FFF4D8', [0, CT * 0.55, 0]),
          P(new THREE.TorusGeometry(C1 - 0.05, 0.2, 6, 40), '#FF8FB1', [0, CT - 0.08, 0], [PI / 2, 0, 0]),
        ];
        for (var i = 0; i < 14; i++) {
          var a = i / 14 * TAU;
          parts.push(P(new THREE.SphereGeometry(0.22, 8, 6), '#D7263D', [Math.cos(a) * (C1 - 0.05), CT + 0.2, Math.sin(a) * (C1 - 0.05)]));
        }
        cake.add(K.build(parts, { shiny: true, outline: 0.07 }));
        var top = canvas(512, 512, function (x) {
          var k = 256 / C1;
          function disc(r, c) { x.fillStyle = c; x.beginPath(); x.arc(256, 256, r * k, 0, TAU); x.fill(); x.lineWidth = 9; x.strokeStyle = INK; x.stroke(); }
          disc(C1 - 0.02, '#FF8FB1'); disc(C3, '#FFF4D8'); disc(C5, '#E5283E');
          x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
          function num(s, px, py, size, col) { x.font = size + 'px "Dela Gothic One", sans-serif'; x.lineWidth = 10; x.strokeStyle = INK; x.strokeText(s, px, py); x.fillStyle = col; x.fillText(s, px, py); }
          num('5', 256, 260, 100, '#FFE14D');
          num('3', 256, 256 + (C5 + C3) / 2 * k, 62, '#FF4F79');
          num('1', 256, 256 + (C3 + C1) / 2 * k, 58, '#FFFFFF');
        });
        var m = new THREE.Mesh(new THREE.CircleGeometry(C1 - 0.12, 40), K.lit({ map: top, roughness: 0.7 }));
        m.rotation.x = -PI / 2; m.position.y = CT + 0.01; m.receiveShadow = true; cake.add(m);
      })();
      var cakeAt = { x: 0, z: 0 };
      function groundAt(x, z) { return Math.hypot(x - cakeAt.x, z - cakeAt.z) < C1 + 0.1 ? CT : 0; }

      /* ---------------- верхняя полка (старт) ---------------- */
      var startShelf = K.build([
        P(K.rbox(HX * 2 + 1, 0.55, 3.0, 0.2, 2), '#B9814F', [0, -0.28, 0]),
        P(K.rbox(HX * 2 + 1.1, 0.18, 0.3, 0.08, 1), '#8A5A33', [0, -0.3, 1.5]),
        P(new THREE.CylinderGeometry(0.55, 0.65, 1.5, 12), '#4D6BFE', [-HX + 0.2, 0.75, -0.9]),
        P(new THREE.CylinderGeometry(0.62, 0.62, 0.25, 12), '#FFF4D8', [-HX + 0.2, 1.62, -0.9]),
        P(new THREE.CylinderGeometry(0.7, 0.55, 1.1, 12), '#FF6F91', [HX - 0.3, 0.55, -0.9]),
        P(new THREE.TorusGeometry(0.34, 0.1, 6, 12, PI), '#FF6F91', [HX + 0.35, 0.55, -0.9], [0, 0, -PI / 2]),
      ], { outline: 0.06 });
      scene.add(startShelf);

      /* ---------------- пачки: пончики, ягоды, полки, половники, люстра, пар ---------------- */
      var donutParts = [
        P(new THREE.TorusGeometry(RING_R, 0.36, 8, 30), '#E8A857', [0, 0, 0], [PI / 2, 0, 0]),
        P(new THREE.TorusGeometry(RING_R, 0.31, 8, 30), '#FF4F79', [0, 0.14, 0], [PI / 2, 0, 0]),
      ];
      (function () {
        var cols = ['#FFFFFF', '#FFE14D', '#4D6BFE', '#2EC4B6'];
        for (var i = 0; i < 18; i++) {
          var a = i / 18 * TAU, rr = RING_R + (i % 3 - 1) * 0.14;
          donutParts.push(P(new THREE.BoxGeometry(0.26, 0.09, 0.09), cols[i % 4], [Math.cos(a) * rr, 0.45, Math.sin(a) * rr], [0, i * 2.3, 0]));
        }
      })();
      var donuts = pool(donutParts, 24, 0.09, true);
      var berries = pool([
        P(new THREE.SphereGeometry(0.52, 12, 9), '#E5283E', [0, 0, 0], null, [1, 1.1, 1]),
        P(new THREE.ConeGeometry(0.4, 0.24, 6), '#3BB273', [0, 0.62, 0]),
        P(new THREE.SphereGeometry(0.13, 6, 5), '#FFC2CE', [-0.2, 0.22, 0.42]),
      ], 32, 0.08);
      var SW = 6.4, SD = 3.0;   // полка: ширина и глубина
      function board(extra) {
        return [P(K.rbox(SW, 0.55, SD, 0.18, 2), '#C98B55', [0, 0, 0]), P(K.rbox(SW + 0.1, 0.18, 0.28, 0.07, 1), '#8A5A33', [0, -0.02, SD / 2])].concat(extra);
      }
      var shelfA = pool(board([
        P(new THREE.CylinderGeometry(1.0, 0.75, 0.18, 16), '#FFFFFF', [-1.9, 0.38, -0.2]),
        P(new THREE.CylinderGeometry(1.0, 0.75, 0.18, 16), '#EAF2FF', [-1.9, 0.58, -0.2]),
        P(new THREE.TorusGeometry(0.82, 0.05, 5, 20), '#4D6BFE', [-1.9, 0.68, -0.2], [PI / 2, 0, 0]),
        P(new THREE.CylinderGeometry(0.55, 0.42, 0.95, 12), '#2EC4B6', [0.3, 0.76, -0.4]),
        P(new THREE.TorusGeometry(0.28, 0.09, 6, 12, PI), '#2EC4B6', [0.82, 0.76, -0.4], [0, 0, -PI / 2]),
        P(new THREE.CylinderGeometry(0.42, 0.34, 0.75, 12), '#FFD23F', [2.0, 0.66, 0.2]),
      ]), 14, 0.08);
      var shelfB = pool(board([
        P(new THREE.CylinderGeometry(0.6, 0.6, 1.1, 12), '#9B5DE5', [-2.0, 0.83, -0.3]),
        P(new THREE.CylinderGeometry(0.66, 0.66, 0.22, 12), '#FFF4D8', [-2.0, 1.48, -0.3]),
        P(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 12), '#FF8A3D', [-0.6, 0.72, 0.1]),
        P(new THREE.CylinderGeometry(0.56, 0.56, 0.2, 12), '#D7263D', [-0.6, 1.26, 0.1]),
        P(new THREE.SphereGeometry(0.8, 14, 10), '#FF6F91', [1.6, 0.85, -0.1], null, [1, 0.75, 1]),
        P(new THREE.SphereGeometry(0.2, 8, 6), '#FFF4D8', [1.6, 1.52, -0.1]),
        P(new THREE.CylinderGeometry(0.1, 0.22, 1.0, 8), '#FF6F91', [2.45, 0.95, -0.1], [0, 0, -0.8]),
      ]), 14, 0.08);
      var ladles = pool([
        P(K.rbox(7.0, 0.3, 0.55, 0.14, 2), '#D9E2EA', [-0.9, 0, 0]),
        P(K.rbox(1.9, 0.42, 0.72, 0.18, 2), '#D7263D', [-3.6, 0, 0]),
        P(new THREE.SphereGeometry(1.35, 18, 9, 0, TAU, PI / 2, PI / 2), '#B8C6D2', [3.6, 0.3, 0]),
        P(new THREE.CircleGeometry(1.22, 18), '#FFB627', [3.6, 0.2, 0], [-PI / 2, 0, 0]),
        P(new THREE.TorusGeometry(1.35, 0.13, 6, 22), '#EEF4F8', [3.6, 0.3, 0], [PI / 2, 0, 0]),
      ], 5, 0.08);
      var CH_R = 3.0;
      var chandParts = [P(new THREE.TorusGeometry(CH_R, 0.3, 8, 36), '#F2C14E', [0, 0, 0], [PI / 2, 0, 0]),
        P(new THREE.TorusGeometry(CH_R * 0.72, 0.07, 5, 30), '#F2C14E', [0, -0.5, 0], [PI / 2, 0, 0])];
      for (var ci = 0; ci < 6; ci++) {
        var ca = ci / 6 * TAU, cx0 = Math.cos(ca) * CH_R, cz0 = Math.sin(ca) * CH_R;
        chandParts.push(P(new THREE.CylinderGeometry(0.32, 0.22, 0.22, 10), '#D9A33A', [cx0, 0.35, cz0]));
        chandParts.push(P(new THREE.CylinderGeometry(0.15, 0.15, 0.75, 8), '#FFF4D8', [cx0, 0.82, cz0]));
        chandParts.push(P(new THREE.SphereGeometry(0.19, 8, 6), '#FF8A3D', [cx0, 1.4, cz0], null, [1, 1.7, 1]));
        chandParts.push(P(new THREE.SphereGeometry(0.17, 8, 6), '#9EE7F2', [Math.cos(ca + 0.5) * CH_R * 0.86, -0.65, Math.sin(ca + 0.5) * CH_R * 0.86], null, [1, 1.6, 1]));
      }
      var chand = pool(chandParts, 2, 0.08);
      var puffG = keep(new THREE.IcosahedronGeometry(1, 1));
      var puffM = keep(new THREE.MeshBasicMaterial({ color: K.color('#A9DCEE'), transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
      var PUFFS = 14, STEAMS = 5;
      var puffs = new THREE.InstancedMesh(puffG, puffM, PUFFS * STEAMS); puffs.frustumCulled = false; puffs.renderOrder = 3; scene.add(puffs);
      var pots = pool([
        P(new THREE.CylinderGeometry(1.7, 1.45, 1.3, 18), '#4D6BFE', [0, 0, 0]),
        P(new THREE.TorusGeometry(1.7, 0.16, 6, 24), '#EEF4F8', [0, 0.66, 0], [PI / 2, 0, 0]),
        P(new THREE.CircleGeometry(1.55, 18), '#FFE9A8', [0, 0.55, 0], [-PI / 2, 0, 0]),
        P(K.rbox(0.7, 0.3, 0.6, 0.12, 1), '#2B1A3D', [-1.85, 0.3, 0]),
        P(K.rbox(0.7, 0.3, 0.6, 0.12, 1), '#2B1A3D', [1.85, 0.3, 0]),
      ], STEAMS, 0.08);

      /* ---------------- метки под желейками и зонтики ---------------- */
      var markG = keep(new THREE.RingGeometry(0.55, 0.92, 24)); markG.rotateX(-PI / 2);
      var markInkG = keep(new THREE.RingGeometry(0.43, 1.05, 24)); markInkG.rotateX(-PI / 2);
      var markM = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
      var markInkM = keep(new THREE.MeshBasicMaterial({ color: K.color(INK), transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
      var dashG = keep(new THREE.BoxGeometry(0.17, 0.42, 0.17));
      var dashM = keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
      var NP = G.players.length, DN = 8;
      function inst(g, m, n, order) { var x = new THREE.InstancedMesh(g, m, n); x.frustumCulled = false; x.renderOrder = order; scene.add(x); return x; }
      var marks = inst(markG, markM, NP, 4), markInk = inst(markInkG, markInkM, NP, 3), dashes = inst(dashG, dashM, NP * DN, 4);
      var umbParts = [P(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 6), '#FFE9A8', [0, -0.55, 0]), P(new THREE.SphereGeometry(0.17, 8, 6), '#FFE9A8', [0, 0.78, 0])];
      for (var ui = 0; ui < 10; ui++) umbParts.push(P(new THREE.ConeGeometry(1.45, 0.75, 3, 1, true, ui / 10 * TAU, TAU / 10), ui % 2 ? '#FFFFFF' : '#C9C2D8', [0, 0.32, 0]));
      var umbMat = keep(K.lit({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
      var umbG = keep(K.build(umbParts, { outline: false }).geometry);
      var umbs = inst(umbG, umbMat, NP, 0);
      var umbRim = keep(new THREE.TorusGeometry(1.45, 0.06, 4, 20)); umbRim.rotateX(PI / 2); umbRim.translate(0, -0.05, 0);
      var rims = inst(umbRim, inkMat.clone(), NP, 5); keep(rims.material); rims.material.side = THREE.FrontSide;
      (function () {
        G.players.forEach(function (p, i) {
          marks.setColorAt(i, K.color(p.color)); umbs.setColorAt(i, K.color(p.color));
          for (var k = 0; k < DN; k++) dashes.setColorAt(i * DN + k, K.color(p.color));
        });
      })();

      var fx = K.fx(scene, { groundAt: function () { return null; }, max: 160 });
      // прогрев красок частиц: далеко под столом, пока идёт заставка
      ['drops', 'confetti', 'stars', 'hearts'].forEach(function (k) { fx.burst(k, { x: 0, y: -999, z: 0 }, { n: 2 }); });

      /* ---------------- трасса ---------------- */
      var C = null;
      function generate(j) {
        var c = { rings: [], berries: [], shelves: [], ladles: [], chands: [], steams: [] };
        var i, n = MAP === 'pantry' ? 11 : 8, top = H - 11, bottom = 12, step = (top - bottom) / (n - 1);
        var x = rnd(-0.3, 0.3) * HX, z = rnd(-0.4, 0.4) * HZ, sx = Math.random() < 0.5 ? -1 : 1;
        var lx = HX - RING_R - 0.4, lz = HZ - RING_R - 0.2;
        for (i = 0; i < n; i++) {
          // змейка: каждый следующий в стороне, чтобы приходилось рулить
          x += sx * rnd(3.5, 6.5); if (Math.abs(x) > lx) { sx = -sx; x += sx * 2 * (Math.abs(x) - lx); }
          x = clamp(x, -lx, lx); z = clamp(z + rnd(-4, 4), -lz, lz);
          if (Math.random() < 0.3) sx = -sx;
          c.rings.push({ x: x, y: top - i * step, z: z, pulse: 0, id: i });
        }
        // ягоды: по дуге между кольцами и чуть в стороне
        for (i = 0; i < n - 1; i++) {
          var a = c.rings[i], b = c.rings[i + 1];
          c.berries.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, on: true });
          c.berries.push({ x: clamp(-(a.x + b.x) / 2 + rnd(-2, 2), -lx, lx), y: a.y - step * 0.7, z: rnd(-lz, lz), on: true });
        }
        function gapY(k) { return c.rings[k].y - step * 0.55; }   // под кольцом k
        function away(k) {   // место в стороне от следующего кольца
          var r2 = c.rings[Math.min(n - 1, k + 1)], px = r2.x > 0 ? rnd(-lx, r2.x - 6) : rnd(r2.x + 6, lx);
          return { x: clamp(px, -HX + 2, HX - 2), z: rnd(-lz, lz) };
        }
        var q, s;
        if (MAP === 'pantry') {
          // полки от стены до стены с проходом; пролёт чуть ниже проход задаёт следующее кольцо
          for (i = 1 + (j === 0 ? 1 : 0); i < n - 1; i += j === 2 ? 2 : 3) {
            var r1 = c.rings[i], r2 = c.rings[i + 1], gx = (r1.x + r2.x) / 2, gw = (j === 2 ? 4.2 : 5) + Math.abs(r1.x - r2.x) / 4;
            var gy = gapY(i), k2 = 0;
            for (s = gx - gw - SW / 2; s > -HX - SW / 2 + 1.5; s -= SW + 0.15) c.shelves.push({ x: s, y: gy, z: r2.z * 0.6, t: k2++ % 2 });
            for (s = gx + gw + SW / 2; s < HX + SW / 2 - 1.5; s += SW + 0.15) c.shelves.push({ x: s, y: gy, z: r2.z * 0.6, t: k2++ % 2 });
          }
        } else {
          var every = MAP === 'hood' ? [2, 5] : (j === 0 ? [1, 3, 5] : [0, 2, 4, 6]);
          every.forEach(function (k, m) { if (k >= n - 1) return; q = away(k); c.shelves.push({ x: q.x, y: gapY(k), z: q.z, t: m % 2 }); });
          if (MAP === 'kitchen') {
            (j === 0 ? [4] : (j === 1 ? [1, 3, 5] : [1, 5])).forEach(function (k, m) {
              var r1 = c.rings[k], r2 = c.rings[k + 1];
              c.ladles.push({ x: (r1.x + r2.x) / 2 + rnd(-1.5, 1.5), y: gapY(k) - 0.6, z: (r1.z + r2.z) / 2, a: rnd(0, TAU), w: (m % 2 ? -1 : 1) * rnd(0.6, 1.0 + j * 0.25) });
            });
            if (j > 0) { var k3 = j === 1 ? 6 : 3, ra = c.rings[k3], rb = c.rings[k3 + 1]; c.chands.push({ x: (ra.x + rb.x) / 2 * 0.5, y: gapY(k3) - 0.4, z: (ra.z + rb.z) / 4, take: {} }); }
          } else {
            (j === 0 ? [1, 4] : (j === 1 ? [0, 3, 5] : [1, 3, 4, 6])).forEach(function (k, m) {
              var r2 = c.rings[k + 1], side = m % 2 ? 1 : -1;
              c.steams.push({ x: clamp(r2.x + (Math.abs(r2.x + side * 3.6) > HX - 2 ? -side : side) * rnd(3.2, 4), -HX + 2.2, HX - 2.2), z: clamp(r2.z + rnd(-1.5, 1.5), -HZ + 2, HZ - 2), y0: r2.y - 1, y1: r2.y + step * 1.15, r: 2.4, ph: rnd(0, 9) });
            });
            if (j === 2) c.ladles.push({ x: 0, y: gapY(2) - 0.5, z: 0, a: 0, w: 0.9 });
          }
        }
        C = c;
        // торт: подальше от середины
        cakeAt.x = rnd(-0.55, 0.55) * HX; cakeAt.z = (Math.random() < 0.5 ? -1 : 1) * Math.max(0, Math.min(HZ - C1 * 0.75, rnd(2.6, 3.6)));
        cake.position.set(cakeAt.x, 0, cakeAt.z);
      }

      /* ---------------- игроки ---------------- */
      var list = [];
      var phase = 'ready', pt = 0, jump = 0, T = 0, fallT = 0, acc = 0, camY = H, over = false, camK = 1, landedN = 0, statusT = 0, celebT = 0;
      var trauma = 0, hello = null, lo = H, hi = H, avg = H, champ = null, sndT = 0;
      var dbg = G.diveDbg = { rings: 0, berries: 0, hits: 0, bonks: 0, bumps: 0, cake: [0, 0, 0, 0], falls: [] };

      function status(s, dur) { G.status(s); statusT = dur || 0; }
      function popAt(text, x, y, z, col) { var pr = T3.project(_v2.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function gain(p, n) { n = Math.max(n, -p.score); p.score += n; p.data.jumpPts += n; return n; }
      function shake(k) { trauma = Math.min(1, trauma + k); }

      function spawnX(i) { var sp = Math.min(2.5, (HX * 2 - 3.4) / Math.max(1, NP)); return (i - (NP - 1) / 2) * sp; }
      function toShelf(d, i) {
        var b = d.b; b.x = spawnX(i); b.z = 0.2; b.y = H + R; b.vx = b.vy = b.vz = 0;
        d.air = true; d.ready = true; d.got = 0; d.streak = 0; d.streakT = 0; d.tumble = 0; d.dive = 0; d.cd = 0.5; d.stop = 0; d.ring = 0; d.landT = -1; d.umb = 0; d.err = null;
        d.jumpPts = 0; d.guard = 0; d.shove = 0; d.grounded = true; d.chGot = false; d.say = null; d.sayT = 0;
      }
      function say(d, s, t) { d.say = s; d.sayT = t || 1; }

      function beginJump(j) {
        jump = j; phase = 'ready'; pt = 0; fallT = 0; landedN = 0; camY = H;
        list.forEach(function (p, i) { toShelf(p.data, i); });
        hello = j === 0 ? '«Зонтик» — медленнее, «Нырок» — вниз!' : (j === 1 ? 'Прыжок 2 из 3' : 'Последний прыжок! Торт — вдвойне!');
      }
      function leap() {
        phase = 'fall'; pt = 0;
        list.forEach(function (p) { var d = p.data, b = d.b; b.vy = rnd(4, 5); b.vz = rnd(1.5, 3); b.vx = rnd(-0.8, 0.8); d.ready = false; d.grounded = false; });
        G.sfx('whistle', { vol: 0.4 }); G.sfx('boing', { vol: 0.5 });
      }

      /* ---------------- удары ---------------- */
      function crash(p, nx, ny, nz, speed) {
        var d = p.data, b = d.b;
        if (speed < 1.2) return;
        if (d.guard > 0) return;
        d.guard = 0.5; d.tumble = 0.75; d.streak = 0; d.stop = 0.06; d.dive = 0;
        d.J.hit(clamp(speed / 10, 0.45, 0.9), nx, nz);
        fx.burst('stars', { x: b.x - nx * R, y: b.y - ny * R, z: b.z - nz * R }, { n: 6, power: 0.5 });
        fx.burst('drops', { x: b.x, y: b.y, z: b.z }, { color: p.color, n: 7, power: 0.35 });
        G.sfx('splat', { vol: 0.4, pitch: 1.3 }); G.sfx('bump', { vol: 0.45, pitch: 0.8 });
        G.buzz(p, 90); shake(0.22); G.shake(3); dbg.hits++;
        if (Math.random() < 0.5) say(d, pick(['Ой!', 'Бум!', 'Мой бок!', 'Кто тут?']), 0.9);
      }
      // выталкивает шар из препятствия по нормали и отражает скорость
      function bounceOff(p, nx, ny, nz, pen, svx, svz) {
        var b = p.data.b;
        b.x += nx * pen; b.y += ny * pen; b.z += nz * pen;
        var vn = (b.vx - (svx || 0)) * nx + b.vy * ny + (b.vz - (svz || 0)) * nz;
        if (vn >= 0) return;
        b.vx -= 1.55 * vn * nx; b.vy -= 1.55 * vn * ny; b.vz -= 1.55 * vn * nz;
        crash(p, nx, ny, nz, -vn);
      }
      function hitBox(p, x0, x1, y0, y1, z0, z1) {
        var b = p.data.b, qx = clamp(b.x, x0, x1), qy = clamp(b.y, y0, y1), qz = clamp(b.z, z0, z1);
        var dx = b.x - qx, dy = b.y - qy, dz = b.z - qz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= R * R) return false;
        if (d2 > 1e-6) { var l = Math.sqrt(d2); bounceOff(p, dx / l, dy / l, dz / l, R - l); if (dy / l > 0.8) slideOff(p, x0, x1, z0, z1); }
        else { bounceOff(p, 0, 1, 0, y1 + R - b.y); slideOff(p, x0, x1, z0, z1); }
        return true;
      }
      // на полке не залёживаемся: отпрыгиваем к ближнему краю (но не в стену)
      function slideOff(p, x0, x1, z0, z1) {
        var b = p.data.b;
        var front = z1 - b.z, back = b.z - z0 + (z0 - R < -HZ ? 99 : 0), left = b.x - x0 + (x0 - R < -HX ? 99 : 0), right = x1 - b.x + (x1 + R > HX ? 99 : 0);
        var m = Math.min(front, back, left, right);
        b.vy = Math.max(b.vy, 3.5);
        if (m === front) b.vz = Math.max(b.vz, 5); else if (m === back) b.vz = Math.min(b.vz, -5); else if (m === left) b.vx = Math.min(b.vx, -5); else b.vx = Math.max(b.vx, 5);
      }
      function hitBall(p, x, y, z, r, svx, svz) {
        var b = p.data.b, dx = b.x - x, dy = b.y - y, dz = b.z - z, d = Math.hypot(dx, dy, dz), min = R + r;
        if (d >= min || d < 1e-6) return false;
        bounceOff(p, dx / d, dy / d, dz / d, min - d, svx, svz);
        return true;
      }
      function obstacles(p) {
        var d = p.data, b = d.b, i, o;
        for (i = 0; i < C.shelves.length; i++) {
          o = C.shelves[i];
          if (b.y > o.y + 3 || b.y < o.y - 2) continue;
          hitBox(p, o.x - SW / 2, o.x + SW / 2, o.y - 0.28, o.y + 0.75, o.z - SD / 2, o.z + SD / 2);
        }
        for (i = 0; i < C.ladles.length; i++) {
          o = C.ladles[i];
          if (Math.abs(b.y - o.y) > 3) continue;
          var ux = Math.cos(o.a), uz = -Math.sin(o.a);
          var t = clamp((b.x - o.x) * ux + (b.z - o.z) * uz, -4.4, 2.4);
          hitBall(p, o.x + ux * t, o.y, o.z + uz * t, 0.34, o.w * uz * -t * -1, o.w * -ux * t);
          hitBall(p, o.x + ux * 3.6, o.y - 0.3, o.z + uz * 3.6, 1.2, o.w * uz * 3.6, -o.w * ux * 3.6);
        }
        for (i = 0; i < C.chands.length; i++) {
          o = C.chands[i];
          if (Math.abs(b.y - o.y) > 2.5) continue;
          var ex = b.x - o.x, ez = b.z - o.z, e = Math.hypot(ex, ez) || 1e-3;
          hitBall(p, o.x + ex / e * CH_R, o.y, o.z + ez / e * CH_R, 0.42);
        }
        for (i = 0; i < C.steams.length; i++) {
          o = C.steams[i];
          var sx = b.x - o.x, sz = b.z - o.z, pot = o.y0 - 1.2;
          if (Math.abs(b.y - pot) < 1.6) hitBox(p, o.x - 1.45, o.x + 1.45, pot - 0.65, pot + 0.7, o.z - 1.45, o.z + 1.45);
        }
      }
      function steamAt(b) {
        for (var i = 0; i < C.steams.length; i++) {
          var o = C.steams[i];
          if (b.y > o.y0 - 0.5 && b.y < o.y1 && (b.x - o.x) * (b.x - o.x) + (b.z - o.z) * (b.z - o.z) < o.r * o.r) return o;
        }
        return null;
      }

      /* ---------------- подбор ---------------- */
      function collect(p, y0) {
        var d = p.data, b = d.b, i, o;
        for (i = 0; i < C.rings.length; i++) {
          o = C.rings[i];
          if (!(y0 >= o.y && b.y < o.y) || (d.got & (1 << o.id))) continue;
          if (Math.hypot(b.x - o.x, b.z - o.z) > RING_R + 0.2) continue;
          d.got |= 1 << o.id; d.streak = d.streakT > 0 ? d.streak + 1 : 1; d.streakT = (MAP === 'pantry' ? 2.6 : 3.4);
          var n = gain(p, d.streak >= 5 ? 3 : (d.streak >= 3 ? 2 : 1));
          o.pulse = 1; dbg.rings++; d.J.poke(0, 0, 0.35);
          popAt(d.streak === 3 || d.streak === 5 ? 'Серия! +' + n : '+' + n, b.x, b.y + 1.6, b.z, p.color === '#FFFFFF' ? '#FF4F79' : p.color);
          fx.burst('confetti', { x: o.x, y: o.y, z: o.z }, { n: 9, power: 0.2, colors: [p.color, '#FFFFFF', '#FFD23F'] });
          G.sfx('pop', { vol: 0.5, pitch: 0.9 + d.streak * 0.12 }); G.buzz(p, 25);
        }
        for (i = 0; i < C.berries.length; i++) {
          o = C.berries[i];
          if (!o.on || Math.abs(b.y - o.y) > 1.3) continue;
          if (Math.hypot(b.x - o.x, b.z - o.z) > R + 0.65) continue;
          o.on = false; gain(p, 1); dbg.berries++;
          popAt('+1', o.x, o.y + 0.8, o.z, '#D7263D');
          fx.burst('drops', o, { color: '#E5283E', n: 6, power: 0.25 });
          G.sfx('plop', { vol: 0.5, pitch: 1.4 });
        }
        if (!d.chGot) for (i = 0; i < C.chands.length; i++) {   // сквозь середину люстры
          o = C.chands[i];
          if (y0 >= o.y && b.y < o.y && Math.hypot(b.x - o.x, b.z - o.z) < CH_R - 0.6) { d.chGot = true; gain(p, 3); popAt('Сквозь люстру! +3', b.x, b.y + 1.5, b.z, '#D9A33A'); G.sfx('coin', { vol: 0.5 }); fx.burst('stars', b, { n: 8, power: 0.6 }); }
        }
      }

      function land(p) {
        var d = p.data, b = d.b, dist = Math.hypot(b.x - cakeAt.x, b.z - cakeAt.z), speed = -b.vy;
        var base = dist <= C5 ? 5 : (dist <= C3 ? 3 : (dist <= C1 ? 1 : 0));
        d.air = false; d.landT = fallT; d.dive = 0; d.tumble = 0; d.grounded = true; d.dist = Math.min(dist, 9); d.off += d.dist;
        b.y = groundAt(b.x, b.z) + R; b.vy = 0; b.vx *= 0.25; b.vz *= 0.25; d.cd = 0.5; d.stop = 0.07;
        var mult = jump === JUMPS - 1 ? 2 : 1, n = gain(p, base * mult);
        dbg.cake[base === 5 ? 0 : (base === 3 ? 1 : (base === 1 ? 2 : 3))]++;
        d.J.squash(clamp(speed / 9, 0.6, 1));
        say(d, base === 5 ? 'В яблочко!' : (base === 3 ? 'Отлично!' : (base === 1 ? 'Есть!' : 'Шлёп!')), 1.6);
        if (n > 0) popAt('+' + n, b.x, b.y + 2, b.z, base === 5 ? '#D9A33A' : '#1E9E8F');
        fx.burst('drops', { x: b.x, y: b.y - R + 0.2, z: b.z }, { color: base ? '#FFF4D8' : p.color, n: 10 + base * 2, power: 0.45 });
        if (base === 5) { fx.burst('confetti', { x: b.x, y: b.y, z: b.z }, { n: 36, power: 0.5 }); G.sfx('fanfare', { vol: 0.45, pitch: 1.4 }); }
        G.sfx('splat', { vol: 0.55, pitch: base ? 1.1 : 0.7 }); G.buzz(p, 60 + base * 25); shake(0.15 + base * 0.03); G.shake(3);
        landedN++;
      }

      /* ---------------- ход игры (подшаг 1/120) ---------------- */
      function flyStep(p, inp, h) {
        var d = p.data, b = d.b;
        if (d.stop > 0) { d.stop -= h; return; }
        var um = inp.a && d.tumble <= 0 && d.dive <= 0, sm = um ? 6.5 : 7.8, k = um ? 7.5 : 2.8;
        if (d.tumble > 0) { d.tumble -= h; k = 0.8; }
        if (d.dive > 0) { d.dive -= h; k = 1.2; }
        b.vx += (inp.x * sm - b.vx) * (1 - Math.exp(-k * h));
        b.vz += (inp.y * sm - b.vz) * (1 - Math.exp(-k * h));
        var vt = um ? FALL_UMB : FALL;
        // «резинка»: отставший падает быстрее, убежавший вперёд — медленнее
        vt *= clamp(1 + (b.y - avg) * 0.17, 0.5, 1.9);
        if (b.y - lo > SPREAD) vt = Math.max(vt, 9 + (b.y - lo - SPREAD) * 3);
        if (fallT > 27) vt = Math.max(vt, 9);
        var st = d.dive > 0 || fallT > 24 ? null : steamAt(b), vk = um ? 6 : 2.6;
        if (st) {
          vt = um ? -2.6 : 1.3; vk = 3.5;
          var ox = b.x - st.x, oz = b.z - st.z, ol = Math.hypot(ox, oz) || 1;
          if (ol < 0.2) { ox = 1; oz = 0; ol = 1; }
          b.vx += ox / ol * 12 * h; b.vz += oz / ol * 12 * h;
          if (!d.inSteam) { d.J.poke(0, 0, 0.6); G.sfx('whoosh', { vol: 0.3, pitch: 0.8 }); }
        }
        d.inSteam = !!st;
        if (d.dive <= 0) b.vy += (-vt - b.vy) * (1 - Math.exp(-vk * h));
        if (hi - b.y > SPREAD && b.vy < -3) { b.vy = -3; d.dive = 0; }
        var y0 = b.y;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        if (b.x > HX - R) { b.x = HX - R; if (b.vx > 0) b.vx *= -0.5; } else if (b.x < -HX + R) { b.x = -HX + R; if (b.vx < 0) b.vx *= -0.5; }
        if (b.z > HZ - R) { b.z = HZ - R; if (b.vz > 0) b.vz *= -0.5; } else if (b.z < -HZ + R) { b.z = -HZ + R; if (b.vz < 0) b.vz *= -0.5; }
        if (b.y > H + 4) { b.y = H + 4; if (b.vy > 0) b.vy = 0; }
        obstacles(p);
        collect(p, y0);
        if (b.vy <= 0 && b.y - R <= groundAt(b.x, b.z)) land(p);
      }
      function walkStep(p, inp, h) {
        var d = p.data, b = d.b;
        if (d.stop > 0) { d.stop -= h; return; }
        var sm = d.shove > 0 ? 0 : 6;
        if (d.shove > 0) d.shove -= h;
        else { var k = 1 - Math.exp(-(d.grounded ? 9 : 4) * h); b.vx += (inp.x * sm - b.vx) * k; b.vz += (inp.y * sm - b.vz) * k; }
        b.vy -= 30 * h;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        b.x = clamp(b.x, -HX + R, HX - R); b.z = clamp(b.z, -HZ + R, HZ - R);
        var g = groundAt(b.x, b.z) + R;
        if (b.y <= g) {
          // с тарелки на торт шагом не зайти — запрыгиваем сами
          if (g - b.y > 0.5) { b.vy = Math.max(b.vy, 7); d.grounded = false; }
          else { if (!d.grounded && b.vy < -6) { d.J.squash(clamp(-b.vy / 14, 0.3, 0.8)); G.sfx('bump', { vol: 0.2, pitch: 1.3 }); } b.y = g; if (b.vy < 0) b.vy = 0; d.grounded = true; }
        } else d.grounded = false;
      }
      function actions(p, inp) {
        var d = p.data, b = d.b;
        if (d.air) {
          if (inp.bPressed && d.cd <= 0 && d.tumble <= 0) {
            d.dive = DIVE_T; d.cd = DIVE_CD; b.vy = -DIVE_V;
            d.J.poke(0, 0, 0.5); G.sfx('whoosh', { vol: 0.45, pitch: 1.2 });
          }
        } else if ((inp.aPressed || inp.bPressed) && d.cd <= 0) {
          if (inp.aPressed) { if (!d.grounded) return; b.vy = 11; d.grounded = false; G.sfx('boing', { vol: 0.3, pitch: 1.2 }); }
          else {
            var dx = inp.x, dz = inp.y, l = Math.hypot(dx, dz);
            if (l < 0.2) { var q = nearestFlyer(b); if (!q) { dx = cakeAt.x - b.x; dz = cakeAt.z - b.z; } else { dx = q.x - b.x; dz = q.z - b.z; } l = Math.hypot(dx, dz) || 1; }
            b.vx = dx / l * 12; b.vz = dz / l * 12; b.vy = Math.max(b.vy, 5); d.shove = 0.2; d.grounded = false; d.J.poke(dx / l, dz / l, 0.6); G.sfx('whoosh', { vol: 0.35, pitch: 1.5 });
          }
          d.cd = 0.7; d.push = 0.55;
        }
      }
      function nearestFlyer(b) {
        var best = null, bd = 5;
        for (var i = 0; i < list.length; i++) { var d = list[i].data; if (!d.air) continue; var e = Math.hypot(d.b.x - b.x, d.b.z - b.z) + Math.abs(d.b.y - b.y) * 0.5; if (e < bd) { bd = e; best = d.b; } }
        return best;
      }

      function contacts() {
        for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
          var p = list[i], q = list[j], a = p.data, c = q.data;
          if (a.air !== c.air) { if (a.air) knock(q, p); else knock(p, q); continue; }
          var u = a.b, v = c.b, dx = v.x - u.x, dy = v.y - u.y, dz = v.z - u.z, d2 = dx * dx + dy * dy + dz * dz;
          if (a.air) {
            var up = u.y >= v.y ? p : q, dn = up === p ? q : p, top = up.data, low = dn.data;
            if (top.dive > 0 && low.guard <= 0 && low.dive <= 0 && Math.hypot(dx, dz) < R * 2.1 && top.b.y - low.b.y < 2.2) { bonk(up, dn); continue; }
          }
          if (d2 >= 4 * R * R || d2 < 1e-6) continue;
          var l = Math.sqrt(d2), nx = dx / l, ny = dy / l, nz = dz / l, pen = 2 * R - l;
          if (!a.air) ny = 0;
          u.x -= nx * pen / 2; u.y -= ny * pen / 2; u.z -= nz * pen / 2; v.x += nx * pen / 2; v.y += ny * pen / 2; v.z += nz * pen / 2;
          var rv = (v.vx - u.vx) * nx + (v.vy - u.vy) * ny + (v.vz - u.vz) * nz;
          if (rv >= 0) continue;
          var im = -rv * 0.85;
          u.vx -= nx * im; u.vy -= ny * im; u.vz -= nz * im; v.vx += nx * im; v.vy += ny * im; v.vz += nz * im;
          if (-rv > 4) { a.J.poke(-nx, -nz, 0.5); c.J.poke(nx, nz, 0.5); if (sndT <= 0) { G.sfx('bump', { vol: 0.35 }); sndT = 0.15; } }
        }
      }
      function bonk(p, q) {
        var a = p.data, c = q.data, u = a.b, v = c.b;
        var nx = v.x - u.x, nz = v.z - u.z, l = Math.hypot(nx, nz);
        if (l < 0.1) { nx = Math.random() - 0.5; nz = Math.random() - 0.5; l = Math.hypot(nx, nz) || 1; }
        nx /= l; nz /= l;
        v.vx = nx * 10; v.vz = nz * 10; v.vy = -8; c.tumble = 1.0; c.dive = 0; c.guard = 3; c.streak = 0; c.stop = 0.09;
        u.vy = 4; a.dive = 0; a.stop = 0.06; a.guard = Math.max(a.guard, 0.4);
        var lost = -gain(q, -2); gain(p, 1); dbg.bonks++;
        c.J.hit(1, nx, nz); a.J.squash(0.7);
        fx.burst('stars', { x: v.x, y: v.y + 0.6, z: v.z }, { n: 9, power: 0.8 });
        fx.burst('drops', { x: v.x, y: v.y, z: v.z }, { color: '#E5283E', n: 5 + lost * 3, power: 0.6 });
        popAt('Бонк! +1', u.x, u.y + 1.8, u.z, '#1E9E8F');
        if (lost) popAt('−' + lost, v.x, v.y + 0.4, v.z, '#D7263D');
        say(c, pick(['Эй!', 'Мои ягоды!', 'Ах так?!']), 1.1);
        G.sfx('splat', { vol: 0.7, pitch: 0.8 }); G.sfx('bump', { vol: 0.6, pitch: 0.7 }); G.buzz(q, 180); G.buzz(p, 70); shake(0.4); G.shake(6);
      }
      // приземлившийся против летящего: мешает только активным прыжком или толчком
      function knock(g, f) {
        var a = g.data, c = f.data, u = a.b, v = c.b;
        if (!(a.push > 0) || c.guard > 0) return;
        var dx = v.x - u.x, dy = v.y - u.y, dz = v.z - u.z;
        if (Math.hypot(dx, dz) > R * 2.4 || Math.abs(dy) > 2.2) return;
        var l = Math.hypot(dx, dz) || 1;
        v.vx = dx / l * 9; v.vz = dz / l * 9; v.vy = 3.5; c.tumble = 0.6; c.dive = 0; c.guard = 1.6; c.stop = 0.07; a.push = 0;
        c.J.hit(0.7, dx / l, dz / l); a.J.poke(dx / l, dz / l, 0.7); dbg.bumps++;
        gain(g, 1); popAt('Не сюда! +1', u.x, u.y + 1.8, u.z, '#9B5DE5');
        fx.burst('stars', { x: v.x, y: v.y, z: v.z }, { n: 7, power: 0.6 });
        G.sfx('splat', { vol: 0.5, pitch: 1.4 }); G.buzz(f, 130); G.buzz(g, 50); shake(0.25); G.shake(4);
      }

      function simulate(dt) {
        var i, p, d;
        acc += dt;
        for (i = 0; i < list.length; i++) {
          p = list[i]; d = p.data;
          var inp = G.frozen ? ZERO : p.inp;
          d.cd -= dt; d.push -= dt; d.guard -= dt; d.streakT -= dt;
          if (phase === 'fall' || phase === 'score') actions(p, inp);
        }
        while (acc >= STEP - 1e-6) {
          acc -= STEP;
          var sum = 0, na = 0; lo = 1e9; hi = -1e9;
          for (i = 0; i < list.length; i++) { d = list[i].data; if (d.air) { sum += d.b.y; na++; if (d.b.y < lo) lo = d.b.y; if (d.b.y > hi) hi = d.b.y; } }
          avg = na ? sum / na : CT + R;
          if (!na) { lo = hi = CT + R; }
          if (landedN) lo = Math.min(lo, CT + R);
          for (i = 0; i < C.ladles.length; i++) C.ladles[i].a += C.ladles[i].w * STEP;
          for (i = 0; i < list.length; i++) {
            p = list[i]; d = p.data;
            var ip = G.frozen ? ZERO : p.inp;
            if (d.air) flyStep(p, ip, STEP); else walkStep(p, ip, STEP);
          }
          contacts();
        }
      }

      /* ---------------- картинка ---------------- */
      var PITCH = 1.02, camBase = 30;
      (function () {   // одна постоянная дистанция: вмещает всю шахту при любом разбросе стаи
        var sp = Math.sin(PITCH), cp = Math.cos(PITCH);
        camera.userData.fit = function () {
          var tanY = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9, ty = tanY * Math.min(1, asp / (16 / 9)), tx = tanY * asp;
          var need = 10;
          for (var i = 0; i < 8; i++) {
            var x = HX + 0.6, y = i & 1 ? SPREAD / 2 + 1.6 : -SPREAD / 2 - 1.0, z = (i & 2 ? 1 : -1) * (HZ - 0.3);
            var depth = y * sp + z * cp, sy = y * cp - z * sp;
            need = Math.max(need, depth + Math.max(x / (tx * 0.96), Math.abs(sy) / (ty * 0.76)));
          }
          return need;
        };
      })();
      function camUpdate(dt, snap) {
        camBase = camera.userData.fit();
        var want = camY, wk = 1;
        if (phase === 'fall') want = ((landedN ? CT + R : lo) + Math.max(lo, hi)) / 2;
        else if (phase === 'score') { want = CT + 1.5; wk = 0.86; }
        else if (phase === 'ready') want = H + 0.5;
        if (phase === 'lift') { var k = ease(clamp(pt / 1.7, 0, 1)); camY = CT + 1.5 + (H + 0.5 - CT - 1.5) * k; wk = 0.86 + 0.14 * k; }
        else if (snap) camY = want;
        else camY += (want - camY) * (1 - Math.exp(-(phase === 'fall' ? 6 : 3) * dt));
        camK += (wk - camK) * (snap ? 1 : 1 - Math.exp(-2.5 * dt));
        var dist = camBase * camK, sp = Math.sin(PITCH), cp = Math.cos(PITCH), up = dist * 0.02;
        var tx = 0, ty = camY + up * cp, tz = -up * sp;
        var sx = 0, sy = 0;
        if (trauma > 0) { var s = trauma * trauma * 0.7; sx = (Math.sin(T * 71) + Math.sin(T * 43)) * s * 0.4; sy = (Math.sin(T * 59 + 1) + Math.sin(T * 37)) * s * 0.4; trauma = Math.max(0, trauma - dt * 1.8); }
        camera.position.set(tx + sx, ty + sp * dist + sy, tz + cp * dist);
        camera.lookAt(tx + sx, ty + sy, tz);
        S.lights && S.lights.follow(_v.set(0, Math.max(0, camY - 2), 0));
      }

      function drawWorld(dt) {
        var i, n, o, k, a, b2;
        // всё, что осталось над стаей, убираем с глаз
        var ceil = (phase === 'fall' ? Math.max(hi, camY) : camY) + 2.2, floor = camY - 60;
        function vis(y) { if (y < floor) return 0; var k = (ceil + 1.5 - y) / 1.5; return k <= 0 ? 0 : (k > 1 ? 1 : k); }
        n = 0;
        for (i = 0; i < C.rings.length; i++) {
          o = C.rings[i]; o.pulse = Math.max(0, o.pulse - dt * 3); k = vis(o.y);
          if (!k) continue;
          var sc = k * (1 + Math.sin(T * 3 + i) * 0.03 + o.pulse * 0.25);
          donuts.set(n, compose(o.x, o.y, o.z, 0, T * 0.4 + i, 0, sc, sc, sc)); n++;
        }
        donuts.count(n);
        n = 0;
        for (i = 0; i < C.berries.length && n < berries.n; i++) {
          o = C.berries[i]; k = o.on ? vis(o.y) : 0; if (!k) continue;
          berries.set(n++, compose(o.x, o.y + Math.sin(T * 3 + i) * 0.15, o.z, 0.15, T * 1.5 + i, 0, k * 1.05));
        }
        berries.count(n);
        var na = 0, nb = 0;
        for (i = 0; i < C.shelves.length; i++) {
          o = C.shelves[i]; k = vis(o.y + 1); if (!k) continue;
          var pl = o.t ? shelfB : shelfA, idx = o.t ? nb : na; if (idx >= pl.n) continue;
          pl.set(idx, compose(o.x, o.y, o.z, 0, 0, 0, k)); if (o.t) nb++; else na++;
        }
        shelfA.count(na); shelfB.count(nb);
        n = 0;
        for (i = 0; i < C.ladles.length; i++) { o = C.ladles[i]; k = vis(o.y); if (k) ladles.set(n++, compose(o.x, o.y, o.z, 0, o.a, 0, k)); }
        ladles.count(n);
        n = 0;
        for (i = 0; i < C.chands.length; i++) { o = C.chands[i]; k = vis(o.y + 1); if (k) chand.set(n++, compose(o.x, o.y, o.z, 0, 0, Math.sin(T * 1.3) * 0.03, k)); }
        chand.count(n);
        n = 0; var np = 0;
        for (i = 0; i < C.steams.length; i++) {
          o = C.steams[i];
          k = vis(o.y0 - 1); if (k) pots.set(n++, compose(o.x, o.y0 - 1.2, o.z, 0, 0, 0, k));
          var hh = o.y1 - o.y0 + 0.6;
          for (var j = 0; j < PUFFS; j++) {
            var f = (T * 0.45 + j / PUFFS + o.ph) % 1, y = o.y0 - 0.4 + f * hh, v = vis(y);
            var s = v * (0.35 + f * 0.95) * (f > 0.85 ? (1 - f) / 0.15 : 1);
            var an = j * 2.4 + T * 1.2;
            puffs.setMatrixAt(np++, compose(o.x + Math.cos(an) * o.r * 0.55 * (0.3 + f), y, o.z + Math.sin(an) * o.r * 0.55 * (0.3 + f), 0, 0, 0, s + 0.001));
          }
        }
        pots.count(n); puffs.count = np; puffs.instanceMatrix.needsUpdate = true;
        // стены
        na = 0; nb = 0;
        for (i = 0; i < deco.length; i++) {
          o = deco[i];
          if (o.y > camY + 22 || o.y < camY - 45) continue;
          if (o.kind) { if (nb < decoPan.n) decoPan.set(nb++, compose(o.x, o.y, o.z, 0, o.ry, 0, 1)); }
          else if (na < decoShelf.n) decoShelf.set(na++, compose(o.x, o.y, o.z, 0, o.ry, 0, 1));
        }
        decoShelf.count(na); decoPan.count(nb);
        startShelf.position.y = phase === 'fall' && hi < H - 3 ? -999 : (phase === 'score' ? -999 : H);
        cake.position.y = 0;

        // метки: кольцо под желейкой на высоте следующего пончика (или на торте) и пунктир к нему
        for (i = 0; i < list.length; i++) {
          a = list[i].data; b2 = a.b;
          var show = a.air && !a.ready, my = groundAt(b2.x, b2.z);
          if (show) {
            for (var q = 0; q < C.rings.length; q++) if (C.rings[q].y < b2.y - 1) { my = C.rings[q].y; break; }
            my = Math.max(my, b2.y - 13);
          }
          var ms = show ? 1 : 0.001;
          marks.setMatrixAt(i, compose(b2.x, show ? my + 0.1 : -999, b2.z, 0, 0, 0, ms));
          markInk.setMatrixAt(i, compose(b2.x, show ? my + 0.07 : -999, b2.z, 0, 0, 0, ms));
          var len = b2.y - R - my;
          for (var m = 0; m < DN; m++) {
            var dy = 0.5 + m * Math.max(0.85, len / DN);
            dashes.setMatrixAt(i * DN + m, show && dy < len ? compose(b2.x, b2.y - R - dy, b2.z, 0, 0, 0, 1) : compose(0, -999, 0, 0, 0, 0, 0.001));
          }
          var want = a.air && !a.ready && !G.frozen && list[i].inp.a && a.tumble <= 0 && a.dive <= 0 ? 1 : 0;
          a.umb += (want - a.umb) * (1 - Math.exp(-14 * dt));
          var us = a.umb > 0.03 ? a.umb * 0.72 : 0.001, uy = a.umb > 0.03 ? b2.y + 2.3 : -999;
          var mat = compose(b2.x, uy, b2.z, b2.vz * 0.025, T * 1.2, -b2.vx * 0.025, us, 0.4 + us * 0.6, us);
          umbs.setMatrixAt(i, mat); rims.setMatrixAt(i, mat);
        }
        marks.instanceMatrix.needsUpdate = markInk.instanceMatrix.needsUpdate = dashes.instanceMatrix.needsUpdate = umbs.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true;
        fx.update(dt);
      }

      var jOpt = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: false, facing: 0, ground: null };
      function jellies(dt) {
        for (var i = 0; i < list.length; i++) {
          var p = list[i], d = p.data, b = d.b;
          jOpt.x = b.x; jOpt.y = b.y - R; jOpt.z = b.z; jOpt.vx = b.vx * 0.5; jOpt.vz = b.vz * 0.5;
          // в полёте вертикальную скорость приглушаем, чтобы желе не тянулось в макаронину
          jOpt.vy = d.air ? (d.dive > 0 ? -13 : b.vy * 0.15) : b.vy;
          jOpt.grounded = d.grounded; jOpt.ground = d.grounded && !d.ready ? b.y - R : null;
          jOpt.facing = d.air ? b.vx * 0.06 : (Math.hypot(b.vx, b.vz) > 1 ? Math.atan2(b.vx, b.vz) : 0);
          d.J.update(dt, jOpt);
          var g = d.J.group;
          if (d.tumble > 0) { g.rotation.z = (1 - Math.cos(clamp(d.tumble, 0, 1) * PI)) * PI * (b.vx > 0 ? -1 : 1) * 0.5; } else g.rotation.z = -b.vx * (d.air ? 0.025 : 0);
          g.rotation.x = d.air && !d.ready ? b.vz * 0.03 - 0.12 : 0;
          d.sayT -= dt;
        }
      }

      function endFall() {
        phase = 'score'; pt = 0; dbg.falls.push(Math.round(fallT * 10) / 10);
        var best = null;
        list.forEach(function (p) { if (!best || p.data.jumpPts > best.data.jumpPts) best = p; });
        champ = best;
        status(best && best.data.jumpPts > 0 ? 'Лучший прыжок: ' + best.name + ', +' + best.data.jumpPts : 'Все мимо!', 3);
      }
      function finish() {
        if (over) return;
        over = true;
        var order = list.slice().sort(function (a, b) { return (b.score - a.score) || (a.data.off - b.data.off); });
        G.finish(order);
      }

      function frame(dt) {
        T += dt; sndT -= dt;
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        camUpdate(dt, false);
        jellies(dt);
        drawWorld(dt);
      }

      /* ---------------- боты ---------------- */
      function bot(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        if (!C || !b) return;
        inp.a = false; inp.b = false;
        d.think -= dt;
        if (!d.err || d.think <= 0) {
          d.think = rnd(0.8, 1.6);
          var e = (1 - LV) * 2.6 + 0.3;
          d.err = d.err || { x: 0, z: 0 }; d.err.x = rnd(-e, e); d.err.z = rnd(-e, e);
          d.lazy = Math.random() < (1 - LV) * 0.35;
        }
        if (d.ready) { inp.x = inp.y = 0; return; }
        var tx = cakeAt.x, tz = cakeAt.z, ty = CT, i, o;
        if (d.air) {
          var ring = null;
          for (i = 0; i < C.rings.length; i++) { o = C.rings[i]; if (o.y < b.y - 0.3 && !(d.got & (1 << o.id))) { ring = o; break; } }
          if (ring && b.y > 13) { tx = ring.x; tz = ring.z; ty = ring.y; }
          var bd = 4.2;
          for (i = 0; i < C.berries.length; i++) {   // ягода по пути
            o = C.berries[i]; if (!o.on || o.y > b.y - 0.5 || o.y < ty) continue;
            var e2 = Math.hypot(o.x - b.x, o.z - b.z) + (b.y - o.y) * 0.45;
            if (e2 < bd) { bd = e2; tx = o.x; tz = o.z; ty = o.y; }
          }
          tx += d.err.x; tz += d.err.z;
          // у каждого своё место в кольце — чтобы не лететь кучей
          var seat = list.indexOf(p) * 2.4; if (ty !== CT) { tx += Math.cos(seat) * 0.95; tz += Math.sin(seat) * 0.95; }
          if (ty === CT) { tx = cakeAt.x + d.err.x * 0.8; tz = cakeAt.z + d.err.z * 0.8; }
          // объезжаем полки прямо под собой
          for (i = 0; i < C.shelves.length; i++) {
            o = C.shelves[i];
            var gap = b.y - o.y;
            if (gap < 0 || gap > 3 + LV * 3 || Math.abs(b.x - o.x) > SW / 2 + 1 || Math.abs(b.z - o.z) > SD / 2 + 1) continue;
            if (MAP === 'pantry') tx = b.x + (tx > o.x ? 1 : -1) * 5;
            else tz = o.z + (b.z > o.z ? 1 : -1) * (SD / 2 + 2);
          }
          var dx = tx - b.x, dz = tz - b.z, dist = Math.hypot(dx, dz), time = Math.max(0.1, (b.y - ty) / FALL);
          var gain2 = d.lazy ? 0.35 : 0.6;
          inp.x = clamp(dx * gain2 - b.vx * 0.12, -1, 1); inp.y = clamp(dz * gain2 - b.vz * 0.12, -1, 1);
          inp.a = !d.lazy && ((dist > time * 6 && dist > 2) || (b.y < 13 && dist > 0.9));
          // из пара выбираемся
          var stm = steamAt(b);
          if (stm) { inp.x = b.x > stm.x ? 1 : -1; inp.y = b.z > stm.z ? 0.6 : -0.6; inp.a = false; }
          // нырнуть на соперника под собой
          if (d.cd <= 0 && b.y > 9) for (i = 0; i < list.length; i++) {
            var c = list[i].data; if (c === d || !c.air) continue;
            var h = b.y - c.b.y;
            if (h > 0.6 && h < 3.5 && Math.hypot(c.b.x - b.x, c.b.z - b.z) < 1.5 && Math.random() < LV * dt * 1.3) { inp.b = true; inp.a = false; }
          }
        } else {
          // на торте: гоняемся за прилетающими
          var f = null, fd = 6;
          for (i = 0; i < list.length; i++) { var c2 = list[i].data; if (!c2.air) continue; var e3 = Math.hypot(c2.b.x - b.x, c2.b.z - b.z) + (c2.b.y - b.y) * 0.3; if (e3 < fd) { fd = e3; f = c2.b; } }
          if (f && LV > 0.3) {
            inp.x = clamp((f.x - b.x) * 0.5, -1, 1); inp.y = clamp((f.z - b.z) * 0.5, -1, 1);
            if (Math.hypot(f.x - b.x, f.z - b.z) < 2.4 && f.y - b.y < 2.6 && d.cd <= 0 && Math.random() < LV * dt * 4) { if (Math.random() < 0.5) inp.a = true; else inp.b = true; }
          } else {
            inp.x = clamp((cakeAt.x + d.err.x - b.x) * 0.2, -0.6, 0.6); inp.y = clamp((cakeAt.z + d.err.z - b.z) * 0.2, -0.6, 0.6);
            if (d.grounded && Math.random() < dt * 0.5 && d.cd <= 0) inp.a = true;
          }
        }
      }

      /* ---------------- 2D ---------------- */
      function draw(ctx) {
        var D = G.draw, i, p, d, pr, tags = [];
        // подписи «5/3/1» — на самом торте; в последнем прыжке ещё и «×2»
        if (jump === JUMPS - 1 && phase !== 'lift') {
          pr = T3.project(_v.set(cakeAt.x, CT + 0.2, cakeAt.z - C1));
          if (pr.visible !== false && pr.y < 850) D.text(ctx, '×2', pr.x, pr.y - 10, { size: 34, color: '#FFD23F', outline: 8 });
        }
        ctx.font = '21px Pangolin, cursive';
        for (i = 0; i < list.length; i++) {
          p = list[i]; d = p.data; if (!d.J) continue;
          pr = T3.project(_v.set(d.b.x, d.b.y + 1.8 + (d.umb > 0.5 ? 1.2 : 0), d.b.z)); if (pr.visible === false) continue;
          tags.push({ p: p, x: pr.x, y: pr.y, w: Math.max(56, ctx.measureText(p.name).width + 12), h: 28 });
        }
        K.declutter(tags, { gap: 2 });
        for (i = 0; i < tags.length; i++) {
          p = tags[i].p; d = p.data;
          var x = tags[i].x + tags[i].dx, y = tags[i].y + tags[i].dy - 12;
          D.text(ctx, p.name, x, y, { size: 21, font: 'hand', color: '#FFFFFF', outline: 7, outlineColor: INK });
          ctx.fillStyle = p.color; D.rr(ctx, x - 17, y + 12, 34, 7, 3); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
          if (phase === 'score') D.text(ctx, (d.jumpPts > 0 ? '+' : '') + d.jumpPts, x, y - 30, { size: 30, color: p === champ ? '#FFD23F' : '#FFFFFF', outline: 8 });
          else if (d.sayT > 0) {
            ctx.font = '22px Pangolin, cursive';
            var tw = ctx.measureText(d.say).width + 22;
            ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x - tw / 2, y - 48, tw, 32, 14); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
            D.text(ctx, d.say, x, y - 32, { size: 22, font: 'hand' });
            ctx.font = '21px Pangolin, cursive';
          }
        }
        // высотомер справа: кто где летит
        var gx = 1556, y0 = 190, y1 = 690;
        D.panel(ctx, gx - 17, y0 - 26, 34, y1 - y0 + 58, { r: 17, fill: '#FFF8E7', lw: 3, shadow: false });
        ctx.fillStyle = 'rgba(43,26,61,0.2)'; ctx.fillRect(gx - 2, y0, 4, y1 - y0);
        ctx.fillStyle = '#B9814F'; D.rr(ctx, gx - 13, y0 - 14, 26, 7, 3); ctx.fill();
        ctx.fillStyle = '#FF8FB1'; D.rr(ctx, gx - 13, y1 + 6, 26, 16, 5); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
        for (i = 0; i < list.length; i++) {
          d = list[i].data;
          var k = clamp((d.b.y - CT - R) / (H - CT), 0, 1);
          ctx.beginPath(); ctx.arc(gx + (i % 2 ? 5 : -5), y1 - k * (y1 - y0), 8, 0, TAU); ctx.fillStyle = list[i].color; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
        }
        D.panel(ctx, 1386, 18, 198, 44, { r: 14, fill: jump === JUMPS - 1 ? '#FFE9A8' : '#FFFFFF', lw: 3 });
        D.text(ctx, 'Прыжок ' + (jump + 1) + ' из ' + JUMPS, 1485, 41, { size: 24, font: 'hand' });
        if (phase === 'ready' && !G.frozen) {
          var left = Math.ceil((1.8 - pt) / 0.6);
          D.text(ctx, left > 0 ? String(left) : 'Прыг!', 800, 230, { size: 90, color: '#FFE14D', outline: 14 });
        }
      }

      return {
        start: function () {
          G.players.forEach(function (p, i) {
            var d = p.data;
            p.score = 0;
            d.b = { x: 0, y: H, z: 0, vx: 0, vy: 0, vz: 0, r: R };
            d.J = K.jelly(p.look, { r: 1 }); scene.add(d.J.group);
            d.off = 0; d.think = 0; d.lazy = false; d.push = 0; d.inSteam = false; d.dist = 9;
            list.push(p);
          });
          generate(0);
          beginJump(0);
          jellies(0); camUpdate(0, true); drawWorld(0);
        },

        update: function (dt) {
          if (over) { frame(dt); return; }
          pt += dt;
          if (phase === 'ready') {
            if (hello) { status(hello, 3.5); hello = null; }
            if (pt >= 1.8) leap();
          } else if (phase === 'fall') {
            fallT += dt;
            simulate(dt);
            var na = 0; for (var i = 0; i < list.length; i++) if (list[i].data.air) na++;
            if (!na || fallT > 34) { if (na) list.forEach(function (p) { if (p.data.air) land(p); }); endFall(); }
          } else if (phase === 'score') {
            simulate(dt);
            if (pt > 2.8) {
              if (jump >= JUMPS - 1) { finish(); }
              else {
                phase = 'lift'; pt = 0;
                generate(jump + 1);
                list.forEach(function (p) { var d = p.data; d.from = { x: d.b.x, y: d.b.y, z: d.b.z }; d.air = true; d.grounded = false; });
                G.sfx('whoosh', { vol: 0.6, pitch: 0.6 });
              }
            }
          } else if (phase === 'lift') {
            var k = ease(clamp(pt / 1.7, 0, 1));
            list.forEach(function (p, i) {
              var d = p.data, b = d.b, f = d.from;
              b.x = f.x + (spawnX(i) - f.x) * k; b.z = f.z + (0.2 - f.z) * k; b.y = f.y + (H + R - f.y) * k + Math.sin(k * PI) * 3;
              b.vx = b.vy = b.vz = 0; d.ready = true; d.umb = 0; d.tumble = 0;
            });
            if (pt >= 1.75) beginJump(jump + 1);
          }
          frame(dt);
        },

        idle: function (dt) {
          celebT -= dt;
          if (over && celebT <= 0) {
            celebT = 1.1;
            list.forEach(function (p) { if (Math.random() < 0.45) p.data.J.celebrate(); });
            fx.burst('confetti', { x: cakeAt.x + rnd(-3, 3), y: CT + 4, z: cakeAt.z }, { n: 26, power: 0.3 });
          }
          frame(dt);
        },

        bot: bot,
        timeUp: finish,
        draw: draw,

        destroy: function () {
          try { fx.dispose(); } catch (e) { /* */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          [marks, markInk, dashes, umbs, rims, puffs].concat(lines).forEach(function (m) { scene.remove(m); if (m.dispose) m.dispose(); });
          K.dispose(scene);
          own.forEach(function (x) { try { x.dispose(); } catch (e) { /* */ } });
          G.players.forEach(function (p) { var d = p.data; if (d) { d.J = null; d.b = null; } });
          list.length = 0;
        },
      };
    },
  });
})();
