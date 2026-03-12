import type React from "react";
import { QuizbookTabScreen } from "../QuizbookTabScreen";

type QuizbookTabProps = React.ComponentProps<typeof QuizbookTabScreen>;
type SearchProps = Omit<QuizbookTabProps, "mode" | "initialCreateOpen">;

export function QuizbookSearchScreen(props: SearchProps) {
  return <QuizbookTabScreen {...props} mode="search" />;
}
