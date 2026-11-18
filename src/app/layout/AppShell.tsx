import type { MouseEvent, ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { Icon } from "../../shared/components/Icon";
import { useI18n } from "../../shared/i18n/I18nContext";
import { useTheme } from "../../shared/theme/ThemeContext";

interface AppShellProps {
  children: ReactNode;
}

function focusMainContent(event: MouseEvent<HTMLAnchorElement>) {
  // HashRouter owns the URL fragment. Preventing the anchor's default keeps
  // the current route stable while preserving the standard skip-link target.
  event.preventDefault();
  document.getElementById("main-content")?.focus();
}

export function AppShell({ children }: AppShellProps) {
  const { language, setLanguage, t } = useI18n();
  const { theme, toggleTheme } = useTheme();

  const themeLabel = theme === "dark" ? t("theme.light") : t("theme.dark");

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content" onClick={focusMainContent}>
        {t("a11y.skipToContent")}
      </a>

      <aside className="sidebar" aria-label={t("navigation.primary")}>
        <NavLink className="brand" to="/" aria-label={t("brand.homeLabel")}>
          <img src="/brand/printlab-small-dark.svg" alt="PrintLab Suite" />
        </NavLink>

        <nav className="primary-navigation" aria-label={t("navigation.primary")}>
          <NavLink className="navigation-item" to="/" end>
            <Icon name="home" />
            <span>{t("navigation.home")}</span>
          </NavLink>
          <NavLink className="navigation-item" to="/sign-in">
            <Icon name="shield" />
            <span>{t("navigation.signIn")}</span>
          </NavLink>
        </nav>

        <div className="sidebar-promise" aria-label={t("brand.promiseLabel")}>
          <strong>{t("brand.calculate")}</strong>
          <strong>{t("brand.prepare")}</strong>
          <strong>{t("brand.produce")}</strong>
        </div>
      </aside>

      <div className="application-area">
        <header className="topbar">
          <div className="mobile-brand" aria-hidden="true">
            <img src="/brand/printlab-app-icon.svg" alt="" />
            <span>PrintLab Suite</span>
          </div>

          <div className="page-identity">
            <p>{t("brand.productName")}</p>
            <h1>{t("navigation.home")}</h1>
          </div>

          <div className="topbar-controls">
            <button
              className="icon-button"
              type="button"
              onClick={toggleTheme}
              aria-label={themeLabel}
              title={themeLabel}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} />
            </button>

            <div className="language-switcher" role="group" aria-label={t("language.label")}>
              <button
                type="button"
                aria-pressed={language === "en"}
                onClick={() => {
                  setLanguage("en");
                }}
              >
                EN
              </button>
              <button
                type="button"
                aria-pressed={language === "da"}
                onClick={() => {
                  setLanguage("da");
                }}
              >
                DA
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      <nav className="mobile-navigation" aria-label={t("navigation.primary")}>
        <NavLink to="/" end>
          <Icon name="home" />
          <span>{t("navigation.home")}</span>
        </NavLink>
        <NavLink to="/sign-in">
          <Icon name="shield" />
          <span>{t("navigation.signIn")}</span>
        </NavLink>
      </nav>
    </div>
  );
}
