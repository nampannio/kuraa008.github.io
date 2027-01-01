/* ЖЕЛЕЙКИ — 3D-мини-игра «Блинная гора» (2.5D: лезем вверх в плоскости X/Y, картинка в 3D).
   Снизу поднимается горячий сироп: кого накрыл — «Буль!», выбыл. Побеждает последний, по таймеру — кто выше.
   A — прыжок (в воздухе ещё один), B — толчок соседа. Площадки: вафля (обычная), блин (пружинит), печенье
   (крошится), масло (скользит), ложка (ездит), тарелка (передышка). Ягода — один супер-прыжок.
   Гора строится рядами по мере подъёма; в каждом ряду есть некрошащаяся площадка в досягаемости прыжка.
   Карты (G.map): breakfast — «Завтрак», tower — «Вафельная башня», butter — «Масленица».
   Договор — SPEC.md, «3D-игры». */
(function () {
  'use strict';
  if (!window.ZH) return;

  var PI = Math.PI, TAU = PI * 2;
  var INK = '#2B1A3D', CLOTH = '#D7263D';
  var GRAV = -34, JUMP = 15.2, JUMP2 = 13.5, BOUNCE = 19, SUPER = 23.5;
  var BASE_WALL = 11.5;          // стены горы до 4 участников: |x| не дальше этого
  var SYRUP_START = -6.5;
  var SYR_N = 40, SYR_HALF = 32; // волна сиропа: колонок и полуширина

  var MAPS = [
    { id: 'breakfast', name: 'Завтрак' },
    { id: 'tower', name: 'Вафельная башня' },
    { id: 'butter', name: 'Масленица' },
  ];
  // main — из чего строится «главная тропа», extra — боковые площадки (доли)
  var CFG = {
    breakfast: {
      main: [['waffle', 0.64], ['blin', 0.2], ['butter', 0.06], ['spoon', 0.1]],
      extra: [['cookie', 0.5], ['blin', 0.2], ['waffle', 0.2], ['butter', 0.1]],
      syrup: 1, run: 8, spoon: 1, sky: ['#7EC8F2', '#FFE3C2'], liquid: ['#B4560C', '#F3A93B'], deep: '#9A4A08',
      back: ['#F2B45A', '#E89A3C', '#F7C877'], hello: 'Лезьте выше! Снизу сироп',
    },
    tower: {
      main: [['waffle', 0.6], ['spoon', 0.34], ['blin', 0.06]],
      extra: [['cookie', 0.55], ['spoon', 0.3], ['waffle', 0.15]],
      syrup: 1, run: 8, spoon: 1.35, sky: ['#4F6FC9', '#C9F0E4'], liquid: ['#5A2A12', '#A4572A'], deep: '#4A200C',
      back: ['#D9A35A', '#C4863E', '#E8BC74'], hello: 'Ложки ездят — ловите момент!',
    },
    butter: {
      main: [['butter', 0.42], ['blin', 0.38], ['waffle', 0.14], ['spoon', 0.06]],
      extra: [['butter', 0.35], ['blin', 0.3], ['cookie', 0.35]],
      syrup: 1.18, run: 8.8, spoon: 1.2, sky: ['#9BD4FF', '#FFF6D8'], liquid: ['#C98500', '#FFC93C'], deep: '#B07000',
      back: ['#FFCF5C', '#F5AE35', '#FFE08F'], hello: 'Масленица: скользко и быстро!',
    },
  };
  var KINDS = ['waffle', 'blin', 'cookie', 'butter', 'spoon', 'plate'];
  var POOL = { waffle: 48, blin: 48, cookie: 40, butter: 40, spoon: 32, plate: 10 };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function sgn(v) { return v < 0 ? -1 : 1; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pickW(list) {
    var r = Math.random(), i;
    for (i = 0; i < list.length; i++) { r -= list[i][1]; if (r <= 0) return list[i][0]; }
    return list[0][0];
  }
  // когда тело (низ на foot, скорость vy) опустится до высоты top; -1 — не долетит
  function fallTime(foot, vy, top) {
    var g = -GRAV, disc = vy * vy - 2 * g * (top - foot);
    if (disc < 0) return -1;
    return (vy + Math.sqrt(disc)) / g;
  }

  ZH.registerGame({
    id: 'climb', dim: '3d',
    name: 'Блинная гора',
    goal: 'Лезь всё выше, пока снизу поднимается горячий сироп! Кого накрыло — «Буль!». Побеждает последний или самый высокий.',
    controls: 'Джойстик — бег (вверх — тоже прыжок, вниз+прыжок — спрыгнуть) · «Прыжок» — ещё раз в воздухе: двойной · «Толчок» — пихнуть соседа. Блин пружинит, печенье крошится, ягода — супер-прыжок',
    pad: { layout: 'move', a: 'Прыжок', b: 'Толчок' },
    time: 75,
    elimination: true,
    showScores: false,
    maps: MAPS,

    create: function (G) {
      if (!G.three || !window.KIT3D || !KIT3D.ok) return {};
      var THREE = G.three.THREE, K = KIT3D, V3 = THREE.Vector3;
      var MAP = CFG[G.map] ? G.map : MAPS[0].id;
      var C = CFG[MAP];
      // раунд 9: при 5+ участниках гора шире (WALL), площадки крупнее и их больше на каждой высоте
      var R = G.roomy || 1, BIG = R > 1;
      var WALL = BASE_WALL * R, PATH = WALL - 3.3, EDGE = WALL - 2.5;

      /* ---------------- сцена ---------------- */
      var sky = document.createElement('canvas'); sky.width = 4; sky.height = 256;
      var sk = sky.getContext('2d'), grd = sk.createLinearGradient(0, 0, 0, 256);
      grd.addColorStop(0, C.sky[0]); grd.addColorStop(1, C.sky[1]);
      sk.fillStyle = grd; sk.fillRect(0, 0, 4, 256);
      var skyTex = new THREE.CanvasTexture(sky); skyTex.encoding = THREE.sRGBEncoding;

      var S = K.scene({ bg: skyTex, fog: C.sky[1], fogNear: 40, fogFar: 110, fov: 38, size: 14, mapSize: 512 });
      var scene = S.scene, camera = S.camera, lights = S.lights;
      lights.sun.castShadow = false;   // у желеек есть своя мягкая тень — проход теней не нужен
      G.three.view(scene, camera);

      var temp = [];
      function part(g, col, pos, rot, scl) { temp.push(g); return K.part(g, col, pos, rot, scl); }
      function flushTemp() { for (var i = 0; i < temp.length; i++) temp[i].dispose(); temp.length = 0; }

      /* ---------- площадки: по одному InstancedMesh на вид + обводка ---------- */
      var platMat = K.lit({ vertexColors: true, roughness: 0.6 });
      var dummy = new THREE.Object3D();

      // склеить детали и пришить к ним же раздутую вывернутую копию — обводка без отдельного вызова отрисовки
      function outlined(src, w) {
        var pos = src.attributes.position, nor = src.attributes.normal, col = src.attributes.color, on = src.attributes.onormal;
        var n = pos.count, idx = src.index, cnt = idx ? idx.count : n;
        var Ps = new Float32Array(n * 6), Ns = new Float32Array(n * 6), Cs = new Float32Array(n * 6), I = new Uint32Array(cnt * 2);
        var ink = K.color(INK), i;
        for (i = 0; i < n; i++) {
          var o = i * 3, h = (n + i) * 3;
          Ps[o] = pos.getX(i); Ps[o + 1] = pos.getY(i); Ps[o + 2] = pos.getZ(i);
          Ns[o] = nor.getX(i); Ns[o + 1] = nor.getY(i); Ns[o + 2] = nor.getZ(i);
          Cs[o] = col.getX(i); Cs[o + 1] = col.getY(i); Cs[o + 2] = col.getZ(i);
          Ps[h] = Ps[o] + on.getX(i) * w; Ps[h + 1] = Ps[o + 1] + on.getY(i) * w; Ps[h + 2] = Ps[o + 2] + on.getZ(i) * w;
          Ns[h + 1] = -1;
          Cs[h] = ink.r * 0.6; Cs[h + 1] = ink.g * 0.6; Cs[h + 2] = ink.b * 0.6;
        }
        for (i = 0; i < cnt; i += 3) {
          var a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
          I[i] = a; I[i + 1] = b; I[i + 2] = c;
          I[cnt + i] = n + a; I[cnt + i + 1] = n + c; I[cnt + i + 2] = n + b;
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(Ps, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(Ns, 3));
        g.setAttribute('color', new THREE.BufferAttribute(Cs, 3));
        g.setIndex(new THREE.BufferAttribute(I, 1));
        return g;
      }
      function instanced(list, cap, width) {
        var m = K.build(list, { outline: width });
        flushTemp();
        var mesh = new THREE.InstancedMesh(outlined(m.geometry, width), platMat, cap);
        m.geometry.dispose();
        mesh.frustumCulled = false; mesh.count = 0;
        scene.add(mesh);
        return { mesh: mesh, n: 0, cap: cap };
      }

      // все площадки: полуширина 2, верх на y = 0
      function parts(kind) {
        var ps = [], i;
        if (kind === 'waffle') {
          ps.push(part(K.rbox(4, 0.62, 2.4, 0.14, 2), '#D99236', [0, -0.34, 0]));
          for (i = -2; i <= 2; i++) ps.push(part(new THREE.BoxGeometry(0.16, 0.12, 2.3), '#F7C56A', [i * 0.93, -0.05, 0]));
          for (i = -1; i <= 1; i += 2) ps.push(part(new THREE.BoxGeometry(3.9, 0.12, 0.16), '#F7C56A', [0, -0.05, i * 0.6]));
          for (i = 0; i < 4; i++) ps.push(part(new THREE.BoxGeometry(0.62, 0.26, 0.08), '#A8651F', [-1.39 + i * 0.93, -0.36, 1.2]));
        } else if (kind === 'blin') {
          ps.push(part(new THREE.CylinderGeometry(1.95, 1.85, 0.26, 24), '#E9A23F', [0.06, -0.57, 0], null, [1, 1, 0.68]));
          ps.push(part(new THREE.CylinderGeometry(2.02, 1.94, 0.26, 24), '#FFC45E', [-0.05, -0.34, 0], null, [1, 1, 0.68]));
          ps.push(part(new THREE.CylinderGeometry(1.98, 2.0, 0.22, 24), '#F5AE48', [0.02, -0.11, 0], null, [1, 1, 0.68]));
          ps.push(part(new THREE.CylinderGeometry(1.45, 1.45, 0.04, 24), '#C97B22', [0.02, 0.005, 0], null, [1, 1, 0.66]));
          ps.push(part(new THREE.SphereGeometry(0.36, 8, 6), '#FFF3B0', [0.3, 0, 0.2], null, [1, 0.35, 0.8]));
        } else if (kind === 'cookie') {
          ps.push(part(K.rbox(4, 0.56, 2.3, 0.26, 2), '#B9773C', [0, -0.3, 0]));
          for (i = 0; i < 7; i++) ps.push(part(new THREE.SphereGeometry(0.15, 7, 5), '#4A2A14', [-1.62 + i * 0.54, i % 2 ? -0.02 : -0.3, i % 2 ? (i % 4 === 1 ? 0.45 : -0.4) : 1.14]));
          ps.push(part(new THREE.BoxGeometry(0.07, 0.4, 0.04), '#6E4020', [-0.45, -0.28, 1.16], [0, 0, 0.5]));
          ps.push(part(new THREE.BoxGeometry(0.07, 0.34, 0.04), '#6E4020', [0.75, -0.33, 1.16], [0, 0, -0.6]));
        } else if (kind === 'butter') {
          ps.push(part(K.rbox(4, 0.66, 2.2, 0.2, 2), '#FFE45C', [0, -0.33, 0]));
          ps.push(part(K.rbox(4.08, 0.18, 2.28, 0.06, 1), '#DCEEFF', [0, -0.68, 0]));
          ps.push(part(new THREE.SphereGeometry(0.5, 10, 8), '#FFF6B8', [-0.8, -0.02, 0.2], null, [1.5, 0.14, 0.8]));
          ps.push(part(new THREE.SphereGeometry(0.2, 8, 6), '#FFE45C', [1.3, -0.42, 1.08], null, [0.8, 1.6, 0.6]));
        } else if (kind === 'spoon') {
          ps.push(part(new THREE.CylinderGeometry(1.15, 0.5, 0.55, 20), '#C3CEDC', [-0.8, -0.27, 0], null, [1.1, 1, 0.85]));
          ps.push(part(new THREE.CylinderGeometry(0.92, 0.92, 0.04, 20), '#8E9BB0', [-0.8, 0.012, 0], null, [1.1, 1, 0.82]));
          ps.push(part(K.rbox(1.8, 0.18, 0.36, 0.08, 2), '#C3CEDC', [1.1, -0.1, 0]));
          ps.push(part(new THREE.SphereGeometry(0.34, 10, 8), '#C3CEDC', [1.85, -0.12, 0], null, [1, 0.5, 1.2]));
        } else {
          ps.push(part(new THREE.CylinderGeometry(2, 1.55, 0.4, 28), '#FFFFFF', [0, -0.2, 0], null, [1, 1, 0.7]));
          ps.push(part(new THREE.TorusGeometry(1.62, 0.07, 6, 32), '#3D6FE0', [0, 0.0, 0], [PI / 2, 0, 0], [1, 0.7, 1]));
        }
        return ps;
      }
      var meshes = {};
      for (var ki = 0; ki < KINDS.length; ki++) meshes[KINDS[ki]] = instanced(parts(KINDS[ki]), POOL[KINDS[ki]], 0.06);
      var berryMesh = instanced([
        part(new THREE.SphereGeometry(0.5, 14, 10), '#E8234F', [0, 0, 0], null, [1, 1.05, 1]),
        part(new THREE.SphereGeometry(0.12, 8, 6), '#FFD1DC', [-0.18, 0.18, 0.43]),
        part(new THREE.SphereGeometry(0.3, 8, 5), '#3BB273', [0.14, 0.52, 0], [0, 0, -0.4], [1, 0.3, 0.6]),
      ], 8, 0.06);

      /* ---------- фон: стопки блинов и облака ---------- */
      var BK_COLS = [[-17, -7, 3.6], [17.5, -8, 4], [-25, -16, 5], [8, -22, 6], [-7, -24, 4.5], [27, -18, 5]];
      var BK_ROWS = 26, BK_STEP = 1.9, BK_SPAN = BK_ROWS * BK_STEP;
      var backGeo = new THREE.CylinderGeometry(1, 0.94, 1, 18);
      var backMat = K.lit({ color: 0xffffff, roughness: 0.8 });
      var back = new THREE.InstancedMesh(backGeo, backMat, BK_COLS.length * BK_ROWS);
      back.frustumCulled = false;
      var haze = K.color(C.sky[1]).lerp(K.color(C.sky[0]), 0.5);
      var backCols = C.back.map(function (h) { return K.color(h).lerp(haze, 0.55); });
      for (var bi = 0; bi < BK_COLS.length * BK_ROWS; bi++) back.setColorAt(bi, backCols[(bi + (bi / BK_ROWS | 0)) % backCols.length]);
      scene.add(back);
      var cloudGeo = new THREE.SphereGeometry(1, 10, 8);
      var cloudMat = new THREE.MeshBasicMaterial({ color: K.color('#FFFFFF'), transparent: true, opacity: 0.55, depthWrite: false });
      var clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, 18);
      clouds.frustumCulled = false; scene.add(clouds);
      function mod(v, m) { v %= m; return v < 0 ? v + m : v; }
      function placeBack(camY, t) {
        var i, c, r, col;
        for (c = 0; c < BK_COLS.length; c++) {
          col = BK_COLS[c];
          for (r = 0; r < BK_ROWS; r++) {
            i = c * BK_ROWS + r;
            var y = camY + mod(r * BK_STEP + c * 7.3 - camY * (col[1] < -12 ? 0.3 : 0.55), BK_SPAN) - BK_SPAN / 2;
            var w = col[2] * (0.86 + 0.14 * Math.sin(r * 2.7 + c));
            dummy.position.set(col[0] * R + Math.sin(r * 1.7 + c * 3) * 0.5, y, col[1]);
            dummy.rotation.set(0, 0, Math.sin(r * 3.1 + c) * 0.04);
            // у каждого пятого ряда разрыв: стопки не сплошные столбы
            var gap = (r + c * 2) % 9 === 0 ? 0 : 1;
            dummy.scale.set(w * gap, 1.55 * gap, w * 0.6 * gap);
            dummy.updateMatrix(); back.setMatrixAt(i, dummy.matrix);
          }
        }
        back.instanceMatrix.needsUpdate = true;
        for (i = 0; i < 18; i++) {
          var n = i / 3 | 0, k = i % 3;
          var cx = mod(n * 11 + t * (0.25 + n * 0.04), 56) - 28;
          var cy = camY + mod(n * 9.7 - camY * 0.4, 42) - 21;
          dummy.position.set(cx + (k - 1) * 1.7, cy + (k === 1 ? 0.5 : 0), -13 - (n % 3));
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(2, k === 1 ? 1.4 : 1, 1);
          dummy.updateMatrix(); clouds.setMatrixAt(i, dummy.matrix);
        }
        clouds.instanceMatrix.needsUpdate = true;
      }

      // стол под горой
      var table = K.build([
        part(K.rbox(26, 1.2, 4, 0.3, 2), '#C98B55', [0, -0.62, 0]),
        part(K.rbox(25.4, 0.22, 4.2, 0.08, 1), '#FFF4E2', [0, -0.06, 0]),
        part(K.rbox(26.2, 0.18, 4.1, 0.06, 1), CLOTH, [0, -0.45, 0]),
        part(K.rbox(1.4, 12, 1.4, 0.2, 2), '#8A5A33', [-10, -7, 0]),
        part(K.rbox(1.4, 12, 1.4, 0.2, 2), '#8A5A33', [10, -7, 0]),
      ], { outline: 0.06, cast: false });
      table.scale.x = R; scene.add(table);
      flushTemp();

      /* ---------- сироп: передняя стенка и поверхность с волной ---------- */
      function ribbon(top) {
        var g = new THREE.BufferGeometry(), pos = new Float32Array((SYR_N + 1) * 6), nor = new Float32Array((SYR_N + 1) * 6), idx = [];
        for (var i = 0; i <= SYR_N; i++) {
          var x = -SYR_HALF + 2 * SYR_HALF * i / SYR_N, o = i * 6;
          pos[o] = x; pos[o + 1] = 0; pos[o + 2] = 2.3;
          pos[o + 3] = x; pos[o + 4] = top ? 0 : -40; pos[o + 5] = top ? -3 : 2.3;
          nor[o + (top ? 1 : 2)] = 1; nor[o + 3 + (top ? 1 : 2)] = 1;
          if (i < SYR_N) {
            var a = i * 2;
            if (top) idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
            else idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
          }
        }
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        g.setIndex(idx);
        return g;
      }
      var syrGroup = new THREE.Group(); scene.add(syrGroup);
      var frontG = ribbon(false), topG = ribbon(true);
      var syrFront = new THREE.Mesh(frontG, K.mat(C.liquid[0], { rough: 0.6 }));
      var syrTop = new THREE.Mesh(topG, K.mat(C.deep, { rough: 0.6 }));
      syrFront.frustumCulled = syrTop.frustumCulled = false;
      syrGroup.add(syrFront, syrTop);
      var bubGeo = new THREE.SphereGeometry(1, 10, 8);
      var bubbles = new THREE.InstancedMesh(bubGeo, K.mat('#FFE3A1', { rough: 0.2, emissive: C.liquid[1], ei: 0.35 }), 22);
      bubbles.frustumCulled = false; syrGroup.add(bubbles);
      function wave(x, t) { return Math.sin(x * 0.55 + t * 2.4) * 0.2 + Math.sin(x * 1.25 - t * 3.3) * 0.11; }
      function placeSyrup(t) {
        var f = frontG.attributes.position, tp = topG.attributes.position, i;
        for (i = 0; i <= SYR_N; i++) {
          var x = -SYR_HALF + 2 * SYR_HALF * i / SYR_N, y = wave(x, t);
          f.setY(i * 2, y); tp.setY(i * 2, y); tp.setY(i * 2 + 1, y);
        }
        f.needsUpdate = tp.needsUpdate = true;
        for (i = 0; i < 22; i++) {
          var u = mod(t * (0.22 + (i % 5) * 0.05) + i * 0.37, 1);
          var bx = (-15 + mod(i * 7.9, 30)) * R + Math.sin(t * 0.7 + i) * 0.4;
          var deep = i % 2 === 0;   // половина пузырей всплывает в толще, половина лопается на поверхности
          var s = (deep ? 0.12 + (i % 3) * 0.07 : 0.34 * Math.sin(u * PI));
          dummy.position.set(bx, deep ? -4 + u * 3.6 : wave(bx, t), deep ? 2.35 : 1.6);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(s, s, deep ? s * 0.3 : s);
          dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix);
        }
        bubbles.instanceMatrix.needsUpdate = true;
        syrGroup.position.y = syrup;
      }

      var fx = K.fx(scene, { groundAt: function () { return syrup; }, max: 220 });

      /* ---------------- гора ---------------- */
      var plats = [], rowY = 0, rowN = 0, pathX = 0, lastBerry = 0;
      var syrup = SYRUP_START, clock = 0;

      function addPlat(kind, x, y, hw, amp) {
        var p = { kind: kind, x: x, y: y, hw: hw, cx: x, amp: amp || 0, sp: 0, ph: 0, dx: 0, crumble: -1, gone: -1, berry: false, wob: 0 };
        if (amp) { p.sp = rnd(0.9, 1.3) * C.spoon; p.ph = rnd(0, TAU); p.x = x + Math.sin(clock * p.sp + p.ph) * amp; }
        plats.push(p);
        return p;
      }
      // боковая площадка подальше от уже стоящих в этом ряду
      function sidePlat(taken, narrow) {
        var best = 0, bd = -1;
        for (var k = 0; k < 14; k++) {
          var x = rnd(-EDGE, EDGE), near = 1e9;
          for (var i = 0; i < taken.length; i++) near = Math.min(near, Math.abs(taken[i] - x));
          if (near > bd) { bd = near; best = x; }
        }
        if (bd < 4.8) return null;
        taken.push(best);
        var kind = pickW(C.extra);
        return addPlat(kind, best, rowY + rnd(-0.35, 0.35), (1.9 - narrow) * (BIG ? 1.15 : 1), kind === 'spoon' ? Math.max(0, Math.min(1.5, WALL - 2.1 - Math.abs(best))) : 0);
      }
      function buildRow() {
        rowN++;
        rowY += rnd(2.6, 2.95);
        var narrow = Math.min(0.45, rowY / 220);
        if (rowN % 9 === 0) {   // передышка: широкая тарелка (в большой горе — две)
          pathX = clamp(pathX + rnd(-3, 3), -5.5 * R, 5.5 * R);
          addPlat('plate', pathX, rowY, 4.6);
          if (BIG) addPlat('plate', pathX > 0 ? pathX - rnd(10, 11) : pathX + rnd(10, 11), rowY, 3.8);
          return;
        }
        var kind = pickW(C.main), hw = (2.25 - narrow) * (BIG ? 1.15 : 1);
        var step = rnd(2.6, 6) * (Math.random() < 0.5 ? -1 : 1);
        if (Math.abs(pathX + step) > PATH) step = -step;
        pathX = clamp(pathX + step, -PATH, PATH);
        var amp = kind === 'spoon' ? Math.min(rnd(1.4, 2.4), WALL - 2.3 - Math.abs(pathX)) : 0;
        var main = addPlat(kind, pathX, rowY, kind === 'spoon' ? (BIG ? 2.3 : 2) : hw, Math.max(0, amp));
        var taken = [pathX], extra = null;
        if (BIG || Math.random() < 0.72) extra = sidePlat(taken, narrow);
        if (BIG) sidePlat(taken, narrow);
        if (R > 1.3 && Math.random() < 0.6) sidePlat(taken, narrow);
        if (rowN - lastBerry > (BIG ? 3 : 5) && Math.random() < 0.22) { (extra && extra.kind !== 'cookie' ? extra : main).berry = true; lastBerry = rowN; }
      }
      function grow(top) { while (rowY < top) buildRow(); }
      var base = addPlat('plate', 0, 0, 12.6 * R); base.base = true;   // стол (рисуется отдельно)
      grow(22);

      function updatePlats(dt, t) {
        for (var i = plats.length - 1; i >= 0; i--) {
          var p = plats[i];
          if (p.y < syrup - 2.5) { plats.splice(i, 1); continue; }
          if (p.amp) { var nx = p.cx + Math.sin(t * p.sp + p.ph) * p.amp; p.dx = nx - p.x; p.x = nx; }
          if (p.wob > 0) p.wob = Math.max(0, p.wob - dt * 2.5);
          if (p.crumble > 0) {
            p.crumble -= dt;
            if (p.crumble <= 0) {
              p.crumble = -1; p.gone = 3.2;
              burst('dust', p.x, p.y - 0.3, 1, '#B9773C', 10, 0.7);
              if (onScreen(p.y)) G.sfx('crack', { vol: 0.4, pitch: rnd(0.9, 1.2) });
            }
          } else if (p.gone > 0) { p.gone -= dt; if (p.gone <= 0) p.gone = -1; }
        }
      }
      function drawPlats(t) {
        var k, i, m;
        for (k = 0; k < KINDS.length; k++) meshes[KINDS[k]].n = 0;
        berryMesh.n = 0;
        var lo = cam.y - cam.h - 5, hi = cam.y + cam.h + 5;
        for (i = 0; i < plats.length; i++) {
          var p = plats[i];
          if (p.base || p.gone > 0 || p.y < lo || p.y > hi) continue;
          m = meshes[p.kind];
          if (m.n >= m.cap) continue;
          var shx = 0, shy = 0, rz = 0;
          if (p.crumble > 0) { shx = Math.sin(t * 61 + i) * 0.11; shy = Math.sin(t * 47) * 0.05; rz = Math.sin(t * 53) * 0.035; }
          var sq = p.wob > 0 ? Math.sin(p.wob * 16) * p.wob * 0.35 : 0;
          // печенье после восстановления вырастает
          var grow2 = p.kind === 'cookie' && p.gone > -1 ? 0.2 : 1;
          dummy.position.set(p.x + shx, p.y + shy - sq * 0.3, 0);
          dummy.rotation.set(0, 0, rz);
          dummy.scale.set(p.hw / 2 * grow2, (1 - sq) * grow2, grow2 * 0.65);
          dummy.updateMatrix(); m.mesh.setMatrixAt(m.n++, dummy.matrix);
          if (p.berry && berryMesh.n < berryMesh.cap) {
            dummy.position.set(p.x, p.y + 1.25 + Math.sin(t * 3 + i) * 0.18, 0);
            dummy.rotation.set(0, t * 2, 0);
            dummy.scale.setScalar(1 + Math.sin(t * 6) * 0.08);
            dummy.updateMatrix(); berryMesh.mesh.setMatrixAt(berryMesh.n++, dummy.matrix);
          }
        }
        for (k = 0; k <= KINDS.length; k++) {
          m = k < KINDS.length ? meshes[KINDS[k]] : berryMesh;
          m.mesh.count = m.n;
          m.mesh.instanceMatrix.needsUpdate = true;
        }
      }

      /* ---------------- камера сбоку ---------------- */
      var cam = { x: 0, y: 2, h: 8.5, dist: 26, trauma: 0, pitch: 0.17, yaw: 0, t: 0 };
      var tanH = Math.tan(camera.fov * PI / 360);
      function onScreen(y) { return Math.abs(y - cam.y) < cam.h + 2; }
      function camUpdate(dt, snap) {
        var hi = -1e9, second = -1e9, low = 1e9, i;
        for (i = 0; i < G.players.length; i++) {
          var p = G.players[i], d = p.data;
          if (!d.b || p.out) continue;
          var y = d.b.y;
          if (!d.dead && y < low) low = y;
          if (y > hi) { second = hi; hi = y; } else if (y > second) second = y;
        }
        var asp = camera.aspect || 16 / 9;
        var minH = Math.max(8.5, (WALL + 1.5) / (16 / 9));   // чтобы вся ширина горы помещалась
        var wy = cam.y, wh = Math.max(cam.h, minH);
        if (hi > -1e8) {
          var lead = second > -1e8 ? hi * 0.7 + Math.max(second, hi - 6) * 0.3 : hi;
          var top = Math.max(lead + 5.5, hi + 4.5), bot = Math.min(Math.max(syrup - 3, lead - 16), low < 1e8 ? low - 4 : 1e9);
          wh = clamp((top - bot) / 2, minH, minH + 7);   // отставшие тоже в кадре: камера отъезжает
          wy = top - wh;
        }
        var k = snap ? 1 : 1 - Math.exp(-(wy > cam.y ? 4.5 : 2.6) * dt);
        cam.y += (wy - cam.y) * k; cam.h += (wh - cam.h) * k;
        // HUD партии вписан в 16:9 по центру — на узком экране кадр строим по этой полосе
        var tanV = tanH * Math.min(1, asp / (16 / 9));
        cam.dist = Math.max(cam.h / tanV, (WALL + 1.5) / (tanH * asp));
        cam.t += dt;
        cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        var yaw = cam.yaw + Math.sin(cam.t * 0.31) * 0.03;
        var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
        camera.position.set(Math.sin(yaw) * cp * cam.dist, cam.y + sp * cam.dist, Math.cos(yaw) * cp * cam.dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.6, t = performance.now() / 1000;
          camera.position.x += Math.sin(t * 71) * s; camera.position.y += Math.sin(t * 59 + 1) * s;
        }
        camera.lookAt(0, cam.y, 0);
      }
      function shake(k) { cam.trauma = Math.min(1, cam.trauma + k); }

      /* ---------------- вспомогательное ---------------- */
      var tmpV = new V3(), tmpB = new V3(), popT = 0;
      var bOpt = { color: '#FFFFFF', n: 8, power: 0.6 };
      function burst(kind, x, y, z, color, n, power) {
        if (!onScreen(y)) return;
        tmpB.set(x, y, z); bOpt.color = color; bOpt.n = n; bOpt.power = power;
        fx.burst(kind, tmpB, bOpt);
      }
      function popupAt(text, x, y, color) {
        tmpB.set(x, y, 0);
        var s = G.three.project(tmpB); if (!s.visible) return;
        popT = (popT + 1) % 3;
        G.popup(text, clamp(s.x, 480, 1420), clamp(s.y - popT * 34, 190, 790), color);
      }

      /* ---------------- игроки ---------------- */
      var statusT = 0, idleT = 0, celebT = 0, started = false, boingAt = 0, drownList = [];
      function faceAngle(dir) { return dir * 1.05; }
      function syncScore(p) { p.score = p.out ? 0 : 1000 + Math.max(0, Math.round(p.data.best)); }

      function setupPlayers() {
        var n = G.players.length;
        G.players.forEach(function (p, i) {
          var x = n <= 1 ? 0 : (-8.4 + 16.8 * i / (n - 1)) * R;
          var J = K.jelly(p.look, { r: 1 });
          scene.add(J.group);
          var b = { x: x, y: 1, z: 0, vx: 0, vy: 0, r: 1, grounded: true, plat: base, off: false };
          p.data = {
            J: J, b: b, dir: x > 0 ? -1 : 1, best: 0, cd: 0, stun: 0, coy: 0, buf: 0, dbl: false, dropT: 0, superJ: false,
            dead: false, sink: 0, upHeld: false,
            // бот
            tgt: null, slot: BIG ? ((i % 3) - 1) * 1.5 : 0, wait: 0, stuck: 0, mark: 0, err: 0, holdA: 0, lastA: false, lastB: false, airT: 0, noDbl: false,
          };
          J.update(0, { x: x, y: 0, z: 0, grounded: true, ground: 0, facing: faceAngle(p.data.dir) });
          J.spawn();
          syncScore(p);
        });
      }

      /* ---------------- физика (плоскость X/Y) ---------------- */
      function land(p, pl) {
        var d = p.data, b = d.b, speed = -b.vy;
        b.y = pl.y + b.r; b.vy = 0; b.grounded = true; b.plat = pl; d.dbl = false;
        if (pl.kind === 'blin') {
          b.vy = BOUNCE; b.grounded = false; b.plat = null; pl.wob = 1;
          d.J.squash(0.6);
          if (onScreen(b.y) && clock - boingAt > 0.12) { boingAt = clock; G.sfx('boing', { vol: 0.35, pitch: 0.7 }); }
          return;
        }
        if (pl.kind === 'cookie' && pl.crumble < 0) { pl.crumble = 0.85; if (onScreen(b.y)) G.sfx('tick', { vol: 0.3, pitch: 0.7 }); }
        if (speed > 17) burst('dust', b.x, pl.y, 0.6, '#FFF4E2', 5, 0.5);
      }
      function physics(dt) {
        var n = Math.max(1, Math.min(6, Math.ceil(dt * 120 - 1e-6))), h = dt / n;
        var it, i, j, k;
        for (it = 0; it < n; it++) {
          for (i = 0; i < G.players.length; i++) {
            var p = G.players[i], d = p.data, b = d.b;
            if (!b || d.dead) continue;
            b.vy += GRAV * h;
            if (b.vy < -26) b.vy = -26;
            var foot = b.y - b.r;
            b.x += b.vx * h; b.y += b.vy * h;
            b.grounded = false; b.plat = null;
            if (b.x < -WALL) { b.x = -WALL; if (b.vx < 0) b.vx *= -0.4; }
            if (b.x > WALL) { b.x = WALL; if (b.vx > 0) b.vx *= -0.4; }
            if (b.vy <= 0.01) {
              for (k = 0; k < plats.length; k++) {
                var pl = plats[k];
                if (pl.gone > 0 || foot < pl.y - 0.15 || b.y - b.r > pl.y || Math.abs(b.x - pl.x) > pl.hw + 0.35) continue;
                if (d.dropT > 0 && !pl.base) continue;
                land(p, pl);
                break;
              }
            }
          }
          // желейки мягко расталкивают друг друга вбок
          for (i = 0; i < G.players.length; i++) {
            var a = G.players[i].data.b; if (!a || G.players[i].data.dead) continue;
            for (j = i + 1; j < G.players.length; j++) {
              var c = G.players[j].data.b; if (!c || G.players[j].data.dead) continue;
              var dx = c.x - a.x, dy = c.y - a.y;
              if (Math.abs(dy) > 1.5 || Math.abs(dx) > 1.7) continue;
              var push = (1.7 - Math.abs(dx)) * sgn(dx || (i - j)) * h * 3;
              a.x = clamp(a.x - push, -WALL, WALL); c.x = clamp(c.x + push, -WALL, WALL);
            }
          }
        }
      }

      /* ---------------- управление ---------------- */
      function jump(p, v, second) {
        var d = p.data, b = d.b;
        if (d.superJ) {
          d.superJ = false; v = SUPER;
          G.sfx('whoosh', { vol: 0.5, pitch: 1.5 });
          burst('stars', b.x, b.y - 0.8, 0.5, '#FFE14D', 8, 0.8);
          d.J.celebrate();
        } else if (onScreen(b.y)) G.sfx('boing', { vol: 0.24, pitch: (second ? 1.45 : 0.95) + Math.random() * 0.2 });
        b.vy = v; b.grounded = false; b.plat = null; d.buf = 0; d.coy = 0;
        if (second) { d.dbl = true; d.J.squash(0.25); burst('ring', b.x, b.y - 0.9, 0, '#FFFFFF', 1, 0.4); }
      }
      function shove(p) {
        var d = p.data, b = d.b;
        var best = null, bd = 3.1, i;
        for (i = 0; i < G.players.length; i++) {
          var o = G.players[i]; if (o === p || o.out || o.data.dead) continue;
          var dx = o.data.b.x - b.x;
          if (Math.abs(o.data.b.y - b.y) < 1.7 && Math.abs(dx) < bd && (dx * d.dir > -0.4 || Math.abs(p.inp.x) < 0.3)) { bd = Math.abs(dx); best = o; }
        }
        d.cd = 1.1;
        if (best) d.dir = sgn(best.data.b.x - b.x);
        d.J.poke(d.dir, 0, 0.4);
        G.sfx('whoosh', { vol: 0.3, pitch: 1.2 });
        b.vx = d.dir * 7;
        if (!best) return;
        var t = best.data, tb = t.b;
        tb.vx = d.dir * 14; tb.vy = Math.max(tb.vy, 7); tb.grounded = false; tb.plat = null;
        t.stun = 0.32;
        t.J.hit(0.7, d.dir, 0);
        burst('stars', (b.x + tb.x) / 2, tb.y + 0.4, 0.8, '#FFD23F', 6, 0.7);
        G.sfx('bump', { vol: 0.6, pitch: 1 });
        if (!p.bot || !best.bot) popupAt('Бам!', tb.x, tb.y + 2, '#FF6F91');
        G.buzz(best, 140); G.buzz(p, 30);
      }
      function control(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        d.cd -= dt; d.dropT -= dt;
        if (b.grounded) d.coy = 0.11; else d.coy -= dt;
        var upNow = (+inp.y || 0) < -0.65, jumpPress = inp.aPressed || (upNow && !d.upHeld);
        d.upHeld = upNow;
        if (jumpPress) d.buf = 0.13; else d.buf -= dt;
        var slick = b.grounded && b.plat && b.plat.kind === 'butter';
        if (d.stun > 0) { d.stun -= dt; b.vx *= Math.exp(-(b.grounded ? 3 : 0.5) * dt); return; }
        var x = clamp(+inp.x || 0, -1, 1), down = (+inp.y || 0) > 0.55;
        if (Math.abs(x) > 0.2) d.dir = sgn(x);
        var acc = (b.grounded ? (slick ? 10 : 60) : 34) * dt;
        var dv = x * C.run * (slick ? 1.2 : 1) - b.vx;
        if (Math.abs(x) > 0.05 || b.grounded) b.vx += clamp(dv, slick && Math.abs(x) < 0.05 ? -acc * 0.5 : -acc, slick && Math.abs(x) < 0.05 ? acc * 0.5 : acc);
        if (d.buf > 0) {
          if (down && b.grounded && b.plat && !b.plat.base) { d.dropT = 0.22; d.buf = 0; b.y -= 0.12; b.grounded = false; }
          else if (d.coy > 0) jump(p, JUMP, false);
          else if (jumpPress && !d.dbl) jump(p, JUMP2, true);
        }
        if (!inp.a && !upNow && b.vy > 0 && b.vy < JUMP && !d.dbl) b.vy -= 30 * dt;   // отпустил — прыжок ниже
        if (inp.bPressed && d.cd <= 0) shove(p);
      }

      function takeBerries() {
        for (var k = 0; k < plats.length; k++) {
          var pl = plats[k]; if (!pl.berry || pl.gone > 0) continue;
          for (var i = 0; i < G.players.length; i++) {
            var p = G.players[i], d = p.data, b = d.b;
            if (!b || p.out || d.dead || d.superJ) continue;
            if (Math.abs(b.x - pl.x) > 1.3 || Math.abs(b.y - (pl.y + 1.25)) > 1.5) continue;
            pl.berry = false; d.superJ = true;
            G.sfx('coin', { vol: 0.5, pitch: 1.2 });
            burst('confetti', b.x, b.y + 0.6, 0.6, '#E8234F', 12, 0.5);
            popupAt('Супер-прыжок!', b.x, b.y + 2, '#E8234F');
            G.buzz(p, 60);
            break;
          }
        }
      }

      function drown(p) {
        var d = p.data, b = d.b;
        d.dead = true; d.sink = 0; d.superJ = false;
        burst('drops', b.x, syrup + 0.2, 1.2, C.liquid[1], 16, 0.9);
        burst('ring', b.x, syrup + 0.15, 1.6, C.liquid[1], 1, 0.7);
        popupAt('Буль!', b.x, syrup + 1.6, C.liquid[0]);
        d.J.hit(1, 0, 1);
        G.sfx('plop', { vol: 0.7, pitch: 0.8 });
        G.eliminate(p, { fx: false });
        syncScore(p);
        shake(0.25);
      }
      function lower(a, b) { return a.data.b.y - b.data.b.y; }

      /* ---------------- общий шаг ---------------- */
      function tick(dt, live) {
        clock += dt;
        var i, p, d, b;
        var lead = 0;
        for (i = 0; i < G.players.length; i++) { p = G.players[i]; if (!p.out && p.data.b && p.data.b.y > lead) lead = p.data.b.y; }
        if (live) {
          var t = G.time;
          var v = t < 3.5 ? 0 : 0.7 + (t - 3.5) * 0.022 + Math.max(0, t - 42) * 0.045;
          var gap = lead - syrup;
          if (t > 18 && gap > 15) v += Math.min(1.2, (gap - 15) * 0.18);   // не даём сиропу пропасть из виду
          syrup += v * C.syrup * dt;
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
          if (t > 42 && !d_said) { d_said = true; G.status('Сироп закипает!'); statusT = 3; G.sfx('sizzle', { vol: 0.5 }); }
        }
        grow(Math.max(lead, cam.y) + 18);
        updatePlats(dt, clock);

        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; b = d.b; if (!b || d.dead) continue;
          if (b.grounded && b.plat) b.x += b.plat.dx;   // едет вместе с ложкой
          if (live && !p.out) control(p, dt);
          else if (b.grounded) b.vx *= Math.exp(-6 * dt);
        }
        physics(dt);
        if (live) {
          takeBerries();
          drownList.length = 0;
          for (i = 0; i < G.players.length; i++) {
            p = G.players[i]; d = p.data; b = d.b; if (!b || p.out || d.dead) continue;
            if (b.grounded && b.y - b.r > d.best) { d.best = b.y - b.r; syncScore(p); }
            p.stats.dist += (Math.abs(b.vx) + Math.abs(b.vy)) * 48 * dt;
            if (!b.grounded) p.stats.air += dt;
            // сильно отстал — тёплый пар подбрасывает: никто не остаётся один внизу за кадром
            if (b.grounded && b.y < lead - 15) {
              d.lagT = (d.lagT || 0) + dt;
              if (d.lagT > 0.8) { d.lagT = 0; b.vy = SUPER + 3; b.grounded = false; b.plat = null; d.superJ = true; d.J.squash(0.6); burst('dust', b.x, b.y - 0.8, 0.5, '#FFFFFF', 12, 0.9); popupAt('Подбросило!', b.x, b.y + 2, '#4D6BFE'); G.sfx('whoosh', { vol: 0.4, pitch: 1.2 }); }
            } else if (b.grounded) d.lagT = 0;
            // а кто всё равно провалился ниже кадра — струя пара поднимает обратно к своим
            d.offT = b.y < cam.y - cam.h - 1 && b.vy < 4 ? (d.offT || 0) + dt : 0;
            if (d.offT > 1.2 && b.y < lead - 20) { d.offT = 0; b.vy = Math.sqrt(-2 * GRAV * (lead - 13 - b.y)); b.grounded = false; b.plat = null; popupAt('Подбросило!', b.x, cam.y - cam.h + 3, '#4D6BFE'); G.sfx('whoosh', { vol: 0.4, pitch: 0.9 }); }
            if (b.y - 0.25 < syrup) drownList.push(p);
          }
          if (drownList.length) {
            drownList.sort(lower);   // нижние тонут первыми — они и займут последние места
            for (i = 0; i < drownList.length && !G.frozen; i++) drown(drownList[i]);
          }
        }
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; b = d.b; if (!b) continue;
          var J = d.J;
          if (d.dead) {   // медленно уходит в сироп
            d.sink += dt;
            if (J.group.visible) {
              J.update(dt, { x: b.x, y: syrup - 0.7 - d.sink * 1.1, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, facing: faceAngle(d.dir), ground: null });
              if (d.sink > 1.6) J.group.visible = false;
            }
            continue;
          }
          var ground = b.grounded ? b.y - b.r : syrup;
          if (!b.grounded) for (var k = 0; k < plats.length; k++) {
            var pl = plats[k];
            if (pl.gone <= 0 && pl.y > ground && pl.y <= b.y - b.r + 0.2 && Math.abs(b.x - pl.x) <= pl.hw) ground = pl.y;
          }
          J.update(dt, { x: b.x, y: b.y - b.r, z: K.passZ(d, b, plats, dt, platDepth), vx: b.vx, vy: b.vy, vz: 0, grounded: b.grounded, facing: faceAngle(d.dir), ground: ground });
          J.group.visible = b.y > cam.y - cam.h - 4;
          if (d.superJ && Math.random() < dt * 9) burst('stars', b.x + rnd(-0.9, 0.9), b.y + rnd(-0.6, 0.9), 0.8, '#FFE14D', 1, 0.2);
        }
        fx.update(dt);
      }
      function platDepth(pl) { return pl.base ? 0 : Math.min(2.2, pl.hw * 0.7); }
      var d_said = false;

      /* ---------------- боты ---------------- */
      // сколько других желеек уже сидит на площадке или метит на неё (в большой горе боты расходятся)
      function crowd(pl, self) {
        if (!BIG) return 0;
        var n = 0;
        for (var i = 0; i < G.players.length; i++) {
          var o = G.players[i]; if (o === self || o.out || o.data.dead) continue;
          if (o.data.tgt === pl || o.data.b.plat === pl) n++;
        }
        return pl.hw > 3 ? n * 0.3 : n;
      }
      // подходит ли площадка для приземления, если стартовать с этой скоростью; возвращает время полёта или -1
      function airTime(b, vy, pl) {
        if (pl.gone > 0 || (pl.crumble > 0 && pl.crumble < 0.4)) return -1;
        var t = fallTime(b.y - b.r, vy, pl.y + 0.15);
        if (t < 0) return -1;
        var px = futureX(pl, t);
        return Math.abs(px - b.x) <= C.run * Math.max(0, t - 0.08) + pl.hw * 0.7 ? t : -1;
      }
      function futureX(pl, t) { return pl.amp ? pl.cx + Math.sin((clock + t) * pl.sp + pl.ph) * pl.amp : pl.x; }
      // лучшая площадка для приземления из воздуха: повыше и поближе
      function bestLanding(b, vy, self) {
        var best = null, bs = -1e9;
        for (var k = 0; k < plats.length; k++) {
          var pl = plats[k];
          if (pl.y < syrup + 0.6 || airTime(b, vy, pl) < 0) continue;
          var s = pl.y * 2 - Math.abs(pl.x - b.x) * 0.25 - (pl.kind === 'cookie' ? 1.5 : 0) - (pl.kind === 'butter' ? 0.4 : 0) - crowd(pl, self) * 3.5;
          if (s > bs) { bs = s; best = pl; }
        }
        return best;
      }
      // следующая цель с земли
      function nextTarget(p) {
        var d = p.data, b = d.b, L = G.level, from = b.plat, foot = b.y - b.r;
        var best = null, bs = 1e9;
        for (var k = 0; k < plats.length; k++) {
          var pl = plats[k];
          var up = pl.y - foot;
          if (pl === from || up < 0.8 || up > 5.6 || pl.gone > 0 || pl.crumble > 0) continue;
          var lo = from ? from.x - from.hw : -WALL, hi = from ? from.x + from.hw : WALL;
          var near = clamp(pl.x, lo, hi), gapX = Math.max(0, Math.abs(pl.x - near) - pl.hw * 0.6);
          if (gapX > (up > 3.2 ? 6.5 : 4.8) && !pl.amp) continue;
          var s = gapX + Math.abs(pl.x - b.x) * 0.15 + (up > 3.3 ? 2.5 : 0) - up * 0.4
            + (pl.kind === 'cookie' ? 0.5 + L * 2 : 0) - (pl.berry ? 1.5 + L * 2 : 0) + Math.random() * (3.2 - L * 2.6) + (d.avoid === pl ? 6 : 0) + crowd(pl, p) * 3.5;
          if (s < bs) { bs = s; best = pl; }
        }
        return best;
      }
      function botInput(p, dt) {
        var d = p.data, b = d.b, inp = p.inp, L = G.level;
        var mx = 0, my = 0, bb = false, wantA = false;
        d.holdA -= dt;
        if (d.stun > 0) { inp.x = 0; inp.y = 0; inp.a = false; inp.b = false; d.lastA = d.lastB = false; return; }
        // давно не поднимался — пробуем другую площадку
        if (b.y > d.mark + 1.5) { d.mark = b.y; d.stuck = 0; } else if ((d.stuck += dt) > 3) { d.stuck = 0; d.avoid = d.tgt; d.tgt = null; d.mark = b.y; }

        if (b.grounded) {
          if (d.airT > 0) {   // только приземлились: слабые думают дольше
            d.airT = 0; d.tgt = null;
            d.wait = (1 - L) * rnd(0.15, 0.65) + rnd(0, 0.1);
            if (b.plat && b.plat.kind === 'cookie') d.wait = Math.min(d.wait, 0.3);
            d.err = rnd(-1, 1) * (1 - L) * 1.5;
          }
          if (!d.tgt || d.tgt.gone > 0 || d.tgt.y < b.y || plats.indexOf(d.tgt) < 0) d.tgt = nextTarget(p);
          d.wait -= dt;
          var T = d.tgt, from = b.plat;
          if (T && from) {
            var edge = Math.max(0.2, from.hw - (from.kind === 'butter' ? 1 : 0.25));
            var go = clamp(T.x + d.slot, from.x - edge, from.x + edge);
            if (Math.abs(go - b.x) > 0.45) mx = sgn(go - b.x);
            var up = T.y - (b.y - b.r), far = Math.abs(T.x - b.x) - T.hw * 0.6;
            var ready = Math.abs(go - b.x) < 0.9 && d.wait <= 0;
            if (ready && (far < (up > 3.2 ? 6 : 4.4) || d.stuck > 1.8)) { wantA = true; d.holdA = 0.55; }
          } else {   // некуда прыгать: к середине и подпрыгнуть — прыжок откроет варианты
            mx = Math.abs(b.x) > 1 ? -sgn(b.x) : 0;
            if (d.wait <= 0) { wantA = true; d.holdA = 0.55; d.wait = 0.5; }
          }
          if (from && from.crumble > 0 && from.crumble < 0.35) { wantA = true; d.holdA = 0.55; }
        } else {
          d.airT += dt;
          var G2 = d.tgt;
          if (!G2 || G2.gone > 0 || airTime(b, b.vy, G2) < 0) {
            var alt = bestLanding(b, b.vy, p);
            var climbing = b.vy > 3 && G2 && G2.gone <= 0 && fallTime(b.y - b.r, b.vy, G2.y) >= 0;
            if (!climbing) G2 = alt;
            // падаем мимо или ниже, чем были: спасает второй прыжок
            if (!d.dbl && b.vy < 1.5) {
              var two = bestLanding(b, JUMP2, p);
              if (two && (!alt || two.y > alt.y + 1) && Math.random() < 0.55 + L * 0.45) { wantA = true; d.holdA = 0.4; G2 = two; }
              else if (!two && !alt && b.vy < -2) { wantA = true; d.holdA = 0.4; }
            }
            d.tgt = G2;
          } else if (!d.dbl && b.vy < 0.5 && b.y - b.r < G2.y - 0.1) { wantA = true; d.holdA = 0.4; }
          if (G2) {
            var t = Math.max(0, fallTime(b.y - b.r, b.vy, G2.y));
            var aim = futureX(G2, t) + d.err * Math.min(1, G2.hw * 0.6) + clamp(d.slot, -G2.hw * 0.5, G2.hw * 0.5);
            var dx = aim - (b.x + b.vx * 0.06);
            mx = clamp(dx / 0.8, -1, 1);
          }
        }
        // толкнуть соседа
        if (d.cd <= 0 && b.grounded && G.time > 4 && Math.random() < dt * (0.25 + L * 1.1)) {
          for (var i = 0; i < G.players.length; i++) {
            var o = G.players[i]; if (o === p || o.out || o.data.dead) continue;
            if (Math.abs(o.data.b.y - b.y) < 1.2 && Math.abs(o.data.b.x - b.x) < 2.4) { bb = true; break; }
          }
        }
        // нажатие считается по фронту: если кнопка ещё зажата — сначала отпустить
        var a = d.holdA > 0;
        if (wantA && d.lastA) { a = false; }
        inp.x = mx; inp.y = my; inp.a = a; inp.b = bb && !d.lastB;
        d.lastA = inp.a; d.lastB = inp.b;
      }

      /* ---------------- 2D поверх ---------------- */
      var tags = [], tagPool = [];
      function drawArrow(ctx, x, y, color) {
        ctx.beginPath(); ctx.moveTo(x, y + 26); ctx.lineTo(x - 20, y); ctx.lineTo(x - 8, y); ctx.lineTo(x - 8, y - 18);
        ctx.lineTo(x + 8, y - 18); ctx.lineTo(x + 8, y); ctx.lineTo(x + 20, y); ctx.closePath();
        ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
      }
      function drawTags(ctx) {
        tags.length = 0;
        var i, p, d, s, tg;
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data;
          if (!d.J || p.out || d.dead) continue;
          tg = tagPool[i] || (tagPool[i] = { x: 0, y: 0, w: 0, h: 30, dx: 0, dy: 0, p: null, low: false });
          tg.p = p; tg.low = d.b.y < cam.y - cam.h + 0.6;
          if (tg.low) {
            tmpV.set(d.b.x, cam.y, 0); s = G.three.project(tmpV);
            tg.x = clamp(s.x, 480, 1250); tg.y = 828;
          } else {
            s = G.three.project(d.J.top(tmpV));
            if (!s.visible) continue;
            var minY = s.x > 430 && s.x < 1170 ? 130 : 104;
            tg.x = s.x; tg.y = Math.max(minY, s.y - 4);
          }
          tg.w = p.name.length * 12 + 18;
          tags.push(tg);
        }
        K.declutter(tags, { axis: 'y' });
        for (i = 0; i < tags.length; i++) {
          tg = tags[i];
          var x = tg.x + tg.dx, y = tg.y + tg.dy;
          G.draw.text(ctx, tg.p.name, x, y - 12, { size: 22, font: 'hand', color: INK, outline: 6, outlineColor: '#FFF8E7' });
          if (tg.low) drawArrow(ctx, tg.x, 848, tg.p.color);
        }
      }
      // сироп ушёл за нижний край — плашка говорит, насколько он близко
      function drawSyrupHint(ctx) {
        tmpV.set(0, syrup, 0);
        var s = G.three.project(tmpV);
        if (s.y < 890) return;
        var lo = 1e9;
        for (var i = 0; i < G.players.length; i++) { var p = G.players[i]; if (!p.out && p.data.b && p.data.b.y < lo) lo = p.data.b.y; }
        if (lo > 1e8) return;
        G.draw.panel(ctx, 1290, 850, 250, 42, { r: 16, fill: C.liquid[1], lw: 3 });
        G.draw.text(ctx, 'Сироп: ' + Math.max(1, Math.round(lo - 1 - syrup)) + ' м вниз', 1415, 872, { size: 24, font: 'hand', color: INK });
      }
      // шкала справа: где сироп и кто на какой высоте
      function drawGauge(ctx) {
        var lo = syrup, hi = syrup + 24, i, p;
        for (i = 0; i < G.players.length; i++) { p = G.players[i]; if (!p.out && p.data.b && p.data.b.y + 2 > hi) hi = p.data.b.y + 2; }
        var x = 1556, top = 190, bot = 700;
        G.draw.panel(ctx, x - 26, top - 46, 52, bot - top + 92, { r: 22, fill: '#FFF8E7', lw: 3 });
        ctx.fillStyle = C.liquid[0];
        G.draw.rr(ctx, x - 18, bot - 6, 36, 40, 14); ctx.fill();
        ctx.fillStyle = INK; ctx.fillRect(x - 2, top, 4, bot - top - 6);
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i];
          if (p.out || !p.data.b) continue;
          var y = bot - 16 - clamp((p.data.b.y - lo) / (hi - lo), 0, 1) * (bot - 16 - top);
          ctx.beginPath(); ctx.arc(x + ((i % 3) - 1) * 9, y, 11, 0, TAU);
          ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        }
        var best = 0;
        for (i = 0; i < G.players.length; i++) if (G.players[i].data.best > best) best = G.players[i].data.best;
        G.draw.text(ctx, Math.round(best) + ' м', x, top - 22, { size: 20, font: 'hand', color: INK });
      }

      /* ---------------- итог по таймеру: кто выше ---------------- */
      function finalOrder() {
        var alive = G.players.filter(function (p) { return !p.out; });
        var dead = G.players.filter(function (p) { return p.out; });
        alive.sort(function (a, b) { return b.data.b.y - a.data.b.y; });
        dead.sort(function (a, b) { return b.outAt - a.outAt; });
        var groups = [];
        alive.forEach(function (p) {
          var g = groups[groups.length - 1];
          if (g && Math.abs(g[0].data.b.y - p.data.b.y) < 0.05) g.push(p); else groups.push([p]);
        });
        dead.forEach(function (p) { groups.push([p]); });
        return groups;
      }

      function render() { drawPlats(clock); placeSyrup(clock); placeBack(cam.y, clock); }

      return {
        start: function () {
          setupPlayers();
          camUpdate(0, true);
          render();
        },
        update: function (dt) {
          if (!started) {
            started = true;
            for (var i = 0; i < G.players.length; i++) if (G.players[i].data.J) G.players[i].data.J.lookAt(null);
            G.status(C.hello); statusT = 3.2;
          }
          cam.yaw += (0 - cam.yaw) * Math.min(1, dt * 6);
          tick(dt, true);
          camUpdate(dt, false);
          render();
        },
        idle: function (dt) {
          idleT += dt;
          var i, p;
          if (!(G.time > 0)) {
            cam.yaw = 0.14 * Math.sin(idleT * PI / 4.2);
            for (i = 0; i < G.players.length; i++) if (G.players[i].data.J) G.players[i].data.J.lookAt(camera.position);
          } else {
            cam.yaw = 0.12 * Math.sin(idleT * 0.5);
            celebT -= dt;
            if (celebT <= 0) {
              celebT = 1.3;
              for (i = 0; i < G.players.length; i++) { p = G.players[i]; if (!p.out && p.data.J && p.place === 1) p.data.J.celebrate(); }
            }
          }
          tick(dt, false);
          camUpdate(dt, false);
          render();
        },
        bot: function (p, dt) {
          var d = p.data;
          if (!d.b || d.dead || p.out) { p.inp.x = 0; p.inp.y = 0; p.inp.a = false; p.inp.b = false; return; }
          botInput(p, dt);
        },
        draw: function (ctx) {
          drawTags(ctx);
          if (!G.frozen) { drawSyrupHint(ctx); drawGauge(ctx); }
        },
        timeUp: function () {
          G.sfx('whistle', { vol: 0.5 });
          G.status('');
          G.finish(finalOrder());
        },
        destroy: function () {
          scene.traverse(function (o) { if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } });
          K.dispose(scene);
          platMat.dispose(); skyTex.dispose();
          for (var i = 0; i < G.players.length; i++) if (G.players[i].data) { G.players[i].data.J = null; G.players[i].data.b = null; }
          plats.length = 0;
        },
      };
    },
  });
})();
