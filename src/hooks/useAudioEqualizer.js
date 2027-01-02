import { useCallback, useEffect, useRef, useState } from 'react';

export const EQ_BANDS = [
  { id: '60', label: '60Hz', freq: 60, type: 'lowshelf' },
  { id: '170', label: '170Hz', freq: 170, type: 'peaking' },
  { id: '350', label: '350Hz', freq: 350, type: 'peaking' },
  { id: '1k', label: '1kHz', freq: 1000, type: 'peaking' },
  { id: '3.5k', label: '3.5kHz', freq: 3500, type: 'peaking' },
  { id: '8k', label: '8kHz', freq: 8000, type: 'peaking' },
  { id: '14k', label: '14kHz', freq: 14000, type: 'highshelf' },
];

export const EQ_PRESETS = {
  flat: { label: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0] },
  metal: { label: 'Metal', gains: [5, 3, -3, -2, 4, 5, 4] },
  postpunk: { label: 'Post Punk', gains: [3, 4, 1, -1, 3, 4, 2] },
  rock: { label: 'Rock', gains: [4, 2, -1, 1, 3, 4, 2] },
  vaporwave: { label: 'Vaporwave', gains: [6, 3, 1, -2, 0, 3, 5] },
  vocal: { label: 'Vocal / Cuñas', gains: [-3, -1, 2, 5, 4, 1, -1] },
};

const STORAGE_KEY = 'schizoid_radio_eq_v1';

function loadSavedEq() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { gains: [...EQ_PRESETS.flat.gains], enabled: true, preset: 'flat' };
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.gains) && parsed.gains.length === EQ_BANDS.length) {
      return {
        gains: parsed.gains.map((v) => Math.max(-12, Math.min(12, Number(v) || 0))),
        enabled: parsed.enabled !== false,
        preset: typeof parsed.preset === 'string' ? parsed.preset : 'custom',
      };
    }
  } catch {
    // noop
  }
  return { gains: [...EQ_PRESETS.flat.gains], enabled: true, preset: 'flat' };
}

export function useAudioEqualizer(audioRef) {
  const initial = loadSavedEq();
  const [gains, setGains] = useState(initial.gains);
  const [eqEnabled, setEqEnabled] = useState(initial.enabled);
  const [activePreset, setActivePreset] = useState(initial.preset);
  const [graphReady, setGraphReady] = useState(false);

  const gainsRef = useRef(gains);
  gainsRef.current = gains;
  const eqEnabledRef = useRef(eqEnabled);
  eqEnabledRef.current = eqEnabled;

  const audioCtxRef = useRef(null);
  const filtersRef = useRef([]);
  const analyserRef = useRef(null);
  const boundElementRef = useRef(null);

  const resetAudioGraph = useCallback(() => {
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    filtersRef.current = [];
    analyserRef.current = null;
    boundElementRef.current = null;
    setGraphReady(false);
  }, []);

  const resumeIfNeeded = useCallback(() => {
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
  }, []);

  const ensureAudioGraph = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl || typeof window === 'undefined') {
      return false;
    }

    // No conectar Web Audio si el elemento actual está en modo respaldo sin crossOrigin
    if (!audioEl.crossOrigin) {
      return false;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return false;
    }

    if (!audioCtxRef.current || boundElementRef.current !== audioEl) {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
      try {
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(audioEl);
        const filters = EQ_BANDS.map((band, index) => {
          const filter = ctx.createBiquadFilter();
          filter.type = band.type;
          filter.frequency.value = band.freq;
          if (band.type === 'peaking') {
            filter.Q.value = 1.15;
          }
          filter.gain.value = eqEnabledRef.current ? gainsRef.current[index] : 0;
          return filter;
        });

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.62;
        analyser.minDecibels = -92;
        analyser.maxDecibels = -12;

        let currentNode = source;
        for (const filter of filters) {
          currentNode.connect(filter);
          currentNode = filter;
        }
        currentNode.connect(analyser);
        analyser.connect(ctx.destination);

        audioCtxRef.current = ctx;
        boundElementRef.current = audioEl;
        filtersRef.current = filters;
        analyserRef.current = analyser;
        setGraphReady(true);
      } catch {
        return false;
      }
    }

    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }

    return true;
  }, [audioRef]);

  useEffect(() => {
    const filters = filtersRef.current;
    const ctx = audioCtxRef.current;
    if (!ctx || filters.length !== EQ_BANDS.length) {
      return;
    }

    const now = ctx.currentTime;
    filters.forEach((filter, idx) => {
      const targetGain = eqEnabled ? gains[idx] : 0;
      filter.gain.setTargetAtTime(targetGain, now, 0.025);
    });
  }, [gains, eqEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ gains, enabled: eqEnabled, preset: activePreset })
      );
    } catch {
      // noop
    }
  }, [gains, eqEnabled, activePreset]);

  const setBandGain = useCallback((index, value) => {
    const clamped = Math.max(-12, Math.min(12, Number(value)));
    setGains((prev) => {
      const next = [...prev];
      next[index] = clamped;
      return next;
    });
    setActivePreset('custom');
  }, []);

  const applyPreset = useCallback((presetKey) => {
    const preset = EQ_PRESETS[presetKey];
    if (!preset) {
      return;
    }
    setGains([...preset.gains]);
    setActivePreset(presetKey);
    setEqEnabled(true);
  }, []);

  const resetEq = useCallback(() => {
    applyPreset('flat');
  }, [applyPreset]);

  const toggleEq = useCallback(() => {
    setEqEnabled((prev) => !prev);
  }, []);

  return {
    gains,
    eqEnabled,
    activePreset,
    graphReady,
    analyserRef,
    ensureAudioGraph,
    resumeIfNeeded,
    resetAudioGraph,
    setBandGain,
    applyPreset,
    resetEq,
    toggleEq,
  };
}
