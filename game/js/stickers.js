/* ЖЕЛЕЙКИ — альбом наклеек на телефоне.
   Большой экран после раунда присылает, что было (msg.f), телефон сам считает и хранит наклейки у себя.
   STICKERS.list — все наклейки; .got(id); .count(); .add(msg) → массив новых; .draw(ctx, id, cx, cy, size, open)
   STICKERS.allows(item) — открыта ли вещь гардероба с полем need. */
(function () {
  'use strict';
  var KEY = 'zheleyki-stickers', INK = '#2B1A3D';

  // look — желейка на наклейке, c — цвет наклейки, n — сколько надо (для полоски «3 из 5»), v — сколько уже есть
  var LIST = [
    { id: 'first', name: 'Первая ложка', how: 'Сыграй первый раунд', c: '#FFE14D', look: { flavor: 'strawberry', hat: 'cherry', mouth: 'smile' }, n: 1, v: function (s) { return s.rounds; } },
    { id: 'win', name: 'Вкус победы', how: 'Займи первое место в раунде', c: '#8EDB4F', look: { flavor: 'orange', hat: 'chef', mouth: 'beam', eyes: 'happy' }, n: 1, v: function (s) { return s.wins; } },
    { id: 'row3', name: 'Три ложки подряд', how: 'Выиграй три раунда подряд', c: '#FF8FA8', look: { flavor: 'lemon', hat: 'cowboy', mouth: 'grin', eyes: 'stars' }, n: 3, v: function (s) { return s.rowBest; } },
    { id: 'champ', name: 'Желе-чемпион', how: 'Победи в партии', c: '#FFB627', look: { flavor: 'blueberry', hat: 'crown', mouth: 'beam', eyes: 'stars' }, n: 1, v: function (s) { return s.champ; } },
    { id: 'cup', name: 'Кубок на полке', how: 'Победи в турнире', c: '#7EC8F5', look: { flavor: 'grape', hat: 'crown', mouth: 'grin', eyes: 'happy', acc: 'bowtie' }, n: 1, v: function (s) { return s.cups; } },
    { id: 'gold', name: 'Золотая ложка', how: 'Выиграй золотой раунд', c: '#FFD23F', look: { flavor: 'lemon', hat: 'goldcherry', mouth: 'smile', eyes: 'stars' }, n: 1, v: function (s) { return s.gold; } },
    { id: 'back', name: 'Со дна кастрюли', how: 'Выиграй раунд сразу после последнего места', c: '#2EC4B6', look: { flavor: 'strawberry', hat: 'pot', mouth: 'tongue', eyes: 'wow' }, n: 1, v: function (s) { return s.back; } },
    { id: 'last3', name: 'Стойкий пудинг', how: 'Займи последнее место три раза', c: '#B9A7D6', look: { flavor: 'cola', hat: 'eggshell', mouth: 'wavy', eyes: 'sleepy', acc: 'bandaid' }, n: 3, v: function (s) { return s.lasts; } },
    { id: 'team', name: 'Одной ложкой', how: 'Выиграй командную игру', c: '#A9B4F5', look: { flavor: 'mint', hat: 'cap', mouth: 'beam', eyes: 'hearts' }, n: 1, v: function (s) { return s.team; } },
    { id: 'd3', name: 'Объёмное желе', how: 'Сыграй пять раундов в 3D', c: '#FFB27A', look: { flavor: 'blueberry', hat: 'propeller', mouth: 'o', eyes: 'wow' }, n: 5, v: function (s) { return s.d3; } },
    { id: 'full', name: 'Полный стол', how: 'Сыграй вчетвером или больше, боты не считаются', c: '#FF9FB6', look: { flavor: 'orange', hat: 'umbrella', mouth: 'beam', eyes: 'happy' }, n: 1, v: function (s) { return s.full; } },
    { id: 'g10', name: 'Дегустатор', how: 'Попробуй десять разных игр', c: '#C6E98F', look: { flavor: 'mint', hat: 'cream', mouth: 'tongue', eyes: 'big' }, n: 10, v: games },
    { id: 'g25', name: 'Гурман', how: 'Попробуй двадцать пять разных игр', c: '#8FD9C6', look: { flavor: 'grape', hat: 'chef', mouth: 'smile', eyes: 'sleepy', acc: 'mustache' }, n: 25, v: games },
    { id: 'gall', name: 'Вся книга съедена', how: 'Попробуй все игры из книги', c: '#F2C14E', look: { flavor: 'cola', hat: 'cake', mouth: 'beam', eyes: 'happy', acc: 'bib' }, n: 0, v: games },
    { id: 'r50', name: 'Завсегдатай кухни', how: 'Сыграй пятьдесят раундов', c: '#FFCF9E', look: { flavor: 'orange', hat: 'beanie', mouth: 'smile', eyes: 'happy', acc: 'scarf' }, n: 50, v: function (s) { return s.rounds; } },
    { id: 'w25', name: 'Мастер формочек', how: 'Выиграй двадцать пять раундов', c: '#9BE0F0', look: { flavor: 'strawberry', hat: 'bagel', mouth: 'smile', eyes: 'happy' }, n: 25, v: function (s) { return s.wins; } },
    { id: 'night', name: 'Ночной дожор', how: 'Сыграй раунд после одиннадцати вечера', c: '#8E8BD6', look: { flavor: 'blueberry', hat: 'candle', mouth: 'o', eyes: 'sleepy' }, n: 1, v: function (s) { return s.night; } },
    { id: 'ny', name: 'Новогоднее желе', how: 'Сыграй раунд с 15 декабря по 14 января', c: '#F08A8A', look: { flavor: 'mint', hat: 'santa', mouth: 'beam', eyes: 'happy', acc: 'scarf' }, n: 1, v: function (s) { return s.ny; } },
  ];
  function games(s) { return Object.keys(s.games).length; }

  var ZERO = { rounds: 0, wins: 0, row: 0, rowBest: 0, champ: 0, cups: 0, gold: 0, back: 0, lasts: 0, wasLast: 0, team: 0, d3: 0, full: 0, night: 0, ny: 0, total: 44 };
  var S = load();
  function load() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* пусто или нет хранилища */ }
    o = o && typeof o === 'object' ? o : {};
    var s = { games: {}, got: {}, seen: '' };
    for (var k in ZERO) s[k] = Math.max(0, Math.floor(+o[k]) || 0) || ZERO[k];
    if (o.games && typeof o.games === 'object') for (k in o.games) s.games[k] = 1;
    if (o.got && typeof o.got === 'object') LIST.forEach(function (x) { if (o.got[x.id]) s.got[x.id] = 1; });
    if (typeof o.seen === 'string') s.seen = o.seen;
    return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* наклейки проживут до закрытия страницы */ } }
  function find(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return null; }
  function need(x) { return x.id === 'gall' ? S.total : x.n; }
  function count() { return Object.keys(S.got).length; }

  function add(msg) {
    var f = msg && msg.f;
    if (!f || typeof f !== 'object' || typeof f.k !== 'string' || f.k === S.seen) return [];   // тот же итог после переподключения
    S.seen = f.k.slice(0, 60);
    var of = +msg.of || 1, first = +msg.place === 1 && of > 1;
    if (msg.final) {
      if (first) { if (f.cup) S.cups++; else S.champ++; }
    } else {
      var last = !!f.last;
      S.rounds++;
      if (typeof f.g === 'string') S.games[f.g.slice(0, 24)] = 1;
      if (+f.gn > 0) S.total = Math.min(500, Math.floor(+f.gn));
      if (first) { S.wins++; S.row++; S.rowBest = Math.max(S.rowBest, S.row); if (S.wasLast) S.back++; if (f.team) S.team++; if (f.tw === 'gold') S.gold++; } else S.row = 0;
      if (last) S.lasts++;
      S.wasLast = last ? 1 : 0;
      if (f.d3) S.d3++;
      if (+f.h >= 4) S.full++;
      var d = new Date(), m = d.getMonth(), n = d.getDate();
      if (d.getHours() >= 23 || d.getHours() < 5) S.night++;
      if ((m === 11 && n >= 15) || (m === 0 && n <= 14)) S.ny++;
    }
    var fresh = LIST.filter(function (x) { return !S.got[x.id] && x.v(S) >= need(x); });
    fresh.forEach(function (x) { S.got[x.id] = 1; });
    save();
    return fresh;
  }

  // наклейка: белая высечка, цветной круг, желейка; закрытая — серый кружок со знаком вопроса
  function draw(c, id, cx, cy, size, open) {
    var x = find(id); if (!x) return;
    var r = size * 0.46, i, a;
    c.save(); c.translate(cx, cy);
    c.beginPath();
    for (i = 0; i <= 48; i++) { a = i / 48 * Math.PI * 2; var q = r * (1 + Math.cos(a * 12) * 0.035); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    c.closePath();
    c.fillStyle = open ? '#FFFFFF' : '#EFE6DA'; c.fill();
    c.lineWidth = Math.max(1.5, size * 0.03); c.strokeStyle = open ? INK : 'rgba(43,26,61,0.35)';
    if (!open) c.setLineDash([size * 0.07, size * 0.06]);
    c.stroke(); c.setLineDash([]);
    if (open) {
      c.beginPath(); c.arc(0, 0, r * 0.83, 0, Math.PI * 2); c.fillStyle = x.c; c.fill();
      c.beginPath(); c.arc(0, 0, r * 0.83, 0, Math.PI * 2); c.clip();
      if (window.JELLY && window.WARDROBE) JELLY.drawPortrait(c, WARDROBE.validateLook(Object.assign({ shape: 'dome', acc: 'none', filling: 'none', eyes: 'big' }, x.look)), 0, size * 0.05, size * 0.66, 0.4);
    } else {
      c.fillStyle = 'rgba(43,26,61,0.35)'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = Math.round(size * 0.42) + 'px "Dela Gothic One", sans-serif'; c.fillText('?', 0, size * 0.03);
    }
    c.restore();
  }

  window.STICKERS = {
    list: LIST, count: count, add: add, draw: draw,
    got: function (id) { return !!S.got[id]; },
    progress: function (id) { var x = find(id); return x ? { have: Math.min(need(x), x.v(S)), need: need(x) } : { have: 0, need: 1 }; },
    allows: function (item) { return !item || !item.need || count() >= item.need; },
  };
})();
