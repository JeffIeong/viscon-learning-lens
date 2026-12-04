import { DOMAIN_DEFINITIONS } from './domains';
import type { DomainScore, Encounter, StudentStage, StudentStageResult } from '../types/analytics';

/**
 * Equal-count stages of one student's in-scope first encounters, including the
 * selected question. Input is already deduplicated by analyzeDataset. Ordering
 * describes practice sequence, not dates, elapsed time or teaching periods.
 */
export function buildStudentStages(
  encounters: readonly Encounter[],
  studentId: number | null,
  requestedStageCount = 4,
): StudentStageResult {
  const requested = Number.isFinite(requestedStageCount)
    ? Math.max(2, Math.min(6, Math.trunc(requestedStageCount)))
    : 4;
  const ordered =
    studentId === null
      ? []
      : encounters
          .filter((event) => event.studentId === studentId)
          .sort((a, b) => a.order - b.order || a.problemId - b.problemId);
  const count = Math.min(requested, ordered.length);
  const stages: StudentStage[] = [];

  for (let index = 0; index < count; index += 1) {
    const start = Math.floor((index * ordered.length) / count);
    const end = Math.floor(((index + 1) * ordered.length) / count);
    const block = ordered.slice(start, end);
    const scores: Record<string, DomainScore> = Object.fromEntries(
      DOMAIN_DEFINITIONS.map((domain) => [domain.id, { total: 0, correct: 0, accuracy: null }]),
    );
    for (const event of block) {
      for (const domainId of new Set(event.domainIds)) {
        const score = scores[domainId];
        if (!score) continue;
        score.total += 1;
        score.correct += event.correct;
      }
    }
    for (const score of Object.values(scores)) {
      score.accuracy = score.total > 0 ? score.correct / score.total : null;
    }
    stages.push({
      index,
      startOrdinal: start + 1,
      endOrdinal: end,
      firstOrder: block[0]!.order,
      lastOrder: block[block.length - 1]!.order,
      problemIds: block.map((event) => event.problemId),
      scores,
    });
  }

  return { studentId, requestedStageCount: requested, totalEncounters: ordered.length, stages };
}
