import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyzeDataset } from './analytics';
import { buildBehaviorFlow, compareStudents } from './behavior';
import type { RawDataset, RawRow } from '../types/analytics';

function fixture(rows: RawRow[]): RawDataset {
  return {
    schema: 1,
    scope: 'demo',
    version: 'test',
    skillNames: {},
    rows,
    columns: [
      'order',
      'classId',
      'student',
      'problem',
      'correct',
      'action',
      'hints',
      'attempts',
      'skills',
    ],
  };
}

describe('behavior paths', () => {
  it('retains zero inputs and missing follow-up, and uses the next distinct eligible first encounter', () => {
    const data = fixture([
      [1, 10, 1, 100, 0, 1, 2, 0, [47, 49]],
      [2, 10, 1, 100, 1, 0, 0, 1, [47]],
      [3, 10, 1, 101, 1, 0, 0, 1, [49]],
      [1, 10, 1, 102, 0, 0, 0, 1, [47]],
      [4, 20, 1, 103, 1, 0, 0, 1, [47]],
      [5, 10, 1, 104, 0, 1, 1, 2, [47]],
      [1, 10, 2, 100, 0, 0, 0, 3, [47]],
      [1, 10, 3, 100, 1, 1, 1, 1, [47]],
      [1, 10, 4, 100, 0, 0, 0, 2, [49]],
    ]);
    const all = analyzeDataset(data, [10, 20]);
    const result = buildBehaviorFlow(all.encounters, 100, 10, 47);
    expect(result.total).toBe(2);
    expect(result.observedNextCount).toBe(1);
    expect(result.paths).toEqual([
      {
        id: 'firstWrong:3+:missing',
        source: 'firstWrong',
        attemptBand: '3+',
        outcome: 'missing',
        count: 1,
        studentIds: [2],
      },
      {
        id: 'helpFirst:0-1:correct',
        source: 'helpFirst',
        attemptBand: '0-1',
        outcome: 'correct',
        count: 1,
        studentIds: [1],
      },
    ]);
    const scoped = analyzeDataset(data, [10]);
    expect(buildBehaviorFlow(scoped.encounters, 100, null, 47).paths[1].outcome).toBe('helpFirst');
    expect(buildBehaviorFlow([...all.encounters].reverse(), 100, 10, 47)).toEqual(result);
    expect(buildBehaviorFlow(all.encounters, 100, 10, null)).toMatchObject({
      total: 3,
      observedNextCount: 0,
    });
  });

  it('matches the independently audited 22-person, 8-path real-data case', () => {
    const demo = JSON.parse(
      readFileSync(new URL('../../../data/demo.json', import.meta.url), 'utf8'),
    ) as RawDataset;
    const analysis = analyzeDataset(demo, [12340, 12438, 12542, 13241, 13804]);
    const result = buildBehaviorFlow(analysis.encounters, 61117, 12438, 47);
    expect(result).toMatchObject({ total: 22, observedNextCount: 22 });
    expect(result.firstWrongStudentIds).toHaveLength(14);
    expect(result.helpFirstStudentIds).toHaveLength(8);
    expect(result.paths).toHaveLength(8);
    expect(result.paths.reduce((sum, path) => sum + path.count, 0)).toBe(22);
    expect(
      ['correct', 'firstWrong', 'helpFirst', 'missing'].map((outcome) =>
        result.paths
          .filter((path) => path.outcome === outcome)
          .reduce((sum, path) => sum + path.count, 0),
      ),
    ).toEqual([10, 7, 5, 0]);
    expect(result.paths.find((path) => path.id === 'helpFirst:0-1:helpFirst')?.studentIds).toEqual([
      77970, 78890, 78897, 78955, 79220,
    ]);
    expect(result.paths.find((path) => path.studentIds.includes(78877))).toMatchObject({
      id: 'helpFirst:3+:correct',
      count: 1,
    });
  });
});

describe('other-question comparison', () => {
  it('subtracts each selected encounter once per domain and preserves absent observations', () => {
    const analysis = analyzeDataset(
      fixture([
        [1, 10, 1, 100, 1, 0, 0, 1, [49, 51, 47]],
        [2, 10, 1, 101, 0, 0, 0, 1, [49]],
        [1, 10, 2, 100, 0, 1, 1, 0, [47]],
        [1, 10, 3, 101, 1, 0, 0, 1, [49]],
      ]),
      [10],
    );
    const before = JSON.stringify(analysis.students);
    const result = compareStudents(analysis.students, analysis.encounters, 100);
    expect(result[0]).toMatchObject({ total: 1, correct: 0, accuracy: 0 });
    expect(result[0].scores.number).toEqual({ total: 1, correct: 0, accuracy: 0 });
    expect(result[0].scores.fraction).toEqual({ total: 0, correct: 0, accuracy: null });
    expect(result[1]).toMatchObject({ total: 0, correct: 0, accuracy: null });
    expect(result[2]).toEqual(analysis.students[2]);
    expect(JSON.stringify(analysis.students)).toBe(before);
  });
});
