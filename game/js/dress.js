/* Гардероб на большом экране: для тех, кто играет с этого компьютера (клавиатура, джойстики).
   У игроков с телефоном свой гардероб в пульте, сюда они не попадают. Подключается до host.js.
   DRESS.create(o) → { render(card), open(key), key(), changed(), nav(dir) } */
(function () {
  'use strict';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };

  function create(o) {
    let card = null, who = '', cat = 'flavor', cur = '', navOn = false, jelly = null, view = null, raf = 0, last = 0;
    const me = () => o.players().find((a) => a.key === who) || null;
    const $ = (s) => card.querySelector(s);
    const btn = (cls, text, nav, fn) => { const b = el('button', cls, text); b.dataset.nav = nav; b.addEventListener('click', (e) => { cur = nav; fn(e); }); return b; };

    function render(c) {
      card = c;
      const a = me();
      if (!a) return;
      c.classList.add('dress'); c.innerHTML = '';
      const side = el('div', 'dr-side'), main = el('div', 'dr-main');
      side.append(el('h2', '', 'Гардероб'), el('div', 'dr-who'));
      view = el('canvas'); view.className = 'dr-view'; view.width = 520; view.height = 520; view.setAttribute('aria-label', 'Твоё желе');
      view.addEventListener('pointerdown', () => { if (jelly) jelly.poke(0, 1, 0.8); o.play('wobble'); });
      const name = el('label', 'dr-name'), inp = el('input');
      inp.type = 'text'; inp.maxLength = 14; inp.autocomplete = 'off'; inp.spellcheck = false; inp.value = a.name;
      inp.addEventListener('input', () => { const t = me(); if (t) { o.rename(t, inp.value); tabs(); } });
      inp.addEventListener('blur', () => { const t = me(); if (t) inp.value = t.name; });
      name.append(el('span', '', 'Имя'), inp);
      const acts = el('div', 'dr-acts');
      acts.append(btn('magnet', 'Случайно', 'rand', () => put(WARDROBE.randomLook())), btn('magnet dr-ok', 'Готово', 'done', () => { o.play('select'); o.done(); }));
      side.append(view, name, acts);
      const cats = el('div', 'dr-cats');
      WARDROBE.categories.forEach((q) => cats.append(btn('dr-cat', q.name, 'c-' + q.id, () => pickCat(q.id))));
      main.append(cats, el('div', 'dr-grid'), el('p', 'dr-keys', o.pad(a) ? 'L1 и R1 — раздел, △ — случайно, ○ — готово' : 'Стрелки и Enter — выбрать, Q и E — раздел, Esc — готово'));
      c.append(side, main);
      jelly = new Jelly(a.player.look, { r: 122 });
      tabs(); grid(); play();
    }

    // за одним компьютером могут сидеть несколько: переключаемся по портретам
    function tabs() {
      const box = $('.dr-who'), l = o.players();
      box.innerHTML = ''; box.hidden = l.length < 2;
      l.forEach((a) => {
        const b = btn('dr-p' + (a.key === who ? ' is-on' : ''), '', 'p-' + a.key, () => { o.play('blip'); open(a.key); });
        const c = el('canvas'); c.width = c.height = 80; b.title = a.name;
        try { JELLY.drawPortrait(c.getContext('2d'), a.player.look, 40, 44, 60, 0); } catch (e) { /* останется имя в подсказке */ }
        b.append(c); box.append(b);
      });
      mark(false);
    }

    function grid() {
      const a = me(), box = $('.dr-grid');
      box.innerHTML = ''; box.scrollTop = 0;
      card.querySelectorAll('.dr-cat').forEach((b) => b.classList.toggle('is-on', b.dataset.nav === 'c-' + cat));
      WARDROBE.list(cat).forEach((it) => {
        const b = btn('dr-item', '', 'i-' + it.id, () => {
          const t = me(); if (!t) return;
          if (t.player.look[cat] === it.id) { if (jelly) jelly.poke(0, -1, 0.4); o.play('wobble'); return; }
          put(Object.assign({}, t.player.look, { [cat]: it.id }));
        });
        const c = el('canvas'); c.width = c.height = 144;
        b.append(c, el('span', '', it.name)); box.append(b);
      });
      icons(a);
    }
    function icons(a) {
      const l = WARDROBE.list(cat);
      card.querySelectorAll('.dr-item').forEach((b, i) => {
        const c = b.firstChild.getContext('2d'), on = a.player.look[cat] === l[i].id;
        b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
        c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 72, 72);
        try { JELLY.drawItemIcon(c, cat, l[i].id, a.player.look, 36, 36, 66); } catch (e) { /* хватит названия */ }
      });
      mark(false);
    }

    function put(look) {
      const a = me(); if (!a) return;
      o.wear(a, look);
      jelly.setLook(look); jelly.squash(0.7);
      o.play('pop', { vol: 0.6 });
      icons(a); tabs();
    }
    function pickCat(id) { cat = id; if (!navOn) cur = first(); o.play('blip'); grid(); }
    function stepCat(d) { const l = WARDROBE.categories, i = l.findIndex((q) => q.id === cat); pickCat(l[(i + d + l.length) % l.length].id); if (navOn) { cur = first(); mark(true); } }
    const first = () => { const a = me(); return 'i-' + (a ? a.player.look[cat] : ''); };

    function play() {
      cancelAnimationFrame(raf); last = 0;
      const step = (t) => {
        if (!view || !view.isConnected) { jelly = view = null; return; }   // карточку закрыли
        raf = requestAnimationFrame(step);
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
        const c = view.getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 520, 520);
        c.fillStyle = '#FFF'; c.strokeStyle = '#2B1A3D'; c.lineWidth = 6;
        c.beginPath(); c.ellipse(260, 440, 210, 42, 0, 0, Math.PI * 2); c.fill(); c.stroke();
        c.lineWidth = 3; c.strokeStyle = '#A9CBF5'; c.beginPath(); c.ellipse(260, 436, 160, 27, 0, 0, Math.PI * 2); c.stroke();
        jelly.update(dt, { x: 260, y: 314, vx: 0, vy: 0, grounded: true, facing: 1 });
        jelly.draw(c, {});
      };
      raf = requestAnimationFrame(step);
    }

    function open(key) { who = key; cur = first(); if (card && view && view.isConnected) render(card); }

    /* ---------- стрелки и джойстик ---------- */
    const list = () => [...card.querySelectorAll('[data-nav]')].filter((b) => b.offsetWidth);   // спрятанные портреты не в счёт
    function mark(show) {
      if (!card) return;
      list().forEach((b) => b.classList.toggle('is-nav', navOn && b.dataset.nav === cur));
      const b = card.querySelector('.is-nav');
      if (b && show) b.scrollIntoView({ block: 'nearest' });
    }
    function nav(dir) {
      if (!card || !me()) return;
      if (dir === 'back' || dir === 'start') { o.play('back'); o.done(); return; }
      if (dir === 'prev' || dir === 'next') { stepCat(dir === 'prev' ? -1 : 1); return; }
      if (dir === 'random') { put(WARDROBE.randomLook()); return; }
      const all = list(); let b = all.find((q) => q.dataset.nav === cur);
      if (!navOn || !b) { navOn = true; if (!b) { cur = first(); b = all.find((q) => q.dataset.nav === cur); } if (dir !== 'ok') { mark(true); o.play('blip'); return; } }
      if (dir === 'ok') { if (b) b.click(); if (card && view) mark(true); return; }
      const c = b.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2, side = dir === 'left' || dir === 'right';
      let best = null, bd = 1e9;
      for (const q of all) {
        if (q === b) continue;
        const r = q.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
        const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy, off = Math.abs(side ? dy : dx);
        // влево-вправо — сначала по своему ряду, а из сетки налево к кнопкам — к ближайшей
        if (main < 6) continue;
        const d = main + off * (side ? 2 : 0.6) + (side && off > (c.height + r.height) / 2 ? 400 : 0);
        if (d < bd) { bd = d; best = q; }
      }
      // вправо с последней вещи ряда — на первую следующего
      if (dir === 'right' && b.classList.contains('dr-item')) { const n = b.nextElementSibling; best = n || b; }
      if (best) { cur = best.dataset.nav; o.play('blip'); }
      mark(true);
    }
    addEventListener('pointerdown', () => { if (navOn) { navOn = false; mark(false); } });

    // кто-то сел или ушёл; ушёл тот, кого одевали, — одеваем следующего или закрываем
    function changed() {
      if (!card || !view || !view.isConnected) return;
      if (!me()) { const l = o.players(); if (l.length) open(l[0].key); else o.done(); return; }
      tabs();
    }
    return { render, open, key: () => who, changed, nav };
  }
  window.DRESS = { create };
})();
