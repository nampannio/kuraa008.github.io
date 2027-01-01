/* ЖЕЛЕЙКИ — 3D-мини-игра «Большой забег по кухне» (2.5D: вид сбоку, как платформер).
   Бег по X, прыжки по Y. По Z — три мелкие дорожки, только чтобы 8 желеек не стояли друг в друге
   (джойстик вверх/вниз — сменить дорожку). Упал в пропасть — к последнему флажку.
   Отстал далеко — через пару секунд подтягиваем к флажку позади лидеров.
   Три карты (G.map): kitchen — через всю кухню, stove — плита и кастрюли, fridge — полки холодильника (скользко).
   Трасса собирается из общих кусков: камни-тарелки, доска со скалкой, мост, тосты, качели-масло, крышки-лифты,
   конфорки, батуты, полка с мельницей-венчиками, финиш-торт. Всё статичное — в нескольких мешах KIT3D.build. */
(function () {
  if (!window.ZH) return;

  ZH.registerGame({
    id: 'dash',
    dim: '3d',
    name: 'Большой забег по кухне',
    goal: 'Добеги до огромного торта первым! Прыгай по тарелкам, катайся на тостах и батутах. Упал — вернёшься к флажку.',
    controls: 'Джойстик — бег (вверх/вниз — другая дорожка). A — прыжок (держи — выше). B — рывок: длиннее прыжок и толчок соседа',
    pad: { layout: 'move', a: 'Прыжок', b: 'Рывок' },
    time: 90,
    elimination: false,
    showScores: false,
    maps: [
      { id: 'kitchen', name: 'Через всю кухню' },
      { id: 'stove', name: 'Плита и кастрюли' },
      { id: 'fridge', name: 'Полки холодильника' },
    ],

    create(G) {
      const THREE = G.three.THREE, K = window.KIT3D, P = K.part;
      const V3 = THREE.Vector3, PI = Math.PI;
      const GRAV = -32, SPEED = 8.2, JUMP = 12.6, FLOOR = -32;
      // дорожек 3, при 5–6 участниках 4, при 7–8 — 5. Трассу расширяем растяжкой по Z (SZ): камера смотрит сбоку,
      // лишних вызовов отрисовки нет, а ямы и препятствия от Z не зависят — проходимость та же.
      const NL = (G.roomy || 1) > 1.3 ? 5 : (G.roomy || 1) > 1 ? 4 : 3, GAP = NL > 3 ? 2.3 : 2;
      const LANES = Array.from({ length: NL }, (_, i) => (i - (NL - 1) / 2) * GAP);
      const SZ = (7.4 + (NL - 1) * GAP - 4) / 7.4, PITCH = 0.2 + (NL - 3) * 0.06;
      const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
      const rnd = (a, b) => a + Math.random() * (b - a);
      const MAP = ['kitchen', 'stove', 'fridge'].includes(G.map) ? G.map : 'kitchen';
      const TH = {
        kitchen: { fog: '#FFDDB8', bg: undefined, wall: '#FFF1D6', band: '#BFE9E4', tileA: '#F3E3C8', tileB: '#E2A77A' },
        stove: { fog: '#FFD3A8', bg: undefined, wall: '#FDF4EA', band: '#9FC7FF', tileA: '#E9E2DA', tileB: '#6E6478' },
        fridge: { fog: '#D3ECFF', bg: '#CFEAFF', wall: '#F4FBFF', band: '#DDEFFC', tileA: '#FFFFFF', tileB: '#CBE6F7' },
      }[MAP];

      const S = K.scene({ fogNear: 42, fogFar: 130, fogColor: TH.fog, bg: TH.bg, size: 22, mapSize: 1024, fov: 38 });
      const scene = S.scene, camera = S.camera, lights = S.lights;
      G.three.view(scene, camera);
      const fx = K.fx(scene, { groundAt: (x) => groundAt(x) });

      /* ---------------- общие геометрии и материалы ---------------- */
      const geos = [];
      const keepG = (g) => { geos.push(g); return g; };
      const G_CYL = keepG(new THREE.CylinderGeometry(1, 1, 1, 20, 1));
      const G_CYL8 = keepG(new THREE.CylinderGeometry(1, 1, 1, 10, 1));
      const G_CYLS = keepG(new THREE.CylinderGeometry(1, 1, 1, 10, 14));   // для полосок по высоте
      const G_SPH = keepG(new THREE.SphereGeometry(1, 14, 10));
      const G_CONE = keepG(new THREE.ConeGeometry(1, 1, 12));
      const boxes = {};
      function RB(w, h, d, r) {
        const k = w + ',' + h + ',' + d + ',' + r;
        return boxes[k] || (boxes[k] = keepG(K.rbox(w, h, d, r == null ? Math.min(0.22, w / 3, h / 3, d / 3) : r, 3)));
      }
      const PLATE_G = keepG(new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.7, 0.04], [0.72, 0.1], [0.95, 0.2], [1, 0.24], [0.96, 0.27], [0.7, 0.16], [0, 0.16]].map((p) => new THREE.Vector2(p[0], p[1])), 32));
      const WHISK_G = keepG(new THREE.TorusGeometry(0.85, 0.07, 6, 26)); WHISK_G.rotateX(PI / 2); WHISK_G.scale(1, 1, 4.2);

      const jellyMat = K.lit({ vertexColors: true, transparent: true, opacity: 0.84, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 });
      const glassMat = K.lit({ vertexColors: true, transparent: true, opacity: 0.6, roughness: 0.08, clearcoat: 1, depthWrite: false });
      const basicVC = new THREE.MeshBasicMaterial({ vertexColors: true });

      const TP = [], TS = [], TG = [], BG = [], BL = [];   // детали: матовые, блестящие, стекло, фон, фон-свет
      const pads = [], cps = [], movers = [], hazards = [], dyn = [];
      let X = -20, Y = 0;                                     // курсор трассы: конец последней площадки

      function addPad(x0, x1, y, o) {
        const p = Object.assign({ x0, x1, y, y1: y, kind: 'solid', ice: false, on: true, dx: 0, dy: 0 }, o || {});
        if (!p.at) p.at = () => p;
        pads.push(p);
        return p;
      }
      function topOf(p, x) { return p.y1 === p.y ? p.y : p.y + (p.y1 - p.y) * clamp((x - p.x0) / (p.x1 - p.x0), 0, 1); }
      function padAt(x) {
        let best = null, by = -1e9;
        for (let i = 0; i < pads.length; i++) {
          const p = pads[i];
          if (!p.on || x < p.x0 || x > p.x1) continue;
          const h = topOf(p, x);
          if (h > by) { by = h; best = p; }
        }
        return best;
      }
      function groundAt(x) { const p = padAt(x); return p ? topOf(p, x) : null; }

      /* ---------------- кирпичики трассы ---------------- */
      const TINS = ['#FF9DB0', '#7FD8CF', '#FFE14D', '#B8A4F0', '#FFB38A'];
      function column(x, top, r, z) {
        z = z || 0;
        if (top - FLOOR < 0.5) return;
        if (MAP === 'kitchen') {         // стопка жестяных банок
          let i = Math.abs(Math.round(x * 7)) % TINS.length;
          for (let y = FLOOR; y < top - 0.1; y += 2.8) {
            const h = Math.min(2.8, top - y);
            TP.push(P(G_CYL8, TINS[i++ % TINS.length], [x, y + h / 2, z], null, [r, h * 0.94, r]));
            TP.push(P(G_CYL8, '#FFFFFF', [x, y + h - 0.12, z], null, [r * 1.06, 0.18, r * 1.06]));
          }
        } else if (MAP === 'stove') {    // стальная труба с хомутами
          TS.push(P(G_CYL8, '#9AA5B4', [x, (top + FLOOR) / 2, z], null, [r * 0.7, top - FLOOR, r * 0.7]));
          for (let y = FLOOR + 4; y < top - 1; y += 6) TS.push(P(G_CYL8, '#6E7787', [x, y, z], null, [r * 0.85, 0.35, r * 0.85]));
        } else {                          // морозная стеклянная стойка
          TG.push(P(G_CYL8, '#CFEFFF', [x, (top + FLOOR) / 2, z], null, [r * 0.8, top - FLOOR, r * 0.8]));
        }
      }
      // плоская площадка в стиле карты: верх на y
      function slab(x0, x1, y, o) {
        o = o || {};
        const w = x1 - x0, cx = (x0 + x1) / 2;
        if (MAP === 'kitchen') {
          TP.push(P(RB(w, 0.8, 7.4, 0.25), o.color || '#D9A066', [cx, y - 0.4, 0]));
          for (let i = 0; i < 3; i++) TP.push(P(RB(w * 0.85, 0.03, 0.08, 0.02), '#B97F48', [cx, y + 0.01, -2 + i * 2]));
        } else if (MAP === 'stove') {
          TS.push(P(RB(w, 0.7, 7.4, 0.25), o.color || '#C9D2DC', [cx, y - 0.35, 0]));
          TS.push(P(RB(w + 0.1, 0.25, 0.3, 0.1), '#6E7787', [cx, y - 0.55, 3.65]));
        } else {
          TG.push(P(RB(w, 0.45, 7.4, 0.18), o.color || '#D6F1FF', [cx, y - 0.22, 0]));
          TP.push(P(RB(w + 0.1, 0.5, 0.3, 0.12), '#FFFFFF', [cx, y - 0.25, 3.7]));
        }
        const n = Math.max(1, Math.round(w / 12));
        for (let i = 0; i < n; i++) column(x0 + (i + 0.5) * w / n, y - 0.8, 1.6, -1);
      }
      function checkpoint(pad, spawnX) {
        const cp = { pad, x0: pad.x0, x: spawnX, y: pad.y, flag: null, t: -9 };
        // флажок у задней кромки (по Z за дорожками), лицом к камере
        const fxp = pad.x0 + 1.3;
        TP.push(P(G_CYL8, '#FFFFFF', [fxp, pad.y + 2, -3.9], null, [0.1, 4, 0.1]));
        TP.push(P(G_SPH, '#FFD23F', [fxp, pad.y + 4.05, -3.9], null, 0.2));
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(1.9, -0.6); sh.lineTo(0, -1.25); sh.closePath();
        const cloth = new THREE.Mesh(new THREE.ShapeGeometry(sh), K.lit({ color: K.color('#C9C0D3'), side: THREE.DoubleSide, roughness: 0.8 }));
        cloth.position.set(fxp + 0.08, pad.y + 3.9, -3.9 * SZ);
        scene.add(cloth);
        cp.flag = cloth;
        cps.push(cp);
        return cp;
      }

      function segStart() {
        const x0 = X, x1 = X + 32;
        addPad(x0, x1, Y, { ice: MAP === 'fridge' });
        const cx = (x0 + x1) / 2;
        if (MAP === 'kitchen') {
          TP.push(P(RB(32.4, 1.2, 8.2, 0.3), '#C98B55', [cx, Y - 0.6, 0]));
          TP.push(P(RB(31, Y - 1.2 - FLOOR, 7.4, 0.4), '#FFE9A8', [cx, (Y - 1.2 + FLOOR) / 2, -0.2]));
          for (let i = 0; i < 4; i++) {
            TP.push(P(RB(7, 11, 0.3, 0.15), i % 2 ? '#FF9DB0' : '#7FD8CF', [x0 + 4.3 + i * 7.8, Y - 8, 3.6]));
            TP.push(P(G_SPH, '#F2C14E', [x0 + 4.3 + i * 7.8 + (i % 2 ? -2.6 : 2.6), Y - 5, 3.85], null, 0.3));
          }
          TS.push(P(G_CYL, '#FF6F91', [x0 + 3, Y + 1.4, -5.6], null, [1.1, 2.8, 1.1]));   // банка варенья сзади
          TS.push(P(G_CYL, '#FFFFFF', [x0 + 3, Y + 2.95, -5.6], null, [1.2, 0.4, 1.2]));
        } else if (MAP === 'stove') {
          TS.push(P(RB(32.4, 0.6, 8.2, 0.2), '#3A3046', [cx, Y - 0.3, 0]));
          TP.push(P(RB(31, Y - 0.6 - FLOOR, 7.6, 0.4), '#FFFFFF', [cx, (Y - 0.6 + FLOOR) / 2, -0.2]));
          TS.push(P(RB(24, 9, 0.3, 0.3), '#4A4058', [cx, Y - 7, 3.6]));               // дверца духовки
          TS.push(P(RB(16, 5, 0.2, 0.3), '#FFB627', [cx, Y - 7, 3.75]));               // окошко со светом
          TS.push(P(RB(20, 0.4, 0.6, 0.2), '#B0B8C4', [cx, Y - 2, 3.9]));               // ручка
          for (let i = 0; i < 5; i++) TS.push(P(G_CYL8, '#2B1A3D', [x0 + 6 + i * 5, Y - 1, 3.8], [PI / 2, 0, 0], [0.45, 0.4, 0.45]));
        } else {
          TG.push(P(RB(32.4, 0.5, 8, 0.2), '#D6F1FF', [cx, Y - 0.25, 0]));
          TP.push(P(RB(32.6, 0.6, 0.4, 0.15), '#FFFFFF', [cx, Y - 0.3, 3.9]));
          TP.push(P(RB(31, Y - 1 - FLOOR, 7, 0.6), '#E8F5FF', [cx, (Y - 1 + FLOOR) / 2, -0.5]));   // ящик для овощей
          TG.push(P(RB(26, 10, 0.3, 0.4), '#BFE6FF', [cx, Y - 8, 3.2]));
          for (let i = 0; i < 6; i++) TP.push(P(G_SPH, i % 2 ? '#8EDB4F' : '#FF6F61', [x0 + 6 + i * 4, Y - 10, 1.5], null, [1.4, 1.3, 1.4]));
        }
        // старт: шахматная полоска
        const sx = x0 + 15;
        TP.push(P(RB(0.9, 0.06, 7.2, 0.02), (j, x, y, z) => ((Math.floor((z + 10) / 0.9) + (x > sx ? 1 : 0)) % 2 ? '#2B1A3D' : '#FFFFFF'), [sx, Y + 0.03, 0]));
        checkpoint(pads[pads.length - 1], x0 + 9);
        X = x1;
      }

      // прыжки над пропастью: тарелки / печенье / сковородки / кубики льда
      function segStones(list) {
        for (const s of list) {
          const gap = s[0], w = s[1], dy = s[2];
          const x0 = X + gap, x1 = x0 + w, y = Y + dy, cx = (x0 + x1) / 2;
          let kind = MAP === 'kitchen' ? (s[3] ? 'cookie' : 'plate') : MAP === 'stove' ? 'pan' : 'ice';
          addPad(x0, x1, y, { ice: kind === 'ice' });
          if (kind === 'plate') {
            TS.push(P(PLATE_G, (j, x, yy, z) => { const d = Math.sqrt(((x - cx) / (w / 2)) ** 2 + (z / 3.5) ** 2); return d > 0.84 && d < 0.9 ? '#4D6BFE' : '#FFFFFF'; }, [cx, y - 0.16, 0], null, [w / 2, 1, 3.5]));
            column(cx, y - 0.16, 0.9);
          } else if (kind === 'cookie') {
            TP.push(P(RB(w, 0.6, 6.8, 0.25), '#E0A15E', [cx, y - 0.3, 0]));
            for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) TP.push(P(G_SPH, '#9C5F2E', [x0 + 0.5 + (i + 0.5) * (w - 1) / 6, y, -2.2 + k * 2.2], null, [0.13, 0.05, 0.13]));
            column(cx, y - 0.6, 1.1);
          } else if (kind === 'pan') {
            TS.push(P(G_CYL, '#4A4058', [cx, y - 0.25, 0], null, [w / 2 + 0.25, 0.5, 3.6]));
            TS.push(P(G_CYL, '#2E2638', [cx, y - 0.02, 0], null, [w / 2 - 0.1, 0.05, 3.3]));
            TS.push(P(RB(0.7, 0.35, 4, 0.15), '#8A5A33', [cx, y - 0.15, -5.4]));
            column(cx, y - 0.5, 0.9);
          } else {
            TG.push(P(RB(w, 1.8, 6.6, 0.4), '#BFE6FF', [cx, y - 0.9, 0]));
            TP.push(P(RB(w * 0.5, 0.04, 2, 0.02), '#FFFFFF', [cx - w * 0.15, y + 0.01, -1]));
            column(cx, y - 1.8, 0.9);
          }
          X = x1;
        }
        Y = Y + list[list.length - 1][2];
      }

      // доска с катящейся туда-сюда скалкой (в холодильнике — бутылка), чекпойнт
      function segRoller() {
        const x0 = X + 3, x1 = x0 + 24;
        const pad = addPad(x0, x1, Y, { ice: MAP === 'fridge' });
        slab(x0, x1, Y);
        checkpoint(pad, x0 + 3);
        const bottle = MAP === 'fridge';
        const R = bottle ? 0.85 : 0.8;
        const parts = bottle ? [
          P(G_CYL, '#3BB273', [0, 0, 0], [PI / 2, 0, 0], [R, 5.4, R]), P(G_CYL, '#3BB273', [0, 0, 3.4], [PI / 2, 0, 0], [0.4, 1.6, 0.4]),
          P(G_CYL, '#FFFFFF', [0, 0, 0], [PI / 2, 0, 0], [R * 1.02, 2, R * 1.02]), P(G_CYL, '#D7263D', [0, 0, 4.3], [PI / 2, 0, 0], [0.45, 0.4, 0.45]),
          P(RB(0.15, 0.15, 5, 0.05), '#BFF0D0', [0, R * 0.95, -0.6]),
        ] : [
          P(G_CYL, '#E8B27A', [0, 0, 0], [PI / 2, 0, 0], [R, 6.8, R]),
          P(G_CYL, '#C98B55', [0, 0, 4.1], [PI / 2, 0, 0], [0.3, 1.6, 0.3]), P(G_CYL, '#C98B55', [0, 0, -4.1], [PI / 2, 0, 0], [0.3, 1.6, 0.3]),
          P(G_SPH, '#C98B55', [0, 0, 5.0], null, 0.42), P(G_SPH, '#C98B55', [0, 0, -5.0], null, 0.42),
          P(RB(0.14, 0.14, 6.6, 0.05), '#B57A45', [0, R * 0.97, 0]),
        ];
        const mesh = K.build(parts, { outline: 0.045, shiny: bottle });
        mesh.scale.z = SZ; scene.add(mesh); dyn.push(mesh);
        const hz = {
          kind: 'roller', mesh, R, y: Y + R, cx: x0 + 14.5, A: 7, w: 1.05, x: 0, vx: 0,
          posAt(T) { return this.cx + this.A * Math.sin(T * this.w); },
          update(T) {
            const nx = this.posAt(T); this.vx = this.A * this.w * Math.cos(T * this.w); this.x = nx;
            mesh.position.set(nx, this.y, 0); mesh.rotation.z = -nx / R;
          },
          hits(x, y, T) { const px = this.posAt(T); return (x - px) ** 2 + (y - this.y) ** 2 < (1 + R) ** 2; },
          knock(p) {
            const b = p.data.b, dir = Math.sign(b.x - this.x) || 1;
            return { vx: dir * 7 + this.vx * 0.6, vy: 9 };
          },
        };
        hazards.push(hz);
        X = x1;
      }

      // мост из сломанных спагетти
      function segBridge() {
        const pieces = [[0, 6.5], [2.3, 5], [2.3, 5.5]];
        for (const [gap, w] of pieces) {
          const x0 = X + gap, x1 = x0 + w, cx = (x0 + x1) / 2;
          addPad(x0, x1, Y);
          for (let i = 0; i < 12; i++) TP.push(P(G_CYL8, i % 3 ? '#F6D365' : '#F2C14E', [cx + (i % 2) * 0.15, Y - 0.22 - (i % 2) * 0.12, -3.1 + i * 0.56], [0, 0, PI / 2], [0.2, w + (i % 3) * 0.2, 0.2]));
          TP.push(P(G_CYL8, '#C98B55', [cx, (Y - 0.5 + FLOOR) / 2, -2.6], [0.05, 0, 0.04], [0.22, Y - 0.5 - FLOOR, 0.22]));   // палочка-подпорка
          TP.push(P(G_CYL8, '#C98B55', [cx + 0.3, (Y - 0.5 + FLOOR) / 2, 2.6], [-0.05, 0, -0.04], [0.22, Y - 0.5 - FLOOR, 0.22]));
          X = x1;
        }
      }

      // большая банка печенья — чекпойнт
      function segTin() {
        const x0 = X + 2.2, x1 = x0 + 12, cx = (x0 + x1) / 2;
        const pad = addPad(x0, x1, Y);
        TS.push(P(RB(12, 2.6, 7.6, 0.5), '#4D6BFE', [cx, Y - 1.4, 0]));
        TS.push(P(RB(12.3, 0.35, 7.9, 0.15), '#7D93FF', [cx, Y - 0.15, 0]));
        TS.push(P(RB(12.1, 0.3, 7.7, 0.1), '#F2C14E', [cx, Y - 1.9, 0]));
        TP.push(P(G_SPH, '#FFFFFF', [cx - 3, Y - 1.2, 3.85], null, [1.4, 0.8, 0.1]));
        column(cx, Y - 2.7, 2.2);
        checkpoint(pad, x0 + 3);
        X = x1;
      }

      // тостер на заднем плане стреляет тостами — они едут через пропасть, как платформы
      const toasts = [];
      let toastCfg = null;
      function segToasts() {
        const gs = X, ge = X + 17;
        const tx = gs + 4, tz = -6.8 * SZ, tTop = Y + 0.8;
        const toaster = K.toaster(); toaster.scale.setScalar(2.2); toaster.position.set(tx, tTop - 1.76 * 2.2, tz);
        scene.add(toaster); dyn.push(toaster);
        column(tx, tTop - 1.76 * 2.2, 1.6, -6.8);   // колонна в общем меше — он растянется сам
        const tm = K.build([P(RB(3.4, 0.45, 6.6, 0.3), '#B9742E', [0, -0.3, 0]), P(RB(3.0, 0.12, 6.2, 0.1), '#F2CB8A', [0, -0.05, 0]),
          P(G_SPH, '#E8A55A', [-0.6, 0.0, 1.2], null, [0.5, 0.04, 0.8]), P(G_SPH, '#E8A55A', [0.7, 0.0, -1.5], null, [0.4, 0.04, 0.6])], { outline: 0.04 });
        toastCfg = { y: Y, gs, ge, tx, tz, tTop, xs: gs + 1.7, xe: ge - 1.75, v: 4.4, every: 1.4, t: 0.6 };
        for (let i = 0; i < 6; i++) {
          const m = i ? tm.clone() : tm; m.visible = false; m.scale.z = SZ; scene.add(m); dyn.push(m);
          const pad = addPad(0, 0, Y, { kind: 'toast', on: false, mesh: m, state: 'free', t: 0, x: 0, vy: 0 });
          pad.at = (t) => {
            if (pad.state !== 'slide') return pad;
            const nx = Math.min(toastCfg.xe, pad.x + toastCfg.v * t);
            return { x0: nx - 1.7, x1: nx + 1.7, y: pad.y, y1: pad.y, kind: 'toast' };
          };
          toasts.push(pad);
        }
        X = ge;
      }
      function updateToasts(dt) {
        if (!toastCfg) return;
        const c = toastCfg;
        c.t += dt;
        if (c.t >= c.every) {
          c.t -= c.every;
          const tp = toasts.find((q) => q.state === 'free');
          if (tp) { tp.state = 'pop'; tp.t = 0; tp.mesh.visible = true; if (camNear(c.tx)) G.sfx('pop', { vol: 0.25, pitch: 0.8 }); }
        }
        for (const q of toasts) {
          q.dx = 0; q.dy = 0;
          if (q.state === 'free') continue;
          q.t += dt;
          const m = q.mesh;
          if (q.state === 'pop') {
            const k = Math.min(1, q.t / 0.55), e = 1 - (1 - k) * (1 - k);
            m.position.set(c.tx + (c.xs - c.tx) * e, c.tTop + (c.y - c.tTop) * k + Math.sin(PI * k) * 4.5, c.tz * (1 - e));
            m.rotation.set(-PI / 2 * (1 - e), 0, (1 - e) * 0.6);
            m.scale.set(1, 1, SZ).multiplyScalar(0.6 + 0.4 * e);
            if (k >= 1) { q.state = 'slide'; q.t = 0; q.x = c.xs; q.on = true; m.rotation.set(0, 0, 0); m.scale.set(1, 1, SZ); }
          } else if (q.state === 'slide') {
            const nx = Math.min(c.xe, q.x + c.v * dt); q.dx = nx - q.x; q.x = nx;
            if (q.x >= c.xe) { q.state = 'tip'; q.t = 0; }
          } else if (q.state === 'tip') {
            m.rotation.z = Math.sin(q.t * 34) * 0.04 * (q.t / 0.55);
            if (q.t > 0.55) { q.state = 'fall'; q.on = false; q.vy = 2; }
          } else if (q.state === 'fall') {
            q.vy += GRAV * dt; q.y += q.vy * dt; m.rotation.z -= dt * 2.5; q.x += dt * 2;
            if (q.y < FLOOR - 4) { q.state = 'free'; m.visible = false; q.y = c.y; }
          }
          if (q.state !== 'pop') { q.x0 = q.x - 1.7; q.x1 = q.x + 1.7; q.y1 = q.y; m.position.set(q.x, q.y, 0); }
        }
      }

      // качели-масло (холодильник): два бруска масла ездят навстречу друг другу
      function segMovers() {
        const gs = X, ge = X + 18, w = 4.4, per = 4.6, y0 = Y;
        const defs = [[gs + 2.4, gs + 7.4, 0], [gs + 12.2, ge - 2.4, PI]];
        for (const [a, b, ph] of defs) {
          const m = K.build([P(RB(w, 1.2, 6.6, 0.3), '#FFE48A', [0, -0.6, 0]), P(RB(w * 0.95, 0.1, 6.4, 0.05), '#FFF3BF', [0, 0, 0]),
            P(RB(w * 1.1, 0.25, 7.0, 0.1), '#FFFFFF', [0, -1.3, 0])], { outline: 0.045 });
          m.scale.z = SZ; scene.add(m); dyn.push(m);
          const pad = addPad(a - w / 2, a + w / 2, Y, { kind: 'mover', mesh: m });
          const xAt = (T) => a + (b - a) * (0.5 - 0.5 * Math.cos(T * 2 * PI / per + ph));
          pad.at = (t) => { const x = xAt(clock + t); return { x0: x - w / 2, x1: x + w / 2, y: y0, y1: y0, kind: 'mover' }; };
          pad.upd = (T) => { const x = xAt(T); const ox = (pad.x0 + pad.x1) / 2; pad.dx = x - ox; pad.x0 = x - w / 2; pad.x1 = x + w / 2; m.position.set(x, y0, 0); };
          movers.push(pad);
        }
        X = ge;
      }

      // кастрюли с крышками-лифтами: крышки ходят вверх-вниз, по ним забираемся выше
      function segLifts() {
        const rise = 4.5, w = 3.8, per = 3.2;
        for (let i = 0; i < 3; i++) {
          const x0 = X + 2.6, cx = x0 + w / 2, base = Y - 1.6 + i * 1.6, A = 3.2, ph = i * 1.3;
          const potTop = base - 0.6;
          TS.push(P(G_CYL, i % 2 ? '#D7263D' : '#4D6BFE', [cx, potTop - 1.8, 0], null, [w / 2 + 0.3, 3.6, 3.4]));
          TS.push(P(G_CYL, '#FFFFFF', [cx, potTop - 0.15, 0], null, [w / 2 + 0.4, 0.3, 3.5]));
          column(cx, potTop - 3.6, 1.2);
          const m = K.build([P(G_CYL, '#B0B8C4', [0, -0.2, 0], null, [w / 2, 0.4, 3.2]), P(G_SPH, '#2B1A3D', [0, 0.05, -2.6], null, [0.45, 0.3, 0.45])], { outline: 0.04, shiny: true });
          m.scale.z = SZ; scene.add(m); dyn.push(m);
          const yAt = (T) => base + A * (0.5 - 0.5 * Math.cos(T * 2 * PI / per + ph));
          const pad = addPad(x0, x0 + w, base, { kind: 'lift', mesh: m });
          pad.at = (t) => { const y = yAt(clock + t); return { x0: pad.x0, x1: pad.x1, y, y1: y, kind: 'lift' }; };
          pad.upd = (T) => { const y = yAt(T); pad.dy = y - pad.y; pad.y = pad.y1 = y; m.position.set(cx, y, 0); };
          movers.push(pad);
          X = x0 + w;
        }
        Y += rise;
      }

      // длинная плита с конфорками, которые вспыхивают по очереди (чекпойнт в начале)
      function segBurners() {
        const x0 = X + 3, x1 = x0 + 28;
        const pad = addPad(x0, x1, Y);
        slab(x0, x1, Y, { color: '#E9EEF2' });
        checkpoint(pad, x0 + 2.5);
        for (let i = 0; i < 3; i++) {
          const bx = x0 + 8 + i * 7.5, bw = 3.6;
          TS.push(P(G_CYL, '#2B1A3D', [bx, Y + 0.05, 0], null, [bw / 2, 0.12, 3.2]));
          const ringM = K.lit({ color: K.color('#5A4A6A'), emissive: K.color('#FF4F1F'), emissiveIntensity: 0, roughness: 0.4 });
          const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 28), ringM);
          ring.rotation.x = PI / 2; ring.scale.set(bw / 2 - 0.3, 3.0 * SZ, 1); ring.position.set(bx, Y + 0.14, 0);
          scene.add(ring);
          const flame = K.build([P(G_CONE, '#FF7A1A', [0, 0.5, -1.6], null, [0.8, 1, 0.8]), P(G_CONE, '#FFB627', [0, 0.5, 0], null, [0.9, 1, 0.9]),
            P(G_CONE, '#FF7A1A', [0, 0.5, 1.6], null, [0.8, 1, 0.8]), P(G_CONE, '#FFE14D', [0.5, 0.35, 0.8], null, [0.45, 0.7, 0.45])],
            { outline: false, mat: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, toneMapped: false }) });
          flame.position.set(bx, Y + 0.1, 0); flame.scale.z = SZ; flame.visible = false; scene.add(flame); dyn.push(flame);
          const per = 3.2, onD = 1.15, ph = i * 1.05;
          const st = (T) => { const u = ((T + ph) % per + per) % per; return u >= per - onD ? 2 : (u >= per - onD - 0.7 ? 1 : 0); };
          hazards.push({
            kind: 'burner', x0: bx - bw / 2, x1: bx + bw / 2, y: Y, ring, ringM, flame, st, lit: false,
            update(T) {
              const s = st(T);
              ringM.emissiveIntensity = s === 2 ? 1.6 : s === 1 ? 0.5 + 0.5 * Math.sin(T * 30) : 0;
              flame.visible = s === 2;
              if (s === 2) flame.scale.set(1 + Math.sin(T * 23) * 0.08, 2.6 + Math.sin(T * 17) * 0.4, SZ);
              if (s === 2 && !this.lit && camNear(bx)) G.sfx('sizzle', { vol: 0.25 });
              this.lit = s === 2;
            },
            hits(x, y, T) { return st(T) === 2 && x > this.x0 - 0.7 && x < this.x1 + 0.7 && y - 1 < this.y + 2.7; },
            knock(p) { return { vx: p.data.b.vx * 0.4 + 2, vy: 14, hot: true }; },
          });
        }
        X = x1;
      }

      // ровная площадка-чекпойнт
      function segPlat(w) {
        const x0 = X + (MAP === 'fridge' ? 2.4 : 0.2), x1 = x0 + (w || 9);
        const pad = addPad(x0, x1, Y);
        slab(x0, x1, Y);
        if (MAP === 'fridge') for (let i = 0; i < 4; i++) TP.push(P(G_SPH, '#FFF6E0', [x0 + 1.5 + i * 2, Y + 0.9, -5.2], null, [0.75, 1, 0.75]));   // яйца сзади
        checkpoint(pad, x0 + 2.5);
        X = x1;
      }

      // желейные батуты над пропастью; последний подбрасывает на высокую полку
      const tramps = [];
      function segTramps(up) {
        const cols = MAP === 'stove' ? ['#FF8C42', '#FFB627', '#FF6F61'] : MAP === 'fridge' ? ['#8EDB4F', '#2EC4B6', '#B8A4F0'] : ['#FF6F91', '#7FD8CF', '#FFE14D'];
        for (let i = 0; i < 3; i++) {
          const x0 = X + (i ? 4.4 : 3.6), x1 = x0 + 4, cx = x0 + 2;
          const m = K.build([P(RB(4, 2.2, 7, 0.6), cols[i], [0, 1.1, 0]), P(RB(3.2, 0.1, 6, 0.05), '#FFFFFF', [-0.3, 2.18, -0.5])], { outline: 0.05, mat: jellyMat });
          m.position.set(cx, Y - 2.2, 0); m.scale.z = SZ; scene.add(m); dyn.push(m);
          TP.push(P(RB(4.8, 1.0, 7.6, 0.3), MAP === 'stove' ? '#4A4058' : '#FFFFFF', [cx, Y - 2.6, 0]));
          column(cx, Y - 3.1, 1);
          const pad = addPad(x0, x1, Y, { kind: 'tramp', power: i === 2 ? 19.5 + up * 0.0 : 16.5, mesh: m, st: 9 });
          tramps.push(pad);
          X = x1;
        }
        X += 3.4; Y += up;
      }

      // полка с мельницей-венчиками (крутятся вокруг оси Z), чекпойнт
      function segMills(len) {
        const x0 = X, x1 = x0 + len;
        const pad = addPad(x0, x1, Y);
        slab(x0, x1, Y);
        checkpoint(pad, x0 + 3);
        const mk = [[x0 + 14, -1.1, 0.3], [x0 + 27, 1.05, 2.1]];
        for (const [mx, w, a0] of mk) {
          if (mx > x1 - 5) continue;
          const my = Y + 4.6, rr = 3.0;
          TP.push(P(RB(0.9, 5.2, 0.9, 0.2), '#FF6F91', [mx, Y + 2.3, -4.7]));
          TS.push(P(G_CYL, '#B0B8C4', [mx, my, -4.1], [PI / 2, 0, 0], [0.4, 1.4, 0.4]));
          const parts = [P(G_CYL, '#FFE14D', [0, 0, -3.4], [PI / 2, 0, 0], [0.7, 0.5, 0.7])];
          for (const s of [-1, 1]) {
            parts.push(P(RB(rr * 2 + 0.6, 0.35, 0.35, 0.12), '#FF6F91', [0, 0, -3.4]));
            parts.push(P(G_CYL, '#2EC4B6', [s * rr, 0, -3.3], [PI / 2, 0, 0], [0.22, 0.8, 0.22]));
            for (let k = 0; k < 4; k++) parts.push(P(WHISK_G, '#E8EEF3', [s * rr, 0, 0.3], [0, 0, k * PI / 4]));
          }
          const rotor = K.build(parts, { outline: 0.035, shiny: true });
          rotor.position.set(mx, my, 0); rotor.scale.z = SZ; scene.add(rotor); dyn.push(rotor);
          hazards.push({
            kind: 'mill', x: mx, y: my, rr, w, a0, rotor,
            ang(T) { return this.a0 + this.w * T; },
            update(T) { rotor.rotation.z = this.ang(T); },
            hits(x, y, T) {
              const a = this.ang(T);
              for (let s = 0; s < 2; s++) {
                const wx = this.x + Math.cos(a + s * PI) * rr, wy = this.y + Math.sin(a + s * PI) * rr;
                if ((x - wx) ** 2 + (y - wy) ** 2 < 1.6 * 1.6) return true;
              }
              return false;
            },
            knock(p) {
              const b = p.data.b, a = this.ang(clock);
              let best = null, bd = 1e9;
              for (let s = 0; s < 2; s++) {
                const aa = a + s * PI, wx = this.x + Math.cos(aa) * rr, wy = this.y + Math.sin(aa) * rr, dd = (b.x - wx) ** 2 + (b.y - wy) ** 2;
                if (dd < bd) { bd = dd; best = { tx: -Math.sin(aa) * this.w, ty: Math.cos(aa) * this.w, nx: b.x - wx }; }
              }
              return { vx: Math.sign(best.tx || best.nx || 1) * 8 + Math.sign(best.nx) * 3, vy: 8 + Math.max(0, best.ty) * 2 };
            },
          });
        }
        X = x1;
      }

      // лопатка-горка и огромный торт: финиш
      let cake = null, finishX = 0, cakeTop = 0, cakeX = 0;
      function segFinish() {
        const rx0 = X, rx1 = X + 9, y0 = Y, y1 = Y + 3;
        addPad(rx0, rx1, y0, { y1 });
        const ang = Math.atan2(y1 - y0, rx1 - rx0), len = Math.hypot(rx1 - rx0, y1 - y0);
        TS.push(P(RB(len + 0.4, 0.35, 6.8, 0.15), MAP === 'stove' ? '#B0B8C4' : '#E8EEF3', [(rx0 + rx1) / 2, (y0 + y1) / 2 - 0.2, 0], [0, 0, ang]));
        for (let i = 0; i < 3; i++) TS.push(P(RB(len * 0.6, 0.05, 0.3, 0.05), '#6E7787', [(rx0 + rx1) / 2, (y0 + y1) / 2 - 0.02, -1.6 + i * 1.6], [0, 0, ang]));
        TP.push(P(RB(1.2, 0.6, 7, 0.2), '#FF6F91', [rx0 + 0.4, y0 - 0.4, 0]));
        column((rx0 + rx1) / 2, y0 - 0.6, 0.6);
        const r = 7.6, h = 6.2;
        cakeTop = y1; cakeX = rx1 + r;
        const c = K.cake(r, h, { color: MAP === 'fridge' ? '#B8E4FF' : MAP === 'stove' ? '#FFD36E' : '#FF9DB0' });
        c.position.set(cakeX, cakeTop - h, 0); scene.add(c); dyn.push(c);
        addPad(rx1, rx1 + 2 * r, cakeTop, { kind: 'cake' });
        TS.push(P(G_CYL, '#FFFFFF', [cakeX, cakeTop - h - 0.25, 0], null, [r + 0.8, 0.5, r + 0.8]));
        TS.push(P(G_CYL, '#FFFFFF', [cakeX, (cakeTop - h - 0.5 + FLOOR) / 2, 0], null, [1.6, cakeTop - h - 0.5 - FLOOR, 1.6]));
        // свечка
        TP.push(P(G_CYLS, (j, x, y) => (Math.floor(y * 2.2) % 2 ? '#FFFFFF' : '#4D6BFE'), [cakeX + 3.4, cakeTop + 1.4, -4], null, [0.45, 2.8, 0.45]));
        const flame = K.build([P(G_SPH, '#FFB627', [0, 0, 0], null, [0.38, 0.7, 0.38]), P(G_SPH, '#FFF3BF', [0, -0.1, 0.12], null, [0.2, 0.38, 0.2])],
          { outline: false, mat: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) });
        flame.position.set(cakeX + 3.4, cakeTop + 3.35, -4 * SZ); scene.add(flame); dyn.push(flame);
        // финиш: шахматная полоса и баннер на двух леденцовых столбах
        finishX = rx1 + 1.4;
        TP.push(P(RB(1.0, 0.08, 7.2, 0.02), (j, x, y, z) => ((Math.floor((z + 10) / 0.9) + (x > finishX ? 1 : 0)) % 2 ? '#2B1A3D' : '#FFFFFF'), [finishX, cakeTop + 0.05, 0]));
        for (const s of [-1, 1]) TP.push(P(G_CYLS, (j, x, y) => (Math.floor(y * 1.6) % 2 ? '#FFFFFF' : '#D7263D'), [finishX + s * 3.8, cakeTop + 3, -4.6], null, [0.28, 6, 0.28]));
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
        const cx2 = cv.getContext('2d');
        for (let i = 0; i < 32; i++) for (let k = 0; k < 10; k++) { cx2.fillStyle = (i + k) % 2 ? '#2B1A3D' : '#FFFFFF'; cx2.fillRect(i * 16, k * 16, 16, 16); }
        cx2.fillStyle = '#FFE14D'; cx2.fillRect(22, 26, 468, 108); cx2.lineWidth = 8; cx2.strokeStyle = '#2B1A3D'; cx2.strokeRect(22, 26, 468, 108);
        cx2.font = '76px "Dela Gothic One", sans-serif'; cx2.textAlign = 'center'; cx2.textBaseline = 'middle'; cx2.fillStyle = '#D7263D';
        cx2.fillText('ФИНИШ', 256, 84);
        const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.4), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
        banner.position.set(finishX, cakeTop + 5, -4.55 * SZ); scene.add(banner); dyn.push(banner);
        cake = { flame, banner };
        X = rx1 + 2 * r; Y = cakeTop;
      }

      /* ---------------- сборка карты ---------------- */
      if (MAP === 'kitchen') {
        segStart();
        segStones([[3.0, 4.4, 0], [3.0, 3.2, 0.7, 1], [3.2, 4.4, 1.4], [2.8, 2.8, 0.7, 1], [3.2, 4.6, 0], [3.0, 3.2, 0.9, 1], [3.0, 4.4, 0]]);
        segRoller(); segBridge(); segTin(); segToasts(); segPlat(9); segTramps(4.6); segMills(38); segFinish();
      } else if (MAP === 'stove') {
        segStart();
        segStones([[3.0, 4.2, 0], [3.2, 3.8, 0.8], [3.0, 4.2, 1.5], [3.2, 3.6, 0.6], [3.0, 4.4, 0]]);
        segBurners(); segLifts(); segMills(36); segToasts(); segPlat(9); segTramps(4.2); segFinish();
      } else {
        segStart();
        segStones([[3.0, 4.0, 0], [3.0, 3.0, 0.8], [3.2, 4.0, 1.4], [2.8, 3.0, 0.4], [3.2, 4.2, 0]]);
        segRoller(); segMovers(); segPlat(9);
        segStones([[3.0, 3.4, 0.6], [3.0, 3.0, 1.2], [3.2, 3.6, 0.4]]);
        segPlat(8); segTramps(4.6); segMills(38); segFinish();
      }
      const START_X = cps[0].x, END_X = X;

      /* ---------------- фон: длинная стена кухни (параллакс), пол далеко внизу ---------------- */
      const WZ = -40, BX0 = -90, BX1 = END_X + 90, BW = BX1 - BX0, BCX = (BX0 + BX1) / 2;
      BG.push(P(RB(BW, 110, 1, 0.3), TH.wall, [BCX, FLOOR + 55, WZ]));
      BG.push(P(RB(BW, 12, 0.3, 0.1), TH.band, [BCX, FLOOR + 24, WZ + 0.6]));
      for (let x = BX0 + 8; x < BX1 - 8; x += 15) {
        const i = Math.round((x - BX0) / 15);
        if (MAP === 'fridge') {
          // полки холодильника на заднем плане: банки, бутылки, яйца, сыр
          BG.push(P(RB(15.2, 0.5, 9, 0.1), '#E3F4FF', [x, FLOOR + 14, WZ + 5]));
          BG.push(P(RB(15.2, 0.5, 9, 0.1), '#E3F4FF', [x, FLOOR + 38, WZ + 5]));
          const items = i % 3;
          if (items === 0) { BG.push(P(G_CYL, '#3BB273', [x - 3, FLOOR + 19, WZ + 5], null, [1.4, 9, 1.4])); BG.push(P(G_CYL, '#3BB273', [x - 3, FLOOR + 24.5, WZ + 5], null, [0.6, 2.5, 0.6])); }
          if (items === 1) { BG.push(P(RB(6, 4, 4, 0.3), '#FFD23F', [x + 2, FLOOR + 16.2, WZ + 5])); }
          if (items === 2) for (let k = 0; k < 3; k++) BG.push(P(G_SPH, '#FFF6E0', [x - 3 + k * 2.4, FLOOR + 15.6, WZ + 5], null, [1, 1.3, 1]));
          BG.push(P(G_CYL, TINS[i % TINS.length], [x + 4, FLOOR + 41, WZ + 5], null, [1.8, 5, 1.8]));
          BG.push(P(G_CYL, '#FFFFFF', [x + 4, FLOOR + 43.8, WZ + 5], null, [1.9, 0.8, 1.9]));
        } else {
          // нижние шкафчики со столешницей
          BG.push(P(RB(14.4, 16, 9, 0.3), MAP === 'stove' ? '#FFFFFF' : '#FFE9A8', [x, FLOOR + 8, WZ + 5]));
          BG.push(P(RB(12.6, 12, 0.4, 0.2), MAP === 'stove' ? (i % 2 ? '#B0B8C4' : '#4A4058') : (i % 2 ? '#FF9DB0' : '#7FD8CF'), [x, FLOOR + 8, WZ + 9.6]));
          BG.push(P(G_SPH, '#F2C14E', [x + (i % 2 ? -5 : 5), FLOOR + 10, WZ + 9.9], null, 0.4));
          BG.push(P(RB(15, 1, 10, 0.3), MAP === 'stove' ? '#3A3046' : '#C98B55', [x, FLOOR + 16.5, WZ + 5]));
          if (i % 4 === 1) {   // окно со светом
            BL.push(P(RB(11, 9, 0.2, 0.1), (j, xx, y) => (y > FLOOR + 40 ? '#9AD8FF' : '#FFF4D0'), [x, FLOOR + 40, WZ + 0.8]));
            BG.push(P(RB(12, 0.8, 1.4, 0.2), '#FFFFFF', [x, FLOOR + 35.2, WZ + 1.1]));
            BG.push(P(RB(12, 0.6, 0.6, 0.2), '#FFFFFF', [x, FLOOR + 44.8, WZ + 0.9]));
            BG.push(P(RB(0.5, 9, 0.6, 0.2), '#FFFFFF', [x, FLOOR + 40, WZ + 0.9]));
          } else {
            BG.push(P(RB(13.6, 12, 5, 0.3), MAP === 'stove' ? '#E9EEF2' : '#FFF6E0', [x, FLOOR + 42, WZ + 3]));
            BG.push(P(RB(12, 10, 0.3, 0.2), MAP === 'stove' ? '#C9D2DC' : '#FFE9A8', [x, FLOOR + 42, WZ + 5.6]));
          }
          // банки и кастрюли на столешнице
          if (i % 2 === 0) {
            BG.push(P(G_CYL, TINS[i % TINS.length], [x - 3, FLOOR + 19.5, WZ + 4], null, [1.6, 5, 1.6]));
            BG.push(P(G_CYL, '#FFFFFF', [x - 3, FLOOR + 22.2, WZ + 4], null, [1.75, 0.6, 1.75]));
          } else if (MAP === 'stove') {
            BG.push(P(G_CYL, '#D7263D', [x + 2, FLOOR + 19.8, WZ + 4], null, [3, 5.6, 3]));
            BG.push(P(G_CYL, '#B0B8C4', [x + 2, FLOOR + 22.8, WZ + 4], null, [3.1, 0.4, 3.1]));
          }
        }
      }
      // пол-плитка
      const fc = document.createElement('canvas'); fc.width = fc.height = 128;
      const fcx = fc.getContext('2d');
      fcx.fillStyle = TH.tileA; fcx.fillRect(0, 0, 128, 128); fcx.fillStyle = TH.tileB; fcx.fillRect(0, 0, 64, 64); fcx.fillRect(64, 64, 64, 64);
      fcx.strokeStyle = 'rgba(43,26,61,0.3)'; fcx.lineWidth = 3; for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) fcx.strokeRect(i * 64 + 1.5, k * 64 + 1.5, 61, 61);
      const ftex = new THREE.CanvasTexture(fc); ftex.encoding = THREE.sRGBEncoding; ftex.wrapS = ftex.wrapT = THREE.RepeatWrapping; ftex.repeat.set(BW / 8, 80 / 8);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(BW, 80), K.lit({ map: ftex, roughness: 0.75 }));
      floor.rotation.x = -PI / 2; floor.position.set(BCX, FLOOR, 0); floor.receiveShadow = true; scene.add(floor); dyn.push(floor);

      function addBuilt(list, o) { if (!list.length) return; const m = K.build(list, o); scene.add(m); dyn.push(m); return m; }
      for (const m of [addBuilt(TP, { outline: 0.05 }), addBuilt(TS, { outline: 0.05, shiny: true }), addBuilt(TG, { outline: 0.04, mat: glassMat, cast: false })]) if (m) m.scale.z = SZ;
      const bgm = addBuilt(BG, { outline: 0.08, cast: false }); if (bgm) bgm.receiveShadow = false;
      addBuilt(BL, { outline: false, mat: basicVC, cast: false, receive: false });
      for (const g of geos) g.dispose();   // в мешах уже свои копии; WHISK/PLATE/т.п. больше не нужны

      /* ---------------- игроки ---------------- */
      const order = [];
      let clock = 0, endAt = 0, cutAt = 0, idleT = 0, started = false, playT = 0;
      const tmpV = new V3();
      const bodies = [];

      // всплывашка в кадре и ниже таймера/строки статуса (она ещё поднимается на ~66)
      function popAt(text, pr, color) { G.popup(text, clamp(pr.x, 80, 1520), clamp(pr.y, 190, 800), color); }
      function camNear(x) { return Math.abs(x - cam.c.x) < 26; }
      function prog(p) {
        const d = p.data;
        if (d.fin != null) return END_X + 100 - order.indexOf(p);
        return d.fallen ? cps[d.cp].x : d.b.x;
      }
      function buildOrder() {
        const rest = G.players.filter((p) => p.data.fin == null).sort((a, b) => prog(b) - prog(a));
        return order.concat(rest);
      }

      // «резинка»: дальше LAG от лидера никто не остаётся — все всегда в кадре. Точка подтягивания — твёрдая площадка позади лидера
      const LAG = 25;
      function leadX() { let x = -1e9; for (const p of G.players) if (p.data.fin == null && !p.data.fallen) x = Math.max(x, p.data.b.x); return x; }
      function catchUp(cp) {
        const lead = leadX();
        if (cp.x >= lead - LAG) return cp;
        for (let x = lead - 11; x > cp.x; x -= 0.5) {
          const y = groundAt(x), a = groundAt(x - 1.4), c = groundAt(x + 1.4);
          if (y != null && a != null && c != null && Math.abs(a - c) < 0.3) return { x, y };
        }
        return cp;
      }
      function respawn(p, why) {
        const d = p.data, b = d.b, cp = catchUp(cps[d.cp]);
        const idx = G.players.indexOf(p);
        b.x = cp.x + (Math.floor(idx / NL) % 3) * 1.3 - 1.3; b.y = cp.y + 4; b.z = LANES[d.lane];
        b.vx = b.vy = b.vz = 0; b.grounded = false;
        d.fallen = false; d.fly = 0.25; d.dash = 0; d.on = null; d.lagT = 0; d.boost = false;
        d.J.spawn();
        fx.burst('drops', { x: b.x, y: cp.y + 0.3, z: b.z }, { color: p.color, n: 16, power: 0.9 });
        G.sfx('slurp', { vol: 0.4, pitch: 1.2 });
        if (why) { const pr = G.three.project(tmpV.set(b.x, cp.y + 3, b.z)); popAt(why, pr, '#4D6BFE'); }
      }

      function knock(p, k, src) {
        const d = p.data, b = d.b;
        if (d.hitCd > 0 || d.fin != null) return;
        b.vx = k.vx; b.vy = k.vy; b.grounded = false;
        d.fly = 0.45; d.dash = 0; d.hitCd = 0.6; d.boost = true; d.on = null;
        d.J.hit(0.85, Math.sign(k.vx) || 1, 0);
        fx.burst('stars', { x: b.x, y: b.y + 0.6, z: b.z }, { n: 6, power: 0.8 });
        G.sfx(k.hot ? 'sizzle' : 'bump', { vol: 0.5, pitch: k.hot ? 1.2 : 0.9 });
        G.buzz(p, 90);
        if (k.hot) {
          fx.burst('dust', { x: b.x, y: b.y - 0.6, z: b.z }, { n: 10, power: 0.9, color: '#9E9E9E' });
          const pr = G.three.project(tmpV.set(b.x, b.y + 2.4, b.z)); popAt('Горячо!', pr, '#D7263D');
        }
        if (src !== 'dash') cam.trauma = Math.min(1, cam.trauma + 0.25);
      }

      // своё движение (2.5D): x — бег, z — дорожка, прыжок с койотом и буфером, рывок B
      function control(p, inp, dt, live) {
        const d = p.data, b = d.b;
        d.hitCd -= dt; d.dashCd -= dt;
        if (d.fly > 0) { d.fly -= dt; if (b.grounded && d.fly < 0.3) d.fly = 0; }
        if (d.dash > 0) d.dash -= dt;
        // дорожка
        const iy = live ? (+inp.y || 0) : 0;
        if (Math.abs(iy) > 0.55 && !d.laneHeld) { d.lane = clamp(d.lane + Math.sign(iy), 0, NL - 1); d.laneHeld = true; }
        if (Math.abs(iy) < 0.3) d.laneHeld = false;
        b.vz = (LANES[d.lane] - b.z) * 10;
        if (b.grounded) { d.airDash = true; if (b.vy <= 0) d.boost = false; }
        if (d.fly > 0 || d.dash > 0) return;
        let x = live ? clamp(+inp.x || 0, -1, 1) : 0;
        if (Math.abs(x) < 0.15) x = 0;
        const ice = b.grounded && d.on && d.on.ice;
        const acc = (b.grounded ? (ice ? 17 : 70) : 34) * dt;
        const dv = x * SPEED - b.vx;
        if (x !== 0 || b.grounded) b.vx += clamp(dv, -acc, acc);
        if (x !== 0) d.face = x > 0 ? 1 : -1;
        if (!live) return;
        // прыжок
        d.coy = b.grounded ? 0.12 : Math.max(0, d.coy - dt);
        d.buf = inp.aPressed ? 0.13 : Math.max(0, d.buf - dt);
        if (d.buf > 0 && d.coy > 0) {
          b.vy = JUMP; d.buf = 0; d.coy = 0; b.grounded = false; d.on = null;
          G.sfx('boing', { vol: p.bot ? 0.12 : 0.3, pitch: 0.95 + Math.random() * 0.2 });
          fx.burst('dust', { x: b.x, y: b.y - 0.9, z: b.z }, { n: 4, power: 0.4 });
        }
        if (!inp.a && b.vy > 0 && !d.boost) b.vy -= 45 * dt;
        // рывок
        if (inp.bPressed && d.dashCd <= 0 && (b.grounded || d.airDash)) {
          const dir = d.face || 1;
          b.vx = dir * 15; b.vy = b.grounded ? 4.5 : Math.max(b.vy, 4);
          if (!b.grounded) d.airDash = false;
          b.grounded = false; d.on = null;
          d.dash = 0.3; d.dashCd = 0.85;
          d.J.poke(dir, 0, 0.6);
          G.sfx('whoosh', { vol: p.bot ? 0.2 : 0.45 });
          fx.burst('dust', { x: b.x - dir, y: b.y - 0.5, z: b.z }, { n: 5, power: 0.6, dir: -dir });
        }
      }

      function reachCp(p, i) {
        const d = p.data;
        d.cp = i;
        const cp = cps[i];
        if (cp.t < 0) {
          cp.t = 0; cp.flag.material.color.copy(K.color('#2EC4B6')); fx.burst('confetti', { x: cp.x0 + 2, y: cp.y + 4, z: -3.9 }, { n: 24, power: 0.7 });
          d.J.celebrate();   // первый у флажка — сальто на бегу (только картинка)
          if (camNear(cp.x)) G.sfx('ding', { vol: 0.3, pitch: 1.3 });
        }
        if (!p.bot) {
          G.sfx('coin', { vol: 0.4, pitch: 1 + i * 0.06 });
          const pr = G.three.project(tmpV.set(d.b.x, d.b.y + 2.6, d.b.z)); popAt('Флажок!', pr, '#1E9E8F');
        }
      }

      function finishP(p) {
        const d = p.data, b = d.b;
        d.fin = G.time;
        order.push(p);
        const pl = order.length;
        d.spot = cakeX - 4.5 + ((pl - 1) % 4) * 3 + (pl > 4 ? 1.5 : 0);
        d.J.celebrate();
        fx.burst('confetti', { x: b.x, y: b.y + 2, z: b.z }, { n: 50, power: 1 });
        G.sfx(pl === 1 ? 'fanfare' : 'ding', { vol: 0.6, pitch: pl === 1 ? 1.15 : 1 });
        G.buzz(p, 220);
        const pr = G.three.project(tmpV.set(b.x, b.y + 3, b.z));
        popAt(pl === 1 ? 'Первый!' : pl + '-е место', pr, pl === 1 ? '#D7263D' : '#1E9E8F');
        if (pl === 1) { cam.trauma = 0.4; cutAt = G.time + 20; G.status(p.name + ' у торта! Остальным — 20 секунд'); }
        if (pl === G.players.length && !endAt) endAt = G.time + 2.4;
      }

      /* ---------------- общий шаг мира ---------------- */
      const ZERO = { x: 0, y: 0, a: false, b: false, aPressed: false, bPressed: false };
      function simulate(dt, live) {
        dt = Math.min(dt, 0.05);
        clock += dt;
        for (const m of movers) m.upd(clock);
        updateToasts(dt);
        for (const h of hazards) h.update(clock);
        for (const t of tramps) {
          t.st += dt;
          const k = Math.exp(-t.st * 5) * Math.cos(t.st * 24);
          t.mesh.scale.set(1 + 0.12 * k, 1 - 0.3 * k, (1 + 0.05 * k) * SZ);
        }
        // перенос стоящих на движущихся площадках
        for (const p of G.players) {
          const d = p.data, b = d.b;
          if (!b || !d.on || !b.grounded) continue;
          if (d.on.dx || d.on.dy) { b.x += d.on.dx; b.y += d.on.dy; }
        }
        for (const p of G.players) {
          const d = p.data;
          if (!d.b || d.fallen) continue;
          if (d.fin != null) {   // на торте: идём на своё место и иногда подпрыгиваем
            const inp = { x: clamp((d.spot - d.b.x) / 1.5, -1, 1) * 0.6, y: 0, a: false, aPressed: false, bPressed: false };
            if (live && d.b.grounded && Math.random() < dt * 0.35) { inp.aPressed = true; inp.a = true; }
            control(p, inp, dt, true);
          } else control(p, live && !G.frozen ? p.inp : ZERO, dt, live && !G.frozen);
        }
        K.step(bodies, dt, {
          gravity: GRAV, groundAt: (x) => groundAt(x),
          onLand(b, sp) {
            const p = b.p; if (!p) return;
            if (sp > 15) { fx.burst('dust', { x: b.x, y: b.y - 1, z: b.z }, { n: 6, power: 0.6 }); if (camNear(b.x)) G.sfx('bump', { vol: 0.18, pitch: 1.2 }); }
          },
          onHit(a, c, imp) {
            const pa = a.p, pc = c.p; if (!pa || !pc) return;
            const da = pa.data, dc = pc.data;
            if (da.dash > 0 && !(dc.dash > 0)) knock(pc, { vx: Math.sign(c.x - a.x || da.face) * 9, vy: 7 }, 'dash');
            else if (dc.dash > 0 && !(da.dash > 0)) knock(pa, { vx: Math.sign(a.x - c.x || dc.face) * 9, vy: 7 }, 'dash');
            else if (imp > 3) { da.J.poke(Math.sign(a.x - c.x), 0, 0.4); dc.J.poke(Math.sign(c.x - a.x), 0, 0.4); }
          },
        });
        for (const p of G.players) {
          const d = p.data, b = d.b;
          if (!b) continue;
          // на чём стоим
          d.on = null;
          if (b.grounded && b.groundY != null) {
            const q = padAt(b.x);
            if (q && Math.abs(topOf(q, b.x) - b.groundY) < 0.15) d.on = q;
            d.gy = b.groundY;
          }
          if (d.on && d.on.kind === 'tramp') {
            b.vy = d.on.power; b.grounded = false; d.boost = true; d.airDash = true;
            d.on.st = 0; d.J.squash(0.7); d.from = d.on;
            if (camNear(b.x)) G.sfx('boing', { vol: 0.4, pitch: 0.7 + Math.random() * 0.1 });
            fx.burst('drops', { x: b.x, y: b.y - 0.8, z: b.z }, { color: '#FFFFFF', n: 5, power: 0.5 });
            d.on = null;
          }
          // препятствия
          if (d.fin == null && !d.fallen) {
            for (const h of hazards) if (h.hits(b.x, b.y, clock)) knock(p, h.knock(p), h.kind);
          }
          // пропасть
          if (!d.fallen && b.y < -7 + Math.min(0, cps[d.cp].y)) {
            d.fallen = true; d.falls++;
            const pr = G.three.project(tmpV.set(b.x, Math.max(b.y, cam.c.y - 6), b.z));
            if (live) { popAt('Плюх!', pr, '#D7263D'); G.sfx('whoosh', { vol: 0.35, pitch: 0.6 }); G.buzz(p, 160); }
          }
          if (d.fallen && b.y < -17 + Math.min(0, cps[d.cp].y)) respawn(p, null);
          // флажки и финиш
          if (b.grounded && d.on && d.fin == null) {
            for (let i = cps.length - 1; i > d.cp; i--) if (d.on === cps[i].pad) { reachCp(p, i); break; }
            if (live && d.on.kind === 'cake' && b.x >= finishX) finishP(p);
          }
          const facing = d.fin != null && b.grounded && Math.abs(b.vx) < 1 ? 0 : (d.face || 1) * 1.05;
          d.J.update(dt, { body: b, facing });
        }
        for (const cp of cps) {
          if (cp.t >= 0) { cp.t += dt; const k = Math.min(1, cp.t / 0.4); cp.flag.scale.set(0.6 + 0.4 * k + Math.sin(cp.t * 9) * 0.04 * Math.exp(-cp.t * 2), 1, 1); }
          cp.flag.rotation.y = Math.sin(clock * 2.6 + cp.x0) * 0.25;
        }
        if (cake) { const f = cake.flame; f.scale.set(1 + Math.sin(clock * 19) * 0.08, 1 + Math.sin(clock * 13) * 0.15, 1); }
        fx.update(dt);
      }

      /* ---------------- камера сбоку ---------------- */
      const cam = { c: new V3(START_X, 3, 0), d: 22, pitch: PITCH, trauma: 0, first: true };
      function camPlace(dt) {
        cam.trauma = Math.max(0, cam.trauma - dt * 1.6);
        camera.position.set(cam.c.x, cam.c.y + Math.sin(cam.pitch) * cam.d, cam.c.z + Math.cos(cam.pitch) * cam.d);
        if (cam.trauma > 0) {
          const s = cam.trauma * cam.trauma * 0.7, t = clock;
          camera.position.x += Math.sin(t * 71) * s; camera.position.y += Math.sin(t * 59 + 1) * s;
        }
        camera.lookAt(cam.c);
        lights.follow(cam.c);
      }
      function camFollow(dt, list) {
        if (!list.length) { camPlace(dt); return; }
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (const p of list) {
          const b = p.data.b, gy = p.data.gy != null ? p.data.gy : b.y - 1;
          const yy = Math.min(b.y - 1, gy + 3);
          x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); y0 = Math.min(y0, Math.max(gy, yy - 4)); y1 = Math.max(y1, yy);
        }
        const asp = camera.aspect || 16 / 9, th = Math.tan((camera.fov * PI / 180) / 2);
        const tv = th * Math.min(1, asp / (16 / 9));   // HUD — в полосе 16:9; на 4:3 по высоте кадрируем по ней
        const tx = (x0 + x1) / 2 + 3, ty = (y0 + y1) / 2 + 2.2;
        const needW = ((x1 - x0) / 2 + 6.5) / (th * asp), needH = ((y1 - y0) / 2 + 5) / tv;
        const td = clamp(Math.max(needW, needH), 19, 46);
        if (cam.first) { cam.c.set(tx, ty, 0); cam.d = td; cam.first = false; }
        const k = 1 - Math.exp(-3.2 * dt);
        cam.c.x += (tx - cam.c.x) * k; cam.c.y += (ty - cam.c.y) * (1 - Math.exp(-2 * dt));
        cam.d += (td - cam.d) * (1 - Math.exp(-(td > cam.d ? 2.4 : 1.2) * dt));
        cam.pitch += (PITCH - cam.pitch) * k;
        camPlace(dt);
      }
      function trackY(x) { const g = groundAt(x); if (g != null) return g; for (let i = 1; i < 40; i++) { const q = groundAt(x - i); if (q != null) return q; } return 0; }
      // облёт трассы на заставке: старт → торт → старт
      function camIntro(dt) {
        idleT += dt;
        const t = idleT, ease = (k) => k * k * (3 - 2 * k);
        let x;
        if (t < 1) x = START_X + 4;
        else if (t < 7) x = START_X + 4 + (cakeX - START_X - 4) * ease((t - 1) / 6);
        else if (t < 8.5) x = cakeX;
        else if (t < 11) x = cakeX + (START_X + 4 - cakeX) * ease((t - 8.5) / 2.5);
        else x = START_X + 4;
        const ty = trackY(x) + 2.5;
        if (cam.first) { cam.c.set(x, ty, 0); cam.first = false; }
        cam.c.x = x; cam.c.y += (ty - cam.c.y) * Math.min(1, dt * 3);
        cam.d = 30; cam.pitch = 0.32;
        camPlace(dt);
      }

      /* ---------------- боты ---------------- */
      // найти площадку, куда долетим из (x, y, vy); dash — с рывком (+скорость)
      function findLanding(b, vy0, extra, from) {
        const cur = padAt(b.x);
        let best = null;
        const cands = [];
        for (const q of pads) {
          if (!q.on && q.kind !== 'toast') continue;
          if (q === cur && b.grounded) continue;
          if (q.x1 < b.x + (b.grounded || !(q.kind === 'toast' || q.kind === 'mover') ? 0.6 : -1.2)) continue;
          if (!b.grounded && q === from && (q.kind === 'tramp' || q.x1 - b.x < 2.4) && q.kind !== 'toast' && q.kind !== 'mover') continue;   // с этой площадки и прыгали
          if (q.kind === 'tramp' && !b.grounded && b.vy > 0 && (q.x0 + q.x1) / 2 < b.x + 0.5) continue;   // с этого батута только что отскочили
          cands.push(q);
        }
        cands.sort((a, c) => a.x0 - c.x0);
        // прыгнули с ездящего масла — сначала ищем, куда дальше; назад на неё — только если больше некуда
        if (!b.grounded && from && from.kind === 'mover' && cands.indexOf(from) >= 0) cands.push(cands.splice(cands.indexOf(from), 1)[0]);
        for (let ci = 0; ci < cands.length && ci < 6; ci++) {
          const q = cands[ci];
          if (q.kind === 'toast' && q.state !== 'slide') continue;
          let prevY = b.y - 1;
          for (let t = 0.05; t < 1.8; t += 0.05) {
            const yb = b.y - 1 + vy0 * t + 0.5 * GRAV * t * t, vy = vy0 + GRAV * t;
            const qa = q.at(t), qy = topOf(qa, (qa.x0 + qa.x1) / 2);
            if (vy < 0 && prevY >= qy - 0.05 && yb < qy) {
              const reach = b.x + (SPEED + (extra || 0)) * t * 0.92;
              const lo = qa.x0 + (q.kind === 'tramp' ? 1.0 : 0.9), hi = qa.x1 - 0.9;
              if (reach >= lo && b.x - SPEED * t <= hi) {
                let tx = (q.kind === 'tramp' || q.kind === 'toast' || q.kind === 'mover' || q.kind === 'lift') ? (qa.x0 + qa.x1) / 2 : clamp(b.x + SPEED * t * 0.85, lo + 0.4, hi - 0.4);
                if (q.kind === 'toast') tx += 0.4;
                const need = (tx - b.x) / t;
                // с земли на движущееся — прыгаем, только когда долетим без резкого торможения в воздухе
                if (q.kind === 'tramp') tx = Math.min(tx, reach);
                else if (b.grounded && q.kind !== 'solid' && q.kind !== 'cake' && (need > SPEED * 0.97 || need < SPEED * 0.4)) break;
                best = { q, t, x: tx };
              }
              break;
            }
            prevY = yb;
          }
          if (best) break;
        }
        return best;
      }
      // будет ли удар препятствия, если идти вперёд (или стоять)
      function dangerAhead(b, speed, horizon) {
        for (const h of hazards) {
          if (h.kind === 'roller') continue;
          const near = h.kind === 'mill' ? Math.abs(h.x - b.x) < 8 : (b.x > h.x0 - 6 && b.x < h.x1 + 1);
          if (!near) continue;
          for (let t = 0; t <= horizon; t += 0.06) if (h.hits(b.x + speed * t, b.y, clock + t)) return true;
        }
        return false;
      }

      if (/\/dev\//.test(location.pathname)) window.__dash = { pads, cps, hazards, toasts, movers, groundAt, padAt, findLanding, get toastCfg() { return toastCfg; }, get clock() { return clock; }, finishX, END_X };   // для отладки в dev

      return {
        start() {
          G.players.forEach((p, i) => {
            const lane = i % NL, col = Math.floor(i / NL);
            const b = K.body({ x: START_X - col * 2.6, y: 1.05, z: LANES[lane], r: 1, mass: 1, bounce: 0.1 });
            b.p = p; bodies.push(b);
            const J = K.jelly(p.look, { r: 1 });
            scene.add(J.group);
            J.spawn();
            p.data = {
              b, J, lane, face: 1, fly: 0, dash: 0, dashCd: 0, airDash: true, coy: 0, buf: 0, hitCd: 0, boost: false,
              cp: 0, fin: null, fallen: false, falls: 0, lagT: 0, on: null, gy: 0, laneHeld: false,
              sk: clamp(G.level + rnd(-0.12, 0.12), 0.05, 1), hold: 0, err: 0, jit: 0, think: 0, waitT: 0, ignore: 0, laneT: rnd(2, 6),
            };
            J.update(0, { body: b, facing: 1 });
          });
          G.status('Беги к торту! А — прыжок, Б — рывок');
        },

        idle(dt) {
          simulate(dt, false);
          if (!started && G.time === 0) camIntro(dt);
          else {
            const fin = G.players.filter((p) => p.data.fin != null);
            camFollow(dt, fin.length ? fin : G.players.filter((p) => !p.data.fallen));
          }
        },

        update(dt) {
          if (!started) { started = true; G.status('Беги к торту! А — прыжок, Б — рывок'); }
          playT += dt;
          if (playT > 6 && !order.length && G.statusText && G.statusText.startsWith('Беги')) G.status('');
          simulate(dt, true);
          // в кадре все, кто бежит; отстал — через секунду подтягиваем к своим
          const run = G.players.filter((p) => p.data.fin == null);
          const lead = leadX(), group = [];
          for (const p of run) {
            const d = p.data;
            if (d.fallen) continue;
            group.push(p);
            if (d.b.x < lead - LAG) {
              d.lagT += dt;
              if (d.lagT > 0.9 || d.b.x < lead - LAG - 10) respawn(p, 'Подтянули!');
            } else d.lagT = 0;
          }
          camFollow(dt, group.length ? group : G.players.filter((p) => p.data.fin != null));
          if (endAt && G.time >= endAt) { endAt = 0; G.finish(buildOrder()); return; }
          if (cutAt) {
            const left = Math.ceil(cutAt - G.time);
            if (left <= 10 && left > 0 && order.length < G.players.length) G.status('Финиш закроется через ' + left + ' с');
            if (G.time >= cutAt) { cutAt = 0; G.finish(buildOrder()); }
          }
        },

        timeUp() { G.finish(buildOrder()); },

        bot(p, dt) {
          const d = p.data, b = d.b, inp = p.inp;
          inp.b = false; inp.y = 0;
          if (!b || d.fin != null || d.fallen || d.fly > 0) { inp.x = 0; inp.a = false; return; }
          // держим прыжок нужное время, потом отпускаем (чтобы следующее нажатие было новым)
          if (d.hold > 0) { d.hold -= dt; if (d.hold <= 0) inp.a = false; }
          const cur = d.on || padAt(b.x);
          let want = 1;
          if (b.grounded) {
            // смена дорожки, если впереди кто-то мешает
            d.laneT -= dt;
            let blocked = false;
            for (const o of G.players) {
              if (o === p || o.data.fin != null || !o.data.b) continue;
              const ob = o.data.b;
              if (o.data.lane === d.lane && ob.x > b.x && ob.x - b.x < 2.4 && Math.abs(ob.y - b.y) < 1.2) {
                blocked = true;
                if (Math.random() < dt * 0.8 * d.sk && d.dashCd <= 0 && cur && cur.kind === 'solid' && cur.x1 - b.x > 6) inp.b = true;   // толкнуть соседа
              }
            }
            if ((blocked && d.laneT < 4) || d.laneT <= 0) { inp.y = Math.random() < 0.5 ? -1 : 1; if (d.lane === 0) inp.y = 1; if (d.lane === NL - 1) inp.y = -1; d.laneT = rnd(3, 7); }
            // препятствия: мельница и конфорки — ждать окна; слабые иногда не ждут
            if (d.ignore > 0) d.ignore -= dt;
            if (d.ignore <= 0 && dangerAhead(b, SPEED, 0.9)) {
              if (Math.random() < dt * (1 - d.sk) * 0.9) d.ignore = 1.2;
              else want = dangerAhead(b, 0, 0.5) ? -0.7 : 0;
            }
            // скалка: прыгнуть, когда подкатывается
            for (const h of hazards) {
              if (h.kind !== 'roller') continue;
              const rel = h.x - b.x, close = b.vx - h.vx;
              if (rel > 0 && rel < 1.9 + Math.max(0, close) * 0.13 && Math.abs(b.y - 1 - (h.y - h.R)) < 0.5) {
                if (!inp.a && Math.random() > (1 - d.sk) * 0.35) { inp.a = true; d.hold = 0.35; }
              } else if (rel < 0 && rel > -2.4 && h.vx > b.vx + 1 && !inp.a) { inp.a = true; d.hold = 0.35; }
            }
            // край площадки: прыгнуть, если есть куда долететь; иначе ждать у края
            const look = b.x + 1.0 + Math.max(0, b.vx) * 0.08 + d.jit;
            const ga = groundAt(look), curTop = cur ? topOf(cur, b.x) : b.y - 1;
            const g2 = ga == null ? groundAt((cur ? cur.x1 : look) + 0.9) : null;
            const tinyGap = g2 != null && Math.abs(g2 - curTop) < 0.6;   // щёлочка между площадками — просто идём
            if (want > 0 && !tinyGap && (ga == null || ga > curTop + 0.6)) {
              const L = findLanding(b, JUMP, 0);
              if (L) {
                if (!inp.a) { inp.a = true; d.hold = 0.4; d.from = cur; d.err = (Math.random() - 0.5) * (1 - d.sk) * 3.2; d.jit = (Math.random() - 0.5) * (1 - d.sk) * 1.6; }
                else inp.a = false;
              } else if (cur && (cur.kind === 'toast' || cur.kind === 'mover' || cur.kind === 'lift')) {
                want = clamp(((cur.x0 + cur.x1) / 2 + 0.3 - b.x) * 3, -1, 1);
              } else if (cur) want = clamp((cur.x1 - (cur.ice ? 3.2 : 1.3) - b.x) * 1.5, -1, 1);
            } else if (want > 0 && cur && (cur.kind === 'toast' || cur.kind === 'mover' || cur.kind === 'lift')) {
              // едем на движущейся площадке: стоим в середине, пока не будет куда прыгнуть
              const L = findLanding({ x: cur.x1 - 0.8, y: b.y, vy: 0, grounded: true }, JUMP, 0);
              if (!L && groundAt(cur.x1 + 0.3) == null) want = clamp(((cur.x0 + cur.x1) / 2 + 0.3 - b.x) * 3, -1, 1);
            }
            inp.x = want * (want > 0 ? 0.78 + 0.22 * d.sk : 1);
            if (d.sk < 0.6 && want > 0 && Math.random() < dt * (0.6 - d.sk) * 1.2) d.dawdle = rnd(0.2, 0.7);   // слабые иногда зевают
            if (d.dawdle > 0) { d.dawdle -= dt; inp.x *= 0.3; }
          } else {
            // соскользнули с края (ещё «койот») — успеть прыгнуть
            if (d.coy > 0 && b.vy <= 0.5 && !inp.a && d.hold <= 0 && Math.random() < 0.35 + d.sk) {
              if (findLanding({ x: b.x, y: b.y, vy: 0, grounded: true }, JUMP, 0)) { inp.a = true; d.hold = 0.4; d.from = null; d.err = 0; }
            }
            // в воздухе: прицел на площадку приземления
            const L = findLanding(b, b.vy, 0, d.from);
            if (L) {
              const tx = L.x + d.err;
              inp.x = clamp((tx - b.x) / Math.max(0.12, L.t) / SPEED, -1, 1);
            } else if (groundAt(b.x) != null && groundAt(b.x) < b.y - 1 && padAt(b.x) !== d.from) {
              inp.x = 0;   // под нами площадка (например, опускается крышка) — дождаться приземления
            } else {
              inp.x = 1;
              if (b.vy < 2 && d.airDash && d.dashCd <= 0 && d.sk > 0.4) { const L2 = findLanding(b, Math.max(b.vy, 4), 7); if (L2 && (L2.q.kind === 'solid' || L2.q.kind === 'cake')) inp.b = true; }
            }
            if (inp.a && b.vy < 0) inp.a = false;
          }
        },

        draw(ctx) {
          const D = G.draw;
          const w = window.innerWidth, h = window.innerHeight, Sc = Math.min(w / 1600, h / 900);
          const vx0 = -(w - 1600 * Sc) / 2 / Sc, vx1 = 1600 - vx0;
          // имена над головами (соседние разводим, чтобы не слипались)
          const tags = [];
          ctx.font = '24px Pangolin, cursive';
          for (const p of G.players) {
            const d = p.data; if (!d.J) continue;
            const pr = G.three.project(d.J.top(tmpV));
            if (!pr.visible) continue;
            if (pr.x < vx0 + 30 || pr.x > vx1 - 30 || pr.y < -20 || pr.y > 920) continue;
            // подпись не залезает на таймер партии (по центру сверху) и «Раунд N из M» слева
            const ny = Math.max(pr.y, pr.x > 430 && pr.x < 1170 ? 150 : 90);
            tags.push({ p, x: pr.x, y: ny, w: ctx.measureText(p.name).width + 14, h: d.fin != null ? 64 : 30 });
          }
          K.declutter(tags, { gap: 2 });
          for (const t of tags) {
            const p = t.p, d = p.data, x = t.x + t.dx, ny = t.y + t.dy;
            D.text(ctx, p.name, x, ny - 14, { size: 24, font: 'hand', color: '#FFFFFF', outline: 6, outlineColor: G.INK });
            if (d.fin != null) {
              const pl = order.indexOf(p) + 1;
              ctx.beginPath(); ctx.arc(x, ny - 46, 17, 0, PI * 2);
              ctx.fillStyle = pl === 1 ? '#FFE14D' : pl === 2 ? '#E8EAF2' : pl === 3 ? '#E2A15C' : '#FFFFFF'; ctx.fill();
              ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
              D.text(ctx, String(pl), x, ny - 45, { size: 18 });
            }
          }
          // отставшие: стрелка у левого края с портретом
          if (!G.frozen) for (const p of G.players) {
            const d = p.data; if (!d.b || d.fin != null) continue;
            const pr = G.three.project(tmpV.set(d.b.x, d.b.y, d.b.z));
            if (pr.x >= vx0 + 10) continue;
            const y = clamp(pr.y, 160, 760), x = vx0 + 50;
            ctx.save(); ctx.translate(x, y);
            ctx.beginPath(); ctx.moveTo(-38, 0); ctx.lineTo(-14, -22); ctx.lineTo(-14, 22); ctx.closePath();
            ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = G.INK; ctx.stroke();
            ctx.restore();
            D.portrait(ctx, p.look, x + 14, y, 44, G.time);
            if (d.lagT > 0.5) D.text(ctx, '…', x + 14, y + 34, { size: 22 });
          }
          // полоска трассы с портретами
          const bx0 = 490, bx1 = 1530, by = 862;   // правее кнопок «Пауза» и «Пропустить»
          D.panel(ctx, bx0 - 30, by - 22, bx1 - bx0 + 60, 44, { r: 22, fill: '#FFFFFF', lw: 3, shadow: false });
          const fx2 = (x) => bx0 + (bx1 - bx0) * clamp((x - START_X) / (finishX - START_X), 0, 1);
          ctx.fillStyle = '#FFE9A8'; D.rr(ctx, bx0, by - 6, bx1 - bx0, 12, 6); ctx.fill();
          for (let i = 1; i < cps.length; i++) {
            const x = fx2(cps[i].x0);
            ctx.fillStyle = cps[i].t >= 0 ? '#2EC4B6' : '#C9C0D3';
            ctx.beginPath(); ctx.moveTo(x, by - 4); ctx.lineTo(x, by - 26); ctx.lineTo(x + 14, by - 21); ctx.lineTo(x, by - 16); ctx.fill();
            ctx.strokeStyle = G.INK; ctx.lineWidth = 2; ctx.stroke();
          }
          ctx.font = '34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🎂', bx1 + 6, by - 4);
          const ps = G.players.slice().sort((a, c) => prog(a) - prog(c));
          ps.forEach((p, i) => {
            const d = p.data; if (!d.b) return;
            const x = d.fin != null ? bx1 - 6 - order.indexOf(p) * 9 : fx2(prog(p));
            D.portrait(ctx, p.look, x, by - 4 - (i % 2) * 10, 34, G.time + i);
          });
        },

        destroy() {
          try { fx.dispose(); } catch (e) {}
          // K.dispose обходит сцену вместе с желейками (их геометрии тоже освобождает), поэтому желеек не отцепляем заранее
          for (const p of G.players) if (p.data && p.data.J) { if (!p.data.J.group.parent) K.dispose(p.data.J.group); }
          K.dispose(scene);
          for (const p of G.players) if (p.data) p.data.J = null;
          if (window.__dash) window.__dash = null;
          jellyMat.dispose(); glassMat.dispose(); basicVC.dispose();
        },
      };
    },
  });
})();
