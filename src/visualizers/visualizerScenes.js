/**
 * Catálogo oficial de 15 visualizaciones musicales de Schizoid Radio
 * para el recuadro "ON AIR · EN LÍNEA" y el modo pantalla completa.
 * - Coordenadas isótropas `isoUv()` normalizadas por `min(u_res.x, u_res.y)`:
 *   1 unidad en X === 1 unidad física en Y en CUALQUIER pantalla (móvil vertical 9:20,
 *   móvil horizontal 20:9, tarjeta 4:3, tablet 3:4 y escritorio 16:9), eliminando
 *   por completo cualquier estiramiento o recorte y adaptándose al alto y ancho real.
 */
export const VISUAL_MODES = [
  { id: 'light-tunnel', label: 'Light Tunnel', engine: 'webgl' },
  { id: 'gradient-waves', label: 'Gradient Waves', engine: 'webgl' },
  { id: 'molten-metal', label: 'Molten Metal', engine: 'webgl' },
  { id: 'sliced-waves', label: 'Sliced Waves', engine: 'webgl' },
  { id: 'web-threads', label: 'Web Threads', engine: 'webgl' },
  { id: 'topography', label: 'Topography', engine: 'webgl' },
  { id: 'plasma-wave', label: 'Plasma Wave', engine: 'webgl' },
  { id: 'soft-aurora', label: 'Soft Aurora', engine: 'webgl' },
  { id: 'light-pillar', label: 'Light Pillar', engine: 'webgl' },
  { id: 'lightning', label: 'Lightning', engine: 'webgl' },
  { id: 'balatro', label: 'Balatro', engine: 'webgl' },
  { id: 'crystalized-ball', label: 'Crystalized Ball', engine: 'webgl' },
  { id: 'aero-shards', label: 'Aero Shards', engine: 'webgl' },
  { id: 'ghost-fibers', label: 'Ghost Fibers', engine: 'webgl' },
  { id: 'plasma', label: 'Plasma Orbital', engine: '2d' },
];

export const VERTEX_SHADER_SOURCE = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const GLSL_HEADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif

  varying vec2 v_uv;
  uniform float u_time;
  uniform float u_audioTime;
  uniform vec2 u_res;
  uniform vec2 u_mouse;
  uniform float u_mouseActive;
  uniform float u_click;
  uniform float u_bass;
  uniform float u_mids;
  uniform float u_highs;
  uniform float u_punch;
  uniform float u_spark;
  uniform float u_energy;
  uniform sampler2D u_audioTex;

  const float PI = 3.14159265359;
  const float TAU = 6.28318530718;

  // Coordenadas 100% isótropas (1:1 en píxeles reales):
  // El lado más corto de la pantalla mide [-1, +1] y el lado más largo mide [-span, +span].
  vec2 isoUv() {
    float minDim = max(1.0, min(u_res.x, u_res.y));
    return (gl_FragCoord.xy - 0.5 * u_res) / (0.5 * minDim);
  }

  vec2 spanVec() {
    float minDim = max(1.0, min(u_res.x, u_res.y));
    return u_res / minDim;
  }

  vec2 mouseIso() {
    float minDim = max(1.0, min(u_res.x, u_res.y));
    vec2 m = mix(vec2(0.5, 0.5), u_mouse, u_mouseActive);
    return (m * u_res - 0.5 * u_res) / (0.5 * minDim);
  }

  float sampleSpec(float x) {
    return texture2D(u_audioTex, vec2(clamp(x, 0.01, 0.99), 0.25)).r;
  }

  float sampleWave(float x) {
    return texture2D(u_audioTex, vec2(clamp(x, 0.01, 0.99), 0.75)).r * 2.0 - 1.0;
  }

  mat2 rot(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = m * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  vec3 schizoidRamp(float t, float trebleGlow) {
    vec3 obsidian = vec3(0.02, 0.012, 0.035);
    vec3 deepPurple = vec3(0.26, 0.04, 0.40);
    vec3 violet = vec3(0.62, 0.18, 0.86);
    vec3 crimson = vec3(0.90, 0.04, 0.16);
    vec3 hotRed = vec3(1.0, 0.24, 0.36);
    vec3 iceSpark = vec3(0.88, 0.98, 1.0);

    float k = clamp(t, 0.0, 1.0);
    vec3 c = mix(obsidian, deepPurple, smoothstep(0.0, 0.32, k));
    c = mix(c, violet, smoothstep(0.26, 0.58, k));
    c = mix(c, crimson, smoothstep(0.50, 0.80, k));
    c = mix(c, hotRed, smoothstep(0.76, 0.96, k));
    c = mix(c, iceSpark, clamp(trebleGlow, 0.0, 1.0) * smoothstep(0.72, 1.0, k));
    return c;
  }
`;

const SHADER_BODIES = {
  /* 1. Light Tunnel (reactbits.dev/backgrounds/light-tunnel) */
  'light-tunnel': `
    void main() {
      vec2 uv = isoUv();
      vec2 span = spanVec();
      float maxReach = length(span);
      vec2 mp = mouseIso() * 0.35;
      vec2 p = uv - mp * 0.5;

      float r = length(p);
      float ang = atan(p.y, p.x);

      float z = 1.25 / max(r, 0.028);
      p += mp * (0.12 * clamp(z * 0.18, 0.0, 1.2));
      ang = atan(p.y, p.x) + sin(z * 0.16 - u_audioTime * 0.7) * (0.18 + u_mids * 0.28);

      float specCoord = abs(ang) / PI;
      float specVal = sampleSpec(specCoord);

      float travel = z - u_audioTime * (3.6 + u_bass * 3.8) - u_punch * 1.4;

      float fiberA = pow(0.5 + 0.5 * sin(ang * 20.0 + sin(travel * 0.45) * 1.6), 7.0);
      float fiberB = pow(0.5 + 0.5 * cos(ang * 34.0 - travel * 0.7), 11.0);
      float pulseStream = smoothstep(0.25, 0.98, sin(travel * 0.9 + ang * 3.0) * 0.5 + 0.5);

      float shockRing = exp(-abs(fract(travel * 0.14) - 0.5) * (14.0 - u_punch * 6.0));
      float bassSurge = shockRing * (0.35 + u_bass * 0.95 + u_punch * 1.25 + u_click * 0.9);

      // Se adapta al alto y ancho total de pantallas verticales u horizontales
      float depthFade = smoothstep(0.03, 0.30, r) * exp(-r / (1.55 + maxReach * 0.45));
      float intensity =
        (fiberA * (0.45 + specVal * 1.2) + fiberB * (0.3 + u_highs * 1.45 + u_spark * 1.2)) *
        (0.45 + pulseStream * 0.95) +
        bassSurge * 0.75;

      intensity *= depthFade;

      vec3 col = schizoidRamp(intensity * 0.85 + u_bass * 0.15, u_highs * 0.75 + u_spark * 0.6);
      col += vec3(0.45, 0.95, 0.90) * fiberB * pulseStream * depthFade * (u_highs * 0.65 + u_spark * 0.85);
      col += vec3(0.95, 0.08, 0.24) * exp(-r * 4.5) * (0.18 + u_bass * 0.55 + u_punch * 0.6);

      float grain = (hash21(gl_FragCoord.xy + u_time * 37.0) - 0.5) * 0.032;
      gl_FragColor = vec4(max(vec3(0.0), col + grain), 1.0);
    }
  `,

  /* 2. Gradient Waves (reactbits.dev/backgrounds/gradient-waves) */
  'gradient-waves': `
    void main() {
      vec2 p = isoUv();
      vec2 span = spanVec();
      vec2 mp = mouseIso();

      // Coordenadas normalizadas al borde real para muestreo de espectro/horizonte,
      // pero frecuencia y amplitud de onda en espacio isótropo (cero estiramiento vertical)
      float xScreen = clamp((p.x / max(span.x, 0.001)) * 0.5 + 0.5, 0.0, 1.0);
      float yScreen = clamp((p.y / max(span.y, 0.001)) * 0.5 + 0.5, 0.0, 1.0);

      vec3 sky = mix(vec3(0.02, 0.01, 0.04), vec3(0.24, 0.03, 0.34), smoothstep(1.0, 0.12, yScreen));
      sky += vec3(0.75, 0.04, 0.18) * exp(-abs(yScreen - 0.56) * 5.0) * (0.25 + u_bass * 0.65 + u_punch * 0.45);

      vec3 col = sky;
      float waveSample = sampleWave(xScreen);
      float specHere = sampleSpec(xScreen);

      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float layerNorm = fi / 4.0;
        // Distribuimos las 5 olas ocupando proporcionalmente todo el alto disponible (span.y)
        float baseH = (-0.56 + layerNorm * 0.96) * span.y;
        float amp = (0.09 + u_bass * 0.22 + u_punch * 0.12) * (1.12 - layerNorm * 0.42);
        float freq = 1.45 + fi * 0.62;
        float spd = u_audioTime * (0.85 + fi * 0.24) * (mod(fi, 2.0) == 0.0 ? 1.0 : -0.85);

        float rippleHigh = sin(p.x * (9.5 + fi * 3.2) - u_time * 4.5) * (0.015 + u_highs * 0.052 + u_spark * 0.038);
        float yWave =
          baseH +
          sin(p.x * freq + spd + fi * 1.3) * amp +
          cos(p.x * (freq * 1.7) - spd * 0.7) * (amp * 0.45 * (0.5 + u_mids)) +
          waveSample * (0.06 + u_mids * 0.11) +
          rippleHigh;

        float dy = p.y - yWave;
        float body = smoothstep(0.04, -0.36 * span.y, dy);
        float crest = exp(-abs(dy) * (22.0 - u_highs * 7.0));

        vec3 satinA = mix(vec3(0.18, 0.02, 0.30), vec3(0.86, 0.04, 0.19), layerNorm);
        vec3 satinB = mix(vec3(0.55, 0.14, 0.80), vec3(1.0, 0.28, 0.42), 0.5 + 0.5 * sin(p.x * 1.7 + fi));
        vec3 layerCol = mix(satinA, satinB, smoothstep(-0.42 * span.y, 0.0, dy) * (0.6 + specHere * 0.5));

        col = mix(col, layerCol * (0.45 + 0.55 * (1.0 - layerNorm * 0.35)), body * 0.84);
        col += mix(vec3(1.0, 0.25, 0.42), vec3(0.75, 0.98, 0.96), u_highs) *
               crest * (0.28 + u_highs * 0.85 + u_spark * 0.75);
      }

      float cursorGlow = exp(-length(p - mp) * 1.6) * (0.2 + u_energy * 0.35 + u_click * 0.45);
      col += vec3(0.95, 0.2, 0.45) * cursorGlow;

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 3. Molten Metal (reactbits.dev/backgrounds/molten-metal) */
  'molten-metal': `
    void main() {
      vec2 rawP = isoUv();
      vec2 p = rawP * (1.28 - u_bass * 0.20);
      vec2 mp = mouseIso();

      float cursorDist = length(rawP - mp);
      float cursorHeat = exp(-cursorDist * 1.9) * (0.45 + u_click * 0.85);

      float t = u_audioTime * 0.65;
      vec2 swirlP = rot(sin(t * 0.35) * 0.3 + cursorHeat * 0.6) * p;

      vec2 q = vec2(
        fbm(swirlP + vec2(0.0, t * 0.7)),
        fbm(swirlP + vec2(5.2, -t * 0.55))
      );

      vec2 r = vec2(
        fbm(swirlP + (2.4 + u_bass * 1.6) * q + vec2(1.7, 9.2) + t * 0.45),
        fbm(swirlP + (2.4 + u_mids * 1.4) * q + vec2(8.3, 2.8) - t * 0.38)
      );

      float f = fbm(swirlP + (2.8 + u_punch * 1.5) * r);
      float caustic = 1.0 - abs(f * 2.0 - 1.0);
      float sharpCore = pow(clamp(caustic, 0.0, 1.0), 5.5 - u_highs * 2.6);
      float moltenBody = pow(clamp(caustic, 0.0, 1.0), 2.1);

      float specMod = sampleSpec(clamp(length(q) * 0.75, 0.02, 0.98));
      float heat = moltenBody * (0.62 + u_bass * 0.65 + u_punch * 0.55 + cursorHeat * 0.55) + specMod * 0.25;

      vec3 col = vec3(0.018, 0.01, 0.028);
      col = mix(col, vec3(0.24, 0.04, 0.36), smoothstep(0.15, 0.55, heat));
      col = mix(col, vec3(0.88, 0.04, 0.16), smoothstep(0.42, 0.82, heat));
      col = mix(col, vec3(1.0, 0.36, 0.22), smoothstep(0.75, 1.02, heat));

      float whiteHot = sharpCore * (0.45 + u_highs * 1.25 + u_spark * 1.15 + u_punch * 0.45);
      col += vec3(1.0, 0.88, 0.92) * whiteHot * 0.85;

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 4. Sliced Waves (reactbits.dev/backgrounds/sliced-waves) */
  'sliced-waves': `
    void main() {
      vec2 p = isoUv();
      vec2 span = spanVec();
      vec2 mp = mouseIso();

      // Cantidad de rebanadas proporcional al ancho físico real (ej. 18 en móvil vertical, 32 en 16:9)
      float slices = max(14.0, floor(18.0 * span.x + 0.5));
      float xNorm = clamp((p.x / max(span.x, 0.001)) * 0.5 + 0.5, 0.0, 0.9999);
      float sliceIdx = floor(xNorm * slices);
      float sliceLocal = fract(xNorm * slices);
      float sliceSpecCoord = (sliceIdx + 0.5) / slices;
      float sliceX = ((sliceIdx + 0.5) / slices - 0.5) * 2.0 * span.x;

      float barMask = smoothstep(0.05, 0.17, sliceLocal) * smoothstep(0.95, 0.83, sliceLocal);

      float bandEnergy = sampleSpec(sliceSpecCoord);
      float waveVal = sampleWave(sliceSpecCoord);

      float focusDist = abs(p.x - mp.x);
      float sharpness = mix(5.5, 15.0, exp(-focusDist * 1.4) * 0.65 + u_highs * 0.35);
      float yScale = min(1.55, 0.78 + 0.32 * span.y);

      vec3 col = vec3(0.016, 0.01, 0.028);

      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float offset = (fi - 1.0) * 0.36 * yScale;
        float waveCenter =
          offset +
          sin(sliceX * (1.55 + fi * 0.65) - u_audioTime * (1.7 + fi * 0.45) + fi) *
            (0.20 + u_bass * 0.30 + u_punch * 0.16) * yScale +
          waveVal * (0.12 + u_mids * 0.16) * yScale;

        float halfHeight = (0.07 + bandEnergy * (0.34 + u_bass * 0.22) * (1.0 - fi * 0.2)) * yScale;
        float d = abs(p.y - waveCenter) - halfHeight;

        float body = smoothstep(0.11, -0.04, d);
        float edge = exp(-abs(d) * sharpness);

        vec3 ribbonCol = fi == 0.0
          ? vec3(0.92, 0.04, 0.18)
          : (fi == 1.0 ? vec3(0.58, 0.14, 0.84) : vec3(0.12, 0.84, 0.72));

        col += ribbonCol * body * barMask * (0.38 + bandEnergy * 0.75);
        col += mix(ribbonCol, vec3(1.0), 0.55) * edge * barMask * (0.32 + u_highs * 0.9 + u_spark * 0.8);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 5. Web Threads (reactbits.dev/backgrounds/web-threads) */
  'web-threads': `
    void main() {
      vec2 p = isoUv();
      vec2 span = spanVec();
      vec2 mp = mouseIso();

      // Anclaje exacto en los bordes izquierdo y derecho reales de cada pantalla
      float xUnit = clamp(p.x / max(span.x, 0.001), -1.0, 1.0);
      float xNorm = xUnit * 0.5 + 0.5;
      float pinch = pow(max(0.0, cos(xUnit * PI * 0.5)), 0.72);
      float yReach = min(1.55, 0.76 + 0.30 * span.y);

      float waveSample = sampleWave(xNorm);
      vec3 col = vec3(0.015, 0.01, 0.026);

      for (int i = 0; i < 14; i++) {
        float fi = float(i);
        float norm = fi / 13.0;
        float spread = (norm - 0.5) * (0.88 + u_bass * 0.52 + u_punch * 0.24) * yReach;

        float bandVal = sampleSpec(norm);
        float freq = 1.7 + fi * 0.32;
        float phase = u_audioTime * (1.5 + mod(fi, 3.0) * 0.45) + fi * 0.77;

        float vibration =
          sin(p.x * freq + phase) * (0.14 + u_bass * 0.20) * yReach +
          sin(p.x * (freq * 2.7) - u_time * 5.2 + fi) * (0.018 + u_highs * 0.06) +
          waveSample * (0.12 + bandVal * 0.18) * yReach;

        float cursorPull = exp(-abs(p.x - mp.x) * 2.0) * (mp.y * 0.24) * u_mouseActive;
        float threadY = (spread + vibration) * pinch + cursorPull * pinch;

        float dist = abs(p.y - threadY);
        float thickness = 72.0 - bandVal * 24.0 - u_punch * 12.0;
        float core = exp(-dist * thickness);
        float halo = exp(-dist * 13.5);

        float sparkPos = fract(u_audioTime * (0.55 + norm * 0.6) + fi * 0.19);
        float travelSpark = exp(-abs(xNorm - sparkPos) * 15.0) * (0.4 + u_highs * 1.2 + u_spark * 1.4 + u_click);

        vec3 threadCol = mix(vec3(0.56, 0.14, 0.84), vec3(0.96, 0.06, 0.22), norm);
        col += threadCol * (core * 0.78 + halo * 0.14) * (0.55 + bandVal * 0.85);
        col += vec3(0.82, 0.98, 1.0) * core * travelSpark * 0.75;
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 6. Topography (reactbits.dev/backgrounds/topography) */
  'topography': `
    void main() {
      vec2 p = isoUv();
      vec2 span = spanVec();
      vec2 mp = mouseIso();

      // Perspectiva adaptada al alto real pero con escala de terreno isótropa 1:1
      float ny = p.y / max(span.y, 0.001);
      float depth = 1.65 / max(0.28, 1.18 - ny * 0.60);
      vec2 terrainUv = vec2(
        p.x * depth * 0.98,
        depth * (1.55 + 0.35 * span.y) - u_audioTime * 0.48
      );

      float cursorLift = exp(-length(p - mp) * 1.8) * (0.28 + u_click * 0.45);
      float bassMountain = fbm(terrainUv * 0.95) * (0.65 + u_bass * 0.95 + u_punch * 0.42);
      float highDetail = noise(terrainUv * 3.8 + u_time * 0.4) * (0.08 + u_highs * 0.22);

      float radial = length(p - mp * 0.4);
      float shockRipple = sin(radial * 12.0 - u_audioTime * 5.0) * exp(-radial * 1.2) * (u_punch * 0.22 + u_click * 0.25);

      float elevation = bassMountain + highDetail + cursorLift + shockRipple;

      float contourScaled = elevation * (11.0 + u_highs * 4.0);
      float minorDist = abs(fract(contourScaled) - 0.5);
      float majorDist = abs(fract(contourScaled * 0.25) - 0.5) * 4.0;

      float minorLine = smoothstep(0.085, 0.015, minorDist);
      float majorLine = smoothstep(0.11, 0.02, majorDist);

      float fog = clamp(smoothstep(4.9, 1.15, depth), 0.14, 1.0);

      vec3 bg = mix(vec3(0.018, 0.012, 0.03), vec3(0.10, 0.02, 0.16), clamp(elevation * 0.5, 0.0, 1.0));
      vec3 minorCol = mix(vec3(0.52, 0.14, 0.78), vec3(0.92, 0.05, 0.20), clamp(elevation * 0.75, 0.0, 1.0));
      vec3 majorCol = mix(vec3(1.0, 0.24, 0.38), vec3(0.45, 0.96, 0.88), u_highs * 0.65 + u_spark * 0.5);

      vec3 col = bg;
      col += minorCol * minorLine * fog * (0.42 + u_mids * 0.55);
      col += majorCol * majorLine * fog * (0.65 + u_highs * 0.75 + u_punch * 0.55);

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 7. Plasma Wave (reactbits.dev/backgrounds/plasma-wave) */
  'plasma-wave': `
    void main() {
      vec2 rawP = isoUv();
      vec2 span = spanVec();
      // En pantallas móviles muy verticales inclinamos ligeramente más la diagonal para aprovechar toda la altura
      float tiltAngle = span.y > 1.25 ? -0.58 : -0.24;
      vec2 p = rot(tiltAngle) * rawP;
      vec2 mp = mouseIso();

      float xNorm = clamp((rawP.x / max(span.x, 0.001)) * 0.5 + 0.5, 0.0, 1.0);
      float waveS = sampleWave(xNorm);
      float t1 = u_audioTime * 1.45;
      float t2 = -u_audioTime * 1.75;

      float curl1 =
        sin(p.x * 1.95 + t1) * (0.28 + u_bass * 0.36 + u_punch * 0.16) +
        cos(p.x * 4.0 - t1 * 0.6 + p.y * 1.3) * 0.12 +
        waveS * (0.08 + u_bass * 0.12);
      float d1 = abs(p.y - curl1 + 0.09);
      float core1 = exp(-d1 * (21.0 - u_bass * 7.5));
      float glow1 = exp(-d1 * 3.8);

      float curl2 =
        sin(p.x * 3.1 + t2 + 1.4) * (0.24 + u_highs * 0.30) +
        sin(p.x * 7.2 + u_time * 4.2) * (0.04 + u_highs * 0.09 + u_spark * 0.07) -
        waveS * (0.09 + u_highs * 0.12);
      float d2 = abs(p.y - curl2 - 0.09);
      float core2 = exp(-d2 * (28.0 - u_highs * 9.5));
      float glow2 = exp(-d2 * 4.8);

      vec3 col = vec3(0.018, 0.01, 0.032);
      col += vec3(0.88, 0.04, 0.18) * glow1 * (0.45 + u_bass * 0.75 + u_punch * 0.55);
      col += vec3(1.0, 0.75, 0.82) * pow(core1, 1.5) * (0.55 + u_bass * 0.85);

      col += vec3(0.56, 0.14, 0.88) * glow2 * (0.45 + u_mids * 0.55 + u_highs * 0.65);
      col += vec3(0.85, 0.98, 1.0) * pow(core2, 1.4) * (0.48 + u_highs * 1.1 + u_spark * 0.95);

      col += vec3(1.0, 0.35, 0.55) * (core1 * core2) * (1.2 + u_punch + u_spark);
      col += vec3(0.7, 0.2, 0.9) * exp(-length(rawP - mp) * 2.0) * 0.22 * u_mouseActive;

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 8. Soft Aurora (reactbits.dev/backgrounds/soft-aurora) */
  'soft-aurora': `
    void main() {
      vec2 p = isoUv();
      vec2 span = spanVec();
      vec2 mp = mouseIso();

      float xNorm = clamp((p.x / max(span.x, 0.001)) * 0.5 + 0.5, 0.0, 1.0);
      float ny = p.y / max(span.y, 0.001); // -1..+1 de abajo hacia arriba en cualquier pantalla

      vec3 col = vec3(0.015, 0.01, 0.028);
      float spec = sampleSpec(xNorm);

      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        float speed = u_audioTime * (0.35 + fi * 0.14);
        // Frecuencia horizontal isótropa para que los rayos boreales nunca se achaten ni estiren
        float xShift = p.x * (0.95 + fi * 0.28) + fi * 1.9;

        float curtainBase =
          -0.28 + fi * 0.12 +
          (fbm(vec2(xShift * 0.85 + speed, fi * 3.1)) - 0.5) * (0.52 + u_bass * 0.48 + u_punch * 0.24) +
          (mp.y / max(span.y, 1.0)) * 0.20 * u_mouseActive;

        float dy = ny - curtainBase;
        float verticalMask = smoothstep(-0.20, 0.06, dy) * exp(-max(0.0, dy) * (2.35 - u_bass * 0.85));

        float rays = fbm(vec2(p.x * (5.2 + fi * 1.6) - speed * 0.6, p.y * 1.1 + u_time * 0.25));
        rays = pow(clamp(rays * 1.35, 0.0, 1.0), 2.2 - u_highs * 0.9);

        vec3 baseTint = mix(vec3(0.45, 0.08, 0.68), vec3(0.92, 0.05, 0.22), 0.5 + 0.5 * sin(p.x * 1.5 + fi + u_time * 0.3));
        vec3 topShimmer = mix(vec3(0.75, 0.25, 0.95), vec3(0.18, 0.95, 0.80), clamp(u_highs * 0.9 + u_spark * 0.6, 0.0, 1.0));
        vec3 auroraCol = mix(baseTint, topShimmer, clamp(dy * 1.25, 0.0, 1.0));

        col += auroraCol * verticalMask * (0.35 + rays * (0.75 + spec * 0.7 + u_highs * 0.65));
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 9. Light Pillar (reactbits.dev/backgrounds/light-pillar) */
  'light-pillar': `
    void main() {
      vec2 p = isoUv();
      vec2 span = spanVec();
      vec2 mp = mouseIso();

      float yNorm = clamp((p.y / max(span.y, 0.001)) * 0.5 + 0.5, 0.0, 1.0);
      float lean = (mp.x / max(span.x, 1.0)) * 0.28 * (0.5 + 0.5 * yNorm) * u_mouseActive;
      float x = p.x - lean;

      float specY = sampleSpec(yNorm);
      float waveY = sampleWave(yNorm);

      // En coordenadas isótropas p.x siempre tiene al menos [-1, +1] de ancho incluso en móvil vertical
      float pillarWidth = 0.16 + u_bass * 0.20 + u_punch * 0.13 + u_click * 0.09;
      float coreBeam = exp(-abs(x) / max(0.03, pillarWidth * 0.36));
      float outerHalo = exp(-abs(x) / max(0.08, pillarWidth * 1.65));

      float twistSpeed = u_audioTime * 3.4;
      float strands = 0.0;
      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        float helixX = sin(p.y * (3.6 + fi * 0.95) - twistSpeed + fi * 1.57) * (pillarWidth * (0.52 + 0.18 * fi)) + waveY * 0.05;
        strands += exp(-abs(x - helixX) * (34.0 - u_highs * 11.0));
      }

      float surgeRings = pow(0.5 + 0.5 * sin(p.y * 7.5 - u_audioTime * 6.0), 4.0) * (0.3 + u_punch * 0.9 + specY * 0.6);

      vec3 bottomCol = vec3(0.95, 0.04, 0.18);
      vec3 topCol = vec3(0.56, 0.14, 0.88);
      vec3 grad = mix(bottomCol, topCol, yNorm);

      vec3 col = vec3(0.015, 0.01, 0.026);
      col += grad * outerHalo * (0.42 + u_bass * 0.65);
      col += mix(grad, vec3(1.0, 0.6, 0.72), 0.5) * coreBeam * (0.65 + u_punch * 0.65 + surgeRings * 0.4);
      col += mix(vec3(1.0, 0.35, 0.52), vec3(0.82, 0.98, 1.0), u_highs) *
             strands * (0.28 + u_highs * 0.75 + u_spark * 0.75);

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 10. Lightning (reactbits.dev/backgrounds/lightning) */
  'lightning': `
    void main() {
      vec2 p = isoUv();
      vec2 span = spanVec();
      vec2 mp = mouseIso();

      float yNorm = clamp((p.y / max(span.y, 0.001)) * 0.5 + 0.5, 0.0, 1.0);

      float cloud = fbm(p * 1.25 + vec2(0.0, u_time * 0.18));
      vec3 col = vec3(0.016, 0.01, 0.03) +
                 vec3(0.26, 0.04, 0.38) * cloud * (0.35 + u_bass * 0.65) +
                 vec3(0.85, 0.08, 0.24) * cloud * (u_punch * 0.55 + u_click * 0.45);

      float targetX = clamp(mp.x, -0.75 * span.x, 0.75 * span.x) * 0.55 * u_mouseActive;

      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        float seed = fi * 13.7;
        float tBolt = u_time * (3.2 + fi * 1.1) + u_punch * 2.2;

        // Desplazamiento eléctrico isótropo contenido dentro del ancho real
        float jagLow = (fbm(vec2(p.y * 2.6 + seed, tBolt * 0.85)) - 0.5) * (0.48 + u_bass * 0.36);
        float jagHigh = (fbm(vec2(p.y * 11.5 - seed, tBolt * 2.6)) - 0.5) * (0.12 + u_highs * 0.28 + u_spark * 0.22);

        float branchSpread = (fi == 0.0) ? 0.0 : (fi - 2.0) * 0.28 * min(1.4, span.x) * (1.0 - yNorm);
        float boltX = mix(0.0, targetX, 1.0 - yNorm) + branchSpread + jagLow + jagHigh;

        float d = abs(p.x - boltX);
        float isMain = (fi == 0.0) ? 1.0 : 0.0;
        float gain = (fi == 0.0)
          ? (0.65 + u_bass * 0.75 + u_punch * 0.95)
          : (0.22 + u_highs * 0.95 + u_spark * 1.1);

        float core = exp(-d * (isMain > 0.5 ? 56.0 : 92.0));
        float glow = exp(-d * (isMain > 0.5 ? 8.8 : 17.5));

        vec3 boltTint = (fi == 0.0)
          ? vec3(1.0, 0.14, 0.32)
          : mix(vec3(0.66, 0.22, 0.98), vec3(0.55, 0.98, 0.95), u_highs);

        col += boltTint * glow * gain * 0.55;
        col += vec3(1.0, 0.95, 0.98) * core * gain * 0.95;
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 11. Balatro (reactbits.dev/backgrounds/balatro) */
  'balatro': `
    void main() {
      // Píxeles cuadrados 1:1 exactos en móvil vertical, horizontal y escritorio
      float pixelGrid = 115.0;
      vec2 rawIso = isoUv();
      vec2 pixUv = floor(rawIso * pixelGrid) / pixelGrid;
      vec2 mp = mouseIso() * 0.4;
      vec2 uv = pixUv - mp * 0.35;

      float len = length(uv);
      float angle = atan(uv.y, uv.x);

      float spinAmount = (1.6 + u_bass * 1.8 + u_punch * 1.1 + u_click * 1.4) * exp(-len * 0.95);
      angle += spinAmount - u_audioTime * 0.55;
      vec2 p = vec2(cos(angle), sin(angle)) * len * (2.05 - u_bass * 0.32);

      float speed = u_audioTime * 1.15;
      for (int i = 1; i <= 5; i++) {
        float fi = float(i);
        p.x += (0.36 / fi) * sin(fi * 2.4 * p.y + speed + u_mids * 1.6);
        p.y += (0.36 / fi) * cos(fi * 2.4 * p.x + speed * 0.9 - u_highs * 1.8);
      }

      float paintA = 0.5 + 0.5 * sin(p.x * 2.2 + p.y * 1.8);
      float paintB = 0.5 + 0.5 * cos(p.x * 3.1 - p.y * 2.7 + u_highs * 2.0);
      float band1 = smoothstep(0.36, 0.44, paintA);
      float band2 = smoothstep(0.58, 0.66, paintB);
      float rim = exp(-abs(paintA - 0.4) * (26.0 - u_spark * 10.0));

      vec3 cBlack = vec3(0.03, 0.018, 0.055);
      vec3 cPurple = vec3(0.32, 0.06, 0.52);
      vec3 cRed = vec3(0.90, 0.05, 0.19);
      vec3 cAccent = mix(vec3(1.0, 0.32, 0.44), vec3(0.22, 0.95, 0.82), u_highs * 0.7);

      vec3 col = mix(cBlack, cPurple, band1);
      col = mix(col, cRed, band2 * (0.72 + u_bass * 0.28));
      col += cAccent * rim * (0.32 + u_highs * 0.85 + u_spark * 0.85);

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 12. Crystalized Ball (reactbits.dev/animations/crystalized-ball) */
  'crystalized-ball': `
    void main() {
      vec2 p = isoUv();
      vec2 mp = mouseIso() * 0.28;
      vec2 q = p - clamp(mp * 0.22, vec2(-0.18), vec2(0.18));

      // Esfera 100% circular y siempre contenida dentro del eje menor (R <= 0.78 < 1.0)
      float R = 0.60 + u_bass * 0.11 + u_punch * 0.07;
      float r = length(q);
      float ang = atan(q.y, q.x);
      float specRim = sampleSpec(abs(ang) / PI);

      // Nebulosa ambiental exterior que rellena suavemente el resto del alto/ancho de la pantalla
      float nebula = fbm(p * 1.3 - vec2(0.0, u_audioTime * 0.25));
      vec3 col = vec3(0.015, 0.01, 0.028) +
                 vec3(0.22, 0.04, 0.34) * nebula * exp(-r * 0.55) * (0.35 + u_bass * 0.45);

      float crackle = (fbm(vec2(ang * 5.0, u_time * 3.8)) - 0.5) * (0.04 + u_highs * 0.09 + specRim * 0.06);
      float rimDist = abs(r - (R + crackle));
      col += vec3(0.62, 0.16, 0.92) * exp(-abs(r - R) * 6.0) * (0.42 + u_bass * 0.6);
      col += mix(vec3(1.0, 0.18, 0.36), vec3(0.75, 0.98, 1.0), u_highs) *
             exp(-rimDist * 55.0) * (0.55 + u_highs * 1.1 + u_spark * 1.1);

      if (r < R) {
        float z = sqrt(max(0.0, R * R - r * r));
        vec3 normal = normalize(vec3(q.x, q.y, z));
        float fresnel = pow(1.0 - max(0.0, normal.z), 2.8);

        vec2 refractUv = normal.xy * (1.35 - normal.z * 0.45);
        refractUv = rot(u_audioTime * 0.55) * refractUv;
        float innerPlasma = fbm(refractUv * 3.2 + vec2(u_audioTime * 0.7, -u_audioTime * 0.5));
        float filament = pow(1.0 - abs(innerPlasma * 2.0 - 1.0), 4.0);

        vec3 innerCol = schizoidRamp(innerPlasma * 0.8 + u_bass * 0.3, u_highs);
        innerCol += vec3(1.0, 0.55, 0.7) * filament * (0.45 + u_mids * 0.7 + u_punch * 0.6);

        vec3 dustCol = vec3(0.0);
        for (int i = 0; i < 14; i++) {
          float fi = float(i);
          float a = fi * 2.399 + u_audioTime * (0.6 + mod(fi, 3.0) * 0.35);
          float rad = (0.16 + 0.72 * fract(fi * 0.317)) * R * 0.85;
          vec2 dPos = vec2(cos(a), sin(a * 1.15)) * rad;
          float d = length(q - dPos);
          float twinkle = 0.5 + 0.5 * sin(u_time * 6.0 + fi * 3.1);
          dustCol += mix(vec3(1.0, 0.3, 0.48), vec3(0.75, 1.0, 0.96), mod(fi, 2.0)) *
                     exp(-d * 48.0) * twinkle * (0.35 + u_highs * 1.15 + u_spark * 0.9);
        }

        vec3 lightDir = normalize(vec3(mp.x - 0.35, mp.y + 0.45, 0.8));
        float specHighlight = pow(max(0.0, dot(normal, lightDir)), 28.0);

        col = innerCol * 0.88 + dustCol;
        col += mix(vec3(0.85, 0.15, 0.95), vec3(0.5, 0.98, 0.92), u_highs) * fresnel * (0.85 + u_highs * 0.6);
        col += vec3(1.0) * specHighlight * 0.75;
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 13. Aero Shards (reactbits.dev/backgrounds/aero-shards) */
  'aero-shards': `
    void main() {
      vec2 p = isoUv();
      vec2 span = spanVec();
      vec2 mp = mouseIso();

      // Retícula técnica cuadrada 1:1 en cualquier orientación
      vec2 grid = abs(fract(p * 2.8) - 0.5);
      float reticle = smoothstep(0.024, 0.005, min(grid.x, grid.y)) * 0.075;
      vec3 col = vec3(0.016, 0.012, 0.03) + vec3(0.45, 0.15, 0.68) * reticle;

      vec2 rp = rot(-0.52) * (p - mp * 0.12 * u_mouseActive);
      float fieldSpread = max(1.0, max(span.x, span.y) * 0.72);

      for (int i = 0; i < 7; i++) {
        float fi = float(i);
        float depth = 0.55 + fi * 0.20;
        float speed = u_audioTime * (0.65 + fi * 0.20);
        float band = sampleSpec(fi / 6.5);

        float shardCenter =
          (fi - 3.0) * 0.28 * fieldSpread +
          sin(rp.x * (1.3 + fi * 0.28) + speed + fi * 1.2) * (0.13 + u_bass * 0.18 + u_punch * 0.09);

        float xCut = fract(rp.x * (0.58 + fi * 0.11) + speed * 0.35 + fi * 0.37);
        float shardLenMask = smoothstep(0.04, 0.18, xCut) * smoothstep(0.96, 0.72, xCut);

        float halfW = (0.05 + band * 0.09 + u_bass * 0.04) / depth;
        float d = abs(rp.y - shardCenter) - halfW;

        float glassBody = smoothstep(0.015, -0.015, d) * shardLenMask;
        float bevelEdge = exp(-abs(d) * (88.0 - u_highs * 24.0)) * shardLenMask;

        vec3 glassTint = mix(vec3(0.38, 0.08, 0.62), vec3(0.88, 0.05, 0.20), fi / 6.0);
        col = mix(col, col * 1.15 + glassTint * (0.38 + band * 0.55), glassBody * 0.65);
        col += mix(vec3(1.0, 0.38, 0.52), vec3(0.75, 0.99, 0.96), u_highs) *
               bevelEdge * (0.45 + u_highs * 1.15 + u_spark * 1.0);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,

  /* 14. Ghost Fibers (reactbits.dev/backgrounds/ghost-fibers) */
  'ghost-fibers': `
    void main() {
      vec2 rawP = isoUv();
      vec2 span = spanVec();
      vec2 uv = rawP * 0.62;
      vec2 mp = mouseIso() * 0.25;
      float t = u_audioTime * 0.68;

      vec3 col = vec3(0.018, 0.012, 0.03);
      vec3 darkPurple = vec3(0.34, 0.06, 0.52);
      vec3 deepViolet = vec3(0.62, 0.16, 0.86);
      vec3 crimsonRed = vec3(0.92, 0.04, 0.18);
      vec3 hotRed     = vec3(1.00, 0.24, 0.38);

      float xNorm = clamp((rawP.x / max(span.x, 0.001)) * 0.5 + 0.5, 0.0, 1.0);
      float waveS = sampleWave(xNorm);
      float spreadStep = 0.14 * min(1.6, 0.80 + 0.35 * span.y);

      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float depth = 0.5 + fi * 0.22;
        float speed = t * (0.85 + fi * 0.2);

        float angle = -0.25 + fi * 0.36 + sin(speed * 0.55 + fi) * (0.18 + u_mids * 0.16);
        vec2 p = rot(angle) * (uv - mp * 0.25 * u_mouseActive);

        float bandVal = sampleSpec(fi / 4.5);
        float amp = 0.18 + u_bass * 0.22 + u_punch * 0.12;
        float wave =
          sin(p.x * (2.5 + fi * 0.58) + speed * 1.4 + fi * 1.7) * amp +
          cos(p.x * (4.6 - fi * 0.35) - speed * 0.9 + p.y * 1.6) * (0.07 + u_mids * 0.08) +
          waveS * (0.08 + bandVal * 0.1);

        float dist = abs(p.y - wave + (fi - 2.0) * spreadStep);
        float core = exp(-dist * (34.0 - u_bass * 8.0 - fi * 3.0));
        float ribbon = exp(-dist * (7.2 - fi * 0.8));

        float micro = 0.5 + 0.5 * sin((p.y - wave) * 74.0 + p.x * 9.0 - u_time * 5.5);
        float microBoost = 0.32 + u_highs * 0.85 + u_spark * 0.75;
        float fiber = (core * 0.9 + ribbon * microBoost * micro) / depth;

        float mixFactor = 0.5 + 0.5 * sin(p.x * 1.9 + speed + fi * 2.1);
        vec3 bandColor = mix(darkPurple, crimsonRed, mixFactor);
        bandColor = mix(bandColor, mix(deepViolet, hotRed, mixFactor), core);

        col += bandColor * fiber * (0.55 + bandVal * 0.75 + u_punch * 0.35);
        col += vec3(0.75, 0.98, 0.96) * core * micro * (u_highs * 0.28 + u_spark * 0.35);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function getFragmentShaderSource(modeId) {
  const body = SHADER_BODIES[modeId] || SHADER_BODIES['light-tunnel'];
  return `${GLSL_HEADER}\n${body}`;
}
