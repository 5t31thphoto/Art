const IMAGE_FILE = './sanctuary.jpg';

const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl', { alpha: false, antialias: true });
const hud = document.getElementById('hud');

let mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
let pulse = { x: 0.5, y: 0.76, time: -10.0 };
let imgAspect = 3 / 4;
let texW = 1024;
let texH = 1365;
let texture = null;
let currentTime = 0;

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

const uTime      = gl.getUniformLocation(prog, 'u_time');
const uMouse     = gl.getUniformLocation(prog, 'u_mouse');
const uTexel     = gl.getUniformLocation(prog, 'u_texel');
const uPulsePos  = gl.getUniformLocation(prog, 'u_pulsePos');
const uPulseTime = gl.getUniformLocation(prog, 'u_pulseTime');
const uLevitate  = gl.getUniformLocation(prog, 'u_levitate');
const uVortex    = gl.getUniformLocation(prog, 'u_vortex');
const uGlow      = gl.getUniformLocation(prog, 'u_glow');
const uParallax  = gl.getUniformLocation(prog, 'u_parallax');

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

function updatePointer(x, y) {
  mouse.tx = x / window.innerWidth;
  mouse.ty = y / window.innerHeight;
}
window.addEventListener('mousemove', e => updatePointer(e.clientX, e.clientY));
window.addEventListener('touchmove', e => {
  if (e.touches && e.touches[0]) {
    updatePointer(e.touches[0].clientX, e.touches[0].clientY);
  }
}, { passive: true });

canvas.addEventListener('pointerdown', e => {
  const rect = canvas.getBoundingClientRect();
  pulse.x = (e.clientX - rect.left) / rect.width;
  pulse.y = (e.clientY - rect.top) / rect.height;
  pulse.time = currentTime;
});

window.addEventListener('keydown', e => {
  if (e.key.toLowerCase() === 'h') hud.classList.toggle('visible');
});

function render(now) {
  currentTime = now * 0.001;
  if (texture) {
    mouse.x += (mouse.tx - mouse.x) * 0.04;
    mouse.y += (mouse.ty - mouse.y) * 0.04;

    gl.uniform1f(uTime, currentTime);
    gl.uniform2f(uMouse, mouse.x, mouse.y);
    gl.uniform2f(uTexel, 1.0 / texW, 1.0 / texH);
    gl.uniform2f(uPulsePos, pulse.x, pulse.y);
    gl.uniform1f(uPulseTime, pulse.time);
    gl.uniform1f(uLevitate, parseFloat(document.getElementById('levitate').value));
    gl.uniform1f(uVortex, parseFloat(document.getElementById('vortex').value));
    gl.uniform1f(uGlow, parseFloat(document.getElementById('glow').value));
    gl.uniform1f(uParallax, parseFloat(document.getElementById('parallax').value));

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  requestAnimationFrame(render);
}
requestAnimationFrame(render);
// --- Ambient Audio Trigger (auto-detects song.mp3 / .ogg / .wav / .m4a) ---
(function initAmbientAudio() {
  const TARGET_VOLUME = 0.35;
  const EXTENSIONS = ['mp3', 'ogg', 'wav', 'm4a'];
  let audio = null;
  let started = false;

  // Probe for whichever "song.*" file exists in the repo
  (async () => {
    for (const ext of EXTENSIONS) {
      const url = `./song.${ext}`;
      try {
        const res = await fetch(url, { method: 'HEAD' });
        if (res.ok) {
          audio = new Audio(url);
          audio.loop = true;
          audio.volume = 0;
          break;
        }
      } catch (_) {}
    }
  })();

  function unlockAndFadeIn() {
    if (started || !audio) return;
    started = true;

    audio.play().then(() => {
      // Smooth 2.5-second fade-in so it feels atmospheric rather than jarring
      const step = TARGET_VOLUME / 25;
      const fade = setInterval(() => {
        if (audio.volume + step >= TARGET_VOLUME) {
          audio.volume = TARGET_VOLUME;
          clearInterval(fade);
        } else {
          audio.volume += step;
        }
      }, 100);

      window.removeEventListener('pointerdown', unlockAndFadeIn);
      window.removeEventListener('touchstart', unlockAndFadeIn);
    }).catch(() => {
      started = false;
    });
  }

  window.addEventListener('pointerdown', unlockAndFadeIn, { passive: true });
  window.addEventListener('touchstart', unlockAndFadeIn, { passive: true });
})();

