(() => {
  const params = new URLSearchParams(location.search);
  const craft = crafts.find((entry) => entry.id === params.get('craft'));
  const skin = skinCatalog.find((entry) => entry.id === (craft?.skin.id ?? params.get('skin')));
  const modelKey = skin?.id ?? 'viewer';
  const stage = document.querySelector('#viewer-stage');
  const viewport = document.querySelector('#viewer-viewport');
  const canvas = document.querySelector('#viewer-canvas');
  const canvasMessage = document.querySelector('#viewer-canvas-message');
  const context = document.querySelector('#viewer-context');
  const toolbar = document.querySelector('#viewer-toolbar');
  const settings = document.querySelector('#viewer-settings');
  const fullscreen = document.querySelector('#viewer-fullscreen');
  const fileInput = document.querySelector('#viewer-file');
  const pick = document.querySelector('#viewer-pick');
  const drop = document.querySelector('#viewer-drop');
  const remember = document.querySelector('#viewer-remember');
  const remove = document.querySelector('#viewer-remove');
  const modelName = document.querySelector('#viewer-model-name');
  const caption = document.querySelector('#viewer-model-caption');
  const status = document.querySelector('#viewer-status');
  const capture = document.querySelector('#viewer-capture');
  const number = new Intl.NumberFormat('ru');
  let databasePromise;
  let renderer;
  let loaded;
  let activeFile;
  let request = 0;

  if (skin) {
    context.textContent = [craft?.name, skin.name, skin.phase].filter(Boolean).join(' · ');
    context.hidden = false;
  }

  function showStatus(text, error = false) {
    status.textContent = text;
    status.dataset.level = error ? 'error' : 'info';
  }

  function localDatabase() {
    databasePromise ??= new Promise((resolve, reject) => {
      const connection = indexedDB.open('stickerfit-local-models', 1);
      connection.onupgradeneeded = () => connection.result.createObjectStore('models');
      connection.onsuccess = () => {
        const database = connection.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = undefined;
        };
        resolve(database);
      };
      connection.onerror = () => reject(connection.error);
      connection.onblocked = () => reject(new Error('Хранилище уже открыто в другом окне.'));
    });
    return databasePromise;
  }

  async function storedModel(mode, record) {
    const database = await localDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('models', mode === 'get' ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('models');
      let operation;
      if (mode === 'get') operation = store.get(modelKey);
      else if (mode === 'put') operation = store.put(record, modelKey);
      else operation = store.delete(modelKey);
      transaction.oncomplete = () => resolve(operation.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  function display(model, file, name) {
    renderer.setModel(model);
    ViewerModels.dispose(loaded);
    loaded = model;
    activeFile = file ? { file, name } : undefined;
    modelName.textContent = name;
    caption.textContent = file ? `Вершин ${number.format(model.vertices)} · Текстур ${number.format(model.images.size)}`
      : craft ? 'Демо. Для осмотра этого крафта загрузи его GLB с текстурами и наклейками.'
      : skin ? 'Демо. Загрузи GLB, чтобы привязать модель к выбранному скину.'
      : 'Образец для проверки камеры и освещения. Можно открыть свою модель GLB 2.0 со встроенными текстурами.';
    remove.hidden = !file;
    canvasMessage.hidden = true;
  }

  async function loadFile(file, { restore = false, name = file?.name ?? 'Локальная модель' } = {}) {
    if (!file) return;
    const id = ++request;
    let model;
    showStatus('Читаем модель и текстуры…');
    viewport.setAttribute('aria-busy', 'true');
    try {
      model = await ViewerModels.load(file);
      if (id !== request) return;
      display(model, file, name);
      model = undefined;
      showStatus(restore ? 'Открыта сохранённая модель.' : 'Модель открыта.');
      if (!restore && remember.checked) {
        try {
          await storedModel('put', { file, name });
          if (id === request) showStatus(skin ? 'Модель сохранена для этого скина.' : 'Модель сохранена в браузере.');
        } catch {
          if (id === request) showStatus('Модель открыта. Хранилище браузера недоступно.');
        }
      }
    } catch (error) {
      if (id === request) showStatus(error.message, true);
    } finally {
      ViewerModels.dispose(model);
      if (id === request) viewport.removeAttribute('aria-busy');
    }
  }

  try {
    renderer = new ViewerRenderer(canvas, (text) => showStatus(text));
    display(createViewerDemo(), null, 'Демо StickerFit');
    toolbar.hidden = false;
    settings.hidden = false;
  } catch (error) {
    canvasMessage.textContent = error.message;
    canvasMessage.hidden = false;
    pick.disabled = true;
    remember.disabled = true;
    return;
  }

  storedModel('get').then((saved) => {
    if (saved?.file && request === 0) loadFile(saved.file, { restore: true, name: saved.name });
  }).catch(() => { remember.checked = false; });

  pick.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    loadFile(fileInput.files[0]);
    fileInput.value = '';
  });

  for (const area of [drop, viewport]) {
    area.addEventListener('dragover', (event) => {
      if (!Array.from(event.dataTransfer.types).includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      area.classList.add('dragging');
    });
    area.addEventListener('dragleave', (event) => {
      if (!area.contains(event.relatedTarget)) area.classList.remove('dragging');
    });
    area.addEventListener('drop', (event) => {
      event.preventDefault();
      area.classList.remove('dragging');
      loadFile(event.dataTransfer.files[0]);
    });
  }

  remember.addEventListener('change', async () => {
    if (!activeFile) return;
    try {
      if (remember.checked) await storedModel('put', activeFile);
      else await storedModel('delete');
      showStatus(remember.checked ? 'Модель сохранена в браузере.' : 'Модель оставлена только в этой вкладке.');
    } catch {
      showStatus('Хранилище браузера недоступно.', true);
    }
  });

  remove.addEventListener('click', async () => {
    ++request;
    viewport.removeAttribute('aria-busy');
    try {
      display(createViewerDemo(), null, 'Демо StickerFit');
      await storedModel('delete');
      if (!activeFile) showStatus('Открыта демонстрационная модель.');
    } catch (error) {
      showStatus(error.message, true);
    }
  });

  toolbar.addEventListener('click', (event) => {
    const view = event.target.closest('button[data-view]')?.dataset.view;
    if (view) renderer.look(view);
  });

  for (const button of settings.querySelectorAll('[data-environment]')) {
    button.addEventListener('click', () => {
      for (const option of settings.querySelectorAll('[data-environment]')) option.setAttribute('aria-pressed', String(option === button));
      viewport.dataset.environment = button.dataset.environment;
      renderer.changeSettings({ environment: button.dataset.environment });
    });
  }
  document.querySelector('#viewer-light').addEventListener('input', (event) =>
    renderer.changeSettings({ light: Number(event.target.value) * Math.PI / 180 }));
  document.querySelector('#viewer-grid').addEventListener('change', (event) => renderer.changeSettings({ grid: event.target.checked }));
  document.querySelector('#viewer-spin').addEventListener('change', (event) => renderer.changeSettings({ spin: event.target.checked }));

  if (document.fullscreenEnabled && stage.requestFullscreen) {
    fullscreen.hidden = false;
    fullscreen.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await stage.requestFullscreen();
      } catch {
        showStatus('Полноэкранный режим недоступен.', true);
      }
    });
    document.addEventListener('fullscreenchange', () => {
      fullscreen.textContent = document.fullscreenElement ? 'Выйти из полного экрана' : 'На весь экран';
    });
  }

  capture.addEventListener('click', async () => {
    capture.disabled = true;
    try {
      const blob = await renderer.snapshot();
      const download = document.createElement('a');
      const name = (activeFile?.name ?? 'stickerfit-demo').replace(/\.glb$/i, '');
      download.href = URL.createObjectURL(blob);
      download.download = `${name}.png`;
      download.click();
      setTimeout(() => URL.revokeObjectURL(download.href), 1000);
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      capture.disabled = false;
    }
  });
})();
