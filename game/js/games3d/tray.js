/* ЖЕЛЕЙКИ — 3D «Не урони торт!» (id 'tray', командная): вся команда несёт один поднос с высоким тортом к своему гостю.
   Поднос едет туда, куда команда тянет В СРЕДНЕМ. Рывки, повороты и удары раскачивают торт — коржи съезжают и падают,
   первой летит вишня, потом верхний корж. Донесли — очко за каждый уцелевший корж и +2 за вишню.
   «Держать!» — присесть и унять качку. «Поднять» — подпрыгнуть подносом (нужна половина команды).
   Дорожки зеркальные. Карты: 'jars' — скалка и банки; 'bridge' — лужа масла, мостик из линейки и скалка. */
(function () {
  'use strict';
  if (!window.ZH) return;
  var PI = Math.PI, TAU = PI * 2;
  var LC = 5.2, LW = 4.6;                 // середина дорожки по z и её половина ширины
  var START = -12, GOAL = 11.4, ZMAX = 2.4;
  var VMAX = 6.2, TR = 1.85, HR = 2.85, TY = 1.3;   // скорость, радиус подноса, где стоят носильщики, высота подноса
  var TIERS = 5, TH = 0.52, RAD = [1.42, 1.26, 1.1, 0.93, 0.76];
  var W = 5.5, W2 = W * W, THR = 0.52;    // частота качки и порог, после которого коржи ползут
  var HW = 2.5;                           // голос человека против бота
  var PIN_R = 0.55, RIVER = 2.7, BZ = 2.25;   // скалка; мостик: половина длины и ширины
  var MAPS = {
    jars: { name: 'Скалка и банки', obs: [{ t: 'jar', x: -5.2, off: 0.9 }, { t: 'pin', x: 1, amp: 2.2 }, { t: 'jar', x: 6.8, off: -0.9 }] },
    bridge: { name: 'Линейка и масло', obs: [{ t: 'puddle', x: -5.8, rx: 2.3 }, { t: 'bridge', x: 0.6 }, { t: 'pin', x: 7, amp: 1.5 }] },
  };
  var LINES = { hit: ['Ой-ой!', 'Держим!', 'Мой торт!', 'Тихо ты!'], drop: ['Ну вот…', 'Это не я!', 'Кто толкал?!'], good: ['Доставка!', 'Приятного!', 'Ура!'] };
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(u) { return u * u * (3 - 2 * u); }
  function angles(n) { return n === 1 ? [PI] : n === 2 ? [PI, 0] : n === 3 ? [PI * 0.86, PI * 0.14, -PI / 2] : [PI * 0.78, PI * 0.22, -PI * 0.78, -PI * 0.22]; }

  ZH.registerGame({
    id: 'tray', dim: '3d', name: 'Не урони торт!',
    goal: 'Команда несёт один поднос с тортом к своему гостю. Тяните дружно: поднос едет туда, куда тянут все вместе!',
    controls: 'Джойстик — куда тянуть · «Держать!» — присесть и унять качку · «Поднять» — перепрыгнуть скалку или лужу',
    pad: { layout: 'move', a: 'Держать!', b: 'Поднять', about: 'Резкие рывки и удары роняют коржи. Поднимать поднос нужно хотя бы половиной команды.' },
    time: 75, elimination: false, showScores: false, team: true,
    maps: Object.keys(MAPS).map(function (id) { return { id: id, name: MAPS[id].name }; }),

    create: function (G) {
      var K = window.KIT3D; if (!G.three || !K || !K.ok || !K.arena) return {};
      var map = MAPS[G.map] ? G.map : 'jars', MAP = MAPS[map], LV = G.level == null ? 0.65 : G.level;
      var HX = 17.2, HZ = LC + LW + 0.2;
      var pins = [], jars = [], bridges = [], puddles = [];
      var A = K.arena(G, {
        hx: HX, hz: HZ, h: 4.6, top: 0.86, team: true, yaw: 0, pitch: 0.88, cy: 0.3, rim: '#E3A45C',
        groundAt: function (x, z) { return groundY(x, z); }, paint: paint,
      });
      var THREE = A.THREE, P = K.part, V3 = THREE.Vector3, scene = A.scene, R = A.R;
      var _v = new V3(), _w = new V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new V3(), _s = new V3(), _e = new THREE.Euler();

      /* ---------------- скатерть с дорожками ---------------- */
      function paint(x, k) {
        var i, j, s, c;
        x.fillStyle = '#D69A5C'; x.fillRect(-(HX + 2) * k, -(HZ + 2) * k, (HX + 2) * 2 * k, (HZ + 2) * 2 * k);
        x.fillStyle = 'rgba(120,64,30,0.16)';
        for (i = -14; i <= 14; i += 2) x.fillRect(i * 1.5 * k, -(HZ + 2) * k, 1.5 * k, (HZ + 2) * 2 * k);
        for (i = -8; i <= 8; i += 2) x.fillRect(-(HX + 2) * k, i * 1.5 * k, (HX + 2) * 2 * k, 1.5 * k);
        for (s = 0; s < 2; s++) {
          c = (s ? 1 : -1) * LC;
          x.fillStyle = s ? '#7F93E8' : '#E87A97'; rr(x, -(HX - 0.2) * k, (c - LW + 0.15) * k, (HX - 0.2) * 2 * k, (LW - 0.15) * 2 * k, 1.2 * k); x.fill();
          x.lineWidth = 0.22 * k; x.strokeStyle = s ? '#33449E' : '#A8204A'; x.stroke();
          x.lineWidth = 0.06 * k; x.setLineDash([0.5 * k, 0.4 * k]); x.strokeStyle = '#FFFFFF';
          rr(x, -(HX - 0.65) * k, (c - LW + 0.6) * k, (HX - 0.65) * 2 * k, (LW - 0.6) * 2 * k, 0.9 * k); x.stroke(); x.setLineDash([]);
          x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 0.3 * k;
          for (i = -8.5; i <= 9; i += 3.5) { x.beginPath(); x.moveTo((i - 0.35) * k, (c - 0.6) * k); x.lineTo((i + 0.35) * k, c * k); x.lineTo((i - 0.35) * k, (c + 0.6) * k); x.stroke(); }
          // старт и клетчатый финиш
          x.fillStyle = '#FFF4D8'; x.globalAlpha = 0.6; x.beginPath(); x.arc(START * k, c * k, 2.3 * k, 0, TAU); x.fill(); x.globalAlpha = 1;
          for (i = 0; i < 2; i++) for (j = 0; j < 12; j++) { x.fillStyle = (i + j) % 2 ? '#FFFFFF' : '#2B1A3D'; x.fillRect((GOAL + i * 0.55) * k, (c - LW + 0.75 + j * 0.64) * k, 0.55 * k, 0.64 * k); }
          MAP.obs.forEach(function (o) {
            if (o.t === 'puddle') {
              x.fillStyle = '#FFC61A'; x.beginPath(); x.ellipse(o.x * k, c * k, o.rx * k, (LW - 0.5) * k, 0, 0, TAU); x.fill();
              x.strokeStyle = '#C77F00'; x.lineWidth = 0.16 * k; x.stroke();
              x.fillStyle = '#FFE58A';
              [[-0.7, -2, 0.55], [0.8, -0.4, 0.4], [-0.3, 1.4, 0.7], [0.9, 2.4, 0.3]].forEach(function (q) { x.beginPath(); x.ellipse((o.x + q[0]) * k, (c + q[1]) * k, q[2] * k, q[2] * 0.6 * k, -0.4, 0, TAU); x.fill(); });
            } else if (o.t === 'bridge') {
              x.fillStyle = '#8E1F5B'; x.fillRect((o.x - RIVER) * k, (c - LW + 0.2) * k, RIVER * 2 * k, (LW - 0.2) * 2 * k);
              x.strokeStyle = '#C2447F'; x.lineWidth = 0.14 * k;
              for (j = -3.6; j <= 3.6; j += 0.8) { x.beginPath(); for (i = 0; i <= 8; i++) { var px = (o.x - RIVER + i * RIVER / 4) * k, py = (c + j + Math.sin(i * 1.7 + j) * 0.18) * k; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
              x.strokeStyle = '#FFFFFF'; x.lineWidth = 0.12 * k; x.strokeRect((o.x - RIVER) * k, (c - LW + 0.2) * k, RIVER * 2 * k, (LW - 0.2) * 2 * k);
            } else if (o.t === 'pin') {
              x.fillStyle = 'rgba(255,255,255,0.35)'; rr(x, (o.x - o.amp - 0.5) * k, (c - LW + 0.55) * k, (o.amp + 0.5) * 2 * k, (LW - 0.55) * 2 * k, 0.5 * k); x.fill();
              x.fillStyle = 'rgba(43,26,61,0.18)';
              for (j = 0; j < 40; j++) { var a = j * 2.4, d = 0.15 + (j % 7) / 7; x.beginPath(); x.arc((o.x + Math.cos(a) * d * o.amp) * k, (c + Math.sin(a * 1.3) * (LW - 1)) * k, 0.07 * k, 0, TAU); x.fill(); }
            }
          });
        }
      }
      function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
      function groundY(x, z) {
        for (var i = 0; i < bridges.length; i++) {
          var b = bridges[i], d = Math.abs(x - b.x);
          if (d < RIVER + 0.5 && Math.abs(z - b.c) < BZ + 0.1) return 0.34 * clamp((RIVER + 0.5 - d) / 0.6, 0, 1);
        }
        return 0;
      }

      /* ---------------- модели ---------------- */
      function cyl(rt, rb, h, seg) { return new THREE.CylinderGeometry(rt, rb, h, seg || 24); }
      function ball(r) { return new THREE.SphereGeometry(r, 7, 5); }   // мелочь: посыпка, капли крема
      var CAKE = ['#E8B06A', '#8A4B33', '#F6D7A7', '#FF8FAB', '#F9E27D'], ICE = ['#FFF8EE', '#FF6F91', '#7A3B2E', '#FFF8EE', '#FF9DB0'];
      var tierProto = RAD.map(function (r, i) {
        var parts = [P(cyl(r, r, TH * 0.82, 20), CAKE[i], [0, -TH * 0.07, 0]), P(cyl(r * 1.06, r * 1.06, TH * 0.24, 20), ICE[i], [0, TH * 0.38, 0])], j, n = 9;
        for (j = 0; j < n; j++) { var a = j * TAU / n + i; parts.push(P(ball(0.11), ICE[i], [Math.cos(a) * r * 1.02, TH * 0.28 - (j % 3) * 0.06, Math.sin(a) * r * 1.02], null, [1, 1.3 + (j % 3) * 0.3, 1])); }
        for (j = 0; j < 7; j++) { var b = j * TAU / 7 + i * 0.6; parts.push(P(ball(0.07), ['#D7263D', '#3D4FC4', '#2EC4B6', '#FFFFFF'][(i + j) % 4], [Math.cos(b) * r * 0.99, -TH * 0.16, Math.sin(b) * r * 0.99])); }
        return K.build(parts, { shiny: true, outline: 0.045, cast: false });   // тень даёт сам поднос
      });
      var cherryProto = K.cherry();
      var goldProto = K.build([P(new THREE.SphereGeometry(0.4, 18, 14), '#FFC61A', [0, 0.4, 0]), P(cyl(0.05, 0.05, 0.6, 8), '#5C3A1E', [0.12, 0.95, 0], [0, 0, -0.5]),
        P(ball(0.09), '#FFFFFF', [-0.13, 0.55, 0.33])], { shiny: true, outline: 0.04 });
      function trayMesh(col) {
        var parts = [P(cyl(TR, TR * 0.94, 0.2, 40), '#DCE5EE', [0, 0, 0]), P(new THREE.TorusGeometry(TR, 0.13, 8, 40), col, [0, 0.1, 0], [PI / 2, 0, 0]),
          P(cyl(TR * 0.82, TR * 0.82, 0.02, 40), '#FFFFFF', [0, 0.11, 0])];
        return K.build(parts, { shiny: true, outline: 0.05 });
      }
      var handleProto = K.build([P(cyl(0.14, 0.14, 1.25, 10), '#C98B55', [0, 0, 0], [0, 0, PI / 2]), P(ball(0.2), '#8A5A33', [0.62, 0, 0])], { outline: 0.035, cast: false });

      function jarMesh(col) {
        var parts = [P(cyl(0.96, 0.9, 1.7, 28), col, [0, 0.85, 0]), P(cyl(0.99, 0.99, 0.7, 28), '#FFF4D8', [0, 0.85, 0]), P(cyl(0.8, 0.94, 0.25, 28), col, [0, 1.8, 0]),
          P(cyl(0.94, 0.94, 0.3, 28), '#FFD23F', [0, 2.05, 0]), P(cyl(0.7, 0.7, 0.1, 28), '#D7263D', [0, 2.25, 0]), P(ball(0.2), '#FFFFFF', [0, 2.35, 0], null, [1, 0.6, 1])], i;
        for (i = -1; i <= 1; i += 2) { parts.push(P(ball(0.1), '#2B1A3D', [i * 0.28, 0.98, 0.97])); parts.push(P(ball(0.035), '#FFFFFF', [i * 0.28 - 0.03, 1.02, 1.06])); }
        parts.push(P(new THREE.TorusGeometry(0.17, 0.035, 6, 14, PI), '#2B1A3D', [0, 0.78, 1], [0, 0, PI]));
        return K.build(parts, { shiny: true, outline: 0.05 });
      }
      // препятствия: две зеркальные копии
      (function () {
        var pinParts = [P(cyl(PIN_R, PIN_R, 6.8, 24), '#E0A866', [0, 0, 0], [PI / 2, 0, 0])], i, s;
        for (i = -1; i <= 1; i++) pinParts.push(P(cyl(PIN_R + 0.015, PIN_R + 0.015, 0.35, 24), '#D7263D', [0, 0, i * 2.2], [PI / 2, 0, 0]));
        for (i = 0; i < 6; i++) { var a = i * TAU / 6; pinParts.push(P(K.rbox(0.07, 0.07, 6.6, 0.03, 1), '#B57A3C', [Math.cos(a) * PIN_R, Math.sin(a) * PIN_R, 0])); }
        for (i = -1; i <= 1; i += 2) { pinParts.push(P(cyl(0.22, 0.22, 0.9, 12), '#8A5A33', [0, 0, i * 3.8], [PI / 2, 0, 0])); pinParts.push(P(ball(0.3), '#D7263D', [0, 0, i * 4.25])); }
        var pinProto = K.build(pinParts, { outline: 0.05 });
        var ruler = null, post = null, shine = null;
        for (s = 0; s < 2; s++) {
          var c = (s ? 1 : -1) * LC, mz = s ? 1 : -1;
          MAP.obs.forEach(function (o) {
            var m;
            if (o.t === 'pin') { m = pinProto.clone(); m.position.set(o.x, PIN_R, c); scene.add(m); pins.push({ s: s, o: o, x: o.x, vx: 0, c: c, mesh: m }); }
            else if (o.t === 'jar') {
              m = jarMesh(s ? '#3D4FC4' : '#D7263D'); var jz = c + o.off * mz; m.position.set(o.x, 0, jz); scene.add(m);
              jars.push({ s: s, x: o.x, z: jz, r: 0.96, c: c, pass: jz - Math.sign(o.off * mz) * (TR + 1.06), mesh: m, bump: 0 });
            } else if (o.t === 'bridge') {
              if (!ruler) {
                var rp = [P(K.rbox((RIVER + 0.35) * 2, 0.24, BZ * 2, 0.1, 2), '#F2C14E', [0, 0, 0])], j;
                for (j = 0; j <= 20; j++) { var tx = -RIVER + j * RIVER / 10, ln = j % 5 ? 0.35 : 0.65; rp.push(P(new THREE.BoxGeometry(0.07, 0.03, ln), '#2B1A3D', [tx, 0.13, BZ - ln / 2 - 0.05])); }
                ruler = K.build(rp, { shiny: true, outline: 0.045 });
                post = K.build([P(K.rbox(0.8, 0.9, 0.8, 0.14, 2), '#FFFFFF', [0, 0.45, 0]), P(K.rbox(0.5, 0.2, 0.5, 0.08, 1), '#D7263D', [0, 0.98, 0])], { outline: 0.045 });
              }
              m = ruler.clone(); m.position.set(o.x, 0.2, c); scene.add(m); bridges.push({ s: s, x: o.x, c: c, mesh: m });
              [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { var q = post.clone(); q.position.set(o.x + a * (RIVER + 0.35), 0, c + b * (BZ + 1.75)); q.scale.setScalar(0.8); scene.add(q); }); });
            } else if (o.t === 'puddle') {
              if (!shine) shine = new THREE.Mesh(new THREE.CircleGeometry(1, 36), K.lit({ color: K.color('#FFD23F'), transparent: true, opacity: 0.42, roughness: 0.08, depthWrite: false }));
              m = shine.clone(); m.rotation.x = -PI / 2; m.position.set(o.x, 0.03, c); m.scale.set(o.rx * 0.97, LW - 0.55, 1); scene.add(m);
              puddles.push({ s: s, x: o.x, c: c, rx: o.rx, rz: LW - 0.5 });
            }
          });
        }
      })();

      // гости ждут за финишем
      var guests = [0, 1].map(function (s) {
        var c = (s ? 1 : -1) * LC, look = WARDROBE.randomLook(); look.hat = 'crown';
        var J = K.jelly(look, { r: 1.25, facing: -PI / 2 }); J.group.position.set(15.5, 0, c); scene.add(J.group);
        var plate = K.plate(1.15); plate.position.set(13.9, 0.02, c + 2.6); scene.add(plate);
        return { J: J, c: c, cheer: 0 };
      });

      // кляксы на столе там, где что-то упало
      var SPL = 40, splG = new THREE.CircleGeometry(1, 14); splG.rotateX(-PI / 2);
      var splats = new THREE.InstancedMesh(splG, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), SPL), splN = 0;
      splats.frustumCulled = false; splats.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      (function () { for (var i = 0; i < SPL; i++) { _m.makeScale(0, 0, 0); splats.setMatrixAt(i, _m); splats.setColorAt(i, K.color('#FFF8EE')); } })();
      scene.add(splats);
      function splat(x, z, r, col) {
        var y = groundY(x, z) + 0.05;
        for (var i = 0; i < 4; i++) {
          var k = splN++ % SPL, a = Math.random() * TAU, d = i ? r * 0.9 : 0, q = i ? r * rnd(0.2, 0.4) : r;
          _m.compose(_p.set(x + Math.cos(a) * d, y + k * 0.0004, z + Math.sin(a) * d), _q.identity(), _s.set(q, 1, q));
          splats.setMatrixAt(k, _m); splats.setColorAt(k, K.color(col));
        }
        splats.instanceMatrix.needsUpdate = true; splats.instanceColor.needsUpdate = true;
      }

      /* ---------------- команды ---------------- */
      var T = [], clock = 0, started = false, goldTold = false;
      var dbg = G.trayDbg = { trips: [0, 0], lost: [0, 0], fallen: [0, 0], cherry: [0, 0], pin: [0, 0], jar: [0, 0], hops: [0, 0], pts: [0, 0], log: [] };

      function makeTeam(s) {
        var c = (s ? 1 : -1) * LC;
        var t = { s: s, c: c, x: START, z: c, vx: 0, vz: 0, wx: 0, wz: 0, y: 0, vy: 0, lx: 0, lz: 0, ax: 0, az: 0, D: 0, hold: 0, state: 'go', st: 0, trip: 0,
          sx: 0, sz: 1, n: 0, need: 1, lifts: 0, mates: A.teams[s].members, golden: false, cherry: true, alive: TIERS, drop: 1, phase: s * 1.7,
          hum: { x: 0, z: 0, on: false, hold: 0, lift: 9 }, ai: { x: 0, z: 0, hold: false, lift: 0, liftCd: 0, miss: {}, jerk: -1 }, warn: 0 };
        t.tray = trayMesh(A.teams[s].col); scene.add(t.tray);
        t.tiers = tierProto.map(function (m) { var q = m.clone(); scene.add(q); return { mesh: q, fly: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, h: TH, col: '' }; });
        t.tiers.forEach(function (q, i) { q.col = ICE[i]; q.mark = ['#C98B55', '#8A4B33', '#E0A15E', '#FF5C8A', '#F2B705'][i]; q.r = RAD[i]; });
        var red = cherryProto.clone(), gold = goldProto.clone(); red.scale.setScalar(1.05); scene.add(red, gold); gold.visible = false;
        t.ch = { mesh: red, red: red, gold: gold, fly: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, h: 0, col: '#C8102E', r: 0.35 };
        return t;
      }
      function newCake(t) {
        t.alive = TIERS; t.cherry = true; t.D = 0; t.lx = t.lz = t.ax = t.az = 0; t.drop = 0;
        t.golden = G.left < 22 && A.teams[t.s].score + 5 < A.teams[1 - t.s].score;
        t.ch.mesh = t.golden ? t.ch.gold : t.ch.red; t.ch.red.visible = !t.golden; t.ch.gold.visible = t.golden;
        t.ch.fly = false; t.ch.mesh.scale.setScalar(1);
        t.tiers.forEach(function (q) { q.fly = false; q.mesh.visible = true; q.mesh.scale.setScalar(1); });
        t.ai.miss = {};
        if (t.golden && !goldTold) { goldTold = true; A.say0('Отстающим — золотая вишня: целых +4!', 3); G.sfx('fanfare', { vol: 0.35, pitch: 1.5 }); }
      }

      /* ---------------- падения ---------------- */
      function fling(t, q, power) {
        var d = Math.hypot(t.sx, t.sz) || 1, dx = t.sx / d, dz = t.sz / d;
        q.fly = true; q.x = q.mesh.position.x; q.y = q.mesh.position.y; q.z = q.mesh.position.z;
        q.vx = t.vx * 0.6 + dx * power + rnd(-0.6, 0.6); q.vz = t.vz * 0.6 + dz * power + rnd(-0.6, 0.6); q.vy = rnd(2.5, 4);
        q.rx = q.mesh.rotation.x; q.rz = q.mesh.rotation.z; q.wx = dz * rnd(2, 5); q.wz = -dx * rnd(2, 5);
      }
      function dropCherry(t) {
        if (!t.cherry) return;
        t.cherry = false; dbg.cherry[t.s]++; fling(t, t.ch, 3.4); G.sfx('plop', { vol: 0.5, pitch: 1.5 });
        var p = pick(t.mates); if (p) A.say(p, 'Вишенка!', 1);
      }
      function dropTier(t) {
        if (t.alive <= 0) return;
        if (t.cherry) { dropCherry(t); return; }
        var q = t.tiers[--t.alive]; dbg.fallen[t.s]++;
        fling(t, q, 2.8);
        A.fx.burst('drops', { x: q.x, y: q.y, z: q.z }, { color: q.col, n: 9, power: 0.45 });
        G.sfx('splat', { vol: 0.45, pitch: 1.25 - t.alive * 0.06 });
        t.mates.forEach(function (p) { G.buzz(p, 90); });
        var m = pick(t.mates); if (m) A.say(m, pick(t.alive ? LINES.hit : LINES.drop), 1.1);
        if (!t.alive) {
          t.state = 'lost'; t.st = 0; dbg.lost[t.s]++;
          A.pop('Плюх!', t.x + 2.5, 5, t.z, A.teams[t.s].col, 44); A.shake(0.25);
          t.mates.forEach(function (p) { p.data.J.hit(0.45); });
        }
      }
      function hurt(t, dmg, kx, kz) {
        t.ax += kx; t.az += kz;
        t.D += dmg * (1 - t.hold * 0.35);
        var l = Math.hypot(kx, kz); if (l > 0.1) { t.sx = kx / l; t.sz = kz / l; }
        if (dmg > 0.2) { A.shake(0.2 + dmg * 0.2); t.mates.forEach(function (p) { p.data.J.poke(-t.sx, -t.sz, 0.75); }); }
      }
      function flyStep(q, dt) {
        if (!q.fly || !q.mesh.visible) return;
        var rest = groundY(q.x, q.z) + q.h * 0.3;
        if (q.vy === 0 && q.y <= rest + 0.01) return;
        q.vy -= 24 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rx += q.wx * dt; q.rz += q.wz * dt;
        q.x = clamp(q.x, -HX, HX); q.z = clamp(q.z, -HZ, HZ);
        if (q.y <= rest) {
          q.y = rest; q.vy = 0; q.rx *= 0.1; q.rz *= 0.1;
          q.mesh.scale.set(1.12, 0.55, 1.12);
          splat(q.x, q.z, q.r * 1.05, q.mark || q.col);
          A.fx.burst('drops', { x: q.x, y: q.y + 0.2, z: q.z }, { color: q.col, n: 6, power: 0.3 });
          G.sfx('plop', { vol: 0.3, pitch: 0.8 });
        }
        q.mesh.position.set(q.x, q.y, q.z); q.mesh.rotation.set(q.rx, 0, q.rz);
      }

      /* ---------------- доставка ---------------- */
      function deliver(t) {
        var bonus = t.cherry ? (t.golden ? 4 : 2) : 0, n = t.alive + bonus;
        t.state = 'done'; t.st = 0; dbg.trips[t.s]++; dbg.pts[t.s] += n;
        A.goal(t.s, n, null); t.mates.forEach(function (p) { p.score += n; G.buzz(p, 60); });
        var g = guests[t.s]; g.cheer = 1.4; g.J.celebrate();
        A.pop('+' + n, t.x + 1.5, 5, t.z, A.teams[t.s].col, 52);
        if (t.alive === TIERS && t.cherry) { A.pop('Целый торт!', t.x - 2, 8, t.z, '#E0A100', 40); G.sfx('fanfare', { vol: 0.5 }); } else G.sfx('coin', { vol: 0.6 });
        var m = pick(t.mates); if (m) A.say(m, pick(LINES.good), 1.2);
        A.fx.burst('confetti', { x: 14.5, y: 3, z: t.c }, { n: 18, colors: [A.teams[t.s].col, '#FFFFFF', '#FFD23F'] });
        A.fx.burst('hearts', { x: 15.5, y: 3.4, z: t.c }, { n: 5 });
      }

      /* ---------------- шаг подноса ---------------- */
      function inputs(t, dt) {
        var sw = 0, sx = 0, sz = 0, sm = 0, hw = 0, htot = 0, lifts = 0, h = t.hum, hx = 0, hz = 0, hn = 0, hh = 0, i;
        h.lift += dt;
        for (i = 0; i < t.mates.length; i++) {
          var p = t.mates[i], d = p.data, inp = A.inp(p), bot = p.bot || p.offline;
          var x = inp.x, z = inp.y, l = Math.hypot(x, z);
          if (l > 1) { x /= l; z /= l; l = 1; }
          if (l < 0.15) x = z = l = 0;
          d.sx = x; d.sz = z; d.hold = !!inp.a;
          d.idle = l || inp.a || inp.bPressed ? 0 : d.idle + dt;
          // человек весит больше бота; бросил джойстик — секунду притормаживает, потом просто держится за поднос
          var w = bot ? 1 : d.idle > 0.9 ? 0 : HW;
          sw += w; sx += x * w; sz += z * w; sm += l * w; htot += w; if (inp.a) hw += w;
          if (!bot && d.idle <= 0.9) { hn++; hx += x; hz += z; if (inp.a) hh++; }
          if (inp.bPressed && t.state === 'go') {
            d.liftT = 0.5; if (!bot) h.lift = 0;
            if (t.y <= 0) { d.vlift = 5; G.sfx('pop', { vol: 0.25, pitch: 1.4 }); }
          }
          if (d.liftT > 0) { d.liftT -= dt; lifts++; }
        }
        h.on = hn > 0; h.x = hn ? hx / hn : 0; h.z = hn ? hz / hn : 0; h.hold = hh ? h.hold + dt : 0;
        t.lifts = lifts;
        var out = t.out;
        out.x = sw ? sx / sw : 0; out.z = sw ? sz / sw : 0;
        out.clash = sm > 0.01 ? clamp(1 - Math.hypot(sx, sz) / sm, 0, 1) * (sm / sw) : 0;
        t.hold += ((htot ? hw / htot : 0) - t.hold) * Math.min(1, dt * 10);
      }

      function stepTray(t, dt) {
        var i, j, o;
        var go = t.state === 'go', h = t.hold, air = t.y > 0.35;
        if (go && t.lifts >= t.need && t.y <= 0 && t.vy <= 0) {
          t.vy = 10; t.y = 0.001; dbg.hops[t.s]++;
          t.mates.forEach(function (p) { p.data.liftT = 0; });
          G.sfx('boing', { vol: 0.45, pitch: 0.85 }); A.fx.burst('dust', { x: t.x, y: groundY(t.x, t.z) + 0.2, z: t.z }, { n: 8, power: 0.4 });
        }
        if (t.y > 0 || t.vy > 0) {
          t.vy -= 24 * dt; t.y += t.vy * dt;
          if (t.y <= 0) {
            t.y = 0; t.vy = 0;
            var a = rnd(0, TAU), k = 2.7 * (1 - h * 0.6); t.ax += Math.cos(a) * k; t.az += Math.sin(a) * k;
            G.sfx('bump', { vol: 0.3 }); A.fx.burst('dust', { x: t.x, y: groundY(t.x, t.z) + 0.2, z: t.z }, { n: 6, power: 0.35 });
          }
        }
        if (!go) return carry(t, dt);

        var oil = false, rock = false;
        for (i = 0; i < puddles.length; i++) { o = puddles[i]; if (o.s === t.s && !air && Math.pow((t.x - o.x) / o.rx, 2) + Math.pow((t.z - o.c) / o.rz, 2) < 1) oil = true; }

        // скорость тянется к тому, что хочет команда
        var slow = 1 - 0.85 * h, tvx, tvz;
        var soft = Math.min(1, dt * 8); t.wx += (t.out.x - t.wx) * soft; t.wz += (t.out.z - t.wz) * soft;   // руки чуть смягчают рывок стика
        tvx = t.wx * VMAX * slow; tvz = t.wz * VMAX * slow;
        var rate = oil ? 0.8 : 4.2, ax = (tvx - t.vx) * rate, az = (tvz - t.vz) * rate, al = Math.hypot(ax, az), cap = 13 - 7 * h;
        if (al > cap) { ax *= cap / al; az *= cap / al; }
        var pvx = t.vx, pvz = t.vz;
        t.vx += ax * dt; t.vz += az * dt;
        var ox = t.x, oz = t.z;
        t.x += t.vx * dt; t.z += t.vz * dt;

        // мостик: только по линейке
        for (i = 0; i < bridges.length; i++) {
          o = bridges[i]; if (o.s !== t.s) continue;
          var half = RIVER + 0.4, room = BZ - TR * 0.62;
          if (Math.abs(t.x - o.x) < half) {
            if (Math.abs(ox - o.x) >= half && Math.abs(t.z - o.c) > room + 0.15) {   // мимо въезда
              var side = t.x < o.x ? -1 : 1, v = Math.abs(t.vx);
              t.x = o.x + side * half;
              if (v > 2.2) hurt(t, (v - 2.2) * 0.07, -side * v * 0.8, 0);
              t.vx = 0; t.nudge = 0.3;
            } else {
              rock = true;
              var dz = t.z - o.c;
              if (Math.abs(dz) > room) { t.z -= Math.sign(dz) * Math.min(Math.abs(dz) - room, dt * 4); if (t.vz * dz > 0) { if (Math.abs(t.vz) > 2.5) hurt(t, 0.05, 0, t.vz * 0.6); t.vz = 0; } }
            }
          }
        }
        // банки
        for (i = 0; i < jars.length; i++) {
          o = jars[i]; if (o.s !== t.s) continue;
          var ex = t.x - o.x, ez = t.z - o.z, e = Math.hypot(ex, ez), lim = o.r + TR;
          if (e >= lim || e < 1e-6 || t.y > 2.4) continue;
          ex /= e; ez /= e;
          var vn = t.vx * ex + t.vz * ez;
          // упёрлись и тянут дальше — поднос обкатывает банку со свободной стороны, а не застревает
          if (Math.hypot(t.out.x, t.out.z) > 0.2) {
            t.z = clamp(t.z + clamp((o.pass - t.z) * 3, -1, 1) * 3.2 * dt, t.c - ZMAX, t.c + ZMAX);
            var q = t.z - o.z; t.x = o.x + (t.x < o.x ? -1 : 1) * Math.sqrt(Math.max(0, lim * lim - q * q));
          } else { t.x = o.x + ex * lim; t.z = o.z + ez * lim; }
          if (vn >= 0) continue;
          t.vx -= vn * ex * 1.25; t.vz -= vn * ez * 1.25;
          if (vn < -1.6) {
            hurt(t, (-vn - 1.6) * 0.15, -ex * vn * 1.1, -ez * vn * 1.1); o.bump = 1; dbg.jar[t.s]++;
            G.sfx('bump', { vol: 0.55, pitch: 1.2 }); G.sfx('wobble', { vol: 0.3 });
          }
        }
        // скалка
        for (i = 0; i < pins.length; i++) {
          o = pins[i]; if (o.s !== t.s) continue;
          var gap = Math.abs(t.x - o.x);
          if (gap > 2.6) o.hit = false;
          else if (gap < 1.5 && t.y > 0.6) o.hit = true;   // перепрыгнули
          else if (!o.hit && gap < 1.05 && t.y < 0.6) {
            o.hit = true; dbg.pin[t.s]++;
            var dir = t.x < o.x ? -1 : 1;
            hurt(t, 1.05, dir * 6, rnd(-2, 2)); t.vx *= 0.35; t.vy = 5.5; t.y = 0.01;
            G.sfx('bump', { vol: 0.7 }); G.sfx('splat', { vol: 0.35, pitch: 1.5 }); A.fx.burst('stars', { x: o.x, y: 1.4, z: t.z }, { n: 7, power: 0.7 });
            A.pop('Бум!', t.x, 5, t.z, '#D7263D', 40);
          }
        }
        var zlo = t.c - ZMAX, zhi = t.c + ZMAX;
        if (t.z < zlo || t.z > zhi) { if (Math.abs(t.vz) > 3) hurt(t, (Math.abs(t.vz) - 3) * 0.06, 0, t.vz * 0.6); t.z = clamp(t.z, zlo, zhi); t.vz = 0; }
        if (t.x < START - 1) { t.x = START - 1; t.vx = Math.max(0, t.vx); }

        /* качка: пружина, которую толкают рывки, шаги, масло и мостик */
        var sp = Math.hypot(t.vx, t.vz) / VMAX, ph = clock * W * 1.04 + t.phase, calm = 1 - 0.75 * h;
        var rax = dt > 0 ? (t.vx - pvx) / dt : 0, raz = dt > 0 ? (t.vz - pvz) / dt : 0, ral = Math.hypot(rax, raz);
        if (ral > cap) { rax *= cap / ral; raz *= cap / ral; }   // удары о стенки считает hurt
        var fx = -rax * 1.38, fz = -raz * 1.38;
        var bob = 6.2 * sp * sp * sp * sp * calm * Math.sin(ph);
        fz += bob; fx += bob * 0.35;
        if (oil) { fz += Math.sin(clock * 4.3 + t.phase) * 7 * sp * calm; fx += Math.cos(clock * 3.1) * 3 * sp * calm; }
        if (rock) fz += Math.sin(ph) * 4.4 * (0.3 + 0.7 * sp) * calm;
        // тянут в разные стороны — поднос дёргается
        if (t.out.clash > 0.12) { fz += Math.sin(clock * 11 + t.phase) * 7 * t.out.clash * calm; fx += Math.cos(clock * 9) * 7 * t.out.clash * calm; }
        var zeta = 0.14 + 1.25 * h;
        t.ax += (fx - W2 * t.lx - 2 * zeta * W * t.ax) * dt; t.az += (fz - W2 * t.lz - 2 * zeta * W * t.az) * dt;
        t.lx += t.ax * dt; t.lz += t.az * dt;
        var L = Math.hypot(t.lx, t.lz);
        if (L > 1.6) { t.lx *= 1.6 / L; t.lz *= 1.6 / L; L = 1.6; }
        if (L > 0.2) { var m = Math.min(1, dt * 7); t.sx += (t.lx / L - t.sx) * m; t.sz += (t.lz / L - t.sz) * m; }
        if (L > THR) t.D += (L - THR) * 2.4 * dt;
        if (sp > 0.84) t.D += (sp - 0.84) * 2 * dt;   // несётесь сломя голову — коржи сползают сами
        t.D = Math.max(0, t.D - (0.015 + 0.22 * h) * dt);
        if (t.cherry && (L > 1.1 || t.D > 0.55)) { var over = t.D > 0.55; dropCherry(t); if (over) t.D -= 0.35; }
        if (t.D >= 1) { t.D -= 1; dropTier(t); }
        t.warn -= dt;
        if (t.warn <= 0 && (L > 0.75 || t.D > 0.7)) { t.warn = 1.4; G.sfx('wobble', { vol: 0.25, pitch: 1.3 - t.s * 0.2 }); var p = pick(t.mates); if (p && !p.data.emo) A.say(p, 'Шатается!', 0.8); }

        if (t.x >= GOAL && t.state === 'go') deliver(t);
      }

      // пока не несут: радуемся, потом бегом обратно на старт за новым тортом
      function carry(t, dt) {
        t.st += dt;
        t.vx *= Math.exp(-8 * dt); t.vz *= Math.exp(-8 * dt);
        t.lx *= Math.exp(-6 * dt); t.lz *= Math.exp(-6 * dt); t.ax = t.az = 0;
        if (t.state === 'done' || t.state === 'lost') {
          t.x += t.vx * dt; t.z += t.vz * dt;
          if (t.st > (t.state === 'done' ? 0.75 : 0.55)) {
            t.state = 'back'; t.st = 0; t.fx0 = t.x; t.fz0 = t.z; t.alive = 0; t.cherry = false;
            t.tiers.forEach(function (q) { if (!q.fly) q.mesh.visible = false; }); if (!t.ch.fly) t.ch.mesh.visible = false;
            G.sfx('whoosh', { vol: 0.25, pitch: 1.3 });
          }
        } else if (t.state === 'back') {
          var u = Math.min(1, t.st / 0.95), k = ease(u), px = t.x, pz = t.z;
          t.x = t.fx0 + (START - t.fx0) * k; t.z = t.fz0 + (t.c - t.fz0) * k;
          t.vx = dt > 0 ? (t.x - px) / dt : 0; t.vz = dt > 0 ? (t.z - pz) / dt : 0;
          if (u >= 1) { t.vx = t.vz = t.wx = t.wz = 0; t.state = 'go'; t.trip++; newCake(t); G.sfx('pop', { vol: 0.4 }); }
        }
      }

      /* ---------------- куда встать и что где нарисовать ---------------- */
      function seat(t, dt) {
        var squeeze = 1, i, o;
        for (i = 0; i < bridges.length; i++) { o = bridges[i]; if (o.s === t.s) squeeze = 1 - 0.36 * clamp((RIVER + 3 - Math.abs(t.x - o.x)) / 1.6, 0, 1); }
        var gy = groundY(t.x, t.z), speed = Math.hypot(t.vx, t.vz);
        for (i = 0; i < t.mates.length; i++) {
          var p = t.mates[i], d = p.data, b = d.b;
          var x = t.x + Math.cos(d.ang) * HR, z = t.z + Math.sin(d.ang) * HR * squeeze;
          for (var j = 0; j < jars.length; j++) {   // банку обегают
            o = jars[j]; if (o.s !== t.s) continue;
            var ex = x - o.x, ez = z - o.z, e = Math.hypot(ex, ez), lim = o.r + 0.95;
            if (e < lim && e > 1e-4) { x = o.x + ex / e * lim; z = o.z + ez / e * lim; }
          }
          // перешагивает скалку сам
          var hop = 0;
          for (j = 0; j < pins.length; j++) { o = pins[j]; if (o.s === t.s) { var g = Math.abs(x - o.x); if (g < 1.5) hop = Math.max(hop, (1 - g * g / 2.25) * 1.2); } }
          if (d.vlift || d.own > 0) { d.own += (d.vlift || 0) * dt; d.vlift -= 30 * dt; if (d.own <= 0) d.own = d.vlift = 0; }
          d.hop += (hop - d.hop) * Math.min(1, dt * 16);
          var y = groundY(x, z) + Math.max(t.y, d.own, d.hop), py = b.y;
          b.vx = dt > 0 ? clamp((x - b.x) / dt, -20, 20) : 0; b.vz = dt > 0 ? clamp((z - b.z) / dt, -20, 20) : 0;
          b.x = x; b.z = z; b.y = y + R; b.vy = dt > 0 ? clamp((b.y - py) / dt, -20, 20) : 0;
          b.grounded = t.y <= 0 && d.own <= 0 && d.hop < 0.2;
          // смотрит, куда тянет; держит — на торт
          var want = d.hold && t.state === 'go' ? Math.atan2(t.x - x, t.z - z) : d.sx || d.sz ? Math.atan2(d.sx, d.sz) : speed > 0.8 ? Math.atan2(t.vx, t.vz) : Math.atan2(t.x - x, t.z - z);
          b.facing = want;
          d.duck += ((d.hold && t.state === 'go' ? 0.74 : 1) - d.duck) * Math.min(1, dt * 14);
          d.J.group.scale.set(2 - d.duck > 1.14 ? 1.14 : 2 - d.duck, d.duck, 2 - d.duck > 1.14 ? 1.14 : 2 - d.duck);
          d.handle.position.set((x + t.x) / 2 + Math.cos(d.ang) * 0.1, gy + t.y + TY - 0.05, (z + t.z) / 2);
          var hdx = x - t.x, hdz = z - t.z, hl = Math.hypot(hdx, hdz);
          d.handle.rotation.y = Math.atan2(-hdz, hdx); d.handle.scale.x = Math.max(0.5, (hl - 1.5) / 1.1);
          d.handle.position.x = t.x + hdx / hl * (TR + (hl - TR - 0.7) / 2); d.handle.position.z = t.z + hdz / hl * (TR + (hl - TR - 0.7) / 2);
        }
      }

      function cake(t, dt) {
        var base = groundY(t.x, t.z) + t.y + TY - (t.state === 'go' ? t.hold * 0.25 : 0) + Math.sin(clock * 11 + t.phase) * 0.04 * Math.min(1, Math.hypot(t.vx, t.vz) / 3);
        t.tray.position.set(t.x, base, t.z); t.tray.rotation.set(t.lz * 0.07, 0, -t.lx * 0.07);
        t.drop = Math.min(1, t.drop + dt * 3.2);
        var ox = t.x, oz = t.z, y = base + 0.1, i, q;
        for (i = 0; i < TIERS; i++) {
          q = t.tiers[i]; if (q.fly) { flyStep(q, dt); continue; }
          if (i >= t.alive) continue;
          var up = i + 1, slide = Math.min(1.1, t.D) * (i === t.alive - 1 ? 0.42 : 0.07 * i);
          ox += t.lx * 0.075 * up + t.sx * slide * 0.6; oz += t.lz * 0.075 * up + t.sz * slide * 0.6;
          var fall = (1 - t.drop) * (1 - t.drop) * (2 + i * 1.2);
          q.mesh.position.set(ox, y + TH / 2 + fall, oz);
          q.mesh.rotation.set(t.lz * 0.05 * up + (i === t.alive - 1 ? t.sz * t.D * 0.2 : 0), 0, -t.lx * 0.05 * up - (i === t.alive - 1 ? t.sx * t.D * 0.2 : 0));
          q.mesh.visible = true;
          y += TH;
        }
        var c = t.ch;
        if (c.fly) flyStep(c, dt);
        else if (t.cherry) { c.mesh.position.set(ox + t.lx * 0.16, y + (1 - t.drop) * 9, oz + t.lz * 0.16); c.mesh.rotation.set(t.lz * 0.4, t.golden ? clock * 3 : 0, -t.lx * 0.4); c.mesh.visible = true; }
        t.top = y;
      }

      /* ---------------- боты: общий план команды ---------------- */
      function plan(t, dt) {
        var ai = t.ai, i, o, tz = t.c, xk = 1, lift = false, sp = 0.6 + LV * 0.18;
        // слабые боты иногда «срываются» и несутся
        ai.jerk -= dt;
        if (ai.jerk < -2 && Math.random() < dt * (1 - LV) * 0.5) ai.jerk = rnd(0.7, 1.4);
        if (ai.jerk > 0) sp = 1;
        ai.liftCd -= dt; ai.lift -= dt; t.nudge -= dt;
        function miss(key) { if (ai.miss[key] == null) ai.miss[key] = Math.random() < (1 - LV) * 0.5; return ai.miss[key]; }
        for (i = 0; i < jars.length; i++) {
          o = jars[i]; if (o.s !== t.s) continue;
          var d = o.x - t.x;
          if (d > -1.4 && d < 7) { tz = o.pass; var off = Math.abs(t.z - tz); if (off > 0.35 && d < 4.6) xk = Math.min(xk, d < 3.2 ? 0.05 : 0.35); break; }
        }
        for (i = 0; i < bridges.length; i++) {
          o = bridges[i]; if (o.s !== t.s) continue;
          var bd = o.x - t.x;
          if (bd > -RIVER - 0.5 && bd < RIVER + 4) { tz = t.c; if (bd > RIVER && bd < RIVER + 2.2 && Math.abs(t.z - t.c) > 0.5) xk = 0.08; sp *= 0.9; }
        }
        for (i = 0; i < pins.length; i++) {
          o = pins[i]; if (o.s !== t.s) continue;
          var gap = o.x - t.x, close = t.vx - o.vx;
          if (gap > 5 || gap < -2.6) continue;
          if (miss('pin' + i)) continue;
          // прыгать пора перед самой скалкой
          var near = 1.25 + Math.abs(close) * 0.13;
          if ((gap > 0 && close > 0.3 && gap < near) || (gap < 0 && close < -0.3 && -gap < near)) lift = true;
          if (gap > 1.9 && gap < 3.2 && o.vx > 0.8) xk = Math.min(xk, 0.75);
        }
        for (i = 0; i < puddles.length; i++) {
          o = puddles[i]; if (o.s !== t.s) continue;
          var edge = o.x - o.rx - t.x;
          if (edge < 0.5 && edge > -0.5 && t.vx > 2.2 && !miss('oil' + i)) lift = true;
          if (edge < 2.5 && edge > -o.rx * 2) sp *= 0.85;
        }
        if (lift && t.y <= 0 && ai.liftCd <= 0) { ai.lift = 0.16; ai.liftCd = 0.9; }
        var shake = Math.hypot(t.lx, t.lz) + Math.hypot(t.ax, t.az) / W * 0.5 + t.D * 0.25;
        if (!ai.hold && shake > 1.15 - LV * 0.35) ai.hold = ai.jerk <= 0;
        else if (ai.hold && shake < 0.45 + (1 - LV) * 0.2) ai.hold = false;
        sp *= 1 - clamp(shake - 0.35, 0, 0.6) * (0.15 + LV * 0.5);
        var dx = 1, dz = clamp((tz - t.z) * 0.75, -1.3, 1.3), l = Math.hypot(dx, dz);
        dx = dx / l * sp * xk; dz = dz / Math.max(1, l * 0.8) * sp;
        if (t.nudge > 0) dx = -0.35;
        // опытные разгоняются плавно, новички дёргают
        var k = 1 - Math.exp(-(6 - LV * 3) * dt);
        ai.x += (dx - ai.x) * k; ai.z += (dz - ai.z) * (1 - Math.exp(-5 * dt));
        if (t.state !== 'go') ai.x = ai.z = 0;
      }

      function bot(p) {
        var d = p.data, t = T[d.team], inp = p.inp; if (!t) return;
        if (t.state !== 'go') { inp.x = inp.y = 0; inp.a = inp.b = false; return; }
        var ai = t.ai, h = t.hum, x = ai.x, z = ai.z;
        if (h.on) {   // прислушиваются к живому; если он тянет совсем не туда — спорят
          var f = h.x * ai.x + h.z * ai.z < -0.1 ? 0.2 : 0.6;
          x = x * (1 - f) + h.x * f; z = z * (1 - f) + h.z * f;
        }
        inp.x = x + Math.sin(clock * 1.7 + d.idx * 2.3) * 0.08 * (1.2 - LV);
        inp.y = z + Math.cos(clock * 1.3 + d.idx * 1.9) * 0.08 * (1.2 - LV);
        inp.a = ai.hold || h.hold > 0.12 + d.lag;
        inp.b = (ai.lift > 0 && ai.lift < 0.16 - d.lag * 0.3) || (h.lift > d.lag && h.lift < d.lag + 0.15);
      }

      /* ---------------- кадр ---------------- */
      function obstacles(dt) {
        var i, o;
        for (i = 0; i < pins.length; i++) {
          o = pins[i]; var px = o.x;
          o.x = o.o.x + Math.sin(clock * 1.15) * o.o.amp; o.vx = dt > 0 ? (o.x - px) / dt : 0;
          o.mesh.position.x = o.x; o.mesh.rotation.z = -o.x / PIN_R;
        }
        for (i = 0; i < jars.length; i++) { o = jars[i]; if (o.bump > 0) { o.bump = Math.max(0, o.bump - dt * 2.4); o.mesh.rotation.z = Math.sin(o.bump * 16) * o.bump * 0.18; } }
        for (i = 0; i < bridges.length; i++) { o = bridges[i]; var on = T[o.s] && Math.abs(T[o.s].x - o.x) < RIVER + 1; o.mesh.rotation.x = Math.sin(clock * W * 1.04 + o.s * 1.7) * (on ? 0.07 : 0.02); }
        for (i = 0; i < guests.length; i++) {
          var g = guests[i], t = T[i];
          g.cheer -= dt;
          if (t && g.cheer <= 0) { _w.set(t.x, 2, t.z); g.J.lookAt(_w); if (Math.random() < dt * 0.15) g.J.celebrate(); }
          g.J.update(dt, { x: 15.5, y: 0, z: g.c, vx: 0, vy: 0, vz: 0, grounded: true, facing: -PI / 2 + 0.35, ground: 0 });
        }
      }

      /* ---------------- 2D поверх: стрелки «кто куда тянет» ---------------- */
      function arrow(ctx, x, y, ux, uy, len, col, wide) {
        var nx = -uy, ny = ux, a = 12, b = len, h = b - wide * 1.9;
        ctx.beginPath();
        ctx.moveTo(x + ux * a + nx * wide * 0.5, y + uy * a + ny * wide * 0.5);
        ctx.lineTo(x + ux * h + nx * wide * 0.5, y + uy * h + ny * wide * 0.5);
        ctx.lineTo(x + ux * h + nx * wide * 1.3, y + uy * h + ny * wide * 1.3);
        ctx.lineTo(x + ux * b, y + uy * b);
        ctx.lineTo(x + ux * h - nx * wide * 1.3, y + uy * h - ny * wide * 1.3);
        ctx.lineTo(x + ux * h - nx * wide * 0.5, y + uy * h - ny * wide * 0.5);
        ctx.lineTo(x + ux * a - nx * wide * 0.5, y + uy * a - ny * wide * 0.5);
        ctx.closePath();
        ctx.lineWidth = 5; ctx.strokeStyle = G.INK; ctx.stroke(); ctx.fillStyle = col; ctx.fill();
      }
      function compass(ctx, t) {
        if (t.state !== 'go') return;
        var c = G.three.project(_v.set(t.x, t.top + 2.3, t.z)); if (c.visible === false) return;
        ctx.save(); ctx.lineJoin = 'round';
        for (var i = 0; i < t.mates.length; i++) {
          var p = t.mates[i], d = p.data, l = Math.hypot(d.sx, d.sz); if (l < 0.2 || d.hold) continue;
          var l2 = Math.hypot(d.sx, d.sz * 0.78), ux = d.sx / l2, uy = d.sz * 0.78 / l2, me = !(p.bot || p.offline), side = (i - (t.n - 1) / 2) * 12;
          arrow(ctx, c.x - uy * side, c.y + ux * side, ux, uy, 28 + 22 * Math.min(1, l) + (me ? 8 : 0), p.color, me ? 9 : 6);
        }
        ctx.beginPath(); ctx.arc(c.x, c.y, 9, 0, TAU); ctx.fillStyle = A.teams[t.s].col; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
        var msg = t.lifts && t.lifts < t.need && t.y <= 0 ? 'Поднять: ' + t.lifts + '/' + t.need : t.hold > 0.45 ? 'Держим!' : '';
        if (msg) G.draw.text(ctx, msg, c.x, c.y - 30, { size: 24, font: 'hand', color: '#FFE9A8', outline: 6 });
        ctx.restore();
      }

      return {
        start: function () {
          A.join(function (p) {
            var s = p.data.team, mates = A.teams[s].members, a = angles(mates.length)[mates.indexOf(p)];
            return { x: START + Math.cos(a) * HR, z: (s ? 1 : -1) * LC + Math.sin(a) * HR, face: PI / 2 };
          });
          T = [makeTeam(0), makeTeam(1)];
          dbg.T = T; dbg.jars = jars; dbg.pins = pins;
          T.forEach(function (t) {
            var list = angles(t.mates.length);
            t.n = t.mates.length; t.need = Math.max(1, Math.ceil(t.n / 2)); t.out = { x: 0, z: 0, clash: 0 };
            t.mates.forEach(function (p, i) {
              var d = p.data; d.ang = list[i]; d.sx = d.sz = 0; d.hold = false; d.idle = 9; d.liftT = 0; d.own = 0; d.vlift = 0; d.hop = 0; d.duck = 1; d.lag = 0.04 + Math.random() * 0.1;
              d.handle = handleProto.clone(); scene.add(d.handle);
              d.tagUp = 0;
            });
            newCake(t); t.drop = 1; seat(t, 0); cake(t, 0);
          });
          obstacles(0); A.anim(0);
        },
        update: function (dt) {
          if (!started) {
            started = true;
            G.players.forEach(function (p) { p.data.J.lookAt(null); });
            A.say0('Несите торт гостю! «А» — держать, «Б» — поднять', 4); G.sfx('whistle', { vol: 0.5 });
          }
          if (A.over) return;
          clock += dt;
          obstacles(dt);
          for (var i = 0; i < 2; i++) { var t = T[i]; inputs(t, dt); stepTray(t, dt); plan(t, dt); seat(t, dt); cake(t, dt); }
          A.anim(dt); A.cam(dt);
        },
        idle: function (dt) {
          clock += dt;
          obstacles(dt);
          T.forEach(function (t) {
            t.vx *= Math.exp(-5 * dt); t.vz *= Math.exp(-5 * dt); t.lx *= Math.exp(-3 * dt); t.lz *= Math.exp(-3 * dt);
            if (t.y > 0) { t.y = Math.max(0, t.y - dt * 5); t.vy = 0; }
            t.hold = 0; t.mates.forEach(function (p) { p.data.sx = p.data.sz = 0; p.data.hold = false; });
            seat(t, dt); cake(t, dt);
          });
          A.idle(dt); A.anim(dt); A.cam(dt);
        },
        bot: bot,
        timeUp: function () { A.finish(); },
        draw: function (ctx) {
          A.draw(ctx);
          if (!A.over) for (var i = 0; i < T.length; i++) compass(ctx, T[i]);
        },
        destroy: function () {
          A.destroy();
          [tierProto, [cherryProto, goldProto, handleProto]].forEach(function (l) { l.forEach(function (m) { K.dispose(m); }); });
          T = []; pins.length = jars.length = bridges.length = puddles.length = 0;
        },
      };
    },
  });
})();
