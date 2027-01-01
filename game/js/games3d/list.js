/* Список 3D-мини-игр. Новая игра = файл js/games3d/<id>.js (dim: '3d') + строка здесь.
   Подключается после three.min.js, stage3d.js и kit3d.js. Договор — SPEC.md, «3D-игры». */
(function () {
  var FILES = [
    'arena',     // помощник: площадка, камера, подписи — не игра
    'brawl', 'splat', 'dash', 'pies', 'climb', 'hockey',
    'ladle',
    'toasters',  // Тосты-пушки
    'kart',      // Кухонный картинг
    'ants',      // Торт и муравьи
    'curling',   // Печеньковый кёрлинг
    'sugar',     // Кубики сахара
    'sink',      // Битва в раковине
    'dough',     // Ком из теста
    'hill',      // Царь блинной горы
    'volley',    // Зефирный волейбол
    'dive',      // Прыжок с полки
    'dodge',     // Ягодные вышибалы
    'basket',    // Ягодный баскетбол
    'waffle',    // Вафельный пол
    'boats',     // Суповой флот
    'tray',      // Не урони торт!
  ];
  var base = (document.currentScript && document.currentScript.src || '').replace(/list\.js(\?.*)?$/, '');
  var v = (document.currentScript && document.currentScript.src.split('?')[1]) || '';
  for (var i = 0; i < FILES.length; i++) {
    var src = base + FILES[i] + '.js' + (v ? '?' + v : '');
    // на экране игры меню не ждёт файлы игр: они догружаются следом, по порядку
    if (window.ZH_LAZY) { var s = document.createElement('script'); s.src = src; s.async = false; document.head.appendChild(s); }
    else document.write('<script src="' + src + '"><\/script>');
  }
})();
