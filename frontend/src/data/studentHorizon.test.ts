import { describe, expect, it } from 'vitest';
import {
  buildStudentHorizon,
  horizonBandHeight,
  HORIZON_BAND_COUNT,
  HORIZON_BAND_WIDTH,
} from './studentHorizon';
import { DOMAIN_DEFINITIONS } from './domains';
import type { DomainScore, StudentStageResult } from '../types/analytics';

const score = (correct: number, total: number): DomainScore => ({
  correct,
  total,
  accuracy: total ? correct / total : null,
});
function stages(scores: DomainScore[]): StudentStageResult {
  return {
    studentId: 7,
    requestedStageCount: scores.length,
    totalEncounters: scores.length * 8,
    stages: scores.map((value, index) => ({
      index,
      startOrdinal: index * 8 + 1,
      endOrdinal: (index + 1) * 8,
      firstOrder: index * 8 + 1,
      lastOrder: (index + 1) * 8,
      problemIds: Array.from({ length: 8 }, (_, item) => index * 8 + item + 1),
      scores: { number: value },
    })),
  };
}

describe('student horizon data', () => {
  it('uses adjacent observed phases in percentage points and distinguishes baseline from flat', () => {
    const input = stages([score(2, 8), score(3, 8), score(3, 8), score(1, 8)]);
    const before = structuredClone(input);
    const rows = buildStudentHorizon(input, DOMAIN_DEFINITIONS, 'change');
    const cells = rows.find((row) => row.domain.id === 'number')!.cells;
    expect(cells.map((cell) => cell.value)).toEqual([null, 12.5, 0, -25]);
    expect(cells.map((cell) => cell.status)).toEqual([
      'baseline',
      'observed',
      'observed',
      'observed',
    ]);
    expect(cells[1]!.previousScore).toEqual(score(2, 8));
    expect(cells[1]!.score).toEqual(score(3, 8));
    expect(rows.map((row) => row.domain.id)).toEqual(DOMAIN_DEFINITIONS.map((domain) => domain.id));
    expect(input).toEqual(before);
  });

  it('does not bridge missing phases and preserves an observed zero accuracy', () => {
    const input = stages([score(4, 8), score(0, 0), score(0, 8), score(8, 8)]);
    const row = buildStudentHorizon(input, DOMAIN_DEFINITIONS, 'change')[0]!;
    expect(row.cells.map((cell) => [cell.status, cell.value])).toEqual([
      ['baseline', null],
      ['no-record', null],
      ['no-previous', null],
      ['observed', 100],
    ]);
    const accuracy = buildStudentHorizon(input, DOMAIN_DEFINITIONS, 'accuracy')[0]!;
    expect(accuracy.cells.map((cell) => cell.value)).toEqual([50, null, 0, 100]);
    expect(accuracy.cells.map((cell) => cell.status)).toEqual([
      'observed',
      'no-record',
      'observed',
      'observed',
    ]);
    const empty = buildStudentHorizon(input, DOMAIN_DEFINITIONS, 'change').find(
      (item) => item.domain.id === 'algebra',
    )!;
    expect(empty.cells.every((cell) => cell.status === 'no-record' && cell.value === null)).toBe(
      true,
    );
  });

  it('keeps a single observation as baseline and returns no synthetic phases for an empty student', () => {
    const single = stages([score(0, 8)]);
    const change = buildStudentHorizon(single, DOMAIN_DEFINITIONS, 'change')[0]!.cells;
    expect(change).toHaveLength(1);
    expect(change[0]).toMatchObject({ status: 'baseline', value: null });
    expect(buildStudentHorizon(single, DOMAIN_DEFINITIONS, 'accuracy')[0]!.cells[0]).toMatchObject({
      status: 'observed',
      value: 0,
    });
    expect(
      buildStudentHorizon(stages([]), DOMAIN_DEFINITIONS, 'change').every(
        (row) => row.cells.length === 0,
      ),
    ).toBe(true);
  });

  it('folds both signs into four fixed bands and preserves magnitude across band boundaries', () => {
    for (const value of [0, 12.5, 25, 37.5, 50, 75, 100, -12.5, -25, -50, -100]) {
      const visible = Array.from({ length: HORIZON_BAND_COUNT }, (_, band) =>
        horizonBandHeight(value, band),
      );
      expect(visible.every((height) => height >= 0 && height <= 1)).toBe(true);
      expect(visible.reduce((sum, height) => sum + height * HORIZON_BAND_WIDTH, 0)).toBeCloseTo(
        Math.abs(value),
      );
    }
    expect([0, 1, 2, 3].map((band) => horizonBandHeight(37.5, band))).toEqual([1, 0.5, 0, 0]);
    expect([0, 1, 2, 3].map((band) => horizonBandHeight(-100, band))).toEqual([1, 1, 1, 1]);
  });
});
