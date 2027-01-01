/* Список мини-игр. Новая игра = файл js/games/<id>.js + строка здесь. Подключается после party.js. */
(function () {
  var FILES = [
    'top',        // помощник игр «вид сверху» (ZH.topdown, команды) — не игра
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
    'bubble',     // Мыльная мойка
    'siege',      // Осада десертов
    'ghost',      // Призрак кладовой
    'magnet',     // Магниты на холодильнике
    'dig',        // Раскопки в торте
    'planes',     // Салфетные самолётики
    'flip',       // Вверх тормашками
    'pool',       // Желейный бильярд
    'blind',      // Жмурки в темноте
    'chairs',     // Музыкальные тарелки
    'flag',       // Укради вишенку
    'cook',       // Две кухни
    'cat',        // Тише, кот спит!
    'swing',      // Мармеладные лианы
    'tied',       // Одной лакрицей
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
