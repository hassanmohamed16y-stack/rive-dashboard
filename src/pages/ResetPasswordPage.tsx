import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Lock, ArrowRight, KeyRound, Globe, CheckCircle2, Sun, Moon } from "lucide-react";
import axios from "axios";
import apiClient from "../api/apiClient";
import { useToast } from "../components/Toast";
import { useTheme } from "../context/ThemeContext";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // P2b-S4-6: read the token once into memory, then drop it from the address bar and the history entry.
  const [tokenFromUrl] = useState(() => searchParams.get("token") || "");
  useEffect(() => {
    if (window.location.search.includes("token")) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
    // While this page is open the browser must not send a referrer anywhere.
    const meta = document.createElement("meta");
    meta.name = "referrer";
    meta.content = "no-referrer";
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
  }, []);

  const { showSuccess, showError } = useToast();
  const { theme, toggleTheme } = useTheme();
  const { i18n } = useTranslation();

  const currentLang = i18n.language || "ar";

  const toggleLanguage = () => {
    const nextLang = currentLang.startsWith("ar") ? "en" : "ar";
    i18n.changeLanguage(nextLang);
  };

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!tokenFromUrl.trim()) {
      const msg = tr("auto.0f05cc7c");
      setErrorMessage(msg);
      showError(msg);
      return;
    }

    if (!newPassword.trim() || !confirmPassword.trim()) {
      showError(tr("auto.ee67e980"));
      return;
    }

    if (newPassword.length < 8) {
      showError(tr("auto.5e291934"));
      return;
    }

    if (!/[A-Z]/.test(newPassword)) {
      showError(tr("auto.0a706d14"));
      return;
    }

    if (!/[a-z]/.test(newPassword)) {
      showError(tr("auto.912dead9"));
      return;
    }

    if (!/[0-9]/.test(newPassword)) {
      showError(tr("auto.4db18916"));
      return;
    }

    if (newPassword !== confirmPassword) {
      showError(tr("auto.3c26da10"));
      return;
    }

    setIsLoading(true);

    try {
      await apiClient.post("/api/v1/auth/reset-password", {
        token: tokenFromUrl.trim(),
        newPassword: newPassword.trim(),
      });

      setIsSuccess(true);
      showSuccess(tr("auto.5067e435"));
      setTimeout(() => {
        navigate("/login", { replace: true });
      }, 2500);
    } catch (err: unknown) {
      console.error("خطأ في إعادة تعيين كلمة المرور:", logSafe(err));
      const msg =
        axios.isAxiosError(err) && (err.response?.data?.message || err.response?.data?.error)
          ? err.response.data.message || err.response.data.error
          : tr("auto.44aff9c6");
      setErrorMessage(msg);
      showError(msg);
    } finally {
      setIsLoading(false);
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
            {isSuccess ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            ) : (
              <KeyRound className="w-6 h-6 text-[#C9A27E]" />
            )}
          </div>
          <h1 className="font-heading text-2xl font-bold text-[#5A3E2B] dark:text-[#F3EDE7] tracking-wider">
            {tr("auto.c7ab16ca")}
          </h1>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1 max-w-xs font-medium">{tr("auto.8bdef4bc")}</p>
        </div>

        {!tokenFromUrl && (
          <div className="p-4 bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 rounded-2xl text-xs font-semibold text-center mb-6">
            {tr("auto.bfa93d54")}
          </div>
        )}

        {errorMessage && (
          <div className="p-4 bg-red-500/10 border border-red-500/30 text-red-800 dark:text-red-300 rounded-2xl text-xs font-semibold text-center mb-6">
            {errorMessage}
          </div>
        )}

        {isSuccess ? (
          <div className="space-y-4 text-center">
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 rounded-2xl text-xs font-bold">
              {tr("auto.30166662")}
            </div>
            <button
              onClick={() => navigate("/login", { replace: true })}
              className="w-full btn-primary py-3 text-xs font-bold"
            >
              {tr("auto.56d7cc9c")}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-[#786556] dark:text-[#B3A294] mb-1.5">
                {tr("auto.a29c7e96")}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#786556] dark:text-[#B3A294] absolute start-4 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full ps-10 pe-4 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-700 rounded-full text-xs text-[#5A3E2B] dark:text-[#F3EDE7] placeholder-[#786556]/60 focus:outline-none focus:border-[#C9A27E] transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#786556] dark:text-[#B3A294] mb-1.5">
                {tr("auto.50eb92a4")}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#786556] dark:text-[#B3A294] absolute start-4 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full ps-10 pe-4 py-2.5 bg-[#FFF8F2] dark:bg-[#241E19] border border-[#EFE5DC] dark:border-slate-700 rounded-full text-xs text-[#5A3E2B] dark:text-[#F3EDE7] placeholder-[#786556]/60 focus:outline-none focus:border-[#C9A27E] transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading || !tokenFromUrl}
              className="w-full btn-primary py-3 flex items-center justify-center gap-2 text-xs font-bold disabled:opacity-60"
            >
              {isLoading ? (
                <span>{tr("auto.898769fc")}</span>
              ) : (
                <>
                  <span>{tr("auto.dce49d9f")}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate("/login")}
              className="w-full text-center text-xs font-semibold text-[#786556] dark:text-[#B3A294] hover:text-[#C9A27E] transition-colors"
            >
              {tr("auto.48725115")}
            </button>
          </form>
        )}
      </div>
    </main>
  );
};

export default ResetPasswordPage;
