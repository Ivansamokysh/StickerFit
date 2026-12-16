import { readFile, writeFile, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('..', import.meta.url));
const databasePath = join(project, 'data/catalog.sqlite');
const browserCatalog = join(project, 'crafts.js');
const browserSkins = join(project, 'data/skins.js');
const browserInspect = join(project, 'data/inspect-skins.js');
const api = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en';
const themes = new Set(['lime', 'violet', 'orange', 'blue', 'pink', 'gold']);

async function readItems(kind, file) {
  if (file) return JSON.parse(await readFile(file, 'utf8'));
  const response = await fetch(`${api}/${kind}.json`, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`CSGO-API ${kind}: HTTP ${response.status}`);
  return response.json();
}

function findItem(items, id) {
  const item = items.get(id);
  if (!item?.name || !item.image) throw new Error(`Missing CS2 item: ${id}`);
  const url = new URL(item.image);
  if (url.protocol !== 'https:') throw new Error(`Invalid image URL: ${id}`);
  return item;
}

function fillDatabase(database, selection, skinItems, stickerItems) {
  const stickerById = new Map(stickerItems.map((item) => [item.id, item]));
  const insertSkin = database.prepare(`
    INSERT INTO skins (id, name, weapon, category, rarity, rarity_color, phase, wears, stattrak, souvenir,
                       weapon_index, paint_index, min_float, max_float, image_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertSticker = database.prepare('INSERT OR IGNORE INTO stickers VALUES (?, ?, ?)');
  const insertCraft = database.prepare('INSERT INTO crafts VALUES (?, ?, ?, ?, ?)');
  const insertLink = database.prepare('INSERT INTO craft_stickers VALUES (?, ?, ?, ?)');

  database.exec('BEGIN');
  try {
    if (!skinItems.length) throw new Error('The CS2 skin catalog is empty');
    for (const skin of skinItems) {
      if (new URL(skin.image).protocol !== 'https:') throw new Error(`Invalid skin image URL: ${skin.id}`);
      insertSkin.run(
        skin.id, skin.name, skin.weapon.name, skin.category.name,
        skin.rarity.name, skin.rarity.color, skin.phase ?? null,
        JSON.stringify(skin.wears?.map((wear) => wear.name) ?? []),
        Number(Boolean(skin.stattrak)), Number(Boolean(skin.souvenir)),
        skin.weapon.weapon_id, Number(skin.paint_index ?? 0), skin.min_float ?? null, skin.max_float ?? null, skin.image,
      );
    }
    selection.forEach((craft, position) => {
      if (!/^[a-z0-9-]+$/.test(craft.id) || !craft.name || !themes.has(craft.theme)) {
        throw new Error(`Invalid craft: ${craft.id}`);
      }
      insertCraft.run(craft.id, craft.name, craft.theme, craft.skinId, position);

      craft.stickers.forEach(({ id, amount }, stickerPosition) => {
        const sticker = findItem(stickerById, id);
        insertSticker.run(sticker.id, sticker.name, sticker.image);
        insertLink.run(craft.id, id, amount, stickerPosition);
      });
    });
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

function createBrowserCatalog(database) {
  const recipes = database.prepare(`
    SELECT crafts.id, crafts.name, crafts.theme, skins.id AS skinId,
           skins.name AS skinName, skins.weapon, skins.image_url AS skinImage
    FROM crafts JOIN skins ON skins.id = crafts.skin_id
    ORDER BY crafts.position
  `).all();
  const stickersFor = database.prepare(`
    SELECT stickers.id, stickers.name, stickers.image_url AS image, craft_stickers.amount
    FROM craft_stickers JOIN stickers ON stickers.id = craft_stickers.sticker_id
    WHERE craft_stickers.craft_id = ?
    ORDER BY craft_stickers.position
  `);

  const crafts = recipes.map(({ skinId, skinName, weapon, skinImage, ...craft }) => {
    const stickers = stickersFor.all(craft.id).map((sticker) => ({
      ...sticker,
      name: sticker.name.replace(/^Sticker \| /, ''),
    }));
    const total = stickers.reduce((sum, sticker) => sum + sticker.amount, 0);
    if (total < 1 || total > 5) throw new Error(`Craft ${craft.id} has ${total} stickers`);
    return { ...craft, skin: { id: skinId, name: skinName, weapon, image: skinImage }, stickers };
  });
  return `// Generated from data/catalog.sqlite by scripts/catalog.mjs.\nconst crafts = ${JSON.stringify(crafts, null, 2)};\n`;
}

function createSkinCatalog(database) {
  const skins = database.prepare(`
    SELECT id, name, weapon, category, rarity, rarity_color AS color, phase, wears, stattrak, souvenir, image_url AS image
    FROM skins ORDER BY name COLLATE NOCASE, phase, id
  `).all();
  const records = skins.map(({ wears, stattrak, souvenir, ...skin }) => JSON.stringify({
    ...skin,
    wears: JSON.parse(wears),
    stattrak: Boolean(stattrak),
    souvenir: Boolean(souvenir),
  }));
  return `// Generated from data/catalog.sqlite by scripts/catalog.mjs.\nconst skinCatalog = [\n${records.join(',\n')}\n];\n`;
}

function createInspectCatalog(database) {
  const rows = database.prepare(`
    SELECT id, weapon_index, paint_index, min_float, max_float FROM skins ORDER BY id
  `).all();
  const records = rows.map(({ id, weapon_index, paint_index, min_float, max_float }) =>
    `  ${JSON.stringify(id)}: ${JSON.stringify([weapon_index, paint_index, min_float, max_float])}`,
  );
  return `// Generated from data/catalog.sqlite. Values: [weapon index, paint index, min float, max float].\nconst skinInspectData = {\n${records.join(',\n')}\n};\n`;
}

export async function buildCatalog(mode, files = []) {
  if ((mode !== 'refresh' && mode !== 'export') || (mode === 'refresh' ? ![0, 2].includes(files.length) : files.length)) {
    throw new Error('Usage: node scripts/catalog.mjs export | refresh [skins.json stickers.json]');
  }

  const scratch = await mkdtemp(join(project, '.catalog-'));
  try {
    const newDatabase = join(scratch, 'catalog.sqlite');
    const newCatalog = join(scratch, 'crafts.js');
    const newSkins = join(scratch, 'skins.js');
    const newInspect = join(scratch, 'inspect-skins.js');
    const database = new DatabaseSync(mode === 'refresh' ? newDatabase : databasePath, { readOnly: mode === 'export' });
    try {
      if (mode === 'refresh') {
        const [schema, selection, skinItems, stickerItems] = await Promise.all([
          readFile(join(project, 'data/schema.sql'), 'utf8'),
          readFile(join(project, 'data/selection.json'), 'utf8'),
          readItems('skins', files[0]),
          readItems('stickers', files[1]),
        ]);
        database.exec(schema);
        fillDatabase(database, JSON.parse(selection), skinItems, stickerItems);
      }
      await Promise.all([
        writeFile(newCatalog, createBrowserCatalog(database), 'utf8'),
        writeFile(newSkins, createSkinCatalog(database), 'utf8'),
        writeFile(newInspect, createInspectCatalog(database), 'utf8'),
      ]);
    } finally {
      database.close();
    }
    if (mode === 'refresh') await rename(newDatabase, databasePath);
    await rename(newCatalog, browserCatalog);
    await rename(newSkins, browserSkins);
    await rename(newInspect, browserInspect);
  } finally {
    await rm(scratch, { recursive: true });
  }
}

const argv = globalThis.process?.argv ?? [];
if (argv[1] && fileURLToPath(import.meta.url) === argv[1]) {
  await buildCatalog(argv[2], argv.slice(3));
}
