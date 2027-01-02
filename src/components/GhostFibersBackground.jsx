import { useEffect, useRef } from 'react';

const VERTEX_SHADER = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

// Shader Ghost Fibers con coordenadas isótropas basadas en min(u_res.x, u_res.y)
// para evitar estiramiento en pantallas móviles verticales u horizontales.
const FRAGMENT_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif

  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_res;
  uniform float u_energy;

  void main() {
    float minDim = max(1.0, min(u_res.x, u_res.y));
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / minDim;
    vec2 span = u_res / minDim;
    float t = u_time * 0.22;

    vec3 col = vec3(0.018, 0.014, 0.028);

    vec3 darkPurple = vec3(0.32, 0.06, 0.48);
    vec3 deepViolet = vec3(0.54, 0.14, 0.72);
    vec3 crimsonRed = vec3(0.88, 0.04, 0.16);
    vec3 hotRed     = vec3(1.00, 0.18, 0.30);

    float accumGlow = 0.0;
    float spreadY = 0.16 * min(1.65, 0.78 + 0.38 * span.y);

    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float depth = 0.55 + fi * 0.26;
      float speed = t * (0.75 + fi * 0.18);

      float angle = -0.28 + fi * 0.38 + sin(speed * 0.55 + fi) * 0.18;
      float ca = cos(angle);
      float sa = sin(angle);
      vec2 p = mat2(ca, -sa, sa, ca) * uv;

      float wave =
        sin(p.x * (2.5 + fi * 0.6) + speed * 1.4 + fi * 1.7) * 0.22 +
        cos(p.x * (4.6 - fi * 0.4) - speed * 0.9 + p.y * 1.6) * 0.085;

      float dist = abs(p.y - wave + (fi - 1.5) * spreadY);

      float core = exp(-dist * (34.0 - fi * 4.5));
      float ribbon = exp(-dist * (7.2 - fi * 1.0));

      float micro = 0.55 + 0.45 * sin((p.y - wave) * 66.0 + p.x * 8.0 - speed * 2.4);
      float fiber = (core * 0.85 + ribbon * 0.32 * micro) / depth;

      float mixFactor = 0.5 + 0.5 * sin(p.x * 1.8 + speed + fi * 2.1);
      vec3 bandColor = mix(darkPurple, crimsonRed, mixFactor);
      bandColor = mix(bandColor, mix(deepViolet, hotRed, mixFactor), core);

      col += bandColor * fiber * (0.48 + u_energy * 0.28);
      accumGlow += ribbon * 0.06;
    }

    vec2 normScreen = (v_uv - 0.5) * 2.0;
    float vignette = smoothstep(1.55, 0.25, length(normScreen));
    col *= (0.44 + 0.56 * vignette);
    col += darkPurple * accumGlow * 0.18 * vignette;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Fondo animado Ghost Fibers optimizado y proporcional en cualquier relación de aspecto:
 * - Mantiene relación 1:1 exacta respecto al contenedor real (sin clamp asimétrico que estire en móvil)
 * - Compensa DPR en pantallas Retina móviles manteniendo bajo consumo (~28 FPS)
 */
export function GhostFibersBackground({ active = false }) {
  const canvasRef = useRef(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const gl =
      canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
      }) || canvas.getContext('experimental-webgl');

    let rafId = 0;
    let disposed = false;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(1, rect.width || window.innerWidth || 360);
      const cssH = Math.max(1, rect.height || window.innerHeight || 640);
      // Escala uniforme en ambos ejes para conservar proporción exacta en móvil y escritorio
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const uniformScale = 0.68 * dpr;
      const w = Math.max(64, Math.round(cssW * uniformScale));
      const h = Math.max(64, Math.round(cssH * uniformScale));

      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (gl) {
        gl.viewport(0, 0, w, h);
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.visualViewport?.addEventListener('resize', resize, { passive: true });

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas);
    }

    const cleanupResize = () => {
      window.removeEventListener('resize', resize);
      window.visualViewport?.removeEventListener('resize', resize);
      resizeObserver?.disconnect();
    };

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);

      if (vs && fs) {
        const program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);

        if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
          gl.useProgram(program);

          const buffer = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW
          );

          const posLoc = gl.getAttribLocation(program, 'a_pos');
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

          const uTime = gl.getUniformLocation(program, 'u_time');
          const uRes = gl.getUniformLocation(program, 'u_res');
          const uEnergy = gl.getUniformLocation(program, 'u_energy');

          const frameInterval = 1000 / 28;
          let lastRender = 0;
          let elapsed = 0;
          let smoothedEnergy = activeRef.current ? 1 : 0.25;

          const draw = (now) => {
            if (disposed) return;

            if (!document.hidden && now - lastRender >= frameInterval) {
              const dt = lastRender === 0 ? 0.035 : Math.min(0.1, (now - lastRender) / 1000);
              elapsed += dt;
              const targetEnergy = activeRef.current ? 1.0 : 0.3;
              smoothedEnergy += (targetEnergy - smoothedEnergy) * 0.06;

              gl.uniform1f(uTime, elapsed);
              gl.uniform2f(uRes, canvas.width, canvas.height);
              gl.uniform1f(uEnergy, smoothedEnergy);
              gl.drawArrays(gl.TRIANGLES, 0, 6);
              lastRender = now;
            }

            if (!reducedMotion) {
              rafId = window.requestAnimationFrame(draw);
            }
          };

          rafId = window.requestAnimationFrame(draw);

          return () => {
            disposed = true;
            window.cancelAnimationFrame(rafId);
            cleanupResize();
            gl.deleteBuffer(buffer);
            gl.deleteProgram(program);
            gl.deleteShader(vs);
            gl.deleteShader(fs);
          };
        }
      }
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return cleanupResize;
    }

    let lastRender = 0;
    let t = 0;
    const frameInterval = 1000 / 24;

    const draw2d = (now) => {
      if (disposed) return;
      if (!document.hidden && now - lastRender >= frameInterval) {
        t += 0.015;
        lastRender = now;
        const w = canvas.width;
        const h = canvas.height;
        const minDim = Math.min(w, h);
        ctx.fillStyle = '#050408';
        ctx.fillRect(0, 0, w, h);

        for (let l = 0; l < 4; l += 1) {
          ctx.beginPath();
          const yBase = h * (0.24 + l * 0.17);
          for (let x = 0; x <= w; x += 16) {
            const nx = x / Math.max(1, minDim);
            const y =
              yBase +
              Math.sin(nx * 3.8 + t * (1 + l * 0.25) + l * 1.4) * (minDim * 0.08) +
              Math.cos(nx * 7.2 - t * 0.7 + l) * (minDim * 0.03);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = l % 2 === 0 ? 'rgba(229, 9, 36, 0.26)' : 'rgba(124, 30, 168, 0.32)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw2d);
      }
    };

    rafId = window.requestAnimationFrame(draw2d);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      cleanupResize();
    };
  }, []);

  return <canvas ref={canvasRef} className="ghost-fibers-bg" aria-hidden="true" />;
}
