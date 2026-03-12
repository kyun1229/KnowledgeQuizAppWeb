import type { Difficulty } from "../models/enums";
import { synthesizeSpeech } from "../api/ttsApi";
import { audioManager } from "./audioManager";

export enum TtsMode {
  GoogleCloud = "googleCloud",
  WebSpeech = "webSpeech",
}

type RepeatOptions = {
  repeatDelayMs?: number;
  shouldContinue?: () => boolean;
  difficulty?: Difficulty;
};

export type TtsStatusEvent = {
  source: "googleCloud" | "webSpeech";
  ok: boolean;
  message?: string;
};

class TtsService {
  private mode: TtsMode = TtsMode.GoogleCloud;
  private requestId = 0;
  private repeatSessionId = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private readonly activeAudios = new Set<HTMLAudioElement>();
  private activeAudioUrl: string | null = null;
  private activeResolver: (() => void) | null = null;
  private speakingRate = 1.0;
  private pitch = 0.0;
  private voiceName = "ko-KR-Neural2-A";
  private readonly allowWebSpeechFallback = false;
  private fallbackWarned = false;
  private readonly statusListeners = new Set<(event: TtsStatusEvent) => void>();

  setMode(mode: TtsMode): void {
    this.mode = mode;
  }

  get currentMode(): TtsMode {
    return this.mode;
  }

  setSpeechRate(rate: number): void {
    this.speakingRate = clamp(rate, 0.25, 4.0);
  }

  setPitch(pitch: number): void {
    this.pitch = clamp(pitch, -20.0, 20.0);
  }

  setVoice(voiceName: string): void {
    if (!voiceName.trim()) return;
    this.voiceName = voiceName.trim();
  }

  onStatus(listener: (event: TtsStatusEvent) => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  async speak(text: string, difficulty?: Difficulty): Promise<void> {
    const value = text.trim();
    if (!value) return;

    const thisRequestId = ++this.requestId;
    await this.stopCurrentPlayback();
    audioManager.onTtsStart();

    try {
      if (this.mode === TtsMode.GoogleCloud) {
        const ok = await this.speakWithGoogleCloud(value, thisRequestId, difficulty);
        if (ok) {
          this.emitStatus({ source: "googleCloud", ok: true });
          return;
        }
        this.emitStatus({ source: "googleCloud", ok: false, message: "Google Cloud TTS synthesis failed." });
        if (!this.allowWebSpeechFallback) return;
        if (!this.fallbackWarned) {
          this.fallbackWarned = true;
          // eslint-disable-next-line no-console
          console.warn("[TTS] Google Cloud TTS failed; falling back to WebSpeech.");
        }
      }
      await this.speakWithWebSpeech(value, thisRequestId);
      this.emitStatus({ source: "webSpeech", ok: true });
    } finally {
      if (thisRequestId === this.requestId) {
        audioManager.onTtsEnd();
      }
    }
  }

  async repeatAndCancelWithOption(text: string, options?: RepeatOptions): Promise<void> {
    const value = text.trim();
    if (!value) return;

    const delayMs = Math.max(200, options?.repeatDelayMs ?? 2000);
    const thisSessionId = ++this.repeatSessionId;

    while (thisSessionId === this.repeatSessionId) {
      if (options?.shouldContinue && !options.shouldContinue()) break;
      await this.speak(value, options?.difficulty);

      if (thisSessionId !== this.repeatSessionId) break;
      const chunks = Math.max(1, Math.ceil(delayMs / 200));
      for (let i = 0; i < chunks; i += 1) {
        if (thisSessionId !== this.repeatSessionId) return;
        if (options?.shouldContinue && !options.shouldContinue()) return;
        await sleep(200);
      }
    }
  }

  stop(): void {
    this.repeatSessionId += 1;
    this.requestId += 1;
    void this.stopCurrentPlayback();
    audioManager.onTtsEnd();
  }

  private async speakWithGoogleCloud(text: string, requestId: number, difficulty?: Difficulty): Promise<boolean> {
    try {
      const cloudInput = this.optimizeForCloud(text);
      const voiceName = selectVoiceByDifficulty(difficulty, this.voiceName);
      const buffer = await synthesizeSpeech({
        text: cloudInput,
        voiceName,
        speakingRate: this.speakingRate,
        pitch: this.pitch,
        useSsml: isSsml(cloudInput),
      });

      if (!buffer || requestId !== this.requestId) return false;
      const played = await this.playAudioBuffer(buffer, requestId);
      return requestId === this.requestId && played;
    } catch {
      return false;
    }
  }

  private async playAudioBuffer(buffer: ArrayBuffer, requestId: number): Promise<boolean> {
    const playbackStarted = await new Promise<boolean>((resolve) => {
      const audio = new Audio();
      const blob = new Blob([buffer], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      let started = false;
      this.activeAudios.add(audio);

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        this.activeAudios.delete(audio);
        if (this.activeResolver === finish) this.activeResolver = null;
        if (this.activeAudio === audio) this.activeAudio = null;
        if (this.activeAudioUrl === url) this.activeAudioUrl = null;
        URL.revokeObjectURL(url);
        resolve(started);
      };

      this.activeResolver = finish;
      this.activeAudio = audio;
      this.activeAudioUrl = url;
      audio.src = url;
      audio.onended = finish;
      audio.onerror = finish;
      audio.onplay = () => {
        started = true;
      };

      void audio.play().catch(() => finish());
      window.setTimeout(finish, 15000);
    });

    if (requestId !== this.requestId) return false;
    return playbackStarted;
  }

  private async speakWithWebSpeech(text: string, requestId: number): Promise<void> {
    if (!("speechSynthesis" in window)) return;
    const plainText = stripSsml(text);
    if (!plainText.trim()) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (this.activeResolver === finish) this.activeResolver = null;
        resolve();
      };

      this.activeResolver = finish;

      const utterance = new SpeechSynthesisUtterance(plainText);
      utterance.lang = "ko-KR";
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.onend = finish;
      utterance.onerror = finish;

      try {
        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utterance);
      } catch {
        finish();
      }

      window.setTimeout(finish, 6000);
    });

    if (requestId !== this.requestId) return;
  }

  private async stopCurrentPlayback(): Promise<void> {
    for (const audio of this.activeAudios) {
      audio.pause();
      audio.src = "";
    }
    this.activeAudios.clear();
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.src = "";
      this.activeAudio = null;
    }
    if (this.activeAudioUrl) {
      URL.revokeObjectURL(this.activeAudioUrl);
      this.activeAudioUrl = null;
    }
    if (this.activeResolver) {
      const resolve = this.activeResolver;
      this.activeResolver = null;
      resolve();
    }

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  private optimizeForCloud(text: string): string {
    let result = text.trim();
    if (!result) return result;
    if (isSsml(result)) return result;

    result = result.replace(/\b([A-Z]{2,6})\b/g, "<say-as interpret-as='characters'>$1</say-as>");
    result = result.replace(/([.!?])(\s*)/g, "$1<break time='300ms'/>$2");
    result = result.replace(/(,)(\s*)/g, "$1<break time='150ms'/>$2");
    return `<speak>${result}</speak>`;
  }

  private emitStatus(event: TtsStatusEvent): void {
    for (const listener of this.statusListeners) {
      try {
        listener(event);
      } catch {
        // noop
      }
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function isSsml(text: string): boolean {
  const value = text.trim();
  return value.startsWith("<speak>") && value.endsWith("</speak>");
}

function stripSsml(text: string): string {
  return text
    .replace(/<break[^>]*>/gi, " ")
    .replace(/<\/?speak>/gi, "")
    .replace(/<\/?prosody[^>]*>/gi, "")
    .replace(/<\/?say-as[^>]*>/gi, "")
    .replace(/<\/?emphasis[^>]*>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function selectVoiceByDifficulty(difficulty: Difficulty | undefined, fallbackVoice: string): string {
  if (!difficulty) return fallbackVoice;
  if (difficulty === "master" || difficulty === "legend" || difficulty === "mythic" || difficulty === "omega") {
    return "ko-KR-Neural2-C";
  }
  return "ko-KR-Neural2-A";
}

export const ttsService = new TtsService();
