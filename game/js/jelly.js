/* ЖЕЛЕЙКИ — желе-персонажи.
   Мягкое тело из 18 точек на пружинах, форма из формочки, вкус, лицо, шапка, аксессуар, начинка.
   Только Canvas 2D, только векторы, без shadowBlur. */
(function () {
  'use strict';

  var PLUM = '#2B1A3D', BUTTER = '#FFE9A8', MINT = '#2EC4B6', CLOTH = '#D7263D', WHITE = '#FFFFFF';
  var MOUTH_IN = '#6B1F3A', TONGUE = '#FF7D9C', GOLD = '#F2C14E';
  var FONT = 'Pangolin, "Comic Sans MS", cursive';
  var N = 18, PI = Math.PI, TAU = PI * 2, H = 1 / 120;

  /* ---------------- мелочи ---------------- */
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

  /* ---------------- кэш картинок ----------------
     Всё, что не деформируется (шапки, бирки, начинка, реквизит игр), рисуется один раз в свой маленький холст
     и дальше копируется одним drawImage. Холст после этого не перерисовывается. */
  var SPR = new Map(), sprPx = 0, SPR_MAX = 700, SPR_MAX_PX = 12e6;
  // масштаб «пиксели на единицу» текущей системы координат; 0 — кэшировать нельзя (нет DOM, тестовый холст)
  function pixelScale(ctx) {
    if (typeof document === 'undefined' || !document.createElement || !ctx.getTransform) return 0;
    var m = ctx.getTransform();
    if (!m) return 0;
    var k = Math.sqrt(m.a * m.a + m.b * m.b);
    return k > 0.05 ? Math.round(Math.min(k, 4) * 32) / 32 : 0;
  }
  // (x, y, w, h) — рамка рисунка в локальных координатах; paint(c) рисует в них же. null — рисуйте напрямую
  function sprite(key, x, y, w, h, k, paint) {
    if (!k) return null;
    key += '@' + k;
    var s = SPR.get(key);
    if (s) return s;
    var cv = document.createElement('canvas');
    var pw = Math.ceil(w * k) + 2, ph = Math.ceil(h * k) + 2;
    if (!(pw > 0 && ph > 0) || pw * ph > SPR_MAX_PX / 3) return null;
    cv.width = pw; cv.height = ph;
    var c = cv.getContext && cv.getContext('2d');
    if (!c) return null;
    c.setTransform(k, 0, 0, k, 1 - x * k, 1 - y * k);
    c.lineJoin = 'round'; c.lineCap = 'round';
    paint(c);
    s = { c: cv, x: x - 1 / k, y: y - 1 / k, w: pw / k, h: ph / k, px: pw * ph };
    SPR.set(key, s); sprPx += s.px;
    while (SPR.size > SPR_MAX || sprPx > SPR_MAX_PX) {
      var old = SPR.keys().next().value;
      sprPx -= SPR.get(old).px; SPR.delete(old);
    }
    return s;
  }
  function stamp(ctx, s) { ctx.drawImage(s.c, s.x, s.y, s.w, s.h); }
  // пока веб-шрифт не загрузился, надписи не кэшируем: иначе навсегда останется запасной шрифт
  function fontReady(font, text) {
    try { return !document.fonts || document.fonts.check(font, text); } catch (e) { return true; }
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
      top: rgbStr(mix(c, WHITE_RGB, 0.26)),
      low: rgbStr(mix(c, PLUM_RGB, 0.16)),
      line: rgbStr(mix(c, PLUM_RGB, 0.82)),
      glow: mix(c, [255, 244, 205], 0.72).map(Math.round).join(','),
      lum: lum,
      dim: lum < 0.32
    };
    palCache[hex] = p;
    return p;
  }

  /* ---------------- гардероб (на случай, если wardrobe.js не подключён) ---------------- */
  var FALLBACK = { flavor: 'strawberry', shape: 'dome', eyes: 'big', mouth: 'smile', hat: 'cherry', acc: 'none', filling: 'none' };
  function validate(look) {
    var W = window.WARDROBE;
    if (W && W.validateLook) return W.validateLook(look);
    var o = {};
    for (var k in FALLBACK) o[k] = (look && typeof look[k] === 'string') ? look[k] : FALLBACK[k];
    return o;
  }
  function flavorColor(id) {
    var W = window.WARDROBE;
    if (W && W.flavors) for (var i = 0; i < W.flavors.length; i++) if (W.flavors[i].id === id) return W.flavors[i].color;
    return '#FF4F79';
  }
  function copyLook(l) { var o = {}; for (var k in l) o[k] = l[k]; return o; }

  /* ---------------- формы (контур «покоя») ----------------
     Единицы — радиус r. Центр тела (0,0), низ стоит на столе в y = +1. Ось y вниз. */
  var SHAPE_DEFS = {
    dome:  { w: 0.95, yc: 0.18, ht: 1.03, nt: 2.2, nb: 6, taper: 0.10, face: [0, 0.12], fs: 1,
             hl: [-0.5, -0.4], hlA: -0.8, hlS: 1, ribs: [-0.64, -0.24, 0.24, 0.64], tier: -0.18 },
    tower: { w: 0.74, yc: 0.10, ht: 1.42, nt: 2.8, nb: 6, taper: 0.08, face: [0, -0.1], fs: 0.9,
             hl: [-0.38, -0.78], hlA: -1.15, hlS: 0.85, ribs: [-0.55, -0.18, 0.18, 0.55] },
    bean:  { w: 1.18, yc: 0.30, ht: 0.92, nt: 2.0, nb: 4, taper: 0, dent: 0.1, face: [0, 0.18], fs: 1,
             hl: [-0.66, -0.16], hlA: -0.5, hlS: 1 },
    cube:  { w: 0.92, yc: 0.12, ht: 0.92, nt: 5, nb: 7, taper: 0, face: [0, 0.12], fs: 1,
             hl: [-0.55, -0.52], hlA: -0.25, hlS: 1 },
    drop:  { w: 0.98, yc: 0.30, ht: 1.55, nt: 2, nb: 4, taper: 0, drop: true, face: [0, 0.22], fs: 0.95,
             hl: [-0.42, -0.2], hlA: -1.0, hlS: 0.95 },
    flan:  { w: 0.98, yc: 0.25, ht: 0.98, nt: 7, nb: 7, taper: 0.22, syrup: true, face: [0, 0.25], fs: 0.95,
             hl: [-0.55, -0.1], hlA: -0.55, hlS: 0.9 }
  };
  var shapeCache = {};

  function buildShape(id) {
    var d = SHAPE_DEFS[id] || SHAPE_DEFS.dome;
    var rx = new Float32Array(N), ry = new Float32Array(N);
    for (var k = 0; k < N; k++) {
      var t = -PI / 2 + TAU * k / N, c = Math.cos(t), s = Math.sin(t), x, y;
      if (Math.abs(c) < 1e-6) c = 0;
      if (s <= 0) {
        var q = -s;
        if (d.drop) {
          x = d.w * c * Math.sqrt(Math.max(0, 1 - q));
          y = d.yc - d.ht * Math.pow(q, 0.8);
        } else {
          x = d.w * sgnPow(c, 2 / d.nt);
          y = d.yc - d.ht * Math.pow(q, 2 / d.nt);
          if (d.dent) y += d.dent * Math.exp(-(x * x) / 0.12) * q;
        }
      } else {
        x = d.w * sgnPow(c, 2 / d.nb);
        y = d.yc + (1 - d.yc) * Math.pow(s, 2 / d.nb);
      }
      x *= 1 + d.taper * y;
      rx[k] = x; ry[k] = y;
    }
    var top = ry[0], height = 1 - top, midY = (top + 1) / 2;
    var w = new Float32Array(N), ux = new Float32Array(N), uy = new Float32Array(N);
    var ix = new Float32Array(N), iy = new Float32Array(N);
    for (k = 0; k < N; k++) {
      w[k] = 0.2 + 0.8 * (1 - ry[k]) / height;
      var ax = rx[k], ay = ry[k] - midY, l = Math.sqrt(ax * ax + ay * ay) || 1;
      ux[k] = ax / l; uy[k] = ay / l;
      ix[k] = rx[k] * 0.74; iy[k] = (midY + 0.08) + (ry[k] - midY - 0.08) * 0.74;
    }
    var S = { id: id, rx: rx, ry: ry, wt: w, ux: ux, uy: uy, ix: ix, iy: iy, top: top, midY: midY, height: height };
    for (var key in d) S[key] = d[key];
    return S;
  }
  function getShape(id) {
    if (!SHAPE_DEFS[id]) id = 'dome';
    return shapeCache[id] || (shapeCache[id] = buildShape(id));
  }
  function insideInner(S, x, y) {
    var ins = false;
    for (var i = 0, j = N - 1; i < N; j = i++) {
      var xi = S.ix[i], yi = S.iy[i], xj = S.ix[j], yj = S.iy[j];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins;
    }
    return ins;
  }

  /* ---------------- начинки ---------------- */
  var SPRINKLE = ['#FF4F79', '#FFE14D', '#4D6BFE', '#8EDB4F', '#FFFFFF', '#FF7F32', '#9B5DE5'];
  var FILL_CFG = {
    fruit:     { n: 5, minD: 0.42, s0: 0.16, s1: 0.2, kinds: ['orange', 'kiwi', 'peach'], avoid: true },
    berries:   { n: 6, minD: 0.3, s0: 0.1, s1: 0.13, kinds: ['blue', 'rasp'], avoid: true },
    sprinkles: { n: 16, minD: 0.17, s0: 0.08, s1: 0.1, kinds: ['spr'], colors: SPRINKLE, avoid: true },
    bears:     { n: 3, minD: 0.55, s0: 0.22, s1: 0.26, kinds: ['bear'], colors: ['#FF4F79', '#8EDB4F', '#FFB627', '#FF7F32', '#FFFFFF'], avoid: true },
    cherries:  { n: 3, minD: 0.5, s0: 0.14, s1: 0.16, kinds: ['cherry'], avoid: true },
    fstars:    { n: 8, minD: 0.3, s0: 0.1, s1: 0.15, kinds: ['star'], colors: ['#FFE14D', '#FFFFFF', '#FF9F1C'], avoid: true },
    goldfish:  { n: 1, minD: 1, s0: 0.27, s1: 0.29, kinds: ['fish'], avoid: true }
  };
  function makeFilling(S, id, seed) {
    var cfg = FILL_CFG[id];
    if (!cfg) return [];
    if (id === 'goldfish') return [{ x: S.w * 0.34, y: 0.69, s: 0.25, rot: -0.08, k: 'fish', c: null }];   // одна, под улыбкой, чтобы её было видно
    var R = rng(seed), out = [], tries = 0;
    while (out.length < cfg.n && tries++ < cfg.n * 60) {
      var x = (R() * 2 - 1) * S.w, y = S.top + R() * (1 - S.top);
      if (!insideInner(S, x, y)) continue;
      if (cfg.avoid) {
        var fx = (x - S.face[0]) / 0.74, fy = (y - (S.face[1] + 0.08)) / 0.46;
        if (fx * fx + fy * fy < 1) continue;
      }
      var ok = true;
      for (var i = 0; i < out.length; i++) {
        var dx = out[i].x - x, dy = out[i].y - y;
        if (dx * dx + dy * dy < cfg.minD * cfg.minD) { ok = false; break; }
      }
      if (!ok) continue;
      out.push({
        x: x, y: y,
        s: cfg.s0 + R() * (cfg.s1 - cfg.s0),
        rot: (R() * 2 - 1) * (cfg.kinds[0] === 'spr' ? PI : 0.5),
        k: cfg.kinds[Math.floor(R() * cfg.kinds.length)],
        c: cfg.colors ? cfg.colors[Math.floor(R() * cfg.colors.length)] : null
      });
    }
    return out;
  }
  function makeBubbles(S, seed) {
    var R = rng(seed), n = 2 + Math.floor(R() * 3), out = [];
    for (var i = 0; i < n; i++) {
      out.push({ x: (R() * 2 - 1) * S.w * 0.45, y0: 0.78 - R() * 0.12, rr: 0.045 + R() * 0.04, sp: 0.07 + R() * 0.07, ph: R() });
    }
    return out;
  }

  var FILL_DRAW = {
    star: function (c, s, lw, it) { starPath(c, 0, 0, s); sf(c, it.c, lw * 0.8); },
    fish: function (c, s, lw) {
      c.beginPath(); c.moveTo(s * 0.45, 0); c.quadraticCurveTo(s * 0.8, -s * 0.55, s * 1.15, -s * 0.5); c.quadraticCurveTo(s * 0.95, 0, s * 1.15, s * 0.5); c.quadraticCurveTo(s * 0.8, s * 0.55, s * 0.45, 0); sf(c, '#FFB627', lw);
      c.beginPath(); c.moveTo(-s * 0.3, -s * 0.42); c.quadraticCurveTo(0, -s * 0.95, s * 0.35, -s * 0.35); sf(c, '#FFB627', lw);
      ell(c, -s * 0.12, 0, s * 0.8, s * 0.52); sf(c, '#FF8A1F', lw);
      c.beginPath(); c.arc(-s * 0.02, 0, s * 0.3, -1.1, 1.1); c.moveTo(s * 0.26, -s * 0.3); c.arc(s * 0.12, 0, s * 0.33, -1, 1); c.strokeStyle = '#FFD58A'; c.lineWidth = lw * 0.9; c.stroke();
      circ(c, -s * 0.5, -s * 0.1, s * 0.15); c.fillStyle = WHITE; c.fill(); circ(c, -s * 0.53, -s * 0.1, s * 0.08); c.fillStyle = PLUM; c.fill();
    },
    orange: function (c, s, lw) {
      c.beginPath(); c.moveTo(-s, 0); c.arc(0, 0, s, PI, TAU); c.closePath(); sf(c, '#FF9F1C', lw);
      c.beginPath(); c.moveTo(-s * 0.76, 0); c.arc(0, 0, s * 0.76, PI, TAU); c.closePath();
      c.fillStyle = '#FFC46B'; c.fill();
      c.beginPath();
      for (var k = 1; k <= 3; k++) { var a = PI + k * PI / 4; c.moveTo(0, 0); c.lineTo(Math.cos(a) * s * 0.76, Math.sin(a) * s * 0.76); }
      c.strokeStyle = '#FFF3DA'; c.lineWidth = lw * 0.9; c.stroke();
    },
    kiwi: function (c, s, lw) {
      circ(c, 0, 0, s); sf(c, '#7DBA3C', lw);
      circ(c, 0, 0, s * 0.42); c.fillStyle = '#E6F2C2'; c.fill();
      c.fillStyle = PLUM;
      for (var k = 0; k < 7; k++) { var a = k * TAU / 7; circ(c, Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6, s * 0.07); c.fill(); }
    },
    peach: function (c, s, lw) {
      rrect(c, -s * 0.75, -s * 0.75, s * 1.5, s * 1.5, s * 0.3); sf(c, '#FFB570', lw);
      c.beginPath(); c.moveTo(-s * 0.45, -s * 0.45); c.lineTo(s * 0.2, -s * 0.45);
      c.strokeStyle = '#FFE0BF'; c.lineWidth = lw * 1.2; c.stroke();
    },
    blue: function (c, s, lw) {
      circ(c, 0, 0, s); sf(c, '#3D4FC4', lw);
      c.beginPath();
      for (var k = 0; k < 5; k++) { var a = k * TAU / 5 - PI / 2; c.moveTo(s * 0.2, -s * 0.35); c.lineTo(s * 0.2 + Math.cos(a) * s * 0.22, -s * 0.35 + Math.sin(a) * s * 0.22); }
      c.strokeStyle = '#1D2470'; c.lineWidth = lw * 0.8; c.stroke();
      circ(c, -s * 0.35, -s * 0.3, s * 0.18); c.fillStyle = '#AEB8FF'; c.fill();
    },
    rasp: function (c, s, lw) {
      circ(c, 0, 0, s); sf(c, '#E0245E', lw);
      c.fillStyle = '#FF7096';
      var P = [[-0.4, -0.35], [0.35, -0.3], [0, 0.05], [-0.4, 0.4], [0.38, 0.4]];
      for (var k = 0; k < P.length; k++) { circ(c, P[k][0] * s, P[k][1] * s, s * 0.22); c.fill(); }
    },
    spr: function (c, s, lw, it) {
      c.beginPath(); c.moveTo(-s, 0); c.lineTo(s, 0);
      c.lineCap = 'round'; c.strokeStyle = it.c; c.lineWidth = s * 0.55; c.stroke();
    },
    bear: function (c, s, lw, it) {
      c.beginPath();
      var B = [[0, -0.55, 0.38], [-0.3, -0.86, 0.15], [0.3, -0.86, 0.15], [-0.43, -0.05, 0.17], [0.43, -0.05, 0.17], [-0.28, 0.68, 0.2], [0.28, 0.68, 0.2]];
      for (var k = 0; k < B.length; k++) { c.moveTo((B[k][0] + B[k][2]) * s, B[k][1] * s); c.arc(B[k][0] * s, B[k][1] * s, B[k][2] * s, 0, TAU); }
      c.moveTo(s * 0.46, s * 0.18); c.ellipse(0, s * 0.18, s * 0.46, s * 0.56, 0, 0, TAU);
      c.lineWidth = lw * 2; c.strokeStyle = PLUM; c.stroke();
      c.fillStyle = it.c; c.fill();
      ell(c, -s * 0.12, -s * 0.66, s * 0.1, s * 0.06, -0.5); c.fillStyle = 'rgba(255,255,255,0.8)'; c.fill();
    },
    cherry: function (c, s, lw) {
      c.beginPath(); c.moveTo(0, -s * 0.8); c.quadraticCurveTo(s * 0.4, -s * 1.5, s * 0.9, -s * 1.7); line(c, lw * 1.1);
      circ(c, 0, 0, s); sf(c, '#C8102E', lw);
      circ(c, -s * 0.35, -s * 0.35, s * 0.2); c.fillStyle = WHITE; c.fill();
    }
  };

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
      circ(c, x - e * 0.26 + st.lx * e * 0.18, y - e * 0.36 + st.ly * e * 0.14, e * 0.3);
      var gx = x + e * 0.27 + st.lx * e * 0.12, gy = y + e * 0.34;
      c.moveTo(gx + e * 0.13, gy); c.arc(gx, gy, e * 0.13, 0, TAU); c.fill();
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

  function starPath(c, x, y, r) {
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = -PI / 2 + i * PI / 5, q = i % 2 ? r * 0.48 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    c.closePath();
  }

  /* ---------------- шапки ----------------
     Система координат: (0,0) — макушка, вверх — минус y, u — радиус желе. */
  var HAT_H = { none: 0, cherry: 0.95, cream: 0.95, mint: 0.66, chef: 0.98, crown: 0.62, cap: 0.48, cowboy: 0.64,
                bow: 0.45, beanie: 0.86, propeller: 0.72, horns: 0.48, umbrella: 1.12, candle: 1.1, pot: 0.6, eggshell: 0.82,
                santa: 0.86, antlers: 0.78, tree: 1.12, goldcherry: 0.95, bagel: 0.72, cake: 0.8,
                donut: 0.5, pancakes: 0.72, icecream: 1.12, chick: 0.82, teapot: 0.86, wizard: 1.12 };

  var HATS = {
    cherry: function (c, u, lw, st) {
      var sw = st.sw;
      c.beginPath(); c.moveTo(0.02 * u, -0.4 * u);
      c.quadraticCurveTo((0.06 + sw * 0.08) * u, -0.72 * u, (0.24 + sw * 0.22) * u, -0.9 * u);
      line(c, lw * 1.15);
      c.save(); c.translate((0.17 + sw * 0.16) * u, -0.8 * u); c.rotate(-0.5 + sw * 0.4);
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0.15 * u, -0.13 * u, 0.32 * u, 0); c.quadraticCurveTo(0.15 * u, 0.1 * u, 0, 0);
      sf(c, '#3BB273', lw * 0.7);
      c.restore();
      circ(c, 0, -0.2 * u, 0.25 * u); sf(c, '#E3173E', lw);
      c.beginPath(); c.moveTo(-0.07 * u, -0.42 * u); c.quadraticCurveTo(0, -0.37 * u, 0.07 * u, -0.42 * u); line(c, lw * 0.7);
      ell(c, -0.1 * u, -0.27 * u, 0.075 * u, 0.045 * u, -0.6); c.fillStyle = WHITE; c.fill();
    },
    cream: function (c, u, lw) {
      var T = [[0, -0.1, 0.5, 0.2], [0.02, -0.3, 0.4, 0.18], [-0.01, -0.48, 0.28, 0.16]];
      c.beginPath();
      for (var i = 0; i < T.length; i++) { c.moveTo((T[i][0] + T[i][2]) * u, T[i][1] * u); c.ellipse(T[i][0] * u, T[i][1] * u, T[i][2] * u, T[i][3] * u, 0, 0, TAU); }
      c.moveTo(-0.14 * u, -0.56 * u); c.quadraticCurveTo(0.0, -0.66 * u, 0.1 * u, -0.92 * u); c.quadraticCurveTo(0.2 * u, -0.62 * u, 0.15 * u, -0.54 * u); c.closePath();
      c.lineWidth = lw * 2; c.strokeStyle = PLUM; c.stroke();
      c.fillStyle = '#FFF8EE'; c.fill();
      c.beginPath();
      for (i = 1; i < T.length; i++) { c.moveTo((T[i][0] + Math.cos(0.15 * PI) * T[i][2]) * u, (T[i][1] + Math.sin(0.15 * PI) * T[i][3]) * u); c.ellipse(T[i][0] * u, T[i][1] * u, T[i][2] * u, T[i][3] * u, 0, 0.15 * PI, 0.85 * PI); }
      line(c, lw * 0.75);
      var SP = [[-0.3, -0.14, 0.4, '#FF4F79'], [0.22, -0.2, -0.6, '#4D6BFE'], [-0.12, -0.34, 1.2, '#8EDB4F'], [0.16, -0.42, 0.3, '#FFB627']];
      c.lineCap = 'round';
      for (i = 0; i < SP.length; i++) {
        c.beginPath(); var a = SP[i][2];
        c.moveTo((SP[i][0] - Math.cos(a) * 0.05) * u, (SP[i][1] - Math.sin(a) * 0.05) * u);
        c.lineTo((SP[i][0] + Math.cos(a) * 0.05) * u, (SP[i][1] + Math.sin(a) * 0.05) * u);
        c.strokeStyle = SP[i][3]; c.lineWidth = 0.045 * u; c.stroke();
      }
    },
    mint: function (c, u, lw, st) {
      var A = [-0.55, 0.5];
      for (var i = 0; i < 2; i++) {
        c.save(); c.rotate(A[i] + st.sw * 0.25);
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0.27 * u, -0.3 * u, 0, -0.66 * u); c.quadraticCurveTo(-0.27 * u, -0.3 * u, 0, 0);
        sf(c, i ? '#3BB273' : '#55C98A', lw);
        c.beginPath(); c.moveTo(0, -0.04 * u); c.lineTo(0, -0.54 * u);
        c.moveTo(0, -0.22 * u); c.lineTo(0.1 * u, -0.32 * u); c.moveTo(0, -0.34 * u); c.lineTo(-0.09 * u, -0.43 * u);
        c.strokeStyle = '#1F7A4D'; c.lineWidth = lw * 0.6; c.stroke();
        c.restore();
      }
    },
    chef: function (c, u, lw) {
      var P = [[-0.27, -0.56, 0.23], [0, -0.7, 0.28], [0.27, -0.56, 0.23]];
      c.beginPath();
      for (var i = 0; i < 3; i++) { c.moveTo((P[i][0] + P[i][2]) * u, P[i][1] * u); c.arc(P[i][0] * u, P[i][1] * u, P[i][2] * u, 0, TAU); }
      c.rect(-0.33 * u, -0.6 * u, 0.66 * u, 0.5 * u);
      c.rect(-0.36 * u, -0.2 * u, 0.72 * u, 0.25 * u);
      c.lineWidth = lw * 2; c.strokeStyle = PLUM; c.stroke();
      c.fillStyle = '#FFFDF8'; c.fill();
      c.beginPath(); c.moveTo(-0.36 * u, -0.2 * u); c.lineTo(0.36 * u, -0.2 * u);
      c.moveTo(-0.12 * u, -0.22 * u); c.quadraticCurveTo(-0.16 * u, -0.38 * u, -0.12 * u, -0.52 * u);
      c.moveTo(0.12 * u, -0.22 * u); c.quadraticCurveTo(0.16 * u, -0.38 * u, 0.12 * u, -0.52 * u);
      line(c, lw * 0.7);
    },
    crown: function (c, u, lw) {
      c.beginPath();
      c.moveTo(-0.4 * u, 0.05 * u); c.lineTo(-0.44 * u, -0.44 * u); c.lineTo(-0.2 * u, -0.22 * u); c.lineTo(0, -0.56 * u);
      c.lineTo(0.2 * u, -0.22 * u); c.lineTo(0.44 * u, -0.44 * u); c.lineTo(0.4 * u, 0.05 * u); c.closePath();
      sf(c, GOLD, lw);
      c.beginPath();
      c.moveTo(-0.3 * u, -0.08 * u); c.lineTo(-0.22 * u, -0.16 * u); c.lineTo(-0.14 * u, -0.1 * u);
      c.moveTo(0.06 * u, -0.3 * u); c.lineTo(0.1 * u, -0.18 * u);
      c.moveTo(0.26 * u, -0.06 * u); c.lineTo(0.33 * u, -0.2 * u);
      c.strokeStyle = '#FFF4C2'; c.lineWidth = lw * 0.7; c.stroke();
      var G = [[-0.2, -0.05, CLOTH], [0, -0.07, MINT], [0.2, -0.05, '#4D6BFE']];
      for (var i = 0; i < 3; i++) { circ(c, G[i][0] * u, G[i][1] * u, 0.065 * u); sf(c, G[i][2], lw * 0.6); }
      var B = [[-0.44, -0.44], [0, -0.56], [0.44, -0.44]];
      for (i = 0; i < 3; i++) { circ(c, B[i][0] * u, B[i][1] * u, 0.055 * u); sf(c, BUTTER, lw * 0.6); }
    },
    cap: function (c, u, lw, st) {
      var f = st.facing;
      c.beginPath(); c.moveTo(-0.48 * u, 0.05 * u); c.bezierCurveTo(-0.48 * u, -0.55 * u, 0.48 * u, -0.55 * u, 0.48 * u, 0.05 * u); c.closePath();
      sf(c, CLOTH, lw);
      c.beginPath(); c.moveTo(-0.3 * u, -0.28 * u); c.quadraticCurveTo(0, -0.36 * u, 0.3 * u, -0.28 * u);
      c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = lw * 1.2; c.stroke();
      c.beginPath(); c.moveTo(0, -0.39 * u); c.quadraticCurveTo(f * 0.14 * u, -0.16 * u, f * 0.12 * u, 0.04 * u); line(c, lw * 0.6);
      c.beginPath(); c.moveTo(f * 0.2 * u, -0.02 * u); c.quadraticCurveTo(f * 0.7 * u, -0.1 * u, f * 0.92 * u, 0.05 * u);
      c.quadraticCurveTo(f * 0.6 * u, 0.13 * u, f * 0.18 * u, 0.08 * u); c.closePath();
      sf(c, '#A3162B', lw);
      circ(c, 0, -0.4 * u, 0.06 * u); sf(c, CLOTH, lw * 0.7);
    },
    cowboy: function (c, u, lw) {
      c.beginPath();
      c.moveTo(-0.36 * u, -0.04 * u); c.lineTo(-0.42 * u, -0.5 * u);
      c.quadraticCurveTo(-0.2 * u, -0.64 * u, 0, -0.48 * u); c.quadraticCurveTo(0.2 * u, -0.64 * u, 0.42 * u, -0.5 * u);
      c.lineTo(0.36 * u, -0.04 * u); c.closePath();
      sf(c, '#B8763A', lw);
      c.beginPath(); c.moveTo(-0.38 * u, -0.18 * u); c.lineTo(0.38 * u, -0.18 * u); c.lineTo(0.37 * u, -0.05 * u); c.lineTo(-0.37 * u, -0.05 * u); c.closePath();
      sf(c, '#5C3A1E', lw * 0.8);
      c.beginPath();
      for (var k = 0; k < 10; k++) {
        var a = -PI / 2 + k * PI / 5, rr = (k % 2) ? 0.045 * u : 0.1 * u;
        if (k) c.lineTo(Math.cos(a) * rr, -0.33 * u + Math.sin(a) * rr); else c.moveTo(Math.cos(a) * rr, -0.33 * u + Math.sin(a) * rr);
      }
      c.closePath(); sf(c, GOLD, lw * 0.6);
      c.beginPath();
      c.moveTo(-0.82 * u, -0.2 * u); c.quadraticCurveTo(-0.56 * u, 0.12 * u, 0, 0.08 * u); c.quadraticCurveTo(0.56 * u, 0.12 * u, 0.82 * u, -0.2 * u);
      c.quadraticCurveTo(0.5 * u, -0.02 * u, 0, -0.03 * u); c.quadraticCurveTo(-0.5 * u, -0.02 * u, -0.82 * u, -0.2 * u); c.closePath();
      sf(c, '#A0612B', lw);
    },
    bow: function (c, u, lw, st) {
      c.save(); c.translate(0.24 * u, -0.08 * u); c.rotate(0.32 + st.sw * 0.25);
      c.beginPath(); c.moveTo(-0.06 * u, 0.05 * u); c.lineTo(-0.16 * u, 0.3 * u); c.lineTo(-0.04 * u, 0.24 * u); c.closePath();
      c.moveTo(0.06 * u, 0.05 * u); c.lineTo(0.18 * u, 0.3 * u); c.lineTo(0.05 * u, 0.25 * u); c.closePath();
      sf(c, '#A3162B', lw * 0.8);
      var p = new Path2D();
      p.moveTo(0, 0); p.bezierCurveTo(-0.15 * u, -0.34 * u, -0.48 * u, -0.26 * u, -0.44 * u, 0); p.bezierCurveTo(-0.48 * u, 0.24 * u, -0.15 * u, 0.3 * u, 0, 0);
      p.bezierCurveTo(0.15 * u, -0.34 * u, 0.48 * u, -0.26 * u, 0.44 * u, 0); p.bezierCurveTo(0.48 * u, 0.24 * u, 0.15 * u, 0.3 * u, 0, 0);
      c.fillStyle = CLOTH; c.fill(p);
      c.save(); c.clip(p); c.fillStyle = WHITE;
      var D = [[-0.3, -0.08], [-0.18, 0.1], [0.28, -0.1], [0.32, 0.12], [0.16, 0.02], [-0.36, 0.12]];
      for (var i = 0; i < D.length; i++) { circ(c, D[i][0] * u, D[i][1] * u, 0.035 * u); c.fill(); }
      c.restore();
      c.lineWidth = lw; c.strokeStyle = PLUM; c.stroke(p);
      ell(c, 0, 0, 0.08 * u, 0.1 * u); sf(c, CLOTH, lw * 0.8);
      c.restore();
    },
    beanie: function (c, u, lw) {
      var dome = new Path2D();
      dome.moveTo(-0.5 * u, -0.06 * u); dome.bezierCurveTo(-0.5 * u, -0.75 * u, 0.5 * u, -0.75 * u, 0.5 * u, -0.06 * u); dome.closePath();
      c.fillStyle = '#F5B83D'; c.fill(dome);
      c.save(); c.clip(dome); c.fillStyle = CLOTH; c.fillRect(-0.6 * u, -0.4 * u, 1.2 * u, 0.1 * u); c.restore();
      c.lineWidth = lw; c.strokeStyle = PLUM; c.stroke(dome);
      rrect(c, -0.54 * u, -0.17 * u, 1.08 * u, 0.24 * u, 0.08 * u); sf(c, '#E39B26', lw);
      c.beginPath();
      for (var k = -4; k <= 4; k++) { c.moveTo(k * 0.11 * u, -0.12 * u); c.lineTo(k * 0.11 * u, 0.02 * u); }
      line(c, lw * 0.5);
      c.beginPath();
      for (k = 0; k < 7; k++) { var a = k * TAU / 7, px = Math.cos(a) * 0.1 * u, py = -0.66 * u + Math.sin(a) * 0.1 * u; c.moveTo(px + 0.08 * u, py); c.arc(px, py, 0.08 * u, 0, TAU); }
      c.lineWidth = lw * 2; c.strokeStyle = PLUM; c.stroke(); c.fillStyle = WHITE; c.fill();
    },
    propeller: function (c, u, lw, st) {
      var dome = new Path2D();
      dome.moveTo(-0.46 * u, 0.04 * u); dome.bezierCurveTo(-0.46 * u, -0.52 * u, 0.46 * u, -0.52 * u, 0.46 * u, 0.04 * u); dome.closePath();
      c.save(); c.clip(dome);
      var COL = [CLOTH, '#FFD23F', '#4D6BFE', '#8EDB4F'];
      for (var i = 0; i < 4; i++) {
        c.beginPath(); c.moveTo(0, 0.04 * u); c.arc(0, 0.04 * u, u, PI + i * PI / 4, PI + (i + 1) * PI / 4); c.closePath();
        c.fillStyle = COL[i]; c.fill();
      }
      c.restore();
      c.lineWidth = lw; c.strokeStyle = PLUM; c.stroke(dome);
      c.beginPath(); c.moveTo(0, -0.36 * u); c.lineTo(0, -0.58 * u); line(c, lw * 1.2);
      var a = st.spin, ca = Math.cos(a), sa = Math.sin(a);
      var order = sa < 0 ? [1, -1] : [-1, 1];
      for (i = 0; i < 2; i++) {
        var sd = order[i];
        ell(c, sd * 0.26 * u * ca, -0.6 * u, Math.abs(ca) * 0.26 * u + 0.025 * u, 0.065 * u);
        sf(c, sd > 0 ? '#2EC4B6' : '#FF7F32', lw * 0.8);
      }
      circ(c, 0, -0.6 * u, 0.06 * u); sf(c, BUTTER, lw * 0.7);
    },
    horns: function (c, u, lw, st) {
      for (var i = 0; i < 2; i++) {
        var sd = i ? 1 : -1;
        c.save(); c.translate(sd * 0.3 * u, 0.03 * u); c.rotate(sd * 0.3 + st.sw * 0.12); c.scale(sd, 1);
        c.beginPath(); c.moveTo(-0.12 * u, 0); c.quadraticCurveTo(-0.1 * u, -0.32 * u, 0.15 * u, -0.47 * u);
        c.quadraticCurveTo(0.05 * u, -0.22 * u, 0.12 * u, 0); c.closePath();
        sf(c, CLOTH, lw);
        c.beginPath(); c.moveTo(-0.05 * u, -0.08 * u); c.quadraticCurveTo(-0.04 * u, -0.24 * u, 0.06 * u, -0.33 * u);
        c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = lw * 0.8; c.stroke();
        c.restore();
      }
    },
    umbrella: function (c, u, lw, st) {
      c.save(); c.translate(-0.1 * u, 0); c.rotate(-0.32 + st.sw * 0.3);
      c.beginPath(); c.moveTo(0, 0.06 * u); c.lineTo(0, -0.86 * u);
      c.lineCap = 'round'; line(c, lw * 2.4);
      c.strokeStyle = '#F4E1C1'; c.lineWidth = lw * 1.1; c.stroke();
      var can = new Path2D(), x0 = -0.56, x1 = 0.56, yb = -0.78, n = 6;
      can.moveTo(x0 * u, yb * u); can.quadraticCurveTo(0, -1.3 * u, x1 * u, yb * u);
      for (var k = n - 1; k >= 0; k--) {
        var xa = x0 + (x1 - x0) * (k + 1) / n, xb = x0 + (x1 - x0) * k / n;
        can.quadraticCurveTo((xa + xb) / 2 * u, (yb + 0.08) * u, xb * u, yb * u);
      }
      can.closePath();
      c.save(); c.clip(can);
      for (k = 0; k < n; k++) {
        c.beginPath(); c.moveTo(0, -1.06 * u);
        c.lineTo((x0 + (x1 - x0) * k / n) * u, (yb + 0.1) * u); c.lineTo((x0 + (x1 - x0) * (k + 1) / n) * u, (yb + 0.1) * u); c.closePath();
        c.fillStyle = (k % 2) ? '#FFE14D' : '#FF6F91'; c.fill();
      }
      c.restore();
      c.lineWidth = lw; c.strokeStyle = PLUM; c.stroke(can);
      circ(c, 0, -1.07 * u, 0.045 * u); sf(c, WHITE, lw * 0.6);
      c.restore();
    },
    candle: function (c, u, lw, st) {
      var body = new Path2D(); body.rect(-0.11 * u, -0.64 * u, 0.22 * u, 0.7 * u);
      c.fillStyle = WHITE; c.fill(body);
      c.save(); c.clip(body); c.beginPath();
      for (var k = -3; k < 6; k++) { var y = -0.64 * u + k * 0.16 * u; c.moveTo(-0.2 * u, y + 0.08 * u); c.lineTo(0.2 * u, y - 0.08 * u); }
      c.strokeStyle = '#FF6F91'; c.lineWidth = 0.06 * u; c.stroke(); c.restore();
      c.lineWidth = lw; c.strokeStyle = PLUM; c.stroke(body);
      c.beginPath(); c.moveTo(0, -0.64 * u); c.lineTo(0, -0.72 * u); line(c, lw * 0.8);
      var f = 1 + Math.sin(st.t * 17) * 0.1 + Math.sin(st.t * 29) * 0.07, tip = -st.sw * 0.12 * u;
      c.beginPath(); c.moveTo(0, -0.68 * u);
      c.bezierCurveTo(-0.14 * u, -0.74 * u, -0.08 * u + tip, -0.92 * u, tip, (-0.68 - 0.38 * f) * u);
      c.bezierCurveTo(0.08 * u + tip, -0.92 * u, 0.14 * u, -0.74 * u, 0, -0.68 * u);
      sf(c, '#FFB627', lw * 0.8);
      ell(c, tip * 0.4, -0.78 * u, 0.045 * u, 0.08 * u * f); c.fillStyle = '#FFF1A8'; c.fill();
    },
    pot: function (c, u, lw, st) {
      var f = st.facing;
      c.beginPath(); c.moveTo(-f * 0.42 * u, -0.26 * u); c.lineTo(-f * 0.98 * u, -0.42 * u); c.lineTo(-f * 1.0 * u, -0.32 * u); c.lineTo(-f * 0.44 * u, -0.14 * u); c.closePath();
      sf(c, '#8A5A33', lw);
      c.beginPath(); c.moveTo(-0.5 * u, 0.05 * u); c.lineTo(-0.42 * u, -0.5 * u); c.quadraticCurveTo(0, -0.58 * u, 0.42 * u, -0.5 * u); c.lineTo(0.5 * u, 0.05 * u); c.closePath();
      sf(c, '#EAF1F5', lw);
      c.fillStyle = CLOTH;
      circ(c, -0.2 * u, -0.3 * u, 0.05 * u); c.fill(); circ(c, 0.14 * u, -0.38 * u, 0.04 * u); c.fill(); circ(c, 0.22 * u, -0.18 * u, 0.05 * u); c.fill();
      rrect(c, -0.56 * u, -0.05 * u, 1.12 * u, 0.13 * u, 0.06 * u); sf(c, CLOTH, lw);
      c.beginPath(); c.moveTo(-0.34 * u, -0.42 * u); c.lineTo(-0.3 * u, -0.12 * u);
      c.strokeStyle = WHITE; c.lineWidth = lw * 1.2; c.stroke();
    },
    eggshell: function (c, u, lw) {
      c.beginPath(); c.moveTo(-0.46 * u, 0.04 * u);
      var n = 7;
      for (var k = 1; k <= n; k++) c.lineTo((-0.46 + 0.92 * k / n) * u, ((k % 2) ? -0.1 : 0.04) * u);
      c.bezierCurveTo(0.52 * u, -0.45 * u, 0.28 * u, -0.8 * u, 0, -0.8 * u);
      c.bezierCurveTo(-0.28 * u, -0.8 * u, -0.52 * u, -0.45 * u, -0.46 * u, 0.04 * u);
      c.closePath();
      sf(c, '#FFF6E0', lw);
      c.fillStyle = '#E3CFA8';
      circ(c, -0.18 * u, -0.5 * u, 0.03 * u); c.fill(); circ(c, 0.12 * u, -0.6 * u, 0.025 * u); c.fill(); circ(c, 0.24 * u, -0.34 * u, 0.03 * u); c.fill();
      c.beginPath(); c.moveTo(-0.3 * u, -0.38 * u); c.quadraticCurveTo(-0.26 * u, -0.6 * u, -0.1 * u, -0.68 * u);
      c.strokeStyle = WHITE; c.lineWidth = lw * 1.3; c.stroke();
    },
    santa: function (c, u, lw, st) {
      var tx = (0.5 + st.sw * 0.12) * u, ty = (-0.36 - Math.abs(st.sw) * 0.05) * u;
      c.beginPath(); c.moveTo(-0.48 * u, 0);
      c.bezierCurveTo(-0.42 * u, -0.6 * u, -0.05 * u, -0.92 * u, 0.24 * u, -0.78 * u);
      c.quadraticCurveTo(0.46 * u, -0.68 * u, tx, ty);
      c.quadraticCurveTo(0.34 * u, -0.5 * u, 0.3 * u, -0.46 * u);
      c.quadraticCurveTo(0.44 * u, -0.26 * u, 0.48 * u, 0); c.closePath();
      sf(c, CLOTH, lw);
      c.beginPath(); c.moveTo(-0.26 * u, -0.3 * u); c.quadraticCurveTo(-0.14 * u, -0.6 * u, 0.06 * u, -0.7 * u);
      c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = lw * 1.4; c.stroke();
      circ(c, tx, ty, 0.13 * u); sf(c, WHITE, lw);
      rrect(c, -0.56 * u, -0.14 * u, 1.12 * u, 0.24 * u, 0.12 * u); sf(c, WHITE, lw);
    },
    antlers: function (c, u, lw, st) {
      for (var i = 0; i < 2; i++) {
        var sd = i ? 1 : -1;
        c.save(); c.translate(sd * 0.22 * u, 0.04 * u); c.rotate(st.sw * 0.12); c.scale(sd, 1);
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0.04 * u, -0.36 * u, 0.3 * u, -0.7 * u);
        c.moveTo(0.06 * u, -0.27 * u); c.quadraticCurveTo(0.24 * u, -0.28 * u, 0.4 * u, -0.38 * u);
        c.moveTo(0.14 * u, -0.46 * u); c.quadraticCurveTo(0.06 * u, -0.58 * u, 0.06 * u, -0.72 * u);
        c.lineCap = 'round'; c.lineWidth = 0.13 * u + lw * 2; c.strokeStyle = PLUM; c.stroke();
        c.lineWidth = 0.13 * u; c.strokeStyle = '#B8763A'; c.stroke();
        c.restore();
      }
      circ(c, 0, -0.03 * u, 0.1 * u); sf(c, GOLD, lw);
      c.beginPath(); c.moveTo(0, -0.01 * u); c.lineTo(0, 0.05 * u); line(c, lw * 0.8);
    },
    tree: function (c, u, lw, st) {
      c.save(); c.rotate(st.sw * 0.1);
      c.fillStyle = '#8A5A33'; c.fillRect(-0.07 * u, -0.14 * u, 0.14 * u, 0.2 * u);
      for (var k = 0; k < 3; k++) {
        var w = (0.42 - k * 0.09) * u, b = (-0.1 - k * 0.25) * u;
        c.beginPath(); c.moveTo(0, b - 0.4 * u); c.lineTo(w, b); c.quadraticCurveTo(0, b + 0.1 * u, -w, b); c.closePath();
        sf(c, k % 2 ? '#55C98A' : '#3BB273', lw);
      }
      var B = [[-0.2, -0.14, '#FF6F91'], [0.16, -0.17, '#FFD23F'], [-0.06, -0.38, '#4D6BFE'], [0.12, -0.54, '#FF6F91']];
      for (k = 0; k < 4; k++) { circ(c, B[k][0] * u, B[k][1] * u, 0.055 * u); sf(c, B[k][2], lw * 0.7); }
      starPath(c, 0, -1.0 * u, 0.13 * u); sf(c, '#FFD23F', lw * 0.8);
      c.restore();
    },
    goldcherry: function (c, u, lw, st) {
      c.beginPath(); c.moveTo(0.02 * u, -0.4 * u);
      c.quadraticCurveTo((0.06 + st.sw * 0.08) * u, -0.72 * u, (0.24 + st.sw * 0.22) * u, -0.9 * u); line(c, lw * 1.15);
      circ(c, 0, -0.2 * u, 0.27 * u); sf(c, '#FFC928', lw);
      ell(c, -0.1 * u, -0.29 * u, 0.09 * u, 0.055 * u, -0.6); c.fillStyle = '#FFF6D0'; c.fill();
      var tw = 0.75 + 0.25 * Math.sin(st.t * 5);
      starPath(c, 0.27 * u, -0.42 * u, 0.12 * u * tw); sf(c, '#FFF1A8', lw * 0.7);
      starPath(c, -0.32 * u, -0.06 * u, 0.08 * u * (1.75 - tw)); sf(c, '#FFF1A8', lw * 0.6);
    },
    bagel: function (c, u, lw, st) {
      var y = (-0.46 + Math.sin(st.t * 2.4) * 0.05) * u;
      c.save(); c.translate(0, y); c.rotate(st.sw * 0.2);
      ell(c, 0, 0, 0.42 * u, 0.15 * u); c.lineWidth = 0.17 * u + lw * 2; c.strokeStyle = PLUM; c.stroke();
      c.lineWidth = 0.17 * u; c.strokeStyle = '#E5A04A'; c.stroke();
      ell(c, 0, -0.03 * u, 0.42 * u, 0.13 * u); c.lineWidth = 0.05 * u; c.strokeStyle = '#F8CE86'; c.stroke();
      c.fillStyle = PLUM;
      for (var k = 0; k < 9; k++) { var a = k * TAU / 9 + 0.2; circ(c, Math.cos(a) * 0.42 * u, Math.sin(a) * 0.15 * u, 0.022 * u); c.fill(); }
      c.restore();
    },
    cake: function (c, u, lw, st) {
      c.save(); c.rotate(st.sw * 0.08);
      c.beginPath(); c.moveTo(-0.5 * u, 0.04 * u); c.lineTo(-0.5 * u, -0.44 * u); c.lineTo(0.46 * u, -0.44 * u); c.lineTo(0.46 * u, 0.04 * u); c.closePath(); sf(c, '#F6C67E', lw);
      c.fillStyle = '#FF6F91'; c.fillRect(-0.5 * u + lw / 2, -0.22 * u, 0.96 * u - lw, 0.09 * u);
      c.beginPath(); c.moveTo(-0.54 * u, -0.5 * u); c.lineTo(0.5 * u, -0.5 * u); c.lineTo(0.5 * u, -0.38 * u);
      for (var k = 0; k < 4; k++) c.quadraticCurveTo((0.5 - (k + 0.5) * 0.26) * u, (k % 2 ? -0.24 : -0.16) * u, (0.5 - (k + 1) * 0.26) * u, -0.38 * u);
      c.closePath(); sf(c, '#FFF8EE', lw);
      circ(c, 0.02 * u, -0.6 * u, 0.13 * u); sf(c, CLOTH, lw);
      circ(c, -0.02 * u, -0.64 * u, 0.035 * u); c.fillStyle = WHITE; c.fill();
      c.restore();
    },
    /* — пончик, блины, рожок, цыплёнок, чайник, колпак — */
    donut: function (c, u, lw) {
      ell(c, 0, -0.17 * u, 0.56 * u, 0.25 * u); sf(c, '#E5A04A', lw);
      c.beginPath(); c.moveTo(-0.52 * u, -0.2 * u);
      c.bezierCurveTo(-0.5 * u, -0.54 * u, 0.5 * u, -0.54 * u, 0.52 * u, -0.2 * u);
      var X = [0.52, 0.3, 0.1, -0.12, -0.32, -0.52], Y = [0, 0, -0.08, 0.01, -0.07, -0.2];
      for (var i = 1; i < 6; i++) c.quadraticCurveTo((X[i - 1] + X[i]) / 2 * u, (i % 2 ? 0.06 : -0.02) * u, X[i] * u, (i === 5 ? -0.2 : Y[i] - 0.06) * u);
      c.closePath(); sf(c, '#FF8FB1', lw);
      ell(c, 0, -0.31 * u, 0.16 * u, 0.055 * u); sf(c, '#A85F2A', lw * 0.8);
      var D = [[-0.36, -0.24, 0.5], [-0.24, -0.36, -0.4], [0.27, -0.36, 0.7], [0.38, -0.23, -0.6], [0.08, -0.18, 0.2], [-0.14, -0.17, 1.2]];
      c.lineCap = 'round'; c.lineWidth = 0.045 * u;
      for (i = 0; i < D.length; i++) {
        c.beginPath(); c.moveTo((D[i][0] - Math.cos(D[i][2]) * 0.04) * u, (D[i][1] - Math.sin(D[i][2]) * 0.04) * u); c.lineTo((D[i][0] + Math.cos(D[i][2]) * 0.04) * u, (D[i][1] + Math.sin(D[i][2]) * 0.04) * u);
        c.strokeStyle = SPRINKLE[(i * 2 + 1) % 7]; c.stroke();
      }
    },
    pancakes: function (c, u, lw) {
      var B = [[0.03, -0.06, 0.55], [-0.03, -0.2, 0.52], [0.02, -0.34, 0.5]];
      for (var i = 0; i < 3; i++) {
        rrect(c, (B[i][0] - B[i][2]) * u, (B[i][1] - 0.08) * u, B[i][2] * 2 * u, 0.17 * u, 0.085 * u); sf(c, i % 2 ? '#F3BE68' : '#E9A94E', lw);
      }
      c.beginPath(); c.moveTo(-0.44 * u, -0.42 * u);
      c.quadraticCurveTo(0, -0.56 * u, 0.46 * u, -0.42 * u);
      c.quadraticCurveTo(0.48 * u, -0.12 * u, 0.36 * u, -0.14 * u); c.quadraticCurveTo(0.27 * u, -0.16 * u, 0.24 * u, -0.34 * u);
      c.lineTo(-0.12 * u, -0.34 * u); c.quadraticCurveTo(-0.16 * u, -0.02 * u, -0.26 * u, -0.05 * u); c.quadraticCurveTo(-0.34 * u, -0.08 * u, -0.33 * u, -0.34 * u);
      c.closePath(); sf(c, '#B5541C', lw * 0.8);
      c.save(); c.translate(0.02 * u, -0.54 * u); c.rotate(-0.12); rrect(c, -0.15 * u, -0.09 * u, 0.3 * u, 0.18 * u, 0.04 * u); sf(c, '#FFE98A', lw * 0.8); c.restore();
      c.beginPath(); c.moveTo(-0.3 * u, -0.41 * u); c.lineTo(-0.2 * u, -0.43 * u); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = lw; c.stroke();
    },
    icecream: function (c, u, lw) {
      c.save(); c.rotate(0.14);
      c.beginPath(); c.moveTo(-0.32 * u, -0.34 * u); c.lineTo(0.06 * u, -1.06 * u); c.lineTo(0.34 * u, -0.34 * u); c.closePath(); sf(c, '#E9A94E', lw);
      c.save(); c.clip(); c.beginPath();
      for (var k = -3; k < 5; k++) { c.moveTo(k * 0.18 * u, -0.3 * u); c.lineTo((k * 0.18 + 0.5) * u, -1.1 * u); c.moveTo(k * 0.18 * u, -0.3 * u); c.lineTo((k * 0.18 - 0.5) * u, -1.1 * u); }
      c.strokeStyle = '#B8763A'; c.lineWidth = lw * 0.6; c.stroke(); c.restore();
      c.restore();
      c.beginPath(); c.moveTo(-0.5 * u, -0.04 * u);
      c.bezierCurveTo(-0.56 * u, -0.5 * u, 0.5 * u, -0.56 * u, 0.5 * u, -0.06 * u);
      c.quadraticCurveTo(0.5 * u, 0.2 * u, 0.38 * u, 0.18 * u); c.quadraticCurveTo(0.28 * u, 0.14 * u, 0.24 * u, 0.02 * u);
      c.quadraticCurveTo(0.1 * u, 0.1 * u, -0.06 * u, 0.02 * u); c.quadraticCurveTo(-0.1 * u, 0.28 * u, -0.2 * u, 0.26 * u); c.quadraticCurveTo(-0.3 * u, 0.24 * u, -0.28 * u, 0.02 * u);
      c.quadraticCurveTo(-0.46 * u, 0.1 * u, -0.5 * u, -0.04 * u); c.closePath(); sf(c, '#BFEBD8', lw);
      c.fillStyle = '#5C3A1E';
      var C = [[-0.3, -0.18], [-0.1, -0.1], [0.1, -0.24], [0.3, -0.12], [-0.12, -0.3]];
      for (k = 0; k < C.length; k++) { ell(c, C[k][0] * u, C[k][1] * u, 0.045 * u, 0.028 * u, k); c.fill(); }
    },
    chick: function (c, u, lw, st) {
      c.save(); c.rotate(st.sw * 0.12);
      c.beginPath(); c.moveTo(0.02 * u, -0.7 * u); c.quadraticCurveTo(-0.06 * u, -0.84 * u, -0.12 * u, -0.82 * u); c.moveTo(0.02 * u, -0.7 * u); c.quadraticCurveTo(0.03 * u, -0.86 * u, 0.1 * u, -0.87 * u); line(c, lw);
      ell(c, 0, -0.34 * u, 0.42 * u, 0.39 * u); sf(c, '#FFDB45', lw);
      ell(c, -0.36 * u, -0.26 * u, 0.1 * u, 0.17 * u, 0.5); sf(c, '#F7C21E', lw * 0.8);
      ell(c, 0.36 * u, -0.26 * u, 0.1 * u, 0.17 * u, -0.5); sf(c, '#F7C21E', lw * 0.8);
      c.fillStyle = PLUM; circ(c, -0.14 * u, -0.45 * u, 0.05 * u); c.fill(); circ(c, 0.14 * u, -0.45 * u, 0.05 * u); c.fill();
      c.fillStyle = WHITE; circ(c, -0.155 * u, -0.465 * u, 0.018 * u); c.fill(); circ(c, 0.125 * u, -0.465 * u, 0.018 * u); c.fill();
      c.fillStyle = 'rgba(255,111,145,0.6)'; ell(c, -0.25 * u, -0.35 * u, 0.06 * u, 0.035 * u); c.fill(); ell(c, 0.25 * u, -0.35 * u, 0.06 * u, 0.035 * u); c.fill();
      c.beginPath(); c.moveTo(-0.09 * u, -0.37 * u); c.quadraticCurveTo(0, -0.44 * u, 0.09 * u, -0.37 * u); c.lineTo(0, -0.26 * u); c.closePath(); sf(c, '#FF7F32', lw * 0.7);
      c.restore();
    },
    teapot: function (c, u, lw, st) {
      c.save(); c.scale(st.facing || 1, 1);
      c.beginPath(); c.arc(-0.42 * u, -0.34 * u, 0.2 * u, 0, TAU); c.lineWidth = 0.09 * u + lw * 2; c.strokeStyle = PLUM; c.stroke(); c.lineWidth = 0.09 * u; c.strokeStyle = '#5BA8DE'; c.stroke();
      c.beginPath(); c.moveTo(0.3 * u, -0.14 * u); c.quadraticCurveTo(0.58 * u, -0.18 * u, 0.6 * u, -0.6 * u); c.lineTo(0.76 * u, -0.6 * u); c.quadraticCurveTo(0.76 * u, -0.06 * u, 0.36 * u, -0.02 * u); c.closePath(); sf(c, '#5BA8DE', lw);
      ell(c, 0, -0.31 * u, 0.46 * u, 0.34 * u); sf(c, '#7EC8F5', lw);
      ell(c, 0, -0.6 * u, 0.24 * u, 0.075 * u); sf(c, '#5BA8DE', lw); circ(c, 0, -0.73 * u, 0.075 * u); sf(c, BUTTER, lw * 0.8);
      c.fillStyle = WHITE; for (var i = 0; i < 5; i++) { circ(c, (-0.28 + i * 0.14) * u, (-0.26 + (i % 2) * 0.1) * u, 0.045 * u); c.fill(); }
      c.beginPath(); c.moveTo(-0.33 * u, -0.42 * u); c.quadraticCurveTo(-0.26 * u, -0.54 * u, -0.14 * u, -0.57 * u); c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = lw * 1.2; c.stroke();
      c.restore();
    },
    wizard: function (c, u, lw, st) {
      ell(c, 0, -0.02 * u, 0.68 * u, 0.15 * u); sf(c, '#3B3FA8', lw);
      c.beginPath(); c.moveTo(-0.4 * u, -0.04 * u); c.quadraticCurveTo(-0.2 * u, -0.6 * u, -0.06 * u, -0.86 * u);
      c.quadraticCurveTo(0.06 * u, -1.12 * u, (0.36 + st.sw * 0.1) * u, -1.02 * u); c.quadraticCurveTo(0.18 * u, -0.92 * u, 0.2 * u, -0.76 * u);
      c.quadraticCurveTo(0.26 * u, -0.4 * u, 0.4 * u, -0.04 * u); c.quadraticCurveTo(0, 0.08 * u, -0.4 * u, -0.04 * u); c.closePath(); sf(c, '#4D55D6', lw);
      c.beginPath(); c.moveTo(-0.4 * u, -0.05 * u); c.quadraticCurveTo(0, 0.08 * u, 0.4 * u, -0.05 * u); c.lineTo(0.35 * u, -0.18 * u); c.quadraticCurveTo(0, -0.06 * u, -0.34 * u, -0.18 * u); c.closePath(); sf(c, GOLD, lw * 0.8);
      starPath(c, -0.04 * u, -0.42 * u, 0.13 * u); sf(c, '#FFE14D', lw * 0.6);
      starPath(c, 0.17 * u, -0.3 * u, 0.07 * u); c.fillStyle = '#FFF1A8'; c.fill(); starPath(c, 0.06 * u, -0.72 * u, 0.07 * u); c.fill();
      circ(c, -0.2 * u, -0.29 * u, 0.028 * u); c.fill();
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
  /* нос-помидор, повязка, апельсинки, медаль: те же рисовалки берёт 3D (js/kit3d.js) */
  var FACE_SHOP = {
    tomato: function (c, e, g) {
      var s = e * 1.12, y = g.cyc ? g.EY + e * 2.1 : (g.EY + g.MY) / 2 - e * 0.35;
      circ(c, 0, y, s); sf(c, '#F0412E', g.lw * 0.8);
      ell(c, -s * 0.42, y - s * 0.1, s * 0.18, s * 0.28, 0.5); c.fillStyle = 'rgba(255,255,255,0.85)'; c.fill();
      c.beginPath();
      for (var k = 0; k < 10; k++) { var a = PI / 2 + k * PI / 5, q = (k % 2 ? 0.2 : 0.62) * s; c.lineTo(Math.cos(a) * q, y - s * 0.86 + Math.sin(a) * q * 0.55); }
      c.closePath(); sf(c, '#3BB273', g.lw * 0.5);
    },
    patch: function (c, e, g) {
      var x = g.cyc ? 0 : -g.EX, s = g.cyc ? 1.5 : 1.15;
      c.beginPath(); c.moveTo(-e * 4.2, g.EY + e * 0.5); c.quadraticCurveTo(x, g.EY - e * 0.9, e * 4.2, g.EY - e * 2.1);
      c.lineCap = 'round'; c.strokeStyle = PLUM; c.lineWidth = e * 0.34; c.stroke();
      c.beginPath(); c.moveTo(x - e * 1.25 * s, g.EY - e * 0.75 * s); c.quadraticCurveTo(x, g.EY - e * 1.35 * s, x + e * 1.25 * s, g.EY - e * 0.85 * s);
      c.quadraticCurveTo(x + e * 1.25 * s, g.EY + e * 1.15 * s, x, g.EY + e * 1.25 * s); c.quadraticCurveTo(x - e * 1.25 * s, g.EY + e * 1.15 * s, x - e * 1.25 * s, g.EY - e * 0.75 * s); c.closePath();
      c.fillStyle = PLUM; c.fill();
      // вместо черепа — вишенка с косточками-ложками
      c.beginPath(); c.moveTo(x - e * 0.55, g.EY + e * 0.55); c.lineTo(x + e * 0.55, g.EY - e * 0.45); c.moveTo(x + e * 0.55, g.EY + e * 0.55); c.lineTo(x - e * 0.55, g.EY - e * 0.45);
      c.strokeStyle = WHITE; c.lineWidth = e * 0.18; c.stroke();
      circ(c, x, g.EY + e * 0.05, e * 0.34); c.fillStyle = '#FF4F79'; c.fill();
    },
    slices: function (c, e, g) {
      var one = function (x, R) {
        circ(c, x, g.EY, R); c.globalAlpha = g.A * 0.32; c.fillStyle = '#FFC46B'; c.fill(); c.globalAlpha = g.A;
        c.lineWidth = R * 0.34 + g.lw * 1.2; c.strokeStyle = PLUM; c.stroke(); c.lineWidth = R * 0.34; c.strokeStyle = '#FF9F1C'; c.stroke();
        c.beginPath();
        for (var k = 0; k < 8; k++) { var a = k * TAU / 8 + 0.2; c.moveTo(x + Math.cos(a) * R * 0.88, g.EY + Math.sin(a) * R * 0.88); c.lineTo(x + Math.cos(a) * R * 1.12, g.EY + Math.sin(a) * R * 1.12); }
        c.strokeStyle = '#FFF3DA'; c.lineWidth = e * 0.13; c.stroke();
      };
      if (g.cyc) { one(0, e * 1.85); return; }
      c.beginPath(); c.moveTo(-g.EX + e, g.EY - e * 0.3); c.quadraticCurveTo(0, g.EY - e * 0.75, g.EX - e, g.EY - e * 0.3); line(c, g.lw * 1.4);
      one(-g.EX, e * 1.36); one(g.EX, e * 1.36);
    },
    medal: function (c, e, g) {
      var y = g.MY + e * 1.95, s = e * 0.95;
      for (var i = 0; i < 2; i++) {
        var sd = i ? 1 : -1;
        c.beginPath(); c.moveTo(sd * e * 1.75, y - s * 1.45); c.lineTo(sd * e * 1.0, y - s * 1.6); c.lineTo(0, y - s * 0.75); c.lineTo(sd * e * 0.4, y - s * 0.4); c.closePath(); sf(c, i ? '#4D6BFE' : '#7088FF', g.lw * 0.8);
      }
      c.beginPath();
      for (var k = 0; k <= 40; k++) { var a = k / 40 * TAU, q = s * (1 + Math.cos(a * 10) * 0.06); c.lineTo(Math.cos(a) * q, y + Math.sin(a) * q); }
      c.closePath(); sf(c, '#E5A04A', g.lw);
      circ(c, 0, y, s * 0.68); c.fillStyle = '#F8CE86'; c.fill();
      c.fillStyle = '#5C3A1E'; var P = [[-0.3, -0.25], [0.28, -0.3], [0.02, 0.08], [-0.28, 0.32], [0.34, 0.26]];
      for (k = 0; k < 5; k++) { circ(c, P[k][0] * s, y + P[k][1] * s, s * 0.12); c.fill(); }
    }
  };
  for (var fsk in FACE_SHOP) FACE_ACC[fsk] = FACE_SHOP[fsk];

  /* BODY_ACC рисуются в координатах тела (низ-центр = 0,0). */
  var BODY_ACC = {
    scarf: function (c, J, FX, FY, e, lw) {
      var r = J.r, Y = FY + e * 3.2 * (1 - J.sq * 0.4), th = e * 1.3;
      J._widthAt(Y);
      var xl = J._wl - 0.06 * r, xr = J._wr + 0.06 * r, cx = (xl + xr) / 2;
      var side = J.faceDir >= 0 ? -1 : 1;
      var ax = side < 0 ? xl + 0.32 * r : xr - 0.32 * r;
      c.save(); c.translate(ax, Y + th * 0.2); c.rotate(side * 0.22 + J.lean * 1.4 + Math.sin(J.t * 2.1) * 0.05 + J.leanv * 0.05);
      var tail = new Path2D();
      tail.moveTo(-e * 0.5, 0); tail.lineTo(e * 0.5, 0); tail.lineTo(e * 0.56, e * 2.5); tail.lineTo(-e * 0.44, e * 2.5); tail.closePath();
      c.fillStyle = CLOTH; c.fill(tail);
      c.save(); c.clip(tail); c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillRect(-e, e * 0.7, e * 2, e * 0.45); c.fillRect(-e, e * 1.6, e * 2, e * 0.45); c.fillRect(-e * 0.12, 0, e * 0.3, e * 3); c.restore();
      c.lineWidth = lw; c.strokeStyle = PLUM; c.stroke(tail);
      c.beginPath();
      for (var k = 0; k < 4; k++) { var fx = -e * 0.38 + k * e * 0.28; c.moveTo(fx, e * 2.5); c.lineTo(fx + e * 0.03, e * 2.9); }
      line(c, lw * 0.7);
      c.restore();
      var band = new Path2D();
      band.moveTo(xl, Y - th / 2); band.quadraticCurveTo(cx, Y - th / 2 + e * 0.55, xr, Y - th / 2);
      band.lineTo(xr, Y + th / 2); band.quadraticCurveTo(cx, Y + th / 2 + e * 0.65, xl, Y + th / 2); band.closePath();
      c.fillStyle = CLOTH; c.fill(band);
      c.save(); c.clip(band); c.fillStyle = 'rgba(255,255,255,0.55)';
      for (var x = xl + e * 0.2; x < xr; x += e * 0.9) c.fillRect(x, Y - th, e * 0.4, th * 3);
      c.fillRect(xl, Y - e * 0.05 + e * 0.25, xr - xl, e * 0.34);
      c.restore();
      c.lineWidth = lw; c.strokeStyle = PLUM; c.stroke(band);
    },
    beads: function (c, J, FX, FY, e, lw) {
      var Y = FY + e * 2.95 * (1 - J.sq * 0.4);
      J._widthAt(Y);
      var xl = J._wl + 0.12 * J.r, xr = J._wr - 0.12 * J.r;
      var n = clamp(Math.round((xr - xl) / (e * 0.95)), 5, 11), i, x, y;
      c.beginPath();
      for (i = 0; i < n; i++) { x = xl + (xr - xl) * i / (n - 1); y = Y + Math.sin(PI * i / (n - 1)) * e; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      line(c, lw * 0.5);
      for (i = 0; i < n; i++) {
        x = xl + (xr - xl) * i / (n - 1); y = Y + Math.sin(PI * i / (n - 1)) * e;
        circ(c, x, y, e * 0.44); sf(c, (i % 2) ? '#3D4FC4' : '#E0245E', lw * 0.6);
        circ(c, x - e * 0.14, y - e * 0.14, e * 0.1); c.fillStyle = WHITE; c.fill();
      }
    },
    bib: function (c, J, FX, FY, e, lw) {
      var Y0 = FY + e * 2.55 * (1 - J.sq * 0.4);
      J._widthAt(Y0);
      c.beginPath(); c.moveTo(FX - e * 1.6, Y0); c.lineTo(J._wl + e * 0.1, Y0 - e * 0.3);
      c.moveTo(FX + e * 1.6, Y0); c.lineTo(J._wr - e * 0.1, Y0 - e * 0.3);
      c.strokeStyle = WHITE; c.lineWidth = lw * 1.4; c.stroke(); line(c, lw * 0.4);
      var p = new Path2D();
      p.moveTo(FX - e * 1.7, Y0); p.quadraticCurveTo(FX, Y0 + e * 0.9, FX + e * 1.7, Y0);
      p.bezierCurveTo(FX + e * 2.3, Y0 + e * 2.9, FX - e * 2.3, Y0 + e * 2.9, FX - e * 1.7, Y0); p.closePath();
      c.lineWidth = lw * 2.6; c.strokeStyle = PLUM; c.stroke(p);
      c.lineWidth = lw * 1.4; c.strokeStyle = CLOTH; c.stroke(p);
      c.fillStyle = WHITE; c.fill(p);
      var cy = Y0 + e * 1.45;
      c.beginPath(); c.moveTo(FX, cy - e * 0.2); c.quadraticCurveTo(FX + e * 0.1, cy - e * 0.6, FX + e * 0.35, cy - e * 0.7); line(c, lw * 0.6);
      circ(c, FX, cy, e * 0.28); sf(c, CLOTH, lw * 0.6);
    },
    headphones: function (c, J, FX, FY, e, lw, g) {
      var r = J.r, Y = FY + g.EY;
      J._widthAt(Y);
      var xl = J._wl, xr = J._wr, topY = J.py[0] - 0.4 * r;
      c.beginPath(); c.moveTo(xl + 0.04 * r, Y - 0.1 * r);
      c.bezierCurveTo(xl - 0.06 * r, topY, xr + 0.06 * r, topY, xr - 0.04 * r, Y - 0.1 * r);
      c.lineWidth = lw * 3.4; c.strokeStyle = PLUM; c.stroke();
      c.lineWidth = lw * 1.6; c.strokeStyle = MINT; c.stroke();
      for (var i = 0; i < 2; i++) {
        var x = i ? xr : xl;
        rrect(c, x - 0.15 * r, Y - 0.27 * r, 0.3 * r, 0.54 * r, 0.13 * r); sf(c, MINT, lw);
        ell(c, x + (i ? -0.04 : 0.04) * r, Y, 0.06 * r, 0.16 * r); c.fillStyle = '#1F8F85'; c.fill();
      }
    }
  };

  /* ---------------- что берём из картинок ---------------- */
  var PK = 0;                                  // масштаб для кэша у рисуемой сейчас желейки
  var RIB = new Float32Array(48);
  var HAT_LIVE = { propeller: 1, candle: 1 };  // крутятся и горят — рисуются каждый кадр
  var HAT_SWAY = { cherry: 1, mint: 1, bow: 1, horns: 1, umbrella: 1 };
  var HAT_FACING = { cap: 1, pot: 1, teapot: 1 };
  // рисовалки для картинок кэша
  function hatPaint(hat, u, lw, sw, facing, pal) { return function (c) { hat(c, u, lw, { t: 0, facing: facing, sw: sw, spin: 0, pal: pal }); }; }
  function fillPaint(f, size, lw) { return function (c) { FILL_DRAW[f.k](c, size, lw, f); }; }
  function bubblePaint(br, lw) {
    return function (c) {
      circ(c, 0, 0, br); c.lineWidth = lw;
      c.globalAlpha = 0.25; c.fillStyle = WHITE; c.fill(); c.globalAlpha = 0.7; c.strokeStyle = WHITE; c.stroke();
      circ(c, -br * 0.35, -br * 0.35, br * 0.28); c.globalAlpha = 0.9; c.fill();
    };
  }
  function faceAcc(ctx, fn, id, e, g) {
    var s = PK ? sprite('a|' + id + '|' + e.toFixed(2) + '|' + g.lw.toFixed(2) + (g.cyc ? 'c' : '') + (id === 'freckles' ? g.pal.deep : '') + (HALO || ''),
      -5 * e, -3.2 * e, 10 * e, 8.8 * e, PK, function (c) {
        var A = g.A; g.A = 1; fn(c, e, g); g.A = A;
      }) : null;
    if (s) stamp(ctx, s); else fn(ctx, e, g);
  }

  /* ---------------- класс Jelly ---------------- */
  var GX = 0, GY = 0, WX = 0, WY = 0, CH = 0, CR = 0;

  function Jelly(look, o) {
    o = o || {};
    this.r = o.r || 34;
    this.dx = new Float32Array(N); this.dy = new Float32Array(N);
    this.vx = new Float32Array(N); this.vy = new Float32Array(N);
    this.ax = new Float32Array(N); this.ay = new Float32Array(N);
    this.px = new Float32Array(N); this.py = new Float32Array(N);
    this.x = 0; this.y = 0; this.bvx = 0; this.bvy = 0;
    this.grounded = true; this.facing = 1; this.faceDir = 1;
    this.sq = 0; this.sqv = 0; this.lean = 0; this.leanv = 0;
    this.hatA = 0; this.hatAV = 0;
    this.t = Math.random() * 100;
    this.blinkT = 0.6 + Math.random() * 3; this.blink = 0;
    this.ouch = 0; this.airT = 0; this.groundY = null; this.spin = Math.random() * 6;
    this._init = false; this._emote = null; this._emoteAge = 9;
    this._wl = 0; this._wr = 0;
    // живость: взгляд, реакции, рот, появление, радость
    this.gx = 0; this.gy = 0; this._look = null;
    this.glanceT = 1 + Math.random() * 3; this.glx = 0; this.gly = 0;
    this.faceOff = 0; this.squint = 0; this.ouchKind = 1; this.mouthOpen = 0;
    this.stepPh = 0; this.spawnT = -1; this.celebT = -1; this.celebDir = 1;
    this._st = { lx: 0, ly: 0, side: 1, pal: null, t: 0, rim: false, open: 0 };
    this._g = { EX: 0, EY: 0, MY: 0, lw: 2, A: 1, cyc: false, pal: null };
    this._hs = { t: 0, facing: 1, sw: 0, spin: 0, pal: null };
    this.look = null;
    this.setLook(look);
  }

  Jelly.prototype.setLook = function (look) {
    var L = validate(look), prev = this.look;
    this.look = L;
    this.S = getShape(L.shape);
    this.pal = palette(flavorColor(L.flavor));
    if (!prev || prev.shape !== L.shape || prev.filling !== L.filling || prev.flavor !== L.flavor) {
      var seed = hashStr(L.shape + '|' + L.filling + '|' + L.flavor);
      this.fillItems = makeFilling(this.S, L.filling, seed);
      this.bubbles = makeBubbles(this.S, seed ^ 0x9e3779b9);
    }
    if (prev) {
      var changed = false;
      for (var k in L) if (L[k] !== prev[k]) changed = true;
      if (changed) { this.sqv = Math.max(this.sqv, 3.2); this.hatAV += 4; }
    }
  };

  Jelly.prototype.squash = function (amount) {
    var a = clamp(+amount || 0, 0, 1);
    this.sqv = Math.max(this.sqv, a * 7.5);
    var S = this.S;
    // растекание: низ разъезжается сильнее, чем верх
    for (var i = 0; i < N; i++) {
      this.vx[i] += S.rx[i] * a * (0.9 + 0.9 * (1 - S.wt[i]));
    }
    this.hatAV += (Math.random() - 0.5) * a * 6;
    if (a >= 0.55) this.squint = Math.max(this.squint, 0.18 + a * 0.3);
  };

  /* смотреть на точку (мировые координаты) или lookAt(null) — снова смотрит куда бежит */
  Jelly.prototype.lookAt = function (x, y) {
    if (x == null || y == null || !isFinite(+x) || !isFinite(+y)) { this._look = null; return; }
    if (!this._look) this._look = { x: 0, y: 0 };
    this._look.x = +x; this._look.y = +y;
  };

  var SPAWN_D = 0.62, CELEB_D = 0.85;
  /* появление: выплюхивается из лужицы с перелётом пружины */
  Jelly.prototype.spawn = function () {
    this.spawnT = 0; this.celebT = -1;
    this.sq = 0; this.sqv = 0; this.hatAV += 3;
    this.blink = 0; this.ouch = 0; this.squint = 0;
  };
  /* радость: подпрыгнуть на месте с оборотом (только картинка, физика не трогается) */
  Jelly.prototype.celebrate = function () {
    if (this.spawnT >= 0) return;
    this.celebT = 0;
    this.celebDir = this.facing < 0 ? -1 : 1;
  };
  Object.defineProperty(Jelly.prototype, 'spawning', { get: function () { return this.spawnT >= 0; } });
  Object.defineProperty(Jelly.prototype, 'celebrating', { get: function () { return this.celebT >= 0; } });

  var BLINK_D = 0.15;
  Jelly.prototype._blinkAmt = function () {
    if (this.spawnT >= 0) return this.spawnT / SPAWN_D < 0.5 ? 1 : 0;
    if (this.blink <= 0) return 0;
    return Math.sin(PI * clamp(1 - this.blink / BLINK_D, 0, 1));
  };
  // визуальная высота подскока и поворот при радости
  Jelly.prototype._celeb = function () {
    var c = this.celebT / CELEB_D;
    if (this.celebT < 0 || c < 0.16 || c >= 0.8) { CH = 0; CR = 0; return; }
    var u = (c - 0.16) / 0.64;
    CH = Math.sin(u * PI) * this.r * 1.15;
    var e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
    CR = this.celebDir * TAU * e;
  };

  Jelly.prototype.poke = function (nx, ny, power) {
    nx = +nx || 0; ny = +ny || 0;
    var l = Math.sqrt(nx * nx + ny * ny);
    if (l < 1e-6) { nx = 0; ny = 1; } else { nx /= l; ny /= l; }
    var p = clamp(+power || 0, 0, 1), S = this.S;
    for (var i = 0; i < N; i++) {
      var f = -(S.ux[i] * nx + S.uy[i] * ny);
      if (f < 0) f = 0;
      var k = p * (3.4 * f + 1.1 * S.wt[i]);
      this.vx[i] += nx * k; this.vy[i] += ny * k;
    }
    this.leanv += nx * p * 3.8;
    this.sqv += ny * p * 3;
    this.hatAV += nx * p * 9;
    if (p >= 0.6) {
      // «ой»: глаза-крестики на сильный удар, зажмуренные — на средний
      if (this.ouch <= 0) this.ouchKind = p >= 0.85 ? 2 : 1;
      this.ouch = Math.max(this.ouch, 0.42 + (p - 0.6) * 0.4);
    } else if (p > 0.3) this.squint = Math.max(this.squint, 0.12 + p * 0.25);
  };

  Jelly.prototype._resetBody = function () {
    for (var i = 0; i < N; i++) { this.dx[i] = this.dy[i] = this.vx[i] = this.vy[i] = 0; }
    this.sq = this.sqv = this.lean = this.leanv = this.hatA = this.hatAV = 0;
  };

  Jelly.prototype.update = function (dt, s) {
    s = s || {};
    dt = dt > 0 ? (dt > 0.05 ? 0.05 : dt) : 0;
    var r = this.r, S = this.S, i;
    var x = +s.x || 0, y = +s.y || 0, vx = +s.vx || 0, vy = +s.vy || 0, grounded = !!s.grounded;
    if (!this._init || Math.abs(x - this.x) > r * 6 || Math.abs(y - this.y) > r * 6) {
      this._init = true; this._resetBody();
      this.x = x; this.y = y; this.bvx = vx; this.bvy = vy; this.grounded = grounded;
      if (grounded) this.groundY = y + r;
    }
    if (s.facing) this.facing = s.facing < 0 ? -1 : 1;

    var dvx = vx - this.bvx, dvy = vy - this.bvy;
    var landed = grounded && !this.grounded;
    if (landed && this.bvy > 220) this.squash(clamp((this.bvy - 150) / 1500, 0.15, 1));
    if (!grounded && this.grounded && vy < -250) {
      // отрыв: резко вытянуться, верх «догоняет» с опозданием
      this.sqv -= 4.4;
      for (i = 0; i < N; i++) this.vy[i] += S.wt[i] * 0.9;
    }
    if (Math.abs(dvx) + Math.abs(dvy) < 6000) {
      var ix = -dvx / r * 0.05, iy = landed ? 0 : -dvy / r * 0.035;
      for (i = 0; i < N; i++) { this.vx[i] += ix * S.wt[i]; this.vy[i] += iy * S.wt[i]; }
      this.leanv -= dvx / r * 0.035;
    }
    this.x = x; this.y = y; this.bvx = vx; this.bvy = vy; this.grounded = grounded;
    if (grounded) { this.groundY = y + r; this.airT = 0; } else this.airT += dt;

    this.t += dt;
    // моргание раз в 2–5 с, иногда двойное
    this.blinkT -= dt; this.blink -= dt;
    if (this.blinkT <= 0) {
      this.blink = BLINK_D;
      this.blinkT = Math.random() < 0.2 ? 0.3 : 2 + Math.random() * 3;
    }
    if (this.ouch > 0) this.ouch -= dt;
    if (this.squint > 0) this.squint -= dt;
    this._emoteAge += dt;
    this.spin += dt * (7 + Math.abs(vy) / 70 + Math.abs(vx) / 120);
    this.faceDir += (this.facing - this.faceDir) * Math.min(1, dt * 9);

    // взгляд
    var still = grounded && Math.abs(vx) < 40, tgx, tgy;
    if (this._look) {
      var ex = this._look.x - x, ey = this._look.y - (y + (S.face[1] - 0.3) * r);
      var ed = Math.sqrt(ex * ex + ey * ey) || 1, em = Math.min(1, ed / (r * 2.2));
      tgx = ex / ed * em; tgy = ey / ed * em;
    } else {
      tgx = this.facing * 0.55 + vx / 900; tgy = vy / 1400;
      if (still) {
        this.glanceT -= dt;
        if (this.glanceT <= 0) {
          this.glanceT = 1.2 + Math.random() * 3;
          if (Math.random() < 0.6) { this.glx = Math.random() * 1.6 - 0.8 - this.facing * 0.3; this.gly = Math.random() * 0.9 - 0.55; }
          else { this.glx = 0; this.gly = 0; }
        }
        tgx += this.glx; tgy += this.gly;
      } else { this.glx = this.gly = 0; }
    }
    tgx = clamp(tgx, -1, 1); tgy = clamp(tgy, -1, 1);
    var gk = Math.min(1, dt * 16);
    this.gx += (tgx - this.gx) * gk; this.gy += (tgy - this.gy) * gk;
    var foT = this._look ? this.gx * 0.16 : this.faceDir * 0.16;
    this.faceOff += (foT - this.faceOff) * Math.min(1, dt * 8);

    // рот: открывается в прыжке, на радость и когда «говорит» облачком
    var mo = grounded ? 0 : (vy < 0 ? 1 : 0.45);
    if (this.celebT >= 0) mo = 1;
    if (this._emote && this._emoteAge < 0.6) mo = Math.max(mo, 0.7 * Math.abs(Math.sin(this._emoteAge * 17)));
    this.mouthOpen += (mo - this.mouthOpen) * Math.min(1, dt * 16);

    var sqT, leanT = clamp(-vx / r * 0.009, -0.22, 0.22);
    if (grounded) {
      var run = Math.min(1, Math.abs(vx) / 450);
      // дыхание и лёгкое покачивание в покое
      sqT = Math.sin(this.t * 2.3) * 0.032 * (1 - run) + Math.sin(this.t * 15) * 0.045 * run;
      if (still) leanT += Math.sin(this.t * 1.15) * 0.03;
      // дрожание желе на бегу: каждый «шаг» — толчок
      if (run > 0.15) {
        this.stepPh += dt * (4.5 + 6 * run);
        if (this.stepPh >= 1) {
          this.stepPh -= 1;
          this.sqv += 1.5 * run;
          for (i = 0; i < N; i++) {
            this.vx[i] += (Math.random() - 0.5) * 0.7 * run * S.wt[i];
            this.vy[i] += (Math.random() - 0.3) * 0.5 * run * S.wt[i];
          }
          this.hatAV += (Math.random() - 0.5) * 2.5 * run;
        }
      } else this.stepPh = 0.5;
    } else {
      // вверх — вытянут сильно, на спуске — чуть меньше
      sqT = vy < 0 ? -Math.min(0.27, -vy / 3800) : -Math.min(0.14, vy / 6000);
    }

    // появление
    if (this.spawnT >= 0) {
      this.spawnT += dt;
      if (this.spawnT >= SPAWN_D) { this.spawnT = -1; this.sqv += 1.2; }
    }
    // радость: присесть — подпрыгнуть с оборотом — шлёпнуться
    if (this.celebT >= 0) {
      var c0 = this.celebT / CELEB_D;
      this.celebT += dt;
      var c1 = this.celebT / CELEB_D;
      if (c1 < 0.16) sqT = 0.3;
      else if (c1 < 0.8) sqT = -0.22;
      if (c0 < 0.16 && c1 >= 0.16) { this.sqv -= 4; this.hatAV += this.celebDir * 4; }
      if (c0 < 0.8 && c1 >= 0.8) this.squash(0.5);
      if (c1 >= 1) this.celebT = -1;
    }

    var n = Math.ceil(dt / H - 1e-6);
    if (n > 6) n = 6;
    var h = n ? dt / n : 0;
    for (var k = 0; k < n; k++) this._step(h, sqT, leanT);
  };

  Jelly.prototype._gl = function (rx, ry) {
    var y2 = 1 - (1 - ry) * (1 - this.sq);
    GX = rx * (1 + this.sq * 0.7) + this.lean * (1 - y2) * 0.5;
    GY = y2;
  };

  Jelly.prototype._step = function (h, sqT, leanT) {
    var K = 150, C = 4.3, KN = 260, S = this.S;
    var dx = this.dx, dy = this.dy, vx = this.vx, vy = this.vy, ax = this.ax, ay = this.ay, i;
    for (i = 0; i < N; i++) {
      var ip = i ? i - 1 : N - 1, inn = i === N - 1 ? 0 : i + 1;
      ax[i] = -K * dx[i] - C * vx[i] + KN * ((dx[ip] + dx[inn]) * 0.5 - dx[i]);
      ay[i] = -K * dy[i] - C * vy[i] + KN * ((dy[ip] + dy[inn]) * 0.5 - dy[i]);
    }
    var gr = this.grounded;
    for (i = 0; i < N; i++) {
      vx[i] += ax[i] * h; vy[i] += ay[i] * h;
      dx[i] += vx[i] * h; dy[i] += vy[i] * h;
      if (gr && S.ry[i] > 0.9) {
        if (dy[i] > 0) { dy[i] = 0; if (vy[i] > 0) vy[i] = 0; }
        vx[i] *= 0.9;
      }
      var l2 = dx[i] * dx[i] + dy[i] * dy[i];
      if (l2 > 0.3) { var f = Math.sqrt(0.3 / l2); dx[i] *= f; dy[i] *= f; }
    }
    this.sqv += (-170 * (this.sq - sqT) - 6.2 * this.sqv) * h;
    this.sq += this.sqv * h;
    if (this.sq > 0.5) { this.sq = 0.5; if (this.sqv > 0) this.sqv = 0; }
    if (this.sq < -0.32) { this.sq = -0.32; if (this.sqv < 0) this.sqv = 0; }
    this.leanv += (-110 * (this.lean - leanT) - 4.6 * this.leanv) * h;
    this.lean = clamp(this.lean + this.leanv * h, -0.45, 0.45);
    this._gl(S.rx[1], S.ry[1]); var x1 = GX + dx[1], y1 = GY + dy[1];
    this._gl(S.rx[N - 1], S.ry[N - 1]); var x2 = GX + dx[N - 1], y2 = GY + dy[N - 1];
    var target = Math.atan2(y1 - y2, x1 - x2);
    this.hatAV += (-240 * (this.hatA - target) - 8 * this.hatAV) * h;
    this.hatA = clamp(this.hatA + this.hatAV * h, -1.2, 1.2);
  };

  Jelly.prototype._computePoints = function () {
    var S = this.S, r = this.r, gr = this.grounded;
    for (var i = 0; i < N; i++) {
      this._gl(S.rx[i], S.ry[i]);
      var X = (GX + this.dx[i]) * r, Y = (GY - 1 + this.dy[i]) * r;
      if (gr && Y > 0) Y = 0;
      this.px[i] = X; this.py[i] = Y;
    }
  };

  // точка внутри тела (в единицах покоя) -> локальные px с учётом деформации
  Jelly.prototype._warp = function (rx, ry) {
    var S = this.S;
    this._gl(rx, ry);
    var gx = GX, gy = GY, sw = 0, sx = 0, sy = 0;
    for (var i = 0; i < N; i++) {
      var ddx = rx - S.rx[i], ddy = ry - S.ry[i], q = ddx * ddx + ddy * ddy + 0.03, w = 1 / (q * q);
      sw += w; sx += w * this.dx[i]; sy += w * this.dy[i];
    }
    WX = (gx + sx / sw * 0.9) * this.r;
    WY = (gy - 1 + sy / sw * 0.9) * this.r;
  };

  Jelly.prototype._widthAt = function (Y) {
    var mn = 1e9, mx = -1e9, px = this.px, py = this.py;
    for (var i = 0, j = N - 1; i < N; j = i++) {
      if ((py[i] - Y) * (py[j] - Y) <= 0 && py[i] !== py[j]) {
        var x = px[i] + (Y - py[i]) * (px[j] - px[i]) / (py[j] - py[i]);
        if (x < mn) mn = x; if (x > mx) mx = x;
      }
    }
    if (mn > mx) { mn = -this.r * 0.8; mx = this.r * 0.8; }
    this._wl = mn; this._wr = mx;
  };

  Jelly.prototype._pathInto = function (p, ox, oy) {
    var px = this.px, py = this.py;
    p.moveTo(px[0] + ox, py[0] + oy);
    for (var i = 0; i < N; i++) {
      var i0 = (i + N - 1) % N, i2 = (i + 1) % N, i3 = (i + 2) % N;
      p.bezierCurveTo(
        px[i] + (px[i2] - px[i0]) / 6 + ox, py[i] + (py[i2] - py[i0]) / 6 + oy,
        px[i2] - (px[i3] - px[i]) / 6 + ox, py[i2] - (py[i3] - py[i]) / 6 + oy,
        px[i2] + ox, py[i2] + oy);
    }
    p.closePath();
    return p;
  };
  Jelly.prototype._path = function () { return this._pathInto(new Path2D(), 0, 0); };
  // полумесяц внутри тела: контур минус контур, сдвинутый на (ox, oy)
  Jelly.prototype._crescent = function (ctx, ox, oy) {
    ctx.beginPath();
    this._pathInto(ctx, 0, 0); this._pathInto(ctx, ox, oy);
  };

  Jelly.prototype.draw = function (ctx, o) {
    o = o || {};
    var sc = o.scale == null ? 1 : +o.scale, al = o.alpha == null ? 1 : +o.alpha;
    if (!(al > 0.001) || !(sc > 0.001)) return;
    var r = this.r, S = this.S, pal = this.pal, L = this.look;
    var bx = this.x, by = this.y + r;
    var em = o.emote ? String(o.emote) : null;
    if (em !== this._emote) { this._emote = em; this._emoteAge = 0; }

    ctx.save();
    var A = ctx.globalAlpha * al;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    // появление: из лужицы с перелётом пружины; радость: подскок с оборотом
    var spX = 1, spY = 1, spA = 1, hatK = 1, tagA = 1;
    if (this.spawnT >= 0) {
      var sk = clamp(this.spawnT / SPAWN_D, 0, 1);
      spY = 0.08 + 0.92 * (1 - Math.exp(-6 * sk) * Math.cos(10 * sk));
      spX = 1 + (1 - spY) * 0.9;
      spA = clamp(sk / 0.08, 0, 1);
      hatK = backOut(clamp((sk - 0.3) / 0.45, 0, 1));
      tagA = clamp((sk - 0.45) / 0.4, 0, 1);
    }
    this._celeb();
    var hop = CH, rot = CR;

    // тень на столе: сжимается и бледнеет с высотой; желе отбрасывает цветной блик
    var shY = o.shadowY != null ? o.shadowY : (this.grounded ? by : this.groundY);
    if (shY != null && !o.noShadow) {
      var hgt = shY - by + hop;
      if (hgt > -3) {
        var k = clamp(1 - hgt / (r * 6), 0.25, 1);
        var shW = r * S.w * 1.12 * (1 + this.sq * 0.7) * k * sc * spX, shH = r * 0.2 * k * sc;
        var shX = bx + this.lean * r * 0.1;
        ctx.globalAlpha = A * spA * 0.2 * (0.25 + 0.75 * k);
        ctx.fillStyle = PLUM;
        ell(ctx, shX, shY, shW, shH); ctx.fill();
        ctx.globalAlpha = A * spA * 0.32 * k * k;
        ctx.fillStyle = pal.base;
        ell(ctx, shX + shW * 0.12, shY - shH * 0.1, shW * 0.5, shH * 0.45); ctx.fill();
      }
    }

    ctx.translate(bx, by - hop * sc);
    if (sc !== 1) ctx.scale(sc, sc);
    PK = pixelScale(ctx);
    this._computePoints();
    var path = this._path();
    var LW = Math.max(1.8, 3 * r / 34);

    ctx.save();
    if (spX !== 1 || spY !== 1) ctx.scale(spX, spY);
    if (rot) { var rcy = -r * (1 - S.top) * 0.5; ctx.translate(0, rcy); ctx.rotate(rot); ctx.translate(0, -rcy); }
    var BA = A * spA;

    // тело: просвечивает, внутри начинка, блики и тень
    ctx.globalAlpha = BA * 0.9; ctx.fillStyle = this._grads(ctx).body; ctx.fill(path);
    ctx.save(); ctx.clip(path);
    this._drawInside(ctx, BA, LW);
    ctx.restore();
    ctx.globalAlpha = BA; ctx.strokeStyle = pal.line; ctx.lineWidth = LW; ctx.stroke(path);

    // лицо и аксессуары
    if (!o.noFace) this._drawFace(ctx, BA, LW, path);

    // шапка
    var hat = HATS[L.hat];
    if (hat && hatK > 0.01) {
      var hs = this._hs;
      hs.t = this.t; hs.facing = this.faceDir >= 0 ? 1 : -1; hs.sw = clamp(-this.hatAV * 0.06, -1, 1); hs.spin = this.spin; hs.pal = pal;
      ctx.save();
      ctx.translate(this.px[0], this.py[0]); ctx.rotate(this.hatA); ctx.translate(0, r * 0.05);
      if (hatK !== 1) ctx.scale(hatK / spX, hatK / spY);
      ctx.globalAlpha = BA; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      var hspr = null;
      if (PK && hatK === 1 && !HAT_LIVE[L.hat]) {
        // покачивание — ступеньками по 0.08 (меньше пикселя на кончике шапки), поворот к цели — только у кепки и кастрюли
        var sw = HAT_SWAY[L.hat] ? Math.round(hs.sw * 12) / 12 : 0;
        var face = HAT_FACING[L.hat] ? hs.facing : 1;
        hspr = sprite('h|' + L.hat + '|' + r.toFixed(1) + '|' + sw + '|' + face, -1.2 * r, -1.5 * r, 2.4 * r, 2.1 * r, PK, hatPaint(hat, r, LW * 0.9, sw, face, pal));
      }
      if (hspr) stamp(ctx, hspr); else hat(ctx, r, LW * 0.9, hs);
      ctx.restore();
    }
    ctx.restore();

    // бирка, галочка, облачко — не крутятся и не сплющиваются; размер шрифта от r (читается на ТВ)
    var headTop = -(1 - S.top) * r * (1 - this.sq * 0.5) * spY;
    var top = headTop - (HAT_H[L.hat] || 0) * r * hatK - r * 0.22;
    var cx = this.lean * (1 - S.top) * 0.5 * r;
    // имя читается с дивана: на экране не мельче 21 px (в больших залах желейки маленькие, а ярлычок — нет)
    var tagFs = Math.max(14, r * 0.5), cvs = ctx.canvas;
    if (PK && cvs) tagFs = Math.max(tagFs, Math.min(34, 21 * Math.min(cvs.width / 1600, cvs.height / 900) / PK));
    ctx.globalAlpha = A * tagA;
    if (tagA > 0.01 && o.tags) {   // отложить: имена всех рисует Jelly.drawTags
      if ((o.name != null && o.name !== '') || o.ready || this._emote) o.tags.push({ J: this, m: ctx.getTransform(), a: A * tagA, name: o.name != null ? String(o.name) : '', ready: !!o.ready, cx: cx, top: top, headTop: headTop, fs: tagFs, r: r, tilt: -0.05 + this.lean * 0.25 });
    } else if (tagA > 0.01) {
      if (o.name != null && o.name !== '') {
        top = drawTag(ctx, String(o.name), cx, top, headTop, tagFs, !!o.ready, -0.05 + this.lean * 0.25) - r * 0.12;
      } else if (o.ready) {
        drawCheck(ctx, cx, top - r * 0.3, tagFs * 0.62);
        top -= r * 0.65;
      }
      if (this._emote) drawBubble(ctx, String(this._emote), cx, top, Math.max(15, r * 0.56), backOut(clamp(this._emoteAge / 0.22, 0, 1)), this.t);
    }

    ctx.restore();
  };

  // переливы считаются один раз на желейку: пересоздаются, только если сменился холст, размер или вкус
  Jelly.prototype._grads = function (ctx) {
    var g = this._gr, r = this.r, S = this.S, pal = this.pal;
    if (g && g.ctx === ctx && g.r === r && g.S === S && g.pal === pal) return g;
    var h = (1 - S.top) * r, body = ctx.createLinearGradient(0, -h, 0, r * 0.05);
    body.addColorStop(0, pal.top); body.addColorStop(0.5, pal.base); body.addColorStop(1, pal.low);
    var glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, 'rgba(' + pal.glow + ',0.85)'); glow.addColorStop(0.45, 'rgba(' + pal.glow + ',0.38)'); glow.addColorStop(1, 'rgba(' + pal.glow + ',0)');
    return (this._gr = { ctx: ctx, r: r, S: S, pal: pal, body: body, glow: glow });
  };

  Jelly.prototype._drawInside = function (ctx, A, LW) {
    var S = this.S, r = this.r, pal = this.pal, L = this.look, t = this.t, i, k;

    // два слоя
    if (L.filling === 'layers') {
      var lc = L.flavor === 'milk' ? '#FF4F79' : '#FFF3E2';
      var ly = 1 - (1 - S.top) * 0.42, xs = [], ys = [];
      for (k = 0; k <= 10; k++) {
        this._warp(-1.4 + 2.8 * k / 10, ly + ((k % 2) ? 0.035 : -0.035));
        xs.push(WX); ys.push(WY);
      }
      ctx.beginPath(); ctx.moveTo(xs[0], ys[0]);
      for (k = 1; k < xs.length - 1; k++) ctx.quadraticCurveTo(xs[k], ys[k], (xs[k] + xs[k + 1]) / 2, (ys[k] + ys[k + 1]) / 2);
      ctx.lineTo(xs[10], ys[10]); ctx.lineTo(xs[10], r); ctx.lineTo(xs[0], r); ctx.closePath();
      ctx.globalAlpha = A * 0.9; ctx.fillStyle = lc; ctx.fill();
    }

    // начинка
    var it = this.fillItems;
    if (it && it.length) {
      ctx.globalAlpha = A;
      var flw = Math.max(1, r * 0.035);
      for (i = 0; i < it.length; i++) {
        var f = it[i];
        this._warp(f.x, f.y);
        var fs = f.s * r, spr = PK ? sprite('f|' + f.k + f.c + '|' + fs.toFixed(1), -1.35 * fs - 2 * flw, -1.9 * fs - 2 * flw, 2.7 * fs + 4 * flw, 3.1 * fs + 4 * flw, PK, fillPaint(f, fs, flw)) : null;
        ctx.save(); ctx.translate(WX, WY); ctx.rotate(f.rot + this.lean * 0.6);
        if (spr) stamp(ctx, spr); else FILL_DRAW[f.k](ctx, fs, flw, f);
        ctx.restore();
      }
    }
    // «утопить» начинку в желе
    if ((it && it.length) || L.filling === 'layers') {
      ctx.globalAlpha = A * 0.36; ctx.fillStyle = pal.base; ctx.fillRect(-2 * r, -3 * r, 4 * r, 4 * r);
    }

    // свет проходит насквозь: середина светлее (плоское пятно, не градиент)
    this._warp(S.face[0] * 0.5 - 0.12, (S.top + 1) * 0.5 - 0.05);
    ctx.globalAlpha = A * 0.2; ctx.fillStyle = pal.light;
    ell(ctx, WX, WY, r * S.w * 0.62 * (1 + this.sq * 0.5), r * (1 - S.top) * 0.3 * (1 - this.sq * 0.5), this.lean * 0.4);
    ctx.fill();

    // тёмная полоса снизу + густая тень по нижнему краю (полумесяц по контуру)
    ctx.globalAlpha = A * 0.26; ctx.fillStyle = pal.dark;
    ell(ctx, this.lean * r * 0.1, r * 0.78, r * 1.75 * (1 + this.sq * 0.7), r * 1.08 * (1 - this.sq * 0.8));
    ctx.fill();
    ctx.globalAlpha = A * 0.4; ctx.fillStyle = pal.deep;
    this._crescent(ctx, -r * 0.06, -r * 0.17); ctx.fill('evenodd');
    // свет собирается у дна напротив блика — так светится настоящее желе
    this._warp(0.34 * S.w, 0.62);
    ctx.save(); ctx.translate(WX, WY); ctx.scale(r * 0.85 * (1 + this.sq * 0.5), r * 0.52 * (1 - this.sq * 0.4));
    ctx.globalAlpha = A * 0.8; ctx.fillStyle = this._grads(ctx).glow; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
    // светлый ободок по верхнему краю — толща мармелада
    ctx.globalAlpha = A * 0.38; ctx.fillStyle = pal.pale;
    this._crescent(ctx, r * 0.07, r * 0.1); ctx.fill('evenodd');

    // сироп у пудинга
    if (S.syrup) {
      var cyR = S.top + 0.3, D = [0, 0.12, 0, 0.22, 0.02, 0, 0.16, 0, 0.26, 0, 0.1, 0];
      ctx.beginPath();
      for (k = 0; k < D.length; k++) {
        this._warp(-1.3 + 2.6 * k / (D.length - 1), cyR + D[k]);
        if (k) ctx.lineTo(WX, WY); else ctx.moveTo(WX, WY);
      }
      ctx.lineTo(WX, -4 * r); ctx.lineTo(-2 * r, -4 * r); ctx.closePath();
      ctx.globalAlpha = A * 0.78; ctx.fillStyle = pal.deep; ctx.fill();
      ctx.globalAlpha = A * 0.5; ctx.strokeStyle = pal.deep; ctx.lineWidth = r * 0.06; ctx.stroke();
    }

    // рёбра формочки
    if (S.ribs) {
      var nr = S.ribs.length;
      for (k = 0; k < nr; k++) {
        var xb = S.ribs[k], o6 = k * 6;
        this._warp(xb * S.w * 1.05, 0.97); RIB[o6] = WX; RIB[o6 + 1] = WY;
        this._warp(xb * S.w * 1.1, S.yc); RIB[o6 + 2] = WX; RIB[o6 + 3] = WY;
        this._warp(xb * S.w * 0.42, S.top + 0.18); RIB[o6 + 4] = WX; RIB[o6 + 5] = WY;
      }
      ctx.beginPath();
      for (k = 0; k < nr * 6; k += 6) { ctx.moveTo(RIB[k], RIB[k + 1]); ctx.quadraticCurveTo(RIB[k + 2], RIB[k + 3], RIB[k + 4], RIB[k + 5]); }
      ctx.globalAlpha = A * 0.45; ctx.strokeStyle = pal.light; ctx.lineWidth = r * 0.09; ctx.stroke();
      ctx.beginPath();
      for (k = 0; k < nr * 6; k += 6) { ctx.moveTo(RIB[k] + r * 0.06, RIB[k + 1]); ctx.quadraticCurveTo(RIB[k + 2] + r * 0.06, RIB[k + 3], RIB[k + 4] + r * 0.04, RIB[k + 5]); }
      ctx.globalAlpha = A * 0.32; ctx.strokeStyle = pal.dark; ctx.lineWidth = r * 0.045; ctx.stroke();
    }
    if (S.tier != null) {
      ctx.beginPath();
      for (k = 0; k <= 8; k++) {
        var tx = -1.2 + 2.4 * k / 8;
        this._warp(tx, S.tier + 0.12 * (1 - tx * tx / 1.44));
        if (k) ctx.lineTo(WX, WY); else ctx.moveTo(WX, WY);
      }
      ctx.globalAlpha = A * 0.4; ctx.strokeStyle = pal.light; ctx.lineWidth = r * 0.08; ctx.stroke();
    }

    // пузырьки
    var bb = this.bubbles;
    ctx.lineWidth = Math.max(1, r * 0.035);
    for (i = 0; i < bb.length; i++) {
      var b = bb[i], fr = (t * b.sp + b.ph) % 1;
      var bxr = b.x + Math.sin(t * 2 + b.ph * 6) * 0.03, byr = b.y0 - fr * (b.y0 - (S.top + 0.35));
      if (!insideInner(S, bxr, byr)) continue;
      this._warp(bxr, byr);
      var ba = Math.sin(fr * PI), br = b.rr * r;
      if (PK) {
        var bs = sprite('b|' + br.toFixed(1) + '|' + ctx.lineWidth.toFixed(2), -br - 2, -br - 2, 2 * br + 4, 2 * br + 4, PK, bubblePaint(br, ctx.lineWidth));
        if (bs) { ctx.globalAlpha = A * ba; ctx.drawImage(bs.c, WX + bs.x, WY + bs.y, bs.w, bs.h); continue; }
      }
      circ(ctx, WX, WY, br);
      ctx.globalAlpha = A * 0.25 * ba; ctx.fillStyle = WHITE; ctx.fill();
      ctx.globalAlpha = A * 0.7 * ba; ctx.strokeStyle = WHITE; ctx.stroke();
      circ(ctx, WX - b.rr * r * 0.35, WY - b.rr * r * 0.35, b.rr * r * 0.28); ctx.globalAlpha = A * 0.9 * ba; ctx.fillStyle = WHITE; ctx.fill();
    }

    // яркий блик: «фасолина» + точка рядом
    this._warp(S.hl[0], S.hl[1]);
    var ha = S.hlA + this.lean * 0.4, hcx = WX, hcy = WY;
    ctx.globalAlpha = A * 0.95; ctx.fillStyle = WHITE;
    ell(ctx, hcx, hcy, r * 0.23 * S.hlS * (1 + this.sq * 0.4), r * 0.105 * S.hlS * (1 - this.sq * 0.4), ha);
    var ca = Math.cos(ha), sa = Math.sin(ha), dd = r * 0.36 * S.hlS, dr = r * 0.05 * S.hlS;
    ctx.moveTo(hcx + ca * dd + dr, hcy + sa * dd);
    ctx.arc(hcx + ca * dd, hcy + sa * dd, dr, 0, TAU);
    ctx.fill();
    // отражение снизу справа — короткая дуга
    this._warp(-S.hl[0] * 0.95, 0.72);
    ctx.beginPath();
    ctx.arc(WX - r * 0.5, WY - r * 0.55, r * 0.62, 0.32, 0.95);
    ctx.globalAlpha = A * 0.5; ctx.strokeStyle = WHITE; ctx.lineWidth = r * 0.06; ctx.stroke();
    ctx.globalAlpha = A;
  };

  function cheeks(c, e, g, A) {   // лёгкий румянец у всех
    c.globalAlpha = A * 0.3; c.fillStyle = '#FF4F79';
    ell(c, -g.EX * 1.32, g.EY + e * 1.35, e * 0.62, e * 0.36); c.fill();
    ell(c, g.EX * 1.32, g.EY + e * 1.35, e * 0.62, e * 0.36); c.fill();
    c.globalAlpha = A;
  }

  Jelly.prototype._drawFace = function (ctx, A, LW, path) {
    var S = this.S, r = this.r, L = this.look, pal = this.pal;
    var e = 0.152 * r * S.fs;
    var fx = S.face[0] + this.faceOff + clamp(this.bvx / 2500, -0.07, 0.07) + this.gx * 0.04;
    var fy = S.face[1] + clamp(this.bvy / 7000, -0.07, 0.07) + this.gy * 0.035;
    this._warp(fx, fy);
    var FX = WX, FY = WY;
    var g = this._g, st = this._st;
    g.EX = e * 2.3; g.EY = -e * 0.35; g.MY = e * 1.9; g.lw = LW * 0.85; g.A = A; g.pal = pal;
    var celeb = this.celebT >= 0, spawning = this.spawnT >= 0;
    // реакции: «ой» (крестики или зажмурился), зажмуривание, радость (^^)
    var eyesId = L.eyes;
    if (!EYES[eyesId]) eyesId = 'big';
    if (this.ouch > 0) eyesId = this.ouchKind === 2 ? 'xx' : 'ouch';
    else if (this.squint > 0) eyesId = 'ouch';
    else if (celeb) eyesId = 'happy';
    g.cyc = L.eyes === 'cyclops';
    st.lx = clamp(this.gx * 1.25, -1.25, 1.25);
    st.ly = clamp(this.gy * 1.2, -1.2, 1.2);
    st.pal = pal; st.t = this.t; st.rim = pal.dim;
    st.open = spawning ? clamp(this.spawnT / SPAWN_D * 2 - 0.6, 0, 0.8) : this.mouthOpen;

    HALO = pal.dim ? pal.pale : null;
    ctx.save();
    ctx.translate(FX, FY);
    ctx.rotate(this.lean * 0.35);
    ctx.scale(1 + this.sq * 0.35, 1 - this.sq * 0.5);
    ctx.globalAlpha = A; ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    if (FACE_PRE[L.acc]) faceAcc(ctx, FACE_PRE[L.acc], L.acc, e, g);
    else cheeks(ctx, e, g, A);

    // глаза: моргание — веко сплющивает глаз, на пике закрыт
    var special = eyesId === 'happy' || eyesId === 'ouch' || eyesId === 'xx';
    var bAmt = special ? 0 : this._blinkAmt();
    var closed = bAmt > 0.62;
    var persp = this.faceOff / 0.16;
    if (eyesId === 'cyclops') {
      if (closed) eyeClosed(ctx, 0, g.EY, e * 1.6);
      else {
        st.side = 1;
        if (bAmt > 0.02) { ctx.save(); ctx.translate(0, g.EY); ctx.scale(1, 1 - bAmt); ctx.translate(0, -g.EY); }
        EYES.cyclops(ctx, 0, g.EY - e * 0.1, e, st);
        if (bAmt > 0.02) ctx.restore();
      }
    } else if (g.cyc && eyesId === 'happy') {
      EYES.happy(ctx, 0, g.EY, e * 1.5, st);
    } else {
      for (var i = 0; i < 2; i++) {
        var side = i ? 1 : -1, x = side * g.EX;
        var ek = e * (1 - 0.07 * persp * -side);
        st.side = side;
        if (eyesId === 'ouch') eyeOuch(ctx, x, g.EY, ek, side);
        else if (eyesId === 'xx') eyeX(ctx, x, g.EY, ek);
        else if (closed) eyeClosed(ctx, x, g.EY, ek);
        else if (bAmt > 0.02) {
          ctx.save(); ctx.translate(x, g.EY); ctx.scale(1, 1 - bAmt); ctx.translate(-x, -g.EY);
          EYES[eyesId](ctx, x, g.EY, ek, st);
          ctx.restore();
        } else EYES[eyesId](ctx, x, g.EY, ek, st);
      }
    }
    // рот: «ой» при ударе; в прыжке/на радость открывается (у кого рот не открывается — круглое «о»)
    var mId = L.mouth;
    if (!MOUTHS[mId]) mId = 'smile';
    if (this.ouch > 0) mId = 'ouch';
    else if (celeb && !OPENABLE[mId]) mId = 'smile';
    else if (st.open > 0.45 && !OPENABLE[mId]) mId = 'o';
    MOUTHS[mId](ctx, 0, g.MY, e, st);

    if (FACE_ACC[L.acc]) faceAcc(ctx, FACE_ACC[L.acc], L.acc, e, g);
    ctx.restore();
    HALO = null;

    if (BODY_ACC[L.acc]) {
      ctx.globalAlpha = A; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (L.acc === 'bib') { ctx.save(); ctx.clip(path); BODY_ACC.bib(ctx, this, FX, FY, e, LW * 0.85, g); ctx.restore(); }
      else BODY_ACC[L.acc](ctx, this, FX, FY, e, LW * 0.85, g);
    }
  };

  /* ---------------- бирка, галочка, облачко ---------------- */
  function drawCheck(ctx, x, y, rr) {
    circ(ctx, x, y, rr); sf(ctx, MINT, Math.max(2, rr * 0.22));
    ctx.beginPath(); ctx.moveTo(x - rr * 0.45, y + rr * 0.02); ctx.lineTo(x - rr * 0.1, y + rr * 0.38); ctx.lineTo(x + rr * 0.5, y - rr * 0.4);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; line(ctx, Math.max(2, rr * 0.26));
  }

  // возвращает y верхнего края бирки
  var tagW = new Map();
  // Имена одной пачкой: поверх желеек; что налезло — плавно поднимается над соседом, ниточка тянется следом.
  Jelly.drawTags = function (ctx, list) {
    var now = performance.now(), put = [], i, j, q, k;
    for (i = 0; i < list.length; i++) {
      q = list[i]; k = q.m.d || 1;
      if (q.name) {
        var key = q.fs + '|' + q.name;
        q.tw = tagW.get(key);
        if (q.tw === undefined) { ctx.font = q.fs + 'px ' + FONT; q.tw = ctx.measureText(q.name).width; }
        q.w = (q.tw + q.fs * (q.ready ? 2.4 : 1.7)) * k; q.h = q.fs * 1.7 * k;
      } else { q.w = q.r * k; q.h = q.r * 0.65 * k; }
      q.X = q.m.a * q.cx + q.m.e; q.Y = q.m.d * q.top + q.m.f;
    }
    // порядок по кругу постоянный (кто раньше в списке, тот на месте) — ярлычки не мечутся
    for (i = 0; i < list.length; i++) {
      q = list[i]; q.up = 0;
      for (var pass = 0; pass < 8; pass++) {
        var hit = false;
        for (j = 0; j < put.length; j++) {
          var b = put[j], y = q.Y - q.up, by = b.Y - b.up;
          if (Math.abs(q.X - b.X) < (q.w + b.w) / 2 && y - q.h < by && by - b.h < y) { q.up = q.Y - (by - b.h) + 1; hit = true; }
        }
        if (!hit) break;
      }
      if (q.Y - q.up - q.h < 0) q.up = Math.max(0, q.Y - q.h);   // не выше края экрана
      put.push(q);
    }
    for (i = 0; i < list.length; i++) {
      q = list[i]; k = q.m.d || 1;
      var J = q.J, dt = Math.min(0.1, (now - (J._tagT || now)) / 1000), up = q.up / k;
      J._tagUp = J._tagUp == null ? up : J._tagUp + (up - J._tagUp) * (1 - Math.exp(-dt * 14)); J._tagT = now;
      if (Math.abs(up - J._tagUp) < 0.3) J._tagUp = up;
      var top = q.top - J._tagUp, r = q.r;
      ctx.save(); ctx.setTransform(q.m); ctx.globalAlpha = q.a; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (q.name) top = drawTag(ctx, q.name, q.cx, top, q.headTop, q.fs, q.ready, q.tilt) - r * 0.12;
      else if (q.ready) { drawCheck(ctx, q.cx, top - r * 0.3, q.fs * 0.62); top -= r * 0.65; }
      if (J._emote) drawBubble(ctx, String(J._emote), q.cx, top, Math.max(15, r * 0.56), backOut(clamp(J._emoteAge / 0.22, 0, 1)), J.t);
      ctx.restore();
    }
  };

  function drawTag(ctx, text, cx, bottom, headTop, fs, ready, tilt) {
    var font = fs + 'px ' + FONT, tw, fr = PK && fontReady(font, text);
    var key = fs + '|' + text;
    tw = fr ? tagW.get(key) : undefined;
    if (tw === undefined) {
      ctx.font = font; tw = ctx.measureText(text).width;
      if (fr) { if (tagW.size > 200) tagW.clear(); tagW.set(key, tw); }
    }
    var h = fs * 1.5, notch = h * 0.42, hole = fs * 0.2;
    var w = notch + hole * 2.2 + tw + fs * 0.6;
    var x0 = cx - w / 2, y0 = bottom - h, my = y0 + h / 2;
    // ниточка
    ctx.beginPath(); ctx.moveTo(x0 + notch * 0.95, my); ctx.quadraticCurveTo(x0 + notch, bottom + (headTop - bottom) * 0.6, cx, headTop + fs * 0.1);
    line(ctx, Math.max(1.2, fs * 0.08));
    ctx.save();
    ctx.translate(cx, my); ctx.rotate(tilt);
    var spr = fr ? sprite('t|' + key + '|' + (ready ? 1 : 0), -w / 2 - fs * 0.2, -h / 2 - fs * 0.7, w + fs * 1.7, h + fs * 0.9, PK, function (c) { tagBody(c, text, -w / 2, -h / 2, w, fs, ready); }) : null;
    if (spr) stamp(ctx, spr); else tagBody(ctx, text, -w / 2, -h / 2, w, fs, ready);
    ctx.restore();
    return y0;
  }
  function tagBody(ctx, text, x0, y0, w, fs, ready) {
    var h = fs * 1.5, notch = h * 0.42, hole = fs * 0.2, my = y0 + h / 2;
    var lw = Math.max(2, fs * 0.15);
    var rad = h * 0.22;
    ctx.beginPath();
    ctx.moveTo(x0, my); ctx.lineTo(x0 + notch, y0);
    ctx.lineTo(x0 + w - rad, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + rad, rad);
    ctx.lineTo(x0 + w, y0 + h - rad); ctx.arcTo(x0 + w, y0 + h, x0 + w - rad, y0 + h, rad);
    ctx.lineTo(x0 + notch, y0 + h); ctx.closePath();
    sf(ctx, BUTTER, lw);
    circ(ctx, x0 + notch * 0.95, my, hole); sf(ctx, WHITE, lw * 0.8);
    ctx.font = fs + 'px ' + FONT;
    ctx.fillStyle = PLUM; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(text, x0 + notch + hole * 1.7, my + fs * 0.06);
    if (ready) drawCheck(ctx, x0 + w + fs * 0.45, y0 + fs * 0.1, fs * 0.6);
  }

  function drawBubble(ctx, text, cx, bottom, fs, k, t) {
    if (k <= 0.01) return;
    ctx.font = fs + 'px ' + FONT;
    var tw = ctx.measureText(text).width;
    var w = tw + fs * 1.3, h = fs * 1.7;
    var bcx = cx + w * 0.12, bcy = bottom - h / 2 - fs * 0.55;
    ctx.save();
    ctx.translate(cx, bottom); ctx.scale(k, k); ctx.rotate(Math.sin(t * 3) * 0.03); ctx.translate(-cx, -bottom);
    var p = new Path2D(), x0 = bcx - w / 2, y0 = bcy - h / 2;
    p.moveTo(x0 + h / 2, y0); p.lineTo(x0 + w - h / 2, y0); p.arc(x0 + w - h / 2, bcy, h / 2, -PI / 2, PI / 2);
    p.lineTo(x0 + h / 2, y0 + h); p.arc(x0 + h / 2, bcy, h / 2, PI / 2, PI * 1.5); p.closePath();
    var bumps = Math.max(2, Math.round(w / (h * 0.9)));
    for (var i = 0; i < bumps; i++) {
      var bx = x0 + h * 0.5 + (w - h) * (bumps > 1 ? i / (bumps - 1) : 0.5);
      p.moveTo(bx + h * 0.36, y0 + h * 0.18); p.arc(bx, y0 + h * 0.18, h * 0.36, 0, TAU);
    }
    p.moveTo(cx - fs * 0.15, y0 + h - 1); p.lineTo(cx - fs * 0.3, bottom - fs * 0.05); p.lineTo(cx + fs * 0.45, y0 + h - 1); p.closePath();
    var lw = Math.max(2, fs * 0.15);
    ctx.lineJoin = 'round';
    ctx.lineWidth = lw * 2; ctx.strokeStyle = PLUM; ctx.stroke(p);
    ctx.fillStyle = WHITE; ctx.fill(p);
    ctx.fillStyle = PLUM; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    ctx.fillText(text, bcx, bcy + fs * 0.1);
    ctx.restore();
  }

  /* ---------------- портреты и иконки ---------------- */
  Jelly.prototype._pose = function (x, y, r, t) {
    this.r = r; this.x = x; this.y = y; this._resetBody();
    this.bvx = this.bvy = 0; this.grounded = true; this.groundY = y + r; this._init = true;
    this.sq = Math.sin(t * 2.2) * 0.025;
    this.faceDir = 0; this.facing = 1; this.ouch = 0; this.airT = 0;
    this.t = t; this.spin = t * 5 + 0.7;
    this.blink = (t % 4.3) > 4.15 ? BLINK_D / 2 : 0;
    this.squint = 0; this.mouthOpen = 0; this.spawnT = -1; this.celebT = -1;
    this.faceOff = 0; this._look = null;
    // портрет иногда косится в сторону
    var gp = t % 6.1;
    this.gx = gp > 3.2 && gp < 4.4 ? 0.55 : (gp > 4.4 && gp < 5.2 ? -0.45 : 0); this.gy = 0;
    this._emote = null;
  };
  var scratch = null;
  function getScratch(look) {
    if (!scratch) scratch = new Jelly(look, { r: 30 });
    else scratch.setLook(look);
    return scratch;
  }

  function drawPortrait(ctx, look, cx, cy, size, t, opts) {
    t = +t || 0;
    var J = getScratch(look), r = size / 3.5;
    J._pose(cx, cy + size * 0.42 - r, r, t);
    J.draw(ctx, opts || {});
  }

  function drawPatch(ctx, pal, cx, cy, size) {
    var R = size * 0.44, lw = Math.max(2, size * 0.04);
    var p = new Path2D();
    p.moveTo(cx - R, cy + R * 0.9);
    p.bezierCurveTo(cx - R * 1.12, cy - R * 0.2, cx - R * 0.8, cy - R * 0.98, cx, cy - R);
    p.bezierCurveTo(cx + R * 0.8, cy - R * 0.98, cx + R * 1.12, cy - R * 0.2, cx + R, cy + R * 0.9);
    p.closePath();
    ctx.globalAlpha = 0.9; ctx.fillStyle = pal.base; ctx.fill(p);
    ctx.save(); ctx.clip(p);
    ctx.globalAlpha = 0.5; ctx.fillStyle = pal.dark; ell(ctx, cx, cy + R * 1.5, R * 1.8, R * 1.05); ctx.fill();
    ctx.globalAlpha = 0.92; ctx.fillStyle = WHITE; ell(ctx, cx - R * 0.55, cy - R * 0.55, R * 0.2, R * 0.1, -0.8); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1; ctx.lineWidth = lw; ctx.strokeStyle = PLUM; ctx.stroke(p);
  }

  function drawDrop(ctx, color, cx, cy, size) {
    var pal = palette(color), s = size, lw = Math.max(2, size * 0.045);
    ctx.globalAlpha = 0.18; ctx.fillStyle = PLUM; ell(ctx, cx, cy + s * 0.42, s * 0.28, s * 0.06); ctx.fill();
    var p = new Path2D();
    p.moveTo(cx, cy - s * 0.42);
    p.bezierCurveTo(cx + s * 0.1, cy - s * 0.25, cx + s * 0.3, cy - s * 0.08, cx + s * 0.3, cy + s * 0.1);
    p.arc(cx, cy + s * 0.1, s * 0.3, 0, PI);
    p.bezierCurveTo(cx - s * 0.3, cy - s * 0.08, cx - s * 0.1, cy - s * 0.25, cx, cy - s * 0.42);
    p.closePath();
    ctx.globalAlpha = 0.92; ctx.fillStyle = color; ctx.fill(p);
    ctx.save(); ctx.clip(p);
    ctx.globalAlpha = 0.5; ctx.fillStyle = pal.dark; ell(ctx, cx, cy + s * 0.5, s * 0.5, s * 0.3); ctx.fill();
    ctx.globalAlpha = 0.95; ctx.fillStyle = WHITE; ell(ctx, cx - s * 0.13, cy - s * 0.02, s * 0.06, s * 0.11, 0.35); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1; ctx.lineWidth = lw; ctx.strokeStyle = PLUM; ctx.lineJoin = 'round'; ctx.stroke(p);
  }

  function drawItemIcon(ctx, category, itemId, look, cx, cy, size) {
    var L = copyLook(validate(look)), J, r;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var pal = palette(flavorColor(L.flavor));
    var st = { lx: 0, ly: 0, side: 1, pal: pal, t: 0, rim: pal.dim, open: 0 };
    switch (category) {
      case 'flavor':
        drawDrop(ctx, flavorColor(itemId), cx, cy, size);
        break;
      case 'shape':
        L.shape = itemId; L.hat = 'none'; L.acc = 'none'; L.filling = 'none';
        J = getScratch(L); r = size / 2.9;
        J._pose(cx, cy + size * 0.42 - r, r, 0.3);
        J.draw(ctx, {});
        break;
      case 'eyes':
        drawPatch(ctx, pal, cx, cy, size);
        var e = size * 0.115;
        if (itemId === 'cyclops') EYES.cyclops(ctx, cx, cy + e * 0.2, e * 1.4, st);
        else if (EYES[itemId]) {
          for (var i = 0; i < 2; i++) { st.side = i ? 1 : -1; EYES[itemId](ctx, cx + st.side * e * 2.05, cy + e * 0.4, e, st); }
        }
        break;
      case 'mouth':
        drawPatch(ctx, pal, cx, cy, size);
        if (MOUTHS[itemId]) MOUTHS[itemId](ctx, cx, cy, size * 0.22, st);
        break;
      case 'hat':
        ctx.beginPath(); ctx.rect(cx - size / 2, cy - size / 2, size, size); ctx.clip();
        var u = size * 0.6;
        if (itemId === 'umbrella' || itemId === 'candle' || itemId === 'cherry' || itemId === 'cream' || itemId === 'chef' || itemId === 'icecream' || itemId === 'wizard') u = size * 0.5;
        if (itemId === 'cowboy' || itemId === 'pot' || itemId === 'teapot') u = size * 0.48;
        var base = Math.min(cy + size * 0.36, cy + (HAT_H[itemId] || 0.3) * u * 0.5 + size * 0.07);
        var dome = new Path2D(), dy = base + size * 0.44;
        dome.ellipse(cx, dy, size * 0.48, size * 0.44, 0, 0, TAU);
        ctx.globalAlpha = 0.9; ctx.fillStyle = pal.base; ctx.fill(dome);
        ctx.globalAlpha = 0.92; ctx.fillStyle = WHITE; ell(ctx, cx - size * 0.25, dy - size * 0.3, size * 0.08, size * 0.04, -0.5); ctx.fill();
        ctx.globalAlpha = 1; ctx.lineWidth = Math.max(2, size * 0.04); ctx.strokeStyle = PLUM; ctx.stroke(dome);
        if (HATS[itemId]) {
          ctx.save(); ctx.translate(cx, base + size * 0.03);
          HATS[itemId](ctx, u, Math.max(1.6, size * 0.035), { t: 0.4, facing: 1, sw: 0, spin: 0.6, pal: pal });
          ctx.restore();
        }
        break;
      case 'acc':
        // крупный план лица с аксессуаром
        L.acc = itemId; L.hat = 'none';
        ctx.beginPath(); ctx.rect(cx - size / 2, cy - size / 2, size, size); ctx.clip();
        J = getScratch(L); r = size * 0.56;
        var by = cy - size * 0.06 - (J.S.face[1] - 1) * r;
        if (itemId === 'scarf' || itemId === 'beads' || itemId === 'bib' || itemId === 'bowtie' || itemId === 'medal') by -= size * 0.2;
        if (itemId === 'headphones') { r = size * 0.4; by = cy - size * 0.02 - (J.S.face[1] - 1) * r; }
        J._pose(cx, by - r, r, 0.3);
        J.draw(ctx, { noShadow: true });
        break;
      case 'filling':
        L.filling = itemId; L.hat = 'none'; L.acc = 'none';
        J = getScratch(L); r = size / 2.25;
        J._pose(cx, cy + size * 0.5 - r, r, 0.3);
        ctx.beginPath(); ctx.rect(cx - size / 2, cy - size / 2, size, size); ctx.clip();
        J.draw(ctx, { noFace: true, noShadow: true });
        break;
      default:
        drawPortrait(ctx, L, cx, cy, size, 0);
    }
    ctx.restore();
  }

  window.Jelly = Jelly;
  window.JELLY = {
    drawPortrait: function (ctx, look, cx, cy, size, t) { ctx.save(); drawPortrait(ctx, look, cx, cy, size, t); ctx.restore(); },
    drawItemIcon: drawItemIcon,
    faceShop: FACE_SHOP,
    palette: palette,
    // кэш неподвижных рисунков для игр: sprite(key, x, y, w, h, pixelScale(ctx), paint) → { c, x, y, w, h } | null
    sprite: sprite,
    pixelScale: pixelScale,
    stamp: stamp,
    fontReady: fontReady,
    hatHeight: function (id) { return HAT_H[id] || 0; }
  };
})();
