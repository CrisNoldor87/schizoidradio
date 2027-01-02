import { useCallback, useRef } from 'react';

/**
 * Superficie inspirada en React Bits `components/reflective-card`,
 * combinando acabado metálico cepillado reactivo al cursor + cristal transparente (glassmorphism)
 * para dejar brillar el fondo Ghost Fibers detrás del panel de reproducción.
 */
export function ReflectiveGlassCard({
  children,
  className = '',
  badge = 'SCHIZOID UNIT // CH-01',
  status = 'LIVE SYNC',
  isActive = false,
  isOnline = true,
}) {
  const cardRef = useRef(null);
  const rafRef = useRef(0);

  const handlePointerMove = useCallback((event) => {
    const el = cardRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));

    // Inclinación 3D sutil para mantener cómodos botones y faders del EQ
    const tiltX = (0.5 - py) * 3.8;
    const tiltY = (px - 0.5) * 4.2;
    const angle = Math.atan2(py - 0.5, px - 0.5) * (180 / Math.PI) + 125;

    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
    }

    rafRef.current = window.requestAnimationFrame(() => {
      el.style.setProperty('--mx', `${(px * 100).toFixed(2)}%`);
      el.style.setProperty('--my', `${(py * 100).toFixed(2)}%`);
      el.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
      el.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
      el.style.setProperty('--sheen-angle', `${angle.toFixed(1)}deg`);
      el.style.setProperty('--glare-opacity', '1');
    });
  }, []);

  const handlePointerLeave = useCallback(() => {
    const el = cardRef.current;
    if (!el) return;
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
    }
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '25%');
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--sheen-angle', '128deg');
    el.style.setProperty('--glare-opacity', '0.42');
  }, []);

  return (
    <div className="reflective-stage">
      <section
        ref={cardRef}
        className={`reflective-card ${isActive ? 'reflective-card--active' : ''} ${className}`}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-label="Consola de transmisión en vivo"
      >
        {/* Capas ópticas metálicas y de cristal transparente */}
        <div className="reflective-card__metal-grain" aria-hidden="true" />
        <div className="reflective-card__sheen" aria-hidden="true" />
        <div className="reflective-card__rim" aria-hidden="true" />

        {/* Cabecera metálica sutil estilo Reflective Card */}
        <div className="reflective-card__chrome-bar">
          <span className="reflective-card__badge">{badge}</span>
          <span
            className={`reflective-card__status ${
              isOnline ? 'reflective-card__status--online' : 'reflective-card__status--offline'
            }`}
          >
            <span className="reflective-card__status-dot" aria-hidden="true" />
            {status}
          </span>
        </div>

        <div className="reflective-card__content">{children}</div>
      </section>
    </div>
  );
}
