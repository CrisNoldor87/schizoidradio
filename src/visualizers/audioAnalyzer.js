/**
 * Motor DSP de análisis musical en tiempo real para Schizoid Radio.
 * Registra fielmente:
 * - Bajos (Sub-bass 25–110 Hz + Bass 110–300 Hz) y golpes de bombo (`punch`)
 * - Medios (300–2400 Hz: voces, guitarras, sintetizadores)
 * - Altos (2.4–16 kHz con compensación psicoacústica de brillo) y chispas de platillos/hi-hat (`spark`)
 * - Espectro logarítmico de 64 bandas + onda temporal de 64 muestras empaquetados
 *   tanto en Float32Array como en una textura 64x2 (LUMINANCE/RGBA) para shaders WebGL.
 */
export function createMusicAnalyzer() {
  const bandCount = 64;
  const smoothBins = new Float32Array(bandCount);
  const peaks = new Float32Array(bandCount);
  const waveFloat = new Float32Array(bandCount);
  // Textura RGBA 64x2 (fila 0 = espectro logarítmico, fila 1 = forma de onda)
  const texPixels = new Uint8Array(bandCount * 2 * 4);

  let rawFreqBuf = null;
  let rawWaveBuf = null;

  let smoothBass = 0;
  let smoothMids = 0;
  let smoothHighs = 0;
  let smoothEnergy = 0;

  let rollingBassAvg = 0.12;
  let rollingHighAvg = 0.08;
  let bassPunch = 0;
  let trebleSpark = 0;
  let audioTime = 0;
  let idlePhase = 0;

  function averageHzRange(freqData, sampleRate, minHz, maxHz) {
    const binCount = freqData.length;
    if (!binCount) return 0;
    const nyquist = sampleRate / 2;
    const start = Math.max(1, Math.floor((minHz / nyquist) * binCount));
    const end = Math.min(binCount - 1, Math.max(start, Math.ceil((maxHz / nyquist) * binCount)));

    let sum = 0;
    let peak = 0;
    let count = 0;
    for (let i = start; i <= end; i += 1) {
      const v = freqData[i] / 255;
      sum += v;
      if (v > peak) peak = v;
      count += 1;
    }
    if (count === 0) return 0;
    // Combinamos promedio + pico para capturar tanto cuerpo armónico como notas puntuales
    return (sum / count) * 0.65 + peak * 0.35;
  }

  function softCompress(val, gain = 1.0) {
    const boosted = Math.max(0, val * gain);
    return Math.min(1, 1 - Math.exp(-boosted * 2.15));
  }

  function update(analyser, isTunedIn, dt) {
    const safeDt = Math.min(0.08, Math.max(0.005, dt || 0.016));
    idlePhase += safeDt;

    let hasLiveSignal = false;
    let sampleRate = 48000;

    if (analyser && isTunedIn) {
      sampleRate = analyser.context?.sampleRate || 48000;
      if (!rawFreqBuf || rawFreqBuf.length !== analyser.frequencyBinCount) {
        rawFreqBuf = new Uint8Array(analyser.frequencyBinCount);
      }
      if (!rawWaveBuf || rawWaveBuf.length !== analyser.fftSize) {
        rawWaveBuf = new Uint8Array(analyser.fftSize);
      }

      analyser.getByteFrequencyData(rawFreqBuf);
      analyser.getByteTimeDomainData(rawWaveBuf);

      let energyCheck = 0;
      for (let i = 1; i < Math.min(160, rawFreqBuf.length); i += 2) {
        energyCheck += rawFreqBuf[i];
      }
      hasLiveSignal = energyCheck > 14;
    }

    let targetBass = 0;
    let targetMids = 0;
    let targetHighs = 0;

    if (hasLiveSignal && rawFreqBuf) {
      const sub = averageHzRange(rawFreqBuf, sampleRate, 28, 115);
      const lowBass = averageHzRange(rawFreqBuf, sampleRate, 115, 290);
      const lowMid = averageHzRange(rawFreqBuf, sampleRate, 290, 950);
      const highMid = averageHzRange(rawFreqBuf, sampleRate, 950, 2600);
      const presence = averageHzRange(rawFreqBuf, sampleRate, 2600, 6200);
      const brilliance = averageHzRange(rawFreqBuf, sampleRate, 6200, 15000);

      // Bajos con peso real en subgraves y bombo
      const rawBass = sub * 0.62 + lowBass * 0.38;
      targetBass = softCompress(rawBass, 1.32);

      // Medios musicales
      const rawMids = lowMid * 0.52 + highMid * 0.48;
      targetMids = softCompress(rawMids, 1.48);

      // Altos con pre-énfasis psicoacústico (+5 dB equivalente) para registrar hi-hats, platillos y brillo
      const rawHighs = presence * 0.54 + brilliance * 0.46;
      targetHighs = softCompress(rawHighs, 2.15);

      // Detector adaptativo de golpes de bajo (kick / drop)
      const bassDelta = targetBass - rollingBassAvg;
      rollingBassAvg += (targetBass - rollingBassAvg) * Math.min(1, safeDt * 3.8);
      if (bassDelta > 0.075) {
        bassPunch = Math.min(1, Math.max(bassPunch, bassDelta * 3.6));
      } else {
        bassPunch *= Math.pow(0.06, safeDt * 2.1);
      }

      // Detector adaptativo de transientes agudos (platillos / caja / rasgueos)
      const highDelta = targetHighs - rollingHighAvg;
      rollingHighAvg += (targetHighs - rollingHighAvg) * Math.min(1, safeDt * 4.5);
      if (highDelta > 0.055) {
        trebleSpark = Math.min(1, Math.max(trebleSpark, highDelta * 4.0));
      } else {
        trebleSpark *= Math.pow(0.04, safeDt * 2.6);
      }

      // 64 bandas logarítmicas (32 Hz -> 15,200 Hz)
      const minLog = Math.log(32);
      const maxLog = Math.log(15200);
      const nyquist = sampleRate / 2;

      for (let i = 0; i < bandCount; i += 1) {
        const t0 = i / bandCount;
        const t1 = (i + 1) / bandCount;
        const f0 = Math.exp(minLog + (maxLog - minLog) * t0);
        const f1 = Math.exp(minLog + (maxLog - minLog) * t1);

        const b0 = Math.max(1, Math.floor((f0 / nyquist) * rawFreqBuf.length));
        const b1 = Math.min(
          rawFreqBuf.length - 1,
          Math.max(b0, Math.ceil((f1 / nyquist) * rawFreqBuf.length))
        );

        let localMax = 0;
        let localSum = 0;
        for (let b = b0; b <= b1; b += 1) {
          const v = rawFreqBuf[b] / 255;
          localSum += v;
          if (v > localMax) localMax = v;
        }
        const avg = localSum / (b1 - b0 + 1);
        // Compensación progresiva hacia agudos para equilibrio visual de octavas
        const tilt = 1.0 + t0 * 0.95;
        const target = softCompress(avg * 0.55 + localMax * 0.45, tilt);

        const attack = target > smoothBins[i] ? 0.52 : 0.24;
        smoothBins[i] += (target - smoothBins[i]) * attack;

        if (smoothBins[i] > peaks[i]) {
          peaks[i] = smoothBins[i];
        } else {
          peaks[i] = Math.max(0.015, peaks[i] - safeDt * 0.65);
        }
      }

      // 64 muestras de forma de onda real
      if (rawWaveBuf && rawWaveBuf.length > 0) {
        const stride = rawWaveBuf.length / bandCount;
        for (let i = 0; i < bandCount; i += 1) {
          const idx = Math.min(rawWaveBuf.length - 1, Math.floor(i * stride));
          const sample = (rawWaveBuf[idx] - 128) / 128; // -1..1
          waveFloat[i] += (sample - waveFloat[i]) * 0.65;
        }
      }
    } else if (isTunedIn) {
      // Modo respaldo (si el navegador bloqueó CORS de Web Audio o hay silencio entre pistas)
      const beat = Math.pow(0.5 + 0.5 * Math.sin(idlePhase * 4.4), 3.0);
      targetBass = 0.24 + beat * 0.34;
      targetMids = 0.22 + 0.14 * Math.sin(idlePhase * 2.3 + 0.8);
      targetHighs = 0.18 + 0.16 * Math.abs(Math.sin(idlePhase * 6.8));
      bassPunch = beat * 0.45;
      trebleSpark = Math.pow(Math.abs(Math.sin(idlePhase * 7.5)), 4.0) * 0.38;

      for (let i = 0; i < bandCount; i += 1) {
        const norm = i / bandCount;
        const sim =
          (1 - norm * 0.45) *
          (0.2 + 0.22 * Math.sin(idlePhase * 3.1 + i * 0.32) + beat * (1 - norm) * 0.28);
        smoothBins[i] += (Math.max(0.03, Math.min(1, sim)) - smoothBins[i]) * 0.22;
        peaks[i] = Math.max(smoothBins[i], peaks[i] - safeDt * 0.45);
        waveFloat[i] =
          Math.sin(norm * Math.PI * 6 + idlePhase * 3.2) * 0.26 +
          Math.sin(norm * Math.PI * 14 - idlePhase * 2.1) * 0.12;
      }
    } else {
      // Estado en espera (antes de pulsar Sintonizar en vivo): respiración ambiental sutil
      targetBass = 0.08 + 0.035 * Math.sin(idlePhase * 1.1);
      targetMids = 0.07 + 0.03 * Math.cos(idlePhase * 0.9);
      targetHighs = 0.06 + 0.025 * Math.sin(idlePhase * 1.6 + 1.2);
      bassPunch *= 0.88;
      trebleSpark *= 0.88;

      for (let i = 0; i < bandCount; i += 1) {
        const norm = i / bandCount;
        const idleVal = 0.045 + 0.03 * (Math.sin(idlePhase * 0.85 + i * 0.26) + 1);
        smoothBins[i] += (idleVal - smoothBins[i]) * 0.12;
        peaks[i] = Math.max(smoothBins[i], peaks[i] - safeDt * 0.3);
        waveFloat[i] = Math.sin(norm * Math.PI * 4 + idlePhase * 1.2) * 0.07;
      }
    }

    // Ataque rápido en subidas y caída musical suave
    smoothBass += (targetBass - smoothBass) * (targetBass > smoothBass ? 0.56 : 0.22);
    smoothMids += (targetMids - smoothMids) * (targetMids > smoothMids ? 0.48 : 0.22);
    smoothHighs += (targetHighs - smoothHighs) * (targetHighs > smoothHighs ? 0.58 : 0.26);

    const instantEnergy = smoothBass * 0.46 + smoothMids * 0.3 + smoothHighs * 0.24;
    smoothEnergy += (instantEnergy - smoothEnergy) * 0.35;

    // El reloj musical acelera con la energía y los golpes de bombo
    const speedFactor = isTunedIn
      ? 0.55 + smoothEnergy * 1.85 + bassPunch * 1.15
      : 0.38;
    audioTime += safeDt * speedFactor;

    // Empaquetamos fila 0 (espectro 0..255) y fila 1 (onda centrada en 128)
    for (let i = 0; i < bandCount; i += 1) {
      const specByte = Math.max(0, Math.min(255, Math.round(smoothBins[i] * 255)));
      const p0 = i * 4;
      texPixels[p0] = specByte;
      texPixels[p0 + 1] = specByte;
      texPixels[p0 + 2] = specByte;
      texPixels[p0 + 3] = 255;

      const waveByte = Math.max(
        0,
        Math.min(255, Math.round((waveFloat[i] * 0.5 + 0.5) * 255))
      );
      const p1 = (bandCount + i) * 4;
      texPixels[p1] = waveByte;
      texPixels[p1 + 1] = waveByte;
      texPixels[p1 + 2] = waveByte;
      texPixels[p1 + 3] = 255;
    }

    return {
      hasLiveSignal,
      bass: smoothBass,
      mids: smoothMids,
      highs: smoothHighs,
      energy: smoothEnergy,
      punch: bassPunch,
      spark: trebleSpark,
      audioTime,
      smoothBins,
      peaks,
      waveSamples: waveFloat,
      texPixels,
      texWidth: bandCount,
      texHeight: 2,
    };
  }

  return { update };
}
