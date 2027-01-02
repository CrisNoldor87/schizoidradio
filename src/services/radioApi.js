const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function resolveApiUrl(relativeOrAbsolute) {
  if (!relativeOrAbsolute) {
    return '';
  }
  if (/^https?:\/\//i.test(relativeOrAbsolute)) {
    return relativeOrAbsolute;
  }
  const normalized = relativeOrAbsolute.startsWith('/')
    ? relativeOrAbsolute
    : `/${relativeOrAbsolute}`;
  return `${API_BASE}${normalized}`;
}

export function getBroadcastEventsUrl() {
  return resolveApiUrl('/api/broadcast/events');
}

async function parseJsonResponse(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || `Error del servidor (${response.status})`);
    error.status = response.status;
    error.code = payload.code || null;
    error.missing = payload.missing || [];
    throw error;
  }
  return payload;
}

function estimateTrackDuration(sizeBytes = 0, mimeType = '') {
  const rateByMime = {
    'audio/mpeg': 24_000,
    'audio/mp4': 18_000,
    'audio/aac': 18_000,
    'audio/ogg': 20_000,
    'audio/opus': 16_000,
    'audio/flac': 112_500,
    'audio/wav': 176_400,
  };
  const rate = rateByMime[mimeType] || 24_000;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return 210;
  return Math.max(30, Math.min(3600, Math.round(sizeBytes / rate)));
}

function isReggaeName(name = '') {
  return /regg(?:ae|uea?|ue)/i.test(
    String(name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  );
}

export function buildClientFallbackSchedule(genres = [], fallbackGenre = 'General') {
  const clean = [...new Set(genres.map((g) => String(g || '').trim()).filter(Boolean))];
  const assigned = new Array(24).fill(fallbackGenre || 'General');

  if (clean.length > 0) {
    const reggae = clean.filter(isReggaeName);
    const others = clean.filter((g) => !isReggaeName(g));

    if (others.length === 0) {
      for (let h = 0; h < 24; h += 1) assigned[h] = reggae[h % reggae.length];
    } else if (reggae.length === 0) {
      for (let h = 0; h < 24; h += 1) assigned[h] = others[h % others.length];
      if (others.length >= 3 && assigned[23] === assigned[0]) {
        [assigned[22], assigned[23]] = [assigned[23], assigned[22]];
      }
    } else {
      const reggaeHours = others.length <= 22 ? [2, 14] : [14];
      const set = new Set(reggaeHours);
      reggaeHours.forEach((hr, idx) => {
        assigned[hr] = reggae[idx % reggae.length];
      });
      let cursor = 0;
      for (let h = 0; h < 24; h += 1) {
        if (set.has(h)) continue;
        assigned[h] = others[cursor % others.length];
        cursor += 1;
      }
      if (others.length >= 3 && assigned[23] === assigned[0]) {
        [assigned[22], assigned[23]] = [assigned[23], assigned[22]];
      }
    }
  }

  const dailySchedule = assigned.map((genre, hour) => {
    const startLabel = `${String(hour).padStart(2, '0')}:00`;
    const endLabel = `${String((hour + 1) % 24).padStart(2, '0')}:00`;
    return {
      slotNumber: hour + 1,
      hour,
      startLabel,
      endLabel,
      rangeLabel: `${startLabel} – ${endLabel}`,
      genre,
      isReggae: isReggaeName(genre),
    };
  });

  const nowDate = new Date();
  const hour = nowDate.getHours();
  const progressPct = Math.round(((nowDate.getMinutes() * 60 + nowDate.getSeconds()) / 3600) * 100);
  const currentSlot = {
    ...dailySchedule[hour],
    activeGenre: dailySchedule[hour].genre,
    effectiveGenre: dailySchedule[hour].genre,
    mode: 'schedule_24h',
    progressPct,
  };
  const nextSlot = dailySchedule[(hour + 1) % 24];

  return { dailySchedule, currentSlot, nextSlot };
}

function buildFallbackBroadcastFromTracks(tracksPayload) {
  const tracks = Array.isArray(tracksPayload?.tracks) ? tracksPayload.tracks : [];
  const genres = Array.isArray(tracksPayload?.genres) ? tracksPayload.genres : [];
  const serverTimeMs = Date.now();
  const fallbackSchedule = buildClientFallbackSchedule(genres);

  if (tracks.length === 0) {
    return {
      stationName: 'Schizoid Radio',
      live: false,
      fallbackMode: true,
      serverTimeMs,
      offsetSeconds: 0,
      remainingSeconds: 0,
      currentItem: null,
      nextItem: null,
      history: [],
      listenersCount: 1,
      totalTracks: 0,
      genres,
      ...fallbackSchedule,
      broadcastSettings: { activeGenre: 'SCHEDULE_24H', insertClipEveryNSongs: 0 },
    };
  }

  const activeGenre = fallbackSchedule.currentSlot.genre;
  const genrePool = tracks.filter((t) => t.genre === activeGenre);
  const effectiveTracks = genrePool.length > 0 ? genrePool : tracks;

  const durations = effectiveTracks.map((t) => estimateTrackDuration(t.size, t.mimeType));
  const totalCycleSec = durations.reduce((acc, d) => acc + d, 0);
  const nowSec = Math.floor(serverTimeMs / 1000) % totalCycleSec;

  let cursor = 0;
  let activeIdx = 0;
  let offsetSeconds = 0;
  for (let i = 0; i < effectiveTracks.length; i += 1) {
    if (nowSec < cursor + durations[i]) {
      activeIdx = i;
      offsetSeconds = nowSec - cursor;
      break;
    }
    cursor += durations[i];
  }

  const toItem = (idx) => {
    const t = effectiveTracks[idx];
    const dur = durations[idx];
    return {
      queueKey: `fallback-${t.id}`,
      type: 'track',
      id: t.id,
      title: t.title,
      artist: t.artist || '',
      album: t.album || '',
      year: t.year || null,
      genre: t.genre || 'General',
      streamUrl: t.streamUrl || `/api/stream/${encodeURIComponent(t.id)}`,
      durationSeconds: dur,
    };
  };

  const currentItem = toItem(activeIdx);
  const nextItem = toItem((activeIdx + 1) % effectiveTracks.length);
  const startedAtMs = serverTimeMs - offsetSeconds * 1000;

  return {
    stationName: 'Schizoid Radio',
    live: true,
    fallbackMode: true,
    serverTimeMs,
    startedAtMs,
    endsAtMs: startedAtMs + currentItem.durationSeconds * 1000,
    offsetSeconds,
    remainingSeconds: Math.max(0, currentItem.durationSeconds - offsetSeconds),
    currentItem,
    nextItem,
    history: [],
    listenersCount: 1,
    totalTracks: tracks.length,
    genres,
    ...fallbackSchedule,
    broadcastSettings: { activeGenre: 'SCHEDULE_24H', insertClipEveryNSongs: 0 },
  };
}

export async function fetchBroadcastNow() {
  const response = await fetch(resolveApiUrl('/api/broadcast/now'), {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  // Respaldo automático si el backend aún corre la versión anterior sin /api/broadcast/now
  if (response.status === 404) {
    const tracksRes = await fetch(resolveApiUrl('/api/tracks'), {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    const tracksData = await parseJsonResponse(tracksRes);
    return buildFallbackBroadcastFromTracks(tracksData);
  }

  return parseJsonResponse(response);
}

export async function syncTrackDuration(itemId, durationSeconds) {
  if (!itemId || !Number.isFinite(durationSeconds) || durationSeconds < 1) {
    return null;
  }
  try {
    const response = await fetch(resolveApiUrl('/api/broadcast/sync-duration'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ itemId, durationSeconds }),
    });
    if (!response.ok) {
      return null;
    }
    return response.json();
  } catch {
    return null;
  }
}

export async function adminLogin(username, password) {
  const response = await fetch(resolveApiUrl('/api/admin/login'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ username, password }),
  });
  return parseJsonResponse(response);
}

export async function fetchAdminMe(token) {
  const response = await fetch(resolveApiUrl('/api/admin/me'), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  return parseJsonResponse(response);
}

export async function fetchAdminClips(token) {
  const response = await fetch(resolveApiUrl('/api/admin/clips'), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  return parseJsonResponse(response);
}

export async function fetchAdminBroadcastState(token) {
  const response = await fetch(resolveApiUrl('/api/admin/broadcast/state'), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });
  return parseJsonResponse(response);
}

export async function uploadAdminClip(token, { file, title, category, durationSeconds, notes, enabled = true }) {
  const formData = new FormData();
  formData.append('file', file);
  if (title) formData.append('title', title);
  if (category) formData.append('category', category);
  if (Number.isFinite(durationSeconds) && durationSeconds > 0) {
    formData.append('durationSeconds', String(durationSeconds));
  }
  if (notes) formData.append('notes', notes);
  formData.append('enabled', enabled ? 'true' : 'false');

  const response = await fetch(resolveApiUrl('/api/admin/clips'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });
  return parseJsonResponse(response);
}

export async function updateAdminClip(token, clipId, patch) {
  const response = await fetch(resolveApiUrl(`/api/admin/clips/${encodeURIComponent(clipId)}`), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(patch),
  });
  return parseJsonResponse(response);
}

export async function deleteAdminClip(token, clipId) {
  const response = await fetch(resolveApiUrl(`/api/admin/clips/${encodeURIComponent(clipId)}`), {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJsonResponse(response);
}

export async function updateBroadcastConfig(token, patch) {
  const response = await fetch(resolveApiUrl('/api/admin/broadcast/config'), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(patch),
  });
  return parseJsonResponse(response);
}

export async function adminSkipBroadcast(token) {
  const response = await fetch(resolveApiUrl('/api/admin/broadcast/skip'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJsonResponse(response);
}

export async function adminTriggerClip(token, clipId, mode = 'next') {
  const response = await fetch(resolveApiUrl('/api/admin/broadcast/trigger-clip'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ clipId, mode }),
  });
  return parseJsonResponse(response);
}

export async function adminRefreshLibrary(token) {
  const response = await fetch(resolveApiUrl('/api/admin/broadcast/refresh-library'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJsonResponse(response);
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '—';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exp;
  return `${value.toFixed(exp === 0 ? 0 : 1)} ${units[exp]}`;
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatAudioBadge(mimeType = '', fileName = '') {
  const extMatch = /\.([a-zA-Z0-9]+)$/.exec(fileName);
  if (extMatch) {
    return extMatch[1].toUpperCase();
  }
  if (mimeType.includes('/')) {
    return mimeType.split('/')[1].replace('mpeg', 'MP3').toUpperCase();
  }
  return 'AUDIO';
}
