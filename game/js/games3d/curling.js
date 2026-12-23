/* ЖЕЛЕЙКИ — 3D-мини-игра «Печеньковый кёрлинг» (id 'curling').
   Желейки стоят кругом у сахарного стола и все одновременно пускают печеньки в тарелку-мишень.
   Джойстик — прицел · держи «А» — сила (бегает туда-сюда), отпусти — пуск · держи «Б» — щётка: своя печенька едет дальше и подруливает.
   5 заходов по 16 с, по 3 печеньки; очки за близость к центру, ближней +2, последний заход вдвойне.
   Карты (G.map): 'plate' Ровная тарелка; 'donuts' Пончики-отбойники. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = { plate: { name: 'Ровная тарелка' }, donuts: { name: 'Пончики-отбойники', donuts: true } };
  var VOLLEYS = 5, VT = 16, SHOOT_T = 12, SCORE_AT = 14.2, SHOTS = 3;
  var CR = 0.66, FRICTION = 4.6, CHARGE_T = 1.0, BRUSH_T = 1.3;
  var ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }
  function angDiff(a, b) { var d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; }

  ZH.registerGame({
    id: 'curling', dim: '3d',
    name: 'Печеньковый кёрлинг',
    goal: 'Запусти печеньку поближе к центру тарелки! Чужие можно выбивать. Очки за каждый заход, последний — вдвойне.',
    controls: 'Джойстик — куда целиться · держи А — сила, отпусти — пуск · держи Б — щётка: печенька едет дальше и подруливает',
    pad: { layout: 'move', a: 'Пуск', b: 'Щётка', about: 'Целься джойстиком, держи «Пуск» и отпусти на нужной силе. «Щётка» помогает катящейся печеньке.' },
    time: VOLLEYS * VT, elimination: false, showScores: false,
    maps: [{ id: 'plate', name: MAPS.plate.name }, { id: 'donuts', name: MAPS.donuts.name }],

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.65 : G.level;
      var MAP = MAPS[G.map] || MAPS.plate;
      var Z = 1 + ((G.roomy || 1) - 1) * 0.6;
      var HX = 15 * Z, HZ = 11 * Z;
      var LAUNCH = 8.6 * Z, HOME = LAUNCH + 1.55;
      var RINGS = [[1.15 * Z, 5, '#FFD23F'], [2.4 * Z, 3, '#FF4F79'], [3.8 * Z, 2, '#5BC0EB'], [5.3 * Z, 1, '#FFF4D8']];
      var VMIN = 4.5, VMAX = Math.sqrt(2 * FRICTION * LAUNCH * 2.1);
      var N = G.players.length, MAXC = N * SHOTS;
      var own = [];
      function keep(x) { own.push(x); return x; }

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: Math.max(HX, HZ) + 3, mapSize: 1024, fog: false, fov: 38 });
      var scene = S.scene, camera = S.camera;
      T3.view(scene, camera);
      var under = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), K.mat('#E3C9A2', { rough: 0.95 }));
      under.rotation.x = -PI / 2; under.position.y = -1.6; under.receiveShadow = true; scene.add(under);
      var room = K.kitchenRoom({ w: HX * 2 + 18, d: HZ * 2 + 12, h: 16 });
      room.position.y = -1.56; scene.add(room);

      // стол: толстый коржик + сахарная скатерть с мишенью (рисуется один раз)
      scene.add(K.build([
        P(K.rbox(HX * 2 + 1.2, 1.5, HZ * 2 + 1.2, 0.7, 3), '#C98B55', [0, -0.78, 0]),
        P(K.rbox(HX * 2 + 0.4, 0.3, HZ * 2 + 0.4, 0.14, 2), '#FFF4E4', [0, -0.16, 0]),
      ], { outline: 0.06 }));
      (function () {
        var W = 1024, H = Math.round(1024 * HZ / HX), k = W / (HX * 2), i;
        var c = document.createElement('canvas'); c.width = W; c.height = H;
        var x = c.getContext('2d');
        x.fillStyle = '#B6A8D8'; x.fillRect(0, 0, W, H);
        for (i = 0; i < 2600; i++) {   // крупинки сахара
          x.fillStyle = i % 3 ? 'rgba(255,255,255,0.95)' : 'rgba(115,95,165,0.3)';
          var s = 2 + Math.random() * 4; x.fillRect(Math.random() * W, Math.random() * H, s, s);
        }
        x.strokeStyle = '#FF9DB5'; x.lineWidth = 16; x.strokeRect(14, 14, W - 28, H - 28);
        x.translate(W / 2, H / 2);
        // линия пуска
        x.setLineDash([18, 16]); x.strokeStyle = 'rgba(43,26,61,0.35)'; x.lineWidth = 6;
        x.beginPath(); x.arc(0, 0, LAUNCH * k, 0, TAU); x.stroke(); x.setLineDash([]);
        for (i = RINGS.length - 1; i >= 0; i--) {
          x.beginPath(); x.arc(0, 0, RINGS[i][0] * k, 0, TAU); x.fillStyle = RINGS[i][2]; x.fill();
          x.lineWidth = 7; x.strokeStyle = '#2B1A3D'; x.stroke();
        }
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#2B1A3D';
        x.font = Math.round(0.95 * k) + 'px "Dela Gothic One", sans-serif';
        x.fillText('5', 0, 4);
        x.font = Math.round(0.8 * k) + 'px "Dela Gothic One", sans-serif';
        for (i = 1; i < RINGS.length; i++) {
          var r = (RINGS[i][0] + RINGS[i - 1][0]) / 2 * k;
          x.fillText(String(RINGS[i][1]), r, 4); x.fillText(String(RINGS[i][1]), -r, 4);
        }
        var t = keep(new THREE.CanvasTexture(c)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        var m = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), K.lit({ map: t, roughness: 0.7, metalness: 0 }));
        m.rotation.x = -PI / 2; m.position.y = 0.01; m.receiveShadow = true; scene.add(m);
      })();
      // кухонная мелочь по углам стола — всё одним мешем, чтобы не плодить вызовы отрисовки
      (function () {
        var parts = [];
        [['#FF4F79', -1, -1], ['#9B5DE5', 1, -1]].forEach(function (q) {
          var x = q[1] * (HX - 1.7), z = q[2] * (HZ - 1.7);
          parts.push(P(new THREE.CylinderGeometry(1.0, 1.0, 2.2, 20), q[0], [x, 1.1, z]));
          parts.push(P(new THREE.CylinderGeometry(1.03, 1.03, 0.8, 20), '#FFE9A8', [x, 1.05, z]));
          parts.push(P(new THREE.CylinderGeometry(1.12, 1.12, 0.4, 20), '#D7263D', [x, 2.42, z]));
          parts.push(P(new THREE.CylinderGeometry(1.3, 1.3, 0.1, 20), '#FFFFFF', [x, 2.65, z]));
        });
        [['#2EC4B6', -1, 1], ['#FF8A3D', 1, 1]].forEach(function (q) {
          var x = q[1] * (HX - 1.7), z = q[2] * (HZ - 1.7);
          var body = new THREE.LatheGeometry([[0.75, 0], [0.9, 0.08], [1.08, 1.35], [1.14, 1.8], [0.98, 1.8], [0.9, 0.25], [0, 0.25]].map(function (v) { return new THREE.Vector2(v[0], v[1]); }), 24);
          parts.push(P(body, q[0], [x, 0, z]));
          parts.push(P(new THREE.TorusGeometry(0.46, 0.13, 8, 16, PI * 1.2), q[0], [x + q[1] * 1.15, 0.95, z], [0, q[1] < 0 ? PI : 0, -PI * 0.6]));
          parts.push(P(new THREE.CylinderGeometry(0.96, 0.96, 0.08, 20), '#7A3B2E', [x, 1.5, z]));
        });
        var m = K.build(parts, { shiny: true, outline: 0.045 }); scene.add(m);
      })();

      /* ---------------- пончики ---------------- */
      var bumpers = [];
      if (MAP.donuts) {
        for (var bi = 0; bi < 4; bi++) {
          var dn = K.donut(['#FF6F91', '#9B5DE5', '#FFB627', '#4D6BFE'][bi]); dn.scale.setScalar(0.95);
          scene.add(dn); bumpers.push({ x: 0, z: 0, r: 1.02, mesh: dn, bump: 0 });
        }
      }
      function placeDonuts(v) {
        for (var i = 0; i < bumpers.length; i++) {
          var a = v * 0.7 + i * TAU / bumpers.length + PI / 4, r = (i % 2 ? 4.5 : 6) * Z, b = bumpers[i];
          b.x = Math.cos(a) * r; b.z = Math.sin(a) * r; b.mesh.position.set(b.x, 0, b.z); b.bump = 1;
        }
      }

      /* ---------------- печеньки: три InstancedMesh ---------------- */
      function mergeGeo(list) {
        // склейка без индексов: позиции, нормали и цвета
        var pos = [], nor = [], col = [];
        list.forEach(function (e) {
          var g = e[0].index ? e[0].toNonIndexed() : e[0].clone();
          g.translate(e[2][0], e[2][1], e[2][2]);
          var c = K.color(e[1]), p = g.attributes.position.array, n = g.attributes.normal.array;
          for (var i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(c.r, c.g, c.b); }
          g.dispose(); e[0].dispose();
        });
        var out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        return out;
      }
      var chips = [[new THREE.CylinderGeometry(CR, CR * 0.94, 0.34, 22), '#E0A15E', [0, 0.17, 0]]];
      for (var ci = 0; ci < 5; ci++) { var ca = ci * TAU / 5 + 0.3; chips.push([new THREE.SphereGeometry(0.085, 6, 5), '#5C3A1E', [Math.cos(ca) * CR * 0.72, 0.34, Math.sin(ca) * CR * 0.72]]); }
      function inst(geo, mat, cast) {
        var m = new THREE.InstancedMesh(geo, mat, MAXC);
        m.frustumCulled = false; m.count = 0; m.castShadow = !!cast; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m;
      }
      var iDough = inst(mergeGeo(chips), K.lit({ vertexColors: true, roughness: 0.6 }), true);
      var iIce = inst(new THREE.CylinderGeometry(CR * 0.7, CR * 0.76, 0.12, 20), new THREE.MeshBasicMaterial({ color: K.color('#FFFFFF'), toneMapped: false }));
      var lineMat = new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), side: THREE.BackSide, toneMapped: false });
      var lineGeo = new THREE.CylinderGeometry(CR + 0.07, CR + 0.05, 0.42, 22);
      lineGeo.translate(0, 0.17, 0);
      var iLine = inst(lineGeo, lineMat);
      var pcol = G.players.map(function (p) { return K.color(p.color); });
      for (var k0 = 0; k0 < MAXC; k0++) iIce.setColorAt(k0, pcol[0]);

      /* ---------------- стрелки прицела и кольца ---------------- */
      var arrowShape = new THREE.Shape();
      arrowShape.moveTo(-0.16, 0); arrowShape.lineTo(-0.16, 0.66); arrowShape.lineTo(-0.42, 0.66); arrowShape.lineTo(0, 1);
      arrowShape.lineTo(0.42, 0.66); arrowShape.lineTo(0.16, 0.66); arrowShape.lineTo(0.16, 0); arrowShape.closePath();
      var arrowG = new THREE.ShapeGeometry(arrowShape); arrowG.rotateX(PI / 2);   // вперёд = +Z
      var iArrow = new THREE.InstancedMesh(arrowG, new THREE.MeshBasicMaterial({ color: K.color('#FFFFFF'), side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }), N);
      iArrow.frustumCulled = false; scene.add(iArrow);
      var ringG = new THREE.RingGeometry(0.95, 1.35, 28); ringG.rotateX(-PI / 2);
      var iRing = new THREE.InstancedMesh(ringG, new THREE.MeshBasicMaterial({ color: K.color('#FFFFFF'), depthWrite: false, toneMapped: false }), N);
      iRing.frustumCulled = false; scene.add(iRing);
      for (var k1 = 0; k1 < N; k1++) { iRing.setColorAt(k1, pcol[k1]); iArrow.setColorAt(k1, pcol[k1]); }
      // корона-маркер ближней печеньки
      var halo = new THREE.Mesh(new THREE.TorusGeometry(CR + 0.3, 0.09, 8, 32), new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D'), toneMapped: false }));
      halo.rotation.x = -PI / 2; halo.visible = false; scene.add(halo);

      var fx = K.fx(scene, { groundAt: function () { return 0; }, max: 160 });
      var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p3 = new V3(), _s3 = new V3(), _v = new V3(), _v2 = new V3(), _e = new THREE.Euler();
      var UP = new V3(0, 1, 0);

      /* ---------------- камера (неподвижная, весь стол в кадре) ---------------- */
      var PITCH = 1.02, camC = new V3(0, 0, 1.0), cam = { trauma: 0 };
      function camUpdate(dt) {
        var tf = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9;
        var dist = Math.max((HX + 2) / (tf * asp), (HZ * 0.86 + 3.3) / (tf * Math.min(1, asp / (16 / 9))));
        camera.position.set(0, Math.sin(PITCH) * dist, camC.z + Math.cos(PITCH) * dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.6, t = performance.now() / 1000;
          camera.position.x += Math.sin(t * 71) * s; camera.position.z += Math.sin(t * 59) * s;
          cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        }
        camera.lookAt(camC);
      }

      /* ---------------- состояние ---------------- */
      var cookies = [], volley = 0, vt = 0, scored = false, over = false, sndT = 0, statusT = 0, best = null, lastTick = -1;
      var dbg = G.curlingDbg = { shots: 0, brushed: 0, knocked: 0, fell: 0, points: [] };
      function setStatus(s, d) { G.status(s); statusT = d || 0; }
      function popAt(text, x, y, z, col) { var pr = T3.project(_v2.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function say(p, s, t) { p.data.emo = s; p.data.emoT = t || 1.2; }

      // места по кругу; каждый заход все переезжают на соседнее — по-честному
      function seats() {
        G.players.forEach(function (p, i) {
          var d = p.data, a = PI + TAU * ((i + volley) % N) / N + (N === 2 ? 0 : PI / N * 0.5);
          d.hx = Math.cos(a) * HOME; d.hz = Math.sin(a) * HOME;
          d.lx = Math.cos(a) * LAUNCH; d.lz = Math.sin(a) * LAUNCH;
          d.center = Math.atan2(-d.lx, -d.lz); d.aim = d.center;
        });
      }
      function newVolley() {
        cookies.length = 0; best = null; scored = false; vt = 0;
        seats();
        if (bumpers.length) placeDonuts(volley);
        G.players.forEach(function (p) {
          var d = p.data;
          d.left = SHOTS; d.charge = -1; d.cd = 0.3 + Math.random() * 0.2; d.last = null; d.brush = 0; d.plan = null; d.think = rnd(0.2, 1.1);
        });
        if (volley === VOLLEYS - 1) { setStatus('Последний заход — очки вдвойне!', 3); G.sfx('fanfare', { vol: 0.5, pitch: 1.2 }); G.shake(5); }
        else setStatus('Заход ' + (volley + 1) + ' из ' + VOLLEYS + ' — пускай!', 2);
        G.sfx('whistle', { vol: 0.4 });
      }

      function powerOf(c) { var t = c % 2; return t > 1 ? 2 - t : t; }   // 0→1→0
      function launch(p, power) {
        var d = p.data;
        var sp = VMIN + (VMAX - VMIN) * power;
        var c = { p: p, i: G.players.indexOf(p), x: d.lx, z: d.lz, y: 0, vx: Math.sin(d.aim) * sp, vz: Math.cos(d.aim) * sp, vy: 0, yaw: rnd(0, TAU), spin: rnd(-3, 3), brush: BRUSH_T, off: false, fall: 0, sq: 0 };
        // чтобы не выезжала изнутри другой печеньки
        cookies.push(c); d.last = c; d.left--; d.cd = 0.9; d.charge = -1; dbg.shots++;
        d.J.j.poke(Math.sin(d.aim), Math.cos(d.aim), 0.6);
        fx.burst('dust', { x: d.lx, y: 0.2, z: d.lz }, { n: 5, power: 0.4 });
        G.sfx('whoosh', { vol: 0.25 + power * 0.3, pitch: 1.5 - power * 0.6 });
        G.buzz(p, 30 + power * 40);
      }

      function control(p, dt) {
        var d = p.data, inp = G.frozen ? ZERO : p.inp;
        d.cd -= dt;
        var m = Math.hypot(inp.x, inp.y);
        var last = d.last, rolling = last && !last.off && Math.hypot(last.vx, last.vz) > 0.6;
        var brushing = !!inp.b && rolling && last.brush > 0;
        if (brushing) {
          last.brush -= dt; d.brush = 0.12; dbg.brushed += dt;
          if (m > 0.3) {   // подруливаем туда, куда наклонён джойстик
            var sp = Math.hypot(last.vx, last.vz), nx = last.vx / sp, nz = last.vz / sp;
            var side = (inp.x / m) * -nz + (inp.y / m) * nx;
            last.vx += -nz * side * 4.2 * dt; last.vz += nx * side * 4.2 * dt;
          }
          if (Math.random() < dt * 22) fx.burst('dust', { x: last.x, y: 0.2, z: last.z }, { n: 2, power: 0.3 });
          if (sndT <= 0) { G.sfx('sizzle', { vol: 0.14, pitch: 1.8 }); sndT = 0.25; }
        } else if (m > 0.3) {
          var want = Math.atan2(inp.x, inp.y);
          // целимся в пределах ±70° от центра, поворот плавный
          var rel = clamp(angDiff(want, d.center), -1.2, 1.2);
          var diff = angDiff(d.center + rel, d.aim), stepA = (d.charge >= 0 ? 0.9 : 1.8) * dt;
          d.aim += clamp(diff, -stepA, stepA);
        }
        if (inp.aPressed && d.cd <= 0 && d.left > 0 && d.charge < 0 && vt < SHOOT_T) d.charge = 0;
        if (d.charge >= 0) {
          if (inp.a && vt < SHOOT_T) d.charge += dt / CHARGE_T;
          else launch(p, powerOf(d.charge));
        }
      }

      function updateCookies(dt) {
        var steps = 4, h = dt / steps, i, j, s, c;
        for (s = 0; s < steps; s++) {
          for (i = 0; i < cookies.length; i++) {
            c = cookies[i];
            if (c.off) continue;
            var sp = Math.hypot(c.vx, c.vz);
            if (sp > 0) {
              var brushing = c.p.data.last === c && c.p.data.brush > 0;
              var ns = Math.max(0, sp - FRICTION * (brushing ? 0.42 : 1) * h);
              c.vx *= ns / sp; c.vz *= ns / sp;
              c.x += c.vx * h; c.z += c.vz * h;
            }
            if (Math.abs(c.x) > HX + 0.1 || Math.abs(c.z) > HZ + 0.1) {   // свалилась со стола
              c.off = true; dbg.fell++;
              say(c.p, pick(['Ой!', 'Улетела!', 'Крошки…']), 1);
              G.sfx('plop', { vol: 0.5, pitch: 0.6 });
              continue;
            }
            for (j = 0; j < bumpers.length; j++) {
              var b = bumpers[j], ex = c.x - b.x, ez = c.z - b.z, e = Math.hypot(ex, ez), lim = b.r + CR;
              if (e >= lim || e < 1e-6) continue;
              ex /= e; ez /= e; c.x = b.x + ex * lim; c.z = b.z + ez * lim;
              var vn = c.vx * ex + c.vz * ez;
              if (vn < 0) { c.vx -= 1.85 * vn * ex; c.vz -= 1.85 * vn * ez; b.bump = 1; c.sq = 1; if (sndT <= 0) { G.sfx('boing', { vol: 0.35, pitch: 0.9 }); sndT = 0.1; } }
            }
          }
          for (i = 0; i < cookies.length; i++) {
            var a = cookies[i]; if (a.off) continue;
            for (j = i + 1; j < cookies.length; j++) {
              c = cookies[j]; if (c.off) continue;
              var dx = c.x - a.x, dz = c.z - a.z, d2 = dx * dx + dz * dz;
              if (d2 >= 4 * CR * CR || d2 < 1e-9) continue;
              var d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = 2 * CR - d;
              a.x -= nx * pen / 2; a.z -= nz * pen / 2; c.x += nx * pen / 2; c.z += nz * pen / 2;
              var rv = (c.vx - a.vx) * nx + (c.vz - a.vz) * nz;
              if (rv >= 0) continue;
              var jm = -rv * 0.93;
              a.vx -= nx * jm; a.vz -= nz * jm; c.vx += nx * jm; c.vz += nz * jm;
              if (jm > 2.5) {
                a.sq = c.sq = 1; dbg.knocked++;
                var hit = Math.hypot(a.vx, a.vz) > Math.hypot(c.vx, c.vz) ? [c, a] : [a, c];
                if (hit[0].p !== hit[1].p) { say(hit[0].p, pick(['Эй!', 'Моя печенька!', 'Ах так!']), 1); G.buzz(hit[0].p, 90); hit[0].p.data.J.j.hit(0.3); }
                fx.burst('stars', { x: (a.x + c.x) / 2, y: 0.6, z: (a.z + c.z) / 2 }, { n: 4, power: 0.5 });
                fx.burst('drops', { x: (a.x + c.x) / 2, y: 0.4, z: (a.z + c.z) / 2 }, { color: '#E0A15E', n: 6, power: 0.4 });
                G.sfx('clunk', { vol: Math.min(0.6, jm / 14), pitch: 1.2 });
                if (jm > 6) { cam.trauma = Math.min(1, cam.trauma + 0.3); G.shake(4); }
              }
            }
          }
        }
        for (i = 0; i < cookies.length; i++) {
          c = cookies[i];
          c.sq = Math.max(0, c.sq - dt * 4);
          if (c.off) { c.fall += dt; c.vy -= 26 * dt; c.y += c.vy * dt; c.x += c.vx * dt * 0.5; c.z += c.vz * dt * 0.5; }
          else c.yaw += c.spin * dt * Math.min(1, Math.hypot(c.vx, c.vz) / 3);
        }
        for (i = 0; i < bumpers.length; i++) { var m = bumpers[i]; m.bump = Math.max(0, m.bump - dt * 3); var sc = 0.95 * (1 + Math.sin(m.bump * 12) * m.bump * 0.2); m.mesh.scale.set(sc, 0.95, sc); }
      }

      function drawInstances() {
        var n = 0, i, c;
        for (i = 0; i < cookies.length; i++) {
          c = cookies[i]; if (c.off && c.fall > 0.8) continue;
          var sq = c.sq * 0.2;
          _q.setFromAxisAngle(UP, c.yaw);
          _m4.compose(_p3.set(c.x, c.y + 0.03, c.z), _q, _s3.set(1 + sq, 1 - sq, 1 + sq));
          iDough.setMatrixAt(n, _m4); iLine.setMatrixAt(n, _m4);
          _m4.compose(_p3.set(c.x, c.y + 0.4 * (1 - sq), c.z), _q, _s3.set(1 + sq, 1, 1 + sq));
          iIce.setMatrixAt(n, _m4); iIce.setColorAt(n, pcol[c.i]);
          n++;
        }
        // следующая печенька ждёт на линии пуска
        for (i = 0; i < G.players.length; i++) {
          var d = G.players[i].data;
          if (d.left <= 0 || d.cd > 0.25 || scored || over || n >= MAXC) continue;
          _q.setFromAxisAngle(UP, d.aim);
          _m4.compose(_p3.set(d.lx, 0.03, d.lz), _q, _s3.set(1, 1, 1));
          iDough.setMatrixAt(n, _m4); iLine.setMatrixAt(n, _m4);
          _m4.compose(_p3.set(d.lx, 0.4, d.lz), _q, _s3.set(1, 1, 1));
          iIce.setMatrixAt(n, _m4); iIce.setColorAt(n, pcol[i]);
          n++;
        }
        iDough.count = iIce.count = iLine.count = n;
        iDough.instanceMatrix.needsUpdate = iIce.instanceMatrix.needsUpdate = iLine.instanceMatrix.needsUpdate = true;
        if (iIce.instanceColor) iIce.instanceColor.needsUpdate = true;
        for (i = 0; i < G.players.length; i++) {
          var q = G.players[i].data;
          var show = !over && !scored && q.left > 0 && vt < SHOOT_T;
          var pw = q.charge >= 0 ? powerOf(q.charge) : 0;
          var len = show ? (q.charge >= 0 ? 1.2 + pw * 4.2 : 1.8) : 0.001;
          _q.setFromAxisAngle(UP, q.aim);
          _m4.compose(_p3.set(q.lx + Math.sin(q.aim) * 0.85, 0.09, q.lz + Math.cos(q.aim) * 0.85), _q, _s3.set(show ? (q.charge >= 0 ? 1.15 + pw * 0.4 : 0.9) : 0.001, 1, len));
          iArrow.setMatrixAt(i, _m4);
          var rs = q.charge >= 0 ? 1 + powerOf(q.charge) * 0.4 : 1;
          _m4.compose(_p3.set(q.J.x, 0.06, q.J.z), _q.identity(), _s3.set(rs, 1, rs));
          iRing.setMatrixAt(i, _m4);
        }
        iArrow.instanceMatrix.needsUpdate = iRing.instanceMatrix.needsUpdate = true;
      }

      function updateJellies(dt) {
        for (var i = 0; i < G.players.length; i++) {
          var p = G.players[i], d = p.data, c = d.last;
          d.brush -= dt;
          var tx = d.hx, tz = d.hz;
          if (d.brush > 0 && c && !c.off) {   // бежит со щёткой рядом с печенькой
            var sp = Math.hypot(c.vx, c.vz) || 1;
            tx = c.x - c.vx / sp * 1.5; tz = c.z - c.vz / sp * 1.5;
          }
          var J = d.J, ox = J.x, oz = J.z;
          var k = 1 - Math.exp(-(d.brush > 0 ? 12 : 6) * dt);
          J.x += (tx - J.x) * k; J.z += (tz - J.z) * k;
          var vx = dt > 0 ? (J.x - ox) / dt : 0, vz = dt > 0 ? (J.z - oz) / dt : 0;
          var moving = Math.hypot(vx, vz) > 1.5;
          J.j.update(dt, { x: J.x, y: 0, z: J.z, vx: vx, vy: 0, vz: vz, grounded: true, facing: moving ? Math.atan2(vx, vz) : d.aim, ground: 0 });
          if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
        }
      }

      function ringPoints(dist) { for (var i = 0; i < RINGS.length; i++) if (dist <= RINGS[i][0] + CR * 0.35) return RINGS[i][1]; return 0; }
      function nearest() {
        var b = null, bd = 1e9;
        for (var i = 0; i < cookies.length; i++) { var c = cookies[i]; if (c.off) continue; var d = Math.hypot(c.x, c.z); if (d < bd) { bd = d; b = c; } }
        return b && bd <= RINGS[RINGS.length - 1][0] + CR * 0.35 ? b : null;
      }
      function scoreVolley() {
        scored = true;
        var mult = volley === VOLLEYS - 1 ? 2 : 1, got = G.players.map(function () { return 0; });
        var near = nearest();
        cookies.forEach(function (c) {
          c.vx = c.vz = 0;
          if (c.off) return;
          var d = Math.hypot(c.x, c.z), v = ringPoints(d);
          if (!v) return;
          v = (v + (c === near ? 2 : 0)) * mult;
          got[c.i] += v; c.p.score += v; c.p.data.close += Math.max(0, RINGS[3][0] - d);
          popAt('+' + v, c.x, 1.2, c.z, c.p.color);
          fx.burst('stars', { x: c.x, y: 0.8, z: c.z }, { n: c === near ? 9 : 4, power: c === near ? 0.9 : 0.5 });
        });
        dbg.points.push(got);
        G.players.forEach(function (p, i) {
          p.data.charge = -1; p.data.gain = got[i];
          if (got[i] >= 5) { p.data.J.j.celebrate(); G.buzz(p, 160); }
          else if (!got[i]) say(p, pick(['Эх…', 'Мимо!', 'Ну вот']), 1.5);
        });
        if (near) {
          say(near.p, 'Ближе всех!', 1.6);
          setStatus(near.p.name + ' — ближе всех! +2', 1.8);
          fx.burst('confetti', { x: near.x, y: 1.5, z: near.z }, { n: 26, colors: [near.p.color, '#FFFFFF', '#FFD23F'] });
          G.sfx('coin', { vol: 0.7 }); G.sfx('ding', { vol: 0.5 });
        } else { setStatus('Мимо тарелки — никому!', 1.8); G.sfx('wobble', { vol: 0.4 }); }
        best = near;
      }

      /* ---------------- боты ---------------- */
      function botPlan(p) {
        var d = p.data, tx = gauss() * 0.3, tz = gauss() * 0.3, extra = 0;
        var near = nearest();
        // сильный бот выбивает чужую ближнюю
        if (near && near.p !== p && Math.hypot(near.x, near.z) < RINGS[1][0] && Math.random() < 0.15 + LV * 0.45) { tx = near.x; tz = near.z; extra = 2.8; }
        else if (near && near.p === p) { var a = rnd(0, TAU); tx = Math.cos(a) * RINGS[0][0] * 1.4; tz = Math.sin(a) * RINGS[0][0] * 1.4; }
        var dx = tx - d.lx, dz = tz - d.lz, dist = Math.hypot(dx, dz);
        var aim = Math.atan2(dx, dz) + gauss() * (0.03 + (1 - LV) * 0.2);
        var sp = Math.sqrt(2 * FRICTION * dist) + extra;
        var pw = clamp((sp - VMIN) / (VMAX - VMIN) + gauss() * (0.02 + (1 - LV) * 0.17), 0.05, 1);
        return { aim: aim, pw: pw, tx: tx, tz: tz, brush: Math.random() < 0.3 + LV * 0.65 };
      }
      function bot(p, dt) {
        var d = p.data, inp = p.inp, c = d.last;
        inp.x = 0; inp.y = 0; inp.b = false;
        if (scored) { inp.a = false; return; }
        // щётка: не доезжает до цели — помогаем
        if (c && !c.off && d.plan && d.plan.brush && c.brush > 0) {
          var sp = Math.hypot(c.vx, c.vz), rem = Math.hypot(d.plan.tx - c.x, d.plan.tz - c.z);
          var ahead = c.vx * (d.plan.tx - c.x) + c.vz * (d.plan.tz - c.z) > 0;
          if (ahead && sp > 0.6 && sp * sp / (2 * FRICTION) < rem - 0.35) {
            inp.b = true;
            var nx = c.vx / sp, nz = c.vz / sp, side = clamp((-(nz) * (d.plan.tx - c.x) + nx * (d.plan.tz - c.z)) * LV, -1, 1);
            inp.x = -nz * side; inp.y = nx * side;
          }
        }
        if (d.charge >= 0) {
          if (d.plan && d.charge >= d.plan.pw) inp.a = false;
          return;
        }
        inp.a = false;
        if (d.left <= 0 || vt >= SHOOT_T) return;
        if (inp.b) return;
        d.think -= dt;
        if (d.think > 0 || d.cd > 0) return;
        if (!d.plan || d.plan.used) d.plan = botPlan(p);
        var diff = angDiff(d.plan.aim, d.aim);
        if (Math.abs(diff) > 0.035) { d.aim += clamp(diff, -1.8 * dt, 1.8 * dt); return; }
        d.aim = d.plan.aim; d.plan.used = true;
        inp.a = true;
        d.think = 0.8 + rnd(0, 1.6 - LV);
      }

      /* ---------------- 2D поверх ---------------- */
      function drawBoard(ctx) {
        var D = G.draw;
        if (over) return;
        D.panel(ctx, 1200, 10, 250, 66, { r: 16, fill: volley === VOLLEYS - 1 ? '#FFD23F' : '#FFF8E7', lw: 4 });
        D.text(ctx, 'Заход ' + (volley + 1) + ' / ' + VOLLEYS + (volley === VOLLEYS - 1 ? '  ×2' : ''), 1325, 44, { size: 25, font: 'hand' });
      }
      function draw(ctx) {
        var D = G.draw, i, p, d, pr, tags = [];
        ctx.font = '22px Pangolin, cursive';
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; if (!d.J) continue;
          d.J.j.top(_v); pr = T3.project(_v); if (pr.visible === false) continue;
          var label = p.name + '  ' + p.score;
          tags.push({ p: p, label: label, x: clamp(pr.x, 80, 1520), y: Math.max(112, pr.y - 4), w: ctx.measureText(label).width + 26, h: 30 });
        }
        K.declutter(tags, { gap: 2 });
        for (i = 0; i < tags.length; i++) {
          p = tags[i].p; d = p.data;
          var x = tags[i].x + tags[i].dx, y = tags[i].y + tags[i].dy - 14, w = tags[i].w;
          ctx.fillStyle = p.color; D.rr(ctx, x - w / 2, y - 15, w, 30, 12); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
          D.text(ctx, tags[i].label, x, y + 1, { size: 22, font: 'hand', color: '#FFFFFF', outline: 5 });
          if (scored || over) continue;
          // запас печенек
          for (var k = 0; k < d.left; k++) {
            ctx.beginPath(); ctx.arc(x - (d.left - 1) * 9 + k * 18, y + 25, 7, 0, TAU); ctx.fillStyle = '#E0A15E'; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke();
          }
          if (d.charge >= 0) {
            var c = powerOf(d.charge), bw = 80;
            ctx.fillStyle = G.INK; D.rr(ctx, x - bw / 2 - 3, y - 36, bw + 6, 18, 9); ctx.fill();
            ctx.fillStyle = '#FFF8E7'; D.rr(ctx, x - bw / 2, y - 33, bw, 12, 6); ctx.fill();
            if (c > 0.05) { ctx.fillStyle = c > 0.8 ? '#D7263D' : (c > 0.4 ? '#FF8A3D' : '#FFD23F'); D.rr(ctx, x - bw / 2, y - 33, bw * c, 12, 6); ctx.fill(); }
          } else if (d.emo) {
            var tw = ctx.measureText(d.emo).width + 22;
            ctx.fillStyle = '#FFFFFF'; D.rr(ctx, x - tw / 2, y - 50, tw, 30, 13); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
            D.text(ctx, d.emo, x, y - 35, { size: 22, font: 'hand' });
          }
        }
        drawBoard(ctx);
      }

      function result() {
        if (over) return;
        if (!scored) scoreVolley();
        over = true;
        var list = G.players.slice().sort(function (a, b) { return (b.score - a.score) || (b.data.close - a.data.close); });
        var groups = [];
        list.forEach(function (p) {
          var g = groups[groups.length - 1];
          if (g && g[0].score === p.score && g[0].data.close === p.data.close) g.push(p); else groups.push([p]);
        });
        groups[0].forEach(function (p) { p.data.J.j.celebrate(); say(p, 'Чемпион!', 9); });
        setStatus('');
        G.finish(groups);
      }

      return {
        start: function () {
          G.players.forEach(function (p) {
            var d = p.data;
            p.score = 0;
            var j = K.jelly(p.look, { r: 1.05 }); scene.add(j.group);
            d.J = d.b = { j: j, x: 0, y: 1, z: 0 };   // d.b — место желейки (его читают проверки видимости)
            Object.assign(d, { close: 0, gain: 0, emo: null, emoT: 0, charge: -1, cd: 0, left: SHOTS, last: null, brush: 0, plan: null, think: 0.5 });
          });
          volley = 0; newVolley();
          G.players.forEach(function (p) { p.data.J.x = p.data.hx; p.data.J.z = p.data.hz; p.data.J.j.spawn(); });
          setStatus('');
          updateJellies(0.001); drawInstances(); camUpdate(0);
        },

        update: function (dt) {
          vt += dt; sndT -= dt;
          var v = Math.min(VOLLEYS - 1, Math.floor(G.time / VT));
          if (v !== volley) { if (!scored) scoreVolley(); volley = v; newVolley(); vt = G.time - v * VT; }
          if (!scored) {
            for (var i = 0; i < G.players.length; i++) control(G.players[i], dt);
            updateCookies(dt);
            var sec = Math.ceil(SHOOT_T - vt);
            if (sec <= 3 && sec > 0 && sec !== lastTick) { lastTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }
            var moving = cookies.some(function (c) { return !c.off && Math.hypot(c.vx, c.vz) > 0.15; });
            if (vt >= SCORE_AT || (vt > SHOOT_T + 0.4 && !moving)) scoreVolley();
          } else updateCookies(dt);
          best = best && !best.off ? best : null;
          var lead = scored ? best : nearest();
          halo.visible = !!lead;
          if (lead) { halo.position.set(lead.x, 0.1, lead.z); var s = 1 + Math.sin(G.time * 6) * 0.08; halo.scale.set(s, s, 1); }
          updateJellies(dt);
          drawInstances();
          fx.update(dt);
          camUpdate(dt);
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        },

        idle: function (dt) {
          if (over) updateCookies(dt);
          updateJellies(dt);
          if (over && Math.random() < dt * 2) {
            var top = G.players.reduce(function (a, b) { return b.score > a.score ? b : a; });
            top.data.J.j.celebrate();
            fx.burst('confetti', { x: rnd(-HX * 0.5, HX * 0.5), y: 5, z: rnd(-4, 4) }, { n: 20, colors: [top.color, '#FFFFFF', '#FFD23F'] });
          }
          drawInstances(); fx.update(dt); camUpdate(dt);
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        },

        bot: bot,
        timeUp: result,
        draw: draw,
        destroy: function () {
          G.players.forEach(function (p) { if (p.data.J) { scene.remove(p.data.J.j.group); p.data.J.j.dispose(); p.data.J = p.data.b = null; } });
          fx.dispose();
          K.dispose(scene);
          [iDough, iIce, iLine, iArrow, iRing].forEach(function (m) { if (m.dispose) m.dispose(); });
          own.forEach(function (t) { t.dispose(); });
          cookies.length = 0;
        },
      };
    },
  });
})();
