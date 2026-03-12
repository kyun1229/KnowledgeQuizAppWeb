import { AudioSettingsPanel } from "../components/AudioSettingsPanel";

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  return (
    <section className="settings-shell" onClick={onBack}>
      <div className="settings-dialog" onClick={(event) => event.stopPropagation()}>
        <header className="settings-dialog__header">
          <h2>설정</h2>
          <button type="button" className="settings-dialog__close" onClick={onBack} aria-label="설정 닫기">
            ×
          </button>
        </header>
        <div className="settings-dialog__body">
          <AudioSettingsPanel />
        </div>
      </div>
    </section>
  );
}
