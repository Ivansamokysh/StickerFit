(() => {
  const search = document.querySelector('#sticker-search');
  const filter = document.querySelector('#sticker-effect');
  const result = document.querySelector('#sticker-result');
  const list = document.querySelector('#sticker-list');
  const pagination = document.querySelector('#sticker-pagination');
  const pageNumber = document.querySelector('#sticker-page-number');
  const previous = document.querySelector('#sticker-prev');
  const next = document.querySelector('#sticker-next');
  const number = new Intl.NumberFormat('ru');
  const pageSize = 30;
  const effects = {
    Other: 'Другие', Foil: 'Металлическая', Holo: 'Голографическая', Gold: 'Золотая',
    Glitter: 'С блёстками', Lenticular: 'Лентикулярная', Embroidered: 'Вышитая',
  };
  let page = 1;
  let matched = [];

  const normalize = (value) => value.normalize('NFKD').toLowerCase().replace(/\p{M}+/gu, '').trim();
  const searchable = stickerCatalog.map(([id, name, effect]) => ({ id, name, effect, text: normalize(`${id} ${name}`) }));
  for (const effect of [...new Set(searchable.map((item) => item.effect))].sort()) filter.add(new Option(effects[effect] ?? effect, effect));

  function row({ id, name, effect }) {
    const item = document.createElement('li');
    const heading = document.createElement('h2');
    heading.textContent = name;
    item.append(heading);
    if (effect !== 'Other') {
      const tag = document.createElement('span');
      tag.className = 'sticker-effect';
      tag.textContent = effects[effect] ?? effect;
      item.append(tag);
    }
    if (Object.hasOwn(modelCatalog.stickers, id)) {
      const link = document.createElement('a');
      link.className = 'skin-card-view';
      link.href = `./viewer.html?sticker=${encodeURIComponent(id)}`;
      link.textContent = '3D ↗';
      link.setAttribute('aria-label', `Осмотреть ${name} в 3D`);
      item.append(link);
    } else {
      const unavailable = document.createElement('span');
      unavailable.className = 'model-unavailable';
      unavailable.textContent = 'Нет 3D';
      item.append(unavailable);
    }
    return item;
  }

  function render() {
    const pages = Math.max(1, Math.ceil(matched.length / pageSize));
    page = Math.max(1, Math.min(page, pages));
    const start = (page - 1) * pageSize;
    result.textContent = `Найдено ${number.format(matched.length)} из ${number.format(searchable.length)}`;
    pagination.hidden = pages === 1;
    pageNumber.textContent = `Страница ${page} из ${pages}`;
    previous.disabled = page === 1;
    next.disabled = page === pages;
    if (matched.length) list.replaceChildren(...matched.slice(start, start + pageSize).map(row));
    else {
      const empty = document.createElement('li');
      empty.className = 'empty-state';
      empty.textContent = 'Наклейки не найдены.';
      list.replaceChildren(empty);
    }
  }

  function updateSearch() {
    const words = normalize(search.value).split(/\s+/).filter(Boolean);
    matched = searchable.filter((item) => (!filter.value || item.effect === filter.value) && words.every((word) => item.text.includes(word)));
    page = 1;
    render();
  }

  function move(offset) {
    page += offset;
    render();
    result.focus({ preventScroll: true });
    result.scrollIntoView({ block: 'start' });
  }

  search.addEventListener('input', updateSearch);
  filter.addEventListener('change', updateSearch);
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  updateSearch();
})();
