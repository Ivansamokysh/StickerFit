# StickerFit

Каталог идей для CS2. В нём шесть крафтов с реальными скинами и наклейками. Можно выбрать оружие, отсортировать крафты, открыть состав и сохранить избранное.

## Запуск

Откройте `index.html` в браузере. Сборка и сервер не нужны. Для изображений предметов нужен интернет. Избранное сохраняется в браузере, если он разрешает локальное хранилище.

## База и обновление каталога

- `data/catalog.sqlite` — SQLite-база со скинами, наклейками, крафтами и их составом.
- `data/selection.json` — список крафтов и ID предметов для импорта. При обновлении базы сохраните существующие ID крафтов, чтобы избранное продолжило работать.
- `data/schema.sql` — схема базы.
- `crafts.js` — сгенерированная выгрузка SQLite для браузера. Браузер использует её напрямую, поэтому макет можно открыть локально.
- `index.html` и `styles.css` — структура и оформление.
- `app.js` — каталог, фильтры, избранное и карточки.
- `hero.jpg` — иллюстрация для главного экрана. Создана встроенным ImageGen по запросу о коллекционных голографических наклейках на тёмной сетке.

После правок в `data/selection.json` выполните из корня репозитория команду на Node.js 22.13 или новее:

```sh
node scripts/catalog.mjs refresh
```

Команда скачает каталоги скинов и наклеек из [ByMykel / CSGO-API](https://github.com/ByMykel/CSGO-API), проверит ID из подборок и обновит `data/catalog.sqlite` и `crafts.js`. Если JSON-каталоги уже лежат локально, передайте их путями в порядке `refresh skins.json stickers.json`. Если вы редактировали SQLite напрямую, обновите только выгрузку командой `node scripts/catalog.mjs export`. При следующем `refresh` база будет заново собрана по `data/selection.json`.

Изображения предметов загружаются по ссылкам из CSGO-API. Counter-Strike и изображения игровых предметов принадлежат Valve.

## Следующая версия

1. Добавить поиск по названиям скинов и наклеек.
2. Сделать превью размещения наклеек на скине и ссылки на крафты.
3. Подключить цены и добавить фильтр по бюджету.

<details>
<summary>Запрос для генерации обложки</summary>

Premium product mockup hero photo for an esports sticker collection. A cluster of four oversized floating original die-cut holographic vinyl stickers: a large acidic chartreuse comet with jagged five-point star head, a smaller white chrome skull doodle, a lime arrow folded in on itself, a small chrome four-point star. Sticker surfaces are glossy, reflective with realistic textured iridescent foil and black outlines. This is an abstract graphic collage, like collectible laptop decals in a streetwear zine. Dark neutral black-tinted charcoal backdrop with a very faint perspective square grid dissolving into darkness, subtle neon green haze behind the stickers. Stylized dynamic spacing, dramatic studio lighting, crisp shapes, front-facing modern art direction. Fit all stickers within the middle 70 percent of the frame, with air around them. Horizontal 3:2, edge-to-edge background. No lettering or numerals or branding. No objects other than stickers.

</details>
