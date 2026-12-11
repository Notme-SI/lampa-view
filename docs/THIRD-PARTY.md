# Источники

## Источники lampa.js

| Материал | Ссылки |
| --- | --- |
| Закусь TV / Автопилот | [Плагин](https://hub.alcopa.cc/hub/u/YXblJI9HT) |
| AGNative — основа Автопилота | [Llowmikee](https://github.com/Llowmikee), [appletv_agnative.js](https://llowmikee.github.io/AppleTVAGNativeNG/appletv_agnative.js) |
| Nova Plus | [amikdn](https://github.com/amikdn/amikdn.github.io), [nova_plus.js](https://amikdn.github.io/nova_plus.js), [card_overlay.js](https://amikdn.github.io/card_overlay.js) |
| Структура подборок SURS | [aviamovie / surs.js](https://aviamovie.github.io/surs.js), [основной модуль](https://aviamovie.github.io/v3/surs.js), [выбор подборок](https://aviamovie.github.io/surs_select.js) |
| Кадры фильмов о Человеке-пауке | [MCU Wiki](https://marvelcinematicuniverse.fandom.com/wiki/Spider-Man:_Brand_New_Day/Gallery#Screenshots), [Movie Screencaps](https://movie-screencaps.com/tag/spider-man/) |
| Общий каталог кадров | [FilmGrab](https://film-grab.com/), [Bluscreens](https://www.bluscreens.net/screen-captures-a-z--updates.html), [Studio Ghibli](https://www.ghibli.jp/works/). Публикуются ссылки с названием, годом и источником. Изображения загружаются с сайтов архивов. |

Праздничное оформление использует существующие значки и элементы загруженных штатных дополнений [Lampa](https://github.com/yumata/lampa-source/tree/main/plugins): Хэллоуина, Чёрной пятницы, Нового года, 8 Марта и зимнего оформления. Плагин перемещает исходные DOM-элементы и задаёт размеры; SVG не копируются и не перерисовываются.

## Состав и лицензии

Общая база аниме 0.5.22 использует фактические идентификаторы и явные карты эпизодов из [Fribb/anime-lists](https://github.com/Fribb/anime-lists) и [Anime-Lists/anime-lists](https://github.com/Anime-Lists/anime-lists). Ревизии, даты и SHA256 сохранены в `src/anime-index-data.json`. Генератор и логика сопоставления написаны в этом проекте; исходный код этих проектов не включён. Отдельная лицензия в проверенных корнях этих двух репозиториев не указана; MIT оригинального кода Lampa View не распространяется на сторонние данные. Связи, русские названия, постеры и статусы релизов поступают через API [Shikimori](https://shikimori.one/api/doc), подробные карточки и эпизоды — через настроенный TMDB. MyAnimeList ID используются как координаты релизов; персональные токены MAL и сторонние ключи не включены.

В 0.5.21 семейства подборок SURS реализованы заново в `src/discovery-*`: использованы названия групп, поисковые фразы и проверенные идентификаторы TMDB. Код SURS, его SVG и профили не включены; исходные неподходящие TV-параметры и неверные ID исправлены. Оформление и управление принадлежат существующему интерфейсу Lampa View. Сети и студии проверены через TMDB; API, карточки и метаданные предоставляются [The Movie Database](https://www.themoviedb.org/).

Оригинальный интерфейс и новые модули передачи метаданных находятся в `src/` и `desktop/`.
Лицензия собственного интерфейса: MIT, см. LICENSE. Уведомления о включённых сторонних компонентах находятся в `licenses/NOTICE.txt`.
Сервером остаётся настроенный пользователем Lampac.

В единый `dist/lampa.js` включены следующие предоставленные пользователем адаптеры:

| Компонент | Источник | Использование и изменения |
| --- | --- | --- |
| Torrent Catalogue 0.3.0 (адаптация) | Локальная копия, предоставленная пользователем | Сопоставление раздач с карточкой, состав сезонов и серий, объединение дубликатов. Добавлены нормализация технических меток и озвучек, компактное представление без повторяющегося названия, сведения через модальное окно и меню долгого нажатия. Оформление переопределяется общей темой. |
| Парс 1.4.0 | Локальная копия, предоставленная пользователем | Варианты названий аниме, уточнение типа и свежие подборки. Отключён отдельный наблюдатель за всем DOM; оформление раздач делает единая тема. |
| Torrent Button 1.0.0 | https://hub.alcopa.cc/dl/torrent_button/v1.0.0/plugin.js | Штатный переход Lampa к торрентовым источникам. |
| Suggest 1.3.2 | https://nikitagk22.github.io/suggest.js | Подсказки названий через kinoapi.lampac.dev. Настройки перенесены в общий каталог; удалены опрос расширений и подмена manifest; добавлены отмена запросов, безопасный вывод текста и общая палитра. |
| Autopilot 2.1.34 | https://hub.alcopa.cc/dl/alc_auto/v2.1.34/plugin.js | Группировка онлайн-источников, озвучки и серии. Исправлено преобразование em/rem в пиксели при раскладке озвучек. |
| Nova Plus (снимок 20.10.2026) | https://amikdn.github.io/nova_plus.js | Интерфейс окна онлайн-источников: шапка, озвучки, серии и файлы, выбор качества и продолжение просмотра. Настройки включены в общие разделы. Завершающий обфусцированный блок случайной подмены постеров исключён. |
| Nova Plus Community 1.0.0 (выборочная адаптация) | `nova-plus-community.js`, предоставлен пользователем 21.10.2026 | Использованы подходы к чтению штатных таймкодов, восстановлению сезона, проверке наличия видео, отмене устаревших проверок и объединению запросов логотипов. Блок конфигурации серверов и авторизации не переносился; сохранены существующие настройки и загрузка внешних изображений. |
| Card Overlay (адаптация отдельных механизмов) | https://amikdn.github.io/card_overlay.js | Резерв определения качества, очистка кеша и размещение меток без перекрытий. Реализованы в `src/online-quality.js`, `src/cache-control.js` и `src/badge-layout.js` в общем оформлении. Alloha запрашивается через настроенный Lampac; чужие API-токены и завершающий блок подмены постеров не включены. |

Из Torrent Button и Autopilot убраны отдельные информационные заставки после маркера `/*~*/`.
Код серверного доступа, конфигурация источников и их ограничения не изменялись.
В присланных файлах адаптеров отдельная лицензия не указана; новая лицензия MIT относится только к оригинальному коду этого проекта.

Snack TV 0.8.10 и ObsiView 2.11 изучены как примеры интеграции с Lampa. Их темы и фоновые запросы не включены: оформление реализовано заново в `src/theme.css`.
При локальной установке состояния шести старых плагинов сохраняются и их отдельная загрузка отключается. Откат восстанавливает состояния.

Дополнительные компоненты:

- [Lampa](https://github.com/yumata/lampa): каталог, фокус, навигация, поиск, закладки, управление источниками и TMDB-транспорт. Upstream LICENSE — **GNU GPL v2**, копия включена в `licenses/Lampa-GPL-2.0.txt`. Само веб-приложение в `lampa.js` не включено; тестовая копия находится в `tests/fixtures/lampa-runtime/`.
- Значок вкладки использует векторные контуры `icons/safari-pinned-tab.svg` Lampa: внутренняя эмблема сохранена, внешнее кольцо замкнуто в окружность, добавлена чёрная круглая подложка. Эти производные SVG/ICO и `src/favicon.cjs` сохраняют условия GPL v2 upstream Lampa. MIT для оригинального кода проекта не меняет лицензию значка.
- [Lampa Desktop](https://github.com/ARST113/lampa-desktop): в `desktop/` находятся только дополнения для передачи данных и настройки расширений. Бинарный архив приложения в этот репозиторий не входит.
- [mpv+](https://github.com/Notme-SI/mpv-plus): локальная конфигурация пользователя и восстановленные из репозитория недостающие файлы; исходные заголовки сохранены.
- [Lampac](https://github.com/lampac-nextgen/lampac), [документация](https://docs.lampac.dev/): штатный сервер и онлайн-источники пользователя. Серверный установщик в `server/` подключает раннюю заставку и восстанавливает её после обновления веб-клиента; серверные источники и настройки доступа не меняются.
- [TorrServer](https://github.com/YouROK/TorrServer), [JacRed](https://github.com/jacred-fdb/jacred): используются через существующие настройки Lampa/Lampac.
- TheIntroDB, IntroDB, SkipDB и AniSkip: существующие в mpv+ источники пропуска фрагментов. Изменён выбор идентификаторов, а не базы таймкодов.
- jQuery, MIT: тестовая копия из Lampa в `tests/fixtures/jquery.js`; заголовок лицензии сохранён.

Для адаптеров без указанной лицензии MIT этого проекта не заявляется. Перед распространением собственной изменённой сборки учитывайте условия каждого включённого компонента.

Новый модуль не запрашивает токен Kodik: источники Lampac уже используют свои серверные интеграции.
Японские и русские названия аниме сопоставляются через данные карточки, альтернативные названия и существующую базу mpv+.

0.4.20: присланный LME Shikimori 0.3 изучен как пример цепочки размеров постера. Его код целиком, ключ TMDB и компонент не включены. Обработка modern GraphQL poster fields реализована в собственном адаптере.

### Lucide icons

[Magnet](https://lucide.dev/icons/magnet) is used in the torrent menu and detail button. [Layout Grid](https://lucide.dev/icons/layout-grid), [List Sort Ascending](https://lucide.dev/icons/list-sort-ascending), [Clapperboard](https://lucide.dev/icons/clapperboard), and [Audio Lines](https://lucide.dev/icons/audio-lines) are used in the online controls.

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

Nova Skin Fast ([arst113](https://arst113.github.io/log/nova_skin_fast.js), аудит 10.11.2026): выборочно использованы идеи пропуска неизменившихся записей кеша и пакетной вставки карточек. Реализация адаптирована в vendor/nova-plus.js; загрузчик, чужие настройки, переходы сезонов и сетевой код не переносились.
