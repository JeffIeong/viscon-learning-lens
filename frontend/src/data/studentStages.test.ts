import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyzeDataset } from './analytics';
import { DOMAIN_DEFINITIONS } from './domains';
import { buildStudentStages } from './studentStages';
import type { Encounter, RawDataset, RawRow } from '../types/analytics';

function encounter(
  order: number,
  problemId: number,
  correct = 1,
  domainIds = ['number'],
  studentId = 1,
): Encounter {
  return {
    order,
    classId: 10,
    studentId,
    problemId,
    correct,
    action: 0,
    hints: 0,
    attempts: 1,
    skillIds: [],
    domainIds,
  };
}

describe('student practice stages', () => {
  it('keeps chronological coverage, deterministic ties and remainder without mutating input', () => {
    const events = Object.freeze([
      encounter(80, 108),
      encounter(20, 103),
      encounter(20, 102, 0),
      encounter(10, 101),
      encounter(60, 106),
      encounter(40, 104),
      encounter(50, 105),
      encounter(70, 107),
      encounter(90, 109),
      encounter(15, 201, 0, ['number'], 2),
    ]);
    const before = structuredClone(events);
    const result = buildStudentStages(events, 1);
    expect(result.totalEncounters).toBe(9);
    expect(result.requestedStageCount).toBe(4);
    expect(result.stages.map((stage) => stage.problemIds)).toEqual([
      [101, 102],
      [103, 104],
      [105, 106],
      [107, 108, 109],
    ]);
    expect(
      result.stages.map(({ index, startOrdinal, endOrdinal, firstOrder, lastOrder }) => [
        index,
        startOrdinal,
        endOrdinal,
        firstOrder,
        lastOrder,
      ]),
    ).toEqual([
      [0, 1, 2, 10, 20],
      [1, 3, 4, 20, 40],
      [2, 5, 6, 50, 60],
      [3, 7, 9, 70, 90],
    ]);
    expect(events).toEqual(before);
    expect(buildStudentStages(events, 2).stages[0]?.problemIds).toEqual([201]);
    expect(buildStudentStages([...events].reverse(), 1)).toEqual(result);
  });

  it('uses common stage boundaries, counts cross-domain questions once per domain and preserves missing', () => {
    const events = [
      encounter(1, 101, 1, ['number', 'number', 'fraction']),
      encounter(2, 102, 0, ['number']),
      encounter(3, 103, 0, ['fraction']),
      encounter(4, 104, 0, ['fraction']),
      encounter(5, 105, 1, ['number']),
      encounter(6, 106, 1, ['number']),
    ];
    // The first encounter is a help-first record; correct=0 remains in its denominator.
    events[2]!.action = 1;
    events[2]!.hints = 2;
    const result = buildStudentStages(events, 1, 3);
    expect(result.stages.map((stage) => stage.problemIds)).toEqual([
      [101, 102],
      [103, 104],
      [105, 106],
    ]);
    expect(result.stages.map((stage) => stage.scores.number)).toEqual([
      { correct: 1, total: 2, accuracy: 0.5 },
      { correct: 0, total: 0, accuracy: null },
      { correct: 2, total: 2, accuracy: 1 },
    ]);
    expect(result.stages.map((stage) => stage.scores.fraction)).toEqual([
      { correct: 1, total: 1, accuracy: 1 },
      { correct: 0, total: 2, accuracy: 0 },
      { correct: 0, total: 0, accuracy: null },
    ]);
    for (const stage of result.stages) {
      expect(Object.keys(stage.scores)).toEqual(DOMAIN_DEFINITIONS.map((domain) => domain.id));
      expect(stage.scores.geometry).toEqual({ correct: 0, total: 0, accuracy: null });
    }
  });

  it('returns only observed stages for scarce data and no stages without a selected student', () => {
    const events = [encounter(1, 101), encounter(2, 102), encounter(3, 103)];
    expect(buildStudentStages(events, 1, 6).stages.map((stage) => stage.problemIds)).toEqual([
      [101],
      [102],
      [103],
    ]);
    const one = buildStudentStages(events.slice(0, 1), 1);
    expect(one).toMatchObject({ requestedStageCount: 4, totalEncounters: 1 });
    expect(one.stages).toHaveLength(1);
    expect(one.stages[0]).toMatchObject({ startOrdinal: 1, endOrdinal: 1, problemIds: [101] });
    expect(buildStudentStages(events, null)).toEqual({
      studentId: null,
      requestedStageCount: 4,
      totalEncounters: 0,
      stages: [],
    });
    expect(buildStudentStages(events, 99).stages).toEqual([]);
    expect(buildStudentStages([], 1).totalEncounters).toBe(0);
  });

  it('normalizes stage counts into the supported two-to-six range', () => {
    for (const [requested, expected] of [
      [NaN, 4],
      [Infinity, 4],
      [-Infinity, 4],
      [-2, 2],
      [1, 2],
      [3.8, 3],
      [10, 6],
    ]) {
      expect(buildStudentStages([], 1, requested).requestedStageCount).toBe(expected);
    }
  });

  it('respects the upstream class scope and its earliest encounter without subtracting the anchor', () => {
    const raw: RawDataset = {
      schema: 1,
      scope: 'demo',
      version: 'stage-class-scope',
      skillNames: {},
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
      rows: [
        [1, 10, 1, 61117, 0, 1, 2, 1, [47]],
        [2, 10, 1, 101, 1, 0, 0, 1, [47]],
        [3, 20, 1, 61117, 1, 0, 0, 1, [47]],
        [4, 20, 1, 102, 0, 0, 0, 1, [47]],
      ],
    };
    const all = buildStudentStages(analyzeDataset(raw, [10, 20]).encounters, 1, 2);
    expect(all.totalEncounters).toBe(3);
    expect(all.stages[0]).toMatchObject({ problemIds: [61117], firstOrder: 1 });
    expect(all.stages[0]!.scores.fraction).toEqual({ correct: 0, total: 1, accuracy: 0 });
    const class20 = buildStudentStages(analyzeDataset(raw, [20]).encounters, 1, 2);
    expect(class20.totalEncounters).toBe(2);
    expect(class20.stages[0]).toMatchObject({ problemIds: [61117], firstOrder: 3 });
    expect(class20.stages[0]!.scores.fraction).toEqual({ correct: 1, total: 1, accuracy: 1 });
  });

  it('matches independently recounted real student 77970 and includes question 61117', () => {
    const demo = JSON.parse(
      readFileSync(new URL('../../../data/demo.json', import.meta.url), 'utf8'),
    ) as RawDataset;
    // Independent reference calculation from raw rows: no production aggregator
    // or stage function is used to derive the expected records or numerators.
    const first = new Map<number, RawRow>();
    for (const row of demo.rows) {
      if (row[2] !== 77970) continue;
      const previous = first.get(row[3]);
      if (!previous || row[0] < previous[0]) first.set(row[3], row);
    }
    const reference = [...first.values()].sort((a, b) => a[0] - b[0] || a[3] - b[3]);
    expect(reference).toHaveLength(139);
    expect(reference.reduce((sum, row) => sum + row[4], 0)).toBe(54);
    const windows = [
      [0, 34],
      [34, 69],
      [69, 104],
      [104, 139],
    ];
    // These are the fraction-domain skills actually present for this student,
    // checked against the authored taxonomy rather than its mapping function.
    const fractionSkills = new Set([47, 48, 50, 70, 77, 81]);
    const expected = windows.map(([start, end]) => {
      const block = reference.slice(start, end);
      const fraction = block.filter((row) => row[8].some((id) => fractionSkills.has(id)));
      return {
        problemIds: block.map((row) => row[3]),
        fractionCorrect: fraction.reduce((sum, row) => sum + row[4], 0),
        fractionTotal: fraction.length,
      };
    });
    expect(
      expected.map(({ fractionCorrect, fractionTotal }) => [fractionCorrect, fractionTotal]),
    ).toEqual([
      [15, 23],
      [13, 35],
      [12, 35],
      [5, 21],
    ]);
    const classes = [...new Set(demo.rows.map((row) => row[1]))];
    const result = buildStudentStages(analyzeDataset(demo, classes).encounters, 77970);
    expect(result.totalEncounters).toBe(139);
    expect(result.stages.map((stage) => stage.problemIds.length)).toEqual([34, 35, 35, 35]);
    result.stages.forEach((stage, index) => {
      const expectedStage = expected[index]!;
      expect(stage.problemIds).toEqual(expectedStage.problemIds);
      expect(stage.scores.fraction).toEqual({
        correct: expectedStage.fractionCorrect,
        total: expectedStage.fractionTotal,
        accuracy: expectedStage.fractionCorrect / expectedStage.fractionTotal,
      });
    });
    expect(result.stages[1]!.problemIds).toContain(61117);
    expect(result.stages.map((stage) => stage.scores.number?.total)).toEqual([11, 0, 0, 0]);
  });
});
