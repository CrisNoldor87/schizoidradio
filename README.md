# Schizoid Radio — Frontend (`schizoid-radio`)

Aplicación web oficial de **Schizoid Radio** construida con **React 19 + Vite 6**, con estética corporativa en **negro, rojo y morado oscuro**. Consume exclusivamente el backend de emisión sincronizada para ofrecer una experiencia de **radio broadcasting en vivo**, **ecualizador digital de 7 bandas con analizador de espectro en tiempo real** y **Cabina Admin** para subir y programar conectores, jingles, publicidades y audios de utilidad.

---

## Funcionalidades principales

- **Identidad corporativa y efectos visuales optimizados (inspirados en React Bits):**
  - **Fondo `GhostFibersBackground`:** shader WebGL ligero de fibras luminosas torsionadas en negro/rojo/morado oscuro (escala 0.65×, tope 28 FPS y pausa automática al cambiar de pestaña para mínimo consumo).
  - **Panel `ReflectiveGlassCard`:** cristal transparente (*glassmorphism* que deja pasar el fondo *Ghost Fibers*) combinado con superficie metálica cepillada, inclinación 3D sutil y brillo especular reactivo al cursor.
  - **Visualizador musical `SpectrumVisualizer` (15 escenas):** sistema DSP de alta resolución (`FFT 1024`) que registra **bajos** (subgraves + golpes de bombo), **medios** y **altos** (compensación psicoacústica + chispas de platillos/agudos) para gobernar 14 shaders WebGL inspirados en React Bits (*Light Tunnel*, *Gradient Waves*, *Molten Metal*, *Sliced Waves*, *Web Threads*, *Topography*, *Plasma Wave*, *Soft Aurora*, *Light Pillar*, *Lightning*, *Balatro*, *Crystalized Ball*, *Aero Shards* y *Ghost Fibers*) más **Plasma Orbital** en la posición 15, con selector directo y botón **⤢ Ampliar** a pantalla completa.
  - **Loaders `CometDialLoader`:** dial circular con estela tipo cometa y temporizador progresivo escalado de `0%` a `100%` sobre la ventana de despertar del servidor (`15–18 s`).
  - **Testigo de estado:** azul verdoso (`#2ef2ce`) para señal **EN LÍNEA / ON AIR** y rojo (`#ff1e3c`) para **OFFLINE**.
- **Programación diaria de 24 franjas por género (`SlotViewer`):**
  - Visor en tiempo real de la franja horaria activa (`01/24` a `24/24`), género en emisión, barra de avance de la hora, siguiente franja y parrilla desplegable de 24 horas (máximo 2 franjas de Reggae y distribución uniforme del resto).
- **Emisión continua única (Live Broadcasting):**
  - El oyente no controla la reproducción (no puede elegir pistas, adelantar, retroceder ni pausar en diferido).
  - Un único botón **Sintonizar en vivo / Desconectar señal** conecta el receptor al segundo exacto de la señal maestra del servidor mediante **SSE** (`/api/broadcast/events`), con autocorrección de deriva, barra de progreso en vivo de solo lectura, control de volumen, **A continuación** y bitácora **Recién sonó**.
- **Ecualizador digital de 7 bandas y analizador de espectro (`Web Audio API`):**
  - Procesamiento real en tiempo real con 7 filtros `BiquadFilterNode` (`60Hz`, `170Hz`, `350Hz`, `1kHz`, `3.5kHz`, `8kHz`, `14kHz`, rango `-12 dB` a `+12 dB`).
  - Analizador de espectro digital por segmentos con *peak-hold* en `<canvas>` (`AnalyserNode`).
  - Presets incluidos (`Flat`, `Metal`, `Post Punk`, `Rock`, `Vaporwave`, `Vocal / Cuñas`), interruptor `EQ: ON / BYPASS`, botón `Reset 0 dB` y persistencia en `localStorage`.
- **Cabina Admin protegida por login en el backend:**
  - Acceso mediante credenciales validadas contra `POST /api/admin/login` (la radio continúa sonando sin cortes mientras gestionas la cabina).
  - **Módulo de carga de archivos:** subida de conectores, jingles, publicidades y audios de utilidad con detección automática de duración.
  - **Control de emisión en vivo:** disparar grabaciones al instante (*Emitir ahora*) o en cola (*Poner siguiente*), configurar cada cuántas canciones suena un conector/jingle, filtrar bloque de género, saltar pista al aire y refrescar Google Drive.

---

## Estructura del proyecto

```text
├── .env.example                      # VITE_API_URL y VITE_PROXY_TARGET
├── .gitignore                        # Ignora node_modules/, dist/ y .env locales
├── index.html                        # Documento base ("Schizoid Radio — Live Broadcast")
├── package.json                      # React 19, Vite 6 y scripts dev/build/preview
├── vite.config.js                    # Proxy /api -> backend local durante desarrollo
├── public/
│   └── favicon.svg                   # Favicon en negro, rojo y morado oscuro
└── src/
    ├── main.jsx                      # Punto de entrada React
    ├── App.jsx                       # Sincronización SSE, reloj maestro, <audio> global y vistas
    ├── index.css                     # Sistema de diseño Schizoid Radio (negro/rojo/morado oscuro)
    ├── assets/image/logo.png         # Logo oficial de Schizoid Radio
    ├── hooks/
    │   └── useAudioEqualizer.js      # Grafo Web Audio API (7 bandas + AnalyserNode + presets)
    ├── visualizers/
    │   ├── audioAnalyzer.js          # Motor DSP de bajos, medios, altos, golpes y textura 64x2
    │   └── visualizerScenes.js       # 14 shaders WebGL React Bits + catálogo de 15 escenas
    ├── services/
    │   └── radioApi.js               # Cliente REST/SSE para broadcast, streams y API admin
    └── components/
        ├── Header.jsx                # Logo, testigo EN LÍNEA (azul verdoso) / OFFLINE (rojo), franja activa y Cabina Admin
        ├── GhostFibersBackground.jsx # Fondo WebGL Ghost Fibers optimizado para bajo consumo
        ├── ReflectiveGlassCard.jsx   # Panel de cristal transparente + acabado metálico reflectivo
        ├── SpectrumVisualizer.jsx    # Visualizador generativo sin logo + modo inmersivo pantalla completa
        ├── SlotViewer.jsx            # Visor de franja horaria actual y parrilla diaria de 24 franjas por género
        ├── CometDialLoader.jsx       # Loader circular Comet Dial con progreso 0–100% de despertar (15–18 s)
        ├── LiveBroadcastDeck.jsx     # Consola pública limpia (estándar radio online), línea de tiempo e historial
        ├── DigitalEqualizer.jsx      # Controles del ecualizador digital de 7 bandas, presets y medidores LED
        └── AdminPanel.jsx            # Login admin, ficha técnica interna de pistas, cargador y automatización
```

---

## Variables de entorno

| Variable | Entorno | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `VITE_API_URL` | Producción (Vercel) | `""` (vacío) | URL pública del backend en Render, sin barra final |
| `VITE_PROXY_TARGET` | Desarrollo local | `http://localhost:3001` | Destino del proxy `/api` durante `npm run dev` |

---

## Desarrollo local y despliegue en Vercel

```bash
npm install
npm run dev       # http://localhost:5173 (requiere backend en puerto 3001)
npm run build     # Genera dist/ para producción
npm run preview   # Previsualiza el build de producción
```

En **Vercel**, define `VITE_API_URL=https://<tu-backend>.onrender.com`, asegura que tu dominio de Vercel figure en `CORS_ORIGIN` del backend en **Render** y ejecuta **Redeploy**.
