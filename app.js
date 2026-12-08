/*
 * SYK & DAN — logica del lettore
 * Stati: loading → inserting ⇄ ready → pressing → playing ⇄ paused (→ ended) · error
 *
 *  - Lo scroll controlla SOLO meccanica_scroll.mp4 (negli stati inserting/ready),
 *    impostando currentTime dentro requestAnimationFrame: il video non viene mai
 *    lasciato scorrere da solo.
 *  - play_press.mp4 parte soltanto da un tocco reale (pannello o tasto sul lettore).
 *  - Dopo il tocco lo scroll non tocca più i video: muovere la pagina non riavvia nulla.
 */
import { SITE, TRACKS } from './config.js';
import { PreviewAudio } from './audio.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const params = new URLSearchParams(location.search);

const trackId = (params.get('brano') || SITE.defaultTrack).toLowerCase();
const track = TRACKS[trackId] || TRACKS[SITE.defaultTrack];
const media = track.media;

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let staticMode = reduceMotion.matches || params.has('statico');

// ---------- elementi ----------
const runway = $('#runway');
const stage = $('#stage');
const viewer = $('#viewer');
const poster = $('#poster');
const vScroll = $('#vScroll');
const vPress = $('#vPress');
const vLoop = $('#vLoop');
const hotspot = $('#hotspot');
const playBtn = $('#playBtn');
const pauseBtn = $('#pauseBtn');
const muteBtn = $('#muteBtn');
const volume = $('#volume');
const unlockBtn = $('#unlockBtn');
const playStatus = $('#playStatus');
const playNote = $('#playNote');
const announcer = $('#announcer');
const loadBar = $('#loadBar');

// ---------- stato ----------
let state = 'loading';
let visualFallback = false;  // true quando press/loop sono sostituiti dal poster
let audioProblem = null;     // null | 'blocked' | 'error'

function setState(next, opts = {}) {
  if (state === next && !opts.force) return;
  state = next;
  root.dataset.state = next;
  hotspot.hidden = next !== 'ready';
  updatePlayingPanel();
  const msg = {
    inserting: '',
    ready: `Cassetta pronta. Premi Play per ascoltare ${track.title}.`,
    playing: audio.available && !audioProblem ? `In riproduzione: ${track.title}.` : 'Prova visiva in corso, senza audio.',
    paused: 'In pausa.',
    ended: 'Anteprima terminata.',
    error: $('#errorText').textContent,
  }[next];
  if (msg) announcer.textContent = msg;
}

// ---------- testi e link dalla configurazione ----------
function applyConfig() {
  document.title = `${SITE.artistName} — ${track.title}`;
  root.style.setProperty('--accent', track.colors?.accent || '#B65C7C');
  root.style.setProperty('--runway-screens', String(SITE.scrollRunwayScreens || 2.4));
  if (media) {
    root.style.setProperty('--matte', media.matte);
    document.querySelector('meta[name="theme-color"]').setAttribute('content', media.matte);
    const h = media.playHotspot;
    viewer.style.setProperty('--hx', h.cx); viewer.style.setProperty('--hy', h.cy);
    viewer.style.setProperty('--hw', h.w); viewer.style.setProperty('--hh', h.h);
  }
  document.querySelectorAll('[data-track-title]').forEach((el) => { el.textContent = track.title; });
  document.querySelectorAll('[data-spotify]').forEach((a) => {
    a.href = track.spotifyUrl;
    a.addEventListener('click', () => { if (state === 'playing') togglePause(); });
  });
  hotspot.setAttribute('aria-label', `Premi il tasto Play del lettore per ascoltare ${track.title}`);
  $('[data-audio-note]').hidden = Boolean(track.audio?.src);

  // elenco singoli
  const list = $('#singlesList');
  for (const [id, t] of Object.entries(TRACKS)) {
    const li = document.createElement('li');
    const title = document.createElement('span');
    title.className = 'single-title';
    title.style.setProperty('--c', t.colors?.accent || '');
    const dot = document.createElement('span'); dot.className = 'dot'; dot.setAttribute('aria-hidden', 'true');
    title.append(dot, t.title);
    const a = document.createElement('a');
    a.className = 'single-link';
    a.href = t.spotifyUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.textContent = 'Ascolta su Spotify ↗';
    a.setAttribute('aria-label', `Ascolta ${t.title} su Spotify`);
    if (id === trackId) li.setAttribute('aria-current', 'true');
    li.append(title, a);
    list.append(li);
  }
  const follow = $('#followLink');
  if (SITE.artistSpotifyUrl) { follow.href = SITE.artistSpotifyUrl; follow.hidden = false; }
}

// ---------- audio ----------
const audio = new PreviewAudio(track.audio, {
  onEnded: () => { if (state === 'playing') { vLoop.pause(); setState('ended'); } },
  onBlocked: () => { audioProblem = 'blocked'; updatePlayingPanel(); },
  onRunning: () => { if (audioProblem === 'blocked') { audioProblem = null; updatePlayingPanel(); } },
  onError: () => { audioProblem = 'error'; updatePlayingPanel(); },
});

function updatePlayingPanel() {
  const hasAudio = audio.available && audioProblem !== 'error';
  muteBtn.hidden = !hasAudio;
  volume.hidden = !hasAudio || /iPhone|iPad/.test(navigator.userAgent); // su iOS si usano i tasti fisici
  unlockBtn.hidden = audioProblem !== 'blocked';
  pauseBtn.dataset.paused = String(state === 'paused' || state === 'ended');
  pauseBtn.setAttribute('aria-label', state === 'playing' ? 'Pausa' : (state === 'ended' ? 'Riascolta' : 'Riprendi'));

  let status = 'In riproduzione';
  let note = '';
  if (state === 'paused') status = 'In pausa';
  if (state === 'ended') status = 'Anteprima terminata';
  if (!audio.available) {
    if (state === 'playing') status = 'Prova visiva';
    note = 'L’anteprima audio autorizzata non è ancora disponibile: nessuna musica in riproduzione. Ascolta il brano su Spotify.';
  } else if (audioProblem === 'blocked') {
    note = 'Il browser ha bloccato l’audio. Tocca “Attiva audio”.';
  } else if (audioProblem === 'error') {
    note = 'Anteprima audio non disponibile in questo momento. Puoi ascoltare il brano su Spotify.';
  } else if (state !== 'ended') {
    note = `Anteprima di ${track.title}`;
  }
  if (visualFallback && state !== 'ended') note = (note ? note + ' ' : '') + '(animazione non disponibile: immagine statica)';
  playStatus.textContent = status;
  playNote.textContent = note;
}

// ---------- livelli visivi ----------
// Ordine di sovrapposizione: inserimento < pressione < loop < poster.
// Un livello resta visibile SOTTO quello successivo: i fotogrammi di raccordo
// coincidono, quindi un eventuale fotogramma non ancora disegnato lascia
// vedere un'immagine identica invece di un vuoto (niente flash).
const videoOrder = [vScroll, vPress, vLoop];
function showLayer(el) {
  const top = el === poster ? -1 : videoOrder.indexOf(el);
  videoOrder.forEach((v, i) => v.classList.toggle('is-active', el !== poster && i <= top));
  poster.classList.toggle('is-active', el === poster);
  for (const l of [poster, ...videoOrder]) l.classList.toggle('is-top', l === el);
}

/** Chiama cb quando un fotogramma del video è stato davvero presentato. */
function onFirstFrame(video, cb) {
  let done = false;
  const fire = () => { if (!done) { done = true; cb(); } };
  if ('requestVideoFrameCallback' in video) {
    video.requestVideoFrameCallback(() => fire());
    setTimeout(fire, 600);                      // rete di sicurezza
  } else {
    // senza rVFC: attende che il tempo avanzi davvero oltre il primo frame
    const onTime = () => { if (video.currentTime > 0.03) { video.removeEventListener('timeupdate', onTime); fire(); } };
    video.addEventListener('timeupdate', onTime);
    setTimeout(fire, 400);
  }
}

// ---------- scrubbing guidato dallo scroll ----------
const fps = media?.fps || 24;
const lastFrame = (media?.scroll.frames || 96) - 1;
// Si chiede il CENTRO del fotogramma: (f + 0,5)/fps. L'ultimo è 95,5/24 ≈ 3,979 s,
// dentro l'ultimo campione (95/24) e prima della fine del file.
const frameTime = (f) => (f + 0.5) / fps;

const scrub = { smooth: 0, requested: -1, shown: -1, raf: 0 };

function scrollProgress() {
  const r = runway.getBoundingClientRect();
  const total = runway.offsetHeight - stage.offsetHeight;
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, -r.top / total));
}

function wake() { if (!scrub.raf) scrub.raf = requestAnimationFrame(tick); }

function tick() {
  scrub.raf = 0;
  if (state !== 'inserting' && state !== 'ready') return;
  const p = scrollProgress();
  const k = 0.25;                                   // morbidezza: segue lo scroll, non lo anticipa
  scrub.smooth += (p - scrub.smooth) * k;
  if (Math.abs(p - scrub.smooth) < 0.002) scrub.smooth = p;
  const f = Math.round(scrub.smooth * lastFrame);
  if (f !== scrub.requested && !vScroll.seeking && vScroll.readyState >= 1) {
    scrub.requested = f;
    const t = Math.min(frameTime(f), (vScroll.duration || 4) - 0.005);
    vScroll.currentTime = t;
  }
  // pronto solo quando la pagina è in fondo E il fotogramma finale è davvero mostrato
  if (state === 'inserting' && p >= 0.995 && scrub.shown === lastFrame) setState('ready');
  else if (state === 'ready' && p < 0.97) setState('inserting');
  const settled = scrub.smooth === p && scrub.requested === scrub.shown && !vScroll.seeking;
  if (!settled) wake();
}

vScroll.addEventListener('seeked', () => {
  scrub.shown = Math.min(lastFrame, Math.floor(vScroll.currentTime * fps + 1e-6));
  wake();
});
addEventListener('scroll', wake, { passive: true });
addEventListener('resize', wake);
addEventListener('orientationchange', () => setTimeout(wake, 300));
if ('ResizeObserver' in window) new ResizeObserver(wake).observe(stage);

// ---------- caricamento ----------
function waitFor(el, event, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => cleanup(reject, new Error(`timeout ${event}`)), ms);
    const ok = () => cleanup(resolve);
    const ko = () => cleanup(reject, el.error || new Error(`errore ${el.currentSrc || el.src}`));
    function cleanup(fn, arg) { clearTimeout(t); el.removeEventListener(event, ok); el.removeEventListener('error', ko); fn(arg); }
    el.addEventListener(event, ok, { once: true });
    el.addEventListener('error', ko, { once: true });
  });
}

/** Attende che il video abbia un fotogramma decodificato (anche dopo un seek). */
function waitReady(v, ms) {
  if (v.readyState >= 2 && !v.seeking) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const evs = ['loadeddata', 'canplay', 'seeked'];
    const check = () => { if (v.readyState >= 2 && !v.seeking) done(resolve); };
    const ko = () => done(reject, v.error || new Error('errore video'));
    const t = setTimeout(() => done(reject, new Error('timeout video')), ms);
    function done(fn, arg) { clearTimeout(t); evs.forEach((e) => v.removeEventListener(e, check)); v.removeEventListener('error', ko); fn(arg); }
    evs.forEach((e) => v.addEventListener(e, check));
    v.addEventListener('error', ko);
  });
}

function loadFollowUpClips() {
  for (const [v, src] of [[vPress, media.press.src], [vLoop, media.loop.src]]) {
    if (!v.src) { v.preload = 'auto'; v.src = src; v.load(); }
  }
  audio.preload();
}

async function startVideoMode() {
  vScroll.addEventListener('progress', () => {
    try {
      const b = vScroll.buffered;
      if (b.length && vScroll.duration) loadBar.style.width = `${Math.min(100, (b.end(b.length - 1) / vScroll.duration) * 100)}%`;
    } catch (_) {}
  });
  vScroll.src = media.scroll.src;
  vScroll.load();
  try {
    if (vScroll.readyState < 2) await waitFor(vScroll, 'loadeddata', 20000);
  } catch (err) {
    return fail('Il video del lettore non si è caricato.', err);
  }
  loadBar.style.width = '100%';
  // Su iPhone un breve play()/pause() "attiva" il decoder, così i seek mostrano i frame.
  try { await vScroll.play(); } catch (_) {}
  vScroll.pause();
  scrub.smooth = scrollProgress();
  scrub.requested = -1;
  showLayer(vScroll);
  setState('inserting');
  wake();
  loadFollowUpClips();
}

function fail(message, err) {
  console.warn('[syk-dan]', message, err || '');
  $('#errorText').textContent = `${message} Puoi continuare con l’immagine statica o riprovare.`;
  poster.src = media.posterReady; poster.hidden = false; showLayer(poster);
  setState('error');
}

function startStaticMode() {
  staticMode = true;
  root.classList.add('is-static');
  for (const v of [vScroll, vPress, vLoop]) { v.pause(); v.removeAttribute('src'); v.load(); v.hidden = true; }
  poster.hidden = false;
  poster.src = media.posterReady;
  new Image().src = media.posterPlaying; // pronto per il cambio istantaneo
  const ready = () => { showLayer(poster); setState('ready', { force: true }); };
  if (poster.complete && poster.naturalWidth) ready();
  else { poster.onload = ready; poster.onerror = ready; }
  audio.preload();
}

// ---------- Play (solo da tocco reale) ----------
let loopBlessing = null;
let pressTimer = 0;

function onPlayTap(ev) {
  if (state !== 'ready') return;
  if (ev && ev.isTrusted === false) return;          // niente avvii simulati da script
  setState('pressing');
  const unlocking = audio.unlock();                   // dentro il gesto

  if (staticMode) {
    poster.src = media.posterPlaying;
    audio.startIn(0);
    visualFallback = false;
    setState('playing');
    unlocking.then(() => updatePlayingPanel());
    return;
  }

  // "Benedice" il video del loop con il gesto, così potrà partire anche
  // fuori dal gesto (es. iPhone in Risparmio energetico).
  loopBlessing = vLoop.play().then(() => { vLoop.pause(); if (vLoop.currentTime > 0.001) vLoop.currentTime = 0; }).then(() => waitReady(vLoop, 2000)).catch(() => {});

  // Il fotogramma 95 dell'inserimento resta visibile finché la clip Play non
  // ha presentato il suo primo frame (che è identico): nessun vuoto possibile.
  if (vPress.currentTime > 0.001) vPress.currentTime = 0;
  vPress.play().then(() => {
    onFirstFrame(vPress, () => { if (state === 'pressing') showLayer(vPress); });
    syncAudioToPress();
  }).catch(() => {
    // clip non avviabile: stato premuto statico, audio subito
    poster.src = media.posterPlaying; poster.hidden = false; showLayer(poster);
    visualFallback = true;
    audio.startIn(0);
    setState('playing');
  });
  clearTimeout(pressTimer);
  pressTimer = setTimeout(startLoop, (media.press.durationSeconds + 1.2) * 1000); // rete di sicurezza
}

function syncAudioToPress() {
  const engaged = media.press.engagedAtSeconds;
  const schedule = (mediaTime, displayDelay = 0) => audio.startIn(Math.max(0, engaged - mediaTime) + displayDelay);
  if ('requestVideoFrameCallback' in vPress) {
    vPress.requestVideoFrameCallback((now, meta) => schedule(meta.mediaTime, Math.max(0, (meta.expectedDisplayTime - now) / 1000)));
  } else {
    schedule(vPress.currentTime);
  }
}

async function startLoop() {
  clearTimeout(pressTimer);
  if (state !== 'pressing') return;
  await loopBlessing;
  if (state !== 'pressing') return;
  if (vLoop.currentTime > 0.001) vLoop.currentTime = 0;
  try {
    await waitReady(vLoop, 4000);
    await Promise.race([vLoop.play(), new Promise((_, r) => setTimeout(() => r(new Error('timeout play')), 3000))]);
    onFirstFrame(vLoop, () => { showLayer(vLoop); vPress.pause(); });
    visualFallback = false;
  } catch (_) {
    poster.src = media.posterPlaying; poster.hidden = false; showLayer(poster);
    visualFallback = true;
  }
  setState('playing');
}
vPress.addEventListener('ended', startLoop);

// ---------- pausa / ripresa ----------
function togglePause() {
  if (state === 'playing') {
    vLoop.pause();                                    // resta sul fotogramma corrente
    audio.pause();
    setState('paused');
  } else if (state === 'paused') {
    if (!visualFallback && !staticMode) vLoop.play().catch(() => {});
    audio.resume();
    setState('playing');
  } else if (state === 'ended') {
    audio.stop();
    audio.resume().then(() => audio.startIn(0));
    if (!visualFallback && !staticMode) vLoop.play().catch(() => {});
    setState('playing');
  }
}

function restart() {
  audio.stop(); audio.pause();
  clearTimeout(pressTimer);
  vLoop.pause(); vPress.pause();
  visualFallback = false;
  if (staticMode) {
    poster.src = media.posterReady; showLayer(poster); setState('ready', { force: true });
    return;
  }
  try { vLoop.currentTime = 0; vPress.currentTime = 0; } catch (_) {}
  showLayer(vScroll);
  scrub.requested = -1;
  window.scrollTo({ top: runway.offsetTop, behavior: 'auto' });
  scrub.smooth = 0;
  setState('inserting');
  wake();
}

function skipToPlay() {
  if (state === 'loading' || state === 'error') return;
  const end = runway.offsetTop + runway.offsetHeight - stage.offsetHeight;
  window.scrollTo({ top: end, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  const focusWhenReady = () => {
    if (state === 'ready') playBtn.focus({ preventScroll: true });
    else if (state === 'inserting') setTimeout(focusWhenReady, 120);
  };
  focusWhenReady();
}

// ---------- eventi UI ----------
playBtn.addEventListener('click', onPlayTap);
hotspot.addEventListener('click', onPlayTap);
pauseBtn.addEventListener('click', togglePause);
$('#restartBtn').addEventListener('click', restart);
$('#skipToPlay').addEventListener('click', skipToPlay);
$('#skipLink').addEventListener('click', (e) => { e.preventDefault(); if (state === 'ready') playBtn.focus(); else skipToPlay(); });
$('#retryBtn').addEventListener('click', () => location.reload());
$('#staticPlayBtn').addEventListener('click', startStaticMode);
unlockBtn.addEventListener('click', () => {
  audio.resume().then((ok) => {
    if (ok) { audioProblem = null; if (!audio.started && state !== 'ended') audio.startIn(0); }
    updatePlayingPanel();
  });
});
muteBtn.addEventListener('click', () => {
  const m = muteBtn.getAttribute('aria-pressed') !== 'true';
  audio.setMuted(m);
  muteBtn.setAttribute('aria-pressed', String(m));
  muteBtn.setAttribute('aria-label', m ? 'Riattiva audio' : 'Disattiva audio');
});
volume.value = String(track.audio?.volume ?? 0.9);
volume.addEventListener('input', () => audio.setVolume(Number(volume.value)));

// Uscendo dalla pagina (es. apertura di Spotify) la riproduzione va in pausa.
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') togglePause(); });
addEventListener('pageshow', (e) => { if (e.persisted && state === 'playing') togglePause(); });

// Errori dei video dopo il caricamento iniziale
vScroll.addEventListener('error', () => { if (state === 'inserting' || state === 'ready') fail('Il video del lettore si è interrotto.'); });

// ---------- avvio ----------
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
applyConfig();

if (!media) {
  root.classList.add('is-neutral');
  $('#neutral').hidden = false;
  root.dataset.state = 'neutral';
} else if (staticMode) {
  startStaticMode();
} else {
  window.scrollTo(0, 0);
  startVideoMode();
}

// Per i test automatici: sola lettura.
Object.defineProperty(window, '__sykdan', { value: Object.freeze({
  get state() { return state; },
  get frame() { return scrub.shown; },
  get audio() { return { available: audio.available, started: audio.started, running: audio.running, problem: audioProblem, ctxState: audio.ctx?.state ?? null }; },
  get visualFallback() { return visualFallback; },
  get topLayer() { return document.querySelector('.layer.is-top')?.id ?? null; },
}) });
