import type { Quiz } from "../models/quiz";

export function GamePlayScreen({
  title,
  quiz,
  index,
  total,
  onSubmit,
}: {
  title: string;
  quiz: Quiz | null;
  index: number;
  total: number;
  onSubmit: (value: string) => void;
}) {
  return (
    <section className="hero-shell">
      <div className="hero-card">
        <h2>{title}</h2>
        <p>
          {index + 1} / {total}
        </p>
        <p>{quiz?.explanation ?? "문제를 불러오는 중..."}</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const input = new FormData(form).get("answer");
            onSubmit(String(input ?? ""));
            form.reset();
          }}
        >
          <input name="answer" placeholder="정답 입력" />
          <button className="primary-button" type="submit">
            제출
          </button>
        </form>
      </div>
    </section>
  );
}
