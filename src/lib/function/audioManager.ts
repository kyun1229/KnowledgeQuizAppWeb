export enum SoundEffect {
  Correct = "correct",
  Wrong = "wrong",
  Skip = "skip",
  TimeUp = "timeUp",
  Vote = "vote",
  Click = "click",
  Tick = "tick",
  Victory = "victory",
  Achievement = "achievement",
  GameStart = "gameStart",
}

export enum BgmTrack {
  Lobby = "lobby",
  InGame = "inGame",
}

type AudioSettings = {
  bgmVolume: number;
  sfxVolume: number;
  videoVolume: number;
  masterVolume: number;
  bgmMuted: boolean;
  sfxMuted: boolean;
  videoMuted: boolean;
  allMuted: boolean;
};

const SETTINGS_KEY = "kqa-audio-settings";

const DEFAULT_SETTINGS: AudioSettings = {
  bgmVolume: 0.5,
  sfxVolume: 0.8,
  videoVolume: 0.7,
  masterVolume: 1,
  bgmMuted: false,
  sfxMuted: false,
  videoMuted: false,
  allMuted: false,
};

class AudioManager {
  private settings: AudioSettings = DEFAULT_SETTINGS;
  private bgmAudio: HTMLAudioElement | null = null;
  private currentTrack: BgmTrack | null = null;
  private lastInGameTrackIndex = -1;
  private activeSfx = new Set<HTMLAudioElement>();
  private pendingSfx = new Set<SoundEffect>();
  private initialized = false;
  private retryBound = false;
  private isTtsSpeaking = false;
  private unlocked = false;
  private readonly sfxSources: Record<SoundEffect, string> = {
    [SoundEffect.Correct]: "/audio/correct.mp3",
    [SoundEffect.Wrong]: "/audio/wrong.mp3",
    [SoundEffect.Skip]: "/audio/skip.mp3",
    [SoundEffect.TimeUp]: "/audio/timeup.mp3",
    [SoundEffect.Vote]: "/audio/vote.mp3",
    [SoundEffect.Click]: "/audio/click.wav",
    [SoundEffect.Tick]: "/audio/tick.wav",
    [SoundEffect.Victory]: "/audio/victory.mp3",
    [SoundEffect.Achievement]: "/audio/achieve.mp3",
    [SoundEffect.GameStart]: "/audio/game_start.mp3",
  };
  private sfxPool: Partial<Record<SoundEffect, HTMLAudioElement>> = {};

  init(): void {
    if (this.initialized) return;
    this.settings = this.loadSettings();
    this.normalizeAudibleSettings();
    this.primeSfxPool();
    this.initialized = true;
    this.bindUnlockHandlers();
  }

  unlockForUserGesture(): void {
    this.tryUnlock();
    this.retryPendingSfx();
  }

  playBgm(track: BgmTrack): void {
    const src = this.resolveBgmSource(track);

    if (this.currentTrack === track && this.bgmAudio) {
      this.bgmAudio.volume = this.getEffectiveBgmVolume();
      if (this.bgmAudio.paused) {
        void this.bgmAudio.play().catch(() => this.bindRetryHandlers());
      }
      return;
    }

    this.stopBgm();
    const audio = new Audio(src);
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = this.getEffectiveBgmVolume();
    this.bgmAudio = audio;
    this.currentTrack = track;
    void audio.play().catch(() => this.bindRetryHandlers());
  }

  onTtsStart(): void {
    if (!this.bgmAudio || this.isTtsSpeaking) return;
    this.isTtsSpeaking = true;
    if (this.currentTrack === BgmTrack.InGame) return;
    this.bgmAudio.volume = this.getEffectiveBgmVolume() * 0.2;
  }

  onTtsEnd(): void {
    if (!this.bgmAudio || !this.isTtsSpeaking) return;
    this.isTtsSpeaking = false;
    if (this.currentTrack === BgmTrack.InGame) return;
    this.bgmAudio.volume = this.getEffectiveBgmVolume();
  }

  stopBgm(): void {
    if (!this.bgmAudio) return;
    this.bgmAudio.pause();
    this.bgmAudio.src = "";
    this.bgmAudio = null;
    this.currentTrack = null;
  }

  playSfx(effect: SoundEffect): void {
    if (this.settings.allMuted || this.settings.sfxMuted) return;
    const base = this.sfxPool[effect] ?? null;
    const audio = base ? ((base.cloneNode(true) as HTMLAudioElement)) : new Audio(this.sfxSources[effect]);
    audio.volume = this.getEffectiveSfxVolume();
    this.activeSfx.add(audio);
    const cleanup = () => {
      audio.onended = null;
      audio.onerror = null;
      this.activeSfx.delete(audio);
    };
    audio.onended = cleanup;
    audio.onerror = cleanup;
    void audio.play().catch(() => {
      cleanup();
      this.pendingSfx.add(effect);
      this.bindRetryHandlers();
    });
  }

  stopAllSfx(): void {
    for (const audio of this.activeSfx) {
      audio.pause();
      audio.src = "";
      audio.onended = null;
      audio.onerror = null;
    }
    this.activeSfx.clear();
    this.pendingSfx.clear();
  }

  setBgmVolume(volume: number): void {
    this.settings.bgmVolume = clamp(volume);
    if (this.bgmAudio) this.bgmAudio.volume = this.getEffectiveBgmVolume();
    this.saveSettings();
  }

  setSfxVolume(volume: number): void {
    this.settings.sfxVolume = clamp(volume);
    this.saveSettings();
  }

  setVideoVolume(volume: number): void {
    this.settings.videoVolume = clamp(volume);
    this.saveSettings();
  }

  setMasterVolume(volume: number): void {
    this.settings.masterVolume = clamp(volume);
    if (this.bgmAudio) this.bgmAudio.volume = this.getEffectiveBgmVolume();
    this.saveSettings();
  }

  toggleBgmMute(): void {
    this.settings.bgmMuted = !this.settings.bgmMuted;
    if (this.bgmAudio) this.bgmAudio.volume = this.getEffectiveBgmVolume();
    this.saveSettings();
  }

  toggleSfxMute(): void {
    this.settings.sfxMuted = !this.settings.sfxMuted;
    this.saveSettings();
  }

  toggleVideoMute(): void {
    this.settings.videoMuted = !this.settings.videoMuted;
    this.saveSettings();
  }

  toggleAllMute(): void {
    this.settings.allMuted = !this.settings.allMuted;
    if (this.bgmAudio) this.bgmAudio.volume = this.getEffectiveBgmVolume();
    this.saveSettings();
  }

  setMute(next: { bgm?: boolean; sfx?: boolean; video?: boolean; all?: boolean }): void {
    if (typeof next.bgm === "boolean") this.settings.bgmMuted = next.bgm;
    if (typeof next.sfx === "boolean") this.settings.sfxMuted = next.sfx;
    if (typeof next.video === "boolean") this.settings.videoMuted = next.video;
    if (typeof next.all === "boolean") this.settings.allMuted = next.all;
    if (this.bgmAudio) this.bgmAudio.volume = this.getEffectiveBgmVolume();
    this.saveSettings();
  }

  resetSettings(): void {
    this.settings = { ...DEFAULT_SETTINGS };
    if (this.bgmAudio) this.bgmAudio.volume = this.getEffectiveBgmVolume();
    this.saveSettings();
  }

  getSnapshot(): AudioSettings {
    return { ...this.settings };
  }

  private getEffectiveBgmVolume(): number {
    if (this.settings.allMuted || this.settings.bgmMuted) return 0;
    return clamp(this.settings.bgmVolume * this.settings.masterVolume);
  }

  private getEffectiveSfxVolume(): number {
    if (this.settings.allMuted || this.settings.sfxMuted) return 0;
    return clamp(this.settings.sfxVolume * this.settings.masterVolume);
  }

  getEffectiveVideoVolume(): number {
    if (this.settings.allMuted || this.settings.videoMuted) return 0;
    return clamp(this.settings.videoVolume * this.settings.masterVolume);
  }

  private loadSettings(): AudioSettings {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    try {
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      return {
        bgmVolume: clamp(parsed.bgmVolume ?? DEFAULT_SETTINGS.bgmVolume),
        sfxVolume: clamp(parsed.sfxVolume ?? DEFAULT_SETTINGS.sfxVolume),
        videoVolume: clamp(parsed.videoVolume ?? DEFAULT_SETTINGS.videoVolume),
        masterVolume: clamp(parsed.masterVolume ?? DEFAULT_SETTINGS.masterVolume),
        bgmMuted: Boolean(parsed.bgmMuted),
        sfxMuted: Boolean(parsed.sfxMuted),
        videoMuted: Boolean(parsed.videoMuted),
        allMuted: Boolean(parsed.allMuted),
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private saveSettings(): void {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
  }

  private normalizeAudibleSettings(): void {
    let changed = false;
    if (!Number.isFinite(this.settings.masterVolume) || this.settings.masterVolume <= 0.05) {
      this.settings.masterVolume = DEFAULT_SETTINGS.masterVolume;
      changed = true;
    }
    if (!Number.isFinite(this.settings.sfxVolume) || this.settings.sfxVolume <= 0.05) {
      this.settings.sfxVolume = DEFAULT_SETTINGS.sfxVolume;
      changed = true;
    }
    if (!Number.isFinite(this.settings.videoVolume) || this.settings.videoVolume < 0) {
      this.settings.videoVolume = DEFAULT_SETTINGS.videoVolume;
      changed = true;
    }
    if (changed) this.saveSettings();
  }

  private bindRetryHandlers(): void {
    if (this.retryBound) return;
    this.retryBound = true;

    const retry = () => {
      this.retryBound = false;
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("keydown", retry);
      if (this.bgmAudio) {
        this.bgmAudio.volume = this.getEffectiveBgmVolume();
        void this.bgmAudio.play().catch(() => undefined);
      }
      this.retryPendingSfx();
    };

    window.addEventListener("pointerdown", retry, { once: true });
    window.addEventListener("keydown", retry, { once: true });
  }

  private bindUnlockHandlers(): void {
    const unlock = () => this.unlockForUserGesture();
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("touchstart", unlock, true);
  }

  private tryUnlock(): void {
    if (this.unlocked) return;
    const targets = Object.values(this.sfxPool);
    if (targets.length === 0) {
      const probe = new Audio("/audio/click.wav");
      probe.volume = 0.001;
      void probe.play()
        .then(() => {
          this.unlocked = true;
          probe.pause();
          probe.src = "";
          this.retryPendingSfx();
        })
        .catch(() => undefined);
      return;
    }
    let success = false;
    for (const target of targets) {
      const audio = target as HTMLAudioElement;
      audio.volume = 0.001;
      audio.currentTime = 0;
      void audio.play()
        .then(() => {
          success = true;
          audio.pause();
          audio.currentTime = 0;
          audio.volume = this.getEffectiveSfxVolume();
          this.unlocked = true;
          this.retryPendingSfx();
        })
        .catch(() => undefined);
    }
    if (success) this.unlocked = true;
  }

  private primeSfxPool(): void {
    const pool: Partial<Record<SoundEffect, HTMLAudioElement>> = {};
    (Object.keys(this.sfxSources) as SoundEffect[]).forEach((effect) => {
      const audio = new Audio(this.sfxSources[effect]);
      audio.preload = "auto";
      pool[effect] = audio;
    });
    this.sfxPool = pool;
  }

  private retryPendingSfx(): void {
    if (this.settings.allMuted || this.settings.sfxMuted) return;
    if (this.pendingSfx.size === 0) return;
    const effects = Array.from(this.pendingSfx);
    this.pendingSfx.clear();
    for (const effect of effects) {
      this.playSfx(effect);
    }
  }

  private resolveBgmSource(track: BgmTrack): string {
    if (track !== BgmTrack.InGame) return "/audio/perception.mp3";

    const inGamePlaylist = [
      "/audio/cute.mp3",
      "/audio/acousticbreeze.mp3",
      "/audio/cozycoffeehouse.mp3",
      "/audio/yesterday.mp3",
      "/audio/happyrock.mp3",
      "/audio/jazzyfrenchy.mp3",
      "/audio/ukulele.mp3",
    ];
    if (inGamePlaylist.length === 1) return inGamePlaylist[0];

    let next = this.lastInGameTrackIndex;
    while (next === this.lastInGameTrackIndex) {
      next = Math.floor(Math.random() * inGamePlaylist.length);
    }
    this.lastInGameTrackIndex = next;
    return inGamePlaylist[next];
  }
}

function clamp(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export const audioManager = new AudioManager();
