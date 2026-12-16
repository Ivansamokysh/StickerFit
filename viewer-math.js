const ViewerMath = (() => {
  const identity = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scale = (a, factor) => [a[0] * factor, a[1] * factor, a[2] * factor];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => scale(a, 1 / (Math.hypot(...a) || 1));

  function multiply(a, b) {
    const result = new Float32Array(16);
    for (let column = 0; column < 16; column += 4) {
      for (let row = 0; row < 4; row++) {
        result[column + row] = a[row] * b[column] + a[4 + row] * b[column + 1] + a[8 + row] * b[column + 2] + a[12 + row] * b[column + 3];
      }
    }
    return result;
  }

  function transformPoint(matrix, point) {
    const [x, y, z] = point;
    return [
      matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
      matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
      matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
    ];
  }

  function transform({ translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale: sizing = [1, 1, 1] } = {}) {
    const [x, y, z, w] = rotation;
    const [sx, sy, sz] = sizing;
    return new Float32Array([
      sx * (1 - 2 * (y * y + z * z)), sx * 2 * (x * y + z * w), sx * 2 * (x * z - y * w), 0,
      sy * 2 * (x * y - z * w), sy * (1 - 2 * (x * x + z * z)), sy * 2 * (y * z + x * w), 0,
      sz * 2 * (x * z + y * w), sz * 2 * (y * z - x * w), sz * (1 - 2 * (x * x + y * y)), 0,
      translation[0], translation[1], translation[2], 1,
    ]);
  }

  function lookAt(eye, target) {
    const backward = unit(subtract(eye, target));
    const right = unit(cross([0, 1, 0], backward));
    const up = cross(backward, right);
    return new Float32Array([
      right[0], up[0], backward[0], 0, right[1], up[1], backward[1], 0, right[2], up[2], backward[2], 0,
      -dot(right, eye), -dot(up, eye), -dot(backward, eye), 1,
    ]);
  }

  function perspective(fov, aspect, near, far) {
    const factor = 1 / Math.tan(fov / 2);
    return new Float32Array([
      factor / aspect, 0, 0, 0, 0, factor, 0, 0, 0, 0, (far + near) / (near - far), -1,
      0, 0, (2 * near * far) / (near - far), 0,
    ]);
  }

  function bounds(points) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let index = 0; index < points.length; index += 3) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis], points[index + axis]);
        max[axis] = Math.max(max[axis], points[index + axis]);
      }
    }
    return { min, max };
  }

  function sceneBounds(parts) {
    const corners = [];
    for (const { geometry, matrix } of parts) {
      const { min, max } = geometry.bounds;
      for (const x of [min[0], max[0]]) {
        for (const y of [min[1], max[1]]) {
          for (const z of [min[2], max[2]]) corners.push(...transformPoint(matrix, [x, y, z]));
        }
      }
    }
    return bounds(corners);
  }

  return { identity, add, subtract, scale, dot, cross, unit, multiply, transformPoint, transform, lookAt, perspective, bounds, sceneBounds };
})();
