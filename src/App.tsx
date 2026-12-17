import React, { Suspense, lazy } from "react";
import { useTranslation } from "react-i18next";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ToastProvider } from "./components/Toast";
import { ThemeProvider } from "./context/ThemeContext";
import { OrdersNotificationProvider } from "./context/OrdersNotificationContext";
import { RoleProvider } from "./context/RoleContext";
import { InboxProvider } from "./context/InboxContext";
import ProtectedRoute from "./components/ProtectedRoute";
import DashboardLayout from "./components/DashboardLayout";
import LoadingSpinner from "./components/LoadingSpinner";
import PwaBridge from "./components/PwaBridge";

const LoginPage = lazy(() => import("./pages/LoginPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const ProductsPage = lazy(() => import("./pages/ProductsPage"));
const CategoriesPage = lazy(() => import("./pages/CategoriesPage"));
const ShippingZonesPage = lazy(() => import("./pages/ShippingZonesPage"));
const ReviewsPage = lazy(() => import("./pages/ReviewsPage"));
const ConversationsPage = lazy(() => import("./pages/ConversationsPage"));
const AbandonedCartsPage = lazy(() => import("./pages/AbandonedCartsPage"));
const CollectionsPage = lazy(() => import("./pages/CollectionsPage"));
const BundlesPage = lazy(() => import("./pages/BundlesPage"));
const OrdersPage = lazy(() => import("./pages/OrdersPage"));
const ManualOrderPage = lazy(() => import("./pages/ManualOrderPage"));
const OrderDetailPage = lazy(() => import("./pages/OrderDetailPage"));
const PaymentsPage = lazy(() => import("./pages/PaymentsPage"));
const CouponsPage = lazy(() => import("./pages/CouponsPage"));
const StatsPage = lazy(() => import("./pages/StatsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const CustomersPage = lazy(() => import("./pages/CustomersPage"));
const CustomerDetailPage = lazy(() => import("./pages/CustomerDetailPage"));
const AuditLogPage = lazy(() => import("./pages/AuditLogPage"));
const SuppliersPage = lazy(() => import("./pages/SuppliersPage"));
const UserManagementPage = lazy(() => import("./pages/UserManagementPage"));
const AutomationPage = lazy(() => import("./pages/AutomationPage"));
const SystemListsPage = lazy(() => import("./pages/SystemListsPage"));
const MessageTemplatesPage = lazy(() => import("./pages/MessageTemplatesPage"));
const StaticPagesPage = lazy(() => import("./pages/StaticPagesPage"));
const BannersPage = lazy(() => import("./pages/BannersPage"));
const ExpensesPage = lazy(() => import("./pages/ExpensesPage"));
const AppNotificationsPage = lazy(() => import("./pages/AppNotificationsPage"));
const InboxPage = lazy(() => import("./pages/InboxPage"));
const SecurityPage = lazy(() => import("./pages/SecurityPage"));
const StockPage = lazy(() => import("./pages/StockPage"));
const ReturnsPage = lazy(() => import("./pages/ReturnsPage"));
const RefundsPage = lazy(() => import("./pages/RefundsPage"));
const NotificationOutboxPage = lazy(() => import("./pages/NotificationOutboxPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

const PageFallback = (
  <div className="py-20 flex flex-col items-center justify-center">
    <LoadingSpinner />
  </div>
);

/**
 * التطبيق الرئيسي
 */
export const App: React.FC = () => {
  const { i18n } = useTranslation();
  return (
    <RoleProvider>
      <ThemeProvider>
        <OrdersNotificationProvider>
          <InboxProvider>
            <ToastProvider>
              <BrowserRouter>
                <PwaBridge />
                <Suspense key={i18n.language} fallback={PageFallback}>
                  <Routes>
                    {/* تسجيل الدخول وإعادة تعيين كلمة المرور */}
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />

                    {/* المسارات المحمية */}
                    <Route element={<ProtectedRoute />}>
                      <Route path="/dashboard" element={<DashboardLayout />}>
                        <Route index element={<Navigate to="/dashboard/stats" replace />} />
                        <Route path="stats" element={<StatsPage />} />
                        <Route path="customers" element={<CustomersPage />} />
                        <Route path="customers/:email" element={<CustomerDetailPage />} />
                        <Route path="products" element={<ProductsPage />} />
                        <Route path="categories" element={<CategoriesPage />} />
                        <Route path="shipping-zones" element={<ShippingZonesPage />} />
                        <Route path="reviews" element={<ReviewsPage />} />
                        <Route path="conversations" element={<ConversationsPage />} />
                        <Route path="abandoned-carts" element={<AbandonedCartsPage />} />
                        <Route path="collections" element={<CollectionsPage />} />
                        <Route path="bundles" element={<BundlesPage />} />
                        <Route path="orders" element={<OrdersPage />} />
                        <Route path="orders/new" element={<ManualOrderPage />} />
                        <Route path="orders/:id" element={<OrderDetailPage />} />
                        <Route path="payments" element={<PaymentsPage />} />
                        <Route path="coupons" element={<CouponsPage />} />
                        <Route path="suppliers" element={<SuppliersPage />} />
                        <Route path="users" element={<UserManagementPage />} />
                        <Route path="automation" element={<AutomationPage />} />
                        <Route path="audit-log" element={<AuditLogPage />} />
                        <Route path="system-lists" element={<SystemListsPage />} />
                        <Route path="message-templates" element={<MessageTemplatesPage />} />
                        <Route path="static-pages" element={<StaticPagesPage />} />
                        <Route path="banners" element={<BannersPage />} />
                        <Route path="expenses" element={<ExpensesPage />} />
                        <Route path="settings" element={<SettingsPage />} />
                        <Route path="app" element={<AppNotificationsPage />} />
                        <Route path="inbox" element={<InboxPage />} />
                        <Route path="security" element={<SecurityPage />} />
                        <Route path="stock" element={<StockPage />} />
                        <Route path="returns" element={<ReturnsPage />} />
                        <Route path="refunds" element={<RefundsPage />} />
                        <Route path="notification-outbox" element={<NotificationOutboxPage />} />
                        <Route path="*" element={<NotFoundPage />} />
                      </Route>
                    </Route>

                    {/* التوجيه الافتراضي */}
                    <Route path="/" element={<Navigate to="/dashboard" replace />} />

                    {/* مسار 404 */}
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </ToastProvider>
          </InboxProvider>
        </OrdersNotificationProvider>
      </ThemeProvider>
    </RoleProvider>
  );
};

export default App;
