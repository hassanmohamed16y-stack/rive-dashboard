import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Fingerprint, LogOut, Monitor, ShieldCheck } from "lucide-react";
import { useToast } from "../components/Toast";
import { getSessions, revokeOtherSessions, revokeSession, type LoginSession } from "../api/sessionsApi";
import { enableAppLock, getAppLock, isAppLockSupported, saveAppLock, type AppLockConfig } from "../pwa/appLock";
import { guessDeviceLabel } from "../pwa/push";
import { useRole } from "../context/RoleContext";
import { locale } from "../i18n/tr";

const card = "bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs";
const LOCK_OPTIONS = [1, 5, 15, 30];

export const SecurityPage: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();
  const { currentUser } = useRole();
  const [sessions, setSessions] = useState<LoginSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [lock, setLock] = useState<AppLockConfig | null>(() => getAppLock());
  const [lockSupported, setLockSupported] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSessions(await getSessions());
    } catch {
      showError(t("appSecurity.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [showError, t]);

  useEffect(() => {
    void load();
    void isAppLockSupported().then(setLockSupported);
  }, [load]);

  const signOut = async (s: LoginSession) => {
    if (!window.confirm(t("appSecurity.signOutConfirm"))) return;
    setBusy(s.id);
    try {
      await revokeSession(s.id);
      showSuccess(t("appSecurity.signedOut"));
      await load();
    } catch {
      showError(t("appSecurity.failed"));
    } finally {
      setBusy(null);
    }
  };

  const signOutOthers = async () => {
    if (!window.confirm(t("appSecurity.othersConfirm"))) return;
    setBusy("others");
    try {
      await revokeOtherSessions();
      showSuccess(t("appSecurity.signedOut"));
      await load();
    } catch {
      showError(t("appSecurity.failed"));
    } finally {
      setBusy(null);
    }
  };

  const turnLockOn = async () => {
    setBusy("lock");
    try {
      const label = currentUser?.email || currentUser?.fullName || "RIVÉ Admin";
      setLock(await enableAppLock(label, 5));
      showSuccess(t("appSecurity.lockOn"));
    } catch {
      showError(t("appSecurity.lockFailed"));
    } finally {
      setBusy(null);
    }
  };

  const turnLockOff = () => {
    saveAppLock(null);
    setLock(null);
    showSuccess(t("appSecurity.lockOff"));
  };

  const setLockAfter = (minutes: number) => {
    if (!lock) return;
    const next = { ...lock, lockAfterMinutes: minutes };
    saveAppLock(next);
    setLock(next);
  };

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(locale(), {
      timeZone: "Africa/Cairo",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  const others = sessions.filter((s) => !s.current).length;

  return (
    <div className="space-y-6 pb-10">
      <div className={card}>
        <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-gold" /> {t("appSecurity.title")}
        </h1>
        <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{t("appSecurity.subtitle")}</p>
      </div>

      <section className={card} aria-labelledby="lock-title">
        <h2
          id="lock-title"
          className="font-heading text-base font-bold text-charcoal dark:text-white flex items-center gap-2"
        >
          <Fingerprint className="w-5 h-5 text-gold" /> {t("appSecurity.lockTitle")}
        </h2>
        <p className="text-xs text-warm-gray dark:text-slate-400 mt-1 mb-3">{t("appSecurity.lockHint")}</p>
        {lockSupported === false ? (
          <p className="text-xs text-warm-gray">{t("appSecurity.lockUnsupported")}</p>
        ) : lock ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-sage">{t("appSecurity.lockIsOn")}</span>
            <label className="text-xs text-warm-gray flex items-center gap-2">
              {t("appSecurity.lockAfter")}
              <select
                value={lock.lockAfterMinutes}
                onChange={(e) => setLockAfter(Number(e.target.value))}
                className="px-2 py-1.5 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm"
              >
                {LOCK_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m} {t("appPush.minutes")}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="text-xs text-burgundy" onClick={turnLockOff}>
              {t("appSecurity.turnLockOff")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn-primary text-xs"
            disabled={busy !== null}
            onClick={() => void turnLockOn()}
          >
            {t("appSecurity.turnLockOn")}
          </button>
        )}
      </section>

      <section className={card} aria-labelledby="sessions-title">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2
            id="sessions-title"
            className="font-heading text-base font-bold text-charcoal dark:text-white flex items-center gap-2"
          >
            <Monitor className="w-5 h-5 text-gold" /> {t("appSecurity.sessionsTitle")}
          </h2>
          {others > 0 && (
            <button
              type="button"
              className="btn-secondary text-xs"
              disabled={busy !== null}
              onClick={() => void signOutOthers()}
            >
              {t("appSecurity.signOutOthers")}
            </button>
          )}
        </div>
        <p className="text-xs text-warm-gray dark:text-slate-400 mb-4">{t("appSecurity.sessionsHint")}</p>
        {!loading && sessions.length === 0 && <p className="text-sm text-warm-gray">{t("appSecurity.noSessions")}</p>}
        <ul className="space-y-3">
          {sessions.map((s) => (
            <li
              key={s.id}
              data-testid="session-row"
              className="flex flex-wrap items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700"
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-charcoal dark:text-white">
                  {s.userAgent ? guessDeviceLabel(s.userAgent) : t("appSecurity.unknownDevice")}
                  {s.current && (
                    <span className="ms-2 text-[11px] px-2 py-0.5 rounded-lg bg-sage/10 text-sage">
                      {t("appPush.thisOne")}
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-warm-gray mt-1">
                  {t("appSecurity.lastActive")}: {fmt(s.lastActiveAt)}
                  {s.ip ? ` · IP ${s.ip}` : ""}
                </p>
              </div>
              {!s.current && (
                <button
                  type="button"
                  className="text-xs text-burgundy flex items-center gap-1"
                  disabled={busy !== null}
                  onClick={() => void signOut(s)}
                >
                  <LogOut className="w-4 h-4" /> {t("appSecurity.signOut")}
                </button>
              )}
            </li>
          ))}
        </ul>
        <p className="text-[11px] text-warm-gray mt-4">{t("appSecurity.idleNote")}</p>
      </section>
    </div>
  );
};

export default SecurityPage;
