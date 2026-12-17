import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Type } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { getFontSize, setFontSize, type FontSize } from "../utils/fontSize";

const SIZES: FontSize[] = ["small", "normal", "large"];

/** Text size and dark mode for this device. */
export const AppearanceSetting: React.FC = () => {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const [size, setSize] = useState<FontSize>(() => getFontSize());

  const choose = (s: FontSize) => {
    setSize(s);
    setFontSize(s);
  };

  const btn = (active: boolean) =>
    `text-xs px-3 py-1.5 rounded-full border ${active ? "bg-charcoal text-white border-charcoal" : "border-slate-200 text-warm-gray"}`;

  return (
    <section
      className="bg-surface dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3"
      aria-labelledby="look-title"
    >
      <h2
        id="look-title"
        className="font-heading text-base font-bold text-charcoal dark:text-white flex items-center gap-2"
      >
        <Type className="w-5 h-5 text-gold" /> {t("appReports.lookTitle")}
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-warm-gray">{t("appReports.fontSize")}</span>
        {SIZES.map((s) => (
          <button key={s} type="button" aria-pressed={size === s} className={btn(size === s)} onClick={() => choose(s)}>
            {t(`appReports.size_${s}`)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-warm-gray">{t("appReports.theme")}</span>
        <button
          type="button"
          aria-pressed={theme === "light"}
          className={btn(theme === "light")}
          onClick={() => setTheme("light")}
        >
          {t("appReports.light")}
        </button>
        <button
          type="button"
          aria-pressed={theme === "dark"}
          className={btn(theme === "dark")}
          onClick={() => setTheme("dark")}
        >
          {t("appReports.dark")}
        </button>
      </div>
    </section>
  );
};

export default AppearanceSetting;
