import React, { useState, useEffect } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Package,
  ShoppingCart,
  BarChart3,
  CreditCard,
  Tag,
  Settings,
  LogOut,
  Menu,
  X,
  Globe,
  Users,
  History,
  Truck,
  UserCheck,
  Bell,
  Workflow,
  Star,
  ListFilter,
  Mail,
  FileText,
  Image as ImageIcon,
  FolderTree,
  MapPin,
  MessageSquare,
  ShoppingBag,
  Layers,
  Gift,
  Receipt,
  Sun,
  Moon,
  ShieldCheck,
  ScanLine,
  Undo2,
  RotateCcw,
  MessageSquareWarning,
} from "lucide-react";
import { signOut } from "../utils/signOut";
import { OfflineBanner } from "./OfflineBanner";
import { useToast } from "./Toast";
import { useTheme } from "../context/ThemeContext";
import { useOrdersNotification } from "../context/OrdersNotificationContext";
import NotificationBell from "./NotificationBell";
import { useRole } from "../context/RoleContext";
import GlobalSearch from "./GlobalSearch";
import OnboardingModal from "./OnboardingModal";
import ShortcutsModal, { useKeyboardShortcuts } from "./ShortcutsModal";
import SessionTimeoutModal from "./SessionTimeoutModal";
import AppLockGate from "./AppLockGate";
import ErrorBoundary from "./ErrorBoundary";
import TwoFactorSetupNotice from "./TwoFactorSetupNotice";
import { tr } from "../i18n/tr";
import { getMaintenanceMode } from "../api/settingsApi";
import { getRefundSummary } from "../api/refundsApi";
import { REFUNDS_CHANGED_EVENT } from "../utils/refundEvents";

const ONBOARDING_KEY = "rive_admin_onboarding_seen";

export const DashboardLayout: React.FC = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isStoreInMaintenance, setIsStoreInMaintenance] = useState(false);
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const { theme, toggleTheme } = useTheme();
  const { hasUnreadOrders, unreadCount } = useOrdersNotification();
  const { t, i18n } = useTranslation();
  const { isShortcutsOpen, closeShortcuts, openShortcuts } = useKeyboardShortcuts();
  const { hasAccessToPath, currentUser, hasPermission } = useRole();
  const canViewRefunds = hasPermission("refunds.view");
  /** Refunds needing a person, from the server summary; null = unknown (no badge shown). */
  const [refundsToCheck, setRefundsToCheck] = useState<number | null>(null);

  const currentLang = i18n.language || "ar";

  const displayName = (currentUser?.fullName || currentUser?.name || "").toString().trim();
  const welcomeText = displayName ? t("nav.welcomeUser", { name: displayName }) : t("nav.welcome");
  const avatarLetter = displayName ? Array.from(displayName)[0].toUpperCase() : "R";

  const [isOnboardingOpen, setIsOnboardingOpen] = useState(() => {
    try {
      const seen = localStorage.getItem(ONBOARDING_KEY);
      return seen !== "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleOpenOnboarding = () => setIsOnboardingOpen(true);
    window.addEventListener("open-onboarding", handleOpenOnboarding);
    return () => window.removeEventListener("open-onboarding", handleOpenOnboarding);
  }, []);

  const handleCloseOnboarding = () => {
    setIsOnboardingOpen(false);
    try {
      localStorage.setItem(ONBOARDING_KEY, "true");
    } catch {
      console.error("Failed to save onboarding state");
    }
  };

  const toggleLanguage = () => {
    const nextLang = currentLang.startsWith("ar") ? "en" : "ar";
    i18n.changeLanguage(nextLang);
  };

  const handleLogout = async () => {
    await signOut();
    showSuccess(t("nav.logout"));
    navigate("/login", { replace: true });
  };

  const navItems = [
    { label: t("nav.stats"), path: "/dashboard/stats", icon: BarChart3 },
    { label: t("nav.customers"), path: "/dashboard/customers", icon: Users },
    { label: t("nav.products"), path: "/dashboard/products", icon: Package },
    { label: t("appStock.nav"), path: "/dashboard/stock", icon: ScanLine },
    { label: tr("auto.b75ef3c0"), path: "/dashboard/categories", icon: FolderTree },
    { label: tr("auto.e6dd4551"), path: "/dashboard/shipping-zones", icon: MapPin },
    { label: tr("auto.56822af0"), path: "/dashboard/reviews", icon: Star },
    { label: tr("auto.cd3add18"), path: "/dashboard/conversations", icon: MessageSquare },
    { label: tr("auto.f880a0be"), path: "/dashboard/abandoned-carts", icon: ShoppingBag },
    { label: tr("auto.c4155006"), path: "/dashboard/collections", icon: Layers },
    { label: tr("auto.299be497"), path: "/dashboard/bundles", icon: Gift },
    {
      label: t("nav.orders"),
      path: "/dashboard/orders",
      icon: ShoppingCart,
      isOrders: true,
    },
    { label: t("nav.payments"), path: "/dashboard/payments", icon: CreditCard },
    { label: t("appReturns.nav"), path: "/dashboard/returns", icon: Undo2 },
    { label: tr("refunds.nav"), path: "/dashboard/refunds", icon: RotateCcw, isRefunds: true },
    { label: tr("outbox.nav"), path: "/dashboard/notification-outbox", icon: MessageSquareWarning },
    { label: t("nav.coupons"), path: "/dashboard/coupons", icon: Tag },
    { label: tr("auto.df3897d9"), path: "/dashboard/expenses", icon: Receipt },
    { label: tr("auto.56466592"), path: "/dashboard/suppliers", icon: Truck },
    { label: tr("auto.775e24cf"), path: "/dashboard/users", icon: UserCheck },
    { label: t("nav.automation", "الأتمتة"), path: "/dashboard/automation", icon: Workflow },
    { label: tr("auto.c3e16035"), path: "/dashboard/audit-log", icon: History },
    {
      label: t("nav.systemLists", "القوائم"),
      path: "/dashboard/system-lists",
      icon: ListFilter,
    },
    { label: tr("auto.1efe5227"), path: "/dashboard/message-templates", icon: Mail },
    { label: tr("auto.20b8b121"), path: "/dashboard/static-pages", icon: FileText },
    { label: tr("auto.12087251"), path: "/dashboard/banners", icon: ImageIcon },
    { label: t("nav.settings"), path: "/dashboard/settings", icon: Settings },
    { label: t("appPush.nav"), path: "/dashboard/app", icon: Bell },
    { label: t("appSecurity.nav"), path: "/dashboard/security", icon: ShieldCheck },
  ];

  const canViewSettings = hasPermission("settings.view");
  useEffect(() => {
    // Only a role with settings.view may read it (the endpoint answers 403 to anyone else): do not ask (P4-NEW-7)
    if (!canViewSettings) return;
    getMaintenanceMode()
      .then((m) => {
        const on = (m as { isMaintenanceMode?: boolean }).isMaintenanceMode ?? m.maintenanceMode ?? m.enabled;
        setIsStoreInMaintenance(on === true);
      })
      .catch(() => undefined);
  }, [canViewSettings]);

  // Refunds badge: only from a readable server summary; refreshed when a refund is resolved.
  useEffect(() => {
    if (!canViewRefunds) {
      setRefundsToCheck(null);
      return;
    }
    let active = true;
    const refresh = () => {
      getRefundSummary()
        .then((s) => {
          if (active) setRefundsToCheck(s ? s.needsReview : null);
        })
        .catch(() => undefined);
    };
    refresh();
    window.addEventListener(REFUNDS_CHANGED_EVENT, refresh);
    return () => {
      active = false;
      window.removeEventListener(REFUNDS_CHANGED_EVENT, refresh);
    };
  }, [canViewRefunds]);

  const visibleNavItems = navItems.filter((item) => hasAccessToPath(item.path));

  return (
    <div className="min-h-screen bg-[#FBF3EC] dark:bg-[#1C1714] flex flex-col text-[#5A3E2B] dark:text-[#F3EDE7] transition-colors duration-200">
      {isStoreInMaintenance && (
        <NavLink
          to="/dashboard/settings"
          className="block w-full bg-burgundy text-white text-center text-xs font-bold py-2 px-4"
        >
          {tr("auto.e5580a61")}
        </NavLink>
      )}
      <div className="flex-1 flex flex-col md:flex-row">
        {/* هيدر للموبايل فقط */}
        <div className="md:hidden flex flex-col gap-2.5 px-4 py-3 bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] border-b border-[#EFE5DC] dark:border-slate-800 sticky top-0 z-30 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-heading font-bold text-lg text-[#5A3E2B] dark:text-[#F3EDE7] tracking-wider">
                RIVÉ
              </span>
              <span className="text-[11px] font-semibold text-[#786556] dark:text-[#B3A294] mt-0.5">{welcomeText}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={toggleLanguage}
                className="px-2.5 py-1 rounded-full border border-[#C9A27E]/40 text-xs font-semibold text-[#5A3E2B] dark:text-[#E8DCD1] hover:bg-[#F5EBE1] dark:hover:bg-[#2E251F] transition-colors flex items-center gap-1"
                title={tr("auto.c33fa434")}
              >
                <Globe className="w-3.5 h-3.5 text-[#C9A27E]" />
                <span>{currentLang.startsWith("ar") ? "EN" : "عربي"}</span>
              </button>

              {/* D2: the bell is on the phone header too (it used to be on desktop only) */}
              <NotificationBell hasUnreadOrders={hasUnreadOrders} />

              <button
                onClick={toggleTheme}
                className="p-1.5 rounded-full border border-[#C9A27E]/40 text-[#5A3E2B] dark:text-[#E8DCD1] hover:bg-[#F5EBE1] dark:hover:bg-[#2E251F] transition-colors"
                title={theme === "dark" ? "Light Mode" : "Dark Mode"}
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                aria-label={t("nav.menu")}
                aria-expanded={isMobileMenuOpen}
                className="p-1.5 rounded-full border border-[#C9A27E]/40 text-[#5A3E2B] dark:text-[#E8DCD1] hover:bg-[#F5EBE1] dark:hover:bg-[#2E251F] transition-colors"
              >
                {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>

          <div className="w-full">
            <GlobalSearch />
          </div>
        </div>

        {/* خلفية معتمة للموبايل */}
        {isMobileMenuOpen && (
          <div
            className="md:hidden fixed inset-0 bg-black/40 backdrop-blur-xs z-30"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}

        {/* القائمة الجانبية Floating Panel */}
        <aside
          className={`fixed md:sticky top-4 bottom-4 start-4 md:start-auto z-40 w-64 m-4 h-[calc(100vh-2rem)] bg-[#FFF8F2] dark:bg-[#241E19] text-[#5A3E2B] dark:text-[#F3EDE7] rounded-[28px] shadow-[0_8px_30px_rgba(120,85,55,0.08)] flex flex-col justify-between transition-transform duration-300 ease-in-out shrink-0 ${
            isMobileMenuOpen
              ? "translate-x-0"
              : currentLang.startsWith("ar")
                ? "translate-x-[calc(100%+2rem)] md:translate-x-0"
                : "-translate-x-[calc(100%+2rem)] md:translate-x-0"
          }`}
        >
          <div className="flex flex-col flex-1 overflow-y-auto">
            {/* logo & wordmark */}
            <div className="p-6 pb-4 flex items-center justify-between">
              <div>
                <h1 className="font-heading font-bold text-2xl text-[#5A3E2B] dark:text-[#F3EDE7] tracking-wider">
                  RIVÉ
                </h1>
              </div>

              <div className="hidden md:flex items-center gap-1">
                <button
                  onClick={toggleLanguage}
                  className="p-1.5 rounded-full border border-[#C9A27E]/30 text-[11px] font-bold text-[#5A3E2B] dark:text-[#E8DCD1] hover:bg-[#F5EBE1] dark:hover:bg-[#2E251F] transition-colors flex items-center gap-1"
                  title={tr("auto.c33fa434")}
                >
                  <Globe className="w-3.5 h-3.5 text-[#C9A27E]" />
                  <span>{currentLang.startsWith("ar") ? "EN" : "عربي"}</span>
                </button>
              </div>
            </div>

            {/* Navigation Items */}
            <nav className="px-3 py-4 space-y-1.5">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const showBadge = item.isOrders && hasUnreadOrders;
                const showRefundBadge =
                  "isRefunds" in item && item.isRefunds && refundsToCheck !== null && refundsToCheck > 0;

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-4 py-2.5 rounded-full text-xs font-semibold transition-all duration-200 ${
                        isActive
                          ? "bg-gradient-to-r from-[#D9B99A] to-[#C9A27E] text-white shadow-[0_4px_14px_rgba(201,162,126,0.35)] font-bold"
                          : "text-[#786556] dark:text-[#B3A294] hover:bg-[#F5EBE1] dark:hover:bg-[#2E251F] hover:text-[#5A3E2B] dark:hover:text-[#F3EDE7]"
                      }`
                    }
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </div>

                    {showRefundBadge && (
                      <span
                        data-testid="refunds-badge"
                        aria-label={tr("refunds.badgeLabel", { v0: refundsToCheck ?? 0 })}
                        className="flex items-center justify-center px-2 py-0.5 text-[10px] font-bold text-white bg-amber-gold rounded-full shadow-xs"
                      >
                        {refundsToCheck}
                      </span>
                    )}
                    {showBadge && (
                      <span className="flex items-center justify-center px-2 py-0.5 text-[10px] font-bold text-white bg-[#A94438] rounded-full animate-pulse shadow-xs">
                        {unreadCount > 0 ? unreadCount : t("nav.newBadge")}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Bottom of sidebar: soft cream card & plain logout row */}
          <div className="p-4 space-y-2">
            <div className="bg-[#F5EBE1]/80 dark:bg-[#2A221C] p-3 rounded-2xl border border-[#EFE5DC] dark:border-slate-800 text-center">
              <p className="font-heading text-xs font-semibold text-[#5A3E2B] dark:text-[#E8DCD1]">RIVÉ</p>
              <p className="text-[10px] text-[#786556] dark:text-[#B3A294] mt-0.5">{tr("auto.aab52262")}</p>
            </div>

            <button
              onClick={handleLogout}
              className="w-auto mx-3 flex items-center gap-3 px-4 py-2.5 text-xs font-semibold text-[#786556] dark:text-[#B3A294] hover:bg-[#F5EBE1] dark:hover:bg-[#2E251F] hover:text-[#5A3E2B] dark:hover:text-[#F3EDE7] rounded-full transition-colors duration-200"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{t("nav.logout")}</span>
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 p-4 md:p-6 overflow-y-auto flex flex-col gap-6">
          <OfflineBanner />
          {/* Top Header Bar */}
          <div className="hidden md:flex items-center justify-between gap-4 bg-[#FFFBF7] dark:bg-[#27201B] p-3 px-5 rounded-full border border-[#EFE5DC]/60 dark:border-slate-800 shadow-[0_4px_20px_rgba(120,85,55,0.05)] transition-colors">
            <div className="flex-1 max-w-md flex items-center gap-2">
              <GlobalSearch />
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={openShortcuts}
                className="px-3 py-1.5 bg-[#F5EBE1] dark:bg-[#342B23] text-[#5A3E2B] dark:text-[#E8DCD1] hover:bg-[#EFE5DC] dark:hover:bg-[#3E342B] rounded-full text-xs font-semibold transition-colors flex items-center gap-1.5"
                title={tr("auto.0cf14a88")}
              >
                <span>{tr("auto.71c73429")}</span>
                <kbd className="px-1.5 py-0.5 bg-[#FFFBF7] dark:bg-[#27201B] border border-[#EFE5DC] dark:border-slate-700 rounded text-[10px] font-mono">
                  ?
                </kbd>
              </button>

              <button
                onClick={toggleTheme}
                className="p-2 rounded-full bg-[#F5EBE1] dark:bg-[#342B23] text-[#5A3E2B] dark:text-[#E8DCD1] hover:bg-[#EFE5DC] dark:hover:bg-[#3E342B] transition-colors"
                title={theme === "dark" ? "Light Mode" : "Dark Mode"}
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <NotificationBell hasUnreadOrders={hasUnreadOrders} />

              <div className="flex items-center gap-2 bg-[#F5EBE1] dark:bg-[#342B23] px-3 py-1.5 rounded-full border border-[#EFE5DC] dark:border-slate-700/60">
                <div className="w-6 h-6 rounded-full bg-gradient-to-r from-[#D9B99A] to-[#C9A27E] text-white flex items-center justify-center text-xs font-bold">
                  {avatarLetter}
                </div>
                <span className="text-xs font-bold text-[#5A3E2B] dark:text-[#E8DCD1]">{welcomeText}</span>
              </div>
            </div>
          </div>

          <div className="max-w-6xl mx-auto w-full">
            <TwoFactorSetupNotice />
            <ErrorBoundary>
              <Outlet />
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <OnboardingModal isOpen={isOnboardingOpen} onClose={handleCloseOnboarding} />
      <ShortcutsModal isOpen={isShortcutsOpen} onClose={closeShortcuts} />
      <SessionTimeoutModal />
      <AppLockGate onLogout={handleLogout} />
    </div>
  );
};

export default DashboardLayout;
