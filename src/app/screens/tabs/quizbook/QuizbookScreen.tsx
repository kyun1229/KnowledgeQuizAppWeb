import type React from "react";
import { QuizbookTabScreen } from "../QuizbookTabScreen";

export function QuizbookScreen(props: React.ComponentProps<typeof QuizbookTabScreen>) {
  return <QuizbookTabScreen {...props} />;
}
