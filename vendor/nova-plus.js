function lampaViewText(source,values){return window.LampaView && window.LampaView.text?window.LampaView.text(source,values):String(source).replace(/\{(\d+)\}/g,function(_,n){return String((values || [])[n]);});}
/* Online interface adapter. Provenance: THIRD-PARTY.md. */
(function () {
  'use strict';
  var jQuery = window.jQuery;

  if (window.nova_plus) return;
  window.nova_plus = true;

  var ENABLED_KEY = 'nova_plus_enabled';
  var SEEN_PERCENT = 90;
  var LOGO_DARK = 0.4;
  var LOGO_DARK_SHARE = 0.45;
  var LOGO_VISIBLE = 0.55;
  var LOGO_BRIGHT_SHARE = 0.12;
  var LOGO_TONE_KEY = 'nova_plus_logo_tone2';
  var LOGO_MEM = {};
  var LOGO_CACHE_KEY = 'nova_plus_logo_cache2';
  var LOGO_RETRY = 6 * 60 * 60 * 1000;
  var LEAVE_GRACE = 2500;
  var LOGO_WARM = {};
  var LOGO_BLIND = {};

  var filters = [];
  var scrolls = [];

  function get(key, def) {
    try { var raw = Lampa.Storage.value ? Lampa.Storage.value(key, '') : null; if (raw === 'false') return false; if (raw === 'true') return true; return Lampa.Storage.get(key, def); } catch (e) { return def; }
  }

  function onlineState() { return window.LampaView && window.LampaView.online; }
  function sourceAvailability(body) { var state = onlineState(); return state ? state.availability(body) : {state:'unknown',count:0}; }
  function progressReader() { var state = onlineState(); return state && movie ? state.reader(movie) : function () { return {found:false}; }; }

  function cached(key, size, def) {
    var out;
    try { out = Lampa.Storage.cache(key, size, def); } catch (e) { out = null; }
    if (!out || typeof out !== 'object') {
      out = def;
      try { Lampa.Storage.set(key, def); } catch (e) {}
    }
    return out;
  }

  function save(key, value) {
    try { Lampa.Storage.set(key, value); } catch (e) {}
  }

  function enabled() { return [false,'false',0,'0','no'].indexOf(get(ENABLED_KEY, true)) < 0; }
  function modeWide() { return true; }
  function heroEnabled() { return true; }
  function artEnabled() { return true; }
  function viewSerial() { return get('nova_plus_view', 'list'); }
  function viewMovie() { return get('nova_plus_movie_view', 'grid'); }
  function viewMode() { return serial ? viewSerial() : viewMovie(); }
  function viewKey() { return serial ? 'nova_plus_view' : 'nova_plus_movie_view'; }
  function preferredQuality() { return get('nova_plus_quality', 'auto'); }

  function focusRing() { return true; }

  function fullScreen() { return true; }

  function applyFullScreen() {
    try {
      var body = $('body');
      if (fullScreen()) body.addClass('nova-plus-full');
      else body.removeClass('nova-plus-full');
    } catch (e) {}
  }

  function edgeFade() { return false; }

  function applyEdgeFade() {
    try {
      var body = $('body');
      if (edgeFade()) body.addClass('nova-plus-fade');
      else body.removeClass('nova-plus-fade');
    } catch (e) {}
  }

  function applyFocusStyle() {
    try {
      var body = $('body');
      if (focusRing()) body.addClass('nova-plus-focus-ring');
      else body.removeClass('nova-plus-focus-ring');
    } catch (e) {}
  }

  var OWN = {
    nova_plus_set_mode: { ru: 'Вид карточки', uk: 'Вигляд картки', en: 'Card layout' },
    nova_plus_set_mode_descr: { ru: 'Широкий: две колонки, серии и файлы карточками. Классический: шапка, тулбар и список', uk: 'Широкий: дві колонки, серії та файли картками. Класичний: шапка, тулбар і список', en: 'Wide: two columns, episodes and files as cards. Classic: header, toolbar and list' },
    nova_plus_mode_wide: { ru: 'Широкий', uk: 'Широкий', en: 'Wide' },
    nova_plus_mode_skin: { ru: 'Классический', uk: 'Класичний', en: 'Classic' },
    nova_plus_locked_on: { ru: 'в широком виде всегда включено', uk: 'у широкому вигляді завжди увімкнено', en: 'always on in the wide layout' },
    nova_plus_locked_off: { ru: 'в широком виде не используется', uk: 'у широкому вигляді не використовується', en: 'not used in the wide layout' },
    nova_plus_watch: { ru: 'Смотреть', uk: 'Дивитися', en: 'Watch' },
    nova_plus_continue: { ru: 'Продолжить', uk: 'Продовжити', en: 'Continue' },
    nova_plus_from_start: { ru: 'Смотреть с начала', uk: 'Дивитися з початку', en: 'Watch from start' },
    nova_plus_next_episode: { ru: 'Следующая', uk: 'Наступна', en: 'Next' },
    nova_plus_first_new: { ru: 'Первая непросмотренная', uk: 'Перша непроглянута', en: 'First unwatched' },
    nova_plus_source: { ru: 'Источник', uk: 'Джерело', en: 'Source' },
    nova_plus_season: { ru: 'Сезон', uk: 'Сезон', en: 'Season' },
    nova_plus_voice: { ru: 'Перевод', uk: 'Переклад', en: 'Audio' },
    nova_plus_jump: { ru: 'Серии', uk: 'Серії', en: 'Episodes' },
    nova_plus_jump_pick: { ru: 'Выбрать серию', uk: 'Вибрати серію', en: 'Pick an episode' },
    nova_plus_files: { ru: 'Файлы', uk: 'Файли', en: 'Files' },
    nova_plus_playlist: { ru: 'Плейлист', uk: 'Плейлист', en: 'Playlist' },
    nova_plus_files_pick: { ru: 'Выбрать файл', uk: 'Вибрати файл', en: 'Pick a file' },
    nova_plus_view: { ru: 'Вид', uk: 'Вигляд', en: 'View' },
    nova_plus_view_list: { ru: 'Список', uk: 'Список', en: 'List' },
    nova_plus_view_grid: { ru: 'Плитка', uk: 'Плитка', en: 'Grid' },
    nova_plus_clarify: { ru: 'Уточнить поиск', uk: 'Уточнити пошук', en: 'Refine search' },
    nova_plus_more_sources: { ru: 'Ещё {count}', uk: 'Ще {count}', en: '{count} more' },
    nova_plus_season_progress: { ru: 'Просмотрено {seen} из {total}', uk: 'Переглянуто {seen} з {total}', en: 'Watched {seen} of {total}' },
    nova_plus_season_left: { ru: 'осталось {left}', uk: 'залишилось {left}', en: '{left} left' },
    nova_plus_season_planned: { ru: 'всего в сезоне {planned}', uk: 'усього в сезоні {planned}', en: '{planned} in the season' },
    nova_plus_season_available: { ru: 'у источника {available} из {total}', uk: 'у джерела {available} з {total}', en: 'source has {available} of {total}' },
    nova_plus_left: { ru: 'осталось', uk: 'залишилось', en: 'left' },
    nova_plus_loading_title: { ru: 'Ищем, где посмотреть', uk: 'Шукаємо, де подивитися', en: 'Looking for a source' },
    nova_plus_loading_start: { ru: 'Опрашиваем источники', uk: 'Опитуємо джерела', en: 'Checking sources' },
    nova_plus_sec: { ru: ' с', uk: ' с', en: ' s' },
    nova_plus_episode: { ru: 'Серия', uk: 'Серія', en: 'Episode' },
    nova_plus_action: { ru: 'Действие', uk: 'Дія', en: 'Action' },
    nova_plus_unknown: { ru: 'Неизвестно', uk: 'Невідомо', en: 'Unknown' },
    nova_plus_voice_dub: { ru: 'Дубляж', uk: 'Дубляж', en: 'Dubbed' },
    nova_plus_voice_mvo: { ru: 'Многоголосый', uk: 'Багатоголосий', en: 'Multi-voice' },
    nova_plus_voice_dvo: { ru: 'Двухголосый', uk: 'Двоголосий', en: 'Two-voice' },
    nova_plus_voice_avo: { ru: 'Авторский', uk: 'Авторський', en: 'Single-voice' },
    nova_plus_voice_orig: { ru: 'Оригинал', uk: 'Оригінал', en: 'Original' },
    nova_plus_voice_sub: { ru: 'Субтитры', uk: 'Субтитри', en: 'Subtitles' },
    nova_plus_voice_other: { ru: 'Другое', uk: 'Інше', en: 'Other' },
    nova_plus_try_source: { ru: 'Попробовать {name}', uk: 'Спробувати {name}', en: 'Try {name}' },
    nova_plus_all_sources: { ru: 'Все источники', uk: 'Всі джерела', en: 'All sources' },
    nova_plus_retry: { ru: 'Повторить', uk: 'Повторити', en: 'Retry' },
    nova_plus_auto_next: { ru: 'Через {sec} сек переключимся на «{name}»', uk: 'Через {sec} с перейдемо на «{name}»', en: 'Switching to "{name}" in {sec}s' },
    nova_plus_dead_all: { ru: 'Ни один источник ничего не нашёл', uk: 'Жодне джерело нічого не знайшло', en: 'No source found anything' },
    nova_plus_set_enable: { ru: 'Улучшенный онлайн-интерфейс', uk: 'Покращений онлайн-інтерфейс', en: 'Enhanced online interface' },
    nova_plus_set_enable_descr: { ru: 'Баннер, выбор источника и озвучки, карточки серий в совместимых онлайн-плагинах.', uk: 'Банер, вибір джерела й озвучення, картки серій у сумісних онлайн-плагінах.', en: 'Banner, source and audio selection, and episode cards for compatible online plugins.' },
    nova_plus_set_hero: { ru: 'Шапка с кнопкой', uk: 'Шапка з кнопкою', en: 'Header with button' },
    nova_plus_set_hero_descr: { ru: 'Кадр, прогресс и кнопка продолжения сверху', uk: 'Кадр, прогрес і кнопка продовження вгорі', en: 'Backdrop, progress and continue button on top' },
    nova_plus_set_hero_art: { ru: 'Кадр в шапке', uk: 'Кадр у шапці', en: 'Backdrop in header' },
    nova_plus_set_hero_art_descr: { ru: 'Выключите для компактной шапки без картинки', uk: 'Вимкніть для компактної шапки без картинки', en: 'Turn off for a compact header without artwork' },
    nova_plus_set_logo: { ru: 'Логотип вместо названия', uk: 'Логотип замість назви', en: 'Logo instead of title' },
    nova_plus_set_art_size: { ru: 'Качество кадра', uk: 'Якість кадру', en: 'Backdrop quality' },
    nova_plus_set_art_size_descr: { ru: 'Разрешение картинки в шапке. Выше — резче, но тяжелее', uk: 'Роздільна здатність картинки в шапці. Вище — різкіше, але важче', en: 'Header artwork resolution. Higher is sharper but heavier' },
    nova_plus_art_auto: { ru: 'Авто (по экрану)', uk: 'Авто (за екраном)', en: 'Auto (by screen)' },
    nova_plus_art_780: { ru: 'Обычное — 780px', uk: 'Звичайна — 780px', en: 'Normal — 780px' },
    nova_plus_art_1280: { ru: 'Высокое — 1280px', uk: 'Висока — 1280px', en: 'High — 1280px' },
    nova_plus_art_orig: { ru: 'Максимальное (тяжёлое)', uk: 'Максимальна (важка)', en: 'Maximum (heavy)' },
    nova_plus_set_logo_descr: { ru: 'Показывать логотип фильма в шапке, если он есть', uk: 'Показувати логотип фільму в шапці, якщо він є', en: 'Show the movie logo in the header when available' },
    nova_plus_set_full: { ru: 'Во всю ширину экрана', uk: 'На всю ширину екрана', en: 'Full width' },
    nova_plus_set_full_descr: { ru: 'Скрыть маленький постер и описание слева', uk: 'Сховати маленький постер і опис ліворуч', en: 'Hide the small poster and overview on the left' },
    nova_plus_set_fade: { ru: 'Размытые края постера', uk: 'Розмиті краї постера', en: 'Faded poster edges' },
    nova_plus_set_fade_descr: { ru: 'Растворять постер вверху по краям со всех сторон', uk: 'Розчиняти постер угорі по краях з усіх боків', en: 'Fade the header artwork out on every side' },
    nova_plus_set_probe: { ru: 'Проверять источники в фоне', uk: 'Перевіряти джерела у фоні', en: 'Check sources in background' },
    nova_plus_set_probe_descr: { ru: 'Проверять наличие видео у других источников. Отмечать доступные и показывать найденное качество.', uk: 'Перевіряти наявність відео в інших джерел. Позначати доступні та показувати знайдену якість.', en: 'Check other sources for available videos and show availability and reported quality.' },
    nova_plus_set_probe_ext: { ru: 'Источники проверяет сам онлайн-плагин, повторный обход не нужен', uk: 'Джерела перевіряє сам онлайн-плагін, повторний обхід не потрібен', en: 'The online plugin checks sources itself, no second pass needed' },
    nova_plus_set_switch: { ru: 'Автопереход по источникам', uk: 'Автоперехід по джерелах', en: 'Auto switch source' },
    nova_plus_set_switch_descr: { ru: 'Если источник не нашёл видео, автоматически попробовать следующий доступный.', uk: 'Якщо джерело не знайшло відео, автоматично спробувати наступне доступне.', en: 'Automatically try the next available source when no videos are found.' },
    nova_plus_set_view: { ru: 'Вид серий', uk: 'Вигляд серій', en: 'Episodes layout' },
    nova_plus_set_view_descr: { ru: 'Показывать серии списком или плиткой. Также переключается кнопкой над сериями.', uk: 'Показувати серії списком або плиткою. Також перемикається кнопкою над серіями.', en: 'Show episodes as a list or grid. Also available from the button above the episodes.' },
    nova_plus_set_movie_view: { ru: 'Вид файлов', uk: 'Вигляд файлів', en: 'Files layout' },
    nova_plus_set_movie_view_descr: { ru: 'Для фильмов: список или плитка — настраивается отдельно от серий', uk: 'Для фільмів: список або плитка — налаштовується окремо від серій', en: 'For movies: list or grid — independent from episodes' },
    nova_plus_set_quality: { ru: 'Качество во встроенном плеере', uk: 'Якість у вбудованому плеєрі', en: 'Built-in player quality' },
    nova_plus_set_quality_descr: { ru: 'Предпочтительное качество при наличии нескольких вариантов видео. Внешний плеер выбирает качество сам.', uk: 'Бажана якість за наявності кількох варіантів відео. Зовнішній плеєр вибирає якість сам.', en: 'Preferred quality when several video variants are available. External players select their own quality.' },
    nova_plus_set_quality_auto: { ru: 'Авто', uk: 'Авто', en: 'Auto' },
    nova_plus_set_focus: { ru: 'Выделение', uk: 'Виділення', en: 'Highlight style' },
    nova_plus_set_focus_descr: { ru: 'Чем подсвечивать выбранную кнопку, серию или озвучку', uk: 'Чим підсвічувати вибрану кнопку, серію або озвучення', en: 'How the focused button, episode or voice is highlighted' },
    nova_plus_set_focus_ring: { ru: 'Ободок', uk: 'Обідок', en: 'Outline' },
    nova_plus_set_focus_fill: { ru: 'Белая заливка', uk: 'Біла заливка', en: 'White fill' }
  };

  try {
    Lampa.Lang.add(OWN);
  } catch (e) {}

  function tr(key) {
    try {
      var value = Lampa.Lang.translate(key);
      if (value && value !== key) return value;
    } catch (e) {}
    return '';
  }

  function text(key, own) {
    return tr(key) || tr(own) || (OWN[own] ? OWN[own].ru : '');
  }

  function label(key) {
    var own=OWN[key];
    var view=window.LampaView;
    if(own && view && view.locale && view.text){
      var language=view.locale();
      var translated=view.text(own.ru,undefined,language);
      return own[language] || (translated!==own.ru?translated:own.en) || own.ru;
    }
    return tr(key) || (own ? own.ru : '');
  }

  var ICON = {
    play: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"></circle><path d="M10 8v8l6-4z" fill="currentColor" stroke="none"></path></svg>',
    chevron: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
    search: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4" stroke-linecap="round"></path></svg>',
    refresh: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 11a8 8 0 10-2.3 5.7" stroke-linecap="round"></path><path d="M20 4v7h-7" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
    source: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="m12.296 3.464 3.02 3.956" /> <path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z" /> <path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /> <path d="m6.18 5.276 3.1 3.899" /> </svg>',
    voice: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M2 10v3" /> <path d="M6 6v11" /> <path d="M10 3v18" /> <path d="M14 8v7" /> <path d="M18 5v13" /> <path d="M22 10v3" /> </svg>',
    season: '<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M7 3h10m-7 8 5 2.5-5 2.5z"/></svg>',
    grid: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18M12 3v18"/></svg>',
    list: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19h18M15 12H3M9 5H3"/></svg>',
    eye: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" stroke-linecap="round" stroke-linejoin="round"></path><circle cx="12" cy="12" r="2.6"></circle></svg>'
  };

  function esc(value) {
    return (value === undefined || value === null ? '' : String(value))
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function digits(value) {
    var found = ('' + (value === undefined || value === null ? '' : value)).match(/\d+/);
    return found ? parseInt(found[0], 10) : 0;
  }

  var TMDB_PATH = /^\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp|svg)$/i;

  function hostPath(path) {
    var origin = '';
    try { origin = String(window.location.origin || ''); } catch (e) { origin = ''; }
    if (!/^https?:/i.test(origin)) return path;
    return origin + path;
  }

  function image(path, size) {
    if (!path || path === 'undefined') return '';
    path = String(path);
    if (/^https?:/i.test(path)) return path;
    if (path.indexOf('//') === 0) {
      var proto = 'https:';
      try { proto = window.location.protocol === 'http:' ? 'http:' : 'https:'; } catch (e) {}
      return proto + path;
    }
    if (!TMDB_PATH.test(path)) return path.charAt(0) === '/' ? hostPath(path) : '';
    try { return Lampa.TMDB.image('t/p/' + (size || 'w780') + path, { preserveSize: true }); } catch (e) { return ''; }
  }

  function episodeNumber(value) {
    var num = parseInt(value, 10);
    if (!num && num !== 0) return String(value === undefined || value === null ? '' : value);
    return String(num);
  }

  function displayEpisodeNumber(item) {
    var arc=wideAnimeCurrent(),number=Number(item.num);
    return arc && arc.broadcast && number>arc.offset && number<=arc.end?number-arc.offset:item.num;
  }

  function episodeTitle(item, name) {
    var prefix = item.num===0?lampaViewText("Дополнительный выпуск"):text('torrent_serial_episode', 'nova_plus_episode') + ' ' + displayEpisodeNumber(item);
    var title = String(name || '').replace(/^(?:серия|эпизод|episode|ep\.?)\s*\d+\s*[:.\-–—]?\s*/i, '').replace(/^S\d+\s*[:· ]*E\d+\s*[:.\-–—]?\s*/i, '').trim();
    // Some online providers use the episode number itself as the title.
    var stub=title.match(/^(?:(\d+)\.\s*)?(\d+)\s*(?:-?я\s*)?(?:серия|эпизод|episode|ep\.?)\s*[.!]?$/i);
    if(stub && Number(stub[2])===Number(displayEpisodeNumber(item)) && (!stub[1] || Number(stub[1])===Number(stub[2])))return prefix;
    return title || prefix;
  }

  function shortQuality(value) {
    if (!value) return '';
    value = String(value);
    var dimensions = value.match(/\b(\d{3,4})\s*[xх×]\s*(\d{3,4})\b/i);
    if (dimensions) {
      var width = parseInt(dimensions[1], 10), height = parseInt(dimensions[2], 10);
      if (width >= 3840 || height >= 2160) return '4K';
      if (width >= 2560 || height >= 1440) return '2K';
      if (width >= 1920 || height >= 1080) return 'FHD';
      if (width >= 1280 || height >= 720) return 'HD';
      return 'SD';
    }
    var match = value.match(/\b(2160|1440|1080|720|576|480|360)\s*p?\b/i);
    if (match) {
      var num = parseInt(match[1], 10);
      if (num >= 2160) return '4K';
      if (num >= 1440) return '2K';
      if (num >= 1080) return 'FHD';
      if (num >= 720) return 'HD';
      return 'SD';
    }
    if (/\b(4k|uhd)\b/i.test(value)) return '4K';
    if (/\b(2k|qhd)\b/i.test(value)) return '2K';
    if (/\bfhd\b/i.test(value)) return 'FHD';
    if (/\bhd\b/i.test(value)) return 'HD';
    if (/\bsd\b/i.test(value)) return 'SD';
    return '';
  }

  var QUALITY_RANK = { '4K': 4, '2K': 3.5, FHD: 3, HD: 2, SD: 1 };
  var PROBE_TTL_OK = 21600000;
  var PROBE_TTL_EMPTY = 1800000;

  var QUALITY_TTL = 604800000;

  function qualityBox() {
    var all = cached('nova_source_quality', 500, {});
    var key;

    for (key in all) {
      if (typeof all[key] === 'string') {
        all = {};
        save('nova_source_quality', all);
        break;
      }
    }

    var now = Date.now();
    for (key in all) {
      var entry = all[key];
      if (!entry || typeof entry !== 'object' || !entry.list ||
          now - (entry.t || 0) > QUALITY_TTL) delete all[key];
    }
    return all;
  }

  function qualityScope() {
    return movie && movie.id ? [movie.source || 'tmdb', tmdbKind(), movie.id].join(':') : '';
  }

  function knownQuality(name) {
    var id = qualityScope();
    if (!id || !name) return '';
    var mine = qualityBox()[id];
    return (mine && mine.list && mine.list[name]) || '';
  }

  function rememberQuality(name, label) {
    var id = qualityScope();
    if (!id || !name || !label) return;
    var all = qualityBox();
    var mine = all[id];
    if (!mine || typeof mine !== 'object' || !mine.list) mine = { t: 0, list: {} };
    if ((QUALITY_RANK[label] || 0) <= (QUALITY_RANK[mine.list[name]] || 0)) return;
    mine.list[name] = label;
    mine.t = Date.now();
    all[id] = mine;
    save('nova_source_quality', all);
    refreshSourceBadges(name);
  }

  function probeCache(id) {
    var all = cached('nova_probe', 2000, {});
    var mine = all[id];
    if (!mine || typeof mine !== 'object' || !mine.list) {
      mine = { time: Date.now(), list: {} };
      all[id] = mine;
    }
    var list = mine.list || {};
    var now = Date.now();
    for (var key in list) {
      var entry = list[key] || {};
      var stamp = entry.t || mine.time || 0;
      var ttl = entry.s === 'ok' ? PROBE_TTL_OK : entry.s === 'error' ? 120000 : PROBE_TTL_EMPTY;
      if (now - stamp > ttl || entry.s !== 'ok' && entry.v !== 3) delete list[key];
    }
    mine.list = list;
    return mine;
  }

  var probe_saves = 0;

  function probeSave(id, name, state, count) {
    if (!id || !name) return;
    var all = cached('nova_probe', 2000, {});
    var mine = probeCache(id), now = Date.now(), previous = mine.list[name], amount = count || 0;
    if (!previous || previous.v !== 3 || previous.s !== state || previous.c !== amount || now - (previous.t || 0) >= 60000) {
      probe_saves++;
      mine.list[name] = { s: state, c: amount, t: now, v: 3 };
      all[id] = mine;
      save('nova_probe', all);
    }
    refreshSourceIndicators(name,state);
  }

  var VOICE_TTL = 12 * 60 * 60 * 1000;

  function voiceBook(id) {
    var all = cached('nova_voices2', 2000, {});
    var mine = all[id];
    if (!mine || typeof mine !== 'object' || !mine.list) {
      mine = { time: Date.now(), list: {} };
      all[id] = mine;
    }
    var list = mine.list || {};
    var now = Date.now();
    for (var key in list) {
      var entry = list[key] || {};
      if (now - (entry.t || mine.time || 0) > VOICE_TTL) delete list[key];
    }
    mine.list = list;
    return mine;
  }

  function voiceKey(name) {
    var clean = String(name == null ? '' : name).trim().toLowerCase();
    if (!clean) return '';
    return (currentSourceKey() || '') + '|' + (seasonNumber() || 0) + '|' + clean;
  }

  function voiceSave(name, count) {
    if (!movie || !count) return;
    var key = voiceKey(name);
    if (!key) return;
    var all = cached('nova_voices2', 2000, {});
    var mine = voiceBook(movie.id);
    mine.list[key] = { c: count, t: Date.now() };
    all[movie.id] = mine;
    save('nova_voices2', all);
  }

  function voiceCount(name) {
    if (!movie) return 0;
    var key = voiceKey(name);
    if (!key) return 0;
    var entry = voiceBook(movie.id).list[key];
    return (entry && entry.c) || 0;
  }

  function splitSourceName(name) {
    name = String(name || '');
    var badge = '';
    var match = name.match(/\s*[-~–]\s*(2160p?|1440p?|1080p?|720p?|576p?|480p?|360p?|4k|uhd|fhd|hd|sd)\b[^,]*$/i);
    if (match) {
      badge = shortQuality(match[1]);
      if (badge) name = name.slice(0, match.index);
    }
    return { name: name.replace(/\s+$/, ''), badge: badge };
  }

  var VOICE_KINDS = [
    { key: 'dub', own: 'nova_plus_voice_dub', title: 'nova_voice_dub', re: /дубляж|дублирован|\bdub\b|\bdubbing\b/i },
    { key: 'mvo', own: 'nova_plus_voice_mvo', title: 'nova_voice_mvo', re: /многоголос|\bmvo\b|\bpmvo\b/i },
    { key: 'dvo', own: 'nova_plus_voice_dvo', title: 'nova_voice_dvo', re: /двухголос|\bdvo\b/i },
    { key: 'avo', own: 'nova_plus_voice_avo', title: 'nova_voice_avo', re: /авторск|одноголос|\bavo\b|\bvo\b/i },
    { key: 'orig', own: 'nova_plus_voice_orig', title: 'nova_voice_orig', re: /оригинал|original|\beng\b|\bua\b|\bukr\b/i },
    { key: 'sub', own: 'nova_plus_voice_sub', title: 'nova_voice_sub', re: /субтитр|sub(title)?s?\b/i }
  ];

  var VOICE_STUDIOS = [
    { key: 'mvo', re: /lostfilm|лостфильм|tvshows|dniprofilm|невафильм|newstudio|newcomers|baibako|байбако|alexfilm|jaskier|coldfilm|колдфильм|hdrezka|rezkastudio|red head sound|sunshine|amedia|zakadry|закадры|linefilm|le-production|1win|kerob|profix|selena|октопус/i },
    { key: 'dvo', re: /кубик в кубе|kubik|viruseproject|вирус|green ?tea|paradox/i },
    { key: 'avo', re: /яроцк|гаврилов|володарск|сербин|горчаков|михал[её]в|живов|пучков|гоблин|кураж|дольск|есарев|карповск|визгунов/i }
  ];

  function voiceKind(title) {
    var value = String(title || '');
    var i;
    for (i = 0; i < VOICE_KINDS.length; i++) {
      if (VOICE_KINDS[i].re.test(value)) return VOICE_KINDS[i].key;
    }
    for (i = 0; i < VOICE_STUDIOS.length; i++) {
      if (VOICE_STUDIOS[i].re.test(value)) return VOICE_STUDIOS[i].key;
    }
    return 'other';
  }

  function voiceRank(title) {
    var kind = voiceKind(title);
    for (var i = 0; i < VOICE_KINDS.length; i++) {
      if (VOICE_KINDS[i].key === kind) return i;
    }
    return 90;
  }

  function pageSize(total) {
    return total > 200 ? 50 : total > 80 ? 20 : 10;
  }

  function pages(total) {
    var size = pageSize(total);
    var out = [];
    for (var start = 0; start < total; start += size) {
      out.push({ start: start, end: Math.min(start + size, total) - 1 });
    }
    if (out.length > 1) {
      var tail = out[out.length - 1];
      if (tail.end - tail.start + 1 <= size / 2) {
        out[out.length - 2].end = tail.end;
        out.pop();
      }
    }
    return out;
  }

  function pageAt(list, index) {
    for (var i = 0; i < list.length; i++) {
      if (index >= list[i].start && index <= list[i].end) return list[i];
    }
    return list[0] || { start: 0, end: -1 };
  }

  function addCSS() {
    if (document.getElementById('nova-plus-css')) return;
    var style = document.createElement('style');
    style.id = 'nova-plus-css';
    style.textContent = SKIN_CSS + EXTRA_CSS + CARD_CSS + FOCUS_CSS + FULL_CSS + FADE_CSS + MARK_CSS + BADGE_CSS + LOGO_CSS + LOGO_HOLD + HERO_VOICE_CSS + WIDE_CSS + ROWLIST_CSS;
    (document.body || document.head).appendChild(style);
  }

  function hookFilter() {
    if (!Lampa.Filter || Lampa.Filter.nova_plus_wrapped) return;
    var real = Lampa.Filter;

    function Wrapped(params) {
      var inst = new real(params);
      var setter = inst.set;
      inst.nova_sets = {};
      inst.set = function (type, list) {
        inst.nova_sets[type] = list;
        var result=setter.apply(inst, arguments);
        if(inst===filter && (type==='filter' || type==='sort'))schedule();
        return result;
      };
      filters.unshift(inst);
      if (filters.length > 4) filters.pop();
      return inst;
    }

    Wrapped.nova_plus_wrapped = true;
    for (var key in real) Wrapped[key] = real[key];
    Lampa.Filter = Wrapped;
  }

  function hookComponent() {
    if (!Lampa.Component || typeof Lampa.Component.create !== 'function' || Lampa.Component.nova_plus_wrapped) return;
    var real = Lampa.Component.create;
    Lampa.Component.create = function (object) {
      var comp = real.apply(Lampa.Component, arguments);
      try {
        if (comp && typeof comp.changeBalanser === 'function') { patchHost(comp,object); }
      } catch (e) {}
      return comp;
    };
    Lampa.Component.nova_plus_wrapped = true;
  }

  function hookSelect() {
    if (!Lampa.Select || Lampa.Select.nova_plus_wrapped) return;
    var show = Lampa.Select.show;
    var hide = Lampa.Select.hide;
    var close = Lampa.Select.close;
    var opened = false;

    Lampa.Select.show = function (params) {
      if (capturing && params && params.items && params.items.length) {
        captured = params;
        return;
      }
      opened = true;
      return show.apply(Lampa.Select, arguments);
    };

    if (typeof hide === 'function') {
      Lampa.Select.hide = function () {
        opened = false;
        try {
          return hide.apply(Lampa.Select, arguments);
        } catch (e) {}
      };
    }

    if (typeof close === 'function') {
      Lampa.Select.close = function () {
        if (!opened) return;
        opened = false;
        try {
          return close.apply(Lampa.Select, arguments);
        } catch (e) {}
      };
    }

    try {
      Lampa.Select.listener.follow('hide', function () {
        opened = false;
      });
    } catch (e) {}

    Lampa.Select.nova_plus_wrapped = true;
  }

  function learnUrl(url) {
    var value = String(url == null ? '' : url);
    if (!/\/lite\/[^\/?&]+/.test(value)) return;
    if (value.indexOf('lite/events') !== -1) return;
    probe_url = value;
    probeSchedule();
  }

  function voiceParse(body) {
    var out = [];
    try {
      $('<div>' + body + '</div>').find('.videos__button').each(function () {
        var node = $(this);
        var name = String(node.text() || '').trim();
        if (!name) return;
        var link = '';
        try {
          var data = JSON.parse(node.attr('data-json') || '{}');
          if (data && data.url) link = String(data.url);
        } catch (e) {
          link = '';
        }
        out.push({ name: name, url: link, active: node.hasClass('active') });
      });
    } catch (e) {
      return [];
    }
    return out;
  }

  function voiceText(answer) {
    if (typeof answer === 'string') return answer;
    if (answer && typeof answer === 'object') {
      var deep = answer.data || answer.html || answer.body || answer.result || '';
      if (typeof deep === 'string' && deep) return deep;
      try {
        var json = JSON.stringify(answer) || '';
        if (json.indexOf('videos__button') !== -1) json = json.split('\\"').join('"');
        return json;
      } catch (e) {
        return '';
      }
    }
    return '';
  }

  function learnBody(body, origin, season) {
    body = voiceText(body);
    if (!body) return;
    if (body.indexOf('videos__button') === -1) return;
    var list = voiceParse(body);
    if (list.length < 2) return;
    var mark = body.match(/\ss="(\d+)"/);
    var found = mark ? (parseInt(mark[1], 10) || 0) : 0;
    if (typeof season === 'number' && season) found = season;
    voice_seen = {
      id: movie ? movie.id : 0,
      season: found,
      origin: origin || probe_url,
      list: list
    };
    voice_attempts = 0;
  }

  function hookRequest() {
    if (!Lampa.Reguest || Lampa.Reguest.nova_plus_wrapped) return;
    var real = Lampa.Reguest;

    function Wrapped() {
      var inst = new real();
      ['native', 'silent', 'timeout', 'clear'].forEach(function (name) {
        if (typeof inst[name] !== 'function') return;
        if (name === 'timeout' || name === 'clear') return;
        var origin = inst[name];
        inst[name] = function (url) {
          if (inst.nova_probe) return origin.apply(inst, arguments);
          try { learnUrl(url); } catch (e) {}
          var generation=probe_generation,owner=componentNow();
          var args = arguments;
          try {
            if (typeof args[1] === 'function') {
              args = Array.prototype.slice.call(arguments);
              var real_ok = args[1];
              args[1] = function (answer) {
                try { if(generation===probe_generation && owner===componentNow())learnBody(answer); } catch (e) {}
                return real_ok.apply(this, arguments);
              };
            }
          } catch (e) {
            args = arguments;
          }
          return origin.apply(inst, args);
        };
      });
      return inst;
    }

    Wrapped.nova_plus_wrapped = true;
    for (var key in real) Wrapped[key] = real[key];
    Wrapped.prototype = real.prototype;
    Lampa.Reguest = Wrapped;
  }

  function hookXHR() {
    try {
      if (!window.XMLHttpRequest || XMLHttpRequest.prototype.nova_plus_wrapped) return;
      var open = XMLHttpRequest.prototype.open;
      if (typeof open !== 'function') return;
      XMLHttpRequest.prototype.open = function (method, url) {
        try { learnUrl(url); } catch (e) {}
        return open.apply(this, arguments);
      };
      try {
        var send = XMLHttpRequest.prototype.send;
        if (typeof send === 'function') {
          XMLHttpRequest.prototype.send = function () {
            var xhr = this;
            var generation=probe_generation,owner=componentNow();
            try {
              xhr.addEventListener('load', function () {
                try {
                  var body = xhr.response;
                  if (typeof body !== 'string') body = xhr.responseText;
                  if (typeof body === 'string' && generation===probe_generation && owner===componentNow()) learnBody(body);
                } catch (e) {}
              });
            } catch (e) {}
            return send.apply(this, arguments);
          };
        }
      } catch (e) {}
      XMLHttpRequest.prototype.nova_plus_wrapped = true;
    } catch (e) {}
  }

  function hookScroll() {
    if (!Lampa.Scroll || Lampa.Scroll.nova_plus_wrapped) return;
    var real = Lampa.Scroll;

    function Wrapped(params) {
      var inst = new real(params);
      scrolls.unshift(inst);
      if (scrolls.length > 6) scrolls.pop();
      return inst;
    }

    Wrapped.nova_plus_wrapped = true;
    for (var key in real) Wrapped[key] = real[key];
    Lampa.Scroll = Wrapped;
  }

  function hookController() {
    if (!Lampa.Controller || Lampa.Controller.nova_plus_wrapped) return;
    var add = Lampa.Controller.add;

    Lampa.Controller.add = function (name, object) {
      if (name === 'content' && object && !object.nova_plus_hooked) {
        object.nova_plus_hooked = true;

        if (typeof object.up === 'function') {
          var up = object.up;
          object.up = function () {
            pressMark();
            if (novaUp()) return;
            return up.apply(this, arguments);
          };
        }
        if (typeof object.down === 'function') {
          var down = object.down;
          object.down = function () {
            pressMark();
            if (novaDown()) return;
            return down.apply(this, arguments);
          };
        }
        if (typeof object.right === 'function') {
          var right = object.right;
          object.right = function () {
            pressMark();
            if (novaRight()) return;
            return right.apply(this, arguments);
          };
        }
        if (typeof object.left === 'function') {
          var left = object.left;
          object.left = function () {
            pressMark();
            if (novaLeft()) return;
            return left.apply(this, arguments);
          };
        }
        if (typeof object.toggle === 'function') {
          var toggle = object.toggle;
          object.toggle = function () {
            var frozen = (lockActive() || ui_open) ? scrollFreeze() : null;
            var result = toggle.apply(this, arguments);
            keepFocus();
            scrollThaw(frozen);
            return result;
          };
        }
      }
      return add.apply(Lampa.Controller, arguments);
    };

    Lampa.Controller.nova_plus_wrapped = true;
  }

  function activeFilter(root) {
    for (var i = 0; i < filters.length; i++) {
      try {
        if ($.contains(root[0], filters[i].render()[0])) return filters[i];
      } catch (e) {}
    }
    return null;
  }

  function activeScroll(node) {
    for (var i = 0; i < scrolls.length; i++) {
      try {
        var render = scrolls[i].render();
        if (render && render.length && $.contains(render[0], node)) return scrolls[i];
      } catch (e) {}
    }
    return null;
  }

  function scrollAim(node) {
    try {
      var box = $(node).closest('.scroll');
      if (!box.length) return node;
      var seat = box[0].offsetHeight || 0;
      var drop = $(node).closest('.nova-drop');
      if (drop.length) {
        var deep = drop[0].offsetHeight || 0;
        if (!seat || !deep) return node;
        if (deep > seat - 4) return node;
        return drop[0];
      }
      var hero = $(node).closest('.nova-hero');
      if (!hero.length) return node;
      var high = hero[0].offsetHeight || 0;
      if (!high) return node;
      if (high > seat - 4) return node;
      return hero[0];
    } catch (e) {
      return node;
    }
  }

  function scrollSeen(node) {
    try {
      var box = $(node).closest('.scroll');
      if (!box.length) return false;
      var high = box[0].offsetHeight || 0;
      if (!high) return false;
      var top = node.getBoundingClientRect().top - box[0].getBoundingClientRect().top;
      return top > -1 && (top + (node.offsetHeight || 0)) <= high + 1;
    } catch (e) {
      return false;
    }
  }

  function gentleMark(span) {
    gentle_until = Date.now() + (span || 400);
  }

  function gentleNow() {
    return Date.now() < gentle_until;
  }

  function episodeGridSeat(node){
    return serial && ui.list?.[0]?.contains(node) && node.matches('.nova-card:not(.nova-card--nav)');
  }

  function scrollTo(element, gentle) {
    // Pointer hover must not re-center a page the user is scrolling by hand.
    // Directional remote navigation explicitly calls pressMark().
    if (restoringEpisodePosition || (handNow() && !pressNow())) return;
    var target=element instanceof jQuery?element[0]:element;
    if(target && episodeGridSeat(target) && !pressNow() && !(episodeSeat()?.returnUntil>Date.now()))return;
    if (wideOn() && wideFollow(element)) return;
    var node = element instanceof jQuery ? element[0] : element;
    if (!node) return;
    node = scrollAim(node);
    if ((gentle || gentleNow()) && scrollSeen(node)) return;
    if ((gentle || gentleNow()) && handNow() && !pressNow()) return;
    var scroll = activeScroll(node);
    if (scroll) {
      try {
        scroll.update($(node), true);
        return;
      } catch (e) {}
    }
    try {
      var box = $(node).closest('.scroll');
      if (!box.length) return;
      var body = box.find('.scroll__body').first();
      if (!body.length) return;
      var top = node.getBoundingClientRect().top - box[0].getBoundingClientRect().top;
      var seat = box[0].offsetHeight || 0;
      var lift = Math.round(Math.max(20, seat / 2 - (node.offsetHeight || 0) / 2));
      var style = body[0].style['-webkit-transform'] || body[0].style.transform || '';
      if (style.indexOf('translate') !== -1) {
        var pair = style.match(/-?[\d.]+px,\s*(-?[\d.]+)px/);
        var now = pair ? parseFloat(pair[1]) || 0 : 0;
        var next = Math.min(0, Math.round(now - top + lift));
        body[0].style['-webkit-transform'] = 'translate3d(0px, ' + next + 'px, 0px)';
        body[0].style.transform = 'translate3d(0px, ' + next + 'px, 0px)';
      } else {
        box[0].scrollTop = Math.max(0, box[0].scrollTop + top - lift);
      }
    } catch (e) {}
  }

  function contentEnable() {
    try {
      var now = Lampa.Controller.enabled();
      if (now && now.name === 'content') return;
    } catch (e) {}
    try { Lampa.Controller.toggle('content'); } catch (e) {}
  }

  function scrollFreeze() {
    if (!ui.root) return null;
    try {
      var body = ui.root.closest('.scroll').find('.scroll__body').first();
      if (!body.length) return null;
      body.addClass('notransition');
      return body;
    } catch (e) {}
    return null;
  }

  function scrollThaw(body) {
    if (!body) return;
    setTimeout(function () {
      try { body.removeClass('notransition'); } catch (e) {}
    }, 0);
  }

  function dropRow() {
    if (!ui_open || !ui.rows || !ui.rows.length) return null;
    var row = ui.rows.find('.nova-drop').first();
    return row.length ? row : null;
  }

  function dropShow() {
    var row = dropRow();
    if (!row) return;
    try {
      var node = row[0];
      var box = row.closest('.scroll');
      if (!box.length) return;
      var seat = box[0].offsetHeight || 0;
      var deep = node.offsetHeight || 0;
      if (!seat || !deep) return;
      var top = node.getBoundingClientRect().top - box[0].getBoundingClientRect().top;
      var fits = deep <= seat - 4;
      if (fits) {
        if (top > -1 && top + deep <= seat + 1) return;
      } else {
        if (top > -1 && top <= 24) return;
        if (last && $.contains(node, last) && scrollSeen(last) &&
            last.getBoundingClientRect().top > node.getBoundingClientRect().top + 4) return;
      }
      var scroll = activeScroll(node);
      if (scroll) {
        try {
          scroll.update(row, fits);
          return;
        } catch (e) {}
      }
      var body = box.find('.scroll__body').first();
      if (!body.length) return;
      var lift = fits ? Math.round((seat - deep) / 2) : 4;
      var style = body[0].style['-webkit-transform'] || body[0].style.transform || '';
      if (style.indexOf('translate') !== -1) {
        var pair = style.match(/-?[\d.]+px,\s*(-?[\d.]+)px/);
        var now = pair ? parseFloat(pair[1]) || 0 : 0;
        var next = Math.min(0, Math.round(now - top + lift));
        body[0].style['-webkit-transform'] = 'translate3d(0px, ' + next + 'px, 0px)';
        body[0].style.transform = 'translate3d(0px, ' + next + 'px, 0px)';
      } else {
        box[0].scrollTop = Math.max(0, box[0].scrollTop + top - lift);
      }
    } catch (e) {}
  }

  function dropShowSoon() {
    setTimeout(dropShow, 0);
    setTimeout(dropShow, 140);
  }

  var ui = {};
  var root = null;
  var host = null;
  var items = [];
  var groups = { season: null, voice: null, sort: null };
  var aniNetView = null;
  var extras = [];
  var extra_menu = null;
  var capturing = false;
  var captured = null;
  var chip_actions = {};
  var filter = null;
  var movie = null;
  var movie_choice = { scope: '', index: -1 };
  var wide_anime = {key:'',groups:null,selected:0};
  var wide_metadata_gate={key:'',ready:false,book:null,grouped:false};
  var serial = false;
  var nav = false;
  var last = null;

  var ui_open = '';
  var ui_focus = '';
  var ui_lock = '';
  var ui_lock_time = 0;
  var ui_lock_span = 8000;
  var lock_timer = null;
  var focusing = false;
  var press_at = 0;
  var gentle_until = 0;
  var ui_page = -1;
  var ui_page_focus = -1;
  var ui_all_sources = false;
  var signature = '';
  var note_sig = '';
  var busy = false;
  var cardListVersion = 0;
  var lateEpisodeNumber = null;
  var episodeGesture = null;
  var episodeGestureUntil = 0;
  var episodeOrderTimer = 0;
  var restoringEpisodePosition = false;
  var episodeSeats = new WeakMap();
  var playingEpisode = null;

  function episodeSeat(){
    var owner=componentNow();
    if(!serial || !owner || !ui.list || !ui.list.length)return null;
    var key=currentSourceKey()+':'+seasonNumber(),seats=episodeSeats.get(owner);
    if(!seats){seats=new Map();episodeSeats.set(owner,seats);}
    var seat=seats.get(key);
    if(!seat){seat={key:key};seats.set(key,seat);if(seats.size>25)seats.delete(seats.keys().next().value);}
    return seat;
  }

  // A suspended Safari tab can discard the whole document, including the
  // component WeakMap. Persist only the external launch, never a hover.
  var coldKey='lampa_view_external_seat_v1';
  function coldScope(){
    if(!movie?.id || !serial || !currentSourceKey() || !seasonNumber())return '';
    var permit=Lampa.Account?.Permit,account=permit?.account;
    var email=account?.email || Lampa.Storage.get('account',{})?.email || Lampa.Storage.get('account_email','');
    return String(Lampa.Utils.hash(JSON.stringify([
      String(email).trim().toLowerCase(),permit?.sync?account?.profile?.id:null,
      Lampa.Timeline?.filename?.() || '',movie.source || 'tmdb',movie.id,
      currentSourceKey(),seasonNumber(),wideVoiceName()
    ])));
  }
  function forgetCold(seat){
    if(!seat || seat.coldDone && !seat.token)return;
    var saved=Lampa.Storage.get(coldKey,null);
    if(saved && (seat.token?saved.at===seat.token:saved.scope===coldScope()))Lampa.Storage.set(coldKey,null,true);
    delete seat.token;
  }
  function saveCold(seat){
    var scope=coldScope();
    if(!scope || !seat?.anchor || !(seat.anchor.number>0))return;
    seat.token=Date.now();
    Lampa.Storage.set(coldKey,{at:seat.token,scope,number:seat.anchor.number},true);
  }
  function recoverCold(){
    var seat=episodeSeat();
    if(!seat || seat.externalReturn || seat.coldDone || ui_open || !inSkin() || !Lampa.Storage?.get)return;
    var saved=Lampa.Storage.get(coldKey,null);
    if(!saved?.at)return;
    var age=Date.now()-saved.at;
    if(!(age>=0 && age<4*3600000)){Lampa.Storage.set(coldKey,null,true);return;}
    if(saved.scope!==coldScope())return;
    var candidates=items.filter(function(row){return row.num===saved.number && !row.soon && !row.folder && !row.unassigned;});
    if(candidates.length!==1 || !candidates[0].card?.[0]?.isConnected)return;
    var box=episodeScrollBox();
    if(!box || !box.offsetHeight || document.hidden || Lampa.Controller.enabled()?.name!=='content')return;
    seat.coldDone=true;
    seat.token=saved.at;
    seat.number=saved.number;
    seat.anchor={number:saved.number,position:{box:box,y:Math.min(60,box.offsetHeight/5),horizontal:false}};
    seat.returnUntil=Date.now()+1550;
    seat.externalReturn=true;
    if(restorePlayedEpisode()){
      forgetCold(seat);
      if(ui.list.hasClass('nova__list--row'))wideFollowEpisode(candidates[0].card[0]);
      refreshBurst();
    }else{
      delete seat.anchor;delete seat.returnUntil;delete seat.externalReturn;delete seat.coldDone;
    }
  }

  function rememberEpisodeList(){
    var seat=episodeSeat();if(!seat || ui.list.attr('data-nova-seat')!==seat.key)return;
    seat.shift=wideDragNow(ui.list,'x');
    var item=items[keyIndex(ui_focus)];
    if(item && !item.soon && !item.folder && !item.unassigned)seat.number=item.num;
  }

  function markEpisodeCurrent(node){
    if(!serial || !node?.classList.contains('nova-card') || !ui.list?.[0]?.contains(node))return;
    var before=ui.list[0].querySelector('.nova-card[aria-current]');
    if(before===node)return;
    before?.removeAttribute('aria-current');
    node.setAttribute('aria-current','true');
  }

  function seatEpisode(seat){
    var candidates=wideAnimeFilter(items).filter(function(item){return !item.soon && !item.folder && !item.unassigned;});
    var later=seat.finished!=null && candidates.filter(function(item){return item.num>seat.finished;}).sort(function(a,b){return a.num-b.num;})[0];
    return later || candidates.find(function(item){return item.num===seat.number;});
  }

  function restorePlayedEpisode(){
    var seat=episodeSeat();
    if(!seat || !inSkin() || !(seat.returnUntil>Date.now()) || Lampa.Controller.enabled()?.name!=='content')return false;
    if(seat.externalReturn && seat.anchor && seat.finished==null)seat.number=seat.anchor.number;
    var item=seatEpisode(seat);
    if(!item?.card?.length)return false;
    var anchor=seat.anchor;
    if(anchor && seat.finished==null && item.num===anchor.number && episodeScrollBox()===anchor.position.box){
      restoringEpisodePosition=true;
      try {
        if(!focusNode(item.card,true))return false;
        var position=anchor.position;
        if(seat.externalReturn){
          var height=position.box.getBoundingClientRect().height;
          position={...position,y:Math.max(0,Math.min(position.y,height-item.card[0].getBoundingClientRect().height))};
        }
        restoreEpisodePosition(position,item);
      } finally { restoringEpisodePosition=false; }
      // iOS may finish rotating after focus and the first paint.
      if(!seat.externalReturn) {
        delete seat.anchor;
        delete seat.returnUntil;
      }
      return true;
    }
    seat.number=item.num;
    delete seat.finished;
    return focusNode(item.card,true);
  }

  var pending = null;
  var switch_observer = null;
  var leave_guard = null;

  function forget() {
    cardListVersion++;
    if (pendingLive() && ui.root) {
      root = null;
      host = null;
      items = [];
      groups = { season: null, voice: null, sort: null };
      extras = [];
      filter = null;
      signature = '';
      note_sig = '';
      busy = false;
      ui_open = '';
      ui_page = -1;
      ui_page_focus = -1;
      return;
    }

    pending = null;
    inplaceStop();
    ui = {};
    root = null;
    host = null;
    items = [];
    groups = { season: null, voice: null, sort: null };
    extras = [];
    extra_menu = null;
    captured = null;
    capturing = false;
    filter = null;
    movie = null;
    last = null;
    ui_open = '';
    ui_focus = '';
    ui_lock = '';
    ui_lock_time = 0;
    focusing = false;
    ui_page = -1;
    ui_page_focus = -1;
    ui_all_sources = false;
    signature = '';
    note_sig = '';
    busy = false;
  }

  function voiceDedup(items) {
    var seen = {};
    var out = [];
    items.forEach(function (item, position) {
      if (!item) return;
      if (typeof item.index !== 'number') item.index = position;
      var key = String(item.title == null ? '' : item.title)
        .split('\u00a0').join(' ').split('ё').join('е')
        .trim().toLowerCase().replace(/\s+/g, ' ');
      if (!key) return out.push(item);
      if (seen[key] === undefined) {
        seen[key] = out.length;
        out.push(item);
        return;
      }
      var prev = out[seen[key]];
      if (item.selected && prev && !prev.selected) out[seen[key]] = item;
    });
    return out;
  }

  function readGroups(inst) {
    var out = { season: null, voice: null, sort: null };
    if (!inst || !inst.nova_sets) return out;

    (inst.nova_sets.filter || []).forEach(function (group) {
      if (!group || !group.items || !group.items.length) return;
      if (group.stype === 'season') {
        // Provider order and selected-first lists are not chronological.
        // Keep native indexes so its URL table still receives the correct key.
        var seasons=group.items.map(function(item,seat){
          var title=String(item.title || '').trim(),explicit=item.seasonNumber ?? item.season;
          var number=explicit!=null && String(explicit).trim() && Number.isInteger(Number(explicit)) && Number(explicit)>=0?Number(explicit):
            /^(?:спецвыпуски|specials?)$/i.test(title)?0:
              (/^\d+(?:\s|$)|(?:сезон|season|part|часть)\s*\d+|^s\d+\b/i.test(title)?digits(title):null);
          return $.extend({},item,{index:typeof item.index==='number'?item.index:seat,seasonNumber:number??0,
            seasonKnown:number!=null,title:number==null?title:seasonTitle(number)});
        });
        var numbered=seasons.filter(function(item){return item.seasonKnown;});
        numbered.sort(function(a,b){return displaySeason(sourceSeason(a))-displaySeason(sourceSeason(b));});
        var at=0;seasons=seasons.map(function(item){return item.seasonKnown?numbered[at++]:item;});
        out.season=$.extend({},group,{items:seasons});
      }
      if (group.stype === 'voice') {
        var choices=voiceDedup(group.items);
        if(choices.length)out.voice=$.extend({},group,{items:choices,title:label('nova_plus_voices')});
      }
    });

    var sort = inst.nova_sets.sort || [];
    if (sort.length) out.sort = sort;
    return out;
  }

  function sourceSettings(){
    return window.LampaView && window.LampaView.onlineSources;
  }

  function sourceDisabled(item){
    var settings=sourceSettings();
    return !!(settings && settings.disabled(item));
  }

  function sourceList(){
    var rows=groups.sort || [],settings=sourceSettings();
    if(!settings)return rows;
    var blocked=settings.off(),present=rows.map(settings.key);
    var restored=settings.discovered(componentNow()).filter(function(item){return present.indexOf(settings.key(item))===-1;});
    return rows.concat(restored).filter(function(item){return blocked.indexOf(settings.key(item))===-1;});
  }

  function filmix(item){
    var settings=sourceSettings();
    return (settings ? settings.key(item) : String(item.source || item.title || '').toLowerCase())==='filmix';
  }

  function sourceBadge(item,parts){
    return shortQuality(item.quality) || parts.badge || knownQuality(item.source || item.title);
  }

  function sourceChoices(){
    var entries=[],filmixIndex=-1;
    sourceList().forEach(function(item){
      var state=sourceState(item.source || item.title),isFilmix=filmix(item);
      if(!sourceActive(item,state) && !isFilmix)return;
      var parts=splitSourceName(item.title);
      var entry={title:parts.name,quality:sourceBadge(item,parts),selected:!!item.selected,provider:item,state:state};
      if(!isFilmix){entries.push(entry);return;}
      if(filmixIndex<0){filmixIndex=entries.length;entries.push(entry);return;}
      var saved=entries[filmixIndex],best=(QUALITY_RANK[entry.quality] || 0)>(QUALITY_RANK[saved.quality] || 0)?entry.quality:saved.quality;
      if(entry.selected || !saved.selected && entry.state==='ok')entries[filmixIndex]=entry;
      entries[filmixIndex].quality=best;
    });
    return entries;
  }

  function scope() {
    if (!enabled()) return null;

    var current;
    try { current = Lampa.Activity.active(); } catch (e) { return null; }
    if (!current || !current.activity) return null;
    var box;
    try { box = current.activity.render(); } catch (e) { return null; }
    if (!box || !box.length) return null;
    if (!box.hasClass('explorer')) box = box.find('.explorer').first();
    if (!box.length) return null;

    var body = box.find('.explorer__files-body .scroll__body').first();
    if (!body.length) return null;
    if (body.find('.torrent-item').length) return null;

    wideEvict(body);

    var card = current.movie || current.card;
    if (!card) return null;

    return { root: box, body: body, movie: card };
  }

  function sourceTitle() {
    var sort = sourceList();
    for (var i = 0; i < sort.length; i++) {
      if (sort[i].selected) return sort[i].title || '';
    }
    if((groups.sort || []).some(function(item){return item.selected && sourceDisabled(item);}))return '';
    return sort.length ? (sort[0].title || '') : '';
  }

  var KNOWN_BUTTONS = '.filter--search,.filter--sort,.filter--filter,.filter--back,.filter--reset';

  function readExtras() {
    var out = [];
    if (!root) return out;
    var head = root.find('.explorer__files-head').first();
    if (!head.length) return out;

    head.find('.simple-button.selector').each(function () {
      var node = $(this);
      if (this.hidden || node.hasClass('hide') || node.is(KNOWN_BUTTONS) || node.closest('.nova-plus-root').length) return;
      var label = node.children('span').first().text().trim();
      var value = node.children('div').not('.hide').last().text().trim();
      if (!value) value = node.children('div').last().text().trim();
      if (!label && !value) return;
      out.push({ node: node, label: label, value: value || label });
    });
    return out;
  }

  function extrasStamp() {
    return extras.map(function (entry) {
      return entry.label + '=' + entry.value;
    }).join(',');
  }

  function focusKey(item) {
    var name = item ? String(item.source || item.title || '') : '';
    return 'src:' + name.replace(/["\\]/g, '');
  }

  function currentSourceKey() {
    var sort = groups.sort || [];
    for (var i = 0; i < sort.length; i++) {
      if (sort[i].selected) return sort[i].source || sort[i].title || '';
    }
    var comp=componentNow();return comp && comp.lampaViewSource || '';
  }
  function filmixMovieCard(card,source){
    return !!card && tmdbKind(card)==='movie' && /^filmix$/i.test(source || '');
  }

  function showSeasonGroup(){
    var options=groups.season?.items;
    return options?.length>0 && !(tmdbKind(movie)==='movie' && /^kinobase$/i.test(currentSourceKey()) &&
      options.length===1 && sourceSeason(options[0])===1);
  }

  function additionalEpisodeSource(){return /^(?:aladin|hdvb)$/i.test(currentSourceKey());}

  function kodikSeasons(){
    var comp=componentNow(),state=comp && comp.lampaViewContinuations;
    return state && state.parts.length && /^kodik(?:_snack)?$/i.test(currentSourceKey())?state:null;
  }

  function continuationArc(state,part){
    var base=state.groups || wide_anime.groups || [],last=base.reduce(function(value,group){return Math.max(value,Number(group.number)||0);},1);
    return {number:last+part.order,name:part.name,count:part.count,part:part};
  }

  function currentContinuation(){
    var state=kodikSeasons();
    return state && state.selected?continuationArc(state,state.selected):null;
  }

  function sourceSeason(item){
    return item && item.seasonNumber!==undefined?Number(item.seasonNumber):digits(item && item.title);
  }

  function displaySeason(number){var comp=componentNow(),layout=comp && comp.lampaViewProviderSeasons;return layout && layout[number]?layout[number].number:number;}

  function seasonTitle(number){
    number=displaySeason(number);
    return Number(number)===0?lampaViewText("Спецвыпуски"):lampaViewText("Сезон {0}",[number]);
  }

  function selectedProviderSeason(){
    return groups.season?.items.find(function(item){return item.selected;});
  }

  function seasonNumber() {
    var part=currentContinuation();
    if(part)return part.part.season;
    if(!groups.season){var comp=componentNow();return comp && comp.lampaViewSelectedRelease?comp.lampaViewSelectedRelease.season:1;}
    var selected=selectedProviderSeason();
    return selected?sourceSeason(selected):digits(groups.season.subtitle);
  }

  function aniNetApi() {
    return window.LampaView && window.LampaView.aniNet;
  }

  function aniNetChoices(type, choices, getSeason) {
    var api=aniNetApi();
    if(type!=='season' || !aniNetView || !api || !api.enabled())return choices;
    return api.reorderKnown(choices,function(item){
      var number=getSeason(item);
      return aniNetView.seasons.some(function(season){return season.number===number;})?number:null;
    });
  }

  function aniNetVoices(choices) {
    var api=aniNetApi(),owner=componentNow(),voice=owner && owner.lampaViewAniNetVoices;
    if(!aniNetView || !api || !api.enabled() || !voice || !/^kodik(?:_snack)?$/i.test(currentSourceKey()))return {items:choices};
    return api.kodikVoiceChoices(choices,voice.controls,voice.request,displaySeason(seasonNumber()),aniNetView.studios);
  }

  function aniNetChoiceDraw(name, node, item) {
    $(node).attr('data-nova-aninet-menu',name);
    onlineChoiceDraw(node,item);
    if(item.aniNetPercent!=null)aniNetPopularity(item.aniNetPercent).appendTo(node.find('.selectbox-item__title').first());
  }

  function aniNetPopularity(percent) {
    return $('<span class="minimal-aninet-popularity"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 2.5c2.4 3.1 7 7.5 7 12.2a7.5 7.5 0 0 1-15 0c0-2.4.9-4.4 2.6-6.3.8 1.6 1.7 2.4 2.8 3 .1-3.3 2.4-5.1 2.6-8.9Z"/><path d="M12 14c1.7 1.8 3 2.9 3 4.7a3 3 0 1 1-6 0c0-1.8 1.3-2.9 3-4.7Z"/></svg><span></span></span>').find('span').text(percent+'%').end();
  }

  function redrawAniNet() {
    var key=Lampa.Select.opened() && Lampa.Select.render().find('[data-nova-aninet-menu]').first().attr('data-nova-aninet-menu');
    wide_sig='';
    redraw();
    if(!key)return;
    var action=chip_actions[key];
    if(action && action.enter)action.enter();
    else {Lampa.Select.hide();contentEnable();restoreFocus(false);}
  }

  function partTitle(value) {
    var raw = String(value == null ? '' : value).trim();
    if (!raw) return '';
    var num = digits(raw);
    return num ? String(num) : raw;
  }

  function artSize() {
    var want = get('minimal_banner_quality', 'high') === 'medium' ? 'w780' : 'auto';
    if (want === 'auto' && document.body.classList.contains('pt-tv')) return 'original';
    if (want === 'w780' || want === 'w1280' || want === 'original') return want;
    var pixels = 0;
    try {
      pixels = (window.innerWidth || 0) * (window.devicePixelRatio || 1);
    } catch (e) {
      pixels = 0;
    }

    return pixels >= 1100 ? 'w1280' : 'w780';
  }

  function artFields() {
    if (!movie) return [];
    return [movie.backdrop_path, movie.poster_path, movie.img, movie.background_image,
      movie.backdrop, movie.poster, movie.still_path, movie.cover, movie.background];
  }

  function pickArt(size) {
    var list = artFields();
    for (var i = 0; i < list.length; i++) {
      var art = image(list[i], size);
      if (art) return art;
    }
    try { return Lampa.Utils.cardImgBackground(movie) || ''; } catch (e) {}
    return '';
  }

  function heroArt() {
    const banner=window.LampaView?.detailBanner;
    if(banner && banner.id===Number(movie.id) && banner.kind===tmdbKind(movie) && banner.url)return banner.url;
    return officialHeroArt() || pickArt(artSize());
  }

  function officialHeroArt() {
    return window.LampaView && window.LampaView.officialBanner && window.LampaView.officialBanner(movie);
  }

  function fallbackArt() {
    return pickArt('w300');
  }

  function bustArt(url) {
    if (!url || !/^https?:/i.test(url)) return '';
    if (url.indexOf('nova_art=') !== -1) return '';
    return url + (url.indexOf('?') === -1 ? '?' : '&') + 'nova_art=1';
  }

  function artChain() {
    var main = heroArt();
    var spare = fallbackArt();
    var list = [];
    [main, spare, bustArt(main), bustArt(spare)].forEach(function (url) {
      if (url && list.indexOf(url) === -1) list.push(url);
    });
    return list;
  }

  function heroArtDraw(hero) {
    if (!hero) return;
    var back = hero.find('.nova-hero__bg');
    var node = hero.find('.nova-hero__bg img')[0];
    if (!back.length || !node) return;

    var chain = artChain();
    if (!chain.length) return;
    var at = 0;

    node.onload = function () { back.addClass('nova-hero__bg--loaded'); };
    node.onerror = function () {
      back.removeClass('nova-hero__bg--loaded');
      at++;
      if (at >= chain.length) return;
      node.src = chain[at];
    };
    node.src = chain[0];
    if(node.complete && node.naturalWidth)back.addClass('nova-hero__bg--loaded');
  }

  function runtimeText(seconds) {
    try { return Lampa.Utils.secondsToTime(seconds, true); } catch (e) { return ''; }
  }

  function pressMark() {
    press_at = Date.now();
    var seat=episodeSeat();if(seat){forgetCold(seat);seat.coldDone=true;delete seat.returnUntil;delete seat.finished;}
  }

  function pressNow() {
    return press_at > 0 && Date.now() - press_at < 500;
  }

  var hand_at = 0;

  function handMark(event) {
    if(event && /^(wheel|mousewheel|touchmove|pointerdown)$/.test(event.type)){
      var seat=episodeSeat();
      if(seat && (!seat.coldDone || seat.token) && ui.root?.[0]?.contains(event.target)){
        forgetCold(seat);
        seat.coldDone=true;
      }
      if(seat?.externalReturn){delete seat.returnUntil;delete seat.anchor;delete seat.externalReturn;}
    }
    hand_at = Date.now();
  }

  function handNow() {
    return hand_at > 0 && Date.now() - hand_at < 1200;
  }

  function episodeScrollBox() {
    return ui.list?.[0]?.closest('.scroll');
  }

  function episodeGestureIdle() {
    episodeGestureUntil = Date.now() + 140;
    if (!lateEpisodeNumber) return;
    clearTimeout(episodeOrderTimer);
    episodeOrderTimer = setTimeout(schedule, 150);
  }

  function handWatch() {
    var names = ['touchmove', 'wheel', 'mousewheel', 'pointermove', 'pointerdown'];
    names.forEach(function (name) {
      try {
        window.addEventListener(name, handMark, { passive: true, capture: true });
      } catch (e) {
        try { window.addEventListener(name, handMark, true); } catch (err) {}
      }
    });
    window.addEventListener('touchstart', function (event) {
      var box = episodeScrollBox();
      if (box?.contains(event.target)) episodeGesture = box;
    }, { passive: true, capture: true });
    function endEpisodeGesture(event) {
      if (!episodeGesture || event.touches?.length) return;
      episodeGesture = null;
      episodeGestureIdle();
    }
    window.addEventListener('touchend', endEpisodeGesture, true);
    window.addEventListener('touchcancel', endEpisodeGesture, true);
    window.addEventListener('blur', endEpisodeGesture);
    window.addEventListener('wheel', function (event) {
      if (episodeScrollBox()?.contains(event.target)) episodeGestureIdle();
    }, { passive: true, capture: true });
    window.addEventListener('scroll', function (event) {
      if (event.target === episodeScrollBox() && Date.now() < episodeGestureUntil) episodeGestureIdle();
    }, { passive: true, capture: true });
  }

  function lockFocus(key, span) {
    ui_lock = key || '';
    ui_lock_span = span || 8000;
    ui_lock_time = ui_lock ? Date.now() : 0;
    if (ui_lock) {
      ui_focus = ui_lock;
      lockWatch();
    }
  }

  function lockWatch() {
    if (lock_timer) return;
    lock_timer = setInterval(function () {
      if (!lockActive() || !inSkin()) return lockStopWatch();
      if (pressNow()) return;
      var wanted = seek(ui_lock);
      if (!wanted || !wanted.length) return;
      if (wanted.hasClass('focus')) return;
      if (last && wanted[0] === last) return;
      if (handNow()) return;
      var here = ui.root.find('.focus');
      if (here.length && here[0] !== wanted[0] &&
          here.closest('.nova-drop').length > 0) return lockStopWatch(true);
      if (here.length && !heroKey(here.attr('data-nova-focus') || '') &&
          here.closest('.nova-toolbar,.nova-drop').length === 0) {
        return lockStopWatch(true);
      }
      focusNode(wanted, true);
    }, 120);
  }

  function lockStopWatch(release) {
    clearInterval(lock_timer);
    lock_timer = null;
    if (release) lockRelease();
  }

  function heroKey(key) {
    return key === 'hero';
  }

  function lockActive() {
    if (!ui_lock) return false;
    if (Date.now() - ui_lock_time > (ui_lock_span || 8000)) {
      lockRelease();
      return false;
    }
    return true;
  }

  function lockRelease() {
    ui_lock = '';
    ui_lock_time = 0;
    clearInterval(lock_timer);
    lock_timer = null;
  }

  function chipSeat(node) {
    try {
      return $(node).closest('.nova-toolbar,.nova-drop').length > 0;
    } catch (e) {
      return false;
    }
  }

  var contextHandlers=new WeakMap();
  function bindContext(node,open) {
    if(!node)return;
    var previous=contextHandlers.get(node);
    if(previous)node.removeEventListener('contextmenu',previous,true);
    if(!open){contextHandlers.delete(node);return;}
    var action=function(event){
      event.preventDefault();event.stopImmediatePropagation();
      setTimeout(function(){if(node.isConnected && !Lampa.Select.opened?.())open();},0);
    };
    contextHandlers.set(node,action);
    node.addEventListener('contextmenu',action,true);
  }

  function bind(element, enter, long) {
    element.on('hover:enter', function () {
      try { enter(); } catch (e) {}
    }).on('hover:focus', function (e) {
      var key = $(e.target).attr('data-nova-focus') || '';
      if(!focusing && episodeGridSeat(e.target) && !pressNow() && !(episodeSeat()?.returnUntil>Date.now()) && !scrollSeen(e.target)){
        var previous=last && alive(last) && scrollSeen(last)?last:ui.play?.[0];
        if(previous && alive(previous) && scrollSeen(previous))focusNode(previous,true);
        return;
      }
      last = e.target;
      scrollTo(e.target, chipSeat(e.target));
      if (lockActive() && key !== ui_lock) {
        var stolen = false;
        if (!focusing && !pressNow() && ui_open) {
          try { stolen = $(e.target).closest('.nova-toolbar').length > 0; } catch (e2) { stolen = false; }
        }
        if ((heroKey(key) && !pressNow()) || stolen) {
          if (focusing) return;
          var back = seek(ui_lock);
          if (back && back.length && back[0] !== e.target) return focusNode(back);
          return;
        }
        lockRelease();
      }
      ui_focus = key;
      markEpisodeCurrent(e.target);
    }).on('hover:hover', function (e) {
      if (focusing) return;
      handMark();
      var hover_key = $(e.target).attr('data-nova-focus') || '';
      last = e.target;
      if (lockActive() && hover_key && hover_key !== ui_lock) lockRelease();
      if (hover_key) ui_focus = hover_key;
    });
    if (long) {
      element.on('hover:long', function () {
        try { long(); } catch (e) {}
      });
    }
    bindContext(element[0],long);
    return element;
  }

  function dropStale() {
    if (!host) return;
    var mine = ui.root && ui.root[0];
    $(host).find('.nova-plus-root').each(function () {
      if (this === mine) return;
      try { $(this).remove(); } catch (e) {}
    });
  }

  function uiFrame() {
    if (ui.root && ui.wide !== wideOn()) wideDropFrame();
    if (!ui.root) {
      ui.root = $('<div class="nova nova-plus-root"></div>');
      ui.hero_box = $('<div class="nova__hero"></div>');
      ui.rows = $('<div class="nova__rows"></div>');
      ui.list = $('<div class="nova__list"></div>');
      ui.wide = wideOn();
      if (ui.wide) {
        ui.root.addClass('nova-plus');
        ui.strip = $('<div class="nova-plus__strip"></div>').append(ui.list);
        ui.root.append(ui.hero_box).append(ui.rows).append(ui.strip);
      } else {
        ui.root.removeClass('nova-plus');
        ui.root.append(ui.hero_box).append(ui.rows).append(ui.list);
      }
    }
    if (!ui.root.parent().length || !$.contains(host, ui.root[0])) {
      dropStale();
      $(host).prepend(ui.root);
      rebind();
    }
    dropStale();
    return ui.root;
  }

  function rebind() {
    if (!ui.root) return;

    var play = ui.root.find('[data-nova-focus="hero"]').first();
    if (play.length) {
      ui.play = play;
      bindPlay(play.off('hover:enter hover:focus hover:long'));
    }

    ui.rows.find('.nova-toolbar [data-nova-focus]').each(function () {
      var box = $(this);
      var key = box.attr('data-nova-focus');
      var action = chip_actions[key];
      box.off('hover:enter hover:focus hover:long');
      bind(box, action ? action.enter : function () { uiToggle(key); },
        action ? action.long : null);
    });

    ui.rows.find('.nova-drop').remove();
  }

  function switchStart(key) {
    if (!movie) return;
    cardListVersion++;
    gentleMark(1200);
    pending = { id: movie.id, key: key || '', time: Date.now() };
    lockFocus(key);
    switchMark(true);
    switchWatch();
  }

  function switchWatch() {
    if (switch_observer || !window.MutationObserver) return;
    var target;
    try { target = document.body; } catch (e) { return; }
    if (!target) return;
    try {
      switch_observer = new MutationObserver(function () {
        if (!pendingLive()) return switchUnwatch();
        reattach();
      });
      switch_observer.observe(target, { childList: true, subtree: true });
    } catch (e) { switch_observer = null; }
  }

  function switchUnwatch() {
    if (switch_observer) {
      try { switch_observer.disconnect(); } catch (e) {}
    }
    switch_observer = null;
  }

  function switchMark(on) {
    try {
      var body = document.body;
      if (!body) return;
      var name = 'nova-plus-switching';
      var list = ' ' + (body.className || '') + ' ';
      var has = list.indexOf(' ' + name + ' ') !== -1;
      if (on && !has) body.className = (body.className ? body.className + ' ' : '') + name;
      else if (!on && has) body.className = list.split(' ' + name + ' ').join(' ').replace(/^\s+|\s+$/g, '');
    } catch (e) {}
  }

  var inplace = false;
  var inplace_timer = null;
  var swallow = false;
  var real_replace = null;
  var hop = { id: 0, tried: {} };
  var hop_timer = null;
  var probe_url = '';
  var probe_timer = null;
  var probe_busy = false;
  var probe_nets = [];
  var probe_done_for = 0;

  var voice_seen = { id: 0, season: 0, origin: '', list: [] };
  var voice_timer = null;
  var voice_busy = false;
  var voice_nets = [];
  var voice_done = '';
  var voice_attempts = 0;
  var voice_seed_busy = false;
  var voice_seed_done = '';
  var voice_seed_net = null;
  var VOICE_SEED_TIMEOUT = 10000;
  var VOICE_LIMIT = 48;
  var VOICE_PARALLEL = 3;
  var VOICE_TIMEOUT = 9000;
  var VOICE_BUDGET = 45000;
  var VOICE_DELAY = 250;
  var VOICE_OWN_PARAMS = ['id', 'imdb_id', 'kinopoisk_id', 'title', 'original_title',
    'original_language', 'serial', 'year', 'source', 'clarification', 'similar',
    's', 'e', 't', 'voice', 'translation', 'season', 'episode', 'number',
    'rjson', 'nojson', 'life', 'box', 'rchtype', 'nws_id', 'nws', 'rch', 'token'];

  var probe_queue = {};
  var probe_generation = 0;
  var PROBE_TIMEOUT = 7000;
  var PROBE_PARALLEL = 2;
  var PROBE_LIMIT = 64;
  var PROBE_DELAY = 1500;

  function componentNow() {
    try {
      var current = Lampa.Activity.active();
      return (current && current.activity && current.activity.component) || null;
    } catch (e) {
      return null;
    }
  }

  function componentName() {
    try {
      var current = Lampa.Activity.active();
      return String((current && current.activity && current.activity.component) || '');
    } catch (e) {
      return '';
    }
  }

  function reloadable(comp) {
    if (!comp || comp.destroyed) return false;
    // Lampac keeps season/voice URL arrays in constructor-local closures. Its
    // reset() only clears the visible files, so reusing it leaks the old source.
    if(typeof comp.parseJsonDate==='function' && typeof comp.display==='function' && typeof comp.filter==='function')return false;
    if (typeof comp.createSource !== 'function') return false;
    if (typeof comp.search !== 'function' && typeof comp.find !== 'function') return false;
    return true;
  }

  function autoSwitchOn() {
    return get('nova_plus_auto_switch', true) !== false;
  }

  function lifeKnown() {
    var list = sourceList();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && typeof list[i].ghost !== 'undefined') return true;
    }
    return false;
  }

  function sourceState(key) {
    if (!movie) return '';
    var list = probeCache(qualityScope()).list || {};
    return list[key] ? list[key].s : '';
  }

  function sourceRank(item) {
    var key = item.source || item.title;
    var state = sourceState(key);
    if (state === 'ok') return 0;
    if (state === 'empty' || state === 'error') return 3;
    if (item.ghost) return 3;
    if (knownQuality(key)) return 1;
    return 2;
  }

  function nextSource(readyOnly) {
    var list = sourceList();
    var pool = [];

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var key = item.source || item.title;
      if (!key || item.selected) continue;
      if (hop.tried[key]) continue;
      var rank = sourceRank(item);
      if (rank >= 3 || readyOnly && rank !== 0) continue;
      pool.push({
        item: item,
        rank: rank,
        quality: QUALITY_RANK[knownQuality(key) || splitSourceName(item.title).badge] || 0,
        seat: i
      });
    }

    pool.sort(function (a, b) {
      return (a.rank - b.rank) || (b.quality - a.quality) || (a.seat - b.seat);
    });

    return pool.length ? pool[0].item : null;
  }

  function switchReady(owner) {
    if(!owner || !autoSwitchOn() || owner.lampaViewManualNavigation || owner.lampaViewManualSource || ui_open==='source')return false;
    var status=owner.lampaViewAvailability,failed=owner.lampaViewAvailabilitySource;
    if((status!=='empty' && status!=='error') || !failed || failed!==currentSourceKey())return false;
    hopReset();
    hop.tried[failed]=true;
    var next=nextSource(true);
    if(!next)return false;
    hopStop();
    chooseSource(next,true);
    return true;
  }

  function hopReset() {
    var id = movie ? movie.id : 0;
    if (hop.id !== id) hop = { id: id, tried: {} };
  }

  function hopStop() {
    clearInterval(hop_timer);
    hop_timer = null;
  }

  function hostTimerStop(native) {
    try {
      native.node.find('.online-empty__button.cancel,.onl-online-empty__button.cancel').trigger('hover:enter');
    } catch (e) {}
    try {
      if (Lampa.Timer && typeof Lampa.Timer.remove === 'function') {
        native.node.find('.timeout').text('');
      }
    } catch (e) {}
  }

  function probeOn() {
    return get('nova_plus_probe', true) === true;
  }

  function probeCovered() {
    if (!movie) return false;
    var list = sourceList();
    if (list.length < 2) return false;

    var known = probeCache(qualityScope()).list || {};
    var here = currentSourceKey();
    var total = 0;
    var seen = 0;

    list.forEach(function (item) {
      var key = item.source || item.title;
      if (!key || key === here) return;
      total++;
      if (known[key]) seen++;
    });
    return total > 0 && seen === total;
  }

  function probeAuto() {
    if (probeCovered()) return 'external';
    return '';
  }

  function probeHook() {
    var mode = '';
    try {
      if (typeof window.nova_skin_probe_mode === 'function') mode = window.nova_skin_probe_mode();
    } catch (e) {
      mode = '';
    }
    if (mode === 'external' || mode === 'disabled' || mode === 'legacy') return mode;
    return '';
  }

  var probe_auto_memo = '';
  var probe_auto_stamp = '';

  function probeMode() {
    var hook = probeHook();
    if (hook) return hook;

    var stamp = [
      movie ? movie.id : '',
      sourceList().length,
      currentSourceKey(),
      probe_saves
    ].join('|');

    if (probe_auto_stamp !== stamp) {
      probe_auto_stamp = stamp;
      probe_auto_memo = probeAuto();
    }
    return probe_auto_memo || 'legacy';
  }

  function probeAllowed() {
    return probeMode() === 'legacy' && probeOn();
  }

  function probeShow() {
    var mode = probeMode();
    if (mode === 'disabled') return false;
    if (mode === 'external' && probeHook() === 'external') return true;
    return probeOn();
  }

  function probeUrlFor(key) {
    if (!probe_url || !key || sourceDisabled(key)) return '';
    try {
      var url=new URL(probe_url,location.href);
      url.pathname=url.pathname.replace(/(\/lite\/)[^/]+$/, '$1'+encodeURIComponent(key));
      // The last request may point to a dub or a release known only to its provider.
      var titleKeys=['id','tmdb_id','imdb_id','kinopoisk_id','shikimori_id','mal_id','title','original_title','year','serial','anime','original_language','source','clarification','similar','cub_id','account_email','uid','token','rchtype','nws_id'];
      Array.from(url.searchParams.keys()).forEach(function(name){if(titleKeys.indexOf(name)<0)url.searchParams.delete(name);});
      if(movie){
        var title=movie.name || movie.title || movie.original_name || movie.original_title;
        if(title && (!url.searchParams.get('title') || url.searchParams.get('title')==='Фильм не найден'))url.searchParams.set('title',title);
        if(!url.searchParams.has('serial'))url.searchParams.set('serial',tmdbKind(movie)==='tv'?'1':'0');
      }
      if(String(key).toLowerCase()==='animevost')url.searchParams.set('similar','true');
      return url.href;
    } catch(e) { return ''; }
  }

  function probeStop() {
    probe_generation++;
    probe_busy = false;
    probe_queue = {};
    clearTimeout(probe_timer);
    probe_timer = null;
    probe_nets.forEach(function (net) {
      try { net.clear(); } catch (e) {}
    });
    probe_nets = [];
    if (ui.rows) ui.rows.find('.nova-chip--checking').removeClass('nova-chip--checking');
  }

  function probeChip(key) {
    if (!ui.rows) return null;
    var found = ui.rows.find('[data-nova-src="' + key + '"]');
    return found.length ? found : null;
  }

  function probeMark(key, state) {
    delete probe_queue[key];
    var chip = probeChip(key);
    if (!chip) return;

    chip.removeClass('nova-chip--checking nova-chip--empty');
    chip.find('.nova-chip__dot').remove();

    var value = knownQuality(key);
    if (value && chip.attr('data-nova-focus') !== 'source') {
      var badge = chip.find('.nova-chip__badge');
      if (badge.length) badge.text(value);
      else chip.find('.nova-chip__label').before($('<span class="nova-chip__badge"></span>').text(value));
    }

    if ((state === 'empty' || state === 'error') && !filmix({source:key})) {
      var focused=chip.hasClass('focus');chip.remove();refreshCollection();
      if(focused)focusChip('source');
    }
    else if (state === 'ok') chip.append('<span class="nova-chip__dot"></span>');
  }

  function probeAnswer(key, answer) {
    if (!probe_busy) return;
    var body = typeof answer === 'string' ? answer : '';

    if (!body) return probeMark(key, 'skip');
    if (body.indexOf('"rch"') !== -1) return probeMark(key, 'skip');
    if (body.indexOf('"accsdb"') !== -1 || body.indexOf('"blocked"') !== -1) {
      return probeMark(key, 'skip');
    }

    var result = sourceAvailability(body);
    if (result.state === 'unknown') return probeMark(key, 'skip');
    var found = result.count;

    if (found) {
      var best = '';
      var marks = body.match(/(2160|1440|1080|720|576|480|360)\s*p/gi) || [];
      marks.forEach(function (mark) {
        var label = shortQuality(mark);
        if ((QUALITY_RANK[label] || 0) > (QUALITY_RANK[best] || 0)) best = label;
      });
      if (/4k|uhd/i.test(body)) best = '4K';
      if (best) rememberQuality(key, best);
      if (movie) probeSave(qualityScope(), key, 'ok', found);
      probeMark(key, 'ok');
      switchReady(componentNow());
      return;
    }

    if (movie) probeSave(qualityScope(), key, 'empty', 0);
    probeMark(key, 'empty');
  }

  // Use the host's existing account and RCH session for catalogue requests too.
  // rch(json, callback) registers transport without resetting the visible page.
  function providerFetch(url,done,active){
    var owner=componentNow(),finished=false,retried=false,timer=setTimeout(function(){finish('');},PROBE_TIMEOUT);
    function current(){return !finished && owner===componentNow() && (!active || active());}
    function finish(body,status){if(finished)return;finished=true;clearTimeout(timer);done(body,status);}
    function send(){
      if(!current())return finish('');
      try{
        var target=new URL(url,location.href),base=new URL(probe_url || url,location.href);
        if(target.origin!==base.origin || !/^\/lite\//.test(target.pathname))return finish('');
        [['account_email','account_email'],['uid','lampac_unic_id'],['nws_id','lampac_nws_id']].forEach(function(pair){var value=get(pair[1],'') || base.searchParams.get(pair[0]);if(value && (!target.searchParams.has(pair[0]) || pair[0]==='nws_id'))target.searchParams.set(pair[0],value);});
        if(!target.searchParams.has('token') && base.searchParams.has('token'))target.searchParams.set('token',base.searchParams.get('token'));
        var net=new Lampa.Reguest(),kit=get('kit_aesgcmkey','');net.nova_probe=true;if(active)probe_nets.push(net);net.timeout(PROBE_TIMEOUT);
        net['native'](target.href,function(body){
          if(!current())return finish('');
          var json=body;try{if(typeof body==='string')json=JSON.parse(body);}catch(e){}
          if(json && json.rch && !retried && owner && typeof owner.rch==='function'){retried=true;return owner.rch(json,send);}
          finish(body);
        },function(error){finish('',error && error.status);},false,{dataType:'text',headers:kit?{'X-Kit-AesGcm':kit}:{}});
      }catch(e){finish('');}
    }
    send();
  }

  // Search folders identify releases, not an empty catalogue. Follow only this
  // title's folders inside the same provider, without touching playback URLs.
  function probeRead(url, done, active) {
    var origin=new URL(url,location.href),seen={},reads=0;
    function read(target,depth,complete){
      if(!active())return;
      try{target=new URL(target,origin);var provider=(origin.pathname.match(/^(\/lite\/[^/]+)(?:\/|$)/) || [])[1];if(target.origin!==origin.origin || !provider || target.pathname!==provider && target.pathname.indexOf(provider+'/')!==0 || target.username || target.password || seen[target.href] || depth>4 || reads>=8)return complete('');}catch(e){return complete('');}
      seen[target.href]=true;reads++;
      providerFetch(target.href,function(body){
        if(!active())return;
        var state=onlineState(),folders=state && state.folderRows(body),links=[];
        if(folders && folders.length){
          var matches=state.folderReleases(folders,movie);
          if(matches.length)links=matches.filter(function(row){return row.part<2;}).sort(function(a,b){return Number(b.season===seasonNumber())-Number(a.season===seasonNumber());});
          else if(!folders.some(function(row){return row.similar;}))links=folders;
        }
        if(!links.length)return complete(typeof body==='string'?body:JSON.stringify(body));
        var index=0,empty=true;
        function next(answer){
          if(answer && sourceAvailability(answer).state==='ok')return complete(answer);
          if(answer && sourceAvailability(answer).state!=='empty' || !answer)empty=false;
          if(index>=links.length)return complete(empty?'<div class="videos__line"></div>':'');
          read(links[index++].url,depth+1,next);
        }
        next('<div class="videos__line"></div>');
      },active);
    }
    read(url,0,done);
  }

  function probeRun() {
    if (!probeAllowed() || !probe_url || !movie || probe_busy) return;
    var list = sourceList();
    if (list.length < 2) return;

    probeStop();
    var generation = probe_generation, owner = componentNow(), scopeId = qualityScope();
    probe_done_for = scopeId;
    probe_busy = true;
    probe_queue = {};

    var known = probeCache(scopeId).list || {};
    var here = currentSourceKey();
    var queue = [];

    list.forEach(function (item) {
      var key = item.source || item.title;
      if (!key || key === here) return;
      if (known[key]) return probeMark(key, known[key].s);
      if (!probeUrlFor(key)) return;
      queue.push({ item: item, key: key, rank: sourceRank(item) });
    });

    queue.sort(function (a, b) {
      return a.rank - b.rank;
    });
    queue = queue.slice(0, PROBE_LIMIT);
    if (!queue.length) {
      probe_busy = false;
      return;
    }

    queue.forEach(function (entry) {
      probe_queue[entry.key] = true;
      var chip = probeChip(entry.key);
      if (chip) chip.addClass('nova-chip--checking');
    });

    var index = 0, pendingCount = 0;

    var step = function () {
      if (!probe_busy || generation !== probe_generation || owner !== componentNow() || scopeId !== qualityScope()) return;
      if(index >= queue.length){if(!pendingCount)probe_busy=false;return;}
      var entry = queue[index++];

      var answered = false;pendingCount++;
      var done = function (answer) {
        if (answered || !probe_busy || generation !== probe_generation || owner !== componentNow() || scopeId !== qualityScope()) return;
        answered = true;pendingCount--;
        probeAnswer(entry.key, answer);
        step();
      };

      try {
        probeRead(probeUrlFor(entry.key),done,function(){return !sourceDisabled(entry.item) && probe_busy && generation===probe_generation && owner===componentNow() && scopeId===qualityScope();});
      } catch (e) {
        done('');
      }
    };

    for (var worker = 0; worker < PROBE_PARALLEL; worker++) step();
  }

  function probeSchedule() {
    if (!probeAllowed() || !movie || !probe_url || probe_busy || sourceList().length<2) return;
    if (probe_done_for === qualityScope() || probe_timer) return;
    clearTimeout(probe_timer);
    probe_timer = setTimeout(function () {
      probe_timer = null;
      if (!inSkin() || !movie) return;
      probeRun();
    }, PROBE_DELAY);
  }

  function voiceSeedStop() {
    voice_seed_busy = false;
    if (voice_seed_net) {
      try { voice_seed_net.clear(); } catch (e) {}
    }
    voice_seed_net = null;
  }

  function voiceStop() {
    voice_busy = false;
    clearTimeout(voice_timer);
    voice_timer = null;
    voice_nets.forEach(function (net) {
      try { net.clear(); } catch (e) {}
    });
    voice_nets = [];
    voiceSeedStop();
  }

  function voiceWanted() {
    if (!movie || !serial || nav || sourceDisabled(currentSourceKey())) return false;
    var group = groups.voice;
    if (!group || !group.items || !group.items.length) return false;
    return true;
  }

  function voiceListFresh() {
    if (!movie) return false;
    if (!voice_seen.list || voice_seen.list.length < 2) return false;
    if (voice_seen.id && movie.id && voice_seen.id !== movie.id) return false;
    if ((voice_seen.season || 0) !== (seasonNumber() || 0)) return false;
    return true;
  }

  function voiceFresh() {
    return voiceWanted() && voiceListFresh();
  }

  function voiceNorm(name) {
    var value = String(name == null ? '' : name).toLowerCase();
    value = value.split('\u00a0').join(' ').split('ё').join('е');
    value = value.replace(/\[[^\]]*\]/g, ' ');
    value = value.replace(/\([^)]*\)/g, ' ');
    value = value.replace(/\b(2160|1440|1080|720|576|480|360)p?\b/g, ' ');
    value = value.replace(/\b(4k|uhd|fhd|hd|web ?dl|webrip|bdrip|hdtv|dvdrip)\b/g, ' ');
    value = value.replace(/[^0-9a-z\u0400-\u04ff]+/g, ' ');
    return value.replace(/\s+/g, ' ').replace(/^ | $/g, '');
  }

  function voiceIndex() {
    var exact = {};
    var rows = [];
    (voice_seen.list || []).forEach(function (entry, seat) {
      if (!entry || !entry.url) return;
      var key = voiceNorm(entry.name);
      if (!key) return;
      var row = { key: key, entry: entry, seat: seat };
      rows.push(row);
      if (!exact[key]) exact[key] = row;
    });
    return { exact: exact, rows: rows };
  }

  function voiceNear(book, name, used) {
    var key = voiceNorm(name);
    if (!key) return null;
    var best = null;
    var score = -1;
    var tie = false;
    book.rows.forEach(function (row) {
      if (used[row.seat]) return;
      var value = -1;
      if (row.key === key) value = 100;
      else if (row.key.indexOf(key) === 0 || key.indexOf(row.key) === 0) {
        value = 80 - Math.abs(row.key.length - key.length);
      } else if (Math.min(row.key.length, key.length) >= 4 &&
        (row.key.indexOf(key) !== -1 || key.indexOf(row.key) !== -1)) {
        value = 50 - Math.abs(row.key.length - key.length);
      }
      if (value < 0) return;
      if (value > score) {
        score = value;
        best = row;
        tie = false;
      } else if (value === score && best && row.seat !== best.seat) tie = true;
    });
    return tie ? null : best;
  }

  function voiceDropParam(url, name) {
    var value = String(url || '');
    var at = value.indexOf('?');
    if (at === -1) return value;
    var head = value.slice(0, at);
    var tail = [];
    value.slice(at + 1).split('&').forEach(function (pair) {
      if (!pair) return;
      if (pair.split('=')[0].toLowerCase() === name) return;
      tail.push(pair);
    });
    return tail.length ? head + '?' + tail.join('&') : head;
  }

  function voiceSeedStale(url) {
    if (!movie || !movie.id) return false;
    var mark = String(url || '').match(/[?&]id=(\d+)/);
    if (!mark) return false;
    return String(movie.id) !== mark[1];
  }

  function voiceSeedUrls() {
    var base = String(probe_url || '');
    if (!base || base.indexOf('/lite/') === -1) return [];
    if (voiceSeedStale(base)) return [];

    base = voiceDropParam(base, 'e');
    base = voiceDropParam(base, 'episode');
    base = voiceDropParam(base, 'rchtype');
    base = voiceDropParam(base, 'nws_id');
    base = voiceDropParam(base, 'nws');

    var season = seasonNumber() || 0;
    var out = [];

    var push = function (value) {
      if (!value) return;
      if (season) {
        if (/[?&]s=\d*/.test(value)) value = value.replace(/([?&]s=)\d*/, '$1' + season);
        else value += (value.indexOf('?') === -1 ? '?' : '&') + 's=' + season;
      }
      if (out.indexOf(value) === -1) out.push(value);
    };

    if (base.indexOf('rjson=') !== -1) {
      push(base.split('rjson=').join('nojson='));
      push(voiceDropParam(base, 'rjson'));
    } else {
      push(base + (base.indexOf('?') === -1 ? '?' : '&') + 'nojson=1');
      push(base);
    }
    return out;
  }

  function voiceSeedVariants() {
    var list = [voiceHeaders()];
    var alt = voiceHeadersAlt();
    if (alt) list.push(alt);
    list.push({});
    return list;
  }

  function voiceSeed(after) {
    if (voice_seed_busy) return;
    if (!voiceWanted()) return;

    var urls = voiceSeedUrls();
    if (!urls.length) return;

    var stamp = [movie.id, currentSourceKey(), seasonNumber() || 0].join('|');
    if (voice_seed_done === stamp) return;
    voice_seed_done = stamp;
    voice_seed_busy = true;

    var jobs = [];
    var variants = voiceSeedVariants();
    urls.forEach(function (url) {
      variants.forEach(function (headers) {
        jobs.push({ url: url, headers: headers });
      });
    });

    var seat = 0;
    var deadline = Date.now() + VOICE_BUDGET;

    var finish = function () {
      voice_seed_busy = false;
      voice_seed_net = null;
      if (typeof after === 'function') after();
    };

    var step = function () {
      if (!voice_seed_busy) return;
      if (seat >= jobs.length || Date.now() > deadline || !inSkin() || !movie) return finish();

      var job = jobs[seat++];
      var url = job.url;
      var net = null;
      try { net = new Lampa.Reguest(); } catch (e) { net = null; }
      if (!net) return finish();

      net.nova_probe = true;
      voice_seed_net = net;
      try { net.timeout(VOICE_SEED_TIMEOUT); } catch (e) {}

      var settled = false;
      var done = function (answer) {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        var body = voiceText(answer);
        if (body.indexOf('videos__button') !== -1) {
          try { learnBody(body, url, seasonNumber() || 0); } catch (e) {}
        }
        if (voiceListFresh()) return finish();
        step();
      };
      var guard = setTimeout(function () {
        if (settled) return;
        settled = true;
        try { net.clear(); } catch (e) {}
        done('');
      }, VOICE_SEED_TIMEOUT + 2500);

      try {
        net['native'](url, done, function () {
          done('');
        }, false, { dataType: 'text', headers: job.headers });
      } catch (e) {
        done('');
      }
    };

    step();
  }

  function voiceLink(url) {
    var value = String(url || '').replace('rjson=', 'nojson=');
    if (!value) return '';
    var origin = String(voice_seen.origin || probe_url || '');
    var at = origin.indexOf('?');
    if (at === -1) return value;
    origin.slice(at + 1).split('&').forEach(function (pair) {
      var name = pair.split('=')[0];
      if (!name || !/^[\w.\-]+$/.test(name)) return;
      if (VOICE_OWN_PARAMS.indexOf(name.toLowerCase()) !== -1) return;
      if (new RegExp('[?&]' + name + '=').test(value)) return;
      value += (value.indexOf('?') === -1 ? '?' : '&') + pair;
    });
    return value;
  }

  function voiceHeaders() {
    var keys = [];
    try {
      var host = Lampa.Storage.get('aesgcmkey', '');
      if (host) keys.push(host);
    } catch (e) {}
    try {
      var kit = Lampa.Storage.get('kit_aesgcmkey', '');
      if (kit && keys.indexOf(kit) === -1) keys.push(kit);
    } catch (e) {}
    return keys.length ? { 'X-Kit-AesGcm': keys[0] } : {};
  }

  function voiceHeadersAlt() {
    var primary = voiceHeaders();
    var mark = (primary && primary['X-Kit-AesGcm']) || '';
    var keys = [];
    try { var host = Lampa.Storage.get('aesgcmkey', ''); if (host) keys.push(host); } catch (e) {}
    try { var kit = Lampa.Storage.get('kit_aesgcmkey', ''); if (kit) keys.push(kit); } catch (e) {}
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] !== mark) return { 'X-Kit-AesGcm': keys[i] };
    }
    return null;
  }

  function voiceFiles() {
    var count = 0;
    items.forEach(function (item) {
      if (!item.folder && !item.soon) count++;
    });
    return count;
  }

  function voiceNodeMethod(node) {
    var raw = '';
    try { raw = node.attr('data-json') || ''; } catch (e) { raw = ''; }
    if (!raw) return 'play';
    var data = null;
    try { data = JSON.parse(raw); } catch (e) { data = null; }
    if (!data) return 'play';
    if (data.similar) return '';
    return String(data.method || 'play');
  }

  function voiceBodyCount(body) {
    var text = voiceText(body);
    if (!text) return 0;
    var files = 0;
    var folders = 0;
    try {
      $('<div>' + text + '</div>').find('.videos__item').each(function () {
        var node = $(this);
        var method = voiceNodeMethod(node);
        if (!method) return;
        var folder = method === 'link' || node.hasClass('videos__season');
        if (folder) folders++;
        else files++;
      });
    } catch (e) {
      return 0;
    }
    if (files) return files;
    if (folders) return 0;
    return (text.match(/"method"\s*:\s*"(play|call)"/g) || []).length;
  }

  function voicePaint() {
    if (!inSkin() || !ui.rows) return;
    try {
      if (typeof wideOn === 'function' && wideOn() &&
        typeof wideVoiceRepaint === 'function') return wideVoiceRepaint();
    } catch (e) {}
    var group = groups.voice;
    if (!group || !group.items) return;
    group.items.forEach(function (item, seat) {
      var index = typeof item.index === 'number' ? item.index : seat;
      var box = ui.rows.find('[data-nova-focus="voice:' + index + '"]').first();
      if (!box.length) return;
      var count = voiceCount(item.title);
      var slot = box.find('.nova-chip__num');
      if (!count) return slot.remove();
      if (!slot.length) slot = $('<span class="nova-chip__num"></span>').appendTo(box);
      slot.text(count);
    });
  }

  function voiceAnswer(name, answer) {
    if (!voice_busy) return 0;
    var body = voiceText(answer);
    if (!body) return 0;
    if (body.indexOf('"rch"') !== -1) return 0;
    if (body.indexOf('"accsdb"') !== -1 || body.indexOf('"blocked"') !== -1) return 0;
    var count = voiceBodyCount(body);
    if (!count) return 0;
    voiceSave(name, count);
    voicePaint();
    return count;
  }

  function voiceRun() {
    if (!voiceFresh()) return;
    voiceStop();

    var book = voiceIndex();
    var used = {};
    var queue = [];
    var rest = [];

    var take = function (name, row) {
      if (!row || !row.entry || !row.entry.url) return false;
      var link = voiceLink(row.entry.url);
      if (!link) return false;
      used[row.seat] = true;
      queue.push({ name: name, url: link, headers: voiceHeaders() });
      return true;
    };

    groups.voice.items.forEach(function (item) {
      var name = String(item.title == null ? '' : item.title).trim();
      if (!name || item.selected) return;
      if (voiceCount(name)) return;
      var row = book.exact[voiceNorm(name)];
      if (row && !used[row.seat] && take(name, row)) return;
      rest.push(name);
    });

    rest.forEach(function (name) {
      take(name, voiceNear(book, name, used));
    });

    if (!queue.length) return;
    queue = queue.slice(0, VOICE_LIMIT);

    voice_busy = true;
    var deadline = Date.now() + VOICE_BUDGET;
    var index = 0;

    var step = function () {
      if (!voice_busy || index >= queue.length) return;
      if (Date.now() > deadline || !inSkin()) return voiceStop();

      var entry = queue[index++];
      var net = null;
      try { net = new Lampa.Reguest(); } catch (e) { net = null; }
      if (!net) return voiceStop();

      net.nova_probe = true;
      voice_nets.push(net);
      try { net.timeout(VOICE_TIMEOUT); } catch (e) {}

      var retryAlt = function () {
        if (entry.alt || entry.retried) return;
        entry.retried = true;
        var alt = voiceHeadersAlt();
        if (alt) return queue.push({ name: entry.name, url: entry.url, alt: alt });
        var base = entry.headers || voiceHeaders();
        if (base && base['X-Kit-AesGcm']) queue.push({ name: entry.name, url: entry.url, alt: {} });
      };
      var settled = false;
      var done = function (answer) {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        var got = voiceAnswer(entry.name, answer);
        if (!got) retryAlt();
        step();
      };
      var guard = setTimeout(function () {
        if (settled) return;
        settled = true;
        try { net.clear(); } catch (e) {}
        done('');
      }, VOICE_TIMEOUT + 2500);

      try {
        net['native'](entry.url, done, function () {
          done('');
        }, false, { dataType: 'text', headers: entry.alt || entry.headers || voiceHeaders() });
      } catch (e) {
        done('');
      }
    };

    for (var worker = 0; worker < VOICE_PARALLEL; worker++) step();
  }

  function voiceSchedule() {
    if (!voiceWanted()) return;

    var here = null;
    groups.voice.items.forEach(function (item) {
      if (item.selected) here = item;
    });
    var own = voiceFiles();
    if (here && own) voiceSave(here.title, own);
    voicePaint();

    var stamp = [movie.id, currentSourceKey(), seasonNumber() || 0].join('|');
    if (voice_done === stamp) {
      if (voice_attempts >= 3) return;
    } else {
      voice_done = stamp;
      voice_attempts = 0;
    }
    voice_attempts++;
    if (voice_attempts > 1) voice_seed_done = '';

    clearTimeout(voice_timer);
    voice_timer = setTimeout(function () {
      voice_timer = null;
      if (voiceListFresh()) return voiceRun();
      voiceSeed(function () {
        if (voiceListFresh()) voiceRun();
      });
    }, VOICE_DELAY);
  }

  function keepAlive(run) {
    var keep = null;
    try {
      if (ui.root && ui.root[0] && ui.root.parent().length) keep = ui.root;
    } catch (e) {
      keep = null;
    }

    try {
      if (keep) keep.detach();
    } catch (e) {}

    try {
      run();
    } catch (e) {}

    try {
      if (keep && host && document.body.contains(host) && !$.contains(host, keep[0])) {
        $(host).prepend(keep);
      }
    } catch (e) {}
  }

  function reloadInPlace(comp) {
    var keep = null;
    try {
      if (ui.root && ui.root[0] && ui.root.parent().length) keep = ui.root;
    } catch (e) {
      keep = null;
    }

    try {
      if (keep) keep.detach();
      if (typeof comp.reset === 'function') comp.reset();
    } catch (e) {}

    try {
      if (keep && host && document.body.contains(host)) $(host).prepend(keep);
    } catch (e) {}

    var chain = null;
    try {
      chain = comp.createSource();
    } catch (e) {
      chain = null;
    }
    if (!chain || typeof chain.then !== 'function') return false;

    chain.then(function () {
      try {
        if (typeof comp.search === 'function') comp.search();
        else comp.find();
      } catch (e) {}
    })['catch'](function (error) {
      try {
        if (typeof comp.noConnectToServer === 'function') comp.noConnectToServer(error);
        else if (typeof comp.empty === 'function') comp.empty();
      } catch (e) {}
    });

    return true;
  }

  function hookReplace() {
    if (!Lampa.Activity || Lampa.Activity.nova_plus_wrapped) return;
    var real = Lampa.Activity.replace;
    if (typeof real !== 'function') return;

    real_replace = real;

    Lampa.Activity.replace = function (params) {
      if (swallow) return;
      var empty_call = !params || !Object.keys(params).length;
      if (inplace && empty_call) {
        inplaceStop();
        var comp = componentNow();
        if (reloadable(comp) && reloadInPlace(comp)) return;
      }
      return real.apply(Lampa.Activity, arguments);
    };

    Lampa.Activity.nova_plus_wrapped = true;
  }

  function patchHost(comp,object) {
    if (!comp || comp.nova_host_hooked) return;
    if (typeof comp.changeBalanser !== 'function') return;

    comp.nova_host_hooked = true;
    if (object && typeof comp.externalids === 'function') {
      var nativeIds = comp.externalids;
      comp.externalids = function () {
        var pending = sourceSettings()?.pending?.(object.movie);
        if (!pending) return nativeIds.call(comp);
        // Give an already running public lookup a short head start. The
        // normal authenticated route still handles errors and partial IDs.
        return Promise.race([pending, new Promise(function (done) { setTimeout(done, 240); })])
          .then(function () { return nativeIds.call(comp); });
      };
    }
    if(object){
      ['lampac_custom_select','lampac_auto_select'].forEach(function(key){
        if(sourceDisabled(object[key]))delete object[key];
      });
    }
    if(typeof comp.startSource==='function'){
      var startSource=comp.startSource;
      comp.startSource=function(rows){
        var settings=sourceSettings();
        if(!settings || !Array.isArray(rows))return startSource.apply(this,arguments);
        settings.remember(rows);
        settings.discover(comp,rows,true);
        var blocked=settings.off();
        return startSource.call(this,rows.filter(function(row){return blocked.indexOf(settings.key(row))===-1;}));
      };
    }
    if(object && object.lampac_custom_select)comp.lampaViewManualSource=true;
    if(typeof comp.contextMenu==='function'){
      var nativeContextMenu=comp.contextMenu;
      comp.contextMenu=function(params){
        if(params && params.html && params.element){
          params.html.data('nova-native-actions',params);
          var node=params.html[0], element=params.element;
          if(node && !element.lampa_unassigned_episode && Number(element.episode)>0)node.addEventListener('hover:enter',function(){
            var sync=window.LampaView && window.LampaView.sync;
            if(sync && sync.selectEpisode)sync.selectEpisode(object && (object.movie || object.card) || movie,element);
          },true);
        }
        return nativeContextMenu.apply(this,arguments);
      };
    }
    probeStop(); probe_done_for = 0; probe_url = '';
    var availabilityGeneration=0,requestSource='',folderChain=[],parsing=false,autoFolder=null;
    var activeObject=Lampa.Activity.active();
    var lookupCard=object && (object.movie || object.card) || activeObject && activeObject.activity && activeObject.activity.component===comp && (activeObject.movie || activeObject.card);
    var missingTitle='Фильм не найден';
    var lookupTitle=lookupCard && [lookupCard.name,lookupCard.title].find(function(title){return title && title!==missingTitle;});
    function restoreLookupTitle(){
      // The details component can seed movie.title with a placeholder even for
      // TV cards. Lampac prefers it over name and can echo it into discovery.
      if(!lookupTitle)return;
      if(lookupCard.name===missingTitle)lookupCard.name=lookupTitle;
      if(lookupCard.title===missingTitle)lookupCard.title=lookupTitle;
      // Native Online hashes original_title even for TV. With an empty field
      // every such show shares hashes like hash('31') and inherits its marks.
      // Supply the same fallback already used by provider searches before the
      // native parser creates timelines; keep existing nonempty keys intact.
      if(!String(lookupCard.original_title || '').trim())lookupCard.original_title=lookupCard.original_name || lookupTitle;
    }
    function fixLookupUrl(url){
      if(!lookupTitle || typeof url!=='string')return url;
      return url.replace(/([?&]title=)([^&#]*)/g,function(match,prefix,value){
        try {
          return decodeURIComponent(value.replace(/\+/g,' '))===missingTitle?prefix+encodeURIComponent(lookupTitle):match;
        } catch(e) { return match; }
      });
    }
    var continuationApi=window.LampaView && window.LampaView.animeContinuations;
    var continuation={base:'',parts:[],selected:null,groups:null,baseSelection:0,count:0,started:false};
    var providerUrl=String(object && object.url || ''),providerPart=null;
    var releaseRoutes=[],releasePicks=null;
    function selectedRelease(url){
      try {
        var current=new URL(url,location.href);
        var matched=releaseRoutes.filter(function(entry){
          var target=new URL(entry.url,location.href);
          if(target.origin!==current.origin || target.pathname!==current.pathname)return false;
          var keys=['pick','uri','news','postid','animeid','releases','link','id'].filter(function(key){return target.searchParams.has(key);});
          return keys.length && keys.every(function(key){return target.searchParams.get(key)===current.searchParams.get(key);});
        });
        if(matched.length===1)return matched[0];
      } catch(e) {}
      var target=releasePicks && continuationApi && continuationApi.route(url);
      var season=target && releasePicks[target.origin+target.pathname+'|'+target.searchParams.get('pick')];
      return season?{season:season}:null;
    }
    function releaseSeason(url){var release=selectedRelease(url);return release?release.season:0;}
    var initialSource=providerUrl.match(/\/lite\/([^\/?#]+)/i);if(initialSource)comp.lampaViewSource=initialSource[1];
    if(continuationApi)comp.lampaViewContinuations=continuation;
    function readContinuations(str,card,folders){
      if(!continuationApi || !card || !continuationApi.route(providerUrl) || providerPart || continuation.started)return;
      var links=folders && folders.filter(function(row){return !row.similar;}) || [];
      if(links.length===1){
        var next=continuationApi.route(links[0].url,providerUrl);
        if(next && next.searchParams.get('s')==='1')continuation.base=next.href;
      }
      if(!continuation.base || folders && folders.length || !/\bvideos__item\b/.test(str))return;
      var files=comp.parseJsonDate(str,'.videos__item').filter(function(row){return row.method==='play' || row.method==='call';});
      if(!files.length || !files.every(function(row){return Number(row.season)===1 && Number(row.episode)>0;}))return;
      continuation.started=true;
      continuation.ready=false;
      continuation.count=files.length;
      var deadline=setTimeout(function(){
        if(continuation.ready)return;
        continuation.ready=true;
        if(componentNow()===comp && !comp.destroyed)redraw();
      },6500);
      continuationApi.find(card,continuation.base,files,function(parts){
        if(continuation.ready)return;
        continuation.ready=true;clearTimeout(deadline);
        if(comp.destroyed || componentNow()!==comp)return;
        continuation.parts=parts;
        wide_sig='';
        setTimeout(function(){if(componentNow()===comp && !comp.destroyed)redraw();},0);
      });
    }
    continuation.select=function(part){
      var url=part ? part.url : continuation.base;
      if(!url || comp.destroyed)return;
      continuation.selected=part || null;
      comp.lampaViewManualNavigation=true;
      if(comp.reset)comp.reset();
      comp.request(url);
    };
    function resetAvailability(source) {
      availabilityGeneration++;requestSource=source || '';
      comp.lampaViewAvailability='unknown';comp.lampaViewAvailabilitySource='';comp.lampaViewSourceChoices=null;comp.lampaViewSourceNoMatches=false;
      comp.lampaViewFailedFolders=null;
      if(!parsing)autoFolder=null;
    }
    resetAvailability(initialSource?initialSource[1]:'');

    // The native online renderer asks for TMDB metadata before Nova sees the
    // resulting DOM. Apply the same coordinate check at that boundary too.
    // Provider files, handlers and Timeline coordinates remain native.
    if(typeof comp.draw==='function' && typeof comp.getEpisodes==='function'){
      var nativeDraw=comp.draw,nativeEpisodes=comp.getEpisodes,episodeContext=null;
      function metadataRows(book){
        var api=window.LampaView && window.LampaView.episodeMetadata;
        if(book && api && api.localizeBook && episodeContext)book=api.localizeBook(book);
        return book?Object.keys(book).map(function(key){return $.extend({},book[key],{episode_number:Number(key)});}):[];
      }
      comp.draw=function(files,params){
        var card=object && (object.movie || object.card) || movie,ownFilter=activeFilter(typeof comp.render==='function'?comp.render():root),ownGroups=readGroups(ownFilter),seasons=ownGroups.season && ownGroups.season.items || [];
        episodeContext={card:card,items:files || [],files:(files || []).filter(function(file){return !file.lampa_unassigned_episode;}).map(function(file){return Number(file.episode);}),seasons:seasons.map(function(s){return sourceSeason(s);}),similar:params && params.similars,part:providerPart,release:selectedRelease(providerUrl)};
        return nativeDraw.apply(comp,arguments);
      };
      comp.getEpisodes=function(season,done){
        var context=episodeContext,api=window.LampaView && window.LampaView.episodeMetadata;
        var deliver=done;
        if(context && !context.similar && api && api.nativeMetadata)done=function(rows){
          if(comp.destroyed || episodeContext!==context)return;
          var aligned=api.nativeMetadata(rows || [],context.items);
          deliver(aligned.rows);
          // Number placeholders immediately; native image onload arrives later.
          var view=typeof comp.render==='function'?comp.render():root;
          var nodes=$(view).find('.online-prestige--full,.onl-online-prestige--full').filter(function(){return !$(this).closest('.nova-plus-root').length;});
          aligned.missing.forEach(function(row,index){
            var node=nodes.eq(context.items.length+index);
            node.attr('data-minimal-episode',row.episode_number);
            if(row.air_date && Date.parse(row.air_date+'T00:00:00Z')<=Date.now())node.find('.online-prestige__quality,.onl-online-prestige__quality').text(lampaViewText('Нет в источнике'));
          });
        };
        if(context && !context.similar && context.card && api){
          // Native display() populates its season filter after draw() starts.
          // Wait one turn so the first visit gets the same check as a revisit.
          setTimeout(function(){
            if(comp.destroyed || episodeContext!==context)return;
            var own=readGroups(activeFilter(typeof comp.render==='function'?comp.render():root));
            context.seasons=(own.season && own.season.items || []).map(function(s){return sourceSeason(s);});
            if(context.release && comp.lampaViewReleaseNumbers && !context.seasons.length)context.seasons=comp.lampaViewReleaseNumbers;
            if(context.release && context.release.part>1)return done([]);
            function current(){return !comp.destroyed && episodeContext===context;}
            function providerMetadata(book,verified){
              var release=context.release,number=release && release.season,planned=(context.card.seasons || []).filter(function(row){return Number(row.season_number)===number;})[0];
              var same=release && !context.part && !comp.lampaViewProviderSeasons && context.seasons.length===Number(context.card.number_of_seasons) && context.seasons.every(function(n,i){return n===i+1;});
              var rows=metadataRows(book);
              if(!api.availableMetadata || !verified && !same)return rows.filter(function(row){return context.files.indexOf(row.episode_number)>=0;});
              return api.availableMetadata(rows.filter(function(row){return context.files.indexOf(row.episode_number)>=0 || verified || planned && row.episode_number<=Number(planned.episode_count);}),context.files,number);
            }
            function canonical(){
              if(tmdbId(context.card) && Number(season)>=0){
                var part=context.part;
                return wideJoinedBook(season,function(book){
                  if(!current())return;
                  // The native renderer pads short playlists with remaining
                  // metadata rows. A selected provider release can cover only
                  // part of the catalogue season, so keep just its own files.
                  done(part || context.release || !api.availableMetadata?providerMetadata(book):api.availableMetadata(metadataRows(book),context.files,season));
                },context.card,comp);
              }
              return nativeEpisodes.call(comp,season,function(){if(current())done.apply(this,arguments);});
            }
            if(comp.lampaViewJoinedParts && comp.lampaViewJoinedParts.season===Number(season) && comp.lampaViewJoinedParts.parts.length)return canonical();
            if(Number(season)!==0 && !context.part && context.seasons.length && (comp.lampaViewProviderSeasons || api.alternate(context.card,context.seasons))){
              var handled=api.book(context.card,season,context.seasons,context.files.length,function(book,grouped){
                if(!current())return;
                if(book || grouped)done(context.release?providerMetadata(book,grouped):metadataRows(book));
                else canonical();
              },context.files,false,comp.lampaViewProviderSeasons);
              if(handled)return;
            }
            canonical();
          },0);
          return;
        }
        return nativeEpisodes.apply(comp,arguments);
      };
    }

    if (typeof comp.reset === 'function') {
      var reset=comp.reset;
      comp.reset=function(){resetAvailability();return reset.apply(comp,arguments);};
    }

    if (typeof comp.request === 'function') {
      var request = comp.request;
      comp.request = function (url) {
        restoreLookupTitle();
        url=fixLookupUrl(url);
        // Animevost's year match redirects straight to the original release.
        // Ask the same provider for its search folders before choosing a season.
        if(lookupCard && tmdbKind(lookupCard)==='tv' && /\/lite\/animevost(?:\?|$)/i.test(url)){
          try{
            var catalogueUrl=new URL(url,location.href);
            if(!catalogueUrl.searchParams.get('uri') && catalogueUrl.searchParams.get('similar')!=='true'){
              catalogueUrl.searchParams.set('similar','true');
              url=catalogueUrl.href;
            }
          }catch(e){}
        }
        arguments[0]=url;
        if(!parsing)folderChain=[];
        folderChain.push(String(url || ''));
        var source=String(url || '').match(/\/lite\/([^\/?#]+)/i);
        if(source && sourceDisabled(source[1])){
          if(componentNow()===comp){
            var alternative=nextSource();
            if(alternative && autoSwitchOn())return chooseSource(alternative,true);
          }
          if(typeof comp.empty==='function')return comp.empty();
          return;
        }
        resetAvailability(source ? source[1] : currentSourceKey());
        if(source)comp.lampaViewSource=source[1];
        comp.lampaViewAniNetVoices=null;
        if(source && source[1].toLowerCase()!=='kodik' && source[1].toLowerCase()!=='kodik_snack')comp.lampaViewProviderSeasons=null;
        providerUrl=String(url || '');comp.lampaViewJoinedParts=null;comp.lampaViewSelectedRelease=selectedRelease(providerUrl);
        if(autoFolder && autoFolder.generation==null){autoFolder.url=providerUrl;autoFolder.generation=availabilityGeneration;}
        var target=continuationApi && continuation.base && continuationApi.route(providerUrl,continuation.base);
        providerPart=continuation.selected && target && target.searchParams.get('pick')===new URL(continuation.selected.url).searchParams.get('pick')?continuation.selected:null;
        try { learnUrl(url); } catch (e) {}
        return request.apply(comp, arguments);
      };
    }

    if(typeof comp.parseJsonDate==='function'){
      var parseRows=comp.parseJsonDate,seasonLinks=null,countScope='',counts={},countDone={},countWaiters={},countQueue=[],countBusy=false;
      comp.parseJsonDate=function(body,selector){
        var rows=parseRows.apply(this,arguments);
        if(selector==='.videos__button' && /^kodik(?:_snack)?$/i.test(requestSource) && Array.isArray(rows)){
          comp.lampaViewAniNetVoices={request:providerUrl,controls:rows};
        }
        var card=object && (object.movie || object.card) || movie,state=onlineState(),metadata=window.LampaView && window.LampaView.episodeMetadata;
        if(selector==='.videos__item' && rows && state && state.episodeRows && card && tmdbKind(card)==='tv'){
          var mixed=rows.some(function(row){return /^(play|call)$/.test(row.method) && row.episode==null;});
          rows=state.episodeRows(rows,mixed?parseRows.call(this,body,'.videos__button'):[]);
          var number=metadata && metadata.isAnime(card) && releaseSeason(providerUrl);
          if(number)rows=rows.map(function(row){return /^(play|call)$/.test(row.method) && row.episode!=null?Object.assign({},row,{season:number}):row;});
        }
        if(providerPart && selector==='.videos__item' && rows && rows.length)return continuationApi.files(providerPart,rows);
        if(selector==='.videos__item' && rows && rows.length>1 && rows.length<=100 &&
           rows.every(function(row){return row.method==='link' && !row.similar;})){
          var links=state && state.seasonNavigation && state.seasonNavigation(rows);
          if(links && Object.keys(links).length===rows.length){var linkSource=String(rows[0].url || '').match(/\/lite\/([^\/?#]+)/i);seasonLinks={source:linkSource?linkSource[1]:requestSource,links:links};if(linkSource)comp.lampaViewSource=linkSource[1];}
        }
        return rows;
      };
      function sameList(url){
        try{
          var base=new URL(probe_url,location.href),target=new URL(url,base);
          return /^https?:$/.test(target.protocol) && target.origin===base.origin && target.pathname===base.pathname &&
            /\/lite\/[^/]+$/.test(target.pathname) && !target.username && !target.password?target.href:'';
        }catch(e){return '';}
      }
      function loadSeasonList(url,done,followed){
        var target=url && sameList(url);
        if(!target)return done('');
        try{
          providerFetch(target,function(body){
            var join=window.LampaView && window.LampaView.animeProviderParts;
            if(!followed && releaseSeason(target)){
              var rows=onlineState().folderRows(body),child=rows.length===1 && !rows[0].similar && sameList(rows[0].url);
              if(child && child!==target && releaseSeason(child)===releaseSeason(target))return loadSeasonList(child,done,true);
            }
            done(join && join.rewrite?join.rewrite(target,body):body);
          });
        }catch(e){done('');}
      }
      function pumpCounts(){
        if(countBusy || !countQueue.length)return;
        countBusy=true;
        var task=countQueue.shift();
        function active(){return componentNow()===comp && task.scope===countScope && task.source===currentSourceKey() && task.voice===wideVoiceName();}
        function finish(body){
          if(active()){
            var state=onlineState(),rows=body?parseRows.call(comp,body,'.videos__item') || []:[];
            if(state && state.episodeRows)rows=state.episodeRows(rows);
            var playable=rows.filter(function(row){return /^(play|call)$/.test(row.method) && Number(row.episode)>0;}),seasons=Array.from(new Set(playable.map(function(row){return row.season;}).filter(function(n){return n!=null;})));
            var numbers={};
            playable.forEach(function(row){
              if(seasons.length<=1 || Number(row.season)===task.number || releaseSeason(task.url)===task.number)numbers[row.episode]=true;
            });
            counts[task.number]=playable.length || body && sourceAvailability(body).state==='empty'?Object.keys(numbers).length:undefined;
            countDone[task.number]=true;
            if(counts[task.number] && ui.rows && wide_metadata_gate.ready)wideTouch();
          }
          var callbacks=countWaiters[task.scope+'|'+task.number] || [];delete countWaiters[task.scope+'|'+task.number];
          callbacks.forEach(function(done){done(active()?counts[task.number]:undefined);});
          countBusy=false;
          pumpCounts();
        }
        if(!active())return finish('');
        function joined(body){
          var join=window.LampaView && window.LampaView.animeProviderParts,card=object && (object.movie || object.card) || movie;
          if(!body || !join || !card)return finish(body);
          join(card,task.url,body,task.number,Object.keys(seasonLinks.links).map(Number),function(value){finish(value);});
        }
        loadSeasonList(task.url,function(body){
          if(!body || !active())return finish('');
          var voices=parseRows.call(comp,body,'.videos__button') || [];
          if(!voices.length || !task.voice)return joined(body);
          var match=voices.filter(function(row){return String(row.text || row.title || '').trim()===task.voice;})[0];
          if(!match)return finish('');
          if(match.active)return joined(body);
          loadSeasonList(match.url,joined);
        });
      }
      comp.lampaViewSeasonCount=function(number,voice){
        var source=currentSourceKey();
        if(!seasonLinks || source!==seasonLinks.source || !seasonLinks.links[number])return;
        var scope=[tmdbId(),source,voice,providerSeasonNumbers().join(',')].join('|');
        if(scope!==countScope){countScope=scope;counts={};countDone={};countQueue=[];}
        if(!countDone[number] && !Object.prototype.hasOwnProperty.call(counts,number)){
          counts[number]=undefined;
          countQueue.push({scope:scope,source:source,number:number,voice:voice,url:seasonLinks.links[number]});
          pumpCounts();
        }
        return counts[number];
      };
      comp.lampaViewSeasonCountAsync=function(number,voice,done){
        if(!seasonLinks || currentSourceKey()!==seasonLinks.source || !seasonLinks.links[number])return false;
        var count=comp.lampaViewSeasonCount(number,voice);
        if(countDone[number])done(count);
        else {var key=countScope+'|'+number;(countWaiters[key] || (countWaiters[key]=[])).push(done);}
        return true;
      };
    }

    if (typeof comp.parse === 'function' && !comp.nova_parse_hooked) {
      var parse = comp.parse,partsReady=false,foldersReady=false,nativeFoldersReady=false,checkingFilmixAlias=false;
      comp.nova_parse_hooked = true;
      comp.parse = function (str) {
        var responseGeneration=availabilityGeneration,responseSource=requestSource || currentSourceKey();
        var active=Lampa.Activity.active(),card=object && (object.movie || object.card) || active && active.activity && active.activity.component===comp && (active.movie || active.card) || (componentNow()===comp ? movie : null);
        var state=onlineState(),isMovie=card && tmdbKind(card)==='movie';
        var routes=providerUrl && state?.folderRows(str);
        if(routes?.length && responseSource && routes.every(function(row){
          var path=String(row.url || '').match(/^(?:https?:\/\/[^/]+)?\/lite\/([\w-]+)(?=[/?#]|$)/i);
          return path && path[1].toLowerCase()!==responseSource.toLowerCase();
        }))return;
        var search=state && state.sourceMatches(str,card,providerUrl,isMovie);
        comp.lampaViewSourceChoices=null;
        comp.lampaViewSourceNoMatches=false;
        if(search){
          var candidateFolders=!isMovie && routes;
          var distinctSeasons=candidateFolders && state.folderSeasons(candidateFolders,card);
          if(!distinctSeasons?.length && !autoFolder && search.target && folderChain.length<6 && folderChain.indexOf(search.target)<0){
            parsing=true;
            try {
              if(typeof comp.reset==='function')comp.reset();
              autoFolder={url:search.target,rows:search.rows};
              return comp.request(search.target);
            } catch(error) {
              var pending=autoFolder;
              if(typeof comp.doesNotAnswer==='function')comp.doesNotAnswer();
              else if(typeof comp.empty==='function')comp.empty();
              if(pending)comp.lampaViewFailedFolders=pending.rows;
              if(componentNow()===comp)scheduleNow();
              return;
            }
            finally { parsing=false; }
          }
          var metadata=window.LampaView && window.LampaView.episodeMetadata;
          // A season/cour menu needs the native release map even when two parts share a season.
          var releaseMenu=candidateFolders && search.rows.length>1 && metadata?.isAnime(card) && search.rows.every(function(row){return row.knownRelease;});
          if(!distinctSeasons?.length && !releaseMenu){
            if(search.rows.length){
              comp.lampaViewSourceChoices=search.rows;
              if(componentNow()===comp)scheduleNow();
              return;
            }
            comp.lampaViewSourceNoMatches=true;
            str='<div class="videos__line"></div>';
            arguments[0]=str;
          }
        }
        var unresolved=card && tmdbKind(card)==='tv' && state && state.veoveoUnnumberedDefault && state.veoveoUnnumberedDefault(str,providerUrl);
        if(unresolved){
          var lookupUrl=providerUrl,service=window.LampaView && window.LampaView.kinoapi;
          var tmdb=Number(card.tmdb_id || (card.source==='tmdb'?card.id:0));
          function finishVeoVeo(identity){
            if(comp.destroyed || componentNow()!==comp || providerUrl!==lookupUrl || availabilityGeneration!==responseGeneration)return;
            var kp=Number(identity && identity.id && identity.id.kinopoisk);
            if(identity && identity.type==='tv' && identity.id && Number(identity.id.tmdb)===tmdb && Number.isSafeInteger(kp) && kp>0){
              unresolved.searchParams.set('kinopoisk_id',kp);
              return comp.request(unresolved.href);
            }
            return comp.parse('<div class="videos__line"></div>');
          }
          if(Number.isSafeInteger(tmdb) && tmdb>0 && service && service.enabled() && typeof service.title==='function')return service.title(card,finishVeoVeo);
          return finishVeoVeo(null);
        }
        if(!checkingFilmixAlias && /\/lite\/filmix(?:\?|$)/i.test(providerUrl) && typeof str==='string' && /videos__season/.test(str) && state && state.filmixSeasonAlias && typeof comp.parseJsonDate==='function'){
          var alias=state.filmixSeasonAlias(comp.parseJsonDate(str,'.videos__item'),providerUrl);
          if(alias){
            var aliasMenuUrl=providerUrl;
            function stillOpen(){return !comp.destroyed && componentNow()===comp && providerUrl===aliasMenuUrl && availabilityGeneration===responseGeneration;}
            providerFetch(alias.url,function(body,status){
              if(!stillOpen())return;
              var answer=str;
              // Keep a playable alternate playlist and leave network timeouts
              // alone. Drop a duplicate only if this route explicitly fails.
              if([404,410,503].indexOf(Number(status))>=0 || body && sourceAvailability(body).state==='empty'){
                var menu=$('<div>'+str+'</div>'),node=menu.find('.videos__item').eq(alias.candidate);
                if(node.length){
                  var choice=comp.getChoice && comp.getChoice(),seat=choice && Number(choice.season);
                  if(choice && comp.saveChoice && Number.isInteger(seat) && seat>=alias.candidate){
                    if(seat===alias.candidate)seat=alias.canonical;
                    choice.season=seat-(seat>alias.candidate?1:0);
                    comp.saveChoice(choice);
                  }
                  node.remove();
                  answer=menu.html();
                }
              }
              checkingFilmixAlias=true;
              try{comp.parse(answer);}finally{checkingFilmixAlias=false;}
            },stillOpen);
            return;
          }
        }
        var joinParts=window.LampaView && window.LampaView.animeProviderParts;
        var episodeApi=window.LampaView && window.LampaView.episodeMetadata,route=continuationApi && continuationApi.route(providerUrl);
        if(route && card && episodeApi && episodeApi.isAnime(card) && tmdbKind(card)==='tv' && !route.searchParams.has('pick') && !route.searchParams.has('s') && folderChain.length<2){
          var unnumbered=comp.parseJsonDate(str,'.videos__item');
          if(unnumbered && unnumbered.length && unnumbered.every(function(row){return /^(?:call|play)$/.test(row.method) && row.episode==null;})){
            ['id','imdb_id','kinopoisk_id','tmdb_id','mal_id','shikimori_id','kid','rjson','nojson'].forEach(function(key){route.searchParams.delete(key);});
            route.searchParams.set('title',card.name || card.original_name || '');route.searchParams.set('clarification','0');route.searchParams.set('similar','false');
            if(route.href!==providerUrl){parsing=true;try{return comp.request(route.href);}finally{parsing=false;}}
          }
        }
        var nativeSeasons=window.LampaView && window.LampaView.providerSeasons;
        if(!nativeFoldersReady && nativeSeasons && card && episodeApi && episodeApi.isAnime(card)){
          var nativeUrl=providerUrl;
          nativeSeasons(card,nativeUrl,str,function(body){
            if(comp.destroyed || componentNow()!==comp || providerUrl!==nativeUrl || availabilityGeneration!==responseGeneration)return;
            nativeFoldersReady=true;try{comp.parse(body);}finally{nativeFoldersReady=false;}
          });return;
        }
        if(joinParts && joinParts.rewrite)str=joinParts.rewrite(providerUrl,str);
        arguments[0]=str;
        if(!foldersReady && !providerPart && joinParts && joinParts.folders && card && continuationApi && continuationApi.route(providerUrl)){
          var rootFolders=onlineState().folderRows(str);
          // A release-specific search page may expose one physical folder.
          // Follow it without replacing the complete season filter already shown.
          if(seasonLinks && Object.keys(seasonLinks.links).length>1 && rootFolders.length===1 && !rootFolders[0].similar){
            var parentRoute=continuationApi.route(providerUrl),childRoute=continuationApi.route(rootFolders[0].url,providerUrl);
            if(parentRoute && childRoute && parentRoute.searchParams.has('pick') && !parentRoute.searchParams.has('s') && childRoute.searchParams.has('s') && parentRoute.searchParams.get('pick')===childRoute.searchParams.get('pick')){
              parsing=true;try{return comp.request(childRoute.href);}finally{parsing=false;}
            }
          }

          if(rootFolders.length>=1 && rootFolders.every(function(row){return !row.similar;})){
            var folderUrl=providerUrl;
            joinParts.folders(card,folderUrl,str,function(body,layout){
              if(comp.destroyed || componentNow()!==comp || providerUrl!==folderUrl || availabilityGeneration!==responseGeneration)return;
              comp.lampaViewProviderSeasons=layout || null;foldersReady=true;try{comp.parse(body);}finally{foldersReady=false;}
            });
            return;
          }
        }
        if(!partsReady && !providerPart && joinParts && card && seasonLinks && seasonLinks.source===responseSource && continuationApi && continuationApi.route(providerUrl)){
          var nativeFiles=comp.parseJsonDate(str,'.videos__item').filter(function(row){return row.method==='play' || row.method==='call';});
          var nativeNumbers=Object.keys(seasonLinks.links).map(Number),nativeNumber=nativeFiles.length?Number(nativeFiles[0].season):-1;
          if(nativeNumbers.filter(function(n){return n>0;}).length>1 && nativeFiles.length){
            var joinUrl=providerUrl;
            joinParts(card,joinUrl,str,nativeNumber,nativeNumbers,function(body,parts){
              if(comp.destroyed || componentNow()!==comp || providerUrl!==joinUrl || availabilityGeneration!==responseGeneration)return;
              comp.lampaViewJoinedParts={season:nativeNumber,parts:parts};
              partsReady=true;
              try{comp.parse(body);}finally{partsReady=false;}
            });
            return;
          }
        }
        // Lampac uses "similar" folders for provider search hits. Follow only
        // a unique title/season match; never start the video or pick a sequel.
        if(!comp.lampaViewSourceNoMatches && !filmixMovieCard(card,responseSource))try {
          // Ordinary episode responses need no extra HTML parsing. Only provider
          // search/season folders need title disambiguation, not episode files.
          var folderState=onlineState(),folders=folderState && folderState.folderRows(str);
          if(providerPart && folders && folders.length){
            // Follow the confirmed release's own season without replacing the
            // native filter for the original series.
            var own=folders.length===1 && !folders[0].similar && continuationApi.route(folders[0].url,providerUrl);
            var route=continuationApi.route(providerUrl);
            if(own && !route.searchParams.has('s') && own.searchParams.get('pick')===route.searchParams.get('pick') && Number(own.searchParams.get('s'))>0){
              parsing=true;
              try{return comp.request(own.href);}finally{parsing=false;}
            }
            str='<div class="videos__line"></div>';
            arguments[0]=str;
            folders=[];
          }
          readContinuations(str,card,folders);
          if(card && folders && folders.length && folderState.relevantFolders){
            var relevant=folderState.relevantFolders(folders,card);
            if(relevant.length!==folders.length){
              // An empty exact-title result belongs to the native no-results flow.
              // Do not offer unrelated fuzzy provider search hits as this title.
              str=relevant.length?relevant.map(function(row){
                return $('<div class="videos__item videos__season"></div>').attr('data-json',JSON.stringify(row)).text(row.text || row.title || row.name || '')[0].outerHTML;
              }).join(''):'<div class="videos__line"></div>';
              arguments[0]=str;folders=relevant;
            }
          }
          var seasons=card && folderState && folderState.folderSeasons(folders,card),discovered=[];
          if(card && episodeApi && episodeApi.isAnime(card) && folderState && folders && folders.length){
            discovered=folderState.folderReleases(folders,card);
            if(discovered.length){
              releaseRoutes=discovered;
              comp.lampaViewReleaseNumbers=Array.from(new Set(discovered.map(function(row){return row.season;}))).sort(function(a,b){return a-b;});
            }
          }
          var releaseSeason=card && card.minimal_anime_release && card.minimal_anime_release.season;
          if(comp.lampaViewManualSeason===undefined && releaseSeason>0){var mapping=comp.lampaViewProviderSeasons || {},matched=Object.keys(mapping).filter(function(key){return mapping[key].number===releaseSeason;});comp.lampaViewManualSeason=matched.length===1?Number(matched[0]):releaseSeason;}
          var desiredSeason=comp.lampaViewManualSeason!==undefined?comp.lampaViewManualSeason:folders && folders.length && folderState.resume(card || {}),seasonNumberWanted=desiredSeason && typeof desiredSeason==='object'?desiredSeason.season:desiredSeason!==false && desiredSeason!==null && desiredSeason!==undefined?desiredSeason:1;
          var seasonTarget=seasons && seasons.find(function(row){return row.season===seasonNumberWanted;}) || seasons && seasons[0];
          if(folderChain.length>=6 || seasonTarget && folderChain.indexOf(seasonTarget.url)>=0)seasons=[];
          if(seasons && seasons.length){
            // Let the native parser retain its season URLs and selection state.
            // Skipping this page would open episodes but leave no season picker.
            if(continuationApi && episodeApi && episodeApi.isAnime(card)){
              releasePicks=Object.create(null);
              seasons.forEach(function(row){var r=continuationApi.route(row.url,providerUrl);if(r && r.searchParams.has('pick'))releasePicks[r.origin+r.pathname+'|'+r.searchParams.get('pick')]=row.season;});
            }
            str=seasons.map(function(row){return '<div class="videos__item videos__season" data-json="'+JSON.stringify(row).replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'">'+row.title+'</div>';}).join('');
            arguments[0]=str;folders=[];
          }
          var resume=folders && folders.length && folderState.resume(card || {});
          var folder=card && folders && folders.length && discovered.length<2 && folderState.folderTarget(folders,card,comp.lampaViewManualSeason!==undefined?comp.lampaViewManualSeason:resume?resume.season:1);
          if(folder && folderChain.length<6 && folderChain.indexOf(folder)<0){
            parsing=true;
            try { if(typeof comp.reset==='function')comp.reset();return comp.request(folder); }
            finally { parsing=false; }
          }
        } catch(folderError) {}
        if (card && !comp.destroyed && tmdbKind(card) === 'tv' && typeof comp.getChoice === 'function' && typeof comp.saveChoice === 'function') {
          try { var state=onlineState(),saved=comp.lampaViewManualSeason!==undefined ? {season:comp.lampaViewManualSeason} : state && state.resume(card),index=saved && state ? state.seasonIndex(str,saved.season) : -1;
            if(index>=0){var choice=comp.getChoice();choice.season=index;comp.saveChoice(choice);}
          } catch (error) {}
        }
        var availability = sourceAvailability(str);
        try { learnBody(str); } catch (e) {}
        var result;
        parsing=true;
        try { result=parse.apply(comp, arguments); } finally { parsing=false; }
        // Parsing a season page can immediately start another request. Its
        // pending state must not inherit the preceding page's availability.
        if(responseGeneration===availabilityGeneration){
          comp.lampaViewAvailability=availability.state;comp.lampaViewAvailabilitySource=responseSource;
          if(autoFolder?.generation===responseGeneration && autoFolder.url===providerUrl && /^(empty|error)$/.test(availability.state)){
            comp.lampaViewFailedFolders=autoFolder.rows;
            autoFolder=null;
            if(componentNow()===comp)scheduleNow();
          }
          if (movie && componentNow() === comp && responseSource && availability.state !== 'unknown' && (!comp.lampaViewManualNavigation || availability.state==='ok')) probeSave(qualityScope(), responseSource, availability.state, availability.count);
          if(availability.state==='empty')setTimeout(function(){if(comp===componentNow() && responseGeneration===availabilityGeneration)switchReady(comp);},0);
        }
        return result;
      };
    }

    if(typeof comp.similars==='function' && typeof comp.parse==='function'){
      var showSimilar=comp.similars;
      comp.similars=function(rows){
        var active=Lampa.Activity.active(),card=lookupCard || active && active.activity && active.activity.component===comp && (active.movie || active.card);
        var response={type:'similar',data:rows},state=onlineState();
        if(state && state.sourceMatches(response,card,providerUrl,tmdbKind(card || {})==='movie'))return comp.parse(response);
        return showSimilar.apply(comp,arguments);
      };
    }

    if (typeof comp.requestParams === 'function' && !comp.nova_rp_hooked) {
      var reqparams = comp.requestParams;
      comp.nova_rp_hooked = true;
      comp.requestParams = function (url) {
        restoreLookupTitle();
        var out = fixLookupUrl(reqparams.apply(comp, arguments));
        try { learnUrl(out); } catch (e) {}
        return out;
      };
    }

    if(typeof comp.doesNotAnswer==='function'){
      var noAnswer=comp.doesNotAnswer;
      comp.doesNotAnswer=function(){
        var failedSource=requestSource || currentSourceKey();
        var fallback=autoFolder?.generation===availabilityGeneration && autoFolder.url===providerUrl?autoFolder.rows:null;
        var result=noAnswer.apply(comp,arguments);
        if(typeof comp.render==='function')hostTimerStop({node:$(comp.render())});
        comp.lampaViewAvailability='error';comp.lampaViewAvailabilitySource=failedSource;
        if(fallback && requestSource===failedSource){comp.lampaViewFailedFolders=fallback;autoFolder=null;}
        if(movie && componentNow()===comp && failedSource && !comp.lampaViewManualNavigation)probeSave(qualityScope(),failedSource,'error',0);
        var generation=availabilityGeneration;
        setTimeout(function(){if(comp===componentNow() && generation===availabilityGeneration)switchReady(comp);},0);
        return result;
      };
    }

    var real = comp.changeBalanser;

    comp.changeBalanser = function () {
      if(sourceDisabled(arguments[0])){
        var alternative=arguments[1]===true && componentNow()===comp && autoSwitchOn() && !comp.lampaViewManualSource &&
          !comp.lampaViewManualNavigation && nextSource();
        if(alternative)return chooseSource(alternative,true);
        return;
      }
      if(arguments[1]===true && (comp.lampaViewManualSource || comp.lampaViewManualNavigation))return;
      continuation.selected=null;
      resetAvailability(typeof arguments[0]==='string' ? arguments[0] : '');
      probeStop(); probe_done_for = 0;
      // Each provider owns its season and dub choices. Keep the native saved
      // selection for the destination source; never copy another source's dub.
      comp.lampaViewManualSeason=undefined;
      comp.lampaViewProviderSeasons=null;comp.lampaViewJoinedParts=null;
      seasonLinks=null;releasePicks=null;releaseRoutes=[];comp.lampaViewSelectedRelease=null;comp.lampaViewReleaseNumbers=null;countScope='';counts={};countDone={};countQueue=[];
      if (!inplace || !reloadable(comp)) return real.apply(comp, arguments);

      inplaceStop();
      swallow = true;
      try {
        real.apply(comp, arguments);
      } catch (e) {}
      swallow = false;

      if (reloadInPlace(comp)) return;
      if (typeof real_replace === 'function') real_replace.call(Lampa.Activity, {});
    };
    if(window.LampaView && window.LampaView.onlineSourceCache)window.LampaView.onlineSourceCache(comp,object);
    if(window.LampaView && window.LampaView.onlineNavigation)window.LampaView.onlineNavigation(comp);
  }

  function inplaceStart() {
    inplace = true;
    clearTimeout(inplace_timer);
    inplace_timer = setTimeout(inplaceStop, 2000);
  }

  function inplaceStop() {
    inplace = false;
    clearTimeout(inplace_timer);
    inplace_timer = null;
  }

  function hideHost() {
    if (!host || !ui.root) return;
    $(host).children().each(function () {
      if (this === ui.root[0]) return;
      $(this).addClass('nova-plus-hidden');
    });
  }

  function reattach() {
    if (!pendingLive() || !ui.root) return false;

    var found = scope();
    if (!found) return false;
    if (found.movie && pending.id !== found.movie.id) return false;
    if (host === found.body[0] && $.contains(host, ui.root[0])) return false;

    root = found.root;
    host = found.body[0];
    movie = found.movie;
    patchHost(componentNow());
    root.addClass('nova-plus-scope nova-plus-chips');

    signature = '';
    uiFrame();
    hideHost();
    loadingStop();
    if (!ui.list.find('.nova-skeleton').length) listHold().empty().append(skeleton(4));
    refreshCollection();

    var keep = seek(ui_lock) || seek(ui_focus);
    if (keep) focusNode(keep, true);
    if (lockActive()) lockWatch();
    attach();
    return true;
  }

  function pendingLive() {
    if (!pending) return false;
    if (Date.now() - pending.time > 30000) {
      switchDone();
      return false;
    }
    return true;
  }

  function pendingMine() {
    return pendingLive() && movie && pending.id === movie.id && !!ui.hero;
  }

  function switchDone() {
    pending = null;
    clearTimeout(leave_guard);
    leave_guard = null;
    switchMark(false);
    switchUnwatch();
    inplaceStop();
  }

  function leaveGuard() {
    clearTimeout(leave_guard);
    leave_guard = setTimeout(function () {
      leave_guard = null;
      if (!pendingLive() || inSkin()) return;
      switchDone();
      detach();
    }, LEAVE_GRACE);
  }

  function listHold() {
    gentleMark(1200);
    try {
      var high = ui.list && ui.list[0] ? ui.list[0].offsetHeight : 0;
      if (high > 0) ui.list.css('min-height', high + 'px');
    } catch (e) {}
    return ui.list;
  }

  function listFree() {
    gentle_until = 0;
    try { if (ui.list) ui.list.css('min-height', ''); } catch (e) {}
  }

  function skeleton(count) {
    var tiles = viewMode() === 'grid';
    var box = $('<div class="nova-skeleton' + (tiles ? ' nova-skeleton--grid' : '') + '"></div>');
    var total = tiles ? Math.max(count || 4, 8) : (count || 4);
    for (var i = 0; i < total; i++) {
      box.append('<div class="nova-skeleton__row"><div class="nova-skeleton__thumb"></div>' +
        '<div class="nova-skeleton__body"><div class="nova-skeleton__line"></div>' +
        '<div class="nova-skeleton__line nova-skeleton__line--short"></div></div></div>');
    }
    return box;
  }

  function episodeRuntime() {
    var mins = 0;
    try {
      var list = (movie && movie.episode_run_time) || [];
      mins = parseInt(list.length ? list[0] : 0, 10) || parseInt((movie && movie.runtime) || 0, 10) || 0;
    } catch (e) {
      mins = 0;
    }
    return mins;
  }

  function fallbackTime() {
    var mins = episodeRuntime();
    return mins ? runtimeText(mins * 60) : '';
  }

  function fallbackQuality(origin) {
    var found = '';
    var px = origin.hasClass('onl-online-prestige--folder') || origin.hasClass('onl-online-prestige--full') ? 'onl-' : '';
    try {
      found = shortQuality(origin.find('.' + px + 'online-prestige__info').text());
    } catch (e) {
      found = '';
    }
    // A source badge is the provider's maximum, not the quality of this file.
    return found;
  }

  function soonCard(origin) {
    var found = (origin.attr('style') || '').match(/opacity\s*:\s*([\d.]+)/);
    if (!found) return false;
    return (parseFloat(found[1]) || 1) < 0.9;
  }

  function numberFromOrigin(origin, episodeText, fallback) {
    var native = origin.data('nova-native-actions')?.element?.episode;
    var stored = origin.attr('data-minimal-episode');
    if (native != null && String(native).trim() && Number.isInteger(Number(native)) && Number(native) >= 0) return Number(native);
    if (stored != null && stored.trim() && Number.isInteger(Number(stored)) && Number(stored) >= 0) return Number(stored);
    return /\d/.test(episodeText) ? digits(episodeText) : fallback;
  }

  function nativeTimeline(hash) {
    try { return hash && Lampa.Timeline.view(hash) || {}; } catch (e) { return {}; }
  }

  function episodeCheckpoint(record,timeline,hash) {
    if(record.found && (!hash || String(record.hash)===String(hash)))return record;
    return timeline;
  }

  function readCard(node, index, readProgress, season, isSeries) {
    var origin = $(node);
    var px = origin.hasClass('onl-online-prestige--folder') || origin.hasClass('onl-online-prestige--full') ? 'onl-' : '';
    var line = origin.find('.time-line').first();
    var hash = line.attr('data-hash') || '';
    var timeline = nativeTimeline(hash);
    var percent = timeline.percent || 0;
    if (!percent) {
      var raw = (line.children('div').first().attr('style') || '').match(/([\d.]+)%/);
      if (raw) percent = parseFloat(raw[1]) || 0;
    }

    var meta = [];
    origin.find('.' + px + 'online-prestige__info').children().each(function () {
      var part = $(this);
      if (part.hasClass(px + 'online-prestige-split')) return;
      var value = part.text().trim();
      if (value) meta.push(value);
    });
    if (!meta.length) {
      var plain = origin.find('.' + px + 'online-prestige__info').text().trim();
      if (plain) meta.push(plain);
    }

    var soon = soonCard(origin);
    var unassigned = !!origin.data('nova-native-actions')?.element?.lampa_unassigned_episode;
    var episodeText = origin.find('.' + px + 'online-prestige__episode-number').text();
    var episodeNum = unassigned ? null : numberFromOrigin(origin, episodeText, index + 1);
    var providerTime=origin.find('.' + px + 'online-prestige__time').text().trim();
    var progress = unassigned || isSeries && episodeNum===0 && additionalEpisodeSource() && !hash?{}:readProgress(season, isSeries ? episodeNum : 0, hash);
    if (progress.found) percent = progress.percent;
    var timing = !progress.found && isSeries && !unassigned ? timeline : progress;

    return {
      origin: origin,
      index: index,
      px: px,
      folder: origin.hasClass(px + 'online-prestige--folder'),
      unassigned: unassigned,
      soon: soon,
      percent: percent,
      position: Number(timing.time) || 0,
      duration: Number(timing.duration) || (isSeries && !unassigned ? Number(timeline.duration) : 0) || 0,
      updated: progress.updated || 0,
      recorded: !!progress.found,
      manual: !!progress.manual,
      playbackPercent: progress.playbackPercent,
      checkpoint: isSeries && !unassigned ? episodeCheckpoint(progress,timeline,hash) : null,
      hash: hash,
      line: line,
      viewed: origin.find('.' + px + 'online-prestige__viewed').length > 0,
      num: episodeNum,
      numbered: !!episodeText.trim(),
      title: origin.find('.' + px + 'online-prestige__title').text().trim(),
      meta: meta,
      providerTime: providerTime,
      time: soon
        ? origin.find('.' + px + 'online-prestige__quality').text().trim()
        : (providerTime || (origin.hasClass(px + 'online-prestige--folder') ? '' : fallbackTime())),
      quality: soon ? '' : (shortQuality(origin.find('.' + px + 'online-prestige__quality').text()) ||
        (origin.hasClass(px + 'online-prestige--folder') ? '' : fallbackQuality(origin))),
      picture: origin.find('.' + px + 'online-prestige__img img, .' + px + 'online-prestige__folder img').first()
    };
  }

  function collect() {
    var list = [],episodes={},series=!!movie && tmdbKind(movie)==='tv';
    var readProgress=progressReader(),season=series?seasonNumber():0;
    $(host).find('.online-prestige--full,.online-prestige--folder,.onl-online-prestige--full,.onl-online-prestige--folder').each(function () {
      if ($(this).closest('.nova-plus-root').length) return;
      var item=readCard(this,list.length,readProgress,season,series);
      if(series && !item.folder && !item.soon && !item.unassigned && Number.isInteger(item.num)){
        var key=String(item.num),existing=episodes[key];
        if(existing){(existing.variants || (existing.variants=[existing])).push(item);return;}
        episodes[key]=item;
      }
      list.push(item);
    });
    return list;
  }

  function percentOf(item) {
    if (!item) return 0;
    var value = parseFloat(item.percent);
    return isNaN(value) || value < 0 ? 0 : value;
  }

  function isSeen(item) {
    if (!item) return false;
    if (item.viewed && (!serial || !item.recorded)) return true;
    return percentOf(item) >= SEEN_PERCENT;
  }

  function isStarted(item) {
    var value = percentOf(item);
    return !isSeen(item) && (value > 0 || item && item.position > 0) && value < SEEN_PERCENT;
  }

  function seasonText(season) {
    var total=Math.max(season.total,season.planned,season.seen);
    var line = text('nova_season_progress', 'nova_plus_season_progress')
      .replace('{seen}', season.seen).replace('{total}', total);
    if (season.seen < total) {
      line += ' \u00b7 ' + text('nova_season_left', 'nova_plus_season_left')
        .replace('{left}', total - season.seen);
    }
    if (total > season.total) {
      line += ' \u00b7 ' + label('nova_plus_season_available')
        .replace('{available}', season.total).replace('{total}',total);
    }
    return line;
  }

  function seasonSeen(list, planned) {
    var seen=0,total=0,max=0,unique={},read=progressReader(),season=seasonNumber();
    list.forEach(function(item){max=Math.max(max,item.num || 0);if(item.soon || item.unassigned || unique[item.num])return;unique[item.num]=item;total++;});
    var details=movie && Array.isArray(movie.seasons) ? movie.seasons : [],detail=details.filter(function(row){return Number(row.season_number)===season;})[0];
    planned=Math.max(planned || 0,detail && Number(detail.episode_count) || 0,max,total);
    for(var e=1;e<=Math.min(500,planned);e++){var record=read(season,e);if(unique[e] && isSeen(unique[e]) || record.found && record.percent>=SEEN_PERCENT)seen++;}
    return {seen:seen,total:total,planned:planned};
  }

  function pickResume(full) {
    if(full===items && serial)full=wideAnimeFilter(full);
    var i;
    if (!full || !full.length) return null;

    var list = full.filter(function (item) {
      return !item.soon && !item.unassigned && (serial || nav || !item.folder);
    });
    if (!list.length) return null;

    if (!serial) {
      var prefs=voicePrefs(),wanted=prefs?.get(movie);
      if(!nav && wanted){
        var named=list.filter(function(row){return prefs.matches(row.title,wanted);});
        if(named.length===1)return named[0];
      }
      if (!nav && !wanted && movie_choice.scope === movieChoiceScope()) {
        for (i = 0; i < list.length; i++) if (list[i].index === movie_choice.index) return list[i];
      }
      var film=list.find(filmCheckpoint);
      if(film)return film;
      for (i = 0; i < list.length; i++) {
        if (isSeen(list[i])) continue;
        if (list[i].percent > 0 && list[i].percent < SEEN_PERCENT) return list[i];
      }
      return list[0];
    }

    list.sort(function(a,b){return a.num-b.num;});
    var partial=list.filter(isStarted).sort(function(a,b){return (b.updated || 0)-(a.updated || 0);}),extras=additionalEpisodeSource();
    var state=onlineState(),saved=state && movie ? state.resume(movie) : null;
    if(saved && saved.season===(seasonNumber())){
      var exact=list.find(function(item){return item.num===saved.episode;});
      if(exact && !isSeen(exact)){
        var extra=extras && partial.find(function(item){return item.num===0 && item.updated>exact.updated;});
        return extra || exact;
      }
    }
    if(partial.length)return partial[0];
    if(extras){
      var normal=list.filter(function(item){return item.folder || item.num!==0;});
      if(normal.length)list=normal;
    }
    for (i = 0; i < list.length; i++) {
      if (!isSeen(list[i])) return list[i];
    }
    return list[list.length - 1];
  }

  function freshItem() {
    var list=serial ? items.slice().sort(function(a,b){return a.num-b.num;}) : items;
    if(serial && additionalEpisodeSource() && list.some(function(item){return item.num>0 && !item.soon && !item.unassigned;}))list=list.filter(function(item){return item.num!==0;});
    for (var i = 0; i < list.length; i++) {
      if (!list[i].soon && !isSeen(list[i])) return list[i];
    }
    return null;
  }

  function nextItem(target) {
    if (!target) return null;
    var next = serial ? items.filter(function(item){return item.num>target.num && !item.soon;}).sort(function(a,b){return a.num-b.num;})[0] : items[target.index + 1] || null;
    if (next && next.soon) return null;
    return next;
  }

  function heroSeason(){
    var source=seasonNumber(),season=displaySeason(source),group=currentContinuation() || wideAnimeCurrent();
    var gate=wide_metadata_gate,book=gate.ready && gate.key===wideMetadataContext()?gate.book:null;
    var next=movie.next_episode_to_air;
    var now=Date.now();
    var future=!group && Number(next?.season_number)===season && Date.parse(next.air_date)>now?Number(next.episode_number):null;
    var isFuture=function(episode){
      return (future!=null && episode>=future) || Date.parse(book?.[episode]?.air_date)>now;
    };
    var available=wideAnimeFilter(items).filter(function(item){
      return !item.folder && !item.soon && !item.unassigned && !(episodeSuffix(item) && isFuture(item.num));
    });
    var named=selectedProviderSeason()?.seasonKnown===false;
    return {source:source,season:season,group:group,book:book,grouped:!!(book && gate.grouped),named:named,available:available,isFuture:isFuture};
  }

  function seasonProgress(scope){
    var available=scope.available,group=scope.group;
    var catalogue=Array.isArray(movie.seasons) && movie.seasons.find(function(row){return Number(row.season_number)===scope.season;});
    var full=group ? Number(group.canonical_count || (group.broadcast && group.end-group.offset) ||
      (group.native || group.anime_release || group.part) && group.count) :
      scope.named ? 0 : scope.grouped ? Object.keys(scope.book).length : Number(catalogue?.episode_count) ||
      (scope.book?Object.keys(scope.book).length:0);
    var confirmed=group?full:!scope.named && !scope.grouped?Number(catalogue?.episode_count):0;
    if(!Number.isSafeInteger(confirmed) || confirmed<1)confirmed=0;
    if(full>0 && additionalEpisodeSource())available=available.filter(function(item){return item.num!==0;});
    var credit=function(percent,time,duration){return Math.min(100,Number(percent) || (duration>0?100*time/duration:0));};
    var seen=new Set(),total=0;
    for(var item of available){
      if(!isSeen(item)){total+=credit(item.percent,item.position,item.duration);continue;}
      total+=100;
      if(confirmed && episodeSuffix(item)){
        var ordinal=group?.coordinates?.find(function(row){return row.number===item.num;})?.episode ?? displayEpisodeNumber(item);
        if(group?.part && ordinal>confirmed)ordinal-=Number(group.part.offset)||0;
        if(ordinal>0 && ordinal<=confirmed)seen.add(ordinal);
      }
    }
    // A previous viewing can count even if the current dub omits that file.
    // Only consult absent positions when the numbering is canonical.
    if(full>0 && full<=500 && !group && !scope.grouped && scope.source===scope.season &&
       available.every(function(item){return episodeSuffix(item) && item.num>0 && item.num<=full;})){
      var pictured=new Set(available.map(function(item){return item.num;})),read=progressReader();
      for(var episode=1;episode<=full;episode++){
        if(pictured.has(episode) || scope.isFuture(episode))continue;
        var saved=read(scope.source,episode);
        if(!saved.found)continue;
        if(saved.percent>=SEEN_PERCENT){if(episode<=confirmed)seen.add(episode);total+=100;}
        else total+=credit(saved.percent,saved.time,saved.duration);
      }
    }
    var count=Math.max(full || 0,available.length);
    return {percent:count?total/count:0,seen:confirmed?seen.size:available.filter(isSeen).length,full:confirmed || count};
  }

  function seriesHeroAction(scope){
    var available=scope.available;
    if(!available.length)return {target:null};
    var unwatched=available.filter(function(item){return !isSeen(item);});
    if(unwatched.length){
      var partial=unwatched.filter(isStarted);
      return {target:pickResume(partial.length?partial:unwatched)};
    }
    available.sort(function(a,b){return a.num-b.num;});
    var first=available.find(function(item){return item.num>0;}) || available[0];
    var numbers=available.filter(function(item){return episodeSuffix(item);}).map(function(item){return displayEpisodeNumber(item);});
    var complete=!scope.group && !scope.named && window.LampaView?.bannerSeriesCompletion?.(movie,scope.season,numbers);
    if(!scope.group && !scope.named && complete==='Доступные серии просмотрены'){
      const season=(movie.seasons || []).find(row=>Number(row.season_number)===scope.season);
      const next=movie.next_episode_to_air,latest=movie.last_episode_to_air;
      const pending=Number(next?.season_number)===scope.season && Date.parse(next.air_date)>Date.now() ||
        Number(latest?.season_number)===scope.season && Number(latest.episode_number)<Number(season?.episode_count);
      if(pending)return {target:available[available.length-1],waiting:true};
    }
    return {target:first,complete:complete || 'Доступные серии просмотрены'};
  }

  function play(item, explicit, replay) {
    if (!item) return;
    if(explicit && serial && !item.soon && !item.folder && !item.unassigned && item.card?.length){
      var seat=episodeSeat();if(seat){
        forgetCold(seat);
        seat.coldDone=true;
        delete seat.returnUntil;delete seat.finished;delete seat.externalReturn;
        var position=episodePosition([item],[item]);
        seat.number=item.num;
        seat.anchor=position?{number:item.num,position:position}:null;
      }
      last=item.card[0];ui_focus=focusKey(item);markEpisodeCurrent(last);rememberEpisodeList();
    }
    function launch(row, selected) {
      var sync = window.LampaView && window.LampaView.sync;
      var element=row.origin.data('nova-native-actions')?.element;
      if (selected && sync && sync.selectEpisode && serial && !row.folder && !row.soon && !row.unassigned && row.num>0) {
        sync.selectEpisode(movie, {season: element && element.season || seasonNumber(), episode: element && element.episode || row.num,
          timeline: element && element.timeline || {hash:row.hash}});
      }
      if(replay)sync?.replayEpisode?.(element,row.hash);
      var prefs=voicePrefs();
      if(selected && !row.folder && !row.soon && !row.unassigned && prefs && !prefs.get(movie)){
        var picked=groups.voice?.items.find(function(entry){return entry.selected;});
        if(picked)rememberVoice(picked);else if(!serial && !nav && items.length>1)rememberVoice(row);
      }
      row.origin.trigger('hover:enter');
    }
    if(item.variants && item.variants.length>1){
      Lampa.Select.show({title:lampaViewText('Серия {0}',[displayEpisodeNumber(item)]),items:item.variants.map(function(variant,index){
        return {title:lampaViewText('Версия {0}',[index+1]),subtitle:variant.quality || '',variant:variant};
      }),onSelect:function(row){Lampa.Controller.toggle('content');launch(row.variant,explicit);},onBack:function(){Lampa.Controller.toggle('content');}});
      return;
    }
    try { launch(item,explicit); } catch (e) {}
  }

  function longPress(item,opener) {
    if(!item || item.folder || item.soon || item.unassigned || Lampa.Select.opened?.())return;
    var state=onlineState(),menus=window.LampaView?.watchMenu,card=movie;
    if(!state || !menus){item.origin.trigger('hover:long');return;}
    var params=item.origin.data('nova-native-actions') || {},element=params.element || {};
    var series=tmdbKind(card)==='tv',season=series?seasonNumber():0,episode=series?item.num:0;
    var key=opener || 'item:'+item.index;
    var title=series && episodeSuffix(item)?lampaViewText('Сезон {0} • Серия {1}',[season,displayEpisodeNumber(item)]):
      card.title || card.name || lampaViewText('Просмотр');
    var fileHash=element.timeline?.hash || item.hash;
    var records=state.reader(card),record=records(season,episode,fileHash);
    var marked=state.manualWatch(card,season,episode);
    var viewed=record.found?record.percent>=SEEN_PERCENT:isSeen(item);
    var options=null,players=[],provider=[],level='',releaseNative;
    var rows=(series?heroSeason().available:items.filter(function(row){return !row.folder && !row.soon && !row.unassigned;}));
    var coords=rows.map(function(row){
      return {season:season,episode:series?row.num:0,hash:row.origin.data('nova-native-actions')?.element?.timeline?.hash || row.hash};
    });
    var stored=coords.some(function(row){var value=records(row.season,row.episode,row.hash);return value.percent>0 || value.time>0;});
    var manual=coords.some(function(row){return state.manualWatch(card,row.season,row.episode);});
    function restore(){
      level='';Lampa.Select.hide();contentEnable();ui_focus=key;restoreFocus(false);
    }
    function changed(){
      refreshMarks();schedule();
    }
    function execute(entry){
      restore();
      switch(entry.action){
        case 'mark': state.setManualWatch(card,season,[episode],true);break;
        case 'unmark': if(state.manualWatch(card,season,episode))state.setWatched(card,season,episode,false,fileHash);break;
        case 'clear':
          if(series)element.timeclear?.();
          state.clearProgress(card,season,episode,[fileHash,item.hash],true);break;
        case 'previous':
          state.setPreviousWatched(card,season,episode,changed,items.map(function(row){
            return {episode:row.num,hash:row.hash,soon:row.soon || !rows.includes(row)};
          }));break;
        case 'allseen':
          state.setAllWatched(card,changed);state.setWatchedRows(card,coords);break;
        case 'allmarks':
          for(var row of coords)if(state.manualWatch(card,row.season,row.episode))state.setWatched(card,row.season,row.episode,false,row.hash);
          break;
        case 'alltimes':
          params.onClearAllTime?.();
          for(var row of coords)state.clearProgress(card,row.season,row.episode,row.hash,true);
          break;
        case 'titletimes':
          state.clearTitleProgress(card,coords.map(function(row){return row.hash;}));break;
      }
      changed();
    }
    function openNative(section,actions){
      level='native';
      Lampa.Select.hide();
      menus.show(Lampa,{...options,title:lampaViewText(section),items:actions.map(function(entry){return {...entry,onSelect:null,original:entry};}),onBack:mainMenu,
        onSelect:function(entry,node){
          level='';releaseNative?.();Lampa.Select.hide();
          if(entry.original.onSelect)entry.original.onSelect(entry.original,node);
          else options.onSelect?.(entry.original,node);
          if(!Lampa.Select.opened() && inSkin() && movie===card && !Lampa.Player?.opened?.())restore();
        }});
    }
    var groupTitle=lampaViewText(series?'Сезон и сериал':'Варианты фильма'),bulk=[];
    if(series){
      if(episode>1 && episode<=500 && episodeSuffix(item) && season>0 &&
         Array.from({length:episode},function(_,i){return i+1;}).every(function(n){return coords.some(function(row){return row.episode===n;});}))
        bulk.push({title:lampaViewText('Отметить серии 1–{0}',[episode]),subtitle:lampaViewText('Только сезон {0}',[season]),action:'previous'});
      bulk.push({title:lampaViewText('Отметить все вышедшие серии'),action:'allseen'});
    }
    // Voice variants frequently share one movie timecode and one watch flag.
    var otherProgress=!series && coords.some(function(row){
      if(!row.hash || String(row.hash)===String(fileHash) || String(row.hash)===String(item.hash))return false;
      var position=Lampa.Timeline.view(row.hash);
      return position && (position.time>0 || position.percent>0);
    });
    if(manual && series)bulk.push({title:lampaViewText('Снять отметки просмотра сезона {0}',[season]),action:'allmarks'});
    if(stored && (series || otherProgress))bulk.push({title:lampaViewText(series?'Сбросить прогресс сезона {0}':'Сбросить прогресс всех вариантов',[season]),action:'alltimes',reset:true,
      warning:lampaViewText(series?'Позиции серий этого сезона в текущем источнике будут сброшены.':'Позиции всех вариантов в текущем источнике будут сброшены.')});
    if(series && (state.hasExactProgress(card) || state.lastWatched(card)))bulk.push({title:lampaViewText('Сбросить прогресс сериала'),action:'titletimes',reset:true,
      warning:lampaViewText('Сбросить прогресс всех сезонов этого сериала.')});
    function bulkMenu(){
      level='bulk';
      Lampa.Select.hide();
      menus.show(Lampa,{title:groupTitle,items:bulk,onBack:mainMenu,onSelect:function(entry){
        if(entry.reset)menus.confirm(Lampa,entry,bulkMenu,execute);else execute(entry);
      }});
    }
    function mainMenu(repaint){
      level='main';
      if(repaint!==true)Lampa.Select.hide();
      var list=[];
      if(marked || !viewed)list.push({title:lampaViewText(marked?'Снять отметку «Просмотрено»':'Отметить просмотренным'),subtitle:marked && (record.time || record.playbackPercent)?lampaViewText('Позиция просмотра сохранится'):'',action:marked?'unmark':'mark'});
      if(marked ? record.time>0 || record.playbackPercent>0 : record.percent>0 || record.time>0 || item.position>0 || item.percent>0)
        list.push({title:lampaViewText('Сбросить прогресс'),action:'clear'});
      if(bulk.length)list.push({title:groupTitle,action:'bulk',submenu:true});
      if(players.length)list.push({title:lampaViewText('Плеер и ссылка'),action:'native',submenu:true});
      if(provider.length)list.push({title:lampaViewText('Действия источника'),action:'provider',submenu:true});
      if(!list.length)return restore();
      menus.show(Lampa,{title:title,items:list,onBack:restore,onSelect:function(entry){
        if(entry.action==='bulk')bulkMenu();
        else if(entry.action==='native')openNative('Плеер и ссылка',players);
        else if(entry.action==='provider')openNative('Действия источника',provider);
        else if(entry.action==='clear'){level='confirm';menus.confirm(Lampa,entry,mainMenu,execute);}
        else execute(entry);
      }});
    }
    if(params.element)releaseNative=menus.capture(Lampa,item.origin,function(native){
      options=native;
      players=menus.playerActions(Lampa,native.items);
      provider=menus.providerActions(Lampa,native.items);
      if(level==='main' && Lampa.Select.opened() && movie===card && (players.length || provider.length))mainMenu(true);
    });
    mainMenu();
  }

  function ownArt(item) {
    if (!item || !item.picture || !item.picture.length) return '';
    var node = item.picture[0];
    var src = '';
    try { src = node.getAttribute('src') || ''; } catch (e) { src = ''; }
    return usableThumb(src) ? src : '';
  }

  function usableThumb(src) {
    return !!src && src !== 'undefined' && !/(?:^|\/)(?:img_broken|img_placeholder)\.svg(?:$|[?#])/i.test(src);
  }

  function paintThumb(thumb, art, fallback, onError) {
    if (!thumb || !thumb.length) return;
    var img = thumb.find('img')[0];
    if (!art || !img) return;
    thumb.toggleClass('nova-card__thumb--fallback', !!fallback);
    if (img.getAttribute('src') === art) return;
    thumb.removeClass('nova-card__thumb--loaded');
    img.onload = function () { thumb.addClass('nova-card__thumb--loaded'); };
    img.onerror = function () {
      thumb.removeClass('nova-card__thumb--loaded');
      if (onError) onError();
    };
    img.src = art;
    if (img.complete && img.naturalWidth) thumb.addClass('nova-card__thumb--loaded');
  }

  function watchThumb(item, thumb) {
    if (!item || !item.picture || !item.picture.length || !thumb || !thumb.length) return;
    var node = item.picture[0];
    var done = false;
    var observer = null;
    var timer = null;
    var tries = 0;

    function stop() {
      done = true;
      if (observer) {
        try { observer.disconnect(); } catch (e) {}
        observer = null;
      }
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    function take() {
      if (done) return true;
      if (thumb.attr('data-nova-episode-art')) { stop(); return true; }
      var src = '';
      try { src = node.getAttribute('src') || ''; } catch (e) { src = ''; }
      if (!usableThumb(src)) return false;
      stop();
      paintThumb(thumb, src, false);
      return true;
    }

    if (take()) return;

    try {
      if (window.MutationObserver) {
        observer = new MutationObserver(function () { take(); });
        observer.observe(node, { attributes: true, attributeFilter: ['src'] });
      }
    } catch (e) {
      observer = null;
    }

    if (observer) { timer = setTimeout(stop, 6100); return; }
    timer = setInterval(function () {
      tries++;
      if (take()) return;
      if (tries > 100) stop();
    }, 60);
  }

  function watchNumber(item) {
    var card = item.card;
    var version = cardListVersion;
    var timer = null;
    var tries = 0;
    var observer = null;
    function stop() {
      if (observer) observer.disconnect();
      observer = null;
      if (timer) clearInterval(timer);
      timer = null;
    }

    function take() {
      if (version !== cardListVersion || item.card !== card) {
        stop();
        return true;
      }
      var episodeText = item.origin.find('.' + item.px + 'online-prestige__episode-number').text();
      if (!/\d/.test(episodeText)) return false;
      stop();
      if (numberFromOrigin(item.origin, episodeText, item.num) === item.num) {
        item.numbered = true;
        if(centeredWatchLayout() && ui.hero?.[0]?.isConnected)buildHero();
        else if (ui.play?.length && pickResume(items) === item) updateHeroAction(ui.play, item);
      } else {
        lateEpisodeNumber = { version: version, list: ui.list[0], source: currentSourceKey(),
          season: seasonNumber(), voice: groups.voice?.subtitle };
        schedule();
      }
      return true;
    }

    if (take()) return;

    if (window.MutationObserver) {
      try {
        observer = new MutationObserver(take);
        observer.observe(item.origin[0], { childList: true, characterData: true, subtree: true });
        timer = setTimeout(stop, 6100);
        return;
      } catch (e) { if (observer) observer.disconnect(); observer = null; }
    }

    timer = setInterval(function () {
      tries++;
      if (take()) return;
      if (tries > 100) {
        stop();
      }
    }, 60);
  }

  function metaFlat(value) {
    return String(value == null ? '' : value)
      .replace(/\s+/g, ' ')
      .replace(/[\s.,;:\u00b7\u25cf|-]+$/, '')
      .trim()
      .toLowerCase();
  }

  function metaTrim(list, head) {
    var mark = metaFlat(head);
    var seen = {};
    var out = [];
    (list || []).forEach(function (part) {
      var flat = metaFlat(part);
      if (!flat) return;
      if (mark && flat === mark) return;
      if (seen[flat]) return;
      seen[flat] = true;
      out.push(part);
    });
    return out;
  }

  function cardProgress(item) {
    if(serial && !item.folder && !item.unassigned)return episodeReadout(item).percent;
    var percent = Math.min(100, percentOf(item));
    // A native marker stands in for missing playback data only.
    return Math.round(percent || (!item.recorded && item.viewed ? 100 : 0));
  }

  function progressLine(item) {
    var line=item.line && item.line.length ? item.line.clone() : $('<div class="time-line"><div></div></div>');
    line.removeClass('hide').children('div').first().css('width',cardProgress(item)+'%');
    return line;
  }

  function buildCard(item, compact, grid, readEpisodeBook, existing) {
    var card = existing || $('<div class="nova-card selector"></div>');
    if (existing) {
      var focus = card.hasClass('focus') ? ' focus' : '';
      var hover = card.hasClass('hover') ? ' hover' : '';
      card.attr('class', 'nova-card selector' + focus + hover);
      card.off('hover:enter hover:focus hover:hover hover:long');
      bindContext(card[0],null);
    }
    card.html('<div class="nova-card__thumb"><img alt="" loading="lazy" decoding="async"><div class="nova-card__num"><span></span></div><div class="nova-card__line"></div></div>' +
      '<div class="nova-card__body"><div class="nova-card__title"></div><div class="nova-card__meta"></div></div>' +
      '<div class="nova-card__side"><div class="nova-card__quality"></div><div class="nova-card__time"></div></div>');

    card.attr('data-nova-focus', 'item:' + item.index);
    if (!serial) card.addClass('nova-card--file');

    var thumb = card.find('.nova-card__thumb');
    var body = card.find('.nova-card__body');

    var head = item.title || movie.title || movie.name || '';
    card.find('.nova-card__title').text(serial && !item.folder && !item.unassigned ? episodeTitle(item, head) : head);

    var meta = metaTrim(item.meta, head);
    if (item.percent > 0 && item.percent < SEEN_PERCENT && item.time) {
      var left = Math.round((100 - item.percent) / 100 * digitsTime(item.time));
      if (left > 0) meta.push(text('nova_left', 'nova_plus_left') + ' ' + runtimeText(left));
    }
    card.find('.nova-card__meta').html(meta.map(function (part) {
      return '<span>' + esc(part) + '</span>';
    }).join('<span class="nova-dot">\u25cf</span>'));

    if (serial && !item.folder && !item.unassigned) {
      var slot = card.find('.nova-card__num > span');
      slot.text(item.num===0?lampaViewText("Дополнительный выпуск"):episodeNumber(displayEpisodeNumber(item)));
    } else card.find('.nova-card__num').remove();

    var badge = shortQuality(item.quality);
    if (badge) card.find('.nova-card__quality').addClass('nova-badge').text(badge);
    else card.find('.nova-card__quality').remove();
    card.find('.nova-card__time').text(item.time || '');

    var line = card.find('.nova-card__line');
    if (!item.folder && (serial || item.line.length || item.recorded)) {
      line.append(progressLine(item));
      if (!grid) line.addClass('nova-card__line--body').appendTo(body);
    } else line.remove();

    if (item.folder) {
      card.addClass('nova-card--nav');
      if (item.picture.length) {
        thumb.addClass('nova-card__thumb--poster');
        thumb.find('.nova-card__num').remove();
        thumb.find('.nova-card__line').remove();
        paintThumb(thumb, ownArt(item), false);
        watchThumb(item, thumb);
      } else {
        card.addClass('nova-card--slim');
        thumb.remove();
      }
      card.find('.nova-card__side').remove();
      card.find('.nova-card__line').remove();
      card.append('<div class="nova-card__go">' + ICON.chevron + '</div>');
    } else {
      var officialBanner = serial && !item.unassigned && officialHeroArt();
      var art = officialBanner
        ? !item.soon && window.LampaView.officialEpisodePreview(movie, seasonNumber(), item.num)
        : ownArt(item);
      var isFallback = false;
      if (!art) {
        art = fallbackArt() || officialBanner;
        isFallback = !!art;
      }
      if (officialBanner) thumb.addClass('nova-card__thumb--episode-preview');
      paintThumb(thumb, art, isFallback, officialBanner && !isFallback ? function () {
        paintThumb(thumb, fallbackArt() || officialBanner, true);
      } : null);
      if (!officialBanner && (!art || isFallback)) watchThumb(item, thumb);
      if ((!serial || !modeWide()) && (item.viewed || isSeen(item))) {
        if (grid) thumb.append('<div class="nova-card__viewed">' + ICON.eye + '</div>');
        else card.find('.nova-card__side').append('<div class="nova-card__eye">' + ICON.eye + '</div>');
      }
    }

    if (item.soon) {
      card.addClass('nova-card--soon').removeClass('selector');
      card.find('.nova-card__line').remove();
    } else {
      card.attr('data-nova-focus', 'item:' + item.index);
      bind(card, function () { play(item,true); }, item.folder ? null : function () { longPress(item); });
    }

    item.card = card;
    wideDress(card, item, readEpisodeBook);
    if (serial && !item.folder && !item.unassigned && !item.numbered) watchNumber(item);
    if (!serial && !nav && !item.folder) {
      card.addClass('nova-card--movie');
      card.find('.nova-card__title').text(movie.title || movie.name || item.title);
      card.find('.nova-card__meta').text(item.title || '');
    }
    return card;
  }

  function movieChoiceScope() { return qualityScope() + ':' + currentSourceKey(); }

  function chooseMovie(item) {
    rememberVoice(item);
    movie_choice = { scope: movieChoiceScope(), index: item.index };
    ui_open = '';
    lockFocus(modeWide() && items.length<=6 ? 'movievoice:' + item.index : 'movievoice');
    redraw();
  }

  function movieVoiceRow() {
    var row = $('<div class="nova-drop"></div>'), selected = pickResume(items);
    items.forEach(function (item) {
      if (item.folder) return;
      var box = chip('movievoice:' + item.index, item.title || movie.title || '', { active: item === selected, plain: true, badge: shortQuality(item.quality) });
      bind(box, function () { chooseMovie(item); });
      row.append(box);
    });
    ui.rows.append(row);
  }

  function digitsTime(value) {
    var parts = String(value || '').split(':');
    if (parts.length === 3) {
      return (parseInt(parts[0], 10) || 0) * 3600 + (parseInt(parts[1], 10) || 0) * 60 + (parseInt(parts[2], 10) || 0);
    }
    if (parts.length === 2) {
      return (parseInt(parts[0], 10) || 0) * 3600 + (parseInt(parts[1], 10) || 0) * 60;
    }
    return (parseInt(parts[0], 10) || 0) * 60;
  }

  var movieContextUntil=0,movieTouchHold=false;
  function movieBannerContext(){
    var target=ui.play?.data('nova-play-target');
    if(!centeredWatchLayout() || nav || !target || Lampa.Select.opened())return;
    movieContextUntil=Date.now()+650;
    longPress(target,'hero');
  }

  function bindPlay(node) {
    node.off('keydown.novaWatch keyup.novaWatch').on('keydown.novaWatch keyup.novaWatch',function(event){
      if(!centeredWatchLayout() || event.target!==node[0] || !['Enter',' '].includes(event.key))return;
      event.preventDefault();event.stopPropagation();
      if(event.type==='keydown' && !event.repeat)node.trigger('hover:enter');
    });
    return bind(node, function () {
      if(centeredWatchLayout() && (Date.now()<movieContextUntil || Lampa.Select.opened()))return;
      var target=centeredWatchLayout()?node.data('nova-play-target'):pickResume(items);
      if(node.data('nova-waiting')){
        const episode=target?.card?.[0] || ui.list?.find('.nova-card.selector')[0];
        if(episode)focusNode(episode);
        return;
      }
      if(target && centeredWatchLayout())focusNode(node,true);
      var checkpoint=node.data('nova-resume-film');
      if(checkpoint)window.LampaView?.sync?.resumeFilm?.(checkpoint);
      play(target,false,!!node.data('nova-play-replay'));
    }, function () {
      if(centeredWatchLayout()){if(!movieTouchHold)movieBannerContext();}else playMenu();
    });
  }

  function playButton() {
    if (!ui.play || !ui.play.length) {
      var outline=window.LampaView && window.LampaView.watchPlayOutline;
      var icon=outline?'<svg viewBox="0 0 24 24" aria-hidden="true">'+outline+'</svg>':ICON.play;
      ui.play = $('<div class="nova-btn nova-btn--main selector" data-nova-focus="hero">' +
        icon +
        '<span class="nova-btn__label"></span></div>');
      bindPlay(ui.play);
    }
    return ui.play;
  }

  function episodeSuffix(item) {
    if (!item || !serial || !Number.isInteger(item.num) || !item.numbered && numberFromOrigin(item.origin,'',null)===null) return '';
    var label=item.num===0 && additionalEpisodeSource()?lampaViewText('Дополнительный выпуск'):text('torrent_serial_episode', 'nova_plus_episode')+' '+displayEpisodeNumber(item);
    return ' \u00b7 '+label;
  }

  function watchLabel(started,item) {
    var history = window.LampaView && window.LampaView.hasViewingHistory;
    var continuing=started || !!(history && history(movie));
    if(serial && item.num===0 && additionalEpisodeSource())continuing=isStarted(item);
    return continuing ? text('nova_continue', 'nova_plus_continue') : text('nova_watch', 'nova_plus_watch');
  }

  function playMenu() {
    var target = pickResume(items);
    if (!target) return;

    var active;
    try { active = Lampa.Controller.enabled().name; } catch (e) { active = 'content'; }

    var started = target.percent > 0 && target.percent < SEEN_PERCENT;
    var menu = [{
      title: watchLabel(started,target) + episodeSuffix(target),
      item: target
    }];

    if (started) {
      menu.push({
        title: text('nova_from_start', 'nova_plus_from_start') + episodeSuffix(target),
        item: target
      });
    }

    var next = serial ? nextItem(target) : null;
    if (next) {
      menu.push({
        title: text('nova_next_episode', 'nova_plus_next_episode') + episodeSuffix(next),
        item: next
      });
    }

    var fresh = serial ? freshItem() : null;
    if (fresh && fresh !== target && fresh !== next) {
      menu.push({
        title: text('nova_first_new', 'nova_plus_first_new') + episodeSuffix(fresh),
        item: fresh
      });
    }



    if(target && target.origin && target.origin.data('nova-native-actions'))menu.push({title:lampaViewText("Просмотр и таймкод"),marks:target});
    try {
      Lampa.Select.show({
        title: text('title_action', 'nova_plus_action'),
        items: menu,
        onBack: function () {
          try { Lampa.Controller.toggle(active); } catch (e) {}
        },
        onSelect: function (a) {
          try { Lampa.Controller.toggle(active); } catch (e) {}
          if(a.marks){Lampa.Select.hide();return longPress(a.marks);}
          if (a.jump) return uiToggle('jump');
          play(a.item,true);
        }
      });
    } catch (e) {}
  }

  function logoOn() {
    return true;
  }

  function logoLang() {
    var lang = String(get('language', 'ru') || 'ru').toLowerCase();
    var map = { ua: 'uk', ukr: 'uk', rus: 'ru', eng: 'en', cn: 'zh', by: 'be' };
    return map[lang] || lang;
  }

  function logoPick(list) {
    if(window.LampaView?.pickTitleLogo)return window.LampaView.pickTitleLogo(list);
    if (!list || !list.length) return '';
    var lang = logoLang();
    var i;

    for (i = 0; i < list.length; i++) {
      if (list[i] && list[i].iso_639_1 === lang && list[i].file_path) return list[i].file_path;
    }
    for (i = 0; i < list.length; i++) {
      if (list[i] && list[i].iso_639_1 === 'en' && list[i].file_path) return list[i].file_path;
    }
    for (i = 0; i < list.length; i++) {
      if (list[i] && list[i].file_path) return list[i].file_path;
    }
    return '';
  }

  function logoSize() {
    var want = String(get('logo_size', 'w780') || 'w780');
    if (want === 'original') return 'original';
    if (want === 'w300' || want === 'w500') return 'w780';
    return /^w\d+$/.test(want) ? want : 'w780';
  }

  function logoUrl(path) {
    if (!path) return '';
    try {
      if(/\.svg$/i.test(path))return Lampa.TMDB.image('/t/p/original'+path,{preserveSize:true});
      return Lampa.TMDB.image('t/p/' + logoSize() + String(path));
    } catch (e) {
      return '';
    }
  }

  function logoMeasure(picture) {
    var width = 48;
    var height = Math.max(1, Math.round((picture.naturalHeight || 1) * (width / (picture.naturalWidth || width))));
    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    var ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(picture, 0, 0, width, height);
    var data = ctx.getImageData(0, 0, width, height).data;
    var dark = 0;
    var bright = 0;
    var spread = 0;
    var count = 0;
    for (var i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 60) continue;
      var r = data[i] / 255;
      var g = data[i + 1] / 255;
      var b = data[i + 2] / 255;
      var top = Math.max(r, g, b);
      count++;
      if (top >= LOGO_VISIBLE) bright++;
      if (top >= LOGO_DARK) continue;
      dark++;
      spread += top - Math.min(r, g, b);
    }
    if (!count) return '';
    if (bright / count >= LOGO_BRIGHT_SHARE) return 'ok';
    if (dark / count < LOGO_DARK_SHARE) return 'ok';
    return spread / dark < 0.18 ? 'invert' : 'glow';
  }

  function logoDirect(path) {
    if (!path) return '';
    return 'https://image.tmdb.org/t/p/' + logoSize() + String(path).replace('.svg', '.png');
  }

  function logoTone(src, path, done) {
    if (!src) return done('ok');
    var box = cached(LOGO_TONE_KEY, 500, {});
    if (box && typeof box[src] === 'string') return done(box[src]);
    if (LOGO_BLIND[src]) return done('blind');

    var urls = [src];
    var direct = logoDirect(path);
    if (direct && urls.indexOf(direct) === -1) urls.push(direct);

    var at = 0;
    var step = function () {
      if (at >= urls.length) {
        LOGO_BLIND[src] = true;
        return done('blind');
      }
      var url = urls[at++];
      var probe;
      try { probe = new Image(); } catch (e) { return done('blind'); }
      probe.crossOrigin = 'anonymous';
      probe.onload = function () {
        var tone = '';
        try { tone = logoMeasure(probe); } catch (e) { tone = ''; }
        if (tone !== 'invert' && tone !== 'glow' && tone !== 'ok') return step();
        var now = cached(LOGO_TONE_KEY, 500, {});
        if (now && typeof now === 'object') {
          now[src] = tone;
          save(LOGO_TONE_KEY, now);
        }
        done(tone);
      };
      probe.onerror = step;
      probe.src = url;
    };
    step();
  }

  function logoKey(target) {
    var card = target || movie;
    return 'detail2:'+tmdbKind(card)+':'+((card && card.id) || 0) + ':' + logoLang();
  }

  function logoWarm(path) {
    var src = logoUrl(path);
    if (!src || LOGO_WARM[src]) return src;
    try {
      var probe = new Image();
      probe.src = src;
      LOGO_WARM[src] = probe;
    } catch (e) {}
    return src;
  }

  function logoEntry(key) {
    var box = cached(LOGO_CACHE_KEY, 500, {});
    var mine = box && box[key];
    if (typeof mine === 'string') return mine ? { p: mine, t: 0 } : null;
    if (mine && typeof mine === 'object' && typeof mine.p === 'string') return mine;
    var old = cached('nova_plus_logo_cache', 500, {});
    var was = old && old[key];
    return typeof was === 'string' && was ? { p: was, t: 0 } : null;
  }

  function logoFresh(entry) {
    if (!entry) return false;
    if (entry.p) return true;
    return Date.now() - (entry.t || 0) < LOGO_RETRY;
  }

  function logoRemember(key, path, answered) {
    if (path) LOGO_MEM[key] = path;
    else if (answered) LOGO_MEM[key] = '';
    else delete LOGO_MEM[key];
    if (!path && !answered) return;
    var box = cached(LOGO_CACHE_KEY, 500, {});
    if (box && typeof box === 'object') {
      box[key] = { p: path || '', t: Date.now() };
      save(LOGO_CACHE_KEY, box);
    }
  }

  function logoPeek(target) {
    if (!logoOn()) return '';
    var key = logoKey(target);
    if (typeof LOGO_MEM[key] === 'string') return LOGO_MEM[key];
    var entry = logoEntry(key);
    if (!logoFresh(entry)) return '';
    LOGO_MEM[key] = entry.p;
    if (entry.p) logoWarm(entry.p);
    return entry.p;
  }

  function logoLoad(done) {
    return logoFetch(movie, done);
  }

  var logoPending = {};
  function logoFetch(target, done) {
    var card=target || movie,id=tmdbId(card);
    if(!logoOn() || !card || !id)return done('');
    var key=logoKey(card),entry=logoEntry(key);
    if(typeof LOGO_MEM[key]==='string')return done(LOGO_MEM[key]);
    if(logoFresh(entry)){LOGO_MEM[key]=entry.p;if(entry.p)logoWarm(entry.p);return done(entry.p || '');}
    if(logoPending[key]){logoPending[key].push(done);return;}
    var api;try{api=Lampa.Api.sources.tmdb;}catch(error){}
    if(!api || typeof api.get!=='function')return done('');
    var callbacks=logoPending[key]=[done],settled=false,timer=setTimeout(function(){finish(null);},8000);
    function finish(answer){
      if(settled)return;settled=true;clearTimeout(timer);delete logoPending[key];
      var valid=answer && Array.isArray(answer.logos),path=valid ? logoPick(answer.logos) : '';
      logoRemember(key,path,!!valid);if(path)logoWarm(path);
      callbacks.forEach(function(callback){try{callback(path || '');}catch(error){}});
    }
    try{api.get(tmdbKind(card)+'/'+id+'/images',{include_image_language:logoLang()+',en,null'},finish,function(){finish(null);});}catch(error){finish(null);}
  }

  function numId(value) {
    if (typeof value === 'number') return value > 0 ? value : 0;
    if (typeof value === 'string' && /^\d+$/.test(value)) return parseInt(value, 10) || 0;
    return 0;
  }

  function tmdbId(target) {
    var card = target || movie;
    if (!card) return 0;
    var source = String(card.source || 'tmdb').toLowerCase();
    var own = (source === 'cub' || source === 'tmdb') ? card.id : 0;
    return numId(own) || numId(card.tmdb_id) || 0;
  }

  function tmdbKind(target) {
    var card = target || movie;
    if (!card) return 'movie';
    if(window.LampaView?.watchKind)return window.LampaView.watchKind(card);
    var kind = String(card.media_type || card.type || '').toLowerCase();
    if (kind === 'tv' || kind === 'movie') return kind;
    if (card.number_of_seasons || card.number_of_episodes || card.seasons ||
        card.first_air_date || card.last_air_date ||
        card.name || card.original_name) return 'tv';
    return 'movie';
  }

  function seasonPlanned(season, done) {
    var id = tmdbId();
    if (!id || !season) return done(0);

    if(alternateSeasons() && typeof wideBook==='function' && wideMeta())return wideBook(season,function(book){done(book?Object.keys(book).length:0);},true);
    var known=movie && Array.isArray(movie.seasons) && movie.seasons.filter(function(row){return Number(row.season_number)===Number(season);})[0];
    if(known && Number(known.episode_count)>0)return done(Number(known.episode_count));
    if(typeof wideBook==='function' && wideMeta())return wideBook(season,function(book){done(book?Object.keys(book).length:0);},true);
    var key = id + ':' + season;
    var box = cached('nova_plus_season_cache', 300, {});
    if (typeof box[key] === 'number') return done(box[key]);

    var api = null;
    try { api = Lampa.Api.sources.tmdb; } catch (e) { api = null; }
    if (!api || typeof api.get !== 'function') return done(0);

    var keep = function (count) {
      var now = cached('nova_plus_season_cache', 300, {});
      if (now && typeof now === 'object') {
        now[key] = count || 0;
        save('nova_plus_season_cache', now);
      }
      done(count || 0);
    };

    try {
      api.get('tv/' + id + '/season/' + season, {}, function (data) {
        keep((data && data.episodes && data.episodes.length) || 0);
      }, function () {
        done(0);
      });
    } catch (e) {
      done(0);
    }
  }

  function logoSlot() {
    if (!ui.hero) return null;
    var slot = ui.hero.find('.nova-hero__title');
    if (slot.length) return slot;
    slot = ui.hero.find('.nova-hero__mark');
    return slot.length ? slot : null;
  }

  function logoDraw(box, path, name, original) {
    if (!box) return;
    var src = original || logoUrl(path);
    if (!src) return box.removeClass('nova-hero__title--logo').text(name);

    var picture = $('<img alt="">');
    picture.on('error', function () {
      box.removeClass('nova-hero__title--logo').text(name);
    });
    picture.attr('src', src);
    box.addClass('nova-hero__title--logo').empty().append(picture);
    if(tmdbKind(movie)==='tv')return;
    logoTone(src, path, function (tone) {
      if (!picture.parent().length) return;
      if (tone === 'invert') picture.addClass('nova-logo--invert');
      else if (tone === 'glow') picture.addClass('nova-logo--glow');
      else if (tone === 'blind') picture.addClass('nova-logo--edge');
    });
  }

  function heroLogo() {
    var slot = logoSlot();
    if (!slot) return;

    var name = movie.title || movie.name || '';
    if (!logoOn()) return slot.removeClass('nova-hero__title--logo').text(name);

    const selected=window.LampaView?.detailLogo;
    var titleId=Number(movie.id);
    if((!selected || selected.id!==Number(movie.id) || selected.kind!==tmdbKind(movie) || !selected.path || selected.language!==String(Lampa.Storage.get('language','ru') || 'ru').slice(0,2)) &&
       window.LampaView?.loadLocalizedAnimeLogo?.(movie,function(path){
         if(ui.hero && movie && Number(movie.id)===titleId)logoDraw(logoSlot(),path || window.LampaView?.pickTitleLogo?.(movie.images?.logos) || logoPeek(movie),name);
       }))return;
    var ready=selected && selected.id===Number(movie.id) && selected.kind===tmdbKind(movie) && selected.language===String(Lampa.Storage.get('language','ru') || 'ru').slice(0,2)?selected.path:
      window.LampaView?.pickTitleLogo?.(movie.images?.logos) || logoPeek(movie);
    if (ready) return logoDraw(slot, ready, name, selected && selected.path===ready && selected.id===Number(movie.id) && selected.kind===tmdbKind(movie)?selected.url:null);

    var want = movie.id;
    logoFetch(movie, function (path) {
      if (!ui.hero || !movie || movie.id !== want) return;
      logoDraw(logoSlot(), path, name);
    });
  }

  function heroVoice() {
    if (!ui.hero) return;
    var box = ui.hero.find('.nova-hero__voice');
    if (!box.length) return;
    var voice = tmdbKind(movie) !== 'tv' && wideOn() && !ui.hero.hasClass('nova-hero--compact') && groups.voice ? groups.voice.subtitle : '';
    if (voice) box.text(voice).show();
    else box.text('').hide();
  }

  function heroMetadata(target) {
    var meta = ui.hero.find('.nova-hero__meta').empty();
    var view = window.LampaView || {};
    var paint=view.paintBannerFields;
    var year = view.bannerYear ? view.bannerYear(movie) : String(movie.release_date || movie.first_air_date || '').slice(0, 4);
    var countries = '';
    try { if (window.LampaView.bannerCountries) countries = window.LampaView.bannerCountries(movie); } catch (e) {}
    if(paint && meta.length)paint(meta[0],[countries,year]);
    else meta.text([countries,year].filter(Boolean).join(' · '));
    var arc=currentContinuation() || wideAnimeCurrent();
    var season=tmdbKind(movie)==='tv' && !wideAnimePending()?(arc?arc.number:seasonNumber()):null;
    var body=ui.hero.find('.nova-hero__body')[0];
    var named=!arc && selectedProviderSeason()?.seasonKnown===false;
    if(body && view.paintWatchCorners && tmdbKind(movie)==='tv'){
      view.paintWatchCorners(body,movie,season==null?null:named?selectedProviderSeason().title:seasonTitle(season));
      $(body).children('.pt-watch-corners').children('.card__vote').addClass('pt-collection-pill');
      var heading=ui.hero_box.find('.pt-season-heading');
      if(heading.length && season!=null)heading.empty().append($(body).find('.pt-watch-season').removeClass('card__vote pt-collection-pill'));
    }
    if(season!=null && !named){
      var badge=ui.hero_box.find('.pt-watch-season'),api=view.episodeMetadata,alternate=!arc && alternateSeasons();
      var name=arc?.name || (!alternate && api?.seasonName?.(movie,displaySeason(season)));
      function showSeasonName(value){
        if(value && !/^(?:mini[ -]?series|limited series|мини[ -]?сериал)$/i.test(value.trim()) && value!==badge.text())$('<span class="card__vote nova-hero__season-name pt-collection-pill"></span>').text(value).insertAfter(badge);
      }
      showSeasonName(name);
      if(alternate){
        var context=wideMetadataContext(),owner=movie;
        wideBook(season,function(book,grouped){
          if(!grouped || !book || movie!==owner || wideMetadataContext()!==context || !badge[0]?.isConnected)return;
          var rows=Object.values(book),mapped=rows[0]?.lampa_season_name;
          if(mapped===undefined && rows.length && rows.every(function(row){return row.season_number===rows[0].season_number;}))
            mapped=api?.seasonName?.(movie,rows[0].season_number);
          if(mapped)showSeasonName(api?.seasonName?.({seasons:[{season_number:season,name:mapped}]},season,movie) || mapped);
        });
      }
    }
    var movieQuality=!season && tmdbKind(movie)==='movie' && target && shortQuality(target.quality);
    var top=ui.hero.children('.pt-watch-banner-top');
    top.children('.pt-watch-film-quality').remove();
    if(movieQuality)top.append($('<span class="card__vote pt-watch-film-quality nova-hero__quality pt-collection-pill" data-quality-level="video"></span>').text(movieQuality));
  }

  function heroProgress(target,seasonScope) {
    if (!ui.hero) return;
    var controls=ui.hero_box.children('.pt-season-controls');
    var holder=controls.length?controls:ui.hero;
    var progress=holder.find('.nova-hero__progress');
    var film=tmdbKind(movie)==='movie';
    var seasonal=seasonScope?seasonProgress(seasonScope):null;
    var percent=Math.min(100,seasonal?seasonal.percent:percentOf(target));
    var seasonReadout=holder.children('.pt-watch-season-readout');
    if(seasonal?.full){
      if(!seasonReadout.length)seasonReadout=$('<div class="pt-watch-season-readout"><span class="pt-collection-pill"></span></div>').insertBefore(progress);
      seasonReadout.children('span').text(lampaViewText('Просмотрено {0} из {1}',[seasonal.seen,seasonal.full])).attr('aria-label',
        lampaViewText('Просмотрено серий: {0} из {1}',[seasonal.seen,seasonal.full]));
    }else seasonReadout.remove();
    var status='';
    var view=window.LampaView;
    if(film && view?.movieBannerReadout){
      var saved=progressReader()(0,0,target?.hash);
      var checkpoint=filmCheckpoint(target);
      var time=checkpoint?.time || saved.time || target?.position || 0;
      var duration=checkpoint?.duration || saved.duration || Math.max(0,Number(movie.runtime) || 0)*60;
      var recorded=saved.found?saved.percent:percent;
      var favorite=Lampa.Account?.Permit?.sync?Lampa.Favorite?.cloud?.(movie):Lampa.Favorite?.check?.(movie);
      var viewed=favorite?.viewed || isSeen(target) || recorded>=SEEN_PERCENT;
      var state=view.movieBannerReadout(movie,{time:time,duration:duration,percent:recorded,viewed:viewed});
      percent=state.amount;
      if(viewed && !time)status=lampaViewText('Просмотрено');
      var body=ui.hero.find('.nova-hero__body')[0];
      if(body){
        view.paintWatchCorners(body,movie,null,state.clock);
        $(body).children('.pt-watch-corners').children('.card__vote').addClass('pt-collection-pill');
      }
      if(centeredWatchLayout()){
        var readout=ui.hero.children('.pt-movie-watch__readout');
        if(!readout.length)readout=$('<div class="pt-movie-watch__readout"></div>').insertBefore(progress);
        readout.empty();
        if(state.label)readout.append(view.moviePercentBadge(state.label));
        readout.toggle(!!readout.children().length);
      }
    }
    var arc=seasonScope?.group,selected=seasonal && selectedProviderSeason();
    var scope=seasonal?(!arc && selected?.seasonKnown===false?selected.title:seasonTitle(arc?.number ?? seasonNumber())):
      episodeSuffix(target).slice(3) || lampaViewText('Видео');
    progress.attr('data-progress-scope',film?'movie':seasonal?'season':'episode').attr('aria-label',scope+': '+(status || Math.round(percent*100)/100+'%'));
    if(film || seasonal || percent>0){
      if(!progress.children().length)progress.append('<div class="time-line"><div></div></div>');
      var meter=progress.show().find('.time-line>div')[0],width=percent+'%';
      if(meter && meter.style.width!==width)meter.style.width=width;
    }
    else progress.hide();
  }

  function heroStatic(withArt,seasonScope) {
    if (!ui.hero) return;

    if (withArt) heroMetadata(null);

    var hint = [];
    var source = splitSourceName(sourceTitle()).name;
    if (source && tmdbKind(movie) !== 'tv') hint.push(source);
    var voice = groups.voice ? groups.voice.subtitle : '';
    if (voice && !wideOn()) hint.push(voice);
    ui.hero.find('.nova-hero__hint').text(hint.join(' \u00b7 '));
    heroVoice();

    heroProgress(null,seasonScope);
    wideHeroTune();
  }

  function filmCheckpoint(target){
    if(!movieWatchLayout() || !target || target.folder || target.soon || target.unassigned ||
       !window.LampaView?.sync?.resumeFilm)return null;
    var file=target.origin.data('nova-native-actions')?.element;
    var hash=file?.timeline?.hash || target.hash;
    if(!hash)return null;
    var record=progressReader()(0,0,hash);
    if(record.manual)return null;
    if(String(record.hash)!==String(hash))record=Lampa.Timeline?.view?.(hash);
    var time=Number(record?.time),duration=Number(record?.duration);
    if(!(Number.isFinite(time) && Number.isFinite(duration) && time>0 && duration>time))return null;
    var percent=time/duration*100;
    return percent<SEEN_PERCENT?{hash:hash,time:time,duration:duration,percent:percent}:null;
  }

  function updateHeroAction(button, target, complete) {
    var checkpoint=filmCheckpoint(target),started=serial?isStarted(target):!!checkpoint,suffix=episodeSuffix(target);
    var shortLabel=watchLabel(started,target);
    var centered=centeredWatchLayout();
    var caption=centered && !complete && (serial || started)?
      (started?lampaViewText('Продолжить просмотр'):text('nova_watch','nova_plus_watch'))+suffix:'';
    var replay=complete?lampaViewText('Смотреть заново'):'';
    var label = replay || caption || shortLabel + suffix;
    var position=checkpoint?.time || target.position;
    if (!replay && started && position > 0) {
      var seconds = Math.floor(position);
      var minutes = Math.floor(seconds / 60);
      var hours = Math.floor(minutes / 60);
      label += ' · ' + (hours ? hours + ':' + ('0' + minutes % 60).slice(-2) : minutes) + ':' + ('0' + seconds % 60).slice(-2);
    }
    button.toggleClass('nova-btn--movie', !serial).toggleClass('pt-film-play',centered).toggleClass('pt-series-play--replay',!!complete);
    if(centered){
      button.attr({role:'button',tabindex:'0'});
      if(replay)button.attr('title',replay);
      else button.removeAttr('title');
      button.data('nova-play-target',target).data('nova-play-replay',!!complete);
      button.data('nova-resume-film',checkpoint);
      button.find('svg').attr('aria-hidden','true');
      button.find('.nova-btn__label').attr('aria-hidden','true');
      var copy=button.children('.pt-series-play-label');
      if(caption && !button.closest('.pt-season-controls').length){
        if(!copy.length)copy=$('<span class="pt-series-play-label" aria-hidden="true"></span>').appendTo(button);
        copy.text(caption);
      }else copy.remove();
      var status=button.parent().children('.pt-series-play-status');
      if(complete){
        if(!status.length)status=$('<span class="pt-series-play-status"></span>').insertAfter(button);
        status.text(lampaViewText(complete));
      }else status.remove();
    }
    const seriesPanel=button.closest('.pt-season-controls');
    button.toggleClass('pt-series-resume',!!seriesPanel.length);
    if(seriesPanel.length){
      button.children('.pt-series-play-label').remove();
      button.parent().children('.pt-series-play-status').remove();
      var callToAction=replay || (button.data('nova-waiting') || window.LampaView?.hasViewingHistory?.(movie)?lampaViewText('Продолжить'):lampaViewText('Смотреть'));
      var seasonText=seriesPanel.find('.pt-watch-season').first().text();
      label=(replay || lampaViewText('Продолжить просмотр'))+' · '+seasonText+suffix+(started && !replay && position>0?' · '+label.split(' · ').pop():'');
      var display=button.children('.pt-resume-copy');
      if(!display.length)display=$('<span class="pt-resume-copy"></span>').appendTo(button);
      display.text(callToAction);
      if(button.data('nova-waiting'))label=callToAction;
    }else button.children('.pt-resume-copy').remove();
    if (button.attr('aria-label') !== label) {
      button.find('.nova-btn__label').text(label);
      button.attr('aria-label', label);
    }
  }

  function centeredWatchLayout(){
    return !!(movie && wideOn() && window.LampaView);
  }

  function movieWatchLayout(){
    return centeredWatchLayout() && tmdbKind(movie)==='movie';
  }

  function movieWatchBlock(target,button){
    var block=ui.movieWatch;
    if(!movieWatchLayout()){
      if(ui.movieWatchStatus)ui.movieWatchStatus.remove();
      ui.movieWatchStatus=null;
      ui.root.removeClass('pt-movie-watch');
    }else{
      ui.root.addClass('pt-movie-watch');
      if(!ui.movieWatchStatus || ui.movieWatchStatus[0].parentNode!==ui.root[0]){
        ui.movieWatchStatus=$('<div class="pt-movie-watch__status"></div>').insertAfter(ui.hero_box);
      }
    }
    var controls=ui.hero_box.children('.pt-season-controls');
    if(centeredWatchLayout() && tmdbKind(movie)==='tv'){
      if(!controls.length){
        controls=$('<section class="pt-season-controls"><div class="pt-season-heading"></div></section>').insertAfter(ui.hero);
        controls.append(ui.hero.children('.nova-hero__progress'));
      }
      var arc=currentContinuation() || wideAnimeCurrent(),option=selectedProviderSeason();
      var label=!arc && option?.seasonKnown===false?option.title:seasonTitle(arc?.number ?? seasonNumber());
      controls.find('.pt-season-heading').text(label);
    }else if(controls.length){
      if(block)block.detach();
      ui.hero.append(controls.children('.nova-hero__progress'));controls.remove();controls=null;
    }
    if(!centeredWatchLayout() || !target){if(block)block.detach();return;}
    if(!block)block=ui.movieWatch=$('<div class="pt-movie-watch__block pt-movie-watch__block--play"><div class="pt-movie-watch__action"></div></div>');
    if(controls?.length){if(block[0].parentNode!==controls[0])controls.append(block);}
    else if(block[0].parentNode!==ui.hero[0])ui.hero.prepend(block);
    if(button[0].parentNode!==block[0].firstChild)block.find('.pt-movie-watch__action').append(button);
    if(ui.movieWatchStatus)ui.movieWatchStatus.empty();
  }

  function buildHero() {
    ui.root.toggleClass('pt-series-watch',!!(movie && tmdbKind(movie)==='tv' && wideOn() && window.LampaView));
    if(centeredWatchLayout()){
      var first=ui.sourceMatches?.[0].parentNode===ui.root[0]?ui.sourceMatches:ui.hero_box;
      if(first.prev()[0]!==ui.rows[0])ui.rows.insertBefore(first);
    }
    if (!heroEnabled()) {
      ui.hero_box.empty();
      ui.hero = null;
      ui.hero_kind = '';
      return null;
    }

    var seasonScope=!nav && serial && centeredWatchLayout()?heroSeason():null;
    var action=nav?{target:null}:seasonScope?seriesHeroAction(seasonScope):{target:pickResume(items)};
    var target=action.target;
    var button = playButton();
    var kind = target ? 'full' : 'static';
    var withArt = artEnabled();

    if (ui.hero && ui.hero_kind !== kind) {
      button.detach();
      ui.hero_box.empty();
      ui.hero = null;
    }

    if (!ui.hero) {
      ui.hero_kind = kind;
      ui.hero = $('<div class="nova-hero pt-watch-hero">' +
        (withArt ? '<div class="nova-hero__bg"><img alt="" fetchpriority="high" decoding="async"></div><div class="nova-hero__shade"></div>' : '') +
        (withArt ? '<div class="pt-watch-banner-top"><div class="nova-hero__meta"></div></div>' : '') +
        '<div class="nova-hero__voice" style="display:none"></div>' +
        '<div class="nova-hero__body">' +
        (withArt ? '<div class="nova-hero__title"></div>' : '') +
        '<div class="nova-hero__actions">' +
        (withArt ? '' : '<div class="nova-hero__mark"></div>') +
        '<div class="nova-hero__hint"></div></div>' +
        '</div>' +
        '<div class="nova-hero__progress" style="display:none"></div>' +
        '</div>');

      if(centeredWatchLayout()){
        var hero=ui.hero[0],finger=null;
        function stop(){finger=null;movieTouchHold=false;}
        hero.addEventListener('click',function(event){
          if(!ui.play?.[0]?.isConnected || ui.play.data('nova-play-replay') || event.target.closest('.selector,button,a'))return;
          ui.play.trigger('hover:enter');
        });
        hero.addEventListener('contextmenu',function(event){
          if(!ui.play?.[0]?.isConnected || event.target.closest('.selector,button,a'))return;
          event.preventDefault();if(!movieTouchHold)movieBannerContext();
        });
        hero.addEventListener('pointerdown',function(event){
          if(!ui.play?.[0]?.isConnected || event.pointerType!=='touch' || event.target.closest('.selector:not(.pt-film-play),button,a'))return;
          finger={x:event.clientX,y:event.clientY,id:event.pointerId,start:Date.now()};movieTouchHold=true;
        },{passive:true});
        hero.addEventListener('pointermove',function(event){
          if(finger && finger.id===event.pointerId && Math.hypot(event.clientX-finger.x,event.clientY-finger.y)>9)stop();
        },{passive:true});
        hero.addEventListener('pointerup',function(event){
          var long=finger && event.pointerId===finger.id && Date.now()-finger.start>=650;
          stop();
          if(long){movieContextUntil=Date.now()+650;setTimeout(movieBannerContext,60);}
        },{passive:true});
        ['pointercancel','pointerleave'].forEach(function(name){hero.addEventListener(name,stop,{passive:true});});
      }

      if (!withArt) ui.hero.addClass('nova-hero--compact');

      if (withArt) {
        ui.hero.find('.nova-hero__title').text(movie.title || movie.name || '');
      }

      heroLogo();

      if (withArt) heroArtDraw(ui.hero);

      ui.hero_box.empty().append(ui.hero);
    }

    ui.hero.toggleClass('pt-series-watch-hero',tmdbKind(movie)==='tv');
    movieWatchBlock(target,button);

    if (!target) {
      button.detach();
      button.removeData('nova-play-target nova-play-replay nova-resume-film');
      heroStatic(withArt,seasonScope);
      return null;
    }

    if(!centeredWatchLayout())ui.hero.find('.nova-hero__actions').prepend(button);

    if(withArt){
      heroMetadata(target);
      var api=window.LampaView,owner=ui.hero[0],card=movie;
      if(api?.fetchBannerCountries && !owner.novaCountriesRequested){
        owner.novaCountriesRequested=true;
        var alive=function(){return ui.hero?.[0]===owner && owner.isConnected && movie===card;};
        api.fetchBannerCountries(card,function(enriched){if(enriched && alive())heroMetadata(nav?null:pickResume(items));},alive);
      }
    }
    button.data('nova-waiting',!!action.waiting);
    updateHeroAction(button, target,action.complete);

    var hint = [];
    var source = splitSourceName(sourceTitle()).name;
    if (source && !wideOn()) hint.push(source);
    var voice = groups.voice ? groups.voice.subtitle : '';
    if (voice && !wideOn()) hint.push(voice);
    ui.hero.find('.nova-hero__hint').text(hint.join(' \u00b7 '));
    heroVoice();

    wideHeroTune();

    heroProgress(target,seasonScope);

    return button;
  }

  function uiToggle(key) {
    if(key==='source' && wideOn())return sourceMenu();
    var opening = ui_open !== key;
    lockRelease();
    ui_open = opening ? key : '';
    ui_focus = key;

    if (opening) {
      if (key === 'source') {
        var list = sourceList();
        var pick = list[0];
        list.forEach(function (item) {
          if (item.selected) pick = item;
        });
        if (pick) ui_focus = focusKey(pick);
      } else if (key === 'season') ui_focus = 'season:' + selectedIndex(groups.season);
      else if (key === 'voice') ui_focus = 'voice:' + selectedIndex(groups.voice);
    }

    buildRows();
    try { voiceSchedule(); } catch (e) {}

    if (opening) {
      var entry = dropEntry();
      var seat = entry ? $(entry).attr('data-nova-focus') : '';
      if (seat) ui_focus = seat;
    }

    if (opening && key === 'source') probeRun();
    else probeStop();

    lockFocus(ui_focus, opening ? 0 : 900);

    restoreFocus(false);
    contentEnable();
    if (opening) dropShowSoon();
  }

  function selectedIndex(group) {
    if (!group || !group.items) return 0;
    for (var i = 0; i < group.items.length; i++) {
      if (group.items[i].selected) return typeof group.items[i].index === 'number' ? group.items[i].index : i;
    }
    return 0;
  }

  function chip(key, value, extra) {
    var box = $('<div class="nova-chip selector"></div>');
    box.attr('data-nova-focus', key);
    if (/^(?:anime-)?season:\d+$/.test(key)) box.attr({role:'button','aria-pressed':String(!!(extra && extra.active))});
    var glyph=extra && extra.icon || (key==='source'?ICON.source:key==='voice' || key==='movievoice'?ICON.voice:'');
    if(glyph)box.append($(glyph).addClass('nova-chip__glyph'));
    if (key !== 'source' && extra && extra.badge) box.append($('<span class="nova-chip__badge"></span>').text(extra.badge));
    box.append($('<span class="nova-chip__label"></span>').text(value || ''));
    if (!(extra && extra.plain)) box.append(ICON.chevron);
    if (extra && extra.active) box.addClass('nova-chip--active');
    if (extra && extra.empty) box.addClass('nova-chip--empty');
    if (extra && extra.dot) box.append('<span class="nova-chip__dot"></span>');
    return box;
  }

  function markSourceBusy(item) {
    if (!ui.rows) return;
    try {
      var box = ui.rows.find('[data-nova-focus="source"]').first();
      if (!box.length) return;
      var parts = splitSourceName(item.title || '');
      box.addClass('nova-chip--busy');
      box.find('.nova-chip__label').text(parts.name || item.title || '');
    } catch (e) {}
  }

  function chooseSource(item, automatic) {
    if(sourceDisabled(item))return;
    var owner=componentNow();
    if(owner)owner.lampaViewManualSource=!automatic;
    if (wideOn()) return wideChooseSource(item, focusKey(item));
    if (!filter || typeof filter.onSelect !== 'function') return;
    var host_filter = filter;
    ui_open = '';
    note_sig = '';
    buildRows();
    markSourceBusy(item);
    if (ui.list) listHold().empty().append(skeleton(4));
    refreshCollection();
    focusChip('source');
    switchStart('source');
    inplaceStart();
    hopReset();
    probeStop();probe_done_for=0;
    voiceStop();
    hop.tried[item.source || item.title] = true;
    keepAlive(function () {
      host_filter.onSelect('sort', item);
    });
  }

  function voicePrefs(){return window.LampaView?.watchHistory?.voices;}
  var voiceAttempt=new WeakMap();
  function rememberVoice(item){
    if(item?.title && movie?.id)voicePrefs()?.choose(movie,item.title);
  }
  function restoreVoice(){
    var prefs=voicePrefs(),wanted=prefs?.get(movie),group=groups.voice;
    if(!wanted || !group || !filter || typeof filter.onSelect!=='function'){
      if(filter)voiceAttempt.delete(filter);
      return;
    }
    var matches=group.items.filter(function(item){return prefs.matches(item.title,wanted);});
    if(matches.length!==1){voiceAttempt.delete(filter);return;}
    var item=matches[0];
    if(item.selected){voiceAttempt.delete(filter);return;}
    var source=currentSourceKey(),season=seasonNumber();
    var stamp=[movie.id,source,season,wanted,item.index].join('|');
    if(voiceAttempt.get(filter)===stamp)return;
    voiceAttempt.set(filter,stamp);
    var target=filter,owner=componentNow(),card=movie;
    setTimeout(function(){
      if(target!==filter || componentNow()!==owner || movie!==card || prefs.get(card)!==wanted ||
         voiceAttempt.get(target)!==stamp || !scope() || source!==currentSourceKey() || season!==seasonNumber())return;
      var current=readGroups(target).voice?.items.find(function(v){return v.index===item.index && prefs.matches(v.title,wanted);});
      if(!current || current.selected)return;
      var select=function(){if(componentNow()===owner && prefs.get(card)===wanted)keepAlive(function(){
       target.onSelect('filter',{stype:'voice'},{index:current.index});
      });};
      if(owner?.lampaViewSelect)owner.lampaViewSelect(select);else select();
    },0);
  }
  if(typeof document!=='undefined')document.addEventListener('minimal:voices',schedule);
  function chooseOption(group, index) {
    if (!filter || typeof filter.onSelect !== 'function') return;
    var selectedItem=group.items.filter(function(item,seat){return (typeof item.index==='number'?item.index:seat)===index;})[0],owner=componentNow();if(group.stype==='season' && owner && selectedItem)owner.lampaViewManualSeason=sourceSeason(selectedItem);
    if(group.stype==='voice')rememberVoice(selectedItem);
    var host_filter = filter;
    ui_open = '';
    buildRows();
    if (ui.list) listHold().empty().append(skeleton(4));
    refreshCollection();
    focusChip(group.stype);
    switchStart(group.stype);
    voiceStop();
    var select=function(){if(componentNow()!==owner)return;keepAlive(function(){host_filter.onSelect('filter', { stype: group.stype }, { index: index });});};
    if(owner && owner.lampaViewSelect)owner.lampaViewSelect(select);else select();
  }

  function openExtra(index) {
    var entry = extras[index];
    if (!entry) return;
    if (root?.[0]?.classList.contains('pt-header-watch-controls')) {
      return entry.node.trigger('hover:enter');
    }

    var key = 'extra:' + index;
    if (ui_open === key) return uiToggle(key);

    ui_open = '';
    extra_menu = null;
    captured = null;
    switchStart(key);

    capturing = true;
    try { entry.node.trigger('hover:enter'); } catch (e) {}
    capturing = false;

    if (!captured) return;

    switchDone();
    lockRelease();

    extra_menu = { key: key, params: captured };
    captured = null;
    ui_open = key;

    var at = 0;
    (extra_menu.params.items || []).forEach(function (item, order) {
      if (item && item.selected) at = order;
    });
    ui_focus = key + ':' + at;

    buildRows();
    lockFocus(ui_focus);
    restoreFocus(false);
    contentEnable();
    dropShowSoon();
  }

  function extraRow() {
    var params = extra_menu.params || {};
    var key = extra_menu.key;
    var row = $('<div class="nova-drop"></div>');

    (params.items || []).forEach(function (item, index) {
      var box = chip(key + ':' + index, item.title || item.name || '', {
        active: !!item.selected,
        plain: true
      });
      bind(box, function () {
        if (item.selected) return uiToggle(key);
        ui_open = '';
        buildRows();
        if (ui.list) listHold().empty().append(skeleton(4));
        refreshCollection();
        focusChip(key);
        switchStart(key);
        inplaceStart();
        keepAlive(function () {
          if (typeof params.onSelect === 'function') params.onSelect(item);
        });
      });
      row.append(box);
    });

    ui.rows.append(row);
  }

  function focusChip(key) {
    var chip = ui.rows ? ui.rows.find('.nova-toolbar [data-nova-focus="' + key + '"]').first() : null;
    if (!chip || !chip.length) chip = seek(key);
    if (chip && chip.length) return focusNode(chip);
    return false;
  }

  function sourceActive(item, state) {
    // A probe of one release or an error in one dub must not hide a source
    // that discovery offers. Keep the current choice visible on error too.
    return !!item.selected || state === 'ok' || !item.ghost;
  }

  function onlineChoiceDraw(node,entry){
    node.addClass('minimal-online-option').toggleClass('minimal-online-option--selected',!!entry.selected);
    if(entry.selected && !node.find('.minimal-choice-check').length)node.append('<svg class="minimal-choice-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>');
  }
  function sourceIndicator(node,state){
    if(!node || !node.length)return;
    var value=state || 'unknown',marker=node.find('.nova-source-option__status');
    if(node.attr('data-nova-availability')!==value)node.attr('data-nova-availability',value);
    if(state==='ok'){
      if(!marker.length){var title=node.find(".selectbox-item__title").first();(title.length?title:node).append($('<span class="nova-source-option__status" role="img"></span>').attr({'aria-label':lampaViewText("Видео найдено"),title:lampaViewText("Видео найдено")}));}
    }else if(marker.length)marker.remove();
  }
  function refreshSourceIndicators(key,state){
    var scope=qualityScope();
    $('.selectbox--open .nova-source-option').each(function(){var node=$(this);if(node.attr('data-nova-provider')===key && node.attr('data-nova-source-scope')===scope)sourceIndicator(node,state);});
  }
  function drawSourceBadge(node,value){
    if(!value)return;
    var badge=node.find('.nova-source-option__quality');
    if(badge.length)badge.text(value);
    else node.find('.selectbox-item__title').prepend($('<span class="nova-source-option__quality"></span>').text(value));
  }
  function refreshSourceBadges(key){
    if(!Lampa.Select.opened())return;
    var scope=qualityScope(),settings=sourceSettings(),id=settings && settings.key(key),choices=sourceChoices();
    $('.selectbox--open .nova-source-option').each(function(){
      var node=$(this),provider=node.attr('data-nova-provider');
      if(node.attr('data-nova-source-scope')!==scope || provider!==key && !(id==='filmix' && settings.key(provider)===id))return;
      var entry=choices.find(function(choice){return (choice.provider.source || choice.provider.title)===provider;});
      if(entry)drawSourceBadge(node,entry.quality);
    });
  }
  function sourceMenu(){
    ui_open='';probeRun();
    var entries=sourceChoices();
    Lampa.Select.show({title:text('nova_source','nova_plus_source'),items:entries.length?entries:[{title:lampaViewText("Нет доступных источников"),noenter:true}],
      onDraw:function(node,entry){
        onlineChoiceDraw(node,entry);node.addClass('nova-source-option');if(entry.provider){node.attr({'data-nova-provider':entry.provider.source || entry.provider.title,'data-nova-source-scope':qualityScope()});sourceIndicator(node,entry.state);}
        drawSourceBadge(node,entry.quality);
      },
       onSelect:function(entry){if(!entry.provider || sourceDisabled(entry.provider))return;Lampa.Select.hide();contentEnable();if(entry.provider.selected){ui_focus='source';restoreFocus(false);}else chooseSource(entry.provider);},
      onBack:function(){Lampa.Select.hide();ui_focus='source';contentEnable();restoreFocus(false);}});
  }

  function sourceRow() {
    var row = $('<div class="nova-drop"></div>');

    sourceChoices().forEach(function (entry) {
      var item=entry.provider;
      var key = item.source || item.title;
      var state = entry.state || (item.ghost ? 'empty' : '');
      var box = chip(focusKey(item), entry.title, {
        badge: entry.quality,
        active: !!item.selected,
        empty: probeShow() && state === 'empty',
        dot: probeShow() && state === 'ok',
        plain: true
      });
      box.attr('data-nova-src', key);
      if (probe_busy && probe_queue[key] && !state && !item.selected) box.addClass('nova-chip--checking');
      bind(box, function () {
        if (item.selected) return uiToggle('source');
        chooseSource(item);
      });
      row.append(box);
    });

    ui.rows.append(row);
  }

  function optionRow(group) {
    var choices=group.items;
    if (group.stype === 'voice') {
      choices=group.items.slice().sort(function (a, b) {
        return (voiceRank(a.title) - voiceRank(b.title)) || (group.items.indexOf(a) - group.items.indexOf(b));
      });
    }
    choices=aniNetChoices(group.stype,choices,function(item){return displaySeason(sourceSeason(item));});
    var ranking=group.stype==='voice'?aniNetVoices(choices):{items:choices};

    var plain_season = group.stype === 'season' && !serial;

    var row = $('<div class="nova-drop"></div>');
    ranking.items.forEach(function (item) {
      var index=typeof item.index==='number'?item.index:group.items.indexOf(item);
      var box = chip(group.stype + ':' + index,
        plain_season ? partTitle(item.title) : item.title, {
        active: !!item.selected,
        plain: true
      });
      var percent=ranking.percent && ranking.percent.get(item);
      if(percent!=null)box.append(aniNetPopularity(percent));
      bind(box, function () {
        if (item.selected){if(group.stype==='voice')rememberVoice(item);return uiToggle(group.stype);}
        chooseOption(group, index);
      });
      row.append(box);
    });
    ui.rows.append(row);
  }

  var FIT_STEPS = ['nova-toolbar--tight', 'nova-toolbar--tighter', 'nova-toolbar--clip'];

  function isMobilePortrait() {
    try {
      return window.innerWidth < 600 && window.innerHeight > window.innerWidth;
    } catch (e) {
      return false;
    }
  }

  function fitToolbar(toolbar) {
    toolbar.removeClass(FIT_STEPS.join(' '));

    var node = toolbar[0];
    if (!node) return;

    var mobilePortrait = isMobilePortrait();
    var room = node.clientWidth || 0;

    if (mobilePortrait && extras.length) {
      toolbar.addClass(FIT_STEPS[0]);
      for (var j = 1; j < FIT_STEPS.length; j++) {
        if (node.scrollWidth <= node.clientWidth + 1) return;
        toolbar.addClass(FIT_STEPS[j]);
      }
      return;
    }

    if (!room) {
      if (extras.length) toolbar.addClass(FIT_STEPS[0]);
      return;
    }

    for (var i = 0; i < FIT_STEPS.length; i++) {
      if (node.scrollWidth <= node.clientWidth + 1) return;
      toolbar.addClass(FIT_STEPS[i]);
    }
  }

  function pageTitle(page) {
    var first = items[page.start] ? items[page.start].num : page.start + 1;
    var tail = items[page.end] ? items[page.end].num : page.end + 1;
    return first === tail ? String(first) : first + '\u2013' + tail;
  }

  function jumpRow() {
    var list = pages(items.length);
    var row = $('<div class="nova-drop"></div>');
    list.forEach(function (page) {
      var box = chip('jump:' + page.start, pageTitle(page), {
        active: page.start === ui_page,
        plain: true
      });
      bind(box, function () {
        showPage(page.start, page.start);
      });
      row.append(box);
    });
    ui.rows.append(row);
  }

  function buildRows() {
    if (wideOn()) return wideRows();

    var rows = ui.rows.empty();
    var toolbar = $('<div class="nova-toolbar' + (modeWide() ? ' nova-plus__bar' : '') + '"></div>');
    chip_actions = {};

    var addChip = function (key, title, value, extra) {
      if (title) toolbar.append($('<div class="nova-toolbar__label"></div>').text(title));
      var box = chip(key, value, extra);
      if (ui_open === key) box.addClass('nova-chip--active');
      chip_actions[key] = {
        enter: extra && extra.action ? extra.action : function () { uiToggle(key); },
        long: extra && extra.long ? extra.long : null
      };
      bind(box, chip_actions[key].enter, chip_actions[key].long);
      toolbar.append(box);
    };

    extras.forEach(function (entry, index) {
      var origin = entry.node;
      addChip('extra:' + index, entry.label, entry.value, {
        action: function () { openExtra(index); },
        long: function () {
          try { origin.trigger('hover:long'); } catch (e) {}
        }
      });
    });

    var addView = function () {
      if (nav || !items.length) return;
      addChip('view', '', label(viewMode() === 'list' ? 'nova_plus_view_list' : 'nova_plus_view_grid'), {
        plain: true,
        action: function () {
          save(viewKey(), viewMode() === 'list' ? 'grid' : 'list');
          lockFocus('view');
          redraw();
        }
      });
    };

    addView();

    var sort = sourceList();
    if (sort.length) {
      var parts = splitSourceName(sourceTitle());
      addChip('source', text('nova_source', 'nova_plus_source'), parts.name, {});
    }

    if (showSeasonGroup()) {
      if (serial) {
        addChip('season', groups.season.title || text('torrent_serial_season', 'nova_plus_season'),
          groups.season.subtitle || '', {});
      } else {
        addChip('season', text('nova_playlist', 'nova_plus_playlist'),
          partTitle(groups.season.subtitle), {});
      }
    }

    if (groups.voice && groups.voice.items.length > 0) {
      addChip('voice', groups.voice.title || text('torrent_parser_voice', 'nova_plus_voice'),
        groups.voice.subtitle || '', {});
    }

    if (!serial && !nav && items.length > 1) {
      var selectedMovie = pickResume(items);
      addChip('movievoice', label('nova_plus_voices'), selectedMovie ? selectedMovie.title : '', {});
    }

    rows.append(toolbar);
    fitToolbar(toolbar);

    if (ui_open === 'source') sourceRow();
    else if (ui_open === 'season' && groups.season) optionRow(groups.season);
    else if (ui_open === 'voice' && groups.voice) optionRow(groups.voice);
    else if (ui_open === 'movievoice') movieVoiceRow();
    else if (ui_open === 'jump') jumpRow();
    else if (extra_menu && ui_open === extra_menu.key) extraRow();
  }

  function focusNode(target, gentle) {
    if (!target) return false;
    var node = target instanceof jQuery ? target[0] : target;
    if (!node) return false;
    if(node.closest('.pt-header-watch-controls .nova-plus__bar')){
      node=ui.play?.[0]?.isConnected?ui.play[0]:ui.list?.find('.selector:visible')[0];
      if(!node)return false;
    }
    if (!alive(node)) return false;
    if (gentle) gentleMark();
    last = node;
    ui_focus = node.getAttribute ? (node.getAttribute('data-nova-focus') || '') : '';
    markEpisodeCurrent(node);
    scrollTo(node, gentle || chipSeat(node));
    focusing = true;
    try { Lampa.Controller.collectionFocus(node, host); } catch (e) {}
    focusing = false;
    return true;
  }

  function seek(key) {
    if (!key || !ui.root) return null;
    var found = ui.root.find('[data-nova-focus="' + key + '"]').first();
    return found.length ? found : null;
  }

  function restoreFocus(fallback) {
    if (Lampa.Select.opened && Lampa.Select.opened()) return false;
    var controller=Lampa.Controller.enabled();
    if(controller && /^(select|modal|settings)/.test(controller.name || '')) return false;
    gentleMark();
    refreshCollection();
    if (lockActive()) {
      var locked = seek(ui_lock);
      if (locked) return focusNode(locked, true);
      if (focusChip(ui_lock)) return true;
    }
    var wanted = seek(ui_focus);
    if (wanted) return focusNode(wanted, true);
    if (preselectPage(ui_focus)) return true;
    if (fallback) return focusNode(fallback, true);
    if (ui_open) {
      var seat = dropEntry();
      if (seat) return focusNode(seat, true);
    }
    var chip = ui.rows.find('.nova-chip').first();
    if (chip.length) return focusNode(chip, true);
    return false;
  }

  function keyIndex(key) {
    if (!key || String(key).indexOf('item:') !== 0) return -1;
    var index = parseInt(String(key).slice(5), 10);
    if (isNaN(index) || index < 0 || index >= items.length) return -1;
    return index;
  }

  function preselectPage(key) { return false; }

  function alive(node) {
    var elem = node instanceof jQuery ? node[0] : node;
    if (!elem) return false;
    try {
      return !!(document.body && document.body.contains(elem));
    } catch (e) {
      return false;
    }
  }

  function refreshCollection() {
    if (!host || !alive(host)) return;
    try { Lampa.Controller.collectionSet(host, false, true); } catch (e) {}
  }

  function inSkin() {
    if (!ui.root || !ui.root[0] || !alive(ui.root[0])) return false;
    if (!host || !alive(host) || !$.contains(host, ui.root[0])) return false;
    var live = activeNode();
    if (live && live !== ui.root[0] && !$.contains(live, ui.root[0])) return false;
    return true;
  }

  function toolbarFocused() {
    if (!inSkin() || !last) return false;
    return ui.rows.find('.nova-toolbar').find(last).length > 0;
  }

  function rowsFocused() {
    if (!inSkin() || !last) return false;
    return ui.rows.find(last).length > 0;
  }

  function listFocused() {
    if (!inSkin() || !last) return false;
    return ui.list.find(last).length>0 || ui.root.find('.pt-source-results,.nova-note').find(last).length>0;
  }

  function toolbarFocus() {
    if (!inSkin()) return false;
    var chip = ui.rows.find('.nova-toolbar [data-nova-focus="source"]').first();
    if (!chip.length) chip = ui.rows.find('.nova-toolbar .nova-chip').first();
    if (!chip.length) return false;
    return focusNode(chip);
  }

  function layoutReady() {
    try {
      return document.body.offsetWidth > 0 || document.body.offsetHeight > 0;
    } catch (e) {
      return false;
    }
  }

  function shown(node) {
    var elem = node instanceof jQuery ? node[0] : node;
    if (!elem) return false;
    try {
      if (!$.contains(document.body, elem)) return false;
      if (!layoutReady()) return true;
      if (elem.offsetWidth <= 0 && elem.offsetHeight <= 0) return false;
      return elem.offsetParent !== null;
    } catch (e) {
      return true;
    }
  }

  function resumeTarget() {
    var resume = pickResume(items);
    if (!resume) return null;
    if (resume.card && resume.card.length && shown(resume.card)) return resume.card;
    if (preselectPage('item:' + resume.index)) return true;
    return null;
  }

  function keepFocus() {
    // Native select/modal controllers own focus until their window closes.
    if (Lampa.Select.opened && Lampa.Select.opened()) return false;
    var controller = Lampa.Controller.enabled();
    if (controller && /^(select|modal|settings)$/.test(controller.name)) return false;
    if (!inSkin()) return false;
    refreshCollection();
    var wanted = lockActive() ? seek(ui_lock) : null;
    if (!wanted) wanted = seek(ui_focus);
    if (wanted && !shown(wanted)) wanted = null;
    if (!wanted && last && $.contains(ui.root[0], last) && shown(last)) wanted = $(last);
    if (!wanted && preselectPage(ui_focus)) return true;
    if ((!wanted || !wanted.length) && ui_open) {
      var entry = dropEntry();
      if (entry) wanted = $(entry);
    }
    if (!wanted || !wanted.length) {
      if (ui.play && ui.play.length && ui.play.parent().length && shown(ui.play)) wanted = ui.play;
      else {
        var fallback = resumeTarget();
        if (fallback === true) return true;
        wanted = fallback || ui.list.find('.nova-card.selector').first();
      }
    }
    if (!wanted || !wanted.length) return false;
    if (!$.contains(ui.root[0], wanted[0])) return false;
    return focusNode(wanted);
  }

  function dropFocused() {
    if (wideOn()) return rowsFocused();
    if (!inSkin() || !last) return false;
    var row = ui.rows.find('.nova-drop');
    return !!(row.length && row.find(last).length);
  }

  function dropItems() {
    if (wideOn()) return wideItems();
    if (!inSkin()) return [];
    var row = ui.rows.find('.nova-drop');
    if (!row.length) return [];
    var out = [];
    row.find('.selector').each(function () {
      if (shown(this)) out.push(this);
    });
    return out;
  }

  function rowStep(dir) {
    return wideStep(dropItems(),dir);
  }

  function dropEntry() {
    if (wideOn()) {
      var seat = wideEntry();
      if (seat) return seat;
    }
    var nodes = dropItems();
    if (!nodes.length) return null;

    var top = null;
    var i, box;
    for (i = 0; i < nodes.length; i++) {
      box = nodes[i].getBoundingClientRect();
      if (top === null || box.top < top) top = box.top;
    }

    function onTop(node) {
      var rect = node.getBoundingClientRect();
      if (!(rect.width || rect.height)) return true;
      return rect.top - top <= Math.max(6, rect.height / 2);
    }

    var active = ui.rows.find('.nova-drop .nova-chip--active')[0];
    if (active && shown(active) && onTop(active)) return active;

    for (i = 0; i < nodes.length; i++) {
      if (onTop(nodes[i])) return nodes[i];
    }
    return nodes[0];
  }

  function dropDown() {
    if (!inSkin() || !ui_open) return false;
    if (dropFocused()) {
      var below = rowStep('down');
      return below ? focusNode(below) : false;
    }
    if (!toolbarFocused()) return false;
    var entry = dropEntry();
    return entry ? focusNode(entry) : false;
  }

  function dropOwner() {
    if (!inSkin() || !ui_open) return null;
    var bar = ui.rows.find('.nova-toolbar');
    var chip = bar.find('[data-nova-focus="' + ui_open + '"]').first();
    if (!chip.length) chip = bar.find('.nova-chip--active').first();
    if (!chip.length) chip = bar.find('.nova-chip').first();
    return chip.length ? chip : null;
  }

  function heroFocused() {
    if (!inSkin() || !last) return false;
    return !!(ui.hero_box && ui.hero_box.find(last).length);
  }

  function dropUp() {
    if (!dropFocused() || !ui_open) return false;
    var above = rowStep('up');
    if (above) return focusNode(above);
    var chip = dropOwner();
    if (!chip) return false;
    return focusNode(chip);
  }

  function novaUp() {
    if (wideOn()) return wideUp();
    if (!inSkin()) return false;
    if (dropUp()) return true;
    try {
      if (window.Navigator && window.Navigator.canmove('up')) return false;
    } catch (e) {}

    if (rowsFocused()) {
      if (ui.play && ui.play.length && ui.play.parent().length) {
        lockRelease();
        return focusNode(ui.play);
      }
      return false;
    }
    if (listFocused()) {
      lockRelease();
      return toolbarFocus();
    }
    return false;
  }

  function novaDown() {
    if (wideOn()) return wideDown();
    if (!inSkin()) return false;
    if (dropDown()) return true;
    if (ui_open) {
      if (heroFocused()) {
        var owner = dropOwner();
        if (owner) return focusNode(owner);
      }
      return false;
    }
    if (!toolbarFocused() || items.length < 2) return false;
    lockRelease();
    var target = pickResume(items);
    if (target && target.card && target.card.length) return focusNode(target.card);
    return false;
  }

  function dropSide(dir) {
    var nodes = dropItems();
    if (!nodes.length || !last) return null;
    var at = -1;
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i] === last) {
        at = i;
        break;
      }
    }
    if (at === -1) return null;
    var next = dir === 'left' ? at - 1 : at + 1;
    if (next < 0 || next >= nodes.length) return null;
    return nodes[next];
  }

  function novaRight() {
    if (wideOn()) return wideSide('right');
    if (!inSkin()) return false;
    try {
      if (window.Navigator && window.Navigator.canmove('right')) return false;
    } catch (e) {}
    if (ui_open && dropFocused()) {
      var ahead = dropSide('right');
      if (ahead) return focusNode(ahead);
      return true;
    }
    return toolbarFocus();
  }

  function novaLeft() {
    if (wideOn()) return wideSide('left');
    if (!inSkin()) return false;
    try {
      if (window.Navigator && window.Navigator.canmove('left')) return false;
    } catch (e) {}
    if (!ui_open) return false;
    if (dropFocused()) {
      var back = dropSide('left');
      if (back) return focusNode(back);
      return true;
    }
    return false;
  }

  function nativeState() {
    var empty = $(host).find('.online-empty,.onl-online-empty')
      .not('.nova-plus-root .online-empty,.nova-plus-root .onl-online-empty').first();
    var owner=componentNow(),rows=owner?.lampaViewSourceChoices;
    if(rows?.length)return {kind:'matches',node:empty,owner:owner,rows:rows};
    if(owner?.lampaViewSourceNoMatches)return {kind:'note',node:empty,noMatches:true};
    if (!empty.length) return null;
    if (empty.find('.broadcast__scan').length &&
      !empty.find('.online-empty__title,.onl-online-empty__title').length) {
      return { kind: 'loading', node: empty };
    }
      return { kind: 'note', node: empty, fallbackRows:owner?.lampaViewFailedFolders };
  }

  var KNOWN_KEY = 'nova_plus_components';

  function knownList() {
    var box = get(KNOWN_KEY, []);
    return Object.prototype.toString.call(box) === '[object Array]' ? box : [];
  }

  function knownRemember() {
    var name = '';
    try {
      var current = Lampa.Activity.active();
      name = String((current && current.component) || '');
    } catch (e) {
      name = '';
    }
    if (!name) return;
    var box = knownList();
    if (box.indexOf(name) !== -1) return;
    box.push(name);
    if (box.length > 20) box.shift();
    save(KNOWN_KEY, box);
  }

  function knownNow() {
    var name = '';
    try {
      var current = Lampa.Activity.active();
      name = String((current && current.component) || '');
    } catch (e) {
      name = '';
    }
    if (!name) return false;
    return knownList().indexOf(name) !== -1;
  }

  function blank() {
    if (!root || !host) return false;
    if (!knownNow()) return false;
    var body = $(host).children().not('.nova-plus-root').not('.nova-plus-hidden');
    return body.length === 0;
  }

  var loading_started = 0;
  var loading_timer = null;

  function loadingPanel() {
    cardListVersion++;
    uiFrame();
    // Discovery updates reuse the same status, keeping its elapsed time.
    if(ui.load && ui.load.parent().length && ui.root.hasClass('nova-initial-loading')){loadingText();return;}
    ui.root.addClass('nova-initial-loading').toggleClass('pt-source-discovery',!ui.sourceReady && !pendingLive());
    note_sig = '';

    ui.rows.empty();
    if(ui.play)ui.play.detach();

    if (!ui.load) {
      loading_started = Date.now();
      ui.load = $('<div class="nova-loading" role="status">' +
        '<div class="nova-loading__title"></div>' +
        '<div class="nova-loading__text"></div>' +
        '<div class="nova-loading__bar" aria-hidden="true"><div></div></div>' +
        '</div>');
      if(!movieWatchLayout())ui.load[0].style.setProperty('max-width','min(28em, 100%)','important');
      ui.load.find('.nova-loading__title').text(text('nova_loading_title', 'nova_plus_loading_title'));
    }

    listFree();
    ui.list.empty();if(ui.strip)ui.strip.hide();
    if(movieWatchLayout()){
      buildHero();
      if(groups.sort && groups.sort.length)buildRows();
      if(ui.movieWatchStatus)ui.movieWatchStatus.empty().append(ui.load);
      else ui.root.prepend(ui.load);
    }else ui.root.prepend(ui.load);
    loadingText();

    clearInterval(loading_timer);
    loading_timer = setInterval(loadingText, 1000);
  }

  function loadingText() {
    if (!ui.load || !ui.load.parent().length) return loadingStop();
    var seconds = Math.max(0, Math.round((Date.now() - loading_started) / 1000));
    var line = text('nova_loading_start', 'nova_plus_loading_start') +
      ' \u00b7 ' + seconds + text('nova_sec', 'nova_plus_sec');
    ui.load.find('.nova-loading__text').text(line);
  }

  function loadingStop() {
    if(ui.root)ui.root.removeClass('nova-initial-loading pt-source-discovery');
    clearInterval(loading_timer);
    loading_timer = null;
    if(ui.load)ui.load.remove();
    ui.load = null;
  }

  function noteStamp(native) {
    return [
      native.node.find('.online-empty__title,.onl-online-empty__title').text().trim(),
      !!native.noMatches,
      (native.fallbackRows || []).map(function(row){return row.url;}).join(','),
      currentSourceKey(),
      sourceTitle(),
      (groups.sort || []).length,
      movie ? movie.id : 0
    ].join('|');
  }

  function drawSourceMatches(owner,rows,provider){
    var title=lampaViewText('Совпадения в источнике {0}',[provider]);
    var panel=$('<section class="pt-source-results"></section>').attr('aria-label',title);
    panel.append($('<h2 class="pt-source-results__title"></h2>').text(title));
    var list=$('<div class="pt-source-matches"></div>').appendTo(panel);
    rows.forEach(function(row,index){
      var detail=[row.year].concat(row.detail,row.ref?provider+' #'+row.ref:[]).filter(Boolean).join(' · ');
      var node=$('<div class="pt-source-match selector" role="button" tabindex="0"></div>').attr('data-nova-focus','match:'+index);
      var copy=$('<div class="pt-source-match__copy"></div>').append($('<div class="pt-source-match__title"></div>').text(row.text));
      if(detail)copy.append($('<div class="pt-source-match__detail"></div>').text(detail));
      if(row.img)try{
        var src=new URL(row.img,row.url);
        if(/^https?:$/.test(src.protocol) && !src.username && !src.password)
          node.append($('<img class="pt-source-match__poster" alt="" loading="lazy">').attr('src',src.href));
      }catch(error){}
      node.append(copy).append(ICON.chevron);
      node.find('svg').attr('aria-hidden','true');
      node.on('keydown keyup',function(event){
        // Lampa's global keypad cancels the browser's default Tab navigation.
        if(event.key==='Tab'){event.stopPropagation();return;}
        if(!['Enter',' '].includes(event.key))return;
        event.preventDefault();
        event.stopPropagation();
        if(event.type==='keydown' && !event.repeat)node.trigger('hover:enter');
      });
      bind(node,function(){
        if(componentNow()!==owner || owner.lampaViewSourceChoices!==rows && owner.lampaViewFailedFolders!==rows)return;
        owner.lampaViewManualNavigation=true;
        switchStart('source');
        if(typeof owner.reset==='function')owner.reset();
        owner.request(row.url);
      });
      list.append(node);
    });
    return panel;
  }

  function sourceMatchesPanel(native){
    var provider=splitSourceName(sourceTitle()).name || currentSourceKey();
    if(ui.sourceMatches?.[0].isConnected && ui.sourceMatchesRows===native.rows && ui.sourceMatchesProvider===provider)return;
    if(ui.sourceMatches)ui.sourceMatches.remove();
    uiFrame();
    loadingStop();
    ui.sourceReady=true;
    lockRelease();
    switchDone();
    hopStop();
    note_sig='';
    ui_open='';
    buildHero();
    buildRows();
    listFree();
    ui.list.empty();
    if(ui.strip)ui.strip.hide();
    var panel=ui.sourceMatches=drawSourceMatches(native.owner,native.rows,provider);
    ui.sourceMatchesRows=native.rows;
    ui.sourceMatchesProvider=provider;
    if(centeredWatchLayout()){
      if(ui.movieWatchStatus)ui.movieWatchStatus.empty();
      panel.insertBefore(ui.hero_box);
    }else panel.insertAfter(ui.hero_box);
    refreshCollection();
    var wanted=seek(ui_focus) || panel.find('.selector').first();
    if(wanted?.length)focusNode(wanted,true);
  }

  function notePanel(native) {
    var mark = noteStamp(native);
    var alive = ui.root && ui.root.parent().length && ui.root.find('.nova-note').length;

    if (alive && note_sig === mark) {
      hostTimerStop(native);
      return ui.root.find('.nova-note').first();
    }

    note_sig = mark;

    uiFrame();
    loadingStop();
    lockRelease();
    switchDone();
    ui_open = '';
    buildHero();
    buildRows();

    var note = $('<div class="nova-note"><div class="nova-note__main">' +
      '<div class="nova-note__title"></div><div class="nova-note__text"></div>' +
      '<div class="nova-note__actions"></div></div></div>');

    var dead = currentSourceKey();
    // A timeout or authorization screen is not proof that the title is absent.
    var statusOwner=componentNow();
    if (dead && movie && statusOwner && !statusOwner.lampaViewManualNavigation && statusOwner.lampaViewAvailabilitySource === dead && statusOwner.lampaViewAvailability === 'empty') probeSave(qualityScope(), dead, 'empty', 0);

    var provider=splitSourceName(sourceTitle()).name || dead;
    note.addClass('pt-watch-note--error');
    note.find('.nova-note__title').text(native.noMatches?lampaViewText('Нет подтверждённых совпадений в источнике {0}',[provider]):native.node.find('.online-empty__title,.onl-online-empty__title').text().trim());
    if(!native.noMatches)note.find('.nova-note__text').text(native.node.find('.online-empty__time,.onl-online-empty__time').text().trim());

    var actions = note.find('.nova-note__actions');

    var addAction = function (label, icon, run, keep_hop) {
      var button = $('<div class="nova-btn selector"></div>');
      button.attr('data-nova-focus', 'note:' + actions.children().length);
      if (icon) button.append(icon);
      button.append($('<span></span>').text(label));
      bind(button, function () {
        if (!keep_hop) hopStop();
        try { run(); } catch (e) {}
      });
      actions.append(button);
      return button;
    };

    hopReset();
    hopStop();
    hostTimerStop(native);
    if (dead) hop.tried[dead] = true;

    var available=sourceList();
    var next = nextSource();
    var owner=componentNow();
    var auto = !!next && !native.fallbackRows?.length && autoSwitchOn() && !(owner && (owner.lampaViewManualNavigation || owner.lampaViewManualSource));

    if (next) {
      addAction(text('nova_try_source', 'nova_plus_try_source')
        .replace('{name}', splitSourceName(next.title).name || next.title), ICON.play, function () {
        chooseSource(next);
      });
    }

    if (available.length > 1) {
      addAction(text('nova_all_sources', 'nova_plus_all_sources'), ICON.chevron, function () {
        uiToggle('source');
      }, true);
    }

    addAction(text('nova_retry', 'nova_plus_retry'), ICON.refresh, function () {
      var comp = componentNow();
      if(comp && comp.lampaViewRetry && comp.lampaViewRetry())return;
      if (reloadable(comp)) {
        signature = '';
        listHold().empty().append(skeleton(4));
        keepAlive(function () {
          if (typeof comp.reset === 'function') comp.reset();
          if (typeof comp.find === 'function') comp.find();
        });
        return;
      }
      try { Lampa.Activity.replace(); } catch (e) {}
    });

    if (auto && nextSource(true) && owner && /^(empty|error)$/.test(owner.lampaViewAvailability)) {
      setTimeout(function(){if(owner===componentNow())switchReady(owner);},0);
    } else if (auto) {
      var tic = 6;
      var slot = note.find('.nova-note__text');
      var name = splitSourceName(next.title).name || next.title;
      var render = function () {
        slot.text(text('nova_auto_next', 'nova_plus_auto_next')
          .replace('{sec}', tic).replace('{name}', name));
      };

      render();
      hop_timer = setInterval(function () {
        if (!ui.root || !ui.root.parent().length || !slot.parent().length) return hopStop();
        if (ui_open === 'source') return;
        tic--;
        render();
        if (tic > 0) return;
        hopStop();
        chooseSource(next,true);
      }, 1000);
    } else if (!next && available.length > 1) {
      note.find('.nova-note__text').text(text('nova_dead_all', 'nova_plus_dead_all'));
    }

    var search = root.find('.filter--search').first();
    if (search.length) {
      var clarify = $('<div class="nova-btn selector"></div>');
      clarify.attr('data-nova-focus', 'note:clarify');
      clarify.append(ICON.search).append($('<span></span>').text(text('nova_clarify', 'nova_plus_clarify')));
      bind(clarify, function () {
        try { search.trigger('hover:enter'); } catch (e) {}
      });
      actions.append(clarify);
    }

    if(movieWatchLayout() && ui.movieWatchStatus){
      if(!actions.children('.pt-note-primary').length)actions.children().first().addClass('pt-note-primary');
      actions.children(':not(.pt-note-primary)').addClass('pt-note-secondary');
      ui.list.empty();
      ui.movieWatchStatus.empty().append(note);
    }else ui.list.empty().append(note);
    if(native.fallbackRows?.length)drawSourceMatches(owner,native.fallbackRows,provider).insertAfter(note);
    if(ui.strip)ui.strip.toggle(!movieWatchLayout());
    try { if (typeof wideNoteFit === 'function') wideNoteFit(); } catch (e) {}
    refreshCollection();

    var first = note.find('.selector').first();
    var wanted = seek(ui_focus);
    if (!wanted || !$.contains(ui.root[0], wanted[0])) wanted = null;
    if (!wanted && first.length) wanted = first;
    if (!wanted) wanted = ui.rows.find('.nova-chip').first();
    if (wanted && wanted.length) {
      ui_focus = wanted.attr('data-nova-focus') || '';
      focusNode(wanted, true);
    }
    return note;
  }

  function showPage(start, focus) {
    lockRelease();
    ui_open = '';
    ui_focus = '';
    ui_page = start;
    ui_page_focus = typeof focus === 'number' ? focus : start;
    redraw();
  }

  function stamp(list) {
    return [
      list.length,
      nav ? 'nav' : 'files',
      sourceTitle(),
      groups.season ? JSON.stringify(groups.season.items) : '',
      groups.voice ? JSON.stringify(groups.voice.items) : '',
      extrasStamp(),
      viewMode(),
      ui_open,
      ui_all_sources ? 1 : 0,
      list.length ? list[0].title : '',
      wideAnimeCurrent()?.number ?? '',
      list.map(function (item) { return item.num + ':' + item.quality + ':' + (item.unassigned?1:0) + (serial?'':':'+item.title); }).join(','),
      list.filter(function (i) { return isSeen(i); }).length
    ].join('|');
  }

  function episodePosition(previous, next) {
    var box = episodeScrollBox();
    if (!box) return null;
    var frame = box.getBoundingClientRect();
    var strip = ui.list[0].parentNode.getBoundingClientRect();
    var horizontal = ui.list.hasClass('nova__list--row');
    var surviving = new Set(next.map(function (item) { return item.origin[0]; }));
    var visible = previous.find(function (item) {
      if (!item.card?.[0]?.isConnected || !surviving.has(item.origin[0])) return false;
      var rect = item.card[0].getBoundingClientRect();
      return rect.bottom > frame.top && rect.top < frame.bottom &&
        (!horizontal || (rect.right > strip.left && rect.left < strip.right));
    });
    if (!visible) return null;
    var rect = visible.card[0].getBoundingClientRect();
    return { origin: visible.origin[0], box: box, horizontal: horizontal,
      y: rect.top - frame.top, x: rect.left - strip.left };
  }

  function restoreEpisodePosition(position, item) {
    var card = item?.card?.[0];
    if (!position || !card?.isConnected || episodeScrollBox() !== position.box) return;
    var box = position.box;
    var frame = box.getBoundingClientRect();
    var rect = card.getBoundingClientRect();
    var scale = frame.height / box.offsetHeight || 1;
    var delta = (rect.top - frame.top - position.y) / scale;
    if (Math.abs(delta) >= 1) {
      var scroll = activeScroll(card);
      var body = ui.root.closest('.scroll__body')[0];
      if (scroll?.shift && body?.style.transform) scroll.shift(delta);
      else box.scrollTop += delta;
    }
    if (position.horizontal && ui.list.hasClass('nova__list--row')) {
      var strip = ui.list[0].parentNode.getBoundingClientRect();
      var shift = (rect.left - strip.left - position.x) / scale;
      wideRowShift(ui.list, wideDragClamp(ui.list, 'x', wideDragNow(ui.list, 'x') - shift));
    }
  }

  function sameEpisodeOrder(before, after) {
    return before.length === after.length && after.every(function (item, index) {
      return item.origin[0] === before[index].origin[0];
    });
  }

  function updateEpisodeNumbers(previous, list, displayed) {
    var grid = ui.list.hasClass('nova__list--grid');
    var readEpisodeBook = wideEpisodeReader(displayed);
    list.forEach(function (item, index) {
      var old = previous[index];
      if (old.num === item.num) {
        Object.assign(old, item, { variants: item.variants });
        list[index] = old;
      } else if (old.card?.[0]?.isConnected) {
        var card = old.card;
        old.card = null;
        buildCard(item, false, grid, readEpisodeBook, card);
      }
    });
    signature = stamp(list);
    buildHero();
  }

  function draw() {
    if (!enabled() || busy) return;

    var found = scope();
    if (!found) return;

    root = found.root;
    host = found.body[0];
    movie = found.movie;
    patchHost(componentNow());
    filter = activeFilter(root) || filter;
    groups = readGroups(filter);
    restoreVoice();
    var aniNet=aniNetApi(),aniNetOwner=componentNow(),aniNetCard=movie;
    aniNetView=aniNet?aniNet.view(movie,displaySeason(seasonNumber()),Boolean(groups.voice && aniNetOwner && aniNetOwner.lampaViewAniNetVoices && /^kodik(?:_snack)?$/i.test(currentSourceKey())),function(){
      if(!aniNet.enabled() || componentNow()!==aniNetOwner)return;
      var current=scope();
      if(current && current.movie===aniNetCard)redrawAniNet();
    }):null;
    var inventory=window.LampaView && window.LampaView.onlineSources;
    if(inventory && groups.sort)inventory.rememberVisible(groups.sort);
    probeSchedule();
    extras = readExtras();

    var native = nativeState();
    if(native?.kind!=='matches' && ui.sourceMatches){
      ui.sourceMatches.remove();
      ui.sourceMatches=null;
      ui.sourceMatchesRows=null;
    }
    if (native) {
      cardListVersion++;
      busy = true;
      knownRemember();
      root.addClass('nova-plus-scope nova-plus-chips');
      native.node.addClass('nova-plus-hidden');
      items = [];
      signature = '';
      if (native.kind === 'loading') {
        if (pendingLive() && ui.list && ui.list.find('.nova-skeleton').length) {
          busy = false;
          return;
        }
        loadingPanel();
      } else if(native.kind==='matches')sourceMatchesPanel(native);
      else notePanel(native);
      busy = false;
      return;
    }

    var list = collect();
    if (!list.length) {
      var waitingComp=componentNow();
      // Native reset clears our DOM before a provider answers and can leave a
      // history placeholder instead of its scan node. Retain the same loading
      // phase across this gap; native files/errors above still take priority.
      if (blank() || waitingComp && waitingComp.lampaViewRequestPending ||
          ui.root && ui.root.hasClass('nova-initial-loading')) {
        busy = true;
        root.addClass('nova-plus-scope nova-plus-chips');
        items = [];
        signature = '';
        loadingPanel();
        busy = false;
      }
      return;
    }

    var files = list.filter(function (item) { return !item.folder; });
    nav = files.length === 0;
    serial = tmdbKind(movie)==='tv' && !nav;

    var previousItems = items;
    var correction = lateEpisodeNumber;
    var lateNumber = correction && correction.version === cardListVersion && correction.list === ui.list?.[0] &&
      correction.source === currentSourceKey() && correction.season === seasonNumber() && correction.voice === groups.voice?.subtitle;
    if (!lateNumber) lateEpisodeNumber = null;

    var previousOrder = lateNumber ? wideOrderList(previousItems) : null;
    var nextOrder = lateNumber ? wideOrderList(list) : null;
    var orderChanged = lateNumber && !sameEpisodeOrder(previousOrder, nextOrder);
    // A provider can append rows after the first touch scroll, even when
    // all episode numbers were already known. Preserve only this same list.
    var sameSeat = serial && previousItems.length && episodeSeat();
    var keepScroll = sameSeat && sameSeat.key === ui.list?.attr('data-nova-seat') &&
      !(sameSeat.returnUntil > Date.now()) && episodeGestureUntil && episodeScrollBox()?.scrollTop > 0;
    if (orderChanged || keepScroll) {
      if (episodeGesture && episodeGesture === episodeScrollBox()) return;
      var idleIn = episodeGestureUntil - Date.now();
      if (idleIn > 0) {
        clearTimeout(episodeOrderTimer);
        episodeOrderTimer = setTimeout(schedule, idleIn);
        return;
      }
    }

    var position = orderChanged ? episodePosition(previousOrder, nextOrder) : keepScroll ? episodePosition(previousItems, list) : null;
    var focusedEpisode = position && previousItems.find(function (item) { return item.card?.[0] === last; });
    if (previousItems.length) rememberEpisodeList();
    items = list;
    wideAnimePrepare(list);
    var currentComp=componentNow(),continuations=currentComp && currentComp.lampaViewContinuations;
    if(!files.some(function(item){return !item.soon && !item.unassigned;}) &&
       (wideAnimePending() || continuations && continuations.started && !continuations.ready)){
      hideHost();
      if(!ui.root || !ui.root.hasClass('nova-initial-loading'))loadingPanel();
      return;
    }
    if(serial && wideMeta()){
      var metadataKey=wideMetadataContext();
      if(wide_metadata_gate.key!==metadataKey || wide_metadata_gate.owner!==found.root[0]){
        clearTimeout(wide_metadata_gate.timer);
        var gate={key:metadataKey,owner:found.root[0],ready:false,book:null,grouped:false,readers:[],countsPending:false};
        wide_metadata_gate=gate;
        var finishMetadata=function(book,grouped){
          if(gate.ready || wide_metadata_gate!==gate)return;
          gate.ready=true;gate.book=book;gate.grouped=!!grouped;
          clearTimeout(gate.timer);
          var readers=gate.readers.splice(0);
          if(root && root[0]===gate.owner && wideMetadataContext()===gate.key)readers.forEach(function(read){read(book,grouped);});
          if(book)setTimeout(function(){
            if(wide_metadata_gate===gate && ui.hero && inSkin() && wideMetadataContext()===gate.key)buildHero();
          },0);
        };
        var activeSeason=seasonNumber(),numbers=providerSeasonNumbers(),moreParts=alternateSeasons() && numbers.filter(function(n){return n>0;}).length>Number(movie.number_of_seasons);
        var counts=(wideAnimeCurrent() || currentContinuation()?[]:numbers).filter(function(number){
          if(number===activeSeason || wide_counts[wideCountKey(number)])return false;
          if(currentComp && currentComp.lampaViewSeasonCountAsync)return true;
          return moreParts || !(movie.seasons || []).some(function(row){return Number(row.season_number)===number && Number(row.episode_count)>0;});
        });
        gate.countsPending=Boolean(counts.length);
        gate.timer=setTimeout(function(){finishMetadata(null,false);},window.LampaView && window.LampaView.episodeMetadata && window.LampaView.episodeMetadata.isAnime(movie)?14000:6500);
        wideBook(activeSeason,finishMetadata);
        var countIndex=0,countRunning=0,countRefresh=null;
        function refreshCounts(){
          if(countRefresh!==null)return;
          countRefresh=setTimeout(function(){
            countRefresh=null;
            if(wide_metadata_gate===gate && root && root[0]===gate.owner && wideMetadataContext()===gate.key)wideTouch();
          },0);
        }
        function readCounts(){
          while(wide_metadata_gate===gate && countRunning<3 && countIndex<counts.length){
            var number=counts[countIndex++];countRunning++;
            (function(number,key){
              var complete=function(value){countRunning--;if(wide_metadata_gate!==gate)return;if(value){wide_counts[key]=value;refreshCounts();}readCounts();};
              if(currentComp && currentComp.lampaViewSeasonCountAsync && currentComp.lampaViewSeasonCountAsync(number,wideVoiceName(),function(value){if(value===undefined)seasonPlanned(number,complete);else complete(value);}))return;
              seasonPlanned(number,complete);
            })(number,wideCountKey(number));
          }
          if(!countRunning && countIndex===counts.length)gate.countsPending=false;
        }
        readCounts();
      }
    }
    var mark = stamp(list);
    if (lateNumber) {
      lateEpisodeNumber = null;
      // Preserve mounted nodes when the numbering correction leaves the list order intact.
      if (!orderChanged && sameEpisodeOrder(previousItems, list) && signature === stamp(previousItems)) {
        updateEpisodeNumbers(previousItems, list, wideOrderList(list));
        return;
      }
    }
    if (signature === mark && ui.list && ui.list.children().length && sameEpisodeOrder(previousItems, list)) {
      list.forEach(function(item,index){Object.assign(previousItems[index],item);});
      items=previousItems;
      return;
    }

    busy = true;
    signature = mark;
    note_sig = '';
    knownRemember();

    hopStop();
    hopReset();
    loadingStop();
    root.addClass('nova-plus-scope nova-plus-chips');
    uiFrame();
    ui.sourceReady=true;

    if (!nav) {
      var current = null;
      (groups.sort || []).forEach(function (entry) {
        if (entry.selected) current = entry;
      });
      var key = current ? (current.source || current.title) : '';
      if (key) {
        probeSave(qualityScope(), key, 'ok', files.length);
        var best = '';
        files.forEach(function (item) {
          var label = shortQuality(item.quality);
          if ((QUALITY_RANK[label] || 0) > (QUALITY_RANK[best] || 0)) best = label;
        });
        rememberQuality(key, best);
      }
    }

    hideHost();
    list.forEach(function (item) {
      item.origin.removeClass('selector');
    });

    var compact = !serial && !nav && list.length > 1;
    var grid = !nav && list.length > 0 && viewMode() === 'grid';
    if (grid) ui.list.addClass('nova__list--grid');
    else ui.list.removeClass('nova__list--grid');
    wideStrip(list);

    ui_page = 0;

    ui.list.empty();
    var displayList = !serial && !nav ? list.filter(function (item) { return item.folder; }) : wideOrderList(list);
    if(ui.strip)ui.strip.toggle(displayList.length>0);
    list.forEach(function (item) { item.card = null; });
    var seat=episodeSeat(),seated=seat && seatEpisode(seat);
    if(seat)ui.list.attr('data-nova-seat',seat.key);
    else ui.list.removeAttr('data-nova-seat');
    if(seated && (seat.returnUntil>Date.now() || !ui_focus || keyIndex(ui_focus)>=0))ui_focus=focusKey(seated);
    var version=++cardListVersion;
    var button = buildHero();
    var readEpisodeBook = wideEpisodeReader(displayList);
    var listNode=ui.list[0],index=0;
    function mountCards(end){
      var batch=document.createDocumentFragment(),selectors=[];
      for(;index<end;index++){
        var node=buildCard(displayList[index],compact && !grid,grid,readEpisodeBook);
        if(node && node[0]){
          batch.appendChild(node[0]);
          if(node.hasClass('selector'))selectors.push(node[0]);
        }
      }
      listNode.appendChild(batch);
      return selectors;
    }
    function mountMoreCards(){
      if(version!==cardListVersion || !inSkin())return;
      var selectors=mountCards(Math.min(displayList.length,index+8));
      var controller=Lampa.Controller.enabled();
      if(selectors.length && controller && controller.name==='content'){
        if(Lampa.Controller.collectionAppend)Lampa.Controller.collectionAppend(selectors);
        else keepFocus();
      }
      if(index<displayList.length)setTimeout(mountMoreCards,16);
      else {relayout();recoverCold();}
    }
    var firstBatch=displayList.length;
    if(serial && !wideRowOn() && firstBatch>48){
      var seat=ui_page_focus>=0?ui_page_focus:keyIndex(ui_focus);
      var resume=pickResume(items),keep=displayList.indexOf(list[seat]),resumeIndex=displayList.indexOf(resume);
      // Preserve immediate focus and resume at deep positions.
      if(keep<16 && resumeIndex<16)firstBatch=16;
    }
    var anchorIndex = position ? displayList.findIndex(function (item) { return item.origin[0] === position.origin; }) : -1;
    if (anchorIndex >= firstBatch) firstBatch = Math.min(displayList.length, anchorIndex + 8);
    mountCards(firstBatch);
    if(seat && typeof seat.shift==='number' && ui.list.hasClass('nova__list--row'))wideRowShift(ui.list,wideDragClamp(ui.list,'x',seat.shift));
    if(index<displayList.length)setTimeout(mountMoreCards,16);
    listFree();
    buildRows();

    var locked = lockActive();
    var fallback = false;
    if (ui_page_focus >= 0) {
      var wanted = list[ui_page_focus];
      if (wanted && wanted.card) fallback = wanted.card;
      ui_page_focus = -1;
    }
    if (!fallback && ui_open) {
      var entry = dropEntry();
      if (entry) fallback = $(entry);
    }
    if (!fallback && button && button.length && !locked && !ui_open) fallback = button;
    if (!fallback) fallback = ui.list.find('.nova-card').first();

    if (focusedEpisode) {
      var retained = list.find(function (item) { return item.origin[0] === focusedEpisode.origin[0]; });
      if (retained) ui_focus = focusKey(retained);
    }
    if (anchorIndex >= 0) {
      restoringEpisodePosition = true;
      try { restoreFocus(fallback); }
      finally { restoringEpisodePosition = false; }
      restoreEpisodePosition(position, displayList[anchorIndex]);
    } else restoreFocus(fallback);
    if (locked) lockRelease();
    switchDone();
    busy = false;
    relayout();
    if(serial)requestAnimationFrame(recoverCold);
    probeSchedule();
    voiceSchedule();
  }

  function relayout() {
    try {
      if (!Lampa.Layer || typeof Lampa.Layer.update !== 'function') return;
      var current = Lampa.Activity.active();
      if (!current || !current.activity) return;
      var target = current.activity.render();
      Lampa.Layer.update(target);
      setTimeout(function () {
        try { Lampa.Layer.update(target); } catch (e) {}
      }, 120);
    } catch (e) {}
  }

  function redraw() {
    signature = '';
    note_sig = '';
    draw();
  }

  var timer = null;
  var observer = null;
  var observed = null;

  function activeNode() {
    try {
      var current = Lampa.Activity.active();
      if (!current || !current.activity) return null;
      return current.activity.render()[0] || null;
    } catch (e) {
      return null;
    }
  }

  function scoped() {
    return !!(root && root.hasClass('nova-plus-scope'));
  }

  function schedule() {
    if (busy || timer) return;
    timer = setTimeout(function(){timer=null;draw();},16);
  }

  function scheduleNow() {
    if (busy) return;
    if (scoped()) return schedule();
    clearTimeout(timer);timer=null;
    draw();
    if (!scoped()) schedule();
  }

  function attach() {
    if (!window.MutationObserver || !enabled()) return;
    if (observer) observer.disconnect();

    var target = activeNode();
    if (!target) return;
    observed = target;

    observer = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var node = records[i].target;
        if (node && node.nodeType === 3) node = node.parentNode;
        if (node && node.nodeType === 1 && $(node).closest('.nova-plus-root').length) continue;
        if (pendingLive()) reattach();
        return scheduleNow();
      }
    });
    observer.observe(target, { childList: true, characterData: true, subtree: true });
  }

  function detach() {
    lateEpisodeNumber = null;
    episodeGesture = null;
    episodeGestureUntil = 0;
    clearTimeout(episodeOrderTimer);
    if (observer) observer.disconnect();
    observer = null;
    observed = null;
    clearTimeout(wide_metadata_gate.timer);
    wide_metadata_gate={key:'',ready:false,book:null,grouped:false};
    afterPlayerStop();
    hopStop();
    probeStop();probe_done_for=0;
    voiceStop();
    voice_done = '';
    voice_seed_done = '';
    voice_seen = { id: 0, season: 0, origin: '', list: [] };
    clearTimeout(timer);timer=null;
    lockStopWatch();
    loadingStop();
    var aniNet=aniNetApi();if(aniNet)aniNet.cancel();
    aniNetView=null;
    forget();
  }

  function refreshMarks() {
    if (!inSkin()) return;
    if(!items.length){if(ui.hero && movieWatchLayout())heroProgress(null);return;}
    var grid = !!(ui.list && ui.list.hasClass('nova__list--grid'));
    var read=progressReader(),season=serial?seasonNumber():0;

    items.forEach(function (item) {
      if (!item || item.soon || item.folder || item.unassigned) return;

      var line = item.origin ? item.origin.find('.time-line').first() : null;
      if(line?.length){item.line=line;item.hash=line.attr('data-hash') || item.hash;}

      var timeline=nativeTimeline(item.hash);
      var percent=timeline.percent || 0;
      if (!percent && item.line && item.line.length) {
        var raw = (item.line.children('div').first().attr('style') || '').match(/([\d.]+)%/);
        if (raw) percent = parseFloat(raw[1]) || 0;
      }
      var record=read(season,serial ? item.num : 0,item.hash);
      if(record.found)percent=record.percent;
      var timing=!record.found && serial && !item.unassigned?timeline:record;
      item.position=Number(timing.time) || 0;
      item.duration=Number(timing.duration) || (serial && !item.unassigned ? Number(timeline.duration) : 0) || 0;
      item.updated=record.updated || 0;
      item.manual=!!record.manual;item.playbackPercent=record.playbackPercent;
      item.checkpoint=serial && !item.unassigned?episodeCheckpoint(record,timeline,item.hash):null;
      item.recorded=!!record.found;item.percent = percent;
      if (item.origin) item.viewed = item.origin.find('.' + (item.px || '') + 'online-prestige__viewed').length>0;

      var card = item.card;
      if (!card || !card.length) return;

      var box = card.find('.nova-card__line');
      if (!box.length && (serial || item.recorded || isSeen(item)))box=$('<div class="nova-card__line"></div>').appendTo(grid ? card.find('.nova-card__thumb') : card.find('.nova-card__body')).toggleClass('nova-card__line--body',!grid);
      if (box.length) {
        box.empty().append(progressLine(item));
      }
      if (serial && modeWide()) return wideProgressReadout(card, item);

      if (isSeen(item)) {
        item.nova_seen = true;
        if (grid) {
          var thumb = card.find('.nova-card__thumb');
          if (thumb.length && !thumb.find('.nova-card__viewed').length) {
            thumb.append('<div class="nova-card__viewed">' + ICON.eye + '</div>');
          }
        } else {
          var side = card.find('.nova-card__side');
          if (side.length && !side.find('.nova-card__eye').length) {
            side.append('<div class="nova-card__eye">' + ICON.eye + '</div>');
          }
        }
      } else {
        item.nova_seen = false;
        card.find('.nova-card__viewed,.nova-card__eye').remove();
      }
    });

    var keep = last;
    try { buildHero(); } catch (e) {}
    if (restorePlayedEpisode()){
      relayout();return;
    }
    if (keep && $.contains(document.body, keep) && shown(keep)) {
      last = keep;
      try {
        var now = Lampa.Controller.enabled();
        if (now && now.name === 'content') {
          refreshCollection();
          Lampa.Controller.collectionFocus(keep, host);
        }
      } catch (e) {}
    } else if(!(Lampa.Select.opened && Lampa.Select.opened())) keepFocus();
    relayout();
  }

  var after_player = [];

  function afterPlayerStop() {
    after_player.forEach(function (id) { clearTimeout(id); });
    after_player = [];
    clearTimeout(soft_timer);
  }

  function refreshBurst() {
    afterPlayerStop();
    refreshMarks();
    [80, 400, 1200].forEach(function (wait) {
      after_player.push(setTimeout(refreshMarks, wait));
    });
  }

  var markRefreshFrame=0;
  function queueMarkRefresh(){
    if(markRefreshFrame)return;
    markRefreshFrame=requestAnimationFrame(function(){
      markRefreshFrame=0;
      refreshMarks();
    });
  }

  var soft_timer = null;

  function refreshSoft() {
    clearTimeout(soft_timer);
    soft_timer = setTimeout(function () {
      try {
        if (Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened()) return;
      } catch (e) {}
      refreshMarks();
    }, 250);
  }

  var outside = false;

  function hookPlayer() {
    try {
      if (Lampa.Player && Lampa.Player.listener) {
        Lampa.Player.listener.follow('start', function(video){
          var seat=episodeSeat(),number=Number(video && video.episode);
          if(!number && seat && video?.timeline?.hash){
            var raw=String(video.timeline.hash),item=items.find(function(row){return row.hash && String(row.hash)===raw;});
            if(item)number=item.num;
          }
          playingEpisode=seat && inSkin() && video && !video.torrent_hash && number>0 &&
            (!video.card?.id || String(video.card.id)===String(movie?.id)) &&
            (!video.season || Number(video.season)===Number(seasonNumber()))?{seat:seat,number:number}:null;
          rememberEpisodeList();
        });
        Lampa.PlayerVideo?.listener?.follow('ended',function(){
          if(playingEpisode)playingEpisode.seat.finished=playingEpisode.number;
        });
        Lampa.Player.listener.follow('destroy', function () {
          var seat=playingEpisode?.seat || episodeSeat();
          if(seat && seat.finished!=null){delete seat.anchor;seat.returnUntil=Date.now()+1550;}
          else if(playingEpisode && seat.anchor?.number===playingEpisode.number)seat.returnUntil=Date.now()+1550;
          playingEpisode=null;
          outside = false;
          refreshBurst();
        });
        Lampa.Player.listener.follow('external', function () {
          if(inSkin()){
            rememberEpisodeList();
            var seat=episodeSeat();
            if(seat?.anchor){seat.externalReturn=true;saveCold(seat);}
          }
          outside = true;
        });
      }
    } catch (e) {}

    try {
      if (window.LampaView && window.LampaView.watchHistory) window.LampaView.watchHistory.subscribe(queueMarkRefresh);
      Lampa.Listener.follow('state:changed', function (e) {
        if (e && (e.target === 'favorite' || e.target === 'timeline' && e.reason === 'read')) queueMarkRefresh();
      });
      if (Lampa.Timeline && Lampa.Timeline.listener && Lampa.Timeline.listener.follow) {
        Lampa.Timeline.listener.follow('update', queueMarkRefresh);
      } else {
        Lampa.Listener.follow('state:changed', function (e) {
          if (e && e.target === 'timeline' && e.reason === 'update') queueMarkRefresh();
        });
      }
    } catch (e) {}

    var back = function () {
      try {
        if (document.visibilityState && document.visibilityState !== 'visible') return;
      } catch (e) {}
      if (!outside){recoverCold();return;}
      outside = false;
      var seat=episodeSeat();
      if(seat?.anchor && seat.externalReturn){
        seat.number=seat.anchor.number;
        seat.returnUntil=Date.now()+2400;
        var token=seat.token;
        setTimeout(function(){if(seat.token===token)forgetCold(seat);},2450);
      }
      refreshBurst();
    };

    try {
      document.addEventListener('visibilitychange', back, false);
      window.addEventListener('focus', back, false);
      window.addEventListener('pageshow', back, false);
      document.addEventListener('minimal:external-episode',function(event){
        var seat=episodeSeat(),detail=event.detail;
        if(!seat?.externalReturn || !seat.anchor || !(outside || seat.returnUntil>Date.now()))return;
        if(!items.some(function(row){return row.num===seat.anchor.number && String(row.hash)===detail.from;}))return;
        var target=items.find(function(row){return String(row.hash)===detail.to;});
        if(!target || !target.card?.length)return;
        seat.anchor.number=seat.number=target.num;
        if(!outside)restorePlayedEpisode();
      });

    } catch (e) {}
  }

  function hookQuality() {
    try {
      if (!Lampa.Player || !Lampa.Player.listener) return;
      Lampa.Player.listener.follow('start', function (data) {
        try {
          var want = parseInt(preferredQuality(), 10);
          if (!want || !data || !data.quality || typeof data.quality !== 'object') return;
          var keys = Object.keys(data.quality);
          if (!keys.length) return;
          var best = null;
          var diff = Infinity;
          for (var i = 0; i < keys.length; i++) {
            var num = parseInt(keys[i], 10);
            if (isNaN(num)) continue;
            if (num <= want && (want - num) < diff) {
              best = keys[i];
              diff = want - num;
            }
          }
          if (!best) {
            best = keys.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); })[0];
          }
          if (best && data.quality[best]) data.url = data.quality[best];
        } catch (e) {}
      });
    } catch (e) {}
  }

  function settings() {
    try {
      Lampa.SettingsApi.addComponent({
        component: 'nova_plus',
        icon: '<svg height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18 1c.9 6.2 2.2 10.4 4.1 12.7C24 16 28 17.3 34 18c-6 .7-10 2-11.9 4.3C20.2 24.6 18.9 28.8 18 35c-.9-6.2-2.2-10.4-4.1-12.7C12 20 8 18.7 2 18c6-.7 10-2 11.9-4.3C15.8 11.4 17.1 7.2 18 1z" fill="white"/><circle cx="18" cy="18" r="3.6" fill="white"/></svg>',
        name: lampaViewText("Онлайн-интерфейс")
      });

      Lampa.SettingsApi.addParam({
        component: 'nova_plus',
        param: { name: ENABLED_KEY, type: 'trigger', default: true },
        field: {
          name: lampaViewText('Вид экрана онлайн-просмотра'),
          description: lampaViewText('Включён — интерфейс Lampa View. Выключен — стандартный интерфейс источника. Сам просмотр остаётся доступен.')
        },
        onChange: function () { try { Lampa.Activity.replace(); } catch (e) {} }
      });



      Lampa.SettingsApi.addParam({
        component: 'nova_plus',
        param: { name: 'nova_plus_probe', type: 'trigger', default: true },
        field: {
          name: label('nova_plus_set_probe'),
          description: label('nova_plus_set_probe_descr')
        },
        onChange: function () { redraw(); }
      });

      Lampa.SettingsApi.addParam({
        component: 'nova_plus',
        param: { name: 'nova_plus_auto_switch', type: 'trigger', default: true },
        field: {
          name: label('nova_plus_set_switch'),
          description: label('nova_plus_set_switch_descr')
        }
      });

      Lampa.SettingsApi.addParam({
        component: 'nova_plus',
        param: {
          name: 'nova_plus_view',
          type: 'select',
          values: {
            list: label('nova_plus_view_list'),
            grid: label('nova_plus_view_grid')
          },
          default: 'list'
        },
        field: {
          name: label('nova_plus_set_view'),
          description: label('nova_plus_set_view_descr')
        },
        onChange: function () { redraw(); }
      });



      Lampa.SettingsApi.addParam({
        component: 'nova_plus',
        param: {
          name: 'nova_plus_quality',
          type: 'select',
          values: {
            auto: label('nova_plus_set_quality_auto'),
            2160: '4K',
            1080: '1080p',
            720: '720p',
            480: '480p'
          },
          default: 'auto'
        },
        field: {
          name: label('nova_plus_set_quality'),
          description: label('nova_plus_set_quality_descr')
        }
      });

      wideSettings();
    } catch (e) {}
  }

  function hookLogo() {
    try {
      Lampa.Listener.follow('full', function (e) {
        try {
          if (!e || e.type !== 'complite' || !logoOn()) return;
          var card = e.data && e.data.movie;
          if (!card || !card.id) return;
          logoFetch(card, function (path) {
            if (path) logoWarm(path);
          });
        } catch (err) {}
      });
    } catch (err) {}
  }

  function start() {
    settings();
    hookLogo();
    addCSS();
    applyFocusStyle();
    applyFullScreen();
    applyEdgeFade();
    handWatch();
    hookFilter();
    hookScroll();
    hookComponent();
    hookSelect();
    hookController();
    hookQuality();
    hookPlayer();
    hookReplace();
    hookRequest();
    hookXHR();

    Lampa.Storage.listener.follow('change',function(event){
      var aniNet=aniNetApi();
      if(aniNet && event.name===aniNet.key){
        if(root && componentNow())redrawAniNet();
        return;
      }
      if(event.name!=='alc_auto_src_off' || !root || !componentNow())return;
      probeStop();probe_done_for=0;probe_auto_stamp='';
      voiceStop();hopStop();note_sig='';signature='';
      if(Lampa.Select.opened() && Lampa.Select.render().find('.nova-source-option').length)sourceMenu();
      if(ui_open==='source' && ui.rows)buildRows();
      schedule();
    });

    var lastW = 0;
    var lastH = 0;
    try {
      lastW = window.innerWidth;
      lastH = window.innerHeight;
      window.addEventListener('resize', function () {
        var nowW = window.innerWidth;
        var nowH = window.innerHeight;
        if ((lastW < 600) !== (nowW < 600) || (lastH > lastW) !== (nowH > nowW)) {
          lastW = nowW;
          lastH = nowH;
          if (ui.rows && ui.rows.find('.nova-toolbar').length) {
            fitToolbar(ui.rows.find('.nova-toolbar'));
          }
        }
      });
    } catch (e) {}

    Lampa.Listener.follow('activity', function (e) {
      try {
        var eo = e && e.object && e.object.activity && e.object.activity.component;
        if (eo && typeof eo.changeBalanser === 'function') patchHost(eo,e.object);
      } catch (err) {}
      if (e.type === 'start' || e.type === 'archive') {
        detach();
        if (pendingLive()) {
          attach();
          if (reattach()) return schedule();
          switchDone();
          forget();
        }
        try { patchHost(componentNow()); } catch (err) {}
        attach();
        draw();

        setTimeout(function () {
          attach();
          draw();
        }, 100);
      }
      if (e.type === 'destroy') {
        if (pendingLive()) {
          if (observer) observer.disconnect();
          observer = null;
          observed = null;
          clearTimeout(timer);timer=null;
          lockStopWatch();
          leaveGuard();
          return;
        }
        inplaceStop();
        detach();
      }
    });

    Lampa.Controller.listener.follow('toggle', function (e) {
      if (e.name !== 'content') return;
      var target = activeNode();
      if (target && target !== observed) {
        forget();
        attach();
        if (pendingLive()) {
          if (reattach()) return schedule();
          switchDone();
        }
        return scheduleNow();
      }
      if(!restorePlayedEpisode())recoverCold();
      schedule();
    });
  }

  var WIDE_LAYOUT_KEY = 'nova_plus_layout';
  var WIDE_ORDER_KEY = 'nova_plus_order';
  var WIDE_META_KEY = 'nova_plus_meta';
  var WIDE_POS_KEY = 'nova_plus_source_pos';
  var VIEW_KEY = 'nova_plus_view';
  var MOVIE_VIEW_KEY = 'nova_plus_movie_view';
  var WIDE_MAX_LINES = 99;
  var wide_was = 0;
  var wide_hold_timer = null;

  var WIDE_OWN = {
    nova_plus_seasons: { ru: 'Сезон', uk: 'Сезон', en: 'Season' },
    nova_plus_parts: { ru: 'Части', uk: 'Частини', en: 'Parts' },
    nova_plus_voices: { ru: 'Дубляж', uk: 'Дубляж', en: 'Dubbing' },
    nova_plus_ep_one: { ru: '{count} серия', uk: '{count} серія', en: '{count} episode' },
    nova_plus_ep_few: { ru: '{count} серии', uk: '{count} серії', en: '{count} episodes' },
    nova_plus_ep_many: { ru: '{count} серий', uk: '{count} серій', en: '{count} episodes' },
    nova_plus_all: { ru: 'всего {count}', uk: 'усього {count}', en: '{count} total' },
    nova_plus_order: { ru: 'Порядок', uk: 'Порядок', en: 'Order' },
    nova_plus_order_straight: { ru: 'Стандарт', uk: 'Стандарт', en: 'Standard' },
    nova_plus_order_reverse: { ru: 'Обратный', uk: 'Зворотний', en: 'Reversed' },
    nova_plus_look: { ru: 'Вид', uk: 'Вигляд', en: 'Layout' },
    nova_plus_look_row: { ru: 'Горизонтальный', uk: 'Горизонтальний', en: 'Horizontal' },
    nova_plus_look_grid: { ru: 'Вертикальный', uk: 'Вертикальний', en: 'Vertical' },
    nova_plus_reset: { ru: 'Сбросить фильтр', uk: 'Скинути фільтр', en: 'Reset filter' },
    nova_plus_set_pos: { ru: 'Положение панели источника', uk: 'Розташування панелі джерела', en: 'Source toolbar position' },
    nova_plus_set_pos_descr: { ru: 'Разместить панель выбора источника над сезонами и озвучками или под ними.', uk: 'Розмістити панель вибору джерела над сезонами й озвученнями або під ними.', en: 'Place the source toolbar above or below the seasons and audio choices.' },
    nova_plus_pos_top: { ru: 'Вверху', uk: 'Вгорі', en: 'Top' },
    nova_plus_pos_bottom: { ru: 'Внизу', uk: 'Внизу', en: 'Bottom' },
    nova_plus_set_look: { ru: 'Лента серий', uk: 'Лента серій', en: 'Episode strip' },
    nova_plus_set_look_descr: { ru: 'Для плитки: вертикальная сетка или горизонтальный ряд с прокруткой.', uk: 'Для плитки: вертикальна сітка або горизонтальний ряд із прокручуванням.', en: 'For episode cards: a vertical grid or a horizontally scrolling row.' },
    nova_plus_set_order: { ru: 'Порядок серий', uk: 'Порядок серій', en: 'Episode order' },
    nova_plus_set_order_descr: { ru: 'Показывать серии от первой к последней или в обратном порядке.', uk: 'Показувати серії від першої до останньої або у зворотному порядку.', en: 'Show episodes from first to last or in reverse order.' },
    nova_plus_set_meta: { ru: 'Данные серий', uk: 'Дані серій', en: 'Episode metadata' },
    nova_plus_set_meta_descr: { ru: 'Загружать названия, кадры, даты выхода и рейтинги серий из TMDB.', uk: 'Завантажувати назви, кадри, дати виходу й рейтинги серій із TMDB.', en: 'Load episode titles, stills, air dates and ratings from TMDB.' }
  };

  for (var wide_key in WIDE_OWN) OWN[wide_key] = WIDE_OWN[wide_key];

  try { Lampa.Lang.add(WIDE_OWN); } catch (e) {}

  function wideOn() { return modeWide(); }
  function wideRow() { return get(WIDE_LAYOUT_KEY, 'grid') === 'row'; }
  function wideRowOn() { return serial && wideRow() && viewSerial() === 'grid'; }
  function wideReverse() { return get(WIDE_ORDER_KEY, 'straight') === 'reverse'; }
  function wideMeta() { return get(WIDE_META_KEY, true) !== false; }
  function widePos() { return get(WIDE_POS_KEY, 'top') === 'bottom' ? 'bottom' : 'top'; }
  function widePosBottom() { return widePos() === 'bottom'; }
  function wideSwapOn() { return ui_open === 'source'; }

  var ALIEN_ROOT = '.nova-skin-root,.nova-wide-root,.z01-root,.z01';
  var ALIEN_HIDDEN = '.nova-hidden,.nova-wide-hidden,.z01-hidden';
  var ALIEN_SCOPE = 'nova-skin-scope nova-skin-chips nova-wide-scope nova-wide-chips z01-scope z01-chips';

  function wideEvict(body) {
    try {
      body.children('.nova-plus-root').removeClass('nova-hidden nova-wide-hidden z01-hidden');
      var alien = body.find(ALIEN_ROOT);
      if (!alien.length) return;
      var native = body.find('.online-prestige--full,.online-prestige--folder,.onl-online-prestige--full,.onl-online-prestige--folder').filter(function () {
        return !$(this).closest(ALIEN_ROOT).length;
      });
      if (!native.length) return;
      alien.remove();
      body.find(ALIEN_HIDDEN).removeClass('nova-hidden nova-wide-hidden z01-hidden');
      body.closest('.explorer').removeClass(ALIEN_SCOPE);
    } catch (e) {}
  }

  var WIDE_MONTHS = [lampaViewText("Января"), lampaViewText("Февраля"), lampaViewText("Марта"), lampaViewText("Апреля"), lampaViewText("Мая"), lampaViewText("Июня"), lampaViewText("Июля"), lampaViewText("Августа"), lampaViewText("Сентября"), lampaViewText("Октября"), lampaViewText("Ноября"), lampaViewText("Декабря")];
  var WIDE_TAG_MAP = {
    HEVC: 'HEVC', H265: 'HEVC', 'H.265': 'HEVC', X265: 'HEVC',
    AVC: 'AVC', H264: 'AVC', 'H.264': 'AVC', X264: 'AVC',
    AV1: 'AV1', VP9: 'VP9',
    AAC: 'AAC', AC3: 'AC3', EAC3: 'EAC3', 'DD+': 'EAC3',
    'DTS-HD': 'DTS-HD', DTS: 'DTS', FLAC: 'FLAC', OPUS: 'OPUS', MP3: 'MP3',
    ATMOS: 'Atmos', 'HDR10+': 'HDR10+', HDR10: 'HDR10', HDR: 'HDR', SDR: 'SDR', '10BIT': '10bit'
  };
  var WIDE_TAG_FIND = /(HDR10\+|HDR10|HDR|DTS-HD|DTS|H\.?26[45]|x26[45]|HEVC|AVC|AV1|VP9|EAC3|AC3|DD\+|AAC|FLAC|OPUS|MP3|Atmos|SDR|10 ?bit)/gi;
  var WIDE_CHANNELS = /(\d)(?:\.0)?\s*(?:ch\b|канал[аов]*)/i;

  var wide_counts = {},wide_file_counts={},wide_count_wait={};
  var wideObserved={owner:null,key:'',nodes:[]};
  var wide_book = {},wide_book_order=[];
  var wide_wait = {};
  var wide_sig = '';
  var wide_hold = null;

  function wideCount(value) {
    var count = parseInt(value, 10) || 0;
    var hundred = count % 100;
    var ten = count % 10;
    var key = 'nova_plus_ep_many';
    if (ten === 1 && hundred !== 11) key = 'nova_plus_ep_one';
    else if (ten >= 2 && ten <= 4 && (hundred < 10 || hundred >= 20)) key = 'nova_plus_ep_few';
    return label(key).replace('{count}', count).replace(/^[\s~≈∼]+/,'');
  }

  function wideAll(value) {
    return label('nova_plus_all').replace('{count}', parseInt(value, 10) || 0);
  }

  function wideClock(seconds) {
    var total = Math.max(0, Math.round(seconds || 0));
    var hours = Math.floor(total / 3600);
    var mins = Math.floor((total % 3600) / 60);
    var secs = total % 60;
    var pad = function (value) { return (value < 10 ? '0' : '') + value; };
    if (hours) return hours + ':' + pad(mins) + ':' + pad(secs);
    return pad(mins) + ':' + pad(secs);
  }

  function providerRuntime(value) {
    // Native Prestige renders runtime through secondsToTime(seconds, true):
    // its short clock uses hours and minutes, unlike the Timeline readout.
    var match=String(value || '').trim().match(/^(\d+):([0-5]\d)(?::([0-5]\d))?$/);
    return match?Number(match[1])*3600+Number(match[2])*60+Number(match[3] || 0):0;
  }

  function wideDate(value) {
    var found = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!found) return '';
    var month = lampaViewText(WIDE_MONTHS[(parseInt(found[2], 10) || 1) - 1]);
    var day = parseInt(found[3], 10) || 1;
    if (!month) return found[3] + '.' + found[2] + '.' + found[1];
    return day + ' ' + month + ' ' + found[1];
  }

  function wideFiles() {
    var count = 0;
    items.forEach(function (item) { if (!item.folder && !item.soon && !item.unassigned) count++; });
    return count;
  }

  function wideCountKey(number){return [tmdbId(),number,get('language','ru'),sourceTitle(),providerSeasonNumbers().join(',')].join(':');}
  function wideFileCountKey(number){return [tmdbId(),number,currentSourceKey(),wideVoiceName()].join('|');}
  function wideMetadataContext(){var arc=currentContinuation() || wideAnimeCurrent();return wideCountKey(seasonNumber())+(arc?'|arc:'+arc.number:'')+'|voice:'+wideVoiceName()+'|files:'+items.map(function(item){return [item.num,item.hash,item.soon];}).join(';');}
  function wideSeasonCaption(number, box) {
    if(number===undefined || number===null)return '';
    var key=wideCountKey(number),fileKey=wideFileCountKey(number);
    var active=Number(seasonNumber()),owner=root && root[0];
    var actual=items.filter(function(item){return !item.folder && !item.soon && !item.unassigned;}),zero=actual.some(function(item){return Number(episodeNumber(item.num))===0;});
    var nodes=actual.map(function(item){return item.origin[0];});
    var activeKey=wideFileCountKey(active);
    var changed=wideObserved.owner!==owner || nodes.length!==wideObserved.nodes.length ||
      nodes.some(function(node,index){return node!==wideObserved.nodes[index];});
    if(active>=0 && (changed || !wideObserved.key))wideObserved={owner:owner,key:activeKey,nodes:nodes};
    if(number===active && wideObserved.key===activeKey && nodes.length){
      wide_file_counts[fileKey]={zero:zero,ordinary:actual.filter(function(item){return Number(episodeNumber(item.num))>0;}).length};
    }
    var observed=wide_file_counts[fileKey],extras=additionalEpisodeSource();
    if(observed){
      var suffix=extras?observed.zero && lampaViewText('Дополнительный выпуск'):number===active && zero && lampaViewText('Серия {0}',[0]);
      if(observed.ordinary)return wideCount(observed.ordinary)+(suffix?' + '+suffix:'');
      if(extras && suffix)return suffix;
    }
    var comp=componentNow(),exact=comp && comp.lampaViewSeasonCount && comp.lampaViewSeasonCount(number,wideVoiceName());
    if(exact!==undefined)return exact?wideCount(exact):'';
    var season=(movie && movie.seasons || []).filter(function(row){return Number(row.season_number)===displaySeason(number);})[0];
    var count=wide_counts[key] || Number(season && season.episode_count);
    var moreParts=alternateSeasons() && providerSeasonNumbers().filter(function(n){return n>0;}).length>Number(movie.number_of_seasons);
    if(wide_metadata_gate.countsPending && wide_metadata_gate.key===wideMetadataContext() && !wide_counts[key] &&
       (moreParts || comp && comp.lampaViewSeasonCountAsync))return '';
    if(box && !(wide_metadata_gate.key===wideMetadataContext() && (wide_metadata_gate.ready || wide_metadata_gate.countsPending)) && !wide_count_wait[key] && !wide_counts[key] && (!count || moreParts)){
      wide_count_wait[key]=true;
      seasonPlanned(number,function(value){
        delete wide_count_wait[key];
        if(!value || wideCountKey(number)!==key)return;
        wide_counts[key]=value;
        if(box.parent().length)box.find('.nova-chip__sub').text(wideSeasonCaption(number));
      });
      count=wide_counts[key] || count;
    }
    return count?wideCount(count):'';
  }

  function wideAnimePrefix(){return [movie && (movie.tmdb_id || movie.id),currentSourceKey(),seasonNumber() || 0].join('|');}
  function wideAnimeCurrent(){return wide_anime.groups && wide_anime.prefix===wideAnimePrefix()?wide_anime.groups.filter(function(g){return g.number===wide_anime.selected;})[0]:null;}
  function wideAnimePending(){return wide_anime.pending && wide_anime.prefix===wideAnimePrefix();}
  function wideAnimeFilter(list){
    var group=wideAnimeCurrent();
    if(!group)return list;
    return list.filter(function(item){
      if(item.folder)return false;
      var number=Number(episodeNumber(item.num));
      return item.unassigned || group.episodes.indexOf(number)>=0 ||
        group.broadcast && item.soon && number>group.offset && number<=group.end;
    });
  }
  function wideAnimePrepare(list){
    var view=window.LampaView,api=view && view.episodeMetadata && view.episodeMetadata.groups?view.episodeMetadata:view && view.kinoapi;if(seasonNumber()===0 || currentContinuation() || !serial || nav || !wideMeta() || !api || !api.groups || api.enabled && !api.enabled())return;
    var files=list.filter(function(item){return !item.folder && !item.soon && !item.unassigned;}).map(function(item){return Number(episodeNumber(item.num));});
    var prefix=wideAnimePrefix(),labels=providerSeasonNumbers(),key=prefix+'|'+labels.join(',')+'|'+files.join(',');if(wide_anime.key===key)return;
    wide_anime={key:key,prefix:prefix,groups:null,selected:0,pending:true};var owner=root && root[0];
    var preparing = true,finished=false;
    var deadline=setTimeout(function(){
      if(finished)return;finished=true;
      if(!root || root[0]!==owner || wide_anime.key!==key)return;
      wide_anime.pending=false;wide_sig='';redraw();
    },6500);
    api.groups(movie,files,function(groups){
      if(finished)return;finished=true;clearTimeout(deadline);
      if(!root || root[0]!==owner || wide_anime.key!==key || wideAnimePrefix()!==prefix)return;
      wide_anime.pending=false;
      if(groups && groups.length){
        wide_anime.groups=groups;
        var comp=componentNow(),state=comp && comp.lampaViewContinuations;
        var resume=pickResume(items),episode=resume && Number(resume.num),release=movie && movie.minimal_anime_release;
        var preferred=groups.filter(function(g){return state && g.number===state.baseSelection || release && g.mal_id===release.mal;})[0];
        var selected=preferred || groups.filter(function(g){return g.episodes.indexOf(episode)>=0;})[0];
        wide_anime.selected=(selected || groups[0]).number;
        if(state)state.groups=groups;
      }
      if (!preparing) setTimeout(function(){if(root && root[0]===owner && wide_anime.key===key){wide_sig='';redraw();}},0);
    },{number:seasonNumber(),numbers:labels});
    preparing = false;
  }
  function providerSeasonNumbers(){var comp=componentNow();return groups.season?groups.season.items.map(function(item){return sourceSeason(item);}):comp && comp.lampaViewSelectedRelease && comp.lampaViewReleaseNumbers || [];}
  function alternateSeasons(){var api=window.LampaView && window.LampaView.episodeMetadata,comp=componentNow();return !!(comp && comp.lampaViewProviderSeasons) || api && api.alternate(movie,providerSeasonNumbers());}
  function wideBook(number, done, countOnly) {
    var callback=done,metadataApi=window.LampaView && window.LampaView.episodeMetadata;
    done=function(book,grouped){callback(metadataApi && metadataApi.localizeBook?metadataApi.localizeBook(book):book,grouped);};
    var api=window.LampaView && window.LampaView.episodeMetadata,arc=wideAnimeCurrent();
    var comp=componentNow(),joined=comp && comp.lampaViewJoinedParts;
    if(comp && comp.lampaViewSelectedRelease && comp.lampaViewSelectedRelease.part>1)return done(null,true);
    if(joined && joined.season===number && joined.parts.length)return wideJoinedBook(number,done);
    var continuation=currentContinuation();
    if(continuation)return wideCanonicalBook(continuation.part.season,function(book){done(book,true);});
    if(number===0)return wideCanonicalBook(0,done);
    if(arc && arc.anime_release && arc.book)return done(arc.book,true);
    if(arc && arc.broadcast && api && api.groupBook)return wideCanonicalBook(1,function(book){done(api.groupBook(book,arc),true);});
    if(arc && arc.native && api && api.groupBook)return wideCanonicalBook(arc.number,function(book){done(api.groupBook(book,arc),true);});
    if(api && movie && wideMeta() && api.book(movie,number,providerSeasonNumbers(),!countOnly && Number(number)===Number(seasonNumber())?wideFiles():0,function(book,grouped){if(book || grouped)return done(book,grouped);wideJoinedBook(number,done);},!countOnly?items.filter(function(item){return !item.folder && !item.soon && !item.unassigned;}).map(function(item){return Number(episodeNumber(item.num));}):[],!!arc,componentNow() && componentNow().lampaViewProviderSeasons))return;
    wideJoinedBook(number,done);
  }
  function wideJoinedBook(number,done,target,comp){
    comp=comp || componentNow();var joined=comp && comp.lampaViewJoinedParts,base=window.LampaView && window.LampaView.animeBase;
    if(joined && joined.season===number && joined.parts.length && base && base.partsBook)return base.partsBook(target || movie,joined.parts,function(book){if(book)done(book,true);else wideCanonicalBook(number,done,target);});
    wideCanonicalBook(number,done,target);
  }
  function wideCanonicalBook(number, done, target) {
    number=Number(number);
    var id=tmdbId(target),language=window.LampaView && window.LampaView.locale?window.LampaView.locale():get('language','ru');
    if(!id || !Number.isInteger(number) || number<0 || (!target && !wideMeta()))return done(null);
    var key=id+':'+number+':'+language;
    if(wide_book[key])return done(wide_book[key]);
    if(wide_wait[key])return wide_wait[key].push(done);
    var api=Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb;
    if(!api || typeof api.get!=='function')return done(null);
    wide_wait[key]=[done];
    function finish(book){
      var queue=wide_wait[key] || [];delete wide_wait[key];
      if(book){wide_book[key]=book;wide_book_order.push(key);while(wide_book_order.length>24)delete wide_book[wide_book_order.shift()];}
      queue.forEach(function(fn){try{fn(book);}catch(error){}});
    }
    var base='tv/'+id+'/season/'+number;
    var catalogue=window.LampaView && window.LampaView.animeBase;
    var read=catalogue && catalogue.seasonBook?function(ok,fail){catalogue.seasonBook(target || movie,number,ok);}:function(ok,fail){api.get(base+'?language='+encodeURIComponent(language),{},ok,fail);};
    try{read(function(data){
      // Lampa can synthesize a missing season from season 1 by air-date gaps.
      // That heuristic does not prove a match with the provider's video files.
      var route=String(data && data.url || '').match(/tv\/(\d+)\/season\/(\d+)/);
      if(!data || route && (Number(route[1])!==id || Number(route[2])!==number) || data.season_number!=null && Number(data.season_number)!==number)return finish(null);
      var book={};
      var episodes=data.episodes_original || data.episodes;
      if(!Array.isArray(episodes))return finish(null);
      episodes.forEach(function(episode){
        if(!episode || episode.season_number!=null && Number(episode.season_number)!==number)return;
        var index=Number(episode.episode_number);
        if(index>0)book[index]=episode;
      });
      finish(Object.keys(book).length?book:null);
    },function(){finish(null);});}catch(error){finish(null);}
  }

  function episodeOverview(card,episode){
    var value=String(episode.overview || '').replace(/\s+/g,' ').trim();
    var box=card.find('.nova-card__overview');
    if(!value){box.remove();return;}
    if(!box.length){
      var list=card.hasClass('nova-card--rowlist');
      box=$(list
        ?'<button type="button" class="nova-card__overview pt-episode-overview" aria-haspopup="dialog"></button>'
        :'<div class="nova-card__overview"></div>').appendTo(card.find('.nova-card__body'));
      if(list)box.on('pointerdown touchstart touchend mouseup',function(event){event.stopPropagation();}).on('click hover:enter',function(event){
        event.preventDefault();event.stopImmediatePropagation();
        var control=this,rail=control.closest('.scroll'),position=rail?.scrollTop;
        // Measure the current layout on activation, including after a rotation or font change.
        if(document.body.classList.contains('pt-mobile') && control.scrollHeight<=control.clientHeight+1)return;
        window.LampaView?.openReadableModal?.({value:control.textContent,title:lampaViewText('Описание'),onClose:function(){
          if(!control.isConnected)return;
          ui_focus=card.attr('data-nova-focus');
          contentEnable();
          if(rail)rail.scrollTop=position;
          control.focus({preventScroll:true});
        }});
      });
    }
    box.text(value);
  }

  function wideTags(item) {
    var source = [item.title || ''].concat(item.meta || []).join(' ');
    var found = source.match(WIDE_TAG_FIND) || [];
    var seen = {};
    var out = [];
    found.forEach(function (raw) {
      var norm = String(raw).toUpperCase().replace(/\s+/g, '');
      var value = WIDE_TAG_MAP[norm] || WIDE_TAG_MAP[norm.replace('.', '')] || '';
      if (!value || seen[value]) return;
      seen[value] = true;
      out.push(value);
    });
    var channels = source.match(WIDE_CHANNELS);
    if (channels && !seen[channels[1]]) out.push(channels[1]);
    return out.slice(0, 4);
  }

  function wideVoiceName() {
    var name = '';
    try {
      if (groups.voice) {
        name = groups.voice.subtitle || '';
        if (!name) (groups.voice.items || []).forEach(function (item) { if (item.selected) name = item.title || name; });
      }
    } catch (e) { name = ''; }
    return String(name == null ? '' : name).trim();
  }

  function wideVoiceBook() {
    var out = {};
    try {
      if (groups.voice && groups.voice.items) {
        groups.voice.items.forEach(function (item) {
          var name = String(item && item.title != null ? item.title : '').trim().toLowerCase();
          if (name) out[name] = true;
        });
      }
    } catch (e) {}
    var picked = wideVoiceName().toLowerCase();
    if (picked) out[picked] = true;
    return out;
  }

  function widePick(item) {
    var out = { rate: '', date: '', voice: '', rest: [] };
    var book = wideVoiceBook();
    var title = String(item.title == null ? '' : item.title).trim().toLowerCase();
    var mine = function (value) {
      var low = value.toLowerCase();
      return !!(title && (low === title || (low.length > 3 && title.indexOf(low) !== -1)));
    };
    (item.meta || []).forEach(function (part) {
      var value = String(part == null ? '' : part).trim();
      if (!value) return;
      if (/[\u2605\u2606]/.test(value)) {
        if (!out.rate) out.rate = value.replace(/[\u2605\u2606]\s*/g, '').trim();
        return;
      }
      if (/^\d{1,2}([.,]\d)?$/.test(value) && parseFloat(value.replace(',', '.')) <= 10) {
        if (!out.rate) out.rate = value;
        return;
      }
      if (/\d{4}/.test(value) && (/[\u0430-\u044fa-z]/i.test(value) || /^\d{2}[.\-\/]\d{2}[.\-\/]\d{4}$/.test(value))) {
        if (!out.date) out.date = value;
        return;
      }
      if (/^\d{1,2}\s+[\u0430-\u044f\u0451]+\.?$/i.test(value)) {
        if (!out.date) out.date = value;
        return;
      }
      if (book[value.toLowerCase()]) {
        if (!out.voice) out.voice = value;
        return;
      }
      if (mine(value)) return;
      out.rest.push(value);
    });
    if (!out.voice && serial) out.voice = wideVoiceName();
    if (out.voice && mine(out.voice)) out.voice = '';
    return out;
  }

  function wideMark(key) {
    if (!ui.rows) return;
    var box = ui.rows.find('[data-nova-focus="' + key + '"]').first();
    if (!box.length) return;
    box.closest('.nova-plus__row').find('.nova-chip--active').removeClass('nova-chip--active');
    box.addClass('nova-chip--active');
  }

  function wideChooseOption(stype, index, key) {
    var group = groups[stype];
    if (!group || !filter || typeof filter.onSelect !== 'function') return;

    var current = group.items.filter(function(item,seat){return (typeof item.index==='number'?item.index:seat)===index;})[0];
    if(stype==='voice')rememberVoice(current);
    if (current && current.selected) return;
    var owner=componentNow();if(stype==='season' && owner && current)owner.lampaViewManualSeason=sourceSeason(current);

    ui_focus = key;
    wideMark(key);
    refreshCollection();
    switchStart(stype);
    inplaceStart();
    lockFocus(key);

    keepAlive(function () {
      filter.onSelect('filter', { stype: stype }, { index: index });
    });
  }

  function wideChooseSource(item, key) {
    if (item.selected) return;
    note_sig = '';
    ui_open = '';
    ui_focus = 'source';
    wideDrop();
    markSourceBusy(item);
    refreshCollection();
    switchStart('source');
    lockFocus(ui_focus);
    inplaceStart();
    hopReset();
    probeStop();
    hop.tried[item.source || item.title] = true;
    focusChip('source');
    keepAlive(function () { filter.onSelect('sort', item); });
  }

  function wideEpisodeReader(displayList) {
    var callbacks = [], started = false, ready = false, result, verified, gridOverviews = true;
    var version=cardListVersion;
    return function (callback) {
      if (ready) return callback(result, verified, gridOverviews);
      callbacks.push(callback);
      if (started) return;
      started = true;
      var context = wideMetadataContext(), owner = root && root[0];
      function current(){
        return version===cardListVersion && root && root[0]===owner && document.body.contains(owner) && wideMetadataContext()===context;
      }
      function complete(book,grouped){
        var pending=callbacks.splice(0);
        if(!current())return;
        var view = window.LampaView;
        if(book && !grouped && Number(seasonNumber())>0 && view && view.russianShowPresentation){
          var available=displayList.filter(function(item){return !item.folder && !item.soon && !item.unassigned;}).map(function(item){return Number(episodeNumber(item.num));});
          var presentation=view.russianShowPresentation(movie,seasonNumber(),book,available,view.locale?view.locale():get('language','ru'));
          book=presentation.book;
          gridOverviews=presentation.gridOverviews;
        }
        result = book;
        verified = grouped;
        ready = true;
        if(!book)return;
        // A long season's optional decoration must not monopolise the same
        // task as input. Keep small lists synchronous and split longer ones.
        var index=0;
        function applyMetadata(){
          if(!current())return;
          var end=Math.min(pending.length,index+12);
          for(;index<end;index++)pending[index](book,grouped,gridOverviews);
          if(index<pending.length)setTimeout(applyMetadata,16);
        }
        applyMetadata();
      }
      if(wide_metadata_gate.key===context && wide_metadata_gate.owner===owner){
        if(wide_metadata_gate.ready)return complete(wide_metadata_gate.book,wide_metadata_gate.grouped);
        wide_metadata_gate.readers.push(complete);
        return;
      }
      wideBook(seasonNumber(),complete);
    };
  }

  function paintEpisodeThumb(thumb, episode, item) {
    var official = episode.lampa_official_art_checked && thumb.hasClass('nova-card__thumb--episode-preview');
    if (!official && !episode.lampa_grouped && thumb.hasClass('nova-card__thumb--loaded') && !thumb.hasClass('nova-card__thumb--fallback')) return;
    if (official && !episode.still_path) {
      paintThumb(thumb, fallbackArt() || officialHeroArt(), true);
      return;
    }
    if (!episode.still_path) {
      var service = window.LampaView && window.LampaView.kinoapi;
      var card = movie, season = seasonNumber();
      if (!service || !service.episodeStill || item.soon || episode.lampa_grouped ||
          Number(episode.episode_number) !== Number(item.num) || Number(episode.season_number || season) !== Number(season)) return;
      return service.episodeStill(card, season, episode, function (url) {
        if (url && movie === card && seasonNumber() === season) paintEpisodeThumb(thumb, {still_path:url}, item);
      });
    }
    var art = image(episode.still_path, get('minimal_banner_quality', 'high') === 'medium' ? 'w500' : 'w780');
    if (!art) return;
    var previous = official ? fallbackArt() || officialHeroArt() : thumb.find('img').attr('src');
    var fallback = official || thumb.hasClass('nova-card__thumb--fallback');
    thumb.attr('data-nova-episode-art', '1');
    paintThumb(thumb, art, false, function () {
      thumb.removeAttr('data-nova-episode-art');
      if (previous && previous !== art) paintThumb(thumb, previous, fallback);
    });
  }

  function watchPercentBadge(viewed,percent){
    var badge=$('<span class="pt-watch-percent"></span>');
    var precision=percent<1?2:0;
    var value=percent>0 && percent<.01?'<0.01%':percent>0?Number(percent.toFixed(precision))+'%':'';
    if(viewed){
      var label=lampaViewText('Просмотрено');
      badge.addClass('pt-watch-percent--seen').attr({role:'img','aria-label':[label,value].filter(Boolean).join(', '),title:label});
      badge.append($(ICON.eye).attr('aria-hidden','true'));
    }
    if(value)badge.append(document.createTextNode(value));
    return badge;
  }

  function episodeReadout(item) {
    var checkpoint=item.checkpoint || {},viewed=isSeen(item);
    var time=Math.max(0,Number(checkpoint.time) || 0);
    var localDuration=Math.max(0,Number(checkpoint.duration) || 0);
    var total=localDuration || providerRuntime(item.providerTime) || item.metadataDuration || 0;
    var percent=Math.max(0,Number(checkpoint.manual?checkpoint.playbackPercent:checkpoint.percent) || 0);
    // Alternate versions may legitimately outlast a catalogue duration.
    if(time>total && total && !localDuration)total=0;
    if(total && time>total)time=total;
    if(Number(checkpoint.percent)>=100 && !(checkpoint.manual && time>0)){
      percent=100;
      if(total)time=total;
    }else if(time && total)percent=time/total*100;
    else if(!percent && viewed)percent=100;
    if(item.soon)percent=0;
    return {viewed:viewed,time:time,total:total,percent:Math.min(100,percent)};
  }

  function wideProgressReadout(card, item) {
    var thumb=card.find('.nova-card__thumb');
    var readout=episodeReadout(item),viewed=readout.viewed,percent=readout.percent,time=readout.time,total=readout.total;
    var clock=[time>0?wideClock(time):'',total>0?wideClock(total):''].filter(Boolean).join(' / ');
    var track=card.find('.nova-card__line');
    track.find('.time-line>div').css('width',percent+'%');
    track.children('.nova-card__pct').remove();
    var strip = thumb.children('.nova-card__strip');
    if (item.soon || !viewed && !percent && !clock) { strip.remove(); return; }
    var badge=viewed || percent?watchPercentBadge(viewed,percent).addClass('nova-card__pct pt-collection-pill'):null;
    if(badge && card.hasClass('nova-card--rowlist')){track.append(badge);badge=null;}
    if(!clock && !badge){strip.remove();return;}
    if (!strip.length) strip = $('<div class="nova-card__strip"></div>').appendTo(thumb);
    strip.empty();
    if (badge) strip.append(badge);
    if (clock) strip.append($('<span class="nova-card__clock pt-collection-pill"></span>').text(clock));
  }

  function paintEpisodeTitle(card,item,name) {
    var title=card.find('.nova-card__title');
    var thumb=card.find('.nova-card__thumb');
    thumb.children('.pt-episode-number').remove();
    var caption=episodeTitle(item,name || item.title);
    var number=displayEpisodeNumber(item);
    if(!Number.isInteger(number)){title.text(caption);return;}
    var label=text('torrent_serial_episode','nova_plus_episode')+' '+number;
    var marker=item.num===0?lampaViewText('Дополнительный выпуск'):label;
    var plain=caption.trim().replace(/\s+/g,' ').toLowerCase();
    var alreadyNumbered=/^\d+\.\s/.test(caption) || plain===label.toLowerCase() || plain===marker.toLowerCase();
    title.text(item.num===0 || alreadyNumbered?caption:number+'. '+caption);
    $('<span class="pt-episode-number pt-collection-pill"></span>').text(marker).prependTo(thumb);
  }

  function paintEpisodeDuration(card,item,episode) {
    var runtime=Number(episode.runtime);
    if(!Number.isFinite(runtime) || runtime<=0 || item.metadataDuration===runtime*60)return;
    item.metadataDuration=runtime*60;
    wideProgressReadout(card,item);
  }

  function wideDress(card, item, readEpisodeBook) {
    if (!modeWide()) return card;

    if (item.folder) {
      card.addClass('nova-card--wide-nav');
      return card;
    }

    if (!serial) return card;
    if (item.unassigned) {
      card.addClass('nova-card--rowlist');
      card.find('.nova-card__num,.nova-card__line,.nova-card__eye,.nova-card__viewed').remove();
      if (/^default$/i.test(item.title || '')) card.find('.nova-card__title').text((text('player_video') || lampaViewText('Видео')));
      card.find('.nova-card__time').remove();
      return card;
    }

    card.addClass('nova-card--episode').find('.nova-card__num').remove();
    paintEpisodeTitle(card,item);
    if (viewMode() === 'list') return wideDressList(card, item, readEpisodeBook);

    card.addClass('nova-card--wide');

    var thumb = card.find('.nova-card__thumb');
    var body = card.find('.nova-card__body');
    var picked = widePick(item);

    var line = card.find('.nova-card__line');
    if (line.length) line.removeClass('nova-card__line--body').appendTo(thumb);

    wideProgressReadout(card, item);

    var head = $('<div class="nova-card__head"></div>');
    if (picked.rate) head.append($('<span class="nova-card__rate"></span>').text(picked.rate));
    var badge = card.find('.nova-card__quality');
    if (badge.length) head.append(badge.detach());
    if (picked.date) head.append($('<span class="nova-card__date"></span>').text(picked.date));
    body.prepend(head);
    card.find('.nova-card__side').remove();
    card.find('.nova-card__meta').remove();

    wideFill(item, card, thumb, readEpisodeBook);
    return card;
  }

  function wideDressList(card, item, readEpisodeBook) {
    card.addClass('nova-card--rowlist');

    var thumb = card.find('.nova-card__thumb');
    var picked = widePick(item);

    if(!item.soon)card.find('.nova-card__time').remove();

    var line = card.find('.nova-card__line');
    if (!line.length) line = $('<div class="nova-card__line"></div>');
    var bits = [];
    if (picked.rate) bits.push('<span class="nova-card__rate">' + esc(picked.rate) + '</span>');
    if (picked.date) bits.push('<span class="nova-card__date">' + esc(picked.date) + '</span>');
    if (!serial && picked.rest.length) bits.push('<span>' + esc(picked.rest[0]) + '</span>');
    card.find('.nova-card__meta').html(bits.join(''));
    line.addClass('nova-card__line--body').appendTo(card.find('.nova-card__body'));

    wideProgressReadout(card, item);
    wideFillList(item, card, thumb, readEpisodeBook);
    return card;
  }

  function wideFillList(item, card, thumb, readEpisodeBook) {
    widePartLabel(item,card,thumb);
    if (!serial || !wideMeta()) return;
    var number = parseInt(episodeNumber(item.num), 10) || 0;
    if (!number){var zeroTitle=card.find('.nova-card__title');if(/^(?:(?:серия|эпизод|episode)\s*\d+|\d+\s*(?:серия|эпизод|episode))$/i.test(zeroTitle.text().trim()))zeroTitle.text(lampaViewText('Серия {0}',[0]));return;}
    readEpisodeBook(function (book, grouped) {
      if (!book || item.card!==card) return;
      var episode = book[number];
      if (!episode){if(grouped && item.soon)card.remove();return;}
      if (episode.name) paintEpisodeTitle(card,item,episode.name);
      paintEpisodeDuration(card,item,episode);
      episodeOverview(card,episode);
      var meta = card.find('.nova-card__meta');
      var rating=episode.vote_average ? parseFloat(episode.vote_average + '').toFixed(1) : meta.find('.nova-card__rate').text().replace(/\u2605\s*/, '');
      var when=wideDate(episode.air_date) || meta.find('.nova-card__date').text();
      meta.empty();
      if(rating)meta.append($('<span class="nova-card__rate"></span>').text(rating));
      if(when)meta.append($('<span class="nova-card__date"></span>').text(when));
      paintEpisodeThumb(thumb, episode, item);
    });
  }

  function widePartLabel(item,card,thumb){
    var current=componentNow(),joined=current && current.lampaViewJoinedParts;
    var part=joined && joined.season===seasonNumber() && joined.parts.filter(function(p){return Array.isArray(p.episodes)?p.episodes.indexOf(Number(item.num))>=0 && Number(item.num)>0:Number(item.num)>p.offset && Number(item.num)<=p.offset+Number(p.available===undefined?p.count:p.available);})[0];
    if(part && !thumb.find('.nova-card__labels').length){var labels=$('<div class="nova-card__labels"></div>').appendTo(thumb);labels.append($('<span class="nova-card__part"></span>').text(lampaViewText("Часть {0}",[part.part])));}
  }
  function wideFill(item, card, thumb, readEpisodeBook) {
    widePartLabel(item,card,thumb);
    if (!serial || item.folder || !wideMeta()) return;
    var number = parseInt(episodeNumber(item.num), 10) || 0;
    if (!number){var zeroTitle=card.find('.nova-card__title');if(/^(?:(?:серия|эпизод|episode)\s*\d+|\d+\s*(?:серия|эпизод|episode))$/i.test(zeroTitle.text().trim()))zeroTitle.text(lampaViewText('Серия {0}',[0]));return;}
    readEpisodeBook(function (book, grouped, gridOverviews) {
      if (!book || item.card!==card) return;
      var episode = book[number];
      if (!episode){if(grouped && item.soon)card.remove();return;}
      var head = card.find('.nova-card__head');
      if(episode.lampa_grouped)card.find('.nova-card__rate,.nova-card__date').remove();
      if (!card.find('.nova-card__rate').length && episode.vote_average) {
        head.prepend($('<span class="nova-card__rate"></span>').text(parseFloat(episode.vote_average + '').toFixed(1)));
      }
      if (!card.find('.nova-card__date').length) {
        var when = wideDate(episode.air_date);
        if (when) head.append($('<span class="nova-card__date"></span>').text(when));
      }
      if (episode.name) paintEpisodeTitle(card,item,episode.name);
      paintEpisodeDuration(card,item,episode);
      if(gridOverviews)episodeOverview(card,episode);
      paintEpisodeThumb(thumb, episode, item);
    });
  }

  function wideOrderList(list) {
    list=wideAnimeFilter(list);
    if (!wideOn() || !serial || nav || !wideReverse()) return list;
    return list.slice().reverse();
  }

  function wideChip(key, title, sub, extra) {
    var box = chip(key, title, extra);
    if (sub === undefined || sub === null) return box;
    var slot = box.find('.nova-chip__label');
    var stack = $('<span class="nova-chip__stack"></span>');
    slot.before(stack);
    stack.append(slot).append($('<span class="nova-chip__sub"></span>').text(sub));
    box.addClass('nova-chip--stack');
    return box;
  }

  function wideGroupCount() {
    var id = tmdbId();
    var season = seasonNumber() || 0;
    var known = id && season ? wide_counts[wideCountKey(season)] : 0;
    return known || wideFiles();
  }

  function wideVoiceCount(item) {
    if (!item) return 0;
    if (item.selected) {
      var own = wideFiles() || wideGroupCount();
      if (own) return own;
    }
    return voiceCount(item.title);
  }

  function wideVoiceRepaint() {
    if (!ui.rows) return;
    var group = groups.voice;
    if (!group || !group.items) return;
    group.items.forEach(function (item, seat) {
      var index = typeof item.index === 'number' ? item.index : seat;
      var box = ui.rows.find('[data-nova-focus="voice:' + index + '"]').first();
      if (!box.length) return;
      var own = wideVoiceCount(item);
      box.find('.nova-chip__sub').text(own ? wideCount(own) : '\u00a0');
    });
  }

  function wideHeroTune() {
    if (!ui.hero || !wideOn()) return;

    var hint = ui.hero.find('.nova-hero__hint');
    var actions = ui.hero.find('.nova-hero__actions');
    if (hint.length && actions.length && !hint.parent().is(actions)) actions.append(hint);
  }

  function wideSign() {
    var continuations=kodikSeasons(),part=currentContinuation();
    var parts = ['anime:'+(wideAnimeCurrent()?wide_anime.key+':'+wide_anime.selected:wideAnimePending()?'pending':''),
      'continuations:'+(continuations?continuations.parts.length+':'+(part?part.number:0):'')];
    ['season', 'voice'].forEach(function (name) {
      var group = groups[name];
      // A single late option still creates a control; only zero options means absent.
      if (!group || !group.items || !group.items.length) return parts.push(name + ':-');
      parts.push(name + ':' + (group.title || '') + ':' + group.items.map(function (item, seat) {
        return (typeof item.index === 'number' ? item.index : seat) + '|' + item.title;
      }).join(','));
    });
    if(aniNetView)parts.push('aninet:'+aniNetView.seasons.map(function(season){return season.id;}).join(','));
    parts.push('sort:' + (groups.sort || []).length);
    if (!serial && !nav) parts.push('movie:' + movie_choice.scope + ':' + movie_choice.index + ':' + items.map(function (item) { return item.title; }).join('|'));
    parts.push('extras:' + extras.map(function (entry) { return entry.label + '=' + entry.value; }).join(','));
    parts.push('flags:' + serial + ',' + nav + ',' + wideReverse() + ',' + wideRowOn() + ',' + viewMode() + ',' + widePos() + ',' + items.length);
    return parts.join(';');
  }

  function wideSourceChip() {
    if (!ui.rows) return null;
    var box = ui.rows.find('.nova-plus__bar [data-nova-focus="source"]').first();
    return box.length ? box : null;
  }

  function toolbarVoice(title){
    var value=String(title || '');
    var reduced=value.replace(/^(?:(?:профессиональный|любительский)\s+(?:многоголосый|двухголосый|одноголосый)(?:\s+закадровый)?|многоголосый закадровый|дублированный перевод|дубляж)\s+(?:[·:\-–—]\s*)?/i,'').trim();
    return reduced || value;
  }

  function wideTouch() {
    if (!ui.rows) return;

    ['season', 'voice'].forEach(function (name) {
      var group = groups[name];
      if (!group || !group.items) return;
      var selected=group.items.filter(function(item){return item.selected;})[0] || group.items[0];
      var compact=ui.rows.find(name==='season'?'[data-nova-season-control="season"]':'[data-nova-focus="'+name+'"]').first();
      if(compact.length && selected){
        compact.find('.nova-chip__label').text(name==='voice'?toolbarVoice(selected.title):selected.title);
        if(name==='season' && selected.seasonKnown!==false)wideSeasonCaption(sourceSeason(selected),compact);
        if(name==='voice')compact.attr('aria-label',label('nova_plus_voices')+' · '+selected.title);
      }
      group.items.forEach(function (item, seat) {
        var index = typeof item.index === 'number' ? item.index : seat;
        var box = ui.rows.find('[data-nova-focus="' + name + ':' + index + '"]').first();
        if (!box.length) return;
        box.toggleClass('nova-chip--active', !!item.selected);
        if (name === 'season') {
          box.attr('aria-pressed',String(!!item.selected));
          var number = sourceSeason(item);
          box.find('.nova-chip__sub').text(wideSeasonCaption(number,box) || '\u00a0');
        } else {
          var own = wideVoiceCount(item);
          box.find('.nova-chip__sub').text(own ? wideCount(own) : '\u00a0');
        }
      });
    });

    var source = wideSourceChip();
    if (source) {
      var parts = splitSourceName(sourceTitle());
      source.removeClass('nova-chip--busy');
      source.find('.nova-chip__label').text(parts.name || '');
    }

    ui.rows.find('.nova-plus__bar .nova-chip').each(function () {
      var box = $(this);
      box.toggleClass('nova-chip--active', box.attr('data-nova-focus') === ui_open);
    });

    wideDrop();
    wideFit();
    wideRefit();
  }

  function wideRowShift(row, value) {
    if (!row || !row.length) return;
    row.attr('data-nova-x', value);
    try {
      var css = value ? 'translate3d(' + value + 'px,0,0)' : '';
      row[0].style['-webkit-transform'] = css;
      row[0].style.transform = css;
    } catch (e) {}
  }

  function wideRowFollow(node) {
    if (!node || !ui.rows) return false;
    var row = $(node).closest('.nova-plus__row--scroll');
    if (!row.length) return false;
    try {
      var frame = row.parent()[0].getBoundingClientRect();
      var box = node.getBoundingClientRect();
      var shift = parseFloat(row.attr('data-nova-x')) || 0;
      var pad = Math.round(frame.width * 0.06) + 12;
      var limit = Math.min(0, frame.width - row[0].scrollWidth);
      var next = shift;
      if (box.left - pad < frame.left) next = shift + (frame.left - box.left) + pad;
      else if (box.right + pad > frame.right) next = shift - (box.right - frame.right) - pad;
      next = Math.round(Math.max(limit, Math.min(0, next)));
      if (next !== shift) wideRowShift(row, next);
    } catch (e) {}
    return true;
  }

  function wideSeasonTotal() {
    if (!ui.rows) return;
    var block = ui.rows.find('[data-nova-group="season"]').first();
    if (!block.length) return;
    var head = block.children('.nova-plus__label').first();
    if (!head.length) return;
    var slot = head.children('.nova-plus__total');
    var count = 0;
    try { count = (groups.season && groups.season.items) ? groups.season.items.length : 0; } catch (e) { count = 0; }
    if (count < 2) {
      slot.remove();
      return;
    }
    if (!slot.length) slot = $('<span class="nova-plus__total"></span>').appendTo(head);
    slot.text(wideAll(count));
  }

  function wideLines(row) {
    var tops = {};
    var count = 0;
    try {
      row.children().each(function () {
        var box = this.getBoundingClientRect();
        if (!box.width && !box.height) return;
        var key = Math.round(box.top / 4);
        if (tops[key]) return;
        tops[key] = true;
        count++;
      });
    } catch (e) { return 1; }
    return count || 1;
  }

  function wideDragPane(box) {
    return box.children('.nova-plus__pane').first();
  }

  function wideDragNow(box, axis) {
    if (axis === 'x') return parseFloat(box.attr('data-nova-x')) || 0;
    var pane = wideDragPane(box);
    return pane.length ? (parseFloat(pane.attr('data-nova-y')) || 0) : 0;
  }

  function wideDragLimit(box, axis) {
    try {
      if (axis === 'x') return Math.min(0, box.parent()[0].getBoundingClientRect().width - box[0].scrollWidth);
      var pane = wideDragPane(box);
      if (!pane.length) return 0;
      var css = window.getComputedStyle ? window.getComputedStyle(box[0]) : box[0].currentStyle;
      var padding = css ? (parseFloat(css.paddingTop) || 0) + (parseFloat(css.paddingBottom) || 0) : 0;
      var height = box[0].clientHeight || box[0].getBoundingClientRect().height;
      return Math.min(0, height - padding - pane[0].scrollHeight);
    } catch (e) { return 0; }
  }

  function wideDragMove(box, axis, value) {
    if (axis === 'x') wideRowShift(box, value);
    else widePaneShift(wideDragPane(box), value);
  }

  function wideDragSpot(event, axis) {
    var raw = event.originalEvent || event;
    var list = (raw.touches && raw.touches.length) ? raw.touches : raw.changedTouches;
    if (!list || !list.length) return null;
    return axis === 'x' ? list[0].clientX : list[0].clientY;
  }

  function wideDragClamp(box, axis, value) {
    return Math.round(Math.max(wideDragLimit(box, axis), Math.min(0, value)));
  }

  function wideDragEase(box, axis, on) {
    var node = axis === 'x' ? box[0] : (wideDragPane(box).length ? wideDragPane(box)[0] : null);
    if (!node) return;
    try {
      node.style['-webkit-transition'] = on ? '' : 'none';
      node.style.transition = on ? '' : 'none';
    } catch (e) {}
  }

  function wideDragBind(box, axis) {
    if (!box || !box.length) return;
    if (box.attr('data-nova-drag') === axis) return;
    box.attr('data-nova-drag', axis);

    var at = 0;
    var base = 0;
    var live = false;
    var moved = false;
    var spot = 0;
    var when = 0;
    var speed = 0;

    var pointer = null;
    var ignoreClickUntil = 0;
    box.on('pointerdown', function (event) {
      var raw = event.originalEvent || event;
      if (raw.pointerType !== 'mouse' || raw.button !== 0 || !wideDragLimit(box, axis)) return;
      pointer = {id:raw.pointerId,x:raw.clientX,y:raw.clientY,base:wideDragNow(box,axis),moved:false};
    });
    box.on('pointermove', function (event) {
      var raw = event.originalEvent || event;
      if (!pointer || raw.pointerId !== pointer.id) return;
      var delta = axis === 'x' ? raw.clientX-pointer.x : raw.clientY-pointer.y;
      if (!pointer.moved) {
        if (Math.abs(delta)<7) return;
        var cross = axis === 'x' ? raw.clientY-pointer.y : raw.clientX-pointer.x;
        if (Math.abs(cross)>Math.abs(delta)) {pointer=null;return;}
        pointer.moved=true;
        if (box[0].setPointerCapture) box[0].setPointerCapture(raw.pointerId);
        box.attr('data-nova-manual','1').attr('data-nova-dragging','1');
        wideDragEase(box,axis,false);
      }
      event.preventDefault();
      wideDragMove(box,axis,wideDragClamp(box,axis,pointer.base+delta));
    });
    box.on('pointerup pointercancel lostpointercapture', function () {
      if (!pointer) return;
      if (pointer.moved) ignoreClickUntil=Date.now()+350;
      pointer=null;
      box.removeAttr('data-nova-dragging');
      wideDragEase(box,axis,true);
    });
    box.on('dragstart', function (event) {if(pointer)event.preventDefault();});
    box[0].addEventListener('click',function(event){
      if(Date.now()>=ignoreClickUntil)return;
      event.preventDefault();event.stopImmediatePropagation();
    },true);

    box.on('touchstart', function (event) {
      var point = wideDragSpot(event, axis);
      if (point === null) return;
      live = true;
      box.attr('data-nova-dragging', '1');
      moved = false;
      speed = 0;
      at = point;
      spot = point;
      when = new Date().getTime();
      base = wideDragNow(box, axis);
      wideDragMove(box, axis, base);
      wideDragEase(box, axis, false);
    });

    box.on('touchmove', function (event) {
      if (!live) return;
      var point = wideDragSpot(event, axis);
      if (point === null) return;
      if (!wideDragLimit(box, axis)) return;
      var shift = point - at;
      if (!moved) {
        if (Math.abs(shift) < 4) return;
        moved = true;
        box.attr('data-nova-manual', '1');
        at = point;
        spot = point;
        when = new Date().getTime();
        shift = 0;
      }
      event.preventDefault();
      event.stopPropagation();
      var now = new Date().getTime();
      if (now > when) {
        speed = (point - spot) / (now - when);
        spot = point;
        when = now;
      }
      wideDragMove(box, axis, wideDragClamp(box, axis, base + shift));
    });

    box.on('touchend touchcancel', function (event) {
      if (!live) return;
      live = false;
      box.removeAttr('data-nova-dragging');
      wideDragEase(box, axis, true);
      if (!moved) {
        box.removeAttr('data-nova-manual');
        return;
      }
      if (event) {
        event.preventDefault();
        event.stopPropagation();
        if (event.type === 'touchcancel') return;
      }
      if (new Date().getTime() - when > 90) speed = 0;
      if (Math.abs(speed) < 0.15) return;
      var from = wideDragNow(box, axis);
      var next = wideDragClamp(box, axis, from + speed * 320);
      if (next !== from) wideDragMove(box, axis, next);
    });

    box.on('wheel mousewheel', function (event) {
      var raw = event.originalEvent || event;
      var delta = axis === 'x' ? raw.deltaX || (raw.shiftKey ? raw.deltaY || -raw.wheelDelta : 0) : raw.deltaY || (raw.wheelDelta ? -raw.wheelDelta : 0);
      if (!delta) return;
      var from = wideDragNow(box, axis);
      var next = wideDragClamp(box, axis, from - delta * 2.4);
      if (next === from) return;
      event.preventDefault();
      event.stopPropagation();
      box.attr('data-nova-manual', '1');
      wideDragMove(box, axis, next);
    });
  }

  function wideMark() {
    wide_was = 0;
    try { if (ui.rows && ui.rows[0]) wide_was = ui.rows[0].getBoundingClientRect().height || 0; } catch (e) {}
  }

  function wideHold() {
    if (!ui.rows || !wide_was) return;
    var box = ui.rows;
    var keep = wide_was;
    wide_was = 0;
    try {
      var now = box[0].getBoundingClientRect().height || 0;
      if (!now || now >= keep - 1) return;
      if (ui_open !== 'source') return;
      box.css('min-height', Math.round(keep) + 'px');
      clearTimeout(wide_hold_timer);
      wide_hold_timer = null;
    } catch (e) {}
  }

  function wideRowsTall(rows) {
    var out = [];
    rows.each(function () {
      var row = $(this);
      out.push({ row: row, lines: wideLines(row) });
    });
    out.sort(function (a, b) { return b.lines - a.lines; });
    return out;
  }

  function widePanelTall(panel, hero) {
    try { return (panel[0].getBoundingClientRect().height || 0) > hero + 1; } catch (e) { return false; }
  }

  function wideMetric(row) {
    var tops = [];
    var high = 0;
    try {
      row.children().each(function () {
        var box = this.getBoundingClientRect();
        if (!box.width && !box.height) return;
        if (box.height > high) high = box.height;
        var key = Math.round(box.top);
        if (tops.indexOf(key) === -1) tops.push(key);
      });
    } catch (e) { return null; }
    if (!high) return null;
    tops.sort(function (a, b) { return a - b; });
    var step = tops.length > 1 ? (tops[1] - tops[0]) : 0;
    if (step < high) step = Math.round(high * 1.14);
    return { step: step, high: high, lines: tops.length };
  }

  function widePitch(row) {
    var mark = wideMetric(row);
    return mark ? mark.step + mark.high : 0;
  }

  function wideRoomLines(row, edge) {
    var mark = wideMetric(row);
    if (!mark || !mark.step) return 1;
    var top = 0;
    try { top = row[0].getBoundingClientRect().top; } catch (e) { return 1; }
    var fit = Math.floor(((edge - top) - mark.high) / mark.step) + 1;
    if (fit < 1) fit = 1;
    var cut = mark.lines;
    if (cut < 1) cut = 1;
    return fit < cut ? fit : cut;
  }

  function wideBand(row, count) {
    var mark = wideMetric(row);
    if (!mark || count <= 1) {
      wideSqueeze(row);
      return;
    }
    row.addClass('nova-plus__row--scroll nova-plus__row--pair');
    row.parent().addClass('nova-plus__group--scroll');
    var outer = mark.high;
    row.children().each(function () {
      var css = window.getComputedStyle ? window.getComputedStyle(this) : this.currentStyle;
      var height = this.getBoundingClientRect().height || mark.high;
      if (css) height += (parseFloat(css.marginTop) || 0) + (parseFloat(css.marginBottom) || 0);
      if (height > outer) outer = height;
    });
    row.css('height', Math.ceil(outer * count) + 'px');
    wideDragBind(row, 'x');
  }

  function widePair(row) {
    wideBand(row, WIDE_MAX_LINES);
  }

  function wideSqueeze(row) {
    row.removeClass('nova-plus__row--pair').css('height', '');
    row.addClass('nova-plus__row--scroll');
    row.parent().addClass('nova-plus__group--scroll');
    wideDragBind(row, 'x');
  }

  var wide_refit_timers = [];
  var wide_refit_bound = false;
  var wide_refit_frame = null;
  var wide_refit_viewport = '';

  function wideRefitSoon() {
    if (wide_refit_frame !== null) return;
    var frame = window.requestAnimationFrame || function (callback) { return setTimeout(callback, 16); };
    wide_refit_frame = frame(function () { wide_refit_frame = null; wideRefitRun(); });
  }

  function wideNoteFit() {
    if (!ui.root || !ui.root.hasClass('nova-plus') || !ui.list || !ui.hero_box) return;
    var note = ui.list.find('.nova-note').first();
    if (!note.length) return;
    if (ui_open === 'source' || !shown(note[0])) return;
    try {
      var have = parseFloat(note.attr('data-nova-note-lift')) || 0;
      var hero = ui.hero_box[0].getBoundingClientRect();
      var box = note[0].getBoundingClientRect();
      if (!hero.height || !box.height) return;
      var gap = 12;
      var want = Math.ceil(hero.bottom + gap - box.top) + have;
      if (want < 0) want = 0;
      if (Math.abs(want - have) < 3) return;
      if (want > 0) note.attr('data-nova-note-lift', want).css('margin-top', want + 'px');
      else note.removeAttr('data-nova-note-lift').css('margin-top', '');
    } catch (e) {}
  }

  function wideRefitRun(orienting) {
    try {
      var viewport=window.innerWidth+':'+window.innerHeight;
      var resized=orienting || wide_refit_viewport && wide_refit_viewport!==viewport;
      wide_refit_viewport=viewport;
      if (ui_open !== 'source') wideFit();
      else if (ui.list && ui.list.length) {
        var strip = ui.list.parent();
        var keep = parseFloat(strip.attr('data-nova-source-shift'));
        if (isFinite(keep)) {
          var have = parseFloat(strip[0].style.top) || 0;
          if (Math.round(have) !== Math.round(keep)) {
            strip.css({ position: 'relative', top: keep ? keep + 'px' : '' });
          }
        }
      }
      wideNoteFit();
      if (ui.list && ui.list.hasClass('nova__list--row')) {
        var position = wideDragNow(ui.list, 'x');
        var clamped = wideDragClamp(ui.list, 'x', position);
        if (position !== clamped) wideRowShift(ui.list, clamped);
      }
      if(resized && serial && !ui_open && inSkin()){
        if(episodeSeat()?.externalReturn && restorePlayedEpisode())return;
        var focus=ui.list?.[0]?.querySelector('.nova-card[aria-current="true"]');
        if(focus && !wideFollowEpisode(focus) && Lampa.Controller.enabled()?.name==='content')scrollTo(focus,true);
      }
    } catch (e) {}
  }

  function wideRefitWatch() {
    if (!ui.hero_box) return;
    try {
      ui.hero_box.find('img').each(function () {
        if (this.getAttribute('data-nova-refit')) return;
        this.setAttribute('data-nova-refit', '1');
        $(this).on('load', wideRefitSoon);
      });
    } catch (e) {}
  }

  function wideRefit() {
    while (wide_refit_timers.length) {
      try { clearTimeout(wide_refit_timers.pop()); } catch (e) {}
    }
    // Content wraps in CSS. Refit once per frame; images and viewport changes
    // request another pass only when something actually changes.
    wideRefitSoon();
    wideRefitWatch();
    if (wide_refit_bound) return;
    wide_refit_bound = true;
    var orientationRefit = function () {
      try {
        if (ui.rows && !ui.rows.attr('data-nova-source-height')) ui.rows.css({ height: '', minHeight: '' });
        if (ui.rows && ui.rows[0]) ui.rows[0].getBoundingClientRect();
      } catch (e) {}
      wideRefitRun(true);
      [90, 260, 620].forEach(function (delay) {
        try { wide_refit_timers.push(setTimeout(function(){wideRefitRun(true);}, delay)); } catch (e) {}
      });
    };
    try { $(window).on('resize', wideRefitSoon).on('orientationchange', orientationRefit); } catch (e) {}
    document.addEventListener('minimal:interface-size',function(){if(ui.root && ui.root[0] && document.documentElement.contains(ui.root[0])){wideRows();wideRefitSoon();}});
    try {
      if (window.visualViewport) $(window.visualViewport).on('resize', orientationRefit);
    } catch (e) {}
  }

  function wideFit() {
    if (!ui.rows || !wideOn()) return;
    ui.rows.css({ height: '', minHeight: '' });
    ui.rows.find('.nova-plus__row').each(function () {
      var row = $(this);
      row.removeClass('nova-plus__row--scroll nova-plus__row--pair').css('height', '');
      wideRowShift(row, 0);
    });
    ui.rows.find('.nova-plus__group').removeClass('nova-plus__group--scroll');
    var drop = ui.rows.find('.nova-drop');
    if (drop.length) wideDropFit(drop);
  }

  var wide_hold_spacer = null;
  var wide_book_h = 0;

  function wideStash(panel) {
    var blocks = panel.children('.nova-plus__group');
    if (!blocks.length) return;
    var height = 0;
    try {
      blocks.each(function () {
        var css = window.getComputedStyle ? window.getComputedStyle(this) : null;
        var h = this.getBoundingClientRect().height || 0;
        if (css) h += (parseFloat(css.marginTop) || 0) + (parseFloat(css.marginBottom) || 0);
        height += h;
      });
    } catch (e) {}
    wide_hold = blocks.detach();
    if (height > 0) {
      wide_hold_spacer = $('<div class="nova-plus__hold-spacer" aria-hidden="true"></div>')
        .css({ height: Math.ceil(height) + 'px', visibility: 'hidden', pointerEvents: 'none' });
      panel.append(wide_hold_spacer);
    }
  }

  function wideUnstash(panel) {
    if (wide_hold_spacer) {
      try { wide_hold_spacer.remove(); } catch (e) {}
      wide_hold_spacer = null;
    }
    if (!wide_hold || !wide_hold.length) return;
    var bar = panel.children('.nova-plus__bar').first();
    if (!bar.length) panel.prepend(wide_hold);
    else if (widePosBottom()) wide_hold.insertBefore(bar);
    else wide_hold.insertAfter(bar);
    wide_hold = null;
  }

  function widePaneShift(pane, value) {
    if (!pane || !pane.length) return;
    pane.attr('data-nova-y', value);
    try {
      var css = value ? 'translate3d(0,' + value + 'px,0)' : '';
      pane[0].style['-webkit-transform'] = css;
      pane[0].style.transform = css;
    } catch (e) {}
  }

  function wideDropPane(drop) {
    var pane = drop.children('.nova-plus__pane').first();
    if (pane.length) return pane;
    pane = $('<div class="nova-plus__pane"></div>');
    drop.children().appendTo(pane);
    drop.append(pane);
    return pane;
  }

  function wideDropFit(drop) {
    if (!drop || !drop.length) return;
    drop.removeClass('nova-plus__drop--scroll').css({ maxHeight: '', height: '' });
    widePaneShift(wideDropPane(drop), 0);
  }

  function widePaneFollow(node) {
    if (!node) return false;
    var drop = $(node).closest('.nova-plus__drop--scroll');
    if (!drop.length) return false;
    var pane = drop.children('.nova-plus__pane').first();
    if (!pane.length) return false;
    try {
      var frame = drop[0].getBoundingClientRect();
      var box = node.getBoundingClientRect();
      var shift = parseFloat(pane.attr('data-nova-y')) || 0;
      var pad = 10;
      var limit = wideDragLimit(drop, 'y');
      var next = shift;
      if (box.top - pad < frame.top) next = shift + (frame.top - box.top) + pad;
      else if (box.bottom + pad > frame.bottom) next = shift - (box.bottom - frame.bottom) - pad;
      next = Math.round(Math.max(limit, Math.min(0, next)));
      if (next !== shift) widePaneShift(pane, next);
    } catch (e) {}
    return true;
  }

  function wideDrop() {
    if (!ui.rows) return;
    var previous = ui.rows.find('.nova-drop').first();
    var same = previous.attr('data-nova-menu') === ui_open;
    var opening = wideSwapOn() && !same;
    var shift = same ? (parseFloat(previous.children('.nova-plus__pane').attr('data-nova-y')) || 0) : 0;
    var manual = same && previous.attr('data-nova-manual') === '1';
    var noteNode = ui.root && ui.root.find('.nova-note').first();
    var noteState = !!(noteNode && noteNode.length);
    if (noteNode && noteNode.length) noteNode.css('display', wideSwapOn() ? 'none' : '');
    if (ui.root) ui.root.toggleClass('nova-plus--note-source', noteState && wideSwapOn());
    var panel = ui.rows.children('.nova-plus__panel').first();
    if (!panel.length) return;

    if (opening && ui.rows) ui.rows.css('min-height', '');
    if (opening && !wide_book_h) {
      try { wide_book_h = ui.rows[0].getBoundingClientRect().height || 0; } catch (e) { wide_book_h = 0; }
    }

    ui.rows.find('.nova-drop').remove();
    if (ui_open === 'source') sourceRow();
    else if (ui_open === 'jump') jumpRow();
    else if (extra_menu && ui_open === extra_menu.key) extraRow();
    var createdDrop = ui.rows.children('.nova-drop').last();
    if (createdDrop.length) createdDrop.appendTo(panel);

    if (!wideSwapOn()) {
      panel.removeAttr('data-nova-reserve').css('min-height', '');
      if (ui.rows) ui.rows.css({ minHeight: '', height: '' }).removeAttr('data-nova-source-height');
      clearTimeout(wide_hold_timer);
      wide_hold_timer = null;
      wide_book_h = 0;
    }

    var noteState = !!(ui.list && ui.list.find('.nova-note').length);
    panel.toggleClass('nova-plus__panel--swap', wideSwapOn());
    panel.toggleClass('nova-plus__panel--note-source', wideSwapOn() && noteState);

    panel.removeClass('nova-plus__panel--overlay');

    var bar = panel.children('.nova-plus__bar').first();
    if (bar.length && widePosBottom()) {
      if (wideSwapOn()) panel.prepend(bar);
      else panel.append(bar);
    }

    var drop = panel.children('.nova-drop').first();
    if (!drop.length) return;
    if (bar.length) drop.insertAfter(bar);
    drop.attr('data-nova-menu', ui_open);
    if (manual) drop.attr('data-nova-manual', '1');
    widePaneShift(wideDropPane(drop), shift);
    drop.css({ position: '', top: '', left: '', right: '' });
    wideDropFit(drop);

  }

  function wideRows() {
    var sig = wideSign();

    if (wide_sig === sig && ui.rows.children('.nova-plus__panel').length) return wideTouch();
    wide_sig = sig;
    wideMark();

    ui.rows.empty();
    var panel = $('<div class="nova-plus__panel"></div>');
    ui.rows.append(panel);
    chip_actions = {};
    wide_hold = null;

    var bar = $('<div class="nova-toolbar nova-plus__bar"></div>');
    if (!widePosBottom()) panel.append(bar);
    panel.toggleClass('nova-plus__panel--bottom', widePosBottom());

    var tool = function (key, title, value, extra, enter, long) {
      if (title) bar.append($('<div class="nova-toolbar__label"></div>').text(title));
      var box = chip(key, value, extra);
      if (title) box.attr({'aria-label':title,title:title,'data-nova-label':title});
      chip_actions[key] = { enter: enter, long: long || null };
      bind(box, enter, long || null);
      bar.append(box);
      return box;
    };

    var group = function (title, name) {
      var block = $('<div class="nova-plus__group"></div>');
      if (name) block.attr('data-nova-group', name);
      if (title) block.append($('<div class="nova-plus__label"><span class="nova-plus__name"></span></div>').find('.nova-plus__name').text(title).end());
      var row = $('<div class="nova-plus__row"></div>');
      block.append(row);
      panel.append(block);
      return row;
    };

    var put = function (row, key, title, sub, extra, enter, long) {
      var box = wideChip(key, title, sub, extra);
      chip_actions[key] = { enter: enter, long: long || null };
      bind(box, enter, long || null);
      row.append(box);
      return box;
    };

    var seasonControl=function(key,value,open,row){
      var control=tool(key,'',value,{icon:ICON.season},open);
      control.attr('data-nova-season-control',key);
      control.attr({role:'button',tabindex:'0','aria-haspopup':'dialog'});
      control.on('keydown.novaSeason keyup.novaSeason',function(event){
        if(!['Enter',' '].includes(event.key))return;
        event.preventDefault();event.stopPropagation();
        if(event.type==='keydown' && !event.repeat)open();
      });
      if(row)row.append(control);
      return control;
    };

    var compactGroup=function(name,title,row){
      var options=groups[name],selected=options.items.filter(function(item){return item.selected;})[0] || options.items[0];
      var open=function(){
        var choices=aniNetChoices(name,options.items,function(item){return displaySeason(sourceSeason(item));});
        var ranking=name==='voice'?aniNetVoices(choices):{items:choices};
        Lampa.Select.show({title:title,items:ranking.items.map(function(item){
          var percent=ranking.percent && ranking.percent.get(item);
          return {title:item.title,subtitle:name==='season' && item.seasonKnown!==false?wideSeasonCaption(sourceSeason(item)):'',aniNetPercent:percent,selected:!!item.selected,index:typeof item.index==='number'?item.index:options.items.indexOf(item)};
        }),
          onDraw:function(node,item){aniNetChoiceDraw(name,node,item);},
          onSelect:function(item){Lampa.Select.hide();ui_focus=name;contentEnable();wideChooseOption(name,item.index,name);restoreFocus(false);},
          onBack:function(){Lampa.Select.hide();ui_focus=name;contentEnable();restoreFocus(false);}});
      };
      if(name==='season'){
        var control=seasonControl(name,selected.title,open,row);
        if(selected.seasonKnown!==false)wideSeasonCaption(sourceSeason(selected),control);
      }else tool(name,title,toolbarVoice(selected.title),{},open).attr('aria-label',title+' · '+selected.title);
    };

    if(serial && !nav){
      var viewLabel=viewMode()==='list'?lampaViewText("Показать плиткой"):lampaViewText("Показать списком");
      tool('view','','',{plain:true,icon:ICON[viewMode()==='list'?'grid':'list']},function(){
        save(viewKey(),viewMode()==='list'?'grid':'list');lockFocus('view');redraw();
      }).addClass('nova-chip--view-icon').attr({'aria-label':viewLabel,title:viewLabel,'data-current-view':viewMode()}).find('svg').attr('aria-hidden','true');
    }
    if(serial && !nav && viewMode()==='grid'){
      var directionLabel=wideRow()?lampaViewText("Показать серии вертикально"):lampaViewText("Показать серии горизонтально");
      var directionIcon=wideRow()?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16M8 8l-4 4 4 4m8-8 4 4-4 4"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16m-4-12 4-4 4 4m-8 8 4 4 4-4"/></svg>';
      tool('direction','','',{plain:true,icon:directionIcon},function(){save(WIDE_LAYOUT_KEY,wideRow()?'grid':'row');lockFocus('direction');redraw();})
        .addClass('nova-chip--view-icon').attr({'aria-label':directionLabel,title:directionLabel,'data-current-direction':wideRow()?'horizontal':'vertical'}).find('svg').attr('aria-hidden','true');
    }
    if(sourceList().length){
      tool('source',text('nova_source','nova_plus_source'),'',{},function(){
        sourceMenu();
      });
    }

    var voices=groups.voice?.items || [];
    var placeholder=voices.length===1 && /^не\s+требуется$/i.test(String(voices[0].title || '').trim());
    if(voices.length && !placeholder)compactGroup('voice',groups.voice.title || label('nova_plus_voices'));

    var continuations=kodikSeasons(),part=currentContinuation();
    if(wideAnimeCurrent() || continuations && !wideAnimePending()){
      var activeArc=part || wideAnimeCurrent() || {number:1,count:continuations.count};
      var seasonOptions=wideAnimeCurrent()?wide_anime.groups:continuations.groups || [{number:1,count:continuations.count}];
      if(continuations){
        // Metadata may settle before this provider component is patched.
        // Capture the visible base groups before assigning continuation labels.
        if(wideAnimeCurrent())continuations.groups=wide_anime.groups;
        seasonOptions=seasonOptions.concat(continuations.parts.map(function(entry){return continuationArc(continuations,entry);}));
      }
      seasonOptions=aniNetChoices('season',seasonOptions,function(entry){return entry.part?0:entry.number;});
      var chooseArc=function(entry){
        if(entry.number===activeArc.number)return restoreFocus(false);
        if(continuations && (entry.part || part)){
          if(!entry.part){continuations.baseSelection=entry.number;wide_anime.selected=entry.number;}
          ui_focus='anime-season';
          switchStart('season');lockFocus(ui_focus);
          continuations.select(entry.part);
          return;
        }
        wide_anime.selected=entry.number;
        if(continuations)continuations.baseSelection=entry.number;
        wide_sig='';ui_focus='anime-season';redraw();
      };
      var arcTitle=function(arc){return Number(arc.number)===0?lampaViewText("Спецвыпуски"):lampaViewText("Сезон {0}",[arc.number]);};
      var arcCount=function(arc){return Number(arc.count)>0?wideCount(arc.count):'';};
      seasonControl('anime-season',arcTitle(activeArc),function(){
          Lampa.Select.show({title:label('nova_plus_seasons')+' · '+seasonOptions.length,items:seasonOptions.reduce(function(options,g,index){
            var previous=index?seasonOptions[index-1]:null;
            if(continuations && (!previous || !!previous.part!==!!g.part || g.part && previous.part && previous.part.season!==g.part.season)){
              var heading=g.part?(g.part.section || lampaViewText("Продолжение")):lampaViewText("Основной сериал");
              var header=$('<div class="settings-param-title minimal-season-section"><span></span></div>');
              header.find('span').text(heading);
              options.push({title:header.find('span').html(),separator:true});
            }
            options.push({title:arcTitle(g),subtitle:arcCount(g),arc:g,selected:g.number===activeArc.number});
            return options;
          },[]),onFullDraw:function(scroll){
            var entries=scroll.body().find('.settings-param-title');
            entries.addClass('minimal-season-section');
           },onDraw:function(node,item){aniNetChoiceDraw('anime-season',node,item);},
            onSelect:function(entry){Lampa.Select.hide();ui_focus='anime-season';contentEnable();chooseArc(entry.arc);},
            onBack:function(){Lampa.Select.hide();ui_focus='anime-season';contentEnable();restoreFocus(false);}});
      });
    }else if (!wideAnimePending() && showSeasonGroup()) {
      if(serial)compactGroup('season',groups.season.title || label('nova_plus_seasons'));
      else if(groups.season.items.length>4)compactGroup('season',groups.season.title || label('nova_plus_seasons'),group('','season'));
      else {
        var seasons=group('','season');
        aniNetChoices('season',groups.season.items,function(item){return displaySeason(sourceSeason(item));}).forEach(function (item) {
          var index = typeof item.index === 'number' ? item.index : groups.season.items.indexOf(item);
          var key = 'season:' + index;
          put(seasons, key, partTitle(item.title), '', { active: !!item.selected, plain: true }, function () {
            wideChooseOption('season', index, key);
          });
        });
      }
    }

    if (!serial && !nav && items.length > 1) {
      var selectedMovie = pickResume(items);
        tool('movievoice',label('nova_plus_voices'),toolbarVoice(selectedMovie && selectedMovie.title),{},function(){
          Lampa.Select.show({title:label('nova_plus_voices'),items:items.filter(function(item){return !item.folder && !item.soon && !item.unassigned;}).map(function(item){return {title:esc(item.title),subtitle:shortQuality(item.quality),selected:item===selectedMovie,file:item};}),
            onDraw:function(node,entry){onlineChoiceDraw(node,entry);node.addClass('pt-movie-voice-option');},
            onSelect:function(entry){Lampa.Select.hide();contentEnable();chooseMovie(entry.file);},
            onBack:function(){Lampa.Select.hide();ui_focus='movievoice';contentEnable();restoreFocus(false);}});
        });
    }

    extras.forEach(function (entry, index) {
      var origin = entry.node;
      tool('extra:' + index, entry.label, entry.value, {}, function () { openExtra(index); }, function () {
        try { origin.trigger('hover:long'); } catch (e) {}
      });
    });

    if (widePosBottom()) panel.append(bar);
    // Movie parts retain their original row.
    panel.children('[data-nova-group=season]').insertAfter(bar);

    wideTouch();
  }

  function wideResetButton() {
    if (!root) return null;
    var box = root.find('.filter--reset').first();
    return box.length ? box : null;
  }

  function wideResetable() {
    if (wideResetButton() || wideReverse() || wideRow()) return true;
    return !!(groups.season || groups.voice || (groups.sort && groups.sort.length));
  }

  function wideHostReset() {
    if (!filter || !filter.nova_sets) return false;
    var list = filter.nova_sets.filter || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].reset) return true;
    return false;
  }

  function wideReset() {
    save(WIDE_ORDER_KEY, 'straight');
    save(WIDE_LAYOUT_KEY, 'grid');
    var box = wideResetButton();
    if (box) {
      try { box.trigger('hover:enter'); return; } catch (e) {}
    }
    if (filter && typeof filter.onSelect === 'function' && wideHostReset()) {
      ui_open = '';
      refreshCollection();
      lockFocus('reset');
      switchStart('reset');
      keepAlive(function () { filter.onSelect('filter', { reset: true }); });
      return;
    }
    lockFocus('reset');
    redraw();
  }

  function wideDropFrame() {
    try { if (ui.root) ui.root.remove(); } catch (e) {}
    ui = {};
    wide_sig = '';
    signature = '';
  }

  function wideItems() {
    var out = [];
    if (!inSkin()) return out;
    ui.rows.find('.selector').each(function () { if (shown(this)) out.push(this); });
    return out;
  }

  function wideNoteNodes() {
    var out = [];
    if (!inSkin() || !ui.list) return out;
    ui.root.find('.nova-note .nova-btn.selector,.pt-source-match.selector').each(function () { if (shown(this)) out.push(this); });
    return out;
  }

  function wideListNodes() {
    var out = [];
    if (!inSkin()) return out;
    ui.list.find('.nova-card.selector').each(function () { if (shown(this)) out.push(this); });
    if (!out.length) out = wideNoteNodes();
    return out;
  }

  function wideStep(nodes, dir) {
    if (!nodes.length || !last) return null;
    var from = last.getBoundingClientRect();
    if (!from.width && !from.height) return null;
    var mid = from.left + from.width / 2;
    var tol = Math.max(6, from.height / 2);
    var candidates = [];
    var line = null;
    var i, box, edge;

    for (i = 0; i < nodes.length; i++) {
      if (nodes[i] === last) continue;
      box = nodes[i].getBoundingClientRect();
      if (!box.width && !box.height) continue;
      if (dir === 'up') {
        if (box.bottom > from.top + tol) continue;
        edge = box.bottom;
        if (line === null || edge > line) line = edge;
      } else {
        if (box.top < from.bottom - tol) continue;
        edge = box.top;
        if (line === null || edge < line) line = edge;
      }
      candidates.push({node:nodes[i],edge:edge,center:box.left + box.width / 2});
    }
    if (line === null) return null;

    var best = null;
    var gap = 0;
    for (i = 0; i < candidates.length; i++) {
      var candidate = candidates[i];
      if (Math.abs(candidate.edge - line) > tol) continue;
      var dist = Math.abs(candidate.center - mid);
      if (best === null || dist < gap) {
        best = candidate.node;
        gap = dist;
      }
    }
    return best;
  }

  function wideLineHead(node, prev) {
    try {
      var a = node.getBoundingClientRect();
      var b = prev.getBoundingClientRect();
      if ((!a.width && !a.height) || (!b.width && !b.height)) return false;
      var tol = Math.max(4, a.height / 2);
      return b.top < a.top - tol || b.left > a.left;
    } catch (e) {}
    return false;
  }

  function wideRowSide(dir) {
    if (!last) return null;

    var row = $(last).closest('.nova-plus__row,.nova-plus__bar,.nova-drop,.nova-note__actions');
    if (!row.length) return null;

    var nodes = [];
    row.find('.selector').each(function () { if (shown(this)) nodes.push(this); });
    var from = last.getBoundingClientRect();
    if (!from.width && !from.height) return null;

    var midY = from.top + from.height / 2;
    var midX = from.left + from.width / 2;
    var tolY = Math.max(6, from.height * 0.58);
    var best = null;
    var gap = Infinity;
    nodes.forEach(function (node) {
      if (node === last) return;
      var box = node.getBoundingClientRect();
      if (!box.width && !box.height) return;
      var y = box.top + box.height / 2;
      var x = box.left + box.width / 2;
      if (Math.abs(y - midY) > tolY) return;
      var distance = dir === 'right' ? x - midX : midX - x;
      if (distance < -tolY) return;
      if (distance < gap) {
        best = node;
        gap = distance;
      }
    });
    return best;
  }

  function wideOpenRow() {
    if (!inSkin() || !ui_open) return null;
    var row = ui.rows.find('.nova-drop').first();
    return row.length ? row : null;
  }

  function wideDropNodes() {
    var row = wideOpenRow();
    if (!row) return [];
    var out = [];
    row.find('.selector').each(function () { if (shown(this)) out.push(this); });
    return out;
  }

  function wideDropSide(dir) {
    var row = wideOpenRow();
    if (!row || !last || !row.find(last).length) return null;
    return wideRowSide(dir);
  }

  function wideEntry() {
    var row = wideOpenRow();
    if (!row) return null;
    var active = row.find('.nova-chip--active')[0];
    if (active && shown(active)) return active;
    var seat = null;
    row.find('.selector').each(function () { if (!seat && shown(this)) seat = this; });
    return seat;
  }

  function heroFocused() {
    if (!inSkin() || !last || !ui.hero_box) return false;
    return ui.hero_box.find(last).length > 0;
  }

  function wideHeroButtons() {
    var out = [];
    if (!ui.hero_box) return out;
    var buttons=ui.hero_box.find('.nova-btn.selector');
    buttons.each(function () { if (shown(this)) out.push(this); });
    return out;
  }

  function wideToHero(nearest) {
    var buttons = wideHeroButtons();
    if (!buttons.length) return false;
    lockRelease();
    return focusNode(nearest ? buttons[buttons.length - 1] : buttons[0]);
  }

  function wideToHeroNear(node) {
    var buttons = wideHeroButtons();
    if (!buttons.length) return false;
    var seat = null;
    try {
      var from = node ? node.getBoundingClientRect() : null;
      if (from && (from.width || from.height)) {
        var mid = from.top + from.height / 2;
        var gap = 0;
        buttons.forEach(function (button) {
          var box = button.getBoundingClientRect();
          if (!box.width && !box.height) return;
          var dist = Math.abs(box.top + box.height / 2 - mid);
          if (seat === null || dist < gap) {
            seat = button;
            gap = dist;
          }
        });
      }
    } catch (e) { seat = null; }
    if (!seat) seat = buttons[buttons.length - 1];
    lockRelease();
    return focusNode(seat);
  }

  function wideToMenu() {
    try { Lampa.Controller.toggle('menu'); } catch (e) {}
    return true;
  }

  function wideToRows(bottom) {
    var nodes = wideItems();
    if (!nodes.length) return false;

    var active = null;
    if (!bottom) {
      var marked = ui.rows.find('.nova-chip--active')[0];
      if (marked && shown(marked)) active = marked;
    }
    if (!active) {
      var edge = null;
      nodes.forEach(function (node) {
        var box = node.getBoundingClientRect();
        if (edge === null) { edge = box.top; active = node; return; }
        if (bottom ? box.top > edge : box.top < edge) { edge = box.top; active = node; }
      });
    }
    if (!active) active = nodes[0];

    lockRelease();
    return focusNode(active);
  }

  function wideResumeCard() {
    var target = pickResume(items);
    if (target && target.card && target.card.length && shown(target.card)) return target.card;
    var first = ui.list.find('.nova-card.selector').first();
    if (first.length) return first;
    var seat=wideNoteNodes();
    return seat.length?$(seat[0]):null;
  }

  function wideDown() {
    if (!inSkin()) return false;

    var drop = wideOpenRow();
    if (drop && last && drop.find(last).length) {
      var belowDrop = wideStep(wideDropNodes(), 'down');
      if (belowDrop) return focusNode(belowDrop);
      var sourceButton = wideSourceChip();
      if (sourceButton && sourceButton.length) {
        try { sourceButton.trigger('hover:enter'); } catch (e) {}
      }
      var episode = wideResumeCard();
      if (episode) return focusNode(episode);
      return true;
    }

    if (heroFocused()) {
      var resume = wideResumeCard();
      if (!resume) return false;
      lockRelease();
      return focusNode(resume);
    }

    if (rowsFocused()) {
      var below = wideStep(wideItems(), 'down');
      if (below) return focusNode(below);
      if(centeredWatchLayout() && wideToHero(false))return true;
      var seats = wideNoteNodes();
      if (seats.length) {
        lockRelease();
        return focusNode(wideStep(seats, 'down') || seats[0]);
      }
      var target = wideResumeCard();
      if (!target) return false;
      lockRelease();
      return focusNode(target);
    }

    if (listFocused()) {
      var card = wideStep(wideListNodes(), 'down');
      if (card) return focusNode(card);
      return true;
    }

    return false;
  }

  function wideUp() {
    if (!inSkin()) return false;

    var drop = wideOpenRow();
    if (drop && last && drop.find(last).length) {
      var aboveDrop = wideStep(wideDropNodes(), 'up');
      if (aboveDrop) return focusNode(aboveDrop);
      var source = wideSourceChip();
      if (source && source.length && shown(source[0])) return focusNode(source[0]);
      return true;
    }

    if (listFocused()) {
      var card = wideStep(wideListNodes(), 'up');
      if (card) return focusNode(card);
      return centeredWatchLayout()?(wideToHero(true) || wideToRows(true)):(wideToRows(true) || wideToHero(true));
    }

    if(heroFocused() && centeredWatchLayout())return wideToRows(true);

    if (rowsFocused()) {
      var above = wideStep(wideItems(), 'up');
      if (above) return focusNode(above);
      return false;
    }

    return false;
  }

  function wideSide(dir) {
    if (!inSkin()) return false;

    if (heroFocused()) {
      var buttons = wideHeroButtons();
      var at = buttons.indexOf(last);
      if (dir === 'right') {
        if (at !== -1 && at + 1 < buttons.length) return focusNode(buttons[at + 1]);
        var source = wideSourceChip();
        if (source && source.length && shown(source[0])) {
          lockRelease();
          return focusNode(source[0]);
        }
        return wideToRows() || true;
      }
      if (at > 0) return focusNode(buttons[at - 1]);
      return wideToMenu();
    }

    var drop = wideOpenRow();
    if (drop && last && drop.find(last).length) {
      var dropNext = wideDropSide(dir);
      if (dropNext) return focusNode(dropNext);
      if (dir === 'left') {
        var sourceChip = wideSourceChip();
        if (sourceChip && sourceChip.length && shown(sourceChip[0])) return focusNode(sourceChip[0]);
      }
      return true;
    }

    if (rowsFocused()) {
      var next = wideRowSide(dir);
      if (next) return focusNode(next);
      var ownRow = $(last).closest('.nova-plus__row');
      var grouped = ownRow.length && ownRow.closest('[data-nova-group="season"],[data-nova-group="voice"]').length;
      if (grouped && dir === 'left') {
        var here = last.getBoundingClientRect();
        var leftmost = true;
        ownRow.find('.selector').each(function () {
          if (this === last) return;
          var box = this.getBoundingClientRect();
          if (!box.width && !box.height) return;
          var sameLine = Math.abs((box.top + box.height / 2) - (here.top + here.height / 2)) <= Math.max(6, here.height * .58);
          if (sameLine && box.left < here.left - 2) leftmost = false;
        });
        if (leftmost) return wideToHeroNear(last) || true;
        return true;
      }
      if (grouped) return true;
      if (dir === 'left') return wideToHeroNear(last) || true;
      return true;
    }

    if (listFocused()) {
      var seats = wideNoteNodes();
      if (seats.length && seats.indexOf(last) !== -1) {
        var step = wideRowSide(dir);
        if (step) return focusNode(step);
        if (dir === 'left') return wideToHeroNear(last) || true;
        return true;
      }
      try { if (window.Navigator && window.Navigator.canmove(dir)) return false; } catch (e) {}
      return true;
    }

    return true;
  }

  function wideSeen(node) {
    try {
      var clip = $(node).closest('.nova-plus__drop--scroll,.nova-plus__group--scroll');
      var target = clip.length ? clip[0] : node;
      var box = $(target).closest('.scroll');
      if (!box.length) return true;
      var frame = box[0].getBoundingClientRect();
      if (!frame.height) return true;
      var rect = target.getBoundingClientRect();
      if (!rect.height) return true;
      return rect.top >= frame.top - 1 && rect.bottom <= frame.bottom + 1;
    } catch (e) {}
    return true;
  }

  function widePageTop() {
    if (!ui.root || !ui.root.length) return false;
    var node = ui.root[0];
    try {
      var box = $(node).closest('.scroll');
      if (!box.length) return false;
      var top = node.getBoundingClientRect().top - box[0].getBoundingClientRect().top;
      if (top > -1) return false;
      var scroll = activeScroll(node);
      if (scroll) {
        scroll.update($(node), false);
        return true;
      }
      var body = box.find('.scroll__body').first();
      if (!body.length) return false;
      var style = body[0].style['-webkit-transform'] || body[0].style.transform || '';
      if (style.indexOf('translate') !== -1) {
        var pair = style.match(/-?[\d.]+px,\s*(-?[\d.]+)px/);
        var now = pair ? parseFloat(pair[1]) || 0 : 0;
        var next = Math.min(0, Math.round(now - top));
        body[0].style['-webkit-transform'] = 'translate3d(0px, ' + next + 'px, 0px)';
        body[0].style.transform = 'translate3d(0px, ' + next + 'px, 0px)';
      } else box[0].scrollTop = Math.max(0, box[0].scrollTop + top);
      return true;
    } catch (e) {}
    return false;
  }

  function widePanelNode(node) {
    try {
      if (node && ui.rows && ui.rows[0] && $.contains(ui.rows[0], node)) return true;
      if (node && ui.hero_box && ui.hero_box[0] && $.contains(ui.hero_box[0], node)) return true;
    } catch (e) {}
    return false;
  }

  function wideFollow(element) {
    if (!wideOn()) return false;
    var node = element instanceof jQuery ? element[0] : element;
    var drag = $(node).closest('[data-nova-drag]');
    if (drag.length) {
      if (drag.attr('data-nova-dragging') === '1') return true;
      if (drag.attr('data-nova-manual') === '1' && !pressNow()) return true;
      if (pressNow()) drag.removeAttr('data-nova-manual');
    }
    widePaneFollow(node);
    wideRowFollow(node);
    if (widePanelNode(node)) widePageTop();
    try {
      if (node && ui.rows && ui.rows[0] && $.contains(ui.rows[0], node)) return wideSeen(node);
    } catch (e) {}
    return wideFollowEpisode(node);
  }

  function wideFollowEpisode(node) {
    if (!wideRowOn()) return false;
    if (!ui.list || !ui.list.hasClass('nova__list--row')) return false;
    if (!node || !ui.list[0] || !$.contains(ui.list[0], node)) return false;
    try {
      var strip = ui.list.parent();
      var frame = (strip.length ? strip[0] : ui.list[0]).getBoundingClientRect();
      var box = node.getBoundingClientRect();
      var shift = parseFloat(ui.list.attr('data-nova-x')) || 0;
      // Rectangles reflect the current animation frame. Calculate visibility at
      // the requested transform so repeated refits cannot add the same offset.
      var transform=getComputedStyle(ui.list[0]).transform;
      var matrix=/^matrix(3d)?\(([^)]+)\)$/.exec(transform);
      var applied=matrix?Number(matrix[2].split(',')[matrix[1]?12:4]):transform==='none'?0:shift;
      var left=box.left+shift-applied,right=box.right+shift-applied;
      var pad = Math.round(frame.width * 0.08) + 20;
      var limit = Math.min(0, frame.width - ui.list[0].scrollWidth);
      var next = shift;
      if (left - pad < frame.left) next += frame.left-left+pad;
      else if (right + pad > frame.right) next -= right-frame.right+pad;
      next = Math.round(Math.max(limit, Math.min(0, next)));
      if (next === shift) return true;
      wideRowShift(ui.list, next);
    } catch (e) {}
    return true;
  }

  function wideStrip(list) {
    if (!wideOn() || !ui.list) return;
    if (wideRowOn() && !nav && list.length > 0) ui.list.addClass('nova__list--row');
    else ui.list.removeClass('nova__list--row');
    var strip = ui.list.parent();
    if (ui.list.hasClass('nova__list--row')) {
      wideDragBind(ui.list, 'x');
      strip.addClass('nova-plus__strip--clip');
    } else strip.removeClass('nova-plus__strip--clip');
    wideRowShift(ui.list, 0);
  }

  function wideSettings() {
    Lampa.SettingsApi.addParam({ component: 'nova_plus', param: { name: WIDE_LAYOUT_KEY, type: 'select', values: { grid: label('nova_plus_look_grid'), row: label('nova_plus_look_row') }, default: 'grid' }, field: { name: label('nova_plus_set_look'), description: label('nova_plus_set_look_descr') }, onChange: function () { redraw(); } });
    Lampa.SettingsApi.addParam({ component: 'nova_plus', param: { name: WIDE_ORDER_KEY, type: 'select', values: { straight: label('nova_plus_order_straight'), reverse: label('nova_plus_order_reverse') }, default: 'straight' }, field: { name: label('nova_plus_set_order'), description: label('nova_plus_set_order_descr') }, onChange: function () { redraw(); } });
    Lampa.SettingsApi.addParam({ component: 'nova_plus', param: { name: WIDE_META_KEY, type: 'trigger', default: true }, field: { name: label('nova_plus_set_meta'), description: label('nova_plus_set_meta_descr') }, onChange: function () { redraw(); } });
    Lampa.SettingsApi.addParam({ component: 'nova_plus', param: { name: WIDE_POS_KEY, type: 'select', values: { top: label('nova_plus_pos_top'), bottom: label('nova_plus_pos_bottom') }, default: 'top' }, field: { name: label('nova_plus_set_pos'), description: label('nova_plus_set_pos_descr') }, onChange: function () { redraw(); } });
  }

  var LOGO_CSS = ".nova-plus-root .nova-hero__title--logo>img.nova-logo--edge{-webkit-filter:drop-shadow(0 0 .02em rgba(255,255,255,.9)) drop-shadow(0 0 .06em rgba(255,255,255,.45)) drop-shadow(0 .04em .12em rgba(0,0,0,.5));filter:drop-shadow(0 0 .02em rgba(255,255,255,.9)) drop-shadow(0 0 .06em rgba(255,255,255,.45)) drop-shadow(0 .04em .12em rgba(0,0,0,.5))}";

  var LOGO_HOLD = '.nova-plus-root .nova-loading,.nova-plus-root .nova-note{width:100%;-webkit-box-flex:1;-webkit-flex:1 1 100%;-ms-flex:1 1 100%;flex:1 1 100%;min-width:0}'+
    '.nova-plus-root .nova-skeleton{width:100%;-webkit-box-flex:1;-webkit-flex:1 1 100%;-ms-flex:1 1 100%;flex:1 1 100%;min-width:0}'+
    '.nova-plus-root .nova-hero__title{min-height:2.3em}'+
    '.nova-plus-root .nova-hero__title--logo{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:end;-webkit-align-items:flex-end;-ms-flex-align:end;align-items:flex-end;min-height:2.3em}'+
    '.nova-plus-root .nova-hero__mark.nova-hero__title--logo{min-height:0}'+
    '@media screen and (max-width:580px){.nova-plus-root .nova-hero__title{min-height:2.1em}.nova-plus-root .nova-hero__title--logo{min-height:2.1em}}'+
    '.nova-plus-root .nova-skeleton--grid{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;margin:0 -.45em}'+
    '.nova-plus-root .nova-skeleton--grid .nova-skeleton__row{display:block;width:25%;margin:0 0 1em 0;padding:0 .45em;background:none;-webkit-border-radius:0;border-radius:0}'+
    '.nova-plus-root .nova-skeleton--grid .nova-skeleton__thumb{width:100%;height:0;padding-top:56%;-webkit-border-radius:.5em;border-radius:.5em}'+
    '.nova-plus-root .nova-skeleton--grid .nova-skeleton__body{padding:.5em .1em 0 .1em}'+
    '.nova-plus-root .nova-skeleton--grid .nova-skeleton__line{height:.8em;margin-bottom:.4em}'+
    '@media screen and (max-width:860px){.nova-plus-root .nova-skeleton--grid .nova-skeleton__row{width:33.3333%}}'+
    '@media screen and (max-width:580px){.nova-plus-root .nova-skeleton--grid .nova-skeleton__row{width:50%}}';

  var BADGE_CSS = [
    '.nova-plus-root .nova-chip__num{-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;font-size:.74em;line-height:1.4;opacity:.45;margin-left:.6em}',
    '.nova-plus-root .nova-chip.focus .nova-chip__num{opacity:.6}',
    '.nova-plus-root .nova__list--grid .nova-card__num{padding:.45em 0 0 .5em;font-size:1em}',
    '.nova-plus-root .nova__list--grid .nova-card__side{top:.45em;right:.95em;text-align:right}',
    '.nova-plus-root .nova__list--grid .nova-card__num>span,.nova-plus-root .nova__list--grid .nova-card__quality{display:inline-block;font-size:1em;font-weight:600;line-height:1.3;letter-spacing:.02em;padding:.1em .42em;-webkit-border-radius:.35em;border-radius:.35em;background:rgba(10,11,17,.62);-webkit-box-shadow:0 .12em .45em rgba(0,0,0,.4);box-shadow:0 .12em .45em rgba(0,0,0,.4);text-shadow:none;color:#fff}',
    '.nova-plus-root .nova__list--grid .nova-card__thumb:not(.nova-card__thumb--loaded) .nova-card__num>span,.nova-plus-root .nova__list--grid .nova-card__thumb--fallback .nova-card__num>span{background:rgba(10,11,17,.62);padding:.1em .42em;-webkit-box-shadow:0 .12em .45em rgba(0,0,0,.4);box-shadow:0 .12em .45em rgba(0,0,0,.4)}'
  ].join('');

  var WIDE_CSS = ".nova-plus-scope .explorer__files-body .scroll__body>.nova-plus-root.nova-plus,.nova-plus{display:-webkit-flex!important;display:-ms-flexbox!important;display:flex!important;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;-webkit-align-items:flex-start;-ms-flex-align:start;align-items:flex-start}.nova-plus>.nova__hero{-webkit-flex:0 0 41%;-ms-flex:0 0 41%;flex:0 0 41%;width:41%;max-width:41%;padding:0 1.6em 0 0}.nova-plus>.nova__rows{-webkit-flex:1 1 0%;-ms-flex:1 1 0%;flex:1 1 0%;width:59%;min-width:0;padding:.05em 0 0 0}.nova-plus>.nova-plus__strip{-webkit-flex:0 0 100%;-ms-flex:0 0 100%;flex:0 0 100%;width:100%;margin:1.05em 0 0 0;padding:.4em 0 .6em 1.05em;overflow:visible}.nova-plus>.nova-plus__strip--clip{overflow:hidden}.nova-plus .nova__list--row{-webkit-transition:-webkit-transform .25s;transition:transform .25s}.nova-skin-scope .explorer__files-body .scroll__body>.nova-plus-root,.z01-scope .explorer__files-body .scroll__body>.nova-plus-root{display:block!important}.nova-skin-scope .explorer__files-body .scroll__body>.nova-plus-root.nova-plus,.z01-scope .explorer__files-body .scroll__body>.nova-plus-root.nova-plus{display:-webkit-flex!important;display:-ms-flexbox!important;display:flex!important}.nova-plus-scope .explorer__files-body,.nova-plus-scope .explorer__files-body .scroll__content,.nova-plus-scope .explorer__files-body .scroll__body{-webkit-mask-image:none!important;mask-image:none!important}.nova-plus-scope .explorer__files-body .scroll__body{padding:0}.nova-plus .nova__rows,.nova-plus-root .nova-plus__panel,.nova-plus .nova-plus__group,.nova-plus .nova-plus__row{overflow:visible}body.nova-plus-fade .nova-plus .nova-hero__bg,body.nova-plus-fade .nova-plus .nova-hero__shade{-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 8%,#000 92%,transparent 100%),linear-gradient(180deg,transparent 0,#000 11%,#000 100%);mask-image:linear-gradient(90deg,transparent 0,#000 8%,#000 92%,transparent 100%),linear-gradient(180deg,transparent 0,#000 11%,#000 100%);-webkit-mask-composite:source-in;mask-composite:intersect}body.nova-plus-fade .nova-plus .nova-hero{-webkit-border-radius:0;border-radius:0;background:none}body.nova-plus-fade .nova-plus .nova-hero__body{padding-left:1.6em;padding-right:1.6em}body.nova-plus-fade .nova-plus .nova-hero__progress{left:0;right:0;bottom:0;-webkit-border-radius:0;border-radius:0}body.nova-plus-fade .nova-plus .nova-hero__season{margin-bottom:0}.nova-plus .nova-hero{min-height:0;margin:0;-webkit-border-radius:.95em;border-radius:.95em}.nova-plus .nova-hero__bg{position:relative;top:auto;left:auto;right:auto;bottom:auto;padding-top:58.5%}.nova-plus .nova-hero__bg img{position:absolute;top:0;left:0;width:100%;height:100%}.nova-plus .nova-hero__shade{background:-webkit-linear-gradient(bottom,rgba(10,11,17,.95) 0%,rgba(10,11,17,.56) 48%,rgba(10,11,17,0) 100%);background:linear-gradient(0deg,rgba(10,11,17,.95) 0%,rgba(10,11,17,.56) 48%,rgba(10,11,17,0) 100%)}.nova-plus .nova-hero__body{position:absolute;left:0;right:0;bottom:0;padding:1.05em 1.15em .9em 1.15em;max-width:100%;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-direction:column;-ms-flex-direction:column;flex-direction:column}.nova-plus .nova-hero--compact .nova-hero__body{position:relative;min-height:0;padding:1em 1.1em}.nova-plus .nova-hero__descr{display:none}.nova-plus .nova-hero__title{font-size:1.68em;margin-bottom:.42em;-webkit-line-clamp:1;max-width:72%}.nova-plus .nova-hero__title--logo{width:100%;max-width:100%;text-align:center}.nova-plus .nova-hero__title--logo>img{display:block;margin-left:auto;margin-right:auto;max-height:2.9em;max-width:86%;width:auto;-webkit-filter:drop-shadow(0 .15em .4em rgba(0,0,0,.5));filter:drop-shadow(0 .15em .4em rgba(0,0,0,.5))}.nova-plus .nova-hero__meta{position:absolute;top:.7em;right:.85em;left:auto;bottom:auto;z-index:3;margin:0;font-size:1em;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:nowrap;-ms-flex-wrap:nowrap;flex-wrap:nowrap;-webkit-align-items:center;-ms-flex-align:center;align-items:center;-webkit-justify-content:flex-end;-ms-flex-pack:end;justify-content:flex-end;max-width:62%}.nova-plus .nova-hero__meta>*{margin:0 0 0 .9em;padding:0;opacity:.92;white-space:nowrap;background:none!important;-webkit-box-shadow:none!important;box-shadow:none!important;text-shadow:0 .08em .28em rgba(0,0,0,.9)}.nova-plus .nova-hero__actions{margin:0;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;-webkit-align-items:center;-ms-flex-align:center;align-items:center;max-width:100%}.nova-plus .nova-hero__actions>.nova-btn{font-size:1.08em;padding:.56em 1.18em;margin:0 .55em .3em 0}.nova-plus .nova-hero__hint{-webkit-flex:0 1 auto;-ms-flex:0 1 auto;flex:0 1 auto;font-size:.98em;margin:0 0 .28em 0;min-width:0;white-space:nowrap;max-width:52%}.nova-plus .nova-hero__season{margin:.18em 0 0 .05em;font-size:.92em;opacity:.6}.nova-plus .nova-hero__progress{height:.28em}.nova-plus__group{margin:0 0 .72em 0}.nova-plus__label{display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-align-items:baseline;-ms-flex-align:baseline;align-items:baseline;font-size:.9em;letter-spacing:.1em;text-transform:uppercase;opacity:.45;margin:0 0 .38em .1em}.nova-plus__name{min-width:0;overflow:hidden;-o-text-overflow:ellipsis;text-overflow:ellipsis;white-space:nowrap}.nova-plus__total{-webkit-flex:0 0 auto;-ms-flex:0 0 auto;flex:0 0 auto;margin:0 0 0 .9em;letter-spacing:.03em;text-transform:none;white-space:nowrap}.nova-plus__row{display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap}.nova-plus .nova-plus__group--scroll{overflow:hidden}.nova-plus .nova-plus__row--scroll{-webkit-flex-wrap:nowrap;-ms-flex-wrap:none;flex-wrap:nowrap;-webkit-transition:-webkit-transform .25s;transition:transform .25s}.nova-plus .nova-plus__row--scroll>.nova-chip{-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;margin-bottom:0}.nova-plus .nova-plus__row--pair{-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;-webkit-flex-direction:column;-ms-flex-direction:column;flex-direction:column;-webkit-align-content:flex-start;-ms-flex-line-pack:start;align-content:flex-start}.nova-plus .nova-plus__row--pair>.nova-chip{margin-bottom:.38em}.nova-plus-root .nova-chip{-webkit-border-radius:.52em;border-radius:.52em;padding:.3em .8em;margin:0 .42em .38em 0;max-width:none;-webkit-align-items:center;-ms-flex-align:center;align-items:center;background:rgba(255,255,255,.08);-webkit-box-shadow:inset 0 0 0 .08em rgba(255,255,255,.06);box-shadow:inset 0 0 0 .08em rgba(255,255,255,.06)}.nova-plus-root .nova-chip__stack{display:block;min-width:0}.nova-plus-root .nova-chip__stack .nova-chip__label{display:block;font-size:1em;line-height:1.2;padding:0}.nova-plus-root .nova-chip__sub{display:block;font-size:.72em;line-height:1.2;opacity:.5;white-space:nowrap}.nova-plus-root .nova-chip__sub:empty:before{content:'\\00a0'}.nova-plus-root .nova-card__tag,.nova-plus-root .nova-card__tags>span,.nova-plus-root .nova-card__strip>span,.nova-plus-root .nova-card__head .nova-badge{background:rgba(10,11,17,.62)!important;-webkit-box-shadow:inset 0 0 0 .08em rgba(255,255,255,.08),0 .08em .28em rgba(0,0,0,.3);box-shadow:inset 0 0 0 .08em rgba(255,255,255,.08),0 .08em .28em rgba(0,0,0,.3)}.nova-plus-root .nova-chip.focus .nova-chip__sub{opacity:.65}.nova-plus-root .nova-chip--active{background:rgba(255,255,255,.16);-webkit-box-shadow:inset 0 0 0 .09em rgba(255,255,255,.45);box-shadow:inset 0 0 0 .09em rgba(255,255,255,.45)}.nova-plus-root .nova-chip--active.focus{-webkit-box-shadow:0 .2em .7em rgba(0,0,0,.4);box-shadow:0 .2em .7em rgba(0,0,0,.4)}.nova-plus-root>.nova__rows>.nova-toolbar{margin:0 0 .85em 0;padding-left:.55em}.nova-plus.nova-plus-root>.nova__rows>.nova-drop{position:absolute!important;visibility:hidden;pointer-events:none;margin:0 0 .85em 0;padding-left:1.55em}.nova-plus.nova-plus-root .nova-plus__panel>.nova-drop{visibility:visible;pointer-events:auto}.nova-plus__bar{-webkit-flex-wrap:nowrap;-ms-flex-wrap:nowrap;flex-wrap:nowrap;margin:0 0 .85em 0;overflow:hidden;padding-right:.4em}.nova-plus__bar .nova-toolbar__label{font-size:.9em;margin:0 .48em 0 0;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.nova-plus__bar .nova-chip{padding:.35em .75em;margin:0 .75em 0 0;font-size:.95em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.nova-plus__bar .nova-chip__label{font-size:1em}.nova-plus-root .nova__list>.nova-note{position:static!important;box-sizing:border-box;display:block!important;-webkit-flex:0 0 100%!important;-ms-flex:0 0 100%!important;flex:0 0 100%!important;width:100%!important;max-width:100%!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0 0 1em 0!important;padding:.7em 1em!important;overflow:visible!important;align-self:flex-start!important;transform:none!important;font-size:1em!important;line-height:1.25!important;z-index:1!important}.nova-plus-root .nova__list>.nova-note .nova-note__main{display:block!important;position:static!important;max-width:100%!important;width:100%!important;height:auto!important;margin:0!important;padding:0!important}.nova-plus-root .nova__list>.nova-note .nova-note__title{display:block!important;position:static!important;font-size:1.05em!important;line-height:1.25!important;margin:0 0 .35em 0!important;white-space:normal!important;overflow-wrap:anywhere!important}.nova-plus-root .nova__list>.nova-note .nova-note__text{display:block!important;position:static!important;font-size:.9em!important;line-height:1.3!important;margin:0 0 .6em 0!important;white-space:normal!important;overflow-wrap:anywhere!important}.nova-plus-root .nova__list>.nova-note .nova-note__actions{display:flex!important;position:static!important;flex-wrap:wrap!important;align-items:center!important;gap:.45em!important;margin:0!important;height:auto!important}.nova-plus-root .nova__list>.nova-loading,.nova-plus-root .nova__list>.nova-skeleton{-webkit-flex:0 0 100%;-ms-flex:0 0 100%;flex:0 0 100%;width:100%;max-width:100%;min-width:0;margin:0;padding:0 .55em}.nova-plus-root .nova__list>.nova-loading{-webkit-flex:1 1 auto;-ms-flex:1 1 auto;flex:1 1 auto;width:auto;max-width:none;padding:1.4em 1.6em;margin:0 .55em 1.1em .55em}.nova-plus-root .nova__list>.nova-skeleton{display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap}.nova-plus-root .nova__list>.nova-skeleton>.nova-skeleton__row{display:block;-webkit-flex:0 0 20%;-ms-flex:0 0 20%;flex:0 0 20%;width:20%;max-width:20%;margin:0;padding:0 .55em 1.1em .55em;background:none;-webkit-border-radius:0;border-radius:0}.nova-plus-root .nova__list>.nova-skeleton .nova-skeleton__thumb{width:100%;height:auto;padding-top:56.25%;-webkit-border-radius:.55em;border-radius:.55em}.nova-plus-root .nova__list>.nova-skeleton .nova-skeleton__body{padding:.55em 0 0 0}.nova-plus-root .nova__list>.nova-skeleton .nova-skeleton__line{height:.8em;margin-bottom:.45em}.nova-plus-root .nova-plus__pane{display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;-webkit-align-items:center;-ms-flex-align:center;align-items:center;-webkit-transition:-webkit-transform .25s;transition:transform .25s}.nova-plus-root .nova-plus__hold-spacer{-webkit-flex:0 0 100%;-ms-flex:0 0 100%;flex:0 0 100%;width:100%;visibility:hidden;pointer-events:none}.nova-plus-root .nova-plus__drop--scroll{overflow:hidden}.nova-plus-root .nova-drop{margin:0}.nova-plus-root .nova-plus__panel>.nova-drop{box-sizing:border-box;-webkit-align-items:flex-start;-ms-flex-align:start;align-items:flex-start}.nova-plus-root .nova-plus__pane{-webkit-flex:0 0 100%;-ms-flex:0 0 100%;flex:0 0 100%;min-width:0;width:100%}.nova-plus__panel--swap>.nova-drop{margin:0 0 .2em 0}.nova-plus__panel--swap>.nova-plus__group{display:none}.nova-plus__panel--overlay{position:relative}.nova-plus__panel--overlay>.nova-drop{z-index:4}.nova-plus__panel--note-source>.nova-drop{position:static!important;display:flex!important;visibility:visible;pointer-events:auto;width:100%;max-width:100%;height:auto!important;max-height:none;margin:.35em 0 .8em 0;padding-left:1em!important;z-index:auto}.nova-plus .nova__list>.nova-note{position:relative!important;box-sizing:border-box;display:block!important;flex:0 0 100%!important;width:100%!important;max-width:100%!important;min-width:0;min-height:0;margin:0 0 1em 0;padding:.7em 1em;overflow:visible!important;font-size:1em;line-height:1.25;z-index:1}.nova-plus .nova__list>.nova-note .nova-note__main{display:block;max-width:100%;margin:0;padding:0}.nova-plus .nova__list>.nova-note .nova-note__title{font-size:1.05em;line-height:1.25;margin:0 0 .35em 0;white-space:normal;overflow-wrap:anywhere}.nova-plus .nova__list>.nova-note .nova-note__text{font-size:.9em;line-height:1.3;margin:0 0 .6em 0;white-space:normal;overflow-wrap:anywhere}.nova-plus .nova__list>.nova-note .nova-note__actions{display:flex;flex-wrap:wrap;align-items:center;gap:.45em;margin:0}.nova-plus .nova__list>.nova-note .nova-btn{font-size:.95em;line-height:1.2;white-space:nowrap}.nova-plus-root .nova-note{position:relative!important;display:block!important;inset:auto!important;box-sizing:border-box!important;width:100%!important;max-width:100%!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0 0 1em 0!important;padding:.7em 1em!important;overflow:visible!important;transform:none!important;font-size:1em!important;line-height:1.25!important;z-index:1!important}.nova-plus-root .nova-note__main{position:static!important;display:block!important;width:100%!important;max-width:100%!important;height:auto!important;margin:0!important;padding:0!important}.nova-plus-root .nova-note__title{position:static!important;display:block!important;font-size:1.05em!important;line-height:1.25!important;margin:0 0 .35em 0!important;white-space:normal!important;overflow-wrap:anywhere!important}.nova-plus-root .nova-note__text{position:static!important;display:block!important;font-size:.9em!important;line-height:1.3!important;margin:0 0 .6em 0!important;white-space:normal!important;overflow-wrap:anywhere!important}.nova-plus-root .nova-note__actions{position:static!important;display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:.45em!important;height:auto!important;margin:0!important}.nova-plus-root:has(.nova-plus__panel--note-source) .nova-note,.nova-plus-root.nova-plus--note-source .nova-note{display:none!important}.nova-plus-root:not(.nova-plus)>.nova__list{display:block!important;position:static!important;box-sizing:border-box!important;-webkit-flex:0 0 100%!important;-ms-flex:0 0 100%!important;flex:0 0 100%!important;width:100%!important;max-width:100%!important;min-width:0!important;margin:1.05em 0 0 0!important;padding:0!important;transform:none!important;overflow:visible!important}.nova-plus-root:not(.nova-plus)>.nova__list.nova__list--grid{display:-webkit-flex!important;display:-ms-flexbox!important;display:flex!important;-webkit-flex-wrap:wrap!important;-ms-flex-wrap:wrap!important;flex-wrap:wrap!important;-webkit-align-items:stretch!important;-ms-flex-align:stretch!important;align-items:stretch!important}.nova-plus-root:not(.nova-plus)>.nova__list>.nova-note{display:block!important;position:static!important;float:none!important;width:100%!important;max-width:100%!important;margin:0 0 1em 0!important}:is(.nova-skin-root,.nova-plus-root)>.nova__rows>.nova-drop{position:static!important;display:flex!important;visibility:visible!important;pointer-events:auto!important;width:100%!important;max-width:100%!important;height:auto!important;max-height:none!important;margin:0 0 .8em 0!important;padding-left:1em!important;z-index:auto!important}:is(.nova-skin-root,.nova-plus-root) .nova__list>.nova-note{position:static!important;box-sizing:border-box;display:block!important;flex:0 0 100%!important;width:100%!important;max-width:100%!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0 0 1em 0!important;padding:.7em 1em!important;overflow:visible!important;transform:none!important;font-size:1em!important;line-height:1.25!important;z-index:1!important}:is(.nova-skin-root,.nova-plus-root) .nova__list>.nova-note .nova-note__main{display:block!important;position:static!important;width:100%!important;max-width:100%!important;height:auto!important;margin:0!important;padding:0!important}:is(.nova-skin-root,.nova-plus-root) .nova__list>.nova-note .nova-note__title{display:block!important;position:static!important;font-size:1.05em!important;line-height:1.25!important;margin:0 0 .35em 0!important;white-space:normal!important;overflow-wrap:anywhere!important}:is(.nova-skin-root,.nova-plus-root) .nova__list>.nova-note .nova-note__text{display:block!important;position:static!important;font-size:.9em!important;line-height:1.3!important;margin:0 0 .6em 0!important;white-space:normal!important;overflow-wrap:anywhere!important}:is(.nova-skin-root,.nova-plus-root) .nova__list>.nova-note .nova-note__actions{display:flex!important;position:static!important;flex-wrap:wrap!important;align-items:center!important;gap:.45em!important;margin:0!important;height:auto!important}:is(.nova-skin-root,.nova-plus-root) .nova__list>.nova-note .nova-btn{font-size:.95em!important;line-height:1.2!important;white-space:nowrap!important}.nova-plus__panel--bottom>.nova-plus__bar{margin:.35em 0 0 0}.nova-plus__panel--bottom>.nova-plus__group:last-of-type{margin-bottom:0}body:not(.nova-plus-focus-ring) .nova-plus-root .nova-chip.focus{background:#fff!important;color:#000!important;-webkit-box-shadow:none!important;box-shadow:none!important}body:not(.nova-plus-focus-ring) .nova-plus-root .nova-chip.focus .nova-chip__sub{opacity:.6}body:not(.nova-plus-focus-ring) .nova-plus-root .nova-chip.focus .nova-chip__badge{background:rgba(0,0,0,.12)!important;color:#000!important}body:not(.nova-plus-focus-ring) .nova-plus-root .nova-card--wide.focus .nova-card__body{background:#fff;color:#000;-webkit-border-radius:.45em;border-radius:.45em;padding:.3em .45em;margin:-.3em -.45em}body:not(.nova-plus-focus-ring) .nova-plus-root .nova-card--wide.focus .nova-card__descr,body:not(.nova-plus-focus-ring) .nova-plus-root .nova-card--wide.focus .nova-card__voice{opacity:.75}body:not(.nova-plus-focus-ring) .nova-plus-root .nova-card--wide.focus .nova-card__head .nova-badge{background:rgba(0,0,0,.12)!important;color:#000!important;-webkit-box-shadow:none!important;box-shadow:none!important}body:not(.nova-plus-focus-ring) .nova-plus-root .nova-card--wide.focus .nova-card__tags>span{background:rgba(0,0,0,.1)!important;-webkit-box-shadow:none!important;box-shadow:none!important}body:not(.nova-plus-focus-ring) .nova-plus-root .nova-card--wide.focus .nova-card__thumb{-webkit-box-shadow:0 0 0 .16em #fff;box-shadow:0 0 0 .16em #fff}.nova-plus-root .nova__list{display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;margin:0 -.55em;-webkit-transition:-webkit-transform .25s;transition:transform .25s}.nova-plus-root>.nova__list{padding:.4em 0 .6em .55em}.nova-plus-root .nova__list--row{-webkit-flex-wrap:nowrap;-ms-flex-wrap:none;flex-wrap:nowrap}.nova-plus-root .nova-card--wide{display:block;-webkit-flex:0 0 20%;-ms-flex:0 0 20%;flex:0 0 20%;width:20%;max-width:20%;margin:0;padding:0 .55em 1.1em .55em;background:none}.nova-plus-root .nova-card--wide.focus{background:none;color:inherit}.nova-plus-root .nova-card--wide .nova-card__thumb{position:relative;width:100%;height:auto;margin:0;padding-top:56.25%;overflow:hidden;-webkit-border-radius:.55em;border-radius:.55em;background:rgba(255,255,255,.07)}.nova-plus-root .nova-card--wide .nova-card__thumb img{position:absolute;top:0;left:0;width:100%;height:100%;-o-object-fit:cover;object-fit:cover}.nova-plus-root .nova-card--wide.focus .nova-card__thumb{-webkit-box-shadow:0 0 0 .16em #fff;box-shadow:0 0 0 .16em #fff}.nova-plus-root .nova-card--wide.focus .nova-card__thumb:after{content:\"\\25B6\";position:absolute;top:50%;left:50%;width:2em;height:2em;margin:-1em 0 0 -1em;z-index:3;-webkit-border-radius:50%;border-radius:50%;background:rgba(16,18,26,.55);color:#fff;font-size:1.05em;line-height:2em;text-align:center}.nova-plus-root .nova-card__tag{position:absolute;top:.4em;left:.45em;z-index:3;padding:.12em .4em;-webkit-border-radius:.3em;border-radius:.3em;font-size:.85em;font-weight:600;line-height:1.4}.nova-plus-root .nova-card__strip{position:absolute;left:.55em;right:.55em;bottom:.7em;padding-right:1.8em;z-index:2;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-justify-content:space-between;-ms-flex-pack:justify;justify-content:space-between;font-size:.8em;text-shadow:0 .06em .2em rgba(0,0,0,.75)}.nova-plus-root .nova-card__pct{font-weight:600}.nova-plus-root .nova-card__strip>span{padding:.1em .38em;-webkit-border-radius:.3em;border-radius:.3em;line-height:1.45;text-shadow:none}.nova-plus-root .nova-chip--stack{-webkit-align-items:flex-start;-ms-flex-align:start;align-items:flex-start}.nova-plus-root .nova-drop .nova-chip__badge{background:rgba(255,255,255,.2);-webkit-box-shadow:none;box-shadow:none;-webkit-align-self:center;-ms-flex-item-align:center;align-self:center}.nova-plus-root .nova-chip__badge{-webkit-align-self:center;-ms-flex-item-align:center;align-self:center;margin-top:0}.nova-plus-root .nova-card--wide .nova-card__line{position:absolute;left:0;right:0;bottom:0;z-index:2;height:.22em;margin:0;background:rgba(255,255,255,.25)}.nova-plus-root .nova-card--wide .nova-card__body{padding:0}.nova-plus-root .nova-card__head{display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-align-items:center;-ms-flex-align:center;align-items:center;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;margin:.5em 0 .25em 0;font-size:.85em;opacity:.7}.nova-plus-root .nova-card__head>*{margin:0 .5em .1em 0}.nova-plus-root .nova-card__head .nova-badge{font-size:.85em;opacity:1}.nova-plus-root .nova-card__rate{font-weight:600;opacity:1}.nova-plus-root .nova-card__voice{min-width:0;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;word-break:break-word;opacity:.9}.nova-plus-root .nova-card--wide .nova-card__title{margin:0 0 .3em 0;font-size:1.05em;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical}.nova-plus-root .nova-card__tags{display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;margin:0 0 .35em 0}.nova-plus-root .nova-card__tags>span{margin:0 .3em .25em 0;padding:.1em .35em;-webkit-border-radius:.25em;border-radius:.25em;font-size:.72em;letter-spacing:.03em;line-height:1.5}.nova-plus-root .nova-card__tags>.nova-card__voice{background:none!important;-webkit-box-shadow:none!important;box-shadow:none!important;padding:.1em 0;margin:0 .3em .25em .15em;font-size:.82em;letter-spacing:0;line-height:1.5;opacity:.7}.nova-plus-root .nova-card--wide.nova-card--file .nova-card__thumb{width:100%;height:auto;padding-top:56.25%}.nova-plus-root .nova-card--wide.nova-card--file .nova-card__body{padding:0}.nova-plus-root .nova-card__descr{font-size:.85em;line-height:1.35;opacity:.5;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}.nova-plus-root .nova-card--wide .nova-card__meta{font-size:.8em;opacity:.5}.nova-plus-root .nova-card__eye{position:absolute;top:.42em;right:.42em;left:auto;bottom:auto;z-index:3;width:1.28em;height:1.28em;padding:.12em;-webkit-border-radius:.32em;border-radius:.32em;background:rgba(10,11,17,.62);-webkit-box-shadow:inset 0 0 0 .08em rgba(255,255,255,.08),0 .08em .28em rgba(0,0,0,.25);box-shadow:inset 0 0 0 .08em rgba(255,255,255,.08),0 .08em .28em rgba(0,0,0,.25)}.nova-plus-root .nova-card__eye svg,.nova-plus-root .nova-card__viewed svg{width:100%;height:100%;display:block}.nova-plus-root .nova__list:not(.nova__list--grid) .nova-card:not(.nova-card--wide) .nova-card__side .nova-card__eye{position:static;display:block;top:auto;right:auto;left:auto;bottom:auto;z-index:auto;box-sizing:content-box;width:1.8em;height:1.8em;margin:.4em auto 0;padding:.15em .4em;font-size:.66em;line-height:1.4;-webkit-border-radius:.35em;border-radius:.35em;background:rgba(255,255,255,.18);color:inherit;opacity:1!important;-webkit-box-shadow:none;box-shadow:none}.nova-plus-root .nova__list:not(.nova__list--grid) .nova-card:not(.nova-card--wide) .nova-card__side .nova-card__eye>svg{display:block;width:100%!important;height:100%!important;margin:0}.nova-plus-root .nova-card__viewed{top:auto;right:.42em;left:auto;bottom:.42em;z-index:3;width:1.28em;height:1.28em;padding:.12em;-webkit-border-radius:.32em;border-radius:.32em;background:rgba(10,11,17,.62);-webkit-box-shadow:inset 0 0 0 .08em rgba(255,255,255,.08),0 .08em .28em rgba(0,0,0,.25);box-shadow:inset 0 0 0 .08em rgba(255,255,255,.08),0 .08em .28em rgba(0,0,0,.25)}.nova-plus-root .nova-card:not(.nova-card--wide) .nova-card__viewed{right:.95em}.nova-plus-root .nova-card--wide .nova-card__viewed{right:.55em;bottom:.58em}.nova-plus-root .nova-card--wide-nav,.nova-plus-root .nova-card--nav{-webkit-flex:0 0 100%;-ms-flex:0 0 100%;flex:0 0 100%;width:100%;max-width:100%;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-align-items:center;-ms-flex-align:center;align-items:center}.nova-plus-root .nova-card--wide-nav .nova-card__thumb,.nova-plus-root .nova-card--nav .nova-card__thumb{-webkit-flex:0 0 7.2em;-ms-flex:0 0 7.2em;flex:0 0 7.2em;width:7.2em;height:4.05em;padding-top:0}.nova-plus-root .nova-card--wide-nav .nova-card__body,.nova-plus-root .nova-card--nav .nova-card__body{-webkit-flex:1 1 0%;-ms-flex:1 1 0%;flex:1 1 0%;min-width:0;padding:0 .8em}.nova-plus-root .nova-card--wide-nav .nova-card__title,.nova-plus-root .nova-card--nav .nova-card__title{-webkit-line-clamp:2}@media screen and (min-aspect-ratio:5/4) and (max-width:1200px){.nova-plus-root .nova-card--wide{-webkit-flex:0 0 20%;-ms-flex:0 0 20%;flex:0 0 20%;width:20%;max-width:20%}.nova-plus-root .nova-card__descr{-webkit-line-clamp:2}}@media screen and (min-aspect-ratio:5/4) and (max-width:820px){.nova-plus-root .nova-card--wide{-webkit-flex:0 0 33.3333%;-ms-flex:0 0 33.3333%;flex:0 0 33.3333%;width:33.3333%;max-width:33.3333%}}@media screen and (max-width:1100px) and (max-aspect-ratio:5/4){.nova-plus>.nova__hero,.nova-plus>.nova__rows{-webkit-flex:0 0 100%;-ms-flex:0 0 100%;flex:0 0 100%;width:100%;max-width:100%;padding:0}.nova-plus>.nova__rows{margin-top:1em}.nova-plus>.nova-plus__strip{padding-left:0}.nova-plus-root .nova__list{margin-left:0;margin-right:0}.nova-plus-root>.nova__list{padding-left:0;padding-right:0}.nova-plus__bar{-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap}.nova-plus-root .nova-card--wide{-webkit-flex:0 0 33.3333%;-ms-flex:0 0 33.3333%;flex:0 0 33.3333%;width:33.3333%;max-width:33.3333%}}@media screen and (max-width:640px) and (max-aspect-ratio:5/4){.nova-plus-root .nova-card--wide{-webkit-flex:0 0 50%;-ms-flex:0 0 50%;flex:0 0 50%;width:50%;max-width:50%}.nova-plus-root .nova-card__descr{display:none}.nova-plus .nova-hero__title{max-width:100%}.nova-plus .nova-hero__hint{max-width:100%;-webkit-flex-basis:100%;-ms-flex-preferred-size:100%;flex-basis:100%}}.nova-plus-root .nova__list--grid .nova-card:not(.nova-card--wide){width:20%;max-width:20%}.nova-plus-root .nova-skeleton--grid .nova-skeleton__row{width:20%}@media screen and (max-width:860px){.nova-plus-root .nova__list--grid .nova-card:not(.nova-card--wide){width:33.3333%;max-width:33.3333%}.nova-plus-root .nova-skeleton--grid .nova-skeleton__row{width:33.3333%}}@media screen and (max-width:580px){.nova-plus-root .nova__list--grid .nova-card:not(.nova-card--wide){width:50%;max-width:50%}.nova-plus-root .nova-skeleton--grid .nova-skeleton__row{width:50%}}";

  var SKIN_CSS = ".nova{padding:0 0 3em 0}.nova *{-webkit-box-sizing:border-box;box-sizing:border-box}.nova-hero{position:relative;overflow:hidden;-webkit-border-radius:1.2em;border-radius:1.2em;margin-bottom:1.7em;background:rgba(255,255,255,.06);min-height:13em}.nova-hero--compact{min-height:0;margin-bottom:1.3em}.nova-hero--compact .nova-hero__body{padding:1.1em 1.4em;max-width:100%;min-height:5.2em;display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-orient:vertical;-webkit-box-direction:normal;-webkit-flex-direction:column;-ms-flex-direction:column;flex-direction:column;-webkit-box-pack:center;-webkit-justify-content:center;-ms-flex-pack:center;justify-content:center}.nova-hero--compact .nova-hero__actions{margin:0}.nova-hero--compact .nova-btn--main{margin-bottom:0}.nova-hero--compact .nova-hero__season{margin:.6em 0 0 .2em;font-size:.95em;opacity:.55}.nova-hero--compact .nova-hero__progress{position:absolute;left:0;right:0;bottom:0;width:auto;height:.3em;margin:0;-webkit-border-radius:0;border-radius:0}.nova-hero--compact .nova-hero__shade{background:-webkit-linear-gradient(left,rgba(10,11,17,.88) 0%,rgba(10,11,17,.6) 45%,rgba(10,11,17,.15) 100%);background:linear-gradient(90deg,rgba(10,11,17,.88) 0%,rgba(10,11,17,.6) 45%,rgba(10,11,17,.15) 100%)}.nova-hero__bg{position:absolute;top:0;left:0;right:0;bottom:0}.nova-hero__bg img{display:block;width:100%;height:100%;-o-object-fit:cover;object-fit:cover;opacity:0;-webkit-transition:opacity .35s;transition:opacity .35s}.nova-hero__bg--loaded img{opacity:1}.nova-hero__shade{position:absolute;top:0;left:0;right:0;bottom:0;background:-webkit-linear-gradient(left,rgba(10,11,17,.9) 0%,rgba(10,11,17,.62) 32%,rgba(10,11,17,.2) 62%,rgba(10,11,17,0) 84%);background:linear-gradient(90deg,rgba(10,11,17,.9) 0%,rgba(10,11,17,.62) 32%,rgba(10,11,17,.2) 62%,rgba(10,11,17,0) 84%)}.nova-hero__body{position:relative;padding:2.2em;max-width:72%}.nova-hero__title{font-size:2.3em;font-weight:600;line-height:1.15;margin-bottom:.35em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.nova-hero__meta{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;font-size:1.1em;margin-bottom:.7em}.nova-hero__meta>*{margin:0 .7em .3em 0;opacity:.8}.nova-hero__meta>.nova-badge{opacity:1}.nova-hero__descr{font-size:1.05em;line-height:1.45;opacity:.65;margin-bottom:1.2em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.nova-hero__actions{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;min-width:0}.nova-hero__actions>.nova-btn{-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;margin:0 .8em .4em 0}.nova-hero__hint{font-size:1em;line-height:1.5;opacity:.55;margin:0;padding:.1em .15em;overflow:hidden;white-space:nowrap;-o-text-overflow:ellipsis;text-overflow:ellipsis;min-width:0;-webkit-box-flex:1;-webkit-flex:1 1 14em;-ms-flex:1 1 14em;flex:1 1 14em}.nova-hero__progress{position:absolute;left:0;right:0;bottom:0;height:.3em;width:auto;-webkit-border-radius:0;border-radius:0;background:rgba(255,255,255,.2);margin:0;overflow:hidden}.nova-hero__progress .time-line{display:block !important;height:100%;margin:0;background:none}.nova-hero__progress .time-line>div{height:100%;background:#fff}.nova-badge{display:inline-block;padding:.2em .55em;-webkit-border-radius:.35em;border-radius:.35em;background:rgba(255,255,255,.18);font-size:.78em;font-weight:600;letter-spacing:.04em;line-height:1.4}.nova-btn{position:relative;display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;padding:.7em 1.5em;-webkit-border-radius:2.4em;border-radius:2.4em;background:rgba(255,255,255,.12);font-size:1.15em;white-space:nowrap;margin:0 .8em .5em 0}.nova-btn>svg{width:1.15em;height:1.15em;margin-right:.6em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.nova-btn.focus{background:#fff;color:#000}.nova-btn--main{background:rgba(255,255,255,.82);color:#000}.nova-btn--main.focus{background:#fff;-webkit-box-shadow:0 .25em .9em rgba(0,0,0,.45);box-shadow:0 .25em .9em rgba(0,0,0,.45)}.nova-btn--ghost{background:rgba(255,255,255,.14);font-size:1.05em}.nova-section{margin-bottom:1.1em}.nova-section__title{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;font-size:.95em;letter-spacing:.12em;text-transform:uppercase;opacity:.5;margin-bottom:.7em}.nova-section__title:before{content:\"\";display:inline-block;width:.25em;height:1.1em;background:currentColor;margin-right:.6em;-webkit-border-radius:.2em;border-radius:.2em}.nova-section__body{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center}.nova-chip{position:relative;display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;padding:.55em 1.1em;-webkit-border-radius:2em;border-radius:2em;background:rgba(255,255,255,.07);margin:0 .7em .7em 0;font-size:1.05em;white-space:nowrap;max-width:24em}.nova-chip.focus{background:#fff;color:#000}.nova-chip--active{background:rgba(255,255,255,.16);-webkit-box-shadow:inset 0 0 0 .1em rgba(255,255,255,.5);box-shadow:inset 0 0 0 .1em rgba(255,255,255,.5)}.nova-chip--active.focus{-webkit-box-shadow:0 .2em .7em rgba(0,0,0,.4);box-shadow:0 .2em .7em rgba(0,0,0,.4)}.nova-chip__idx{font-size:.85em;opacity:.45;margin-right:.55em}.nova-chip__badge{font-size:.7em;font-weight:600;padding:.2em .45em;-webkit-border-radius:.35em;border-radius:.35em;background:rgba(255,255,255,.2);margin-right:.6em;line-height:1.4}.nova-chip.focus .nova-chip__badge{background:rgba(0,0,0,.12)}.nova-chip--more{opacity:.75}.nova-chip__label{line-height:1.5;padding:.05em .1em;overflow:hidden;-o-text-overflow:ellipsis;text-overflow:ellipsis;min-width:0}.nova-chip>svg{width:1em;height:1em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.nova-chip__label+svg{margin-left:.6em;opacity:.6}.nova-chip>svg:first-child{margin-right:.55em;opacity:.7}.nova-chip--source{font-size:1.15em;padding:.5em 1.1em}.nova-chip--ghost{opacity:.5}.nova-chip--busy .nova-chip__label{opacity:.5}.nova-chip__dot{width:.5em;height:.5em;-webkit-border-radius:50%;border-radius:50%;margin-left:.6em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;background:#4ade80}.nova-chip--checking{opacity:.55}.nova-chip--empty{opacity:.35}.nova-toolbar{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:nowrap;-ms-flex-wrap:nowrap;flex-wrap:nowrap;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;margin-bottom:1em;min-width:0;overflow:hidden}.nova-toolbar>*{margin-bottom:0;vertical-align:middle}.nova-toolbar .nova-chip{-webkit-flex-shrink:1;-ms-flex-negative:1;flex-shrink:1;min-width:4.5em;margin-bottom:0}.nova-toolbar__label{font-size:.95em;letter-spacing:.12em;text-transform:uppercase;opacity:.45;margin:0 .9em 0 0;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.nova-toolbar--tight{font-size:.95em}.nova-toolbar--tight .nova-toolbar__label{display:none}.nova-toolbar--tight .nova-chip{-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;max-width:none;padding:.5em 1em;margin-right:.6em}.nova-toolbar--tighter{font-size:.85em}.nova-toolbar--tighter .nova-toolbar__label{display:none}.nova-toolbar--tighter .nova-chip{-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;max-width:none;padding:.45em .85em;margin-right:.5em}.nova-toolbar--tighter .nova-chip__badge{margin-right:.4em}.nova-toolbar .nova-btn--main{margin:0 1.4em 0 0;font-size:1.1em;padding:.55em 1.3em}.nova-toolbar .nova-btn__label{max-width:18em;overflow:hidden;-o-text-overflow:ellipsis;text-overflow:ellipsis;white-space:nowrap}.nova-card{position:relative;display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;padding:.7em;-webkit-border-radius:.9em;border-radius:.9em;background:rgba(255,255,255,.05);margin-bottom:.7em}.nova-card.focus{background:#fff;color:#000}.nova-card__thumb{position:relative;width:10.5em;height:5.9em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;-webkit-border-radius:.5em;border-radius:.5em;overflow:hidden;background:rgba(0,0,0,.35)}.nova-card__thumb img{position:absolute;top:0;left:0;width:100%;height:100%;-o-object-fit:cover;object-fit:cover;opacity:0;-webkit-transition:opacity .3s;transition:opacity .3s}.nova-card__thumb--loaded img{opacity:1}.nova-card__num>span{display:inline-block;padding:.06em .38em;-webkit-border-radius:.35em;border-radius:.35em;background:rgba(10,11,17,.62);-webkit-box-shadow:0 .12em .45em rgba(0,0,0,.4);box-shadow:0 .12em .45em rgba(0,0,0,.4)}.nova-card__thumb:not(.nova-card__thumb--loaded) .nova-card__num>span,.nova-card__thumb--fallback .nova-card__num>span,.nova-card__thumb--poster .nova-card__num>span{padding:0;background:none;-webkit-box-shadow:none;box-shadow:none}.nova-card__num{position:absolute;top:0;left:0;right:0;bottom:0;display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;-ms-flex-pack:center;justify-content:center;font-size:1.7em;font-weight:600;color:#fff;text-shadow:0 .05em .2em rgba(0,0,0,.7)}.nova-card__thumb--loaded .nova-card__num{-webkit-box-pack:end;-webkit-justify-content:flex-end;-ms-flex-pack:end;justify-content:flex-end;-webkit-box-align:end;-webkit-align-items:flex-end;-ms-flex-align:end;align-items:flex-end;font-size:1.1em;padding:0 .5em .35em 0}.nova-card__thumb--fallback.nova-card__thumb--loaded img{opacity:.4}.nova-card__thumb--fallback.nova-card__thumb--loaded .nova-card__num{-webkit-box-pack:center;-webkit-justify-content:center;-ms-flex-pack:center;justify-content:center;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;font-size:1.7em;padding:0}.nova-card__viewed{position:absolute;top:.5em;left:.5em;width:.5em;height:.5em;-webkit-border-radius:50%;border-radius:50%;background:#fff;opacity:.85;-webkit-box-shadow:0 0 0 .16em rgba(0,0,0,.4);box-shadow:0 0 0 .16em rgba(0,0,0,.4)}.nova-card__line{position:absolute;left:0;right:0;bottom:0;height:.28em;background:rgba(0,0,0,.5)}.nova-card__line .time-line{display:block !important;height:100%;margin:0;background:none}.nova-card__line .time-line>div{height:100%;background:#fff}.nova-card__body{-webkit-box-flex:1;-webkit-flex-grow:1;-ms-flex-positive:1;flex-grow:1;padding:0 1.2em;min-width:1em;overflow:hidden}.nova-card__title{font-size:1.25em;line-height:1.4;margin-bottom:.3em;padding-bottom:.05em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical}.nova-card__meta{font-size:.95em;line-height:1.45;opacity:.6;padding-bottom:.05em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical}.nova-card__meta .nova-dot{margin:0 .5em;opacity:.6}.nova-card__match{display:inline-block;margin-top:.4em;padding:.15em .6em;-webkit-border-radius:.35em;border-radius:.35em;background:rgba(126,217,150,.2);color:#8fe0a4;font-size:.82em;font-weight:600}.nova-card--match .nova-card__thumb{-webkit-box-shadow:inset 0 0 0 .13em rgba(126,217,150,.75);box-shadow:inset 0 0 0 .13em rgba(126,217,150,.75)}.nova-card__side{-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;text-align:center;padding-right:.7em}.nova-card__time{font-size:.95em;opacity:.6;margin-top:.4em}.nova-card--nav .nova-card__body{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center}.nova-card--nav .nova-card__body{-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap}.nova-card--nav .nova-card__title{-webkit-box-flex:1;-webkit-flex-grow:1;-ms-flex-positive:1;flex-grow:1;margin-bottom:0}.nova-card--nav .nova-card__meta{width:100%;margin-top:.2em;font-size:.85em}.nova-card__go{-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;opacity:.45;padding-left:1em}.nova-card__go>svg{width:1.2em;height:1.2em;-webkit-transform:rotate(-90deg);transform:rotate(-90deg)}.nova-card--slim{padding:.75em 1.1em}.nova-card--slim .nova-card__thumb{display:none}.nova-card--slim .nova-card__body{padding-left:0}.nova-card--slim .nova-card__title{font-size:1.2em;margin-bottom:0}.nova-card__line--body{position:static;height:.25em;margin-top:.55em;-webkit-border-radius:.2em;border-radius:.2em;background:rgba(255,255,255,.18)}.nova-card.focus .nova-card__line--body{background:rgba(0,0,0,.16)}.nova-card.focus .nova-card__line--body .time-line>div{background:#000}.nova-card--slim .nova-card__line{position:static;height:.25em;margin-top:.5em;-webkit-border-radius:.2em;border-radius:.2em;background:rgba(255,255,255,.16)}.nova-card--slim.focus .nova-card__line{background:rgba(0,0,0,.15)}.nova-card--slim.focus .nova-card__line .time-line>div{background:#000}.nova-list-group{font-size:.9em;letter-spacing:.12em;text-transform:uppercase;opacity:.45;margin:1.2em 0 .55em .2em}.nova-list-group:first-child{margin-top:0}.nova-card--file .nova-card__thumb{width:4.4em;height:4.4em}.nova-skeleton__row{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;padding:.7em;-webkit-border-radius:.9em;border-radius:.9em;background:rgba(255,255,255,.04);margin-bottom:.7em;-webkit-animation:novapulse 1.4s infinite;animation:novapulse 1.4s infinite}.nova-skeleton__thumb{width:10.5em;height:5.9em;-webkit-border-radius:.5em;border-radius:.5em;background:rgba(255,255,255,.08);-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.nova-skeleton__body{-webkit-box-flex:1;-webkit-flex-grow:1;-ms-flex-positive:1;flex-grow:1;padding-left:1.2em}.nova-skeleton__line{height:1em;-webkit-border-radius:.3em;border-radius:.3em;background:rgba(255,255,255,.08);margin-bottom:.7em}.nova-skeleton__line--short{width:35%;margin-bottom:0}@-webkit-keyframes novapulse{0%{opacity:.45}50%{opacity:1}100%{opacity:.45}}@keyframes novapulse{0%{opacity:.45}50%{opacity:1}100%{opacity:.45}}.nova-loading{padding:1.6em 1.8em;-webkit-border-radius:1em;border-radius:1em;background:rgba(255,255,255,.05);margin-bottom:1.2em}.nova-loading__title{font-size:1.4em;margin-bottom:.35em}.nova-loading__text{font-size:1.05em;opacity:.6;margin-bottom:1em}.nova-loading__bar{position:relative;height:.3em;-webkit-border-radius:.3em;border-radius:.3em;background:rgba(255,255,255,.14);overflow:hidden}.nova-loading__bar>div{height:100%;width:0;background:#fff;-webkit-transition:width .4s;transition:width .4s}.nova-note{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;padding:2em;-webkit-border-radius:1em;border-radius:1em;background:rgba(255,255,255,.05)}.nova-note__main{-webkit-box-flex:1;-webkit-flex-grow:1;-ms-flex-positive:1;flex-grow:1;min-width:1em}.nova-note__text a{color:#fff;text-decoration:underline}.nova-note__text img{max-width:9em;height:auto;background:#fff;padding:.4em;-webkit-border-radius:.4em;border-radius:.4em;margin-top:.7em;opacity:1}.nova-note__text ul,.nova-note__text ol{margin:.5em 0;padding-left:1.2em}.nova-note__title{font-size:1.6em;margin-bottom:.4em;line-height:1.25}.nova-note__text{font-size:1.1em;color:rgba(255,255,255,.62);margin-bottom:1.3em;line-height:1.4}.nova-note__actions{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap}.nova-note__timer{font-weight:600}.nova-group{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;padding:.5em 1.1em;-webkit-border-radius:2em;border-radius:2em;background:rgba(255,255,255,.07);margin:0 .7em .7em 0;font-size:1.1em;white-space:nowrap}.nova-group.focus{background:#fff;color:#000}.nova-group--open{background:rgba(255,255,255,.2);-webkit-box-shadow:inset 0 0 0 .1em rgba(255,255,255,.5);box-shadow:inset 0 0 0 .1em rgba(255,255,255,.5)}.nova-group--open.focus{-webkit-box-shadow:0 .2em .7em rgba(0,0,0,.4);box-shadow:0 .2em .7em rgba(0,0,0,.4)}.nova-group__count{font-size:.78em;opacity:.55;margin-left:.6em}.nova-group__mark{width:.5em;height:.5em;-webkit-border-radius:50%;border-radius:50%;background:#fff;margin-right:.6em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.nova-drop{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;padding:.3em 0 0 1em;margin:0 0 .7em .3em;-webkit-box-shadow:inset .16em 0 0 rgba(255,255,255,.18);box-shadow:inset .16em 0 0 rgba(255,255,255,.18)}.nova__list--grid{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap;margin:0 -.45em}.nova__list--grid .nova-card{display:block;width:25%;margin:0 0 1em 0;padding:0 .45em;background:none}.nova__list--grid .nova-card.focus{background:none;color:inherit}.nova__list--grid .nova-card__thumb{width:100%;height:0;padding-top:56%}.nova__list--grid .nova-card--file .nova-card__thumb{width:100%;height:0;padding-top:56%}.nova__list--grid .nova-card.focus .nova-card__thumb{-webkit-box-shadow:0 0 0 .2em #fff;box-shadow:0 0 0 .2em #fff}.nova__list--grid .nova-card__body{padding:.5em .1em 0 .1em}.nova__list--grid .nova-card__title{font-size:.92em;line-height:1.3;margin-bottom:.15em;-webkit-line-clamp:2}.nova__list--grid .nova-card__meta{font-size:.78em;line-height:1.35;-webkit-line-clamp:2}.nova__list--grid .nova-card__meta .nova-dot{margin:0 .3em}.nova__list--grid .nova-card__match{margin-top:.25em;font-size:.72em;padding:.1em .45em}.nova__list--grid .nova-card__side{position:absolute;top:.5em;right:.9em;text-align:right}.nova__list--grid .nova-card__time{display:none}.nova__list--grid .nova-card__num{-webkit-box-pack:start;-webkit-justify-content:flex-start;-ms-flex-pack:start;justify-content:flex-start;-webkit-box-align:start;-webkit-align-items:flex-start;-ms-flex-align:start;align-items:flex-start;padding:.4em 0 0 .55em;font-size:1.05em}.nova-hero__season{font-size:.95em;opacity:.55;margin-top:.8em}@media screen and (max-width:860px){.nova__list--grid .nova-card{width:33.3333%}}@media screen and (max-width:580px){.nova__list--grid .nova-card{width:50%}.nova-hero__body{max-width:100%;padding:1.3em}.nova-hero__title{font-size:1.7em}.nova-hero__descr{display:none}.nova-hero__shade{background:-webkit-linear-gradient(top,rgba(10,11,17,0) 0%,rgba(10,11,17,.35) 42%,rgba(10,11,17,.86) 100%);background:linear-gradient(180deg,rgba(10,11,17,0) 0%,rgba(10,11,17,.35) 42%,rgba(10,11,17,.86) 100%)}.nova-card__thumb{width:7em;height:4.4em}.nova-chip{max-width:16em}}";

  var EXTRA_CSS = ".nova-plus-root .nova-btn>svg{width:1.15em!important;height:1.15em!important;max-width:1.15em;max-height:1.15em;-webkit-box-flex:0;-webkit-flex:0 0 auto;-ms-flex:0 0 auto;flex:0 0 auto}.nova-plus-root .nova-chip>svg{width:1em!important;height:1em!important;max-width:1em;max-height:1em;-webkit-box-flex:0;-webkit-flex:0 0 auto;-ms-flex:0 0 auto;flex:0 0 auto}.nova-plus-root .nova-card__eye>svg{width:1.2em!important;height:1.2em!important}.nova-plus-root .nova-card__viewed>svg{width:100%!important;height:100%!important}.nova-plus-root .nova-btn__label{min-width:0;overflow:hidden;-o-text-overflow:ellipsis;text-overflow:ellipsis}.nova-plus-chips .explorer__files-head{display:none!important}.nova-plus-scope .nova-plus-hidden{display:none!important}.nova-plus-scope .nova{padding-top:0}.nova-plus-root .nova-card__line>.time-line{display:block!important;height:100%;margin:0;background:none}.nova-plus-root .nova-card__line>.time-line>div{height:100%;background:#fff}.nova-plus-root .nova-card__line--body>.time-line>div{background:rgba(255,255,255,.9)}.nova-plus-root .nova-hero__progress .time-line{display:block!important;height:100%;margin:0;background:none}.nova-plus-root .nova-hero__progress .time-line>div{height:100%;background:#fff}.nova-plus-scope .explorer__files-body .scroll__body>*{display:none!important}.nova-plus-scope .explorer__files-body .scroll__body>.nova-plus-root{display:block!important}.nova-plus-scope .explorer__files-body .broadcast__scan{display:none!important}.nova-plus-scope .explorer__files-head{display:none!important}.nova-plus-switching .activity--active{-webkit-animation:none!important;animation:none!important;-webkit-transition:none!important;transition:none!important;-webkit-transform:none!important;transform:none!important}.nova-plus-switching .activity:not(.activity--active){opacity:0!important}.nova-plus-switching .explorer__left,.nova-plus-switching .explorer__files{-webkit-transition:none!important;transition:none!important;-webkit-animation:none!important;animation:none!important}.nova-plus-root .nova-toolbar .nova-chip{-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;max-width:none}.nova-plus-root .nova-toolbar--clip .nova-chip{-webkit-flex-shrink:1;-ms-flex-negative:1;flex-shrink:1;min-width:4.5em}.nova-plus-root .nova-toolbar--clip .nova-chip__label{overflow:hidden;-o-text-overflow:ellipsis;text-overflow:ellipsis;min-width:0}.nova-plus-root .nova-hero__title,.nova-plus-root .nova-hero__meta,.nova-plus-root .nova-hero__descr,.nova-plus-root .nova-hero__hint,.nova-plus-root .nova-hero__season{text-shadow:0 .06em .5em rgba(0,0,0,.8)}.nova-plus-root .nova-hero__descr{opacity:.8}.nova-plus-root .nova-hero__title--logo{display:block;overflow:visible;-webkit-line-clamp:none;-webkit-box-orient:horizontal;padding:.08em 0 .06em;margin-bottom:.5em;line-height:1}.nova-plus-root .nova-hero__title--logo>img{display:block;max-height:2.1em;max-width:70%;width:auto;height:auto;-o-object-fit:contain;object-fit:contain;image-rendering:-webkit-optimize-contrast;-webkit-filter:drop-shadow(0 .04em .12em rgba(0,0,0,.55));filter:drop-shadow(0 .04em .12em rgba(0,0,0,.55))}.nova-plus-root .nova-hero__title--logo>img.nova-logo--invert{-webkit-filter:invert(1) brightness(1.1) drop-shadow(0 .04em .12em rgba(0,0,0,.5));filter:invert(1) brightness(1.1) drop-shadow(0 .04em .12em rgba(0,0,0,.5))}.nova-plus-root .nova-hero__title--logo>img.nova-logo--glow{-webkit-filter:drop-shadow(0 0 .03em rgba(255,255,255,.5)) drop-shadow(0 0 .07em rgba(255,255,255,.35));filter:drop-shadow(0 0 .03em rgba(255,255,255,.5)) drop-shadow(0 0 .07em rgba(255,255,255,.35))}@media screen and (max-width:580px){.nova-plus-root .nova-hero__title--logo>img{max-height:1.9em;max-width:80%}}.nova-plus-root .nova-chip--checking{opacity:.55}.nova-plus-root .nova-chip--checking .nova-chip__label{opacity:.6}@media screen and (max-width:900px){.nova-plus-root .nova-hero__hint{-webkit-flex:1 0 100%;-ms-flex:1 0 100%;flex:1 0 100%;margin:.3em 0 0 .15em;white-space:normal}}@media screen and (max-width:580px){.nova-plus-root .nova-card__side{display:block!important;text-align:center;padding-right:.2em;max-width:6em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.nova-plus-root .nova-card__quality{font-size:.66em;padding:.15em .4em}.nova-plus-root .nova-card__time{font-size:.78em;margin-top:.3em;display:block}.nova-plus-root .nova__list--grid .nova-card__side{position:absolute;top:.4em;right:.6em;max-width:none}.nova-plus-root .nova__list--grid .nova-card__time{display:none}}" +
     ".nova-plus-root .nova-card__go{margin-left:auto;padding-right:.5em;-webkit-align-self:center;-ms-flex-item-align:center;align-self:center}" +
     ".nova-plus-root .nova__list--grid .nova-card__go{display:none}" +
     ".nova-plus-root .nova-card--nav .nova-card__thumb--poster{width:4.7em;height:7em;background:rgba(0,0,0,.5)}" +
     ".nova-plus-root .nova-card--nav .nova-card__thumb--poster img{-o-object-fit:contain;object-fit:contain}" +
     ".nova-plus-root .nova__list--grid .nova-card--nav .nova-card__thumb--poster{width:100%;height:auto;padding-top:150%}" +
     "@media screen and (max-width:580px){.nova-plus-root .nova-card--nav .nova-card__thumb--poster{width:3.7em;height:5.5em}}";

  var FOCUS_CSS = [
    'body.nova-plus-focus-ring .nova-btn.focus,body.nova-plus-focus-ring .nova-chip.focus,body.nova-plus-focus-ring .nova-card.focus,body.nova-plus-focus-ring .nova-group.focus{background:rgba(255,255,255,.16)!important;color:#fff!important;-webkit-box-shadow:inset 0 0 0 .12em #fff!important;box-shadow:inset 0 0 0 .12em #fff!important}',
    'body.nova-plus-focus-ring .nova-btn--main{background:rgba(255,255,255,.16);color:#fff;-webkit-box-shadow:inset 0 0 0 .1em rgba(255,255,255,.5);box-shadow:inset 0 0 0 .1em rgba(255,255,255,.5)}',
    'body.nova-plus-focus-ring .nova-chip.focus .nova-chip__badge{background:rgba(255,255,255,.2)!important;color:#fff!important}',
    'body.nova-plus-focus-ring .nova-card.focus .nova-card__line--body{background:rgba(255,255,255,.2)!important}',
    'body.nova-plus-focus-ring .nova-card.focus .nova-card__line--body .time-line>div{background:#fff!important}',
    'body.nova-plus-focus-ring .nova-card--slim.focus .nova-card__line{background:rgba(255,255,255,.2)!important}',
    'body.nova-plus-focus-ring .nova-card--slim.focus .nova-card__line .time-line>div{background:#fff!important}',
    'body.nova-plus-focus-ring .nova__list--grid .nova-card.focus{background:none!important;color:inherit!important;-webkit-box-shadow:none!important;box-shadow:none!important}',
    'body.nova-plus-focus-ring .nova__list--grid .nova-card.focus .nova-card__thumb{-webkit-box-shadow:0 0 0 .12em #fff!important;box-shadow:0 0 0 .12em #fff!important}',
    'body.nova-plus-focus-ring .nova-chip--active.focus,body.nova-plus-focus-ring .nova-group--open.focus{-webkit-box-shadow:inset 0 0 0 .12em #fff!important;box-shadow:inset 0 0 0 .12em #fff!important}'
  ].join('');

  var CARD_CSS = [
    '.nova-plus-root .nova-card__viewed{top:auto;bottom:.55em;left:.55em;width:1.15em;height:1.15em;-webkit-border-radius:0;border-radius:0;background:none;opacity:.8;-webkit-box-shadow:none;box-shadow:none}',
    '.nova-plus-root .nova-card__viewed>svg{display:block;width:100%;height:100%;-webkit-filter:drop-shadow(0 0 .2em rgba(0,0,0,.9));filter:drop-shadow(0 0 .2em rgba(0,0,0,.9))}',
    '.nova-plus-root .nova-card--soon{opacity:.45}',
    '.nova-plus-root .nova-card--soon .nova-card__side{max-width:8em;min-width:0;padding-right:.35em;overflow:hidden}',
    '.nova-plus-root .nova-card--soon .nova-card__time{white-space:normal;overflow-wrap:break-word;word-wrap:break-word;word-break:break-word;line-height:1.25;max-width:100%}',
    '@media screen and (max-width:580px){.nova-plus-root .nova-card--soon .nova-card__side{max-width:6em;padding-right:.1em}.nova-plus-root .nova-card--soon .nova-card__time{font-size:.72em}}',
    '@media screen and (max-width:420px){.nova-plus-root .nova-card--soon .nova-card__side{max-width:5em}.nova-plus-root .nova-card--soon .nova-card__time{font-size:.68em}}',
    '.nova-plus-root .nova-card__eye{display:block;margin-top:.4em;opacity:.5}',
    '.nova-plus-root .nova-card__eye>svg{display:block;width:1.2em;height:1.2em;margin:0 auto}',
    '.nova-plus-root .nova-card.focus .nova-card__eye{opacity:.65}',
    'body.nova-plus-focus-ring .nova-card.focus .nova-card__eye{opacity:.75!important}'
  ].join('');

  var MARK_CSS = [
    '.nova-plus-root .nova-hero__mark{display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;min-width:0;max-width:40%;margin:0 1.2em .4em 0;font-size:1.2em;font-weight:600;line-height:1.25;overflow:hidden;white-space:nowrap;-o-text-overflow:ellipsis;text-overflow:ellipsis}',
    '.nova-plus-root .nova-hero__mark:empty{display:none}',
    '.nova-plus-root .nova-hero__mark.nova-hero__title--logo{display:block;overflow:visible;padding:.08em 0 .06em;margin-bottom:.4em;line-height:1}',
    '.nova-plus-root .nova-hero__mark>img{max-height:1.75em!important;max-width:100%!important;width:auto;height:auto}',
    '@media screen and (max-width:900px){.nova-plus-root .nova-hero__mark{max-width:55%;font-size:1.05em}}',
    '@media screen and (max-width:580px){.nova-plus-root .nova-hero__mark{-webkit-box-ordinal-group:2;-webkit-order:1;-ms-flex-order:1;order:1;max-width:100%;margin-right:0}.nova-plus-root .nova-hero__mark>img{max-height:1.5em!important}}'
  ].join('');

  var HERO_VOICE_CSS = '.nova-hero__voice{display:none}.nova-plus .nova-hero__voice{display:block;position:absolute;top:.7em;left:.9em;right:auto;bottom:auto;z-index:3;max-width:46%;font-size:1.05em;line-height:1.35;text-align:left;opacity:.92;white-space:normal;overflow-wrap:anywhere;word-wrap:anywhere;text-shadow:0 .08em .28em rgba(0,0,0,.9);pointer-events:none}@media screen and (max-width:580px){.nova-plus .nova-hero__voice{max-width:52%}}' +
    '.nova-plus .nova-hero__season{display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-justify-content:space-between;-ms-flex-pack:justify;justify-content:space-between;-webkit-align-items:baseline;-ms-flex-align:baseline;align-items:baseline;gap:1.2em;max-width:100%}' +
    '.nova-plus .nova-hero__season-source{-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;min-width:0;max-width:55%;overflow:hidden;white-space:nowrap;-o-text-overflow:ellipsis;text-overflow:ellipsis;text-align:right}';

  var ROWLIST_CSS = [
    '.nova-plus-root .nova__list .nova-card.nova-card--rowlist{display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-flex-direction:row;-ms-flex-direction:row;flex-direction:row;-webkit-align-items:center;-ms-flex-align:center;align-items:center;width:100%;max-width:100%;padding:.7em;margin:0 0 .95em 0;background:rgba(255,255,255,.05)}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__thumb{width:12em;height:6.75em;padding-top:0;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__num{-webkit-justify-content:flex-start;-ms-flex-pack:start;justify-content:flex-start;-webkit-align-items:flex-end;-ms-flex-align:end;align-items:flex-end;padding:0 0 .3em .55em;font-size:1.1em}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__num>span{background:rgba(10,11,17,.62);-webkit-box-shadow:0 .12em .45em rgba(0,0,0,.4);box-shadow:0 .12em .45em rgba(0,0,0,.4);padding:.05em .35em;-webkit-border-radius:.3em;border-radius:.3em}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__body{-webkit-flex:1 1 0%;-ms-flex:1 1 0%;flex:1 1 0%;padding:0 1.2em;min-width:0}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__title{font-size:1.35em;line-height:1.3;margin-bottom:.3em;-webkit-line-clamp:1}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__meta{font-size:1em;line-height:1.4;-webkit-line-clamp:1}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__side{position:static;display:block;text-align:right;padding-right:.2em}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__line--body{margin-top:.5em}',
    '.nova-plus-root .nova__list .nova-card.nova-card--rowlist.focus{background:rgba(255,255,255,.13);color:#fff;-webkit-box-shadow:0 0 0 .12em #fff;box-shadow:0 0 0 .12em #fff}',
    '.nova-plus-root .nova__list .nova-card--rowlist.focus .nova-card__thumb{-webkit-box-shadow:none;box-shadow:none}',
    '.nova-plus-root .nova__list .nova-card--rowlist.focus .nova-card__line--body{background:rgba(255,255,255,.3)}',
    '.nova-plus-root .nova__list .nova-card--rowlist.focus .nova-card__line--body .time-line>div{background:#fff}',
    '.nova-plus-root .nova__list .nova-card--rowlist.nova-card--file{padding:.55em .6em;margin:0 0 .8em 0}',
    '.nova-plus-root .nova__list .nova-card--rowlist.nova-card--file .nova-card__thumb{width:6.5em;height:3.66em}',
    '.nova-plus-root .nova__list .nova-card--rowlist.nova-card--file .nova-card__body{padding:0 1em}',
    '.nova-plus-root .nova__list .nova-card--rowlist.nova-card--file .nova-card__title{font-size:1.1em;line-height:1.35;margin-bottom:.25em}',
    '.nova-plus-root .nova__list .nova-card--rowlist.nova-card--file .nova-card__meta{font-size:.95em}',
    '.nova-plus-root .nova__list .nova-card--rowlist.nova-card--file .nova-card__side .nova-card__time{font-size:.85em;margin-top:.3em}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__side .nova-card__eye{margin:.35em 0 0 auto!important;text-align:right}',
    '.nova-plus-root .nova__list .nova-card--rowlist .nova-card__side .nova-card__eye>svg{margin:0 auto;display:block}'
  ].join('');

  var FULL_CSS = [
    'body.nova-plus-full .nova-plus-scope .explorer__left{display:none!important}',
    'body.nova-plus-full .nova-plus-scope .explorer__files{width:100%!important;left:0!important}'
  ].join('');

  var FADE_MASK = '-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 10%,#000 90%,transparent 100%),linear-gradient(180deg,transparent 0,#000 14%,#000 86%,transparent 100%);mask-image:linear-gradient(90deg,transparent 0,#000 10%,#000 90%,transparent 100%),linear-gradient(180deg,transparent 0,#000 14%,#000 86%,transparent 100%);-webkit-mask-composite:source-in;mask-composite:intersect;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-size:100% 100%;mask-size:100% 100%';

  var FADE_CSS = [
    'body.nova-plus-fade .nova-plus-root .nova-hero{background:transparent;-webkit-border-radius:0;border-radius:0}',
    'body.nova-plus-fade .nova-plus-root .nova-hero__progress{left:2.2em;right:2.2em;bottom:1.5em;width:auto;-webkit-border-radius:.3em;border-radius:.3em}',
    'body.nova-plus-fade .nova-plus-root .nova-hero--compact .nova-hero__progress{left:1.4em;right:1.4em;bottom:.9em}',
    '@media screen and (max-width:580px){body.nova-plus-fade .nova-plus-root .nova-hero__progress{left:1.3em;right:1.3em;bottom:1em}}',
    'body.nova-plus-fade .nova-plus-root .nova-hero__season{margin-bottom:.6em}',
    'body.nova-plus-fade .nova-plus-root .nova-hero--compact .nova-hero__season{margin-bottom:1em}',
    '@media screen and (max-width:580px){body.nova-plus-fade .nova-plus-root .nova-hero__season{margin-bottom:.9em}}',
    'body.nova-plus-fade .nova-plus-root .nova-hero__bg{' + FADE_MASK + '}',
    'body.nova-plus-fade .nova-plus-root .nova-hero__shade{' + FADE_MASK + '}'
  ].join('');

  if (window.appready) start();
  else {
    try {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') start();
      });
    } catch (e) {}
  }
})();
