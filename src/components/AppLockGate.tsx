import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Fingerprint, LogOut } from "lucide-react";
import { getAppLock, unlockWithDevice } from "../pwa/appLock";

const HIDDEN_AT_KEY = "rive_admin_hidden_at";

/**
 * Covers the dashboard until the fingerprint/face check passes, when the app lock is on:
 * on start, and when the app comes back after being in the background longer than the limit.
 */
export const AppLockGate: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const { t } = useTranslation();
  const [locked, setLocked] = useState<boolean>(() => getAppLock() !== null);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const tried = useRef(false);

  const unlock = useCallback(async () => {
    const config = getAppLock();
    if (!config) {
      setLocked(false);
      return;
    }
    setChecking(true);
    setFailed(false);
    const ok = await unlockWithDevice(config);
    setChecking(false);
    if (ok) setLocked(false);
    else setFailed(true);
  }, []);

  useEffect(() => {
    if (locked && !tried.current) {
      tried.current = true;
      void unlock();
    }
  }, [locked, unlock]);

  useEffect(() => {
    const onVisibility = () => {
      const config = getAppLock();
      if (!config) return;
      if (document.visibilityState === "hidden") {
        sessionStorage.setItem(HIDDEN_AT_KEY, String(Date.now()));
        return;
      }
      const hiddenAt = Number(sessionStorage.getItem(HIDDEN_AT_KEY) || 0);
      if (hiddenAt && Date.now() - hiddenAt >= config.lockAfterMinutes * 60_000) {
        tried.current = false;
        setLocked(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  if (!locked) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("appSecurity.lockedTitle")}
      className="fixed inset-0 z-[100] bg-ivory dark:bg-[#121212] flex items-center justify-center p-6"
    >
      <div className="max-w-sm w-full text-center space-y-4">
        <img src="/icons/icon-192.png" alt="RIVÉ" className="w-16 h-16 rounded-2xl mx-auto" />
        <h2 className="font-heading text-lg font-bold text-charcoal dark:text-white">{t("appSecurity.lockedTitle")}</h2>
        <p className="text-xs text-warm-gray dark:text-slate-400">{t("appSecurity.lockedHint")}</p>
        {failed && <p className="text-xs text-burgundy">{t("appSecurity.unlockFailed")}</p>}
        <button
          type="button"
          className="btn-primary text-sm w-full flex items-center justify-center gap-2 py-3"
          disabled={checking}
          onClick={() => void unlock()}
        >
          <Fingerprint className="w-5 h-5" /> {t("appSecurity.unlock")}
        </button>
        <button
          type="button"
          className="text-xs text-warm-gray flex items-center justify-center gap-2 w-full"
          onClick={onLogout}
        >
          <LogOut className="w-4 h-4" /> {t("appSecurity.logoutInstead")}
        </button>
      </div>
    </div>
  );
};

export default AppLockGate;
