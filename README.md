# StickerFit

Каталог идей для CS2. На главной шесть крафтов с реальными скинами и наклейками. На странице «Скины» доступны все раскраски оружия, ножей и перчаток из каталога CSGO-API, с поиском и фильтрами по категории и модели.

## 3D-просмотр

На сайте откройте раздел «3D», кнопку «3D» в каталоге или «Открыть крафт в 3D» в карточке крафта. Встроенная [студия reskins.gg](https://reskins.gg/embed) загружает реальные 3D-модели и поддерживает вращение, зум, смену износа, паттерна и настройку наклеек. Для крафтов стартовая раскладка строится по порядку наклеек в базе. Точные координаты можно поменять в студии.

Для локального просмотра запустите `node scripts/serve.mjs` и откройте `http://127.0.0.1:4173/viewer.html`. Если открыть `viewer.html` как файл, кнопка «Открыть отдельно» запустит 3D-студию в новой вкладке.

Для просмотра нужен интернет и браузер с поддержкой 3D. Вставить можно ссылку осмотра CS2 со встроенным HEX-кодом или сам HEX-код. Студия открывается в одном iframe при переходе в раздел. Рендеринг и поддержка отдельных моделей зависят от reskins.gg.

## Запуск

Откройте `index.html` в браузере. Сборка и сервер не нужны. Для изображений предметов нужен интернет. Избранное сохраняется в браузере, если он разрешает локальное хранилище.

## База и обновление каталога

- `data/catalog.sqlite` — SQLite-база со всеми скинами из endpoint `skins.json`, наклейками для крафтов и связями между ними. Фазы Doppler идут отдельными записями, а состояния, StatTrak и Souvenir указаны в свойствах скина.
- `data/selection.json` — список крафтов и ID предметов для импорта. При обновлении базы сохраните существующие ID крафтов, чтобы избранное продолжило работать.
- `data/schema.sql` — схема базы.
- `crafts.js`, `data/skins.js` и `data/inspect-skins.js` — сгенерированные выгрузки SQLite. Браузер использует их напрямую, поэтому сайт можно открыть локально.
- `index.html`, `skins.html` и `styles.css` — структура и оформление.
- `app.js` — крафты, избранное и карточки. `skin-browser.js` — поиск, фильтры и разбивка каталога скинов по страницам.
- `hero.jpg` — иллюстрация для главного экрана. Создана встроенным ImageGen по запросу о коллекционных голографических наклейках на тёмной сетке.

После правок в `data/selection.json` выполните из корня репозитория команду на Node.js 22.13 или новее:

```sh
node scripts/catalog.mjs refresh
```

Команда скачает каталоги скинов и наклеек из [ByMykel / CSGO-API](https://github.com/ByMykel/CSGO-API), проверит ID из подборок и обновит SQLite и выгрузки для сайта. Если JSON-каталоги уже лежат локально, передайте их путями в порядке `refresh skins.json stickers.json`. Если вы редактировали SQLite напрямую, обновите только выгрузки командой `node scripts/catalog.mjs export`. При следующем `refresh` каталог будет заново собран из CSGO-API, а крафты — по `data/selection.json`.

Изображения предметов загружаются по ссылкам из CSGO-API. Counter-Strike и изображения игровых предметов принадлежат Valve.

## Следующая версия

1. Добавить поиск по составу крафта.
2. Добавить ссылки на отдельные крафты в каталоге.
3. Подключить цены и добавить фильтр по бюджету.

<details>
<summary>Запрос для генерации обложки</summary>

Premium product mockup hero photo for an esports sticker collection. A cluster of four oversized floating original die-cut holographic vinyl stickers: a large acidic chartreuse comet with jagged five-point star head, a smaller white chrome skull doodle, a lime arrow folded in on itself, a small chrome four-point star. Sticker surfaces are glossy, reflective with realistic textured iridescent foil and black outlines. This is an abstract graphic collage, like collectible laptop decals in a streetwear zine. Dark neutral black-tinted charcoal backdrop with a very faint perspective square grid dissolving into darkness, subtle neon green haze behind the stickers. Stylized dynamic spacing, dramatic studio lighting, crisp shapes, front-facing modern art direction. Fit all stickers within the middle 70 percent of the frame, with air around them. Horizontal 3:2, edge-to-edge background. No lettering or numerals or branding. No objects other than stickers.

</details>
