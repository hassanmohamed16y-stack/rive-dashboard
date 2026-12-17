import React from "react";
import { Megaphone } from "lucide-react";
import type { StoreSettings } from "../api/settingsApi";
import { tr } from "../i18n/tr";

const PIXEL_RE = /^\d{10,20}$/;

/** Why the pixel number cannot be saved, or null when it is fine (empty = off). */
export function metaPixelProblem(s: StoreSettings): string | null {
  const id = (s.metaPixelId ?? "").trim();
  return id && !PIXEL_RE.test(id) ? tr("metaPixel.bad") : null;
}

interface Props {
  settings: StoreSettings;
  onChange: (next: StoreSettings) => void;
}

/** Meta Pixel ID for the storefront (ads measurement). */
export const MetaPixelSetting: React.FC<Props> = ({ settings, onChange }) => {
  const problem = metaPixelProblem(settings);
  return (
    <section className="space-y-2 pt-2" aria-labelledby="meta-pixel-title">
      <div className="flex items-start gap-2.5">
        <Megaphone className="w-4 h-4 mt-0.5 shrink-0 text-warm-gray" aria-hidden />
        <div className="min-w-0">
          <h3 id="meta-pixel-title" className="text-sm font-bold text-charcoal dark:text-slate-100">
            {tr("metaPixel.title")}
          </h3>
          <p className="text-[11px] text-warm-gray dark:text-slate-400 mt-0.5 leading-relaxed">
            {tr("metaPixel.hint")}
          </p>
        </div>
      </div>
      <input
        type="text"
        dir="ltr"
        inputMode="numeric"
        value={settings.metaPixelId ?? ""}
        onChange={(e) => onChange({ ...settings, metaPixelId: e.target.value.replace(/\D/g, "").slice(0, 20) })}
        placeholder="1234567890123456"
        aria-label={tr("metaPixel.label")}
        aria-invalid={Boolean(problem)}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-surface text-charcoal text-xs focus:outline-none focus:border-gold"
      />
      {problem && (
        <p role="alert" className="text-[11px] text-burgundy">
          {problem}
        </p>
      )}
    </section>
  );
};

export default MetaPixelSetting;
