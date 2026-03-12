import { ChangeEvent, FormEvent, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase/client";

type Props = { onAuthSuccess: () => void };

function isValidEmail(value: string): boolean {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[A-Za-z]{2,}$/;
  return emailRegex.test(value);
}

export function SignupAndLoginScreen({ onAuthSuccess }: Props) {
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [nickname, setNickname] = useState("");
  const [checkedNickname, setCheckedNickname] = useState(false);
  const [nicknameAvailable, setNicknameAvailable] = useState(false);
  const [checkingNickname, setCheckingNickname] = useState(false);
  const [nicknameMessage, setNicknameMessage] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const messageIsSuccess = useMemo(() => message.includes("성공"), [message]);

  const onNicknameChanged = (event: ChangeEvent<HTMLInputElement>) => {
    setNickname(event.target.value);
    if (checkedNickname) {
      setCheckedNickname(false);
      setNicknameAvailable(false);
      setNicknameMessage("");
    }
  };

  const checkNicknameDuplicate = async () => {
    if (!supabase) return;
    const value = nickname.trim();

    if (!value) {
      setNicknameMessage("닉네임을 입력해주세요.");
      setCheckedNickname(false);
      setNicknameAvailable(false);
      return;
    }
    if (value.length > 12) {
      setNicknameMessage("닉네임은 12자 이하로 입력해주세요.");
      setCheckedNickname(false);
      setNicknameAvailable(false);
      return;
    }

    setCheckingNickname(true);
    setNicknameMessage("");
    try {
      const { data, error } = await supabase.rpc("check_nickname_available", {
        p_nickname: value,
      });

      if (error) throw error;
      const available = Boolean(data);
      setCheckedNickname(true);
      setNicknameAvailable(available);
      setNicknameMessage(available ? "사용 가능한 닉네임입니다." : "이미 사용 중인 닉네임입니다.");
    } catch {
      setCheckedNickname(false);
      setNicknameAvailable(false);
      setNicknameMessage("중복 체크에 실패했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setCheckingNickname(false);
    }
  };

  const resetAuthForm = (nextSignup: boolean) => {
    setIsSignup(nextSignup);
    setEmail("");
    setPassword("");
    setPasswordConfirm("");
    setNickname("");
    setCheckedNickname(false);
    setNicknameAvailable(false);
    setNicknameMessage("");
    setMessage("");
    setLoading(false);
  };

  const handleAuth = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;

    setLoading(true);
    setMessage("");
    const normalizedEmail = email.trim();

    if (isSignup) {
      if (!isValidEmail(normalizedEmail)) {
        setMessage("에러: 올바른 이메일 형식을 입력해주세요.");
        setLoading(false);
        return;
      }
      if (password.length < 8) {
        setMessage("에러: 비밀번호는 8자리 이상이어야 합니다.");
        setLoading(false);
        return;
      }
      if (password !== passwordConfirm) {
        setMessage("에러: 비밀번호가 일치하지 않습니다.");
        setLoading(false);
        return;
      }
      if (!nickname.trim()) {
        setMessage("에러: 닉네임을 입력해주세요.");
        setLoading(false);
        return;
      }
      if (nickname.trim().length > 12) {
        setMessage("에러: 닉네임은 12자 이하로 입력해주세요.");
        setLoading(false);
        return;
      }
      if (!checkedNickname || !nicknameAvailable) {
        setMessage("에러: 닉네임 중복 체크를 해주세요.");
        setLoading(false);
        return;
      }
    }

    try {
      if (isSignup) {
        const signup = await supabase.auth.signUp({ email: normalizedEmail, password });
        if (signup.error || !signup.data.user) {
          setMessage(`에러: ${signup.error?.message ?? "회원가입 실패"}`);
          return;
        }

        const { error } = await supabase.from("user_profiles").insert({
          id: signup.data.user.id,
          nickname: nickname.trim(),
        });
        if (error) throw error;

        setMessage("회원가입 성공! 이메일을 확인해주세요.");
        setLoading(false);
        return;
      }

      const signin = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (signin.error || !signin.data.user) {
        setMessage(`에러: ${signin.error?.message ?? "로그인 실패"}`);
        return;
      }

      setMessage("로그인 성공!");
      onAuthSuccess();
    } catch (error) {
      const msg = error instanceof Error ? error.message : "인증 중 오류가 발생했습니다.";
      const lower = msg.toLowerCase();
      if (lower.includes("duplicate") || lower.includes("unique") || msg.includes("23505")) {
        setCheckedNickname(false);
        setNicknameAvailable(false);
        setNicknameMessage("이미 사용 중인 닉네임입니다.");
        setMessage("에러: 이미 사용 중인 닉네임입니다. 다른 닉네임을 선택해주세요.");
      } else {
        setMessage(`에러: ${msg}`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="hero-shell auth-screen">
      <div className="auth-floating-bg" aria-hidden="true">
        <span className="auth-shape shape-a" />
        <span className="auth-shape shape-b" />
        <span className="auth-shape shape-c" />
        <span className="auth-shape shape-d" />
      </div>
      <form className="auth-mobile-card" onSubmit={handleAuth}>
        <header className="auth-mobile-title">
          <h1>상식퀴즈</h1>
          <div className="auth-mobile-title-line" />
          <p>{isSignup ? "새로운 계정 만들기" : "다시 만나서 반가워요"}</p>
        </header>

        <div className="auth-mobile-fields">
          <label className="auth-mobile-field">
            <span>이메일</span>
            <input
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@email.com"
              autoComplete="email"
            />
          </label>

          <label className="auth-mobile-field">
            <span>비밀번호</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8자리 이상 입력"
              autoComplete={isSignup ? "new-password" : "current-password"}
            />
          </label>

          {isSignup && (
            <>
              <label className="auth-mobile-field">
                <span>비밀번호 확인</span>
                <input
                  type="password"
                  value={passwordConfirm}
                  onChange={(e) => setPasswordConfirm(e.target.value)}
                  placeholder="비밀번호를 다시 입력"
                  autoComplete="new-password"
                />
              </label>

              <div className="auth-mobile-nickname-wrap">
                <label className="auth-mobile-field">
                  <span>닉네임</span>
                  <input
                    type="text"
                    value={nickname}
                    onChange={onNicknameChanged}
                    placeholder="12자 이하"
                    maxLength={12}
                  />
                </label>
                <button
                  type="button"
                  className="auth-mobile-check-btn"
                  onClick={() => void checkNicknameDuplicate()}
                  disabled={checkingNickname}
                >
                  {checkingNickname ? "확인중..." : "중복확인"}
                </button>
              </div>

              {nicknameMessage && (
                <p className={nicknameAvailable ? "auth-inline-message success" : "auth-inline-message error"}>
                  {nicknameMessage}
                </p>
              )}
            </>
          )}
        </div>

        {message && (
          <p className={messageIsSuccess ? "auth-message success" : "auth-message error"}>
            {message}
          </p>
        )}

        <button type="submit" className="auth-mobile-main-btn" disabled={loading}>
          {loading ? "처리중..." : isSignup ? "회원가입" : "로그인"}
        </button>

        <button
          type="button"
          className="auth-mobile-toggle-btn"
          onClick={() => resetAuthForm(!isSignup)}
        >
          {isSignup ? "이미 계정이 있으신가요? 로그인하기" : "계정이 없으신가요? 회원가입하기"}
        </button>
      </form>
    </section>
  );
}
