/* ЖЕЛЕЙКИ — повтор лучшего момента раунда.
   Пока идёт игра, картинка (без счёта) 14 раз в секунду ложится маленьким кадром в «плёнку» — один холст 5×8 кадров.
   Плёнок две: на одну пишем, на второй лежит лучший момент; нашёлся момент горячее — плёнки меняются местами.
   Ничего не копируется в память процессора, поэтому видеокарта этого почти не замечает.

   REPLAY.reset()                    — новый раунд
   REPLAY.fresh()                    — новый дубль: запись с чистой плёнки, лучший момент остаётся
   REPLAY.heat(n, who, kind, late)   — стало жарко: kind 'out' | 'score' | 'hit', late 0..1 — близость конца
   REPLAY.grab(dt, ctx, glCanvas)    — после отрисовки игры, до счёта
   REPLAY.end()                      — игра кончилась
   REPLAY.has() / .length() / .info()
   REPLAY.frame(ctx, t, x, y, w, h)  — кадр повтора в момент t секунд */
(function () {
  'use strict';
  const FW = 560, FH = 315, COLS = 5, ROWS = 8, MAX = COLS * ROWS, STEP = 1 / 14;
  const AFTER = 0.95;            // сколько секунд дописываем после самого момента
  const MIN_HEAT = 15, MIN_FRAMES = 14;
  const SLOW = 0.38, FAST = 0.95, SLOW_HALF = 0.3;   // вокруг момента — замедление
  const VW = 1600, VH = 900;

  let rec = null, other = null, best = null, back = null, dead = false;
  let heat = 0, acc = 0, pending = null, whoW = 0, who = null, kind = 'hit';

  function pool() {
    const c = document.createElement('canvas');
    c.width = FW * COLS; c.height = FH * ROWS;
    const x = c.getContext('2d', { alpha: false });
    x.imageSmoothingQuality = 'low';
    return { c, x, n: 0 };       // n — сколько кадров записано всего (место на плёнке = n % MAX)
  }

  const R = {
    on: true,
    reset() { best = null; R.fresh(); },
    fresh() { if (rec) rec.n = 0; heat = 0; acc = 0; pending = null; whoW = 0; who = null; kind = 'hit'; },

    // плёнки заводим заранее, под шторкой: два больших холста посреди игры — заметная заминка
    prepare(ctx, gl) {
      if (!R.on || dead) return;
      if (ctx && (!rec || !rec.n)) {   // первый снимок сцены тоже дорогой — делаем пробный и забываем
        try { shoot(ctx, gl); } catch (e) { dead = true; return; }
        rec.n = 0;
      }
      if (rec) return;
      rec = pool(); other = pool();
      for (const f of [rec, other]) { f.x.fillStyle = '#FBE7CF'; f.x.fillRect(0, 0, f.c.width, f.c.height); }
    },

    heat(n, p, k, late) {
      if (!R.on || dead || !(n > 0)) return;
      heat += n * (1 + 0.35 * (late || 0));
      if (p && n >= whoW) { who = p; whoW = n; kind = k || 'hit'; }
    },

    grab(dt, ctx, gl) {
      if (!R.on || dead) return;
      const f = Math.exp(-dt / 0.45);
      heat *= f; whoW *= f;
      acc += dt;
      if (acc >= STEP) {
        acc = Math.min(acc - STEP, STEP);
        try { shoot(ctx, gl); } catch (e) { dead = true; console.warn('повтор выключен:', e); return; }
      }
      // горячее прежнего рекорда — запоминаем кадр; момент может ещё разгореться
      const bar = Math.max(MIN_HEAT, best ? best.heat * 1.1 : 0);
      if (heat > bar && (!pending || heat > pending.heat * 1.1) && rec && rec.n >= MIN_FRAMES * 0.6) {
        pending = { heat, at: rec.n - 1, left: pending ? Math.max(pending.left, AFTER * 0.8) : AFTER, who, kind };
      }
      if (pending && (pending.left -= dt) <= 0) cut();
    },

    // последний удар раунда игра заканчивает сразу — кадров «после» нет, показываем, что к нему привело
    end() {
      if (!R.on || dead || !rec) return;
      if (!pending && heat > Math.max(MIN_HEAT, best ? best.heat * 1.1 : 0)) pending = { heat, at: rec.n - 1, left: 0, who, kind };
      if (pending) cut();
    },
    has() { return !!(best && R.on && !dead); },
    info() { return best; },
    length() { return best ? best.dur : 0; },

    frame(ctx, t, x, y, w, h) {
      if (!best) return;
      // t экрана → номер кадра: у самого момента время течёт медленнее
      const m = best.mark, a = Math.max(0, m - SLOW_HALF), b = Math.min(best.sec, m + SLOW_HALF), ta = a / FAST, tb = ta + (b - a) / SLOW;
      const s = t < ta ? t * FAST : t < tb ? a + (t - ta) * SLOW : b + (t - tb) * FAST;
      const k = Math.max(0, Math.min(best.count - 1, s / STEP)), i = Math.floor(k), mix = k - i;
      put(ctx, i, x, y, w, h);
      if (mix > 0.05 && i + 1 < best.count) { const g = ctx.globalAlpha; ctx.globalAlpha = g * mix; put(ctx, i + 1, x, y, w, h); ctx.globalAlpha = g; }
      return t >= ta && t < tb;
    },
  };

  function put(ctx, i, x, y, w, h) {
    const j = (best.from + i) % MAX;
    // полпикселя внутрь, чтобы не просвечивал сосед по плёнке
    ctx.drawImage(best.film.c, (j % COLS) * FW + 0.5, ((j / COLS) | 0) * FH + 0.5, FW - 1, FH - 1, x, y, w, h);
  }

  function shoot(ctx, gl) {
    if (!rec) R.prepare();
    const i = rec.n % MAX, dx = (i % COLS) * FW, dy = ((i / COLS) | 0) * FH, x = rec.x, c = ctx.canvas;
    // где на холсте лежит поле 1600×900 (без дрожания за край)
    const m = ctx.getTransform(), sw = Math.min(c.width, VW * m.a), sh = Math.min(c.height, VH * m.d);
    const sx = Math.max(0, Math.min(c.width - sw, m.e)), sy = Math.max(0, Math.min(c.height - sh, m.f));
    if (gl) {
      const kx = gl.width / c.width, ky = gl.height / c.height;
      x.drawImage(gl, sx * kx, sy * ky, sw * kx, sh * ky, dx, dy, FW, FH);
    } else {
      if (!back) {
        back = document.createElement('canvas'); back.width = FW; back.height = FH;
        const bx = back.getContext('2d', { alpha: false });
        bx.fillStyle = '#FBE7CF'; bx.fillRect(0, 0, FW, FH);
        try { if (window.BACKDROP) bx.drawImage(BACKDROP.render(VW, VH, FW / VW), 0, 0, FW, FH); } catch (e) { /* хватит и ровной стены */ }
      }
      x.drawImage(back, dx, dy);
    }
    x.drawImage(c, sx, sy, sw, sh, dx, dy, FW, FH);
    rec.n++;
  }

  // момент закончился: эта плёнка теперь лучшая, пишем дальше на другую
  function cut() {
    const count = Math.min(rec.n, MAX), from = rec.n - count;
    const p = pending; pending = null;
    if (count < MIN_FRAMES) return;
    const film = rec;
    rec = other; rec.n = 0; other = film;
    const sec = (count - 1) * STEP, mark = Math.max(0, Math.min(sec, (p.at - from) * STEP));
    const slow = Math.min(sec, mark + SLOW_HALF) - Math.max(0, mark - SLOW_HALF);
    best = { film, from, count, heat: p.heat, who: p.who, kind: p.kind, sec, mark, dur: (sec - slow) / FAST + slow / SLOW };
  }

  window.REPLAY = R;
})();
