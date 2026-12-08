/*
 * SYK & DAN — configurazione del sito
 * ------------------------------------------------------------
 * Questo è l'unico file da modificare per:
 *   - aggiungere il link al profilo artista Spotify (pulsante "Segui");
 *   - aggiungere il file audio autorizzato di un brano;
 *   - aggiungere nuovi singoli (titolo, link, copertina, colori, media).
 *
 * Regole:
 *   - Lasciare `null` ciò che non è disponibile: il sito nasconde o
 *     adatta l'elemento, senza inventare nulla.
 *   - I percorsi sono relativi alla cartella `src/`.
 *   - Dopo ogni modifica: `npm run build` (il controllo segnala file mancanti).
 */

export const SITE = {
  artistName: 'Syk & Dan',

  // Profilo artista Spotify. NON fornito: resta null finché non è noto
  // l'URL reale (es. 'https://open.spotify.com/artist/XXXXXXXX').
  // Con null il pulsante "Segui" non viene mostrato.
  artistSpotifyUrl: null,

  // Brano mostrato se l'URL non ne indica uno (?brano=...).
  defaultTrack: 'bellissima',

  // Lunghezza dello scroll che controlla l'inserimento, in altezze schermo.
  scrollRunwayScreens: 2.4,
};

/*
 * Tempi delle clip: copiati da reference/bellissima.WEB_MEDIA.json.
 * La build verifica che coincidano.
 */
const BELLISSIMA_MEDIA = {
  // Colore del fondo incorporato nei fotogrammi (misurato in Chrome sui video decodificati:
  // nessun valore "matte" era presente in WEB_MEDIA.json).
  matte: '#17191a',
  width: 720,
  height: 960,
  fps: 24,
  scroll: {
    src: 'media/bellissima/meccanica_scroll.mp4',
    frames: 96,                 // 0..95
    lastSampleTimeSeconds: 95 / 24,
  },
  press: {
    src: 'media/bellissima/play_press.mp4',
    durationSeconds: 0.5,
    engagedAtSeconds: 8 / 24,   // il tasto arriva giù a ~0,333 s
  },
  loop: {
    src: 'media/bellissima/bobine_loop.mp4',
    durationSeconds: 2,
  },
  posterReady: 'media/bellissima/poster_ready.jpg',
  posterPlaying: 'media/bellissima/poster_playing.jpg',

  // Zona cliccabile allineata al tasto fisico Play (frazioni del fotogramma
  // 720x960, misurate sull'ultimo frame: tasto x 361-404, y 727-811).
  playHotspot: { cx: 382.5 / 720, cy: 769 / 960, w: 44 / 720, h: 84 / 960 },
};

export const TRACKS = {
  bellissima: {
    title: 'Bellissima',
    spotifyUrl: 'https://open.spotify.com/track/1tgtoEXbBjlDPf69GlzIrl',
    cover: null,                // copertina non fornita
    colors: { accent: '#B65C7C' },
    // I video riportano già l'etichetta "Bellissima": usarli solo qui.
    media: BELLISSIMA_MEDIA,
    audio: {
      // Anteprima audio AUTORIZZATA dagli artisti. Ancora non disponibile.
      // Per attivarla: copiare il file in src/audio/ e scrivere es.
      //   src: 'audio/bellissima-anteprima.m4a'
      // (AAC .m4a o .mp3; consigliati 30-60 s, 128-192 kbps).
      src: null,
      // Da quale secondo del file far partire l'anteprima.
      startAtSeconds: 0,
      // Durata massima dell'anteprima (null = fino alla fine del file).
      maxDurationSeconds: null,
      // Volume iniziale 0..1
      volume: 0.9,
    },
  },

  '1000-motivi': {
    title: '1000 Motivi',
    spotifyUrl: 'https://open.spotify.com/track/3XbjOYjz0u4kHh3yYip5pd',
    cover: null,
    colors: { accent: '#B9B7B2' },
    // Nessun video dedicato: i video esistenti sono etichettati
    // "Bellissima", quindi qui si usa lo stato neutro (solo link).
    media: null,
    audio: { src: null, startAtSeconds: 0, maxDurationSeconds: null, volume: 0.9 },
  },
};
