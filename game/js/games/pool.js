/* Мини-игра «Желейный бильярд»: желейки сами — шары. Все целятся разом, потом общий залп по подносу.
   Лузы — чашки, бортики — вафли. Своя физика с подшагами не длиннее 1/240 с (та же, что у ботов при прикидке). */
ZH.registerGame({
  id: 'pool',
  name: 'Желейный бильярд',
  goal: 'Ты сам — шар! Сталкивай соперников и конфеты в чашки, а сам не падай. Все бьют разом, одним залпом.',
  controls: 'Джойстик — куда и как сильно. «А» — готово. Пока катишься, «Б» — подкрутка (раз за залп)',
  pad: { layout: 'move', a: 'Готово', b: 'Подкрутка' },
  time: 78,
  showScores: true,
  maps: [{ id: 'tray', name: 'Поднос' }, { id: 'butter', name: 'Масло' }, { id: 'spin', name: 'Вертушка' }],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const MAP = G.map || 'tray';
    const N = G.players.length;
    const X0 = 76, Y0 = 134, X1 = 1524, Y1 = 796, CX = (X0 + X1) / 2, CY = (Y0 + Y1) / 2, RIM = 34;
    const R = N > 6 ? 39 : N > 4 ? 42 : 46, CR = Math.round(R * 0.6);
    const PR = R * 1.18;                    // захват чашки
    const MAXV = 1550, MINV = 260, SUB = 1 / 240, AIM = 3.5, ROLL_MAX = 3.7;
    const BUTTER_Z = { x: CX, y: CY, rx: 300, ry: 190 };
    const ARM = 205, BAR = 17, OMEGA = 2.1;
    const rnd = G.rand, clamp = G.clamp;

    const POCKETS = [];
    const pk = (x, y) => POCKETS.push({ x, y, flash: 0, col: '#FFF' });
    if (MAP === 'butter') { pk(CX - 440, CY - 180); pk(CX + 440, CY - 180); pk(CX + 440, CY + 180); pk(CX - 440, CY + 180); }
    else {
      const k = R * 0.72;
      pk(X0 + k, Y0 + k); pk(CX, Y0 + 14); pk(X1 - k, Y0 + k);
      pk(X0 + k, Y1 - k); pk(CX, Y1 - 14); pk(X1 - k, Y1 - k);
    }

    let balls = [], mine = [], state = 'aim', stateT = 0, aimDur = 4.2, volley = 0, isFinal = false, done = false;
    let clock = 0, spinA = 0.4, spinDir = 1, spinW = 0, slowT = 0, slowCd = 0, stopT = 0, statusT = 0, bg = null, bgK = 0;
    let banner = '', bannerT = 0, ended = false, sndT = 0, tickSec = -1;
    const say = (t, s) => { G.status(t); statusT = s || 2; };
    const announce = (t, s) => { banner = t; bannerT = s || 1.4; };

    /* ---------- крошки и шлепки: всё из пула ---------- */
    const CRUMBS = [], RINGS = [];
    for (let i = 0; i < 140; i++) CRUMBS.push({ x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 0, a: 0, va: 0, s: 4, c: '#FFD23F' });
    for (let i = 0; i < 16; i++) RINGS.push({ x: 0, y: 0, t: 0, life: 0, r: 40, c: '#FFF', ang: 0 });
    let crumbI = 0, ringI = 0;
    const CRUMB_COL = ['#F2B65A', '#FFD98A', '#C98B55', '#FFF3C4'];
    function crumbs(x, y, n, sp, col) {
      for (let k = 0; k < n; k++) {
        const c = CRUMBS[crumbI = (crumbI + 1) % CRUMBS.length];
        const a = Math.random() * TAU, v = sp * (0.35 + Math.random() * 0.65);
        c.x = x; c.y = y; c.vx = Math.cos(a) * v; c.vy = Math.sin(a) * v; c.t = 0; c.life = 0.35 + Math.random() * 0.4;
        c.a = Math.random() * TAU; c.va = rnd(-12, 12); c.s = 4 + Math.random() * 6; c.c = col || CRUMB_COL[k % 4];
      }
    }
    function ring(x, y, r, c, life) {
      const q = RINGS[ringI = (ringI + 1) % RINGS.length];
      q.x = x; q.y = y; q.r = r; q.c = c || '#FFF'; q.t = 0; q.life = life || 0.32; q.ang = Math.random() * TAU;
    }

    /* ---------- шары ---------- */
    function makeBall(candy, val) {
      return {
        candy: !!candy, val: val || 0, p: null, x: CX, y: CY, vx: 0, vy: 0, w: 0, r: candy ? CR : R, m: candy ? 0.42 : 1,
        gone: false, by: null, pot: null, potT: 0, roll: Math.random() * TAU, sq: 0, sqv: 0, sqa: 0, drop: 0,
        aim: 0, pow: 0.2, ready: false, nudged: false, emote: null, emoteT: 0, snd: 0, plan: null,
      };
    }

    function freeSpot(r, near) {
      let best = null, bestS = -1;
      for (let k = 0; k < 40; k++) {
        const x = rnd(X0 + 90, X1 - 90), y = rnd(Y0 + 80, Y1 - 80);
        let s = 1e9;
        for (const q of POCKETS) s = Math.min(s, Math.hypot(x - q.x, y - q.y) - PR - 50);
        for (const b of balls) if (!b.gone) s = Math.min(s, Math.hypot(x - b.x, y - b.y) - r - b.r);
        if (MAP === 'spin') s = Math.min(s, Math.hypot(x - CX, y - CY) - ARM - r);
        if (near) s -= Math.abs(Math.hypot(x - CX, y - CY) - near) * 0.15;
        if (s > bestS) { bestS = s; best = { x, y }; }
        if (s > 90 && !near) break;
      }
      return best;
    }
    function putBack(b, spot, drop) {
      b.x = spot.x; b.y = spot.y; b.vx = b.vy = b.w = 0; b.gone = false; b.pot = null; b.by = null; b.drop = drop; b.sq = b.sqv = 0;
    }

    /* ---------- физика: один подшаг (та же для прикидок ботов) ---------- */
    const inButter = (x, y) => { const ex = (x - BUTTER_Z.x) / BUTTER_Z.rx, ey = (y - BUTTER_Z.y) / BUTTER_Z.ry; return ex * ex + ey * ey < 1; };

    function wallHit(b, nx, ny, live) {
      const vn = b.vx * nx + b.vy * ny;
      if (vn >= 0) return;
      // вращение чуть уводит шар вдоль борта
      const tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty;
      const nvt = vt * 0.94 + b.w * b.r * 0.22;
      b.vx = tx * nvt - nx * vn * 0.86; b.vy = ty * nvt - ny * vn * 0.86;
      b.w = b.w * 0.5 + vt / b.r * 0.18;
      if (live) onWall(b, -vn, b.x - nx * b.r, b.y - ny * b.r, nx, ny);
    }

    function step(list, len, h, sa, sw, live) {
      for (let i = 0; i < len; i++) {
        const b = list[i];
        if (b.gone) continue;
        let v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (v > 0) {
          const slick = MAP === 'butter' && inButter(b.x, b.y);
          const nv = v - (slick ? 14 + 0.05 * v : 150 + 0.55 * v) * h;
          const k = nv > 5 ? nv / v : 0;
          b.vx *= k; b.vy *= k; v *= k;
          b.x += b.vx * h; b.y += b.vy * h;
        }
        b.w *= 1 - 1.4 * h;
        // чашка: у края тянет внутрь, ближе — падение
        for (let j = 0; j < POCKETS.length; j++) {
          const q = POCKETS[j], dx = q.x - b.x, dy = q.y - b.y, d2 = dx * dx + dy * dy, pr = b.candy ? PR * 0.92 : PR;
          if (d2 > pr * pr * 2.6) continue;
          const d = Math.sqrt(d2);
          if (d < pr * 0.86 || (d < pr && v < 900)) { b.gone = true; b.pot = q; b.potT = 0; if (live) onPot(b, q); break; }
          if (v > 8) { const f = 620 * h / (d || 1); b.vx += dx * f; b.vy += dy * f; }
        }
        if (b.gone) continue;
        if (b.x < X0 + b.r) { b.x = X0 + b.r; wallHit(b, 1, 0, live); }
        else if (b.x > X1 - b.r) { b.x = X1 - b.r; wallHit(b, -1, 0, live); }
        if (b.y < Y0 + b.r) { b.y = Y0 + b.r; wallHit(b, 0, 1, live); }
        else if (b.y > Y1 - b.r) { b.y = Y1 - b.r; wallHit(b, 0, -1, live); }
        if (MAP === 'spin') {
          for (let arm = 0; arm < 2; arm++) {
            const a = sa + arm * Math.PI / 2, cs = Math.cos(a), sn = Math.sin(a);
            const t = clamp((b.x - CX) * cs + (b.y - CY) * sn, -ARM, ARM);
            const px = CX + cs * t, py = CY + sn * t, ex = b.x - px, ey = b.y - py, d = Math.sqrt(ex * ex + ey * ey), min = b.r + BAR;
            if (d >= min || d < 0.01) continue;
            const nx = ex / d, ny = ey / d, wx = -sw * (py - CY), wy = sw * (px - CX);
            const vn = (b.vx - wx) * nx + (b.vy - wy) * ny;
            b.x += nx * (min - d); b.y += ny * (min - d);
            if (vn < 0) {
              b.vx -= 1.85 * vn * nx; b.vy -= 1.85 * vn * ny;
              const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
              if (sp > MAXV) { b.vx *= MAXV / sp; b.vy *= MAXV / sp; }
              if (live) onSpinner(b, -vn, px + nx * BAR, py + ny * BAR, nx, ny);
            }
          }
        }
      }
      for (let i = 0; i < len; i++) {
        const a = list[i];
        if (a.gone) continue;
        for (let j = i + 1; j < len; j++) {
          const b = list[j];
          if (b.gone) continue;
          const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2) || 0.01, nx = d2 ? dx / d : 1, ny = d2 ? dy / d : 0, over = min - d;
          const ia = 1 / a.m, ib = 1 / b.m, sum = ia + ib;
          a.x -= nx * over * ia / sum; a.y -= ny * over * ia / sum;
          b.x += nx * over * ib / sum; b.y += ny * over * ib / sum;
          const rvx = b.vx - a.vx, rvy = b.vy - a.vy, rv = rvx * nx + rvy * ny;
          if (rv >= 0) continue;
          const va = a.vx * nx + a.vy * ny, vb = -(b.vx * nx + b.vy * ny);
          const imp = -(1 + 0.96) * rv / sum;
          a.vx -= nx * imp * ia; a.vy -= ny * imp * ia; b.vx += nx * imp * ib; b.vy += ny * imp * ib;
          // касательное трение крутит оба шара
          const vt = -rvx * ny + rvy * nx;
          a.w = clamp(a.w + vt / a.r * 0.16, -22, 22); b.w = clamp(b.w + vt / b.r * 0.16, -22, 22);
          // кто кого толкнул: от этого зависит, кому очки
          if (-rv > 25) {
            const ha = a.candy ? a.by : a, hb = b.candy ? b.by : b;
            if (va > vb * 1.25) { if (ha && ha !== b) b.by = ha; }
            else if (vb > va * 1.25) { if (hb && hb !== a) a.by = hb; }
            else { if (ha && ha !== b) b.by = ha; if (hb && hb !== a) a.by = hb; }
          }
          if (live) onHit(a, b, -rv, a.x + nx * a.r, a.y + ny * a.r, nx, ny);
        }
      }
    }

    /* ---------- отклики на удары ---------- */
    function squish(b, nx, ny, k) { b.sqa = Math.atan2(ny, nx); b.sqv += k * 5.5; }
    function onWall(b, sp, x, y, nx, ny) {
      if (sp < 90) return;
      const k = Math.min(1, sp / 1100);
      squish(b, nx, ny, k);
      if (b.p && b.p.jelly) b.p.jelly.poke(nx, ny, k * 0.8);
      if (sndT <= 0) { G.sfx('tick', { vol: 0.2 + k * 0.4, pitch: 0.9 - k * 0.3 }); sndT = 0.05; }
      if (sp > 420) crumbs(x, y, 2 + Math.round(k * 7), 120 + sp * 0.2);
      if (sp > 950) { ring(x, y, 46, '#FFD98A'); G.shake(3); }
    }
    function onSpinner(b, sp, x, y, nx, ny) {
      if (sp < 90) return;
      const k = Math.min(1, sp / 1000);
      squish(b, nx, ny, k);
      if (b.p && b.p.jelly) b.p.jelly.poke(nx, ny, k);
      if (b.snd <= 0) {
        b.snd = 0.18; G.sfx('clunk', { vol: 0.25 + k * 0.4, pitch: 1.2 });
        crumbs(x, y, 4 + Math.round(k * 6), 160 + sp * 0.25); ring(x, y, 40, '#FFE9A8');
        if (sp > 700) G.popup('Хрясь!', x, y - 34, '#E8622A');
      }
    }
    function onHit(a, b, sp, x, y, nx, ny) {
      if (sp < 70) return;
      const k = Math.min(1, sp / 1200);
      squish(a, nx, ny, k); squish(b, nx, ny, k);
      if (a.p && a.p.jelly) a.p.jelly.poke(-nx, -ny, k);
      if (b.p && b.p.jelly) b.p.jelly.poke(nx, ny, k);
      // «кто сколько бил» — только для развода равных очков: считается бьющему
      if (a.p && b.by === a) a.p.data.touch = (a.p.data.touch || 0) + k;
      if (b.p && a.by === b) b.p.data.touch = (b.p.data.touch || 0) + k;
      if (sndT <= 0 && sp > 110) { G.sfx('bump', { vol: 0.15 + k * 0.55, pitch: 1.55 - k * 0.6 }); sndT = 0.045; }
      if (sp > 300) crumbs(x, y, 2 + Math.round(k * 9), 120 + sp * 0.3, k > 0.7 ? '#FFF' : null);
      if (sp > 620) {
        ring(x, y, 34 + k * 44, '#FFF', 0.3);
        if (a.p) G.buzz(a.p, 40 + k * 50);
        if (b.p) G.buzz(b.p, 40 + k * 50);
      }
      if (sp > 1000) {
        G.shake(Math.min(9, sp / 160)); G.sfx('splat', { vol: 0.35, pitch: 1.3 });
        G.popup(G.pick(['Шлёп!', 'Бабах!', 'Чпок!', 'Бдыщ!']), x, y - 30, '#D7263D');
        if (slowCd <= 0) { slowT = 0.32; slowCd = 3; stopT = 0.05; }
      }
    }

    function give(b, n, label, x, y, color) {
      const p = b.p, k = isFinal ? 2 : 1;
      const was = p.score;
      p.score = Math.max(0, p.score + n * k);
      if (n > 0) G.popup(label + '+' + n * k, x, y, color || '#1E9E8F');
      else if (was > 0) G.popup(label + (p.score - was), x, y, '#D7263D');
      else G.popup(label.trim(), x, y, '#D7263D');
    }

    function onPot(b, q) {
      // очки за чужое падение и конфеты — только тем, кто хоть раз целился сам
      const by = b.by && b.by !== b && b.by.touched ? b.by : null;
      const px = clamp(q.x, 190, 1410), py = clamp(q.y, 200, 730);
      const col = b.p ? b.p.color : CANDY_COL[b.val];
      q.flash = 1; q.col = col;
      ring(q.x, q.y, PR * 2.1, col, 0.5);
      crumbs(q.x, q.y, 14, 360, col);
      G.burst('drops', q.x, q.y, { color: col, n: b.candy ? 7 : 16, power: 0.75 });
      G.sfx('plop', { vol: 0.75, pitch: b.candy ? 1.25 : 0.72 });
      b.vx = b.vy = 0;
      if (b.candy) {
        if (by) {
          by.p.data.candy = (by.p.data.candy || 0) + b.val;
          give(by, b.val, '', px, py - 40, b.val === 4 ? '#D99A00' : '#1E9E8F');
          G.sfx('coin', { vol: 0.55, pitch: b.val === 4 ? 0.8 : 1.2 });
          if (b.val === 4) { G.burst('confetti', px, py - 30, { n: 34, power: 0.9 }); announce('Золотая конфета!', 1); G.shake(6); by.emote = 'Золотце!'; by.emoteT = 1.4; }
        }
        return;
      }
      b.p.data.falls = (b.p.data.falls || 0) + 1;
      b.emote = null; b.emoteT = 0;
      G.buzz(b.p, 220); G.shake(7);
      give(b, -1, b.p.name + ' ', px, py + 24);
      if (by) {
        by.p.data.pots = (by.p.data.pots || 0) + 1;
        give(by, 3, '', px, py - 40);
        by.emote = G.pick(['В чашку!', 'Готово!', 'Приятного!', 'Моя работа!']); by.emoteT = 1.6;
        if (by.p.jelly && by.p.jelly.celebrate) by.p.jelly.celebrate();
        G.buzz(by.p, 140);
        G.sfx('coin', { vol: 0.7 });
        if (slowCd <= 0.8) { slowT = 0.45; slowCd = 2.5; stopT = 0.07; }
        const pots = (by.volleyPots = (by.volleyPots || 0) + 1);
        if (pots > 1) announce(by.p.name + ': ' + (pots === 2 ? 'дуплет!' : 'тройной!'), 1.3);
      } else G.sfx('lose', { vol: 0.25, pitch: 1.3 });
    }

    /* ---------- ход залпов ---------- */
    const CANDY_COL = { 1: '#7ED957', 2: '#6C8CFF', 4: '#FFC93C' };
    function candyTarget() { return N <= 2 ? 6 : N <= 4 ? 5 : 4; }
    function refillCandies() {
      balls = balls.filter((b) => !b.candy || !b.gone);
      let have = balls.filter((b) => b.candy).length, gold = balls.some((b) => b.val === 4);
      const want = candyTarget() + (isFinal ? 2 : 0);
      const add = (val) => {
        const b = makeBall(true, val), s = freeSpot(CR);
        putBack(b, s, 0.45); balls.push(b); have++;
      };
      if (!gold && volley > 0 && (volley % 3 === 2 || isFinal)) add(4);
      while (have < want) add(Math.random() < (isFinal ? 0.7 : 0.3) ? 2 : 1);
    }

    function beginAim() {
      state = 'aim'; stateT = 0; volley++; tickSec = -1;
      isFinal = volley > 1 && G.left < 14.5;
      aimDur = volley === 1 ? 4.5 : isFinal ? clamp(G.left - 4.5, 2.6, 5.5) : AIM;
      spinW = 0;
      if (MAP === 'spin') spinDir = volley % 2 ? 1 : -1;
      if (isFinal) {
        refillCandies();
        announce('Последний залп!', 1.8); say('Все очки вдвое!', 3); G.sfx('whistle', { vol: 0.6 }); G.shake(5);
      }
      for (const b of mine) {
        b.ready = false; b.nudged = false; b.volleyPots = 0; b.plan = null;
        // стрелка остаётся прежней; у того, кто ни разу не целился, — слабый толчок к середине
        if (!b.touched) { b.aim = Math.atan2(CY - b.y, CX - b.x) + rnd(-0.6, 0.6); b.pow = 0.14; }
      }
    }

    function launch() {
      state = 'roll'; stateT = 0;
      for (const b of balls) b.by = null;
      for (const b of mine) {
        if (b.gone) continue;
        // кто ни разу не целился, еле трогается с места
        const v = b.touched ? MINV + (MAXV - MINV) * b.pow : 150;
        b.vx = Math.cos(b.aim) * v; b.vy = Math.sin(b.aim) * v; b.drop = 0;
        squish(b, -Math.sin(b.aim), Math.cos(b.aim), 0.25 + b.pow * 0.5);
        if (b.p.jelly) b.p.jelly.squash(0.12 + b.pow * 0.25);
        crumbs(b.x - Math.cos(b.aim) * R, b.y - Math.sin(b.aim) * R, 3 + Math.round(b.pow * 6), 180);
      }
      spinW = MAP === 'spin' ? OMEGA * spinDir : 0;
      G.sfx('go', { vol: 0.45 }); G.sfx('whoosh', { vol: 0.6 });
      G.shake(4);
    }

    function endRoll() {
      for (const b of balls) { b.vx = b.vy = 0; b.w = 0; }
      spinW = 0;
      state = isFinal ? 'over' : 'back'; stateT = 0;
      let any = false;
      for (const b of mine) if (b.gone) {
        any = true;
        b.gone = true;
        putBack(b, freeSpot(R), 0.8);
        b.teapot = true; b.emote = 'Из чайника!'; b.emoteT = 1.6;
      }
      if (isFinal) return;
      const before = balls.filter((b) => b.candy && !b.gone).length;
      refillCandies();
      if (balls.filter((b) => b.candy).length > before) any = true;
      if (any) G.sfx('slurp', { vol: 0.35, pitch: 1.2 });
      backDur = mine.some((b) => b.teapot) ? 0.85 : any ? 0.5 : 0.2;
    }
    let backDur = 0.5;

    function order() {
      const key = (p) => [p.score, p.data.pots || 0, p.data.candy || 0, -(p.data.falls || 0), Math.round((p.data.touch || 0) * 10)];
      const cmp = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; };
      const out = [];
      for (const p of G.players.slice().sort(cmp)) {
        const last = out[out.length - 1];
        if (last && cmp(last[0], p) === 0) last.push(p); else out.push([p]);
      }
      return out;
    }
    function finish() {
      if (done) return;
      done = true; ended = true;
      const o = order(), w = o[0] && o[0][0];
      if (w) {
        const b = mine.find((q) => q.p === w);
        if (b && !b.gone) { b.emote = 'Король стола!'; b.emoteT = 9; G.burst('confetti', b.x, b.y - 40, { n: 50, power: 0.9 }); }
        if (w.jelly && w.jelly.celebrate) w.jelly.celebrate();
      }
      G.status('');
      G.sfx('whistle', { vol: 0.5 });
      G.finish(o);
    }

    /* ---------- управление ---------- */
    function control(b, dt) {
      const i = b.p.inp, mag = Math.min(1, Math.hypot(i.x, i.y));
      if (state === 'aim') {
        if (mag > 0.28 && !b.ready) {
          const want = Math.atan2(i.y, i.x);
          const da = Math.atan2(Math.sin(want - b.aim), Math.cos(want - b.aim));
          b.aim += da * Math.min(1, dt * 18);
          const pw = clamp((mag - 0.28) / 0.67, 0.08, 1);
          b.pow += (pw - b.pow) * Math.min(1, dt * 14);
          b.touched = true;
        }
        if (i.aPressed && !b.ready && stateT > 0.25) {
          b.ready = true;
          G.sfx('ready', { vol: 0.35, pitch: 1 + Math.random() * 0.2 }); G.buzz(b.p, 40);
          if (b.p.jelly) b.p.jelly.squash(0.35);
        }
      } else if (state === 'roll' && i.bPressed && !b.nudged && !b.gone && mag > 0.28) {
        b.nudged = true;
        const nx = i.x / mag, ny = i.y / mag;
        b.vx += nx * 430; b.vy += ny * 430; b.w += 12 * (nx >= 0 ? 1 : -1);
        squish(b, -ny, nx, 0.5);
        if (b.p.jelly) b.p.jelly.poke(-nx, -ny, 0.8);
        crumbs(b.x - nx * R, b.y - ny * R, 9, 260, '#FFF');
        ring(b.x, b.y, R * 1.9, b.p.color, 0.35);
        G.sfx('whoosh', { vol: 0.5, pitch: 1.5 }); G.buzz(b.p, 60);
        G.popup('Подкрутка!', b.x, b.y - R - 20, '#4D6BFE');
      }
    }

    /* ---------- боты ---------- */
    const SIM = [];
    for (let i = 0; i < 24; i++) SIM.push(makeBall(false));
    let planTurn = 0;
    const nearPocket = (x, y) => { let best = null, bd = 1e9; for (const q of POCKETS) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = q; } } return bd; };

    function simulate(me, ang, pow) {
      let len = 0;
      let self = null;
      for (const b of balls) {
        if (b.gone || len >= SIM.length) continue;
        const s = SIM[len++];
        s.x = b.x; s.y = b.y; s.vx = 0; s.vy = 0; s.w = 0; s.r = b.r; s.m = b.m; s.candy = b.candy; s.val = b.val; s.gone = false; s.by = null; s.src = b;
        if (b === me) self = s;
      }
      if (!self) return -1e9;
      const v = MINV + (MAXV - MINV) * pow;
      self.vx = Math.cos(ang) * v; self.vy = Math.sin(ang) * v;
      const h = 1 / 90, w = MAP === 'spin' ? OMEGA * spinDir : 0;
      for (let k = 0; k < 170; k++) {
        step(SIM, len, h, spinA + w * h * k, w, false);
        if (self.gone && k > 40) break;
      }
      let sc = 0;
      for (let i = 0; i < len; i++) {
        const s = SIM[i], mineNow = s.by === self;
        if (s === self) {
          if (s.gone) sc -= 5;
          else sc += Math.min(0, nearPocket(s.x, s.y) - 190) / 120;
        } else if (s.gone) {
          if (mineNow) sc += s.candy ? s.val * 1.3 : 4.5;
        } else if (mineNow) {
          sc += 0.35 + (nearPocket(s.src.x, s.src.y) - nearPocket(s.x, s.y)) / 500;
        }
      }
      return sc;
    }

    function newPlan(me) {
      const L = G.level, list = [];
      // удары «в лузу»: бить в ту точку шара, что напротив чашки
      for (const t of balls) {
        if (t === me || t.gone) continue;
        for (const q of POCKETS) {
          const dx = q.x - t.x, dy = q.y - t.y, d = Math.hypot(dx, dy) || 1;
          const gx = t.x - dx / d * (me.r + t.r) * 0.95, gy = t.y - dy / d * (me.r + t.r) * 0.95;
          const ax = gx - me.x, ay = gy - me.y, ad = Math.hypot(ax, ay) || 1;
          const cut = (ax * dx + ay * dy) / (ad * d);
          if (cut < 0.25) continue;
          list.push({ a: Math.atan2(ay, ax), pw: clamp((ad + d / cut) / 1500 + 0.18, 0.3, 1), pri: (t.candy ? t.val * 0.35 : 1.2) + cut * 2 - (ad + d) / 700 + Math.random() * (1.5 - L) });
        }
      }
      list.sort((a, b) => b.pri - a.pri);
      const total = 8 + Math.round(L * 26);
      list.length = Math.min(list.length, Math.ceil(total * 0.65));
      while (list.length < total) list.push({ a: rnd(-Math.PI, Math.PI), pw: rnd(0.25, 1) });
      return { list, i: 0, best: -1e9, a: list[0].a, pw: list[0].pw, set: false, at: rnd(0.7, 1.6) + (1 - L) * 0.9 };
    }

    function think() {
      // общий бюджет на кадр: несколько прикидок по очереди между ботами
      let left = 3, guard = mine.length;
      while (left > 0 && guard > 0) {
        const b = mine[planTurn = (planTurn + 1) % mine.length];
        const P = b.plan;
        if (!P || P.i >= P.list.length || b.gone) { guard--; continue; }
        const c = P.list[P.i++];
        const v = simulate(b, c.a, c.pw) + Math.random() * (1 - G.level) * 3;
        if (v > P.best) { P.best = v; P.a = c.a; P.pw = c.pw; }
        left--;
      }
    }

    /* ---------- анимация шаров и желеек ---------- */
    function animate(dt, real) {
      if (sndT > 0) sndT -= real;
      for (const b of balls) {
        if (b.snd > 0) b.snd -= dt;
        const v = Math.hypot(b.vx, b.vy);
        b.roll += (b.w * 0.6 + v / b.r * 0.55 * (b.vx >= 0 ? 1 : -1)) * dt;
        // пружина сплющивания
        const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
        for (let k = 0; k < n; k++) { b.sqv += (-420 * b.sq - 17 * b.sqv) * h; b.sq += b.sqv * h; }
        b.sq = clamp(b.sq, -0.28, 0.28);
        if (b.drop > 0) {
          b.drop -= real;
          if (b.drop <= 0) {
            b.drop = 0; b.teapot = false; squish(b, 0, 1, 0.9);
            ring(b.x, b.y, b.r * 1.8, '#FFF', 0.3); crumbs(b.x, b.y, 4, 160);
            if (b.p) { if (b.p.jelly) b.p.jelly.squash(0.7); G.sfx('plop', { vol: 0.35, pitch: 1.4 }); }
          }
        }
        if (b.gone && b.pot) b.potT += real;
      }
      for (const b of mine) {
        if (b.emoteT > 0) b.emoteT -= real;
        const j = b.p.jelly;
        if (j) {
          if (state === 'aim' && !b.gone) j.lookAt(b.x + Math.cos(b.aim) * 200, b.y + Math.sin(b.aim) * 200);
          else j.lookAt(null);
        }
        const face = state === 'aim' ? (Math.cos(b.aim) < 0 ? -1 : 1) : (b.vx < 0 ? -1 : 1);
        G.place(b.p, b.gone && b.pot ? b.pot.x : b.x, (b.gone && b.pot ? b.pot.y : b.y) + R * 0.06, { r: Math.round(R * 0.74), dt: real, facing: face, spawnAnim: false });
      }
      for (const c of CRUMBS) if (c.t < c.life) { c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; const k = Math.exp(-5 * dt); c.vx *= k; c.vy *= k; c.a += c.va * dt; }
      for (const q of RINGS) if (q.t < q.life) q.t += dt;
      for (const q of POCKETS) if (q.flash > 0) q.flash -= real * 1.6;
    }

    /* ---------- рисование: неподвижное один раз ---------- */
    function paintBg(c) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      const L = X0 - RIM, T = Y0 - RIM, W = X1 - X0 + RIM * 2, H = Y1 - Y0 + RIM * 2;
      c.fillStyle = 'rgba(43,26,61,0.35)'; D.rr(c, L + 6, T + 12, W, H, 46); c.fill();
      // вафельный бортик
      D.rr(c, L, T, W, H, 46); c.fillStyle = '#E9A94B'; c.fill();
      c.save(); c.clip();
      for (let y = T - 4; y < T + H; y += 26) for (let x = L - 4; x < L + W; x += 26) {
        if (x > X0 + 20 && x < X1 - 50 && y > Y0 + 20 && y < Y1 - 50) continue;
        c.fillStyle = '#C77F2E'; D.rr(c, x + 5, y + 5, 18, 18, 4); c.fill();
        c.fillStyle = '#F6C46B'; D.rr(c, x + 7, y + 8, 14, 13, 3); c.fill();
      }
      c.restore();
      c.lineWidth = 6; c.strokeStyle = INK; D.rr(c, L, T, W, H, 46); c.stroke();
      // сукно — мятное желе
      const felt = MAP === 'butter' ? ['#F4A9B8', '#EE97AA'] : MAP === 'spin' ? ['#9AB8F0', '#8AA9E8'] : ['#8ED6B8', '#7FCDAD'];
      D.rr(c, X0, Y0, X1 - X0, Y1 - Y0, 16); c.fillStyle = felt[0]; c.fill();
      c.save(); c.clip();
      c.fillStyle = felt[1];
      for (let x = X0; x < X1; x += 120) c.fillRect(x, Y0, 60, Y1 - Y0);
      c.globalAlpha = 0.35; c.fillStyle = '#FFF';
      for (let y = Y0 + 40; y < Y1; y += 90) for (let x = X0 + 30 + ((y / 90) % 2) * 45; x < X1; x += 90) { c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
      // тень от бортика
      c.lineWidth = 26; c.strokeStyle = 'rgba(43,26,61,0.14)'; D.rr(c, X0 + 3, Y0 + 5, X1 - X0, Y1 - Y0, 18); c.stroke();
      c.restore();
      c.lineWidth = 5; c.strokeStyle = INK; D.rr(c, X0, Y0, X1 - X0, Y1 - Y0, 16); c.stroke();
      // разметка
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 5; c.setLineDash([3, 16]);
      c.beginPath(); c.ellipse(CX, CY, 250, 170, 0, 0, TAU); c.stroke(); c.setLineDash([]);
      if (MAP === 'butter') {
        const q = BUTTER_Z;
        const blob = (k, fill) => {
          c.beginPath();
          for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU, w = k * (1 + Math.sin(a * 5 + 1) * 0.045 + Math.sin(a * 3) * 0.03); c.lineTo(q.x + Math.cos(a) * q.rx * w, q.y + Math.sin(a) * q.ry * w); }
          c.closePath(); c.fillStyle = fill; c.fill();
        };
        blob(1.02, '#FFD54A'); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
        blob(0.86, '#FFE27A'); blob(0.5, '#FFEC9E');
        c.strokeStyle = '#FFF'; c.lineWidth = 11; c.beginPath(); c.ellipse(q.x, q.y, q.rx * 0.74, q.ry * 0.72, 0, Math.PI * 1.08, Math.PI * 1.36); c.stroke();
        c.lineWidth = 8; c.beginPath(); c.ellipse(q.x, q.y, q.rx * 0.6, q.ry * 0.6, 0, Math.PI * 0.18, Math.PI * 0.32); c.stroke();
        D.text(c, 'масло: скользко!', q.x, q.y + 4, { size: 34, font: 'hand', color: '#B57A10' });
      }
      if (MAP === 'spin') {
        c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.arc(CX, CY, ARM + 14, 0, TAU); c.fill();
        c.setLineDash([16, 14]); c.lineWidth = 4; c.strokeStyle = 'rgba(43,26,61,0.45)'; c.stroke(); c.setLineDash([]);
      }
      // чашки-лузы
      for (const q of POCKETS) {
        const out = Math.atan2(q.y - CY, q.x - CX);
        c.fillStyle = 'rgba(43,26,61,0.25)'; c.beginPath(); c.arc(q.x + 5, q.y + 8, PR + 8, 0, TAU); c.fill();
        // ручка чашки
        c.lineWidth = 22; c.strokeStyle = INK; c.beginPath(); c.arc(q.x + Math.cos(out) * (PR + 7), q.y + Math.sin(out) * (PR + 7), 15, out - 1.9, out + 1.9); c.stroke();
        c.lineWidth = 12; c.strokeStyle = '#FFF8E7'; c.stroke();
        c.beginPath(); c.arc(q.x, q.y, PR + 6, 0, TAU); c.fillStyle = '#FFF8E7'; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
        c.beginPath(); c.arc(q.x, q.y, PR - 1, 0, TAU); c.lineWidth = 5; c.strokeStyle = '#D7263D'; c.stroke();
        c.beginPath(); c.arc(q.x, q.y, PR - 8, 0, TAU); c.fillStyle = '#6B3A2A'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
        c.fillStyle = '#4A2418'; c.beginPath(); c.arc(q.x, q.y + 4, PR - 15, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(255,230,200,0.55)'; c.lineWidth = 4; c.beginPath(); c.arc(q.x, q.y, PR - 16, 3.5, 4.6); c.stroke();
      }
    }
    function drawBg(ctx) {
      const k = clamp(ctx.getTransform().a || 1, 0.35, 2);
      if (!bg || Math.abs(k - bgK) > 0.02) {
        bg = bg || document.createElement('canvas');
        bgK = k;
        bg.width = Math.ceil(1600 * k); bg.height = Math.ceil(900 * k);
        const c = bg.getContext('2d');
        c.setTransform(k, 0, 0, k, 0, 0);
        paintBg(c);
      }
      ctx.drawImage(bg, 0, 0, 1600, 900);
    }

    /* готовые картинки шаров: стеклянное желе цвета игрока, блик отдельно (не крутится) */
    const sprites = new Map();
    const SS = 2;
    function sprite(key, r, paint) {
      let s = sprites.get(key);
      if (!s) {
        s = document.createElement('canvas');
        s.width = s.height = Math.ceil((r + 6) * 2 * SS);
        const c = s.getContext('2d');
        c.setTransform(SS, 0, 0, SS, (r + 6) * SS, (r + 6) * SS);
        paint(c);
        s.half = r + 6;
        sprites.set(key, s);
      }
      return s;
    }
    const put = (ctx, s, x, y) => ctx.drawImage(s, x - s.half, y - s.half, s.half * 2, s.half * 2);
    const shell = (col) => sprite('s' + col, R, (c) => {
      c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fillStyle = col; c.fill();
      const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
      g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.65, 'rgba(255,255,255,0.3)'); g.addColorStop(0.86, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(43,26,61,0.28)');
      c.fillStyle = g; c.fill();
      c.lineWidth = 4.5; c.strokeStyle = INK; c.stroke();
    });
    const shine = sprite('shine', R, (c) => {
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineCap = 'round';
      c.lineWidth = R * 0.13; c.beginPath(); c.arc(0, 0, R * 0.8, Math.PI * 1.07, Math.PI * 1.38); c.stroke();
      c.lineWidth = R * 0.1; c.beginPath(); c.arc(0, 0, R * 0.8, Math.PI * 0.2, Math.PI * 0.25); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(-R * 0.34, -R * 0.74, R * 0.07, 0, TAU); c.fill();
    });
    const candySprite = (val) => sprite('c' + val, CR * 1.6, (c) => {
      const col = CANDY_COL[val], dark = val === 4 ? '#E59A1F' : val === 2 ? '#4663D8' : '#4FAE35';
      c.lineWidth = 3.5; c.strokeStyle = INK; c.lineJoin = 'round';
      for (const s of [-1, 1]) {   // хвостики фантика
        c.beginPath(); c.moveTo(s * CR * 0.8, 0); c.lineTo(s * CR * 1.55, -CR * 0.62); c.lineTo(s * CR * 1.38, 0); c.lineTo(s * CR * 1.55, CR * 0.62); c.closePath();
        c.fillStyle = col; c.fill(); c.stroke();
      }
      c.beginPath(); c.arc(0, 0, CR, 0, TAU); c.fillStyle = col; c.fill();
      c.save(); c.clip(); c.strokeStyle = dark; c.lineWidth = CR * 0.3;
      for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(k * CR * 0.75 - CR, CR); c.lineTo(k * CR * 0.75 + CR, -CR); c.stroke(); }
      c.restore();
      c.beginPath(); c.arc(0, 0, CR, 0, TAU); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, CR * 0.7, 3.5, 4.4); c.stroke();
    });

    const SPRINK = ['#FFF', '#FFE14D', '#FFF', '#7BE0D6'];
    function drawShadow(ctx, x, y, r) { ctx.fillStyle = 'rgba(43,26,61,0.26)'; ctx.beginPath(); ctx.ellipse(x + 5, y + r * 0.34, r * 1.02, r * 0.84, 0, 0, TAU); ctx.fill(); }

    function drawCandy(ctx, b) {
      let k = 1, x = b.x, y = b.y;
      if (b.gone) { if (!b.pot || b.potT > 0.35) return; const u = b.potT / 0.35; k = 1 - u; x += (b.pot.x - x) * u; y += (b.pot.y - y) * u; }
      const h = b.drop > 0 ? Math.min(1, b.drop / 0.45) * 90 : 0;
      drawShadow(ctx, x, y, b.r * k);
      ctx.save(); ctx.translate(x, y - h);
      if (b.sq) { ctx.rotate(b.sqa); ctx.scale(1 - b.sq, 1 + b.sq); ctx.rotate(-b.sqa); }
      ctx.scale(k, k); ctx.rotate(b.roll);
      put(ctx, candySprite(b.val), 0, 0);
      ctx.restore();
      if (k > 0.8 && b.val > 1) {
        if (b.val === 4) {
          const p = 1 + Math.sin(clock * 6) * 0.12;
          ctx.strokeStyle = '#FFF6B0'; ctx.lineWidth = 5; ctx.lineCap = 'round';
          for (let i = 0; i < 6; i++) { const a = clock * 1.4 + i * TAU / 6; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (CR + 9) * p, y - h + Math.sin(a) * (CR + 9) * p); ctx.lineTo(x + Math.cos(a) * (CR + 18) * p, y - h + Math.sin(a) * (CR + 18) * p); ctx.stroke(); }
        }
        D.text(ctx, '+' + b.val * (isFinal ? 2 : 1), x, y - h + 1, { size: CR, color: '#FFF', outline: 6, outlineColor: INK });
      } else if (k > 0.8 && isFinal) D.text(ctx, '+2', x, y - h + 1, { size: CR, color: '#FFF', outline: 6, outlineColor: INK });
    }

    function drawBall(ctx, b, tags) {
      let k = 1, x = b.x, y = b.y;
      if (b.gone) { if (!b.pot || b.potT > 0.5) return; const u = b.potT / 0.5; k = 1 - u * u; x += (b.pot.x - x) * Math.min(1, u * 2.5); y += (b.pot.y - y) * Math.min(1, u * 2.5); }
      if (k < 0.05) return;
      const h = b.drop > 0 ? Math.min(1, b.drop / 0.8) * 150 : 0;
      drawShadow(ctx, x, y, R * k * (1 - h / 500));
      // след быстрого шара
      const v = Math.hypot(b.vx, b.vy);
      if (v > 420 && !b.gone) {
        const nx = b.vx / v, ny = b.vy / v, len = Math.min(110, (v - 420) * 0.1 + 12);
        ctx.strokeStyle = b.p.color; ctx.lineCap = 'round';
        ctx.globalAlpha = 0.35; ctx.lineWidth = R * 1.5; ctx.beginPath(); ctx.moveTo(x - nx * R * 0.4, y - ny * R * 0.4); ctx.lineTo(x - nx * len, y - ny * len); ctx.stroke();
        ctx.lineWidth = R * 0.7; ctx.beginPath(); ctx.moveTo(x - nx * len, y - ny * len); ctx.lineTo(x - nx * len * 1.7, y - ny * len * 1.7); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.translate(x, y - h);
      if (b.sq) { ctx.rotate(b.sqa); ctx.scale(1 - b.sq, 1 + b.sq); ctx.rotate(-b.sqa); }
      if (b.gone) { ctx.rotate(b.potT * 9); ctx.scale(k, k); }
      put(ctx, shell(b.p.color), 0, 0);
      // посыпка по краю показывает качение и вращение
      ctx.lineCap = 'round'; ctx.lineWidth = 5.5;
      for (let i = 0; i < 4; i++) {
        const a = b.roll + i * TAU / 4;
        ctx.strokeStyle = SPRINK[i]; ctx.beginPath(); ctx.arc(0, 0, R * 0.83, a, a + 0.22); ctx.stroke();
      }
      ctx.translate(-x, -(y - h));
      const j = b.p.jelly;
      if (j) {
        const ox = j.x, oy = j.y;
        // желейка живёт внутри шара и едет вместе с ним
        j.x = x; j.y = y - h + R * 0.06;
        j.draw(ctx, { name: b.gone ? '' : b.p.name, emote: b.emoteT > 0 ? b.emote : null, noShadow: true, ready: state === 'aim' && b.ready, tags });
        j.x = ox; j.y = oy;
      }
      put(ctx, shine, x, y - h);
      ctx.restore();
      if (b.teapot) drawTeapot(ctx, x, y, b.drop);
    }

    function drawTeapot(ctx, x, y, t) {
      const k = clamp((0.8 - t) / 0.18, 0, 1) * clamp(t / 0.18, 0, 1);
      if (k <= 0) return;
      const side = x > CX ? 1 : -1;
      ctx.save();
      ctx.translate(x + side * 76, Math.max(120, y - 150)); ctx.scale(k * side, k); ctx.rotate(-0.45);
      ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.arc(46, 2, 20, -1.6, 1.6); ctx.lineWidth = 16; ctx.stroke(); ctx.lineWidth = 7; ctx.strokeStyle = '#2EC4B6'; ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-30, 6); ctx.quadraticCurveTo(-60, 0, -74, -24); ctx.lineTo(-56, -26); ctx.quadraticCurveTo(-46, -8, -30, -12); ctx.closePath(); ctx.fillStyle = '#2EC4B6'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 4, 44, 36, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -30, 24, 9, 0, 0, TAU); ctx.fillStyle = '#FFF8E7'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -43, 8, 0, TAU); ctx.fillStyle = '#FF4F79'; ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFF'; for (const [a, c] of [[-16, 6], [14, -6], [8, 22]]) { ctx.beginPath(); ctx.arc(a, c, 6, 0, TAU); ctx.fill(); }
      ctx.restore();
    }

    function drawSpinner(ctx) {
      ctx.save(); ctx.translate(CX, CY);
      for (let pass = 0; pass < 2; pass++) {
        ctx.save();
        if (!pass) ctx.translate(7, 12);
        ctx.rotate(spinA);
        for (let arm = 0; arm < 2; arm++) {
          if (!pass) { ctx.fillStyle = 'rgba(43,26,61,0.25)'; D.rr(ctx, -ARM - BAR, -BAR, (ARM + BAR) * 2, BAR * 2, BAR); ctx.fill(); }
          else {
            D.rr(ctx, -ARM - BAR, -BAR, (ARM + BAR) * 2, BAR * 2, BAR); ctx.fillStyle = '#E9A94B'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
            ctx.fillStyle = '#C77F2E';
            for (let x = -ARM; x < ARM - 8; x += 30) ctx.fillRect(x + 4, -BAR + 8, 17, BAR * 2 - 16);
          }
          ctx.rotate(Math.PI / 2);
        }
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(0, 0, 32, 0, TAU); ctx.fillStyle = '#FF4F79'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(-9, -10, 8, 0, TAU); ctx.fillStyle = '#FFF'; ctx.fill();
      // перед залпом — стрелки, куда закрутится
      if (state === 'aim') {
        ctx.scale(1, spinDir); ctx.rotate(clock * 0.8);
        ctx.lineCap = 'round';
        for (let i = 0; i < 2; i++) {
          ctx.rotate(Math.PI);
          ctx.strokeStyle = INK; ctx.lineWidth = 13; ctx.beginPath(); ctx.arc(0, 0, 64, 0.2, 1.5); ctx.stroke();
          ctx.strokeStyle = '#FFF'; ctx.lineWidth = 6; ctx.stroke();
          const a = 1.62, ex = Math.cos(a) * 64, ey = Math.sin(a) * 64;
          ctx.beginPath(); ctx.moveTo(ex - Math.sin(a) * 14, ey + Math.cos(a) * 14); ctx.lineTo(ex + Math.cos(a) * 13, ey + Math.sin(a) * 13); ctx.lineTo(ex - Math.cos(a) * 13, ey - Math.sin(a) * 13); ctx.closePath();
          ctx.fillStyle = '#FFF'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        }
      }
      ctx.restore();
    }

    function drawAim(ctx, b) {
      const cs = Math.cos(b.aim), sn = Math.sin(b.aim), len = 34 + b.pow * 165;
      const x0 = b.x + cs * (R + 4), y0 = b.y + sn * (R + 4), x1 = x0 + cs * len, y1 = y0 + sn * len;
      // резинка рогатки позади шара — чем сильнее, тем дальше оттянута
      const bx = b.x - cs * (R + 6 + b.pow * 34), by = b.y - sn * (R + 6 + b.pow * 34);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(b.x - sn * R, b.y + cs * R); ctx.lineTo(bx, by); ctx.lineTo(b.x + sn * R, b.y - cs * R);
      ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = '#FFF8E7'; ctx.lineWidth = 3.5; ctx.stroke();
      // стрела
      const nx = -sn, ny = cs, w0 = 7, w1 = 9 + b.pow * 8, hd = w1 + 13;
      ctx.beginPath();
      ctx.moveTo(x0 + nx * w0, y0 + ny * w0); ctx.lineTo(x1 + nx * w1, y1 + ny * w1); ctx.lineTo(x1 + nx * hd, y1 + ny * hd);
      ctx.lineTo(x1 + cs * (hd + 4), y1 + sn * (hd + 4)); ctx.lineTo(x1 - nx * hd, y1 - ny * hd); ctx.lineTo(x1 - nx * w1, y1 - ny * w1); ctx.lineTo(x0 - nx * w0, y0 - ny * w0);
      ctx.closePath();
      ctx.fillStyle = b.p.color; ctx.globalAlpha = b.ready ? 1 : 0.92; ctx.fill(); ctx.globalAlpha = 1;
      ctx.lineWidth = 4.5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x0 + cs * 10, y0 + sn * 10); ctx.lineTo(x1 - cs * 4, y1 - sn * 4); ctx.stroke();
    }

    return {
      start() {
        if (G.fx) G.fx.floorY = 1400;
        mine = G.players.map((p) => { const b = makeBall(false); b.p = p; return b; });
        balls = mine.slice();
        const off = rnd(0, TAU);
        G.shuffle(mine).forEach((b, i) => {
          const a = off + i * TAU / N;
          const rx = MAP === 'spin' ? 400 : N === 2 ? 330 : 380, ry = MAP === 'spin' ? 260 : 230;
          b.x = CX + Math.cos(a) * rx; b.y = CY + Math.sin(a) * ry;
          b.aim = a + Math.PI; b.pow = 0.14; b.touched = false;
        });
        refillCandies();
        for (const b of balls) b.drop = 0;
        for (const b of mine) G.place(b.p, b.x, b.y + R * 0.06, { r: Math.round(R * 0.74), spawnAnim: true });
      },

      idle(dt) {
        clock += dt;
        animate(dt, dt);
        if (bannerT > 0) bannerT -= dt;
      },

      update(dt) {
        if (volley === 0) beginAim();
        clock += dt;
        if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
        if (bannerT > 0) bannerT -= dt;
        if (slowCd > 0) slowCd -= dt;
        // красивый удар: миг стоп-кадра и замедление (только внутри этой игры)
        let k = 1;
        if (stopT > 0) { stopT -= dt; k = 0.04; }
        else if (slowT > 0) { slowT -= dt; k = 0.35; }
        const s = dt * k;
        stateT += state === 'roll' ? s : dt;
        for (const b of mine) control(b, dt);

        if (state === 'aim') {
          think();
          const sec = Math.ceil(aimDur - stateT);
          if (sec !== tickSec && sec <= 3 && sec > 0) { tickSec = sec; G.sfx('tick', { vol: 0.3, pitch: 1.5 }); }
          if (stateT >= aimDur || (stateT > 0.8 && mine.every((b) => b.ready))) launch();
        } else if (state === 'roll') {
          const n = Math.max(1, Math.ceil(s / SUB - 1e-6)), h = s / n;
          for (let i = 0; i < n; i++) { step(balls, balls.length, h, spinA, spinW, true); spinA += spinW * h; }
          // затянувшийся залп мягко гасим
          if (stateT > ROLL_MAX - 0.6) { const f = Math.exp(-4.5 * s); for (const b of balls) { b.vx *= f; b.vy *= f; } spinW *= f; }
          let top = 0;
          for (const b of balls) if (!b.gone) top = Math.max(top, b.vx * b.vx + b.vy * b.vy);
          const fallen = balls.every((b) => !b.gone || !b.pot || b.potT > 0.45);
          const calm = top < 40 * 40 && (MAP !== 'spin' || stateT > 1.8);
          if (((calm && stateT > 0.5) || stateT > ROLL_MAX) && fallen) endRoll();
        } else if (state === 'back') {
          if (stateT >= backDur) beginAim();
        } else if (state === 'over') {
          if (stateT >= 1.1) finish();
        }
        animate(s, dt);
      },

      bot(p, dt) {
        const b = mine.find((q) => q.p === p);
        if (!b) return;
        const i = p.inp;
        if (i.a) i.a = false;
        if (i.b) i.b = false;
        i.x = i.y = 0;
        if (state === 'aim') {
          if (b.ready) return;
          if (!b.plan) { b.plan = newPlan(b); b.turnA = b.aim; }
          const P = b.plan, L = G.level;
          const late = stateT > aimDur - 0.45;
          if (!P.set && (late || (P.i >= P.list.length && stateT > P.at - 0.45))) {
            P.set = true;
            const e = (1 - L) * 0.2 + 0.012;
            P.ga = P.a + rnd(-e, e); P.gp = clamp(P.pw * (1 + rnd(-1, 1) * (0.04 + (1 - L) * 0.22)), 0.1, 1);
          }
          // стрелка ездит, пока бот «думает»
          const ga = P.set ? P.ga : P.a + Math.sin(clock * 3 + P.at * 5) * 0.35, gp = P.set ? P.gp : 0.55;
          b.aim += Math.atan2(Math.sin(ga - b.aim), Math.cos(ga - b.aim)) * Math.min(1, dt * 9);
          b.pow += (gp - b.pow) * Math.min(1, dt * 9);
          b.touched = true;
          if (P.set && stateT > P.at) { b.aim = P.ga; b.pow = P.gp; i.a = true; }
        } else if (state === 'roll' && !b.nudged && !b.gone) {
          // увернуться от чашки
          const v = Math.hypot(b.vx, b.vy);
          if (v < 60) return;
          for (const q of POCKETS) {
            const dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy);
            if (d > PR + 40 + v * 0.16 || (dx * b.vx + dy * b.vy) / (d * v || 1) < 0.9) continue;
            if (Math.random() > (0.6 + G.level * 2.4) * dt * 3) continue;
            const side = b.vx * dy - b.vy * dx > 0 ? -1 : 1;
            i.x = -b.vy / v * side * 0.9 - b.vx / v * 0.4; i.y = b.vx / v * side * 0.9 - b.vy / v * 0.4;
            i.b = true;
            break;
          }
        }
      },

      timeUp() { finish(); },

      draw(ctx) {
        drawBg(ctx);
        // вспышка чашки, когда в неё упали
        for (const q of POCKETS) if (q.flash > 0) {
          ctx.globalAlpha = Math.min(1, q.flash); ctx.strokeStyle = q.col; ctx.lineWidth = 10;
          ctx.beginPath(); ctx.arc(q.x, q.y, PR + 12 + (1 - q.flash) * 24, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
        }
        if (MAP === 'spin') drawSpinner(ctx);
        if (state === 'aim' && !G.frozen) for (const b of mine) if (!b.gone) drawAim(ctx, b);
        for (const b of balls) if (b.candy) drawCandy(ctx, b);
        const tags = [];
        const list = mine.slice().sort((a, b) => a.y - b.y);
        for (const b of list) drawBall(ctx, b, tags);
        for (const c of CRUMBS) if (c.t < c.life) {
          const s = c.s * (1 - c.t / c.life * 0.6), cs = Math.cos(c.a) * s, sn = Math.sin(c.a) * s;
          ctx.beginPath(); ctx.moveTo(c.x + cs, c.y + sn); ctx.lineTo(c.x - sn, c.y + cs); ctx.lineTo(c.x - cs, c.y - sn); ctx.lineTo(c.x + sn * 0.6, c.y - cs * 0.6); ctx.closePath();
          ctx.fillStyle = c.c; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke();
        }
        for (const q of RINGS) if (q.t < q.life) {
          const u = q.t / q.life, rr = q.r * (0.35 + 0.65 * G.ease(u));
          ctx.globalAlpha = 1 - u; ctx.strokeStyle = q.c; ctx.lineWidth = 9 * (1 - u) + 2; ctx.lineCap = 'round';
          for (let i = 0; i < 6; i++) { const a = q.ang + i * TAU / 6; ctx.beginPath(); ctx.arc(q.x, q.y, rr, a, a + 0.6); ctx.stroke(); }
          ctx.globalAlpha = 1;
        }
        if (Jelly.drawTags) Jelly.drawTags(ctx, tags);

        // табличка залпа
        if (volley > 0 && !ended) {
          D.panel(ctx, 1190, 18, 380, 46, { r: 13, fill: isFinal ? '#FFE14D' : '#FFF8E7', lw: 3, shadow: false });
          const head = isFinal ? 'Последний ×2' : 'Залп ' + volley;
          if (state === 'aim') {
            const f = clamp(1 - stateT / aimDur, 0, 1);
            D.text(ctx, head + ': целься!', 1340, 36, { size: 23, font: 'hand' });
            D.rr(ctx, 1206, 49, 270, 9, 4); ctx.fillStyle = '#E8DCC0'; ctx.fill();
            if (f > 0.02) { D.rr(ctx, 1206, 49, 270 * f, 9, 4); ctx.fillStyle = f < 0.3 ? '#D7263D' : '#2EC4B6'; ctx.fill(); }
            D.text(ctx, String(Math.max(1, Math.ceil(aimDur - stateT))), 1528, 42, { size: 30, color: f < 0.3 ? '#D7263D' : INK });
          } else D.text(ctx, head + (state === 'roll' ? ': покатились! Б — подкрутка' : ': перезарядка'), 1380, 42, { size: 22, font: 'hand' });
        }
        if (bannerT > 0) D.text(ctx, banner, 800, 300 - Math.max(0, bannerT - 1.2) * 60, { size: 78, color: '#FFE14D', outline: 16 });
        if (state === 'roll' && stateT < 0.55) {
          ctx.globalAlpha = 1 - Math.max(0, stateT - 0.3) / 0.25;
          D.text(ctx, 'Залп!', 800, 450, { size: 96 + stateT * 60, color: '#FFF', outline: 18 });
          ctx.globalAlpha = 1;
        }
      },

      destroy() {
        if (bg) { bg.width = bg.height = 0; bg = null; }
        for (const s of sprites.values()) s.width = s.height = 0;
        sprites.clear(); balls = []; mine = [];
      },
    };
  },
});
