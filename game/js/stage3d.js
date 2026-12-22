// ЖЕЛЕЙКИ — 3D-сцена: один WebGL-холст во весь экран под 2D-холстом.
// Договор — SPEC.md, раздел «3D-игры». Игры не создают своих рендереров.
(() => {
  'use strict';
  const VW = 1600, VH = 900;
  const S3 = { ok: false, renderer: null, canvas: null, visible: false, quality: 'auto', scale: 1, gpuMs: 0 };
  window.STAGE3D = S3;

  /* ---------- качество ----------
     auto — разрешение 3D само подстраивается под видеокарту, high — всегда полное, low — всегда быстрое. */
  const KEY = 'zheleyki-3dscale', MIN = 0.55, TARGET = 10.5;   // мс видеокарты на 3D; остальное — 2D-слой и браузер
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
      S3.renderer = r;
      S3.canvas = c;
      S3.ok = true;
      resize();
      window.addEventListener('resize', resize);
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
    resize();
  };

  /* ---------- автоподстройка ----------
     Меряем время видеокарты (EXT_disjoint_timer_query). Если браузер его не даёт — смотрим на интервал кадров:
     только вниз, и если уменьшение не помогло (телевизор 50 Гц, медленный процессор) — возвращаемся и больше не трогаем. */
  let ext = null, extTried = false, query = null, qBusy = false, samples = [], gaps = [], lastT = 0, lastChange = 0, upVotes = 0, stuck = false, before = null;
  function setAuto(v, now) {
    auto = Math.round(Math.max(MIN, Math.min(1, v)) * 20) / 20;
    lastChange = now; samples = []; gaps = []; upVotes = 0;
    try { localStorage.setItem(KEY, String(auto)); } catch (e) {}
    resize();
  }
  const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  function tune(now) {
    const gap = now - lastT; lastT = now;
    if (gap > 250) { gaps = []; samples = []; lastChange = now; return; }   // вкладку прятали или игра только началась
    gaps.push(gap); if (gaps.length > 60) gaps.shift();
    if (S3.quality !== 'auto' || now - lastChange < 900) return;
    if (ext) {
      if (samples.length < 20) return;
      const ms = S3.gpuMs = median(samples); samples = [];
      const v = auto * Math.sqrt(TARGET / Math.max(0.5, ms));
      if (ms > TARGET * 1.15 && auto > MIN) setAuto(Math.min(v, auto - 0.05), now);
      else if (auto < 1 && v > auto + 0.07) { if (++upVotes >= 4) setAuto(Math.min(v, auto + 0.15), now); }
      else upVotes = 0;
      return;
    }
    if (stuck || gaps.length < 50) return;
    const ms = median(gaps);
    if (before && ms > before.ms * 0.94) { stuck = true; setAuto(before.scale, now); before = null; return; }
    before = null;
    if (ms > 19.5 && auto > MIN) { const b = { ms, scale: auto }; setAuto(auto - 0.15, now); before = b; }
  }
  function beginQuery(gl) {
    if (!extTried) { extTried = true; try { ext = S3.renderer.capabilities.isWebGL2 ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null; } catch (e) { ext = null; } }
    if (!ext) return false;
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

  S3.render = function (scene, camera) {
    if (!S3.ok || !scene || !camera) return;
    if (camera.isPerspectiveCamera) {
      const a = window.innerWidth / Math.max(1, window.innerHeight);
      if (Math.abs(camera.aspect - a) > 1e-3) { camera.aspect = a; camera.updateProjectionMatrix(); }
    }
    if (!scene.userData.ordered) { scene.userData.ordered = true; try { orderScene(scene); } catch (e) { console.warn(e); } }
    tune(performance.now());
    const gl = S3.renderer.getContext(), q = beginQuery(gl);
    S3.renderer.render(scene, camera);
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
