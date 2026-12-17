import React, { useState, useEffect } from "react";
import { copyText } from "../utils/clipboard";
import { useTranslation } from "react-i18next";
import {
  Lock,
  Store,
  Save,
  ShieldCheck,
  Monitor,
  LogOut,
  Compass,
  Bell,
  Mail,
  Database,
  Download,
  AlertTriangle,
  KeyRound,
  Phone,
  Truck,
  FileSpreadsheet,
  CheckCircle2,
  Copy,
  PlayCircle,
} from "lucide-react";
import ConfirmationModal from "../components/ConfirmationModal";
import { useToast } from "../components/Toast";
import { useRole } from "../context/RoleContext";
import {
  changePassword,
  getStoreSettings,
  updateStoreSettings,
  getMaintenanceMode,
  getEnforce2FA,
  type StoreSettings,
} from "../api/settingsApi";
import { getAlertSettings, updateAlertSettings, type AlertSettings, DEFAULT_ALERT_SETTINGS } from "../api/alertsApi";
import QRCode from "qrcode";
import { getTwoFactorStatus, setupTwoFactor, enableTwoFactor, disableTwoFactor } from "../api/twoFactorApi";
import apiClient from "../api/apiClient";
import { signOut } from "../utils/signOut";
import { Plus, Trash2 } from "lucide-react";
import {
  testGoogleSheetsIntegration,
  exportResourceToGoogleSheets,
  type GoogleSheetsExportType,
} from "../api/googleSheetsApi";
import LoadingSpinner from "../components/LoadingSpinner";
import SystemStatusCard from "../components/SystemStatusCard";
import { tr } from "../i18n/tr";
import { PaymentMethodsSettings, transferSettingsProblem } from "../components/PaymentMethodsSettings";
import { MetaPixelSetting, metaPixelProblem } from "../components/MetaPixelSetting";
import MediaUploadField from "../components/MediaUploadField";
import { logSafe } from "../utils/logSafe";

export const SettingsPage: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();
  const { currentRole, hasPermission } = useRole();
  const canManageSettings = hasPermission("settings.edit");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [settings, setSettings] = useState<StoreSettings>({
    storeName: "",
    logoUrl: "",
    brandStoryImageUrl: "",
    phone: "",
    email: "",
    address: "",
    facebookUrl: "",
    instagramUrl: "",
    whatsappNumber: "",
    tiktokUrl: "",
    isMaintenanceMode: false,
    minimumOrderAmount: 0,
    businessHours: "",
    freeShippingThreshold: 0,
    codEnabled: false,
    codFee: 0,
    codMaxAmount: null,
  });

  const [isLoadingSettings, setIsLoadingSettings] = useState(true);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const [isBackingUp, setIsBackingUp] = useState<boolean>(false);

  const [isMaintenanceMode, setIsMaintenanceMode] = useState<boolean>(false);
  const [isKillSwitchModalOpen, setIsKillSwitchModalOpen] = useState(false);

  const [isTestingSheet, setIsTestingSheet] = useState(false);
  const [exportingSheetType, setExportingSheetType] = useState<string | null>(null);

  // Alerts Settings State
  const [alertSettings, setAlertSettings] = useState<AlertSettings>(DEFAULT_ALERT_SETTINGS);
  const [isLoadingAlerts, setIsLoadingAlerts] = useState<boolean>(true);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [isSavingAlerts, setIsSavingAlerts] = useState<boolean>(false);
  const [newAlertEmailInput, setNewAlertEmailInput] = useState<string>("");

  // Enforce 2FA State
  const [enforce2FA, setEnforce2FA] = useState<boolean>(false);
  const [isLoadingEnforce2FA, setIsLoadingEnforce2FA] = useState<boolean>(true);
  const [enforce2FAError, setEnforce2FAError] = useState<string | null>(null);
  const [isUpdatingEnforce2FA, setIsUpdatingEnforce2FA] = useState<boolean>(false);

  // 2FA Management State
  const [isTwoFactorEnabled, setIsTwoFactorEnabled] = useState<boolean | null>(null);
  const [isSettingUp2FA, setIsSettingUp2FA] = useState(false);
  const [setupData, setSetupData] = useState<{ secret: string; qrCodeUrl: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [recoveryRemaining, setRecoveryRemaining] = useState<number | null>(null);
  const [disablePassword, setDisablePassword] = useState("");
  const [setupCode, setSetupCode] = useState("");
  // P2b-S2-10: the server asks for the current password when 2FA enrolment starts and again when it is confirmed.
  const [setupPassword, setSetupPassword] = useState("");
  const [isVerifying2FASetup, setIsVerifying2FASetup] = useState(false);
  const [isDisable2FAModalOpen, setIsDisable2FAModalOpen] = useState(false);
  const [actionCode, setActionCode] = useState("");
  const [isDisabling2FA, setIsDisabling2FA] = useState(false);

  const clearAll2FATransientData = () => {
    setSetupData(null);
    setSetupCode("");
    setSetupPassword("");
    setIsDisable2FAModalOpen(false);
    setActionCode("");
    setDisablePassword("");
    setIsSettingUp2FA(false);
    setIsVerifying2FASetup(false);
    setIsDisabling2FA(false);
  };

  const loadAlertSettings = async () => {
    if (!canManageSettings) return;
    setIsLoadingAlerts(true);
    setAlertsError(null);
    try {
      const data = await getAlertSettings();
      setAlertSettings(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.70833c0d");
      setAlertsError(msg);
    } finally {
      setIsLoadingAlerts(false);
    }
  };

  const loadEnforce2FA = async () => {
    if (!canManageSettings) return;
    setIsLoadingEnforce2FA(true);
    setEnforce2FAError(null);
    try {
      const isEnforced = await getEnforce2FA();
      setEnforce2FA(isEnforced);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.36394ab5");
      setEnforce2FAError(msg);
    } finally {
      setIsLoadingEnforce2FA(false);
    }
  };

  const handleTestGoogleSheets = async () => {
    setIsTestingSheet(true);
    try {
      const res = await testGoogleSheetsIntegration();
      showSuccess(res.message || tr("auto.d361d796"));
    } catch (err: unknown) {
      console.error("خطأ اختبار الاتصال بـ Google Sheets:", logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.90bef124");
      showError(msg);
    } finally {
      setIsTestingSheet(false);
    }
  };

  const handleExportToGoogleSheets = async (type: GoogleSheetsExportType) => {
    setExportingSheetType(type);
    try {
      const res = await exportResourceToGoogleSheets(type);
      showSuccess(res.message || tr("auto.95719f72", { v0: type }));
    } catch (err: unknown) {
      console.error(`خطأ تصدير ${type}:`, logSafe(err));
      const msg = err instanceof Error ? err.message : tr("auto.24714cd5", { v0: type });
      showError(msg);
    } finally {
      setExportingSheetType(null);
    }
  };

  useEffect(() => {
    const loadSettings = async () => {
      try {
        // Store settings are blocked by the server while maintenance is on, so a failure there
        // must not hide the maintenance state (read from the admin endpoint).
        const [storeResult, maintData] = await Promise.all([
          getStoreSettings().then(
            (data) => ({ ok: true as const, data }),
            (error: unknown) => ({ ok: false as const, error }),
          ),
          getMaintenanceMode().catch(() => null),
        ]);
        if (storeResult.ok) {
          setSettings(storeResult.data);
        } else {
          console.error("فشل جلب إعدادات المتجر:", logSafe(storeResult.error));
        }
        if (maintData) {
          const normalizedMaintenance = maintData as {
            isMaintenanceMode?: boolean;
            maintenanceMode?: boolean;
            enabled?: boolean;
          };
          setIsMaintenanceMode(
            !!(
              normalizedMaintenance.isMaintenanceMode ??
              normalizedMaintenance.maintenanceMode ??
              normalizedMaintenance.enabled
            ),
          );
        }
      } catch (err) {
        console.error("فشل جلب إعدادات المتجر:", logSafe(err));
      } finally {
        setIsLoadingSettings(false);
      }
    };
    loadSettings();
    if (canManageSettings) {
      loadAlertSettings();
      loadEnforce2FA();
      getTwoFactorStatus()
        .then((st) => {
          setIsTwoFactorEnabled(st.enabled);
          setRecoveryRemaining(st.recoveryCodesRemaining);
        })
        .catch(() => {
          // non-owner staff cannot read 2FA status; leave the section in its neutral state
        });
    }

    return () => {
      clearAll2FATransientData();
    };
  }, [canManageSettings]);

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentPassword.trim() || !newPassword.trim() || !confirmPassword.trim()) {
      showError(tr("auto.ccad2c19"));
      return;
    }

    if (newPassword.length < 8) {
      showError(tr("auto.808aa25f"));
      return;
    }

    if (!meetsPasswordRules(newPassword)) {
      showError(tr("auto.ccd96be7"));
      return;
    }

    if (newPassword !== confirmPassword) {
      showError(t("settings.passwordsNotMatching"));
      return;
    }

    setIsChangingPassword(true);

    try {
      const res = await changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (res.success) {
        showSuccess(res.message || t("common.success"));
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        showError(res.message || t("common.error"));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("common.error");
      showError(msg);
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleAddAlertEmail = () => {
    const trimmed = newAlertEmailInput.trim();
    if (!trimmed) return;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      showError(tr("auto.987450fd"));
      return;
    }
    if (alertSettings.alertEmails.includes(trimmed)) {
      showError(tr("auto.55d82a39"));
      return;
    }
    setAlertSettings((prev) => ({
      ...prev,
      alertEmails: [...prev.alertEmails, trimmed],
    }));
    setNewAlertEmailInput("");
  };

  const handleRemoveAlertEmail = (emailToRemove: string) => {
    setAlertSettings((prev) => ({
      ...prev,
      alertEmails: prev.alertEmails.filter((e) => e !== emailToRemove),
    }));
  };

  const handleSaveAlertSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (alertSettings.lowStockThreshold < 0 || !Number.isInteger(alertSettings.lowStockThreshold)) {
      showError(tr("auto.624be9a1"));
      return;
    }

    setIsSavingAlerts(true);

    try {
      const res = await updateAlertSettings(alertSettings);
      setAlertSettings(res.settings);
      showSuccess(tr("auto.7ed93b2a"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.657ea0ec");
      showError(msg);
    } finally {
      setIsSavingAlerts(false);
    }
  };

  const handleToggleEnforce2FA = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const targetChecked = e.target.checked;
    setIsUpdatingEnforce2FA(true);
    try {
      const response = await apiClient.put("/api/v1/admin/settings/enforce-2fa", {
        enforce2FAGlobally: targetChecked,
      });
      const data = response.data;
      const result =
        typeof data === "boolean" ? data : Boolean(data?.enforce2FAGlobally ?? data?.enforce2FA ?? targetChecked);
      setEnforce2FA(result);
      showSuccess(result ? tr("auto.5529dece") : tr("auto.c23c3965"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.2da0fcbd");
      showError(msg);
    } finally {
      setIsUpdatingEnforce2FA(false);
    }
  };

  // 2FA Setup Flow
  const handleStart2FASetup = async () => {
    if (!setupPassword) {
      showError(tr("auto.e0c8857a"));
      return;
    }
    setIsSettingUp2FA(true);
    try {
      const res = await setupTwoFactor(setupPassword);
      const qrCodeUrl = await QRCode.toDataURL(res.otpauthUri, { margin: 1, width: 240 });
      setSetupData({ secret: res.secret, qrCodeUrl });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.3043a850");
      showError(msg);
    } finally {
      setIsSettingUp2FA(false);
    }
  };

  const handleEnable2FASubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupCode.trim() || setupCode.trim().length !== 6) {
      showError(tr("auto.67c0b9a5"));
      return;
    }

    setIsVerifying2FASetup(true);
    try {
      const res = await enableTwoFactor(setupCode.trim(), setupPassword);
      setSetupData(null);
      setSetupCode("");
      setSetupPassword("");
      setIsTwoFactorEnabled(true);
      setRecoveryCodes(res.recoveryCodes.length ? res.recoveryCodes : null);
      setRecoveryRemaining(res.recoveryCodes.length);
      showSuccess(tr("auto.873aff46"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.9aa2724b");
      showError(msg);
    } finally {
      setIsVerifying2FASetup(false);
    }
  };

  const handleConfirm2FAActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionCode.trim() || !disablePassword) {
      showError(tr("auto.e0c8857a"));
      return;
    }

    setIsDisabling2FA(true);
    try {
      await disableTwoFactor(disablePassword, actionCode.trim());
      showSuccess(tr("auto.edd3cf02"));
      setIsTwoFactorEnabled(false);
      setIsDisable2FAModalOpen(false);
      setActionCode("");
      setDisablePassword("");
      setRecoveryCodes(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.ca8bea56");
      showError(msg);
    } finally {
      setIsDisabling2FA(false);
    }
  };

  const copyToClipboard = async (text: string, successMessage: string) => {
    if (await copyText(text)) showSuccess(successMessage);
    else showError(tr("clipboard.failed"));
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!settings.storeName.trim()) {
      showError(tr("auto.8980e3a1"));
      return;
    }

    if (settings.codFee !== undefined && settings.codFee !== null && (isNaN(settings.codFee) || settings.codFee < 0)) {
      showError(tr("auto.dda6e10b"));
      return;
    }

    if (
      settings.codMaxAmount !== undefined &&
      settings.codMaxAmount !== null &&
      (isNaN(settings.codMaxAmount) || settings.codMaxAmount < 0)
    ) {
      showError(tr("auto.dcaebafb"));
      return;
    }

    const transferProblem = transferSettingsProblem(settings);
    if (transferProblem) {
      showError(transferProblem);
      return;
    }
    const pixelProblem = metaPixelProblem(settings);
    if (pixelProblem) {
      showError(pixelProblem);
      return;
    }

    setIsSavingSettings(true);

    try {
      const updated = await updateStoreSettings(settings);
      setSettings((prev) => ({ ...prev, ...updated }));
      showSuccess(t("common.success"));
    } catch (error: unknown) {
      console.error("خطأ أثناء حفظ الإعدادات:", logSafe(error));
      const msg = error instanceof Error ? error.message : t("common.error");
      showError(msg);
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleToggleMaintenance = async (targetEnable?: boolean) => {
    try {
      // 1. Fetch current status from backend to ensure state is accurate before toggling
      const current = await getMaintenanceMode();
      const currentStatus =
        (current as { isMaintenanceMode?: boolean }).isMaintenanceMode ??
        current.maintenanceMode ??
        current.enabled ??
        isMaintenanceMode;
      const nextStatus = targetEnable !== undefined ? targetEnable : !currentStatus;

      // 2. Send toggle request to backend
      const response = await apiClient.put("/api/v1/admin/maintenance-mode", {
        maintenanceMode: nextStatus,
      });
      const res = response.data;
      const updatedStatus = res.isMaintenanceMode ?? res.maintenanceMode ?? res.enabled ?? nextStatus;

      // 3. Verify actual updated state from backend via GET
      const verified = await getMaintenanceMode();
      const finalStatus =
        (verified as { isMaintenanceMode?: boolean }).isMaintenanceMode ??
        verified.maintenanceMode ??
        verified.enabled ??
        updatedStatus;

      setIsMaintenanceMode(finalStatus);
      showSuccess(finalStatus ? tr("auto.41c030f6") : tr("auto.2f6cd5e5"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : tr("auto.f151f32e");
      showError(msg);
    }
  };

  const handleTriggerManualBackup = () => {
    setIsBackingUp(true);
    try {
      const backupData = {
        timestamp: new Date().toISOString(),
        version: "1.0",
        storeSettings: settings,
      };

      const jsonStr = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const sanitizedDate = new Date()
        .toISOString()
        .split("T")[0]
        .replace(/[^a-zA-Z0-9_-]/g, "_");
      a.download = `rive_settings_export_${sanitizedDate}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showSuccess(tr("auto.0a1e87d8"));
    } catch (err) {
      console.error("فشلت عملية النسخ الاحتياطي:", logSafe(err));
      showError(tr("auto.eb369968"));
    } finally {
      setIsBackingUp(false);
    }
  };

  // Same rule the server enforces: at least one lowercase, one uppercase and one digit
  const meetsPasswordRules = (pwd: string) =>
    pwd.length >= 8 && /[a-z]/.test(pwd) && /[A-Z]/.test(pwd) && /\d/.test(pwd);

  const getPasswordStrengthScore = (pwd: string) => {
    if (!pwd) return 0;
    if (!meetsPasswordRules(pwd)) return 1;
    return /[^A-Za-z0-9]/.test(pwd) ? 3 : 2;
  };

  const strengthScore = getPasswordStrengthScore(newPassword);

  const currentDeviceInfo = {
    browser: "Google Chrome / Modern Browser",
    os: "Current Workstation",
  };

  // P2b-S4-1: the shared routine revokes the server session and clears the cookies and the signed-in flag.
  const handleCurrentSessionLogout = () => {
    void signOut().finally(() => {
      window.location.href = "/login";
    });
  };

  const handleReplayOnboarding = () => {
    window.dispatchEvent(new CustomEvent("open-onboarding"));
  };

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white">{t("settings.title")}</h1>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("auto.841c4f93")}</p>
        </div>
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-ivory text-charcoal text-xs font-medium border border-gold/40 w-fit">
          <ShieldCheck className="w-4 h-4 text-gold" />
          <span>{tr("auto.6ece4316")}</span>
        </div>
      </div>

      <div className="bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-charcoal dark:text-white shrink-0">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-heading text-base font-bold text-charcoal dark:text-white">
              {t("onboarding.replayTour")}
            </h2>
            <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{t("onboarding.replayTourDesc")}</p>
          </div>
        </div>

        <button onClick={handleReplayOnboarding} className="btn-primary text-xs flex items-center justify-center gap-2">
          <PlayCircle className="w-4 h-4" />
          <span>{t("onboarding.replayTour")}</span>
        </button>
      </div>

      {isMaintenanceMode && (
        <div className="p-4 bg-burgundy text-white rounded-2xl shadow-md border border-burgundy/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <div>
              <p className="font-bold text-sm">{tr("auto.c3b0831e")}</p>
              <p className="text-xs">{tr("auto.53827a71")}</p>
            </div>
          </div>
          <button onClick={() => handleToggleMaintenance(false)} className="btn-primary text-xs">
            {tr("auto.8efd93eb")}
          </button>
        </div>
      )}

      <div className="bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-charcoal dark:text-white shrink-0">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-heading text-base font-bold text-charcoal dark:text-white">{tr("auto.b692c8f4")}</h2>
            <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("auto.ae7d4e31")}</p>
          </div>
        </div>

        <button
          data-testid="settings-export-settings"
          onClick={handleTriggerManualBackup}
          disabled={isBackingUp}
          className="btn-primary text-xs flex items-center justify-center gap-2"
        >
          <Download className="w-4 h-4" />
          <span>{isBackingUp ? tr("auto.856cae7d") : tr("auto.2c499149")}</span>
        </button>
      </div>

      <SystemStatusCard />

      {/* Google Sheets Integration Card */}
      <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-5">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 flex items-center justify-center">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold text-charcoal dark:text-white">{tr("auto.d03455ae")}</h2>
            <p className="text-xs text-warm-gray dark:text-slate-400">{tr("auto.4e5746ce")}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-col gap-1.5 flex-1 min-w-[260px]">
            {canManageSettings && (
              <button
                type="button"
                onClick={handleTestGoogleSheets}
                disabled={isTestingSheet}
                className="btn-secondary text-xs flex items-center gap-2 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 self-start"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>{isTestingSheet ? tr("auto.72f12030") : tr("auto.ab1939ef")}</span>
              </button>
            )}
            <p className="text-[11px] text-warm-gray dark:text-slate-400" data-testid="google-sheets-server-note">
              {tr("settings.googleSheetsServerNote")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { type: "orders", label: tr("auto.679e844c"), key: "orders.export" },
              { type: "customers", label: tr("auto.7e762bbc"), key: "customers.export" },
              { type: "products", label: tr("auto.e6156612"), key: "products.export" },
              { type: "inventory", label: tr("auto.71bf90cf"), key: "products.export" },
              { type: "sales-report", label: tr("auto.0d504819"), key: "orders.export" },
            ]
              .filter((item) => hasPermission(item.key))
              .map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleExportToGoogleSheets(item.type as GoogleSheetsExportType)}
                  disabled={exportingSheetType === item.type}
                  className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {exportingSheetType === item.type ? tr("auto.856cae7d") : tr("auto.e36d4f33", { v0: item.label })}
                  </span>
                </button>
              ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col justify-between">
          <div className="p-6">
            <div className="flex items-center gap-3 pb-4 mb-6 border-b border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-ivory border border-slate-200 text-charcoal flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-charcoal dark:text-white">
                  {t("settings.changePassword")}
                </h2>
                <p className="text-xs text-warm-gray">{t("settings.changePasswordDesc")}</p>
              </div>
            </div>

            <form id="change-password-form" onSubmit={handleChangePasswordSubmit} className="space-y-4">
              <div>
                <label htmlFor="settings-pw-cur" className="block text-xs font-medium text-warm-gray mb-1.5">
                  {t("settings.currentPassword")}
                </label>
                <input
                  id="settings-pw-cur"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label htmlFor="settings-pw-new" className="block text-xs font-medium text-warm-gray mb-1.5">
                  {t("settings.newPassword")}
                </label>
                <input
                  id="settings-pw-new"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold"
                />

                {newPassword && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-medium text-warm-gray">
                      <span>{t("settings.strength")}</span>
                      <span>
                        {strengthScore === 1 && t("settings.weak")}
                        {strengthScore === 2 && t("settings.medium")}
                        {strengthScore === 3 && t("settings.strong")}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-ivory rounded-full overflow-hidden flex gap-1">
                      <div
                        className={`h-full flex-1 transition-all ${strengthScore >= 1 ? "bg-burgundy" : "bg-transparent"}`}
                      />
                      <div
                        className={`h-full flex-1 transition-all ${strengthScore >= 2 ? "bg-amber-gold" : "bg-transparent"}`}
                      />
                      <div
                        className={`h-full flex-1 transition-all ${strengthScore >= 3 ? "bg-sage" : "bg-transparent"}`}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="settings-pw-conf" className="block text-xs font-medium text-warm-gray mb-1.5">
                  {t("settings.confirmPassword")}
                </label>
                <input
                  id="settings-pw-conf"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold"
                />
              </div>
            </form>
          </div>

          <div className="p-4 bg-ivory border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              form="change-password-form"
              disabled={isChangingPassword}
              className="btn-primary text-xs flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{t("settings.savePassword")}</span>
            </button>
          </div>
        </div>

        {/* 2FA Management Section */}
        <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="w-10 h-10 rounded-xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-charcoal dark:text-gold flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-charcoal dark:text-white">
                  {t("settings.twoFactorSectionTitle")}
                </h2>
                <p className="text-xs text-warm-gray dark:text-slate-400">{t("settings.twoFactorSectionDesc")}</p>
              </div>
            </div>

            {isTwoFactorEnabled ? (
              <div className="space-y-4">
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      {t("settings.twoFactorStatusEnabled")}
                    </span>
                  </div>
                  {recoveryRemaining !== null && (
                    <span className="text-[11px] text-emerald-800 dark:text-emerald-300">
                      {tr("auto.41e2eac3", { count: recoveryRemaining })}
                    </span>
                  )}
                </div>

                {recoveryCodes && (
                  <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl space-y-3 text-xs">
                    <p className="font-bold text-amber-900 dark:text-amber-200">{tr("auto.ffe0c578")}</p>
                    <div className="grid grid-cols-2 gap-2 dir-ltr font-mono font-bold">
                      {recoveryCodes.map((c) => (
                        <code
                          key={c}
                          className="bg-surface dark:bg-slate-900 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-center select-all"
                        >
                          {c}
                        </code>
                      ))}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => copyToClipboard(recoveryCodes.join("\n"), tr("auto.5d806e29"))}
                        className="btn-secondary py-1 px-2.5 text-[11px] flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t("settings.twoFactorCopySecret")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecoveryCodes(null)}
                        className="btn-secondary py-1 px-2.5 text-[11px]"
                      >
                        {tr("auto.20548c8d")}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDisable2FAModalOpen(true);
                      setActionCode("");
                    }}
                    className="btn-secondary text-xs text-burgundy border-burgundy/30 hover:bg-burgundy/10"
                  >
                    {t("settings.twoFactorDisableBtn")}
                  </button>
                </div>
              </div>
            ) : setupData ? (
              <form onSubmit={handleEnable2FASubmit} className="space-y-4 text-xs">
                <div className="p-4 bg-ivory dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                  <p className="font-semibold text-charcoal dark:text-slate-200">
                    {t("settings.twoFactorInstructionManual")}
                  </p>

                  <div className="space-y-1">
                    <span className="text-warm-gray font-medium">{t("settings.twoFactorSecretKeyLabel")}</span>
                    <div className="flex items-center gap-2">
                      <code className="bg-surface dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-mono text-sm font-bold tracking-wider select-all">
                        {setupData.secret}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(setupData.secret, tr("auto.5d806e29"))}
                        className="btn-secondary py-1 px-2.5 text-[11px] flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t("settings.twoFactorCopySecret")}</span>
                      </button>
                    </div>
                  </div>

                  {setupData.qrCodeUrl && (
                    <div>
                      <img
                        src={setupData.qrCodeUrl}
                        alt="2FA QR Code"
                        className="w-36 h-36 rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-2"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="s-2fa-first" className="block text-xs font-semibold text-warm-gray mb-1.5">
                    {t("settings.twoFactorEnterFirstCode")}
                  </label>
                  <input
                    id="s-2fa-first"
                    type="text"
                    required
                    maxLength={6}
                    value={setupCode}
                    onChange={(e) => setSetupCode(e.target.value)}
                    placeholder={t("settings.codePlaceholder")}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold dir-ltr text-center font-bold tracking-widest text-base"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button type="button" onClick={clearAll2FATransientData} className="btn-secondary text-xs">
                    {t("common.cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={isVerifying2FASetup}
                    className="btn-primary text-xs flex items-center gap-2"
                  >
                    <span>{isVerifying2FASetup ? tr("auto.a786bc53") : t("settings.twoFactorEnableBtn")}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs font-medium text-amber-800 dark:text-amber-300">
                  {t("settings.twoFactorStatusNotEnabled")}
                </div>
                <div className="max-w-xs">
                  <label htmlFor="settings-pw-tfa" className="block text-xs font-semibold text-warm-gray mb-1.5">
                    {tr("auto.c8d8277d")}
                  </label>
                  <input
                    id="settings-pw-tfa"
                    type="password"
                    data-testid="two-factor-setup-password"
                    autoComplete="current-password"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold dir-ltr text-center"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStart2FASetup}
                    disabled={isSettingUp2FA}
                    className="btn-primary text-xs flex items-center gap-2"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{isSettingUp2FA ? tr("auto.54c373d6") : t("settings.twoFactorSetupBtn")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6 space-y-4 col-span-1 lg:col-span-2">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-ivory border border-slate-200 text-charcoal flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-heading text-lg font-bold text-charcoal dark:text-white">{tr("auto.edec2f75")}</h2>
              <p className="text-xs text-warm-gray">{tr("auto.70cc0e56")}</p>
            </div>
          </div>

          {canManageSettings && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800/80 space-y-2">
              {isLoadingEnforce2FA ? (
                <div className="py-2 flex items-center gap-2 text-xs text-warm-gray">
                  <LoadingSpinner />
                  <span>{tr("auto.5c108409")}</span>
                </div>
              ) : enforce2FAError ? (
                <div className="flex items-center justify-between text-xs text-burgundy">
                  <span>{enforce2FAError}</span>
                  <button onClick={loadEnforce2FA} className="btn-secondary text-[11px] py-1 px-2.5">
                    {tr("auto.2e47b5f2")}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <div>
                      <p id="s-enforce2fa-t" className="text-xs font-bold text-charcoal dark:text-slate-100">
                        {tr("auto.86a7beb4")}
                      </p>
                      <p className="text-[11px] text-warm-gray mt-0.5">{tr("auto.5cdba26c")}</p>
                    </div>
                    <input
                      aria-labelledby="s-enforce2fa-t"
                      type="checkbox"
                      checked={enforce2FA}
                      disabled={isUpdatingEnforce2FA}
                      onChange={handleToggleEnforce2FA}
                      className="w-5 h-5 accent-charcoal dark:accent-gold rounded cursor-pointer"
                    />
                  </div>
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/10 p-2 rounded-lg border border-amber-500/20">
                    {t("settings.twoFactorEnforceNote")}
                  </p>
                </>
              )}
            </div>
          )}

          {currentRole !== "full_admin" ? (
            <div className="p-4 rounded-xl border border-slate-200 bg-ivory text-center">
              <p className="text-xs font-bold text-warm-gray">{tr("auto.ec6efde8")}</p>
            </div>
          ) : (
            <div
              className={`p-4 rounded-xl border ${isMaintenanceMode ? "border-amber-500/30 bg-amber-50 dark:bg-amber-950/20" : "border-burgundy/30 bg-burgundy/10"} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p
                    className={`text-xs font-bold ${isMaintenanceMode ? "text-amber-800 dark:text-amber-400" : "text-burgundy"}`}
                  >
                    {tr("auto.ea19ad63")}
                  </p>
                  {isMaintenanceMode && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-600 text-white">
                      {tr("auto.8edd9baf")}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-warm-gray">
                  {isMaintenanceMode ? tr("auto.79c3c7a1") : tr("auto.6511835f")}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsKillSwitchModalOpen(true)}
                className={`btn-primary text-xs ${
                  isMaintenanceMode ? "bg-emerald-700 hover:bg-emerald-800 text-white" : "bg-burgundy hover:bg-red-800"
                }`}
              >
                {isMaintenanceMode ? tr("auto.b0d3f1d2") : tr("auto.0b3e1081")}
              </button>
            </div>
          )}
        </div>

        <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col justify-between col-span-1 lg:col-span-2">
          <div className="p-6">
            <div className="flex items-center gap-3 pb-4 mb-6 border-b border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-ivory border border-slate-200 text-charcoal flex items-center justify-center">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-charcoal dark:text-white">
                  {t("settings.storeSettings")}
                </h2>
                <p className="text-xs text-warm-gray">{tr("auto.9929f511")}</p>
              </div>
            </div>

            {isLoadingSettings ? (
              <div className="py-12 flex items-center justify-center">
                <LoadingSpinner />
              </div>
            ) : (
              <form
                id="store-settings-form"
                onSubmit={handleSaveSettingsSubmit}
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                <div>
                  <label htmlFor="s-store-name" className="block text-xs font-medium text-warm-gray mb-1.5">
                    {t("settings.storeName")} *
                  </label>
                  <input
                    id="s-store-name"
                    type="text"
                    required
                    value={settings.storeName || ""}
                    onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold"
                  />
                </div>

                <div>
                  <label htmlFor="s-auto-0" className="block text-xs font-medium text-warm-gray mb-1.5">
                    {tr("auto.281c5598")}
                  </label>
                  <input
                    id="s-auto-0"
                    type="url"
                    value={settings.logoUrl || ""}
                    onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value })}
                    placeholder={t("settings.logoUrlPlaceholder")}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold dir-ltr text-left"
                  />
                </div>

                <div className="md:col-span-2">
                  <MediaUploadField
                    kind="image"
                    label={tr("media.brandStoryImage")}
                    hint={tr("media.brandStoryHint")}
                    previewShape="portrait"
                    value={settings.brandStoryImageUrl || ""}
                    onChange={(url) => setSettings((prev) => ({ ...prev, brandStoryImageUrl: url }))}
                    onUploaded={showSuccess}
                    onError={showError}
                    disabled={!canManageSettings}
                  />
                </div>

                <div>
                  <label htmlFor="s-auto-1" className="block text-xs font-medium text-warm-gray mb-1.5">
                    {tr("auto.ccef8835")}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-warm-gray absolute end-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="s-auto-1"
                      type="email"
                      value={settings.email || ""}
                      onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                      placeholder={t("settings.storeEmailPlaceholder")}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold dir-ltr text-left"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="s-phone" className="block text-xs font-medium text-warm-gray mb-1.5">
                    {tr("auto.088ca18e")}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-warm-gray absolute end-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="s-phone"
                      type="text"
                      value={settings.phone || ""}
                      onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                      placeholder="+20 100 000 0000"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold dir-ltr text-left"
                    />
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="s-address" className="block text-xs font-medium text-warm-gray mb-1.5">
                    {tr("auto.83de3901")}
                  </label>
                  <textarea
                    id="s-address"
                    rows={2}
                    value={settings.address || ""}
                    onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold leading-relaxed"
                  />
                </div>

                <div>
                  <label htmlFor="s-auto-2" className="block text-xs font-medium text-warm-gray mb-1.5">
                    Facebook URL
                  </label>
                  <input
                    id="s-auto-2"
                    type="url"
                    value={settings.facebookUrl || ""}
                    onChange={(e) => setSettings({ ...settings, facebookUrl: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold dir-ltr text-left"
                  />
                </div>

                <div>
                  <label htmlFor="s-auto-3" className="block text-xs font-medium text-warm-gray mb-1.5">
                    Instagram URL
                  </label>
                  <input
                    id="s-auto-3"
                    type="url"
                    value={settings.instagramUrl || ""}
                    onChange={(e) => setSettings({ ...settings, instagramUrl: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold dir-ltr text-left"
                  />
                </div>

                <div>
                  <label htmlFor="s-whatsapp" className="block text-xs font-medium text-warm-gray mb-1.5">
                    {tr("auto.4edbe5aa")}
                  </label>
                  <input
                    id="s-whatsapp"
                    type="text"
                    value={settings.whatsappNumber || ""}
                    onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold dir-ltr text-left"
                  />
                </div>

                <div>
                  <label htmlFor="s-auto-4" className="block text-xs font-medium text-warm-gray mb-1.5">
                    TikTok URL
                  </label>
                  <input
                    id="s-auto-4"
                    type="url"
                    value={settings.tiktokUrl || ""}
                    onChange={(e) => setSettings({ ...settings, tiktokUrl: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold dir-ltr text-left"
                  />
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="s-desc2" className="block text-xs font-medium text-warm-gray mb-1.5">
                    {tr("auto.c03cd6d5")}
                  </label>
                  <textarea
                    id="s-desc2"
                    rows={2}
                    value={settings.businessHours || ""}
                    onChange={(e) => setSettings({ ...settings, businessHours: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold leading-relaxed"
                  />
                </div>

                <div>
                  <label htmlFor="s-auto-5" className="block text-xs font-medium text-warm-gray mb-1.5">
                    {tr("auto.f5692205")}
                  </label>
                  <div className="relative">
                    <span className="text-[11px] font-bold text-warm-gray absolute end-3 top-1/2 -translate-y-1/2">
                      {tr("auto.5c54bb48")}
                    </span>
                    <input
                      id="s-auto-5"
                      type="number"
                      min="0"
                      value={settings.minimumOrderAmount ?? ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          minimumOrderAmount: e.target.value ? Number(e.target.value) : 0,
                        })
                      }
                      placeholder="0"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="s-auto-6" className="block text-xs font-medium text-warm-gray mb-1.5">
                    {tr("auto.2b472296")}
                  </label>
                  <div className="relative">
                    <Truck className="w-4 h-4 text-warm-gray absolute end-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="s-auto-6"
                      type="number"
                      min="0"
                      value={settings.freeShippingThreshold ?? ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          freeShippingThreshold: e.target.value ? Number(e.target.value) : 0,
                        })
                      }
                      placeholder="500"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold"
                    />
                  </div>
                </div>

                <div className="md:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
                  <div className="flex items-center justify-between p-3.5 bg-ivory dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
                    <div>
                      <p id="s-cod-t" className="text-xs font-bold text-charcoal dark:text-slate-100">
                        {tr("auto.e4af7eaf")}
                      </p>
                      <p className="text-[11px] text-warm-gray dark:text-slate-400 mt-0.5">{tr("auto.c3b71619")}</p>
                    </div>
                    <input
                      aria-labelledby="s-cod-t"
                      type="checkbox"
                      checked={Boolean(settings.codEnabled)}
                      onChange={(e) => setSettings({ ...settings, codEnabled: e.target.checked })}
                      className="w-5 h-5 accent-charcoal dark:accent-gold rounded cursor-pointer"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="s-auto-7" className="block text-xs font-medium text-warm-gray mb-1.5">
                        {tr("auto.38979587")}
                      </label>
                      <div className="relative">
                        <span className="text-[11px] font-bold text-warm-gray absolute end-3 top-1/2 -translate-y-1/2">
                          {tr("auto.5c54bb48")}
                        </span>
                        <input
                          id="s-auto-7"
                          type="number"
                          min="0"
                          step="any"
                          value={settings.codFee ?? ""}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              codFee: e.target.value !== "" ? Number(e.target.value) : 0,
                            })
                          }
                          placeholder="0"
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="s-auto-8" className="block text-xs font-medium text-warm-gray mb-1.5">
                        {tr("auto.e64c7366")}
                      </label>
                      <div className="relative">
                        <span className="text-[11px] font-bold text-warm-gray absolute end-3 top-1/2 -translate-y-1/2">
                          {tr("auto.5c54bb48")}
                        </span>
                        <input
                          id="s-auto-8"
                          type="number"
                          min="0"
                          step="any"
                          value={
                            settings.codMaxAmount !== null && settings.codMaxAmount !== undefined
                              ? settings.codMaxAmount
                              : ""
                          }
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              codMaxAmount: e.target.value !== "" ? Number(e.target.value) : null,
                            })
                          }
                          placeholder={tr("auto.e9f2e32d")}
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-ivory text-charcoal text-xs focus:outline-none focus:border-gold"
                        />
                      </div>
                    </div>
                  </div>

                  <PaymentMethodsSettings settings={settings} onChange={setSettings} />
                  <MetaPixelSetting settings={settings} onChange={setSettings} />
                </div>
              </form>
            )}
          </div>

          <div className="p-4 bg-ivory border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              form="store-settings-form"
              disabled={isSavingSettings || isLoadingSettings}
              className="btn-primary text-xs flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{t("settings.saveStoreSettings")}</span>
            </button>
          </div>
        </div>
      </div>

      {canManageSettings && (
        <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-charcoal dark:text-gold flex items-center justify-center">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-charcoal dark:text-white">{tr("auto.425a882a")}</h2>
                <p className="text-xs text-warm-gray">{tr("auto.491c8a2a")}</p>
              </div>
            </div>
          </div>

          {isLoadingAlerts ? (
            <div className="py-12 flex items-center justify-center">
              <LoadingSpinner />
            </div>
          ) : alertsError ? (
            <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-2xl text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
              <span>{alertsError}</span>
              <button onClick={loadAlertSettings} className="underline font-bold">
                {tr("auto.2e47b5f2")}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSaveAlertSettingsSubmit} className="space-y-6 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h3 className="font-bold text-sm text-charcoal dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2">
                    {tr("auto.d9734554")}
                  </h3>

                  <label className="flex items-center justify-between p-3 bg-ivory dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <span className="font-medium text-charcoal dark:text-slate-200">{tr("auto.38515fdb")}</span>
                    <input
                      type="checkbox"
                      checked={alertSettings.newOrderAlertsEnabled}
                      onChange={(e) =>
                        setAlertSettings({
                          ...alertSettings,
                          newOrderAlertsEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-charcoal dark:accent-gold rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 bg-ivory dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <span className="font-medium text-charcoal dark:text-slate-200">{tr("auto.a6ba949f")}</span>
                    <input
                      type="checkbox"
                      checked={alertSettings.lowStockAlertsEnabled}
                      onChange={(e) =>
                        setAlertSettings({
                          ...alertSettings,
                          lowStockAlertsEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-charcoal dark:accent-gold rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 bg-ivory dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <span className="font-medium text-charcoal dark:text-slate-200">{tr("auto.71aeeb95")}</span>
                    <input
                      type="checkbox"
                      checked={alertSettings.failedPaymentAlertsEnabled}
                      onChange={(e) =>
                        setAlertSettings({
                          ...alertSettings,
                          failedPaymentAlertsEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-charcoal dark:accent-gold rounded"
                    />
                  </label>

                  <div>
                    <label htmlFor="s-auto-9" className="block text-xs font-medium text-warm-gray mb-1.5">
                      {tr("auto.091b0c60")}
                    </label>
                    <input
                      id="s-auto-9"
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={alertSettings.lowStockThreshold}
                      onChange={(e) =>
                        setAlertSettings({
                          ...alertSettings,
                          lowStockThreshold: Math.max(0, parseInt(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="font-bold text-sm text-charcoal dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-2">
                    {tr("auto.fef2fb05")}
                  </h3>

                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={newAlertEmailInput}
                      onChange={(e) => setNewAlertEmailInput(e.target.value)}
                      placeholder={tr("auto.c37df4ce")}
                      className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold dir-ltr text-right"
                    />
                    <button
                      type="button"
                      onClick={handleAddAlertEmail}
                      className="btn-secondary text-xs flex items-center gap-1 py-2 px-3"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{tr("auto.96c28d15")}</span>
                    </button>
                  </div>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {alertSettings.alertEmails.length === 0 ? (
                      <p className="text-xs text-warm-gray italic py-2">{tr("auto.2bd4b840")}</p>
                    ) : (
                      alertSettings.alertEmails.map((email) => (
                        <div
                          key={email}
                          className="flex items-center justify-between p-2.5 bg-ivory dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          <span className="font-mono text-charcoal dark:text-slate-200">{email}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveAlertEmail(email)}
                            className="text-burgundy hover:underline p-1"
                            title={tr("auto.6a7d57dc")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
                <button type="submit" disabled={isSavingAlerts} className="btn-primary text-xs flex items-center gap-2">
                  <Save className="w-4 h-4" />
                  <span>{isSavingAlerts ? tr("auto.898769fc") : tr("auto.ef0a893b")}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Disable 2FA Modal */}
      {isDisable2FAModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl">
            <h3 className="font-heading text-lg font-bold text-charcoal dark:text-white">
              {t("settings.twoFactorConfirmDisableTitle")}
            </h3>

            <form onSubmit={handleConfirm2FAActionSubmit} className="space-y-4 text-xs">
              <div>
                <label htmlFor="settings-pw-tfa2" className="block font-semibold text-warm-gray mb-1.5">
                  {tr("auto.c8d8277d")}
                </label>
                <input
                  id="settings-pw-tfa2"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold dir-ltr text-center"
                />
              </div>

              <div>
                <label htmlFor="s-auto-10" className="block font-semibold text-warm-gray mb-1.5">
                  {t("settings.twoFactorConfirmCodeLabel")}
                </label>
                <input
                  id="s-auto-10"
                  type="text"
                  required
                  value={actionCode}
                  onChange={(e) => setActionCode(e.target.value)}
                  placeholder={t("settings.codePlaceholder")}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold dir-ltr text-center font-bold tracking-wider"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={clearAll2FATransientData} className="btn-secondary text-xs">
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isDisabling2FA}
                  className="btn-primary text-xs bg-burgundy hover:bg-red-800"
                >
                  {isDisabling2FA ? tr("auto.39920499") : t("settings.twoFactorDisableBtn")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={isKillSwitchModalOpen}
        title={isMaintenanceMode ? tr("auto.db0f589b") : tr("auto.4de2a792")}
        message={isMaintenanceMode ? tr("auto.1410ae37") : tr("auto.13640596")}
        confirmText={isMaintenanceMode ? tr("auto.e7a52180") : tr("auto.eda22ef5")}
        cancelText={tr("auto.e776b020")}
        requireDoubleConfirmation={true}
        requiredConfirmationWord={tr("auto.911aafd4")}
        onConfirm={async () => {
          await handleToggleMaintenance();
          setIsKillSwitchModalOpen(false);
        }}
        onClose={() => setIsKillSwitchModalOpen(false)}
      />

      <div className="bg-surface dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-6">
        <div className="flex items-center gap-3 pb-4 mb-6 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-ivory border border-slate-200 text-charcoal flex items-center justify-center">
            <Monitor className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold text-charcoal dark:text-white">
              {t("settings.activeSessions")}
            </h2>
          </div>
        </div>

        <div className="space-y-3">
          <div className="p-4 rounded-xl border border-slate-200 bg-ivory flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-surface text-charcoal border border-slate-200 flex items-center justify-center shrink-0">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-charcoal dark:text-white">
                  {currentDeviceInfo.browser} ({currentDeviceInfo.os})
                </h3>
              </div>
            </div>

            <button
              data-testid="settings-logout"
              onClick={handleCurrentSessionLogout}
              className="btn-secondary text-xs flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>{tr("auto.8710d64f")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
