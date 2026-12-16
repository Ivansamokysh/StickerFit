const ViewerModels = (() => {
  const supportedExtensions = new Set([
    'KHR_mesh_quantization', 'KHR_materials_unlit', 'KHR_materials_emissive_strength',
    'KHR_texture_transform', 'EXT_texture_webp',
  ]);
  const componentFormats = {
    5120: { size: 1, read: 'getInt8', maximum: 127, signed: true },
    5121: { size: 1, read: 'getUint8', maximum: 255 },
    5122: { size: 2, read: 'getInt16', maximum: 32767, signed: true },
    5123: { size: 2, read: 'getUint16', maximum: 65535 },
    5125: { size: 4, read: 'getUint32', maximum: 4294967295 },
    5126: { size: 4, read: 'getFloat32' },
  };
  const dimensions = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const maxVertices = 1_500_000;
  const maxIndices = 6_000_000;
  const maxFileBytes = 100 * 1024 ** 2;
  const maxTexturePixels = 48 * 1024 ** 2;
  const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const defaultMaterial = {
    color: [1, 1, 1, 1], metallic: 1, roughness: 1, emission: [0, 0, 0],
    alphaMode: 'OPAQUE', alphaCutoff: 0.5, doubleSided: false, unlit: false,
    normalScale: 1, occlusionStrength: 1, textures: [null, null, null, null, null],
  };

  function parseContainer(bytes) {
    if (bytes.byteLength < 20) throw new Error('Файл слишком короткий для GLB.');
    const header = new DataView(bytes);
    if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
      throw new Error('Выбери модель в формате GLB 2.0.');
    }
    if (header.getUint32(8, true) !== bytes.byteLength) throw new Error('GLB неполный или повреждён.');

    let document;
    let binary;
    let cursor = 12;
    while (cursor + 8 <= bytes.byteLength) {
      const size = header.getUint32(cursor, true);
      const type = header.getUint32(cursor + 4, true);
      const start = cursor + 8;
      if (size % 4 || start + size > bytes.byteLength) throw new Error('Некорректный блок данных GLB.');
      if (!document && type !== 0x4e4f534a) throw new Error('В GLB отсутствует заголовок модели.');
      if (type === 0x4e4f534a && !document) {
        const json = new TextDecoder().decode(new Uint8Array(bytes, start, size));
        document = JSON.parse(json);
      } else if (type === 0x004e4942 && !binary) {
        binary = new DataView(bytes, start, size);
      }
      cursor = start + size;
    }
    if (!document || cursor !== bytes.byteLength) throw new Error('В GLB отсутствуют данные модели.');
    return { document, binary };
  }

  function makeAccessors(document, binary) {
    const buffers = document.buffers ?? [];
    if (buffers.some((buffer) => buffer.uri !== undefined) || buffers.length > 1) {
      throw new Error('Экспортируй GLB с геометрией и текстурами внутри файла.');
    }
    if (buffers.length && (!binary || !Number.isSafeInteger(buffers[0].byteLength) || buffers[0].byteLength < 0 ||
        buffers[0].byteLength > binary.byteLength)) {
      throw new Error('В GLB отсутствует буфер геометрии.');
    }

    function view(index) {
      const definition = document.bufferViews?.[index];
      const offset = definition?.byteOffset ?? 0;
      const length = definition?.byteLength;
      if (!binary || !buffers[0] || !definition || definition.buffer !== 0 || !Number.isSafeInteger(offset) || offset < 0 ||
          !Number.isSafeInteger(length) || length < 0 || offset + length > buffers[0].byteLength) {
        throw new Error('Буфер модели ссылается на данные вне GLB.');
      }
      return new DataView(binary.buffer, binary.byteOffset + offset, length);
    }

    const cache = new Map();

    function accessor(index, isIndex = false) {
      const key = `${index}:${isIndex}`;
      if (cache.has(key)) return cache.get(key);
      const spec = document.accessors?.[index];
      const width = dimensions[spec?.type];
      const format = componentFormats[spec?.componentType];
      const count = spec?.count;
      if (!width || !format || !Number.isSafeInteger(count) || count < 1 || count > (isIndex ? maxIndices : maxVertices)) {
        throw new Error('В модели обнаружен неподдерживаемый или слишком большой массив вершин.');
      }
      if (isIndex && (width !== 1 || ![5121, 5123, 5125].includes(spec.componentType) || spec.normalized)) {
        throw new Error('GLB содержит недопустимые индексы вершин.');
      }

      const data = isIndex ? new Uint32Array(count) : new Float32Array(count * width);
      const elementSize = width * format.size;
      function copyElement(source, offset, target) {
        for (let component = 0; component < width; component++) {
          const raw = source[format.read](offset + component * format.size, true);
          const value = spec.normalized && format.maximum ? Math.max(format.signed ? -1 : 0, raw / format.maximum) : raw;
          if (!Number.isFinite(value)) throw new Error('Модель содержит нечисловое значение вершины.');
          data[target * width + component] = value;
        }
      }

      if (spec.bufferView !== undefined) {
        const source = view(spec.bufferView);
        const offset = spec.byteOffset ?? 0;
        const stride = document.bufferViews[spec.bufferView].byteStride ?? elementSize;
        if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(stride) || stride < elementSize ||
            offset + (count - 1) * stride + elementSize > source.byteLength) {
          throw new Error('Данные вершин выходят за пределы буфера GLB.');
        }
        for (let row = 0; row < count; row++) copyElement(source, offset + row * stride, row);
      }

      if (spec.sparse) {
        const { indices, values, count: sparseCount } = spec.sparse;
        const indexFormat = componentFormats[indices.componentType];
        const indexData = view(indices.bufferView);
        const valueData = view(values.bufferView);
        const indexOffset = indices.byteOffset ?? 0;
        const valueOffset = values.byteOffset ?? 0;
        if (![5121, 5123, 5125].includes(indices.componentType) || !Number.isSafeInteger(sparseCount) ||
            sparseCount < 1 || sparseCount > count || !Number.isSafeInteger(indexOffset) || indexOffset < 0 ||
            !Number.isSafeInteger(valueOffset) || valueOffset < 0 || indexOffset + sparseCount * indexFormat.size > indexData.byteLength ||
            valueOffset + sparseCount * elementSize > valueData.byteLength) {
          throw new Error('Некорректный разреженный массив GLB.');
        }
        let previous = -1;
        for (let row = 0; row < sparseCount; row++) {
          const target = indexData[indexFormat.read](indexOffset + row * indexFormat.size, true);
          if (target >= count || target <= previous) throw new Error('Некорректные индексы разреженного массива.');
          copyElement(valueData, valueOffset + row * elementSize, target);
          previous = target;
        }
      }

      const result = { data, count, width };
      cache.set(key, result);
      return result;
    }

    return { accessor, view };
  }

  function textureBinding(document, info) {
    if (!info) return null;
    const texture = document.textures?.[info.index];
    const image = texture?.extensions?.EXT_texture_webp?.source ?? texture?.source;
    if (!document.images?.[image]) throw new Error('GLB ссылается на отсутствующую текстуру.');
    const change = info.extensions?.KHR_texture_transform;
    const angle = change?.rotation ?? 0;
    const [sx, sy] = change?.scale ?? [1, 1];
    const [ox, oy] = change?.offset ?? [0, 0];
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const uv = change?.texCoord ?? info.texCoord ?? 0;
    if (uv !== 0 && uv !== 1) throw new Error('Поддерживаются координаты текстур UV0 и UV1.');
    return {
      image, uv, sampler: document.samplers?.[texture.sampler] ?? {},
      matrix: [cosine * sx, sine * sx, 0, -sine * sy, cosine * sy, 0, ox, oy, 1],
    };
  }

  function makeMaterial(document, index) {
    const spec = document.materials?.[index];
    if (!spec) return defaultMaterial;
    const surface = spec.pbrMetallicRoughness;
    const strength = spec.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    return {
      color: surface?.baseColorFactor ?? defaultMaterial.color,
      metallic: surface?.metallicFactor ?? 1,
      roughness: surface?.roughnessFactor ?? 1,
      emission: (spec.emissiveFactor ?? defaultMaterial.emission).map((component) => component * strength),
      alphaMode: spec.alphaMode ?? 'OPAQUE', alphaCutoff: spec.alphaCutoff ?? 0.5,
      doubleSided: spec.doubleSided ?? false, unlit: Boolean(spec.extensions?.KHR_materials_unlit),
      normalScale: spec.normalTexture?.scale ?? 1, occlusionStrength: spec.occlusionTexture?.strength ?? 1,
      textures: [surface?.baseColorTexture, surface?.metallicRoughnessTexture, spec.normalTexture, spec.occlusionTexture, spec.emissiveTexture]
        .map((info) => textureBinding(document, info)),
    };
  }

  function collectParts(document, accessor) {
    const nodes = document.nodes ?? [];
    const children = new Set(nodes.flatMap((node) => node.children ?? []));
    const roots = document.scenes?.[document.scene ?? 0]?.nodes ?? nodes.flatMap((_, index) => children.has(index) ? [] : [index]);
    const stack = roots.map((index) => ({ index, parent: ViewerMath.identity() }));
    const visited = new Set();
    const meshes = new Map();
    const materials = new Map();
    const parts = [];
    let vertices = 0;
    let indices = 0;
    let drawVertices = 0;

    function readMesh(index) {
      if (meshes.has(index)) return meshes.get(index);
      const primitives = document.meshes?.[index]?.primitives;
      if (!primitives) throw new Error('В GLB отсутствует геометрия модели.');
      const geometries = primitives.map((primitive) => {
        const { POSITION, NORMAL, TEXCOORD_0, TEXCOORD_1, COLOR_0 } = primitive.attributes ?? {};
        const position = accessor(POSITION);
        const mode = primitive.mode ?? 4;
        if (position.width !== 3 || ![4, 5, 6].includes(mode)) throw new Error('Просмотрщик поддерживает треугольную геометрию GLB.');
        const readAttribute = (attributeIndex, widths) => {
          if (attributeIndex === undefined) return null;
          const attribute = accessor(attributeIndex);
          if (!widths.includes(attribute.width) || attribute.count !== position.count) {
            throw new Error('Размеры массивов вершин в модели не совпадают.');
          }
          return attribute;
        };

        const indexData = primitive.indices === undefined ? null : accessor(primitive.indices, true).data;
        if (indexData?.some((value) => value >= position.count)) throw new Error('Индекс вершины выходит за пределы модели.');
        const count = indexData?.length ?? position.count;
        if (count < 3 || (mode === 4 && count % 3)) throw new Error('В модели есть неполные треугольники.');

        const normal = readAttribute(NORMAL, [3]);
        const uv0 = readAttribute(TEXCOORD_0, [2]);
        const uv1 = readAttribute(TEXCOORD_1, [2]);
        const color = readAttribute(COLOR_0, [3, 4]);
        vertices += position.count;
        indices += count;
        if (vertices > maxVertices || indices > maxIndices) throw new Error('В модели слишком много вершин для просмотра в браузере.');
        if (!materials.has(primitive.material)) materials.set(primitive.material, makeMaterial(document, primitive.material));
        const material = materials.get(primitive.material);
        if (material.textures.some((texture) => texture && !(texture.uv === 0 ? uv0 : uv1))) {
          throw new Error('У текстуры нет нужных UV-координат.');
        }
        return {
          positions: position.data, indices: indexData, count, mode,
          normals: normal?.data, uv0: uv0?.data, uv1: uv1?.data, colors: color?.data, colorSize: color?.width,
          bounds: ViewerMath.bounds(position.data), material,
        };
      });
      meshes.set(index, geometries);
      return geometries;
    }

    while (stack.length) {
      const { index, parent } = stack.pop();
      const node = nodes[index];
      if (!node || visited.has(index)) throw new Error('Некорректное дерево сцены в GLB.');
      visited.add(index);
      const local = node.matrix ? new Float32Array(node.matrix) : ViewerMath.transform(node);
      if (local.length !== 16 || !local.every(Number.isFinite)) throw new Error('Некорректное положение объекта в GLB.');
      const matrix = ViewerMath.multiply(parent, local);
      if (node.mesh !== undefined) {
        for (const geometry of readMesh(node.mesh)) {
          parts.push({ geometry, matrix });
          drawVertices += geometry.count;
          if (parts.length > 3000 || drawVertices > 12_000_000) throw new Error('В сцене слишком много деталей для просмотра в браузере.');
        }
      }
      for (const child of node.children ?? []) stack.push({ index: child, parent: matrix });
    }

    if (!parts.length) throw new Error('В сцене GLB нет объектов для просмотра.');
    return { parts, vertices };
  }

  function imageBlob(image, view) {
    if (image.bufferView !== undefined && imageTypes.has(image.mimeType)) {
      const data = view(image.bufferView);
      return new Blob([new Uint8Array(data.buffer, data.byteOffset, data.byteLength)], { type: image.mimeType });
    }
    const match = image.uri?.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (match) {
      const encoded = atob(match[2]);
      return new Blob([Uint8Array.from(encoded, (character) => character.charCodeAt(0))], { type: match[1] });
    }
    throw new Error('Текстуры должны быть встроены в GLB в формате PNG, JPEG или WebP.');
  }

  async function load(file) {
    if (!file || file.size < 20 || file.size > maxFileBytes) throw new Error('Выбери GLB-файл размером до 100 МБ.');
    const { document, binary } = parseContainer(await file.arrayBuffer());
    const unsupported = document.extensionsRequired?.filter((extension) => !supportedExtensions.has(extension)) ?? [];
    if (unsupported.length) throw new Error(`Экспортируй GLB без обязательных расширений ${unsupported.join(', ')}.`);
    const { accessor, view } = makeAccessors(document, binary);
    const { parts, vertices } = collectParts(document, accessor);
    const scene = ViewerMath.sceneBounds(parts);
    const diameter = Math.hypot(...ViewerMath.subtract(scene.max, scene.min));
    if (!(diameter > 0) || !Number.isFinite(diameter)) throw new Error('Модель имеет нулевой или некорректный размер.');

    const usedImages = new Set();
    for (const { geometry } of parts) {
      for (const texture of geometry.material.textures) if (texture) usedImages.add(texture.image);
    }
    const images = new Map();
    let pixels = 0;
    try {
      for (const id of usedImages) {
        const bitmap = await createImageBitmap(imageBlob(document.images[id], view), {
          colorSpaceConversion: 'none', premultiplyAlpha: 'none',
        });
        images.set(id, bitmap);
        pixels += bitmap.width * bitmap.height;
        if (bitmap.width > 4096 || bitmap.height > 4096 || pixels > maxTexturePixels) {
          throw new Error('Текстуры слишком велики. Ограничь каждую текстуру размером 4096 × 4096.');
        }
      }
    } catch (error) {
      for (const bitmap of images.values()) bitmap.close();
      throw error;
    }
    return { parts, bounds: scene, images, vertices };
  }

  function dispose(model) {
    if (model) for (const image of model.images.values()) image.close();
  }

  return { load, dispose, defaultMaterial };
})();
