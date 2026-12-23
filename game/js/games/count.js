/* Мини-игра «Сколько горошин?» (id 'count'): семь быстрых вопросов на глаз и память.
   Виды: горошины, весы, что пропало, какой ягоды больше, стаканчики, силуэт, кастрюля.
   Ответ — добежать своей желейкой до тарелки; «Б» — толкнуть соседа. Всё случайное. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2;
  var INK = '#2B1A3D';
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function irnd(a, b) { return a + ((Math.random() * (b - a + 1)) | 0); }
  function any(a) { return a[(Math.random() * a.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var ANSWER = 5.2, REVEAL = 2.5, LEAD = 1;
  var PY = 738, PRX = 150, PRY = 66, WAIT_Y = 702, R = 36, SPEED = 640;

  /* ---------------- вещи: рисуются вокруг (0,0), примерно 110×110 ---------------- */
  function paint(c, fill, lw) { c.fillStyle = fill; c.fill(); c.lineWidth = lw || 4; c.strokeStyle = INK; c.stroke(); }
  function ell(c, x, y, rx, ry, fill, lw, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); paint(c, fill, lw); }
  function box(c, x, y, w, h, r, fill, lw) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); paint(c, fill, lw); }
  function shine(c, x, y, rx, ry) { c.fillStyle = 'rgba(255,255,255,0.65)'; c.beginPath(); c.ellipse(x, y, rx, ry, -0.6, 0, TAU); c.fill(); }
  function stroke(c, w, col) { c.lineWidth = w + 7; c.strokeStyle = INK; c.stroke(); c.lineWidth = w; c.strokeStyle = col; c.stroke(); }
  function poly(c, pts, fill, lw) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); paint(c, fill, lw); }

  var THINGS = [
    { n: 'ложка', d: function (c) { c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 50); stroke(c, 10, '#D9DCE6'); ell(c, 0, -22, 24, 32, '#D9DCE6'); shine(c, -7, -30, 6, 12); } },
    { n: 'вилка', d: function (c) { c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 50); stroke(c, 10, '#C9CFDC'); for (var i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * 17, -14); c.lineTo(i * 17, -50); stroke(c, 6, '#C9CFDC'); } box(c, -24, -18, 48, 24, 10, '#C9CFDC'); } },
    { n: 'чашка', d: function (c) { c.beginPath(); c.arc(36, 4, 17, 0, TAU); stroke(c, 7, '#2EC4B6'); box(c, -38, -28, 72, 66, 22, '#2EC4B6'); ell(c, -2, -28, 36, 11, '#8A4B2E'); shine(c, -22, 0, 6, 16); } },
    { n: 'лимон', d: function (c) { ell(c, 0, 4, 48, 36, '#FFE14D'); ell(c, 49, 6, 8, 7, '#FFE14D'); ell(c, -22, -32, 18, 9, '#8EDB4F', 3, -0.5); shine(c, -18, -8, 14, 8); } },
    { n: 'яйцо', d: function (c) { c.beginPath(); c.moveTo(0, -48); c.bezierCurveTo(30, -48, 40, 0, 40, 12); c.bezierCurveTo(40, 58, -40, 58, -40, 12); c.bezierCurveTo(-40, 0, -30, -48, 0, -48); paint(c, '#FFF3E2'); shine(c, -14, -18, 8, 14); } },
    { n: 'морковь', d: function (c) { poly(c, [-24, -22, 24, -22, 3, 52], '#FF8A3D'); ell(c, -12, -36, 8, 18, '#8EDB4F', 3, -0.5); ell(c, 12, -36, 8, 18, '#8EDB4F', 3, 0.5); ell(c, 0, -40, 8, 20, '#8EDB4F', 3); } },
    { n: 'сыр', d: function (c) { poly(c, [-48, 34, -48, -2, 46, -34, 48, 34], '#FFC93C'); ell(c, -20, 14, 9, 8, '#E0A020', 3); ell(c, 18, -2, 11, 10, '#E0A020', 3); ell(c, 24, 22, 6, 5, '#E0A020', 3); } },
    { n: 'гриб', d: function (c) { box(c, -18, -6, 36, 52, 14, '#FFF3E2'); c.beginPath(); c.moveTo(-50, 2); c.bezierCurveTo(-46, -66, 46, -66, 50, 2); c.closePath(); paint(c, '#D7263D'); ell(c, -20, -24, 8, 7, '#FFF', 3); ell(c, 14, -34, 9, 8, '#FFF', 3); ell(c, 28, -12, 6, 5, '#FFF', 3); } },
    { n: 'яблоко', d: function (c) { c.beginPath(); c.moveTo(0, -28); c.lineTo(6, -52); stroke(c, 5, '#8A5A33'); ell(c, -16, 8, 32, 40, '#FF4F79'); ell(c, 16, 8, 32, 40, '#FF4F79'); c.fillStyle = '#FF4F79'; c.fillRect(-14, -24, 28, 64); ell(c, 22, -44, 16, 8, '#8EDB4F', 3, -0.4); shine(c, -26, -6, 8, 14); } },
    { n: 'банан', d: function (c) { c.beginPath(); c.moveTo(-46, -26); c.quadraticCurveTo(-10, 60, 50, 8); c.quadraticCurveTo(52, -2, 44, -4); c.quadraticCurveTo(-4, 24, -30, -32); c.closePath(); paint(c, '#FFE14D'); box(c, -46, -42, 14, 18, 4, '#8A5A33', 3); } },
    { n: 'чайник', d: function (c) { poly(c, [30, 8, 58, -30, 44, -34, 26, -12], '#FF6F91'); c.beginPath(); c.arc(-36, 6, 20, 0, TAU); stroke(c, 8, '#FF6F91'); ell(c, 0, 10, 42, 38, '#FF6F91'); ell(c, 0, -26, 26, 10, '#FF4F79'); ell(c, 0, -40, 9, 9, '#FFE9A8'); shine(c, -18, 2, 7, 14); } },
    { n: 'хлеб', d: function (c) { c.beginPath(); c.moveTo(-42, 40); c.lineTo(-42, -10); c.bezierCurveTo(-66, -52, 66, -52, 42, -10); c.lineTo(42, 40); c.closePath(); paint(c, '#C98B55'); box(c, -30, -16, 60, 46, 12, '#F6DDAE', 3); } },
    { n: 'конфета', d: function (c) { poly(c, [-24, 0, -52, -24, -52, 24], '#B455D6'); poly(c, [24, 0, 52, -24, 52, 24], '#B455D6'); ell(c, 0, 0, 30, 28, '#CE93E8'); c.beginPath(); c.moveTo(-12, -24); c.quadraticCurveTo(14, 0, -10, 25); c.lineWidth = 6; c.strokeStyle = '#FFF'; c.stroke(); } },
    { n: 'солонка', d: function (c) { box(c, -24, -26, 48, 74, 16, '#FFF8E7'); box(c, -20, -44, 40, 22, 9, '#C9CFDC'); for (var i = -1; i <= 1; i++) ell(c, i * 9, -34, 2.6, 2.6, INK, 1); ell(c, 0, 12, 12, 12, '#5BC0EB', 3); } },
  ];

  var BERRIES = [
    { n: 'клубники', one: 'клубника', d: function (c) { c.beginPath(); c.moveTo(0, 26); c.bezierCurveTo(-36, 0, -30, -24, 0, -18); c.bezierCurveTo(30, -24, 36, 0, 0, 26); paint(c, '#FF4F79', 3.5); poly(c, [-14, -18, 0, -28, 14, -18, 0, -13], '#8EDB4F', 3); c.fillStyle = '#FFE9A8'; for (var i = 0; i < 5; i++) c.fillRect([-12, 8, -2, -8, 12][i], [-8, -6, 4, 12, 6][i], 3, 4); } },
    { n: 'черники', one: 'черника', d: function (c) { ell(c, 0, 0, 22, 22, '#4D6BFE', 3.5); poly(c, [-7, -12, 0, -18, 7, -12, 3, -6, -3, -6], '#2A3A9E', 2); shine(c, -9, -2, 4, 7); } },
    { n: 'крыжовника', one: 'крыжовник', d: function (c) { ell(c, 0, 0, 20, 25, '#8EDB4F', 3.5); c.lineWidth = 2; c.strokeStyle = 'rgba(43,26,61,0.45)'; c.beginPath(); c.moveTo(0, -24); c.quadraticCurveTo(-18, 0, 0, 24); c.moveTo(0, -24); c.quadraticCurveTo(18, 0, 0, 24); c.stroke(); shine(c, -8, -9, 4, 6); } },
    { n: 'апельсинок', one: 'апельсинка', d: function (c) { ell(c, 0, 2, 23, 22, '#FF8A3D', 3.5); ell(c, 8, -20, 11, 5, '#8EDB4F', 2.5, -0.4); shine(c, -8, -5, 5, 7); } },
  ];

  // силуэтный чайник: несколько примет, соседние варианты отличаются одной-двумя
  function potPath(c, s, fill) {
    var w = [44, 58][s.wide], hy = s.handle ? 30 : 18;
    c.save();
    if (s.flip) c.scale(-1, 1);
    function f(lw) { c.fillStyle = fill; c.fill(); if (lw !== 0) { c.lineWidth = 3; c.strokeStyle = fill; c.stroke(); } }
    c.beginPath(); c.ellipse(-w - 6, 4, hy * 0.75, hy, 0, 0, TAU); c.lineWidth = 11; c.strokeStyle = fill; c.stroke();
    c.beginPath();
    if (s.spout === 0) { c.moveTo(w - 12, 18); c.lineTo(w + 38, -34); c.lineTo(w + 20, -40); c.lineTo(w - 14, -8); }
    else if (s.spout === 1) { c.moveTo(w - 12, 18); c.quadraticCurveTo(w + 40, 16, w + 28, -36); c.lineTo(w + 46, -40); c.lineTo(w + 10, -44); c.lineTo(w + 14, -36); c.quadraticCurveTo(w + 20, -6, w - 14, -8); }
    else { c.moveTo(w - 10, 20); c.lineTo(w + 34, -6); c.lineTo(w + 30, -20); c.lineTo(w - 14, -6); }
    c.closePath(); f();
    c.beginPath(); c.ellipse(0, 8, w, 38, 0, 0, TAU); f();
    c.beginPath(); c.ellipse(0, -28, 28, 9, 0, 0, TAU); f();
    c.beginPath();
    if (s.knob === 0) c.arc(0, -42, 9, 0, TAU);
    else if (s.knob === 1) { c.moveTo(-12, -35); c.lineTo(0, -58); c.lineTo(12, -35); c.closePath(); }
    else c.rect(-15, -48, 30, 11);
    f();
    c.beginPath();
    if (s.foot) { c.moveTo(-30, 40); c.lineTo(-36, 56); c.lineTo(36, 56); c.lineTo(30, 40); }
    else { c.ellipse(-24, 45, 9, 9, 0, 0, TAU); c.ellipse(24, 45, 9, 9, 0, 0, TAU); }
    c.closePath(); f(0);
    c.restore();
  }

  ZH.registerGame({
    id: 'count',
    name: 'Сколько горошин?',
    goal: 'Смотри в оба и запоминай! Добеги до тарелки с верным ответом. Быстрее — больше очков, последний вопрос ×2.',
    controls: 'Джойстик — бежать к тарелке, «Б» — толкнуть соседа. Передумать можно, пока тикает таймер.',
    pad: { layout: 'move', a: 'Ой!', b: 'Толчок' },
    time: 90,
    showScores: true,

    create: function (G) {
      var D = G.draw;
      var n = G.players.length;
      var list = [], qi = -1, q = null, st = 'lead', t = 0, sayT = 0, done = false, lastTick = 0;
      var bg = null, bgK = 0, sprites = [], bsprites = [], spK = 0;

      /* ---------- картинки вещей один раз в свой холст ---------- */
      function mk(fn, k) {
        var c = document.createElement('canvas'); c.width = c.height = Math.ceil(140 * k);
        var x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 70 * k, 70 * k); x.lineJoin = x.lineCap = 'round'; fn(x); return c;
      }
      function thing(ctx, i, x, y, s, rot) {
        var z = 140 * s;
        if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(sprites[i], -z / 2, -z / 2, z, z); ctx.restore(); }
        else ctx.drawImage(sprites[i], x - z / 2, y - z / 2, z, z);
      }
      function berry(ctx, i, x, y, s) { var z = 140 * s; ctx.drawImage(bsprites[i], x - z / 2, y - z / 2, z, z); }

      /* ================= вопросы =================
         каждый: title, ask, show (сек), opts.length тарелок, right, drawShow(ctx,t), drawAsk(ctx,t), drawReveal(ctx,t), drawOpt(ctx,i,x,y) */
      function numOpts(right, gap, min, count) {
        var set = [right], guard = 0;
        while (set.length < count && guard++ < 200) {
          var v = right + irnd(-gap, gap);
          if (v >= min && set.indexOf(v) < 0) set.push(v);
        }
        while (set.length < count) set.push(set.length + right + gap);
        set.sort(function (a, b) { return a - b; });
        return { vals: set, right: set.indexOf(right) };
      }
      function bigNum(ctx, v, x, y) { D.text(ctx, String(v), x, y, { size: 60, color: '#FFF', outline: 10 }); }
      function cover(ctx, x, y, w, h, k, label) {
        // полотенце опускается сверху
        var yy = y - (1 - k) * (h + 60);
        ctx.save(); ctx.beginPath(); ctx.rect(x - 30, y - 8, w + 60, h + 40); ctx.clip();
        D.panel(ctx, x, yy, w, h, { r: 26, fill: '#8FD3F4', lw: 5 });
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        for (var i = 1; i < 6; i++) ctx.fillRect(x + w * i / 6 - 12, yy + 4, 24, h - 8);
        D.text(ctx, label || '?', x + w / 2, yy + h / 2, { size: 90, color: '#FFF', outline: 14 });
        ctx.restore();
      }

      /* 1. горошины */
      function qPeas() {
        var N = irnd(9, 24), peas = [], i, j;
        for (i = 0; i < N; i++) {
          var x = 0, y = 0, ok = false;
          for (j = 0; j < 80 && !ok; j++) {
            var a = rnd(0, TAU), d = Math.sqrt(Math.random());
            x = 800 + Math.cos(a) * d * 240; y = 345 + Math.sin(a) * d * 100; ok = true;
            for (var k = 0; k < peas.length; k++) if (Math.hypot(peas[k].x - x, peas[k].y - y) < 40) { ok = false; break; }
          }
          peas.push({ x: x, y: y, at: rnd(0, 0.8) });
        }
        var o = numOpts(N, 4, 3, 4);
        function plate(ctx) { ell(ctx, 800, 355, 320, 160, '#FFF', 5); ell(ctx, 800, 350, 270, 128, '#EAF6FF', 3); }
        function pea(ctx, x, y) { ell(ctx, x, y, 20, 19, '#8EDB4F', 3.5); shine(ctx, x - 7, y - 7, 5, 4); }
        return {
          title: 'Сколько горошин?', show: 3.6, opts: o.vals.length, right: o.right,
          drawShow: function (ctx, t) {
            plate(ctx);
            for (var i = 0; i < peas.length; i++) {
              var p = peas[i], u = clamp((t - p.at) / 0.35, 0, 1);
              if (u > 0) pea(ctx, p.x, p.y - (1 - u) * (1 - u) * 170);
            }
            if (t > 3.1) cover(ctx, 500, 205, 600, 300, clamp((t - 3.1) / 0.3, 0, 1));
          },
          drawAsk: function (ctx) { plate(ctx); cover(ctx, 500, 205, 600, 300, 1); },
          drawReveal: function (ctx, t) {
            plate(ctx);
            var seen = Math.min(N, Math.floor(t / 1.5 * N) + 1);
            for (var i = 0; i < peas.length; i++) pea(ctx, peas[i].x, peas[i].y - (i === seen - 1 && t < 1.5 ? 16 : 0));
            for (i = 0; i < seen; i++) D.text(ctx, String(i + 1), peas[i].x, peas[i].y, { size: 17 });
            D.text(ctx, String(seen), 1220, 360, { size: 110, color: '#8EDB4F', outline: 16 });
          },
          drawOpt: function (ctx, i, x, y) { bigNum(ctx, o.vals[i], x, y); },
        };
      }

      /* 2. весы */
      function qScales() {
        var light = Math.random() < 0.4;
        var w = G.shuffle([irnd(150, 250), irnd(390, 500), irnd(640, 780)]);
        var fill = G.shuffle([['#FF4F79', 0.35], ['#FFB627', 0.6], ['#8EDB4F', 0.85]]);   // на глаз банка обманывает
        var right = w.indexOf(light ? Math.min.apply(0, w) : Math.max.apply(0, w));
        var lids = ['#D7263D', '#FFC21A', '#4D6BFE'], names = ['Красная', 'Жёлтая', 'Синяя'];
        var order = G.shuffle([0, 1, 2]), X = [430, 800, 1170];
        function jar(ctx, i, x, y) {
          box(ctx, x - 55, y - 110, 110, 110, 22, 'rgba(255,255,255,0.7)', 4);
          var h = 100 * fill[i][1];
          box(ctx, x - 47, y - 6 - h, 94, h, 14, fill[i][0], 3);
          box(ctx, x - 45, y - 134, 90, 28, 8, lids[i], 4);
          shine(ctx, x - 36, y - 70, 6, 30);
        }
        function scale(ctx, x, val, hide) {
          box(ctx, x - 110, 372, 220, 130, 28, '#C9CFDC', 5);
          box(ctx, x - 90, 354, 180, 20, 8, '#8E97AC', 4);
          ell(ctx, x, 440, 52, 52, '#FFF', 4);
          ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.beginPath();
          for (var k = 0; k <= 8; k++) { var a = Math.PI * 0.75 + k / 8 * Math.PI * 1.5; ctx.moveTo(x + Math.cos(a) * 40, 440 + Math.sin(a) * 40); ctx.lineTo(x + Math.cos(a) * 48, 440 + Math.sin(a) * 48); }
          ctx.stroke();
          if (hide) { ell(ctx, x, 440, 52, 52, '#8FD3F4', 4); D.text(ctx, '?', x, 442, { size: 50, color: '#FFF', outline: 9 }); return; }
          var an = Math.PI * 0.75 + val / 850 * Math.PI * 1.5;
          ctx.beginPath(); ctx.moveTo(x, 440); ctx.lineTo(x + Math.cos(an) * 42, 440 + Math.sin(an) * 42); stroke(ctx, 4, '#D7263D');
          ell(ctx, x, 440, 7, 7, INK, 1);
        }
        return {
          title: light ? 'Какая банка самая ЛЁГКАЯ?' : 'Какая банка самая ТЯЖЁЛАЯ?', show: 3.9, opts: 3, right: right,
          drawShow: function (ctx, t) {
            for (var s = 0; s < 3; s++) {
              var i = order[s], u = t - 0.25 - s * 1.15, on = u > 0 && u < 1.05;
              var drop = clamp(u / 0.22, 0, 1), x = X[i];
              var val = on ? w[i] * drop * (1 + Math.sin(u * 22) * Math.exp(-u * 7) * 0.35) : 0;
              scale(ctx, x, val, u >= 1.05);
              jar(ctx, i, x, on ? 354 - Math.sin(drop * Math.PI) * 26 : 354);
            }
          },
          drawAsk: function (ctx) { for (var i = 0; i < 3; i++) { scale(ctx, X[i], 0, true); jar(ctx, i, X[i], 354); } },
          drawReveal: function (ctx, t) {
            var k = clamp(t / 0.5, 0, 1);
            for (var i = 0; i < 3; i++) {
              scale(ctx, X[i], w[i] * D_ease(k), false); jar(ctx, i, X[i], 354);
              D.text(ctx, w[i] + ' г', X[i], 292, { size: 44, color: i === right ? '#8EDB4F' : '#FFF', outline: 9 });
            }
          },
          drawOpt: function (ctx, i, x, y) { ctx.save(); ctx.translate(x - 70, y + 40); ctx.scale(0.6, 0.6); jar(ctx, i, 0, 0); ctx.restore(); D.text(ctx, names[i], x + 32, y + 2, { size: 23, color: '#FFF', outline: 7 }); },
        };
      }
      function D_ease(k) { return G.ease(k); }

      /* 3. что пропало */
      function qGone() {
        var idx = G.shuffle(THINGS.map(function (_, i) { return i; })).slice(0, 7);
        var gone = idx[irnd(0, 6)];
        var left = G.shuffle(idx.filter(function (i) { return i !== gone; }));
        var opts = G.shuffle([gone].concat(G.shuffle(left).slice(0, 3)));
        var tilt = idx.map(function () { return rnd(-0.25, 0.25); });
        function mat(ctx) { D.panel(ctx, 270, 200, 1060, 310, { r: 40, fill: '#F6DDAE', lw: 5 }); }
        function lay(ctx, arr) {
          for (var i = 0; i < arr.length; i++) {
            var top = i < 4, inRow = top ? Math.min(4, arr.length) : arr.length - 4, col = top ? i : i - 4;
            thing(ctx, arr[i], 800 + (col - (inRow - 1) / 2) * 230, top ? 280 : 430, 1.2, tilt[i]);
          }
        }
        return {
          title: 'Что пропало со стола?', show: 5.6, opts: 4, right: opts.indexOf(gone),
          drawShow: function (ctx, t) {
            mat(ctx);
            if (t < 2.9) lay(ctx, idx); else if (t > 3.5) lay(ctx, left);
            var k = t < 2.6 ? 0 : t < 2.9 ? (t - 2.6) / 0.3 : t < 3.5 ? 1 : t < 3.8 ? 1 - (t - 3.5) / 0.3 : t < 5.3 ? 0 : (t - 5.3) / 0.3;
            if (k > 0) cover(ctx, 270, 200, 1060, 310, Math.min(1, k));
          },
          drawAsk: function (ctx) { mat(ctx); cover(ctx, 270, 200, 1060, 310, 1); },
          drawReveal: function (ctx, t) {
            mat(ctx); lay(ctx, left);
            var s = 1.4 + Math.sin(t * 8) * 0.12, y = 355 + (1 - G.ease(t / 0.4)) * -200;
            ell(ctx, 1210, y, 90, 90, '#FFE14D', 5); thing(ctx, gone, 1210, y, s * 0.9);
          },
          drawOpt: function (ctx, i, x, y) { thing(ctx, opts[i], x, y, 0.82); },
        };
      }

      /* 4. чего больше / меньше */
      function qBerries() {
        var least = Math.random() < 0.3;
        var kinds = G.shuffle([0, 1, 2, 3]).slice(0, irnd(3, 4));
        var base = irnd(4, 6);
        var counts = G.shuffle(kinds.map(function (_, i) { return base + i * irnd(1, 2); }));
        for (var i = 0; i < counts.length; i++) while (counts.indexOf(counts[i]) < i) counts[i]++;
        var right = counts.indexOf((least ? Math.min : Math.max).apply(0, counts));
        var cells = [];
        for (var r = 0; r < 4; r++) for (var c = 0; c < 13; c++) cells.push([320 + c * 80 + (r % 2) * 30, 232 + r * 80]);
        cells = G.shuffle(cells);
        var all = [], k = 0;
        counts.forEach(function (m, ki) { for (var j = 0; j < m; j++, k++) all.push({ k: kinds[ki], x: cells[k][0] + rnd(-12, 12), y: cells[k][1] + rnd(-12, 12), at: rnd(0, 0.5) }); });
        function mat(ctx) { D.panel(ctx, 270, 185, 1060, 340, { r: 40, fill: '#FFF8E7', lw: 5 }); }
        return {
          title: 'Какой ягоды ' + (least ? 'МЕНЬШЕ' : 'БОЛЬШЕ') + ' всего?', show: 3.6, opts: kinds.length, right: right,
          drawShow: function (ctx, t) {
            mat(ctx);
            for (var i = 0; i < all.length; i++) { var b = all[i], u = clamp((t - b.at) / 0.25, 0, 1); if (u > 0) berry(ctx, b.k, b.x, b.y, u * 1.15); }
            if (t > 3.1) cover(ctx, 270, 185, 1060, 340, clamp((t - 3.1) / 0.3, 0, 1));
          },
          drawAsk: function (ctx) { mat(ctx); cover(ctx, 270, 185, 1060, 340, 1); },
          drawReveal: function (ctx, t) {
            mat(ctx);
            var u = G.ease(t / 0.8), seen = kinds.map(function () { return 0; });
            for (var i = 0; i < all.length; i++) {
              var b = all[i], ki = kinds.indexOf(b.k), j = seen[ki]++;
              var tx = 360 + j * 62, ty = 232 + ki * (kinds.length === 3 ? 105 : 80);
              berry(ctx, b.k, b.x + (tx - b.x) * u, b.y + (ty - b.y) * u, 1.15 - 0.2 * u);
            }
            if (t > 0.8) for (i = 0; i < kinds.length; i++) D.text(ctx, String(counts[i]), 1270, 232 + i * (kinds.length === 3 ? 105 : 80), { size: 48, color: i === right ? '#8EDB4F' : '#FFF', outline: 10 });
          },
          drawOpt: function (ctx, i, x, y) { berry(ctx, kinds[i], x - 80, y, 1.1); D.text(ctx, BERRIES[kinds[i]].one, x + 24, y + 4, { size: 21, color: '#FFF', outline: 7 }); },
        };
      }

      /* 5. стаканчики */
      function qCups() {
        var m = Math.random() < 0.5 ? 3 : 4, start = irnd(0, m - 1), kind = irnd(0, 3);
        var SH = 3.9, swaps = [], pos = [], i, last = '';
        for (i = 0; i < m; i++) pos.push(i);      // pos[чашка] = место
        var count = irnd(6, 8), T0 = 1.2, at = T0;
        for (i = 0; i < count; i++) {
          var a, b, key;
          do { a = irnd(0, m - 1); b = irnd(0, m - 1); key = Math.min(a, b) + '' + Math.max(a, b); } while (a === b || key === last);
          last = key;
          var dur = (SH - 0.2) / count * (1.2 - 0.4 * i / count);
          swaps.push({ a: a, b: b, at: at, dur: dur });
          at += dur;
        }
        var end = pos.slice();
        swaps.forEach(function (s) { var ca = end.indexOf(s.a), cb = end.indexOf(s.b); end[ca] = s.b; end[cb] = s.a; });
        function X(p) { return 800 + (p - (m - 1) / 2) * 300; }
        function cup(ctx, x, y) { poly(ctx, [x - 82, y, x - 56, y - 160, x + 56, y - 160, x + 82, y], '#FF8A3D', 5); box(ctx, x - 92, y - 16, 184, 22, 10, '#FFB627', 4); shine(ctx, x - 40, y - 100, 9, 34); }
        function scene(ctx, t, lift) {
          var at = [], lf = [], c, s;
          for (c = 0; c < m; c++) { at.push({ x: X(c), y: 0 }); lf.push(c); }
          for (s = 0; s < swaps.length; s++) {
            var w = swaps[s], u = (t - w.at) / w.dur;
            if (u <= 0) break;
            var ca = lf.indexOf(w.a), cb = lf.indexOf(w.b);
            if (u >= 1) { lf[ca] = w.b; lf[cb] = w.a; at[ca].x = X(w.b); at[cb].x = X(w.a); continue; }
            var e = u * u * (3 - 2 * u), h = Math.sin(u * Math.PI) * 70;
            at[ca].x = X(w.a) + (X(w.b) - X(w.a)) * e; at[ca].y = -h;
            at[cb].x = X(w.b) + (X(w.a) - X(w.b)) * e; at[cb].y = h * 0.6;
          }
          D.panel(ctx, 800 - m * 155, 462, m * 310, 40, { r: 18, fill: '#C98B55', lw: 5 });
          if (lift > 0) berry(ctx, kind, at[start].x, 438, 1.8);
          var ord = at.map(function (_, i) { return i; }).sort(function (a, b) { return at[a].y - at[b].y; });
          ord.forEach(function (c) { cup(ctx, at[c].x, 462 + at[c].y - (c === start ? lift * 105 : 0)); });
        }
        return {
          title: 'Под каким стаканчиком ' + BERRIES[kind].one + '?', show: at + 0.3, opts: m, right: end[start],
          plateX: function (i) { return X(i); },
          drawShow: function (ctx, t) { scene(ctx, t, t < 0.85 ? Math.min(1, t / 0.2) : Math.max(0, 1 - (t - 0.85) / 0.25)); },
          drawAsk: function (ctx) { scene(ctx, 99, 0); for (var i = 0; i < m; i++) D.text(ctx, String(i + 1), X(i), 390, { size: 54, color: '#FFF', outline: 10 }); },
          drawReveal: function (ctx, t) { scene(ctx, 99, G.ease(t / 0.45)); },
          drawOpt: function (ctx, i, x, y) { bigNum(ctx, i + 1, x, y); },
        };
      }

      /* 6. силуэт */
      function qShadow() {
        var base = { spout: irnd(0, 2), knob: irnd(0, 2), handle: irnd(0, 1), wide: irnd(0, 1), foot: irnd(0, 1), flip: 0 };
        var col = any(['#FF6F91', '#2EC4B6', '#FFB627', '#9B5DE5']);
        function key(s) { return [s.spout, s.knob, s.handle, s.wide, s.foot, s.flip].join(''); }
        var opts = [base], seen = {}, guard = 0; seen[key(base)] = 1;
        while (opts.length < 4 && guard++ < 100) {
          var s = {}; for (var k in base) s[k] = base[k];
          var f = any(['spout', 'knob', 'knob', 'spout', 'handle', 'foot', 'wide', 'flip']);
          s[f] = f === 'spout' || f === 'knob' ? (s[f] + irnd(1, 2)) % 3 : 1 - s[f];
          if (!seen[key(s)]) { seen[key(s)] = 1; opts.push(s); }
        }
        opts = G.shuffle(opts);
        function item(ctx, x, y, sc, spin) {
          ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.rotate(spin || 0);
          ctx.save(); ctx.translate(6, 0); potPath(ctx, base, INK); ctx.restore(); ctx.save(); ctx.translate(-6, 0); potPath(ctx, base, INK); ctx.restore();
          ctx.save(); ctx.translate(0, 6); potPath(ctx, base, INK); ctx.restore(); ctx.save(); ctx.translate(0, -6); potPath(ctx, base, INK); ctx.restore();
          potPath(ctx, base, col); shine(ctx, -18, -2, 9, 16);
          ctx.restore();
        }
        function stand(ctx) { D.panel(ctx, 560, 200, 480, 310, { r: 40, fill: '#FFF8E7', lw: 5 }); }
        return {
          title: 'Чья это тень? Найди точную', show: 2.6, opts: 4, right: opts.indexOf(base),
          drawShow: function (ctx, t) { stand(ctx); item(ctx, 800, 360, 2 * G.ease(t / 0.3), Math.sin(t * 3) * 0.04); },
          drawAsk: function (ctx) { stand(ctx); item(ctx, 800, 360, 2, 0); },
          drawReveal: function (ctx, t) {
            stand(ctx); item(ctx, 800, 360, 2, 0);
            ctx.save(); ctx.globalAlpha = 0.6; ctx.translate(800, 360); ctx.scale(2, 2); ctx.translate((1 - G.ease(t / 0.6)) * -260, 0); potPath(ctx, base, INK); ctx.restore();
          },
          drawOpt: function (ctx, i, x, y) { ctx.save(); ctx.translate(x, y - 2); ctx.scale(0.8, 0.8); potPath(ctx, opts[i], INK); ctx.restore(); },
        };
      }

      /* 7. кастрюля */
      function qPot() {
        var inside = 0, ev = [], at = 0.5, i, count = irnd(7, 8);
        for (i = 0; i < count; i++) {
          var into = i < 2 || inside === 0 || (inside < 8 && Math.random() < 0.55);
          var m = into ? irnd(1, 3) : irnd(1, Math.min(2, inside));
          inside += into ? m : -m;
          ev.push({ into: into, m: m, at: at, col: any(['#FF4F79', '#8EDB4F', '#4D6BFE', '#FFB627', '#9B5DE5', '#2EC4B6']) });
          at += 0.78 - i * 0.025;
        }
        var o = numOpts(inside, 3, 0, 4);
        function jelly(ctx, x, y, col, s) {
          ctx.beginPath(); ctx.moveTo(x - 34 * s, y + 26 * s); ctx.bezierCurveTo(x - 34 * s, y - 46 * s, x + 34 * s, y - 46 * s, x + 34 * s, y + 26 * s); ctx.quadraticCurveTo(x, y + 36 * s, x - 34 * s, y + 26 * s); paint(ctx, col, 4);
          ell(ctx, x - 11 * s, y - 2 * s, 4 * s, 5 * s, INK, 1); ell(ctx, x + 11 * s, y - 2 * s, 4 * s, 5 * s, INK, 1); shine(ctx, x - 16 * s, y - 18 * s, 6 * s, 9 * s);
        }
        function pot(ctx, wob) {
          box(ctx, 660 - wob, 340, 280 + wob * 2, 170, 34, '#D7263D', 5);
          box(ctx, 612, 362, 52, 34, 14, '#8E97AC', 4); box(ctx, 936, 362, 52, 34, 14, '#8E97AC', 4);
          box(ctx, 640 - wob, 322, 320 + wob * 2, 36, 16, '#FF6F91', 5);
          shine(ctx, 700, 420, 14, 46);
        }
        return {
          title: 'Сколько желеек осталось в кастрюле?', show: at + 0.6, opts: 4, right: o.right,
          drawShow: function (ctx, t) {
            var wob = 0;
            ev.forEach(function (e) {
              var u = (t - e.at) / 0.6;
              if (u <= 0 || u >= 1) { if (u >= 1 && u < 1.3) wob = 10 * (1.3 - u) / 0.3; return; }
              for (var j = 0; j < e.m; j++) {
                var side = e.into ? -1 : 1, k = e.into ? 1 - u : u;
                jelly(ctx, 800 + side * k * (430 + j * 80), 300 - Math.sin(k * Math.PI * 0.75) * 110 + k * k * 170, e.col, 1.1);
              }
            });
            pot(ctx, wob);
            D.text(ctx, t < 0.5 ? 'Кастрюля пустая!' : '', 800, 260, { size: 38, color: '#FFF', outline: 9 });
          },
          drawAsk: function (ctx) { pot(ctx, 0); D.text(ctx, '?', 800, 430, { size: 90, color: '#FFF', outline: 14 }); },
          drawReveal: function (ctx, t) {
            for (var i = 0; i < inside; i++) {
              var u = G.ease((t - i * 0.12) / 0.35);
              if (u > 0) { jelly(ctx, 800 + (i - (inside - 1) / 2) * 86, 340 - u * 110 - (i % 2) * 14, ['#FF4F79', '#8EDB4F', '#4D6BFE', '#FFB627'][i % 4], 1.1); }
            }
            pot(ctx, 0);
            D.text(ctx, String(Math.min(inside, Math.floor(t / 0.12) + 1)), 800, 430, { size: 80, color: '#FFE14D', outline: 13 });
          },
          drawOpt: function (ctx, i, x, y) { bigNum(ctx, o.vals[i], x, y); },
        };
      }

      var MAKERS = [qPeas, qScales, qGone, qBerries, qCups, qShadow, qPot];

      /* ---------- ход игры ---------- */
      function plateX(i) { return q.plateX ? q.plateX(i) : 800 + (i - (q.opts - 1) / 2) * (q.opts === 3 ? 440 : 390); }
      function plateAt(b) {
        for (var i = 0; i < q.opts; i++) {
          var dx = (b.x - plateX(i)) / PRX, dy = (b.y - PY) / (PRY + 14);
          if (dx * dx + dy * dy <= 1) return i;
        }
        return -1;
      }
      function lineX(i) { return 800 + (i - (n - 1) / 2) * 130; }

      function next() {
        qi++;
        if (qi >= list.length) { done = true; return; }
        q = list[qi]; st = 'show'; t = 0;
        G.players.forEach(function (p) { p.data.plate = -1; p.data.got = 0; p.data.since = 0; });
        G.status(qi === list.length - 1 ? 'Последний вопрос — очки ×2!' : '');
        G.sfx('blip', { vol: 0.5, pitch: 1.2 });
      }
      function reveal() {
        st = 'reveal'; t = 0;
        var mul = qi === list.length - 1 ? 2 : 1, good = 0;
        G.players.forEach(function (p) {
          var d = p.data;
          d.plate = plateAt(p.body);
          if (d.plate === q.right) {
            good++;
            d.got = (100 + Math.round(clamp(1 - d.since / ANSWER, 0, 1) * 50)) * mul;
            G.addScore(p, d.got, p.body.x, p.body.y - 80);
            p.jelly.celebrate(); G.buzz(p, 120);
          } else {
            d.got = 0; p.jelly.squash(1); G.buzz(p, 300);
          }
          p.body.vx = p.body.vy = 0;
        });
        if (good) { G.sfx('ding', { vol: 0.7 }); G.burst('confetti', plateX(q.right), PY - 60, { n: 26, power: 0.9 }); }
        else { G.sfx('lose', { vol: 0.4 }); G.shake(6); }
        G.status(good === 0 ? any(['Никто! Вот это да.', 'Мимо все до одного!', 'Горошины смеются.']) : good === n ? any(['Все угадали!', 'Глаз-алмаз у всех!']) : good === 1 ? G.players.filter(function (p) { return p.data.got; })[0].name + ' — единственный верный ответ!' : 'Верно ответили: ' + good);
      }

      // движение по столу: сверху, без гравитации; простые круги
      function move(dt) {
        var i, j, p, b, free = st === 'ask';
        for (i = 0; i < n; i++) {
          p = G.players[i]; b = p.body;
          var d = p.data, tvx = 0, tvy = 0;
          if (d.cd > 0) d.cd -= dt;
          if (d.stun > 0) d.stun -= dt;
          if (free && !G.frozen) {
            var ix = p.inp.x, iy = p.inp.y, l = Math.hypot(ix, iy);
            if (l > 1) { ix /= l; iy /= l; }
            if (l < 0.2) { ix = 0; iy = 0; }
            tvx = ix * SPEED; tvy = iy * SPEED;
            if (p.inp.bPressed && d.cd <= 0) shove(p);
          } else if (st !== 'reveal') {
            var dx = lineX(i) - b.x, dy = WAIT_Y - b.y;
            tvx = clamp(dx * 5, -520, 520); tvy = clamp(dy * 5, -520, 520);
          }
          var k = Math.min(1, dt * (d.stun > 0 ? 3 : 14));
          b.vx += (tvx - b.vx) * k; b.vy += (tvy - b.vy) * k;
          b.x += b.vx * dt; b.y += b.vy * dt;
        }
        if (st !== 'show') for (i = 0; i < n; i++) {
          var a = G.players[i].body;
          for (j = i + 1; j < n; j++) {
            var c = G.players[j].body, ex = c.x - a.x, ey = c.y - a.y, dist = Math.hypot(ex, ey), min = R * 1.6;
            if (dist < min) {
              if (dist < 0.01) { ex = 1; ey = 0; dist = 1; }
              var push = (min - dist) * 0.35 / dist;
              a.x -= ex * push; a.y -= ey * push; c.x += ex * push; c.y += ey * push;
            }
          }
        }
        for (i = 0; i < n; i++) {
          p = G.players[i]; b = p.body;
          b.x = clamp(b.x, 60, 1540); b.y = clamp(b.y, 690, 795);
          p.jelly.update(dt, { x: b.x, y: b.y, vx: b.vx, vy: 0, grounded: true, facing: b.vx < -20 ? -1 : 1 });
          if (free) { var pl = plateAt(b); if (pl !== p.data.plate) { p.data.plate = pl; p.data.since = t; if (pl >= 0) G.sfx('plop', { vol: 0.2, pitch: 1.3 }); } }
        }
      }
      function shove(p) {
        var b = p.body, d = p.data;
        d.cd = 1.3;
        var ix = p.inp.x, iy = p.inp.y, l = Math.hypot(ix, iy);
        if (l < 0.2) { ix = b.vx; iy = b.vy; l = Math.hypot(ix, iy) || 1; }
        b.vx += ix / l * 420; b.vy += iy / l * 420;
        G.sfx('whoosh', { vol: 0.4 }); p.jelly.squash(0.5);
        for (var i = 0; i < n; i++) {
          var o = G.players[i];
          if (o === p) continue;
          var ex = o.body.x - b.x, ey = o.body.y - b.y, dist = Math.hypot(ex, ey);
          if (dist > R * 3) continue;
          if (dist < 1) { ex = 1; dist = 1; }
          o.body.vx = ex / dist * 900; o.body.vy = ey / dist * 500; o.data.stun = 0.35;
          o.jelly.poke(ex / dist, ey / dist, 1);
          G.sfx('bump', { vol: 0.6 }); G.buzz(o, 90); G.shake(4);
          G.burst('stars', (b.x + o.body.x) / 2, (b.y + o.body.y) / 2, { n: 5, power: 0.6 });
        }
      }

      /* ---------- фон ---------- */
      function makeBg(k) {
        var c = bg || document.createElement('canvas');
        c.width = Math.ceil(1600 * k); c.height = Math.ceil(900 * k);
        var x = c.getContext('2d');
        x.setTransform(k, 0, 0, k, 0, 0); x.lineJoin = x.lineCap = 'round';
        D.panel(x, 40, 530, 1520, 300, { r: 34, fill: '#C98B55', lw: 5 });
        x.strokeStyle = 'rgba(43,26,61,0.18)'; x.lineWidth = 3; x.beginPath();
        for (var i = 0; i < 16; i++) { var px = 70 + (i * 211) % 1300, py = 550 + (i * 67) % 260; x.moveTo(px, py); x.bezierCurveTo(px + 50, py - 7, px + 100, py + 9, px + 170, py); }
        x.stroke();
        bg = c; bgK = k;
      }

      return {
        start: function () {
          var order = G.shuffle(MAKERS);
          list = order.map(function (m) { return m(); });
          G.players.forEach(function (p, i) {
            p.jelly = new Jelly(p.look, { r: R });
            p.body = { x: lineX(i), y: WAIT_Y, vx: 0, vy: 0, r: R };
            p.jelly.spawn();
            p.jelly.update(0, { x: p.body.x, y: p.body.y, vx: 0, vy: 0, grounded: true, facing: 1 });
            p.data = { plate: -1, got: 0, since: 0, cd: 0, stun: 0, pick: -1, wait: 0, ox: 0, oy: 0, flip: 0 };
          });
          q = list[0];
        },

        idle: function (dt) { move(dt); },

        update: function (dt) {
          if (done) return;
          t += dt;
          if (st === 'lead') { if (t >= LEAD) next(); }
          else if (st === 'show') {
            if (t >= q.show) {
              st = 'ask'; t = 0; lastTick = 0;
              G.players.forEach(function (p) { p.data.pick = -1; });
              G.sfx('go', { vol: 0.5 });
            }
          } else if (st === 'ask') {
            var left = Math.ceil(ANSWER - t);
            if (left <= 3 && left !== lastTick && left > 0) { lastTick = left; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }
            if (t >= ANSWER) reveal();
          } else if (st === 'reveal' && t >= REVEAL) {
            next();
            if (done) { G.status(''); G.finish(); return; }
          }
          move(dt);
        },

        timeUp: function () { G.status(''); },

        /* боты: «думают», выбирают (иногда неверно), бегут, бывает передумывают и толкаются */
        bot: function (p, dt) {
          var d = p.data, L = G.level, b = p.body;
          p.inp.a = false; p.inp.b = false; p.inp.x = 0; p.inp.y = 0;
          if (st !== 'ask' || !b) return;
          if (d.pick < 0) {
            var know = 0.15 + 0.6 * L;
            if (q.opts === 3) know += 0.04;
            d.pick = Math.random() < know ? q.right : (q.right + irnd(1, q.opts - 1)) % q.opts;
            d.wait = rnd(0.2, 1.1) + (1 - L) * rnd(0, 1.6);
            d.ox = rnd(-95, 95); d.oy = rnd(-34, 34);
            d.flip = Math.random() < 0.18 ? rnd(2.2, 3.6) : 0;
            d.mean = Math.random() < 0.35;
          }
          if (t < d.wait) return;
          if (d.flip && t > d.flip) {
            // передумал: чаще в сторону правильного
            d.flip = 0;
            d.pick = Math.random() < 0.25 + 0.45 * L ? q.right : irnd(0, q.opts - 1);
          }
          var tx = plateX(d.pick) + d.ox, ty = PY + d.oy, dx = tx - b.x, dy = ty - b.y, l = Math.hypot(dx, dy);
          if (l > 22) { var s = Math.min(1, l / 90 + 0.35); p.inp.x = dx / l * s; p.inp.y = dy / l * s; }
          else if (d.mean && d.cd <= 0 && t > 3 && Math.random() < dt * 2) {
            for (var i = 0; i < n; i++) {
              var o = G.players[i];
              if (o !== p && Math.hypot(o.body.x - b.x, o.body.y - b.y) < R * 2.6) {
                p.inp.x = (o.body.x - b.x) / 120; p.inp.y = (o.body.y - b.y) / 120; p.inp.b = true; break;
              }
            }
          }
        },

        draw: function (ctx) {
          var k = (window.JELLY && JELLY.pixelScale(ctx)) || 1, i;
          if (!bg || bgK !== k) makeBg(k);
          if (spK !== k) {
            spK = k;
            sprites = THINGS.map(function (o) { return mk(o.d, k * 1.3); });
            bsprites = BERRIES.map(function (o) { return mk(o.d, k * 1.3); });
          }
          ctx.drawImage(bg, 0, 0, 1600, 900);
          ctx.save();
          ctx.lineJoin = 'round'; ctx.lineCap = 'round';

          if (st === 'lead') {
            D.text(ctx, 'Смотри в оба!', 800, 320, { size: 84, color: '#FFE14D', outline: 14 });
          } else {
            // вопрос
            ctx.font = '40px "Dela Gothic One", sans-serif';
            var tw = ctx.measureText(q.title).width + 70;
            D.panel(ctx, 800 - tw / 2, 130, tw, 62, { r: 18, fill: '#FFE9A8', lw: 4 });
            D.text(ctx, q.title, 800, 163, { size: 40 });
            for (i = 0; i < list.length; i++) ell(ctx, 56 + i * 30, 96, 10, 10, i < qi ? '#2EC4B6' : i === qi ? '#FFE14D' : '#FFF', 3);
            ctx.save();
            if (st === 'show') q.drawShow(ctx, t); else if (st === 'ask') q.drawAsk(ctx, t); else q.drawReveal(ctx, t);
            ctx.restore();
          }

          // тарелки с ответами: картинка на табличке над тарелкой, чтобы желейки её не закрывали
          if (st === 'ask' || st === 'reveal') {
            var pop = st === 'ask' ? G.ease(t / 0.3) : 1, cols = ['#FF6F91', '#4D6BFE', '#FF8A3D', '#9B5DE5'];
            for (i = 0; i < q.opts; i++) {
              var x = plateX(i), win = st === 'reveal' && i === q.right, lose = st === 'reveal' && !win;
              ctx.save(); ctx.translate(x, PY);
              if (lose) ctx.globalAlpha = 0.45;
              ell(ctx, 6, 9, PRX * pop, PRY * pop, 'rgba(43,26,61,0.3)', 0.1);
              ell(ctx, 0, 0, PRX * pop, PRY * pop, win ? '#8EDB4F' : '#FFF', 5);
              ell(ctx, 0, -2, (PRX - 24) * pop, (PRY - 16) * pop, cols[i], 3);
              ctx.translate(0, 582 - PY); ctx.scale(pop, pop);
              D.panel(ctx, -112, -52, 224, 104, { r: 18, fill: win ? '#8EDB4F' : '#FFF8E7', lw: 4 });
              ctx.fillStyle = cols[i]; ctx.fillRect(-92, 38, 184, 8);
              q.drawOpt(ctx, i, 0, -4);
              ctx.restore();
            }
          }
          if (st === 'ask') {
            var f = clamp(1 - t / ANSWER, 0, 1);
            D.panel(ctx, 600, 504, 400, 22, { r: 12, fill: '#FFF', lw: 3, shadow: false });
            if (f > 0.02) { D.rr(ctx, 604, 508, 392 * f, 14, 7); ctx.fillStyle = f < 0.35 ? '#D7263D' : '#2EC4B6'; ctx.fill(); }
          }

          var lst = G.players.slice().sort(function (a, b) { return a.body.y - b.body.y; });
          for (i = 0; i < n; i++) {
            var p = lst[i];
            G.drawJelly(ctx, p, { emote: st === 'reveal' && t > 0.2 ? (p.data.got ? 'Ура!' : n <= 4 ? 'Эх…' : null) : null });
          }
          ctx.restore();
        },

        destroy: function () {
          if (bg) bg.width = bg.height = 0;
          sprites.concat(bsprites).forEach(function (c) { c.width = c.height = 0; });
          bg = null; sprites = []; bsprites = []; spK = 0; list = [];
        },
      };
    },
  });
})();
