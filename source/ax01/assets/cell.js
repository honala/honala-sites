/* An axial profile is a list of [radius, height] points, in model units. */
(() => {
  const film = { width: 768, height: 684, fov: 31 };
  const focalLength = 1 / Math.tan(Math.PI * film.fov / 360);
  const material = {
    wrap: { color: [1, 1, 1], metallic: .26, roughness: .34, kind: 1 },
    steel: { color: [.47, .52, .60], metallic: .87, roughness: .25, kind: 3 },
    nickel: { color: [.75, .80, .89], metallic: .89, roughness: .23, kind: 0 },
    copper: { color: [.77, .43, .23], metallic: .69, roughness: .34, kind: 2 },
    liner: { color: [.24, .18, .14], metallic: .50, roughness: .43, kind: 0 },
    polymer: { color: [.25, .32, .47], metallic: .26, roughness: .39, kind: 4 },
    gasket: { color: [.32, .43, .62], metallic: .32, roughness: .39, kind: 0 },
    collar: { color: [.31, .36, .46], metallic: .85, roughness: .27, kind: 0 }
  };
  const parts = {
    shell:   { travel: -2.02, start: .710, end: .809, point: [.62,  .32] },
    winding: { travel:  1.85, start: .712, end: .801, point: [.49, -.05] },
    seal:    { travel:  2.25, start: .785, end: .859, point: [.50, 1.729] },
    cap:     { travel:  2.93, start: .825, end: .896, point: [.34, 1.896] }
  };

  // Fine concentric ridges reveal the foil layers on both cut faces of the roll.
  function foilLayers(end) {
    const profile = [];
    for (let layer = 0; layer < 16; layer++) {
      const inner = .117 + .022 * layer;
      profile.push([inner, end * 1.479], [inner + .007, end * 1.492],
                   [inner + .014, end * 1.493], [inner + .020, end * 1.479]);
    }
    return end > 0 ? profile.reverse() : profile;
  }

  const pieces = [
    {
      name: "Deep-drawn steel can", part: "shell", material: material.steel,
      profile: [
        [0,-1.929],[.276,-1.929],[.295,-1.935],[.393,-1.935],[.402,-1.952],[.484,-1.952],
        [.536,-1.945],[.565,-1.931],[.590,-1.902],[.603,-1.866],[.607,-1.818],[.608,-1.77],
        [.608,1.515],[.604,1.577],[.593,1.596],[.587,1.620],[.596,1.641],[.608,1.663],
        [.608,1.695],[.603,1.725],[.594,1.747],[.578,1.762],[.558,1.764],[.543,1.755],
        [.538,1.738],[.541,1.704],[.548,1.676],[.549,1.643],[.547,1.598],[.551,1.563],
        [.551,-1.733],[.547,-1.769],[.535,-1.794],[.511,-1.816],[.471,-1.827],[0,-1.827]
      ]
    },
    {
      name: "Printed sleeve", part: "shell", material: material.wrap, uv: [-1.787,1.615],
      profile: [[.597,-1.787],[.608,-1.783],[.614,-1.763],[.617,-1.721],[.617,1.531],[.615,1.575],[.614,1.603],[.606,1.615]]
    },
    {
      name: "Wound electrodes", part: "winding", material: material.copper,
      profile: [
        [.099,-1.439],[.108,-1.474], ...foilLayers(-1),
        [.466,-1.485],[.478,-1.475],[.490,-1.457],[.495,-1.434],[.497,-1.407],
        [.497,-1.364],[.496,1.358],[.496,1.404],[.492,1.437],[.484,1.461],[.470,1.480],
        ...foilLayers(1), [.109,1.474],[.099,1.436],[.099,-1.439]
      ]
    },
    {
      name: "Recessed roll liner", part: "winding", material: material.liner,
      profile: [[.069,-1.414],[.092,-1.428],[.112,-1.423],[.114,-1.403],
                [.114,1.403],[.111,1.426],[.089,1.428],[.071,1.411],[.069,1.38],[.069,-1.414]]
    },
    {
      name: "Insulating seal", part: "seal", material: material.polymer, flutes: 32,
      profile: [
        [.357,1.702],[.372,1.683],[.478,1.683],[.494,1.693],[.526,1.693],[.544,1.704],
        [.557,1.723],[.557,1.743],[.549,1.757],[.532,1.766],[.518,1.766],[.504,1.761],
        [.481,1.761],[.464,1.773],[.401,1.773],[.392,1.766],[.370,1.766],[.357,1.752],[.357,1.702]
      ]
    },
    {
      name: "Seal lip", part: "seal", material: material.gasket,
      profile: [[.374,1.766],[.389,1.766],[.403,1.770],[.412,1.781],[.410,1.791],
                [.399,1.797],[.375,1.797],[.365,1.790],[.363,1.779],[.374,1.766]]
    },
    {
      name: "Stamped cap collar", part: "cap", material: material.collar,
      profile: [[0,1.756],[.373,1.756],[.397,1.749],[.456,1.749],[.477,1.762],[.526,1.762],
                [.560,1.779],[.570,1.792],[.571,1.808],[.554,1.827],[.525,1.833],[0,1.833]]
    },
    {
      name: "Machined positive terminal", part: "cap", material: material.nickel,
      profile: [
        [0,1.803],[.498,1.803],[.549,1.804],[.562,1.813],[.566,1.825],[.559,1.839],
        [.545,1.848],[.508,1.852],[.484,1.852],[.474,1.846],[.450,1.846],[.440,1.854],
        [.417,1.854],[.409,1.848],[.389,1.848],[.376,1.858],[.346,1.858],[.329,1.867],
        [.317,1.886],[.310,1.916],[.306,1.938],[.296,1.953],[.279,1.965],[.258,1.969],
        [.240,1.970],[.230,1.964],[.214,1.964],[.203,1.970],[.160,1.971],[0,1.971]
      ]
    }
  ];

  // [progress, pitch, yaw, roll, camera distance, separation, axial offset, camera x, camera y]
  const keyframes = [
    [0,    .31, -.96, -.51,  17.60, 0,   0,    0,   0],
    [.023, .34, -.81, -.54,  15.60, 0,   0,    0,   0],
    [.093, .57,  .14, -.83,   7.48, 0,   0,    0,   0],
    [.141, .53,  .66, -.64,   7.85, 0,   0,    0,   0],
    [.216, .48, 1.98, -.44,   8.36, 0,   0,    0,   0],
    [.277, .38, 3.10, -.23,   8.44, 0,   0,    0,   0],
    [.340, .30, 3.58, -.45,   8.64, 0,   0,    0,   0],
    [.401, .35, 4.38, -.69,   9.51, .13,-.04,  0,   0],
    [.489, .35, 6.17, -.99,  15.65, 1,  -.57,  0,   0],
    [.531, .38, 6.38, -.99,  15.28, 1,  -.57,  0,   0],
    [.606, .56, 6.48, -.89,  10.72, 1,  -.73,  .36,.33],
    [.662, .60, 6.88, -.89,  10.72, 1,  -.73,  .36,.37],
    [.712, .41, 6.95, -1.02, 14.33, 1,  -.58,  0,  .03],
    [.790, .40, 7.06, -.98,  14.68, 1,  -.16,  .53,.72],
    [.831, .43, 7.05, -.97,  15.37, 1,  -.03,  .60,.74],
    [.859, .46, 7.04, -.87,  12.22, 1,   0,    .30,.36],
    [.896, .51, 6.65, -.73,   8.52, 1,   0,    0,   0],
    [.924, .48, 6.42, -.76,   8.60, 1,   0,    0,   0],
    [1,    .44, 6.30, -.67,   8.80, 1,   0,    0,   0]
  ];
  const clamp = value => Math.min(1, Math.max(0, value));
  const smooth = value => value * value * (3 - 2 * value);
  const span = (value, start, end) => smooth(clamp((value - start) / (end - start)));

  function poseAt(progress) {
    const next = keyframes.findIndex(frame => frame[0] >= progress);
    const index = next < 0 ? keyframes.length - 1 : Math.max(1, next);
    const end = keyframes[index];
    const start = keyframes[index - 1];
    const mix = span(progress, start[0], end[0]);
    const [pitch, yaw, roll, distance, separation, offset, x, y] = start.slice(1)
      .map((value, i) => value + (end[i + 1] - value) * mix);
    const offsets = {};
    for (const [name, part] of Object.entries(parts)) {
      offsets[name] = offset + part.travel * separation * (1 - span(progress, part.start, part.end));
    }
    return { pitch, yaw, roll, distance, x, y, offsets };
  }

  function revolve(piece, sides = 160) {
    const { profile } = piece;
    const [min, max] = piece.uv ?? [profile[0][1], Math.max(...profile.map(point => point[1]))];
    const vertices = [];
    const indices = [];
    for (let row = 0; row < profile.length; row++) {
      const [radius, y] = profile[row];
      const before = profile[Math.max(0, row - 1)];
      const after = profile[Math.min(profile.length - 1, row + 1)];
      const dr = after[0] - before[0];
      const dy = after[1] - before[1];
      const length = Math.hypot(dr, dy) || 1;
      for (let side = 0; side <= sides; side++) {
        const u = side / sides;
        const angle = (u - .5) * Math.PI * 2;
        const x = Math.sin(angle);
        const z = Math.cos(angle);
        const fluted = piece.flutes && radius > .531;
        const wave = fluted ? Math.cos(angle * piece.flutes) : 0;
        const slope = fluted ? -.004 * piece.flutes * Math.sin(angle * piece.flutes) / radius : 0;
        const r = fluted ? radius + .004 * (wave - 1) : radius;
        vertices.push(r * x, y, r * z, (x - slope*z) * dy / length, -dr / length,
                      (z + slope*x) * dy / length, u, (y - min) / (max - min));
        if (row < profile.length - 1 && side < sides) {
          const a = row * (sides + 1) + side;
          const b = a + sides + 1;
          indices.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    return { vertices, indices };
  }

  const vertexSource = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec2 aUv;
    uniform mat3 uRotation;
    uniform mat4 uProjection;
    uniform float uOffset;
    uniform vec3 uCamera;
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vLocal;
    varying vec2 vUv;

    void main() {
      vec3 p = aPosition + vec3(0.0, uOffset, 0.0);
      vNormal = uRotation * aNormal;
      vPosition = uRotation * p;
      vLocal = aPosition;
      vUv = aUv;
      gl_Position = uProjection * vec4(vPosition - uCamera, 1.0);
    }
  `;

  const fragmentSource = `
    precision highp float;
    uniform vec3 uColor;
    uniform float uMetallic;
    uniform float uRoughness;
    uniform vec3 uCamera;
    uniform int uKind;
    uniform sampler2D uTexture;
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vLocal;
    varying vec2 vUv;

    vec3 srgbToLinear(vec3 value) { return pow(max(value, vec3(0.0)), vec3(2.2)); }

    float softbox(vec3 reflection, vec3 direction, vec3 horizontal, float spreadX, float spreadY) {
      vec3 vertical = normalize(cross(direction, horizontal));
      vec3 across = normalize(cross(vertical, direction));
      float front = max(dot(reflection, direction), 0.0);
      float x = dot(reflection, across) / spreadX;
      float y = dot(reflection, vertical) / spreadY;
      return front * exp(-x*x - y*y);
    }

    void main() {
      vec3 n = normalize(vNormal);
      vec3 view = normalize(uCamera - vPosition);
      vec3 refl = reflect(-view, n);
      vec3 raw = uColor;
      float metal = uMetallic;
      float rough = uRoughness;

      if (uKind == 1) {
        raw = texture2D(uTexture, vUv).rgb;
        float printed = smoothstep(.43, .80, min(raw.r,min(raw.g,raw.b)));
        metal = mix(metal, .06, printed);
        rough = mix(rough, .49, printed);
      } else if (uKind == 2) {
        float radius = length(vLocal.xz);
        float foil = sin(radius * 287.0 + vUv.x * 6.28318);
        float grain = sin(vLocal.y * 432.0 + vUv.x * 150.8);
        float seam = pow(max(0.0, sin(vLocal.y * 9.5 + vUv.x * 6.28318)), 24.0);
        float end = smoothstep(1.398, 1.467, abs(vLocal.y));
        raw *= mix(.94 + grain * .024 - seam * .11, .77 + foil * .19, end);
        vec3 edge = mix(vec3(.19,.12,.09), vec3(.90,.64,.37), smoothstep(-.45,.64,foil));
        raw = mix(raw, edge, end * .36);
        raw *= mix(.46, 1.0, smoothstep(.097,.145,radius));
      } else {
        float radius = length(vLocal.xz);
        float brushed = sin(radius * 431.0 + 1.2 * sin(vUv.x * 31.42));
        float machining = sin(vLocal.y * 284.0);
        raw *= .97 + .038 * mix(brushed, machining, .42);
        if (uKind == 4) {
          float texture = sin(vUv.x * 678.6) * sin(vLocal.y * 1810.0);
          raw *= .94 + .06 * texture;
        }
        if (uKind == 3) {
          float inside = (1.0 - smoothstep(.547,.574,radius)) * smoothstep(-1.82,-1.75,vLocal.y);
          raw *= mix(1.0, .49, inside);
          metal = mix(metal, .42, inside);
          rough = mix(rough, .62, inside);
        }
      }

      vec3 base = srgbToLinear(raw);
      vec3 key = normalize(vec3(-.75, .76, .70));
      vec3 fill = normalize(vec3(.88, -.12, .66));
      vec3 rim = normalize(vec3(.46, .38, -.7));
      float wrapLight = .43 + .15 * n.y;
      float keyLight = max(dot(n, key), 0.0);
      float fillLight = max(dot(n, fill), 0.0);
      float rimLight = max(dot(n, rim), 0.0);
      vec3 diffuse = base * (
        wrapLight * vec3(.79, .86, 1.0) +
        keyLight * 1.27 * vec3(.93, .97, 1.0) +
        fillLight * .45 * vec3(.64, .79, 1.0) +
        rimLight * .43 * vec3(.34, .62, 1.0)
      );

      float keybox = softbox(refl, key, vec3(1.0,0.0,0.0), .22 + rough * .39, .49 + rough * .11);
      float fillbox = softbox(refl, fill, vec3(1.0,0.0,0.0), .055 + rough * .23, .65);
      float rimbox = softbox(refl, rim, vec3(1.0,0.0,0.0), .13 + rough * .36, .54);
      float overhead = softbox(refl, normalize(vec3(-.16,.93,-.12)), vec3(1.0,0.0,0.0), .60, .27);
      float facing = max(dot(n, view), 0.0);
      float fresnel = pow(1.0 - facing, 4.0);
      vec3 reflection = mix(vec3(.056), mix(vec3(.09), base, .8), metal);
      reflection += fresnel * vec3(.13,.17,.24);

      vec3 color = diffuse * (1.0 - .27 * metal);
      color += (keybox * vec3(3.00,3.18,3.48) + fillbox * vec3(1.21,1.53,2.08) +
                 rimbox * vec3(.55,1.04,2.16) + overhead * vec3(.45,.51,.68)) * reflection;
      color += fresnel * (.038 + .18 * rimLight) * vec3(.54,.73,1.0);
      color = color / (1.0 + color * .42);
      gl_FragColor = vec4(pow(clamp(color, 0.0, 1.0), vec3(1.0/2.2)), 1.0);
    }
  `;

  function shader(gl, type, source) {
    const compiled = gl.createShader(type);
    gl.shaderSource(compiled, source);
    gl.compileShader(compiled);
    if (!gl.getShaderParameter(compiled, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(compiled);
      gl.deleteShader(compiled);
      throw new Error(message);
    }
    return compiled;
  }

  function createProgram(gl) {
    const vertex = shader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragment = shader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    return program;
  }

  function toBuffers(gl, piece) {
    const { vertices, indices } = revolve(piece);
    const vertexBuffer = gl.createBuffer();
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    return { vertexBuffer, indexBuffer, length: indices.length, ...piece };
  }

  function rotation({ pitch, yaw, roll }) {
    // Rotate the artwork around the cell axis first, then tilt the cell in the frame.
    const x = Math.cos(pitch), y = Math.cos(yaw), z = Math.cos(roll);
    const sx = Math.sin(pitch), sy = Math.sin(yaw), sz = Math.sin(roll);
    return new Float32Array([
      z*y - sz*sx*sy, sz*y + z*sx*sy, -x*sy,
      -sz*x, z*x, sx,
      z*sy + sz*sx*y, sz*sy - z*sx*y, x*y
    ]);
  }

  function perspective(aspect) {
    const near = .2;
    const far = 32;
    const f = focalLength;
    const depth = near - far;
    return new Float32Array([
      f/aspect,0,0,0,   0,f,0,0,
      0,0,(far+near)/depth,-1,   0,0,2*far*near/depth,0
    ]);
  }

  function fitFilm(width, height) {
    const scale = Math.min(width / film.width, height / film.height);
    const fittedWidth = scale * film.width;
    const fittedHeight = scale * film.height;
    return { x: (width - fittedWidth) / 2, y: (height - fittedHeight) / 2,
             width: fittedWidth, height: fittedHeight };
  }

  function projectParts(pose, width, height) {
    const basis = rotation(pose);
    const frame = fitFilm(width, height);
    const cameraFacing = Math.hypot(basis[2], basis[8]) || 1;
    const points = {};
    for (const [name, part] of Object.entries(parts)) {
      const [radius, axial] = part.point;
      const x = radius * basis[2] / cameraFacing;
      const y = axial + pose.offsets[name];
      const z = radius * basis[8] / cameraFacing;
      const vx = basis[0]*x + basis[3]*y + basis[6]*z - pose.x;
      const vy = basis[1]*x + basis[4]*y + basis[7]*z - pose.y;
      const distance = pose.distance - (basis[2]*x + basis[5]*y + basis[8]*z);
      const scale = frame.height * focalLength / (2 * distance);
      points[name] = { x: width/2 + vx*scale, y: height/2 - vy*scale };
    }
    return points;
  }

  async function create(canvas) {
    const options = { alpha: true, antialias: true, depth: true, powerPreference: "low-power" };
    const gl = canvas.getContext("webgl", options);
    if (!gl) return null;
    const program = createProgram(gl);
    const scene = pieces.map(piece => toBuffers(gl, piece));
    const attributes = Object.fromEntries(["aPosition","aNormal","aUv"].map(name => [name, gl.getAttribLocation(program, name)]));
    const uniforms = Object.fromEntries(["uProjection","uRotation","uOffset","uColor","uMetallic","uRoughness","uKind","uTexture","uCamera"]
      .map(name => [name, gl.getUniformLocation(program, name)]));

    const print = new Image();
    print.src = "assets/wrap.webp?v=2";
    await print.decode();
    if (gl.isContextLost()) return null;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, print);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    const anisotropy = gl.getExtension("EXT_texture_filter_anisotropic");
    if (anisotropy) {
      const maxAnisotropy = gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, maxAnisotropy));
    }

    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(program);
    gl.uniform1i(uniforms.uTexture, 0);
    for (const location of Object.values(attributes)) gl.enableVertexAttribArray(location);

    function draw(pose) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(uniforms.uRotation, false, rotation(pose));
      gl.uniform3f(uniforms.uCamera, pose.x, pose.y, pose.distance);

      for (const mesh of scene) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
        gl.vertexAttribPointer(attributes.aPosition, 3, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(attributes.aNormal, 3, gl.FLOAT, false, 32, 12);
        gl.vertexAttribPointer(attributes.aUv, 2, gl.FLOAT, false, 32, 24);
        gl.uniform1f(uniforms.uOffset, pose.offsets[mesh.part]);
        gl.uniform3fv(uniforms.uColor, mesh.material.color);
        gl.uniform1f(uniforms.uMetallic, mesh.material.metallic);
        gl.uniform1f(uniforms.uRoughness, mesh.material.roughness);
        gl.uniform1i(uniforms.uKind, mesh.material.kind);
        gl.drawElements(gl.TRIANGLES, mesh.length, gl.UNSIGNED_SHORT, 0);
      }
    }

    function resize(width, height) {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      const frame = fitFilm(canvas.width, canvas.height);
      gl.viewport(Math.round(frame.x), Math.round(frame.y), Math.round(frame.width), Math.round(frame.height));
      gl.uniformMatrix4fv(uniforms.uProjection, false, perspective(film.width / film.height));
    }

    return { draw, resize };
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { pieces, parts, film, revolve, poseAt, projectParts };
  } else {
    window.HonalaCell = { create, poseAt, projectParts };
  }
})();
