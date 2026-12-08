/*
 * Anteprima audio autorizzata — Web Audio API.
 *
 * Perché Web Audio e non <audio>.play() ritardato:
 *  - il contesto viene sbloccato (resume + buffer muto) DENTRO il tocco su Play;
 *  - poi l'avvio viene PROGRAMMATO sull'orologio audio (source.start(when)),
 *    quindi non serve una chiamata play() differita che perderebbe il gesto;
 *  - la pausa (ctx.suspend) congela la posizione esatta;
 *  - il volume con GainNode funziona anche su iPhone.
 * Nessun microfono: solo uscita audio, nessuna acquisizione di input.
 */
export class PreviewAudio {
  constructor(cfg, hooks = {}) {
    this.cfg = cfg || {};
    this.available = Boolean(this.cfg.src);
    this.hooks = hooks;             // onEnded, onBlocked, onError, onRunning
    this.ctx = null;
    this.gain = null;
    this.buffer = null;
    this.loading = null;
    this.source = null;
    this.intendedStart = null;      // tempo (ctx) previsto per l'inizio
    this.volume = typeof this.cfg.volume === 'number' ? this.cfg.volume : 0.9;
    this.muted = false;
    this.failed = false;
    this.manualStop = false;
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('Web Audio non supportato');
    this.ctx = new AC();
    this.gain = this.ctx.createGain();
    this.gain.gain.value = this.muted ? 0 : this.volume;
    this.gain.connect(this.ctx.destination);
    this.ctx.addEventListener?.('statechange', () => {
      if (this.ctx.state === 'running') this.hooks.onRunning?.();
    });
    return this.ctx;
  }

  /** Scarica e decodifica in anticipo (senza suonare). */
  preload() {
    if (!this.available || this.loading) return this.loading;
    this.loading = (async () => {
      const res = await fetch(this.cfg.src, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`Audio HTTP ${res.status}`);
      const data = await res.arrayBuffer();
      const ctx = this._ensureContext();
      this.buffer = await new Promise((resolve, reject) => {
        // forma con callback per compatibilità con Safari meno recenti
        const p = ctx.decodeAudioData(data, resolve, reject);
        if (p && p.then) p.then(resolve, reject);
      });
      return this.buffer;
    })().catch((err) => {
      this.failed = true;
      this.hooks.onError?.(err);
      throw err;
    });
    this.loading.catch(() => {});
    return this.loading;
  }

  /**
   * Da chiamare SINCRONAMENTE nel gestore del tocco su Play.
   * Ritorna una Promise che si risolve true se l'audio è sbloccato.
   */
  unlock() {
    if (!this.available || this.failed) return Promise.resolve(false);
    let ctx;
    try { ctx = this._ensureContext(); } catch (e) { this.failed = true; this.hooks.onError?.(e); return Promise.resolve(false); }
    // iPhone: suona anche con l'interruttore silenzioso (Safari 17+)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {}
    let resumed;
    try { resumed = ctx.resume(); } catch (_) { resumed = Promise.resolve(); }
    // buffer muto di un campione: sblocco per WebKit meno recenti
    try {
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
    } catch (_) {}
    return Promise.race([
      Promise.resolve(resumed).then(() => ctx.state === 'running', () => false),
      new Promise((r) => setTimeout(() => r(ctx.state === 'running'), 800)),
    ]).then((ok) => { if (!ok) this.hooks.onBlocked?.(); return ok; });
  }

  get running() { return Boolean(this.ctx && this.ctx.state === 'running'); }
  get started() { return Boolean(this.source); }

  /** Programma l'inizio fra `delay` secondi (orologio audio). */
  async startIn(delay = 0) {
    if (!this.available || this.failed) return false;
    const ctx = this._ensureContext();
    this.intendedStart = ctx.currentTime + Math.max(0, delay) - (ctx.outputLatency || ctx.baseLatency || 0);
    try { await this.preload(); } catch (_) { return false; }
    if (this.source) return true;
    let offset = this.cfg.startAtSeconds || 0;
    let when = this.intendedStart;
    const late = ctx.currentTime - when;
    if (late > 0) { offset += late; when = ctx.currentTime; }   // file arrivato in ritardo: resta allineato
    const max = this.cfg.maxDurationSeconds;
    const remaining = max ? Math.max(0, max - (offset - (this.cfg.startAtSeconds || 0))) : undefined;
    if (offset >= this.buffer.duration || remaining === 0) { this.hooks.onEnded?.(); return false; }
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.gain);
    this.manualStop = false;
    src.onended = () => {
      if (this.source !== src) return;
      this.source = null;
      if (!this.manualStop) this.hooks.onEnded?.();
    };
    if (remaining !== undefined) src.start(Math.max(when, ctx.currentTime), offset, remaining);
    else src.start(Math.max(when, ctx.currentTime), offset);
    this.source = src;
    return true;
  }

  pause() { if (this.ctx && this.ctx.state === 'running') return this.ctx.suspend(); return Promise.resolve(); }

  /** Da chiamare nel gestore di un tocco (ripresa). */
  resume() {
    if (!this.ctx) return Promise.resolve(false);
    return this.unlock();
  }

  stop() {
    if (this.source) {
      this.manualStop = true;
      try { this.source.stop(); } catch (_) {}
      this.source = null;
    }
  }

  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.gain && !this.muted) this.gain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
  }

  setMuted(m) {
    this.muted = m;
    if (this.gain) this.gain.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }
}
