/* ЖЕЛЕЙКИ — 3D-мини-игра «Битва в раковине» (id 'sink').
   Желейки плавают в мисках и чашках-корабликах (мачта-ложка, парус-салфетка). Сахарные рыбки-мармеладки на борту капают
   в счёт: чем их больше, тем быстрее очки. «Таран» переворачивает соседа и высыпает рыбок, «Бултых» — волна кольцом
   (толкает соседей и мины-перчинки, сбивает чужой таран). Кран гоняет воду и сыплет рыбок (бывает золотая = три),
   раз за раунд выдёргивают пробку — водоворот засасывает, кто попал — вылетает из крана через 2 с. Последние 15 с — ×2,
   в конце каждая рыбка на борту даёт ещё +3.
   Карты (G.map): 'sink' Раковина; 'foam' Таз с пеной (пена прячет рыбок и перчинки); 'soup' Тарелка супа (острова-фрикадельки). */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = {
    sink: { name: 'Раковина', of: 'раковины', hx: 14, hz: 8, cr: 3.6, water: '#35B9D6', deep: '#1C86B8', wall: '#C9D6DF', lip: '#EEF4F8' },
    foam: { name: 'Таз с пеной', of: 'таза', hx: 13.6, hz: 8, cr: 7.2, water: '#63C7E8', deep: '#3E8FD0', wall: '#5B78D8', lip: '#FFF8E7', foam: true },
    soup: { name: 'Тарелка супа', of: 'супа', hx: 13.8, hz: 8.1, cr: 7.6, water: '#F5A93B', deep: '#DF7B22', wall: '#FFF8EE', lip: '#4D6BFE', soup: true },
  };
  var MAP_LIST = ['sink', 'foam', 'soup'];
  var TIME = 80, LAST = 15, BR = 1.35, JR = 0.86, MAXC = 12, DASH_CD = 1.5, SPLASH_CD = 3.6, SPLASH_R = 5.8;
  var FISH_COL = ['#FF4F79', '#8EDB4F', '#9B5DE5', '#FF8A3D', '#4D6BFE', '#FF6FCF'];
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };
  var LINES = { ram: ['Таран!', 'Бортом!', 'Свистать всех!'], flip: ['Буль!', 'Ой-ой!', 'Мои рыбки!', 'Тону!'], gold: ['Золотая!'], pepper: ['Горячо!', 'Жжётся!'] };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function plural(n, a, b, c) { var d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d >= 2 && d <= 4 && (h < 12 || h > 14) ? b : c; }

  ZH.registerGame({
    id: 'sink', dim: '3d',
    name: 'Битва в раковине',
    goal: 'Лови мармеладных рыбок: чем больше их на борту, тем быстрее капают очки. Тарань соседей — рыбки высыплются!',
    controls: 'Джойстик — плыть · «Таран» — удар бортом, переворачивает · «Бултых» — волна вокруг, отталкивает',
    pad: { layout: 'move', a: 'Таран', b: 'Бултых' },
    time: TIME, elimination: false, showScores: true,
    maps: MAP_LIST.map(function (id) { return { id: id, name: MAPS[id].name }; }),

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.65 : G.level;
      var mapId = MAPS[G.map] ? G.map : 'sink', MAP = MAPS[mapId];
      var N = G.players.length;
      var Z = N <= 2 ? 0.8 : N <= 4 ? 0.95 : N <= 6 ? 1.12 : 1.24;
      var HX = MAP.hx * Z, HZ = MAP.hz * Z, CR = Math.min(MAP.cr * Z, HZ - 0.05);
      var own = [];
      function keep(x) { own.push(x); return x; }

      var S = K.scene({ size: HX + 5, mapSize: 1024, fog: false, fov: 36 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);

      /* ---------------- кухня вокруг ---------------- */
      var TOP = 1.15, FLOOR = -2.4;
      function rrPath(s, a, b, r, hole) {
        var p = hole ? new THREE.Path() : new THREE.Shape();
        p.moveTo(-a + r, -b); p.lineTo(a - r, -b); p.absarc(a - r, -b + r, r, -PI / 2, 0, false);
        p.lineTo(a, b - r); p.absarc(a - r, b - r, r, 0, PI / 2, false);
        p.lineTo(-a + r, b); p.absarc(-a + r, b - r, r, PI / 2, PI, false);
        p.lineTo(-a, -b + r); p.absarc(-a + r, -b + r, r, PI, PI * 1.5, false);
        return p;
      }
      (function () {
        // столешница с вырезом
        var c = document.createElement('canvas'); c.width = c.height = 512;
        var x = c.getContext('2d'), i;
        if (mapId === 'soup') {
          x.fillStyle = '#FFF6EA'; x.fillRect(0, 0, 512, 512); x.fillStyle = 'rgba(215,38,61,0.45)';
          for (i = 0; i < 8; i += 2) { x.fillRect(i * 64, 0, 64, 512); x.fillRect(0, i * 64, 512, 64); }
        } else if (mapId === 'foam') {
          x.fillStyle = '#F6E6CB'; x.fillRect(0, 0, 512, 512);
          for (i = 0; i < 16; i++) { if (((i % 4) + (i / 4 | 0)) % 2) { x.fillStyle = '#9ED8D0'; x.fillRect((i % 4) * 128, (i / 4 | 0) * 128, 128, 128); } }
          x.strokeStyle = 'rgba(43,26,61,0.25)'; x.lineWidth = 4; for (i = 0; i <= 4; i++) { x.strokeRect(i * 128, -4, 0.1, 520); x.strokeRect(-4, i * 128, 520, 0.1); }
        } else {
          x.fillStyle = '#E2AE72'; x.fillRect(0, 0, 512, 512);
          for (i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#D89F63' : '#E9B87E'; x.fillRect(0, i * 64, 512, 62); x.fillStyle = 'rgba(122,70,36,0.55)'; x.fillRect(0, i * 64 + 62, 512, 2); x.fillRect((i * 197) % 512, i * 64, 3, 62); }
          x.strokeStyle = 'rgba(122,70,36,0.25)'; x.lineWidth = 2;
          for (i = 0; i < 60; i++) { var sx = Math.random() * 512, sy = Math.random() * 512; x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + 30, sy - 4, sx + 70, sy + 1); x.stroke(); }
        }
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
        t.repeat.set(1 / 9, 1 / 9);
        var sh = rrPath(null, HX + 16, HZ + 8, 1);
        sh.holes.push(rrPath(null, HX + 0.5, HZ + 0.5, CR + 0.5, true));
        var m = new THREE.Mesh(new THREE.ShapeGeometry(sh, 9), K.lit({ map: t, roughness: 0.75 }));
        m.rotation.x = -PI / 2; m.position.y = TOP - 0.45; m.receiveShadow = true; scene.add(m);
        // стенка мойки / борт таза / край тарелки
        function ring(out, inn, depth, y, col) {
          var s = rrPath(null, HX + out, HZ + out, CR + out);
          s.holes.push(rrPath(null, HX + inn, HZ + inn, CR + inn, true));
          var g = new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 1, curveSegments: 9 });
          g.rotateX(-PI / 2); g.translate(0, y, 0);
          return P(g, col, [0, 0, 0]);
        }
        var parts = [ring(0.85, 0.14, TOP - FLOOR - 0.3, FLOOR, MAP.wall), ring(1.05, 0.55, 0.22, TOP - 0.12, MAP.lip)];
        scene.add(K.build(parts, { shiny: true, outline: 0.06 }));
      })();

      // стена кухни с плиткой и предметы на столешнице
      (function () {
        var c = document.createElement('canvas'); c.width = c.height = 256;
        var x = c.getContext('2d'), i, j;
        x.fillStyle = '#FFF1D6'; x.fillRect(0, 0, 256, 256);
        for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { x.fillStyle = (i + j) % 3 === 0 ? '#FFD9B0' : '#FFF8E7'; x.fillRect(i * 64 + 3, j * 64 + 3, 58, 58); x.fillStyle = 'rgba(255,255,255,0.7)'; x.fillRect(i * 64 + 9, j * 64 + 9, 24, 5); }
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set((HX + 16) * 2 / 8, 2);
        var w = new THREE.Mesh(new THREE.PlaneGeometry((HX + 16) * 2, 16), K.lit({ map: t, roughness: 0.9 }));
        w.position.set(0, TOP + 7.5, -HZ - 6.4); scene.add(w);
        var parts = [], bx = HX + 3.6, y = TOP - 0.45;
        // губка
        parts.push(P(K.rbox(2.8, 0.9, 1.8, 0.3, 3), '#FFD23F', [-bx, y + 0.45, HZ * 0.45], [0, 0.35, 0]));
        parts.push(P(K.rbox(2.8, 0.34, 1.8, 0.14, 2), '#3BB273', [-bx, y + 1.0, HZ * 0.45], [0, 0.35, 0]));
        // бутылка средства
        parts.push(P(new THREE.CylinderGeometry(0.95, 1.1, 3.0, 20), '#8EDB4F', [-bx, y + 1.5, -HZ * 0.45]));
        parts.push(P(new THREE.CylinderGeometry(0.97, 1.0, 1.1, 20), '#FFF8E7', [-bx, y + 1.4, -HZ * 0.45]));
        parts.push(P(new THREE.CylinderGeometry(0.34, 0.6, 0.8, 14), '#8EDB4F', [-bx, y + 3.35, -HZ * 0.45]));
        parts.push(P(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 14), '#FF4F79', [-bx, y + 3.95, -HZ * 0.45]));
        // стопка тарелок
        for (i = 0; i < 4; i++) { parts.push(P(new THREE.CylinderGeometry(1.9, 1.4, 0.24, 30), i % 2 ? '#FFFFFF' : '#FF9DB0', [bx + 0.2, y + 0.14 + i * 0.28, -HZ * 0.4])); }
        // кружка
        parts.push(P(new THREE.CylinderGeometry(1.0, 0.85, 1.9, 22), '#FF6F91', [bx, y + 0.95, HZ * 0.4]));
        parts.push(P(new THREE.TorusGeometry(0.55, 0.16, 8, 18), '#FF6F91', [bx + 1.1, y + 1.0, HZ * 0.4]));
        parts.push(P(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 22), '#7A3B2E', [bx, y + 1.9, HZ * 0.4]));
        // лимоны и морковка у стены
        parts.push(P(new THREE.SphereGeometry(0.75, 16, 12), '#FFE14D', [-HX * 0.62, y + 0.6, -HZ - 3.0], null, [1.3, 1, 1]));
        parts.push(P(new THREE.SphereGeometry(0.75, 16, 12), '#FFC93C', [-HX * 0.62 + 1.7, y + 0.6, -HZ - 3.4], null, [1.2, 1, 1]));
        parts.push(P(new THREE.ConeGeometry(0.55, 3.2, 12), '#FF8A3D', [HX * 0.55, y + 0.5, -HZ - 3.2], [0, 0, -PI / 2]));
        parts.push(P(new THREE.ConeGeometry(0.4, 1.1, 6), '#3BB273', [HX * 0.55 - 2.0, y + 0.5, -HZ - 3.2], [0, 0, PI / 2]));
        for (i = 0; i < 3; i++) parts.push(P(new THREE.CylinderGeometry(0.75, 0.75, 1.9 - i * 0.25, 18), ['#4D6BFE', '#2EC4B6', '#D7263D'][i], [HX * 0.55 + 4 - i * 1.8 - 9.5 * Z, y + 1 - i * 0.12, -HZ - 4.6]));
        scene.add(K.build(parts, { shiny: true, outline: 0.06 }));
      })();

      // кран
      var SPOUT = new V3(0, 5.0, -HZ + 1.5);
      (function () {
        var pts = [[0, TOP - 0.4, -HZ - 2.2], [0, 4.6, -HZ - 2.2], [0, 6.2, -HZ - 1.1], [0, 6.2, -HZ + 0.6], [0, 5.3, -HZ + 1.5]]
          .map(function (p) { return new V3(p[0], p[1], p[2]); });
        var parts = [P(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.55, 12, false), '#D9E2EA', [0, 0, 0])];
        parts.push(P(new THREE.CylinderGeometry(1.0, 1.2, 0.7, 20), '#B9C6D2', [0, TOP - 0.1, -HZ - 2.2]));
        parts.push(P(new THREE.CylinderGeometry(0.68, 0.68, 0.55, 16), '#B9C6D2', [0, 5.2, -HZ + 1.52]));
        [-1, 1].forEach(function (s) {
          parts.push(P(new THREE.CylinderGeometry(0.5, 0.65, 0.9, 16), '#D9E2EA', [s * 2.4, TOP, -HZ - 2.2]));
          parts.push(P(K.rbox(1.7, 0.34, 0.45, 0.14, 2), s < 0 ? '#D7263D' : '#4D6BFE', [s * 2.4, TOP + 0.75, -HZ - 2.2]));
          parts.push(P(K.rbox(0.45, 0.34, 1.7, 0.14, 2), s < 0 ? '#D7263D' : '#4D6BFE', [s * 2.4, TOP + 0.76, -HZ - 2.2]));
        });
        scene.add(K.build(parts, { shiny: true, outline: 0.06 }));
      })();

      /* ---------------- вода ---------------- */
      var level = 0, wt = 0, vortex = 0, rings = [], RN = 6, ri;
      for (ri = 0; ri < RN; ri++) rings.push({ x: 0, z: 0, t: 9 });
      var U = {
        uT: { value: 0 }, uL: { value: 0 }, uV: { value: 0 }, uJet: { value: new THREE.Vector3(0, 0, 0) },
        uR: { value: rings.map(function () { return new THREE.Vector3(0, 0, 9); }) },
        uH: { value: new THREE.Vector3(HX - CR, HZ - CR, CR) },
        uA: { value: new THREE.Color(MAP.water) }, uB: { value: new THREE.Color(MAP.deep) },
        uF: { value: new THREE.Color(mapId === 'soup' ? '#FFD98A' : '#E9FBFF') },
      };
      var waterMat = keep(new THREE.ShaderMaterial({
        uniforms: U,
        vertexShader: [
          'uniform float uT, uL, uV; uniform vec3 uR[6];',
          'varying vec2 vP; varying float vH; varying float vRing;',
          'void main() {',
          '  vec3 p = position; vec2 q = p.xz;',
          '  float h = 0.11 * sin(q.x * 0.55 + uT * 2.1) + 0.09 * sin(q.y * 0.8 - uT * 1.7) + 0.05 * sin((q.x + q.y) * 1.3 + uT * 3.0);',
          '  float ring = 0.0;',
          '  for (int i = 0; i < 6; i++) { float age = uR[i].z; if (age < 0.8) { float d = distance(q, uR[i].xy) - age * 8.0; ring += exp(-d * d * 2.2) * (1.0 - age / 0.8); } }',
          '  h += ring * 0.45;',
          '  h -= uV * 1.5 * exp(-dot(q, q) / 14.0);',
          '  p.y = uL + h; vP = q; vH = h; vRing = ring;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
          '}'].join('\n'),
        fragmentShader: [
          'uniform float uT, uV; uniform vec3 uH, uJet, uA, uB, uF;',
          'varying vec2 vP; varying float vH; varying float vRing;',
          'void main() {',
          '  vec2 q = abs(vP) - uH.xy;',
          '  float edge = uH.z - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);',   // расстояние до борта
          '  float wx = vP.x + 0.6 * sin(vP.y * 0.7 + uT), wy = vP.y + 0.6 * sin(vP.x * 0.5 - uT * 0.8);',
          '  float n = sin(wx * 1.15 + uT * 0.6) * sin(wy * 1.7 - uT * 0.9);',
          '  vec3 c = mix(uB, uA, smoothstep(0.0, 3.2, edge) * 0.35 + 0.45 + vH * 1.6);',
          '  c = mix(c, uB, smoothstep(0.55, 0.62, -n) * 0.35);',
          '  c = mix(c, uF, smoothstep(0.82, 0.86, n) * 0.55);',   // мультяшные блики
          '  float scal = 0.55 + 0.16 * sin((vP.x + vP.y) * 2.4 + uT * 2.0) + 0.1 * sin((vP.x - vP.y) * 4.1 - uT * 3.0);',
          '  c = mix(c, uF, 1.0 - smoothstep(scal, scal + 0.06, edge));',
          '  c = mix(c, uF, smoothstep(0.35, 0.55, vRing));',
          '  float r = length(vP);',
          '  if (uV > 0.01) {',
          '    float a = atan(vP.y, vP.x);',
          '    float s = sin(a * 3.0 + r * 0.9 - uT * 7.0);',
          '    c = mix(c, uF, smoothstep(0.75, 0.85, s) * uV * (1.0 - smoothstep(6.0, 13.0, r)) * 0.85);',
          '    c = mix(c, uB * 0.55, uV * (1.0 - smoothstep(0.5, 4.0, r)));',
          '    c = mix(c, vec3(0.13, 0.08, 0.2), uV * (1.0 - smoothstep(1.3, 1.6, r)));',
          '  }',
          '  if (uJet.z > 0.01) {',
          '    float d = distance(vP, uJet.xy);',
          '    float f = smoothstep(0.55, 0.8, sin(d * 3.6 - uT * 14.0)) * (1.0 - smoothstep(2.0, 5.0, d));',
          '    c = mix(c, uF, max(f, 1.0 - smoothstep(1.1, 1.4, d)) * uJet.z);',
          '  }',
          '  gl_FragColor = vec4(c, 1.0);',
          '}'].join('\n'),
      }));
      // ShaderMaterial пишет цвет как есть: держим sRGB
      U.uA.value.setStyle(MAP.water); U.uB.value.setStyle(MAP.deep);
      var waterGeo = new THREE.PlaneGeometry((HX + 0.35) * 2, (HZ + 0.35) * 2, 60, 36);
      waterGeo.rotateX(-PI / 2);
      (function () {   // подрезаем сетку по скруглённому борту
        var p = waterGeo.attributes.position, i, a = HX - CR, b = HZ - CR, lim = CR + 0.3;
        for (i = 0; i < p.count; i++) {
          var x = p.getX(i), z = p.getZ(i), cx = clamp(x, -a, a), cz = clamp(z, -b, b), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
          if (d > lim) p.setXYZ(i, cx + dx / d * lim, 0, cz + dz / d * lim);
        }
      })();
      var water = new THREE.Mesh(waterGeo, waterMat); water.frustumCulled = false; scene.add(water);

      function surf(x, z) {
        var h = 0.11 * Math.sin(x * 0.55 + wt * 2.1) + 0.09 * Math.sin(z * 0.8 - wt * 1.7) + 0.05 * Math.sin((x + z) * 1.3 + wt * 3.0);
        for (var i = 0; i < RN; i++) { var r = rings[i]; if (r.t < 0.8) { var d = Math.hypot(x - r.x, z - r.z) - r.t * 8; h += Math.exp(-d * d * 2.2) * (1 - r.t / 0.8) * 0.45; } }
        h -= vortex * 1.5 * Math.exp(-(x * x + z * z) / 14);
        return level + h;
      }
      var ringI = 0;
      function addRing(x, z) { var r = rings[ringI]; ringI = (ringI + 1) % RN; r.x = x; r.z = z; r.t = 0; }

      /* ---------------- пробка / ложка в супе ---------------- */
      var plug = MAP.soup
        ? K.build([P(new THREE.CylinderGeometry(0.22, 0.22, 5.5, 10), '#D9E2EA', [0, 3.2, 0], [0, 0, 0.35]), P(new THREE.SphereGeometry(1, 18, 12), '#E8EEF3', [1.0, 0.45, 0], [0, 0, 0.35], [0.95, 0.4, 0.75])], { shiny: true, outline: 0.06 })
        : K.build([P(new THREE.CylinderGeometry(1.0, 0.8, 0.6, 22), '#D7263D', [0, 0.1, 0]), P(new THREE.CylinderGeometry(1.15, 1.15, 0.2, 22), '#FF6F91', [0, 0.45, 0]), P(new THREE.TorusGeometry(0.45, 0.13, 8, 20), '#D9E2EA', [0, 1.0, 0])], { shiny: true, outline: 0.06 });
      scene.add(plug);
      if (MAP.soup) plug.visible = false;

      /* ---------------- препятствия-фрикадельки ---------------- */
      var islands = [];
      if (MAP.soup) {
        var spots = N <= 2 ? [[-0.42, 0.05], [0.42, -0.05]] : [[-0.46, -0.42], [0.46, 0.42], [0.48, -0.4], [-0.48, 0.4]];
        var mparts = [];
        spots.forEach(function (s, i) {
          var x = s[0] * HX, z = s[1] * HZ;
          islands.push({ x: x, z: z, r: 1.45 });
          mparts.push(P(new THREE.SphereGeometry(1.5, 22, 16), '#9C4F2E', [x, 0.25, z], null, [1, 0.85, 1]));
          for (var j = 0; j < 9; j++) { var a = j * 2.4 + i, rr = 0.35 + (j % 3) * 0.35; mparts.push(P(new THREE.SphereGeometry(0.2, 8, 6), j % 3 === 0 ? '#3BB273' : '#7A3A22', [x + Math.cos(a) * rr, 0.25 + 1.25 * Math.sqrt(Math.max(0.05, 1 - rr * rr / 2.25)), z + Math.sin(a) * rr], null, [1, 0.6, 1])); }
        });
        // лапша и кружочки морковки по краям
        for (var ni = 0; ni < 7; ni++) {
          var na = ni / 7 * TAU + 0.3, nx = Math.cos(na) * HX * 0.83, nz = Math.sin(na) * HZ * 0.8;
          mparts.push(P(new THREE.TorusGeometry(0.75, 0.13, 6, 18, PI * 1.35), '#FFE08A', [nx, 0.06, nz], [PI / 2, 0, na * 2]));
          mparts.push(P(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 14), '#FF8A3D', [nx * 0.9 + 1, 0.06, nz * 0.92]));
        }
        scene.add(K.build(mparts, { shiny: true, outline: 0.06 }));
      }

      /* ---------------- пена ---------------- */
      var foams = [], foamMesh = null, FN = 0;
      if (MAP.foam) {
        var clusters = N <= 2 ? 5 : N <= 4 ? 7 : 9, ci, fj;
        for (ci = 0; ci < clusters; ci++) {
          var fa = ci / clusters * TAU + rnd(-0.3, 0.3), fr = rnd(0.3, 0.75), fcx = Math.cos(fa) * HX * fr, fcz = Math.sin(fa) * HZ * fr;
          for (fj = 0; fj < 9; fj++) {
            var oa = fj * 2.4, od = fj ? 0.55 + (fj % 3) * 0.55 : 0;
            foams.push({ hx: fcx + Math.cos(oa) * od, hz: fcz + Math.sin(oa) * od, x: 0, z: 0, vx: 0, vz: 0, s: rnd(0.75, 1.15) * (fj ? 0.9 : 1.2), ph: rnd(0, 6), ci: ci });
          }
        }
        FN = foams.length;
        foams.forEach(function (f) { f.x = f.hx; f.z = f.hz; });
        foamMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), keep(K.lit({ color: K.color('#FFFFFF'), roughness: 0.35, emissive: K.color('#8FB8C8'), emissiveIntensity: 0.25 })), FN);
        keep(foamMesh.geometry); foamMesh.frustumCulled = false; scene.add(foamMesh);
      }

      /* ---------------- рыбки ---------------- */
      var FMAX = 220;
      var fishProto = K.build([
        P(new THREE.SphereGeometry(0.46, 9, 7), '#FFFFFF', [0.08, 0, 0], null, [1.2, 0.62, 0.78]),
        P(new THREE.ConeGeometry(0.34, 0.45, 4), '#FFFFFF', [-0.62, 0, 0], [0, 0, -PI / 2], [1, 1, 0.55]),
        P(new THREE.SphereGeometry(0.085, 5, 3), '#2B1A3D', [0.38, 0.19, 0.2]),
        P(new THREE.SphereGeometry(0.085, 5, 3), '#2B1A3D', [0.38, 0.19, -0.2]),
      ], { outline: 0.01 });
      var fishGeo = keep(fishProto.geometry), fishOl = keep(fishGeo.clone());
      (function () {
        var p = fishOl.attributes.position, n = fishGeo.attributes.onormal, i;
        for (i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.075, p.getY(i) + n.getY(i) * 0.075, p.getZ(i) + n.getZ(i) * 0.075);
      })();
      var fishM = new THREE.InstancedMesh(fishGeo, keep(K.lit({ vertexColors: true, roughness: 0.25, emissive: K.color('#444444'), emissiveIntensity: 0.35 })), FMAX);
      var fishO = new THREE.InstancedMesh(fishOl, keep(new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), side: THREE.BackSide, toneMapped: false })), FMAX);
      fishO.instanceMatrix = fishM.instanceMatrix;
      fishM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      fishM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FMAX * 3), 3);
      fishM.frustumCulled = fishO.frustumCulled = false; scene.add(fishM, fishO);
      var fishCols = FISH_COL.map(function (c) { return K.color(c); }), goldCol = K.color('#FFD000');
      var fish = [];   // свободные рыбки: в воде или летят

      /* ---------------- кораблики, кольца, следы ---------------- */
      function boatMesh(p, i) {
        var col = p.color, cup = i % 2 === 1, parts = [];
        var prof = cup ? [[0, 0], [0.95, 0], [1.15, 0.2], [1.34, 1.15], [1.4, 1.3], [1.2, 1.3], [1.05, 0.45], [0, 0.4]]
          : [[0, 0], [0.8, 0], [1.3, 0.3], [1.56, 0.85], [1.62, 1.05], [1.4, 1.05], [1.15, 0.5], [0, 0.4]];
        var top = cup ? 1.15 : 0.9;
        parts.push(P(new THREE.LatheGeometry(prof.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), 20), function (j, x, y, z) { return Math.sqrt(x * x + z * z) > 1.0 && y > top ? '#FFF8E7' : col; }, [0, 0, 0]));
        parts.push(P(new THREE.TorusGeometry(cup ? 1.27 : 1.42, 0.09, 4, 22), '#FFF8E7', [0, cup ? 0.72 : 0.52, 0], [PI / 2, 0, 0]));
        if (cup) parts.push(P(new THREE.TorusGeometry(0.48, 0.15, 8, 18), col, [1.55, 0.78, 0]));
        // мачта-ложка и парус-салфетка — позади желейки
        parts.push(P(new THREE.CylinderGeometry(0.09, 0.11, 2.9, 8), '#D9E2EA', [0, 2.0, -1.12]));
        parts.push(P(new THREE.SphereGeometry(0.34, 12, 8), '#E8EEF3', [0, 3.65, -1.12], null, [0.8, 1.15, 0.35]));
        var sail = new THREE.BoxGeometry(1.9, 1.25, 0.07, 6, 3, 1), sp = sail.attributes.position, v;
        for (v = 0; v < sp.count; v++) { var sx = sp.getX(v), sy = sp.getY(v); sp.setZ(v, sp.getZ(v) - (1 - sx * sx / 0.95) * 0.3 + Math.abs(sy) * 0.05); }
        sail.computeVertexNormals();
        parts.push(P(sail, function (j, x, y) { var ly = y - 2.55; return Math.abs(ly) < 0.18 || Math.abs(x) > 0.82 ? col : '#FFFFFF'; }, [0, 2.55, -0.78]));
        var m = K.build(parts, { shiny: true, outline: 0.07, cast: false });
        return m;
      }
      var ringG = new THREE.RingGeometry(1.78, 2.22, 24); ringG.rotateX(-PI / 2);
      var ringMat = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
      var iRing = new THREE.InstancedMesh(ringG, ringMat, Math.max(1, N)); iRing.frustumCulled = false;
      iRing.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      G.players.forEach(function (p, i) { iRing.setColorAt(i, K.color(p.color)); });
      var ringDG = new THREE.RingGeometry(1.64, 2.36, 24); ringDG.rotateX(-PI / 2); ringDG.translate(0, -0.04, 0);
      var iRingD = new THREE.InstancedMesh(ringDG, keep(new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), toneMapped: false })), Math.max(1, N));
      iRingD.instanceMatrix = iRing.instanceMatrix; iRingD.frustumCulled = false;
      scene.add(iRing, iRingD);
      var WN = 90, wake = [], wakeI = 0;
      var wakeG = new THREE.CircleGeometry(1, 9); wakeG.rotateX(-PI / 2);
      var iWake = new THREE.InstancedMesh(wakeG, keep(new THREE.MeshBasicMaterial({ color: K.color(mapId === 'soup' ? '#FFE6A8' : '#EAFBFF'), toneMapped: false })), WN);
      iWake.frustumCulled = false; iWake.count = 0; iWake.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(iWake);
      for (ri = 0; ri < WN; ri++) wake.push({ x: 0, z: 0, s: 0, t: 9 });

      /* ---------------- перчинки ---------------- */
      var PEP = N <= 2 ? 2 : N <= 4 ? 3 : 4, peppers = [];
      function pepperMesh() {
        var m = K.build([
          P(new THREE.SphereGeometry(0.62, 14, 10), '#E5283E', [0, 0.35, 0], null, [1, 1.05, 1]),
          P(new THREE.ConeGeometry(0.42, 0.9, 12), '#E5283E', [0.55, 0.45, 0], [0, 0, -PI / 2 + 0.45]),
          P(new THREE.CylinderGeometry(0.11, 0.16, 0.5, 8), '#3BB273', [-0.1, 1.1, 0], [0, 0, 0.4]),
          P(new THREE.SphereGeometry(0.15, 8, 6), '#FFFFFF', [-0.22, 0.52, 0.56]), P(new THREE.SphereGeometry(0.15, 8, 6), '#FFFFFF', [0.22, 0.52, 0.56]),
          P(new THREE.SphereGeometry(0.075, 6, 5), '#2B1A3D', [-0.2, 0.5, 0.7]), P(new THREE.SphereGeometry(0.075, 6, 5), '#2B1A3D', [0.2, 0.5, 0.7]),
          P(K.rbox(0.34, 0.07, 0.07, 0.03, 1), '#2B1A3D', [-0.23, 0.74, 0.62], [0, 0, -0.45]), P(K.rbox(0.34, 0.07, 0.07, 0.03, 1), '#2B1A3D', [0.23, 0.74, 0.62], [0, 0, 0.45]),
        ], { shiny: true, outline: 0.07, cast: false });
        scene.add(m); return m;
      }

      /* ---------------- струя ---------------- */
      var stripeTex = (function () {
        var c = document.createElement('canvas'); c.width = 64; c.height = 128;
        var x = c.getContext('2d'); x.fillStyle = '#8FDDF2'; x.fillRect(0, 0, 64, 128);
        x.fillStyle = '#FFFFFF'; for (var i = 0; i < 14; i++) x.fillRect((i * 23) % 60, (i * 37) % 128, 5, 34);
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
        return t;
      })();
      var stream = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.75, 1, 12, 1, true), keep(new THREE.MeshBasicMaterial({ map: stripeTex, toneMapped: false })));
      keep(stream.geometry); stream.visible = false; scene.add(stream);

      var fx = K.fx(scene, { groundAt: surf, max: 160 });

      /* ---------------- камера ---------------- */
      var PITCH = 0.98, camC = new V3(0, 0, 0.1), cam = { dist: 40, trauma: 0 };
      function camUpdate(dt) {
        var tf = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9;
        cam.dist = Math.max((HX + 3.0) / (tf * asp), (HZ * 0.86 + 3.35) / (tf * Math.min(1, asp / (16 / 9))));
        camera.position.set(0, Math.sin(PITCH) * cam.dist, camC.z + Math.cos(PITCH) * cam.dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.5, t = performance.now() / 1000;
          camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * s * 0.5;
          camera.position.z += (Math.sin(t * 59 + 1) + Math.sin(t * 37)) * s * 0.5;
          cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        }
        camera.lookAt(camC);
      }

      /* ---------------- служебное ---------------- */
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p3 = new V3(), _s3 = new V3(), _v = new V3();
      var UP = new V3(0, 1, 0);
      var lastStatus = '', statusT = 0, sndT = 0, over = false, celebT = 0, greeted = false, order = null;
      var dbg = G.sinkDbg = { rams: 0, flips: 0, splashes: 0, peppers: 0, sucked: 0, got: 0, spilled: 0, gold: 0, plug: 0, jets: 0 };
      function setStatus(s, dur) { if (s !== lastStatus) { G.status(s); lastStatus = s; } statusT = dur || 0; }
      function popAt(text, x, y, z, col) { var pr = T3.project(_v.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function say(p, s, t) { p.data.emo = s; p.data.emoT = t || 1.1; }
      function snd(n, o) { if (sndT > 0) return; sndT = 0.07; G.sfx(n, o); }

      var wn = { x: 0, z: 0 };
      function wall(o, rad) {
        var cx = clamp(o.x, -HX + CR, HX - CR), cz = clamp(o.z, -HZ + CR, HZ - CR);
        var dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz), lim = Math.max(0, CR - rad);
        if (d <= lim || d < 1e-6) return false;
        wn.x = dx / d; wn.z = dz / d; o.x = cx + wn.x * lim; o.z = cz + wn.z * lim;
        return true;
      }
      function inside(x, z, rad) { var o = { x: x, z: z }; wall(o, rad); return o; }
      function freeSpot(rad) {
        var x, z, i, j;
        for (i = 0; i < 24; i++) {
          x = rnd(-HX + rad, HX - rad); z = rnd(-HZ + rad, HZ - rad);
          var o = inside(x, z, rad); x = o.x; z = o.z;
          var ok = x * x + z * z > 8;
          for (j = 0; ok && j < islands.length; j++) if (Math.hypot(x - islands[j].x, z - islands[j].z) < islands[j].r + rad + 0.4) ok = false;
          for (j = 0; ok && j < G.players.length; j++) { var b = G.players[j].data.b; if (b && Math.hypot(x - b.x, z - b.z) < 3.5) ok = false; }
          if (ok) break;
        }
        return { x: x, z: z };
      }

      /* ---------------- рыбки: появление, потери, сбор ---------------- */
      function addFish(x, z, o) {
        if (fish.length >= 110) return null;
        o = o || {};
        var f = { x: x, z: z, y: o.y == null ? 0 : o.y, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, air: !!o.air, yaw: rnd(0, TAU), c: (Math.random() * fishCols.length) | 0,
          gold: !!o.gold, born: o.air ? 1 : 0, ban: o.ban || null, banT: o.ban ? 1.1 : 0, ph: rnd(0, 6) };
        fish.push(f); return f;
      }
      function spill(p, n, away) {
        var d = p.data, b = d.b;
        n = Math.min(n, d.cargo);
        if (n <= 0) return 0;
        d.cargo -= n; dbg.spilled += n;
        for (var i = 0; i < n; i++) {
          var a = Math.random() * TAU, s = rnd(4, 8);
          addFish(b.x, b.z, { air: true, y: 1.8, vx: Math.cos(a) * s + (away ? away.x * 3 : 0), vz: Math.sin(a) * s + (away ? away.z * 3 : 0), vy: rnd(5, 9), ban: p });
        }
        popAt('−' + n + ' ' + plural(n, 'рыбка', 'рыбки', 'рыбок'), b.x, 3.4, b.z, '#D7263D');
        return n;
      }
      function capsize(p, nx, nz, part, force, why) {
        var d = p.data, b = d.b;
        if (d.sink > 0 || d.inv > 0) return false;
        d.cap = 1.15; d.inv = 2.4; d.dash = 0; d.capDir = nx >= 0 ? 1 : -1; dbg.flips++;
        b.vx = nx * force; b.vz = nz * force;
        spill(p, Math.max(3, Math.ceil(d.cargo * part)), { x: nx, z: nz });
        d.J.hit(0.9, nx, nz); say(p, pick(why || LINES.flip), 1.4);
        fx.burst('drops', { x: b.x, y: surf(b.x, b.z) + 0.3, z: b.z }, { color: MAP.soup ? '#FFC04D' : '#BFF0FF', n: 14, power: 0.8 });
        fx.burst('stars', { x: b.x, y: 2.8, z: b.z }, { n: 5, power: 0.5 });
        addRing(b.x, b.z); G.sfx('splat', { vol: 0.5, pitch: 0.9 }); G.sfx('wobble', { vol: 0.4 }); G.buzz(p, 220);
        cam.trauma = Math.min(1, cam.trauma + 0.3);
        return true;
      }

      function dash(p) {
        var d = p.data, b = d.b, inp = p.inp, l = Math.hypot(inp.x, inp.y);
        var fxx = l > 0.25 ? inp.x / l : Math.sin(d.head), fz = l > 0.25 ? inp.y / l : Math.cos(d.head);
        d.head = Math.atan2(fxx, fz);
        var sp = 16.5 - d.cargo * 0.22;
        b.vx = fxx * sp; b.vz = fz * sp; d.dash = 0.36; d.cd = DASH_CD; dbg.rams++;
        d.J.poke(-fxx, -fz, 0.5);
        fx.burst('drops', { x: b.x - fxx, y: surf(b.x, b.z) + 0.2, z: b.z - fz }, { color: MAP.soup ? '#FFC04D' : '#BFF0FF', n: 8, power: 0.4, dir: { x: -fxx, z: -fz } });
        G.sfx('whoosh', { vol: 0.4, pitch: 1.1 });
      }
      function splash(p) {
        var d = p.data, b = d.b;
        d.scd = SPLASH_CD; d.hop = 0.45; dbg.splashes++;
        addRing(b.x, b.z);
        fx.burst('ring', { x: b.x, y: 0, z: b.z }, { color: p.color, radius: SPLASH_R * 0.9, power: 0.6 });
        fx.burst('drops', { x: b.x, y: surf(b.x, b.z) + 0.3, z: b.z }, { color: MAP.soup ? '#FFC04D' : '#BFF0FF', n: 16, power: 0.6 });
        G.sfx('plop', { vol: 0.6, pitch: 0.8 }); G.sfx('splat', { vol: 0.25, pitch: 1.5 }); G.buzz(p, 60);
        G.players.forEach(function (q) {
          var e = q.data; if (q === p || e.sink > 0) return;
          var dx = e.b.x - b.x, dz = e.b.z - b.z, l = Math.hypot(dx, dz);
          if (l > SPLASH_R || l < 0.01) return;
          var k = 13 * (1 - l / SPLASH_R * 0.55);
          e.b.vx += dx / l * k; e.b.vz += dz / l * k; e.J.poke(dx / l, dz / l, 0.6);
          if (e.dash > 0) { e.dash = 0; say(q, 'Сбили!', 0.9); }
          if (e.inv <= 0 && l < SPLASH_R * 0.7) spill(q, 1, { x: dx / l, z: dz / l });
          G.buzz(q, 90);
        });
        var i, l2, dx2, dz2;
        for (i = 0; i < peppers.length; i++) { var m = peppers[i]; dx2 = m.x - b.x; dz2 = m.z - b.z; l2 = Math.hypot(dx2, dz2); if (l2 < SPLASH_R + 0.5 && l2 > 0.01 && !m.off) { m.vx += dx2 / l2 * 13; m.vz += dz2 / l2 * 13; m.arm = 0; } }
        for (i = 0; i < foams.length; i++) { var f = foams[i]; dx2 = f.x - b.x; dz2 = f.z - b.z; l2 = Math.hypot(dx2, dz2); if (l2 < SPLASH_R && l2 > 0.01) { f.vx += dx2 / l2 * 9; f.vz += dz2 / l2 * 9; } }
      }

      /* ---------------- события: кран, пробка ---------------- */
      var jet = { on: 0, t: 0, x: 0, z: 0, drop: 0, k: 0, x0: 0, x1: 0, z0: 0, z1: 0, goldT: 0 };
      var JETS = [11, 29, 60], jetN = 0, PLUG_AT = 41, plugT = -1, plugDone = false;
      function startJet() {
        var s = Math.random() < 0.5 ? -1 : 1;
        jet.on = 7; jet.t = 0; jet.k = 0; jet.x0 = s * HX * 0.62; jet.x1 = -jet.x0; jet.z0 = rnd(-HZ * 0.35, HZ * 0.45); jet.z1 = rnd(-HZ * 0.35, HZ * 0.45);
        jet.drop = 0.4; jet.goldT = rnd(2, 4.5); dbg.jets++;
        setStatus('Кран открыт! Из струи сыплются рыбки', 2.6); G.sfx('sizzle', { vol: 0.6, pitch: 0.7 });
      }
      function updateEvents(dt) {
        if (jetN < JETS.length && G.time >= JETS[jetN]) { jetN++; startJet(); }
        if (!plugDone && plugT < 0 && G.time >= PLUG_AT) { plugT = 0; dbg.plug++; setStatus(MAP.soup ? 'Суп мешают! Прочь от середины!' : 'Пробку выдернули! Прочь от середины!', 3.5); G.sfx('whistle', { vol: 0.6, pitch: 0.8 }); }
        if (plugT >= 0 && !plugDone) {
          plugT += dt;
          var t = plugT;
          vortex = t < 1.6 ? 0 : t < 3 ? (t - 1.6) / 1.4 : t < 9 ? 1 : Math.max(0, 1 - (t - 9) / 1.2);
          level = -0.9 * (t < 1.6 ? 0 : t < 5 ? (t - 1.6) / 3.4 : t < 9 ? 1 : Math.max(0, 1 - (t - 9) / 4));
          if (t - dt < 1.6 && t >= 1.6) { G.sfx('slurp', { vol: 0.9, pitch: 0.7 }); cam.trauma = 0.8; G.shake(9); }
          if (t > 2 && t < 9 && Math.random() < dt * 2.2) G.sfx('slurp', { vol: 0.3, pitch: rnd(0.6, 1.1) });
          if (t > 13) { plugDone = true; vortex = 0; level = 0; }
        }
        // пробка
        if (MAP.soup) {
          plug.visible = plugT >= 0 && !plugDone && plugT < 10.5;
          if (plug.visible) {
            var sa = plugT * (plugT < 1.6 ? 2 : 6), up = plugT < 1 ? (1 - plugT) * 8 : plugT > 9.2 ? (plugT - 9.2) * 8 : 0;
            plug.position.set(Math.cos(sa) * 1.1, level - 0.6 + up, Math.sin(sa) * 1.1); plug.rotation.y = -sa;
          }
        } else if (plugT < 0 || plugDone) {
          plug.visible = true; plug.position.set(0, surf(0, 0) - 0.15, 0); plug.rotation.set(0, 0, 0);
        } else if (plugT < 1.6) {
          plug.position.set(Math.sin(plugT * 40) * 0.2 * (1 + plugT), surf(0, 0) - 0.15 + (plugT > 1.2 ? (plugT - 1.2) * 6 : 0), 0);
        } else if (plugT < 3) {
          var u = (plugT - 1.6) / 1.4; plug.visible = true; plug.position.set(u * (HX + 4), 2.4 + Math.sin(u * PI) * 7 - u * 1.4, -u * 3); plug.rotation.set(u * 9, 0, u * 7);
        } else if (plugT < 9.6) plug.visible = false;
        else { var v = Math.min(1, (plugT - 9.6) / 1); plug.visible = true; plug.position.set(0, surf(0, 0) - 0.15 + (1 - v) * 10, 0); plug.rotation.set(0, v * 6, 0); }

        if (jet.on > 0) {
          jet.on -= dt; jet.t += dt;
          jet.k = Math.min(1, jet.t / 0.5) * Math.min(1, Math.max(0, jet.on) / 0.4);
          var w = clamp((jet.t - 0.6) / 5.8, 0, 1);
          jet.x = jet.x0 + (jet.x1 - jet.x0) * w; jet.z = jet.z0 + (jet.z1 - jet.z0) * w + Math.sin(w * PI * 2) * HZ * 0.2;
          jet.drop -= dt; jet.goldT -= dt;
          if (jet.drop <= 0 && jet.t > 0.7 && jet.on > 0.4) {
            jet.drop = N <= 2 ? 0.45 : N <= 4 ? 0.36 : 0.3;
            var a = Math.random() * TAU, sp = rnd(2.5, 6), gold = jet.goldT <= 0;
            if (gold) jet.goldT = 99;
            addFish(jet.x, jet.z, { air: true, y: 1.5, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rnd(6, 10), gold: gold });
            if (gold) { popAt('Золотая!', jet.x, 3, jet.z, '#E0A100'); G.sfx('ding', { vol: 0.6 }); }
          }
          if (Math.random() < dt * 25) fx.burst('drops', { x: jet.x, y: surf(jet.x, jet.z) + 0.2, z: jet.z }, { color: '#E9FBFF', n: 2, power: 0.5 });
        } else jet.k = 0;
        stream.visible = jet.k > 0.01;
        if (stream.visible) {
          _v.set(jet.x, surf(jet.x, jet.z), jet.z).sub(SPOUT);
          var len = _v.length();
          stream.position.copy(SPOUT).addScaledVector(_v, 0.5);
          stream.scale.set(jet.k, len, jet.k);
          stream.quaternion.setFromUnitVectors(UP, _v.multiplyScalar(-1 / len));
          stripeTex.offset.y += dt * 3.5;
        }
      }
      // снос воды в точке: лёгкое круговое течение, струя и водоворот
      var cur = { x: 0, z: 0 };
      function current(x, z) {
        var cx = -z / HZ * 0.9, cz = x / HX * 0.6;
        cur.x = cx * 1.6; cur.z = cz * 1.6;
        if (jet.k > 0) {
          var dx = x - jet.x, dz = z - jet.z, d = Math.hypot(dx, dz) || 1;
          if (d < 6) { var k = (1 - d / 6) * 16 * jet.k; cur.x += dx / d * k; cur.z += dz / d * k; }
        }
        if (vortex > 0) {
          var r = Math.hypot(x, z) || 1, near = clamp(1 - r / (HX * 0.95), 0, 1);
          var pull = vortex * (4.5 + near * 10), swirl = vortex * (5 + near * 9);
          cur.x += -x / r * pull - z / r * swirl; cur.z += -z / r * pull + x / r * swirl;
        }
        return cur;
      }

      /* ---------------- шаг мира ---------------- */
      function control(p, dt) {
        var d = p.data, b = d.b, inp = G.frozen ? ZERO : p.inp;
        d.cd -= dt; d.scd -= dt; d.inv -= dt; d.hop -= dt;
        if (d.cap > 0) { d.cap -= dt; return; }
        var ix = inp.x, iy = inp.y, l = Math.hypot(ix, iy);
        if (l > 1) { ix /= l; iy /= l; l = 1; }
        if (l > 0.2 || inp.aPressed || inp.bPressed) d.act = 1.6; else d.act -= dt;
        if (l > 0.2 && d.dash <= 0) {
          var acc = 17 * (1 - d.cargo * 0.022);
          b.vx += ix * acc * dt; b.vz += iy * acc * dt;
          var want = Math.atan2(ix, iy), diff = Math.atan2(Math.sin(want - d.head), Math.cos(want - d.head));
          d.head += diff * Math.min(1, dt * 9);
        }
        if (inp.aPressed && d.cd <= 0) dash(p);
        if (inp.bPressed && d.scd <= 0) splash(p);
      }

      function movePlayer(p, dt) {
        var d = p.data, b = d.b;
        if (d.sink > 0) {
          d.sink -= dt;
          if (d.sink <= 0) {   // вылетает из крана
            d.sink = 0; b.x = SPOUT.x + rnd(-1.5, 1.5); b.z = SPOUT.z; b.vx = rnd(-6, 6); b.vz = rnd(9, 12); d.fly = 0.9; d.inv = 2.2;
            d.J.spawn(); G.sfx('plop', { vol: 0.6, pitch: 1.3 }); say(p, 'Из крана!', 1.2);
          }
          return;
        }
        if (d.fly > 0) { d.fly -= dt; if (d.fly <= 0) { d.fly = 0; addRing(b.x, b.z); fx.burst('drops', { x: b.x, y: surf(b.x, b.z) + 0.2, z: b.z }, { color: '#E9FBFF', n: 12, power: 0.6 }); G.sfx('splat', { vol: 0.35 }); } }
        var c = current(b.x, b.z), drag = d.dash > 0 ? 0.3 : d.cap > 0 ? 2.4 : 1.75;
        if (d.fly <= 0) {
          var k = Math.exp(-drag * dt); b.vx *= k; b.vz *= k;
          b.vx += c.x * dt; b.vz += c.z * dt;
        }
        d.dash -= dt;
        var sp = Math.hypot(b.vx, b.vz), top = d.dash > 0 ? 18 : 15;
        if (sp > top) { b.vx *= top / sp; b.vz *= top / sp; }
        b.x += b.vx * dt; b.z += b.vz * dt;
        if (wall(b, BR)) {
          var vn = b.vx * wn.x + b.vz * wn.z;
          if (vn > 0) { b.vx -= 1.6 * vn * wn.x; b.vz -= 1.6 * vn * wn.z; if (vn > 6) { d.J.poke(-wn.x, -wn.z, 0.5); snd('bump', { vol: 0.3 }); addRing(b.x + wn.x, b.z + wn.z); } }
        }
        for (var i = 0; i < islands.length; i++) {
          var m = islands[i], ex = b.x - m.x, ez = b.z - m.z, e = Math.hypot(ex, ez), lim = m.r + BR;
          if (e >= lim || e < 1e-6 || d.fly > 0) continue;
          ex /= e; ez /= e; b.x = m.x + ex * lim; b.z = m.z + ez * lim;
          var v2 = b.vx * ex + b.vz * ez;
          if (v2 < 0) { b.vx -= 1.8 * v2 * ex; b.vz -= 1.8 * v2 * ez; if (v2 < -4) { d.J.poke(ex, ez, 0.6); snd('boing', { vol: 0.35, pitch: 0.7 }); } }
        }
        if (vortex > 0.4 && d.fly <= 0 && Math.hypot(b.x, b.z) < 1.9) {   // засосало
          d.sink = 2; d.cap = 0; d.dash = 0; dbg.sucked++;
          var lost = Math.min(d.cargo, Math.ceil(d.cargo * 0.5)); d.cargo -= lost;
          popAt(lost ? 'Засосало! −' + lost : 'Засосало!', b.x, 2.5, b.z, '#D7263D');
          fx.burst('drops', { x: b.x, y: surf(b.x, b.z) + 0.5, z: b.z }, { color: p.color, n: 12, power: 0.6 });
          G.sfx('slurp', { vol: 0.8, pitch: 1.2 }); G.buzz(p, 250); cam.trauma = Math.min(1, cam.trauma + 0.25);
          b.vx = b.vz = 0;
        }
      }

      function boatHits() {
        var L = G.players, i, j;
        for (i = 0; i < L.length; i++) for (j = i + 1; j < L.length; j++) {
          var p = L[i], q = L[j], a = p.data, c = q.data;
          if (a.sink > 0 || c.sink > 0 || a.fly > 0 || c.fly > 0) continue;
          var dx = c.b.x - a.b.x, dz = c.b.z - a.b.z, d = Math.hypot(dx, dz), min = BR * 2;
          if (d >= min || d < 1e-6) continue;
          var nx = dx / d, nz = dz / d, pen = min - d;
          a.b.x -= nx * pen * 0.5; a.b.z -= nz * pen * 0.5; c.b.x += nx * pen * 0.5; c.b.z += nz * pen * 0.5;
          var rv = (c.b.vx - a.b.vx) * nx + (c.b.vz - a.b.vz) * nz;
          if (rv >= 0) continue;
          var ramA = a.dash > 0 && a.b.vx * nx + a.b.vz * nz > 5, ramC = c.dash > 0 && -(c.b.vx * nx + c.b.vz * nz) > 5;
          var jm = -rv * 0.85;
          a.b.vx -= nx * jm; a.b.vz -= nz * jm; c.b.vx += nx * jm; c.b.vz += nz * jm;
          if (ramA && ramC) {
            a.dash = c.dash = 0; spill(p, 2); spill(q, 2); a.b.vx = -nx * 9; a.b.vz = -nz * 9; c.b.vx = nx * 9; c.b.vz = nz * 9;
            popAt('Лоб в лоб!', (a.b.x + c.b.x) / 2, 3.2, (a.b.z + c.b.z) / 2, '#E0A100'); G.sfx('bump', { vol: 0.7 }); cam.trauma = Math.min(1, cam.trauma + 0.3);
            fx.burst('stars', { x: (a.b.x + c.b.x) / 2, y: 2, z: (a.b.z + c.b.z) / 2 }, { n: 8, power: 0.7 });
          } else if (ramA || ramC) {
            var at = ramA ? p : q, vc = ramA ? q : p, s = ramA ? 1 : -1;
            at.data.dash = 0; at.data.b.vx *= 0.3; at.data.b.vz *= 0.3;
            if (capsize(vc, nx * s, nz * s, 0.5, 13)) { say(at, pick(LINES.ram), 1.1); G.sfx('bump', { vol: 0.7 }); G.buzz(at, 80); G.shake(5); }
            else { vc.data.b.vx += nx * s * 5; vc.data.b.vz += nz * s * 5; snd('bump', { vol: 0.5 }); }
          } else if (-rv > 4) {
            a.J.poke(-nx, -nz, 0.45); c.J.poke(nx, nz, 0.45); snd('bump', { vol: 0.35 });
          }
        }
      }

      function updatePeppers(dt, live) {
        var want = PEP + (G.left < LAST && G.time > 1 ? 1 : 0), i, j;
        while (peppers.length < want) { var s = freeSpot(2.2); peppers.push({ x: s.x, z: s.z, vx: 0, vz: 0, off: 0, arm: 1, mesh: pepperMesh() }); }
        for (i = 0; i < peppers.length; i++) {
          var m = peppers[i];
          if (m.off > 0) {
            m.off -= dt;
            if (m.off <= 0) { var s2 = freeSpot(2.2); m.x = s2.x; m.z = s2.z; m.vx = m.vz = 0; m.off = 0; m.arm = 1.4; }
            m.mesh.visible = false; continue;
          }
          m.arm = Math.max(0, m.arm - dt);
          var c = current(m.x, m.z), k = Math.exp(-1.5 * dt);
          m.vx = m.vx * k + c.x * dt * 0.8; m.vz = m.vz * k + c.z * dt * 0.8;
          m.x += m.vx * dt; m.z += m.vz * dt;
          if (wall(m, 0.8)) { var vn = m.vx * wn.x + m.vz * wn.z; if (vn > 0) { m.vx -= 1.8 * vn * wn.x; m.vz -= 1.8 * vn * wn.z; } }
          for (j = 0; j < islands.length; j++) { var is = islands[j], ex = m.x - is.x, ez = m.z - is.z, e = Math.hypot(ex, ez), lim = is.r + 0.7; if (e < lim && e > 1e-6) { m.x = is.x + ex / e * lim; m.z = is.z + ez / e * lim; var v2 = (m.vx * ex + m.vz * ez) / e; if (v2 < 0) { m.vx -= 1.8 * v2 * ex / e; m.vz -= 1.8 * v2 * ez / e; } } }
          for (j = 0; j < i; j++) { var mo = peppers[j], sx = m.x - mo.x, sz = m.z - mo.z, sd = Math.hypot(sx, sz); if (!mo.off && sd < 2.4 && sd > 1e-6) { m.vx += sx / sd * dt * 9; m.vz += sz / sd * dt * 9; } }
          if (vortex > 0.4 && Math.hypot(m.x, m.z) < 1.6) { m.off = 3; continue; }
          if (live && m.arm <= 0) for (j = 0; j < G.players.length; j++) {
            var p = G.players[j], d = p.data;
            if (d.sink > 0 || d.fly > 0) continue;
            var dx = d.b.x - m.x, dz = d.b.z - m.z, l = Math.hypot(dx, dz);
            if (l > BR + 0.65) continue;
            dx /= l || 1; dz /= l || 1;
            m.off = 4; dbg.peppers++;
            popAt('Ба-бах!', m.x, 2.5, m.z, '#D7263D');
            fx.burst('confetti', { x: m.x, y: 1, z: m.z }, { n: 16, colors: ['#E5283E', '#FF8A3D', '#FFD23F'], power: 0.4 });
            fx.burst('ring', { x: m.x, y: 0, z: m.z }, { color: '#FF8A3D', radius: 4 });
            G.sfx('pop', { vol: 0.8, pitch: 0.6 }); G.sfx('sizzle', { vol: 0.5 });
            if (!capsize(p, dx, dz, 0.4, 11, LINES.pepper)) { d.b.vx += dx * 8; d.b.vz += dz * 8; }
            break;
          }
          m.mesh.visible = m.off <= 0;
          m.mesh.position.set(m.x, surf(m.x, m.z) - 0.05 + (m.arm > 0.5 ? (m.arm - 0.5) * 5 : 0), m.z);
          m.mesh.rotation.z = Math.sin(wt * 3 + i) * 0.14;
        }
      }

      var spawnT = 0;
      function updateFish(dt, live) {
        var hot = G.left < LAST && G.time > 1, want = Math.round((N <= 2 ? 10 : 7 + N * 1.4) * (hot ? 1.4 : 1));
        var inWater = 0, i, j;
        for (i = 0; i < fish.length; i++) if (!fish[i].air) inWater++;
        spawnT -= dt;
        if (live && inWater < want && spawnT <= 0) {
          spawnT = hot ? 0.18 : 0.34;
          var s = freeSpot(1.2);
          addFish(s.x, s.z, { air: true, y: 3.5, vy: 2 });
        }
        for (i = fish.length - 1; i >= 0; i--) {
          var f = fish[i];
          f.banT -= dt; if (f.banT <= 0) f.ban = null;
          if (f.born < 1) f.born = Math.min(1, f.born + dt * 3);
          if (f.air) {
            f.vy -= 24 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt; f.yaw += dt * 9;
            if (wall(f, 0.6)) { var vn = f.vx * wn.x + f.vz * wn.z; if (vn > 0) { f.vx -= 1.8 * vn * wn.x; f.vz -= 1.8 * vn * wn.z; } }
            if (f.vy < 0 && f.y <= surf(f.x, f.z)) { f.air = false; f.vy = 0; f.vx *= 0.25; f.vz *= 0.25; }
          } else {
            var c = current(f.x, f.z), k = Math.exp(-2 * dt);
            var swim = 0.7 + (f.gold ? 1.6 : 0);
            f.vx = f.vx * k + (c.x + Math.cos(f.yaw) * swim) * dt * 1.4; f.vz = f.vz * k + (c.z - Math.sin(f.yaw) * swim) * dt * 1.4;
            f.x += f.vx * dt; f.z += f.vz * dt;
            f.yaw += Math.sin(wt * 1.3 + f.ph) * dt * 1.2;
            if (wall(f, 0.7)) { f.yaw += PI * 0.7; f.vx = -wn.x * 1.5; f.vz = -wn.z * 1.5; }
            for (j = 0; j < islands.length; j++) { var is = islands[j], ex = f.x - is.x, ez = f.z - is.z, e = Math.hypot(ex, ez), lim = is.r + 0.6; if (e < lim && e > 1e-6) { f.x = is.x + ex / e * lim; f.z = is.z + ez / e * lim; f.yaw += 1; } }
            if (vortex > 0.4 && Math.hypot(f.x, f.z) < 1.5) { fish.splice(i, 1); continue; }
          }
          if (!live || (f.air && (f.vy > 0 || f.y > 2.2))) continue;
          for (j = 0; j < G.players.length; j++) {
            var p = G.players[(j + i) % N], d = p.data;
            if (f.ban === p || d.sink > 0 || d.fly > 0 || d.cap > 0 || d.cargo >= MAXC) continue;
            if (Math.hypot(d.b.x - f.x, d.b.z - f.z) > BR + 0.55) continue;
            if (d.act <= 0) { if (!f.air) { f.vx = (f.x - d.b.x) * 2.5; f.vz = (f.z - d.b.z) * 2.5; f.yaw = Math.atan2(-f.vz, f.vx); } continue; }   // от стоящей лодки рыбки удирают
            var add = Math.min(MAXC - d.cargo, f.gold ? 3 : 1);
            d.cargo += add; dbg.got += add; fish.splice(i, 1);
            if (f.gold) { dbg.gold++; say(p, pick(LINES.gold), 1.1); G.sfx('coin', { vol: 0.8, pitch: 0.9 }); fx.burst('stars', { x: d.b.x, y: 3, z: d.b.z }, { n: 8, color: '#FFD23F' }); }
            else snd('coin', { vol: 0.25, pitch: 1.2 + d.cargo * 0.05 });
            d.J.poke(0, 1, 0.25);
            if (d.cargo >= MAXC) say(p, 'Полный борт!', 1.2);
            break;
          }
        }
      }

      function updateFoam(dt) {
        if (!foamMesh) return;
        for (var i = 0; i < FN; i++) {
          var f = foams[i];
          var tx = f.hx + Math.sin(wt * 0.18 + f.ci) * 2.2, tz = f.hz + Math.cos(wt * 0.23 + f.ci * 2) * 1.5;
          f.vx += (tx - f.x) * dt * 0.9; f.vz += (tz - f.z) * dt * 0.9;
          if (jet.k > 0 || vortex > 0) { var c = current(f.x, f.z); f.vx += c.x * dt; f.vz += c.z * dt; }
          var k = Math.exp(-1.2 * dt); f.vx *= k; f.vz *= k; f.x += f.vx * dt; f.z += f.vz * dt;
          wall(f, f.s * 0.7);
          var s = f.s * (1 + Math.sin(wt * 2.4 + f.ph) * 0.06);
          _m4.compose(_p3.set(f.x, surf(f.x, f.z) + 0.05, f.z), _q.identity(), _s3.set(s, s * 0.48, s));
          foamMesh.setMatrixAt(i, _m4);
        }
        foamMesh.instanceMatrix.needsUpdate = true;
      }

      function setFish(k, x, y, z, yaw, s, col, roll) {
        _e.set(roll || 0, yaw, 0, 'YXZ'); _q.setFromEuler(_e);
        _m4.compose(_p3.set(x, y, z), _q, _s3.set(s, s, s));
        fishM.setMatrixAt(k, _m4); fishM.setColorAt(k, col);
      }
      function drawFish() {
        var k = 0, i, j;
        for (i = 0; i < fish.length && k < FMAX; i++) {
          var f = fish[i], y = f.air ? f.y : surf(f.x, f.z) + 0.2;
          setFish(k++, f.x, y, f.z, f.yaw, (f.gold ? 1.55 : 1) * (0.4 + 0.6 * f.born), f.gold ? goldCol : fishCols[f.c], Math.sin(wt * 6 + f.ph) * 0.2);
        }
        for (i = 0; i < G.players.length; i++) {
          var d = G.players[i].data, b = d.b;
          if (d.sink > 0) continue;
          var top = d.cup ? 1.3 : 1.05;
          for (j = 0; j < d.cargo && k < FMAX; j++) {
            // горка вокруг желейки: сначала спереди, потом по бокам и вторым этажом
            var row = j < 8 ? 0 : 1, a = PI / 2 + (j % 2 ? 1 : -1) * Math.ceil((j % 8) / 2) * 0.62 + row * 0.3;
            var rr = row ? 0.9 : 1.14;
            _v.set(Math.cos(a) * rr, top + row * 0.3, Math.sin(a) * rr).applyEuler(d.tilt);
            setFish(k++, b.x + _v.x, d.y + _v.y, b.z + _v.z, -a + PI / 2, 0.72, fishCols[(j + i) % fishCols.length], -0.35);
          }
        }
        fishM.count = fishO.count = k;
        fishM.instanceMatrix.needsUpdate = true; fishM.instanceColor.needsUpdate = true;
      }

      function updateBoat(p, i, dt) {
        var d = p.data, b = d.b;
        var hidden = d.sink > 1.35 || false, sinking = d.sink > 0;
        var wy = surf(b.x, b.z);
        var sx = (surf(b.x + 1, b.z) - surf(b.x - 1, b.z)) * 0.5, sz = (surf(b.x, b.z + 1) - surf(b.x, b.z - 1)) * 0.5;
        // крен: пружина к ускорению и волне
        var ax = (b.vx - d.pvx) / Math.max(dt, 0.001), az = (b.vz - d.pvz) / Math.max(dt, 0.001);
        d.pvx = b.vx; d.pvz = b.vz;
        var tr = -clamp(ax, -30, 30) * 0.006 - b.vx * 0.012 - sx * 0.7, tp = clamp(az, -30, 30) * 0.006 + b.vz * 0.012 + sz * 0.7;
        var h = Math.min(dt, 0.033);
        d.rv += (60 * (tr - d.roll) - 6 * d.rv) * h; d.roll = clamp(d.roll + d.rv * h, -0.55, 0.55);
        d.pv += (60 * (tp - d.pitch) - 6 * d.pv) * h; d.pitch = clamp(d.pitch + d.pv * h, -0.55, 0.55);
        var rz = d.roll, rx = d.pitch, lift = 0, jy = 0;
        if (d.cap > 0) { var u = clamp(1 - d.cap / 1.15, 0, 1); rz += d.capDir * TAU * Math.min(1, u * 1.35); lift = Math.sin(Math.min(1, u * 1.35) * PI) * 1.4; jy = Math.sin(u * PI) * 1.9; }
        if (d.fly > 0) lift = Math.pow(d.fly / 0.9, 1) * 5;
        if (d.hop > 0) lift += Math.sin((0.45 - d.hop) / 0.45 * PI) * 0.9;
        var load = d.cargo * 0.017;
        d.y = wy - 0.22 - load + lift;
        var scale = 1;
        if (sinking) { var w = clamp((2 - d.sink) / 0.6, 0, 1); scale = 1 - w; d.y -= w * 1.6; rz += w * 7; }
        d.tilt.set(rx, 0, rz);
        b.y = d.y;
        d.mesh.visible = !(sinking && scale < 0.05);
        d.J.group.visible = d.mesh.visible;
        var yaw = Math.sin(d.head) * 0.45;
        d.mesh.position.set(b.x, d.y, b.z); d.mesh.rotation.set(rx, yaw, rz, 'XZY'); d.mesh.scale.setScalar(Math.max(0.01, scale));
        var face = Math.atan2(Math.sin(d.head) * 0.75, Math.cos(d.head) * 0.25 + 0.75);
        _v.set(0, 0.42, 0.05).applyEuler(d.tilt);
        d.J.update(dt, { x: b.x + _v.x, y: d.y + _v.y + jy, z: b.z + _v.z, vx: b.vx * 0.35, vy: 0, vz: b.vz * 0.35, grounded: !(d.cap > 0 || d.fly > 0), facing: face, ground: null });
        d.J.group.rotation.set(d.cap > 0 ? rx : rx * 0.8, 0, d.cap > 0 ? d.capDir * Math.sin((1 - d.cap / 1.15) * PI) * 0.9 : rz * 0.8);
        d.J.group.scale.setScalar(Math.max(0.01, scale));
        // мигание после переворота — кольцом
        var rs = sinking ? 0.01 : (d.inv > 0 && Math.sin(wt * 18) < 0 ? 0.01 : 1) * (d.dash > 0 ? 1.15 : 1);
        _m4.compose(_p3.set(b.x, wy + 0.14, b.z), _q.identity(), _s3.set(rs, 1, rs)); iRing.setMatrixAt(i, _m4);
        // пенный след
        var sp = Math.hypot(b.vx, b.vz);
        d.wt -= dt;
        if (d.wt <= 0 && sp > 3 && !sinking && d.fly <= 0) {
          d.wt = d.dash > 0 ? 0.025 : 0.09;
          var q = wake[wakeI]; wakeI = (wakeI + 1) % WN;
          q.x = b.x - b.vx / sp * 1.9 + rnd(-0.5, 0.5); q.z = b.z - b.vz / sp * 1.9 + rnd(-0.5, 0.5); q.s = d.dash > 0 ? 0.62 : 0.18 + sp * 0.022; q.t = 0;
        }
        if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
      }
      function updateWake(dt) {
        var n = 0;
        for (var i = 0; i < WN; i++) {
          var q = wake[i]; if (q.t >= 0.8) continue;
          q.t += dt; var k = q.s * Math.max(0, 1 - q.t / 0.8);
          _m4.compose(_p3.set(q.x, surf(q.x, q.z) + 0.07, q.z), _q.identity(), _s3.set(k, 1, k)); iWake.setMatrixAt(n++, _m4);
        }
        iWake.count = n; iWake.instanceMatrix.needsUpdate = true;
      }

      var scoreT = 3;
      function updateScore(dt) {
        var mult = G.left < LAST ? 2 : 1;
        scoreT -= dt;
        G.players.forEach(function (p) {
          var d = p.data;
          if (d.sink <= 0) d.raw += d.cargo * 0.4 * mult * dt;
          p.score = Math.floor(d.raw);
        });
        if (scoreT <= 0) {
          scoreT = 3;
          G.players.forEach(function (p) {
            var d = p.data, g = p.score - d.shown; d.shown = p.score;
            if (g > 0 && d.sink <= 0) popAt('+' + g, d.b.x + 1.3, 2.2, d.b.z, '#1E9E8F');
          });
        }
      }

      function stepAll(dt, live) {
        var i;
        wt += dt; sndT -= dt;
        for (i = 0; i < RN; i++) rings[i].t += dt;
        if (live) {
          for (i = 0; i < N; i++) control(G.players[i], dt);
          updateEvents(dt);
        }
        for (i = 0; i < N; i++) {
          var p = G.players[i];
          if (live) movePlayer(p, dt);
          else { var b = p.data.b; b.vx *= Math.exp(-3 * dt); b.vz *= Math.exp(-3 * dt); b.x += b.vx * dt; b.z += b.vz * dt; wall(b, BR); if (p.data.cap > 0) p.data.cap -= dt; }
        }
        if (live) boatHits();
        U.uT.value = wt; U.uL.value = level; U.uV.value = vortex; U.uJet.value.set(jet.x, jet.z, jet.k);
        for (i = 0; i < RN; i++) U.uR.value[i].set(rings[i].x, rings[i].z, Math.min(9, rings[i].t));
        updatePeppers(dt, live);
        updateFish(dt, live);
        for (i = 0; i < N; i++) updateBoat(G.players[i], i, dt);
        iRing.instanceMatrix.needsUpdate = true;
        updateFoam(dt);
        updateWake(dt);
        drawFish();
        fx.update(dt);
      }

      /* ---------------- боты ---------------- */
      function bot(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        if (!b) return;
        inp.a = inp.b = false;
        if (d.sink > 0 || d.cap > 0) { inp.x = inp.y = 0; return; }
        d.think -= dt;
        var i, l, dx, dz;
        if (d.think <= 0) {
          d.think = 0.12 + (1 - LV) * 0.35;
          d.err = rnd(-1, 1) * (1 - LV) * 0.9;
          d.prey = null; d.food = null;
          var best = 1e9;
          for (i = 0; i < fish.length; i++) {
            var f = fish[i]; if (f.ban === p) continue;
            l = Math.hypot(f.x - b.x, f.z - b.z) - (f.gold ? 8 : 0) + Math.random() * (1 - LV) * 6;
            for (var j = 0; j < N; j++) { var o = G.players[j].data; if (o !== d && o.food === f) l += 4; }
            if (vortex > 0.3 && Math.hypot(f.x, f.z) < 6) l += 30;
            if (l < best) { best = l; d.food = f; }
          }
          if (d.cd <= 0.3) {
            var pb = 0;
            G.players.forEach(function (q) {
              var o = q.data; if (q === p || o.sink > 0 || o.inv > 0.3) return;
              var dist = Math.hypot(o.b.x - b.x, o.b.z - b.z);
              if (dist > 9 + LV * 4) return;
              var val = (o.cargo - 1.5) * (0.6 + LV * 0.6) - dist * 0.55 + (d.cargo >= MAXC - 2 ? 3 : 0) + Math.random() * 1.5;
              if (val > pb) { pb = val; d.prey = q; }
            });
          }
          if (d.wx == null || Math.random() < 0.08) { var s = freeSpot(2); d.wx = s.x; d.wz = s.z; }
        }
        var tx = d.wx, tz = d.wz;
        if (d.food && (d.food.air || fish.indexOf(d.food) >= 0) && d.cargo < MAXC) { tx = d.food.x + d.food.vx * 0.3; tz = d.food.z + d.food.vz * 0.3; }
        if (jet.k > 0.5 && LV > 0.3 && Math.hypot(jet.x - b.x, jet.z - b.z) < 9 && d.cargo < 8) { tx = jet.x + Math.sin(d.seed) * 2.5; tz = jet.z + Math.cos(d.seed) * 2.5; }
        var prey = d.prey;
        if (prey && prey.data.sink <= 0) { var o2 = prey.data.b; tx = o2.x + o2.vx * 0.25 * LV; tz = o2.z + o2.vz * 0.25 * LV; }
        dx = tx - b.x; dz = tz - b.z; l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        var ax = dx, az = dz;
        // обход: перчинки, острова, водоворот
        for (i = 0; i < peppers.length; i++) { var m = peppers[i]; if (m.off > 0) continue; var ex = b.x - m.x, ez = b.z - m.z, e = Math.hypot(ex, ez); if (e < 4 && e > 0.01 && (!MAP.foam || LV > 0.5)) { var w = (4 - e) / 4 * (0.8 + LV * 2) / e; ax += ex * w; az += ez * w; } }
        for (i = 0; i < islands.length; i++) { var is = islands[i], qx = b.x - is.x, qz = b.z - is.z, qd = Math.hypot(qx, qz); if (qd < is.r + 3.2 && qd > 0.01 && qx * dx + qz * dz < 0) { var side = qx * dz - qz * dx > 0 ? 1 : -1; ax += -qz / qd * side * 1.1 + qx / qd * 0.5; az += qx / qd * side * 1.1 + qz / qd * 0.5; } }
        if (vortex > 0.2 || (plugT >= 0 && !plugDone && plugT < 2)) {
          var r = Math.hypot(b.x, b.z) || 1;
          if (r < 7 + LV * 3) { var k = (1.2 + LV * 2) * (1 - r / 12); ax += b.x / r * k * 1.4 + b.z / r * k * 0.5; az += b.z / r * k * 1.4 - b.x / r * k * 0.5; }
        }
        for (i = 0; i < N; i++) { var od = G.players[i].data; if (od === d || (prey && od === prey.data)) continue; var rx = b.x - od.b.x, rz = b.z - od.b.z, rr = Math.hypot(rx, rz); if (rr < 3.4 && rr > 0.01) { ax += rx / rr * 0.35; az += rz / rr * 0.35; } }
        var al = Math.hypot(ax, az) || 1, sp = 0.72 + LV * 0.28;
        var cs = Math.cos(d.err * 0.5), sn = Math.sin(d.err * 0.5);
        inp.x = (ax * cs - az * sn) / al * sp; inp.y = (ax * sn + az * cs) / al * sp;
        // таран
        if (prey && d.cd <= 0 && prey.data.inv <= 0 && prey.data.sink <= 0) {
          var o3 = prey.data.b, pd = Math.hypot(o3.x - b.x, o3.z - b.z);
          if (pd < 4.2 + LV * 1.3 && Math.random() < dt * (1.5 + LV * 6)) {
            var c2 = Math.cos(d.err * 0.6), s2 = Math.sin(d.err * 0.6), ux = (o3.x - b.x) / (pd || 1), uz = (o3.z - b.z) / (pd || 1);
            inp.x = ux * c2 - uz * s2; inp.y = ux * s2 + uz * c2; inp.a = true; d.prey = null;
          }
        }
        // бултых: кто-то летит тараном, или соседи с добычей рядом
        if (d.scd <= 0) {
          var near = 0, threat = false;
          G.players.forEach(function (q) {
            var o = q.data; if (q === p || o.sink > 0) return;
            var qd = Math.hypot(o.b.x - b.x, o.b.z - b.z);
            if (qd < SPLASH_R * 0.65 && o.cargo > 1) near++;
            if (o.dash > 0 && qd < 5.5 && (b.x - o.b.x) * o.b.vx + (b.z - o.b.z) * o.b.vz > 0) threat = true;
          });
          if ((threat && d.cargo > 2 && Math.random() < dt * LV * 14) || (near >= (N <= 2 ? 1 : 2) && Math.random() < dt * (0.25 + LV * 1.4))) inp.b = true;
        }
      }

      /* ---------------- 2D поверх ---------------- */
      function fishIcon(ctx, x, y, col) {
        ctx.fillStyle = col; ctx.strokeStyle = G.INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x - 15, y - 7); ctx.lineTo(x - 15, y + 7); ctx.closePath(); ctx.stroke(); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x + 1, y, 10, 7, 0, 0, TAU); ctx.stroke(); ctx.fill();
        ctx.fillStyle = G.INK; ctx.beginPath(); ctx.arc(x + 5, y - 2, 1.8, 0, TAU); ctx.fill();
      }
      function draw(ctx) {
        var D = G.draw, i, p, d, pr, tags = [];
        ctx.font = '21px Pangolin, cursive';
        for (i = 0; i < N; i++) {
          p = G.players[i]; d = p.data; if (!d.J || d.sink > 0) continue;
          pr = T3.project(_v.set(d.b.x, d.y + 3.6, d.b.z - 0.6)); if (pr.visible === false) continue;
          tags.push({ p: p, x: pr.x, y: pr.y, w: ctx.measureText(p.name).width + 70, h: d.emo ? 58 : 32 });
        }
        K.declutter(tags, { gap: 3 });
        for (i = 0; i < tags.length; i++) {
          p = tags[i].p; d = p.data;
          var x = tags[i].x + tags[i].dx, y = Math.max(96, tags[i].y + tags[i].dy - 14), w = tags[i].w;
          ctx.fillStyle = d.cargo >= MAXC ? '#FFE9A8' : '#FFF8E7'; D.rr(ctx, x - w / 2, y - 15, w, 30, 13); ctx.fill();
          ctx.lineWidth = 4; ctx.strokeStyle = p.color; ctx.stroke();
          D.text(ctx, p.name, x - w / 2 + 10, y + 1, { size: 21, font: 'hand', align: 'left' });
          fishIcon(ctx, x + w / 2 - 38, y, p.color);
          D.text(ctx, String(d.cargo), x + w / 2 - 14, y + 1, { size: 19 });
          if (d.emo) D.text(ctx, d.emo, x, y - 30, { size: 25, font: 'hand', color: '#FFFFFF', outline: 7 });
        }
        if (!over && !G.frozen && G.left < LAST && G.left > 0) {
          var k = 1 + Math.sin(G.time * 7) * 0.06;
          ctx.save(); ctx.translate(1425, 45); ctx.scale(k, k);
          D.panel(ctx, -120, -30, 240, 60, { r: 16, fill: '#FF4F79', lw: 4 });
          D.text(ctx, 'Очки ×2!', 0, 2, { size: 30, color: '#FFFFFF', outline: 7 });
          ctx.restore();
        }
        if (over && order) {
          var win = order[0];
          D.panel(ctx, 420, 8, 760, 92, { r: 20, fill: win.color, lw: 4 });
          D.text(ctx, 'Капитан ' + MAP.of + ' — ' + win.name + '!', 800, 38, { size: 30, color: '#FFFFFF', outline: 8 });
          D.text(ctx, win.score + ' ' + plural(win.score, 'очко', 'очка', 'очков') + ', рыбок на борту: ' + win.data.cargo, 800, 76, { size: 23, font: 'hand', color: '#FFFFFF', outline: 5 });
        }
      }

      function result() {
        if (over) return;
        over = true; celebT = 0.1; setStatus('');
        G.players.forEach(function (p) {
          var d = p.data, bonus = d.cargo * 3;
          d.raw += bonus; p.score = Math.floor(d.raw);
          if (bonus) popAt('+' + bonus + ' за улов', d.b.x, 3, d.b.z, '#E0A100');
        });
        order = G.players.slice().sort(function (a, b) { return b.data.raw - a.data.raw; });
        order[0].data.J.celebrate(); G.sfx('fanfare', { vol: 0.6 });
        vortex = 0; level = 0; jet.k = 0; jet.on = 0; stream.visible = false;
        G.finish(order);
      }

      return {
        start: function () {
          var seats = G.players.map(function (p, i) { return i; });
          for (var s = seats.length - 1; s > 0; s--) { var j = (Math.random() * (s + 1)) | 0, t = seats[s]; seats[s] = seats[j]; seats[j] = t; }
          var a0 = Math.random() * TAU;
          G.players.forEach(function (p, i) {
            var d = p.data, a = a0 + seats[i] / N * TAU, o = inside(Math.cos(a) * HX * 0.66, Math.sin(a) * HZ * 0.66, BR);
            p.score = 0;
            d.b = { x: o.x, z: o.z, vx: 0, vz: 0 };
            d.J = K.jelly(p.look, { r: JR, facing: 0 }); scene.add(d.J.group); d.J.spawn();
            d.mesh = boatMesh(p, i); scene.add(d.mesh);
            Object.assign(d, { cup: i % 2 === 1, cargo: 0, act: 0, raw: 0, shown: 0, cd: 0, scd: 0, dash: 0, cap: 0, capDir: 1, inv: 0, sink: 0, fly: 0, hop: 0,
              head: Math.atan2(-o.x, -o.z), roll: 0, pitch: 0, rv: 0, pv: 0, pvx: 0, pvz: 0, y: 0, tilt: new THREE.Euler(), wt: 0,
              think: rnd(0, 0.3), err: 0, food: null, prey: null, wx: null, wz: 0, seed: rnd(0, 6), emo: null, emoT: 0 });
          });
          // рыбки уже плавают на первом кадре
          var cnt = N <= 2 ? 10 : Math.round(7 + N * 1.4);
          for (var k = 0; k < cnt; k++) { var f = freeSpot(1.2); var ff = addFish(f.x, f.z); if (ff) ff.born = 1; }
          camUpdate(0); stepAll(0.016, false);
        },
        update: function (dt) {
          if (!greeted) {
            greeted = true;
            setStatus('Лови рыбок! Больше на борту — быстрее очки', 3);
            G.sfx('whistle', { vol: 0.5 });
          }
          stepAll(dt, true);
          updateScore(dt);
          camUpdate(dt);
          if (G.left < LAST && G.left + dt >= LAST) { setStatus('Последние 15 секунд: очки ×2, за улов в конце +3!', 3.5); G.sfx('fanfare', { vol: 0.4, pitch: 1.3 }); }
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
        },
        idle: function (dt) {
          stepAll(dt, false);
          camUpdate(dt);
          if (over && order) {
            celebT -= dt;
            if (celebT <= 0) {
              celebT = 1.1;
              var w = order[0].data; w.J.celebrate(); w.hop = 0.45; addRing(w.b.x, w.b.z);
              fx.burst('confetti', { x: w.b.x, y: 4, z: w.b.z }, { n: 26, colors: [order[0].color, '#FFFFFF', '#FFD23F'] });
              fx.burst('confetti', { x: rnd(-HX * 0.6, HX * 0.6), y: 5, z: rnd(-3, 3) }, { n: 16 });
            }
          }
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) setStatus(''); }
        },
        bot: bot,
        timeUp: result,
        draw: draw,
        destroy: function () {
          try { fx.dispose && fx.dispose(); } catch (e) { /* */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          K.dispose(scene);
          own.concat([ringG, ringDG, wakeG, waterGeo]).forEach(function (x) { try { x.dispose(); } catch (e) { /* */ } });
          [iRing, iRingD, iWake, fishM, fishO, foamMesh].forEach(function (m) { if (m) try { m.dispose(); } catch (e) { /* */ } });
          G.players.forEach(function (p) { var d = p.data; if (d) { d.J = null; d.b = null; d.mesh = null; d.food = null; d.prey = null; } });
          fish.length = peppers.length = foams.length = 0;
        },
      };
    },
  });
})();
