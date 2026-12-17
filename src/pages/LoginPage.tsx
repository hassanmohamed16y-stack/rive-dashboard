import React, { useState, useRef, useEffect } from "react";
import { useNavigate, Navigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Lock, Mail, User, ArrowRight, KeyRound, ArrowLeft, Globe, Key, Sun, Moon } from "lucide-react";
import axios from "axios";
import apiClient, { getLoginEndpoint } from "../api/apiClient";
import { verifyTwoFactor } from "../api/twoFactorApi";
import { markSignedIn, isAuthenticated, clearSession } from "../utils/auth";
import { useToast } from "../components/Toast";
import { useTheme } from "../context/ThemeContext";
import { useRole, isStaffProfile } from "../context/RoleContext";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const { refreshCurrentUser } = useRole();
  const { theme, toggleTheme } = useTheme();
  const { t, i18n } = useTranslation();

  const currentLang = i18n.language || "ar";

  const toggleLanguage = () => {
    const nextLang = currentLang.startsWith("ar") ? "en" : "ar";
    i18n.changeLanguage(nextLang);
  };

  const [step, setStep] = useState<"login" | "2fa" | "forgot_password">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [forgotEmail, setForgotEmail] = useState("");
  const [isSendingForgot, setIsSendingForgot] = useState(false);
  const [forgotSubmitted, setForgotSubmitted] = useState(false);

  // 2FA state
  const [pendingTwoFactorToken, setPendingTwoFactorToken] = useState<string | null>(null);
  const [twoFactorTokenReceivedAt, setTwoFactorTokenReceivedAt] = useState<number | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState<string[]>(["", "", "", "", "", ""]);
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState("");
  const [isVerifying2FA, setIsVerifying2FA] = useState(false);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Sent here because the account is a store customer, not staff.
  const location = useLocation();
  const notAdminRedirect = new window.URLSearchParams(location.search).get("reason") === "not-admin";
  useEffect(() => {
    if (notAdminRedirect) showError(tr("common.notAdmin"));
  }, [notAdminRedirect, showError]);

  /** The API set the session cookies; remember it, then let only staff accounts in. Returns false when refused. */
  const startStaffSession = async (csrfToken: string): Promise<boolean> => {
    markSignedIn(csrfToken);
    const user = await refreshCurrentUser();
    // Phase 4D (SEC-A2): no confirmed staff profile, no dashboard. A failed check is not a pass.
    if (!user) {
      clearSession();
      showError(tr("sessionGuard.loginCheckFailed"));
      return false;
    }
    if (!isStaffProfile(user)) {
      clearSession();
      showError(tr("common.notAdmin"));
      return false;
    }
    return true;
  };

  if (isAuthenticated()) {
    return <Navigate to="/dashboard" replace />;
  }

  const reset2FAState = () => {
    setPendingTwoFactorToken(null);
    setTwoFactorTokenReceivedAt(null);
    setTwoFactorCode(["", "", "", "", "", ""]);
    setRecoveryCodeInput("");
    setUseRecoveryCode(false);
    setIsVerifying2FA(false);
  };

  const welcomeMessage = (user?: { fullName?: string; name?: string }) => {
    const name = (user?.fullName || user?.name || "").trim();
    return name ? t("login.welcomeBack", { name }) : t("login.loginSuccess");
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email.trim() || !password.trim()) {
      showError(tr("auto.a81fe1cc"));
      return;
    }

    setIsLoading(true);

    try {
      const endpoint = getLoginEndpoint();
      const response = await apiClient.post(endpoint, {
        email: email.trim(),
        password: password.trim(),
      });

      const data = response.data?.data || response.data;

      // Handle 2FA Required
      if (data?.twoFactorRequired) {
        if (!data.twoFactorToken) {
          showError(tr("auto.36bc62dd"));
          return;
        }
        setPendingTwoFactorToken(data.twoFactorToken);
        setTwoFactorTokenReceivedAt(Date.now());
        setStep("2fa");
        return;
      }

      const csrfToken = data?.authMode === "cookie" ? data?.csrfToken : undefined;

      if (csrfToken) {
        if (!(await startStaffSession(csrfToken))) return;

        if (data?.requires2FASetup) {
          showSuccess(tr("auto.5ac0421d"));
          navigate("/dashboard/settings", { replace: true });
          return;
        }

        showSuccess(welcomeMessage(data?.user));
        navigate("/dashboard", { replace: true });
      } else {
        showError(tr("auto.81049477"));
      }
    } catch (err: unknown) {
      console.error("خطأ أثناء تسجيل الدخول:", logSafe(err));
      if (axios.isAxiosError(err) && err.response?.status === 503) {
        const msg = err.response.data?.message || err.response.data?.error || tr("auto.5edf785a");
        showError(msg);
      } else {
        const errorMessage =
          axios.isAxiosError(err) && (err.response?.data?.message || err.response?.data?.error)
            ? err.response.data.message || err.response.data.error
            : tr("auto.4ece99e5");
        showError(errorMessage);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handle2FAInputChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const newCode = [...twoFactorCode];
    newCode[index] = value.slice(-1);
    setTwoFactorCode(newCode);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handle2FAKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !twoFactorCode[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handle2FAPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData("text").trim();
    if (!/^\d{6}$/.test(pastedData)) return;

    const digits = pastedData.split("");
    setTwoFactorCode(digits);
    inputRefs.current[5]?.focus();
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!pendingTwoFactorToken) {
      showError(tr("auto.b3b9de91"));
      reset2FAState();
      setStep("login");
      return;
    }

    // Client-side 5-minute expiration check (twoFactorToken lives for 5 minutes)
    if (twoFactorTokenReceivedAt && Date.now() - twoFactorTokenReceivedAt > 5 * 60 * 1000) {
      showError(tr("auto.b3b9de91"));
      reset2FAState();
      setStep("login");
      return;
    }

    const codeToSubmit = useRecoveryCode ? recoveryCodeInput.trim() : twoFactorCode.join("").trim();

    if (!codeToSubmit || (!useRecoveryCode && codeToSubmit.length !== 6)) {
      showError(useRecoveryCode ? tr("auto.718d03b8") : tr("auto.71f18a73"));
      return;
    }

    setIsVerifying2FA(true);

    try {
      const res = await verifyTwoFactor(pendingTwoFactorToken, codeToSubmit);

      const csrfToken = res.authMode === "cookie" ? res.csrfToken : undefined;

      if (csrfToken) {
        if (!(await startStaffSession(csrfToken))) {
          reset2FAState();
          return;
        }
        reset2FAState();
        showSuccess(welcomeMessage((res as { user?: { fullName?: string; name?: string } }).user));
        navigate("/dashboard", { replace: true });
      } else {
        showError(tr("auto.81049477"));
      }
    } catch (err: unknown) {
      console.error("خطأ أثناء التحقق من 2FA:", logSafe(err));
      let backendMsg = tr("auto.28ed4e2b");

      if (axios.isAxiosError(err)) {
        backendMsg = err.response?.data?.message || err.response?.data?.error || backendMsg;
      } else if (err instanceof Error) {
        backendMsg = err.message;
      }

      showError(backendMsg);

      // Return to password step if exact token expiration error message is returned
      if (backendMsg === "Invalid or expired two-factor token" || backendMsg === tr("serverErrors.twoFactorExpired")) {
        reset2FAState();
        setStep("login");
      }
      // For status 401 with other messages (e.g., "Invalid credentials" / wrong code), stay on 2FA code step
    } finally {
      setIsVerifying2FA(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      showError(tr("auto.ba1d3e0f"));
      return;
    }
    setIsSendingForgot(true);
    try {
      await apiClient.post("/api/v1/auth/forgot-password", {
        email: forgotEmail.trim(),
      });
      setForgotSubmitted(true);
      showSuccess(tr("auto.b0d1dc3e"));
    } catch (err: unknown) {
      console.error("خطأ استعادة كلمة المرور:", logSafe(err));
      const errorMessage =
        axios.isAxiosError(err) && (err.response?.data?.message || err.response?.data?.error)
          ? err.response.data.message || err.response.data.error
          : tr("auto.4f845231");
      showError(errorMessage);
    } finally {
      setIsSendingForgot(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FBF3EC] dark:bg-[#1C1714] text-[#5A3E2B] dark:text-[#F3EDE7] flex items-center justify-center p-4 relative transition-colors duration-200">
      <div className="absolute top-4 start-4 flex items-center gap-2">
        <button
          onClick={toggleLanguage}
          className="px-3.5 py-1.5 rounded-full bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#F5EBE1] transition-colors border border-[#EFE5DC] dark:border-slate-800 text-xs font-semibold flex items-center gap-1.5 shadow-xs"
          title={tr("auto.ac33b45d")}
        >
          <Globe className="w-4 h-4 text-[#C9A27E]" />
          <span>{currentLang.startsWith("ar") ? "English" : "العربية"}</span>
        </button>

        <button
          onClick={toggleTheme}
          className="p-2 rounded-full bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] hover:bg-[#F5EBE1] transition-colors border border-[#EFE5DC] dark:border-slate-800 text-xs shadow-xs"
          title={theme === "dark" ? "Light Mode" : "Dark Mode"}
        >
          {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <div className="w-full max-w-md bg-[#FFFBF7] dark:bg-[#27201B] text-[#5A3E2B] dark:text-[#F3EDE7] rounded-[28px] shadow-[0_8px_30px_rgba(120,85,55,0.08)] p-6 sm:p-8 border border-[#EFE5DC]/80 dark:border-slate-800 transition-all">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-12 h-12 bg-[#F3E8DD] dark:bg-[#342B23] rounded-full flex items-center justify-center text-[#5A3E2B] dark:text-[#C9A27E] mb-3">
            {step === "login" ? (
              <span className="font-heading text-2xl font-bold leading-none text-[#C9A27E]">R</span>
            ) : (
              <KeyRound className="w-6 h-6 text-[#C9A27E]" />
            )}
          </div>
          <h1 className="font-heading text-2xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7] tracking-wider">
            {step === "login" ? "RIVÉ" : step === "2fa" ? t("login.twoFactorTitle") : tr("auto.d5036f51")}
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1 max-w-xs font-medium">
            {step === "login"
              ? t("login.subtitle")
              : step === "2fa"
                ? t("login.twoFactorSubtitle")
                : tr("auto.5968611c")}
          </p>
        </div>

        {step === "login" && (
          <form onSubmit={handleSubmitPassword} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-[#786556] dark:text-[#B3A294] mb-1.5">
                {t("login.username")}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#786556] dark:text-[#B3A294] absolute start-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tr("auto.33af0c7e")}
                  className="w-full ps-10 pe-4 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-700 rounded-full text-xs text-[#5A3E2B] dark:text-[#F3EDE7] placeholder-[#786556]/60 focus:outline-none focus:border-[#C9A27E] transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#786556] dark:text-[#B3A294] mb-1.5">
                {t("login.password")}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#786556] dark:text-[#B3A294] absolute start-4 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full ps-10 pe-4 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-700 rounded-full text-xs text-[#5A3E2B] dark:text-[#F3EDE7] placeholder-[#786556]/60 focus:outline-none focus:border-[#C9A27E] transition-all"
                />
              </div>
              <div className="flex justify-end mt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setStep("forgot_password");
                    setForgotEmail(email);
                    setForgotSubmitted(false);
                  }}
                  className="text-[11px] font-semibold text-[#786556] dark:text-[#B3A294] hover:text-[#C9A27E] transition-colors"
                >
                  {tr("auto.6fc7ec1b")}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full btn-primary py-3 flex items-center justify-center gap-2 text-xs font-bold disabled:opacity-60"
            >
              {isLoading ? (
                <span>{t("login.submitting")}</span>
              ) : (
                <>
                  <span>{t("login.submit")}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </>
              )}
            </button>
          </form>
        )}

        {step === "forgot_password" && (
          <div className="space-y-5">
            {forgotSubmitted ? (
              <div className="space-y-4 text-center">
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 rounded-2xl text-xs font-bold">
                  {tr("auto.de0f7aa6")}
                </div>
                <button
                  type="button"
                  onClick={() => setStep("login")}
                  className="w-full btn-primary py-3 text-xs font-bold"
                >
                  {tr("auto.48725115")}
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotPasswordSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-[#786556] dark:text-[#B3A294] mb-1.5">
                    {tr("auto.caacaad9")}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#786556] dark:text-[#B3A294] absolute start-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder={t("login.emailPlaceholder")}
                      className="w-full ps-10 pe-4 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-700 rounded-full text-xs text-[#5A3E2B] dark:text-[#F3EDE7] placeholder-[#786556]/60 focus:outline-none focus:border-[#C9A27E] transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSendingForgot}
                  className="w-full btn-primary py-3 flex items-center justify-center gap-2 text-xs font-bold disabled:opacity-60"
                >
                  {isSendingForgot ? (
                    <span>{tr("auto.b303cc20")}</span>
                  ) : (
                    <>
                      <span>{tr("auto.2f5a2ba6")}</span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </>
                  )}
                </button>

                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setStep("login")}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#786556] dark:text-[#B3A294] hover:text-[#C9A27E] transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                    <span>{tr("auto.48725115")}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {step === "2fa" && (
          <form onSubmit={handleVerify2FA} className="space-y-6">
            {useRecoveryCode ? (
              <div>
                <label className="block text-xs font-semibold text-[#786556] dark:text-[#B3A294] mb-1.5">
                  {tr("auto.159dd76f")}
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-[#786556] dark:text-[#B3A294] absolute start-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={recoveryCodeInput}
                    onChange={(e) => setRecoveryCodeInput(e.target.value)}
                    placeholder={tr("auto.d44a981c")}
                    className="w-full ps-10 pe-4 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-700 rounded-full text-xs text-[#5A3E2B] dark:text-[#F3EDE7] placeholder-[#786556]/60 focus:outline-none focus:border-[#C9A27E] transition-all"
                  />
                </div>
              </div>
            ) : (
              <div className="flex justify-between items-center gap-2 dir-ltr" dir="ltr">
                {twoFactorCode.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    type="text"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handle2FAInputChange(index, e.target.value)}
                    onKeyDown={(e) => handle2FAKeyDown(index, e)}
                    onPaste={handle2FAPaste}
                    className="w-11 h-12 text-center text-lg font-bold bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-700 rounded-2xl text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
                    autoFocus={index === 0}
                  />
                ))}
              </div>
            )}

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setUseRecoveryCode(!useRecoveryCode)}
                className="text-xs font-semibold text-[#786556] dark:text-[#B3A294] hover:text-[#C9A27E] transition-colors"
              >
                {useRecoveryCode ? tr("auto.b6d1cb5d") : tr("auto.53ef248f")}
              </button>
            </div>

            <button
              type="submit"
              disabled={isVerifying2FA}
              className="w-full btn-primary py-3 flex items-center justify-center gap-2 text-xs font-bold disabled:opacity-60"
            >
              {isVerifying2FA ? (
                <span>{tr("auto.a786bc53")}</span>
              ) : (
                <>
                  <span>{t("login.verifySubmit")}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between text-xs text-[#786556] dark:text-[#B3A294] pt-2 border-t border-[#EFE5DC] dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  reset2FAState();
                  setStep("login");
                }}
                className="flex items-center gap-1 text-[#5A3E2B] dark:text-[#F3EDE7] hover:text-[#C9A27E] font-semibold transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                <span>{tr("auto.48725115")}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
};

export default LoginPage;
