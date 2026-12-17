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
  uniform vec2 u_pulsePos;
  uniform float u_pulseTime;
  uniform float u_levitate;
  uniform float u_vortex;
  uniform float u_glow;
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
      p = rot * p * 2.02;
      amp *= 0.5;
    }
    return v;
  }

  float lumaOf(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  vec2 rotate2D(vec2 p, float angle) {
    float s = sin(angle);
    float c = cos(angle);
    return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  }

  void main() {
    vec2 center = vec2(0.5, 0.5);
    vec2 toCenter = v_uv - center;
    float radialDist = length(toCenter * vec2(1.15, 0.85));
    float depthFactor = mix(0.22, 1.35, smoothstep(0.08, 0.68, radialDist));
    vec2 breath = vec2(sin(u_time * 0.18), cos(u_time * 0.13)) * 0.002;
    vec2 camOffset = ((u_mouse - 0.5) * 0.022 * u_parallax + breath) * depthFactor;

    vec2 uv = (v_uv - 0.5) * 0.962 + 0.5 + camOffset;

    float obeliskMaskX = smoothstep(0.18, 0.08, abs(uv.x - 0.5));
    float obeliskMaskY = smoothstep(0.20, 0.28, uv.y) * smoothstep(0.75, 0.65, uv.y);
    float obeliskZone = obeliskMaskX * obeliskMaskY;

    float bob = sin(u_time * 0.85) * 0.0085 * u_levitate;
    vec2 sampleUV = uv + vec2(0.0, bob * obeliskZone);

    vec2 oculusCenter = vec2(0.5, 0.14);
    vec2 relOculus = sampleUV - oculusCenter;
    float oculusDist = length(relOculus * vec2(1.0, 1.25));
    float oculusMask = smoothstep(0.20, 0.03, oculusDist) * smoothstep(0.25, 0.15, sampleUV.y);
    float spinAngle = sin(u_time * 0.22) * 0.14 * u_vortex * oculusMask;
    sampleUV = oculusCenter + rotate2D(relOculus, spinAngle);

    float age = u_time - u_pulseTime;
    float rippleWave = 0.0;
    if (age > 0.0 && age < 4.5) {
      vec2 pDiff = (sampleUV - u_pulsePos) * vec2(0.75, 1.0);
      float pDist = length(pDiff);
      float radius = age * 0.32;
      float ring = exp(-pow((pDist - radius) * 26.0, 2.0)) * exp(-age * 0.75);
      rippleWave = ring * sin((pDist - radius) * 90.0);
      sampleUV += normalize(pDiff + 0.0001) * rippleWave * 0.006;
    }

    vec4 base = texture2D(u_tex, sampleUV);
    float luma = lumaOf(base.rgb);

    float inkMask = smoothstep(0.11, 0.27, luma);
    float greenBias = base.g - max(base.r * 0.90, base.b * 0.72);
    float tealBias  = (base.g + base.b) * 0.52 - base.r * 1.12;
    float bioMask   = clamp(max(greenBias * 3.5, tealBias * 2.6), 0.0, 1.0) * inkMask;

    float poolZone = smoothstep(0.66, 0.78, sampleUV.y) * bioMask;

    float t = u_time * 0.26 * u_vortex;
    vec2 q = vec2(fbm(sampleUV * 5.0 + vec2(t, -t * 0.4)), fbm(sampleUV * 5.0 + vec2(-t * 0.5, t * 0.6)));
    vec2 r = vec2(
      fbm(sampleUV * 5.0 + 2.2 * q + vec2(1.7, 9.2) + t * 0.3),
      fbm(sampleUV * 5.0 + 2.2 * q + vec2(8.3, 2.8) - t * 0.25)
    );
    vec2 liquidOffset = (r - 0.5) * (0.011 * bioMask + 0.006 * poolZone) * u_vortex;
    vec3 color = mix(base.rgb, texture2D(u_tex, sampleUV + liquidOffset).rgb, bioMask * 0.9);

    float beamWidth = smoothstep(0.36, 0.02, abs(v_uv.x - 0.5));
    float rayStriation = fbm(vec2((v_uv.x - 0.5) * 18.0, v_uv.y * 1.6 - u_time * 0.06));
    float centralShaft = beamWidth * smoothstep(0.38, 0.82, rayStriation) * smoothstep(0.92, 0.10, v_uv.y);

    vec3 astralTeal   = vec3(0.22, 0.86, 0.80);
    vec3 phosphorLime = vec3(0.68, 0.96, 0.28);
    vec3 deepPlum     = vec3(0.22, 0.11, 0.30);

    color += mix(astralTeal, phosphorLime, 0.35) * centralShaft * 0.16 * (0.3 + 0.7 * inkMask) * u_glow;

    vec2 underObelisk = (sampleUV - vec2(0.5, 0.71 - bob * 0.5)) * vec2(1.0, 2.6);
    float underGlow = exp(-dot(underObelisk, underObelisk) * 28.0);
    float harmonicPulse = 0.75 + 0.25 * sin(u_time * 1.7);
    color += phosphorLime * underGlow * harmonicPulse * 0.26 * inkMask * u_glow;

    float energyWave = 0.5 + 0.5 * sin(sampleUV.y * 22.0 - u_time * 1.4 + fbm(sampleUV * 4.0) * 3.0);
    color += mix(astralTeal, phosphorLime, 0.6) * bioMask * pow(energyWave, 2.2) * 0.32 * u_glow;
    color += phosphorLime * max(rippleWave, 0.0) * 0.45 * inkMask * u_glow;

    float motes = 0.0;
    for (float i = 1.0; i <= 3.0; i++) {
      vec2 grid = uv * (11.0 + i * 8.0);
      grid.y += u_time * (0.16 + i * 0.08) * u_vortex;
      grid.x += sin(u_time * 0.35 + i * 1.9 + grid.y * 0.4) * 0.28;
      vec2 id = floor(grid);
      vec2 f = fract(grid) - 0.5;
      float rnd = hash(id + i * 31.1);
      if (rnd > 0.89) {
        vec2 pos = (vec2(hash(id), hash(id + 4.7)) - 0.5) * 0.5;
        float d = length(f - pos);
        float twinkle = 0.5 + 0.5 * sin(u_time * 1.8 + rnd * 45.0);
        motes += smoothstep(0.055, 0.0, d) * twinkle * (0.4 / i);
      }
    }
    color += mix(astralTeal, phosphorLime, 0.7) * motes * u_glow;

    float grain = (hash(v_uv * 950.0 + fract(u_time * 10.0)) - 0.5) * 0.016;
    color += grain;

    float vig = smoothstep(1.2, 0.44, length((v_uv - 0.5) * vec2(1.06, 1.0)));
    color = mix(color * deepPlum * 1.5, color, mix(0.7, 1.0, vig));

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;
