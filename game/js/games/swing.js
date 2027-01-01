/* Мини-игра «Мармеладные лианы»: гонка-раскачка над кухней. Держишь «А» — мармеладная лента цепляется за крючок
   впереди-сверху и желейка качается маятником, отпустил — летит по касательной. Внизу кисель: булькнул — пузырь
   быстро вернёт на крючок. Камера общая: отставшего дальше края пузырь подвозит вперёд, поэтому в кадре все.
   Физика идёт шагами по 1/120 с, трасса собрана из проверенных кусков. */
ZH.registerGame({
  id: 'swing',
  name: 'Мармеладные лианы',
  goal: 'Долети до финиша первым! Держи «А» — лента цепляется за крючок, отпусти на взлёте — и полетишь.',
  controls: 'Держи «А» — качайся, отпусти — лети · джойстик влево-вправо — раскачаться. Не булькни в кисель!',
  pad: { layout: 'run', a: 'Зацепиться' },
  time: 75,
  elimination: false,
  showScores: false,
  maps: [
    { id: 'day', name: 'Над плитой' },
    { id: 'clothes', name: 'Бельевая верёвка' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const clamp = G.clamp, rnd = G.rand;
    const LINE = G.map === 'clothes';
    const R = 38, GRAV = 1500, STEP = 1 / 120, LOW = 40;   // LOW — насколько крючки и ягоды опущены от верхней плашки
    const KISEL = 832, CEIL = 130, REACH = 500, ROPE_MIN = 110, ROPE_MAX = 260;
    const VMAX = 1000, WAIT = 8, ZMIN = 0.75;

    /* ---------- куски трассы ----------
       w — длина; h — крючки [x, y, размах]; p — полки [от, до, высота]; b — ягоды [x, y].
       Соседние крючки не дальше 520, ниже последнего места на ленте всегда есть запас над киселём. */
    const START = [
      { w: 1250, h: [[330, 220], [670, 270], [1000, 220]], b: [[500, 450], [840, 440]] },
      { w: 1200, h: [[250, 260], [600, 210], [940, 260]], b: [[430, 430], [780, 420]] },
      { w: 1350, h: [[240, 240], [560, 240], [880, 240], [1180, 230]], b: [[720, 450], [1030, 450]] },
    ];
    const HIGH = [                                  // редкие высокие крючки
      { w: 1550, h: [[260, 160], [750, 150], [1260, 170]], b: [[500, 360], [560, 340], [1010, 350]] },
      { w: 1500, h: [[240, 190], [720, 140], [1200, 180]], b: [[490, 350], [960, 340], [1020, 360]] },
      { w: 1600, h: [[300, 150], [800, 200], [1310, 150]], b: [[560, 380], [1060, 370]] },
    ];
    const SWAY = [                                  // качающиеся прищепки
      { w: 1500, h: [[260, 220, 90], [700, 230, 110], [1150, 210, 90]], b: [[480, 420], [930, 420]] },
      { w: 1600, h: [[240, 240], [660, 200, 130], [1100, 240], [1420, 210, 80]], b: [[450, 410], [890, 400], [1260, 430]] },
      { w: 1450, h: [[300, 210, 100], [720, 250, 100], [1140, 200, 120]], b: [[510, 430], [930, 430]] },
    ];
    // развилка: низом по полкам — спокойно и медленно, верхом по крючкам — быстро и с ягодами
    const FORK = [
      { w: 2300, h: [[300, 170], [700, 150], [1100, 180], [1500, 150], [1900, 180]], p: [[120, 620, 700], [790, 1330, 700], [1500, 2120, 700]],
        b: [[450, 330], [520, 350], [860, 320], [930, 340], [1260, 340], [1330, 350], [1660, 330], [1730, 340], [1000, 640]] },
      { w: 2300, h: [[280, 190], [690, 160], [1090, 150], [1510, 170], [1920, 160]], p: [[120, 560, 690], [730, 1050, 720], [1220, 1660, 690], [1830, 2140, 720]],
        b: [[450, 340], [520, 330], [850, 320], [920, 320], [1270, 330], [1340, 350], [1690, 330], [1760, 320], [1420, 630]] },
    ];

    const hooks = [], plats = [], berries = [], marks = [];
    let finishX = 0;
    function addChunk(c, x) {
      for (const h of c.h || []) hooks.push({ x: x + h[0], x0: x + h[0], y: h[1] + LOW, y0: h[1] + LOW, amp: h[2] || 0, ph: rnd(0, TAU), vx: 0, vy: 0, kind: hooks.length % 3 });
      for (const s of c.p || []) plats.push({ x0: x + s[0], x1: x + s[1], y: s[2], kind: 'low' });
      for (const b of c.b || []) berries.push({ x: x + b[0], y: b[1] < 550 ? b[1] + LOW : b[1], got: 0, ph: rnd(0, TAU) });
    }
    function build() {
      let x = 0;
      plats.push({ x0: -320, x1: 430, y: 610, kind: 'rest' });
      x = 330;
      const take = (list, n) => G.shuffle(list).slice(0, n);
      const put = (list) => { for (const c of list) { addChunk(c, x); x += c.w; } };
      const rest = (name) => {                        // полка-передышка между участками, с табличкой
        plats.push({ x0: x + 40, x1: x + 420, y: 640, kind: 'rest' });
        hooks.push({ x: x + 250, x0: x + 250, y: 300, y0: 300, amp: 0, ph: 0, vx: 0, vy: 0, kind: 0 });
        if (name) marks.push({ x: x + 110, y: 640, name });
        x += 460;
      };
      put(take(START, 3));
      rest(LINE ? 'Качели!' : 'Высоко!');
      put(take(LINE ? SWAY : HIGH, 3));
      rest('Развилка');
      put(take(FORK, 2));
      rest(LINE ? 'Ещё качели' : 'Последний рывок');
      put(take(LINE ? SWAY : HIGH, 2));
      put(take(START, 1));
      finishX = x + 80;
      plats.push({ x0: finishX - 60, x1: finishX + 900, y: 650, kind: 'finish' });
      hooks.sort((a, b) => a.x0 - b.x0);
    }

    /* ---------- камера ---------- */
    let camX = -260, zoom = 1, clock = 0, acc = 0, firstAt = -1, ended = false, donen = 0, bubSaid = 0, bumpSfx = 0;
    const sx = (x) => (x - camX) * zoom, sy = (y) => 900 - (900 - y) * zoom;
    const say = (t, x, y, c) => G.popup(t, clamp(sx(x), 210, 1390), clamp(sy(y), 180, 780), c);
    const list = () => G.players;

    function moveCamera(dt) {
      let lo = 1e9, hi = -1e9;
      for (const p of list()) { const d = p.data; if (d.mode === 'bub' && d.carry) continue; lo = Math.min(lo, d.x); hi = Math.max(hi, d.x); }
      if (hi < -1e8) { lo = hi = camX + 600; }
      // есть играющий человек — камера отъезжает раньше и дальше и ждёт его
      const folk = waitX < 1e8, want = clamp(1600 / (hi - lo + (folk ? 900 : 620)), folk ? 0.7 : ZMIN, 1);
      zoom += (want - zoom) * Math.min(1, dt * (want < zoom ? 4 : 1.2));
      const vw = 1600 / zoom;
      // группа по центру; растянулись — лидер уходит к правому краю, а отставшим остаётся место
      let t = (lo + hi) / 2 - vw * 0.46;
      t = clamp(t, hi - vw * 0.84, Math.max(hi - vw * 0.84, lo - 190));
      if (folk) t = Math.max(hi - vw * 0.92, Math.min(t, waitX - 260));
      t = clamp(t, -320, Math.max(-320, finishX + 860 - vw));
      camX += (t - camX) * Math.min(1, dt * 5);
      camX = Math.max(camX, hi - vw + 150);
    }

    // негласная «резинка»: отставшего от середины группы чуть подгоняем, убежавшего чуть придерживаем
    const row = [];
    // живой игрок, который сейчас играет (давно ничего не жал — ждать его не будем)
    const live = (p) => !p.bot && !p.offline;
    const playing = (p) => live(p) && p.data.mode !== 'done' && clock - p.data.pressT < 3.5;
    let waitX = 1e9;                                  // где самый отставший из играющих людей
    function band() {
      waitX = 1e9;
      for (const p of list()) if (playing(p)) waitX = Math.min(waitX, p.data.x);
      row.length = 0;
      for (const p of list()) if (p.data.mode !== 'done' && !(p.data.mode === 'bub' && p.data.carry)) row.push(p.data.x);
      if (!row.length) return;
      row.sort((a, b) => a - b);
      const mid = (row[(row.length - 1) >> 1] + row[row.length >> 1]) / 2;
      for (const p of list()) {
        const d = p.data;
        d.lag = clamp((mid - d.x - 80) / 550, 0, 1);
        d.ahead = clamp((d.x - mid - 180) / 600, 0, 1);
      }
    }

    // на сколько бот готов уйти вперёд от человека, прежде чем покачаться на месте
    const reach = () => 380 + G.level * G.level * 750;

    /* ---------- крючки ---------- */
    function swayHooks() {
      for (const h of hooks) {
        if (!h.amp) continue;
        const a = clock * 2.1 + h.ph, x = h.x0 + Math.sin(a) * h.amp, y = h.y0 - Math.sin(a) * Math.sin(a) * h.amp * 0.18;
        h.vx = Math.cos(a) * 2.1 * h.amp; h.vy = -Math.sin(2 * a) * 2.1 * h.amp * 0.18;
        h.x = x; h.y = y;
      }
    }
    // за какой крючок зацепится лента, если нажать сейчас
    function bestHook(d) {
      let best = null, bc = 1e9;
      for (const h of hooks) {
        const dx = h.x - d.x;
        if (dx < -70) continue;
        if (dx > REACH) { if (h.x0 - d.x > REACH + 140) break; continue; }
        const dy = d.y - h.y;
        if (dy < 40) continue;
        const dist = Math.hypot(dx, dy);
        if (dist > REACH) continue;
        const cost = Math.abs(dx - 170) + Math.abs(dist - 260) * 0.5 + (h === d.skip ? 500 : 0);
        if (cost < bc) { bc = cost; best = h; }
      }
      return best;
    }
    function attach(p, h) {
      const d = p.data;
      const dx = d.x - h.x, dy = d.y - h.y, dist = Math.max(1, Math.hypot(dx, dy));
      d.mode = 'rope'; d.hook = h; d.last = h; d.skip = null; d.len = Math.max(ROPE_MIN, dist); d.ropeT = 0; d.land = null;
      d.goal = clamp(Math.min(dist, ROPE_MAX, 720 - h.y), ROPE_MIN, ROPE_MAX);
      // скорость не гасим, а поворачиваем вдоль дуги вперёд
      let tx = dy / dist, ty = -dx / dist;
      if (tx < 0) { tx = -tx; ty = -ty; }
      const sp = Math.hypot(d.vx, d.vy), vt = d.vx * tx + d.vy * ty;
      const v = clamp(Math.max(vt, sp * 0.8, 360), 0, 780);
      d.vx = tx * v; d.vy = ty * v;
      d.grabs++;
      G.sfx('blip', { vol: p.bot ? 0.05 : 0.25, pitch: 1.1 + Math.random() * 0.3 });
      if (p.jelly) p.jelly.poke(-dx / dist, -dy / dist, 0.45);
    }
    // угол полёта в градусах: 0 — прямо вперёд, больше — вверх
    const angle = (d) => Math.atan2(-d.vy, d.vx) * 180 / Math.PI;
    const sweet = (d) => d.vx > 270 && angle(d) > 14 && angle(d) < 56 && Math.hypot(d.vx, d.vy) > 410;
    function release(p) {
      const d = p.data, good = sweet(d);
      d.mode = 'air'; d.skip = d.hook; d.hook = null; d.auto = false; d.armed = false;
      d.vx *= good ? 1.16 : 1; d.vy *= good ? 1.08 : 1;
      if (d.vx > -60) d.vx = Math.max(d.vx, 330);
      d.vy -= 130;
      // человеку и с плохим отпусканием хватает долететь до следующего крючка
      const poke = live(p) && !good && d.ropeT < 0.55;      // тычок вместо раскачки: долетит, но не обгонит
      if (live(p) && d.x > d.best - 40) {
        d.vx = Math.max(d.vx, d.fora > 0 ? 680 : good ? 700 : poke ? 430 : 540);
        d.vy = Math.min(d.vy, poke ? -340 : -400);
      }
      d.vx = Math.min(d.vx, (good ? (live(p) ? 960 : 880) : poke ? 470 : 720) * (1 + d.lag * 0.22 - d.ahead * 0.14));
      if (d.lag > 0) d.vx += Math.max(0, Math.min(90, d.vx * 0.2)) * d.lag;
      // боты не убегают от отставшего человека (сильные уступают меньше)
      if (p.bot && waitX < 1e8) d.vx *= 1 - clamp((d.x - waitX) / reach(), 0, 1) * (0.32 - G.level * 0.22);
      if (good) {
        d.good++; d.flash = 0.5;
        if (!p.bot) { say('Вовремя!', d.x, d.y - 70, '#E8622A'); G.buzz(p, 50); }
        G.burst('stars', sx(d.x), sy(d.y), { n: 5, power: 0.5 });
      }
      G.sfx('whoosh', { vol: p.bot ? 0.06 : 0.3, pitch: good ? 1.4 : 1 });
    }

    /* ---------- пузырь: вытащить из киселя и подвезти отставшего ---------- */
    function toBubble(p, carry) {
      const d = p.data;
      if (carry) d.carried++;
      // свободное место с наименьшим номером: пузыри не садятся друг на друга
      let seat = 0;
      while (list().some((q) => q !== p && q.data.seat === seat && (q.data.mode === 'bub' || (q.data.auto && q.data.mode === 'rope')))) seat++;
      let h = d.last, pl = null;
      if (carry) {                                    // к середине группы, а не к краю экрана
        const vw = 1600 / zoom;
        let i = 0;
        while (i + 1 < hooks.length && hooks[i + 1].x0 <= camX + vw * (live(p) ? 0.6 : 0.48)) i++;
        const j = i + (seat >> 1);                    // пассажиров много — часть на крючок впереди
        h = hooks[j] && hooks[j].x0 <= camX + vw * 0.76 ? hooks[j] : hooks[i];
        if (d.last && d.last.x0 > h.x0) h = d.last;
      } else if (d.land && (!h || d.land.x1 > h.x0)) pl = d.land;
      if (!h && !pl) pl = plats[0];
      d.mode = 'bub'; d.seat = seat; d.bt = 0; d.bd = carry ? 0.55 : 0.75; d.fx = d.x; d.fy = Math.min(d.y, KISEL - 20);
      d.to = pl ? null : h; d.tp = pl; d.vx = d.vy = 0; d.hook = null; d.armed = false; d.auto = false; d.carry = carry;
      if (carry && clock > bubSaid) { bubSaid = clock + 4; say('Пузырь подвезёт!', Math.max(d.x, camX + 200), d.y + 150, '#2C6E9E'); }
    }
    function bubbleStep(p, dt) {
      const d = p.data;
      d.bt += dt;
      const h = d.to, pl = d.tp, k4 = d.seat % 4;
      // места вразбежку: чётные подальше, нечётные поближе, каждый на своей высоте
      const tx = h ? h.x - 215 + (d.seat % 2) * 130 : clamp(d.fx - d.seat * 90, pl.x0 + 40, pl.x1 - 40);
      const ty = h ? h.y + 70 + k4 * 95 : pl.y - R;
      const k = clamp(d.bt / d.bd, 0, 1), e = k * k * (3 - 2 * k), up = 1 - (1 - k) * (1 - k) * (1 - k);
      d.x = d.fx + (tx - d.fx) * e;
      d.y = d.fy + (ty - d.fy) * up;                  // сначала расходятся по высоте, потом летят
      d.x = Math.max(d.x, camX + (70 + (d.seat % 2) * 100) / zoom);   // и в пузыре не уезжаем за край
      if (k < 1) return;
      G.sfx('pop', { vol: p.bot ? 0.1 : 0.4 });
      G.burst('ring', sx(d.x), sy(d.y), { radius: 80, flat: 1, color: '#FFFFFF' });
      if (live(p)) d.fora = 1.5;
      if (h) {                                        // уже качаемся на крючке с ходом вперёд
        d.mode = 'air'; d.auto = true; d.vx = 420; d.vy = 0;
        attach(p, h);
        if (p.inp.a) d.auto = false;
      } else { d.mode = 'stand'; d.on = pl; d.land = pl; d.last = null; }
    }

    /* ---------- шаг одного желе ---------- */
    function step(p, h) {
      const d = p.data, inp = p.inp, free = !G.frozen && !ended;
      const ix = free ? inp.x : 0;
      if (d.mode === 'bub') return;
      if (d.mode === 'done') {                        // на финишном столе идём на своё место
        d.vy += GRAV * h; d.y += d.vy * h;
        d.x += (d.slot - d.x) * Math.min(1, h * 4);
        if (d.y > 650 - R) { d.y = 650 - R; d.vy = 0; }
        return;
      }
      if (d.mode === 'stand') {
        const s = d.on;
        d.vx += (ix * 290 - d.vx) * Math.min(1, h * 10);
        d.x += d.vx * h; d.y = s.y - R; d.vy = 0;
        if (d.x < s.x0 - 14 || d.x > s.x1 + 14) { d.mode = 'air'; d.armed = free && inp.a; }
        return;
      }
      const py = d.y;
      d.vy += GRAV * h;
      if (d.mode === 'rope') {
        const q = d.hook;
        let dx = d.x - q.x, dy = d.y - q.y, dist = Math.max(1, Math.hypot(dx, dy));
        if (dy > 0 && ix) {                           // подкачка — вдоль дуги
          const tx = dy / dist, ty = -dx / dist;
          d.vx += tx * ix * 520 * h; d.vy += ty * ix * 520 * h;
        }
        if (d.len > d.goal) d.len = Math.max(d.goal, d.len - 420 * h);
        d.x += d.vx * h; d.y += d.vy * h;
        dx = d.x - q.x; dy = d.y - q.y; dist = Math.max(1, Math.hypot(dx, dy));
        if (dist > d.len) {                           // лента натянута: снимаем только скорость от крючка
          const nx = dx / dist, ny = dy / dist;
          d.x = q.x + nx * d.len; d.y = q.y + ny * d.len;
          const out = (d.vx - q.vx) * nx + (d.vy - q.vy) * ny;
          if (out > 0) { d.vx -= nx * out; d.vy -= ny * out; }
        }
        d.vx -= d.vx * 0.06 * h;
        if (live(p) && !d.auto && d.vx > 0) {        // слабая раскачка сама набирает ход
          const v = Math.hypot(d.vx, d.vy);
          if (v > 40 && v < 700) { const k = 1 + (d.fora > 0 ? 900 : 620) * h / v; d.vx *= k; d.vy *= k; }
        }
        d.ropeT += h;
      } else {
        d.vx += ix * (ix * d.vx < 420 ? 320 : 0) * h;
        d.x += d.vx * h; d.y += d.vy * h;
      }
      if (d.vx > 0) d.vx += (d.lag * 230 - d.ahead * d.vx * 0.22) * h;
      const sp = Math.hypot(d.vx, d.vy);
      if (sp > VMAX) { d.vx *= VMAX / sp; d.vy *= VMAX / sp; }
      if (d.y < 210 && d.vy < 0) d.vy += (210 - d.y) * 14 * h;   // у потолка плавно притормаживает, чтобы не прятаться за плашкой
      if (d.y < CEIL) { d.y = CEIL; d.vy = Math.max(0, d.vy); }
      if (d.x < -280) { d.x = -280; d.vx = Math.abs(d.vx) * 0.4; }
      // полки: сверху садимся, снизу пролетаем
      if (d.vy > 0) for (const s of plats) {
        if (d.x < s.x0 - 14 || d.x > s.x1 + 14 || py + R > s.y + 2 || d.y + R < s.y) continue;
        if (d.mode === 'rope') { d.y = s.y - R; d.vy = 0; break; }
        if (d.vy > 500 && p.jelly) p.jelly.squash(clamp(d.vy / 1400, 0.2, 1));
        if (d.vy > 500) G.burst('dust', sx(d.x), sy(s.y), { n: 5, power: 0.5 });
        d.mode = 'stand'; d.on = s; d.land = s; d.y = s.y - R; d.vy = 0; d.skip = null;
        d.vx *= 0.45;
        break;
      }
      if (d.y > KISEL - 6) splash(p);
    }
    function splash(p) {
      const d = p.data;
      d.falls++;
      G.burst('drops', sx(d.x), sy(KISEL), { color: LINE ? '#8E4FA8' : '#D7263D', n: 14, power: 0.9 });
      say(G.pick(['Бульк!', 'Плюх!', 'Ой, кисель!']), d.x, KISEL - 130, '#D7263D');
      G.sfx('slurp', { vol: 0.4 }); G.sfx('splat', { vol: 0.35, pitch: 0.8 }); G.buzz(p, 180); G.shake(4);
      toBubble(p, false);
    }

    // в воздухе желейки смешно пихаются, но не держат друг друга
    function crowd() {
      const ps = list();
      for (let i = 0; i < ps.length; i++) {
        const a = ps[i].data;
        if (a.mode !== 'air' && a.mode !== 'rope') continue;
        for (let j = i + 1; j < ps.length; j++) {
          const b = ps[j].data;
          if (b.mode !== 'air' && b.mode !== 'rope') continue;
          const dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy;
          if (q >= 4 * R * R * 0.8 || q < 0.01) continue;
          const dist = Math.sqrt(q), nx = dx / dist, ny = dy / dist;
          const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (closing <= 40 || a.bumpT > clock || b.bumpT > clock) continue;
          const imp = closing * 0.6 + 90;
          a.vx -= nx * imp; a.vy -= ny * imp; b.vx += nx * imp; b.vy += ny * imp;
          a.bumpT = b.bumpT = clock + 0.35;
          const k = clamp(closing / 700, 0.3, 1);
          if (ps[i].jelly) ps[i].jelly.poke(-nx, -ny, k);
          if (ps[j].jelly) ps[j].jelly.poke(nx, ny, k);
          if (clock > bumpSfx) { bumpSfx = clock + 0.2; G.sfx('bump', { vol: 0.15 + k * 0.3, pitch: 1.3 }); }
          if (closing > 350) {
            G.burst('stars', sx(a.x + dx / 2), sy(a.y + dy / 2), { n: 5, power: 0.6 });
            G.buzz(ps[i], 60); G.buzz(ps[j], 60);
          }
        }
      }
    }

    function eat() {
      for (const b of berries) {
        if (b.got > clock) continue;
        for (const p of list()) {
          const d = p.data;
          if (d.mode === 'bub' || d.mode === 'done') continue;
          if (Math.abs(d.x - b.x) > R + 22 || Math.abs(d.y - b.y) > R + 22) continue;
          b.got = clock + 5;                          // ягода отрастает: отставшим тоже достанется
          p.score++;
          if (d.mode === 'stand') d.vx += 200;
          else { d.vx = Math.min(950, d.vx + (d.vx > -60 ? 190 : 0)); d.vy -= 90; }
          d.flash = 0.6;
          G.sfx('coin', { vol: p.bot ? 0.08 : 0.35, pitch: 1.2 + Math.random() * 0.3 });
          G.burst('stars', sx(b.x), sy(b.y), { n: 5, power: 0.5 });
          if (!p.bot) say('Рывок!', d.x, d.y - 70, '#C2185B');
          break;
        }
      }
    }

    function arrive(p) {
      const d = p.data;
      d.mode = 'done'; d.hook = null; d.place = ++donen; d.slot = finishX + 110 + (d.place - 1) * 88; d.vy = Math.min(d.vy, 0); d.vx = 0;
      say(d.place === 1 ? 'Первый!' : d.place + '-е место', d.x, d.y - 80, '#1E9E8F');
      G.burst('confetti', sx(d.x), sy(d.y - 40), { n: d.place === 1 ? 50 : 20, power: 1 });
      G.sfx(d.place === 1 ? 'fanfare' : 'ready', { vol: 0.45 }); G.buzz(p, 120);
      if (p.jelly) p.jelly.celebrate();
      if (firstAt < 0) firstAt = G.time;
    }
    function result() {
      const key = (p) => p.data.place ? 1e9 - p.data.place * 1000 : p.data.far;
      return list().slice().sort((a, b) => key(b) - key(a));
    }

    /* ---------- боты ---------- */
    function bot(p, dt) {
      const d = p.data, inp = p.inp, LV = G.level;
      inp.y = 0; inp.b = false;
      if (d.x == null || d.mode === 'bub' || d.mode === 'done') { inp.a = false; inp.x = 0; return; }
      d.think -= dt;
      if (d.mode === 'stand') {
        const low = d.on.kind === 'low';
        inp.x = 0;
        if (inp.a) { if (low && d.slowly) inp.a = false; else if (d.think < -0.5) inp.a = false; return; }
        if (d.think > 0) return;
        if (low && d.slowly) {                        // низом: идём пешком и перепрыгиваем щели
          inp.x = 1;
          if (d.x > d.on.x1 - 30) inp.a = true;
          return;
        }
        inp.x = 0.4;
        d.slowly = Math.random() > 0.35 + LV * 0.65;
        inp.a = true; d.think = 0;
        return;
      }
      if (d.mode === 'rope') {
        inp.x = LV > 0.45 && d.vx > 0 ? 1 : 0;
        if (d.auto) {
          inp.a = false;
          if (d.ropeT > 0.05 + (1 - LV) * 0.3) { inp.a = true; d.auto = false; d.hang = 0.15; d.want = 0; }
          return;
        }
        inp.a = true;
        if (d.x - waitX > reach() && d.ropeT < 7) { inp.x = d.vx > 0 ? 1 : 0; d.hang = Math.max(d.hang, 0.02); return; }
        d.hang -= dt;
        if (d.hang > 0) return;
        if (!d.want) d.want = clamp(32 + rnd(-1, 1) * (6 + (1 - LV) * 28), 0, 62);
        // хочет отпустить на нужном взлёте; качнулся слабо или завис — отпускает как есть
        const go = (d.vx > 200 && angle(d) >= d.want) || (d.ropeT > 0.35 && d.vx > 0 && d.vx < 220 && d.vy < 0) || d.ropeT > 2.2;
        if (go) { inp.a = false; d.want = 0; d.think = 0.05 + (1 - LV) * (0.25 + Math.random() * 0.55) + Math.random() * 0.1; d.slowly = false; }
        return;
      }
      // летим: ждём, пока появится крючок, и хватаемся
      inp.x = 1;
      if (inp.a) { if (d.slowly && d.y > 450) inp.a = false; return; }
      if (d.slowly) { if (d.y > 700 && d.vy > 0) { inp.a = true; d.slowly = false; } return; }
      const h = bestHook(d);
      // уже у самого киселя — спохватывается даже рассеянный
      if (d.think > 0 && !(d.y > 660 && d.vy > 0 && Math.random() < dt * (3 + LV * 20))) return;
      if (h && h !== d.skip && (d.vy > -300 + LV * 100 || d.y > 520)) { inp.a = true; d.hang = 0; d.want = 0; }
      else if (d.y > 640 && d.vy > 0 && h) inp.a = true;
    }

    /* ---------- рисование ---------- */
    let K = 0, art = null;
    function canvas(w, h, paint) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(w * K); c.height = Math.ceil(h * K);
      const q = c.getContext('2d');
      q.setTransform(K, 0, 0, K, 0, 0);
      q.lineJoin = 'round'; q.lineCap = 'round';
      paint(q);
      return c;
    }
    function ball(q, x, y, r, fill, lw) { q.beginPath(); q.arc(x, y, r, 0, TAU); q.fillStyle = fill; q.fill(); if (lw) { q.lineWidth = lw; q.strokeStyle = INK; q.stroke(); } }
    function box(q, x, y, w, h, r, fill, lw) { D.rr(q, x, y, w, h, r); q.fillStyle = fill; q.fill(); if (lw) { q.lineWidth = lw; q.strokeStyle = INK; q.stroke(); } }
    function line(q, x0, y0, x1, y1, lw, col) { q.beginPath(); q.moveTo(x0, y0); q.lineTo(x1, y1); q.lineWidth = lw; q.strokeStyle = col || INK; q.stroke(); }

    function buildArt(k) {
      K = k;
      art = {};
      art.wall = canvas(1600, 900, (q) => {
        if (LINE) {                                   // двор за окном: небо, дома, простыни вдалеке
          q.fillStyle = '#BFE6F7'; q.fillRect(0, 0, 1600, 900);
          q.fillStyle = '#FFFFFF';
          for (const c of [[190, 150], [720, 90], [1210, 190]]) for (const o of [[0, 0, 46], [52, -20, 58], [112, 0, 42], [55, 14, 60]]) ball(q, c[0] + o[0], c[1] + o[1], o[2], '#FFFFFF');
          const H = ['#E9B98C', '#D99A9A', '#B9C98A', '#C9B0D8'];
          q.globalAlpha = 0.75;
          for (let i = 0; i < 8; i++) {
            const x = i * 200, h = 260 + ((i * 83) % 190);
            box(q, x + 8, 900 - h, 182, h + 20, 6, H[i % 4], 4);
            line(q, x, 900 - h, x + 198, 900 - h, 12);
            for (let y = 900 - h + 34; y < 760; y += 78) for (let c = 0; c < 2; c++) box(q, x + 34 + c * 78, y, 46, 48, 6, (i + c + y) % 3 ? '#FFF3C4' : '#8FC4DE', 3);
          }
          q.globalAlpha = 1;
        } else {                                      // кухонная стена: плитка, шкафчики, окно
          q.fillStyle = '#FBE7CF'; q.fillRect(0, 0, 1600, 900);
          q.strokeStyle = '#EBCBA6'; q.lineWidth = 4; q.beginPath();
          for (let x = 0; x <= 1600; x += 100) { q.moveTo(x, 0); q.lineTo(x, 900); }
          for (let y = 40; y < 900; y += 100) { q.moveTo(0, y); q.lineTo(1600, y); }
          q.stroke();
          for (let i = 0; i < 16; i += 3) ball(q, i * 100 + 50, 390 + (i % 2) * 200, 20, '#F3B9A0');
          q.globalAlpha = 0.72;
          for (const c of [[60, 2], [1010, 3]]) for (let i = 0; i < c[1]; i++) {
            const x = c[0] + i * 172;
            box(q, x, 560, 166, 380, 10, '#7FBFB4', 4);
            box(q, x + 18, 584, 130, 300, 8, '#9AD2C6', 3);
            ball(q, x + 134, 660, 9, '#FFE9A8', 3);
          }
          box(q, 480, 300, 330, 300, 14, '#FFF8E7', 5);
          box(q, 500, 320, 290, 260, 6, '#BFE6F7', 3);
          ball(q, 570, 390, 34, '#FFE14D', 3);
          line(q, 645, 320, 645, 580, 10); line(q, 500, 450, 790, 450, 10);
          for (let i = 0; i < 3; i++) {
            const x = 860 + i * 44;
            box(q, x, 452 - i % 2 * 20, 38, 68 + i % 2 * 20, 8, ['#F2A52B', '#E5455E', '#7DAA3C'][i], 3);
          }
          box(q, 846, 520, 156, 14, 5, '#C98B55', 3);
          q.globalAlpha = 1;
        }
      });
      // крючки: точка зацепа — в середине кольца (80, 110)
      art.hook = [0, 1, 2].map((kind) => canvas(160, 190, (q) => {
        const x = 80, y = 110;
        if (LINE) {                                   // прищепка на верёвке
          const col = ['#F2A52B', '#2EC4B6', '#E86A9A'][kind];
          box(q, x - 22, y - 60, 19, 74, 8, col, 4);
          box(q, x + 3, y - 60, 19, 74, 8, col, 4);
          box(q, x - 27, y - 34, 54, 14, 7, '#C9CFD8', 3);
        } else if (kind === 0) {                      // половник
          line(q, x, y - 100, x, y + 4, 17); line(q, x, y - 100, x, y + 4, 9, '#C9CFD8');
          q.beginPath(); q.arc(x, y + 20, 32, -0.15, Math.PI + 0.15); q.closePath(); q.fillStyle = '#C9CFD8'; q.fill(); q.lineWidth = 4; q.strokeStyle = INK; q.stroke();
        } else if (kind === 1) {                      // дверная ручка на дощечке
          box(q, x - 30, y - 62, 60, 92, 14, '#C98B55', 4);
          ball(q, x, y - 44, 6, '#8A5A33', 3);
          ball(q, x, y, 26, '#F2C14E', 4);
        } else {                                      // деревянная прищепка
          box(q, x - 22, y - 58, 19, 78, 8, '#E2B07A', 4);
          box(q, x + 3, y - 58, 19, 78, 8, '#E2B07A', 4);
          box(q, x - 27, y - 32, 54, 13, 6, '#C9CFD8', 3);
        }
        q.beginPath(); q.arc(x, y, 14, 0, TAU); q.lineWidth = 11; q.strokeStyle = INK; q.stroke(); q.lineWidth = 5; q.strokeStyle = '#FFE14D'; q.stroke();
      }));
      art.berry = canvas(60, 60, (q) => {
        ball(q, 30, 34, 19, '#E5455E', 4); ball(q, 23, 27, 6, '#FFB3C0');
        q.beginPath(); q.moveTo(30, 16); q.quadraticCurveTo(37, 2, 51, 8); q.quadraticCurveTo(43, 22, 30, 16); q.fillStyle = '#6DBB45'; q.fill(); q.lineWidth = 3; q.strokeStyle = INK; q.stroke();
      });
    }

    function drawRails(ctx, x0, x1) {
      if (LINE) {                                     // верёвки тянутся от прищепки к прищепке и провисают
        ctx.lineCap = 'round';
        let prev = null;
        ctx.beginPath();
        for (const h of hooks) {
          const a = prev || { x: h.x0 - 600, y: h.y0 - 50 };
          if (h.x0 > x0 - 200 && a.x < x1 + 200) { ctx.moveTo(a.x, a.y - 44); ctx.quadraticCurveTo((a.x + h.x) / 2, (a.y + h.y) / 2 - 10, h.x, h.y - 44); }
          prev = h;
        }
        if (prev) { ctx.moveTo(prev.x, prev.y - 44); ctx.lineTo(prev.x + 700, prev.y - 90); }
        ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke();
        ctx.lineWidth = 4; ctx.strokeStyle = '#FFF8E7'; ctx.stroke();
      } else {                                        // крючки висят на цепочках от потолка
        ctx.beginPath();
        for (const h of hooks) {
          if (h.x < x0 - 60 || h.x > x1 + 60) continue;
          ctx.moveTo(h.x, -340); ctx.lineTo(h.x, h.y - 50);
        }
        ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
        ctx.setLineDash([14, 10]); ctx.lineWidth = 3; ctx.strokeStyle = '#C9CFD8'; ctx.stroke(); ctx.setLineDash([]);
      }
    }
    function drawPlats(ctx, x0, x1) {
      for (const s of plats) {
        if (s.x1 < x0 || s.x0 > x1) continue;
        const w = s.x1 - s.x0;
        if (s.kind === 'low') {                       // губки на подставках
          for (const x of [s.x0 + 40, s.x1 - 64]) D.slab(ctx, x, s.y + 20, 24, 220, '#C98B55', 6);
          D.slab(ctx, s.x0, s.y + 14, w, 30, '#6DBB45', 12);
          D.slab(ctx, s.x0, s.y, w, 24, '#FFE14D', 10);
          ctx.fillStyle = '#E0A620';
          ctx.beginPath();
          for (let x = s.x0 + 30; x < s.x1 - 20; x += 60) { ctx.moveTo(x + 7, s.y + 12); ctx.arc(x, s.y + 12, 7, 0, TAU); }
          ctx.fill();
        } else if (s.kind === 'rest') {
          for (const x of [s.x0 + 30, s.x1 - 58]) D.slab(ctx, x, s.y + 20, 28, 260, '#8A5A33', 6);
          D.slab(ctx, s.x0, s.y, w, 30, '#E2B07A', 10);
          ctx.fillStyle = '#FFD99A'; ctx.fillRect(s.x0 + 6, s.y + 4, w - 12, 7);
        } else {                                      // финишный стол с клетчатой скатертью
          D.slab(ctx, s.x0, s.y, w, 300, '#FFFFFF', 14);
          ctx.fillStyle = '#D7263D';
          for (let i = 0; i * 40 < w - 40; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) ctx.fillRect(s.x0 + 4 + i * 40, s.y + 4 + j * 30, 36, 30);
          ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(s.x0, s.y + 66); ctx.lineTo(s.x1, s.y + 66); ctx.stroke();
        }
      }
      for (const m of marks) {
        if (m.x < x0 - 200 || m.x > x1 + 200) continue;
        line(ctx, m.x, m.y - 60, m.x, m.y, 8);
        ctx.font = '26px "Dela Gothic One", sans-serif';
        const w = Math.max(170, ctx.measureText(m.name).width + 40);
        D.panel(ctx, m.x - w / 2, m.y - 108, w, 52, { r: 10, fill: '#FFE9A8', lw: 4, shadow: false });
        D.text(ctx, m.name, m.x, m.y - 81, { size: 26 });
      }
      // финиш: столбы и клетчатая лента
      if (x1 > finishX - 60) {
        for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
          ctx.fillStyle = (i + j) % 2 ? INK : '#FFFFFF';
          ctx.fillRect(finishX - 24 + j * 24, 236 + i * 34, 24, 34);
        }
        ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeRect(finishX - 24, 236, 48, 408);
        D.panel(ctx, finishX - 100, 190, 200, 58, { r: 12, fill: '#FFE14D', lw: 4 });
        D.text(ctx, 'Финиш', finishX, 220, { size: 30 });
      }
    }
    function drawRibbon(ctx, p) {
      const d = p.data, h = d.hook, j = p.jelly;
      const x = j.x, y = j.y, dist = Math.hypot(x - h.x, y - h.y), slack = Math.max(0, d.len - dist);
      const mx = (x + h.x) / 2 + slack * 0.35, my = (y + h.y) / 2 + slack * 0.5;
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.quadraticCurveTo(mx, my, x, y);
      ctx.lineCap = 'round';
      ctx.lineWidth = 17; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = 10; ctx.strokeStyle = p.color; ctx.stroke();
      ctx.setLineDash([2, 22]); ctx.lineWidth = 5; ctx.strokeStyle = '#FFFFFF'; ctx.stroke(); ctx.setLineDash([]);
    }
    // стрелка «отпускай!» — пока взлёт хороший
    function drawGo(ctx, p) {
      const d = p.data, j = p.jelly, v = Math.hypot(d.vx, d.vy), ux = d.vx / v, uy = d.vy / v;
      ctx.save(); ctx.translate(j.x + ux * 76, j.y + uy * 76); ctx.rotate(Math.atan2(uy, ux));
      ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(-4, -24); ctx.lineTo(-4, -10); ctx.lineTo(-24, -10); ctx.lineTo(-24, 10); ctx.lineTo(-4, 10); ctx.lineTo(-4, 24); ctx.closePath();
      ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.restore();
    }
    function drawAim(ctx, p, h) {
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(clock * 2);
      ctx.setLineDash([17, 12]);
      ctx.beginPath(); ctx.arc(0, 0, 35, 0, TAU);
      ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = 6; ctx.strokeStyle = p.color; ctx.stroke();
      ctx.restore();
    }
    function drawKisel(ctx, x0, x1) {
      const wave = (x) => KISEL + Math.sin(x * 0.018 + clock * 3) * 7 + Math.sin(x * 0.041 - clock * 2) * 4;
      ctx.beginPath(); ctx.moveTo(x0, 940);
      for (let x = Math.floor(x0 / 40) * 40; x < x1 + 40; x += 40) ctx.lineTo(x, wave(x));
      ctx.lineTo(x1 + 40, 940); ctx.closePath();
      ctx.fillStyle = LINE ? '#9B5DE5' : '#E5455E'; ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = LINE ? '#C9A4F2' : '#FF8FA3';
      ctx.beginPath();
      for (let x = Math.floor(x0 / 210) * 210; x < x1; x += 210) {
        const r = 9 + Math.sin(clock * 2 + x) * 4;
        ctx.moveTo(x + 60 + r, 866); ctx.arc(x + 60, 866, r, 0, TAU);
        ctx.moveTo(x + 150 + r * 0.6, 884); ctx.arc(x + 150, 884, r * 0.6, 0, TAU);
      }
      ctx.fill();
    }
    // полоса гонки под таймером: кто где
    function drawProgress(ctx) {
      const x0 = 500, x1 = 1100, y = 112;
      D.panel(ctx, x0 - 30, y - 14, x1 - x0 + 60, 28, { r: 14, fill: '#FFF8E7', lw: 3, shadow: false });
      line(ctx, x0, y, x1, y, 5, '#C98B55');
      for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { ctx.fillStyle = (i + j) % 2 ? INK : '#FFFFFF'; ctx.fillRect(x1 + 4 + j * 8, y - 16 + i * 8, 8, 8); }
      const ps = list().slice().sort((a, b) => a.data.far - b.data.far);
      ps.forEach((p) => {
        const d = p.data, x = d.place ? x1 - (d.place - 1) * 30 : x0 + (x1 - x0) * clamp(d.far / finishX, 0, 1);
        ctx.beginPath(); ctx.arc(x, y, p.bot ? 16 : 21, 0, TAU); ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = p.bot ? 3 : 4; ctx.strokeStyle = INK; ctx.stroke();
        D.portrait(ctx, p.look, x, y + 2, p.bot ? 26 : 34, 0);
      });
    }

    function place(p, dt) {
      const d = p.data;
      G.place(p, d.x, d.y, { r: R, dt: dt || 1 / 60, grounded: d.mode === 'stand' || (d.mode === 'done' && d.vy === 0), facing: d.vx < -60 ? -1 : 1 });
    }
    function physics(h) {
      clock += h;
      swayHooks();
      for (const p of list()) step(p, h);
      crowd();
      eat();
    }
    function run(dt) {
      acc = Math.min(0.1, acc + dt);
      while (acc >= STEP - 1e-9) { acc -= STEP; physics(STEP); }
      moveCamera(dt);
      band();
      for (const p of list()) {
        const d = p.data;
        d.flash -= dt; d.fora -= dt;
        d.best = Math.max(d.best, d.x - 40);
        if (d.mode === 'bub') bubbleStep(p, dt);
        else if (d.mode !== 'done' && d.x < camX + 110 / zoom && !ended && !G.frozen) toBubble(p, true);
        d.far = Math.max(d.far, d.x);
      }
    }

    return {
      start() {
        build();
        if (G.fx) G.fx.floorY = 2000;
        const n = list().length;
        G.shuffle(list()).forEach((p, i) => {
          const x = 380 - i * Math.min(110, 500 / n);
          Object.assign(p.data, { x, y: 610 - R, vx: 0, vy: 0, mode: 'stand', on: plats[0], land: plats[0], hook: null, last: null, skip: null, armed: false, auto: false, carry: false, len: 0, goal: 0, ropeT: 0, bumpT: 0, far: x, place: 0, slot: 0, falls: 0, carried: 0, pressT: -9, fora: 0, buf: 0, best: 0, seat: 0, lag: 0, ahead: 0, grabs: 0, good: 0, flash: 0, think: 0.2 + Math.random() * 0.5, slowly: false, want: 0, hang: 0 });
          G.place(p, x, 610 - R, { r: R });
        });
      },

      idle(dt) {
        if (!ended) { clock += dt; swayHooks(); }
        else run(dt);
        for (const p of list()) place(p, dt);
      },

      update(dt) {
        for (const p of list()) {
          const d = p.data, inp = p.inp;
          if (d.mode === 'done' || d.mode === 'bub') continue;
          if (inp.aPressed) {
            d.armed = true; d.pressT = clock; if (live(p)) d.buf = clock + 0.35;
            if (d.mode === 'stand') {                 // прыжок с полки; не отпустил — зацепится
              d.mode = 'air'; d.vy = -690; d.vx = Math.max(d.vx, 360); d.wait = clock + 0.14; d.skip = null;
              G.sfx('boing', { vol: p.bot ? 0.08 : 0.3, pitch: 1.1 });
              if (p.jelly) p.jelly.squash(0.4);
            } else if (d.mode === 'rope') d.auto = false;
          }
          // короткий тычок человека тоже считается: лента держится хотя бы мгновение
          if (d.mode === 'rope') { if (!inp.a && !d.auto && (!live(p) || d.ropeT > 0.3)) release(p); }
          else if (d.mode === 'air') {
            const held = inp.a || d.buf > clock;
            if (!held) d.armed = false;
            else if (d.armed && !(d.wait > clock)) { const h = bestHook(d); if (h) { attach(p, h); d.buf = 0; } }
          }
        }
        run(dt);
        for (const p of list()) { if (p.data.mode !== 'done' && p.data.mode !== 'bub' && p.data.x >= finishX) arrive(p); place(p, dt); }
        if (firstAt >= 0) {
          const left = Math.ceil(WAIT - (G.time - firstAt));
          G.status('Ждём остальных: ' + Math.max(0, left));
          if (donen >= list().length || left <= 0) this.timeUp();
        }
      },

      timeUp() {
        if (ended) return;
        ended = true;
        G.status('');
        const res = result();
        if (res[0] && res[0].jelly) res[0].jelly.celebrate();
        G.sfx('whistle', { vol: 0.4 });
        G.finish(res);
      },

      bot,

      draw(ctx) {
        const k = clamp((window.JELLY && JELLY.pixelScale(ctx)) || 1, 0.3, 2);
        if (!art || Math.abs(k - K) > 0.04) buildArt(k);
        const off = -((((camX * zoom * 0.28) % 1600) + 1600) % 1600);
        ctx.drawImage(art.wall, off, 0, 1600, 900);
        ctx.drawImage(art.wall, off + 1599, 0, 1600, 900);

        ctx.save();
        ctx.translate(-camX * zoom, 900 * (1 - zoom)); ctx.scale(zoom, zoom);
        const x0 = camX - 40, x1 = camX + 1600 / zoom + 40;
        drawRails(ctx, x0, x1);
        drawPlats(ctx, x0, x1);
        for (const h of hooks) if (h.x > x0 - 90 && h.x < x1 + 90) ctx.drawImage(art.hook[h.kind], h.x - 80, h.y - 110, 160, 190);
        for (const b of berries) {
          if (b.got > clock || b.x < x0 || b.x > x1) continue;
          const y = b.y + Math.sin(clock * 4 + b.ph) * 5;
          ctx.drawImage(art.berry, b.x - 30, y - 30, 60, 60);
        }
        // куда зацепится лента — показываем только живым игрокам
        for (const p of list()) {
          const d = p.data;
          if (p.bot || p.offline || (d.mode !== 'air' && d.mode !== 'stand')) continue;
          const h = bestHook(d);
          if (h) drawAim(ctx, p, h);
        }
        for (const p of list()) if (p.data.mode === 'rope' && p.jelly) drawRibbon(ctx, p);
        const tags = [];
        for (const p of list().slice().sort((a, b) => (a.bot ? 0 : 1) - (b.bot ? 0 : 1))) {
          const d = p.data, j = p.jelly;
          if (!j) continue;
          if (d.flash > 0 && d.mode === 'air') {      // след рывка
            ctx.globalAlpha = Math.min(0.8, d.flash * 2);
            for (let i = -1; i <= 1; i++) line(ctx, j.x - 56, j.y + i * 20, j.x - 110 - (i ? 0 : 30), j.y + i * 20 + 8, 6, '#FFFFFF');
            ctx.globalAlpha = 1;
          }
          G.drawJelly(ctx, p, { tags });
          if (d.mode === 'bub') {
            ctx.beginPath(); ctx.arc(j.x, j.y, R + 24 + Math.sin(clock * 9) * 3, 0, TAU);
            ctx.fillStyle = 'rgba(210,240,255,0.42)'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
            ctx.beginPath(); ctx.arc(j.x, j.y, R + 13, Math.PI * 1.1, Math.PI * 1.45); ctx.lineWidth = 7; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
          }
        }
        for (const p of list()) {
          const d = p.data;
          if (p.bot || p.offline || d.mode !== 'rope' || !p.jelly) continue;
          if (d.auto) D.text(ctx, 'Жми и отпусти!', p.jelly.x, p.jelly.y + R + 34, { size: 30, color: '#FFFFFF', outline: 8 });
          else if (sweet(d)) drawGo(ctx, p);
        }
        drawKisel(ctx, x0, x1);
        if (window.Jelly && Jelly.drawTags) Jelly.drawTags(ctx, tags);
        ctx.restore();
        drawProgress(ctx);
      },

      // для проверок
      debug: {
        state: () => ({ camX: Math.round(camX), zoom: +zoom.toFixed(2), finishX, donen, firstAt: +firstAt.toFixed(1),
          x: list().map((p) => Math.round(p.data.x)), mode: list().map((p) => p.data.mode), inbub: list().map((p) => p.data.mode === 'bub' && p.data.carry ? 1 : 0), falls: list().map((p) => p.data.falls), carried: list().map((p) => p.data.carried),
          good: list().map((p) => p.data.good), place: list().map((p) => p.data.place),
          screen: list().map((p) => [Math.round(sx(p.data.x)), Math.round(sy(p.data.y))]) }),
      },

      destroy() { art = null; hooks.length = plats.length = berries.length = marks.length = 0; },
    };
  },
});
