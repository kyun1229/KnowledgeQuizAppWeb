import type React from "react";
import { QuizbookTabScreen } from "../QuizbookTabScreen";

type QuizbookTabProps = React.ComponentProps<typeof QuizbookTabScreen>;
type MakingProps = Omit<QuizbookTabProps, "mode" | "initialCreateOpen">;

export function MakingQuizbookScreen(props: MakingProps) {
  return (
    <div className="quizbook-making-shell">
      <QuizbookTabScreen {...props} mode="making" initialCreateOpen />
    </div>
  );
}
