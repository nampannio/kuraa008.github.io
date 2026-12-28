/* ЖЕЛЕЙКИ — живая кухня в меню.
   Буквы-ксилофон, тостер, морозилка с жильцами, кот за окном, ягодный дождь и верёвка с фото: кто за столом, а пока никого — чемпионы.
   Всё откликается на клик и само изредка разыгрывает сценки.

   const fun = MENUFUN.create({ world, PROPS, letters, actors, ball, burst, play, wobble, shake, popJar });
   fun.update(dt, live); fun.drawBack(ctx); fun.drawProps(ctx); fun.drawFront(ctx);
   fun.click(p) → true, если попали; fun.over(p) → можно ли тут кликнуть
   fun.note(letter, vol); fun.react(кнопка меню); fun.champion(players) — после вечеринки
*/
(function () {
  'use strict';

  const INK = '#2B1A3D', SHADOW = 'rgba(43,26,61,0.22)', TAU = Math.PI * 2;
  const KEY = 'zheleyki-champs', MAX_PHOTOS = 8;
  // пентатоника: в каком порядке ни прыгай по буквам — звучит складно
  const NOTES = [523, 587, 659, 784, 880, 1047, 1175].map((f) => f / 1568);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function inked(c, fill, lw) { c.fillStyle = fill; c.fill(); c.lineWidth = lw || 3; c.strokeStyle = INK; c.stroke(); }
  function disc(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }
  function bubble(c, text, x, y, k) {
    if (k <= 0) return;
    c.save(); c.translate(x, y); c.scale(k, k);
    c.font = '24px Pangolin, cursive'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + 30;
    rr(c, -w / 2, -42, w, 38, 16); inked(c, '#FFF8E7', 3);
    c.beginPath(); c.moveTo(-8, -6); c.lineTo(0, 8); c.lineTo(9, -6); c.fillStyle = '#FFF8E7'; c.fill(); c.stroke();
    c.fillStyle = INK; c.fillText(text, 0, -22);
    c.restore(); c.textBaseline = 'alphabetic';
  }
  // портрет рисуем один раз в картинку: желейка — это десятки заливок
  function snapshot(look, size) {
    const c = document.createElement('canvas'), k = 2;
    c.width = c.height = Math.ceil(size * 1.9 * k);
    const x = c.getContext('2d');
    x.scale(k, k);
    try { JELLY.drawPortrait(x, look, size * 0.95, size * 1.08, size, 0); } catch (e) {}
    return c;
  }

  function create(env) {
    const { PROPS, letters, actors, burst, play } = env;
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let time = 0, nextScene = 5, lastScene = '';

    /* ---------- буквы-ксилофон ---------- */
    let tune = [], played = [], playedAt = 0;
    function note(L, vol) {
      play('ding', { pitch: NOTES[L.i], vol: vol == null ? 0.5 : vol, jitter: 0 });
    }
    function hitLetter(L, byHand) {
      env.wobble(L, byHand ? 1.1 : 0.7);
      note(L, byHand ? 0.55 : 0.22);
      burst('drops', L.x + L.w / 2, L.y + 8, { color: L.color, n: byHand ? 8 : 4, power: 0.5 });
      if (!byHand) return;
      if (time - playedAt > 3) played = [];
      playedAt = time;
      played.push(L.i);
      if (played.length > 7) played.shift();
      // секрет: сыграл слово по порядку — ягодный дождь
      if (played.length === 7 && played.every((v, i) => v === i)) { played = []; rain(26); play('fanfare', { vol: 0.6 }); say(pick(['Концерт!', 'Браво!', 'Ещё!'])); }
    }
    const TUNES = [[0, 2, 4, 5, 4, 2, 3, 1, 0], [4, 4, 3, 4, 6, 5, 4], [0, 1, 2, 3, 4, 5, 6, 6], [6, 4, 5, 3, 4, 2, 0]];
    function playTune() { const m = pick(TUNES); tune = m.map((i, k) => ({ i, t: time + 0.1 + k * 0.24 })); }

    /* ---------- желейки на столе болеют и отвечают ---------- */
    function demos() { return [...actors.values()].filter((a) => a.demo && !a.grabbed); }
    function say(text, all) {
      const l = demos(); if (!l.length) return;
      (all ? l : [pick(l)]).forEach((a) => { a.emote = text; a.emoteT = 1.5; });
    }
    let reactAt = 0;
    const REACT = {
      lobby: ['Погнали!', 'Наконец-то!', 'Я первый!'],
      cup: ['Кубок мой!', 'На вылет!', 'Разомнёмся!'],
      games: ['Во что сыграем?', 'Хочу драку!', 'Где пирожки?'],
      settings: ['Сделай погромче', 'Крути-крути', 'Мне и так светло'],
      howto: ['Прыгай и толкай!', 'Читай внимательно', 'Я и так знаю'],
    };
    function react(what) {
      if (!REACT[what] || time < reactAt) return;
      reactAt = time + 1.1;
      say(pick(REACT[what]));
      if (what === 'lobby') demos().forEach((a) => { a.inp.jumpPressed = true; a.ai.hold = 0.22; });
    }

    /* ---------- тостер ---------- */
    const T = PROPS.toaster, tst = { shake: 0, arm: 0, lever: 0 }, toasts = [];
    function armToaster() { if (tst.arm > 0) return; tst.arm = 0.9; play('clunk', { vol: 0.5 }); play('sizzle', { vol: 0.25 }); }
    function popToaster() {
      const burnt = Math.random() < 0.2;
      play('ding', { vol: 0.35, pitch: 0.8 }); play('boing', { vol: 0.5, pitch: 0.9 });
      burst('dust', T.x + T.w / 2, T.y, { n: 12, power: 0.9 });
      for (const s of [-1, 1]) toasts.push({ x: T.x + T.w / 2 + s * 30, y: T.y - 10, vx: s * rnd(60, 260), vy: -rnd(1050, 1350), a: 0, va: s * rnd(2, 6), t: 0, burnt, face: Math.random() < 0.7 });
      // кто стоял сверху — тот полетел
      for (const a of actors.values()) {
        const b = a.body;
        if (a.offline || a.grabbed || b.x < T.x - 30 || b.x > T.x + T.w + 30 || b.y < T.y - 110 || b.y > T.y + 10) continue;
        b.vy = -1750; b.vx += rnd(-260, 260); b.grounded = false;
        a.emote = pick(['Ю-ху-у!', 'Горячо!', 'Я тост!']); a.emoteT = 1.4;
        if (a.jelly) a.jelly.squash(0.8);
      }
      if (burnt) say('Сгорело…');
    }

    /* ---------- морозилка ---------- */
    const F = PROPS.fridge, frz = { open: 0, want: 0, hold: 0, pic: null, line: '', peek: false };
    const COLD = ['Б-р-р! Закрой!', 'Тут ужин мой!', 'Я не сплю, я мёрзну', 'Который год?', 'Свет выключи!'];
    function openFreezer(peek) {
      if (frz.want > 0) { if (!peek && frz.peek) { frz.peek = false; frz.want = 1; frz.hold = 3.4; burstCold(); } else if (!peek) { frz.want = 0; play('clunk', { vol: 0.5 }); } return; }
      frz.want = peek ? 0.28 : 1; frz.peek = !!peek; frz.hold = peek ? 2.6 : 3.4;
      frz.pic = window.WARDROBE ? snapshot(WARDROBE.randomLook(), 104) : null;
      frz.line = pick(COLD);
      play('cloth', { vol: 0.4 });
      if (!peek) burstCold();
    }
    function burstCold() { burst('dust', F.x + F.w * 0.6, F.y + 110, { n: 16, power: 0.7 }); play('whoosh', { vol: 0.35, pitch: 0.7 }); }

    /* ---------- кот за окном ---------- */
    const cat = { up: 0, want: 0, hold: 0, x: 752, line: '', lineT: 0, blink: 2, fur: '#F2A65A' };
    function callCat() { cat.x = pick([752, 848]); cat.fur = pick(['#F2A65A', '#8E93A6', '#F4EDE4']); cat.want = 1; cat.hold = rnd(5, 8); }
    function meow() { cat.line = pick(['Мяу!', 'Мур?', 'Рыбки бы…', 'Пусти!']); cat.lineT = 1.3; cat.hold = Math.min(cat.hold, 1.3); play('whistle', { vol: 0.2, pitch: 0.6 }); }

    /* ---------- ягодный дождь ---------- */
    const berries = [];
    function rain(n) { for (let i = 0; i < n; i++) berries.push({ x: rnd(440, 1460), y: -40 - i * 55, vx: rnd(-40, 40), vy: 0, r: rnd(9, 15), c: pick(['#D7263D', '#4D6BFE', '#FF4F79', '#9B5DE5', '#FFB627']), n: 0, dead: 0 }); }

    /* ---------- верёвка с фото: восемь мест, как за столом ----------
       Кто-то зашёл — висят игроки и свободные места. Никого нет — последние чемпионы. */
    const PK = 0.78, R = { x0: 432, x1: 1226, y: 506, sag: 26 }, PW = 116, PH = 138;   // PK — масштаб карточки
    let photos = [], table = false, sig = '', sigT = 0, crowned = [];
    const card = (name, look) => (window.LANG && name && LANG.name(String(name).slice(0, 14)), { name: String(name || '').slice(0, 14), look, pic: snapshot(look, 104), a: 0, va: 0 });
    function load() {
      const old = photos, was = table, seats = [...actors.values()].filter((a) => a.player && a.player.look).sort((a, b) => !!a.offline - !!b.offline).slice(0, MAX_PHOTOS);
      table = seats.length > 0;
      if (table) {
        photos = seats.map((a) => {
          const key = JSON.stringify(a.player.look) + a.name, same = was && old.find((f) => f.key === key);
          return same || Object.assign(card(a.name, a.player.look), { key, va: 6 });
        });
        photos.forEach((f, i) => { f.off = !!seats[i].offline; f.ready = !!seats[i].ready && !f.off; f.king = crowned.includes(f.name); });
      } else {
        let list = [];
        try { list = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
        photos = (Array.isArray(list) ? list : []).filter((p) => p && p.look && typeof p.look === 'object').slice(0, MAX_PHOTOS).map((p) => card(p.name, p.look));
      }
      while (photos.length < MAX_PHOTOS) photos.push({ empty: true, a: 0, va: 0 });
    }
    function watchTable(dt) {
      if ((sigT -= dt) > 0) return;
      sigT = 0.25;
      let q = '';
      for (const a of actors.values()) if (a.player) q += a.name + JSON.stringify(a.player.look) + (a.offline ? 1 : 0) + (a.ready ? 1 : 0) + ';';
      if (q !== sig) { sig = q; load(); }
    }
    function champion(order) {
      const win = (order || []).filter((p) => p.finalPlace === 1);
      if (!win.length) return;
      let list = [];
      try { list = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
      if (!Array.isArray(list)) list = [];
      win.slice(0, 2).forEach((p) => list.unshift({ name: p.name, look: p.look, total: p.total }));
      try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_PHOTOS))); } catch (e) {}
      crowned = win.filter((p) => !p.bot).map((p) => String(p.name).slice(0, 14));
      load();
      photos.forEach((p, i) => { p.va = p.king || (!table && i < win.length) ? 7 : 3; });
    }
    const slotX = (i) => R.x0 + 52 + i * ((R.x1 - R.x0 - 104) / (MAX_PHOTOS - 1));
    const ropeY = (x) => { const k = (x - R.x0) / (R.x1 - R.x0); return R.y + 4 * R.sag * k * (1 - k); };
    load();

    /* ---------- сценки ---------- */
    const SCENES = { tune: playTune, toast: armToaster, cat: callCat, peek: () => openFreezer(true), rain: () => rain(9) };
    function scene() {
      const keys = Object.keys(SCENES).filter((k) => k !== lastScene);
      lastScene = pick(keys); SCENES[lastScene]();
    }

    function update(dt, live) {
      time += dt;
      if (live && !calm && time > nextScene) { nextScene = time + rnd(8, 14); scene(); }
      while (tune.length && tune[0].t <= time) hitLetter(letters[tune.shift().i], false);

      if (tst.arm > 0) { tst.arm -= dt; tst.shake = 1; if (tst.arm <= 0) popToaster(); } else tst.shake = Math.max(0, tst.shake - dt * 3);
      tst.lever += ((tst.arm > 0 ? 1 : 0) - tst.lever) * Math.min(1, dt * 16);
      for (let i = toasts.length - 1; i >= 0; i--) {
        const o = toasts[i];
        o.t += dt; o.vy += 2600 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
        if (o.vy > 0 && o.y > 820 - 24) {
          o.y = 820 - 24;
          if (o.vy > 260) { play('bump', { vol: 0.15, pitch: 1.6 }); burst('dust', o.x, 820, { n: 4, power: 0.3 }); }
          o.vy *= -0.35; o.vx *= 0.6; o.va *= 0.5;
        }
        if (o.t > 4.5) toasts.splice(i, 1);
      }

      if (frz.hold > 0 && (frz.hold -= dt) <= 0) { frz.want = 0; play('clunk', { vol: 0.35 }); }
      frz.open += (frz.want - frz.open) * Math.min(1, dt * 11);

      if (cat.hold > 0 && (cat.hold -= dt) <= 0) cat.want = 0;
      cat.up += (cat.want - cat.up) * Math.min(1, dt * 7);
      cat.lineT = Math.max(0, cat.lineT - dt);
      if ((cat.blink -= dt) < 0) cat.blink = rnd(1.5, 4);

      for (let i = berries.length - 1; i >= 0; i--) {
        const b = berries[i];
        b.vy += 1700 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        const top = b.x > PROPS.board.x && b.x < PROPS.board.x + PROPS.board.w && b.y < PROPS.board.y + 30 ? PROPS.board.y : 820;
        if (b.vy > 0 && b.y > top - b.r) {
          b.y = top - b.r; b.n++;
          if (b.n > 2) { burst('drops', b.x, b.y, { color: b.c, n: 5, power: 0.4 }); if (Math.random() < 0.4) play('plop', { vol: 0.18, pitch: rnd(0.9, 1.5) }); berries.splice(i, 1); continue; }
          b.vy *= -0.45; b.vx += rnd(-60, 60);
        }
      }

      watchTable(dt);
      for (const p of photos) { p.va += (-p.a * 60 - p.va * 1.6) * dt; p.a += p.va * dt; }
    }

    /* ---------- рисование ---------- */
    function drawCat(c) {
      if (cat.up < 0.02) return;
      const X = 644, Y = 58, W = 312, H = 206, my = Y + H * 0.46;
      c.save();
      // видно только через стёкла: кот снаружи, переплёт остаётся поверх
      c.beginPath(); c.rect(X, my + 5, W / 2 - 5, Y + H - my - 6); c.rect(X + W / 2 + 5, my + 5, W / 2 - 5, Y + H - my - 6); c.clip();
      const y = Y + H + 46 - cat.up * 84 + Math.sin(time * 2) * 1.5;
      c.translate(cat.x, y);
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(s * 32, -8); c.lineTo(s * 30, -48); c.lineTo(s * 6, -28); c.closePath(); inked(c, cat.fur, 2.5);
        c.beginPath(); c.moveTo(s * 26, -18); c.lineTo(s * 26, -36); c.lineTo(s * 14, -27); c.closePath(); c.fillStyle = '#FFB7C5'; c.fill();
      }
      c.beginPath(); c.ellipse(0, 0, 38, 32, 0, 0, TAU); inked(c, cat.fur, 2.5);
      c.fillStyle = 'rgba(43,26,61,0.22)';
      for (const dx of [-10, 0, 10]) c.fillRect(dx - 2, -30, 4, 11);
      const tx = env.ball ? clamp((env.ball.body.x - cat.x) / 90, -1, 1) * 4 : 0, shut = cat.blink < 0.12;
      for (const s of [-1, 1]) {
        if (shut) { c.beginPath(); c.moveTo(s * 15 - 7, -4); c.lineTo(s * 15 + 7, -4); c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); continue; }
        disc(c, s * 15, -4, 9); inked(c, '#FFFFFF', 2);
        c.fillStyle = INK; c.beginPath(); c.ellipse(s * 15 + tx, -2, 3.6, 6, 0, 0, TAU); c.fill();
      }
      c.beginPath(); c.moveTo(-4, 8); c.lineTo(4, 8); c.lineTo(0, 13); c.closePath(); c.fillStyle = '#FF6F91'; c.fill();
      c.beginPath(); c.arc(-5, 13, 5, 0, Math.PI); c.arc(5, 13, 5, 0, Math.PI); c.lineWidth = 2.2; c.strokeStyle = INK; c.stroke();
      c.beginPath(); for (const s of [-1, 1]) { c.moveTo(s * 20, 9); c.lineTo(s * 44, 5); c.moveTo(s * 20, 14); c.lineTo(s * 43, 17); } c.lineWidth = 1.5; c.stroke();
      c.restore();
      if (cat.lineT > 0) bubble(c, cat.line, cat.x, y - 48, Math.min(1, cat.lineT * 5));
    }

    /* ---------- игра дня: пока на верёвке никого нет ---------- */
    const DAY = { w: 620, h: 172 }, SIDE = 3;
    // где висит карточка: никого — большая посередине, есть чемпионы — поменьше, справа от трёх последних; за столом люди — нет её
    function dayBox() {
      if (table || !(env.daily && window.ZH && ZH.kit && env.daily())) return null;
      return photos.every((p) => p.empty) ? { x: 520, y: 484, k: 1 } : { x: 752, y: 524, k: 0.76, side: true };
    }
    let dayV = 0;
    function drawDay(c, B) {
      const g = env.daily(), D = ZH.kit.draw, pic = ZH.kit.thumb(g.id), k = B.k * (1 + dayV * 0.02);
      c.save(); c.translate(B.x + DAY.w * B.k / 2, B.y); c.rotate(-0.008 + Math.sin(time * 1.3) * 0.004); c.scale(k, k); c.translate(-DAY.w / 2, 0);
      c.lineWidth = 4; c.strokeStyle = INK;
      for (const rx of [70, DAY.w - 70]) { c.beginPath(); c.moveTo(rx, -18); c.lineTo(rx, 4); c.stroke(); }
      c.fillStyle = SHADOW; rr(c, 8, 9, DAY.w, DAY.h, 18); c.fill();
      rr(c, 0, 0, DAY.w, DAY.h, 18); inked(c, '#FFF8E7', 3.5);
      c.save(); rr(c, 14, 14, 256, 144, 12); c.fillStyle = '#F3E9DC'; c.fill();
      if (pic) { c.clip(); c.drawImage(pic, 14, 14, 256, 144); }
      c.restore(); rr(c, 14, 14, 256, 144, 12); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      rr(c, 286, 16, 132, 30, 15); inked(c, '#FFE14D', 2.5);
      D.text(c, 'Игра дня', 352, 32, { size: 21, font: 'hand', color: INK });
      c.font = '30px "Dela Gothic One", sans-serif';
      const w = c.measureText(g.name).width, fs = Math.min(30, 30 * 316 / w);
      D.text(c, g.name, 286, 73, { size: fs, align: 'left', color: INK });
      D.text(c, g.controls ? (g.dim === '3d' ? '3D-игра' : '2D-игра') : '', 432, 32, { size: 20, font: 'hand', align: 'left', color: '#8B7F96' });
      rr(c, 286, 105 + dayV * 2, 190, 48, 16); c.fillStyle = INK; c.fill();
      rr(c, 286, 99 + dayV * 4, 190, 48, 16); inked(c, '#FF4F79', 3);
      D.text(c, 'Играть', 381, 124 + dayV * 4, { size: 24, color: INK });
      c.restore();
    }

    function drawPhotos(c) {
      const B = dayBox();
      if (B && !B.side) { drawDay(c, B); return; }
      c.beginPath(); c.moveTo(R.x0, R.y); c.quadraticCurveTo((R.x0 + R.x1) / 2, R.y + R.sag * 2, R.x1, R.y);
      c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = '#E2B07A'; c.stroke();
      for (const x of [R.x0, R.x1]) { disc(c, x, R.y, 6); inked(c, '#D9DCE6', 2.5); }
      c.textAlign = 'center';
      photos.forEach((p, i) => {
        if (B && i >= SIDE) return;
        const x = slotX(i);
        c.save();
        c.translate(x, ropeY(x));
        c.rotate(p.a * 0.12 + (i % 2 ? 0.03 : -0.035));
        c.scale(PK, PK);
        if (p.off) c.globalAlpha = 0.5;
        c.fillStyle = SHADOW; rr(c, -PW / 2 + 6, 12, PW, PH, 5); c.fill();
        rr(c, -PW / 2, 6, PW, PH, 5); inked(c, '#FFFFFF', 2.5);
        rr(c, -PW / 2 + 9, 15, PW - 18, 90, 3);
        if (p.empty) {
          c.fillStyle = '#F3E9DC'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(43,26,61,0.3)'; c.setLineDash([7, 6]); c.stroke(); c.setLineDash([]);
          c.fillStyle = 'rgba(43,26,61,0.35)'; c.font = '44px "Dela Gothic One", sans-serif'; c.fillText('?', 0, 77);
          c.fillStyle = '#8B7F96'; c.font = '21px Pangolin, cursive'; c.fillText(table ? 'свободно' : 'ждём', 0, 131);
        } else {
          c.fillStyle = ['#FFD9E2', '#D6E8FF', '#FFF0B8', '#DDF3C8', '#E9DBFA'][i % 5]; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
          c.save(); rr(c, -PW / 2 + 9, 15, PW - 18, 90, 3); c.clip(); c.drawImage(p.pic, -99, 66 - 112, 198, 198); c.restore();
          c.fillStyle = INK; c.font = '23px Pangolin, cursive'; c.fillText(p.name.length > 11 ? p.name.slice(0, 10) + '…' : p.name, 0, 132, PW - 12);
        }
        // прищепка
        rr(c, -6, -9, 12, 30, 3); inked(c, p.ready ? '#8EDB4F' : !table && i === 0 && !p.empty ? '#FFE14D' : '#E2B07A', 2.5);
        if (p.king) {   // победитель прошлой партии
          c.translate(PW / 2 - 10, 12); c.rotate(0.3);
          c.beginPath(); c.moveTo(-20, 10); c.lineTo(-23, -14); c.lineTo(-10, -3); c.lineTo(0, -19); c.lineTo(10, -3); c.lineTo(23, -14); c.lineTo(20, 10); c.closePath(); inked(c, '#FFD23F', 2.5);
        }
        c.restore();
      });
      // бирка на верёвке: что здесь висит
      const n = photos.filter((p) => !p.empty && !p.off).length, text = table ? 'За столом ' + n + ' из ' + MAX_PHOTOS : n ? 'Чемпионы' : 'Здесь будут чемпионы';
      if (B) drawDay(c, B);
      c.save(); c.translate(B ? slotX(1) : (R.x0 + R.x1) / 2, B ? 486 : 489); c.rotate(-0.012);
      c.font = '22px Pangolin, cursive'; c.textBaseline = 'middle';
      const w = c.measureText(text).width + 30;
      c.fillStyle = SHADOW; rr(c, -w / 2 + 4, -11, w, 31, 6); c.fill();
      rr(c, -w / 2, -16, w, 31, 6); inked(c, '#FFE9A8', 2.5);
      c.fillStyle = INK; c.fillText(text, 0, 0); c.restore();
    }

    function drawToaster(c) {
      const k = tst.shake, dx = k ? Math.sin(time * 70) * 3 * k : 0, x = T.x + dx, y = T.y;
      for (const o of toasts) drawToast(c, o);
      if (tst.arm <= 0 && !toasts.length) { c.fillStyle = '#E2A45F'; for (const s of [-1, 1]) { rr(c, x + T.w / 2 + s * 30 - 24, y - 9, 48, 20, [9, 9, 0, 0]); inked(c, '#E9B46F', 2.5); } }
      c.fillStyle = SHADOW; rr(c, x + 9, y + 9, T.w, T.h - 6, [30, 30, 12, 12]); c.fill();
      c.fillStyle = INK; c.fillRect(x + 20, y + T.h - 8, 22, 8); c.fillRect(x + T.w - 42, y + T.h - 8, 22, 8);
      rr(c, x, y, T.w, T.h - 6, [30, 30, 12, 12]); inked(c, '#7FD6C2');
      rr(c, x + 14, y + 6, T.w - 28, 9, 5); c.fillStyle = INK; c.fill();
      // мордочка: перед выстрелом зажмуривается
      c.lineCap = 'round'; c.lineWidth = 4; c.strokeStyle = INK;
      for (const s of [-1, 1]) {
        const ex = x + T.w / 2 + s * 22, ey = y + 44;
        if (tst.arm > 0) { c.beginPath(); c.moveTo(ex - 6 * s, ey - 6); c.lineTo(ex + 5 * s, ey); c.lineTo(ex - 6 * s, ey + 6); c.stroke(); } else { disc(c, ex, ey, 5.5); c.fillStyle = INK; c.fill(); }
      }
      c.beginPath(); if (tst.arm > 0) { c.moveTo(x + T.w / 2 - 10, y + 64); c.lineTo(x + T.w / 2 + 10, y + 64); } else c.arc(x + T.w / 2, y + 54, 9, 0.2, Math.PI - 0.2); c.stroke();
      c.lineCap = 'butt';
      rr(c, x + T.w - 4, y + 26 + tst.lever * 28, 20, 14, 5); inked(c, '#FF4F79', 2.5);
      c.fillStyle = 'rgba(255,255,255,0.75)'; rr(c, x + 13, y + 26, 8, 30, 4); c.fill();
    }
    function drawToast(c, o) {
      c.save(); c.globalAlpha = clamp((4.5 - o.t) * 2, 0, 1);
      c.translate(o.x, o.y); c.rotate(o.a);
      rr(c, -25, -25, 50, 50, [18, 18, 8, 8]); inked(c, o.burnt ? '#5A4038' : '#E9B46F', 3);
      rr(c, -17, -16, 34, 33, [12, 12, 4, 4]); c.fillStyle = o.burnt ? '#4A332D' : '#FBE3B4'; c.fill();
      if (o.face) { c.fillStyle = o.burnt ? '#FFFFFF' : INK; disc(c, -7, -2, 3); c.fill(); disc(c, 7, -2, 3); c.fill(); disc(c, 0, 7, 3.4); c.fill(); }
      c.restore();
    }

    function drawFreezer(c) {
      const k = frz.open;
      if (k < 0.02) return;
      const x = F.x + 3, y = F.y + 3, w = F.w - 6, h = 123, r = [31, 31, 0, 0];
      c.save();
      rr(c, x, y, w, h, r); c.fillStyle = '#A9D8EE'; c.fill();
      c.save(); rr(c, x, y, w, h, r); c.clip();
      c.fillStyle = '#E6F6FC'; c.fillRect(x + 16, y + 14, w - 32, h - 26);
      c.fillStyle = '#FFFFFF'; for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(x + 30 + i * 52, y + h - 8, 34, 13, 0, 0, TAU); c.fill(); }
      // жилец в кубике льда
      const jx = x + w * 0.66, jy = y + 66, sh = Math.sin(time * 46) * 1.6;
      if (frz.pic) c.drawImage(frz.pic, jx - 99 + sh, jy - 108, 198, 198);
      rr(c, jx - 50 + sh, jy - 48, 100, 96, 14); c.fillStyle = 'rgba(160,215,240,0.45)'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(jx - 34 + sh, jy - 14); c.lineTo(jx - 14 + sh, jy - 34); c.stroke(); c.lineCap = 'butt';
      c.restore();
      // дверца поворачивается на левых петлях
      const dw = w * (1 - 0.86 * k), sk = k * 0.12;
      c.beginPath(); c.moveTo(x, y + 14); c.lineTo(x + dw, y + 4 - sk * 60); c.lineTo(x + dw, y + h + sk * 60); c.lineTo(x, y + h); c.closePath();
      inked(c, '#CFE8F7');
      rr(c, x + dw - 6 - 21 * (1 - k), y + 31, 12, 64, 6); inked(c, '#F4F1F8');
      c.restore();
      if (!frz.peek && k > 0.6) bubble(c, frz.line, F.x + F.w * 0.66, F.y - 2, clamp((k - 0.6) * 4, 0, 1));
    }

    function drawBerry(c, b) {
      disc(c, b.x, b.y, b.r); inked(c, b.c, 2.5);
      c.fillStyle = 'rgba(255,255,255,0.8)'; disc(c, b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.26); c.fill();
    }

    /* ---------- мышка ---------- */
    const inBox = (p, x, y, w, h) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
    function target(p) {
      const L = letters.find((l) => l.landed && inBox(p, l.x, l.y, l.w, l.h));
      if (L) return { go: () => hitLetter(L, true) };
      if (inBox(p, T.x - 8, T.y - 14, T.w + 28, T.h + 14)) return { go: armToaster };
      const j = PROPS.jar;
      if (inBox(p, j.x - 8, j.y - 6, j.w + 16, j.h)) return { go: env.popJar };
      if (inBox(p, F.x, F.y, F.w, 126)) return { go: () => openFreezer(false) };
      if (cat.up > 0.5 && Math.abs(p.x - cat.x) < 42 && p.y > 170 && p.y < 268) return { go: meow };
      if (inBox(p, 644, 58, 312, 206)) return { go: () => { if (!cat.want) callCat(); } };
      const B = dayBox();
      if (B && inBox(p, B.x, B.y, DAY.w * B.k, DAY.h * B.k)) return { day: true, go: env.playDaily };
      if (B && !B.side) return null;
      const i = photos.findIndex((f, n) => { if (B && n >= SIDE) return false; const x = slotX(n), y = ropeY(x); return inBox(p, x - PW * PK / 2, y, PW * PK, (PH + 6) * PK); });
      if (i >= 0) return { go: () => { const f = photos[i]; f.va += (p.x > slotX(i) ? -1 : 1) * 9; play('cloth', { vol: 0.4 }); if (!f.empty) say(pick(table ? ['Это же ' + f.name + '!', 'Привет, ' + f.name + '!'] : ['Это же ' + f.name + '!', 'Чемпион!', 'Я следующий!'])); } };
      return null;
    }

    return {
      update, note, react, champion,
      click(p) { const t = target(p); if (!t) return false; t.go(); return true; },
      over(p) { const t = target(p); dayV = t && t.day ? 1 : 0; return !!t; },
      drawBack: drawCat,
      drawProps(c) { drawFreezer(c); drawPhotos(c); drawToaster(c); },
      drawFront(c) { for (const b of berries) drawBerry(c, b); },
      scenes: SCENES,   // для проверки
    };
  }

  window.MENUFUN = { create };
})();
