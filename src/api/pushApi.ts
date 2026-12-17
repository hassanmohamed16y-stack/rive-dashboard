import { apiClient } from "./apiClient";

const BASE = "/api/v1/admin/push";

export type PushConfig = { enabled: boolean; publicKey: string | null };
export type PushKind = { kind: string; label: string; level: "info" | "warning" | "critical" };
export type PushDevice = {
  id: string;
  label: string | null;
  userAgent: string | null;
  kinds: string[];
  quietStart: number | null;
  quietEnd: number | null;
  lastSuccessAt: string | null;
  createdAt: string;
  endpoint: string;
};
export type PushPreferences = {
  label?: string | null;
  kinds?: string[];
  quietStart?: number | null;
  quietEnd?: number | null;
};

const unwrap = <T>(data: unknown): T => {
  const d = data as { data?: T } | T;
  return (d && typeof d === "object" && "data" in (d as object) ? (d as { data: T }).data : d) as T;
};

export const getPushConfig = async (): Promise<PushConfig> =>
  unwrap<PushConfig>((await apiClient.get(`${BASE}/config`)).data);

export const getPushKinds = async (): Promise<PushKind[]> =>
  unwrap<PushKind[]>((await apiClient.get(`${BASE}/kinds`)).data);

export const getPushDevices = async (): Promise<PushDevice[]> =>
  unwrap<PushDevice[]>((await apiClient.get(`${BASE}/subscriptions`)).data);

export const registerPushDevice = async (
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  prefs: PushPreferences = {},
): Promise<{ id: string }> =>
  unwrap<{ id: string }>((await apiClient.post(`${BASE}/subscriptions`, { ...subscription, ...prefs })).data);

export const updatePushDevice = async (id: string, prefs: PushPreferences): Promise<void> => {
  await apiClient.patch(`${BASE}/subscriptions/${encodeURIComponent(id)}`, prefs);
};

export const removePushDevice = async (id: string): Promise<void> => {
  await apiClient.delete(`${BASE}/subscriptions/${encodeURIComponent(id)}`);
};

export const sendTestPush = async (id: string): Promise<boolean> =>
  Boolean(
    unwrap<{ sent: boolean }>((await apiClient.post(`${BASE}/subscriptions/${encodeURIComponent(id)}/test`)).data)
      ?.sent,
  );

export type InboxItem = {
  id: string;
  kind: string;
  level: "info" | "warning" | "critical";
  title: string;
  body: string;
  url: string | null;
  createdAt: string;
  unread: boolean;
};
export type InboxPage = { items: InboxItem[]; unread: number; lastReadAt: string | null };

export const getInbox = async (params: { limit?: number; before?: string } = {}): Promise<InboxPage> =>
  unwrap<InboxPage>((await apiClient.get(`${BASE}/inbox`, { params })).data);

export const markInboxRead = async (): Promise<void> => {
  await apiClient.post(`${BASE}/inbox/read`);
};

/** R2: mark ONE notification as read (404 when it is not one this admin may see). */
export const markNotificationRead = async (id: string): Promise<void> => {
  await apiClient.post(`${BASE}/inbox/${encodeURIComponent(id)}/read`);
};

/** Minutes before reminding about an unconfirmed cash order (0 = off). Needs settings.edit. */
export const getPendingReminderMinutes = async (): Promise<number> => {
  const data = unwrap<{ pendingReminderMinutes?: number }>((await apiClient.get("/api/v1/admin/settings/alerts")).data);
  return typeof data?.pendingReminderMinutes === "number" ? data.pendingReminderMinutes : 15;
};

export const setPendingReminderMinutes = async (minutes: number): Promise<void> => {
  await apiClient.put("/api/v1/admin/settings/alerts", { pendingReminderMinutes: minutes });
};

export type TodaySales = {
  date: string;
  revenue: number;
  orders: number;
  target: number | null;
  progressPercent: number | null;
};
export type OrderProfit = {
  revenue: number;
  cost: number;
  profit: number | null;
  marginPercent: number | null;
  missingCostProducts: string[];
};
export type SmartAlertSettings = {
  pendingReminderMinutes: number;
  dailySalesTarget: number | null;
  lowProfitPercent: number | null;
};

export const getTodaySales = async (): Promise<TodaySales> => (await apiClient.get("/api/v1/admin/reports/today")).data;

export const getOrderProfit = async (orderId: string): Promise<OrderProfit> =>
  (await apiClient.get(`/api/v1/admin/reports/orders/${encodeURIComponent(orderId)}/profit`)).data;

export const getSmartAlertSettings = async (): Promise<SmartAlertSettings> => {
  const d = unwrap<Record<string, unknown>>((await apiClient.get("/api/v1/admin/settings/alerts")).data) ?? {};
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
  return {
    pendingReminderMinutes: typeof d.pendingReminderMinutes === "number" ? d.pendingReminderMinutes : 15,
    dailySalesTarget: num(d.dailySalesTarget),
    lowProfitPercent: num(d.lowProfitPercent),
  };
};

export const saveSmartAlertSettings = async (s: SmartAlertSettings): Promise<void> => {
  await apiClient.put("/api/v1/admin/settings/alerts", s);
};
