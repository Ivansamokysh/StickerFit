(() => {
  const options = new URLSearchParams(location.search);
  const routes = {
    craft: { group: 'crafts', back: './index.html#catalog', backLabel: '← К крафтам' },
    skin: { group: 'skins', back: './skins.html', backLabel: '← К скинам' },
    sticker: { group: 'stickers', back: './stickers.html', backLabel: '← К наклейкам' },
  };
  const kind = Object.keys(routes).find((key) => options.has(key));
  if (!kind) return;

  const id = options.get(kind);
  const route = routes[kind];
  const stage = document.querySelector('#viewer-stage');
  const canvas = document.querySelector('#viewer-canvas');
  const message = document.querySelector('#viewer-message');
  const messageArea = document.querySelector('#viewer-state');
  const actions = document.querySelector('#viewer-state-actions');
  const toolbar = document.querySelector('#viewer-toolbar');
  const fullscreen = document.querySelector('#viewer-fullscreen');
  const capture = document.querySelector('#viewer-capture');
  const status = document.querySelector('#viewer-status');
  const spin = document.querySelector('#viewer-spin');
  const context = document.querySelector('#viewer-context');
  const back = document.querySelector('#viewer-back');
  let renderer;

  back.href = route.back;
  back.textContent = route.backLabel;

  function findItem() {
    if (kind === 'craft') {
      const craft = crafts.find((entry) => entry.id === id);
      return craft && { name: craft.name, detail: craft.skin.name };
    }
    if (kind === 'skin') {
      const skin = skinCatalog.find((entry) => entry.id === id);
      return skin && { name: skin.name, detail: [skin.phase, skin.rarity].filter(Boolean).join(' · ') };
    }
    const sticker = stickerCatalog.find(([key]) => key === id);
    return sticker && { name: sticker[1], detail: sticker[2] === 'Other' ? '' : sticker[2] };
  }

  function showStatus(text) {
    status.hidden = false;
    status.textContent = text;
  }

  const item = findItem();
  if (!item) {
    message.textContent = 'Предмет не найден в каталоге.';
    return;
  }
  document.title = `${item.name} — 3D-осмотр · StickerFit`;
  document.querySelector('#viewer-title').textContent = item.name;
  if (item.detail) {
    context.textContent = item.detail;
    context.hidden = false;
  }
  const models = modelCatalog[route.group];
  const asset = Object.hasOwn(models, id) ? models[id] : null;
  if (!asset) {
    message.textContent = 'Для этого предмета ещё не подключена 3D-модель.';
    return;
  }
  if (location.protocol === 'file:') {
    message.textContent = 'Открой эту карточку через локальный сайт StickerFit, чтобы загрузить модель.';
    return;
  }

  async function openModel() {
    const expected = `models/${route.group}/${id}.glb`;
    if (asset !== expected) throw new Error('Неверная ссылка на модель в базе.');
    message.textContent = 'Загружаем модель…';
    actions.hidden = true;
    stage.setAttribute('aria-busy', 'true');
    let model;
    try {
      const response = await fetch(asset, { mode: 'same-origin', redirect: 'error' });
      if (!response.ok) throw new Error('GLB-файл модели не найден рядом с сайтом.');
      if (Number(response.headers.get('Content-Length')) > 100 * 1024 ** 2) throw new Error('GLB-файл превышает 100 МБ.');
      model = await ViewerModels.load(await response.blob());
      canvas.hidden = false;
      renderer = new ViewerRenderer(canvas, showStatus);
      renderer.setModel(model);
      renderer.changeSettings({ grid: false });
      model = undefined;
      stage.classList.remove('viewer-stage-empty');
      messageArea.hidden = true;
      toolbar.hidden = false;
      document.querySelector('#viewer-help').hidden = false;
      fullscreen.hidden = !document.fullscreenEnabled || !stage.requestFullscreen;
    } catch (error) {
      ViewerModels.dispose(model);
      canvas.hidden = true;
      message.textContent = error.message;
      actions.hidden = false;
    } finally {
      stage.removeAttribute('aria-busy');
    }
  }

  document.querySelector('#viewer-reset').addEventListener('click', () => renderer?.reset());
  spin.addEventListener('click', () => {
    const active = spin.getAttribute('aria-pressed') === 'true';
    spin.setAttribute('aria-pressed', String(!active));
    renderer.changeSettings({ spin: !active });
  });
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch {
      showStatus('Полноэкранный режим недоступен.');
    }
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? 'Выйти из полного экрана' : 'На весь экран';
  });
  capture.addEventListener('click', async () => {
    capture.disabled = true;
    try {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await renderer.snapshot());
      link.download = `stickerfit-${id}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (error) {
      showStatus(error.message);
    } finally {
      capture.disabled = false;
    }
  });
  openModel().catch((error) => { message.textContent = error.message; });
})();
