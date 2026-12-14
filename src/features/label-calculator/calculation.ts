// Owner-approved fixed per-lane output; see the calculation decision in docs/DECISIONS.md.
export type LabelPreset = { label: string; maxLanes: number; labelsPerClick: number; extraClicks: number; type: 'standard' | 'penta-petit' };
export type Design = { name: string; totalLabels: number; lanes: number };
export function hasEqualLaneOutput(maxLanes: number, labelsPerClick: number): boolean {
  return Number.isInteger(maxLanes) && maxLanes > 0 && Number.isInteger(labelsPerClick) && labelsPerClick > 0 && labelsPerClick % maxLanes === 0;
}

export function calculateLabelJob(product: LabelPreset, designs: Design[]) {
  let remaining = product.maxLanes;
  const effective = designs.map((d) => {
    const v = d.lanes;
    const lanes = !Number.isFinite(v) || v < 0 ? 0 : v > remaining ? remaining : v;
    remaining -= lanes;
    return { ...d, effectiveLanes: lanes };
  });
  const lanesClamped = effective.some((d) => d.effectiveLanes !== d.lanes && d.lanes > 0);
  const invalidLanes = designs.some(d => !Number.isInteger(d.lanes));
  const invalidQuantity = designs.some(d => !Number.isInteger(d.totalLabels));
  const invalidPreset = !hasEqualLaneOutput(product.maxLanes, product.labelsPerClick);
  const incompleteDesign = effective.some(d => (d.totalLabels > 0 && d.effectiveLanes <= 0) || (d.lanes > 0 && d.totalLabels <= 0));
  const entries = effective.flatMap((d) => {
    if (d.totalLabels <= 0 || d.effectiveLanes <= 0) return [];
    const required = Math.ceil(d.totalLabels / d.effectiveLanes);
    const rows: { designName: string; lane: number; required: number }[] = [];
    for (let lane = 1; lane <= d.effectiveLanes; lane++) rows.push({ designName: d.name, lane, required });
    return rows;
  });
  const totalLanes = effective.reduce((sum, d) => sum + d.effectiveLanes, 0);
  if (invalidPreset || invalidLanes || invalidQuantity || incompleteDesign || !entries.length) return { effective, totalLanes, lanesClamped, invalidLanes, invalidPreset, invalidQuantity, incompleteDesign, result: null };
  const totalJobLabels = effective.reduce((sum, d) => sum + (d.totalLabels > 0 ? d.totalLabels : 0), 0);
  const labelsPerClick = product.labelsPerClick / product.maxLanes;
  const maxRequired = Math.max(...entries.map(entry => entry.required));
  const rawClicks = maxRequired / labelsPerClick + product.extraClicks;
  const totalClicks = Math.ceil(rawClicks / 10) * 10;
  const rows = entries.map((entry) => {
    const produced = Math.round(totalClicks * labelsPerClick);
    return { ...entry, labelsPerClick, totalClicks, produced, waste: produced - entry.required };
  });
  return { effective, totalLanes, lanesClamped, invalidLanes, invalidPreset, invalidQuantity, incompleteDesign, result: { totalClicks, totalJobLabels, rawClicks, rows } };
}
