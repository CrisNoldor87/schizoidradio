import { useCallback, useEffect, useState } from 'react';
import logoImg from '../assets/image/logo.png';
import { CometDialLoader } from './CometDialLoader.jsx';
import {
  adminLogin,
  adminRefreshLibrary,
  adminSkipBroadcast,
  adminTriggerClip,
  deleteAdminClip,
  fetchAdminBroadcastState,
  fetchAdminClips,
  formatAudioBadge,
  formatBytes,
  formatDuration,
  resolveApiUrl,
  updateAdminClip,
  updateBroadcastConfig,
  uploadAdminClip,
} from '../services/radioApi.js';

const CATEGORY_OPTIONS = [
  { id: 'connector', label: 'Conector entre canciones' },
  { id: 'jingle', label: 'Jingle / Identificador' },
  { id: 'ad', label: 'Publicidad / Cuña' },
  { id: 'utility', label: 'Audio de utilidad' },
];

function detectLocalAudioDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = 'metadata';

    const done = (val) => {
      URL.revokeObjectURL(url);
      resolve(val);
    };

    probe.onloadedmetadata = () => {
      const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : null;
      done(dur);
    };
    probe.onerror = () => done(null);
    probe.src = url;
  });
}

function TechMonitorItem({ label, item }) {
  if (!item) {
    return (
      <div className="tech-monitor-box">
        <span className="on-air-mini__label">{label}</span>
        <p className="muted-copy">Sin elemento activo</p>
      </div>
    );
  }

  return (
    <div className="tech-monitor-box">
      <div className="tech-monitor-box__top">
        <span className="on-air-mini__label">{label}</span>
        {item.metadataSource && (
          <span className="tag tag--verified">{item.metadataSource}</span>
        )}
      </div>

      <p className="on-air-mini__title">{item.title}</p>
      <p className="on-air-mini__sub">
        {item.artist || 'Artista desconocido'}
        {item.album ? ` · ${item.album}` : ''}
        {item.year ? ` (${item.year})` : ''}
      </p>

      <div className="tech-kv-list">
        {item.name && (
          <div className="tech-kv">
            <span>Archivo:</span>
            <code>{item.name}</code>
          </div>
        )}
        {item.folder && (
          <div className="tech-kv">
            <span>Ruta Drive:</span>
            <code>{item.folder}</code>
          </div>
        )}
        <div className="tech-kv-pills">
          <span className="tag tag--red">
            {item.quality || item.format || formatAudioBadge(item.mimeType, item.name)}
          </span>
          {item.size > 0 && <span className="tag">{formatBytes(item.size)}</span>}
          {item.trackNumber && <span className="tag">Pista #{item.trackNumber}</span>}
          <span className="tag">
            {formatDuration(item.durationSeconds)} ({item.durationConfirmed ? 'Exacta' : 'Estimada'})
          </span>
        </div>
      </div>
    </div>
  );
}

export function AdminPanel({
  token,
  adminUser,
  broadcastState,
  onLoginSuccess,
  onLogout,
  onBroadcastStateUpdated,
}) {
  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Admin dashboard state (con metadatos técnicos completos solo para Admin)
  const [adminState, setAdminState] = useState(null);
  const [clips, setClips] = useState([]);
  const [settings, setSettings] = useState({
    insertClipEveryNSongs: 2,
    enabledCategories: ['connector', 'jingle', 'ad', 'utility'],
    activeGenre: 'SCHEDULE_24H',
  });
  const [loadingClips, setLoadingClips] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Upload form state
  const [selectedFile, setSelectedFile] = useState(null);
  const [detectedDuration, setDetectedDuration] = useState(null);
  const [clipTitle, setClipTitle] = useState('');
  const [clipCategory, setClipCategory] = useState('connector');
  const [clipNotes, setClipNotes] = useState('');
  const [clipEnabled, setClipEnabled] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  const showNotice = useCallback((type, text) => {
    setFeedback({ type, text });
  }, []);

  const refreshAdminDiagnostics = useCallback(async () => {
    if (!token) return;
    try {
      const { state } = await fetchAdminBroadcastState(token);
      if (state) {
        setAdminState(state);
      }
    } catch {
      // noop
    }
  }, [token]);

  const loadAdminData = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoadingClips(true);
    try {
      const [clipsData, diagData] = await Promise.all([
        fetchAdminClips(token),
        fetchAdminBroadcastState(token).catch(() => ({ state: null })),
      ]);
      setClips(Array.isArray(clipsData.clips) ? clipsData.clips : []);
      if (clipsData.broadcastSettings) {
        setSettings(clipsData.broadcastSettings);
      }
      if (diagData?.state) {
        setAdminState(diagData.state);
      }
    } catch (err) {
      if (err.status === 401) {
        onLogout();
        setLoginError('Tu sesión expiró. Inicia sesión nuevamente.');
      } else {
        showNotice('error', err.message || 'No se pudieron cargar las grabaciones.');
      }
    } finally {
      setLoadingClips(false);
    }
  }, [token, onLogout, showNotice]);

  useEffect(() => {
    if (token) {
      loadAdminData();
    }
  }, [token, loadAdminData]);

  // Refrescar ficha técnica cuando cambia la pista activa en la radio
  const liveQueueKey = broadcastState?.currentItem?.queueKey;
  useEffect(() => {
    if (token && liveQueueKey) {
      refreshAdminDiagnostics();
    }
  }, [token, liveQueueKey, refreshAdminDiagnostics]);

  const applyNewAdminState = (state) => {
    if (!state) return;
    setAdminState(state);
    onBroadcastStateUpdated(state);
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const session = await adminLogin(username.trim(), password);
      setPassword('');
      onLoginSuccess(session);
    } catch (err) {
      setLoginError(err.message || 'Credenciales inválidas.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0] || null;
    setSelectedFile(file);
    setDetectedDuration(null);

    if (file) {
      if (!clipTitle.trim()) {
        const baseName = file.name.replace(/\.[^.]+$/, '');
        setClipTitle(baseName);
      }
      const duration = await detectLocalAudioDuration(file);
      setDetectedDuration(duration);
    }
  };

  const handleUploadSubmit = async (event) => {
    event.preventDefault();
    if (!selectedFile) {
      showNotice('error', 'Selecciona un archivo de audio antes de subir.');
      return;
    }

    setIsUploading(true);
    setFeedback(null);
    try {
      const { clip } = await uploadAdminClip(token, {
        file: selectedFile,
        title: clipTitle.trim(),
        category: clipCategory,
        durationSeconds: detectedDuration,
        notes: clipNotes.trim(),
        enabled: clipEnabled,
      });

      setClips((prev) => [clip, ...prev]);
      setSelectedFile(null);
      setDetectedDuration(null);
      setClipTitle('');
      setClipNotes('');
      setClipEnabled(true);
      const fileInput = document.getElementById('admin-clip-file-input');
      if (fileInput) {
        fileInput.value = '';
      }
      showNotice('success', `Grabación "${clip.title}" cargada y lista para emitir.`);
    } catch (err) {
      showNotice('error', err.message || 'Error al subir la grabación.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleToggleClipEnabled = async (clip) => {
    setBusyAction(`toggle-${clip.id}`);
    try {
      const { clip: updated } = await updateAdminClip(token, clip.id, {
        enabled: !clip.enabled,
      });
      setClips((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showNotice(
        'success',
        `"${updated.title}" ${updated.enabled ? 'activada' : 'pausada'} en rotación automática.`
      );
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteClip = async (clip) => {
    if (!window.confirm(`¿Eliminar definitivamente "${clip.title}"?`)) {
      return;
    }
    setBusyAction(`delete-${clip.id}`);
    try {
      await deleteAdminClip(token, clip.id);
      setClips((prev) => prev.filter((item) => item.id !== clip.id));
      showNotice('success', `Grabación "${clip.title}" eliminada.`);
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleTriggerClip = async (clip, mode) => {
    setBusyAction(`trigger-${mode}-${clip.id}`);
    try {
      const { state } = await adminTriggerClip(token, clip.id, mode);
      applyNewAdminState(state);
      showNotice(
        'success',
        mode === 'now'
          ? `"${clip.title}" salió AL AIRE ahora para todos los oyentes.`
          : `"${clip.title}" programada como A CONTINUACIÓN.`
      );
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveBroadcastConfig = async (event) => {
    event.preventDefault();
    setBusyAction('save-config');
    try {
      const { broadcastSettings, state } = await updateBroadcastConfig(token, settings);
      if (broadcastSettings) {
        setSettings(broadcastSettings);
      }
      applyNewAdminState(state);
      showNotice('success', 'Reglas de programación automática actualizadas.');
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleToggleCategoryInRotation = (catId) => {
    setSettings((prev) => {
      const exists = prev.enabledCategories.includes(catId);
      const nextCategories = exists
        ? prev.enabledCategories.filter((c) => c !== catId)
        : [...prev.enabledCategories, catId];
      return { ...prev, enabledCategories: nextCategories };
    });
  };

  const handleSkip = async () => {
    setBusyAction('skip');
    try {
      const { state } = await adminSkipBroadcast(token);
      applyNewAdminState(state);
      showNotice('success', 'Se avanzó a la siguiente pista para todos los oyentes.');
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleRefreshDrive = async () => {
    setBusyAction('refresh-drive');
    try {
      const { state } = await adminRefreshLibrary(token);
      applyNewAdminState(state);
      showNotice(
        'success',
        `Librería de Google Drive refrescada (${state?.totalTracks || 0} pistas indexadas).`
      );
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setBusyAction('');
    }
  };

  if (!token) {
    return (
      <section className="admin-login-shell" aria-label="Acceso de administrador">
        <div className="admin-login-card">
          <img src={logoImg} alt="Schizoid Radio" className="admin-login-card__logo" />
          <p className="brand-eyebrow">CONTROL DE CABINA</p>
          <h2>Acceso Administrador</h2>
          <p className="muted-copy">
            Inicia sesión para cargar conectores, jingles, publicidades y ver el diagnóstico técnico de emisión.
          </p>

          <form className="admin-form" onSubmit={handleLoginSubmit}>
            <label className="form-field">
              <span>Usuario</span>
              <input
                type="text"
                name="username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin72"
                required
              />
            </label>

            <label className="form-field">
              <span>Contraseña</span>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
                required
              />
            </label>

            {loginError && (
              <p className="inline-alert inline-alert--error" role="alert">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="btn btn--primary btn--full"
              disabled={isLoggingIn}
            >
              {isLoggingIn ? 'Verificando…' : 'Entrar a Cabina Admin'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  const effectiveState = adminState || broadcastState;
  const availableGenres = effectiveState?.genres || [];
  const filteredClips =
    categoryFilter === 'ALL'
      ? clips
      : clips.filter((clip) => clip.category === categoryFilter);

  return (
    <section className="admin-workspace" aria-label="Panel de control de Schizoid Radio">
      <div className="admin-topbar">
        <div>
          <span className="brand-eyebrow">CABINA DE CONTROL · SCHIZOID RADIO</span>
          <h2>Panel de Administrador</h2>
          <p className="muted-copy">
            Conectado como <strong>{adminUser?.username || 'admin72'}</strong> ·{' '}
            {effectiveState?.totalTracks !== undefined && (
              <>
                <strong>{effectiveState.totalTracks}</strong> pistas en catálogo Drive ·{' '}
              </>
            )}
            <strong>{effectiveState?.listenersCount || 0}</strong> oyentes conectados
            {effectiveState?.currentSlot && (
              <>
                {' '}
                · Franja{' '}
                <strong>
                  {String(effectiveState.currentSlot.slotNumber).padStart(2, '0')}/24
                </strong>{' '}
                ({effectiveState.currentSlot.rangeLabel}):{' '}
                <strong>
                  {effectiveState.currentSlot.activeGenre || effectiveState.currentSlot.genre}
                </strong>
              </>
            )}
          </p>
        </div>
        <div className="admin-topbar__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={handleSkip}
            disabled={busyAction === 'skip'}
          >
            {busyAction === 'skip' ? 'Saltando…' : '⏭ Saltar al aire'}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={handleRefreshDrive}
            disabled={busyAction === 'refresh-drive'}
          >
            {busyAction === 'refresh-drive' ? 'Refrescando Drive…' : '↻ Refrescar Drive'}
          </button>
          <button type="button" className="btn btn--danger" onClick={onLogout}>
            Cerrar sesión
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`inline-alert ${
            feedback.type === 'error' ? 'inline-alert--error' : 'inline-alert--success'
          }`}
          role="status"
        >
          {feedback.text}
        </div>
      )}

      {/* Monitor técnico exclusivo del administrador (oculto al público general) */}
      <div className="admin-card">
        <div className="admin-clips-head">
          <div>
            <span className="schedule-card__eyebrow">DIAGNÓSTICO INTERNO (SOLO ADMIN)</span>
            <h3>Ficha técnica de pistas en antena</h3>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--compact"
            onClick={refreshAdminDiagnostics}
          >
            Actualizar ficha
          </button>
        </div>

        <div className="tech-monitor-grid">
          <TechMonitorItem label="AL AIRE AHORA" item={effectiveState?.currentItem} />
          <TechMonitorItem label="A CONTINUACIÓN" item={effectiveState?.nextItem} />
        </div>
      </div>

      <div className="admin-grid">
        {/* Módulo 1: Subida de nuevas grabaciones */}
        <div className="admin-card">
          <div className="admin-card__head">
            <span className="schedule-card__eyebrow">MÓDULO DE CARGA</span>
            <h3>Subir conectores, jingles y cuñas</h3>
          </div>

          <form className="admin-form" onSubmit={handleUploadSubmit}>
            <label className="form-field">
              <span>Archivo de audio (.mp3, .wav, .ogg, .m4a, .flac — máx. 25 MB)</span>
              <input
                id="admin-clip-file-input"
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus,.webm"
                onChange={handleFileChange}
                required
              />
            </label>

            {selectedFile && (
              <div className="file-preview-pill">
                <span>{selectedFile.name}</span>
                <span>
                  {formatBytes(selectedFile.size)}
                  {detectedDuration ? ` · ${formatDuration(detectedDuration)}` : ''}
                </span>
              </div>
            )}

            <label className="form-field">
              <span>Nombre / Título de la grabación</span>
              <input
                type="text"
                value={clipTitle}
                onChange={(e) => setClipTitle(e.target.value)}
                placeholder="Ej: Conector Schizoid Nocturno #1"
                required
              />
            </label>

            <label className="form-field">
              <span>Categoría de emisión</span>
              <select
                value={clipCategory}
                onChange={(e) => setClipCategory(e.target.value)}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>Notas (opcional)</span>
              <input
                type="text"
                value={clipNotes}
                onChange={(e) => setClipNotes(e.target.value)}
                placeholder="Ej: Para transiciones de Metal / Post punk"
                maxLength={280}
              />
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={clipEnabled}
                onChange={(e) => setClipEnabled(e.target.checked)}
              />
              <span>Incluir automáticamente en la rotación de la emisora</span>
            </label>

            <button
              type="submit"
              className="btn btn--primary btn--full"
              disabled={isUploading}
            >
              {isUploading ? 'Subiendo audio…' : 'Cargar grabación al servidor'}
            </button>

            {isUploading && (
              <div className="admin-loader-inline">
                <CometDialLoader size={56} ticks={24} compact label="Subiendo grabación al servidor…" />
              </div>
            )}
          </form>
        </div>

        {/* Módulo 2: Programación automática de la emisión única */}
        <div className="admin-card">
          <div className="admin-card__head">
            <span className="schedule-card__eyebrow">AUTOMATIZACIÓN DE CABINA</span>
            <h3>Reglas de emisión continua</h3>
          </div>

          <form className="admin-form" onSubmit={handleSaveBroadcastConfig}>
            <label className="form-field">
              <span>Insertar conector / jingle cada cuántas canciones (0 = solo manual)</span>
              <input
                type="number"
                min="0"
                max="20"
                value={settings.insertClipEveryNSongs}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    insertClipEveryNSongs: Number.parseInt(e.target.value, 10) || 0,
                  }))
                }
              />
            </label>

            <div className="form-field">
              <span>Categorías habilitadas en rotación automática</span>
              <div className="checkbox-grid">
                {CATEGORY_OPTIONS.map((opt) => (
                  <label className="checkbox-row" key={opt.id}>
                    <input
                      type="checkbox"
                      checked={settings.enabledCategories.includes(opt.id)}
                      onChange={() => handleToggleCategoryInRotation(opt.id)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <label className="form-field">
              <span>Bloque musical activo en antena</span>
              <select
                value={settings.activeGenre}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, activeGenre: e.target.value }))
                }
              >
                <option value="SCHEDULE_24H">
                  Automático: 24 franjas por género (máx. 2 franjas Reggae)
                </option>
                <option value="ALL">Rotación libre: todos los géneros mezclados</option>
                {availableGenres.map((genre) => (
                  <option key={genre} value={genre}>
                    Forzar fijo: {genre}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              className="btn btn--primary btn--full"
              disabled={busyAction === 'save-config'}
            >
              {busyAction === 'save-config' ? 'Guardando…' : 'Guardar programación'}
            </button>
          </form>

          <p className="admin-storage-hint">
            <strong>Nota de producción (Render):</strong> las grabaciones se guardan en{' '}
            <code>CLIPS_STORAGE_DIR</code>. En Render Free el disco se reinicia al redesplegar; para
            persistencia permanente conecta un Persistent Disk o almacenamiento externo.
          </p>
        </div>
      </div>

      {/* Módulo 3: Biblioteca de cuñas, conectores y publicidades cargadas */}
      <div className="admin-card">
        <div className="admin-clips-head">
          <div>
            <span className="schedule-card__eyebrow">BANCO DE AUDIOS DE CABINA</span>
            <h3>Grabaciones cargadas ({clips.length})</h3>
          </div>

          <div className="genre-bar">
            <button
              type="button"
              className={`genre-pill ${categoryFilter === 'ALL' ? 'genre-pill--active' : ''}`}
              onClick={() => setCategoryFilter('ALL')}
            >
              Todas ({clips.length})
            </button>
            {CATEGORY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`genre-pill ${categoryFilter === opt.id ? 'genre-pill--active' : ''}`}
                onClick={() => setCategoryFilter(opt.id)}
              >
                {opt.label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        {loadingClips ? (
          <div className="admin-loader-center">
            <CometDialLoader size={74} ticks={28} label="Cargando banco de grabaciones…" />
          </div>
        ) : filteredClips.length === 0 ? (
          <div className="state-card">
            <h3>Aún no hay grabaciones en esta categoría</h3>
            <p>
              Usa el módulo de carga arriba para subir tus cuñas, conectores, jingles o publicidades
              y empezar a intercalarlos en la emisión de Schizoid Radio.
            </p>
          </div>
        ) : (
          <div className="clips-list">
            {filteredClips.map((clip) => (
              <article
                className={`clip-row ${!clip.enabled ? 'clip-row--muted' : ''}`}
                key={clip.id}
              >
                <div className="clip-row__main">
                  <div className="clip-row__badges">
                    <span className="tag tag--red">{clip.categoryLabel}</span>
                    <span className="tag">
                      {formatAudioBadge(clip.mimeType, clip.originalName)}
                    </span>
                    <span className="tag">{formatDuration(clip.durationSeconds)}</span>
                    <span className="tag">{formatBytes(clip.size)}</span>
                    <span className={`tag ${clip.enabled ? 'tag--purple' : ''}`}>
                      {clip.enabled ? 'En rotación' : 'Pausado'}
                    </span>
                  </div>

                  <h4 className="clip-row__title">{clip.title}</h4>
                  {clip.notes && <p className="clip-row__notes">{clip.notes}</p>}

                  <audio
                    className="clip-preview-audio"
                    controls
                    preload="none"
                    src={resolveApiUrl(clip.streamUrl)}
                  />
                </div>

                <div className="clip-row__actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--compact"
                    onClick={() => handleTriggerClip(clip, 'now')}
                    disabled={busyAction === `trigger-now-${clip.id}`}
                  >
                    Emitir ahora
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--compact"
                    onClick={() => handleTriggerClip(clip, 'next')}
                    disabled={busyAction === `trigger-next-${clip.id}`}
                  >
                    Poner siguiente
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--compact"
                    onClick={() => handleToggleClipEnabled(clip)}
                    disabled={busyAction === `toggle-${clip.id}`}
                  >
                    {clip.enabled ? 'Pausar rotación' : 'Activar rotación'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger btn--compact"
                    onClick={() => handleDeleteClip(clip)}
                    disabled={busyAction === `delete-${clip.id}`}
                  >
                    Eliminar
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
