/* Мини-игра «Сырный лабиринт» (id 'maze'): собирай крошки и ягоды внутри головки сыра.
   Мышь-повар ловит и отбирает часть добычи; «перец храбрости» на 6 с меняет роли.
   «А» — рывок, «Б» — сырная пробка в проход. Лабиринт новый каждый раунд: зеркальный и без тупиков. */
(function () {
  'use strict';
  if (!window.ZH) return;

  const TAU = Math.PI * 2, INK = '#2B1A3D';
  const CS = 65, ROWS = 11, Y0 = 96, R = 27;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const TUNNELS = [2, 8];
  const POWER = 6, PLUG_T = 4, DASH_CD = 2.5, PLUG_CD = 7;
  const OUCH = ['Мои крошки!', 'Мышь, фу!', 'Отдай!', 'Я не сыр!', 'Караул!'];
  const NOM = ['Ням!', 'Ммм, желе!', 'Мерси!', 'К столу!'];

  function any(a) { return a[(Math.random() * a.length) | 0]; }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function paint(c, fill, lw) { c.fillStyle = fill; c.fill(); c.lineWidth = lw || 3.5; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); }
  function ell(c, x, y, rx, ry, fill, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fillStyle = fill; c.fill(); }

  /* ---------- картинки (начало координат — центр клетки) ---------- */
  function artCrumb(c) {
    ell(c, 2, 9, 11, 4, 'rgba(43,26,61,0.25)');
    c.beginPath(); c.moveTo(-10, -2); c.lineTo(-3, -10); c.lineTo(8, -7); c.lineTo(10, 3); c.lineTo(1, 8); c.lineTo(-8, 6); c.closePath(); paint(c, '#E0913A', 3);
    ell(c, -2, -3, 3.5, 2.5, '#FFD08A');
  }
  function artBerry(c) {
    ell(c, 3, 17, 17, 6, 'rgba(43,26,61,0.28)');
    [[-9, -2], [9, -2], [0, -7], [-6, 8], [6, 8], [0, 2]].forEach((q) => {
      c.beginPath(); c.arc(q[0], q[1], 9, 0, TAU); paint(c, '#E8326E', 3); ell(c, q[0] - 3, q[1] - 3, 2.5, 2, '#FFC1D6');
    });
    c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(-12, -24, -16, -14); c.quadraticCurveTo(-8, -10, 0, -14);
    c.quadraticCurveTo(8, -26, 15, -17); c.quadraticCurveTo(9, -9, 0, -14); c.closePath(); paint(c, '#4CBB5A', 3);
  }
  function artPepper(c) {
    ell(c, 4, 20, 20, 7, 'rgba(43,26,61,0.28)');
    c.beginPath(); c.moveTo(-9, -13); c.bezierCurveTo(20, -26, 30, 0, 16, 15); c.bezierCurveTo(6, 26, -10, 24, -23, 25);
    c.bezierCurveTo(-16, 18, -17, 13, -19, 7); c.bezierCurveTo(-24, -8, -20, -15, -9, -13); c.closePath(); paint(c, '#E8263C', 4);
    c.beginPath(); c.moveTo(-14, -11); c.quadraticCurveTo(-4, -23, 8, -14); c.quadraticCurveTo(-2, -7, -14, -11); c.closePath(); paint(c, '#4CBB5A', 3);
    c.beginPath(); c.moveTo(-2, -17); c.quadraticCurveTo(-3, -28, 9, -28); c.lineWidth = 6; c.strokeStyle = INK; c.lineCap = 'round'; c.stroke();
    ell(c, 11, -4, 3.5, 8, 'rgba(255,255,255,0.65)', -0.6);
    c.fillStyle = '#FFD23F'; c.font = '26px "Dela Gothic One", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 5; c.strokeStyle = INK; c.strokeText('!', -2, 6); c.fillText('!', -2, 6);
  }
  function artPlug(c) {
    ell(c, 4, 20, 30, 11, 'rgba(43,26,61,0.35)');
    c.beginPath(); c.moveTo(-29, -8); c.lineTo(-25, 16); c.quadraticCurveTo(0, 32, 25, 16); c.lineTo(29, -8); c.closePath(); paint(c, '#E8702B', 4);
    c.beginPath(); c.ellipse(0, -8, 29, 18, 0, 0, TAU); paint(c, '#FFAA3C', 4);
    ell(c, -11, -10, 7, 5, '#D9641C'); ell(c, 10, -4, 5, 4, '#D9641C'); ell(c, 6, -17, 4, 3, '#D9641C');
    c.strokeStyle = '#D7263D'; c.lineWidth = 6; c.beginPath(); c.moveTo(-26, 9); c.quadraticCurveTo(0, 25, 26, 9); c.stroke();
  }

  ZH.registerGame({
    id: 'maze',
    name: 'Сырный лабиринт',
    goal: 'Собирай крошки и ягоды! Мышь отбирает часть добычи — а с перцем храбрости пугаешь всех ты. Больше очков — победа.',
    controls: '«А» — рывок, «Б» — сырная пробка в проход. По краям — туннели',
    pad: { layout: 'move', a: 'Рывок', b: 'Пробка' },
    time: 80,
    showScores: true,

    create(G) {
      const n = G.players.length;
      const C = n > 6 ? 23 : n > 4 ? 21 : n > 2 ? 19 : 15, N = C * ROWS;
      const X0 = Math.round((1600 - C * CS) / 2), W = C * CS, H = ROWS * CS;
      const PX = (c) => X0 + (c + 0.5) * CS, PY = (r) => Y0 + (r + 0.5) * CS;
      const cm = (C - 1) / 2;
      const wrapC = (c) => ((c % C) + C) % C;
      const tunnel = (r) => TUNNELS.indexOf(r) >= 0;

      /* ---------- лабиринт ---------- */
      const wall = new Uint8Array(N);
      (function gen() {
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < C; c++) wall[r * C + c] = (r % 2 === 0 && c % 2 === 0) ? 0 : 1;
        const par = new Int16Array(N);
        for (let i = 0; i < N; i++) par[i] = i;
        const find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
        const ends = (c, r) => c % 2 ? [r * C + c - 1, r * C + c + 1] : [(r - 1) * C + c, (r + 1) * C + c];
        function join(c, r) { const e = ends(c, r), a = find(e[0]), b = find(e[1]); if (a === b) return false; par[a] = b; return true; }
        const open = (c, r) => { wall[r * C + c] = 0; wall[r * C + (C - 1 - c)] = 0; };
        const edges = [];
        for (let r = 0; r < ROWS; r++) for (let c = 0; c <= cm; c++) if ((c + r) % 2 === 1) edges.push([c, r]);
        for (const e of G.shuffle(edges.slice())) {
          const a = join(e[0], e[1]), b = join(C - 1 - e[0], e[1]);
          if (a || b) open(e[0], e[1]);
        }
        // без тупиков: каждой клетке хотя бы два выхода
        for (let r = 0; r < ROWS; r += 2) for (let c = 0; c < C; c += 2) {
          for (;;) {
            let deg = tunnel(r) && (c === 0 || c === C - 1) ? 1 : 0;
            const shut = [];
            for (const d of DIRS) {
              const x = c + d[0], y = r + d[1];
              if (x < 0 || y < 0 || x >= C || y >= ROWS) continue;
              if (wall[y * C + x]) shut.push([x, y]); else deg++;
            }
            if (deg >= 2 || !shut.length) break;
            const q = any(shut); open(q[0], q[1]);
          }
        }
        // лишние проходы: чем больше народу, тем просторнее
        const extra = n > 6 ? 0.28 : n > 4 ? 0.22 : 0.14;
        for (const e of edges) if (wall[e[1] * C + e[0]] && Math.random() < extra) open(e[0], e[1]);
        // площадь в середине — мышиная кухня
        for (let r = 4; r <= 6; r++) for (let c = cm - 1; c <= cm + 1; c++) wall[r * C + c] = 0;
      })();
      const floor = [];
      for (let i = 0; i < N; i++) if (!wall[i]) floor.push(i);

      const item = new Uint8Array(N), plugAt = new Array(N).fill(null);
      let plugs = [], mice = [], pepper = -1, pepperT = 7, berryT = 2, crumbT = 0.5, clockT = 0, hot = false, leftTick = 99, statusT = 0;
      const wantCrumbs = Math.round(floor.length * 0.55);

      function isOpen(c, r) {
        if (r < 0 || r >= ROWS) return false;
        if (c < 0 || c >= C) { if (!tunnel(r)) return false; c = wrapC(c); }
        const i = r * C + c;
        return !wall[i] && !plugAt[i];
      }
      const cellOf = (d) => Math.round(d.y) * C + wrapC(Math.round(d.x));
      const gapX = (a, b) => { const d = Math.abs(a - b); return Math.min(d, C - d); };
      const near = (a, b) => gapX(a.x, b.x) + Math.abs(a.y - b.y);

      /* ---------- движение: у углов само доворачивает ---------- */
      function moveAxis(d, ax, s, dist) {
        const u = ax ? d.y : d.x, v = ax ? d.x : d.y;
        const cu = Math.round(u), lane = Math.round(v), off = lane - v;
        const free = (a, l) => ax ? isOpen(wrapC(l), a) : isOpen(a, l);
        let moved = false;
        if (Math.abs(off) > 0.001) {
          const other = lane + (off > 0 ? -1 : 1);
          let target = null;
          if (free(cu + s, lane)) target = lane;
          else if (Math.abs(off) > 0.2 && free(cu + s, other) && free(cu, other)) target = other;
          if (target === null) return false;
          const m = Math.min(dist, Math.abs(target - v)), nv = v + Math.sign(target - v) * m;
          if (ax) d.x = nv; else d.y = nv;
          dist -= m; moved = m > 0;
          if (dist <= 0.0001 || Math.abs((ax ? d.x : d.y) - target) > 0.001) return moved;
        }
        const l2 = Math.round(ax ? d.x : d.y);
        let nu = u + s * dist;
        if (!free(cu + s, l2)) nu = s > 0 ? Math.min(nu, Math.max(u, cu)) : Math.max(nu, Math.min(u, cu));
        if (Math.abs(nu - u) > 0.0001) moved = true;
        if (ax) d.y = nu; else d.x = nu;
        return moved;
      }
      function walk(p, dt) {
        const d = p.data;
        let ix = p.inp.x, iy = p.inp.y;
        const dash = d.dashT > 0;
        if (dash && Math.max(Math.abs(ix), Math.abs(iy)) < 0.3) { ix = d.dx; iy = d.dy; }
        const axx = Math.abs(ix), ayy = Math.abs(iy);
        if (Math.max(axx, ayy) < 0.3) return;
        let left = (d.power > 0 ? 4.8 : 4.2) * (dash ? 2.5 : 1) * dt;
        const first = axx >= ayy ? 0 : 1;
        for (let k = 0; k < 2; k++) {
          const ax = k ? 1 - first : first, val = ax ? iy : ix;
          if (Math.abs(val) < 0.3) continue;
          const s = val > 0 ? 1 : -1;
          const moved = moveAxis(d, ax, s, left);
          if (moved || k === 0) { d.dx = ax ? 0 : s; d.dy = ax ? s : 0; if (!ax) d.face = s; }
          if (moved) break;
        }
        if (d.x < -0.5) { d.x += C; d._pl = null; }
        else if (d.x >= C - 0.5) { d.x -= C; d._pl = null; }
      }

      /* ---------- крошки ---------- */
      function farFromAll(i, gap) {
        const at = { x: i % C, y: (i / C) | 0 };
        for (const p of G.players) if (!p.data.dead && near(p.data, at) < gap) return false;
        return true;
      }
      function drop(kind, gap) {
        for (let t = 0; t < 25; t++) {
          const i = any(floor);
          if (!item[i] && !plugAt[i] && i !== pepper && farFromAll(i, gap)) { item[i] = kind; return i; }
        }
        return -1;
      }
      // отобранное рассыпается вокруг, его можно подобрать
      function scatter(from, amount) {
        const q = [from], seen = new Set(q);
        for (let h = 0; h < q.length && amount > 0 && h < 90; h++) {
          const i = q[h], c = i % C, r = (i / C) | 0;
          if (h > 0 && !item[i] && i !== pepper && Math.random() < 0.7) {
            item[i] = amount >= 6 ? 2 : 1; amount -= item[i] === 2 ? 3 : 1;
          }
          for (const d of DIRS) {
            const x = c + d[0], y = r + d[1];
            if (!isOpen(x, y)) continue;
            const j = y * C + wrapC(x);
            if (!seen.has(j)) { seen.add(j); q.push(j); }
          }
        }
      }
      function lose(p, amount) {
        const k = Math.min(p.score, amount);
        if (k > 0) { p.score -= k; G.popup('-' + k, PX(p.data.x), PY(p.data.y) - 84, '#D7263D'); }
        return k;
      }

      /* ---------- мыши ---------- */
      const den = () => ({ c: cm, r: 5 });
      function newMouse(wait) { const s = den(); return { c: s.c, r: s.r, nc: s.c, nr: s.r, k: 0, x: s.c, y: s.r, face: 1, wait, prey: null, alert: 0, rush: 0, rushCd: 5, fear: false, nom: 0 }; }
      const dist = new Int16Array(N), first = new Int8Array(N), queue = new Int16Array(N), block = new Uint8Array(N);
      // обход в ширину; first[i] — с какого шага начинается путь к клетке
      function bfs(from, blocked) {
        dist.fill(-1); dist[from] = 0; first[from] = -1; queue[0] = from;
        let h = 0, t = 1;
        while (h < t) {
          const i = queue[h++], c = i % C, r = (i / C) | 0;
          for (let k = 0; k < 4; k++) {
            const x = c + DIRS[k][0], y = r + DIRS[k][1];
            if (!isOpen(x, y)) continue;
            const j = y * C + wrapC(x);
            if (dist[j] >= 0 || (blocked && block[j])) continue;
            dist[j] = dist[i] + 1; first[j] = i === from ? k : first[i]; queue[t++] = j;
          }
        }
        return t;
      }
      function chooseStep(m) {
        const here = m.r * C + m.c, back = [m.pc, m.pr];
        const opts = [];
        for (let k = 0; k < 4; k++) if (isOpen(m.c + DIRS[k][0], m.r + DIRS[k][1])) opts.push(k);
        if (!opts.length) return;
        bfs(here, false);
        let brave = null, bd = 7, prey = null, ps = 1e9;
        for (const p of G.players) {
          const d = p.data;
          if (d.dead) continue;
          const i = cellOf(d), ds = dist[i] < 0 ? 40 : dist[i];
          if (d.power > 0) { if (ds < bd) { bd = ds; brave = p; } continue; }
          if (d.safe > 0) continue;
          let s = ds - Math.min(6, p.score * 0.04);
          for (const o of mice) if (o !== m && o.prey === p) s += 9;
          if (s < ps) { ps = s; prey = p; }
        }
        m.fear = !!brave;
        let pickK = -1;
        if (brave) {
          let best = -1;
          for (const k of opts) {
            const at = { x: m.c + DIRS[k][0], y: m.r + DIRS[k][1] };
            const s = near(brave.data, at) + Math.random() * 0.5;
            if (s > best) { best = s; pickK = k; }
          }
        } else {
          if (prey !== m.prey && prey && dist[cellOf(prey.data)] >= 0 && dist[cellOf(prey.data)] < 6) m.alert = 0.8;
          m.prey = prey;
          const sharp = m.rush > 0 ? 1 : hot ? 0.9 : 0.8;
          if (prey && Math.random() < sharp) { const i = cellOf(prey.data); if (dist[i] > 0) pickK = first[i]; }
          if (pickK < 0) {
            const fwd = opts.filter((k) => wrapC(m.c + DIRS[k][0]) !== back[0] || m.r + DIRS[k][1] !== back[1]);
            pickK = any(fwd.length ? fwd : opts);
          }
        }
        m.pc = m.c; m.pr = m.r;
        m.nc = m.c + DIRS[pickK][0]; m.nr = m.r + DIRS[pickK][1]; m.k = 0;
        if (DIRS[pickK][0]) m.face = DIRS[pickK][0];
      }
      function moveMouse(m, dt) {
        if (m.alert > 0) m.alert -= dt;
        if (m.nom > 0) m.nom -= dt;
        if (m.wait > 0) { m.wait -= dt; m.rush = 0; return; }
        // учуяла добычу: замирает с «!», а потом несётся рывком
        m.rushCd -= dt;
        if (m.rush > 0) m.rush -= dt;
        else if (m.rushCd <= 0 && !m.fear && m.prey && near(m, m.prey.data) < 6) {
          m.rush = 2.6; m.alert = 0.6; m.rushCd = (hot ? 5 : 7) + Math.random() * 3;
          G.sfx('whistle', { vol: 0.25, pitch: 1.6 });
        }
        if (m.rush > 2) return;
        const speed = m.fear ? 2.7 : m.rush > 0 ? 5 : hot ? 4.2 : 3.4 + G.level * 0.3;
        let left = speed * dt;
        for (let guard = 0; guard < 3 && left > 0.0001; guard++) {
          if (m.nc === m.c && m.nr === m.r) { chooseStep(m); if (m.nc === m.c && m.nr === m.r) break; }
          if (plugAt[m.nr * C + wrapC(m.nc)]) {   // перед носом заткнули — назад
            const c = m.c, r = m.r; m.c = m.nc; m.r = m.nr; m.nc = c; m.nr = r; m.k = 1 - m.k; m.face = -m.face;
            if (plugAt[m.nr * C + wrapC(m.nc)]) break;
          }
          const step = Math.min(left, 1 - m.k);
          m.k += step; left -= step;
          if (m.k >= 0.999) {
            const off = m.nc - wrapC(m.nc);   // прошла туннель
            m.c = wrapC(m.nc); m.r = m.nr; if (off) m.pc -= off;
            m.nc = m.c; m.nr = m.r; m.k = 0;
          }
        }
        m.x = m.c + (m.nc - m.c) * m.k; m.y = m.r + (m.nr - m.r) * m.k;
        if (m.x < -0.5) m.x += C; else if (m.x >= C - 0.5) m.x -= C;
      }

      /* ---------- кто кого ---------- */
      function caught(p, m) {
        const d = p.data, i = cellOf(d);
        const k = lose(p, Math.max(3, Math.round(p.score * 0.25)));
        scatter(i, k);
        d.dead = 2; d.fly = { x: PX(d.x), y: PY(d.y), vx: G.rand(-90, 90), t: 0 }; d.dashT = 0;
        m.wait = 1.1; m.nom = 1.3; m.prey = null;
        G.popup(any(OUCH), PX(d.x), PY(d.y) - 46, '#D7263D');
        G.sfx('splat', { vol: 0.6 }); G.sfx('boing', { vol: 0.4, pitch: 0.7 }); G.buzz(p, 220); G.shake(8);
        G.burst('drops', PX(d.x), PY(d.y), { n: 12, color: p.color, power: 0.9 });
        G.burst('stars', PX(d.x), PY(d.y), { n: 6 });
      }
      function scare(p, m) {
        const gain = hot ? 16 : 8;
        G.addScore(p, gain, PX(m.x), PY(m.y) - 50);
        G.burst('dust', PX(m.x), PY(m.y), { n: 14, power: 0.9 });
        G.burst('stars', PX(m.x), PY(m.y), { n: 8 });
        G.popup('Брысь!', PX(m.x), PY(m.y) - 90, INK);
        G.sfx('coin', { vol: 0.6 }); G.sfx('whoosh', { vol: 0.5 }); G.shake(7); G.buzz(p, 90);
        Object.assign(m, newMouse(4));
      }
      function rob(p, q) {
        const e = q.data;
        const k = lose(q, Math.max(2, Math.round(q.score * 0.2)));
        if (k > 0) G.addScore(p, k, PX(p.data.x), PY(p.data.y) - 60);
        e.stun = 0.7; e.safe = 2; e.dashT = 0;
        e.emote = 'Эй!'; e.emoteT = 1;
        if (q.jelly) q.jelly.squash(0.9);
        G.sfx('grab', { vol: 0.6 }); G.sfx('bump', { vol: 0.4 }); G.buzz(q, 150); G.shake(5);
        G.burst('stars', PX(e.x), PY(e.y), { n: 6 });
      }
      function bumpInto(p, q) {
        const e = q.data;
        const k = lose(q, 2);
        if (k > 0) scatter(cellOf(e), k);
        e.stun = 0.45; e.safe = Math.max(e.safe, 0.9); p.data.dashT = 0;
        if (q.jelly) q.jelly.squash(0.8);
        if (p.jelly) p.jelly.squash(0.4);
        G.sfx('bump', { vol: 0.6 }); G.buzz(q, 80); G.shake(3);
        G.burst('stars', PX(e.x), PY(e.y), { n: 4, power: 0.6 });
      }
      function respawn(p) {
        const d = p.data;
        let best = floor[0], bs = -1e9;
        for (let t = 0; t < 30; t++) {
          const i = any(floor);
          if (plugAt[i]) continue;
          const at = { x: i % C, y: (i / C) | 0 };
          let s = 8;
          for (const m of mice) s = Math.min(s, near(m, at));
          for (const q of G.players) if (q !== p && !q.data.dead) s = Math.min(s, near(q.data, at) + 2);
          s += Math.random();
          if (s > bs) { bs = s; best = i; }
        }
        d.x = best % C; d.y = (best / C) | 0; d.dead = 0; d.fly = null; d.safe = 2; d.stun = 0; d._pl = null; d.path = null; d.goal = -1;
        if (p.jelly && p.jelly.spawn) p.jelly.spawn();
        G.burst('ring', PX(d.x), PY(d.y), { color: p.color, radius: 80 });
        G.sfx('pop', { vol: 0.5 });
      }
      function dash(p) {
        const d = p.data;
        if (d.dashCd > 0) return;
        d.dashT = 0.22; d.dashCd = DASH_CD;
        G.sfx('whoosh', { vol: 0.45, pitch: 1.3 });
        G.burst('dust', PX(d.x), PY(d.y) + 18, { n: 6, power: 0.6 });
      }
      function plug(p) {
        const d = p.data, i = cellOf(d);
        if (d.plugCd > 0 || plugAt[i]) return;
        const old = plugs.find((q) => q.owner === p);
        if (old) { plugAt[old.i] = null; plugs.splice(plugs.indexOf(old), 1); }
        const q = { i, t: PLUG_T, age: 0, owner: p };
        plugs.push(q); plugAt[i] = q; d.plugCd = PLUG_CD;
        G.sfx('clunk', { vol: 0.55 });
        if (p.jelly) p.jelly.squash(0.5);
      }

      /* ---------- боты ---------- */
      function threats(p) {
        const list = [];
        for (const m of mice) if (m.wait <= 0.4) list.push(m);
        for (const q of G.players) if (q !== p && q.data.power > 0 && !q.data.dead) list.push(q.data);
        return list;
      }
      function think(p) {
        const d = p.data, L = G.level, here = cellOf(d);
        const brave = d.power > 0.8;
        const bad = brave ? [] : threats(p);
        block.fill(0);
        let close = 9;
        for (const t of bad) {
          const tc = wrapC(Math.round(t.x)), tr = Math.round(t.y);
          block[tr * C + tc] = 1;
          if (Math.random() < 0.35 + L * 0.65) for (const q of DIRS) if (tr + q[1] >= 0 && tr + q[1] < ROWS) block[(tr + q[1]) * C + wrapC(tc + q[0])] = 1;
          close = Math.min(close, near(d, t));
        }
        block[here] = 0;
        d.flee = close < 2.6 + L;
        const cnt = bfs(here, true);
        let best = -1, bs = -1e9;
        if (d.flee) {
          for (let h = 1; h < cnt; h++) {
            const i = queue[h];
            if (dist[i] > 6) continue;
            const at = { x: i % C, y: (i / C) | 0 };
            let s = 20;
            for (const t of bad) s = Math.min(s, near(t, at));
            s = s * 2 + (item[i] ? 1 : 0) - dist[i] * 0.3 + Math.random();
            if (s > bs) { bs = s; best = i; }
          }
        } else {
          for (let h = 0; h < cnt; h++) {
            const i = queue[h];
            let v = item[i] === 2 ? 3 : item[i] === 1 ? 1 : 0;
            if (i === pepper) v = 6 + L * 14;
            if (v > 0) {
              // кучка крошек лучше одной
              const c = i % C, r = (i / C) | 0;
              for (const q of DIRS) if (isOpen(c + q[0], r + q[1]) && item[(r + q[1]) * C + wrapC(c + q[0])]) v += 0.35;
              for (const o of G.players) if (o !== p && o.bot && o.data.goal >= 0 && gapX(o.data.goal % C, c) + Math.abs(((o.data.goal / C) | 0) - r) < 3) v *= 0.45;
            }
            if (!v) continue;
            const s = v / (1.2 + dist[i] * 0.6) + Math.random() * (1 - L) * 0.6;
            if (s > bs) { bs = s; best = i; }
          }
          if (brave) {
            for (const m of mice) { const i = m.r * C + wrapC(m.c); if (m.wait <= 0 && dist[i] >= 0) { const s = 14 * L / (1 + dist[i] * 0.4); if (s > bs) { bs = s; best = i; } } }
            for (const q of G.players) {
              if (q === p || q.data.dead || q.data.safe > 0 || q.data.power > 0) continue;
              const i = cellOf(q.data);
              if (dist[i] < 0) continue;
              const s = (2 + q.score * 0.2) * (0.4 + L) / (1.2 + dist[i] * 0.5);
              if (s > bs) { bs = s; best = i; }
            }
          }
        }
        d.goal = best;
        d.next = best >= 0 && best !== here ? first[best] : -1;
        if (d.next < 0 && d.flee) {
          // всё перекрыто — хоть куда-нибудь подальше
          let s = -1;
          const c = here % C, r = (here / C) | 0;
          for (let k = 0; k < 4; k++) {
            if (!isOpen(c + DIRS[k][0], r + DIRS[k][1])) continue;
            const at = { x: c + DIRS[k][0], y: r + DIRS[k][1] };
            let v = 20;
            for (const t of bad) v = Math.min(v, near(t, at));
            if (v > s) { s = v; d.next = k; }
          }
        }
        d.close = close;
      }

      function say(t, s) { G.status(t); statusT = s || 2; }

      function animate(dt) {
        for (const p of G.players) {
          const d = p.data;
          if (d.emoteT > 0) d.emoteT -= dt;
          if (d.fly) { d.fly.t += dt; continue; }
          G.place(p, PX(d.x), PY(d.y) - 4, { r: R, dt: Math.max(dt, 0.001), facing: d.face, grounded: true });
        }
      }

      /* ---------- рисование ---------- */
      let K = 0, bg = null, sp = null;
      function sprite(k, fn, half) { const c = mk(half * 2 * k, half * 2 * k), x = c.getContext('2d'); x.scale(k, k); x.translate(half, half); fn(x); return c; }
      function build(k) {
        K = k;
        sp = { crumb: sprite(k, artCrumb, 16), berry: sprite(k, artBerry, 28), pepper: sprite(k, artPepper, 34), plug: sprite(k, artPlug, 36) };
        bg = mk(1600 * k, 900 * k);
        const c = bg.getContext('2d'); c.scale(k, k);
        // головка сыра: корка и мякоть
        c.fillStyle = 'rgba(43,26,61,0.9)'; rr(c, X0 - 16, Y0 - 6, W + 42, H + 24, 34); c.fill();
        rr(c, X0 - 17, Y0 - 15, W + 34, H + 28, 30); paint(c, '#E8702B', 5);
        rr(c, X0 - 4, Y0 - 4, W + 8, H + 8, 16); paint(c, '#FFF0C2', 4);
        for (let i = 0; i < 260; i++) ell(c, X0 + 8 + Math.random() * (W - 16), Y0 + 8 + Math.random() * (H - 16), 2 + Math.random() * 6, 2 + Math.random() * 4, '#F9E09C');
        // стены — толстые сырные перемычки
        const path = () => {
          c.beginPath();
          for (let r = 0; r < ROWS; r++) for (let q = 0; q < C; q++) {
            if (!wall[r * C + q]) continue;
            const x = PX(q), y = PY(r);
            c.moveTo(x, y); c.lineTo(x + 0.01, y);
            if (q + 1 < C && wall[r * C + q + 1]) { c.moveTo(x, y); c.lineTo(x + CS, y); }
            if (r + 1 < ROWS && wall[(r + 1) * C + q]) { c.moveTo(x, y); c.lineTo(x, y + CS); }
          }
        };
        c.lineCap = 'round'; c.lineJoin = 'round';
        const layer = (color, w, dx, dy) => { c.save(); c.translate(dx, dy); path(); c.strokeStyle = color; c.lineWidth = w; c.stroke(); c.restore(); };
        layer('rgba(43,26,61,0.3)', 46, 5, 9);
        layer(INK, 47, 0, 4);
        layer('#D98B1F', 39, 0, 4);
        layer(INK, 45, 0, -3);
        layer('#FFC93C', 37, 0, -3);
        layer('#FFDA6B', 14, -3, -8);
        // дырки
        for (let i = 0; i < N; i++) {
          if (!wall[i] || Math.random() > 0.6) continue;
          const x = PX(i % C) + G.rand(-7, 7), y = PY((i / C) | 0) - 3 + G.rand(-7, 7), s = G.rand(4, 9);
          ell(c, x, y, s, s * 0.8, '#C97C17'); ell(c, x + 1, y + 1.5, s * 0.75, s * 0.55, '#E8A22A');
        }
        // норы туннелей в корке
        for (const r of TUNNELS) for (const side of [-1, 1]) {
          const x = side < 0 ? X0 - 6 : X0 + W + 6;
          c.beginPath(); c.ellipse(x, PY(r), 17, 30, 0, 0, TAU); paint(c, '#4A2F63', 4);
          c.beginPath(); c.moveTo(x - side * 5, PY(r) - 9); c.lineTo(x + side * 5, PY(r)); c.lineTo(x - side * 5, PY(r) + 9);
          c.strokeStyle = '#FFF0C2'; c.lineWidth = 4; c.stroke();
        }
      }

      function drawMouse(ctx, m) {
        const x = PX(m.x), y = PY(m.y), sleeping = m.wait > 0 || m.rush > 2;
        ctx.save();
        ctx.translate(x, y + Math.abs(Math.sin(clockT * 11 + m.pc)) * (sleeping ? 0 : -4));
        ell(ctx, 3, 24, 28, 9, 'rgba(43,26,61,0.3)');
        ctx.scale(m.face < 0 ? -1.08 : 1.08, 1.08);
        ctx.lineCap = 'round';
        // хвост
        ctx.beginPath(); ctx.moveTo(-20, 14); ctx.quadraticCurveTo(-42, 18 + Math.sin(clockT * 9) * 8, -36, -6);
        ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#FF9DB1'; ctx.lineWidth = 4; ctx.stroke();
        const body = m.fear ? '#9CC7F2' : '#A9A3BC';
        ctx.beginPath(); ctx.ellipse(-4, 8, 24, 19, 0, 0, TAU); paint(ctx, body, 4);
        ell(ctx, 0, 14, 13, 9, '#E9E4F2');
        for (const q of [[-9, -12], [17, -13]]) { ctx.beginPath(); ctx.arc(q[0], q[1], 10, 0, TAU); paint(ctx, body, 3.5); ell(ctx, q[0], q[1], 5.5, 5.5, '#FF9DB1'); }
        ctx.beginPath(); ctx.moveTo(-6, -8); ctx.quadraticCurveTo(14, -18, 24, -2); ctx.quadraticCurveTo(38, 8, 30, 13); ctx.quadraticCurveTo(12, 24, -6, 12); ctx.closePath(); paint(ctx, body, 4);
        ell(ctx, 32, 9, 5, 4.5, '#FF5C86');
        // поварской колпак
        ctx.beginPath(); ctx.moveTo(-3, -10); ctx.lineTo(-6, -22); ctx.bezierCurveTo(-18, -34, -1, -44, 5, -34);
        ctx.bezierCurveTo(11, -46, 30, -36, 16, -23); ctx.lineTo(15, -11); ctx.quadraticCurveTo(6, -15, -3, -10); ctx.closePath(); paint(ctx, '#FFFFFF', 3.5);
        if (m.fear) {
          ell(ctx, 10, -1, 6, 6.5, '#FFF'); ell(ctx, 22, 0, 5, 5.5, '#FFF'); ell(ctx, 10, -1, 2, 2, INK); ell(ctx, 22, 0, 2, 2, INK);
        } else {
          ell(ctx, 11, 0, 3.5, 4.5, INK); ell(ctx, 22, 1, 3, 4, INK);
          ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(5, -8); ctx.lineTo(14, -4); ctx.moveTo(27, -6); ctx.lineTo(20, -3); ctx.stroke();
        }
        ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(28, 14); ctx.lineTo(40, 18); ctx.moveTo(27, 16); ctx.lineTo(34, 24); ctx.stroke();
        ctx.restore();
        if (m.rush > 0 && m.rush <= 2 && !m.fear) G.draw.text(ctx, '≡', x - m.face * 46, y + 6, { size: 34, color: INK });
        if (m.alert > 0) G.draw.text(ctx, '!', x, y - 58, { size: 40, color: '#D7263D', outline: 8, outlineColor: '#FFF' });
        else if (m.nom > 0) G.draw.text(ctx, m.say || (m.say = any(NOM)), x, y - 58, { size: 22, color: INK, outline: 7, outlineColor: '#FFF' });
        else m.say = null;
      }

      return {
        start() {
          if (G.fx) G.fx.floorY = Y0 + H;
          // старт — по краям, подальше от середины
          const spots = [[0, 0], [C - 1, ROWS - 1], [C - 1, 0], [0, ROWS - 1], [Math.round(cm / 2) * 2 - (cm % 2 ? 2 : 0), 0], [C - 1 - (Math.round(cm / 2) * 2 - (cm % 2 ? 2 : 0)), ROWS - 1], [0, 4], [C - 1, 6]];
          G.players.forEach((p, i) => {
            const s = spots[i % spots.length];
            Object.assign(p.data, { x: s[0], y: s[1], dx: 0, dy: 1, face: s[0] > cm ? -1 : 1, dead: 0, safe: 1.5, stun: 0, power: 0, dashT: 0, dashCd: 0, plugCd: 2, fly: null, goal: -1, next: -1, thinkT: Math.random() * 0.3, emoteT: 0, _pl: null });
            p.score = 0;
            G.place(p, PX(s[0]), PY(s[1]) - 4, { r: R });
          });
          for (let i = 0; i < wantCrumbs; i++) drop(1, 1.5);
          for (let i = 0; i < 3; i++) drop(2, 3);
          mice = [newMouse(3)];
          if (n >= 5) mice.push(newMouse(5));
          say('Крошки — ваши. Мышь — не ваша!', 2.8);
        },

        idle(dt) {
          clockT += dt;
          if (G.time === 0) for (const m of mice) m.face = Math.sin(clockT * 1.4) > 0 ? 1 : -1;
          animate(dt);
        },

        update(dt) {
          clockT += dt;
          if (statusT > 0) { statusT -= dt; if (statusT <= 0) G.status(''); }
          if (!hot && G.left <= 15) {
            hot = true; say('Сырный пир! Всё вдвое дороже, мыши злее', 3);
            mice.push(newMouse(1.5));
            for (let i = 0; i < 8; i++) drop(2, 2);
            G.sfx('fanfare', { vol: 0.5 }); G.shake(8);
          }
          const sec = Math.ceil(G.left);
          if (sec <= 5 && sec > 0 && sec !== leftTick) { leftTick = sec; G.sfx('tick', { vol: 0.5, pitch: 1.3 }); }

          for (const p of G.players) {
            const d = p.data;
            if (d.dead) { d.dead -= dt; if (d.dead <= 0) respawn(p); continue; }
            d.safe = Math.max(0, d.safe - dt); d.dashCd -= dt; d.plugCd -= dt; d.dashT -= dt;
            if (d.power > 0) d.power -= dt;
            if (d.stun > 0) { d.stun -= dt; continue; }
            if (p.inp.aPressed) dash(p);
            if (p.inp.bPressed) plug(p);
            walk(p, dt);
            const i = cellOf(d);
            if (item[i]) {
              const v = (item[i] === 2 ? 3 : 1) * (hot ? 2 : 1);
              p.score += v;
              if (item[i] === 2) { G.popup('+' + v, PX(d.x), PY(d.y) - 44, '#1E9E8F'); G.sfx('coin', { vol: 0.35, pitch: 1.3 }); if (p.jelly) p.jelly.squash(0.35); }
              else if (!p.bot) G.sfx('blip', { vol: 0.2, pitch: 1.6 });
              item[i] = 0;
            }
            if (i === pepper) {
              pepper = -1; pepperT = G.rand(9, 13);
              d.power = POWER; d.emote = 'Я смелый!'; d.emoteT = 1.6;
              say(p.name + ' наелся перца — бегите!', 2);
              G.sfx('sizzle', { vol: 0.6 }); G.sfx('fanfare', { vol: 0.35 }); G.shake(6); G.buzz(p, 160);
              G.burst('ring', PX(d.x), PY(d.y), { color: '#E8263C', radius: 130 });
            }
          }
          // столкновения желеек
          for (const p of G.players) {
            const d = p.data;
            if (d.dead || d.stun > 0 || (d.power <= 0 && d.dashT <= 0)) continue;
            for (const q of G.players) {
              const e = q.data;
              if (q === p || e.dead || e.safe > 0 || near(d, e) > 0.75) continue;
              if (d.power > 0) { if (e.power <= 0) rob(p, q); }
              else if (e.power <= 0) bumpInto(p, q);
            }
          }
          for (const m of mice) {
            moveMouse(m, dt);
            for (const p of G.players) {
              const d = p.data;
              if (d.dead || near(d, m) > 0.6) continue;
              if (d.power > 0) { if (m.wait <= 0 || m.nom > 0) scare(p, m); }
              else if (m.wait <= 0 && d.safe <= 0) caught(p, m);
            }
          }
          for (let i = plugs.length - 1; i >= 0; i--) {
            const q = plugs[i];
            q.t -= dt; q.age += dt;
            if (q.t <= 0) { plugAt[q.i] = null; plugs.splice(i, 1); G.burst('dust', PX(q.i % C), PY((q.i / C) | 0), { n: 6, power: 0.5 }); }
          }
          // подсыпаем
          crumbT -= dt; berryT -= dt;
          if (crumbT <= 0) {
            crumbT = hot ? 0.25 : 0.5;
            let have = 0;
            for (const i of floor) if (item[i] === 1) have++;
            for (let k = Math.min(3, wantCrumbs - have); k > 0; k--) drop(1, 3);
          }
          if (berryT <= 0) {
            berryT = hot ? 0.7 : 2.4;
            let have = 0;
            for (const i of floor) if (item[i] === 2) have++;
            if (have < (hot ? 14 : 3 + (n > 4 ? 2 : 0))) drop(2, 3);
          }
          if (pepper < 0 && (pepperT -= dt) <= 0 && !G.players.some((p) => p.data.power > 0)) {
            for (let t = 0; t < 30; t++) {
              const i = any(floor);
              if (!plugAt[i] && farFromAll(i, 4)) {
                pepper = i; item[i] = 0; say('Перец храбрости!', 1.8);
                G.sfx('ding', { vol: 0.5 }); G.burst('ring', PX(i % C), PY((i / C) | 0), { color: '#E8263C', radius: 90 });
                break;
              }
            }
          }
          animate(dt);
        },

        timeUp() {
          // ничья за первое место — дополнительная крошка случайному из лидеров
          const top = Math.max(...G.players.map((p) => p.score));
          const tied = G.players.filter((p) => p.score === top);
          const lead = any(tied);
          if (tied.length > 1 && top > 0) { lead.score += 1; G.popup('Последняя крошка!', PX(lead.data.x), PY(lead.data.y) - 80, INK); }
          if (lead) {
            const d = lead.data;
            if (d.dead) respawn(lead);
            if (lead.jelly && lead.jelly.celebrate) lead.jelly.celebrate();
            G.burst('confetti', PX(d.x), PY(d.y) - 40, { n: 50, power: 0.9 });
            d.emote = 'Сырный король!'; d.emoteT = 9;
          }
          for (const m of mice) { G.burst('dust', PX(m.x), PY(m.y), { n: 10, power: 0.7 }); m.wait = 9; m.fear = true; }
          G.status(''); G.sfx('whistle', { vol: 0.6 }); G.shake(8);
        },

        bot(p, dt) {
          const d = p.data, L = G.level, inp = p.inp;
          inp.a = false; inp.b = false; inp.x = 0; inp.y = 0;
          if (d.dead || d.x === undefined) return;
          d.thinkT -= dt;
          const c = Math.round(d.x), r = Math.round(d.y);
          const centred = Math.abs(d.x - c) < 0.09 && Math.abs(d.y - r) < 0.09;
          const key = r * C + wrapC(c);
          if (d.thinkT <= 0 || (centred && d.at !== key)) {
            d.at = centred ? key : -1;
            d.thinkT = 0.5 - L * 0.34 + Math.random() * 0.1;
            think(p);
            if (d.flee) {
              if (d.close < 2.4 && d.plugCd <= 0 && Math.random() < L * 0.5) inp.b = true;
              if (d.dashCd <= 0 && Math.random() < L * 0.7) inp.a = true;
            } else if (d.dashCd <= 0 && Math.random() < L * (d.power > 0 ? 0.6 : 0.12)) inp.a = true;
          }
          if (d.next >= 0) {
            const q = DIRS[d.next];
            inp.x = q[0]; inp.y = q[1];
          }
        },

        draw(ctx) {
          const k = (window.JELLY && JELLY.pixelScale(ctx)) || 1;
          if (k !== K) build(k);
          ctx.drawImage(bg, 0, 0, 1600, 900);
          if (hot) {
            ctx.strokeStyle = Math.floor(clockT * 3) % 2 ? '#E8263C' : '#FFD23F'; ctx.lineWidth = 8;
            rr(ctx, X0 - 11, Y0 - 9, W + 22, H + 17, 22); ctx.stroke();
          }
          for (const i of floor) {
            if (!item[i]) continue;
            if (item[i] === 1) ctx.drawImage(sp.crumb, PX(i % C) - 16, PY((i / C) | 0) - 16, 32, 32);
            else ctx.drawImage(sp.berry, PX(i % C) - 28, PY((i / C) | 0) - 28 + Math.sin(clockT * 4 + i) * 2, 56, 56);
          }
          if (pepper >= 0) {
            const x = PX(pepper % C), y = PY((pepper / C) | 0), s = 78 + Math.sin(clockT * 7) * 8;
            ctx.strokeStyle = '#E8263C'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, 34 + (clockT * 30) % 16, 0, TAU); ctx.stroke();
            ctx.drawImage(sp.pepper, x - s / 2, y - s / 2, s, s);
          }
          for (const q of plugs) {
            const s = 72 * G.ease(Math.min(1, q.age / 0.2)), x = PX(q.i % C), y = PY((q.i / C) | 0);
            if (q.t < 1 && Math.floor(q.t * 8) % 2) ctx.globalAlpha = 0.55;
            ctx.drawImage(sp.plug, x - s / 2, y - s / 2, s, s);
            ctx.globalAlpha = 1;
            ctx.strokeStyle = q.owner.color; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y - 4, 13, -Math.PI / 2, -Math.PI / 2 + TAU * q.t / PLUG_T); ctx.stroke();
          }
          const list = G.players.filter((p) => p.jelly && !p.data.fly).sort((a, b) => a.data.y - b.data.y);
          const ms = mice.slice().sort((a, b) => a.y - b.y);
          let mi = 0;
          for (const p of list) {
            const d = p.data, x = PX(d.x), y = PY(d.y);
            while (mi < ms.length && ms[mi].y < d.y) drawMouse(ctx, ms[mi++]);
            ctx.strokeStyle = p.color; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(x, y + 22, 29, 10, 0, 0, TAU); ctx.stroke();
            if (d.power > 0 && (d.power > 1.5 || Math.floor(clockT * 8) % 2)) {
              ctx.fillStyle = '#FF8A2B';
              for (let i = 0; i < 9; i++) {
                const a = i / 9 * TAU + clockT * 3, rad = 38 + Math.sin(clockT * 12 + i * 2) * 5;
                ctx.beginPath(); ctx.arc(x + Math.cos(a) * rad, y - 2 + Math.sin(a) * rad * 0.9, 6, 0, TAU); ctx.fill();
              }
            }
            G.drawJelly(ctx, p, { emote: d.emoteT > 0 ? d.emote : null, scale: d.power > 0 ? 1.15 : 1, alpha: d.safe > 0 && Math.floor(clockT * 10) % 2 ? 0.45 : 1 });
            if (d.stun > 0) for (let i = 0; i < 3; i++) { const a = clockT * 6 + i * TAU / 3; G.draw.text(ctx, '★', x + Math.cos(a) * 24, y - 36 + Math.sin(a) * 7, { size: 20, color: '#FFD23F', outline: 5 }); }
          }
          while (mi < ms.length) drawMouse(ctx, ms[mi++]);
          for (const p of G.players) {
            const d = p.data, f = d.fly;
            if (!f || !p.jelly) continue;
            const y = f.y - (f.t * 560 - f.t * f.t * 320), x = f.x + f.vx * f.t;
            if (f.t < 1.5) {
              ctx.save();
              ctx.translate(x, y); ctx.rotate(f.t * 9 * (f.vx > 0 ? 1 : -1)); ctx.translate(-p.jelly.x, -p.jelly.y);
              G.drawJelly(ctx, p, { name: false });
              ctx.restore();
            }
          }
        },

        destroy() { mice = []; plugs = []; bg = null; sp = null; },
      };
    },
  });
})();
