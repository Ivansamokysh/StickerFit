PRAGMA foreign_keys = ON;

CREATE TABLE skins (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  weapon TEXT NOT NULL,
  category TEXT NOT NULL,
  rarity TEXT NOT NULL,
  rarity_color TEXT NOT NULL,
  phase TEXT,
  wears TEXT NOT NULL CHECK (json_valid(wears)),
  stattrak INTEGER NOT NULL CHECK (stattrak IN (0, 1)),
  souvenir INTEGER NOT NULL CHECK (souvenir IN (0, 1)),
  weapon_index INTEGER NOT NULL CHECK (weapon_index > 0),
  paint_index INTEGER NOT NULL CHECK (paint_index >= 0),
  min_float REAL,
  max_float REAL,
  image_url TEXT NOT NULL,
  model_path TEXT
) STRICT;

CREATE TABLE stickers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  image_url TEXT NOT NULL,
  effect TEXT NOT NULL,
  model_path TEXT
) STRICT;

CREATE TABLE crafts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  theme TEXT NOT NULL,
  skin_id TEXT NOT NULL REFERENCES skins(id),
  position INTEGER NOT NULL UNIQUE CHECK (position >= 0),
  model_path TEXT
) STRICT;

CREATE TABLE craft_stickers (
  craft_id TEXT NOT NULL REFERENCES crafts(id) ON DELETE CASCADE,
  sticker_id TEXT NOT NULL REFERENCES stickers(id),
  amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 5),
  position INTEGER NOT NULL CHECK (position >= 0),
  PRIMARY KEY (craft_id, sticker_id),
  UNIQUE (craft_id, position)
) STRICT;
