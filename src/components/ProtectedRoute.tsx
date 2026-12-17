import React, { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { isAuthenticated, clearSession } from "../utils/auth";
import { useRole } from "../context/RoleContext";
import { signOut } from "../utils/signOut";
import { tr } from "../i18n/tr";

/** Ends the local session after this render (never during it), then goes to the login page. */
const SignOutAndGo: React.FC<{ to: string }> = ({ to }) => {
  useEffect(() => {
    clearSession();
  }, []);
  return <Navigate to={to} replace />;
};

const box =
  "min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center text-[#5A3E2B] dark:text-[#F3EDE7]";

/**
 * Route guard. The dashboard opens only once the server confirmed a staff session (Phase 4D,
 * SEC-A2): while the profile is unknown nothing privileged is rendered, and every failure fails
 * closed. 401 (session ended) goes to the login page; 403 / not staff shows "no access"; a
 * network or server error shows a retry, never the dashboard. The backend still decides every
 * request.
 */
export const ProtectedRoute: React.FC = () => {
  const loggedIn = isAuthenticated();
  const location = useLocation();
  const { hasAccessToPath, firstAccessiblePath, authStatus, isStaff, refreshCurrentUser } = useRole();

  if (!loggedIn) {
    return <Navigate to="/login" replace />;
  }

  // Wait for the server's answer before showing (or redirecting to) anything.
  if (authStatus === "loading") {
    return <div className={box} data-testid="session-checking" aria-busy="true" />;
  }

  if (authStatus === "unauthenticated") {
    // The token was refused and could not be refreshed: drop it (so /login does not bounce back).
    return <SignOutAndGo to="/login" />;
  }

  // A store customer's token must never open the dashboard.
  if (!isStaff) {
    return <SignOutAndGo to="/login?reason=not-admin" />;
  }

  if (authStatus === "forbidden" || authStatus === "error") {
    const forbidden = authStatus === "forbidden";
    return (
      <div className={box} role="alert" data-testid={forbidden ? "session-forbidden" : "session-error"}>
        <p className="font-bold">{tr(forbidden ? "sessionGuard.forbidden" : "sessionGuard.error")}</p>
        <div className="flex gap-2">
          {!forbidden && (
            <button type="button" className="btn-primary text-xs" onClick={() => void refreshCurrentUser()}>
              {tr("sessionGuard.retry")}
            </button>
          )}
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() => {
              void signOut().finally(() => window.location.assign("/login"));
            }}
          >
            {tr("sessionGuard.signOut")}
          </button>
        </div>
      </div>
    );
  }

  if (!hasAccessToPath(location.pathname)) {
    const fallback = firstAccessiblePath();
    if (fallback && fallback !== location.pathname) {
      return <Navigate to={fallback} replace />;
    }
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center text-[#5A3E2B] dark:text-[#F3EDE7]">
        <p className="font-bold">{tr("auto.ec854b2d")}</p>
      </div>
    );
  }

  return <Outlet />;
};

export default ProtectedRoute;
