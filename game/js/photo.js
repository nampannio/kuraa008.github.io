/* ЖЕЛЕЙКИ — фото вечеринки на телефоне.
   Большой экран в конце партии присылает, кто где стоял (t: 'photo'), телефон сам рисует снимок и хранит последний.
   PHOTO.clean(msg) → данные или null; .draw(canvas, d); .last(); .keep(d) */
(function () {
  'use strict';
  var KEY = 'zheleyki-photo', INK = '#2B1A3D', PAPER = '#FFF8EA', W = 1080, H = 1350, SW = 1000, SH = 1010;
  var TIERS = [{ x: 500, h: 320, c: '#FF6F91' }, { x: 176, h: 225, c: '#FFD23F' }, { x: 824, h: 160, c: '#8EDB4F' }];
  var FLOOR = 770;   // высота стола; без нижнего ряда снимок «ближе»
  var LOGO = ['#FF4F79', '#FFB627', '#8EDB4F', '#5BC0EB', '#9B5DE5', '#FF7F32', '#2EC4B6'];

  function str(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
  function clean(m) {
    if (!m || !Array.isArray(m.who)) return null;
    var who = m.who.slice(0, 8).filter(function (p) { return p && typeof p === 'object'; }).map(function (p) {
      return { n: str(p.n, 14), l: window.WARDROBE ? WARDROBE.validateLook(p.l || {}) : p.l, p: Math.max(1, Math.min(8, p.p | 0)) };
    });
    if (!who.length) return null;
    var aw = (Array.isArray(m.aw) ? m.aw : []).slice(0, 3).map(function (a) { return { a: str(a && a.a, 40), n: str(a && a.n, 14) }; }).filter(function (a) { return a.a && a.n; });
    return { who: who, aw: aw, cup: !!m.cup, r: Math.max(0, Math.min(99, m.r | 0)), at: +m.at > 0 ? +m.at : Date.now() };
  }
  function last() { try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return null; } }
  function keep(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* останется до закрытия страницы */ } }

  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function font(size, hand) { return size + 'px ' + (hand ? 'Pangolin, cursive' : '"Dela Gothic One", sans-serif'); }
  function text(c, s, x, y, size, o) {
    o = o || {};
    c.font = font(size, o.hand);
    if (o.max) { var w = c.measureText(s).width; if (w > o.max) c.font = font(Math.max(14, Math.floor(size * o.max / w)), o.hand); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (o.line) { c.lineJoin = 'round'; c.lineWidth = o.line; c.strokeStyle = INK; c.strokeText(s, x, y); }
    c.fillStyle = o.color || INK; c.fillText(s, x, y);
  }

  function festive(at) { var d = new Date(at), m = d.getMonth(), n = d.getDate(); return (m === 11 && n >= 15) || (m === 0 && n <= 14); }

  function wall(c, d) {
    var i, x, y;
    c.fillStyle = '#FFE3B0'; c.fillRect(0, 0, SW, SH);
    // кафель до середины стены
    c.fillStyle = '#C9EBDD'; c.fillRect(0, 380, SW, SH);
    c.strokeStyle = 'rgba(43,26,61,0.13)'; c.lineWidth = 3; c.beginPath();
    for (y = 380; y < FLOOR; y += 78) { c.moveTo(0, y); c.lineTo(SW, y); }
    for (x = 22; x < SW; x += 106) { c.moveTo(x, 380); c.lineTo(x, FLOOR); }
    c.stroke();
    c.fillStyle = '#E2B07A'; c.fillRect(0, 366, SW, 18);
    c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 366); c.lineTo(SW, 366); c.moveTo(0, 384); c.lineTo(SW, 384); c.stroke();
    // гирлянда: флажки, а под Новый год — лампочки
    var ny = festive(d.at), n = 13;
    function at(k) { var u = (k * 2) % 1, q = k >= 1 ? 1 : u; return { x: k * SW, y: 14 + Math.sin(q * Math.PI) * 62 }; }
    c.lineWidth = 4; c.beginPath();
    for (i = 0; i <= 60; i++) { var p = at(i / 60); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }
    c.stroke(); c.lineWidth = 3;
    for (i = 0; i < n; i++) {
      var q = at((i + 0.5) / n);
      c.fillStyle = LOGO[i % LOGO.length]; c.beginPath();
      if (ny) c.ellipse(q.x, q.y + 20, 12, 18, 0, 0, Math.PI * 2); else { c.moveTo(q.x - 24, q.y); c.lineTo(q.x + 24, q.y); c.lineTo(q.x, q.y + 46); c.closePath(); }
      c.fill(); c.stroke();
      if (ny) { c.fillStyle = INK; c.fillRect(q.x - 7, q.y - 3, 14, 9); }
    }
    // стол
    c.fillStyle = '#C98B52'; c.fillRect(0, FLOOR, SW, SH - FLOOR);
    c.fillStyle = 'rgba(43,26,61,0.12)'; for (i = 0; i < 4; i++) c.fillRect(0, FLOOR + 54 + i * 62, SW, 4);
    c.beginPath(); c.moveTo(0, FLOOR); c.lineTo(SW, FLOOR); c.stroke();
  }

  function person(c, p, x, foot, size, max, i, low) {
    c.fillStyle = 'rgba(43,26,61,0.2)'; c.beginPath(); c.ellipse(x, foot, size * 0.42, size * 0.08, 0, 0, Math.PI * 2); c.fill();
    if (window.JELLY) JELLY.drawPortrait(c, p.l, x, foot - size * 0.42, size, 0.4 + i * 0.7);
    c.font = font(28, true);
    var w = Math.min(max, c.measureText(p.n).width + 26);
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 3;
    low = low || 0;
    rr(c, x - w / 2, foot + 10 + low, w, 40, 12); c.fill(); c.stroke();
    text(c, p.n, x, foot + 30 + low, 28, { hand: true, max: w - 14 });
  }

  function scene(c, d) {
    FLOOR = d.who.some(function (p) { return p.p > 3; }) || d.who.length > 5 ? 770 : 880;
    wall(c, d);
    var rest = d.who.filter(function (p) { return p.p > 3; });
    [2, 1, 0].forEach(function (i) {
      var T = TIERS[i], g = d.who.filter(function (p) { return p.p === i + 1; });
      rest = rest.concat(g.slice(3));   // больше троих на ярусе не помещаются
      g = g.slice(0, 3);
      if (!g.length) return;
      var w = 320, y = FLOOR - T.h, step = w / g.length, size = [0, 320, 225, 165][g.length];
      c.fillStyle = 'rgba(43,26,61,0.22)'; rr(c, T.x - w / 2 + 8, y + 8, w, T.h, 16); c.fill();
      c.fillStyle = T.c; c.strokeStyle = INK; c.lineWidth = 4; rr(c, T.x - w / 2, y, w, T.h, 16); c.fill(); c.stroke();
      // глазурь каплями
      c.fillStyle = '#FFF'; c.beginPath(); c.moveTo(T.x - w / 2 + 3, y + 14); c.lineTo(T.x + w / 2 - 3, y + 14);
      for (var k = 0; k < 8; k++) { var a = T.x + w / 2 - 3 - k * (w - 6) / 8, b = a - (w - 6) / 8, dy = 26 + (k * 7 % 3) * 9; c.bezierCurveTo(a, y + dy + 22, b, y + dy + 22, b, y + 22); }
      c.closePath(); c.fill(); c.stroke();
      c.fillRect(T.x - w / 2 + 4, y + 4, w - 8, 16);
      text(c, String(i + 1), T.x, y + (T.h + 66) / 2 + (g.length > 2 ? 20 : 8), Math.min(96, T.h * 0.42), { color: '#FFF', line: 12 });
      g.forEach(function (p, j) { person(c, p, T.x + (j - (g.length - 1) / 2) * step, y + 2, size, g.length > 2 ? 196 : step - 6, i + j, g.length > 2 && j === 1 ? 44 : 0); });
      if (i === 0 && g.length === 1) stars(c, T.x, y - 150);
    });
    var n = rest.length, st = Math.min(200, 960 / Math.max(1, n));
    rest.forEach(function (p, i) { person(c, p, 500 + (i - (n - 1) / 2) * st, 936 - (n > 4 ? (i % 2) * 14 : 0), Math.min(205, st * 1.28), st - 8, i + 3); });
  }
  function stars(c, x, y) {
    [[-160, -70, 19], [162, -54, 22], [-186, 30, 12], [190, 46, 13], [-124, -142, 11], [120, -142, 13]].forEach(function (s) {
      c.beginPath();
      for (var k = 0; k < 10; k++) { var r = k % 2 ? s[2] * 0.45 : s[2], a = k * Math.PI / 5 - 0.3; c.lineTo(x + s[0] + Math.sin(a) * r, y + s[1] - Math.cos(a) * r); }
      c.closePath(); c.fillStyle = '#FFE14D'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    });
  }

  function date(at) {
    var kk = window.LANG && LANG.lang === 'kk', s = '';
    var t = new Date(at), m = (kk ? 'қаңтар ақпан наурыз сәуір мамыр маусым шілде тамыз қыркүйек қазан қараша желтоқсан' : 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря').split(' ')[t.getMonth()];
    s = kk ? t.getFullYear() + ' жылғы ' + t.getDate() + ' ' + m : t.getDate() + ' ' + m + ' ' + t.getFullYear();
    return window.LANG ? LANG.keep(s) : s;
  }

  function draw(cv, d) {
    var c = cv.getContext('2d');
    cv.width = W; cv.height = H;
    if (window.LANG) d.who.forEach(function (p) { LANG.name(p.n); });
    c.fillStyle = '#FFFDF7'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(40, 40);
    c.beginPath(); c.rect(0, 0, SW, SH); c.save(); c.clip(); scene(c, d); c.restore();
    c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(0, 0, SW, SH);
    c.restore();
    // подпись под снимком, как от руки
    text(c, d.cup ? 'Турнир желеек' : 'Вечеринка желеек', W / 2, 1114, 56, { max: 980 });
    var t = date(d.at);
    text(c, t, W / 2, 1182, 38, { hand: true, color: '#5D4E6D', max: 980 });
    var tr = window.LANG ? LANG.t : function (s) { return s; };
    d.aw.forEach(function (a, i) {
      var n = d.aw.length, w = Math.min(330, 1000 / n - 12), x = W / 2 + (i - (n - 1) / 2) * (w + 12);
      c.fillStyle = ['#FFE14D', '#BDEBC9', '#FFC2D0'][i]; c.strokeStyle = INK; c.lineWidth = 3;
      rr(c, x - w / 2, 1222, w, 96, 16); c.fill(); c.stroke();
      var s = tr(a.a); if (window.LANG) LANG.keep(s);
      text(c, s, x, 1254, 28, { max: w - 24 });
      text(c, a.n, x, 1292, 28, { hand: true, max: w - 24 });
    });
  }

  window.PHOTO = { clean: clean, draw: draw, last: last, keep: keep };
})();
