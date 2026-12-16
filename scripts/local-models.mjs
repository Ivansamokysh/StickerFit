import { open, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';

const modelFolders = {
  skins: /^skin-[a-f0-9]+\.glb$/,
  stickers: /^sticker-\d+\.glb$/,
  crafts: /^[a-z0-9]+(?:-[a-z0-9]+)*\.glb$/,
};

async function modelFiles(project, table) {
  const directory = join(project, 'models', table);
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const location = relative(await realpath(project), await realpath(directory));
  if (isAbsolute(location) || location === '..' || location.startsWith(`..${sep}`)) {
    throw new Error(`Model directory is outside the project: ${table}`);
  }

  const assets = [];
  for (const entry of entries) {
    if (!entry.name.toLowerCase().endsWith('.glb')) continue;
    if (!entry.isFile() || !modelFolders[table].test(entry.name)) {
      throw new Error(`Invalid model file name: models/${table}/${entry.name}`);
    }
    const path = `models/${table}/${entry.name}`;
    const file = await open(join(directory, entry.name), 'r');
    try {
      const { size } = await file.stat();
      const header = Buffer.alloc(20);
      const { bytesRead } = await file.read(header);
      const jsonLength = header.readUInt32LE(12);
      if (bytesRead !== header.length || size > 100 * 1024 ** 2 || header.toString('ascii', 0, 4) !== 'glTF' ||
          header.readUInt32LE(4) !== 2 || header.readUInt32LE(8) !== size ||
          jsonLength < 4 || jsonLength % 4 || jsonLength + 20 > size || header.toString('ascii', 16, 20) !== 'JSON') {
        throw new Error(`Invalid GLB 2.0 file: ${path}`);
      }
    } finally {
      await file.close();
    }
    assets.push({ id: entry.name.slice(0, -4), path });
  }
  return assets;
}

export async function syncLocalModels(project, database) {
  const entries = await Promise.all(Object.keys(modelFolders).map(async (table) => [table, await modelFiles(project, table)]));
  database.exec('BEGIN');
  try {
    for (const [table, assets] of entries) {
      database.exec(`UPDATE ${table} SET model_path = NULL WHERE model_path IS NOT NULL`);
      const update = database.prepare(`UPDATE ${table} SET model_path = ? WHERE id = ?`);
      for (const { id, path } of assets) {
        if (update.run(path, id).changes !== 1) throw new Error(`Model has no matching item in the database: ${path}`);
      }
    }
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
