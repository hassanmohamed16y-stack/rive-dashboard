import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Clock } from "lucide-react";
import { getSmartAlertSettings, saveSmartAlertSettings } from "../api/pushApi";
import { useRole } from "../context/RoleContext";
import { useToast } from "./Toast";

const inputCls =
  "px-3 py-2 w-32 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-charcoal dark:text-white focus:outline-none focus:border-gold";

/** Shop-wide smart alerts: unconfirmed-order reminder, daily sales goal, low-profit warning. */
export const ReminderSetting: React.FC = () => {
  const { t } = useTranslation();
  const { hasPermission } = useRole();
  const { showSuccess, showError } = useToast();
  const allowed = hasPermission("settings.edit");
  const [reminder, setReminder] = useState("");
  const [target, setTarget] = useState("");
  const [margin, setMargin] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    getSmartAlertSettings()
      .then((s) => {
        setReminder(String(s.pendingReminderMinutes));
        setTarget(s.dailySalesTarget === null ? "" : String(s.dailySalesTarget));
        setMargin(s.lowProfitPercent === null ? "" : String(s.lowProfitPercent));
      })
      .catch(() => undefined);
  }, [allowed]);

  if (!allowed) return null;

  const save = async () => {
    const minutes = Number(reminder);
    const goal = target.trim() === "" ? null : Number(target);
    const pct = margin.trim() === "" ? null : Number(margin);
    if (
      !Number.isInteger(minutes) ||
      minutes < 0 ||
      minutes > 1440 ||
      (goal !== null && (!Number.isFinite(goal) || goal < 0)) ||
      (pct !== null && (!Number.isInteger(pct) || pct < 1 || pct > 95))
    ) {
      showError(t("appPush.badTime"));
      return;
    }
    setSaving(true);
    try {
      await saveSmartAlertSettings({ pendingReminderMinutes: minutes, dailySalesTarget: goal, lowProfitPercent: pct });
      showSuccess(t("appPush.reminderSaved"));
    } catch {
      showError(t("appPush.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4"
      aria-labelledby="reminder-title"
    >
      <h2
        id="reminder-title"
        className="font-heading text-base font-bold text-charcoal dark:text-white flex items-center gap-2"
      >
        <Clock className="w-5 h-5 text-gold" /> {t("appPush.smartTitle")}
      </h2>
      <label className="block text-xs text-warm-gray space-y-1">
        <span className="block font-bold text-charcoal dark:text-slate-200">{t("appPush.reminderTitle")}</span>
        <span className="block">{t("appPush.reminderHint")}</span>
        <span className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            max={1440}
            value={reminder}
            aria-label={t("appPush.reminderTitle")}
            onChange={(e) => setReminder(e.target.value)}
            className={inputCls}
          />
          {t("appPush.minutes")}
        </span>
      </label>
      <label className="block text-xs text-warm-gray space-y-1">
        <span className="block font-bold text-charcoal dark:text-slate-200">{t("appPush.targetTitle")}</span>
        <span className="block">{t("appPush.targetHint")}</span>
        <span className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            value={target}
            aria-label={t("appPush.targetTitle")}
            onChange={(e) => setTarget(e.target.value)}
            className={inputCls}
          />
          {t("appCod.currency")}
        </span>
      </label>
      <label className="block text-xs text-warm-gray space-y-1">
        <span className="block font-bold text-charcoal dark:text-slate-200">{t("appPush.marginTitle")}</span>
        <span className="block">{t("appPush.marginHint")}</span>
        <span className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={95}
            value={margin}
            aria-label={t("appPush.marginTitle")}
            onChange={(e) => setMargin(e.target.value)}
            className={inputCls}
          />
          %
        </span>
      </label>
      <button type="button" className="btn-primary text-xs" disabled={saving} onClick={() => void save()}>
        {t("appPush.save")}
      </button>
    </section>
  );
};

export default ReminderSetting;
