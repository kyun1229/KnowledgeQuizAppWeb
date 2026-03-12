export class VideoPreloader {
  private static _instance: VideoPreloader | null = null;
  private cachedVideo: HTMLVideoElement | null = null;
  private cachedAudio: HTMLAudioElement | null = null;
  private cachedDifficulty = "";
  private preloading = false;

  static get instance(): VideoPreloader {
    if (!VideoPreloader._instance) {
      VideoPreloader._instance = new VideoPreloader();
    }
    return VideoPreloader._instance;
  }

  private constructor() {}

  async preload(difficulty: string): Promise<void> {
    if (this.preloading) return;
    if ((this.cachedVideo || this.cachedAudio) && this.cachedDifficulty === difficulty) return;

    this.preloading = true;
    try {
      this.clear();
      if (difficulty === "expert") {
        const audio = new Audio("/videos/expert_level_intro.mp3");
        audio.preload = "auto";
        await new Promise<void>((resolve, reject) => {
          audio.oncanplaythrough = () => resolve();
          audio.onerror = () => reject(new Error("audio preload failed"));
          audio.load();
        });
        this.cachedAudio = audio;
      } else if (difficulty !== "normal") {
        const video = document.createElement("video");
        video.preload = "auto";
        video.muted = false;
        video.src = this.getVideoPath(difficulty);
        video.load();
        await new Promise<void>((resolve, reject) => {
          video.oncanplaythrough = () => resolve();
          video.onerror = () => reject(new Error("video preload failed"));
        });
        this.cachedVideo = video;
      }
      this.cachedDifficulty = difficulty;
    } catch {
      this.cachedVideo = null;
      this.cachedAudio = null;
      this.cachedDifficulty = "";
    } finally {
      this.preloading = false;
    }
  }

  takeVideo(difficulty: string): HTMLVideoElement | null {
    if (!this.cachedVideo || this.cachedDifficulty !== difficulty) return null;
    const picked = this.cachedVideo;
    this.cachedVideo = null;
    this.cachedDifficulty = "";
    return picked;
  }

  takeAudio(difficulty: string): HTMLAudioElement | null {
    if (!this.cachedAudio || this.cachedDifficulty !== difficulty) return null;
    const picked = this.cachedAudio;
    this.cachedAudio = null;
    this.cachedDifficulty = "";
    return picked;
  }

  hasPreloaded(difficulty: string): boolean {
    return (Boolean(this.cachedVideo) || Boolean(this.cachedAudio)) && this.cachedDifficulty === difficulty;
  }

  clear(): void {
    if (this.cachedVideo) {
      this.cachedVideo.pause();
      this.cachedVideo.src = "";
      this.cachedVideo.load();
      this.cachedVideo = null;
    }
    if (this.cachedAudio) {
      this.cachedAudio.pause();
      this.cachedAudio.src = "";
      this.cachedAudio.load();
      this.cachedAudio = null;
    }
    this.cachedDifficulty = "";
  }

  private getVideoPath(difficulty: string): string {
    switch (difficulty) {
      case "master":
        return "/videos/master_level_intro.mp4";
      case "legend":
        return "/videos/legend_level_intro.mp4";
      case "mythic":
        return "/videos/mythic_level_intro.mp4";
      case "omega":
        return "/videos/omega_level_intro.mp4";
      default:
        return "/videos/particle.mp4";
    }
  }
}
