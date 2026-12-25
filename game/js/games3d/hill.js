/* ЖЕЛЕЙКИ — 3D-мини-игра «Царь блинной горы» (id 'hill').
   Стопка блинов из четырёх ярусов, на вершине — тающее масло (трон). Пока ты на вершине один, капают очки; двое и больше — спор.
   «А» — прыжок, «Б» — толчок (рывок всем телом, скидывает вниз по ярусам). Засидевшегося царя масло уносит само.
   Повар мешает: льёт сироп (сначала тень, потом сироп стекает по ярусам) и шлёпает сверху новый блин.
   Зефирки на тарелке подбрасывают обратно на гору.
   Карты (G.map): 'classic' Блины; 'swing' Качели (стопка кренится); 'syrup' Сироп (всё скользко, сухо только на бананах). */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var TIME = 70, TH = 1.1, JR = 0.82, FR = 0.45, SPEED = 7.2, JUMP = 11.6, GRAV = 32;
  var MAPS = { classic: { name: 'Блины' }, swing: { name: 'Качели', tilt: true }, syrup: { name: 'Сироп', wet: true } };
  var TOPR = [2.5, 2.15, 2.85], DASH_V = 14, DASH_T = 0.22;
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function angDiff(a, b) { var d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; }

  ZH.registerGame({
    id: 'hill', dim: '3d',
    name: 'Царь блинной горы',
    goal: 'Залезь на макушку и стой там один — капают очки. Соперников скидывай толчком!',
    controls: 'Джойстик — бег · А — прыжок на ярус выше · Б — толчок · с тарелки наверх подбросят зефирки',
    pad: { layout: 'move', a: 'Прыжок', b: 'Толчок', about: 'Запрыгни на верхний блин и останься там один. Б — толчок: соперник кубарем летит вниз.' },
    time: TIME, elimination: false, showScores: true,
    maps: [{ id: 'classic', name: MAPS.classic.name }, { id: 'swing', name: MAPS.swing.name }, { id: 'syrup', name: MAPS.syrup.name }],

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.65 : G.level;
      var MAP = MAPS[G.map] || MAPS.classic;
      var Z = 1 + ((G.roomy || 1) - 1) * 0.45;
      var R = [7.6 * Z, 5.8 * Z, 4.05 * Z, TOPR[0]];
      var T = [TH, TH * 2, TH * 3, TH * 4];
      var RT = R[0] + 2.8;            // край тарелки: дальше не убежать
      var N = G.players.length;
      var own = [];
      function keep(x) { own.push(x); return x; }

      var S = K.scene({ size: RT + 3, mapSize: 1024, fog: false, fov: 36 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);
      var room = K.kitchenRoom({ w: RT * 2 + 20, d: RT * 2 + 14, h: 16 });
      room.position.y = -1.3; scene.add(room);

      function canvasTex(size, paint) {
        var c = document.createElement('canvas'); c.width = c.height = size;
        paint(c.getContext('2d'), size);
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        return t;
      }
      function disc(r, seg) { var g = new THREE.CircleGeometry(r, seg || 48); g.rotateX(-PI / 2); return g; }

      /* ---------------- тарелка ---------------- */
      (function () {
        var pts = [[0, -1.2], [RT * 0.72, -1.2], [RT * 0.8, -0.7], [RT + 0.2, -0.22], [RT + 0.95, 0.12], [RT + 0.98, 0.3], [RT + 0.7, 0.3], [RT + 0.1, -0.02], [0, -0.04]];
        var g = new THREE.LatheGeometry(pts.map(function (v) { return new THREE.Vector2(v[0], v[1]); }), 56);
        scene.add(K.build([P(g, function (j, x, y, z) {
          var d = Math.sqrt(x * x + z * z);
          return d > RT + 0.55 ? '#FF6F91' : (d > RT + 0.05 ? '#FFFFFF' : '#EAF6FF');
        })], { shiny: true, outline: 0.06, cast: false }));
        var t = canvasTex(1024, function (x, s) {
          var c = s / 2, i;
          x.fillStyle = '#E4F3FF'; x.fillRect(0, 0, s, s);
          x.strokeStyle = '#8FCBEF'; x.lineWidth = 16; x.beginPath(); x.arc(c, c, c * 0.9, 0, TAU); x.stroke();
          x.lineWidth = 6; x.beginPath(); x.arc(c, c, c * 0.83, 0, TAU); x.stroke();
          for (i = 0; i < 28; i++) {
            var a = i / 28 * TAU, px = c + Math.cos(a) * c * 0.865, py = c + Math.sin(a) * c * 0.865;
            x.fillStyle = i % 2 ? '#FF9DB0' : '#FFD23F'; x.beginPath(); x.arc(px, py, 11, 0, TAU); x.fill();
          }
        });
        var m = new THREE.Mesh(disc(RT, 56), K.lit({ map: t, roughness: 0.6, metalness: 0 }));
        m.position.y = 0.012; m.receiveShadow = true; scene.add(m);
        // ягоды по краю, за чертой бега
        var parts = [];
        for (var i = 0; i < 14; i++) {
          var a = i / 14 * TAU + 0.21, rr = RT + 0.35, blue = i % 3 === 0;
          var bx = Math.cos(a) * rr, bz = Math.sin(a) * rr;
          if (blue) parts.push(P(new THREE.SphereGeometry(0.36, 12, 9), '#5A62C9', [bx, 0.45, bz]));
          else {
            parts.push(P(new THREE.SphereGeometry(0.42, 12, 9), '#F2384F', [bx, 0.5, bz], null, [1, 1.1, 1]));
            parts.push(P(new THREE.ConeGeometry(0.28, 0.18, 7), '#3BB273', [bx, 1.02, bz], [PI, 0, 0]));
          }
        }
        scene.add(K.build(parts, { shiny: true, outline: 0.045 }));
      })();

      /* ---------------- блины ---------------- */
      var mountain = new THREE.Group(); scene.add(mountain);   // нижний блин
      var stack = new THREE.Group(); scene.add(stack);         // три верхних: на «Качелях» кренятся
      var faceTex = canvasTex(512, function (x, s) {
        var c = s / 2, i, g = x.createRadialGradient(c, c, 10, c, c, c);
        g.addColorStop(0, '#A8581A'); g.addColorStop(0.55, '#BA6C22'); g.addColorStop(0.83, '#CE8630'); g.addColorStop(0.92, '#E9B65C'); g.addColorStop(1, '#EFC472');
        x.fillStyle = g; x.fillRect(0, 0, s, s);
        for (i = 0; i < 230; i++) {
          var a = Math.random() * TAU, d = Math.sqrt(Math.random()) * c * 0.84, r = rnd(3, 13);
          x.fillStyle = Math.random() < 0.55 ? 'rgba(143,76,24,0.20)' : 'rgba(255,214,130,0.26)';
          x.beginPath(); x.ellipse(c + Math.cos(a) * d, c + Math.sin(a) * d, r, r * rnd(0.6, 1), a, 0, TAU); x.fill();
        }
      });
      var faceM = keep(K.lit({ map: faceTex, roughness: 0.75, metalness: 0 }));
      function pancake(r) {
        var h = TH, pts = [[0.01, 0], [r - 0.34, 0], [r - 0.08, 0.14], [r + 0.04, h * 0.45], [r + 0.02, h * 0.72], [r - 0.12, h * 0.93], [r - 0.34, h], [0.01, h - 0.01]];
        var g = new THREE.LatheGeometry(pts.map(function (v) { return new THREE.Vector2(v[0], v[1]); }), 56);
        var a = g.attributes.position;
        for (var i = 0; i < a.count; i++) {   // чуть неровный край
          var x = a.getX(i), z = a.getZ(i), d = Math.sqrt(x * x + z * z);
          if (d < r * 0.6) continue;
          var an = Math.atan2(z, x), k = 1 + (Math.sin(an * 9 + r) * 0.05 + Math.sin(an * 5 + r * 3) * 0.04) / d;
          a.setX(i, x * k); a.setZ(i, z * k);
        }
        g.computeVertexNormals();
        var m = K.build([P(g, function (j, x, y) { return y > h * 0.86 ? '#B86A1E' : (y > h * 0.66 ? '#D18830' : (y < 0.2 ? '#C27724' : '#F2C266')); })], { outline: 0.065 });
        var face = new THREE.Mesh(disc(r - 0.3, 56), faceM);
        face.position.y = h + 0.012; face.receiveShadow = true; m.add(face);
        return m;
      }
      var tierMesh = [];
      for (var ti = 0; ti < 4; ti++) {
        var pm = pancake(R[ti]); pm.position.y = ti * TH;
        (ti ? stack : mountain).add(pm); tierMesh.push(pm);
      }
      var falling = pancake(TOPR[0]); falling.position.y = -999; scene.add(falling);

      /* макушка: три начинки, видна одна */
      var toppings = [
        K.build([P(K.rbox(1.7, 0.34, 1.5, 0.14, 3), '#FFE45C', [0, 0.12, 0], [0, 0.5, 0.03]), P(K.rbox(0.7, 0.12, 0.6, 0.06, 2), '#FFF3A8', [-0.18, 0.31, -0.1], [0, 0.5, 0.03])], { shiny: true, outline: 0.045 }),
        K.build([P(new THREE.SphereGeometry(1, 18, 10), '#D7264B', [0, 0.02, 0], null, [1.2, 0.22, 1.1]), P(new THREE.SphereGeometry(0.34, 12, 9), '#F2384F', [0.25, 0.34, -0.15], null, [1, 1.1, 1]),
          P(new THREE.ConeGeometry(0.22, 0.14, 7), '#3BB273', [0.25, 0.75, -0.15], [PI, 0, 0])], { shiny: true, outline: 0.045 }),
        K.build([P(new THREE.SphereGeometry(1, 16, 10), '#FFFDF4', [0, 0.05, 0], null, [1.15, 0.24, 1.15]), P(new THREE.TorusGeometry(0.55, 0.22, 8, 22), '#FFF6E2', [0, 0.25, 0], [PI / 2, 0, 0]),
          P(new THREE.SphereGeometry(0.24, 10, 8), '#D7264B', [0, 0.56, 0])], { shiny: true, outline: 0.045 }),
      ];
      var topGroup = new THREE.Group(); stack.add(topGroup);
      toppings.forEach(function (m, i) { m.position.y = i ? -999 : 0; topGroup.add(m); });
      var puddleM = keep(new THREE.MeshBasicMaterial({ color: K.color('#FFDC4A'), transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
      var puddle = new THREE.Mesh(disc(1, 32), puddleM); puddle.position.y = 0.035; topGroup.add(puddle);

      /* ---------------- бананы (сухие островки) ---------------- */
      var bananas = [];
      if (MAP.wet) {
        var bt = canvasTex(128, function (x) {
          x.fillStyle = '#FFF0A6'; x.beginPath(); x.arc(64, 64, 62, 0, TAU); x.fill();
          x.strokeStyle = '#FFD23F'; x.lineWidth = 12; x.beginPath(); x.arc(64, 64, 57, 0, TAU); x.stroke();
          x.fillStyle = '#C99A3A';
          for (var i = 0; i < 3; i++) for (var k = 0; k < 3; k++) { var a = i / 3 * TAU + k * 0.25; x.beginPath(); x.arc(64 + Math.cos(a) * (12 + k * 8), 64 + Math.sin(a) * (12 + k * 8), 4, 0, TAU); x.fill(); }
        });
        var bm = keep(K.lit({ map: bt, roughness: 0.7, metalness: 0 }));
        var sideM = keep(K.lit({ color: K.color('#F5D45C'), roughness: 0.6, metalness: 0 }));
        var bg = new THREE.CylinderGeometry(0.92, 0.98, 0.14, 24);
        for (var k = 0; k < 3; k++) {
          var cnt = 5 - k, mid = (R[k] + (k < 2 ? R[k + 1] : TOPR[0])) / 2;
          for (var j = 0; j < cnt; j++) {
            var a = TAU * j / cnt + k * 0.7 + 0.3, b = { x: Math.cos(a) * mid, z: Math.sin(a) * mid, tier: k };
            var bmesh = new THREE.Mesh(bg, [sideM, bm, sideM]);
            bmesh.position.set(b.x, TH + 0.05, b.z); bmesh.rotation.y = a; bmesh.receiveShadow = true;
            (k ? stack : mountain).add(bmesh);
            bmesh.position.y = (k + 1) * TH + 0.05;
            bananas.push(b);
          }
        }
      }

      /* ---------------- зефирки-пружинки ---------------- */
      var pads = [0.25, 0.75, 1.25, 1.75].map(function (k) {
        var a = k * PI, d = R[0] + 1.45;
        var m = K.build([P(new THREE.CylinderGeometry(0.95, 1.0, 0.75, 22), '#FFC2D4', [0, 0.38, 0]), P(new THREE.SphereGeometry(0.95, 22, 10, 0, TAU, 0, PI / 2), '#FF5F8F', [0, 0.74, 0], null, [1, 0.34, 1])], { shiny: true, outline: 0.055 });
        m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); scene.add(m);
        return { x: m.position.x, z: m.position.z, a: a, mesh: m, squash: 0 };
      });

      /* ---------------- сироп: сектора по ярусам ---------------- */
      var HW = MAP.wet ? 0.85 : 0.68;
      var syrupM = keep(K.lit({ color: K.color('#7A2D04'), roughness: 0.12, metalness: 0, transparent: true, opacity: 0.86, depthWrite: false }));
      var warnM = keep(new THREE.MeshBasicMaterial({ color: K.color('#4A1E6B'), transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false }));
      function sector(ri, ro, y, wallH, mat) {
        var g = new THREE.Group();
        var rg = new THREE.RingGeometry(ri, ro, 24, 1, -HW, HW * 2); rg.rotateX(-PI / 2);
        var top = new THREE.Mesh(rg, mat); top.position.y = y; g.add(top);
        if (wallH) {
          var cg = new THREE.CylinderGeometry(ro + 0.12, ro + 0.12, wallH, 24, 1, true, PI / 2 - HW, HW * 2);
          var w = new THREE.Mesh(cg, mat); w.position.y = y - wallH / 2 - 0.06; g.add(w);
        }
        return g;
      }
      var streams = (MAP.wet ? [0, 1] : [0]).map(function () {
        var st = { on: false, ang: 0, t: 0, parts: [], warn: [] };
        for (var k = 0; k < 4; k++) {
          var inner = k === 3 ? 0.05 : (k === 2 ? TOPR[1] - 0.4 : R[k + 1] - 0.4);
          var y = T[k] + 0.05 + (k === 3 ? 0.008 : 0);
          var s = sector(inner, k === 3 ? TOPR[0] - 0.12 : R[k] - 0.1, y, k === 3 ? 0.62 : 0.75, syrupM);
          var w = sector(inner, (k === 3 ? TOPR[0] : R[k]) - 0.1, y + 0.01, 0, warnM);
          s.position.y = w.position.y = -999;
          (k ? stack : mountain).add(s); (k ? stack : mountain).add(w);
          st.parts.push({ g: s, k: k, from: k === 3 ? 0.2 : inner / R[k], on: false }); st.warn.push(w);
        }
        var bot = K.build([P(new THREE.CylinderGeometry(0.85, 0.95, 1.9, 18), '#C9641A', [0, 0, 0]), P(new THREE.CylinderGeometry(0.32, 0.55, 0.7, 14), '#C9641A', [0, 1.25, 0]),
          P(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 14), '#D7263D', [0, 1.72, 0]), P(new THREE.CylinderGeometry(0.97, 0.97, 0.85, 18), '#FFF6E0', [0, -0.12, 0]),
          P(new THREE.SphereGeometry(0.32, 10, 8), '#FFB627', [0, -0.12, 0.92], null, [1, 1.2, 0.4])], { shiny: true, outline: 0.055 });
        bot.position.y = -999; scene.add(bot); st.bottle = bot;
        var pour = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 1, 10), syrupM); pour.position.y = -999; scene.add(pour); st.pour = pour;
        return st;
      });

      /* тень падающего блина */
      var dropM = keep(new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
      var dropShade = new THREE.Mesh(disc(1, 40), dropM); dropShade.position.y = -999; scene.add(dropShade);

      /* ---------------- корона и кольца под игроками ---------------- */
      var crown = (function () {
        var parts = [P(new THREE.CylinderGeometry(0.52, 0.46, 0.34, 18, 1, true), '#FFC21A', [0, 0, 0]), P(new THREE.TorusGeometry(0.47, 0.09, 8, 22), '#FFB000', [0, -0.16, 0], [PI / 2, 0, 0])];
        for (var i = 0; i < 5; i++) {
          var a = i / 5 * TAU;
          parts.push(P(new THREE.ConeGeometry(0.17, 0.45, 8), '#FFC21A', [Math.sin(a) * 0.46, 0.36, Math.cos(a) * 0.46]));
          parts.push(P(new THREE.SphereGeometry(0.11, 8, 6), i % 2 ? '#FF4F79' : '#2EC4B6', [Math.sin(a) * 0.46, 0.63, Math.cos(a) * 0.46]));
        }
        var m = K.build(parts, { shiny: true, outline: 0.04 });
        m.material = keep(m.material.clone()); m.material.side = THREE.DoubleSide;
        m.position.y = -999; scene.add(m); return m;
      })();
      var ringG = new THREE.RingGeometry(0.72, 1.02, 28); ringG.rotateX(-PI / 2);
      var iRing = new THREE.InstancedMesh(ringG, new THREE.MeshBasicMaterial({ color: K.color('#FFFFFF'), transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }), N);
      iRing.frustumCulled = false; iRing.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(iRing);
      G.players.forEach(function (p, i) { iRing.setColorAt(i, K.color(p.color)); });

      var fx = K.fx(scene, { groundAt: function (x, z) { return surface(Math.sqrt(x * x + z * z), 99); }, max: 150 });
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p3 = new V3(), _s3 = new V3(), _v = new V3(), _v2 = new V3();
      var _tq = new THREE.Quaternion(), _axis = new V3(), UP = new V3(0, 1, 0);

      /* ---------------- камера: неподвижная, вся гора и тарелка в кадре ---------------- */
      var PITCH = 0.8, cam = { dist: 40, z: 1, y: 1.6, asp: 0, trauma: 0 };
      var fitPts = [];
      for (var fi = 0; fi < 24; fi++) {
        var fa = fi / 24 * TAU;
        fitPts.push(new V3(Math.cos(fa) * (RT + 0.5), 0, Math.sin(fa) * (RT - 0.2)));
        fitPts.push(new V3(Math.cos(fa) * (RT - 1.2), 1.8, Math.sin(fa) * (RT - 1.2)));
      }
      fitPts.push(new V3(0, T[3] + 3.4, -TOPR[2]));
      function place() {
        camera.position.set(0, cam.y + Math.sin(PITCH) * cam.dist, cam.z + Math.cos(PITCH) * cam.dist);
        camera.lookAt(0, cam.y, cam.z);
      }
      function fit() {
        var asp = camera.aspect || 16 / 9;
        if (Math.abs(asp - cam.asp) < 1e-3) return;
        cam.asp = asp; camera.updateProjectionMatrix();
        var side = Math.max(1, (16 / 9) / asp);   // на узком экране кадрируем по полосе 16:9
        var low = -0.8 / side, high = 0.82 / side;   // снизу — полоска очков
        for (var it = 0; it < 40; it++) {
          place(); camera.updateMatrixWorld();
          var mn = 9, mx = -9, mw = 0;
          for (var i = 0; i < fitPts.length; i++) {
            _v.copy(fitPts[i]).project(camera);
            if (_v.y < mn) mn = _v.y; if (_v.y > mx) mx = _v.y;
            if (Math.abs(_v.x) > mw) mw = Math.abs(_v.x);
          }
          var tf = Math.tan(camera.fov * PI / 360);
          cam.z -= ((mx + mn) / 2 - (high + low) / 2) * cam.dist * tf * 0.8;
          var k = Math.max((mx - mn) / (high - low), mw / 0.98);
          cam.dist *= 1 + (k - 1) * 0.7;
        }
      }
      function camUpdate(dt) {
        fit(); place();
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.55, t = performance.now() / 1000;
          camera.position.x += Math.sin(t * 71) * s; camera.position.y += Math.sin(t * 59) * s;
          cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        }
      }
      function shake(k) { cam.trauma = Math.min(1, cam.trauma + k); }

      /* ---------------- состояние ---------------- */
      var over = false, stopT = 0, statusT = 0, lastTick = -1, gold = false;
      var king = null, reign = 0, ptAcc = 0, popN = 0, contested = false;
      var topKind = 0, evN = 0, evAt = 8, syrupAt = MAP.wet ? 3.5 : 1e9;
      var drop = { on: false, t: 0, kind: 1 };
      var tilt = { x: 0, z: 0, a: rnd(0, TAU), next: 0 };
      var dbg = G.hillDbg = { hits: 0, launches: 0, drops: 0, syrups: 0, kings: 0, butter: 0, maxReign: 0, topT: 0, contestT: 0 };
      function setStatus(s, d) { G.status(s); statusT = d || 0; }
      function popAt(text, v, col) { var pr = T3.project(v); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function say(p, s, t) { p.data.emo = s; p.data.emoT = t || 1.1; }

      /* высота опоры под точкой на расстоянии d от центра, если ноги на высоте y */
      function surface(d, y) {
        var gy = 0;
        for (var k = 0; k < 4; k++) if (d < R[k] + 0.2 && y >= T[k] - 0.35) gy = T[k];
        return gy;
      }
      function tierOf(gy) { return Math.round(gy / TH) - 1; }   // -1 — тарелка

      /* точка на горе с учётом крена */
      function toWorld(v, w) {
        if (!MAP.tilt || w <= 0) return v;
        v.y -= TH; _tq.copy(stack.quaternion); if (w < 1) _tq.slerp(_q.identity(), 1 - w);
        v.applyQuaternion(_tq); v.y += TH;
        return v;
      }

      /* ---------------- удары ---------------- */
      function knock(q, nx, nz, sp, up, stun) {
        var b = q.data.b;
        b.vx = nx * sp; b.vz = nz * sp; b.vy = up; b.grounded = false;
        q.data.stun = stun; q.data.dash = 0; q.data.fly = 0;
        q.data.J.hit(0.85, nx, nz);
      }
      function ram(p, q) {
        var d = p.data, b = d.b, o = q.data.b;
        var nx = o.x - b.x, nz = o.z - b.z, l = Math.sqrt(nx * nx + nz * nz);
        if (l < 0.05) { nx = d.dx; nz = d.dz; l = 1; }
        nx = nx / l * 0.6 + d.dx * 0.4; nz = nz / l * 0.6 + d.dz * 0.4; l = Math.sqrt(nx * nx + nz * nz) || 1; nx /= l; nz /= l;
        dbg.hits++;
        var clash = q.data.dash > 0 && (q.data.dx * nx + q.data.dz * nz) < -0.3;
        knock(q, nx, nz, clash ? 9 : 12.5, clash ? 6 : 8, 0.55);
        if (clash) knock(p, -nx, -nz, 9, 6, 0.4);
        else { b.vx = -nx * 1.5; b.vz = -nz * 1.5; d.dash = 0; d.J.squash(0.6); }
        stopT = 0.07;
        _v.set((b.x + o.x) / 2, o.y + 0.9, (b.z + o.z) / 2); toWorld(_v, q.data.tw);
        fx.burst('stars', _v, { n: 7, power: 0.7 });
        fx.burst('drops', _v, { color: q.color, n: 8, power: 0.5 });
        G.sfx('splat', { vol: 0.55, pitch: 1.2 }); G.sfx('bump', { vol: 0.6, pitch: 0.8 });
        G.shake(6); shake(0.35); G.buzz(q, 150); G.buzz(p, 50);
        say(q, pick(['Ой-ой!', 'Лечу-у!', 'Эй!', 'За что?!']), 1);
      }
      function dash(p, ix, iz) {
        var d = p.data, b = d.b, l = Math.sqrt(ix * ix + iz * iz);
        if (l < 0.3) { ix = Math.sin(b.facing); iz = Math.cos(b.facing); l = 1; }
        d.dx = ix / l; d.dz = iz / l; d.dash = DASH_T; d.dashCd = 1.15; d.fly = 0;
        b.vx = d.dx * DASH_V; b.vz = d.dz * DASH_V; b.facing = Math.atan2(d.dx, d.dz);
        if (b.grounded) { b.vy = 4.2; b.grounded = false; } else b.vy = Math.max(b.vy, 2);
        d.J.poke(d.dx, d.dz, 0.9); G.sfx('whoosh', { vol: 0.4, pitch: 1.15 + rnd(-0.1, 0.1) });
      }

      function launch(p, pad) {
        var d = p.data, b = d.b;
        var tr = (R[2] + TOPR[0]) / 2 + 0.2, a = pad.a + rnd(-0.18, 0.18);
        var tx = Math.cos(a) * tr, tz = Math.sin(a) * tr, vy = 16.5, t = (vy + Math.sqrt(vy * vy - 2 * GRAV * T[2])) / GRAV;
        b.vx = (tx - b.x) / t; b.vz = (tz - b.z) / t; b.vy = vy; b.grounded = false;
        b.facing = Math.atan2(b.vx, b.vz);
        d.fly = t * 0.85; d.dash = 0; pad.squash = 1; dbg.launches++;
        d.J.squash(0.9);
        _v.set(pad.x, 0.9, pad.z); fx.burst('dust', _v, { n: 8, power: 0.6 });
        G.sfx('boing', { vol: 0.55, pitch: 0.85 + rnd(0, 0.15) }); G.buzz(p, 60);
      }

      /* ---------------- движение (подшаг ≤ 1/120 с) ---------------- */
      function grip(d, b, k, gy) {
        // k — ярус под ногами. Возвращает вязкость сцепления и снос
        var g = MAP.wet ? 3.6 : 12, sx = 0, sz = 0, i, dd = Math.sqrt(b.x * b.x + b.z * b.z) || 1, wet = false;
        var ang = Math.atan2(b.z, b.x);
        for (i = 0; i < streams.length; i++) {
          var st = streams[i];
          if (!st.on) continue;
          for (var j = 0; j < 4; j++) if (st.parts[j].k === k && st.parts[j].on && Math.abs(angDiff(ang, st.ang)) < HW) wet = true;
        }
        if (wet) g = 1.7;
        if (MAP.wet && k >= 0) {
          for (i = 0; i < bananas.length; i++) if (bananas[i].tier === k && Math.hypot(b.x - bananas[i].x, b.z - bananas[i].z) < 1.05) { g = 14; wet = false; }
          if (g < 14 && k < 3) { sx += b.x / dd * 0.7; sz += b.z / dd * 0.7; }
        }
        if (wet && k >= 0) { sx += b.x / dd * 2.3; sz += b.z / dd * 2.3; }   // сироп тащит вниз
        if (MAP.tilt && k >= 1) {
          var slide = (wet ? 48 : 30);
          sx += tilt.x * slide; sz += tilt.z * slide;
        }
        if (k === 3) {
          // трон: чем дольше царствуешь, тем скользче и тем сильнее несёт к краю
          var mine = king && king.data === d;
          g = Math.min(g, 6.5);
          if (mine) {
            var m = Math.max(0, reign - 3);
            g = Math.max(1.4, g - m * 1.0);
            var sp = Math.min(9, m * m * 0.2 + m * 0.35), sa = d.slideA;
            sx += Math.cos(sa) * sp; sz += Math.sin(sa) * sp;
          }
        }
        d.wet = wet;
        return { g: g, sx: sx, sz: sz };
      }

      function stepPlayer(p, h) {
        var d = p.data, b = d.b, inp = d.inp;
        var gy, i;
        d.jbuf -= h; d.coy -= h; d.dashCd -= h;
        if (b.grounded) d.coy = 0.11;
        if (d.stun > 0) d.stun -= h;
        else if (d.jbuf > 0 && d.coy > 0 && d.dash <= 0) {
          d.jbuf = 0; d.coy = 0; b.vy = JUMP; b.grounded = false; d.fly = 0;
          G.sfx('boing', { vol: 0.22, pitch: 1.1 + rnd(0, 0.2) });
        }
        if (d.fly > 0) d.fly -= h;
        if (d.dash > 0) {
          d.dash -= h;
          if (d.dash <= 0) { b.vx *= 0.45; b.vz *= 0.45; }
        } else if (d.fly <= 0) {
          var ix = d.stun > 0 ? 0 : inp.x, iz = d.stun > 0 ? 0 : inp.y, il = Math.sqrt(ix * ix + iz * iz);
          if (il > 1) { ix /= il; iz /= il; }
          if (il < 0.16) ix = iz = 0;
          if (b.grounded) {
            var gr = grip(d, b, tierOf(b.y), b.y), k = 1 - Math.exp(-gr.g * h);
            b.vx += (ix * SPEED + gr.sx - b.vx) * k; b.vz += (iz * SPEED + gr.sz - b.vz) * k;
          } else {
            var ak = (d.stun > 0 ? 0.25 : (ix || iz ? 3.6 : 0.6)), kk = 1 - Math.exp(-ak * h);
            b.vx += (ix * SPEED - b.vx) * kk; b.vz += (iz * SPEED - b.vz) * kk;
          }
          if ((ix || iz) && d.stun <= 0) b.facing += angDiff(Math.atan2(ix, iz), b.facing) * (1 - Math.exp(-14 * h));
        }
        var wasG = b.grounded;
        b.vy -= GRAV * h;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        b.grounded = false;
        var dd = Math.sqrt(b.x * b.x + b.z * b.z);
        // борта ярусов
        for (i = 0; i < 4; i++) {
          if (b.y >= T[i] - 0.2 || dd >= R[i] + FR) continue;
          var nx = dd > 1e-4 ? b.x / dd : 1, nz = dd > 1e-4 ? b.z / dd : 0;
          var push = R[i] + FR - dd; if (push > 0.35) push = Math.max(0.35, push * 0.2);
          b.x += nx * push; b.z += nz * push; dd += push;
          var vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            var bounce = d.stun > 0 ? 1.5 : 1;
            b.vx -= bounce * vn * nx; b.vz -= bounce * vn * nz;
            if (vn < -7) d.J.squash(0.6);
          }
          break;
        }
        // край тарелки
        if (dd > RT - 0.8) {
          var ex = b.x / dd, ez = b.z / dd, ev = b.vx * ex + b.vz * ez;
          b.x = ex * (RT - 0.8); b.z = ez * (RT - 0.8); dd = RT - 0.8;
          if (ev > 0) { b.vx -= 1.6 * ev * ex; b.vz -= 1.6 * ev * ez; if (ev > 6) { d.J.squash(0.7); G.sfx('ding', { vol: 0.25, pitch: 1.6 }); } }
        }
        gy = surface(dd, b.y);
        if (b.vy <= 0 && b.y <= gy + (wasG && gy >= b.y - 0.05 ? 0.06 : 0)) {
          var sp = -b.vy;
          b.y = gy; b.vy = 0; b.grounded = true; d.fly = 0;
          if (sp > 9) {
            d.J.squash(clamp(sp / 22, 0.3, 0.9));
            _v.set(b.x, b.y + 0.1, b.z); toWorld(_v, d.tw); fx.burst('dust', _v, { n: 5, power: 0.4 });
            G.sfx('plop', { vol: 0.3, pitch: 1.1 });
          }
        }
        if (b.grounded && b.y < 0.2) for (i = 0; i < pads.length; i++) if (Math.hypot(b.x - pads[i].x, b.z - pads[i].z) < 1.25) { launch(p, pads[i]); break; }
      }

      function pairs() {
        for (var i = 0; i < N; i++) for (var j = i + 1; j < N; j++) {
          var p = G.players[i], q = G.players[j], a = p.data.b, b = q.data.b;
          var dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y, l2 = dx * dx + dz * dz;
          if (l2 > 4.6 || Math.abs(dy) > 1.5) continue;
          var l = Math.sqrt(l2);
          if (p.data.dash > 0 && l < 2.0 && q.data.stun <= 0.15 && Math.abs(dy) < 1.4) { ram(p, q); continue; }
          if (q.data.dash > 0 && l < 2.0 && p.data.stun <= 0.15 && Math.abs(dy) < 1.4) { ram(q, p); continue; }
          if (l >= 1.45) continue;
          var nx = l > 1e-4 ? dx / l : 1, nz = l > 1e-4 ? dz / l : 0;
          var up = dy > 0 ? q : p, dn = up === p ? q : p;
          if (Math.abs(dy) > 0.85 && up.data.b.vy < -3) {   // прыжок на макушку
            up.data.b.vy = 7.5; dn.data.J.squash(0.9); up.data.J.squash(0.4);
            var s = up === q ? 1 : -1;
            dn.data.b.vx -= nx * s * 4; dn.data.b.vz -= nz * s * 4;
            G.sfx('boing', { vol: 0.4, pitch: 1.4 }); G.buzz(dn, 60);
            continue;
          }
          var pen = (1.45 - l) / 2;
          a.x -= nx * pen; a.z -= nz * pen; b.x += nx * pen; b.z += nz * pen;
          var rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (rel < 0) {
            var imp = -rel * 0.7;
            a.vx -= nx * imp; a.vz -= nz * imp; b.vx += nx * imp; b.vz += nz * imp;
            if (rel < -6) { p.data.J.poke(-nx, -nz, 0.5); q.data.J.poke(nx, nz, 0.5); }
          }
        }
      }

      function simulate(dt) {
        var n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / n;
        for (var it = 0; it < n; it++) {
          for (var i = 0; i < N; i++) stepPlayer(G.players[i], h);
          pairs();
          if (stopT > 0) break;
        }
      }

      /* ---------------- трон ---------------- */
      var inTop = [];
      function throne(dt) {
        inTop.length = 0;
        for (var i = 0; i < N; i++) {
          var p = G.players[i], b = p.data.b;
          if (Math.sqrt(b.x * b.x + b.z * b.z) < R[3] + 0.25 && b.y > T[3] - 0.25 && b.y < T[3] + 2.6 && p.data.stun <= 0) inTop.push(p);
        }
        var k = inTop.length === 1 ? inTop[0] : null;
        var was = contested;
        contested = inTop.length > 1;
        if (contested) { dbg.contestT += dt; if (!was) G.sfx('blip', { vol: 0.3, pitch: 0.7 }); }
        if (k) {
          if (king !== k) {
            if (king !== null || reign < 0.01) reign = 0;
            king = k; dbg.kings++; k.data.slideA = rnd(0, TAU); ptAcc = 0; popN = 0;
            G.sfx('coin', { vol: 0.45, pitch: 1.1 }); G.buzz(k, 70);
            say(k, pick(['Я царь!', 'Моя гора!', 'Ха-ха!']), 1.2);
          }
          reign += dt; ptAcc += dt; dbg.topT += dt; k.data.kt += dt * (gold ? 2 : 1);
          if (reign > dbg.maxReign) dbg.maxReign = reign;
          k.data.slideA += dt * 1.3;
          if (ptAcc >= 0.35) {
            ptAcc -= 0.35; popN++;
            var n = gold ? 2 : 1, pr = null;
            if (popN % 3 === 0) { _v.set(k.data.b.x, k.data.b.y + 3.2, k.data.b.z); toWorld(_v, 1); pr = T3.project(_v); }
            G.addScore(k, n, pr ? pr.x + 56 : undefined, pr ? pr.y : undefined);
            G.sfx('tick', { vol: 0.22, pitch: 1 + Math.min(1, reign / 8) });
          }
          if (reign > 8.5) {   // масло не выдерживает
            var b2 = k.data.b, a = Math.atan2(b2.z, b2.x) + rnd(-0.4, 0.4);
            knock(k, Math.cos(a), Math.sin(a), 11, 10, 0.7);
            dbg.butter++; reign = 0; king = null;
            _v.set(b2.x, b2.y + 0.3, b2.z); toWorld(_v, 1);
            fx.burst('drops', _v, { color: '#FFDC4A', n: 18, power: 0.8 });
            say(k, 'Скользко!', 1.3); popAt('Масло растаяло!', _v, '#E8A100');
            G.sfx('splat', { vol: 0.6, pitch: 0.8 }); G.sfx('whistle', { vol: 0.35, pitch: 1.4 }); G.shake(5); shake(0.3); G.buzz(k, 200);
          }
        } else {
          king = null;
          reign = Math.max(0, reign - dt * 2.5);   // подпрыгнуть и вернуться — масло всё помнит
        }
      }

      /* ---------------- повар ---------------- */
      function startSyrup(st, ang) {
        st.on = true; st.t = 0; st.ang = ang; dbg.syrups++;
        for (var j = 0; j < 4; j++) { st.parts[j].on = false; st.parts[j].g.rotation.y = -ang; st.warn[j].rotation.y = -ang; st.warn[j].position.y = 0; }
        setStatus('Сироп льётся — скользко!', 2.2);
        G.sfx('slurp', { vol: 0.5, pitch: 0.7 });
      }
      function updateSyrup(st, dt) {
        if (!st.on) return;
        st.t += dt;
        var t = st.t, WARN = 1.6, END = 9.5, j;
        var rr = TOPR[0] * 0.62, cx = Math.cos(st.ang) * rr, cz = Math.sin(st.ang) * rr;
        var pouring = t > WARN - 0.25 && t < WARN + 2.6;
        if (t < WARN + 2.9) {
          var slide = t < WARN ? Math.min(1, t / 0.8) : (t > WARN + 2.6 ? 1 - (t - WARN - 2.6) / 0.3 : 1);
          var y = T[3] + 3.6 + (1 - slide) * 7;
          st.bottle.position.set(cx + Math.cos(st.ang) * 1.6, y, cz + Math.sin(st.ang) * 1.6);
          var tip = clamp((t - WARN + 0.6) / 0.5, 0, 1) * 2.15;
          _axis.set(Math.sin(st.ang), 0, -Math.cos(st.ang));   // горлышко наклоняется к центру горы
          st.bottle.quaternion.setFromAxisAngle(_axis, tip);
        } else st.bottle.position.y = -999;
        if (pouring) {
          _v.set(0, 1.85, 0).applyQuaternion(st.bottle.quaternion).add(st.bottle.position);
          var len = Math.max(0.1, _v.y - T[3]);
          st.pour.position.set(_v.x, T[3] + len / 2, _v.z); st.pour.scale.set(1 + Math.sin(t * 30) * 0.12, len, 1 + Math.cos(t * 27) * 0.12);
          if (Math.random() < dt * 14) { _v2.set(_v.x, T[3] + 0.2, _v.z); fx.burst('drops', _v2, { color: '#A8470B', n: 2, power: 0.2 }); }
        } else st.pour.position.y = -999;
        for (j = 0; j < 4; j++) {
          var part = st.parts[j], delay = WARN + (3 - part.k) * 0.75;
          var grow = clamp((t - delay) / 0.9, 0, 1), fade = clamp((END - t - part.k * 0.3) / 1.0, 0, 1);
          if (grow > 0 && fade > 0) {
            var s = part.from + (1 - part.from) * (1 - (1 - grow) * (1 - grow));
            part.g.position.y = (fade - 1) * 0.12; part.g.scale.set(s, 1, s);
            if (part.k === 3) { var sk = R[3] / TOPR[0]; part.g.scale.set(s * sk, 1, s * sk); }
          } else part.g.position.y = -999;
          part.on = grow > 0.45 && fade > 0.25;
          if (t > delay + 0.4) st.warn[j].position.y = -999;
        }
        if (t > END + 0.2) { st.on = false; for (j = 0; j < 4; j++) { st.parts[j].g.position.y = -999; st.warn[j].position.y = -999; st.parts[j].on = false; } }
      }

      function setTop(kind) {
        topKind = kind; R[3] = TOPR[kind];
        var s = R[3] / TOPR[0];
        tierMesh[3].scale.set(s, 1, s);
        toppings.forEach(function (m, i) { m.position.y = i === kind ? 0 : -999; });
      }
      function updateDrop(dt) {
        if (!drop.on) return;
        drop.t += dt;
        var WARN = 2.0, FALL = 0.55, t = drop.t, r = TOPR[drop.kind];
        _v.set(0, T[3] + 0.08, 0); toWorld(_v, 1);
        var k = clamp(t / WARN, 0, 1), pulse = 1 + Math.sin(t * 14) * 0.04;
        dropShade.position.copy(_v); dropShade.quaternion.copy(stack.quaternion);
        dropShade.scale.set((r + 0.5) * (0.45 + 0.55 * k) * pulse, 1, (r + 0.5) * (0.45 + 0.55 * k) * pulse);
        dropM.opacity = 0.18 + 0.3 * k;
        if (t > WARN - FALL) {
          var f = (t - WARN + FALL) / FALL;
          falling.position.set(_v.x, T[3] + (1 - f * f) * 16, _v.z);
          falling.scale.set(r / TOPR[0], 1, r / TOPR[0]); falling.rotation.y = f * 2;
        }
        if (t >= WARN) {
          drop.on = false; falling.position.y = -999; dropShade.position.y = -999; dbg.drops++;
          setTop(drop.kind); squashTop = 1;
          for (var i = 0; i < N; i++) {
            var p = G.players[i], b = p.data.b, d = Math.sqrt(b.x * b.x + b.z * b.z);
            if (d > R[2] + 0.3 || b.y < T[1] - 0.3) continue;
            var a = d > 0.2 ? Math.atan2(b.z, b.x) : rnd(0, TAU), near = d < R[3] + 0.8;
            knock(p, Math.cos(a), Math.sin(a), near ? 12 : 8, near ? 10 : 7, near ? 0.7 : 0.4);
            if (near) b.y = Math.max(b.y, T[3] + 0.1);
            G.buzz(p, 170); say(p, pick(['Блин!', 'Ух!', 'Ого!']), 1);
          }
          for (i = 0; i < 10; i++) {
            var an = i / 10 * TAU; _v2.set(Math.cos(an) * R[3], T[3] + 0.2, Math.sin(an) * R[3]); toWorld(_v2, 1);
            fx.burst('dust', _v2, { n: 3, power: 0.8 });
          }
          king = null; reign = 0; stopT = 0.09;
          G.sfx('clunk', { vol: 0.8, pitch: 0.6 }); G.sfx('splat', { vol: 0.7, pitch: 0.7 }); G.shake(10); shake(0.8);
        }
      }
      var squashTop = 0;

      function chef(dt) {
        var t = G.time;
        if (!gold && G.left <= 15) { gold = true; setStatus('Золотое масло: очки ×2!', 2.6); G.sfx('fanfare', { vol: 0.5, pitch: 1.2 }); G.shake(5); }
        if (t >= evAt && G.left > 4) {
          if (evN % 2 === 0 && !MAP.wet) {
            var a = king ? Math.atan2(king.data.b.z, king.data.b.x) : rnd(0, TAU);
            startSyrup(streams[0], a + rnd(-0.6, 0.6));
          } else if (!drop.on) {
            drop.on = true; drop.t = 0; drop.kind = (topKind + 1 + (Math.random() < 0.5 ? 1 : 0)) % 3;
            setStatus('Новый блин! Берегись!', 2.2); G.sfx('whistle', { vol: 0.5, pitch: 0.75 });
          }
          evN++; evAt = t + (gold ? 7.5 : (MAP.wet ? 16 : 10));
        }
        if (MAP.wet && t >= syrupAt && G.left > 4) {
          var s0 = !streams[0].on ? streams[0] : (!streams[1].on ? streams[1] : null);
          if (s0) startSyrup(s0, rnd(0, TAU));
          syrupAt = t + 6;
        }
        for (var i = 0; i < streams.length; i++) updateSyrup(streams[i], dt);
        updateDrop(dt);
      }

      function updateTilt(dt) {
        if (!MAP.tilt) return;
        if (G.time >= tilt.next) {
          tilt.a += PI * rnd(0.55, 1.45); tilt.next = G.time + (gold ? 5 : 7);
          if (G.time > 1) { G.sfx('wobble', { vol: 0.45, pitch: 0.6 }); setStatus('Гора кренится!', 1.6); }
        }
        var amp = over ? 0 : clamp((G.time - 2) / 4, 0, 1) * (gold ? 0.15 : 0.13);
        var k = 1 - Math.exp(-0.9 * dt);
        tilt.x += (Math.cos(tilt.a) * amp - tilt.x) * k; tilt.z += (Math.sin(tilt.a) * amp - tilt.z) * k;
        var m = Math.sqrt(tilt.x * tilt.x + tilt.z * tilt.z);
        if (m > 1e-5) {
          _axis.set(tilt.z / m, 0, -tilt.x / m);
          stack.quaternion.setFromAxisAngle(_axis, m);
          stack.position.set(0, TH, 0).applyQuaternion(stack.quaternion).negate(); stack.position.y += TH;
        }
      }

      /* ---------------- боты ---------------- */
      function bot(p, dt) {
        var d = p.data, b = d.b, inp = p.inp, i;
        if (!b) return;
        inp.a = false; inp.b = false; inp.x = 0; inp.y = 0;
        if (d.stun > 0 || over) return;
        d.think -= dt; d.holdA -= dt;
        var dd = Math.sqrt(b.x * b.x + b.z * b.z) || 0.01;
        var ang = Math.atan2(b.z, b.x), k = b.grounded ? tierOf(surface(dd, b.y)) : tierOf(surface(dd, b.y));
        if (d.think <= 0) {
          d.think = 0.16 + (1 - LV) * 0.4 + rnd(0, 0.12);
          d.side = rnd(-1, 1); d.wantHit = Math.random() < 0.35 + LV * 0.55;
          d.wait = Math.random() < (1 - LV) * 0.18;
        }
        var tx = 0, tz = 0, onTop = k === 3 && dd < R[3] + 0.3;
        var foe = null, fd = 1e9;
        for (i = 0; i < N; i++) {
          var q = G.players[i]; if (q === p) continue;
          var o = q.data.b; if (Math.abs(o.y - b.y) > 1.3) continue;
          var l = Math.hypot(o.x - b.x, o.z - b.z) - (q === king ? 1.5 : 0);
          if (l < fd) { fd = l; foe = q; }
        }
        if (onTop) {
          if (king === p || inTop.length < 2) {
            // держимся у середины, гасим скольжение
            tx = -b.x * 0.9 - b.vx * 0.22 * LV - (MAP.tilt ? tilt.x * 6 : 0);
            tz = -b.z * 0.9 - b.vz * 0.22 * LV - (MAP.tilt ? tilt.z * 6 : 0);
          } else if (foe) { tx = foe.data.b.x - b.x; tz = foe.data.b.z - b.z; }
        } else {
          var rr = k >= 2 ? 0 : (k >= -1 ? R[k + 1] - 0.8 : 0);
          var aa = ang + d.side * 0.35 + (d.n % 2 ? 0.1 : -0.1) * (k < 1 ? 2 : 0);
          tx = Math.cos(aa) * Math.max(0, rr) - b.x; tz = Math.sin(aa) * Math.max(0, rr) - b.z;
          if (k === -1) {
            var best = null, bd = 4.5;
            for (i = 0; i < pads.length; i++) { var pl = Math.hypot(pads[i].x - b.x, pads[i].z - b.z); if (pl < bd) { bd = pl; best = pads[i]; } }
            if (best) { tx = best.x - b.x; tz = best.z - b.z; }
          }
        }
        // новый блин падает — умные отходят
        if (drop.on && drop.t > 0.5 && dd < R[3] + 1 && k >= 2 && d.n % 3 !== 0 && LV > 0.3) { tx = b.x; tz = b.z; }
        var tl = Math.hypot(tx, tz);
        if (tl > 0.3 || !onTop) { var m = Math.max(tl, 0.01); var sp = (0.72 + LV * 0.28) * (onTop ? Math.min(1, tl / 1.2) : 1); inp.x = tx / m * sp; inp.y = tz / m * sp; }
        if (d.wait && !onTop) { inp.x *= 0.2; inp.y *= 0.2; }
        // прыжок на ярус выше
        if (!onTop && b.grounded && k < 3 && dd - R[k + 1] < 1.0 && d.holdA <= 0 && !d.wait) { inp.a = true; d.holdA = 0.35 + rnd(0, 0.25) + (1 - LV) * 0.3; }
        // толчок
        if (foe && d.dashCd <= 0 && d.wantHit) {
          var f = foe.data.b, fx0 = f.x - b.x + f.vx * 0.08, fz0 = f.z - b.z + f.vz * 0.08, fl = Math.hypot(fx0, fz0);
          var worth = foe === king || onTop || k >= 2 || Math.random() < dt * 2;
          if (fl < 3.0 && Math.abs(f.y - b.y) < 1.0 && worth && foe.data.stun <= 0) {
            inp.x = fx0 / (fl || 1); inp.y = fz0 / (fl || 1);
            inp.b = !d.bWas;
          }
        }
        d.bWas = inp.b;
      }

      /* ---------------- кадр ---------------- */
      function visuals(dt) {
        var i;
        for (i = 0; i < N; i++) {
          var p = G.players[i], d = p.data, b = d.b;
          var dd = Math.sqrt(b.x * b.x + b.z * b.z), sup = surface(dd, b.y);
          d.tw += ((dd < R[1] + 0.3 && b.y > TH - 0.3 ? 1 : 0) - d.tw) * (1 - Math.exp(-12 * dt));
          _v.set(b.x, b.y, b.z); toWorld(_v, d.tw);
          _v2.set(b.x, sup, b.z); toWorld(_v2, sup > TH + 0.1 ? 1 : 0);
          d.J.update(dt, { x: _v.x, y: _v.y, z: _v.z, vx: b.vx, vy: b.vy, vz: b.vz, grounded: b.grounded, facing: b.facing, ground: _v2.y });
          var rs = d.dashCd <= 0 ? 1 : 0.82;
          _m4.compose(_p3.set(_v2.x, _v2.y + 0.07, _v2.z), sup > TH + 0.1 ? stack.quaternion : _q.identity(), _s3.set(rs, 1, rs));
          iRing.setMatrixAt(i, _m4);
          if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
          if (d.wet && b.grounded && Math.hypot(b.vx, b.vz) > 3 && Math.random() < dt * 6) { _v.y += 0.15; fx.burst('drops', _v, { color: '#A8470B', n: 2, power: 0.15 }); }
        }
        iRing.instanceMatrix.needsUpdate = true;
        if (king) {
          king.data.J.top(_v); crown.position.set(_v.x, _v.y + 0.35 + Math.sin(G.time * 5) * 0.08, _v.z);
          crown.rotation.y += dt * 2; crown.rotation.z = Math.sin(G.time * 3) * 0.12;
        } else crown.position.y = -999;
        // лужица масла растёт вместе с царствованием
        var melt = clamp(reign / 8.5, 0, 1), ps = (topKind === 0 ? 1.25 : 1.35) + melt * (R[3] - 1.55);
        puddle.scale.set(ps, 1, ps); puddleM.color.set(topKind === 1 ? 0x9e0520 : topKind === 2 ? 0xfff2d8 : 0xffbf12);
        puddleM.opacity = 0.45 + melt * 0.35;
        squashTop = Math.max(0, squashTop - dt * 2.2);
        var sq = Math.sin(squashTop * 14) * squashTop * 0.25, ss = R[3] / TOPR[0];
        tierMesh[3].scale.set(ss * (1 + sq * 0.5), 1 - sq, ss * (1 + sq * 0.5));
        topGroup.position.y = T[3] - sq * TH;
        for (i = 0; i < pads.length; i++) {
          var pd = pads[i]; pd.squash = Math.max(0, pd.squash - dt * 2.4);
          var w = Math.sin(pd.squash * 16) * pd.squash * 0.4, idle = Math.sin(G.time * 3 + i * 1.6) * 0.03;
          pd.mesh.scale.set(1 + w * 0.5 - idle, 1 - w + idle * 2, 1 + w * 0.5 - idle);
        }
        fx.update(dt); camUpdate(dt);
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
      }

      function result() {
        if (over) return;
        over = true;
        var list = G.players.slice().sort(function (a, b) { return (b.score - a.score) || (b.data.kt - a.data.kt); });
        var groups = [];
        list.forEach(function (p) {
          var g = groups[groups.length - 1];
          if (g && g[0].score === p.score && Math.abs(g[0].data.kt - p.data.kt) < 0.02) g.push(p); else groups.push([p]);
        });
        king = list[0].score > 0 ? list[0] : null;
        groups[0].forEach(function (p) { p.data.J.celebrate(); say(p, 'Царь горы!', 9); });
        setStatus('');
        G.sfx('fanfare', { vol: 0.6 });
        G.finish(groups);
      }

      /* ---------------- 2D поверх ---------------- */
      function draw(ctx) {
        var D = G.draw, i, p, d, pr, tags = [];
        ctx.font = '22px Pangolin, cursive';
        for (i = 0; i < N; i++) {
          p = G.players[i]; d = p.data; if (!d.J) continue;
          d.J.top(_v); if (king === p) _v.y += 1.1;
          pr = T3.project(_v); if (pr.visible === false) continue;
          tags.push({ p: p, x: clamp(pr.x, 70, 1530), y: Math.max(112, pr.y - 4), w: ctx.measureText(p.name).width + 26, h: 30 });
        }
        K.declutter(tags, { gap: 2 });
        for (i = 0; i < tags.length; i++) tags[i].dy = Math.max(tags[i].dy, 110 - tags[i].y);
        for (i = 0; i < tags.length; i++) {
          p = tags[i].p; d = p.data;
          var x = tags[i].x + tags[i].dx, y = tags[i].y + tags[i].dy - 14, w = tags[i].w;
          ctx.fillStyle = p.color; D.rr(ctx, x - w / 2, y - 15, w, 30, 12); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
          D.text(ctx, p.name, x, y + 1, { size: 22, font: 'hand', color: '#FFFFFF', outline: 5 });
          var top = y - 20;
          if (king === p && !over) {   // сколько ещё продержится масло
            var left = clamp(1 - reign / 8.5, 0, 1);
            ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x - 45, top - 13, 90, 14, 7); ctx.fill();
            ctx.fillStyle = left > 0.4 ? '#FFD23F' : '#FF6B35'; D.rr(ctx, x - 45, top - 13, Math.max(14, 90 * left), 14, 7); ctx.fill();
            ctx.lineWidth = 3; D.rr(ctx, x - 45, top - 13, 90, 14, 7); ctx.stroke();
            top -= 20;
          }
          if (d.emo) {
            var tw = ctx.measureText(d.emo).width + 22;
            ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x - tw / 2, top - 30, tw, 30, 13); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
            D.text(ctx, d.emo, x, top - 15, { size: 22, font: 'hand' });
          }
        }
        if (contested && !over) {
          _v.set(0, T[3] + 4.2, 0); pr = T3.project(_v);
          D.text(ctx, 'СПОР!', pr.x, Math.max(130, pr.y) + Math.sin(G.time * 12) * 4, { size: 40, color: '#FF4F79', outline: 9, outlineColor: '#FFFFFF' });
        }
      }

      return {
        start: function () {
          G.players.forEach(function (p, i) {
            var d = p.data, a = PI / 2 + TAU * (i + 0.5) / N, r = R[0] + 1.5;
            if (Math.abs(Math.abs(Math.cos(a)) - Math.SQRT1_2) < 0.2) r = R[0] + 0.5 + FR;   // не на зефирке
            p.score = 0;
            d.b = { x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, vx: 0, vy: 0, vz: 0, grounded: true, facing: Math.atan2(-Math.cos(a), -Math.sin(a)) };
            pads.forEach(function (pd) { if (Math.hypot(d.b.x - pd.x, d.b.z - pd.z) < 1.5) { var na = a + 0.22; d.b.x = Math.cos(na) * (R[0] + 1); d.b.z = Math.sin(na) * (R[0] + 1); } });
            d.J = K.jelly(p.look, { r: JR, facing: d.b.facing }); scene.add(d.J.group); d.J.spawn();
            Object.assign(d, { n: i, inp: { x: 0, y: 0 }, stun: 0, dash: 0, dashCd: 0, dx: 0, dz: 1, jbuf: 0, coy: 0, fly: 0, tw: 0, kt: 0, slideA: 0, wet: false, emo: null, emoT: 0, think: rnd(0, 0.4), side: 0, wantHit: false, wait: false, holdA: rnd(0.4, 1.2), bWas: false });
          });
          visuals(0.001);
          if (window.STAGE3D && STAGE3D.renderer) STAGE3D.renderer.compile(scene, camera);   // краски — сейчас, а не посреди раунда
        },

        update: function (dt) {
          var i;
          for (i = 0; i < N; i++) {
            var p = G.players[i], d = p.data, inp = G.frozen ? ZERO : p.inp;
            d.inp.x = inp.x || 0; d.inp.y = inp.y || 0;
            if (inp.aPressed) d.jbuf = 0.15;
            if (inp.bPressed && d.stun <= 0 && d.dashCd <= 0) dash(p, d.inp.x, d.inp.y);
          }
          var sec = Math.ceil(G.left);
          if (sec <= 5 && sec > 0 && sec !== lastTick) { lastTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }
          if (stopT > 0) { stopT -= dt; visuals(dt * 0.25); return; }
          updateTilt(dt);
          simulate(dt);
          chef(dt);
          throne(dt);
          visuals(dt);
        },

        idle: function (dt) {
          if (dt <= 0) return;
          for (var i = 0; i < N; i++) {
            var d = G.players[i].data;
            d.inp.x = 0; d.inp.y = 0; d.jbuf = 0; d.dash = 0;
            if (!over) d.J.lookAt(camera.position);
          }
          updateTilt(dt);
          simulate(dt);
          for (i = 0; i < streams.length; i++) updateSyrup(streams[i], dt);
          updateDrop(dt);
          if (over && Math.random() < dt * 2.5) {
            var top = G.players.reduce(function (a, b) { return b.score > a.score ? b : a; });
            top.data.J.celebrate();
            _v.set(rnd(-6, 6), 7, rnd(-4, 4)); fx.burst('confetti', _v, { n: 20, colors: [top.color, '#FFFFFF', '#FFD23F'] });
          }
          visuals(dt);
        },

        bot: bot,
        timeUp: result,
        draw: draw,
        destroy: function () {
          G.players.forEach(function (p) { if (p.data.J) { scene.remove(p.data.J.group); p.data.J.dispose(); p.data.J = null; p.data.b = null; } });
          fx.dispose();
          K.dispose(scene);
          iRing.dispose();
          own.forEach(function (t) { t.dispose(); });
        },
      };
    },
  });
})();
