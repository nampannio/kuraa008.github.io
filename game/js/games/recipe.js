/* Мини-игра «Повтори рецепт» (id 'recipe').
   Шеф Бульон (кастрюля с усами из лапши) показывает продукты по одному: ← → ↑ ↓, «А», «Б» — у каждого своя картинка и нота.
   Потом все разом повторяют на пультах. Ошибся или не успел — обсыпан мукой и минус сердце из трёх.
   Рецепт растёт и диктуется быстрее, иногда с подвохом: «наоборот!» и «пропусти перец!».
   Чужой ввод не виден — только точки прогресса. */
(function () {
  'use strict';
  if (!window.ZH) return;

  var TAU = Math.PI * 2;
  // порядок: 0 ←, 1 →, 2 ↑, 3 ↓, 4 А, 5 Б
  var ITEMS = [
    { name: 'морковь', key: '←', col: '#FFB36B', snd: 'ding', pitch: 0.75 },
    { name: 'сыр', key: '→', col: '#FFE680', snd: 'ding', pitch: 0.95 },
    { name: 'гриб', key: '↑', col: '#F6C3B0', snd: 'ding', pitch: 1.2 },
    { name: 'банан', key: '↓', col: '#C9E8FF', snd: 'ding', pitch: 0.6 },
    { name: 'помидор', key: 'А', col: '#FFC1CC', snd: 'coin', pitch: 1.0 },
    { name: 'перец', key: 'Б', col: '#C8F0B8', snd: 'plop', pitch: 1.3 },
  ];
  var PEPPER = 5;
  var HEARTS = 3, ON = 0.7, OFF = 0.35;
  var SAY = {
    show: ['Запоминайте!', 'Диктую один раз!', 'Уши открыли!', 'Секретный суп!', 'Не чавкать — слушать!'],
    input: ['Готовьте!', 'Повторяем!', 'В кастрюлю, живо!', 'Я всё вижу!'],
    good: ['Пальчики оближешь!', 'Шеф доволен!', 'Вот это повара!', 'Мишленово!'],
    bad: ['Кто посолил компот?!', 'Это не суп, это беда!', 'Мука на всю кухню!', 'Мои усы!'],
    none: ['Всех в муку!', 'Закажем пиццу…'],
  };
  var OUCH = ['Апчхи!', 'Я пельмень?', 'Ой, мука!', 'Это не я!', 'Пфф!'];
  var HAPPY = ['Легко!', 'Шеф, я всё!', 'Вкуснотища!', 'Ням!'];
  function any(a) { return a[(Math.random() * a.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  ZH.registerGame({
    id: 'recipe',
    name: 'Повтори рецепт',
    goal: 'Запомни, что диктует шеф, и повтори на пульте. Ошибся — мука в лицо и минус сердце.',
    controls: 'Джойстик: ← морковь, → сыр, ↑ гриб, ↓ банан. «А» — помидор, «Б» — перец. Каждый продукт — одно отклонение.',
    pad: { layout: 'move', a: 'Помидор', b: 'Перец' },
    time: 80,
    showScores: true,

    create: function (G) {
      var D = G.draw, INK = '#2B1A3D';
      var n = G.players.length, LV = G.level == null ? 0.6 : G.level;
      var R = n > 6 ? 52 : n > 4 ? 58 : 64;
      var st = 'wait', t = 0, dur = 1, round = 0, seq = [], want = [], trick = '', inputT = 6;
      var shown = -1, pop = 0, say = 'Шеф Бульон в деле!', sayT = 3, clock = 0, talk = 0, lid = 0, shakeChef = 0;
      var banner = '', finished = false, order = null, champ = null, confT = 0, revealed = 0;

      function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

      /* ---------------- картинки продуктов (рисуются один раз) ---------------- */
      function paint(c, fill) { c.fillStyle = fill; c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round'; c.stroke(); }
      function ell(c, x, y, rx, ry, fill, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); paint(c, fill); }
      function shine(c, x, y, rx, ry) { c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.ellipse(x, y, rx, ry, -0.6, 0, TAU); c.fill(); }
      function eyes(c, x, y, dx) {
        c.fillStyle = INK;
        for (var s = -1; s <= 1; s += 2) { c.beginPath(); c.arc(x + s * dx, y, 6, 0, TAU); c.fill(); }
        c.lineWidth = 5; c.strokeStyle = INK; c.beginPath(); c.arc(x, y + 8, 9, 0.2, Math.PI - 0.2); c.stroke();
      }
      var ART = [
        function (c) { // морковь
          ell(c, 108, 40, 12, 30, '#4CBB5A', -0.5); ell(c, 138, 40, 12, 30, '#4CBB5A', 0.5); ell(c, 122, 32, 11, 30, '#6FD36F');
          c.beginPath(); c.moveTo(68, 70); c.quadraticCurveTo(120, 46, 172, 70); c.quadraticCurveTo(150, 160, 118, 218); c.quadraticCurveTo(84, 160, 68, 70); c.closePath(); paint(c, '#FF8A2B');
          c.lineWidth = 5; c.beginPath(); c.moveTo(86, 140); c.lineTo(106, 146); c.moveTo(148, 160); c.lineTo(130, 166); c.stroke();
          shine(c, 92, 84, 8, 18); eyes(c, 120, 98, 20);
        },
        function (c) { // сыр
          c.beginPath(); c.moveTo(34, 96); c.lineTo(178, 52); c.lineTo(208, 108); c.closePath(); paint(c, '#FFF0A0');
          c.beginPath(); c.moveTo(34, 96); c.lineTo(208, 108); c.lineTo(208, 190); c.lineTo(34, 180); c.closePath(); paint(c, '#FFD23F');
          ell(c, 66, 160, 14, 12, '#E8A81C'); ell(c, 178, 132, 16, 16, '#E8A81C'); ell(c, 168, 174, 8, 8, '#E8A81C'); eyes(c, 112, 130, 24);
        },
        function (c) { // гриб
          c.beginPath(); c.moveTo(90, 120); c.quadraticCurveTo(74, 205, 98, 210); c.lineTo(142, 210); c.quadraticCurveTo(166, 205, 150, 120); c.closePath(); paint(c, '#FFF1D6');
          c.beginPath(); c.moveTo(34, 124); c.bezierCurveTo(30, 6, 210, 6, 206, 124); c.quadraticCurveTo(120, 148, 34, 124); c.closePath(); paint(c, '#D7503A');
          ell(c, 80, 76, 17, 14, '#FFF1D6'); ell(c, 146, 58, 13, 11, '#FFF1D6'); ell(c, 172, 100, 12, 12, '#FFF1D6'); eyes(c, 120, 168, 16);
        },
        function (c) { // банан
          c.beginPath(); c.moveTo(48, 64); c.quadraticCurveTo(66, 190, 204, 156); c.quadraticCurveTo(214, 172, 196, 188); c.quadraticCurveTo(70, 252, 26, 92); c.quadraticCurveTo(28, 68, 48, 64); c.closePath(); paint(c, '#FFE14D');
          c.beginPath(); c.moveTo(40, 68); c.lineTo(34, 42); c.lineTo(52, 40); c.lineTo(54, 66); c.closePath(); paint(c, '#8A5A33');
          shine(c, 66, 140, 7, 24); eyes(c, 100, 180, 18);
        },
        function (c) { // помидор
          ell(c, 120, 134, 86, 76, '#F0384A');
          c.beginPath();
          for (var i = 0; i <= 10; i++) { var a = i * TAU / 10 - Math.PI / 2, r = i % 2 ? 18 : 48; c[i ? 'lineTo' : 'moveTo'](120 + Math.cos(a) * r, 66 + Math.sin(a) * r * 0.55); }
          c.closePath(); paint(c, '#4CBB5A');
          shine(c, 68, 108, 12, 22); eyes(c, 120, 138, 28);
        },
        function (c) { // перец
          c.beginPath(); c.moveTo(120, 74); c.bezierCurveTo(210, 30, 224, 130, 180, 196); c.quadraticCurveTo(150, 228, 120, 200); c.quadraticCurveTo(90, 228, 60, 196); c.bezierCurveTo(16, 130, 30, 30, 120, 74); c.closePath(); paint(c, '#3FB950');
          c.beginPath(); c.moveTo(108, 72); c.quadraticCurveTo(108, 40, 140, 24); c.lineTo(152, 40); c.quadraticCurveTo(132, 50, 132, 72); c.closePath(); paint(c, '#2E8B3D');
          shine(c, 62, 110, 10, 26); eyes(c, 120, 130, 28);
        },
      ];
      var icons = ART.map(function (fn) { var c = mkCanvas(240, 240); fn(c.getContext('2d')); return c; });
      // мука: пятна поверх желейки
      var flour = mkCanvas(200, 200);
      (function () {
        var c = flour.getContext('2d');
        function blob(x, y, r, a) { c.fillStyle = 'rgba(255,253,246,' + a + ')'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
        [[100, 62, 30], [70, 70, 24], [132, 68, 26], [56, 104, 14], [146, 108, 16], [104, 132, 11], [78, 140, 8]].forEach(function (b) { blob(b[0], b[1], b[2], 0.93); });
        for (var i = 0; i < 90; i++) blob(100 + (Math.random() - 0.5) * 150, 100 + (Math.random() - 0.5) * 140, 1.5 + Math.random() * 4, 0.85);
      })();

      /* ---------------- неподвижный фон ---------------- */
      var bg = mkCanvas(1600, 900);
      (function () {
        var c = bg.getContext('2d'), i, j;
        c.fillStyle = '#FFF1DA'; c.fillRect(0, 0, 1600, 900);
        for (j = 0; j < 8; j++) for (i = 0; i < 18; i++) if ((i + j) % 2) { c.fillStyle = 'rgba(46,196,182,0.13)'; c.fillRect(i * 90, j * 90, 90, 90); }
        c.strokeStyle = 'rgba(201,139,85,0.22)'; c.lineWidth = 3;
        for (i = 0; i <= 18; i++) { c.beginPath(); c.moveTo(i * 90, 0); c.lineTo(i * 90, 700); c.stroke(); }
        for (j = 0; j <= 8; j++) { c.beginPath(); c.moveTo(0, j * 90); c.lineTo(1600, j * 90); c.stroke(); }
        // столешница
        c.fillStyle = '#C98B55'; c.fillRect(-10, 700, 1620, 210);
        c.fillStyle = '#E0A96B'; c.fillRect(-10, 700, 1620, 26);
        c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(-10, 700, 1620, 26); c.beginPath(); c.moveTo(0, 726); c.lineTo(1600, 726); c.stroke();
        c.strokeStyle = 'rgba(43,26,61,0.18)'; c.lineWidth = 4;
        for (i = 0; i < 22; i++) { var x = (i * 197) % 1600, y = 745 + (i * 53) % 140; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 40, y - 8, x + 90, y); c.stroke(); }
      })();

      /* ---------------- ход игры ---------------- */
      function speak(s, d) { say = s; sayT = d || 2; }
      function setSt(s, d) { st = s; t = 0; dur = d; }
      function stepTime(r) { return Math.max(0.46, 0.8 - (r - 1) * 0.07); }

      function nextRound() {
        var r = round + 1, len = Math.min(9, r + 2), tr = '';
        if (r === 3 || r >= 5 && Math.random() < 0.55) tr = Math.random() < 0.5 ? 'reverse' : 'skip';
        if (tr === 'reverse') len = Math.max(3, len - 1);
        var s = [], i;
        for (i = 0; i < len; i++) {
          var k;
          do { k = (Math.random() * ITEMS.length) | 0; } while (i > 1 && s[i - 1] === k && s[i - 2] === k);
          s.push(k);
        }
        if (tr === 'skip') {
          var at = (Math.random() * len) | 0;
          s[at] = PEPPER;
          var rest = s.filter(function (v) { return v !== PEPPER; });
          if (rest.length < 2) { s[(at + 1) % len] = 0; s[(at + 2) % len] = 2; }
        }
        var w = tr === 'skip' ? s.filter(function (v) { return v !== PEPPER; }) : (tr === 'reverse' ? s.slice().reverse() : s.slice());
        var it = 2.6 + w.length * 0.95 + (tr ? 1 : 0);
        // на целый раунд времени нет — пора награждать
        if (round > 0 && G.left < 1.4 + len * stepTime(r) + it * 0.75 + 4.5) { finale(); return; }
        round = r; seq = s; want = w; trick = tr; inputT = it; shown = -1; revealed = 0;
        G.players.forEach(function (p) {
          var d = p.data; d.got = 0; d.failed = false; d.done = false; d.doneAt = 0; d.plan = null; d.emo = null; d.flour = 0; d.armed = false;
        });
        banner = tr === 'reverse' ? 'Внимание: НАОБОРОТ!' : tr === 'skip' ? 'Внимание: ПРОПУСТИ ПЕРЕЦ!' : 'Рецепт №' + r;
        speak(tr === 'reverse' ? 'Повторите задом наперёд!' : tr === 'skip' ? 'Перец не кладём!' : any(SAY.show), 2.4);
        G.sfx(tr ? 'whistle' : 'select', { vol: 0.5 });
        setSt('announce', tr ? 2.1 : 1.1);
      }

      function fail(p) {
        var d = p.data;
        if (d.failed || d.done) return;
        d.failed = true; d.flour = 0.001; d.hearts--; d.lost = 1;
        d.emo = any(OUCH);
        if (p.jelly) { p.jelly.squash(0.8); p.jelly.poke(0, -1, 0.9); }
        G.burst('dust', d.x, d.y - R, { n: 16, power: 1 });
        G.burst('drops', d.x, d.y - R, { color: '#FFFDF6', n: 10, power: 0.8 });
        G.sfx('splat', { vol: 0.5, pitch: 1.3 }); G.buzz(p, 220); G.shake(5);
        shakeChef = 0.5;
      }
      function succeed(p) {
        var d = p.data;
        d.done = true; d.doneAt = t; d.time += t;
        var rank = G.players.filter(function (q) { return q.data.done; }).length;
        var bonus = n > 1 ? (rank === 1 ? 3 : rank === 2 ? 1 : 0) : (t < inputT / 2 ? 3 : 0);
        d.emo = rank === 1 && n > 1 ? 'Первый!' : any(HAPPY);
        if (bonus) G.addScore(p, bonus, d.x, d.y - R - 60);
        if (p.jelly) p.jelly.celebrate();
        G.sfx('ready', { vol: 0.5, pitch: 1 + rank * 0.05 }); G.buzz(p, 60);
      }
      function press(p, k) {
        var d = p.data;
        if (st !== 'input' || p.out || d.failed || d.done) return;
        if (want[d.got] !== k) { fail(p); return; }
        d.got++; d.blink = 0.25;
        p.score++;
        if (p.jelly) p.jelly.poke(k === 0 ? -1 : k === 1 ? 1 : 0, k === 2 ? -1 : k === 3 ? 1 : 0, 0.45);
        G.sfx('blip', { vol: 0.25, pitch: 1 + d.got * 0.06 });
        if (d.got >= want.length) succeed(p);
      }
      // одно отклонение стика — один продукт: порог 0.7, снова только после возврата в центр; диагональ не в счёт
      function readInput(p) {
        var d = p.data, x = p.inp.x || 0, y = p.inp.y || 0, ax = Math.abs(x), ay = Math.abs(y);
        if (ax < OFF && ay < OFF) d.armed = true;
        else if (d.armed && Math.max(ax, ay) >= ON && Math.max(ax, ay) > Math.min(ax, ay) * 1.5) {
          d.armed = false;
          press(p, ax > ay ? (x < 0 ? 0 : 1) : (y < 0 ? 2 : 3));
        }
        if (p.inp.aPressed) press(p, 4);
        if (p.inp.bPressed) press(p, PEPPER);
      }

      function standings() {
        var list = G.players.slice().sort(cmp), out = [];
        list.forEach(function (p) {
          var last = out[out.length - 1];
          if (last && cmp(last[0], p) === 0) last.push(p); else out.push([p]);
        });
        return out;
      }
      // живые впереди выбывших; дальше очки, сердца, кто быстрее повторял
      function cmp(a, b) {
        return (a.out - b.out) || (a.out && b.outAt - a.outAt > 0.5 ? 1 : a.out && a.outAt - b.outAt > 0.5 ? -1 : 0) ||
          (b.data.hearts - a.data.hearts) || (b.score - a.score) || (Math.abs(a.data.time - b.data.time) > 0.05 ? a.data.time - b.data.time : 0);
      }

      function judge() {
        var good = 0, bad = 0;
        G.players.forEach(function (p) {
          if (p.out) return;
          if (!p.data.done) fail(p);
          if (p.data.done) good++; else bad++;
        });
        speak(!good ? any(SAY.none) : bad ? any(SAY.bad) : any(SAY.good), 2.4);
        G.sfx(good ? 'ding' : 'lose', { vol: 0.5 });
      }
      function endRound() {
        G.players.forEach(function (p) {
          if (!p.out && p.data.hearts <= 0) { G.eliminate(p, { fx: false }); p.data.emo = 'Я на раздаче…'; }
        });
        var alive = G.alive().length;
        if (alive === 0 || (n > 1 && alive === 1)) finale();
        else nextRound();
      }
      function finale() {
        if (finished) return;
        finished = true;
        order = standings(); champ = order[0];
        setSt('final', 2.6);
        var names = champ.map(function (p) { return p.name; }).join(' и ');
        banner = n > 1 ? 'Су-шеф дня: ' + names + '!' : 'Рецептов освоено: ' + round;
        speak('Беру в повара!', 3);
        champ.forEach(function (p) { p.data.emo = 'Я шеф!'; p.data.flour = 0; if (p.jelly) p.jelly.celebrate(); });
        G.sfx('win', { vol: 0.7 }); G.shake(6);
      }

      /* ---------------- общий кадр ---------------- */
      function tick(dt) {
        clock += dt; sayT -= dt; pop = Math.max(0, pop - dt * 4); talk = Math.max(0, talk - dt); shakeChef = Math.max(0, shakeChef - dt);
        lid = Math.max(0, lid - dt * 3);
        G.players.forEach(function (p) {
          var d = p.data;
          d.blink = Math.max(0, (d.blink || 0) - dt); d.lost = Math.max(0, (d.lost || 0) - dt * 0.8);
          if (d.flour > 0 && d.flour < 1) d.flour = Math.min(1, d.flour + dt * 5);
          G.place(p, d.x, d.y, { r: R, dt: dt || 1 / 60, facing: d.x < 800 ? 1 : -1 });
          if (p.jelly && p.jelly.lookAt) p.jelly.lookAt(st === 'input' ? null : 800, 300);
        });
      }

      /* ---------------- рисование ---------------- */
      function icon(ctx, k, x, y, s) { ctx.drawImage(icons[k], x - s / 2, y - s / 2, s, s); }
      function badge(ctx, k, x, y, r) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = k === 4 ? '#FF4F79' : k === 5 ? '#FFB627' : '#FFE14D'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
        if (k > 3) { D.text(ctx, ITEMS[k].key, x, y + 1, { size: Math.round(r * 1.15), color: INK }); return; }
        // стрелка рисуется сама — в шрифте она тонкая
        ctx.save(); ctx.translate(x, y); ctx.rotate([Math.PI, 0, -Math.PI / 2, Math.PI / 2][k]); ctx.scale(r / 20, r / 20);
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(1, -12); ctx.lineTo(1, -5); ctx.lineTo(-12, -5); ctx.lineTo(-12, 5); ctx.lineTo(1, 5); ctx.lineTo(1, 12); ctx.closePath();
        ctx.fillStyle = INK; ctx.fill(); ctx.restore();
      }
      function heart(ctx, x, y, s, full) {
        ctx.beginPath(); ctx.moveTo(x, y + s * 0.8);
        ctx.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.7, y - s * 1.1, x, y - s * 0.35);
        ctx.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.8);
        ctx.closePath(); ctx.fillStyle = full ? '#FF4F79' : '#E7D9C4'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      }
      function panel(ctx, x, y, w, h, fill, r) {
        ctx.fillStyle = INK; D.rr(ctx, x + 6, y + 8, w, h, r || 24); ctx.fill();
        ctx.fillStyle = fill; D.rr(ctx, x, y, w, h, r || 24); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      }
      function blob(ctx, x, y, rx, ry, fill, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke(); }

      function chef(ctx) {
        var x = 270 + (shakeChef > 0 ? Math.sin(clock * 60) * 10 * shakeChef : 0), y = 330 + Math.sin(clock * 2.4) * 6;
        var sq = pop * 0.05;
        ctx.save(); ctx.translate(x, y + 110); ctx.scale(1 + sq, 1 - sq); ctx.translate(-x, -y - 110);
        ctx.fillStyle = 'rgba(43,26,61,0.2)'; ctx.beginPath(); ctx.ellipse(x, 462, 170, 20, 0, 0, TAU); ctx.fill();
        // ручки и кастрюля
        blob(ctx, x - 158, y + 10, 30, 20, '#8E9BB8'); blob(ctx, x + 158, y + 10, 30, 20, '#8E9BB8');
        ctx.beginPath(); ctx.moveTo(x - 150, y - 60); ctx.lineTo(x + 150, y - 60); ctx.lineTo(x + 142, y + 90); ctx.quadraticCurveTo(x + 136, y + 128, x + 96, y + 128);
        ctx.lineTo(x - 96, y + 128); ctx.quadraticCurveTo(x - 136, y + 128, x - 142, y + 90); ctx.closePath();
        ctx.fillStyle = '#D7263D'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
        ctx.fillStyle = '#FFF8E7';
        for (var i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x - 110 + i * 44, y + 100, 8, 0, TAU); ctx.fill(); }
        // крышка подпрыгивает, когда говорит
        var up = lid * 34 + (talk > 0 ? Math.abs(Math.sin(clock * 16)) * 8 : 0);
        ctx.save(); ctx.translate(x, y - 66 - up); ctx.rotate(Math.sin(clock * 3) * 0.02 - lid * 0.08);
        blob(ctx, 0, 0, 164, 22, '#B9C4DC');
        // поварской колпак вместо ручки крышки
        blob(ctx, -46, -64, 42, 38, '#FFFFFF'); blob(ctx, 46, -64, 42, 38, '#FFFFFF'); blob(ctx, 0, -80, 52, 46, '#FFFFFF');
        ctx.fillStyle = '#FFFFFF'; D.rr(ctx, -54, -62, 108, 52, 10); ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
        ctx.restore();
        // глаза и брови
        var blink = clock % 3.4 < 0.13;
        for (var s = -1; s <= 1; s += 2) {
          var ex = x + s * 52, ey = y - 6;
          blob(ctx, ex, ey, 30, blink ? 4 : 34, '#FFFFFF');
          if (!blink) { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex + (st === 'input' ? Math.sin(clock * 2) * 12 : 8), ey + 6, 13, 0, TAU); ctx.fill(); }
          ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.strokeStyle = INK;
          var brow = st === 'input' ? s * 8 : -s * 6;
          ctx.beginPath(); ctx.moveTo(ex - 28, ey - 44 + brow); ctx.lineTo(ex + 28, ey - 44 - brow); ctx.stroke();
        }
        // усы из лапши и рот
        blob(ctx, x, y + 70, 30, talk > 0 ? 8 + Math.abs(Math.sin(clock * 18)) * 18 : 6, '#6B1F3A');
        ctx.lineCap = 'round';
        for (s = -1; s <= 1; s += 2) {
          for (var w = 0; w < 2; w++) {
            ctx.beginPath(); ctx.moveTo(x, y + 48 + w * 6);
            ctx.bezierCurveTo(x + s * 45, y + 30 + w * 14, x + s * 70, y + 84 + w * 8, x + s * (112 - w * 12), y + 46 + w * 20 + Math.sin(clock * 5 + w) * 6);
            ctx.lineWidth = 15; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 8; ctx.strokeStyle = '#FFE14D'; ctx.stroke();
          }
        }
        ctx.restore();
        if (sayT > 0) {
          ctx.font = '30px Pangolin, cursive';
          var bw = Math.max(200, ctx.measureText(say).width + 48), bx = clamp(x + 40 - bw / 2, 20, 600 - bw);
          panel(ctx, bx, 478, bw, 56, '#FFFFFF', 20);
          D.text(ctx, say, bx + bw / 2, 507, { size: 30, font: 'hand' });
        }
      }

      function legend(ctx) {
        panel(ctx, 1150, 150, 420, 366, '#FFF8E7');
        D.text(ctx, 'Как готовить', 1360, 182, { size: 26, color: INK });
        for (var k = 0; k < 6; k++) {
          var x = 1175 + (k % 2) * 200, y = 250 + ((k / 2) | 0) * 100;
          var off = k === PEPPER && trick === 'skip' && st !== 'final';
          badge(ctx, k, x + 26, y, 26);
          icon(ctx, k, x + 100, y - 8, 86);
          D.text(ctx, ITEMS[k].name, x + 100, y + 44, { size: 22, font: 'hand', color: INK });
          if (off) { ctx.lineWidth = 12; ctx.strokeStyle = '#D7263D'; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 62, y - 42); ctx.lineTo(x + 140, y + 30); ctx.moveTo(x + 140, y - 42); ctx.lineTo(x + 62, y + 30); ctx.stroke(); }
        }
      }

      function card(ctx) {
        var cx = 800, cy = 320;
        var k = st === 'show' && shown >= 0 && t - shown * step < step * 0.78 ? seq[shown] : (st === 'wait' ? ((clock / 0.9) | 0) % 6 : -1);
        var s = 1 + pop * 0.12;
        ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
        panel(ctx, cx - 180, cy - 170, 360, 340, k >= 0 ? ITEMS[k].col : '#FFF8E7', 34);
        if (k >= 0) {
          icon(ctx, k, cx, cy - 14, 260);
          badge(ctx, k, cx - 132, cy - 122, 36);
          D.text(ctx, ITEMS[k].name, cx, cy + 138, { size: 38, color: INK });
        } else if (st === 'input') {
          D.text(ctx, 'Повторяй!', cx, cy - 70, { size: 52, color: '#D7263D' });
          if (trick) D.text(ctx, trick === 'reverse' ? 'наоборот!' : 'без перца!', cx, cy - 4, { size: 44, font: 'hand', color: INK });
          else D.text(ctx, 'по порядку', cx, cy - 4, { size: 38, font: 'hand', color: INK });
          var left = clamp(1 - t / inputT, 0, 1);
          ctx.fillStyle = '#E7D9C4'; D.rr(ctx, cx - 140, cy + 60, 280, 30, 15); ctx.fill();
          ctx.fillStyle = left < 0.3 ? '#D7263D' : '#2EC4B6'; if (left > 0.02) { D.rr(ctx, cx - 140, cy + 60, Math.max(30, 280 * left), 30, 15); ctx.fill(); }
          ctx.lineWidth = 4; ctx.strokeStyle = INK; D.rr(ctx, cx - 140, cy + 60, 280, 30, 15); ctx.stroke();
        } else if (st === 'announce' && trick) {
          if (trick === 'skip') { icon(ctx, PEPPER, cx, cy - 30, 200); ctx.lineWidth = 22; ctx.strokeStyle = '#D7263D'; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx - 80, cy - 110); ctx.lineTo(cx + 80, cy + 50); ctx.stroke(); }
          else D.text(ctx, '⇄', cx, cy - 30, { size: 180, color: '#D7263D' });
          D.text(ctx, trick === 'skip' ? 'без перца!' : 'наоборот!', cx, cy + 120, { size: 48, color: INK });
        } else if (st === 'announce') {
          D.text(ctx, '№' + round, cx, cy - 20, { size: 120, color: '#D7263D' });
          D.text(ctx, 'смотри и слушай', cx, cy + 100, { size: 34, font: 'hand', color: INK });
        } else if (st === 'final') {
          if (champ && champ[0]) D.portrait(ctx, champ[0].look, cx, cy + 20, 220, clock);
          D.text(ctx, '★ ★ ★', cx, cy - 122, { size: 50, color: '#FFB627', outline: 7, outlineColor: INK });
        } else if (st === 'check') D.text(ctx, 'Проверяем!', cx, cy, { size: 48, color: INK });
        ctx.restore();
      }

      var step = 0.8;
      // ячейки рецепта: во время диктовки и готовки — вопросики, при проверке открываются
      function slots(ctx) {
        if (st === 'wait' || st === 'final' || !seq.length) return;
        var check = st === 'check';
        var list = check ? want : seq, m = list.length, w = Math.min(84, 540 / m), x0 = 800 - (m - 1) * w / 2, y = 536;
        for (var i = 0; i < m; i++) {
          var x = x0 + i * w, open = check && i < revealed, lit = st === 'show' && i <= shown;
          ctx.fillStyle = open ? ITEMS[list[i]].col : lit ? '#FFE14D' : '#FFF8E7';
          D.rr(ctx, x - w / 2 + 5, y - 36, w - 10, 72, 14); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
          if (open) icon(ctx, list[i], x, y, Math.min(70, w - 8));
          else D.text(ctx, st === 'input' ? String(i + 1) : '?', x, y + 2, { size: 28, color: INK });
        }
      }

      return {
        start: function () {
          var gap = Math.min(190, 1440 / Math.max(1, n));
          G.players.forEach(function (p, i) {
            var d = p.data;
            p.score = 0;
            d.x = 800 + (i - (n - 1) / 2) * gap; d.y = 668;
            d.hearts = HEARTS; d.got = 0; d.time = 0; d.failed = d.done = false; d.flour = 0; d.emo = null; d.plan = null; d.blink = 0; d.lost = 0;
            G.place(p, d.x, d.y, { r: R });
          });
        },

        update: function (dt) {
          if (st === 'wait') nextRound();
          tick(dt); t += dt;
          var i, p;
          if (st === 'announce') {
            if (t >= dur) { step = stepTime(round); setSt('show', seq.length * step + 0.25); banner = trick === 'skip' ? 'Без перца!' : trick === 'reverse' ? 'Потом — наоборот!' : 'Запоминай!'; }
          } else if (st === 'show') {
            var at = Math.floor(t / step);
            if (at < seq.length && at > shown) {
              shown = at; pop = 1; talk = step * 0.6; lid = 1;
              var it = ITEMS[seq[at]];
              G.sfx(it.snd, { vol: 0.65, pitch: it.pitch });
            }
            if (t >= dur) {
              setSt('input', inputT); banner = trick === 'skip' ? 'Готовь без перца!' : trick === 'reverse' ? 'Готовь наоборот!' : 'Готовь!';
              speak(any(SAY.input), 1.8); G.sfx('go', { vol: 0.5 });
              G.players.forEach(function (q) { q.data.armed = Math.abs(q.inp.x || 0) < OFF && Math.abs(q.inp.y || 0) < OFF; q.data.plan = null; });
            }
          } else if (st === 'input') {
            var busy = 0;
            for (i = 0; i < G.players.length; i++) {
              p = G.players[i];
              if (p.out) continue;
              readInput(p);
              if (!p.data.done && !p.data.failed) busy++;
            }
            if (!busy || t >= dur) { judge(); setSt('check', 2.6 + want.length * 0.08); banner = 'Рецепт был такой:'; }
          } else if (st === 'check') {
            var rv = Math.min(want.length, Math.floor(t / 0.1) + 1);
            if (rv > revealed) { revealed = rv; G.sfx('tick', { vol: 0.3, pitch: 1 + rv * 0.08 }); }
            if (t >= dur) endRound();
          } else if (st === 'final') {
            confT -= dt;
            if (confT <= 0) {
              confT = 0.3;
              champ.forEach(function (q) { G.burst('confetti', q.data.x, q.data.y - 180, { n: 16 }); });
              G.burst('stars', G.rand(200, 1400), G.rand(150, 500), { n: 8, power: 1 });
              champ.forEach(function (q) { if (q.jelly && !q.jelly.celebrating) q.jelly.celebrate(); });
            }
            if (t >= dur) G.finish(order);
          }
        },

        idle: function (dt) {
          tick(dt);
          if (finished) return;
          // живая заставка: шеф листает продукты
          var k = (clock / 0.9) | 0;
          if (k !== shown) { shown = k; pop = 1; talk = 0.3; lid = 0.6; }
        },

        bot: function (p, dt) {
          var d = p.data, inp = p.inp;
          inp.a = false; inp.b = false;
          if (st !== 'input' || d.failed || d.done) { inp.x = inp.y = 0; return; }
          if (!d.plan) {
            d.plan = { wait: 0.35 + (1 - LV) * 0.5 + Math.random() * 0.5 + (trick ? 0.3 : 0), hold: 0, k: -1 };
            // где именно бот забудет (−1 — нигде): чем длиннее рецепт и слабее бот, тем вероятнее
            d.plan.bad = -1;
            for (var i = d.got; i < want.length; i++) {
              var q = 0.006 + (1 - LV) * 0.04 + Math.max(0, i - 2) * 0.014 * (1.3 - LV) + (trick ? (1 - LV) * 0.04 : 0);
              if (Math.random() < q) { d.plan.bad = i; break; }
            }
          }
          var pl = d.plan;
          if (pl.hold > 0) {
            pl.hold -= dt;
            if (pl.k === 4) inp.a = true; else if (pl.k === PEPPER) inp.b = true;
            return;
          }
          inp.x = inp.y = 0;
          pl.wait -= dt;
          if (pl.wait > 0) return;
          var k = want[d.got];
          if (d.got === pl.bad) k = (k + 1 + ((Math.random() * 5) | 0)) % 6;
          pl.k = k; pl.hold = 0.08;
          pl.wait = 0.24 + (1 - LV) * 0.34 + Math.random() * 0.18;
          if (k === 0) inp.x = -1; else if (k === 1) inp.x = 1; else if (k === 2) inp.y = -1; else if (k === 3) inp.y = 1;
          else if (k === 4) inp.a = true; else inp.b = true;
        },

        timeUp: function () {
          if (st === 'input') judge();
          G.players.forEach(function (p) { if (!p.out && p.data.hearts <= 0) G.eliminate(p, { fx: false }); });
          finished = true;
          G.finish(order || standings());
        },

        draw: function (ctx) {
          ctx.drawImage(bg, 0, 0);
          chef(ctx);
          legend(ctx);
          card(ctx);
          slots(ctx);
          if (banner && st !== 'wait') D.text(ctx, banner, 800, 112, { size: 40, color: trick && st !== 'final' ? '#FF4F79' : '#FFE14D', outline: 9, outlineColor: INK });
          G.players.forEach(function (p) {
            var d = p.data;
            if (d.x == null) return;
            G.drawJelly(ctx, p, { emote: d.emo, name: false });
            if (d.flour > 0) {
              var s = R * 2.3 * (0.6 + 0.4 * d.flour);
              ctx.globalAlpha = p.out ? 0.5 : 1;
              ctx.drawImage(flour, d.x - s / 2, d.y - s / 2 - R * 0.12, s, s);
              ctx.globalAlpha = 1;
            }
            for (var i = 0; i < HEARTS; i++) {
              var full = i < d.hearts, hx = d.x + (i - 1) * 32, hy = 742;
              heart(ctx, hx, hy, 13, full);
              if (!full && i === d.hearts && d.lost > 0) { ctx.globalAlpha = d.lost; heart(ctx, hx, hy - (1 - d.lost) * 70, 17, true); ctx.globalAlpha = 1; }
            }
            D.text(ctx, p.name, d.x, 812, { size: 25, font: 'hand', color: INK, outline: 6, outlineColor: '#FFF8E7' });
            // прогресс точками — что именно нажато, не видно
            if ((st === 'input' || st === 'check') && !p.out) {
              var m = want.length, gp = Math.min(19, 150 / m), x0 = d.x - (m - 1) * gp / 2;
              panel(ctx, x0 - 14, 767, (m - 1) * gp + 28, 24, d.failed ? '#D7263D' : d.done ? '#2EC4B6' : '#FFF8E7', 12);
              for (i = 0; i < m; i++) {
                ctx.beginPath(); ctx.arc(x0 + i * gp, 779, i === d.got - 1 && d.blink > 0 ? 8 : Math.min(6, gp * 0.36), 0, TAU);
                ctx.fillStyle = i < d.got ? INK : '#D9CBB4'; ctx.fill();
              }
            }
          });
        },
        destroy: function () { icons.length = 0; },
      };
    },
  });
})();
