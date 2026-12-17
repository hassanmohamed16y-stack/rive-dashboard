import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { tr } from "../i18n/tr";
import {
  TWO_FACTOR_ENABLED_EVENT,
  TWO_FACTOR_SETUP_PATH,
  TWO_FACTOR_SETUP_REQUIRED_EVENT,
} from "../utils/twoFactorRequired";

/**
 * Shown when the server answered 403 "Two-factor authentication setup is required": "Enforce 2FA"
 * is on and this admin has not set it up yet. Other pages fail with that 403 until then, so the
 * notice says why and links to the setup card. It disappears when 2FA is enabled.
 * It never grants anything: the server keeps refusing until 2FA is set up.
 */
export const TwoFactorSetupNotice: React.FC = () => {
  const [required, setRequired] = useState(false);

  useEffect(() => {
    const on = () => setRequired(true);
    const off = () => setRequired(false);
    window.addEventListener(TWO_FACTOR_SETUP_REQUIRED_EVENT, on);
    window.addEventListener(TWO_FACTOR_ENABLED_EVENT, off);
    return () => {
      window.removeEventListener(TWO_FACTOR_SETUP_REQUIRED_EVENT, on);
      window.removeEventListener(TWO_FACTOR_ENABLED_EVENT, off);
    };
  }, []);

  if (!required) return null;
  return (
    <div
      role="alert"
      data-testid="two-factor-setup-notice"
      className="mb-4 flex flex-col gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-bold">{tr("twoFactorRequired.title")}</p>
          <p className="text-xs">{tr("twoFactorRequired.body")}</p>
        </div>
      </div>
      <Link to={TWO_FACTOR_SETUP_PATH} className="btn-primary shrink-0 text-center text-xs">
        {tr("twoFactorRequired.action")}
      </Link>
    </div>
  );
};

export default TwoFactorSetupNotice;
