const IMAGE_FILE = './artwork.png';

const VERTEX_SHADER = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    v_uv.y = 1.0 - v_uv.y;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  varying vec2 v_uv;
  uniform sampler2D u_tex;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform vec2 u_texel;
  uniform float u_flow;
  uniform float u_glow;
  uniform float u_rays;
  uniform float u_parallax;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += amp * noise(p);
      p = rot * p * 2.03;
      amp *= 0.5;
    }
    return v;
  }

  float lumaOf(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  void main() {
    // 1. Slow, heavy gravitational sway + subtle depth parallax
    vec2 drift = vec2(sin(u_time * 0.19), cos(u_time * 0.14)) * 0.0025;
    vec2 pointerOffset = (u_mouse - 0.5) * 0.015 * u_parallax;
    vec2 uv = (v_uv - 0.5) * 0.968 + 0.5 + pointerOffset + drift;

    vec4 base = texture2D(u_tex, uv);
    float luma = lumaOf(base.rgb);

    // 2. Material separation: charcoal linework vs. bioluminescent pigment vs. carved stone
    float inkMask = smoothstep(0.11, 0.28, luma);
    float greenBias = base.g - max(base.r * 0.92, base.b * 0.72);
    float tealBias  = (base.g + base.b) * 0.52 - base.r * 1.12;
    float bioMask   = clamp(max(greenBias * 3.4, tealBias * 2.5), 0.0, 1.0) * inkMask;

    // Sobel luminance normal for mineral stone specular response
    float lN = lumaOf(texture2D(u_tex, uv + vec2(0.0, -u_texel.y * 1.5)).rgb);
    float lS = lumaOf(texture2D(u_tex, uv + vec2(0.0,  u_texel.y * 1.5)).rgb);
    float lE = lumaOf(texture2D(u_tex, uv + vec2( u_texel.x * 1.5, 0.0)).rgb);
    float lW = lumaOf(texture2D(u_tex, uv + vec2(-u_texel.x * 1.5, 0.0)).rgb);
    vec3 stoneNormal = normalize(vec3((lW - lE) * 3.2, (lN - lS) * 3.2, 1.0));

    // 3. Domain-warped viscous flow inside glowing pools and nebula
    float t = u_time * 0.24 * u_flow;
    vec2 q = vec2(fbm(uv * 4.2 + vec2(t, -t * 0.5)), fbm(uv * 4.2 + vec2(-t * 0.6, t * 0.7)));
    vec2 r = vec2(
      fbm(uv * 4.2 + 2.5 * q + vec2(1.7, 9.2) + t * 0.35),
      fbm(uv * 4.2 + 2.5 * q + vec2(8.3, 2.8) - t * 0.28)
    );
    vec2 flowDistort = (r - 0.5) * 0.013 * bioMask * u_flow;
    vec3 liquidColor = texture2D(u_tex, uv + flowDistort).rgb;
    vec3 color = mix(base.rgb, liquidColor, bioMask * 0.88);

    // 4. Cathedral volumetric god-rays sweeping from upper chasm
    float rayAngle = v_uv.x * 0.85 + v_uv.y * 0.38;
    float shaftA = fbm(vec2(rayAngle * 5.5 - u_time * 0.045, v_uv.y * 1.4 + u_time * 0.02));
    float shaftB = fbm(vec2(rayAngle * 11.0 + u_time * 0.03, v_uv.y * 2.2 - u_time * 0.015));
    float godRays = smoothstep(0.46, 0.84, shaftA * 0.68 + shaftB * 0.32);
    godRays *= smoothstep(1.05, 0.12, v_uv.y) * u_rays;

    // 5. Mineral specular glint across monolith edges
    vec3 lightDir = normalize(vec3(sin(u_time * 0.16) * 0.5 - 0.2, -0.65, 0.75));
    float spec = pow(max(dot(stoneNormal, lightDir), 0.0), 14.0);
    float stoneMask = (1.0 - bioMask) * inkMask * smoothstep(0.14, 0.55, luma);

    vec3 astralTeal   = vec3(0.22, 0.84, 0.78);
    vec3 phosphorLime = vec3(0.68, 0.96, 0.28);
    vec3 deepPlum     = vec3(0.24, 0.13, 0.32);

    color += mix(astralTeal, phosphorLime, 0.28) * godRays * 0.13 * (0.35 + 0.65 * inkMask);
    color += mix(astralTeal, vec3(0.85, 0.95, 0.90), 0.4) * spec * stoneMask * (0.06 + godRays * 0.14);

    // 6. Deep tidal bioluminescent breathing
    float tide = 0.5 + 0.5 * sin(u_time * 0.65 + fbm(uv * 3.5) * 4.5);
    vec3 bioTint = mix(astralTeal, phosphorLime, clamp(greenBias * 4.2, 0.0, 1.0));
    color += bioTint * bioMask * pow(tide, 1.6) * 0.34 * u_glow;

    // 7. Ascending spores & dust motes from the chasm
    float spores = 0.0;
    for (float i = 1.0; i <= 3.0; i++) {
      vec2 grid = uv * (12.0 + i * 8.5);
      grid.y += u_time * (0.14 + i * 0.07) * u_flow;
      grid.x += sin(u_time * 0.32 + i * 2.1 + grid.y * 0.35) * 0.32;
      vec2 id = floor(grid);
      vec2 f = fract(grid) - 0.5;
      float rnd = hash(id + i * 23.7);
      if (rnd > 0.90) {
        vec2 pos = (vec2(hash(id), hash(id + 5.3)) - 0.5) * 0.52;
        float d = length(f - pos);
        float pulse = 0.5 + 0.5 * sin(u_time * 1.6 + rnd * 50.0);
        spores += smoothstep(0.055, 0.0, d) * pulse * (0.38 / i);
      }
    }
    color += mix(astralTeal, phosphorLime, 0.65) * spores * u_glow;

    // 8. Fine paper grain & abyssal plum vignette
    float grain = (hash(v_uv * 900.0 + fract(u_time * 12.0)) - 0.5) * 0.018;
    color += grain;

    float vig = smoothstep(1.18, 0.42, length((v_uv - 0.5) * vec2(1.08, 1.0)));
    color = mix(color * deepPlum * 1.6, color, mix(0.68, 1.0, vig));

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl', { alpha: false, antialias: true });
const hud = document.getElementById('hud');

let mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
let imgAspect = 3 / 4;
let texW = 1024;
let texH = 1365;
let texture = null;

function createShader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return s;
}

const prog = gl.createProgram();
gl.attachShader(prog, createShader(gl.VERTEX_SHADER, VERTEX_SHADER));
gl.attachShader(prog, createShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
gl.linkProgram(prog);
gl.useProgram(prog);

const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

const aPos = gl.getAttribLocation(prog, 'a_pos');
gl.enableVertexAttribArray(aPos);
gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

const uTime     = gl.getUniformLocation(prog, 'u_time');
const uMouse    = gl.getUniformLocation(prog, 'u_mouse');
const uTexel    = gl.getUniformLocation(prog, 'u_texel');
const uFlow     = gl.getUniformLocation(prog, 'u_flow');
const uGlow     = gl.getUniformLocation(prog, 'u_glow');
const uRays     = gl.getUniformLocation(prog, 'u_rays');
const uParallax = gl.getUniformLocation(prog, 'u_parallax');

function resize() {
  const winW = window.innerWidth;
  const winH = window.innerHeight;
  let w = winW;
  let h = winH;
  if (winW / winH > imgAspect) {
    w = winH * imgAspect;
  } else {
    h = winW / imgAspect;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  gl.viewport(0, 0, canvas.width, canvas.height);
}
window.addEventListener('resize', resize);

function bindImage(img) {
  texW = img.width;
  texH = img.height;
  imgAspect = texW / texH;
  resize();

  if (texture) gl.deleteTexture(texture);
  texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);

  requestAnimationFrame(() => canvas.classList.add('ready'));
}

function loadFromSrc(src) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => bindImage(img);
  img.src = src;
}

loadFromSrc(IMAGE_FILE);

window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (file) loadFromSrc(URL.createObjectURL(file));
});

function updatePointer(x, y) {
  mouse.tx = x / window.innerWidth;
  mouse.ty = y / window.innerHeight;
}
window.addEventListener('mousemove', e => updatePointer(e.clientX, e.clientY));
window.addEventListener('touchmove', e => {
  if (e.touches[0]) updatePointer(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: true });

window.addEventListener('keydown', e => {
  if (e.key.toLowerCase() === 'h') hud.classList.toggle('visible');
});

function render(now) {
  if (texture) {
    mouse.x += (mouse.tx - mouse.x) * 0.04;
    mouse.y += (mouse.ty - mouse.y) * 0.04;

    gl.uniform1f(uTime, now * 0.001);
    gl.uniform2f(uMouse, mouse.x, mouse.y);
    gl.uniform2f(uTexel, 1.0 / texW, 1.0 / texH);
    gl.uniform1f(uFlow, parseFloat(document.getElementById('flow').value));
    gl.uniform1f(uGlow, parseFloat(document.getElementById('glow').value));
    gl.uniform1f(uRays, parseFloat(document.getElementById('rays').value));
    gl.uniform1f(uParallax, parseFloat(document.getElementById('parallax').value));

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  requestAnimationFrame(render);
}
requestAnimationFrame(render);
