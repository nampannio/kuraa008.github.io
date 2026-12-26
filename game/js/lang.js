/* Язык игры: русский или казахский.
   Все надписи в коде — на русском. В казахском режиме перевод подставляется на выходе: при рисовании на холсте
   и в узлах страницы. Словарь — js/lang-kk.js, грузится только когда нужен. Составные строки («Раунд 2 из 5»)
   переводятся по кусочкам: самый длинный подходящий кусок слева направо.
   LANG.set('kk'|'ru'), LANG.t(строка), LANG.keep(строка) — уже переведено, LANG.name(имя) — имена не трогать.
   Событие 'zh-lang' на window — язык сменился. LANG.miss — что осталось без перевода (для проверки). */
(function () {
  'use strict';
  const CYR = /[а-яёА-ЯЁ]/, LET = /[a-zа-яёәғқңөұүһі0-9]/i, me = (document.currentScript || {}).src || 'js/lang.js', kk = me.replace('lang.js', 'lang-kk.js');
  const names = new Set(), miss = new Set(), rec = new WeakMap(), P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  const ATTR = ['title', 'placeholder', 'aria-label'];
  let lang = 'ru', want = 'ru', on = false, dict = null, parts = null, cache = new Map(), loading = null, watch = null, css = null, raw = null;

  // кусочки для составных строк: по первым двум знакам, длинные впереди
  function addPart(k, v) {
    const h = k.slice(0, 2);
    let a = parts.get(h);
    if (!a) parts.set(h, a = []);
    const old = a.findIndex((p) => p[0] === k);
    if (old >= 0) a.splice(old, 1);   // имя игрока важнее слова из словаря
    a.push([k, v, LET.test(k[0]), LET.test(k[k.length - 1])]);
    a.sort((x, y) => y[0].length - x[0].length);
  }
  function build() {
    dict = window.LANG_KK || {};
    parts = new Map();
    for (const k in dict) {
      const n = (k.match(/[а-яё]/gi) || []).length;
      if (n > 1 || (n === 1 && k[0] === ' ' && k[k.length - 1] === ' ')) addPart(k, dict[k]);
    }
    names.forEach((n) => { if (n.length > 1) addPart(n, n); });
  }
  function pieces(s) {
    let out = '', i = 0, rest = '';
    while (i < s.length) {
      let hit = null;
      const a = parts.get(s.slice(i, i + 2));
      if (a) for (const p of a) {
        const k = p[0];
        if (!s.startsWith(k, i) || (p[2] && i && LET.test(s[i - 1]))) continue;
        const e = s[i + k.length];
        if (p[3] && e && LET.test(e)) continue;
        hit = p; break;
      }
      if (hit) { out += hit[1]; i += hit[0].length; rest += ' '; } else { rest += s[i]; out += s[i++]; }
    }
    if (/[а-яё]{3}/i.test(rest) && miss.size < 600 && !/[әғқңөұүһі]/i.test(s)) miss.add(s);
    return out;
  }
  function find(s) {
    if (names.has(s)) return s;
    if (dict[s] !== undefined) return dict[s];
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), c = m[2].replace(/\s+/g, ' ');
    if (names.has(c)) return s;
    return m[1] + (dict[c] !== undefined ? dict[c] : pieces(c)) + m[3];
  }
  function t(s) {
    if (!on || LANG.off || typeof s !== 'string') return s;
    let r = cache.get(s);
    if (r !== undefined) return r;
    r = CYR.test(s) ? find(s) : s;
    if (cache.size > 5000) cache.clear();
    cache.set(s, r);
    if (r !== s && !cache.has(r)) cache.set(r, r);
    return r;
  }
  function keep(s) { if (on) cache.set(s, s); return s; }
  function name(n) { n = String(n || '').trim(); if (!n || names.has(n)) return; names.add(n); if (parts && n.length > 1) addPart(n, n); cache.clear(); }

  // --- холст ---
  function patch(yes) {
    if (!P) return;
    if (yes && !raw) {
      raw = { fillText: P.fillText, strokeText: P.strokeText, measureText: P.measureText };
      const f = raw.fillText, s = raw.strokeText, m = raw.measureText;
      P.fillText = function (a, x, y, w) { return w === undefined ? f.call(this, t(a), x, y) : f.call(this, t(a), x, y, w); };
      P.strokeText = function (a, x, y, w) { return w === undefined ? s.call(this, t(a), x, y) : s.call(this, t(a), x, y, w); };
      P.measureText = function (a) { return m.call(this, t(a)); };
    } else if (!yes && raw) { Object.assign(P, raw); raw = null; }
  }

  // --- страница ---
  function text(n) {
    const r = rec.get(n), v = n.data;
    if (r && v === r.out) return;
    if (!CYR.test(v)) return;
    const pa = n.parentElement;
    if (pa && (pa.tagName === 'SCRIPT' || pa.tagName === 'STYLE' || pa.closest('[translate=no]'))) return;
    const out = t(v);
    rec.set(n, { ru: v, out });
    if (out !== v) n.data = out;
  }
  function attrs(e) {
    for (const a of ATTR) {
      const v = e.getAttribute(a);
      if (!v) continue;
      let r = rec.get(e); if (!r) rec.set(e, r = {});
      if (r[a] && r[a].out === v) continue;
      if (!CYR.test(v)) continue;
      const out = t(v);
      r[a] = { ru: v, out };
      if (out !== v) e.setAttribute(a, out);
    }
  }
  function walk(root, fT, fE) {
    if (root.nodeType === 3) { fT(root); return; }
    if (root.nodeType !== 1) return;
    fE(root);
    const w = document.createTreeWalker(root, 5);
    for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? fT(n) : fE(n);
  }
  function backT(n) { const r = rec.get(n); if (r && r.out === n.data) n.data = r.ru; rec.delete(n); }
  function backE(e) { const r = rec.get(e); if (r) for (const a in r) if (e.getAttribute(a) === r[a].out) e.setAttribute(a, r[a].ru); rec.delete(e); }
  function page(yes) {
    if (yes) {
      walk(document.body, text, attrs);
      if (!watch) watch = new MutationObserver((l) => {
        for (const m of l) {
          if (m.type === 'characterData') text(m.target);
          else if (m.type === 'attributes') attrs(m.target);
          else m.addedNodes.forEach((n) => walk(n, text, attrs));
        }
      });
      watch.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
    } else if (watch) { watch.disconnect(); watch = null; walk(document.body, backT, backE); }
  }

  // --- шрифт: в Dela Gothic One нет казахских букв, под тем же именем подставляем Rubik Black ---
  function font(yes) {
    if (!yes) { if (css) css.remove(); css = null; return; }
    if (css) return;
    const el = css = document.createElement('style');
    document.head.appendChild(el);
    fetch('https://fonts.googleapis.com/css2?family=Rubik:wght@900&display=swap').then((r) => r.text()).then((s) => {
      el.textContent = s.replace(/font-family: 'Rubik';/g, "font-family: 'Dela Gothic One'; size-adjust: 106%;").replace(/font-weight: 900/g, 'font-weight: 400');
      if (css === el && document.fonts) for (const f of ['40px "Dela Gothic One"', '30px Pangolin']) document.fonts.load(f, 'АаӘәҚқ1a').then(() => dispatchEvent(new Event('zh-lang')), () => {});
    }).catch(() => {});
  }

  function apply() {
    if (want === 'kk' && !window.LANG_KK) { load(); return; }
    if (lang === want) return;
    lang = want;
    if (lang === 'kk') { if (!dict) build(); on = true; cache.clear(); font(true); patch(true); page(true); }
    else { page(false); patch(false); on = false; cache.clear(); font(false); }
    document.documentElement.lang = lang;
    dispatchEvent(new Event('zh-lang'));
  }
  function load() {
    if (loading) return;
    loading = document.createElement('script');
    loading.src = kk;
    loading.onload = apply;
    loading.onerror = (e) => { loading.remove(); loading = null; setTimeout(() => { if (want === 'kk') load(); }, 3000); };
    document.head.appendChild(loading);
  }
  function set(l) {
    want = l === 'kk' ? 'kk' : 'ru';
    if (document.body) apply(); else addEventListener('DOMContentLoaded', apply, { once: true });
  }
  addEventListener('zh-lang', () => { if (window.BACKDROP && BACKDROP.redraw) BACKDROP.redraw(); });
  window.LANG = { off: false /* true — строки уже переведены (внутри переноса по строкам) */, set, t, keep, name, miss, get lang() { return want; } };
})();
