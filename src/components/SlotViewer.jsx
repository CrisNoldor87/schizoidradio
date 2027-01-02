import { useState } from 'react';

export function SlotViewer({
  currentSlot,
  nextSlot,
  dailySchedule = [],
  isOnline = false,
}) {
  const [showScheduleGrid, setShowScheduleGrid] = useState(false);

  if (!currentSlot) {
    return null;
  }

  const slotCode = String(currentSlot.slotNumber || (currentSlot.hour ?? 0) + 1).padStart(2, '0');
  const displayGenre = currentSlot.activeGenre || currentSlot.genre || 'General';
  const rangeLabel =
    currentSlot.rangeLabel || `${currentSlot.startLabel || '00:00'} – ${currentSlot.endLabel || '01:00'}`;
  const progressPct = Number.isFinite(currentSlot.progressPct) ? currentSlot.progressPct : 0;

  return (
    <section className="slot-viewer" aria-label="Visor de franja horaria en transmisión">
      <div className="slot-viewer__bar">
        <div className="slot-viewer__main">
          <div className="slot-viewer__topline">
            <span
              className={`slot-viewer__witness ${
                isOnline ? 'slot-viewer__witness--online' : 'slot-viewer__witness--offline'
              }`}
            >
              <span className="slot-viewer__dot" aria-hidden="true" />
              FRANJA {slotCode}/24
            </span>
            <span className="slot-viewer__hours">{rangeLabel}</span>
            {currentSlot.mode === 'manual_genre' && (
              <span className="tag tag--purple">Fijada en Cabina</span>
            )}
            {currentSlot.mode === 'all_genres' && (
              <span className="tag">Mezcla Libre</span>
            )}
          </div>

          <div className="slot-viewer__title-row">
            <span className="slot-viewer__kicker">Género de la franja actual:</span>
            <strong className="slot-viewer__genre">{displayGenre}</strong>
          </div>

          <div className="slot-viewer__subrow">
            <div className="slot-viewer__track" aria-hidden="true">
              <span
                className="slot-viewer__track-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {nextSlot && (
              <span className="slot-viewer__next">
                Siguiente ({nextSlot.startLabel}): <strong>{nextSlot.genre}</strong>
              </span>
            )}
          </div>
        </div>

        {dailySchedule.length > 0 && (
          <button
            type="button"
            className="btn btn--ghost btn--compact slot-viewer__toggle"
            onClick={() => setShowScheduleGrid((prev) => !prev)}
            aria-expanded={showScheduleGrid}
          >
            {showScheduleGrid ? '▴ Ocultar 24 franjas' : '▾ Parrilla 24 franjas'}
          </button>
        )}
      </div>

      {showScheduleGrid && dailySchedule.length > 0 && (
        <div className="slot-grid-wrap">
          <div className="slot-grid" role="list" aria-label="Parrilla diaria de 24 franjas por género">
            {dailySchedule.map((slot) => {
              const isCurrent = slot.hour === currentSlot.hour;
              const num = String(slot.slotNumber || slot.hour + 1).padStart(2, '0');
              return (
                <div
                  key={slot.hour}
                  role="listitem"
                  className={`slot-cell ${isCurrent ? 'slot-cell--active' : ''}`}
                >
                  <div className="slot-cell__top">
                    <span className="slot-cell__num">F{num}</span>
                    <span className="slot-cell__time">
                      {slot.startLabel}–{slot.endLabel}
                    </span>
                  </div>
                  <div className="slot-cell__bottom">
                    <span className="slot-cell__genre">{slot.genre}</span>
                    {isCurrent && (
                      <span className="slot-cell__badge">EN CURSO</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
