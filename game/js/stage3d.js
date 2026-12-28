// ЖЕЛЕЙКИ — 3D-сцена: один WebGL-холст во весь экран под 2D-холстом.
// Договор — SPEC.md, раздел «3D-игры». Игры не создают своих рендереров.
(() => {
  'use strict';
  const VW = 1600, VH = 900;
  const S3 = { ok: false, renderer: null, canvas: null, visible: false, quality: 'auto', scale: 1, gpuMs: 0 };
  window.STAGE3D = S3;

  /* ---------- качество ----------
     auto — разрешение 3D само подстраивается под видеокарту, high — всегда полное, low — всегда быстрое. */
  const KEY = 'zheleyki-3dscale', MIN = 0.55, TARGET = 9;   // мс видеокарты на 3D; остальное — 2D-слой и браузер
  let auto = 1;
  try { const v = parseFloat(localStorage.getItem(KEY)); if (v >= MIN && v <= 1) auto = v; } catch (e) {}
  const wanted = () => (S3.quality === 'high' ? 1 : S3.quality === 'low' ? 0.6 : auto);

  // Мягкая тень за 4 выборки (билинейная) вместо 17–25 у three.js: на полу во весь экран это десятки миллисекунд.
  function cheapShadows() {
    const k = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[k];
    const a = src.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), b = src.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
    if (a < 0 || b < a) return;
    THREE.ShaderChunk[k] = src.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
      vec2 zT = vec2( 1.0 ) / shadowMapSize;
      vec2 zF = fract( shadowCoord.xy * shadowMapSize - 0.5 );
      vec2 zU = shadowCoord.xy - zF * zT;
      shadow = mix(
        mix( texture2DCompare( shadowMap, zU, shadowCoord.z ), texture2DCompare( shadowMap, zU + vec2( zT.x, 0.0 ), shadowCoord.z ), zF.x ),
        mix( texture2DCompare( shadowMap, zU + vec2( 0.0, zT.y ), shadowCoord.z ), texture2DCompare( shadowMap, zU + zT, shadowCoord.z ), zF.x ),
        zF.y );
    ` + src.slice(b);
  }

  function init() {
    if (!window.THREE) return;
    try {
      cheapShadows();
      const c = document.createElement('canvas');
      c.id = 'world3d';
      c.setAttribute('aria-hidden', 'true');
      c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;z-index:0';
      document.body.insertBefore(c, document.body.firstChild);
      const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: false, powerPreference: 'high-performance' });
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFShadowMap;
      r.outputEncoding = THREE.sRGBEncoding;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.05;
      r.setClearColor(0xFFE9C7, 1);
      r.debug.checkShaderErrors = false;   // проверка ошибок «краски» останавливает кадр, пока видеокарта её не соберёт
      r.shadowMap.autoUpdate = false;   // тени обновляем через кадр — см. render
      S3.renderer = r;
      S3.canvas = c;
      S3.ok = true;
      resize();
      window.addEventListener('resize', resize);
      // после потери контекста старый запрос времени не ответит никогда
      c.addEventListener('webglcontextrestored', () => { query = null; qBusy = false; extTried = false; ext = null; });
    } catch (e) {
      console.warn('3D недоступно:', e);
      S3.ok = false;
    }
  }

  function resize() {
    if (!S3.renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    // на 4K-телевизоре держим разумное разрешение, иначе падает FPS
    // 3D дороже 2D: не больше 1.5× и не шире ~1920 px — на ТВ разницы не видно, а FPS держится
    S3.scale = wanted();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, 1920 / Math.max(1, w)) * S3.scale;
    S3.renderer.setPixelRatio(dpr);
    S3.renderer.setSize(w, h, false);
  }

  S3.setQuality = function (q) {
    q = q === 'high' || q === 'low' ? q : 'auto';
    if (q === S3.quality) return;
    S3.quality = q;
    resetTune(performance.now());   // замеры, набранные на другом разрешении, не годятся
    resize();
  };

  /* ---------- автоподстройка ----------
     Меряем время видеокарты (EXT_disjoint_timer_query). Если браузер его не даёт — смотрим на интервал кадров:
     пробуем шаг вниз или вверх и проверяем, что вышло. Не помог шаг вниз (телевизор 50 Гц, медленный процессор) —
     возвращаемся и вниз больше не идём; не вышел шаг вверх — возвращаемся и две минуты не пробуем. */
  const EVERY = 6;   // спрашивать время у видеокарты каждый кадр нельзя: сам вопрос задерживает кадр
  let asked = 0;
  let ext = null, extTried = false, query = null, qBusy = false, samples = [], gaps = [], lastT = 0, lastChange = 0, upVotes = 0;
  let probe = null, noDown = false, noUpUntil = 0, smoothMs = 21;   // до 21 мс считаем плавным: телевизор 50 Гц — это 20
  // Смена чёткости пересоздаёт буферы видеокарты и может дать паузу до 0,1–0,2 с. Поэтому чёткость помнится
  // для каждой игры отдельно и ставится под шторкой; посреди раунда она только снижается, если игра не успевает.
  const MAP_KEY = 'zheleyki-3dscale-games', fell = new Set();
  let tag = null, byGame = {};
  try { byGame = JSON.parse(localStorage.getItem(MAP_KEY)) || {}; } catch (e) {}
  function remember(v) {
    if (!tag) return;
    byGame[tag] = v;
    try { localStorage.setItem(MAP_KEY, JSON.stringify(byGame)); } catch (e) {}
  }
  S3.playing = null;   // null — никто не сообщает (отладочная страница): подстраиваемся всегда
  S3.setTag = function (id) {
    if (!id || id === tag) return;
    tag = id;
    const v = +byGame[id];
    if (v >= MIN && v <= 1 && v !== auto) { auto = v; resetTune(performance.now()); resize(); }
  };
  // чётче — только со следующего раза, чтобы не дёрнуть картинку в игре
  function sharper(v, now) {
    if (S3.playing === null) { setAuto(v, now); return true; }
    if (!fell.has(tag)) remember(Math.round(Math.min(1, v) * 20) / 20);
    resetTune(now); lastChange = now + 20000;
    return false;
  }
  function resetTune(now) { samples = []; gaps = []; upVotes = 0; probe = null; lastChange = now; }
  function setAuto(v, now) {
    auto = Math.round(Math.max(MIN, Math.min(1, v)) * 20) / 20;
    resetTune(now);
    try { localStorage.setItem(KEY, String(auto)); } catch (e) {}
    remember(auto);
    resize();
  }
  const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  function tune(now) {
    const gap = now - lastT; lastT = now;
    if (gap > 250 || S3.playing === false) { resetTune(now); return; }   // вкладку прятали или игра только началась
    gaps.push(gap); if (gaps.length > 60) gaps.shift();
    if (S3.quality !== 'auto' || now - lastChange < 900) return;
    if (ext) {
      if (samples.length < 9) return;
      const ms = S3.gpuMs = median(samples); samples = [];
      const v = auto * Math.sqrt(TARGET / Math.max(0.5, ms));
      if (ms > TARGET * 1.15 && auto > MIN) { fell.add(tag); setAuto(Math.min(v * 0.94, auto - 0.1), now); }   // с запасом: один шаг вместо двух
      else if (auto < 1 && v > auto + 0.07) { if (++upVotes >= 4) sharper(Math.min(v, auto + 0.15), now); }
      else upVotes = 0;
      return;
    }
    if (gaps.length < 50) return;
    const ms = median(gaps), p = probe;
    probe = null;
    if (p && p.up && ms > Math.max(21, p.ms * 1.06)) { noUpUntil = now + 120000; setAuto(p.scale, now); return; }
    if (p && !p.up && ms > p.ms * 0.94) {
      // кадры идут ступеньками (16.7 → 33): одного шага может не хватить — пробуем до самого низа и только потом сдаёмся
      if (auto > MIN) { setAuto(auto - 0.15, now); probe = p; return; }
      noDown = true; smoothMs = Math.max(21, p.ms * 1.03); setAuto(p.scale, now); return;
    }
    const was = auto;
    if (!noDown && ms > 21 && auto > MIN) { fell.add(tag); setAuto(auto - 0.15, now); probe = { ms, scale: was, up: false }; }
    else if (auto < 1 && ms < smoothMs && now > noUpUntil && now - lastChange > 8000) { if (sharper(auto + 0.1, now)) probe = { ms, scale: was, up: true }; }
  }
  function beginQuery(gl) {
    if (!extTried) { extTried = true; try { ext = S3.renderer.capabilities.isWebGL2 ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null; } catch (e) { ext = null; } }
    if (!ext || S3.quality !== 'auto' || ++asked % EVERY) return false;
    if (qBusy) {
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return false;
      qBusy = false;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; if (ms > 0.1 && ms < 500) samples.push(ms); }
    }
    query = query || gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    return true;
  }

  /* ---------- порядок отрисовки ----------
     Полы, стены и подложки занимают весь экран и часто лежат друг под другом. Рисуем их последними, сверху вниз:
     закрытые пиксели видеокарта отбрасывает, а не закрашивает по три раза. Прозрачное не трогаем. */
  function orderScene(scene) {
    const big = [], box = new THREE.Box3(), size = new THREE.Vector3();
    scene.updateMatrixWorld();
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.renderOrder !== 0 || !o.geometry || !o.material || o.material.transparent) return;
      if (o.name === 'outline' || o.material.isShaderMaterial) { o.renderOrder = 5; return; }
      if (!o.geometry.attributes.position) return;
      box.setFromObject(o, false).getSize(size);
      const flat = Math.min(size.x, size.y, size.z) < 0.05;
      if (flat && Math.max(size.x, size.y, size.z) > 8) big.push({ o, floor: size.y < 0.05, y: box.max.y });
    });
    big.sort((a, b) => (a.floor - b.floor) || (b.y - a.y));
    big.forEach((b, i) => { b.o.renderOrder = 10 + i; });
  }

  /* Видеокарта собирает «краски» (шейдеры) при первом показе — заминка до 0,4 с. Она прячется за шторкой варенья,
     а собранное не выбрасываем, когда игра закончилась: вторая 3D-игра и дубли начинаются без заминки. */
  const kept = new Set();
  function keep() { for (const p of S3.renderer.info.programs) if (!kept.has(p)) { kept.add(p); p.usedTimes++; } }

  /* Предметы, которые появятся посреди раунда (брызги, бонусы, вспышки), показываем видеокарте заранее, один раз
     и за шторкой: иначе в момент появления она собирает краски и загружает сетки, а кадр замирает на 50–150 мс. */
  function warm(scene, camera) {
    const back = [];
    scene.traverse((o) => {
      if (o.isLight) return;
      const m = { o, v: o.visible, c: o.frustumCulled, n: o.isInstancedMesh ? o.count : -1 };
      if (o.visible && !o.frustumCulled && m.n !== 0) return;
      let lit = false;
      if (!o.visible) o.traverse((k) => { if (k.isLight) lit = true; });   // спрятанная лампа меняет все краски — не будим
      if (lit) return;
      back.push(m); o.visible = true; o.frustumCulled = false;
      if (m.n === 0) o.count = 1;
    });
    try { S3.renderer.shadowMap.needsUpdate = true; S3.renderer.render(scene, camera); }
    finally { for (const m of back) { m.o.visible = m.v; m.o.frustumCulled = m.c; if (m.n === 0) m.o.count = 0; } }
  }
  S3.warm = warm;

  let frame = 0, lastScene = null;
  // показ игры в «телевизоре» перед раундом: { x, y, w, h } в виртуальных координатах — сцена рисуется только в это окно.
  // project() при этом не меняется: подписи поверх сцены рисуют тем же сдвигом и масштабом
  S3.window = null;
  function toWindow(v) {
    const w = window.innerWidth, h = window.innerHeight, S = Math.min(w / VW, h / VH), OX = (w - VW * S) / 2, OY = (h - VH * S) / 2, k = v.w / VW;
    const x = OX + S * v.x - k * OX, y = OY + S * v.y - k * OY;
    S3.renderer.setViewport(x, h - y - k * h, k * w, k * h);
    S3.renderer.setScissor(OX + S * v.x, h - (OY + S * (v.y + v.h)), S * v.w, S * v.h);
    S3.renderer.setScissorTest(true);
  }
  S3.render = function (scene, camera) {
    if (!S3.ok || !scene || !camera) return;
    if (camera.isPerspectiveCamera) {
      const a = window.innerWidth / Math.max(1, window.innerHeight);
      if (Math.abs(camera.aspect - a) > 1e-3) { camera.aspect = a; camera.updateProjectionMatrix(); }
    }
    if (!scene.userData.ordered) { scene.userData.ordered = true; try { orderScene(scene); } catch (e) { console.warn(e); } }
    if (!scene.userData.warmed) { scene.userData.warmed = true; try { warm(scene, camera); } catch (e) { console.warn(e); } }
    const win = S3.window;
    if (win) lastT = 0; else tune(performance.now());   // по маленькому окну качество не подбираем
    const gl = S3.renderer.getContext(), q = !win && beginQuery(gl);
    if (win) toWindow(win);
    // тень через кадр: глазу незаметно, а видеокарте заметно легче
    S3.renderer.shadowMap.needsUpdate = scene !== lastScene || (frame++ & 1) === 0;
    const first = scene !== lastScene; lastScene = scene;
    S3.renderer.render(scene, camera);
    if (win) { S3.renderer.setScissorTest(false); S3.renderer.setViewport(0, 0, window.innerWidth, window.innerHeight); }
    if (first || frame % 120 === 0) keep();
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); qBusy = true; }
  };

  S3.show = function (on) {
    on = !!on;
    if (!S3.canvas || S3.visible === on) return;
    S3.visible = on;
    S3.canvas.style.display = on ? 'block' : 'none';
  };

  // точка мира → виртуальные координаты 2D-холста (1600×900, вписан по центру)
  let tmp = null;
  S3.project = function (p, camera) {
    if (!S3.ok || !camera) return { x: -9999, y: -9999, visible: false };
    tmp = tmp || new THREE.Vector3();
    tmp.copy(p).project(camera);
    const w = window.innerWidth, h = window.innerHeight;
    const sx = (tmp.x * 0.5 + 0.5) * w, sy = (-tmp.y * 0.5 + 0.5) * h;
    const S = Math.min(w / VW, h / VH), OX = (w - VW * S) / 2, OY = (h - VH * S) / 2;
    return { x: (sx - OX) / S, y: (sy - OY) / S, visible: tmp.z > -1 && tmp.z < 1 };
  };

  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
