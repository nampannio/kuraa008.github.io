/* Список 3D-мини-игр. Новая игра = файл js/games3d/<id>.js (dim: '3d') + строка здесь.
   Подключается после three.min.js, stage3d.js и kit3d.js. Договор — SPEC.md, «3D-игры». */
(function () {
  var FILES = [
    'brawl', 'splat', 'dash', 'pies', 'climb', 'hockey',
    'ladle',
    'toasters',  // Тосты-пушки
    'kart',      // Кухонный картинг
    'ants',      // Торт и муравьи
    'curling',   // Печеньковый кёрлинг
    'sugar',     // Кубики сахара
  ];
  var base = (document.currentScript && document.currentScript.src || '').replace(/list\.js(\?.*)?$/, '');
  var v = (document.currentScript && document.currentScript.src.split('?')[1]) || '';
  for (var i = 0; i < FILES.length; i++) {
    document.write('<script src="' + base + FILES[i] + '.js' + (v ? '?' + v : '') + '"><\/script>');
  }
})();
