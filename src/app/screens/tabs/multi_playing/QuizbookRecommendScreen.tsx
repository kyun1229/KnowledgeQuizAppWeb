type RecommendQuizbook = {
  id: string;
  title: string;
  category: string;
  questionCount: number;
};

export function QuizbookRecommendScreen({
  items,
  onPick,
}: {
  items: RecommendQuizbook[];
  onPick: (qbid: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section className="card">
      <h3>추천 퀴즈북</h3>
      {items.slice(0, 5).map((item) => (
        <div key={item.id} className="list-row">
          <span>
            {item.title} · {item.category} · {item.questionCount}문제
          </span>
          <button className="secondary-button" onClick={() => onPick(item.id)}>
            선택
          </button>
        </div>
      ))}
    </section>
  );
}
