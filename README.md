# StickerFit

Каталог идей для CS2. На главной шесть крафтов с реальными скинами и наклейками. В базе 2 246 скинов и 11 907 наклеек из CSGO-API. У скинов есть поиск и фильтры по категории и модели, у наклеек — поиск и фильтр по эффекту.

## 3D-просмотр

Кнопка «3D» появляется у предметов, для которых в базе зарегистрирован GLB. Просмотрщик загружает этот файл с того же сайта и рисует его в WebGL 2. Модель можно вращать, приближать, открывать на весь экран и сохранять снимок в PNG.

Репозиторий содержит каталог предметов. Исходный API публикует сведения и ссылки на изображения. [Скины в CSGO-API](https://bymykel.com/CSGO-API/skins.html) · [Наклейки в CSGO-API](https://bymykel.com/CSGO-API/stickers.html)

### Подключение набора моделей

Разместите готовые GLB, которые разрешено публиковать на вашем сайте, под соответствующими ID из SQLite:

- `models/skins/<skin-id>.glb` — модель скина с точной текстурой и нужной фазой.
- `models/stickers/<sticker-id>.glb` — модель наклейки с её материалом.
- `models/crafts/<craft-id>.glb` — скин и наклейки в нужных местах на одной модели.

Запустите `node scripts/catalog.mjs models`. Команда сверяет файлы с ID предметов, обновляет пути в SQLite и выгрузку `data/models.js`. Страницы автоматически подхватывают зарегистрированные модели. Для локального просмотра запустите `node scripts/serve.mjs` и откройте `http://127.0.0.1:4173/`.

Поддерживается статический GLB 2.0 до 100 МБ со встроенными текстурами PNG, JPEG или WebP. Экспортируйте без Draco, Meshopt и KTX2. [Спецификация glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)

## Запуск

Откройте `index.html` в браузере. Сборка и сервер не нужны. Для изображений предметов нужен интернет. Избранное сохраняется в браузере, если он разрешает локальное хранилище.

## База и обновление каталога

- `data/catalog.sqlite` — SQLite со всеми скинами из `skins.json`, всеми наклейками из `stickers.json`, крафтами и путями к зарегистрированным моделям. Фазы Doppler идут отдельными записями, а состояния, StatTrak и Souvenir указаны в свойствах скина.
- `data/selection.json` — список крафтов и ID предметов для импорта. При обновлении базы сохраните существующие ID крафтов, чтобы избранное продолжило работать.
- `data/schema.sql` — схема базы.
- `crafts.js`, `data/skins.js`, `data/stickers.js` и `data/models.js` — сгенерированные выгрузки SQLite для браузера.
- `index.html`, `skins.html`, `stickers.html` и `styles.css` — структура и оформление.
- `app.js` — крафты, избранное и карточки. `skin-browser.js` и `sticker-browser.js` — поиск, фильтры и разбивка на страницы.
- `viewer-model.js`, `viewer-renderer.js` и `viewer-math.js` — чтение GLB, шейдеры WebGL и вычисления для камеры и сцены. `viewer.js` — автоматическая загрузка модели выбранного предмета.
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
