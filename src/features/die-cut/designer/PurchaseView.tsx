import {
  exportPurchaseCsv,
  formatDanishPurchaseText,
  formatPurchaseText,
  purchaseCertificateFields,
  type DiePurchaseSpecification,
  type DieSpecification,
  type PurchaseExportPolicy,
} from "../../../domain/die-cut/engine";
import { downloadText } from "./download";
import type { DesignerText } from "./designerText";

const daOne = new Intl.NumberFormat("da-DK", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const daUpToOne = new Intl.NumberFormat("da-DK", { maximumFractionDigits: 1 });

// Ported from legacy PurchaseView (DigitalDieDesigner.tsx lines 394-419).
// Export enablement, document labels, copy/CSV/JSON/print payloads and the
// Danish supplier text are unchanged and stay client-side (nothing is sent).
export function PurchaseView({ active, purchase, policy, onExport, text }: {
  active: DieSpecification; purchase: DiePurchaseSpecification; policy: PurchaseExportPolicy; onExport?: () => void; text: DesignerText;
}) {
  const plainText = formatPurchaseText(purchase);
  const danishText = formatDanishPurchaseText(purchase);
  const fields = purchaseCertificateFields(purchase);
  const json = JSON.stringify({ documentStatus: policy.documentLabel, ...fields }, null, 2);
  const mm = (value: number | null) => value === null ? "—" : `${value.toFixed(1)} mm`;
  const rows: Array<[string, string]> = [
    [text.rowCircumference, mm(fields.circumferenceMm)],
    [text.rowTeeth, fields.cylinderTeethModule?.toString() ?? "—"],
    [text.rowPlateRepeat, mm(fields.plateRepeatMm)],
    [text.rowLabelsAcross, fields.labelsAcross.toString()],
    [text.rowLabelsAround, fields.labelsAround.toString()],
    [text.rowLabelWidth, mm(fields.labelWidthMm)],
    [text.rowLabelLength, mm(fields.labelLengthMm)],
    [text.rowLabelDiameter, mm(fields.labelDiameterMm)],
    [text.rowGapAcross, mm(fields.gapAcrossMm)],
    [text.rowGapMachine, mm(fields.gapMachineDirectionMm)],
    [text.rowRadius, mm(fields.radiusMm)],
  ];
  const reasons = policy.reasons.join("; ");
  const blockedTitle = policy.blocked ? text.blockedTitle(reasons) : undefined;
  const treatment = purchase.cuttingTool.extraTreatment?.trim();
  return <section className="dd-page dd-purchase-page">
    <div className="dd-page-title">
      <div><span className="dd-eyebrow">{text.purchaseEyebrow}</span><h2>{text.purchaseTitle}</h2><p>{text.purchaseLead}</p></div>
      <div className="dd-button-row">
        <button type="button" className="dd-secondary" disabled={!policy.copy} title={blockedTitle} onClick={() => { void navigator.clipboard.writeText(plainText); }}>{text.copySpec}</button>
        <button type="button" className="dd-secondary" disabled={!policy.draftCsv} title={blockedTitle} onClick={() => { onExport?.(); downloadText(`${active.id}-purchase.csv`, exportPurchaseCsv(purchase), "text/csv"); }}>{policy.draft ? text.exportDraftCsv : text.exportCsv}</button>
        <button type="button" className="dd-secondary" disabled={!policy.draftJson} title={blockedTitle} onClick={() => { onExport?.(); downloadText(`${active.id}-purchase.json`, json); }}>{policy.draft ? text.exportDraftJson : text.exportJson}</button>
        <button type="button" className="dd-primary" disabled={!policy.print} title={blockedTitle} onClick={() => { window.print(); }}>{text.printSpec}</button>
      </div>
    </div>
    <div className={`dd-purchase-guard ${policy.blocked ? "blocked" : policy.draft ? "warning" : "ready"}`} role={policy.blocked ? "alert" : "status"}>
      <strong>{policy.documentLabel}</strong>
      <span>{policy.blocked ? text.guardBlocked(reasons) : policy.draft ? text.guardDraft : text.guardReady}</span>
    </div>
    <article className="dd-sheet">
      <div className="dd-sheet-header"><div><small>{policy.documentLabel}</small><h3>{text.sheetTitle}</h3></div></div>
      <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </article>
    <article className="dd-sheet dd-generated-text">
      <div className="dd-generated-text-head">
        <div><small>GENERERET SPECIFIKATIONSTEKST</small><h3>{policy.documentLabel}</h3></div>
        <button type="button" className="dd-secondary" disabled={!policy.copy} title={blockedTitle} onClick={() => { void navigator.clipboard.writeText(danishText); }}>Kopiér tekst</button>
      </div>
      <div className="dd-danish-text">
        <strong>Størrelse:</strong>
        <strong>Etiketbredde: {daOne.format(fields.labelWidthMm)} mm</strong>
        <strong>Etiketlængde: {daOne.format(fields.labelLengthMm)} mm</strong>
        <br />
        <p>
          <strong>Antal tværs:</strong> {fields.labelsAcross}<br />
          <strong>Antal rundt:</strong> {fields.labelsAround}<br />
          <strong>Afstand tværs:</strong> {daUpToOne.format(fields.gapAcrossMm)} mm<br />
          <strong>Afstand rundt:</strong> {fields.gapMachineDirectionMm === null ? "—" : `${daUpToOne.format(fields.gapMachineDirectionMm)} mm`}<br />
          <strong>Hjørneradius:</strong> {fields.radiusMm === null ? "—" : `${daUpToOne.format(fields.radiusMm)} mm`}<br />
          <strong>Mark:</strong> {purchase.job.mark?.trim() || "—"}<br />
          {treatment?.toLowerCase() === "laser" ? "Med laser hærdning" : <><strong>Behandling:</strong> {treatment || "—"}</>}<br />
          <strong>Medie:</strong> {purchase.material.faceMaterial?.trim() || "—"}
        </p>
      </div>
    </article>
  </section>;
}
