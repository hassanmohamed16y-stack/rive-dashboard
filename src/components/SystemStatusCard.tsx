import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  RefreshCw,
  Database,
  Cloud,
  CreditCard,
  Server,
  Clock,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  HelpCircle,
  ListChecks,
  AlertOctagon,
} from "lucide-react";
import { useRole } from "../context/RoleContext";
import {
  checkSystemHealth,
  getBackupStatus,
  testWhatsAppNotification,
  type DetailedHealthStatus,
  type ServiceHealth,
  type ServiceStatus,
  type BackupHealthInfo,
} from "../api/systemStatusApi";
import { useToast } from "./Toast";
import { formatDateDisplay } from "../utils/userUtils";
import { Send, BellRing, PhoneCall } from "lucide-react";
import { tr } from "../i18n/tr";
import { safeHttpUrl } from "../utils/urlUtils";
import { logSafe } from "../utils/logSafe";

const DEFAULT_SERVICES = ["database", "cloudinary", "paymob"];

export const SystemStatusCard: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();
  const { currentRole, hasPermission } = useRole();
  // P2d-12: the server checks settings.edit for the test-send (the health panel needs full_admin)
  const canTestWhatsApp = hasPermission("settings.edit");
  const [healthStatus, setHealthStatus] = useState<DetailedHealthStatus | null>(null);
  const [directBackupStatus, setDirectBackupStatus] = useState<BackupHealthInfo | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);

  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [whatsappMessage, setWhatsappMessage] = useState("إشعار تجريبي من لوحة تحكم RIVÉ Admin");
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);

  const fetchHealth = async () => {
    if (currentRole !== "full_admin") {
      setAccessDenied(true);
      setIsChecking(false);
      return;
    }
    setIsChecking(true);
    setAccessDenied(false);
    try {
      const [data, backupData] = await Promise.all([
        checkSystemHealth(),
        getBackupStatus().catch((err) => {
          if (err?.response?.status === 403) {
            setAccessDenied(true);
          }
          return null;
        }),
      ]);
      setHealthStatus(data);
      if (backupData && (backupData.status || backupData.lastBackupAt || backupData.message)) {
        setDirectBackupStatus(backupData);
      }
    } catch (err: unknown) {
      const errObj = err as { response?: { status?: number } };
      if (errObj?.response?.status === 403) {
        setAccessDenied(true);
      } else {
        console.error("Error fetching system health:", logSafe(err));
      }
    } finally {
      setIsChecking(false);
    }
  };

  const handleTestWhatsAppSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const phoneTrimmed = whatsappPhone.trim();
    if (!phoneTrimmed) {
      showError(tr("auto.c59b2f9d"));
      return;
    }

    // E.164 format regex e.g. +201234567890
    const e164Regex = /^\+[1-9]\d{6,14}$/;
    if (!e164Regex.test(phoneTrimmed)) {
      showError(tr("auto.698d7bf8"));
      return;
    }

    setIsSendingWhatsApp(true);
    try {
      const res = await testWhatsAppNotification({
        recipientPhoneNumber: phoneTrimmed,
        message: whatsappMessage.trim() || undefined,
      });
      showSuccess(res.message || tr("auto.04116f71"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr("auto.bf8c86c8");
      showError(msg);
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  // Re-run once the server confirmed the role (Phase 4D: no full_admin before /auth/me answers).
  useEffect(() => {
    fetchHealth();
  }, [currentRole]);

  const getServiceIcon = (key: string) => {
    switch (key.toLowerCase()) {
      case "database":
        return <Database className="w-4 h-4 text-[#C9A27E]" />;
      case "cloudinary":
        return <Cloud className="w-4 h-4 text-[#C9A27E]" />;
      case "paymob":
        return <CreditCard className="w-4 h-4 text-[#C9A27E]" />;
      default:
        return <Server className="w-4 h-4 text-[#C9A27E]" />;
    }
  };

  const renderStatusBadge = (status?: ServiceStatus) => {
    switch (status) {
      case "healthy":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#5E8C6A]/15 text-[#3D6346] dark:text-[#88B895] border border-[#5E8C6A]/30">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>{tr("auto.ccb5b62a")}</span>
          </span>
        );
      case "unhealthy":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#A94438]/15 text-[#822E24] dark:text-[#D9786C] border border-[#A94438]/30">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            <span>{tr("auto.803b786f")}</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
            <span className="w-2 h-2 rounded-full bg-slate-400" />
            <span>{tr("auto.ce2fca56")}</span>
          </span>
        );
    }
  };

  const serviceKeys = Array.from(
    new Set([...DEFAULT_SERVICES, ...(healthStatus?.services ? Object.keys(healthStatus.services) : [])]),
  );

  const backupInfo = directBackupStatus || healthStatus?.backup;
  const isPitrActive = backupInfo?.status === "verified" && backupInfo?.pitrEnabled === true;

  const whatsappSection = (
    <>
      {/* Notifications & Alert Testing Section */}
      <div className="mt-6 pt-6 border-t border-[#EFE5DC] dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#C9A27E]" />
            <h3 className="font-bold text-xs text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.aa9315fc")}</h3>
          </div>
        </div>

        <form
          onSubmit={handleTestWhatsAppSubmit}
          className="p-4 bg-[#FFF8F2] dark:bg-[#241E19] rounded-2xl border border-[#EFE5DC] dark:border-slate-800 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
            <PhoneCall className="w-4 h-4 text-emerald-600" />
            <span>{tr("auto.5b111346")}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#786556] dark:text-[#B3A294] mb-1">
                {tr("auto.9093f476")}
              </label>
              <input
                type="text"
                required
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                placeholder={tr("settings.whatsappPhoneNumberPlaceholder")}
                className="w-full px-3 py-1.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#FFFBF7] dark:bg-[#27201B] text-xs text-[#5A3E2B] dark:text-[#F3EDE7] dir-ltr text-left font-mono focus:outline-none focus:border-[#C9A27E]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#786556] dark:text-[#B3A294] mb-1">
                {tr("auto.51479a42")}
              </label>
              <input
                type="text"
                value={whatsappMessage}
                onChange={(e) => setWhatsappMessage(e.target.value)}
                placeholder={tr("auto.65c2a6dc")}
                className="w-full px-3 py-1.5 rounded-xl border border-[#EFE5DC] dark:border-slate-700 bg-[#FFFBF7] dark:bg-[#27201B] text-xs text-[#5A3E2B] dark:text-[#F3EDE7] focus:outline-none focus:border-[#C9A27E]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSendingWhatsApp || !whatsappPhone.trim()}
              className="btn-primary text-xs py-1.5 px-4 flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSendingWhatsApp ? tr("auto.b303cc20") : tr("auto.a06bd0e8")}</span>
            </button>
          </div>
        </form>
      </div>
    </>
  );

  if (accessDenied || currentRole !== "full_admin") {
    return (
      <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] p-6 text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto">
          <AlertOctagon className="w-6 h-6" />
        </div>
        <div>
          <h3 className="font-heading font-bold text-base text-[#5A3E2B] dark:text-[#F3EDE7]">{tr("auto.9030874e")}</h3>
          <p className="text-xs text-[#786556] dark:text-[#B3A294] mt-1">{tr("auto.e60ccceb")}</p>
        </div>
        {canTestWhatsApp && <div className="text-start">{whatsappSection}</div>}
      </div>
    );
  }

  return (
    <div className="bg-[#FFFBF7] dark:bg-[#27201B] rounded-[24px] border border-[#EFE5DC]/80 dark:border-slate-800 shadow-[0_8px_30px_rgba(120,85,55,0.06)] p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-6 border-b border-[#EFE5DC] dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#F5EBE1] dark:bg-[#342B23] text-[#5A3E2B] dark:text-[#F3EDE7] border border-[#EFE5DC] flex items-center justify-center">
            <Activity className="w-5 h-5 text-[#C9A27E]" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
              {t("settings.systemStatusTab")}
            </h2>
            <p className="text-xs text-[#786556] dark:text-[#B3A294]">{t("settings.systemStatusDesc")}</p>
          </div>
        </div>

        <button onClick={fetchHealth} disabled={isChecking} className="btn-secondary text-xs flex items-center gap-2">
          <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? "animate-spin" : ""}`} />
          <span>{t("settings.recheckStatus")}</span>
        </button>
      </div>

      {/* Grid of Service & Backup Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
        {/* Service Cards */}
        {serviceKeys.map((key) => {
          const service: ServiceHealth | undefined = healthStatus?.services?.[key];
          const serviceName =
            service?.name ||
            (key === "database" ? "Database" : key === "cloudinary" ? "Cloudinary" : key === "paymob" ? "Paymob" : key);

          return (
            <div
              key={key}
              data-testid={`service-card-${key}`}
              className="p-5 rounded-2xl border border-[#EFE5DC] dark:border-slate-800 bg-[#FFF8F2] dark:bg-[#241E19] flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
                    {getServiceIcon(key)}
                    <span>{serviceName}</span>
                  </div>
                  {renderStatusBadge(service?.status)}
                </div>

                {isChecking && !healthStatus ? (
                  <div className="py-4 flex items-center gap-2 text-[#786556]">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#C9A27E]" />
                    <span>{t("common.loading")}</span>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-white/60 dark:bg-slate-900/40 border border-[#EFE5DC] dark:border-slate-800 text-[#5A3E2B] dark:text-[#F3EDE7] space-y-1">
                    <p className="font-medium text-[11px] leading-relaxed">{service?.message || tr("auto.d80607f0")}</p>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[#786556] dark:text-[#B3A294] pt-2 border-t border-[#EFE5DC] dark:border-slate-800">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {t("settings.backendCheckTimestamp")}{" "}
                  {service?.lastCheckedAt
                    ? formatDateDisplay(service.lastCheckedAt)
                    : healthStatus?.timestamp
                      ? formatDateDisplay(healthStatus.timestamp)
                      : "-"}
                </span>
              </div>
            </div>
          );
        })}

        {/* Backup Card */}
        <div
          data-testid="backup-status-card"
          className="p-5 rounded-2xl border border-[#EFE5DC] dark:border-slate-800 bg-[#FFF8F2] dark:bg-[#241E19] flex flex-col justify-between gap-4"
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 font-bold text-[#5A3E2B] dark:text-[#F3EDE7]">
                <ShieldCheck className="w-4 h-4 text-[#C9A27E]" />
                <span>{tr("auto.52634b55")}</span>
              </div>

              {isPitrActive ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#5E8C6A]/15 text-[#3D6346] dark:text-[#88B895] border border-[#5E8C6A]/30">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>{tr("auto.a41566d2")}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>{tr("auto.53b0e315")}</span>
                </span>
              )}
            </div>

            {isChecking && !healthStatus ? (
              <div className="py-4 flex items-center gap-2 text-[#786556]">
                <RefreshCw className="w-4 h-4 animate-spin text-[#C9A27E]" />
                <span>{t("common.loading")}</span>
              </div>
            ) : isPitrActive ? (
              <div className="p-3.5 rounded-2xl bg-[#5E8C6A]/10 border border-[#5E8C6A]/25 text-[#3D6346] dark:text-[#88B895] space-y-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#5E8C6A]" />
                  <p className="font-bold text-xs">{tr("auto.3099a05f")}</p>
                </div>

                <p className="text-[11px] leading-relaxed text-[#5A3E2B] dark:text-[#F3EDE7]">
                  {backupInfo?.message || tr("auto.73bc9b55")}
                </p>

                {safeHttpUrl(backupInfo?.manualVerification?.dashboardUrl) && (
                  <div className="pt-1">
                    <a
                      href={safeHttpUrl(backupInfo?.manualVerification?.dashboardUrl) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5A3E2B] dark:text-[#F3EDE7] hover:underline"
                    >
                      <span>{tr("auto.92f7c2df")}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#C9A27E]" />
                    </a>
                  </div>
                )}

                {backupInfo?.manualVerification?.steps && backupInfo.manualVerification.steps.length > 0 && (
                  <div className="pt-2 border-t border-[#5E8C6A]/20">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-1 text-[#5A3E2B] dark:text-[#F3EDE7]">
                      <ListChecks className="w-3.5 h-3.5 text-[#C9A27E]" />
                      <span>{tr("auto.b00437bc")}</span>
                    </div>
                    <ul className="list-disc list-inside space-y-0.5 text-[10px] text-[#5A3E2B]/90 dark:text-[#F3EDE7]/90 pr-1">
                      {backupInfo.manualVerification.steps.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 space-y-2">
                <div className="flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <p className="font-bold text-xs">{tr("auto.82d4d2b9")}</p>
                </div>
                <p className="text-[11px] leading-relaxed">{backupInfo?.message || tr("auto.1f243a2c")}</p>
                {safeHttpUrl(backupInfo?.manualVerification?.dashboardUrl) && (
                  <a
                    href={safeHttpUrl(backupInfo?.manualVerification?.dashboardUrl) ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:underline"
                  >
                    <span>{tr("auto.595416c9")}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#786556] dark:text-[#B3A294] pt-2 border-t border-[#EFE5DC] dark:border-slate-800">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {backupInfo?.lastBackupAt
                ? tr("auto.3fcf32be", { v0: formatDateDisplay(backupInfo.lastBackupAt) })
                : backupInfo?.provider
                  ? tr("auto.54bb8c0e", { v0: backupInfo.provider })
                  : tr("auto.1f243a2c")}
            </span>
          </div>
        </div>
      </div>

      {canTestWhatsApp && whatsappSection}
    </div>
  );
};

export default SystemStatusCard;
