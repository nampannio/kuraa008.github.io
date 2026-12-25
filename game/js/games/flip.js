/* Мини-игра «Вверх тормашками»: внутри длинного кухонного шкафа желейки сами бегут вправо,
   единственная кнопка переворачивает притяжение — пол становится потолком и наоборот.
   Дыры, ступеньки и средние полки собраны из проходимых кусков; упал или отстал — пузырь вернёт.
   Физика идёт шагами по 1/120 с, поэтому одинакова при 30 и 60 кадрах. */
ZH.registerGame({
  id: 'flip',
  name: 'Вверх тормашками',
  goal: 'Жми — и падай на потолок! Не провались в дыру, собирай ягоды и держись впереди.',
  controls: 'Одна кнопка: перевернуть притяжение (когда стоишь на полу или потолке). Приземлишься на соседа — шлёп!',
  pad: { layout: 'tap', a: 'Перевернись' },
  time: 70,
  elimination: false,
  showScores: true,
  maps: [
    { id: 'classic', name: 'Шкаф' },
    { id: 'ice', name: 'Морозилка' },
    { id: 'jelly', name: 'Буфет с резинками' },
  ],

  create(G) {
    const D = G.draw, INK = G.INK, TAU = Math.PI * 2;
    const clamp = G.clamp, rnd = G.rand;
    const map = G.map === 'ice' || G.map === 'jelly' ? G.map : 'classic';
    const ICE = map === 'ice', BOUNCE = map === 'jelly';
    const FY = 768, CY = 142, MID = 455;          // пол, потолок, средняя полка
    const R = 38, HW = 28, HH = 36;
    const STEP = 1 / 120, GRAV = 4200, VMAX = 1250;
    const V0 = 330, V1 = 500, FINAL = 15;
    const LEAD = 880;                              // правее не убежать: впереди всегда видно ≥1,4 с пути

    /* ---------- куски уровня ----------
       w — ширина; fh/ch — дыры в полу/потолке; fs/cs — ступеньки [от, до, высота];
       m — средние полки [от, до]; b — ряды ягод [x, 'f'|'c'|'m']; j — резинки [x, 'f'|'c'] (только «Буфет»);
       t — сложность 0..2 */
    const CHUNKS = [
      { t: 0, w: 700, b: [[200, 'f'], [480, 'c']], j: [[400, 'f']] },
      { t: 0, w: 900, fh: [[380, 600]], b: [[420, 'c']], j: [[200, 'f']] },
      { t: 0, w: 900, ch: [[380, 600]], b: [[420, 'f']], j: [[200, 'c']] },
      { t: 0, w: 800, fs: [[420, 540, 100]], b: [[420, 'c']], j: [[190, 'f']] },
      { t: 0, w: 800, cs: [[420, 540, 100]], b: [[420, 'f']], j: [[190, 'c']] },
      { t: 0, w: 1100, m: [[300, 750]], b: [[450, 'm'], [850, 'f']] },
      { t: 1, w: 1200, fh: [[300, 500]], ch: [[800, 1000]], b: [[350, 'c'], [830, 'f']], j: [[140, 'f']] },
      { t: 1, w: 1000, fs: [[330, 450, 80], [450, 580, 160]], b: [[420, 'c']] },
      { t: 1, w: 1000, cs: [[330, 450, 80], [450, 580, 160]], b: [[420, 'f']] },
      { t: 1, w: 1500, cs: [[250, 520, 180]], fs: [[950, 1220, 180]], b: [[330, 'f'], [1030, 'c']] },
      { t: 1, w: 1200, m: [[260, 940]], fh: [[420, 820]], b: [[480, 'm'], [560, 'c']] },
      { t: 1, w: 1200, fh: [[250, 370], [520, 640], [790, 910]], b: [[380, 'c'], [700, 'c']], j: [[100, 'f']] },
      { t: 1, w: 1200, ch: [[250, 370], [520, 640], [790, 910]], b: [[380, 'f'], [700, 'f']], j: [[100, 'c']] },
      { t: 2, w: 1700, fh: [[280, 450], [1180, 1350]], ch: [[750, 920]], b: [[320, 'c'], [760, 'f'], [1200, 'c']] },
      { t: 2, w: 1400, m: [[120, 1150]], fh: [[460, 920]], ch: [[460, 920]], b: [[560, 'm'], [760, 'm']] },
      { t: 2, w: 1500, fs: [[480, 590, 210]], cs: [[1060, 1170, 210]], b: [[470, 'c'], [1060, 'f']] },
      { t: 2, w: 2000, fh: [[300, 560], [1500, 1750]], ch: [[950, 1200]], b: [[380, 'c'], [1000, 'f'], [1560, 'c']] },
      { t: 2, w: 1600, m: [[350, 750], [1000, 1350]], fh: [[380, 720]], ch: [[1030, 1320]], b: [[470, 'm'], [1100, 'm']] },
    ];

    /* ---------- уровень ---------- */
    const solids = [], holes = [], berries = [], bouncers = [], icicles = [];
    let levelEnd = 0, first = 0, berryFirst = 0;

    function cut(a, b, gaps) {                      // [a, b] минус дыры
      const out = [];
      let x = a;
      for (const g of gaps || []) { if (g[0] > x) out.push([x, g[0]]); x = g[1]; }
      if (x < b) out.push([x, b]);
      return out;
    }
    const base = { f: null, c: null };
    function addBase(side, x0, x1) {                // соседние доски склеиваем в одну
      const last = base[side];
      if (last && Math.abs(last.x1 - x0) < 1 && x1 - last.x0 < 2400) { last.x1 = x1; return; }
      const s = side === 'f' ? { x0, x1, y0: FY, y1: FY + 160, mat: 'plank', side: 1 } : { x0, x1, y0: CY - 160, y1: CY, mat: 'plank', side: -1 };
      solids.push(s); base[side] = s;
    }
    function addChunk(ch, x) {
      for (const g of cut(0, ch.w, ch.fh)) addBase('f', x + g[0], x + g[1]);
      for (const g of cut(0, ch.w, ch.ch)) addBase('c', x + g[0], x + g[1]);
      for (const h of ch.fh || []) holes.push({ x0: x + h[0], x1: x + h[1], side: 1 });
      for (const h of ch.ch || []) holes.push({ x0: x + h[0], x1: x + h[1], side: -1 });
      for (const s of ch.fs || []) solids.push({ x0: x + s[0], x1: x + s[1], y0: FY - s[2], y1: FY, mat: 'waffle', side: 1 });
      for (const s of ch.cs || []) solids.push({ x0: x + s[0], x1: x + s[1], y0: CY, y1: CY + s[2], mat: 'waffle', side: -1 });
      for (const s of ch.m || []) solids.push({ x0: x + s[0], x1: x + s[1], y0: MID - 24, y1: MID + 24, mat: 'cheese', side: 0 });
      for (const b of ch.b || []) {
        const y = b[1] === 'f' ? FY - 44 : b[1] === 'c' ? CY + 44 : MID - 68;
        for (let i = 0; i < 3; i++) berries.push({ x: x + b[0] + i * 70, y, got: false, gold: false, ph: i * 0.9 });
      }
      if (BOUNCE) for (const j of ch.j || []) bouncers.push({ x0: x + j[0], x1: x + j[0] + 100, side: j[1] === 'f' ? 1 : -1, t: 0 });
      if (ICE && x > 1500) {
        const k = ch.t >= 2 ? 3 : 2;
        for (let i = 0; i < k; i++) {
          const ix = x + ch.w * (i + 0.5) / k + rnd(-90, 90);
          if (!(ch.ch || []).some((h) => ix - x > h[0] - 40 && ix - x < h[1] + 40) && !(ch.cs || []).some((h) => ix - x > h[0] - 40 && ix - x < h[1] + 40))
            icicles.push({ x: ix, y: CY, vy: 0, state: 0, t: 0 });
        }
      }
    }
    function build() {
      let x = 0;
      const flat = (w) => { addChunk({ t: 0, w }, x); x += w; };
      flat(1900);
      const bags = [[], [], []];
      let last = null, n = 0;
      while (x < 36000) {
        const tier = n < 4 ? 0 : n < 11 ? (n % 3 === 0 ? 0 : 1) : (n % 3 === 0 ? 1 : 2);
        const bag = bags[tier];
        if (!bag.length) bag.push(...G.shuffle(CHUNKS.filter((c) => c.t === tier)));
        let c = bag.pop();
        if (c === last && bag.length) { bag.unshift(c); c = bag.pop(); }
        addChunk(c, x); x += c.w; last = c; n++;
        if (n % 9 === 5) berries.push({ x: x + 150, y: MID, got: false, gold: true, ph: 0 });
        flat(tier === 2 ? 260 : 320);
      }
      levelEnd = x;
      solids.sort((a, b) => a.x0 - b.x0);
      berries.sort((a, b) => a.x - b.x);
    }

    /* ---------- физика одного тела (общая для игроков и для того, как боты смотрят вперёд) ---------- */
    // возвращает биты: 1 — приземлился, 2 — упёрся, 4 — резинка
    function step(s, v, h) {
      let ev = 0;
      const was = s.ground;
      s.vy = clamp(s.vy + s.g * GRAV * h, -VMAX, VMAX);
      s.x += (v + s.rel) * h;
      for (let i = first; i < solids.length; i++) {
        const q = solids[i];
        if (q.x0 >= s.x + HW) break;
        if (q.x1 <= s.x - HW || s.y + HH <= q.y0 + 0.5 || s.y - HH >= q.y1 - 0.5) continue;
        // чуть-чуть не дотянул до края — запрыгиваем на него, а не упираемся
        const up = s.y + HH - q.y0, dn = q.y1 - (s.y - HH);
        if (s.g > 0 && up <= 16) s.y = q.y0 - HH;
        else if (s.g < 0 && dn <= 16) s.y = q.y1 + HH;
        else if (s.x - HW < q.x0) { s.x = q.x0 - HW; s.rel = Math.min(0, s.rel); ev |= 2; }
      }
      const vy = s.vy;
      s.y += s.vy * h;
      s.ground = false;
      for (let i = first; i < solids.length; i++) {
        const q = solids[i];
        if (q.x0 >= s.x + HW - 1) break;
        if (q.x1 <= s.x - HW + 1 || s.y + HH <= q.y0 || s.y - HH >= q.y1) continue;
        if (vy > 0) s.y = q.y0 - HH; else s.y = q.y1 + HH;
        if (vy * s.g > 0) { s.ground = true; if (!was) { ev |= 1; s.land = Math.abs(vy); } }
        s.vy = 0;
      }
      if (s.ground) s.coyote = 0.09; else s.coyote -= h;
      if (s.ground && BOUNCE) for (const b of bouncers) {
        if (b.side === s.g && s.x > b.x0 - 10 && s.x < b.x1 + 10 && (s.g > 0 ? s.y + HH > FY - 4 : s.y - HH < CY + 4)) {
          s.g = -s.g; s.vy = s.g * 760; s.ground = false; s.coyote = 0; ev |= 4; s.hitBounce = b;
          break;
        }
      }
      return ev;
    }
    const lost = (s) => (s.y > FY + 100 && s.g > 0) || (s.y < CY - 100 && s.g < 0) || s.y > 1000 || s.y < -80;
    function flipBody(s) { s.g = -s.g; s.vy = s.g * 260; s.ground = false; s.coyote = 0; }

    /* ---------- заглянуть вперёд ---------- */
    const probe = {};
    // что будет, если перевернуться через tau секунд (tau < 0 — не переворачиваться)
    function look(d, v, tau, T) {
      const s = probe;
      s.x = d.x; s.y = d.y; s.vy = d.vy; s.g = d.g; s.ground = d.ground; s.coyote = d.coyote; s.rel = 0;
      const h = 1 / 60;
      let t = 0, stuck = 0, flipped = tau < 0;
      while (t < T) {
        if (!flipped && t >= tau && (s.ground || s.coyote > 0)) { flipBody(s); flipped = true; }
        if (step(s, v, h) & 2) stuck += h;
        t += h;
        if (lost(s)) return t - 100 - stuck * 40;
      }
      // в конце должна быть опора впереди, а не дыра
      if (!s.ground) {
        for (let k = 0; k < 40 && !s.ground; k++) { step(s, v, h); if (lost(s)) return T - 60 - stuck * 40; }
      }
      return 10 - stuck * 40;
    }

    /* ---------- игроки ---------- */
    let shout = 0, camX = 0, speed = V0, clock = 0, acc = 0, final = false, ended = false;
    const list = () => G.players;
    const popup = (t, x, y, c) => G.popup(t, clamp(x, 90, 1510), clamp(y, 150, 780), c);

    function doFlip(p) {
      const d = p.data;
      flipBody(d);
      d.buf = 0; d.flips++;
      G.sfx('whoosh', { vol: p.bot ? 0.07 : 0.3, pitch: d.g < 0 ? 1.35 : 1.05 });
      G.burst('dust', d.x - camX, d.y - d.g * HH, { n: 4, power: 0.35 });
      if (p.jelly) { p.jelly.squash(0.25); }
    }
    function die(p, why) {
      const d = p.data;
      const sx = clamp(d.x - camX, 30, 1570), sy = clamp(d.y, CY - 20, FY + 30);
      const loss = Math.min(p.score, clamp(Math.round(p.score * 0.1), 3, 12));
      p.score -= loss;
      d.down = 1.5; d.falls++;
      d.sx = sx; d.g = d.y > MID ? 1 : -1;
      G.burst('drops', sx, sy, { color: p.color, n: 14, power: 0.9 });
      popup(why, sx + 40, sy - d.g * 90, '#D7263D');
      if (loss) popup('−' + loss, sx + 40, sy - d.g * 40, '#D7263D');
      G.sfx('slurp', { vol: 0.4, pitch: 0.9 }); G.buzz(p, 200); G.shake(5);
    }
    function toBubble(p) {
      const d = p.data;
      d.bub = 1.1; d.x = camX + 200; d.y = MID; d.vy = 0; d.rel = 0; d.ground = false; d.coyote = 0; d.hold = 0; d.flat = 0;
      let n = 0;
      for (const o of list()) if (o !== p && o.data.bub > 0) n++;
      d.x += n * 80;
      G.sfx('plop', { vol: 0.45, pitch: 1.5 });
    }
    function pop(p) {
      const d = p.data;
      d.bub = 0; d.inv = 1.2; d.vy = 0;
      G.burst('ring', d.x - camX, d.y, { radius: 100, flat: 1, color: '#FFFFFF' });
      G.sfx('pop', { vol: 0.4, pitch: 0.9 });
    }
    function control(p, dt) {
      const d = p.data, press = !G.frozen && p.inp.aPressed;
      d.inv = Math.max(0, d.inv - dt); d.flat = Math.max(0, d.flat - dt); d.buf -= dt; d.stomped -= dt;
      if (d.down > 0) {
        if (press) { d.g = -d.g; G.sfx('blip', { vol: 0.25, pitch: d.g < 0 ? 1.4 : 1 }); }
        d.down -= dt;
        if (d.down <= 0) toBubble(p);
        return;
      }
      if (d.bub) {
        d.bub -= dt;
        if (press) { pop(p); return; }
        if (d.bub <= 0) {
          // лопаемся там, где есть куда приземлиться (чуть подождав, если впереди пусто)
          let safe = look(d, speed, -1, 0.9) > -10;
          if (!safe) { d.g = -d.g; safe = look(d, speed, -1, 0.9) > -10; if (!safe) d.g = -d.g; }
          if (safe || d.bub < -1.5) pop(p);
          else if (d.bub > -0.0001) d.bub = -0.0001;
        }
        return;
      }
      if (press) d.buf = 0.16;
      if (d.buf > 0 && (d.ground || d.coyote > 0) && !(d.hold > 0)) doFlip(p);
    }

    function unstick(d) {                          // после толчка соседом не остаться внутри полки
      for (let i = first; i < solids.length; i++) {
        const q = solids[i];
        if (q.x0 >= d.x + HW) break;
        if (q.x1 <= d.x - HW || d.y + HH <= q.y0 + 0.5 || d.y - HH >= q.y1 - 0.5) continue;
        const up = d.y + HH - q.y0, dn = q.y1 - (d.y - HH), lf = d.x + HW - q.x0;
        if (up <= dn && up <= lf) d.y = q.y0 - HH;
        else if (dn <= lf) d.y = q.y1 + HH;
        else d.x = q.x0 - HW;
      }
    }
    const solidBody = (d) => !(d.down > 0) && !d.bub && !(d.inv > 0.7);
    function stomp(p, q, ny) {                      // p приземлился на q
      const a = p.data, b = q.data;
      b.flat = 0.55; b.rel = ICE ? -330 : -230; b.stomped = 0.6; b.hold = 0.07; a.hold = 0.07;
      a.vy = -ny * 520; a.stomped = 0.3; a.rel += 40;
      const x = (a.x + b.x) / 2 - camX, y = (a.y + b.y) / 2;
      G.burst('stars', x, y, { n: 8, power: 0.75 });
      G.burst('drops', x, y, { color: q.color, n: 6, power: 0.5 });
      G.sfx('splat', { vol: 0.5, pitch: 1.3 }); G.buzz(p, 80); G.buzz(q, 140); G.shake(6);
      if (p.jelly) p.jelly.poke(0, -ny, 0.6);
      if (q.jelly) { q.jelly.squash(1); q.jelly.poke(0, ny, 1); }
      const bonus = final ? 4 : 2;
      p.score += bonus; a.stomps++;
      if (clock > shout) { shout = clock + 0.7; popup(G.pick(['Шлёп!', 'Плюх!', 'Хрясь!']) + ' +' + bonus, x, y - 70, '#E8622A'); }
    }
    function crowd() {
      const ps = list();
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i], a = p.data;
        if (!solidBody(a)) continue;
        for (let j = i + 1; j < ps.length; j++) {
          const q = ps[j], b = q.data;
          if (!solidBody(b)) continue;
          const dx = b.x - a.x, dy = b.y - a.y, W2 = HW * 2, H2 = HH * 2 - 6;
          if (dx > W2 || dx < -W2 || dy > H2 || dy < -H2) continue;
          const ox = W2 - Math.abs(dx), oy = H2 - Math.abs(dy);
          const sx = dx > 0 ? 1 : dx < 0 ? -1 : (i % 2 ? 1 : -1), sy = dy > 0 ? 1 : -1;
          const closing = (a.vy - b.vy) * sy;
          if (closing > 420 && Math.abs(dx) < W2 * 0.85) {
            // кто быстрее летит навстречу другому, тот и шлёпнул
            const aHits = a.vy * sy > -b.vy * sy;
            if (aHits && !(b.stomped > 0) && !(b.inv > 0)) { stomp(p, q, sy); continue; }
            if (!aHits && !(a.stomped > 0) && !(a.inv > 0)) { stomp(q, p, -sy); continue; }
          }
          if (ox < oy * 1.3) {
            const m = Math.min(ox / 2, 4);
            a.x -= sx * m; b.x += sx * m;
            const va = a.rel, vb = b.rel;
            if ((va - vb) * sx > 0) {
              a.rel = vb * 0.9 - sx * 12; b.rel = va * 0.9 + sx * 12;
              if (Math.abs(va - vb) > 150) { bump(p, q, sx, 0, Math.abs(va - vb)); }
            }
          } else {
            const m = Math.min(oy / 2, 5);
            a.y -= sy * m; b.y += sy * m;
            if (closing > 0) {
              const avg = (a.vy + b.vy) / 2;
              a.vy = avg; b.vy = avg;
              if (closing > 250) bump(p, q, 0, sy, closing);
              // стоять на соседе тоже можно: есть опора — можно перевернуться
              if (sy === a.g) a.coyote = 0.09;
              if (-sy === b.g) b.coyote = 0.09;
            }
          }
          unstick(a); unstick(b);
        }
      }
    }
    function bump(p, q, nx, ny, imp) {
      if (p.data.bumpT > clock || q.data.bumpT > clock) return;
      p.data.bumpT = q.data.bumpT = clock + 0.25;
      const k = clamp(imp / 700, 0.25, 0.8);
      if (p.jelly) p.jelly.poke(-nx, -ny, k);
      if (q.jelly) q.jelly.poke(nx, ny, k);
      G.sfx('bump', { vol: 0.15 + k * 0.3, pitch: 1.3 });
    }

    // у каждого своё место в забеге по порядку: идущие следом держатся позади, а не слипаются в кучу
    const row = [];
    function places() {
      row.length = 0;
      for (const p of list()) if (!(p.data.down > 0) && !p.data.bub) row.push(p.data);
      row.sort((a, b) => b.x - a.x);
      const gap = row.length > 4 ? 78 : 120;
      for (let i = 0; i < row.length; i++) row[i].slot = LEAD - i * gap;
    }
    function physics(h) {
      const t = G.time;
      speed = V0 + (V1 - V0) * clamp(t / 60, 0, 1);
      clock += h;
      camX += speed * h;
      places();
      while (first < solids.length && solids[first].x1 < camX - 300) first++;
      while (berryFirst < berries.length && berries[berryFirst].x < camX - 100) berryFirst++;
      for (const p of list()) {
        const d = p.data;
        if (d.down > 0) continue;
        if (d.bub) { d.x += speed * h; d.y = MID + Math.sin(clock * 5) * 14; continue; }
        const sx = d.x - camX;
        // чем дальше отстал от своего места, тем бодрее нагоняет; выскочил вперёд — притормаживает
        const off = d.slot - sx;
        let want = off > 0 ? Math.min(115, 10 + off * 0.45) : Math.max(-60, off * 0.8);
        if (d.flat > 0) want -= 60;
        d.rel += (want - d.rel) * Math.min(1, h * (ICE ? 1.3 : 4));
        d.x = Math.min(d.x, camX + LEAD + 70);
        if (d.hold > 0) { d.hold -= h; d.x += speed * h; continue; }
        const ev = step(d, speed, h);
        if (ev & 1 && d.land > 500) {
          const k = clamp(d.land / 1300, 0.2, 1);
          if (p.jelly) p.jelly.squash(k);
          G.burst('dust', d.x - camX, d.y + d.g * HH, { n: 6, power: k * 0.7 });
          G.sfx('bump', { vol: 0.1 + k * 0.12, pitch: 0.9 });
          if (ICE) d.rel += 55;                       // на льду после приземления несёт вперёд
        }
        if (ev & 2 && d.wall <= clock) {
          d.wall = clock + 0.6;
          if (p.jelly) p.jelly.poke(-1, 0, 0.75);
          G.burst('stars', d.x - camX + HW, d.y, { n: 4, power: 0.45 });
          G.sfx('clunk', { vol: 0.35, pitch: 1.2 }); G.buzz(p, 80);
        } else if (ev & 2) d.wall = Math.max(d.wall, clock + 0.15);
        if (ev & 4) {
          d.hitBounce.t = 0.3;
          G.sfx('boing', { vol: 0.45, pitch: 1.1 }); G.buzz(p, 60);
          if (p.jelly) p.jelly.squash(0.8);
          popup('Боинг!', d.x - camX, d.y, '#8A2BE2');
        }
        if (lost(d)) die(p, G.pick(['Ой, дыра!', 'А-а-а!', 'Бульк!']));
        else if (d.x - camX < -20) die(p, 'Отстал!');
      }
      crowd();
      // ягоды
      for (let i = berryFirst; i < berries.length; i++) {
        const b = berries[i];
        if (b.x > camX + 1600) break;
        if (b.got) continue;
        for (const p of list()) {
          const d = p.data;
          if (d.down > 0 || d.bub) continue;
          if (Math.abs(d.x - b.x) > HW + 18 || Math.abs(d.y - b.y) > HH + 18) continue;
          const n = (b.gold ? 8 : 1) * (final ? 2 : 1);
          b.got = true; p.score += n; d.got += n;
          G.sfx(b.gold ? 'coin' : 'pop', { vol: b.gold ? 0.5 : 0.2, pitch: 1.3 + Math.random() * 0.4 });
          G.burst('stars', b.x - camX, b.y, { n: b.gold ? 10 : 2, power: b.gold ? 0.8 : 0.3, scale: 0.6 });
          if (b.gold) popup('Мёд! +' + n, b.x - camX, b.y - 60, '#C98A00');
          break;
        }
      }
      if (ICE) ice(h);
    }
    function ice(h) {
      for (let i = icicles.length - 1; i >= 0; i--) {
        const c = icicles[i], sx = c.x - camX;
        if (sx < -60) { icicles.splice(i, 1); continue; }
        if (sx > 1700) continue;
        if (c.state === 0 && sx < 1120) { c.state = 1; c.t = 0.8; }
        else if (c.state === 1) {
          c.t -= h;
          if (c.t <= 0) { c.state = 2; G.sfx('crack', { vol: 0.25, pitch: 1.6 }); }
        } else if (c.state === 2) {
          c.vy += 2600 * h; c.y += c.vy * h;
          const tip = c.y + 86;
          let gone = false;
          for (const p of list()) {
            const d = p.data;
            if (!solidBody(d) || d.inv > 0) continue;
            if (Math.abs(d.x - c.x) > HW + 12 || Math.abs(d.y - (c.y + 45)) > HH + 40) continue;
            d.rel = -330; d.flat = 0.7; d.hold = 0.09; d.inv = 0.6; gone = true;
            if (p.jelly) { p.jelly.poke(0, 1, 1); p.jelly.squash(0.9); }
            G.buzz(p, 150); G.shake(5); popup('Дзынь!', d.x - camX, d.y - 70, '#2C6E9E');
            break;
          }
          if (!gone) for (let k = first; k < solids.length; k++) {
            const q = solids[k];
            if (q.x0 > c.x) break;
            if (q.x1 > c.x && tip > q.y0 && c.y < q.y0 && q.y0 > CY + 1) { gone = true; break; }
          }
          if (gone) { G.burst('drops', sx, Math.min(tip, FY), { color: '#CDEBFF', n: 10, power: 0.7 }); G.sfx('crack', { vol: 0.3, pitch: 1.9 }); }
          if (gone || c.y > 920) icicles.splice(i, 1);
        }
      }
    }

    // впереди капают очки: первому по дорожке побольше, последнему ничего
    const rank = [];
    function trickle(dt) {
      rank.length = 0;
      for (const p of list()) if (!(p.data.down > 0) && !p.data.bub) rank.push(p);
      rank.sort((a, b) => b.data.x - a.data.x);
      const n = Math.max(1, list().length - 1);
      for (let i = 0; i < rank.length; i++) {
        const d = rank[i].data;
        d.acc += dt * Math.max(0, 1 - i / n) * 0.8 * (final ? 2 : 1);
        while (d.acc >= 1) { d.acc -= 1; rank[i].score++; }
      }
    }

    /* ---------- боты ---------- */
    function bot(p, dt) {
      const d = p.data, inp = p.inp, LV = G.level;
      inp.x = 0; inp.y = 0; inp.b = false;
      const was = inp.a;
      inp.a = false;
      if (d.x == null || was) return;
      d.think -= dt; d.nap -= dt; d.calm -= dt;
      if (d.down > 0) return;
      if (d.bub) { if (d.bub < 0.7 - LV * 0.4 && look(d, speed, -1, 0.9) > 5 && Math.random() < dt * (3 + LV * 8)) inp.a = true; return; }
      if (d.think > 0 || d.nap > 0 || !(d.ground || d.coyote > 0)) return;
      d.think = 0.03 + (1 - LV) * 0.09 + Math.random() * 0.03;
      const stay = look(d, speed, -1, 0.95);
      if (stay > 9) {
        d.seen = false;
        // всё спокойно: иногда перепрыгнуть за ягодами или шлёпнуть соседа
        if (d.calm > 0) return;
        d.calm = 0.35 + Math.random() * 0.5;
        let want = 0;
        for (let i = berryFirst; i < berries.length; i++) {
          const b = berries[i];
          if (b.x > d.x + 560) break;
          if (b.got || b.x < d.x + 120) continue;
          if (Math.abs(b.y - d.y) > 250) want += 0.3; else want -= 0.3;
        }
        for (const o of list()) if (o !== p && Math.abs(o.data.x - d.x - 90) < 110 && (o.data.y - d.y) * -d.g > 250) want += 0.25;
        if (Math.random() < want * (0.3 + LV) && look(d, speed, 0, 1.3) > 9) inp.a = true;
        return;
      }
      // впереди неприятность — решаем один раз, не зевнём ли
      if (!d.seen) {
        d.seen = true;
        if (Math.random() < 0.06 + (1 - LV) * 0.34) { d.nap = 0.6 + Math.random() * 0.6; return; }
        d.late = Math.random() * (0.05 + LV * 0.12);
      }
      const now = look(d, speed, 0, 0.95);
      if (now <= stay + 0.01) return;
      const wait = look(d, speed, 0.08 + d.late, 0.95);
      if (wait < now - 0.01) inp.a = true;
    }

    /* ---------- рисование ---------- */
    const SKIN = {
      classic: { wall: '#B9774A', wall2: '#A66539', dark: '#5A3020', plank: '#E8B36B', plank2: '#D59A52', lip: '#FFD99A' },
      ice: { wall: '#9CC9E4', wall2: '#86B6D6', dark: '#2E5675', plank: '#D6F0FF', plank2: '#B5DDF5', lip: '#FFFFFF' },
      jelly: { wall: '#C9A0C9', wall2: '#B488B8', dark: '#553660', plank: '#F2C48D', plank2: '#E3A96C', lip: '#FFE6BF' },
    }[map];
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
    function jar(q, x, y, w, h, jam, label) {       // банка, y — дно
      box(q, x, y - h, w, h, 18, 'rgba(255,255,255,0.55)', 4);
      box(q, x + 6, y - h * 0.68, w - 12, h * 0.68 - 6, 12, jam);
      box(q, x + 8, y - h - 18, w - 16, 20, 6, label, 4);
      box(q, x + 12, y - h * 0.46, w - 24, h * 0.24, 6, '#FFF8E7', 3);
      box(q, x + 9, y - h + 10, 8, h * 0.6, 4, 'rgba(255,255,255,0.7)');
    }
    function cup(q, x, y, col) {                    // чашка на крючке, y — крючок
      q.strokeStyle = INK; q.lineWidth = 5;
      q.beginPath(); q.moveTo(x, y - 30); q.lineTo(x, y); q.arc(x - 8, y, 8, 0, Math.PI * 0.9); q.stroke();
      q.lineWidth = 9; q.beginPath(); q.arc(x - 3, y + 24, 17, -1.2, 1.2); q.stroke();
      q.strokeStyle = col; q.lineWidth = 4; q.stroke();
      q.beginPath(); q.moveTo(x - 46, y + 8); q.lineTo(x + 2, y + 8); q.quadraticCurveTo(x, y + 52, x - 22, y + 52); q.quadraticCurveTo(x - 44, y + 52, x - 46, y + 8); q.closePath();
      q.fillStyle = col; q.fill(); q.strokeStyle = INK; q.lineWidth = 4; q.stroke();
      ball(q, x - 22, y + 28, 6, '#FFF8E7');
    }
    function buildArt(k) {
      K = k;
      const J = ['#E5455E', '#F2A52B', '#7DAA3C', '#8E4FA8', '#E86A9A'];
      art = {};
      // задняя стенка: доски и банки на полках (далеко)
      art.far = canvas(1600, 900, (q) => {
        q.fillStyle = SKIN.wall; q.fillRect(0, 0, 1600, 900);
        q.fillStyle = SKIN.wall2;
        for (let x = 0; x < 1600; x += 200) q.fillRect(x, 0, 96, 900);
        q.fillStyle = INK; q.globalAlpha = 0.18;
        for (let x = 0; x < 1600; x += 100) q.fillRect(x, 0, 4, 900);
        q.globalAlpha = 0.62;
        for (const y of [350, 660]) {
          box(q, -20, y, 1640, 18, 6, SKIN.dark);
          for (let i = 0; i < 8; i++) {
            const x = 40 + i * 200 + (y > 500 ? 90 : 0);
            if (x > 1470) continue;
            if ((i + (y > 500 ? 1 : 0)) % 4 === 3) {   // стопка тарелок
              for (let j = 0; j < 4; j++) box(q, x + j * 3, y - 18 - j * 17, 110 - j * 6, 16, 8, '#FFF8E7', 3);
            } else jar(q, x, y, 74 + (i % 3) * 14, 100 + ((i * 37) % 60), J[(i * 3 + (y > 500 ? 2 : 0)) % 5], '#F6D7A0');
          }
        }
        q.globalAlpha = 1;
      });
      // ближе: крючки с чашками, половник, венчик
      art.near = canvas(1600, 330, (q) => {
        for (let i = 0; i < 4; i++) cup(q, 190 + i * 410, 40 + (i % 2) * 36, ['#2EC4B6', '#D7263D', '#FFD23F', '#FF7F9E'][i]);
        q.strokeStyle = INK; q.lineWidth = 12; q.beginPath(); q.moveTo(380, 0); q.lineTo(380, 150); q.stroke();
        q.strokeStyle = '#C9CFD8'; q.lineWidth = 5; q.stroke();
        q.beginPath(); q.arc(380, 176, 34, -0.2, Math.PI + 0.2); q.closePath(); q.fillStyle = '#C9CFD8'; q.fill(); q.lineWidth = 4; q.strokeStyle = INK; q.stroke();
        box(q, 1190, 0, 16, 90, 8, '#D59A52', 4);
        q.lineWidth = 4; q.strokeStyle = INK;
        for (const w of [34, 20, 7]) { q.beginPath(); q.ellipse(1198, 140, w, 52, 0, 0, TAU); q.stroke(); }
        if (ICE) {
          q.fillStyle = '#FFFFFF'; q.globalAlpha = 0.85;
          for (let i = 0; i < 70; i++) ball(q, (i * 263) % 1600, (i * 97) % 320, 2 + (i % 4), '#FFFFFF');
          q.globalAlpha = 1;
        }
      });
      // доски, вафли и сыр
      art.plank = canvas(240, 160, (q) => {
        q.fillStyle = SKIN.plank; q.fillRect(0, 0, 240, 160);
        q.fillStyle = SKIN.plank2; q.fillRect(0, 52, 240, 34); q.fillRect(0, 120, 240, 40);
        q.strokeStyle = INK; q.globalAlpha = 0.45; q.lineWidth = 3;
        q.beginPath(); q.moveTo(0, 52); q.lineTo(240, 52); q.moveTo(0, 120); q.lineTo(240, 120); q.moveTo(70, 0); q.lineTo(70, 52); q.moveTo(180, 52); q.lineTo(180, 120); q.stroke();
        q.globalAlpha = 0.3; q.lineWidth = 3;
        q.beginPath(); q.moveTo(100, 24); q.quadraticCurveTo(130, 14, 165, 26); q.moveTo(20, 92); q.quadraticCurveTo(60, 102, 100, 90); q.stroke();
        q.globalAlpha = 1;
        ball(q, 14, 26, 5, INK); ball(q, 222, 90, 5, INK);
      });
      art.waffle = canvas(240, 240, (q) => {
        q.fillStyle = '#F4B54A'; q.fillRect(0, 0, 240, 240);
        for (let y = 8; y < 240; y += 40) for (let x = 6; x < 240; x += 40) {
          box(q, x, y, 30, 28, 6, '#C9801F');
          box(q, x + 5, y + 6, 24, 21, 5, '#E29B30');
        }
        if (ICE) { q.globalAlpha = 0.35; q.fillStyle = '#E8F7FF'; q.fillRect(0, 0, 240, 240); }
      });
      art.cheese = canvas(240, 48, (q) => {
        q.fillStyle = '#FFD84D'; q.fillRect(0, 0, 240, 48);
        q.fillStyle = '#FFEC99'; q.fillRect(0, 4, 240, 9);
        for (const h of [[30, 30, 11], [78, 20, 6], [128, 34, 9], [176, 18, 8], [214, 32, 7]]) ball(q, h[0], h[1], h[2], '#E0A620');
      });
      art.berry = canvas(48, 48, (q) => {
        ball(q, 24, 27, 15, '#E5455E', 3.5); ball(q, 19, 22, 4.5, '#FFB3C0');
        q.beginPath(); q.moveTo(24, 13); q.quadraticCurveTo(30, 2, 40, 7); q.quadraticCurveTo(34, 17, 24, 13); q.fillStyle = '#6DBB45'; q.fill(); q.lineWidth = 3; q.strokeStyle = INK; q.stroke();
      });
      art.gold = canvas(80, 80, (q) => {
        ball(q, 40, 40, 38, 'rgba(255,230,120,0.55)');
        box(q, 18, 24, 44, 44, 14, '#FFC533', 4); box(q, 22, 12, 36, 14, 6, '#D7263D', 4);
        D.text(q, '+8', 40, 48, { size: 22, color: INK });
      });
      art.icicle = canvas(50, 100, (q) => {
        q.beginPath(); q.moveTo(4, 2); q.lineTo(46, 2); q.quadraticCurveTo(34, 44, 26, 94); q.quadraticCurveTo(14, 42, 4, 2); q.closePath();
        q.fillStyle = '#D9F2FF'; q.fill(); q.lineWidth = 4; q.strokeStyle = INK; q.stroke();
        q.beginPath(); q.moveTo(15, 12); q.lineTo(22, 58); q.lineWidth = 6; q.strokeStyle = '#FFFFFF'; q.stroke();
      });
    }
    function scrollLayer(ctx, img, factor, y, h) {
      const off = -((camX * factor) % 1600);
      ctx.drawImage(img, off, y, 1600, h);
      ctx.drawImage(img, off + 1599, y, 1600, h);
    }
    // кусок материала: берём из готовой картинки-плитки, без clip
    function tiles(ctx, img, x0, x1, y0, h, tw, th, fromBottom) {
      const vis0 = Math.max(x0, -20), vis1 = Math.min(x1, 1620);
      let x = vis0;
      while (x < vis1 - 0.2) {
        const u = (((x - x0) % tw) + tw) % tw, w = Math.min(tw - u, vis1 - x), hh = Math.min(h, th);
        ctx.drawImage(img, u * K, fromBottom ? (th - hh) * K : 0, w * K, hh * K, x, y0 + (fromBottom ? h - hh : 0), w + 0.5, hh);
        x += w;
      }
    }
    function holeAt(x, side) {
      for (let i = 0; i < holes.length; i++) if (holes[i].side === side && x >= holes[i].x0 && x <= holes[i].x1) return true;
      return false;
    }
    function drawSolids(ctx) {
      // дыры: темнота в шкафу и полосатые края
      for (const h of holes) {
        const x0 = h.x0 - camX, x1 = h.x1 - camX;
        if (x1 < -20 || x0 > 1620) continue;
        const y = h.side > 0 ? FY : 0, hh = h.side > 0 ? 900 - FY : CY;
        ctx.fillStyle = SKIN.dark; ctx.fillRect(x0, y, x1 - x0, hh);
        ctx.fillStyle = INK; ctx.fillRect(x0, h.side > 0 ? FY + 44 : 0, x1 - x0, h.side > 0 ? 900 : CY - 44);
      }
      for (let i = first; i < solids.length; i++) {
        const q = solids[i], x0 = q.x0 - camX, x1 = q.x1 - camX;
        if (x0 > 1620) break;
        if (x1 < -20) continue;
        const h = q.y1 - q.y0, w = x1 - x0;
        if (q.mat === 'plank') {
          const y = q.side > 0 ? FY : 0, ph = q.side > 0 ? 900 - FY : CY;
          tiles(ctx, art.plank, x0, x1, y, ph, 240, 160, q.side < 0);
          ctx.fillStyle = SKIN.lip; ctx.fillRect(x0, q.side > 0 ? FY + 3 : CY - 15, w, 12);
          ctx.fillStyle = INK; ctx.fillRect(x0, q.side > 0 ? FY - 3 : CY - 3, w, 6);
          if (holeAt(q.x0 - 1, q.side)) ctx.fillRect(x0 - 3, y, 6, ph);
          if (holeAt(q.x1 + 1, q.side)) ctx.fillRect(x1 - 3, y, 6, ph);
        } else if (q.mat === 'waffle') {
          tiles(ctx, art.waffle, x0, x1, q.y0, h, 240, 240, false);
          ctx.fillStyle = 'rgba(43,26,61,0.22)'; ctx.fillRect(x1 - 10, q.y0, 10, h);
          D.rr(ctx, x0, q.y0, w, h, 8); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
          // сторона, в которую упрёшься
          ctx.fillStyle = '#D7263D'; ctx.fillRect(x0 + 3, q.y0 + 6, 8, h - 12);
        } else {
          tiles(ctx, art.cheese, x0, x1, q.y0, h, 240, 48, false);
          D.rr(ctx, x0, q.y0, w, h, 14); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
        }
      }
      // края дыр
      for (const o of holes) {
        const x0 = o.x0 - camX, x1 = o.x1 - camX;
        if (x1 < -40 || x0 > 1640) continue;
        const y = o.side > 0 ? FY : CY - 18;
        for (let e = 0; e < 2; e++) {
          const x = e ? x1 : x0 - 34;
          ctx.fillStyle = '#FFF8E7'; ctx.fillRect(x, y, 34, 18);
          ctx.fillStyle = '#D7263D'; ctx.fillRect(x + 4, y, 10, 18); ctx.fillRect(x + 22, y, 10, 18);
          ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(x, y, 34, 18);
        }
      }
      // дыра вот-вот покажется — мигаем стрелкой у правого края
      for (const o of holes) {
        const x0 = o.x0 - camX;
        if (x0 < 1600 || x0 > 1600 + speed * 0.7) continue;
        if (Math.sin(clock * 14) < -0.3) continue;
        const y = o.side > 0 ? FY - 60 : CY + 60;
        ctx.beginPath(); ctx.moveTo(1552, y - 28); ctx.lineTo(1588, y + 28 * 0.9); ctx.lineTo(1516, y + 28 * 0.9); ctx.closePath();
        ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
        ctx.fillStyle = INK; ctx.fillRect(1549, y - 8, 6, 18); ctx.fillRect(1549, y + 14, 6, 6);
      }
    }
    function drawBouncers(ctx) {
      for (const b of bouncers) {
        const x = b.x0 - camX;
        if (x < -140 || x > 1620) continue;
        if (b.t > 0) b.t -= 1 / 60;
        const bulge = 18 + (b.t > 0 ? Math.sin(b.t * 40) * 14 : Math.sin(clock * 6 + b.x0) * 3), y = b.side > 0 ? FY : CY, s = -b.side;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + 8, y + s * bulge * 1.5, x + 92, y + s * bulge * 1.5, x + 100, y); ctx.closePath();
        ctx.fillStyle = '#B45CE0'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath();
        for (const dx of [30, 62]) { ctx.moveTo(x + dx, y + s * 6); ctx.lineTo(x + dx + 8, y + s * 16); ctx.lineTo(x + dx + 16, y + s * 6); }
        ctx.lineWidth = 4; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
      }
    }
    function drawBerries(ctx) {
      for (let i = berryFirst; i < berries.length; i++) {
        const b = berries[i], x = b.x - camX;
        if (x > 1630) break;
        if (b.got) continue;
        const y = b.y + Math.sin(clock * 4 + b.ph) * 5, s = b.gold ? 80 : 48;
        ctx.drawImage(b.gold ? art.gold : art.berry, x - s / 2, y - s / 2, s, s);
      }
    }
    function drawIcicles(ctx) {
      for (const c of icicles) {
        const x = c.x - camX;
        if (x < -40 || x > 1630) continue;
        const sh = c.state === 1 ? Math.sin(clock * 60) * 5 : 0;
        ctx.drawImage(art.icicle, x - 25 + sh, c.y - 2, 50, 100);
        if (c.state === 1) {                        // тень-предупреждение внизу
          ctx.globalAlpha = 0.45; ctx.fillStyle = '#D7263D';
          ctx.beginPath(); ctx.ellipse(x, FY - 4, 34, 8, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
        }
      }
    }
    function bubbleAt(ctx, x, y, r) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
      ctx.fillStyle = 'rgba(210,240,255,0.42)'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r - 10, Math.PI * 1.1, Math.PI * 1.45); ctx.lineWidth = 6; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    }
    function arrow(ctx, x, y, dir) {                // куда тянет
      ctx.beginPath();
      ctx.moveTo(x, y + dir * 20); ctx.lineTo(x - 18, y); ctx.lineTo(x - 7, y); ctx.lineTo(x - 7, y - dir * 17); ctx.lineTo(x + 7, y - dir * 17); ctx.lineTo(x + 7, y); ctx.lineTo(x + 18, y); ctx.closePath();
      ctx.fillStyle = '#FFE14D'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
    }
    const tagPool = [];
    function drawPlayers(ctx) {
      let top = 0, leaders = 0;
      for (const p of list()) { if (p.score > top) { top = p.score; leaders = 1; } else if (p.score === top) leaders++; }
      const tags = [];
      const m = ctx.getTransform();
      let waiting = 0;
      for (let i = 0; i < list().length; i++) {
        const p = list()[i], d = p.data, j = p.jelly;
        if (d.x == null || !j) continue;
        if (d.down > 0) {                             // ждёт пузырь: видно, кто и куда собирается
          const x = 70 + waiting * 130, y = MID;
          waiting++;
          bubbleAt(ctx, x, y, 50);
          D.portrait(ctx, p.look, x, y + 4, 56, 0);
          arrow(ctx, x, y + d.g * 74, d.g);
          D.text(ctx, p.name, x, y - d.g * 68, { size: 24, font: 'hand', color: INK, outline: 7, outlineColor: '#FFF8E7' });
          continue;
        }
        const x = j.x, y = j.y;
        // тень там, куда тянет
        if (!d.bub && d.ground) {
          ctx.globalAlpha = 0.25; ctx.fillStyle = INK;
          ctx.beginPath(); ctx.ellipse(x, y + d.g * (HH + 1), R * 0.95, 6, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
        }
        const f = Math.abs(d.face) < 0.12 ? (d.g > 0 ? 0.12 : -0.12) : d.face;
        const flat = d.flat > 0 ? Math.min(1, d.flat * 3) * 0.45 : 0;
        const blink = d.inv > 0 && !d.bub && Math.sin(clock * 30) > 0.3;
        ctx.save();
        ctx.translate(x, y + d.g * HH * flat);
        ctx.scale(1 + flat * 0.7, f * (1 - flat));
        ctx.translate(-x, -y);
        try { j.draw(ctx, { name: '', alpha: blink ? 0.55 : 1, noShadow: true }); } catch (e) {}
        ctx.restore();
        if (d.bub) { bubbleAt(ctx, x, y, R + 22 + Math.sin(clock * 8) * 3); arrow(ctx, x + R + 34, y, d.g); }
        const up = d.g > 0 || !!d.bub;
        const t = tagPool[i] || (tagPool[i] = { ready: false, fs: 23, r: R, tilt: -0.03, a: 1, cx: 0, top: 0, headTop: 0 });
        t.J = j; t.m = m; t.name = p.name; t.cx = x;
        t.top = up ? y - R * 2 - 4 : y + R * 2 + 38;
        t.headTop = up ? y - R : y + R * 2;
        tags.push(t);
        if (top > 0 && leaders === 1 && p.score === top) {
          // вверх тормашками — корона сбоку, чтобы не улетала от хозяина под бирку
          D.crown(ctx, up ? x : x + R + 24, (up ? y - R * 2 - 46 : y + 8) + Math.sin(clock * 5) * 3, up ? 1 : 0.8);
        }
      }
      if (window.Jelly && Jelly.drawTags) Jelly.drawTags(ctx, tags);
    }

    function order() {
      const key = (p) => p.score * 10000 + p.data.got * 10 + p.data.stomps;
      const groups = [];
      for (const p of list().slice().sort((a, b) => key(b) - key(a))) {
        const last = groups[groups.length - 1];
        if (last && key(last[0]) === key(p)) last.push(p); else groups.push([p]);
      }
      return groups;
    }
    function animate(dt) {
      for (const p of list()) {
        const d = p.data;
        d.face += (d.g - d.face) * Math.min(1, dt * 18);
        if (!p.jelly) continue;
        const sx = d.x - camX;
        p.jelly.update(dt, { x: sx, y: d.y, vx: d.bub ? 0 : speed * 0.55 + d.rel, vy: d.vy * d.g, grounded: d.ground, facing: 1 });
      }
    }

    return {
      start() {
        build();
        if (G.fx) G.fx.floorY = FY;
        const n = list().length;
        G.shuffle(list()).forEach((p, i) => {
          // пол и потолок по очереди, чтобы на старте не толпиться
          const g = i % 2 ? -1 : 1, x = 760 - Math.floor(i / 2) * (n > 4 ? 150 : 200) - (i % 2) * 60;
          Object.assign(p.data, { x, y: g > 0 ? FY - HH : CY + HH, vy: 0, rel: 0, g, face: g, ground: true, coyote: 0.09, buf: 0, down: 0, bub: 0, slot: x, inv: 0, flat: 0, hold: 0, stomped: 0, wall: 0, bumpT: 0, land: 0, acc: 0, got: 0, stomps: 0, falls: 0, flips: 0, think: Math.random() * 0.2, nap: 0, calm: 1 + Math.random(), seen: false, late: 0 });
          G.place(p, x, p.data.y, { r: R });
        });
      },

      idle(dt) {
        clock += dt;
        for (const p of list()) {
          const d = p.data;
          if (d.down > 0) { d.down = 0; toBubble(p); }
          if (!ended || d.bub) continue;
          d.vy = clamp(d.vy + d.g * GRAV * dt, -VMAX, VMAX);
          const s = d.rel; d.rel = 0;
          for (let t = dt; t > 1e-5; t -= STEP) step(d, 0, Math.min(STEP, t));
          d.rel = s * 0.9;
          if (lost(d)) { d.y = MID; d.vy = 0; d.bub = 9; }
        }
        animate(dt);
      },

      update(dt) {
        if (!final && G.left <= FINAL) {
          final = true;
          G.status('Финал! Ягоды и очки ×2');
          G.sfx('fanfare', { vol: 0.5 }); G.shake(8);
        }
        if (final && G.left < FINAL - 4) G.status('');
        for (const p of list()) control(p, dt);
        acc = Math.min(0.1, acc + dt);
        while (acc >= STEP - 1e-9) { acc -= STEP; physics(STEP); }
        trickle(dt);
        animate(dt);
      },

      timeUp() {
        ended = true;
        G.status('');
        const res = order();
        for (const p of list()) if (p.data.down > 0) { p.data.down = 0; toBubble(p); }
        for (const p of res[0]) {
          if (p.jelly && p.jelly.celebrate) p.jelly.celebrate();
          G.burst('confetti', p.data.x - camX, p.data.y - 40, { n: 50, power: 1 });
        }
        G.sfx('whistle', { vol: 0.5 }); G.shake(8);
        G.finish(res);
      },

      bot,

      draw(ctx) {
        const k = clamp((window.JELLY && JELLY.pixelScale(ctx)) || 1, 0.3, 2);
        if (!art || Math.abs(k - K) > 0.04) buildArt(k);
        scrollLayer(ctx, art.far, 0.22, 0, 900);
        ctx.globalAlpha = 0.5; scrollLayer(ctx, art.near, 0.5, CY - 4, 330); ctx.globalAlpha = 1;
        drawSolids(ctx);
        drawBouncers(ctx);
        drawBerries(ctx);
        drawIcicles(ctx);
        drawPlayers(ctx);
      },

      // для проверок: можно ли пройти весь уровень без падений и ударов о ступеньки
      debug: {
        state: () => ({ camX, speed, levelEnd, solids: solids.length, falls: list().map((p) => p.data.falls), got: list().map((p) => p.data.got), stomps: list().map((p) => p.data.stomps), flips: list().map((p) => p.data.flips) }),
        solve(v) {
          const keep = first;
          first = 0;
          let front = [{ x: 200, y: FY - HH, vy: 0, g: 1, ground: true, coyote: 0.09, rel: 0 }], far = 200;
          while (front.length && far < levelEnd - 600) {
            const next = new Map();
            for (const s of front) {
              for (let flip = 0; flip < 2; flip++) {
                if (flip && !(s.ground || s.coyote > 0)) continue;
                const c = Object.assign({}, s);
                if (flip) flipBody(c);
                let ok = true;
                for (let i = 0; i < 12 && ok; i++) if (step(c, v, STEP) & 2 || lost(c)) ok = false;
                if (ok) next.set(c.g + '|' + Math.round(c.y / 8) + '|' + Math.round(c.vy / 120) + '|' + (c.ground ? 1 : 0), c);
              }
            }
            front = [...next.values()];
            if (front.length) far = front[0].x;
            while (first < solids.length && solids[first].x1 < far - 300) first++;
          }
          first = keep;
          return Math.round(far) + '/' + Math.round(levelEnd) + (far >= levelEnd - 600 ? ' ok' : ' СТЕНА');
        },
        chunkAt: (x) => ({ solids: solids.filter((s) => s.x1 > x - 700 && s.x0 < x + 500).map((s) => [Math.round(s.x0 - x), Math.round(s.x1 - x), s.y0, s.y1, s.mat]) }),
      },

      destroy() { art = null; solids.length = holes.length = berries.length = bouncers.length = icicles.length = 0; },
    };
  },
});
