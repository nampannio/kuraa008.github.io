/* ЖЕЛЕЙКИ — 3D-мини-игра «Желейная потасовка» (2.5D: драка в плоскости, картинка в 3D).
   Игра идёт в плоскости X/Y (z = 0), камера смотрит сбоку и чуть сверху, едет за всеми и отъезжает.
   Удар (B) — шлепок-рывок; чем больше у цели %, тем дальше она летит. В воздухе B — плюх сверху (оглушает).
   У каждого 3 вишенки-жизни. Карты (G.map):
     cake  — праздничный торт и три печеньки; к концу края торта отваливаются кусками;
     jelly — скользкий мармелад: по желе разгоняешься и тормозишь долго, тарелки ездят, к концу края тают;
     pan   — сковородка-качели: наклоняется туда, где больше желеек, и всё съезжает к краю.
   Договор — SPEC.md, «3D-игры». */
(function () {
  'use strict';
  if (!window.ZH) return;

  var PI = Math.PI, TAU = PI * 2;
  var LIVES = 3;
  var SL_W = 2, SL_N = 12, CAKE_HALF = SL_W * SL_N / 2;   // торт/мармелад: 12 кусков по 2 — от -12 до 12
  var CAKE_BOT = -3.4, FLOOR = -14;
  var KO_X = 25, KO_LOW = -8, KO_HIGH = 26;               // за этими линиями — вылет
  var GRAV = -34;
  var INK = '#2B1A3D', CLOTH = '#D7263D';
  var SPONGE = '#F6D7A7', JAM = '#D7263D';
  var MAPS = [
    { id: 'cake', name: 'Праздничный торт' },
    { id: 'jelly', name: 'Скользкий мармелад' },
    { id: 'pan', name: 'Сковородка-качели' },
  ];

  // виды ударов: урон, отброс = base + pct*scale, вверх = up + kb*upk, оглушение
  var KIND = {
    slap:  { dmg: 9,  rnd: 4, base: 6,   scale: 0.115, up: 4,   upk: 0.42, stun: 0.16, stunPct: 0.0055 },
    pin:   { dmg: 15, rnd: 5, base: 9.5, scale: 0.16,  up: 5,   upk: 0.42, stun: 0.3,  stunPct: 0.006 },
    wave:  { dmg: 6,  rnd: 3, base: 6,   scale: 0.06,  up: 7,   upk: 0.2,  stun: 0.85, dizzy: true },
    stomp: { dmg: 14, rnd: 4, base: 2.5, scale: 0.03,  up: 3,   upk: 0.1,  stun: 1.5,  dizzy: true },
  };
  var WORDS = { slap: ['Шлёп!', 'Хлоп!', 'Бемс!', 'Шмяк!'], pin: ['БАЦ!', 'Бдыщ!', 'ТРАХ!'], stomp: ['ПЛЮХ!', 'Бульк!'] };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pickA(a) { return a[(Math.random() * a.length) | 0]; }
  function sgn(v) { return v < 0 ? -1 : 1; }

  // цвет процента: белый → жёлтый → оранжевый → красный → вишнёвый
  var PCT_STOPS = [[0, [255, 255, 255]], [40, [255, 225, 77]], [80, [255, 154, 61]], [120, [255, 59, 59]], [180, [176, 18, 43]]];
  function pctColor(v) {
    for (var i = 1; i < PCT_STOPS.length; i++) {
      if (v <= PCT_STOPS[i][0]) {
        var a = PCT_STOPS[i - 1], b = PCT_STOPS[i], k = (v - a[0]) / (b[0] - a[0]);
        return 'rgb(' + ((a[1][0] + (b[1][0] - a[1][0]) * k) | 0) + ',' + ((a[1][1] + (b[1][1] - a[1][1]) * k) | 0) + ',' + ((a[1][2] + (b[1][2] - a[1][2]) * k) | 0) + ')';
      }
    }
    return 'rgb(176,18,43)';
  }

  ZH.registerGame({
    id: 'brawl', dim: '3d',
    name: 'Желейная потасовка',
    goal: 'Вышиби всех с арены! Чем больше у желейки %, тем дальше она летит. У каждого 3 вишенки-жизни.',
    controls: 'Джойстик — бег (вверх — тоже прыжок, вниз+прыжок — спрыгнуть с платформы) · «Прыжок» — ещё раз в воздухе: двойной · «Удар» — шлепок, в воздухе — плюх сверху (оглушает)',
    pad: { layout: 'move', a: 'Прыжок', b: 'Удар' },
    time: 75,
    elimination: true,
    showScores: false,
    maps: MAPS,

    create: function (G) {
      if (!G.three || !window.KIT3D || !KIT3D.ok) return {};
      var THREE = G.three.THREE, K = KIT3D, V3 = THREE.Vector3;
      var MAP = MAPS.some(function (m) { return m.id === G.map; }) ? G.map : MAPS[0].id;
      var SLIPPY = MAP === 'jelly';
      // при 5–8 участниках арена шире (G.roomy); R = 1 — всё точно как раньше
      var R = G.roomy || 1, W = 1 + (R - 1) * 1.6;   // W — во сколько раз шире арена: драке нужно больше места, чем остальным играм
      var slW = SL_W * W, half = CAKE_HALF * W, koX = KO_X + CAKE_HALF * (W - 1);

      /* ---------------- сцена ---------------- */
      var S = K.scene({ size: 15 * (1 + ((G.roomy || 1) - 1) * 1.6), mapSize: 1024, fogNear: 45, fogFar: 140, fov: 38 });
      var scene = S.scene, camera = S.camera, lights = S.lights;
      G.three.view(scene, camera);

      var temp = [];   // исходные геометрии деталей: после склейки освобождаем
      function part(g, col, pos, rot, scl) { temp.push(g); return K.part(g, col, pos, rot, scl); }
      function flushTemp() { for (var i = 0; i < temp.length; i++) temp[i].dispose(); temp.length = 0; }
      var own = [];    // шаблоны вне сцены — освободить в destroy

      // огромная кухня позади (только фон)
      var room = K.kitchenRoom({ w: 40, d: 16, h: 16 });
      room.scale.setScalar(2.5); room.position.set(0, FLOOR, 2);
      scene.add(room);

      /* ---------- арена ---------- */
      var slices = [], runs = [], plats = [], flames = [], pan = null;

      function sliceTemplate(kind, alt) {
        var w = slW - 0.06, D = 5, ps;
        if (kind === 'cake') {
          var top = alt ? '#FFC7D6' : '#FF9DB0';
          ps = [
            part(K.rbox(w, 1.35, D, 0.12, 2), SPONGE, [0, CAKE_BOT + 0.675, 0]),
            part(K.rbox(w + 0.04, 0.42, D + 0.08, 0.12, 2), JAM, [0, -1.9, 0]),
            part(K.rbox(w, 1.2, D, 0.12, 2), SPONGE, [0, -1.1, 0]),
            part(K.rbox(w + 0.08, 0.5, D + 0.22, 0.2, 2), top, [0, -0.25, 0]),
            part(new THREE.SphereGeometry(0.34, 10, 8), '#FFFFFF', [0, 0.12, 2.05], null, [1, 0.8, 1]),
            part(new THREE.SphereGeometry(0.3, 8, 6), top, [-0.45 * W, -0.75, 2.62], null, [0.75, 1.6, 0.5]),
            part(new THREE.SphereGeometry(0.26, 8, 6), top, [0.5 * W, -0.6, 2.62], null, [0.7, 1.2, 0.5]),
          ];
          if (alt) {
            ps.push(part(new THREE.SphereGeometry(0.42, 12, 10), '#E8322F', [0.1, 0.35, -1.6], null, [1, 1.2, 1]));
            ps.push(part(new THREE.ConeGeometry(0.3, 0.25, 6), '#3BB273', [0.1, 0.85, -1.6]));
          }
          return K.build(ps, { outline: 0.04 });
        }
        // мармелад: полосатые слои желе с сахарной посыпкой
        var c1 = alt ? '#8EDB4F' : '#FFB627', c2 = alt ? '#2EC4B6' : '#FF6F91', c3 = alt ? '#C9F59A' : '#FFE08A';
        ps = [
          part(K.rbox(w, 1.2, D, 0.25, 2), c1, [0, CAKE_BOT + 0.6, 0]),
          part(K.rbox(w, 1.1, D, 0.25, 2), c2, [0, -1.65, 0]),
          part(K.rbox(w, 1.1, D, 0.3, 2), c3, [0, -0.55, 0]),
        ];
        for (var k = 0; k < 6; k++) ps.push(part(new THREE.BoxGeometry(0.14, 0.14, 0.14), '#FFFFFF', [(-0.7 + (k % 3) * 0.7) * W, 0.02, -1.9 + k * 0.75], [k, k * 2, 0]));
        return K.build(ps, { outline: 0.04, shiny: true });
      }
      function makeSlices(kind) {
        var tA = sliceTemplate(kind, false), tB = sliceTemplate(kind, true);
        flushTemp();
        own.push(tA, tB);
        for (var si = 0; si < SL_N; si++) {
          var m = (si % 2 ? tB : tA).clone();
          var cx = -half + slW * (si + 0.5);
          m.position.set(cx, 0, 0); m.castShadow = false;   // пол — тень от него не нужна, экономим проход теней
          scene.add(m);
          slices.push({ i: si, x0: cx - slW / 2, x1: cx + slW / 2, cx: cx, mesh: m, state: 'ok', at: Infinity, vy: 0, wob: 0 });
        }
        // порядок обрушения: от краёв к центру, парами
        [[0, 11, 30], [1, 10, 39], [2, 9, 48], [3, 8, 57]].forEach(function (q) {
          var first = Math.random() < 0.5;
          slices[q[0]].at = q[2] + (first ? 0 : 1.4);
          slices[q[1]].at = q[2] + (first ? 1.4 : 0);
        });
        rebuildRuns();
        // подставка: доска + ножка до пола
        scene.add(K.build([
          part(K.rbox(9 * W, 0.35, 6, 0.15, 2), '#FFFFFF', [0, CAKE_BOT - 0.2, 0]),
          part(new THREE.CylinderGeometry(1.3, 2.1, CAKE_BOT - 0.4 - FLOOR, 18), '#F4FBFF', [0, (CAKE_BOT - 0.4 + FLOOR) / 2, 0]),
          part(new THREE.TorusGeometry(1.45, 0.22, 8, 20), '#F2C14E', [0, -7, 0], [PI / 2, 0, 0]),
          part(new THREE.CylinderGeometry(4.5, 5, 0.5, 28), '#FFFFFF', [0, FLOOR + 0.25, 0]),
        ], { shiny: true, outline: 0.05 }));
        flushTemp();
      }
      function rebuildRuns() {
        runs = [];
        var cur = null;
        for (var i = 0; i < slices.length; i++) {
          var s = slices[i], solid = s.state === 'ok' || s.state === 'warn';
          if (solid) { if (cur && Math.abs(cur.x1 - s.x0) < 1e-6) cur.x1 = s.x1; else { cur = { x0: s.x0, x1: s.x1, y0: CAKE_BOT, y1: 0 }; runs.push(cur); } }
          else cur = null;
        }
      }
      function addCandles() {
        var flameG = new THREE.SphereGeometry(0.2, 10, 8), flameM = new THREE.MeshBasicMaterial({ color: K.color('#FFB627'), toneMapped: false });
        [-1, 1].forEach(function (s) {
          var c = K.build([
            part(new THREE.CylinderGeometry(0.2, 0.2, 2.2, 10), s < 0 ? '#7FD8CF' : '#FFE14D', [0, 1.1, 0]),
            part(new THREE.CylinderGeometry(0.205, 0.205, 0.25, 10), '#FFFFFF', [0, 0.7, 0]),
            part(new THREE.CylinderGeometry(0.205, 0.205, 0.25, 10), '#FFFFFF', [0, 1.5, 0]),
            part(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 5), INK, [0, 2.35, 0]),
          ], { outline: 0.03 });
          var sl = slices[s < 0 ? 5 : 6];
          c.position.set(s * 1.2 - sl.cx, 0, -1.7);
          var f = new THREE.Mesh(flameG, flameM); f.position.set(0, 2.65, 0); f.scale.set(1, 1.7, 1); c.add(f);
          flames.push(f);
          sl.mesh.add(c);
        });
        flushTemp();
      }
      function addCookies(list) {
        var tpl = null;
        list.forEach(function (pl, i) {
          var c = tpl ? tpl.clone() : (tpl = K.cookie({ r: 2.6 }));
          c.rotation.y = i * 1.7;
          pl.mesh = c; pl.top = 0.73; pl.hw = 2.5;
          scene.add(c);
          plats.push(pl);
        });
      }
      function addPlates(list) {
        var tpl = null;
        list.forEach(function (pl) {
          var c = tpl ? tpl.clone() : (tpl = K.plate(2.7));
          pl.mesh = c; pl.top = 0.45; pl.hw = 2.4;
          scene.add(c);
          plats.push(pl);
        });
      }

      if (MAP === 'cake') {
        makeSlices('cake'); addCandles();
        var cl = [{ x: -8.6 * W, y: 4.3 }, { x: 8.6 * W, y: 4.3 }, { x: 0, y: 8.6 }];
        if (R > 1) cl.push({ x: 0, y: 4.3 });
        if (R > 1.3) cl.push({ x: -8.6, y: 8.6 }, { x: 8.6, y: 8.6 });
        addCookies(cl);
      } else if (MAP === 'jelly') {
        makeSlices('jelly');
        var pls = [
          { x: -8.5 * W, y: 4.4, mx: 2.6, sp: 0.55, ph: 0 },
          { x: 8.5 * W, y: 4.4, mx: 2.6, sp: 0.55, ph: PI },
          { x: 0, y: 8.8, my: 1.2, sp: 0.8, ph: 0 },
        ];
        if (R > 1) pls.push({ x: 0, y: 4.4 });
        if (R > 1.3) pls.push({ x: -8.8, y: 8.8 }, { x: 8.8, y: 8.8 });
        addPlates(pls);
      } else {
        // сковородка-качели на перевёрнутой кружке
        pan = { hw: 11.2 * W, a: 0, w: 0, lim: 0.13 / W, y0: 0 };
        var tilt = new THREE.Group(); scene.add(tilt);
        // своя сковорода: овальная, с двумя ушками — качели симметричные
        var prof = [[0, 0], [11.3, 0], [11.9, 0.25], [12.2, 1.1], [11.95, 1.15], [11.55, 0.5], [0, 0.42]].map(function (q) { return new THREE.Vector2(q[0], q[1]); });
        var pm = K.build([
          part(new THREE.LatheGeometry(prof, 48), function (j, x, y) { return y > 0.41 && y < 0.43 ? '#3A3046' : '#4A4058'; }, [0, -0.42, 0], null, [W, 1, 0.3]),
          part(K.rbox(1.8, 0.35, 1.1, 0.15, 2), '#8A5A33', [-12.9 * W, 0.45, 0]),
          part(K.rbox(1.8, 0.35, 1.1, 0.15, 2), '#8A5A33', [12.9 * W, 0.45, 0]),
          part(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 8), '#B0B8C4', [-12.1 * W, 0.45, 0], [0, 0, PI / 2]),
          part(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 8), '#B0B8C4', [12.1 * W, 0.45, 0], [0, 0, PI / 2]),
        ], { shiny: true, outline: 0.05 });
        tilt.add(pm);
        // масло на дне
        var butter = K.build([part(K.rbox(1.6, 0.5, 1.2, 0.15, 2), '#FFE9A8', [0, 0.1, 0], [0, 0.3, 0])], { outline: 0.03 });
        butter.position.set(3.5 * W, 0, -1.5); tilt.add(butter);
        pan.mesh = tilt;
        var cupM = K.cup({ color: '#4D6BFE' }); cupM.scale.setScalar(3.2); cupM.rotation.x = PI; cupM.position.set(0, -0.35, 0);
        scene.add(cupM);
        scene.add(K.build([
          part(new THREE.CylinderGeometry(1.2, 1.8, -4.5 - FLOOR, 16), '#F4FBFF', [0, (-4.4 + FLOOR) / 2, 0]),
          part(new THREE.CylinderGeometry(4, 4.5, 0.5, 24), '#FFFFFF', [0, FLOOR + 0.25, 0]),
        ], { shiny: true, outline: 0.05 }));
        flushTemp();
        var pc = [{ x: -7.5 * W, y: 5.8 }, { x: 7.5 * W, y: 5.8 }];
        if (R > 1) pc.push({ x: 0, y: 5.8 });
        if (R > 1.3) pc.push({ x: -5.5, y: 9.8 }, { x: 5.5, y: 9.8 });
        addCookies(pc);
      }
      var basePlat = plats.map(function (pl) { return { x: pl.x, y: pl.y }; });
      function placePlats(t, dt) {
        for (var i = 0; i < plats.length; i++) {
          var pl = plats[i], bp = basePlat[i];
          var nx = bp.x + (pl.mx ? Math.sin(t * pl.sp + pl.ph) * pl.mx : 0);
          var ny = bp.y + (pl.my ? Math.sin(t * pl.sp + pl.ph) * pl.my : 0);
          pl.dx = nx - pl.x; pl.dy = ny - pl.y;
          pl.x = nx; pl.y = ny;
          pl.mesh.position.set(pl.x, pl.y - pl.top, 0);
        }
      }
      placePlats(0, 0);
      for (var pi0 = 0; pi0 < plats.length; pi0++) plats[pi0].dx = plats[pi0].dy = 0;

      var fx = K.fx(scene, { groundAt: function (x) { var g = surfaceBelow(x, 50, false); return g == null ? FLOOR : g; }, max: 260 });

      /* ---------------- геометрия мира ---------------- */
      function runAt(x) { for (var i = 0; i < runs.length; i++) if (x >= runs[i].x0 && x <= runs[i].x1) return runs[i]; return null; }
      function sliceAt(x) { var i = Math.floor((x + half) / slW); return i >= 0 && i < SL_N ? slices[i] : null; }
      function panY(x) { return pan.y0 + x * Math.tan(pan.a); }
      // основная арена (торт/сковорода) под x: высота верха или null
      function mainAt(x) {
        if (pan) return Math.abs(x) <= pan.hw ? panY(x) : null;
        return runAt(x) ? 0 : null;
      }
      function mainRange() {
        if (pan) return [-pan.hw, pan.hw];
        if (!runs.length) return [0, 0];
        return [runs[0].x0, runs[runs.length - 1].x1];
      }
      // верх самой высокой опоры под точкой (x, y); null — пропасть
      function surfaceBelow(x, y, noPlats) {
        var best = null, m = mainAt(x);
        if (m != null && y >= m - 0.25) best = m;
        if (!noPlats) for (var i = 0; i < plats.length; i++) {
          var p = plats[i];
          if (Math.abs(x - p.x) <= p.hw && y >= p.y - 0.2 && (best == null || p.y > best)) best = p.y;
        }
        return best;
      }

      /* ---------------- камера сбоку ---------------- */
      var cam = { x: 0, y: 3, dist: 24, trauma: 0, pitch: 0.3, yaw: 0, t: 0 };
      var tanH = Math.tan(camera.fov * PI / 360);
      function camAim(list) {
        var n = 0, mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
        for (var i = 0; i < list.length; i++) {
          var b = list[i]; n++;
          if (b.x < mnx) mnx = b.x; if (b.x > mxx) mxx = b.x; if (b.y < mny) mny = b.y; if (b.y > mxy) mxy = b.y;
        }
        if (!n) { mnx = -6; mxx = 6; mny = 0; mxy = 4; }
        // в кадре всегда середина арены и низ платформ — видно, где драться
        if (mnx > -5) mnx = -5; if (mxx < 5) mxx = 5; if (mny > -0.5) mny = -0.5; if (mxy < 5.5) mxy = 5.5;
        mxy += 1.6;   // сверху — подписи над головами и таймер партии: им нужен запас
        var asp = camera.aspect || 16 / 9;
        // HUD партии вписан в 16:9 по центру: на узком экране (4:3) он ниже края окна — кадр строим по этой полосе
        var tanV = tanH * Math.min(1, asp / (16 / 9));
        var hw = (mxx - mnx) / 2 + 4.2, hh = (mxy - mny) / 2 + 3.6;
        var d = Math.max(hw / (tanH * asp), hh / tanV, 19);
        var dMax = (R > 1 ? 43 : 46) * Math.max(1, 1.5 / asp);   // портрет/узкий экран: можно отъехать дальше
        return { x: (mnx + mxx) / 2, y: Math.max(0, (mny + mxy) / 2 + 0.6), d: Math.min(d, dMax) };
      }
      function camUpdate(dt, list, snap) {
        var a = camAim(list);
        var k = snap ? 1 : 1 - Math.exp(-3 * dt), kd = snap ? 1 : 1 - Math.exp(-(a.d > cam.dist ? 2.8 : 1.3) * dt);
        cam.x += (a.x - cam.x) * k; cam.y += (a.y - cam.y) * k; cam.dist += (a.d - cam.dist) * kd;
        cam.t += dt;
        cam.trauma = Math.max(0, cam.trauma - dt * 1.8);
        var yaw = cam.yaw + Math.sin(cam.t * 0.31) * 0.035;            // лёгкий дрейф — параллакс фона
        var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
        camera.position.set(cam.x + Math.sin(yaw) * cp * cam.dist, cam.y + sp * cam.dist, Math.cos(yaw) * cp * cam.dist);
        if (cam.trauma > 0) {
          var s = cam.trauma * cam.trauma * 0.7, t = performance.now() / 1000;
          camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * s * 0.5;
          camera.position.y += (Math.sin(t * 59 + 1) + Math.sin(t * 37)) * s * 0.5;
        }
        camera.lookAt(cam.x, cam.y, 0);
        lights.follow({ x: cam.x, z: 0 });
      }
      function shake(k) { cam.trauma = Math.min(1, cam.trauma + k); }

      /* ---------------- игроки ---------------- */
      var bodies = [];
      var hitStop = 0, statusT = 0, idleT = 0, celebT = 0, clock = 0, started = false;
      var tmpV = new V3(), tmpV2 = new V3();
      var pinTpl = null, chiliTpl = null;

      function pinModel() {
        if (!pinTpl) {
          pinTpl = K.build([
            part(new THREE.CylinderGeometry(0.3, 0.3, 1.8, 14), '#E9B47A', [0, 1.35, 0]),
            part(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 8), '#8A5A33', [0, 0.2, 0]),
            part(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 8), '#8A5A33', [0, 2.5, 0]),
            part(new THREE.SphereGeometry(0.16, 8, 6), '#8A5A33', [0, -0.05, 0]),
            part(new THREE.SphereGeometry(0.16, 8, 6), '#8A5A33', [0, 2.75, 0]),
            part(new THREE.CylinderGeometry(0.305, 0.305, 0.1, 14), CLOTH, [0, 0.8, 0]),
            part(new THREE.CylinderGeometry(0.305, 0.305, 0.1, 14), CLOTH, [0, 1.9, 0]),
          ], { outline: 0.035 });
          flushTemp(); own.push(pinTpl);
        }
        return pinTpl.clone();
      }
      function chiliModel() {
        if (!chiliTpl) {
          chiliTpl = K.build([
            part(new THREE.ConeGeometry(0.34, 1.3, 12), '#E8322F', [0, 0.65, 0], [PI, 0, 0.25]),
            part(new THREE.SphereGeometry(0.34, 12, 8), '#E8322F', [-0.05, 1.28, 0], null, [1, 0.6, 1]),
            part(new THREE.CylinderGeometry(0.07, 0.1, 0.4, 6), '#3BB273', [0.02, 1.62, 0], [0, 0, -0.4]),
            part(new THREE.SphereGeometry(0.24, 8, 6), '#3BB273', [-0.05, 1.42, 0], null, [1, 0.45, 1]),
          ], { outline: 0.035, shiny: true });
          flushTemp(); own.push(chiliTpl);
        }
        return chiliTpl.clone();
      }

      function faceAngle(dir) { return dir * 1.05; }     // вбок и чуть к камере — лицо видно
      function syncScore(p) { var d = p.data; p.score = p.out || d.lives <= 0 ? 0 : 1000 + d.lives * 100 + d.kos; }

      function setupPlayers() {
        var n = G.players.length;
        G.players.forEach(function (p, i) {
          var x = n <= 1 ? 0 : (-8 + 16 * i / (n - 1)) * W;
          if (n === 2) x = i ? 5 : -5;
          var gy = mainAt(x); if (gy == null) gy = 0;
          var J = K.jelly(p.look, { r: 1 });
          scene.add(J.group);
          var b = { x: x, y: gy + 1, vx: 0, vy: 0, r: 1, grounded: true, groundY: gy, p: p, off: false, plat: null, onMain: true, landV: 0 };
          bodies.push(b);
          p.data = {
            J: J, b: b, dir: x > 0 ? -1 : 1, pct: 0, pctPop: 0, lives: LIVES, kos: 0,
            cd: 0, slapT: -1, hits: [], pound: false, hang: 0, lag: 0, stun: 0, dizzy: 0, inv: 0, dbl: false,
            coy: 0, buf: 0, dropT: 0, ko: false, koT: 0, splat: false, respawnT: 0, drop: false,
            lastBy: null, lastAt: -99, pin: 0, pinT: 0, pinPivot: null, chili: 0, chiliFx: 0,
          };
          J.update(0, { x: x, y: gy, z: 0, grounded: true, ground: gy, facing: faceAngle(p.data.dir) });
          J.spawn();
          syncScore(p);
        });
      }

      function project(J) { return G.three.project(J.top(tmpV)); }
      function projectPt(x, y) { tmpV2.set(x, y, 0); return G.three.project(tmpV2); }
      var recentPops = [];   // недавние всплывашки (время партии) — чтобы «Шлёп!»/«ПЛЮХ!» не ложились друг на друга
      function popupAt(text, x, y, color) {
        var s = projectPt(x, y); if (!s.visible) return;
        // сверху таймер и строка статуса (до y≈124), всплывашка ещё поднимается на ~66 — ниже 190 не опускаем
        var px = clamp(s.x, 80, 1520), py = clamp(s.y, 190, 760), now = G.time + idleT;
        for (var i = recentPops.length - 1; i >= 0; i--) if (now - recentPops[i].t > 0.7) recentPops.splice(i, 1);
        var dir = 0;
        for (var tries = 0; tries < 5; tries++) {
          var hit = false;
          for (i = 0; i < recentPops.length; i++) {
            var q = recentPops[i], qy = q.y - (now - q.t) * 60;   // старая уже поднялась (партия двигает их на 60/с)
            if (Math.abs(px - q.x) < 170 && Math.abs(py - qy) < 46) { hit = true; break; }
          }
          if (!hit) break;
          if (!dir) dir = py - 48 < 190 ? 1 : -1;   // разводим по высоте (у верхнего края — вниз)
          py = clamp(py + dir * 48, 190, 820);
        }
        recentPops.push({ t: now, x: px, y: py });
        G.popup(text, px, py, color);
      }
      function burst(kind, x, y, z, o) { tmpV2.set(x, y, z || 0); fx.burst(kind, tmpV2, o); }

      /* ---------------- физика (плоскость X/Y) ---------------- */
      function physics(dt) {
        var n = Math.max(1, Math.min(6, Math.ceil(dt * 120 - 1e-6))), h = dt / n;
        for (var it = 0; it < n; it++) {
          for (var i = 0; i < bodies.length; i++) {
            var b = bodies[i]; if (b.off) continue;
            var d = b.p.data, wasG = b.grounded;
            b.vy += GRAV * h;
            if (b.vy < -36) b.vy = -36;
            var pb = b.y - b.r;
            b.x += b.vx * h; b.y += b.vy * h;
            b.grounded = false; b.plat = null; b.onMain = false;
            if (d.ko) {   // вылетел: падает на пол кухни
              if (b.y - b.r < FLOOR) { b.y = FLOOR + b.r; if (b.vy < 0) b.vy = 0; b.grounded = true; b.groundY = FLOOR; b.vx *= 0.9; }
              if (Math.abs(b.x) > 47) { b.x = sgn(b.x) * 47; b.vx *= -0.3; }
              continue;
            }
            // платформы: только сверху
            if (b.vy <= 0.5 && d.dropT <= 0) {
              for (var q = 0; q < plats.length; q++) {
                var pl = plats[q];
                if (Math.abs(b.x - pl.x) <= pl.hw + 0.25 && pb >= pl.y - 0.3 && b.y - b.r < pl.y) {
                  b.y = pl.y + b.r; land(b, wasG); b.groundY = pl.y; b.plat = pl;
                }
              }
            }
            // сковородка: наклонная, тоже только сверху
            if (pan && b.vy <= 0.5 && Math.abs(b.x) <= pan.hw) {
              var gy = panY(b.x);
              if (pb >= gy - 0.45 && b.y - b.r < gy) { b.y = gy + b.r; land(b, wasG); b.groundY = gy; b.onMain = true; }
            }
            // торт/мармелад: сплошные коробки
            for (q = 0; q < runs.length; q++) {
              var R = runs[q];
              var cx = clamp(b.x, R.x0, R.x1), cy = clamp(b.y, R.y0, R.y1);
              var dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy;
              if (d2 >= b.r * b.r) continue;
              var dl = Math.sqrt(d2), nx, ny, pen;
              if (dl > 1e-6) { nx = dx / dl; ny = dy / dl; pen = b.r - dl; }
              else {
                var ex = [b.x - R.x0, R.x1 - b.x, b.y - R.y0, R.y1 - b.y], m = 0;
                for (var e = 1; e < 4; e++) if (ex[e] < ex[m]) m = e;
                nx = m === 0 ? -1 : m === 1 ? 1 : 0; ny = m === 2 ? -1 : m === 3 ? 1 : 0; pen = ex[m] + b.r;
              }
              b.x += nx * pen; b.y += ny * pen;
              var vn = b.vx * nx + b.vy * ny;
              if (ny > 0.6) { if (b.vy < 0) land(b, wasG); else b.grounded = true; b.groundY = 0; b.onMain = true; }
              else if (vn < 0) { b.vx -= 1.2 * vn * nx; b.vy -= 1.2 * vn * ny; }
            }
          }
          // желейки толкаются
          for (i = 0; i < bodies.length; i++) {
            var a = bodies[i]; if (a.off || a.p.data.ko) continue;
            for (var j = i + 1; j < bodies.length; j++) {
              var c = bodies[j]; if (c.off || c.p.data.ko) continue;
              var ddx = c.x - a.x, ddy = c.y - a.y, rr = a.r + c.r, dd = ddx * ddx + ddy * ddy;
              if (dd >= rr * rr || dd < 1e-9) continue;
              var L = Math.sqrt(dd), ux = ddx / L, uy = ddy / L, pn = (rr - L) * 0.5;
              a.x -= ux * pn; a.y -= uy * pn; c.x += ux * pn; c.y += uy * pn;
              var rv = (c.vx - a.vx) * ux + (c.vy - a.vy) * uy;
              if (rv < 0) { var jm = -rv * 0.6; a.vx -= jm * ux; a.vy -= jm * uy; c.vx += jm * ux; c.vy += jm * uy; }
              if (uy < -0.6 && a.vy <= 0) { a.grounded = true; a.groundY = c.y + c.r; if (a.vy < 0) a.vy = 0; }
              if (uy > 0.6 && c.vy <= 0) { c.grounded = true; c.groundY = a.y + a.r; if (c.vy < 0) c.vy = 0; }
            }
          }
        }
      }
      function land(b, wasG) {
        var sp = -b.vy, d = b.p.data;
        if (!wasG && sp > 2) b.landV = Math.max(b.landV || 0, sp);
        b.vy = (d.stun > 0 && sp > 12) ? sp * 0.35 : 0;     // оглушённый от сильного удара отскакивает
        b.grounded = b.vy <= 0.01;
      }

      /* ---------------- удары ---------------- */
      function doHit(A, T, dir, kind) {
        var t = T.data;
        if (T.out || t.ko || t.inv > 0) return false;
        var k = KIND[kind];
        t.pct = Math.min(999, t.pct + k.dmg + Math.random() * k.rnd);
        var kb = k.base + t.pct * k.scale;
        var b = t.b;
        b.vx = dir * kb; b.vy = Math.max(b.vy * 0.3, k.up + kb * k.upk);
        b.grounded = false;
        t.stun = Math.max(t.stun, k.stun + (k.stunPct ? Math.min(0.9, t.pct * k.stunPct) : 0));
        if (k.dizzy) t.dizzy = t.stun;
        t.pound = false; t.slapT = -1; t.hang = 0;
        t.lastBy = A; t.lastAt = G.time; t.pctPop = 1;
        t.dir = -dir;
        t.J.hit(Math.min(1, 0.45 + kb / 22), dir, 0);
        if (kind === 'stomp') t.J.squash(1);
        var px = (A.data.b.x + b.x) / 2, py = (A.data.b.y + b.y) / 2 + 0.4;
        burst('stars', px, py, 0.4, { power: Math.min(1, kb / 18), n: kb > 13 ? 9 : 5 });
        burst('drops', px, py, 0.4, { color: T.color, n: (5 + Math.min(10, kb * 0.5)) | 0, power: 0.45, dir: { x: dir * 0.6, z: 0 } });
        var hard = clamp(kb / 20, 0.3, 1);
        if (kind === 'pin') { G.sfx('clunk', { vol: 0.7 }); G.sfx('bump', { vol: 0.6, pitch: 0.7 }); }
        else if (kind === 'stomp') { G.sfx('splat', { vol: 0.7, pitch: 1.2 }); G.sfx('wobble', { vol: 0.5 }); }
        else if (kind === 'wave') G.sfx('bump', { vol: 0.4, pitch: 0.8 });
        else G.sfx('bump', { vol: 0.35 + hard * 0.45, pitch: 1.25 - hard * 0.45 });
        shake(Math.min(0.75, kb / 28));
        if (kb > 14) { hitStop = Math.max(hitStop, 0.05 + Math.min(0.07, (kb - 14) * 0.006)); G.shake(Math.min(8, kb * 0.3)); }
        G.buzz(T, (50 + kb * 5) | 0); G.buzz(A, 30);
        if (WORDS[kind] && clock - (A.data.wordT || -9) > 0.3 && (kind !== 'slap' || kb > 9 || Math.random() < 0.5)) A.data.wordT = clock, popupAt(pickA(WORDS[kind]), px, py + 1.6, kind === 'slap' ? '#FF6F91' : CLOTH);
        return true;
      }

      function startSlap(p) {
        var d = p.data, b = d.b;
        // помощь прицелу: ближайший враг рядом — повернуться к нему
        var best = null, bd = 3.4;
        for (var i = 0; i < G.players.length; i++) {
          var o = G.players[i]; if (o === p || o.out || o.data.ko) continue;
          var dx = o.data.b.x - b.x, dy = o.data.b.y - b.y;
          if (Math.abs(dy) < 1.8 && Math.abs(dx) < bd && (dx * d.dir > -0.3 || Math.abs(p.inp.x) < 0.3)) { bd = Math.abs(dx); best = o; }
        }
        if (best) d.dir = sgn(best.data.b.x - b.x);
        d.slapT = 0; d.cd = 0.42; d.hits.length = 0;
        var dash = 10.5 * (d.chili > 0 ? 1.4 : 1) * (d.pin > 0 ? 0.85 : 1);
        b.vx = d.dir * dash;
        if (b.grounded) b.vy = 2.6;
        G.sfx(d.pin > 0 ? 'throw' : 'whoosh', { vol: 0.4, pitch: 1.05 + Math.random() * 0.25 });
        d.J.poke(d.dir, 0, 0.35);
      }
      function startPound(p) {
        var d = p.data;
        d.pound = true; d.hang = 0.11;
        d.J.squash(0.35);
        G.sfx('whoosh', { vol: 0.45, pitch: 0.6 });
      }

      /* ---------------- бонусы: скалка и перчинка ---------------- */
      var bonuses = [], nextBonus = 7;
      var glowG = new THREE.CircleGeometry(1.1, 20);
      var glowM = { pin: new THREE.MeshBasicMaterial({ color: K.color('#FFE14D'), transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false }),
        chili: new THREE.MeshBasicMaterial({ color: K.color('#FF7A3D'), transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false }) };
      function spawnBonus() {
        var spots = [], i;
        if (pan) for (i = -8; i <= 8; i += 4) spots.push({ x: i * W, on: 'pan' });
        for (i = 0; i < slices.length; i++) { var s = slices[i]; if (s.state === 'ok' && s.at > G.time + 10) spots.push({ x: s.cx, on: 'main' }); }
        plats.forEach(function (pl) { if (!pl.mx && !pl.my) spots.push({ x: pl.x, on: pl }); });
        spots = spots.filter(function (sp) { return !bonuses.some(function (o) { return Math.abs(o.x - sp.x) < 3; }); });
        if (!spots.length) return;
        var sp = pickA(spots), kind = Math.random() < 0.5 ? 'pin' : 'chili';
        var g = new THREE.Group();
        var item = kind === 'pin' ? pinModel() : chiliModel();
        if (kind === 'pin') { item.rotation.z = PI / 2; item.position.set(1.35, 0, 0); } else item.position.set(0, -0.7, 0);
        var spin = new THREE.Group(); spin.add(item); g.add(spin);
        var glow = new THREE.Mesh(glowG, glowM[kind]); glow.rotation.x = -PI / 2; glow.position.y = 0.04; g.add(glow);
        scene.add(g);
        var B = { kind: kind, g: g, spin: spin, glow: glow, x: sp.x, y: 0, on: sp.on, t: 0, life: 16 };
        bonusY(B);
        bonuses.push(B);
        G.sfx('pop', { vol: 0.5, pitch: 1.3 });
      }
      function bonusY(B) {
        B.y = B.on === 'main' ? 0 : B.on === 'pan' ? panY(B.x) : B.on.y;
        B.g.position.set(B.x, B.y, 0);
        if (B.on === 'pan') B.g.rotation.z = pan.a;
      }
      function removeBonus(B) {
        var i = bonuses.indexOf(B); if (i >= 0) bonuses.splice(i, 1);
        scene.remove(B.g);
      }
      function giveBonus(p, B) {
        var d = p.data;
        if (B.kind === 'pin') {
          d.pin = 3; d.pinT = 14;
          if (!d.pinPivot) {
            d.pinPivot = new THREE.Group();
            d.pinPivot.add(pinModel());
            d.pinPivot.position.set(0.85, 0.85, 0.35);
            d.J.yawG.add(d.pinPivot);
          }
          d.pinPivot.visible = true;
          G.sfx('coin', { vol: 0.6 }); popupAt('Скалка!', B.x, B.y + 2.6, '#C98B55');
        } else {
          d.chili = 7;
          G.sfx('sizzle', { vol: 0.6 }); popupAt('Перчинка!', B.x, B.y + 2.6, CLOTH);
        }
        burst('confetti', B.x, B.y + 1, 0, { n: 18, power: 0.5 });
        d.J.celebrate();
        G.buzz(p, 60);
        removeBonus(B);
      }
      function updateBonuses(dt, live) {
        for (var i = bonuses.length - 1; i >= 0; i--) {
          var B = bonuses[i];
          B.t += dt; B.life -= dt;
          bonusY(B);
          var arrive = Math.min(1, B.t / 0.5);
          B.spin.position.y = 1.25 + (1 - arrive) * 7 + Math.sin(B.t * 3) * 0.22;
          B.spin.rotation.y += dt * 2.2;
          B.glow.scale.setScalar(0.8 + Math.sin(B.t * 5) * 0.15);
          if (B.life < 3) B.g.visible = (B.t * 8 | 0) % 2 === 0;
          if (B.life <= 0 || (B.on === 'main' && !runAt(B.x))) { burst('dust', B.x, B.y + 1, 0, { n: 8 }); removeBonus(B); continue; }
          if (!live || arrive < 1) continue;
          for (var j = 0; j < G.players.length; j++) {
            var p = G.players[j], d = p.data;
            if (p.out || d.ko || !d.b) continue;
            if (Math.abs(d.b.x - B.x) < 1.4 && Math.abs(d.b.y - (B.y + 1.2)) < 1.7) { giveBonus(p, B); break; }
          }
        }
      }

      /* ---------------- края крошатся / тают; сковородка качается ---------------- */
      var crumbleSaid = 0;
      function updateSlices(dt, live) {
        var changed = false;
        for (var i = 0; i < slices.length; i++) {
          var s = slices[i], m = s.mesh;
          if (s.wob > 0) { s.wob = Math.max(0, s.wob - dt * 2.2); m.scale.set(1 + Math.sin(clock * 30) * 0.035 * s.wob, 1 - Math.sin(clock * 30) * 0.06 * s.wob, 1); }
          if (live && s.state === 'ok' && G.time >= s.at - 1.8) {
            s.state = 'warn';
            G.sfx(SLIPPY ? 'slurp' : 'crack', { vol: 0.5, pitch: 0.9 + Math.random() * 0.2 });
            burst('dust', s.cx, -0.5, 3.6, { color: SLIPPY ? '#C9F59A' : SPONGE, n: 8, power: 0.6 });
            if (!crumbleSaid) { crumbleSaid = 1; G.status(SLIPPY ? 'Мармелад тает! Держитесь ближе к середине' : 'Торт крошится! Держитесь ближе к середине'); statusT = 3.5; }
            else if (crumbleSaid === 1 && s.at > 55) { crumbleSaid = 2; G.status('Остался последний кусочек!'); statusT = 3; }
          }
          if (s.state === 'warn') {
            m.position.x = s.cx + (Math.random() - 0.5) * 0.12; m.position.y = (Math.random() - 0.5) * 0.06;
            if (live && G.time >= s.at) {
              s.state = 'fall'; s.vy = 1.5; changed = true;
              s.spinDir = s.cx < 0 ? 1 : -1;
              G.sfx('clunk', { vol: 0.6, pitch: 0.55 }); shake(0.25);
              burst('dust', s.cx, -1, 2, { color: SLIPPY ? '#C9F59A' : SPONGE, n: 14, power: 0.9 });
              burst('drops', s.cx, -1, 2, { color: SLIPPY ? '#8EDB4F' : JAM, n: 6, power: 0.4 });
            }
          } else if (s.state === 'fall') {
            s.vy += GRAV * 0.8 * dt;
            m.position.y += s.vy * dt;
            m.position.x -= s.spinDir * 1.2 * dt;
            m.rotation.z += s.spinDir * dt * 0.9;
            m.rotation.x += dt * 0.3;
            if (m.position.y < FLOOR + 1.2) {
              s.state = 'gone'; m.position.y = FLOOR + 1.2;
              burst('dust', m.position.x, FLOOR + 0.3, 0, { color: SPONGE, n: 12, power: 1 });
              G.sfx('splat', { vol: 0.35, pitch: 0.5 });
            }
          }
        }
        if (changed) rebuildRuns();
      }
      function updatePan(dt, live) {
        if (!pan) return;
        // чем дальше, тем сильнее раскачивается
        var late = live ? clamp((G.time - 25) / 40, 0, 1) : 0;
        pan.lim = (0.13 + late * 0.15) / W;
        var torque = 0;
        for (var i = 0; i < bodies.length; i++) { var b = bodies[i]; if (!b.off && b.onMain && !b.p.data.ko) torque += b.x; }
        var spring = 3.2 - late * 1.8;
        pan.w += (-torque * 0.022 / (W * W) - spring * pan.a - 1.6 * pan.w) * dt;
        if (live) pan.w += Math.sin(G.time * 0.9) * late * 0.08 * dt * 10;   // сама покачивается к концу
        pan.a += pan.w * dt;
        if (pan.a > pan.lim) { pan.a = pan.lim; pan.w *= -0.3; } else if (pan.a < -pan.lim) { pan.a = -pan.lim; pan.w *= -0.3; }
        pan.mesh.rotation.z = pan.a;
        if (live && late > 0 && crumbleSaid === 0) { crumbleSaid = 1; G.status('Сковородка раскачивается!'); statusT = 3; }
      }

      /* ---------------- управление игроком ---------------- */
      function control(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        d.cd -= dt; d.inv -= dt; d.lag -= dt; d.dropT -= dt;
        if (d.stun > 0) d.stun -= dt;
        if (d.dizzy > 0) d.dizzy -= dt;
        if (d.chili > 0) d.chili -= dt;
        if (d.pinT > 0) { d.pinT -= dt; if (d.pinT <= 0) d.pin = 0; }
        if (d.pinPivot) d.pinPivot.visible = d.pin > 0;
        if (b.grounded) { d.dbl = false; d.coy = 0.11; } else d.coy -= dt;
        // джойстик/клавиша вверх — тоже прыжок (с клавиатуры W/↑ — привычно для платформера); только нажатие, не удержание
        var upNow = (+inp.y || 0) < -0.65, upPress = upNow && !d.upHeld, jumpPress = inp.aPressed || upPress;
        d.upHeld = upNow;
        if (jumpPress) d.buf = 0.12; else d.buf -= dt;
        var slick = SLIPPY && b.grounded && b.onMain;
        if (pan && b.grounded && b.onMain) b.vx += GRAV * Math.sin(pan.a) * 0.75 * dt;   // съезжает по наклону
        if (d.stun > 0) {   // оглушён: катится
          if (b.grounded) b.vx *= Math.exp(-(slick ? 0.8 : 5) * dt); else b.vx *= Math.exp(-0.5 * dt);
          return;
        }
        if (d.pound) {
          if (d.hang > 0) { d.hang -= dt; b.vy = 0.5; b.vx *= Math.exp(-10 * dt); if (d.hang <= 0) b.vy = -30; }
          else { b.vy = Math.min(b.vy, -30); b.vx *= Math.exp(-6 * dt); }
          return;
        }
        if (d.slapT >= 0) {
          d.slapT += dt;
          if (d.slapT > 0.24) d.slapT = -1; else { b.vx *= Math.exp(-(slick ? 0.3 : 2) * dt); return; }
        }
        var x = clamp(+inp.x || 0, -1, 1), down = (+inp.y || 0) > 0.55;
        if (Math.abs(x) > 0.2) d.dir = sgn(x);
        var speed = (slick ? 9 : 7.6) * (d.chili > 0 ? 1.45 : 1);
        var acc = (b.grounded ? (slick ? 9 : 58) : 26) * dt;
        if (d.lag > 0) x = 0;
        var dv = x * speed - b.vx;
        if (Math.abs(x) > 0.05 || b.grounded) b.vx += clamp(dv, -acc, acc);
        // прыжок: с земли (койот + буфер), вниз+прыжок на платформе — спрыгнуть, в воздухе — двойной
        if (d.buf > 0 && d.lag <= 0) {
          if (down && b.grounded && b.plat) { d.dropT = 0.25; d.buf = 0; b.y -= 0.12; b.grounded = false; }
          else if (d.coy > 0) {
            b.vy = 13; d.buf = 0; d.coy = 0; b.grounded = false;
            G.sfx('boing', { vol: 0.32, pitch: 0.9 + Math.random() * 0.2 });
          } else if (jumpPress && !d.dbl) {
            d.dbl = true; d.buf = 0; b.vy = 12.5;
            G.sfx('boing', { vol: 0.32, pitch: 1.45 });
            d.J.poke(0, 0, 0.4); d.J.squash(0.25);
            burst('ring', b.x, b.y - 0.9, 0, { color: '#FFFFFF', radius: 1.2, power: 0.4 });
          }
        }
        if (!inp.a && !upNow && b.vy > 0 && !d.dbl) b.vy -= 42 * dt;   // отпустил — прыжок ниже
        if (inp.bPressed && d.lag <= 0) {
          var below = surfaceBelow(b.x, b.y - b.r, d.dropT > 0);
          var hgt = below == null ? 99 : b.y - b.r - below;
          if (!b.grounded && hgt > 0.8) startPound(p);
          else if (d.cd <= 0) startSlap(p);
        }
      }

      // липкая желейка цепляется за край арены, если тянется к нему
      function ledgeGrab(p) {
        var d = p.data, b = d.b;
        if (b.grounded || d.stun > 0 || d.pound || b.vy > 8 || mainAt(b.x) != null) return;
        var want = (p.bot || p.offline) ? (d.wantX || 0) : (+p.inp.x || 0);
        if (Math.abs(want) < 0.3) return;
        var toward = sgn(want);
        for (var s = 0.4; s <= 1.61; s += 0.4) {
          var tx = b.x + toward * s, gy = mainAt(tx);
          if (gy == null) continue;
          var bot = b.y - b.r - gy;
          if (bot < -1.7 || bot > 0.25) return;
          b.x = tx + toward * 0.3; b.y = gy + b.r + 0.05; b.vy = 2; b.vx = toward * 2;
          d.dbl = false;
          d.J.squash(0.5);
          G.sfx('grab', { vol: 0.5 });
          return;
        }
      }

      function koPlayer(p) {
        var d = p.data, b = d.b;
        d.ko = true; d.koT = 0; d.splat = false; d.pound = false; d.slapT = -1; d.stun = 0; d.dizzy = 0;
        d.lives--;
        var killer = d.lastBy && G.time - d.lastAt < 6 && d.lastBy !== p ? d.lastBy : null;
        var ex = clamp(b.x, cam.x - 9, cam.x + 9), ey = clamp(b.y, cam.y - 4, cam.y + 5);
        if (killer) {
          killer.data.kos++; syncScore(killer);
          var ks = project(killer.data.J);
          if (ks.visible) G.popup('+1', ks.x, Math.max(190, ks.y - 30), '#1E9E8F');
          G.sfx('coin', { vol: 0.45, pitch: 1.2 });
          popupAt('Вылет!', ex, ey, CLOTH);
          // победитель радуется: сальто на месте (только картинка, физику не трогает)
          if (killer.data.J && !killer.data.ko && !killer.out) killer.data.J.celebrate();
        } else popupAt(pickA(['Сам упал!', 'Ой-ой!', 'Скользко!']), ex, ey, '#9B5DE5');
        syncScore(p);
        burst('drops', ex, ey, 0, { color: p.color, n: 14, power: 0.9 });
        burst('stars', ex, ey, 0, { n: 6, power: 0.8 });
        G.sfx('throw', { vol: 0.5, pitch: 0.7 });
        shake(0.45); G.shake(5);
        G.buzz(p, 250);
        if (d.pinPivot) d.pinPivot.visible = false;
        d.pin = 0; d.chili = 0;
      }
      function splat(p) {
        var d = p.data, b = d.b;
        d.splat = true;
        burst('drops', b.x, FLOOR + 0.3, 0, { color: p.color, n: 18, power: 1 });
        burst('ring', b.x, FLOOR + 0.3, 0, { color: p.color, radius: 3.5, power: 0.8 });
        d.J.hit(1, 0, 1); d.J.squash(1);
        G.sfx('splat', { vol: 0.55, pitch: 0.7 });
        if (d.lives <= 0) {
          if (!p.out && !G.frozen) G.eliminate(p, { fx: false });
          b.off = true;
        } else d.respawnT = 1.1;
      }
      function respawn(p) {
        var d = p.data, b = d.b;
        var x = 0, tries = 0;
        if (R > 1) {   // широкая арена: из нескольких точек — самая свободная
          var rg = mainRange(), mid = (rg[0] + rg[1]) / 2, span = (rg[1] - rg[0]) * 0.36, far = -1;
          for (; tries < 8; tries++) {
            var cand = mid + rnd(-span, span), near = 1e9;
            for (var i = 0; i < G.players.length; i++) { var o = G.players[i]; if (o !== p && !o.out && !o.data.ko) near = Math.min(near, Math.abs(o.data.b.x - cand)); }
            if (near > far) { far = near; x = cand; }
          }
        } else do { x = rnd(-3.5, 3.5); tries++; } while (tries < 12 && G.players.some(function (o) { return o !== p && !o.data.ko && Math.abs(o.data.b.x - x) < 2; }));
        b.x = x; b.y = 13; b.vx = 0; b.vy = -2; b.grounded = false;
        d.ko = false; d.splat = false; d.inv = 2.2; d.pct = 0; d.pctPop = 1; d.stun = 0; d.dbl = false; d.drop = true; d.lastBy = null;
        d.J.group.visible = true;
        G.sfx('pop', { vol: 0.5 });
      }

      /* ---------------- общий шаг ---------------- */
      function platDepth(pl) { return pl.hw + 0.1; }
      function camTargets() {
        var list = [];
        for (var i = 0; i < G.players.length; i++) {
          var p = G.players[i], d = p.data;
          if (!d.b || p.out || d.ko) continue;
          if (d.drop && d.b.y > 5) continue;
          list.push(d.b);
        }
        return list;
      }

      function tick(dt, live) {
        var pdt = dt;
        if (hitStop > 0) { hitStop -= dt; pdt = dt * 0.12; }
        clock += pdt;
        updateSlices(dt, live);
        updatePan(pdt, live);
        placePlats(clock, pdt);
        if (live) {
          if (G.time > nextBonus && G.players.length) { if (bonuses.length < 2) spawnBonus(); nextBonus = G.time + 8 + Math.random() * 4; }
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        }
        updateBonuses(dt, live);
        var i, j, p, d, b, o, ob;
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; b = d.b; if (!b) continue;
          // едет вместе с платформой
          if (b.plat && b.grounded && !d.ko) { b.x += b.plat.dx; b.y += b.plat.dy; }
          if (live && !p.out && !d.ko) control(p, pdt);
          else if (!d.ko) { if (b.grounded) b.vx *= Math.exp(-6 * dt); d.pound = false; d.slapT = -1; }
        }
        physics(pdt);
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; b = d.b; if (!b) continue;
          if (b.landV) {
            if (b.landV > 15 && !d.ko) {
              burst('dust', b.x, b.y - b.r, 0, { n: 6, power: 0.6 });
              var sl = SLIPPY && b.onMain ? sliceAt(b.x) : null;
              if (sl) { sl.wob = 1; G.sfx('wobble', { vol: 0.25 }); }
            }
            b.landV = 0;
          }
          if (d.ko) {
            d.koT += dt;
            if (!d.splat && b.grounded) splat(p);
            if (d.splat && d.lives > 0 && live) { d.respawnT -= dt; if (d.respawnT <= 0) respawn(p); }
            continue;
          }
          if (p.out || !live) continue;
          ledgeGrab(p);
          // плюх приземлился
          if (d.pound && d.hang <= 0) {
            var stomped = false;
            for (j = 0; j < G.players.length; j++) {
              o = G.players[j]; if (o === p || o.out || o.data.ko) continue;
              ob = o.data.b; var dy = b.y - ob.y;
              if (Math.abs(ob.x - b.x) < 1.5 && dy > 0.5 && dy < 2.5 && doHit(p, o, sgn(ob.x - b.x + 0.01), 'stomp')) stomped = true;
            }
            if (stomped) { d.pound = false; b.vy = 13; d.dbl = false; }
            else if (b.grounded) {
              d.pound = false; d.lag = 0.22;
              burst('ring', b.x, b.y - b.r + 0.05, 0, { color: '#FFF4E2', radius: 3.4, power: 0.9 });
              burst('dust', b.x, b.y - b.r + 0.05, 0, { n: 12, power: 1 });
              G.sfx('splat', { vol: 0.5, pitch: 1.1 }); shake(0.3);
              if (pan && b.onMain) pan.w -= b.x * 0.05 / (W * W);
              var sl2 = SLIPPY && b.onMain ? sliceAt(b.x) : null; if (sl2) sl2.wob = 1;
              for (j = 0; j < G.players.length; j++) {
                o = G.players[j]; if (o === p || o.out || o.data.ko) continue;
                ob = o.data.b;
                if (Math.abs(ob.x - b.x) < 3.4 && Math.abs(ob.y - b.y) < 1.3) doHit(p, o, sgn(ob.x - b.x + (Math.random() - 0.5) * 0.01), 'wave');
              }
            }
          }
          // шлепок попадает
          if (d.slapT >= 0.02 && d.slapT <= 0.24) {
            var range = d.pin > 0 ? 2.7 : 2.15;
            for (j = 0; j < G.players.length; j++) {
              o = G.players[j]; if (o === p || o.out || o.data.ko || d.hits.indexOf(o) >= 0) continue;
              ob = o.data.b;
              var dx = ob.x - b.x;
              if (Math.abs(dx) > range || Math.abs(ob.y - b.y) > 1.6 || dx * d.dir < -0.5) continue;
              d.hits.push(o);
              var kind = d.pin > 0 ? 'pin' : 'slap';
              if (doHit(p, o, d.dir, kind)) {
                b.vx *= 0.25;
                if (kind === 'pin') { d.pin--; if (d.pin <= 0) d.pinT = 0; }
              }
            }
          }
          if (d.drop && b.grounded) { d.drop = false; burst('ring', b.x, b.y - b.r, 0, { color: p.color, radius: 2, power: 0.5 }); G.sfx('plop', { vol: 0.4 }); }
          if (d.chili > 0) {
            d.chiliFx -= dt;
            if (d.chiliFx <= 0) { d.chiliFx = 0.07; burst('dust', b.x - d.dir * 0.6, b.y - 0.6, 0, { color: Math.random() < 0.5 ? '#FF7A3D' : '#FFB627', n: 2, power: 0.3 }); }
          }
          // вылет за край
          if (b.x < -koX || b.x > koX || b.y < KO_LOW || b.y > KO_HIGH) koPlayer(p);
          // для наград (в тех же единицах, что 2D: r = 48 px)
          p.stats.dist += Math.abs(b.vx) * 48 * dt;
          if (!b.grounded) p.stats.air += dt;
        }
        // желейки
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; b = d.b; if (!b) continue;
          var J = d.J;
          var ground = d.ko ? FLOOR : (b.grounded ? b.groundY : surfaceBelow(b.x, b.y - b.r, false));
          J.update(dt, { x: b.x, y: b.y - b.r, z: d.ko ? 0 : K.passZ(d, b, plats, dt, platDepth), vx: b.vx, vy: b.vy, vz: 0, grounded: b.grounded, facing: faceAngle(d.dir), ground: ground == null ? FLOOR : ground });
          J.group.visible = !(d.inv > 0 && live && (G.time * 12 | 0) % 2 === 1);
          if (d.pinPivot && d.pin > 0) {
            var sw = -0.35;
            if (d.slapT >= 0) { var u = d.slapT / 0.24; sw = u < 0.3 ? -0.35 - u / 0.3 * 1.1 : -1.45 + (u - 0.3) / 0.7 * 3.1; }
            d.pinPivot.rotation.x += (sw - d.pinPivot.rotation.x) * Math.min(1, dt * 30);
          }
          if (d.pctPop > 0) d.pctPop = Math.max(0, d.pctPop - dt * 3);
        }
        for (i = 0; i < flames.length; i++) flames[i].scale.set(1 + Math.sin(clock * 17 + i) * 0.1, 1.7 + Math.sin(clock * 23 + i * 2) * 0.25, 1);
        fx.update(dt);
      }

      /* ---------------- боты ---------------- */
      // свободное место на широкой арене: платформа или точка на полу подальше от остальных
      function freeSpot(p) {
        var b = p.data.b, rg = mainRange(), mid = (rg[0] + rg[1]) / 2, hw = (rg[1] - rg[0]) / 2, spots = [], best = null, bs = -1e9, i, j;
        [-0.85, -0.55, -0.2, 0.2, 0.55, 0.85].forEach(function (k) { var x = mid + k * hw, y = mainAt(x); if (y != null) spots.push({ x: x, y: y + 1 }); });
        for (i = 0; i < plats.length; i++) spots.push({ x: plats[i].x, y: plats[i].y + 1 });
        for (i = 0; i < spots.length; i++) {
          var sp = spots[i], near = 9;
          for (j = 0; j < G.players.length; j++) {
            var o = G.players[j]; if (o === p || o.out || o.data.ko) continue;
            var to = o.data.restSpot && o.data.rest > 0 ? o.data.restSpot : o.data.b;
            near = Math.min(near, Math.hypot(to.x - sp.x, to.y - sp.y));
          }
          var sc = near - 0.2 * Math.hypot(sp.x - b.x, sp.y - b.y);
          if (sc > bs) { bs = sc; best = sp; }
        }
        return best;
      }
      function botInput(p, dt) {
        var d = p.data, b = d.b, inp = p.inp, L = G.level;
        var a = false, bb = false;
        if (d.holdA > 0) { d.holdA -= dt; a = true; }
        if (d.pendA && !d.lastA) { a = true; d.holdA = 0.2; d.pendA = false; }
        function pressA(hold) { if (d.lastA) { d.pendA = true; a = false; d.holdA = 0; } else { a = true; d.holdA = hold || 0.22; } }
        function pressB() { if (!d.lastB) bb = true; }
        var mx = 0, my = 0, i, o;
        d.think = (d.think || 0) - dt;
        if (d.think <= 0) {
          d.think = 0.25 + (1 - L) * 0.5 + Math.random() * 0.2;
          var best = null, bs = 1e9;
          for (i = 0; i < G.players.length; i++) {
            o = G.players[i]; if (o === p || o.out || o.data.ko || o.data.inv > 0.6 || o.data.drop) continue;
            var ob = o.data.b, s = Math.abs(ob.x - b.x) + Math.abs(ob.y - b.y) * 1.5 - L * o.data.pct * 0.03;
            if (R > 1) {   // в большой компании разбиваются на пары: занятую цель выбирают неохотно
              for (var j = 0; j < G.players.length; j++) if (j !== i && G.players[j] !== p && G.players[j].bot && G.players[j].data.tgt === o) s += 7;
              if (o.data.tgt === p) s -= 4;
            }
            if (s < bs) { bs = s; best = o; }
          }
          d.tgt = best;
          d.goB = null;
          if (d.pin <= 0 && d.chili <= 0) for (i = 0; i < bonuses.length; i++) { var B = bonuses[i]; if (Math.abs(B.x - b.x) < 5 + L * 5 && Math.abs(B.y - b.y) < 6) d.goB = B; }
          if (Math.random() < (1 - L) * 0.1) { d.wander = 0.5 + Math.random() * 0.6; d.wdir = Math.random() < 0.5 ? -1 : 1; }
        }
        var gx = 0, gy = 0, haveGoal = false;
        if (d.goB && bonuses.indexOf(d.goB) >= 0) { gx = d.goB.x; gy = d.goB.y; haveGoal = true; }
        else if (d.tgt && !d.tgt.out && !d.tgt.data.ko) {
          var tb = d.tgt.data.b;
          var side = L > 0.55 && Math.abs(tb.x) > 3 ? -sgn(tb.x) * 1.3 : 0;   // сильные заходят со стороны середины
          gx = Math.abs(tb.x - b.x) > 3 ? tb.x + side : tb.x; gy = tb.y; haveGoal = true;
        }
        if (!haveGoal) { gx = Math.sin(G.time * 0.4 + p.id.length) * 3; gy = 0; }
        if (R > 1) {   // большая компания: ударил или цель уже занята — отойти, а не лезть в общую кучу
          d.rest = (d.rest || 0) - dt;
          if (d.rest <= 0 && !d.goB && d.tgt && d.tgt.data.b) {
            var tg = d.tgt.data.b, mine = Math.hypot(tg.x - b.x, tg.y - b.y);
            if (mine < 9 && G.players.some(function (q) { return q !== p && q !== d.tgt && !q.out && !q.data.ko && Math.hypot(q.data.b.x - tg.x, q.data.b.y - tg.y) < Math.min(4.5, mine + 1); })) { d.rest = 1.4 + Math.random(); d.restSpot = freeSpot(p); }
          }
          // вокруг уже двое и больше — это куча, из неё выходят
          if (d.rest <= 0 && !d.goB && G.players.filter(function (q) { return q !== p && !q.out && !q.data.ko && Math.hypot(q.data.b.x - b.x, q.data.b.y - b.y) < 3.5; }).length >= 2 && Math.random() < 0.8) { d.rest = 1.2 + Math.random(); d.restSpot = freeSpot(p); }
          if (d.rest > 0 && d.restSpot && !d.goB) { gx = d.restSpot.x; gy = d.restSpot.y; }
        }
        var dx = gx - b.x;
        mx = Math.abs(dx) > 0.5 ? sgn(dx) : 0;
        // цель выше — запрыгнуть; цель ниже, а я на платформе — спрыгнуть
        if (b.grounded && gy > b.y + 1.5 && Math.abs(dx) < 4.5 && Math.random() < dt * (2 + L * 4)) pressA(0.3);
        if (b.grounded && b.plat && gy < b.y - 1.5 && Math.abs(dx) < 3 && Math.random() < dt * 2) { my = 1; pressA(0.05); }
        // край: впереди пропасть — к середине
        if (b.grounded && !(d.wander > 0)) {
          var look = b.x + mx * (1.2 + L * 1.4) + b.vx * (SLIPPY ? 0.4 : 0.15);
          if (surfaceBelow(look, b.y - b.r + 0.5, false) == null) mx = Math.abs(b.x) > 0.5 ? -sgn(b.x) * 0.7 : 0;
          if (pan && b.onMain && Math.abs(b.x) > pan.hw - 3 && L > 0.3) mx = -sgn(b.x);
        }
        var sl = b.onMain ? sliceAt(b.x) : null;
        if (sl && sl.state === 'warn' && L > 0.3) mx = -sgn(b.x);
        if (d.wander > 0) { d.wander -= dt; mx = d.wdir; }
        // над пропастью: к арене, двойной прыжок
        if (!b.grounded && surfaceBelow(b.x, b.y - b.r, false) == null && !d.pound) {
          var rg = mainRange();
          var home = b.x < rg[0] ? rg[0] + 1 : b.x > rg[1] ? rg[1] - 1 : 0;
          mx = sgn(home - b.x);
          if (!d.dbl && b.vy < 1 && b.y < 1.5 && !d.triedDbl) {
            d.triedDbl = true;
            if (Math.random() < 0.45 + L * 0.55) pressA(0.3);
          }
        }
        if (b.grounded) d.triedDbl = false;
        d.wantX = mx;
        // атака
        if (d.tgt && !d.tgt.out && !d.tgt.data.ko && d.tgt.data.inv <= 0) {
          var t2 = d.tgt.data.b, adx = t2.x - b.x, ady = t2.y - b.y;
          if (Math.abs(adx) < 2.0 && Math.abs(ady) < 1.2 && d.cd <= 0 && d.slapT < 0) {
            d.atk = (d.atk || 0) + dt;
            if (adx * d.dir < 0) mx = sgn(adx) * 0.5;
            if (d.atk > 0.3 - L * 0.25) { pressB(); d.atk = 0; if (R > 1) { d.rest = 2.6 + Math.random() * 1.6; d.restSpot = freeSpot(p); } }
          } else d.atk = 0;
          if (b.grounded && Math.abs(adx) < 3.5 && Math.abs(adx) > 1.2 && Math.abs(ady) < 1 && Math.random() < dt * (0.2 + L * 0.8)) { pressA(0.3); d.plan = 'pound'; }
          if (!b.grounded && !d.pound && Math.abs(adx) < 1.3 && ady < -1.2 && b.vy < 4 && (d.plan === 'pound' || Math.random() < dt * L * 4)) { pressB(); d.plan = null; mx = 0; }
        }
        if (b.grounded && Math.random() < dt * 0.12) pressA(0.15);
        inp.x = mx * (0.7 + L * 0.3); inp.y = my;
        inp.a = a; inp.b = bb;
        d.lastA = a; d.lastB = bb;
      }

      /* ---------------- 2D поверх ---------------- */
      function drawStar(ctx, x, y, r, rot) {
        ctx.beginPath();
        for (var k = 0; k < 10; k++) { var a = rot - PI / 2 + k * PI / 5, rr = k % 2 ? r * 0.45 : r; if (k) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
        ctx.closePath(); ctx.fillStyle = '#FFD23F'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
      }
      function drawCherry(ctx, x, y, r, on) {
        var ga = ctx.globalAlpha;
        if (!on) ctx.globalAlpha = ga * 0.35;
        ctx.beginPath(); ctx.moveTo(x, y - r * 0.6); ctx.quadraticCurveTo(x + r * 0.3, y - r * 1.6, x + r * 1.1, y - r * 1.8);
        ctx.lineWidth = 2; ctx.strokeStyle = '#3B7A3B'; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = on ? '#C8102E' : '#B9AFC2'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
        if (on) { ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, TAU); ctx.fillStyle = '#FFF'; ctx.fill(); }
        ctx.globalAlpha = ga;
      }
      function drawIcon(ctx, kind, x, y, s) {
        ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
        ctx.lineWidth = 2; ctx.strokeStyle = INK;
        if (kind === 'pin') {
          ctx.rotate(-0.5);
          ctx.fillStyle = '#8A5A33'; ctx.fillRect(-19, -2, 7, 4); ctx.fillRect(12, -2, 7, 4);
          ctx.fillStyle = '#E9B47A'; G.draw.rr(ctx, -12, -5, 24, 10, 4); ctx.fill(); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.moveTo(-8, -6); ctx.quadraticCurveTo(10, -10, 6, 12); ctx.quadraticCurveTo(-2, 2, -8, -6);
          ctx.fillStyle = '#E8322F'; ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#3BB273'; ctx.fillRect(-10, -10, 5, 6);
        }
        ctx.restore();
      }

      function drawTags(ctx) {
        for (var i = 0; i < G.players.length; i++) {
          var p = G.players[i], d = p.data;
          if (!d.J || p.out || d.ko) continue;
          var s = project(d.J);
          if (!s.visible) continue;
          var x = s.x, y = s.y;
          // подпись не лезет на таймер партии (по центру сверху, до y≈76) и на «Раунд N из M» слева
          var minY = x > 430 && x < 1170 ? 162 : 104;
          if (y < minY) y = minY;
          var pop = d.pctPop, sz = 30 + pop * 14;
          ctx.save();
          if (d.inv > 0 && !G.frozen) ctx.globalAlpha = 0.6;
          ctx.save();
          ctx.translate(x, y - 18); ctx.rotate(pop * Math.sin(G.time * 40) * 0.12);
          G.draw.text(ctx, Math.round(d.pct) + '%', 0, 0, { size: sz, color: pctColor(d.pct), outline: 7 });
          ctx.restore();
          G.draw.text(ctx, p.name, x, y - 50, { size: 20, font: 'hand', color: INK, outline: 5, outlineColor: '#FFF8E7' });
          for (var k = 0; k < LIVES; k++) drawCherry(ctx, x - (LIVES - 1) * 9 + k * 18, y - 74, 5.5, k < d.lives);
          if (d.pin > 0) drawIcon(ctx, 'pin', x - 54, y - 18, 0.9);
          if (d.chili > 0) drawIcon(ctx, 'chili', x + 52, y - 18, 1);
          ctx.restore();
          if (d.dizzy > 0.05 || d.stun > 0.5) {
            var hs = G.three.project(tmpV.set(d.b.x, d.b.y + 0.9, 0));
            for (k = 0; k < 3; k++) {
              var a = G.time * 6 + k * TAU / 3;
              drawStar(ctx, hs.x + Math.cos(a) * 30, hs.y - 8 + Math.sin(a) * 9, 8, G.time * 4);
            }
          }
        }
      }
      function drawCards(ctx) {
        var n = G.players.length; if (!n) return;
        var cw = Math.min(200, 1140 / n), x0 = 1016 - cw * n / 2, y = 900 - 80, sm = cw < 165, tx = sm ? 54 : 74;   // правее кнопок «Пауза» и «Пропустить»
        for (var i = 0; i < n; i++) {
          var p = G.players[i], d = p.data, x = x0 + i * cw;
          if (!d.J) continue;
          ctx.save();
          ctx.globalAlpha = p.out ? 0.45 : 1;
          G.draw.panel(ctx, x + 5, y, cw - 10, 68, { r: 14, fill: '#FFF8E7', lw: 3, shadow: true });
          ctx.fillStyle = p.color; G.draw.rr(ctx, x + 9, y + 4, 8, 60, 4); ctx.fill();
          G.draw.portrait(ctx, p.look, x + (sm ? 35 : 44), y + (sm ? 27 : 34), sm ? 34 : 50, G.time + i);
          var name = p.name.length > 9 && cw < 175 ? p.name.slice(0, 8) + '…' : p.name;
          G.draw.text(ctx, name, x + tx, y + 18, { size: sm ? 16 : 18, font: 'hand', align: 'left' });
          for (var k = 0; k < LIVES; k++) drawCherry(ctx, sm ? x + 25 + k * 11 : x + 79 + k * 14, y + (sm ? 57 : 49), sm ? 4 : 4.6, k < d.lives);
          if (p.out) G.draw.text(ctx, 'выбыл', x + cw - 16, y + 44, { size: 22, font: 'hand', align: 'right', color: CLOTH });
          else if (d.ko) G.draw.text(ctx, 'летит…', x + cw - 16, y + 44, { size: 20, font: 'hand', align: 'right', color: '#9B5DE5' });
          else {
            var ps = 1 + d.pctPop * 0.35;
            ctx.save(); ctx.translate(x + cw - 16, y + 44); ctx.scale(ps, ps);
            G.draw.text(ctx, Math.round(d.pct) + '%', 0, 0, { size: (d.pct >= 99.5 ? 19 : 22) - (sm ? 2 : 0), align: 'right', color: pctColor(d.pct), outline: 5 });
            ctx.restore();
            if (d.pin > 0) drawIcon(ctx, 'pin', x + cw - 30, y + 14, 0.6);
            if (d.chili > 0) drawIcon(ctx, 'chili', x + cw - 58, y + 14, 0.7);
          }
          ctx.restore();
        }
      }

      /* ---------------- итог по таймеру ---------------- */
      function finalOrder() {
        var alive = G.players.filter(function (p) { return !p.out && p.data.lives > 0; });
        var dead = G.players.filter(function (p) { return alive.indexOf(p) < 0; });
        alive.sort(function (a, b) { return (b.data.lives - a.data.lives) || (b.data.kos - a.data.kos) || (a.data.pct - b.data.pct); });
        dead.sort(function (a, b) { return (b.outAt === Infinity ? 1e9 : b.outAt) - (a.outAt === Infinity ? 1e9 : a.outAt); });
        var groups = [];
        alive.forEach(function (p) {
          var g = groups[groups.length - 1];
          if (g && g[0].data.lives === p.data.lives && g[0].data.kos === p.data.kos && Math.round(g[0].data.pct) === Math.round(p.data.pct)) g.push(p); else groups.push([p]);
        });
        dead.forEach(function (p) { groups.push([p]); });
        return groups;
      }

      return {
        start: function () {
          setupPlayers();
          camUpdate(0, camTargets(), true);
        },
        update: function (dt) {
          if (!started) {   // на заставке смотрели в камеру — дальше смотрят по ходу
            started = true;
            for (var i = 0; i < G.players.length; i++) if (G.players[i].data.J) G.players[i].data.J.lookAt(null);
          }
          cam.yaw += (0 - cam.yaw) * Math.min(1, dt * 6);
          tick(dt, true);
          camUpdate(dt, camTargets(), false);
        },
        idle: function (dt) {
          idleT += dt;
          var results = G.time > 0;
          var i;
          if (!results) {
            cam.yaw = 0.32 * Math.sin(idleT * PI / 4.2);
            for (i = 0; i < G.players.length; i++) if (G.players[i].data.J) G.players[i].data.J.lookAt(camera.position);
          } else {
            cam.yaw = 0.25 * Math.sin(idleT * 0.5);
            celebT -= dt;
            if (celebT <= 0) {
              celebT = 1.3;
              for (i = 0; i < G.players.length; i++) { var p = G.players[i]; if (!p.out && p.data.J && !p.data.ko && p.place === 1) p.data.J.celebrate(); }
            }
          }
          tick(dt, false);
          camUpdate(dt, camTargets(), false);
        },
        bot: function (p, dt) {
          var d = p.data;
          if (!d.b || d.ko || p.out) { p.inp.x = 0; p.inp.y = 0; p.inp.a = false; p.inp.b = false; d.lastA = d.lastB = false; return; }
          botInput(p, dt);
        },
        draw: function (ctx) {
          drawTags(ctx);
          if (!G.frozen) drawCards(ctx);
        },
        timeUp: function () {
          G.sfx('whistle', { vol: 0.5 });
          G.finish(finalOrder());
        },
        destroy: function () {
          glowG.dispose(); glowM.pin.dispose(); glowM.chili.dispose();
          // карта теней лампы — KIT3D.dispose её не освобождает
          scene.traverse(function (o) { if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } });
          K.dispose(scene);
          for (var i = 0; i < own.length; i++) K.dispose(own[i]);
          for (i = 0; i < G.players.length; i++) if (G.players[i].data) { G.players[i].data.J = null; G.players[i].data.b = null; }
        },
      };
    },
  });
})();
