import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import { Link } from "react-router-dom";
import "./library.css";
import type { ActiveProfile, DieLibraryProvider } from "../infrastructure/supabaseDieAdapter";
import { createDefaultDieProvider, errorMessage } from "./libraryProvider";
import { blankCylinder, blankForm, formFromProfile, payloadFromForm, reviewKeys, type CylinderForm, type ProfileForm } from "./profileForm";
import { useLibraryText } from "./libraryText";

// Protected machine-profile entry (dies.settings_manage + MFA, D-185). Profiles
// are entered manually; each save publishes an immutable new version.
export default function DieProfilesPage({ provider: given }: { provider?: DieLibraryProvider | null }) {
  const text = useLibraryText();
  const [provider] = useState(() => given === undefined ? createDefaultDieProvider() : given);
  const [profiles, setProfiles] = useState<ActiveProfile[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(() => !provider);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!provider) return;
    try { setProfiles(await provider.listProfiles()); } catch { setLoadFailed(true); }
  }, [provider]);
  useEffect(() => { void load(); }, [load]);

  const patch = (change: Partial<ProfileForm>) => { setForm((current) => current ? { ...current, ...change } : current); };
  const patchCylinder = (index: number, change: Partial<CylinderForm>) => {
    setForm((current) => current ? { ...current, cylinders: current.cylinders.map((cylinder, at) => at === index ? { ...cylinder, ...change } : cylinder) } : current);
  };

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!provider || !form) return;
    const payload = payloadFromForm(form);
    if (!payload) { setMessage(text.profileFormInvalid); return; }
    if (!form.reason.trim()) { setMessage(text.reasonRequired); return; }
    setBusy(true); setMessage("");
    try {
      await provider.publishProfile({ profileId: form.profileId, kind: form.kind, expectedVersionNo: form.expectedVersionNo, payload, reason: form.reason.trim() });
      setForm(null);
      await load();
    } catch (error) { setMessage(errorMessage(text, error)); } finally { setBusy(false); }
  }

  if (loadFailed) return <section className="die-library"><p role="alert">{text.loadFailed}</p></section>;
  if (!profiles) return <section className="die-library"><p role="status">{text.loading}</p></section>;

  const input = (label: string, value: string, onChange: (value: string) => void, mode: "decimal" | "numeric" | "text" = "decimal", required = true) =>
    <label className="dl-field"><span>{label}</span><input required={required} inputMode={mode} value={value} onChange={(event) => { onChange(event.target.value); }} /></label>;

  return <section className="die-library">
    <p><Link to="/dies">{text.backToLibrary}</Link></p>
    <div className="dl-heading">
      <p>{text.profilesLead}</p>
      <div className="dl-links">
        <button type="button" className="dl-button" onClick={() => { setForm(blankForm("press")); setMessage(""); }}>{text.addPress}</button>
        <button type="button" className="dl-button" onClick={() => { setForm(blankForm("finisher")); setMessage(""); }}>{text.addFinisher}</button>
      </div>
    </div>
    {profiles.length === 0 && <p>{text.noProfilesYet}</p>}
    {profiles.length > 0 && <ul className="dl-list">
      {profiles.map((profile) => <li key={profile.profileId} className="dl-card"><div className="dl-card-main">
        <div><h2>{profile.payload.name}</h2><p className="dl-meta"><span>{profile.kind === "press" ? text.press : text.finisher}</span><span>{profile.payload.manufacturer} {profile.payload.model}</span><span>{text.version} {profile.versionNo}</span></p></div>
        <div className="dl-card-actions"><button type="button" className="dl-button" onClick={() => { setForm(formFromProfile(profile)); setMessage(""); }}>{text.edit}</button></div>
      </div></li>)}
    </ul>}

    {form && <form className="dl-panel dl-form" onSubmit={(event) => { void submit(event); }} noValidate>
      <h2>{form.kind === "press" ? text.press : text.finisher}{form.expectedVersionNo !== null ? ` · ${text.version} ${String(form.expectedVersionNo)}` : ""}</h2>
      <div className="dl-grid">
        {input(text.name, form.name, (value) => { patch({ name: value }); }, "text")}
        {input(text.manufacturer, form.manufacturer, (value) => { patch({ manufacturer: value }); }, "text")}
        {input(text.model, form.model, (value) => { patch({ model: value }); }, "text")}
        {form.kind === "press" && <>
          {input(text.maxPrintableWidthMm, form.maxPrintableWidthMm, (value) => { patch({ maxPrintableWidthMm: value }); })}
          {input(text.maxPrintRepeatMm, form.maxPrintRepeatMm, (value) => { patch({ maxPrintRepeatMm: value }); })}
          <label className="dl-check"><input type="checkbox" checked={form.locallyVerified} onChange={(event) => { patch({ locallyVerified: event.target.checked }); }} /> {text.locallyVerified}</label>
        </>}
        {form.kind === "finisher" && <>
          {input(text.maxWebWidthMm, form.maxWebWidthMm, (value) => { patch({ maxWebWidthMm: value }); })}
          {input(text.minWebWidthMm, form.minWebWidthMm, (value) => { patch({ minWebWidthMm: value }); }, "decimal", false)}
          {input(text.maxSemiRotaryRepeatMm, form.maxSemiRotaryRepeatMm, (value) => { patch({ maxSemiRotaryRepeatMm: value }); })}
        </>}
      </div>
      {form.kind === "finisher" && <>
        <fieldset className="dl-fieldset"><legend>{text.reviewChecks}</legend>
          {reviewKeys.map((key) => <label key={key} className="dl-check"><input type="checkbox" checked={form.review[key]} onChange={(event) => { patch({ review: { ...form.review, [key]: event.target.checked } }); }} /> {text[key]}</label>)}
        </fieldset>
        <fieldset className="dl-fieldset"><legend>{text.cylinders}</legend>
          {form.cylinders.map((cylinder, index) => <div key={cylinder.id} className="dl-cylinder">
            <div className="dl-grid">
              {input(text.name, cylinder.name, (value) => { patchCylinder(index, { name: value }); }, "text")}
              {input(text.teeth, cylinder.teeth, (value) => { patchCylinder(index, { teeth: value }); }, "numeric")}
              {input(text.certifiedCircumferenceMm, cylinder.certifiedCircumferenceMm, (value) => { patchCylinder(index, { certifiedCircumferenceMm: value }); })}
              {input(text.recommendedMinPlateLengthMm, cylinder.recommendedMinPlateLengthMm, (value) => { patchCylinder(index, { recommendedMinPlateLengthMm: value }); })}
              {input(text.recommendedMaxPlateLengthMm, cylinder.recommendedMaxPlateLengthMm, (value) => { patchCylinder(index, { recommendedMaxPlateLengthMm: value }); })}
              {input(text.machineSoftwareMaxPlateLengthMm, cylinder.machineSoftwareMaxPlateLengthMm, (value) => { patchCylinder(index, { machineSoftwareMaxPlateLengthMm: value }); })}
              {input(text.source, cylinder.source, (value) => { patchCylinder(index, { source: value }); }, "text", false)}
              {input(text.notes, cylinder.notes, (value) => { patchCylinder(index, { notes: value }); }, "text", false)}
              <label className="dl-check"><input type="checkbox" checked={cylinder.certified} onChange={(event) => { patchCylinder(index, { certified: event.target.checked }); }} /> {text.certified}</label>
            </div>
            {form.cylinders.length > 1 && <button type="button" className="dl-button" onClick={() => { patch({ cylinders: form.cylinders.filter((_, at) => at !== index) }); }}>{text.removeCylinder}</button>}
          </div>)}
          <button type="button" className="dl-button" onClick={() => { patch({ cylinders: [...form.cylinders, blankCylinder()] }); }}>{text.addCylinder}</button>
        </fieldset>
      </>}
      <div className="dl-grid">
        {input(text.notes, form.notes, (value) => { patch({ notes: value }); }, "text", false)}
        {input(text.reason, form.reason, (value) => { patch({ reason: value }); }, "text")}
      </div>
      {message && <p role="alert" className="dl-error">{message}</p>}
      <div className="dl-card-actions">
        <button type="submit" className="dl-button dl-primary" disabled={busy}>{busy ? text.publishing : text.publish}</button>
        <button type="button" className="dl-button" disabled={busy} onClick={() => { setForm(null); setMessage(""); }}>{text.cancel}</button>
      </div>
    </form>}
  </section>;
}
