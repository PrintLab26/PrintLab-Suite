import { HashRouter } from "react-router-dom";
import { AppShell } from "./layout/AppShell";
import { AppRouter } from "./routing/AppRouter";
import { I18nProvider } from "../shared/i18n/I18nProvider";
import { ThemeProvider } from "../shared/theme/ThemeProvider";

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <HashRouter>
          <AppShell>
            <AppRouter />
          </AppShell>
        </HashRouter>
      </I18nProvider>
    </ThemeProvider>
  );
}
