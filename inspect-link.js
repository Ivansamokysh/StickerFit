function encodeInspectItem({ weaponIndex, paintIndex, wear, seed, rarity, stickers = [] }) {
  // CEconItemPreviewDataBlock uses varints, including the raw float32 bits for paint wear.
  function appendVarint(bytes, value) {
    let number = value >>> 0;
    while (number >= 128) {
      bytes.push((number & 127) | 128);
      number >>>= 7;
    }
    bytes.push(number);
  }

  function appendField(bytes, field, value) {
    appendVarint(bytes, field << 3);
    appendVarint(bytes, value);
  }

  const float = new DataView(new ArrayBuffer(4));
  float.setFloat32(0, wear);
  const bytes = [0];
  appendField(bytes, 3, weaponIndex);
  appendField(bytes, 4, paintIndex);
  appendField(bytes, 5, rarity);
  appendField(bytes, 7, float.getUint32(0));
  appendField(bytes, 8, seed);

  stickers.forEach((index, slot) => {
    const sticker = [];
    appendField(sticker, 1, slot);
    appendField(sticker, 2, index);
    appendVarint(bytes, (12 << 3) | 2);
    appendVarint(bytes, sticker.length);
    bytes.push(...sticker);
  });

  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  crc = (crc ^ 0xffffffff) >>> 0;
  // The unmasked payload starts with a zero byte and ends with this big-endian checksum.
  const checksum = (crc & 0xffff) ^ Math.imul(bytes.length - 1, crc);
  bytes.push(checksum >>> 24, (checksum >>> 16) & 255, (checksum >>> 8) & 255, checksum & 255);
  return bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function inspectHexFromInput(value) {
  let text;
  try {
    text = decodeURIComponent(value.trim());
  } catch {
    return null;
  }
  const steamLink = /^steam:\/\/(?:rungame\/730\/\d*|run\/730\/)\/\+csgo_econ_action_preview\s+([a-f0-9]+)$/i;
  const hex = text.match(steamLink)?.[1] ?? text;
  return /^(?:[a-f0-9]{2}){6,1024}$/i.test(hex) ? hex.toUpperCase() : null;
}
