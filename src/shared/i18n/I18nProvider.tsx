import { useEffect, useMemo, useState, type ReactNode } from "react";
import { danishCatalog, englishCatalog } from "./catalog";
import { I18nContext, type I18nContextValue, type Language } from "./I18nContext";

const STORAGE_KEY = "printlab-suite-language";
function getInitialLanguage(): Language {
  const storedLanguage = window.localStorage.getItem(STORAGE_KEY);
  return storedLanguage === "da" ? "da" : "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    window.localStorage.setItem(STORAGE_KEY, language);
  }, [language]);

  const value = useMemo<I18nContextValue>(() => {
    const catalog = language === "da" ? danishCatalog : englishCatalog;
    return { language, setLanguage, t: (key) => catalog[key] };
  }, [language]);

  return <I18nContext value={value}>{children}</I18nContext>;
}
