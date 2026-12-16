const categoryNames = {
  Rifles: 'Винтовки',
  Pistols: 'Пистолеты',
  SMGs: 'Пистолеты-пулемёты',
  Heavy: 'Тяжёлое оружие',
  Equipment: 'Снаряжение',
  Knives: 'Ножи',
  Gloves: 'Перчатки',
};
const wearNames = {
  'Factory New': 'Прямо с завода',
  'Minimal Wear': 'Немного поношенное',
  'Field-Tested': 'После полевых испытаний',
  'Well-Worn': 'Поношенное',
  'Battle-Scarred': 'Закалённое в боях',
};
const sortNames = new Intl.Collator('ru', { numeric: true });
const formatNumber = new Intl.NumberFormat('ru');
const pageSize = 24;
const search = document.querySelector('#skin-search');
const category = document.querySelector('#skin-category');
const weapon = document.querySelector('#skin-weapon');
const results = document.querySelector('#skin-result-count');
const grid = document.querySelector('#skin-grid');
const pagination = document.querySelector('#skin-pagination');
const pageNumber = document.querySelector('#skin-page-number');
const previous = document.querySelector('#skin-prev');
const next = document.querySelector('#skin-next');
const dialog = document.querySelector('#skin-dialog');
const detail = document.querySelector('#skin-detail');
let page = 1;

function normalizeSearch(text) {
  return text.normalize('NFKD').toLocaleLowerCase().replace(/\p{M}+/gu, '').trim();
}

function categoryName(value) {
  return categoryNames[value] ?? value;
}

const searchableSkins = skinCatalog.map((skin) => ({
  skin,
  searchText: normalizeSearch([skin.name, skin.weapon, skin.phase, categoryName(skin.category)].join(' ')),
}));

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function preview(skin, lazy = true) {
  const art = createElement('div', 'skin-catalog-art');
  const fallback = createElement('span', 'image-fallback', skin.weapon);
  const image = createElement('img', 'item-image');
  image.alt = '';
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  if (lazy) image.loading = 'lazy';
  image.addEventListener('error', () => art.classList.add('image-missing'), { once: true });
  image.src = skin.image;
  art.append(fallback, image);
  if (/^#[0-9a-f]{6}$/i.test(skin.color)) art.style.setProperty('--rarity-color', skin.color);
  return art;
}

function viewSkinLink(skin, className, label) {
  const link = createElement('a', className, label);
  link.href = `./viewer.html?skin=${encodeURIComponent(skin.id)}`;
  return link;
}

function openSkin(skin) {
  const body = createElement('div', 'detail-body');
  const title = createElement('h2', '', skin.name);
  title.id = 'skin-dialog-title';
  const properties = [categoryName(skin.category), skin.rarity, skin.phase].filter(Boolean);
  body.append(createElement('p', 'skin-name', properties.join(' · ')), title);
  if (skin.wears.length) {
    body.append(createElement('p', 'skin-wears', `Состояния · ${skin.wears.map((wear) => wearNames[wear] ?? wear).join(', ')}`));
  }
  const variants = [...(skin.stattrak ? ['StatTrak™'] : []), ...(skin.souvenir ? ['Souvenir'] : [])];
  if (variants.length) body.append(createElement('p', 'skin-wears', `Варианты · ${variants.join(', ')}`));
  if (Object.hasOwn(modelCatalog.skins, skin.id)) body.append(viewSkinLink(skin, 'primary-button', 'Открыть в 3D'));
  else body.append(createElement('p', 'skin-wears', '3D-модель пока недоступна.'));
  detail.replaceChildren(preview(skin, false), body);
  dialog.showModal();
}

function skinCard(skin) {
  const article = createElement('article', 'craft-card skin-catalog-card');
  const body = createElement('div', 'card-body');
  const heading = createElement('h2', '', skin.name);
  const button = createElement('button', 'card-open', 'Подробнее');
  button.type = 'button';
  button.setAttribute('aria-label', `Подробнее о скине ${skin.name}${skin.phase ? `, ${skin.phase}` : ''}`);
  button.addEventListener('click', () => openSkin(skin));
  const actions = createElement('div', 'skin-card-actions');
  actions.append(button);
  if (Object.hasOwn(modelCatalog.skins, skin.id)) {
    const viewLink = viewSkinLink(skin, 'skin-card-view', '3D ↗');
    viewLink.setAttribute('aria-label', `Открыть в 3D ${skin.name}${skin.phase ? `, ${skin.phase}` : ''}`);
    actions.append(viewLink);
  } else actions.append(createElement('span', 'model-unavailable', 'Нет 3D'));
  body.append(createElement('p', 'skin-name', [skin.rarity, skin.phase].filter(Boolean).join(' · ')), heading, actions);
  article.append(preview(skin), body);
  return article;
}

function uniqueOptions(values) {
  return [...new Set(values)].sort((a, b) => sortNames.compare(a, b));
}

function updateWeaponOptions() {
  const models = uniqueOptions(skinCatalog
    .filter((skin) => !category.value || skin.category === category.value)
    .map((skin) => skin.weapon));
  const current = weapon.value;
  weapon.replaceChildren(new Option('Все модели', ''), ...models.map((model) => new Option(model, model)));
  if (models.includes(current)) weapon.value = current;
}

function renderSkins() {
  const terms = normalizeSearch(search.value).split(/[\s|]+/).filter(Boolean);
  const filtered = searchableSkins.filter(({ skin, searchText }) =>
    (!category.value || skin.category === category.value) &&
    (!weapon.value || skin.weapon === weapon.value) &&
    terms.every((term) => searchText.includes(term)),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  page = Math.min(page, totalPages);
  const offset = (page - 1) * pageSize;
  results.textContent = `Найдено ${formatNumber.format(filtered.length)} из ${formatNumber.format(skinCatalog.length)}`;
  pagination.hidden = totalPages === 1;
  pageNumber.textContent = `Страница ${page} из ${totalPages}`;
  previous.disabled = page === 1;
  next.disabled = page === totalPages;
  if (filtered.length) {
    grid.replaceChildren(...filtered.slice(offset, offset + pageSize).map(({ skin }) => skinCard(skin)));
  } else {
    grid.replaceChildren(createElement('p', 'empty-state', 'Скины не найдены. Измени запрос или выбери другую категорию.'));
  }
}

function changePage(direction) {
  page += direction;
  renderSkins();
  results.focus({ preventScroll: true });
  results.scrollIntoView({ block: 'start' });
}

function resetPage() {
  page = 1;
  renderSkins();
}

const categories = uniqueOptions(skinCatalog.map((skin) => skin.category))
  .sort((a, b) => sortNames.compare(categoryName(a), categoryName(b)));
for (const value of categories) category.add(new Option(categoryName(value), value));
updateWeaponOptions();
search.addEventListener('input', resetPage);
category.addEventListener('change', () => {
  updateWeaponOptions();
  resetPage();
});
weapon.addEventListener('change', resetPage);
previous.addEventListener('click', () => changePage(-1));
next.addEventListener('click', () => changePage(1));
renderSkins();
