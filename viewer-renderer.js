const ViewerRenderer = (() => {
  const vertexShader = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 aPosition;
    layout(location=1) in vec3 aNormal;
    layout(location=2) in vec2 aUv0;
    layout(location=3) in vec2 aUv1;
    layout(location=4) in vec4 aColor;
    uniform mat4 uModel;
    uniform mat4 uViewProjection;
    out vec3 vPosition;
    out vec3 vNormal;
    out vec2 vUv0;
    out vec2 vUv1;
    out vec4 vColor;
    void main() {
      vec4 position = uModel * vec4(aPosition, 1.0);
      vPosition = position.xyz;
      vNormal = transpose(inverse(mat3(uModel))) * aNormal;
      vUv0 = aUv0;
      vUv1 = aUv1;
      vColor = aColor;
      gl_Position = uViewProjection * position;
    }`;

  const fragmentShader = `#version 300 es
    precision highp float;
    in vec3 vPosition;
    in vec3 vNormal;
    in vec2 vUv0;
    in vec2 vUv1;
    in vec4 vColor;
    uniform vec3 uEye;
    uniform vec3 uLight;
    uniform vec3 uFill;
    uniform vec4 uBaseColor;
    uniform vec3 uEmission;
    uniform vec4 uSurface;
    uniform int uAlphaMode;
    uniform float uAlphaCutoff;
    uniform bool uUnlit;
    uniform bool uHasNormals;
    uniform sampler2D uColorMap;
    uniform sampler2D uSurfaceMap;
    uniform sampler2D uNormalMap;
    uniform sampler2D uOcclusionMap;
    uniform sampler2D uEmissionMap;
    uniform int uMapEnabled[5];
    uniform int uUvSets[5];
    uniform mat3 uUvTransforms[5];
    out vec4 outColor;

    vec2 uv(int slot) {
      vec2 source = uUvSets[slot] == 1 ? vUv1 : vUv0;
      return (uUvTransforms[slot] * vec3(source, 1.0)).xy;
    }

    vec3 tangentNormal(vec3 n, vec2 coordinates, vec3 sampleValue) {
      vec3 dx = dFdx(vPosition);
      vec3 dy = dFdy(vPosition);
      vec2 uvdx = dFdx(coordinates);
      vec2 uvdy = dFdy(coordinates);
      float determinant = uvdx.x * uvdy.y - uvdx.y * uvdy.x;
      if (abs(determinant) < 0.0000001) return n;
      vec3 tangent = (dx * uvdy.y - dy * uvdx.y) / determinant;
      tangent = normalize(tangent - n * dot(n, tangent));
      vec3 bitangent = normalize(cross(n, tangent)) * sign(determinant) * (gl_FrontFacing ? 1.0 : -1.0);
      vec3 offset = sampleValue * 2.0 - 1.0;
      offset.xy *= uSurface.z;
      return normalize(mat3(tangent, bitangent, n) * offset);
    }

    vec3 light(vec3 n, vec3 v, vec3 l, vec3 color, vec3 base, float metal, float rough) {
      float nl = max(dot(n, l), 0.0);
      float nv = max(dot(n, v), 0.0001);
      vec3 h = normalize(l + v);
      float nh = max(dot(n, h), 0.0);
      float vh = max(dot(v, h), 0.0);
      float a = rough * rough;
      float a2 = a * a;
      float d = nh * nh * (a2 - 1.0) + 1.0;
      float distribution = a2 / max(3.141593 * d * d, 0.000001);
      float k = (rough + 1.0) * (rough + 1.0) * 0.125;
      float visibility = (nv / (nv * (1.0 - k) + k)) * (nl / (nl * (1.0 - k) + k));
      vec3 f0 = mix(vec3(0.04), base, metal);
      vec3 fresnel = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
      vec3 diffuse = (1.0 - fresnel) * (1.0 - metal) * base / 3.141593;
      vec3 specular = distribution * visibility * fresnel / max(4.0 * nv * nl, 0.0001);
      return color * nl * (diffuse + specular);
    }

    vec3 toSrgb(vec3 linear) {
      return mix(12.92 * linear, 1.055 * pow(linear, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), linear));
    }

    void main() {
      vec4 base = uBaseColor * vColor;
      if (uMapEnabled[0] == 1) base *= texture(uColorMap, uv(0));
      if (uAlphaMode == 1 && base.a < uAlphaCutoff) discard;
      float alpha = uAlphaMode == 2 ? base.a : 1.0;
      if (uUnlit) {
        outColor = vec4(toSrgb(max(base.rgb, vec3(0.0))), alpha);
        return;
      }

      vec3 n = uHasNormals ? normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0)
        : normalize(cross(dFdx(vPosition), dFdy(vPosition)));
      if (uMapEnabled[2] == 1) n = tangentNormal(n, uv(2), texture(uNormalMap, uv(2)).rgb);
      vec2 surface = uMapEnabled[1] == 1 ? texture(uSurfaceMap, uv(1)).bg : vec2(1.0);
      float metal = clamp(uSurface.x * surface.x, 0.0, 1.0);
      float rough = clamp(uSurface.y * surface.y, 0.06, 1.0);
      float occlusion = uMapEnabled[3] == 1 ? mix(1.0, texture(uOcclusionMap, uv(3)).r, uSurface.w) : 1.0;
      vec3 emission = uEmission;
      if (uMapEnabled[4] == 1) emission *= texture(uEmissionMap, uv(4)).rgb;
      vec3 v = normalize(uEye - vPosition);
      vec3 reflection = reflect(-v, n);
      float sky = n.y * 0.5 + 0.5;
      float softbox = 0.18 + 0.55 * smoothstep(-0.25, 0.85, reflection.y) + 0.14 * smoothstep(0.25, 0.9, reflection.z);
      vec3 ambient = base.rgb * mix(0.17, 0.40, sky) * mix(1.0, softbox, metal) * occlusion;
      vec3 shaded = ambient + emission
        + light(n, v, uLight, vec3(3.0, 2.9, 2.65), base.rgb, metal, rough)
        + light(n, v, normalize(vec3(-0.8, 0.35, -0.65)), 2.3 * uFill, base.rgb, metal, rough)
        + light(n, v, normalize(vec3(0.15, -0.75, 0.55)), vec3(0.42, 0.49, 0.6), base.rgb, metal, rough);
      vec3 tone = clamp(shaded * (2.51 * shaded + 0.03) / (shaded * (2.43 * shaded + 0.59) + 0.14), 0.0, 1.0);
      outColor = vec4(toSrgb(tone), alpha);
    }`;

  const gridVertex = `#version 300 es
    precision highp float;
    uniform mat4 uViewProjection;
    uniform float uFloor;
    out vec2 vGrid;
    const vec2 plane[6] = vec2[6](vec2(-6., -6.), vec2(6., -6.), vec2(-6., 6.), vec2(-6., 6.), vec2(6., -6.), vec2(6., 6.));
    void main() {
      vGrid = plane[gl_VertexID];
      gl_Position = uViewProjection * vec4(vGrid.x, uFloor, vGrid.y, 1.);
    }`;

  const gridFragment = `#version 300 es
    precision highp float;
    in vec2 vGrid;
    out vec4 outColor;
    void main() {
      vec2 coordinate = vGrid * 4.0;
      vec2 edge = abs(fract(coordinate - .5) - .5) / max(fwidth(coordinate), vec2(.001));
      float line = 1.0 - smoothstep(0.2, 1.0, min(edge.x, edge.y));
      float fade = 1.0 - smoothstep(1.3, 4.8, length(vGrid));
      outColor = vec4(.40, .53, .36, line * fade * .26);
    }`;

  const palette = {
    studio: { center: '#333d2d', edge: '#151915', fill: [0.77, 1.0, 0.78] },
    slate: { center: '#354152', edge: '#161a22', fill: [0.55, 0.74, 1.0] },
    neutral: { center: '#454644', edge: '#1a1b1a', fill: [0.94, 0.94, 0.94] },
  };
  const defaultView = { azimuth: 0.31, elevation: 0.27 };
  const degreeLimit = Math.PI / 2 - 0.015;
  const fov = 35 * Math.PI / 180;
  const uvIdentity = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Ошибка компиляции шейдера. ${message}`);
  }

  function makeProgram(gl, vertex, fragment, names) {
    const vert = compile(gl, gl.VERTEX_SHADER, vertex);
    const frag = compile(gl, gl.FRAGMENT_SHADER, fragment);
    const program = gl.createProgram();
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Ошибка создания программы WebGL. ${message}`);
    }
    const uniforms = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));
    return { program, uniforms };
  }

  function mirrored(m) {
    return ViewerMath.dot(ViewerMath.cross([m[0], m[1], m[2]], [m[4], m[5], m[6]]), [m[8], m[9], m[10]]) < 0;
  }

  function makeGeometry(gl, geometry) {
    const vao = gl.createVertexArray();
    const buffers = [];
    gl.bindVertexArray(vao);

    function attribute(index, data, width) {
      if (!data) return;
      const buffer = gl.createBuffer();
      buffers.push(buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.vertexAttribPointer(index, width, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(index);
    }

    attribute(0, geometry.positions, 3);
    attribute(1, geometry.normals, 3);
    attribute(2, geometry.uv0, 2);
    attribute(3, geometry.uv1, 2);
    attribute(4, geometry.colors, geometry.colorSize);
    if (geometry.indices) {
      const buffer = gl.createBuffer();
      buffers.push(buffer);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.indices, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return { vao, buffers, geometry };
  }

  function uploadTexture(gl, bitmap, sampler, srgb) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, sampler.minFilter ?? gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, sampler.magFilter ?? gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, sampler.wrapS ?? gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, sampler.wrapT ?? gl.REPEAT);
    gl.generateMipmap(gl.TEXTURE_2D);
    return texture;
  }

  class Renderer {
    constructor(canvas, onState) {
      this.canvas = canvas;
      this.onState = onState;
      this.gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
      if (!this.gl) throw new Error('WebGL 2 недоступен в этом браузере.');
      this.pointers = new Map();
      this.frame = 0;
      this.grid = true;
      this.environment = 'studio';
      this.lightAngle = 32 * Math.PI / 180;
      this.initialize();
      this.reset();
      this.bindInput();
      this.resize = new ResizeObserver(() => this.invalidate());
      this.resize.observe(canvas);
    }

    initialize() {
      const gl = this.gl;
      this.modelProgram = makeProgram(gl, vertexShader, fragmentShader, [
        'uModel', 'uViewProjection', 'uEye', 'uLight', 'uFill', 'uBaseColor', 'uEmission', 'uSurface',
        'uAlphaMode', 'uAlphaCutoff', 'uUnlit', 'uHasNormals', 'uColorMap', 'uSurfaceMap', 'uNormalMap',
        'uOcclusionMap', 'uEmissionMap', 'uMapEnabled[0]', 'uUvSets[0]', 'uUvTransforms[0]',
      ]);
      this.gridProgram = makeProgram(gl, gridVertex, gridFragment, ['uViewProjection', 'uFloor']);
      this.white = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.white);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.vertexAttrib4f(4, 1, 1, 1, 1);
      gl.enable(gl.DEPTH_TEST);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    bindInput() {
      const canvas = this.canvas;
      canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        if (this.frame) cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.lost = true;
        this.scene = null;
        this.onState?.('Графический контекст потерян. Ожидаем восстановления…');
      });
      canvas.addEventListener('webglcontextrestored', () => {
        try {
          this.lost = false;
          this.initialize();
          if (this.model) this.setModel(this.model);
          this.onState?.('Графический контекст восстановлен.');
        } catch (error) {
          this.onState?.(error.message);
        }
      });

      canvas.addEventListener('pointerdown', (event) => {
        this.pointers.set(event.pointerId, [event.clientX, event.clientY]);
        canvas.setPointerCapture(event.pointerId);
        canvas.focus({ preventScroll: true });
      });
      canvas.addEventListener('pointermove', (event) => this.movePointer(event));
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        canvas.addEventListener(name, (event) => this.pointers.delete(event.pointerId));
      }
      canvas.addEventListener('contextmenu', (event) => event.preventDefault());
      canvas.addEventListener('dblclick', () => this.reset());
      canvas.addEventListener('wheel', (event) => {
        event.preventDefault();
        const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
        this.zoom = clamp(this.zoom * Math.exp(event.deltaY * units * 0.0014), 0.32, 6);
        this.invalidate();
      }, { passive: false });
      canvas.addEventListener('keydown', (event) => {
        const actions = {
          ArrowLeft: () => this.azimuth -= 0.14,
          ArrowRight: () => this.azimuth += 0.14,
          ArrowUp: () => this.elevation += 0.14,
          ArrowDown: () => this.elevation -= 0.14,
          '+': () => this.zoom = clamp(this.zoom * 0.87, 0.32, 6),
          '=': () => this.zoom = clamp(this.zoom * 0.87, 0.32, 6),
          '-': () => this.zoom = clamp(this.zoom * 1.15, 0.32, 6),
          Home: () => this.reset(),
        };
        if (!Object.hasOwn(actions, event.key)) return;
        event.preventDefault();
        actions[event.key]();
        this.elevation = clamp(this.elevation, -degreeLimit, degreeLimit);
        this.invalidate();
      });
    }

    movePointer(event) {
      const previous = this.pointers.get(event.pointerId);
      if (!previous) return;
      const current = [event.clientX, event.clientY];
      const dx = current[0] - previous[0];
      const dy = current[1] - previous[1];
      this.pointers.set(event.pointerId, current);
      if (this.pointers.size === 2) {
        const other = [...this.pointers.entries()].find(([id]) => id !== event.pointerId)[1];
        const before = Math.hypot(previous[0] - other[0], previous[1] - other[1]);
        const after = Math.hypot(current[0] - other[0], current[1] - other[1]);
        if (before > 2 && after > 2) this.zoom = clamp(this.zoom * before / after, 0.32, 6);
        this.pan(dx / 2, dy / 2);
      } else if (this.pointers.size === 1) {
        if (event.shiftKey || (event.buttons & 6)) this.pan(dx, dy);
        else {
          this.azimuth -= dx * 0.008;
          this.elevation = clamp(this.elevation + dy * 0.008, -degreeLimit, degreeLimit);
        }
      }
      this.invalidate();
    }

    direction() {
      return [Math.sin(this.azimuth) * Math.cos(this.elevation), Math.sin(this.elevation), Math.cos(this.azimuth) * Math.cos(this.elevation)];
    }

    distance(aspect) {
      const half = Math.atan(Math.tan(fov / 2) * Math.min(aspect, 1));
      return 1.06 / Math.sin(half) * this.zoom;
    }

    pan(dx, dy) {
      const { clientWidth, clientHeight } = this.canvas;
      const direction = this.direction();
      const right = ViewerMath.unit(ViewerMath.cross([0, 1, 0], direction));
      const up = ViewerMath.cross(direction, right);
      const step = this.distance(clientWidth / Math.max(1, clientHeight)) * Math.tan(fov / 2) * 2 / Math.max(1, clientHeight);
      this.target = ViewerMath.add(this.target, ViewerMath.add(ViewerMath.scale(right, -dx * step), ViewerMath.scale(up, dy * step)));
    }

    reset() {
      this.azimuth = defaultView.azimuth;
      this.elevation = defaultView.elevation;
      this.target = [0, 0, 0];
      this.zoom = 1;
      this.invalidate();
    }

    look(direction) {
      this.reset();
      if (direction === 'front') { this.azimuth = 0; this.elevation = 0; }
      if (direction === 'back') { this.azimuth = Math.PI; this.elevation = 0; }
      if (direction === 'top') { this.azimuth = 0; this.elevation = degreeLimit; }
    }

    changeSettings({ spin = this.spin, grid = this.grid, environment = this.environment, light = this.lightAngle } = {}) {
      this.spin = spin;
      this.grid = grid;
      this.environment = environment;
      this.lightAngle = light;
      this.invalidate();
    }

    release(scene) {
      if (!scene) return;
      const gl = this.gl;
      for (const { vao, buffers } of scene.geometries.values()) {
        gl.deleteVertexArray(vao);
        for (const buffer of buffers) gl.deleteBuffer(buffer);
      }
      for (const texture of scene.textures.values()) gl.deleteTexture(texture);
    }

    setModel(model) {
      if (this.lost) throw new Error('Графический контекст пока недоступен.');
      const gl = this.gl;
      const next = { geometries: new Map(), textures: new Map(), opaque: [], blended: [] };
      const preparedMaterials = new Map();
      const center = ViewerMath.scale(ViewerMath.add(model.bounds.min, model.bounds.max), 0.5);
      const size = 2 / Math.hypot(...ViewerMath.subtract(model.bounds.max, model.bounds.min));
      const fit = ViewerMath.transform({ translation: ViewerMath.scale(center, -size), scale: [size, size, size] });
      next.floor = (model.bounds.min[1] - center[1]) * size - 0.11;
      try {
        for (const { geometry, matrix } of model.parts) {
          if (!next.geometries.has(geometry)) next.geometries.set(geometry, makeGeometry(gl, geometry));
          const world = ViewerMath.multiply(fit, matrix);
          const localCenter = ViewerMath.scale(ViewerMath.add(geometry.bounds.min, geometry.bounds.max), 0.5);
          if (!preparedMaterials.has(geometry.material)) {
            const bindings = geometry.material.textures;
            const textures = bindings.map((binding, slot) => {
              if (!binding) return this.white;
              const srgb = slot === 0 || slot === 4;
              const { image, sampler } = binding;
              const key = [image, srgb, sampler.wrapS, sampler.wrapT, sampler.minFilter, sampler.magFilter].join(':');
              if (!next.textures.has(key)) next.textures.set(key, uploadTexture(gl, model.images.get(image), sampler, srgb));
              return next.textures.get(key);
            });
            preparedMaterials.set(geometry.material, {
              textures, enabled: Int32Array.from(bindings, (binding) => binding ? 1 : 0),
              uvSets: Int32Array.from(bindings, (binding) => binding?.uv ?? 0),
              uvTransforms: new Float32Array(bindings.flatMap((binding) => binding?.matrix ?? uvIdentity)),
            });
          }
          const entry = {
            matrix: world, center: ViewerMath.transformPoint(world, localCenter), mirrored: mirrored(world),
            gpu: next.geometries.get(geometry), prepared: preparedMaterials.get(geometry.material),
          };
          const list = geometry.material.alphaMode === 'BLEND' ? next.blended : next.opaque;
          list.push(entry);
        }
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Видеокарта не смогла загрузить эту модель или её текстуры.');
      } catch (error) {
        this.release(next);
        throw error;
      }
      this.release(this.scene);
      this.scene = next;
      this.model = model;
      this.reset();
    }

    invalidate() {
      if (this.frame || this.lost) return;
      this.frame = requestAnimationFrame((time) => {
        this.frame = 0;
        if (this.spin && !this.pointers.size) this.azimuth += Math.min(time - (this.lastFrame ?? time), 35) * 0.0005;
        this.lastFrame = time;
        this.render();
        if (this.spin) this.invalidate();
      });
    }

    drawPart(part) {
      const gl = this.gl;
      const u = this.modelProgram.uniforms;
      const { vao, geometry } = part.gpu;
      const material = geometry.material;
      gl.bindVertexArray(vao);
      gl.frontFace(part.mirrored ? gl.CW : gl.CCW);
      if (material.doubleSided) gl.disable(gl.CULL_FACE);
      else gl.enable(gl.CULL_FACE);

      gl.uniformMatrix4fv(u.uModel, false, part.matrix);
      gl.uniform4fv(u.uBaseColor, material.color);
      gl.uniform3fv(u.uEmission, material.emission);
      gl.uniform4f(u.uSurface, material.metallic, material.roughness, material.normalScale, material.occlusionStrength);
      gl.uniform1i(u.uAlphaMode, material.alphaMode === 'MASK' ? 1 : material.alphaMode === 'BLEND' ? 2 : 0);
      gl.uniform1f(u.uAlphaCutoff, material.alphaCutoff);
      gl.uniform1i(u.uUnlit, material.unlit ? 1 : 0);
      gl.uniform1i(u.uHasNormals, geometry.normals ? 1 : 0);
      gl.uniform1iv(u['uMapEnabled[0]'], part.prepared.enabled);
      gl.uniform1iv(u['uUvSets[0]'], part.prepared.uvSets);
      gl.uniformMatrix3fv(u['uUvTransforms[0]'], false, part.prepared.uvTransforms);
      part.prepared.textures.forEach((texture, index) => {
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
      if (geometry.indices) gl.drawElements(geometry.mode, geometry.count, gl.UNSIGNED_INT, 0);
      else gl.drawArrays(geometry.mode, 0, geometry.count);
    }

    render() {
      if (this.lost || !this.scene) return;
      const gl = this.gl;
      const canvas = this.canvas;
      const pixelRatio = Math.min(devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
      const height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const eye = ViewerMath.add(this.target, ViewerMath.scale(this.direction(), this.distance(width / height)));
      const viewProjection = ViewerMath.multiply(ViewerMath.perspective(fov, width / height, 0.015, 100), ViewerMath.lookAt(eye, this.target));
      const scene = this.scene;
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      if (this.grid) {
        gl.bindVertexArray(null);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.useProgram(this.gridProgram.program);
        gl.uniformMatrix4fv(this.gridProgram.uniforms.uViewProjection, false, viewProjection);
        gl.uniform1f(this.gridProgram.uniforms.uFloor, scene.floor);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.enable(gl.DEPTH_TEST);
      }

      gl.disable(gl.BLEND);
      gl.useProgram(this.modelProgram.program);
      const u = this.modelProgram.uniforms;
      gl.uniformMatrix4fv(u.uViewProjection, false, viewProjection);
      gl.uniform3fv(u.uEye, eye);
      gl.uniform3fv(u.uLight, ViewerMath.unit([Math.cos(this.lightAngle), 0.85, Math.sin(this.lightAngle)]));
      gl.uniform3fv(u.uFill, palette[this.environment].fill);
      [u.uColorMap, u.uSurfaceMap, u.uNormalMap, u.uOcclusionMap, u.uEmissionMap].forEach((location, slot) => gl.uniform1i(location, slot));
      for (const part of scene.opaque) this.drawPart(part);

      if (scene.blended.length) {
        const distance = (part) => ViewerMath.dot(ViewerMath.subtract(part.center, eye), this.direction());
        const sorted = [...scene.blended].sort((a, b) => distance(a) - distance(b));
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        for (const part of sorted) this.drawPart(part);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null);
    }

    snapshot() {
      this.render();
      const output = document.createElement('canvas');
      output.width = this.canvas.width;
      output.height = this.canvas.height;
      const context = output.getContext('2d');
      const colors = palette[this.environment];
      const gradient = context.createRadialGradient(output.width / 2, output.height * 0.42, 0,
        output.width / 2, output.height * 0.42, Math.max(output.width, output.height) * 0.72);
      gradient.addColorStop(0, colors.center);
      gradient.addColorStop(1, colors.edge);
      context.fillStyle = gradient;
      context.fillRect(0, 0, output.width, output.height);
      context.drawImage(this.canvas, 0, 0);
      return new Promise((resolve, reject) => output.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Не удалось создать PNG.')), 'image/png'));
    }
  }

  return Renderer;
})();
