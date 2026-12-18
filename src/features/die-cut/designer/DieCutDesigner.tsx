import { useEffect, useMemo, useState } from "react";
import {
  calculateLayout,
  exportPurchaseCsv,
  FIXED_CUTTING_PLATE_MARGIN_MM,
  formatDanishPurchaseText,
  formatMm,
  generatePurchaseSpecification,
  getPurchaseExportPolicy,
  purchaseCertificateFields,
  type DieCutTabCallbacks,
  type DieCutTabInput,
  type DieSpecification,
  type SavedState,
  type VerificationState,
} from "../../../domain/die-cut/engine";
import { effectiveDieForMode, effectiveFinisherForMode, type CalculatorMode } from "./designerModel";
import { useDesignerText } from "./designerText";
import { Metric, NumberField, OptionalNumberField, Section, SelectField } from "./fields";
import { PurchaseView } from "./PurchaseView";
import { TechnicalVisualizer, type Layers } from "./TechnicalVisualizer";

type Tab = "calculator" | "purchase";

const layerKeys = ["machine", "plate", "margins", "labels", "measurements"] as const;

// Same precedence as legacy applyTabInput (DigitalDieDesigner.tsx lines 156-167).
function applyTabInput(base: SavedState, input: DieCutTabInput): SavedState {
  if (input.initialState) return structuredClone(input.initialState);
  const next = structuredClone(base);
  if (input.pressProfiles && input.pressProfiles.length > 0) next.pressProfiles = structuredClone(input.pressProfiles);
  if (input.finisherProfiles && input.finisherProfiles.length > 0) next.finisherProfiles = structuredClone(input.finisherProfiles);
  if (input.initialDie) {
    next.dieSpecifications = [structuredClone(input.initialDie)];
    next.activeDieId = input.initialDie.id;
  }
  return next;
}

function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The die designer needs a ${what}.`);
  return value;
}

export interface DieCutDesignerProps {
  /** Base state supplied by the Suite adapter; replaces the legacy localStorage hydration. */
  base: SavedState;
  input?: DieCutTabInput;
  callbacks?: DieCutTabCallbacks;
  /**
   * Suite server save (slice 3). When given, Save awaits it: a returned message
   * keeps the changes unsaved and shows the message; null means stored.
   */
  persist?: (state: SavedState) => Promise<string | null>;
  /**
   * Personal draft save (slice 6, D-183). Shown as a secondary action; a
   * returned message is shown as an error, null shows the given message.
   */
  draftAction?: { label: string; savedMessage: string; run: (state: SavedState) => Promise<string | null> };
  /** Replaces the development-preview notice when the designer is server-backed. */
  notice?: string;
  savedMessage?: string;
  /**
   * Suite workflow label for the primary button (D-205), shown instead of the
   * save-state wording; null hides the primary button for a view-only designer.
   */
  primaryLabel?: string | null;
}

// Suite port of the legacy DigitalDieDesigner calculator and purchase views
// (PrintLab-App 3d4ca9bf). Calculation, Simple/Advanced derivation, readiness,
// export enablement and field behavior are unchanged. Suite differences
// (architecture §2): persistence goes through the adapter callbacks instead of
// localStorage, so the hydration/recovery screens are not used; the Library and
// Machines tabs are replaced by later server-backed slices; text is bilingual.
export function DieCutDesigner({ base, input, callbacks, persist, notice, savedMessage, draftAction, primaryLabel }: DieCutDesignerProps) {
  const text = useDesignerText();
  const [state, setState] = useState<SavedState>(() => applyTabInput(base, input ?? {}));
  const [tab, setTab] = useState<Tab>("calculator");
  const [calculatorMode, setCalculatorMode] = useState<CalculatorMode>("simple");
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [layers, setLayers] = useState<Layers>({ machine: true, plate: true, margins: true, labels: true, measurements: true });

  useEffect(() => { const guard = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); }; window.addEventListener("beforeunload", guard); return () => { window.removeEventListener("beforeunload", guard); }; }, [dirty]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => { setToast(""); }, 2600); return () => { window.clearTimeout(timer); }; }, [toast]);

  // Same lookup order as legacy; the adapter's base state replaces the legacy seed fallbacks.
  const active = required(state.dieSpecifications.find((die) => die.id === state.activeDieId) ?? state.dieSpecifications[0] ?? base.dieSpecifications[0], "die specification");
  const press = required(state.pressProfiles.find((item) => item.id === active.pressProfileId) ?? state.pressProfiles[0] ?? base.pressProfiles[0], "press profile");
  const finisher = required(state.finisherProfiles.find((item) => item.id === active.finisherProfileId) ?? state.finisherProfiles[0] ?? base.finisherProfiles[0], "finisher profile");
  const effectiveDie = useMemo(() => effectiveDieForMode(active, calculatorMode), [active, calculatorMode]);
  const effectiveFinisher = useMemo(() => effectiveFinisherForMode(finisher, calculatorMode), [finisher, calculatorMode]);
  const cylinder = effectiveFinisher.cylinders.find((item) => item.id === effectiveDie.cylinderProfileId);
  const calc = useMemo(() => calculateLayout(effectiveDie, press, effectiveFinisher), [effectiveDie, press, effectiveFinisher]);
  const purchase = useMemo(() => generatePurchaseSpecification(effectiveDie, calc, press, effectiveFinisher, cylinder), [effectiveDie, calc, press, effectiveFinisher, cylinder]);
  const purchaseCsvPayload = useMemo(() => exportPurchaseCsv(purchase), [purchase]);
  const purchaseJsonPayload = useMemo(() => JSON.stringify({ documentStatus: getPurchaseExportPolicy(purchase).documentLabel, ...purchaseCertificateFields(purchase) }, null, 2), [purchase]);
  const previewWebWidthMm = active.webWidthMm ?? finisher.maxWebWidthMm;
  const purchasePolicy = useMemo(() => getPurchaseExportPolicy(purchase), [purchase]);
  const incompleteRequiredCount = purchase.checklist.filter((entry) => entry.required && !entry.complete).length;
  const updateDie = (producer: (die: DieSpecification) => DieSpecification) => { setState((current) => ({ ...current, dieSpecifications: current.dieSpecifications.map((die) => die.id === current.activeDieId ? producer({ ...die, updatedAt: new Date().toISOString() }) : die) })); setDirty(true); };
  const patchLabel = (patch: Partial<DieSpecification["label"]>) => { updateDie((die) => ({ ...die, label: { ...die.label, ...patch } })); };
  const patchLayout = (patch: Partial<DieSpecification["layout"]>) => { updateDie((die) => ({ ...die, layout: { ...die.layout, ...patch } })); };
  const patchCertificate = (patch: Partial<DieSpecification["certificate"]>) => { updateDie((die) => ({ ...die, certificate: { ...die.certificate, ...patch } })); };
  const onChange = callbacks?.onChange;
  useEffect(() => {
    onChange?.({
      activeDie: effectiveDie,
      calculation: calc,
      purchaseSpecification: purchase,
      plainTextSupplierCopy: formatDanishPurchaseText(purchase),
      dirty,
      blocked: purchasePolicy.blocked,
    });
  }, [onChange, effectiveDie, calc, purchase, dirty, purchasePolicy.blocked]);

  const save = async () => {
    if (persist) {
      setSaving(true); setSaveError("");
      const failure = await persist(state).catch(() => text.saveFailed);
      setSaving(false);
      if (failure) { setSaveError(failure); return; }
    }
    callbacks?.onSave?.(state);
    callbacks?.onExport?.({ state, purchaseJson: purchaseJsonPayload, purchaseCsv: purchaseCsvPayload });
    setDirty(false);
    setToast(savedMessage ?? text.savedToast);
  };

  const saveDraft = async () => {
    if (!draftAction) return;
    setSaving(true); setSaveError("");
    const failure = await draftAction.run(state).catch(() => text.saveFailed);
    setSaving(false);
    if (failure) { setSaveError(failure); return; }
    setToast(draftAction.savedMessage);
  };

  const purchaseBlocked = purchasePolicy.blocked;
  const verification = (value: string) => value as VerificationState;
  const fixedMargin = FIXED_CUTTING_PLATE_MARGIN_MM.toFixed(1);

  return <div className="die-designer">
    <p className="dd-preview-notice" role="note">{notice ?? text.previewNotice}</p>
    {saveError && <p className="dd-save-error" role="alert">{saveError}</p>}
    <header className="dd-toolbar">
      <nav aria-label={text.mainNavigation}>
        {(["calculator", "purchase"] as Tab[]).map((item) => <button type="button" key={item} className={tab === item ? "active" : ""} aria-pressed={tab === item} onClick={() => { setTab(item); }}>{item === "purchase" ? text.tabPurchase : text.tabCalculator}</button>)}
      </nav>
      <div className="dd-header-actions">
        <button type="button" className="dd-secondary" disabled={tab === "purchase" && purchaseBlocked} title={tab === "purchase" && purchaseBlocked ? text.printBlocked : undefined} onClick={() => { window.print(); }}>{text.printSummary}</button>
        {draftAction && <button type="button" className="dd-secondary" disabled={saving} onClick={() => { void saveDraft(); }}>{draftAction.label}</button>}
        {primaryLabel !== null && <button type="button" className="dd-primary" disabled={saving} onClick={() => { void save(); }}>{saving ? text.saving : primaryLabel ?? (dirty ? text.saveChanges : text.saved)}</button>}
      </div>
    </header>

    {tab === "calculator" && <div className="dd-workspace">
      <aside className="dd-panel dd-config" aria-label={text.configuration}>
        <div className="dd-mode-bar"><span>{text.mode}</span><div className="dd-segmented"><button type="button" className={calculatorMode === "simple" ? "active" : ""} aria-pressed={calculatorMode === "simple"} onClick={() => { setCalculatorMode("simple"); }}>{text.simple}</button><button type="button" className={calculatorMode === "advanced" ? "active" : ""} aria-pressed={calculatorMode === "advanced"} onClick={() => { setCalculatorMode("advanced"); }}>{text.advanced}</button></div></div>
        <Section title={text.machineSelection} note={text.defaults} open>
          <SelectField label={text.press} value={active.pressProfileId} onChange={(value) => { updateDie((die) => ({ ...die, pressProfileId: value })); }}>{state.pressProfiles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField>
          <SelectField label={text.finisher} value={active.finisherProfileId} onChange={(value) => { updateDie((die) => ({ ...die, finisherProfileId: value })); }}>{state.finisherProfiles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField>
        </Section>
        <Section title={text.semiRotaryCylinder} note={cylinder?.certified ? text.digitalMode : text.verify} open>
          <SelectField label={text.magneticCylinder} value={active.cylinderProfileId ?? ""} onChange={(value) => { updateDie((die) => ({ ...die, cylinderProfileId: value, dieCutMode: "semiRotary" })); }}><option value="">{text.selectCylinder}</option>{finisher.cylinders.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.certifiedCircumferenceMm} mm</option>)}</SelectField>
          <div className="dd-card"><span>{cylinder?.teeth ?? "—"} {text.teeth}</span><strong>{cylinder?.certifiedCircumferenceMm.toFixed(1) ?? "—"} mm</strong><small>{text.certifiedCircumferenceRange} {cylinder ? `${cylinder.recommendedMinPlateLengthMm.toFixed(1)}–${cylinder.recommendedMaxPlateLengthMm.toFixed(1)} mm` : text.notConfigured}</small></div>
        </Section>
        <Section title={text.labelGeometry} note={`${String(active.label.widthMm)} × ${String(active.label.lengthMm)} mm`} open>
          <SelectField label={text.shape} value={active.label.shape} onChange={(value) => { const shape = value as DieSpecification["label"]["shape"]; patchLabel({ shape, lengthMm: shape === "circle" ? active.label.widthMm : active.label.lengthMm, cornerRadiusMm: shape === "circle" ? active.label.widthMm / 2 : shape === "roundedRectangle" ? active.label.cornerRadiusMm : 0 }); }}><option value="rectangle">{text.rectangle}</option><option value="roundedRectangle">{text.roundedRectangle}</option><option value="circle">{text.circle}</option><option value="ellipse">{text.ellipse}</option></SelectField>
          {active.label.shape === "circle"
            ? <NumberField label={text.diameter} value={active.label.widthMm} min={0} onChange={(value) => { patchLabel({ widthMm: value, lengthMm: value, cornerRadiusMm: value / 2 }); }} />
            : <div className="dd-field-grid"><NumberField label={text.widthAcross} value={active.label.widthMm} min={0} onChange={(value) => { patchLabel({ widthMm: value }); }} /><NumberField label={text.lengthAround} value={active.label.lengthMm} min={0} onChange={(value) => { patchLabel({ lengthMm: value }); }} /></div>}
          <div className="dd-field-grid">
            {active.label.shape === "roundedRectangle"
              ? <NumberField label={text.cornerRadius} value={active.label.cornerRadiusMm} min={0} onChange={(value) => { patchLabel({ cornerRadiusMm: value }); }} />
              : <div className="dd-derived-field"><span>{active.label.shape === "circle" ? text.radius : text.cornerRadius}</span><strong>{active.label.shape === "circle" ? `${(active.label.widthMm / 2).toFixed(1)} mm` : text.notApplicable}</strong></div>}
            <SelectField label={text.orientation} value={String(active.label.rotationDegrees)} onChange={(value) => { patchLabel({ rotationDegrees: Number(value) as 0 | 90 }); }}><option value="0">{text.orientationStandard}</option><option value="90">{text.orientationRotated}</option></SelectField>
          </div>
        </Section>
        <Section title={text.stepRepeat} note={`${String(active.layout.labelsAcross)} × ${String(active.layout.labelsAround)}`} open>
          <div className="dd-field-grid"><NumberField label={text.labelsAcross} value={active.layout.labelsAcross} unit={text.unitLabels} step="1" integer min={1} onChange={(value) => { patchLayout({ labelsAcross: value }); }} /><NumberField label={text.labelsAroundWeb} value={active.layout.labelsAround} unit={calc.maximumLabelsAround === undefined ? text.unitLabels : `/ ${String(calc.maximumLabelsAround)} ${text.max}`} step="1" integer min={1} onChange={(value) => { patchLayout({ labelsAround: value }); }} /></div>
          <div className="dd-field-grid"><NumberField label={text.gapAcross} value={active.layout.gapAcrossMm} min={0} onChange={(value) => { patchLayout({ gapAcrossMm: value }); }} /><NumberField label={text.gapAround} value={active.layout.gapAroundMm} min={0} onChange={(value) => { patchLayout({ gapAroundMm: value }); }} /></div>
          <div className="dd-card"><span>{text.plateRepeat}</span><strong>{calc.plateRepeatMm.toFixed(1)} mm</strong><small>{calc.occupiedLabelLengthMm.toFixed(1)} {text.occupiedLabels} {calc.leadingPlateMarginMm.toFixed(1)} {text.leading} {calc.trailingPlateMarginMm.toFixed(1)} {text.trailing} {calc.recommendedMinimumPlateLengthMm?.toFixed(1) ?? "—"}–{calc.recommendedMaximumPlateLengthMm?.toFixed(1) ?? "—"} mm</small></div>
          <div className="dd-field-grid"><NumberField label={text.leadingEdge} value={active.leadingPlateMarginMm ?? 0} min={0} onChange={(value) => { updateDie((die) => ({ ...die, leadingPlateMarginMm: value, plateMarginsVerification: calculatorMode === "advanced" ? "unknown" : "notRequired" })); }} /><NumberField label={text.finalCut} value={active.trailingPlateMarginMm ?? 0} min={0} onChange={(value) => { updateDie((die) => ({ ...die, trailingPlateMarginMm: value, plateMarginsVerification: calculatorMode === "advanced" ? "unknown" : "notRequired" })); }} /></div>
          <OptionalNumberField label={text.registrationPitch} value={active.registrationMarkPitchMm} min={0.1} placeholder={text.optionalPlaceholder} help={text.registrationPitchHelp} onChange={(value) => { updateDie((die) => ({ ...die, registrationMarkPitchMm: value })); }} />
          <div className="dd-card"><span>{text.cuttingPlateMargin}</span><strong>{fixedMargin} {text.allAround}</strong><small>{text.fixedOutside(fixedMargin)}</small></div>
        </Section>
        {calculatorMode === "advanced" && <Section title={text.advancedChecks} note={text.workflowChecks}>
          <SelectField label={text.cutPositionStatus} value={active.plateMarginsVerification} onChange={(value) => { updateDie((die) => ({ ...die, plateMarginsVerification: verification(value) })); }}><option value="unknown">{text.reviewRequired}</option><option value="confirmed">{text.confirmedOnMachine}</option><option value="notRequired">{text.notRequired}</option></SelectField>
          <SelectField label={text.registrationRequirements} value={active.registrationRequirementsVerification} onChange={(value) => { updateDie((die) => ({ ...die, registrationRequirementsVerification: verification(value) })); }}><option value="unknown">{text.requiresConfirmation}</option><option value="confirmed">{text.confirmed}</option><option value="notRequired">{text.notRequired}</option></SelectField>
          <SelectField label={text.sensorRequirements} value={active.sensorRequirementsVerification} onChange={(value) => { updateDie((die) => ({ ...die, sensorRequirementsVerification: verification(value) })); }}><option value="unknown">{text.requiresConfirmation}</option><option value="confirmed">{text.confirmed}</option><option value="notRequired">{text.notRequired}</option></SelectField>
        </Section>}
        <Section title={text.materialCertificate} note={text.documentary} open>
          <div className="dd-field-grid"><label className="dd-field"><span>{text.mark}</span><input value={active.certificate.mark ?? ""} placeholder={text.markPlaceholder} onChange={(e) => { patchCertificate({ mark: e.target.value }); }} /></label><label className="dd-field"><span>{text.media}</span><input value={active.certificate.material ?? ""} placeholder={text.mediaPlaceholder} onChange={(e) => { patchCertificate({ material: e.target.value }); }} /></label></div>
          <label className="dd-field"><span>{text.extraTreatment}</span><input value={active.certificate.extraTreatment ?? ""} placeholder={text.extraTreatmentPlaceholder} onChange={(e) => { patchCertificate({ extraTreatment: e.target.value }); }} /></label>
          <label className="dd-field"><span>{text.dieQuality}</span><input value={active.certificate.dieQuality ?? ""} onChange={(e) => { patchCertificate({ dieQuality: e.target.value }); }} /></label>
          <div className="dd-field-grid"><label className="dd-field"><span>{text.supplier}</span><input value={active.certificate.supplier ?? ""} onChange={(e) => { patchCertificate({ supplier: e.target.value }); }} /></label><label className="dd-field"><span>{text.toolNumber}</span><input value={active.certificate.supplierToolNumber ?? ""} onChange={(e) => { patchCertificate({ supplierToolNumber: e.target.value }); }} /></label></div>
          <label className="dd-check"><input type="checkbox" checked={active.certificate.perforation} onChange={(e) => { patchCertificate({ perforation: e.target.checked }); }} /> {text.perforation}</label>
        </Section>
        {calculatorMode === "advanced" && <Section id="physical-web-suitability" title={text.physicalWeb} note={active.physicalWebVerification === "confirmed" ? text.confirmed : active.physicalWebVerification === "notRequired" ? text.notRequired : text.verificationRequired}>
          {!finisher.physicalWebCheckRequiredForOrdering && <div className="dd-not-configured">{text.physicalWebDisabled}</div>}
          <OptionalNumberField label={text.physicalWebWidth} value={active.webWidthMm} min={0.1} placeholder={text.optionalPlaceholder} onChange={(value) => { updateDie((die) => ({ ...die, webWidthMm: value, physicalWebVerification: "unknown" })); }} />
          <div className="dd-field-grid"><OptionalNumberField label={text.leftEdge} value={active.requiredLeftEdgeMarginMm} placeholder={text.optionalPlaceholder} onChange={(value) => { updateDie((die) => ({ ...die, requiredLeftEdgeMarginMm: value, physicalWebVerification: "unknown" })); }} /><OptionalNumberField label={text.rightEdge} value={active.requiredRightEdgeMarginMm} placeholder={text.optionalPlaceholder} onChange={(value) => { updateDie((die) => ({ ...die, requiredRightEdgeMarginMm: value, physicalWebVerification: "unknown" })); }} /></div>
          <SelectField label={text.physicalWebStatus} value={finisher.physicalWebCheckRequiredForOrdering ? active.physicalWebVerification : "notRequired"} onChange={(value) => { updateDie((die) => ({ ...die, physicalWebVerification: verification(value) })); }}><option value="unknown">{text.supplierReviewRequired}</option><option value="confirmed">{text.confirmed}</option>{!finisher.physicalWebCheckRequiredForOrdering && <option value="notRequired">{text.notRequiredByProfile}</option>}</SelectField>
        </Section>}
        {calculatorMode === "advanced" && <Section title={text.humanReview} note={`${String(incompleteRequiredCount)} ${text.requiredIncomplete}`}>
          <label className="dd-field"><span>{text.dielineReference}</span><input value={active.certificate.referenceFile ?? ""} placeholder={text.dielinePlaceholder} onChange={(e) => { patchCertificate({ referenceFile: e.target.value }); }} /></label>
          <label className="dd-field"><span>{text.supplierNotes}</span><textarea value={active.certificate.notes ?? ""} placeholder={text.supplierNotesPlaceholder} onChange={(e) => { patchCertificate({ notes: e.target.value }); }} /></label>
          <SelectField label={text.toleranceRequirements} value={active.tolerancesVerification} onChange={(value) => { updateDie((die) => ({ ...die, tolerancesVerification: verification(value) })); }}><option value="unknown">{text.notReviewed}</option><option value="confirmed">{text.confirmed}</option><option value="notRequired">{text.notRequired}</option></SelectField>
          <SelectField label={text.internalReview} value={active.operatorReviewVerification} onChange={(value) => { updateDie((die) => ({ ...die, operatorReviewVerification: verification(value) })); }}><option value="unknown">{text.operatorPending}</option><option value="confirmed">{text.reviewedByOperator}</option><option value="notRequired">{text.notRequiredByWorkflow}</option></SelectField>
        </Section>}
      </aside>

      <section className="dd-panel dd-visual" aria-label={text.technicalVisualizer}>
        <div className="dd-panel-heading"><div><span className="dd-eyebrow">{text.technicalView}</span><h2>{text.dieLayoutScale}</h2></div></div>
        <TechnicalVisualizer
          die={active}
          press={press}
          calc={calc}
          layers={layers}
          webWidthMm={previewWebWidthMm}
          text={text}
          controls={layerKeys.map((key) => <label key={key}><input type="checkbox" checked={layers[key]} onChange={(e) => { setLayers((current) => ({ ...current, [key]: e.target.checked })); }} />{text.layers[key]}</label>)}
        />
        <div className="dd-visual-footer"><span><b>{text.acrossWeb}</b> {formatMm(calc.occupiedWidthMm)}</span><span><b>{text.plateRepeat}</b> {formatMm(calc.plateRepeatMm)}</span><span><b>{text.webWidth}</b> {previewWebWidthMm ? formatMm(previewWebWidthMm) : text.notConfiguredCap}</span><span><b>{text.recommendedMaximum}</b> {calc.recommendedMaximumPlateLengthMm ? formatMm(calc.recommendedMaximumPlateLengthMm) : text.notConfiguredCap}</span></div>
      </section>

      <aside className="dd-panel dd-results" aria-label={text.calculationResults}>
        <div className={`dd-fit-banner ${calc.status}`} aria-live="polite" aria-atomic="true" aria-label={`Die Cut Status ${calc.status}`}><span>{text.dieCutStatus}</span><span className="dd-status-word">{text.status[calc.status]}</span></div>
        <div className="dd-metric-grid">
          <Metric label={text.occupiedWidth} value={calc.occupiedWidthMm.toFixed(1)} unit="mm" detail={text.acrossWebDetail} />
          <Metric label={text.widthRemaining} value={calc.widthRemainingMm.toFixed(1)} unit="mm" detail={text.printableArea} accent />
          <Metric label={text.registrationPitch} value={calc.plateRepeatMm.toFixed(1)} unit="mm" detail={text.completeRepeat} />
          <Metric label={text.recommendedAllowance} value={calc.plateRepeatRemainingMm?.toFixed(1) ?? "—"} unit="mm" detail={text.remainingTo(calc.recommendedMaximumPlateLengthMm?.toFixed(1) ?? "—")} />
          <Metric label={text.utilizationLimit} value={calc.plateLengthUtilizationPercent?.toFixed(2) ?? "—"} unit="%" detail={text.pitchDivided} />
          <Metric label={text.labelsAround} value={`${String(active.layout.labelsAround)} / ${calc.maximumLabelsAround === undefined ? "—" : String(calc.maximumLabelsAround)}`} unit={text.unitLabels} detail={text.enteredMaximum} />
          <Metric label={text.cylinderCircumference} value={cylinder?.certifiedCircumferenceMm.toFixed(1) ?? "—"} unit="mm" detail={text.certified} />
          <Metric label={text.reservedMotion} value={calc.reservedSemiRotaryMotionZoneMm?.toFixed(1) ?? "—"} unit="mm" detail={text.notLayoutSpace} />
          <Metric label={text.sideClearance} value={calc.leftOffsetMm.toFixed(1)} unit="mm" detail={text.visualCentering} />
          <Metric label={text.labelsPerRepeat} value={calc.totalLabelsPerRepeat} unit={text.unitLabels} detail={`${String(active.layout.labelsAcross)} × ${String(active.layout.labelsAround)}`} />
        </div>
        <div className="dd-utilization"><div><span>{text.widthUtilization}</span><b>{calc.pressWidthUtilizationPercent.toFixed(2)}%</b></div><progress max="100" value={Math.min(calc.pressWidthUtilizationPercent, 100)} /><small>{calc.occupiedWidthMm.toFixed(1)} {text.of} {press.maxPrintableWidthMm.toFixed(1)} mm</small></div>
        <section className="dd-message-stack"><h3>{text.productionChecks} <span>{calc.errors.length + calc.warnings.length}</span></h3>{[...calc.errors, ...calc.warnings].map((message) => <article key={message.id} className={message.level}><b aria-hidden="true">{message.level === "error" ? "×" : "!"}</b><div><strong>{message.title}</strong><p>{message.detail}</p>{message.actionLabel && message.relatedFieldId && <button type="button" onClick={() => { const target = message.relatedFieldId ? document.getElementById(message.relatedFieldId) : null; if (target instanceof HTMLDetailsElement) target.open = true; target?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>{message.actionLabel}</button>}</div></article>)}</section>
        {calculatorMode === "advanced" && <Section title={text.calculationExplanation} note={text.visibleFormulas} open><div className="dd-formula-panel">
          <div><span>{text.occupiedWidth}</span><code>= {active.layout.labelsAcross} × {calc.effectiveLabelWidthMm.toFixed(1)} + {Math.max(active.layout.labelsAcross - 1, 0)} × {active.layout.gapAcrossMm.toFixed(1)}<br />= <strong>{calc.occupiedWidthMm.toFixed(1)} mm</strong></code></div>
          <div><span>{text.remainingWidth}</span><code>= {press.maxPrintableWidthMm.toFixed(1)} − {calc.occupiedWidthMm.toFixed(1)}<br />= <strong>{calc.widthRemainingMm.toFixed(1)} mm</strong></code></div>
          <div><span>{text.centeredClearance}</span><code>= {calc.widthRemainingMm.toFixed(1)} ÷ 2<br />= <strong>{calc.leftOffsetMm.toFixed(1)} {text.perSide}</strong></code></div>
          <div><span>{text.occupiedLabelLength}</span><code>= {active.layout.labelsAround} × {calc.effectiveLabelLengthMm.toFixed(1)} + {Math.max(active.layout.labelsAround - 1, 0)} × {active.layout.gapAroundMm.toFixed(1)}<br />= <strong>{calc.occupiedLabelLengthMm.toFixed(1)} mm</strong></code></div>
          <div><span>{text.plateRepeat}</span><code>= {calc.leadingPlateMarginMm.toFixed(1)} + {calc.occupiedLabelLengthMm.toFixed(1)} + {calc.trailingPlateMarginMm.toFixed(1)}<br />= <strong>{calc.calculatedPlateRepeatMm.toFixed(1)} mm</strong>{active.registrationMarkPitchMm !== undefined && <><br />{text.registrationOverride} = <strong>{calc.plateRepeatMm.toFixed(1)} mm</strong></>}</code></div>
        </div></Section>}
        <button type="button" className="dd-purchase-cta" onClick={() => { setTab("purchase"); }}><span>{text.generatePurchase}</span><b aria-hidden="true">→</b></button>
      </aside>
    </div>}

    {tab === "purchase" && <PurchaseView active={active} purchase={purchase} policy={purchasePolicy} text={text} onExport={() => callbacks?.onExport?.({ state, purchaseJson: purchaseJsonPayload, purchaseCsv: purchaseCsvPayload })} />}
    {toast && <div className="dd-toast" role="status">✓ {toast}</div>}
  </div>;
}
