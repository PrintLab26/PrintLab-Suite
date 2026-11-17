import { Icon } from "../../shared/components/Icon";
import { useI18n } from "../../shared/i18n/I18nContext";

export function FoundationPage() {
  const { t } = useI18n();

  return (
    <section className="foundation-page" aria-labelledby="foundation-title">
      <div className="environment-note" role="note">
        <Icon name="info" />
        <span>{t("foundation.localOnly")}</span>
      </div>

      <div className="foundation-hero">
        <p className="eyebrow">{t("foundation.eyebrow")}</p>
        <h2 id="foundation-title">{t("foundation.title")}</h2>
        <p>{t("foundation.lead")}</p>
      </div>

      <div className="foundation-grid">
        <article className="foundation-card foundation-card--primary">
          <span className="card-icon" aria-hidden="true">
            <Icon name="check" />
          </span>
          <div>
            <h3>{t("foundation.shellTitle")}</h3>
            <p>{t("foundation.shellBody")}</p>
          </div>
        </article>

        <article className="foundation-card">
          <span className="card-icon" aria-hidden="true">
            <Icon name="shield" />
          </span>
          <div>
            <h3>{t("foundation.boundaryTitle")}</h3>
            <p>{t("foundation.boundaryBody")}</p>
          </div>
        </article>
      </div>

      <aside className="foundation-scope" aria-labelledby="scope-title">
        <div>
          <p className="eyebrow">{t("foundation.scopeEyebrow")}</p>
          <h3 id="scope-title">{t("foundation.scopeTitle")}</h3>
        </div>
        <p>{t("foundation.scopeBody")}</p>
      </aside>
    </section>
  );
}
