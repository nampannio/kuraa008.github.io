/* ЖЕЛЕЙКИ — частицы на кухонном столе.
   Капли желе, мучная пыль, кондитерская посыпка, звёздочки, круг-волна, сердечки.
   Всё плоское, с обводкой чернилами, без свечения и градиентов. Canvas 2D.

   const fx = FX.create();            // fx.floorY = 820 — пол стола (мировые координаты)
   fx.surfaces = [{ x, y, w }];       // необязательно: верх полок/досок, на них тоже ложится
   fx.burst(kind, x, y, { n, power, color, colors, dir, radius, flat, scale });
   fx.update(dt); fx.draw(ctx);       // ctx уже в мировых координатах
*/
(function () {
  'use strict';

  var PLUM = '#2B1A3D', WHITE = '#FFFFFF', FLOUR = '#FFF6E6';
  var SPRINKLES = ['#FF4F79', '#FFE14D', '#4D6BFE', '#8EDB4F', '#FFFFFF', '#FF7F32', '#9B5DE5', '#2EC4B6'];
  var STAR_COLORS = ['#FFD23F', '#FFE14D', '#FFFFFF'];
  var HEART_COLORS = ['#FF4F79', '#D7263D', '#FF6F91'];
  var MAX = 600, PI = Math.PI, TAU = PI * 2;
  var K = { drops: 0, dust: 1, confetti: 2, stars: 3, ring: 4, hearts: 5 };

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function backOut(k) { var s = 1.9; k -= 1; return k * k * ((s + 1) * k + s) + 1; }

  function Particle() {
    this.k = 0; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.age = 0; this.life = 1; this.s = 1; this.rot = 0; this.vr = 0;
    this.c = PLUM; this.st = 0; this.ph = 0; this.r0 = 0; this.r1 = 0; this.fl = 0.35; this.dot = false;
  }

  function System() {
    this.floorY = 820;
    this.surfaces = null;
    this.P = [];
    this.n = 0;
    this._cur = 0;
  }

  System.prototype._new = function () {
    var p;
    if (this.n < MAX) {
      p = this.P[this.n];
      if (!p) p = this.P[this.n] = new Particle();
      this.n++;
    } else {
      // переполнение: заменяем по кругу (самые старые обычно впереди)
      p = this.P[this._cur];
      this._cur = (this._cur + 1) % MAX;
    }
    p.age = 0; p.st = 0; p.rot = 0; p.vr = 0; p.ph = Math.random() * TAU; p.dot = false;
    return p;
  };

  Object.defineProperty(System.prototype, 'count', { get: function () { return this.n; } });
  System.prototype.clear = function () { this.n = 0; this._cur = 0; };

  System.prototype.burst = function (kind, x, y, o) {
    o = o || {};
    var k = typeof kind === 'number' ? kind : K[kind];
    if (k == null || !isFinite(x) || !isFinite(y)) return;
    var pw = clamp(o.power == null ? 0.6 : +o.power, 0, 1);
    var sc = o.scale != null ? +o.scale : (o.r ? o.r / 48 : 1);
    if (!(sc > 0)) sc = 1;
    var n = o.n != null ? Math.max(0, o.n | 0) : DEF_N[k](pw);
    var dir = +o.dir || 0, i, p, a, v;

    switch (k) {
      case 0: // капли желе
        for (i = 0; i < n; i++) {
          p = this._new(); p.k = 0;
          a = o.angle != null ? o.angle + rnd(-0.9, 0.9) : -PI / 2 + rnd(-1.25, 1.25) + dir * 0.6;
          v = rnd(260, 520 + 640 * pw);
          p.x = x + rnd(-6, 6) * sc; p.y = y + rnd(-6, 6) * sc;
          p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
          p.s = rnd(4.5, 9.5) * sc * (0.8 + pw * 0.4);
          p.c = o.color || pick(SPRINKLES); p.life = 3;
        }
        break;
      case 1: // мучная пыль от приземления
        for (i = 0; i < n; i++) {
          p = this._new(); p.k = 1;
          var sd = dir ? (Math.random() < 0.8 ? dir : -dir) : (i % 2 ? 1 : -1);
          v = rnd(90, 220 + 380 * pw);
          p.x = x + sd * rnd(4, 26) * sc; p.y = y - rnd(0, 8) * sc;
          p.vx = sd * v; p.vy = -rnd(30, 90 + 120 * pw);
          p.s = rnd(6, 11) * sc * (0.8 + pw * 0.5);
          p.life = rnd(0.42, 0.7); p.c = FLOUR;
        }
        break;
      case 2: // кондитерская посыпка
        var cols = o.colors || SPRINKLES;
        for (i = 0; i < n; i++) {
          p = this._new(); p.k = 2;
          a = -PI / 2 + rnd(-0.95, 0.95) + dir * 0.5;
          v = rnd(320, 640 + 520 * pw);
          p.x = x + rnd(-10, 10) * sc; p.y = y + rnd(-10, 10) * sc;
          p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
          p.s = rnd(3.2, 4.6) * sc; p.rot = rnd(0, TAU); p.vr = rnd(-9, 9);
          p.c = pick(cols); p.dot = Math.random() < 0.25; p.life = rnd(1.4, 2.2);
        }
        break;
      case 3: // звёздочки от удара
        for (i = 0; i < n; i++) {
          p = this._new(); p.k = 3;
          a = (o.angle != null ? o.angle : -PI / 2) + (i / Math.max(1, n) - 0.5) * (o.angle != null ? 2.2 : TAU * 0.9) + rnd(-0.25, 0.25);
          v = rnd(220, 380 + 420 * pw);
          p.x = x; p.y = y;
          p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
          p.s = rnd(8, 13) * sc * (0.8 + pw * 0.4); p.rot = rnd(0, TAU); p.vr = rnd(-8, 8);
          p.c = o.color || pick(STAR_COLORS); p.life = rnd(0.5, 0.8);
        }
        break;
      case 4: // круг-волна по столу
        for (i = 0; i < Math.max(1, Math.min(n, 3)); i++) {
          p = this._new(); p.k = 4;
          p.x = x; p.y = y; p.vx = p.vy = 0;
          var R = (o.radius || 70) * (0.8 + pw * 0.5);
          p.r0 = R * 0.25; p.r1 = R * (1 + i * 0.35);
          p.fl = o.flat != null ? +o.flat : 0.35;
          p.s = 7 * sc; p.c = o.color || '#FFE9A8';
          p.life = 0.42 + i * 0.1; p.age = -i * 0.09;
        }
        break;
      case 5: // сердечки (эмоция «Обожаю»)
        for (i = 0; i < n; i++) {
          p = this._new(); p.k = 5;
          p.x = x + rnd(-22, 22) * sc; p.y = y + rnd(-8, 8) * sc;
          p.vx = rnd(-40, 40); p.vy = -rnd(110, 170 + 90 * pw);
          p.s = rnd(9, 14) * sc; p.c = o.color || pick(HEART_COLORS);
          p.life = rnd(1.0, 1.45); p.age = -i * 0.07;
        }
        break;
    }
  };

  var DEF_N = [
    function (p) { return Math.round(6 + p * 10); },   // drops
    function (p) { return Math.round(4 + p * 6); },    // dust
    function (p) { return Math.round(26 + p * 34); },  // confetti
    function (p) { return Math.round(4 + p * 4); },    // stars
    function () { return 1; },                         // ring
    function (p) { return Math.round(3 + p * 3); }     // hearts
  ];

  // на какую поверхность упала частица между y0 и y1 (или null)
  System.prototype._land = function (x, y0, y1) {
    if (y0 <= this.floorY && y1 >= this.floorY) return this.floorY;
    var S = this.surfaces;
    if (S) for (var i = 0; i < S.length; i++) {
      var s = S[i];
      if (s && x >= s.x && x <= s.x + s.w && y0 <= s.y && y1 >= s.y) return s.y;
    }
    return null;
  };

  System.prototype.update = function (dt) {
    dt = dt > 0 ? (dt > 0.05 ? 0.05 : dt) : 0;
    if (!dt) return;
    var P = this.P, i = 0, p, fy, drag;
    while (i < this.n) {
      p = P[i];
      p.age += dt;
      if (p.age >= p.life) { this._kill(i); continue; }
      if (p.age < 0) { i++; continue; }
      switch (p.k) {
        case 0:
          if (p.st === 0) {
            p.vy += 2200 * dt; p.vx *= Math.exp(-0.6 * dt);
            var ny = p.y + p.vy * dt;
            fy = p.vy > 0 ? this._land(p.x, p.y, ny) : null;
            p.x += p.vx * dt;
            if (fy != null) {
              // шлёп: лепёшка на столе, потом тает
              p.y = fy; p.st = 1; p.vx = p.vy = 0;
              p.life = p.age + rnd(0.7, 1.1); p.ph = p.age;
            } else p.y = ny;
          }
          break;
        case 1:
          drag = Math.exp(-4.5 * dt);
          p.vx *= drag; p.vy = p.vy * drag - 25 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          break;
        case 2:
          if (p.st === 0) {
            p.vy += 1500 * dt;
            drag = Math.exp(-2.6 * dt);
            p.vx *= drag; if (p.vy > 0) p.vy *= Math.exp(-3.2 * dt);
            if (p.vy > 230) p.vy = 230;
            p.rot += p.vr * dt;
            var cy = p.y + p.vy * dt;
            fy = p.vy > 0 ? this._land(p.x, p.y, cy) : null;
            p.x += (p.vx + Math.sin(p.age * 6 + p.ph) * 40) * dt;
            if (fy != null) {
              p.y = fy - p.s * 0.45; p.st = 1; p.vx = p.vy = 0;
              p.life = Math.max(p.life, p.age + rnd(1.0, 1.8)); p.ph = p.age;
            } else p.y = cy;
          }
          break;
        case 3:
          p.vy += 700 * dt;
          drag = Math.exp(-2.2 * dt);
          p.vx *= drag; p.vy *= drag;
          p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          break;
        case 5:
          p.vx *= Math.exp(-1.5 * dt);
          p.x += (p.vx + Math.sin(p.age * 4.5 + p.ph) * 26) * dt;
          p.y += p.vy * dt; p.vy *= Math.exp(-0.8 * dt);
          break;
      }
      i++;
    }
  };

  System.prototype._kill = function (i) {
    var last = --this.n, P = this.P;
    if (i !== last) { var t = P[i]; P[i] = P[last]; P[last] = t; }
    if (this._cur > this.n) this._cur = 0;
  };

  function ellPath(c, x, y, rx, ry, rot) {
    c.beginPath(); c.ellipse(x, y, rx > 0.05 ? rx : 0.05, ry > 0.05 ? ry : 0.05, rot || 0, 0, TAU);
  }
  function starPath(c, x, y, R, rot) {
    c.beginPath();
    for (var k = 0; k < 10; k++) {
      var a = -PI / 2 + k * PI / 5 + rot, rr = (k % 2) ? R * 0.46 : R;
      if (k) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  }
  function heartPath(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y + s * 0.85);
    c.bezierCurveTo(x - s * 1.25, y - s * 0.05, x - s * 0.55, y - s * 1.05, x, y - s * 0.4);
    c.bezierCurveTo(x + s * 0.55, y - s * 1.05, x + s * 1.25, y - s * 0.05, x, y + s * 0.85);
    c.closePath();
  }

  System.prototype.draw = function (ctx) {
    if (!this.n) return;
    var P = this.P, A0 = ctx.globalAlpha, i, p, t, a, s;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // кольца — снизу, под остальным
    for (i = 0; i < this.n; i++) {
      p = P[i];
      if (p.k !== 4 || p.age < 0) continue;
      t = p.age / p.life;
      var e = 1 - (1 - t) * (1 - t) * (1 - t);
      var R = p.r0 + (p.r1 - p.r0) * e, w = p.s * (1 - t * 0.75);
      ctx.globalAlpha = A0 * (t < 0.7 ? 1 : (1 - t) / 0.3);
      ellPath(ctx, p.x, p.y, R, R * p.fl);
      ctx.lineWidth = w + 5; ctx.strokeStyle = PLUM; ctx.stroke();
      ctx.lineWidth = w; ctx.strokeStyle = p.c; ctx.stroke();
    }
    for (i = 0; i < this.n; i++) {
      p = P[i];
      if (p.age < 0) continue;
      t = p.age / p.life;
      switch (p.k) {
        case 0:
          if (p.st === 0) {
            var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy), st = Math.min(1.1, sp / 900);
            s = p.s;
            ctx.globalAlpha = A0;
            ellPath(ctx, p.x, p.y, s * (1 + st), s * (1 - st * 0.25), Math.atan2(p.vy, p.vx));
            ctx.fillStyle = p.c; ctx.fill();
            ctx.lineWidth = Math.max(1.5, s * 0.3); ctx.strokeStyle = PLUM; ctx.stroke();
            ctx.fillStyle = WHITE;
            ellPath(ctx, p.x - s * 0.3, p.y - s * 0.32, s * 0.28, s * 0.18, -0.6); ctx.fill();
          } else {
            var lt = (p.age - p.ph) / Math.max(0.01, p.life - p.ph);
            var gr = lt < 0.12 ? backOut(lt / 0.12) : 1, sh = lt < 0.45 ? 1 : 1 - (lt - 0.45) / 0.55;
            s = p.s * gr * (0.25 + 0.75 * sh);
            ctx.globalAlpha = A0 * (0.3 + 0.7 * sh);
            ellPath(ctx, p.x, p.y - s * 0.12, s * 1.7, s * 0.5);
            ctx.fillStyle = p.c; ctx.fill();
            ctx.lineWidth = Math.max(1.2, p.s * 0.24); ctx.strokeStyle = PLUM; ctx.stroke();
          }
          break;
        case 1:
          s = p.s * (1 + t * 1.3);
          ctx.globalAlpha = A0 * (1 - t) * 0.9;
          ellPath(ctx, p.x, p.y, s, s * 0.82);
          ctx.fillStyle = p.c; ctx.fill();
          ctx.lineWidth = Math.max(1.4, p.s * 0.2); ctx.strokeStyle = PLUM; ctx.stroke();
          break;
        case 2:
          var melt = 1;
          if (p.st === 1) { var mt = (p.age - p.ph) / Math.max(0.01, p.life - p.ph); melt = mt < 0.55 ? 1 : 1 - (mt - 0.55) / 0.45; }
          else if (t > 0.85) melt = (1 - t) / 0.15;
          s = p.s * (0.35 + 0.65 * melt);
          ctx.globalAlpha = A0 * (0.4 + 0.6 * melt);
          if (p.dot) {
            ellPath(ctx, p.x, p.y, s * 0.75, s * 0.75);
            ctx.fillStyle = p.c; ctx.fill();
            ctx.lineWidth = 1.4; ctx.strokeStyle = PLUM; ctx.stroke();
          } else {
            // палочка посыпки: обводка чернилами, потом цвет
            var ca = Math.cos(p.st === 1 ? p.rot * 0.15 : p.rot), sa = Math.sin(p.st === 1 ? p.rot * 0.15 : p.rot) * (p.st === 1 ? 0.3 : 1);
            var hl = s * 1.15;
            ctx.beginPath(); ctx.moveTo(p.x - ca * hl, p.y - sa * hl); ctx.lineTo(p.x + ca * hl, p.y + sa * hl);
            ctx.lineWidth = s * 0.75 + 2.8; ctx.strokeStyle = PLUM; ctx.stroke();
            ctx.lineWidth = s * 0.75; ctx.strokeStyle = p.c; ctx.stroke();
          }
          break;
        case 3:
          a = t < 0.15 ? backOut(t / 0.15) : 1 - Math.pow((t - 0.15) / 0.85, 2);
          s = p.s * a;
          if (s < 0.3) break;
          ctx.globalAlpha = A0;
          starPath(ctx, p.x, p.y, s, p.rot);
          ctx.fillStyle = p.c; ctx.fill();
          ctx.lineWidth = Math.max(1.5, p.s * 0.2); ctx.strokeStyle = PLUM; ctx.stroke();
          break;
        case 5:
          a = t < 0.18 ? backOut(t / 0.18) : 1;
          s = p.s * a;
          ctx.globalAlpha = A0 * (t < 0.7 ? 1 : (1 - t) / 0.3);
          heartPath(ctx, p.x, p.y, s);
          ctx.fillStyle = p.c; ctx.fill();
          ctx.lineWidth = Math.max(1.5, p.s * 0.18); ctx.strokeStyle = PLUM; ctx.stroke();
          ctx.fillStyle = WHITE;
          ellPath(ctx, p.x - s * 0.42, p.y - s * 0.3, s * 0.16, s * 0.12); ctx.fill();
          break;
      }
    }
    ctx.restore();
  };

  window.FX = {
    create: function (o) {
      var s = new System();
      if (o && o.floorY != null) s.floorY = +o.floorY;
      if (o && o.surfaces) s.surfaces = o.surfaces;
      return s;
    },
    kinds: ['drops', 'dust', 'confetti', 'stars', 'ring', 'hearts'],
    SPRINKLES: SPRINKLES,
    MAX: MAX
  };
})();
