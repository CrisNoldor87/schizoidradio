import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchAdminMe,
  fetchBroadcastNow,
  getBroadcastEventsUrl,
  resolveApiUrl,
  syncTrackDuration,
} from './services/radioApi.js';
import { useAudioEqualizer } from './hooks/useAudioEqualizer.js';
import { GhostFibersBackground } from './components/GhostFibersBackground.jsx';
import { Header } from './components/Header.jsx';
import { LiveBroadcastDeck } from './components/LiveBroadcastDeck.jsx';
import { AdminPanel } from './components/AdminPanel.jsx';

const ADMIN_TOKEN_KEY = 'schizoid_admin_token';
const DRIFT_TOLERANCE_SECONDS = 8;
const DRIFT_COOLDOWN_MS = 15_000;

export default function App() {
  const audioRef = useRef(null);
  const broadcastStateRef = useRef(null);
  const isTunedInRef = useRef(false);
  const clockOffsetRef = useRef(0);
  const currentQueueKeyRef = useRef(null);
  const reportedDurationKeyRef = useRef(null);
  const pendingInitialSeekRef = useRef(false);
  const lastDriftSeekAtRef = useRef(0);

  const [broadcastState, setBroadcastState] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isTunedIn, setIsTunedIn] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [streamError, setStreamError] = useState('');
  const [useCorsAudio, setUseCorsAudio] = useState(true);

  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [activeView, setActiveView] = useState('radio'); // 'radio' | 'admin'

  const [adminToken, setAdminToken] = useState(() => sessionStorage.getItem(ADMIN_TOKEN_KEY) || '');
  const [adminUser, setAdminUser] = useState(null);

  const equalizer = useAudioEqualizer(audioRef);

  const computeLiveOffset = useCallback((state) => {
    if (!state?.currentItem || !state.startedAtMs) {
      return 0;
    }
    const estimatedServerNow = Date.now() + clockOffsetRef.current;
    const elapsed = Math.max(0, (estimatedServerNow - state.startedAtMs) / 1000);
    const maxSafe = Math.max(0, (state.currentItem.durationSeconds || 0) - 0.5);
    return maxSafe > 0 ? Math.min(elapsed, maxSafe) : elapsed;
  }, []);

  const applyBroadcastState = useCallback(
    (incoming) => {
      if (!incoming) {
        return;
      }
      if (typeof incoming.serverTimeMs === 'number') {
        clockOffsetRef.current = incoming.serverTimeMs - Date.now();
      }
      broadcastStateRef.current = incoming;
      setBroadcastState(incoming);
      setElapsedSeconds(computeLiveOffset(incoming));
      setError(null);
      setIsLoading(false);
    },
    [computeLiveOffset]
  );

  const refreshBroadcastNow = useCallback(async () => {
    try {
      const state = await fetchBroadcastNow();
      applyBroadcastState(state);
      return state;
    } catch (err) {
      setError({
        message: err.message || 'No se pudo conectar con la señal de Schizoid Radio.',
        code: err.code || null,
      });
      setIsLoading(false);
      return null;
    }
  }, [applyBroadcastState]);

  // Carga y reproduce el elemento actual de forma única y sin dobles .load()
  const loadAndPlayLiveItem = useCallback(
    (state, { forceReload = false } = {}) => {
      const audio = audioRef.current;
      const item = state?.currentItem;
      if (!audio || !item) {
        return;
      }

      const streamUrl = resolveApiUrl(item.streamUrl);
      const isNewQueueItem = currentQueueKeyRef.current !== item.queueKey;

      if (!isNewQueueItem && !forceReload && audio.src) {
        if (audio.paused && isTunedInRef.current) {
          audio.play().catch(() => {});
        }
        return;
      }

      currentQueueKeyRef.current = item.queueKey;
      pendingInitialSeekRef.current = true;
      lastDriftSeekAtRef.current = Date.now();
      setStreamError('');
      setIsBuffering(true);

      if (useCorsAudio) {
        equalizer.ensureAudioGraph();
      }

      audio.src = streamUrl;
      audio.load();

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          if (err?.name === 'AbortError') {
            return;
          }
          setIsBuffering(false);
          if (err?.name === 'NotAllowedError') {
            isTunedInRef.current = false;
            setIsTunedIn(false);
            setStreamError('El navegador bloqueó el audio. Pulsa "Sintonizar en vivo" de nuevo.');
          }
        });
      }
    },
    [equalizer, useCorsAudio]
  );

  // Validar token admin guardado en sessionStorage
  useEffect(() => {
    if (!adminToken) {
      setAdminUser(null);
      return;
    }
    fetchAdminMe(adminToken)
      .then((res) => {
        setAdminUser(res.user || { username: 'admin72' });
      })
      .catch(() => {
        sessionStorage.removeItem(ADMIN_TOKEN_KEY);
        setAdminToken('');
        setAdminUser(null);
      });
  }, [adminToken]);

  // Carga inicial + suscripción SSE en tiempo real + respaldo periódico
  useEffect(() => {
    refreshBroadcastNow();

    let eventSource = null;
    try {
      eventSource = new EventSource(getBroadcastEventsUrl());

      eventSource.addEventListener('broadcast_update', (event) => {
        try {
          const payload = JSON.parse(event.data);
          applyBroadcastState(payload);
        } catch {
          // noop
        }
      });

      eventSource.addEventListener('listeners', (event) => {
        try {
          const { listenersCount } = JSON.parse(event.data);
          setBroadcastState((prev) => {
            if (!prev) return prev;
            const next = { ...prev, listenersCount };
            broadcastStateRef.current = next;
            return next;
          });
        } catch {
          // noop
        }
      });

      eventSource.addEventListener('heartbeat', (event) => {
        try {
          const { serverTimeMs, listenersCount } = JSON.parse(event.data);
          if (typeof serverTimeMs === 'number') {
            clockOffsetRef.current = serverTimeMs - Date.now();
          }
          if (typeof listenersCount === 'number') {
            setBroadcastState((prev) => {
              if (!prev) return prev;
              const next = { ...prev, listenersCount };
              broadcastStateRef.current = next;
              return next;
            });
          }
        } catch {
          // noop
        }
      });
    } catch {
      // fallback polling cubrirá la sincronización
    }

    const fallbackInterval = window.setInterval(() => {
      refreshBroadcastNow();
    }, 25_000);

    return () => {
      window.clearInterval(fallbackInterval);
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [refreshBroadcastNow, applyBroadcastState]);

  // Cuando cambia la pista en el servidor (SSE o respaldo) y el oyente está sintonizado
  const activeQueueKey = broadcastState?.currentItem?.queueKey || null;
  useEffect(() => {
    if (!isTunedInRef.current || !activeQueueKey) {
      return;
    }
    if (currentQueueKeyRef.current !== activeQueueKey && broadcastStateRef.current) {
      loadAndPlayLiveItem(broadcastStateRef.current);
    }
  }, [activeQueueKey, loadAndPlayLiveItem]);

  // Si caemos al modo respaldo sin crossOrigin, reanudar reproducción automáticamente
  useEffect(() => {
    if (!useCorsAudio && isTunedInRef.current && broadcastStateRef.current?.currentItem) {
      loadAndPlayLiveItem(broadcastStateRef.current, { forceReload: true });
    }
  }, [useCorsAudio, loadAndPlayLiveItem]);

  // Reloj visual en vivo (250 ms) y autocorrección de deriva con enfriamiento seguro
  useEffect(() => {
    const timer = window.setInterval(() => {
      const state = broadcastStateRef.current;
      if (!state?.currentItem) {
        return;
      }

      const liveOffset = computeLiveOffset(state);
      setElapsedSeconds(liveOffset);

      // En modo respaldo cliente (si backend aún no tiene /broadcast/now), avanzar al terminar
      if (state.fallbackMode && state.endsAtMs && Date.now() >= state.endsAtMs) {
        refreshBroadcastNow();
        return;
      }

      const audio = audioRef.current;
      if (
        isTunedInRef.current &&
        audio &&
        !audio.paused &&
        !audio.seeking &&
        audio.readyState >= 3 &&
        Number.isFinite(audio.duration) &&
        audio.duration > 3 &&
        Date.now() - lastDriftSeekAtRef.current > DRIFT_COOLDOWN_MS &&
        Math.abs(audio.currentTime - liveOffset) > DRIFT_TOLERANCE_SECONDS
      ) {
        lastDriftSeekAtRef.current = Date.now();
        audio.currentTime = Math.min(liveOffset, Math.max(0, audio.duration - 1));
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [computeLiveOffset, refreshBroadcastNow]);

  // Aplicar volumen / silencio al elemento <audio>
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    audio.volume = volume;
    audio.muted = isMuted;
  }, [volume, isMuted, useCorsAudio]);

  const handleTuneToggle = () => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (isTunedInRef.current) {
      isTunedInRef.current = false;
      currentQueueKeyRef.current = null;
      pendingInitialSeekRef.current = false;
      setIsTunedIn(false);
      setIsBuffering(false);
      setStreamError('');
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      return;
    }

    // Sintonización SÍNCRONA dentro del clic para respetar la política de autoplay
    isTunedInRef.current = true;
    setIsTunedIn(true);
    setStreamError('');

    const currentState = broadcastStateRef.current;
    if (currentState?.currentItem) {
      loadAndPlayLiveItem(currentState, { forceReload: true });
    } else {
      refreshBroadcastNow().then((latest) => {
        if (latest?.currentItem && isTunedInRef.current) {
          loadAndPlayLiveItem(latest, { forceReload: true });
        }
      });
    }
  };

  const handleResync = async () => {
    const latest = await refreshBroadcastNow();
    if (latest?.currentItem && isTunedInRef.current) {
      loadAndPlayLiveItem(latest, { forceReload: true });
    }
  };

  const handleLoadedMetadata = () => {
    const audio = audioRef.current;
    const state = broadcastStateRef.current;
    const item = state?.currentItem;
    if (!audio || !item) {
      return;
    }

    if (
      !state.fallbackMode &&
      Number.isFinite(audio.duration) &&
      audio.duration >= 1 &&
      reportedDurationKeyRef.current !== item.queueKey
    ) {
      reportedDurationKeyRef.current = item.queueKey;
      syncTrackDuration(item.id, audio.duration);
    }

    // Saltar una única vez al segundo exacto en vivo cuando el stream ya tiene metadatos
    if (pendingInitialSeekRef.current && isTunedInRef.current) {
      pendingInitialSeekRef.current = false;
      const liveOffset = computeLiveOffset(state);
      if (liveOffset >= 2 && Number.isFinite(audio.duration) && audio.duration > 3) {
        const clamped = Math.min(liveOffset, Math.max(0, audio.duration - 1));
        if (Math.abs(audio.currentTime - clamped) > 2) {
          lastDriftSeekAtRef.current = Date.now();
          audio.currentTime = clamped;
        }
      }
      if (audio.paused) {
        audio.play().catch(() => {});
      }
    }
  };

  const handleAudioEnded = () => {
    if (!isTunedInRef.current) {
      return;
    }
    const audio = audioRef.current;
    const state = broadcastStateRef.current;
    const item = state?.currentItem;

    if (!state?.fallbackMode && audio && item && Number.isFinite(audio.duration) && audio.duration >= 1) {
      syncTrackDuration(item.id, audio.duration).finally(() => {
        refreshBroadcastNow();
      });
    } else {
      refreshBroadcastNow();
    }
  };

  const handleAudioError = () => {
    if (!isTunedInRef.current) {
      return;
    }

    // Si falló con crossOrigin="anonymous" (ej. dominio preview), reintentamos sin crossOrigin
    if (useCorsAudio) {
      equalizer.resetAudioGraph();
      currentQueueKeyRef.current = null;
      setUseCorsAudio(false);
      return;
    }

    setIsBuffering(false);
    setStreamError('Interrupción temporal en el stream. Pulsa "Resincronizar" para reconectar.');
  };

  const handleLoginSuccess = (session) => {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, session.token);
    setAdminToken(session.token);
    setAdminUser(session.user);
  };

  const handleLogout = () => {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdminToken('');
    setAdminUser(null);
  };

  return (
    <div className="app-shell">
      <GhostFibersBackground active={isTunedIn} />

      {/* Elemento de audio global montado siempre para no cortar la radio al entrar a Admin */}
      <audio
        key={useCorsAudio ? 'audio-cors' : 'audio-direct'}
        ref={audioRef}
        crossOrigin={useCorsAudio ? 'anonymous' : undefined}
        preload="metadata"
        onLoadedMetadata={handleLoadedMetadata}
        onWaiting={() => {
          if (isTunedInRef.current) setIsBuffering(true);
        }}
        onPlaying={() => {
          setIsBuffering(false);
          setStreamError('');
          equalizer.resumeIfNeeded();
        }}
        onCanPlay={() => setIsBuffering(false)}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />

      <div className="app-container">
        <Header
          isTunedIn={isTunedIn}
          isLive={Boolean(broadcastState?.live) && !error}
          listenersCount={broadcastState?.listenersCount || 0}
          currentSlot={broadcastState?.currentSlot || null}
          activeView={activeView}
          isAdminAuthenticated={Boolean(adminToken)}
          onToggleView={() => setActiveView((view) => (view === 'admin' ? 'radio' : 'admin'))}
        />

        <main className="main-stack">
          {activeView === 'admin' ? (
            <AdminPanel
              token={adminToken}
              adminUser={adminUser}
              broadcastState={broadcastState}
              onLoginSuccess={handleLoginSuccess}
              onLogout={handleLogout}
              onBroadcastStateUpdated={applyBroadcastState}
            />
          ) : (
            <LiveBroadcastDeck
              broadcastState={broadcastState}
              elapsedSeconds={elapsedSeconds}
              isTunedIn={isTunedIn}
              isBuffering={isBuffering}
              isLoading={isLoading}
              error={error}
              streamError={streamError}
              volume={volume}
              isMuted={isMuted}
              onTuneToggle={handleTuneToggle}
              onResync={handleResync}
              onVolumeChange={(nextVol) => {
                setVolume(nextVol);
                if (nextVol > 0 && isMuted) {
                  setIsMuted(false);
                }
              }}
              onToggleMute={() => setIsMuted((prev) => !prev)}
              onRetry={refreshBroadcastNow}
              equalizer={equalizer}
            />
          )}
        </main>

        <footer className="radio-footer">
          <span>Schizoid Radio · Emisión Continua Sincronizada · React + Express + Google Drive API v3</span>
        </footer>
      </div>
    </div>
  );
}
