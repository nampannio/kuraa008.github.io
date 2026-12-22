/* ЖЕЛЕЙКИ — 3D-мини-игра «Великан Половник» (id 'ladle').
   Все вместе против живого половника: он вырос над столом и хочет сварить из желеек компот.
   Атаки с предупреждением на полу (кольцо + заливка: заполнилась — бьёт):
     хлопок сверху, размах вдоль стола (перепрыгнуть), зачерпывание (друзья выбивают пойманного), дождь горошин
     и особая на карте: 'stove' Плита — вспыхивают конфорки; 'picnic' Пикник — половник крутится юлой.
   После промаха половник застревает — тут его и бьют. А — прыжок, Б — бросок ягоды (если есть) или удар.
   Места — по личным очкам: урон, спасённые друзья, уклонения. Победили половник — всем +10 и салют из компота.
   Договор — SPEC.md, «3D-игры». */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2, PI = Math.PI;
  var MAPS = {
    stove: { name: 'Плита', special: 'flame' },
    picnic: { name: 'Пикник', special: 'spin' },
  };
  var SPEED = 8.6, JUMP = 12;
  var HIT_SIT = 1.5, HIT_COST = 3, WIN_BONUS = 10, HOLD_T = 4.5, FREE_HP = 3;
  var MAXBERRY = 40, MAXPEA = 40, CARRY = 3;
  var SAY = {
    slam: ['Шлёпну!', 'Подставляй макушку!', 'Бам будет!'],
    sweep: ['Смахну крошки!', 'Ноги-ноги!', 'Уборка!'],
    scoop: ['Иди в компотик!', 'Какая спелая!', 'Зачерпну-ка!'],
    peas: ['Горошку?', 'Гарнир подъехал!', 'Кушайте горох!'],
    flame: ['Прибавим огоньку!', 'Подогрев пола!'],
    spin: ['Помешаем!', 'Карусе-е-ель!'],
    stuck: ['Ой, застрял…', 'Ручка затекла…', 'Не бить лежачего!', 'Секундочку…'],
    hurt: ['Ай, эмаль!', 'Щекотно!', 'Эй!', 'Мой бочок!'],
    rage: ['ПФФФ!', 'Я киплю!', 'ВСЕХ СВАРЮ!'],
  };
  var OUCH = ['Ай!', 'Мамочки!', 'Я плоская!', 'За что?!', 'Ой-ой!'];
  var HAPPY = ['Получай!', 'Не сваришь!', 'Бей поварёшку!', 'Ха!'];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  // тёмный оттенок цвета игрока — чтобы имя читалось на светлом полу
  function darker(hex) {
    var v = parseInt(String(hex || '#888888').slice(1), 16) || 0;
    return 'rgb(' + ((((v >> 16) & 255) * 0.55 + 19) | 0) + ',' + ((((v >> 8) & 255) * 0.55 + 12) | 0) + ',' + (((v & 255) * 0.55 + 27) | 0) + ')';
  }
  function any(a) { return a[(Math.random() * a.length) | 0]; }

  ZH.registerGame({
    id: 'ladle', dim: '3d',
    name: 'Великан Половник',
    goal: 'Все против половника! Уворачивайся от его ударов, а когда застрянет — лупи. Не дайте сварить из вас компот.',
    controls: 'Джойстик — бег · «Прыжок» — через размах · «Бей» — бросить ягоду или стукнуть. Поймали друга — колоти половник!',
    pad: { layout: 'move', a: 'Прыжок', b: 'Бей' },
    time: 75, elimination: false, showScores: true,
    maps: Object.keys(MAPS).map(function (id) { return { id: id, name: MAPS[id].name }; }),

    create: function (G) {
      var T3 = G.three, K = window.KIT3D;
      if (!T3 || !K || !K.ok) return {};
      var THREE = T3.THREE, V3 = THREE.Vector3, P = K.part;
      var LV = G.level == null ? 0.6 : G.level;
      var mapId = MAPS[G.map] ? G.map : 'stove', MAP = MAPS[mapId];
      var roomy = G.roomy || 1;
      var HX = 14.5 * roomy, HZ = 8.8 * (1 + (roomy - 1) * 0.7);
      var R = 2.5 * (1 + (roomy - 1) * 0.5);      // радиус чаши

      var S = K.scene({ size: Math.max(HX, HZ) + 6, mapSize: 1024, fog: false, fov: 38 });
      var scene = S.scene, camera = S.camera, lights = S.lights;
      T3.view(scene, camera);
      var under = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), K.mat('#E3C9A2', { rough: 0.95 }));
      under.rotation.x = -PI / 2; under.position.y = -0.03; under.receiveShadow = true; scene.add(under);
      scene.add(K.kitchenRoom({ w: HX * 2 + 16, d: HZ * 2 + 11, h: 16 }));

      /* ---------------- пол арены и бортик ---------------- */
      var BURNERS = [];
      (function () {
        var bx = HX * 0.55, bz = HZ * 0.45;
        [[-bx, -bz], [0, -bz * 0.4], [bx, -bz], [-bx, bz], [0, bz * 1.3], [bx, bz]].forEach(function (b) { BURNERS.push({ x: b[0], z: b[1], r: 2.5 }); });
      })();
      (function () {
        var c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * HZ / HX);
        var x = c.getContext('2d'), W = c.width, H = c.height, i, j, kx = W / (HX * 2), kz = H / (HZ * 2);
        if (mapId === 'stove') {
          x.fillStyle = '#D9DEE8'; x.fillRect(0, 0, W, H);
          x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 2;
          for (i = 0; i < H; i += 9) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i + 3); x.stroke(); }
          BURNERS.forEach(function (b) {
            var px = (b.x + HX) * kx, pz = (b.z + HZ) * kz;
            x.fillStyle = '#4A3B5C'; x.beginPath(); x.arc(px, pz, b.r * kx, 0, TAU); x.fill();
            x.lineWidth = 5; x.strokeStyle = '#2B1A3D'; x.stroke();
            x.strokeStyle = '#8E83A3'; x.lineWidth = 4;
            for (j = 1; j < 4; j++) { x.beginPath(); x.arc(px, pz, b.r * kx * j / 4, 0, TAU); x.stroke(); }
          });
          x.strokeStyle = '#D7263D'; x.lineWidth = 14; x.strokeRect(7, 7, W - 14, H - 14);
        } else {
          x.fillStyle = '#FFF8E7'; x.fillRect(0, 0, W, H);
          var cs = 32;
          for (j = 0; j * cs < H; j++) for (i = 0; i * cs < W; i++) {
            if (i % 2 && j % 2) x.fillStyle = '#E8616F'; else if (i % 2 || j % 2) x.fillStyle = '#F6B0B8'; else continue;
            x.fillRect(i * cs, j * cs, cs, cs);
          }
          x.strokeStyle = '#2B1A3D'; x.lineWidth = 4; x.setLineDash([14, 10]); x.strokeRect(12, 12, W - 24, H - 24);
        }
        var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        var rug = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2 + 0.8, HZ * 2 + 0.8), K.lit({ map: t, roughness: 0.85 }));
        rug.rotation.x = -PI / 2; rug.position.y = 0.012; rug.receiveShadow = true; scene.add(rug);
        var w = 0.42, h = 0.3, col = mapId === 'stove' ? '#8E83A3' : '#C98B55';
        var parts = [
          P(K.rbox(HX * 2 + 0.8 + w * 2, h, w, 0.12, 2), col, [0, h / 2, -HZ - 0.4 - w / 2]),
          P(K.rbox(HX * 2 + 0.8 + w * 2, h, w, 0.12, 2), col, [0, h / 2, HZ + 0.4 + w / 2]),
          P(K.rbox(w, h, HZ * 2 + 0.8, 0.12, 2), col, [-HX - 0.4 - w / 2, h / 2, 0]),
          P(K.rbox(w, h, HZ * 2 + 0.8, 0.12, 2), col, [HX + 0.4 + w / 2, h / 2, 0]),
        ];
        // утварь вокруг стола
        var i2;
        if (mapId === 'stove') {
          for (i2 = 0; i2 < 4; i2++) {
            var kz2 = -HZ + 2.5 + i2 * (HZ * 2 - 5) / 3;
            parts.push(P(new THREE.CylinderGeometry(0.6, 0.6, 0.7, 16), i2 % 2 ? '#D7263D' : '#2EC4B6', [-HX - 2, 0.35, kz2]));
            parts.push(P(new THREE.CylinderGeometry(1.0, 0.85, 1.7, 18), ['#4D6BFE', '#FFB627', '#D7263D', '#2EC4B6'][i2], [HX + 2.3, 0.85, kz2]));
          }
        } else {
          parts.push(P(K.rbox(3, 1.6, 2.2, 0.4, 2), '#C98B55', [-HX - 2.6, 0.8, -HZ + 3]));
          parts.push(P(new THREE.TorusGeometry(1.2, 0.16, 8, 20, PI), '#8A5A33', [-HX - 2.6, 1.6, -HZ + 3]));
          for (i2 = 0; i2 < 5; i2++) parts.push(P(new THREE.SphereGeometry(0.65, 14, 10), i2 % 2 ? '#FF3B3B' : '#8EDB4F', [HX + 2.2 + (i2 % 2) * 0.8, 0.65, -HZ + 2 + i2 * 2.4]));
          parts.push(P(new THREE.CylinderGeometry(1.1, 1.1, 0.2, 24), '#FFFFFF', [-HX - 2.5, 0.1, HZ - 3]));
          parts.push(P(new THREE.CylinderGeometry(0.55, 0.45, 1.2, 16), '#4D6BFE', [-HX - 2.5, 0.8, HZ - 3]));
        }
        scene.add(K.build(parts, { outline: 0.045 }));
      })();

      /* ---------------- сам половник ---------------- */
      var bowlMat = K.lit({ vertexColors: true, roughness: 0.22 });
      var boss = new THREE.Group(); scene.add(boss);
      var bowl = new THREE.Group(); boss.add(bowl);
      var spinG = new THREE.Group(); bowl.add(spinG);
      (function () {
        var pts = [], i, n = 9;
        for (i = 0; i <= n; i++) { var a = i / n * PI / 2; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * R), -Math.cos(a) * R * 0.85)); }
        for (i = n; i >= 0; i--) { a = i / n * PI / 2; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * R * 0.86), -Math.cos(a) * R * 0.7)); }
        var g = new THREE.LatheGeometry(pts, 30);
        g.computeVertexNormals();
        spinG.add(K.build([
          P(g, '#9FB0CC'),
          P(new THREE.TorusGeometry(R * 0.93, R * 0.09, 8, 32), '#D5DEEC', [0, 0, 0], [PI / 2, 0, 0]),
          P(new THREE.CircleGeometry(R * 0.6, 24), '#B8234E', [0, -R * 0.45, 0], [-PI / 2, 0, 0]),
        ], { outline: 0.07, mat: bowlMat }));
      })();
      // морда (не крутится вместе с чашей)
      var face = new THREE.Group(); bowl.add(face);
      var eyeW = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      var eyeK = new THREE.MeshBasicMaterial({ color: K.color('#2B1A3D') });
      var ball = new THREE.SphereGeometry(1, 16, 12);
      var eyes = [], pupils = [], brows = [];
      [-1, 1].forEach(function (s) {
        var back = new THREE.Mesh(ball, eyeK); back.scale.setScalar(R * 0.33); back.position.set(s * R * 0.37, R * 0.08, R * 0.92); face.add(back);
        var e = new THREE.Mesh(ball, eyeW); e.scale.setScalar(R * 0.3); e.position.set(s * R * 0.37, R * 0.12, R * 0.98); face.add(e); eyes.push(e);
        var pu = new THREE.Mesh(ball, eyeK); pu.scale.setScalar(R * 0.11); pu.position.set(s * R * 0.37, R * 0.3, R * 1.2); face.add(pu); pupils.push(pu);
        var br = new THREE.Mesh(K.rbox(R * 0.5, R * 0.09, R * 0.12, 0.08, 1), eyeK); br.position.set(s * R * 0.39, R * 0.52, R * 0.95); face.add(br); brows.push(br);
      });
      var mouth = new THREE.Mesh(ball, eyeK); mouth.position.set(0, -R * 0.28, R * 0.96); mouth.scale.set(R * 0.3, R * 0.08, R * 0.12); face.add(mouth);
      // ручка: от чаши вверх за край стола
      var handleG = new THREE.CylinderGeometry(R * 0.17, R * 0.2, 1, 14);
      var handle = K.build([P(handleG, '#8C9CBA')], { outline: false, mat: bowlMat }); scene.add(handle);
      var hook = K.build([P(new THREE.TorusGeometry(R * 0.45, R * 0.16, 8, 20, PI * 1.4), '#D7263D')], { outline: 0.06 }); scene.add(hook);
      var anchor = new V3(0, 10.5, -HZ - 3.5);
      var shadowM = new THREE.MeshBasicMaterial({ color: 0x2B1A3D, transparent: true, opacity: 0.3, depthWrite: false });
      var discG = new THREE.CircleGeometry(1, 36); discG.rotateX(-PI / 2);
      var ringG = new THREE.RingGeometry(0.9, 1, 40); ringG.rotateX(-PI / 2);
      var shadow = new THREE.Mesh(discG, shadowM); shadow.renderOrder = 1; scene.add(shadow);

      /* ---------------- предупреждения на полу ---------------- */
      function flatMat(col, op) { return new THREE.MeshBasicMaterial({ color: K.color(col), transparent: true, opacity: op, depthWrite: false, toneMapped: false }); }
      var warnCols = {
        slam: [flatMat('#D7263D', 0.95), flatMat('#D7263D', 0.45)],
        scoop: [flatMat('#7B2FD6', 0.95), flatMat('#9B5DE5', 0.5)],
        pea: [flatMat('#1F7A3A', 0.95), flatMat('#3BB273', 0.5)],
        flame: [flatMat('#FF6A00', 0.95), flatMat('#FFB627', 0.6)],
      };
      var discs = [];
      for (var di = 0; di < 26; di++) {
        var ring = new THREE.Mesh(ringG, warnCols.slam[0]), fill = new THREE.Mesh(discG, warnCols.slam[1]);
        ring.renderOrder = fill.renderOrder = 2; ring.visible = fill.visible = false; scene.add(ring); scene.add(fill);
        discs.push({ ring: ring, fill: fill });
      }
      var nDisc = 0;
      function disc(x, z, r, k, kind) {
        if (nDisc >= discs.length) return;
        var d = discs[nDisc++], c = warnCols[kind];
        d.ring.material = c[0]; d.fill.material = c[1];
        d.ring.position.set(x, 0.06, z); d.ring.scale.set(r, 1, r); d.ring.visible = true;
        var fr = Math.max(0.05, r * clamp(k, 0, 1));
        d.fill.position.set(x, 0.05, z); d.fill.scale.set(fr, 1, fr); d.fill.visible = true;
      }
      var plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-PI / 2);
      var stripM = flatMat('#FF8A00', 0.4), stripF = flatMat('#D7263D', 0.5), edgeM = flatMat('#D7263D', 0.95);
      var strip = [new THREE.Mesh(plane, stripM), new THREE.Mesh(plane, stripF), new THREE.Mesh(plane, edgeM), new THREE.Mesh(plane, edgeM)];
      strip.forEach(function (m) { m.renderOrder = 2; m.visible = false; scene.add(m); });
      function drawStrip(z, hw, dir, k) {
        strip.forEach(function (m) { m.visible = true; });
        strip[0].position.set(0, 0.045, z); strip[0].scale.set(HX * 2, 1, hw * 2);
        var len = Math.max(0.1, HX * 2 * clamp(k, 0, 1));
        strip[1].position.set(-dir * (HX - len / 2), 0.055, z); strip[1].scale.set(len, 1, hw * 2);
        strip[2].position.set(0, 0.065, z - hw); strip[2].scale.set(HX * 2, 1, 0.22);
        strip[3].position.set(0, 0.065, z + hw); strip[3].scale.set(HX * 2, 1, 0.22);
      }

      /* ---------------- ягоды и горошины ---------------- */
      function imesh(r, rough, n) {
        var m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 12, 9), K.lit({ roughness: rough }), n);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.count = 0; m.frustumCulled = false; m.castShadow = true; scene.add(m); return m;
      }
      var iBerry = imesh(0.42, 0.25, MAXBERRY), iPea = imesh(0.55, 0.3, MAXPEA);
      var BCOL = [K.color('#FF2D55'), K.color('#5A4BE0'), K.color('#FF9F1C')], PEA = K.color('#7BCB3A'), FIRE = [K.color('#FF6A00'), K.color('#FFD23F')];
      var m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sv = new V3(), pv = new V3(), UP = new V3(0, 1, 0);
      var nB = 0, nP = 0;
      function inst(mesh, i, x, y, z, s, col, sy) {
        m4.compose(pv.set(x, y, z), q4.identity(), sv.set(s, s * (sy || 1), s));
        mesh.setMatrixAt(i, m4); mesh.setColorAt(i, col);
      }
      var fx = K.fx(scene, { groundAt: function () { return 0; }, max: 220 });

      /* ---------------- камера ---------------- */
      var PITCH = 0.98, camC = new V3(0, 0.6, -0.6), dist = 34, trauma = 0, clock = 0;
      function camUpdate(dt, snap) {
        var tf = Math.tan(camera.fov * PI / 360), asp = camera.aspect || 16 / 9;
        var want = Math.max((HX + 1.6) / (tf * asp), (HZ * 0.84 + 5.6) / (tf * Math.min(1, asp / (16 / 9))));
        dist += (want - dist) * (snap ? 1 : 1 - Math.exp(-2 * dt));
        camera.position.set(0, camC.y + Math.sin(PITCH) * dist, camC.z + Math.cos(PITCH) * dist);
        if (trauma > 0) {
          var s = trauma * trauma * 0.5;
          camera.position.x += (Math.sin(clock * 71) + Math.sin(clock * 43)) * s * 0.5;
          camera.position.z += (Math.sin(clock * 59 + 1) + Math.sin(clock * 37)) * s * 0.5;
          trauma = Math.max(0, trauma - dt * 1.8);
        }
        camera.lookAt(camC);
      }
      if (lights) lights.follow(new V3(0, 0, 0));

      /* ---------------- состояние ---------------- */
      var n = G.players.length;
      var hpMax = Math.round(50 + n * 34), hp = hpMax, stage = 1;
      var L = { x: 0, z: -HZ * 0.55, h: 6, tilt: 0, roll: 0, spin: 0, squash: 0, flash: 0, rise: 0 };
      var A = { st: 'intro', t: 0, dur: 1.2, kind: '', x: 0, z: 0, x0: 0, z0: 0, h0: 6, hw: 2, dir: 1, target: null, caught: null, free: 0, hits: 0, stuckDur: 2.5, list: [], next: 'slam' };
      var bodies = [], berries = [], shots = [], peas = [], berryT = 0, over = false, dead = false, deadT = 0, fireT = 0;
      var say = '', sayT = 0, banner = '', bannerT = 0, hurtSayT = 0, lastKinds = [], count = 0, bag = [];
      var v = new V3(), v2 = new V3();
      var dbg = G.ladleDbg = { attacks: {}, hits: 0, dodges: 0, punches: 0, throws: 0, rescues: 0, caught: 0, stuck: 0, dead: 0, winAt: 0, dmg: 0 };
      G.ladleState = function () { return { A: A, L: L, hp: hp, hpMax: hpMax, stage: stage }; };

      function popAt(text, x, y, z, col) { var pr = T3.project(v2.set(x, y, z)); if (pr.visible !== false) G.popup(text, pr.x, pr.y, col); }
      function emote(p, s, t) { p.data.emo = s; p.data.emoT = t || 1.1; }
      function speak(s, t) { say = s; sayT = t || 1.4; }
      function announce(s, t) { banner = s; bannerT = t || 2; }
      function points(p, k, x, y, z, col) {
        p.score = Math.max(0, p.score + k);
        if (x != null && k) popAt((k > 0 ? '+' : '−') + Math.abs(k), x, y, z, col || (k > 0 ? '#1E9E8F' : '#D7263D'));
      }

      function freeSpot() {
        var x, z, i = 0;
        do { x = rnd(-HX + 1.5, HX - 1.5); z = rnd(-HZ + 1.5, HZ - 1.2); i++; } while (i < 10 && Math.hypot(x - L.x, z - L.z) < R + 1.5);
        return { x: x, z: z };
      }
      function addBerry(x, z, y) {
        if (berries.length >= MAXBERRY - 8) return;
        berries.push({ x: x, z: z, y: y == null ? 7 : y, vy: 0, c: (Math.random() * 3) | 0, ph: Math.random() * TAU });
      }

      /* ---------------- урон половнику ---------------- */
      function hurt(p, dmg, x, y, z) {
        if (dead) return;
        hp = Math.max(0, hp - dmg); dbg.dmg += dmg;
        points(p, dmg, x, y, z);
        L.flash = 0.18; L.squash = Math.max(L.squash, 0.14);
        fx.burst('stars', { x: x, y: y, z: z }, { n: 4, power: 0.55 });
        fx.burst('drops', { x: x, y: y, z: z }, { color: '#EEF3FA', n: 5, power: 0.5 });
        G.sfx('clunk', { vol: 0.4, pitch: rnd(0.9, 1.4) });
        trauma = Math.min(1, trauma + 0.07);
        if (hurtSayT <= 0 && A.st !== 'warn') { speak(any(SAY.hurt), 0.9); hurtSayT = 2.2; }
        var s = hp > hpMax * 0.66 ? 1 : (hp > hpMax * 0.33 ? 2 : 3);
        if (s > stage && hp > 0) {
          stage = s;
          if (s === 2) { announce('Половник злится! Всё быстрее', 2.2); speak('Ах так?!', 1.6); }
          else { announce('Половник закипел!', 2.2); speak(any(SAY.rage), 1.8); }
          G.sfx('whistle', { vol: 0.6, pitch: s === 3 ? 1.5 : 1 }); G.shake(8);
        }
        if (hp <= 0) die();
      }
      function die() {
        dead = true; dbg.dead = 1; dbg.winAt = G.time; deadT = 0;
        release(false);
        A.st = 'dead'; A.t = 0; A.list.length = 0; peas.length = 0; shots.length = 0;
        speak('Я… просто… суп…', 3); announce('ПОЛОВНИК ПОВЕРЖЕН! Всем +' + WIN_BONUS, 4);
        G.sfx('win', { vol: 0.8 }); G.shake(12); trauma = 1;
        for (var i = 0; i < G.players.length; i++) {
          var p = G.players[i], b = p.data.b; if (!b) continue;
          points(p, WIN_BONUS, b.x, 3, b.z, '#E0A100');
          p.data.stun = 0; p.data.J.celebrate(); emote(p, 'Ура!', 3);
        }
      }
      function fireworks(dt) {
        fireT -= dt;
        if (fireT > 0) return;
        fireT = 0.28;
        var x = rnd(-HX * 0.8, HX * 0.8), y = rnd(3, 7), z = rnd(-HZ * 0.7, HZ * 0.6), c = any(['#FF2D55', '#9B5DE5', '#FF9F1C', '#FFD23F']);
        fx.burst('drops', { x: x, y: y, z: z }, { color: c, n: 16, power: 1 });
        fx.burst('confetti', { x: x, y: y, z: z }, { n: 12, colors: [c, '#FFFFFF', '#FFD23F'] });
        fx.burst('ring', { x: x, y: 0.1, z: z }, { color: c, power: 0.8 });
        G.sfx('pop', { vol: 0.3, pitch: rnd(0.6, 1.2) });
      }

      /* ---------------- попали по желейке ---------------- */
      function hitPlayer(p, dx, dz, quiet) {
        var d = p.data, b = d.b;
        if (d.stun > 0 || d.inv > 0 || A.caught === p || dead) return false;
        d.stun = HIT_SIT; d.inv = HIT_SIT + 1.1;
        var l = Math.hypot(dx, dz) || 1;
        b.vx = dx / l * 9; b.vz = dz / l * 9; b.vy = 6;
        d.J.hit(0.9, dx / l, dz / l);
        dbg.hits++;
        points(p, -Math.min(HIT_COST, p.score), b.x, 2.8, b.z);
        if (d.berries) { for (var i = 0; i < d.berries; i++) addBerry(clamp(b.x + rnd(-2, 2), -HX + 1, HX - 1), clamp(b.z + rnd(-2, 2), -HZ + 1, HZ - 1), 2); d.berries = 0; }
        fx.burst('drops', { x: b.x, y: 1.2, z: b.z }, { color: p.color || '#FF4F79', n: 12, power: 0.8 });
        fx.burst('stars', { x: b.x, y: 2, z: b.z }, { n: 4, power: 0.6 });
        emote(p, any(OUCH), 1.3);
        if (!quiet) G.sfx('splat', { vol: 0.55, pitch: rnd(0.9, 1.3) });
        G.buzz(p, 200);
        trauma = Math.min(1, trauma + 0.2);
        return true;
      }
      function dodge(p) { dbg.dodges++; points(p, 1); var b = p.data.b; if (!p.bot) popAt('Увернулся!', b.x, 3.4, b.z, '#1E9E8F'); }

      /* ---------------- атаки ---------------- */
      function speed() { return stage === 1 ? 1 : stage === 2 ? 0.86 : 0.76; }
      function alivePick() {
        var list = G.players.filter(function (p) { return p.data.b && p.data.stun <= 0; });
        if (!list.length) list = G.players;
        return any(list);
      }
      function nextKind() {
        if (!bag.length) {
          bag = ['slam', 'slam', 'sweep', 'scoop', 'peas', MAP.special];
          for (var i = bag.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
        }
        var k = bag.pop();
        if (count === 0) k = 'slam';
        count++;
        return k;
      }
      function setState(st, dur) { A.st = st; A.t = 0; A.dur = dur; A.x0 = L.x; A.z0 = L.z; A.h0 = L.h; }
      function startAttack(kind) {
        var i, p = alivePick(), b = p.data.b;
        A.kind = kind; A.target = p; A.hits = 0; A.list.length = 0;
        dbg.attacks[kind] = (dbg.attacks[kind] || 0) + 1;
        A.x = clamp(b.x, -HX + 2, HX - 2); A.z = clamp(b.z, -HZ + 2, HZ - 2);
        for (i = 0; i < G.players.length; i++) G.players[i].data.near = false;
        speak(any(SAY[kind]), 1.3);
        var k = speed();
        if (kind === 'slam') setState('warn', 1.35 * Math.max(0.74, k));
        else if (kind === 'scoop') setState('warn', 1.25 * Math.max(0.76, k));
        else if (kind === 'sweep') {
          A.dir = Math.random() < 0.5 ? 1 : -1; A.hw = R * 0.95;
          A.z = clamp(b.z, -HZ + A.hw, HZ - A.hw);
          setState('warn', 1.3 * Math.max(0.76, k));
        } else if (kind === 'peas') {
          setState('rain', 3.2);
          A.cd = 0.1;
        } else if (kind === 'flame') {
          var order = BURNERS.slice().sort(function () { return Math.random() - 0.5; });
          var m = 2 + stage;
          A.list.push({ x: A.x, z: A.z, r: 2.5 });
          for (i = 0; i < m; i++) if (Math.hypot(order[i].x - A.x, order[i].z - A.z) > 3) A.list.push(order[i]);
          setState('warn', 1.45 * Math.max(0.74, k));
        } else if (kind === 'spin') {
          A.x = L.x * 0.4; A.z = clamp(L.z * 0.3, -HZ * 0.3, HZ * 0.3); A.hw = Math.min(HZ * 0.82, R * 2.5 + stage * 0.5);
          setState('warn', 1.5 * Math.max(0.74, k));
        }
        G.sfx('tick', { vol: 0.6, pitch: 0.7 });
      }
      function goStuck(dur, label) {
        setState('stuck', dur);
        dbg.stuck++;
        A.gotHit = false;
        speak(label || any(SAY.stuck), 1.6);
        announce('Застрял! Бейте!', Math.min(1.6, dur));
        G.sfx('wobble', { vol: 0.45, pitch: 0.7 });
      }
      function restIdle() { setState('idle', (stage === 1 ? 1.1 : stage === 2 ? 0.7 : 0.45)); A.kind = ''; }

      function impact(x, z, r, power) {
        fx.burst('ring', { x: x, y: 0.1, z: z }, { color: '#FFFFFF', power: 1 });
        fx.burst('dust', { x: x, y: 0, z: z }, { power: power, n: 14 });
        for (var i = 0; i < 8; i++) fx.burst('dust', { x: x + Math.cos(i * TAU / 8) * r, y: 0, z: z + Math.sin(i * TAU / 8) * r }, { power: 0.5, n: 2 });
        G.sfx('splat', { vol: 0.7, pitch: 0.55 }); G.sfx('clunk', { vol: 0.7, pitch: 0.6 });
        G.shake(9 * power); trauma = Math.min(1, trauma + 0.45 * power);
        for (i = 0; i < berries.length; i++) { var be = berries[i]; if (Math.hypot(be.x - x, be.z - z) < r + 3) be.vy = 5; }
      }
      // кто в круге — получает, кто был рядом и увернулся — очко
      function strikeCircle(x, z, r, reach) {
        var got = 0;
        for (var i = 0; i < G.players.length; i++) {
          var p = G.players[i], b = p.data.b; if (!b || A.caught === p) continue;
          var d = Math.hypot(b.x - x, b.z - z);
          if (d < r + 0.45 && b.y - b.r < reach) { if (hitPlayer(p, b.x - x || 0.1, b.z - z)) got++; }
          else if (p.data.near && p.data.stun <= 0) dodge(p);
        }
        return got;
      }
      function markNear(x, z, r) {
        for (var i = 0; i < G.players.length; i++) { var b = G.players[i].data.b; if (b && Math.hypot(b.x - x, b.z - z) < r + 0.3) G.players[i].data.near = true; }
      }

      function release(rescued, hero) {
        var p = A.caught; if (!p) return;
        A.caught = null;
        var d = p.data, b = d.b;
        b.off = false; b.x = clamp(L.x + rnd(-1, 1), -HX + 1, HX - 1); b.z = clamp(L.z + R + 1.2, -HZ + 1, HZ - 1); b.y = 3;
        b.vx = rnd(-3, 3); b.vz = rnd(3, 6); b.vy = 9;
        d.inv = 2;
        if (rescued) {
          dbg.rescues++;
          emote(p, 'Спасибо!', 1.5); d.J.celebrate();
          if (hero) { points(hero, 6, hero.data.b.x, 3.4, hero.data.b.z, '#9B5DE5'); emote(hero, 'Своих не варим!', 1.6); }
          popAt('Спасли!', L.x, 4, L.z, '#9B5DE5');
          G.sfx('fanfare', { vol: 0.45, pitch: 1.3 });
        }
      }
      function rescueHit(hero, amount) {
        A.free -= amount; L.squash = 0.2; L.flash = 0.15;
        G.sfx('clunk', { vol: 0.5, pitch: 1.5 });
        fx.burst('stars', { x: L.x, y: L.h + 1.5, z: L.z + R * 0.7 }, { n: 4, power: 0.5 });
        if (A.free <= 0) { release(true, hero !== A.caught ? hero : null); goStuck(2.0, 'Мой ужин!'); }
      }

      /* ---------------- машина состояний половника ---------------- */
      function moveTo(x, z, h, k) { L.x += (x - L.x) * k; L.z += (z - L.z) * k; L.h += (h - L.h) * k; }
      function updateBoss(dt) {
        var i, p, b, t, k;
        A.t += dt; t = A.t; k = clamp(t / A.dur, 0, 1);
        L.tilt += (-0.42 - L.tilt) * Math.min(1, dt * 5);
        L.roll *= Math.exp(-4 * dt);
        if (A.st === 'idle' || A.st === 'intro') {
          moveTo(Math.sin(clock * 0.9) * HX * 0.3, -HZ * 0.45 + Math.cos(clock * 1.3) * 1.2, 5 + Math.sin(clock * 2.2) * 0.5, Math.min(1, dt * 3));
          L.roll = Math.sin(clock * 2) * 0.12;
          if (k >= 1) startAttack(nextKind());
          return;
        }
        var e = k * k * (3 - 2 * k);
        if (A.st === 'warn') {
          if (A.kind === 'slam' || A.kind === 'scoop') {
            // сначала целится за жертвой, потом замирает — есть время отбежать
            if (k < 0.45 && A.target.data.b) {
              var tb = A.target.data.b, f = Math.min(1, dt * 6);
              A.x += (clamp(tb.x, -HX + 2, HX - 2) - A.x) * f; A.z += (clamp(tb.z, -HZ + 2, HZ - 2) - A.z) * f;
            }
            if (A.kind === 'slam') { moveTo(A.x, A.z, 7 + (k > 0.75 ? (k - 0.75) * 6 : 0), Math.min(1, dt * 6)); L.tilt = -0.42 + 0.5 * e; }
            else { moveTo(A.x, A.z - R * 1.2 * (1 - e), 4.2, Math.min(1, dt * 6)); L.tilt = -0.42 - 0.6 * e; }
            markNear(A.x, A.z, strikeR() + 1.2);
          } else if (A.kind === 'sweep') {
            moveTo(-A.dir * (HX + R * 0.6), A.z, 0.6, Math.min(1, dt * 4));
            L.roll = A.dir * 0.4 * e;
          } else if (A.kind === 'flame') {
            moveTo(0, -HZ * 0.6, 6, Math.min(1, dt * 3)); L.roll = Math.sin(clock * 9) * 0.1;
            for (i = 0; i < A.list.length; i++) markNear(A.list[i].x, A.list[i].z, A.list[i].r + 0.8);
          } else if (A.kind === 'spin') {
            moveTo(A.x, A.z, 0.7, Math.min(1, dt * 4)); L.spin += dt * 10 * e;
            markNear(A.x, A.z, A.hw + 1);
          }
          if (k >= 1) {
            if (A.kind === 'slam') setState('strike', 0.16);
            else if (A.kind === 'scoop') setState('strike', 0.22);
            else if (A.kind === 'sweep') { setState('strike', (HX * 2 + R * 1.2) / (20 + stage * 3)); L.x = -A.dir * (HX + R * 0.6); A.x0 = L.x; L.z = A.z; G.sfx('whoosh', { vol: 0.8, pitch: 0.5 }); }
            else if (A.kind === 'flame') {
              setState('burn', 0.8);
              for (i = 0; i < A.list.length; i++) { var bu = A.list[i]; strikeCircle(bu.x, bu.z, bu.r, 1.4); fx.burst('stars', { x: bu.x, y: 1, z: bu.z }, { color: '#FF8A00', n: 8, power: 1 }); }
              G.sfx('sizzle', { vol: 0.9 }); trauma = Math.min(1, trauma + 0.3);
            } else if (A.kind === 'spin') { setState('whirl', 1.3); G.sfx('whoosh', { vol: 0.8, pitch: 0.8 }); }
          }
        } else if (A.st === 'strike') {
          if (A.kind === 'slam') {
            L.x = A.x; L.z = A.z; L.h = A.h0 * (1 - k * k);
            L.tilt = 0.1;
            if (k >= 1) {
              L.h = 0; L.squash = 0.45;
              impact(A.x, A.z, strikeR(), 1);
              if (strikeCircle(A.x, A.z, strikeR(), 2.4)) { setState('up', 0.5); speak('Ха! Попал!', 1); }
              else goStuck(2.9 - stage * 0.2);
            }
          } else if (A.kind === 'scoop') {
            L.x = A.x; L.z = A.z - R * 0.6 * (1 - k); L.h = A.h0 * (1 - e); L.tilt = -0.9 + 0.7 * e;
            if (k >= 1) {
              L.h = 0;
              var best = null, bd = strikeR() + 0.45;
              for (i = 0; i < G.players.length; i++) {
                p = G.players[i]; b = p.data.b; if (!b || p.data.inv > 0 || b.y - b.r > 1.2) continue;
                var dd = Math.hypot(b.x - A.x, b.z - A.z);
                if (dd < bd) { bd = dd; best = p; }
              }
              for (i = 0; i < G.players.length; i++) { p = G.players[i]; if (p !== best && p.data.near && p.data.b) dodge(p); }
              impact(A.x, A.z, strikeR(), 0.5);
              if (best) {
                A.caught = best; A.free = G.players.length > 1 ? FREE_HP : 2; best.data.b.off = true; best.data.stun = 0; dbg.caught++;
                setState('carry', HOLD_T);
                emote(best, 'Вытащите меня!', HOLD_T); G.buzz(best, 300); G.sfx('slurp', { vol: 0.8 });
                announce(best.name + ' в половнике! Колотите!', 2.6); speak('Попалась, ягодка!', 1.5);
              } else goStuck(2.6 - stage * 0.15);
            }
          } else if (A.kind === 'sweep') {
            var nx = A.x0 + (A.dir * (HX + R * 0.6) - A.x0) * k, ox = L.x;
            L.x = nx; L.z = A.z; L.h = 0.05; L.roll = A.dir * 0.45;
            if (Math.random() < dt * 40) fx.burst('dust', { x: nx - A.dir * R, y: 0, z: A.z + rnd(-A.hw, A.hw) }, { power: 0.6, n: 3 });
            for (i = 0; i < G.players.length; i++) {
              p = G.players[i]; b = p.data.b; if (!b || Math.abs(b.z - A.z) > A.hw + 0.35) continue;
              var front = nx + A.dir * R * 0.75, was = ox - A.dir * R * 0.75;
              if ((b.x - was) * A.dir > 0 && (front - b.x) * A.dir > 0) {
                if (b.y - b.r < 0.9) { if (hitPlayer(p, A.dir, rnd(-0.4, 0.4))) A.hits++; }
                else if (!p.data.near) { p.data.near = true; dodge(p); fx.burst('stars', { x: b.x, y: 2, z: b.z }, { n: 3, power: 0.3 }); }
              }
            }
            if (k >= 1) {
              L.x = clamp(L.x, -HX + R * 0.5, HX - R * 0.5);
              if (A.hits) { setState('up', 0.5); speak('Подмёл!', 1); }
              else goStuck(2.7 - stage * 0.2, 'Занесло…');
            }
          }
        } else if (A.st === 'carry') {
          moveTo(Math.sin(A.t * 1.4) * HX * 0.35, Math.cos(A.t * 1.1) * HZ * 0.25 - HZ * 0.15, 1.1 + Math.sin(A.t * 7) * 0.25, Math.min(1, dt * 2.5));
          L.roll = Math.sin(A.t * 5) * 0.14; L.tilt = -0.1;
          p = A.caught;
          if (!p) { restIdle(); return; }
          if (p.inp.aPressed || p.inp.bPressed) rescueHit(p, 0.25);
          if (A.caught && k >= 1) {
            b = p.data.b; var bx = L.x, bz = L.z;
            release(false); b.x = clamp(bx, -HX + 1, HX - 1); b.z = clamp(bz + R + 1, -HZ + 1, HZ - 1);
            p.data.inv = 0; hitPlayer(p, 0.2, 1);
            popAt('Буль! Компот!', b.x, 3.6, b.z, '#B8234E'); fx.burst('drops', { x: b.x, y: 2, z: b.z }, { color: '#B8234E', n: 24, power: 1 });
            G.sfx('slurp', { vol: 0.8, pitch: 0.6 }); speak('Наваристо!', 1.4);
            setState('up', 0.8);
          }
        } else if (A.st === 'rain') {
          moveTo(0, -HZ * 0.5, 6, Math.min(1, dt * 4)); L.roll = Math.sin(clock * 14) * 0.25; L.tilt = 0.15;
          A.cd -= dt;
          if (A.cd <= 0 && A.t < A.dur - 1.2) {
            A.cd = (stage === 1 ? 0.3 : stage === 2 ? 0.23 : 0.18) / Math.sqrt(roomy);
            var sp = freeSpot();
            if (Math.random() < 0.45) { var q = alivePick().data.b; sp.x = clamp(q.x + q.vx * 0.3, -HX + 1, HX - 1); sp.z = clamp(q.z + q.vz * 0.3, -HZ + 1, HZ - 1); }
            if (peas.length < MAXPEA) peas.push({ x: sp.x, z: sp.z, t: 0, dur: 1.15, y: 14 });
          }
          if (k >= 1 && !peas.length) goStuck(2.2, 'Уф, отсыпался…');
        } else if (A.st === 'burn') {
          for (i = 0; i < A.list.length; i++) if (Math.random() < dt * 14) fx.burst('stars', { x: A.list[i].x + rnd(-1.5, 1.5), y: 0.5, z: A.list[i].z + rnd(-1.5, 1.5) }, { color: '#FFB627', n: 2, power: 0.5 });
          if (k >= 1) goStuck(2.6, 'Фух, жарко…');
        } else if (A.st === 'whirl') {
          L.spin += dt * 17; L.h = 0.5; L.tilt = 0;
          var rr = A.hw;
          for (i = 0; i < G.players.length; i++) {
            p = G.players[i]; b = p.data.b; if (!b) continue;
            var sx = b.x - L.x, sz = b.z - L.z;
            if (Math.hypot(sx, sz) < rr && b.y - b.r < 2 && hitPlayer(p, sx - sz * 0.8, sz + sx * 0.8)) A.hits++;
          }
          if (Math.random() < dt * 30) { var a = clock * 17; fx.burst('dust', { x: L.x + Math.cos(a) * rr, y: 0, z: L.z + Math.sin(a) * rr }, { power: 0.6, n: 3 }); }
          if (k >= 1) {
            for (i = 0; i < G.players.length; i++) { p = G.players[i]; if (p.data.near && p.data.stun <= 0 && p.data.inv <= 0) dodge(p); }
            goStuck(2.8, 'Голова кружится…');
          }
        } else if (A.st === 'stuck') {
          L.h += (-0.25 - L.h) * Math.min(1, dt * 12);
          L.tilt = 0.05; L.roll = Math.sin(A.t * 11) * 0.07 * (k > 0.6 ? 2 : 1);
          if (Math.random() < dt * 5) fx.burst('stars', { x: L.x + rnd(-R, R), y: 2.6, z: L.z }, { n: 1, power: 0.25 });
          if (k >= 1) { G.sfx('boing', { vol: 0.5, pitch: 0.5 }); setState('up', 0.5); }
        } else if (A.st === 'up') {
          moveTo(L.x * 0.9, -HZ * 0.45, 5, Math.min(1, dt * 5));
          if (k >= 1) restIdle();
        } else if (A.st === 'dead') {
          deadT += dt;
          L.spin += dt * Math.max(0, 14 - deadT * 5); L.tilt = Math.min(2.7, deadT * 1.6); L.h = Math.max(0, L.h - dt * 4);
        }
      }
      function strikeR() { return A.kind === 'scoop' ? R * 1.05 : R * 1.25; }

      /* ---------------- горох, ягоды, броски ---------------- */
      function updateThings(dt, live) {
        var i, j, p, d, b, o;
        for (i = peas.length - 1; i >= 0; i--) {
          o = peas[i]; o.t += dt; var k = o.t / o.dur;
          o.y = k < 0.45 ? 16 : 14 * (1 - (k - 0.45) / 0.55) + 0.5;
          if (k >= 1) {
            for (j = 0; j < G.players.length; j++) { p = G.players[j]; b = p.data.b; if (!b) continue; var dd = Math.hypot(b.x - o.x, b.z - o.z); if (dd < 1.55 && b.y - b.r < 1.6) hitPlayer(p, b.x - o.x || 0.1, b.z - o.z, true); }
            fx.burst('drops', { x: o.x, y: 0.4, z: o.z }, { color: '#7BCB3A', n: 7, power: 0.6 });
            G.sfx('plop', { vol: 0.3, pitch: rnd(0.8, 1.4) });
            peas.splice(i, 1);
          }
        }
        for (i = shots.length - 1; i >= 0; i--) {
          o = shots[i]; o.t += dt;
          var f = Math.min(1, o.t / o.dur), ty = L.h + R * 0.7;
          o.x = o.x0 + (L.x - o.x0) * f; o.z = o.z0 + (L.z + R * 0.5 - o.z0) * f; o.y = o.y0 + (ty - o.y0) * f + Math.sin(f * PI) * 2.2;
          if (f >= 1) {
            shots.splice(i, 1);
            if (A.caught && A.caught !== o.p) rescueHit(o.p, 1.5);
            hurt(o.p, A.st === 'stuck' ? 3 : 2, o.x, o.y, o.z);
          }
        }
        if (live && !dead) {
          berryT -= dt;
          if (berryT <= 0 && berries.length < 3 + G.players.length) {
            berryT = 2.4 / Math.sqrt(G.players.length);
            var s = freeSpot(); addBerry(s.x, s.z);
          }
        }
        for (i = berries.length - 1; i >= 0; i--) {
          o = berries[i];
          o.vy -= 26 * dt; o.y += o.vy * dt;
          if (o.y < 0.45) { o.y = 0.45; o.vy = o.vy < -4 ? -o.vy * 0.35 : 0; }
          if (!live || o.y > 2) continue;
          for (j = 0; j < G.players.length; j++) {
            p = G.players[j]; d = p.data; b = d.b;
            if (!b || d.stun > 0 || A.caught === p || d.berries >= CARRY || Math.hypot(b.x - o.x, b.z - o.z) > 1.35) continue;
            d.berries++; berries.splice(i, 1);
            d.J.squash(0.25); G.sfx('grab', { vol: 0.35, pitch: 1 + d.berries * 0.15 });
            break;
          }
        }
      }

      /* ---------------- Б: бросок или удар ---------------- */
      function action(p) {
        var d = p.data, b = d.b;
        var dx = L.x - b.x, dz = L.z - b.z, dd = Math.hypot(dx, dz);
        var reach = dd < R + 2.1 && L.h < 2.2;
        b.facing = Math.atan2(dx, dz);
        d.J.poke(dx, dz, 0.45);
        if (dead) return;
        if (reach && (A.st === 'stuck' || A.st === 'carry')) {
          d.cd = 0.32; dbg.punches++;
          G.sfx('whoosh', { vol: 0.3, pitch: 1.5 });
          if (A.st === 'carry') rescueHit(p, 1);
          hurt(p, 1, b.x + dx * 0.4, 2.2, b.z + dz * 0.4);
          if (Math.random() < 0.08) emote(p, any(HAPPY), 1);
        } else if (d.berries > 0) {
          d.berries--; d.cd = 0.4; dbg.throws++;
          shots.push({ p: p, t: 0, dur: 0.35 + dd * 0.012, x0: b.x, y0: 2.2, z0: b.z, x: b.x, y: 2.2, z: b.z, c: (Math.random() * 3) | 0 });
          G.sfx('throw', { vol: 0.45, pitch: 1.1 });
        } else {
          d.cd = 0.3; G.sfx('whoosh', { vol: 0.2, pitch: 1.7 });
          if (reach) popAt('Дзынь!', L.x, 3.5, L.z, '#8E83A3');
        }
      }

      /* ---------------- желейки ---------------- */
      function control(p, dt) {
        var d = p.data, b = d.b, inp = p.inp;
        d.cd -= dt; d.inv -= dt;
        if (d.stun > 0) {
          d.stun -= dt;
          if (b.grounded) { b.vx *= Math.exp(-7 * dt); b.vz *= Math.exp(-7 * dt); }
          return;
        }
        if (A.caught === p) return;
        if (K.move(b, inp, 0, { dt: dt, speed: SPEED, accel: 70, airAccel: 40, jump: JUMP, variable: false })) G.sfx('boing', { vol: 0.3, pitch: rnd(0.9, 1.2) });
        if (inp.bPressed && d.cd <= 0) action(p);
      }
      var stepOpts = { gravity: -32, bounds: { minX: -HX, maxX: HX, minZ: -HZ, maxZ: HZ } };
      function pushFromBowl() {
        if (L.h > 1.4 || A.st === 'strike' || A.st === 'whirl') return;
        for (var i = 0; i < bodies.length; i++) {
          var b = bodies[i]; if (b.off) continue;
          var dx = b.x - L.x, dz = b.z - L.z, d = Math.hypot(dx, dz), min = R + 0.7;
          if (d < min && b.y - b.r < 1.8) { if (d < 0.01) { dz = 1; d = 1; } b.x = L.x + dx / d * min; b.z = clamp(L.z + dz / d * min, -HZ + 1, HZ - 1); }
        }
      }
      function updateJellies(dt) {
        for (var i = 0; i < G.players.length; i++) {
          var p = G.players[i], d = p.data, b = d.b, J = d.J; if (!J) continue;
          if (d.emoT > 0) { d.emoT -= dt; if (d.emoT <= 0) d.emo = null; }
          if (A.caught === p) {
            b.x = L.x; b.z = L.z + 0.2; b.y = L.h + R * 0.55 + b.r + Math.abs(Math.sin(clock * 8)) * 0.35; b.vx = b.vy = b.vz = 0;
            J.update(dt, { x: b.x, y: b.y - b.r, z: b.z, vx: 0, vy: 0, vz: 0, grounded: true, facing: 0, ground: null });
          } else J.update(dt, { body: b, ground: 0 });
          var sit = d.stun > 0 ? Math.min(1, d.stun / 0.25) * Math.min(1, (HIT_SIT - d.stun) / 0.15) : 0;
          J.group.scale.set(1 + 0.45 * sit, 1 - 0.5 * sit, 1 + 0.45 * sit);
          J.group.visible = !(d.inv > 0 && d.stun <= 0 && !dead && Math.floor(clock * 12) % 3 === 0);
        }
      }

      /* ---------------- модель половника и предупреждения ---------------- */
      var tintA = new THREE.Color(1, 1, 1), tintRage = K.color('#FF5A4F'), tintHit = new THREE.Color(1.6, 1.6, 1.6);
      function updateModel(dt) {
        L.squash *= Math.exp(-7 * dt); L.flash -= dt; hurtSayT -= dt;
        var rise = L.rise = Math.min(1, L.rise + dt * 0.9);
        var huff = stage === 3 && !dead ? Math.sin(clock * 11) * 0.05 : Math.sin(clock * 2.5) * 0.015;
        boss.position.set(L.x, L.h + R * 0.85 - (1 - rise) * 12, L.z);
        bowl.rotation.set(L.tilt, 0, L.roll);
        bowl.scale.set(1 + L.squash * 0.5 + huff * 0.5, 1 - L.squash + huff, 1 + L.squash * 0.5 + huff * 0.5);
        spinG.rotation.y = L.spin;
        face.rotation.y = A.st === 'whirl' ? L.spin : 0;
        bowlMat.color.lerp(L.flash > 0 ? tintHit : (stage === 3 && !dead ? tintRage : tintA), Math.min(1, dt * (L.flash > 0 ? 30 : 5)));
        // морда
        var stuck = A.st === 'stuck' || dead, look = A.target && A.target.data.b;
        var lx = look ? clamp((look.x - L.x) / 8, -1, 1) : 0, lz = look ? clamp((look.z - L.z) / 8, -1, 1) : 0;
        var blink = (clock % 3.1) < 0.12 ? 0.15 : 1;
        for (var i = 0; i < 2; i++) {
          var s = i ? 1 : -1, ex = s * R * 0.37;
          if (stuck) pupils[i].position.set(ex + Math.cos(clock * 9 * s) * R * 0.12, R * 0.3 + Math.sin(clock * 9 * s) * R * 0.05, R * 1.2 + Math.sin(clock * 9 * s) * R * 0.06);
          else pupils[i].position.set(ex + lx * R * 0.12, R * 0.3 - lz * R * 0.06, R * 1.2 + lz * R * 0.07);
          eyes[i].scale.set(R * 0.3, R * 0.3 * blink, R * 0.3);
          brows[i].rotation.z = stuck ? -s * 0.35 : s * (0.25 + stage * 0.12);
          brows[i].position.y = R * (0.52 + (A.st === 'warn' ? 0.07 : 0));
        }
        var open = A.st === 'warn' || A.st === 'carry' ? 0.2 : (stage === 3 ? 0.14 + Math.abs(Math.sin(clock * 11)) * 0.06 : 0.07);
        mouth.scale.y += (R * open - mouth.scale.y) * Math.min(1, dt * 12);
        // ручка
        v.set(L.x, L.h + R * 0.85 - (1 - rise) * 12, L.z - R * 0.9);
        v2.copy(anchor); v2.x = L.x * 0.35;
        hook.position.set(v2.x, v2.y + R * 0.4, v2.z);
        sv.copy(v2).sub(v); var len = sv.length();
        handle.position.copy(v).addScaledVector(sv, 0.5); handle.scale.set(1, len, 1);
        handle.quaternion.setFromUnitVectors(UP, sv.divideScalar(len));
        shadow.position.set(L.x, 0.035, L.z); shadow.scale.setScalar(R * (1.05 - clamp(L.h, 0, 8) * 0.05)); shadowM.opacity = 0.32 - clamp(L.h, 0, 8) * 0.018;
        if (stage === 3 && !dead && Math.random() < dt * 9) fx.burst('dust', { x: L.x + (Math.random() < 0.5 ? -R : R), y: L.h + R, z: L.z + R * 0.4 }, { power: 0.5, n: 2 });
      }
      function updateWarnings() {
        var i, k = clamp(A.t / A.dur, 0, 1);
        nDisc = 0;
        for (i = 0; i < 4; i++) strip[i].visible = false;
        if (A.st === 'warn' || A.st === 'strike') {
          var kk = A.st === 'strike' ? 1 : k;
          if (A.kind === 'slam') disc(A.x, A.z, strikeR(), kk, 'slam');
          else if (A.kind === 'scoop') disc(A.x, A.z, strikeR(), kk, 'scoop');
          else if (A.kind === 'sweep') drawStrip(A.z, A.hw, A.dir, kk);
          else if (A.kind === 'flame') for (i = 0; i < A.list.length; i++) disc(A.list[i].x, A.list[i].z, A.list[i].r, kk, 'flame');
          else if (A.kind === 'spin') disc(A.x, A.z, A.hw, kk, 'slam');
        } else if (A.st === 'burn') for (i = 0; i < A.list.length; i++) disc(A.list[i].x, A.list[i].z, A.list[i].r * (1 + Math.sin(clock * 30) * 0.05), 1, 'flame');
        else if (A.st === 'whirl') disc(L.x, L.z, A.hw, 1, 'slam');
        for (i = 0; i < peas.length; i++) disc(peas[i].x, peas[i].z, 1.45, peas[i].t / peas[i].dur, 'pea');
        for (i = nDisc; i < discs.length; i++) discs[i].ring.visible = discs[i].fill.visible = false;
      }
      function updateInstances() {
        var i, j, o, p, d;
        nB = 0; nP = 0;
        for (i = 0; i < berries.length && nB < MAXBERRY; i++) { o = berries[i]; inst(iBerry, nB++, o.x, o.y + Math.sin(clock * 4 + o.ph) * 0.08, o.z, 1, BCOL[o.c]); }
        for (i = 0; i < shots.length && nB < MAXBERRY; i++) { o = shots[i]; inst(iBerry, nB++, o.x, o.y, o.z, 1.15, BCOL[o.c]); }
        for (i = 0; i < G.players.length; i++) {
          p = G.players[i]; d = p.data; if (!d.b) continue;
          for (j = 0; j < d.berries && nB < MAXBERRY; j++) { var a = clock * 3 + j * TAU / CARRY; inst(iBerry, nB++, d.b.x + Math.cos(a) * 1.15, d.b.y + 0.3, d.b.z + Math.sin(a) * 1.15, 0.75, BCOL[j]); }
        }
        for (i = 0; i < peas.length && nP < MAXPEA; i++) { o = peas[i]; if (o.y < 15) inst(iPea, nP++, o.x, o.y, o.z, 1, PEA, 1.2); }
        if (A.st === 'burn') for (i = 0; i < A.list.length; i++) for (j = 0; j < 5 && nP < MAXPEA; j++) {
          var an = j * TAU / 5 + i, h = 0.7 + Math.abs(Math.sin(clock * 13 + j * 2 + i)) * 0.7, rad = j ? A.list[i].r * 0.6 : 0;
          inst(iPea, nP++, A.list[i].x + Math.cos(an) * rad, h * 0.6, A.list[i].z + Math.sin(an) * rad, 1.1, FIRE[j % 2], h * 1.6);
        }
        iBerry.count = nB; iPea.count = nP;
        iBerry.instanceMatrix.needsUpdate = iPea.instanceMatrix.needsUpdate = true;
        iBerry.instanceColor.needsUpdate = iPea.instanceColor.needsUpdate = true;
      }
      function stepAll(dt, live) {
        var i;
        clock += dt;
        sayT -= dt; bannerT -= dt;
        for (i = 0; i < G.players.length; i++) { var p = G.players[i]; if (live) control(p, dt); else { var b = p.data.b; if (b) { b.vx *= 0.85; b.vz *= 0.85; } } }
        if (live) updateBoss(dt);
        else if (dead) updateBoss(dt);
        else { L.h = 5 + Math.sin(clock * 2.2) * 0.5; L.x = Math.sin(clock * 0.8) * HX * 0.2; L.roll = Math.sin(clock * 2) * 0.12; L.tilt = -0.42; }
        K.step(bodies, dt, stepOpts);
        pushFromBowl();
        updateThings(dt, live);
        updateJellies(dt);
        updateModel(dt);
        updateWarnings();
        updateInstances();
        if (dead) fireworks(dt);
        fx.update(dt);
      }

      /* ---------------- боты ---------------- */
      // есть ли угроза в точке; куда из неё бежать (пишет в esc)
      var esc = { x: 0, z: 0 };
      function away(x, z, cx, cz, r) {
        var dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d >= r) return false;
        if (d < 0.1) { dx = -cx || 1; dz = -cz || 1; d = Math.hypot(dx, dz); }
        var tx = cx + dx / d * (r + 1.5), tz = cz + dz / d * (r + 1.5);
        if (Math.abs(tx) > HX - 1) { tx = clamp(tx, -HX + 1, HX - 1); dz += dz >= 0 ? d : -d; tz = cz + (dz >= 0 ? 1 : -1) * (r + 1.5); }
        if (Math.abs(tz) > HZ - 1) { tz = clamp(tz, -HZ + 1, HZ - 1); tx = clamp(cx + (dx >= 0 ? 1 : -1) * (r + 1.5), -HX + 1, HX - 1); }
        esc.x = tx; esc.z = tz;
        return true;
      }
      function danger(b) {
        var i;
        for (i = 0; i < peas.length; i++) if (peas[i].t > 0.15 && away(b.x, b.z, peas[i].x, peas[i].z, 2)) return true;
        if (A.st === 'warn' || A.st === 'strike') {
          if ((A.kind === 'slam' || A.kind === 'scoop') && away(b.x, b.z, A.x, A.z, strikeR() + 0.9)) return true;
          if (A.kind === 'spin' && away(b.x, b.z, A.x, A.z, A.hw + 0.9)) return true;
          if (A.kind === 'flame') for (i = 0; i < A.list.length; i++) if (away(b.x, b.z, A.list[i].x, A.list[i].z, A.list[i].r + 0.7)) return true;
        }
        if (A.st === 'whirl' && away(b.x, b.z, L.x, L.z, A.hw + 0.9)) return true;
        return false;
      }
      // у каждого своё место вокруг половника — не лезут друг другу на головы
      function ringSpot(d) {
        var a = d.idx * TAU / n + 0.3, x = L.x + Math.sin(a) * (R + 1.75), z = L.z + Math.cos(a) * (R + 1.75);
        if (Math.abs(x) > HX - 0.9) x = L.x - Math.sin(a) * (R + 1.75);
        if (Math.abs(z) > HZ - 0.9) z = L.z - Math.cos(a) * (R + 1.75);
        esc.x = x; esc.z = z;
      }
      function botBrain(p, dt) {
        var d = p.data, b = d.b, inp = p.inp, wasA = inp.a, wasB = inp.b, i;
        inp.a = false; inp.b = false;
        if (!b || d.stun > 0) { inp.x = inp.y = 0; return; }
        if (A.caught === p) { inp.x = inp.y = 0; if (!wasB && Math.random() < dt * (2 + 4 * LV)) inp.b = true; return; }
        // на каждую новую атаку — своя реакция: кто-то зазевается
        if (d.seen !== count) { d.seen = count; d.react = rnd(0.1, 0.3) + (1 - LV) * 0.45; d.sleep = Math.random() < 0.3 - LV * 0.25; d.jumpAt = rnd(1.6, 3.4) + (Math.random() < 0.45 - LV * 0.4 ? rnd(-2, 3) : 0); d.off = rnd(-1.4, 1.4); }
        var tx = b.x, tz = b.z, stop = 0.3, hit = false;
        var hot = (A.st === 'warn' || A.st === 'strike' || A.st === 'whirl' || peas.length) && !d.sleep && (A.t > d.react || A.st !== 'warn');
        if (hot && danger(b)) { tx = esc.x; tz = esc.z; }
        else if (A.kind === 'sweep' && (A.st === 'warn' || A.st === 'strike') && Math.abs(b.z - A.z) < A.hw + 0.5) {
          // уйти из полосы, если близко к краю, иначе ждать и прыгать
          var edge = b.z > A.z ? A.z + A.hw + 1.4 : A.z - A.hw - 1.4;
          if (A.st === 'warn' && Math.abs(edge - b.z) < 2.6 && Math.abs(edge) < HZ - 0.8 && !d.sleep) { tz = edge; }
          else if (A.st === 'strike' && !d.sleep) {
            var gap = (b.x - L.x) * A.dir - R * 0.75;
            if (gap > 0 && gap < d.jumpAt + 1.5 && b.grounded && !wasA) inp.a = true;
          }
        } else if (A.st === 'carry' && A.caught) {
          ringSpot(d); tx = esc.x; tz = esc.z; stop = 0.5;
          if (d.berries > 0 && Math.hypot(b.x - L.x, b.z - L.z) > R + 3) hit = Math.random() < dt * (1 + 3 * LV);
          else hit = Math.hypot(b.x - L.x, b.z - L.z) < R + 2 && Math.random() < dt * (2 + 5 * LV);
        } else if (A.st === 'stuck') {
          ringSpot(d); tx = esc.x; tz = esc.z; stop = 0.5;
          if (A.t > d.react) hit = Math.hypot(b.x - L.x, b.z - L.z) < R + 2 ? Math.random() < dt * (2 + 5 * LV) : d.berries > 0 && Math.random() < dt * (1 + 2 * LV);
        } else {
          var best = null, bs = 1e9;
          if (d.berries < CARRY) for (i = 0; i < berries.length; i++) {
            var be = berries[i], dd = Math.hypot(be.x - b.x, be.z - b.z) + ((i * 7 + d.seed * 13) % 5);
            if (dd < bs) { bs = dd; best = be; }
          }
          if (best) { tx = best.x; tz = best.z; stop = 0; }
          else { tx = Math.cos(d.idx * TAU / n + clock * 0.3) * HX * 0.7; tz = Math.sin(d.idx * TAU / n + clock * 0.3) * HZ * 0.65; stop = 1; }
          if (d.berries > 0 && A.st !== 'warn') hit = Math.random() < dt * (d.berries >= CARRY ? 1.5 : 0.35 + 0.4 * LV);
        }
        var gx = tx - b.x, gz = tz - b.z, l = Math.hypot(gx, gz);
        // не толпиться
        var px = 0, pz = 0;
        for (i = 0; i < G.players.length; i++) {
          var q = G.players[i]; if (q === p || !q.data.b) continue;
          var ox = b.x - q.data.b.x, oz = b.z - q.data.b.z, od = Math.hypot(ox, oz);
          if (od < 4 && od > 0.01) { px += ox / od * (4 - od) / 3; pz += oz / od * (4 - od) / 3; }
        }
        if (l > stop) { gx /= l; gz /= l; } else { gx = 0; gz = 0; }
        var mag = 0.75 + 0.25 * LV;
        inp.x = clamp(gx * mag + px * 0.5, -1, 1); inp.y = clamp(gz * mag + pz * 0.5, -1, 1);
        if (hit && !wasB && d.cd <= 0) inp.b = true;
      }

      /* ---------------- 2D поверх ---------------- */
      var labels = [];
      function bubble(ctx, text, x, y, size) {
        ctx.font = size + 'px Pangolin, cursive';
        var w = ctx.measureText(text).width + 30, h = size + 18;
        x = clamp(x, w / 2 + 10, 1590 - w / 2); y = clamp(y, 160, 760);
        ctx.fillStyle = '#2B1A3D'; G.draw.rr(ctx, x - w / 2 + 4, y - h / 2 + 5, w, h, 16); ctx.fill();
        ctx.fillStyle = '#FFFFFF'; G.draw.rr(ctx, x - w / 2, y - h / 2, w, h, 16); ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = '#2B1A3D'; ctx.stroke();
        G.draw.text(ctx, text, x, y, { size: size, font: 'hand' });
      }

      return {
        start: function () {
          G.players.forEach(function (p, i) {
            var d = p.data, a = (i + 0.5) / n;
            p.score = 0;
            d.b = K.body({ x: (a - 0.5) * HX * 1.6, y: 0.95, z: HZ * 0.45 + (i % 2) * 2, r: 0.95, bounce: 0.1 }); d.b.tag = p;
            d.b.facing = PI;
            d.J = K.jelly(p.look, { r: 1.08, facing: PI });
            scene.add(d.J.group);
            d.berries = 0; d.stun = 0; d.inv = 0; d.cd = 0; d.emo = null; d.emoT = 0; d.near = false; d.seen = -1; d.seed = Math.random(); d.idx = i; d.off = 0; d.react = 0.3;
            d.J.update(0, { body: d.b }); d.J.spawn();
            bodies.push(d.b);
            labels.push({ x: 0, y: 0, w: 0, h: 24, dx: 0, dy: 0 });
          });
          for (var i = 0; i < 2 + Math.ceil(n / 2); i++) { var s = freeSpot(); addBerry(s.x, s.z, 0.45); }
          camUpdate(0, true);
          stepAll(0, false);
        },
        update: function (dt) {
          if (A.st === 'intro' && A.t === 0) { speak('Сегодня в меню компот!', 1.6); G.sfx('whistle', { vol: 0.5, pitch: 0.7 }); }
          stepAll(dt, true);
          camUpdate(dt, false);
          if (dead && deadT > 3.2 && !over) { over = true; G.finish(); }
        },
        idle: function (dt) {
          stepAll(dt, false);
          camUpdate(dt, false);
          if (!over) for (var i = 0; i < G.players.length; i++) if (G.players[i].data.J) G.players[i].data.J.lookAt(camera.position);
        },
        bot: botBrain,
        timeUp: function () {
          over = true;
          if (!dead) {
            release(false);
            peas.length = 0; A.st = 'idle'; A.t = 0; A.dur = 99; A.list.length = 0;
            speak('Ладно… компот из сухофруктов!', 4); announce('Половник уцелел!', 4);
            G.sfx('lose', { vol: 0.6 });
          }
          G.finish();
        },
        draw: function (ctx) {
          var D = G.draw, i, p, d, pr, t = G.time || 0;
          // полоса здоровья половника под таймером
          var x = 520, y = 86, w = 560, h = 24, k = hp / hpMax;
          ctx.fillStyle = '#2B1A3D'; D.rr(ctx, x - 1, y + 3, w + 8, h + 6, 15); ctx.fill();
          ctx.fillStyle = '#FFF8E7'; D.rr(ctx, x - 4, y - 3, w + 8, h + 6, 15); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#2B1A3D'; ctx.stroke();
          if (k > 0) { ctx.fillStyle = stage === 3 ? '#D7263D' : stage === 2 ? '#FF8A3D' : '#9B5DE5'; D.rr(ctx, x, y, Math.max(18, w * k), h, 11); ctx.fill(); }
          ctx.fillStyle = '#2B1A3D'; ctx.fillRect(x + w / 3 - 2, y, 4, h); ctx.fillRect(x + w * 2 / 3 - 2, y, 4, h);
          D.text(ctx, 'ПОЛОВНИК', x + w / 2, y + h / 2 + 1, { size: 19, color: '#FFFFFF', outline: 5, outlineColor: '#2B1A3D' });
          if (bannerT > 0) D.text(ctx, banner, 800, 144, { size: 30, color: '#FFE14D', outline: 8, outlineColor: '#2B1A3D' });
          // реплика половника
          if (sayT > 0) {
            pr = T3.project(v.set(L.x + R * 1.3, L.h + R * 1.6, L.z));
            if (pr.visible !== false) bubble(ctx, say, pr.x + 60, pr.y, 24);
          }
          // имена
          var m = 0;
          ctx.font = '21px Pangolin, cursive';
          for (i = 0; i < G.players.length; i++) {
            p = G.players[i]; d = p.data; var lb = labels[i]; lb.w = 0;
            if (!d.J) continue;
            d.J.top(v); pr = T3.project(v); if (pr.visible === false) continue;
            lb.x = pr.x; lb.y = pr.y - 6; lb.w = ctx.measureText(p.name).width + 8; m++;
          }
          if (m && K.declutter) K.declutter(labels, { gap: 2 });
          for (i = 0; i < G.players.length; i++) {
            p = G.players[i]; d = p.data; lb = labels[i]; if (!lb.w) continue;
            var lx = lb.x + (lb.dx || 0), ly = lb.y + (lb.dy || 0) - 12;
            D.text(ctx, p.name, lx, ly, { size: 21, font: 'hand', color: '#FFFFFF', outline: 5, outlineColor: darker(p.color) });
            if (d.emo) bubble(ctx, d.emo, lx, ly - 36, 21);
            else if (A.caught === p) bubble(ctx, 'Помогите!', lx, ly - 36, 21);
          }
          if (A.caught && A.st === 'carry') {
            pr = T3.project(v.set(L.x, 0.2, L.z + R + 1));
            var left = clamp(1 - A.t / A.dur, 0, 1), need = clamp(1 - A.free / (G.players.length > 1 ? FREE_HP : 2), 0, 1);
            ctx.fillStyle = '#FFF8E7'; D.rr(ctx, pr.x - 80, pr.y, 160, 22, 11); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#2B1A3D'; ctx.stroke();
            if (need > 0) { ctx.fillStyle = '#2EC4B6'; D.rr(ctx, pr.x - 77, pr.y + 3, Math.max(16, 154 * need), 16, 8); ctx.fill(); }
            D.text(ctx, 'выбить! ' + Math.ceil(left * A.dur), pr.x, pr.y + 11 + Math.sin(t * 10) * 2, { size: 19, font: 'hand' });
          }
          if (A.st === 'warn' && A.kind === 'sweep') {
            var blink = Math.floor(clock * 5) % 2 === 0;
            pr = T3.project(v.set(0, 0.2, A.z));
            D.text(ctx, A.dir > 0 ? 'ПРЫГАЙ! »»»' : '««« ПРЫГАЙ!', pr.x, pr.y, { size: blink ? 38 : 34, color: '#FFFFFF', outline: 8, outlineColor: '#D7263D' });
          }
        },
        destroy: function () {
          try { fx.dispose(); } catch (e) { /* уже освобождено */ }
          scene.traverse(function (o) { if (o.isLight && o.dispose) o.dispose(); });
          [shadowM, eyeW, eyeK, bowlMat, stripM, stripF, edgeM].concat(warnCols.slam, warnCols.scoop, warnCols.pea, warnCols.flame).forEach(function (m) { m.dispose(); });
          [discG, ringG, plane, ball, handleG].forEach(function (g) { g.dispose(); });
          K.dispose(scene);
          for (var i = 0; i < G.players.length; i++) { var d = G.players[i].data; if (d) { d.J = null; d.b = null; } }
          berries.length = shots.length = peas.length = bodies.length = 0;
          G.ladleState = null;
        },
      };
    },
  });
})();
