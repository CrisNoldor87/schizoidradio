import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDuration } from '../services/radioApi.js';
import { createMusicAnalyzer } from '../visualizers/audioAnalyzer.js';
import {
  getFragmentShaderSource,
  VERTEX_SHADER_SOURCE,
  VISUAL_MODES,
} from '../visualizers/visualizerScenes.js';
import { CometDialLoader } from './CometDialLoader.jsx';

const VIZ_STORAGE_KEY = 'schizoid_radio_viz_mode_v2';

function loadInitialMode() {
  try {
    const saved = localStorage.getItem(VIZ_STORAGE_KEY);
    if (saved && VISUAL_MODES.some((m) => m.id === saved)) {
      return saved;
    }
  } catch {
    // noop
  }
  return VISUAL_MODES[0].id; // 'light-tunnel'
}

function compileGlShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    // eslint-disable-next-line no-console
    console.warn('Shader compile warning:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createGlProgramBundle(gl, modeId) {
  const vs = compileGlShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fs = compileGlShader(gl, gl.FRAGMENT_SHADER, getFragmentShaderSource(modeId));
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  return {
    program,
    aPos: gl.getAttribLocation(program, 'a_pos'),
    uniforms: {
      time: gl.getUniformLocation(program, 'u_time'),
      audioTime: gl.getUniformLocation(program, 'u_audioTime'),
      res: gl.getUniformLocation(program, 'u_res'),
      mouse: gl.getUniformLocation(program, 'u_mouse'),
      mouseActive: gl.getUniformLocation(program, 'u_mouseActive'),
      click: gl.getUniformLocation(program, 'u_click'),
      bass: gl.getUniformLocation(program, 'u_bass'),
      mids: gl.getUniformLocation(program, 'u_mids'),
      highs: gl.getUniformLocation(program, 'u_highs'),
      punch: gl.getUniformLocation(program, 'u_punch'),
      spark: gl.getUniformLocation(program, 'u_spark'),
      energy: gl.getUniformLocation(program, 'u_energy'),
      audioTex: gl.getUniformLocation(program, 'u_audioTex'),
    },
  };
}

function initWebGlPipeline(canvas) {
  const gl =
    canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    }) || canvas.getContext('experimental-webgl');

  if (!gl) return null;

  const quadBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const audioTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, audioTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const programs = new Map();

  function renderFrame(modeId, metrics, elapsed, pointer, clickPulse) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || canvas.clientWidth || 268);
    const cssH = Math.max(1, rect.height || canvas.clientHeight || 268);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    const w = Math.max(64, Math.round(cssW * dpr));
    const h = Math.max(64, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);

    let bundle = programs.get(modeId);
    if (!bundle) {
      bundle = createGlProgramBundle(gl, modeId);
      if (!bundle) return;
      programs.set(modeId, bundle);
    }

    gl.useProgram(bundle.program);

    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    if (bundle.aPos >= 0) {
      gl.enableVertexAttribArray(bundle.aPos);
      gl.vertexAttribPointer(bundle.aPos, 2, gl.FLOAT, false, 0, 0);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, audioTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      metrics.texWidth,
      metrics.texHeight,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      metrics.texPixels
    );

    const u = bundle.uniforms;
    if (u.time) gl.uniform1f(u.time, elapsed);
    if (u.audioTime) gl.uniform1f(u.audioTime, metrics.audioTime);
    if (u.res) gl.uniform2f(u.res, w, h);
    if (u.mouse) gl.uniform2f(u.mouse, pointer.nx, 1.0 - pointer.ny);
    if (u.mouseActive) gl.uniform1f(u.mouseActive, pointer.active ? 1.0 : 0.0);
    if (u.click) gl.uniform1f(u.click, clickPulse);
    if (u.bass) gl.uniform1f(u.bass, metrics.bass);
    if (u.mids) gl.uniform1f(u.mids, metrics.mids);
    if (u.highs) gl.uniform1f(u.highs, metrics.highs);
    if (u.punch) gl.uniform1f(u.punch, metrics.punch);
    if (u.spark) gl.uniform1f(u.spark, metrics.spark);
    if (u.energy) gl.uniform1f(u.energy, metrics.energy);
    if (u.audioTex) gl.uniform1i(u.audioTex, 0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function dispose() {
    for (const bundle of programs.values()) {
      gl.deleteProgram(bundle.program);
    }
    programs.clear();
    gl.deleteTexture(audioTexture);
    gl.deleteBuffer(quadBuffer);
  }

  return { renderFrame, dispose };
}

function drawJaggedArc(ctx, x1, y1, x2, y2, jitter, segments) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let s = 1; s < segments; s += 1) {
    const t = s / segments;
    const bx = x1 + (x2 - x1) * t;
    const by = y1 + (y2 - y1) * t;
    const spread = Math.sin(t * Math.PI) * jitter;
    ctx.lineTo(
      bx + (Math.random() - 0.5) * spread * 2,
      by + (Math.random() - 0.5) * spread * 2
    );
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawPolygon(ctx, cx, cy, radius, sides, rotation) {
  ctx.beginPath();
  for (let i = 0; i <= sides; i += 1) {
    const a = rotation + (i / sides) * Math.PI * 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/**
 * Visualizador musical de Schizoid Radio en el recuadro "ON AIR · EN LÍNEA"
 * con 15 escenas reactivas a Bajos, Medios y Altos:
 * 1..14: Colección React Bits WebGL (Light Tunnel, Gradient Waves, Molten Metal,
 *        Sliced Waves, Web Threads, Topography, Plasma Wave, Soft Aurora,
 *        Light Pillar, Lightning, Balatro, Crystalized Ball, Aero Shards, Ghost Fibers).
 * 15:    Plasma Orbital (conservado al final de la lista).
 */
export function SpectrumVisualizer({
  analyserRef,
  isOnline = false,
  isTunedIn,
  isBuffering,
  isLoading,
  currentTrack,
  currentSlot = null,
  elapsedSeconds = 0,
  durationSeconds = 0,
  volume = 0.85,
  isMuted = false,
  onTuneToggle,
  onVolumeChange,
  onToggleMute,
}) {
  const [visualMode, setVisualMode] = useState(loadInitialMode);
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);

  const inlineCanvasRef = useRef(null);
  const expandedCanvasRef = useRef(null);
  const expandedOverlayRef = useRef(null);

  // Medidores acústicos en vivo (Bajos / Medios / Altos) actualizados por GPU transform sin re-render
  const inlineLowBarRef = useRef(null);
  const inlineMidBarRef = useRef(null);
  const inlineHighBarRef = useRef(null);
  const theaterLowBarRef = useRef(null);
  const theaterMidBarRef = useRef(null);
  const theaterHighBarRef = useRef(null);

  const pointerRef = useRef({ active: false, nx: 0.5, ny: 0.5 });
  const clickPulseRef = useRef(0);
  const hudTimerRef = useRef(0);

  const isTunedRef = useRef(isTunedIn);
  isTunedRef.current = isTunedIn;
  const modeRef = useRef(visualMode);
  modeRef.current = visualMode;
  const expandedRef = useRef(isExpanded);
  expandedRef.current = isExpanded;

  const activeModeIndex = Math.max(
    0,
    VISUAL_MODES.findIndex((m) => m.id === visualMode)
  );
  const activeModeObj = VISUAL_MODES[activeModeIndex] || VISUAL_MODES[0];
  const activeEngine = activeModeObj.engine; // 'webgl' | '2d'

  const selectMode = useCallback((modeId) => {
    setVisualMode(modeId);
    setSceneMenuOpen(false);
    try {
      localStorage.setItem(VIZ_STORAGE_KEY, modeId);
    } catch {
      // noop
    }
  }, []);

  const stepVisualMode = useCallback((delta) => {
    setVisualMode((prev) => {
      const idx = Math.max(
        0,
        VISUAL_MODES.findIndex((m) => m.id === prev)
      );
      const next = VISUAL_MODES[(idx + delta + VISUAL_MODES.length) % VISUAL_MODES.length].id;
      try {
        localStorage.setItem(VIZ_STORAGE_KEY, next);
      } catch {
        // noop
      }
      return next;
    });
  }, []);

  const triggerClickSurge = useCallback(() => {
    clickPulseRef.current = 1.0;
  }, []);

  const bumpHud = useCallback(() => {
    setHudVisible(true);
    window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => {
      if (expandedRef.current) {
        setHudVisible(false);
      }
    }, 3600);
  }, []);

  const handleOpenExpanded = useCallback(() => {
    setSceneMenuOpen(false);
    setIsExpanded(true);
    setHudVisible(true);
    window.setTimeout(() => {
      const el = expandedOverlayRef.current;
      if (el && el.requestFullscreen && !document.fullscreenElement) {
        el.requestFullscreen().catch(() => {});
      }
    }, 20);
  }, []);

  const handleCloseExpanded = useCallback(() => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    setIsExpanded(false);
    setHudVisible(true);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && expandedRef.current) {
        setIsExpanded(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (expandedRef.current) {
          handleCloseExpanded();
        } else {
          setSceneMenuOpen(false);
        }
      } else if (expandedRef.current && event.key === 'ArrowRight') {
        stepVisualMode(1);
        bumpHud();
      } else if (expandedRef.current && event.key === 'ArrowLeft') {
        stepVisualMode(-1);
        bumpHud();
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(hudTimerRef.current);
    };
  }, [handleCloseExpanded, stepVisualMode, bumpHud]);

  useEffect(() => {
    if (isExpanded) {
      bumpHud();
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isExpanded, bumpHud]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const musicAnalyzer = createMusicAnalyzer();
    const particles = Array.from({ length: 28 }, (_, i) => ({
      angle: (i / 28) * Math.PI * 2,
      radiusNorm: 0.25 + (i % 7) * 0.11,
      speed: (i % 2 === 0 ? 1 : -1) * (0.18 + (i % 5) * 0.06),
      size: 1.4 + (i % 3) * 0.8,
    }));

    let inlineGl = null;
    let inlineGlCanvas = null;
    let expandedGl = null;
    let expandedGlCanvas = null;

    let rafId = 0;
    let lastFrame = 0;
    let elapsed = 0;

    const updateMeterBars = (metrics) => {
      const lowScale = Math.min(1, Math.max(0.14, metrics.bass * 0.82 + metrics.punch * 0.45));
      const midScale = Math.min(1, Math.max(0.14, metrics.mids * 0.95));
      const highScale = Math.min(1, Math.max(0.14, metrics.highs * 0.85 + metrics.spark * 0.45));

      const applyScale = (el, s) => {
        if (el) {
          el.style.transform = `scaleY(${s.toFixed(3)})`;
        }
      };

      if (expandedRef.current) {
        applyScale(theaterLowBarRef.current, lowScale);
        applyScale(theaterMidBarRef.current, midScale);
        applyScale(theaterHighBarRef.current, highScale);
      } else {
        applyScale(inlineLowBarRef.current, lowScale);
        applyScale(inlineMidBarRef.current, midScale);
        applyScale(inlineHighBarRef.current, highScale);
      }
    };

    const render = (now) => {
      const targetFps = expandedRef.current ? 45 : 36;
      const frameInterval = 1000 / targetFps;

      if (!document.hidden && now - lastFrame >= frameInterval) {
        const dt = lastFrame === 0 ? 0.025 : Math.min(0.08, (now - lastFrame) / 1000);
        lastFrame = now;
        elapsed += dt;

        const metrics = musicAnalyzer.update(analyserRef?.current, isTunedRef.current, dt);
        clickPulseRef.current = Math.max(0, clickPulseRef.current * Math.pow(0.08, dt * 1.8));
        updateMeterBars(metrics);

        const currentModeId = modeRef.current;
        const is2dMode = currentModeId === 'plasma';
        const activeCanvas = expandedRef.current
          ? expandedCanvasRef.current
          : inlineCanvasRef.current;

        if (activeCanvas) {
          if (is2dMode) {
            const ctx = activeCanvas.getContext('2d');
            if (ctx) {
              const rect = activeCanvas.getBoundingClientRect();
              const cssW = Math.max(1, rect.width || activeCanvas.clientWidth || 268);
              const cssH = Math.max(1, rect.height || activeCanvas.clientHeight || 268);
              const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
              const targetW = Math.max(64, Math.round(cssW * dpr));
              const targetH = Math.max(64, Math.round(cssH * dpr));
              if (activeCanvas.width !== targetW || activeCanvas.height !== targetH) {
                activeCanvas.width = targetW;
                activeCanvas.height = targetH;
              }

              const w = targetW / dpr;
              const h = targetH / dpr;

              ctx.save();
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              ctx.fillStyle = expandedRef.current ? '#040208' : '#06030b';
              ctx.fillRect(0, 0, w, h);

              const cx = w / 2;
              const cy = h / 2;
              const minDim = Math.min(w, h);
              const maxDim = Math.max(w, h);

              const glowR = maxDim * (0.5 + metrics.bass * 0.22);
              const amb = ctx.createRadialGradient(cx, cy, minDim * 0.04, cx, cy, glowR);
              amb.addColorStop(
                0,
                `rgba(229, 9, 36, ${(0.18 + metrics.bass * 0.3 + metrics.punch * 0.18).toFixed(2)})`
              );
              amb.addColorStop(
                0.5,
                `rgba(98, 18, 128, ${(0.22 + metrics.mids * 0.26).toFixed(2)})`
              );
              amb.addColorStop(1, 'rgba(4, 2, 8, 0)');
              ctx.fillStyle = amb;
              ctx.fillRect(0, 0, w, h);

              renderPlasmaOrbital(ctx, {
                w,
                h,
                cx,
                cy,
                minDim,
                phase: metrics.audioTime * 1.6,
                dt,
                tuned: isTunedRef.current,
                bass: metrics.bass,
                mids: metrics.mids,
                highs: metrics.highs,
                punch: metrics.punch,
                spark: metrics.spark,
                smoothBins: metrics.smoothBins,
                peaks: metrics.peaks,
                waveSamples: metrics.waveSamples,
                particles,
                pointer: pointerRef.current,
              });
              ctx.restore();
            }
          } else {
            // Renderizador WebGL para las 14 escenas de React Bits
            let pipeline = null;
            if (expandedRef.current) {
              if (!expandedGl || expandedGlCanvas !== activeCanvas) {
                if (expandedGl) expandedGl.dispose();
                expandedGl = initWebGlPipeline(activeCanvas);
                expandedGlCanvas = activeCanvas;
              }
              pipeline = expandedGl;
            } else {
              if (!inlineGl || inlineGlCanvas !== activeCanvas) {
                if (inlineGl) inlineGl.dispose();
                inlineGl = initWebGlPipeline(activeCanvas);
                inlineGlCanvas = activeCanvas;
              }
              pipeline = inlineGl;
            }

            if (pipeline) {
              pipeline.renderFrame(
                currentModeId,
                metrics,
                elapsed,
                pointerRef.current,
                clickPulseRef.current
              );
            }
          }
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (inlineGl) inlineGl.dispose();
      if (expandedGl) expandedGl.dispose();
    };
  }, [analyserRef]);

  const updatePointer = (event, targetEl) => {
    const rect = targetEl?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    pointerRef.current = {
      active: true,
      nx: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      ny: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  };

  const clearPointer = () => {
    pointerRef.current.active = false;
  };

  const progressPct =
    durationSeconds > 0
      ? Math.min(100, Math.max(0, (elapsedSeconds / durationSeconds) * 100))
      : 0;

  return (
    <>
      <div
        className={`electric-stage ${isTunedIn ? 'electric-stage--live' : ''}`}
        onPointerMove={(e) => updatePointer(e, inlineCanvasRef.current)}
        onPointerLeave={clearPointer}
        onClick={triggerClickSurge}
        aria-label={`Visualizador musical de Schizoid Radio: ${activeModeObj.label}`}
      >
        <canvas
          key={`inline-${activeEngine}`}
          ref={inlineCanvasRef}
          className="electric-stage__canvas"
        />

        <div className="visualizer-stage-controls" onClick={(e) => e.stopPropagation()}>
          <div className="viz-nav-group">
            <button
              type="button"
              className="viz-mini-btn viz-mini-btn--picker"
              onClick={() => setSceneMenuOpen((prev) => !prev)}
              aria-expanded={sceneMenuOpen}
              title="Elegir entre las 15 visualizaciones musicales"
            >
              ◈ {activeModeIndex + 1}/{VISUAL_MODES.length} {activeModeObj.label}
            </button>
            <button
              type="button"
              className="viz-mini-btn viz-mini-btn--step"
              onClick={() => stepVisualMode(1)}
              aria-label="Siguiente visualización"
              title="Siguiente visualización"
            >
              ›
            </button>
          </div>

          <button
            type="button"
            className="viz-mini-btn viz-mini-btn--expand"
            onClick={handleOpenExpanded}
            aria-label="Ampliar visualizador a pantalla completa"
            title="Ampliar visualizador"
          >
            ⤢ Ampliar
          </button>
        </div>

        {sceneMenuOpen && (
          <div
            className="viz-scene-drawer"
            role="listbox"
            aria-label="Selector de 15 visualizaciones musicales"
            onClick={(e) => e.stopPropagation()}
          >
            {VISUAL_MODES.map((m, idx) => {
              const isSelected = m.id === visualMode;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`viz-scene-option ${isSelected ? 'viz-scene-option--active' : ''}`}
                  onClick={() => selectMode(m.id)}
                >
                  <span className="viz-scene-option__idx">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="viz-scene-option__name">{m.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {(isBuffering || isLoading) && (
          <div className="electric-stage__loader-overlay">
            <CometDialLoader
              size={80}
              ticks={28}
              compact
              label={isLoading ? 'Conectando' : 'Buffering'}
            />
          </div>
        )}

        <div
          className={`electric-stage__badge ${
            isOnline ? 'electric-stage__badge--online' : 'electric-stage__badge--offline'
          }`}
        >
          <span>
            {isOnline
              ? isTunedIn
                ? isBuffering
                  ? 'BUFFERING'
                  : 'ON AIR · EN LÍNEA'
                : 'EN LÍNEA'
              : 'OFFLINE'}
          </span>
          <span className="viz-freq-meter" title="Registro en vivo: Bajos · Medios · Altos" aria-hidden="true">
            <i ref={inlineLowBarRef} className="viz-freq-bar viz-freq-bar--low" />
            <i ref={inlineMidBarRef} className="viz-freq-bar viz-freq-bar--mid" />
            <i ref={inlineHighBarRef} className="viz-freq-bar viz-freq-bar--high" />
          </span>
        </div>
      </div>

      {isExpanded &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={expandedOverlayRef}
            className={`viz-theater ${hudVisible ? '' : 'viz-theater--idle'}`}
            onPointerMove={(e) => {
              updatePointer(e, expandedCanvasRef.current);
              bumpHud();
            }}
            onClick={() => {
              triggerClickSurge();
              bumpHud();
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Visualizador musical de Schizoid Radio en pantalla completa"
          >
            <canvas
              key={`theater-${activeEngine}`}
              ref={expandedCanvasRef}
              className="viz-theater__canvas"
            />

            <div className={`viz-theater__hud ${hudVisible ? 'viz-theater__hud--visible' : ''}`}>
              <div className="viz-theater__topbar" onClick={(e) => e.stopPropagation()}>
                <div className="viz-theater__brand-row">
                  <div className="viz-theater__brand">
                    <span
                      className={`viz-theater__dot ${
                        isOnline ? 'viz-theater__dot--online' : 'viz-theater__dot--offline'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      SCHIZOID RADIO · {isOnline ? 'EN LÍNEA' : 'OFFLINE'}
                      {currentSlot
                        ? ` · FRANJA ${String(currentSlot.slotNumber || 1).padStart(2, '0')}/24 (${
                            currentSlot.activeGenre || currentSlot.genre
                          })`
                        : ''}
                    </span>
                  </div>

                  <div className="viz-theater__top-actions">
                    <div className="viz-acoustic-pill" title="Registro musical: Bajos, Medios y Altos">
                      <span>BAJOS/ALTOS</span>
                      <span className="viz-freq-meter viz-freq-meter--lg" aria-hidden="true">
                        <i ref={theaterLowBarRef} className="viz-freq-bar viz-freq-bar--low" />
                        <i ref={theaterMidBarRef} className="viz-freq-bar viz-freq-bar--mid" />
                        <i ref={theaterHighBarRef} className="viz-freq-bar viz-freq-bar--high" />
                      </span>
                    </div>

                    <button
                      type="button"
                      className="btn btn--ghost btn--compact viz-theater__close"
                      onClick={handleCloseExpanded}
                    >
                      ✕ Reducir
                    </button>
                  </div>
                </div>

                <div className="viz-theater__modes" role="tablist" aria-label="15 visualizaciones musicales">
                  {VISUAL_MODES.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={visualMode === m.id}
                      className={`viz-mode-pill ${visualMode === m.id ? 'viz-mode-pill--active' : ''}`}
                      onClick={() => {
                        selectMode(m.id);
                        bumpHud();
                      }}
                    >
                      {idx + 1}. {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="viz-theater__bottombar" onClick={(e) => e.stopPropagation()}>
                <div className="viz-theater__now">
                  <span className="viz-theater__eyebrow">
                    {isTunedIn ? 'AL AIRE AHORA' : 'SEÑAL EN ESPERA'} · ESCENA {activeModeIndex + 1}/
                    {VISUAL_MODES.length}: {activeModeObj.label.toUpperCase()}
                  </span>
                  <h3 className="viz-theater__title">
                    {currentTrack ? currentTrack.title : 'Schizoid Radio'}
                  </h3>
                  {currentTrack?.artist && (
                    <p className="viz-theater__artist">
                      {currentTrack.artist}
                      {currentTrack.album ? ` · ${currentTrack.album}` : ''}
                    </p>
                  )}

                  <div className="viz-theater__progress">
                    <div className="viz-theater__progress-track">
                      <span
                        className="viz-theater__progress-fill"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="viz-theater__progress-times">
                      <span>{formatDuration(elapsedSeconds)}</span>
                      <span>{durationSeconds > 0 ? formatDuration(durationSeconds) : '--:--'}</span>
                    </div>
                  </div>
                </div>

                <div className="viz-theater__controls">
                  {onTuneToggle && (
                    <button
                      type="button"
                      className={`btn btn--tune ${isTunedIn ? 'btn--tune-live' : ''}`}
                      onClick={onTuneToggle}
                    >
                      <span className="btn--tune__dot" aria-hidden="true" />
                      {isTunedIn ? 'Desconectar' : 'Sintonizar en vivo'}
                    </button>
                  )}

                  {onVolumeChange && (
                    <div className="volume-dock">
                      <button
                        type="button"
                        className="btn btn--icon"
                        onClick={onToggleMute}
                        aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
                      >
                        {isMuted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
                      </button>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        value={isMuted ? 0 : volume}
                        onChange={(e) => onVolumeChange(Number(e.target.value))}
                        aria-label="Volumen"
                        className="volume-slider"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

/* =========================================================
   Escena 15 (Última): Plasma Orbital (Conservada y conectada a Bajos/Altos)
   ========================================================= */
function renderPlasmaOrbital(
  ctx,
  {
    w,
    h,
    cx,
    cy,
    minDim,
    phase,
    dt,
    tuned,
    bass,
    mids,
    highs,
    punch,
    spark,
    smoothBins,
    peaks,
    waveSamples,
    particles,
    pointer,
  }
) {
  const count = smoothBins.length;
  const baseR = minDim * (0.205 + bass * 0.065 + punch * 0.035);
  const particleSpan = Math.hypot(w, h) * 0.62;

  for (const p of particles) {
    p.angle += p.speed * dt * (1 + bass * 2.5 + punch * 1.4);
    const pr = particleSpan * p.radiusNorm * (0.72 + mids * 0.32);
    const px = cx + Math.cos(p.angle) * pr;
    const py = cy + Math.sin(p.angle) * pr;
    ctx.fillStyle =
      p.speed > 0 ? 'rgba(255, 42, 74, 0.72)' : 'rgba(164, 66, 212, 0.72)';
    ctx.beginPath();
    ctx.arc(px, py, p.size * (1 + highs * 1.15 + spark * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = `rgba(164, 66, 212, ${(0.28 + mids * 0.5).toFixed(2)})`;
  ctx.shadowColor = '#8a24c4';
  ctx.shadowBlur = 12;
  drawPolygon(ctx, cx, cy, baseR * 0.84, 6, phase * 0.35);
  ctx.stroke();

  ctx.strokeStyle = `rgba(255, 30, 60, ${(0.32 + bass * 0.55).toFixed(2)})`;
  ctx.shadowColor = '#ff1e3c';
  drawPolygon(ctx, cx, cy, baseR * 0.56, 8, -phase * 0.52);
  ctx.stroke();

  ctx.beginPath();
  const ringSteps = 96;
  for (let i = 0; i <= ringSteps; i += 1) {
    const idx = i % ringSteps;
    const a = (idx / ringSteps) * Math.PI * 2;
    const wIdx = Math.floor((idx / ringSteps) * waveSamples.length);
    const waveOffset = waveSamples[wIdx] * (minDim * (0.05 + highs * 0.04));
    const r = baseR * 0.34 + waveOffset;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(255, 226, 236, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  const strands = tuned ? 3 : 1;
  for (let s = 0; s < strands; s += 1) {
    ctx.beginPath();
    for (let i = 0; i <= count; i += 1) {
      const idx = i % count;
      const theta = (idx / count) * Math.PI * 2 - Math.PI / 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const amp = smoothBins[idx];
      const crackle =
        (Math.sin(phase * (2.5 + s) + idx * 1.7 + s * 2.1) +
          (Math.random() - 0.5) * (tuned ? 1.1 + highs * 0.9 : 0.35)) *
        (tuned ? 3 + amp * (minDim * 0.04) : 1.5);

      let px = cx + cos * (baseR + crackle);
      let py = cy + sin * (baseR + crackle);

      if (pointer.active) {
        const ptrX = pointer.nx * w;
        const ptrY = pointer.ny * h;
        const dx = ptrX - px;
        const dy = ptrY - py;
        const d = Math.hypot(dx, dy);
        const reach = minDim * 0.36;
        if (d > 4 && d < reach) {
          const pull = (1 - d / reach) * (minDim * 0.055);
          px += (dx / d) * pull;
          py += (dy / d) * pull;
        }
      }

      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    if (s === 0) {
      ctx.strokeStyle = 'rgba(138, 36, 196, 0.68)';
      ctx.lineWidth = 3.8;
      ctx.shadowColor = '#8a24c4';
      ctx.shadowBlur = 14;
    } else if (s === 1) {
      ctx.strokeStyle = 'rgba(255, 30, 60, 0.88)';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#ff1e3c';
      ctx.shadowBlur = 12;
    } else {
      ctx.strokeStyle = 'rgba(255, 232, 240, 0.94)';
      ctx.lineWidth = 1;
      ctx.shadowBlur = 6;
    }
    ctx.stroke();
  }

  const maxReach = minDim * 0.225;
  for (let i = 0; i < count; i += 1) {
    const theta = (i / count) * Math.PI * 2 - Math.PI / 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const val = smoothBins[i];
    const pk = peaks[i];

    const sx = cx + cos * (baseR + 3);
    const sy = cy + sin * (baseR + 3);
    const barLen = 4 + val * maxReach;
    const ex = sx + cos * barLen;
    const ey = sy + sin * barLen;

    const isHighBand = i >= count * 0.62;
    const isHot = val > 0.5;
    ctx.strokeStyle = isHighBand && spark > 0.18
      ? 'rgba(46, 242, 206, 0.95)'
      : isHot
        ? 'rgba(255, 38, 70, 0.95)'
        : 'rgba(164, 66, 212, 0.84)';
    ctx.lineWidth = isHot ? 2.2 : 1.5;
    ctx.shadowColor = isHot ? '#ff1e3c' : '#8a24c4';
    ctx.shadowBlur = isHot ? 12 : 6;

    if (tuned && i % 2 === 0 && val > 0.2) {
      drawJaggedArc(ctx, sx, sy, ex, ey, 2 + val * 6 + highs * 3, 4);
    } else {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    const pkLen = 6 + pk * (maxReach * 1.04);
    const px = sx + cos * pkLen;
    const py = sy + sin * pkLen;
    ctx.fillStyle = isHot ? '#ffffff' : '#ff6b81';
    ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
  }
  ctx.shadowBlur = 0;
}
