import { useEffect, useRef, useState } from 'react';

function getWakeupStageCopy(pct) {
  if (pct >= 100) return '¡Señal en vivo lista!';
  if (pct >= 88) return 'Conectando transmisión en vivo…';
  if (pct >= 60) return 'Sincronizando señal maestra…';
  if (pct >= 26) return 'Activando motor de audio…';
  return 'Despertando servidor de emisión…';
}

/**
 * Loader animado inspirado en React Bits `micro/comet-dial`.
 * Cuando `showWakeupProgress` está activo, escala el progreso del 0% al 100%
 * sobre la ventana típica de despertar del servidor (~15 a 18 segundos).
 */
export function CometDialLoader({
  size = 96,
  ticks = 32,
  label = 'Sincronizando…',
  sublabel = '',
  compact = false,
  showWakeupProgress = false,
  wakeupDurationMs = 17000,
  completed = false,
}) {
  const [headAngle, setHeadAngle] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const rafRef = useRef(0);
  const startTimeRef = useRef(0);

  useEffect(() => {
    startTimeRef.current = performance.now();
    setProgressPct(completed ? 100 : 0);
  }, [showWakeupProgress]);

  useEffect(() => {
    if (completed) {
      setProgressPct(100);
    }
  }, [completed]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let lastTime = performance.now();
    if (!startTimeRef.current) {
      startTimeRef.current = lastTime;
    }
    let angle = 0;

    const step = (now) => {
      if (!document.hidden) {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        if (!reducedMotion) {
          const speed = 210 + 75 * Math.sin(now * 0.0032);
          angle = (angle + speed * dt) % 360;
          setHeadAngle(angle);
        }

        if (showWakeupProgress && !completed) {
          const elapsed = Math.max(0, now - startTimeRef.current);
          let nextPct = 0;
          if (elapsed <= wakeupDurationMs) {
            const tNorm = elapsed / wakeupDurationMs;
            // Curva continua calibrada para 15–18 s (0% -> 96%)
            nextPct = Math.min(96, Math.round(96 * (1 - Math.pow(1 - tNorm, 1.32))));
          } else {
            // Si tarda un poco más de 18 s, avanza suavemente hasta 99% sin congelarse
            const extra = Math.floor((elapsed - wakeupDurationMs) / 1800);
            nextPct = Math.min(99, 96 + extra);
          }
          setProgressPct((prev) => (nextPct > prev ? nextPct : prev));
        }
      }
      lastTime = now;
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafRef.current);
  }, [showWakeupProgress, wakeupDurationMs, completed]);

  const effectivePct = completed ? 100 : progressPct;
  const center = size / 2;
  const outerRadius = center - 5;
  const tickLength = compact ? 7 : 10;
  const innerCircleRadius = outerRadius - tickLength - 6;
  const innerCircumference = 2 * Math.PI * Math.max(8, innerCircleRadius);
  const progressDashOffset = innerCircumference * (1 - effectivePct / 100);
  const cometReachDeg = 145;

  const tickElements = [];
  for (let i = 0; i < ticks; i += 1) {
    const deg = (i / ticks) * 360;
    const behind = (headAngle - deg + 360) % 360;
    const isTrail = behind <= cometReachDeg;
    const intensity = isTrail ? Math.pow(1 - behind / cometReachDeg, 1.65) : 0;

    const rad = ((deg - 90) * Math.PI) / 180;
    const extraLen = intensity * (compact ? 2.5 : 4.2);
    const r1 = outerRadius - tickLength - extraLen * 0.4;
    const r2 = outerRadius + extraLen * 0.35;

    const x1 = center + Math.cos(rad) * r1;
    const y1 = center + Math.sin(rad) * r1;
    const x2 = center + Math.cos(rad) * r2;
    const y2 = center + Math.sin(rad) * r2;

    let stroke = 'rgba(138, 43, 184, 0.24)';
    if (intensity > 0.72) {
      stroke = '#ff2a46';
    } else if (intensity > 0.35) {
      stroke = '#d60b34';
    } else if (intensity > 0.04) {
      stroke = `rgba(147, 45, 198, ${(0.35 + intensity * 0.65).toFixed(2)})`;
    }

    tickElements.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={stroke}
        strokeWidth={intensity > 0.75 ? (compact ? 2.4 : 3) : compact ? 1.5 : 2}
        strokeLinecap="round"
      />
    );
  }

  const headRad = ((headAngle - 90) * Math.PI) / 180;
  const headX = center + Math.cos(headRad) * (outerRadius - tickLength * 0.45);
  const headY = center + Math.sin(headRad) * (outerRadius - tickLength * 0.45);

  const displaySublabel = showWakeupProgress
    ? getWakeupStageCopy(effectivePct)
    : sublabel;

  return (
    <div
      className={`comet-loader ${compact ? 'comet-loader--compact' : ''} ${
        showWakeupProgress ? 'comet-loader--progress' : ''
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="comet-loader__dial" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="comet-loader__svg"
          aria-hidden="true"
        >
          <defs>
            <filter id="cometHeadGlow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="cometProgressGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#a442d4" />
              <stop offset="100%" stopColor="#ff1e3c" />
            </linearGradient>
          </defs>

          <circle
            cx={center}
            cy={center}
            r={innerCircleRadius}
            fill="rgba(8, 5, 14, 0.76)"
            stroke="rgba(124, 30, 168, 0.25)"
            strokeWidth={showWakeupProgress ? '2.5' : '1'}
          />

          {showWakeupProgress && (
            <circle
              cx={center}
              cy={center}
              r={innerCircleRadius}
              fill="none"
              stroke="url(#cometProgressGrad)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeDasharray={innerCircumference}
              strokeDashoffset={progressDashOffset}
              transform={`rotate(-90 ${center} ${center})`}
            />
          )}

          {tickElements}

          <circle
            cx={headX}
            cy={headY}
            r={compact ? 2.7 : 3.8}
            fill="#ffffff"
            stroke="#ff1e3c"
            strokeWidth="1.5"
            filter="url(#cometHeadGlow)"
          />
        </svg>

        {showWakeupProgress ? (
          <span className="comet-loader__pct">{effectivePct}%</span>
        ) : (
          !compact && <span className="comet-loader__core-dot" aria-hidden="true" />
        )}
      </div>

      {(label || displaySublabel || showWakeupProgress) && (
        <div className="comet-loader__copy">
          {label && <span className="comet-loader__label">{label}</span>}
          {displaySublabel && <span className="comet-loader__sublabel">{displaySublabel}</span>}
          {showWakeupProgress && (
            <div className="comet-loader__bar" aria-hidden="true">
              <span
                className="comet-loader__bar-fill"
                style={{ width: `${effectivePct}%` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
