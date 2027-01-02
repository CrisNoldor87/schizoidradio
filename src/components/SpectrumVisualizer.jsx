import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDuration } from '../services/radioApi.js';
import { CometDialLoader } from './CometDialLoader.jsx';

const VISUAL_MODES = [
  { id: 'plasma', label: 'Plasma Orbital' },
  { id: 'waves', label: 'Ondas & Espejo' },
  { id: 'vortex', label: 'Vórtice 3D' },
];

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
 * Visualizador generativo puro de Schizoid Radio (SIN imagen del logo):
 * figuras geométricas armónicas, filamentos eléctricos, osciloscopio y vórtice 3D
 * sincronizados en vivo con el `AnalyserNode` del ecualizador digital,
 * con botón de ampliación a modo inmersivo / pantalla completa.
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
  const [visualMode, setVisualMode] = useState('plasma');
  const [isExpanded, setIsExpanded] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);

  const inlineCanvasRef = useRef(null);
  const expandedCanvasRef = useRef(null);
  const expandedOverlayRef = useRef(null);
  const pointerRef = useRef({ active: false, nx: 0.5, ny: 0.5 });
  const hudTimerRef = useRef(0);

  const isTunedRef = useRef(isTunedIn);
  isTunedRef.current = isTunedIn;
  const modeRef = useRef(visualMode);
  modeRef.current = visualMode;
  const expandedRef = useRef(isExpanded);
  expandedRef.current = isExpanded;

  const bumpHud = useCallback(() => {
    setHudVisible(true);
    window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => {
      if (expandedRef.current) {
        setHudVisible(false);
      }
    }, 3400);
  }, []);

  const handleOpenExpanded = useCallback(() => {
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
        // Si el usuario salió con Esc del Fullscreen nativo, cerramos también el modo ampliado
        setIsExpanded(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && expandedRef.current) {
        handleCloseExpanded();
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(hudTimerRef.current);
    };
  }, [handleCloseExpanded]);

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

    const binCount = 64;
    const smoothBins = new Float32Array(binCount);
    const peaks = new Float32Array(binCount);
    const waveSamples = new Float32Array(128);

    // Partículas orbitales ligeras sin texturas externas
    const particles = Array.from({ length: 28 }, (_, i) => ({
      angle: (i / 28) * Math.PI * 2,
      radiusNorm: 0.25 + (i % 7) * 0.11,
      speed: (i % 2 === 0 ? 1 : -1) * (0.18 + (i % 5) * 0.06),
      size: 1.4 + (i % 3) * 0.8,
    }));

    let rafId = 0;
    let lastFrame = 0;
    let phase = 0;

    const render = (now) => {
      const targetFps = expandedRef.current ? 45 : 36;
      const frameInterval = 1000 / targetFps;

      if (!document.hidden && now - lastFrame >= frameInterval) {
        const dt = lastFrame === 0 ? 0.025 : Math.min(0.08, (now - lastFrame) / 1000);
        lastFrame = now;
        phase += dt * 1.9;

        const activeCanvas = expandedRef.current
          ? expandedCanvasRef.current
          : inlineCanvasRef.current;

        if (activeCanvas) {
          const ctx = activeCanvas.getContext('2d');
          if (ctx) {
            const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            const w = activeCanvas.clientWidth || 260;
            const h = activeCanvas.clientHeight || 260;

            if (
              activeCanvas.width !== Math.floor(w * dpr) ||
              activeCanvas.height !== Math.floor(h * dpr)
            ) {
              activeCanvas.width = Math.floor(w * dpr);
              activeCanvas.height = Math.floor(h * dpr);
            }

            ctx.save();
            ctx.scale(dpr, dpr);

            // Fondo profundo con leve rastro luminoso
            ctx.fillStyle = expandedRef.current ? '#040208' : '#06030b';
            ctx.fillRect(0, 0, w, h);

            const analyser = analyserRef?.current;
            const tuned = isTunedRef.current;
            let rawFreq = null;
            let rawWave = null;

            if (analyser && tuned) {
              rawFreq = new Uint8Array(analyser.frequencyBinCount);
              rawWave = new Uint8Array(analyser.fftSize);
              analyser.getByteFrequencyData(rawFreq);
              analyser.getByteTimeDomainData(rawWave);
            }

            // Si AudioContext está en modo fallback sin CORS o standby, generamos pulso orgánico vivo
            let rawSum = 0;
            if (rawFreq) {
              for (let k = 0; k < rawFreq.length; k += 1) rawSum += rawFreq[k];
            }
            const hasLiveSignal = tuned && rawSum > 32;

            let bassSum = 0;
            let midSum = 0;
            let highSum = 0;

            for (let i = 0; i < binCount; i += 1) {
              let target = 0;
              if (hasLiveSignal && rawFreq) {
                const half = binCount / 2;
                const mirrored = i < half ? i : binCount - 1 - i;
                const idx = Math.min(
                  rawFreq.length - 1,
                  Math.floor((mirrored / half) * (rawFreq.length * 0.84))
                );
                target = rawFreq[idx] / 255;
              } else if (tuned) {
                target =
                  0.24 +
                  0.18 * Math.sin(phase * 2.1 + i * 0.36) +
                  0.11 * Math.cos(phase * 3.4 - i * 0.6);
              } else {
                target = 0.05 + 0.035 * (Math.sin(phase * 0.75 + i * 0.28) + 1);
              }

              target = Math.max(0, Math.min(1, target));
              smoothBins[i] += (target - smoothBins[i]) * (tuned ? 0.3 : 0.12);

              if (smoothBins[i] > peaks[i]) {
                peaks[i] = smoothBins[i];
              } else {
                peaks[i] = Math.max(0.02, peaks[i] - 0.014);
              }

              if (i < 10 || i >= binCount - 10) bassSum += smoothBins[i];
              else if (i < 22 || i >= binCount - 22) midSum += smoothBins[i];
              else highSum += smoothBins[i];
            }

            for (let i = 0; i < waveSamples.length; i += 1) {
              if (hasLiveSignal && rawWave && rawWave.length > 0) {
                const wi = Math.min(
                  rawWave.length - 1,
                  Math.floor((i / waveSamples.length) * rawWave.length)
                );
                waveSamples[i] = (rawWave[wi] - 128) / 128;
              } else {
                const norm = i / waveSamples.length;
                const amp = tuned ? 0.32 : 0.08;
                waveSamples[i] =
                  Math.sin(norm * Math.PI * 6 + phase * 2.4) * amp * 0.65 +
                  Math.sin(norm * Math.PI * 14 - phase * 1.7) * amp * 0.35;
              }
            }

            const bass = bassSum / 20;
            const mids = midSum / 24;
            const highs = highSum / 20;

            const cx = w / 2;
            const cy = h / 2;
            const minDim = Math.min(w, h);
            const mode = modeRef.current;

            // Resplandor ambiental de fondo
            const glowR = minDim * (0.48 + bass * 0.22);
            const amb = ctx.createRadialGradient(cx, cy, minDim * 0.04, cx, cy, glowR);
            amb.addColorStop(0, `rgba(229, 9, 36, ${(0.18 + bass * 0.28).toFixed(2)})`);
            amb.addColorStop(0.5, `rgba(98, 18, 128, ${(0.22 + mids * 0.24).toFixed(2)})`);
            amb.addColorStop(1, 'rgba(4, 2, 8, 0)');
            ctx.fillStyle = amb;
            ctx.fillRect(0, 0, w, h);

            if (mode === 'plasma') {
              renderPlasmaOrbital(ctx, {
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
                smoothBins,
                peaks,
                waveSamples,
                particles,
                pointer: pointerRef.current,
              });
            } else if (mode === 'waves') {
              renderWavesMirror(ctx, {
                w,
                h,
                cx,
                cy,
                minDim,
                phase,
                tuned,
                bass,
                mids,
                smoothBins,
                peaks,
                waveSamples,
              });
            } else {
              renderGeometricVortex(ctx, {
                w,
                h,
                cx,
                cy,
                minDim,
                phase,
                tuned,
                bass,
                mids,
                highs,
                smoothBins,
                pointer: pointerRef.current,
              });
            }

            ctx.restore();
          }
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [analyserRef]);

  const updatePointer = (event, targetEl) => {
    const rect = targetEl?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    pointerRef.current = {
      active: true,
      nx: (event.clientX - rect.left) / rect.width,
      ny: (event.clientY - rect.top) / rect.height,
    };
  };

  const clearPointer = () => {
    pointerRef.current.active = false;
  };

  const cycleVisualMode = () => {
    setVisualMode((prev) => {
      const idx = VISUAL_MODES.findIndex((m) => m.id === prev);
      return VISUAL_MODES[(idx + 1) % VISUAL_MODES.length].id;
    });
  };

  const currentModeLabel =
    VISUAL_MODES.find((m) => m.id === visualMode)?.label || VISUAL_MODES[0].label;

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
        aria-label="Visualizador generativo de espectro de Schizoid Radio"
      >
        <canvas ref={inlineCanvasRef} className="electric-stage__canvas" />

        <div className="visualizer-stage-controls">
          <button
            type="button"
            className="viz-mini-btn"
            onClick={cycleVisualMode}
            title="Cambiar estilo de visualización"
          >
            ◈ {currentModeLabel}
          </button>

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

        <span
          className={`electric-stage__badge ${
            isOnline ? 'electric-stage__badge--online' : 'electric-stage__badge--offline'
          }`}
        >
          {isOnline
            ? isTunedIn
              ? isBuffering
                ? 'BUFFERING'
                : 'ON AIR · EN LÍNEA'
              : 'EN LÍNEA · SPECTRUM'
            : 'OFFLINE'}
        </span>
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
            onClick={bumpHud}
            role="dialog"
            aria-modal="true"
            aria-label="Visualizador de Schizoid Radio en pantalla completa"
          >
            <canvas ref={expandedCanvasRef} className="viz-theater__canvas" />

            <div className={`viz-theater__hud ${hudVisible ? 'viz-theater__hud--visible' : ''}`}>
              <div className="viz-theater__topbar">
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

                <div className="viz-theater__modes" role="tablist" aria-label="Escenas visuales">
                  {VISUAL_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={visualMode === m.id}
                      className={`viz-mode-pill ${visualMode === m.id ? 'viz-mode-pill--active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setVisualMode(m.id);
                        bumpHud();
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn btn--ghost btn--compact viz-theater__close"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseExpanded();
                  }}
                >
                  ✕ Reducir
                </button>
              </div>

              <div className="viz-theater__bottombar" onClick={(e) => e.stopPropagation()}>
                <div className="viz-theater__now">
                  <span className="viz-theater__eyebrow">
                    {isTunedIn ? 'AL AIRE AHORA' : 'SEÑAL EN ESPERA'}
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
   Escena 1: Plasma Orbital & Geometría Sagrada (Sin Logo)
   ========================================================= */
function renderPlasmaOrbital(
  ctx,
  { w, h, cx, cy, minDim, phase, dt, tuned, bass, mids, highs, smoothBins, peaks, waveSamples, particles, pointer }
) {
  const count = smoothBins.length;
  const baseR = minDim * (0.21 + bass * 0.055);

  // Partículas orbitales reactivas a graves
  for (const p of particles) {
    p.angle += p.speed * dt * (1 + bass * 2.4);
    const pr = minDim * p.radiusNorm * (0.85 + mids * 0.35);
    const px = cx + Math.cos(p.angle) * pr;
    const py = cy + Math.sin(p.angle) * pr;
    ctx.fillStyle = p.speed > 0 ? 'rgba(255, 42, 74, 0.65)' : 'rgba(164, 66, 212, 0.65)';
    ctx.beginPath();
    ctx.arc(px, py, p.size * (1 + highs * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }

  // Polígonos geométricos concéntricos contrarrotantes (hexágono + octágono + dodecágono)
  ctx.save();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = `rgba(164, 66, 212, ${(0.28 + mids * 0.45).toFixed(2)})`;
  ctx.shadowColor = '#8a24c4';
  ctx.shadowBlur = 12;
  drawPolygon(ctx, cx, cy, baseR * 0.84, 6, phase * 0.35);
  ctx.stroke();

  ctx.strokeStyle = `rgba(255, 30, 60, ${(0.32 + bass * 0.5).toFixed(2)})`;
  ctx.shadowColor = '#ff1e3c';
  drawPolygon(ctx, cx, cy, baseR * 0.56, 8, -phase * 0.52);
  ctx.stroke();

  // Onda circular armónica interna (Lissajous / Osciloscopio polar)
  ctx.beginPath();
  const ringSteps = 96;
  for (let i = 0; i <= ringSteps; i += 1) {
    const idx = i % ringSteps;
    const a = (idx / ringSteps) * Math.PI * 2;
    const wIdx = Math.floor((idx / ringSteps) * waveSamples.length);
    const waveOffset = waveSamples[wIdx] * (minDim * 0.055);
    const r = baseR * 0.34 + waveOffset;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(255, 220, 232, 0.88)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // Filamentos eléctricos perimetrales (anillo vivo)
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
          (Math.random() - 0.5) * (tuned ? 1.2 : 0.35)) *
        (tuned ? 3 + amp * (minDim * 0.038) : 1.5);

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
      ctx.strokeStyle = 'rgba(255, 232, 240, 0.92)';
      ctx.lineWidth = 1;
      ctx.shadowBlur = 6;
    }
    ctx.stroke();
  }

  // Barras radiales + arcos eléctricos de espectro
  const maxReach = minDim * 0.22;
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

    const isHot = val > 0.52;
    ctx.strokeStyle = isHot ? 'rgba(255, 38, 70, 0.95)' : 'rgba(164, 66, 212, 0.82)';
    ctx.lineWidth = isHot ? 2.2 : 1.5;
    ctx.shadowColor = isHot ? '#ff1e3c' : '#8a24c4';
    ctx.shadowBlur = isHot ? 12 : 6;

    if (tuned && i % 2 === 0 && val > 0.22) {
      drawJaggedArc(ctx, sx, sy, ex, ey, 2 + val * 6, 4);
    } else {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // Chispa peak-hold
    const pkLen = 6 + pk * (maxReach * 1.04);
    const px = sx + cos * pkLen;
    const py = sy + sin * pkLen;
    ctx.fillStyle = isHot ? '#ffffff' : '#ff6b81';
    ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
  }
  ctx.shadowBlur = 0;
}

/* =========================================================
   Escena 2: Osciloscopio Triple & Espectro en Espejo
   ========================================================= */
function renderWavesMirror(
  ctx,
  { w, h, cy, phase, tuned, bass, smoothBins, peaks, waveSamples }
) {
  const count = smoothBins.length;
  const padX = w * 0.06;
  const usableW = w - padX * 2;
  const stepW = usableW / count;
  const barW = Math.max(2, stepW * 0.66);
  const maxBarH = h * 0.34;

  // Horizonte central sutil
  ctx.strokeStyle = 'rgba(164, 66, 212, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, cy);
  ctx.lineTo(w - padX, cy);
  ctx.stroke();

  // Barras simétricas arriba + reflejo atenuado abajo
  for (let i = 0; i < count; i += 1) {
    const val = smoothBins[i];
    const pk = peaks[i];
    const bh = Math.max(2, val * maxBarH);
    const x = padX + i * stepW + (stepW - barW) / 2;

    const grad = ctx.createLinearGradient(x, cy, x, cy - bh);
    grad.addColorStop(0, '#5a137a');
    grad.addColorStop(0.55, '#d60b34');
    grad.addColorStop(1, '#ff4d67');

    ctx.fillStyle = grad;
    ctx.fillRect(x, cy - bh, barW, bh);

    // Reflejo inferior tipo espejo de cristal
    ctx.fillStyle = 'rgba(164, 66, 212, 0.22)';
    ctx.fillRect(x, cy + 2, barW, bh * 0.48);

    // Peak cap superior
    const pkY = cy - Math.max(4, pk * maxBarH) - 3;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, pkY, barW, 2);
  }

  // 3 cintas de osciloscopio en tiempo real superpuestas
  const ribbons = [
    { scale: 1.0, shift: 0, color: 'rgba(255, 30, 60, 0.92)', width: 2.4, glow: '#ff1e3c' },
    { scale: 0.72, shift: 0.9, color: 'rgba(164, 66, 212, 0.85)', width: 1.8, glow: '#a442d4' },
    { scale: 0.45, shift: -0.8, color: 'rgba(255, 225, 235, 0.85)', width: 1.1, glow: '#ff758f' },
  ];

  for (const r of ribbons) {
    ctx.save();
    ctx.beginPath();
    const ampScale = h * (tuned ? 0.22 + bass * 0.12 : 0.08) * r.scale;
    for (let i = 0; i < waveSamples.length; i += 1) {
      const norm = i / (waveSamples.length - 1);
      const x = padX + norm * usableW;
      const envelope = Math.sin(norm * Math.PI); // Bordes suaves anclados al horizonte
      const sample =
        waveSamples[i] * Math.cos(r.shift) +
        Math.sin(norm * Math.PI * 4 + phase + r.shift) * 0.12;
      const y = cy + sample * ampScale * envelope;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.width;
    ctx.shadowColor = r.glow;
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.restore();
  }
}

/* =========================================================
   Escena 3: Vórtice Geométrico 3D
   ========================================================= */
function renderGeometricVortex(
  ctx,
  { w, h, cx, cy, minDim, phase, tuned, bass, mids, highs, smoothBins, pointer }
) {
  const rings = 13;
  const maxR = minDim * 0.56;
  const vanishX = pointer.active ? cx + (pointer.nx - 0.5) * (minDim * 0.18) : cx;
  const vanishY = pointer.active ? cy + (pointer.ny - 0.5) * (minDim * 0.18) : cy;

  const travel = (phase * (tuned ? 0.42 + bass * 0.35 : 0.16)) % 1;

  for (let r = 0; r < rings; r += 1) {
    const depth = (r + travel) / rings; // 0 (lejos) -> 1 (cerca)
    const perspective = Math.pow(depth, 1.85);
    const radius = minDim * 0.035 + perspective * maxR;
    const binIdx = Math.min(smoothBins.length - 1, r * 4);
    const energy = smoothBins[binIdx];

    const ringCx = vanishX + (cx - vanishX) * perspective;
    const ringCy = vanishY + (cy - vanishY) * perspective;
    const sides = 8;
    const rot = phase * 0.25 * (r % 2 === 0 ? 1 : -1) + depth * 0.9;

    ctx.save();
    ctx.beginPath();
    const vertices = 40;
    for (let v = 0; v <= vertices; v += 1) {
      const a = rot + (v / vertices) * Math.PI * 2;
      const polyMod = 1 + 0.11 * Math.cos(a * (sides / 2));
      const freqWarp =
        1 + energy * (0.18 + highs * 0.14) * Math.sin(a * 6 + phase * 2.2 + r);
      const rr = radius * polyMod * freqWarp;
      const x = ringCx + Math.cos(a) * rr;
      const y = ringCy + Math.sin(a) * rr;
      if (v === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    const alpha = Math.min(0.95, depth * (0.75 + energy * 0.35));
    const isCrimson = (r + Math.floor(phase * 2)) % 2 === 0;
    ctx.strokeStyle = isCrimson
      ? `rgba(255, 30, 60, ${alpha.toFixed(2)})`
      : `rgba(164, 66, 212, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 0.9 + perspective * (2.2 + bass * 1.4);
    ctx.shadowColor = isCrimson ? '#ff1e3c' : '#8a24c4';
    ctx.shadowBlur = 10 * perspective;
    ctx.stroke();
    ctx.restore();
  }

  // Núcleo energético en el punto de fuga
  ctx.fillStyle = `rgba(255, 235, 242, ${(0.55 + mids * 0.4).toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(vanishX, vanishY, 2.5 + bass * 5, 0, Math.PI * 2);
  ctx.fill();
}
