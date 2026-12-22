import { useEffect, type MouseEvent, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Icon } from "../../shared/components/Icon";
import { useI18n } from "../../shared/i18n/I18nContext";
import { useTheme } from "../../shared/theme/ThemeContext";
import { syncOfflineQueue } from "../../features/inventory/offlineSync";
import { syncHermaQueue } from "../../features/inventory/hermaOfflineSync";
import { AccountMenu } from "../../features/access/AccountMenu";
import { AccountStatusProvider } from "../../features/access/AccountStatus";
import { useAccountStatus } from "../../features/access/accountStatusContext";

interface AppShellProps {
  children: ReactNode;
}

const routeTitles: Record<string, readonly [string, string]> = {
  "/sign-in": ["Sign in", "Log ind"],
  "/account/sessions": ["My sessions", "Mine sessioner"],
  "/access-management": ["Access management", "Adgangsstyring"],
  "/owner-security": ["Owner security", "Ejersikkerhed"],
  "/owner-emergency-recovery": ["Owner recovery", "Ejergendannelse"],
  "/calculators/labels": ["Label Calculator", "Etiketberegner"],
  "/calculators/labels/settings": ["Manage label presets", "Administrer etiketindstillinger"],
  "/dies": ["Die library", "Stansebibliotek"],
  "/dies/new": ["New die", "Ny stanse"],
  "/dies/profiles": ["Die machine profiles", "Maskinprofiler til stanser"],
  "/dies/designer": ["Die Cut Designer", "Die Cut Designer"],
  "/dies/drafts": ["My die drafts", "Mine stansekladder"],
  "/inventory/orders": ["Purchase orders", "Indkøbsordrer"],
  "/inventory/import": ["Import preview", "Importforhåndsvisning"],
  "/inventory/legacy-history": ["Legacy history archive", "Arkiv for historik"],
  "/inventory/history/export": ["Export movement history", "Eksportér lagerhistorik"],
  "/inventory/correction": ["Correct stock", "Korrigér lager"],
  "/inventory/count": ["Physical stock count", "Fysisk lageroptælling"],
  "/inventory/qr": ["Material QR labels", "QR-etiketter til materialer"],
  "/inventory/qr-cutover": ["QR cutover rehearsal", "QR-omlægningsøvelse"],
  "/inventory/scan": ["Scan material", "Scan materiale"],
  "/inventory/offline": ["Offline movements", "Offline lagerbevægelser"],
  "/inventory/herma-receive": ["HERMA Receive", "HERMA-modtagelse"],
  "/inventory/herma-receive/settings": ["HERMA barcode mappings", "HERMA-stregkodetilknytninger"],
  "/inventory/notification-recipients": ["Notification recipients", "Notifikationsmodtagere"],
  "/inventory/email-review": ["Email delivery review", "Gennemgang af e-maillevering"],
  "/technical-events": ["Technical events", "Tekniske hændelser"],
  "/technical-recipients": ["Technical alert recipients", "Modtagere af tekniske alarmer"],
};

function focusMainContent(event: MouseEvent<HTMLAnchorElement>) {
  // HashRouter owns the URL fragment. Preventing the anchor's default keeps
  // the current route stable while preserving the standard skip-link target.
  event.preventDefault();
  document.getElementById("main-content")?.focus();
}

/** Shown on every page once the database no longer authorizes this session (D-208). */
function SessionEndedNotice() {
  const { t } = useI18n();
  const { status } = useAccountStatus();
  if (status.kind !== "ended") return null;
  return (
    <div className="session-ended-notice" role="alert">
      <p>{t("account.sessionEnded")}</p>
      <Link to="/sign-in">{t("account.signInAgain")}</Link>
    </div>
  );
}

export function AppShell({ children }: AppShellProps) {
  const location = useLocation();
  return (
    <AccountStatusProvider pathname={location.pathname}>
      <ShellLayout>{children}</ShellLayout>
    </AccountStatusProvider>
  );
}

function ShellLayout({ children }: AppShellProps) {
  const { language, setLanguage, t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  useEffect(() => {
    const sync = () => {
      void syncOfflineQueue().catch(() => { /* Pending items stay available for retry. */ });
      void syncHermaQueue().catch(() => { /* HERMA drafts stay available for retry. */ });
    };
    sync(); window.addEventListener("online", sync);
    return () => { window.removeEventListener("online", sync); };
  }, []);

  // The designer has its own menu entry; the library entry covers the other
  // die pages, including a die opened in the designer (/dies/designer/:id).
  const libraryClass = (base: string) => ({ isActive }: { isActive: boolean }) =>
    [base, isActive && location.pathname !== "/dies/designer" ? "active" : ""].filter(Boolean).join(" ") || undefined;
  const themeLabel = theme === "dark" ? t("theme.light") : t("theme.dark");
  const explicitTitle = routeTitles[location.pathname];
  const pageTitle = explicitTitle ? explicitTitle[language === "da" ? 1 : 0] : location.pathname.startsWith("/dies/designer/")
    ? "Die Cut Designer"
    : location.pathname.startsWith("/inventory/history")
    ? t("history.title")
    : location.pathname.startsWith("/inventory/coatings/settings")
    ? t("coating.settings")
    : location.pathname.startsWith("/inventory/coatings")
      ? t("coating.title")
      : location.pathname.startsWith("/inventory/substrates/settings")
    ? t("inventory.settingsTitle")
    : location.pathname.startsWith("/inventory/substrates")
      ? t("inventory.title")
      : t("navigation.home");

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content" onClick={focusMainContent}>
        {t("a11y.skipToContent")}
      </a>

      <aside className="sidebar" aria-label={t("navigation.primary")}>
        <NavLink className="brand" to="/" aria-label={t("brand.homeLabel")}>
          <img src={`${import.meta.env.BASE_URL}brand/printlab-small-dark.svg`} alt="PrintLab Suite" />
        </NavLink>

        <nav className="primary-navigation" aria-label={t("navigation.primary")}>
          <NavLink className="navigation-item" to="/" end>
            <Icon name="home" />
            <span>{t("navigation.home")}</span>
          </NavLink>
          <NavLink className="navigation-item" to="/calculators/labels"><Icon name="calculator" /><span>{language === "da" ? "Etiketberegner" : "Label Calculator"}</span></NavLink>
          <NavLink className={libraryClass("navigation-item")} to="/dies"><Icon name="boxes" /><span>{language === "da" ? "Stansebibliotek" : "Die library"}</span></NavLink>
          <NavLink className="navigation-item" to="/dies/designer" end><Icon name="calculator" /><span>Die Cut Designer</span></NavLink>
          <NavLink className="navigation-item" to="/inventory/substrates">
            <Icon name="roll" />
            <span>{t("navigation.inventory")}</span>
          </NavLink>
          <NavLink className="navigation-item" to="/inventory/coatings"><Icon name="droplet" /><span>{t("coating.title")}</span></NavLink>
          <NavLink className="navigation-item" to="/inventory/orders"><Icon name="boxes" /><span>{language === "da" ? "Indkøbsordrer" : "Purchase orders"}</span></NavLink>
          <NavLink className="navigation-item" to="/inventory/import"><Icon name="shield" /><span>{language === "da" ? "Importforhåndsvisning" : "Import preview"}</span></NavLink>
          <NavLink className="navigation-item" to="/technical-recipients"><Icon name="alerts" /><span>{language === "da" ? "Tekniske alarmer" : "Technical alerts"}</span></NavLink>
          <NavLink className="navigation-item" to="/inventory/scan"><Icon name="scan" /><span>{language === "da" ? "Scan materiale" : "Scan material"}</span></NavLink>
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
            <img src={`${import.meta.env.BASE_URL}brand/printlab-app-icon.svg`} alt="" />
            <span>PrintLab Suite</span>
          </div>

          <div className="page-identity">
            <p>{t("brand.productName")}</p>
            <h1>{pageTitle}</h1>
          </div>

          <div className="topbar-controls">
            <AccountMenu />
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
          <SessionEndedNotice />
          {children}
        </main>
      </div>

      <nav className="mobile-navigation" aria-label={t("navigation.primary")}>
        <NavLink to="/" end>
          <Icon name="home" />
          <span>{t("navigation.home")}</span>
        </NavLink>
        <NavLink to="/calculators/labels"><Icon name="calculator" /><span>{language === "da" ? "Etiketberegner" : "Label Calculator"}</span></NavLink>
        <NavLink className={libraryClass("")} to="/dies"><Icon name="boxes" /><span>{language === "da" ? "Stansebibliotek" : "Die library"}</span></NavLink>
        <NavLink to="/dies/designer" end><Icon name="calculator" /><span>Die Cut Designer</span></NavLink>
        <NavLink to="/inventory/substrates">
          <Icon name="boxes" />
          <span>{t("navigation.inventory")}</span>
        </NavLink>
        <NavLink to="/inventory/coatings"><Icon name="droplet" /><span>{t("coating.title")}</span></NavLink>
        <NavLink to="/inventory/orders"><Icon name="boxes" /><span>{language === "da" ? "Indkøbsordrer" : "Purchase orders"}</span></NavLink>
        <NavLink to="/technical-recipients"><Icon name="alerts" /><span>{language === "da" ? "Tekniske alarmer" : "Technical alerts"}</span></NavLink>
        <NavLink to="/inventory/import"><Icon name="shield" /><span>{language === "da" ? "Importforhåndsvisning" : "Import preview"}</span></NavLink>
        <NavLink to="/inventory/scan"><Icon name="scan" /><span>Scan</span></NavLink>
      </nav>
    </div>
  );
}
