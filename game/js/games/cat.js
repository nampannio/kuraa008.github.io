/* Мини-игра «Тише, кот спит!»: риск и жадность. Ночью желейки таскают вкусности из кладовой, добыча делится на всех, кто внутри.
   «А» — уйти с мешком. Шумов четыре вида, каждый ровно по два: первый раз кот шевелится, тот же шум второй раз — просыпается,
   и кто остался, теряет мешок. Чем меньше народу внутри, тем жирнее доля. Пять ночей, последняя — вдвойне. */
ZH.registerGame({
  id: 'cat',
  name: 'Тише, кот спит!',
  goal: 'Таскай вкусности и убегай вовремя! Тот же шум второй раз — кот проснётся и отберёт мешки.',
  controls: 'Одна большая кнопка «Бежать!» — уйти и сохранить мешок',
  pad: { layout: 'tap', a: 'Бежать!', about: 'Добыча делится на тех, кто ещё внутри. Ушёл — мешок твой. Остался, а кот проснулся — мешок пропал.' },
  time: 170, noTimer: true, sets: false, showScores: true,

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2, N = G.players.length;
    const NIGHTS = 5, FLOOR = 765, BEAT = 2.1, SEE = 0.35, MAXSTEP = 12;
    const IN0 = 500, IN1 = 1085, R = N > 6 ? 35 : N > 4 ? 40 : 46, RO = N > 6 ? 30 : 35;
    const NOISE = ['Ложка — дзынь!', 'Крышка — бам!', 'Мышь — пи-и!', 'Банка — хрясь!'];
    const NSND = [['ding', 1.5], ['clunk', 0.7], ['whistle', 1.9], ['bump', 1.4]];
    let night = 0, phase = 'start', pT = 0, step = 0, deck = [], heard = [0, 0, 0, 0], card = null, crumbs = 0;
    let awake = 0, stir = 0, zT = 0, bg = null, fast = 1;
    const zs = [];

    const inside = () => G.players.filter((p) => p.data.in);
    const mult = () => (night === NIGHTS ? 2 : 1);
    const say = (s) => G.status(s);

    // колода ночи: 13 вкусностей (по 1–3 на каждого участника) и восемь шумов; первая находка всегда вкусная
    function newDeck() {
      const t = [];
      for (let i = 0; i < 13; i++) t.push({ v: Math.max(2, Math.round(G.rand(1, 3.3) * N)) * mult(), k: i % 4 });
      const first = t.pop(), rest = t.slice();
      for (let k = 0; k < 4; k++) rest.push({ noise: k }, { noise: k });
      return [first].concat(G.shuffle(rest));
    }
    function beginNight() {
      night++; phase = 'enter'; pT = 0; step = 0; deck = newDeck(); heard = [0, 0, 0, 0]; card = null; crumbs = 0; awake = 0; stir = 0;
      for (const p of G.players) Object.assign(p.data, { in: true, bag: 0, lost: 0, fly: 0, plan: -1, seen: p.inp.aTaps, emote: null, eT: 0 });
      say(night === NIGHTS ? 'Последняя ночь: добыча вдвойне!' : 'Ночь ' + night + ' из ' + NIGHTS);
      G.sfx('whoosh', { vol: 0.35, pitch: 0.7 });
    }
    function draw1() {
      step++; pT = 0; phase = 'beat'; card = deck.shift();
      const list = inside();
      // смотреть на ночь, где остались одни боты, людям незачем — идём быстрее
      fast = G.humans().length && !list.some((p) => !p.bot && !p.offline) ? 1.9 : 1;
      if (card.noise == null) {
        const each = Math.floor(card.v / list.length);
        card.each = each; crumbs += card.v - each * list.length;
        for (const p of list) { p.data.bag += each; if (each) { p.jelly && p.jelly.squash(0.35); G.popup('+' + each, p.data.x + R * 0.78, FLOOR - 34, '#1E9E8F'); } }
        G.sfx('coin', { vol: 0.45, pitch: 0.9 + Math.min(8, step) * 0.05 });
        return;
      }
      heard[card.noise]++;
      const [s, pitch] = NSND[card.noise];
      G.sfx(s, { vol: 0.75, pitch });
      if (heard[card.noise] < 2) { stir = 1; G.shake(3); for (const p of list) G.buzz(p, 60); return; }
      // тот же шум второй раз
      phase = 'wake'; awake = 1;
      say('Кот проснулся!'); G.shake(12); G.sfx('splat', { vol: 0.7, pitch: 0.7 });
      for (const p of list) {
        const d = p.data;
        d.lost = d.bag; d.bag = 0; d.in = false; d.fly = 0.001; d.fx = d.x; G.buzz(p, 220);
        d.emote = 'Ой!'; d.eT = 1.6;
        if (d.lost) { G.popup('−' + d.lost, d.x, FLOOR - R * 3.2, '#FF8FA8'); G.burst('confetti', d.x, FLOOR - R, { n: 12, power: 0.9, colors: ['#F2C27B', '#FFE14D', '#FF8FA8'] }); }
      }
    }
    function leave(p) {
      const d = p.data, got = d.bag + crumbs;
      d.in = false; d.emote = d.bag ? 'Моё!' : null; d.eT = 1;
      if (crumbs) G.popup('и крошки +' + crumbs, d.x, FLOOR - R * 3.9, '#FFF3D6');
      crumbs = 0; d.bag = 0;
      if (got) G.addScore(p, got, d.x, FLOOR - R * 3.1);
      G.sfx('grab', { vol: 0.5, pitch: 1.1 }); G.buzz(p, 90);
      if (p.jelly) p.jelly.celebrate();
    }

    // места: внутри — в ряд, за дверью — в два ряда на свету
    function spot(p) {
      const i = p.data.i;
      if (p.data.in) return { x: N === 1 ? 790 : IN0 + (IN1 - IN0) * i / (N - 1), y: FLOOR, r: R };
      const cols = Math.min(4, N), c = i % cols, row = (i / cols) | 0;
      return { x: 70 + (row ? 36 : 0) + c * 76, y: row ? FLOOR - 96 : FLOOR, r: RO };
    }
    function move(dt) {
      for (const p of G.players) {
        const d = p.data, s = spot(p);
        if (d.eT > 0 && (d.eT -= dt) <= 0) d.emote = null;
        let hop = 0;
        if (d.fly > 0) {             // кот смахнул лапой: дуга к двери
          d.fly = Math.min(1, d.fly + dt / 0.9); d.x = d.fx + (s.x - d.fx) * d.fly; d.y = s.y; hop = Math.sin(d.fly * Math.PI) * 330;
          if (d.fly >= 1) { d.fly = 0; if (p.jelly) p.jelly.squash(0.9); G.sfx('splat', { vol: 0.3 }); }
        } else {
          const dx = s.x - d.x, v = Math.min(Math.abs(dx), dt * 620) * Math.sign(dx);
          d.x += v; d.y += (s.y - d.y) * Math.min(1, dt * 7);
          if (Math.abs(dx) > 6) { d.w += dt * 13; hop = Math.abs(Math.sin(d.w)) * 20; }
          if (d.hop > 0) { hop += Math.sin(Math.PI * (1 - d.hop / 0.4)) * 46; d.hop -= dt; }
        }
        G.place(p, d.x, d.y - R - hop, { r: R, grounded: hop < 2, facing: d.in ? 1 : -1, dt });
      }
      stir = Math.max(0, stir - dt * 0.9);
      zT -= dt;
      if (!awake && zT < 0) { zT = 1.1; zs.push({ t: 0 }); }
      for (const z of zs) z.t += dt / 2.4;
      while (zs.length && zs[0].t >= 1) zs.shift();
    }

    /* ---------- картинки ---------- */
    const ink = (c, fill, lw) => { c.fillStyle = fill; c.fill(); c.lineWidth = lw || 4; c.strokeStyle = INK; c.stroke(); };
    function treat(c, k, x, y, s) {
      c.save(); c.translate(x, y); c.scale(s, s); c.lineJoin = c.lineCap = 'round'; c.beginPath();
      if (k === 0) { c.arc(0, 0, 24, 0, TAU); ink(c, '#E2A45C'); c.fillStyle = '#6B3F22'; for (const [a, b] of [[-9, -8], [8, -10], [2, 5], [-11, 9], [13, 8]]) { c.beginPath(); c.arc(a, b, 4, 0, TAU); c.fill(); } }
      else if (k === 1) { c.moveTo(-27, 16); c.lineTo(-27, 0); c.lineTo(16, -20); c.quadraticCurveTo(27, -12, 27, 0); c.lineTo(27, 16); c.closePath(); ink(c, '#FFD23F'); c.fillStyle = '#E0A51E'; for (const [a, b, r] of [[-12, 8, 5], [6, 4, 4], [17, 10, 3]]) { c.beginPath(); c.arc(a, b, r, 0, TAU); c.fill(); } }
      else if (k === 2) { c.moveTo(-15, 0); c.lineTo(-31, -13); c.lineTo(-31, 13); c.closePath(); c.moveTo(15, 0); c.lineTo(31, -13); c.lineTo(31, 13); c.closePath(); ink(c, '#FF8FA8'); c.beginPath(); c.arc(0, 0, 18, 0, TAU); ink(c, '#FF4F79'); c.beginPath(); c.arc(-5, -6, 5, 0, TAU); c.fillStyle = '#FFF'; c.fill(); }
      else { c.moveTo(-18, 0); c.lineTo(-13, 24); c.lineTo(13, 24); c.lineTo(18, 0); c.closePath(); ink(c, '#8ED1C6'); c.beginPath(); c.moveTo(-23, 2); c.quadraticCurveTo(-25, -17, -8, -17); c.quadraticCurveTo(0, -33, 9, -17); c.quadraticCurveTo(25, -17, 23, 2); c.closePath(); ink(c, '#FFF3E3'); c.beginPath(); c.arc(1, -26, 7, 0, TAU); ink(c, '#D7263D', 3); }
      c.restore();
    }
    function noise(c, k, x, y, s) {
      c.save(); c.translate(x, y); c.scale(s, s); c.lineJoin = c.lineCap = 'round'; c.beginPath();
      if (k === 0) { c.rotate(0.6); D.rr(c, -4, -6, 8, 34, 4); ink(c, '#C9CFDD'); c.beginPath(); c.ellipse(0, -17, 11, 15, 0, 0, TAU); ink(c, '#E6E9F2'); }
      else if (k === 1) { c.arc(0, 10, 26, Math.PI, 0); c.closePath(); ink(c, '#7FB7E8'); D.rr(c, -31, 8, 62, 9, 4); ink(c, '#A9D0F2'); c.beginPath(); c.arc(0, -20, 6, 0, TAU); ink(c, '#D7263D'); }
      else if (k === 2) { c.moveTo(20, 12); c.quadraticCurveTo(36, 14, 30, -6); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); c.beginPath(); c.moveTo(-28, 12); c.quadraticCurveTo(-12, -20, 10, -14); c.quadraticCurveTo(26, -8, 22, 14); c.closePath(); ink(c, '#B9B3C9'); c.beginPath(); c.arc(-3, -15, 9, 0, TAU); ink(c, '#F3B7C4'); c.fillStyle = INK; c.beginPath(); c.arc(-14, 2, 3, 0, TAU); c.fill(); }
      else { D.rr(c, -18, -14, 36, 38, 8); ink(c, '#F0435C'); D.rr(c, -21, -25, 42, 12, 4); ink(c, '#FFF3E3'); c.beginPath(); c.moveTo(3, -13); c.lineTo(-5, 2); c.lineTo(5, 8); c.lineTo(-3, 23); c.lineWidth = 4; c.strokeStyle = '#FFF'; c.stroke(); }
      c.restore();
    }
    function sack(c, x, y, n, s) {
      c.save(); c.translate(x, y); c.scale(s, s); c.lineJoin = 'round';
      c.beginPath(); c.moveTo(-9, -19); c.quadraticCurveTo(-30, 2, -20, 19); c.quadraticCurveTo(0, 26, 20, 19); c.quadraticCurveTo(30, 2, 9, -19); c.lineTo(14, -28); c.lineTo(-14, -28); c.closePath(); ink(c, '#F2D3A0', 3.5);
      c.beginPath(); c.moveTo(-11, -18); c.lineTo(11, -18); c.lineWidth = 5; c.strokeStyle = '#D7263D'; c.stroke();
      D.text(c, String(n), 0, 4, { size: n > 99 ? 20 : 25, color: INK }); c.restore();
    }
    function room(c) {
      // ночная кладовая; слева дверь и светлый коридор
      c.fillStyle = '#35305E'; c.fillRect(0, 0, 1600, 900);
      c.fillStyle = '#3D386B'; for (let x = 430; x < 1600; x += 92) c.fillRect(x, 0, 46, FLOOR);
      c.fillStyle = '#FFE3A6'; c.fillRect(0, 0, 400, 900); c.fillStyle = '#FFD98C'; for (let x = 0; x < 400; x += 80) c.fillRect(x, 0, 40, FLOOR);
      // окно с луной
      D.rr(c, 1275, 120, 240, 220, 14); ink(c, '#1F2350', 6); c.beginPath(); c.arc(1420, 205, 42, 0, TAU); c.fillStyle = '#FFF3C4'; c.fill(); c.beginPath(); c.arc(1402, 194, 36, 0, TAU); c.fillStyle = '#1F2350'; c.fill();
      c.fillStyle = '#FFF3C4'; for (const [x, y] of [[1310, 160], [1345, 290], [1470, 300], [1318, 235]]) { c.beginPath(); c.arc(x, y, 3.5, 0, TAU); c.fill(); }
      c.beginPath(); c.moveTo(1395, 120); c.lineTo(1395, 340); c.moveTo(1275, 232); c.lineTo(1515, 232); c.lineWidth = 7; c.strokeStyle = '#8A6B52'; c.stroke(); D.rr(c, 1275, 120, 240, 220, 14); c.lineWidth = 6; c.strokeStyle = INK; c.stroke();
      // полки с запасами
      for (const [y, a] of [[520, 0], [640, 2]]) {
        for (let i = 0; i < 6; i++) { const x = 500 + i * 108, k = (i + a) % 4; if (k === 3) { D.rr(c, x - 24, y - 62, 48, 62, 9); ink(c, ['#B5577A', '#5E8C77', '#B98545'][i % 3]); D.rr(c, x - 27, y - 74, 54, 15, 5); ink(c, '#CFC3DC'); } else treat(c, k, x, y - 25, 0.95); }
        c.fillStyle = 'rgba(40,34,84,0.45)'; c.fillRect(450, y - 82, 670, 80); D.slab(c, 450, y, 670, 20, '#7C5A7E', 8);
      }
      // пол и косяк
      c.fillStyle = '#574A82'; c.fillRect(400, FLOOR, 1200, 140); c.fillStyle = '#E8B36B'; c.fillRect(0, FLOOR, 400, 140);
      c.beginPath(); c.moveTo(0, FLOOR); c.lineTo(1600, FLOOR); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
      c.beginPath(); c.moveTo(430, FLOOR + 2); c.lineTo(640, 898); c.lineTo(430, 898); c.closePath(); c.fillStyle = 'rgba(255,227,166,0.25)'; c.fill();
      c.fillStyle = '#C98B55'; c.fillRect(392, 0, 40, FLOOR); c.lineWidth = 5; c.strokeRect(392, -6, 40, FLOOR + 6);
      D.rr(c, 90, 250, 220, 160, 10); ink(c, '#B97A45', 5); D.rr(c, 108, 268, 184, 124, 6); ink(c, '#BFE6EC', 4);
      c.beginPath(); c.moveTo(238, 330); c.lineTo(272, 306); c.lineTo(272, 354); c.closePath(); ink(c, '#FF8A3D', 4); c.beginPath(); c.ellipse(190, 330, 54, 29, 0, 0, TAU); ink(c, '#FF8A3D', 4); c.beginPath(); c.arc(160, 323, 5, 0, TAU); c.fillStyle = INK; c.fill();
      c.beginPath(); c.moveTo(150, 250); c.lineTo(200, 205); c.lineTo(250, 250); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
      // ступенька для второго ряда
      if (N > 4) D.slab(c, 20, FLOOR - 96, 360, 22, '#D9A066', 8);
    }
    function drawCat(c, t) {
      const tens = heard.filter(Boolean).length, br = Math.sin(t * 1.9) * (awake ? 0 : 5), up = awake ? D_ease(Math.min(1, pT * 4)) : 0, sh = stir > 0.5 ? Math.sin(t * 50) * 4 : 0;
      c.save(); c.translate(1355 + sh, FLOOR); c.lineJoin = c.lineCap = 'round';
      c.beginPath(); c.ellipse(0, -14, 222, 36, 0, 0, TAU); ink(c, '#B5577A', 5);
      c.beginPath(); c.moveTo(150, -50); c.quadraticCurveTo(232, -40 - stir * 90, 205, -112 - stir * 60 - up * 120); c.lineWidth = 40; c.strokeStyle = INK; c.stroke(); c.lineWidth = 31; c.strokeStyle = '#E8934A'; c.stroke();
      c.beginPath(); c.ellipse(22, -98 - up * 45, 168, 92 + br + up * 50, 0, 0, TAU); ink(c, '#F2A65A', 5);
      c.lineWidth = 11; c.strokeStyle = '#D67F35'; for (const x of [40, 82, 122]) { c.beginPath(); c.moveTo(x, -182 - up * 88 - br + (x - 40) * 0.22); c.lineTo(x + 7, -146 - up * 70); c.stroke(); }
      // голова: спит на лапах; каждый новый шум приподнимает уши, одно веко дрожит
      c.translate(-98, -88 - up * 150 - stir * 12); c.rotate(-0.08 * (1 - up) + stir * 0.05);
      for (const s of [-1, 1]) { const e = tens * 5 + up * 14; c.beginPath(); c.moveTo(s * 74, -22); c.lineTo(s * (66 + (1 - up) * 12), -82 - e); c.lineTo(s * 18, -62); c.closePath(); ink(c, '#F2A65A', 5); c.beginPath(); c.moveTo(s * 60, -42); c.lineTo(s * 60, -68 - e * 0.7); c.lineTo(s * 36, -56); c.closePath(); c.fillStyle = '#FFC9B0'; c.fill(); }
      c.beginPath(); c.ellipse(0, 0, 88, 70, 0, 0, TAU); ink(c, '#F2A65A', 5);
      c.beginPath(); c.ellipse(0, 26, 42, 27, 0, 0, TAU); c.fillStyle = '#FFF0DC'; c.fill();
      for (const s of [-1, 1]) {
        if (awake) { c.beginPath(); c.arc(s * 36, -12, 21, 0, TAU); ink(c, '#D9F26B', 5); c.beginPath(); c.ellipse(s * 36, -12, 5, 15, 0, 0, TAU); c.fillStyle = INK; c.fill(); }
        else if (stir > 0.25 && s < 0) { c.beginPath(); c.ellipse(s * 36, -8, 17, 9 * Math.min(1, stir * 1.5), 0, 0, TAU); ink(c, '#D9F26B', 5); c.beginPath(); c.arc(s * 36, -8, 5, 0, TAU); c.fillStyle = INK; c.fill(); }
        else { c.beginPath(); c.arc(s * 36, -14, 16, 0.25, Math.PI - 0.25); c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); }
        c.lineWidth = 3.5; c.strokeStyle = INK; for (const a of [-7, 7]) { c.beginPath(); c.moveTo(s * 48, 24 + a * 0.5); c.lineTo(s * 104, 20 + a * 1.9); c.stroke(); }
      }
      c.beginPath(); c.moveTo(-9, 12); c.lineTo(9, 12); c.lineTo(0, 22); c.closePath(); ink(c, '#FF8FA8', 3);
      if (awake) { c.beginPath(); c.ellipse(0, 40, 20, 16, 0, 0, TAU); ink(c, '#8E2440', 4); c.fillStyle = '#FFF'; c.beginPath(); c.moveTo(-13, 29); c.lineTo(-5, 29); c.lineTo(-9, 39); c.moveTo(13, 29); c.lineTo(5, 29); c.lineTo(9, 39); c.fill(); }
      else { c.beginPath(); c.arc(-8, 23, 8, 0.1, Math.PI - 0.3); c.moveTo(16, 24); c.arc(8, 23, 8, 0.3, Math.PI - 0.1); c.lineWidth = 4; c.stroke(); }
      c.restore();
      // лапа смахивает воришек
      if (awake && pT < 0.55) { const k = Math.sin(Math.min(1, pT / 0.55) * Math.PI), x = 1210 - k * 640; c.lineCap = 'round'; c.beginPath(); c.moveTo(1290, FLOOR - 120); c.quadraticCurveTo((1290 + x) / 2, FLOOR - 190, x, FLOOR - 70); c.lineWidth = 62; c.strokeStyle = INK; c.stroke(); c.lineWidth = 52; c.strokeStyle = '#F2A65A'; c.stroke(); c.beginPath(); c.arc(x, FLOOR - 70, 43, 0, TAU); ink(c, '#FFF0DC', 5); c.lineCap = 'butt'; }
      for (const z of zs) { c.globalAlpha = awake ? 0 : Math.sin(z.t * Math.PI); D.text(c, 'Z', 1180 - z.t * 50 + Math.sin(z.t * 7) * 12, FLOOR - 200 - z.t * 130, { size: 26 + z.t * 30, color: '#C9C2F0', outline: 6, outlineColor: INK }); } c.globalAlpha = 1;
    }
    const D_ease = (x) => 1 - (1 - x) * (1 - x);

    return {
      start() {
        G.players.forEach((p, i) => { p.data = { i, x: 0, y: FLOOR, w: i, hop: 0, in: false, bag: 0, lost: 0, fly: 0, plan: -1, seen: p.inp.aTaps, emote: null, eT: 0, nerve: G.rand(0.8, 1.2) }; const s = spot(p); p.data.x = s.x; p.data.y = s.y; });
        move(1 / 60); beginNight();
      },
      idle(dt) { for (const p of G.players) p.data.seen = p.inp.aTaps; move(dt); },
      update(dt) {
        pT += dt * (phase === 'beat' ? fast : 1);
        // ввод: внутри — уйти (когда находка уже видна), снаружи — просто попрыгать. Порядок случайный: крошки — первому
        for (const p of G.shuffle(G.players)) {
          const d = p.data, hit = p.inp.aTaps !== d.seen;
          if (!hit) continue;
          if (d.in && phase === 'beat' && pT < SEE) continue;     // нажал чуть рано — не теряем, сработает, как только откроется
          d.seen = p.inp.aTaps;
          if (d.in) { if (phase === 'beat') leave(p); } else if (!d.fly && d.hop <= 0) d.hop = 0.4;
        }
        if (phase === 'enter') { if (pT > 1.5) { say(''); draw1(); } }
        else if (phase === 'beat') {
          if (!inside().length) { phase = 'over'; pT = 0; say('Все удрали!'); }
          else if (pT >= BEAT) {
            if (step >= MAXSTEP) { for (const p of inside()) leave(p); phase = 'over'; pT = 0; say('Светает! Все удрали'); }
            else draw1();
          }
        } else if (pT > (phase === 'wake' ? 2 : 1.1)) { if (night >= NIGHTS) { G.finish(); return; } beginNight(); }
        move(dt);
      },
      timeUp() { for (const p of inside()) { G.addScore(p, p.data.bag); p.data.bag = 0; } G.finish(); },

      // бот сравнивает: сколько потеряет, если кот проснётся, и сколько ждёт от следующей находки. Слабый считает неточно
      bot(p, dt) {
        const d = p.data;
        p.inp.a = false;
        if (!d.in || phase !== 'beat') return;
        if (d.plan !== step) {
          d.plan = step; d.at = 9;
          const risk = heard.filter((h) => h === 1).length / Math.max(1, deck.length), n = inside().length;
          const gain = 2.15 * N * mult() * deck.filter((q) => q.noise == null).length / Math.max(1, deck.length) / n, lose = (d.bag + crumbs * 0.5) * risk;
          const best = Math.max(...G.players.map((q) => q.score + q.data.bag)), behind = best > 0 ? (best - p.score - d.bag) / best : 0;
          const brave = d.nerve + (night === NIGHTS ? Math.max(0, behind) * 1.4 : 0);
          const blur = Math.exp((1 - G.level) * G.rand(-2.2, 2));
          if (d.bag > 0 && lose * blur > gain * brave || Math.random() < (1 - G.level) * 0.05) d.at = G.rand(SEE + 0.15, BEAT - 0.15);
        }
        if (pT >= d.at) p.inp.a = true;
      },

      draw(ctx) {
        const t = G.time || performance.now() / 1000;
        if (!bg) { bg = document.createElement('canvas'); bg.width = 1600; bg.height = 900; room(bg.getContext('2d')); }
        ctx.drawImage(bg, 0, 0, 1600, 900);
        drawCat(ctx, t);
        // что уже шумело: красное звякнет ещё раз — и кот проснётся
        D.panel(ctx, 560, 138, 470, 104, { r: 18, fill: '#FFF8E7' });
        for (let k = 0; k < 4; k++) {
          const x = 620 + k * 116, h = heard[k], j = h && card && card.noise === k && pT < 0.5 ? Math.sin(pT * 60) * 6 : 0;
          D.rr(ctx, x - 46, 148, 92, 84, 14); ctx.fillStyle = h > 1 ? '#D7263D' : h ? '#FFB3A6' : '#E9E1EE'; ctx.fill(); ctx.lineWidth = h ? 5 : 3; ctx.strokeStyle = h ? '#D7263D' : 'rgba(43,26,61,0.35)'; ctx.stroke();
          ctx.globalAlpha = h ? 1 : 0.4; noise(ctx, k, x + j, 190, 1); ctx.globalAlpha = 1;
          if (h) { ctx.beginPath(); ctx.arc(x + 38, 152, 17, 0, TAU); ctx.fillStyle = '#D7263D'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); D.text(ctx, h > 1 ? '!!' : '!', x + 38, 153, { size: 22, color: '#FFF' }); }
        }
        // находка
        if (card && (phase === 'beat' || phase === 'wake')) {
          const k = Math.min(1, pT / 0.18), s = 0.6 + 0.4 * k + Math.sin(k * Math.PI) * 0.15;
          ctx.save(); ctx.translate(795, 334); ctx.scale(s, s);
          if (card.noise == null) {
            D.panel(ctx, -215, -62, 430, 124, { r: 24, fill: '#FFF3D6' }); treat(ctx, card.k, -150, 0, 1.55);
            D.text(ctx, '×' + card.v, -58, 2, { size: 46, color: INK, align: 'center' });
            D.text(ctx, card.each ? 'каждому +' + card.each : 'на всех не хватит', 95, 2, { size: card.each ? 30 : 22, font: 'hand', color: '#1E7F72' });
          } else {
            const bad = heard[card.noise] > 1;
            D.panel(ctx, -235, -62, 470, 124, { r: 24, fill: bad ? '#D7263D' : '#FFB3A6' }); noise(ctx, card.noise, -172, 0, 1.55);
            D.text(ctx, NOISE[card.noise], 45, -18, { size: 30, color: bad ? '#FFF' : INK });
            D.text(ctx, bad ? 'Второй раз!' : 'Ещё раз — и проснётся', 45, 26, { size: 26, font: 'hand', color: bad ? '#FFF' : '#A31230' });
          }
          ctx.restore();
          if (phase === 'beat' && inside().length) {   // сколько осталось на решение
            const w = 360 * Math.max(0, 1 - pT / BEAT);
            D.rr(ctx, 615, 412, 360, 16, 8); ctx.fillStyle = 'rgba(255,248,231,0.3)'; ctx.fill(); if (w > 8) { D.rr(ctx, 615, 412, w, 16, 8); ctx.fillStyle = w < 110 ? '#FF6B6B' : '#FFE14D'; ctx.fill(); } D.rr(ctx, 615, 412, 360, 16, 8); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
          }
        }
        // крошки у двери достанутся тому, кто уйдёт первым
        if (crumbs) { for (let i = 0; i < Math.min(7, crumbs); i++) treat(ctx, i % 4, 447 + (i % 4) * 17, FLOOR + 22 + ((i / 4) | 0) * 15, 0.38); D.text(ctx, 'первому, кто уйдёт: +' + crumbs, 560, FLOOR + 32, { size: 24, font: 'hand', color: '#FFF3D6', outline: 5, outlineColor: INK, align: 'left' }); }
        const tags = [];
        for (const p of G.players.slice().sort((a, b) => a.data.y - b.data.y)) G.drawJelly(ctx, p, { emote: p.data.emote, tags });
        for (const p of G.players) if (p.data.in && phase !== 'enter') sack(ctx, p.data.x + R * 0.78, FLOOR - 10, p.data.bag, N > 6 ? 0.8 : 0.95);
        if (Jelly.drawTags) Jelly.drawTags(ctx, tags);
      },
    };
  },
});
