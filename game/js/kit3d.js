/* ЖЕЛЕЙКИ — KIT3D: набор для 3D-мини-игр (three.js r149, глобальный THREE, без модулей).
   Подключать после three.min.js и stage3d.js, до games3d/list.js. Рендерер свой НЕ создаёт — общий STAGE3D.renderer.
   Мировые единицы: радиус желейки r = 1 (рост ~1.6–2.5 r). Ось Y — вверх. «Перед» объекта смотрит в +Z.

   СЦЕНА И СВЕТ
     const { scene, camera, lights } = KIT3D.scene({ bg, fog, fogNear, fogFar, size, fov });
        bg: undefined — тёплый градиент; null — без фона; '#hex' — цвет. fog:false — без тумана.
        size — полуразмер бокса теней (по умолч. 24). lights.follow(vec3) — двигать тени за игроками в большом мире.
     KIT3D.lights(scene, { size, sun, hemi, mapSize }) — то же освещение отдельно.
     KIT3D.color('#hex') → THREE.Color с правильной гаммой. KIT3D.mat('#hex', {rough, metal, emissive}) — общий материал.
     KIT3D.outline(mesh, w, '#hex') — обводка «как в 2D» (инверсная оболочка), w в единицах мира (≈0.03–0.06).

   ЖЕЛЕЙКА
     const J = KIT3D.jelly(look, { r: 1 });     scene.add(J.group);   // низ на y=0 группы
     J.update(dt, { body })                     // проще всего: тело из KIT3D.body — позиция, скорость, земля
     J.update(dt, { x, y, z, vx, vy, vz, grounded, facing, ground })   // или вручную; y — НИЗ желейки
        facing — поворот по Y в радианах (вперёд = (sin f, 0, cos f)); без него смотрит, куда бежит.
        ground — высота земли под желейкой (для мягкой тени), null — пропасть.
     J.squash(k 0..1) — шлёпнулся;  J.poke(dx, dz, k) — толчок по направлению (мир);  J.hit(k, dx?, dz?) — смешной удар:
        трясётся, крутится, шапка подпрыгивает, глаза-крестики;  J.celebrate() — прыжок с оборотом;  J.spawn() — вырастает из лужицы;
        J.lookAt(vec3|null) — смотреть на точку (например, camera.position);  J.setLook(look) — переодеть на лету.
        Прыжок, приземление, бег, разгон желейка замечает сама по скоростям — вызывать squash на приземлении не нужно.
     J.top(outVec3) — точка над шапкой (для имени через G.three.project). J.dispose().
     J.spawning / J.celebrating — идёт анимация. J.r, J.look, J.height (рост без шапки).

   ФИЗИКА (шары)
     const b = KIT3D.body({ x, y, z, r: 1, mass: 1, bounce: 0.15 });     // y — центр шара
     KIT3D.step(bodies, dt, { gravity: -32, groundAt(x, z) → y|null, solids: [{min:{x,y,z}, max:{x,y,z}}],
                              bounds: {minX,maxX,minZ,maxZ}, onLand(b, speed), onHit(a, b, impulse) });
        поля тела: x y z vx vy vz r mass grounded groundY landSpeed (скорость удара о землю в этом шаге, иначе 0) off(true — не трогать)
     KIT3D.move(b, p.inp, cam.yaw, { dt, speed: 7, accel: 60, airAccel: 30, jump: 12 }) → true, если прыгнул.
        Вызывать ДО step. Джойстик относительно экрана; прыжок по inp.aPressed (держит inp.a — выше), койот-время и буфер.
        Ставит b.facing. Без ввода на земле тормозит (это и есть трение). Оглушён/отлетает — просто не вызывайте move.
        Ввод как у пульта: inp.x > 0 — вправо на экране, inp.y > 0 — ВНИЗ на экране (к камере).
     b.ghost = true — не толкается с другими шарами.

   КАМЕРА ПАРТИИ
     const cam = KIT3D.partyCam(camera, { minDist: 12, maxDist: 60, pitch: 0.9, yaw: 0, lift: 0.6 });
     cam.update(dt, targets)   // targets — массив J / тел / Vector3; держит всех в кадре
     cam.snap(targets); cam.shake(k 0..1); cam.yaw — для KIT3D.move; cam.center — куда смотрит.

   ЧАСТИЦЫ
     const fx = KIT3D.fx(scene, { groundAt });   fx.update(dt) — каждый кадр
     fx.burst(kind, pos, { color, n, power, dir })   kind: 'drops' (брызги желе/варенья), 'dust', 'confetti', 'stars', 'ring', 'hearts'

   РЕКВИЗИТ (каждая фабрика → THREE.Object3D с обводкой; стоит на y=0, если не сказано иное)
     table(w, d, {h})  — ВЕРХ скатерти на y=0, ножки вниз до -h      plate(r)  cup()  jar(color)  spoon()  fork()
     cuttingBoard(w, d)  cookie()  berry(color)  cherry()  cake(r, h)  donut(color)  pan()  toaster()
     kitchenRoom({ w, d, h }) — большая кухня: пол-плитка, стены, окно, шкафчики, холодильник. room.userData.solids — коробки.
     KIT3D.gingham('#D7263D', n) — текстура клетки.

   Свои модели в том же стиле: KIT3D.build([KIT3D.part(geom, '#hex', [x,y,z], [rx,ry,rz], scale), ...], { outline: 0.04, shiny })
     — склеивает детали в один меш (цвета в вершинах) + обводка: 2 вызова отрисовки на предмет. KIT3D.rbox(w,h,d,radius) — скруглённая коробка.

   KIT3D.dispose(object3d) — освободить геометрии/материалы/текстуры (общие кэши не трогает). Желейки внутри тоже освобождаются.

   ПОДПИСИ НАД ГОЛОВАМИ (2D)
     KIT3D.declutter([{ x, y, w, h }, ...], { axis: 'y'|'x', gap }) — разводит рамки подписей, чтобы имена соседей не слипались:
        x — середина, y — низ подписи; ставит каждому dx/dy (axis 'y' — поднимает верхние, 'x' — раздвигает вбок).
   КАДР И HUD: таймер и счёт партии рисуются в полосе 16:9 по центру окна; на узком экране (4:3) кадрируйте по высоте этой полосы
     (tan(fov/2) · min(1, aspect / (16/9))) — так делает KIT3D.partyCam.

   Пример цикла игры:
     update(dt) { for (const p of G.players) { if (!p.out) KIT3D.move(p.data.b, p.inp, cam.yaw, { dt }); }
                  KIT3D.step(bodies, dt, { groundAt, solids }); for (const p of G.players) p.data.J.update(dt, { body: p.data.b });
                  fx.update(dt); cam.update(dt, G.alive().map(p => p.data.J)); lights.follow(cam.center); }
*/
(function () {
  'use strict';
  var THREE = window.THREE;
  if (!THREE) { window.KIT3D = { ok: false }; return; }

  var PLUM = '#2B1A3D', BUTTER = '#FFE9A8', MINT = '#2EC4B6', CLOTH = '#D7263D', WHITE = '#FFFFFF';
  var MOUTH_IN = '#6B1F3A', TONGUE = '#FF7D9C', GOLD = '#F2C14E', WOOD = '#C98B55', WOOD_D = '#8A5A33';
  var PI = Math.PI, TAU = PI * 2;
  var V3 = THREE.Vector3;

  /* ---------- перенесено из js/jelly.js: мелочи, палитра, глаза, рты, аксессуары лица ---------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function sgnPow(v, p) { return v < 0 ? -Math.pow(-v, p) : Math.pow(v, p); }
  function ell(c, x, y, rx, ry, rot) {
    c.beginPath();
    c.ellipse(x, y, rx > 0.01 ? rx : 0.01, ry > 0.01 ? ry : 0.01, rot || 0, 0, TAU);
  }
  function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r > 0.01 ? r : 0.01, 0, TAU); }
  function rrect(c, x, y, w, h, rad) {
    rad = Math.min(rad, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }
  // HALO — светлая подложка под линиями лица на тёмных вкусах (Кола), чтобы лицо читалось. Не свечение: плоская обводка.
  var HALO = null;
  function sf(c, fill, lw) { // залить и обвести текущий путь
    if (HALO) { c.lineWidth = lw * 2.6; c.strokeStyle = HALO; c.stroke(); }
    c.fillStyle = fill; c.fill();
    c.lineWidth = lw; c.strokeStyle = PLUM; c.stroke();
  }
  function line(c, lw) {
    if (HALO) { c.lineWidth = lw * 2.2; c.strokeStyle = HALO; c.stroke(); }
    c.lineWidth = lw; c.strokeStyle = PLUM; c.stroke();
  }
  function backOut(k) { var s = 1.9; k -= 1; return k * k * ((s + 1) * k + s) + 1; }

  function hashStr(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  /* ---------------- цвета ---------------- */
  function hexRgb(h) {
    h = String(h || '#FF4F79').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgbStr(c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; }
  var PLUM_RGB = [43, 26, 61], WHITE_RGB = [255, 255, 255];
  var palCache = {};
  function palette(hex) {
    if (palCache[hex]) return palCache[hex];
    var c = hexRgb(hex);
    var lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    var p = {
      base: hex,
      dark: rgbStr(mix(c, PLUM_RGB, 0.34)),
      deep: rgbStr(mix(c, PLUM_RGB, 0.58)),
      light: rgbStr(mix(c, WHITE_RGB, 0.5)),
      pale: rgbStr(mix(c, WHITE_RGB, 0.8)),
      lum: lum,
      dim: lum < 0.32
    };
    palCache[hex] = p;
    return p;
  }

  /* ---------------- глаза ----------------
     (c, x, y, e, st): e — «единица глаза» в px; st.lx/ly — куда смотрит (-1..1), st.side — -1 левый, 1 правый */
  var EYES = {
    dots: function (c, x, y, e, st) {
      x += st.lx * e * 0.15; y += st.ly * e * 0.12;
      if (st.rim) { ell(c, x, y, e * 0.62, e * 0.8); c.fillStyle = st.pal.pale; c.fill(); }
      ell(c, x, y, e * 0.45, e * 0.6); c.fillStyle = PLUM; c.fill();
      circ(c, x - e * 0.13, y - e * 0.22, e * 0.14); c.fillStyle = WHITE; c.fill();
    },
    big: function (c, x, y, e, st) {
      x += st.lx * e * 0.1; y += st.ly * e * 0.08;
      if (st.rim) { ell(c, x, y, e * 0.95, e * 1.12); c.fillStyle = st.pal.pale; c.fill(); }
      ell(c, x, y, e * 0.78, e * 0.95); c.fillStyle = PLUM; c.fill();
      c.fillStyle = WHITE;
      circ(c, x - e * 0.26 + st.lx * e * 0.18, y - e * 0.36 + st.ly * e * 0.14, e * 0.3); c.fill();
      circ(c, x + e * 0.27 + st.lx * e * 0.12, y + e * 0.34, e * 0.13); c.fill();
    },
    sleepy: function (c, x, y, e, st) {
      x += st.lx * e * 0.1;
      c.save();
      c.beginPath(); c.rect(x - e * 1.2, y, e * 2.4, e * 1.6); c.clip();
      if (st.rim) { ell(c, x, y, e * 0.8, e * 0.84); c.fillStyle = st.pal.pale; c.fill(); }
      ell(c, x, y, e * 0.64, e * 0.68); c.fillStyle = PLUM; c.fill();
      circ(c, x - e * 0.22, y + e * 0.22, e * 0.11); c.fillStyle = WHITE; c.fill();
      c.restore();
      c.beginPath(); c.moveTo(x + st.side * e * 0.82, y + e * 0.1); c.lineTo(x - st.side * e * 0.78, y - e * 0.06);
      line(c, e * 0.24);
    },
    angry: function (c, x, y, e, st) {
      x += st.lx * e * 0.12;
      if (st.rim) { ell(c, x, y + e * 0.12, e * 0.65, e * 0.76); c.fillStyle = st.pal.pale; c.fill(); }
      ell(c, x, y + e * 0.12, e * 0.48, e * 0.58); c.fillStyle = PLUM; c.fill();
      circ(c, x - e * 0.14, y - e * 0.08, e * 0.13); c.fillStyle = WHITE; c.fill();
      c.beginPath(); c.moveTo(x + st.side * e * 0.9, y - e * 1.02); c.lineTo(x - st.side * e * 0.6, y - e * 0.52);
      line(c, e * 0.3);
    },
    wow: function (c, x, y, e, st) {
      ell(c, x, y, e * 0.85, e * 1.0); sf(c, WHITE, e * 0.18);
      var px = x + st.lx * e * 0.32, py = y + st.ly * e * 0.3;
      circ(c, px, py, e * 0.34); c.fillStyle = PLUM; c.fill();
      circ(c, px - e * 0.1, py - e * 0.12, e * 0.1); c.fillStyle = WHITE; c.fill();
    },
    stars: function (c, x, y, e, st) {
      var rot = Math.sin(st.t * 3 + st.side) * 0.18;
      c.beginPath();
      for (var k = 0; k < 10; k++) {
        var a = -PI / 2 + k * PI / 5 + rot, rr = (k % 2) ? e * 0.46 : e * 1.02;
        if (k) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      c.closePath(); sf(c, '#FFD23F', e * 0.17);
      circ(c, x - e * 0.18, y - e * 0.18, e * 0.12); c.fillStyle = WHITE; c.fill();
    },
    happy: function (c, x, y, e) {
      c.beginPath(); c.moveTo(x - e * 0.68, y + e * 0.28); c.quadraticCurveTo(x, y - e * 0.8, x + e * 0.68, y + e * 0.28);
      line(c, e * 0.28);
    },
    cyclops: function (c, x, y, e, st) {
      ell(c, x, y, e * 1.3, e * 1.38); sf(c, WHITE, e * 0.2);
      var px = x + st.lx * e * 0.42, py = y + st.ly * e * 0.38;
      circ(c, px, py, e * 0.68); c.fillStyle = st.pal.deep; c.fill();
      circ(c, px, py, e * 0.38); c.fillStyle = PLUM; c.fill();
      circ(c, px - e * 0.22, py - e * 0.24, e * 0.16); c.fillStyle = WHITE; c.fill();
    },
    lashes: function (c, x, y, e, st) {
      x += st.lx * e * 0.12;
      if (st.rim) { ell(c, x, y, e * 0.72, e * 0.88); c.fillStyle = st.pal.pale; c.fill(); }
      ell(c, x, y, e * 0.55, e * 0.7); c.fillStyle = PLUM; c.fill();
      circ(c, x - e * 0.16, y - e * 0.25, e * 0.15); c.fillStyle = WHITE; c.fill();
      c.beginPath();
      for (var k = 0; k < 3; k++) {
        var a = -PI / 2 + st.side * (0.5 + k * 0.4);
        c.moveTo(x + Math.cos(a) * e * 0.55, y + Math.sin(a) * e * 0.7);
        c.lineTo(x + Math.cos(a) * e * 1.08, y + Math.sin(a) * e * 1.15);
      }
      line(c, e * 0.16);
    },
    hearts: function (c, x, y, e, st) {
      var s = e * (1 + Math.sin(st.t * 7) * 0.07);
      c.beginPath(); c.moveTo(x, y + s * 0.85);
      c.bezierCurveTo(x - s * 1.25, y - s * 0.05, x - s * 0.55, y - s * 1.05, x, y - s * 0.4);
      c.bezierCurveTo(x + s * 0.55, y - s * 1.05, x + s * 1.25, y - s * 0.05, x, y + s * 0.85);
      c.closePath(); sf(c, CLOTH, e * 0.17);
      circ(c, x - s * 0.42, y - s * 0.32, s * 0.13); c.fillStyle = WHITE; c.fill();
    },
    spiral: function (c, x, y, e, st) {
      circ(c, x, y, e * 0.9); sf(c, WHITE, e * 0.16);
      var rot = st.t * 5 * st.side;
      c.beginPath();
      for (var k = 0; k <= 28; k++) {
        var a = k * 0.42 + rot, rr = e * 0.06 + k * e * 0.027;
        if (k) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      line(c, e * 0.15);
    }
  };
  function eyeClosed(c, x, y, e) {
    c.beginPath(); c.moveTo(x - e * 0.62, y - e * 0.02); c.quadraticCurveTo(x, y + e * 0.5, x + e * 0.62, y - e * 0.02);
    line(c, e * 0.24);
  }
  function eyeOuch(c, x, y, e, side) {
    c.beginPath();
    c.moveTo(x + side * e * 0.42, y - e * 0.5); c.lineTo(x - side * e * 0.42, y); c.lineTo(x + side * e * 0.42, y + e * 0.5);
    line(c, e * 0.27);
  }

  function eyeX(c, x, y, e) {
    var s = e * 0.48;
    c.beginPath();
    c.moveTo(x - s, y - s); c.lineTo(x + s, y + s);
    c.moveTo(x + s, y - s); c.lineTo(x - s, y + s);
    line(c, e * 0.27);
  }

  /* ---------------- рты ---------------- */
  var OPENABLE = { smile: 1, grin: 1, beam: 1, o: 1 };
  function dMouth(c, x, y, w, d, e, teeth, tongue) {
    var p = new Path2D();
    p.moveTo(x - w, y);
    p.quadraticCurveTo(x, y + d * 0.18, x + w, y);
    p.bezierCurveTo(x + w * 0.92, y + d * 1.15, x - w * 0.92, y + d * 1.15, x - w, y);
    p.closePath();
    if (HALO) { c.lineWidth = e * 0.5; c.strokeStyle = HALO; c.stroke(p); }
    c.fillStyle = MOUTH_IN; c.fill(p);
    c.save(); c.clip(p);
    if (tongue) { ell(c, x + w * 0.12, y + d * 0.95, w * 0.55, d * 0.42); c.fillStyle = TONGUE; c.fill(); }
    if (teeth) {
      c.fillStyle = WHITE; c.fillRect(x - w, y - d, w * 2, d * 1.33);
      c.beginPath(); c.moveTo(x - w * 0.3, y); c.lineTo(x - w * 0.3, y + d * 0.33); c.moveTo(x + w * 0.3, y); c.lineTo(x + w * 0.3, y + d * 0.33);
      line(c, e * 0.1);
    }
    c.restore();
    c.lineWidth = e * 0.22; c.strokeStyle = PLUM; c.stroke(p);
  }
  function smileLine(c, x, y, e, depth) {
    c.beginPath(); c.moveTo(x - e * 0.72, y - e * 0.12); c.quadraticCurveTo(x, y + e * depth, x + e * 0.72, y - e * 0.12);
    line(c, e * 0.24);
  }
  var MOUTHS = {
    smile: function (c, x, y, e, st) {
      if (st.open > 0.15) dMouth(c, x, y - e * 0.1, e * 0.7, e * (0.5 + st.open * 0.7), e, false, true);
      else smileLine(c, x, y, e, 0.62);
    },
    grin: function (c, x, y, e, st) { dMouth(c, x, y - e * 0.15, e * 0.92, e * (0.95 + st.open * 0.4), e, true, false); },
    beam: function (c, x, y, e, st) { dMouth(c, x, y - e * 0.2, e * 1.05, e * (1.25 + st.open * 0.35), e, false, true); },
    o: function (c, x, y, e, st) {
      ell(c, x, y + e * 0.15, e * 0.36 * (1 + st.open * 0.3), e * 0.46 * (1 + st.open * 0.6)); sf(c, MOUTH_IN, e * 0.2);
    },
    cat: function (c, x, y, e) {
      c.beginPath(); c.moveTo(x - e * 0.72, y - e * 0.1);
      c.quadraticCurveTo(x - e * 0.36, y + e * 0.5, x, y);
      c.quadraticCurveTo(x + e * 0.36, y + e * 0.5, x + e * 0.72, y - e * 0.1);
      line(c, e * 0.22);
    },
    tongue: function (c, x, y, e) {
      c.save();
      c.beginPath(); c.moveTo(x - e * 0.8, y - e * 0.12); c.quadraticCurveTo(x, y + e * 0.5, x + e * 0.8, y - e * 0.12);
      c.lineTo(x + e, y + e * 2); c.lineTo(x - e, y + e * 2); c.closePath(); c.clip();
      ell(c, x + e * 0.2, y + e * 0.45, e * 0.3, e * 0.42); sf(c, TONGUE, e * 0.16);
      c.beginPath(); c.moveTo(x + e * 0.2, y + e * 0.25); c.lineTo(x + e * 0.2, y + e * 0.58); line(c, e * 0.09);
      c.restore();
      smileLine(c, x, y, e, 0.5);
    },
    flat: function (c, x, y, e) {
      c.beginPath(); c.moveTo(x - e * 0.55, y + e * 0.14); c.lineTo(x + e * 0.55, y + e * 0.02); line(c, e * 0.24);
    },
    fang: function (c, x, y, e) {
      smileLine(c, x, y, e, 0.62);
      c.beginPath(); c.moveTo(x + e * 0.12, y + e * 0.23); c.lineTo(x + e * 0.46, y + e * 0.13); c.lineTo(x + e * 0.31, y + e * 0.56); c.closePath();
      sf(c, WHITE, e * 0.12);
    },
    wavy: function (c, x, y, e) {
      c.beginPath(); c.moveTo(x - e * 0.75, y + e * 0.1);
      for (var k = 0; k < 6; k++) {
        c.quadraticCurveTo(x - e * 0.75 + (k + 0.5) * e * 0.25, y + e * 0.1 + ((k % 2) ? e * 0.24 : -e * 0.24), x - e * 0.75 + (k + 1) * e * 0.25, y + e * 0.1);
      }
      line(c, e * 0.2);
    },
    kiss: function (c, x, y, e) {
      c.beginPath(); c.moveTo(x - e * 0.08, y - e * 0.36);
      c.quadraticCurveTo(x + e * 0.5, y - e * 0.3, x + e * 0.02, y + e * 0.04);
      c.quadraticCurveTo(x + e * 0.5, y + e * 0.34, x - e * 0.08, y + e * 0.44);
      line(c, e * 0.21);
    },
    frown: function (c, x, y, e) {
      c.beginPath(); c.moveTo(x - e * 0.6, y + e * 0.34); c.quadraticCurveTo(x, y - e * 0.3, x + e * 0.6, y + e * 0.34);
      line(c, e * 0.24);
    },
    ouch: function (c, x, y, e, st) {
      c.beginPath(); c.moveTo(x - e * 0.4, y + e * 0.15);
      for (var k = 0; k < 4; k++) c.quadraticCurveTo(x - e * 0.4 + (k + 0.5) * e * 0.2, y + e * ((k % 2) ? 0.32 : -0.02), x - e * 0.4 + (k + 1) * e * 0.2, y + e * 0.15);
      line(c, e * 0.2);
    }
  };

  /* ---------------- аксессуары ----------------
     FACE_* рисуются в координатах лица: (0,0) — центр лица, глаза в (±g.EX, g.EY), рот в (0, g.MY). */
  var FACE_PRE = {
    blush: function (c, e, g) {
      for (var i = 0; i < 2; i++) {
        var sd = i ? 1 : -1, x = sd * (g.EX + e * 0.35), y = g.EY + e * 1.35;
        c.globalAlpha = g.A * 0.55; ell(c, x, y, e * 0.8, e * 0.42); c.fillStyle = '#FF5C84'; c.fill();
        c.globalAlpha = g.A * 0.5; c.beginPath();
        c.moveTo(x - e * 0.2, y - e * 0.18); c.lineTo(x - e * 0.4, y + e * 0.18);
        c.moveTo(x + e * 0.2, y - e * 0.18); c.lineTo(x, y + e * 0.18);
        line(c, e * 0.12);
      }
      c.globalAlpha = g.A;
    },
    freckles: function (c, e, g) {
      c.fillStyle = g.pal.deep;
      var P = [[-0.5, 0], [0, 0.35], [0.45, -0.05], [-0.1, -0.3]];
      for (var i = 0; i < 2; i++) {
        var sd = i ? 1 : -1;
        for (var k = 0; k < P.length; k++) { circ(c, sd * (g.EX + e * 0.15) + P[k][0] * e, g.EY + e * 1.35 + P[k][1] * e, e * 0.12); c.fill(); }
      }
    }
  };
  var FACE_ACC = {
    glasses: function (c, e, g) {
      var R = e * 1.3, lw = g.lw;
      if (g.cyc) {
        circ(c, 0, g.EY, e * 1.85);
        c.globalAlpha = g.A * 0.3; c.fillStyle = WHITE; c.fill(); c.globalAlpha = g.A; line(c, lw);
        c.beginPath(); c.moveTo(-e * 1.85, g.EY); c.lineTo(-e * 3.1, g.EY - e * 0.3); c.moveTo(e * 1.85, g.EY); c.lineTo(e * 3.1, g.EY - e * 0.3); line(c, lw);
        return;
      }
      for (var i = 0; i < 2; i++) {
        var sd = i ? 1 : -1;
        circ(c, sd * g.EX, g.EY, R);
        c.globalAlpha = g.A * 0.3; c.fillStyle = WHITE; c.fill(); c.globalAlpha = g.A;
        line(c, lw);
      }
      c.beginPath();
      c.moveTo(-g.EX + R, g.EY - e * 0.1); c.quadraticCurveTo(0, g.EY - e * 0.6, g.EX - R, g.EY - e * 0.1);
      c.moveTo(-g.EX - R, g.EY - e * 0.1); c.lineTo(-g.EX - R - e * 0.7, g.EY - e * 0.4);
      c.moveTo(g.EX + R, g.EY - e * 0.1); c.lineTo(g.EX + R + e * 0.7, g.EY - e * 0.4);
      line(c, lw);
    },
    shades: function (c, e, g) {
      var lens = function (x, hw) {
        c.beginPath(); c.moveTo(x - hw, g.EY - e * 0.7); c.lineTo(x + hw, g.EY - e * 0.7);
        c.quadraticCurveTo(x + hw * 0.95, g.EY + e * 1.0, x, g.EY + e * 0.95);
        c.quadraticCurveTo(x - hw * 0.95, g.EY + e * 1.0, x - hw, g.EY - e * 0.7); c.closePath();
        c.fillStyle = PLUM; c.fill();
        c.beginPath(); c.moveTo(x - hw * 0.45, g.EY + e * 0.1); c.lineTo(x - hw * 0.1, g.EY - e * 0.35);
        c.strokeStyle = WHITE; c.lineWidth = e * 0.18; c.stroke();
      };
      if (g.cyc) { lens(0, e * 2.6); return; }
      lens(-g.EX, e * 1.3); lens(g.EX, e * 1.3);
      c.beginPath(); c.moveTo(-g.EX, g.EY - e * 0.6); c.lineTo(g.EX, g.EY - e * 0.6); line(c, g.lw * 1.2);
    },
    mustache: function (c, e, g) {
      var y = g.MY - e * 0.5;
      c.beginPath();
      for (var i = 0; i < 2; i++) {
        var sd = i ? 1 : -1;
        c.moveTo(0, y - e * 0.15);
        c.bezierCurveTo(sd * e * 0.7, y - e * 0.65, sd * e * 1.5, y - e * 0.2, sd * e * 1.78, y - e * 0.7);
        c.bezierCurveTo(sd * e * 1.9, y + e * 0.2, sd * e * 0.9, y + e * 0.5, 0, y + e * 0.12);
        c.closePath();
      }
      c.fillStyle = PLUM; c.fill();
    },
    bowtie: function (c, e, g) {
      var y = g.MY + e * 1.75, s = e * 1.05;
      c.beginPath();
      c.moveTo(0, y); c.lineTo(-s * 1.5, y - s * 0.8); c.quadraticCurveTo(-s * 1.75, y, -s * 1.5, y + s * 0.8); c.closePath();
      c.moveTo(0, y); c.lineTo(s * 1.5, y - s * 0.8); c.quadraticCurveTo(s * 1.75, y, s * 1.5, y + s * 0.8); c.closePath();
      sf(c, CLOTH, g.lw);
      c.fillStyle = WHITE;
      circ(c, -s * 1.0, y - s * 0.2, s * 0.13); c.fill(); circ(c, -s * 0.7, y + s * 0.3, s * 0.1); c.fill();
      circ(c, s * 1.0, y + s * 0.2, s * 0.13); c.fill(); circ(c, s * 0.75, y - s * 0.28, s * 0.1); c.fill();
      rrect(c, -s * 0.32, y - s * 0.38, s * 0.64, s * 0.76, s * 0.2); sf(c, '#A3162B', g.lw);
    },
    monocle: function (c, e, g) {
      var x = g.cyc ? 0 : g.EX, R = g.cyc ? e * 1.75 : e * 1.35;
      circ(c, x, g.EY, R);
      c.globalAlpha = g.A * 0.25; c.fillStyle = WHITE; c.fill(); c.globalAlpha = g.A;
      line(c, g.lw * 1.5); c.strokeStyle = GOLD; c.lineWidth = g.lw * 0.7; c.stroke();
      var x0 = x + R * 0.5, y0 = g.EY + R * 0.87, cx = x + R * 1.4, cy = g.EY + R * 1.6, x2 = x + R * 1.2, y2 = g.EY + e * 4.5;
      c.fillStyle = GOLD;
      for (var k = 1; k <= 9; k++) {
        var t = k / 9, mt = 1 - t;
        circ(c, mt * mt * x0 + 2 * mt * t * cx + t * t * x2, mt * mt * y0 + 2 * mt * t * cy + t * t * y2, e * 0.12);
        c.fill(); c.lineWidth = g.lw * 0.4; c.strokeStyle = PLUM; c.stroke();
      }
    },
    bandaid: function (c, e, g) {
      c.save(); c.translate(-(g.EX + e * 0.25), g.EY + e * 1.5); c.rotate(-0.55);
      rrect(c, -e, -e * 0.36, e * 2, e * 0.72, e * 0.36); sf(c, '#F2C09A', g.lw * 0.8);
      rrect(c, -e * 0.34, -e * 0.3, e * 0.68, e * 0.6, e * 0.12); c.fillStyle = '#E0A37A'; c.fill();
      c.fillStyle = PLUM; c.globalAlpha = g.A * 0.4;
      circ(c, -e * 0.62, -e * 0.1, e * 0.06); c.fill(); circ(c, -e * 0.62, e * 0.12, e * 0.06); c.fill();
      circ(c, e * 0.62, -e * 0.1, e * 0.06); c.fill(); circ(c, e * 0.62, e * 0.12, e * 0.06); c.fill();
      c.globalAlpha = g.A;
      c.restore();
    }
  };

  if (window.JELLY && JELLY.faceShop) for (var fsk in JELLY.faceShop) FACE_ACC[fsk] = JELLY.faceShop[fsk];   // новые вещи на лице рисуются одинаково в 2D и 3D

  function validate(look) {
    var W = window.WARDROBE;
    if (W && W.validateLook) return W.validateLook(look);
    var F = { flavor: 'strawberry', shape: 'dome', eyes: 'big', mouth: 'smile', hat: 'cherry', acc: 'none', filling: 'none' }, o = {};
    for (var k in F) o[k] = (look && typeof look[k] === 'string') ? look[k] : F[k];
    return o;
  }
  function flavorColor(id) {
    var W = window.WARDROBE;
    if (W && W.flavors) for (var i = 0; i < W.flavors.length; i++) if (W.flavors[i].id === id) return W.flavors[i].color;
    return '#FF4F79';
  }

  function drawBib(c, e, lw) {
    var Y0 = e * 2.55;
    c.beginPath(); c.moveTo(-e * 1.6, Y0); c.lineTo(-e * 3.6, Y0 - e * 0.5);
    c.moveTo(e * 1.6, Y0); c.lineTo(e * 3.6, Y0 - e * 0.5);
    c.strokeStyle = WHITE; c.lineWidth = lw * 1.4; c.stroke(); line(c, lw * 0.4);
    var p = new Path2D();
    p.moveTo(-e * 1.7, Y0); p.quadraticCurveTo(0, Y0 + e * 0.9, e * 1.7, Y0);
    p.bezierCurveTo(e * 2.3, Y0 + e * 2.9, -e * 2.3, Y0 + e * 2.9, -e * 1.7, Y0); p.closePath();
    c.lineWidth = lw * 2.6; c.strokeStyle = PLUM; c.stroke(p);
    c.lineWidth = lw * 1.4; c.strokeStyle = CLOTH; c.stroke(p);
    c.fillStyle = WHITE; c.fill(p);
    var cy = Y0 + e * 1.45;
    c.beginPath(); c.moveTo(0, cy - e * 0.2); c.quadraticCurveTo(e * 0.1, cy - e * 0.6, e * 0.35, cy - e * 0.7); line(c, lw * 0.6);
    circ(c, 0, cy, e * 0.28); sf(c, CLOTH, lw * 0.6);
  }

  /* ======================= ЦВЕТ И ОБЩИЕ РЕСУРСЫ ======================= */
  var LEGACY = !(THREE.ColorManagement && THREE.ColorManagement.legacyMode === false);
  function C(hex) { var c = new THREE.Color(hex); if (LEGACY) c.convertSRGBToLinear(); return c; }
  var KEEP = new Set();
  function keep(x) { KEEP.add(x); return x; }
  function cnv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function ctex(c) { var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function angDiff(a, b) { var d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; }
  function smooth01(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

  var colCache = {};
  function lin(hex) { // hex → [r,g,b] в линейном пространстве
    var v = colCache[hex];
    if (!v) { var c = C(hex); v = colCache[hex] = [c.r, c.g, c.b]; }
    return v;
  }
  function linRgb(rgb) { // [0..255] sRGB → линейный
    var c = new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255); if (LEGACY) c.convertSRGBToLinear();
    return [c.r, c.g, c.b];
  }

  /* ---------- лёгкий материал ----------
     Принимает те же параметры, что MeshStandard/PhysicalMaterial, но без PBR и карты окружения: на встроенной
     видеокарте PBR съедал половину кадра. Матовое → Lambert, глянцевое → Phong с маленьким бликом.
     Свет комнаты, который раньше давала envTex, прибавлен к полусферной лампе в lights(). */
  function lit(p) {
    var q = {}, k, rough = p && p.roughness != null ? p.roughness : 1, coat = p && p.clearcoat;
    for (k in p) if (k !== 'roughness' && k !== 'metalness' && k !== 'envMapIntensity' && k !== 'clearcoat' && k !== 'clearcoatRoughness') q[k] = p[k];
    if (rough >= 0.5 && !coat) return new THREE.MeshLambertMaterial(q);
    q.shininess = coat ? 140 : 30 + (0.5 - Math.max(0, rough)) * 200;
    q.specular = new THREE.Color().setScalar(coat ? 0.1 : 0.05);
    return new THREE.MeshPhongMaterial(q);
  }

  var VCMAT = null, VCSHINY = null, matCache = {};
  function vcMat() { return VCMAT || (VCMAT = keep(lit({ vertexColors: true, roughness: 0.55, metalness: 0 }))); }
  function vcShiny() { return VCSHINY || (VCSHINY = keep(lit({ vertexColors: true, roughness: 0.22, metalness: 0.05 }))); }
  function mat(hex, o) {
    o = o || {};
    var key = hex + '|' + (o.rough == null ? '' : o.rough) + '|' + (o.metal || 0) + '|' + (o.emissive || '') + '|' + (o.ei || '');
    if (matCache[key]) return matCache[key];
    var m = lit({ color: C(hex), roughness: o.rough == null ? 0.55 : o.rough, metalness: o.metal || 0 });
    if (o.emissive) { m.emissive = C(o.emissive); m.emissiveIntensity = o.ei || 1; }
    return (matCache[key] = keep(m));
  }

  /* ---------- обводка: инверсная оболочка, вершины раздуты по сглаженной нормали ---------- */
  var WOB_GLSL = [
    'uniform float uWob; uniform float uWobT; uniform float uWobH;',
    'vec3 jwob(vec3 p, vec3 n) {',
    '  float k = clamp(p.y / uWobH, 0.0, 1.0);',
    '  float a = atan(p.z, p.x);',
    '  float s = sin(uWobT * 19.0 - p.y * 6.0 / uWobH + a * 2.0) * 0.65 + sin(uWobT * 12.0 + a * 3.0 + 1.7) * 0.35;',
    '  return p + n * (uWob * k * s);',
    '}'].join('\n');
  var OL_VS = ['#include <common>', '#include <fog_pars_vertex>', 'attribute vec3 onormal;', 'uniform float uW;',
    '#ifdef WOB', WOB_GLSL, '#endif',
    'void main() {', '  vec3 transformed = position;',
    '#ifdef WOB', '  transformed = jwob(transformed, normal);', '#endif',
    '  transformed += normalize(onormal) * uW;',
    '  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);',
    '  gl_Position = projectionMatrix * mvPosition;',
    '  #include <fog_vertex>', '}'].join('\n');
  var OL_FS = ['#include <common>', '#include <fog_pars_fragment>', 'uniform vec3 uC;',
    'void main() {', '  gl_FragColor = vec4(uC, 1.0);',
    '  #include <tonemapping_fragment>', '  #include <encodings_fragment>', '  #include <fog_fragment>', '}'].join('\n');
  function makeOutlineMat(w, hex, wobU) {
    var u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uW: { value: w }, uC: { value: C(hex || PLUM) } }]);
    var defs = {};
    if (wobU) { u.uWob = wobU.uWob; u.uWobT = wobU.uWobT; u.uWobH = wobU.uWobH; defs.WOB = ''; }
    return new THREE.ShaderMaterial({ uniforms: u, vertexShader: OL_VS, fragmentShader: OL_FS, side: THREE.BackSide, fog: true, defines: defs });
  }
  var olCache = {};
  function olMat(w, hex) {
    var k = w.toFixed(4) + (hex || PLUM);
    return olCache[k] || (olCache[k] = keep(makeOutlineMat(w, hex)));
  }
  function smoothNormals(g) {
    if (g.attributes.onormal) return g;
    if (!g.attributes.normal) g.computeVertexNormals();
    var p = g.attributes.position, n = g.attributes.normal, cnt = p.count, map = {}, keys = new Array(cnt), i, k, a;
    for (i = 0; i < cnt; i++) {
      k = Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500);
      keys[i] = k; a = map[k] || (map[k] = [0, 0, 0]);
      a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i);
    }
    var out = new Float32Array(cnt * 3);
    for (i = 0; i < cnt; i++) {
      a = map[keys[i]]; var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
      out[i * 3] = a[0] / l; out[i * 3 + 1] = a[1] / l; out[i * 3 + 2] = a[2] / l;
    }
    g.setAttribute('onormal', new THREE.BufferAttribute(out, 3));
    return g;
  }
  function addOutline(mesh, w, hex) {
    smoothNormals(mesh.geometry);
    var o = new THREE.Mesh(mesh.geometry, olMat(w == null ? 0.04 : w, hex));
    o.name = 'outline'; o.castShadow = false; o.receiveShadow = false;
    mesh.add(o);
    return mesh;
  }

  /* ---------- сборка «из деталей» в один меш с цветами вершин (1 вызов отрисовки + обводка) ---------- */
  var _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new V3(), _p = new V3();
  function P(g, col, pos, rot, scl) {
    var m = new THREE.Matrix4();
    _e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0);
    _q.setFromEuler(_e);
    _p.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0);
    if (typeof scl === 'number') _s.set(scl, scl, scl); else _s.set(scl ? scl[0] : 1, scl ? scl[1] : 1, scl ? scl[2] : 1);
    m.compose(_p, _q, _s);
    return { g: g, c: col, m: m };
  }
  function mergeParts(parts) {
    var gs = [], nv = 0, ni = 0, i, j;
    for (i = 0; i < parts.length; i++) {
      var g = parts[i].g.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(parts[i].m);
      if (!g.index) { var idx = []; for (j = 0; j < g.attributes.position.count; j++) idx.push(j); g.setIndex(idx); }
      gs.push(g); nv += g.attributes.position.count; ni += g.index.count;
    }
    var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), ind = new Uint32Array(ni);
    var vo = 0, io = 0;
    for (i = 0; i < gs.length; i++) {
      var G = gs[i], pa = G.attributes.position, na = G.attributes.normal, ia = G.index, cfn = parts[i].c, cc = typeof cfn === 'function' ? null : lin(cfn);
      for (j = 0; j < pa.count; j++) {
        var x = pa.getX(j), y = pa.getY(j), z = pa.getZ(j), o3 = (vo + j) * 3;
        pos[o3] = x; pos[o3 + 1] = y; pos[o3 + 2] = z;
        nor[o3] = na.getX(j); nor[o3 + 1] = na.getY(j); nor[o3 + 2] = na.getZ(j);
        var cv = cc || lin(cfn(j, x, y, z, pa.count));
        col[o3] = cv[0]; col[o3 + 1] = cv[1]; col[o3 + 2] = cv[2];
      }
      for (j = 0; j < ia.count; j++) ind[io + j] = ia.getX(j) + vo;
      vo += pa.count; io += ia.count;
      G.dispose();
    }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(ind, 1));
    out.computeBoundingSphere();
    return out;
  }
  function build(parts, o) {
    o = o || {};
    var m = new THREE.Mesh(mergeParts(parts), o.mat || (o.shiny ? vcShiny() : vcMat()));
    m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false;
    if (o.outline !== false) addOutline(m, o.outline == null ? 0.035 : o.outline, o.olColor);
    return m;
  }

  /* ---------- примитивы ---------- */
  function sphere(r, w, h) { return new THREE.SphereGeometry(r, w || 16, h || 12); }
  function cyl(rt, rb, h, seg, open) { return new THREE.CylinderGeometry(rt, rb, h, seg || 20, 1, !!open); }
  function torus(R, t, rs, ts) { return new THREE.TorusGeometry(R, t, rs || 10, ts || 28); }
  function cone(r, h, seg) { return new THREE.ConeGeometry(r, h, seg || 16); }
  // коробка со скруглёнными рёбрами и гладкими нормалями (обводка без щелей)
  function rbox(w, h, d, rad, seg) {
    seg = seg || 4;
    var g = new THREE.BoxGeometry(w, h, d, seg, seg, seg), p = g.attributes.position, n = g.attributes.normal;
    rad = Math.min(rad, w / 2, h / 2, d / 2);
    var hw = w / 2 - rad, hh = h / 2 - rad, hd = d / 2 - rad;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      // прижать к сетке так, чтобы край приходился на начало скругления
      var cx = clamp(x, -hw, hw), cy = clamp(y, -hh, hh), cz = clamp(z, -hd, hd);
      var dx = x - cx, dy = y - cy, dz = z - cz, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (l > 1e-6) {
        p.setXYZ(i, cx + dx / l * rad, cy + dy / l * rad, cz + dz / l * rad);
        n.setXYZ(i, dx / l, dy / l, dz / l);
      }
    }
    return g;
  }
  function starShape(ro, ri, n) {
    var s = new THREE.Shape();
    for (var k = 0; k < n * 2; k++) {
      var a = PI / 2 + k * PI / n, rr = (k % 2) ? ri : ro;
      if (k) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    s.closePath();
    return s;
  }
  function starGeom(ro, ri, depth) {
    var g = new THREE.ExtrudeGeometry(starShape(ro, ri, 5), { depth: depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: ro * 0.12, bevelSegments: 2 });
    g.translate(0, 0, -depth / 2);
    return g;
  }
  function heartGeom(s, depth) {
    var h = new THREE.Shape();
    h.moveTo(0, -0.85 * s);
    h.bezierCurveTo(-1.25 * s, 0.05 * s, -0.55 * s, 1.05 * s, 0, 0.4 * s);
    h.bezierCurveTo(0.55 * s, 1.05 * s, 1.25 * s, 0.05 * s, 0, -0.85 * s);
    var g = new THREE.ExtrudeGeometry(h, { depth: depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: s * 0.1, bevelSegments: 2 });
    g.translate(0, 0, -depth / 2);
    return g;
  }
  function tube(pts, rad, seg, rs, closed) {
    var v = pts.map(function (p) { return new V3(p[0], p[1], p[2]); });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v, !!closed), seg || 16, rad, rs || 8, !!closed);
  }

  /* ---------- текстуры ---------- */
  var TEX = {};
  function gingham(hex, n) {
    hex = hex || CLOTH; n = n || 8;
    var key = 'g' + hex + n;
    if (TEX[key]) return TEX[key];
    var S = 256, c = cnv(S, S), x = c.getContext('2d'), cell = S / n;
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, S, S);
    x.globalAlpha = 0.5; x.fillStyle = hex;
    for (var i = 0; i < n; i += 2) { x.fillRect(i * cell, 0, cell, S); x.fillRect(0, i * cell, S, cell); }
    x.globalAlpha = 0.18; x.strokeStyle = '#FFFFFF'; x.lineWidth = 1;
    for (i = 0; i < S; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S * 0.2, S); x.stroke(); }
    var t = ctex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return (TEX[key] = keep(t));
  }
  function tilesTex() {
    if (TEX.tiles) return TEX.tiles;
    var S = 256, c = cnv(S, S), x = c.getContext('2d');
    x.fillStyle = '#F3E3C8'; x.fillRect(0, 0, S, S);
    x.fillStyle = '#E2A77A'; x.fillRect(0, 0, S / 2, S / 2); x.fillRect(S / 2, S / 2, S / 2, S / 2);
    x.strokeStyle = 'rgba(43,26,61,0.35)'; x.lineWidth = 4;
    x.strokeRect(2, 2, S / 2 - 4, S / 2 - 4); x.strokeRect(S / 2 + 2, 2, S / 2 - 4, S / 2 - 4);
    x.strokeRect(2, S / 2 + 2, S / 2 - 4, S / 2 - 4); x.strokeRect(S / 2 + 2, S / 2 + 2, S / 2 - 4, S / 2 - 4);
    x.fillStyle = 'rgba(255,255,255,0.25)';
    x.fillRect(10, 10, 40, 6); x.fillRect(S / 2 + 10, S / 2 + 10, 40, 6);
    var t = ctex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return (TEX.tiles = keep(t));
  }
  function wallTex() {
    if (TEX.wall) return TEX.wall;
    var S = 256, c = cnv(S, S), x = c.getContext('2d');
    x.fillStyle = '#FFF1D6'; x.fillRect(0, 0, S, S);
    x.fillStyle = '#FFE0A8';
    for (var i = 0; i < 4; i++) x.fillRect(i * 64 + 22, 0, 20, S);
    x.fillStyle = '#FF9DB0';
    for (i = 0; i < 4; i++) for (var j = 0; j < 4; j++) {
      var cx = i * 64 + 32 + ((j % 2) ? 32 : 0), cy = j * 64 + 32;
      x.beginPath(); x.arc(cx, cy, 5, 0, TAU); x.fill();
    }
    var t = ctex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return (TEX.wall = keep(t));
  }
  function blobTex() {
    if (TEX.blob) return TEX.blob;
    var S = 128, c = cnv(S, S), x = c.getContext('2d'), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(43,26,61,1)'); g.addColorStop(0.45, 'rgba(43,26,61,0.75)'); g.addColorStop(1, 'rgba(43,26,61,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    var t = new THREE.CanvasTexture(c);
    return (TEX.blob = keep(t));
  }
  function bgTex() {
    if (TEX.bg) return TEX.bg;
    var c = cnv(16, 512), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#FFE6B0'); g.addColorStop(0.55, '#FFD9B8'); g.addColorStop(1, '#F6B9A4');
    x.fillStyle = g; x.fillRect(0, 0, 16, 512);
    return (TEX.bg = keep(ctex(c)));
  }
  function envTex() {
    if (TEX.env) return TEX.env;
    var W = 512, H = 256, c = cnv(W, H), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#FFE9C9'); g.addColorStop(0.3, '#F6D3A8'); g.addColorStop(0.5, '#E8B98A');
    g.addColorStop(0.56, '#C98B55'); g.addColorStop(1, '#6E4426');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // окна и лампа — дают сочные блики на мармеладе
    x.fillStyle = '#FFFFFF';
    x.fillRect(60, 50, 90, 70); x.fillRect(300, 36, 130, 84);
    x.fillStyle = '#FFE9A8'; x.fillRect(200, 8, 50, 22);
    x.fillStyle = 'rgba(215,38,61,0.55)'; x.fillRect(0, 150, W, 18);
    var t = ctex(c); t.mapping = THREE.EquirectangularReflectionMapping;
    return (TEX.env = keep(t));
  }

  /* ======================= СВЕТ И СЦЕНА ======================= */
  function lights(scene, o) {
    o = o || {};
    var size = o.size || 24, mapSize = o.mapSize || 1024;
    // к лампе прибавлен свет комнаты (замерен с envTex): верх, низ — в линейных цветах
    var hk = o.hemi != null ? o.hemi : 0.85;
    var hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    hemi.color.copy(C('#FFF4E0')).multiplyScalar(hk); hemi.color.r += 0.95; hemi.color.g += 0.78; hemi.color.b += 0.59;
    hemi.groundColor.copy(C('#B9825A')).multiplyScalar(hk); hemi.groundColor.r += 0.35; hemi.groundColor.g += 0.14; hemi.groundColor.b += 0.05;
    var sun = new THREE.DirectionalLight(C('#FFF1DA'), o.sun != null ? o.sun : 1.55);
    var off = new V3(-0.42, 1, 0.5).normalize().multiplyScalar(60);
    sun.position.copy(off);
    sun.castShadow = true;
    sun.shadow.mapSize.set(mapSize, mapSize);
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.035;
    var sc = sun.shadow.camera;
    function area(s) { size = s; sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = 5; sc.far = 140; sc.updateProjectionMatrix(); }
    area(size);
    scene.add(hemi, sun, sun.target);
    return {
      hemi: hemi, sun: sun, area: area,
      follow: function (p) {
        var texel = size * 2 / mapSize; // привязка к текселю — тени не «дрожат»
        var x = Math.round(p.x / texel) * texel, z = Math.round(p.z / texel) * texel;
        sun.target.position.set(x, 0, z); sun.position.set(x + off.x, off.y, z + off.z);
        sun.target.updateMatrixWorld();
      }
    };
  }
  function makeScene(o) {
    o = o || {};
    var scene = new THREE.Scene();
    if (o.bg === undefined) scene.background = bgTex();
    else if (o.bg && o.bg.isTexture) scene.background = o.bg;
    else if (o.bg) scene.background = C(o.bg);
    if (o.fog !== false) scene.fog = new THREE.Fog(C(o.fogColor || '#FFDDB8'), o.fogNear || 60, o.fogFar || 170);
    // пропорции окна сразу: первый «снимок» камеры (snap на старте) уже под реальный экран, без отъезда на первых кадрах
    var camera = new THREE.PerspectiveCamera(o.fov || 40, (window.innerWidth / Math.max(1, window.innerHeight)) || 16 / 9, 0.1, 600);
    camera.position.set(0, 16, 22); camera.lookAt(0, 0, 0);
    var L = o.lights === false ? null : lights(scene, o);
    return { scene: scene, camera: camera, lights: L };
  }

  /* ======================= ЖЕЛЕЙКА ======================= */
  // Формы — те же формулы контура, что в 2D (js/jelly.js), только вращаем вокруг оси Y и даём сечение.
  var SHAPES = {
    dome:  { w: 0.95, yc: 0.18, ht: 1.03, nt: 2.2, nb: 6, taper: 0.10, face: [0, 0.12], fs: 1, ribs: 8, ribA: 0.05, tier: -0.18, hatS: 1, sink: 0.1 },
    tower: { w: 0.74, yc: 0.10, ht: 1.42, nt: 2.8, nb: 6, taper: 0.08, face: [0, -0.1], fs: 0.9, ribs: 6, ribA: 0.07, hatS: 0.9, sink: 0.06 },
    bean:  { w: 1.18, yc: 0.30, ht: 0.92, nt: 2.0, nb: 4, taper: 0, dent: 0.1, face: [0, 0.18], fs: 1, zs: 0.8, hatS: 1, sink: 0.06 },
    cube:  { w: 0.92, yc: 0.12, ht: 0.92, nt: 5, nb: 7, taper: 0, face: [0, 0.12], fs: 1, sq: 5, hatS: 1, sink: 0.04 },
    drop:  { w: 0.98, yc: 0.30, ht: 1.55, nt: 2, nb: 4, taper: 0, drop: true, face: [0, 0.22], fs: 0.95, hatS: 0.85, sink: 0.16 },
    flan:  { w: 0.98, yc: 0.25, ht: 0.98, nt: 7, nb: 7, taper: 0.22, syrup: true, face: [0, 0.25], fs: 0.95, hatS: 0.95, sink: 0.04 }
  };
  var PN = 28, SEG = 48; // хватает на размер желейки в кадре; каждая рисуется 4 раза (тело, изнанка, обводка, тень)
  function prof(d, t) {
    var c = Math.cos(t), s = Math.sin(t), x, y;
    if (Math.abs(c) < 1e-9) c = 0;
    if (s <= 0) {
      var q = -s;
      if (d.drop) { x = d.w * c * Math.sqrt(Math.max(0, 1 - q)); y = d.yc - d.ht * Math.pow(q, 0.8); }
      else {
        x = d.w * Math.pow(c, 2 / d.nt); y = d.yc - d.ht * Math.pow(q, 2 / d.nt);
        if (d.dent) y += d.dent * Math.exp(-(x * x) / 0.12) * q;
      }
    } else { x = d.w * Math.pow(c, 2 / d.nb); y = d.yc + (1 - d.yc) * Math.pow(s, 2 / d.nb); }
    x *= 1 + d.taper * y;
    return [x, 1 - y];
  }
  var SH = {};
  function shapeInfo(id) {
    if (!SHAPES[id]) id = 'dome';
    if (SH[id]) return SH[id];
    var d = SHAPES[id], rho = [], Y = [], top = 0, wmax = 0;
    for (var i = 0; i <= PN; i++) {
      // больше колец у макушки и у донышка
      var u = i / PN, t = -PI / 2 + PI * (u - Math.sin(u * TAU) * 0.08);
      var p = prof(d, t);
      rho.push(Math.max(0, p[0])); Y.push(p[1]);
      if (p[1] > top) top = p[1];
      if (p[0] > wmax) wmax = p[0];
    }
    rho[0] = 0; rho[PN] = 0; Y[PN] = 0;
    return (SH[id] = { id: id, d: d, rho: rho, Y: Y, H: top, Ytop: Y[0], wmax: wmax, faceY: 1 - d.face[1], e: 0.152 * d.fs, zs: d.zs || 1 });
  }
  function crossF(d, th, Yn) {
    var f = 1, c = Math.cos(th), s = Math.sin(th);
    if (d.sq) f = Math.pow(Math.pow(Math.abs(c), d.sq) + Math.pow(Math.abs(s), d.sq), -1 / d.sq);
    if (d.ribs) f *= 1 + d.ribA * Math.cos(d.ribs * th) * smooth01(Yn / 0.25);
    if (d.tier != null) f *= 1 - 0.04 * Math.exp(-Math.pow((Yn - (1 - d.tier)) / 0.07, 2));
    return f;
  }
  // радиус тела на высоте Yq (в r), по передней стороне
  function rhoAt(info, Yq) {
    var best = 0, Y = info.Y, R = info.rho;
    for (var i = 0; i < PN; i++) {
      var a = Y[i], b = Y[i + 1];
      if ((a - Yq) * (b - Yq) <= 0 && a !== b) {
        var x = R[i] + (Yq - a) * (R[i + 1] - R[i]) / (b - a);
        if (x > best) best = x;
      }
    }
    return best;
  }

  function bodyColorFn(info, look) {
    var d = info.d, pal = palette(flavorColor(look.flavor)), base = hexRgb(pal.base);
    var deep = mix(base, PLUM_RGB, 0.45), light = mix(base, WHITE_RGB, 0.12);
    var caramel = mix(mix(base, [156, 74, 26], 0.7), PLUM_RGB, 0.25);
    var layer = hexRgb(look.flavor === 'milk' ? '#FF4F79' : '#FFF3E2');
    var H = info.H;
    return function (Yn, th) {
      var c = base;
      var kTop = smooth01((Yn - H * 0.55) / (H * 0.45));
      c = mix(c, light, kTop);
      var kBot = 1 - smooth01(Yn / 0.45);
      c = mix(c, deep, kBot * 0.6);
      if (look.filling === 'layers') {
        var yl = H * 0.42 + Math.sin(th * 6) * 0.035;
        if (Yn < yl) c = mix(layer, deep, kBot * 0.35);
      }
      if (d.syrup) {
        var drip = Math.pow(Math.max(0, Math.sin(th * 5 + 1)), 3) * 0.32 + Math.max(0, Math.sin(th * 9 + 2)) * 0.06;
        if (Yn > H - 0.3 - drip) c = caramel;
      }
      return linRgb(c);
    };
  }

  var GEO = {};
  function bodyGeom(info, look, r) {
    var key = 'b|' + info.id + '|' + look.flavor + '|' + (look.filling === 'layers' ? 'L' : '') + '|' + r;
    if (GEO[key]) return GEO[key];
    var d = info.d, rows = PN - 1, n = 2 + rows * SEG, i, j;
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [];
    var cf = bodyColorFn(info, look);
    function put(k, x, y, z, Yn, th) {
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      var cc = cf(Yn, th); col[k * 3] = cc[0]; col[k * 3 + 1] = cc[1]; col[k * 3 + 2] = cc[2];
    }
    put(0, 0, info.Y[0] * r, 0, info.Y[0], 0);
    for (i = 1; i <= rows; i++) {
      for (j = 0; j < SEG; j++) {
        var th = TAU * j / SEG, Yn = info.Y[i], rr = info.rho[i] * crossF(d, th, Yn) * r;
        put(1 + (i - 1) * SEG + j, rr * Math.cos(th), Yn * r, rr * Math.sin(th) * info.zs, Yn, th);
      }
    }
    put(n - 1, 0, 0, 0, 0, 0);
    for (j = 0; j < SEG; j++) idx.push(0, 1 + (j + 1) % SEG, 1 + j);
    for (i = 1; i < rows; i++) {
      var a = 1 + (i - 1) * SEG, b = a + SEG;
      for (j = 0; j < SEG; j++) {
        var j2 = (j + 1) % SEG;
        idx.push(a + j, a + j2, b + j, a + j2, b + j2, b + j);
      }
    }
    var last = 1 + (rows - 1) * SEG;
    for (j = 0; j < SEG; j++) idx.push(last + j, last + (j + 1) % SEG, n - 1);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // проверка направления нормалей (наружу)
    var mid = 1 + Math.floor(rows / 2) * SEG;
    if (g.attributes.normal.getX(mid) < 0) {
      for (i = 0; i < idx.length; i += 3) { var t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      g.setIndex(idx); g.computeVertexNormals();
    }
    g.setAttribute('onormal', g.attributes.normal);
    g.computeBoundingSphere();
    return (GEO[key] = keep(g));
  }

  // лицо: кусок поверхности спереди + планарная развёртка под холст FACE_PX
  var FACE_PX = 256, FACE_SPAN = 1.6, FACE_TOP = 0.55, FACE_HALF = 0.8;
  function facePatch(info, r) {
    var key = 'f|' + info.id + '|' + r;
    if (GEO[key]) return GEO[key];
    var body = bodyGeom(info, { flavor: 'strawberry', filling: 'none' }, r);
    var bp = body.attributes.position, bn = body.attributes.normal;
    var y0 = (info.faceY - (FACE_SPAN - FACE_TOP)) * r, y1 = (info.faceY + FACE_TOP) * r;
    var rows = [], i, j;
    for (i = 1; i < PN; i++) {
      var Yi = info.Y[i] * r, ya = info.Y[i - 1] * r, yb = info.Y[i + 1] * r;
      if (Math.max(Yi, ya) >= y0 && Math.min(Yi, yb) <= y1) rows.push(i);
    }
    var j0 = Math.round(SEG * 0.06), j1 = Math.round(SEG * 0.44), cols = j1 - j0 + 1;
    var pos = [], nor = [], uv = [], idx = [], off = 0.012 * r;
    for (var a = 0; a < rows.length; a++) {
      for (j = j0; j <= j1; j++) {
        var k = 1 + (rows[a] - 1) * SEG + j;
        var nx = bn.getX(k), ny = bn.getY(k), nz = bn.getZ(k);
        var x = bp.getX(k) + nx * off, y = bp.getY(k) + ny * off, z = bp.getZ(k) + nz * off;
        pos.push(x, y, z); nor.push(nx, ny, nz);
        uv.push((x / r + FACE_HALF) / (FACE_SPAN), 1 - ((info.faceY - y / r) + FACE_TOP) / FACE_SPAN);
      }
    }
    for (a = 0; a < rows.length - 1; a++) {
      for (j = 0; j < cols - 1; j++) {
        var p0 = a * cols + j, p1 = p0 + 1, p2 = p0 + cols, p3 = p2 + 1;
        idx.push(p0, p1, p2, p1, p3, p2);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    // та же ориентация граней, что у тела
    g.computeBoundingSphere();
    var tmp = g.clone(); tmp.computeVertexNormals();
    var mi = Math.floor(rows.length / 2) * cols + Math.floor(cols / 2);
    if (tmp.attributes.normal.getZ(mi) < 0) {
      for (i = 0; i < idx.length; i += 3) { var t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      g.setIndex(idx);
    }
    tmp.dispose();
    return (GEO[key] = keep(g));
  }

  /* ---------- начинка: кусочки внутри (один меш) ---------- */
  var SPRINKLE = ['#FF4F79', '#FFE14D', '#4D6BFE', '#8EDB4F', '#FFFFFF', '#FF7F32', '#9B5DE5'];
  var FILL3 = {
    fruit:     { n: 6, s0: 0.15, s1: 0.2, minD: 0.34 },
    berries:   { n: 8, s0: 0.1, s1: 0.13, minD: 0.26 },
    sprinkles: { n: 22, s0: 0.07, s1: 0.09, minD: 0.15 },
    bears:     { n: 3, s0: 0.22, s1: 0.26, minD: 0.48 },
    cherries:  { n: 3, s0: 0.13, s1: 0.15, minD: 0.4 },
    fstars:    { n: 10, s0: 0.1, s1: 0.15, minD: 0.28 },
    goldfish:  { n: 1, s0: 0.27, s1: 0.29, minD: 1 }
  };
  function fillPiece(kind, s, R, out, at, rot) {
    var ry = rot;
    if (kind === 'orange') {
      out.push(P(new THREE.CylinderGeometry(s, s, s * 0.3, 14, 1, false, 0, PI), '#FF9F1C', at, [PI / 2, ry, 0]));
      out.push(P(new THREE.CylinderGeometry(s * 0.78, s * 0.78, s * 0.34, 14, 1, false, 0, PI), '#FFC46B', at, [PI / 2, ry, 0]));
    } else if (kind === 'kiwi') {
      out.push(P(cyl(s, s, s * 0.3, 14), '#7DBA3C', at, [PI / 2, 0, ry]));
      out.push(P(cyl(s * 0.42, s * 0.42, s * 0.34, 10), '#E6F2C2', at, [PI / 2, 0, ry]));
    } else if (kind === 'peach') {
      out.push(P(rbox(s * 1.3, s * 1.3, s * 1.3, s * 0.3, 2), '#FFB570', at, [ry, ry * 0.7, 0.3]));
    } else if (kind === 'blue') {
      out.push(P(sphere(s, 10, 8), '#3D4FC4', at));
      out.push(P(cyl(s * 0.25, s * 0.25, s * 0.1, 6), '#1D2470', [at[0], at[1] + s * 0.95, at[2]]));
    } else if (kind === 'rasp') {
      for (var k = 0; k < 7; k++) {
        var a = k * TAU / 7, b = (k % 2) ? 0.4 : -0.3;
        out.push(P(sphere(s * 0.48, 8, 6), k % 2 ? '#E0245E' : '#FF5C8A', [at[0] + Math.cos(a) * s * 0.55, at[1] + b * s, at[2] + Math.sin(a) * s * 0.55]));
      }
    } else if (kind === 'spr') {
      out.push(P(cyl(s * 0.22, s * 0.22, s * 1.6, 6), SPRINKLE[Math.floor(R() * SPRINKLE.length)], at, [R() * PI, R() * PI, R() * PI]));
    } else if (kind === 'bear') {
      var bc = ['#FF4F79', '#8EDB4F', '#FFB627', '#FF7F32', '#FFFFFF'][Math.floor(R() * 5)];
      var B = [[0, 0.45, 0, 0.36], [-0.28, 0.75, 0, 0.14], [0.28, 0.75, 0, 0.14], [0, -0.15, 0, 0.46], [-0.42, 0.05, 0.1, 0.15], [0.42, 0.05, 0.1, 0.15], [-0.26, -0.62, 0.05, 0.18], [0.26, -0.62, 0.05, 0.18]];
      for (k = 0; k < B.length; k++) out.push(P(sphere(B[k][3] * s, 10, 8), bc, [at[0] + B[k][0] * s * Math.cos(ry), at[1] + B[k][1] * s, at[2] + B[k][2] * s + B[k][0] * s * Math.sin(ry)]));
    } else if (kind === 'star') {
      out.push(P(starGeom(s, s * 0.46, s * 0.3), ['#FFE14D', '#FFFFFF', '#FF9F1C'][Math.floor(R() * 3)], at, [R() - 0.5, R() - 0.5, R() * PI]));
    } else if (kind === 'fish') {
      out.push(P(sphere(1, 16, 12), '#FF8A1F', at, null, [s * 0.85, s * 0.55, s * 0.4]));
      out.push(P(cone(s * 0.5, s * 0.75, 14), '#FFB627', [at[0] + s * 1.0, at[1], at[2]], [0, 0, PI / 2], [1, 1, 0.35]));
      out.push(P(cone(s * 0.35, s * 0.5, 12), '#FFB627', [at[0] + s * 0.1, at[1] + s * 0.6, at[2]], [0, 0, -0.4], [1, 1, 0.3]));
      for (k = 0; k < 2; k++) {
        out.push(P(sphere(s * 0.15, 8, 6), '#FFFFFF', [at[0] - s * 0.5, at[1] + s * 0.12, at[2] + (k ? 1 : -1) * s * 0.3]));
        out.push(P(sphere(s * 0.09, 8, 6), '#2B1A3D', [at[0] - s * 0.54, at[1] + s * 0.12, at[2] + (k ? 1 : -1) * s * 0.4]));
      }
    } else if (kind === 'cherry') {
      out.push(P(sphere(s, 12, 10), '#C8102E', at));
      out.push(P(tube([[0, 0, 0], [s * 0.3, s * 0.9, 0], [s * 0.8, s * 1.5, 0]], s * 0.08, 8, 5), '#5C3A1E', [at[0], at[1] + s * 0.7, at[2]], [0, ry, 0]));
    }
  }
  function fillGeom(info, id, r) {
    var cfg = FILL3[id];
    if (!cfg) return null;
    var key = 'fill|' + info.id + '|' + id + '|' + r;
    if (GEO[key]) return GEO[key];
    var R = rng(hashStr(info.id + id)), pts = [], tries = 0, parts = [];
    var kinds = id === 'fruit' ? ['orange', 'kiwi', 'peach'] : id === 'berries' ? ['blue', 'rasp'] : id === 'sprinkles' ? ['spr'] : id === 'bears' ? ['bear'] : id === 'fstars' ? ['star'] : id === 'goldfish' ? ['fish'] : ['cherry'];
    if (id === 'goldfish') { var fr = rhoAt(info, 0.36); fillPiece('fish', 0.25 * r, R, parts, [fr * 0.34 * r, 0.36 * r, fr * 0.5 * info.zs * r], 0); cfg = { n: 0 }; }
    while (pts.length < cfg.n && tries++ < 800) {
      var Yn = 0.2 + R() * (info.H - 0.5), rho = rhoAt(info, Yn) * 0.62, s = cfg.s0 + R() * (cfg.s1 - cfg.s0);
      if (rho < s + 0.05) continue;
      var th = R() * TAU, rr = Math.sqrt(R()) * (rho - s * 0.6);
      var x = Math.cos(th) * rr, z = Math.sin(th) * rr * info.zs;
      if (z > 0.05 * rho) z = -z * 0.8; // поглубже
      var fx0 = x / 0.62, fy0 = (Yn - info.faceY - 0.1) / 0.42;
      if (fx0 * fx0 + fy0 * fy0 < 1) continue; // не загораживать лицо
      var ok = true;
      for (var i = 0; i < pts.length; i++) {
        var dx = pts[i][0] - x, dy = pts[i][1] - Yn, dz = pts[i][2] - z;
        if (dx * dx + dy * dy + dz * dz < cfg.minD * cfg.minD) { ok = false; break; }
      }
      if (!ok) continue;
      pts.push([x, Yn, z]);
      fillPiece(kinds[Math.floor(R() * kinds.length)], s * r, R, parts, [x * r, Yn * r, z * r], R() * TAU);
    }
    var g = mergeParts(parts);
    return (GEO[key] = keep(g));
  }

  /* ---------- шапки (единица — r, низ шапки на y=0) ---------- */
  function hatParts(id) {
    var key = 'hat|' + id;
    if (GEO[key]) return GEO[key];
    var M = [], S = null, F = null, sink = 0.06, h = 0.8;
    switch (id) {
      case 'cherry':
        M.push(P(sphere(0.25, 20, 16), '#E3173E', [0, 0.2, 0]));
        M.push(P(tube([[0.02, 0.38, 0], [0.06, 0.62, 0], [0.24, 0.88, 0]], 0.035, 12, 6), '#5C3A1E'));
        M.push(P(sphere(1, 12, 8), '#3BB273', [0.33, 0.85, 0], [0, 0, -0.5], [0.17, 0.035, 0.09]));
        sink = 0.05; h = 0.95; break;
      case 'cream':
        M.push(P(torus(0.34, 0.16, 10, 24), '#FFF8EE', [0, 0.1, 0], [PI / 2, 0, 0]));
        M.push(P(torus(0.24, 0.14, 10, 22), '#FFF8EE', [0, 0.3, 0], [PI / 2, 0, 0.4]));
        M.push(P(torus(0.13, 0.11, 10, 18), '#FFF8EE', [0, 0.47, 0], [PI / 2, 0, 0.8]));
        M.push(P(cone(0.13, 0.32, 14), '#FFF8EE', [0.02, 0.66, 0], [0, 0, -0.18]));
        M.push(P(sphere(0.2, 12, 10), '#FFF8EE', [0, 0.28, 0]));
        var SP = [[-0.36, 0.2, 0.2], [0.3, 0.16, 0.25], [0.1, 0.38, 0.22], [-0.18, 0.42, 0.15], [0.25, 0.25, -0.25], [-0.2, 0.15, -0.32]];
        for (var i = 0; i < SP.length; i++) M.push(P(cyl(0.025, 0.025, 0.1, 6), SPRINKLE[i % SPRINKLE.length], SP[i], [i, i * 2, 0.5]));
        sink = 0.08; h = 0.9; break;
      case 'mint':
        for (i = 0; i < 3; i++) {
          var a = (i - 1) * 0.6, ay = i * 2.1;
          M.push(P(sphere(1, 12, 10), i === 1 ? '#3BB273' : '#55C98A', [Math.sin(a) * 0.3 * Math.cos(ay), Math.cos(a) * 0.32, Math.sin(ay) * 0.12], [0.2 * (i - 1), ay * 0.15, -a], [0.13, 0.33, 0.04]));
        }
        sink = 0.04; h = 0.66; break;
      case 'chef':
        M.push(P(cyl(0.36, 0.38, 0.3, 24), '#FFFDF8', [0, 0.14, 0]));
        M.push(P(sphere(0.3, 16, 12), '#FFFDF8', [0, 0.62, 0]));
        for (i = 0; i < 5; i++) { a = i * TAU / 5; M.push(P(sphere(0.22, 14, 10), '#FFFDF8', [Math.cos(a) * 0.26, 0.48, Math.sin(a) * 0.26])); }
        sink = 0.1; h = 0.98; break;
      case 'crown':
        M.push(P(cyl(0.42, 0.4, 0.26, 24), GOLD, [0, 0.13, 0]));
        for (i = 0; i < 5; i++) {
          a = i * TAU / 5 + PI / 2;
          M.push(P(cone(0.11, 0.32, 10), GOLD, [Math.cos(a) * 0.37, 0.4, Math.sin(a) * 0.37]));
          M.push(P(sphere(0.06, 10, 8), BUTTER, [Math.cos(a) * 0.37, 0.58, Math.sin(a) * 0.37]));
        }
        var GEM = [CLOTH, MINT, '#4D6BFE'];
        for (i = 0; i < 3; i++) { a = PI / 2 + (i - 1) * 0.55; M.push(P(sphere(0.07, 10, 8), GEM[i], [Math.cos(a) * 0.42, 0.13, Math.sin(a) * 0.42])); }
        sink = 0.08; h = 0.62; break;
      case 'cap':
        M.push(P(new THREE.SphereGeometry(0.5, 24, 12, 0, TAU, 0, PI / 2), CLOTH, [0, 0, 0], null, [1, 0.85, 1]));
        M.push(P(sphere(1, 20, 8), '#A3162B', [0, 0.04, 0.44], null, [0.4, 0.045, 0.3]));
        M.push(P(sphere(0.06, 10, 8), CLOTH, [0, 0.43, 0]));
        sink = 0.18; h = 0.48; break;
      case 'cowboy':
        M.push(P(sphere(1, 28, 10), '#A0612B', [0, 0.05, 0], null, [0.82, 0.07, 0.74]));
        M.push(P(cyl(0.3, 0.36, 0.46, 20), '#B8763A', [0, 0.3, 0]));
        M.push(P(sphere(1, 16, 8), '#B8763A', [0, 0.53, 0], null, [0.3, 0.08, 0.26]));
        M.push(P(cyl(0.37, 0.37, 0.12, 20), '#5C3A1E', [0, 0.15, 0]));
        M.push(P(starGeom(0.11, 0.05, 0.03), GOLD, [0, 0.33, 0.35], [-0.12, 0, 0]));
        sink = 0.14; h = 0.64; break;
      case 'bow':
        var bw = [];
        bw.push(P(sphere(1, 14, 10), CLOTH, [-0.21, 0, 0], [0, 0, 0.3], [0.22, 0.15, 0.1]));
        bw.push(P(sphere(1, 14, 10), CLOTH, [0.21, 0, 0], [0, 0, -0.3], [0.22, 0.15, 0.1]));
        bw.push(P(sphere(0.09, 10, 8), '#A3162B', [0, 0, 0.02]));
        bw.push(P(cone(0.07, 0.26, 8), '#A3162B', [-0.09, -0.14, 0], [0, 0, -0.5]));
        bw.push(P(cone(0.07, 0.26, 8), '#A3162B', [0.09, -0.14, 0], [0, 0, 0.5]));
        var D = [[-0.3, 0.04], [-0.16, -0.06], [0.28, 0.05], [0.33, -0.06], [0.15, 0.04], [-0.36, -0.04]];
        for (i = 0; i < D.length; i++) bw.push(P(sphere(0.03, 6, 5), WHITE, [D[i][0], D[i][1], 0.095]));
        for (i = 0; i < bw.length; i++) bw[i].m.premultiply(new THREE.Matrix4().makeRotationZ(0.3)).premultiply(new THREE.Matrix4().makeTranslation(0.24, 0.2, 0.2));
        M = bw; sink = 0.08; h = 0.45; break;
      case 'beanie':
        M.push(P(new THREE.SphereGeometry(0.5, 24, 12, 0, TAU, 0, PI / 2), function (j, x, y) { return (y > 0.26 && y < 0.36) ? CLOTH : '#F5B83D'; }, [0, 0.02, 0], null, [1, 1.15, 1]));
        M.push(P(torus(0.48, 0.1, 10, 28), '#E39B26', [0, 0.04, 0], [PI / 2, 0, 0]));
        M.push(P(new THREE.IcosahedronGeometry(0.15, 1), WHITE, [0, 0.66, 0]));
        sink = 0.16; h = 0.86; break;
      case 'propeller':
        var QC = [CLOTH, '#FFD23F', '#4D6BFE', '#8EDB4F'];
        for (i = 0; i < 4; i++) M.push(P(new THREE.SphereGeometry(0.46, 8, 10, i * PI / 2, PI / 2, 0, PI / 2), QC[i], [0, 0, 0], null, [1, 0.8, 1]));
        M.push(P(cyl(0.025, 0.025, 0.24, 8), PLUM, [0, 0.46, 0]));
        M.push(P(sphere(0.06, 10, 8), BUTTER, [0, 0.6, 0]));
        S = [P(sphere(1, 12, 8), MINT, [0.27, 0.6, 0], null, [0.26, 0.025, 0.075]), P(sphere(1, 12, 8), '#FF7F32', [-0.27, 0.6, 0], null, [0.26, 0.025, 0.075])];
        sink = 0.16; h = 0.72; break;
      case 'horns':
        for (i = 0; i < 2; i++) {
          var sd = i ? 1 : -1;
          M.push(P(tube([[0, 0, 0], [sd * 0.06, 0.2, 0], [sd * 0.18, 0.36, 0.02]], 0.1, 10, 8), CLOTH, [sd * 0.3, 0.02, 0]));
          M.push(P(cone(0.1, 0.18, 10), CLOTH, [sd * 0.53, 0.42, 0.02], [0, 0, -sd * 0.9]));
        }
        sink = 0.05; h = 0.48; break;
      case 'umbrella':
        var um = [];
        um.push(P(cyl(0.025, 0.025, 0.95, 8), '#F4E1C1', [0, 0.47, 0]));
        var cg = new THREE.ConeGeometry(0.56, 0.3, 12, 1, false).toNonIndexed();
        um.push(P(cg, function (j, x, y, z) { var a = Math.atan2(z, x) + PI; return (Math.floor(a / (TAU / 12) + 1e-4) % 2) ? '#FFE14D' : '#FF6F91'; }, [0, 1.0, 0]));
        um.push(P(sphere(0.045, 8, 6), WHITE, [0, 1.17, 0]));
        for (i = 0; i < um.length; i++) um[i].m.premultiply(new THREE.Matrix4().makeRotationZ(-0.32)).premultiply(new THREE.Matrix4().makeTranslation(-0.1, 0, 0));
        M = um; sink = 0.04; h = 1.12; break;
      case 'candle':
        M.push(P(new THREE.CylinderGeometry(0.11, 0.11, 0.64, 16, 14), function (j, x, y, z) { var a = Math.atan2(z, x); return Math.sin(a + y * 22) > 0.35 ? '#FF6F91' : WHITE; }, [0, 0.32, 0]));
        M.push(P(cyl(0.015, 0.015, 0.1, 5), PLUM, [0, 0.68, 0]));
        F = [P(sphere(1, 10, 8), '#FFB627', [0, 0.82, 0], null, [0.075, 0.17, 0.075])];
        sink = 0.04; h = 1.1; break;
      case 'pot':
        M.push(P(cyl(0.42, 0.5, 0.56, 24), '#EAF1F5', [0, 0.28, 0]));
        M.push(P(torus(0.5, 0.06, 8, 28), CLOTH, [0, 0.04, 0], [PI / 2, 0, 0]));
        M.push(P(rbox(0.56, 0.08, 0.14, 0.03, 2), WOOD_D, [-0.72, 0.42, 0], [0, 0, 0.28]));
        var PD = [[0.4, 0.3, 0.9], [-0.2, 0.4, 0.6], [0.1, 0.18, 1.3]];
        for (i = 0; i < PD.length; i++) M.push(P(sphere(0.05, 8, 6), CLOTH, [Math.cos(PD[i][2]) * 0.45, PD[i][1], Math.sin(PD[i][2]) * 0.45]));
        sink = 0.2; h = 0.6; break;
      case 'eggshell':
        var eg = new THREE.SphereGeometry(0.47, 20, 10, 0, TAU, 0, PI * 0.56), ep = eg.attributes.position;
        for (i = 0; i < ep.count; i++) {
          if (ep.getY(i) < -0.06) { var aa = Math.atan2(ep.getZ(i), ep.getX(i)); ep.setY(i, ep.getY(i) + (Math.round(aa / (TAU / 20)) % 2 ? 0.06 : -0.02)); }
        }
        eg.computeVertexNormals();
        M.push(P(eg, '#FFF6E0', [0, 0.1, 0], null, [1, 1.45, 1]));
        M.push(P(sphere(0.03, 6, 5), '#C9B08A', [0.2, 0.55, 0.3])); M.push(P(sphere(0.025, 6, 5), '#C9B08A', [-0.25, 0.5, 0.28]));
        M.push(P(sphere(0.03, 6, 5), '#C9B08A', [0.05, 0.72, 0.18]));
        sink = 0.18; h = 0.82; break;
      case 'santa':
        M.push(P(tube([[0, 0, 0], [-0.04, 0.34, 0], [0.08, 0.62, 0], [0.32, 0.66, 0], [0.5, 0.42, 0]], 0.1, 18, 12), '#D7263D', [0, 0, 0]));
        M.push(P(cone(0.48, 0.74, 24), '#D7263D', [0, 0.36, 0]));
        M.push(P(new THREE.IcosahedronGeometry(0.14, 1), WHITE, [0.52, 0.34, 0]));
        M.push(P(torus(0.46, 0.12, 10, 28), WHITE, [0, 0.04, 0], [PI / 2, 0, 0]));
        sink = 0.14; h = 0.86; break;
      case 'antlers':
        for (i = 0; i < 2; i++) {
          sd = i ? 1 : -1;
          M.push(P(tube([[0, 0, 0], [sd * 0.06, 0.34, 0], [sd * 0.28, 0.72, 0]], 0.065, 10, 8), '#B8763A', [sd * 0.22, 0, 0]));
          M.push(P(tube([[sd * 0.06, 0.28, 0], [sd * 0.24, 0.3, 0], [sd * 0.4, 0.42, 0]], 0.055, 8, 8), '#B8763A', [sd * 0.22, 0, 0]));
          M.push(P(tube([[sd * 0.13, 0.48, 0], [sd * 0.06, 0.6, 0], [sd * 0.05, 0.74, 0]], 0.05, 8, 8), '#B8763A', [sd * 0.22, 0, 0]));
        }
        M.push(P(sphere(0.11, 12, 10), GOLD, [0, 0.08, 0.2]));
        sink = 0.06; h = 0.78; break;
      case 'tree':
        M.push(P(cyl(0.08, 0.08, 0.2, 10), '#8A5A33', [0, 0.04, 0]));
        for (i = 0; i < 3; i++) M.push(P(cone(0.42 - i * 0.09, 0.42, 16), i % 2 ? '#55C98A' : '#3BB273', [0, 0.31 + i * 0.25, 0]));
        var TB = [[0.3, 0.2, '#FF6F91'], [2.2, 0.2, '#FFD23F'], [4.2, 0.2, '#4D6BFE'], [1.4, 0.45, '#4D6BFE'], [3.4, 0.45, '#FF6F91'], [5.4, 0.45, '#FFD23F']];
        for (i = 0; i < TB.length; i++) { a = TB[i][0]; var tr = TB[i][1] < 0.3 ? 0.34 : 0.24; M.push(P(sphere(0.055, 8, 6), TB[i][2], [Math.cos(a) * tr, TB[i][1], Math.sin(a) * tr])); }
        M.push(P(starGeom(0.13, 0.06, 0.04), '#FFD23F', [0, 1.06, 0]));
        sink = 0.08; h = 1.12; break;
      case 'goldcherry':
        M.push(P(sphere(0.27, 20, 16), '#FFC928', [0, 0.2, 0]));
        M.push(P(tube([[0.02, 0.4, 0], [0.06, 0.62, 0], [0.24, 0.88, 0]], 0.035, 12, 6), '#5C3A1E'));
        M.push(P(starGeom(0.12, 0.055, 0.03), '#FFF1A8', [0.26, 0.42, 0.16]));
        M.push(P(starGeom(0.09, 0.04, 0.03), '#FFF1A8', [-0.28, 0.1, 0.18]));
        sink = 0.05; h = 0.95; break;
      case 'bagel':
        M.push(P(torus(0.38, 0.11, 12, 30), '#E5A04A', [0, 0.46, 0], [PI / 2, 0, 0]));
        for (i = 0; i < 10; i++) { a = i * TAU / 10; M.push(P(sphere(0.026, 6, 5), PLUM, [Math.cos(a) * 0.38, 0.565, Math.sin(a) * 0.38])); }
        sink = 0; h = 0.72; break;
      case 'cake':
        M.push(P(rbox(0.94, 0.44, 0.62, 0.05, 2), '#F6C67E', [0, 0.22, 0]));
        M.push(P(rbox(0.96, 0.09, 0.64, 0.02, 2), '#FF6F91', [0, 0.2, 0]));
        M.push(P(rbox(1.0, 0.13, 0.68, 0.05, 2), '#FFF8EE', [0, 0.45, 0]));
        M.push(P(sphere(0.13, 14, 10), CLOTH, [0, 0.6, 0]));
        sink = 0.12; h = 0.8; break;
      case 'donut':
        M.push(P(torus(0.36, 0.2, 14, 32), '#E5A04A', [0, 0.18, 0], [PI / 2, 0, 0]));
        M.push(P(torus(0.36, 0.19, 14, 32), '#FF8FB1', [0, 0.23, 0], [PI / 2, 0, 0]));
        for (i = 0; i < 12; i++) { a = i * TAU / 12; var dr = 0.36 + (i % 3 - 1) * 0.07; M.push(P(cyl(0.022, 0.022, 0.1, 6), SPRINKLE[i % 7], [Math.cos(a) * dr, 0.415, Math.sin(a) * dr], [PI / 2, 0, i * 1.7])); }
        sink = 0.08; h = 0.5; break;
      case 'pancakes':
        for (i = 0; i < 3; i++) M.push(P(rbox(1.04 - i * 0.04, 0.15, 0.96 - i * 0.04, 0.074, 6), i % 2 ? '#F3BE68' : '#E9A94E', [(i - 1) * 0.03, 0.08 + i * 0.145, 0], [0, i * 0.7, 0]));
        M.push(P(sphere(1, 20, 8), '#B5541C', [0, 0.45, 0], null, [0.42, 0.045, 0.4]));
        M.push(P(rbox(0.1, 0.3, 0.05, 0.024, 2), '#B5541C', [-0.12, 0.32, 0.47])); M.push(P(rbox(0.1, 0.2, 0.05, 0.024, 2), '#B5541C', [0.2, 0.36, 0.45]));
        M.push(P(rbox(0.26, 0.12, 0.24, 0.03, 2), '#FFE98A', [0, 0.54, 0], [0, 0.5, 0]));
        sink = 0.12; h = 0.72; break;
      case 'icecream':
        M.push(P(sphere(1, 22, 14), '#BFEBD8', [0, 0.16, 0], null, [0.48, 0.32, 0.46]));
        var IC = [[0.6, -0.04], [2.0, -0.1], [3.6, -0.02], [5.1, -0.08]];
        for (i = 0; i < IC.length; i++) M.push(P(sphere(1, 10, 8), '#BFEBD8', [Math.cos(IC[i][0]) * 0.42, IC[i][1] + 0.06, Math.sin(IC[i][0]) * 0.4], null, [0.1, 0.17, 0.1]));
        M.push(P(new THREE.ConeGeometry(0.32, 0.78, 20, 8), function (j, x, y, z) { var a = Math.atan2(z, x); return (Math.sin(a * 5 + y * 14) > 0.55 || Math.sin(a * 5 - y * 14) > 0.55) ? '#B8763A' : '#E9A94E'; }, [-0.1, 0.72, 0], [0, 0, -0.14]));
        for (i = 0; i < 7; i++) { a = i * TAU / 7 + 0.3; M.push(P(sphere(0.035, 6, 5), '#5C3A1E', [Math.cos(a) * 0.4, 0.28 + (i % 2) * 0.06 - 0.03, Math.sin(a) * 0.38])); }
        sink = 0.06; h = 1.12; break;
      case 'chick':
        M.push(P(sphere(0.38, 20, 16), '#FFDB45', [0, 0.36, 0]));
        for (i = 0; i < 2; i++) {
          sd = i ? 1 : -1;
          M.push(P(sphere(1, 12, 10), '#F7C21E', [sd * 0.36, 0.3, 0], [0, 0, sd * 0.4], [0.08, 0.18, 0.15]));
          M.push(P(sphere(0.05, 8, 6), PLUM, [sd * 0.14, 0.46, 0.33]));
          M.push(P(sphere(1, 8, 6), '#FF9FB6', [sd * 0.24, 0.36, 0.29], null, [0.055, 0.035, 0.02]));
          M.push(P(sphere(1, 8, 6), '#FF7F32', [sd * 0.12, 0.02, 0.16], null, [0.08, 0.04, 0.12]));
        }
        M.push(P(cone(0.085, 0.17, 10), '#FF7F32', [0, 0.37, 0.43], [PI / 2, 0, 0]));
        M.push(P(tube([[0, 0.72, 0], [-0.04, 0.82, 0], [-0.12, 0.84, 0]], 0.025, 6, 5), '#F7C21E')); M.push(P(tube([[0, 0.72, 0], [0.03, 0.85, 0], [0.1, 0.88, 0]], 0.025, 6, 5), '#F7C21E'));
        sink = 0.05; h = 0.82; break;
      case 'teapot':
        M.push(P(sphere(1, 24, 16), function (j, x, y, z) { var a = Math.atan2(z, x); return Math.sin(a * 7) > 0.72 && y > 0.22 && y < 0.38 ? WHITE : '#7EC8F5'; }, [0, 0.32, 0], null, [0.46, 0.34, 0.44]));
        M.push(P(cyl(0.2, 0.25, 0.07, 20), '#5BA8DE', [0, 0.64, 0])); M.push(P(sphere(0.07, 10, 8), BUTTER, [0, 0.73, 0]));
        M.push(P(tube([[0.34, 0.2, 0], [0.56, 0.3, 0], [0.64, 0.52, 0], [0.74, 0.62, 0]], 0.075, 14, 10), '#5BA8DE'));
        M.push(P(tube([[-0.36, 0.5, 0], [-0.62, 0.5, 0], [-0.64, 0.26, 0], [-0.4, 0.16, 0]], 0.05, 16, 8), '#5BA8DE'));
        sink = 0.08; h = 0.86; break;
      case 'wizard':
        M.push(P(sphere(1, 28, 10), '#3B3FA8', [0, 0.04, 0], null, [0.7, 0.05, 0.66]));
        M.push(P(cyl(0.2, 0.4, 0.56, 24), '#4D55D6', [0, 0.3, 0])); M.push(P(cyl(0.07, 0.2, 0.36, 18), '#4D55D6', [0.05, 0.73, 0], [0, 0, -0.26]));
        M.push(P(cone(0.075, 0.26, 12), '#4D55D6', [0.2, 0.94, 0], [0, 0, -1.0]));
        M.push(P(cyl(0.385, 0.415, 0.12, 24), GOLD, [0, 0.12, 0]));
        M.push(P(starGeom(0.12, 0.055, 0.03), '#FFE14D', [0, 0.4, 0.33], [-0.35, 0, 0])); M.push(P(starGeom(0.06, 0.03, 0.02), '#FFF1A8', [0.2, 0.32, 0.29], [-0.35, 0.5, 0])); M.push(P(starGeom(0.06, 0.03, 0.02), '#FFF1A8', [-0.19, 0.54, 0.2], [-0.35, -0.6, 0]));
        sink = 0.1; h = 1.12; break;
      default:
        return (GEO[key] = null);
    }
    var res = { main: keep(mergeParts(M)), spin: S ? keep(mergeParts(S)) : null, flame: F ? keep(mergeParts(F)) : null, sink: sink, h: h };
    smoothNormals(res.main); if (res.spin) smoothNormals(res.spin);
    return (GEO[key] = res);
  }

  /* ---------- аксессуары на теле (шарф, бусы, наушники) — в пространстве тела ---------- */
  function ringPts(info, Yn, grow, r) {
    var pts = [], d = info.d, rho = rhoAt(info, Yn);
    for (var j = 0; j < 40; j++) {
      var th = TAU * j / 40, rr = (rho * crossF(d, th, Yn) + grow) * r;
      pts.push([rr * Math.cos(th), Yn * r, rr * Math.sin(th) * info.zs]);
    }
    return pts;
  }
  function accGeom(info, id, r) {
    var key = 'acc|' + info.id + '|' + id + '|' + r;
    if (GEO[key] !== undefined) return GEO[key];
    var parts = [], e = info.e, i;
    if (id === 'scarf') {
      var Yn = Math.max(0.42, info.faceY - e * 3.0);
      var rp = ringPts(info, Yn, 0.06, r);
      parts.push(P(tube(rp, 0.13 * r, 40, 8, true), function (j, x, y, z) { var a = Math.atan2(z, x); return (Math.floor((a + PI) / (TAU / 16)) % 2) ? CLOTH : '#F7C6CC'; }));
      var rh = (rhoAt(info, Yn) + 0.08) * r;
      parts.push(P(rbox(0.26 * r, 0.62 * r, 0.07 * r, 0.03 * r, 3), function (j, x, y) { return (Math.floor((y / r + 0.4) / 0.16) % 2) ? CLOTH : '#F7C6CC'; }, [Math.cos(-0.5) * rh * 0.85, Yn * r - 0.3 * r, Math.sin(-0.5) * rh * 0.85 * info.zs + 0.05 * r], [0.25, -0.5 - PI / 2, 0.2]));
    } else if (id === 'beads') {
      Yn = info.faceY - e * 3.1;
      var rb = rhoAt(info, Yn);
      for (i = 0; i < 18; i++) {
        var th = TAU * i / 18, rr = (rb * crossF(info.d, th, Yn) + 0.05) * r;
        parts.push(P(sphere(0.075 * r, 10, 8), (i % 2) ? '#3D4FC4' : '#E0245E', [rr * Math.cos(th), Yn * r - Math.max(0, Math.sin(th)) * 0.06 * r, rr * Math.sin(th) * info.zs]));
      }
    } else if (id === 'headphones') {
      var Ye = info.faceY + e * 0.35, rhe = rhoAt(info, Ye), band = [];
      if (info.d.drop) for (i = 0; i <= 12; i++) {   // острую макушку дужка обходит полукругом
        var u = i / 12 * PI / 2;
        band.push([-(rhe + 0.1) * r * Math.cos(u), (Ye + (info.H + 0.1 - Ye) * Math.sin(u)) * r, 0]);
      } else {   // дужка идёт по контуру головы, отступив наружу по нормали
        band.push([-(rhe + 0.08) * r, Ye * r, 0]);
        for (i = PN - 1; i >= 0; i--) {
          if (info.Y[i] <= Ye + 0.04) continue;
          var i0 = Math.max(0, i - 1), i1 = Math.min(PN, i + 1), tx = info.rho[i1] - info.rho[i0], ty = info.Y[i1] - info.Y[i0], tl = Math.sqrt(tx * tx + ty * ty) || 1;
          var wx = i ? info.rho[i] * crossF(info.d, 0, info.Y[i]) : 0;
          band.push([-(wx + (i ? Math.max(0, -ty / tl) : 0) * 0.08) * r, (info.Y[i] + (i ? Math.max(0, tx / tl) : 1) * 0.08) * r, 0]);
        }
        rhe *= crossF(info.d, 0, Ye);
      }
      var full = band.slice();
      for (i = band.length - 2; i >= 0; i--) full.push([-band[i][0], band[i][1], 0]);
      parts.push(P(tube(full, 0.06 * r, 30, 8), MINT));
      for (i = 0; i < 2; i++) {
        var sd = i ? 1 : -1;
        parts.push(P(cyl(0.17 * r, 0.17 * r, 0.14 * r, 18), MINT, [sd * (rhe + 0.06) * r, Ye * r, 0], [0, 0, PI / 2]));
        parts.push(P(cyl(0.1 * r, 0.1 * r, 0.16 * r, 14), '#1F8F85', [sd * (rhe + 0.1) * r, Ye * r, 0], [0, 0, PI / 2]));
      }
    } else return (GEO[key] = null);
    var g = mergeParts(parts); smoothNormals(g);
    return (GEO[key] = keep(g));
  }

  /* ---------- рисование лица на холст ---------- */
  // одна перерисовка лица за кадр, по очереди: без очереди первые желейки забирали все кадры, и лица 6–8-й замирали
  var faceAt = -1, faceQ = [];
  function faceDrop(J) { var i = faceQ.indexOf(J); if (i >= 0) faceQ.splice(i, 1); }
  function faceSlot(J) {
    var n = performance.now();
    J.faceAsk = n;
    if (faceQ.indexOf(J) < 0) faceQ.push(J);
    while (faceQ[0] !== J && n - faceQ[0].faceAsk > 250) faceQ.shift();   // кого перестали обновлять — не держит очередь
    if (n - faceAt < 12 || faceQ[0] !== J) return false;
    faceQ.shift(); faceAt = n; return true;
  }
  function paintFace(J, st) {
    var c = J.fctx, S = FACE_PX, L = J.look, pal = J.pal, info = J.info;
    var k = S / FACE_SPAN, e = info.e * k, LW = 3 * k / 34;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, S, S);
    c.save();
    c.beginPath(); c.rect(3, 3, S - 6, S - 6); c.clip();
    c.translate(FACE_HALF * k, FACE_TOP * k);
    c.lineCap = 'round'; c.lineJoin = 'round'; c.globalAlpha = 1;
    var g = J._g; g.EX = e * 2.3; g.EY = -e * 0.35; g.MY = e * 1.9; g.lw = LW * 0.85; g.A = 1; g.pal = pal; g.cyc = L.eyes === 'cyclops';
    var s2 = J._st; s2.lx = st.lx; s2.ly = st.ly; s2.pal = pal; s2.t = J.t; s2.rim = pal.dim; s2.open = st.open; s2.side = 1;
    HALO = pal.dim ? pal.pale : null;
    if (L.acc === 'bib') drawBib(c, e, LW * 0.85);
    if (FACE_PRE[L.acc]) FACE_PRE[L.acc](c, e, g);
    else {   // лёгкий румянец у всех
      c.save(); c.globalAlpha *= 0.32; c.fillStyle = '#FF4F79';
      for (var ck = -1; ck <= 1; ck += 2) { c.beginPath(); c.ellipse(ck * g.EX * 1.32, g.EY + e * 1.35, e * 0.62, e * 0.36, 0, 0, TAU); c.fill(); }
      c.restore();
    }
    var eyesId = st.eyes, bAmt = st.blink, closed = bAmt > 0.62;
    if (eyesId === 'cyclops') {
      if (closed) eyeClosed(c, 0, g.EY, e * 1.6);
      else {
        if (bAmt > 0.02) { c.save(); c.translate(0, g.EY); c.scale(1, 1 - bAmt); c.translate(0, -g.EY); }
        EYES.cyclops(c, 0, g.EY - e * 0.1, e, s2);
        if (bAmt > 0.02) c.restore();
      }
    } else if (g.cyc && eyesId === 'happy') {
      EYES.happy(c, 0, g.EY, e * 1.5, s2);
    } else {
      for (var i = 0; i < 2; i++) {
        var side = i ? 1 : -1, x = side * g.EX;
        s2.side = side;
        if (eyesId === 'ouch') eyeOuch(c, x, g.EY, e, side);
        else if (eyesId === 'xx') eyeX(c, x, g.EY, e);
        else if (closed) eyeClosed(c, x, g.EY, e);
        else if (bAmt > 0.02) {
          c.save(); c.translate(x, g.EY); c.scale(1, 1 - bAmt); c.translate(-x, -g.EY);
          EYES[eyesId](c, x, g.EY, e, s2);
          c.restore();
        } else EYES[eyesId](c, x, g.EY, e, s2);
      }
    }
    MOUTHS[st.mouth](c, 0, g.MY, e, s2);
    if (FACE_ACC[L.acc]) FACE_ACC[L.acc](c, e, g);
    HALO = null;
    c.restore();
    J.ftex.needsUpdate = true;
  }

  /* ---------- общие геометрии/материалы для желейки ---------- */
  var BLOB_G = null, BUB_G = null, BUB_M = null, FLAME_M = null, PLANE_G = null;
  function shared() {
    if (BLOB_G) return;
    BLOB_G = keep(new THREE.PlaneGeometry(1, 1)); BLOB_G.rotateX(-PI / 2);
    BUB_G = keep(new THREE.IcosahedronGeometry(1, 1));
    BUB_M = keep(new THREE.MeshBasicMaterial({ color: C('#FFFFFF'), transparent: true, opacity: 0.75, depthWrite: false }));
    FLAME_M = keep(new THREE.MeshBasicMaterial({ color: C('#FFB627'), toneMapped: false }));
    // мультяшный блик как в 2D: «фасолина» + точка
    var c = cnv(128, 64), x = c.getContext('2d');
    x.fillStyle = '#FFFFFF';
    x.beginPath(); x.ellipse(50, 32, 42, 17, 0, 0, TAU); x.fill();
    x.beginPath(); x.arc(110, 31, 8, 0, TAU); x.fill();
    var t = new THREE.CanvasTexture(c);
    HL_G = keep(new THREE.PlaneGeometry(1, 0.5));
    HL_M = keep(new THREE.MeshBasicMaterial({ map: keep(t), transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false, fog: true }));
  }
  var HL_G = null, HL_M = null, LIGHT = new V3(-0.42, 1, 0.5).normalize();
  var _hv = new V3(), _hc = new V3(), _hl = new V3(), _hx = new V3(), _hy = new V3(), _hm = new THREE.Matrix4(), _UP = new V3(0, 1, 0);

  function wobInject(U, fresnel) {
    return function (sh) {
      sh.uniforms.uWob = U.uWob; sh.uniforms.uWobT = U.uWobT; sh.uniforms.uWobH = U.uWobH;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + WOB_GLSL)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = jwob(transformed, normal);');
      if (fresnel) {
        sh.fragmentShader = sh.fragmentShader.replace('#include <output_fragment>', [
          'float jFr = 1.0 - abs(dot(normalize(vViewPosition), normal));',
          'jFr = jFr * jFr;',
          'diffuseColor.a = mix(diffuseColor.a, 1.0, jFr * 0.92);',
          'outgoingLight = mix(outgoingLight, outgoingLight * mix(vec3(0.72), diffuseColor.rgb, 0.35), jFr * 0.7);',
          // свет собирается внизу напротив лампы, цвет сочнее
          'float jG = smoothstep(0.05, 0.95, dot(normal, vec3(0.48, -0.62, 0.62)));',
          'outgoingLight += (diffuseColor.rgb * 0.75 + vec3(0.25, 0.22, 0.14)) * jG * 0.34;',
          'outgoingLight = max(vec3(0.0), mix(vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114))), outgoingLight, 1.16));',
          // «окно» в мармеладе: дешёвая замена карты окружения
          'vec3 jR = reflect(-normalize(vViewPosition), normal);',
          'float jW = smoothstep(0.30, 0.42, jR.y) * (1.0 - smoothstep(0.72, 0.84, jR.y)) * (1.0 - smoothstep(0.30, 0.46, abs(jR.x + 0.12)));',
          'outgoingLight += vec3(1.0, 0.96, 0.88) * jW * (0.10 + 0.25 * jFr);',
          'diffuseColor.a = min(1.0, diffuseColor.a + jW * 0.12);',
          '#include <output_fragment>'].join('\n'));
      }
    };
  }

  var SPAWN_D = 0.62, CELEB_D = 0.85, BLINK_D = 0.15;
  var OPEN3 = { smile: 1, grin: 1, beam: 1, o: 1 };
  var _v = new V3(), _w = new V3();

  function Jelly3(look, o) {
    o = o || {};
    shared();
    var r = this.r = o.r || 1;
    this.group = new THREE.Group(); this.group.name = 'jelly'; this.group.userData.jelly = this;
    this.root = new THREE.Group(); this.group.add(this.root);
    this.yawG = new THREE.Group(); this.root.add(this.yawG);
    this.deform = new THREE.Group(); this.deform.matrixAutoUpdate = false; this.yawG.add(this.deform);
    this.hatPivot = new THREE.Group(); this.yawG.add(this.hatPivot);
    this.hatG = new THREE.Group(); this.hatPivot.add(this.hatG);
    var U = this.U = { uWob: { value: 0 }, uWobT: { value: Math.random() * 10 }, uWobH: { value: 2 * r } };

    this.mOuter = lit({ vertexColors: true, transparent: true, opacity: 0.72, roughness: 0.16, metalness: 0,
      clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.9 });
    this.mOuter.onBeforeCompile = wobInject(U, true);
    this.mInner = lit({ vertexColors: true, side: THREE.BackSide, roughness: 0.6, metalness: 0, emissiveIntensity: 0.3, envMapIntensity: 0.3 });
    this.mInner.onBeforeCompile = wobInject(U, false);
    this.mLine = makeOutlineMat(0.055 * r, PLUM, U);
    this.fcan = cnv(FACE_PX, FACE_PX); this.fctx = this.fcan.getContext('2d', { willReadFrequently: true }); // холст в памяти: копия «видеокарта → видеокарта» останавливала кадр
    this.ftex = ctex(this.fcan); this.ftex.generateMipmaps = false; this.ftex.minFilter = THREE.LinearFilter;
    this.mFace = new THREE.MeshBasicMaterial({ map: this.ftex, transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.mFace.onBeforeCompile = wobInject(U, false);

    this.outer = new THREE.Mesh(undefined, this.mOuter); this.outer.castShadow = true; this.outer.name = 'body';
    this.inner = new THREE.Mesh(undefined, this.mInner); this.inner.scale.set(0.955, 0.965, 0.955);
    this.line = new THREE.Mesh(undefined, this.mLine);
    this.face = new THREE.Mesh(undefined, this.mFace); this.face.renderOrder = 2;
    this.filling = new THREE.Mesh(undefined, vcMat()); this.filling.visible = false;
    this.bubbles = new THREE.InstancedMesh(BUB_G, BUB_M, 3); this.bubbles.frustumCulled = false; this.bubbles.renderOrder = -1;
    this.accM = new THREE.Mesh(undefined, vcMat()); this.accM.castShadow = true; this.accM.visible = false;
    this.accL = new THREE.Mesh(undefined, olMat(0.03 * r)); this.accM.add(this.accL);
    this.deform.add(this.inner, this.filling, this.bubbles, this.outer, this.line, this.face, this.accM);

    this.hl = new THREE.Mesh(HL_G, HL_M); this.hl.renderOrder = 3; this.hl.frustumCulled = false;
    var self = this;
    this.hl.onBeforeRender = function (rd, sc, cam) { self._placeHL(cam); };
    this.yawG.add(this.hl);

    this.mBlob = new THREE.MeshBasicMaterial({ map: blobTex(), color: C('#FFFFFF'), transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false });
    this.blob = new THREE.Mesh(BLOB_G, this.mBlob); this.blob.renderOrder = -2;
    this.group.add(this.blob);

    // состояние
    this.t = Math.random() * 100; this._init = false;
    this.pvx = this.pvy = this.pvz = 0; this.wasG = true;
    this.faceA = o.facing || 0; this.faceT = this.faceA;
    this.sq = 0; this.sqv = 0; this.lx = 0; this.lz = 0; this.lxv = 0; this.lzv = 0;
    this.hax = 0; this.haz = 0; this.haxv = 0; this.hazv = 0; this.hy = 0; this.hyv = 0;
    this.tw = 0; this.twv = 0; this.wob = 0; this.spin = Math.random() * 6;
    this.blinkT = 0.6 + Math.random() * 3; this.blink = 0;
    this.ouch = 0; this.ouchKind = 1; this.squint = 0; this.mouthOpen = 0; this.stepPh = 0;
    this.gx = 0; this.gy = 0; this._look = null; this.glanceT = 1 + Math.random() * 3; this.glx = 0; this.gly = 0;
    this.spawnT = -1; this.celebT = -1; this.celebDir = 1;
    this.ground = 0; this.faceKey = ''; this.faceAge = 1;
    this._st = { lx: 0, ly: 0, side: 1, pal: null, t: 0, rim: false, open: 0 };
    this._g = { EX: 0, EY: 0, MY: 0, lw: 2, A: 1, cyc: false, pal: null };
    this._fs = { eyes: 'big', mouth: 'smile', lx: 0, ly: 0, blink: 0, open: 0 };
    this.look = null;
    this.setLook(look);
  }
  var J3 = Jelly3.prototype;

  J3.setLook = function (look) {
    var L = validate(look), prev = this.look, r = this.r;
    this.look = L;
    var info = this.info = shapeInfo(L.shape);
    this.pal = palette(flavorColor(L.flavor));
    this.height = info.H * r;
    this.U.uWobH.value = info.H * r;
    var bodyCh = !prev || prev.shape !== L.shape || prev.flavor !== L.flavor || (prev.filling === 'layers') !== (L.filling === 'layers');
    if (bodyCh) {
      var g = bodyGeom(info, L, r);
      this.outer.geometry = g; this.inner.geometry = g; this.line.geometry = g;
      this.face.geometry = facePatch(info, r);
    }
    this.mInner.emissive = C(this.pal.base);
    if (!prev || prev.shape !== L.shape || prev.filling !== L.filling) {
      var fg = fillGeom(info, L.filling, r);
      this.filling.visible = !!fg; if (fg) this.filling.geometry = fg;
      this._bub = [];
      var R = rng(hashStr(L.shape + L.flavor));
      for (var i = 0; i < 3; i++) this._bub.push({ x: (R() * 2 - 1) * 0.35, z: -0.1 - R() * 0.25, s: 0.04 + R() * 0.035, sp: 0.08 + R() * 0.08, ph: R() });
    }
    if (!prev || prev.shape !== L.shape || prev.acc !== L.acc) {
      var ag = accGeom(info, L.acc, r);
      this.accM.visible = !!ag; if (ag) { this.accM.geometry = ag; this.accL.geometry = ag; }
    }
    if (!prev || prev.hat !== L.hat || prev.shape !== L.shape) this._buildHat();
    this.faceKey = '';
    if (prev) {
      var ch = false;
      for (var k in L) if (L[k] !== prev[k]) ch = true;
      if (ch) { this.sqv = Math.max(this.sqv, 3.2); this.hyv += 3; this.wob += 0.03 * r; }
    }
  };
  var HAT_K = 1.3;
  // Полые шапки надеваются до той высоты, где голова становится шириной с их край: на плоской макушке не тонут,
  // на острой не балансируют. Остальные (вишенка, торт, цыплёнок) стоят сверху.
  var HAT_RIM = { chef: 0.38, crown: 0.42, cap: 0.5, cowboy: 0.4, beanie: 0.52, propeller: 0.46, pot: 0.5, eggshell: 0.47, santa: 0.5, wizard: 0.42, icecream: 0.4 };
  function dropAt(info, rho) {   // на сколько поверхность головы ниже макушки там, где её радиус = rho
    for (var i = 1; i <= PN; i++) if (info.rho[i] >= rho) {
      var a = info.rho[i - 1], k = (rho - a) / Math.max(1e-6, info.rho[i] - a);
      return Math.max(0, info.Ytop - (info.Y[i - 1] + (info.Y[i] - info.Y[i - 1]) * k));
    }
    return 0.5;
  }
  function hatSink(info, id, H) {
    var s = (info.d.hatS || 1) * HAT_K, was = H.sink * HAT_K + (info.d.sink || 0), rim = HAT_RIM[id];
    if (rim) return clamp(dropAt(info, rim * s * 0.92) + 0.03, 0.03, 0.4);
    return Math.min(was, dropAt(info, 0.3 * s) + 0.05);
  }
  J3._buildHat = function () {
    var hg = this.hatG;
    while (hg.children.length) hg.remove(hg.children[0]);
    this.hatSpin = this.hatFlame = null;
    var H = hatParts(this.look.hat);
    this.hatInfo = H;
    if (!H) return;
    var s = this.r * (this.info.d.hatS || 1) * HAT_K;
    hg.scale.set(s, s, s);
    hg.position.y = -hatSink(this.info, this.look.hat, H) * this.r;
    var m = new THREE.Mesh(H.main, vcShiny()); m.castShadow = true;
    m.add(new THREE.Mesh(H.main, olMat(0.035))); hg.add(m);
    if (H.spin) { var sp = new THREE.Mesh(H.spin, vcShiny()); sp.castShadow = true; sp.add(new THREE.Mesh(H.spin, olMat(0.025))); hg.add(sp); this.hatSpin = sp; }
    if (H.flame) { var fl = new THREE.Mesh(H.flame, FLAME_M); hg.add(fl); this.hatFlame = fl; }
  };

  // блик ставим туда, где нормаль смотрит между камерой и лампой (как настоящий, но рисованный)
  J3._placeHL = function (cam) {
    var r = this.r, info = this.info, d = info.d, H = info.H;
    this.yawG.updateMatrixWorld();
    _hv.setFromMatrixPosition(cam.matrixWorld); this.yawG.worldToLocal(_hv);
    _hc.set(0, H * 0.55 * r, 0);
    _hv.sub(_hc).normalize();
    var yaw = this.yawG.rotation.y + this.root.rotation.y, ca = Math.cos(-yaw), sa = Math.sin(-yaw);
    _hl.set(LIGHT.x * ca + LIGHT.z * sa, LIGHT.y, -LIGHT.x * sa + LIGHT.z * ca);
    _hv.multiplyScalar(2.2).add(_hl).normalize();
    if (_hv.y < 0.1) { _hv.y = 0.1; _hv.normalize(); }
    if (_hv.y > 0.6) { var q = Math.sqrt((1 - 0.36) / Math.max(1e-6, _hv.x * _hv.x + _hv.z * _hv.z)); _hv.x *= q; _hv.z *= q; _hv.y = 0.6; }
    // луч из центра до поверхности тела (в покое)
    var lo = 0, hi = 3 * r, th = Math.atan2(_hv.z, _hv.x);
    for (var i = 0; i < 12; i++) {
      var m = (lo + hi) / 2, x = _hc.x + _hv.x * m, y = _hc.y + _hv.y * m, z = _hc.z + _hv.z * m;
      var Yn = y / r, rr = Yn > H || Yn < 0 ? 0 : rhoAt(info, Yn) * crossF(d, th, Yn) * r;
      if (Math.sqrt(x * x + (z / info.zs) * (z / info.zs)) < rr) lo = m; else hi = m;
    }
    var t = lo + 0.06 * r;
    _hx.set(_hc.x + _hv.x * t, _hc.y + _hv.y * t, _hc.z + _hv.z * t).applyMatrix4(this.deform.matrix);
    this.hl.position.copy(_hx);
    _hx.crossVectors(_UP, _hv); if (_hx.lengthSq() < 1e-4) _hx.set(1, 0, 0); _hx.normalize();
    _hy.crossVectors(_hv, _hx);
    _hm.makeBasis(_hx, _hy, _hv);
    this.hl.quaternion.setFromRotationMatrix(_hm);
    this.hl.rotateZ(0.75);
    var s = 0.5 * r * (d.fs || 1);
    this.hl.scale.set(s * (1 + this.sq * 0.4), s * (1 - this.sq * 0.4), 1);
    this.hl.updateMatrixWorld();
  };

  J3.squash = function (a) {
    a = clamp(+a || 0, 0, 1);
    this.sqv = Math.max(this.sqv, a * 7.5);
    this.wob += a * 0.05 * this.r;
    this.hyv -= a * 2; this.haxv += (Math.random() - 0.5) * a * 6; this.hazv += (Math.random() - 0.5) * a * 6;
    if (a >= 0.55) this.squint = Math.max(this.squint, 0.18 + a * 0.3);
  };
  J3.poke = function (dx, dz, p) {
    dx = +dx || 0; dz = +dz || 0;
    var l = Math.sqrt(dx * dx + dz * dz);
    if (l < 1e-6) { var a = Math.random() * TAU; dx = Math.cos(a); dz = Math.sin(a); } else { dx /= l; dz /= l; }
    p = clamp(+p || 0, 0, 1);
    this.lxv += dx * p * 4.2; this.lzv += dz * p * 4.2;
    this.sqv += p * 2;
    this.wob += p * 0.05 * this.r;
    this.haxv -= dx * p * 9; this.hazv += dz * p * 9;
    if (p >= 0.6) {
      if (this.ouch <= 0) this.ouchKind = p >= 0.85 ? 2 : 1;
      this.ouch = Math.max(this.ouch, 0.42 + (p - 0.6) * 0.4);
    } else if (p > 0.3) this.squint = Math.max(this.squint, 0.12 + p * 0.25);
  };
  // смешной удар: трясётся, крутится, шапка подпрыгивает, глаза-крестики
  J3.hit = function (k, dx, dz) {
    k = clamp(k == null ? 1 : +k, 0, 1);
    this.poke(dx, dz, Math.max(k, 0.6));
    this.wob += 0.09 * k * this.r;
    this.twv += (Math.random() < 0.5 ? -1 : 1) * (8 + 12 * k);
    this.sqv += 3.5 * k;
    this.hyv += 4 + 5 * k;
    this.ouchKind = k >= 0.7 ? 2 : 1;
    this.ouch = Math.max(this.ouch, 0.5 + 0.35 * k);
  };
  J3.lookAt = function (v) {
    if (!v) { this._look = null; return; }
    this._look = (this._look || new V3()).set(v.x, v.y, v.z);
  };
  J3.spawn = function () { this.spawnT = 0; this.celebT = -1; this.sq = 0; this.sqv = 0; this.blink = 0; this.ouch = 0; this.squint = 0; };
  J3.celebrate = function () { if (this.spawnT >= 0) return; this.celebT = 0; this.celebDir = Math.random() < 0.5 ? -1 : 1; };
  Object.defineProperty(J3, 'spawning', { get: function () { return this.spawnT >= 0; } });
  Object.defineProperty(J3, 'celebrating', { get: function () { return this.celebT >= 0; } });
  J3.top = function (out) {
    out = out || new V3();
    var hh = this.hatInfo ? this.hatInfo.h * (this.info.d.hatS || 1) * HAT_K : 0;
    out.set(0, (this.info.H * (1 - this.sq * 0.5) + hh) * this.r + 0.25 * this.r + this.root.position.y, 0);
    return out.add(this.group.position);
  };

  // Игра переставила желейку далеко (вернула на поле, развела по местам) — показываем короткий перелёт, а не скачок.
  // Тело уже на новом месте, летит только картинка.
  J3._glide = function (dt, vx, vy, vz) {
    var g = this.group.position, L = this._gl || (this._gl = { on: false, x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0, t: 0, d: 0, up: 0 }), r = this.r;
    if (this._init && dt > 0) {
      var dx = g.x - L.x, dy = g.y - L.y, dz = g.z - L.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var v = Math.max(Math.sqrt(vx * vx + vy * vy + vz * vz), Math.sqrt(this.pvx * this.pvx + this.pvy * this.pvy + this.pvz * this.pvz));
      if (dist > v * dt * 2 + 0.75 * r && isFinite(dist)) {
        if (L.hid || g.y - L.y > 7 * r && L.y < -4 * r) L.on = false;   // возвращается из-под стола: там её не видно, просто появится
        else { L.sx = L.on ? L.vx : L.x; L.sy = L.on ? L.vy : L.y; L.sz = L.on ? L.vz : L.z; L.on = true; L.t = 0; L.d = clamp(dist / (42 * r), 0.14, 0.6); L.up = Math.min(2.6 * r, dist * 0.2); if (dist > 3 * r) this.spawnT = -1; }
      }
    }
    L.x = g.x; L.y = g.y; L.z = g.z; L.hid = !this.group.visible;   // была спрятана — просто появится на новом месте
    if (!L.on) return;
    L.t += dt;
    var u = L.t / L.d;
    if (u >= 1) { L.on = false; return; }
    var e = smooth01(u);
    g.set(L.sx + (g.x - L.sx) * e, L.sy + (g.y - L.sy) * e + Math.sin(u * PI) * L.up, L.sz + (g.z - L.sz) * e);
    L.vx = g.x; L.vy = g.y; L.vz = g.z;
  };

  J3.update = function (dt, s) {
    s = s || {};
    dt = dt > 0 ? (dt > 0.05 ? 0.05 : dt) : 0;
    var r = this.r, i, vx, vy, vz, grounded, ground;
    if (s.body) {
      var b = s.body;
      this.group.position.set(b.x, b.y - b.r, b.z);
      vx = b.vx; vy = b.vy; vz = b.vz; grounded = !!b.grounded; ground = b.groundY;
      if (s.facing == null && b.facing != null) s = { facing: b.facing, ground: s.ground };
    } else {
      if (s.x != null) this.group.position.set(+s.x || 0, +s.y || 0, +s.z || 0);
      vx = +s.vx || 0; vy = +s.vy || 0; vz = +s.vz || 0;
      grounded = s.grounded == null ? true : !!s.grounded;
      ground = s.ground !== undefined ? s.ground : (grounded ? this.group.position.y : this.ground);
    }
    if (s.ground !== undefined) ground = s.ground;
    this._glide(dt, vx, vy, vz);
    var hs = Math.sqrt(vx * vx + vz * vz);
    if (!this._init) { this._init = true; this.pvx = vx; this.pvy = vy; this.pvz = vz; this.wasG = grounded; }
    if (s.facing != null && isFinite(s.facing)) this.faceT = +s.facing;
    else if (hs > 0.8 * r) this.faceT = Math.atan2(vx, vz);
    this.faceA += angDiff(this.faceT, this.faceA) * Math.min(1, dt * 11);

    var dvx = vx - this.pvx, dvy = vy - this.pvy, dvz = vz - this.pvz;
    var landed = grounded && !this.wasG;
    if (landed && this.pvy < -3 * r) this.squash(clamp((-this.pvy - 2 * r) / (16 * r), 0.15, 1));
    if (!grounded && this.wasG && vy > 3 * r) { this.sqv -= 4.4; this.wob += 0.02 * r; }
    if (Math.abs(dvx) + Math.abs(dvz) < 40 * r) { this.lxv -= dvx / r * 0.05; this.lzv -= dvz / r * 0.05; }
    this.pvx = vx; this.pvy = vy; this.pvz = vz; this.wasG = grounded;
    this.ground = ground;

    this.t += dt;
    this.U.uWobT.value += dt;
    this.blinkT -= dt; this.blink -= dt;
    if (this.blinkT <= 0) { this.blink = BLINK_D; this.blinkT = Math.random() < 0.2 ? 0.3 : 2 + Math.random() * 3; }
    if (this.ouch > 0) this.ouch -= dt;
    if (this.squint > 0) this.squint -= dt;
    this.spin += dt * (7 + Math.abs(vy) * 0.8 + hs * 0.6);

    // взгляд (lx вправо по лицу, ly вниз)
    var still = grounded && hs < 0.6 * r, tgx, tgy;
    if (this._look) {
      _v.copy(this._look).sub(this.group.position); _v.y -= this.info.faceY * r;
      var a = -(this.faceA), ca = Math.cos(a), sa = Math.sin(a);
      var lxw = _v.x * ca + _v.z * sa, lzw = -_v.x * sa + _v.z * ca;
      var dd = _v.length() || 1, em = Math.min(1, dd / (r * 2.2));
      tgx = lxw / dd * em * 1.3; tgy = -_v.y / dd * em * 1.2;
      if (lzw < 0) tgx = tgx < 0 ? -1 : 1;
    } else {
      tgx = 0; tgy = -vy / (14 * r);
      if (still) {
        this.glanceT -= dt;
        if (this.glanceT <= 0) {
          this.glanceT = 1.2 + Math.random() * 3;
          if (Math.random() < 0.6) { this.glx = Math.random() * 1.6 - 0.8; this.gly = Math.random() * 0.9 - 0.55; } else { this.glx = 0; this.gly = 0; }
        }
        tgx += this.glx; tgy += this.gly;
      } else { this.glx = this.gly = 0; }
    }
    tgx = clamp(tgx, -1, 1); tgy = clamp(tgy, -1, 1);
    var gk = Math.min(1, dt * 16);
    this.gx += (tgx - this.gx) * gk; this.gy += (tgy - this.gy) * gk;

    var mo = grounded ? 0 : (vy > 0 ? 1 : 0.45);
    if (this.celebT >= 0) mo = 1;
    this.mouthOpen += (mo - this.mouthOpen) * Math.min(1, dt * 16);

    // цели пружин
    var sqT, run = Math.min(1, hs / (6 * r));
    var ltx = clamp(-vx / r * 0.016, -0.24, 0.24), ltz = clamp(-vz / r * 0.016, -0.24, 0.24);
    if (grounded) {
      sqT = Math.sin(this.t * 2.3) * 0.032 * (1 - run) + Math.sin(this.t * 15) * 0.045 * run;
      if (still) { ltx += Math.sin(this.t * 1.15) * 0.03; ltz += Math.sin(this.t * 0.9 + 1) * 0.02; }
      if (run > 0.15) {
        this.stepPh += dt * (4.5 + 6 * run);
        if (this.stepPh >= 1) {
          this.stepPh -= 1; this.sqv += 1.5 * run;
          this.wob += 0.012 * run * r;
          this.haxv += (Math.random() - 0.5) * 2.5 * run; this.hazv += (Math.random() - 0.5) * 2.5 * run;
        }
      } else this.stepPh = 0.5;
    } else {
      sqT = vy > 0 ? -Math.min(0.27, vy / (45 * r)) : -Math.min(0.14, -vy / (80 * r));
    }
    // появление и радость
    var spX = 1, spY = 1, hatK = 1, hop = 0, rot = 0;
    if (this.spawnT >= 0) {
      this.spawnT += dt;
      var sk = clamp(this.spawnT / SPAWN_D, 0, 1);
      spY = 0.08 + 0.92 * (1 - Math.exp(-6 * sk) * Math.cos(10 * sk));
      spX = 1 + (1 - spY) * 0.9;
      hatK = backOut(clamp((sk - 0.3) / 0.45, 0, 1));
      if (this.spawnT >= SPAWN_D) { this.spawnT = -1; this.sqv += 1.2; this.wob += 0.03 * r; }
    }
    if (this.celebT >= 0) {
      var c0 = this.celebT / CELEB_D;
      this.celebT += dt;
      var c1 = this.celebT / CELEB_D;
      if (c1 < 0.16) sqT = 0.3; else if (c1 < 0.8) sqT = -0.22;
      if (c0 < 0.16 && c1 >= 0.16) { this.sqv -= 4; this.hyv += 3; }
      if (c0 < 0.8 && c1 >= 0.8) this.squash(0.5);
      if (c1 >= 1) this.celebT = -1;
      else if (c1 >= 0.16 && c1 < 0.8) {
        var u = (c1 - 0.16) / 0.64;
        hop = Math.sin(u * PI) * r * 1.3;
        rot = this.celebDir * TAU * (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));
      }
    }

    // пружины (фиксированный шаг)
    var n = Math.min(6, Math.ceil(dt * 120 - 1e-6)), h = n ? dt / n : 0;
    for (var k = 0; k < n; k++) {
      this.sqv += (-170 * (this.sq - sqT) - 6.2 * this.sqv) * h;
      this.sq += this.sqv * h;
      if (this.sq > 0.5) { this.sq = 0.5; if (this.sqv > 0) this.sqv = 0; }
      if (this.sq < -0.32) { this.sq = -0.32; if (this.sqv < 0) this.sqv = 0; }
      this.lxv += (-110 * (this.lx - ltx) - 4.6 * this.lxv) * h;
      this.lzv += (-110 * (this.lz - ltz) - 4.6 * this.lzv) * h;
      this.lx = clamp(this.lx + this.lxv * h, -0.5, 0.5);
      this.lz = clamp(this.lz + this.lzv * h, -0.5, 0.5);
      this.twv += (-120 * this.tw - 5 * this.twv) * h; this.tw += this.twv * h;
      this.hyv += (-200 * this.hy - 7 * this.hyv) * h; this.hy += this.hyv * h;
      if (this.hy < -0.08) { this.hy = -0.08; if (this.hyv < 0) this.hyv = 0; }
    }
    this.wob = Math.min(this.wob, 0.16 * r) * Math.exp(-dt * 3.2);
    this.U.uWob.value = this.wob;

    // сборка: поворот, сдвиг-наклон, сплющивание
    var yaw = this.faceA + this.tw * 0.35 + rot;
    this.yawG.rotation.y = yaw;
    var cy = Math.cos(yaw), sy0 = Math.sin(yaw);
    var llx = this.lx * cy - this.lz * sy0, llz = this.lx * sy0 + this.lz * cy;
    var sq = this.sq, syy = 1 - sq, sxx = 1 + sq * 0.7, kx = llx * 0.5, kz = llz * 0.5;
    this.deform.matrix.set(sxx, kx, 0, 0, 0, syy, 0, 0, 0, kz, sxx, 0, 0, 0, 0, 1);
    this.deform.matrixWorldNeedsUpdate = true;
    this.root.position.y = hop;
    this.root.scale.set(spX, spY, spX);

    // шапка: сидит на макушке, качается с запаздыванием
    var topY = this.info.Ytop * r;
    this.hatPivot.position.set(kx * topY, syy * topY + this.hy * r, kz * topY);
    var tX = -Math.atan(kx * 1.3), tZ = Math.atan(kz * 1.3);
    for (k = 0; k < n; k++) {
      this.haxv += (-240 * (this.hax - tX) - 8 * this.haxv) * h; this.hax = clamp(this.hax + this.haxv * h, -1.1, 1.1);
      this.hazv += (-240 * (this.haz - tZ) - 8 * this.hazv) * h; this.haz = clamp(this.haz + this.hazv * h, -1.1, 1.1);
    }
    this.hatPivot.rotation.set(this.haz, 0, this.hax);
    var hk = hatK / spY;
    this.hatPivot.scale.set(hatK / spX, hk, hatK / spX);
    if (this.hatSpin) this.hatSpin.rotation.y = this.spin;
    if (this.hatFlame) { var f = 1 + Math.sin(this.t * 17) * 0.12 + Math.sin(this.t * 29) * 0.08; this.hatFlame.scale.set(1 / f, f, 1 / f); this.hatFlame.rotation.z = -this.hax * 0.5; }

    // пузырьки внутри
    var bb = this._bub, Hh = this.info.H;
    for (i = 0; i < bb.length; i++) {
      var B = bb[i], fr = (this.t * B.sp + B.ph) % 1, yy = (0.25 + fr * (Hh - 0.6)) * r;
      var rr = rhoAt(this.info, yy / r) * 0.8;
      var bs = B.s * r * Math.sin(fr * PI);
      _M.makeScale(bs, bs, bs).setPosition(clamp(B.x + Math.sin(this.t * 2 + B.ph * 6) * 0.04, -rr, rr) * r, yy, B.z * rr * r);
      this.bubbles.setMatrixAt(i, _M);
    }
    this.bubbles.instanceMatrix.needsUpdate = true;

    // мягкая тень на земле
    if (ground == null || !isFinite(ground)) this.blob.visible = false;
    else {
      var hgt = this.group.position.y + hop - ground;
      var kk = clamp(1 - hgt / (6 * r), 0.2, 1);
      this.blob.visible = hgt > -0.5 * r;
      this.blob.position.set(0, ground - this.group.position.y + 0.02 * r, 0);
      var bw = this.info.wmax * 2.5 * r * (1 + sq * 0.7) * kk * spX;
      this.blob.scale.set(bw, 1, bw * Math.max(0.75, this.info.zs));
      this.mBlob.opacity = 0.34 * kk * (this.spawnT >= 0 ? clamp(this.spawnT / 0.1, 0, 1) : 1);
    }

    // лицо
    var fs = this._fs, celeb = this.celebT >= 0, spawning = this.spawnT >= 0;
    var eyes = EYES[this.look.eyes] ? this.look.eyes : 'big';
    if (this.ouch > 0) eyes = this.ouchKind === 2 ? 'xx' : 'ouch';
    else if (this.squint > 0) eyes = 'ouch';
    else if (celeb) eyes = 'happy';
    var special = eyes === 'happy' || eyes === 'ouch' || eyes === 'xx';
    var bAmt = special ? 0 : (spawning ? (this.spawnT / SPAWN_D < 0.5 ? 1 : 0) : (this.blink > 0 ? Math.sin(PI * clamp(1 - this.blink / BLINK_D, 0, 1)) : 0));
    var open = spawning ? clamp(this.spawnT / SPAWN_D * 2 - 0.6, 0, 0.8) : this.mouthOpen;
    var mouth = MOUTHS[this.look.mouth] ? this.look.mouth : 'smile';
    if (this.ouch > 0) mouth = 'ouch';
    else if (celeb && !OPEN3[mouth]) mouth = 'smile';
    else if (open > 0.45 && !OPEN3[mouth]) mouth = 'o';
    fs.eyes = eyes; fs.mouth = mouth;
    fs.lx = Math.round(clamp(this.gx * 1.25, -1.25, 1.25) * 5) / 5;
    fs.ly = Math.round(clamp(this.gy * 1.2, -1.2, 1.2) * 5) / 5;
    fs.blink = Math.round(bAmt * 5) / 5; fs.open = Math.round(open * 5) / 5;
    var anim = eyes === 'stars' || eyes === 'hearts' || eyes === 'spiral';
    var key = eyes + mouth + fs.lx + '|' + fs.ly + '|' + fs.blink + '|' + fs.open;
    this.faceAge += dt;
    // лица — самая дорогая мелочь: каждая перерисовка заливает текстуру. Не больше одной за кадр на всех,
    // взгляд обновляется реже, моргание, удар и рот — сразу, как дойдёт очередь.
    var big = eyes + mouth + fs.blink + '|' + fs.open;
    if (this.faceKey === '') { this.faceKey = key; this.faceBig = big; this.faceAge = 0; paintFace(this, fs); }
    else if ((key !== this.faceKey && (this.faceAge > 0.12 || (big !== this.faceBig && this.faceAge > 0.03))) || (anim && this.faceAge > 0.14)) {
      if (faceSlot(this)) { this.faceKey = key; this.faceBig = big; this.faceAge = 0; paintFace(this, fs); }
    } else if (key === this.faceKey && !anim) faceDrop(this);
  };
  var _M = new THREE.Matrix4();

  J3.dispose = function () {
    if (this.group.parent) this.group.parent.remove(this.group);
    faceDrop(this);
    this.mOuter.dispose(); this.mInner.dispose(); this.mLine.dispose(); this.mFace.dispose(); this.mBlob.dispose();
    this.ftex.dispose(); this.bubbles.dispose();
  };

  /* ======================= ФИЗИКА ======================= */
  function body(o) {
    o = o || {};
    return { x: o.x || 0, y: o.y == null ? (o.r || 1) : o.y, z: o.z || 0, vx: 0, vy: 0, vz: 0, r: o.r || 1, mass: o.mass || 1,
      bounce: o.bounce == null ? 0.15 : o.bounce, grounded: false, groundY: 0, landSpeed: 0, facing: o.facing || 0,
      off: false, tag: o.tag, _coy: 0, _buf: 0 };
  }
  var DEF_GROUND = function () { return 0; };
  function step(bodies, dt, o) {
    o = o || {};
    dt = Math.min(Math.max(dt || 0, 0), 0.05);
    var g = o.gravity == null ? -32 : o.gravity, gAt = o.groundAt || DEF_GROUND, solids = o.solids || null, bd = o.bounds;
    var n = Math.max(1, Math.min(8, Math.ceil(dt * 120 - 1e-6))), h = dt / n, i, j, b, s;
    for (i = 0; i < bodies.length; i++) { bodies[i].landSpeed = 0; }
    function moveOne(b) {
      var wasG = b.grounded;
      b.vy += g * h;
      var px = b.x, pz = b.z, py0 = b.y;
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      b.grounded = false;
      // земля
      var gy = gAt(b.x, b.z);
      if (gy != null) {
        var bottom = b.y - b.r;
        if (bottom < gy) {
          if (bottom > gy - b.r * 0.9 || wasG && bottom > gy - b.r * 1.2) {
            b.y = gy + b.r;
            if (b.vy < 0) {
              var sp = -b.vy;
              if (!wasG && sp > 2) { b.landSpeed = Math.max(b.landSpeed, sp); if (o.onLand) o.onLand(b, sp); }
              b.vy = sp > 6 ? sp * b.bounce : 0;
            }
            b.grounded = b.vy <= 0.01; b.groundY = gy;
          } else { // ступенька слишком высокая — это стена
            b.x = px; b.z = pz; b.vx *= -0.2; b.vz *= -0.2;
            // её втолкнули в склон, и позади тоже склон: поднимаем наверх, а не даём провалиться
            var gp = gAt(px, pz);
            if (gp != null && b.y - b.r < gp - b.r * 0.9) { b.y = Math.min(gp + b.r, b.y + 14 * h); if (b.vy < 0) b.vy = 0; }
          }
        } else if (wasG && b.vy <= 0 && bottom - gy < 0.12 * b.r) { b.y = gy + b.r; b.grounded = true; b.vy = 0; b.groundY = gy; } // липнет к спуску
        else b.groundY = gy;
      } else b.groundY = null;
      // коробки
      b._px = px; b._py = py0; b._pz = pz;
      if (solids) boxes(b, wasG);
      inside(b);
    }
    function inside(b) {
      if (!bd) return;
      if (bd.minX != null && b.x - b.r < bd.minX) { b.x = bd.minX + b.r; if (b.vx < 0) b.vx *= -0.3; }
      if (bd.maxX != null && b.x + b.r > bd.maxX) { b.x = bd.maxX - b.r; if (b.vx > 0) b.vx *= -0.3; }
      if (bd.minZ != null && b.z - b.r < bd.minZ) { b.z = bd.minZ + b.r; if (b.vz < 0) b.vz *= -0.3; }
      if (bd.maxZ != null && b.z + b.r > bd.maxZ) { b.z = bd.maxZ - b.r; if (b.vz > 0) b.vz *= -0.3; }
    }
    function boxes(b, wasG) {
      for (var j = 0; j < solids.length; j++) {
        var s = solids[j];
        var cx = clamp(b.x, s.min.x, s.max.x), cy = clamp(b.y, s.min.y, s.max.y), cz = clamp(b.z, s.min.z, s.max.z);
        var dx = b.x - cx, dy = b.y - cy, dz = b.z - cz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= b.r * b.r) continue;
        var d = Math.sqrt(d2), nx, ny, nz, pen;
        if (d > 1e-6) { nx = dx / d; ny = dy / d; nz = dz / d; pen = b.r - d; }
        else { // центр внутри коробки — выталкиваем туда, откуда пришла (иначе вылетит с другой стороны), а не вышло — по кратчайшей оси
          var ex = [b.x - s.min.x, s.max.x - b.x, b.y - s.min.y, s.max.y - b.y, b.z - s.min.z, s.max.z - b.z], m = 0;
          var from = [b._px <= s.min.x, b._px >= s.max.x, b._py <= s.min.y, b._py >= s.max.y, b._pz <= s.min.z, b._pz >= s.max.z], hasFrom = from.indexOf(true) >= 0;
          if (hasFrom) m = from.indexOf(true);
          for (var q = 0; q < 6; q++) if (ex[q] < ex[m] && (!hasFrom || from[q])) m = q;
          nx = m === 0 ? -1 : m === 1 ? 1 : 0; ny = m === 2 ? -1 : m === 3 ? 1 : 0; nz = m === 4 ? -1 : m === 5 ? 1 : 0;
          pen = ex[m] + b.r;
        }
        b.x += nx * pen; b.y += ny * pen; b.z += nz * pen;
        var vn = b.vx * nx + b.vy * ny + b.vz * nz;
        if (vn < 0) {
          var rest = (ny > 0.6 && -vn < 6) ? 0 : b.bounce;
          if (ny > 0.6 && !wasG && -vn > 2) { b.landSpeed = Math.max(b.landSpeed, -vn); if (o.onLand) o.onLand(b, -vn); }
          b.vx -= (1 + rest) * vn * nx; b.vy -= (1 + rest) * vn * ny; b.vz -= (1 + rest) * vn * nz;
        }
        if (ny > 0.6) { b.grounded = true; b.groundY = s.max.y; }
      }
    }
    for (var it = 0; it < n; it++) {
      for (i = 0; i < bodies.length; i++) if (!bodies[i].off) moveOne(bodies[i]);
      // шары друг с другом
      for (i = 0; i < bodies.length; i++) {
        var a = bodies[i]; if (a.off || a.ghost) continue;
        for (j = i + 1; j < bodies.length; j++) {
          b = bodies[j]; if (b.off || b.ghost) continue;
          var ddx = b.x - a.x, ddy = b.y - a.y, ddz = b.z - a.z, rr = a.r + b.r, dd2 = ddx * ddx + ddy * ddy + ddz * ddz;
          if (dd2 >= rr * rr || dd2 < 1e-9) continue;
          var dl = Math.sqrt(dd2), ux = ddx / dl, uy = ddy / dl, uz = ddz / dl, pn = rr - dl;
          var ia = 1 / a.mass, ib = 1 / b.mass, sum = ia + ib;
          a.x -= ux * pn * ia / sum; a.y -= uy * pn * ia / sum; a.z -= uz * pn * ia / sum;
          b.x += ux * pn * ib / sum; b.y += uy * pn * ib / sum; b.z += uz * pn * ib / sum;
          var rv = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy + (b.vz - a.vz) * uz;
          if (rv < 0) {
            // мягкое касание не пружинит: иначе желейка, стоящая на другой, мелко дрожит
            var e2 = rv > -2.5 ? 0 : Math.max(a.bounce, b.bounce, 0.3), jm = -(1 + e2) * rv / sum;
            a.vx -= jm * ux * ia; a.vy -= jm * uy * ia; a.vz -= jm * uz * ia;
            b.vx += jm * ux * ib; b.vy += jm * uy * ib; b.vz += jm * uz * ib;
            if (o.onHit && jm > 0.5) o.onHit(a, b, jm);
          }
          if (uy < -0.6) { a.grounded = true; a.groundY = b.y + b.r; } // a стоит на b
          if (uy > 0.6) { b.grounded = true; b.groundY = a.y + a.r; }
          a._sh = b._sh = true;
        }
      }
      // соседи втолкнули в стенку — вытащить сразу, а не показывать кадр внутри неё
      for (i = 0; i < bodies.length; i++) { b = bodies[i]; if (!b._sh) continue; b._sh = false; if (solids) boxes(b, b.grounded); inside(b); }
    }
  }
  // Платформа «только сверху»: прыгая снизу, желейка огибает её спереди (сдвиг к камере), а не проходит сквозь доску.
  // st — где хранить сдвиг (st.pz), dep(pl) — полуглубина площадки. Возвращает z для картинки.
  function passZ(st, b, plats, dt, dep) {
    var want = 0;
    if (!b.grounded) for (var i = 0; i < plats.length; i++) {
      var pl = plats[i], foot = b.y - b.r;
      if (pl.gone > 0 || Math.abs(b.x - pl.x) > pl.hw + b.r) continue;
      if (foot < pl.y - 0.12 && b.y + b.r * 1.3 + (b.vy > 0 ? Math.min(2.4, b.vy * 0.16) : 0) > pl.y - 0.6) want = Math.max(want, dep(pl) + b.r);
    }
    st.pz = st.pz || 0;
    var dz = (want - st.pz) * (1 - Math.exp(-(want > st.pz ? 17 : 11) * dt)), mz = 26 * dt;
    st.pz += clamp(dz, -mz, mz);
    return st.pz < 0.01 ? (st.pz = 0) : st.pz;
  }
  function move(b, inp, camYaw, o) {
    o = o || {};
    inp = inp || {};
    var dt = o.dt || 1 / 60, speed = o.speed || 7, acc = o.accel || 60, air = o.airAccel || 30;
    // пульт и клавиатура шлют y > 0 = «вниз на экране»; здесь y — «вверх», поэтому знак меняем
    var x = clamp(+inp.x || 0, -1, 1), y = -clamp(+inp.y || 0, -1, 1), l = Math.sqrt(x * x + y * y);
    if (l > 1) { x /= l; y /= l; l = 1; }
    var cy = Math.cos(camYaw || 0), sy = Math.sin(camYaw || 0);
    // экран вправо → (cos, 0, -sin); экран вверх (от камеры) → (-sin, 0, -cos)
    var wx = x * cy - y * sy, wz = -x * sy - y * cy;
    // отлетает после удара — несёт по инерции, а не встаёт как вкопанная
    var flung = speed >= 1 && b.vx * b.vx + b.vz * b.vz > speed * speed * 1.7;
    var tvx = wx * speed, tvz = wz * speed, a = (b.grounded ? acc : air) * dt * (flung ? 0.65 : 1);
    var dvx = tvx - b.vx, dvz = tvz - b.vz, dl = Math.sqrt(dvx * dvx + dvz * dvz);
    if (dl > a) { dvx *= a / dl; dvz *= a / dl; }
    if (l > 0.05 || b.grounded) { b.vx += dvx; b.vz += dvz; }
    if (l > 0.2) b.facing = Math.atan2(wx, wz);
    // прыжок: койот-время и буфер
    b._coy = b.grounded ? 0.12 : Math.max(0, b._coy - dt);
    if (inp.aPressed) b._buf = 0.12; else b._buf = Math.max(0, b._buf - dt);
    if (b._buf > 0 && b._coy > 0 && o.jump !== 0) {
      b.vy = o.jump || 12; b._buf = 0; b._coy = 0; b.grounded = false;
      return true;
    }
    if (!b.grounded && b.vy < 0 && b.vy > -30) b.vy -= 7 * dt;   // вниз чуть тяжелее, чем вверх: у прыжка появляется вес
    if (!inp.a && b.vy > 0 && o.variable !== false) b.vy -= 40 * dt; // отпустил — прыжок ниже
    return false;
  }

  /* ======================= КАМЕРА ПАРТИИ ======================= */
  function partyCam(camera, o) {
    o = o || {};
    var cam = {
      camera: camera, yaw: o.yaw || 0, pitch: o.pitch == null ? 0.9 : o.pitch,
      minDist: o.minDist || 12, maxDist: o.maxDist || 60, lift: o.lift == null ? 0.6 : o.lift, margin: o.margin == null ? 3 : o.margin,
      center: new V3(), dist: o.minDist || 12, trauma: 0, smooth: o.smooth || 3.2
    };
    var tc = new V3(), tmp = new V3(), off = new V3(), first = true;
    function pt(t) {
      if (!t) return null;
      if (t.isVector3) return t;
      if (t.group && t.group.position) return t.group.position;
      if (t.position && t.position.isVector3) return t.position;
      if (t.x != null) return tmp.set(t.x, t.y || 0, t.z || 0);
      return null;
    }
    function target(targets) {
      var n = 0, mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9, sy = 0;
      for (var i = 0; i < (targets ? targets.length : 0); i++) {
        var p = pt(targets[i]); if (!p) continue;
        n++; if (p.x < mnx) mnx = p.x; if (p.x > mxx) mxx = p.x; if (p.z < mnz) mnz = p.z; if (p.z > mxz) mxz = p.z; sy += p.y;
      }
      if (!n) return false;
      tc.set((mnx + mxx) / 2, sy / n + cam.lift, (mnz + mxz) / 2);
      // какой нужен отъезд: разброс по горизонтали экрана и по глубине
      var cy = Math.cos(cam.yaw), sy0 = Math.sin(cam.yaw);
      var hx = 0, hz = 0;
      for (i = 0; i < targets.length; i++) {
        p = pt(targets[i]); if (!p) continue;
        var dx = p.x - tc.x, dz = p.z - tc.z;
        var sx = Math.abs(dx * cy - dz * sy0), sz = Math.abs(dx * sy0 + dz * cy);
        if (sx > hx) hx = sx; if (sz > hz) hz = sz;
      }
      var fov = camera.fov * PI / 180, asp = camera.aspect || 16 / 9;
      var needW = (hx + cam.margin) / (Math.tan(fov / 2) * asp);
      // HUD партии вписан в 16:9 по центру окна: на узком экране (4:3) по высоте кадрируем по этой полосе
      var needH = (hz * Math.sin(cam.pitch) + cam.margin * 1.2) / (Math.tan(fov / 2) * Math.min(1, asp / (16 / 9)));
      cam.wantDist = clamp(Math.max(needW, needH, cam.minDist), cam.minDist, cam.maxDist);
      return true;
    }
    function place() {
      off.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist);
      camera.position.copy(cam.center).add(off);
      if (cam.trauma > 0) {
        var s = cam.trauma * cam.trauma * 0.9, t = performance.now() / 1000;
        camera.position.x += (Math.sin(t * 71) + Math.sin(t * 43)) * s * 0.5;
        camera.position.y += (Math.sin(t * 59 + 1) + Math.sin(t * 37)) * s * 0.5;
        camera.position.z += Math.sin(t * 67 + 2) * s * 0.5;
      }
      camera.lookAt(cam.center);
    }
    cam.update = function (dt, targets) {
      if (target(targets)) {
        if (first) { cam.center.copy(tc); cam.dist = cam.wantDist; first = false; }
        var k = 1 - Math.exp(-cam.smooth * dt);
        cam.center.lerp(tc, k);
        cam.dist += (cam.wantDist - cam.dist) * (1 - Math.exp(-(cam.wantDist > cam.dist ? 2.6 : 1.4) * dt));
      }
      cam.trauma = Math.max(0, cam.trauma - dt * 1.6);
      place();
    };
    cam.snap = function (targets) { if (target(targets)) { cam.center.copy(tc); cam.dist = cam.wantDist; first = false; } place(); };
    cam.shake = function (k) { cam.trauma = Math.min(1, cam.trauma + (k == null ? 0.5 : k)); };
    return cam;
  }

  /* ======================= ЧАСТИЦЫ ======================= */
  function makeFX(scene, o) {
    o = o || {};
    var MAX = o.max || 400;
    function pool(geom, material) {
      var m = new THREE.InstancedMesh(geom, material, MAX);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
      m.count = 0; m.frustumCulled = false; m.castShadow = false;
      scene.add(m);
      return { mesh: m, list: [] };
    }
    var blobs = pool(new THREE.IcosahedronGeometry(1, 1), lit({ roughness: 0.2, metalness: 0 }));
    var conf = pool(new THREE.BoxGeometry(1, 0.28, 0.5), lit({ roughness: 0.5 }));
    var stars = pool(starGeom(1, 0.45, 0.35), new THREE.MeshBasicMaterial({ toneMapped: false }));
    var hearts = pool(heartGeom(1, 0.4), new THREE.MeshBasicMaterial({ toneMapped: false }));
    var rings = [];
    var ringG = new THREE.TorusGeometry(1, 0.07, 6, 40); ringG.rotateX(PI / 2);
    var fx = { groundAt: o.groundAt || null, floorY: o.floorY || 0 };
    function gy(x, z) { var g = fx.groundAt ? fx.groundAt(x, z) : fx.floorY; return g == null ? -1e9 : g; }
    function add(P0, p) { if (P0.list.length >= MAX) P0.list.shift(); P0.list.push(p); }
    var _c = new THREE.Color();
    fx.burst = function (kind, pos, op) {
      op = op || {};
      var pw = op.power == null ? 0.6 : op.power, i, n, a, sp;
      var col = op.color || '#FF4F79';
      if (kind === 'drops' || kind === 'jam') {
        n = op.n || Math.round(8 + pw * 10);
        for (i = 0; i < n; i++) {
          a = Math.random() * TAU; sp = (2 + Math.random() * 6) * (0.5 + pw);
          var dx = op.dir ? op.dir.x : 0, dz = op.dir ? op.dir.z : 0;
          add(blobs, { k: 0, x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * sp * 0.7 + dx * sp, vy: 4 + Math.random() * 7 * (0.5 + pw), vz: Math.sin(a) * sp * 0.7 + dz * sp,
            s: (0.05 + Math.random() * 0.08) * (0.7 + pw * 0.6), life: 0, max: 1.6 + Math.random(), col: lin(col), flat: 0 });
        }
      } else if (kind === 'dust') {
        n = op.n || Math.round(6 + pw * 8);
        for (i = 0; i < n; i++) {
          a = (op.dir != null ? (op.dir > 0 ? 0 : PI) + rnd(-0.6, 0.6) : Math.random() * TAU); sp = (1.5 + Math.random() * 3) * (0.5 + pw);
          add(blobs, { k: 1, x: pos.x, y: pos.y + 0.1, z: pos.z, vx: Math.cos(a) * sp, vy: 0.5 + Math.random() * 1.5, vz: Math.sin(a) * sp,
            s: 0.12 + Math.random() * 0.14, life: 0, max: 0.5 + Math.random() * 0.4, col: lin(op.color || '#FFF4E2'), flat: 0 });
        }
      } else if (kind === 'confetti') {
        n = op.n || 40;
        var cols = op.colors || SPRINKLE;
        for (i = 0; i < n; i++) {
          a = Math.random() * TAU; sp = (2 + Math.random() * 6) * (0.5 + pw);
          add(conf, { x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * sp, vy: 6 + Math.random() * 9 * (0.5 + pw), vz: Math.sin(a) * sp,
            s: 0.1 + Math.random() * 0.06, life: 0, max: 2.5 + Math.random() * 1.5, col: lin(cols[i % cols.length]), rx: Math.random() * 6, ry: Math.random() * 6, wx: rnd(-12, 12), wy: rnd(-12, 12), flat: 0 });
        }
      } else if (kind === 'stars' || kind === 'hearts') {
        n = op.n || (kind === 'stars' ? 7 : 5);
        var P0 = kind === 'stars' ? stars : hearts;
        for (i = 0; i < n; i++) {
          a = Math.random() * TAU; sp = (3 + Math.random() * 4) * (0.5 + pw);
          var up = kind === 'hearts';
          add(P0, { x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * sp * (up ? 0.25 : 1), vy: up ? 2.5 + Math.random() * 2 : 1 + Math.random() * 4, vz: Math.sin(a) * sp * (up ? 0.25 : 1),
            s: (up ? 0.2 : 0.13 + pw * 0.1) * (0.8 + Math.random() * 0.4), life: 0, max: up ? 1.3 : 0.6 + Math.random() * 0.3, col: lin(op.color || (up ? CLOTH : '#FFD23F')), rz: Math.random() * 6, wz: rnd(-8, 8) });
        }
      } else if (kind === 'ring') {
        var R = null;
        for (i = 0; i < rings.length; i++) if (!rings[i].visible) { R = rings[i]; break; }
        if (!R) {
          if (rings.length >= 8) R = rings[0];
          else { R = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })); scene.add(R); rings.push(R); }
        }
        R.visible = true; R.material.color.copy(C(op.color || '#FFFFFF')); R.position.set(pos.x, gy(pos.x, pos.z) + 0.05, pos.z);
        R.userData.t = 0; R.userData.max = 0.5; R.userData.rad = (op.radius || 3) * (0.5 + pw);
      }
    };
    var M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S3 = new V3(), P3 = new V3();
    function flush(P0, fn) {
      var m = P0.mesh, L = P0.list, k = 0;
      for (var i = 0; i < L.length; i++) {
        if (fn(L[i], M4) === false) continue;
        m.setMatrixAt(k, M4);
        _c.setRGB(L[i].col[0], L[i].col[1], L[i].col[2]); m.setColorAt(k, _c);
        k++;
      }
      m.count = k; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    function integ(L, dt, grav, drag) {
      for (var i = L.length - 1; i >= 0; i--) {
        var p = L[i]; p.life += dt;
        if (p.life >= p.max) { L.splice(i, 1); continue; }
        if (!p.flat) {
          p.vy += grav * dt; var dg = Math.exp(-drag * dt); p.vx *= dg; p.vz *= dg; if (drag > 2) p.vy *= dg;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          var g = gy(p.x, p.z);
          if (p.y < g + 0.02 && p.vy < 0 && g > -1e8) { p.y = g + 0.02; p.flat = 1; p.vx = p.vz = p.vy = 0; p.life = Math.max(p.life, p.max - 1.2); }
        }
      }
    }
    fx.update = function (dt) {
      dt = Math.min(dt, 0.05);
      integ(blobs.list, dt, -22, 0.4);
      flush(blobs, function (p, M) {
        var k = 1 - p.life / p.max, s = p.s;
        if (p.k === 1) { s *= Math.sin(Math.min(1, p.life / p.max) * PI) * 1.6; p.vy += 0; }
        if (p.flat) { var f = Math.min(1, k * 1.3); S3.set(s * 1.9 * f, s * 0.25 * f, s * 1.9 * f); }
        else { var st = 1 + Math.min(0.8, Math.abs(p.vy) * 0.04); S3.set(s / Math.sqrt(st), s * st, s / Math.sqrt(st)); }
        M.compose(P3.set(p.x, p.y, p.z), Q.identity(), S3);
      });
      integ(conf.list, dt, -9, 2.2);
      flush(conf, function (p, M) {
        p.rx += p.wx * dt; p.ry += p.wy * dt;
        var k = Math.min(1, (p.max - p.life) / 0.5), s = p.s * k;
        E.set(p.flat ? PI / 2 * 0 : p.rx, p.ry, 0); Q.setFromEuler(E);
        M.compose(P3.set(p.x, p.y, p.z), Q, S3.set(s, s, s));
      });
      function starFn(p, M) {
        p.rz += p.wz * dt;
        var k = p.life / p.max, s = p.s * (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8 * 0.9);
        E.set(0, 0, p.rz); Q.setFromEuler(E);
        M.compose(P3.set(p.x, p.y, p.z), Q, S3.set(s, s, s));
      }
      integ(stars.list, dt, -4, 3); flush(stars, starFn);
      integ(hearts.list, dt, 1.5, 1.5); flush(hearts, starFn);
      for (var i = 0; i < rings.length; i++) {
        var R = rings[i]; if (!R.visible) continue;
        R.userData.t += dt; var k = R.userData.t / R.userData.max;
        if (k >= 1) { R.visible = false; continue; }
        var rr = R.userData.rad * (0.2 + 0.8 * (1 - (1 - k) * (1 - k)));
        R.scale.set(rr, 1 + (1 - k) * 2, rr); R.material.opacity = 1 - k;
      }
    };
    fx.clear = function () { blobs.list.length = conf.list.length = stars.list.length = hearts.list.length = 0; fx.update(0); };
    fx.dispose = function () {
      [blobs, conf, stars, hearts].forEach(function (P0) { scene.remove(P0.mesh); P0.mesh.geometry.dispose(); P0.mesh.material.dispose(); P0.mesh.dispose(); });
      rings.forEach(function (R) { scene.remove(R); R.material.dispose(); }); ringG.dispose();
    };
    return fx;
  }

  /* ======================= РЕКВИЗИТ ======================= */
  function grp(name) { var g = new THREE.Group(); g.name = name; return g; }
  function sh(m, cast, rec) { m.castShadow = cast !== false; m.receiveShadow = rec !== false; return m; }

  function table(w, d, o) {
    w = w || 16; d = d || 10; o = o || {};
    var h = o.h == null ? 6 : o.h, G = grp('table');
    var cloth = lit({ map: gingham(o.color || CLOTH, 8).clone(), roughness: 0.85 });
    cloth.map.repeat.set((w + 0.3) / 5, (d + 0.3) / 5); cloth.map.needsUpdate = true;
    var cm = sh(new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.12, d + 0.3), cloth), false, true); cm.position.y = -0.06;
    addOutline(cm, 0.05);
    G.add(cm);
    var parts = [P(rbox(w - 0.4, 0.5, d - 0.4, 0.15, 2), WOOD, [0, -0.4, 0])];
    var lx = w / 2 - 0.9, lz = d / 2 - 0.9;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { parts.push(P(cyl(0.38, 0.3, h, 14), WOOD_D, [s[0] * lx, -h / 2 - 0.4, s[1] * lz])); });
    G.add(build(parts, { outline: 0.05 }));
    return G;
  }
  function plate(r) {
    r = r || 1.6;
    var pts = [[0, 0], [r * 0.62, 0], [r * 0.7, 0.04 * r], [r * 0.72, 0.1 * r], [r * 0.95, 0.2 * r], [r, 0.24 * r], [r * 0.96, 0.27 * r], [r * 0.7, 0.16 * r], [0, 0.16 * r]];
    var g = new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 40);
    var m = build([P(g, function (j, x, y, z) { var d = Math.sqrt(x * x + z * z); return (d > r * 0.84 && d < r * 0.9) ? '#4D6BFE' : '#FFFFFF'; })], { shiny: true, outline: 0.04 });
    return m;
  }
  function cup(o) {
    o = o || {};
    var c = o.color || '#FF6F91';
    var parts = [];
    var g = new THREE.LatheGeometry([[0.5, 0], [0.6, 0.05], [0.72, 0.9], [0.76, 1.2], [0.66, 1.2], [0.6, 0.15], [0, 0.15]].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 28);
    parts.push(P(g, function (j, x, y) { return (y > 0.45 && y < 0.65) ? '#FFFFFF' : c; }));
    parts.push(P(torus(0.3, 0.08, 8, 20, PI), c, [0.82, 0.62, 0], [0, 0, 0]));
    parts.push(P(cyl(0.64, 0.64, 0.05, 24), '#7A3B2E', [0, 1.0, 0]));
    var m = build(parts, { shiny: true, outline: 0.035 });
    return m;
  }
  function jar(color) {
    var G = grp('jar'), c = color || '#FF4F79';
    var jam = sh(new THREE.Mesh(cyl(0.72, 0.72, 1.3, 24), mat(c, { rough: 0.25 })));
    jam.position.y = 0.7; G.add(jam);
    var glass = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.82, 0], [0.86, 0.1], [0.86, 1.7], [0.7, 1.85], [0.7, 2.0]].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 28),
      lit({ color: C('#EAF6FF'), transparent: true, opacity: 0.32, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.5, depthWrite: false }));
    G.add(glass);
    var ol = new THREE.Mesh(glass.geometry, olMat(0.04)); smoothNormals(glass.geometry); G.add(ol);
    var lid = build([P(cyl(0.8, 0.8, 0.32, 24), CLOTH, [0, 2.1, 0]), P(cyl(0.95, 0.95, 0.08, 24), '#FFFFFF', [0, 2.28, 0])], { outline: 0.035 });
    G.add(lid);
    var label = build([P(cyl(0.875, 0.875, 0.55, 24, true), BUTTER, [0, 1.0, 0])], { outline: false });
    label.material = mat(BUTTER, { rough: 0.8 }); label.material.side = THREE.FrontSide;
    G.add(label);
    return G;
  }
  function spoon(o) {
    o = o || {};
    var len = o.len || 4;
    var parts = [P(rbox(len, 0.12, 0.3, 0.05, 2), '#D9E2EA', [len / 2 + 0.6, 0.12, 0]),
      P(sphere(1, 18, 10), '#E8EEF3', [0, 0.2, 0], null, [0.75, 0.2, 0.5])];
    return build(parts, { shiny: true, outline: 0.035 });
  }
  function fork(o) {
    o = o || {};
    var len = o.len || 4, parts = [P(rbox(len, 0.12, 0.32, 0.05, 2), '#D9E2EA', [len / 2 + 0.6, 0.12, 0]), P(rbox(0.7, 0.1, 0.7, 0.08, 2), '#E8EEF3', [0.3, 0.12, 0])];
    for (var i = 0; i < 4; i++) parts.push(P(rbox(0.9, 0.08, 0.1, 0.04, 2), '#E8EEF3', [-0.45, 0.12, -0.27 + i * 0.18]));
    return build(parts, { shiny: true, outline: 0.03 });
  }
  function cuttingBoard(w, d) {
    w = w || 5; d = d || 3;
    var parts = [P(rbox(w, 0.35, d, 0.15, 3), '#D9A066', [0, 0.18, 0]), P(cyl(0.22, 0.22, 0.4, 14), '#8A5A33', [w / 2 - 0.5, 0.18, 0])];
    for (var i = 0; i < 4; i++) parts.push(P(rbox(w * 0.8, 0.02, 0.05, 0.01, 1), '#C98B55', [0, 0.36, -d * 0.3 + i * d * 0.2]));
    return build(parts, { outline: 0.04 });
  }
  function cookie(o) {
    o = o || {};
    var r = o.r || 0.8, parts = [P(cyl(r, r * 0.96, r * 0.28, 22), '#E0A15E', [0, r * 0.14, 0])];
    var R = rng(hashStr('cookie' + r));
    for (var i = 0; i < 7; i++) { var a = R() * TAU, d = Math.sqrt(R()) * r * 0.75; parts.push(P(sphere(r * 0.1, 8, 6), '#5C3A1E', [Math.cos(a) * d, r * 0.28, Math.sin(a) * d])); }
    return build(parts, { outline: 0.035 });
  }
  function berry(color) {
    var c = color || '#3D4FC4';
    return build([P(sphere(0.32, 16, 12), c, [0, 0.32, 0]), P(cyl(0.08, 0.1, 0.06, 6), mixHex(c, PLUM, 0.5), [0, 0.63, 0])], { shiny: true, outline: 0.03 });
  }
  function cherry() {
    return build([P(sphere(0.34, 18, 14), '#C8102E', [0, 0.34, 0]), P(tube([[0, 0.6, 0], [0.12, 1.0, 0], [0.4, 1.3, 0]], 0.04, 10, 6), '#5C3A1E'),
      P(sphere(1, 12, 8), '#3BB273', [0.5, 1.25, 0], [0, 0, -0.4], [0.2, 0.04, 0.1])], { shiny: true, outline: 0.03 });
  }
  function mixHex(a, b, t) { var A = hexRgb(a), B = hexRgb(b), M2 = mix(A, B, t); return '#' + ((1 << 24) + ((M2[0] | 0) << 16) + ((M2[1] | 0) << 8) + (M2[2] | 0)).toString(16).slice(1); }
  function cake(r, h, o) {
    r = r || 2; h = h || 1.6; o = o || {};
    var c = o.color || '#FF9DB0', parts = [];
    parts.push(P(cyl(r, r, h * 0.45, 32), '#F6D7A7', [0, h * 0.225, 0]));
    parts.push(P(cyl(r * 1.01, r * 1.01, h * 0.1, 32), '#D7263D', [0, h * 0.5, 0]));
    parts.push(P(cyl(r, r, h * 0.45, 32), '#F6D7A7', [0, h * 0.775, 0]));
    // глазурь с подтёками
    var ic = new THREE.CylinderGeometry(r * 1.04, r * 1.04, h * 0.35, 40, 4), ip = ic.attributes.position;
    for (var i = 0; i < ip.count; i++) {
      if (ip.getY(i) < -h * 0.1) { var a = Math.atan2(ip.getZ(i), ip.getX(i)); var drip = Math.max(0, Math.sin(a * 7)) * h * 0.2 + Math.max(0, Math.sin(a * 13 + 1)) * h * 0.08; ip.setY(i, ip.getY(i) - drip); }
    }
    ic.computeVertexNormals();
    parts.push(P(ic, c, [0, h - h * 0.12, 0]));
    for (i = 0; i < 8; i++) { a = i * TAU / 8; parts.push(P(sphere(r * 0.13, 10, 8), '#FFF8EE', [Math.cos(a) * r * 0.8, h + 0.08, Math.sin(a) * r * 0.8])); }
    parts.push(P(sphere(r * 0.18, 14, 10), '#C8102E', [0, h + r * 0.15, 0]));
    return build(parts, { shiny: true, outline: 0.045 });
  }
  function donut(color) {
    var c = color || '#FF6F91';
    var parts = [P(torus(0.7, 0.36, 14, 30), '#E0A15E', [0, 0.36, 0], [PI / 2, 0, 0])];
    var ic = new THREE.TorusGeometry(0.7, 0.37, 14, 30, TAU), ip = ic.attributes.position;
    for (var i = 0; i < ip.count; i++) { if (ip.getZ(i) < 0.05) ip.setZ(i, 0.05 + (ip.getZ(i) - 0.05) * 0.15); }
    ic.computeVertexNormals();
    parts.push(P(ic, c, [0, 0.38, 0], [-PI / 2, 0, 0]));
    var R = rng(hashStr('donut' + c));
    for (i = 0; i < 18; i++) { var a = R() * TAU, d = 0.7 + (R() - 0.5) * 0.4; parts.push(P(cyl(0.025, 0.025, 0.14, 5), SPRINKLE[i % SPRINKLE.length], [Math.cos(a) * d, 0.78, Math.sin(a) * d], [PI / 2, 0, R() * 3])); }
    return build(parts, { shiny: true, outline: 0.035 });
  }
  function pan() {
    var parts = [];
    parts.push(P(new THREE.LatheGeometry([[0, 0], [1.4, 0], [1.6, 0.1], [1.75, 0.5], [1.65, 0.5], [1.5, 0.15], [0, 0.15]].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 36),
      function (j, x, y) { return y < 0.14 && Math.sqrt(x * x) < 1.45 ? '#3A3046' : '#4A4058'; }));
    parts.push(P(rbox(2.2, 0.22, 0.4, 0.1, 2), '#8A5A33', [2.7, 0.45, 0], [0, 0, 0.12]));
    parts.push(P(cyl(0.12, 0.12, 0.3, 10), '#B0B8C4', [1.62, 0.42, 0], [0, 0, PI / 2]));
    return build(parts, { shiny: true, outline: 0.04 });
  }
  function toaster() {
    var parts = [P(rbox(2.4, 1.6, 1.4, 0.4, 4), '#E9EEF2', [0, 0.85, 0]), P(rbox(2.5, 0.2, 1.5, 0.08, 2), '#FF6F91', [0, 0.1, 0])];
    parts.push(P(rbox(1.6, 0.1, 0.22, 0.05, 2), '#2B1A3D', [0, 1.66, -0.25]));
    parts.push(P(rbox(1.6, 0.1, 0.22, 0.05, 2), '#2B1A3D', [0, 1.66, 0.25]));
    parts.push(P(rbox(0.16, 0.2, 0.4, 0.05, 2), '#FF6F91', [1.25, 1.1, 0]));
    parts.push(P(cyl(0.1, 0.1, 0.1, 10), '#2B1A3D', [0.5, 0.6, 0.72], [PI / 2, 0, 0]));
    return build(parts, { shiny: true, outline: 0.045 });
  }

  // большая кухня: пол-плитка, три стены, окно со светом, шкафчики, холодильник. Центр пола — (0,0,0).
  /* ---------- Новый год на 3D-кухне: снег за окном, гирлянды, ёлка, подарки ---------- */
  function winterTex() {
    var c = cnv(256, 160), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 160), i;
    g.addColorStop(0, '#7FB2EA'); g.addColorStop(0.7, '#D6EBFF'); x.fillStyle = g; x.fillRect(0, 0, 256, 160);
    x.fillStyle = '#EAF4FF'; ell(x, 60, 170, 130, 58); x.fill(); x.fillStyle = '#FFFFFF'; ell(x, 200, 176, 130, 52); x.fill();
    [[40, 122, 34], [92, 118, 24], [170, 132, 40], [222, 126, 28]].forEach(function (f) {
      for (i = 0; i < 3; i++) {
        var y = f[1] - f[2] * 0.42 * i, w = f[2] * (0.5 - i * 0.12);
        x.beginPath(); x.moveTo(f[0] - w, y); x.lineTo(f[0], y - f[2] * 0.62); x.lineTo(f[0] + w, y); x.closePath(); x.fillStyle = i % 2 ? '#4FB286' : '#3F9E76'; x.fill();
      }
    });
    return ctex(c);
  }
  function snowTex() {
    var c = cnv(128, 128), x = c.getContext('2d'); x.fillStyle = '#FFFFFF';
    for (var i = 0; i < 26; i++) { circ(x, rnd(6, 122), 5 + i * 4.6, 1.4 + (i % 4) * 0.7); x.fill(); }
    var t = ctex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  var NYC = ['#FF4F79', '#FFC93C', '#37D0A0', '#5B7BFF', '#FF8A3D', '#B36BE8'];
  function newYearRoom(G, r) {
    var W = r.W, D = r.D, z0 = -D / 2, wire = [], lamps = [[], []], n = 0, i, j;
    function swag(x0, x1, y, z, sag, cnt) {   // провод дугой и лампочки на нём
      var p = [];
      for (i = 0; i <= 8; i++) p.push([x0 + (x1 - x0) * i / 8, y - sag * 4 * (i / 8) * (1 - i / 8), z]);
      wire.push(P(tube(p, 0.05, 14, 5), '#3F8F62'));
      for (i = 0; i < cnt; i++) { var u = (i + 0.5) / cnt; lamps[n % 2].push(P(sphere(0.19, 8, 6), NYC[n % 6], [x0 + (x1 - x0) * u, y - sag * 4 * u * (1 - u) - 0.2, z + 0.06], null, [1, 1.35, 1])); n++; }
    }
    var k = Math.max(2, Math.round(r.cw / 6));
    for (j = 0; j < k; j++) swag(r.cx - r.cw / 2 + j * r.cw / k, r.cx - r.cw / 2 + (j + 1) * r.cw / k, r.ch - 0.1, z0 + r.cd + 0.45, 0.8, 6);   // по краю тумб
    k = Math.max(3, Math.round(W / 9));
    for (j = 0; j < k; j++) swag(-W / 2 + j * W / k, -W / 2 + (j + 1) * W / k, r.H * 0.62 - 0.1, z0 + 0.45, 0.9, 7);                         // по рейке на стене
    // ёлка между окном и холодильником
    var S = D < 20 ? 0.68 : 1, tx = W / 2 - 8.3, tz = z0 + 2.3 * S;   // в узкой комнате (драка) ёлка меньше и у самой стены
    var T = [P(cyl(0.35, 0.4, 0.9, 10), WOOD_D, [tx, 0.45 * S, tz], null, S), P(cyl(0.9, 0.7, 0.7, 16), CLOTH, [tx, 0.35 * S, tz], null, S)];
    for (i = 0; i < 4; i++) {
      T.push(P(cone(2 - i * 0.42, 2.3, 18), i % 2 ? '#43B581' : '#349A6B', [tx, (1.9 + i * 1.25) * S, tz], null, S));
      T.push(P(torus(1.86 - i * 0.42, 0.13, 6, 18), '#FFFFFF', [tx, (0.86 + i * 1.25) * S, tz], [PI / 2, 0, 0], S));
      for (j = 0; j < 6 - i; j++) { var a = j * TAU / (6 - i) + i * 0.7, rr = (1.45 - i * 0.36) * S; lamps[n % 2].push(P(sphere(0.2 * S, 10, 8), NYC[n % 6], [tx + Math.cos(a) * rr, (1.55 + i * 1.25) * S, tz + Math.sin(a) * rr])); n++; }
    }
    T.push(P(starGeom(0.75, 0.34, 0.25), GOLD, [tx, 7.3 * S, tz + 0.05], null, S));
    // подарки у ёлки и у тумб
    var B = [[tx - 2.5, z0 + 3.2, 1.3, '#FF6F91', 0.3], [tx - 1.5, z0 + 3.9, 0.85, '#5B7BFF', -0.4], [-W / 2 + 4.2, z0 + 4.1, 1.05, '#37D0A0', 0.25], [-W / 2 + 5.6, z0 + 4.2, 0.8, '#FFC93C', -0.3]];
    B.forEach(function (b) {
      var s = b[2], c = Math.cos(b[4]), e = Math.sin(b[4]);
      T.push(P(rbox(s, s * 0.85, s, 0.1, 2), b[3], [b[0], s * 0.425, b[1]], [0, b[4], 0]));
      T.push(P(rbox(s * 1.03, s * 0.88, s * 0.2, 0.03, 1), '#FFF6E0', [b[0], s * 0.44, b[1]], [0, b[4], 0]), P(rbox(s * 0.2, s * 0.88, s * 1.03, 0.03, 1), '#FFF6E0', [b[0], s * 0.44, b[1]], [0, b[4], 0]));
      [-1, 1].forEach(function (q) { T.push(P(torus(s * 0.17, s * 0.055, 6, 14), '#FFF6E0', [b[0] + q * c * s * 0.17, s * 0.98, b[1] - q * e * s * 0.17], [0.5, b[4], 0])); });
    });
    G.add(build(T, { outline: 0.05 }), build(wire, { outline: false, cast: false }));
    lamps.forEach(function (list, half) {   // две половины лампочек горят по очереди
      var m = build(list, { mat: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), outline: 0.035, cast: false, receive: false });
      m.onBeforeRender = function () { m.material.color.setScalar(Math.floor(performance.now() / 700) % 2 === half ? 1.25 : 0.55); };
      G.add(m);
    });
    // снег за окном: одна картинка едет вниз
    var st = snowTex(), sn = new THREE.Mesh(new THREE.PlaneGeometry(r.ww, r.wh), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    st.repeat.set(2.4, 1.5); sn.position.set(r.wx, r.wy, z0 + 0.09);
    sn.onBeforeRender = function () { var t = performance.now() / 1000; st.offset.set(Math.sin(t * 0.5) * 0.04, (t * 0.16) % 1); };
    G.add(sn);
  }

  function kitchenRoom(o) {
    var ny = !!window.BACKDROP && BACKDROP.season === 'ny';
    o = o || {};
    var W = o.w || 60, D = o.d || 40, Hh = o.h || 16, G = grp('kitchenRoom'), solids = [];
    var floorM = lit({ map: tilesTex().clone(), roughness: 0.7 });
    floorM.map.repeat.set(W / 4, D / 4); floorM.map.needsUpdate = true;
    var floor = sh(new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM), false, true);
    floor.rotation.x = -PI / 2; G.add(floor);
    var wallM = lit({ map: wallTex().clone(), roughness: 0.9 });
    wallM.map.repeat.set(W / 6, Hh / 6); wallM.map.needsUpdate = true;
    var back = sh(new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), wallM), false, true);
    back.position.set(0, Hh / 2, -D / 2); G.add(back);
    var sideM = wallM.clone(); sideM.map = wallM.map.clone(); sideM.map.repeat.set(D / 6, Hh / 6); sideM.map.needsUpdate = true;
    var left = sh(new THREE.Mesh(new THREE.PlaneGeometry(D, Hh), sideM), false, true);
    left.position.set(-W / 2, Hh / 2, 0); left.rotation.y = PI / 2; G.add(left);
    var right = left.clone(); right.position.x = W / 2; right.rotation.y = -PI / 2; G.add(right);
    // плинтус и рейка
    var trim = [P(rbox(W, 0.8, 0.3, 0.1, 2), '#FFFFFF', [0, 0.4, -D / 2 + 0.15]), P(rbox(0.3, 0.8, D, 0.1, 2), '#FFFFFF', [-W / 2 + 0.15, 0.4, 0]), P(rbox(0.3, 0.8, D, 0.1, 2), '#FFFFFF', [W / 2 - 0.15, 0.4, 0]),
      P(rbox(W, 0.3, 0.25, 0.1, 2), MINT, [0, Hh * 0.62, -D / 2 + 0.12])];
    G.add(build(trim, { outline: 0.04 }));
    // кухонный гарнитур у задней стены
    var cw = Math.min(W * 0.55, 30), ch = 4.2, cd = 3.2, cx = -W / 2 + cw / 2 + 2;
    var cab = [P(rbox(cw, ch, cd, 0.2, 3), '#FFE9A8', [cx, ch / 2, -D / 2 + cd / 2]), P(rbox(cw + 0.4, 0.4, cd + 0.4, 0.15, 2), '#C98B55', [cx, ch + 0.2, -D / 2 + cd / 2])];
    var nd = Math.max(2, Math.round(cw / 3));
    for (var i = 0; i < nd; i++) {
      var dx = cx - cw / 2 + (i + 0.5) * cw / nd;
      cab.push(P(rbox(cw / nd - 0.35, ch - 1, 0.15, 0.1, 2), (i % 2) ? '#FF9DB0' : '#7FD8CF', [dx, ch / 2 - 0.1, -D / 2 + cd + 0.05]));
      cab.push(P(sphere(0.15, 8, 6), GOLD, [dx + (i % 2 ? -1 : 1) * (cw / nd / 2 - 0.6), ch / 2 + 0.6, -D / 2 + cd + 0.2]));
    }
    // верхние шкафчики
    for (i = 0; i < nd; i++) {
      dx = cx - cw / 2 + (i + 0.5) * cw / nd;
      if (Math.abs(dx - (W * 0.12)) < 4) continue;
      cab.push(P(rbox(cw / nd - 0.2, 3.2, 2.0, 0.2, 2), '#FFF6E0', [dx, Hh * 0.62 + 2.3, -D / 2 + 1.0]));
      cab.push(P(rbox(cw / nd - 0.8, 2.4, 0.1, 0.08, 2), '#FFE9A8', [dx, Hh * 0.62 + 2.3, -D / 2 + 2.05]));
    }
    G.add(build(cab, { outline: 0.06 }));
    solids.push({ min: { x: cx - cw / 2, y: 0, z: -D / 2 }, max: { x: cx + cw / 2, y: ch + 0.4, z: -D / 2 + cd + 0.2 } });
    // окно со светом
    var wx = W * 0.2, wy = Hh * 0.5, ww = Math.min(10, W * 0.2), wh = 6;
    var skyC = cnv(4, 128), sx = skyC.getContext('2d'), sg = sx.createLinearGradient(0, 0, 0, 128);
    sg.addColorStop(0, '#8FD3FF'); sg.addColorStop(0.7, '#DDF3FF'); sg.addColorStop(1, '#FFF4D0');
    sx.fillStyle = sg; sx.fillRect(0, 0, 4, 128);
    var glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: ny ? winterTex() : ctex(skyC), toneMapped: false, fog: false }));
    glass.position.set(wx, wy, -D / 2 + 0.05); G.add(glass);
    var fr = [P(rbox(ww + 0.8, 0.5, 0.5, 0.15, 2), '#FFFFFF', [wx, wy + wh / 2, -D / 2 + 0.2]), P(rbox(ww + 1.4, 0.5, 1.2, 0.15, 2), '#FFFFFF', [wx, wy - wh / 2, -D / 2 + 0.5]),
      P(rbox(0.5, wh, 0.5, 0.15, 2), '#FFFFFF', [wx - ww / 2, wy, -D / 2 + 0.2]), P(rbox(0.5, wh, 0.5, 0.15, 2), '#FFFFFF', [wx + ww / 2, wy, -D / 2 + 0.2]),
      P(rbox(0.3, wh, 0.3, 0.1, 2), '#FFFFFF', [wx, wy, -D / 2 + 0.2]), P(rbox(ww, 0.3, 0.3, 0.1, 2), '#FFFFFF', [wx, wy, -D / 2 + 0.2])];
    // занавески в клетку
    var curM = lit({ map: gingham(CLOTH, 8).clone(), roughness: 0.9 });
    curM.map.repeat.set(2, 3); curM.map.needsUpdate = true;
    for (i = 0; i < 2; i++) {
      var sd = i ? 1 : -1;
      var cg = new THREE.CylinderGeometry(1, 1, wh + 0.6, 32, 8), cp = cg.attributes.position;
      for (var q = 0; q < cp.count; q++) { // складки, внизу шире
        var ax = cp.getX(q), az = cp.getZ(q), yy = cp.getY(q), fold = 1 + Math.sin(Math.atan2(az, ax) * 7) * 0.12, wide = 1 + (0.5 - yy / (wh + 0.6)) * 0.35;
        cp.setXYZ(q, ax * 0.75 * fold * wide, yy, az * 0.35 * fold * wide);
      }
      cg.computeVertexNormals();
      var cur = sh(new THREE.Mesh(cg, curM)); cur.position.set(wx + sd * (ww / 2 + 0.7), wy - 0.2, -D / 2 + 0.9);
      addOutline(cur, 0.05); G.add(cur);
    }
    fr.push(P(cyl(0.12, 0.12, ww + 3.5, 8), WOOD_D, [wx, wy + wh / 2 + 0.6, -D / 2 + 0.9], [0, 0, PI / 2]));
    // горшок с мятой на подоконнике
    fr.push(P(cyl(0.45, 0.35, 0.7, 14), '#E2774A', [wx + 2, wy - wh / 2 + 0.6, -D / 2 + 0.6]));
    for (i = 0; i < 5; i++) fr.push(P(sphere(1, 10, 8), i % 2 ? '#3BB273' : '#55C98A', [wx + 2 + Math.cos(i * 1.3) * 0.3, wy - wh / 2 + 1.3 + (i % 3) * 0.15, -D / 2 + 0.6 + Math.sin(i * 1.3) * 0.2], [0, i, (i - 2) * 0.3], [0.18, 0.4, 0.06]));
    G.add(build(fr, { outline: 0.05 }));
    // солнечное пятно на полу от окна
    var spotC = cnv(64, 64), spx = spotC.getContext('2d'), spg = spx.createRadialGradient(32, 32, 4, 32, 32, 32);
    spg.addColorStop(0, 'rgba(255,226,150,0.42)'); spg.addColorStop(0.55, 'rgba(255,226,150,0.26)'); spg.addColorStop(1, 'rgba(255,226,150,0)');
    spx.fillStyle = spg; spx.fillRect(0, 0, 64, 64);
    var spot = new THREE.Mesh(new THREE.PlaneGeometry(ww * 1.4, 10), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(spotC), transparent: true, depthWrite: false, toneMapped: false })); // не складываем со светлым полом: выгорало в белое
    spot.rotation.x = -PI / 2; spot.position.set(wx + 2, 0.03, -D / 2 + 7); G.add(spot);
    // холодильник с магнитами
    var fx0 = W / 2 - 3.2, fz = -D / 2 + 2.2;
    var fridge = [P(rbox(5, 11, 4, 0.8, 4), '#F4FBFF', [fx0, 5.5, fz]), P(rbox(4.6, 0.12, 0.2, 0.05, 1), '#C9D6E0', [fx0, 7.4, fz + 2.02]),
      P(rbox(0.3, 2.4, 0.3, 0.12, 2), '#C9D6E0', [fx0 - 1.9, 9.0, fz + 2.15]), P(rbox(0.3, 3.2, 0.3, 0.12, 2), '#C9D6E0', [fx0 - 1.9, 4.6, fz + 2.15])];
    var MG = [CLOTH, MINT, '#FFB627', '#4D6BFE', '#9B5DE5'];
    for (i = 0; i < 6; i++) fridge.push(P(i % 2 ? sphere(0.32, 12, 8) : starGeom(0.38, 0.17, 0.15), MG[i % MG.length], [fx0 - 0.8 + (i % 3) * 1.0, 8.2 + Math.floor(i / 3) * 1.2 - (i % 3 === 1 ? 0.3 : 0), fz + 2.08], null, i % 2 ? [1, 1, 0.35] : 1));
    fridge.push(P(rbox(1.6, 2.0, 0.06, 0.05, 1), '#FFFFFF', [fx0 + 0.6, 4.8, fz + 2.03], [0, 0, 0.06]));
    G.add(build(fridge, { shiny: true, outline: 0.06 }));
    solids.push({ min: { x: fx0 - 2.5, y: 0, z: fz - 2 }, max: { x: fx0 + 2.5, y: 11, z: fz + 2 } });
    // полка с банками и часы на левой стене
    var shelf = [P(rbox(0.6, 0.3, 8, 0.1, 2), WOOD, [-W / 2 + 0.5, Hh * 0.55, D * 0.05])];
    var JC = ['#FF4F79', '#FFB627', '#8EDB4F', '#9B5DE5'];
    for (i = 0; i < 4; i++) {
      shelf.push(P(cyl(0.45, 0.45, 1.1, 14), JC[i], [-W / 2 + 0.6, Hh * 0.55 + 0.7, D * 0.05 - 3 + i * 2]));
      shelf.push(P(cyl(0.5, 0.5, 0.25, 14), (i % 2) ? '#FFFFFF' : CLOTH, [-W / 2 + 0.6, Hh * 0.55 + 1.35, D * 0.05 - 3 + i * 2]));
    }
    shelf.push(P(cyl(1.6, 1.6, 0.3, 32), '#FFFFFF', [-W / 2 + 0.3, Hh * 0.78, -D * 0.2], [0, 0, PI / 2]));
    shelf.push(P(torus(1.6, 0.18, 8, 32), CLOTH, [-W / 2 + 0.35, Hh * 0.78, -D * 0.2], [0, PI / 2, 0]));
    shelf.push(P(rbox(0.1, 1.1, 0.14, 0.05, 1), PLUM, [-W / 2 + 0.5, Hh * 0.78 + 0.45, -D * 0.2]));
    shelf.push(P(rbox(0.1, 0.14, 0.8, 0.05, 1), PLUM, [-W / 2 + 0.5, Hh * 0.78, -D * 0.2 + 0.35]));
    G.add(build(shelf, { outline: 0.05 }));
    if (ny) newYearRoom(G, { W: W, D: D, H: Hh, cx: cx, cw: cw, ch: ch, cd: cd, wx: wx, wy: wy, ww: ww, wh: wh });
    G.userData.solids = solids; G.userData.size = { w: W, d: D, h: Hh };
    return G;
  }

  /* ======================= ОСВОБОЖДЕНИЕ ======================= */
  var TEX_KEYS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'alphaMap', 'envMap'];
  function dispose(obj) {
    if (!obj) return;
    var nodes = [];
    obj.traverse(function (o) { nodes.push(o); });
    if (obj.parent) obj.parent.remove(obj);
    for (var n = 0; n < nodes.length; n++) {
      var o = nodes[n];
      if (o.userData && o.userData.jelly && o.userData.jelly.dispose) o.userData.jelly.dispose();
      if (o.geometry && !KEEP.has(o.geometry)) o.geometry.dispose();
      var ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i]; if (!m || KEEP.has(m)) continue;
        for (var k = 0; k < TEX_KEYS.length; k++) { var t = m[TEX_KEYS[k]]; if (t && !KEEP.has(t)) t.dispose(); }
        m.dispose();
      }
      if (o.isInstancedMesh) o.dispose();
      if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    }
  }

  /* ======================= ПОДПИСИ НАД ГОЛОВАМИ: РАЗВЕСТИ ======================= */
  // list: [{ x, y, w, h }] в координатах 2D-холста; x — середина, y — НИЗ подписи (она занимает y-h..y).
  // Ставит каждому dx/dy так, чтобы рамки не налезали. axis 'y' — поднимать верхние (по умолчанию), 'x' — раздвигать вбок.
  function declutter(list, o) {
    o = o || {};
    var gap = o.gap == null ? 2 : o.gap, n = list.length, i, j, a, b;
    for (i = 0; i < n; i++) { list[i].dx = 0; list[i].dy = 0; }
    function vOver(a, b) { var ay = a.y + a.dy, by = b.y + b.dy; return ay - a.h < by + gap && by - b.h < ay + gap; }
    if (o.axis === 'x') {
      for (var pass = 0; pass < 4; pass++) {
        var moved = false;
        for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
          a = list[i]; b = list[j];
          if (!vOver(a, b)) continue;
          var ax = a.x + a.dx, bx = b.x + b.dx, need = (a.w + b.w) / 2 + gap - Math.abs(ax - bx);
          if (need <= 0) continue;
          var s = ax < bx || (ax === bx && i < j) ? 1 : -1;
          a.dx -= s * need / 2; b.dx += s * need / 2; moved = true;
        }
        if (!moved) break;
      }
      return list;
    }
    var ord = list.slice().sort(function (p, q) { return q.y - p.y; });   // снизу вверх: нижние остаются на месте
    for (i = 1; i < ord.length; i++) {
      a = ord[i];
      for (var k = 0; k < ord.length; k++) {
        var hit = false;
        for (j = 0; j < i; j++) {
          b = ord[j];
          if (Math.abs((a.x + a.dx) - (b.x + b.dx)) < (a.w + b.w) / 2 + gap && vOver(a, b)) { a.dy = (b.y + b.dy) - b.h - gap - a.y; hit = true; }
        }
        if (!hit) break;
      }
    }
    return list;
  }

  window.KIT3D = {
    ok: true,
    declutter: declutter,
    color: C, mat: mat, outline: addOutline, gingham: gingham,
    scene: makeScene, lights: lights,
    jelly: function (look, o) { return new Jelly3(look, o); }, Jelly: Jelly3,
    shapeInfo: shapeInfo,
    body: body, step: step, move: move, passZ: passZ,
    partyCam: partyCam,
    lit: lit,
    fx: makeFX,
    table: table, plate: plate, cup: cup, jar: jar, spoon: spoon, fork: fork, cuttingBoard: cuttingBoard,
    cookie: cookie, berry: berry, cherry: cherry, cake: cake, donut: donut, pan: pan, toaster: toaster, kitchenRoom: kitchenRoom,
    build: build, part: P, rbox: rbox,
    dispose: dispose
  };
})();
