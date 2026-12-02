import type {
  AttemptBand,
  BehaviorFlowResult,
  BehaviorPath,
  Encounter,
  FirstActionGroup,
  NextOutcome,
  StudentProfile,
} from '../types/analytics';

export const FIRST_ACTION_LABELS: Record<FirstActionGroup, string> = {
  firstWrong: '先答错',
  helpFirst: '先求助',
};
export const ATTEMPT_LABELS: Record<AttemptBand, string> = {
  '0-1': '0–1 次',
  '2': '2 次',
  '3+': '≥3 次',
};
export const NEXT_OUTCOME_LABELS: Record<NextOutcome, string> = {
  correct: '首答正确',
  firstWrong: '先答错',
  helpFirst: '先求助',
  missing: '无后续记录',
};
export const FIRST_ACTION_ORDER: FirstActionGroup[] = ['firstWrong', 'helpFirst'];
export const ATTEMPT_ORDER: AttemptBand[] = ['0-1', '2', '3+'];
export const NEXT_OUTCOME_ORDER: NextOutcome[] = ['correct', 'firstWrong', 'helpFirst', 'missing'];

/** Input is already deduplicated to the earliest student × question encounter in scope. */
export function buildBehaviorFlow(
  encounters: Encounter[],
  problemId: number,
  classId: number | null,
  skillId: number | null,
): BehaviorFlowResult {
  const current = encounters.filter(
    (event) =>
      event.problemId === problemId &&
      event.correct === 0 &&
      (classId === null || event.classId === classId) &&
      (skillId === null || event.skillIds.includes(skillId)),
  );
  const currentByStudent = new Map(current.map((event) => [event.studentId, event]));
  const nextByStudent = new Map<number, Encounter>();
  if (skillId !== null) {
    for (const event of encounters) {
      const start = currentByStudent.get(event.studentId);
      if (
        !start ||
        event.problemId === problemId ||
        event.order <= start.order ||
        !event.skillIds.includes(skillId)
      ) {
        continue;
      }
      const previous = nextByStudent.get(event.studentId);
      if (
        !previous ||
        event.order < previous.order ||
        (event.order === previous.order && event.problemId < previous.problemId)
      ) {
        nextByStudent.set(event.studentId, event);
      }
    }
  }

  const pathsById = new Map<string, BehaviorPath>();
  const firstWrongStudentIds: number[] = [];
  const helpFirstStudentIds: number[] = [];
  for (const event of current) {
    const source: FirstActionGroup = event.action === 0 ? 'firstWrong' : 'helpFirst';
    const attemptBand: AttemptBand =
      event.attempts <= 1 ? '0-1' : event.attempts === 2 ? '2' : '3+';
    const next = nextByStudent.get(event.studentId);
    let outcome: NextOutcome = 'missing';
    if (next) {
      outcome = next.correct === 1 ? 'correct' : next.action === 0 ? 'firstWrong' : 'helpFirst';
    }
    const id = `${source}:${attemptBand}:${outcome}`;
    let path = pathsById.get(id);
    if (!path) {
      path = { id, source, attemptBand, outcome, studentIds: [], count: 0 };
      pathsById.set(id, path);
    }
    path.studentIds.push(event.studentId);
    path.count += 1;
    const group = source === 'firstWrong' ? firstWrongStudentIds : helpFirstStudentIds;
    group.push(event.studentId);
  }
  const ascending = (a: number, b: number) => a - b;
  const paths = [...pathsById.values()].sort(
    (a, b) =>
      FIRST_ACTION_ORDER.indexOf(a.source) - FIRST_ACTION_ORDER.indexOf(b.source) ||
      ATTEMPT_ORDER.indexOf(a.attemptBand) - ATTEMPT_ORDER.indexOf(b.attemptBand) ||
      NEXT_OUTCOME_ORDER.indexOf(a.outcome) - NEXT_OUTCOME_ORDER.indexOf(b.outcome),
  );
  paths.forEach((path) => path.studentIds.sort(ascending));
  return {
    paths,
    skillId,
    total: current.length,
    firstWrongStudentIds: firstWrongStudentIds.sort(ascending),
    helpFirstStudentIds: helpFirstStudentIds.sort(ascending),
    observedNextCount: nextByStudent.size,
  };
}

/** Exclude the selected question from every profile, retaining unobserved domains as null. */
export function compareStudents(
  students: StudentProfile[],
  encounters: Encounter[],
  problemId: number,
): StudentProfile[] {
  const excluded = new Map(
    encounters
      .filter((event) => event.problemId === problemId)
      .map((event) => [event.studentId, event]),
  );
  return students.map((student) => {
    const event = excluded.get(student.studentId);
    if (!event) return student;
    const scores = { ...student.scores };
    for (const domainId of event.domainIds) {
      const previous = student.scores[domainId];
      const total = previous.total - 1;
      const correct = previous.correct - event.correct;
      scores[domainId] = { total, correct, accuracy: total > 0 ? correct / total : null };
    }
    const total = student.total - 1;
    const correct = student.correct - event.correct;
    return { ...student, total, correct, accuracy: total > 0 ? correct / total : null, scores };
  });
}
