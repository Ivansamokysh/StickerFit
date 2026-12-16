const grid = document.querySelector('#craft-grid');
const filters = document.querySelector('#filters');
const sort = document.querySelector('#sort');
const savedToggle = document.querySelector('#saved-toggle');
const savedCount = document.querySelector('#saved-count');
const resultCount = document.querySelector('#result-count');
const catalog = document.querySelector('#catalog');
const craftDialog = document.querySelector('#craft-dialog');
const craftDetail = document.querySelector('#craft-detail');
const aboutDialog = document.querySelector('#about-dialog');
const storageKey = 'stickerfit-favorites-v1';
const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'USD' });
const countFormat = new Intl.PluralRules('ru');
const countLabels = { one: 'крафт', few: 'крафта', many: 'крафтов', other: 'крафта' };

let selectedWeapon = '';
let onlySaved = false;
let saved = new Set();

try {
  const stored = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(stored)) {
    saved = new Set(crafts.filter((craft) => stored.includes(craft.id)).map((craft) => craft.id));
  }
} catch {
  // Favorites still work for the current visit if browser storage is unavailable.
}

function totalPrice(craft) {
  return craft.skinPrice + craft.stickers.reduce((sum, sticker) => sum + sticker.price * sticker.amount, 0);
}

function stickerCount(craft) {
  return craft.stickers.reduce((sum, sticker) => sum + sticker.amount, 0);
}

function craftArtwork(craft) {
  const marks = craft.stickers.flatMap((sticker) => Array(sticker.amount).fill(sticker.mark));
  return `<div class="craft-art theme-${craft.theme}" aria-hidden="true">
    <div class="art-type">${craft.weapon}</div>
    <div class="art-stickers">${marks.map((mark) => `<span>${mark}</span>`).join('')}</div>
  </div>`;
}

function updateFavoriteButton(button, craft) {
  const active = saved.has(craft.id);
  button.setAttribute('aria-pressed', String(active));
  button.setAttribute('aria-label', active ? `Убрать ${craft.name} из избранного` : `Сохранить ${craft.name} в избранное`);
  button.firstElementChild.textContent = active ? '♥' : '♡';
  const label = button.querySelector('.favorite-label');
  if (label) label.textContent = active ? 'В избранном' : 'В избранное';
}

function updateSavedCount() {
  savedCount.textContent = saved.size;
  savedToggle.setAttribute('aria-pressed', String(onlySaved));
}

function toggleFavorite(craft) {
  if (saved.has(craft.id)) saved.delete(craft.id);
  else saved.add(craft.id);

  try {
    localStorage.setItem(storageKey, JSON.stringify([...saved]));
  } catch {
    // Persistence is optional for a locally opened preview.
  }

  updateSavedCount();
  if (onlySaved) {
    return renderCatalog();
  }

  const cardButton = grid.querySelector(`[data-save="${craft.id}"]`);
  if (cardButton) updateFavoriteButton(cardButton, craft);
}

function renderCatalog() {
  const visible = crafts.filter((craft) =>
    (!selectedWeapon || craft.weapon === selectedWeapon) && (!onlySaved || saved.has(craft.id)),
  );

  if (sort.value === 'price-asc') visible.sort((a, b) => totalPrice(a) - totalPrice(b));
  if (sort.value === 'price-desc') visible.sort((a, b) => totalPrice(b) - totalPrice(a));

  for (const filter of filters.querySelectorAll('button')) {
    filter.setAttribute('aria-pressed', String(filter.dataset.weapon === selectedWeapon));
  }

  resultCount.textContent = `${visible.length} ${countLabels[countFormat.select(visible.length)]}`;
  if (!visible.length) {
    grid.innerHTML = `<p class="empty-state">${selectedWeapon ? 'Нет сохранённых крафтов для этого оружия.' : 'Сохранённые крафты появятся здесь. Нажми на сердечко в каталоге.'}</p>`;
    return;
  }

  grid.innerHTML = visible.map((craft) => `
    <article class="craft-card">
      ${craftArtwork(craft)}
      <button class="favorite-button card-favorite" type="button" data-save="${craft.id}"><span aria-hidden="true"></span></button>
      <div class="card-body">
        <p class="skin-name">${craft.weapon} · ${craft.skin}</p>
        <h3>${craft.name}</h3>
        <div class="card-meta"><span>Наклеек <b>${stickerCount(craft)}</b></span><strong>${money.format(totalPrice(craft))}</strong></div>
        <button class="card-open" type="button" data-open="${craft.id}" aria-label="Открыть крафт ${craft.name}">Состав крафта <span aria-hidden="true">↗</span></button>
      </div>
    </article>`).join('');

  visible.forEach((craft) => updateFavoriteButton(grid.querySelector(`[data-save="${craft.id}"]`), craft));
}

function openCraft(craft) {
  craftDetail.innerHTML = `
    ${craftArtwork(craft)}
    <div class="detail-body">
      <p class="skin-name">${craft.weapon} · ${craft.skin}</p>
      <h2 id="craft-dialog-title">${craft.name}</h2>
      <dl class="breakdown">
        <div><dt>Скин</dt><dd>${money.format(craft.skinPrice)}</dd></div>
        ${craft.stickers.map((sticker) => `<div>
          <dt><span class="sticker-mark" aria-hidden="true">${sticker.mark}</span> ${sticker.name} × ${sticker.amount}</dt>
          <dd>${money.format(sticker.price * sticker.amount)}</dd>
        </div>`).join('')}
        <div class="detail-total"><dt>Демо-цена</dt><dd>${money.format(totalPrice(craft))}</dd></div>
      </dl>
      <button class="outline-button detail-favorite" type="button"><span aria-hidden="true"></span><span class="favorite-label"></span></button>
    </div>`;

  const button = craftDetail.querySelector('.detail-favorite');
  updateFavoriteButton(button, craft);
  button.addEventListener('click', () => {
    toggleFavorite(craft);
    updateFavoriteButton(button, craft);
  });
  craftDialog.showModal();
}

const weapons = ['', ...new Set(crafts.map((craft) => craft.weapon))];
for (const weapon of weapons) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.weapon = weapon;
  button.textContent = weapon || 'Все';
  button.addEventListener('click', () => {
    selectedWeapon = weapon;
    renderCatalog();
  });
  filters.append(button);
}

sort.addEventListener('change', renderCatalog);
savedToggle.addEventListener('click', () => {
  onlySaved = !onlySaved;
  selectedWeapon = '';
  updateSavedCount();
  renderCatalog();
  catalog.scrollIntoView();
});

grid.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const craft = crafts.find((item) => item.id === (button.dataset.open || button.dataset.save));
  if (button.dataset.open) openCraft(craft);
  if (button.dataset.save) {
    toggleFavorite(craft);
    if (onlySaved) (grid.querySelector('[data-save]') || savedToggle).focus({ preventScroll: true });
  }
});

document.querySelector('#about-button').addEventListener('click', () => aboutDialog.showModal());
craftDialog.addEventListener('close', () => {
  if (onlySaved && document.activeElement === document.body) savedToggle.focus();
});

updateSavedCount();
renderCatalog();
