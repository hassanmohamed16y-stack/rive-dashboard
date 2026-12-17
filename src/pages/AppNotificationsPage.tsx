import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Bell, BellOff, CheckCircle2, Download, Moon, Send, Smartphone, Trash2 } from "lucide-react";
import { useToast } from "../components/Toast";
import ReminderSetting from "../components/ReminderSetting";
import AppearanceSetting from "../components/AppearanceSetting";
import {
  getPushConfig,
  getPushDevices,
  getPushKinds,
  registerPushDevice,
  removePushDevice,
  sendTestPush,
  updatePushDevice,
  type PushConfig,
  type PushDevice,
  type PushKind,
} from "../api/pushApi";
import { canPromptInstall, isIos, isStandalone, onInstallAvailabilityChange, promptInstall } from "../pwa/install";
import {
  currentSubscription,
  guessDeviceLabel,
  isPushSupported,
  notificationPermission,
  subscribeThisDevice,
  unsubscribeThisDevice,
} from "../pwa/push";
import { minutesToTime, timeToMinutes } from "../utils/timeOfDay";

const inputCls =
  "px-3 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-charcoal dark:text-white focus:outline-none focus:border-gold";

const card = "bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs";

type DeviceDraft = { label: string; kinds: string[]; quiet: boolean; quietStart: string; quietEnd: string };

const toDraft = (d: PushDevice): DeviceDraft => ({
  label: d.label ?? "",
  kinds: d.kinds,
  quiet: d.quietStart !== null && d.quietEnd !== null,
  quietStart: minutesToTime(d.quietStart ?? 23 * 60),
  quietEnd: minutesToTime(d.quietEnd ?? 8 * 60),
});

export const AppNotificationsPage: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [kinds, setKinds] = useState<PushKind[]>([]);
  const [devices, setDevices] = useState<PushDevice[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DeviceDraft>>({});
  const [thisEndpoint, setThisEndpoint] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [, forceRender] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, k, list, sub] = await Promise.all([
        getPushConfig(),
        getPushKinds(),
        getPushDevices(),
        currentSubscription().catch(() => null),
      ]);
      setConfig(cfg);
      setKinds(k);
      setDevices(list);
      setDrafts(Object.fromEntries(list.map((d) => [d.id, toDraft(d)])));
      setThisEndpoint(sub?.endpoint ?? null);
    } catch {
      showError(t("appPush.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [showError, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => onInstallAvailabilityChange(() => forceRender((n) => n + 1)), []);

  const thisDevice = useMemo(
    () => devices.find((d) => thisEndpoint && d.endpoint === thisEndpoint) ?? null,
    [devices, thisEndpoint],
  );
  const permission = notificationPermission();

  const enableHere = async () => {
    if (!config?.publicKey) return;
    setBusy("enable");
    try {
      const sub = await subscribeThisDevice(config.publicKey);
      await registerPushDevice(sub, { label: guessDeviceLabel() });
      showSuccess(t("appPush.enabled"));
      await load();
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      showError(code === "denied" ? t("appPush.denied") : t("appPush.enableFailed"));
    } finally {
      setBusy(null);
    }
  };

  const disableHere = async () => {
    setBusy("disable");
    try {
      if (thisDevice) await removePushDevice(thisDevice.id);
      await unsubscribeThisDevice();
      showSuccess(t("appPush.disabled"));
      await load();
    } catch {
      showError(t("appPush.saveFailed"));
    } finally {
      setBusy(null);
    }
  };

  const save = async (device: PushDevice) => {
    const draft = drafts[device.id];
    if (!draft) return;
    const start = timeToMinutes(draft.quietStart);
    const end = timeToMinutes(draft.quietEnd);
    if (draft.quiet && (start === null || end === null)) {
      showError(t("appPush.badTime"));
      return;
    }
    setBusy(`save-${device.id}`);
    try {
      await updatePushDevice(device.id, {
        label: draft.label.trim() || null,
        kinds: draft.kinds.length === kinds.length ? [] : draft.kinds,
        quietStart: draft.quiet ? start : null,
        quietEnd: draft.quiet ? end : null,
      });
      showSuccess(t("appPush.saved"));
      await load();
    } catch {
      showError(t("appPush.saveFailed"));
    } finally {
      setBusy(null);
    }
  };

  const test = async (device: PushDevice) => {
    setBusy(`test-${device.id}`);
    try {
      const sent = await sendTestPush(device.id);
      if (sent) showSuccess(t("appPush.testSent"));
      else showError(t("appPush.testFailed"));
    } catch {
      showError(t("appPush.testFailed"));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (device: PushDevice) => {
    if (!window.confirm(t("appPush.removeConfirm"))) return;
    setBusy(`remove-${device.id}`);
    try {
      await removePushDevice(device.id);
      if (device.endpoint === thisEndpoint) await unsubscribeThisDevice().catch(() => undefined);
      showSuccess(t("appPush.removed"));
      await load();
    } catch {
      showError(t("appPush.saveFailed"));
    } finally {
      setBusy(null);
    }
  };

  const setDraft = (id: string, patch: Partial<DeviceDraft>) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const toggleKind = (id: string, kind: string) => {
    const draft = drafts[id];
    const all = kinds.map((k) => k.kind);
    const current = draft.kinds.length === 0 ? all : draft.kinds;
    const next = current.includes(kind) ? current.filter((k) => k !== kind) : [...current, kind];
    setDraft(id, { kinds: next.length === all.length ? [] : next });
  };

  const installed = isStandalone();

  return (
    <div className="space-y-6 pb-10">
      <div className={card}>
        <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white">{t("appPush.title")}</h1>
        <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{t("appPush.subtitle")}</p>
      </div>

      {/* Install */}
      <section className={card} aria-labelledby="install-title">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-charcoal dark:text-white shrink-0">
            <Download className="w-6 h-6" />
          </div>
          <div className="flex-1 space-y-2">
            <h2 id="install-title" className="font-heading text-base font-bold text-charcoal dark:text-white">
              {t("appPush.installTitle")}
            </h2>
            {installed ? (
              <p className="text-sm text-sage flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> {t("appPush.installed")}
              </p>
            ) : canPromptInstall() ? (
              <button type="button" className="btn-primary text-xs" onClick={() => void promptInstall()}>
                {t("appPush.installButton")}
              </button>
            ) : isIos() ? (
              <p className="text-xs text-warm-gray dark:text-slate-400 leading-relaxed">{t("appPush.installIos")}</p>
            ) : (
              <p className="text-xs text-warm-gray dark:text-slate-400 leading-relaxed">{t("appPush.installOther")}</p>
            )}
          </div>
        </div>
      </section>

      {/* This device */}
      <section className={card} aria-labelledby="device-title">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-charcoal dark:text-white shrink-0">
            <Bell className="w-6 h-6" />
          </div>
          <div className="flex-1 space-y-3">
            <h2 id="device-title" className="font-heading text-base font-bold text-charcoal dark:text-white">
              {t("appPush.thisDevice")}
            </h2>
            {loading ? (
              <p className="text-xs text-warm-gray">{t("appPush.loading")}</p>
            ) : !isPushSupported() ? (
              <p className="text-xs text-warm-gray dark:text-slate-400 leading-relaxed">
                {isIos() && !installed ? t("appPush.iosNeedsInstall") : t("appPush.unsupported")}
              </p>
            ) : !config?.enabled ? (
              <p className="text-xs text-burgundy">{t("appPush.serverOff")}</p>
            ) : permission === "denied" ? (
              <p className="text-xs text-burgundy leading-relaxed">{t("appPush.blocked")}</p>
            ) : thisDevice ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm text-sage flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> {t("appPush.onHere")}
                </span>
                <button
                  type="button"
                  className="btn-secondary text-xs flex items-center gap-2"
                  disabled={busy !== null}
                  onClick={() => void test(thisDevice)}
                >
                  <Send className="w-4 h-4" /> {t("appPush.test")}
                </button>
                <button
                  type="button"
                  className="text-xs text-burgundy flex items-center gap-2"
                  disabled={busy !== null}
                  onClick={() => void disableHere()}
                >
                  <BellOff className="w-4 h-4" /> {t("appPush.turnOff")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-primary text-xs"
                disabled={busy !== null}
                onClick={() => void enableHere()}
              >
                {busy === "enable" ? t("appPush.loading") : t("appPush.turnOn")}
              </button>
            )}
          </div>
        </div>
      </section>

      <ReminderSetting />

      <AppearanceSetting />

      {/* Devices */}
      <section className={card} aria-labelledby="devices-title">
        <h2 id="devices-title" className="font-heading text-base font-bold text-charcoal dark:text-white mb-1">
          {t("appPush.devicesTitle")}
        </h2>
        <p className="text-xs text-warm-gray dark:text-slate-400 mb-4">{t("appPush.devicesHint")}</p>
        {!loading && devices.length === 0 && (
          <p className="text-sm text-warm-gray dark:text-slate-400">{t("appPush.noDevices")}</p>
        )}
        <div className="space-y-4">
          {devices.map((device) => {
            const draft = drafts[device.id];
            if (!draft) return null;
            const selected = draft.kinds.length === 0 ? kinds.map((k) => k.kind) : draft.kinds;
            return (
              <div
                key={device.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-4"
                data-testid="push-device"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <Smartphone className="w-5 h-5 text-gold" />
                  <input
                    className={`${inputCls} text-sm flex-1 min-w-[160px]`}
                    value={draft.label}
                    maxLength={60}
                    placeholder={t("appPush.deviceName")}
                    aria-label={t("appPush.deviceName")}
                    onChange={(e) => setDraft(device.id, { label: e.target.value })}
                  />
                  {device.endpoint === thisEndpoint && (
                    <span className="text-[11px] px-2 py-1 rounded-lg bg-sage/10 text-sage">
                      {t("appPush.thisOne")}
                    </span>
                  )}
                </div>

                <fieldset>
                  <legend className="text-xs font-bold text-charcoal dark:text-slate-200 mb-2">
                    {t("appPush.kindsTitle")}
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {kinds.map((k) => (
                      <label key={k.kind} className="flex items-center gap-2 text-xs text-charcoal dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={selected.includes(k.kind)}
                          onChange={() => toggleKind(device.id, k.kind)}
                        />
                        {k.label}
                        {k.level === "critical" && (
                          <span className="text-[10px] text-burgundy">({t("appPush.critical")})</span>
                        )}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-charcoal dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.quiet}
                      onChange={(e) => setDraft(device.id, { quiet: e.target.checked })}
                    />
                    <Moon className="w-4 h-4" /> {t("appPush.quietTitle")}
                  </label>
                  {draft.quiet && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-warm-gray">
                      {t("appPush.from")}
                      <input
                        type="time"
                        className={`${inputCls} text-sm w-32`}
                        value={draft.quietStart}
                        aria-label={t("appPush.from")}
                        onChange={(e) => setDraft(device.id, { quietStart: e.target.value })}
                      />
                      {t("appPush.to")}
                      <input
                        type="time"
                        className={`${inputCls} text-sm w-32`}
                        value={draft.quietEnd}
                        aria-label={t("appPush.to")}
                        onChange={(e) => setDraft(device.id, { quietEnd: e.target.value })}
                      />
                      <span className="w-full">{t("appPush.quietHint")}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn-primary text-xs"
                    disabled={busy !== null}
                    onClick={() => void save(device)}
                  >
                    {t("appPush.save")}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary text-xs flex items-center gap-2"
                    disabled={busy !== null}
                    onClick={() => void test(device)}
                  >
                    <Send className="w-4 h-4" /> {t("appPush.test")}
                  </button>
                  <button
                    type="button"
                    className="text-xs text-burgundy flex items-center gap-2 ms-auto"
                    disabled={busy !== null}
                    onClick={() => void remove(device)}
                  >
                    <Trash2 className="w-4 h-4" /> {t("appPush.remove")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default AppNotificationsPage;
