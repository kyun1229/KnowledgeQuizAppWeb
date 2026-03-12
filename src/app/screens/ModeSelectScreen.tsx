export function ModeSelectScreen({
  onSolo,
  onMulti,
}: {
  onSolo: () => void;
  onMulti: () => void;
}) {
  return (
    <section className="hero-shell">
      <div className="hero-card">
        <h2>모드 선택</h2>
        <div className="hero-actions">
          <button className="primary-button" onClick={onSolo}>
            솔로 플레이
          </button>
          <button className="secondary-button" onClick={onMulti}>
            멀티 플레이
          </button>
        </div>
      </div>
    </section>
  );
}
