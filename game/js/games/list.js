/* Список мини-игр. Новая игра = файл js/games/<id>.js + строка здесь. Подключается после party.js. */
(function () {
  var FILES = [
    'sumo',       // Тарелка-сумо (образец)
    'pan',        // Горячая сковорода
    'whisk',      // Венчик
    'cherryball', // Вишнёвый футбол
    'race',       // Желейный забег
    'freeze',     // Холодильник смотрит
    'toaster',    // Тостер
    'berries',    // Ягодный дождь
    'paint',      // Варенье по скатерти
    'stack',      // Башня из желе
    'dumpling',   // Горячий пельмень
    'recipe',     // Повтори рецепт
    'fishing',    // Рыбалка в супе
    'karaoke',    // Караоке-кастрюля
    'pepper',     // Перцовые бомбочки
    'maze',       // Сырный лабиринт
    'noodle',     // Лапша-змейка
    'golf',       // Гольф горошиной
    'teacup',     // Чайные всадники
    'soda',       // Побег из газировки
    'hide',       // Кто тут желейка?
    'peas',       // Горох-отбивайка
    'count',      // Сколько горошин?
    'tug',        // Перетяни спагетти
  ];
  var base = (document.currentScript && document.currentScript.src || '').replace(/list\.js(\?.*)?$/, '');
  var v = (document.currentScript && document.currentScript.src.split('?')[1]) || '';
  for (var i = 0; i < FILES.length; i++) {
    document.write('<script src="' + base + FILES[i] + '.js' + (v ? '?' + v : '') + '"><\/script>');
  }
})();
