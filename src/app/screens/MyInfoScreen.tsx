import { MyInfoDialog } from "../components/CommonScreens";

export function MyInfoScreen({
  id,
  email,
  nickname,
  isMember,
  joinedAt,
  onSave,
  onLogout,
  onClose,
}: {
  id: string;
  email: string;
  nickname: string;
  isMember: boolean;
  joinedAt: string;
  onSave: (nickname: string) => Promise<void>;
  onLogout: () => void;
  onClose: () => void;
}) {
  return (
    <MyInfoDialog
      profile={{ id, email, nickname, isMember, joinedAt }}
      onClose={onClose}
      onSave={onSave}
      onLogout={onLogout}
    />
  );
}
