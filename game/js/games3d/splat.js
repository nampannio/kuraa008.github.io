/* ЖЕЛЕЙКИ — 3D-мини-игра «Вареньевая перестрелка» (id 'splat').
   2.5D: играется как 2D-стрелялка сверху (движение по плоскости XZ), но желейки, укрытия и стол — объёмные.
   Камера неподвижная, сверху под углом ~60°, не крутится — только плавно сдвигается/отъезжает, чтобы видеть всех.
   Две команды (клубничные и мятные) стреляют каплями варенья. 3 попадания — «заляпан»: растёкся лужей, через 3 с — снова на базе.
   Счёт команды — заляпы. Пол красится вареньем команды (холст 256×256) — в конце +3 очка той, у кого больше пола.
   Карты (G.map): 'kitchen' — кухонный стол, 'feast' — большой праздничный стол, 'shelf' — буфет с коридорами-полками.
   Договор — SPEC.md, «3D-игры». API набора — шапка js/kit3d.js. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2;
  var TEAMS = [
    { name: 'Клубничные', who: 'клубничных', col: '#FF3B6B', paint: 'rgba(232,36,79,0.93)', dark: '#A3123A' },
    { name: 'Мятные', who: 'мятных', col: '#1FC7A8', paint: 'rgba(16,174,146,0.93)', dark: '#0A6E5C' },
  ];
  // карты: размер столешницы, цвет скатерти и раскладка укрытий для левой половины (правая — зеркально, x → -x)
  // [вид, x, z, опции]; x = 0 — одна штука по центру. База (большая банка) и коврик ставятся сами у краёв.
  var MAPS = {
    kitchen: { name: 'Кухонный стол', w: 43, d: 25, cloth: '#5B8FE6', extra: ['butter', -5.6, 0], items: [
      ['cake', 0, 0, { r: 2.0, h: 1.6 }],
      ['butter', -6, -6.2], ['butter', -6, 6.2],
      ['toaster', -11, -7.8], ['cereal', -11, 7.8],
      ['jar', -9.6, 0, { c: ['#FFB627', '#9B5DE5'] }],
      ['board', -14.6, -4.3], ['board', -14.6, 4.3],
      ['cup', -3.6, -10.2, { c: ['#FF9DB0', '#7FD8CF'] }], ['cup', -3.6, 10.2, { c: ['#7FD8CF', '#FF9DB0'], rot: Math.PI }],
    ] },
    feast: { name: 'Праздник', w: 50, d: 29, cloth: '#F2C14E', extra: ['butter', -9.5, 0], items: [
      ['cake', 0, 0, { r: 2.7, h: 2.0 }],
      ['cake', -9, -8, { r: 1.6, h: 1.5, c: '#B48BE0' }], ['cake', -9, 8, { r: 1.6, h: 1.5, c: '#7FD8CF' }],
      ['cup', -6, 0, { c: ['#FF9DB0', '#7FD8CF'] }],
      ['butter', -4.5, -11], ['butter', -4.5, 11],
      ['jar', -15, 0, { c: ['#FFB627', '#9B5DE5'] }],
      ['toaster', -16, -10], ['cereal', -16, 10],
      ['board', -19.2, -4.4], ['board', -19.2, 4.4],
      ['donut', -13, -4.5, { c: '#FF6F91' }], ['donut', -12, 5, { c: '#9B5DE5' }], ['donut', 0, -9.5, { c: '#FFB627' }], ['donut', 0, 9.5, { c: '#4D6BFE' }],
    ] },
    shelf: { name: 'Буфет', w: 40, d: 24, cloth: '#B48BE0', extra: ['butter', -4.5, 0], items: [
      ['wall', -7, -4.4, { len: 8 }], ['wall', -7, 4.4, { len: 8 }],
      ['cup', 0, 0, { c: ['#FFFFFF', '#FFFFFF'] }],
      ['butter', -6, -8.6], ['toaster', -6, 8.6],
      ['jar', -13, -8.4, { c: ['#FFB627', '#9B5DE5'] }], ['cup', -13, 8.4, { c: ['#FF9DB0', '#7FD8CF'], rot: Math.PI }],
      ['board', -13.4, -2.6], ['board', -13.4, 2.6],
      ['cereal', 0, -9.6], ['cereal', 0, 9.6],
    ] },
  };
  var MAP_LIST = ['kitchen', 'feast', 'shelf'];

  var SPEED = 8, ROLL_SP = 15, ROLL_T = 0.38;
  var SHOT_SP = 21, SHOT_G = -10, RANGE = 14.5, FIRE_CD = 0.15, AMMO = 12, AMMO_REGEN = 6;
  var MAXP = 200, FLOOR_BONUS = 3;
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function angDiff(a, b) { var d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  ZH.registerGame({
    id: 'splat', dim: '3d',
    name: 'Вареньевая перестрелка',
    goal: 'Две команды! Заляпай соперников вареньем: 3 капли — и он лужа. Больше заляпов — победа команде.',
    controls: 'Джойстик — бег · «Огонь» — стрелять, прицел сам · «Прыжок» — на бегу кувырок. Пол в своём варенье — бонус!',
    pad: { layout: 'move', a: 'Прыжок', b: 'Огонь' },
    time: 80, elimination: false, showScores: true, team: true,
    maps: MAP_LIST.map(function (id) { return { id: id, name: MAPS[id].name }; }),

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.6 : G.level;
      var MAP = MAPS[G.map] || MAPS[MAP_LIST[0]];
      // при 5–8 участниках стол чуть больше и предметы раздвинуты; при 7–8 — ещё пара укрытий (зеркально)
      var R = G.roomy || 1, KS = 1 + (R - 1) * 0.5;
      var AW = MAP.w * KS, AD = MAP.d * KS, HX = AW / 2, HZ = AD / 2, BASE_X = HX - 1.5;
      var ITEMS = MAP.items.map(function (it) { return [it[0], it[1] * KS, it[2] * KS, it[3]]; });
      if (R > 1.3) ITEMS.push(MAP.extra);

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 4, mapSize: 1024, fog: false, fov: 38 });
      var scene = S.scene, camera = S.camera, lights = S.lights;
      T3.view(scene, camera);

      // пол комнаты внизу (чтобы под столом не было пустоты) и стол-арена — без стен, ничего не загораживает
      var floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 220), K.mat('#E6C49A', { rough: 0.9 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -4.6; floor.receiveShadow = true; scene.add(floor);
      scene.add(K.table(AW + 1.2, AD + 1.2, { h: 4.1, color: MAP.cloth }));
      (function () {   // низкий деревянный бортик по краю
        var w = 0.45, h = 0.42;
        scene.add(K.build([
          P(K.rbox(AW + 1.2 + w * 2, h, w, 0.12, 2), '#C98B55', [0, h / 2, -HZ - 0.6 - w / 2]),
          P(K.rbox(AW + 1.2 + w * 2, h, w, 0.12, 2), '#C98B55', [0, h / 2, HZ + 0.6 + w / 2]),
          P(K.rbox(w, h, AD + 1.2, 0.12, 2), '#C98B55', [-HX - 0.6 - w / 2, h / 2, 0]),
          P(K.rbox(w, h, AD + 1.2, 0.12, 2), '#C98B55', [HX + 0.6 + w / 2, h / 2, 0]),
        ], { outline: 0.04 }));
      })();

      /* ---------------- укрытия ---------------- */
      var solids = [], covers = [], protos = {};
      function addProp(obj, x, z, hx, hz, h, rotY, s) {
        obj.position.set(x, 0, z);
        if (rotY) obj.rotation.y = rotY;
        if (s) obj.scale.setScalar(s);
        scene.add(obj);
        if (hx) { solids.push({ min: { x: x - hx, y: 0, z: z - hz }, max: { x: x + hx, y: h, z: z + hz } }); covers.push({ x: x, z: z, hx: hx, hz: hz, h: h }); }
        return obj;
      }
      // одна геометрия на вид предмета, копии делят её (и общий материал набора)
      function shared(key, make) {
        var pr = protos[key] || (protos[key] = make());
        var m = new THREE.Mesh(pr.geometry, pr.material); m.castShadow = m.receiveShadow = true;
        if (pr.children[0]) m.add(new THREE.Mesh(pr.children[0].geometry, pr.children[0].material));
        return m;
      }
      function butter() {
        return shared('butter', function () {
          return K.build([
            P(K.rbox(2.6, 1.6, 1.7, 0.28, 3), '#FFE07A', [0, 0.8, 0]),
            P(K.rbox(2.72, 0.72, 1.82, 0.12, 2), '#FFFFFF', [0, 0.36, 0]),
            P(K.rbox(2.74, 0.12, 1.84, 0.05, 1), '#4D6BFE', [0, 0.56, 0]),
            P(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 12, 1), '#FFF2B8', [0.4, 1.62, 0], [0, 0, Math.PI / 2], [1, 1, 0.5]),
          ], { outline: 0.045 });
        });
      }
      function cereal() {
        return shared('cereal', function () {
          var parts = [P(K.rbox(2.8, 3.0, 1.2, 0.12, 2), '#FF8A3D', [0, 1.5, 0]),
            P(K.rbox(2.82, 0.42, 1.22, 0.08, 2), '#D7263D', [0, 2.82, 0]),
            P(K.rbox(2.2, 1.5, 0.06, 0.08, 1), '#FFF4D6', [0, 1.55, 0.6])];
          var RC = ['#FFD23F', '#FF6F91', '#8EDB4F', '#4D6BFE'];
          for (var i = 0; i < 6; i++) parts.push(P(new THREE.TorusGeometry(0.2, 0.08, 6, 14), RC[i % 4], [-0.7 + (i % 3) * 0.7, 1.25 + Math.floor(i / 3) * 0.6, 0.66]));
          return K.build(parts, { outline: 0.045 });
        });
      }
      function board() {
        return shared('board', function () {
          return K.build([
            P(K.rbox(0.5, 2.2, 4.2, 0.18, 3), '#D9A066', [0, 1.1, 0]),
            P(new THREE.CylinderGeometry(0.26, 0.26, 0.54, 14), '#8A5A33', [0, 1.65, 1.55], [0, 0, Math.PI / 2]),
            P(K.rbox(0.53, 0.03, 3.4, 0.01, 1), '#C98B55', [0, 0.6, -0.2]),
            P(K.rbox(0.53, 0.03, 3.0, 0.01, 1), '#C98B55', [0, 1.05, -0.4]),
          ], { outline: 0.045 });
        });
      }
      function wall(len) {   // полка буфета, поставленная на ребро
        return shared('wall' + len, function () {
          var parts = [P(K.rbox(len, 2.0, 0.5, 0.18, 3), '#C98B55', [0, 1.0, 0]), P(K.rbox(len - 0.3, 0.12, 0.56, 0.05, 1), '#FFFFFF', [0, 1.94, 0])];
          var JC = ['#FF4F79', '#FFB627', '#8EDB4F', '#9B5DE5'];
          for (var i = 0; i < Math.floor(len / 1.6); i++) parts.push(P(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 10), JC[i % 4], [-len / 2 + 0.8 + i * 1.6, 2.25, 0]));
          for (i = 0; i < 3; i++) parts.push(P(K.rbox(len - 0.6, 0.03, 0.52, 0.01, 1), '#8A5A33', [0, 0.45 + i * 0.5, 0]));
          return K.build(parts, { outline: 0.045 });
        });
      }
      function pick2(c, sd) { return Array.isArray(c) ? c[sd < 0 ? 0 : 1] : c; }
      function place(it, sd) {
        var kind = it[0], z = it[2], o = it[3] || {};
        var x = it[1] === 0 ? 0 : (sd < 0 ? it[1] : -it[1]);   // раскладка дана для левой половины
        var rot = o.rot ? o.rot * (sd < 0 ? 1 : -1) : 0;
        if (kind === 'cake') { var r = o.r || 2, h = o.h || 1.6; addProp(K.cake(r, h, { color: o.c }), x, z, r * 1.05, r * 1.05, h + 0.2); }
        else if (kind === 'butter') addProp(butter(), x, z, 1.36, 0.92, 1.7);
        else if (kind === 'toaster') addProp(K.toaster(), x, z, 1.63, 0.98, 2.2, 0, 1.3);
        else if (kind === 'cereal') addProp(cereal(), x, z, 1.42, 0.62, 3.0);
        else if (kind === 'jar') addProp(K.jar(pick2(o.c, sd)), x, z, 0.98, 0.98, 2.5, 0, 1.05);
        else if (kind === 'board') addProp(board(), x, z, 0.26, 2.12, 2.2);
        else if (kind === 'cup') addProp(K.cup({ color: pick2(o.c, sd) }), x, z, 1.1, 1.1, 1.8, rot + sd * 0.6, 1.45);
        else if (kind === 'wall') addProp(wall(o.len || 8), x, z, (o.len || 8) / 2, 0.27, 2.0);
        else if (kind === 'donut') addProp(K.donut(o.c), x, z, 1.2, 1.2, 1.0, sd * 0.4, 1.2);   // низкий: можно запрыгнуть, капли идут поверх
      }
      ITEMS.forEach(function (it) { if (it[1] === 0) place(it, -1); else { place(it, -1); place(it, 1); } });
      [-1, 1].forEach(function (sd) { addProp(K.jar(TEAMS[sd < 0 ? 0 : 1].col), sd * BASE_X, 0, 1.3, 1.3, 3.4, 0, 1.5); });   // база — большая банка варенья команды
      var bounds = { minX: -HX, maxX: HX, minZ: -HZ, maxZ: HZ };

      /* ---------------- варенье на полу: холст 256×256 + сетка владения для подсчёта ---------------- */
      var PC = document.createElement('canvas'); PC.width = PC.height = 256;
      var pc = PC.getContext('2d', { willReadFrequently: true });
      var ptex = new THREE.CanvasTexture(PC);
      ptex.encoding = THREE.sRGBEncoding; ptex.minFilter = THREE.LinearFilter; ptex.generateMipmaps = false;
      var pmat = K.lit({ map: ptex, transparent: true, roughness: 0.18, metalness: 0, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      var pmesh = new THREE.Mesh(new THREE.PlaneGeometry(AW, AD), pmat);
      pmesh.rotation.x = -Math.PI / 2; pmesh.position.y = 0.025; pmesh.receiveShadow = true; pmesh.renderOrder = -1;
      scene.add(pmesh);
      var GW = Math.ceil(AW), GD = Math.ceil(AD), grid = new Int8Array(GW * GD), cover = [GW * GD, 0, 0], pDirty = false, pUpT = 0;
      function paint(x, z, rad, team, mark) {
        pc.setTransform(256 / AW, 0, 0, 256 / AD, 128, 128);   // рисуем прямо в мировых единицах
        pc.fillStyle = TEAMS[team].paint;
        pc.beginPath(); pc.arc(x, z, rad, 0, TAU); pc.fill();
        var n = 3 + (Math.random() * 4 | 0), a, dd, i;
        for (i = 0; i < n; i++) {
          a = Math.random() * TAU; dd = rad * rnd(0.5, 1.0);
          pc.beginPath(); pc.arc(x + Math.cos(a) * dd, z + Math.sin(a) * dd, rad * rnd(0.25, 0.5), 0, TAU); pc.fill();
        }
        for (i = 0; i < 2; i++) {
          a = Math.random() * TAU; dd = rad * rnd(1.3, 2.0);
          pc.beginPath(); pc.arc(x + Math.cos(a) * dd, z + Math.sin(a) * dd, rad * rnd(0.1, 0.18), 0, TAU); pc.fill();
        }
        pDirty = true;
        if (!mark) return;
        var r2 = rad * 1.15, x0 = Math.max(0, Math.floor(x - r2 + HX)), x1 = Math.min(GW - 1, Math.floor(x + r2 + HX));
        var z0 = Math.max(0, Math.floor(z - r2 + HZ)), z1 = Math.min(GD - 1, Math.floor(z + r2 + HZ));
        for (var gz = z0; gz <= z1; gz++) for (var gx = x0; gx <= x1; gx++) {
          var cx = gx + 0.5 - HX, cz = gz + 0.5 - HZ;
          if ((cx - x) * (cx - x) + (cz - z) * (cz - z) > r2 * r2) continue;
          var k = gz * GW + gx, was = grid[k];
          if (was === team + 1) continue;
          cover[was]--; grid[k] = team + 1; cover[team + 1]++;
        }
      }
      // коврики-лужи у баз (картинка, в счёт не идут)
      paint(-(HX - 3.5), 0, 3.4, 0, false); paint(HX - 3.5, 0, 3.4, 1, false);

      /* ---------------- капли варенья: один InstancedMesh ---------------- */
      var shotGeo = new THREE.SphereGeometry(0.25, 10, 8);
      var shotMat = K.lit({ roughness: 0.12, metalness: 0 });
      var inst = new THREE.InstancedMesh(shotGeo, shotMat, MAXP);
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      inst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3);
      inst.count = 0; inst.frustumCulled = false; inst.castShadow = true;
      scene.add(inst);
      var TCOL = [K.color(TEAMS[0].col), K.color(TEAMS[1].col)];
      var shots = [];
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s3 = new V3(), _p3 = new V3(), _d3 = new V3(), UP = new V3(0, 1, 0);
      function flushShots() {
        var n = 0;
        for (var i = 0; i < shots.length; i++) {
          var s = shots[i], sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz) || 1;
          _d3.set(s.vx / sp, s.vy / sp, s.vz / sp); _q.setFromUnitVectors(UP, _d3);
          var g = Math.min(1, 0.3 + s.life / 0.06);
          _m4.compose(_p3.set(s.x, s.y, s.z), _q, _s3.set(0.9 * g, 1.55 * g, 0.9 * g));
          inst.setMatrixAt(n, _m4); inst.setColorAt(n, TCOL[s.team]); n++;
        }
        inst.count = n; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      }

      var fx = K.fx(scene, { groundAt: function () { return 0; }, max: 260 });

      /* ---------------- метки команд: кольцо под ногами и шпажка-флажок ---------------- */
      var ringGeo = new THREE.RingGeometry(1.0, 1.3, 28); ringGeo.rotateX(-Math.PI / 2);
      var ringMat = TEAMS.map(function (t) { return new THREE.MeshBasicMaterial({ color: K.color(t.col), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }); });
      var flagProto = TEAMS.map(function (t) {
        return K.build([P(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6), '#F3DEB0', [0, 0.57, 0]),
          P(K.rbox(0.56, 0.34, 0.05, 0.04, 1), t.col, [0.3, 0.98, 0]),
          P(new THREE.SphereGeometry(0.07, 8, 6), '#FFFFFF', [0, 1.17, 0])], { outline: 0.025 });
      });

      /* ---------------- камера: неподвижный угол, плавный сдвиг/отъезд ---------------- */
      var PITCH = 1.04, CAM_DZ = -1.1, CAM_PADZ = 5.0, camC = new V3(0, 0, CAM_DZ), cam = { dist: 34, trauma: 0 };
      function camUpdate(dt, snap) {
        // вся столешница всегда в кадре (как 2D-карта); камера лишь чуть тянется к игрокам
        var n = 0, sx = 0, sz = 0, i, b;
        for (i = 0; i < G.players.length; i++) { b = G.players[i].data.b; if (!b) continue; n++; sx += b.x; sz += b.z; }
        var tx = n ? clamp(sx / n * 0.12, -1.5, 1.5) : 0, tz = (n ? clamp(sz / n * 0.1, -1, 1) : 0) + CAM_DZ;
        var tf = Math.tan(camera.fov * Math.PI / 360), asp = camera.aspect || 16 / 9;
        // HUD партии вписан в 16:9 по центру окна: на узком экране (4:3) кадр строим по этой полосе, иначе дальний ряд под таймером
        var tv = tf * Math.min(1, asp / (16 / 9));
        var want = Math.max((HX + 1.2) / (tf * asp), (HZ * 0.87 + CAM_PADZ) / tv);
        var k = snap ? 1 : 1 - Math.exp(-2.2 * dt);
        camC.x += (tx - camC.x) * k; camC.z += (tz - camC.z) * k;
        cam.dist += (want - cam.dist) * (snap ? 1 : 1 - Math.exp(-1.6 * dt));
        camera.position.set(camC.x, camC.y + Math.sin(PITCH) * cam.dist, camC.z + Math.cos(PITCH) * cam.dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.6, t = performance.now() / 1000;
          camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * s * 0.5;
          camera.position.z += (Math.sin(t * 59 + 1) + Math.sin(t * 37)) * s * 0.5;
          cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        }
        camera.lookAt(camC);
        if (lights) lights.follow(camC);
      }

      /* ---------------- команды и игроки ---------------- */
      var teams = [{ score: 0, members: [], cx: 0, cz: 0, bump: 0 }, { score: 0, members: [], cx: 0, cz: 0, bump: 0 }];
      var dbg = G.splatDbg = { shots: 0, hits: 0, splats: 0, wall: 0, floor: 0, dodges: 0 };   // счётчики для прогонов (window.__party.G.splatDbg)
      var feed = [], over = false, winner = -1, bonusTeam = -1, sfxT = 0, celebT = 0, lastStatus = '', statusT = 0, warned = false, greeted = false;
      var _v = new V3(), _ax = new V3(), _qq = new THREE.Quaternion(), _c = new V3();

      function spawnPos(p) {
        var d = p.data, tm = teams[d.team], n = tm.members.length, i = tm.members.indexOf(p), sd = d.team ? 1 : -1;
        return { x: sd * (HX - 3.7 - (i % 2) * 1.3), z: (i - (n - 1) / 2) * 2.3 + rnd(-0.3, 0.3) };
      }
      function enemies(p) { return teams[1 - p.data.team].members; }
      // высота капли, пролетевшей dist от стрелка (вылетает в 1 от него, дуга — как в updateShots)
      function shotY(dist) { var t = Math.max(0, dist - 1) / SHOT_SP; return 1.25 + 1.3 * t + 0.5 * SHOT_G * t * t; }
      // есть ли укрытие на линии (pad — толщина капли). Для выстрела низкое укрытие мешает, только если капля
      // уже опустилась до него (пончик вблизи перелетает, вдали — нет). walk — проверка прохода: мешает любое.
      function hidden(x0, z0, x1, z1, pad, walk) {
        pad = pad == null ? 0.3 : pad;
        var len = Math.hypot(x1 - x0, z1 - z0), end = walk ? 1 : Math.max(0, 1 - 1 / (len || 1));
        for (var i = 0; i < solids.length; i++) {
          var s = solids[i];
          var nx = s.min.x - pad, xx = s.max.x + pad, nz = s.min.z - pad, xz = s.max.z + pad;
          var t0 = 0, t1 = 1, dx = x1 - x0, dz = z1 - z0, a, b, tmp;
          if (Math.abs(dx) < 1e-9) { if (x0 < nx || x0 > xx) continue; }
          else { a = (nx - x0) / dx; b = (xx - x0) / dx; if (a > b) { tmp = a; a = b; b = tmp; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) continue; }
          if (Math.abs(dz) < 1e-9) { if (z0 < nz || z0 > xz) continue; }
          else { a = (nz - z0) / dz; b = (xz - z0) / dz; if (a > b) { tmp = a; a = b; b = tmp; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) continue; }
          if (walk || Math.min(shotY(t0 * len), shotY(Math.min(t1, end) * len)) < s.max.y + 0.1) return true;
        }
        return false;
      }
      function blocked(x, z, pad) {
        if (x < -HX + 0.8 || x > HX - 0.8 || z < -HZ + 0.8 || z > HZ - 0.8) return true;
        for (var i = 0; i < solids.length; i++) {
          var s = solids[i];
          if (x > s.min.x - pad && x < s.max.x + pad && z > s.min.z - pad && z < s.max.z + pad) return true;
        }
        return false;
      }

      // автоприцел: ближайший видимый враг в конусе перед желейкой (стоит — смотрит во все стороны)
      function findTarget(p, base, wide) {
        var b = p.data.b, best = null, bs = 1e9, list = enemies(p);
        for (var i = 0; i < list.length; i++) {
          var e = list[i], eb = e.data.b; if (e.data.dead) continue;
          var dx = eb.x - b.x, dz = eb.z - b.z, dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > RANGE) continue;
          var ang = Math.abs(angDiff(Math.atan2(dx, dz), base));
          if (ang > (wide ? Math.PI : 1.3)) continue;
          if (hidden(b.x, b.z, eb.x, eb.z)) continue;
          var sc = ang * 3 + dist * 0.4;   // впереди и ближе — лучше, но можно и сбоку (бег боком + огонь)
          if (sc < bs) { bs = sc; best = e; }
        }
        return best;
      }

      function makeBody(p) {
        var d = p.data, tm = teams[d.team], other = teams[1 - d.team];
        var under = tm.members.length < other.members.length;   // меньшая команда возрождается чуть быстрее
        d.maxHp = 3; d.cdK = 1; d.respT = under ? 2.6 : 3;   // прогоны ботами: меньшая команда и так выигрывает ~половину (у соперника меньше целей), поэтому бонус маленький
        var sp = spawnPos(p);
        d.b = K.body({ x: sp.x, y: 0.95, z: sp.z, r: 0.95, mass: 1, bounce: 0.1 });
        d.b.tag = p;
        d.face = d.team ? -Math.PI / 2 : Math.PI / 2; d.b.facing = d.face; d.moveYaw = d.face;
        d.J = K.jelly(p.look, { r: 1.12, facing: d.face });
        scene.add(d.J.group);
        var fl = flagProto[d.team].clone(); fl.position.set(0.42, -0.35, -0.25); fl.rotation.set(0, 0, -0.45);
        d.J.hatPivot.add(fl);
        d.ring = new THREE.Mesh(ringGeo, ringMat[d.team]); d.ring.position.set(sp.x, 0.05, sp.z); d.ring.renderOrder = -1;
        scene.add(d.ring);
        Object.assign(d, { hp: d.maxHp, ammo: AMMO, cd: 0, sinceShot: 9, rollT: -1, rollCd: 0, rollDir: 0, kb: 0, abuf: 0,
          inv: 0, spawnInv: 0, dead: false, deadT: 0, noHit: 9, regenT: 0, ml: 0, mx: 0, mz: 0, streak: 0, empty: 0,
          think: 0, ax: sp.x, az: sp.z, stillT: 0, fleeT: 0, fleeX: 0, fleeZ: 0, phase: Math.random() * TAU, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 0, errT: 0, aimErr: 0, seeT: 0, dodgeCd: 0, stuckT: 0, mode: 'fight', flip: false, flash: 0 });
        d.J.update(0, { body: d.b });
      }

      /* ---------------- управление ---------------- */
      function control(p, dt) {
        var d = p.data, b = d.b, inp = G.frozen ? ZERO : p.inp;
        var x = +inp.x || 0, y = +inp.y || 0, l = Math.sqrt(x * x + y * y);
        if (l > 1) { x /= l; y /= l; l = 1; }
        if (l < 0.12) { x = y = 0; l = 0; }
        // камера не крутится: вправо по экрану = +X, вниз по экрану (к камере) = +Z
        d.mx = x; d.mz = y; d.ml = l;
        if (l > 0.2) d.moveYaw = Math.atan2(x, y);
        d.rollCd -= dt; d.kb -= dt;
        if (d.rollT >= 0) { d.rollT += dt; if (d.rollT >= ROLL_T) d.rollT = -1; }
        else if (d.kb <= 0) {
          var sp = SPEED * (inp.b ? 0.82 : 1), acc = (b.grounded ? 60 : 26) * dt;
          var dvx = x * sp - b.vx, dvz = y * sp - b.vz, dl = Math.sqrt(dvx * dvx + dvz * dvz);
          if (dl > acc) { dvx *= acc / dl; dvz *= acc / dl; }
          b.vx += dvx; b.vz += dvz;
        }
        if (inp.aPressed) d.abuf = 0.15; else d.abuf -= dt;
        if (d.abuf > 0 && b.grounded && d.rollCd <= 0 && d.rollT < 0) {
          d.abuf = 0;
          if (l > 0.3) {   // кувырок: рывок, на миг неуязвим
            d.rollDir = Math.atan2(x, y);
            b.vx = Math.sin(d.rollDir) * ROLL_SP; b.vz = Math.cos(d.rollDir) * ROLL_SP; b.vy = 6;
            d.rollT = 0; d.rollCd = 0.85; d.inv = Math.max(d.inv, 0.34);
            G.sfx('whoosh', { vol: 0.35, pitch: 1.1 });
            fx.burst('dust', { x: b.x, y: 0, z: b.z }, { power: 0.5, n: 6 });
          } else { b.vy = 10; d.rollCd = 0.35; G.sfx('boing', { vol: 0.3, pitch: 1.15 }); }
        }
      }

      function aimAndFire(p, dt) {
        var d = p.data, b = d.b, inp = G.frozen ? ZERO : p.inp, want = null;
        var firing = (inp.b || inp.bPressed) && !d.dead;
        d.tgt = null;
        if (firing || d.sinceShot < 0.35) {
          var t = findTarget(p, d.ml > 0.2 ? d.moveYaw : d.face, true);
          if (t) {
            var tb = t.data.b, dx = tb.x - b.x, dz = tb.z - b.z, tt = Math.sqrt(dx * dx + dz * dz) / SHOT_SP;
            d.tgt = t;
            var lx = tb.x + tb.vx * tt * 0.85, lz = tb.z + tb.vz * tt * 0.85;
            if (hidden(b.x, b.z, lx, lz, 0.25)) { lx = tb.x; lz = tb.z; }   // упреждение за укрытие — бьём прямо
            want = Math.atan2(lx - b.x, lz - b.z);
          }
        }
        if (want == null && d.ml > 0.2) want = d.moveYaw;
        if (d.rollT >= 0) want = d.rollDir;
        if (want != null) d.face += angDiff(want, d.face) * Math.min(1, dt * 16);
        b.facing = d.face;
        // стрельба
        d.cd -= dt; d.sinceShot += dt; d.empty -= dt;
        if (d.sinceShot > 0.35) d.ammo = Math.min(AMMO, d.ammo + AMMO_REGEN * dt);
        if (!firing || d.rollT >= 0 || d.cd > 0) return;
        if (d.tgt && want != null && Math.abs(angDiff(want, d.face)) > 0.45) return;   // ещё поворачивается к цели — не мажем
        if (d.ammo < 1) { if (inp.bPressed) { d.empty = 0.8; G.sfx('clunk', { vol: 0.25, pitch: 1.6 }); } return; }
        if (shots.length >= MAXP) shots.shift();
        d.cd = FIRE_CD * d.cdK; d.ammo -= 1; d.sinceShot = 0; dbg.shots++;
        var a = d.face + (p.bot || p.offline ? d.aimErr : 0) + (Math.random() - 0.5) * 0.06;
        var sx = Math.sin(a), sz = Math.cos(a);
        shots.push({ x: b.x + sx * 1.0, y: b.y + 0.3, z: b.z + sz * 1.0, vx: sx * SHOT_SP, vy: 1.3, vz: sz * SHOT_SP,
          team: d.team, owner: p, life: 0 });
        d.J.poke(-sx, -sz, 0.14);
        if (sfxT <= 0) { G.sfx('plop', { vol: 0.16, pitch: 1.3 + Math.random() * 0.5 }); sfxT = 0.05; }
      }

      /* ---------------- попадания и «заляп» ---------------- */
      function hitPlayer(v, s) {
        var d = v.data, b = d.b, l = Math.sqrt(s.vx * s.vx + s.vz * s.vz) || 1, nx = s.vx / l, nz = s.vz / l;
        dbg.hits++; d.hp -= 1; d.noHit = 0; d.regenT = 0; d.flash = 0.18;
        b.vx += nx * 7; b.vz += nz * 7; b.vy = Math.max(b.vy, 3.2); d.kb = 0.18;
        d.J.hit(0.45, nx, nz);
        fx.burst('drops', { x: s.x, y: s.y, z: s.z }, { color: TEAMS[s.team].col, n: 7, power: 0.5, dir: { x: nx * 0.4, z: nz * 0.4 } });
        G.sfx('splat', { vol: 0.3, pitch: 1.45 + Math.random() * 0.3 }); G.buzz(v, 50);
        if (d.hp <= 0) splatPlayer(v, s.owner, nx, nz);
      }
      function splatPlayer(v, killer, nx, nz) {
        var d = v.data, b = d.b, kt = killer.data.team, i;
        dbg.splats++; d.dead = true; d.deadT = 0; d.streak = 0; d.rollT = -1;
        b.off = true; b.vx = b.vy = b.vz = 0; b.y = b.r;
        d.J.hit(1, nx, nz);
        teams[kt].score++; teams[kt].bump = 1;
        G.addScore(killer, 1);
        killer.data.streak = (killer.data.streak || 0) + 1;
        paint(b.x + nx * 0.6, b.z + nz * 0.6, 1.9, kt, true);
        for (i = 0; i < 3; i++) paint(b.x + nx * rnd(1, 3) + rnd(-1, 1), b.z + nz * rnd(1, 3) + rnd(-1, 1), rnd(0.4, 0.8), kt, true);
        fx.burst('drops', { x: b.x, y: 1.2, z: b.z }, { color: v.color, n: 14, power: 1 });
        fx.burst('drops', { x: b.x, y: 1.0, z: b.z }, { color: TEAMS[kt].col, n: 10, power: 0.8, dir: { x: nx * 0.5, z: nz * 0.5 } });
        fx.burst('ring', { x: b.x, y: 0, z: b.z }, { color: TEAMS[kt].col, radius: 3 });
        G.sfx('splat', { vol: 0.8, pitch: 0.75 }); G.sfx('wobble', { vol: 0.45 });
        cam.trauma = Math.min(1, cam.trauma + 0.3);
        G.buzz(v, 220); G.buzz(killer, 60);
        var pr = T3.project(_v.set(b.x, 2.4, b.z));
        G.popup('Заляп!', clamp(pr.x, 80, 1520), clamp(pr.y, 190, 820), TEAMS[kt].col);
        if (killer.data.streak >= 3 && killer.data.b) {
          var pk = T3.project(_v.set(killer.data.b.x, 3.2, killer.data.b.z));
          G.popup('Серия ×' + killer.data.streak + '!', pk.x, Math.max(190, pk.y - 30), '#FFB627');
          if (killer.data.streak === 3) G.sfx('coin', { vol: 0.5 });
          fx.burst('confetti', { x: killer.data.b.x, y: 2.6, z: killer.data.b.z }, { n: 14, power: 0.5, colors: [TEAMS[kt].col, '#FFFFFF', '#FFD23F'] });
        }
        // заляпал — радуется (сальто только картинкой, бег не мешает); кувырок не перебиваем
        if (killer.data.J && !killer.data.dead && killer.data.rollT < 0) killer.data.J.celebrate();
        feed.unshift({ k: killer, v: v, t: 0 }); if (feed.length > 4) feed.length = 4;
      }
      function respawn(p) {
        var d = p.data, b = d.b, sp = spawnPos(p);
        b.x = sp.x; b.z = sp.z; b.y = b.r; b.vx = b.vy = b.vz = 0; b.off = false;
        d.dead = false; d.hp = d.maxHp; d.ammo = AMMO; d.inv = 1.7; d.spawnInv = 1.7; d.noHit = 9; d.kb = 0; d.mode = 'fight'; d.spot = null;
        d.face = d.team ? -Math.PI / 2 : Math.PI / 2; b.facing = d.face;
        d.J.group.scale.set(1, 1, 1); d.J.spawn();
        G.sfx('boing', { vol: 0.3, pitch: 0.9 });
        fx.burst('drops', { x: b.x, y: 0.3, z: b.z }, { color: TEAMS[d.team].col, n: 8, power: 0.4 });
      }

      /* ---------------- полёт капель ---------------- */
      function updateShots(dt, live) {
        for (var i = shots.length - 1; i >= 0; i--) {
          var s = shots[i], j;
          s.life += dt; s.vy += SHOT_G * dt;
          s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
          var gone = false;
          if (live) {
            var list = teams[1 - s.team].members;
            for (j = 0; j < list.length; j++) {
              var e = list[j], ed = e.data, eb = ed.b;
              if (ed.dead || ed.inv > 0 || !eb) continue;
              var dx = s.x - eb.x, dz = s.z - eb.z;
              if (dx * dx + dz * dz < 1.69 && s.y > eb.y - 1.05 && s.y < eb.y + 1.4) { hitPlayer(e, s); gone = true; break; }
            }
          }
          if (!gone) for (j = 0; j < solids.length; j++) {
            var so = solids[j];
            if (s.x > so.min.x - 0.15 && s.x < so.max.x + 0.15 && s.z > so.min.z - 0.15 && s.z < so.max.z + 0.15 && s.y < so.max.y + 0.1) {
              fx.burst('drops', { x: s.x, y: s.y, z: s.z }, { color: TEAMS[s.team].col, n: 3, power: 0.25 }); dbg.wall++;
              gone = true; break;
            }
          }
          if (!gone && s.y <= 0.05) {
            dbg.floor++;
            if (s.x > -HX && s.x < HX && s.z > -HZ && s.z < HZ) paint(s.x, s.z, rnd(0.45, 0.75), s.team, live);
            if (Math.random() < 0.3) fx.burst('drops', { x: s.x, y: 0.1, z: s.z }, { color: TEAMS[s.team].col, n: 2, power: 0.15 });
            gone = true;
          }
          if (!gone && (s.x < -HX - 1 || s.x > HX + 1 || s.z < -HZ - 1 || s.z > HZ + 1 || s.life > 2)) gone = true;
          if (gone) shots.splice(i, 1);
        }
        flushShots();
      }

      /* ---------------- желе: обновление и смешные позы ---------------- */
      function updateJelly(p, dt) {
        var d = p.data, b = d.b, J = d.J;
        if (!J) return;
        if (d.dead) {
          d.deadT += dt;
          J.update(dt, { x: b.x, y: 0, z: b.z, vx: 0, vy: 0, vz: 0, grounded: true, facing: d.face, ground: 0 });
          J.ouch = Math.max(J.ouch, 0.2); J.ouchKind = 2;   // глаза-крестики, пока лужа
          var k = d.deadT, sy, sxz, end = d.respT;
          if (k < 0.35) { var e = 1 - Math.pow(1 - k / 0.35, 3); sy = 1 - 0.86 * e; sxz = 1 + 0.95 * e + Math.sin(k * 30) * 0.08 * (1 - e); }
          else if (k < end - 0.45) { sy = 0.14 + Math.sin(k * 7) * 0.02; sxz = 1.95 + Math.sin(k * 5) * 0.05; }
          else { var f = clamp((end - k) / 0.45, 0, 1); sy = 0.14 * f; sxz = 1.95 * f; }
          J.group.scale.set(Math.max(0.001, sxz), Math.max(0.001, sy), Math.max(0.001, sxz));
          J.group.visible = true;
          d.ring.visible = false;
          if (!G.frozen && k >= end) respawn(p);
          return;
        }
        J.update(dt, { body: b, ground: 0 });
        // кувырок через голову вокруг центра желейки
        var R = J.root;
        if (d.rollT >= 0) {
          var ang = (d.rollT / ROLL_T) * TAU;
          _ax.set(Math.cos(d.rollDir), 0, -Math.sin(d.rollDir));
          _qq.setFromAxisAngle(_ax, ang); R.quaternion.copy(_qq);
          _c.set(0, J.height * 0.5, 0); _v.copy(_c).applyQuaternion(_qq);
          R.position.set(_c.x - _v.x, R.position.y + _c.y - _v.y, _c.z - _v.z);
          d.flip = true;
        } else if (d.flip) { R.quaternion.identity(); R.position.x = R.position.z = 0; d.flip = false; }
        // мигает после возрождения
        if (d.spawnInv > 0) { d.spawnInv -= dt; J.group.visible = d.spawnInv > 1.25 || d.spawnInv <= 0 || Math.floor(d.spawnInv * 12) % 2 === 0; }
        else J.group.visible = true;
        d.ring.visible = true;
        d.ring.position.set(b.x, 0.05, b.z);
        var rs = d.spawnInv > 0 ? 1 + Math.sin(d.spawnInv * 18) * 0.12 : 1;
        d.ring.scale.set(rs, 1, rs);
        // здоровье понемногу возвращается, если долго не попадали
        d.noHit += dt;
        if (d.hp < d.maxHp && d.noHit > 5 && !G.frozen) {
          d.regenT += dt;
          if (d.regenT > 1.8) { d.regenT = 0; d.hp++; fx.burst('hearts', { x: b.x, y: 2.4, z: b.z }, { n: 1, color: TEAMS[d.team].col }); }
        }
        d.inv -= dt; d.flash -= dt;
      }

      /* ---------------- боты ---------------- */
      function coverSpot(p, threat) {
        var b = p.data.b, tb = threat.data.b, best = null, bs = 1e9;
        for (var i = 0; i < covers.length; i++) {
          var c = covers[i];
          if (c.h < 1.3) continue;   // за пончиком не спрячешься
          var dx = c.x - tb.x, dz = c.z - tb.z, l = Math.sqrt(dx * dx + dz * dz) || 1;
          var r = Math.max(c.hx, c.hz) + 1.5, sx = c.x + dx / l * r, sz = c.z + dz / l * r;
          if (blocked(sx, sz, 0.7)) continue;
          if (Math.hypot(sx - tb.x, sz - tb.z) < 5) continue;
          var sc = Math.hypot(sx - b.x, sz - b.z);
          if (sc < bs) { bs = sc; best = { x: sx, z: sz }; }
        }
        return best;
      }
      // навигация ботов: клетки 1×1, проходимые — без укрытий рядом
      var NW = Math.ceil(AW), ND = Math.ceil(AD), nav = null, prev = null, queue = null;
      function buildNav() {
        nav = new Uint8Array(NW * ND); prev = new Int32Array(NW * ND); queue = new Int32Array(NW * ND);
        for (var z = 0; z < ND; z++) for (var x = 0; x < NW; x++) nav[z * NW + x] = blocked(x + 0.5 - HX, z + 0.5 - HZ, 0.95) ? 0 : 1;
      }
      function findFlank(b, tb) {
        if (!nav) buildNav();
        var sx = clamp(Math.floor(b.x + HX), 0, NW - 1), sz = clamp(Math.floor(b.z + HZ), 0, ND - 1), st = sz * NW + sx;
        prev.fill(-2); prev[st] = -1;
        var qh = 0, qt = 0, goal = -1, DX = [1, -1, 0, 0], DZ = [0, 0, 1, -1];
        queue[qt++] = st;
        while (qh < qt) {
          var c = queue[qh++], cx = c % NW, cz = (c / NW) | 0, wx = cx + 0.5 - HX, wz = cz + 0.5 - HZ;
          var dd = Math.hypot(wx - tb.x, wz - tb.z);
          if (c !== st && dd > 3.5 && dd < RANGE - 2 && !hidden(wx, wz, tb.x, tb.z, 0.35)) { goal = c; break; }
          for (var k = 0; k < 4; k++) {
            var nx = cx + DX[k], nz = cz + DZ[k];
            if (nx < 0 || nz < 0 || nx >= NW || nz >= ND) continue;
            var nc = nz * NW + nx;
            if (prev[nc] !== -2 || !nav[nc]) continue;
            prev[nc] = c; queue[qt++] = nc;
          }
        }
        if (goal < 0) return null;
        var path = [];
        for (var q = goal; q >= 0 && path.length < 200; q = prev[q]) path.push(q);
        path.reverse();   // от бота к цели; берём самую дальнюю клетку, до которой можно идти по прямой
        var pick = path[Math.min(1, path.length - 1)];
        for (var i = 1; i < path.length && i < 14; i++) {
          var px = path[i] % NW + 0.5 - HX, pz = ((path[i] / NW) | 0) + 0.5 - HZ;
          if (hidden(b.x, b.z, px, pz, 0.85, true)) break;
          pick = path[i];
        }
        return { x: pick % NW + 0.5 - HX, z: ((pick / NW) | 0) + 0.5 - HZ };
      }
      function near0(p) {   // где ближайший живой соперник
        var b = p.data.b, list = enemies(p), best = null, bd = 1e9;
        for (var i = 0; i < list.length; i++) {
          var e = list[i]; if (e.data.dead) continue;
          var dd = Math.hypot(e.data.b.x - b.x, e.data.b.z - b.z);
          if (dd < bd) { bd = dd; best = e.data.b; }
        }
        return best;
      }
      function botBrain(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        if (!b) return;
        inp.a = false;
        if (d.dead) { inp.x = inp.y = 0; inp.b = false; return; }
        d.think -= dt; d.strafeT -= dt; d.errT -= dt; d.dodgeCd -= dt;
        if (d.errT <= 0) { d.errT = 0.3; d.aimErr = (Math.random() - 0.5) * 2 * (0.03 + 0.16 * (1 - LV)); }
        if (d.strafeT <= 0) { d.strafeT = 0.7 + Math.random() * 1.4; if (Math.random() < 0.6) d.strafe = -d.strafe; }
        var list = enemies(p), i, e;
        if (d.think <= 0) {
          d.think = 0.2 + (1 - LV) * 0.3 + Math.random() * 0.15;
          var best = null, bs = 1e9, near = null, nd = 1e9;
          for (i = 0; i < list.length; i++) {
            e = list[i]; if (e.data.dead) continue;
            var eb = e.data.b, dist = Math.hypot(eb.x - b.x, eb.z - b.z), see = !hidden(b.x, b.z, eb.x, eb.z);
            var sc = dist + (see ? 0 : 9) + e.data.hp * 1.5;
            if (sc < bs) { bs = sc; best = e; }
            if (dist < nd) { nd = dist; near = e; }
          }
          d.btgt = best;
          if (near && d.hp <= 1 && d.maxHp > 1 && nd < 13 && (d.mode === 'hide' || Math.random() < 0.2 + LV * 0.5)) {
            if (d.mode !== 'hide' || !d.spot) d.spot = coverSpot(p, near);
            d.mode = d.spot ? 'hide' : 'fight';
          } else if (d.mode === 'hide' && d.hp < d.maxHp && near && nd < 15) { /* сидим за укрытием, пока не подлечимся */ }
          else { d.mode = best ? 'fight' : 'push'; d.spot = null; }
        }
        var t = d.btgt && !d.btgt.data.dead ? d.btgt : null, gx = 0, gz = 0, tdist = 99, see2 = false;
        if (t) { tdist = Math.hypot(t.data.b.x - b.x, t.data.b.z - b.z); see2 = !hidden(b.x, b.z, t.data.b.x, t.data.b.z); }
        // долго не видит цель — найти путь (BFS по клеткам) к месту, откуда её видно
        if (t && !see2 && d.mode !== 'hide') {
          d.blindT = (d.blindT || 0) + dt;
          if (d.blindT > 0.5 && (!d.flank || d.flankT <= 0)) { d.flankT = 0.6; d.flank = findFlank(b, t.data.b); }
        } else { d.blindT = 0; d.flank = null; }
        if (d.flankT > 0) d.flankT -= dt;
        if (d.flank && t && !see2 && d.mode !== 'hide') {
          gx = d.flank.x - b.x; gz = d.flank.z - b.z;
          if (gx * gx + gz * gz < 1) d.flank = null;
        } else if (d.mode === 'hide' && d.spot) {
          gx = d.spot.x - b.x; gz = d.spot.z - b.z;
          if (gx * gx + gz * gz < 2.5 && near0(p)) {   // за укрытием не замирает: переминается поперёк, выглядывает
            var hx = d.spot.x - near0(p).x, hz = d.spot.z - near0(p).z, hl = Math.hypot(hx, hz) || 1;
            var side = Math.sin(G.time * 3.4 + d.phase) > 0 ? 1.3 : -1.3;
            gx = d.spot.x - hz / hl * side - b.x; gz = d.spot.z + hx / hl * side - b.z;
          }
        } else if (t) {
          var ux = (t.data.b.x - b.x) / (tdist || 1), uz = (t.data.b.z - b.z) / (tdist || 1);
          var want = 8.5 + (1 - LV) * 2, rad = clamp((tdist - want) / 3, -1, 1);
          if (!see2) rad = 1;
          var stf = see2 ? 0.55 : 0.85;
          gx = ux * rad - uz * d.strafe * stf; gz = uz * rad + ux * d.strafe * stf;
          var tm = teams[d.team], cd2 = Math.hypot(tm.cx - b.x, tm.cz - b.z);
          if (cd2 > 9 && tm.members.length > 1) { gx += (tm.cx - b.x) / cd2 * 0.6; gz += (tm.cz - b.z) / cd2 * 0.6; }
        } else {
          gx = (d.team ? -6 : 6) - b.x; gz = -b.z * 0.4;
        }
        // сторож: топчется на месте дольше 1.5 с (стенка, угол, взаимная толкучка) — отбегает в свободную сторону
        d.stillT += dt;
        if (Math.hypot(b.x - d.ax, b.z - d.az) > 1.3) { d.ax = b.x; d.az = b.z; d.stillT = 0; }
        else if (d.stillT > 1.5) {
          d.stillT = 0; d.fleeT = 0.6;
          for (var tries = 0; tries < 12; tries++) {
            var fa = Math.random() * TAU; d.fleeX = Math.sin(fa); d.fleeZ = Math.cos(fa);
            if (!blocked(b.x + d.fleeX * 2.5, b.z + d.fleeZ * 2.5, 0.9)) break;
          }
        }
        if (d.fleeT > 0) { d.fleeT -= dt; gx = d.fleeX; gz = d.fleeZ; }
        var l = Math.hypot(gx, gz);
        if (l > 0.01) {
          gx /= l; gz /= l;
          if (blocked(b.x + gx * 1.7, b.z + gz * 1.7, 1.0)) {   // объезд укрытий
            var base = Math.atan2(gx, gz), ok = false;
            for (var k = 1; k <= 4 && !ok; k++) for (var sg = -1; sg <= 1; sg += 2) {
              var a = base + sg * d.strafe * k * 0.55;
              if (!blocked(b.x + Math.sin(a) * 1.7, b.z + Math.cos(a) * 1.7, 1.0)) { gx = Math.sin(a); gz = Math.cos(a); ok = true; break; }
            }
          }
          if (Math.hypot(b.vx, b.vz) < 1.2) d.stuckT += dt; else d.stuckT = 0;
          if (d.stuckT > 0.6) { d.stuckT = 0; d.strafe = -d.strafe; inp.a = true; }
        }
        var mag = l > 0.01 ? 0.78 + 0.22 * LV : 0;
        inp.x = gx * mag; inp.y = gz * mag;
        // стрельба очередями с задержкой реакции
        if (t && see2 && tdist < RANGE - 0.5) d.seeT = Math.min(2, d.seeT + dt); else d.seeT = Math.max(0, d.seeT - dt * 1.5);
        if (d.ammo < 1) d.reload = true;
        if (d.ammo > AMMO * (0.45 + 0.45 * LV)) d.reload = false;
        var react = 0.55 - 0.38 * LV;
        inp.b = see2 && tdist < RANGE - 0.5 && d.seeT > react && !d.reload && (d.mode !== 'hide' || tdist < 8);
        // увернуться от летящей капли кувырком
        if (d.dodgeCd <= 0 && b.grounded) {
          d.dodgeCd = 0.25;
          for (i = 0; i < shots.length; i++) {
            var s = shots[i]; if (s.team === d.team) continue;
            var rx = b.x - s.x, rz = b.z - s.z;
            if (rx * rx + rz * rz > 36) continue;
            var sv = Math.hypot(s.vx, s.vz) || 1, along = (rx * s.vx + rz * s.vz) / sv;
            if (along < 0) continue;
            var miss = Math.abs((rx * s.vz - rz * s.vx) / sv);
            if (miss < 1.3 && Math.random() < 0.08 + 0.4 * LV) {
              var px = -s.vz / sv, pz = s.vx / sv; if (Math.random() < 0.5) { px = -px; pz = -pz; }
              if (blocked(b.x + px * 3, b.z + pz * 3, 0.8)) { px = -px; pz = -pz; }
              inp.x = px; inp.y = pz; inp.a = true; d.dodgeCd = 1.1; dbg.dodges++;
              break;
            }
          }
        }
      }

      /* ---------------- общий шаг ---------------- */
      var bodies = [];
      function stepAll(dt, live) {
        var i, p, t;
        sfxT -= dt;
        for (t = 0; t < 2; t++) {
          var m = teams[t].members, n = 0, sx = 0, sz = 0;
          for (i = 0; i < m.length; i++) if (m[i].data.b && !m[i].data.dead) { sx += m[i].data.b.x; sz += m[i].data.b.z; n++; }
          teams[t].cx = n ? sx / n : 0; teams[t].cz = n ? sz / n : 0;
          teams[t].bump = Math.max(0, teams[t].bump - dt * 3);
        }
        if (live) {
          for (i = 0; i < G.players.length; i++) { p = G.players[i]; if (p.data.b && !p.data.dead) control(p, dt); }
          K.step(bodies, dt, { gravity: -32, solids: solids, bounds: bounds,
            onLand: function (b, sp) { if (sp > 7) fx.burst('dust', { x: b.x, y: 0, z: b.z }, { power: Math.min(1, sp / 16), n: 5 }); } });
          for (i = 0; i < G.players.length; i++) { p = G.players[i]; if (p.data.b && !p.data.dead) aimAndFire(p, dt); }
        }
        updateShots(dt, live);
        for (i = 0; i < G.players.length; i++) updateJelly(G.players[i], dt);
        for (i = 0; i < feed.length; i++) feed[i].t += dt;
        while (feed.length && feed[feed.length - 1].t > 5) feed.pop();
        fx.update(dt);
        pUpT -= dt;
        if (pDirty && pUpT <= 0) { ptex.needsUpdate = true; pDirty = false; pUpT = 0.1; }
      }

      function setStatus(s, dur) { if (s !== lastStatus) { G.status(s); lastStatus = s; } statusT = dur || 0; }

      function drawDrop(ctx, x, y, s, fill) {
        ctx.beginPath(); ctx.moveTo(x, y - 9 * s); ctx.bezierCurveTo(x + 7 * s, y - s, x + 7 * s, y + 6 * s, x, y + 6 * s);
        ctx.bezierCurveTo(x - 7 * s, y + 6 * s, x - 7 * s, y - s, x, y - 9 * s);
        ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = G.INK; ctx.stroke();
      }

      return {
        start: function () {
          G.players.forEach(function (p, i) { p.data.team = i % 2; teams[p.data.team].members.push(p); });
          G.players.forEach(makeBody);
          bodies = G.players.map(function (p) { return p.data.b; });
          camUpdate(0, true);
        },

        update: function (dt) {
          stepAll(dt, true);
          camUpdate(dt, false);
          if (!greeted) {
            greeted = true;
            for (var i = 0; i < G.players.length; i++) if (G.players[i].data.J) G.players[i].data.J.lookAt(null);
            var a = teams[0].members.length, b = teams[1].members.length;
            // коротко: длинная строка статуса залезает под счёт команд по бокам от таймера
            setStatus(a === b ? 'Клубничные против мятных!' : !a || !b ? 'Тренировка: крась пол вареньем!'
              : TEAMS[a < b ? 0 : 1].name + ': вас меньше — быстрее возрождаетесь!', 3.5);
          }
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
          if (!warned && G.left <= 10) { warned = true; setStatus('10 секунд! Больше пола в варенье = +' + FLOOR_BONUS + ' очка', 4); }
        },

        idle: function (dt) {
          stepAll(dt, false);
          camUpdate(dt, false);
          celebT -= dt;
          for (var i = 0; i < G.players.length; i++) {
            var d = G.players[i].data; if (!d.J) continue;
            if (!over) d.J.lookAt(camera.position);
            else if (!d.dead && (winner < 0 || d.team === winner) && celebT <= 0 && Math.random() < 0.6) d.J.celebrate();
          }
          if (over && celebT <= 0) {
            celebT = 1.4;
            if (winner >= 0) fx.burst('confetti', { x: teams[winner].cx || (winner ? 12 : -12), y: 4, z: teams[winner].cz }, { n: 30, colors: [TEAMS[winner].col, '#FFFFFF', '#FFD23F'] });
          }
        },

        bot: botBrain,

        timeUp: function () {
          // бонус за пол: у кого заметно больше варенья — +3
          var a = cover[1], b = cover[2], tot = GW * GD;
          if (Math.abs(a - b) >= tot * 0.015) { bonusTeam = a > b ? 0 : 1; teams[bonusTeam].score += FLOOR_BONUS; G.sfx('coin', { vol: 0.7 }); }
          var sa = teams[0].score, sb = teams[1].score;
          winner = sa === sb ? -1 : (sa > sb ? 0 : 1);
          over = true; celebT = 0.2;
          setStatus('');
          var A = teams[0].members.slice(), B = teams[1].members.slice();
          // командная победа: вся команда-победитель делит 1-е место, проигравшие — следующее
          if (winner < 0) G.finish([A.concat(B)]);
          else G.finish([winner === 0 ? A : B, winner === 0 ? B : A].filter(function (g) { return g.length; }));
        },

        draw: function (ctx) {
          var D = G.draw, i, p, d, t;
          // имена, капли здоровья и запас варенья над головами; соседние подписи разводим, чтобы не слипались
          var tags = [];
          ctx.font = '21px Pangolin, cursive';
          for (i = 0; i < G.players.length; i++) {
            p = G.players[i]; d = p.data; if (!d.J || !d.b) continue;
            if (d.dead) _v.set(d.b.x, 0.8, d.b.z); else d.J.top(_v);
            var pr = T3.project(_v); if (!pr.visible) continue;
            tags.push({ p: p, x: pr.x, y: pr.y + 12, w: Math.max(56, ctx.measureText(p.name).width + 10), h: 54 });
          }
          K.declutter(tags, { gap: 1 });
          for (var ti = 0; ti < tags.length; ti++) {
            p = tags[ti].p; d = p.data;
            var tm = TEAMS[d.team];
            var x = tags[ti].x + tags[ti].dx, y = tags[ti].y + tags[ti].dy - 12;
            D.text(ctx, p.name, x, y - 30, { size: 21, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: tm.dark });
            if (d.dead) {
              var left = Math.max(0, d.respT - d.deadT);
              ctx.beginPath(); ctx.arc(x, y - 4, 15, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill();
              ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.arc(x, y - 4, 15, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - left / d.respT)); ctx.closePath();
              ctx.fillStyle = tm.col; ctx.fill();
              ctx.beginPath(); ctx.arc(x, y - 4, 15, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
              continue;
            }
            var n = d.maxHp, w = 17;
            for (var k = 0; k < n; k++) drawDrop(ctx, x - (n - 1) * w / 2 + k * w, y - 8, 1, k < d.hp ? (d.flash > 0 ? '#FFFFFF' : tm.col) : 'rgba(255,255,255,0.55)');
            var aw = 44, ak = clamp(d.ammo / AMMO, 0, 1);
            ctx.fillStyle = 'rgba(43,26,61,0.55)'; D.rr(ctx, x - aw / 2 - 2, y + 4, aw + 4, 8, 4); ctx.fill();
            if (ak > 0.02) { ctx.fillStyle = ak < 0.25 ? '#FF6F91' : '#FFE14D'; D.rr(ctx, x - aw / 2, y + 6, aw * ak, 4, 2); ctx.fill(); }
            if (d.empty > 0) D.text(ctx, 'пусто!', x, y + 26, { size: 18, font: 'hand', color: '#FFFFFF', outline: 4 });
          }
          // счёт команд: слева и справа от таймера партии (таймер — 540…1115 по x)
          if (!over) {
            for (t = 0; t < 2; t++) {
              var T = TEAMS[t], px = t ? 1140 : 240, bump = teams[t].bump;
              D.panel(ctx, px, 12, 220, 86, { r: 18, fill: T.col, lw: 4 });
              D.text(ctx, T.name, px + 110, 31, { size: 20, font: 'hand', color: '#FFFFFF', outline: 4, outlineColor: T.dark });
              ctx.save(); ctx.translate(px + 66, 67); ctx.scale(1 + bump * 0.35, 1 + bump * 0.35);
              D.text(ctx, String(teams[t].score), 0, 0, { size: 38, color: '#FFFFFF', outline: 8 });
              ctx.restore();
              D.text(ctx, 'пол ' + Math.round(cover[t + 1] / (GW * GD) * 100) + '%', px + 160, 69, { size: 19, font: 'hand', color: '#FFFFFF', outline: 4, outlineColor: T.dark });
            }
          }
          // лента заляпов справа
          for (i = 0; i < feed.length; i++) {
            var f = feed[i], al = clamp((5 - f.t) / 0.6, 0, 1) * clamp(f.t / 0.15, 0, 1);
            if (al <= 0) continue;
            ctx.globalAlpha = al;
            var yy = 132 + i * 38, kn = f.k.name, vn = f.v.name;
            ctx.font = '22px Pangolin, cursive';
            var wv = ctx.measureText(vn).width, wk = ctx.measureText(kn).width, xr = 1572;
            ctx.fillStyle = 'rgba(255,248,231,0.9)'; D.rr(ctx, xr - wv - wk - 66, yy - 16, wv + wk + 78, 32, 14); ctx.fill();
            ctx.lineWidth = 2; ctx.strokeStyle = G.INK; ctx.stroke();
            D.text(ctx, vn, xr, yy, { size: 22, font: 'hand', align: 'right', color: TEAMS[f.v.data.team].dark });
            drawDrop(ctx, xr - wv - 24, yy + 1, 1, TEAMS[f.k.data.team].col);
            D.text(ctx, kn, xr - wv - 40, yy, { size: 22, font: 'hand', align: 'right', color: TEAMS[f.k.data.team].dark });
            ctx.globalAlpha = 1;
          }
          // итог матча сверху (над карточкой итогов партии)
          if (over) {
            var title = winner < 0 ? 'Ничья!' : 'Победа ' + TEAMS[winner].who + '!';
            D.panel(ctx, 470, 8, 660, 92, { r: 20, fill: winner < 0 ? G.BUTTER : TEAMS[winner].col, lw: 4 });
            D.text(ctx, title, 800, 38, { size: 30, color: '#FFFFFF', outline: 7 });
            D.text(ctx, TEAMS[0].name + '  ' + teams[0].score + ' : ' + teams[1].score + '  ' + TEAMS[1].name + (bonusTeam >= 0 ? '   (+' + FLOOR_BONUS + ' ' + TEAMS[bonusTeam].who + ' за пол)' : ''),
              800, 76, { size: 22, font: 'hand', color: '#FFFFFF', outline: 5 });
          }
        },

        destroy: function () {
          try { fx.dispose(); } catch (e) { /* уже освобождено */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });   // карта теней лампы (KIT3D.dispose её не трогает)
          K.dispose(scene);
          [ringGeo, shotGeo, shotMat, pmat, ptex].concat(ringMat).forEach(function (x) { try { x.dispose(); } catch (e) { /* */ } });
          flagProto.forEach(function (m) { K.dispose(m); });
          Object.keys(protos).forEach(function (k) { K.dispose(protos[k]); });
          for (var i = 0; i < G.players.length; i++) { var d = G.players[i].data; if (d) { d.J = null; d.b = null; d.ring = null; } }
          shots.length = 0;
        },
      };
    },
  });
})();
