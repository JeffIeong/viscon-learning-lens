import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyzeDataset, classesForQuestion } from './analytics';
import { DOMAIN_DEFINITIONS, domainIdsForSkills } from './domains';
import type { RawDataset, RawRow } from '../types/analytics';

function row(
  order: number,
  classId: number,
  student: number,
  question: number,
  correct: number,
  skills: number[],
  action = 0,
): RawRow {
  return [order, classId, student, question, correct, action, action === 1 ? 1 : 0, 1, skills];
}

function dataset(rows: RawRow[]): RawDataset {
  return {
    schema: 1,
    scope: 'demo',
    version: 'test',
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
    rows,
  };
}

// Deliberately unsorted. Student 1 later repeats question 100 in another class;
// counting that repeat would change both the cell width and its correctness.
const fixture = dataset([
  row(7, 20, 1, 100, 1, [49, 47]),
  row(1, 10, 1, 100, 0, [49, 51, 47, 49]),
  row(2, 20, 2, 100, 1, [49, 47]),
  row(3, 10, 1, 101, 1, [49]),
  row(4, 20, 2, 102, 0, [], 1),
  row(5, 20, 3, 103, 0, [999], 2),
  row(6, 10, 4, 104, 1, [37]),
  row(8, 20, 1, 105, 1, [47]),
]);

describe('authored domain membership', () => {
  it('retains all legacy IDs and distinguishes missing from unclassified skills', () => {
    const allSkillIds = DOMAIN_DEFINITIONS.flatMap((domain) => [...domain.skillIds]);
    expect(allSkillIds).toHaveLength(123);
    expect(new Set(allSkillIds).size).toBe(123);
    expect(DOMAIN_DEFINITIONS).toHaveLength(8);
    expect(domainIdsForSkills([51, 49, 47, 49])).toEqual(['number', 'fraction']);
    expect(domainIdsForSkills([])).toEqual(['missing']);
    expect(domainIdsForSkills([37, 999])).toEqual(['unclassified']);
    expect(domainIdsForSkills([85, 163])).toEqual(['number']);
  });
});

describe('first encounters and linked counts', () => {
  it('uses distinct people per question and credits the earliest eligible class', () => {
    const result = analyzeDataset(fixture, [10, 20]);
    expect(result.totalStudents).toBe(4);
    expect(result.totalEncounters).toBe(7);
    expect(result.totalCorrect).toBe(4);
    expect(result.questions).toHaveLength(6);
    const question = result.questions.find((item) => item.problemId === 100)!;
    expect(question).toMatchObject({
      studentCount: 2,
      correctCount: 1,
      errorCount: 1,
      accuracy: 0.5,
      errorRate: 0.5,
      firstWrongCount: 1,
      helpFirstCount: 0,
      studentIds: [1, 2],
      errorStudentIds: [1],
    });
    expect(
      question.classes.map(({ classId, total, wrong }) => ({ classId, total, wrong })),
    ).toEqual([
      { classId: 10, total: 1, wrong: 1 },
      { classId: 20, total: 1, wrong: 0 },
    ]);
    expect(question.classes.reduce((sum, group) => sum + group.total, 0)).toBe(
      question.studentCount,
    );
    expect(question.classes.reduce((sum, group) => sum + group.wrong, 0)).toBe(question.errorCount);
  });

  it('filters classes before selecting first encounters', () => {
    const result = analyzeDataset(fixture, [20]);
    const question = result.questions.find((item) => item.problemId === 100)!;
    expect(question.studentCount).toBe(2);
    expect(question.correctCount).toBe(2);
    expect(question.errorRate).toBe(0);
    expect(question.classes[0]!.classId).toBe(20);
    expect(
      result.encounters.find((event) => event.studentId === 1 && event.problemId === 100)!.order,
    ).toBe(7);
  });

  it('counts a multi-skill encounter once within each domain and once overall', () => {
    const result = analyzeDataset(fixture, [10, 20]);
    const number = result.domains.find((domain) => domain.id === 'number')!;
    const fraction = result.domains.find((domain) => domain.id === 'fraction')!;
    expect(number.encounters).toBe(3);
    expect(number.accuracy).toBeCloseTo(2 / 3);
    expect(fraction.encounters).toBe(3);
    expect(fraction.accuracy).toBeCloseTo(2 / 3);
    expect(number.questions.find((question) => question.problemId === 100)).toBe(
      fraction.questions.find((question) => question.problemId === 100),
    );
    const student = result.students.find((item) => item.studentId === 1)!;
    expect(student.total).toBe(3);
    expect(student.correct).toBe(2);
    expect(student.classIds).toEqual([10, 20]);
    expect(student.scores.number).toEqual({ total: 2, correct: 1, accuracy: 0.5 });
    expect(student.scores.fraction).toEqual({ total: 2, correct: 1, accuracy: 0.5 });
    expect(student.scores.geometry).toEqual({ total: 0, correct: 0, accuracy: null });
  });

  it('retains missing and unknown tags, with no imputed zero for absent observations', () => {
    const result = analyzeDataset(fixture, [10, 20]);
    expect(result.domains.find((domain) => domain.id === 'missing')!.encounters).toBe(1);
    expect(result.domains.find((domain) => domain.id === 'unclassified')!.encounters).toBe(2);
    expect(result.domains.find((domain) => domain.id === 'geometry')!.accuracy).toBeNull();
    expect(result.students.find((student) => student.studentId === 2)!.scores.missing).toEqual({
      total: 1,
      correct: 0,
      accuracy: 0,
    });
  });

  it('keeps help-first and wrong-answer-first evidence separate', () => {
    const result = analyzeDataset(fixture, [10, 20]);
    const help = result.questions.find((question) => question.problemId === 102)!;
    const steps = result.questions.find((question) => question.problemId === 103)!;
    for (const question of [help, steps]) {
      expect(question.errorCount).toBe(1);
      expect(question.helpFirstCount).toBe(1);
      expect(question.firstWrongCount).toBe(0);
    }
  });

  it('partitions each class into disjoint first-encounter outcome cohorts', () => {
    const result = analyzeDataset(
      dataset([
        row(1, 10, 40, 100, 0, [], 2),
        row(2, 10, 20, 100, 0, []),
        row(3, 10, 50, 100, 1, []),
        row(4, 10, 30, 100, 0, [], 1),
        row(5, 10, 10, 100, 1, [], 1),
        row(6, 20, 20, 100, 1, []),
      ]),
      [10, 20],
    );
    const question = result.questions[0]!;
    expect(question).toMatchObject({ correctCount: 2, firstWrongCount: 1, helpFirstCount: 2 });
    expect(question.classes[0]).toMatchObject({
      classId: 10,
      studentIds: [10, 20, 30, 40, 50],
      errorStudentIds: [20, 30, 40],
      correctStudentIds: [10, 50],
      firstWrongStudentIds: [20],
      helpFirstStudentIds: [30, 40],
    });
    expect(question.classes).toHaveLength(1);
  });

  it('distinguishes an all-correct class from a class that did not answer', () => {
    const question = analyzeDataset(fixture, [10, 20]).questions.find(
      (item) => item.problemId === 100,
    )!;
    const classes = classesForQuestion(question, [30, 20, 10, 30]);
    expect(classes.map((group) => group.classId)).toEqual([10, 20, 30]);
    expect(classes[1]).toMatchObject({ total: 1, correct: 1, wrong: 0, wrongRate: 0 });
    expect(classes[2]).toEqual({
      classId: 30,
      total: 0,
      correct: 0,
      wrong: 0,
      wrongRate: null,
      studentIds: [],
      errorStudentIds: [],
      correctStudentIds: [],
      firstWrongStudentIds: [],
      helpFirstStudentIds: [],
    });
    classes[0]!.studentIds.push(999);
    classes[0]!.firstWrongStudentIds.push(999);
    expect(question.classes[0]!.studentIds).toEqual([1]);
    expect(question.classes[0]!.firstWrongStudentIds).toEqual([1]);
  });

  it('preserves an empty class selection as an empty result', () => {
    const result = analyzeDataset(fixture, []);
    expect(result.totalStudents).toBe(0);
    expect(result.totalEncounters).toBe(0);
    expect(result.questions).toEqual([]);
    expect(result.students).toEqual([]);
    expect(
      result.domains.every((domain) => domain.accuracy === null && domain.questions.length === 0),
    ).toBe(true);
  });

  it('does not mutate input and produces deterministic results from shuffled records', () => {
    const snapshot = JSON.stringify(fixture);
    expect(analyzeDataset(dataset([...fixture.rows].reverse()), [20, 10])).toEqual(
      analyzeDataset(fixture, [10, 20]),
    );
    expect(JSON.stringify(fixture)).toBe(snapshot);
    const ties = dataset([row(1, 20, 1, 10, 1, [49]), row(1, 10, 1, 10, 0, [49])]);
    expect(analyzeDataset(ties, [10, 20])).toEqual(
      analyzeDataset(dataset([...ties.rows].reverse()), [10, 20]),
    );
  });

  it('rejects incompatible columns and invalid outcomes instead of plotting misleading rates', () => {
    expect(() =>
      analyzeDataset({ ...fixture, columns: [...fixture.columns].reverse() }, [10]),
    ).toThrow();
    expect(() => analyzeDataset(dataset([row(1, 10, 1, 1, 2, [49])]), [10])).toThrow();
  });
});

describe('bundled real-data case', () => {
  it('matches independently recomputed people and error counts for question 61117', () => {
    const demo = JSON.parse(
      readFileSync(new URL('../../../data/demo.json', import.meta.url), 'utf-8'),
    ) as RawDataset;
    const result = analyzeDataset(demo, [12340, 12438, 12542, 13241, 13804]);
    // These values were independently checked with a Python grouping of the
    // exported rows, not generated by the functions under test.
    expect(result.totalEncounters).toBe(28190);
    expect(result.totalStudents).toBe(363);
    expect(result.totalCorrect).toBe(17158);
    expect(result.questions).toHaveLength(6860);
    const question = result.questions.find((item) => item.problemId === 61117)!;
    expect(question.studentCount).toBe(90);
    expect(question.correctCount).toBe(34);
    expect(question.errorCount).toBe(56);
    expect(question.firstWrongCount).toBe(34);
    expect(question.helpFirstCount).toBe(22);
    expect(
      question.classes.map(({ classId, total, wrong }) => ({ classId, total, wrong })),
    ).toEqual([
      { classId: 12340, total: 11, wrong: 7 },
      { classId: 12438, total: 39, wrong: 22 },
      { classId: 12542, total: 17, wrong: 12 },
      { classId: 13241, total: 10, wrong: 7 },
      { classId: 13804, total: 13, wrong: 8 },
    ]);
    const class12438 = question.classes.find((group) => group.classId === 12438)!;
    expect(class12438.correctStudentIds).toHaveLength(17);
    expect(class12438.firstWrongStudentIds).toHaveLength(14);
    expect(class12438.helpFirstStudentIds).toHaveLength(8);
    expect(class12438.errorStudentIds).toEqual(
      [...class12438.firstWrongStudentIds, ...class12438.helpFirstStudentIds].sort((a, b) => a - b),
    );
  });
});
