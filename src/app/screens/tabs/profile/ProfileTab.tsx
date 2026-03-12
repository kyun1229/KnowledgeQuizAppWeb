import type React from "react";
import { ProfileTabScreen } from "../ProfileTabScreen";

export function ProfileTab(props: React.ComponentProps<typeof ProfileTabScreen>) {
  return <ProfileTabScreen {...props} />;
}
