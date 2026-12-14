import { describe, expect, it } from 'vitest';
import { calculateLabelJob, type LabelPreset } from './calculation';

const standard: LabelPreset = { label: 'Synthetic standard', maxLanes: 8, labelsPerClick: 240, extraClicks: 15, type: 'standard' };
const penta: LabelPreset = { label: 'Synthetic Penta', maxLanes: 6, labelsPerClick: 4, extraClicks: 18, type: 'penta-petit' };
const design = (totalLabels: number, lanes: number, name = 'Design 1') => ({ name, totalLabels, lanes });
describe('approved Label Calculator baseline', () => {
  it('uses the fixed per-lane rate for a standard single design', () => {
    const { result } = calculateLabelJob(standard, [design(10000, 1)]);
    expect(result?.rawClicks.toFixed(1)).toBe('348.3');
    expect(result?.totalClicks).toBe(350);
    expect(result?.rows[0]).toMatchObject({ required: 10000, labelsPerClick: 30, produced: 10500, waste: 500 });
  });
  it('uses the highest lane requirement and reports waste for each design', () => {
    const { result, totalLanes } = calculateLabelJob(standard, [design(12000, 2), design(9000, 3, 'Design 2')]);
    expect(totalLanes).toBe(5); expect(result?.rawClicks).toBe(215); expect(result?.totalClicks).toBe(220);
    expect(result?.rows.map(r => r.waste)).toEqual([600, 600, 3600, 3600, 3600]);
  });
  it('L-03 limits lanes', () => {
    const { result, totalLanes, lanesClamped } = calculateLabelJob(standard, [design(20000, 99)]);
    expect(totalLanes).toBe(8); expect(lanesClamped).toBe(true); expect(result?.totalClicks).toBe(100);
    expect(result?.rows[0]).toMatchObject({ required: 2500, labelsPerClick: 30, produced: 3000, waste: 500 });
  });
  it('Penta-Petit uses Standard for the approved six-design example', () => {
    const preset = { ...penta, labelsPerClick: 24 };
    const designs = Array.from({ length: 6 }, (_, index) => design(1820, 1, `Design ${String(index + 1)}`));
    const { result } = calculateLabelJob(preset, designs);
    expect(result).toMatchObject({ totalJobLabels: 10920, rawClicks: 473, totalClicks: 480 });
    expect(result?.rows).toHaveLength(6);
    for (const row of result?.rows ?? []) expect(row).toMatchObject({ required: 1820, labelsPerClick: 4, produced: 1920, waste: 100 });
    expect(calculateLabelJob({ ...preset, type: 'standard' }, designs).result).toEqual(result);
  });
  it('handles one occupied Penta-Petit lane and unequal requirements', () => {
    const preset = { ...penta, labelsPerClick: 24 };
    const single = calculateLabelJob(preset, [design(1820, 1)]).result;
    expect(single).toMatchObject({ rawClicks: 473, totalClicks: 480 });
    expect(single?.rows[0]).toMatchObject({ labelsPerClick: 4, produced: 1920, waste: 100 });
    const unequal = calculateLabelJob(preset, [design(1820, 1), design(1000, 1, 'Design 2')]).result;
    expect(unequal?.totalClicks).toBe(480);
    expect(unequal?.rows.map(r => r.waste)).toEqual([100, 920]);
  });
  it('rounds a split quantity upward so each design receives enough labels', () => {
    const result = calculateLabelJob(standard, [design(10001, 2)]).result;
    expect(result?.rows.map(r => r.required)).toEqual([5001, 5001]);
    expect(result?.rows.every(r => r.produced >= r.required)).toBe(true);
  });
  it('L-05 shows no results for zero labels', () => {
    expect(calculateLabelJob(penta, [design(0, 1)]).result).toBeNull();
  });
  it('rounds clicks at the boundary of the next ten', () => {
    const preset = { ...penta, labelsPerClick: 24, extraClicks: 0 };
    expect(calculateLabelJob(preset, [design(40, 1)]).result?.totalClicks).toBe(10);
    expect(calculateLabelJob(preset, [design(41, 1)]).result?.totalClicks).toBe(20);
  });
  it('clamps excess lanes across designs in entry order', () => {
    const result = calculateLabelJob(standard, [design(200, 7), design(100, 4, 'Design 2')]);
    expect(result.effective.map(row => row.effectiveLanes)).toEqual([7, 1]);
    expect(result.totalLanes).toBe(8); expect(result.lanesClamped).toBe(true);
  });
  it('rejects fractional lanes for the entire job', () => {
    const result = calculateLabelJob({ ...penta, labelsPerClick: 24 }, [design(100, 1), design(100, 1.5, 'Design 2')]);
    expect(result.invalidLanes).toBe(true);
    expect(result.result).toBeNull();
  });
  it('rejects fractional label quantities for the entire job', () => {
    const result = calculateLabelJob(standard, [design(100, 1), design(1.5, 1, 'Design 2')]);
    expect(result.invalidQuantity).toBe(true); expect(result.result).toBeNull();
  });
  it('rejects incomplete designs while allowing an untouched empty design', () => {
    expect(calculateLabelJob(standard, [design(100, 1), design(100, 0, 'Design 2')]).result).toBeNull();
    expect(calculateLabelJob(standard, [design(100, 1), design(0, 1, 'Design 2')]).result).toBeNull();
    expect(calculateLabelJob(standard, [design(100, 1), design(0, 0, 'Design 2')]).result).not.toBeNull();
    expect(calculateLabelJob(standard, [design(100, 8), design(100, 1, 'Design 2')]).result).toBeNull();
  });
  it('rejects existing presets whose output cannot be divided equally', () => {
    const result = calculateLabelJob({ ...standard, maxLanes: 6, labelsPerClick: 25, extraClicks: 0 }, [design(100, 1)]);
    expect(result.invalidPreset).toBe(true);
    expect(result.result).toBeNull();
  });
});
