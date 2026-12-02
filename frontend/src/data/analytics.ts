import { DOMAIN_DEFINITIONS, domainIdsForSkills } from './domains';
import type {
  AnalysisResult,
  ClassStats,
  DomainRow,
  DomainScore,
  Encounter,
  QuestionStats,
  RawDataset,
  RawRow,
  StudentProfile,
} from '../types/analytics';

const EXPECTED_COLUMNS = [
  'order',
  'classId',
  'student',
  'problem',
  'correct',
  'action',
  'hints',
  'attempts',
  'skills',
];
const numericAscending = (a: number, b: number): number => a - b;
const domainPosition = new Map(DOMAIN_DEFINITIONS.map((domain, index) => [domain.id, index]));
const sortDomains = (values: Iterable<string>): string[] =>
  [...new Set(values)].sort(
    (a, b) => (domainPosition.get(a) ?? Infinity) - (domainPosition.get(b) ?? Infinity),
  );

interface Counts {
  total: number;
  correct: number;
}
interface MutableQuestion {
  problemId: number;
  skills: Set<number>;
  domains: Set<string>;
  records: Encounter[];
  classes: Map<number, Encounter[]>;
}
interface MutableStudent extends Counts {
  studentId: number;
  classes: Set<number>;
  scores: Map<string, Counts>;
}
interface MutableDomain extends Counts {
  students: Set<number>;
}

function validateDataset(dataset: RawDataset): void {
  if (dataset.schema !== 1 || dataset.columns.join('|') !== EXPECTED_COLUMNS.join('|')) {
    throw new Error('不支持的数据格式：需要 schema 1 的 ASSISTments 九列题级记录。');
  }
  if (!Array.isArray(dataset.rows)) throw new Error('数据缺少 rows 数组。');
  for (const row of dataset.rows) {
    if (
      row.length !== EXPECTED_COLUMNS.length ||
      row.slice(0, 8).some((value) => typeof value !== 'number' || !Number.isFinite(value)) ||
      (row[4] !== 0 && row[4] !== 1) ||
      ![0, 1, 2].includes(row[5]) ||
      !Array.isArray(row[8]) ||
      row[8].some((value) => !Number.isInteger(value))
    ) {
      throw new Error('练习记录格式无效，无法计算可核查的人数和正确率。');
    }
  }
}

/** Earliest order wins; a total tie-break order keeps shuffled input deterministic. */
function compareRows(a: RawRow, b: RawRow): number {
  for (let index = 0; index < 8; index += 1) {
    const difference = (a[index] as number) - (b[index] as number);
    if (difference !== 0) return difference;
  }
  const aSkills = [...a[8]].sort(numericAscending);
  const bSkills = [...b[8]].sort(numericAscending);
  for (let index = 0; index < Math.min(aSkills.length, bSkills.length); index += 1) {
    const difference = aSkills[index]! - bSkills[index]!;
    if (difference !== 0) return difference;
  }
  return aSkills.length - bSkills.length;
}

function toEncounter(row: RawRow): Encounter {
  const [order, classId, studentId, problemId, correct, action, hints, attempts, skills] = row;
  const skillIds = [...new Set(skills)].sort(numericAscending);
  return {
    order,
    classId,
    studentId,
    problemId,
    correct,
    action,
    hints,
    attempts,
    skillIds,
    domainIds: domainIdsForSkills(skillIds),
  };
}

function summarizeClass(classId: number, records: Encounter[]): ClassStats {
  const studentIds: number[] = [];
  const errorStudentIds: number[] = [];
  const correctStudentIds: number[] = [];
  const firstWrongStudentIds: number[] = [];
  const helpFirstStudentIds: number[] = [];
  const byStudent = [...records].sort((a, b) => a.studentId - b.studentId);
  for (const { studentId, correct, action } of byStudent) {
    studentIds.push(studentId);
    // An explicit correct outcome takes precedence if the action field disagrees.
    if (correct === 1) {
      correctStudentIds.push(studentId);
    } else {
      errorStudentIds.push(studentId);
      const outcome = action === 0 ? firstWrongStudentIds : helpFirstStudentIds;
      outcome.push(studentId);
    }
  }
  const total = studentIds.length;
  const correct = correctStudentIds.length;
  const wrong = errorStudentIds.length;
  return {
    classId,
    total,
    correct,
    wrong,
    wrongRate: total === 0 ? null : wrong / total,
    studentIds,
    errorStudentIds,
    correctStudentIds,
    firstWrongStudentIds,
    helpFirstStudentIds,
  };
}

/**
 * All rates are fractions in [0, 1]. Select classes before first-encounter
 * deduplication: a student is counted once per problem in the current scope,
 * credited to the class of their earliest eligible encounter.
 */
export function analyzeDataset(dataset: RawDataset, selectedClassIds: number[]): AnalysisResult {
  validateDataset(dataset);
  const eligibleClasses = new Set(selectedClassIds);
  const firstEncounters = new Map<string, RawRow>();
  const availableClasses = new Set<number>();
  for (const row of dataset.rows) {
    if (!eligibleClasses.has(row[1])) continue;
    availableClasses.add(row[1]);
    const key = `${row[2]}:${row[3]}`;
    const previous = firstEncounters.get(key);
    if (previous === undefined || compareRows(row, previous) < 0) firstEncounters.set(key, row);
  }
  const encounters = [...firstEncounters.values()].sort(compareRows).map(toEncounter);
  const questionMap = new Map<number, MutableQuestion>();
  const studentMap = new Map<number, MutableStudent>();
  const domainMap = new Map<string, MutableDomain>(
    DOMAIN_DEFINITIONS.map((domain) => [domain.id, { total: 0, correct: 0, students: new Set() }]),
  );
  let totalCorrect = 0;

  for (const encounter of encounters) {
    totalCorrect += encounter.correct;
    let question = questionMap.get(encounter.problemId);
    if (!question) {
      question = {
        problemId: encounter.problemId,
        skills: new Set(),
        domains: new Set(),
        records: [],
        classes: new Map(),
      };
      questionMap.set(encounter.problemId, question);
    }
    encounter.skillIds.forEach((skill) => question.skills.add(skill));
    encounter.domainIds.forEach((domain) => question.domains.add(domain));
    question.records.push(encounter);
    const classRecords = question.classes.get(encounter.classId) ?? [];
    classRecords.push(encounter);
    question.classes.set(encounter.classId, classRecords);

    let student = studentMap.get(encounter.studentId);
    if (!student) {
      student = {
        studentId: encounter.studentId,
        total: 0,
        correct: 0,
        classes: new Set(),
        scores: new Map(),
      };
      studentMap.set(encounter.studentId, student);
    }
    student.total += 1;
    student.correct += encounter.correct;
    student.classes.add(encounter.classId);
    for (const domainId of encounter.domainIds) {
      const score = student.scores.get(domainId) ?? { total: 0, correct: 0 };
      score.total += 1;
      score.correct += encounter.correct;
      student.scores.set(domainId, score);
      const aggregate = domainMap.get(domainId)!;
      aggregate.total += 1;
      aggregate.correct += encounter.correct;
      aggregate.students.add(encounter.studentId);
    }
  }

  const questions: QuestionStats[] = [...questionMap.values()]
    .sort((a, b) => a.problemId - b.problemId)
    .map((question) => {
      const studentCount = question.records.length;
      const correctCount = question.records.reduce((sum, record) => sum + record.correct, 0);
      const errorCount = studentCount - correctCount;
      const classes = [...question.classes]
        .sort(([a], [b]) => a - b)
        .map(([classId, records]) => summarizeClass(classId, records));
      return {
        problemId: question.problemId,
        domainIds: sortDomains(question.domains),
        skillIds: [...question.skills].sort(numericAscending),
        studentCount,
        correctCount,
        errorCount,
        accuracy: correctCount / studentCount,
        errorRate: errorCount / studentCount,
        firstWrongCount: classes.reduce((sum, group) => sum + group.firstWrongStudentIds.length, 0),
        helpFirstCount: classes.reduce((sum, group) => sum + group.helpFirstStudentIds.length, 0),
        studentIds: question.records.map((record) => record.studentId).sort(numericAscending),
        errorStudentIds: question.records
          .filter((record) => record.correct === 0)
          .map((record) => record.studentId)
          .sort(numericAscending),
        classes,
      };
    });

  const domains: DomainRow[] = DOMAIN_DEFINITIONS.map((definition) => {
    const aggregate = domainMap.get(definition.id)!;
    return {
      ...definition,
      questions: questions.filter((question) => question.domainIds.includes(definition.id)),
      encounters: aggregate.total,
      studentCount: aggregate.students.size,
      accuracy: aggregate.total === 0 ? null : aggregate.correct / aggregate.total,
    };
  });
  const students: StudentProfile[] = [...studentMap.values()]
    .sort((a, b) => a.studentId - b.studentId)
    .map((student) => ({
      studentId: student.studentId,
      classIds: [...student.classes].sort(numericAscending),
      total: student.total,
      correct: student.correct,
      accuracy: student.total === 0 ? null : student.correct / student.total,
      scores: Object.fromEntries(
        DOMAIN_DEFINITIONS.map((domain) => {
          const score = student.scores.get(domain.id) ?? { total: 0, correct: 0 };
          const result: DomainScore = {
            ...score,
            accuracy: score.total === 0 ? null : score.correct / score.total,
          };
          return [domain.id, result];
        }),
      ),
    }));

  return {
    encounters,
    questions,
    domains,
    students,
    classIds: [...availableClasses].sort(numericAscending),
    totalStudents: students.length,
    totalCorrect,
    totalEncounters: encounters.length,
  };
}

/** Preserve unobserved classes as null-rate, zero-person bars instead of dropping them. */
export function classesForQuestion(question: QuestionStats, allClassIds: number[]): ClassStats[] {
  const observed = new Map(question.classes.map((stats) => [stats.classId, stats]));
  return [...new Set(allClassIds)].sort(numericAscending).map((classId) => {
    const stats = observed.get(classId);
    return stats
      ? {
          ...stats,
          studentIds: [...stats.studentIds],
          errorStudentIds: [...stats.errorStudentIds],
          correctStudentIds: [...stats.correctStudentIds],
          firstWrongStudentIds: [...stats.firstWrongStudentIds],
          helpFirstStudentIds: [...stats.helpFirstStudentIds],
        }
      : summarizeClass(classId, []);
  });
}
