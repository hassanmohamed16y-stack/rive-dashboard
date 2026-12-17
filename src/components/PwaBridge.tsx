import { useEffect } from "react";
import { isInternalPath } from "../utils/urlUtils";
import { useNavigate } from "react-router-dom";
import { useOrdersNotification } from "../context/OrdersNotificationContext";
import { onServiceWorkerMessage, setAppBadge } from "../pwa/serviceWorker";

/**
 * Connects the service worker to the open app:
 * - a tapped notification opens its page inside the running app;
 * - a push that arrives while the app is open refreshes the new-orders counter;
 * - the app icon badge follows the unread orders count.
 */
export const PwaBridge: React.FC = () => {
  const navigate = useNavigate();
  const { refreshOrders, unreadCount } = useOrdersNotification();

  useEffect(
    () =>
      onServiceWorkerMessage((message) => {
        if (message.type === "rive-navigate" && typeof message.url === "string" && isInternalPath(message.url)) {
          navigate(message.url);
        } else if (message.type === "rive-push") {
          void refreshOrders();
        }
      }),
    [navigate, refreshOrders],
  );

  useEffect(() => {
    setAppBadge(unreadCount);
  }, [unreadCount]);

  return null;
};

export default PwaBridge;
