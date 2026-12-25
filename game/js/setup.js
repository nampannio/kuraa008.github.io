/* Экран «Начать»: как пойдёт партия. Три режима выбора игр (свой список, случайные, голосование),
   число раундов, боты и длина игр. Подключается до host.js.
   SETUP.create(o) → { render(card), changed(key), nav(dir), summary() } */
(function () {
  'use strict';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
  const MODES = [
    { id: 'own', name: 'Свой список', text: 'Выбираете игры и карты заранее, по порядку',
      svg: '<path d="M10 6h28v37H10z" fill="#FFF"/><path d="M15 15l3 3 5-6M15 26l3 3 5-6M15 37l3 3 5-6" fill="none"/><path d="M28 16h6M28 27h6M28 38h6"/>' },
    { id: 'random', name: 'Случайные', text: 'Что выпадет, в то и играете. Без повторов',
      svg: '<path d="M8 15L24 7l16 8v18l-16 9-16-9z" fill="#FF6F91"/><path d="M8 15l16 8 16-8M24 23v19" fill="none"/><circle class="d" cx="24" cy="15" r="2.4"/><circle class="d" cx="13" cy="25" r="2"/><circle class="d" cx="19" cy="34" r="2"/><circle class="d" cx="30" cy="35" r="2"/><circle class="d" cx="32" cy="29" r="2"/><circle class="d" cx="35" cy="23" r="2"/>' },
    { id: 'vote', name: 'Голосование', text: 'Перед каждым раундом три карточки, решают игроки',
      svg: '<path d="M4 17l13-4 6 24-13 4z" fill="#8EDB4F"/><path d="M44 17l-13-4-6 24 13 4z" fill="#4DB8F0"/><path d="M16 8h16v27H16z" fill="#FFE14D"/><path d="M24 14l2.4 5 5 .6-3.7 3.6 1 5.3-4.7-2.6-4.7 2.6 1-5.3-3.7-3.6 5-.6z" fill="#FFF" transform="translate(3 2.6) scale(.875)"/>' },
  ];
  const plural = (n, a, b, c) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);

  function create(o) {
    const S = o.settings;
    let card = null, tab = 'all', cur = '', tiles = new Map();
    const gameOf = (id) => o.games().find((g) => g.id === id);
    const mapOf = (g, id) => (g && g.maps || []).find((m) => m.id === id);
    const own = () => { S.own = S.own.filter((w) => gameOf(w.g)); return S.own; };
    const isOwn = () => !o.cup() && S.pick === 'own';
    const thumb = (g, m) => 'img/games/' + g + (m ? '-' + m : '') + '.webp' + o.ver;
    const $ = (sel) => card.querySelector(sel);
    const btn = (cls, text, nav, fn) => { const b = el('button', cls, text); b.dataset.nav = nav; b.addEventListener('click', fn); return b; };
    function pic(g, m) {
      const i = new Image(); i.alt = ''; i.draggable = false;
      i.onerror = () => { if (m) { m = null; i.src = thumb(g, null); } else i.remove(); };
      i.src = thumb(g, m);
      return i;
    }
    function store() { o.save(); slots(); foot(); }

    function render(c) {
      card = c;
      const keep = cur;
      c.classList.add('setup');
      c.innerHTML = '';
      const cup = o.cup();
      const head = el('div', 'st-head');
      head.append(el('h2', '', cup ? 'Турнир' : 'Соберём партию'));
      if (!cup) {
        const box = el('div', 'st-rounds');
        box.append(el('span', '', 'Раундов'));
        o.rows.find((r) => r.key === 'rounds').values.forEach((v) => { const b = btn('', String(v), 'r' + v, () => { o.play('blip'); o.set('rounds', v); }); b.dataset.v = v; box.append(b); });
        head.append(box);
      }
      c.append(head);
      if (cup) c.append(el('p', 'muted', 'Игроки сходятся парами на вылет, остальные болеют. Игры выпадают случайно.'));
      else {
        const m = el('div', 'st-modes');
        MODES.forEach((d) => {
          const b = btn('st-mode', null, 'm-' + d.id, () => { cur = 'm-' + d.id; o.play('select'); o.set('pick', d.id); });
          b.dataset.v = d.id;
          b.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true">' + d.svg + '</svg>';
          const t = el('span'); t.append(el('b', '', d.name), el('i', '', d.text)); b.append(t);
          m.append(b);
        });
        c.append(m);
      }
      if (isOwn()) c.append(ownBox());
      const rows = el('div', 'st-rows');
      o.rows.forEach((r) => {
        if (r.key === 'rounds' || r.key === 'pick' || (r.key === 'dims' && isOwn()) || (r.key === 'twists' && cup)) return;
        const b = btn('set-row', null, 'o-' + r.key, () => { cur = 'o-' + r.key; o.cycle(r.key, 1); });
        b.dataset.row = r.key;
        b.append(el('span', '', r.label), el('span', 'val'));
        rows.append(b);
      });
      if (isOwn()) c.insertBefore(rows, $('.st-own')); else c.append(rows);
      const f = el('div', 'st-foot');
      f.append(el('p', 'st-sum'),
        btn('magnet st-back', 'Назад', 'back', () => { o.play('back'); o.back(); }),
        btn('magnet st-go', '', 'go', () => { if (o.ready()) o.start(); else { o.play('select'); o.lobby(); } }));
      c.append(f);
      values(); slots(); foot();
      cur = keep; mark(false);
    }

    function values() {
      card.querySelectorAll('[data-row]').forEach((b) => { b.lastChild.textContent = o.showValue(b.dataset.row, S[b.dataset.row]); });
      card.querySelectorAll('.st-rounds button').forEach((b) => { const on = +b.dataset.v === S.rounds; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
      card.querySelectorAll('.st-mode').forEach((b) => { const on = b.dataset.v === S.pick; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    }

    /* ---------- свой список ---------- */
    function ownBox() {
      const box = el('div', 'st-own'), top = el('div', 'st-tools');
      top.append(el('h3', '', 'Порядок игр'),
        btn('st-chip', 'Добрать случайными', 'fill', fill),
        btn('st-chip', 'Перемешать', 'mix', () => { const l = own(); for (let i = l.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [l[i], l[j]] = [l[j], l[i]]; } o.play('whoosh', { vol: 0.4 }); store(); }),
        btn('st-chip', 'Очистить', 'clear', () => { S.own = []; o.play('back'); store(); }));
      const tabs = el('div', 'book-tabs');
      o.tabs.forEach((t) => { const b = btn(t.id === tab ? 'is-on' : '', t.name, 't-' + t.id, () => { tab = t.id; o.play('blip'); tabs.querySelectorAll('button').forEach((q) => q.classList.toggle('is-on', q === b)); grid(); slots(); }); tabs.append(b); });
      box.append(top, el('div', 'st-slots'), el('h3', '', 'Нажми на игру, чтобы добавить'), tabs, el('div', 'st-grid'));
      setTimeout(() => { if (card && $('.st-grid') && !$('.st-grid').children.length) { grid(); slots(); mark(false); } }, 0);
      return box;
    }
    function fill() {
      const l = own(), used = new Set(l.map((w) => w.g));
      let bag = [];
      while (l.length < S.rounds) {
        if (!bag.length) {
          bag = o.games().filter((g) => !o.skipped(g.id) && (g.dim !== '3d' || o.can3d()) && !used.has(g.id));
          if (!bag.length) { if (!used.size) break; used.clear(); continue; }
        }
        const g = bag.splice((Math.random() * bag.length) | 0, 1)[0];
        used.add(g.id); l.push({ g: g.id, m: null });
      }
      o.play('pop'); store();
    }
    function grid() {
      const box = $('.st-grid'); box.innerHTML = ''; tiles = new Map();
      const f = (o.tabs.find((t) => t.id === tab) || o.tabs[0]).f, all = o.games();
      [...all.filter((g) => g.dim !== '3d'), ...all.filter((g) => g.dim === '3d')].filter(f).forEach((g) => {
        const b = btn('st-game' + (g.dim === '3d' ? ' is-3d' : ''), null, 'g-' + g.id, () => add(g));
        b.title = g.goal || '';
        b.disabled = g.dim === '3d' && !o.can3d();
        b.append(pic(g.id, null), el('b', '', g.name), el('em'));
        if (g.dim === '3d') b.append(el('u', '', '3D'));
        box.append(b); tiles.set(g.id, b);
      });
    }
    function add(g) {
      const l = own();
      cur = 'g-' + g.id;
      if (l.length >= S.rounds) { o.play('back'); o.toast('Список полон: ' + plural(S.rounds, 'игра', 'игры', 'игр') + '. Убери лишнюю или добавь раундов'); return; }
      l.push({ g: g.id, m: null });
      o.play('pop', { pitch: 1 + l.length * 0.02 }); store();
    }
    function slots() {
      const box = card && $('.st-slots');
      if (!box) return;
      box.innerHTML = '';
      const l = own();
      const n = Math.min(l.length, S.rounds), left = S.rounds - n;
      for (let i = 0; i < n + (left ? 1 : 0); i++) {   // пустые места — одной карточкой, чтобы игры ниже были видны
        const w = l[i], g = w && gameOf(w.g), s = el('div', 'st-slot' + (g ? '' : ' is-empty'));
        s.append(el('em', '', g || left === 1 ? i + 1 : (i + 1) + '–' + S.rounds));
        if (g) {
          const m = mapOf(g, w.m);
          s.append(pic(g.id, m && m.id), el('b', '', g.name));
          if (g.maps && g.maps.length) {
            const mb = btn('st-map', m ? m.name : 'любая карта', 's-map' + i, () => {
              const k = g.maps.findIndex((q) => q.id === w.m);
              w.m = k + 1 < g.maps.length ? g.maps[k + 1].id : null;
              cur = 's-map' + i; o.play('blip'); store(); mark(false);
            });
            mb.title = 'Сменить карту';
            s.append(mb);
          }
          const x = btn('st-x', '×', 's-x' + i, () => { l.splice(i, 1); o.play('back', { vol: 0.5 }); store(); mark(false); });
          x.title = 'Убрать из списка'; x.setAttribute('aria-label', 'Убрать «' + g.name + '»');
          s.append(x);
        } else s.append(el('span', '', '?'), el('b', '', left === 1 ? 'случайная' : plural(left, 'случайная', 'случайные', 'случайных')));
        box.append(s);
      }
      tiles.forEach((b, id) => {
        const at = l.slice(0, S.rounds).map((w, i) => (w.g === id ? i + 1 : 0)).filter(Boolean);
        b.querySelector('em').textContent = at.join(', ');
        b.classList.toggle('is-in', at.length > 0);
      });
    }

    /* ---------- низ карточки ---------- */
    function foot() {
      if (!card || !$('.st-go')) return;
      $('.st-go').textContent = o.ready() ? 'Играть' : 'К столу';
      let t = '';
      if (isOwn()) {
        const n = Math.min(own().length, S.rounds), left = S.rounds - n;
        t = left ? 'Выбрано ' + n + ' из ' + S.rounds + ', остальные — случайные' : 'Весь список собран';
      }
      $('.st-sum').textContent = t;
    }
    function changed(key) {
      if (!card || !card.classList.contains('setup')) return;
      if (key === 'pick') { const y = card.scrollTop; render(card); card.scrollTop = y; return; }
      if (key !== 'guests') { values(); if (key === 'rounds') slots(); }
      foot(); mark(false);
    }

    /* ---------- стрелки и геймпад: ближайшая кнопка в нужной стороне ---------- */
    const list = () => [...card.querySelectorAll('[data-nav]')].filter((b) => !b.disabled);
    function mark(show) {
      if (!card) return;
      list().forEach((b) => b.classList.toggle('is-nav', !!nav.on && b.dataset.nav === cur));
      const b = card.querySelector('.is-nav');
      if (b && show) b.scrollIntoView({ block: 'nearest' });
    }
    function nav(dir) {
      if (dir === 'start') { $('.st-go').click(); return; }
      if (dir === 'back') { o.play('back'); o.back(); return; }
      const all = list(), b = all.find((q) => q.dataset.nav === cur);
      if (!nav.on || !b) { nav.on = true; if (!b) cur = dir === 'ok' ? 'go' : (o.cup() ? all[0].dataset.nav : 'm-' + S.pick); if (dir === 'ok') { all.find((q) => q.dataset.nav === cur).click(); return; } mark(true); o.play('blip'); return; }
      if (dir === 'ok') { b.click(); mark(true); return; }
      if (b.dataset.row && (dir === 'left' || dir === 'right')) { o.cycle(b.dataset.row, dir === 'left' ? -1 : 1); return; }
      const c = b.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
      let best = null, bd = 1e9;
      for (const q of all) {
        if (q === b) continue;
        const r = q.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
        const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy, side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
        if (main < 6 || ((dir === 'left' || dir === 'right') && side > (c.height + r.height) / 2)) continue;
        const d = main + side * (dir === 'up' || dir === 'down' ? 0.35 : 2);
        if (d < bd) { bd = d; best = q; }
      }
      if (best) { cur = best.dataset.nav; o.play('blip'); }
      mark(true);
    }
    addEventListener('pointerdown', () => { if (nav.on) { nav.on = false; if (card) mark(false); } });

    function summary() {
      if (o.cup()) return 'Турнир на вылет';
      const n = plural(S.rounds, 'раунд', 'раунда', 'раундов');
      return n + ', ' + { own: 'свой список', random: 'случайные игры', vote: 'с голосованием' }[S.pick];
    }
    return { render, changed, nav, summary };
  }
  window.SETUP = { create };
})();
