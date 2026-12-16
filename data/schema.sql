PRAGMA foreign_keys = ON;

CREATE TABLE skins (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  weapon TEXT NOT NULL,
  image_url TEXT NOT NULL
) STRICT;

CREATE TABLE stickers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  image_url TEXT NOT NULL
) STRICT;

CREATE TABLE crafts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  theme TEXT NOT NULL,
  skin_id TEXT NOT NULL REFERENCES skins(id),
  position INTEGER NOT NULL UNIQUE CHECK (position >= 0)
) STRICT;

CREATE TABLE craft_stickers (
  craft_id TEXT NOT NULL REFERENCES crafts(id) ON DELETE CASCADE,
  sticker_id TEXT NOT NULL REFERENCES stickers(id),
  amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 5),
  position INTEGER NOT NULL CHECK (position >= 0),
  PRIMARY KEY (craft_id, sticker_id),
  UNIQUE (craft_id, position)
) STRICT;
