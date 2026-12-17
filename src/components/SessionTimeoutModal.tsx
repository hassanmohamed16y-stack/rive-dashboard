import React, { useState, useEffect, useCallback } from "react";
import { ShieldAlert, LogOut, RefreshCw } from "lucide-react";
import { signOut } from "../utils/signOut";
import { tr } from "../i18n/tr";

const INACTIVITY_LIMIT_MS = 15 * 60 * 1000;
const WARNING_DURATION_SEC = 60;

export const SessionTimeoutModal: React.FC = () => {
  const [isWarningOpen, setIsWarningOpen] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(WARNING_DURATION_SEC);

  const resetTimer = useCallback(() => {
    if (!isWarningOpen) {
      // User active
    }
  }, [isWarningOpen]);

  useEffect(() => {
    let inactivityTimer: ReturnType<typeof setTimeout>;

    const handleUserActivity = () => {
      if (!isWarningOpen) {
        clearTimeout(inactivityTimer);
        inactivityTimer = setTimeout(() => {
          setIsWarningOpen(true);
          setSecondsRemaining(WARNING_DURATION_SEC);
        }, INACTIVITY_LIMIT_MS);
      }
    };

    const events = ["mousemove", "keydown", "click", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, handleUserActivity));

    inactivityTimer = setTimeout(() => {
      setIsWarningOpen(true);
      setSecondsRemaining(WARNING_DURATION_SEC);
    }, INACTIVITY_LIMIT_MS);

    return () => {
      clearTimeout(inactivityTimer);
      events.forEach((ev) => window.removeEventListener(ev, handleUserActivity));
    };
  }, [isWarningOpen]);

  useEffect(() => {
    if (!isWarningOpen) return;

    if (secondsRemaining <= 0) {
      void signOut().finally(() => {
        window.location.href = "/login";
      });
      return;
    }

    const countdown = setInterval(() => {
      setSecondsRemaining((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(countdown);
  }, [isWarningOpen, secondsRemaining]);

  const handleExtendSession = () => {
    setIsWarningOpen(false);
    resetTimer();
  };

  const handleLogoutNow = () => {
    void signOut().finally(() => {
      window.location.href = "/login";
    });
  };

  if (!isWarningOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 space-y-4 text-center text-charcoal dark:text-slate-100">
        <div className="w-12 h-12 bg-amber-gold/10 text-amber-gold rounded-full flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>

        <div className="space-y-1">
          <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{tr("auto.a93ace03")}</h3>
          <p className="text-xs text-warm-gray leading-relaxed">{tr("auto.96ce867c")}</p>
        </div>

        <div className="py-3 bg-ivory rounded-xl border border-slate-200">
          <span className="text-3xl font-bold text-burgundy font-mono">{secondsRemaining}</span>
          <span className="text-xs text-warm-gray font-bold block mt-1">{tr("auto.8fdf716e")}</span>
        </div>

        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            onClick={handleLogoutNow}
            className="btn-secondary text-xs flex-1 flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>{tr("auto.5735e138")}</span>
          </button>

          <button
            onClick={handleExtendSession}
            className="btn-primary text-xs flex-1 flex items-center justify-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{tr("auto.6f7152a8")}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SessionTimeoutModal;
