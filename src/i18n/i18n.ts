import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import arTranslation from "./locales/ar.json";
import enTranslation from "./locales/en.json";

/**
 * تهيئة i18next للغتين العربية والإنجليزية
 */

const resources = {
  ar: { translation: arTranslation },
  en: { translation: enTranslation },
};

const updateDocumentDirection = (lang: string) => {
  const isRtl = lang.startsWith("ar");
  document.documentElement.dir = isRtl ? "rtl" : "ltr";
  document.documentElement.lang = lang;
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: "ar",
    supportedLngs: ["ar", "en"],
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
    },
    interpolation: {
      escapeValue: false,
    },
  });

updateDocumentDirection(i18n.language || "ar");

i18n.on("languageChanged", (lng) => {
  updateDocumentDirection(lng);
});

export default i18n;
