// ЖЕЛЕЙКИ — 3D-сцена: один WebGL-холст во весь экран под 2D-холстом.
// Договор — SPEC.md, раздел «3D-игры». Игры не создают своих рендереров.
(() => {
  'use strict';
  const VW = 1600, VH = 900;
  const S3 = { ok: false, renderer: null, canvas: null, visible: false };
  window.STAGE3D = S3;

  function init() {
    if (!window.THREE) return;
    try {
      const c = document.createElement('canvas');
      c.id = 'world3d';
      c.setAttribute('aria-hidden', 'true');
      c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;z-index:0';
      document.body.insertBefore(c, document.body.firstChild);
      const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: false, powerPreference: 'high-performance' });
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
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
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, 1920 / Math.max(1, w));
    S3.renderer.setPixelRatio(dpr);
    S3.renderer.setSize(w, h, false);
  }

  S3.render = function (scene, camera) {
    if (!S3.ok || !scene || !camera) return;
    if (camera.isPerspectiveCamera) {
      const a = window.innerWidth / Math.max(1, window.innerHeight);
      if (Math.abs(camera.aspect - a) > 1e-3) { camera.aspect = a; camera.updateProjectionMatrix(); }
    }
    S3.renderer.render(scene, camera);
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
