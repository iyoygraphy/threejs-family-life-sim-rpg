import type { AudioSettings, WeatherType } from './types';

/**
 * Placeholder-to-final audio replacement manifest.
 * Drop real local .ogg/.wav files into public/assets/audio/ and map their keys here
 * to seamlessly override procedural/TTS audio without changing gameplay code.
 */
export const AUDIO_ASSET_OVERRIDES: Partial<Record<string, string>> = {
  // Example: intro: '/assets/audio/intro_aizah.ogg',
};

type SpeakerId = 'Aizah' | 'Ibu' | 'Ayah' | 'Kucing Oren' | 'Kucing Putih' | 'Sistem';

const VOICE_CACHE_DB = 'rumah_aizah_voice_cache_v1';
const VOICE_CACHE_STORE = 'clips';

function openVoiceCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(VOICE_CACHE_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VOICE_CACHE_STORE)) {
          db.createObjectStore(VOICE_CACHE_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readCachedClip(key: string): Promise<ArrayBuffer | null> {
  const db = await openVoiceCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VOICE_CACHE_STORE, 'readonly');
      const req = tx.objectStore(VOICE_CACHE_STORE).get(key);
      req.onsuccess = () => resolve((req.result as ArrayBuffer | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeCachedClip(key: string, buf: ArrayBuffer): Promise<void> {
  const db = await openVoiceCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VOICE_CACHE_STORE, 'readwrite');
      tx.objectStore(VOICE_CACHE_STORE).put(buf, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private dialogGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  // Natural voice playback & caching state
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeVoiceAbort: AbortController | null = null;
  private speechSerial = 0;
  private memoryClipCache = new Map<string, ArrayBuffer>();
  private cachedBrowserVoices: SpeechSynthesisVoice[] = [];
  private serverTtsAvailable: boolean | null = null;

  private settings: AudioSettings = {
    dialogVolume: 0.85,
    musicVolume: 0.45,
    sfxVolume: 0.75,
    muted: false,
    subtitlesEnabled: true,
  };
  private currentWeather: WeatherType = 'cerah';
  private paused = false;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const loadVoices = () => {
        this.cachedBrowserVoices = window.speechSynthesis.getVoices();
      };
      loadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.dialogGain = this.ctx.createGain();
      this.rainGain = this.ctx.createGain();

      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.dialogGain.connect(this.ctx.destination);
      this.rainGain.connect(this.sfxGain);

      this.applyVolumes();
      this.startRainNode();
      this.startGentleMusicLoop();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applyVolumes();
    if (next.muted || next.dialogVolume <= 0.02) {
      this.stopCurrentVoice();
    }
  }

  public setPaused(isPaused: boolean): void {
    this.paused = isPaused;
    this.applyVolumes();
    if (isPaused) {
      this.stopCurrentVoice();
    }
  }

  public setWeather(weather: WeatherType): void {
    this.currentWeather = weather;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.musicGain || !this.sfxGain || !this.dialogGain || !this.rainGain) return;
    const now = this.ctx.currentTime;
    const muteFactor = this.settings.muted || this.paused ? 0 : 1;
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.18 * muteFactor, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.42 * muteFactor, now, 0.05);
    this.dialogGain.gain.setTargetAtTime(this.settings.dialogVolume * 0.92 * muteFactor, now, 0.04);

    const rainTarget = this.currentWeather === 'hujan' ? 0.3 : this.currentWeather === 'mendung' ? 0.04 : 0.0;
    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.4);
  }

  private startRainNode(): void {
    if (!this.ctx || !this.rainGain || this.rainSource) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.06 * white) / 1.06;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.6;

    src.connect(filter);
    filter.connect(this.rainGain);
    src.start();
    this.rainSource = src;
  }

  private startGentleMusicLoop(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 440.0, 493.88, 523.25, 659.25, 587.33];
    const bass = [261.63, 261.63, 220.0, 220.0, 174.61, 174.61, 196.0, 196.0];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.settings.muted || this.paused || this.settings.musicVolume <= 0.01) {
        return;
      }
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = melody[this.musicStep % melody.length];
      this.playTone(freq, 'sine', 0.42, 0.32, this.musicGain, now);
      if (this.musicStep % 2 === 0) {
        const bFreq = bass[(this.musicStep / 2) % bass.length];
        this.playTone(bFreq, 'triangle', 0.65, 0.22, this.musicGain, now);
      }
      this.musicStep += 1;
    }, 700);
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    dest: AudioNode,
    startTime?: number,
    slideToFreq?: number,
  ): void {
    if (!this.ctx) return;
    const t = startTime ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, t + duration);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  /**
   * Natural multi-formant cat meow synthesizer (warm playful pitch for Kucing Oren, sweet gentle higher pitch for Kucing Putih).
   */
  public playCatMeow(variant: 'oren' | 'putih' = 'oren'): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const dur = variant === 'oren' ? 0.46 : 0.4;
    const baseF0 = variant === 'oren' ? 430 : 590;

    // Harmonic rich vocal source (sawtooth filtered through 2 sweeping vocal tract formants)
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseF0 * 0.88, now);
    osc.frequency.exponentialRampToValueAtTime(baseF0 * 1.38, now + dur * 0.34);
    osc.frequency.exponentialRampToValueAtTime(baseF0 * 1.15, now + dur * 0.68);
    osc.frequency.exponentialRampToValueAtTime(baseF0 * 0.78, now + dur);

    // Formant 1 ("m-i-a-o-w" mouth opening)
    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 4.2;
    f1.frequency.setValueAtTime(620, now);
    f1.frequency.exponentialRampToValueAtTime(1180, now + dur * 0.4);
    f1.frequency.exponentialRampToValueAtTime(680, now + dur);

    // Formant 2 (brightness)
    const f2 = this.ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 5.0;
    f2.frequency.setValueAtTime(1800, now);
    f2.frequency.exponentialRampToValueAtTime(2450, now + dur * 0.36);
    f2.frequency.exponentialRampToValueAtTime(1400, now + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.055);
    env.gain.linearRampToValueAtTime(0.28, now + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(env);
    f2.connect(env);
    env.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  /**
   * Soft amplitude-modulated ~26Hz cat purr.
   */
  public playCatPurr(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.85;

    const carrier = this.ctx.createOscillator();
    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(78, now);

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(26, now);

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.14;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 210;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.2, now + 0.14);
    env.gain.linearRampToValueAtTime(0.18, now + dur - 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    lfo.connect(lfoGain);
    lfoGain.connect(env.gain);
    carrier.connect(lp);
    lp.connect(env);
    env.connect(this.sfxGain);

    carrier.start(now);
    lfo.start(now);
    carrier.stop(now + dur + 0.03);
    lfo.stop(now + dur + 0.03);
  }

  public playIntroChime(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 'sine', 0.55, 0.36, this.sfxGain!, now + idx * 0.11);
      this.playTone(n * 2, 'triangle', 0.35, 0.11, this.sfxGain!, now + idx * 0.11);
    });
  }

  public playFootstep(isGrass: boolean): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted || this.paused) return;
    const jitter = 0.92 + Math.random() * 0.16;
    const freq = (isGrass ? 135 : 210) * jitter;
    this.playTone(freq, 'triangle', 0.065, 0.14, this.sfxGain, undefined, freq * 0.55);
  }

  public playDoor(opening: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(opening ? 220 : 310, 'triangle', 0.18, 0.32, this.sfxGain, now, opening ? 320 : 190);
    this.playTone(opening ? 520 : 410, 'sine', 0.09, 0.18, this.sfxGain, now + 0.14);
  }

  public playSfx(
    kind:
      | 'tap'
      | 'cook'
      | 'eat'
      | 'water'
      | 'tv'
      | 'slide'
      | 'swing'
      | 'car_police'
      | 'car_ambulance'
      | 'cat_meow'
      | 'cat_purr'
      | 'outfit'
      | 'sleep',
  ): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    switch (kind) {
      case 'tap':
        this.playTone(620, 'sine', 0.08, 0.22, this.sfxGain, now, 780);
        break;
      case 'cook':
        this.playTone(440, 'triangle', 0.16, 0.14, this.sfxGain, now, 620);
        this.playTone(587, 'sine', 0.22, 0.24, this.sfxGain, now + 0.12, 740);
        break;
      case 'eat':
        this.playTone(880, 'sine', 0.09, 0.16, this.sfxGain, now, 1046);
        this.playTone(1046, 'sine', 0.14, 0.2, this.sfxGain, now + 0.1, 1318);
        break;
      case 'water':
        for (let i = 0; i < 4; i++) {
          this.playTone(700 + i * 160, 'sine', 0.14, 0.16, this.sfxGain, now + i * 0.09, 980);
        }
        break;
      case 'tv':
        this.playTone(440, 'triangle', 0.1, 0.12, this.sfxGain, now);
        this.playTone(554, 'triangle', 0.12, 0.12, this.sfxGain, now + 0.11);
        break;
      case 'slide':
        this.playTone(760, 'sine', 0.45, 0.28, this.sfxGain, now, 310);
        break;
      case 'swing':
        this.playTone(280, 'sine', 0.25, 0.22, this.sfxGain, now, 360);
        break;
      case 'car_police':
        this.playTone(660, 'triangle', 0.18, 0.25, this.sfxGain, now, 880);
        this.playTone(880, 'triangle', 0.18, 0.25, this.sfxGain, now + 0.2, 660);
        break;
      case 'car_ambulance':
        this.playTone(580, 'sine', 0.22, 0.26, this.sfxGain, now, 740);
        this.playTone(740, 'sine', 0.22, 0.26, this.sfxGain, now + 0.24, 580);
        break;
      case 'cat_meow':
        this.playCatMeow('oren');
        break;
      case 'cat_purr':
        this.playCatPurr();
        break;
      case 'outfit':
        this.playTone(523, 'sine', 0.12, 0.24, this.sfxGain, now);
        this.playTone(659, 'sine', 0.14, 0.24, this.sfxGain, now + 0.09);
        this.playTone(784, 'sine', 0.2, 0.26, this.sfxGain, now + 0.18);
        break;
      case 'sleep':
        this.playTone(523, 'sine', 0.35, 0.22, this.sfxGain, now);
        this.playTone(392, 'sine', 0.45, 0.22, this.sfxGain, now + 0.28);
        break;
    }
  }

  private stopCurrentVoice(): void {
    if (this.activeVoiceAbort) {
      this.activeVoiceAbort.abort();
      this.activeVoiceAbort = null;
    }
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
        this.activeVoiceSource.disconnect();
      } catch {
        // already stopped
      }
      this.activeVoiceSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  private async playWavBuffer(rawBuffer: ArrayBuffer, serial: number): Promise<boolean> {
    if (serial !== this.speechSerial || !this.ctx || !this.dialogGain || this.settings.muted || this.paused) {
      return false;
    }
    try {
      // Slice creates a fresh copy because decodeAudioData detaches the buffer
      const decoded = await this.ctx.decodeAudioData(rawBuffer.slice(0));
      if (serial !== this.speechSerial || this.settings.muted || this.paused) return false;
      this.stopCurrentVoice();
      const src = this.ctx.createBufferSource();
      src.buffer = decoded;
      src.connect(this.dialogGain);
      src.onended = () => {
        if (this.activeVoiceSource === src) {
          this.activeVoiceSource = null;
        }
      };
      this.activeVoiceSource = src;
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  private pickNaturalIndonesianVoice(speaker: 'Aizah' | 'Ibu' | 'Ayah'): SpeechSynthesisVoice | null {
    const voices =
      this.cachedBrowserVoices.length > 0
        ? this.cachedBrowserVoices
        : typeof window !== 'undefined' && 'speechSynthesis' in window
          ? window.speechSynthesis.getVoices()
          : [];
    const idVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('id'));
    if (idVoices.length === 0) return null;

    if (speaker === 'Ayah') {
      const male = idVoices.find((v) => /male|ardi|damayanti|andika|pria|laki/i.test(v.name) && !/gadis|female/i.test(v.name));
      return male ?? idVoices[0];
    }
    if (speaker === 'Ibu') {
      const female = idVoices.find((v) => /gadis|female|wanita|google bahasa indonesia/i.test(v.name));
      return female ?? idVoices[0];
    }
    // Aizah: pick lightest/clearest Indonesian voice
    const girl = idVoices.find((v) => /gadis|female|google bahasa indonesia/i.test(v.name));
    return girl ?? idVoices[0];
  }

  private speakOfflineFallback(speaker: 'Aizah' | 'Ibu' | 'Ayah', text: string, serial: number): void {
    if (serial !== this.speechSerial || this.settings.muted || this.paused) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'id-ID';
      const voice = this.pickNaturalIndonesianVoice(speaker);
      if (voice) {
        utter.voice = voice;
      }
      utter.volume = Math.min(1, this.settings.dialogVolume);
      // Natural non-robotic prosody ranges (avoid extreme chipmunk or deep distortion)
      if (speaker === 'Ayah') {
        utter.pitch = 0.88;
        utter.rate = 0.94;
      } else if (speaker === 'Ibu') {
        utter.pitch = 1.05;
        utter.rate = 0.95;
      } else {
        utter.pitch = 1.28;
        utter.rate = 1.02;
      }
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore if speechSynthesis unavailable
    }
  }

  /**
   * Speaks a natural Indonesian character line:
   * 1. Cats play expressive multi-formant meows (distinct per cat).
   * 2. Family members (Aizah, Ibu, Ayah) play cached or server-generated natural Gemini 3.8 Flash TTS WAV clips,
   *    saved in IndexedDB so replays work 100% offline.
   * 3. If offline / server TTS unavailable, seamlessly falls back to natural Indonesian SpeechSynthesis.
   */
  public speakLine(speaker: SpeakerId, text: string): void {
    this.unlock();
    if (this.settings.muted || this.paused || this.settings.dialogVolume <= 0.02) return;

    if (speaker === 'Kucing Oren') {
      this.playCatMeow('oren');
      return;
    }
    if (speaker === 'Kucing Putih') {
      this.playCatMeow('putih');
      return;
    }
    if (speaker === 'Sistem') return;

    this.stopCurrentVoice();
    const serial = ++this.speechSerial;
    const cacheKey = `${speaker}::${text}`;

    void this.resolveAndPlayVoice(speaker, text, cacheKey, serial);
  }

  private async resolveAndPlayVoice(
    speaker: 'Aizah' | 'Ibu' | 'Ayah',
    text: string,
    cacheKey: string,
    serial: number,
  ): Promise<void> {
    // 1. Check fast in-memory WAV cache
    const mem = this.memoryClipCache.get(cacheKey);
    if (mem) {
      const ok = await this.playWavBuffer(mem, serial);
      if (ok) return;
    }

    // 2. Check offline IndexedDB WAV cache
    const stored = await readCachedClip(cacheKey);
    if (stored) {
      this.memoryClipCache.set(cacheKey, stored);
      const ok = await this.playWavBuffer(stored, serial);
      if (ok) return;
    }

    // 3. Request natural character voice from server-side Gemini 3.8 Flash TTS (/api/tts)
    if (this.serverTtsAvailable !== false && typeof fetch === 'function') {
      const controller = new AbortController();
      this.activeVoiceAbort = controller;
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ speaker, text }),
          signal: controller.signal,
        });
        if (serial !== this.speechSerial) return;

        if (res.ok && res.headers.get('content-type')?.includes('audio')) {
          this.serverTtsAvailable = true;
          const buf = await res.arrayBuffer();
          if (serial !== this.speechSerial) return;
          this.memoryClipCache.set(cacheKey, buf);
          void writeCachedClip(cacheKey, buf);
          const ok = await this.playWavBuffer(buf, serial);
          if (ok) return;
        } else {
          // Server TTS unavailable or offline fallback JSON — skip future network hits cleanly
          this.serverTtsAvailable = false;
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        // Offline or network unreachable — fall through cleanly
      } finally {
        if (this.activeVoiceAbort === controller) {
          this.activeVoiceAbort = null;
        }
      }
    }

    // 4. Clean offline Indonesian speech synthesis fallback (zero awkward robotic beep overlap)
    this.speakOfflineFallback(speaker, text, serial);
  }

  public dispose(): void {
    this.stopCurrentVoice();
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.rainSource?.stop();
    } catch {
      // ignore
    }
    void this.ctx?.close();
    this.ctx = null;
  }
}

export const gameAudio = new GameAudioEngine();
