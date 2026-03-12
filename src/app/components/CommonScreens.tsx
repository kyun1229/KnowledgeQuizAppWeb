import { ChangeEvent, FormEvent, useState } from "react";
import { supabase } from "../../lib/supabase/client";

export function AuthScreen({ onAuthSuccess }: { onAuthSuccess: () => void }) {
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [nickname, setNickname] = useState("");
  const [checkedNickname, setCheckedNickname] = useState(false);
  const [nicknameAvailable, setNicknameAvailable] = useState(false);
  const [checkingNickname, setCheckingNickname] = useState(false);
  const [message, setMessage] = useState("");

  const isValidEmail = (value: string): boolean => {
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[A-Za-z]{2,}$/;
    return emailRegex.test(value);
  };

  const checkNickname = async () => {
    if (!supabase) return;
    const value = nickname.trim();

    if (!value) {
      setMessage("닉네임을 입력해주세요.");
      setCheckedNickname(false);
      setNicknameAvailable(false);
      return;
    }

    if (value.length > 12) {
      setMessage("닉네임은 12자 이하로 입력해주세요.");
      setCheckedNickname(false);
      setNicknameAvailable(false);
      return;
    }

    setCheckingNickname(true);
    setMessage("");

    try {
      const { data, error } = await supabase.rpc("check_nickname_available", {
        p_nickname: value,
      });

      if (error) throw error;
      const available = Boolean(data);
      setCheckedNickname(true);
      setNicknameAvailable(available);
      setMessage(available ? "사용 가능한 닉네임입니다." : "이미 사용 중인 닉네임입니다.");
    } catch {
      setCheckedNickname(false);
      setNicknameAvailable(false);
      setMessage("중복 체크에 실패했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setCheckingNickname(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;

    if (isSignup) {
      if (!isValidEmail(email.trim())) {
        setMessage("에러: 올바른 이메일 형식을 입력해주세요.");
        return;
      }
      if (password.length < 8) {
        setMessage("에러: 비밀번호는 8자 이상이어야 합니다.");
        return;
      }
      if (password !== passwordConfirm) {
        setMessage("에러: 비밀번호 확인이 일치하지 않습니다.");
        return;
      }
      if (!nickname.trim()) {
        setMessage("에러: 닉네임을 입력해주세요.");
        return;
      }
      if (nickname.trim().length > 12) {
        setMessage("에러: 닉네임은 12자 이하로 입력해주세요.");
        return;
      }
      if (!checkedNickname || !nicknameAvailable) {
        setMessage("에러: 닉네임 중복확인을 완료해주세요.");
        return;
      }

      const signup = await supabase.auth.signUp({ email: email.trim(), password });
      if (signup.error || !signup.data.user) {
        setMessage(signup.error?.message ?? "회원가입 실패");
        return;
      }

      const { error } = await supabase
        .from("user_profiles")
        .upsert({ id: signup.data.user.id, nickname: nickname.trim() }, { onConflict: "id" });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes("duplicate") || lower.includes("unique") || error.message.includes("23505")) {
          setCheckedNickname(false);
          setNicknameAvailable(false);
          setMessage("에러: 이미 사용 중인 닉네임입니다. 다른 닉네임을 선택해주세요.");
        } else {
          setMessage(error.message);
        }
        return;
      }

      setIsSignup(false);
      setMessage("회원가입 완료. 로그인해주세요.");
      return;
    }

    const signin = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signin.error) {
      setMessage(signin.error.message);
      return;
    }
    onAuthSuccess();
  };

  return (
    <section className="hero-shell">
      <form className="hero-card auth-card" onSubmit={submit}>
        <h2>{isSignup ? "회원가입" : "로그인"}</h2>
        <label>이메일<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>비밀번호<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {isSignup && (
          <>
            <label>비밀번호 확인<input type="password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} /></label>
            <div className="inline-action">
              <input
                value={nickname}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  setNickname(e.target.value);
                  setCheckedNickname(false);
                  setNicknameAvailable(false);
                  setMessage("");
                }}
              />
              <button type="button" onClick={checkNickname} disabled={checkingNickname}>
                {checkingNickname ? "확인중..." : "중복확인"}
              </button>
            </div>
          </>
        )}
        {message && <p className="message-box">{message}</p>}
        <button className="primary-button" type="submit">{isSignup ? "회원가입" : "로그인"}</button>
        <button type="button" className="text-button" onClick={() => setIsSignup((v) => !v)}>{isSignup ? "이미 계정이 있어요" : "계정이 없어요"}</button>
      </form>
    </section>
  );
}

export function MyInfoDialog({
  profile,
  onClose,
  onSave,
  onLogout,
}: {
  profile: { id: string; email: string; nickname: string; isMember: boolean; joinedAt: string };
  onClose: () => void;
  onSave: (nickname: string) => Promise<void>;
  onLogout: () => void;
}) {
  const [nickname, setNickname] = useState(profile.nickname);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const saveNickname = async () => {
    const nextNickname = nickname.trim();

    if (!nextNickname) {
      setMessage("닉네임을 입력해주세요.");
      return;
    }
    if (nextNickname === profile.nickname) {
      setMessage("현재 닉네임과 동일합니다.");
      return;
    }
    if (nextNickname.length < 2 || nextNickname.length > 10) {
      setMessage("닉네임은 2~10자로 입력해주세요.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      if (supabase) {
        const { data, error } = await supabase
          .from("user_profiles")
          .select("id")
          .eq("nickname", nextNickname)
          .maybeSingle();

        if (error) {
          throw error;
        }

        if (data && String(data.id ?? "") !== profile.id) {
          setMessage("이미 사용 중인 닉네임입니다.");
          return;
        }
      }

      await onSave(nextNickname);
      setMessage("닉네임이 변경되었습니다.");
    } catch (error) {
      const msg = error instanceof Error ? error.message : "닉네임 변경에 실패했습니다.";
      const lower = msg.toLowerCase();
      if (lower.includes("duplicate") || lower.includes("unique") || msg.includes("23505")) {
        setMessage("이미 사용 중인 닉네임입니다.");
      } else {
        setMessage(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card dialog-card my-info-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="my-info-header">
          <h3>내 정보</h3>
          <button type="button" className="my-info-close" onClick={onClose} aria-label="닫기">
            <svg viewBox="0 0 24 24" focusable="false">
              <path
                d="M6 6l12 12M18 6 6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
        <div className="my-info-body">
          <section className="my-info-section">
            <div className="my-info-section-title">
              <span className="my-info-section-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false">
                  <path
                    d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-3.86 0-7 1.79-7 4v1h14v-1c0-2.21-3.14-4-7-4Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
              <strong>계정 정보</strong>
            </div>
            {profile.isMember ? (
              <div className="my-info-detail-list">
                <div className="my-info-detail-row">
                  <span>이메일</span>
                  <b>{profile.email || "이메일 정보 없음"}</b>
                </div>
                <div className="my-info-detail-row">
                  <span>가입일</span>
                  <b>{profile.joinedAt || "정보 없음"}</b>
                </div>
              </div>
            ) : (
              <p className="my-info-helper">비회원 상태입니다.</p>
            )}
          </section>

          <section className="my-info-section">
            <div className="my-info-section-title">
              <span className="my-info-section-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false">
                  <path
                    d="M4 17.25V20h2.75L17.8 8.94l-2.75-2.75L4 17.25Zm14.71-9.04a1 1 0 0 0 0-1.42l-1.5-1.5a1 1 0 0 0-1.42 0l-1.17 1.17 2.75 2.75 1.34-1Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
              <strong>닉네임 변경</strong>
            </div>

            <p className="my-info-helper">현재 닉네임: {profile.nickname}</p>

            <div className="my-info-edit-row">
              <input
                className="my-info-input"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="새 닉네임을 입력"
                maxLength={10}
              />
              <button
                className="primary-button my-info-save"
                onClick={() => void saveNickname()}
                disabled={saving}
              >
                {saving ? "변경중..." : "변경"}
              </button>
            </div>

            {message ? <p className="my-info-message">{message}</p> : null}
          </section>

          <button className="my-info-logout" onClick={onLogout}>
            <span aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path
                  d="M10 17l5-5-5-5M15 12H3m7 7H7a2 2 0 0 1-2-2v-2m5-10H7a2 2 0 0 0-2 2v2m8 10h6a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            {profile.isMember ? "로그아웃" : "처음으로 돌아가기"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = "취소",
  onCancel,
  onConfirm,
  variant = "default",
  closeOnBackdrop = true,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
  variant?: "default" | "gameStart";
  closeOnBackdrop?: boolean;
}) {
  const isGameStart = variant === "gameStart";
  const [isClosing, setIsClosing] = useState(false);

  const closeWithAnimation = (callback: () => void) => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      callback();
    }, 180);
  };

  return (
    <div
      className={isClosing ? "modal-backdrop is-closing" : "modal-backdrop"}
      onClick={() => {
        if (!closeOnBackdrop) return;
        closeWithAnimation(onCancel);
      }}
    >
      <div
        className={
          isGameStart
            ? `modal-card dialog-card confirm-dialog game-start-confirm${isClosing ? " is-closing" : ""}`
            : `modal-card dialog-card confirm-dialog${isClosing ? " is-closing" : ""}`
        }
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3>{title}</h3>
        </div>
        <div className="modal-content dialog-body">
          <p className="confirm-description">{description}</p>
        </div>
        <div className={isGameStart ? "dialog-actions confirm-actions" : "dialog-actions"}>
          <button className="secondary-button" onClick={() => closeWithAnimation(onCancel)}>{cancelLabel}</button>
          <button className="primary-button" onClick={() => closeWithAnimation(onConfirm)}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function SimpleScreen({ title, description, onBack }: { title: string; description: string; onBack: () => void }) {
  return <section className="hero-shell"><div className="hero-card"><h2>{title}</h2><p>{description}</p><button className="primary-button" onClick={onBack}>확인</button></div></section>;
}

export function NavButton({ active, onClick, label, disabled }: { active: boolean; onClick: () => void; label: string; disabled?: boolean }) {
  return <button className={active ? "nav-button active" : "nav-button"} onClick={onClick} disabled={disabled}>{label}</button>;
}

