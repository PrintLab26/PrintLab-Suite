import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { Link } from 'react-router-dom';
import { getSupabaseBrowserClient } from '../../shared/api/supabaseBrowserClient';
import { InventoryModal } from '../../shared/components/InventoryModal';
import { calculateLabelJob, hasEqualLaneOutput, type Design, type LabelPreset } from './calculation';

type Row = { id: string; label: string; max_lanes: number; labels_per_click: number; extra_clicks: number; calculation_type: LabelPreset['type']; active: boolean; version: number };
type PlateRow = { preset_id: string; die_name: string | null; wink_number: string | null };
const emptyDesign = (): Design => ({ name: 'Design 1', totalLabels: 0, lanes: 0 });
const format = (n: number) => n.toLocaleString('da-DK');

export function LabelCalculatorPage() {
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [products, setProducts] = useState<Row[]>([]);
  const [productId, setProductId] = useState('');
  const [designs, setDesigns] = useState<Design[]>([emptyDesign()]);
  const [search, setSearch] = useState('');
  const [showGuide, setShowGuide] = useState(false);
  const designsRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => { let alive = true; void client.rpc('list_label_calculator_presets', { p_include_inactive: false }).then(({ data, error }) => { if (!alive) return; if (error) setError(true); else setProducts(data as Row[]); }); return () => { alive = false; }; }, [client]);
  // D-195: each preset's active die plate is shown read-only; it never changes the calculation (D-177).
  const [plates, setPlates] = useState<Map<string, PlateRow> | null>(null);
  useEffect(() => { let alive = true; void client.rpc('list_die_preset_assignments').then(({ data, error }) => { if (!alive || error || !Array.isArray(data)) return; setPlates(new Map((data as PlateRow[]).filter(row => typeof row.preset_id === 'string').map(row => [row.preset_id, row]))); }, () => { /* The calculator stays usable without plate information. */ }); return () => { alive = false; }; }, [client]);
  const selected = products.find(p => p.id === productId);
  const product: LabelPreset | null = selected ? { label: selected.label, maxLanes: selected.max_lanes, labelsPerClick: selected.labels_per_click, extraClicks: selected.extra_clicks, type: selected.calculation_type } : null;
  const calculation = product ? calculateLabelJob(product, designs) : null;
  const result = calculation?.result;
  function update(i: number, field: 'totalLabels' | 'lanes', value: number) { setDesigns(prev => prev.map((d, index) => index === i ? { ...d, [field]: value } : d)); }
  function enterNext(event: KeyboardEvent<HTMLInputElement>, index: number, field: 'totalLabels' | 'lanes') {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (index === designs.length - 1) {
      if (!product || (calculation?.totalLanes ?? 0) >= product.maxLanes) return;
      setDesigns(prev => [...prev, { name: `Design ${String(prev.length + 1)}`, totalLabels: 0, lanes: 0 }]);
    }
    requestAnimationFrame(() => { const next = designsRef.current?.querySelector<HTMLInputElement>(`input[data-row="${String(index + 1)}"][data-field="${field}"]`); next?.focus(); next?.select(); });
  }
  const filtered = products.filter(p => p.label.toLowerCase().includes(search.trim().toLowerCase()) || p.id === productId);
  return <section className="inventory-page label-calculator-page"><h2>Label Calculator</h2><Link to="/calculators/labels/settings">Manage label presets</Link>
    <p><button type="button" aria-expanded={showGuide} onClick={() => { setShowGuide(value => !value); }}>Quick guide</button></p>
    {showGuide && <div><strong>Quick guide – how to use this calculator</strong><ol><li>Choose the correct product size.</li><li>For each design, enter total labels and lanes.</li><li>The sum of lanes cannot exceed the product's maximum.</li><li>Add more designs as needed.</li><li>Check the result for clicks, produced labels and waste.</li></ol></div>}
    {error ? <p role="alert">Presets could not be loaded. Sign in and try again.</p> : null}
    {!error && products.length === 0 ? <p>No active presets. An authorized user can create one in Manage label presets.</p> : null}
    <label>Search products <input type="search" value={search} onChange={e => { setSearch(e.target.value); }} /></label>
    <label>Product <select value={productId} onChange={e => { setProductId(e.target.value); setDesigns([emptyDesign()]); }}><option value="">Select product</option>{filtered.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
    {product && <><p>Max lanes: {product.maxLanes} · Labels per click: {product.labelsPerClick} · Extra clicks: {product.extraClicks}</p>
      {plates && <p className="label-calculator-plate">{plates.get(productId)?.die_name ? `Die plate: ${plates.get(productId)?.die_name ?? ''} (WINK ${plates.get(productId)?.wink_number ?? ''})` : 'No active plate'}</p>}
      <h3>Designs and lanes</h3><div ref={designsRef}>{designs.map((d, i) => <div className="substrate-form label-calculator-design" key={i}><strong>{d.name}</strong><label>Total labels <input type="number" min="0" data-row={i} data-field="totalLabels" step="1" aria-invalid={!Number.isInteger(d.totalLabels)} value={d.totalLabels || ''} onChange={e => { update(i, 'totalLabels', Number(e.target.value) || 0); }} onKeyDown={e => { enterNext(e, i, 'totalLabels'); }} /></label><label>Lanes for this design <input type="number" min="0" data-row={i} data-field="lanes" step="1" aria-invalid={!Number.isInteger(d.lanes)} value={(Number.isInteger(d.lanes) ? calculation?.effective[i]?.effectiveLanes : d.lanes) || ''} onChange={e => { update(i, 'lanes', Number(e.target.value) || 0); }} onKeyDown={e => { enterNext(e, i, 'lanes'); }} /></label><button type="button" onClick={() => { update(i, 'lanes', product.maxLanes - (calculation?.effective.slice(0, i).reduce((s, row) => s + row.effectiveLanes, 0) ?? 0)); }}>Max</button><button type="button" disabled={designs.length === 1} onClick={() => { setDesigns(prev => prev.filter((_, n) => n !== i)); }}>Remove</button></div>)}</div>
      <button type="button" disabled={(calculation?.totalLanes ?? 0) >= product.maxLanes} onClick={() => { setDesigns(prev => [...prev, { name: `Design ${String(prev.length + 1)}`, totalLabels: 0, lanes: 0 }]); }}>Add design</button><p>Lane usage: {calculation?.totalLanes}/{product.maxLanes}</p>{calculation?.invalidPreset && <p role="alert">Labels per click must be evenly divisible by maximum lanes. Ask an authorized user to edit this preset.</p>}{calculation?.incompleteDesign && <p role="alert">Enter labels and available lanes for each started design.</p>}{calculation?.invalidQuantity && <p role="alert">Label quantities must be whole numbers.</p>}{calculation?.invalidLanes && <p role="alert">Lane counts must be whole numbers.</p>}{calculation?.lanesClamped && !calculation.invalidLanes && <p role="alert">Total lanes have been limited to max {product.maxLanes} for this product.</p>}
      <h3>Result</h3>{!result ? <p>Enter total labels and lanes for at least one design to see the calculation.</p> : <><p>Total job labels: {format(result.totalJobLabels)}<br />Raw clicks (incl. setup): {result.rawClicks.toFixed(1)}<br />Total clicks to print: {format(result.totalClicks)}</p><div className="label-calculator-table" role="region" aria-label="Calculation results" tabIndex={0}><table><thead><tr><th>Lane</th><th>Design</th><th>Needed per lane</th><th>Labels per click</th><th>Total clicks</th><th>Produced labels</th><th>Waste</th></tr></thead><tbody>{result.rows.map((r, i) => <tr key={i}><td>{r.lane}</td><td>{r.designName}</td><td>{format(r.required)}</td><td>{r.labelsPerClick.toFixed(2)}</td><td>{format(r.totalClicks)}</td><td>{format(r.produced)}</td><td>{format(r.waste)}</td></tr>)}</tbody></table></div></>}
    </>}
  </section>;
}

export function LabelPresetSettingsPage() {
  const client = useMemo(() => getSupabaseBrowserClient(), []);
  const [rows, setRows] = useState<Row[]>([]); const [editing, setEditing] = useState<Row | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [label, setLabel] = useState(''); const [maxLanes, setMaxLanes] = useState(3); const [perClick, setPerClick] = useState(36); const [extra, setExtra] = useState(18); const [type, setType] = useState<LabelPreset['type']>('standard'); const [active, setActive] = useState(true); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function load() { const r = await client.rpc('list_label_calculator_presets', { p_include_inactive: true }); if (r.error) throw r.error; setRows(r.data as Row[]); }
  useEffect(() => { void Promise.resolve().then(load).catch(() => { setError('Presets could not be loaded.'); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  function reset() { setEditorOpen(false); setError(''); setEditing(null); setLabel(''); setMaxLanes(3); setPerClick(36); setExtra(18); setType('standard'); setActive(true); }
  function edit(r: Row) { setError(''); setEditorOpen(true); setEditing(r); setLabel(r.label); setMaxLanes(r.max_lanes); setPerClick(r.labels_per_click); setExtra(r.extra_clicks); setType(r.calculation_type); setActive(r.active); }
  async function save(e: SyntheticEvent<HTMLFormElement, SubmitEvent>) { e.preventDefault(); if (busy) return; if (!hasEqualLaneOutput(maxLanes, perClick)) { setError('Labels per click must be evenly divisible by maximum lanes.'); return; } setBusy(true); setError(''); try { const r = await client.rpc('save_label_calculator_preset', { p_id: editing?.id ?? null, p_version: editing?.version ?? null, p_label: label, p_max_lanes: maxLanes, p_labels_per_click: perClick, p_extra_clicks: extra, p_type: type, p_active: active }); if (r.error) throw r.error; reset(); await load(); } catch { setError('The preset could not be saved or the result is uncertain. Reload and review before retrying.'); } finally { setBusy(false); } }
  return <section className="inventory-page"><h2>Manage label presets</h2><Link to="/calculators/labels">Label Calculator</Link>{!editorOpen && error && <p role="alert">{error}</p>}<button type="button" onClick={() => { reset(); setEditorOpen(true); }}>Add preset</button>{editorOpen && <InventoryModal title={editing ? 'Edit preset' : 'New preset'} busy={busy} onClose={reset}><form aria-label={editing ? 'Edit preset' : 'New preset'} className="substrate-form label-preset-form" onSubmit={e => { void save(e); }}><h3>{editing ? 'Edit preset' : 'New preset'}</h3>{error && <p role="alert">{error}</p>}<label>Product name <input required maxLength={200} value={label} onChange={e => { setLabel(e.target.value); }} /></label><label>Max lanes <input required type="number" min="1" max="20" value={maxLanes} onChange={e => { setMaxLanes(Number(e.target.value)); }} /></label><label>Labels per click <input required type="number" min="1" value={perClick} onChange={e => { setPerClick(Number(e.target.value)); }} /></label><label>Extra setup clicks <input required type="number" min="0" value={extra} onChange={e => { setExtra(Number(e.target.value)); }} /></label><label>Calculation type <select value={type} onChange={e => { setType(e.target.value as LabelPreset['type']); }}><option value="standard">Standard</option><option value="penta-petit">Penta-Petit (uses Standard calculation)</option></select></label><label><input type="checkbox" checked={active} onChange={e => { setActive(e.target.checked); }} /> Active</label><button disabled={busy} type="submit">Save preset</button><button disabled={busy} type="button" onClick={reset}>Cancel</button></form></InventoryModal>}<h3>Presets</h3>{rows.length === 0 ? <p>No presets yet.</p> : <ul>{rows.map(r => <li key={r.id}>{r.label} · {r.active ? 'Active' : 'Inactive'} <button type="button" onClick={() => { edit(r); }}>Edit</button></li>)}</ul>}</section>;
}
