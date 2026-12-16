const renderOrigin = 'https://reskins.gg';
const rarityLevels = {
  'Consumer Grade': 1, 'Industrial Grade': 2, 'Mil-Spec Grade': 3,
  Restricted: 4, Classified: 5, Covert: 6, Extraordinary: 6, Contraband: 7,
};
const frame = document.querySelector('#viewer-frame');
const stage = document.querySelector('#viewer-stage');
const placeholder = document.querySelector('#viewer-placeholder');
const title = document.querySelector('#viewer-item');
const status = document.querySelector('#viewer-status');
const copy = document.querySelector('#viewer-copy');
const fullscreen = document.querySelector('#viewer-fullscreen');
const external = document.querySelector('#viewer-external');
const importForm = document.querySelector('#viewer-import-form');
const input = document.querySelector('#viewer-inspect-input');
const params = new URLSearchParams(location.search);
const canEmbed = location.protocol === 'http:' || location.protocol === 'https:';

let currentHex;
let loadTimer;

function studioUrl(hex) {
  const url = new URL(`/ru/embed/studio/${hex}`, renderOrigin);
  url.search = new URLSearchParams({
    bg: '141714', surface: '1a1e19', accent: 'c6fb42', text: 'f3f4ef', muted: 'a9aea5',
    font: 'inter', shape: 'soft', layout: 'columns', volume: '0',
  });
  return url;
}

function showItem(hex, name) {
  clearTimeout(loadTimer);
  currentHex = hex;
  title.textContent = name;
  frame.title = `3D-студия — ${name}`;
  status.textContent = 'Загрузка модели и текстур…';
  copy.disabled = false;
  external.href = studioUrl(hex).href;
  if (!canEmbed) {
    placeholder.textContent = 'Для просмотра внутри StickerFit открой сайт через HTTP или HTTPS.';
    status.textContent = 'Этот предмет можно открыть в 3D-студии в отдельной вкладке.';
    return;
  }
  frame.hidden = false;
  frame.src = external.href;
  loadTimer = setTimeout(() => {
    status.textContent = 'Студия долго отвечает. Попробуй открыть её в отдельной вкладке.';
  }, 20_000);
}

window.addEventListener('message', (event) => {
  if (event.origin !== renderOrigin || event.source !== frame.contentWindow) return;
  if (event.data?.type === 'reskins:ready' || event.data?.type === 'reskins:item') {
    clearTimeout(loadTimer);
    status.textContent = 'Вращай модель перетаскиванием и приближай колесом или жестом.';
  }
  if (event.data?.type === 'reskins:item' && typeof event.data.inspectHex === 'string') {
    const updated = inspectHexFromInput(event.data.inspectHex);
    if (updated) {
      currentHex = updated;
      external.href = studioUrl(updated).href;
    }
  }
});

copy.addEventListener('click', async () => {
  const link = `steam://rungame/730/76561202255233023/+csgo_econ_action_preview%20${currentHex}`;
  try {
    await navigator.clipboard.writeText(link);
    status.textContent = 'Ссылка осмотра скопирована.';
  } catch {
    importForm.closest('details').open = true;
    input.value = link;
    input.setCustomValidity('');
    input.focus();
    input.select();
    status.textContent = 'Ссылка выделена. Скопируй её из поля.';
  }
});

if (canEmbed && document.fullscreenEnabled && stage.requestFullscreen) {
  fullscreen.hidden = false;
  fullscreen.addEventListener('click', async () => {
    try {
      await stage.requestFullscreen();
    } catch {
      status.textContent = 'Полноэкранный режим недоступен в этом окне.';
    }
  });
}

input.addEventListener('input', () => input.setCustomValidity(''));
importForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const hex = inspectHexFromInput(input.value);
  if (!hex) {
    input.setCustomValidity('Вставь ссылку осмотра из игры с HEX-кодом предмета. Старые ссылки Steam Market не подходят.');
    input.reportValidity();
    return;
  }
  showItem(hex, 'Предмет по ссылке осмотра');
});

const craft = crafts.find((item) => item.id === params.get('craft'));
const requestedId = craft?.skin.id ?? params.get('skin') ?? 'skin-91a429af4a60';
const skin = skinCatalog.find((item) => item.id === requestedId);
const inspect = skinInspectData[requestedId];

if (skin && inspect) {
  const [weaponIndex, paintIndex, minFloat, maxFloat] = inspect;
  const wear = Math.min(maxFloat ?? 1, Math.max(minFloat ?? 0, 0.15));
  const stickers = craft?.stickers.flatMap((sticker) => Array(sticker.amount).fill(Number(sticker.id.split('-')[1]))) ?? [];
  const hex = encodeInspectItem({ weaponIndex, paintIndex, wear, seed: 1, rarity: rarityLevels[skin.rarity], stickers });
  showItem(hex, [craft?.name, skin.name, skin.phase].filter(Boolean).join(' · '));
} else {
  placeholder.textContent = 'Скин не найден. Выбери предмет в каталоге или вставь ссылку осмотра.';
}
