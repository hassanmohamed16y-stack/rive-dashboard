import React, { createContext, useContext, useState, useCallback } from "react";
import { useVisiblePolling } from "../hooks/useVisiblePolling";
import { getOrders, type Order } from "../api/ordersApi";
import { logSafe } from "../utils/logSafe";
import { useRole } from "./RoleContext";

interface OrdersNotificationContextType {
  hasUnreadOrders: boolean;
  unreadCount: number;
  markOrdersAsSeen: () => void;
  refreshOrders: () => Promise<boolean | void>;
}

const OrdersNotificationContext = createContext<OrdersNotificationContextType | undefined>(undefined);

const LAST_SEEN_ORDER_KEY = "rive_admin_last_seen_order_id";
const LAST_SEEN_TIME_KEY = "rive_admin_last_seen_order_timestamp";
const POLLING_INTERVAL_MS = 60000;

/**
 * سياق متابعة وتحديث إشعارات الطلبات الجديد
 */
export const OrdersNotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hasUnreadOrders, setHasUnreadOrders] = useState<boolean>(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [latestOrderId, setLatestOrderId] = useState<string | null>(null);

  // Only a signed-in role with orders.view may poll (anyone else got 401/403 on every page) (P4-NEW-7)
  const { hasPermission } = useRole();
  const canViewOrders = hasPermission("orders.view");

  const checkNewOrders = useCallback(async (): Promise<boolean> => {
    if (!canViewOrders) return true;
    try {
      const data = await getOrders({ page: 1, limit: 10 });
      if (!data.orders || data.orders.length === 0) return true;

      const latestOrder = data.orders[0];
      const lastSeenId = localStorage.getItem(LAST_SEEN_ORDER_KEY);
      const lastSeenTime = localStorage.getItem(LAST_SEEN_TIME_KEY);

      setLatestOrderId(latestOrder.id);

      if (!lastSeenId || !lastSeenTime) {
        localStorage.setItem(LAST_SEEN_ORDER_KEY, latestOrder.id);
        localStorage.setItem(LAST_SEEN_TIME_KEY, new Date(latestOrder.createdAt).getTime().toString());
        setHasUnreadOrders(false);
        setUnreadCount(0);
        return true;
      }

      const lastSeenTimestamp = parseInt(lastSeenTime, 10);

      const newUnseenOrders = data.orders.filter((order: Order) => {
        const orderTime = new Date(order.createdAt).getTime();
        return orderTime > lastSeenTimestamp && order.id !== lastSeenId;
      });

      if (newUnseenOrders.length > 0) {
        setHasUnreadOrders(true);
        setUnreadCount(newUnseenOrders.length);
      } else {
        setHasUnreadOrders(false);
        setUnreadCount(0);
      }
      return true;
    } catch (error) {
      console.warn("تعذر جلب الطلبات أثناء التحديث الدوري:", logSafe(error));
      return false;
    }
  }, [canViewOrders]);

  const markOrdersAsSeen = useCallback(() => {
    if (latestOrderId) {
      localStorage.setItem(LAST_SEEN_ORDER_KEY, latestOrderId);
    }
    localStorage.setItem(LAST_SEEN_TIME_KEY, Date.now().toString());
    setHasUnreadOrders(false);
    setUnreadCount(0);
  }, [latestOrderId]);

  // D2: polled only while the tab is visible, with backoff after failures
  useVisiblePolling(checkNewOrders, POLLING_INTERVAL_MS, { disabled: !canViewOrders });

  return (
    <OrdersNotificationContext.Provider
      value={{
        hasUnreadOrders,
        unreadCount,
        markOrdersAsSeen,
        refreshOrders: checkNewOrders,
      }}
    >
      {children}
    </OrdersNotificationContext.Provider>
  );
};

export const useOrdersNotification = () => {
  const context = useContext(OrdersNotificationContext);
  if (!context) {
    throw new Error("useOrdersNotification must be used within an OrdersNotificationProvider");
  }
  return context;
};

export default OrdersNotificationProvider;
