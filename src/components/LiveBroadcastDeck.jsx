import { useEffect, useRef, useState } from 'react';
import { buildClientFallbackSchedule, formatDuration } from '../services/radioApi.js';
import { CometDialLoader } from './CometDialLoader.jsx';
import { DigitalEqualizer } from './DigitalEqualizer.jsx';
import { ReflectiveGlassCard } from './ReflectiveGlassCard.jsx';
import { SlotViewer } from './SlotViewer.jsx';
import { SpectrumVisualizer } from './SpectrumVisualizer.jsx';

function formatPublicHistorySubline(item) {
  if (!item) return '';
  if (item.type === 'clip') {
    return 'Schizoid Radio';
  }
  const parts = [];
  if (item.artist) parts.push(item.artist);
  if (item.album) {
    parts.push(item.year ? `${item.album} (${item.year})` : item.album);
  }
  return parts.join(' · ') || item.genre || 'Schizoid Radio';
}

export function LiveBroadcastDeck({
  broadcastState,
  elapsedSeconds,
  isTunedIn,
  isBuffering,
  isLoading,
  error,
  streamError,
  volume,
  isMuted,
  onTuneToggle,
  onResync,
  onVolumeChange,
  onToggleMute,
  onRetry,
  equalizer,
}) {
  const current = broadcastState?.currentItem || null;
  const next = broadcastState?.nextItem || null;
  const history = broadcastState?.history || [];
  const duration = current?.durationSeconds || 0;
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (elapsedSeconds / duration) * 100)) : 0;

  const isClipOnAir = current?.type === 'clip';
  const isOnline = Boolean(broadcastState?.live) && !error;

  const fallbackSlots =
    !broadcastState?.currentSlot && current
      ? buildClientFallbackSchedule(
          broadcastState?.genres || (current.genre ? [current.genre] : []),
          current.genre || 'General'
        )
      : null;

  const currentSlot = broadcastState?.currentSlot || fallbackSlots?.currentSlot || null;
  const nextSlot = broadcastState?.nextSlot || fallbackSlots?.nextSlot || null;
  const dailySchedule = broadcastState?.dailySchedule || fallbackSlots?.dailySchedule || [];

  // Si el servidor tardó en despertar (> 1.2s), mostramos brevemente el 100% antes de abrir la consola
  const mountTimeRef = useRef(Date.now());
  const [holdingComplete, setHoldingComplete] = useState(false);
  const wasWaitingWakeupRef = useRef(Boolean(isLoading && !current));

  useEffect(() => {
    if (isLoading && !current) {
      wasWaitingWakeupRef.current = true;
      return undefined;
    }

    if (wasWaitingWakeupRef.current && current) {
      wasWaitingWakeupRef.current = false;
      const waitedMs = Date.now() - mountTimeRef.current;
      if (waitedMs >= 1200) {
        setHoldingComplete(true);
        const timer = window.setTimeout(() => {
          setHoldingComplete(false);
        }, 380);
        return () => window.clearTimeout(timer);
      }
    }
    return undefined;
  }, [isLoading, current]);

  const showWakeupLoader = (isLoading && !current) || holdingComplete;

  if (error) {
    return (
      <ReflectiveGlassCard
        badge="SCHIZOID RADIO · EMISIÓN EN VIVO"
        status="OFFLINE"
        isActive={false}
        isOnline={false}
      >
        <div className="state-card state-card--error" role="alert">
          <h3>
            {error.code === 'DRIVE_NOT_CONFIGURED'
              ? 'Señal en mantenimiento'
              : 'No se pudo sincronizar la señal de Schizoid Radio'}
          </h3>
          <p>{error.message}</p>
          <button type="button" className="btn btn--primary" onClick={onRetry}>
            Reintentar sintonía
          </button>
        </div>
      </ReflectiveGlassCard>
    );
  }

  return (
    <div className="broadcast-layout">
      <ReflectiveGlassCard
        badge="SCHIZOID RADIO · SEÑAL EN VIVO"
        status={
          isOnline
            ? isTunedIn
              ? isBuffering
                ? 'BUFFERING'
                : 'EN LÍNEA · ON AIR'
              : 'EN LÍNEA'
            : 'OFFLINE'
        }
        isActive={isTunedIn}
        isOnline={isOnline}
      >
        {showWakeupLoader ? (
          <div className="broadcast-loader-stage">
            <CometDialLoader
              size={128}
              ticks={36}
              showWakeupProgress
              wakeupDurationMs={17000}
              completed={holdingComplete}
              label="Conectando con Schizoid Radio"
            />
          </div>
        ) : (
          <div className="broadcast-hero">
            <SpectrumVisualizer
              analyserRef={equalizer.analyserRef}
              isOnline={isOnline}
              isTunedIn={isTunedIn}
              isBuffering={isBuffering}
              isLoading={isLoading}
              currentTrack={current}
              currentSlot={currentSlot}
              elapsedSeconds={elapsedSeconds}
              durationSeconds={duration}
              volume={volume}
              isMuted={isMuted}
              onTuneToggle={onTuneToggle}
              onVolumeChange={onVolumeChange}
              onToggleMute={onToggleMute}
            />

            <div className="broadcast-info">
              <div className="broadcast-info__topline">
                <span className={`type-chip ${isClipOnAir ? 'type-chip--studio' : 'type-chip--music'}`}>
                  {isClipOnAir ? 'SCHIZOID RADIO · EN ANTENA' : 'AL AIRE AHORA'}
                </span>
                {current?.genre && !isClipOnAir && (
                  <span className="tag tag--purple">{current.genre}</span>
                )}
              </div>

              <div className="track-identity">
                <h2 className="broadcast-title">
                  {current ? current.title : 'Esperando señal de emisión'}
                </h2>
                {current && (
                  <p className="broadcast-artist">
                    {isClipOnAir
                      ? 'Schizoid Radio'
                      : current.artist || 'Artista desconocido'}
                  </p>
                )}
              </div>

              {/* Solo información editorial estándar de radios online (Álbum y Año) */}
              {current && !isClipOnAir && (current.album || current.year) && (
                <div className="track-credits" aria-label="Información del lanzamiento">
                  {current.album && (
                    <span className="credit-pill">
                      <span className="credit-pill__k">Álbum</span>
                      <span className="credit-pill__v">{current.album}</span>
                    </span>
                  )}
                  {current.year && (
                    <span className="credit-pill">
                      <span className="credit-pill__k">Año</span>
                      <span className="credit-pill__v">{current.year}</span>
                    </span>
                  )}
                </div>
              )}

              {/* Barra de progreso SOLO LECTURA */}
              <div className="live-timeline" aria-label="Progreso en vivo de la emisión">
                <div className="live-timeline__bar-wrap">
                  <div className="live-timeline__bar">
                    <div
                      className="live-timeline__fill"
                      style={{ width: `${progressPct}%` }}
                    />
                    <span
                      className="live-timeline__cursor"
                      style={{ left: `${progressPct}%` }}
                      aria-hidden="true"
                    />
                  </div>
                </div>
                <div className="live-timeline__meta">
                  <span>{formatDuration(elapsedSeconds)}</span>
                  <span className="live-timeline__sync-label live-timeline__sync-label--full">
                    ● TRANSMISIÓN EN LÍNEA
                  </span>
                  <span className="live-timeline__sync-label live-timeline__sync-label--short">
                    ● EN LÍNEA
                  </span>
                  <span>{duration > 0 ? formatDuration(duration) : '--:--'}</span>
                </div>
              </div>

              {/* Controles del receptor de radio */}
              <div className="receiver-controls">
                <button
                  type="button"
                  className={`btn btn--tune ${isTunedIn ? 'btn--tune-live' : ''}`}
                  onClick={onTuneToggle}
                  disabled={!current}
                >
                  <span className="btn--tune__dot" aria-hidden="true" />
                  {isTunedIn ? 'Desconectar señal' : 'Sintonizar en vivo'}
                </button>

                <div className="volume-dock">
                  <button
                    type="button"
                    className="btn btn--icon"
                    onClick={onToggleMute}
                    aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
                    title={isMuted ? 'Activar sonido' : 'Silenciar'}
                  >
                    {isMuted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={isMuted ? 0 : volume}
                    onChange={(event) => onVolumeChange(Number(event.target.value))}
                    aria-label="Volumen del receptor"
                    className="volume-slider"
                  />
                  <span className="volume-readout">
                    {Math.round((isMuted ? 0 : volume) * 100)}%
                  </span>
                </div>

                {isTunedIn && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--compact"
                    onClick={onResync}
                    title="Resincronizar con la señal en vivo"
                  >
                    Resincronizar
                  </button>
                )}
              </div>

              {streamError && (
                <p className="inline-alert inline-alert--error" role="alert">
                  {streamError}
                </p>
              )}
            </div>
          </div>
        )}

        {!showWakeupLoader && currentSlot && (
          <SlotViewer
            currentSlot={currentSlot}
            nextSlot={nextSlot}
            dailySchedule={dailySchedule}
            isOnline={isOnline}
          />
        )}

        <DigitalEqualizer
          isTunedIn={isTunedIn}
          gains={equalizer.gains}
          eqEnabled={equalizer.eqEnabled}
          activePreset={equalizer.activePreset}
          analyserRef={equalizer.analyserRef}
          onBandChange={equalizer.setBandGain}
          onApplyPreset={equalizer.applyPreset}
          onToggleEq={equalizer.toggleEq}
          onResetEq={equalizer.resetEq}
        />
      </ReflectiveGlassCard>

      <section className="schedule-grid" aria-label="Programación de la emisora">
        <div className="schedule-card">
          <div className="schedule-card__header">
            <span className="schedule-card__eyebrow">PRÓXIMO EN ANTENA</span>
            <h3>A continuación</h3>
          </div>

          {next ? (
            <div className="up-next-box">
              <div className="up-next-box__badges">
                {next.genre && next.type !== 'clip' && (
                  <span className="tag tag--purple">{next.genre}</span>
                )}
                {next.type === 'clip' && (
                  <span className="tag tag--red">Schizoid Radio</span>
                )}
                {next.year && next.type !== 'clip' && (
                  <span className="tag">{next.year}</span>
                )}
              </div>
              <p className="up-next-box__title">{next.title}</p>
              <p className="up-next-box__artist">
                {next.type === 'clip'
                  ? 'Schizoid Radio'
                  : next.artist || 'Artista desconocido'}
              </p>
              {next.album && next.type !== 'clip' && (
                <p className="up-next-box__sub">{next.album}</p>
              )}
            </div>
          ) : (
            <p className="muted-copy">Preparando siguiente pista en rotación…</p>
          )}
        </div>

        <div className="schedule-card">
          <div className="schedule-card__header">
            <span className="schedule-card__eyebrow">HISTORIAL RECIENTE</span>
            <h3>Recién sonó</h3>
          </div>

          {history.length === 0 ? (
            <p className="muted-copy">
              Las canciones recientes aparecerán conforme avance la emisión en vivo.
            </p>
          ) : (
            <ul className="history-list" role="list">
              {history.slice(0, 8).map((item, idx) => (
                <li className="history-row" key={`${item.queueKey || item.id}-${idx}`}>
                  <span className="history-row__idx">{String(idx + 1).padStart(2, '0')}</span>
                  <div className="history-row__info">
                    <span className="history-row__title">{item.title}</span>
                    <span className="history-row__sub">{formatPublicHistorySubline(item)}</span>
                  </div>
                  {item.genre && (
                    <span className={`tag ${item.type === 'clip' ? 'tag--red' : 'tag--purple'}`}>
                      {item.type === 'clip' ? 'Emisora' : item.genre}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
