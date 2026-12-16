function createViewerDemo() {
  const materials = {
    body: { color: [0.049, 0.065, 0.058, 1], metallic: 0.66, roughness: 0.32 },
    steel: { color: [0.18, 0.23, 0.23, 1], metallic: 0.85, roughness: 0.26 },
    carbon: { color: [0.018, 0.023, 0.023, 1], metallic: 0.12, roughness: 0.76 },
    green: { color: [0.34, 0.67, 0.027, 1], metallic: 0.32, roughness: 0.31 },
    softGreen: { color: [0.12, 0.25, 0.029, 1], metallic: 0.61, roughness: 0.39 },
    light: { color: [0.52, 0.89, 0.19, 1], metallic: 0.15, roughness: 0.28, emission: [0.29, 0.55, 0.06] },
    enamel: { color: [0.63, 0.72, 0.62, 1], metallic: 0.19, roughness: 0.46 },
  };
  const buffers = new Map();

  function face(color, a, b, c) {
    if (!buffers.has(color)) buffers.set(color, { positions: [], normals: [] });
    const output = buffers.get(color);
    const n = ViewerMath.unit(ViewerMath.cross(ViewerMath.subtract(b, a), ViewerMath.subtract(c, a)));
    output.positions.push(...a, ...b, ...c);
    output.normals.push(...n, ...n, ...n);
  }

  function panel(color, outline, depth, z = 0, bevel = 0.045) {
    const area = outline.reduce((sum, [x, y], index) => {
      const next = outline[(index + 1) % outline.length];
      return sum + x * next[1] - y * next[0];
    }, 0);
    const profile = area > 0 ? outline : [...outline].reverse();
    const center = profile.reduce(([x, y], point) => [x + point[0] / profile.length, y + point[1] / profile.length], [0, 0]);
    const inset = profile.map(([x, y]) => {
      const amount = Math.min(bevel, Math.hypot(x - center[0], y - center[1]) / 4);
      const delta = ViewerMath.scale(ViewerMath.unit([center[0] - x, center[1] - y, 0]), amount);
      return [x + delta[0], y + delta[1]];
    });
    const edge = Math.min(depth / 3, bevel);
    const layers = [
      inset.map(([x, y]) => [x, y, z - depth / 2]),
      profile.map(([x, y]) => [x, y, z - depth / 2 + edge]),
      profile.map(([x, y]) => [x, y, z + depth / 2 - edge]),
      inset.map(([x, y]) => [x, y, z + depth / 2]),
    ];
    const [back, , , front] = layers;
    for (let side = 0; side < layers.length - 1; side++) {
      const lower = layers[side];
      const upper = layers[side + 1];
      for (let index = 0; index < profile.length; index++) {
        const next = (index + 1) % profile.length;
        face(color, lower[index], lower[next], upper[next]);
        face(color, lower[index], upper[next], upper[index]);
      }
    }
    for (let index = 1; index < profile.length - 1; index++) {
      face(color, front[0], front[index], front[index + 1]);
      face(color, back[0], back[index + 1], back[index]);
    }
  }

  const box = (color, x, y, w, h, depth, z = 0, bevel = 0.045) => panel(color,
    [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], depth, z, bevel);

  function disc(color, x, y, radius, depth, z, sides = 12) {
    panel(color, Array.from({ length: sides }, (_, index) => {
      const angle = index / sides * 2 * Math.PI;
      return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
    }), depth, z, radius * 0.11);
  }

  panel('body', [[-2.54, 0.12], [-2.27, -0.19], [1.58, -0.28], [2.04, 0.01], [1.74, 0.56], [-2.19, 0.58]], 0.61, 0, 0.095);
  panel('steel', [[-2.59, 0.21], [-2.28, 0.53], [-1.37, 0.55], [-1.14, 0.43], [-1.3, 0.11], [-2.34, 0.02]], 0.68, 0, 0.055);
  panel('carbon', [[-3.38, 0.20], [-3.16, 0.03], [-2.61, 0.03], [-2.41, 0.2], [-2.41, 0.4], [-2.61, 0.53], [-3.17, 0.49]], 0.41, 0, 0.055);
  panel('steel', [[-3.39, 0.20], [-3.15, 0.20], [-3.10, 0.45], [-3.33, 0.46]], 0.49, 0, 0.035);
  panel('carbon', [[1.69, 0.45], [3.0, 0.41], [3.30, 0.18], [3.23, -0.31], [2.86, -0.37], [1.87, -0.06]], 0.48, 0, 0.087);
  panel('steel', [[2.97, 0.32], [3.28, 0.17], [3.27, -0.37], [3.01, -0.41], [2.89, -0.25]], 0.52, 0, 0.048);
  panel('body', [[0.43, -0.18], [1.11, -0.17], [0.96, -0.65], [0.72, -1.05], [0.24, -0.98], [0.27, -0.56]], 0.38, 0, 0.085);
  panel('carbon', [[-1.11, -0.13], [-0.38, -0.18], [-0.16, -0.55], [-0.34, -0.96], [-0.96, -0.86], [-1.19, -0.42]], 0.46, 0, 0.07);
  panel('steel', [[-0.96, -0.71], [-0.30, -0.81], [-0.36, -0.99], [-0.94, -0.91]], 0.46, 0, 0.045);
  box('steel', -0.03, 0.59, 3.20, 0.12, 0.31);
  for (let index = 0; index < 12; index++) box('carbon', -1.53 + index * 0.248, 0.66, 0.16, 0.085, 0.40, 0, 0.023);
  panel('body', [[-0.18, 0.63], [0.01, 0.87], [0.77, 0.84], [0.92, 0.64]], 0.42, 0, 0.044);
  box('light', 0.58, 0.85, 0.30, 0.032, 0.22, 0, 0.012);

  for (const side of [-1, 1]) {
    panel('green', [[-1.78, 0.42], [-1.48, -0.13], [0.53, -0.15], [0.91, 0.18], [0.68, 0.46], [-1.48, 0.48]], 0.086, side * 0.321, 0.036);
    panel('softGreen', [[-1.84, 0.43], [-1.48, -0.16], [-1.25, -0.17], [-1.53, 0.45]], 0.037, side * 0.366, 0.012);
    panel('carbon', [[-0.96, 0.40], [-0.73, 0.08], [0.63, 0.05], [0.79, 0.20], [0.61, 0.40]], 0.08, side * 0.374, 0.035);
    panel('steel', [[-0.83, 0.36], [-0.68, 0.14], [0.49, 0.11], [0.62, 0.22], [0.50, 0.36]], 0.028, side * 0.418, 0.019);
    panel('softGreen', [[1.85, 0.31], [2.72, 0.29], [2.88, 0.11], [2.80, -0.16], [2.18, -0.06]], 0.050, side * 0.257, 0.028);
    panel('green', [[1.96, 0.27], [2.68, 0.24], [2.78, 0.10], [2.72, 0.06], [2.11, 0.12]], 0.055, side * 0.274, 0.023);
    for (let index = 0; index < 5; index++) {
      const x = -2.25 + index * 0.131;
      panel('carbon', [[x, 0.22], [x + 0.04, 0.16], [x + 0.22, 0.41], [x + 0.16, 0.45]], 0.032, side * 0.35, 0.008);
    }
    for (let index = 0; index < 3; index++) {
      const x = -0.53 + index * 0.14;
      panel('light', [[x, 0.20], [x + 0.055, 0.19], [x + 0.13, 0.32], [x + 0.073, 0.33]], 0.019, side * 0.439, 0.006);
    }
    for (const [x, y, z] of [[-1.30, 0.00, 0.374], [0.56, -0.06, 0.379], [1.4, 0.23, 0.315], [2.71, -0.10, 0.285]]) {
      disc('carbon', x, y, 0.085, 0.027, side * z);
      disc('enamel', x, y, 0.047, 0.033, side * (z + 0.016), 6);
      box('carbon', x, y, 0.058, 0.014, 0.014, side * (z + 0.034), 0.004);
    }
    for (let index = 0; index < 4; index++) {
      box('carbon', -0.69 + index * 0.10, -0.45 - index * 0.083, 0.43, 0.043, 0.035, side * 0.231, 0.012);
      box('softGreen', 0.63 - index * 0.078, -0.46 - index * 0.11, 0.38, 0.045, 0.028, side * 0.193, 0.015);
    }
  }

  const parts = [...buffers.entries()].map(([name, data]) => {
    const positions = new Float32Array(data.positions);
    return {
      matrix: ViewerMath.identity(),
      geometry: {
        positions, normals: new Float32Array(data.normals), count: positions.length / 3, mode: 4,
        material: { ...ViewerModels.defaultMaterial, ...materials[name] }, bounds: ViewerMath.bounds(positions),
      },
    };
  });
  return {
    parts, bounds: ViewerMath.sceneBounds(parts), images: new Map(),
    vertices: parts.reduce((sum, part) => sum + part.geometry.count, 0),
  };
}
