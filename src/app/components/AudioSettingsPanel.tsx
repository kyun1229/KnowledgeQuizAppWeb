import { useEffect, useState } from "react";
import { audioManager } from "../../lib/function/audioManager";

type AudioRowProps = {
  label: string;
  icon: string;
  value: number;
  isMuted: boolean;
  onChange: (value: number) => void;
  onMuteToggle: () => void;
};

function AudioSliderRow({ label, icon, value, isMuted, onChange, onMuteToggle }: AudioRowProps) {
  return (
    <div className="audio-settings-row">
      <div className="audio-settings-row__top">
        <div className="audio-settings-row__label">
          <span className={`audio-settings-row__icon${isMuted ? " is-muted" : ""}`} aria-hidden>
            {icon}
          </span>
          <span className={`audio-settings-row__title${isMuted ? " is-muted" : ""}`}>{label}</span>
        </div>
        <div className="audio-settings-row__actions">
          <span className={`audio-settings-row__value${isMuted ? " is-muted" : ""}`}>{Math.round(value * 100)}%</span>
          <button type="button" className={`audio-mute-chip${isMuted ? " is-muted" : ""}`} onClick={onMuteToggle} aria-label={`${label} 음소거`}>
            {isMuted ? "음소거" : "켜짐"}
          </button>
        </div>
      </div>
      <input
        className="audio-settings-row__slider"
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        disabled={isMuted}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export function AudioSettingsPanel() {
  const [snapshot, setSnapshot] = useState(audioManager.getSnapshot());

  useEffect(() => {
    audioManager.init();
    setSnapshot(audioManager.getSnapshot());
  }, []);

  const refresh = () => setSnapshot(audioManager.getSnapshot());
  const masterMuted = snapshot.allMuted || (snapshot.bgmMuted && snapshot.sfxMuted && snapshot.videoMuted);

  const toggleMasterMute = () => {
    if (masterMuted) {
      audioManager.setMute({ all: false, bgm: false, sfx: false, video: false });
    } else {
      audioManager.setMute({ all: false, bgm: true, sfx: true, video: true });
    }
    refresh();
  };

  return (
    <section className="audio-settings-card">
      <div className="audio-settings-card__header">
        <div className="audio-settings-card__badge" aria-hidden>
          🔊
        </div>
        <div>
          <h3 className="audio-settings-card__title">오디오 설정</h3>
        </div>
      </div>

      <div className="audio-settings-card__body">
        <AudioSliderRow
          label="마스터 볼륨"
          icon="🔈"
          value={snapshot.masterVolume}
          isMuted={masterMuted}
          onChange={(value) => {
            audioManager.setMasterVolume(value);
            refresh();
          }}
          onMuteToggle={toggleMasterMute}
        />

        <AudioSliderRow
          label="배경음악"
          icon="🎵"
          value={snapshot.bgmVolume}
          isMuted={snapshot.allMuted || snapshot.bgmMuted}
          onChange={(value) => {
            audioManager.setBgmVolume(value);
            refresh();
          }}
          onMuteToggle={() => {
            audioManager.toggleBgmMute();
            refresh();
          }}
        />

        <AudioSliderRow
          label="효과음"
          icon="🔔"
          value={snapshot.sfxVolume}
          isMuted={snapshot.allMuted || snapshot.sfxMuted}
          onChange={(value) => {
            audioManager.setSfxVolume(value);
            refresh();
          }}
          onMuteToggle={() => {
            audioManager.toggleSfxMute();
            refresh();
          }}
        />

        <AudioSliderRow
          label="인트로영상"
          icon="🎬"
          value={snapshot.videoVolume}
          isMuted={snapshot.allMuted || snapshot.videoMuted}
          onChange={(value) => {
            audioManager.setVideoVolume(value);
            refresh();
          }}
          onMuteToggle={() => {
            audioManager.toggleVideoMute();
            refresh();
          }}
        />
      </div>
    </section>
  );
}
